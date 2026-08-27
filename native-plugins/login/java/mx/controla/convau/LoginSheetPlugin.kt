package mx.controla.convau

import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Plugin de Login nativo — segunda pieza de la migración, reescrita tras
 * el crash del primer intento (ver el comentario largo en LoginSheet.kt
 * para la causa raíz completa).
 *
 * Sigue el MISMO patrón que NativeSheetPlugin.kt, el piloto que ya lleva
 * 4 pantallas en producción sin un solo crash:
 *   - @CapacitorPlugin + Plugin() — Kotlin nunca decide por sí solo
 *     mostrar nada; siempre es JS quien llama al método.
 *   - `activity` (heredado de Plugin) ya es la FragmentActivity correcta
 *     que Capacitor gestiona — no hace falta buscarla por
 *     (activity as? MainActivity), que fue parte del riesgo del primer
 *     intento.
 *   - `.show(fragmentManager, tag)` — Android maneja el árbol de vistas
 *     internamente.
 *
 * mostrarLogin() — abre la hoja de login. JS decide CUÁNDO llamarla
 *   (típicamente: si convau_nativo.login === true en localStorage,
 *   en vez de mostrar el #login-screen HTML de siempre).
 *   Parámetro opcional `gestorId`: qué gestor va a iniciar sesión.
 *   Sin él, la hoja funciona exactamente igual — solo se pierde la
 *   sesión nativa de Firebase en paralelo (ver FirebaseNativeBridge.kt),
 *   que es puramente de diagnóstico y nunca decide si se entra o no.
 *   IDEMPOTENTE: si ya hay una hoja realmente visible, no crea una
 *   segunda — resuelve sin hacer nada. JS puede llamarla más de una
 *   vez sin preguntar primero si ya está abierta.
 * Evento "loginExitoso" — la hoja confirmó sesión iniciada (mismo
 *   window.doLogin() de siempre). JS puede entonces mostrar #app-root.
 * Evento "loginCancelado" — el gestor cerró la hoja sin iniciar sesión
 *   (deslizó hacia abajo, tocó fuera, o back). JS decide qué hacer —
 *   normalmente, seguir mostrando el HTML de login de siempre.
 */
@CapacitorPlugin(name = "LoginSheetPlugin")
class LoginSheetPlugin : Plugin() {

    /** Misma razón que enPrincipal() en NativeSheetPlugin.kt: un método
     *  de plugin no llega en el hilo principal, y aquí se toca el
     *  FragmentManager. */
    private fun enPrincipal(bloque: () -> Unit) {
        if (android.os.Looper.myLooper() == android.os.Looper.getMainLooper()) {
            bloque()
        } else {
            android.os.Handler(android.os.Looper.getMainLooper()).post { bloque() }
        }
    }

    @PluginMethod
    fun mostrarLogin(call: PluginCall) {
        enPrincipal { mostrarLoginEnPrincipal(call) }
    }

    private fun mostrarLoginEnPrincipal(call: PluginCall) {
        val act = activity
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir el login nativo: actividad no compatible.")
            return
        }

        // CONFIRMADO como causa real de un bug reportado en campo: el
        // gestor entra a escribir su correo y contraseña, y a media
        // captura la hoja "se resetea" — pide todo de nuevo. Causa
        // real: Firebase Auth puede disparar onAuthStateChanged en su
        // rama "sin sesión" MÁS DE UNA VEZ durante el arranque
        // (restaurar una sesión persistida es asíncrono, y el propio
        // SDK a veces notifica un estado transitorio antes del
        // definitivo — documentado, no un caso raro). Cada disparo
        // volvía a llamar a mostrarLogin() desde JS sin saber que la
        // hoja ya estaba abierta. .show() con el mismo tag no
        // reemplaza la hoja existente — AGREGA una segunda
        // BottomSheetDialogFragment en blanco encima de la primera,
        // y lo que el gestor ya había escrito se veía "perdido" (en
        // realidad seguía ahí, solo tapado por la hoja nueva).
        //
        // .isShowing y no solo "existe con ese tag": una hoja puede
        // seguir registrada un instante mientras termina de cerrarse
        // — sin este chequeo, una hoja a medio cerrar bloquearía
        // para siempre la posibilidad de abrir una nueva.
        val existente = act.supportFragmentManager.findFragmentByTag("loginSheet") as? LoginSheet
        if (existente != null && existente.isAdded && existente.dialog?.isShowing == true) {
            call.resolve()
            return
        }

        val wv = bridge?.getWebView()
        if (wv == null) {
            call.reject("No se pudo abrir el login nativo: WebView no disponible todavía.")
            return
        }

        // Mismo crash real confirmado en campo que ya se corrigió en
        // NativeSheetPlugin.kt (mostrarCliente/mostrarNuevoCliente/
        // mostrarEditarCliente) — ver el comentario completo ahí.
        // El try/catch de abajo ya atrapaba la excepción antes de que
        // crasheara la app, pero verificar aquí evita construir toda
        // la hoja para luego descartarla, y da un mensaje más
        // específico que el genérico "Error al mostrar login nativo:
        // Can not perform this action after onSaveInstanceState".
        if (act.supportFragmentManager.isStateSaved) {
            call.reject("No se pudo abrir el login: la app estaba guardando su estado en ese instante. Intenta de nuevo.")
            return
        }

        val hoja = LoginSheet.nuevaInstancia(wv, call.getString("gestorId") ?: "")

        hoja.onExito = {
            // Antes esto emitía a ciegas: si JS no escuchaba ese evento,
            // el botón simplemente no hacía nada y nadie se enteraba.
            val estado1 = Traza.emitir("loginExitoso", instanciaViva(), tieneOyentes("loginExitoso")) {
                notifyListeners("loginExitoso", JSObject())
            }
            if (estado1 != Traza.ENVIADO) {
                Traza.avisa("loginExitoso", "La sesión no se pudo entregar a la app. " + Traza.explicar(estado1))
            }
        }
        hoja.onCancelar = {
            // Se anota pero no se molesta al gestor: es un cierre.
            Traza.emitir("loginCancelado", instanciaViva(), tieneOyentes("loginCancelado")) {
                notifyListeners("loginCancelado", JSObject())
            }
        }

        try {
            // mostrarUnaSola ya no falla con excepción cuando el gestor
            // de fragmentos guardó su estado: devuelve false. Sin mirar
            // ese valor, el login "abría" sin abrirse y la app se
            // quedaba en la pantalla de carga.
            if (!ShellNav.mostrarUnaSola(act.supportFragmentManager, "loginSheet", hoja)) {
                call.reject("El login nativo no se pudo mostrar en este momento.")
                return
            }
            call.resolve()
        } catch (e: Throwable) {
            // Si mostrar la hoja falla por cualquier motivo, se rechaza
            // la llamada con el mensaje real en vez de dejar que la
            // excepción se pierda — JS puede entonces decidir mostrar
            // el HTML de login de siempre como respaldo.
            call.reject("Error al mostrar login nativo: ${e.message}")
        }
    }

    @PluginMethod
    fun cerrarLogin(call: PluginCall) {
        enPrincipal { cerrarLoginEnPrincipal(call) }
    }

    private fun cerrarLoginEnPrincipal(call: PluginCall) {
        val act = activity
        if (act is FragmentActivity) {
            val existente = act.supportFragmentManager.findFragmentByTag("loginSheet") as? LoginSheet
            existente?.dismiss()
        }
        call.resolve()
    }

    /** hasListeners() es protegido: esto lo deja usable desde Traza. */
    fun tieneOyentes(evento: String): Boolean = hasListeners(evento)

    /** Si el puente sigue vivo. */
    private fun instanciaViva(): Boolean = bridge != null

}
