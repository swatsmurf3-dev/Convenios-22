package mx.controla.convau

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Shader
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.animation.LinearInterpolator
import android.widget.ImageView
import android.widget.TextView
import androidx.core.content.ContextCompat

/**
 * El movimiento de «La ronda» (v448, Gala.INTRO_RONDA). El guion (tiempos
 * y cuál toca) es de nucleo/IntroRonda; aquí se dibuja cada cuadro.
 *
 * UN SOLO RELOJ: un ValueAnimator de 0 al total, y cada pieza se calcula
 * de ese tiempo. Cancelar es cancelar uno, y saltar (tocar) no deja
 * animaciones sueltas encima de una vista que ya se cerró.
 *
 * Con las animaciones apagadas en el teléfono (accesibilidad), nada se
 * mueve: el anillo completo con su palomita y el nombre, 0.6 s, y entra.
 * Las vibraciones son las del toque del sistema (performHapticFeedback):
 * sin permiso nuevo y respetan si el gestor las apagó.
 */
class RondaAnimador(private val raiz: View) {

    private val ctx = raiz.context
    private val linea = raiz.findViewById<View>(R.id.lgRondaLinea)
    private val camara = raiz.findViewById<View>(R.id.lgRondaCamara)
    private val brillo = raiz.findViewById<View>(R.id.lgRondaBrillo)
    private val onda = raiz.findViewById<View>(R.id.lgRondaOnda)
    private val anillo = raiz.findViewById<RondaAnillo>(R.id.lgRondaAnillo)
    private val palomita = raiz.findViewById<ImageView>(R.id.lgRondaPalomita)
    private val nombre = raiz.findViewById<TextView>(R.id.lgRondaNombre)
    private val sub = raiz.findViewById<TextView>(R.id.lgRondaSub)

    private val entrada = Gala.curvaEntrada()
    private val salida = Gala.curvaSalida()
    private val resorte = Gala.curvaResorte()

    private var reloj: ValueAnimator? = null
    private val mano = Handler(Looper.getMainLooper())
    private var vibroCorto = false
    private var vibroFuerte = false

    private fun t01(t: Long, desde: Long, dura: Long): Float =
        if (dura <= 0) (if (t >= desde) 1f else 0f) else ((t - desde).toFloat() / dura).coerceIn(0f, 1f)

    private fun vestir() {
        val oro = ContextCompat.getColor(ctx, R.color.gala_oro)
        val luz = ContextCompat.getColor(ctx, R.color.gala_oro_brillo)
        linea.background = GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,
            intArrayOf(Gala.conAlfa(luz, 0x00), luz, Gala.conAlfa(luz, 0x00)))
        brillo.background = GradientDrawable().apply {
            gradientType = GradientDrawable.RADIAL_GRADIENT
            gradientRadius = Gala.dpF(ctx, 145f)
            colors = intArrayOf(Gala.conAlfa(luz, 0x8C), Gala.conAlfa(luz, 0x00))
        }
        onda.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setStroke(Gala.dp(ctx, 2f), Gala.conAlfa(luz, 0xB3))
        }
        palomita.setColorFilter(ContextCompat.getColor(ctx, R.color.gala_oro_claro))
        nombre.setTextColor(oro)
    }

    private fun animacionesApagadas(): Boolean = try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) !ValueAnimator.areAnimatorsEnabled()
        else Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    } catch (err: Throwable) {
        Traza.anota("RondaAnimador.animaciones", err)
        false
    }

    fun correr(g: IntroRonda.Guion, alTerminar: () -> Unit) {
        vestir()
        if (animacionesApagadas()) {
            quieta(g)
            mano.postDelayed({ alTerminar() }, 600L)
            return
        }
        camara.setLayerType(View.LAYER_TYPE_HARDWARE, null)
        reloj = ValueAnimator.ofFloat(0f, g.total.toFloat()).apply {
            duration = g.total
            interpolator = LinearInterpolator()
            addUpdateListener { cuadro(g, (it.animatedValue as Float).toLong()) }
            addListener(object : AnimatorListenerAdapter() {
                private var cancelada = false
                override fun onAnimationCancel(animation: Animator) { cancelada = true }
                override fun onAnimationEnd(animation: Animator) {
                    soltar()
                    if (!cancelada) alTerminar()
                }
            })
            start()
        }
    }

    /** Sin movimiento: el final de la ronda, quieto. */
    private fun quieta(g: IntroRonda.Guion) {
        anillo.todos(1f)
        palomita.alpha = 1f
        if (g.nombre >= 0) {
            nombre.alpha = 1f
            sub.alpha = 1f
        }
    }

    fun cancelar() {
        mano.removeCallbacksAndMessages(null)
        reloj?.cancel()
        reloj = null
        soltar()
    }

    private fun soltar() {
        try {
            camara.setLayerType(View.LAYER_TYPE_NONE, null)
        } catch (err: Throwable) {
            Traza.anota("RondaAnimador.soltar", err)
        }
    }

    private fun cuadro(g: IntroRonda.Guion, t: Long) {
        // 1 · La línea de luz (vibra corto).
        if (g.linea >= 0) {
            val abre = t01(t, g.linea, 180)
            linea.scaleX = entrada.getInterpolation(abre)
            linea.alpha = if (t < g.linea + 180) 1f else 1f - t01(t, g.linea + 180, 220)
            if (!vibroCorto && t >= g.linea) {
                vibroCorto = true
                raiz.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            }
        }

        // 2 · Caen los 12 pagos.
        for (i in 0 until 12) anillo.poner(i, entrada.getInterpolation(t01(t, g.pago(i), g.caida)))

        // 3 · Se cierra: destello, onda de luz y vibración fuerte.
        if (t >= g.cierre) {
            if (!vibroFuerte) {
                vibroFuerte = true
                raiz.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
            }
            val sube = t01(t, g.cierre, 120)
            val baja = t01(t, g.cierre + 120, 380)
            anillo.destello = if (t < g.cierre + 120) sube else 1f - baja
            brillo.alpha = if (t < g.cierre + 120) sube else 1f - 0.75f * baja
            val o = t01(t, g.cierre, 500)
            val e = 1f + 1.6f * entrada.getInterpolation(o)
            onda.scaleX = e
            onda.scaleY = e
            onda.alpha = 0.8f * (1f - o)
        }

        // 4 · La palomita, de golpe y con un rebote.
        if (t >= g.palomita) {
            val p = t01(t, g.palomita, 350)
            palomita.alpha = t01(t, g.palomita, 120)
            val e = 1.5f - 0.5f * resorte.getInterpolation(p)
            palomita.scaleX = e
            palomita.scaleY = e
        }

        // 5 · «CONVENIOS»: las letras se juntan; luego el brillo recorre el oro.
        if (g.nombre >= 0 && t >= g.nombre) {
            val n = entrada.getInterpolation(t01(t, g.nombre, 500))
            nombre.alpha = n
            nombre.letterSpacing = 0.6f - 0.52f * n
            val s = entrada.getInterpolation(t01(t, g.nombre + 250, 300))
            sub.alpha = s
            sub.translationY = Gala.dpF(ctx, 8f) * (1f - s)
        }
        if (g.brillo >= 0) brillar(t01(t, g.brillo, 500), t >= g.brillo)

        // 6 · La cámara atraviesa el anillo y aparece lo de atrás.
        if (t >= g.vuelo) {
            val v = salida.getInterpolation(t01(t, g.vuelo, g.total - g.vuelo))
            val e = 1f + 4f * v
            camara.scaleX = e
            camara.scaleY = e
            camara.alpha = 1f - v
            raiz.background?.mutate()?.alpha = (255 * (1f - v)).toInt().coerceIn(0, 255)
        }
    }

    private var sombra: LinearGradient? = null
    private val matriz = Matrix()

    /** Un brillo de luz que pasa por las letras de oro, de izquierda a derecha. */
    private fun brillar(p: Float, activo: Boolean) {
        if (!activo || p >= 1f) {
            if (nombre.paint.shader != null) {
                nombre.paint.shader = null
                nombre.invalidate()
            }
            return
        }
        val ancho = nombre.width.toFloat().takeIf { it > 0f } ?: return
        val oro = ContextCompat.getColor(ctx, R.color.gala_oro)
        val luz = ContextCompat.getColor(ctx, R.color.gala_oro_brillo)
        val s = sombra ?: LinearGradient(0f, 0f, ancho * 0.5f, 0f, intArrayOf(oro, luz, oro), floatArrayOf(0.2f, 0.5f, 0.8f),
            Shader.TileMode.CLAMP).also { sombra = it }
        matriz.setTranslate(-ancho * 0.5f + ancho * 1.5f * p, 0f)
        s.setLocalMatrix(matriz)
        nombre.paint.shader = s
        nombre.invalidate()
    }
}
