package mx.controla.convau

import android.app.Activity
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.net.Uri
import android.view.HapticFeedbackConstants
import android.view.View
import android.widget.ImageView
import androidx.core.content.ContextCompat

/**
 * ═══════════════════════════════════════════════════════════════════
 * EL BOTÓN DE WHATSAPP DE LOS RENGLONES (v442 Clientes, v443 Hoy)
 * ═══════════════════════════════════════════════════════════════════
 *
 * El mismo botón en todos los renglones que lo llevan (Clientes, la zona
 * de Hoy y la ruta del banco): un círculo de vidrio verde salvia con el
 * globo y el auricular. Sin teléfono de 10 dígitos va punteado y apagado,
 * y tocarlo dice por qué. Abre la conversación vacía, sin pasar por la
 * ficha.
 *
 * Quién abre lo decide la puerta (ClientesGala.puertaWhatsApp, la misma
 * de la hoja Mensaje): teléfono de 10 dígitos y horario de 8:00 a 21:00;
 * fuera de horario avisa y abre al segundo toque del mismo cliente.
 * Aquí solo se viste el botón y se abre o se avisa con lo que ella dice.
 */
object GalaWhatsApp {

    /** El cliente al que ya se le avisó que es fuera de horario (el segundo toque abre). */
    private var avisadoFueraDeHorario: String? = null

    /** Viste el botón (el contenedor que se toca y el ícono dentro) y le pone su toque. */
    fun vestir(boton: View, icono: ImageView, conTelefono: Boolean, nombre: String, alTocar: () -> Unit) {
        val ctx = boton.context
        val salvia = ContextCompat.getColor(ctx, R.color.gala_salvia)
        icono.setImageResource(R.drawable.gala_ic_whatsapp)
        icono.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            if (conTelefono) {
                setColor(Gala.conAlfa(salvia, 0x1F))
                setStroke(Gala.dp(ctx, 1f), Gala.conAlfa(salvia, 0x8C))
            } else {
                setColor(0)
                setStroke(Gala.dp(ctx, 1f), ContextCompat.getColor(ctx, R.color.gala_borde_fuerte), Gala.dpF(ctx, 3f), Gala.dpF(ctx, 3f))
            }
        }
        icono.setColorFilter(if (conTelefono) salvia else ContextCompat.getColor(ctx, R.color.gala_apagado))
        boton.background = RippleDrawable(
            ColorStateList.valueOf(Gala.conAlfa(salvia, 0x33)), null,
            GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(ContextCompat.getColor(ctx, R.color.gala_tinta)) }
        )
        boton.isClickable = true
        boton.isFocusable = true
        boton.contentDescription = if (conTelefono) "WhatsApp a $nombre" else "WhatsApp a $nombre: sin teléfono de 10 dígitos"
        boton.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            alTocar()
        }
    }

    /** Abre la conversación si la puerta deja; si no, avisa lo que ella dice. */
    fun abrir(act: Activity, telefono: String?, clave: String) {
        val p = ClientesGala.puertaWhatsApp(telefono, clave, System.currentTimeMillis(), avisadoFueraDeHorario)
        val tel = p.telefono
        if (tel == null) {
            if (p.esHorario) avisadoFueraDeHorario = clave
            Traza.avisa("gala.whatsapp", p.aviso)
            return
        }
        avisadoFueraDeHorario = null
        try {
            act.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$tel")))
        } catch (err: Throwable) {
            Traza.avisa("gala.whatsapp", "No se pudo abrir WhatsApp: " + (err.message ?: err.javaClass.simpleName))
        }
    }
}
