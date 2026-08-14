package mx.controla.convau

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.util.AttributeSet
import android.view.View
import kotlin.math.ceil
import kotlin.math.max

/**
 * ═══════════════════════════════════════════════════════════════════
 * PuntosZonaView — la huella de una zona
 * ═══════════════════════════════════════════════════════════════════
 *
 * Un cuadrito por cliente, en cuadrícula, del color de su estado. Los
 * ya cobrados se apagan.
 *
 * ─────────────────────────────────────────────────────────────────
 * POR QUÉ ESTO Y NO OTRO NÚMERO
 * ─────────────────────────────────────────────────────────────────
 * El mosaico anterior decía "8" y una barra de avance. Dos zonas con
 * ocho pendientes se veían idénticas aunque una tuviera 8 de 9 —casi
 * terminada, un empujón— y la otra 8 de 30 —una jornada entera.
 *
 * Con los puntos, el tamaño del bloque ES el tamaño de la zona y el
 * color dice de qué está hecha: cuántos vencidos, cuántos de ruta,
 * cuánto se lleva cobrado. La zona tiene forma propia, y dos zonas ya
 * no se parecen. Se lee sin leer.
 *
 * ─────────────────────────────────────────────────────────────────
 * POR QUÉ UNA VISTA QUE SE DIBUJA SOLA
 * ─────────────────────────────────────────────────────────────────
 * Con 12 zonas de ~30 clientes serían 360 vistas hijas solo para
 * pintar cuadritos de 7dp. Aquí es UNA vista por zona que dibuja sus
 * puntos en onDraw: doce vistas en total, sin jerarquía que medir ni
 * reciclar.
 */
class PuntosZonaView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    private val pintura = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val caja = RectF()

    private val lado = dp(7f)
    private val hueco = dp(3f)
    private val redondeo = dp(2f)

    /** Color de cada cliente, en el orden que los mandó JS. */
    private var colores: IntArray = IntArray(0)

    /** Opacidad de cada cliente: los cobrados van apagados. */
    private var opacidades: IntArray = IntArray(0)

    private fun dp(v: Float) = v * resources.displayMetrics.density

    fun aplicar(nuevosColores: IntArray, nuevasOpacidades: IntArray) {
        colores = nuevosColores
        opacidades = nuevasOpacidades
        requestLayout()
        invalidate()
    }

    private fun porRenglon(ancho: Int): Int {
        val util = ancho - paddingLeft - paddingRight
        return max(1, ((util + hueco) / (lado + hueco)).toInt())
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val ancho = MeasureSpec.getSize(widthMeasureSpec)
        val cols = porRenglon(ancho)
        val filas = if (colores.isEmpty()) 0 else ceil(colores.size / cols.toFloat()).toInt()
        // El alto mínimo mantiene todos los mosaicos parejos aunque una
        // zona tenga tres clientes y otra treinta: una rejilla con
        // tarjetas de alturas distintas se ve rota, no informativa.
        val alto = max(
            dp(24f),
            paddingTop + filas * lado + max(0, filas - 1) * hueco + paddingBottom,
        )
        setMeasuredDimension(ancho, resolveSize(alto.toInt(), heightMeasureSpec))
    }

    override fun onDraw(canvas: Canvas) {
        if (colores.isEmpty()) return
        val cols = porRenglon(width)
        for (i in colores.indices) {
            val fila = i / cols
            val col = i % cols
            val x = paddingLeft + col * (lado + hueco)
            val y = paddingTop + fila * (lado + hueco)
            caja.set(x, y, x + lado, y + lado)
            pintura.color = colores[i]
            pintura.alpha = opacidades.getOrElse(i) { 255 }
            canvas.drawRoundRect(caja, redondeo, redondeo, pintura)
        }
    }
}
