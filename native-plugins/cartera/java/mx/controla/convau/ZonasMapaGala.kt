package mx.controla.convau

import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Point
import android.os.Handler
import android.os.Looper
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.GoogleMap
import com.google.android.gms.maps.GoogleMapOptions
import com.google.android.gms.maps.MapView
import com.google.android.gms.maps.model.BitmapDescriptorFactory
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.LatLngBounds
import com.google.android.gms.maps.model.Marker
import com.google.android.gms.maps.model.MarkerOptions
import com.google.android.gms.maps.model.TileOverlay
import com.google.android.gms.maps.model.TileOverlayOptions
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.roundToInt

/**
 * ═══════════════════════════════════════════════════════════════════
 * ZonasMapaGala — las zonas en el mapa de Google, en Clientes (v474)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Gala.ZONAS_EN_MAPA. PLAN-GALA.md §36. CarteraGala le pasa la cartera
 * cruda, el nombre y el total de cada zona (los de la lista) y su color;
 * lo de las zonas lo resuelve ZonasPrecisas (nucleo, JUnit) y aquí se
 * dibuja:
 *   · el mapa de Google, vista normal, sin map ID, sin brújula ni botones;
 *   · las zonas como capa de teselas (ZonasTeselas → ZonasDibujo);
 *   · la etiqueta de cada zona (punto de su color, nombre, cuántos), las que
 *     caben sin encimarse (ZonasPrecisas.acomodar: centrada, una etiqueta
 *     arriba o abajo, corrida hacia adentro en la orilla): al acercar salen
 *     más. Se corre moviendo el punto de la marca, no su ancla: lo que se
 *     toca sigue siendo solo la pastilla;
 *   · tocar una zona o su etiqueta → alTocarZona(clave).
 *
 * DOS TIEMPOS. El resumen (zonas, etiquetas, toque, encuadre y lo que va en
 * las fichas) sale al momento, en el hilo principal. Las celdas, que con
 * 700 clientes ya pesan, se calculan en su hilo; al llegar se pone la capa.
 * Una carga nueva con los mismos clientes, zonas, puntos y colores (un pago
 * registrado) no recalcula nada.
 *
 * El encuadre, una vez: el recuadro de la ciudad (sin las zonas lejanas).
 * Después el mapa se queda donde lo dejó el gestor.
 *
 * SIN MAPA (sinMapa, solo Paparazzi): layoutlib no dibuja Google Maps; se
 * pinta el tono del mapa claro, las zonas (ZonasDibujo, el mismo dibujo de
 * las teselas) y las etiquetas, encuadradas igual. Las celdas, en el mismo
 * hilo.
 *
 * El MapView sigue el ciclo de vida de CarteraSheet (alIniciar…destruir).
 * Si algo falla, mostrar() devuelve null (o avisa con alFallar) y
 * CarteraGala pone el mosaico de siempre: nunca un hueco.
 */
class ZonasMapaGala(
    private val ctx: Context,
    private val marco: FrameLayout,
    private val alTocarZona: (String) -> Unit,
    private val alFallar: () -> Unit,
) {

    companion object {
        /** Solo las fotos de Paparazzi lo fijan: sin MapView (layoutlib no dibuja Google Maps). */
        @Volatile @JvmStatic var sinMapa = false

        /** El tono del mapa claro de Google, para la foto. */
        private val TONO_MAPA = Color.rgb(0xE9, 0xE8, 0xE4)

        @Volatile private var hayConQue: Boolean? = null

        /**
         * ¿Hay con qué? La llave que puso el CI en el manifest y los servicios
         * de Google. Sin eso, el mosaico (PLAN-GALA §36). Se pregunta una vez.
         */
        fun disponible(ctx: Context): Boolean {
            if (sinMapa) return true
            hayConQue?.let { return it }
            val llave = try {
                val info = ctx.packageManager.getApplicationInfo(ctx.packageName, PackageManager.GET_META_DATA)
                info.metaData?.getString("com.google.android.geo.API_KEY")?.trim() ?: ""
            } catch (err: Throwable) {
                Traza.anota("ZonasMapaGala.llave", err)
                ""
            }
            val servicios = llave.isNotEmpty() && try {
                GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(ctx) == ConnectionResult.SUCCESS
            } catch (err: Throwable) {
                Traza.anota("ZonasMapaGala.servicios", err)
                false
            }
            if (!servicios) Traza.anota("ZonasMapaGala", "sin mapa de Google (llave " + (if (llave.isEmpty()) "no" else "sí") + "): va el mosaico")
            hayConQue = servicios
            return servicios
        }
    }

    /** La etiqueta de una zona, con el nombre y el total de la lista (lo resuelve CarteraGala). */
    private class Etiqueta(val clave: String, val nombre: String, val total: Int, val lat: Double, val lng: Double, val bmp: Bitmap) {
        var marca: Marker? = null
    }

    private val manos = Handler(Looper.getMainLooper())
    private val densidad = ctx.resources.displayMetrics.density

    /** La tesela en pixeles de pantalla (256 dp), con tope para no pintar de más en pantallas muy densas. */
    private val tam = (256 * densidad).roundToInt().coerceIn(256, 768)

    /** La raya de zona: 1.6 dp. */
    private val trazo = 1.6f * tam / 256f

    /** Cuánto se pueden pisar dos etiquetas por lado sin tapar el texto: la sombra y la orilla de la pastilla. */
    private val hx = 6.0 * densidad
    private val hy = 5.0 * densidad

    private var hilo: ExecutorService? = null
    private var destruida = false
    /** Algo falló (crear el mapa, calcular las celdas): de aquí en adelante, el mosaico. */
    var fallo = false
        private set

    // ── LO QUE SE PINTA ──────────────────────────────────────────────
    private var crudosVistos: Any? = null
    private var clientes: List<ZonasPrecisas.Cliente> = emptyList()
    private var resumen: ZonasPrecisas.Resumen? = null
    private var colores: Map<String, Int> = emptyMap()
    /** Las celdas listas para pintar, y de qué clientes y colores salieron. */
    private var dibujo: ZonasDibujo.Preparado? = null
    private var dibujoDe: Pair<List<ZonasPrecisas.Cliente>, Map<String, Int>>? = null
    private var calculando: Pair<List<ZonasPrecisas.Cliente>, Map<String, Int>>? = null
    private var etiquetas: List<Etiqueta> = emptyList()
    private var huellaEtiquetas = ""

    // ── EL MAPA ──────────────────────────────────────────────────────
    private var mapView: MapView? = null
    private var mapa: GoogleMap? = null
    private var foto: Foto? = null
    private var capa: TileOverlay? = null
    private var capaDe: ZonasDibujo.Preparado? = null
    private var encuadrado = false
    private var esperandoMedida = false
    private var iniciada = false
    private var reanudada = false

    /**
     * Pinta (o repinta) las zonas de esta cartera. Devuelve el resumen (lo
     * que CarteraGala pone en las fichas), o null si va el mosaico: ningún
     * cliente con punto, o el mapa no se pudo crear.
     */
    fun mostrar(
        crudos: List<Pair<String, Map<String, Any?>>>,
        nombres: Map<String, String>,
        totales: Map<String, Int>,
        color: (String) -> Int,
    ): ZonasPrecisas.Resumen? {
        if (fallo || destruida) return null
        try {
            if (crudos !== crudosVistos) {
                crudosVistos = crudos
                val nuevos = ZonasPrecisas.clientesDe(crudos)
                if (nuevos != clientes || resumen == null) {
                    clientes = nuevos
                    resumen = ZonasPrecisas.resumen(nuevos)
                }
            }
            val r = resumen ?: return null
            if (r.zonas.isEmpty()) return null
            colores = r.zonas.associate { it.clave to color(it.clave) }
            ponerEtiquetas(r, nombres, totales)
            if (!preparar()) return null
            calcularCeldas()
            pintar()
            return r
        } catch (err: Throwable) {
            Traza.anota("ZonasMapaGala.mostrar", err)
            fallo = true
            destruir()
            return null
        }
    }

    /** Las etiquetas: solo se rehacen si cambió un nombre, un total, un color o un lugar. */
    private fun ponerEtiquetas(r: ZonasPrecisas.Resumen, nombres: Map<String, String>, totales: Map<String, Int>) {
        val huella = r.zonas.joinToString("|") { z ->
            z.clave + ":" + (nombres[z.clave] ?: z.clave) + ":" + (totales[z.clave] ?: z.clientes) + ":" + colores[z.clave] + ":" + z.lat + "," + z.lng
        }
        if (huella == huellaEtiquetas) return
        huellaEtiquetas = huella
        for (e in etiquetas) try { e.marca?.remove() } catch (err: Throwable) { Traza.anota("ZonasMapaGala.quitarEtiqueta", err) }
        etiquetas = r.zonas.map { z ->
            val nombre = nombres[z.clave] ?: z.clave
            val total = totales[z.clave] ?: z.clientes
            Etiqueta(z.clave, nombre, total, z.lat, z.lng, ZonasDibujo.etiqueta(ctx, nombre, total, colores[z.clave] ?: Color.GRAY))
        }
    }

    /** Las celdas de estos clientes con estos colores: en su hilo (en la foto, aquí mismo). */
    private fun calcularCeldas() {
        val llave = Pair(clientes, colores)
        if (llave == dibujoDe || llave == calculando) return
        val cs = clientes
        val col = colores
        if (sinMapa) {
            dibujo = ZonasDibujo.Preparado(ZonasPrecisas.armar(cs), col)
            dibujoDe = llave
            return
        }
        calculando = llave
        val h = hilo ?: Executors.newSingleThreadExecutor { r -> Thread(r, "ZonasPrecisas").apply { isDaemon = true } }.also { hilo = it }
        h.execute {
            val t0 = System.nanoTime()
            val listo = try {
                ZonasDibujo.Preparado(ZonasPrecisas.armar(cs), col)
            } catch (err: Throwable) {
                Traza.anota("ZonasMapaGala.celdas", err)
                null
            }
            val ms = (System.nanoTime() - t0) / 1_000_000
            manos.post {
                if (destruida || calculando != llave) return@post
                calculando = null
                if (listo == null) {
                    fallar()
                    return@post
                }
                Traza.anota("ZonasMapaGala", "${cs.size} clientes · ${listo.mapa.celdas.size} celdas en $ms ms")
                dibujo = listo
                dibujoDe = llave
                pintar()
            }
        }
    }

    /** Lo que falló ya quedó en la Traza: el mapa se quita y CarteraGala pone el mosaico. */
    private fun fallar() {
        if (fallo) return
        fallo = true
        destruir()
        alFallar()
    }

    /** Crea el mapa la primera vez. false = no se pudo (ya quedó en la Traza). */
    private fun preparar(): Boolean {
        if (mapView != null || foto != null) return true
        if (sinMapa) {
            val f = Foto(ctx)
            marco.addView(f, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            foto = f
            return true
        }
        var paso = "crear"
        var mv: MapView? = null
        try {
            val opciones = GoogleMapOptions()
                .mapType(GoogleMap.MAP_TYPE_NORMAL)
                .compassEnabled(false)
                .mapToolbarEnabled(false)
                .zoomControlsEnabled(false)
                .rotateGesturesEnabled(false)
                .tiltGesturesEnabled(false)
            mv = MapView(ctx, opciones)
            marco.addView(mv, 0, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            paso = "onCreate"
            mv.onCreate(null)
            if (iniciada) mv.onStart()
            if (reanudada) mv.onResume()
            mapView = mv
            paso = "getMapAsync"
            val esta = mv
            mv.getMapAsync { m ->
                // La pantalla pudo cerrarse (o el mapa quitarse) mientras cargaba.
                if (mapView !== esta || destruida) return@getMapAsync
                try {
                    mapa = m
                    configurar(m)
                    pintar()
                } catch (err: Throwable) {
                    Traza.anota("ZonasMapaGala.listo", err)
                    fallar()
                }
            }
            return true
        } catch (err: Throwable) {
            Traza.anota("ZonasMapaGala.$paso", err)
            mapView = null
            if (mv != null) {
                try { mv.onDestroy() } catch (e: Throwable) { Traza.anota("ZonasMapaGala.$paso.onDestroy", e) }
                marco.removeView(mv)
            }
            fallo = true
            return false
        }
    }

    private fun configurar(m: GoogleMap) {
        m.uiSettings.isMapToolbarEnabled = false
        m.uiSettings.isMyLocationButtonEnabled = false
        m.uiSettings.isCompassEnabled = false
        m.uiSettings.isZoomControlsEnabled = false
        m.uiSettings.isIndoorLevelPickerEnabled = false
        m.setContentDescription("Mapa de zonas: toca una para abrirla")
        m.setOnMarkerClickListener { mk ->
            (mk.tag as? String)?.let { tocar(it) }
            true
        }
        m.setOnMapClickListener { ll ->
            val r = resumen ?: return@setOnMapClickListener
            ZonasPrecisas.zonaEn(r, ll.latitude, ll.longitude)?.let { tocar(it) }
        }
        // Al terminar de mover o acercar: qué etiquetas caben ahora.
        m.setOnCameraIdleListener { acomodarEtiquetas() }
    }

    private fun tocar(clave: String) {
        marco.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
        alTocarZona(clave)
    }

    /** La capa (si cambiaron las celdas), las etiquetas que falten y el encuadre la primera vez. */
    private fun pintar() {
        foto?.let {
            it.invalidate()
            return
        }
        val m = mapa ?: return
        val d = dibujo
        if (d != null && d !== capaDe) {
            try { capa?.remove() } catch (err: Throwable) { Traza.anota("ZonasMapaGala.quitarCapa", err) }
            capa = m.addTileOverlay(TileOverlayOptions().tileProvider(ZonasTeselas(d, tam, trazo)).fadeIn(false).zIndex(0f))
            capaDe = d
        }
        var nuevas = false
        for (e in etiquetas) {
            if (e.marca != null) continue
            e.marca = m.addMarker(
                MarkerOptions()
                    .position(LatLng(e.lat, e.lng))
                    .icon(BitmapDescriptorFactory.fromBitmap(e.bmp))
                    .anchor(0.5f, 0.5f)
                    // La de más clientes, encima.
                    .zIndex(e.total.toFloat())
                    .contentDescription(e.nombre + ", " + ClientesGala.clientes(e.total) + ". Abrir la zona.")
            )?.also { it.tag = e.clave }
            nuevas = true
        }
        if (!encuadrado) encuadrar()
        if (nuevas) acomodarEtiquetas()
    }

    /** El recuadro de la ciudad, una vez, con el mapa ya medido (newLatLngBounds de 2 argumentos lo pide). */
    private fun encuadrar() {
        val m = mapa ?: return
        val mv = mapView ?: return
        val r = resumen ?: return
        val sur = r.sur ?: return
        val oeste = r.oeste ?: return
        val norte = r.norte ?: return
        val este = r.este ?: return
        if (mv.width == 0 || mv.height == 0) {
            // Todavía sin medir (o la vista «Lista» lo tiene escondido): en cuanto tenga tamaño.
            if (esperandoMedida) return
            esperandoMedida = true
            mv.addOnLayoutChangeListener(object : View.OnLayoutChangeListener {
                override fun onLayoutChange(v: View, l: Int, t: Int, rr: Int, b: Int, ol: Int, ot: Int, orr: Int, ob: Int) {
                    if (v.width == 0 || v.height == 0) return
                    v.removeOnLayoutChangeListener(this)
                    esperandoMedida = false
                    if (!destruida && !encuadrado) encuadrar()
                }
            })
            return
        }
        try {
            m.moveCamera(CameraUpdateFactory.newLatLngBounds(LatLngBounds(LatLng(sur, oeste), LatLng(norte, este)), margen(mv.width, mv.height)))
            encuadrado = true
        } catch (err: Throwable) {
            Traza.anota("ZonasMapaGala.encuadrar", err)
        }
    }

    /** El margen del encuadre: 24 dp, menos si el mapa es chico. */
    private fun margen(w: Int, h: Int): Int = minOf((24 * densidad).roundToInt(), minOf(w, h) / 8)

    /** Dónde va cada etiqueta (o si no sale), con sus puntos ya en pixeles del mapa de `ancho`. */
    private fun lugares(xs: List<Double>, ys: List<Double>, ancho: Int): List<ZonasPrecisas.Lugar?> =
        ZonasPrecisas.acomodar(xs, ys, etiquetas.map { it.bmp.width.toDouble() }, etiquetas.map { it.bmp.height.toDouble() },
            etiquetas.map { it.total }, ancho.toDouble(), hx, hy)

    /** Con el mapa como quedó: cada etiqueta en su lugar, y las que no caben, escondidas. */
    private fun acomodarEtiquetas() {
        val m = mapa ?: return
        val mv = mapView ?: return
        if (etiquetas.isEmpty()) return
        try {
            val pr = m.projection
            val puntos = etiquetas.map { e -> pr.toScreenLocation(LatLng(e.lat, e.lng)) }
            val l = lugares(puntos.map { it.x.toDouble() }, puntos.map { it.y.toDouble() }, mv.width)
            for ((i, e) in etiquetas.withIndex()) {
                val mk = e.marca ?: continue
                val lugar = l[i]
                if (lugar == null) {
                    mk.isVisible = false
                    continue
                }
                // Corrida: el punto de la marca se mueve (el ancla sigue al centro de la pastilla).
                mk.position = if (lugar.dx == 0.0 && lugar.dy == 0.0) LatLng(e.lat, e.lng)
                    else pr.fromScreenLocation(Point((puntos[i].x + lugar.dx).roundToInt(), (puntos[i].y + lugar.dy).roundToInt()))
                mk.isVisible = true
            }
        } catch (err: Throwable) {
            Traza.anota("ZonasMapaGala.etiquetas", err)
        }
    }

    // ── EL CICLO DE VIDA DEL MapView (lo manda CarteraSheet por CarteraGala) ──

    fun alIniciar() {
        iniciada = true
        try { mapView?.onStart() } catch (err: Throwable) { Traza.anota("ZonasMapaGala.onStart", err) }
    }

    fun alReanudar() {
        reanudada = true
        try { mapView?.onResume() } catch (err: Throwable) { Traza.anota("ZonasMapaGala.onResume", err) }
    }

    fun alPausar() {
        reanudada = false
        try { mapView?.onPause() } catch (err: Throwable) { Traza.anota("ZonasMapaGala.onPause", err) }
    }

    fun alDetener() {
        iniciada = false
        try { mapView?.onStop() } catch (err: Throwable) { Traza.anota("ZonasMapaGala.onStop", err) }
    }

    fun pocaMemoria() {
        try { mapView?.onLowMemory() } catch (err: Throwable) { Traza.anota("ZonasMapaGala.onLowMemory", err) }
    }

    fun destruir() {
        destruida = true
        manos.removeCallbacksAndMessages(null)
        try { hilo?.shutdownNow() } catch (err: Throwable) { Traza.anota("ZonasMapaGala.hilo", err) }
        hilo = null
        val mv = mapView
        mapView = null
        mapa = null
        capa = null
        capaDe = null
        if (mv != null) {
            try { mv.onDestroy() } catch (err: Throwable) { Traza.anota("ZonasMapaGala.onDestroy", err) }
            try { marco.removeView(mv) } catch (err: Throwable) { Traza.anota("ZonasMapaGala.quitar", err) }
        }
        foto?.let { marco.removeView(it) }
        foto = null
    }

    /**
     * Solo Paparazzi (sinMapa): el tono del mapa claro, las zonas y las
     * etiquetas, encuadradas como el mapa (el recuadro de la ciudad).
     */
    private inner class Foto(c: Context) : View(c) {
        override fun onDraw(canvas: Canvas) {
            canvas.drawColor(TONO_MAPA)
            val r = resumen ?: return
            val sur = r.sur ?: return
            val oeste = r.oeste ?: return
            val norte = r.norte ?: return
            val este = r.este ?: return
            val x0 = ZonasDibujo.mercX(oeste)
            val x1 = ZonasDibujo.mercX(este)
            val y0 = ZonasDibujo.mercY(norte)
            val y1 = ZonasDibujo.mercY(sur)
            val m = margen(width, height).toDouble()
            val escala = minOf((width - 2 * m) / (x1 - x0), (height - 2 * m) / (y1 - y0))
            if (escala.isNaN() || escala.isInfinite() || escala <= 0) return
            val ox = (x0 + x1) / 2 - width / 2.0 / escala
            val oy = (y0 + y1) / 2 - height / 2.0 / escala
            dibujo?.let { ZonasDibujo.dibujar(canvas, it, ox, oy, escala, width, height, 1.6f * densidad) }
            val xs = etiquetas.map { e -> (ZonasDibujo.mercX(e.lng) - ox) * escala }
            val ys = etiquetas.map { e -> (ZonasDibujo.mercY(e.lat) - oy) * escala }
            val l = lugares(xs, ys, width)
            // De menos a más clientes: la grande queda encima, como el zIndex del mapa.
            for (i in etiquetas.indices.sortedBy { etiquetas[it].total }) {
                val lugar = l[i] ?: continue
                val b = etiquetas[i].bmp
                canvas.drawBitmap(b, (xs[i] + lugar.dx - b.width / 2.0).toFloat(), (ys[i] + lugar.dy - b.height / 2.0).toFloat(), null)
            }
        }
    }
}
