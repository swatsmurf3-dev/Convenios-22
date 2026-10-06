package mx.controla.convau

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.util.AttributeSet
import android.view.View
import androidx.core.content.ContextCompat
import kotlin.math.cos
import kotlin.math.sin

/**
 * Las partículas de «La ronda» (v449), en una sola vista que pinta
 * (CLAUDE.md §7): las motas de oro que flotan al centro, la chispa en
 * que se juntan y las chispas que salen disparadas al cerrarse el
 * anillo. Todo sale del tiempo [t] (ms) y del guion: sin estado propio,
 * así saltar o repetir un cuadro siempre dibuja lo mismo.
 *
 * Las posiciones son fijas por semilla (no aleatorias en cada cuadro) y
 * relativas al centro del anillo ([cx], [cy], que pone RondaAnimador).
 */
class RondaPolvo @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    var guion: IntroRonda.Guion = IntroRonda.COMPLETA
    var t = 0L
        set(v) { field = v; invalidate() }
    var cx = -1f
    var cy = -1f
    /** Radio del anillo en px (de donde salen las chispas). */
    var radioAnillo = 0f

    private val oro = ContextCompat.getColor(context, R.color.gala_oro)
    private val luz = ContextCompat.getColor(context, R.color.gala_oro_brillo)
    private val punto = Paint(Paint.ANTI_ALIAS_FLAG)
    private val halo = Paint(Paint.ANTI_ALIAS_FLAG)
    private val d = resources.displayMetrics.density

    private val MOTAS = 46
    private val CHISPAS = 36

    /** Un número fijo entre 0 y 1 para la semilla `n` (sin Random: siempre el mismo). */
    private fun azar(n: Int): Float {
        val x = sin(n * 12.9898 + 78.233) * 43758.5453
        return (x - Math.floor(x)).toFloat()
    }

    private fun suave(x: Float): Float = x * x * (3f - 2f * x)

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        if (width == 0 || height == 0) return
        val ox = if (cx >= 0f) cx else width / 2f
        val oy = if (cy >= 0f) cy else height / 2f
        val g = guion
        val lejos = maxOf(width, height) * 0.6f

        // 1 · Las motas: flotan desde lejos y se juntan en el centro.
        if (t < g.chispa + 120) {
            val p = suave((t - g.polvo).toFloat().div((g.chispa - g.polvo).coerceAtLeast(1)).coerceIn(0f, 1f))
            for (n in 0 until MOTAS) {
                val ang = azar(n) * 6.2832f
                val dist = lejos * (0.25f + 0.75f * azar(n + 100))
                // Cada una con su vuelta: se acercan girando un poco.
                val a = ang + 0.9f * p
                val r = dist * (1f - p)
                val x = ox + r * cos(a)
                val y = oy + r * sin(a)
                val tam = d * (1.2f + 2.2f * azar(n + 200))
                val alfa = (minOf(1f, t / 250f) * (0.35f + 0.65f * azar(n + 300))).coerceIn(0f, 1f)
                punto.color = if (n % 3 == 0) luz else oro
                punto.alpha = (255 * alfa).toInt()
                canvas.drawCircle(x, y, tam, punto)
            }
        }

        // 2 · La chispa: un punto de luz que crece y se apaga.
        if (t >= g.chispa - 80 && t < g.chispa + 520) {
            val k = ((t - (g.chispa - 80)).toFloat() / 600f).coerceIn(0f, 1f)
            val fuerza = if (k < 0.3f) k / 0.3f else 1f - (k - 0.3f) / 0.7f
            val rad = d * (8f + 40f * fuerza)
            halo.shader = RadialGradient(ox, oy, rad, intArrayOf(Gala.conAlfa(luz, 0xFF), Gala.conAlfa(luz, 0x66), Gala.conAlfa(luz, 0x00)),
                floatArrayOf(0f, 0.35f, 1f), Shader.TileMode.CLAMP)
            halo.alpha = (255 * fuerza.coerceIn(0f, 1f)).toInt()
            canvas.drawCircle(ox, oy, rad, halo)
        }

        // 3 · Las chispas del cierre: salen disparadas desde el anillo.
        val dt = t - g.cierre
        if (dt in 0..900) {
            val k = dt / 900f
            for (n in 0 until CHISPAS) {
                val ang = (n / CHISPAS.toFloat()) * 6.2832f + azar(n + 400) * 0.3f
                val vel = 0.55f + 0.9f * azar(n + 500)
                val r = radioAnillo + lejos * vel * (1f - (1f - k) * (1f - k))
                val x = ox + r * cos(ang)
                val y = oy + r * sin(ang)
                val tam = d * (1.5f + 2.5f * azar(n + 600)) * (1f - k * 0.7f)
                punto.color = if (n % 2 == 0) luz else oro
                punto.alpha = (255 * (1f - k)).toInt().coerceIn(0, 255)
                canvas.drawCircle(x, y, tam, punto)
            }
        }
    }
}
