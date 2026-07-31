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
 * Formulario nativo de "Nuevo cliente" — segunda pieza del piloto de
 * migración. Cubre SOLO lo que se escribe a mano (datos, condiciones,
 * zona, notas); ubicación/fotos/escaneo siguen viviendo en el formulario
 * HTML de siempre, porque ya funcionan bien con GPS/mapa/cámara nativos y
 * reconstruirlos aquí sería duplicar riesgo sin necesidad.
 *
 * Al tocar "Continuar", esta hoja NO guarda nada — solo entrega los datos
 * recolectados a JS (evento "continuarNuevoCliente"), que los escribe en
 * los campos ocultos del formulario HTML existente y muestra esa vista
 * para que el gestor termine ubicación/fotos y guarde con guardarCliente()
 * exactamente como siempre. guardarCliente(), limpiarForm() y
 * actualizarCamposPago() no se tocan ni se duplican.
 */
class NuevoClienteSheet : BottomSheetDialogFragment() {

    var onContinuar: ((datos: Map<String, String>) -> Unit)? = null
    var onCancelar: (() -> Unit)? = null
    var zonasJson: String = "[]"

    private var tipoActual = "convenio"
    private var fechaSeleccionada = ""

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        return inflater.inflate(R.layout.sheet_nuevo_cliente, container, false)
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        val campoNum = view.findViewById<EditText>(R.id.campoNum)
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
        val campoNotas = view.findViewById<EditText>(R.id.campoNotas)

        val dias = listOf("Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo")
        spinnerDia.adapter = ArrayAdapter(requireContext(), android.R.layout.simple_spinner_dropdown_item, dias)

        // La zona viaja como JSON (misma idea que el historial de pagos en
        // ClienteSheet): son datos de texto simples, sin riesgo de tamaño.
        val zonasList = mutableListOf("— Selecciona zona —")
        try {
            val arr = JSONArray(zonasJson)
            for (i in 0 until arr.length()) zonasList.add(arr.getString(i))
        } catch (e: Exception) { /* sin zonas, se queda solo con el placeholder */ }
        spinnerZona.adapter = ArrayAdapter(requireContext(), android.R.layout.simple_spinner_dropdown_item, zonasList)

        fun actualizarTipoUI() {
            val esConvenio = tipoActual == "convenio"
            btnTipoConvenio.setBackgroundResource(if (esConvenio) R.drawable.ns_bg_btn_primario else R.drawable.ns_bg_btn_secundario)
            btnTipoRuta.setBackgroundResource(if (!esConvenio) R.drawable.ns_bg_btn_primario else R.drawable.ns_bg_btn_secundario)
            btnTipoConvenio.setTextColor(Color.parseColor(if (esConvenio) "#0C0E0D" else "#F5F3EF"))
            btnTipoRuta.setTextColor(Color.parseColor(if (!esConvenio) "#0C0E0D" else "#F5F3EF"))
            // Antes los campos de convenio aparecían/desaparecían de golpe.
            // TransitionManager es parte del SDK desde API 19 (sin librería
            // nueva) y anima el cambio de layout automáticamente — la
            // "Zona y notas" de abajo ahora se desliza en vez de saltar.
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

        actualizarTipoUI()

        view.findViewById<Button>(R.id.btnContinuar).setOnClickListener {
            val num = campoNum.text.toString().trim()
            val nombre = campoNombre.text.toString().trim()
            val tel = campoTelefono.text.toString().trim()
            if (num.isBlank() || nombre.isBlank() || tel.isBlank()) {
                Snackbar.make(view, "Completa número, nombre y teléfono.", Snackbar.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            if (tipoActual == "convenio") {
                val deudaOk = campoDeuda.text.toString().toDoubleOrNull()
                val npagosOk = campoNpagos.text.toString().toIntOrNull()
                val cuotaOk = campoCuota.text.toString().toDoubleOrNull()
                if (deudaOk == null || deudaOk <= 0.0 || npagosOk == null || npagosOk <= 0 || cuotaOk == null || cuotaOk <= 0.0) {
                    Snackbar.make(view, "Completa deuda, número de pagos y cuota — todos mayores a 0.", Snackbar.LENGTH_LONG).show()
                    return@setOnClickListener
                }
            }
            val zonaSeleccionada = if (spinnerZona.selectedItemPosition > 0) spinnerZona.selectedItem.toString() else ""
            val datos = mapOf(
                "num" to num,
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
                "notas" to campoNotas.text.toString()
            )
            onContinuar?.invoke(datos)
            dismiss()
        }
        view.findViewById<View>(R.id.btnCancelarNuevo).setOnClickListener {
            dismiss()
        }
    }

    override fun onDismiss(dialog: DialogInterface) {
        super.onDismiss(dialog)
        onCancelar?.invoke()
    }

    // Sin esto, Material abre la hoja "a medias" (peekHeight calculado
    // según el alto de pantalla) y en un formulario largo como este el
    // gestor tiene que arrastrar para ver el resto. skipCollapsed=true
    // además hace que deslizar hacia abajo cierre de una vez, en lugar de
    // quedarse a medio camino en el estado "colapsado".
    override fun onStart() {
        super.onStart()
        val d = dialog as? BottomSheetDialog ?: return
        val bottomSheet = d.findViewById<View>(com.google.android.material.R.id.design_bottom_sheet) ?: return
        val behavior = BottomSheetBehavior.from(bottomSheet)
        behavior.state = BottomSheetBehavior.STATE_EXPANDED
        behavior.skipCollapsed = true
    }

    /**
     * MaterialDatePicker en vez del DatePickerDialog del sistema: este sí
     * siempre respeta el tema de la app — el DatePickerDialog del sistema
     * puede salir en tema claro del dispositivo, un choque feo contra nuestra
     * hoja oscura. Recibe/entrega fecha en "YYYY-MM-DD" (mismo formato que
     * ya usa el resto del código) y el texto ya formateado "DD/MM/YYYY".
     */
    private fun mostrarSelectorFecha(fechaInicialIso: String, onSeleccion: (iso: String, visible: String) -> Unit) {
        val utc = Calendar.getInstance(TimeZone.getTimeZone("UTC"))
        val builder = MaterialDatePicker.Builder.datePicker().setTitleText("Fecha inicio del convenio")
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
        picker.show(parentFragmentManager, "selectorFechaNuevo")
    }
}
