package mx.controla.convau.fotos

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.pm.ActivityInfo
import android.os.Bundle
import android.view.ContextThemeWrapper
import android.view.View
import android.view.Window
import app.cash.paparazzi.Paparazzi
import mx.controla.convau.R

/**
 * MONTAJE DE UNA ACTIVITY REAL DENTRO DE PAPARAZZI.
 *
 * Paparazzi solo sabe fotografiar vistas sueltas; las pantallas de la app
 * son Activities. En vez de reescribir el onCreate de cada una en la
 * prueba (y fotografiar una copia que se desvía), aquí se le da a la
 * Activity lo mínimo que le pondría Android en Activity.attach() —contexto,
 * tema, ventana, aplicación, ActivityInfo, intent y el anfitrión de
 * fragmentos— y se llama a SU onCreate. Lo que sale en la foto es lo que
 * pinta el código de la app, no una réplica.
 */
object Montaje {

    fun campo(c: Class<*>, n: String) = c.getDeclaredField(n).apply { isAccessible = true }

    /** Busca el campo en la clase o en sus padres. */
    fun campoEn(o: Any, n: String): java.lang.reflect.Field {
        var c: Class<*>? = o.javaClass
        while (c != null) {
            try { return c.getDeclaredField(n).apply { isAccessible = true } } catch (_: NoSuchFieldException) {}
            c = c.superclass
        }
        throw NoSuchFieldException(n)
    }

    fun leer(o: Any, n: String): Any? = campoEn(o, n).get(o)
    fun poner(o: Any, n: String, v: Any?) = campoEn(o, n).set(o, v)

    fun llamar(o: Any, metodo: String, vararg args: Any?): Any? {
        var c: Class<*>? = o.javaClass
        while (c != null) {
            for (m in c.declaredMethods) {
                if (m.name == metodo && m.parameterCount == args.size) {
                    m.isAccessible = true
                    return try { m.invoke(o, *args) } catch (e: java.lang.reflect.InvocationTargetException) { throw e.targetException }
                }
            }
            c = c.superclass
        }
        throw NoSuchMethodException(metodo)
    }

    /**
     * El tema que la Activity se pone en su onCreate. Tiene que ser el mismo
     * con el que se monta: si cambia, setTheme le pide al sistema un servicio
     * que layoutlib no tiene (v437: los paneles en Gala llevan el suyo; v438: la hoja Mensaje).
     */
    fun temaDe(clase: Class<*>): Int = when {
        clase.simpleName == "AjustesPanelSheet" && mx.controla.convau.Gala.PANELES -> mx.controla.convau.R.style.Theme_ConvAU_Gala
        clase.simpleName == "MensajeSheet" && mx.controla.convau.Gala.MENSAJE -> mx.controla.convau.R.style.Theme_ConvAU_Gala
        (clase.simpleName == "PanelPendientesSheet" || clase.simpleName == "PendientesClienteSheet") &&
            mx.controla.convau.Gala.PENDIENTES -> mx.controla.convau.R.style.Theme_ConvAU_Gala
        else -> mx.controla.convau.R.style.Theme_ConvAU
    }

    fun <T : Activity> montar(p: Paparazzi, clase: Class<T>, intent: Intent = Intent(), tema: Int = temaDe(clase)): T {
        val ctx = p.context
        val act = clase.getDeclaredConstructor().newInstance()
        campo(ContextWrapper::class.java, "mBase").set(act, ctx)
        val t = ctx.resources.newTheme().apply { applyStyle(tema, true) }
        campo(ContextThemeWrapper::class.java, "mTheme").set(act, t)
        campo(ContextThemeWrapper::class.java, "mThemeResource").set(act, tema)
        val app = Application()
        campo(ContextWrapper::class.java, "mBase").set(app, ctx)
        campo(Activity::class.java, "mApplication").set(act, app)
        campo(Activity::class.java, "mActivityInfo").set(act, ActivityInfo().apply {
            packageName = "mx.controla.convau"; name = clase.name; theme = tema
        })
        val fc = campo(Activity::class.java, "mFragments").get(act)
        fc.javaClass.getMethod("attachHost", android.app.Fragment::class.java).invoke(fc, null)
        campo(Activity::class.java, "mIntent").set(act, intent)
        campo(Activity::class.java, "mUiThread").set(act, Thread.currentThread())
        val pw = Class.forName("com.android.internal.policy.PhoneWindow")
            .getConstructor(Context::class.java).newInstance(act) as Window
        pw.callback = act
        // Como Activity.attach(): la ventana con su WindowManager, que los
        // diálogos (las hojas) le piden a la Activity.
        pw.setWindowManager(ctx.getSystemService(Context.WINDOW_SERVICE) as android.view.WindowManager, null, clase.name)
        campo(Activity::class.java, "mWindow").set(act, pw)
        campo(Activity::class.java, "mWindowManager").set(act, pw.windowManager)
        llamar(act, "onCreate", null as Bundle?)
        return act
    }

    /** onStart + onPostCreate: los fragmentos quedan con vista creada. */
    fun arrancar(act: Activity) {
        try { llamar(act, "onStart") } catch (t: Throwable) { System.err.println("onStart: $t") }
        try { llamar(act, "onPostCreate", null as Bundle?) } catch (t: Throwable) { System.err.println("onPostCreate: $t") }
    }

    fun raiz(act: Activity): View = act.window.decorView
}

/** Árbol de vistas a texto, para diagnosticar una foto rara. */
fun volcar(v: View, ruta: String) {
    val sb = StringBuilder()
    fun r(x: View, n: Int) {
        val id = try { if (x.id > 0) x.resources.getResourceEntryName(x.id) else "" } catch (_: Throwable) { "?" }
        sb.append("  ".repeat(n)).append(x.javaClass.simpleName).append(' ').append(id)
            .append(" [${x.left},${x.top} ${x.width}x${x.height}] a=${x.alpha} s=${x.scaleX} vis=${x.visibility}")
        if (x is android.widget.TextView) sb.append(" «").append(x.text.toString().take(40)).append('»')
        sb.append('\n')
        if (x is android.view.ViewGroup) for (i in 0 until x.childCount) r(x.getChildAt(i), n + 1)
    }
    r(v, 0)
    java.io.File(ruta).writeText(sb.toString())
}

/**
 * EL RELOJ DE LAS ANIMACIONES.
 *
 * Paparazzi toma un solo cuadro; las celdas del panal entran con una
 * animación escalonada (MovimientoCelda.entrar) y en ese único cuadro
 * siguen en opacidad 0. Aquí se acomoda la vista y se le dan ~2 s de
 * cuadros de 16 ms, como haría el Choreographer del teléfono, para que la
 * foto muestre la pantalla ya asentada. Es lo mismo que hace Paparazzi
 * por dentro en withTime(), llamado por reflexión.
 */
object Reloj {
    private val sysDelegate = Class.forName("com.android.internal.lang.System_Delegate")
    private val handlerDelegate = Class.forName("android.os.Handler_Delegate")
    private val renderAction = Class.forName("com.android.layoutlib.bridge.impl.RenderAction")
    private val bridge = Class.forName("com.android.layoutlib.bridge.Bridge")
    // Reloj propio que empieza donde lo deje la corrida anterior (nunca
    // retrocede: un ValueAnimator con el reloj hacia atrás se congela).
    private var BASE = 0L

    private fun uptime(): Long =
        (sysDelegate.getMethod("nanoTime").invoke(null) as Long) - (sysDelegate.getMethod("bootTime").invoke(null) as Long)

    private fun cuadro(nanos: Long) {
        // layoutlib da nanoTime() = (último set − penúltimo set) + sChoreographerTime:
        // por eso Paparazzi pone 0 y luego el tiempo, y aquí igual.
        val poner = sysDelegate.getMethod("setNanosTime", Long::class.javaPrimitiveType)
        sysDelegate.getMethod("setBootTimeNanos", Long::class.javaPrimitiveType).invoke(null, 0L)
        Class.forName("android.view.Choreographer_Delegate").getField("sChoreographerTime").setLong(null, 0L)
        poner.invoke(null, 0L)
        poner.invoke(null, BASE + nanos)
        val ch = android.view.Choreographer.getInstance()
        val corriendo = ch.javaClass.getDeclaredField("mCallbacksRunning").apply { isAccessible = true }
        // El ValueAnimator mide el tiempo con getFrameTime(), que lee este
        // campo; layoutlib no lo adelanta solo.
        ch.javaClass.getDeclaredField("mLastFrameTimeNanos").apply { isAccessible = true }.setLong(ch, BASE + nanos)
        try {
            corriendo.setBoolean(ch, true)
            try {
                handlerDelegate.getMethod("executeCallbacks", Long::class.javaPrimitiveType).invoke(null, uptime())
            } catch (e: Throwable) {
                // Una transacción de fragmento que dejó encolada una prueba
                // ANTERIOR (otra Activity, otro hilo de anfitrión) revienta al
                // correr aquí. No es de esta pantalla: se suelta y el resto
                // de la cola sigue en el cuadro siguiente.
                val c = generateSequence(e) { it.cause }.firstOrNull { it is IllegalStateException }
                if (c?.message?.contains("main thread of fragment host") != true) throw e
            }
            val ctx = renderAction.getMethod("getCurrentContext").invoke(null)
            val datos = ctx.javaClass.getMethod("getSessionInteractiveData").invoke(ctx)
            val cbs = datos.javaClass.getMethod("getChoreographerCallbacks").invoke(datos)
            val log = bridge.getMethod("getLog").invoke(null)
            cbs.javaClass.methods.first { it.name == "execute" && it.parameterCount == 2 }.invoke(cbs, uptime(), log)
        } finally {
            corriendo.setBoolean(ch, false)
        }
    }

    fun asentar(v: View, ms: Long = 2000L) {
        val dm = v.resources.displayMetrics
        val w = View.MeasureSpec.makeMeasureSpec(dm.widthPixels, View.MeasureSpec.EXACTLY)
        val h = View.MeasureSpec.makeMeasureSpec(dm.heightPixels, View.MeasureSpec.EXACTLY)
        var t = 0L
        while (t <= ms * 1_000_000L) {
            v.measure(w, h); v.layout(0, 0, dm.widthPixels, dm.heightPixels)
            cuadro(t)
            t += 16_000_000L
        }
        BASE += t
    }
}
