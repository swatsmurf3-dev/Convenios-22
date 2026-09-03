package mx.controla.convau

import android.content.Context
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import com.google.android.material.bottomsheet.BottomSheetDialog

/**
 * HOJA "RESUMEN DE CARTERA".
 *
 * Las seis cifras y los dos filtros salieron de la cabecera para que
 * el mapa se quedara con la pantalla. Aparecen aquí cuando se piden
 * desde el menú de la barra superior.
 *
 * ─────────────────────────────────────────────────────────────────
 * LAS VISTAS SE PRESTAN, NO SE COPIAN
 * ─────────────────────────────────────────────────────────────────
 * Esta hoja no crea ni un TextView de cifra. Toma el contenedor
 * crResumenBloque que ya vive en cr_cartera.xml, lo cuelga de su
 * hueco mientras está abierta, y lo devuelve exactamente a su sitio
 * al cerrarse.
 *
 * Es más código que duplicar el XML, y se hizo así por lo que cuesta
 * la alternativa: dos juegos de los mismos seis ids obligan a Kotlin
 * a pintar los dos, y el día que uno se olvide, la hoja enseña
 * cifras viejas sin que nada avise. Prestando, hay un solo juego de
 * vistas: CarteraSheet las sigue actualizando por id y le da igual
 * de qué padre estén colgadas en ese momento.
 *
 * La devolución está en dos sitios —al cerrar y al desprenderse la
 * hoja de la ventana— porque si el bloque se quedara dentro de una
 * hoja destruida, las cifras desaparecerían de Cartera hasta
 * reabrirla, y eso no se puede dejar a que un solo callback llegue.
 */
class ResumenCarteraSheet(
    context: Context,
    private val bloque: View,
) : BottomSheetDialog(context) {

    private val padreOriginal: ViewGroup? = bloque.parent as? ViewGroup
    private val posicionOriginal: Int = padreOriginal?.indexOfChild(bloque) ?: -1
    private val visibilidadOriginal: Int = bloque.visibility
    private var devuelto = false

    init {
        val raiz = LayoutInflater.from(context).inflate(R.layout.cr_resumen, null)
        setContentView(raiz)

        val hueco = raiz.findViewById<ViewGroup>(R.id.crResumenHueco)
        padreOriginal?.removeView(bloque)
        bloque.visibility = View.VISIBLE
        hueco.addView(
            bloque,
            ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ),
        )

        setOnDismissListener { devolver() }
    }

    override fun onDetachedFromWindow() {
        devolver()
        super.onDetachedFromWindow()
    }

    private fun devolver() {
        if (devuelto) return
        devuelto = true
        (bloque.parent as? ViewGroup)?.removeView(bloque)
        val padre = padreOriginal ?: return
        bloque.visibility = visibilidadOriginal
        if (posicionOriginal in 0..padre.childCount) {
            padre.addView(bloque, posicionOriginal)
        } else {
            padre.addView(bloque)
        }
    }
}
