package mx.controla.convau

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.drawable.Drawable

/**
 * ═══════════════════════════════════════════════════════════════════
 * HexDrawable — el hexágono del panal
 * ═══════════════════════════════════════════════════════════════════
 *
 * En la web el panal se hace con `clip-path: polygon(...)`. Android no
 * tiene eso, así que el hexágono se dibuja: un Path de seis puntos con
 * relleno y borde opcional.
 *
 * Se hace como Drawable y no como View a propósito. Puesto de fondo en
 * un LinearLayout normal, la CELDA sigue siendo una vista corriente con
 * TextViews adentro: conserva la tipografía real, el ellipsize, el
 * TalkBack y el estado de pulsación. Solo la silueta es a mano. Un
 * View que se dibujara entero por su cuenta tendría que reimplementar
 * todo eso peor.
 *
 * Los seis puntos son los mismos porcentajes del diseño —50% 0,
 * 100% 26%, 100% 74%, 50% 100%, 0 74%, 0 26%— para que la silueta
 * coincida exactamente con la maqueta.
 *
 * El borde se dibuja HACIA ADENTRO (inset de medio grosor). Sin eso
 * media línea queda fuera de los límites y las celdas vecinas se la
 * comen al solaparse.
 */
class HexDrawable : Drawable() {

    private val pinturaRelleno = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
    }
    private val pinturaBorde = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeJoin = Paint.Join.ROUND
    }
    private val camino = Path()

    var colorRelleno: Int = Color.TRANSPARENT
        set(v) { field = v; pinturaRelleno.color = v; invalidateSelf() }

    var colorBorde: Int = Color.TRANSPARENT
        set(v) { field = v; pinturaBorde.color = v; invalidateSelf() }

    var grosorBorde: Float = 0f
        set(v) { field = v; pinturaBorde.strokeWidth = v; rehacer(); invalidateSelf() }

    override fun onBoundsChange(bounds: Rect) {
        super.onBoundsChange(bounds)
        rehacer()
    }

    private fun rehacer() {
        val b = bounds
        if (b.isEmpty) return
        val m = grosorBorde / 2f
        val x0 = b.left + m
        val y0 = b.top + m
        val an = b.width() - grosorBorde
        val al = b.height() - grosorBorde

        camino.reset()
        camino.moveTo(x0 + an * 0.5f, y0)
        camino.lineTo(x0 + an, y0 + al * 0.26f)
        camino.lineTo(x0 + an, y0 + al * 0.74f)
        camino.lineTo(x0 + an * 0.5f, y0 + al)
        camino.lineTo(x0, y0 + al * 0.74f)
        camino.lineTo(x0, y0 + al * 0.26f)
        camino.close()
    }

    override fun draw(canvas: Canvas) {
        if (bounds.isEmpty) return
        if (Color.alpha(colorRelleno) > 0) canvas.drawPath(camino, pinturaRelleno)
        if (grosorBorde > 0f && Color.alpha(colorBorde) > 0) {
            canvas.drawPath(camino, pinturaBorde)
        }
    }

    override fun setAlpha(alpha: Int) {
        pinturaRelleno.alpha = alpha
        pinturaBorde.alpha = alpha
        invalidateSelf()
    }

    override fun setColorFilter(colorFilter: ColorFilter?) {
        pinturaRelleno.colorFilter = colorFilter
        pinturaBorde.colorFilter = colorFilter
        invalidateSelf()
    }

    @Deprecated("Lo exige la clase base Drawable; el sistema ya no lo usa para decidir nada.")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}
