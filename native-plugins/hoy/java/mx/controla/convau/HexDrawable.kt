package mx.controla.convau

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.LinearGradient
import android.graphics.Outline
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.Shader
import android.graphics.drawable.Drawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.view.View
import android.view.ViewOutlineProvider
import androidx.core.graphics.ColorUtils

/**
 * ═══════════════════════════════════════════════════════════════════
 * HexDrawable — el hexágono del panal
 * ═══════════════════════════════════════════════════════════════════
 *
 * En la web el panal se hace con `clip-path: polygon(...)`. Android no
 * tiene eso, así que el hexágono se dibuja a mano: un Path de seis
 * puntos con los mismos porcentajes del diseño —50% 0, 100% 26%,
 * 100% 74%, 50% 100%, 0 74%, 0 26%— para que la silueta coincida.
 *
 * Va como FONDO de un LinearLayout corriente. Así la celda conserva la
 * tipografía real, el recorte con puntos suspensivos y el TalkBack;
 * solo la silueta es a mano.
 *
 * ─────────────────────────────────────────────────────────────────
 * LO QUE UN NAVEGADOR NO PUEDE HACER
 * ─────────────────────────────────────────────────────────────────
 * La primera versión era un calco del HTML —relleno plano, borde
 * plano— y por eso se veía plana. Estas tres cosas solo existen en
 * nativo y son la diferencia entre maqueta y aplicación:
 *
 *   1. DEGRADADO EN EL RELLENO. Un shader vertical del color de
 *      estado, más claro arriba que abajo. La celda se lee como una
 *      pieza iluminada desde arriba y no como una mancha.
 *
 *   2. ONDA RECORTADA A LA SILUETA. fondoDeCelda() devuelve un
 *      RippleDrawable con este mismo hexágono de máscara: al tocar, la
 *      onda nace bajo el dedo y muere en los seis lados. Una onda
 *      rectangular sobre una celda hexagonal es justo lo que delata a
 *      una app portada de la web.
 *
 *   3. CONTORNO PARA LA SOMBRA. aplicarContorno() le entrega al
 *      sistema la silueta real, y la elevación proyecta una sombra
 *      HEXAGONAL. CSS proyecta la sombra de la caja, no del recorte.
 */
class HexDrawable : Drawable() {

    private val pinturaRelleno = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
    }
    private val pinturaBorde = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeJoin = Paint.Join.ROUND
    }

    /** Público: lo necesita el ViewOutlineProvider para la sombra. */
    val camino = Path()

    var colorRelleno: Int = Color.TRANSPARENT
        set(v) { field = v; rehacer(); invalidateSelf() }

    /**
     * Segundo color del degradado. Transparente = relleno plano, que es
     * lo que quiere la máscara de la onda. Así no hay caso especial.
     */
    var colorRellenoAbajo: Int = Color.TRANSPARENT
        set(v) { field = v; rehacer(); invalidateSelf() }

    var colorBorde: Int = Color.TRANSPARENT
        set(v) { field = v; pinturaBorde.color = v; invalidateSelf() }

    var grosorBorde: Float = 0f
        set(v) { field = v; pinturaBorde.strokeWidth = v; rehacer(); invalidateSelf() }

    /**
     * Cuánto del recuadro ocupa el hexágono, de 0 a 1, medido desde el
     * centro.
     *
     * ═══ ES LO QUE HACE QUE EL PANAL SE VEA VIVO ═══
     * Con todas las celdas del mismo tamaño, treinta hexágonos son
     * treinta hexágonos: una retícula perfecta y monótona donde un
     * cliente de $640 se ve igual que uno de $290. Escalando por monto,
     * la deuda grande ocupa más y el ojo la encuentra sola, antes de
     * leer una cifra.
     *
     * El RECUADRO no cambia —sigue midiendo 84×94dp—, así que la
     * teselación no se entera: los huecos que aparecen alrededor de las
     * celdas chicas son los que le dan al panal su aire orgánico, de
     * cosa crecida y no dibujada.
     */
    var escala: Float = 1f
        set(v) { field = v.coerceIn(0.4f, 1f); rehacer(); invalidateSelf() }

    override fun onBoundsChange(bounds: Rect) {
        super.onBoundsChange(bounds)
        rehacer()
    }

    private fun rehacer() {
        val b = bounds
        if (b.isEmpty) return
        val m = grosorBorde / 2f
        // El hexágono se encoge desde el CENTRO del recuadro, no desde
        // una esquina: si se encogiera desde arriba a la izquierda, las
        // celdas chicas se descolgarían de la teselación y el panal se
        // vería roto en vez de irregular.
        val anTotal = b.width() - grosorBorde
        val alTotal = b.height() - grosorBorde
        val an = anTotal * escala
        val al = alTotal * escala
        val x0 = b.left + m + (anTotal - an) / 2f
        val y0 = b.top + m + (alTotal - al) / 2f

        camino.reset()
        camino.moveTo(x0 + an * 0.5f, y0)
        camino.lineTo(x0 + an, y0 + al * 0.26f)
        camino.lineTo(x0 + an, y0 + al * 0.74f)
        camino.lineTo(x0 + an * 0.5f, y0 + al)
        camino.lineTo(x0, y0 + al * 0.74f)
        camino.lineTo(x0, y0 + al * 0.26f)
        camino.close()

        // El degradado se arma con los límites reales y se rehace en
        // cada cambio de tamaño: un shader con coordenadas viejas se
        // estira mal al rotar el teléfono.
        pinturaRelleno.color = colorRelleno
        pinturaRelleno.shader = if (Color.alpha(colorRellenoAbajo) > 0) {
            LinearGradient(
                0f, b.top.toFloat(), 0f, b.bottom.toFloat(),
                colorRelleno, colorRellenoAbajo, Shader.TileMode.CLAMP,
            )
        } else {
            null
        }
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

    @Deprecated("Lo exige la clase base Drawable; el sistema ya no lo consulta.")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT

    companion object {

        /**
         * Fondo completo de una celda: hexágono con degradado y borde,
         * más la onda de pulsación recortada a la misma silueta.
         */
        fun fondoDeCelda(
            ctx: Context,
            color: Int,
            cobrado: Boolean,
            escalaCelda: Float = 1f,
        ): RippleDrawable {
            val densidad = ctx.resources.displayMetrics.density

            val cuerpo = HexDrawable().apply {
                escala = escalaCelda
                // El borde engorda con la celda: una celda grande con
                // borde fino se ve desinflada al lado de una chica.
                grosorBorde = (0.9f + 0.7f * escalaCelda) * densidad
                colorRelleno = ColorUtils.setAlphaComponent(color, if (cobrado) 26 else 54)
                colorRellenoAbajo = ColorUtils.setAlphaComponent(color, if (cobrado) 10 else 20)
                colorBorde = ColorUtils.setAlphaComponent(color, if (cobrado) 70 else 190)
            }

            // La máscara solo aporta su canal alfa: el color da igual,
            // lo que importa es la forma. Por eso va plana.
            // La máscara lleva la MISMA escala: si no, la onda se
            // desbordaría por fuera del hexágono chico y se vería un
            // fantasma rectangular alrededor.
            val mascara = HexDrawable().apply {
                escala = escalaCelda
                colorRelleno = Color.WHITE
            }

            return RippleDrawable(
                ColorStateList.valueOf(ColorUtils.setAlphaComponent(color, 110)),
                cuerpo,
                mascara,
            )
        }

        /**
         * Entrega al sistema la silueta hexagonal para que la elevación
         * proyecte una sombra con esa forma.
         *
         * Envuelto en try/catch porque el contorno solo admite caminos
         * convexos y lo comprueba AL DIBUJAR, no al asignarlo: un fallo
         * ahí sería un cierre inesperado en plena calle. Si algo saliera
         * mal, la celda se queda sin sombra y nada más.
         */
        fun aplicarContorno(vista: View, elevacionDp: Float) {
            vista.outlineProvider = object : ViewOutlineProvider() {
                override fun getOutline(v: View, outline: Outline) {
                    val fondo = v.background
                    val hex: HexDrawable? = when (fondo) {
                        is RippleDrawable -> (0 until fondo.numberOfLayers)
                            .map { fondo.getDrawable(it) }
                            .filterIsInstance<HexDrawable>()
                            .firstOrNull()
                        is HexDrawable -> fondo
                        else -> null
                    }
                    if (hex == null || hex.camino.isEmpty) return
                    try {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                            outline.setPath(hex.camino)
                        } else {
                            @Suppress("DEPRECATION")
                            outline.setConvexPath(hex.camino)
                        }
                    } catch (e: Throwable) {
                        // Sin contorno: sin sombra, pero sin cerrarse.
                    }
                }
            }
            vista.elevation = elevacionDp * vista.resources.displayMetrics.density
        }
    }
}
