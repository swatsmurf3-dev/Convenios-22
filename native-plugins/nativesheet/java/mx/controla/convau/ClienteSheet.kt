package mx.controla.convau

import android.animation.ObjectAnimator
import android.app.AlertDialog
import android.content.DialogInterface
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.os.Bundle
import android.transition.AutoTransition
import android.transition.TransitionManager
import android.util.Base64
import android.view.HapticFeedbackConstants
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.animation.DecelerateInterpolator
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.core.graphics.drawable.RoundedBitmapDrawableFactory
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.bottomsheet.BottomSheetDialogFragment
import org.json.JSONArray

/**
 * Hoja inferior nativa de la ficha del cliente — primer piloto de la
 * migración a Kotlin. Solo muestra datos y avisa qué se tocó; toda la
 * lógica real (Firebase, mensajes, llamadas) la resuelve el JS al recibir
 * el evento, exactamente como ya lo hacía el modal HTML.
 */
class ClienteSheet : BottomSheetDialogFragment() {

    // 'extra' lleva datos adicionales del evento (por ahora, monto/nota al
    // registrar un cobro). Vacío para las demás acciones.
    var onAccion: ((accion: String, clienteId: String, extra: Map<String, String>) -> Unit)? = null
    var onCerrar: (() -> Unit)? = null

    // Fotos en base64 — ver el comentario en NativeSheetPlugin.kt sobre por
    // qué viajan como propiedad directa y no dentro del Bundle de argumentos.
    var fotoPersonaBase64: String = ""
    var fotoDomicilioBase64: String = ""

    companion object {
        fun nuevaInstancia(datos: Bundle): ClienteSheet {
            val hoja = ClienteSheet()
            hoja.arguments = datos
            return hoja
        }

        private fun decodificarFoto(dataUrl: String): Bitmap? {
            if (dataUrl.isBlank()) return null
            return try {
                val base64 = dataUrl.substringAfter(",", dataUrl)
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            } catch (e: Exception) {
                null
            }
        }

        // Mismísima paleta y hash que _colorCliente()/_iniciales() en el HTML
        // (avatares de la pestaña Hoy) — un cliente se ve del mismo color
        // ahí y en esta hoja, no es una paleta nueva inventada aparte.
        private val COLORES_AVATAR = listOf(
            "#3b7ef8", "#7c3aed", "#0d9488", "#ea580c", "#db2777",
            "#16a34a", "#d97706", "#0891b2", "#4f46e5", "#dc2626"
        )

        private fun colorCliente(seed: String): String {
            var h = 0L
            for (ch in seed) { h = (h * 31 + ch.code) and 0xFFFFFFFFL }
            return COLORES_AVATAR[(h % COLORES_AVATAR.size).toInt()]
        }

        private fun iniciales(nombre: String): String {
            val partes = nombre.trim().split(Regex("\\s+")).filter { it.isNotBlank() }
            if (partes.isEmpty()) return "?"
            val a = partes[0].firstOrNull()?.toString() ?: ""
            val b = if (partes.size > 1) partes[1].firstOrNull()?.toString() ?: "" else ""
            return (a + b).uppercase()
        }

        /** Círculo de color + iniciales en blanco — mismo tamaño que traería una foto real. */
        private fun crearAvatarIniciales(iniciales: String, colorHex: String, diametroPx: Int): Bitmap {
            val bmp = Bitmap.createBitmap(diametroPx, diametroPx, Bitmap.Config.ARGB_8888)
            val lienzo = Canvas(bmp)
            val pintCirculo = Paint(Paint.ANTI_ALIAS_FLAG)
            pintCirculo.color = Color.parseColor(colorHex)
            lienzo.drawCircle(diametroPx / 2f, diametroPx / 2f, diametroPx / 2f, pintCirculo)
            val pintTexto = Paint(Paint.ANTI_ALIAS_FLAG)
            pintTexto.color = Color.WHITE
            pintTexto.textSize = diametroPx * 0.38f
            pintTexto.textAlign = Paint.Align.CENTER
            pintTexto.typeface = Typeface.DEFAULT_BOLD
            val fm = pintTexto.fontMetrics
            val baseline = diametroPx / 2f - (fm.ascent + fm.descent) / 2f
            lienzo.drawText(iniciales, diametroPx / 2f, baseline, pintTexto)
            return bmp
        }
    }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        return inflater.inflate(R.layout.sheet_cliente, container, false)
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        val args = arguments ?: Bundle()
        val clienteId = args.getString("clienteId", "")
        val nombre = args.getString("nombre", "")
        val telefono = args.getString("telefono", "")
        val domicilio = args.getString("domicilio", "")
        val estado = args.getString("estado", "")
        val estadoTexto = args.getString("estadoTexto", "")
        val cuota = args.getString("cuota", "")
        val diaPago = args.getString("diaPago", "")
        val saldoTexto = args.getString("saldoTexto", "")
        val mostrarWhatsapp = args.getBoolean("mostrarWhatsapp", true)
        val mostrarSaldo = args.getBoolean("mostrarSaldo", true)
        val mostrarProgreso = args.getBoolean("mostrarProgreso", true)
        val pagosHechos = args.getInt("pagosHechos", 0)
        val pagosTotal = args.getInt("pagosTotal", 0)
        val pagosPct = args.getInt("pagosPct", 0)
        val esNoContactable = args.getBoolean("esNoContactable", false)
        val zonaOriginal = args.getString("zonaOriginal", "")
        val puedeCobrar = args.getBoolean("puedeCobrar", false)
        val historialJson = args.getString("historialJson", "[]")

        view.findViewById<TextView>(R.id.sheetNombre).text = nombre
        val tvEstado = view.findViewById<TextView>(R.id.sheetEstado)
        tvEstado.text = estadoTexto
        // Badge con el mismo color semántico que ya usan las tarjetas HTML
        // (rojo=vencido, verde=liquidado, teal=ruta, naranja=activo) — antes
        // siempre salía naranja sin importar el estado real.
        val (fondoBadge, colorTextoBadge) = when (estado) {
            "vencido" -> R.drawable.ns_bg_badge_vencido to "#F0546A"
            "liquidado" -> R.drawable.ns_bg_badge_liquidado to "#2BB47D"
            "ruta" -> R.drawable.ns_bg_badge_ruta to "#4FD8BF"
            else -> R.drawable.ns_bg_badge_activo to "#FF7845"
        }
        tvEstado.setBackgroundResource(fondoBadge)
        tvEstado.setTextColor(Color.parseColor(colorTextoBadge))

        // Foto de persona: avatar circular junto al nombre. Si no hay foto
        // real, se dibuja un círculo de color con las iniciales del cliente
        // (mismo color determinístico que su avatar en la pestaña Hoy) en
        // vez de dejar el espacio vacío.
        val ivPersona = view.findViewById<ImageView>(R.id.sheetFotoPersona)
        val bmPersona = decodificarFoto(fotoPersonaBase64)
        if (bmPersona != null) {
            val redondeada = RoundedBitmapDrawableFactory.create(resources, bmPersona)
            redondeada.isCircular = true
            ivPersona.setImageDrawable(redondeada)
            ivPersona.visibility = View.VISIBLE
        } else {
            val diametroPx = (64 * resources.displayMetrics.density).toInt()
            ivPersona.setImageBitmap(crearAvatarIniciales(iniciales(nombre), colorCliente(clienteId), diametroPx))
            ivPersona.visibility = View.VISIBLE
        }

        // Foto de domicilio: imagen grande para reconocer la casa en campo.
        val ivDomicilio = view.findViewById<ImageView>(R.id.sheetFotoDomicilio)
        val bmDomicilio = decodificarFoto(fotoDomicilioBase64)
        if (bmDomicilio != null) {
            ivDomicilio.setImageBitmap(bmDomicilio)
            ivDomicilio.visibility = View.VISIBLE
        } else {
            ivDomicilio.visibility = View.GONE
        }

        val tvTelefono = view.findViewById<TextView>(R.id.sheetTelefono)
        tvTelefono.text = if (telefono.isNotBlank()) "📞  $telefono" else ""
        tvTelefono.visibility = if (telefono.isNotBlank()) View.VISIBLE else View.GONE

        val tvDomicilio = view.findViewById<TextView>(R.id.sheetDomicilio)
        tvDomicilio.text = if (domicilio.isNotBlank()) "📍  $domicilio" else ""
        tvDomicilio.visibility = if (domicilio.isNotBlank()) View.VISIBLE else View.GONE

        val tvComoLlegar = view.findViewById<TextView>(R.id.sheetComoLlegar)
        tvComoLlegar.visibility = if (domicilio.isNotBlank()) View.VISIBLE else View.GONE
        tvComoLlegar.setOnClickListener {
            onAccion?.invoke("verMapa", clienteId, emptyMap())
        }

        view.findViewById<TextView>(R.id.sheetCuota).text = cuota
        view.findViewById<TextView>(R.id.sheetDiaPago).text = diaPago
        val tvSaldo = view.findViewById<TextView>(R.id.sheetSaldo)
        tvSaldo.text = saldoTexto
        tvSaldo.visibility = if (mostrarSaldo) View.VISIBLE else View.GONE

        // Progreso de pagos — oculto en clientes de ruta (no llevan un
        // número fijo de pagos).
        val grupoProgreso = view.findViewById<View>(R.id.sheetProgresoGrupo)
        if (mostrarProgreso && pagosTotal > 0) {
            grupoProgreso.visibility = View.VISIBLE
            view.findViewById<TextView>(R.id.sheetProgresoTexto).text =
                "$pagosHechos de $pagosTotal pagos · $pagosPct%"
            val barraProgreso = view.findViewById<ProgressBar>(R.id.sheetProgresoBarra)
            barraProgreso.progress = 0
            ObjectAnimator.ofInt(barraProgreso, "progress", 0, pagosPct).apply {
                duration = 500
                startDelay = 150
                interpolator = DecelerateInterpolator()
            }.start()
        } else {
            grupoProgreso.visibility = View.GONE
        }

        // No contactable / Reactivar — mismo botón, texto y acción cambian
        // según el estado actual, igual que en la ficha HTML.
        val btnNoContactable = view.findViewById<TextView>(R.id.btnNoContactable)
        btnNoContactable.text = if (esNoContactable) "Reactivar" else "No contactable"
        btnNoContactable.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK)
            onAccion?.invoke(if (esNoContactable) "reactivar" else "noContactable", clienteId, emptyMap())
            dismiss()
        }

        val tvZonaOriginal = view.findViewById<TextView>(R.id.sheetZonaOriginal)
        if (zonaOriginal.isNotBlank()) {
            tvZonaOriginal.text = "📍 Zona original: $zonaOriginal"
            tvZonaOriginal.visibility = View.VISIBLE
        } else {
            tvZonaOriginal.visibility = View.GONE
        }

        pintarHistorial(view, historialJson)

        val btnWhatsapp = view.findViewById<Button>(R.id.btnWhatsapp)
        btnWhatsapp.visibility = if (mostrarWhatsapp) View.VISIBLE else View.GONE

        val btnRegistrarCobro = view.findViewById<Button>(R.id.btnRegistrarCobro)
        btnRegistrarCobro.visibility = if (puedeCobrar) View.VISIBLE else View.GONE
        btnRegistrarCobro.setOnClickListener {
            mostrarDialogoCobro(clienteId, cuota)
        }

        view.findViewById<Button>(R.id.btnLlamar).setOnClickListener {
            onAccion?.invoke("llamar", clienteId, emptyMap())
            dismiss()
        }
        btnWhatsapp.setOnClickListener {
            onAccion?.invoke("whatsapp", clienteId, emptyMap())
            dismiss()
        }
        view.findViewById<Button>(R.id.btnCompartir).setOnClickListener {
            onAccion?.invoke("compartir", clienteId, emptyMap())
            dismiss()
        }
        view.findViewById<Button>(R.id.btnEditar).setOnClickListener {
            onAccion?.invoke("editar", clienteId, emptyMap())
            dismiss()
        }
        // Pendientes: el formulario vive en el WebView (compromisos.js),
        // igual que "editar" abre openEditModal. Se cierra la hoja antes
        // para que el modal quede encima y no debajo de esta Activity.
        view.findViewById<Button>(R.id.btnCompromiso).setOnClickListener {
            onAccion?.invoke("compromiso", clienteId, emptyMap())
            dismiss()
        }
        view.findViewById<View>(R.id.btnCerrar).setOnClickListener {
            dismiss()
        }
    }

    /**
     * Historial de pagos — colapsado por defecto. No hay <details> nativo
     * así que se arma a mano: un título que hace de interruptor y una lista
     * de filas, cada una inflando sheet_historial_fila.xml (así se evita
     * calcular dp→px a mano por cada TextView creado por código).
     */
    private fun pintarHistorial(view: View, historialJson: String) {
        val toggle = view.findViewById<TextView>(R.id.sheetHistorialToggle)
        val lista = view.findViewById<LinearLayout>(R.id.sheetHistorialLista)
        lista.removeAllViews()

        val arr = try { JSONArray(historialJson) } catch (e: Exception) { JSONArray() }
        if (arr.length() == 0) {
            toggle.visibility = View.GONE
            lista.visibility = View.GONE
            return
        }

        val ctx = requireContext()
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            val fecha = obj.optString("fecha", "")
            val monto = obj.optDouble("monto", 0.0)
            val nota = obj.optString("nota", "")
            val montoTexto = "$" + String.format("%,.0f", monto)
            val fila = LayoutInflater.from(ctx)
                .inflate(R.layout.sheet_historial_fila, lista, false) as TextView
            fila.text = "✅ $montoTexto — $fecha" + if (nota.isNotBlank()) " · $nota" else ""
            lista.addView(fila)
        }

        var abierto = false
        fun refrescarToggle() {
            toggle.text = "Historial (${arr.length()}) " + if (abierto) "▴" else "▾"
        }
        toggle.visibility = View.VISIBLE
        lista.visibility = View.GONE
        refrescarToggle()
        toggle.setOnClickListener {
            abierto = !abierto
            // Mismo TransitionManager que ya usa NuevoClienteSheet para sus
            // campos condicionales — antes el historial aparecía/desaparecía
            // de golpe, ahora se desliza igual que el resto de la app.
            (lista.parent as? ViewGroup)?.let { contenedor ->
                TransitionManager.beginDelayedTransition(contenedor, AutoTransition().setDuration(200))
            }
            lista.visibility = if (abierto) View.VISIBLE else View.GONE
            refrescarToggle()
        }
    }

    /**
     * Diálogo de monto/nota antes de registrar un cobro. Se precarga con la
     * cuota semanal estándar — el gestor puede dejarlo así (caso normal) o
     * cambiarlo (abono parcial o pago extra), igual que en la ficha HTML.
     */
    private fun mostrarDialogoCobro(clienteId: String, cuotaTexto: String) {
        val ctx = requireContext()
        val vista = LayoutInflater.from(ctx).inflate(R.layout.dialogo_registrar_cobro, null)
        val campoMonto = vista.findViewById<EditText>(R.id.campoMonto)
        val campoNota = vista.findViewById<EditText>(R.id.campoNota)

        // La cuota llega formateada ("$350") — se limpia para dejar solo el número.
        val cuotaLimpia = cuotaTexto.replace(Regex("[^0-9.]"), "")
        campoMonto.setText(cuotaLimpia)
        campoMonto.setSelection(campoMonto.text.length)

        AlertDialog.Builder(ctx)
            .setTitle("Registrar cobro")
            .setView(vista)
            .setPositiveButton("Registrar") { _, _ ->
                val monto = campoMonto.text.toString().toDoubleOrNull()
                if (monto == null || monto <= 0.0) {
                    android.widget.Toast.makeText(ctx, "El monto debe ser mayor a \$0.", android.widget.Toast.LENGTH_SHORT).show()
                    return@setPositiveButton
                }
                vista.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
                val nota = campoNota.text.toString()
                onAccion?.invoke("registrarCobro", clienteId, mapOf("monto" to monto.toString(), "nota" to nota))
                dismiss()
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    override fun onDismiss(dialog: DialogInterface) {
        super.onDismiss(dialog)
        onCerrar?.invoke()
    }

    // Misma razón que en Nuevo/Editar cliente: la ficha trae bastante
    // contenido (foto, datos, historial, botones) y "colapsada" a la mitad
    // de la pantalla obliga a arrastrar para ver las acciones de abajo.
    override fun onStart() {
        super.onStart()
        val d = dialog as? BottomSheetDialog ?: return
        val bottomSheet = d.findViewById<View>(com.google.android.material.R.id.design_bottom_sheet) ?: return
        val behavior = BottomSheetBehavior.from(bottomSheet)
        behavior.state = BottomSheetBehavior.STATE_EXPANDED
        behavior.skipCollapsed = true
    }
}


