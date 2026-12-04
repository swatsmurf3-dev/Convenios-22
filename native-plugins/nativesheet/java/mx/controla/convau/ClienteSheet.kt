package mx.controla.convau

import android.animation.ObjectAnimator
import android.app.Activity
import android.app.AlertDialog
import android.content.DialogInterface
import android.content.Intent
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
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.graphics.drawable.RoundedBitmapDrawableFactory
import androidx.core.widget.NestedScrollView
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.bottomsheet.BottomSheetDialogFragment
import org.json.JSONArray

/**
 * Hoja inferior nativa de la ficha del cliente — primer piloto de la
 * migración a Kotlin. Solo muestra datos y avisa qué se tocó; toda la
 * lógica real (Firebase, mensajes, llamadas) la resuelve el JS al recibir
 * el evento, exactamente como ya lo hacía el modal HTML.
 *
 * TRES PESTAÑAS (Resumen / Convenio / Historial) — POR QUÉ:
 * la versión anterior mostraba nueve datos de los veinte que el cliente sí
 * tiene guardados. Faltaban en pantalla, entre otros, el número de cliente,
 * la zona, el tipo, la deuda total, el enganche, el total abonado, el plazo,
 * la fecha de inicio, el próximo pago, las semanas de atraso, las notas y
 * los pendientes. Apilarlos en la misma columna daba una hoja de tres
 * pantallas de alto, así que se reparten en tres pestañas y las seis
 * acciones quedan fijas abajo (ver el comentario de estructura en
 * sheet_cliente.xml).
 *
 * Kotlin sigue sin calcular nada: recibe cadenas ya formateadas por el JS
 * ("$4,550", "lun 17 ago") y las coloca. La única cuenta que hace es
 * componer el texto del badge y recortar el historial a los últimos diez.
 *
 * mostrarCliente(...) — abre la hoja con los datos del cliente.
 * Evento "accionCliente" — se dispara cuando el usuario toca un botón
 *   dentro de la hoja: { accion: "llamar"|"whatsapp"|"compartir"|"editar",
 *   clienteId: "..." }
 * Evento "cerradoCliente" — se dispara cuando la hoja se cierra, para que
 *   JS pueda limpiar su propio estado (equivalente a closeModal()).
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

    private var pagos: JSONArray = JSONArray()
    private var historialCompleto = false

    /** Se cerró (onDismiss). Ver viva(). */
    private var cerrada = false

    /**
     * v435 · LA FICHA EN GALA (Gala.FICHA): la pinta FichaHojaGala con el
     * MISMO Bundle y las MISMAS acciones. null = la ficha de tres pestañas
     * de la v432, entera (sus vistas ni se inflan en Gala).
     */
    private var gala: FichaHojaGala? = null

    /**
     * v489 · «Mandar a la PAX» (Gala.MANDAR_PAX): el permiso «Dispositivos
     * cercanos» y los pedidos de Bluetooth se hacen aquí, en la hoja
     * (CLAUDE.md §7), y lo que conteste Android vuelve a la ficha Gala.
     * Se registran en onCreate (después revienta).
     */
    private var lanzadorPermisosPax: ActivityResultLauncher<Array<String>>? = null
    private var lanzadorBluetoothPax: ActivityResultLauncher<Intent>? = null
    private var pedidoPax = ""

    companion object {
        /** Cuántos pagos se pintan antes del botón "ver todos". */
        private const val TOPE_HISTORIAL = 10

        /** v489 · Lo que se le pidió a Android para «Mandar a la PAX» (ver pedirBluetoothPax). */
        internal const val PAX_PRENDER = "prender"
        internal const val PAX_VISIBLE = "visible"

        fun nuevaInstancia(datos: Bundle): ClienteSheet {
            val hoja = ClienteSheet()
            hoja.arguments = datos
            return hoja
        }

        /** v435: también la usa la ficha Gala (FichaHojaGala). */
        internal fun decodificarFoto(dataUrl: String): Bitmap? {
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
        // v435 · La ficha en Gala. Con Gala.FICHA en false, la de tres pestañas.
        if (Gala.FICHA) return inflater.inflate(R.layout.sheet_cliente_gala, container, false)
        return inflater.inflate(R.layout.sheet_cliente, container, false)
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        if (Gala.FICHA) {
            val g = FichaHojaGala(this, view)
            gala = g
            g.montar()
            g.pintar(arguments ?: Bundle(), fotoPersonaBase64, fotoDomicilioBase64, primeraVez = true)
            return
        }
        pintar(view, arguments ?: Bundle(), primeraVez = true)
    }

    /**
     * ═══ COMPLETAR EN SITIO (v417) ═══
     *
     * Con la ficha directa, Kotlin abre esta hoja al tocar el cliente,
     * sin fotos ni pendientes (no salen del registro del cliente), y JS
     * llega después con su datosFicha de siempre. En vez de cerrarla y
     * abrir otra encima —parpadeo, pestaña perdida, y justo la carrera
     * de hojas dobles que tanto costó cerrar en ShellNav.mostrarUnaSola—
     * se vuelve a pintar ESTA MISMA con lo de JS: fotos, pendientes y
     * todos los demás campos, porque mientras dure la migración JS sigue
     * siendo la fuente de verdad.
     *
     * Se queda la pestaña en la que esté el gestor, el scroll y el
     * historial abierto con «ver todos». La barra de avance no se vuelve
     * a animar.
     *
     * Devuelve false si la hoja ya no está viva o si pintar falló; quien
     * llama cae entonces al camino de siempre (reemplazarla con la de JS).
     * No toca `arguments`: cambiarlos con el estado guardado revienta.
     */
    fun completar(datos: Bundle, fotoPersona: String, fotoDomicilio: String): Boolean {
        val v = view ?: return false
        if (!viva()) return false
        fotoPersonaBase64 = fotoPersona
        fotoDomicilioBase64 = fotoDomicilio
        return try {
            val g = gala
            if (g != null) g.pintar(datos, fotoPersona, fotoDomicilio, primeraVez = false)
            else pintar(v, datos, primeraVez = false)
            true
        } catch (err: Throwable) {
            Traza.anota("ClienteSheet.completar", err)
            false
        }
    }

    /**
     * Añadida y sin cerrarse. No se pide dialog.isShowing: al pasar la
     * app a segundo plano, DialogFragment.onStop OCULTA el diálogo sin
     * cerrarlo, y la ficha vuelve a verse al regresar. Cerrada de verdad
     * es onDismiss (cerrada) o que ya se esté quitando (isRemoving).
     */
    fun viva(): Boolean = isAdded && !isRemoving && !cerrada && view != null

    /** La clave del cliente que enseña. */
    fun clave(): String = arguments?.getString("clienteId") ?: ""

    private fun pintar(view: View, args: Bundle, primeraVez: Boolean) {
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

        // Campos nuevos. Todos opcionales: si JS todavía no los manda, su
        // fila se oculta sola y la hoja sigue funcionando igual que antes.
        val numCliente = args.getString("numCliente", "")
        val zona = args.getString("zona", "")
        val tipo = args.getString("tipo", "convenio")
        val deudaTotal = args.getString("deudaTotal", "")
        val inicial = args.getString("inicial", "")
        val totalAbonado = args.getString("totalAbonado", "")
        val saldo = args.getString("saldo", "")
        val fechaInicio = args.getString("fechaInicio", "")
        val proximoPago = args.getString("proximoPago", "")
        val semanasAtraso = args.getInt("semanasAtraso", 0)
        val montoAtraso = args.getString("montoAtraso", "")
        val notas = args.getString("notas", "")
        val pendientesJson = args.getString("pendientesJson", "[]")

        val esRuta = tipo.equals("ruta", ignoreCase = true) || estado == "ruta"

        view.findViewById<TextView>(R.id.sheetNombre).text = nombre

        // BADGE FUSIONADO: el estado y el atraso en un solo aviso rojo
        // ("Vencido · 3 semanas") en vez de dos señales rojas pegadas una
        // debajo de la otra. Con atraso siempre manda la paleta de vencido —
        // tres semanas sin pagar es vencido, diga lo que diga el estado que
        // venga calculado.
        val tvEstado = view.findViewById<TextView>(R.id.sheetEstado)
        val textoSemanas = when {
            semanasAtraso <= 0 -> ""
            semanasAtraso == 1 -> "1 semana"
            else -> "$semanasAtraso semanas"
        }
        tvEstado.text = when {
            textoSemanas.isBlank() -> estadoTexto
            estadoTexto.isBlank() -> textoSemanas
            else -> "$estadoTexto · $textoSemanas"
        }
        tvEstado.visibility = if (tvEstado.text.isNullOrBlank()) View.GONE else View.VISIBLE
        // Los colores salen del TEMA, no en hexadecimal. Con un hex fijo,
        // el Modo Sol —que sube el contraste para leer bajo el sol— no
        // puede tocarlos, y el estado del cliente es justo lo que no se
        // puede perder de vista a mediodía.
        val (fondoBadge, colorTextoBadge) = when {
            // Tres semanas sin pagar es vencido, diga lo que diga el
            // estado calculado.
            semanasAtraso > 0 -> R.drawable.ns_bg_badge_vencido to R.color.cau_peligro
            estado == "vencido" -> R.drawable.ns_bg_badge_vencido to R.color.cau_peligro
            estado == "liquidado" -> R.drawable.ns_bg_badge_liquidado to R.color.cau_exito
            estado == "ruta" -> R.drawable.ns_bg_badge_ruta to R.color.cau_info
            else -> R.drawable.ns_bg_badge_activo to R.color.cau_primary
        }
        tvEstado.setBackgroundResource(fondoBadge)
        tvEstado.setTextColor(ContextCompat.getColor(requireContext(), colorTextoBadge))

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
        } else {
            val diametroPx = (56 * resources.displayMetrics.density).toInt()
            ivPersona.setImageBitmap(crearAvatarIniciales(iniciales(nombre), colorCliente(clienteId), diametroPx))
        }

        // ===== RESUMEN =====
        val grupoSaldoCifra = view.findViewById<View>(R.id.grupoSaldoCifra)
        val tvSaldoCifra = view.findViewById<TextView>(R.id.sheetSaldoCifra)
        // 'saldo' llega como cifra limpia ("$4,550"); 'saldoTexto' es el
        // renglón viejo ("Saldo pendiente: $4,550"), que ya no sirve aquí
        // porque la etiqueta está en su propia línea — de él solo se
        // rescata lo que va después de los dos puntos.
        tvSaldoCifra.text = when {
            saldo.isNotBlank() -> saldo
            saldoTexto.contains(":") -> saldoTexto.substringAfter(":").trim()
            else -> saldoTexto
        }
        grupoSaldoCifra.visibility = if (mostrarSaldo && !tvSaldoCifra.text.isNullOrBlank()) View.VISIBLE else View.GONE

        view.findViewById<TextView>(R.id.sheetCuotaCifra).text = cuota

        ponerFila(view, R.id.sheetNumCliente, R.id.filaNumCliente, if (numCliente.isNotBlank()) "#$numCliente" else "")
        ponerFila(view, R.id.sheetTelefono, R.id.filaTelefono, telefono)
        ponerFila(view, R.id.sheetZona, R.id.filaZona, zona)
        view.findViewById<TextView>(R.id.sheetTipo).text = if (esRuta) "Ruta" else "Convenio"
        ponerFila(view, R.id.sheetDomicilio, R.id.filaDomicilio, domicilio)
        ponerFila(view, R.id.sheetZonaOriginal, R.id.filaZonaOriginal, zonaOriginal)

        val tvComoLlegar = view.findViewById<TextView>(R.id.sheetComoLlegar)
        tvComoLlegar.visibility = if (domicilio.isNotBlank()) View.VISIBLE else View.GONE
        tvComoLlegar.setOnClickListener {
            onAccion?.invoke("verMapa", clienteId, emptyMap())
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

        val grupoNotas = view.findViewById<View>(R.id.grupoNotas)
        if (notas.isNotBlank()) {
            view.findViewById<TextView>(R.id.sheetNotas).text = notas
            grupoNotas.visibility = View.VISIBLE
        } else {
            grupoNotas.visibility = View.GONE
        }

        pintarPendientes(view, pendientesJson)

        // ===== CONVENIO / RUTA =====
        val tvCifra1Etiqueta = view.findViewById<TextView>(R.id.sheetCifra1Etiqueta)
        val tvCifra1 = view.findViewById<TextView>(R.id.sheetCifra1)
        if (esRuta) {
            // Un cliente de ruta no tiene deuda total ni plazo: paga cada
            // semana mientras siga en ruta. La cifra que sí lo describe es
            // su cuota.
            tvCifra1Etiqueta.text = "Cuota semanal"
            tvCifra1.text = cuota
        } else {
            tvCifra1Etiqueta.text = "Deuda total"
            tvCifra1.text = deudaTotal
        }
        (tvCifra1.parent as? View)?.visibility =
            if (tvCifra1.text.isNullOrBlank()) View.INVISIBLE else View.VISIBLE

        view.findViewById<TextView>(R.id.sheetTotalAbonado).text =
            if (totalAbonado.isNotBlank()) totalAbonado else sumarPagos(historialJson)

        ponerFila(view, R.id.sheetInicial, R.id.filaInicial, if (esRuta) "" else inicial)
        ponerFila(view, R.id.sheetSaldo, R.id.filaSaldo, if (esRuta) "" else tvSaldoCifra.text.toString())
        view.findViewById<TextView>(R.id.sheetCuota).text = cuota
        view.findViewById<TextView>(R.id.sheetDiaPago).text = diaPago
        view.findViewById<TextView>(R.id.sheetFechaInicioEtiqueta).text =
            if (esRuta) "En ruta desde" else "Fecha de inicio"
        ponerFila(view, R.id.sheetFechaInicio, R.id.filaFechaInicio, fechaInicio)
        ponerFila(view, R.id.sheetProximoPago, R.id.filaProximoPago, proximoPago)

        val filaAtraso = view.findViewById<View>(R.id.filaAtraso)
        if (semanasAtraso > 0) {
            view.findViewById<TextView>(R.id.sheetAtraso).text =
                if (montoAtraso.isNotBlank()) "$textoSemanas · $montoAtraso" else textoSemanas
            filaAtraso.visibility = View.VISIBLE
        } else {
            filaAtraso.visibility = View.GONE
        }

        // Plazo — oculto en clientes de ruta (no llevan un número fijo de
        // pagos), igual que antes.
        val grupoProgreso = view.findViewById<View>(R.id.sheetProgresoGrupo)
        if (!esRuta && mostrarProgreso && pagosTotal > 0) {
            grupoProgreso.visibility = View.VISIBLE
            view.findViewById<TextView>(R.id.sheetProgresoTexto).text =
                "$pagosHechos de $pagosTotal pagos · $pagosPct%"
            val barraProgreso = view.findViewById<ProgressBar>(R.id.sheetProgresoBarra)
            if (primeraVez) {
                barraProgreso.progress = 0
                ObjectAnimator.ofInt(barraProgreso, "progress", 0, pagosPct).apply {
                    duration = 500
                    startDelay = 150
                    interpolator = DecelerateInterpolator()
                }.start()
            } else {
                barraProgreso.progress = pagosPct
            }
        } else {
            grupoProgreso.visibility = View.GONE
        }

        // ===== HISTORIAL =====
        pagos = try { JSONArray(historialJson) } catch (e: Exception) { JSONArray() }
        // Al completar en sitio, si el gestor ya abrió «ver todos», se queda abierto.
        if (primeraVez || !historialCompleto) historialCompleto = pagos.length() <= TOPE_HISTORIAL
        view.findViewById<TextView>(R.id.sheetHistorialTotal).text =
            if (totalAbonado.isNotBlank()) totalAbonado else sumarPagos(historialJson)
        pintarHistorial(view)

        // ===== PESTAÑAS =====
        val tabResumen = view.findViewById<TextView>(R.id.tabResumen)
        val tabConvenio = view.findViewById<TextView>(R.id.tabConvenio)
        val tabHistorial = view.findViewById<TextView>(R.id.tabHistorial)
        tabConvenio.text = if (esRuta) "Ruta" else "Convenio"
        tabResumen.setOnClickListener { activarTab(view, 0) }
        tabConvenio.setOnClickListener { activarTab(view, 1) }
        tabHistorial.setOnClickListener { activarTab(view, 2) }
        // Al completar en sitio no se toca la pestaña: activarTab la
        // cambiaría y subiría el scroll.
        if (primeraVez) activarTab(view, 0, animar = false)

        // ===== ACCIONES =====
        val btnNoContactable = view.findViewById<TextView>(R.id.btnNoContactable)
        btnNoContactable.text = if (esNoContactable) "Reactivar" else "No contactable"
        btnNoContactable.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK)
            onAccion?.invoke(if (esNoContactable) "reactivar" else "noContactable", clienteId, emptyMap())
            dismiss()
        }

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
        // ═══ ELIMINAR — CON CONFIRMACIÓN NATIVA ═══
        //
        // La confirmación se pregunta AQUÍ, en Kotlin, y no en JS.
        //
        // eliminarCliente() en JS usa confirm(), y confirm() es un
        // diálogo del navegador: sale dentro del WebView, que está
        // DEBAJO de esta hoja. El gestor no lo vería nunca — y el
        // borrado se quedaría esperando una respuesta que nadie puede
        // dar. Es la misma trampa que hace que el menú ⋮ de Cartera no
        // haga nada.
        //
        // Así que se pregunta con un diálogo nativo y solo se avisa a JS
        // cuando ya está confirmado. JS borra sin volver a preguntar.
        view.findViewById<Button>(R.id.btnEliminar).setOnClickListener {
            // android.app.AlertDialog, no el de Material: es el que ya usan
            // NativeSheetPlugin y NuevoClienteSheet en este mismo proyecto
            // y el que está probado contra Theme.ConvAU. Mezclar
            // generaciones de diálogo es donde viven los cierres raros.
            AlertDialog.Builder(requireContext())
                .setTitle("¿Eliminar a $nombre?")
                .setMessage(
                    "Se borra el cliente y todo su historial de pagos. " +
                        "No se puede deshacer."
                )
                .setNegativeButton("Cancelar", null)
                .setPositiveButton("Eliminar") { _, _ ->
                    onAccion?.invoke("eliminar", clienteId, emptyMap())
                    dismiss()
                }
                .show()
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
     * Pone el valor de una fila etiqueta/valor y esconde la fila completa si
     * no hay dato. Es lo que permite que los campos nuevos sean opcionales:
     * una ficha sin fecha de inicio no muestra una fila vacía ni un guion,
     * simplemente no tiene esa fila.
     */
    private fun ponerFila(raiz: View, idValor: Int, idFila: Int?, valor: String) {
        val tv = raiz.findViewById<TextView>(idValor)
        tv.text = valor
        val fila = if (idFila != null) raiz.findViewById<View>(idFila) else null
        val visible = if (valor.isNotBlank()) View.VISIBLE else View.GONE
        if (fila != null) fila.visibility = visible else tv.visibility = visible
    }

    /**
     * Cambia de pestaña: enseña un grupo, esconde los otros dos, y sube el
     * scroll — sin esto, entrar a Historial desde el final de Resumen
     * empieza a media lista.
     *
     * El subrayado se aplica por código y no en el XML porque el estado
     * activo cambia en caliente; ns_bg_tab_activa es solo la línea de 2dp.
     */
    private fun activarTab(raiz: View, cual: Int, animar: Boolean = true) {
        val grupos = listOf(R.id.grupoResumen, R.id.grupoConvenio, R.id.grupoHistorial)
        val tabs = listOf(R.id.tabResumen, R.id.tabConvenio, R.id.tabHistorial)

        val contenedor = raiz.findViewById<NestedScrollView>(R.id.sheetScroll)
        if (animar) {
            // Mismo TransitionManager que ya usan las otras hojas para sus
            // bloques condicionales: la hoja crece o se encoge al alto de la
            // pestaña en vez de brincar de golpe.
            (raiz as? ViewGroup)?.let {
                TransitionManager.beginDelayedTransition(it, AutoTransition().setDuration(180))
            }
        }

        grupos.forEachIndexed { i, id ->
            raiz.findViewById<View>(id).visibility = if (i == cual) View.VISIBLE else View.GONE
        }
        val padBottom = (9 * resources.displayMetrics.density).toInt()
        tabs.forEachIndexed { i, id ->
            val tv = raiz.findViewById<TextView>(id)
            val activo = i == cual
            // Del TEMA, no en hexadecimal: con un color fijo, el Modo Sol
            // —que sube el contraste para leer bajo el sol de mediodía—
            // no puede cambiarlo y la pestaña activa se pierde justo
            // cuando más falta hace distinguirla.
            tv.setTextColor(
                ContextCompat.getColor(
                    requireContext(),
                    if (activo) R.color.cau_on_surface else R.color.cau_on_surface_muted,
                )
            )
            tv.setTypeface(null, if (activo) Typeface.BOLD else Typeface.NORMAL)
            if (activo) tv.setBackgroundResource(R.drawable.ns_bg_tab_activa) else tv.background = null
            // setBackgroundResource puede reescribir el padding del View, así
            // que el de abajo (el aire entre el texto y el subrayado) se
            // vuelve a poner siempre.
            tv.setPadding(0, 0, 0, padBottom)
        }
        contenedor.scrollTo(0, 0)
    }

    /** Suma los montos del historial — solo se usa si JS no manda totalAbonado. */
    private fun sumarPagos(historialJson: String): String {
        val arr = try { JSONArray(historialJson) } catch (e: Exception) { return "" }
        if (arr.length() == 0) return ""
        var total = 0.0
        for (i in 0 until arr.length()) {
            total += arr.optJSONObject(i)?.optDouble("monto", 0.0) ?: 0.0
        }
        return "$" + String.format("%,.0f", total)
    }

    /**
     * Compromisos de pago y notas con fecha, al final de Resumen. Lista
     * completa, no un contador: en la puerta lo que sirve es leer qué
     * prometió el cliente la vez pasada, no saber que prometió algo.
     */
    private fun pintarPendientes(raiz: View, pendientesJson: String) {
        val grupo = raiz.findViewById<View>(R.id.grupoPendientes)
        val lista = raiz.findViewById<LinearLayout>(R.id.sheetPendientesLista)
        lista.removeAllViews()

        val arr = try { JSONArray(pendientesJson) } catch (e: Exception) { JSONArray() }
        if (arr.length() == 0) {
            grupo.visibility = View.GONE
            return
        }
        grupo.visibility = View.VISIBLE
        raiz.findViewById<TextView>(R.id.sheetPendientesTotal).text = arr.length().toString()

        val ctx = requireContext()
        val separacion = (10 * resources.displayMetrics.density).toInt()
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            val fila = LayoutInflater.from(ctx)
                .inflate(R.layout.sheet_pendiente_fila, lista, false)
            fila.findViewById<TextView>(R.id.pendFecha).text = obj.optString("fecha", "")
            val monto = obj.optString("monto", "")
            val tvMonto = fila.findViewById<TextView>(R.id.pendMonto)
            tvMonto.text = monto
            tvMonto.visibility = if (monto.isNotBlank()) View.VISIBLE else View.GONE
            fila.findViewById<TextView>(R.id.pendTexto).text = obj.optString("texto", "")
            if (i > 0) {
                (fila.layoutParams as? LinearLayout.LayoutParams)?.topMargin = separacion
            }
            lista.addView(fila)
        }
    }

    /**
     * Historial de pagos — los últimos diez y un botón para ver todos. Un
     * convenio de dos años trae cien pagos: pintarlos todos de entrada hace
     * que la pestaña abra con cien filas y que el gestor tenga que
     * desplazarse para nada.
     */
    private fun pintarHistorial(raiz: View) {
        val lista = raiz.findViewById<LinearLayout>(R.id.sheetHistorialLista)
        val titulo = raiz.findViewById<TextView>(R.id.sheetHistorialTitulo)
        val btnVerTodo = raiz.findViewById<TextView>(R.id.btnVerTodoHistorial)
        val vacio = raiz.findViewById<TextView>(R.id.sheetHistorialVacio)
        lista.removeAllViews()

        val total = pagos.length()
        if (total == 0) {
            titulo.text = "Historial"
            lista.visibility = View.GONE
            btnVerTodo.visibility = View.GONE
            vacio.visibility = View.VISIBLE
            raiz.findViewById<TextView>(R.id.sheetHistorialTotal).visibility = View.GONE
            return
        }
        vacio.visibility = View.GONE
        lista.visibility = View.VISIBLE

        val cuantos = if (historialCompleto) total else minOf(TOPE_HISTORIAL, total)
        titulo.text = if (historialCompleto) {
            if (total == 1) "Historial · 1 pago" else "Historial · $total pagos"
        } else {
            "Últimos $cuantos pagos"
        }

        val ctx = requireContext()
        for (i in 0 until cuantos) {
            val obj = pagos.optJSONObject(i) ?: continue
            val monto = obj.optDouble("monto", 0.0)
            val nota = obj.optString("nota", "")
            val fila = LayoutInflater.from(ctx)
                .inflate(R.layout.sheet_historial_fila, lista, false)
            fila.findViewById<TextView>(R.id.filaMonto).text = "$" + String.format("%,.0f", monto)
            fila.findViewById<TextView>(R.id.filaFecha).text = obj.optString("fecha", "")
            val tvNota = fila.findViewById<TextView>(R.id.filaNota)
            tvNota.text = nota
            tvNota.visibility = if (nota.isNotBlank()) View.VISIBLE else View.GONE
            lista.addView(fila)
        }

        if (historialCompleto) {
            btnVerTodo.visibility = View.GONE
        } else {
            btnVerTodo.visibility = View.VISIBLE
            btnVerTodo.text = "Ver los $total pagos"
            btnVerTodo.setOnClickListener {
                historialCompleto = true
                (lista.parent as? ViewGroup)?.let {
                    TransitionManager.beginDelayedTransition(it, AutoTransition().setDuration(200))
                }
                pintarHistorial(raiz)
            }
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

    // ── v435 · Lo que la ficha Gala le pide a la hoja ─────────────────

    /** Una acción de la ficha por el camino de siempre (onAccion → AccionesFicha o JS). */
    internal fun accionGala(accion: String, clienteId: String, cerrar: Boolean) {
        onAccion?.invoke(accion, clienteId, emptyMap())
        if (cerrar) cerrarGala()
    }

    internal fun cerrarGala() {
        try { dismissAllowingStateLoss() } catch (err: Throwable) { Traza.anota("ClienteSheet.cerrarGala", err) }
    }

    /** El cobro: el mismo diálogo de monto y nota que la ficha de antes. */
    internal fun cobroGala(clienteId: String, cuota: String) = mostrarDialogoCobro(clienteId, cuota)

    /**
     * Eliminar, con la MISMA pregunta nativa que la ficha de antes (ver el
     * comentario de btnEliminar: confirm() de JS quedaría debajo de esta
     * hoja). Solo se avisa cuando ya está confirmado.
     */
    internal fun eliminarGala(nombre: String, clienteId: String) {
        try {
            AlertDialog.Builder(requireContext())
                .setTitle("¿Eliminar a $nombre?")
                .setMessage(
                    "Se borra el cliente y todo su historial de pagos. " +
                        "No se puede deshacer."
                )
                .setNegativeButton("Cancelar", null)
                .setPositiveButton("Eliminar") { _, _ ->
                    onAccion?.invoke("eliminar", clienteId, emptyMap())
                    dismiss()
                }
                .show()
        } catch (err: Throwable) {
            Traza.avisa("ficha.eliminar", "No se pudo mostrar la pregunta para eliminar (" +
                (err.message ?: err.javaClass.simpleName) + "). No se borró nada.")
        }
    }

    /** v489 · Pide «Dispositivos cercanos» para mandar a la PAX. null = se preguntó; si no, por qué no. */
    internal fun pedirPermisosPax(permisos: Array<String>): String? {
        val l = lanzadorPermisosPax ?: return "la hoja no trae el pedido de permisos"
        return try {
            l.launch(permisos)
            null
        } catch (err: Throwable) {
            Traza.anota("ClienteSheet.permisosPax", err)
            err.message ?: err.javaClass.simpleName
        }
    }

    /**
     * v489 · Prender el Bluetooth (PAX_PRENDER) o hacer visible el celular
     * (PAX_VISIBLE). null = Android preguntó; si no, por qué no.
     */
    internal fun pedirBluetoothPax(intent: Intent, pedido: String): String? {
        val l = lanzadorBluetoothPax ?: return "la hoja no trae el pedido de Bluetooth"
        return try {
            pedidoPax = pedido
            l.launch(intent)
            null
        } catch (err: Throwable) {
            Traza.anota("ClienteSheet.bluetoothPax", err)
            err.message ?: err.javaClass.simpleName
        }
    }

    override fun onStop() {
        super.onStop()
        gala?.alParar()
    }

    override fun onDismiss(dialog: DialogInterface) {
        cerrada = true
        Traza.anota("ficha.onDismiss", "hoja=${System.identityHashCode(this)}")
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
        // v435 · En Gala la ficha mide lo que la pantalla y trae su propio
        // fondo con las esquinas redondeadas: la caja de la hoja va sin el
        // suyo.
        val g = gala ?: return
        try {
            bottomSheet.background = null
            bottomSheet.layoutParams = bottomSheet.layoutParams.apply { height = ViewGroup.LayoutParams.MATCH_PARENT }
        } catch (err: Throwable) {
            Traza.anota("ClienteSheet.galaAlto", err)
        }
        g.alArrancar()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // ═══ NO SOBREVIVE A LA RECREACIÓN, Y ES A PROPÓSITO ═══
        //
        // Android restaura los DialogFragment cuando recrea su Activity
        // —al matarla en segundo plano y volver a ella, por ejemplo—.
        // Pero esta hoja recibe sus enlaces DESDE FUERA (onAccion,
        // onCerrar, las fotos, el webView) y esos no se restauran.
        //
        // Lo que vuelve es una hoja ZOMBI: se ve, tapa, y sus botones no
        // hacen nada. Y aparece en un FragmentManager nuevo que
        // ShellNav no conoce, así que mostrarUnaSola no la descarta —
        // de ahí "la misma ficha abierta hasta 3 veces, debajo de todo",
        // que van saliendo al ir hacia atrás.
        //
        // Se cierra sola. Reabrirla cuesta un toque; una hoja muerta
        // encima cuesta la jornada.
        if (savedInstanceState != null) {
            Traza.anota("ficha.zombi", "hoja=${System.identityHashCode(this)} — restaurada por Android, se autocierra")
            // v536 · Si Android mató la app, la que se relanza la vuelve a abrir
            // de verdad, sin el toque (ArranqueNativo.VOLVER_DONDE_IBA).
            ArranqueNativo.anotarFichaRestaurada(clave())
            try { dismissAllowingStateLoss() } catch (err: Throwable) { Traza.anota("ClienteSheet.restaurada", err) }
        } else {
            Traza.anota("ficha.onCreate", "hoja=${System.identityHashCode(this)}")
        }
        if (Gala.FICHA && Gala.MANDAR_PAX) {
            lanzadorPermisosPax = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
                // Lo que vale es lo concedido ahora, no el mapa (llega vacío si se interrumpió la pregunta).
                if (isAdded) gala?.alPermisosPax()
            }
            lanzadorBluetoothPax = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
                if (!isAdded) return@registerForActivityResult
                if (pedidoPax == PAX_VISIBLE) gala?.alVisiblePax(r.resultCode)
                else gala?.alPrenderPax(r.resultCode == Activity.RESULT_OK)
            }
        }
    }

}
