package mx.controla.convau

import android.content.Context
import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.SweepGradient
import android.graphics.drawable.Drawable

/**
 * ═══════════════════════════════════════════════════════════════════
 * LAS PIEZAS DE DIBUJO DE LA FICHA EN GALA (v435)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Geometría y dibujo (CLAUDE.md §1, excepción 2): el anillo de oro del
 * medallón, su fondo y el guilloché de la tarjeta del número. Reciben
 * medidas; no deciden nada del cliente.
 */

/** El anillo del medallón: un círculo de oro con degradado cónico (gira la vista que lo lleva). */
class AnilloMedallonGala(ctx: Context) : Drawable() {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val tonos = intArrayOf(Gala.tono(ctx, 0xFFF1E2B8), Gala.tono(ctx, 0xFF6E5A30), Gala.tono(ctx, 0xFFD9C08A), Gala.tono(ctx, 0xFF3E331F), Gala.tono(ctx, 0xFFF1E2B8))
    private var lado = -1

    override fun draw(canvas: Canvas) {
        val b = bounds
        if (b.isEmpty) return
        val cx = b.exactCenterX()
        val cy = b.exactCenterY()
        if (lado != b.width()) {
            lado = b.width()
            p.shader = SweepGradient(cx, cy,
                tonos,
                floatArrayOf(0f, 0.25f, 0.5f, 0.75f, 1f))
        }
        canvas.drawCircle(cx, cy, minOf(b.width(), b.height()) / 2f, p)
    }

    override fun setAlpha(alpha: Int) {}
    override fun setColorFilter(colorFilter: ColorFilter?) {}
    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}

/** El fondo del medallón: casi negro, con la luz arriba a la izquierda (35 %, 30 %). */
class FondoMedallonGala(ctx: Context) : Drawable() {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val luz = Gala.tono(ctx, 0xFF25211A)
    private val sombra = Gala.tono(ctx, 0xFF0E0D0B)
    private var lado = -1

    override fun draw(canvas: Canvas) {
        val b = bounds
        if (b.isEmpty) return
        if (lado != b.width()) {
            lado = b.width()
            p.shader = RadialGradient(b.left + b.width() * 0.35f, b.top + b.height() * 0.30f, b.width() * 0.75f,
                luz, sombra, Shader.TileMode.CLAMP)
        }
        canvas.drawCircle(b.exactCenterX(), b.exactCenterY(), minOf(b.width(), b.height()) / 2f, p)
    }

    override fun setAlpha(alpha: Int) {}
    override fun setColorFilter(colorFilter: ColorFilter?) {}
    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}

/**
 * El GUILLOCHÉ de la tarjeta del número: diez elipses finas de oro al 16 %
 * alrededor de un punto arriba a la derecha (las del lienzo, sobre 358×182),
 * como el fondo de un billete.
 */
class GuillocheGala(ctx: Context) : Drawable() {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = Gala.dpF(ctx, 0.7f)
        color = Gala.tono(ctx, 0x29D9C08A)
    }
    private val dp = Gala.dpF(ctx, 1f)
    private val caja = RectF()

    /** (rx, ry, giro) en dp del lienzo. */
    private val elipses = listOf(
        Triple(120f, 60f, 0f), Triple(104f, 50f, 0f), Triple(88f, 40f, 0f), Triple(72f, 30f, 0f), Triple(56f, 21f, 0f),
        Triple(120f, 60f, 28f), Triple(96f, 44f, 28f), Triple(72f, 30f, 28f),
        Triple(120f, 60f, -24f), Triple(90f, 40f, -24f),
    )

    override fun draw(canvas: Canvas) {
        val b = bounds
        if (b.isEmpty) return
        val cx = b.left + b.width() * (300f / 358f)
        val cy = b.top + b.height() * (40f / 182f)
        canvas.save()
        canvas.clipRect(b)
        for ((rx, ry, giro) in elipses) {
            canvas.save()
            canvas.rotate(giro, cx, cy)
            caja.set(cx - rx * dp, cy - ry * dp, cx + rx * dp, cy + ry * dp)
            canvas.drawOval(caja, p)
            canvas.restore()
        }
        canvas.restore()
    }

    override fun setAlpha(alpha: Int) {}
    override fun setColorFilter(colorFilter: ColorFilter?) {}
    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}
