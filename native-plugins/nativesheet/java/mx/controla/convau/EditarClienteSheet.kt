package mx.controla.convau

import android.content.DialogInterface
import android.graphics.Color
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.transition.AutoTransition
import android.transition.TransitionManager
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.Spinner
import android.widget.TextView
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.bottomsheet.BottomSheetDialogFragment
import com.google.android.material.datepicker.MaterialDatePicker
import com.google.android.material.snackbar.Snackbar
import org.json.JSONArray
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

/**
 * Formulario nativo de "Editar cliente" — tercera pieza del piloto de
 * migración, mismo criterio que NuevoClienteSheet: cubre SOLO lo que se
 * escribe/elige a mano (datos, condiciones, zona, domicilio como texto,
 * notas). Ubicación en mapa/GPS y fotos siguen viviendo en el formulario
 * HTML de siempre — el botón "Ubicación y fotos" de aquí abajo destapa
 * ese mismo formulario ya precargado en vez de reconstruir mapa/cámara.
 *
 * A diferencia de "Nuevo cliente", esta hoja SÍ dispara el guardado real:
 * al tocar "Guardar cambios" entrega los datos a JS (evento
 * "guardarEdicionCliente"), que rellena los campos ocultos del formulario
 * HTML de edición (#e-...) y llama directamente a la función existente
 * guardarEdicion() — esa función protegida (validación, Firebase, badges
 * de sync) no se toca ni se duplica aquí.
 */
class EditarClienteSheet : BottomSheetDialogFragment() {

    var onGuardar: ((datos: Map<String, String>) -> Unit)? = null
    var onMasOpciones: ((clienteId: String) -> Unit)? = null
    var onCancelar: (() -> Unit)? = null

    private var tipoActual = "convenio"
    private var fechaSeleccionada = ""
    private var clienteId = ""

    companion object {
        fun nuevaInstancia(datos: Bundle): EditarClienteSheet {
            val hoja = EditarClienteSheet()
            hoja.arguments = datos
            return hoja
        }
    }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        return inflater.inflate(R.layout.sheet_editar_cliente, container, false)
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        val args = arguments ?: Bundle()
        clienteId = args.getString("clienteId", "")
        tipoActual = args.getString("tipo", "convenio").ifBlank { "convenio" }
        fechaSeleccionada = args.getString("fecha", "")

        val campoNombre = view.findViewById<EditText>(R.id.campoNombre)
        val campoTelefono = view.findViewById<EditText>(R.id.campoTelefono)
        val btnTipoConvenio = view.findViewById<TextView>(R.id.btnTipoConvenio)
        val btnTipoRuta = view.findViewById<TextView>(R.id.btnTipoRuta)
        val grupoCondiciones = view.findViewById<View>(R.id.grupoCondicionesConvenio)
        val campoDeuda = view.findViewById<EditText>(R.id.campoDeuda)
        val campoInicial = view.findViewById<EditText>(R.id.campoInicial)
        val campoNpagos = view.findViewById<EditText>(R.id.campoNpagos)
        val campoCuota = view.findViewById<EditText>(R.id.campoCuota)
        val campoFecha = view.findViewById<TextView>(R.id.campoFecha)
        val tvResumen = view.findViewById<TextView>(R.id.tvResumen)
        val spinnerDia = view.findViewById<Spinner>(R.id.spinnerDia)
        val spinnerZona = view.findViewById<Spinner>(R.id.spinnerZona)
        val campoDomicilio = view.findViewById<EditText>(R.id.campoDomicilio)
        val campoNotas = view.findViewById<EditText>(R.id.campoNotas)

        campoNombre.setText(args.getString("nombre", ""))
        campoTelefono.setText(args.getString("telefono", ""))
        campoDeuda.setText(args.getString("deuda", "").ifBlank { null })
        campoInicial.setText(args.getString("inicial", "0"))
        campoNpagos.setText(args.getString("npagos", "").ifBlank { null })
        campoCuota.setText(args.getString("cuota", "").ifBlank { null })
        campoDomicilio.setText(args.getString("domicilio", ""))
        campoNotas.setText(args.getString("notas", ""))

        // v421: «Miercoles» o «lunes» son el de la lista; uno que de verdad no
        // casa se conserva como opción de más. Antes todos caían en «Lunes».
        val diaActual = FormularioCliente.diaParaEditar(args.getString("diaPago", "Lunes"))
        val dias = FormularioCliente.opcionesDeDia(diaActual)
        spinnerDia.adapter = ArrayAdapter(requireContext(), R.layout.ns_item_spinner, dias)
        spinnerDia.setSelection(dias.indexOf(diaActual).coerceAtLeast(0))

        val zonasList = mutableListOf("— Sin zona —")
        try {
            val arr = JSONArray(args.getString("zonasJson", "[]"))
            for (i in 0 until arr.length()) zonasList.add(arr.getString(i))
        } catch (e: Exception) { /* sin zonas, se queda solo con el placeholder */ }
        spinnerZona.adapter = ArrayAdapter(requireContext(), R.layout.ns_item_spinner, zonasList)
        val zonaActual = args.getString("zona", "")
        if (zonaActual.isNotBlank()) {
            val pos = zonasList.indexOf(zonaActual)
            if (pos >= 0) spinnerZona.setSelection(pos)
        }

        if (fechaSeleccionada.isNotBlank()) {
            try {
                val partes = fechaSeleccionada.split("-").map { it.toInt() }
                campoFecha.text = String.format(Locale.US, "%02d/%02d/%04d", partes[2], partes[1], partes[0])
                campoFecha.setTextColor(Color.parseColor("#F5F3EF"))
            } catch (e: Exception) { /* fecha guardada en formato inesperado, se deja el placeholder */ }
        }

        fun actualizarTipoUI() {
            val esConvenio = tipoActual == "convenio"
            btnTipoConvenio.setBackgroundResource(if (esConvenio) R.drawable.ns_bg_btn_primario else R.drawable.ns_bg_btn_secundario)
            btnTipoRuta.setBackgroundResource(if (!esConvenio) R.drawable.ns_bg_btn_primario else R.drawable.ns_bg_btn_secundario)
            btnTipoConvenio.setTextColor(Color.parseColor(if (esConvenio) "#0C0E0D" else "#F5F3EF"))
            btnTipoRuta.setTextColor(Color.parseColor(if (!esConvenio) "#0C0E0D" else "#F5F3EF"))
            (grupoCondiciones.parent as? ViewGroup)?.let {
                TransitionManager.beginDelayedTransition(it, AutoTransition().setDuration(220))
            }
            grupoCondiciones.visibility = if (esConvenio) View.VISIBLE else View.GONE
        }

        fun actualizarResumen() {
            val padreResumen = tvResumen.parent as? ViewGroup
            fun ocultarResumen() {
                if (tvResumen.visibility != View.GONE) {
                    padreResumen?.let { TransitionManager.beginDelayedTransition(it, AutoTransition().setDuration(180)) }
                }
                tvResumen.visibility = View.GONE
            }
            if (tipoActual == "ruta") { ocultarResumen(); return }
            val deuda = campoDeuda.text.toString().toDoubleOrNull() ?: 0.0
            val inicial = campoInicial.text.toString().toDoubleOrNull() ?: 0.0
            val npagos = campoNpagos.text.toString().toIntOrNull() ?: 0
            val cuota = campoCuota.text.toString().toDoubleOrNull() ?: 0.0
            if (deuda == 0.0 && npagos == 0 && cuota == 0.0) { ocultarResumen(); return }
            val totalCuotas = npagos * cuota
            val totalConvenio = inicial + totalCuotas
            var terminaTxt = ""
            if (fechaSeleccionada.isNotBlank() && npagos > 0) {
                try {
                    val partes = fechaSeleccionada.split("-").map { it.toInt() }
                    val cal = Calendar.getInstance()
                    cal.set(partes[0], partes[1] - 1, partes[2])
                    cal.add(Calendar.DAY_OF_YEAR, npagos * 7)
                    terminaTxt = String.format(" · termina ~ %02d/%02d/%04d", cal.get(Calendar.DAY_OF_MONTH), cal.get(Calendar.MONTH) + 1, cal.get(Calendar.YEAR))
                } catch (e: Exception) { /* fecha mal formada, se omite la proyección */ }
            }
            if (tvResumen.visibility != View.VISIBLE) {
                padreResumen?.let { TransitionManager.beginDelayedTransition(it, AutoTransition().setDuration(180)) }
            }
            tvResumen.visibility = View.VISIBLE
            tvResumen.text = "$npagos pagos de \$${"%,.0f".format(cuota)} (\$${"%,.0f".format(totalCuotas)} en cuotas)" +
                (if (inicial > 0) " + \$${"%,.0f".format(inicial)} inicial" else "") +
                " = \$${"%,.0f".format(totalConvenio)} total$terminaTxt"
        }

        btnTipoConvenio.setOnClickListener { tipoActual = "convenio"; actualizarTipoUI(); actualizarResumen() }
        btnTipoRuta.setOnClickListener { tipoActual = "ruta"; actualizarTipoUI(); actualizarResumen() }

        val watcher = object : TextWatcher {
            override fun afterTextChanged(s: Editable?) { actualizarResumen() }
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
        }
        campoDeuda.addTextChangedListener(watcher)
        campoInicial.addTextChangedListener(watcher)
        campoNpagos.addTextChangedListener(watcher)
        campoCuota.addTextChangedListener(watcher)

        campoFecha.setOnClickListener {
            mostrarSelectorFecha(fechaSeleccionada) { iso, visible ->
                fechaSeleccionada = iso
                campoFecha.text = visible
                campoFecha.setTextColor(Color.parseColor("#F5F3EF"))
                actualizarResumen()
            }
        }

        view.findViewById<View>(R.id.btnMasOpciones).setOnClickListener {
            onMasOpciones?.invoke(clienteId)
            dismiss()
        }

        actualizarTipoUI()
        actualizarResumen()

        view.findViewById<Button>(R.id.btnGuardarEdicion).setOnClickListener { boton ->
            val nombre = campoNombre.text.toString().trim()
            val tel = campoTelefono.text.toString().trim()
            if (nombre.isBlank() || tel.isBlank()) {
                Snackbar.make(view, "Completa nombre y teléfono.", Snackbar.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            if (tipoActual == "convenio") {
                // v421: «5,000» (deuda guardada como texto) se lee sin
                // separadores, como guardarEdicion; antes se rechazaba aquí.
                val deudaOk = FormularioCliente.sinSeparadores(campoDeuda.text.toString()).toDoubleOrNull()
                val npagosOk = campoNpagos.text.toString().toIntOrNull()
                val cuotaOk = FormularioCliente.sinSeparadores(campoCuota.text.toString()).toDoubleOrNull()
                if (deudaOk == null || deudaOk <= 0.0 || npagosOk == null || npagosOk <= 0 || cuotaOk == null || cuotaOk <= 0.0) {
                    Snackbar.make(view, "Completa deuda, número de pagos y cuota — todos mayores a 0.", Snackbar.LENGTH_LONG).show()
                    return@setOnClickListener
                }
            }
            val zonaSeleccionada = if (spinnerZona.selectedItemPosition > 0) spinnerZona.selectedItem.toString() else ""
            val datos = mapOf(
                "clienteId" to clienteId,
                "nombre" to nombre,
                "telefono" to tel,
                "tipo" to tipoActual,
                "deuda" to campoDeuda.text.toString(),
                "inicial" to campoInicial.text.toString(),
                "npagos" to campoNpagos.text.toString(),
                "cuota" to campoCuota.text.toString(),
                "fecha" to fechaSeleccionada,
                "diaPago" to (spinnerDia.selectedItem?.toString() ?: "Lunes"),
                "zona" to zonaSeleccionada,
                "domicilio" to campoDomicilio.text.toString().trim(),
                "notas" to campoNotas.text.toString()
            )
            // "Guardando…" antes de cerrar: a diferencia de Nuevo cliente
            // (que solo entrega datos a otra vista), aquí sí hay una
            // escritura real a Firebase de por medio (guardarEdicion()), así
            // que un pequeño respiro táctil evita que la hoja desaparezca
            // en seco justo cuando el gestor tocó "Guardar". No se dispara
            // ninguna confirmación de éxito falsa — eso lo sigue avisando el
            // JS cuando Firebase de verdad responde.
            boton.isEnabled = false
            (boton as? TextView)?.text = "Guardando…"
            boton.postDelayed({
                onGuardar?.invoke(datos)
                // Diferido 260 ms: en ese rato la pantalla de debajo pudo
                // cambiar y un dismiss() sobre un FragmentManager que ya
                // guardo estado lanza IllegalStateException. Lo cazo
                // `herramientas/cierre-diferido.py` despues de que el mismo
                // fallo tirara la app al terminar el revelado del login.
                try { dismissAllowingStateLoss() }
                catch (err: Throwable) { Traza.anota("EditarClienteSheet.guardar", err) }
            }, 260)
        }
        view.findViewById<View>(R.id.btnCancelarEditar).setOnClickListener {
            dismiss()
        }
    }

    override fun onDismiss(dialog: DialogInterface) {
        super.onDismiss(dialog)
        onCancelar?.invoke()
    }

    // Mismo criterio que NuevoClienteSheet: sin esto, un formulario largo
    // como este abre "a medias" y hay que arrastrar para ver el resto.
    override fun onStart() {
        super.onStart()
        val d = dialog as? BottomSheetDialog ?: return
        val bottomSheet = d.findViewById<View>(com.google.android.material.R.id.design_bottom_sheet) ?: return
        val behavior = BottomSheetBehavior.from(bottomSheet)
        behavior.state = BottomSheetBehavior.STATE_EXPANDED
        behavior.skipCollapsed = true
    }

    /** Mismo MaterialDatePicker que NuevoClienteSheet — ver el comentario ahí. */
    private fun mostrarSelectorFecha(fechaInicialIso: String, onSeleccion: (iso: String, visible: String) -> Unit) {
        val utc = Calendar.getInstance(TimeZone.getTimeZone("UTC"))
        // .setTheme() NO es cosmético: sin él, MaterialDatePicker toma el
        // tema de la Activity que lo aloja (MainActivity, con el AppTheme
        // de Capacitor heredado de Theme.AppCompat) y LANZA excepción en
        // vez de degradar. Crash real capturado en campo — ver el
        // comentario de ThemeOverlay.ConvAU.Calendario en theme_convau.xml.
        val builder = MaterialDatePicker.Builder.datePicker()
            .setTheme(R.style.ThemeOverlay_ConvAU_Calendario)
            .setTitleText("Fecha inicio del convenio")
        if (fechaInicialIso.isNotBlank()) {
            try {
                val partes = fechaInicialIso.split("-").map { it.toInt() }
                utc.clear()
                utc.set(partes[0], partes[1] - 1, partes[2])
                builder.setSelection(utc.timeInMillis)
            } catch (e: Exception) { /* se abre en el mes actual */ }
        }
        val picker = builder.build()
        picker.addOnPositiveButtonClickListener { millis ->
            utc.timeInMillis = millis
            val iso = String.format(Locale.US, "%04d-%02d-%02d", utc.get(Calendar.YEAR), utc.get(Calendar.MONTH) + 1, utc.get(Calendar.DAY_OF_MONTH))
            val visible = String.format(Locale.US, "%02d/%02d/%04d", utc.get(Calendar.DAY_OF_MONTH), utc.get(Calendar.MONTH) + 1, utc.get(Calendar.YEAR))
            onSeleccion(iso, visible)
        }
        // El selector de fecha también podía no salir en silencio.
        if (!ShellNav.mostrarUnaSola(parentFragmentManager, "selectorFechaEditar", picker)) {
            android.widget.Toast.makeText(requireContext(),
                "El calendario no se pudo abrir. Toca otra vez.",
                android.widget.Toast.LENGTH_SHORT).show()
        }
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
            try { dismissAllowingStateLoss() } catch (err: Throwable) { Traza.anota("EditarClienteSheet.restaurada", err) }
        }
    }

}
