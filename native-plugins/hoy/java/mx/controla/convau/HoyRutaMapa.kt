package mx.controla.convau

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.graphics.drawable.GradientDrawable
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.SpannableString
import android.text.Spanned
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.GoogleMap
import com.google.android.gms.maps.GoogleMapOptions
import com.google.android.gms.maps.MapView
import com.google.android.gms.maps.model.BitmapDescriptor
import com.google.android.gms.maps.model.BitmapDescriptorFactory
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.LatLngBounds
import com.google.android.gms.maps.model.MarkerOptions
import com.google.android.gms.maps.model.PolygonOptions

/**
 * ═══════════════════════════════════════════════════════════════════
 * HoyRutaMapa — la ruta del banco en el mapa y «Dónde pararme» (v470)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Gala.MAPA_RUTA y Gala.DONDE_PARARME, solo para Angel. PLAN-GALA.md §34.
 * Vive en la MISMA HoySheet, como el resto de Hoy en Gala: HoyPantallaGala
 * decide cuándo se ve (Lista | Mapa) y le pasa el día y la cartera cruda;
 * aquí, el mapa, los marcadores, las dos tarjetas y la ubicación.
 *
 * QUIÉN DECIDE QUÉ: qué punto vale y cuál usa cada cosa, el enlace de
 * «Cómo llegar» y los textos son de MapaRuta; el área de «Dónde pararme»,
 * de PuntosDeGestion (nucleo, los dos con JUnit). Aquí no se calcula nada
 * de negocio: se dibuja.
 *
 * EL MAPA: Google Maps SDK, vista normal, SIN map ID (SKU «Maps SDK», sin
 * tope ni cobro). La llave llega del secreto MAPS_API_KEY al manifest en el
 * CI. Sin llave, o sin los servicios de Google, en lugar del mapa se dice
 * qué falta (CLAUDE.md §8). El MapView sigue el ciclo de vida de HoySheet.
 *
 * LOS COLORES DE LOS MARCADORES son fijos a propósito: van sobre el mapa
 * claro de Google, que no cambia con el Modo Sol. Lo demás (tarjetas,
 * velos) sale de los colores Gala.
 *
 * LOS PUNTOS: en «paradas», cada una en su casa (MapaRuta.casa); en «Dónde
 * pararme», en el punto del banco (MapaRuta.banco), que es contra el que se
 * miden los 150 m y contra el que se calculó el área.
 *
 * LA UBICACIÓN: el permiso se pide aquí, la primera vez que se abre el mapa
 * (CLAUDE.md §7). El punto azul lo pone el SDK; la posición para el empate
 * de «Dónde pararme» y para «centrarme» sale de LocationManager (sin otra
 * librería). Negado: una nota, y el mapa sigue.
 */
class HoyRutaMapa(
    private val act: HoySheet,
    private val alVolver: () -> Unit,
    private val alElegirLista: () -> Unit,
    /** El renglón de la parada, el mismo de la lista (con WhatsApp y la ficha al tocarlo). */
    private val fila: (HoyGala.Parada) -> View,
    /** ¿Tiene marca de hoy (escrito, WhatsApp, vista)? */
    private val marcada: (HoyGala.Parada) -> Boolean,
) {

    companion object {
        /** Solo las fotos de Paparazzi lo fijan: sin MapView (layoutlib no dibuja Google Maps). */
        @Volatile @JvmStatic var sinMapa = false

        /** Solo las fotos: dónde está el gestor (para el empate de «Dónde pararme»). */
        @Volatile @JvmStatic var yoFijo: Pair<Double, Double>? = null

        /** Cuánto se queda «Deshacer» a la vista; 0 = no se quita solo (las fotos: Paparazzi corre los relojes). */
        @Volatile @JvmStatic var deshacerMs = 6000L

        private val VICTORIA = LatLng(23.7369, -99.1411)
        private const val TAG_AREA = "·área·"
    }

    private enum class Modo { PARADAS, PUNTOS }
    private enum class Estilo { NORMAL, TENUE, SIN_DEUDA, ELEGIDO }

    private val ctx: Context = act
    private val raiz = act.findViewById<FrameLayout>(R.id.hygRutaMapa)
    private val lienzo = act.findViewById<FrameLayout>(R.id.hygRutaMapaLienzo)
    private val aviso = act.findViewById<TextView>(R.id.hygRutaMapaAviso)
    private val arriba = act.findViewById<LinearLayout>(R.id.hygRutaMapaArriba)
    private val volver = act.findViewById<View>(R.id.hygRutaMapaVolver)
    private val titulo = act.findViewById<TextView>(R.id.hygRutaMapaTitulo)
    private val nota = act.findViewById<TextView>(R.id.hygRutaMapaNota)
    private val abajo = act.findViewById<LinearLayout>(R.id.hygRutaMapaAbajo)
    private val donde = act.findViewById<TextView>(R.id.hygRutaMapaDonde)
    private val yo = act.findViewById<ImageButton>(R.id.hygRutaMapaYo)
    private val sinUbicacion = act.findViewById<TextView>(R.id.hygRutaMapaSinUbicacion)
    private val tarjeta = act.findViewById<LinearLayout>(R.id.hygRutaMapaTarjeta)
    private val deshacer = act.findViewById<View>(R.id.hygRutaMapaDeshacer)
    private val deshacerTexto = act.findViewById<TextView>(R.id.hygRutaMapaDeshacerTexto)
    private val deshacerBoton = act.findViewById<TextView>(R.id.hygRutaMapaDeshacerBoton)

    private fun color(id: Int) = ContextCompat.getColor(ctx, id)
    private val cTinta = color(R.color.gala_tinta)
    private val cTenue = color(R.color.gala_tenue)
    private val cSobreOro = color(R.color.gala_sobre_oro)
    private val cOroBrillo = color(R.color.gala_oro_brillo)
    private val cAmbar = color(R.color.gala_ambar)

    // ── ESTADO (de presentación, CLAUDE.md §1) ───────────────────────
    private var mapView: MapView? = null
    private var mapa: GoogleMap? = null
    private var iniciada = false
    private var reanudada = false
    private var visible = false
    private var dia: HoyGala.Dia? = null
    private var crudosVistos: Any? = null
    private var crudos: Map<String, Map<String, Any?>> = emptyMap()
    private var modo = Modo.PARADAS
    private var elegida: String? = null
    private var area: PuntosDeGestion.Area? = null
    private var sinBanco = 0
    private var ultimosGestionados: List<String> = emptyList()
    private var encuadrado = false
    private var pidioPermiso = false
    private var centrarAlLlegar = false
    private var ubicacion: Location? = null
    private var oyendo = false
    private var lanzador: ActivityResultLauncher<Array<String>>? = null
    private val iconos = HashMap<String, BitmapDescriptor>()
    private val manos = Handler(Looper.getMainLooper())
    private val quitarDeshacer = Runnable { deshacer.visibility = View.GONE }

    private val oyente = object : LocationListener {
        override fun onLocationChanged(l: Location) {
            val u = ubicacion
            if (u == null || l.time >= u.time) ubicacion = l
            if (centrarAlLlegar) {
                centrarAlLlegar = false
                nota.visibility = View.GONE
                centrarEn(l.latitude, l.longitude)
            }
        }
        // Explícitos: antes de Android 11 no traen cuerpo y faltar uno truena (AbstractMethodError).
        @Deprecated("Android lo llama hasta la API 28")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
        override fun onProviderEnabled(provider: String) {}
        override fun onProviderDisabled(provider: String) {}
    }

    // ═════════════════════════════════════════════════════════════════
    // MONTAJE (desde HoyPantallaGala.montar, en el onCreate de HoySheet)
    // ═════════════════════════════════════════════════════════════════

    fun montar() {
        if (!Gala.MAPA_RUTA) return
        try {
            // Antes de que la Activity arranque: después ya no se puede registrar.
            lanzador = act.registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
                if (r.values.any { it }) {
                    nota.visibility = View.GONE
                    activarUbicacion()
                } else {
                    centrarAlLlegar = false
                    ponerNota(MapaRuta.sinPermiso())
                }
            }
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.permiso", err)
        }
        arriba.background = GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(Gala.conAlfa(color(R.color.gala_fondo), 0xF5), Gala.conAlfa(color(R.color.gala_fondo), 0xC8), 0)
        )
        val relleno = color(R.color.gala_burbuja)
        val borde = color(R.color.gala_borde_fuerte)
        volver.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            alVolver()
        }
        donde.background = GalaPiezas.vidrio(ctx, 24f, relleno, color(R.color.gala_oro_borde))
        donde.setTextColor(cOroBrillo)
        donde.elevation = Gala.dpF(ctx, 6f)
        ContextCompat.getDrawable(ctx, R.drawable.gala_ic_pin)?.mutate()?.let { d ->
            d.setTint(cOroBrillo)
            val t = Gala.dp(ctx, 18f)
            d.setBounds(0, 0, t, t)
            donde.setCompoundDrawablesRelative(d, null, null, null)
        }
        donde.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            alternarDonde()
        }
        yo.background = GalaPiezas.vidrio(ctx, 24f, relleno, borde)
        yo.elevation = Gala.dpF(ctx, 6f)
        yo.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            centrarEnMi()
        }
        sinUbicacion.background = GalaPiezas.vidrio(ctx, 22f, relleno, borde)
        sinUbicacion.setTextColor(cTinta)
        sinUbicacion.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            alElegirLista()
        }
        aviso.background = GalaPiezas.vidrio(ctx, 18f, relleno, borde, conToque = false)
        tarjeta.background = GalaPiezas.vidrio(ctx, 24f, relleno, borde, conToque = false)
        tarjeta.elevation = Gala.dpF(ctx, 12f)
        deshacer.background = GalaPiezas.vidrio(ctx, 22f, relleno, borde, conToque = false)
        deshacer.elevation = Gala.dpF(ctx, 8f)
        deshacerBoton.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            deshacerUltimo()
        }
        donde.visibility = if (Gala.DONDE_PARARME) View.VISIBLE else View.GONE
    }

    // ═════════════════════════════════════════════════════════════════
    // LO QUE PIDE HoyPantallaGala
    // ═════════════════════════════════════════════════════════════════

    /** Enseña el mapa con el día (al abrir la ruta en Mapa, o al repintar). */
    fun mostrar(d: HoyGala.Dia, crudosLista: List<Pair<String, Map<String, Any?>>>?, abrir: Boolean) {
        if (!Gala.MAPA_RUTA) return
        try {
            dia = d
            if (crudosLista !== crudosVistos) {
                crudos = crudosLista?.toMap() ?: emptyMap()
                crudosVistos = crudosLista
            }
            if (abrir) {
                encuadrado = false
                modo = Modo.PARADAS
                elegida = null
                area = null
                tarjeta.visibility = View.GONE
                deshacer.visibility = View.GONE
            }
            raiz.visibility = View.VISIBLE
            visible = true
            // El título de la lista, con su cursiva.
            val (t, cursiva) = HoyGala.tituloRuta(d.paradas.size)
            titulo.text = if (cursiva.isEmpty()) t else SpannableString("$t $cursiva").apply {
                setSpan(FuenteSpanGala(Gala.serifItalica(ctx), Gala.tono(ctx, 0xFFC7D7F2)), t.length + 1, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            }
            pintarBotones()
            prepararMapa()
            if (abrir) pedirPermisoUnaVez()
            empezarUbicacion()
            if (modo == Modo.PUNTOS) calcularArea(moverCamara = false) else {
                val e = elegida
                val p = if (e == null) null else d.paradas.firstOrNull { it.clienteId == e }
                if (p == null) {
                    elegida = null
                    tarjeta.visibility = View.GONE
                } else tarjetaParada(p, animar = false)
                pintarMapa()
            }
            pintarSinUbicacion()
            encuadrar()
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.mostrar", err)
            ponerAviso(MapaRuta.falloMapa("pintar", err.message ?: err.javaClass.simpleName))
        }
    }

    fun ocultar() {
        visible = false
        raiz.visibility = View.GONE
        pararUbicacion()
        manos.removeCallbacks(quitarDeshacer)
    }

    /** Atrás dentro del mapa: primero «Dónde pararme», luego la tarjeta. true = lo atendió. */
    fun atras(): Boolean {
        if (!visible) return false
        if (modo == Modo.PUNTOS) {
            salirDePuntos()
            return true
        }
        if (elegida != null) {
            cerrarTarjeta()
            return true
        }
        return false
    }

    // El ciclo de vida del MapView (lo manda HoySheet por HoyPantallaGala).
    fun alIniciar() {
        iniciada = true
        try { mapView?.onStart() } catch (err: Throwable) { Traza.anota("HoyRutaMapa.onStart", err) }
    }

    fun alReanudar() {
        reanudada = true
        try { mapView?.onResume() } catch (err: Throwable) { Traza.anota("HoyRutaMapa.onResume", err) }
        if (visible) empezarUbicacion()
    }

    fun alPausar() {
        reanudada = false
        try { mapView?.onPause() } catch (err: Throwable) { Traza.anota("HoyRutaMapa.onPause", err) }
        pararUbicacion()
    }

    fun alDetener() {
        iniciada = false
        try { mapView?.onStop() } catch (err: Throwable) { Traza.anota("HoyRutaMapa.onStop", err) }
    }

    fun pocaMemoria() {
        try { mapView?.onLowMemory() } catch (err: Throwable) { Traza.anota("HoyRutaMapa.onLowMemory", err) }
    }

    fun destruir() {
        manos.removeCallbacksAndMessages(null)
        pararUbicacion()
        try { mapView?.onDestroy() } catch (err: Throwable) { Traza.anota("HoyRutaMapa.onDestroy", err) }
        mapView = null
        mapa = null
    }

    // ═════════════════════════════════════════════════════════════════
    // EL MAPA
    // ═════════════════════════════════════════════════════════════════

    private fun ponerAviso(texto: String) {
        aviso.text = texto
        aviso.visibility = View.VISIBLE
    }

    private fun ponerNota(texto: String) {
        nota.text = texto
        nota.setTextColor(cAmbar)
        nota.visibility = View.VISIBLE
    }

    /** La llave que puso el CI en el manifest; "" si no llegó. */
    private fun llave(): String = try {
        val info = ctx.packageManager.getApplicationInfo(ctx.packageName, PackageManager.GET_META_DATA)
        info.metaData?.getString("com.google.android.geo.API_KEY")?.trim() ?: ""
    } catch (err: Throwable) {
        Traza.anota("HoyRutaMapa.llave", err)
        ""
    }

    private fun prepararMapa() {
        if (mapView != null) return
        if (sinMapa) {
            // Las fotos: el tono del mapa claro, sin mapa.
            lienzo.setBackgroundColor(Color.rgb(0xE9, 0xE8, 0xE4))
            return
        }
        if (llave().isEmpty()) {
            ponerAviso(MapaRuta.faltaLlave())
            return
        }
        val servicios = try {
            GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(ctx)
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.servicios", err)
            ConnectionResult.SERVICE_INVALID
        }
        if (servicios != ConnectionResult.SUCCESS) {
            ponerAviso(MapaRuta.sinServicios(servicios))
            return
        }
        var paso = "crear"
        try {
            val opciones = GoogleMapOptions()
                .mapType(GoogleMap.MAP_TYPE_NORMAL)
                .compassEnabled(false)
                .mapToolbarEnabled(false)
                .zoomControlsEnabled(false)
                .rotateGesturesEnabled(false)
                .tiltGesturesEnabled(false)
            val mv = MapView(ctx, opciones)
            lienzo.addView(mv, 0, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            paso = "onCreate"
            mv.onCreate(null)
            if (iniciada) mv.onStart()
            if (reanudada) mv.onResume()
            mapView = mv
            paso = "getMapAsync"
            mv.getMapAsync { m ->
                // La pantalla pudo cerrarse mientras el mapa cargaba.
                if (mapView !== mv) return@getMapAsync
                try {
                    mapa = m
                    configurar(m)
                    aviso.visibility = View.GONE
                    if (modo == Modo.PUNTOS) calcularArea(moverCamara = true) else pintarMapa()
                    encuadrar()
                } catch (err: Throwable) {
                    Traza.anota("HoyRutaMapa.listo", err)
                    ponerAviso(MapaRuta.falloMapa("listo", err.message ?: err.javaClass.simpleName))
                }
            }
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.$paso", err)
            ponerAviso(MapaRuta.falloMapa(paso, err.message ?: err.javaClass.simpleName))
        }
    }

    private fun configurar(m: GoogleMap) {
        m.uiSettings.isMapToolbarEnabled = false
        m.uiSettings.isMyLocationButtonEnabled = false
        m.uiSettings.isCompassEnabled = false
        m.uiSettings.isZoomControlsEnabled = false
        m.uiSettings.isIndoorLevelPickerEnabled = false
        m.setOnMarkerClickListener { mk ->
            val id = mk.tag as? String
            if (id != null && id != TAG_AREA && modo == Modo.PARADAS) elegir(id)
            true
        }
        m.setOnMapClickListener { if (modo == Modo.PARADAS) cerrarTarjeta() }
        ajustarRelleno()
        if (permiso()) activarUbicacion()
    }

    /** Que el encuadre y el logo de Google no queden debajo del velo de arriba ni de la tarjeta. */
    private fun ajustarRelleno() {
        raiz.post {
            val m = mapa ?: return@post
            val abajoAlto = if (abajo.height > 0) raiz.height - abajo.top else Gala.dp(ctx, 180f)
            try { m.setPadding(0, arriba.height, 0, abajoAlto.coerceAtLeast(0)) } catch (err: Throwable) {
                Traza.anota("HoyRutaMapa.relleno", err)
            }
        }
    }

    private fun gestionados(): Set<String> = GalaEstado.gestionadosRuta(ctx)

    /** Los marcadores (y, en «Dónde pararme», el área), desde cero. */
    private fun pintarMapa() {
        val m = mapa ?: return
        val d = dia ?: return
        m.clear()
        val gest = if (modo == Modo.PUNTOS) gestionados() else emptySet()
        val enArea = area?.ids?.toSet() ?: emptySet()
        for (p in d.paradas) {
            val punto = puntoEnMapa(p) ?: continue
            val estilo = when {
                p.clienteId == elegida || p.clienteId in enArea -> Estilo.ELEGIDO
                p.clienteId in gest || marcada(p) -> Estilo.TENUE
                p.sinDeuda.isNotEmpty() -> Estilo.SIN_DEUDA
                else -> Estilo.NORMAL
            }
            val mk = m.addMarker(
                MarkerOptions()
                    .position(LatLng(punto.lat, punto.lng))
                    .icon(icono(p.orden, estilo))
                    .anchor(0.5f, 0.5f)
                    .zIndex(when (estilo) { Estilo.ELEGIDO -> 3f; Estilo.TENUE -> 1f; else -> 2f })
                    .title(p.orden + " · " + p.nombre)
            )
            mk?.tag = p.clienteId
        }
        val a = area
        if (modo == Modo.PUNTOS && a != null) {
            if (a.contorno.size >= 3) {
                m.addPolygon(
                    PolygonOptions()
                        .addAll(a.contorno.map { LatLng(it.first, it.second) })
                        .fillColor(0x40D9C08A)
                        .strokeColor(0xE6B08A3E.toInt())
                        .strokeWidth(Gala.dpF(ctx, 2f))
                        .zIndex(0.5f)
                )
            }
            val mk = m.addMarker(
                MarkerOptions()
                    .position(LatLng(a.lat, a.lng))
                    .icon(icono(a.ids.size.toString(), Estilo.ELEGIDO, centro = true))
                    .anchor(0.5f, 0.5f)
                    .zIndex(4f)
                    .title(MapaRuta.tituloArea(a.ids.size))
            )
            mk?.tag = TAG_AREA
        }
        pintarSinUbicacion()
    }

    /** Dónde va la parada: en su casa; en «Dónde pararme», en el punto del banco (si no hay, en su casa). */
    private fun puntoEnMapa(p: HoyGala.Parada): MapaRuta.Punto? {
        val c = crudos[p.clienteId]
        return if (modo == Modo.PUNTOS) MapaRuta.banco(c) ?: MapaRuta.casa(c) else MapaRuta.casa(c)
    }

    private fun pintarSinUbicacion() {
        val paradas = dia?.paradas ?: return
        val n = paradas.count { puntoEnMapa(it) == null }
        val t = MapaRuta.sinUbicacion(n)
        if (t == null) {
            sinUbicacion.visibility = View.GONE
        } else {
            sinUbicacion.text = t
            sinUbicacion.contentDescription = "$t. Toca para verlas en la lista."
            sinUbicacion.visibility = View.VISIBLE
        }
        // Sin mapa (sin llave o sin servicios) el aviso de por qué se queda.
        if (mapView == null && !sinMapa) return
        if (paradas.isNotEmpty() && n >= paradas.size) ponerAviso(MapaRuta.ninguna(paradas.size))
        else aviso.visibility = View.GONE
    }

    private fun pintarBotones() {
        donde.text = if (modo == Modo.PUNTOS) "Ver paradas" else "Dónde pararme"
        donde.contentDescription = if (modo == Modo.PUNTOS) "Volver a ver las paradas"
        else "Dónde pararme: el lugar desde donde alcanzas a más clientes a 150 metros o menos"
    }

    /** Al abrir: que quepan todas las paradas con punto. Una vez por apertura. */
    private fun encuadrar() {
        val m = mapa ?: return
        val mv = mapView ?: return
        val d = dia ?: return
        if (encuadrado) return
        if (mv.width == 0 || mv.height == 0) {
            mv.post { encuadrar() }
            return
        }
        val puntos = d.paradas.mapNotNull { MapaRuta.casa(crudos[it.clienteId]) }
        encuadrado = true
        try {
            when (puntos.size) {
                0 -> m.moveCamera(CameraUpdateFactory.newLatLngZoom(VICTORIA, 13f))
                1 -> m.moveCamera(CameraUpdateFactory.newLatLngZoom(LatLng(puntos[0].lat, puntos[0].lng), 16.5f))
                else -> {
                    val b = LatLngBounds.Builder()
                    for (p in puntos) b.include(LatLng(p.lat, p.lng))
                    m.moveCamera(CameraUpdateFactory.newLatLngBounds(b.build(), mv.width, mv.height, Gala.dp(ctx, 48f)))
                }
            }
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.encuadrar", err)
        }
    }

    private fun centrarEn(lat: Double, lng: Double, zoom: Float = 17f) {
        try { mapa?.animateCamera(CameraUpdateFactory.newLatLngZoom(LatLng(lat, lng), zoom)) } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.centrar", err)
        }
    }

    // ── Los marcadores: un círculo con su número ─────────────────────

    private fun icono(texto: String, estilo: Estilo, centro: Boolean = false): BitmapDescriptor {
        val clave = texto + "|" + estilo.name + "|" + centro
        iconos[clave]?.let { return it }
        val lado = Gala.dpF(ctx, if (centro) 50f else if (estilo == Estilo.ELEGIDO) 42f else 34f)
        val halo = if (estilo == Estilo.ELEGIDO) Gala.dpF(ctx, 6f) else Gala.dpF(ctx, 3f)
        val total = (lado + halo * 2).toInt()
        val bmp = Bitmap.createBitmap(total, total, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val cx = total / 2f
        val r = lado / 2f
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        // Sombra y halo.
        p.color = if (estilo == Estilo.ELEGIDO) 0x59F1E2B8 else 0x33000000
        c.drawCircle(cx, cx + (if (estilo == Estilo.ELEGIDO) 0f else Gala.dpF(ctx, 1f)), r + halo * 0.8f, p)
        // Relleno.
        if (estilo == Estilo.ELEGIDO) {
            p.shader = LinearGradient(0f, cx - r, 0f, cx + r, 0xFFEBD7A8.toInt(), 0xFFC7A96C.toInt(), Shader.TileMode.CLAMP)
            c.drawCircle(cx, cx, r, p)
            p.shader = null
        } else {
            p.color = if (estilo == Estilo.TENUE) 0xB31C1A16.toInt() else 0xF21C1A16.toInt()
            c.drawCircle(cx, cx, r, p)
        }
        // Aro.
        p.style = Paint.Style.STROKE
        p.strokeWidth = Gala.dpF(ctx, 2f)
        p.color = when (estilo) {
            Estilo.NORMAL -> 0xFFD9C08A.toInt()
            Estilo.TENUE -> 0xFFA7A196.toInt()
            Estilo.SIN_DEUDA -> 0xFF1ED3C6.toInt()
            Estilo.ELEGIDO -> 0xFFF1E2B8.toInt()
        }
        c.drawCircle(cx, cx, r - p.strokeWidth / 2, p)
        // El número.
        p.style = Paint.Style.FILL
        p.typeface = if (centro) Gala.serif(ctx) else Gala.mono(ctx)
        p.textAlign = Paint.Align.CENTER
        p.textSize = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP,
            if (centro) 24f else if (texto.length >= 3) 11f else 13.5f, ctx.resources.displayMetrics)
        p.color = when (estilo) {
            Estilo.ELEGIDO -> 0xFF1A1407.toInt()
            Estilo.TENUE -> 0xFFCFC9BD.toInt()
            else -> 0xFFF3EFE6.toInt()
        }
        val fm = p.fontMetrics
        c.drawText(texto, cx, cx - (fm.ascent + fm.descent) / 2, p)
        val d = BitmapDescriptorFactory.fromBitmap(bmp)
        iconos[clave] = d
        return d
    }

    // ═════════════════════════════════════════════════════════════════
    // LA TARJETA DE LA PARADA
    // ═════════════════════════════════════════════════════════════════

    private fun elegir(id: String) {
        val p = dia?.paradas?.firstOrNull { it.clienteId == id } ?: return
        elegida = id
        tarjetaParada(p, animar = true)
        pintarMapa()
    }

    private fun cerrarTarjeta() {
        if (elegida == null && tarjeta.visibility != View.VISIBLE) return
        elegida = null
        tarjeta.visibility = View.GONE
        pintarMapa()
        ajustarRelleno()
    }

    private fun tarjetaParada(p: HoyGala.Parada, animar: Boolean) {
        tarjeta.removeAllViews()
        tarjeta.addView(fila(p), LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        val botones = filaDeBotones()
        val casa = MapaRuta.casa(crudos[p.clienteId])
        if (casa != null) botones.addView(boton("Cómo llegar", oro = true, icono = R.drawable.gala_ic_llegar) {
            comoLlegar(casa)
        }, LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f).apply { marginEnd = Gala.dp(ctx, 10f) })
        botones.addView(boton("Ficha", oro = false) { act.fichaGala(p.clienteId) },
            LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f))
        tarjeta.addView(botones)
        tarjeta.visibility = View.VISIBLE
        if (animar) GalaMov.subir(tarjeta, 0L, 14f, 380L)
        ajustarRelleno()
    }

    private fun filaDeBotones(): LinearLayout = LinearLayout(ctx).apply {
        orientation = LinearLayout.HORIZONTAL
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
            topMargin = Gala.dp(ctx, 12f)
        }
    }

    private fun boton(texto: String, oro: Boolean, icono: Int? = null, alTocar: () -> Unit): TextView = TextView(ctx).apply {
        text = texto
        gravity = Gravity.CENTER
        maxLines = 1
        ellipsize = TextUtils.TruncateAt.END
        typeface = Gala.sansSemi(ctx)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
        setTextColor(if (oro) cSobreOro else cTinta)
        background = if (oro) GalaPiezas.oro(ctx, 24f)
        else GalaPiezas.vidrio(ctx, 24f, Gala.tono(ctx, 0x0FFFFFFF), color(R.color.gala_borde_fuerte))
        if (icono != null) ContextCompat.getDrawable(ctx, icono)?.mutate()?.let { d ->
            d.setTint(if (oro) cSobreOro else cTinta)
            val t = Gala.dp(ctx, 18f)
            d.setBounds(0, 0, t, t)
            setCompoundDrawablesRelative(d, null, null, null)
            compoundDrawablePadding = Gala.dp(ctx, 8f)
        }
        setPadding(Gala.dp(ctx, 14f), 0, Gala.dp(ctx, 14f), 0)
        stateListAnimator = android.animation.AnimatorInflater.loadStateListAnimator(ctx, R.animator.gala_toque)
        isClickable = true
        isFocusable = true
        setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            alTocar()
        }
    }

    private fun comoLlegar(p: MapaRuta.Punto) {
        try {
            act.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(MapaRuta.comoLlegar(p))))
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.comoLlegar", err)
            Traza.avisa("mapa.llegar", "No se pudo abrir Google Maps (" + (err.message ?: err.javaClass.simpleName) + ").")
        }
    }

    // ═════════════════════════════════════════════════════════════════
    // «DÓNDE PARARME»
    // ═════════════════════════════════════════════════════════════════

    private fun alternarDonde() {
        if (modo == Modo.PUNTOS) {
            salirDePuntos()
            return
        }
        modo = Modo.PUNTOS
        elegida = null
        pintarBotones()
        calcularArea(moverCamara = true)
    }

    private fun salirDePuntos() {
        modo = Modo.PARADAS
        area = null
        elegida = null
        tarjeta.visibility = View.GONE
        deshacer.visibility = View.GONE
        manos.removeCallbacks(quitarDeshacer)
        pintarBotones()
        pintarMapa()
        ajustarRelleno()
    }

    /** La siguiente área con los que faltan (los de hoy sin «Ya los gestioné»). */
    private fun calcularArea(moverCamara: Boolean) {
        val d = dia ?: return
        val gest = gestionados()
        val pendientes = ArrayList<PuntosDeGestion.Cliente>()
        var sin = 0
        val vistos = HashSet<String>()
        for (p in d.paradas) {
            if (p.clienteId in gest || !vistos.add(p.clienteId)) continue
            val b = MapaRuta.banco(crudos[p.clienteId])
            if (b == null) {
                sin++
                continue
            }
            pendientes.add(PuntosDeGestion.Cliente(p.clienteId, b.lat, b.lng))
        }
        sinBanco = sin
        val u = yoActual()
        val antes = area?.ids
        area = PuntosDeGestion.mejor(pendientes, u?.first, u?.second)
        pintarMapa()
        pintarSinUbicacion()
        tarjetaArea(animar = antes != area?.ids || tarjeta.visibility != View.VISIBLE)
        if (moverCamara) encuadrarArea()
    }

    private fun tarjetaArea(animar: Boolean) {
        val d = dia ?: return
        val a = area
        tarjeta.removeAllViews()
        val cabeza = TextView(ctx).apply {
            typeface = Gala.serif(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 26f)
            setTextColor(cTinta)
            includeFontPadding = false
            text = if (a == null) "Listo" else MapaRuta.tituloArea(a.ids.size)
        }
        tarjeta.addView(cabeza)
        tarjeta.addView(textoTarjeta(if (a == null) MapaRuta.terminado() else MapaRuta.textoArea(a.ids.size), cTenue, 4f))
        if (a != null) {
            val porId = d.paradas.associateBy { it.clienteId }
            val tope = 6
            for (id in a.ids.take(tope)) {
                val p = porId[id] ?: continue
                tarjeta.addView(renglonArea(p, a.metros[id] ?: 0.0))
            }
            if (a.ids.size > tope) tarjeta.addView(textoTarjeta("y " + (a.ids.size - tope) + " más", cTenue, 6f))
        }
        MapaRuta.sinPuntoBanco(sinBanco)?.let { tarjeta.addView(textoTarjeta(it, cAmbar, 8f)) }
        val botones = filaDeBotones()
        if (a != null) {
            botones.addView(boton("Cómo llegar", oro = false, icono = R.drawable.gala_ic_llegar) {
                comoLlegar(MapaRuta.Punto(a.lat, a.lng))
            }, LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f).apply { marginEnd = Gala.dp(ctx, 10f) })
            botones.addView(boton("Ya los gestioné", oro = true) { yaLosGestione() },
                LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1.2f))
        } else {
            botones.addView(boton("Ver paradas", oro = false) { salirDePuntos() },
                LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f))
        }
        tarjeta.addView(botones)
        tarjeta.contentDescription = cabeza.text.toString()
        tarjeta.visibility = View.VISIBLE
        if (animar) GalaMov.subir(tarjeta, 0L, 14f, 380L)
        ajustarRelleno()
    }

    private fun textoTarjeta(texto: String, color: Int, arribaDp: Float): TextView = TextView(ctx).apply {
        text = texto
        typeface = Gala.sans(ctx)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
        setTextColor(color)
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
            topMargin = Gala.dp(ctx, arribaDp)
        }
    }

    /** «3 · María Guadalupe Olvera … a 80 m»: el número de parada, el nombre y la distancia al centro. */
    private fun renglonArea(p: HoyGala.Parada, metros: Double): View {
        val renglon = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            minimumHeight = Gala.dp(ctx, 30f)
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = Gala.dp(ctx, 4f)
            }
            contentDescription = "Parada " + p.orden + ": " + p.nombre + ", " + MapaRuta.aMetros(metros) + " del centro"
        }
        renglon.addView(TextView(ctx).apply {
            text = p.orden
            typeface = Gala.mono(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            setTextColor(cOroBrillo)
            minWidth = Gala.dp(ctx, 28f)
        })
        renglon.addView(TextView(ctx).apply {
            text = p.nombre
            typeface = Gala.sansMedia(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f)
            setTextColor(cTinta)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        renglon.addView(TextView(ctx).apply {
            text = MapaRuta.aMetros(metros)
            typeface = Gala.mono(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
            setTextColor(cTenue)
            setPadding(Gala.dp(ctx, 8f), 0, 0, 0)
        })
        return renglon
    }

    private fun encuadrarArea() {
        val m = mapa ?: return
        val mv = mapView ?: return
        val a = area ?: return
        if (mv.width == 0 || mv.height == 0) {
            mv.post { encuadrarArea() }
            return
        }
        try {
            val b = LatLngBounds.Builder()
            for ((la, ln) in a.contorno) b.include(LatLng(la, ln))
            b.include(LatLng(a.lat, a.lng))
            for (id in a.ids) MapaRuta.banco(crudos[id])?.let { b.include(LatLng(it.lat, it.lng)) }
            m.animateCamera(CameraUpdateFactory.newLatLngBounds(b.build(), mv.width, mv.height, Gala.dp(ctx, 56f)))
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.encuadrarArea", err)
        }
    }

    private fun yaLosGestione() {
        val a = area ?: return
        val todos = gestionados() + a.ids
        GalaEstado.ponerGestionadosRuta(ctx, todos)
        ultimosGestionados = a.ids
        deshacerTexto.text = MapaRuta.gestionados(a.ids.size)
        deshacerBoton.contentDescription = "Deshacer: " + MapaRuta.gestionados(a.ids.size)
        deshacer.visibility = View.VISIBLE
        manos.removeCallbacks(quitarDeshacer)
        if (deshacerMs > 0) manos.postDelayed(quitarDeshacer, deshacerMs)
        calcularArea(moverCamara = true)
    }

    private fun deshacerUltimo() {
        if (ultimosGestionados.isEmpty()) return
        GalaEstado.ponerGestionadosRuta(ctx, gestionados() - ultimosGestionados.toSet())
        ultimosGestionados = emptyList()
        manos.removeCallbacks(quitarDeshacer)
        deshacer.visibility = View.GONE
        if (modo == Modo.PUNTOS) calcularArea(moverCamara = true) else pintarMapa()
    }

    // ═════════════════════════════════════════════════════════════════
    // LA UBICACIÓN
    // ═════════════════════════════════════════════════════════════════

    private fun permiso(): Boolean =
        ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    private fun pedirPermiso() {
        try {
            lanzador?.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                ?: ponerNota(MapaRuta.sinPermiso())
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.pedirPermiso", err)
            ponerNota(MapaRuta.sinPermiso())
        }
    }

    private fun pedirPermisoUnaVez() {
        if (sinMapa || permiso() || pidioPermiso) return
        pidioPermiso = true
        pedirPermiso()
    }

    private fun activarUbicacion() {
        if (!permiso()) return
        try { mapa?.isMyLocationEnabled = true } catch (err: SecurityException) {
            Traza.anota("HoyRutaMapa.puntoAzul", err)
        }
        empezarUbicacion()
    }

    private fun empezarUbicacion() {
        if (sinMapa || oyendo || !visible || !permiso()) return
        val lm = ctx.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return
        // Cada proveedor aparte: con la ubicación aproximada (Android 12+) el GPS truena y la red sí sirve.
        for (prov in listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)) {
            try {
                if (!lm.isProviderEnabled(prov)) continue
                lm.getLastKnownLocation(prov)?.let { l -> val u = ubicacion; if (u == null || l.time > u.time) ubicacion = l }
                lm.requestLocationUpdates(prov, 5000L, 5f, oyente, Looper.getMainLooper())
                oyendo = true
            } catch (err: SecurityException) {
                Traza.anota("HoyRutaMapa.ubicacion." + prov, err)
            } catch (err: Throwable) {
                Traza.anota("HoyRutaMapa.ubicacion." + prov, err)
            }
        }
    }

    private fun pararUbicacion() {
        if (!oyendo) return
        oyendo = false
        try {
            (ctx.getSystemService(Context.LOCATION_SERVICE) as? LocationManager)?.removeUpdates(oyente)
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.pararUbicacion", err)
        }
    }

    private fun yoActual(): Pair<Double, Double>? =
        yoFijo ?: ubicacion?.let { Pair(it.latitude, it.longitude) }

    private fun centrarEnMi() {
        if (!permiso()) {
            pedirPermiso()
            return
        }
        activarUbicacion()
        val u = yoActual()
        if (u != null) centrarEn(u.first, u.second)
        else {
            centrarAlLlegar = true
            nota.text = "Buscando dónde estás…"
            nota.setTextColor(cTenue)
            nota.visibility = View.VISIBLE
        }
    }
}
