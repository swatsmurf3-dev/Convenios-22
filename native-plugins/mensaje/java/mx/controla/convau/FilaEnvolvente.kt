package mx.controla.convau

import android.content.Context
import android.view.View
import android.view.ViewGroup
import kotlin.math.max

/**
 * FILA QUE ENVUELVE — el contenedor de chips del rediseño.
 *
 * POR QUÉ EXISTE: los chips estaban en un HorizontalScrollView, en una
 * sola fila que se deslizaba con el pulgar. Sobre el papel se recorre
 * igual de bien; en la calle no. Lo que se pierde es que EXISTEN: con
 * cinco alternativas y etiquetas largas, la cuarta y la quinta quedan
 * fuera de la pantalla y nadie las descubre porque nada indica que la
 * fila continúa. El gestor elegía siempre entre las tres primeras.
 *
 * Envolver en varias líneas era la otra salida, y exigía FlexboxLayout
 * —una dependencia más en el build y en el CI—. Esto hace lo único que
 * hacía falta de esa librería: colocar hijos de izquierda a derecha y
 * bajar de renglón cuando ya no caben. 60 líneas contra una dependencia.
 *
 * No hay pesos, ni gravedad, ni orden inverso: cada hijo se mide a su
 * tamaño natural. Es lo que un chip necesita y nada más.
 */
class FilaEnvolvente(ctx: Context) : ViewGroup(ctx) {

    /** Separación horizontal entre chips del mismo renglón. */
    var espacioX: Int = 0

    /** Separación vertical entre renglones. */
    var espacioY: Int = 0

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val anchoTotal = MeasureSpec.getSize(widthMeasureSpec)
        val disponible = max(1, anchoTotal - paddingLeft - paddingRight)

        val especAncho = MeasureSpec.makeMeasureSpec(disponible, MeasureSpec.AT_MOST)
        val especAlto = MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED)

        var x = 0
        var y = 0
        var altoRenglon = 0

        for (i in 0 until childCount) {
            val hijo = getChildAt(i)
            if (hijo.visibility == View.GONE) continue
            hijo.measure(especAncho, especAlto)

            // Si ya hay algo en el renglón y este hijo no cabe, se baja.
            if (x > 0 && x + hijo.measuredWidth > disponible) {
                x = 0
                y += altoRenglon + espacioY
                altoRenglon = 0
            }
            x += hijo.measuredWidth + espacioX
            altoRenglon = max(altoRenglon, hijo.measuredHeight)
        }

        setMeasuredDimension(anchoTotal, y + altoRenglon + paddingTop + paddingBottom)
    }

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
        val disponible = max(1, (r - l) - paddingLeft - paddingRight)

        var x = paddingLeft
        var y = paddingTop
        var altoRenglon = 0

        for (i in 0 until childCount) {
            val hijo = getChildAt(i)
            if (hijo.visibility == View.GONE) continue

            if (x > paddingLeft && (x - paddingLeft) + hijo.measuredWidth > disponible) {
                x = paddingLeft
                y += altoRenglon + espacioY
                altoRenglon = 0
            }
            hijo.layout(x, y, x + hijo.measuredWidth, y + hijo.measuredHeight)
            x += hijo.measuredWidth + espacioX
            altoRenglon = max(altoRenglon, hijo.measuredHeight)
        }
    }
}
