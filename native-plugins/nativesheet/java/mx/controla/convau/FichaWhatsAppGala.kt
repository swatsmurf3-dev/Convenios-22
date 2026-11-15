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
 * FichaWhatsAppGala — «Conversación en WhatsApp» en la ficha (v523, Gala.LECTOR_WHATSAPP)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Paso 1 del lector de WhatsApp: enseña lo último que LectorWhatsApp leyó del chat de este
 * cliente (en la memoria del teléfono, LectorWhatsAppEstado), con «Tú» o «Cliente», su día y
 * hora, y lo descartado; «Copiar lo leído» lo copia con la pantalla tal cual, para revisarlo.
 * Sin lectura de este cliente, la tarjeta no se ve. Los textos los arma LectorWhatsAppEstado
 * (nucleo, JUnit); aquí solo se dibuja. Se repinta al volver de WhatsApp (alArrancar).
 *
 * v524 · Paso 2: enseña lo GUARDADO (ConversacionesNube, `conversaciones/<cliente>`), el
 * problema si no se pudo leer o guardar, y la última lectura; «Borrar lo guardado» (dos toques).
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
        text = LectorWhatsAppEstado.TITULO_FICHA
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

    /** v524 · El primer toque pide el segundo; el segundo borra. */
    private var borrarArmado = false
    private val borrar = TextView(ctx).apply {
        gravity = Gravity.CENTER
        minHeight = dp(48f)
        setTextAppearance(R.style.TextAppearance_Gala_Texto)
        typeface = Gala.sansSemi(ctx)
        setTextColor(ContextCompat.getColor(ctx, R.color.gala_tenue))
        text = LectorWhatsAppEstado.BORRAR
        isClickable = true
        isFocusable = true
        setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            alBorrar()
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
        caja.addView(borrar, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        val ancla = raiz.findViewById<View>(R.id.fgLectura)?.takeIf { it.parent is LinearLayout }
            ?: raiz.findViewById<View>(R.id.fgAcciones)
        val columna = ancla.parent as LinearLayout
        columna.addView(caja, columna.indexOfChild(ancla) + 1, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(14f) })
    }

    fun pintar(clave: String) {
        if (clave != clienteId) borrarArmado = false
        clienteId = clave
        repintar()
        // v524 · Lo guardado de este cliente (una lectura; con caché, al instante).
        if (clave.isNotEmpty()) ConversacionesNube.cargar(clave) { _, _ -> if (clienteId == clave) repintar() }
    }

    /** Lo último que se leyó de este cliente; sin nada, la tarjeta se esconde. */
    fun repintar() {
        try {
            val v = if (clienteId.isEmpty()) null else LectorWhatsAppEstado.visto(clienteId)
            val g = if (clienteId.isEmpty()) null else ConversacionesNube.guardada(clienteId)
            if (!LectorWhatsAppEstado.mostrarEnFicha(g, v)) {
                caja.visibility = View.GONE
                return
            }
            val ahora = System.currentTimeMillis()
            cuerpo.text = LectorWhatsAppEstado.renglonesFicha(g, v, ConversacionesNube.problema(clienteId), hoy(), ahora).joinToString("\n")
            copiar.visibility = if (v?.coincide == true) View.VISIBLE else View.GONE
            borrar.visibility = if (g.isNullOrEmpty()) View.GONE else View.VISIBLE
            borrar.text = if (borrarArmado) LectorWhatsAppEstado.BORRAR_SEGURO else LectorWhatsAppEstado.BORRAR
            caja.visibility = View.VISIBLE
        } catch (err: Throwable) {
            Traza.anota("FichaWhatsAppGala.pintar", err)
        }
    }

    private fun hoy(): String {
        val c = java.util.Calendar.getInstance()
        return "%04d-%02d-%02d".format(c.get(java.util.Calendar.YEAR), c.get(java.util.Calendar.MONTH) + 1, c.get(java.util.Calendar.DAY_OF_MONTH))
    }

    private fun alBorrar() {
        if (!borrarArmado) {
            borrarArmado = true
            repintar()
            return
        }
        borrarArmado = false
        val clave = clienteId
        try {
            ConversacionesNube.borrar(clave) { error ->
                raiz.post {
                    if (error == null) avisar(LectorWhatsAppEstado.BORRADO, false)
                    else avisar("No se pudo borrar en Firebase: $error", true)
                    if (clienteId == clave) repintar()
                }
            }
            repintar()
        } catch (err: Throwable) {
            Traza.anota("FichaWhatsAppGala.borrar", err)
            avisar("No se pudo borrar: " + (err.message ?: err.javaClass.simpleName), true)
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
