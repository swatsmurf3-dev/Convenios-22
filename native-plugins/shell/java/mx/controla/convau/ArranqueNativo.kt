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

    /**
     * v425 · INTERRUPTOR DE EMERGENCIA DE «VOLVER SIN QUE SE CIERRE».
     *
     * EL FALLO (campo, v424): minimizar con Inicio y volver por el ícono
     * cerraba la app, y cada apertura siguiente se volvía a cerrar sola
     * hasta matarla desde Recientes.
     *
     * POR QUÉ: MainActivity es singleTask (plantilla de Capacitor; el
     * workflow no lo cambia). Con la tarea viva, el ícono —o un aviso, o un
     * enlace convau://— hace que Android cierre TODO lo que hay encima de
     * MainActivity y le entregue onNewIntent. seguirMain la encontraba sola
     * y con sesión, lo tomaba por «atrás desde Hoy» y hacía finish(). Y la
     * MainActivity que nacía después en el mismo proceso heredaba
     * dentro/hoyAbierta de la anterior: se cerraba a los 350 ms, en plena
     * intro.
     *
     * true  = MainActivity al frente por un intent → se vuelve a abrir Hoy
     *         (esperando, si hace falta, el onDestroy de la Hoy que Android
     *         está cerrando); cada MainActivity nueva arranca con ese estado
     *         en cero; cerrar sesión olvida el Hoy del gestor anterior.
     * false = exactamente la v424.
     */
    const val REABRIR_AL_VOLVER = true

    /**
     * v536 · INTERRUPTOR DE EMERGENCIA DE «VOLVER DONDE IBA».
     *
     * EL FALLO (campo): con la ficha de un cliente abierta, el gestor se va a
     * WhatsApp, a una llamada o a la cámara; Android mata la app en segundo
     * plano y, al volver, relanzarSiRestauradaSinApp la arrancaba desde el
     * principio: 5,85 s de intro, Hoy, y la ficha había que buscarla otra vez.
     *
     * true  = la app que se relanza por eso NO enseña la intro (él no la abrió:
     *         venía de vuelta) y, si la pantalla que Android restauró tenía
     *         abierta la ficha de un cliente (ClienteSheet la anota al
     *         autocerrarse, anotarFichaRestaurada), se vuelve a abrir sobre Hoy
     *         en cuanto Hoy abre. La sesión y la cartera, como siempre.
     * false = exactamente la v535: intro, sesión, Hoy.
     */
    const val VOLVER_DONDE_IBA = true

    /** v536: lo que la pantalla restaurada le deja a la app que se relanza. */
    private const val EXTRA_VOLVER = "convauVolverDondeIba"
    private const val EXTRA_FICHA = "convauFichaDondeIba"

    /** v425: cuánto se espera a que Hoy vuelva antes de decir en pantalla qué falta. */
    private const val TOPE_VOLVER_MS = 3000L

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

    /** v425: llegó un onNewIntent a MainActivity y su onResume todavía no lo lee. */
    @Volatile private var llegoIntent = false
    /**
     * v425: MainActivity volvió al frente por un intent y Hoy tiene que
     * volver. Lo suelta SOLO una HoySheet que se reanuda (Hoy a la vista,
     * la abra quien la abra), cerrar sesión o una MainActivity nueva.
     */
    @Volatile private var reabrirPendiente = false
    /** v425: número de la vuelta, para que un tope viejo no hable por una nueva. */
    @Volatile private var vueltas = 0
    /** v425: MainActivity se destruyó para recrearse por configuración (no es una nueva). */
    @Volatile private var mainRelanzada = false
    /**
     * v427: entrar() está esperando la cartera para abrir Hoy. El oyente
     * «arranqueNativo» de clientes solo vale mientras tanto: FirebaseNativeBridge
     * no lo suelta nunca, y sin esto cada cambio de clientes (enviar un
     * mensaje, un cobro, otro teléfono) abría Hoy encima de lo que se veía.
     */
    @Volatile private var esperandoCartera = false
    /** v425: la MainActivity reanudada ahora mismo; null en cuanto se pausa. */
    @Volatile private var refMainAlFrente: java.lang.ref.WeakReference<Activity>? = null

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

    /** v536 · La ficha que Android restauró en ESTE proceso antes de que naciera MainActivity. */
    @Volatile private var fichaRestaurada: String? = null
    /** v536 · La ficha que se vuelve a abrir en cuanto Hoy abre (VOLVER_DONDE_IBA). */
    @Volatile private var fichaPendiente: String? = null
    /** v536 · La vuelta solo vale una vez por proceso (una MainActivity recreada trae el mismo intent). */
    @Volatile private var volverUsado = false
    /** v536 · Qué pasó en la última vuelta, para Ajustes → Permisos. */
    @Volatile private var vuelta = "ninguna en este proceso"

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
        if (REABRIR_AL_VOLVER) {
            if (mainRelanzada) {
                // v425: la misma MainActivity recreada por configuración
                // (tamaño de letra o de pantalla, que configChanges no cubre):
                // la sesión y la Hoy de antes siguen valiendo, y «atrás» desde
                // Hoy tiene que seguir cerrando la app. Solo se descarta la
                // marca del onNewIntent falso de BridgeActivity.load.
                mainRelanzada = false
                llegoIntent = false
                Traza.anota("arranque.mainNueva", "MainActivity recreada por configuración: se conserva el estado (dentro=$dentro hoyAbierta=$hoyAbierta)")
            } else {
                reiniciarParaMainNueva()
                seAbrioLaApp()
            }
        } else {
            // Sin REABRIR_AL_VOLVER no se distingue la recreada por configuración: cada una cuenta.
            seAbrioLaApp()
        }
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
            val volver = deVuelta(act)
            seguirMain(act.application)
            aplicarModoSol()
            if (volver) {
                // v536: Android había cerrado la app en segundo plano; él no la
                // abrió, venía de vuelta. Sin intro: directo a la sesión.
                ponerEspera(act, "Volviendo…")
                fase = "sesión"
                val fa = act as FragmentActivity
                Handler(Looper.getMainLooper()).post { iniciarSesion(fa) }
            } else {
                ponerEspera(act, "Abriendo…")
                fase = "intro"
                mostrarIntroYSeguir(act as FragmentActivity)
            }
        } catch (err: Throwable) {
            // Si algo falla ANTES de apagar el WebView, la app de siempre
            // sigue su curso. Si falla después, el siguiente arranque cae
            // al respaldo por el crash — pero aquí no hubo crash: se anota.
            Traza.anota("arranque.alCrearMain", err)
        }
    }

    /**
     * v425: esta MainActivity arranca intro → sesión → Hoy desde cero, así
     * que el estado de una MainActivity anterior del MISMO proceso (salir
     * con «atrás», un atajo del ícono que limpia la tarea, Recientes sobre
     * la tarea vacía) no vale. Descarta también la marca del onNewIntent
     * que BridgeActivity.load() dispara con getIntent() dentro de
     * super.onCreate: no es una vuelta, es el arranque.
     * No toca lo que los plugins llenaron en ese mismo super.onCreate
     * (sesion, abrirNuevoCliente) ni los registros del proceso
     * (siguiendoMain, mainNacio, la Traza).
     */
    /**
     * v540 · Una MainActivity nueva es abrir la app otra vez, aunque el proceso siguiera vivo (en el
     * Bluebird lo mantiene el lector del banco): Hoy pregunta si hay versión nueva sin esperar los
     * 30 min (ActualizarApp.alAbrirLaApp, Gala.REVISAR_AL_ABRIR). La recreada por configuración es la
     * misma apertura y no llega aquí.
     */
    private fun seAbrioLaApp() {
        try { ActualizarApp.alAbrirLaApp() } catch (e: Throwable) { Traza.anota("arranque.actualizar", e) }
    }

    private fun reiniciarParaMainNueva() {
        if (dentro || hoyAbierta > 0 || reabrirPendiente) {
            Traza.anota("arranque.mainNueva",
                "MainActivity nueva en el mismo proceso: dentro=$dentro hoyAbierta=$hoyAbierta reabrir=$reabrirPendiente → en cero")
        }
        dentro = false
        hoyAbierta = 0
        ultimaAperturaMs = 0L
        llegoIntent = false
        reabrirPendiente = false
        atajoPendiente = null
        fichaPendiente = null
        esperandoCartera = false
        vueltas++
    }

    /**
     * v536 · ¿Esta MainActivity la lanzó relanzarSiRestauradaSinApp (Android
     * había cerrado la app en segundo plano)? Lee y quita lo que dejó la
     * pantalla restaurada: la vuelta y, si la había, la ficha que estaba
     * abierta (queda en fichaPendiente para abrirHoy). Una vez por proceso.
     */
    private fun deVuelta(act: Activity): Boolean {
        if (!VOLVER_DONDE_IBA || volverUsado) return false
        return try {
            val i = act.intent ?: return false
            if (!i.getBooleanExtra(EXTRA_VOLVER, false)) return false
            volverUsado = true
            fichaPendiente = i.getStringExtra(EXTRA_FICHA)?.trim()?.takeIf { it.isNotEmpty() }
            i.removeExtra(EXTRA_VOLVER)
            i.removeExtra(EXTRA_FICHA)
            vuelta = "sin intro" + (fichaPendiente?.let { " · se reabre la ficha de $it" } ?: " · sin ficha abierta")
            Traza.anota("arranque.vuelta", "Android había cerrado la app en segundo plano: $vuelta")
            true
        } catch (err: Throwable) {
            Traza.anota("arranque.vuelta", err)
            false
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
            val modo = Gala.modoNoche(on)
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
            esperandoCartera = true
            FirebaseNativeBridge.alCambiarNodo("clientes", "arranqueNativo") {
                ShellNav.enPrincipal {
                    // v427: solo la primera vez que llega la cartera. Después
                    // (Hoy ya abrió) los cambios de clientes no navegan.
                    if (!esperandoCartera || !dentro || HoySheet.yaEstaAbierta()) return@enPrincipal
                    val a = ShellNav.activityVisible() ?: act
                    if (abrirHoy(a)) Traza.anota("arranque.cartera", "llegó la cartera: se abre Hoy")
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
                // v427: con Hoy abierta ya no se espera la cartera.
                esperandoCartera = false
                hoyAbierta++
                ultimaAperturaMs = android.os.SystemClock.elapsedRealtime()
                fase = "dentro"
                // El atajo, un momento después: sobre Hoy ya abierta.
                val atajo = atajoPendiente
                atajoPendiente = null
                // v536: la ficha que estaba abierta cuando Android cerró la app, igual.
                val ficha = fichaPendiente
                fichaPendiente = null
                if (atajo != null && atajo != "hoy") {
                    Handler(Looper.getMainLooper()).postDelayed({ aplicarAtajo(atajo) }, 600L)
                } else if (ficha != null) {
                    Handler(Looper.getMainLooper()).postDelayed({ volverALaFicha(ficha) }, 600L)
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

    /**
     * Llegó un intent a MainActivity (ShellPlugin.handleOnNewIntent): el
     * ícono, un aviso o un enlace convau:// con la app viva. Ojo:
     * BridgeActivity.load() también lo llama con getIntent() dentro de
     * super.onCreate, ANTES de alCrearMain (que borra esa marca). Los
     * atajos del ícono no llegan por aquí: Android los lanza con
     * CLEAR_TASK y crean otra MainActivity (alCrearMain lee su intent).
     *
     * v425: con el singleTask de la plantilla, un intent real ya hizo que
     * Android cerrara todo lo que había encima de MainActivity. Se marca;
     * su onResume —que siempre viene después— vuelve a abrir Hoy en vez de
     * cerrar la app. El atajo espera a que Hoy esté abierta (abrirHoy lo
     * aplica 600 ms después), como en un arranque en frío: aplicarlo ya
     * caería sobre una pantalla que Android está cerrando.
     */
    fun alNuevoIntent(intent: Intent?) {
        if (REABRIR_AL_VOLVER) llegoIntent = true
        if (!activo) return
        val atajo = atajoDe(intent) ?: return
        if (REABRIR_AL_VOLVER || !dentro || hoyAbierta == 0) {
            atajoPendiente = atajo
            return
        }
        ShellNav.enPrincipal { aplicarAtajo(atajo) }
    }

    /**
     * v536 · Vuelve a abrir, sobre Hoy, la ficha que estaba abierta cuando
     * Android cerró la app: lo mismo que tocar al cliente en Hoy
     * (ShellNav.fichaDirecta). Si ya no se puede (otra sesión, el cliente ya
     * no está en la cartera), se queda en Hoy y lo dice la traza.
     */
    private fun volverALaFicha(clave: String) {
        try {
            if (!activo || !dentro) {
                vuelta = "sin intro · la ficha de $clave no se reabrió: ya no hay sesión"
                return
            }
            val act = ShellNav.activityVisible()
            if (act == null || act.isFinishing || act.isDestroyed) {
                vuelta = "sin intro · la ficha de $clave no se reabrió: no hay pantalla al frente"
                Traza.anota("arranque.vuelta", vuelta)
                return
            }
            val turno = ShellNav.fichaDirecta(act, clave)
            vuelta = if (turno != null) "sin intro · se reabrió la ficha de $clave"
            else "sin intro · la ficha de $clave no se reabrió (el motivo, en ficha.directa)"
            Traza.anota("arranque.vuelta", vuelta)
        } catch (err: Throwable) {
            Traza.anota("arranque.vuelta", err)
        }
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
        // v536: la ficha de antes era del gestor que sale.
        fichaPendiente = null
        // v427: la espera de la cartera era de la sesión anterior; la del
        // que entra la vuelve a poner entrar() si hace falta.
        esperandoCartera = false
        if (REABRIR_AL_VOLVER) {
            // v425: el Hoy que se abrió era de la sesión anterior. Sin esto,
            // mientras dice «Cargando tu cartera…» del que entra, volver
            // (aun por Recientes) veía hoyAbierta>0 y cerraba la app.
            hoyAbierta = 0
            ultimaAperturaMs = 0L
            reabrirPendiente = false
        }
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
     *
     * v425: SALVO que haya llegado un intent antes de ese onResume (ícono,
     * aviso, convau://): con el singleTask de MainActivity, Android cerró
     * lo de encima y la secuencia se ve idéntica a «atrás». Ahí se vuelve
     * a abrir Hoy (volverAHoy) y nunca se cierra la app.
     */
    private fun seguirMain(app: Application) {
        if (siguiendoMain) return
        siguiendoMain = true
        app.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
            override fun onActivityResumed(a: Activity) {
                // v425: Hoy a la vista, la haya abierto quien la haya abierto:
                // ya no falta. Una Hoy que Android está cerrando nunca se reanuda.
                if (REABRIR_AL_VOLVER && reabrirPendiente && a is HoySheet) {
                    reabrirPendiente = false
                    Traza.anota("arranque.volver", "Hoy otra vez al frente")
                }
                if (!ShellPlugin.esElContenedorDelWebView(a)) return
                // v425: la marca del onNewIntent se lee y se borra AQUÍ, antes
                // de cualquier salida. Si se quedara puesta, el siguiente
                // «atrás desde Hoy» reabriría Hoy en vez de salir.
                val porIntent = llegoIntent
                llegoIntent = false
                if (REABRIR_AL_VOLVER) refMainAlFrente = java.lang.ref.WeakReference(a)
                if (!activo || !dentro) return
                if (REABRIR_AL_VOLVER) {
                    if (porIntent && hoyAbierta > 0 && !reabrirPendiente) {
                        reabrirPendiente = true
                        val n = ++vueltas
                        Traza.anota("arranque.volver", "MainActivity al frente por un intent (ícono, aviso o convau://): Android cerró lo de encima; se vuelve a Hoy, no se cierra la app")
                        // El fondo dice lo que pasa ahora, no el último texto
                        // de espera («Revisa la señal», un fallo anterior).
                        ponerEspera(a, "Volviendo a Hoy…")
                        Handler(Looper.getMainLooper()).postDelayed({ topeVuelta(n) }, TOPE_VOLVER_MS)
                    }
                    if (reabrirPendiente) {
                        Handler(Looper.getMainLooper()).post { volverAHoy("MainActivity al frente", true) }
                        return
                    }
                }
                Handler(Looper.getMainLooper()).postDelayed({
                    try {
                        if (!activo || !dentro || a.isFinishing || a.isDestroyed) return@postDelayed
                        // v425: en estos 350 ms quedó pendiente volver a Hoy: no fue «atrás».
                        if (REABRIR_AL_VOLVER && reabrirPendiente) return@postDelayed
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
            override fun onActivityPaused(a: Activity) {
                if (refMainAlFrente?.get() === a) refMainAlFrente = null
            }
            override fun onActivityStopped(a: Activity) {}
            override fun onActivitySaveInstanceState(a: Activity, o: Bundle) {}
            override fun onActivityDestroyed(a: Activity) {
                if (refMainAlFrente?.get() === a) refMainAlFrente = null
                // v425: Android la destruye para recrearla (configuración): la
                // que nace no es una MainActivity nueva (alCrearMain).
                if (REABRIR_AL_VOLVER && a.isChangingConfigurations && ShellPlugin.esElContenedorDelWebView(a)) {
                    mainRelanzada = true
                }
                // v425: se fue una pantalla, quizá la Hoy que Android cerró
                // por el intent (su onDestroy ya soltó instanciaAbierta). Si
                // se esperaba a eso para volver a Hoy, es ahora. Con post:
                // cuando corre, ShellNav ya la sacó de pantallasVivas.
                if (!REABRIR_AL_VOLVER || !reabrirPendiente || ShellPlugin.esElContenedorDelWebView(a)) return
                val cual = a.javaClass.simpleName
                Handler(Looper.getMainLooper()).post { volverAHoy("se cerró $cual", true) }
            }
        })
    }

    /**
     * v425: vuelve a abrir Hoy sobre MainActivity, que llegó al frente por
     * un intent. Nunca cierra la app. Lo llaman el onResume de MainActivity
     * y el onDestroy de cualquier pantalla mientras reabrirPendiente.
     *
     * Lanza SIEMPRE desde MainActivity al frente, nunca desde
     * activityVisible(): mientras la pantalla que Android está cerrando no
     * recibe su onDestroy, esa la devuelve a ella. Y no lanza mientras
     * HoySheet.yaEstaAbierta(): HoyDirecto.intentar solo repintaría en
     * sitio esa Hoy moribunda y no abriría nada.
     * `reintentar`: un solo intento más a los 900 ms (el candado de 800 ms
     * de ShellNav.puedeLanzar), nunca un bucle.
     */
    private fun volverAHoy(origen: String, reintentar: Boolean) {
        try {
            if (!reabrirPendiente) return
            if (!activo || !dentro) {
                reabrirPendiente = false
                Traza.anota("arranque.volver", "se suelta: ya no hay sesión · $origen")
                return
            }
            val main = refMainAlFrente?.get()
            if (main == null || main.isFinishing || main.isDestroyed) {
                // Otra pantalla encima (el panel de un aviso) o Inicio: el
                // siguiente onResume de MainActivity vuelve a llamar aquí.
                Traza.anota("arranque.volver", "espera a que MainActivity vuelva al frente · $origen")
                return
            }
            if (HoySheet.hayInstancia()) {
                // La que Android está cerrando (su onDestroy volverá a llamar
                // aquí) o la que se acaba de lanzar (su onResume suelta esto).
                // Sin destruir, no «viva»: con Hoy a la vista al tocar un aviso,
                // la vieja ya da isFinishing desde su onPause, y lanzar antes de
                // su onDestroy dejaba la Hoy nueva filtrada por la búsqueda
                // anterior (la limpia HoyNavegacion.cerrada en ese onDestroy).
                Traza.anota("arranque.volver", "hay una HoySheet sin destruir todavía: se espera su onDestroy o su onResume · $origen")
                return
            }
            if (abrirHoy(main)) {
                Traza.anota("arranque.volver", "Hoy lanzada otra vez · $origen")
                return
            }
            if (FirebaseNativeBridge.clientesParaEspejo() == null) {
                // Lo mismo que al entrar: «Cargando tu cartera…» y Hoy en
                // cuanto llegue (el oyente de clientes de entrar()).
                Traza.anota("arranque.volver", "sin cartera en memoria: se espera como al entrar · $origen")
                entrar(main)
                return
            }
            val motivo = try {
                HoyDirecto.resumen().optString("ultimoMotivo", "")
            } catch (e: Throwable) {
                ""
            }.ifBlank { "sin motivo anotado" }
            if (reintentar) {
                Traza.anota("arranque.volver", "Hoy no abrió ($motivo) · $origen · otro intento en 900 ms")
                Handler(Looper.getMainLooper()).postDelayed({ volverAHoy("reintento", false) }, 900L)
                return
            }
            Traza.anota("arranque.volver", "Hoy no abrió en el reintento: $motivo · $origen")
            ponerEspera(main, "No se pudo volver a abrir Hoy ($motivo). Se intenta otra vez cada vez que vuelves a la app.")
        } catch (err: Throwable) {
            Traza.anota("arranque.volver", err)
        }
    }

    /**
     * v425: el tope de una vuelta. No cierra ni reintenta: deja el dato en
     * la traza y, si lo que falta es que Android cierre la Hoy vieja, lo
     * dice en pantalla. La espera sigue (el onDestroy vuelve a llamar a
     * volverAHoy).
     */
    private fun topeVuelta(n: Int) {
        try {
            if (!reabrirPendiente || n != vueltas) return
            val main = refMainAlFrente?.get()
            val hoyViva = HoySheet.hayInstancia()
            Traza.anota("arranque.volver", "tope de " + TOPE_VOLVER_MS + " ms sin Hoy · hoyViva=" + hoyViva +
                " · mainAlFrente=" + (main != null) + " · otraPantalla=" + (main != null && ShellNav.hayOtraPantallaViva(main)))
            if (main != null && !main.isFinishing && !main.isDestroyed && hoyViva) {
                ponerEspera(main, "Volviendo a Hoy… Android todavía no termina de cerrar la anterior. En cuanto la cierre, se abre.")
            }
        } catch (err: Throwable) {
            Traza.anota("arranque.volver", err)
        }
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
     *
     * v536 (VOLVER_DONDE_IBA): la app relanzada sabe que viene de vuelta
     * —sin intro— y, si esta pantalla traía la ficha de un cliente
     * (anotarFichaRestaurada), la vuelve a abrir sobre Hoy.
     */
    fun relanzarSiRestauradaSinApp(act: Activity, estadoGuardado: Bundle?): Boolean {
        if (estadoGuardado == null || mainNacio) return false
        return try {
            val ficha = fichaRestaurada
            fichaRestaurada = null
            Traza.anota("arranque.restaurada", act.javaClass.simpleName + " restaurada sin MainActivity: se relanza la app" +
                (if (VOLVER_DONDE_IBA) " sin intro" + (ficha?.let { " · con la ficha de $it" } ?: "") else ""))
            val i = act.packageManager.getLaunchIntentForPackage(act.packageName) ?: return false
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
            if (VOLVER_DONDE_IBA) {
                // v536: la app que nace sabe que viene de vuelta (deVuelta) y a qué ficha.
                i.putExtra(EXTRA_VOLVER, true)
                if (ficha != null) i.putExtra(EXTRA_FICHA, ficha)
            }
            act.startActivity(i)
            act.finish()
            true
        } catch (err: Throwable) {
            Traza.anota("arranque.restaurada", err)
            false
        }
    }

    /**
     * v536 · La ficha del cliente que Android restauró junto con su pantalla
     * (ClienteSheet.onCreate, justo antes de autocerrarse: es una hoja zombi).
     * Corre DENTRO del super.onCreate de esa pantalla, antes de que llame a
     * relanzarSiRestauradaSinApp, que la lleva a la app que se relanza. Con
     * MainActivity viva en el proceso no es una vuelta: no se anota.
     */
    fun anotarFichaRestaurada(clave: String) {
        if (!VOLVER_DONDE_IBA || mainNacio || clave.isBlank()) return
        fichaRestaurada = clave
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
        // v536: la última vez que Android cerró la app y se volvió (VOLVER_DONDE_IBA).
        o.put("vuelta", vuelta)
        return o
    }

    /** Una línea para el diagnóstico nativo. */
    fun lineaDiagnostico(): String =
        if (activo) "Sin WebView · $fase" else "Con WebView · $motivoWebView"
}
