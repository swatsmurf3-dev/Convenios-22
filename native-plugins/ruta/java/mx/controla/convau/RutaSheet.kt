package mx.controla.convau

import android.app.AlertDialog
import android.content.DialogInterface
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.getcapacitor.JSObject
import com.google.android.material.appbar.MaterialToolbar
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.button.MaterialButton
import org.json.JSONArray
import org.json.JSONObject
import org.maplibre.android.MapLibre
import org.maplibre.android.annotations.Marker
import org.maplibre.android.annotations.MarkerOptions
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.OnMapReadyCallback

/**
 * Pantalla de Ruta — Activity completa (no BottomSheetDialogFragment
 * como Login). Razón, confirmada contra la documentación oficial de
 * MapLibre: MapView exige reenviar TODOS los eventos de ciclo de vida
 * de la Activity que lo aloja — onCreate, onStart, onResume, onPause,
 * onStop, onDestroy, onSaveInstanceState, onLowMemory — "de lo
 * contrario, tu mapa no funciona correctamente". Ver
 * RutaSheetPlugin.kt para el detalle completo de por qué esto exige
 * una Activity propia en vez de un Fragment.
 *
 * CONTRATO DE DATOS (Regla 4 — nunca se recalcula lo que JS ya calculó):
 *   - _construirRuta() y _ordenarPorProximidad() en JS ya produjeron el
 *     orden por proximidad antes de que esta pantalla exista.
 *   - _rutaDerivar() en JS recalcula membresía (estadoCliente, getHist,
 *     zona, No contactables) cada vez que Firebase notifica un cambio.
 *   - Esta Activity SOLO recibe el resultado ya armado, dos veces:
 *       1) Al abrirse, vía los extras del Intent (mostrarRuta()).
 *       2) Mientras está abierta, vía actualizarSiEstaAbierta() —
 *          llamado por RutaSheetPlugin.actualizarRuta(), cada vez que
 *          JS reenvía un snapshot nuevo de _gemRutaListen().
 *   - Kotlin nunca escribe a Firebase directamente: cada acción del
 *     gestor (cobrar, ir, terminar ruta, ver ficha) se notifica a JS
 *     por evento, y JS decide qué hacer — exactamente como
 *     _cobroRapidoRuta()/window.irACliente() ya hacen hoy.
 */
class RutaSheet : AppCompatActivity(), OnMapReadyCallback {

    // En el cuerpo de la Activity, no en el companion: si no, sería
    // RutaSheet.Companion.Datos y el plugin la usa como RutaSheet.Datos.
    data class Datos(val paradasJson: String, val sinUbicacionJson: String)

    companion object {
        /**
         * BUZÓN DE DATOS — no van por putExtra a propósito. El Binder de
         * Android tiene ~1MB por proceso; un JSON que crece con el tamaño
         * de la cartera puede pasarse y entonces Android mata la app sin
         * error visible. Pasó de verdad en Cartera (10-ago-2026, 781
         * clientes) — ver CarteraSheet.datosPendientes. Aquí los payloads
         * son más chicos, pero crecen igual con la cartera, así que usan el
         * mismo mecanismo por prevención. Un campo estático no se serializa
         * ni cruza el Binder: no tiene ese límite.
         */
        @JvmStatic var datosPendientes: Datos? = null
        const val EXTRA_FECHA_KEY = "fechaKey"
        const val EXTRA_ZONA_LABEL = "zonaLabel"
        const val EXTRA_LAT_COBRADOR = "latCobrador"
        const val EXTRA_LNG_COBRADOR = "lngCobrador"

        /**
         * Misma limitación de plataforma que RutaSheetPlugin.instanciaActiva:
         * no hay mecanismo oficial mejor sin introducir LocalBroadcastManager
         * (deprecado) o una arquitectura ViewModel/LiveData completa para un
         * caso de un solo consumidor. Se limpia en onDestroy().
         */
        private var instanciaAbierta: RutaSheet? = null

        fun actualizarSiEstaAbierta(paradasJson: String, sinUbicacionJson: String) {
            instanciaAbierta?.runOnUiThread {
                instanciaAbierta?.aplicarActualizacion(paradasJson, sinUbicacionJson)
            }
        }

        /**
         * Cierra la Activity desde fuera — llamado por
         * RutaSheetPlugin.cerrarRuta() cuando el gestor terminó la ruta
         * desde el botón del HTML, no desde el propio botón "Terminar
         * ruta" de esta pantalla. Sin diálogo de confirmación aquí:
         * la confirmación ya ocurrió del lado de donde vino la orden
         * (el HTML tiene su propio flujo para eso) — pedirla otra vez
         * sería confirmar dos veces la misma acción.
         */
        fun cerrarSiEstaAbierta() {
            instanciaAbierta?.runOnUiThread {
                instanciaAbierta?.finish()
            }
        }
    }

    private lateinit var mapView: MapView
    private lateinit var toolbar: MaterialToolbar
    private lateinit var lista: RecyclerView
    private lateinit var adaptador: RutaListaAdapter
    private lateinit var comportamientoHoja: BottomSheetBehavior<View>

    private var mapaListo: MapLibreMap? = null
    private val marcadoresParada = mutableMapOf<String, Marker>()

    private var fechaKey: String = ""
    private var zonaLabel: String = ""
    private var latCobrador: Double = 0.0
    private var lngCobrador: Double = 0.0

    /** Estado actual, actualizado por aplicarActualizacion() — la única fuente de verdad para el render. */
    private var paradasActuales: List<ParadaRuta> = emptyList()
    private var sinUbicacionActuales: List<ParadaRuta> = emptyList()

    override fun onCreate(savedInstanceState: Bundle?) {
        // ORDEN CRÍTICO, verificado: setTheme() solo tiene efecto si se
        // llama ANTES de super.onCreate() — después de esa llamada la
        // Activity ya resolvió su tema por defecto (el de Capacitor,
        // AppTheme, el mismo que causó el crash de TextInputLayout en
        // Login) y setTheme() ya no cambia nada, aunque compile sin
        // error. MapLibre.getInstance(this) también debe ir antes de
        // inflar el layout con el MapView — los dos van antes de
        // super.onCreate(), en ese orden.
        MapLibre.getInstance(this)
        setTheme(R.style.Theme_ConvAU)
        super.onCreate(savedInstanceState)
        setContentView(R.layout.rt_ruta)
        // Bordes del sistema — ver Bordes.kt. El mapa se queda de borde
        // a borde a propósito (se ve mejor debajo de las barras); lo que
        // se corrige es la barra superior, que aquí cuelga suelta del
        // CoordinatorLayout, y el fondo de la hoja arrastrable, para que
        // la última parada no quede debajo de la barra de gestos.
        Bordes.aplicar(
            this,
            arriba = listOf(findViewById<View>(R.id.rtToolbar)),
            abajo = listOf(findViewById<View>(R.id.rtHoja))
        )

        fechaKey = intent.getStringExtra(EXTRA_FECHA_KEY) ?: ""
        zonaLabel = intent.getStringExtra(EXTRA_ZONA_LABEL) ?: ""
        latCobrador = intent.getDoubleExtra(EXTRA_LAT_COBRADOR, 0.0)
        lngCobrador = intent.getDoubleExtra(EXTRA_LNG_COBRADOR, 0.0)

        mapView = findViewById(R.id.rtMapa)
        mapView.onCreate(savedInstanceState)
        mapView.getMapAsync(this)

        toolbar = findViewById(R.id.rtToolbar)
        toolbar.title = if (zonaLabel.isNotBlank()) "Ruta · $zonaLabel" else "Ruta de hoy"
        toolbar.setNavigationOnClickListener { confirmarTerminarRuta() }
        toolbar.setOnMenuItemClickListener { item ->
            if (item.itemId == R.id.rt_menu_historial) {
                RutaSheetPlugin.notificar("verHistorialRutas", JSObject())
                true
            } else {
                false
            }
        }

        lista = findViewById(R.id.rtLista)
        lista.layoutManager = LinearLayoutManager(this)
        adaptador = RutaListaAdapter(
            onCobrar = { parada -> confirmarOEditarCobro(parada) },
            onIr = { parada -> abrirNavegacionExterna(parada) },
            onVerFicha = { parada -> notificarVerFicha(parada) }
        )
        lista.adapter = adaptador

        val hoja = findViewById<View>(R.id.rtHoja)
        comportamientoHoja = BottomSheetBehavior.from(hoja)

        configurarHeroParada()

        // Del buzón estático, no del Intent (ver datosPendientes arriba).
        val _d = datosPendientes; datosPendientes = null
        val paradasJson = _d?.paradasJson ?: "[]"
        val sinUbicacionJson = _d?.sinUbicacionJson ?: "[]"
        aplicarActualizacion(paradasJson, sinUbicacionJson)
    }

    override fun onMapReady(map: MapLibreMap) {
        mapaListo = map
        // OpenFreeMap: sin llave, sin registro — confirmado como uso
        // normal y sostenido del servicio público (ver propuesta §12
        // y la verificación de la sesión que decidió MapLibre).
        map.setStyle("https://tiles.openfreemap.org/styles/liberty") {
            if (latCobrador != 0.0 || lngCobrador != 0.0) {
                map.cameraPosition = CameraPosition.Builder()
                    .target(LatLng(latCobrador, lngCobrador))
                    .zoom(14.0)
                    .build()
            }
            dibujarMarcadores()
        }
    }

    /**
     * Punto único de entrada para pintar la pantalla completa — llamado
     * al abrir (con los extras del Intent) y cada vez que JS reenvía un
     * snapshot nuevo vía actualizarSiEstaAbierta(). Nunca recalcula
     * nada: solo parsea el JSON ya armado y actualiza las 3 vistas
     * (hero, resumen, lista/mapa).
     */
    private fun aplicarActualizacion(paradasJson: String, sinUbicacionJson: String) {
        paradasActuales = parsearParadas(paradasJson)
        sinUbicacionActuales = parsearParadas(sinUbicacionJson)

        actualizarHeroParada()
        actualizarResumen()
        actualizarListaYVacio()
        dibujarMarcadores()
    }

    private fun parsearParadas(json: String): List<ParadaRuta> {
        return try {
            val arr = JSONArray(json)
            (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                ParadaRuta(
                    clienteId = o.optString("clienteId"),
                    nombre = o.optString("nombre"),
                    domicilio = o.optString("domicilio"),
                    cuotaSemanal = o.optDouble("cuotaSemanal", 0.0),
                    domLat = if (o.has("domLat") && !o.isNull("domLat")) o.optDouble("domLat") else null,
                    domLng = if (o.has("domLng") && !o.isNull("domLng")) o.optDouble("domLng") else null,
                    tipo = o.optString("tipo"),
                    numCliente = o.optString("numCliente"),
                    zona = o.optString("zona"),
                    dist = o.optDouble("dist", 0.0),
                    visitado = o.optBoolean("visitado", false),
                    excluido = o.optBoolean("excluido", false)
                )
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    // ═══ HERO DE LA SIGUIENTE PARADA — mismo criterio que _renderRutaLista():
    //     la primera no visitada/no excluida del orden por proximidad. ═══
    private fun paradaSiguiente(): ParadaRuta? =
        paradasActuales.firstOrNull { !it.visitado && !it.excluido }

    private fun configurarHeroParada() {
        findViewById<MaterialButton>(R.id.rtHeroBtnCobrar).apply {
            setOnClickListener {
                paradaSiguiente()?.let { confirmarOEditarCobro(it) }
            }
            setOnLongClickListener { vista ->
                paradaSiguiente()?.let { parada ->
                    vista.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                    mostrarDialogoMonto(parada)
                }
                true
            }
        }
        findViewById<MaterialButton>(R.id.rtHeroBtnIr).setOnClickListener {
            paradaSiguiente()?.let { abrirNavegacionExterna(it) }
        }
        findViewById<View>(R.id.rtHeroParada).setOnClickListener {
            paradaSiguiente()?.let { notificarVerFicha(it) }
        }
    }

    private fun actualizarHeroParada() {
        val hero = findViewById<View>(R.id.rtHeroParada)
        val p = paradaSiguiente()
        if (p == null) {
            hero.visibility = View.GONE
            return
        }
        hero.visibility = View.VISIBLE
        findViewById<TextView>(R.id.rtHeroNombre).text = p.nombre
        findViewById<TextView>(R.id.rtHeroDomicilio).text = p.domicilio.ifBlank { "Sin domicilio guardado" }
        findViewById<TextView>(R.id.rtHeroMonto).text = formatearMonto(p.cuotaSemanal)
        findViewById<TextView>(R.id.rtHeroDist).text = formatearDistancia(p.dist)
        findViewById<MaterialButton>(R.id.rtHeroBtnIr).isEnabled = p.domLat != null
    }

    // ═══ RESUMEN — mismos 3 datos que ruta-resumen-bar del HTML ═══
    private fun actualizarResumen() {
        val visitados = paradasActuales.count { it.visitado }
        val pendientes = paradasActuales.size - visitados
        val recaudado = paradasActuales.filter { it.visitado }.sumOf { it.cuotaSemanal }

        findViewById<TextView>(R.id.rtResumenCobrados).text = visitados.toString()
        findViewById<TextView>(R.id.rtResumenPendientes).text = pendientes.toString()
        findViewById<TextView>(R.id.rtResumenRecaudado).text = formatearMonto(recaudado)
    }

    // ═══ LISTA — excluye la que ya se muestra como hero, agrega "sin ubicación" al final ═══
    private fun actualizarListaYVacio() {
        val siguiente = paradaSiguiente()
        val resto = paradasActuales.filter { it != siguiente }

        adaptador.actualizar(resto, sinUbicacionActuales)

        val vacio = findViewById<View>(R.id.rtVacio)
        val hayContenido = paradasActuales.isNotEmpty() || sinUbicacionActuales.isNotEmpty()
        vacio.visibility = if (hayContenido) View.GONE else View.VISIBLE
        lista.visibility = if (hayContenido) View.VISIBLE else View.GONE
    }

    // ═══ MAPA — marcadores por estado, mismo criterio de color que _renderRutaMapa() ═══
    private fun dibujarMarcadores() {
        val map = mapaListo ?: return
        marcadoresParada.values.forEach { it.remove() }
        marcadoresParada.clear()

        paradasActuales.forEachIndexed { i, p ->
            val lat = p.domLat ?: return@forEachIndexed
            val lng = p.domLng ?: return@forEachIndexed
            val numero = if (p.visitado) "✓" else if (p.excluido) "—" else (i + 1).toString()
            val marker = map.addMarker(
                MarkerOptions()
                    .position(LatLng(lat, lng))
                    .title(p.nombre)
                    .snippet("$numero · ${formatearMonto(p.cuotaSemanal)} · ${formatearDistancia(p.dist)}")
            )
            marcadoresParada[p.clienteId] = marker
        }
    }

    // ═══ ACCIONES — Kotlin nunca escribe a Firebase, siempre notifica a JS ═══

    /**
     * Toque normal en Cobrar = un solo paso con el monto sugerido
     * (cuotaSemanal), sin diálogo — el flujo de un solo toque pedido.
     * Retención larga = mostrarDialogoMonto() para abono parcial o
     * pago distinto (ver configurarHeroParada() y RutaListaAdapter).
     */
    private fun confirmarOEditarCobro(parada: ParadaRuta) {
        val datos = JSObject()
        datos.put("clienteId", parada.clienteId)
        datos.put("monto", parada.cuotaSemanal)
        RutaSheetPlugin.notificar("cobroRegistrado", datos)
    }

    private fun mostrarDialogoMonto(parada: ParadaRuta) {
        val vista = layoutInflater.inflate(R.layout.dialogo_registrar_cobro, null)
        val campoMonto = vista.findViewById<EditText>(R.id.campoMonto)
        val campoNota = vista.findViewById<EditText>(R.id.campoNota)

        campoMonto.setText(formatearMonto(parada.cuotaSemanal).replace(Regex("[^0-9.]"), ""))
        campoMonto.setSelection(campoMonto.text.length)

        AlertDialog.Builder(this)
            .setTitle("Registrar cobro")
            .setView(vista)
            .setPositiveButton("Registrar") { _, _ ->
                val monto = campoMonto.text.toString().toDoubleOrNull()
                if (monto == null || monto <= 0.0) {
                    android.widget.Toast.makeText(this, "El monto debe ser mayor a \$0.", android.widget.Toast.LENGTH_SHORT).show()
                    return@setPositiveButton
                }
                val datos = JSObject()
                datos.put("clienteId", parada.clienteId)
                datos.put("monto", monto)
                datos.put("nota", campoNota.text.toString())
                RutaSheetPlugin.notificar("cobroRegistrado", datos)
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun abrirNavegacionExterna(parada: ParadaRuta) {
        val lat = parada.domLat ?: return
        val lng = parada.domLng ?: return
        val uri = android.net.Uri.parse("https://www.google.com/maps/dir/?api=1&destination=$lat,$lng")
        startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, uri))
    }

    private fun notificarVerFicha(parada: ParadaRuta) {
        val datos = JSObject()
        datos.put("clienteId", parada.clienteId)
        RutaSheetPlugin.notificar("verFichaCliente", datos)
    }

    private fun confirmarTerminarRuta() {
        AlertDialog.Builder(this)
            .setTitle("¿Terminar la ruta de hoy?")
            .setMessage("Los cobros ya registrados se conservan. Puedes retomarla más tarde si quedan pendientes.")
            .setPositiveButton("Terminar ruta") { _, _ ->
                // Se limpia instanciaAbierta ANTES de notificar el
                // evento, no después de finish(). Si esto quedara en
                // el orden contrario, existiría una ventana de carrera
                // real: JS recibe "rutaCerrada", llama de vuelta a
                // cerrarRuta() -> cerrarSiEstaAbierta(), y esa llamada
                // podría alcanzar a esta Activity todavía en proceso de
                // cerrarse (finish() no es instantáneo). Limpiando la
                // referencia primero, esa llamada de vuelta ya es un
                // no-op limpio sin depender de ninguna carrera.
                if (instanciaAbierta === this) instanciaAbierta = null
                RutaSheetPlugin.notificar("rutaCerrada", JSObject())
                finish()
            }
            .setNegativeButton("Seguir en la ruta", null)
            .show()
    }

    override fun onBackPressed() {
        if (comportamientoHoja.state == BottomSheetBehavior.STATE_EXPANDED) {
            comportamientoHoja.state = BottomSheetBehavior.STATE_HALF_EXPANDED
        } else {
            confirmarTerminarRuta()
        }
    }

    // ═══ Reenvío completo del ciclo de vida al MapView — confirmado
    //     contra 5 ejemplos oficiales idénticos de MapLibre: sin esto,
    //     "el mapa no funciona correctamente". ═══

    override fun onStart() {
        super.onStart()
        mapView.onStart()
        instanciaAbierta = this
    }

    override fun onResume() {
        super.onResume()
        mapView.onResume()
    }

    override fun onPause() {
        mapView.onPause()
        super.onPause()
    }

    override fun onStop() {
        mapView.onStop()
        if (instanciaAbierta === this) instanciaAbierta = null
        super.onStop()
    }

    override fun onDestroy() {
        super.onDestroy()
        mapaListo?.let {
            marcadoresParada.values.forEach { m -> m.remove() }
        }
        mapView.onDestroy()
        if (instanciaAbierta === this) instanciaAbierta = null
    }

    override fun onLowMemory() {
        super.onLowMemory()
        mapView.onLowMemory()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        mapView.onSaveInstanceState(outState)
    }
}

/** Modelo simple de una parada — sin lógica, solo los campos que JS ya calculó. */
data class ParadaRuta(
    val clienteId: String,
    val nombre: String,
    val domicilio: String,
    val cuotaSemanal: Double,
    val domLat: Double?,
    val domLng: Double?,
    val tipo: String,
    val numCliente: String,
    val zona: String,
    val dist: Double,
    val visitado: Boolean,
    val excluido: Boolean
)

/** Mismo formato que fmt() en JS: "$1,234" sin decimales. */
fun formatearMonto(valor: Double): String {
    val entero = Math.round(valor)
    return "$" + String.format("%,d", entero)
}

/** Mismo formato que _fmtDist() en JS: metros bajo 1km, km con un decimal después. */
fun formatearDistancia(km: Double): String {
    return if (km < 1.0) "${Math.round(km * 1000)} m" else String.format("%.1f km", km)
}
