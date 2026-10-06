package mx.controla.convau

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.util.AttributeSet
import android.view.View
import androidx.core.content.ContextCompat

/**
 * El anillo de 12 pagos de «La ronda» (v448): el ícono «El avance» en
 * grande. Una sola vista que dibuja los 12 segmentos (CLAUDE.md §7: una
 * vista que pinta, no doce hijas). Cada pago llega de 0 a 1 con
 * [llegada]: aparece y encoge de 1.6 a su lugar. [destello] los lleva al
 * oro encendido cuando el anillo se cierra. Geometría y dibujo: Kotlin
 * presenta (CLAUDE.md §1).
 */
class RondaAnillo @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    /** De 0 (no ha caído) a 1 (en su lugar), por pago, empezando a las 12. */
    val llegada = FloatArray(12)

    /** 0 = oro; 1 = todo el anillo encendido (el cierre). */
    var destello = 0f
        set(v) { field = v; invalidate() }

    private val oro = ContextCompat.getColor(context, R.color.gala_oro)
    private val encendido = ContextCompat.getColor(context, R.color.gala_oro_brillo)
    private val pincel = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.BUTT
    }
    private val caja = RectF()

    fun poner(i: Int, v: Float) {
        if (i !in 0..11) return
        llegada[i] = v.coerceIn(0f, 1f)
        invalidate()
    }

    fun todos(v: Float) {
        llegada.fill(v.coerceIn(0f, 1f))
        invalidate()
    }

    private fun mezcla(a: Int, b: Int, t: Float): Int {
        val u = t.coerceIn(0f, 1f)
        fun c(sh: Int) = (((a shr sh) and 0xFF) + ((((b shr sh) and 0xFF) - ((a shr sh) and 0xFF)) * u)).toInt()
        return (0xFF shl 24) or (c(16) shl 16) or (c(8) shl 8) or c(0)
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val lado = minOf(width, height).toFloat()
        if (lado <= 0f) return
        val grosor = lado * 0.07f
        val r = lado / 2f - grosor * 2f
        val cx = width / 2f
        val cy = height / 2f
        pincel.strokeWidth = grosor
        for (i in 0 until 12) {
            val p = llegada[i]
            if (p <= 0f) continue
            // Cae de 1.6 veces su radio a su lugar.
            val esc = 1.6f - 0.6f * p
            val rr = r * esc
            caja.set(cx - rr, cy - rr, cx + rr, cy + rr)
            val base = if (i == 11) encendido else oro
            pincel.color = mezcla(base, encendido, destello)
            pincel.alpha = (255 * p).toInt().coerceIn(0, 255)
            canvas.drawArc(caja, -90f + i * 30f + 2.5f, 25f, false, pincel)
        }
    }
}
