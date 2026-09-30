package mx.controla.convau

import android.app.Activity
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import java.util.concurrent.atomic.AtomicReference

/**
 * ═══════════════════════════════════════════════════════════════════
 * LoginNativo — el login lo hace Kotlin (v419, paso 4 de MIGRACION.md)
 * ═══════════════════════════════════════════════════════════════════
 *
 * HASTA LA v418 la hoja de login pintaba y JS entraba: escribía el correo
 * en el HTML, llamaba a window.doLogin(), JS preguntaba por REST a las
 * seis carteras, desempataba, fijaba el gestor y abría la sesión del SDK
 * Web; Kotlin abría además una sesión nativa «silenciosa».
 *
 * CON PURO = true lo hace todo Kotlin:
 *   · SIN GESTOR FIJO (primer arranque, tras «Cambiar de gestor»): el
 *     sondeo de _entrarSinSelector —mismas URLs, mismos topes, mismo
 *     desempate, mismos textos— con LoginReglas; fija el gestor en
 *     PrefsNativas como _fijarGestor, borra la memoria de la cartera
 *     anterior en MemoriaIA y abre la sesión nativa del que aceptó.
 *   · CON GESTOR FIJO (cerrar sesión, sesión vencida): como el doLogin de
 *     abajo del await, solo contra ese gestor y con sus textos de error.
 *   La sesión nativa ES la sesión.
 *
 *   Con JS (ArranqueNativo.sinJs() == false) la hoja avisa a JS con
 *   'sesionNativa' (quién entró y qué se escribió en PrefsNativas) y JS
 *   recoge las credenciales con tomarEntrega() para iniciar su SDK Web
 *   como antes, sin volver a sondear. La hoja espera a que JS confirme su
 *   sesión antes del revelado, como en la v418: con JS encendido es JS
 *   quien abre Hoy.
 *
 *   Sin JS: alArrancar() entra directo si FirebaseAuth nativo tiene la
 *   sesión del gestor activo, o enseña la hoja; al entrar llama al
 *   `alEntrar` de la pieza de arranque. cerrarSesion(), cambiarDeGestor(),
 *   recuperarContrasena() y cambiarMiContrasena() son nativos.
 *
 * CON PURO = false todo es la v418: la hoja escribe en el HTML y llama a
 * doLogin(). Sin JS no hay HTML, así que ahí la hoja usa este camino
 * aunque PURO esté apagado (usarNativo()).
 *
 * La lógica que decide vive en nucleo/LoginReglas.kt (JUnit y
 * herramientas/espejo-login.mjs). Aquí va la red, el SDK y la pantalla.
 */
object LoginNativo {

    /** ═══ INTERRUPTOR DE EMERGENCIA ═══ false = el login de la v418 (JS entra). */
    const val PURO = true

    /** ¿La hoja hace el login en Kotlin? Sin JS no hay otro camino. */
    fun usarNativo(): Boolean = PURO || ArranqueNativo.sinJs()

    /** ¿Hay JS del otro lado? */
    fun hayJs(): Boolean = !ArranqueNativo.sinJs()

    private val principal = Handler(Looper.getMainLooper())
    private val hilos = Executors.newCachedThreadPool { r -> Thread(r, "login-nativo").apply { isDaemon = true } }

    /** GESTORES tal como los lleva el APK: CONFIGS (orden y llave) + las tablas de LoginSheet. */
    fun gestores(): List<LoginReglas.Gestor> =
        FirebaseNativeBridge.gestoresConfigurados().map { (id, llave) ->
            LoginReglas.Gestor(id, llave, LoginSheet.nombreDe(id), LoginSheet.numeroDe(id))
        }

    /** `_gestorActivo()`: el gestor fijo, o null si no hay (o no es de GESTORES). */
    private fun gestorFijo(ctx: Context, gs: List<LoginReglas.Gestor>): LoginReglas.Gestor? {
        val id = PrefsNativas.leer(ctx, "gestorActivo")
        return gs.firstOrNull { it.id == id }
    }

    // ═══════════════════════════════════════════════════════════════
    // ENTRAR
    // ═══════════════════════════════════════════════════════════════

    sealed class Resultado {
        /** No se entró; `texto` es lo que se pinta. */
        class Falla(val texto: String) : Resultado()

        /** El gestor cerró la pregunta del empate: se vuelve a la hoja sin texto. */
        object Cancelado : Resultado()

        /**
         * Con JS, PrefsNativas todavía no copió localStorage (primer
         * arranque de la v419): la verdad sigue en localStorage y el login
         * lo hace JS, como en la v418.
         */
        class AJs(val motivo: String) : Resultado()

        /** Sesión nativa abierta y gestor fijo. */
        class Listo(
            val gestorId: String,
            val previo: String?,
            val escrituras: List<Pair<String, String?>>,
            internal val correo: String,
            internal val pass: String,
            /** v421: LoginReglas.Fijado.cambio (JS limpia su localStorage con esto, no con previo !== id). */
            val cambio: Boolean = false,
        ) : Resultado()
    }

    /** Solo en el principal: cada intento nuevo deja sin efecto al anterior. */
    private var intento = 0

    /**
     * Toca Entrar. `elegir` pregunta en qué cartera se entra cuando la
     * cuenta existe en varias (el desempate) y contesta el id o null.
     * `alTerminar` se llama una vez, en el principal.
     */
    fun entrar(
        ctx: Context,
        correoCampo: String,
        pass: String,
        elegir: (List<LoginReglas.Gestor>, (String?) -> Unit) -> Unit,
        alTerminar: (Resultado) -> Unit,
    ) {
        val app = ctx.applicationContext
        PrefsNativas.iniciar(app)
        val mio = ++intento
        var hecho = false
        var vigia: Runnable? = null

        fun fin(r: Resultado) {
            if (hecho || mio != intento) return
            hecho = true
            vigia?.let { principal.removeCallbacks(it) }
            vigia = null
            try { alTerminar(r) } catch (t: Throwable) { Traza.anota("LoginNativo.entrar.fin", t) }
        }

        // El vigilante de pasos de _entrarSinSelector: si un paso no
        // contesta a tiempo, el fallo sale NOMBRADO y el intento se da por
        // perdido (lo que conteste después ya no mueve nada).
        fun vigilar(texto: String?, ms: Long) {
            vigia?.let { principal.removeCallbacks(it) }
            vigia = null
            if (texto == null) return
            val r = Runnable {
                Traza.anota("LoginNativo.vigilante", texto)
                fin(Resultado.Falla(texto))
            }
            vigia = r
            principal.postDelayed(r, ms)
        }

        val correo = LoginReglas.correoDeCampo(correoCampo)
        if (hayJs() && !PrefsNativas.migrado(app)) {
            fin(Resultado.AJs("PrefsNativas aún no copió localStorage"))
            return
        }
        val gs = gestores()
        val fijo = try { gestorFijo(app, gs) } catch (t: Throwable) { Traza.anota("LoginNativo.gestorFijo", t); null }

        if (fijo != null) {
            // ── CON GESTOR FIJO: el doLogin de abajo del await ──
            vigilar(LoginReglas.TARDO_DEMASIADO, LoginReglas.TOPE_CON_GESTOR_MS)
            if (FirebaseNativeBridge.gestorActivo().let { it.isNotBlank() && it != fijo.id }) FirebaseNativeBridge.soltarEscuchas()
            FirebaseNativeBridge.iniciarSesion(app, fijo.id, correo, pass) { err ->
                if (err == null) {
                    fin(Resultado.Listo(fijo.id, fijo.id, emptyList(), correo, pass))
                } else {
                    Traza.anota("LoginNativo.conGestor", err.javaClass.simpleName + ": " + (err.message ?: ""))
                    fin(Resultado.Falla(LoginReglas.textoErrorEntrar(codigoDe(err))))
                }
            }
            return
        }

        // ── SIN GESTOR FIJO: el sondeo de _entrarSinSelector ──
        fun fijarYAbrir(id: String) {
            try {
                val f = LoginReglas.fijarGestor(id, gs) { k -> PrefsNativas.leer(app, k) }
                if (!f.ok) { fin(Resultado.Falla(LoginReglas.NO_CONFIGURADA)); return }
                aplicarFijado(app, id, f)
                vigilar(LoginReglas.sinRespuesta(LoginReglas.PASO_SESION, LoginReglas.VIGILA_SESION_MS), LoginReglas.VIGILA_SESION_MS)
                if (FirebaseNativeBridge.gestorActivo().let { it.isNotBlank() && it != id }) FirebaseNativeBridge.soltarEscuchas()
                FirebaseNativeBridge.iniciarSesion(app, id, correo, pass) { err ->
                    if (err == null) {
                        fin(Resultado.Listo(id, f.previo, f.escrituras, correo, pass, f.cambio))
                    } else {
                        // Aceptaron el sondeo y falla el SDK: no es la
                        // contraseña. Se dice lo que se sabe (el texto de JS).
                        Traza.anota("LoginNativo.sesion", err.javaClass.simpleName + ": " + (err.message ?: ""))
                        fin(Resultado.Falla(LoginReglas.SESION_NO_ABRIO))
                    }
                }
            } catch (t: Throwable) {
                Traza.anota("LoginNativo.fijar", t)
                fin(Resultado.Falla(LoginReglas.NO_SE_PUDO_VERIFICAR))
            }
        }

        vigilar(LoginReglas.sinRespuesta(LoginReglas.PASO_SONDEO, LoginReglas.VIGILA_SONDEO_MS), LoginReglas.VIGILA_SONDEO_MS)
        val ultimo = PrefsNativas.leer(app, "ultimoGestor")
        val cuerpo = LoginReglas.cuerpoSondeo(correo, pass)
        hilos.execute {
            val ronda = try {
                // CAMINO NORMAL: una sola petición al que entró la última vez;
                // el abanico solo si esa no acepta.
                var res = LoginReglas.SIN_PREGUNTAR
                val primera = LoginReglas.primeraRonda(ultimo, gs)
                if (primera != null) res = sondear(LoginReglas.candidatos(primera, gs), cuerpo)
                if (res.aceptaron.isEmpty()) res = sondear(LoginReglas.candidatos(LoginReglas.todos(gs), gs), cuerpo)
                res
            } catch (t: Throwable) {
                Traza.anota("LoginNativo.sondeo", t)
                null
            }
            principal.post {
                if (hecho || mio != intento) return@post
                if (ronda == null) { fin(Resultado.Falla(LoginReglas.NO_SE_PUDO_VERIFICAR)); return@post }
                when (val d = LoginReglas.decidir(ronda)) {
                    is LoginReglas.Decision.Falla -> fin(Resultado.Falla(d.texto))
                    is LoginReglas.Decision.Entra -> fijarYAbrir(d.id)
                    is LoginReglas.Decision.Empate -> {
                        // Elegir cartera no tiene prisa: el vigilante se suelta.
                        vigilar(null, 0L)
                        val opciones = LoginReglas.opcionesEmpate(d.ids, gs)
                        try {
                            elegir(opciones) { id ->
                                principal.post {
                                    if (hecho || mio != intento) return@post
                                    if (id == null) fin(Resultado.Cancelado) else fijarYAbrir(id)
                                }
                            }
                        } catch (t: Throwable) {
                            Traza.anota("LoginNativo.empate", t)
                            fin(Resultado.Falla(LoginReglas.NO_SE_PUDO_VERIFICAR))
                        }
                    }
                }
            }
        }
    }

    /** Lo que calculó LoginReglas.fijarGestor, a PrefsNativas y a MemoriaIA. */
    private fun aplicarFijado(app: Context, id: String, f: LoginReglas.Fijado) {
        if (f.cambio) {
            // v421: lo de la cartera anterior que vive en PrefsNativas (el
            // avance de envío, smsProgreso_) se borra ANTES de escribir, como
            // en _fijarGestor el borrado va antes de restaurar la bolsa.
            for (p in LoginReglas.PREFIJOS_CARTERA) if (PrefsNativas.esNativa(p)) {
                try { PrefsNativas.borrarPrefijo(app, p) } catch (t: Throwable) { Traza.anota("LoginNativo.borrarPrefijo", t) }
            }
            // …y el que el Centro de envío tiene en memoria (en JS lo soltaba la recarga).
            try { CentroEnvioNativo.olvidarCartera() } catch (t: Throwable) { Traza.anota("LoginNativo.centroEnvio", t) }
        }
        for ((k, v) in f.escrituras) if (PrefsNativas.esNativa(k)) PrefsNativas.escribir(app, k, v)
        if (f.cambio) {
            try { MemoriaIA.borrarPrefijos(app, LoginReglas.PREFIJOS_MEMORIA, id) } catch (t: Throwable) { Traza.anota("LoginNativo.memoria", t) }
        }
    }

    /** El error del SDK de Android con el nombre que le da el SDK Web (auth/…). */
    fun codigoDe(t: Throwable?): String? = when (t) {
        null -> null
        is com.google.firebase.FirebaseTooManyRequestsException -> "auth/too-many-requests"
        is com.google.firebase.FirebaseNetworkException -> "auth/network-request-failed"
        is com.google.firebase.auth.FirebaseAuthException -> LoginReglas.codigoWeb(t.errorCode, t.message)
        else -> null
    }

    // ── La red: las peticiones del sondeo y de la recuperación ──────────

    private class Respuesta(val hubloRed: Boolean, val codigo: Int, val cuerpo: String?) {
        val ok: Boolean get() = codigo in 200..299
    }

    /** _sondearGestores: todas a la vez, cada una con su tope de 8 s. */
    private fun sondear(lista: List<LoginReglas.Gestor>, cuerpo: String): LoginReglas.Ronda {
        val resp = pedirTodas(lista.map { LoginReglas.urlSondeo(it.apiKey) }, cuerpo)
        return LoginReglas.ronda(lista.mapIndexed { i, g -> LoginReglas.Parte(g.id, resp[i].ok, resp[i].hubloRed) })
    }

    /**
     * POST a cada URL en paralelo. Una que no contesta en TOPE_PETICION_MS
     * se corta y cuenta como «no hubo red», igual que el AbortController
     * de JS: una sola colgada no puede colgar a las demás.
     */
    private fun pedirTodas(urls: List<String>, cuerpo: String): List<Respuesta> {
        val conexiones = urls.map { AtomicReference<HttpURLConnection?>(null) }
        val futuros = urls.mapIndexed { i, u -> hilos.submit(Callable { pedir(u, cuerpo, conexiones[i]) }) }
        val limite = System.nanoTime() + LoginReglas.TOPE_PETICION_MS * 1_000_000L
        return futuros.mapIndexed { i, f ->
            try {
                f.get(maxOf(0L, (limite - System.nanoTime()) / 1_000_000L), TimeUnit.MILLISECONDS)
            } catch (e: TimeoutException) {
                f.cancel(true)
                try { conexiones[i].get()?.disconnect() } catch (_: Throwable) { /* ya se cortó */ }
                Traza.anota("LoginNativo.pedir", "sin respuesta en " + LoginReglas.TOPE_PETICION_MS / 1000 + " s")
                Respuesta(false, 0, null)
            } catch (e: Throwable) {
                Traza.anota("LoginNativo.pedir", e)
                Respuesta(false, 0, null)
            }
        }
    }

    private fun pedir(url: String, cuerpo: String, ref: AtomicReference<HttpURLConnection?>): Respuesta {
        var c: HttpURLConnection? = null
        return try {
            c = URL(url).openConnection() as HttpURLConnection
            ref.set(c)
            c.requestMethod = "POST"
            c.connectTimeout = LoginReglas.TOPE_PETICION_MS.toInt()
            c.readTimeout = LoginReglas.TOPE_PETICION_MS.toInt()
            c.doOutput = true
            c.useCaches = false
            c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(cuerpo.toByteArray(Charsets.UTF_8)) }
            val codigo = c.responseCode
            val texto = try {
                (if (codigo in 200..299) c.inputStream else c.errorStream)?.use { it.readBytes().toString(Charsets.UTF_8) }
            } catch (_: Throwable) {
                null
            }
            Respuesta(true, codigo, texto)
        } catch (e: Throwable) {
            // Sin la URL ni el cuerpo: llevan la llave y la contraseña.
            Traza.anota("LoginNativo.pedir", e.javaClass.simpleName + ": " + (e.message ?: ""))
            Respuesta(false, 0, null)
        } finally {
            try { c?.disconnect() } catch (_: Throwable) { /* nada que soltar */ }
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // LO QUE JS RECIBE (solo con JS)
    // ═══════════════════════════════════════════════════════════════

    private class Entrega(val gestorId: String, val correo: String, val pass: String, val ms: Long)

    /** Las credenciales que JS recoge con tomarEntrega(). Solo en memoria. */
    @Volatile private var entrega: Entrega? = null
    private const val VIDA_ENTREGA_MS = 120_000L

    /**
     * Avisa a JS con 'sesionNativa' quién entró y qué se escribió en
     * PrefsNativas (para que su localStorage quede igual antes de seguir).
     * Las credenciales NO viajan en el evento: JS las pide con
     * tomarEntrega(). Devuelve el estado de Traza.emitir.
     */
    fun entregarAJs(r: Resultado.Listo, motivo: String): String {
        entrega = Entrega(r.gestorId, r.correo, r.pass, SystemClock.elapsedRealtime())
        val d = JSObject()
        d.put("gestorId", r.gestorId)
        d.put("previo", r.previo ?: JSONObject.NULL)
        d.put("cambio", r.cambio)   // v421: _limpiarCarteraAnterior limpia con esto
        d.put("motivo", motivo)
        val prefs = JSONArray()
        for ((k, v) in r.escrituras) prefs.put(JSONArray().put(k).put(v ?: JSONObject.NULL))
        d.put("prefs", prefs)
        val estado = LoginSheetPlugin.emitirSesionNativa(d)
        if (estado != Traza.ENVIADO) entrega = null
        return estado
    }

    /** Las credenciales de la última entrega, si son de ese gestor. Se sueltan al leerlas. */
    fun tomarEntrega(gestorId: String): Triple<String, String, String>? {
        val e = entrega ?: return null
        entrega = null
        if (e.gestorId != gestorId) {
            Traza.anota("LoginNativo.tomarEntrega", "pedida para $gestorId y era de ${e.gestorId}")
            return null
        }
        if (SystemClock.elapsedRealtime() - e.ms > VIDA_ENTREGA_MS) {
            Traza.anota("LoginNativo.tomarEntrega", "caducada")
            return null
        }
        return Triple(e.gestorId, e.correo, e.pass)
    }

    // ═══════════════════════════════════════════════════════════════
    // LA HOJA — mostrarla (idempotente) y lo que pasa al salir de ella
    // ═══════════════════════════════════════════════════════════════

    /** El `alEntrar` de la pieza de arranque (sin JS). */
    @Volatile private var alEntrarGuardado: ((Activity) -> Unit)? = null

    /**
     * Enseña la hoja de login. IDEMPOTENTE: si ya hay una visible no hace
     * nada (Firebase avisa «sin sesión» más de una vez y cada aviso llega
     * aquí). true si quedó visible.
     */
    fun mostrarLogin(act: FragmentActivity): Boolean {
        val r = mostrar(act, if (hayJs()) LoginSheetPlugin.webView() else null, false)
        if (r != null) Traza.anota("LoginNativo.mostrarLogin", r)
        return r == null
    }

    /**
     * La puerta de LoginSheetPlugin.mostrarLogin con PURO: los mismos
     * rechazos que la v418. null = abierta (o ya lo estaba).
     */
    fun mostrarDesdeJs(act: FragmentActivity, wv: android.webkit.WebView?): String? = mostrar(act, wv, true)

    private fun mostrar(act: FragmentActivity, wv: android.webkit.WebView?, desdeJs: Boolean): String? {
        if (LoginSheet.yaEstaAbierta()) return null
        val existente = act.supportFragmentManager.findFragmentByTag("loginSheet") as? LoginSheet
        if (existente != null && existente.isAdded && existente.dialog?.isShowing == true && !existente.restaurada) return null
        if (desdeJs && wv == null) return "No se pudo abrir el login nativo: WebView no disponible todavía."
        if (act.supportFragmentManager.isStateSaved) {
            return "No se pudo abrir el login: la app estaba guardando su estado en ese instante. Intenta de nuevo."
        }
        val hoja = LoginSheet.nuevaInstancia(wv, "")
        hoja.onExito = { alEntrarLaHoja(hoja.activity ?: act) }
        hoja.onCancelar = { alCancelarLaHoja(act) }
        return try {
            if (!ShellNav.mostrarUnaSola(act.supportFragmentManager, "loginSheet", hoja)) {
                "El login nativo no se pudo mostrar en este momento."
            } else null
        } catch (e: Throwable) {
            "Error al mostrar login nativo: ${e.message}"
        }
    }

    /** Terminó el revelado: con JS se avisa (JS abre Hoy); sin JS, la pieza de arranque. */
    private fun alEntrarLaHoja(act: Activity) {
        if (hayJs()) {
            val estado = LoginSheetPlugin.emitirLoginExitoso()
            if (estado != Traza.ENVIADO) {
                Traza.avisa("loginExitoso", "La sesión no se pudo entregar a la app. " + Traza.explicar(estado))
            }
            return
        }
        vigilarSesion(act.applicationContext)
        val fn = alEntrarGuardado
        if (fn == null) {
            Traza.avisa("LoginNativo.alEntrar", "Entraste, pero la app no tiene qué abrir después del login.")
            return
        }
        try { fn(ShellNav.activityVisible() ?: act) } catch (t: Throwable) { Traza.anota("LoginNativo.alEntrar", t) }
    }

    /**
     * La hoja se cerró sin sesión. Con JS se avisa como siempre. Sin JS no
     * hay nada debajo con qué entrar: se vuelve a enseñar (lo mismo que
     * hace JS con el módulo en pausa, `__reabrirHojaLogin`).
     */
    private fun alCancelarLaHoja(act: FragmentActivity) {
        if (hayJs()) {
            LoginSheetPlugin.emitirLoginCancelado()
            return
        }
        principal.post {
            if (FirebaseNativeBridge.haySesionNativa()) return@post
            val base = (LoginSheetPlugin.actividadPuente() as? FragmentActivity) ?: act
            if (!base.isFinishing && !base.isDestroyed) mostrarLogin(base)
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // SIN JS — la API para la pieza de arranque
    // ═══════════════════════════════════════════════════════════════

    /**
     * Al arrancar sin JS: si FirebaseAuth nativo tiene la sesión del gestor
     * activo se entra sin pedir contraseña (activarGestor y `alEntrar`); si
     * no, la hoja de login, y al entrar, `alEntrar`.
     */
    fun alArrancar(act: FragmentActivity, alEntrar: (Activity) -> Unit) {
        ShellNav.enPrincipal {
            val app = act.applicationContext
            PrefsNativas.iniciar(app)
            alEntrarGuardado = alEntrar
            val g = try { gestorFijo(app, gestores()) } catch (t: Throwable) { Traza.anota("LoginNativo.alArrancar", t); null }
            if (g != null && FirebaseNativeBridge.tieneSesion(app, g.id)) {
                FirebaseNativeBridge.activarGestor(app, g.id)
                // La semilla de la firma corre en cada arranque con gestor, como en JS.
                LoginReglas.semillaFirma(PrefsNativas.leer(app, "nombreGestor"), g.nombre)?.let {
                    PrefsNativas.escribir(app, "nombreGestor", it)
                }
                vigilarSesion(app)
                try { alEntrar(act) } catch (t: Throwable) { Traza.anota("LoginNativo.alArrancar.alEntrar", t) }
            } else {
                mostrarLogin(act)
            }
        }
    }

    /** Sin JS: si la sesión nativa se cae, al login (idempotente). */
    private fun vigilarSesion(app: Context) {
        if (hayJs()) return
        val id = FirebaseNativeBridge.gestorActivo().ifBlank { PrefsNativas.leer(app, "gestorActivo") ?: "" }
        if (id.isBlank()) return
        FirebaseNativeBridge.vigilarSesion(app, id) {
            principal.post {
                if (hayJs()) return@post
                ArranqueNativo.fueraDeSesion()
                val base = (ShellNav.activityVisible() as? FragmentActivity)
                    ?: (LoginSheetPlugin.actividadPuente() as? FragmentActivity)
                if (base != null && !base.isFinishing && !base.isDestroyed) mostrarLogin(base)
            }
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // CERRAR SESIÓN Y CAMBIAR DE GESTOR
    // ═══════════════════════════════════════════════════════════════

    /** «¿Cerrar sesión?» (el texto de doLogout) y, si sí, al login sin recargar nada. */
    fun cerrarSesion(act: Activity) {
        ShellNav.enPrincipal {
            confirmar(act, "", LoginReglas.SALIR_MENSAJE) { si -> if (si) cerrarSesionConfirmada(act) }
        }
    }

    private fun cerrarSesionConfirmada(act: Activity) {
        FirebaseNativeBridge.cerrarSesion()
        cerrarPantallasNativas()
        if (hayJs()) {
            // JS cierra su SDK Web; su onAuthStateChanged enseña el login.
            val estado = LoginSheetPlugin.emitirSesionCerrada()
            if (estado != Traza.ENVIADO) Traza.avisa("sesionCerrada", "No se pudo cerrar la sesión de la app. " + Traza.explicar(estado))
            return
        }
        // v419: fuera de sesión, «atrás» sobre MainActivity ya no cierra la app.
        ArranqueNativo.fueraDeSesion()
        val base = (LoginSheetPlugin.actividadPuente() as? FragmentActivity) ?: (act as? FragmentActivity)
        if (base != null) mostrarLogin(base)
    }

    /** doLogout de JS (con PURO): la sesión nativa se cierra también. JS ya preguntó. */
    fun alCerrarSesionDesdeJs() {
        if (!PURO) return
        FirebaseNativeBridge.cerrarSesion()
    }

    /**
     * «¿Cambiar de gestor?» con el texto de cambiarDeGestor. `yaConfirmado`
     * para quien ya preguntó (la fila de Ajustes lleva su propio diálogo).
     * Se olvida el gestor, se cierra la sesión nativa soltando sus
     * escuchas y las pantallas nativas vivas; con JS, JS recarga (su SDK
     * Web es de la cartera anterior); sin JS, al login sin recargar nada.
     */
    fun cambiarDeGestor(act: Activity, yaConfirmado: Boolean = false) {
        ShellNav.enPrincipal {
            if (yaConfirmado) cambiarConfirmado(act)
            else confirmar(act, LoginReglas.CAMBIAR_TITULO, LoginReglas.CAMBIAR_MENSAJE) { si -> if (si) cambiarConfirmado(act) }
        }
    }

    private fun cambiarConfirmado(act: Activity) {
        val app = act.applicationContext
        PrefsNativas.iniciar(app)
        PrefsNativas.escribir(app, "gestorActivo", null)
        FirebaseNativeBridge.cerrarSesion()
        cerrarPantallasNativas()
        LoginSheet.repintarSiEstaAbierta()
        if (hayJs()) {
            val d = JSObject()
            d.put("prefs", JSONArray().put(JSONArray().put("gestorActivo").put(JSONObject.NULL)))
            val estado = LoginSheetPlugin.emitirGestorCambiado(d)
            if (estado != Traza.ENVIADO) Traza.avisa("gestorCambiado", "No se pudo cambiar de gestor. " + Traza.explicar(estado))
            return
        }
        ArranqueNativo.fueraDeSesion()
        val base = (LoginSheetPlugin.actividadPuente() as? FragmentActivity) ?: (act as? FragmentActivity)
        if (base != null) mostrarLogin(base)
    }

    /**
     * El rótulo de la hoja («Cartera de …») es el botón de cambiar de
     * gestor. Sin gestor fijo no hay nada que cambiar: el texto que JS
     * tiene para ese caso.
     */
    fun alTocarRotulo(act: Activity, avisar: (String) -> Unit) {
        val app = act.applicationContext
        PrefsNativas.iniciar(app)
        if (gestorFijo(app, gestores()) == null) { avisar(LoginReglas.SIN_GESTOR_QUE_CAMBIAR); return }
        cambiarDeGestor(act)
    }

    /** Las pantallas nativas vivas: las de _cerrarTodoLoNativo y las demás con datos del gestor. */
    fun cerrarPantallasNativas() {
        try { MensajeSheet.cerrarSiEstaAbierta() } catch (t: Throwable) { Traza.anota("LoginNativo.cerrar.mensaje", t) }
        try { CarteraSheet.cerrarSiEstaAbierta() } catch (t: Throwable) { Traza.anota("LoginNativo.cerrar.cartera", t) }
        try { HoySheet.cerrarSiEstaAbierta() } catch (t: Throwable) { Traza.anota("LoginNativo.cerrar.hoy", t) }
        try { AjustesSheet.cerrarSiEstaAbierta() } catch (t: Throwable) { Traza.anota("LoginNativo.cerrar.ajustes", t) }
        try { ShellNav.descartarHoja("clienteSheet", null) } catch (t: Throwable) { Traza.anota("LoginNativo.cerrar.ficha", t) }
        try { AjustesPanelSheet.cerrarSiEstaAbierta() } catch (t: Throwable) { Traza.anota("LoginNativo.cerrar.panel", t) }
        try { PanelPendientesSheet.cerrarSiEstaAbierta() } catch (t: Throwable) { Traza.anota("LoginNativo.cerrar.pendientes", t) }
        try { PendientesClienteSheet.cerrarSiEstaAbierta() } catch (t: Throwable) { Traza.anota("LoginNativo.cerrar.pendientesCliente", t) }
    }

    /** La pregunta de sí o no, como ShellPlugin.confirmar (que es donde pregunta JS). */
    private fun confirmar(act: Activity, titulo: String, mensaje: String, alContestar: (Boolean) -> Unit) {
        val donde = ShellNav.activityVisible() ?: act
        var contestado = false
        fun contestar(si: Boolean) {
            if (contestado) return
            contestado = true
            try { alContestar(si) } catch (t: Throwable) { Traza.anota("LoginNativo.confirmar", t) }
        }
        try {
            val b = android.app.AlertDialog.Builder(donde)
            if (titulo.isNotBlank()) b.setTitle(titulo)
            b.setMessage(mensaje)
                .setPositiveButton(LoginReglas.BOTON_SI) { _, _ -> contestar(true) }
                .setNegativeButton(LoginReglas.BOTON_NO) { _, _ -> contestar(false) }
                .setOnCancelListener { contestar(false) }
                .show()
        } catch (e: Throwable) {
            Traza.anota("LoginNativo.confirmar", e)
            // El texto de _confirmar cuando no pudo preguntar: la respuesta segura es no.
            Traza.avisa("LoginNativo.confirmar", "No se pudo mostrar la pregunta. No se hizo nada; inténtalo otra vez.")
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // RECUPERAR Y CAMBIAR LA CONTRASEÑA
    // ═══════════════════════════════════════════════════════════════

    /**
     * «Olvidé mi clave»: el correo de restablecimiento. Con gestor fijo a su
     * cartera (como JS); sin él, a la última que entró o, si no hay, a
     * todas a la vez (JS no podía: con el módulo en pausa su botón solo
     * decía que aún no estaba listo). `alTerminar` en el principal.
     */
    fun recuperarContrasena(ctx: Context, correoCampo: String, alTerminar: (LoginReglas.Aviso) -> Unit) {
        val email = LoginReglas.correoDeCampo(correoCampo)
        if (email.isEmpty()) {
            alTerminar(LoginReglas.Aviso(LoginReglas.RECUPERAR_SIN_CORREO, false))
            return
        }
        val app = ctx.applicationContext
        PrefsNativas.iniciar(app)
        val gs = gestores()
        val fijo = gestorFijo(app, gs)
        val ids = if (fijo != null) listOf(fijo.id)
            else (LoginReglas.primeraRonda(PrefsNativas.leer(app, "ultimoGestor"), gs) ?: LoginReglas.todos(gs))
        val lista = LoginReglas.candidatos(ids, gs)
        hilos.execute {
            val aviso = try {
                val resp = pedirTodas(lista.map { LoginReglas.urlRecuperar(it.apiKey) }, LoginReglas.cuerpoRecuperar(email))
                LoginReglas.resultadoRecuperar(email, resp.map { r ->
                    if (r.ok) null else LoginReglas.codigoRecuperar(r.hubloRed, mensajeDelServidor(r.cuerpo))
                })
            } catch (t: Throwable) {
                Traza.anota("LoginNativo.recuperar", t)
                LoginReglas.Aviso(LoginReglas.textoErrorRecuperar(null), false)
            }
            principal.post { try { alTerminar(aviso) } catch (t: Throwable) { Traza.anota("LoginNativo.recuperar.fin", t) } }
        }
    }

    /** `error.message` de una respuesta de identitytoolkit. */
    private fun mensajeDelServidor(cuerpo: String?): String? = try {
        if (cuerpo.isNullOrBlank()) null else JSONObject(cuerpo).optJSONObject("error")?.optString("message")
    } catch (_: Throwable) {
        null
    }

    /**
     * Lo que pinta el panel Cuenta de Ajustes: `tono` es el de _ajDecir
     * ('aviso', '', 'ok', 'error'), `vibrar` 'exito' | 'error' | null y
     * `limpiar` = vaciar los tres campos.
     */
    class AvisoCuenta(val texto: String, val tono: String, val vibrar: String?, val limpiar: Boolean)

    /**
     * «Cambiar mi contraseña» (el panel Cuenta de Ajustes): reautentica con
     * la actual y pone la nueva, con los textos de _ajPasswordCambiar.
     * `alAvisar` puede llamarse dos veces («Cambiando…» y el final), en el
     * principal. Con JS, el SDK Web vuelve a entrar con la nueva: cambiar la
     * contraseña revoca las demás sesiones de la cuenta.
     */
    fun cambiarMiContrasena(actual: String, nueva: String, repetir: String, alAvisar: (AvisoCuenta) -> Unit) {
        ShellNav.enPrincipal {
            val falla = LoginReglas.validarCambio(FirebaseNativeBridge.haySesionNativa(), actual, nueva, repetir)
            if (falla != null) {
                alAvisar(AvisoCuenta(falla, "aviso", null, false))
                return@enPrincipal
            }
            alAvisar(AvisoCuenta(LoginReglas.CAMBIANDO, "", null, false))
            val gestor = FirebaseNativeBridge.gestorActivo()
            FirebaseNativeBridge.cambiarContrasena(actual, nueva) { err ->
                if (err == null) {
                    alAvisar(AvisoCuenta(LoginReglas.CAMBIADA, "ok", "exito", true))
                    if (hayJs() && gestor.isNotBlank()) {
                        val estado = entregarAJs(Resultado.Listo(gestor, gestor, emptyList(), FirebaseNativeBridge.correoDeLaSesion(), nueva), "contrasena")
                        if (estado != Traza.ENVIADO) Traza.anota("LoginNativo.contrasena", "el SDK Web no se enteró: " + estado)
                    }
                } else {
                    Traza.anota("LoginNativo.contrasena", err.javaClass.simpleName + ": " + (err.message ?: ""))
                    alAvisar(AvisoCuenta(LoginReglas.textoErrorCambio(codigoDe(err)), "error", "error", false))
                }
            }
        }
    }

    /**
     * JS cambió la contraseña con su SDK Web (con PURO): la sesión nativa
     * quedaría revocada en cuanto venza su token. Se vuelve a abrir con la
     * nueva.
     */
    fun alCambiarContrasenaDesdeJs(ctx: Context, correo: String, nueva: String) {
        if (!PURO || correo.isBlank() || nueva.isEmpty()) return
        val app = ctx.applicationContext
        PrefsNativas.iniciar(app)
        val id = FirebaseNativeBridge.gestorActivo().ifBlank { PrefsNativas.leer(app, "gestorActivo") ?: "" }
        if (id.isBlank()) return
        FirebaseNativeBridge.iniciarSesion(app, id, correo, nueva) { err ->
            if (err != null) Traza.anota("LoginNativo.contrasenaDesdeJs", err.javaClass.simpleName + ": " + (err.message ?: ""))
        }
    }

    /** El «Sesión iniciada como» del panel Cuenta ("—" como JS si no hay). */
    fun correoDeLaSesion(): String = FirebaseNativeBridge.correoDeLaSesion().ifBlank { "—" }
}
