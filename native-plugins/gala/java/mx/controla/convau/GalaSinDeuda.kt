package mx.controla.convau

import android.content.Context
import android.graphics.drawable.GradientDrawable
import android.view.View
import android.widget.TextView

/**
 * GalaSinDeuda — el turquesa de «Sin deuda» (v458, Gala.SIN_DEUDA).
 *
 * Angel pidió un color que se note: turquesa intenso, el único de ese tono
 * en la app (convenio naranja, vencido rojo, ruta azul, cobrado verde, las
 * zonas en tonos suaves). El renglón se tiñe y lleva una etiqueta sólida
 * con letra oscura, «SIN DEUDA · hasta mié 14»: el color nunca va solo
 * (CLAUDE.md §12). En Modo Sol, Gala.tono lo oscurece hasta que se lea
 * sobre el papel y la letra pasa a clara.
 */
object GalaSinDeuda {

    /** El turquesa sólido. */
    fun turquesa(ctx: Context): Int = Gala.tono(ctx, 0xFF1ED3C6)

    /** La letra sobre el turquesa: casi negra (en Sol, clara). */
    fun letra(ctx: Context): Int = Gala.tono(ctx, 0xFF06302C)

    /** El tinte del renglón: turquesa al 16 %, encima del vidrio de siempre. */
    fun tinte(ctx: Context, radioDp: Float): GradientDrawable = GradientDrawable().apply {
        cornerRadius = Gala.dpF(ctx, radioDp)
        setColor(Gala.tono(ctx, 0x291ED3C6))
        setStroke(Gala.dp(ctx, 1f), Gala.tono(ctx, 0x8C1ED3C6))
    }

    /** Viste `tv` como la etiqueta sólida: fondo turquesa, letra oscura, semi negrita. */
    fun etiqueta(tv: TextView, texto: String) {
        val ctx = tv.context
        tv.visibility = View.VISIBLE
        // Una etiqueta, no una franja: del ancho de su texto.
        tv.layoutParams?.let {
            if (it.width == android.view.ViewGroup.LayoutParams.MATCH_PARENT) {
                it.width = android.view.ViewGroup.LayoutParams.WRAP_CONTENT
                tv.layoutParams = it
            }
        }
        tv.text = texto
        tv.setTextColor(letra(ctx))
        tv.typeface = Gala.sansSemi(ctx)
        tv.setCompoundDrawablesRelative(null, null, null, null)
        tv.background = GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, 9f)
            setColor(turquesa(ctx))
        }
        tv.setPadding(Gala.dp(ctx, 8f), Gala.dp(ctx, 3f), Gala.dp(ctx, 8f), Gala.dp(ctx, 3f))
    }

    /** Quita lo que `etiqueta` le puso (los renglones se reciclan). */
    fun limpiar(tv: TextView) {
        tv.background = null
        tv.setPadding(0, 0, 0, 0)
    }
}
