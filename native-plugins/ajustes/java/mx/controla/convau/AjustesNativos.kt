package mx.controla.convau

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.JSObject

/**
 * ═══════════════════════════════════════════════════════════════════
 * AjustesNativos — Ajustes y la pestaña Mensajes, desde Kotlin (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Paso 7 de MIGRACION.md. Hasta la v418 la lista de Ajustes, la de la
 * pestaña Mensajes y cada panel los armaba JS («AJUSTES NATIVA» de
 * index.html) y cada toque volvía a JS a hacer el trabajo. Ahora:
 *
 *   · La barra de abajo abre Ajustes y Mensajes EN EL MISMO TOQUE
 *     (ShellNav.registrarAbrirSinEsperar), sin esperar a JS. Si ya están
 *     abiertas, se repintan en sitio.
 *   · Las filas, los subtítulos vivos y el esquema de cada panel salen de
 *     AjustesContrato.kt (los textos de JS, con JUnit contra el JS real).
 *   · Cada acción la hace Kotlin: zonas (agregar, borrar, repetidas, las
 *     que ya usan los clientes, agrupar y deshacer) con FirebaseNativeBridge;
 *     plantillas en `plantillasMensajes`; firma, avisos y modo sol en
 *     PrefsNativas (que avisa a JS); los avisos se reprograman en
 *     AvisosNativos y AvisosCompromisos; la memoria en MemoriaIA; el
 *     diagnóstico, en DiagnosticoNativo; el Centro de envío, en
 *     CentroEnvioNativo.
 *   · JS ya no arma Ajustes: pregunta AjustesSheetPlugin.modo() y le pide
 *     a Kotlin que abra (abrirNativo). Lo que JS sigue haciendo es
 *     ENTERARSE: `ajAvisoCambiado` (reprograma lo suyo), `ajMemoriaVaciada`
 *     (borra su copia) y `ajPideDiagnosticoJs` (manda sus textos).
 *
 * LO QUE TODAVÍA ES DE OTRA PIEZA (puntos de enganche, abajo):
 *   «Mi cuenta» (el panel es de aquí; el cambio de contraseña y el correo
 *   de la sesión, de LoginNativo) y «Cambiar de gestor» → pieza de login;
 *   «Mensaje a un número libre» y «Asistente de respuesta» → pieza Mensaje
 *   (MensajeNativo.abrirLibre). Mientras esos ganchos estén vacíos, con JS
 *   la fila se le pasa a JS como en la v418 (evento `ajFila`); sin JS se
 *   dice que todavía no está.
 *
 * INTERRUPTOR: ACTIVO = false devuelve la v418 completa: el plugin vuelve
 * a pintar lo que manda JS, la barra no se registra y nada de aquí corre.
 */
object AjustesNativos {

    /** Interruptor de emergencia. false = v418 exacta. */
    const val ACTIVO = true

    // ── Puntos de enganche con las otras piezas de la v419 ─────────
    // Los llena quien integra, con una línea cada uno, por ejemplo:
    //   AjustesNativos.cambiarMiContrasena = { a, n, r, fin ->
    //       LoginNativo.cambiarMiContrasena(a, n, r) { av ->
    //           fin(AjustesNativos.AvisoCuenta(av.texto, av.tono, av.vibrar, av.limpiar)) } }
    //   AjustesNativos.cambiarDeGestor = { act, ya -> LoginNativo.cambiarDeGestor(act, ya) }
    //   AjustesNativos.correoDeLaSesion = { LoginNativo.correoDeLaSesion() }
    //   AjustesNativos.abrirMensajeLibre = { act, p -> MensajeNativo.abrirLibre(act, p) }

    /**
     * El resultado de cambiar la contraseña (AvisoCuenta de LoginNativo):
     * la franja, si vibra ("exito", "error" o "" — en JS vibrarExito /
     * vibrarError) y si se vacían los tres campos (solo al lograrlo).
     */
    class AvisoCuenta(val texto: String, val tono: String, val vibrar: Any?, val limpiar: Boolean)

    /**
     * LoginNativo.cambiarMiContrasena(actual, nueva, repetir, alTerminar):
     * valida, reautentica y cambia (lo que hacía _ajPasswordCambiar).
     * Vacío = «Mi cuenta» va a JS como en la v418 (o avisa sin JS).
     */
    @Volatile var cambiarMiContrasena: ((String, String, String, (AvisoCuenta) -> Unit) -> Unit)? = null

    /** LoginNativo.correoDeLaSesion(): «Sesión iniciada como». Vacío o null = «—». */
    @Volatile var correoDeLaSesion: (() -> String?)? = null

    /**
     * LoginNativo.cambiarDeGestor(act, yaConfirmado). Se llama con true:
     * la pregunta ya la hizo el diálogo de la fila (CONFIRMAR_GESTOR).
     */
    @Volatile var cambiarDeGestor: ((Activity, Boolean) -> Unit)? = null

    /** MensajeNativo.abrirLibre(act, proposito): 'cobrar' (número libre) o 'responder'. */
    @Volatile var abrirMensajeLibre: ((Activity, String) -> Unit)? = null

    /** Opcional: el nombre de un gestor si la pieza de login publica su tabla. */
    @Volatile var nombreDeGestor: ((String) -> String?)? = null

    const val DUENO_KOTLIN = "kotlin"
    const val DUENO_JS = "js"

    @Volatile private var ctxApp: Context? = null
    @Volatile var destinoLista: String = ShellNav.TAB_AJUSTES
        private set

    /** El panel de Kotlin que está en pantalla ("" = ninguno). */
    @Volatile var panelActivo: String = ""
        private set
    @Volatile private var mensaje: Pair<String, String> = "" to ""
    /** _grpPropuesta: la propuesta de agrupar, hasta Aplicar, Cancelar o recalcular. */
    @Volatile private var calculada: AjustesContrato.Calculada? = null
    /** _zonasRecuperando: un toque, no dos. */
    @Volatile private var zonasOcupado = false
    @Volatile private var buildIa: String? = null

    private fun ctx(): Context? = ctxApp ?: PrefsNativas.contexto()

    /** Lo llama AjustesSheetPlugin.load(). */
    fun instalar(ctx: Context) {
        if (!ACTIVO) return
        ctxApp = ctx.applicationContext
        PrefsNativas.iniciar(ctx)
        ShellNav.registrarAbrirSinEsperar(ShellNav.TAB_AJUSTES) { act -> abrirLista(act, ShellNav.TAB_AJUSTES) }
        ShellNav.registrarAbrirSinEsperar(ShellNav.TAB_MENSAJES) { act -> abrirLista(act, ShellNav.TAB_MENSAJES) }
        // index.html repintaba la fila y el panel de zonas en cada lectura
        // de `zonas` (_ajRefrescar y _ajRefrescarPanelZonas).
        FirebaseNativeBridge.alCambiarNodo("zonas", "ajustesNativos") {
            ShellNav.enPrincipal {
                repintarLista()
                if (panelActivo == "zonas") repintarPanel("zonas", null)
            }
        }
        FirebaseNativeBridge.alCambiarNodo("clientes", "centroEnvioNativo") { CentroEnvioNativo.alCambiarLaCartera() }
        // v465 · Los intentos de contacto compartidos: con cada lectura de su
        // nodo, subir lo que falta arriba (aquí porque esto corre al cargar los
        // plugins, con WebView o sin él).
        try { IntentosCompartidos.instalar(ctx) } catch (e: Throwable) { Traza.anota("AjustesNativos.intentos", e) }
        // v520 · La agenda y WhatsApp (Gala.AGENDA_WHATSAPP): revisar con cada lectura de
        // `clientes`, y la fila de Ajustes se repinta cuando cambia lo que dice.
        try {
            AgendaContactos.instalar(ctx)
            if (Gala.AGENDA_WHATSAPP) AgendaContactos.alCambiar("ajustesNativos") { repintarSiCambioAgenda() }
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.agenda", e)
        }
    }

    // ═════════════════════════════════════════════════════════════════
    // LA LISTA (Ajustes y la pestaña Mensajes)
    // ═════════════════════════════════════════════════════════════════

    private fun ahora(): Long = System.currentTimeMillis()

    private fun zonasActuales(): List<Any?> = AjustesContrato.zonasDelNodo(FirebaseNativeBridge.nodo("zonas")?.valor)

    private fun cartera(): List<AgruparZonas.Cli> =
        CarteraContrato.enOrdenDeJs(FirebaseNativeBridge.clientesCrudosParaEspejo() ?: emptyList())
            .map { AgruparZonas.Cli(it.first, it.second) }

    /** BUILD_IA, leído de la copia de www/ que va dentro del APK (sirve sin JS). */
    private fun build(): String {
        buildIa?.let { return it }
        val c = ctx() ?: return ""
        val leido = try {
            c.assets.open("public/ia-mensajes.js").bufferedReader(Charsets.UTF_8).use { r ->
                var hallado = ""
                while (true) {
                    val l = r.readLine() ?: break
                    val m = Regex("""^\s*(?:export\s+)?const\s+BUILD_IA\s*=\s*(['"])(.*)\1\s*;""").find(l)
                    if (m != null) { hallado = m.groupValues[2]; break }
                }
                hallado
            }
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.build", e)
            ""
        }
        buildIa = leido
        return leido
    }

    private fun nombreGestor(): String? {
        val id = FirebaseNativeBridge.gestorActivo().ifEmpty { PrefsNativas.texto("gestorActivo") }
        if (id.isEmpty()) return null
        return try { nombreDeGestor?.invoke(id) } catch (e: Throwable) { Traza.anota("AjustesNativos.nombreDeGestor", e); null }
            ?: AjustesContrato.NOMBRE_GESTOR[id]
    }

    fun elementos(destino: String): List<Map<String, Any?>> {
        if (destino == ShellNav.TAB_MENSAJES) {
            val filas = AjustesContrato.elementosMensajes(CentroEnvio.subtituloFila(PrefsNativas.leer(CentroEnvio.claveAvance(ahora()))))
            // v558 · Con «Ocultar datos sensibles», sin el Centro de envío (cada cliente va con su cifra).
            return if (ctx()?.let { GalaEstado.privado(it) } == true) Privado.mensajes(filas) else filas
        }
        val c = ctx()
        val memoria = if (c != null) try { MemoriaIA.todo(c) } catch (e: Throwable) { Traza.anota("AjustesNativos.memoria", e); emptyMap() } else emptyMap()
        val lista = AjustesContrato.elementosAjustes(
            subZonas = AjustesContrato.subZonas(zonasActuales().size),
            subPermisos = if (c != null) AjustesContrato.permisosResumen(DiagnosticoNativo.estadoCamara(c), DiagnosticoNativo.estadoUbicacion(c))
                else "Toca para revisar o pedirlos",
            modoSol = PrefsNativas.leer("modoSol") == "1",
            subMemoria = AjustesContrato.subMemoria(AjustesContrato.diagnosticoMemoria(memoria)),
            subGestor = AjustesContrato.subGestor(nombreGestor()),
            subVersion = AjustesContrato.subVersion(build()),
        )
        // v520 · «Quitar mis clientes de la agenda», con su estado, debajo de Permisos
        // (Gala.AGENDA_WHATSAPP). Va aquí y no en AjustesContrato: esa lista es el espejo de JS.
        val agenda = if (Gala.AGENDA_WHATSAPP && c != null) filaAgenda(c) else null
        filaAgendaPintada = agenda?.let { JsonPuro.escribir(it) }
        // v537 · «Batería sin restricciones», con su estado, también debajo de Permisos
        // (Gala.PEDIR_BATERIA). Por lo mismo que la agenda, fuera de AjustesContrato.
        val bateria = if (Gala.PEDIR_BATERIA && c != null) filaBateria(c) else null
        filaBateriaPintada = bateria?.let { JsonPuro.escribir(it) }
        // v538 · «Lo que grabó el Bluebird» (Gala.GRABAR_PAX): lo que hay en Firebase y «Compartir».
        // Solo con un Bluebird con el lector; se vuelve a leer como mucho cada minuto.
        val grabado = if (Gala.GRABAR_PAX) filaGrabado() else null
        filaGrabadoPintada = grabado?.let { JsonPuro.escribir(it) }
        if (Gala.GRABAR_PAX) revisarGrabado()
        // v541 · «Chats grabados de WhatsApp» (Gala.GRABAR_WHATSAPP): lo que hay en el celular y
        // «Compartir». Solo si el lector de WhatsApp se ha prendido en este teléfono o hay algo grabado.
        val chats = if (Gala.GRABAR_WHATSAPP && c != null) filaChats(c) else null
        filaChatsPintada = chats?.let { JsonPuro.escribir(it) }
        if (Gala.GRABAR_WHATSAPP && c != null) revisarChats(c)
        // v558 · «Ocultar datos sensibles» (Gala.PRIVACIDAD), la primera: se prende con prisa. Los chats
        // grabados y lo del Bluebird no enseñan a nadie: solo cuántos hay.
        val oculta = if (Gala.PRIVACIDAD && c != null) Privado.fila(GalaEstado.privado(c)) else null
        val extra = listOfNotNull(oculta, agenda, bateria, grabado, chats)
        if (extra.isEmpty()) return lista
        val i = lista.indexOfFirst { it["clave"] == "permisos" }
        return if (i < 0) lista + extra else lista.subList(0, i + 1) + extra + lista.subList(i + 1, lista.size)
    }

    // ── v537 · La batería sin restricciones (Gala.PEDIR_BATERIA) ────

    /** Lo último que se pintó de la fila de la batería (para repintar solo si cambia). */
    @Volatile private var filaBateriaPintada: String? = null

    private fun filaBateria(c: Context): Map<String, Any?>? = try {
        GalaBateria.fila(c)
    } catch (e: Throwable) {
        Traza.anota("AjustesNativos.filaBateria", e)
        null
    }

    /** ¿La fila de la batería diría otra cosa que la pintada? (de vuelta del diálogo de Android) */
    private fun cambioBateria(c: Context): Boolean {
        if (!Gala.PEDIR_BATERIA) return false
        val f = filaBateria(c) ?: return false
        return JsonPuro.escribir(f) != filaBateriaPintada
    }

    // ── v538 · Lo que grabó el Bluebird (Gala.GRABAR_PAX) ───────────

    /** Lo último que se pintó de la fila de lo grabado (para repintar solo si cambia). */
    @Volatile private var filaGrabadoPintada: String? = null

    private fun filaGrabado(): Map<String, Any?>? = try {
        GrabadoPaxNube.fila()
    } catch (e: Throwable) {
        Traza.anota("AjustesNativos.filaGrabado", e)
        null
    }

    /** Lee otra vez lo grabado (si toca); si la fila dice otra cosa y Ajustes sigue abierta, se repinta. */
    private fun revisarGrabado() {
        try {
            GrabadoPaxNube.revisar {
                if (ACTIVO && destinoLista == ShellNav.TAB_AJUSTES && AjustesSheet.yaEstaAbierta() &&
                    filaGrabado()?.let { JsonPuro.escribir(it) } != filaGrabadoPintada
                ) {
                    repintarLista()
                }
            }
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.revisarGrabado", e)
        }
    }

    // ── v541 · Los chats grabados de WhatsApp (Gala.GRABAR_WHATSAPP) ──

    /** Lo último que se pintó de la fila de los chats grabados (para repintar solo si cambia). */
    @Volatile private var filaChatsPintada: String? = null

    private fun filaChats(c: Context): Map<String, Any?>? = try {
        GrabadoWhatsApp.fila(c)
    } catch (e: Throwable) {
        Traza.anota("AjustesNativos.filaChats", e)
        null
    }

    /** ¿La fila de los chats diría otra cosa que la pintada? (de vuelta de los ajustes de Android) */
    private fun cambioChats(c: Context): Boolean = filaChats(c)?.let { JsonPuro.escribir(it) } != filaChatsPintada

    /** Lee otra vez lo grabado en el celular (si toca); si la fila dice otra cosa y Ajustes sigue abierta, se repinta. */
    private fun revisarChats(c: Context) {
        try {
            GrabadoWhatsApp.revisar(c) {
                if (ACTIVO && destinoLista == ShellNav.TAB_AJUSTES && AjustesSheet.yaEstaAbierta() &&
                    filaChats(c)?.let { JsonPuro.escribir(it) } != filaChatsPintada
                ) {
                    repintarLista()
                }
            }
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.revisarChats", e)
        }
    }

    // ── v520 · La agenda y WhatsApp (Gala.AGENDA_WHATSAPP) ──────────

    /** Lo último que se pintó de la fila de la agenda (para repintar solo si cambia). */
    @Volatile private var filaAgendaPintada: String? = null

    private fun filaAgenda(c: Context): Map<String, Any?>? = try {
        AgendaContactos.fila(c)
    } catch (e: Throwable) {
        Traza.anota("AjustesNativos.filaAgenda", e)
        null
    }

    /** La lista de Ajustes abierta y la fila de la agenda dice otra cosa: se repinta. */
    private fun repintarSiCambioAgenda() {
        if (!ACTIVO || !Gala.AGENDA_WHATSAPP || destinoLista != ShellNav.TAB_AJUSTES || !AjustesSheet.yaEstaAbierta()) return
        val c = ctx() ?: return
        val f = filaAgenda(c) ?: return
        if (JsonPuro.escribir(f) != filaAgendaPintada) repintarLista()
    }

    /** AjustesSheet.onResume: al volver (de los ajustes de Android, de otra pantalla) la fila puede haber cambiado. */
    fun alVolverALista() {
        if (!ACTIVO) return
        try {
            val c = ctx() ?: return
            // v537 · La batería primero: si su fila cambió, el repintado lleva también la de la agenda.
            if (Gala.PEDIR_BATERIA && destinoLista == ShellNav.TAB_AJUSTES && AjustesSheet.yaEstaAbierta() && cambioBateria(c)) {
                if (Gala.AGENDA_WHATSAPP && AgendaContactos.permitido(c)) AgendaContactos.revisarLuego()
                repintarLista()
                return
            }
            // v541 · De Accesibilidad: si «Conv·AU · WhatsApp» se prendió o se apagó, la fila de los chats lo dice.
            if (Gala.GRABAR_WHATSAPP && destinoLista == ShellNav.TAB_AJUSTES && AjustesSheet.yaEstaAbierta() && cambioChats(c)) {
                if (Gala.AGENDA_WHATSAPP && AgendaContactos.permitido(c)) AgendaContactos.revisarLuego()
                repintarLista()
                return
            }
            if (!Gala.AGENDA_WHATSAPP) return
            if (AgendaContactos.permitido(c)) AgendaContactos.revisarLuego()
            repintarSiCambioAgenda()
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.alVolverALista", e)
        }
    }

    private fun agendaPermitir(act: Activity) {
        val a = act as? AjustesSheet
        if (a == null) {
            avisar(act, "Abre Ajustes para dar el permiso de contactos.")
            return
        }
        AgendaContactos.permitir(a, { permisos, alTerminar -> a.pedirPermisos(permisos, alTerminar) }) { texto ->
            avisar(a, texto)
            repintarLista()
        }
    }

    private fun agendaQuitar(act: Activity) {
        AgendaContactos.quitar { texto ->
            avisar(act, texto)
            repintarLista()
        }
        repintarLista()
    }

    fun bundleLista(destino: String): Bundle = Bundle().apply {
        putString(AjustesSheet.EXTRA_ELEMENTOS, JsonPuro.escribir(elementos(destino)))
        putString(AjustesSheet.EXTRA_TITULO, if (destino == ShellNav.TAB_MENSAJES) "Mensajes" else "Ajustes")
        putString(AjustesSheet.EXTRA_TAB, destino)
        putString(AjustesSheet.EXTRA_DUENO, DUENO_KOTLIN)
    }

    /**
     * Abre (o repinta) la lista. Lo llaman la barra, JS (abrirNativo) y el
     * plugin cuando JS todavía manda su contrato. true = se encargó Kotlin.
     */
    fun abrirLista(act: Activity, destino: String): Boolean {
        if (!ACTIVO) return false
        return try {
            destinoLista = if (destino == ShellNav.TAB_MENSAJES) ShellNav.TAB_MENSAJES else ShellNav.TAB_AJUSTES
            val datos = bundleLista(destinoLista)
            if (AjustesSheet.yaEstaAbierta()) {
                AjustesSheet.actualizarSiEstaAbierta(datos)
                ShellNav.destinoRepintadoEnSitio()
                return true
            }
            if (!ShellNav.puedeLanzar("AjustesSheet")) return true
            act.startActivity(Intent(act, AjustesSheet::class.java).putExtras(datos).apply {
                addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            })
            true
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.abrirLista", e)
            false
        }
    }

    fun repintarLista() {
        if (!ACTIVO || !AjustesSheet.yaEstaAbierta()) return
        try {
            AjustesSheet.actualizarSiEstaAbierta(bundleLista(destinoLista))
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.repintarLista", e)
        }
    }

    /** La franja de Android sobre la pantalla de arriba. */
    private fun avisar(act: Activity?, texto: String) {
        val a = ShellNav.activityVisible() ?: act ?: return
        try {
            com.google.android.material.snackbar.Snackbar.make(
                a.findViewById(android.R.id.content), texto, com.google.android.material.snackbar.Snackbar.LENGTH_LONG
            ).show()
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.avisar", e)
        }
    }

    /**
     * Una fila que todavía es de otra pieza: con JS se le pasa como en la
     * v418 (JS la atiende en _ajFilaTocada); sin JS se dice.
     */
    private fun aJs(act: Activity, clave: String, que: String, falta: String) {
        val r = if (ArranqueNativo.sinJs()) AjustesSheetPlugin.SIN_PUENTE
        else AjustesSheetPlugin.emitirEvento("ajFila", JSObject().apply { put("clave", clave); put("valor", "") })
        if (r != AjustesSheetPlugin.ENVIADO) {
            Traza.anota("AjustesNativos.aJs", "$clave: $r")
            avisar(act, "«$que» todavía no funciona sin JS: falta $falta. ($r)")
        }
    }

    private fun gancho(act: Activity, que: String, bloque: () -> Unit) {
        try {
            bloque()
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.gancho", e)
            avisar(act, "No se pudo abrir «$que»: " + (e.message ?: e.javaClass.simpleName))
        }
    }

    /** _ajFilaTocada(clave). */
    fun alTocarFila(act: Activity, clave: String) {
        when (clave) {
            "directos" -> abrirMensaje(act, "cobrar", "Mensaje a un número libre")
            "responder" -> abrirMensaje(act, "responder", "Asistente de respuesta")
            "envio" -> if (CentroEnvioNativo.ACTIVO) abrirPanel(act, "envio")
                else aJs(act, clave, "Centro de envío de WhatsApp", "encender CentroEnvioNativo.ACTIVO")
            "gestor" -> {
                val g = cambiarDeGestor
                if (g != null) gancho(act, "Cambiar de gestor") { g(act, true) }
                else aJs(act, clave, "Cambiar de gestor", "la pieza de login (LoginNativo.cambiarDeGestor)")
            }
            "cuenta" -> if (cambiarMiContrasena != null) abrirPanel(act, "cuenta")
                else aJs(act, clave, "Mi cuenta", "la pieza de login (LoginNativo.cambiarMiContrasena)")
            // v459: sin sesión nativa, Zonas y Plantillas los guarda JS (panelDeJs).
            "zonas", "plantillas" -> if (panelDeJs(clave)) aJs(act, clave, AjustesContrato.titulo(clave), "la sesión nativa de Firebase")
                else abrirPanel(act, clave)
            "firma", "avisos", "permisos" -> abrirPanel(act, clave)
            "solCambiar" -> cambiarModoSol()
            Privado.CLAVE_CAMBIAR -> cambiarPrivado()
            "memoriaVaciar" -> vaciarMemoria()
            // v520 · La fila de la agenda (Gala.AGENDA_WHATSAPP). «Quitar» ya preguntó (AjustesSheet).
            AgendaWhatsApp.CLAVE_PERMITIR -> agendaPermitir(act)
            AgendaWhatsApp.CLAVE_QUITAR -> agendaQuitar(act)
            AgendaWhatsApp.CLAVE_VOLVER -> {
                AgendaContactos.volverAGuardar()
                avisar(act, "Tus clientes se vuelven a guardar en la agenda; en unos segundos lo dice esta fila.")
            }
            // v537 · La fila de la batería (Gala.PEDIR_BATERIA): el diálogo de Android, o lo que se pueda abrir.
            BateriaApp.CLAVE_PERMITIR -> avisar(act, GalaBateria.pedir(act))
            // v538 · «Compartir» lo que grabó el Bluebird (Gala.GRABAR_PAX): los .txt y el menú de Android.
            GrabadoraPax.CLAVE_COMPARTIR -> GrabadoPaxNube.compartir(act) { texto -> avisar(act, texto) }
            // v541 · «Compartir» los chats grabados de WhatsApp (Gala.GRABAR_WHATSAPP): igual, desde el celular.
            GrabadoraWhatsApp.CLAVE_COMPARTIR -> GrabadoWhatsApp.compartir(act) { texto -> avisar(act, texto) }
            else -> Traza.anota("AjustesNativos.alTocarFila", "fila sin acción: $clave")
        }
    }

    private fun abrirMensaje(act: Activity, proposito: String, que: String) {
        val g = abrirMensajeLibre
        if (g != null) gancho(act, que) { g(act, proposito) }
        else aJs(act, if (proposito == "responder") "responder" else "directos", que, "la pieza Mensaje (MensajeNativo.abrirLibre)")
    }

    /** window.setModoSol(!encendido): PrefsNativas + el modo de noche de Android (lo mismo que ShellPlugin.modoSol). */
    private fun cambiarModoSol() {
        val c = ctx() ?: return
        val on = PrefsNativas.leer("modoSol") != "1"
        PrefsNativas.escribir(c, "modoSol", if (on) "1" else "0")
        try {
            AppCompatDelegate.setDefaultNightMode(Gala.modoNoche(on))
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.modoSol", e)
        }
        repintarLista()
    }

    /**
     * v558 · Prende o apaga «Ocultar datos sensibles». Hoy y Clientes se repintan al volver a ellas
     * (HoyPantallaGala.mostrar, CarteraGala.revisarPrivado); la campana flotante, aquí mismo.
     */
    private fun cambiarPrivado() {
        val c = ctx() ?: return
        GalaEstado.ponerPrivado(c, !GalaEstado.privado(c))
        CampanaNav.actualizar(CampanaNav.conteo())
        repintarLista()
    }

    /** window._iaVaciarHistoriales(): conversaciones e iaContacto:, en MemoriaIA; JS borra su copia. */
    private fun vaciarMemoria() {
        val c = ctx() ?: return
        try {
            val cambios = LinkedHashMap<String, String?>()
            for (k in MemoriaIA.todo(c).keys) {
                if (k.startsWith(AjustesContrato.PREFIJO_HISTORIAL) || k.startsWith(AjustesContrato.PREFIJO_CONTACTO)) cambios[k] = null
            }
            MemoriaIA.aplicar(c, cambios, null, null)
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.vaciarMemoria", e)
        }
        // JS guarda una copia de la memoria: si no se entera, la vuelve a escribir.
        AjustesSheetPlugin.emitirEvento("ajMemoriaVaciada", JSObject())
        repintarLista()
    }

    // ═════════════════════════════════════════════════════════════════
    // LOS PANELES
    // ═════════════════════════════════════════════════════════════════

    /** Un panel que todavía arma JS (su gancho o su interruptor está vacío). */
    fun panelDeJs(panel: String): Boolean =
        (panel == "cuenta" && cambiarMiContrasena == null) || (panel == "envio" && !CentroEnvioNativo.ACTIVO) ||
            (panel in PANELES_QUE_ESCRIBEN && escribeJs())

    /**
     * v459 · Zonas y Plantillas escriben en Firebase. Sin sesión nativa
     * (el gestor entró por última vez con su contraseña en el WebView) el
     * SDK nativo no puede escribir y Angel veía «No se pudo guardar: sin
     * sesión nativa.». Con el WebView vivo, que sí tiene la sesión, esos
     * dos paneles los arma y los guarda JS, como en la v418 — el mismo
     * criterio que AccionesFicha («sin sesión nativa» → JS). Sin JS no
     * hay a quién pasárselo: se queda en Kotlin y el aviso dice qué hacer.
     */
    private val PANELES_QUE_ESCRIBEN = setOf("zonas", "plantillas")
    private fun escribeJs(): Boolean = !ArranqueNativo.sinJs() && !FirebaseNativeBridge.haySesionNativa()

    /** «No se pudo guardar: …» de Kotlin; sin sesión nativa dice qué hacer. */
    private fun motivoDeGuardar(motivo: String): String =
        if (motivo == "sin sesión nativa") "No se pudo guardar: sin sesión nativa. Cierra este panel y vuelve a abrirlo; si sigue igual, sal y vuelve a entrar con tu contraseña."
        else "No se pudo guardar: $motivo."

    private fun nota(t: String): Map<String, Any?> = linkedMapOf("tipo" to "nota", "texto" to t)

    private fun campos(panel: String, v: Map<String, Any?>?): List<Map<String, Any?>> {
        val c = ctx()
        return when (panel) {
            "zonas" -> {
                val nodo = FirebaseNativeBridge.nodo("zonas")
                val base = AjustesContrato.camposZonas(zonasActuales(), cartera(),
                    AjustesContrato.grupos(calculada, excluidas(), AjustesContrato.reciboDe(PrefsNativas.leer(AjustesContrato.CLAVE_RECIBO))), v)
                // Antes de la primera lectura nativa «Aún no hay zonas» mentiría.
                if (nodo == null) listOf(nota("Todavía no se leen las zonas en este teléfono; la lista se pinta sola en cuanto llegue.")) + base
                else base
            }
            "plantillas" -> AjustesContrato.camposPlantillas(FirebaseNativeBridge.nodo("plantillasMensajes")?.valor, v)
            "firma" -> AjustesContrato.camposFirma({ PrefsNativas.leer(it) }, v)
            "avisos" -> AjustesContrato.camposAvisos(true) { PrefsNativas.leer("aviso:$it") == "1" }
            "cuenta" -> AjustesContrato.camposCuenta(
                try { correoDeLaSesion?.invoke() } catch (e: Throwable) { Traza.anota("AjustesNativos.correo", e); null }, v)
            "permisos" -> if (c != null) AjustesContrato.camposPermisos(DiagnosticoNativo.secciones(c))
                else listOf(nota("No se pudo leer el estado del teléfono todavía. Cierra y vuelve a abrir."))
            else -> listOf(nota("Este panel no existe en esta versión ($panel)."))
        }
    }

    private fun bundlePanel(panel: String, camposJson: String?, soloMensaje: Boolean): Bundle = Bundle().apply {
        putString(AjustesPanelSheet.EXTRA_PANEL, panel)
        putString(AjustesPanelSheet.EXTRA_TITULO, AjustesContrato.titulo(panel))
        putString(AjustesPanelSheet.EXTRA_CAMPOS, camposJson ?: "[]")
        putString(AjustesPanelSheet.EXTRA_MENSAJE, JsonPuro.escribir(linkedMapOf("texto" to mensaje.first, "tono" to mensaje.second)))
        putString(AjustesPanelSheet.EXTRA_SUBIR, "")
        putString(AjustesPanelSheet.EXTRA_SOLO_MENSAJE, if (soloMensaje) "1" else "")
        putString(AjustesPanelSheet.EXTRA_DUENO, DUENO_KOTLIN)
    }

    private fun lanzarPanel(act: Activity, datos: Bundle) {
        try {
            if (AjustesPanelSheet.yaEstaAbierta()) {
                AjustesPanelSheet.actualizarSiEstaAbierta(datos)
                return
            }
            if (!ShellNav.puedeLanzar("AjustesPanelSheet")) return
            act.startActivity(Intent(act, AjustesPanelSheet::class.java).putExtras(datos).apply {
                addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            })
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.lanzarPanel", e)
            avisar(act, "No se pudo abrir ese panel de Ajustes: " + (e.message ?: e.javaClass.simpleName))
        }
    }

    /** _ajAbrirPanel(panel). */
    fun abrirPanel(act: Activity, panel: String) {
        panelActivo = panel
        mensaje = "" to ""
        if (panel == "envio") {
            CentroEnvioNativo.abrir(act)
            return
        }
        if (panel == "permisos") pedirDiagnosticoJs()
        lanzarPanel(act, bundlePanel(panel, JsonPuro.escribir(campos(panel, null)), false))
    }

    /** _ajActualizarPanel(v) — solo si ese panel sigue en pantalla. */
    fun repintarPanel(panel: String, v: Map<String, Any?>?) {
        if (panelActivo != panel) return
        try {
            AjustesPanelSheet.actualizarSiEstaAbierta(bundlePanel(panel, JsonPuro.escribir(campos(panel, v)), false))
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.repintarPanel", e)
        }
    }

    /** _ajDecir(texto, tono): la franja para el próximo repintado. */
    private fun decir(texto: String, tono: String) {
        mensaje = texto to tono
    }

    /** _ajAvisoRapido(texto, tono): solo la franja, sin repintar los campos. */
    fun avisoRapido(panel: String, texto: String, tono: String) {
        if (panelActivo != panel) return
        mensaje = texto to tono
        AjustesPanelSheet.actualizarSiEstaAbierta(bundlePanel(panel, null, true))
    }

    /** Lo que usa el Centro de envío para pintar su panel (lo arma en su hilo). */
    fun mostrarPanelCentro(act: Activity?, camposJson: String, texto: String, tono: String, soloMensaje: Boolean) {
        ShellNav.enPrincipal {
            if (panelActivo != "envio") return@enPrincipal
            mensaje = texto to tono
            val datos = bundlePanel("envio", camposJson, soloMensaje)
            if (act != null && !AjustesPanelSheet.yaEstaAbierta()) lanzarPanel(act, datos)
            else AjustesPanelSheet.actualizarSiEstaAbierta(datos)
        }
    }

    /** ajPanelCerrado: el panel se fue; la lista se repinta para que el subtítulo no mienta. */
    fun alCerrarPanel(panel: String) {
        if (panelActivo == panel) {
            panelActivo = ""
            mensaje = "" to ""
        }
        repintarLista()
    }

    /**
     * El panel se volvió a crear (Android lo reconstruyó: giro, modo de
     * noche, memoria). Sus extras son viejos: se repinta con lo de ahora.
     */
    fun alRecrearPanel(act: Activity, panel: String) {
        if (panel.isEmpty()) return
        if (panelActivo != panel) {
            panelActivo = panel
            mensaje = "" to ""
        }
        ShellNav.enPrincipal {
            if (panel == "envio") CentroEnvioNativo.repintarDesdeCero()
            else repintarPanel(panel, null)
        }
    }

    /** _ajAccion(clave, valor, v) de un panel de Kotlin. */
    fun alAccionar(act: AjustesPanelSheet, panel: String, clave: String, valor: String, valores: Map<String, Any?>) {
        if (panel == "envio") {
            CentroEnvioNativo.accion(clave, valor, valores)
            return
        }
        try {
            when (clave) {
                "zonaAgregar" -> zonaAgregar(valores)
                "zonasRecuperar" -> zonasRecuperar(valores)
                "zonasDeduplicar" -> zonasDeduplicar()
                "zonaBorrar" -> zonaBorrar(valor, valores)
                "grpCalcular" -> grpCalcular()
                "grpSacar" -> grpSacar(valor)
                "grpOlvidar" -> grpOlvidar()
                "grpAplicar" -> grpAplicar()
                "grpDeshacer" -> grpDeshacer()
                "grpCerrar" -> { calculada = null; decir("", ""); repintarPanel("zonas", null) }
                "plantillasGuardar" -> plantillasGuardar(valores)
                "plantillaRestaurar" -> {
                    val nuevos = LinkedHashMap(valores)
                    AjustesContrato.DEFAULT_PLANTILLAS[valor]?.let { nuevos[valor] = it }
                    decir("Texto original restaurado. Toca Guardar para conservarlo.", "aviso")
                    repintarPanel("plantillas", nuevos)
                }
                "firmaGuardar" -> firmaGuardar(valores)
                "pwdCambiar" -> pwdCambiar(act, valores)
                "permisosPedir" -> permisosPedir(act)
                "permisosCopiar" -> {
                    val c = ctx() ?: return
                    val error = DiagnosticoNativo.compartir(act, DiagnosticoNativo.textoCompleto(c))
                    if (error != null) { decir(error, "error"); repintarPanel("permisos", null) }
                }
                "aviso:manana", "aviso:noche", "aviso:compromisos" ->
                    cambiarAviso(act, clave.substringAfter(':'), valor == "true", valores)
                else -> Traza.anota("AjustesNativos.alAccionar", "acción sin dueño: $panel/$clave")
            }
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.alAccionar", e)
            decir("No se pudo: " + (e.message ?: e.javaClass.simpleName) + " ($clave)", "error")
            repintarPanel(panel, valores)
        }
    }

    // ── Zonas ───────────────────────────────────────────────────────

    private fun excluidas(): List<Any?> = AjustesContrato.excluidasDe(PrefsNativas.leer(AjustesContrato.CLAVE_EXCLUIDAS))

    /** Object.entries(snap.val()) con el orden de JS (Firebase y luego V8). */
    private fun entradasJs(valor: Any?): List<Pair<String, Any?>> = when (valor) {
        is Map<*, *> -> {
            val claves = valor.keys.map { it.toString() }.sortedWith { a, b -> CarteraContrato.compararClavesFirebase(a, b) }
            CarteraContrato.ordenDeObjetoJs(claves).map { it to valor[it] }
        }
        is List<*> -> valor.withIndex().filter { it.value != null }.map { it.index.toString() to it.value }
        else -> emptyList()
    }

    /** SameValueZero para las claves de un Set: 5 y 5.0 son lo mismo. */
    private fun mismoValor(x: Any?): Any? = if (x is Number) x.toDouble() else x

    private fun sinZonaNueva(): Map<String, Any?> = mapOf("nuevaZona" to "")

    /** _ajZonaAgregar(v). */
    private fun zonaAgregar(v: Map<String, Any?>) {
        val (nombre, aviso) = AjustesContrato.validarZonaNueva(v, zonasActuales())
        if (nombre == null) {
            decir(aviso ?: "Escribe un nombre de zona.", "aviso")
            repintarPanel("zonas", v)
            return
        }
        val em = FirebaseNativeBridge.escribir("push", "zonas", nombre) { error ->
            ShellNav.enPrincipal {
                if (error == null) {
                    decir(AjustesContrato.avisoZonaAgregada(nombre), "ok")
                    repintarPanel("zonas", sinZonaNueva())
                } else {
                    decir("No se pudo guardar. Revisa tu conexión. ($error)", "error")
                    repintarPanel("zonas", v)
                }
            }
        }
        if (em.motivo != null) {
            decir(motivoDeGuardar(em.motivo ?: ""), "error")
            repintarPanel("zonas", v)
        }
    }

    /** _ajZonasRecuperar(v): una por una, como JS, para que un fallo a la mitad no se lleve todo. */
    private fun zonasRecuperar(v: Map<String, Any?>) {
        if (zonasOcupado) { avisoRapido("zonas", "Ya se están agregando, espera…", "aviso"); return }
        val faltan = AjustesContrato.zonasSinRegistrar(cartera(), zonasActuales())
        if (faltan.isEmpty()) { decir("No falta ninguna.", "aviso"); repintarPanel("zonas", v); return }
        zonasOcupado = true
        avisoRapido("zonas", "Agregando ${faltan.size} zona(s)…", "")
        var puestas = 0
        var fallos = 0
        var motivo = ""
        fun fin() {
            if (fallos > 0) {
                val pista = if (Regex("permission|denied", RegexOption.IGNORE_CASE).containsMatchIn(motivo))
                    "Firebase no deja escribir en el nodo \"zonas\": hay que revisar las reglas de la base."
                else "Motivo: $motivo"
                decir("Se agregaron $puestas, fallaron $fallos. $pista", "aviso")
            } else {
                decir("Listo: $puestas zona(s) agregadas. Ya puedes elegirlas al editar un cliente.", "ok")
            }
            zonasOcupado = false
            repintarPanel("zonas", sinZonaNueva())
        }
        fun siguiente(i: Int) {
            if (i >= faltan.size) { fin(); return }
            val em = FirebaseNativeBridge.escribir("push", "zonas", faltan[i]) { error ->
                ShellNav.enPrincipal {
                    if (error == null) puestas++ else { if (motivo.isEmpty()) motivo = error; fallos++ }
                    siguiente(i + 1)
                }
            }
            if (em.motivo != null) {
                if (motivo.isEmpty()) motivo = em.motivo
                fallos++
                siguiente(i + 1)
            }
        }
        siguiente(0)
    }

    /** _ajZonasDeduplicar(): deja una sola entrada por nombre (los clientes guardan el nombre). */
    private fun zonasDeduplicar() {
        if (zonasOcupado) { avisoRapido("zonas", "Espera a que termine lo anterior.", "aviso"); return }
        zonasOcupado = true
        fun terminar() {
            zonasOcupado = false
            repintarPanel("zonas", sinZonaNueva())
        }
        FirebaseNativeBridge.leerDelServidor("zonas", 8000L) { valor, error ->
            ShellNav.enPrincipal {
                if (error != null) {
                    decir("No se pudo limpiar: $error", "error")
                    terminar()
                    return@enPrincipal
                }
                val vistos = HashSet<Any?>()
                val sobran = ArrayList<String>()
                for ((k, nombre) in entradasJs(valor)) {
                    val x = mismoValor(nombre)
                    if (vistos.contains(x)) sobran.add(k) else vistos.add(x)
                }
                if (sobran.isEmpty()) {
                    decir("No hay repetidas.", "aviso")
                    terminar()
                    return@enPrincipal
                }
                var n = 0
                fun quitar(i: Int) {
                    if (i >= sobran.size) {
                        decir("Listo: $n entrada(s) repetidas eliminadas.", "ok")
                        terminar()
                        return
                    }
                    val em = FirebaseNativeBridge.escribir("remove", "zonas/" + sobran[i], null) { err ->
                        ShellNav.enPrincipal {
                            if (err == null) n++ else Traza.anota("AjustesNativos.deduplicar", sobran[i] + ": " + err)
                            quitar(i + 1)
                        }
                    }
                    if (em.motivo != null) {
                        Traza.anota("AjustesNativos.deduplicar", sobran[i] + ": " + em.motivo)
                        quitar(i + 1)
                    }
                }
                quitar(0)
            }
        }
    }

    /** _ajZonaBorrar(nombre, v): TODAS las entradas con ese nombre. */
    private fun zonaBorrar(nombre: String, v: Map<String, Any?>) {
        FirebaseNativeBridge.leerDelServidor("zonas", 8000L) { valor, error ->
            ShellNav.enPrincipal {
                if (error != null) {
                    decir("No se pudo eliminar. Revisa tu conexión. ($error)", "error")
                    repintarPanel("zonas", v)
                    return@enPrincipal
                }
                val pares = entradasJs(valor).filter { it.second == nombre }
                fun quitar(i: Int) {
                    if (i >= pares.size) {
                        decir(if (pares.size > 1) "Zona \"$nombre\" eliminada (${pares.size} repetidas)." else "Zona \"$nombre\" eliminada.", "ok")
                        repintarPanel("zonas", v)
                        return
                    }
                    val em = FirebaseNativeBridge.escribir("remove", "zonas/" + pares[i].first, null) { err ->
                        ShellNav.enPrincipal {
                            if (err == null) quitar(i + 1)
                            else { decir("No se pudo eliminar. Revisa tu conexión. ($err)", "error"); repintarPanel("zonas", v) }
                        }
                    }
                    if (em.motivo != null) { decir("No se pudo eliminar: ${em.motivo}.", "error"); repintarPanel("zonas", v) }
                }
                quitar(0)
            }
        }
    }

    // ── Agrupar zonas (zonas-grupos.js) ─────────────────────────────

    private fun grpCalcular() {
        try {
            val c = AjustesContrato.calcularGrupos(cartera(), excluidas())
            calculada = c
            decir(AjustesContrato.avisoCalculo(c.propuesta), "ok")
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.grpCalcular", e)
            decir("No se pudo calcular: " + (e.message ?: "error"), "error")
        }
        repintarPanel("zonas", null)
    }

    private fun grpSacar(zona: String) {
        val c = ctx() ?: return
        val x = AjustesContrato.conExcluida(excluidas(), zona)
        if (x.guardar) PrefsNativas.escribir(c, AjustesContrato.CLAVE_EXCLUIDAS, JsonPuro.escribir(x.lista))
        if (x.recalcular) calculada = AjustesContrato.calcularGrupos(cartera(), x.lista)
        decir("\"$zona\" se queda sola. Recalculado.", "ok")
        repintarPanel("zonas", null)
    }

    private fun grpOlvidar() {
        val c = ctx() ?: return
        PrefsNativas.escribir(c, AjustesContrato.CLAVE_EXCLUIDAS, "[]")
        calculada = AjustesContrato.calcularGrupos(cartera(), emptyList())
        decir("Exclusiones olvidadas. Propuesta recalculada desde cero.", "ok")
        repintarPanel("zonas", null)
    }

    private const val TANDA_GRUPOS = 100
    private const val PUSH_CHARS = "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz"
    private var ultimoPushMs = 0L
    private val ultimoAzar = IntArray(12)
    private val azar = java.security.SecureRandom()

    /** La clave de un push() de Firebase (el catálogo recibe una entrada nueva en el mismo update). */
    @Synchronized
    private fun claveNueva(): String {
        var t = System.currentTimeMillis()
        val repetido = t == ultimoPushMs
        ultimoPushMs = t
        val tiempo = CharArray(8)
        for (i in 7 downTo 0) { tiempo[i] = PUSH_CHARS[(t % 64).toInt()]; t /= 64 }
        if (!repetido) {
            for (i in 0 until 12) ultimoAzar[i] = azar.nextInt(64)
        } else {
            var i = 11
            while (i >= 0 && ultimoAzar[i] == 63) { ultimoAzar[i] = 0; i-- }
            if (i >= 0) ultimoAzar[i]++
        }
        val sb = StringBuilder(20).append(tiempo)
        for (x in ultimoAzar) sb.append(PUSH_CHARS[x])
        return sb.toString()
    }

    private fun guardarRecibo(hechos: List<AgruparZonas.Cambio>, altas: List<Map<String, Any?>>, bajas: List<Map<String, Any?>>, aMedias: Boolean) {
        val c = ctx() ?: return
        val r = linkedMapOf<String, Any?>(
            "cambios" to hechos.map { AgruparZonas.aArbol(it) },
            "zonasAltas" to altas, "zonasBajas" to bajas,
            "fecha" to Escrituras.isoUtc(System.currentTimeMillis()),
            "aMedias" to aMedias,
        )
        PrefsNativas.escribir(c, AjustesContrato.CLAVE_RECIBO, JsonPuro.escribir(r))
    }

    private fun textoO(x: Any?): String = if (HoyContrato.verdadero(x)) Escrituras.textoJs(x) else ""

    /** _ajGrupoAplicar() con window._grpAplicar(): primero la gente, luego el catálogo. */
    private fun grpAplicar() {
        avisoRapido("zonas", "Reagrupando…", "aviso")
        fun fin(ok: Boolean, texto: String) {
            decir(texto, if (ok) "ok" else "error")
            repintarPanel("zonas", null)
        }
        val calc = calculada ?: return fin(false, "No hay ninguna propuesta calculada.")
        val cambios = calc.plan.cambios
        if (cambios.isEmpty()) return fin(false, "No hay ningún cliente que cambiar de zona.")
        val hechos = ArrayList<AgruparZonas.Cambio>()
        val altas = ArrayList<Map<String, Any?>>()
        val bajas = ArrayList<Map<String, Any?>>()

        fun aMedias(motivo: String) {
            guardarRecibo(hechos, altas, bajas, true)
            fin(false, "Falló a la mitad: se movieron ${hechos.size} cliente(s). " +
                "Quedaron en el recibo, se pueden deshacer. Motivo: $motivo")
        }
        fun listo() {
            guardarRecibo(hechos, altas, bajas, false)
            calculada = null
            fin(true, "Listo: ${hechos.size} cliente(s) reagrupado(s)" +
                (if (bajas.isNotEmpty()) ", ${bajas.size} colonia(s) retiradas del catálogo" else "") +
                (if (altas.isNotEmpty()) " y ${altas.size} dada(s) de alta" else "") + ".")
        }
        fun catalogo() {
            avisoRapido("zonas", "Ajustando el catálogo de zonas…", "")
            FirebaseNativeBridge.leerDelServidor("zonas", 8000L) { valor, error ->
                ShellNav.enPrincipal {
                    if (error != null) { aMedias(error); return@enPrincipal }
                    val entradas = entradasJs(valor)
                    val rutas = LinkedHashMap<String, Any?>()
                    val retirar = calc.plan.zonasARetirar.map { Escrituras.recortarJs(it) }.toHashSet()
                    for ((clave, nombre) in entradas) {
                        if (retirar.contains(Escrituras.recortarJs(textoO(nombre)))) {
                            rutas[clave] = null
                            bajas.add(linkedMapOf("clave" to clave, "nombre" to nombre))
                        }
                    }
                    val hay = entradas.map { Escrituras.recortarJs(textoO(it.second)) }.toHashSet()
                    for (g in calc.propuesta.grupos) {
                        if (hay.contains(g.nombre)) continue
                        val k = claveNueva()
                        rutas[k] = g.nombre
                        altas.add(linkedMapOf("clave" to k, "nombre" to g.nombre))
                    }
                    if (rutas.isEmpty()) { listo(); return@enPrincipal }
                    val em = FirebaseNativeBridge.escribir("update", "zonas", rutas) { err ->
                        ShellNav.enPrincipal { if (err != null) aMedias(err) else listo() }
                    }
                    if (em.motivo != null) aMedias(em.motivo)
                }
            }
        }
        fun tanda(i: Int) {
            if (i >= cambios.size) { catalogo(); return }
            val lote = cambios.subList(i, Math.min(i + TANDA_GRUPOS, cambios.size))
            avisoRapido("zonas", "Reagrupando ${Math.min(i + lote.size, cambios.size)} de ${cambios.size}…", "")
            val rutas = LinkedHashMap<String, Any?>()
            for (x in lote) rutas[(x.clave ?: "null") + "/zona"] = x.a
            val em = FirebaseNativeBridge.escribir("update", "clientes", rutas) { err ->
                ShellNav.enPrincipal {
                    if (err != null) aMedias(err)
                    else { hechos.addAll(lote); tanda(i + TANDA_GRUPOS) }
                }
            }
            if (em.motivo != null) aMedias(em.motivo)
        }
        tanda(0)
    }

    /** _ajGrupoDeshacer() con window._grpDeshacer(): cada cliente a SU colonia, el catálogo por clave. */
    private fun grpDeshacer() {
        avisoRapido("zonas", "Deshaciendo…", "aviso")
        fun fin(ok: Boolean, texto: String) {
            decir(texto, if (ok) "ok" else "error")
            repintarPanel("zonas", null)
        }
        val recibo = AjustesContrato.reciboDe(PrefsNativas.leer(AjustesContrato.CLAVE_RECIBO))
        if (!HoyContrato.verdadero(recibo)) return fin(false, "No hay ningún reagrupamiento que deshacer.")
        val plan = AgruparZonas.planDeDesagrupar(recibo)
        fun catalogo() {
            val rutas = LinkedHashMap<String, Any?>()
            val r = recibo as? Map<*, *>
            for (z in (r?.get("zonasBajas") as? List<*>) ?: emptyList<Any?>()) {
                val m = z as? Map<*, *> ?: continue
                if (HoyContrato.verdadero(m["clave"])) rutas[Escrituras.textoJs(m["clave"])] = m["nombre"]
            }
            for (z in (r?.get("zonasAltas") as? List<*>) ?: emptyList<Any?>()) {
                val m = z as? Map<*, *> ?: continue
                if (HoyContrato.verdadero(m["clave"])) rutas[Escrituras.textoJs(m["clave"])] = null
            }
            fun listo() {
                ctx()?.let { PrefsNativas.escribir(it, AjustesContrato.CLAVE_RECIBO, null) }
                calculada = null
                fin(true, "Deshecho: ${plan.reponer.size} cliente(s) devuelto(s) a su colonia.")
            }
            if (rutas.isEmpty()) { listo(); return }
            val em = FirebaseNativeBridge.escribir("update", "zonas", rutas) { err ->
                ShellNav.enPrincipal { if (err != null) fin(false, "No se pudo deshacer: $err") else listo() }
            }
            if (em.motivo != null) fin(false, "No se pudo deshacer: ${em.motivo}")
        }
        fun tanda(i: Int) {
            if (i >= plan.reponer.size) { catalogo(); return }
            val lote = plan.reponer.subList(i, Math.min(i + TANDA_GRUPOS, plan.reponer.size))
            avisoRapido("zonas", "Devolviendo ${Math.min(i + lote.size, plan.reponer.size)} de ${plan.reponer.size}…", "")
            val rutas = LinkedHashMap<String, Any?>()
            for (x in lote) rutas[x.clave + "/zona"] = x.zona
            val em = FirebaseNativeBridge.escribir("update", "clientes", rutas) { err ->
                ShellNav.enPrincipal { if (err != null) fin(false, "No se pudo deshacer: $err") else tanda(i + TANDA_GRUPOS) }
            }
            if (em.motivo != null) fin(false, "No se pudo deshacer: ${em.motivo}")
        }
        tanda(0)
    }

    // ── Plantillas y firma ──────────────────────────────────────────

    /** _ajPlantillasGuardar(v). */
    private fun plantillasGuardar(v: Map<String, Any?>) {
        val g = AjustesContrato.plantillasAGuardar(v)
        val nuevas = g.nuevas
        if (nuevas == null) {
            decir(g.aviso ?: "Ningún mensaje puede quedar vacío.", "aviso")
            repintarPanel("plantillas", v)
            return
        }
        val em = FirebaseNativeBridge.escribir("update", "plantillasMensajes", nuevas) { error ->
            ShellNav.enPrincipal {
                if (error == null) decir(AjustesContrato.PLANTILLAS_GUARDADAS, "ok")
                else decir("No se pudo guardar. Revisa tu conexión. ($error)", "error")
                repintarPanel("plantillas", v)
            }
        }
        if (em.motivo != null) {
            decir(motivoDeGuardar(em.motivo ?: ""), "error")
            repintarPanel("plantillas", v)
        }
    }

    /** _ajFirmaGuardar(v): solo en este teléfono (PrefsNativas avisa a JS). */
    private fun firmaGuardar(v: Map<String, Any?>) {
        val c = ctx() ?: return
        for (k in listOf("nombreGestor", "telControlaMx", "telGestor")) {
            PrefsNativas.escribir(c, k, AjustesContrato.recortado(v, k))
        }
        decir("Guardado.", "ok")
        repintarPanel("firma", v)
    }

    // ── Mi cuenta ───────────────────────────────────────────────────

    /**
     * _ajPasswordCambiar(v) con LoginNativo: la franja, la vibración y el
     * vaciado de los tres campos los decide LoginNativo. «Cambiando…» sale
     * solo si la respuesta tarda (una validación contesta al momento y JS
     * tampoco lo enseñaba entonces).
     */
    private fun pwdCambiar(act: AjustesPanelSheet, v: Map<String, Any?>) {
        val g = cambiarMiContrasena
        if (g == null) {
            decir("Cambiar la contraseña todavía no funciona desde Kotlin: falta la pieza de login (LoginNativo).", "aviso")
            repintarPanel("cuenta", v)
            return
        }
        fun txt(k: String): String = v[k] as? String ?: ""
        var contesto = false
        val cambiando = Runnable { if (!contesto) avisoRapido("cuenta", "Cambiando…", "") }
        reloj.postDelayed(cambiando, 150L)
        try {
            g(txt("pwdActual"), txt("pwdNueva"), txt("pwdRepetir")) { av ->
                ShellNav.enPrincipal {
                    contesto = true
                    reloj.removeCallbacks(cambiando)
                    decir(av.texto, av.tono)
                    vibrar(act, av.vibrar)
                    repintarPanel("cuenta", if (av.limpiar) mapOf("pwdActual" to "", "pwdNueva" to "", "pwdRepetir" to "") else v)
                }
            }
        } catch (e: Throwable) {
            contesto = true
            reloj.removeCallbacks(cambiando)
            Traza.anota("AjustesNativos.pwdCambiar", e)
            decir("No se pudo cambiar la contraseña. (" + (e.message ?: e.javaClass.simpleName) + ")", "error")
            repintarPanel("cuenta", v)
        }
    }

    /** window.vibrarExito / vibrarError: lo mismo con la vibración del sistema. */
    private fun vibrar(act: Activity, como: Any?) {
        val tipo = when (como) {
            true, "exito" -> android.view.HapticFeedbackConstants.CONFIRM
            "error" -> android.view.HapticFeedbackConstants.REJECT
            else -> return
        }
        try {
            if (Build.VERSION.SDK_INT >= 30) act.window.decorView.performHapticFeedback(tipo)
            else act.window.decorView.performHapticFeedback(android.view.HapticFeedbackConstants.LONG_PRESS)
        } catch (e: Throwable) {
            Traza.anota("AjustesNativos.vibrar", e)
        }
    }

    // ── Permisos y diagnóstico ──────────────────────────────────────

    private fun permisosPedir(act: AjustesPanelSheet) {
        val c = ctx() ?: return
        decir("Pidiendo permisos…", "")
        repintarPanel("permisos", null)
        act.pedirPermisos(DiagnosticoNativo.PERMISOS_CAMARA_Y_UBICACION) {
            DiagnosticoNativo.anotarRespuesta(c)
            val (texto, tono) = AjustesContrato.avisoTrasPedirPermisos(
                DiagnosticoNativo.estadoCamara(c), DiagnosticoNativo.estadoUbicacion(c))
            decir(texto, tono)
            repintarPanel("permisos", null)
            repintarLista()
        }
    }

    private val reloj = android.os.Handler(android.os.Looper.getMainLooper())

    /** Pide a JS su parte del diagnóstico (si hay JS). Contesta por AjustesSheetPlugin.entregarDiagnosticoJs. */
    private fun pedirDiagnosticoJs() {
        DiagnosticoNativo.deJs = null
        if (ArranqueNativo.sinJs()) {
            DiagnosticoNativo.esperandoJs = false
            DiagnosticoNativo.motivoSinJs = "la app corre sin el WebView"
            return
        }
        val r = AjustesSheetPlugin.emitirEvento("ajPideDiagnosticoJs", JSObject())
        DiagnosticoNativo.esperandoJs = r == AjustesSheetPlugin.ENVIADO
        DiagnosticoNativo.motivoSinJs = if (r == AjustesSheetPlugin.ENVIADO) "" else "JS no escucha: $r"
        if (DiagnosticoNativo.esperandoJs) {
            reloj.postDelayed({
                if (DiagnosticoNativo.esperandoJs && DiagnosticoNativo.deJs == null) {
                    DiagnosticoNativo.esperandoJs = false
                    DiagnosticoNativo.motivoSinJs = "JS no contestó en 8 s"
                    repintarPanel("permisos", null)
                }
            }, 8000L)
        }
    }

    /** Lo que mandó JS (AjustesSheetPlugin.entregarDiagnosticoJs). */
    fun recibirDiagnosticoJs(datos: Map<String, Any?>?) {
        DiagnosticoNativo.deJs = datos
        DiagnosticoNativo.esperandoJs = false
        ShellNav.enPrincipal { repintarPanel("permisos", null) }
    }

    // ── Avisos ──────────────────────────────────────────────────────

    private fun notificacionesPermitidas(c: Context): Boolean =
        try { NotificationManagerCompat.from(c).areNotificationsEnabled() } catch (_: Throwable) { false }

    /** _ajAvisoCambiar(clave, encender, v) con window.cambiarAviso: el permiso solo al encender. */
    private fun cambiarAviso(act: AjustesPanelSheet, nombre: String, encender: Boolean, v: Map<String, Any?>) {
        val c = ctx() ?: return
        fun seguir(ok: Boolean) {
            if (!ok) {
                avisar(act, "Android no concedió el permiso de notificaciones. Puedes activarlo a mano en Ajustes del sistema → Apps → Convenios → Notificaciones.")
                decir("Android no dio permiso para las notificaciones.", "aviso")
                repintarPanel("avisos", v)
                return
            }
            PrefsNativas.escribir(c, "aviso:$nombre", if (encender) "1" else "0")
            try {
                AvisosNativos.configurar(c, PrefsNativas.leer("aviso:manana") == "1", PrefsNativas.leer("aviso:noche") == "1")
            } catch (e: Throwable) {
                Traza.anota("AjustesNativos.avisos", e)
            }
            try {
                AvisosCompromisos.configurar(c, PrefsNativas.leer("aviso:compromisos") == "1")
            } catch (e: Throwable) {
                Traza.anota("AjustesNativos.avisosCompromisos", e)
            }
            // JS todavía programa los suyos mientras Kotlin no tenga la cartera:
            // se entera para reprogramar (callado: si no escucha, no pasa nada).
            AjustesSheetPlugin.emitirEvento("ajAvisoCambiado", JSObject().apply { put("clave", nombre); put("encendido", encender) })
            decir(if (encender) "Aviso encendido." else "Aviso apagado.", "ok")
            repintarPanel("avisos", v)
        }
        if (!encender || notificacionesPermitidas(c)) { seguir(true); return }
        if (Build.VERSION.SDK_INT >= 33) {
            act.pedirPermisos(arrayOf(Manifest.permission.POST_NOTIFICATIONS)) { seguir(notificacionesPermitidas(c)) }
        } else {
            seguir(false)
        }
    }
}
