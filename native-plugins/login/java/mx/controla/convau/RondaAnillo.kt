package mx.controla.convau

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PathMeasure
import android.graphics.RectF
import android.util.AttributeSet
import android.view.View
import androidx.core.content.ContextCompat

/**
 * El anillo de 12 pagos de «La ronda» (v448; v449 con espiral, estela,
 * giro y la palomita que se dibuja): el ícono «El avance» en grande. Una
 * sola vista que dibuja todo (CLAUDE.md §7: una vista que pinta, no
 * muchas hijas). Geometría y dibujo: Kotlin presenta (CLAUDE.md §1).
 *
 *  · [llegada] de 0 a 1 por pago: llega girando desde fuera (espiral) y
 *    deja dos estelas que se apagan.
 *  · [destello] los lleva al oro encendido (el cierre).
 *  · [brillo] de 0 a 1: una luz que recorre el anillo una vez (el giro);
 *    el giro mismo es la rotación de la vista.
 *  · [palomita] de 0 a 1: se dibuja de un trazo; [palomitaLuz] la enciende.
 */
class RondaAnillo @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    /** De 0 (no ha llegado) a 1 (en su lugar), por pago, empezando a las 12. */
    val llegada = FloatArray(12)

    var destello = 0f
        set(v) { field = v; invalidate() }
    var brillo = -1f
        set(v) { field = v; invalidate() }
    var palomita = 0f
        set(v) { field = v; invalidate() }
    var palomitaLuz = 0f
        set(v) { field = v; invalidate() }

    private val oro = ContextCompat.getColor(context, R.color.gala_oro)
    private val encendido = ContextCompat.getColor(context, R.color.gala_oro_brillo)
    private val claro = ContextCompat.getColor(context, R.color.gala_oro_claro)
    private val pincel = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.BUTT
    }
    private val trazo = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val caja = RectF()
    private val camino = Path()
    private val parte = Path()
    private var medida: PathMeasure? = null
    private var ladoMedido = 0f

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

    /** Un segmento con su llegada `p` (1 = en su lugar): radio y ángulo de la espiral. */
    private fun segmento(canvas: Canvas, i: Int, p: Float, cx: Float, cy: Float, r: Float, color: Int, alfa: Float) {
        if (p <= 0f || alfa <= 0f) return
        val falta = 1f - p
        val rr = r * (1f + 1.5f * falta)
        val giro = -140f * falta
        caja.set(cx - rr, cy - rr, cx + rr, cy + rr)
        pincel.color = color
        pincel.alpha = (255 * alfa * p.coerceAtLeast(0.15f)).toInt().coerceIn(0, 255)
        canvas.drawArc(caja, -90f + i * 30f + 2.5f + giro, 25f, false, pincel)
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
            val base = if (i == 11) encendido else oro
            // La luz del giro: el segmento por el que pasa se enciende.
            val luz = if (brillo in 0f..1f) {
                val ang = (i * 30f + 15f) / 360f
                val d = Math.abs(ang - brillo).let { minOf(it, 1f - it) }
                (1f - d / 0.12f).coerceIn(0f, 1f)
            } else 0f
            val color = mezcla(base, encendido, maxOf(destello, luz))
            if (p < 1f) {
                // Las estelas: dos fantasmas un poco atrás en la espiral.
                segmento(canvas, i, p - 0.18f, cx, cy, r, color, 0.25f)
                segmento(canvas, i, p - 0.09f, cx, cy, r, color, 0.45f)
            }
            segmento(canvas, i, p, cx, cy, r, color, 1f)
        }
        if (palomita > 0f) dibujarPalomita(canvas, lado, cx, cy)
    }

    /** La palomita del ícono (M5 12.5 l4.5 4.5 L19 7.5 en 24), dibujada hasta [palomita]. */
    private fun dibujarPalomita(canvas: Canvas, lado: Float, cx: Float, cy: Float) {
        val tam = lado * 0.47f
        if (medida == null || ladoMedido != lado) {
            val s = tam / 24f
            val x0 = cx - tam / 2f
            val y0 = cy - tam / 2f
            camino.reset()
            camino.moveTo(x0 + 5f * s, y0 + 12.5f * s)
            camino.lineTo(x0 + 9.5f * s, y0 + 17f * s)
            camino.lineTo(x0 + 19f * s, y0 + 7.5f * s)
            medida = PathMeasure(camino, false)
            ladoMedido = lado
        }
        val m = medida ?: return
        parte.reset()
        m.getSegment(0f, m.length * palomita.coerceIn(0f, 1f), parte, true)
        trazo.strokeWidth = tam / 24f * 2.6f
        trazo.color = mezcla(claro, encendido, palomitaLuz)
        canvas.drawPath(parte, trazo)
    }
}
