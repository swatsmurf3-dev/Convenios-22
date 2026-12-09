package mx.controla.convau

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import com.getcapacitor.JSObject
import org.json.JSONArray
import org.json.JSONObject
import java.util.TimeZone
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong

/**
 * ═══════════════════════════════════════════════════════════════════
 * AccionesFicha — los botones de la ficha y el menú del cliente, en
 * Kotlin (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Hasta la v417 todo botón de la ficha viajaba a JS por 'accionCliente'
 * y JS hacía lo suyo. Ahora, ANTES de emitir, NativeSheetPlugin le
 * pregunta a esto; si Kotlin lo hace, el aviso a JS ya no sale:
 *
 *   llamar, compartir, verMapa     Intents (marcador, menú Compartir, Maps)
 *   noContactable, reactivar,      diálogo nativo con el mismo texto y la
 *   eliminar, registrarCobro       escritura con FirebaseNativeBridge.escribir
 *
 * QUÉ se hace lo decide FichaAcciones (nucleo/, comprobado contra el JS
 * real por herramientas/espejo-ficha-acciones.mjs); aquí solo el CÓMO.
 * v419: Editar lo abre FormularioNativo y WhatsApp la hoja Mensaje de
 * Kotlin (MensajeNativo); si no pueden, el botón viaja a JS como antes.
 *
 * ═══ «PENDIENTES» (v419) ═══
 * El botón (acción 'compromiso') abre los pendientes del cliente con
 * PendientesDirectos.abrirCliente, sin esperar a JS. JS se entera igual
 * con un aviso callado: abre los suyos sobre la misma pantalla (que solo
 * se repinta) y así el espejo de pendientes sigue comparando y JS sabe
 * qué cliente está abierto. Sin JS (WebView apagado) el aviso no llega y
 * no pasa nada. Si Kotlin no puede abrirlos (compuerta cerrada, cliente
 * que no está en la cartera nativa), el botón viaja a JS como antes.
 * Interruptor propio: PENDIENTES_NATIVOS.
 *
 * ═══ «WHATSAPP» (v419) ═══
 * Abre la hoja Mensaje de Kotlin (MensajeNativo) sin pasar por JS: primero
 * cierra la ficha, como hacía JS (cerrarFicha → openWaModal), y si el cierre
 * no se confirma no abre nada encima y lo dice con el mismo texto. JS se
 * entera con un aviso callado (yaAbierto) y solo apunta el cliente activo.
 * Si la hoja de Kotlin no puede (interruptor MensajeNativo.DESDE_KOTLIN
 * apagado, o el cliente no está en la cartera nativa) se sabe ANTES de
 * cerrar la ficha, y el botón viaja a JS como en la v418.
 *
 * ═══ LA COMPUERTA ═══
 * Para estas escrituras no hay «JS calculó lo mismo» en ese momento: la
 * garantía es la herramienta contra el JS real y las pruebas JUnit. La
 * compuerta es la de la migración: cartera nativa leída, el cliente en
 * ella y sesión nativa (y /zonas leído para No contactable). Si falta
 * algo, el botón viaja a JS por 'accionCliente' exactamente como antes.
 *
 * ═══ JS SE ENTERA ═══
 * El SDK Web no ve una escritura nativa hasta el eco del servidor (sin
 * señal, hasta que vuelve). Mientras tanto un cobro rápido de Hoy
 * calcularía con el cliente de antes y lo pisaría. Por eso cada
 * escritura sobre `clientes` sale también como evento 'escrituraFicha'
 * y JS la aplica en su memoria con _escAplicarLocal (lo mismo que hace
 * con las escrituras nativas de la v417): 'emitida' la pone,
 * 'rechazada' la deshace, 'confirmada' marca la operación para el
 * espejo de huellas (como hacía registrarPago).
 *
 * LOS AVISOS: los de syncBadge (que en el teléfono quedaban DEBAJO de
 * la pantalla nativa, en el WebView) salen como franja de Android sobre
 * la pantalla que se ve, con el mismo texto; vibrarExito/vibrarError
 * con los mismos patrones del plugin Haptics.
 *
 * ═══ BORRAR DESDE LA REVISIÓN DE CAMPAÑAS (v552) ═══
 * borrarCliente: el borrado de «Eliminar», sin pregunta ni franjas, para cuando la PAX dice que el
 * cliente no pertenece al portafolio del gestor (RevisionCampanasCelular). La misma compuerta.
 *
 * Interruptor: ACCIONES_NATIVAS. En false, todo botón y el menú viajan a
 * JS como en la v417.
 */
object AccionesFicha {

    private const val ACCIONES_NATIVAS = true

    /** v419: en false, «Pendientes» de la ficha vuelve a abrirse desde JS. */
    private const val PENDIENTES_NATIVOS = true

    /** Las que Kotlin sabe hacer; las demás van a JS siempre. v419: «editar» (FormularioNativo) y «whatsapp» (MensajeNativo). */
    private val NATIVAS = setOf("llamar", "compartir", "verMapa", "noContactable", "reactivar", "eliminar", "registrarCobro", "compromiso", "editar", "whatsapp")

    private val nativas = ConcurrentHashMap<String, Int>()
    @Volatile private var porJs = 0
    @Volatile private var ultimoMotivo = ""
    @Volatile private var escriturasOk = 0
    @Volatile private var escriturasFallidas = 0
    @Volatile private var ultimoFallo = ""
    @Volatile private var menuNativo = 0
    @Volatile private var menuPorJs = 0
    @Volatile private var ultimoMotivoMenu = ""
    private val ids = AtomicLong(0)

    /** null = abierta. La de las escrituras (lo que solo lee, como llamar, no pide sesión). */
    fun compuerta(): String? = when {
        !ACCIONES_NATIVAS -> "interruptor apagado (ACCIONES_NATIVAS)"
        FirebaseNativeBridge.clientesCrudosParaEspejo() == null -> "sin cartera nativa"
        !FirebaseNativeBridge.haySesionNativa() -> "sin sesión nativa"
        else -> null
    }

    private fun cliente(clave: String): Map<String, Any?>? =
        FirebaseNativeBridge.clientesCrudosParaEspejo()?.firstOrNull { it.first == clave }?.second

    private fun aJs(accion: String, motivo: String): Boolean {
        porJs++
        ultimoMotivo = "$accion: $motivo"
        return false
    }

    private fun contar(accion: String) {
        nativas[accion] = (nativas[accion] ?: 0) + 1
    }

    /**
     * La ficha (NativeSheetPlugin.crearHoja), ANTES de emitir
     * 'accionCliente'. true = lo hizo Kotlin y no se emite. Hilo
     * principal. Nunca lanza.
     */
    fun intentar(act: Activity, accion: String, clave: String, extra: Map<String, String>): Boolean {
        if (accion !in NATIVAS) return false
        return try {
            if (!ACCIONES_NATIVAS) return aJs(accion, "interruptor apagado")
            val c = cliente(clave) ?: return aJs(accion, if (FirebaseNativeBridge.clientesCrudosParaEspejo() == null) "sin cartera nativa" else "el cliente no está en la cartera nativa")
            val destino = ShellNav.activityVisible() ?: act
            when (accion) {
                "llamar" -> {
                    // Sin teléfono JS no hace nada; aquí tampoco.
                    FichaAcciones.llamar(c)?.let { abrir(destino, Intent(Intent.ACTION_DIAL, Uri.parse(it)), "llamar") }
                    contar(accion)
                    true
                }
                "compartir" -> {
                    // v456 · Con la ficha para consultar, el texto lleva lo del banco, la nota, lo que se sabe y las referencias.
                    val (texto, asunto) = if (Gala.FICHA_CONSULTA) FichaConsulta.compartir(c).let { it.texto to it.asunto }
                    else FichaAcciones.compartir(c, System.currentTimeMillis()).let { it.texto to it.asunto }
                    // Lo mismo que arma el plugin Share de Capacitor.
                    val envio = Intent(Intent.ACTION_SEND)
                    envio.putExtra(Intent.EXTRA_TEXT, texto)
                    envio.setTypeAndNormalize("text/plain")
                    envio.putExtra(Intent.EXTRA_SUBJECT, asunto)
                    val selector = Intent.createChooser(envio, "Compartir")
                    selector.addCategory(Intent.CATEGORY_DEFAULT)
                    abrir(destino, selector, "compartir")
                    contar(accion)
                    true
                }
                "verMapa" -> {
                    when (val m = FichaAcciones.mapa(c)) {
                        is FichaAcciones.Mapa.Abrir -> abrir(destino, Intent(Intent.ACTION_VIEW, Uri.parse(m.url)), "verMapa")
                        // _aviso: la franja corta de AjustesSheetPlugin.avisar.
                        is FichaAcciones.Mapa.Aviso -> avisar(m.texto, null, largo = false)
                        is FichaAcciones.Mapa.Nada -> Traza.anota("ficha.verMapa", m.motivo)
                    }
                    contar(accion)
                    true
                }
                "noContactable" -> {
                    val zonas = FirebaseNativeBridge.nodo("zonas") ?: return aJs(accion, "sin /zonas nativo")
                    ejecutar(destino, accion, FichaAcciones.noContactable(clave, c, zonas.valor))
                }
                "reactivar" -> ejecutar(destino, accion, FichaAcciones.reactivar(clave, c))
                // Ya preguntó la hoja (ClienteSheet, «¿Eliminar a …?»).
                "eliminar" -> ejecutar(destino, accion, FichaAcciones.eliminar(clave, null))
                "registrarCobro" -> ejecutar(destino, accion,
                    FichaAcciones.cobro(clave, c, extra["monto"], extra["nota"], System.currentTimeMillis(), TimeZone.getDefault()))
                // v419: los pendientes del cliente, sin esperar a JS. JS los
                // abría solo si el cliente estaba en su cartera; aquí, si está
                // en la nativa (cliente(clave) de arriba).
                "compromiso" -> {
                    if (!PENDIENTES_NATIVOS) return aJs(accion, "interruptor apagado (PENDIENTES_NATIVOS)")
                    if (!PendientesDirectos.abrirCliente(destino, clave)) return aJs(accion, "PendientesDirectos no los abrió (compuerta o sin datos)")
                    contar(accion)
                    // Callado: JS los vuelve a pedir sobre la misma pantalla,
                    // que solo se repinta, y el espejo compara.
                    NativeSheetPlugin.instancia?.avisarJsCallado(accion, clave)
                    true
                }
                // v419: el formulario de editar lo abre Kotlin (FormularioNativo),
                // sin esperar a JS. La ficha se cierra sola al tocar (ClienteSheet);
                // se abre en el siguiente cuadro, cuando ya no está. Si Kotlin no
                // puede (compuerta), el botón viaja a JS como antes.
                "editar" -> {
                    val cerrada = FormularioNativo.compuerta()
                    if (cerrada != null && !ArranqueNativo.sinJs()) return aJs(accion, cerrada)
                    contar(accion)
                    android.os.Handler(android.os.Looper.getMainLooper()).post {
                        val donde = ShellNav.activityVisible() ?: destino
                        if (!FormularioNativo.abrirEditar(donde, clave)) NativeSheetPlugin.instancia?.emitirAccionCliente("editarDesdeMenu", clave, emptyMap())
                    }
                    true
                }
                // v419: la hoja Mensaje de Kotlin, con la ficha cerrada antes.
                "whatsapp" -> {
                    if (!MensajeNativo.puedeAbrirCliente(clave)) return aJs(accion, "la hoja Mensaje de Kotlin no puede abrirlo (" +
                        (if (!MensajeNativo.DESDE_KOTLIN) "interruptor apagado" else "el cliente no está en la cartera nativa") + ")")
                    val fm = (destino as? androidx.fragment.app.FragmentActivity)?.supportFragmentManager
                    if (!ShellNav.descartarHoja("clienteSheet", fm)) {
                        // El mismo aviso de JS (siCerro): sin cierre confirmado no se abre nada encima.
                        avisar("No se pudo cerrar la ficha. Tócalo otra vez.", null, largo = false)
                        contar(accion)
                        return true
                    }
                    if (!MensajeNativo.abrirCliente(ShellNav.activityVisible() ?: destino, clave)) {
                        avisar("No se pudo abrir Mensaje: " + MensajeNativo.ultimoMotivo(), null, largo = false)
                    }
                    contar(accion)
                    // Callado: JS solo apunta el cliente activo (index.html, yaAbierto).
                    NativeSheetPlugin.instancia?.avisarJsCallado(accion, clave)
                    true
                }
                else -> false
            }
        } catch (err: Throwable) {
            Traza.anota("ficha.accion.$accion", err)
            aJs(accion, "error: " + err.javaClass.simpleName)
        }
    }

    private fun abrir(act: Activity, intent: Intent, que: String) {
        try {
            act.startActivity(intent)
        } catch (err: Throwable) {
            // Como el puente de Capacitor: sin app que lo abra, no pasa nada.
            Traza.anota("ficha.$que", err)
        }
    }

    /** Un plan de FichaAcciones. false = va a JS. */
    private fun ejecutar(act: Activity, accion: String, plan: FichaAcciones.Plan): Boolean = when (plan) {
        is FichaAcciones.Plan.AJs -> aJs(accion, plan.motivo)
        is FichaAcciones.Plan.SoloAviso -> {
            avisar(plan.aviso.texto, plan.aviso.vibra)
            contar(accion)
            true
        }
        is FichaAcciones.Plan.Escritura -> {
            val cerrada = compuerta()
            if (cerrada != null) {
                aJs(accion, cerrada)
            } else {
                contar(accion)
                val pregunta = plan.confirmar
                if (pregunta == null) escribirZona(accion, plan)
                else preguntar(act, pregunta) { escribirZona(accion, plan) }
                true
            }
        }
    }

    /** window._confirmar sin título: los botones de ShellPlugin.confirmar. */
    private fun preguntar(act: Activity, mensaje: String, alAceptar: () -> Unit) {
        AlertDialog.Builder(act)
            .setMessage(mensaje)
            .setPositiveButton("Continuar") { _, _ ->
                try { alAceptar() } catch (err: Throwable) { Traza.anota("ficha.preguntar", err) }
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    /** `if(!ZONAS.includes(ZONA_NC)) try{ await push(ZREF, ZONA_NC) }catch{}`: pase lo que pase, sigue. */
    private fun escribirZona(accion: String, plan: FichaAcciones.Plan.Escritura) {
        val zona = plan.zonaNueva
        if (zona == null) {
            escribirCliente(accion, plan)
            return
        }
        val em = FirebaseNativeBridge.escribir("push", "zonas", zona) { error ->
            if (error != null) Traza.anota("ficha.zonaNueva", error)
            escribirCliente(accion, plan)
        }
        if (em.motivo != null) {
            Traza.anota("ficha.zonaNueva", em.motivo ?: "")
            escribirCliente(accion, plan)
        }
    }

    /**
     * La escritura de un plan sobre `clientes`. v552: devuelve por qué el SDK no la aceptó (null = salió); sin
     * `conAvisos` no salen las franjas (la revisión de campañas: lo dice su hoja) y `alRechazar` se entera si
     * Firebase la rechaza después, con su motivo.
     */
    private fun escribirCliente(
        accion: String,
        plan: FichaAcciones.Plan.Escritura,
        conAvisos: Boolean = true,
        alRechazar: ((String) -> Unit)? = null,
    ): String? {
        if (conAvisos) plan.enCurso?.let { avisar(it, null) }
        if (plan.tipo == "remove") FichaCompleta.olvidarFoto(plan.ruta.substringAfter('/'))
        val id = "k" + ids.incrementAndGet()
        val em = FirebaseNativeBridge.escribir(plan.tipo, plan.ruta, plan.valor) { error ->
            if (error != null) {
                escriturasFallidas++
                ultimoFallo = "$accion: $error"
                avisarJs(id, "rechazada", plan)
                if (conAvisos) avisar(plan.fallo.texto, plan.fallo.vibra)
                alRechazar?.invoke(error)
            } else {
                escriturasOk++
                avisarJs(id, "confirmada", plan)
                borrarDespues(plan.despues, 0) { if (conAvisos) avisar(plan.exito.texto, plan.exito.vibra) }
            }
        }
        if (em.motivo != null) {
            // El SDK no la aceptó: como un update() que lanza en JS.
            escriturasFallidas++
            ultimoFallo = "$accion: " + em.motivo
            if (conAvisos) avisar(plan.fallo.texto, plan.fallo.vibra)
            return em.motivo
        }
        avisarJs(id, "emitida", plan)
        return null
    }

    /**
     * v552 · Borra al cliente sin preguntar ni avisar, con lo mismo que «Eliminar cliente» (FichaAcciones.eliminar:
     * `clientes/<k>` y luego sus fotos), y JS se entera igual ('escrituraFicha'). Lo usa la revisión de campañas cuando
     * la PAX dice que no pertenece al portafolio del gestor (RevisionCampanas.BORRAR_NO_PORTAFOLIO, Angel, 9-dic): lo que
     * se ve es el renglón de la hoja «Campañas». null = la escritura salió (con la persistencia en disco llega aunque no
     * haya señal); si no, por qué no se escribió nada. `alRechazar`: Firebase la rechazó después, con su motivo. Hilo
     * principal. Nunca lanza.
     */
    fun borrarCliente(clave: String, alRechazar: (String) -> Unit): String? {
        return try {
            compuerta()?.let { return it }
            if (cliente(clave) == null) return "el cliente no está en la cartera nativa"
            when (val plan = FichaAcciones.eliminar(clave, null)) {
                is FichaAcciones.Plan.Escritura -> escribirCliente("borrarCliente", plan, conAvisos = false, alRechazar = alRechazar)
                is FichaAcciones.Plan.AJs -> plan.motivo
                is FichaAcciones.Plan.SoloAviso -> plan.aviso.texto
            }
        } catch (err: Throwable) {
            Traza.anota("ficha.borrarCliente", err)
            err.javaClass.simpleName + ": " + (err.message ?: "")
        }
    }

    /** fotosBorrarTodas: uno tras otro, y los errores se tragan (como sus try/catch). */
    private fun borrarDespues(rutas: List<String>, i: Int, alFinal: () -> Unit) {
        if (i >= rutas.size) {
            alFinal()
            return
        }
        if (rutas[i].startsWith("fotosClientes/")) FichaCompleta.olvidarFoto(rutas[i].substringAfter('/'))
        val em = FirebaseNativeBridge.escribir("remove", rutas[i], null) { error ->
            if (error != null) Traza.anota("ficha.borrarDespues", error)
            borrarDespues(rutas, i + 1, alFinal)
        }
        if (em.motivo != null) borrarDespues(rutas, i + 1, alFinal)
    }

    /**
     * 'escrituraFicha' a JS, solo para `clientes`: {fase, id, tipo, ruta,
     * valorJson, marca}. Un remove de clientes/{k} va como update de
     * `clientes` con {k: null}, que es lo que sabe aplicar _escAplicarLocal.
     */
    private fun avisarJs(id: String, fase: String, plan: FichaAcciones.Plan.Escritura) {
        try {
            if (!plan.ruta.startsWith("clientes/")) return
            val d = JSObject()
            d.put("fase", fase)
            d.put("id", id)
            if (fase == "emitida") {
                if (plan.tipo == "remove") {
                    d.put("tipo", "update")
                    d.put("ruta", "clientes")
                    d.put("valorJson", JSONObject().put(plan.ruta.substringAfter('/'), JSONObject.NULL).toString())
                } else {
                    d.put("tipo", plan.tipo)
                    d.put("ruta", plan.ruta)
                    d.put("valorJson", aJson(plan.valor).toString())
                }
            }
            if (fase == "confirmada" && plan.marca != null) d.put("marca", plan.marca)
            NativeSheetPlugin.instancia?.emitirEscrituraFicha(d)
        } catch (err: Throwable) {
            Traza.anota("ficha.avisarJs", err)
        }
    }

    // ── Los avisos ─────────────────────────────────────────────────

    /**
     * syncBadge con franja de Android sobre la pantalla que se ve, y la
     * vibración de vibrarExito/vibrarError. `vibra` null = no vibra.
     */
    private fun avisar(texto: String, vibra: Boolean?, largo: Boolean = true) {
        val act = ShellNav.activityVisible() ?: return
        try {
            act.runOnUiThread {
                try {
                    val raiz = act.findViewById<android.view.View>(android.R.id.content) ?: return@runOnUiThread
                    com.google.android.material.snackbar.Snackbar.make(raiz, texto,
                        if (largo) com.google.android.material.snackbar.Snackbar.LENGTH_LONG
                        else com.google.android.material.snackbar.Snackbar.LENGTH_SHORT).show()
                } catch (err: Throwable) {
                    Traza.anota("ficha.avisar", err)
                }
            }
        } catch (err: Throwable) {
            Traza.anota("ficha.avisar", err)
        }
        if (vibra != null) vibrar(act.applicationContext, vibra)
    }

    /** Los patrones de HapticsNotificationType (SUCCESS / ERROR) del plugin Haptics. */
    private fun vibrar(ctx: Context, exito: Boolean) {
        try {
            val v = ctx.getSystemService(Context.VIBRATOR_SERVICE) as? android.os.Vibrator ?: return
            val tiempos = if (exito) longArrayOf(0, 35, 65, 21) else longArrayOf(0, 27, 45, 50)
            val fuerzas = if (exito) intArrayOf(0, 250, 0, 180) else intArrayOf(0, 120, 0, 250)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(android.os.VibrationEffect.createWaveform(tiempos, fuerzas, -1))
            } else {
                @Suppress("DEPRECATION")
                v.vibrate(tiempos, -1)
            }
        } catch (err: Throwable) {
            Traza.anota("ficha.vibrar", err)
        }
    }

    // ── El menú del cliente de Cartera ─────────────────────────────

    /**
     * CarteraSheet (por ShellNav.menuCliente), ANTES de emitir
     * 'menuCliente'. El menú de JS era HTML dentro del WebView, debajo de
     * la pantalla de Cartera: no se veía. true = se abrió el nativo.
     * `verFicha` abre la ficha como el toque de la fila. Nunca lanza.
     */
    fun menuCliente(act: Activity, clave: String, verFicha: () -> Unit): Boolean {
        return try {
            if (!ACCIONES_NATIVAS) return menuAJs("interruptor apagado")
            val c = cliente(clave) ?: return menuAJs("sin cartera nativa o el cliente no está")
            val opciones = FichaAcciones.menu(clave, c) ?: return menuAJs("nombre o clave que el menú de JS arma distinto")
            if (act.isFinishing || act.isDestroyed) return menuAJs("la pantalla se está cerrando")
            val nombre = c["nombre"] as? String ?: ""
            AlertDialog.Builder(act)
                .setItems(opciones.map { it.rotulo }.toTypedArray()) { _, cual ->
                    try {
                        elegir(act, clave, nombre, opciones[cual].valor, verFicha)
                    } catch (err: Throwable) {
                        Traza.anota("ficha.menu.elegir", err)
                    }
                }
                .setNegativeButton("Cancelar", null)
                .show()
            menuNativo++
            true
        } catch (err: Throwable) {
            Traza.anota("ficha.menu", err)
            menuAJs("error: " + err.javaClass.simpleName)
        }
    }

    private fun menuAJs(motivo: String): Boolean {
        menuPorJs++
        ultimoMotivoMenu = motivo
        return false
    }

    private fun elegir(act: Activity, clave: String, nombre: String, valor: String, verFicha: () -> Unit) {
        val plugin = NativeSheetPlugin.instancia
        when (valor) {
            "ficha" -> verFicha()
            // v419: el formulario nativo (FormularioNativo); si no puede, openEditModal(k) de JS como antes.
            "editar" -> if (!FormularioNativo.abrirEditar(act, clave)) plugin?.emitirAccionCliente("editarDesdeMenu", clave, emptyMap())
            "noContactable", "reactivar" ->
                if (!intentar(act, valor, clave, emptyMap())) plugin?.emitirAccionCliente(valor, clave, emptyMap())
            "eliminar" -> {
                // eliminarCliente(k, nombre): pregunta y luego eliminarClienteSinPreguntar.
                val pregunta = FichaAcciones.preguntaEliminarMenu(nombre)
                if (compuerta() == null && cliente(clave) != null) {
                    ejecutar(act, "eliminar", FichaAcciones.eliminar(clave, pregunta))
                } else {
                    aJs("eliminar", compuerta() ?: "el cliente no está en la cartera nativa")
                    preguntar(act, pregunta) { plugin?.emitirAccionCliente("eliminar", clave, emptyMap()) }
                }
            }
            else -> Traza.anota("ficha.menu", "opción desconocida: $valor")
        }
    }

    private fun aJson(v: Any?): Any = when (v) {
        null -> JSONObject.NULL
        is Map<*, *> -> {
            val o = JSONObject()
            for ((k, x) in v) o.put(k.toString(), aJson(x))
            o
        }
        is List<*> -> {
            val a = JSONArray()
            for (x in v) a.put(aJson(x))
            a
        }
        else -> v
    }

    /** Para Ajustes → Permisos. */
    fun resumen(): JSObject {
        val o = JSObject()
        o.put("activo", ACCIONES_NATIVAS)
        val n = JSObject()
        for ((k, x) in nativas) n.put(k, x)
        o.put("nativas", n)
        o.put("porJs", porJs)
        o.put("ultimoMotivo", ultimoMotivo)
        o.put("escriturasOk", escriturasOk)
        o.put("escriturasFallidas", escriturasFallidas)
        o.put("ultimoFallo", ultimoFallo)
        o.put("menuNativo", menuNativo)
        o.put("menuPorJs", menuPorJs)
        o.put("ultimoMotivoMenu", ultimoMotivoMenu)
        o.put("compuerta", compuerta() ?: "")
        return o
    }
}
