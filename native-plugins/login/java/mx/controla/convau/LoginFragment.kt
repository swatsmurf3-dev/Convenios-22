package mx.controla.convau

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.webkit.ValueCallback
import android.webkit.WebView
import androidx.fragment.app.Fragment
import com.google.android.material.button.MaterialButton
import com.google.android.material.textfield.TextInputEditText
import com.google.android.material.textfield.TextInputLayout
import org.json.JSONObject

/**
 * Pantalla de Login — "Boleto Nocturno". Primera pantalla nativa completa
 * de la migración (propuesta-migracion-convau.md, orden §6).
 *
 * PATRÓN — igual que ClienteSheet/EditarClienteSheet/NuevoClienteSheet:
 * Kotlin es SOLO capa de presentación. NO reimplementa autenticación:
 * escribe en los campos ocultos #login-email / #login-pass del HTML de
 * siempre y llama a window.doLogin(), que ya existe, ya maneja los
 * códigos de error de Firebase y ya está probado en producción. Este
 * Fragment nunca duplica esa lógica — la usa.
 *
 * Contrato de eventos (native-plugins/CONTRATO.md):
 *   Kotlin -> JS   : evaluateJavascript(...) para escribir campos y
 *                    disparar doLogin() / recuperarContrasena() /
 *                    cambiarDeGestor(), todas funciones window.* ya
 *                    existentes — ninguna se reescribe aquí.
 *   JS -> Kotlin   : el propio WebView expone el resultado por el
 *                    ValueCallback de evaluateJavascript al leer
 *                    #login-error y el estado de #login-screen — ver
 *                    iniciarSondeoDeResultado(). Es sondeo simple (poll),
 *                    no un canal de eventos nuevo: no hace falta más
 *                    para una pantalla que solo espera un resultado.
 *
 * Bandera de reversión (§7): este Fragment solo se muestra si
 * convau_nativo.login == true en localStorage del WebView. Si el
 * interruptor de Ajustes -> "Pantallas nativas" lo apaga, MainActivity
 * sigue mostrando el WebView con #login-screen de siempre — ver
 * NativeScreenGate.kt para el punto único de esa decisión.
 */
class LoginFragment : Fragment() {

    /** WebView oculto que ya trae cargado index.html con la sesión de Firebase Auth viva. */
    private var webView: WebView? = null

    private var sondeoActivo = false
    private val manejador = android.os.Handler(android.os.Looper.getMainLooper())

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        return inflater.inflate(R.layout.lg_login, container, false)
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        // getBridge() es el método público que BridgeActivity expone
        // (heredado por MainActivity); getWebView() es el getter público
        // de Bridge. Ninguno de los dos depende de reglas de visibilidad
        // de paquete — son la API pública y documentada de Capacitor.
        webView = (activity as? MainActivity)?.getBridge()?.getWebView()

        val correoWrap = view.findViewById<TextInputLayout>(R.id.lgCorreoWrap)
        val passWrap = view.findViewById<TextInputLayout>(R.id.lgPassWrap)
        val correo = view.findViewById<TextInputEditText>(R.id.lgCorreo)
        val pass = view.findViewById<TextInputEditText>(R.id.lgPass)
        val btnEntrar = view.findViewById<MaterialButton>(R.id.lgBtnEntrar)
        val progreso = view.findViewById<View>(R.id.lgProgreso)
        val error = view.findViewById<android.widget.TextView>(R.id.lgError)
        val btnRecuperar = view.findViewById<MaterialButton>(R.id.lgBtnRecuperar)
        val btnCambiarGestor = view.findViewById<MaterialButton>(R.id.lgBtnCambiarGestor)
        val talonNum = view.findViewById<android.widget.TextView>(R.id.lgTalonNum)
        val gestorLbl = view.findViewById<android.widget.TextView>(R.id.lgGestor)
        val sinConexion = view.findViewById<View>(R.id.lgSinConexion)
        val perforacion = view.findViewById<android.widget.LinearLayout>(R.id.lgPerforacion)

        // La línea perforada es un LinearLayout con weightSum="20" en el
        // XML (ver lg_login.xml) precisamente porque un layout estático no
        // puede repetir un drawable N veces por sí solo — se rellena aquí
        // con puntos de peso 1 cada uno. Sin este bloque, #lgPerforacion
        // se queda vacío y el efecto de boleto troquelado no se ve.
        repeat(20) {
            val punto = View(requireContext()).apply {
                setBackgroundResource(R.drawable.lg_perforacion_punto)
                layoutParams = android.widget.LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f)
            }
            perforacion.addView(punto)
        }

        // Talón con folio aleatorio de 3 dígitos, igual espíritu que la
        // versión HTML (login-talon-num), solo que aquí no depende de JS
        // para pintarse: se ve antes de que el WebView termine de cargar.
        talonNum.text = "#" + (100..999).random().toString()

        // Nombre del gestor activo — se refleja del WebView una vez cargado
        // (localStorage.gestorActivo), NO se decide aquí.
        leerGestorActivoDeJs { nombre ->
            if (nombre.isNotBlank()) gestorLbl.text = nombre
        }

        fun ponerCargando(cargando: Boolean) {
            btnEntrar.isEnabled = !cargando
            btnEntrar.text = if (cargando) "Entrando…" else "Entrar"
            progreso.visibility = if (cargando) View.VISIBLE else View.GONE
        }

        fun mostrarError(msg: String?) {
            if (msg.isNullOrBlank()) {
                error.visibility = View.GONE
            } else {
                error.text = msg
                error.visibility = View.VISIBLE
            }
        }

        btnEntrar.setOnClickListener {
            val emailVal = correo.text?.toString()?.trim().orEmpty()
            val passVal = pass.text?.toString().orEmpty()

            if (emailVal.isEmpty() || passVal.isEmpty()) {
                mostrarError("Completa correo y contraseña.")
                return@setOnClickListener
            }

            mostrarError(null)
            ponerCargando(true)

            // No se reimplementa Firebase Auth aquí. Se escribe en los
            // campos de siempre y se llama a la función que YA existe,
            // YA está probada, y YA maneja los 4 códigos de error de
            // Firebase (auth/invalid-credential, user-not-found,
            // wrong-password, too-many-requests). Duplicar esa lógica en
            // Kotlin sería exactamente lo que la Regla 4 prohíbe: tocar
            // reglas de negocio que no cambian con la migración visual.
            // Se limpia #login-error ANTES de llamar a doLogin(). Sin
            // esto, un mensaje de error de un intento previo se quedaría
            // en el DOM y el sondeo de abajo podría leerlo como si
            // perteneciera a ESTE intento — doLogin() solo escribe en
            // login-error cuando falla, nunca lo vacía en el camino de
            // éxito, así que hay que vaciarlo nosotros antes de empezar.
            val js = """
                (function(){
                    document.getElementById('login-error').textContent = '';
                    document.getElementById('login-email').value = ${JSONObject.quote(emailVal)};
                    document.getElementById('login-pass').value = ${JSONObject.quote(passVal)};
                    window.doLogin();
                })();
            """.trimIndent()
            ejecutarEnJs(webView, js, null)

            iniciarSondeoDeResultado(
                onExito = {
                    ponerCargando(false)
                    (activity as? NativeScreenHost)?.onLoginExitoso()
                },
                onError = { msg ->
                    ponerCargando(false)
                    mostrarError(msg)
                },
                onSinConexion = {
                    sinConexion.visibility = View.VISIBLE
                }
            )
        }

        btnRecuperar.setOnClickListener {
            val emailVal = correo.text?.toString()?.trim().orEmpty()
            val js = """
                (function(){
                    document.getElementById('login-email').value = ${JSONObject.quote(emailVal)};
                    window.recuperarContrasena();
                })();
            """.trimIndent()
            ejecutarEnJs(webView, js, null)
        }

        btnCambiarGestor.setOnClickListener {
            ejecutarEnJs(webView, "window.cambiarDeGestor();", null)
        }

        correoWrap.setOnClickListener { }
        passWrap.setOnClickListener { }
    }

    /**
     * Sondeo simple del resultado: cada 400ms, hasta 15s, lee
     * #login-error y si #login-screen quedó oculto (=> sesión iniciada).
     * No es elegante, pero es exactamente lo que la versión HTML hacía
     * de forma síncrona dentro del propio DOM — aquí solo se observa
     * desde afuera, sin tocar la función real.
     */
    private fun iniciarSondeoDeResultado(
        onExito: () -> Unit,
        onError: (String) -> Unit,
        onSinConexion: () -> Unit
    ) {
        sondeoActivo = true
        var intentos = 0
        val runnable = object : Runnable {
            override fun run() {
                if (!sondeoActivo || !isAdded) return
                intentos++
                val js = """
                    (function(){
                        var login = document.getElementById('login-screen');
                        var err = document.getElementById('login-error');
                        var oculto = login && login.classList.contains('hidden');
                        return JSON.stringify({oculto: !!oculto, error: err ? err.textContent : ''});
                    })();
                """.trimIndent()
                ejecutarEnJs(webView, js, ValueCallback { resultado ->
                    if (!isAdded) return@ValueCallback
                    try {
                        val limpio = resultado?.trim('"')?.replace("\\\"", "\"") ?: "{}"
                        val json = JSONObject(limpio)
                        val oculto = json.optBoolean("oculto", false)
                        val err = json.optString("error", "")
                        when {
                            oculto -> { sondeoActivo = false; onExito() }
                            err.isNotBlank() -> { sondeoActivo = false; onError(err) }
                            intentos >= 37 -> { sondeoActivo = false; onError("Tardó demasiado. Intenta de nuevo.") }
                            else -> manejador.postDelayed(this, 400)
                        }
                    } catch (_: Exception) {
                        if (intentos >= 37) { sondeoActivo = false; onSinConexion() }
                        else manejador.postDelayed(this, 400)
                    }
                })
            }
        }
        manejador.postDelayed(runnable, 400)
    }

    private fun leerGestorActivoDeJs(cb: (String) -> Unit) {
        ejecutarEnJs(webView, 
            "(function(){ try { return localStorage.getItem('gestorActivo')||''; } catch(e){ return ''; } })();"
        ) { r -> cb(r?.trim('"').orEmpty()) }
    }

    override fun onDestroyView() {
        sondeoActivo = false
        super.onDestroyView()
    }
}

/**
 * Contrato mínimo que MainActivity implementa para que este Fragment le
 * avise cuándo mostrar la siguiente pantalla nativa (Hoy) sin que
 * LoginFragment conozca nada de esa pantalla directamente.
 */
interface NativeScreenHost {
    fun onLoginExitoso()

    /**
     * Despierta el WebView antes de ejecutar JS.
     *
     * Con una Activity nativa encima —Cartera, Hoy, o esta misma
     * pantalla—, Capacitor llama a webView.onPause() y eso SUSPENDE la
     * ejecución de JavaScript. evaluateJavascript no falla: se encola y
     * no corre nunca. Silencio total, que es lo peor que puede pasar.
     *
     * Llamar de más a onResume/resumeTimers no cuesta: si ya estaba
     * despierto, no hacen nada.
     */
    private fun ejecutarEnJs(wv: android.webkit.WebView?, js: String,
                             alVolver: android.webkit.ValueCallback<String>? = null) {
        if (wv == null) return
        try { wv.onResume(); wv.resumeTimers() } catch (e: Throwable) { Traza.anota("ejecutarEnJs.despertar", e) }
        try { wv.evaluateJavascript(js, alVolver) } catch (e: Throwable) { Traza.anota("ejecutarEnJs", e) }
    }

}
