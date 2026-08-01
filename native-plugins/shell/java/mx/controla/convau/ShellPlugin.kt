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

        fun emitirNavegar(tab: String) {
            val datos = JSObject()
            datos.put("tab", tab)
            instanciaActiva?.notifyListeners("navegar", datos)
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
            } catch (_: Throwable) {
                // El menú nunca debe ser el motivo de que la app no abra.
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
            } catch (_: Throwable) {
            }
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
            } catch (_: Throwable) {
            }
        }
        call.resolve()
    }
}
