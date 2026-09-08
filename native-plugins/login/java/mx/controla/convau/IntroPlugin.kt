package mx.controla.convau

import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Plugin de la intro de arranque.
 *
 * Mismo patron que LoginSheetPlugin: JS decide CUANDO, Kotlin nunca se
 * auto-invoca. El registro es automatico —el CI busca @CapacitorPlugin
 * en los .kt que llegaron— asi que no hay ninguna lista que actualizar.
 *
 * mostrarIntro() — abre la intro. IDEMPOTENTE: si ya hay una visible,
 *   resuelve sin abrir una segunda. El arranque puede llamarla mas de
 *   una vez (Firebase avisa dos veces al arrancar, y eso ya causo hojas
 *   apiladas en el login) sin preguntar antes.
 *
 * Evento "introTerminada" — la animacion acabo o el gestor la salto.
 *   JS lo usa para seguir con el arranque normal.
 *
 * POR QUE ADEMAS RESUELVE LA LLAMADA. JS no espera el evento para
 * continuar: arranca su propio reloj y sigue pase lo que pase. Un
 * adorno no puede dejar a nadie sin poder cobrar.
 */
@CapacitorPlugin(name = "IntroPlugin")
class IntroPlugin : Plugin() {

    @PluginMethod
    fun mostrarIntro(call: PluginCall) {
        ShellNav.enPrincipal { mostrarIntroEnPrincipal(call) }
    }

    private fun mostrarIntroEnPrincipal(call: PluginCall) {
        val act = activity
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir la intro: actividad no compatible.")
            return
        }

        val existente = act.supportFragmentManager.findFragmentByTag("introSheet") as? IntroSheet
        if (existente != null && existente.isAdded && existente.dialog?.isShowing == true) {
            call.resolve()
            return
        }

        if (act.supportFragmentManager.isStateSaved) {
            call.reject("No se pudo abrir la intro: la app estaba guardando su estado.")
            return
        }

        val hoja = IntroSheet.nuevaInstancia()
        hoja.onTerminar = {
            Traza.emitir("introTerminada", instanciaViva(), tieneOyentes("introTerminada")) {
                notifyListeners("introTerminada", JSObject())
            }
        }

        try {
            if (!ShellNav.mostrarUnaSola(act.supportFragmentManager, "introSheet", hoja)) {
                call.reject("La intro no se pudo mostrar en este momento.")
                return
            }
            call.resolve()
        } catch (e: Throwable) {
            call.reject("Error al mostrar la intro: ${e.message}")
        }
    }

    /** hasListeners() es protegido: esto lo deja usable desde Traza. */
    fun tieneOyentes(evento: String): Boolean = hasListeners(evento)

    private fun instanciaViva(): Boolean = bridge != null
}
