package mx.controla.convau

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatDelegate
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject

/**
 * ═══════════════════════════════════════════════════════════════════
 * ArranqueNativo — la app sin WebView (paso 8 de MIGRACION.md, v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * UNA SOLA PREGUNTA PARA TODAS LAS PIEZAS: ¿hay JS del otro lado?
 *
 *   sinJs() == false  el WebView carga index.html como siempre. Cada
 *                     pieza nativa hace lo suyo y JS sigue de testigo
 *                     (espejos, repintados, avisos a JS).
 *   sinJs() == true   el WebView NO carga la app. Nadie escucha los
 *                     eventos de los plugins (Traza.emitir ni lo intenta:
 *                     lo anota como «sinJs/<evento>»), cada pieza resuelve
 *                     sola lo que antes le pasaba a JS, y las compuertas
 *                     que esperaban a un espejo de JS se abren: no hay
 *                     contra qué comparar.
 *
 * ═══ CÓMO SE APAGA ═══
 * MainActivity sigue siendo el BridgeActivity de Capacitor (los plugins
 * se registran y cargan igual: son clases de Kotlin). El workflow le
 * engancha alCrearMain() justo después de super.onCreate, cuando el
 * puente ya pidió index.html pero la página todavía no corrió una sola
 * línea (todo eso pasa en este mismo hilo, después de volver de
 * onCreate). Ahí se cambia la carga por una página en blanco y la app
 * sigue en Kotlin: la intro, la sesión (LoginNativo) y Hoy.
 *
 * ═══ EL RESPALDO AUTOMÁTICO ═══
 * Si un arranque sin WebView termina en un crash, el siguiente arranque
 * vuelve al WebView —la app de la v418, entera, que sigue debajo— y se
 * queda así hasta que se instale otro APK (se compara la fecha de
 * instalación, no un número de versión que el CI no sube). Permisos dice
 * por qué. Sin menú ni ajuste escondido: el interruptor de verdad es
 * SIN_WEBVIEW.
 *
 * ═══ LOS INTERRUPTORES DE CADA PIEZA ═══
 * Con el WebView apagado no hay «camino de JS» al que volver: apagar el
 * interruptor de una pieza (HoyDirecto.ABRIR_DIRECTO, …) exige apagar
 * también SIN_WEBVIEW. Las compuertas de espejo sí se abren solas.
 */
object ArranqueNativo {

    /**
     * INTERRUPTOR DE EMERGENCIA DEL PASO 8. true = la app arranca sin
     * cargar index.html. false = todo como en la v418 (el WebView carga,
     * las piezas nativas toman el control con JS de testigo).
     */
    const val SIN_WEBVIEW = true

    private const val PREFS = "convau_arranque"
    private const val K_ULTIMO_SIN_JS = "ultimoSinJs"
    private const val K_RESPALDO_INSTALACION = "respaldoInstalacion"
    private const val K_RESPALDO_MOTIVO = "respaldoMotivo"

    /** Cuánto se espera a la intro antes de seguir sin ella (como JS: 9 s). */
    private const val TOPE_INTRO_MS = 9000L

    @Volatile private var activo = false
    @Volatile private var motivoWebView = "todavía no arranca"
    @Volatile private var fase = "sin arrancar"
    @Volatile private var dentro = false
    @Volatile private var hoyAbierta = 0
    @Volatile private var ultimaAperturaMs = 0L
    @Volatile private var esperas = 0

    /** true = el WebView no cargó la app en este arranque. */
    fun sinJs(): Boolean = activo

    /** Solo para pruebas y para la pieza de arranque. */
    internal fun fijarSinJs(valor: Boolean) {
        activo = valor
    }

    /**
     * LA SESIÓN, la pone LoginNativo al cargar: `(act, alEntrar)` abre la
     * sesión persistida o la hoja de login, y llama `alEntrar` al tener
     * sesión. Sin ella no se apaga el WebView (no habría cómo entrar).
     */
    @Volatile var sesion: ((FragmentActivity, (Activity) -> Unit) -> Unit)? = null

    /** El formulario de cliente nuevo (lo pone su pieza). Para el atajo convau://nuevo. */
    @Volatile var abrirNuevoCliente: ((Activity) -> Unit)? = null

    /**
     * El atajo del ícono con que se abrió la app (convau://hoy, nuevo,
     * clientes), para aplicarlo al entrar. Lo mismo que irADestinoAtajo de
     * index.html: si nunca hay sesión, no pasa nada y queda en Hoy.
     */
    @Volatile private var atajoPendiente: String? = null

    private fun prefs(ctx: Context): SharedPreferences =
        ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** Cambia con cada APK instalado: el respaldo dura hasta el siguiente. */
    private fun instalacion(ctx: Context): Long = try {
        ctx.packageManager.getPackageInfo(ctx.packageName, 0).lastUpdateTime
    } catch (e: Throwable) {
        -1L
    }

    // ═══════════════════════════════════════════════════════════════
    // LA DECISIÓN (MainActivity.onCreate, después de super.onCreate)
    // ═══════════════════════════════════════════════════════════════

    /**
     * La llama MainActivity (lo engancha el workflow). Decide el modo de
     * ESTE arranque y, sin WebView, arranca la app nativa. Nunca lanza:
     * cualquier fallo antes de apagar el WebView deja la app de siempre.
     */
    fun alCrearMain(act: Activity) {
        mainNacio = true
        try {
            val ctx = act.applicationContext
            PrefsNativas.iniciar(ctx)
            val p = prefs(ctx)
            val inst = instalacion(ctx)
            val crash = CrashReporter.hayCrashPendiente(act)
            if (crash && p.getBoolean(K_ULTIMO_SIN_JS, false)) {
                p.edit()
                    .putLong(K_RESPALDO_INSTALACION, inst)
                    .putString(K_RESPALDO_MOTIVO, "el arranque sin WebView anterior terminó en un crash")
                    .apply()
            }
            val respaldo = inst != -1L && p.getLong(K_RESPALDO_INSTALACION, -2L) == inst
            val motivo = when {
                !SIN_WEBVIEW -> "interruptor apagado (ArranqueNativo.SIN_WEBVIEW)"
                respaldo -> "respaldo automático: " + (p.getString(K_RESPALDO_MOTIVO, "") ?: "")
                // El reporte del crash lo enseña MainActivity en cuanto vuelve
                // de aquí; con la app de siempre, que es la que lo sabe pintar.
                crash -> "hay un crash por reportar"
                act !is FragmentActivity -> "MainActivity no admite hojas nativas"
                sesion == null -> "falta la pieza de sesión nativa (LoginNativo)"
                // Lo que JS guardaba en localStorage (firma, gestor activo,
                // avisos, avance del Centro de envío) todavía no se copió a
                // Kotlin: lo copia www/prefs-nativas.js en ESTE arranque con
                // WebView. Sin esto el gestor perdería su firma y su sesión.
                !PrefsNativas.migrado(ctx) -> "primer arranque: se copian a Kotlin los datos del teléfono"
                !MemoriaIA.migrado(ctx) -> "primer arranque: se copia a Kotlin la memoria de los mensajes"
                // Con gestor pero sin sesión nativa guardada (entró por última
                // vez antes de la v355): sin WebView habría que escribir la
                // contraseña en la calle. Se sigue con WebView —la sesión del SDK
                // Web sigue viva— y la próxima vez que entre con su contraseña
                // queda la nativa y se apaga solo.
                sinSesionNativa(ctx) -> "sin sesión nativa guardada: se apaga el WebView la próxima vez que entres con tu contraseña"
                else -> null
            }
            activo = motivo == null
            motivoWebView = motivo ?: ""
            p.edit().putBoolean(K_ULTIMO_SIN_JS, activo).apply()
            Traza.anota("arranque.modo", if (activo) "sin WebView" else "con WebView: $motivo")
            if (!activo) return

            apagarWebView(act)
            atajoPendiente = atajoDe(act.intent)
            seguirMain(act.application)
            aplicarModoSol()
            ponerEspera(act, "Abriendo…")
            fase = "intro"
            mostrarIntroYSeguir(act as FragmentActivity)
        } catch (err: Throwable) {
            // Si algo falla ANTES de apagar el WebView, la app de siempre
            // sigue su curso. Si falla después, el siguiente arranque cae
            // al respaldo por el crash — pero aquí no hubo crash: se anota.
            Traza.anota("arranque.alCrearMain", err)
        }
    }

    /** Hay gestor activo y FirebaseAuth nativo no tiene su sesión. */
    private fun sinSesionNativa(ctx: Context): Boolean {
        val g = PrefsNativas.leer(ctx, "gestorActivo")?.trim().orEmpty()
        if (g.isEmpty()) return false
        return try { !FirebaseNativeBridge.tieneSesion(ctx, g) } catch (e: Throwable) {
            Traza.anota("arranque.sesionNativa", e); true
        }
    }

    /**
     * El puente ya pidió index.html; se cambia por una página en blanco
     * antes de que la página corra (todo en este mismo hilo). El WebView
     * se queda —Capacitor lo necesita vivo para sus plugins— pero vacío.
     */
    private fun apagarWebView(act: Activity) {
        try {
            val wv = (act as? com.getcapacitor.BridgeActivity)?.bridge?.webView
            if (wv == null) {
                Traza.anota("arranque.webView", "no se encontró el WebView del puente")
                return
            }
            // EL CANDADO DEL OTRO LADO: si index.html llegara a cargarse otra
            // vez en este WebView (un «atrás» a su historial, una recarga de
            // Capacitor), su primer <script> pregunta esto y se detiene antes
            // de que corra nada. addJavascriptInterface vale desde la
            // siguiente carga: la página en blanco de abajo ya lo trae.
            wv.addJavascriptInterface(CandadoSinWebView(), "ConvauArranque")
            wv.stopLoading()
            wv.loadUrl("about:blank")
            wv.setBackgroundColor(Color.parseColor("#0C0E0D"))
        } catch (err: Throwable) {
            Traza.anota("arranque.webView", err)
        }
    }

    /** Lo que ve index.html como window.ConvauArranque (síncrono). */
    private class CandadoSinWebView {
        @android.webkit.JavascriptInterface
        fun sinWebView(): Boolean = activo
    }

    /** El modo sol que JS le aplicaba al arrancar (localStorage 'modoSol'). */
    private fun aplicarModoSol() {
        try {
            val on = PrefsNativas.leer("modoSol") == "1"
            val modo = if (on) AppCompatDelegate.MODE_NIGHT_YES else AppCompatDelegate.MODE_NIGHT_NO
            // Solo si cambia: setDefaultNightMode recrea las pantallas vivas.
            if (AppCompatDelegate.getDefaultNightMode() != modo) AppCompatDelegate.setDefaultNightMode(modo)
        } catch (err: Throwable) {
            Traza.anota("arranque.modoSol", err)
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // INTRO → SESIÓN → HOY
    // ═══════════════════════════════════════════════════════════════

    private fun mostrarIntroYSeguir(act: FragmentActivity) {
        val hecho = java.util.concurrent.atomic.AtomicBoolean(false)
        val seguir: () -> Unit = {
            if (hecho.compareAndSet(false, true)) {
                Handler(Looper.getMainLooper()).post { iniciarSesion(act) }
            }
        }
        try {
            val fm = act.supportFragmentManager
            val hoja = IntroSheet.nuevaInstancia()
            hoja.onTerminar = { seguir() }
            if (fm.isStateSaved || !ShellNav.mostrarUnaSola(fm, "introSheet", hoja)) seguir()
        } catch (err: Throwable) {
            Traza.anota("arranque.intro", err)
            seguir()
        }
        // Mismo tope que JS: una animación que no avisa no detiene la app.
        Handler(Looper.getMainLooper()).postDelayed({ seguir() }, TOPE_INTRO_MS)
    }

    private fun iniciarSesion(act: FragmentActivity) {
        if (act.isFinishing || act.isDestroyed) return
        fase = "sesión"
        val s = sesion
        if (s == null) {
            // alCrearMain ya lo impide; si pasa, se dice.
            ponerEspera(act, "No se pudo abrir la sesión nativa. Cierra la app y vuelve a abrirla.")
            return
        }
        try {
            s(act) { a -> entrar(a) }
        } catch (err: Throwable) {
            Traza.anota("arranque.sesion", err)
            ponerEspera(act, "No se pudo abrir la sesión: " + (err.message ?: err.javaClass.simpleName))
        }
    }

    /**
     * Ya hay sesión (LoginNativo). Se abre Hoy en cuanto la cartera nativa
     * está leída —del caché en disco es casi al instante—; mientras, un
     * aviso en pantalla dice qué se espera.
     */
    fun entrar(desde: Activity) {
        dentro = true
        fase = "esperando la cartera"
        ShellNav.enPrincipal {
            val act = if (desde.isFinishing || desde.isDestroyed) (ShellNav.activityVisible() ?: desde) else desde
            if (abrirHoy(act)) return@enPrincipal
            ponerEspera(act, "Cargando tu cartera…")
            esperas++
            FirebaseNativeBridge.alCambiarNodo("clientes", "arranqueNativo") {
                ShellNav.enPrincipal {
                    if (!dentro || HoySheet.yaEstaAbierta()) return@enPrincipal
                    val a = ShellNav.activityVisible() ?: act
                    abrirHoy(a)
                }
            }
            // Sin señal y sin caché la cartera puede no llegar: se dice.
            Handler(Looper.getMainLooper()).postDelayed({
                if (dentro && !HoySheet.yaEstaAbierta() && FirebaseNativeBridge.clientesParaEspejo() == null) {
                    ponerEspera(act, "Sigo esperando la cartera. Revisa la señal: en cuanto llegue se abre Hoy.")
                }
            }, 12000L)
        }
    }

    private fun abrirHoy(act: Activity): Boolean {
        if (FirebaseNativeBridge.clientesParaEspejo() == null) return false
        return try {
            val ok = HoyDirecto.intentar(act)
            if (ok) {
                hoyAbierta++
                ultimaAperturaMs = android.os.SystemClock.elapsedRealtime()
                fase = "dentro"
                // El atajo, un momento después: sobre Hoy ya abierta.
                val atajo = atajoPendiente
                atajoPendiente = null
                if (atajo != null && atajo != "hoy") {
                    Handler(Looper.getMainLooper()).postDelayed({ aplicarAtajo(atajo) }, 600L)
                }
            }
            ok
        } catch (err: Throwable) {
            Traza.anota("arranque.hoy", err)
            false
        }
    }

    // ── Atajos del ícono ───────────────────────────────────────────

    private fun atajoDe(intent: Intent?): String? {
        val m = Regex("^convau://([a-z]+)", RegexOption.IGNORE_CASE).find(intent?.dataString ?: "") ?: return null
        val v = m.groupValues[1].lowercase()
        return if (v in listOf("hoy", "nuevo", "clientes", "dashboard")) v else null
    }

    /** La app ya estaba abierta y llegó un atajo (ShellPlugin.handleOnNewIntent). */
    fun alNuevoIntent(intent: Intent?) {
        if (!activo) return
        val atajo = atajoDe(intent) ?: return
        if (!dentro || hoyAbierta == 0) {
            atajoPendiente = atajo
            return
        }
        ShellNav.enPrincipal { aplicarAtajo(atajo) }
    }

    private fun aplicarAtajo(atajo: String) {
        try {
            val act = ShellNav.activityVisible() ?: return
            when (atajo) {
                "hoy" -> HoyDirecto.intentar(act)
                "clientes", "dashboard" -> CarteraDirecto.intentar(act)
                "nuevo" -> abrirNuevoCliente?.invoke(act)
                    ?: Traza.anota("arranque.atajo", "sin formulario nativo para el atajo nuevo")
            }
        } catch (err: Throwable) {
            Traza.anota("arranque.atajo", err)
        }
    }

    /**
     * Se cerró la sesión o se cambió de gestor (LoginNativo): las pantallas
     * ya se cerraron y la hoja de login va a aparecer sobre MainActivity.
     * Mientras tanto «atrás» sobre MainActivity no debe cerrar la app.
     */
    fun fueraDeSesion() {
        dentro = false
        fase = "sesión"
    }

    // ═══════════════════════════════════════════════════════════════
    // MAINACTIVITY DEBAJO DE TODO
    // ═══════════════════════════════════════════════════════════════

    @Volatile private var siguiendoMain = false

    /**
     * Con el WebView apagado, MainActivity es solo el fondo. Si vuelve a
     * quedar al frente con sesión y sin ninguna pantalla nuestra encima,
     * es que el gestor salió de Hoy con «atrás»: la app se cierra, como
     * cualquier app al salir de su primera pantalla.
     */
    private fun seguirMain(app: Application) {
        if (siguiendoMain) return
        siguiendoMain = true
        app.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
            override fun onActivityResumed(a: Activity) {
                if (!activo || !dentro || !ShellPlugin.esElContenedorDelWebView(a)) return
                Handler(Looper.getMainLooper()).postDelayed({
                    try {
                        if (!activo || !dentro || a.isFinishing || a.isDestroyed) return@postDelayed
                        // Solo después de haber entrado a Hoy, y no en el hueco
                        // en que Hoy todavía está naciendo encima.
                        if (hoyAbierta == 0) return@postDelayed
                        if (android.os.SystemClock.elapsedRealtime() - ultimaAperturaMs < 1500L) return@postDelayed
                        if (ShellNav.hayOtraPantallaViva(a)) return@postDelayed
                        Traza.anota("arranque.salir", "MainActivity al frente sin pantallas: se cierra la app")
                        a.finish()
                    } catch (err: Throwable) {
                        Traza.anota("arranque.salir", err)
                    }
                }, 350L)
            }
            override fun onActivityCreated(a: Activity, b: Bundle?) {}
            override fun onActivityStarted(a: Activity) {}
            override fun onActivityPaused(a: Activity) {}
            override fun onActivityStopped(a: Activity) {}
            override fun onActivitySaveInstanceState(a: Activity, o: Bundle) {}
            override fun onActivityDestroyed(a: Activity) {}
        })
    }

    // ── El aviso de espera sobre el fondo ──────────────────────────
    private const val ETIQUETA_ESPERA = "convauEsperaArranque"

    /** Un texto centrado sobre MainActivity. Idempotente: repinta el mismo. */
    private fun ponerEspera(act: Activity, texto: String) {
        try {
            act.runOnUiThread {
                try {
                    val raiz = act.findViewById<ViewGroup>(android.R.id.content) ?: return@runOnUiThread
                    val existente = raiz.findViewWithTag<TextView>(ETIQUETA_ESPERA)
                    if (existente != null) {
                        existente.text = texto
                        return@runOnUiThread
                    }
                    val caja = FrameLayout(act)
                    caja.setBackgroundColor(Color.parseColor("#0C0E0D"))
                    caja.isClickable = true
                    val tv = TextView(act)
                    tv.tag = ETIQUETA_ESPERA
                    tv.text = texto
                    tv.setTextColor(Color.parseColor("#F5F3EF"))
                    tv.textSize = 16f
                    tv.gravity = Gravity.CENTER
                    val pad = (24 * act.resources.displayMetrics.density).toInt()
                    tv.setPadding(pad, pad, pad, pad)
                    caja.addView(tv, FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER))
                    act.addContentView(caja, LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
                } catch (err: Throwable) {
                    Traza.anota("arranque.espera", err)
                }
            }
        } catch (err: Throwable) {
            Traza.anota("arranque.espera", err)
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // UNA PANTALLA QUE ANDROID RESTAURA SIN LA APP DETRÁS
    // ═══════════════════════════════════════════════════════════════

    /** MainActivity ya pasó por alCrearMain en ESTE proceso. */
    @Volatile private var mainNacio = false

    /**
     * Android mató el proceso con la app en segundo plano y, al volver,
     * restaura DIRECTO la pantalla de arriba (Hoy, Cartera…): MainActivity
     * no nace, así que no hay plugins cargados, ni sesión, ni cartera, y la
     * pantalla queda vacía esperando a un JS que no existe. Pasaba ya en la
     * v418; sin WebView no hay nada que la rescate.
     *
     * La llama cada pantalla de nivel superior justo después de
     * super.onCreate. true = se relanzó la app desde el principio (intro,
     * sesión guardada, Hoy) y esta pantalla ya se está cerrando: quien
     * llama sale de onCreate sin pintar nada.
     */
    fun relanzarSiRestauradaSinApp(act: Activity, estadoGuardado: Bundle?): Boolean {
        if (estadoGuardado == null || mainNacio) return false
        return try {
            Traza.anota("arranque.restaurada", act.javaClass.simpleName + " restaurada sin MainActivity: se relanza la app")
            val i = act.packageManager.getLaunchIntentForPackage(act.packageName) ?: return false
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
            act.startActivity(i)
            act.finish()
            true
        } catch (err: Throwable) {
            Traza.anota("arranque.restaurada", err)
            false
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // EL RESPALDO EN CALIENTE
    // ═══════════════════════════════════════════════════════════════

    /**
     * Algo que la app sin WebView no puede hacer: se vuelve a la de
     * siempre hasta el siguiente APK. Reinicia la tarea (MainActivity
     * vuelve a nacer y carga index.html). Solo para fallos sin salida.
     */
    fun volverAlWebView(act: Activity, motivo: String) {
        try {
            val ctx = act.applicationContext
            prefs(ctx).edit()
                .putLong(K_RESPALDO_INSTALACION, instalacion(ctx))
                .putString(K_RESPALDO_MOTIVO, motivo)
                .putBoolean(K_ULTIMO_SIN_JS, false)
                .apply()
            Traza.anota("arranque.respaldo", motivo)
            activo = false
            dentro = false
            val i = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: return
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
            act.startActivity(i)
        } catch (err: Throwable) {
            Traza.anota("arranque.respaldo", err)
        }
    }

    /** Para Ajustes → Permisos. */
    fun resumen(): JSObject {
        val o = JSObject()
        o.put("interruptor", SIN_WEBVIEW)
        o.put("sinWebView", activo)
        o.put("motivoWebView", motivoWebView)
        o.put("fase", fase)
        o.put("hoyAbierta", hoyAbierta)
        o.put("esperas", esperas)
        return o
    }

    /** Una línea para el diagnóstico nativo. */
    fun lineaDiagnostico(): String =
        if (activo) "Sin WebView · $fase" else "Con WebView · $motivoWebView"
}
