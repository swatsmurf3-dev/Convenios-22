package mx.controla.convau

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Plugin del contenedor (shell). Dos trabajos, ninguno de navegación
 * propia:
 *
 *  1) Instalar el menú nativo en la pantalla que aloja el WebView.
 *     Esto NO se hace desde Kotlin por su cuenta al arrancar: JS llama
 *     a activarMenuNativo() cuando ya hay sesión. Antes de eso hay un
 *     login encima y un menú asomándose por debajo sería un error.
 *
 *  2) Emitir "navegar" {tab} cuando se toca una pestaña, desde
 *     cualquier pantalla nativa. JS resuelve con window.navegarA(),
 *     que ya sabe qué pantallas existen y cuáles son nativas. Kotlin
 *     no mantiene una segunda copia de ese mapa.
 *
 * marcarPestana({tab}) — JS avisa qué pestaña quedó activa cuando la
 *   navegación la inició el propio HTML (por ejemplo, "Ver los
 *   vencidos restantes en Cartera" desde Hoy). Sin esto el menú se
 *   quedaría marcando la pestaña anterior.
 */
@CapacitorPlugin(name = "ShellPlugin")
class ShellPlugin : Plugin() {

    companion object {
        private var instanciaActiva: ShellPlugin? = null

        /**
         * Si esto no llega, tocar una pestaña del menú no hace nada —
         * y era exactamente así de silencioso.
         */
        fun emitirNavegar(tab: String): String {
            val datos = JSObject()
            datos.put("tab", tab)
            // v411: la hora del toque, para que JS mida cuánto tardó en
            // recibirlo. Mismo reloj de pared en los dos lados del puente.
            datos.put("t", System.currentTimeMillis())
            val inst = instanciaActiva
            val estado = Traza.emitir("navegar", inst != null,
                inst?.tieneOyentes("navegar") == true) {
                inst?.notifyListeners("navegar", datos)
            }
            if (estado != Traza.ENVIADO) {
                Traza.avisa("navegar", "No se pudo cambiar de pantalla. " + Traza.explicar(estado))
            }
            return estado
        }

        /**
         * ¿Esta Activity es la que aloja el WebView?
         *
         * Se pregunta por IDENTIDAD, no por nombre: `activity` de
         * cualquier plugin apunta siempre al MainActivity que aloja el
         * puente —ver la nota larga de ShellNav— así que aquí esa
         * propiedad, que en otros sitios es una trampa, es justo la
         * respuesta.
         *
         * El nombre queda de respaldo para el hueco de antes de que el
         * plugin cargue. MainActivity lo genera Capacitor y hay
         * exactamente uno, pero comparar cadenas es lo segundo mejor y
         * por eso va segundo.
         */
        fun esElContenedorDelWebView(a: android.app.Activity): Boolean {
            val puente = instanciaActiva?.actividadPuente()
            if (puente != null) return puente === a
            return a.javaClass.name.endsWith("MainActivity")
        }

        /**
         * Sube o baja el telón del WebView. Ver el bloque EL TELÓN en
         * ShellNav.
         *
         * Silencioso a propósito, al revés que emitirNavegar: si JS no
         * registró el evento —un navegador, una sesión sin menú— lo que
         * toca es no tapar nada, no dar un aviso. Traza.emitir lo anota
         * igual, que es donde se mira si un día no sube.
         */
        fun emitirTelon(tapar: Boolean) {
            // v420: sin WebView no hay telón que subir ni bajar; solo
            // llenaba la traza de «sinJs/telon».
            if (ArranqueNativo.sinJs()) return
            val datos = JSObject()
            datos.put("tapar", tapar)
            val inst = instanciaActiva
            Traza.emitir("telon", inst != null, inst?.tieneOyentes("telon") == true) {
                inst?.notifyListeners("telon", datos)
            }
        }
    }

    override fun load() {
        super.load()
        instanciaActiva = this
    }

    override fun handleOnDestroy() {
        if (instanciaActiva === this) instanciaActiva = null
        super.handleOnDestroy()
    }

    /** v419: un atajo del ícono con la app ya abierta y sin WebView (ArranqueNativo). */
    override fun handleOnNewIntent(intent: android.content.Intent) {
        super.handleOnNewIntent(intent)
        try { ArranqueNativo.alNuevoIntent(intent) } catch (e: Throwable) { Traza.anota("ShellPlugin.nuevoIntent", e) }
    }

    /**
     * Muestra y engancha el menú de la pantalla que aloja el WebView.
     * Es la pantalla base: nunca se cierra al navegar (cerrarAlNavegar
     * = false), a diferencia de Hoy o Cartera.
     */
    @PluginMethod
    fun activarMenuNativo(call: PluginCall) {
        val act = activity
        if (act == null) {
            call.reject("No se pudo activar el menú: actividad no disponible.")
            return
        }
        act.runOnUiThread {
            try {
                val nav = act.findViewById<android.view.View>(R.id.shellNav)
                if (nav != null) {
                    nav.visibility = android.view.View.VISIBLE
                    ShellNav.instalar(act, call.getString("tab") ?: ShellNav.TAB_HOY, false)
                }
            } catch (err: Throwable) {
                // El menú nunca debe ser el motivo de que la app no abra.
                Traza.anota("ShellPlugin.activarMenuNativo", err)
            }
        }
        call.resolve()
    }

    /** Oculta el menú del contenedor (por ejemplo, al cerrar sesión). */
    @PluginMethod
    fun ocultarMenuNativo(call: PluginCall) {
        val act = activity
        act?.runOnUiThread {
            try {
                act.findViewById<android.view.View>(R.id.shellNav)?.visibility =
                    android.view.View.GONE
            } catch (err: Throwable) {
                Traza.anota("ShellPlugin.ocultarMenuNativo", err)
            }
        }
        call.resolve()
    }

    /**
     * ELEGIR DE UNA LISTA, EN NATIVO.
     *
     * BUG REAL QUE LO OBLIGA A EXISTIR: "Iniciar ruta" en la pantalla
     * Hoy, cuando los pendientes del día se reparten en dos o más
     * zonas, abría un selector de zona que es un overlay del HTML. Pero
     * Hoy es una Activity ENCIMA del WebView, así que ese selector
     * nacía debajo, invisible — el gestor tocaba "Iniciar ruta" y la
     * app se quedaba sin hacer nada aparente, esperando una respuesta
     * que él no podía dar.
     *
     * Es exactamente el mismo fallo que ya obligó a mover los confirm()
     * de Ajustes a diálogos nativos y a cambiar el <input type="file">
     * por ACTION_OPEN_DOCUMENT. La diferencia es que este estaba en la
     * acción más usada del día.
     *
     * Va en el shell y no en el plugin de Hoy a propósito: cualquier
     * pantalla nativa puede necesitar preguntar "¿cuál de estos?", y
     * tener un solo mecanismo evita que la próxima vuelva a caer en un
     * overlay invisible.
     *
     * Kotlin no decide nada: recibe las opciones ya armadas por JS y
     * devuelve la que se tocó, o cadena vacía si se canceló.
     */
    @PluginMethod
    fun elegirOpcion(call: PluginCall) {
        val act = ShellNav.activityVisible() ?: activity
        if (act == null) {
            call.reject("No hay pantalla activa donde preguntar.")
            return
        }
        val titulo = call.getString("titulo") ?: ""
        val opciones = try {
            org.json.JSONArray(call.getString("opcionesJson") ?: "[]")
        } catch (_: Throwable) {
            org.json.JSONArray()
        }
        if (opciones.length() == 0) {
            call.reject("No hay opciones que mostrar.")
            return
        }

        val valores = ArrayList<String>()
        val rotulos = ArrayList<String>()
        for (i in 0 until opciones.length()) {
            val o = opciones.optJSONObject(i) ?: continue
            valores.add(o.optString("v", ""))
            // El renglón puede llevar una segunda línea (cuántas paradas,
            // cuántas sin GPS): se junta con salto porque un diálogo de
            // lista de Android pinta el texto tal cual.
            val sub = o.optString("sub", "")
            rotulos.add(if (sub.isBlank()) o.optString("l", "") else o.optString("l", "") + "\n" + sub)
        }

        act.runOnUiThread {
            try {
                android.app.AlertDialog.Builder(act)
                    .setTitle(titulo)
                    .setItems(rotulos.toTypedArray()) { _, cual ->
                        val r = JSObject()
                        r.put("valor", valores.getOrElse(cual) { "" })
                        call.resolve(r)
                    }
                    .setOnCancelListener {
                        val r = JSObject()
                        r.put("valor", "")
                        call.resolve(r)
                    }
                    .show()
            } catch (e: Throwable) {
                call.reject("No se pudo mostrar la lista: ${e.message}")
            }
        }
    }

    /**
     * PREGUNTA DE SÍ O NO, EN NATIVO.
     *
     * Hermano de elegirOpcion() y por el mismo motivo. El caso que lo
     * destapó: el botón "Cambiar de gestor" del boleto de login llama a
     * window.cambiarDeGestor(), que pregunta con confirm(). Ese confirm
     * nace dentro del WebView, debajo de la hoja de login — así que
     * tocar ese botón hoy no hace absolutamente nada visible.
     *
     * Devuelve {ok:true|false}. Cancelar es "false", no un rechazo: una
     * pregunta contestada que no es la respuesta esperada no es un
     * error, y tratarla como tal obligaría a envolver cada llamada.
     */
    @PluginMethod
    fun confirmar(call: PluginCall) {
        val act = ShellNav.activityVisible() ?: activity
        if (act == null) {
            call.reject("No hay pantalla activa donde preguntar.")
            return
        }
        val mensaje = call.getString("mensaje") ?: ""
        val titulo = call.getString("titulo") ?: ""
        val aceptar = call.getString("aceptar") ?: "Continuar"
        val cancelar = call.getString("cancelar") ?: "Cancelar"
        act.runOnUiThread {
            try {
                val b = android.app.AlertDialog.Builder(act)
                if (titulo.isNotBlank()) b.setTitle(titulo)
                b.setMessage(mensaje)
                    .setPositiveButton(aceptar) { _, _ ->
                        call.resolve(JSObject().apply { put("ok", true) })
                    }
                    .setNegativeButton(cancelar) { _, _ ->
                        call.resolve(JSObject().apply { put("ok", false) })
                    }
                    .setOnCancelListener {
                        call.resolve(JSObject().apply { put("ok", false) })
                    }
                    .show()
            } catch (e: Throwable) {
                call.reject("No se pudo preguntar: ${e.message}")
            }
        }
    }

    /**
     * MODO SOL — la misma app con el contraste al máximo.
     *
     * No usa ThemeOverlay.ConvAU.Sol: eso no podía funcionar porque los
     * layouts referencian @color/cau_* directo y un overlay solo cambia
     * lo que resuelve ?attr/. Usa el mecanismo de DayNight, que Android
     * ya trae y que Theme.ConvAU ya hereda: al cambiar el modo, los 331
     * puntos donde se usa un color de marca se resuelven contra la otra
     * carpeta de recursos, sin tocar un solo layout.
     *
     * OJO CON LA INVERSIÓN: "noche" es el Modo Sol. Ver el comentario
     * largo en values-night/colors_convau.xml — está así para que un
     * fallo deje la app como siempre en vez de con una paleta que nadie
     * ha visto en campo.
     *
     * setDefaultNightMode recrea las Activities vivas, así que quien lo
     * llame debe asumir que la pantalla se repinta. Desde Ajustes eso es
     * justo lo que se quiere: el gestor toca el interruptor y ve el
     * cambio de inmediato.
     */
    @PluginMethod
    fun modoSol(call: PluginCall) {
        val activo = call.getBoolean("activo", false) == true
        try {
            androidx.appcompat.app.AppCompatDelegate.setDefaultNightMode(
                if (activo) androidx.appcompat.app.AppCompatDelegate.MODE_NIGHT_YES
                else androidx.appcompat.app.AppCompatDelegate.MODE_NIGHT_NO
            )
        } catch (err: Throwable) {
            // Un modo de color que no se puede aplicar no debe tumbar
            // nada: la app se queda con la paleta que ya tenía.
            Traza.anota("ShellPlugin.modoSol", err)
        }
        call.resolve()
    }

    @PluginMethod
    fun marcarPestana(call: PluginCall) {
        val act = activity
        val tab = call.getString("tab") ?: ShellNav.TAB_HOY
        act?.runOnUiThread {
            try {
                if (act.findViewById<android.view.View>(R.id.shellNav) != null) {
                    ShellNav.instalar(act, tab, false)
                }
            } catch (err: Throwable) {
                Traza.anota("ShellPlugin.marcarPestana", err)
            }
        }
        call.resolve()
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * LA TRAZA DE KOTLIN NO TENÍA QUIEN LA LEYERA
     * ═══════════════════════════════════════════════════════════════
     * Traza.kt dice en su propio encabezado que guarda las anotaciones
     * "para poder leerlas después desde Ajustes sin cable ni
     * computadora". Esa segunda mitad nunca se escribió: Traza.leer()
     * existía y NADIE la llamaba.
     *
     * O sea que todo lo que ocho plugins llevan anotando desde hace
     * versiones —cada catch, cada emisión sin oyente, cada transacción
     * que no se pudo vaciar— se quedaba en memoria hasta que la app se
     * cerraba. El panel de diagnóstico enseña la traza de JS, que es
     * otro buzón distinto y no contiene ni una línea de éstas.
     *
     * Esto es solo el grifo. Va en ShellPlugin porque es el plugin del
     * contenedor: existe siempre, esté abierta la pantalla que esté.
     */
    @PluginMethod
    fun leerTraza(call: PluginCall) {
        val datos = JSObject()
        datos.put("texto", try { Traza.leer() } catch (err: Throwable) { "No se pudo leer la traza: " + err })
        call.resolve(datos)
    }

    /** hasListeners() es protegido: esto lo deja usable desde el
     *  companion de arriba y desde Traza. */
    fun tieneOyentes(evento: String): Boolean = hasListeners(evento)

    /** Mismo motivo que tieneOyentes(): dejar `activity` —la del
     *  puente, siempre el MainActivity— al alcance del companion. */
    fun actividadPuente(): android.app.Activity? = activity

}
