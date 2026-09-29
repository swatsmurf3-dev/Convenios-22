package mx.controla.convau

import android.app.Dialog
import android.content.Context
import android.graphics.Color
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.widget.Button
import android.widget.FrameLayout
import android.widget.TextView
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.fragment.app.DialogFragment
import org.osmdroid.config.Configuration
import org.osmdroid.events.MapEventsReceiver
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.CopyrightOverlay
import org.osmdroid.views.overlay.MapEventsOverlay
import org.osmdroid.views.overlay.Marker
import java.io.File

/**
 * ═══════════════════════════════════════════════════════════════════
 * MapaSelectorSheet — elegir el domicilio en un mapa, sin WebView (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo que era el selector de Leaflet de index.html (abrirSelectorMapa,
 * mpReverseGeocode, usarUbicacionActual, confirmarUbicacionMapa) con
 * osmdroid y los mosaicos de OpenStreetMap, sin llave. Los textos y lo
 * que queda al confirmar salen de UbicacionReglas (probado contra el JS
 * real); aquí solo el mapa y los toques.
 *
 * LO QUE CAMBIA RESPECTO DEL DE JS, A PROPÓSITO:
 *  · Sin buscador. Buscar una dirección escrita es texto → coordenadas:
 *    un pin malo no se ve (CLAUDE.md §10). El pin sale del GPS o de donde
 *    el gestor toca; la dirección sale de ese punto como borrador.
 *  · Sin punto de partida en la Ciudad de México: si no hay coordenadas
 *    ni GPS, el mapa abre en Ciudad Victoria.
 *  · «Usar esta dirección» no hace nada hasta que hay un punto: el de JS
 *    podía confirmar sin punto y dejaba el domicilio vacío o con el
 *    texto de ayuda.
 *
 * OSMDROID: la ruta de su caché va a cacheDir (sin permisos de
 * almacenamiento) y el User-Agent es el paquete de la app, que es lo que
 * pide la política de mosaicos de OpenStreetMap; con el de fábrica de
 * osmdroid los servidores contestan con un mosaico de «bloqueado».
 * La atribución «© OpenStreetMap contributors» va encima del mapa.
 *
 * El permiso de ubicación se pide aquí mismo (CLAUDE.md §7).
 */
class MapaSelectorSheet : DialogFragment() {

    /** Lo que deja confirmarUbicacionMapa: domicilio y los campos ocultos lat/lng. */
    var alConfirmar: ((UbicacionReglas.Confirmado) -> Unit)? = null

    private var mapa: MapView? = null
    private var pin: Marker? = null
    private var lat: Double? = null
    private var lng: Double? = null
    private var cancelarGps: (() -> Unit)? = null
    /** Solo cuenta la última respuesta de Nominatim (el pin pudo moverse mientras tanto). */
    private var pedido = 0
    private var gpsInicial = false
    private lateinit var lanzadorPermiso: ActivityResultLauncher<Array<String>>

    companion object {
        /** Ciudad Victoria, el centro si no hay nada mejor. */
        const val VICTORIA_LAT = 23.7369
        const val VICTORIA_LNG = -99.1411
        const val ZOOM = 16.0

        const val SIN_GPS_AL_ABRIR = "Activa la ubicación o toca el mapa donde está el domicilio."
        const val GPS_TARDO = "El GPS tardó demasiado. Sal a cielo abierto e intenta de nuevo, o toca el mapa donde está el domicilio."
        const val GPS_FALLO = "No se pudo obtener tu ubicación. Revisa los permisos y que el GPS esté encendido."

        /** Con las coordenadas que ya tiene el formulario (null si no hay). */
        fun nueva(lat: Double?, lng: Double?): MapaSelectorSheet {
            val hoja = MapaSelectorSheet()
            val b = Bundle()
            if (lat != null && lng != null && !lat.isNaN() && !lng.isNaN()) {
                b.putDouble("lat", lat)
                b.putDouble("lng", lng)
            }
            hoja.arguments = b
            return hoja
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Recibe alConfirmar DESDE FUERA y eso no sobrevive a la recreación:
        // una hoja zombi que no devuelve nada es peor que volver a tocar.
        if (savedInstanceState != null) {
            try { dismissAllowingStateLoss() } catch (err: Throwable) { Traza.anota("MapaSelectorSheet.restaurada", err) }
        }
        lanzadorPermiso = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
            if (!isAdded) return@registerForActivityResult
            if (r.values.any { it }) leerGps(gpsInicial)
            else decir(if (gpsInicial) SIN_GPS_AL_ABRIR else GPS_FALLO)
        }
    }

    override fun onCreateDialog(savedInstanceState: Bundle?): Dialog {
        val d = super.onCreateDialog(savedInstanceState)
        d.requestWindowFeature(Window.FEATURE_NO_TITLE)
        return d
    }

    override fun onStart() {
        super.onStart()
        dialog?.window?.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
    }

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View =
        inflater.inflate(R.layout.sheet_mapa_selector, container, false)

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        val contenedor = view.findViewById<FrameLayout>(R.id.mpMapa)
        val confirmar = view.findViewById<Button>(R.id.mpConfirmar)
        habilitarConfirmar(false)

        try {
            val ctx = requireContext()
            val conf = Configuration.getInstance()
            conf.load(ctx, ctx.getSharedPreferences("osmdroid", Context.MODE_PRIVATE))
            conf.userAgentValue = ctx.packageName
            val base = File(ctx.cacheDir, "osmdroid")
            conf.osmdroidBasePath = base
            conf.osmdroidTileCache = File(base, "tiles")
            val m = MapView(ctx)
            m.setTileSource(TileSourceFactory.MAPNIK)
            m.setMultiTouchControls(true)
            m.setTilesScaledToDpi(true)
            m.setMinZoomLevel(4.0)
            m.setMaxZoomLevel(19.0)
            contenedor.addView(m, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            m.overlays.add(CopyrightOverlay(ctx))
            m.overlays.add(MapEventsOverlay(object : MapEventsReceiver {
                override fun singleTapConfirmedHelper(p: GeoPoint): Boolean {
                    ponerPin(p.latitude, p.longitude, centrar = false)
                    return true
                }
                override fun longPressHelper(p: GeoPoint): Boolean = false
            }))
            val marca = Marker(m)
            marca.setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM)
            marca.setInfoWindow(null as org.osmdroid.views.overlay.infowindow.MarkerInfoWindow?)
            marca.isDraggable = true
            marca.setOnMarkerClickListener { _, _ -> true }
            marca.setOnMarkerDragListener(object : Marker.OnMarkerDragListener {
                override fun onMarkerDrag(marker: Marker) {}
                override fun onMarkerDragStart(marker: Marker) {}
                override fun onMarkerDragEnd(marker: Marker) {
                    ponerPin(marker.position.latitude, marker.position.longitude, centrar = false)
                }
            })
            pin = marca
            mapa = m
            m.controller.setZoom(ZOOM)
            m.controller.setCenter(GeoPoint(VICTORIA_LAT, VICTORIA_LNG))
        } catch (err: Throwable) {
            // Sin mapa (la librería no está o no arrancó) todavía sirve el GPS: se dice y se sigue.
            Traza.anota("MapaSelectorSheet.mapa", err)
            val aviso = TextView(requireContext())
            aviso.text = "El mapa no cargó (" + err.javaClass.simpleName + "). Puedes usar tu ubicación actual."
            aviso.setTextColor(Color.parseColor("#8A93A0"))
            aviso.setPadding(24, 24, 24, 24)
            contenedor.addView(aviso)
        }

        view.findViewById<View>(R.id.mpUsarUbicacion).setOnClickListener { leerGps(false) }
        view.findViewById<View>(R.id.mpCancelar).setOnClickListener {
            try { dismissAllowingStateLoss() } catch (err: Throwable) { Traza.anota("MapaSelectorSheet.cancelar", err) }
        }
        confirmar.setOnClickListener {
            val la = lat
            val ln = lng
            if (la == null || ln == null) return@setOnClickListener
            val texto = view.findViewById<TextView>(R.id.mpDireccion)?.text?.toString() ?: ""
            val r = UbicacionReglas.alConfirmar(texto, la, ln)
            try { alConfirmar?.invoke(r) } catch (err: Throwable) { Traza.anota("MapaSelectorSheet.confirmar", err) }
            try { dismissAllowingStateLoss() } catch (err: Throwable) { Traza.anota("MapaSelectorSheet.cerrar", err) }
        }

        // Con coordenadas ya capturadas se abre ahí (coordenadas → texto: seguro);
        // si no, el GPS, como abrirSelectorMapa sin domicilio.
        val args = arguments
        if (args != null && args.containsKey("lat") && args.containsKey("lng")) {
            ponerPin(args.getDouble("lat"), args.getDouble("lng"), centrar = true)
        } else {
            leerGps(true)
        }
    }

    private fun habilitarConfirmar(si: Boolean) {
        val b = view?.findViewById<Button>(R.id.mpConfirmar) ?: return
        b.isEnabled = si
        b.alpha = if (si) 1f else 0.45f
    }

    private fun decir(texto: String) {
        view?.findViewById<TextView>(R.id.mpDireccion)?.text = texto
    }

    /** Pone el pin (mpInitMap / el clic / el arrastre) y busca su dirección (mpReverseGeocode). */
    private fun ponerPin(la: Double, ln: Double, centrar: Boolean) {
        lat = la
        lng = ln
        val m = mapa
        val p = pin
        if (m != null && p != null) {
            p.position = GeoPoint(la, ln)
            if (!m.overlays.contains(p)) m.overlays.add(p)
            if (centrar) {
                m.controller.setZoom(ZOOM)
                m.controller.setCenter(GeoPoint(la, ln))
            }
            m.invalidate()
        }
        habilitarConfirmar(true)
        val n = ++pedido
        decir(UbicacionReglas.BUSCANDO_DIRECCION)
        UbicacionNativa.direccion(la, ln) { respuesta, fallo ->
            if (!isAdded || n != pedido) return@direccion
            decir(UbicacionReglas.textoReverso(la, ln, respuesta, fallo))
        }
    }

    /** usarUbicacionActual (y la apertura sin coordenadas): GPS fresco, pin, dirección y precisión. */
    private fun leerGps(alAbrir: Boolean) {
        val ctx = context ?: return
        gpsInicial = alAbrir
        if (!UbicacionNativa.permisoConcedido(ctx)) {
            try {
                lanzadorPermiso.launch(UbicacionNativa.PERMISOS)
            } catch (err: Throwable) {
                Traza.anota("MapaSelectorSheet.permiso", err)
                decir(GPS_FALLO)
            }
            return
        }
        view?.findViewById<TextView>(R.id.mpPrecision)?.text = ""
        decir(UbicacionReglas.OBTENIENDO_GPS)
        cancelarGps?.invoke()
        cancelarGps = UbicacionNativa.leer(ctx) { l, error ->
            if (!isAdded) return@leer
            if (l == null) {
                decir(when {
                    alAbrir -> SIN_GPS_AL_ABRIR
                    error == UbicacionNativa.ERROR_TOPE -> GPS_TARDO
                    else -> GPS_FALLO
                })
                return@leer
            }
            ponerPin(l.latitude, l.longitude, centrar = true)
            mostrarPrecision(if (l.hasAccuracy()) l.accuracy.toDouble() else null)
        }
    }

    /** mpMostrarPrecision: el texto siempre, y el color como apoyo (nunca solo). */
    private fun mostrarPrecision(acc: Double?) {
        val tv = view?.findViewById<TextView>(R.id.mpPrecision) ?: return
        val p = UbicacionReglas.precision(acc)
        tv.text = p.texto
        tv.setTextColor(Color.parseColor(when (p.nivel) {
            "verde" -> "#3DDC84"
            "ambar" -> "#FFB547"
            "rojo" -> "#FF4D4D"
            else -> "#8A93A0"
        }))
    }

    override fun onResume() {
        super.onResume()
        try { mapa?.onResume() } catch (err: Throwable) { Traza.anota("MapaSelectorSheet.onResume", err) }
    }

    override fun onPause() {
        try { mapa?.onPause() } catch (err: Throwable) { Traza.anota("MapaSelectorSheet.onPause", err) }
        super.onPause()
    }

    override fun onDestroyView() {
        cancelarGps?.invoke()
        cancelarGps = null
        try { mapa?.onDetach() } catch (err: Throwable) { Traza.anota("MapaSelectorSheet.onDetach", err) }
        mapa = null
        pin = null
        super.onDestroyView()
    }
}
