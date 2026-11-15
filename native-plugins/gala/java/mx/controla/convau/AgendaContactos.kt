package mx.controla.convau

import android.Manifest
import android.app.Activity
import android.content.ContentProviderOperation
import android.content.ContentResolver
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.ContactsContract
import android.provider.Settings
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * AgendaContactos — la agenda del teléfono y WhatsApp (v520, Gala.AGENDA_WHATSAPP).
 *
 * Lo que decide qué escribir y quién no tiene WhatsApp es AgendaWhatsApp
 * (nucleo, JUnit). Aquí solo:
 *  · se lee la agenda (ContactsContract): los contactos de las cuentas de
 *    WhatsApp y WhatsApp Business, los teléfonos y las marcas de la app;
 *  · se escribe en tandas de AgendaWhatsApp.TANDA clientes, un applyBatch por
 *    tanda, en la cuenta LOCAL del teléfono (ACCOUNT_TYPE/ACCOUNT_NAME null:
 *    no sube a Google);
 *  · se recuerda por gestor en GalaEstado y se avisa a Clientes y a Ajustes.
 *
 * CUÁNDO: con cada lectura de `clientes` de Firebase nativo (al abrir la app y
 * cuando cambia un número; FirebaseNativeBridge.alCambiarNodo), al volver a
 * Clientes y al conceder el permiso. Nunca en el hilo principal: un hilo
 * propio, una revisión a la vez y no más de una cada ENTRE_REVISIONES_MS.
 *
 * Sin el permiso de contactos no se lee ni se escribe nada: Ajustes lo dice y
 * deja pedirlo. Con Gala.AGENDA_WHATSAPP en false nada de aquí corre. Nunca
 * lanza.
 */
object AgendaContactos {

    private const val QUIEN = "agendaWhatsApp"

    /** Leer y escribir contactos: el mismo grupo, una sola pregunta de Android. */
    val PERMISOS = arrayOf(Manifest.permission.READ_CONTACTS, Manifest.permission.WRITE_CONTACTS)

    /** Entre una revisión y otra, al menos esto: las lecturas de `clientes` llegan seguido. */
    private const val ENTRE_REVISIONES_MS = 20_000L

    /** Entre tanda y tanda, un respiro para la agenda (y para WhatsApp, que la vigila). */
    private const val ENTRE_TANDAS_MS = 300L

    /** Cuántos contactos se borran por applyBatch al quitar. */
    private const val BORRAR_POR_LOTE = 100

    private val hilo = Executors.newSingleThreadScheduledExecutor { r ->
        Thread(r, "agenda-whatsapp").apply { isDaemon = true }
    }
    private val pendiente = AtomicBoolean(false)
    /** Una revisión ya programada para cuando los pendientes cumplan sus 15 minutos. */
    private val esperando = AtomicBoolean(false)
    private val manos = Handler(Looper.getMainLooper())

    @Volatile private var ctxApp: Context? = null
    @Volatile private var ultimaMs = 0L

    // ── Lo que enseña Ajustes (lo escribe el hilo; se lee en el principal) ──
    @Volatile var resumen: AgendaWhatsApp.Resumen? = null
        private set
    @Volatile var trabajando: String? = null
        private set
    @Volatile var error: String? = null
        private set
    @Volatile private var resumenDe = ""

    // ── Lo decidido de la cartera de la pantalla (lo leen Clientes y la ficha) ──
    @Volatile private var marcasDe: String? = null
    @Volatile private var marcas: Map<String, AgendaWhatsApp.Guardado> = emptyMap()

    /** Quién se entera de un cambio: (true = cambió alguna marca). Clientes y Ajustes. */
    private val oyentes = ConcurrentHashMap<String, (Boolean) -> Unit>()

    // ═════════════════════════════════════════════════════════════════
    // ENTRADAS
    // ═════════════════════════════════════════════════════════════════

    /**
     * Engancha la revisión a cada lectura de `clientes`. Una vez por proceso
     * (volver a llamarla reemplaza la anterior): la llama AjustesNativos.instalar
     * al cargar los plugins, con WebView o sin él.
     */
    fun instalar(ctx: Context) {
        if (!Gala.AGENDA_WHATSAPP) return
        ctxApp = ctx.applicationContext
        FirebaseNativeBridge.alCambiarNodo("clientes", QUIEN) { revisarLuego() }
        // Por si la cartera ya se leyó antes de engancharse (sin cartera, no hace nada).
        revisarLuego()
    }

    /** Se entera de los cambios `quien` (reemplaza al anterior con ese nombre). */
    fun alCambiar(quien: String, fn: (Boolean) -> Unit) {
        oyentes[quien] = fn
    }

    /** Lo suelta al cerrarse la pantalla, si sigue siendo el suyo (otra igual pudo reemplazarlo). */
    fun soltar(quien: String, fn: (Boolean) -> Unit) {
        oyentes.remove(quien, fn)
    }

    fun permitido(ctx: Context): Boolean = PERMISOS.all {
        try { ContextCompat.checkSelfPermission(ctx, it) == PackageManager.PERMISSION_GRANTED } catch (_: Throwable) { false }
    }

    /**
     * Pide una revisión. Sin `forzar`, la junta con la que ya espera y deja
     * ENTRE_REVISIONES_MS desde la anterior; con `forzar` (el permiso recién
     * concedido, «Volver a guardar»), ya.
     */
    fun revisarLuego(forzar: Boolean = false) {
        if (!Gala.AGENDA_WHATSAPP || ctxApp == null) return
        try {
            if (forzar) {
                hilo.execute { revisar() }
                return
            }
            if (!pendiente.compareAndSet(false, true)) return
            val espera = (ENTRE_REVISIONES_MS - (System.currentTimeMillis() - ultimaMs)).coerceIn(0L, ENTRE_REVISIONES_MS)
            hilo.schedule(Runnable {
                pendiente.set(false)
                revisar()
            }, espera, TimeUnit.MILLISECONDS)
        } catch (err: Throwable) {
            pendiente.set(false)
            Traza.anota("AgendaContactos.revisarLuego", err)
        }
    }

    /**
     * Al volver a Clientes (onResume): la primera vez en este teléfono, sin el
     * permiso, se pide (`pedir` lanza la pregunta de Android desde la pantalla);
     * después ya no se insiste: Ajustes lo dice y deja pedirlo. Con permiso, una
     * revisión (la regla de los 15 minutos avanza sola).
     */
    fun alVolverAClientes(ctx: Context, pedir: () -> Unit) {
        if (!Gala.AGENDA_WHATSAPP) return
        try {
            if (ctxApp == null) ctxApp = ctx.applicationContext
            if (permitido(ctx)) {
                revisarLuego()
                return
            }
            if (GalaEstado.agendaPermisoPedido(ctx)) return
            GalaEstado.anotarAgendaPermisoPedido(ctx)
            pedir()
        } catch (err: Throwable) {
            Traza.anota("AgendaContactos.alVolverAClientes", err)
        }
    }

    /** Ya contestó la pregunta de Android: si dio permiso, a revisar; en todo caso, se avisa. */
    fun trasPedirPermiso(ctx: Context) {
        if (!Gala.AGENDA_WHATSAPP) return
        if (permitido(ctx)) revisarLuego(forzar = true)
        avisar(false)
    }

    /**
     * «Permitir» en Ajustes. Si Android ya no lo pregunta (se negó dos veces o
     * «No volver a preguntar»), abre los ajustes de la app y dice qué prender.
     * `pedir` lanza la pregunta desde la pantalla y llama de vuelta con la
     * respuesta; `decir` enseña un aviso.
     */
    fun permitir(act: Activity, pedir: (Array<String>, () -> Unit) -> Unit, decir: (String) -> Unit) {
        if (!Gala.AGENDA_WHATSAPP) return
        try {
            if (ctxApp == null) ctxApp = act.applicationContext
            if (permitido(act)) {
                revisarLuego(forzar = true)
                return
            }
            val yaPedido = GalaEstado.agendaPermisoPedido(act)
            val androidPregunta = PERMISOS.any { ActivityCompat.shouldShowRequestPermissionRationale(act, it) }
            if (yaPedido && !androidPregunta) {
                try {
                    act.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", act.packageName, null)))
                    decir("Android ya no lo pregunta: en «Permisos», prende «Contactos» y vuelve.")
                } catch (err: Throwable) {
                    Traza.anota("AgendaContactos.ajustesDeLaApp", err)
                    decir("No se pudieron abrir los ajustes de la app (" + (err.message ?: err.javaClass.simpleName) +
                        "). Prende «Contactos» en Ajustes de Android → Apps → Convenios → Permisos.")
                }
                return
            }
            GalaEstado.anotarAgendaPermisoPedido(act)
            pedir(PERMISOS) {
                if (permitido(act)) {
                    revisarLuego(forzar = true)
                    decir("Listo: con el permiso de contactos se guardan tus clientes en la agenda.")
                } else {
                    decir("Sin el permiso de contactos no se sabe quién no tiene WhatsApp.")
                }
                avisar(false)
            }
        } catch (err: Throwable) {
            Traza.anota("AgendaContactos.permitir", err)
            decir("No se pudo pedir el permiso de contactos: " + (err.message ?: err.javaClass.simpleName))
        }
    }

    /**
     * «Quitar mis clientes de la agenda»: borra SOLO los contactos con la marca
     * de esta cartera (AgendaWhatsApp.aBorrar) y deja de guardarlos; las marcas
     * se quedan. `alTerminar` recibe el aviso, en el hilo principal.
     */
    fun quitar(alTerminar: (String) -> Unit) {
        val ctx = ctxApp
        if (!Gala.AGENDA_WHATSAPP || ctx == null) {
            alTerminar("La agenda no está activa en esta versión.")
            return
        }
        trabajando = "Quitando tus clientes de la agenda…"
        avisar(false)
        try {
            hilo.execute { quitarAhora(ctx, alTerminar) }
        } catch (err: Throwable) {
            trabajando = null
            Traza.anota("AgendaContactos.quitar", err)
            alTerminar("No se pudo empezar a quitar: " + (err.message ?: err.javaClass.simpleName))
        }
    }

    /** «Volver a guardar»: la cartera vuelve a la agenda. */
    fun volverAGuardar() {
        val ctx = ctxApp ?: return
        if (!Gala.AGENDA_WHATSAPP) return
        try {
            hilo.execute {
                try {
                    val gestor = gestorDeLaCartera() ?: return@execute
                    guardar(ctx, gestor, AgendaWhatsApp.volver(AgendaWhatsApp.leer(GalaEstado.agenda(ctx, gestor))))
                    revisar()
                } catch (err: Throwable) {
                    Traza.anota("AgendaContactos.volverAGuardar", err)
                }
            }
        } catch (err: Throwable) {
            Traza.anota("AgendaContactos.volverAGuardar", err)
        }
    }

    // ═════════════════════════════════════════════════════════════════
    // LO QUE LEEN CLIENTES, LA FICHA Y AJUSTES
    // ═════════════════════════════════════════════════════════════════

    private fun gestorDeLaPantalla(): String = try { PrefsNativas.texto("gestorActivo") } catch (_: Throwable) { "" }

    /**
     * ¿Se marca «Sin WhatsApp»? Lo último decidido para este cliente, si es de
     * su número de ahora (`telefono`, el campo del cliente). false con el
     * interruptor apagado o si algo falla.
     */
    fun sinWhatsApp(ctx: Context, clienteId: String, telefono: Any?): Boolean {
        if (!Gala.AGENDA_WHATSAPP || clienteId.isBlank()) return false
        return try {
            val g = gestorDeLaPantalla()
            if (g.isBlank()) return false
            if (marcasDe != g) {
                marcas = AgendaWhatsApp.leer(GalaEstado.agenda(ctx, g)).clientes
                marcasDe = g
            }
            AgendaWhatsApp.marcado(marcas[clienteId], telefono)
        } catch (err: Throwable) {
            Traza.anota("AgendaContactos.sinWhatsApp", err)
            false
        }
    }

    /** La fila de Ajustes (AgendaWhatsApp.fila) con lo de ahora: el permiso, el resumen y el paso. */
    fun fila(ctx: Context): Map<String, Any?> {
        val g = gestorDeLaPantalla()
        val r = if (resumenDe == g) resumen else null
        val permiso = permitido(ctx)
        // Sin resumen de esta cartera todavía: el recuerdo dice si se quitó (para el botón).
        val conRecuerdo = r ?: try {
            val rec = AgendaWhatsApp.leer(GalaEstado.agenda(ctx, g))
            if (rec.quitada) AgendaWhatsApp.Resumen(0, 0, 0, rec.clientes.values.count { it.estado == AgendaWhatsApp.Estado.SIN }, 0, false, 0, true)
            else null
        } catch (_: Throwable) { null }
        return AgendaWhatsApp.fila(permiso, conRecuerdo, trabajando, error)
    }

    // ═════════════════════════════════════════════════════════════════
    // EL HILO
    // ═════════════════════════════════════════════════════════════════

    /** El gestor de la cartera nativa, si es el mismo de la pantalla (al cambiar de gestor se espera la nueva). */
    private fun gestorDeLaCartera(): String? {
        val g = gestorDeLaPantalla()
        return if (g.isNotBlank() && g == FirebaseNativeBridge.gestorActivo()) g else null
    }

    private fun guardar(ctx: Context, gestor: String, r: AgendaWhatsApp.Recuerdo) {
        GalaEstado.ponerAgenda(ctx, gestor, AgendaWhatsApp.escribir(r))
    }

    /** Una revisión completa: leer, escribir lo que falte en tandas, decidir y avisar. */
    private fun revisar() {
        val ctx = ctxApp ?: return
        if (!Gala.AGENDA_WHATSAPP) return
        try {
            val gestor = gestorDeLaCartera() ?: return
            if (!permitido(ctx)) {
                avisar(false)
                return
            }
            val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return
            // Cuenta desde aquí: sin cartera o sin permiso no se hizo nada que espaciar.
            ultimaMs = System.currentTimeMillis()
            val clientes = AgendaWhatsApp.clientes(crudos)
            val cr = ctx.contentResolver
            var r = AgendaWhatsApp.leer(GalaEstado.agenda(ctx, gestor))
            var agenda = leerAgenda(cr, gestor)
            if (!r.quitada) {
                val plan = AgendaWhatsApp.planear(clientes, r, agenda, gestor, System.currentTimeMillis())
                r = plan.recuerdo
                guardar(ctx, gestor, r)
                val tandas = plan.acciones.chunked(AgendaWhatsApp.TANDA)
                var fallo: String? = null
                for ((i, t) in tandas.withIndex()) {
                    trabajando = AgendaWhatsApp.pasoTanda(i, tandas.size)
                    avisar(false)
                    val ms = System.currentTimeMillis()
                    try {
                        val creados = escribirTanda(cr, t, gestor)
                        r = AgendaWhatsApp.trasTanda(r, t, creados, ms, AgendaWhatsApp.nombreTanda(ms, i))
                        guardar(ctx, gestor, r)
                    } catch (err: Throwable) {
                        Traza.anota("AgendaContactos.tanda", err)
                        fallo = (err.message ?: err.javaClass.simpleName) + " (tanda " + (i + 1) + " de " + tandas.size + ")"
                        break
                    }
                    if (i < tandas.lastIndex) Thread.sleep(ENTRE_TANDAS_MS)
                }
                error = fallo
                trabajando = null
                // Lo escrito cambia los contactos de la app que cuenta Ajustes.
                if (plan.acciones.isNotEmpty()) agenda = leerAgenda(cr, gestor)
            }
            r = AgendaWhatsApp.decidir(r, clientes, agenda, System.currentTimeMillis())
            guardar(ctx, gestor, r)
            resumen = AgendaWhatsApp.resumen(r, clientes, agenda, gestor)
            resumenDe = gestor
            avisar(ponerMarcas(gestor, r))
            programarSiFalta(r)
        } catch (err: Throwable) {
            Traza.anota("AgendaContactos.revisar", err)
            error = err.message ?: err.javaClass.simpleName
            trabajando = null
            avisar(false)
        }
    }

    private fun quitarAhora(ctx: Context, alTerminar: (String) -> Unit) {
        var aviso: String
        try {
            val gestor = gestorDeLaCartera()
            aviso = if (gestor == null) {
                "Todavía no se lee tu cartera: espera a que cargue y vuelve a tocar «Quitar»."
            } else if (!permitido(ctx)) {
                "Falta el permiso de contactos: no se quitó nada."
            } else {
                val cr = ctx.contentResolver
                val ids = AgendaWhatsApp.aBorrar(leerAgenda(cr, gestor).nuestros, gestor)
                var borrados = 0
                var fallo: String? = null
                for (lote in ids.chunked(BORRAR_POR_LOTE)) {
                    try {
                        val ops = ArrayList<ContentProviderOperation>(lote.size)
                        for (raw in lote) ops.add(ContentProviderOperation.newDelete(
                            ContentUris.withAppendedId(ContactsContract.RawContacts.CONTENT_URI, raw)).build())
                        cr.applyBatch(ContactsContract.AUTHORITY, ops)
                        borrados += lote.size
                    } catch (err: Throwable) {
                        Traza.anota("AgendaContactos.quitar", err)
                        fallo = err.message ?: err.javaClass.simpleName
                        break
                    }
                }
                // Aunque falle a medias: lo quitado no se vuelve a guardar solo.
                var r = AgendaWhatsApp.quitar(AgendaWhatsApp.leer(GalaEstado.agenda(ctx, gestor)), System.currentTimeMillis())
                val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo()
                val clientes = if (crudos == null) emptyList() else AgendaWhatsApp.clientes(crudos)
                val agenda = leerAgenda(cr, gestor)
                r = AgendaWhatsApp.decidir(r, clientes, agenda, System.currentTimeMillis())
                guardar(ctx, gestor, r)
                resumen = AgendaWhatsApp.resumen(r, clientes, agenda, gestor)
                resumenDe = gestor
                error = null
                ponerMarcas(gestor, r)
                AgendaWhatsApp.avisoQuitado(borrados, fallo)
            }
        } catch (err: Throwable) {
            Traza.anota("AgendaContactos.quitarAhora", err)
            aviso = "No se pudieron quitar: " + (err.message ?: err.javaClass.simpleName)
        }
        trabajando = null
        avisar(true)
        val texto = aviso
        manos.post {
            try { alTerminar(texto) } catch (err: Throwable) { Traza.anota("AgendaContactos.quitar.aviso", err) }
        }
    }

    /**
     * Si hay contactos esperando sus 15 minutos, una sola revisión para entonces
     * (y 30 s de margen): la marca sale sin tener que volver a Clientes.
     */
    private fun programarSiFalta(r: AgendaWhatsApp.Recuerdo) {
        val falta = AgendaWhatsApp.proximaRevision(r, System.currentTimeMillis()) ?: return
        if (!esperando.compareAndSet(false, true)) return
        try {
            hilo.schedule(Runnable {
                esperando.set(false)
                revisar()
            }, falta + 30_000L, TimeUnit.MILLISECONDS)
        } catch (err: Throwable) {
            esperando.set(false)
            Traza.anota("AgendaContactos.programar", err)
        }
    }

    /** Pone las marcas de la cartera de la pantalla y dice si cambió alguna. */
    private fun ponerMarcas(gestor: String, r: AgendaWhatsApp.Recuerdo): Boolean {
        if (gestor != gestorDeLaPantalla()) return false
        val antes = if (marcasDe == gestor) marcas else null
        marcas = r.clientes
        marcasDe = gestor
        if (antes == null) return true
        if (antes.size != r.clientes.size) return true
        for ((id, g) in r.clientes) {
            val a = antes[id] ?: return true
            if (a.estado != g.estado || a.tel != g.tel) return true
        }
        return false
    }

    /** Avisa a quien escucha, en el hilo principal. */
    private fun avisar(cambioMarcas: Boolean) {
        if (oyentes.isEmpty()) return
        manos.post {
            for ((quien, fn) in oyentes) {
                try { fn(cambioMarcas) } catch (err: Throwable) { Traza.anota("AgendaContactos.avisar.$quien", err) }
            }
        }
    }

    // ── La agenda (ContactsContract) ────────────────────────────────

    /** Lee lo que decide AgendaWhatsApp.leerAgenda: las cuentas de WhatsApp, los teléfonos y las marcas. */
    private fun leerAgenda(cr: ContentResolver, gestor: String): AgendaWhatsApp.Agenda {
        val raws = HashSet<Long>()
        val sync = ArrayList<String?>()
        val cuentas = AgendaWhatsApp.CUENTAS_WHATSAPP
        val sel = ContactsContract.RawContacts.ACCOUNT_TYPE + " IN (" + cuentas.joinToString(",") { "?" } + ") AND " +
            ContactsContract.RawContacts.DELETED + "=0"
        cr.query(ContactsContract.RawContacts.CONTENT_URI,
            arrayOf(ContactsContract.RawContacts._ID, ContactsContract.RawContacts.SYNC1,
                ContactsContract.RawContacts.SYNC2, ContactsContract.RawContacts.SYNC3),
            sel, cuentas.toTypedArray(), null)?.use { c ->
            while (c.moveToNext()) {
                raws.add(c.getLong(0))
                for (i in 1..3) sync.add(c.getString(i))
            }
        }
        val filas = ArrayList<AgendaWhatsApp.Fila>()
        val proyeccion = arrayOf(ContactsContract.Data.RAW_CONTACT_ID, ContactsContract.Data.MIMETYPE,
            ContactsContract.Data.DATA1, ContactsContract.Data.DATA2)
        val tipos = "(" + ContactsContract.Data.MIMETYPE + "=? OR " + ContactsContract.Data.MIMETYPE + "=? OR " +
            ContactsContract.Data.MIMETYPE + " LIKE ?)"
        val args = arrayOf(ContactsContract.CommonDataKinds.Phone.CONTENT_ITEM_TYPE, AgendaWhatsApp.MIME_MARCA,
            AgendaWhatsApp.MIME_WHATSAPP + "%")
        // Sin los contactos borrados que la agenda todavía guarda (`deleted` viene de su
        // contacto). Si el teléfono no deja preguntar por él en los datos, sin ese filtro:
        // los que borra la app son de la cuenta local y se borran de una vez.
        val cursor = try {
            cr.query(ContactsContract.Data.CONTENT_URI, proyeccion, tipos + " AND " + ContactsContract.RawContacts.DELETED + "=0", args, null)
        } catch (err: IllegalArgumentException) {
            Traza.anota("AgendaContactos.leerDatos", err)
            cr.query(ContactsContract.Data.CONTENT_URI, proyeccion, tipos, args, null)
        } catch (err: android.database.SQLException) {
            Traza.anota("AgendaContactos.leerDatos", err)
            cr.query(ContactsContract.Data.CONTENT_URI, proyeccion, tipos, args, null)
        }
        cursor?.use { c ->
            while (c.moveToNext()) {
                filas.add(AgendaWhatsApp.Fila(c.getLong(0), c.getString(1) ?: "", c.getString(2), c.getString(3)))
            }
        }
        return AgendaWhatsApp.leerAgenda(filas, raws, sync, gestor)
    }

    /** Escribe una tanda en un applyBatch. Devuelve la clave del cliente → el contacto creado. */
    private fun escribirTanda(cr: ContentResolver, tanda: List<AgendaWhatsApp.Accion>, gestor: String): Map<String, Long> {
        val ops = ArrayList<ContentProviderOperation>()
        val indices = LinkedHashMap<String, Int>()
        val data = ContactsContract.Data.CONTENT_URI
        val rawId = ContactsContract.Data.RAW_CONTACT_ID
        val mime = ContactsContract.Data.MIMETYPE
        val tipoTel = ContactsContract.CommonDataKinds.Phone.CONTENT_ITEM_TYPE
        fun telefono(n: String) = ContentProviderOperation.newInsert(data)
            .withValue(mime, tipoTel)
            .withValue(ContactsContract.CommonDataKinds.Phone.NUMBER, AgendaWhatsApp.paraAgenda(n))
            .withValue(ContactsContract.CommonDataKinds.Phone.TYPE, ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE)
        for (a in tanda) {
            when (a) {
                is AgendaWhatsApp.Accion.Crear -> {
                    val i = ops.size
                    // La cuenta local del teléfono: sin cuenta, no se sube a Google.
                    ops.add(ContentProviderOperation.newInsert(ContactsContract.RawContacts.CONTENT_URI)
                        .withValue(ContactsContract.RawContacts.ACCOUNT_TYPE, null)
                        .withValue(ContactsContract.RawContacts.ACCOUNT_NAME, null)
                        .build())
                    ops.add(ContentProviderOperation.newInsert(data)
                        .withValueBackReference(rawId, i)
                        .withValue(mime, ContactsContract.CommonDataKinds.StructuredName.CONTENT_ITEM_TYPE)
                        .withValue(ContactsContract.CommonDataKinds.StructuredName.DISPLAY_NAME, a.nombre)
                        .build())
                    for (n in a.numeros) ops.add(telefono(n).withValueBackReference(rawId, i).build())
                    // La marca invisible: de qué cliente y de qué cartera es este contacto.
                    ops.add(ContentProviderOperation.newInsert(data)
                        .withValueBackReference(rawId, i)
                        .withValue(mime, AgendaWhatsApp.MIME_MARCA)
                        .withValue(ContactsContract.Data.DATA1, a.clienteId)
                        .withValue(ContactsContract.Data.DATA2, gestor)
                        .build())
                    indices[a.clienteId] = i
                }
                is AgendaWhatsApp.Accion.Cambiar -> {
                    ops.add(ContentProviderOperation.newDelete(data)
                        .withSelection("$rawId=? AND $mime=?", arrayOf(a.raw.toString(), tipoTel))
                        .build())
                    for (n in a.numeros) ops.add(telefono(n).withValue(rawId, a.raw).build())
                }
                is AgendaWhatsApp.Accion.Borrar -> ops.add(ContentProviderOperation.newDelete(
                    ContentUris.withAppendedId(ContactsContract.RawContacts.CONTENT_URI, a.raw)).build())
            }
        }
        if (ops.isEmpty()) return emptyMap()
        val res = cr.applyBatch(ContactsContract.AUTHORITY, ops)
        val creados = LinkedHashMap<String, Long>()
        for ((id, i) in indices) {
            val uri = res.getOrNull(i)?.uri ?: continue
            val raw = try { ContentUris.parseId(uri) } catch (_: Throwable) { -1L }
            if (raw > 0) creados[id] = raw
        }
        return creados
    }
}
