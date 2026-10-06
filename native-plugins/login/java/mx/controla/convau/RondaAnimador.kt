package mx.controla.convau

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.LayerDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.TypedValue
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.animation.LinearInterpolator
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import kotlin.math.sin

/**
 * El movimiento de «La ronda» (v448; v449: 4.6 s, más visual). El guion
 * (los tiempos) es de nucleo/IntroRonda; aquí se dibuja cada cuadro.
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
    private val camara = raiz.findViewById<View>(R.id.lgRondaCamara)
    private val polvo = raiz.findViewById<RondaPolvo>(R.id.lgRondaPolvo)
    private val linea = raiz.findViewById<View>(R.id.lgRondaLinea)
    private val rayos = raiz.findViewById<View>(R.id.lgRondaRayos)
    private val brillo = raiz.findViewById<View>(R.id.lgRondaBrillo)
    private val onda = raiz.findViewById<View>(R.id.lgRondaOnda)
    private val anillo = raiz.findViewById<RondaAnillo>(R.id.lgRondaAnillo)
    private val nombre = raiz.findViewById<LinearLayout>(R.id.lgRondaNombre)
    private val sub = raiz.findViewById<TextView>(R.id.lgRondaSub)

    private val entrada = Gala.curvaEntrada()
    private val salida = Gala.curvaSalida()
    private val resorte = Gala.curvaResorte()

    private var reloj: ValueAnimator? = null
    private val mano = Handler(Looper.getMainLooper())
    private var vibroCorto = false
    private var vibroFuerte = false
    private val golpecitos = BooleanArray(12)
    private val letras = mutableListOf<TextView>()
    private val oro = ContextCompat.getColor(ctx, R.color.gala_oro)
    private val luz = ContextCompat.getColor(ctx, R.color.gala_oro_brillo)

    private fun t01(t: Long, desde: Long, dura: Long): Float =
        if (dura <= 0) (if (t >= desde) 1f else 0f) else ((t - desde).toFloat() / dura).coerceIn(0f, 1f)

    private fun vestir() {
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
        // Los rayos: 12 haces de oro tenue que se apagan hacia la orilla.
        val haces = IntArray(25) { if (it % 2 == 1) Gala.conAlfa(oro, 0x30) else Gala.conAlfa(oro, 0x00) }
        val fondo = ContextCompat.getColor(ctx, R.color.gala_fondo)
        rayos.background = LayerDrawable(arrayOf(
            GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                gradientType = GradientDrawable.SWEEP_GRADIENT
                colors = haces
            },
            GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                gradientType = GradientDrawable.RADIAL_GRADIENT
                gradientRadius = Gala.dpF(ctx, 280f)
                colors = intArrayOf(Gala.conAlfa(fondo, 0x00), Gala.conAlfa(fondo, 0x00), fondo)
            },
        ))
        sembrarLetras()
        polvo.guion = IntroRonda.COMPLETA
    }

    private fun sembrarLetras() {
        nombre.removeAllViews()
        letras.clear()
        for (ch in IntroRonda.NOMBRE) {
            val t = TextView(ctx).apply {
                text = ch.toString()
                typeface = Gala.serif(ctx)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 42f)
                setTextColor(oro)
                includeFontPadding = false
                alpha = 0f
            }
            nombre.addView(t, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT)
                .apply { marginEnd = Gala.dp(ctx, 2f) })
            letras.add(t)
        }
        nombre.contentDescription = IntroRonda.NOMBRE
    }

    /**
     * El centro del anillo dentro de la cámara (donde está el polvo, en su
     * 0,0): se suman los left/top de los padres, sin coordenadas de
     * ventana (la hoja todavía no siempre tiene ventana en el primer cuadro).
     */
    private fun centrar() {
        try {
            if (anillo.width == 0) return
            var x = anillo.width / 2f
            var y = anillo.height / 2f
            var v: View? = anillo
            while (v != null && v !== camara) {
                x += v.left
                y += v.top
                v = v.parent as? View
            }
            if (v !== camara) return
            polvo.cx = x
            polvo.cy = y
            polvo.radioAnillo = anillo.width * 0.36f
            linea.translationY = y - linea.height / 2f
        } catch (err: Throwable) {
            Traza.anota("RondaAnimador.centrar", err)
        }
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
        polvo.guion = g
        if (animacionesApagadas()) {
            quieta()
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
    private fun quieta() {
        anillo.todos(1f)
        anillo.palomita = 1f
        for (l in letras) l.alpha = 1f
        sub.alpha = 1f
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
        if (polvo.cx < 0f) centrar()
        polvo.t = t

        // 2 · La chispa suelta la línea de luz (vibra corto).
        val abre = t01(t, g.chispa, 200)
        linea.scaleX = entrada.getInterpolation(abre)
        linea.alpha = if (t < g.chispa) 0f else if (t < g.chispa + 200) 1f else 1f - t01(t, g.chispa + 200, 260)
        if (!vibroCorto && t >= g.chispa) {
            vibroCorto = true
            raiz.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
        }

        // 3 · Los 12 pagos en espiral, con su golpecito al encajar.
        for (i in 0 until 12) {
            anillo.poner(i, entrada.getInterpolation(t01(t, g.pago(i), g.caida)))
            if (!golpecitos[i] && t >= g.encaja(i)) {
                golpecitos[i] = true
                if (i < 11) raiz.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
            }
        }

        // 4 · El cierre: destello, onda, temblor y vibración fuerte.
        if (t >= g.cierre) {
            if (!vibroFuerte) {
                vibroFuerte = true
                raiz.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
            }
            val sube = t01(t, g.cierre, 110)
            val baja = t01(t, g.cierre + 110, 420)
            anillo.destello = if (t < g.cierre + 110) sube else 1f - baja
            brillo.alpha = if (t < g.cierre + 110) sube else 1f - 0.7f * baja
            val o = t01(t, g.cierre, 600)
            val e = 1f + 2.2f * entrada.getInterpolation(o)
            onda.scaleX = e
            onda.scaleY = e
            onda.alpha = 0.85f * (1f - o)
            val tiembla = t01(t, g.cierre, 380)
            val amp = Gala.dpF(ctx, 9f) * (1f - tiembla)
            camara.translationX = if (tiembla < 1f) amp * sin((t - g.cierre) * 0.11f) else 0f
            camara.translationY = if (tiembla < 1f) amp * 0.6f * sin((t - g.cierre) * 0.17f + 1f) else 0f
        }

        // 5 · El giro: una vuelta completa, el brillo que la recorre y los rayos detrás.
        if (t >= g.giro - 200) {
            val gp = t01(t, g.giro, g.duracionGiro)
            anillo.rotation = 360f * entrada.getInterpolation(gp)
            anillo.brillo = if (t >= g.giro && gp < 1f) gp else -1f
            rayos.alpha = 0.9f * t01(t, g.giro - 200, 400) * (1f - t01(t, g.vuelo, 300))
            rayos.rotation = (t - g.giro) * 0.025f
        }

        // 6 · La palomita se dibuja de un trazo y se enciende.
        if (t >= g.palomita) {
            anillo.palomita = entrada.getInterpolation(t01(t, g.palomita, g.duracionPalomita))
            val enc = t01(t, g.palomita + g.duracionPalomita, 160)
            anillo.palomitaLuz = if (enc < 1f) enc else 1f - 0.6f * t01(t, g.palomita + g.duracionPalomita + 160, 300)
        }

        // 7 · «CONVENIOS» letra por letra, cada una con su destello.
        for ((i, l) in letras.withIndex()) {
            val desde = g.letra(i)
            if (t < desde) continue
            val p = t01(t, desde, g.caidaLetra)
            l.alpha = t01(t, desde, 120)
            l.translationY = -Gala.dpF(ctx, 26f) * (1f - resorte.getInterpolation(p))
            val chis = t01(t, desde + g.caidaLetra - 60, 220)
            l.setTextColor(if (chis in 0.01f..0.99f) luz else oro)
        }
        if (t >= g.sub) {
            val s = entrada.getInterpolation(t01(t, g.sub, 320))
            sub.alpha = s
            sub.translationY = Gala.dpF(ctx, 8f) * (1f - s)
        }

        // 8 · La cámara se mete por el centro del anillo.
        if (t >= g.vuelo) {
            val v = salida.getInterpolation(t01(t, g.vuelo, g.total - g.vuelo))
            val e = 1f + 6f * v
            camara.pivotX = polvo.cx.takeIf { it >= 0f } ?: (camara.width / 2f)
            camara.pivotY = polvo.cy.takeIf { it >= 0f } ?: (camara.height / 2f)
            camara.scaleX = e
            camara.scaleY = e
            camara.alpha = 1f - v
            raiz.background?.mutate()?.alpha = (255 * (1f - v)).toInt().coerceIn(0, 255)
        }
    }
}
