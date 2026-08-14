package mx.controla.convau

import android.content.Context
import android.util.AttributeSet
import android.view.View
import android.view.ViewGroup
import kotlin.math.ceil
import kotlin.math.max

/**
 * ═══════════════════════════════════════════════════════════════════
 * PanalLayout — la teselación
 * ═══════════════════════════════════════════════════════════════════
 *
 * Coloca a sus hijos en panal: renglones alternos, los impares corridos
 * medio hexágono, y encajados hacia arriba para que no quede aire entre
 * ellos.
 *
 * LA CUENTA
 * Los hexágonos son de punta arriba, con los hombros al 26% y al 74%
 * del alto. Al encajar un renglón contra el de arriba, el traslape es
 * justo ese 26%, así que el paso vertical es 0.74 del alto — no el alto
 * completo. Ahí está la densidad del panal: cada renglón cuesta 70dp en
 * vez de 94dp.
 *
 * Renglón par: `columnas` celdas. Renglón impar: una menos, corrida
 * medio paso. Es la teselación clásica y garantiza que nada se salga
 * por el borde derecho, que es lo que pasa si se intenta meter la misma
 * cantidad en los dos.
 *
 * POR QUÉ UN ViewGroup Y NO UN LayoutManager
 * Un LayoutManager de RecyclerView recicla, y con 30 celdas por zona el
 * reciclaje no compra nada y cuesta varios cientos de líneas que no se
 * pueden verificar sin compilar. Todo el panal viaja como UNA fila del
 * RecyclerView de Hoy, así que el reciclaje sigue existiendo donde
 * importa: entre zonas.
 */
class PanalLayout @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : ViewGroup(context, attrs) {

    /** Traslape vertical: los hombros del hexágono están al 26%. */
    private val factorPaso = 0.74f

    var anchoCelda: Int = dp(84)
    var altoCelda: Int = dp(94)
    /** Aire horizontal entre celdas. En vertical no hay: encajan. */
    var separacion: Int = dp(3)

    private var columnas: Int = 1

    private fun dp(v: Int): Int =
        (v * resources.displayMetrics.density).toInt()

    /** Cuántas celdas caben en el renglón `fila` (0 = el primero). */
    private fun celdasEn(fila: Int): Int =
        if (fila % 2 == 0) columnas else max(1, columnas - 1)

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val anchoDisp = MeasureSpec.getSize(widthMeasureSpec) - paddingLeft - paddingRight
        val paso = anchoCelda + separacion
        columnas = max(1, (anchoDisp + separacion) / paso)

        val specAncho = MeasureSpec.makeMeasureSpec(anchoCelda, MeasureSpec.EXACTLY)
        val specAlto = MeasureSpec.makeMeasureSpec(altoCelda, MeasureSpec.EXACTLY)
        for (i in 0 until childCount) {
            val h = getChildAt(i)
            if (h.visibility != View.GONE) h.measure(specAncho, specAlto)
        }

        // Cuántos renglones se llenan con los hijos visibles.
        var quedan = (0 until childCount).count { getChildAt(it).visibility != View.GONE }
        var filas = 0
        while (quedan > 0) {
            quedan -= celdasEn(filas)
            filas++
        }

        val pasoY = (altoCelda * factorPaso).toInt()
        val alto = if (filas == 0) 0
        else paddingTop + (filas - 1) * pasoY + altoCelda + paddingBottom

        setMeasuredDimension(
            MeasureSpec.getSize(widthMeasureSpec),
            resolveSize(alto, heightMeasureSpec),
        )
    }

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
        val paso = anchoCelda + separacion
        val pasoY = (altoCelda * factorPaso).toInt()

        var fila = 0
        var col = 0
        for (i in 0 until childCount) {
            val h = getChildAt(i)
            if (h.visibility == View.GONE) continue

            if (col >= celdasEn(fila)) {
                fila++
                col = 0
            }

            // El renglón impar arranca medio paso a la derecha: eso es
            // lo que hace que las celdas encajen en los huecos del
            // renglón de arriba en vez de apilarse en columnas.
            val corrimiento = if (fila % 2 == 0) 0 else paso / 2
            val x = paddingLeft + corrimiento + col * paso
            val y = paddingTop + fila * pasoY

            h.layout(x, y, x + anchoCelda, y + altoCelda)
            col++
        }
    }

    /** Alto que ocuparía este panal con `n` celdas, sin tener que medirlo. */
    fun altoPara(n: Int, anchoDisponible: Int): Int {
        val paso = anchoCelda + separacion
        val cols = max(1, (anchoDisponible + separacion) / paso)
        if (n <= 0) return 0
        val porPar = cols
        val porImpar = max(1, cols - 1)
        var quedan = n
        var filas = 0
        while (quedan > 0) {
            quedan -= if (filas % 2 == 0) porPar else porImpar
            filas++
        }
        val pasoY = ceil(altoCelda * factorPaso.toDouble()).toInt()
        return (filas - 1) * pasoY + altoCelda
    }
}
