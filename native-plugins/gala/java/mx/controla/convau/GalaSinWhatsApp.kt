package mx.controla.convau

import android.content.Context
import android.view.View
import android.widget.TextView

/**
 * GalaSinWhatsApp — el rojo de «Sin WhatsApp» (v520, Gala.AGENDA_WHATSAPP).
 *
 * Angel lo eligió rojo: el de «Vencido» de CLAUDE.md §12 (#FF4D4D). En
 * Clientes el renglón se tiñe con su barra a la izquierda, como el oro de los
 * actualizados (GalaPiezas.renglon con marca), y la tercera línea dice «SIN
 * WHATSAPP» en una etiqueta sólida: el color nunca va solo (CLAUDE.md §12).
 * Gana sobre el oro y el turquesa. En la ficha, el renglón del teléfono y el
 * botón «Escribir» van en el mismo rojo, con la etiqueta. Quién va marcado lo
 * decide AgendaWhatsApp; aquí solo se viste. En Modo Sol, Gala.tono lo oscurece
 * hasta que se lea sobre el papel y la letra pasa a clara.
 */
object GalaSinWhatsApp {

    /** El tinte del renglón: rojo al 15 %, encima del vidrio de siempre. */
    const val TINTE = 0x26

    /** El rojo sólido (el de «Vencido», CLAUDE.md §12). */
    fun rojo(ctx: Context): Int = Gala.tono(ctx, 0xFFFF4D4D)

    /** La letra sobre el rojo: casi negra (en Sol, clara). */
    fun letra(ctx: Context): Int = Gala.tono(ctx, 0xFF2A0707)

    /** La etiqueta sólida «SIN WHATSAPP», del ancho de su texto. */
    fun etiqueta(tv: TextView) {
        val ctx = tv.context
        GalaActualizado.etiqueta(tv, AgendaWhatsApp.ETIQUETA, rojo(ctx), letra(ctx))
        tv.visibility = View.VISIBLE
    }
}
