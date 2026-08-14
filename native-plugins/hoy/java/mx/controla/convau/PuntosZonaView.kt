package mx.controla.convau

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.util.AttributeSet
import android.view.View
import kotlin.math.max

/**
 * ═══════════════════════════════════════════════════════════════════
 * PuntosZonaView — el panal en miniatura de una zona
 * ═══════════════════════════════════════════════════════════════════
 *
 * Un hexágono diminuto por cliente, del color de su estado, teselado
 * igual que el panal grande. El mosaico de zona se convierte en una
 * VISTA PREVIA LITERAL de lo que se abre al tocarlo.
 *
 * (Dibujaba cuadritos; ahora hexágonos, para que las dos escalas sean
 * la misma figura. El nombre de la clase se conservó a propósito: está
 * citado en hy_fila_zona_tile.xml y renombrarlo solo añade una pieza
 * más que puede no compilar.)
 *
 * ─────────────────────────────────────────────────────────────────
 * POR QUÉ ESTO Y NO OTRO NÚMERO
 * ─────────────────────────────────────────────────────────────────
 * El mosaico decía "8" y una barra. Dos zonas con ocho pendientes se
 * veían idénticas aunque una fuera 8 de 9 —un empujón— y la otra 8 de
 * 30 —una jornada entera.
 *
 * Aquí el tamaño del bloque ES el tamaño de la zona, y el color dice
 * de qué está hecha: cuántos vencidos, cuántos de ruta, cuánto va
 * cobrado. Dos zonas dejan de parecerse. Se lee sin leer.
 *
 * ─────────────────────────────────────────────────────────────────
 * SE RECORTA, Y SE RECORTA A PROPÓSITO
 * ─────────────────────────────────────────────────────────────────
 * Con el nombre de la colonia ocupando dos renglones, en el mosaico
 * caben unas cinco filas. Una zona de 40 clientes no entra entera.
 *
 * Se dibuja lo que cabe y se corta. No se miente por eso: la cifra
 * exacta —"21 de 30"— está en el mismo mosaico, en texto. El panal no
 * es un contador, es una TEXTURA: dice de qué está hecha la zona, y
 * para eso cinco filas bastan.
 *
 * ─────────────────────────────────────────────────────────────────
 * POR QUÉ UNA VISTA QUE SE DIBUJA SOLA
 * ─────────────────────────────────────────────────────────────────
 * Con 12 zonas de ~30 clientes serían 360 vistas hijas solo para
 * pintar hexágonos de 8dp. Aquí es UNA vista por zona que los dibuja
 * en onDraw: doce en total, sin jerarquía que medir ni reciclar.
 */
class PuntosZonaView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    private val pintura = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val camino = Path()

    private val anchoCelda = dp(8f)
    private val altoCelda = dp(9f)
    private val hueco = dp(1.5f)

    /** Traslape vertical: los hombros del hexágono van al 26%, igual que el grande. */
    private val factorPaso = 0.74f

    /** Cuántas filas caben antes de recortar. */
    private val filasMax = 5

    private var colores: IntArray = IntArray(0)
    private var opacidades: IntArray = IntArray(0)

    private fun dp(v: Float) = v * resources.displayMetrics.density

    fun aplicar(nuevosColores: IntArray, nuevasOpacidades: IntArray) {
        colores = nuevosColores
        opacidades = nuevasOpacidades
        requestLayout()
        invalidate()
    }

    /** Celdas por fila. Las impares llevan una menos, corridas medio paso. */
    private fun porFila(ancho: Int, fila: Int): Int {
        val util = ancho - paddingLeft - paddingRight
        val paso = anchoCelda + hueco
        val cols = max(1, ((util + hueco) / paso).toInt())
        return if (fila % 2 == 0) cols else max(1, cols - 1)
    }

    /** Cuántas filas ocuparían `n` celdas, con el tope ya aplicado. */
    private fun filasPara(n: Int, ancho: Int): Int {
        var quedan = n
        var filas = 0
        while (quedan > 0 && filas < filasMax) {
            quedan -= porFila(ancho, filas)
            filas++
        }
        return filas
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val ancho = MeasureSpec.getSize(widthMeasureSpec)
        val filas = if (colores.isEmpty()) 0 else filasPara(colores.size, ancho)
        val pasoY = altoCelda * factorPaso
        // El alto mínimo mantiene todos los mosaicos parejos aunque una
        // zona tenga tres clientes y otra treinta: una rejilla con
        // tarjetas de alturas distintas se ve rota, no informativa.
        val alto = max(
            dp(26f),
            paddingTop + (if (filas == 0) 0f else (filas - 1) * pasoY + altoCelda) + paddingBottom,
        )
        setMeasuredDimension(ancho, resolveSize(alto.toInt(), heightMeasureSpec))
    }

    private fun hexagonoEn(x: Float, y: Float) {
        camino.reset()
        camino.moveTo(x + anchoCelda * 0.5f, y)
        camino.lineTo(x + anchoCelda, y + altoCelda * 0.26f)
        camino.lineTo(x + anchoCelda, y + altoCelda * 0.74f)
        camino.lineTo(x + anchoCelda * 0.5f, y + altoCelda)
        camino.lineTo(x, y + altoCelda * 0.74f)
        camino.lineTo(x, y + altoCelda * 0.26f)
        camino.close()
    }

    override fun onDraw(canvas: Canvas) {
        if (colores.isEmpty()) return
        val paso = anchoCelda + hueco
        val pasoY = altoCelda * factorPaso
        var i = 0
        var fila = 0
        while (i < colores.size && fila < filasMax) {
            val enFila = porFila(width, fila)
            val corrimiento = if (fila % 2 == 0) 0f else paso / 2f
            var k = 0
            while (k < enFila && i < colores.size) {
                val x = paddingLeft + corrimiento + k * paso
                val y = paddingTop + fila * pasoY
                hexagonoEn(x, y)
                pintura.color = colores[i]
                pintura.alpha = opacidades.getOrElse(i) { 255 }
                canvas.drawPath(camino, pintura)
                k++
                i++
            }
            fila++
        }
    }
}
