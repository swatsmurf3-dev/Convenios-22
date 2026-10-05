package mx.controla.convau

import android.content.Context
import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.text.TextPaint
import android.text.style.MetricAffectingSpan
import android.util.AttributeSet
import android.view.View
import androidx.core.content.ContextCompat

/**
 * ═══════════════════════════════════════════════════════════════════
 * LAS PIEZAS DE DIBUJO DE HOY EN GALA (v434)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Geometría y dibujo (CLAUDE.md §1, excepción 2): el anillo de avance de
 * la tarjeta, la línea que une las paradas de la ruta y la letra cursiva
 * dentro de un título. No deciden nada: reciben la fracción, los bordes y
 * la fuente ya resueltos (HoyGala decide las cifras).
 */

/**
 * El ANILLO de la tarjeta: la pista al 8 %, el arco de oro con punta
 * redonda desde las doce, y un círculo punteado por dentro (el del
 * lienzo: r 38 y r 30 sobre 90). `avance` va de 0 a 1 y es lo que se
 * anima al entrar.
 */
class AnilloDiaGala @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    /** La fracción cobrada (0..1). */
    var fraccion: Float = 0f
        set(v) { field = v.coerceIn(0f, 1f); invalidate() }

    /** Cuánto del arco ya se dibujó (0..1): la animación de entrada. */
    var avance: Float = 1f
        set(v) { field = v.coerceIn(0f, 1f); invalidate() }

    private val grueso = Gala.dpF(context, 5f)
    private val pPista = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = grueso
        color = Gala.tono(context, 0x14FFFFFF)
    }
    private val pArco = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = grueso
        strokeCap = Paint.Cap.ROUND
        color = ContextCompat.getColor(context, R.color.gala_oro)
    }
    private val pPuntos = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = Gala.dpF(context, 1f)
        color = Gala.tono(context, 0x33D9C08A)
        pathEffect = DashPathEffect(floatArrayOf(Gala.dpF(context, 1f), Gala.dpF(context, 4f)), 0f)
    }
    private val caja = RectF()

    override fun onDraw(canvas: Canvas) {
        val lado = minOf(width, height).toFloat()
        if (lado <= 0f) return
        val cx = width / 2f
        val cy = height / 2f
        val r = lado * 38f / 90f
        canvas.drawCircle(cx, cy, r, pPista)
        canvas.drawCircle(cx, cy, lado * 30f / 90f, pPuntos)
        val barrido = 360f * fraccion * avance
        if (barrido > 0.5f) {
            caja.set(cx - r, cy - r, cx + r, cy + r)
            canvas.drawArc(caja, -90f, barrido, false, pArco)
        }
    }
}

/**
 * La LÍNEA DE PARADAS de la ruta del banco: un trazo punteado de oro que
 * baja por el centro de los anillos. Cada renglón dibuja su tramo: el
 * primero empieza en su anillo, el último termina en el suyo. `centroX` y
 * `centroY` son el centro del anillo dentro del renglón.
 */
class LineaParadasGala(
    ctx: Context,
    private val primera: Boolean,
    private val ultima: Boolean,
    private val centroX: Float,
    private val centroY: Float,
) : Drawable() {

    private val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = Gala.dpF(ctx, 2f)
        color = Gala.tono(ctx, 0x80D9C08A)
        pathEffect = DashPathEffect(floatArrayOf(Gala.dpF(ctx, 4f), Gala.dpF(ctx, 4f)), 0f)
    }

    override fun draw(canvas: Canvas) {
        val b = bounds
        if (b.isEmpty || (primera && ultima)) return
        val x = b.left + centroX
        val y0 = if (primera) b.top + centroY else b.top.toFloat()
        val y1 = if (ultima) b.top + centroY else b.bottom.toFloat()
        if (y1 > y0) canvas.drawLine(x, y0, x, y1, p)
    }

    override fun setAlpha(alpha: Int) {}
    override fun setColorFilter(colorFilter: ColorFilter?) {}
    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}

/**
 * Una fuente dentro de un texto («14 paradas, *en orden*»). TypefaceSpan
 * con un Typeface pide la API 28; esta sirve desde la 23.
 */
class FuenteSpanGala(private val fuente: Typeface, private val color: Int? = null) : MetricAffectingSpan() {
    override fun updateMeasureState(tp: TextPaint) { tp.typeface = fuente }
    override fun updateDrawState(tp: TextPaint) {
        tp.typeface = fuente
        color?.let { tp.color = it }
    }
}
