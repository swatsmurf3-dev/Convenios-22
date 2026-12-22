package mx.controla.convau

import android.Manifest
import android.content.ClipData
import android.content.ContentValues
import android.content.DialogInterface
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.provider.MediaStore
import android.util.Base64
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.text.Editable
import android.text.TextWatcher
import android.transition.AutoTransition
import android.transition.TransitionManager
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.webkit.ValueCallback
import android.webkit.WebView
import android.widget.ArrayAdapter
import android.widget.AutoCompleteTextView
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.Spinner
import android.widget.TextView
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.text.HtmlCompat
import androidx.exifinterface.media.ExifInterface
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.bottomsheet.BottomSheetDialogFragment
import com.google.android.material.datepicker.MaterialDatePicker
import com.google.android.material.snackbar.Snackbar
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

/**
 * Formulario nativo COMPLETO de "Nuevo cliente" — ya no se divide en 2
 * pantallas. Cubre datos/condiciones/zona/notas (lo que se escribe a
 * mano) Y AHORA TAMBIÉN ubicación, fotos y escaneo, todo en una sola
 * hoja continua — decisión explícita de Angel: la migración a nativo
 * es precisamente para que no haya un salto a una pantalla con estilo
 * distinto a medio camino.
 *
 * Ubicación/fotos/escaneo NO reimplementan la cámara, el GPS, ni el
 * análisis de Gemini: llaman a las mismas funciones JS ya probadas
 * (window.obtenerUbicacionActualDirecta, window.__tomarFotoNativa,
 * el mismo análisis que usa escanearAltaCliente) vía
 * webView.evaluateJavascript(), con el mismo patrón de sondeo ya
 * usado y confirmado en LoginSheet.kt — nunca se duplica lógica que
 * ya funciona, solo se le da una cara nativa.
 *
 * Al tocar "Guardar cliente", esta hoja escribe TODO lo recolectado
 * (datos + ubicación + fotos) en los campos ocultos del formulario
 * HTML de siempre y llama a guardarCliente() — la misma función
 * protegida de siempre, sin tocarla ni duplicarle lógica.
 */
class NuevoClienteSheet : BottomSheetDialogFragment() {

    var onContinuar: ((datos: Map<String, String>) -> Unit)? = null
    var onCancelar: (() -> Unit)? = null
    var zonasJson: String = "[]"
    /** Mismo WebView que la app principal — se reutiliza para llamar
     *  a las funciones JS ya probadas, mismo patrón que LoginSheet.kt. */
    var webView: WebView? = null

    // ── INTERRUPTOR DE EMERGENCIA ────────────────────────────────────
    // false devuelve la app al intent de cámara de siempre, que sigue
    // completo debajo. Una línea y una compilación, en vez de revertir
    // archivos desde la calle.
    private val USAR_CAMERAX = true

    private var tipoActual = "convenio"
    private var fechaSeleccionada = ""
    private val manejador = Handler(Looper.getMainLooper())

    // Ubicación capturada — se escribe en los campos ocultos al Guardar.
    private var domLatCapturada: String = ""
    private var domLngCapturada: String = ""

    // Fotos capturadas — dataURL completo (con el prefijo "data:image/...;base64,"),
    // igual que ya las maneja fotos-cliente.js. Se guardan aquí para
    // mostrarlas nativamente y para escribirlas al Guardar.
    private var fotoPersonaDataUrl: String? = null
    private var fotoDomicilioDataUrl: String? = null

    // ═══ v419 · EL FORMULARIO SIN JS (FormularioNativo) ═══════════════
    // null = el camino de siempre: GPS, fotos y guardado por el WebView.
    // Sale de los argumentos (FormularioNativo.argumentos), así sobrevive
    // a que Android recree la hoja. Con sesión, el GPS es UbicacionNativa,
    // el mapa MapaSelectorSheet, y guardar lo hace FormularioNativo; en
    // modo editar la hoja se titula «Editar cliente» y trae lo del cliente.
    private var nativo: FormularioNativo.Sesion? = null
    /**
     * Si se sabe qué foto hay: en el alta, sí; al editar, cuando se
     * leyeron de Firebase o el gestor tomó o quitó una. Lo que no se sabe
     * no se toca al guardar (FormularioCliente.planFotos).
     */
    private var fotoPersonaConocida = true
    private var fotoDomicilioConocida = true
    /** La tomó el gestor en esta hoja: se reduce antes de guardar (fotosSetDesdeNativo). */
    private var fotoPersonaNueva = false
    private var fotoDomicilioNueva = false
    private var cancelarGps: (() -> Unit)? = null
    private var lanzadorPermisoUbicacion: ActivityResultLauncher<Array<String>>? = null
    private val PERMISO_UBICACION = "Permiso de ubicación denegado. Actívalo en Ajustes → Aplicaciones → Convenios → Permisos."

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        // v439: con Gala.FORMULARIO, el layout Gala (los mismos ids). Escrito aquí y
        // no en FormularioGala para que raiz-de-hoja.py lo siga revisando.
        return inflater.inflate(
            if (Gala.FORMULARIO) R.layout.sheet_nuevo_cliente_gala else R.layout.sheet_nuevo_cliente,
            container, false
        )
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
        val campoZona = view.findViewById<AutoCompleteTextView>(R.id.campoZona)
        val campoNotas = view.findViewById<EditText>(R.id.campoNotas)

        // v421: al editar, el día que traía el cliente va en la lista aunque no
        // sea uno de los siete (FormularioCliente.diaParaEditar lo conserva en
        // vez de volverlo «Lunes»). En el alta son los siete de siempre.
        val dias = FormularioCliente.opcionesDeDia(nativo?.alAbrir?.diaPago ?: FormularioCliente.DIAS[0])
        spinnerDia.adapter = ArrayAdapter(requireContext(), FormularioGala.itemSpinner(), dias)

        // La zona viaja como JSON (misma idea que el historial de pagos en
        // ClienteSheet): son datos de texto simples, sin riesgo de tamaño.
        //
        // CORREGIDO — problema real en campo: "no me deja elegir zona". El
        // desplegable anterior solo ofrecía zonas ya existentes en
        // Firebase; si esa lista llegaba vacía no había nada que elegir NI
        // forma de escribir una nueva, y el alta quedaba trabada. Ahora las
        // zonas existentes son SUGERENCIAS sobre un campo escribible: se
        // eligen con un toque si ya existen, y si no, se escriben.
        // v419: al recrearse la hoja, zonasJson (una propiedad) se pierde;
        // en modo nativo se vuelve a sacar del /zonas nativo.
        val sesZonas = nativo
        if (sesZonas != null && savedInstanceState != null) zonasJson = FormularioNativo.zonasJson(sesZonas.alAbrir?.zona)
        val zonasList = mutableListOf<String>()
        try {
            val arr = JSONArray(zonasJson)
            for (i in 0 until arr.length()) zonasList.add(arr.getString(i))
        } catch (e: Exception) { /* sin zonas: el campo sigue siendo escribible */ }
        campoZona.setAdapter(
            ArrayAdapter(requireContext(), FormularioGala.itemSpinner(), zonasList)
        )
        // Al tocarlo muestra todas las zonas de una vez, sin obligar a
        // escribir una letra primero — que es lo que un desplegable hacía
        // y no debe perderse.
        campoZona.setOnClickListener { if (zonasList.isNotEmpty()) campoZona.showDropDown() }
        campoZona.setOnFocusChangeListener { _, tieneFoco ->
            if (tieneFoco && zonasList.isNotEmpty()) campoZona.showDropDown()
        }

        fun actualizarTipoUI() {
            val esConvenio = tipoActual == "convenio"
            // v439: fondos y letra por FormularioGala (en la v432, los de siempre).
            val ctxTipo = requireContext()
            btnTipoConvenio.setBackgroundResource(if (esConvenio) FormularioGala.fondoPrimario() else FormularioGala.fondoSecundario())
            btnTipoRuta.setBackgroundResource(if (!esConvenio) FormularioGala.fondoPrimario() else FormularioGala.fondoSecundario())
            btnTipoConvenio.setTextColor(if (esConvenio) FormularioGala.sobrePrimario(ctxTipo) else FormularioGala.tinta(ctxTipo))
            btnTipoRuta.setTextColor(if (!esConvenio) FormularioGala.sobrePrimario(ctxTipo) else FormularioGala.tinta(ctxTipo))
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
            // v419: en modo nativo el resumen es el de JS (actualizarResumenNuevo,
            // portado en FormularioCliente.resumen): mismas cifras con fmt y la
            // misma fecha de término. El de abajo queda para el camino de siempre.
            if (nativo != null) {
                val html = FormularioCliente.resumen(tipoActual, campoDeuda.text.toString(), campoInicial.text.toString(),
                    campoNpagos.text.toString(), campoCuota.text.toString(), fechaSeleccionada)
                if (html == null) { ocultarResumen(); return }
                if (tvResumen.visibility != View.VISIBLE) {
                    padreResumen?.let { TransitionManager.beginDelayedTransition(it, AutoTransition().setDuration(180)) }
                }
                tvResumen.visibility = View.VISIBLE
                tvResumen.text = HtmlCompat.fromHtml(html, HtmlCompat.FROM_HTML_MODE_LEGACY)
                return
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
                campoFecha.setTextColor(FormularioGala.tinta(campoFecha.context))
                actualizarResumen()
            }
        }

        actualizarTipoUI()

        // ═══ UBICACIÓN — reutiliza window.obtenerUbicacionActualDirecta()
        // tal cual, escribiendo directo en los campos ocultos f-domicilio/
        // f-domicilio-lat/f-domicilio-lng que YA existen en el DOM (el
        // formulario HTML sigue ahí, oculto, detrás de esta hoja) — se le
        // pasa null como botón porque esa función ya maneja ese caso con
        // seguridad (btnEl?.innerHTML detrás de checks `if(btnEl)`). ═══
        val campoDomicilio = view.findViewById<EditText>(R.id.campoDomicilio)
        val btnObtenerUbicacion = view.findViewById<Button>(R.id.btnObtenerUbicacion)
        val btnVerEnMapa = view.findViewById<Button>(R.id.btnVerEnMapa)
        val estadoUbicacion = view.findViewById<TextView>(R.id.estadoUbicacion)
        btnObtenerUbicacion.setOnClickListener {
            // v419: en modo nativo, el GPS de Android y Nominatim desde Kotlin.
            if (nativo != null) { ubicarNativo(); return@setOnClickListener }
            estadoUbicacion.text = "📡 Ubicando…"
            ejecutarEnJs("window.obtenerUbicacionActualDirecta('f-domicilio', null);", null)
            sondearUbicacion(campoDomicilio, estadoUbicacion, btnVerEnMapa)
        }
        // Acción de sistema pura, sin pasar por JS/WebView — las
        // coordenadas ya viven aquí en Kotlin (domLatCapturada/
        // domLngCapturada), así que se abre Google Maps directo en el
        // punto exacto, sin depender de que el texto del domicilio
        // coincida (que a veces solo trae el nombre de la calle más
        // cercana, no el número exacto — la razón real por la que
        // Angel pidió poder verlo en el mapa). Formato confirmado
        // contra la documentación oficial de Google Maps URLs:
        // search/?api=1&query=lat,lng pone un pin en el punto exacto
        // sin pedir ruta, a diferencia de dir/?api=1&destination=
        // (navegación) que ya usa RutaSheet.kt para otro caso.
        // CORREGIDO — problema real en campo: "al presionar abrir mapa no
        // hace nada". Literal: sin coordenadas todavía capturadas, el
        // listener hacía `return` en silencio. Ni abría nada ni decía por
        // qué, así que parecía un botón muerto.
        //
        // Ahora siempre pasa algo: con coordenadas abre el punto exacto;
        // sin ellas pero con domicilio escrito, busca ese texto en el
        // mapa (imperfecto, pero es justo lo que uno quiere al revisar
        // una dirección que acaba de teclear); y si no hay ni una cosa ni
        // la otra, lo dice en vez de quedarse callado.
        btnVerEnMapa.setOnClickListener {
            val hayCoords = domLatCapturada.isNotBlank() && domLngCapturada.isNotBlank()
            val textoDom = campoDomicilio.text.toString().trim()
            if (!hayCoords && textoDom.isBlank()) {
                Snackbar.make(
                    view,
                    "Primero toca \"Obtener ubicación\" o escribe el domicilio.",
                    Snackbar.LENGTH_LONG
                ).show()
                return@setOnClickListener
            }
            try {
                val consulta = if (hayCoords) "$domLatCapturada,$domLngCapturada"
                               else android.net.Uri.encode(textoDom)
                val uri = android.net.Uri.parse("https://www.google.com/maps/search/?api=1&query=$consulta")
                startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, uri))
            } catch (_: Exception) {
                Snackbar.make(view, "No se pudo abrir el mapa.", Snackbar.LENGTH_SHORT).show()
            }
        }

        // ═══ FOTOS — reutiliza window.__tomarFotoNativa() tal cual (cámara
        // Capacitor real, mismo permiso ya probado en la ficha de
        // cliente). Se envuelve en una IIFE que guarda el resultado en una
        // variable global JS, porque evaluateJavascript no espera
        // Promesas de forma confiable — se sondea esa variable, mismo
        // patrón que ya usa LoginSheet.kt para esperar resultados
        // asíncronos. ═══
        val fotoPersonaPreview = view.findViewById<ImageView>(R.id.fotoPersonaPreview)
        val fotoPersonaPlaceholder = view.findViewById<TextView>(R.id.fotoPersonaPlaceholder)
        val quitarFotoPersona = view.findViewById<TextView>(R.id.quitarFotoPersona)
        val btnFotoPersona = view.findViewById<Button>(R.id.btnFotoPersona)
        val fotoDomicilioPreview = view.findViewById<ImageView>(R.id.fotoDomicilioPreview)
        val fotoDomicilioPlaceholder = view.findViewById<TextView>(R.id.fotoDomicilioPlaceholder)
        val quitarFotoDomicilio = view.findViewById<TextView>(R.id.quitarFotoDomicilio)
        val btnFotoDomicilio = view.findViewById<Button>(R.id.btnFotoDomicilio)
        val estadoFotos = view.findViewById<TextView>(R.id.estadoFotos)

        fun pintarFoto(dataUrl: String?, preview: ImageView, placeholder: TextView, quitar: TextView, boton: Button) {
            if (dataUrl.isNullOrBlank()) {
                preview.visibility = View.GONE
                placeholder.visibility = View.VISIBLE
                quitar.visibility = View.GONE
                boton.text = "Cámara"
                return
            }
            try {
                val base64 = dataUrl.substringAfter(",", dataUrl)
                val bytes = android.util.Base64.decode(base64, android.util.Base64.DEFAULT)
                val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                if (bitmap != null) {
                    preview.setImageBitmap(bitmap)
                    preview.visibility = View.VISIBLE
                    placeholder.visibility = View.GONE
                    quitar.visibility = View.VISIBLE
                    boton.text = "Cambiar"
                }
            } catch (_: Exception) { /* dataUrl corrupto — se queda con el placeholder */ }
        }

        btnFotoPersona.setOnClickListener {
            estadoFotos.text = "Abriendo cámara…"
            dispararFotoNativa { dataUrl, error ->
                if (dataUrl != null) {
                    fotoPersonaDataUrl = dataUrl
                    fotoPersonaConocida = true
                    fotoPersonaNueva = true
                    pintarFoto(dataUrl, fotoPersonaPreview, fotoPersonaPlaceholder, quitarFotoPersona, btnFotoPersona)
                    estadoFotos.text = "Foto de persona lista."
                } else {
                    estadoFotos.text = mensajeErrorFoto(error)
                }
            }
        }
        btnFotoDomicilio.setOnClickListener {
            estadoFotos.text = "Abriendo cámara…"
            dispararFotoNativa { dataUrl, error ->
                if (dataUrl != null) {
                    fotoDomicilioDataUrl = dataUrl
                    fotoDomicilioConocida = true
                    fotoDomicilioNueva = true
                    pintarFoto(dataUrl, fotoDomicilioPreview, fotoDomicilioPlaceholder, quitarFotoDomicilio, btnFotoDomicilio)
                    estadoFotos.text = "Foto de domicilio lista."
                } else {
                    estadoFotos.text = mensajeErrorFoto(error)
                }
            }
        }
        quitarFotoPersona.setOnClickListener {
            fotoPersonaDataUrl = null
            fotoPersonaConocida = true
            fotoPersonaNueva = false
            pintarFoto(null, fotoPersonaPreview, fotoPersonaPlaceholder, quitarFotoPersona, btnFotoPersona)
        }
        quitarFotoDomicilio.setOnClickListener {
            fotoDomicilioDataUrl = null
            fotoDomicilioConocida = true
            fotoDomicilioNueva = false
            pintarFoto(null, fotoDomicilioPreview, fotoDomicilioPlaceholder, quitarFotoDomicilio, btnFotoDomicilio)
        }

        // ═══ ESCANEO — reutiliza dispararFotoNativa() (misma cámara de
        // arriba) y window.analizarEscaneoNativo() (el MISMO análisis de
        // Gemini que ya usa escanearAltaCliente() en HTML, extraído a
        // _analizarImagenAlta() para no duplicar el prompt ni la
        // normalización). La tarjeta de revisión es nativa, pero el
        // principio de seguridad es idéntico al de siempre: nunca se
        // aplica un dato leído sin que el gestor lo confirme, y nunca se
        // pisa un campo que Angel ya llenó a mano. ═══
        val btnEscanear = view.findViewById<Button>(R.id.btnEscanear)
        val estadoEscaneo = view.findViewById<TextView>(R.id.estadoEscaneo)
        val contenedorRevision = view.findViewById<ViewGroup>(R.id.contenedorRevisionEscaneo)

        // Mapa campo->(etiqueta, lector de "¿ya tiene valor?", aplicador).
        // Mismo criterio que ALTA_CAMPOS en ia-mensajes.js, pero apuntando
        // a las vistas nativas de este formulario en vez de a los <input>
        // ocultos del HTML.
        // CampoEscaneo se declara a nivel de archivo, al final — mismo
        // criterio que GrupoZona/ParadaRuta en otras pantallas: modelos
        // simples viven fuera de la clase, no anidados en una función.
        val camposEscaneo = listOf(
            CampoEscaneo("numCliente", "N° de cliente", { campoNum.text.toString().trim().isNotBlank() }, { campoNum.setText(it) }),
            CampoEscaneo("nombre", "Nombre", { campoNombre.text.toString().trim().isNotBlank() }, { campoNombre.setText(it) }),
            CampoEscaneo("telefono", "Teléfono", { campoTelefono.text.toString().trim().isNotBlank() }, { campoTelefono.setText(it) }),
            CampoEscaneo("domicilio", "Domicilio", { campoDomicilio.text.toString().trim().isNotBlank() }, { campoDomicilio.setText(it) }),
            CampoEscaneo("tipo", "Tipo", { false }, { v ->
                if (v == "convenio" || v == "ruta") { tipoActual = v; actualizarTipoUI(); actualizarResumen() }
            }),
            CampoEscaneo("diaPago", "Día de pago", { false }, { v ->
                val dias = listOf("Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo")
                val idx = dias.indexOf(v)
                if (idx >= 0) spinnerDia.setSelection(idx)
            }),
            CampoEscaneo("deudaTotal", "Deuda total", { campoDeuda.text.toString().trim().isNotBlank() }, { campoDeuda.setText(it); actualizarResumen() }),
            CampoEscaneo("pagoInicial", "Pago inicial", { campoInicial.text.toString().trim().isNotBlank() && campoInicial.text.toString().trim() != "0" }, { campoInicial.setText(it); actualizarResumen() }),
            CampoEscaneo("numeroPagos", "N° de pagos", { campoNpagos.text.toString().trim().isNotBlank() }, { campoNpagos.setText(it); actualizarResumen() }),
            CampoEscaneo("cuotaSemanal", "Cuota semanal", { campoCuota.text.toString().trim().isNotBlank() }, { campoCuota.setText(it); actualizarResumen() }),
            CampoEscaneo("fechaInicio", "Fecha inicio", { fechaSeleccionada.isNotBlank() }, { v ->
                try {
                    val partes = v.split("-").map { it.toInt() }
                    fechaSeleccionada = v
                    campoFecha.text = String.format(Locale.US, "%02d/%02d/%04d", partes[2], partes[1], partes[0])
                    campoFecha.setTextColor(FormularioGala.tinta(campoFecha.context))
                    actualizarResumen()
                } catch (_: Exception) { /* fecha mal formada, se ignora */ }
            }),
            CampoEscaneo("notas", "Notas", { campoNotas.text.toString().trim().isNotBlank() }, { campoNotas.setText(it) })
        )

        // v419: la tarjeta de revisión, para los dos caminos: el resultado de
        // JS (sondearEscaneo) y el de Kotlin (EscaneoAltaNativo). Mismo código
        // que antes vivía dentro del sondeo.
        fun mostrarRevision(estado: TextView, contenedor: ViewGroup, campos: List<CampoEscaneo>, lim: JSONObject?, avisoCuadre: String) {
            if (!isAdded) return
            if (lim == null) {
                decirEscaneo("No se leyó ningún dato. Acerca más la cámara o mejora la luz.", tambienSnackbar = true)
                return
            }
            decirEscaneo("✅ Listo. Revisa antes de aplicar 👇", tambienSnackbar = true)
            contenedor.removeAllViews()
            val leidos = campos.count { !lim.isNull(it.clave) }
            if (avisoCuadre.isNotBlank()) {
                val avisoView = TextView(requireContext()).apply {
                    text = avisoCuadre
                    setTextColor(FormularioGala.avisoTinta(context))
                    textSize = 11f
                    setPadding(10, 8, 10, 8)
                    setBackgroundColor(FormularioGala.avisoFondo(context))
                }
                contenedor.addView(avisoView)
            }
            val resumenView = TextView(requireContext()).apply {
                text = "Se leyeron $leidos de ${campos.size} datos. Verifícalos antes de aplicar."
                setTextColor(FormularioGala.tenue(context))
                textSize = 11f
                setPadding(4, 6, 4, 8)
            }
            contenedor.addView(resumenView)
            for (c in campos) {
                if (lim.isNull(c.clave)) continue
                val valor = lim.optString(c.clave, "")
                val ocupado = c.yaLleno()
                val fila = TextView(requireContext()).apply {
                    text = if (ocupado) "${c.etiqueta}: $valor (ya tiene valor, no se toca)" else "${c.etiqueta}: $valor"
                    setTextColor(if (ocupado) FormularioGala.tenue(context) else FormularioGala.tinta(context))
                    textSize = 12f
                    setPadding(4, 3, 4, 3)
                }
                contenedor.addView(fila)
            }

            val filaBotones = android.widget.LinearLayout(requireContext()).apply {
                orientation = android.widget.LinearLayout.HORIZONTAL
            }
            val btnAplicar = Button(requireContext()).apply {
                text = FormularioGala.textoAplicar()
                setBackgroundResource(FormularioGala.fondoPrimario())
                setTextColor(FormularioGala.sobrePrimario(context))
                isAllCaps = false
                layoutParams = android.widget.LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                setOnClickListener {
                    // Mismo principio que aplicarAltaScan(): SOLO campos
                    // vacíos, lo que Angel ya escribió manda siempre.
                    var aplicados = 0
                    for (c in campos) {
                        if (lim.isNull(c.clave)) continue
                        if (c.yaLleno()) continue
                        c.aplicar(lim.optString(c.clave, ""))
                        aplicados++
                    }
                    contenedor.removeAllViews()
                    decirEscaneo(if (aplicados > 0) "✅ Se llenaron $aplicados campos." else "Sin cambios: todos esos campos ya tenían valor.", tambienSnackbar = true)
                }
            }
            val btnDescartar = Button(requireContext()).apply {
                text = FormularioGala.textoDescartar()
                setBackgroundResource(FormularioGala.fondoSecundario())
                setTextColor(FormularioGala.tinta(context))
                isAllCaps = false
                layoutParams = android.widget.LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginStart = 8 }
                setOnClickListener {
                    contenedor.removeAllViews()
                    estado.text = ""
                }
            }
            filaBotones.addView(btnAplicar)
            filaBotones.addView(btnDescartar)
            contenedor.addView(filaBotones)
        }

        // Sondea el resultado de analizarEscaneoNativo() y construye la
        // tarjeta de revisión nativa — función LOCAL porque referencia
        // CampoEscaneo, un tipo local a este mismo onViewCreated.
        fun sondearEscaneo(estado: TextView, contenedor: ViewGroup, campos: List<CampoEscaneo>, intentos: Int = 0) {
            if (!isAdded) return
            val js = """
                (function(){
                    return JSON.stringify({resultado: window.__nuevoClienteScanRes, error: window.__nuevoClienteScanErr});
                })();
            """.trimIndent()
            ejecutarEnJs(js, ValueCallback { resultadoCrudo ->
                if (!isAdded) return@ValueCallback
                try {
                    val limpio = resultadoCrudo?.trim('"')?.replace("\\\"", "\"") ?: "{}"
                    val json = JSONObject(limpio)
                    val resultado = json.optJSONObject("resultado")
                    val err = json.optString("error", "null")
                    when {
                        resultado != null -> mostrarRevision(estado, contenedor, campos,
                            resultado.optJSONObject("lim"), resultado.optString("avisoCuadre", ""))
                        err != "null" && err.isNotBlank() -> decirEscaneo("❌ $err", tambienSnackbar = true)
                        // ── 70 s, NO 20 ─────────────────────────────────
                        // Este sondeo tiene que durar MÁS que la llamada que
                        // vigila, o se rinde antes de que llegue la respuesta
                        // y el resultado aterriza cuando ya nadie lo mira.
                        //
                        // La llamada a Gemini lleva 60 s de tope (subido en
                        // v264: una foto de pantalla del PAX son un par de MB
                        // y 20 s no alcanzaban desde la calle). Con el sondeo
                        // también en 20 s, el gestor veía "Tardó demasiado"
                        // aunque el escaneo fuera bien — o peor, nada.
                        //
                        // 175 x 400 ms = 70 s: diez de margen sobre los 60.
                        intentos >= 175 -> decirEscaneo("❌ Tardó demasiado. Revisa la señal e intenta de nuevo.", tambienSnackbar = true)
                        else -> {
                            // SE VE QUE SIGUE VIVO. Setenta segundos con el
                            // mismo texto fijo es indistinguible de una app
                            // colgada, y el gestor cierra la pantalla antes
                            // de que llegue la respuesta.
                            //
                            // Por decirEscaneo y no por `estado`: esa
                            // referencia puede ser de la jerarquía vieja si
                            // la hoja se recreó, y entonces el contador
                            // corre sin verse.
                            if (intentos > 2 && intentos % 5 == 0) {
                                decirEscaneo("🔄 Leyendo la imagen… ${intentos * 400 / 1000}s")
                            }
                            manejador.postDelayed({ sondearEscaneo(estado, contenedor, campos, intentos + 1) }, 400)
                        }
                    }
                } catch (_: Exception) {
                    if (intentos >= 175) decirEscaneo("❌ Error al leer la imagen.", tambienSnackbar = true)
                    else manejador.postDelayed({ sondearEscaneo(estado, contenedor, campos, intentos + 1) }, 400)
                }
            })
        }

        // ── FUNCIÓN LOCAL, NO LAMBDA EN UNA VARIABLE ─────────────────
        // Hace falta invocarla desde DOS sitios: la cámara y, si la
        // cámara vuelve sin foto, el selector de archivos. Un lambda
        // guardado en un `val` no tiene etiqueta implícita, así que los
        // `return@` de dentro dejarían de compilar — y eso aquí cuesta
        // un ciclo entero del CI. Una función local admite `return` a
        // secas y se puede llamar por su nombre desde donde sea.
        fun alLlegarFotoEscaneo(dataUrlFoto: String?, error: String?) {
            if (dataUrlFoto == null) {
                decirEscaneo(mensajeErrorFoto(error), tambienSnackbar = true)
                // ── SE OFRECE SIEMPRE, NO SOLO EN EL CASO QUE PREVÍ ───
                // Antes esto solo salía si el error empezaba por
                // "sinfoto:". Cuando el fallo fue otro —getUriForFile
                // sin raíz configurada— el respaldo no apareció, que es
                // justo cuando más falta hacía.
                //
                // Prever qué fallos merecen respaldo ya salió mal una
                // vez. Si no hay foto, se ofrece el otro camino y ya.
                ofrecerGaleria { d, e -> alLlegarFotoEscaneo(d, e) }
                return
            }
            // v419: la foto la lee Kotlin (EscaneoAltaNativo), con o sin JS. El
            // camino de abajo (JS) queda entero para el interruptor apagado.
            if (EscaneoAltaNativo.ACTIVO) {
                decirEscaneo("🔄 Leyendo la imagen…", tambienSnackbar = true)
                EscaneoAltaNativo.leer(requireContext(), dataUrlFoto, { /* el paso viaja en el error */ }) { fin ->
                    if (!isAdded) return@leer
                    when (fin) {
                        is EscaneoAltaNativo.Final.Listo -> {
                            val lim = JSONObject()
                            for ((k, v) in fin.lim) lim.put(k, v ?: JSONObject.NULL)
                            mostrarRevision(estadoEscaneo, contenedorRevision, camposEscaneo, lim, fin.avisoCuadre)
                        }
                        is EscaneoAltaNativo.Final.Fallo -> decirEscaneo("❌ " + fin.motivo, tambienSnackbar = true)
                    }
                }
                return
            }
            // ── LOS DOS FALLOS ERAN MUDOS ────────────────────────────
            // evaluateJavascript sobre un webView null NO truena:
            // simplemente no hace nada. Y si window.analizarEscaneoNativo
            // no existe —el módulo no cargó—, tampoco. En los dos casos
            // el sondeo se quedaba esperando un resultado que nadie iba a
            // poner, y el gestor veía "Leyendo la imagen…" durante 70
            // segundos y después "Tardó demasiado".
            //
            // Ninguno de los dos decía QUÉ pasó. Ahora los dos se
            // comprueban ANTES de sondear, y se dicen.
            if (webView == null) {
                decirEscaneo("❌ La app no está lista para leer la imagen. Cierra y vuelve a abrir esta pantalla.", tambienSnackbar = true)
                return
            }
            decirEscaneo("🔄 Leyendo la imagen…", tambienSnackbar = true)
            ejecutarEnJs("(typeof window.analizarEscaneoNativo)") { tipo ->
                if (!isAdded) return@ejecutarEnJs
                // evaluateJavascript devuelve el valor ENTRECOMILLADO.
                if (tipo == null || !tipo.contains("function")) {
                    decirEscaneo("❌ El lector no cargó. Cierra la app y vuelve a abrirla.", tambienSnackbar = true)
                    return@ejecutarEnJs
                }
                ejecutarEnJs(
                    "window.analizarEscaneoNativo(${JSONObject.quote(dataUrlFoto)});", null
                )
                sondearEscaneo(estadoEscaneo, contenedorRevision, camposEscaneo)
            }
        }

        btnEscanear.setOnClickListener {
            // v419: la foto la lee Kotlin (EscaneoAltaNativo). Solo con su
            // interruptor apagado sigue en JS, y sin JS no hay quién la lea: se
            // dice antes de abrir la cámara, no a los 70 s.
            if (!EscaneoAltaNativo.ACTIVO && nativo != null && (ArranqueNativo.sinJs() || webView == null)) {
                decirEscaneo("El escaneo no está disponible: la app arrancó sin su parte web (JS), que es la que lee la foto.", tambienSnackbar = true)
                return@setOnClickListener
            }
            decirEscaneo("📷 Abriendo cámara…")
            contenedorRevision.removeAllViews()
            dispararFotoNativa { d, e -> alLlegarFotoEscaneo(d, e) }
        }

        val btnGuardar = view.findViewById<Button>(R.id.btnContinuar)

        // ═══ v419 · MODO NATIVO (FormularioNativo) ═══════════════════════
        // En el camino de siempre (nativo == null) nada de esto corre.
        val sesion = nativo
        if (sesion != null) {
            if (savedInstanceState != null && fechaSeleccionada.isNotBlank()) {
                try {
                    val partes = fechaSeleccionada.split("-").map { it.toInt() }
                    campoFecha.text = String.format(Locale.US, "%02d/%02d/%04d", partes[2], partes[1], partes[0])
                    campoFecha.setTextColor(FormularioGala.tinta(campoFecha.context))
                } catch (e: Exception) { /* fecha en formato inesperado: se deja el texto de siempre */ }
            }
            val btnElegirEnMapa = view.findViewById<Button>(R.id.btnElegirEnMapa)
            btnElegirEnMapa.visibility = View.VISIBLE
            btnElegirEnMapa.setOnClickListener { abrirMapaNativo() }
            if (sesion.esEdicion) {
                // Lo mismo que enseñaba EditarClienteSheet: sin número (no se
                // edita) ni escaneo; «Editar cliente» y «Guardar cambios».
                view.findViewById<TextView>(R.id.tvTituloFormulario)?.text = "Editar cliente"
                // v439: el rótulo de la cabecera Gala (solo existe en ese layout).
                view.findViewById<TextView>(R.id.tvRotuloFormulario)?.text = "Ficha del cliente"
                view.findViewById<View>(R.id.tvSubtituloFormulario)?.visibility = View.GONE
                view.findViewById<View>(R.id.etiquetaNum)?.visibility = View.GONE
                campoNum.visibility = View.GONE
                for (id in listOf(R.id.etiquetaEscaneo, R.id.btnEscanear, R.id.estadoEscaneo, R.id.contenedorRevisionEscaneo)) {
                    view.findViewById<View>(id)?.visibility = View.GONE
                }
                btnGuardar.text = "Guardar cambios"
                val a = sesion.alAbrir
                if (a != null && savedInstanceState == null) {
                    // Como EditarClienteSheet con lo que armaba openEditModal
                    // (FormularioCliente.alAbrirEdicion, probado contra JS).
                    campoNum.setText(a.num)
                    campoNombre.setText(a.nombre)
                    campoTelefono.setText(a.telefono)
                    tipoActual = a.tipo
                    campoDeuda.setText(a.deuda.ifBlank { null })
                    campoInicial.setText(a.inicial)
                    campoNpagos.setText(a.npagos.ifBlank { null })
                    campoCuota.setText(a.cuota.ifBlank { null })
                    spinnerDia.setSelection(dias.indexOf(a.diaPago).coerceAtLeast(0))   // v421: el de la lista con el día conservado
                    campoZona.setText(a.zona, false)
                    campoNotas.setText(a.notas)
                    campoDomicilio.setText(a.domicilio)
                    domLatCapturada = a.domLat
                    domLngCapturada = a.domLng
                    fechaSeleccionada = a.fecha
                    if (a.fecha.isNotBlank()) {
                        try {
                            val partes = a.fecha.split("-").map { it.toInt() }
                            campoFecha.text = String.format(Locale.US, "%02d/%02d/%04d", partes[2], partes[1], partes[0])
                            campoFecha.setTextColor(FormularioGala.tinta(campoFecha.context))
                        } catch (e: Exception) { /* fecha guardada en formato inesperado, se deja el placeholder */ }
                    }
                    actualizarTipoUI()
                    actualizarResumen()
                }
                // Las fotos que ya tiene (fotosCargar). Mientras no lleguen,
                // guardar no las toca; si el gestor toma o quita una antes,
                // manda lo suyo.
                val clave = sesion.clave
                if (clave != null && savedInstanceState == null) {
                    FirebaseNativeBridge.leerDelServidor("fotosClientes/$clave", 8000L) { valor, error ->
                        if (!isAdded) return@leerDelServidor
                        if (error != null) {
                            Traza.anota("NuevoClienteSheet.fotosGuardadas", error)
                            estadoFotos.text = "No se pudieron cargar las fotos guardadas."
                            return@leerDelServidor
                        }
                        if (!fotoPersonaConocida) {
                            fotoPersonaDataUrl = FichaFotosMemoria.foto(valor, "persona").ifEmpty { null }
                            fotoPersonaConocida = true
                            fotoPersonaNueva = false
                            pintarFoto(fotoPersonaDataUrl, fotoPersonaPreview, fotoPersonaPlaceholder, quitarFotoPersona, btnFotoPersona)
                        }
                        if (!fotoDomicilioConocida) {
                            fotoDomicilioDataUrl = FichaFotosMemoria.foto(valor, "domicilio").ifEmpty { null }
                            fotoDomicilioConocida = true
                            fotoDomicilioNueva = false
                            pintarFoto(fotoDomicilioDataUrl, fotoDomicilioPreview, fotoDomicilioPlaceholder, quitarFotoDomicilio, btnFotoDomicilio)
                        }
                    }
                }
            }
        }

        // v558 · «Ocultar datos sensibles» al editar: su nombre, su teléfono, su zona y su domicilio.
        // Lo demás se queda en sus campos, sin verse, para que guardar no le quite nada.
        val ocultos = sesion?.esEdicion == true && GalaEstado.privado(requireContext())
        if (ocultos) ocultarLoSensible(view)

        btnGuardar.setOnClickListener {
            // v419: al editar no hay número (no se edita), como en EditarClienteSheet.
            val esEdicion = nativo?.esEdicion == true
            val num = campoNum.text.toString().trim()
            val nombre = campoNombre.text.toString().trim()
            val tel = campoTelefono.text.toString().trim()
            if ((!esEdicion && num.isBlank()) || nombre.isBlank() || tel.isBlank()) {
                Snackbar.make(view, if (esEdicion) "Completa nombre y teléfono." else "Completa número, nombre y teléfono.", Snackbar.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            if (tipoActual == "convenio") {
                // v421: al editar, una deuda guardada como texto («5,000») se
                // lee sin separadores, igual que FormularioCliente.edicion; antes
                // la hoja la rechazaba con «Completa deuda…».
                fun monto(t: String): Double? = (if (esEdicion) FormularioCliente.sinSeparadores(t) else t).toDoubleOrNull()
                val deudaOk = monto(campoDeuda.text.toString())
                val npagosOk = campoNpagos.text.toString().toIntOrNull()
                val cuotaOk = monto(campoCuota.text.toString())
                if (deudaOk == null || deudaOk <= 0.0 || npagosOk == null || npagosOk <= 0 || cuotaOk == null || cuotaOk <= 0.0) {
                    Snackbar.make(view, if (ocultos) Privado.CONVENIO_INCOMPLETO
                        else "Completa deuda, número de pagos y cuota — todos mayores a 0.", Snackbar.LENGTH_LONG).show()
                    return@setOnClickListener
                }
            }
            val zonaSeleccionada = campoZona.text.toString().trim()

            // El guardado, definido una sola vez: lo invocan tanto el
            // camino normal como el "Guardar así" del aviso de abajo.
            // Duplicar la llamada era la otra opción y es justo donde
            // se cuela una diferencia entre las dos ramas.
            val hacerGuardado = {
                btnGuardar.isEnabled = false
                val ses = nativo
                if (ses != null) {
                    guardarNativo(ses, view, btnGuardar, num, nombre, tel, zonaSeleccionada,
                        campoDeuda.text.toString(), campoInicial.text.toString(), campoNpagos.text.toString(), campoCuota.text.toString(),
                        spinnerDia.selectedItem?.toString() ?: "Lunes", campoNotas.text.toString(),
                        if (ses.esEdicion) campoDomicilio.text.toString().trim() else campoDomicilio.text.toString())
                } else guardarClienteCompleto(
                    num = num, nombre = nombre, tel = tel, tipo = tipoActual,
                    deuda = campoDeuda.text.toString(), inicial = campoInicial.text.toString(),
                    npagos = campoNpagos.text.toString(), cuota = campoCuota.text.toString(),
                    fecha = fechaSeleccionada, diaPago = spinnerDia.selectedItem?.toString() ?: "Lunes",
                    zona = zonaSeleccionada, notas = campoNotas.text.toString(),
                    domicilio = campoDomicilio.text.toString(),
                    domLat = domLatCapturada, domLng = domLngCapturada
                ) { exito, mensaje ->
                    if (isAdded) {
                        btnGuardar.isEnabled = true
                        if (exito) {
                            dismiss()
                        } else {
                            Snackbar.make(view, mensaje ?: "No se pudo guardar. Intenta de nuevo.", Snackbar.LENGTH_LONG).show()
                        }
                    }
                }
            }

            // ── SIN UBICACIÓN: SE AVISA, NO SE BLOQUEA ──────────────
            // Un cliente sin coordenadas se guarda igual y se ve igual
            // en la lista — pero NO APARECE EN NINGUNA RUTA. Ese fallo
            // no se nota el día que pasa; se descubre semanas después,
            // cuando alguien pregunta por qué a ese cliente nunca lo
            // visitan. Pasa sobre todo con el GPS apagado por ahorro de
            // batería, que es justo cuando estás en campo dando de alta
            // a alguien.
            //
            // NO SE BLOQUEA EL GUARDADO a propósito: a veces de verdad
            // no hay señal, y el gestor está parado frente al cliente
            // con el formulario lleno. Perderlo sería peor que un
            // cliente sin coordenadas. Se le dice la consecuencia con
            // todas sus letras y él decide.
            // Al editar no se pregunta: EditarClienteSheet nunca lo hizo.
            if (!esEdicion && (domLatCapturada.isBlank() || domLngCapturada.isBlank())) {
                // android.app.AlertDialog y no el de appcompat: es el que
                // ya usan NativeSheetPlugin.kt y ClienteSheet.kt en este
                // mismo proyecto, y por lo tanto el que está probado
                // contra Theme.ConvAU. Meter otro sería estrenar un
                // camino sin necesidad.
                android.app.AlertDialog.Builder(requireContext())
                    .setTitle("Sin ubicación")
                    .setMessage(
                        "Este cliente se va a guardar SIN ubicación, así que " +
                        "no va a aparecer en ninguna ruta hasta que se la pongas.\n\n" +
                        "Si el GPS está apagado, enciéndelo y toca Obtener ubicación."
                    )
                    .setPositiveButton("Guardar así") { _, _ -> hacerGuardado() }
                    .setNegativeButton("Regresar", null)
                    .show()
                return@setOnClickListener
            }

            hacerGuardado()
        }
        view.findViewById<View>(R.id.btnCancelarNuevo).setOnClickListener {
            dismiss()
        }
    }

    /**
     * v558 · Por tramos de la columna del formulario (sus rótulos no llevan id): de después del teléfono
     * hasta la sección «Zona y notas» (tipo, día de pago y condiciones), las notas con su rótulo, y de la
     * ubicación hasta los botones (fotos y escaneo). La zona «Cambio de domicilio» es un estado: tampoco.
     */
    private fun ocultarLoSensible(view: View) {
        val columna = view.findViewById<View>(R.id.campoNombre).parent as ViewGroup
        fun lugar(id: Int) = columna.indexOfChild(view.findViewById(id))
        val zona = lugar(R.id.campoZona)
        val notas = lugar(R.id.campoNotas)
        val tramos = arrayListOf(
            lugar(R.id.campoTelefono) + 1..zona - 3,
            notas - 1..notas,
            lugar(R.id.estadoUbicacion) + 1 until lugar(R.id.btnContinuar),
        )
        if (view.findViewById<TextView>(R.id.campoZona).text.toString().trim() == FichaAcciones.ZONA_NC) tramos.add(zona - 1..zona)
        for (t in tramos) for (i in t) columna.getChildAt(i)?.visibility = View.GONE
        // «Zona y notas» ya no lleva notas.
        (columna.getChildAt(zona - 2) as? TextView)?.text = "Zona"
    }

    override fun onDismiss(dialog: DialogInterface) {
        super.onDismiss(dialog)
        onCancelar?.invoke()
    }

    // ═══ v419 · MODO NATIVO: GPS, MAPA Y GUARDAR SIN WEBVIEW ═══════════

    /**
     * obtenerUbicacionActualDirecta, en Kotlin: GPS fresco, las
     * coordenadas a domLat/domLng y la dirección de Nominatim al domicilio
     * (o sus dos avisos, sin pisar lo escrito). El permiso se pide aquí.
     */
    private fun ubicarNativo() {
        val ctx = context ?: return
        if (!UbicacionNativa.permisoConcedido(ctx)) {
            val lanzador = lanzadorPermisoUbicacion
            if (lanzador == null) {
                decirEscaneo(PERMISO_UBICACION, tambienSnackbar = true, destino = R.id.estadoUbicacion)
                return
            }
            try { lanzador.launch(UbicacionNativa.PERMISOS) } catch (e: Throwable) {
                Traza.anota("NuevoClienteSheet.permisoUbicacion", e)
                decirEscaneo(PERMISO_UBICACION, tambienSnackbar = true, destino = R.id.estadoUbicacion)
            }
            return
        }
        decirEscaneo("📡 Ubicando…", destino = R.id.estadoUbicacion)
        cancelarGps?.invoke()
        cancelarGps = UbicacionNativa.leer(ctx) { l, error ->
            if (!isAdded) return@leer
            if (l == null) {
                Traza.anota("NuevoClienteSheet.gps", error ?: "sin lectura")
                decirEscaneo(if (error == UbicacionNativa.ERROR_PERMISO) PERMISO_UBICACION else UbicacionReglas.ERROR_GPS,
                    tambienSnackbar = true, destino = R.id.estadoUbicacion)
                return@leer
            }
            domLatCapturada = Escrituras.numeroJs(l.latitude)
            domLngCapturada = Escrituras.numeroJs(l.longitude)
            decirEscaneo("🌐 Buscando dirección…", destino = R.id.estadoUbicacion)
            UbicacionNativa.direccion(l.latitude, l.longitude) { respuesta, fallo ->
                if (!isAdded) return@direccion
                val campo = view?.findViewById<EditText>(R.id.campoDomicilio)
                val dir = if (fallo) "" else UbicacionReglas.domicilioDesdeNominatim(respuesta)
                when {
                    fallo -> { decirEscaneo(UbicacionReglas.AVISO_SIN_RED, tambienSnackbar = true, destino = R.id.estadoUbicacion); campo?.requestFocus() }
                    dir.isEmpty() -> { decirEscaneo(UbicacionReglas.AVISO_SIN_DIRECCION, tambienSnackbar = true, destino = R.id.estadoUbicacion); campo?.requestFocus() }
                    else -> { campo?.setText(dir); decirEscaneo("✅ Ubicación obtenida.", tambienSnackbar = true, destino = R.id.estadoUbicacion) }
                }
            }
        }
    }

    /** abrirSelectorMapa, en Kotlin (MapaSelectorSheet): abre donde ya hay coordenadas, o con el GPS. */
    private fun abrirMapaNativo() {
        val hoja = MapaSelectorSheet.nueva(domLatCapturada.trim().toDoubleOrNull(), domLngCapturada.trim().toDoubleOrNull())
        hoja.alConfirmar = { c ->
            if (isAdded) {
                view?.findViewById<EditText>(R.id.campoDomicilio)?.setText(c.domicilio)
                domLatCapturada = c.lat
                domLngCapturada = c.lng
                decirEscaneo(if (c.lat.isNotBlank()) "✅ Ubicación obtenida." else "Sin ubicación en el mapa.", destino = R.id.estadoUbicacion)
            }
        }
        if (!ShellNav.mostrarUnaSola(parentFragmentManager, "mapaSelector", hoja)) {
            decirEscaneo("El mapa no se pudo abrir. Toca otra vez.", tambienSnackbar = true, destino = R.id.estadoUbicacion)
        }
    }

    /**
     * «Guardar» en modo nativo: FormularioNativo reduce las fotos, decide
     * con FormularioCliente (lo de guardarCliente/guardarEdicion) y escribe
     * con el SDK nativo. Mismos avisos que JS en la hoja.
     */
    private fun guardarNativo(
        ses: FormularioNativo.Sesion, raiz: View, btnGuardar: Button,
        num: String, nombre: String, tel: String, zona: String,
        deuda: String, inicial: String, npagos: String, cuota: String,
        diaPago: String, notas: String, domicilio: String
    ) {
        val rotulo = btnGuardar.text
        if (ses.esEdicion) btnGuardar.text = "Guardando…"
        val campos = FormularioCliente.Campos(
            num = num, nombre = nombre, telefono = tel, tipo = tipoActual,
            deuda = deuda, inicial = inicial, npagos = npagos, cuota = cuota,
            fecha = fechaSeleccionada, diaPago = diaPago, zona = zona, notas = notas,
            domicilio = domicilio, domLat = domLatCapturada, domLng = domLngCapturada
        )
        fun devolverBoton() {
            btnGuardar.isEnabled = true
            btnGuardar.text = rotulo
        }
        FormularioNativo.guardar(
            this, ses, campos,
            FormularioNativo.FotoHoja(fotoPersonaConocida, fotoPersonaDataUrl, fotoPersonaNueva),
            FormularioNativo.FotoHoja(fotoDomicilioConocida, fotoDomicilioDataUrl, fotoDomicilioNueva),
            alListo = {
                if (isAdded) {
                    try { dismissAllowingStateLoss() } catch (err: Throwable) { Traza.anota("NuevoClienteSheet.guardado", err) }
                }
            },
            alFallar = { texto ->
                if (isAdded) {
                    devolverBoton()
                    Snackbar.make(raiz, texto, Snackbar.LENGTH_LONG).show()
                }
            },
            alCancelar = { if (isAdded) devolverBoton() }
        )
    }

    override fun onDestroyView() {
        cancelarGps?.invoke()
        cancelarGps = null
        super.onDestroyView()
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
        // v439: en Gala la hoja dibuja su propio vidrio con las esquinas redondas.
        if (Gala.FORMULARIO) bottomSheet.background = null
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
        if (!ShellNav.mostrarUnaSola(parentFragmentManager, "selectorFechaNuevo", picker)) {
            android.widget.Toast.makeText(requireContext(),
                "El calendario no se pudo abrir. Toca otra vez.",
                android.widget.Toast.LENGTH_SHORT).show()
        }
    }

    /**
     * Sondea los campos ocultos f-domicilio-lat/f-domicilio-lng/f-domicilio
     * hasta que window.obtenerUbicacionActualDirecta() (ya disparada)
     * termine de escribir en ellos — misma necesidad de sondeo que
     * LoginSheet.kt ya resolvió para esperar un resultado asíncrono sin
     * depender de que evaluateJavascript resuelva Promesas.
     */
    private fun sondearUbicacion(campoDomicilio: EditText, estado: TextView, btnVerEnMapa: Button, intentos: Int = 0) {
        if (!isAdded) return
        val js = """
            (function(){
                var lat = document.getElementById('f-domicilio-lat').value;
                var lng = document.getElementById('f-domicilio-lng').value;
                var dom = document.getElementById('f-domicilio').value;
                return JSON.stringify({lat: lat, lng: lng, domicilio: dom});
            })();
        """.trimIndent()
        ejecutarEnJs(js, ValueCallback { resultado ->
            if (!isAdded) return@ValueCallback
            try {
                val limpio = resultado?.trim('"')?.replace("\\\"", "\"") ?: "{}"
                val json = JSONObject(limpio)
                val lat = json.optString("lat", "")
                if (lat.isNotBlank()) {
                    domLatCapturada = lat
                    domLngCapturada = json.optString("lng", "")
                    campoDomicilio.setText(json.optString("domicilio", ""))
                    decirEscaneo("✅ Ubicación obtenida.", tambienSnackbar = true, destino = R.id.estadoUbicacion)
                    btnVerEnMapa.isEnabled = true
                } else if (intentos >= 65) {
                    // ── 26 s, NO 12 ─────────────────────────────────────
                    // GEO_OPTS_PRECISO en JS da 20 s de tope, y el
                    // comentario de allá explica por qué: "un fix de GPS
                    // en frío tarda más que la red". Este sondeo se
                    // rendía a los 12 y decía "No se pudo obtener la
                    // ubicación" mientras el GPS seguía trabajando — y el
                    // resultado llegaba después, cuando ya nadie lo
                    // miraba. Mismo patrón que tenía el escáner.
                    decirEscaneo("No se pudo obtener la ubicación. Revisa el GPS e inténtalo de nuevo.", tambienSnackbar = true, destino = R.id.estadoUbicacion)
                } else {
                    // Que se vea que sigue buscando: doce segundos de
                    // texto fijo parecen una app colgada.
                    if (intentos > 5 && intentos % 8 == 0) {
                        decirEscaneo("📡 Buscando ubicación… ${intentos * 400 / 1000}s", destino = R.id.estadoUbicacion)
                    }
                    manejador.postDelayed({ sondearUbicacion(campoDomicilio, estado, btnVerEnMapa, intentos + 1) }, 400)
                }
            } catch (_: Exception) {
                if (intentos >= 65) decirEscaneo("No se pudo obtener la ubicación.", tambienSnackbar = true, destino = R.id.estadoUbicacion)
                else manejador.postDelayed({ sondearUbicacion(campoDomicilio, estado, btnVerEnMapa, intentos + 1) }, 400)
            }
        })
    }

    /**
     * Dispara window.__tomarFotoNativa() (cámara Capacitor real, ya
     * probada en la ficha de cliente) envuelta en una IIFE que guarda el
     * resultado en una variable global JS (window.__nuevoClienteFotoRes/
     * window.__nuevoClienteFotoErr) — evaluateJavascript no resuelve
     * Promesas de forma confiable entre versiones de WebView, así que se
     * sondea esa variable en vez de depender de eso, mismo patrón que
     * LoginSheet.kt ya usa para esperar resultados asíncronos.
     */
    /**
     * ═══════════════════════════════════════════════════════════════
     * LA CÁMARA LA LANZA ESTA HOJA, NO EL PUENTE
     * ═══════════════════════════════════════════════════════════════
     * Antes se pedía la foto llamando a window.__tomarFotoNativa() en el
     * WebView, que usa el plugin de cámara de Capacitor. Y ese plugin
     * lanza la Activity de la cámara desde `Plugin.activity`, que apunta
     * SIEMPRE al MainActivity que aloja el puente — nunca a la pantalla
     * que está encima.
     *
     * Resultado: la cámara se abría DEBAJO de esta hoja. El gestor veía
     * "Abriendo cámara…" indefinidamente, y al dar atrás aparecía. No
     * estaba colgada: estaba tapada.
     *
     * Es la misma trampa que ya obliga a usar ShellNav.activityVisible()
     * para abrir hojas. Aquí no basta con eso, porque quien lanza es el
     * plugin y no nosotros — así que la lanza este fragmento, cuyo
     * contexto SÍ es el visible.
     */
    private var uriFotoPendiente: Uri? = null

    // ── EL ARCHIVO, NO LA RUTA RECONSTRUIDA ──────────────────────────
    // borrarTemporal() y bytesDeTemporal() rearmaban la ruta a partir
    // del último segmento del Uri y de cacheDir. Funciona mientras la
    // carpeta de destino no cambie nunca — y acaba de cambiar. Guardar
    // el File es una referencia y elimina de golpe la posibilidad de
    // que el escritor y el lector miren a sitios distintos.
    private var archivoFotoPendiente: File? = null

    // true = la foto pendiente vive en una fila de MediaStore, no en un
    // archivo nuestro. Cambia cómo se mide y cómo se borra, así que
    // también viaja en el Bundle: si la hoja se recrea y esto se pierde,
    // se mediría el sitio equivocado y saldría "0 bytes" con la foto
    // perfectamente escrita al lado.
    private var fotoEnMediaStore = false

    private var alTenerFoto: ((String?, String?) -> Unit)? = null

    private lateinit var lanzadorCamara: ActivityResultLauncher<Intent>

    // Se registra igual que el de la cámara y por el mismo motivo:
    // registerForActivityResult FUERA de onCreate lanza
    // IllegalStateException, y es de los errores que solo aparecen al
    // usarlo — o sea, en la calle.
    private lateinit var lanzadorPermisoCamara: ActivityResultLauncher<String>

    // ── LA SALIDA QUE NO DEPENDE DE NADIE ────────────────────────────
    // ACTION_IMAGE_CAPTURE no es fiable ni consistente: lo que hace cada
    // app de cámara con EXTRA_OUTPUT no lo comprueba ninguna suite de
    // Android, y cada fabricante decide. Este proyecto ya lleva varios
    // ciclos peleándose con eso.
    //
    // Elegir un archivo NO pasa por la app de cámara: lo resuelve el
    // sistema y devuelve un content:// que siempre se puede leer. Es más
    // lento —hay que salir a tomar la foto y volver— pero funciona
    // siempre, y en la calle un camino lento gana a uno que a veces no
    // existe.
    //
    // Solo aparece DESPUÉS de que la cámara falle. No es una función
    // nueva metida por gusto: es el respaldo de una que está rota.
    private lateinit var lanzadorGaleria: ActivityResultLauncher<String>
    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        // ── LA FOTO SOBREVIVE A LA RECREACIÓN ─────────────────────────
        // La app de cámara toma el frente y Android puede destruir esta
        // hoja para recuperar memoria. Al volver, uriFotoPendiente y
        // alTenerFoto son propiedades normales: valen null.
        //
        // Y ahí moría todo en silencio: el callback hacía cb?.invoke()
        // con cb nulo, así que no se ejecutaba nada. Ni estado, ni error,
        // ni foto. El gestor abría la cámara, tomaba la foto, y volvía a
        // una pantalla idéntica sin una sola pista de qué pasó.
        outState.putString("uriFotoPendiente", uriFotoPendiente?.toString())
        outState.putString("archivoFotoPendiente", archivoFotoPendiente?.absolutePath)
        outState.putBoolean("fotoEnMediaStore", fotoEnMediaStore)
        // v419: en modo nativo, lo que no vive en una vista (al editar, perder
        // la fecha la dejaría vacía en Firebase).
        if (nativo != null) {
            outState.putString("ns_tipo", tipoActual)
            outState.putString("ns_fecha", fechaSeleccionada)
            outState.putString("ns_lat", domLatCapturada)
            outState.putString("ns_lng", domLngCapturada)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // ── AQUÍ NO SE CIERRA SOLA, Y ES DELIBERADO ──────────────────
        // ClienteSheet y EditarClienteSheet sí se cierran al restaurarse:
        // son hojas de consulta y lo único que se pierde es un toque.
        //
        // Ésta no. Aquí hay un cliente entero tecleado a mano —nombre,
        // cuenta, domicilio, cuotas—, muchas veces de pie en la puerta.
        // Cerrarla borraría todo eso sin avisar, que es peor que una
        // hoja a medio funcionar.
        //
        // Lo que sí se hace es recuperar el WebView, que es lo único que
        // se pierde al restaurarse. Ver recuperarWebView().
        // v419: el modo nativo viaja en los argumentos. Al editar, las fotos
        // no se saben hasta leerlas; si la hoja se recreó, ya no se leen y
        // se quedan sin saber (guardar no las toca). El permiso de ubicación
        // se pide en la hoja (CLAUDE.md §7) y el lanzador solo se registra aquí.
        // Editar en modo nativo no usa el WebView (ni escaneo): no se busca.
        val ses = FormularioNativo.sesionDe(arguments)
        nativo = ses
        if (savedInstanceState != null && ses?.esEdicion != true) recuperarWebView()
        if (ses != null && savedInstanceState != null) {
            tipoActual = savedInstanceState.getString("ns_tipo") ?: tipoActual
            fechaSeleccionada = savedInstanceState.getString("ns_fecha") ?: fechaSeleccionada
            domLatCapturada = savedInstanceState.getString("ns_lat") ?: domLatCapturada
            domLngCapturada = savedInstanceState.getString("ns_lng") ?: domLngCapturada
        }
        if (ses != null) {
            if (ses.esEdicion) {
                fotoPersonaConocida = false
                fotoDomicilioConocida = false
            }
            lanzadorPermisoUbicacion = registerForActivityResult(
                ActivityResultContracts.RequestMultiplePermissions()
            ) { r ->
                if (!isAdded) return@registerForActivityResult
                if (r.values.any { it }) ubicarNativo()
                else decirEscaneo(PERMISO_UBICACION, tambienSnackbar = true, destino = R.id.estadoUbicacion)
            }
        }
        savedInstanceState?.getString("uriFotoPendiente")?.let {
            uriFotoPendiente = try { Uri.parse(it) } catch (_: Throwable) { null }
        }
        savedInstanceState?.getString("archivoFotoPendiente")?.let {
            archivoFotoPendiente = try { File(it) } catch (_: Throwable) { null }
        }
        fotoEnMediaStore = savedInstanceState?.getBoolean("fotoEnMediaStore", false) ?: false
        // El lanzador se registra en onCreate y NUNCA después: registrarlo
        // más tarde lanza IllegalStateException, y es de los errores que
        // solo aparecen al usarlo.
        lanzadorPermisoCamara = registerForActivityResult(
            ActivityResultContracts.RequestPermission()
        ) { concedido ->
            val cb = alTenerFoto
            alTenerFoto = null
            if (cb == null) {
                // La hoja se recreó mientras el diálogo del sistema estaba
                // al frente. No se puede continuar solo, pero tampoco se
                // deja al gestor mirando una pantalla que no reaccionó.
                decirEscaneo(
                    if (concedido) "✅ Permiso de cámara concedido. Toca escanear otra vez."
                    else "❌ Sin permiso de cámara no se puede escanear.",
                    tambienSnackbar = true
                )
                return@registerForActivityResult
            }
            if (concedido) lanzarCamaraConPermiso(cb)
            else cb.invoke(null, "sin_permiso_camara")
        }

        lanzadorGaleria = registerForActivityResult(
            ActivityResultContracts.GetContent()
        ) { uri ->
            val cb = alTenerFoto
            alTenerFoto = null
            if (uri == null) {
                if (cb == null) decirEscaneo("No se eligió ninguna foto.", tambienSnackbar = true)
                else cb.invoke(null, "sinfoto:0:0")
                return@registerForActivityResult
            }
            // Se lee con el mismo leerComoDataUrl() de siempre: trabaja
            // sobre el contentResolver, así que le da igual si el
            // content:// viene de la cámara o del selector. Reduce a
            // 1600px y corrige la orientación EXIF igual que antes.
            try {
                val dataUrl = leerComoDataUrl(uri)
                if (dataUrl == null) {
                    if (cb == null) decirEscaneo("❌ No se pudo leer esa foto.", tambienSnackbar = true)
                    else cb.invoke(null, "no se pudo leer la foto elegida")
                } else {
                    if (cb == null) decirEscaneo("📷 Foto elegida, pero la pantalla se reinició. Tócalo otra vez.", tambienSnackbar = true)
                    else cb.invoke(dataUrl, null)
                }
            } catch (e: Throwable) {
                Traza.anota("NuevoClienteSheet.galeria", e)
                cb?.invoke(null, e.message ?: "error al leer la foto elegida")
            }
        }

        lanzadorCamara = registerForActivityResult(
            ActivityResultContracts.StartActivityForResult()
        ) { resultado ->
            val uri = uriFotoPendiente
            val archivo = archivoFotoPendiente
            val enMediaStore = fotoEnMediaStore
            uriFotoPendiente = null
            archivoFotoPendiente = null
            fotoEnMediaStore = false
            val cb = alTenerFoto
            alTenerFoto = null
            // NUNCA EN SILENCIO. Si la hoja se recreó mientras la cámara
            // estaba al frente, cb es null — pero la foto sí existe. Se
            // reencamina al escaneo, y si tampoco eso se puede, al menos
            // se dice en pantalla.
            val entregar: (String?, String?) -> Unit = { dataUrl, err ->
                if (cb != null) cb.invoke(dataUrl, err)
                else avisarFotoHuerfana(dataUrl, err)
            }
            // ═══ EL CÓDIGO DE RESULTADO MIENTE. EL ARCHIVO NO. ═══════════
            //
            // Aquí estaba el fallo que dejaba el escáner mudo. Cualquier
            // resultCode distinto de RESULT_OK entraba por `entregar(null,
            // "cancelado")`, y mensajeErrorFoto() devuelve CADENA VACÍA para
            // todo lo que contenga "cancel". Cadena vacía en decirEscaneo()
            // repone el rótulo normal del botón y limpia el estado.
            //
            // O sea: abre la cámara, tomas la foto, vuelves — y la pantalla
            // queda EXACTAMENTE como estaba, sin una letra. Literalmente "no
            // dice absolutamente nada". Y el JavaScript ni se llegaba a
            // llamar, por eso la traza salía vacía y por eso ninguna de las
            // correcciones del lado JS podía cambiar nada: estaban en la
            // mitad equivocada del sistema.
            //
            // Y hay un segundo problema debajo del primero: muchas apps de
            // cámara de Android devuelven RESULT_CANCELED **habiendo escrito
            // el archivo igual**. Es una inconsistencia conocida y vieja de
            // ACTION_IMAGE_CAPTURE: cada fabricante decide. Fiarse del
            // código de resultado tira fotos buenas.
            //
            // Ahora manda el archivo: si tiene bytes, se usa, diga lo que
            // diga el código. Y si no los tiene, se dice CON el código y el
            // tamaño, para no volver a adivinar.
            // El nombre del mecanismo viaja en el error. Si vuelve a
            // fallar, el mensaje dirá si fue con MediaStore o con el
            // FileProvider — y eso es la mitad del diagnóstico.
            val via = if (enMediaStore) "ms" else "fp"
            val bytes = if (enMediaStore) bytesDeUri(uri) else bytesDe(archivo)
            if (uri == null || bytes <= 0L) {
                soltarPendiente(uri, archivo, enMediaStore)
                entregar(null, "sinfoto:${resultado.resultCode}:${bytes}:$via")
                return@registerForActivityResult
            }
            try {
                val dataUrl = leerComoDataUrl(uri)
                soltarPendiente(uri, archivo, enMediaStore)
                if (dataUrl == null) entregar(null, "no se pudo leer la foto")
                else entregar(dataUrl, null)
            } catch (e: Throwable) {
                soltarPendiente(uri, archivo, enMediaStore)
                entregar(null, e.message ?: "error al procesar la foto")
            }
        }
    }

    /**
     * Dice algo del escaneo, y que se vea.
     *
     * ── POR QUÉ NO SE VEÍA NADA ────────────────────────────────────
     * Todo el flujo escribía sobre `estadoEscaneo`, una referencia
     * CAPTURADA en onViewCreated. Si Android recrea la hoja mientras la
     * cámara está al frente —cosa que hace, y es justo cuando más falta
     * hace el aviso—, esa referencia apunta a un TextView de la
     * jerarquía VIEJA. Escribirle no truena y no se ve: el texto acaba
     * en una vista que ya no está en pantalla.
     *
     * Aquí la vista se busca FRESCA cada vez. Y lo importante va además
     * por Snackbar, que se pinta encima de todo y no depende de dónde
     * esté el scroll ni de qué vista sobrevivió.
     */
    /**
     * Ejecuta JS en el WebView, despertándolo primero.
     *
     * ═══ POR QUÉ EL ESCÁNER NO DECÍA NADA ═══
     *
     * Esta hoja se muestra sobre la Activity VISIBLE, que casi siempre
     * es CarteraSheet o HoySheet — Activities nativas, separadas de la
     * que aloja el WebView.
     *
     * Con una Activity encima, Capacitor llama a webView.onPause(), y
     * eso SUSPENDE la ejecución de JavaScript. evaluateJavascript no
     * falla: se encola y no corre nunca. Ni resultado, ni error, ni una
     * pista. Justo los setenta segundos de silencio que se veían.
     *
     * onResume() + resumeTimers() lo despiertan. Es seguro llamarlos de
     * más: si ya estaba despierto, no hacen nada.
     *
     * Vale para el escaneo, el GPS, las fotos y el guardado — TODO lo
     * que esta hoja delega en JS pasaba por aquí y fallaba igual.
     */
    /**
     * Recupera el WebView tras una recreación.
     *
     * El plugin se lo pasa a esta hoja al crearla, y esa referencia no
     * sobrevive a que Android recree la Activity. Sin ella, GPS, fotos,
     * escaneo y guardado dejan de funcionar EN SILENCIO.
     *
     * Se busca en la jerarquía de la Activity que aloja el puente. Si no
     * aparece, se dice: mejor un aviso que cuatro botones muertos.
     */
    private fun recuperarWebView() {
        if (webView != null) return
        try {
            val raiz = activity?.window?.decorView as? ViewGroup ?: return
            webView = buscarWebView(raiz)
        } catch (e: Throwable) {
            Traza.anota("NuevoClienteSheet.recuperarWebView", e)
        }
        if (webView == null) {
            decirEscaneo("⚠️ La pantalla se reinició. Guarda lo que llevas y vuelve a abrirla.", tambienSnackbar = true)
        }
    }

    private fun buscarWebView(v: android.view.View): android.webkit.WebView? {
        if (v is android.webkit.WebView) return v
        if (v is ViewGroup) {
            for (i in 0 until v.childCount) {
                buscarWebView(v.getChildAt(i))?.let { return it }
            }
        }
        return null
    }

    private fun ejecutarEnJs(js: String, alVolver: ValueCallback<String>? = null) {
        val wv = webView ?: return
        try {
            wv.onResume()
            wv.resumeTimers()
        } catch (e: Throwable) {
            Traza.anota("NuevoClienteSheet.despertarWebView", e)
        }
        try {
            wv.evaluateJavascript(js, alVolver)
        } catch (e: Throwable) {
            Traza.anota("NuevoClienteSheet.ejecutarEnJs", e)
        }
    }

    private fun decirEscaneo(texto: String, tambienSnackbar: Boolean = false, destino: Int = R.id.estadoEscaneo) {
        try {
            val v = view ?: return
            v.findViewById<TextView>(destino)?.text = texto

            // ── EL BOTÓN TAMBIÉN LO DICE ──────────────────────────────
            // Tercera red, y la que no depende de nada: el TextView puede
            // quedar fuera de pantalla si el formulario está scrolleado, y
            // el Snackbar depende de que el tema tenga colores legibles
            // —que es justo lo que faltaba—. El botón que el gestor acaba
            // de tocar está delante de sus ojos por definición.
            if (destino == R.id.estadoEscaneo) {
                // AppCompatButton, no MaterialButton: castearlo al tipo
                // equivocado devuelve null en silencio y el botón nunca
                // diría nada. Se usa Button, que cubre a los dos.
                v.findViewById<android.widget.Button>(R.id.btnEscanear)?.let { b ->
                    b.text = if (texto.isBlank()) FormularioGala.textoEscanear() else texto
                }
            }

            if (tambienSnackbar) {
                val barra = Snackbar.make(v, texto, Snackbar.LENGTH_LONG)
                // Colores a mano además del tema: si un tema futuro los
                // vuelve a dejar sin definir, el aviso se sigue leyendo.
                try {
                    barra.setBackgroundTint(0xFFE8E6E1.toInt())
                    barra.setTextColor(0xFF12100E.toInt())
                } catch (e: Throwable) { Traza.anota("NuevoClienteSheet.snackColor", e) }
                barra.show()
            }
        } catch (e: Throwable) {
            Traza.anota("NuevoClienteSheet.decirEscaneo", e)
        }
    }

    /**
     * La foto volvió y nadie la esperaba.
     *
     * Pasa cuando Android recreó esta hoja mientras la cámara estaba al
     * frente. Antes esto era el final del camino y no se veía nada; ahora
     * se le dice al gestor qué ocurrió para que pueda repetir la foto en
     * vez de creer que la app está rota.
     */
    private fun avisarFotoHuerfana(dataUrl: String?, err: String?) {
        // Antes había aquí una rama `err == "cancelado" -> ""` que hacía
        // exactamente lo mismo que la de mensajeErrorFoto: callarse. Era
        // el segundo camino al silencio, y se llega a él justo cuando
        // Android recreó la hoja con la cámara al frente — o sea cuando
        // más falta hace un aviso, porque el gestor no tiene forma de
        // saber que la pantalla se reinició debajo de la cámara.
        val texto = when {
            dataUrl != null -> "📷 La foto se tomó, pero la pantalla se reinició. Tócalo otra vez."
            else -> "❌ ${mensajeErrorFoto(err)}"
        }
        if (texto.isBlank()) return
        decirEscaneo(texto, tambienSnackbar = true)
    }

    /** Borra el archivo temporal: la foto vive lo que tarda en leerse. */
    /**
     * Suelta la foto pendiente viva donde viva. La foto dura lo que
     * tarda en leerse: es la pantalla de un cliente del banco y no tiene
     * por qué quedarse en el teléfono ni un minuto de más.
     */
    private fun soltarPendiente(uri: Uri?, archivo: File?, enMediaStore: Boolean) {
        try {
            if (enMediaStore) {
                // Se BORRA la fila entera, no solo se le quita el
                // "pendiente". Si se quedara, la captura del PAX
                // aparecería en la galería del gestor.
                if (uri != null) requireContext().contentResolver.delete(uri, null, null)
            } else {
                archivo?.delete()
            }
        } catch (err: Throwable) { Traza.anota("NuevoClienteSheet.soltarPendiente", err) }
    }

    /** Bytes de una fila de MediaStore, sin cargar la imagen. */
    private fun bytesDeUri(uri: Uri?): Long {
        if (uri == null) return 0L
        return try {
            requireContext().contentResolver.openFileDescriptor(uri, "r")
                ?.use { it.statSize } ?: 0L
        } catch (e: Throwable) {
            Traza.anota("NuevoClienteSheet.bytesDeUri", e)
            0L
        }
    }

    /**
     * Un destino en MediaStore, que es la casa de la app de cámara.
     *
     * ── LA ÚLTIMA VARIABLE SIN PROBAR ────────────────────────────────
     * Ya está descartado el permiso (concedido), el silencio (ahora
     * habla) y la carpeta (se prueba contra el FileProvider). Y el
     * escaneo entero funciona: con una foto elegida de la galería lee la
     * cuenta, el nombre y el domicilio completos.
     *
     * Lo único que queda distinto entre el camino que funciona y el que
     * no es QUÉ CLASE DE URI recibe la app de cámara. Un content:// de
     * nuestro FileProvider es territorio ajeno para ella; uno de
     * MediaStore es donde escribe todos los días.
     *
     * IS_PENDING = 1 mientras se toma: la foto NO aparece en la galería
     * ni la ve ninguna otra app. Y al terminar se borra la fila entera,
     * así que tampoco queda después.
     *
     * Solo de Android 10 en adelante. Por debajo, MediaStore exigiría
     * WRITE_EXTERNAL_STORAGE y todo el lío del almacenamiento antiguo,
     * y no vale la pena: se devuelve null y sigue el camino de siempre.
     */
    private fun destinoMediaStore(nombre: String): Uri? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
        return try {
            val valores = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, nombre)
                put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
                put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Convenios")
                put(MediaStore.Images.Media.IS_PENDING, 1)
            }
            requireContext().contentResolver.insert(
                MediaStore.Images.Media.EXTERNAL_CONTENT_URI, valores
            )
        } catch (e: Throwable) {
            Traza.anota("NuevoClienteSheet.destinoMediaStore", e)
            null
        }
    }

    // sondearFotoNativa() se eliminó: era el sondeo del resultado que
    // dejaba window.__tomarFotoNativa() en una variable global de JS.
    // Ya no hace falta — la cámara la lanza este fragmento y el resultado
    // llega por el lanzador de actividades, sin sondear nada.

    /**
     * Abre la cámara ENCIMA de esta hoja.
     *
     * El plugin de Capacitor la lanzaba desde `Plugin.activity`, que
     * apunta siempre al MainActivity del puente — nunca a la pantalla
     * visible. La cámara se abría DEBAJO: se veía "Abriendo cámara…"
     * indefinidamente y solo aparecía al dar atrás. No estaba colgada,
     * estaba tapada.
     *
     * La lanza este fragmento, cuyo contexto sí es el de encima.
     */
    private fun dispararFotoNativa(callback: (dataUrl: String?, error: String?) -> Unit) {
        // ═══ EL PERMISO QUE NADIE PEDÍA ══════════════════════════════
        //
        // El manifest DECLARA android.permission.CAMERA (lo pone el CI).
        // Y la documentación de MediaStore es explícita: si una app
        // declara CAMERA y ese permiso NO está concedido, usar
        // ACTION_IMAGE_CAPTURE falla. En unos equipos lanza
        // SecurityException; en otros —y es lo que se ve aquí— la cámara
        // ABRE con normalidad, deja tomar la foto, y al volver devuelve
        // RESULT_CANCELED sin haber escrito un solo byte.
        //
        // Esta hoja nunca lo pidió. El flujo viejo lo hacía desde JS con
        // el plugin de Capacitor, pero al bajar la cámara a Kotlin esa
        // parte se quedó atrás: mensajeErrorFoto() todavía tiene una
        // rama "sin_permiso_camara" que ningún camino podía producir.
        //
        // Concuerda con lo medido: código 0 y archivo de 0 bytes.
        val permiso = ContextCompat.checkSelfPermission(requireContext(), Manifest.permission.CAMERA)
        if (permiso != PackageManager.PERMISSION_GRANTED) {
            // Se guarda el destino y se pide. Si lo conceden, se relanza
            // solo; si no, se dice — nunca en silencio.
            alTenerFoto = callback
            lanzadorPermisoCamara.launch(Manifest.permission.CAMERA)
            return
        }
        if (USAR_CAMERAX && abrirCamaraPropia(callback)) return
        lanzarCamaraConPermiso(callback)
    }

    /**
     * Abre la cámara de la app. Devuelve false si no se pudo ni
     * intentar, y entonces el que llama sigue con el intent de siempre.
     *
     * El camino viejo NO se borra: queda vivo y completo debajo, y
     * USAR_CAMERAX lo devuelve entero con una línea y una compilación.
     * Es la regla de los cambios grandes de pantalla de este proyecto, y
     * aquí pesa el doble — CameraX es la primera librería nueva que
     * entra desde que MapLibre salió.
     */
    private fun abrirCamaraPropia(callback: (dataUrl: String?, error: String?) -> Unit): Boolean {
        return try {
            val hoja = CamaraSheet()
            // El destino lo pone quien abre, no la hoja de cámara: así el
            // criterio de dónde vive una foto sigue estando en un solo
            // sitio. Interna a propósito — ya no hay ninguna app ajena
            // que tenga que llegar hasta ella.
            hoja.carpetaDestino = File(requireContext().cacheDir, "camara")
            hoja.alTomar = { archivo, error ->
                if (archivo == null) {
                    callback(null, error ?: "cancelado")
                } else {
                    try {
                        val dataUrl = leerComoDataUrl(android.net.Uri.fromFile(archivo))
                        try { archivo.delete() } catch (e2: Throwable) { Traza.anota("NuevoClienteSheet.borrarCx", e2) }
                        if (dataUrl == null) callback(null, "no se pudo leer la foto")
                        else callback(dataUrl, null)
                    } catch (e: Throwable) {
                        try { archivo.delete() } catch (e2: Throwable) { Traza.anota("NuevoClienteSheet.borrarCx", e2) }
                        callback(null, e.message ?: "error al procesar la foto")
                    }
                }
            }
            // ShellNav y no hoja.show() a pelo: show() sobre un
            // FragmentManager con el estado ya guardado lanza excepción,
            // y esa trampa ya está documentada en este proyecto. Además
            // descarta una hoja de cámara anterior esté donde esté, que
            // es lo que evita las pantallas apiladas.
            if (!ShellNav.mostrarUnaSola(parentFragmentManager, "camaraSheet", hoja)) {
                // No se pudo mostrar: se devuelve false y quien llamó
                // sigue con el intent de siempre en vez de quedarse sin
                // cámara.
                hoja.alTomar = null
                return false
            }
            true
        } catch (e: Throwable) {
            // Si CameraX no está en el APK o la hoja no se puede mostrar,
            // esto NO es el final del camino: se vuelve al intent.
            Traza.anota("NuevoClienteSheet.abrirCamaraPropia", e)
            false
        }
    }

    /**
     * Dónde escribe la cámara — el primer destino que el FileProvider
     * sepa traducir de verdad.
     *
     * ── POR QUÉ SE PRUEBA EN VEZ DE ELEGIR ───────────────────────────
     * La v289 movió la foto a almacenamiento externo, pero la lista de
     * raíces del FileProvider vive en un XML que escribe el CI, en OTRO
     * archivo. Si los dos no viajan juntos, getUriForFile() lanza
     * "Failed to find configured root that contains ..." y la cámara ni
     * se abre. Pasó, y con el mensaje completo en pantalla — que es lo
     * único bueno de la historia.
     *
     * Esa dependencia entre el Kotlin y un XML generado en otro sitio no
     * se arregla acordándose: se arregla no dependiendo de ella. Aquí se
     * PRUEBA cada candidato pidiéndole al FileProvider que lo traduzca,
     * y se usa el primero que funcione. Da igual qué raíces acabe
     * teniendo el XML: si hay alguna válida, la encuentra.
     *
     * El orden importa. Primero el externo, que es el que las apps de
     * cámara saben escribir; la caché interna al final, porque es la que
     * devolvía RESULT_CANCELED con cero bytes en el Xiaomi de Angel.
     *
     * Devuelve null si NINGUNA sirve — y entonces se dice y se ofrece la
     * galería, en vez de reventar con una excepción de Android en la
     * cara del gestor.
     */
    private fun destinoFoto(nombre: String): Pair<File, Uri>? {
        val ctx = requireContext()
        val candidatos = ArrayList<File>()
        try { ctx.getExternalFilesDir(Environment.DIRECTORY_PICTURES)?.let { candidatos.add(File(it, "camara")) } }
        catch (e: Throwable) { Traza.anota("NuevoClienteSheet.destino.extPictures", e) }
        try { ctx.getExternalFilesDir(null)?.let { candidatos.add(File(it, "camara")) } }
        catch (e: Throwable) { Traza.anota("NuevoClienteSheet.destino.extFiles", e) }
        candidatos.add(File(ctx.cacheDir, "camara"))

        for (carpeta in candidatos) {
            try {
                carpeta.mkdirs()
                val archivo = File(carpeta, nombre)
                // La única prueba que vale: que el propio FileProvider
                // sepa traducirlo. Si no tiene raíz para esta carpeta,
                // lanza aquí y se pasa a la siguiente.
                val uri = FileProvider.getUriForFile(ctx, "mx.controla.convau.camara", archivo)
                return Pair(archivo, uri)
            } catch (e: Throwable) {
                Traza.anota("NuevoClienteSheet.destinoFoto", "descartado " + carpeta.absolutePath + ": " + (e.message ?: ""))
            }
        }
        return null
    }

    /** Lanza de verdad, ya con el permiso en la mano. */
    private fun lanzarCamaraConPermiso(callback: (dataUrl: String?, error: String?) -> Unit) {
        try {
            val nombre = "pax_${System.currentTimeMillis()}.jpg"

            // ── MEDIASTORE PRIMERO, FILEPROVIDER DESPUÉS ─────────────
            // No se elige uno: se prueba el que más probabilidades tiene
            // y se conserva el otro debajo. Si MediaStore no está
            // disponible (Android 9 o menos, o la inserción falla), sigue
            // exactamente el camino de antes.
            val uriMs = destinoMediaStore(nombre)
            var archivo: File? = null
            val uri: Uri
            if (uriMs != null) {
                uri = uriMs
                fotoEnMediaStore = true
            } else {
                val destino = destinoFoto(nombre)
                if (destino == null) {
                    callback(null, "sinruta")
                    return
                }
                archivo = destino.first
                uri = destino.second
                fotoEnMediaStore = false
            }
            val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(MediaStore.EXTRA_OUTPUT, uri)
                // ── EL FLAG SOLO APLICA A LO QUE VE EL SISTEMA ────────
                // FLAG_GRANT_WRITE_URI_PERMISSION cubre el dato del
                // Intent y su ClipData, no lo que va suelto en un extra.
                // Android normalmente copia EXTRA_OUTPUT al ClipData él
                // solo al lanzar, pero solo si el ClipData viene vacío y
                // los extras no se han empaquetado todavía. Ponerlo a
                // mano quita esa condición de en medio: cuesta una línea
                // y elimina una variable de la investigación.
                clipData = ClipData.newRawUri("", uri)
                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            if (intent.resolveActivity(requireContext().packageManager) == null) {
                callback(null, "no hay app de cámara")
                return
            }
            uriFotoPendiente = uri
            archivoFotoPendiente = archivo
            alTenerFoto = callback
            lanzadorCamara.launch(intent)
        } catch (e: Throwable) {
            uriFotoPendiente = null
            archivoFotoPendiente = null
            fotoEnMediaStore = false
            alTenerFoto = null
            callback(null, e.message ?: "no se pudo abrir la cámara")
        }
    }

    /**
     * Lee la foto, la reduce y la devuelve como data URL — el mismo
     * formato que producía Camera.getPhoto({resultType:'dataUrl'}), para
     * que el lado de JS no note el cambio.
     *
     * 1600px de lado mayor: por debajo, el OCR del ticket de PAX empieza
     * a perder dígitos; por encima, el base64 se vuelve tan grande que
     * cruzar el puente al WebView tarda más que tomar la foto.
     */
    private fun leerComoDataUrl(uri: Uri): String? {
        val cr = requireContext().contentResolver

        // Primera pasada: solo medidas, sin cargar los píxeles.
        val medidas = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        cr.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, medidas) }
        val mayor = maxOf(medidas.outWidth, medidas.outHeight)
        if (mayor <= 0) return null

        var muestra = 1
        while (mayor / muestra > 1600 * 2) muestra *= 2

        val opciones = BitmapFactory.Options().apply { inSampleSize = muestra }
        var bmp = cr.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, opciones)
        } ?: return null

        val lado = maxOf(bmp.width, bmp.height)
        if (lado > 1600) {
            val f = 1600f / lado
            val escalado = Bitmap.createScaledBitmap(
                bmp, (bmp.width * f).toInt(), (bmp.height * f).toInt(), true
            )
            if (escalado !== bmp) { bmp.recycle(); bmp = escalado }
        }

        // La orientación vive en los metadatos EXIF, no en los píxeles:
        // sin esto, una foto tomada en vertical llega acostada y el OCR
        // no reconoce una sola línea.
        val giro = try {
            cr.openInputStream(uri)?.use { entrada ->
                when (ExifInterface(entrada).getAttributeInt(
                    ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL
                )) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                    ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                    ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                    else -> 0f
                }
            } ?: 0f
        } catch (_: Throwable) { 0f }

        if (giro != 0f) {
            val m = Matrix().apply { postRotate(giro) }
            val girado = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
            if (girado !== bmp) { bmp.recycle(); bmp = girado }
        }

        val salida = ByteArrayOutputStream()
        // Calidad 80, la misma que pedía Camera.getPhoto.
        bmp.compress(Bitmap.CompressFormat.JPEG, 80, salida)
        bmp.recycle()
        return "data:image/jpeg;base64," +
            Base64.encodeToString(salida.toByteArray(), Base64.NO_WRAP)
    }


    /** Mismos mensajes amigables que fotos-cliente.js ya usa para los
     *  mismos casos — consistencia con lo que el gestor ya conoce. */
    /**
     * Mensajes de fallo de cámara.
     *
     * ── LA CADENA VACÍA ERA EL FALLO ────────────────────────────────
     * Este `when` devolvía "" para todo lo que dijera "cancel". La idea
     * era no dar la lata cuando el gestor sale de la cámara a propósito.
     * En la práctica se tragaba TODOS los fallos de cámara, porque el
     * lanzador etiquetaba como "cancelado" cualquier resultCode que no
     * fuera RESULT_OK — incluido el de una cámara que sí tomó la foto.
     *
     * Ahora nada devuelve vacío. Un aviso de más cuando el gestor
     * cancela a propósito cuesta un vistazo; un silencio cuando algo se
     * rompió cuesta la tarde, y ya costó varias.
     *
     * El código de resultado y el tamaño del archivo van DENTRO del
     * mensaje. Con eso, la próxima vez no hay que adivinar: 0 bytes con
     * código 0 es una cancelación real; 0 bytes con código -1 es una
     * cámara que dijo que sí y no escribió nada.
     */
    /**
     * Cuando la cámara vuelve sin foto, aquí está el otro camino.
     *
     * Se pinta dentro del contenedor de revisión, que es el único hueco
     * de la hoja que ya existe para poner cosas en caliente. Y guarda el
     * callback: al elegir la foto entra por exactamente el mismo sitio
     * por el que habría entrado la de la cámara, así que ni el escaneo
     * ni las fotos de cliente se enteran de por dónde llegó.
     */
    private fun ofrecerGaleria(callback: (dataUrl: String?, error: String?) -> Unit) {
        try {
            val v = view ?: return
            val cont = v.findViewById<ViewGroup>(R.id.contenedorRevisionEscaneo) ?: return
            cont.removeAllViews()
            val aviso = TextView(requireContext()).apply {
                text = "Tu app de cámara no guardó la foto. Tómala con la cámara normal del teléfono y después elígela aquí."
                setTextColor(FormularioGala.tenue(context))
                textSize = 11f
                setPadding(4, 6, 4, 8)
            }
            val boton = Button(requireContext()).apply {
                text = FormularioGala.textoGaleria()
                setBackgroundResource(FormularioGala.fondoSecundario())
                setTextColor(FormularioGala.tinta(context))
                isAllCaps = false
                setOnClickListener {
                    alTenerFoto = callback
                    cont.removeAllViews()
                    decirEscaneo("🖼️ Elige la foto…")
                    lanzadorGaleria.launch("image/*")
                }
            }
            cont.addView(aviso)
            cont.addView(boton)
        } catch (e: Throwable) {
            Traza.anota("NuevoClienteSheet.ofrecerGaleria", e)
        }
    }

    private fun mensajeErrorFoto(error: String?): String {
        val e = error ?: ""
        if (e == "sin_permiso_camara") {
            return "Falta el permiso de cámara. Ve a Ajustes → Aplicaciones → Convenios → Permisos."
        }
        if (e.startsWith("sinfoto:")) {
            val partes = e.split(":")
            val codigo = partes.getOrNull(1) ?: "?"
            // "ms" = destino de MediaStore, "fp" = FileProvider propio.
            // Si falla con ms, ya no queda nada que probar por este
            // camino y el respaldo bueno es la galería.
            val via = when (partes.getOrNull(3)) {
                "ms" -> "MediaStore"
                "fp" -> "archivo propio"
                else -> "?"
            }
            // ── EL DATO QUE FALTABA PARA NO ADIVINAR OTRA VEZ ─────────
            // Si vuelve a cancelar CON el permiso concedido, entonces no
            // es el permiso: es la app de cámara del teléfono, que no
            // escribe en un content:// ajeno. Y eso ya se arregla en
            // otro sitio. Sin este dato harían falta dos ciclos más.
            val permiso = try {
                if (ContextCompat.checkSelfPermission(requireContext(), Manifest.permission.CAMERA)
                    == PackageManager.PERMISSION_GRANTED) "permiso sí" else "permiso NO"
            } catch (e2: Throwable) { "permiso ?" }
            return if (codigo == "0") "Se canceló la foto. (código 0 · $permiso · $via)"
                   else "La cámara volvió sin guardar nada (código $codigo · $permiso · $via)."
        }
        return when {
            e == "tardó demasiado" -> "Tardó demasiado. Intenta de nuevo."
            e == "sinruta" -> "Ningún destino de foto es válido en este teléfono. Usa el botón de abajo para elegirla."
            e.isBlank() -> "No se pudo tomar la foto."
            // Se recorta: el mensaje de Android trae la ruta completa y
            // tapaba media pantalla. La ruta entera queda en la traza.
            else -> "No se pudo tomar la foto: " + e.take(70)
        }
    }

    /**
     * Cuántos bytes escribió REALMENTE la cámara en el destino.
     *
     * Es el único dato honesto que hay: el resultCode depende de qué app
     * de cámara tenga el teléfono, el archivo no.
     */
    private fun bytesDe(archivo: File?): Long {
        return try {
            if (archivo != null && archivo.exists()) archivo.length() else 0L
        } catch (e: Throwable) {
            Traza.anota("NuevoClienteSheet.bytesDe", e)
            0L
        }
    }


    /**
     * Encadena todo el guardado real: foto de persona (si existe) ->
     * foto de domicilio (si existe) -> escribir los campos ocultos ->
     * llamar guardarCliente() -> sondear el resultado real. Nunca se
     * reimplementa guardarCliente() ni su lógica de duplicados — se
     * reutiliza tal cual, incluida la ruta nativa de duplicados que ya
     * existía antes de esta sesión (NS.mostrarDuplicados).
     */
    private fun guardarClienteCompleto(
        num: String, nombre: String, tel: String, tipo: String,
        deuda: String, inicial: String, npagos: String, cuota: String,
        fecha: String, diaPago: String, zona: String, notas: String,
        domicilio: String, domLat: String, domLng: String,
        callback: (exito: Boolean, mensaje: String?) -> Unit
    ) {
        guardarFotoSiExiste("persona", fotoPersonaDataUrl) { okPersona, errPersona ->
            if (!okPersona) { callback(false, errPersona); return@guardarFotoSiExiste }
            guardarFotoSiExiste("domicilio", fotoDomicilioDataUrl) { okDomicilio, errDomicilio ->
                if (!okDomicilio) { callback(false, errDomicilio); return@guardarFotoSiExiste }
                escribirCamposYGuardar(
                    num, nombre, tel, tipo, deuda, inicial, npagos, cuota,
                    fecha, diaPago, zona, notas, domicilio, domLat, domLng, callback
                )
            }
        }
    }

    /** Si no hay foto capturada de ese tipo, se le dice a JS que no va
     *  ninguna (éxito inmediato); si la hay, se manda y se espera. */
    private fun guardarFotoSiExiste(tipo: String, dataUrl: String?, callback: (Boolean, String?) -> Unit) {
        if (dataUrl == null) {
            // v421: si un intento anterior falló (⚠️ en el formulario), el
            // estado de fotos-cliente.js seguía con la foto que el gestor ya
            // quitó aquí, y se guardaba con el cliente. Con null la suelta
            // (síncrono: va antes que lo que sigue por el mismo WebView).
            ejecutarEnJs("window.fotosSetDesdeNativo && window.fotosSetDesdeNativo('f', ${JSONObject.quote(tipo)}, null);", null)
            callback(true, null)
            return
        }
        val js = "window.fotosSetDesdeNativo('f', ${JSONObject.quote(tipo)}, ${JSONObject.quote(dataUrl)});"
        ejecutarEnJs(js, null)
        sondearGuardarFoto(callback)
    }

    private fun sondearGuardarFoto(callback: (Boolean, String?) -> Unit, intentos: Int = 0) {
        if (!isAdded) { callback(false, null); return }
        val js = """
            (function(){
                return JSON.stringify({resultado: window.__nuevoClienteFotoGuardarRes, error: window.__nuevoClienteFotoGuardarErr});
            })();
        """.trimIndent()
        ejecutarEnJs(js, ValueCallback { resultadoCrudo ->
            if (!isAdded) { callback(false, null); return@ValueCallback }
            try {
                val limpio = resultadoCrudo?.trim('"')?.replace("\\\"", "\"") ?: "{}"
                val json = JSONObject(limpio)
                val res = json.optString("resultado", "null")
                val err = json.optString("error", "null")
                when {
                    res == "ok" -> callback(true, null)
                    err != "null" && err.isNotBlank() -> callback(false, err)
                    intentos >= 25 -> callback(false, "No se pudo procesar la foto (tardó demasiado).")
                    else -> manejador.postDelayed({ sondearGuardarFoto(callback, intentos + 1) }, 300)
                }
            } catch (_: Exception) {
                if (intentos >= 25) callback(false, "No se pudo procesar la foto.")
                else manejador.postDelayed({ sondearGuardarFoto(callback, intentos + 1) }, 300)
            }
        })
    }

    /** Escribe TODOS los campos ocultos del formulario HTML de siempre
     *  y llama a window.guardarCliente() — la misma función protegida
     *  de siempre, sin tocarla ni duplicarle lógica. */
    private fun escribirCamposYGuardar(
        num: String, nombre: String, tel: String, tipo: String,
        deuda: String, inicial: String, npagos: String, cuota: String,
        fecha: String, diaPago: String, zona: String, notas: String,
        domicilio: String, domLat: String, domLng: String,
        callback: (Boolean, String?) -> Unit
    ) {
        fun q(s: String) = JSONObject.quote(s)
        val js = """
            (function(){
                document.getElementById('f-num').value = ${q(num)};
                document.getElementById('f-nombre').value = ${q(nombre)};
                document.getElementById('f-tel').value = ${q(tel)};
                document.getElementById('f-tipo').value = ${q(tipo)};
                document.getElementById('f-deuda').value = ${q(deuda)};
                document.getElementById('f-inicial').value = ${q(inicial)};
                document.getElementById('f-npagos').value = ${q(npagos)};
                document.getElementById('f-cuota').value = ${q(cuota)};
                document.getElementById('f-fecha').value = ${q(fecha)};
                document.getElementById('f-dia').value = ${q(diaPago)};
                document.getElementById('f-zona').value = ${q(zona)};
                document.getElementById('f-notas').value = ${q(notas)};
                document.getElementById('f-domicilio').value = ${q(domicilio)};
                document.getElementById('f-domicilio-lat').value = ${q(domLat)};
                document.getElementById('f-domicilio-lng').value = ${q(domLng)};
                document.getElementById('form-msg').textContent = '';
                window.guardarCliente();
            })();
        """.trimIndent()
        ejecutarEnJs(js, null)
        sondearGuardarCliente(callback)
    }

    private fun sondearGuardarCliente(callback: (Boolean, String?) -> Unit, intentos: Int = 0) {
        if (!isAdded) { callback(false, null); return }
        val js = """
            (function(){
                var msg = document.getElementById('form-msg');
                return JSON.stringify({texto: msg ? msg.textContent : ''});
            })();
        """.trimIndent()
        ejecutarEnJs(js, ValueCallback { resultadoCrudo ->
            if (!isAdded) { callback(false, null); return@ValueCallback }
            try {
                val limpio = resultadoCrudo?.trim('"')?.replace("\\\"", "\"") ?: "{}"
                val json = JSONObject(limpio)
                val texto = json.optString("texto", "")
                when {
                    texto.startsWith("✅") -> callback(true, null)
                    texto.startsWith("⚠️") || texto.startsWith("❌") -> callback(false, texto)
                    // Tope generoso (~45s): puede haber aparecido el
                    // diálogo NATIVO de duplicados que ya existía antes
                    // de esta sesión (NS.mostrarDuplicados) — Angel
                    // necesita tiempo real para revisarlo y decidir, no
                    // es un error solo porque tarde.
                    intentos >= 110 -> callback(false, "No se confirmó el guardado. Si apareció un aviso de posible duplicado, revísalo e inténtalo de nuevo.")
                    else -> manejador.postDelayed({ sondearGuardarCliente(callback, intentos + 1) }, 400)
                }
            } catch (_: Exception) {
                if (intentos >= 110) callback(false, "No se pudo confirmar el guardado.")
                else manejador.postDelayed({ sondearGuardarCliente(callback, intentos + 1) }, 400)
            }
        })
    }
}

/**
 * Un campo que el escaneo puede llenar — mismo criterio que ALTA_CAMPOS
 * en ia-mensajes.js, pero apuntando a vistas/estado nativos en vez de a
 * los <input> ocultos del HTML. A nivel de archivo (no local a
 * onViewCreated) por consistencia con el resto del proyecto: GrupoZona,
 * ParadaRuta y ClienteCartera también viven fuera de su clase.
 */
data class CampoEscaneo(
    val clave: String,
    val etiqueta: String,
    val yaLleno: () -> Boolean,
    val aplicar: (String) -> Unit
)
