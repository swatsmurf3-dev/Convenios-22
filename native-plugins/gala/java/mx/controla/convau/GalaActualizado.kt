package mx.controla.convau

import android.content.Context
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.InsetDrawable
import android.graphics.drawable.LayerDrawable
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.core.content.ContextCompat

/**
 * GalaActualizado — el oro de los clientes con las cifras al día (v509, Gala.ACTUALIZADOS).
 *
 * Angel (14-nov): «Necesito algo más visual para identificar rápido». El
 * renglón se tiñe de oro con una barra a la izquierda (GalaPiezas.renglon con
 * marca), la joya cambia las iniciales por una palomita sobre oro y la tercera
 * línea dice «ACTUALIZADO · hasta mié 18» en una etiqueta sólida: el color
 * nunca va solo (CLAUDE.md §12). Los «Sin deuda» llevan lo mismo en su
 * turquesa (GalaSinDeuda). Arriba de la lista, la cuenta con la palomita:
 * «12 de 30 actualizados». Qué cliente va marcado lo decide Actualizado; aquí
 * solo se viste. En Modo Sol el oro y su letra salen de sus recursos.
 */
object GalaActualizado {

    /** El tinte del renglón actualizado: oro al 17 %, el de la maqueta aprobada. */
    const val TINTE_ORO = 0x2B

    /** El tinte del renglón «Sin deuda» con su barra: turquesa al 13 %. */
    const val TINTE_TURQUESA = 0x21

    fun oro(ctx: Context): Int = ContextCompat.getColor(ctx, R.color.gala_oro)

    /** La letra sobre el oro: casi negra (en Sol, clara). */
    fun sobreOro(ctx: Context): Int = ContextCompat.getColor(ctx, R.color.gala_sobre_claro)

    /** La joya con la palomita: el círculo sólido de `fondo` y la palomita de `palomita`, sin iniciales. */
    fun joya(tv: TextView, fondo: Int, palomita: Int) {
        val ctx = tv.context
        tv.text = ""
        val circulo = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(fondo)
        }
        val icono = ContextCompat.getDrawable(ctx, R.drawable.gala_ic_actualizado)?.mutate()
        if (icono == null) {
            tv.background = circulo
            return
        }
        icono.setTint(palomita)
        tv.background = LayerDrawable(arrayOf(circulo, InsetDrawable(icono, Gala.dp(ctx, 8f))))
    }

    /** Viste `tv` como etiqueta sólida, del ancho de su texto: fondo `fondo`, letra `letra`, semi negrita. */
    fun etiqueta(tv: TextView, texto: String, fondo: Int, letra: Int) {
        val ctx = tv.context
        tv.visibility = View.VISIBLE
        tv.layoutParams?.let {
            if (it.width == ViewGroup.LayoutParams.MATCH_PARENT) {
                it.width = ViewGroup.LayoutParams.WRAP_CONTENT
                tv.layoutParams = it
            }
        }
        tv.text = texto
        tv.setTextColor(letra)
        tv.typeface = Gala.sansSemi(ctx)
        tv.setCompoundDrawablesRelative(null, null, null, null)
        tv.background = GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, 9f)
            setColor(fondo)
        }
        // 7 dp a los lados (la maqueta): «ACTUALIZADO» cabe con las cifras aun en 360 dp.
        tv.setPadding(Gala.dp(ctx, 7f), Gala.dp(ctx, 3f), Gala.dp(ctx, 7f), Gala.dp(ctx, 3f))
    }

    /** La etiqueta en oro del renglón: «ACTUALIZADO · hasta mié 18». */
    fun etiqueta(tv: TextView, texto: String) = etiqueta(tv, texto, oro(tv.context), sobreOro(tv.context))

    /** Cuánto mide `texto` en `tv` ya vestido, con su relleno y su ícono (px). */
    fun ancho(tv: TextView, texto: String): Float {
        val icono = tv.compoundDrawablesRelative[0]
        val conIcono = if (icono == null) 0 else icono.bounds.width() + tv.compoundDrawablePadding
        return tv.paint.measureText(texto) + tv.paddingLeft + tv.paddingRight + conIcono
    }

    /**
     * El contador de arriba de la lista: la palomita y la forma más completa de
     * Actualizado.cuentas que quepa en `cabe` px («12 de 30 actualizados»,
     * «12 actualizados», «12»). TalkBack lee `leer`, siempre completo.
     */
    fun cuenta(tv: TextView, formas: List<String>, leer: String, cabe: Int) {
        val ctx = tv.context
        if (formas.isEmpty()) {
            tv.visibility = View.GONE
            return
        }
        etiqueta(tv, formas.first())
        tv.setPadding(Gala.dp(ctx, 7f), Gala.dp(ctx, 2f), Gala.dp(ctx, 8f), Gala.dp(ctx, 2f))
        ContextCompat.getDrawable(ctx, R.drawable.gala_ic_palomita)?.mutate()?.let {
            val lado = Gala.dp(ctx, 13f)
            it.setBounds(0, 0, lado, lado)
            it.setTint(sobreOro(ctx))
            tv.setCompoundDrawablesRelative(it, null, null, null)
            tv.compoundDrawablePadding = Gala.dp(ctx, 4f)
        }
        tv.text = formas.firstOrNull { ancho(tv, it) <= cabe } ?: formas.last()
        tv.contentDescription = leer
    }
}
