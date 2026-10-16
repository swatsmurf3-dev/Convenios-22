package mx.controla.convau

import android.content.Context
import android.util.AttributeSet
import android.view.MotionEvent
import android.widget.FrameLayout
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * ZonasMapaMarco — el marco del mapa de zonas dentro de la página de Clientes (v474).
 *
 * El mapa vive en una página que se desliza. Sin esto, un arrastre vertical
 * sobre el mapa movería la página en vez del mapa. Mientras el dedo está en
 * el mapa, la página no se lo roba; al soltar, todo como siempre.
 *
 * EL ALTO SALE DEL ANCHO, como el mosaico (MapaZonasView.onMeasure): 5 de
 * alto por 4 de ancho, la forma de la maqueta que aprobó Angel. Y se acota a
 * 6 décimos de la pantalla para que siempre quede página que tocar arriba o
 * abajo del mapa (si no, cada arrastre movería el mapa). El mapa (MapView o
 * la foto) va dentro en match_parent: aquí se le da la medida exacta.
 */
class ZonasMapaMarco @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : FrameLayout(context, attrs) {

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val w = MeasureSpec.getSize(widthMeasureSpec)
        val pantalla = resources.displayMetrics.heightPixels
        var alto = min((w * 1.25f).roundToInt(), (pantalla * 0.6f).roundToInt())
        val tope = MeasureSpec.getSize(heightMeasureSpec)
        when (MeasureSpec.getMode(heightMeasureSpec)) {
            MeasureSpec.EXACTLY -> alto = tope
            MeasureSpec.AT_MOST -> alto = min(alto, tope)
        }
        super.onMeasure(
            MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY),
            MeasureSpec.makeMeasureSpec(alto.coerceAtLeast(0), MeasureSpec.EXACTLY),
        )
    }

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        when (ev.actionMasked) {
            MotionEvent.ACTION_DOWN -> parent?.requestDisallowInterceptTouchEvent(true)
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> parent?.requestDisallowInterceptTouchEvent(false)
        }
        return super.dispatchTouchEvent(ev)
    }
}
