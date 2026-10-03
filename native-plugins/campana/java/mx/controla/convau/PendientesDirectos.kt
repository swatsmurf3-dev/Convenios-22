package mx.controla.convau

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.widget.Toast
import com.getcapacitor.JSObject
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * ═══════════════════════════════════════════════════════════════════
 * PendientesDirectos — la campana, el panel del día y los pendientes de
 * un cliente, pintados y resueltos desde Kotlin (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Hasta la v417 todo esto lo decidía compromisos.js y Kotlin solo lo
 * dibujaba: la campana y los paneles esperaban a que el WebView viera el
 * cambio de /compromisos, y cada botón (Cumplió, No cumplió, Reabrir,
 * Borrar, Guardar) viajaba a JS y volvía.
 *
 * AHORA, con la compuerta de su pieza abierta (EspejoPendientes):
 *
 *   · PINTAR. En cada lectura nativa de /compromisos o de la cartera
 *     (FirebaseNativeBridge.alCambiarNodo), Kotlin arma la campana y el
 *     panel del día (y los pendientes del cliente, si están abiertos) con
 *     PendientesContrato y los pinta. Lo que sigue mandando JS se compara
 *     y no se pinta encima: con la compuerta abierta la pantalla es de
 *     Kotlin. Ante la primera diferencia la compuerta se cierra y la
 *     pantalla vuelve a lo último de JS (devolverAJs).
 *   · ABRIR. El panel del día (la campana, una notificación) se abre con
 *     lo que arma Kotlin en ese momento. Los pendientes de un cliente
 *     también cuando JS los pide; y abrirCliente() los abre sin JS (lo
 *     puede llamar el botón Pendientes de la ficha).
 *   · ACCIONES. Cumplió / No cumplió / Reabrir del panel y Guardar /
 *     Cumplió / No cumplió / Reabrir / Borrar de los pendientes del
 *     cliente se escriben aquí: Escrituras.kt calcula lo MISMO que
 *     compromisos.js (crearCompromiso, cerrarCompromiso,
 *     reabrirCompromiso; ya comprobado por espejo-escrituras) y
 *     FirebaseNativeBridge.escribir lo manda con el SDK nativo (sin señal
 *     queda en cola en disco). Los avisos son los mismos textos de JS, la
 *     vibración es la de Haptics (SUCCESS) y, al guardar algo de HOY, se
 *     toca el timbre de aviso-ahora. Si el SDK nativo no puede (sin
 *     sesión nativa), la acción se deja a JS como siempre.
 *     «Escribirle» y «Ver ficha» siguen viajando a JS: abren pantallas
 *     de JS (Mensaje, la ficha con fotos).
 *
 * Con la compuerta cerrada, TODO es la v417: JS pinta, JS resuelve.
 *
 * ═══ UN SOLO HILO ═══
 * Lo que llega de JS (hilo principal), de Firebase (principal) y de los
 * reintentos del espejo se decide en el hilo «Pendientes», uno solo: el
 * estado de quién pintó qué no se pisa. Lo que toca pantalla vuelve al
 * principal.
 *
 * Interruptores, cada uno por su lado:
 *   DIRECTO            en false, la campana y los paneles los pinta solo
 *                      JS, exactamente como en la v417 (el espejo sigue
 *                      comparando).
 *   ACCIONES_NATIVAS   en false, los botones viajan a JS como antes.
 *   AvisosCompromisos.ACTIVO (avisos/) apaga los avisos nativos.
 */
object PendientesDirectos {

    const val DIRECTO = true
    const val ACCIONES_NATIVAS = true

    /** El mismo SITIO_FUNCIONES de www/ia-mensajes.js (espejo-pendientes.mjs lo compara). */
    const val SITIO_FUNCIONES = "https://magenta-chaja-f4a2b0.netlify.app/.netlify/functions"

    private val hilo = Executors.newSingleThreadScheduledExecutor(java.util.concurrent.ThreadFactory { r ->
        Thread(r, "Pendientes").apply { isDaemon = true; priority = Thread.MIN_PRIORITY }
    })

    fun enHilo(bloque: () -> Unit) {
        try {
            hilo.execute {
                try { bloque() } catch (err: Throwable) { Traza.anota("pendientes", err) }
            }
        } catch (err: Throwable) {
            Traza.anota("pendientes", err)
        }
    }

    fun enHiloLuego(segundos: Long, bloque: () -> Unit) {
        try {
            hilo.schedule(Runnable {
                try { bloque() } catch (err: Throwable) { Traza.anota("pendientes", err) }
            }, segundos, TimeUnit.SECONDS)
        } catch (err: Throwable) {
            Traza.anota("pendientes", err)
        }
    }

    @Volatile private var contexto: Context? = null

    // ── Lo último de JS y lo que está en pantalla (solo el hilo) ──
    private var jsN = 0
    private var jsPanelJson: String? = null
    private var hayJsPanel = false
    private var pintadoPanel: Any? = null
    @Volatile private var panelPorKotlin = false

    private var jsClienteClave = ""
    private var jsClienteJson: String? = null
    private var pintadoCliente: Any? = null
    @Volatile private var clientePorKotlin = false
    @Volatile private var clienteEnHoja = ""

    // ── Para Ajustes → Permisos ──
    @Volatile private var repintadosPanel = 0
    @Volatile private var jsPintadosPanel = 0
    @Volatile private var jsOmitidosPanel = 0
    @Volatile private var devueltasPanel = 0
    @Volatile private var repintadosCliente = 0
    @Volatile private var jsPintadosCliente = 0
    @Volatile private var jsOmitidosCliente = 0
    @Volatile private var abiertosCliente = 0
    @Volatile private var devueltasCliente = 0
    @Volatile private var accionesNativas = 0
    @Volatile private var accionesAJs = 0
    @Volatile private var ultimoMotivoAccion = ""
    @Volatile private var ultimoFalloAccion = ""
    @Volatile private var timbres = 0
    @Volatile private var ultimoTimbre = ""
    @Volatile private var avisosTocados = 0

    /** CampanaPlugin.load(): se engancha a los cambios de los dos nodos. */
    fun iniciar(ctx: Context) {
        contexto = ctx.applicationContext
        FirebaseNativeBridge.alCambiarNodo("compromisos", "pendientes") { alCambiarDatos() }
        FirebaseNativeBridge.alCambiarNodo("clientes", "pendientes") { alCambiarDatos() }
        try { AvisosCompromisos.iniciar(ctx) } catch (err: Throwable) { Traza.anota("pendientes.avisos", err) }
    }

    // ═══ LO QUE ARMA KOTLIN ═══

    private fun armarPanel(ahoraMs: Long): PendientesContrato.Resultado? {
        val lectura = FirebaseNativeBridge.nodo("compromisos") ?: return null
        val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return null
        return PendientesContrato.campana(lectura.valor, crudos, ahoraMs)
    }

    private fun armarCliente(clave: String, ahoraMs: Long): PendientesContrato.Resultado? {
        val lectura = FirebaseNativeBridge.nodo("compromisos") ?: return null
        val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return null
        return PendientesContrato.cliente(lectura.valor, crudos, clave, ahoraMs)
    }

    /** Lo que mandó JS en setPendientes, como árbol: {n, panel}. */
    private fun arbolPanelJs(n: Int, panelJson: String?): Map<String, Any?> {
        val m = LinkedHashMap<String, Any?>()
        m["n"] = n
        m["panel"] = if (panelJson.isNullOrBlank()) null else Espejos.aArbol(JSONTokener(panelJson).nextValue())
        return m
    }

    private fun arbolJson(json: String): Any? = Espejos.aArbol(JSONTokener(json).nextValue())

    private fun claveDe(json: String): String = try {
        JSONObject(json).optString("clienteKey", "")
    } catch (err: Throwable) {
        ""
    }

    // ═══ LA CAMPANA Y EL PANEL DEL DÍA ═══

    /**
     * CampanaPlugin.setPendientes (hilo principal). Compara siempre; con
     * DIRECTO apagado devuelve false y el plugin pinta como en la v417.
     */
    fun deJsPanel(n: Int, panelJson: String?, datosListos: Boolean?): Boolean {
        val ahora = System.currentTimeMillis()
        val cerrada = EspejoPendientes.compuerta(EspejoPendientes.panel)
        if (DIRECTO && cerrada != null) aplicarPanelDeJs(n, panelJson)
        enHilo {
            jsN = n
            jsPanelJson = panelJson
            hayJsPanel = true
            if (datosListos == false) EspejoPendientes.sinComparar(EspejoPendientes.panel)
            else EspejoPendientes.comparar(EspejoPendientes.panel, { arbolPanelJs(n, panelJson) }, ahora) { armarPanel(it) }
            if (!DIRECTO) return@enHilo
            if (cerrada != null) {
                pintadoPanel = try { arbolPanelJs(n, panelJson) } catch (err: Throwable) { null }
                panelPorKotlin = false
                jsPintadosPanel++
            } else {
                // La pantalla es de Kotlin: lo de JS se compara y no se pinta encima.
                jsOmitidosPanel++
                repintarPanel(false)
            }
        }
        return DIRECTO
    }

    /** Lo de JS, tal cual, como hacía CampanaPlugin (hilo principal). */
    private fun aplicarPanelDeJs(n: Int, panelJson: String?) {
        ShellNav.enPrincipal {
            CampanaNav.actualizar(n)
            if (!panelJson.isNullOrBlank()) PanelPendientesSheet.recibirDatos(panelJson)
        }
    }

    /** Kotlin pinta la campana y el panel con lo suyo (en el hilo). true = pintado o ya estaba. */
    private fun repintarPanel(forzar: Boolean): Boolean {
        if (!DIRECTO || EspejoPendientes.compuerta(EspejoPendientes.panel) != null) return false
        val r = armarPanel(System.currentTimeMillis()) ?: return false
        if (r.incierto != null) {
            EspejoPendientes.panel.ultimoComparable = false
            EspejoPendientes.panel.ultimoIncierto = r.incierto
            devolverAJs(EspejoPendientes.panel)
            return false
        }
        val arbol = r.arbol as? Map<*, *> ?: return false
        if (!forzar && pintadoPanel != null && EspejoArbol.primeraDiferencia(pintadoPanel, arbol) == null) {
            panelPorKotlin = true
            return true
        }
        val n = (arbol["n"] as? Number)?.toInt() ?: 0
        val panel = arbol["panel"]
        // panel null: JS lanzaría al armarlo y NO manda panelJson (el
        // panel se queda con lo de antes). Kotlin hace lo mismo.
        val json = if (panel != null) aJson(panel).toString() else null
        ShellNav.enPrincipal {
            CampanaNav.actualizar(n)
            if (json != null) PanelPendientesSheet.recibirDatos(json)
        }
        pintadoPanel = arbol
        panelPorKotlin = true
        repintadosPanel++
        return true
    }

    /**
     * Antes de abrir el panel (la campana, una notificación, JS): con la
     * compuerta abierta se arma en ESE momento, para que «Hoy» y
     * «Mañana» sean los de ahora aunque no haya cambiado nada desde
     * medianoche. En el hilo principal: es un toque del gestor y armar
     * decenas de pendientes toma milisegundos.
     */
    fun antesDeAbrirPanel() {
        try {
            if (!DIRECTO || EspejoPendientes.compuerta(EspejoPendientes.panel) != null) return
            val r = armarPanel(System.currentTimeMillis()) ?: return
            val arbol = r.arbol as? Map<*, *> ?: return
            val n = (arbol["n"] as? Number)?.toInt() ?: 0
            val panel = arbol["panel"] ?: return
            CampanaNav.actualizar(n)
            PanelPendientesSheet.recibirDatos(aJson(panel).toString())
            enHilo {
                pintadoPanel = arbol
                panelPorKotlin = true
                repintadosPanel++
            }
        } catch (err: Throwable) {
            Traza.anota("pendientes.abrirPanel", err)
        }
    }

    // ═══ LOS PENDIENTES DE UN CLIENTE ═══

    /**
     * CampanaPlugin.abrirPendientesCliente (hilo principal). Con la
     * compuerta abierta abre con lo que arma Kotlin; si no, con lo de JS.
     * Si la pantalla no abre, LANZA: el plugin rechaza y JS cae al modal
     * HTML, como siempre.
     */
    fun abrirClienteDeJs(act: Activity, json: String) {
        val ahora = System.currentTimeMillis()
        val clave = claveDe(json)
        var paraAbrir = json
        var porKotlin = false
        if (DIRECTO && clave.isNotEmpty() && EspejoPendientes.compuerta(EspejoPendientes.cliente) == null) {
            try {
                val arbol = armarCliente(clave, ahora)?.arbol
                if (arbol != null) {
                    paraAbrir = aJson(arbol).toString()
                    porKotlin = true
                }
            } catch (err: Throwable) {
                Traza.anota("pendientes.abrirCliente", err)
            }
        }
        PendientesClienteSheet.abrir(act, paraAbrir)
        val abierto = paraAbrir
        enHilo {
            jsClienteClave = clave
            jsClienteJson = json
            clienteEnHoja = clave
            clientePorKotlin = porKotlin
            pintadoCliente = try { arbolJson(abierto) } catch (err: Throwable) { null }
            if (porKotlin) abiertosCliente++ else jsPintadosCliente++
            compararCliente(clave, json, ahora)
        }
    }

    /** CampanaPlugin.actualizarPendientesCliente (hilo principal). */
    fun deJsCliente(json: String) {
        val ahora = System.currentTimeMillis()
        enHilo {
            val clave = claveDe(json)
            jsClienteClave = clave
            jsClienteJson = json
            compararCliente(clave, json, ahora)
            val deKotlin = DIRECTO && clave == clienteEnHoja && PendientesClienteSheet.yaEstaAbierta() &&
                EspejoPendientes.compuerta(EspejoPendientes.cliente) == null
            if (deKotlin) {
                jsOmitidosCliente++
                repintarCliente(false)
                return@enHilo
            }
            // Lo de siempre: se guarda y, si está abierta, se pinta.
            PendientesClienteSheet.recibirDatos(json)
            if (clave == clienteEnHoja) {
                clientePorKotlin = false
                pintadoCliente = try { arbolJson(json) } catch (err: Throwable) { null }
            }
            jsPintadosCliente++
        }
    }

    private fun compararCliente(clave: String, json: String, ahora: Long) {
        if (clave.isEmpty()) {
            EspejoPendientes.sinComparar(EspejoPendientes.cliente)
            return
        }
        EspejoPendientes.comparar(EspejoPendientes.cliente, { arbolJson(json) }, ahora) { armarCliente(clave, it) }
    }

    /** Kotlin repinta los pendientes del cliente abierto (en el hilo). */
    private fun repintarCliente(forzar: Boolean) {
        if (!DIRECTO || !PendientesClienteSheet.yaEstaAbierta()) return
        val clave = clienteEnHoja
        if (clave.isEmpty() || EspejoPendientes.compuerta(EspejoPendientes.cliente) != null) return
        val r = armarCliente(clave, System.currentTimeMillis()) ?: return
        if (r.incierto != null) {
            EspejoPendientes.cliente.ultimoComparable = false
            EspejoPendientes.cliente.ultimoIncierto = r.incierto
            devolverAJs(EspejoPendientes.cliente)
            return
        }
        // JS lanzaría: no manda nada y la pantalla se queda como está.
        val arbol = r.arbol ?: return
        if (!forzar && pintadoCliente != null && EspejoArbol.primeraDiferencia(pintadoCliente, arbol) == null) {
            clientePorKotlin = true
            return
        }
        PendientesClienteSheet.recibirDatos(aJson(arbol).toString())
        pintadoCliente = arbol
        clientePorKotlin = true
        repintadosCliente++
    }

    /**
     * Abre los pendientes de un cliente SIN esperar a JS. true = abiertos
     * desde aquí. Lo puede llamar el botón Pendientes de la ficha antes
     * de avisar a JS: el aviso puede salir igual, JS los pide y aquí se
     * comparan sin volver a abrir (PendientesClienteSheet.abrir repinta la
     * que ya está). Hilo principal.
     */
    fun abrirCliente(desde: Activity, clave: String): Boolean {
        try {
            if (!DIRECTO || clave.isEmpty() || EspejoPendientes.compuerta(EspejoPendientes.cliente) != null) return false
            val arbol = armarCliente(clave, System.currentTimeMillis())?.arbol ?: return false
            PendientesClienteSheet.abrir(desde, aJson(arbol).toString())
            enHilo {
                clienteEnHoja = clave
                clientePorKotlin = true
                pintadoCliente = arbol
                abiertosCliente++
            }
            return true
        } catch (err: Throwable) {
            Traza.anota("pendientes.abrirCliente", err)
            return false
        }
    }

    // ═══ CUANDO CAMBIAN LOS DATOS NATIVOS ═══

    /** FirebaseNativeBridge.alCambiarNodo (hilo principal): se salta al hilo. */
    private fun alCambiarDatos() {
        if (!DIRECTO) return
        enHilo {
            repintarPanel(false)
            repintarCliente(false)
        }
    }

    /**
     * EspejoPendientes vio una diferencia (o algo incierto): si lo que se
     * ve lo pintó Kotlin, vuelve lo último de JS. Solo entonces: si ya era
     * de JS, repintarlo no cambia nada. En el hilo.
     */
    fun devolverAJs(p: EspejoPendientes.Pieza) {
        if (!DIRECTO) return
        if (p === EspejoPendientes.panel) {
            if (!panelPorKotlin || !hayJsPanel) return
            aplicarPanelDeJs(jsN, jsPanelJson)
            pintadoPanel = try { arbolPanelJs(jsN, jsPanelJson) } catch (err: Throwable) { null }
            panelPorKotlin = false
            devueltasPanel++
        } else {
            val json = jsClienteJson
            if (!clientePorKotlin || json == null || jsClienteClave != clienteEnHoja) return
            PendientesClienteSheet.recibirDatos(json)
            pintadoCliente = try { arbolJson(json) } catch (err: Throwable) { null }
            clientePorKotlin = false
            devueltasCliente++
        }
    }

    /** Que JS vuelva a mandar lo suyo (EspejoPendientes, una vez por diferencia). */
    fun pedirDatosAJs() {
        ShellNav.enPrincipal {
            val r = CampanaPlugin.emitirEvento("pendientesPideDatos", JSObject())
            if (r != Traza.ENVIADO) Traza.anota("pendientes.pideDatos", r)
        }
    }

    // ═══ LAS ACCIONES ═══

    /** Por qué una acción se deja a JS; null = la resuelve Kotlin. */
    private fun motivoParaJs(p: EspejoPendientes.Pieza): String? = when {
        !ACCIONES_NATIVAS -> "interruptor apagado (PendientesDirectos.ACCIONES_NATIVAS)"
        !Escrituras.ESCRIBIR_NATIVO -> "escrituras nativas apagadas (Escrituras.ESCRIBIR_NATIVO)"
        else -> EspejoPendientes.compuerta(p)
    }

    /**
     * Un botón del panel del día (PanelPendientesSheet.emitir, hilo
     * principal). true = lo resolvió Kotlin y NO hay que avisar a JS.
     * Mismos pasos y mismos textos que _panelAccion de compromisos.js.
     */
    fun accionPanel(accion: String, key: String, estado: String): Boolean {
        try {
            if (accion != "cerrar" && accion != "reabrir") return false
            motivoParaJs(EspejoPendientes.panel)?.let { return aJs(it) }
            val r: Escrituras.Resultado
            val fallo: String
            if (accion == "cerrar") {
                // _panelAccion: un estado que no es de cierre no hace nada.
                if (estado !in PendientesContrato.ESTADOS || estado == "pendiente") return true
                r = Escrituras.cerrarCompromiso(key, estado, System.currentTimeMillis())
                fallo = "No se pudo guardar el cambio. Revisa tu conexión."
            } else {
                r = Escrituras.reabrirCompromiso(key)
                fallo = "No se pudo reabrir. Revisa tu conexión."
            }
            return escribir(r, accion, alListo = { vibrarExito() }, alFallar = {
                avisar(fallo)
                // Como el refrescarCampana() de JS: el renglón vuelve a su lugar.
                enHilo { repintarPanel(true) }
            })
        } catch (err: Throwable) {
            Traza.anota("pendientes.accionPanel", err)
            return aJs("error: " + err.javaClass.simpleName)
        }
    }

    /**
     * Una acción de los pendientes de un cliente
     * (PendientesClienteSheet.emitir, hilo principal). true = la resolvió
     * Kotlin. Mismos pasos y textos que _fichaAccion de compromisos.js.
     */
    fun accionCliente(accion: String, extras: Map<String, String>): Boolean {
        try {
            if (accion != "guardar" && accion != "cerrar" && accion != "reabrir" && accion != "borrar") return false
            motivoParaJs(EspejoPendientes.cliente)?.let { return aJs(it) }
            val ahora = System.currentTimeMillis()
            val repintar = { enHilo { repintarCliente(true) } }
            return when (accion) {
                "guardar" -> {
                    val fecha = extras["fecha"] ?: ""
                    // Si falla, _fichaAccion avisa y sale SIN refrescar.
                    escribir(Escrituras.crearCompromiso(extras, ahora), accion,
                        alListo = { vibrarExito(); tocarTimbre(fecha); repintar() },
                        alFallar = { avisar("No se pudo guardar. Revisa tu conexión.") })
                }
                "cerrar" -> {
                    val estado = extras["estado"] ?: ""
                    if (estado !in PendientesContrato.ESTADOS || estado == "pendiente") return true
                    escribir(Escrituras.cerrarCompromiso(extras["key"], estado, ahora), accion,
                        alListo = { vibrarExito(); repintar() },
                        alFallar = { avisar("No se pudo actualizar. Revisa tu conexión.") })
                }
                "reabrir" -> escribir(Escrituras.reabrirCompromiso(extras["key"]), accion,
                    alListo = { vibrarExito(); repintar() },
                    alFallar = { avisar("No se pudo reabrir. Revisa tu conexión.") })
                else -> borrar(extras["key"] ?: "", repintar)
            }
        } catch (err: Throwable) {
            Traza.anota("pendientes.accionCliente", err)
            return aJs("error: " + err.javaClass.simpleName)
        }
    }

    /** borrarCompromiso: remove de compromisos/<key>, SIN pasar por el espejo (JS tampoco). */
    private fun borrar(key: String, repintar: () -> Unit): Boolean {
        val ruta = "compromisos/$key"
        // ref() del SDK web lanza con una ruta así: JS dice «No se pudo borrar.».
        if (key.isEmpty() || !Escrituras.rutaValida(ruta)) {
            avisar("No se pudo borrar.")
            return true
        }
        val em = FirebaseNativeBridge.escribir("remove", ruta, null) { error ->
            ShellNav.enPrincipal {
                if (error == null) {
                    avisar("Pendiente borrado.")
                    repintar()
                } else {
                    ultimoFalloAccion = "borrar: $error"
                    Traza.anota("pendientes.borrar", error)
                    avisar("No se pudo borrar.")
                }
            }
        }
        if (em.motivo != null) return aJs(em.motivo)
        accionesNativas++
        return true
    }

    /**
     * Escribe lo que calculó Escrituras con el SDK nativo. true = emitida
     * (o no había nada que escribir y ya se avisó); false = sin sesión
     * nativa u otro motivo: la hace JS como siempre.
     */
    private fun escribir(r: Escrituras.Resultado, accion: String, alListo: () -> Unit, alFallar: () -> Unit): Boolean {
        val tipo: String
        val ruta: String
        val valor: Map<String, Any?>
        when (r) {
            is Escrituras.Resultado.Actualiza -> { tipo = "update"; ruta = r.ruta; valor = r.valor }
            is Escrituras.Resultado.Agrega -> { tipo = "push"; ruta = r.ruta; valor = r.valor }
            is Escrituras.Resultado.Nada -> {
                // JS tampoco escribiría (falta cliente o fecha, ruta que el
                // SDK rechaza): el mismo aviso de «no se pudo».
                ultimoFalloAccion = accion + ": " + r.motivo
                ShellNav.enPrincipal { alFallar() }
                return true
            }
        }
        val em = FirebaseNativeBridge.escribir(tipo, ruta, valor) { error ->
            ShellNav.enPrincipal {
                if (error == null) {
                    alListo()
                } else {
                    ultimoFalloAccion = "$accion: $error"
                    Traza.anota("pendientes.$accion", error)
                    alFallar()
                }
            }
        }
        if (em.motivo != null) return aJs(em.motivo)
        accionesNativas++
        return true
    }

    private fun aJs(motivo: String): Boolean {
        accionesAJs++
        ultimoMotivoAccion = motivo
        return false
    }

    /** El Toast de CampanaPlugin.avisar, sin pasar por JS. */
    private fun avisar(texto: String) {
        val ctx = contexto ?: return
        Handler(Looper.getMainLooper()).post {
            try {
                Toast.makeText(ctx, texto, Toast.LENGTH_LONG).show()
            } catch (err: Throwable) {
                Traza.anota("pendientes.avisar", err)
            }
        }
    }

    /** window.vibrarExito: Haptics.notification SUCCESS, el mismo patrón. */
    private fun vibrarExito() {
        val ctx = contexto ?: return
        try {
            @Suppress("DEPRECATION")
            val v = ctx.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator ?: return
            if (!v.hasVibrator()) return
            if (Build.VERSION.SDK_INT >= 26) {
                v.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 35, 65, 21), intArrayOf(0, 250, 0, 180), -1))
            } else {
                @Suppress("DEPRECATION")
                v.vibrate(longArrayOf(0, 35, 65, 21), -1)
            }
        } catch (err: Throwable) {
            Traza.anota("pendientes.vibrar", err)
        }
    }

    /**
     * _tocarTimbre(fecha): solo si el compromiso es de HOY, un POST sin
     * cuerpo a aviso-ahora, sin esperar ni reintentar (si falla, el reloj
     * de Netlify lo recoge). Se llama cuando Firebase ya confirmó el
     * guardado: la función lee Firebase desde el servidor.
     */
    private fun tocarTimbre(fecha: String) {
        if (fecha != PendientesContrato.hoy(System.currentTimeMillis())) return
        val t = Thread {
            try {
                val c = URL("$SITIO_FUNCIONES/aviso-ahora").openConnection() as HttpURLConnection
                c.requestMethod = "POST"
                c.connectTimeout = 10_000
                c.readTimeout = 10_000
                c.doOutput = true
                c.setFixedLengthStreamingMode(0)
                c.outputStream.close()
                val codigo = c.responseCode
                try { c.inputStream.close() } catch (err: Throwable) { Traza.anota("pendientes.timbre.cerrar", err) }
                c.disconnect()
                timbres++
                ultimoTimbre = "HTTP $codigo"
            } catch (err: Throwable) {
                ultimoTimbre = err.javaClass.simpleName + ": " + (err.message ?: "")
                Traza.anota("pendientes.timbre", err)
            }
        }
        t.isDaemon = true
        t.start()
    }

    // ═══ EL TOQUE DE UN AVISO ═══

    /**
     * Se tocó un aviso de compromiso que publicó Kotlin
     * (AvisosCompromisos): abre el panel EN EL DETALLE de ese pendiente,
     * el mismo destino que el aviso de JS (abrirPanel({key})). Llega en el
     * Intent del MainActivity: al crearse (CampanaPlugin.load) o con la app
     * viva (handleOnNewIntent). Si el panel no abre, el modal HTML.
     */
    fun alTocarAviso(intent: Intent?, respaldo: Activity?) {
        val key = intent?.getStringExtra(AvisosCompromisos.EXTRA_TOQUE) ?: return
        try { intent.removeExtra(AvisosCompromisos.EXTRA_TOQUE) } catch (err: Throwable) { Traza.anota("pendientes.tocarAviso", err) }
        // Un respiro para que el MainActivity termine de crearse o de volver al frente.
        Handler(Looper.getMainLooper()).postDelayed({
            try {
                val act = ShellNav.activityVisible()
                    ?: respaldo?.takeIf { !it.isFinishing && !it.isDestroyed }
                    ?: return@postDelayed
                PanelPendientesSheet.abrir(act, key)
                avisosTocados++
            } catch (err: Throwable) {
                Traza.anota("pendientes.tocarAviso", err)
                CampanaPlugin.emitirEvento("campanaTocada", JSObject())
            }
        }, 400L)
    }

    // ═══ JSON PARA LAS PANTALLAS ═══

    /** Mapas y listas de Kotlin a org.json. Nunca null: JSONObject.put(k, null) BORRA la clave. */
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

    // ═══ AJUSTES → PERMISOS ═══

    fun resumen(): JSObject {
        val o = JSObject()
        o.put("directo", DIRECTO)
        o.put("acciones", ACCIONES_NATIVAS)
        val p = JSObject()
        p.put("compuerta", EspejoPendientes.compuerta(EspejoPendientes.panel) ?: "")
        p.put("repintados", repintadosPanel)
        p.put("deJsPintados", jsPintadosPanel)
        p.put("deJsOmitidos", jsOmitidosPanel)
        p.put("devueltas", devueltasPanel)
        p.put("pedidos", EspejoPendientes.panel.pedidos)
        p.put("incierto", EspejoPendientes.panel.ultimoIncierto)
        o.put("panel", p)
        val c = JSObject()
        c.put("compuerta", EspejoPendientes.compuerta(EspejoPendientes.cliente) ?: "")
        c.put("abiertos", abiertosCliente)
        c.put("repintados", repintadosCliente)
        c.put("deJsPintados", jsPintadosCliente)
        c.put("deJsOmitidos", jsOmitidosCliente)
        c.put("devueltas", devueltasCliente)
        c.put("pedidos", EspejoPendientes.cliente.pedidos)
        c.put("incierto", EspejoPendientes.cliente.ultimoIncierto)
        o.put("cliente", c)
        o.put("accionesNativas", accionesNativas)
        o.put("accionesAJs", accionesAJs)
        o.put("ultimoMotivoAccion", ultimoMotivoAccion)
        o.put("ultimoFalloAccion", ultimoFalloAccion)
        o.put("timbres", timbres)
        o.put("ultimoTimbre", ultimoTimbre)
        o.put("avisosTocados", avisosTocados)
        try { o.put("avisos", AvisosCompromisos.resumen()) } catch (err: Throwable) { Traza.anota("pendientes.resumen", err) }
        return o
    }
}
