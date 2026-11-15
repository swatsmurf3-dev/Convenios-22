package mx.controla.convau

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaWhatsAppGala — «Lo que leyó en WhatsApp (prueba)» en la ficha (v523, Gala.LECTOR_WHATSAPP)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Paso 1 del lector de WhatsApp: enseña lo último que LectorWhatsApp leyó del chat de este
 * cliente (en la memoria del teléfono, LectorWhatsAppEstado), con «Tú» o «Cliente», su día y
 * hora, y lo descartado; «Copiar lo leído» lo copia con la pantalla tal cual, para revisarlo.
 * Sin lectura de este cliente, la tarjeta no se ve. Los textos los arma LectorWhatsAppEstado
 * (nucleo, JUnit); aquí solo se dibuja. Se repinta al volver de WhatsApp (alArrancar).
 */
internal class FichaWhatsAppGala(
    private val raiz: View,
    private val avisar: (texto: String, error: Boolean) -> Unit,
) {
    private val ctx: Context = raiz.context
    private fun dp(v: Float) = Gala.dp(ctx, v)

    private var clienteId = ""

    private val caja = LinearLayout(ctx).apply {
        orientation = LinearLayout.VERTICAL
        background = GalaPiezas.vidrio(ctx, 26f, Gala.tono(ctx, 0x0AFFFFFF), Gala.tono(ctx, 0x14FFFFFF), conToque = false)
        setPadding(dp(16f), dp(14f), dp(16f), dp(16f))
        visibility = View.GONE
    }
    private val titulo = TextView(ctx).apply {
        setTextAppearance(R.style.TextAppearance_Gala_Seccion)
        text = LectorWhatsAppEstado.TITULO
    }
    private val cuerpo = TextView(ctx).apply {
        setTextAppearance(R.style.TextAppearance_Gala_Texto)
        setTextIsSelectable(true)
    }
    private val copiar = TextView(ctx).apply {
        gravity = Gravity.CENTER
        minHeight = dp(48f)
        setTextAppearance(R.style.TextAppearance_Gala_Texto)
        typeface = Gala.sansSemi(ctx)
        setTextColor(ContextCompat.getColor(ctx, R.color.gala_oro_claro))
        text = LectorWhatsAppEstado.COPIAR
        isClickable = true
        isFocusable = true
        setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            copiarLoLeido()
        }
    }

    /** La tarjeta, debajo de lo del Bluebird (o de las acciones, si no está). */
    fun montar() {
        caja.addView(titulo)
        caja.addView(cuerpo, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            topMargin = dp(8f)
        })
        caja.addView(copiar, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            topMargin = dp(10f)
        })
        val ancla = raiz.findViewById<View>(R.id.fgLectura)?.takeIf { it.parent is LinearLayout }
            ?: raiz.findViewById<View>(R.id.fgAcciones)
        val columna = ancla.parent as LinearLayout
        columna.addView(caja, columna.indexOfChild(ancla) + 1, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(14f) })
    }

    fun pintar(clave: String) {
        clienteId = clave
        repintar()
    }

    /** Lo último que se leyó de este cliente; sin nada, la tarjeta se esconde. */
    fun repintar() {
        try {
            val v = if (clienteId.isEmpty()) null else LectorWhatsAppEstado.visto(clienteId)
            if (v == null) {
                caja.visibility = View.GONE
                return
            }
            cuerpo.text = LectorWhatsAppEstado.renglones(v, System.currentTimeMillis()).joinToString("\n")
            copiar.visibility = if (v.coincide) View.VISIBLE else View.GONE
            caja.visibility = View.VISIBLE
        } catch (err: Throwable) {
            Traza.anota("FichaWhatsAppGala.pintar", err)
        }
    }

    private fun copiarLoLeido() {
        try {
            val v = LectorWhatsAppEstado.visto(clienteId) ?: return
            val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
            cm.setPrimaryClip(ClipData.newPlainText(LectorWhatsAppEstado.COPIAR, LectorWhatsAppEstado.copia(v, System.currentTimeMillis())))
            avisar(LectorWhatsAppEstado.COPIADO, false)
        } catch (err: Throwable) {
            Traza.anota("FichaWhatsAppGala.copiar", err)
            avisar("No se pudo copiar: " + (err.message ?: err.javaClass.simpleName), true)
        }
    }
}
