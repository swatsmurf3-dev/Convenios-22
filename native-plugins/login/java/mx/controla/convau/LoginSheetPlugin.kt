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

    /**
     * v419 · LOGIN NATIVO PURO — lo que LoginNativo necesita del puente:
     * la Activity que aloja el WebView, el propio WebView y los eventos a
     * JS. Cada evento va con su notifyListeners literal (así
     * herramientas/oyentes-de-hoja.mjs comprueba que JS lo escucha).
     */
    companion object {
        @Volatile private var instancia: LoginSheetPlugin? = null

        /** Siempre el MainActivity (Plugin.activity), o null sin plugin. */
        fun actividadPuente(): android.app.Activity? = instancia?.activity

        fun webView(): android.webkit.WebView? = instancia?.bridge?.getWebView()

        private fun emitir(evento: String, enviar: (LoginSheetPlugin) -> Unit): String {
            val inst = instancia
            return Traza.emitir(evento, inst?.bridge != null, inst?.tieneOyentes(evento) == true) {
                if (inst != null) enviar(inst)
            }
        }

        fun emitirLoginExitoso(): String = emitir("loginExitoso") { it.notifyListeners("loginExitoso", JSObject()) }

        fun emitirLoginCancelado(): String = emitir("loginCancelado") { it.notifyListeners("loginCancelado", JSObject()) }

        /** Kotlin abrió LA sesión: JS inicia su SDK Web (ver LoginNativo.entregarAJs). */
        fun emitirSesionNativa(d: JSObject): String = emitir("sesionNativa") { it.notifyListeners("sesionNativa", d) }

        /** Kotlin cerró la sesión: JS cierra la de su SDK Web. */
        fun emitirSesionCerrada(): String = emitir("sesionCerrada") { it.notifyListeners("sesionCerrada", JSObject()) }

        /** Kotlin olvidó el gestor: JS recarga (su SDK Web es de la cartera anterior). */
        fun emitirGestorCambiado(d: JSObject): String = emitir("gestorCambiado") { it.notifyListeners("gestorCambiado", d) }
    }

    override fun load() {
        super.load()
        instancia = this
        PrefsNativas.iniciar(context)
        // v419: la sesión de la app sin WebView. Carga dentro de super.onCreate
        // de MainActivity, ANTES de que ArranqueNativo decida el modo: sin
        // esto, el arranque no apaga el WebView (no habría cómo entrar).
        ArranqueNativo.sesion = { act, alEntrar -> LoginNativo.alArrancar(act, alEntrar) }
        // v419: lo que Ajustes (AjustesNativos) le pide a esta pieza.
        AjustesNativos.cambiarMiContrasena = { actual, nueva, repetir, fin ->
            LoginNativo.cambiarMiContrasena(actual, nueva, repetir) { av ->
                fin(AjustesNativos.AvisoCuenta(av.texto, av.tono, av.vibrar, av.limpiar))
            }
        }
        AjustesNativos.correoDeLaSesion = { LoginNativo.correoDeLaSesion() }
        AjustesNativos.cambiarDeGestor = { act, ya -> LoginNativo.cambiarDeGestor(act, ya) }
    }

    override fun handleOnDestroy() {
        if (instancia === this) instancia = null
        super.handleOnDestroy()
    }

    @PluginMethod
    fun mostrarLogin(call: PluginCall) {
        ShellNav.enPrincipal { mostrarLoginEnPrincipal(call) }
    }

    private fun mostrarLoginEnPrincipal(call: PluginCall) {
        val act = activity
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir el login nativo: actividad no compatible.")
            return
        }

        // v419: con LoginNativo.PURO la hoja la arma LoginNativo (mismos
        // rechazos, misma idempotencia). Con el interruptor apagado sigue
        // todo lo de abajo, sin tocar.
        if (LoginNativo.PURO) {
            val motivo = LoginNativo.mostrarDesdeJs(act, bridge?.getWebView())
            if (motivo == null) call.resolve() else call.reject(motivo)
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
        ShellNav.enPrincipal { cerrarLoginEnPrincipal(call) }
    }

    private fun cerrarLoginEnPrincipal(call: PluginCall) {
        val act = activity
        if (act is FragmentActivity) {
            val existente = act.supportFragmentManager.findFragmentByTag("loginSheet") as? LoginSheet
            existente?.dismiss()
        }
        call.resolve()
    }

    /**
     * v419 · tomarEntrega({gestorId}) → {gestorId, correo, pass} o {}. Las
     * credenciales con que Kotlin acaba de abrir la sesión nativa, para que
     * JS inicie su SDK Web sin volver a sondear. Se sueltan al leerlas.
     */
    @PluginMethod
    fun tomarEntrega(call: PluginCall) {
        val gestorId = call.getString("gestorId") ?: ""
        // En el principal, como la entrega: leerla y soltarla no se cruza con otra.
        ShellNav.enPrincipal {
            val o = JSObject()
            try {
                val e = LoginNativo.tomarEntrega(gestorId)
                if (e != null) {
                    o.put("gestorId", e.first)
                    o.put("correo", e.second)
                    o.put("pass", e.third)
                }
            } catch (t: Throwable) {
                Traza.anota("LoginSheetPlugin.tomarEntrega", t)
            }
            call.resolve(o)
        }
    }

    /** v419 · doLogout de JS: con PURO se cierra también la sesión nativa. */
    @PluginMethod
    fun cerrarSesionNativa(call: PluginCall) {
        ShellNav.enPrincipal {
            try { LoginNativo.alCerrarSesionDesdeJs() } catch (t: Throwable) { Traza.anota("LoginSheetPlugin.cerrarSesionNativa", t) }
            call.resolve()
        }
    }

    /** v419 · JS cambió la contraseña: con PURO la sesión nativa vuelve a entrar con la nueva. */
    @PluginMethod
    fun contrasenaCambiada(call: PluginCall) {
        val correo = call.getString("correo") ?: ""
        val nueva = call.getString("nueva") ?: ""
        ShellNav.enPrincipal {
            try { LoginNativo.alCambiarContrasenaDesdeJs(context, correo, nueva) } catch (t: Throwable) { Traza.anota("LoginSheetPlugin.contrasenaCambiada", t) }
            call.resolve()
        }
    }

    /** hasListeners() es protegido: esto lo deja usable desde Traza. */
    fun tieneOyentes(evento: String): Boolean = hasListeners(evento)

    /** Si el puente sigue vivo. */
    private fun instanciaViva(): Boolean = bridge != null

}
