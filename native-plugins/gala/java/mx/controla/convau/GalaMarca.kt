package mx.controla.convau

import android.view.View
import android.widget.TextView
import androidx.core.content.ContextCompat

/**
 * GalaMarca — pinta la línea de la marca de hoy (v454).
 *
 * La misma en los renglones de Clientes, en los clientes de una zona de Hoy
 * y en las paradas de la ruta del banco: el ícono chico y el texto, en oro si
 * es un Escrito y en gris si es una vista o un WhatsApp (v452). Qué dice y qué
 * ícono lleva lo decide MarcasHoy.linea (nucleo, JUnit); aquí solo se dibuja.
 * El color nunca va solo: siempre lleva el texto (CLAUDE.md §12).
 */
object GalaMarca {

    /** Pinta `l` en `tv`; sin línea, `tv` se oculta. */
    fun pintar(tv: TextView, l: MarcasHoy.Linea?) {
        if (l == null) {
            tv.visibility = View.GONE
            return
        }
        val ctx = tv.context
        tv.visibility = View.VISIBLE
        tv.text = l.texto
        val c = ContextCompat.getColor(ctx, when {
            l.ambar -> R.color.gala_ambar
            l.oro -> R.color.gala_oro_claro
            else -> R.color.gala_tenue
        })
        tv.setTextColor(c)
        tv.typeface = Gala.sansSemi(ctx)
        val icono = when (l.icono) {
            MarcasHoy.Icono.PALOMITA -> R.drawable.gala_ic_palomita
            MarcasHoy.Icono.RELOJ -> R.drawable.gala_ic_reloj
            MarcasHoy.Icono.WHATSAPP -> R.drawable.gala_ic_whatsapp
            MarcasHoy.Icono.OJO -> R.drawable.gala_ic_ojo
            MarcasHoy.Icono.SEPARADOR -> R.drawable.gala_ic_separador
        }
        ContextCompat.getDrawable(ctx, icono)?.mutate()?.let {
            val lado = Gala.dp(ctx, 13f)
            it.setBounds(0, 0, lado, lado)
            it.setTint(c)
            tv.setCompoundDrawablesRelative(it, null, null, null)
        }
    }
}
