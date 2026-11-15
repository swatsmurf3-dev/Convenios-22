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
 * ficha. Con Gala.ELEGIR_WHATSAPP (v444) pregunta siempre si con WhatsApp
 * o con WhatsApp Business (abrirEn, que también usan la hoja Mensaje y el
 * Centro de envío).
 *
 * Quién abre lo decide la puerta (ClientesGala.puertaWhatsApp, la misma
 * de la hoja Mensaje): teléfono de 10 dígitos y horario de 8:00 a 21:00;
 * fuera de horario avisa y abre al segundo toque del mismo cliente.
 * Aquí solo se viste el botón y se abre o se avisa con lo que ella dice.
 */
object GalaWhatsApp {

    /** El cliente al que ya se le avisó que es fuera de horario (el segundo toque abre). */
    private var avisadoFueraDeHorario: String? = null

    /**
     * Viste el botón (el contenedor que se toca y el ícono dentro) y le pone su toque.
     * v520 · `sinWhatsApp`: el cliente no tiene WhatsApp (AgendaWhatsApp): el botón va en
     * el rojo de GalaSinWhatsApp. Solo donde la etiqueta «SIN WHATSAPP» va al lado (el
     * renglón de Clientes): el color nunca va solo. Tocarlo abre igual.
     */
    fun vestir(boton: View, icono: ImageView, conTelefono: Boolean, nombre: String, sinWhatsApp: Boolean = false, alTocar: () -> Unit) {
        val ctx = boton.context
        // El verde salvia de siempre; v520, el rojo si no tiene WhatsApp.
        val tono = if (conTelefono && sinWhatsApp) GalaSinWhatsApp.rojo(ctx) else ContextCompat.getColor(ctx, R.color.gala_salvia)
        icono.setImageResource(R.drawable.gala_ic_whatsapp)
        icono.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            if (conTelefono) {
                setColor(Gala.conAlfa(tono, 0x1F))
                setStroke(Gala.dp(ctx, 1f), Gala.conAlfa(tono, 0x8C))
            } else {
                setColor(0)
                setStroke(Gala.dp(ctx, 1f), ContextCompat.getColor(ctx, R.color.gala_borde_fuerte), Gala.dpF(ctx, 3f), Gala.dpF(ctx, 3f))
            }
        }
        icono.setColorFilter(if (conTelefono) tono else ContextCompat.getColor(ctx, R.color.gala_apagado))
        boton.background = RippleDrawable(
            ColorStateList.valueOf(Gala.conAlfa(tono, 0x33)), null,
            GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(ContextCompat.getColor(ctx, R.color.gala_tinta)) }
        )
        boton.isClickable = true
        boton.isFocusable = true
        boton.contentDescription = when {
            !conTelefono -> "WhatsApp a $nombre: sin teléfono de 10 dígitos"
            sinWhatsApp -> "WhatsApp a $nombre: " + AgendaWhatsApp.LEER
            else -> "WhatsApp a $nombre"
        }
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
        val fallo = abrirEn(act, tel, null, clave)
        if (fallo != null) Traza.avisa("gala.whatsapp", fallo)
        // v498 · Angel escribe él mismo en WhatsApp: abrirlo cuenta como Escrito (Gala.WHATSAPP_ES_ESCRITO).
        else if (Gala.WHATSAPP_ES_ESCRITO) GalaEstado.anotarMarca(act, clave, MarcasHoy.Tipo.ESCRITO, Contacto.DE_WHATSAPP)
        // v445 · Abrió su WhatsApp: la marca de hoy (la app no sabe qué mandó).
        else GalaEstado.anotarMarca(act, clave, MarcasHoy.Tipo.WHATSAPP)
    }

    /**
     * v444 · Abre la conversación con `telefono` (con lada: 52 + 10 dígitos)
     * y, si hay, el `texto` ya escrito. Con Gala.ELEGIR_WHATSAPP pregunta
     * siempre con cuál app (WhatsApp o WhatsApp Business); si el selector no
     * se puede abrir, cae al enlace wa.me de antes. null = abrió; si no, el
     * texto del error para el gestor (lo enseña quien llama).
     * v523 · Con `clave` (un cliente, no una referencia), el lector de WhatsApp queda
     * esperando su chat (Gala.LECTOR_WHATSAPP, LectorWhatsAppEstado).
     */
    fun abrirEn(act: Activity, telefono: String, texto: String?, clave: String? = null): String? {
        val tel = telefono.filter { it.isDigit() }
        if (Gala.LECTOR_WHATSAPP && !clave.isNullOrBlank()) esperarChat(clave, tel)
        if (Gala.ELEGIR_WHATSAPP) {
            try {
                val conTexto = if (texto.isNullOrEmpty()) "" else "&text=" + Uri.encode(texto)
                val wa = Intent(Intent.ACTION_VIEW, Uri.parse("whatsapp://send?phone=$tel$conTexto"))
                act.startActivity(Intent.createChooser(wa, "Abrir con"))
                return null
            } catch (err: Throwable) {
                // Sin selector (raro): el enlace de siempre, que algo abre.
                Traza.anota("gala.whatsapp.elegir", err)
            }
        }
        return try {
            val conTexto = if (texto.isNullOrEmpty()) "" else "?text=" + Uri.encode(texto)
            act.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$tel$conTexto")))
            null
        } catch (err: Throwable) {
            "No se pudo abrir WhatsApp: " + (err.message ?: err.javaClass.simpleName)
        }
    }

    /** v523 · El siguiente chat es de este cliente: su nombre (para confirmar el chat) sale de la cartera nativa. */
    private fun esperarChat(clave: String, tel: String) {
        try {
            val c = FirebaseNativeBridge.clientesCrudosParaEspejo()?.firstOrNull { it.first == clave }?.second
            LectorWhatsAppEstado.armar(clave, (c?.get("nombre") as? String).orEmpty(), tel, System.currentTimeMillis())
        } catch (err: Throwable) {
            Traza.anota("gala.whatsapp.lector", err)
        }
    }
}
