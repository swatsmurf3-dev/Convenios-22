package mx.controla.convau

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RadialGradient
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.util.AttributeSet
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.core.content.ContextCompat
import kotlin.math.max

/**
 * ═══════════════════════════════════════════════════════════════════
 * LAS PIEZAS DE DIBUJO DE GALA (v433)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Geometría y dibujo (CLAUDE.md §1, excepción 2): el fondo con su luz y su
 * grano, el vidrio de las tarjetas, el grupo de renglones redondeado, la
 * joya de las iniciales, los siete puntos de la semana y un contenedor que
 * acomoda botones en renglones. Ninguna decide nada de la cartera: reciben
 * colores, medidas y booleanos ya resueltos.
 *
 * Una sola vista por pieza que dibuja en onDraw (los siete puntos son UNA
 * vista, no siete), para que una lista de mil clientes no cargue miles de
 * hijas (CLAUDE.md §7, Dibujo).
 */

// ── EL FONDO DE LA PANTALLA ─────────────────────────────────────────

/**
 * El fondo de Gala: casi negro cálido con una luz de oro arriba a la
 * derecha, una de jade muy tenue a la izquierda y un grano fino encima,
 * como el papel. Las dos luces son elipses (las del lienzo, con sus
 * mismas medidas en fracción de la pantalla); Android solo trae gradientes
 * circulares, así que se aplastan con una matriz.
 *
 * El grano es una tesela de 128 px de ruido gris con semilla fija: la
 * misma en cada arranque (y en las fotos de Paparazzi), al 4.7 %.
 */
class GalaFondo(
    ctx: Context,
    private val conGrano: Boolean = true,
    /** false = solo el fondo y el grano, sin las luces (una franja opaca encima de la lista). */
    private val conLuz: Boolean = true,
) : Drawable() {

    private val base = ContextCompat.getColor(ctx, R.color.gala_fondo)
    private val pBase = Paint()
    private val pOro = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pJade = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pGrano = Paint().apply { alpha = 12 }
    private val luzOro = Gala.tono(ctx, 0x33D9C08A)
    private val luzJade = Gala.tono(ctx, 0x147FC8B8)

    companion object {
        private var tesela: Bitmap? = null

        private fun tesela(): Bitmap {
            tesela?.let { return it }
            val lado = 128
            val px = IntArray(lado * lado)
            val azar = java.util.Random(20261005L)
            for (i in px.indices) {
                val v = azar.nextInt(256)
                px[i] = (0xFF shl 24) or (v shl 16) or (v shl 8) or v
            }
            val b = Bitmap.createBitmap(px, lado, lado, Bitmap.Config.ARGB_8888)
            tesela = b
            return b
        }
    }

    override fun onBoundsChange(bounds: Rect) {
        super.onBoundsChange(bounds)
        val w = bounds.width().toFloat()
        val h = bounds.height().toFloat()
        if (w <= 0f || h <= 0f) return
        pOro.shader = elipse(
            bounds.left + 0.90f * w, bounds.top - 0.08f * h, 1.20f * w, 0.45f * h,
            luzOro, 0.58f
        )
        pJade.shader = elipse(
            bounds.left - 0.12f * w, bounds.top + 0.50f * h, 0.90f * w, 0.40f * h,
            luzJade, 0.62f
        )
        if (conGrano) {
            try {
                pGrano.shader = BitmapShader(tesela(), Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)
            } catch (err: Throwable) {
                Traza.anota("GalaFondo.grano", err)
            }
        }
    }

    /** radial-gradient(rx ry at cx cy, color 0%, transparente fin). */
    private fun elipse(cx: Float, cy: Float, rx: Float, ry: Float, color: Int, fin: Float): Shader {
        val g = RadialGradient(
            cx, cy, max(1f, rx),
            intArrayOf(color, color and 0x00FFFFFF), floatArrayOf(0f, fin),
            Shader.TileMode.CLAMP
        )
        val m = Matrix()
        m.setScale(1f, ry / max(1f, rx), cx, cy)
        g.setLocalMatrix(m)
        return g
    }

    override fun draw(canvas: Canvas) {
        val b = bounds
        pBase.color = base
        canvas.drawRect(b, pBase)
        if (conLuz) {
            canvas.drawRect(b, pJade)
            canvas.drawRect(b, pOro)
        }
        if (conGrano && pGrano.shader != null) canvas.drawRect(b, pGrano)
    }

    override fun setAlpha(alpha: Int) {}
    override fun setColorFilter(colorFilter: ColorFilter?) {}
    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.OPAQUE
}

// ── EL GRUPO DE RENGLONES ───────────────────────────────────────────

/**
 * Los renglones de un grupo se leen como UNA tarjeta de vidrio: el primero
 * lleva las esquinas de arriba, el último las de abajo y entre renglón y
 * renglón una raya al 6 %. Cada renglón dibuja su pedazo; los bordes que no
 * le tocan se pintan fuera de su rectángulo y el recorte los quita.
 */
class GalaGrupo(
    ctx: Context,
    private val primera: Boolean,
    private val ultima: Boolean,
    private val opaco: Boolean = false,
    /**
     * v509 · Un renglón marcado (Gala.ACTUALIZADOS): el tinte de este color con
     * `alfaTinte` encima del vidrio y la barra sólida a la izquierda, recortados
     * con la misma forma. null = el vidrio de siempre.
     */
    marca: Int? = null,
    alfaTinte: Int = 0x2B,
) : Drawable() {

    private val radio = Gala.dpF(ctx, 20f)
    private val grueso = Gala.dpF(ctx, 1f)
    private val anchoBarra = Gala.dpF(ctx, 5f)
    private val pTinte = marca?.let { c -> Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL; color = Gala.conAlfa(c, alfaTinte) } }
    private val pBarra = marca?.let { c -> Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL; color = c } }
    private val caminoBarra = Path()
    private val pRelleno = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
        color = if (opaco) Gala.tono(ctx, 0xFFFFFFFF) else ContextCompat.getColor(ctx, R.color.gala_vidrio)
    }
    private val pBorde = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = grueso
        color = Gala.tono(ctx, 0x14FFFFFF)
    }
    private val pRaya = Paint().apply {
        style = Paint.Style.FILL
        color = ContextCompat.getColor(ctx, R.color.gala_separador)
    }
    private val camino = Path()
    private val caja = RectF()

    override fun draw(canvas: Canvas) {
        val b = bounds
        if (b.isEmpty) return
        canvas.save()
        canvas.clipRect(b)
        val m = grueso / 2f
        val sobra = grueso * 3f
        caja.set(
            b.left + m, if (primera) b.top + m else b.top - sobra,
            b.right - m, if (ultima) b.bottom - m else b.bottom + sobra
        )
        val ra = if (primera) radio else 0f
        val rb = if (ultima) radio else 0f
        camino.reset()
        camino.addRoundRect(caja, floatArrayOf(ra, ra, ra, ra, rb, rb, rb, rb), Path.Direction.CW)
        canvas.drawPath(camino, pRelleno)
        if (!opaco && pTinte != null && pBarra != null) {
            canvas.drawPath(camino, pTinte)
            // La barra con el corte del vidrio (las esquinas del grupo), suavizada: Path.op y no clipPath.
            caminoBarra.reset()
            caminoBarra.addRect(b.left.toFloat(), b.top.toFloat(), b.left + anchoBarra, b.bottom.toFloat(), Path.Direction.CW)
            caminoBarra.op(camino, Path.Op.INTERSECT)
            canvas.drawPath(caminoBarra, pBarra)
        }
        if (!opaco) {
            canvas.drawPath(camino, pBorde)
            if (!ultima) canvas.drawRect(b.left + grueso, b.bottom - grueso, b.right - grueso, b.bottom.toFloat(), pRaya)
        }
        canvas.restore()
    }

    override fun setAlpha(alpha: Int) {}
    override fun setColorFilter(colorFilter: ColorFilter?) {}
    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}

// ── VIDRIO Y JOYAS ──────────────────────────────────────────────────

object GalaPiezas {

    /**
     * Una tarjeta de vidrio con su borde y, si se toca, la onda en oro
     * tenue con la MISMA forma (CLAUDE.md §7: RippleDrawable con máscara de
     * la misma forma).
     */
    fun vidrio(
        ctx: Context,
        radioDp: Float,
        relleno: Int = ContextCompat.getColor(ctx, R.color.gala_vidrio),
        borde: Int = ContextCompat.getColor(ctx, R.color.gala_borde),
        conToque: Boolean = true,
        punteado: Boolean = false,
    ): Drawable {
        val r = Gala.dpF(ctx, radioDp)
        val forma = GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = r
            setColor(relleno)
            if (punteado) setStroke(Gala.dp(ctx, 1f), borde, Gala.dpF(ctx, 4f), Gala.dpF(ctx, 3f))
            else setStroke(Gala.dp(ctx, 1f), borde)
        }
        if (!conToque) return forma
        val mascara = GradientDrawable().apply { cornerRadius = r; setColor(Gala.tono(ctx, 0xFFFFFFFF)) }
        return RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x24D9C08A)), forma, mascara)
    }

    /** v558 · El botón secundario (gala_boton_quieto): el mismo vidrio, aparte del de las tarjetas. */
    fun boton(ctx: Context, radioDp: Float): Drawable =
        vidrio(ctx, radioDp, relleno = ContextCompat.getColor(ctx, R.color.gala_boton_quieto))

    /**
     * El vidrio de un renglón de lista, con su onda. v509 · Con `marca`, teñido
     * y con la barra de ese color a la izquierda (GalaGrupo).
     */
    fun renglon(ctx: Context, primera: Boolean, ultima: Boolean, marca: Int? = null, alfaTinte: Int = 0x2B): Drawable =
        RippleDrawable(
            ColorStateList.valueOf(Gala.tono(ctx, 0x1FFFFFFF)),
            GalaGrupo(ctx, primera, ultima, marca = marca, alfaTinte = alfaTinte),
            GalaGrupo(ctx, primera, ultima, opaco = true)
        )

    /** Un degradado vertical de oro, el del botón principal. */
    fun oro(ctx: Context, radioDp: Float): Drawable = GradientDrawable(
        GradientDrawable.Orientation.TOP_BOTTOM,
        intArrayOf(
            ContextCompat.getColor(ctx, R.color.gala_oro_boton_arriba),
            ContextCompat.getColor(ctx, R.color.gala_oro_boton_abajo)
        )
    ).apply { cornerRadius = Gala.dpF(ctx, radioDp) }

    /**
     * La JOYA: un círculo con el tono de la zona al 10 % y su borde al 53 %,
     * y las iniciales del mismo tono. «Sin zona» va con borde punteado.
     */
    fun joya(tv: TextView, color: Int, punteado: Boolean = false, alfaBorde: Int = 0x88) {
        val ctx = tv.context
        val d = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(if (punteado) 0 else Gala.conAlfa(color, 0x1A))
            if (punteado) setStroke(Gala.dp(ctx, 1f), Gala.conAlfa(color, 0xB3), Gala.dpF(ctx, 3f), Gala.dpF(ctx, 2.5f))
            else setStroke(Gala.dp(ctx, 1f), Gala.conAlfa(color, alfaBorde))
        }
        tv.background = d
        tv.setTextColor(color)
    }

    /** Las iniciales de un nombre: las dos primeras palabras (inicialesDe). */
    fun iniciales(nombre: String): String = inicialesDe(nombre)
}

// ── LA SEMANA DE MENSAJES ───────────────────────────────────────────

/**
 * Siete puntos: los últimos siete días, el de la derecha es hoy (con su
 * anillo de oro). Relleno de oro el día que se le escribió. En modo
 * `guia` dibuja las iniciales de los días encima de la columna de puntos
 * (la de hoy en oro), para la cabecera de un grupo.
 *
 * El significado viaja también en contentDescription («Le escribiste:
 * ayer, jueves»): el punto nunca va solo (CLAUDE.md §12).
 */
class GalaSemana @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    private var dias = BooleanArray(7)
    private var letras: List<String>? = null

    private val paso = Gala.dpF(context, 10f)
    private val diametro = Gala.dpF(context, 7f)
    private val pLleno = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
        color = ContextCompat.getColor(context, R.color.gala_oro)
    }
    private val pVacio = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = Gala.dpF(context, 1f)
        color = Gala.tono(context, 0x47FFFFFF)
    }
    private val pHoy = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = Gala.dpF(context, 1.5f)
        color = Gala.tono(context, 0xBFD9C08A)
    }
    private val pLetra = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        textSize = Gala.sp(context, 8.5f)
        typeface = Gala.sansSemi(context)
        color = ContextCompat.getColor(context, R.color.gala_apagado)
    }
    private val colorHoy = ContextCompat.getColor(context, R.color.gala_oro_claro)
    private val colorLetra = ContextCompat.getColor(context, R.color.gala_apagado)

    fun ponerDias(nuevos: BooleanArray, texto: String) {
        dias = if (nuevos.size == 7) nuevos else BooleanArray(7)
        letras = null
        contentDescription = texto
        invalidate()
    }

    fun ponerGuia(iniciales: List<String>) {
        letras = if (iniciales.size == 7) iniciales else null
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
        invalidate()
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val w = (paso * 7).toInt()
        val h = if (letras != null) Gala.dp(context, 12f) else Gala.dp(context, 10f)
        setMeasuredDimension(resolveSize(w, widthMeasureSpec), resolveSize(h, heightMeasureSpec))
    }

    override fun onDraw(canvas: Canvas) {
        val l = letras
        val x0 = (width - paso * 7) / 2f + paso / 2f
        if (l != null) {
            val y = height / 2f - (pLetra.descent() + pLetra.ascent()) / 2f
            for (i in 0 until 7) {
                pLetra.color = if (i == 6) colorHoy else colorLetra
                canvas.drawText(l[i], x0 + i * paso, y, pLetra)
            }
            return
        }
        val cy = height / 2f
        val r = diametro / 2f
        for (i in 0 until 7) {
            val cx = x0 + i * paso
            when {
                dias[i] -> canvas.drawCircle(cx, cy, r, pLleno)
                i == 6 -> canvas.drawCircle(cx, cy, r - pHoy.strokeWidth / 2f, pHoy)
                else -> canvas.drawCircle(cx, cy, r - pVacio.strokeWidth / 2f, pVacio)
            }
        }
    }
}

// ── BOTONES QUE SE ACOMODAN EN RENGLONES ────────────────────────────

/**
 * Acomoda a sus hijas de izquierda a derecha y pasa al siguiente renglón
 * cuando no caben (las zonas sin ubicar). Sin depender del FlowLayout
 * interno de Material.
 */
class GalaFlujo @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : ViewGroup(context, attrs) {

    var hueco = Gala.dp(context, 8f)

    /** v435 · Cada renglón centrado (los chips bajo el nombre de la ficha). */
    var centrado = false

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val ancho = MeasureSpec.getSize(widthMeasureSpec) - paddingLeft - paddingRight
        var x = 0
        var y = 0
        var altoRenglon = 0
        for (i in 0 until childCount) {
            val h = getChildAt(i)
            if (h.visibility == GONE) continue
            measureChild(h, MeasureSpec.makeMeasureSpec(max(0, ancho), MeasureSpec.AT_MOST), MeasureSpec.UNSPECIFIED)
            if (x > 0 && x + h.measuredWidth > ancho) {
                x = 0
                y += altoRenglon + hueco
                altoRenglon = 0
            }
            x += h.measuredWidth + hueco
            altoRenglon = max(altoRenglon, h.measuredHeight)
        }
        setMeasuredDimension(
            MeasureSpec.getSize(widthMeasureSpec),
            resolveSize(y + altoRenglon + paddingTop + paddingBottom, heightMeasureSpec)
        )
    }

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
        val ancho = r - l - paddingLeft - paddingRight
        // Primero se reparten en renglones; luego, si va centrado, cada
        // renglón se corre la mitad de lo que le sobra.
        val renglones = ArrayList<MutableList<View>>()
        var actual = ArrayList<View>()
        var x = 0
        for (i in 0 until childCount) {
            val h = getChildAt(i)
            if (h.visibility == GONE) continue
            if (x > 0 && x + h.measuredWidth > ancho) {
                renglones.add(actual)
                actual = ArrayList()
                x = 0
            }
            actual.add(h)
            x += h.measuredWidth + hueco
        }
        if (actual.isNotEmpty()) renglones.add(actual)
        var y = 0
        for (renglon in renglones) {
            val usado = renglon.sumOf { it.measuredWidth } + hueco * (renglon.size - 1)
            var xx = if (centrado) max(0, (ancho - usado) / 2) else 0
            var altoRenglon = 0
            for (h in renglon) {
                h.layout(paddingLeft + xx, paddingTop + y, paddingLeft + xx + h.measuredWidth, paddingTop + y + h.measuredHeight)
                xx += h.measuredWidth + hueco
                altoRenglon = max(altoRenglon, h.measuredHeight)
            }
            y += altoRenglon + hueco
        }
    }
}

// ── MOVIMIENTO ──────────────────────────────────────────────────────

/**
 * Las entradas del lienzo. Con las animaciones del teléfono apagadas
 * (accesibilidad), Android pone las duraciones en cero solo y todo
 * aparece en su sitio.
 */
object GalaMov {

    /** «subir»: entra subiendo y apareciendo. */
    fun subir(v: View, retrasoMs: Long = 0L, desdeDp: Float = 18f, duracionMs: Long = 560L) {
        v.animate().cancel()
        v.alpha = 0f
        v.translationY = Gala.dpF(v.context, desdeDp)
        v.animate().alpha(1f).translationY(0f)
            .setStartDelay(retrasoMs).setDuration(duracionMs)
            .setInterpolator(Gala.curvaEntrada()).start()
    }

    /** «entrar»: llega de la derecha (una lista que se abre). */
    fun entrarDeLado(v: View, retrasoMs: Long = 0L, desdeDp: Float = 40f, duracionMs: Long = 480L) {
        v.animate().cancel()
        v.alpha = 0f
        v.translationX = Gala.dpF(v.context, desdeDp)
        v.translationY = 0f
        v.animate().alpha(1f).translationX(0f)
            .setStartDelay(retrasoMs).setDuration(duracionMs)
            .setInterpolator(Gala.curvaEntrada()).start()
    }

    /** «aparecer»: solo opacidad. */
    fun aparecer(v: View, retrasoMs: Long = 0L, duracionMs: Long = 400L) {
        v.animate().cancel()
        v.alpha = 0f
        v.animate().alpha(1f).setStartDelay(retrasoMs).setDuration(duracionMs)
            .setInterpolator(Gala.curvaEntrada()).start()
    }

    /** «pop»: crece desde .6 con un rebote chico. Para lo que llega. */
    fun pop(v: View, retrasoMs: Long = 0L, duracionMs: Long = 520L) {
        v.animate().cancel()
        v.alpha = 0f
        v.scaleX = 0.6f
        v.scaleY = 0.6f
        v.animate().alpha(1f).scaleX(1f).scaleY(1f)
            .setStartDelay(retrasoMs).setDuration(duracionMs)
            .setInterpolator(Gala.curvaResorte()).start()
    }

    /** Deja la vista en su sitio, sin animación a medias (al reusarla). */
    fun quieta(v: View) {
        v.animate().cancel()
        v.alpha = 1f
        v.translationX = 0f
        v.translationY = 0f
        v.scaleX = 1f
        v.scaleY = 1f
    }
}

