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
import android.view.ViewTreeObserver
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.widget.AppCompatTextView
import androidx.core.content.ContextCompat
import androidx.core.widget.TextViewCompat
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.GoogleMap
import com.google.android.gms.maps.GoogleMapOptions
import com.google.android.gms.maps.MapView
import com.google.android.gms.maps.model.BitmapDescriptor
import com.google.android.gms.maps.model.BitmapDescriptorFactory
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.CircleOptions
import com.google.android.gms.maps.model.LatLngBounds
import com.google.android.gms.maps.model.MarkerOptions
import com.google.android.gms.maps.model.PolygonOptions

/**
 * ═══════════════════════════════════════════════════════════════════
 * HoyRutaMapa — la ruta del banco en el mapa y «Dónde pararme» (v470)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Gala.MAPA_RUTA y Gala.DONDE_PARARME, para Angel y (v476) García: MapaRuta.permitido. PLAN-GALA.md §34.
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
 * LOS PUNTOS: uno por cliente, el de su casa (MapaRuta.casa), en «paradas»
 * y en «Dónde pararme»: es contra el que se calcula el área (v471; la v470
 * usaba en «Dónde pararme» un punto del banco aparte que nadie escribía).
 *
 * LO QUE SE VE (v472): el mapa se encuadra entre el velo de arriba y lo de
 * abajo (botones y tarjeta), con el relleno del mapa siguiendo el tamaño de
 * esas dos capas y el encuadre DESPUÉS de medir la tarjeta (acomodar). En
 * la v470 el área quedaba detrás de la tarjeta. El punto donde pararse es
 * la marca «Párate aquí» (MarcaParate), y la tarjeta de «Dónde pararme» va
 * compacta: los números de parada en una línea y los nombres al tocarla.
 *
 * «CERCA DE MÍ» (v473, Gala.CERCA_DE_MI): el mismo mapa en modo CERCA, que
 * abre el atajo «Cerca» de Hoy. Los clientes de la cartera a 1 km o menos
 * (Cercanos, nucleo), numerados por cercanía y con el aro del color de su
 * estado; se busca al abrir y al tocar «centrarme», no al caminar.
 *
 * «DESDE AQUÍ» (v475, Gala.DESDE_AQUI): el modo AQUI de la ruta. Las paradas
 * pendientes a 150 m o menos de donde está el gestor ahora (DesdeAqui,
 * nucleo), con su círculo; se vuelve a contar con cada ubicación nueva, y
 * si no cambió quién queda dentro solo se mueve el círculo (las paradas no
 * parpadean). El mapa no lo sigue: se encuadra al entrar y al centrarse.
 *
 * LOS GESTIONADOS (v484, Gala.OCULTAR_GESTIONADOS): los de «Ya los
 * gestioné» de hoy ya no salen en el mapa, en ningún modo de la ruta
 * (MapaRuta.enMapa decide quién sale); abajo, en las paradas, cuántos son.
 * Solo del mapa: la lista, Hoy y la ficha no cambian. «Cerca de mí» no los
 * toca (es la cartera, no la ruta). Desde la v485 (Gala.GESTIONAR_UNO), la
 * tarjeta de la parada trae «Ya lo gestioné» para marcar a uno solo.
 *
 * LOS 150 M (v486, Gala.PARARME_150): «Dónde pararme» calcula con
 * PuntosDeGestion.RADIO_150_M (sin el margen del GPS, a pedido de Angel);
 * en «Ver nombres», los de más de 135 m del centro llevan «orilla».
 *
 * ELEGIR EL LUGAR (v488, Gala.ELEGIR_LUGAR): en «Dónde pararme», tocar
 * otro lugar (su etiqueta, su área tenue o el número de uno de sus
 * clientes) lo vuelve el actual tal cual se veía, y los demás se ordenan
 * desde él (PuntosDeGestion.elegir; qué se tocó, MapaRuta.lugarTocado).
 * Se queda elegido hasta marcar, elegir otro, «Deshacer» o salir.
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

        /** Solo las fotos: el error de la ubicación (con yoFijo no hay Location que lo diga). */
        @Volatile @JvmStatic var precisionFija: Double? = null

        private val VICTORIA = LatLng(23.7369, -99.1411)
        private const val TAG_AREA = "·área·"
    }

    private enum class Modo { PARADAS, PUNTOS, CERCA, AQUI }
    private enum class Estilo { NORMAL, TENUE, SIN_DEUDA, ELEGIDO, CORRIENTE, VENCIDO, BANCO }
    private enum class Encuadre { NINGUNO, PARADAS, AREA, PLAN, CERCA, AQUI }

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
    /** v475 · «Desde aquí», en su renglón debajo de «Dónde pararme». */
    private val aquiBoton = act.findViewById<TextView>(R.id.hygRutaMapaAqui)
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
    /** v482 · El plan del día (Gala.PLAN_PARARME): todos los lugares en orden; el actual (`area`) es el primero. */
    private var lugares: List<PuntosDeGestion.Area> = emptyList()
    /** v488 · Los clientes del lugar que tocó el gestor (Gala.ELEGIR_LUGAR): va primero hasta marcar, elegir otro, «Deshacer» o salir. */
    private var lugarElegido: List<String>? = null
    /** v482 · Los del lugar actual en «Se queda»: no se marcan con «Ya los gestioné». Vuelven a cero al cambiar de lugar. */
    private val seQuedan = HashSet<String>()
    /** v482 · El botón de abajo del lugar: su texto cambia con cada «Se queda». */
    private var botonGestione: TextView? = null
    private var sinPunto = 0
    private var verNombres = false
    private var rellenoArriba = 0
    private var rellenoAbajo = 0
    private var parate: Pair<BitmapDescriptor, Float>? = null
    /** Solo las fotos (sin mapa): la marca «Párate aquí» en medio de lo que se ve, y dónde cae su punto. */
    private var vistaParate: ImageView? = null

    // v473 · «Cerca de mí»: la cartera, lo encontrado, desde dónde y lo abierto.
    private var crudosCerca: List<Pair<String, Map<String, Any?>>> = emptyList()
    private var cerca: Cercanos.Resultado? = null
    private var dondeBusque: Pair<Double, Double>? = null
    private var buscarAlLlegar = false
    private var elegidoCerca: String? = null
    private var verTodosCerca = false
    private var anclaVistaParate = 1f
    // v475 · «Desde aquí»: lo contado, desde dónde, con qué error y el círculo (para moverlo sin repintar).
    private var aqui: DesdeAqui.Resultado? = null
    private var aquiDesde: Pair<Double, Double>? = null
    private var aquiPrecision: Double? = null
    private var buscarAquiAlLlegar = false
    private var circuloAqui: com.google.android.gms.maps.model.Circle? = null
    private var huellaAqui = ""
    private var ultimosGestionados: List<String> = emptyList()
    /** v482 · Para «Deshacer»: los que se quedaron con el último «Ya los gestioné» y el lugar donde fue. */
    private var ultimosDejados: List<String> = emptyList()
    private var ultimoLugar: List<String> = emptyList()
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
            if (buscarAlLlegar && modo == Modo.CERCA) {
                buscarAlLlegar = false
                nota.visibility = View.GONE
                buscarCercaDesde(l.latitude, l.longitude, moverCamara = true)
            }
            // v475 · «Desde aquí» se vuelve a contar con cada ubicación nueva (PLAN-GALA §37).
            if (modo == Modo.AQUI) {
                nota.visibility = View.GONE
                calcularAqui(moverCamara = aquiDesde == null, forzar = false)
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
                    if (modo == Modo.CERCA && cerca == null) buscarCercaAhora()
                    if (modo == Modo.AQUI && aqui == null) calcularAqui(moverCamara = true, forzar = true)
                } else {
                    centrarAlLlegar = false
                    buscarAlLlegar = false
                    buscarAquiAlLlegar = false
                    ponerNota(MapaRuta.sinPermiso())
                    if (modo == Modo.CERCA && cerca == null) tarjetaCerca(animar = false)
                    if (modo == Modo.AQUI && aqui == null) tarjetaAqui(animar = false)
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
        aquiBoton.background = GalaPiezas.vidrio(ctx, 24f, relleno, color(R.color.gala_oro_borde))
        aquiBoton.setTextColor(cOroBrillo)
        aquiBoton.elevation = Gala.dpF(ctx, 6f)
        ContextCompat.getDrawable(ctx, R.drawable.gala_ic_yo)?.mutate()?.let { d ->
            d.setTint(cOroBrillo)
            val t = Gala.dp(ctx, 18f)
            d.setBounds(0, 0, t, t)
            aquiBoton.setCompoundDrawablesRelative(d, null, null, null)
        }
        aquiBoton.text = DesdeAqui.boton()
        aquiBoton.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            abrirAqui()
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
        aquiBoton.visibility = if (Gala.DESDE_AQUI) View.VISIBLE else View.GONE
        // El relleno del mapa sigue a lo que lo tapa: el velo de arriba y lo de abajo (v472).
        val alCambiar = View.OnLayoutChangeListener { _, _, t, _, b, _, ot, _, ob -> if (t != ot || b != ob) ajustarRelleno() }
        arriba.addOnLayoutChangeListener(alCambiar)
        abajo.addOnLayoutChangeListener(alCambiar)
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
                lugares = emptyList()
                lugarElegido = null
                seQuedan.clear()
                verNombres = false
                elegidoCerca = null
                buscarAlLlegar = false
                olvidarAqui()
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
            if (modo == Modo.PUNTOS) calcularArea(moverCamara = false)
            else if (modo == Modo.AQUI) calcularAqui(moverCamara = false, forzar = true)
            else {
                val e = elegida
                val p = if (e == null) null else d.paradas.firstOrNull { it.clienteId == e }
                if (p == null) {
                    elegida = null
                    tarjeta.visibility = View.GONE
                } else tarjetaParada(p, animar = false)
                pintarMapa()
            }
            pintarSinUbicacion()
            acomodar(if (modo == Modo.PARADAS && !encuadrado) Encuadre.PARADAS else Encuadre.NINGUNO)
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.mostrar", err)
            ponerAviso(MapaRuta.falloMapa("pintar", err.message ?: err.javaClass.simpleName))
        }
    }

    fun ocultar() {
        visible = false
        buscarAlLlegar = false
        raiz.visibility = View.GONE
        pararUbicacion()
        manos.removeCallbacks(quitarDeshacer)
    }

    /** Atrás dentro del mapa: primero «Dónde pararme», luego la tarjeta. true = lo atendió. */
    fun atras(): Boolean {
        if (!visible) return false
        if (modo == Modo.CERCA) {
            if (elegidoCerca == null) return false
            cerrarClienteCerca()
            return true
        }
        if (modo == Modo.PUNTOS) {
            salirDePuntos()
            return true
        }
        if (modo == Modo.AQUI) {
            salirDeAqui()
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
            // Las fotos: el tono del mapa claro, sin mapa. La marca «Párate aquí» se crea ya (escondida):
            // agregarla a medio acomodo la dejaría sin medir.
            lienzo.setBackgroundColor(Color.rgb(0xE9, 0xE8, 0xE4))
            if (vistaParate == null) {
                val d = MarcaParate.dibujar(ctx)
                vistaParate = ImageView(ctx).apply {
                    setImageBitmap(d.bmp)
                    visibility = View.INVISIBLE
                    lienzo.addView(this, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))
                }
                anclaVistaParate = d.anclaY
            }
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
                    when (modo) {
                        Modo.PUNTOS -> calcularArea(moverCamara = true)
                        Modo.AQUI -> calcularAqui(moverCamara = true, forzar = true)
                        Modo.CERCA -> {
                            pintarMapa()
                            acomodar(Encuadre.CERCA)
                        }
                        Modo.PARADAS -> {
                            pintarMapa()
                            acomodar(Encuadre.PARADAS)
                        }
                    }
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
            if (id != null && id != TAG_AREA) when (modo) {
                Modo.PARADAS -> elegir(id)
                Modo.CERCA -> elegirCerca(id)
                // v488 · La etiqueta de otro lugar o el número de uno de sus clientes: ese lugar va primero.
                Modo.PUNTOS -> tocarLugar(id)
                Modo.AQUI -> Unit
            }
            true
        }
        // v488 · El área tenue de otro lugar (la del lugar actual no se toca).
        m.setOnPolygonClickListener { pg -> if (modo == Modo.PUNTOS) tocarLugar(pg.tag as? String) }
        m.setOnMapClickListener {
            when (modo) {
                Modo.PARADAS -> cerrarTarjeta()
                Modo.CERCA -> cerrarClienteCerca()
                Modo.PUNTOS, Modo.AQUI -> Unit
            }
        }
        ajustarRelleno()
        if (permiso()) activarUbicacion()
    }

    /**
     * Que el encuadre y el logo de Google queden en lo que se ve: entre el
     * velo de arriba y lo de abajo (botones y tarjeta). Lo llaman los cambios
     * de tamaño de esas dos capas (montar), el mapa listo y acomodar.
     */
    private fun ajustarRelleno() {
        val alto = raiz.height
        if (alto == 0) return
        var tope = arriba.bottom.coerceIn(0, alto)
        val pie = if (abajo.height > 0) (alto - abajo.top).coerceIn(0, alto) else Gala.dp(ctx, 180f)
        // Si casi no queda mapa (letra muy grande), el velo de arriba cede primero.
        val minimo = Gala.dp(ctx, 120f)
        if (alto - tope - pie < minimo) tope = (alto - pie - minimo).coerceAtLeast(0)
        rellenoArriba = tope
        rellenoAbajo = pie
        try { mapa?.setPadding(0, tope, 0, pie) } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.relleno", err)
        }
        if (sinMapa) ponerVistaParate()
    }

    /**
     * Después del próximo acomodo de la pantalla, con la tarjeta ya medida:
     * el relleno y, si se pide, el encuadre. En la v470 el relleno salía de
     * la tarjeta anterior y el encuadre usaba el mapa entero.
     */
    private fun acomodar(encuadre: Encuadre) {
        val vto = raiz.viewTreeObserver
        if (!vto.isAlive) return
        vto.addOnGlobalLayoutListener(object : ViewTreeObserver.OnGlobalLayoutListener {
            override fun onGlobalLayout() {
                val o = raiz.viewTreeObserver
                if (o.isAlive) o.removeOnGlobalLayoutListener(this)
                if (!visible) return
                ajustarRelleno()
                when (encuadre) {
                    Encuadre.NINGUNO -> Unit
                    Encuadre.PARADAS -> encuadrar()
                    Encuadre.AREA -> encuadrarArea()
                    Encuadre.PLAN -> encuadrarPlan()
                    Encuadre.CERCA -> encuadrarCerca()
                    Encuadre.AQUI -> encuadrarAqui()
                }
            }
        })
        raiz.requestLayout()
    }

    /** El margen del encuadre dentro de lo que se ve: hasta 48 dp, menos si se ve poco. */
    private fun margenEncuadre(): Int {
        val libre = minOf(raiz.width, raiz.height - rellenoArriba - rellenoAbajo)
        return minOf(Gala.dp(ctx, 48f), (libre / 5).coerceAtLeast(0))
    }

    /** Solo las fotos: sin mapa, la marca «Párate aquí» en medio de lo que se ve, para revisar que quede a la vista. */
    private fun ponerVistaParate() {
        val v = vistaParate ?: return
        if (modo != Modo.PUNTOS || area == null) {
            v.visibility = View.INVISIBLE
            return
        }
        // Solo se mueve y se enseña: así no pide otro acomodo a medio acomodo.
        val w = v.drawable?.intrinsicWidth ?: 0
        val h = v.drawable?.intrinsicHeight ?: 0
        v.translationX = (raiz.width - w) / 2f
        v.translationY = rellenoArriba + (raiz.height - rellenoArriba - rellenoAbajo) / 2f - h * anclaVistaParate
        v.visibility = View.VISIBLE
    }

    private fun gestionados(): Set<String> = GalaEstado.gestionadosRuta(ctx)

    /** v486 · Con lo que se calcula «Dónde pararme»: los 150 m (Gala.PARARME_150) o los 135 de antes. */
    private fun radioPararme(): Double = if (Gala.PARARME_150) PuntosDeGestion.RADIO_150_M else PuntosDeGestion.RADIO_M

    /** Los marcadores (y, en «Dónde pararme», el área), desde cero. */
    private fun pintarMapa() {
        val m = mapa ?: return
        if (modo == Modo.CERCA) {
            m.clear()
            pintarCerca(m)
            return
        }
        if (modo == Modo.AQUI) {
            m.clear()
            pintarAqui(m)
            pintarSinUbicacion()
            return
        }
        val d = dia ?: return
        m.clear()
        // v484 · Los gestionados de hoy ya no salen (Gala.OCULTAR_GESTIONADOS); en la v482, tenues y solo aquí.
        val gest = gestionados()
        val enArea = area?.ids?.toSet() ?: emptySet()
        for (p in MapaRuta.enMapa(d.paradas, crudos, gest, Gala.OCULTAR_GESTIONADOS).paradas) {
            val punto = puntoEnMapa(p) ?: continue
            val estilo = when {
                p.clienteId == elegida || p.clienteId in enArea -> Estilo.ELEGIDO
                (modo == Modo.PUNTOS && p.clienteId in gest) || marcada(p) -> Estilo.TENUE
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
                        .fillColor(0x4DD9C08A)
                        .strokeColor(0xE6B08A3E.toInt())
                        .strokeWidth(Gala.dpF(ctx, 2.5f))
                        .zIndex(0.5f)
                )
            }
            // El punto donde pararse: una etiqueta con texto (v472); el círculo con número se confundía con las paradas.
            val (marca, anclaY) = iconoParate()
            val mk = m.addMarker(
                MarkerOptions()
                    .position(LatLng(a.lat, a.lng))
                    .icon(marca)
                    .anchor(0.5f, anclaY)
                    .zIndex(5f)
                    .title(MapaRuta.parateAqui() + " · " + MapaRuta.tituloArea(a.ids.size))
            )
            mk?.tag = TAG_AREA
            // v482 · Los demás lugares del plan: su área en dorado tenue y «Lugar 2», «Lugar 3»…
            // v488 · Su área y su etiqueta llevan la marca del lugar: tocarlas lo elige (Gala.ELEGIR_LUGAR).
            if (Gala.PLAN_PARARME) for ((i, l) in lugares.withIndex()) {
                if (i == 0) continue
                val marca = if (Gala.ELEGIR_LUGAR) MapaRuta.marcaLugar(l) else TAG_AREA
                if (l.contorno.size >= 3) {
                    m.addPolygon(
                        PolygonOptions()
                            .addAll(l.contorno.map { LatLng(it.first, it.second) })
                            .fillColor(0x1FD9C08A)
                            .strokeColor(0x99B08A3E.toInt())
                            .strokeWidth(Gala.dpF(ctx, 1.5f))
                            .zIndex(0.4f)
                            .clickable(Gala.ELEGIR_LUGAR)
                    )?.tag = marca
                }
                val (etiqueta, ancla) = iconoLugar(i + 1)
                m.addMarker(
                    MarkerOptions()
                        .position(LatLng(l.lat, l.lng))
                        .icon(etiqueta)
                        .anchor(0.5f, ancla)
                        .zIndex(4f)
                        .title(if (Gala.ELEGIR_LUGAR) MapaRuta.leerLugar(i + 1, l.ids.size)
                            else MapaRuta.etiquetaLugar(i + 1) + " · " + MapaRuta.tituloArea(l.ids.size))
                )?.tag = marca
            }
        }
        pintarSinUbicacion()
    }

    /** v482 · La etiqueta tenue de los demás lugares (MarcaParate, tenue) y su ancla. */
    private val lugaresDibujados = HashMap<Int, Pair<BitmapDescriptor, Float>>()

    private fun iconoLugar(n: Int): Pair<BitmapDescriptor, Float> {
        lugaresDibujados[n]?.let { return it }
        val d = MarcaParate.dibujar(ctx, MapaRuta.etiquetaLugar(n), tenue = true)
        val r = Pair(BitmapDescriptorFactory.fromBitmap(d.bmp), d.anclaY)
        lugaresDibujados[n] = r
        return r
    }

    /** Dónde va la parada: en su casa, también en «Dónde pararme». */
    private fun puntoEnMapa(p: HoyGala.Parada): MapaRuta.Punto? = MapaRuta.casa(crudos[p.clienteId])

    private fun pintarSinUbicacion() {
        if (modo == Modo.CERCA) {
            // En «cerca» no hay paradas: ni el botón ni el aviso de la ruta (el de la llave se queda).
            sinUbicacion.visibility = View.GONE
            if (mapView != null || sinMapa) aviso.visibility = View.GONE
            return
        }
        val paradas = dia?.paradas ?: return
        val en = MapaRuta.enMapa(paradas, crudos, gestionados(), Gala.OCULTAR_GESTIONADOS)
        val n = en.sinUbicacion
        // En «Dónde pararme» lo dice la tarjeta («N clientes sin ubicación…»): el botón solo quitaría mapa (v472).
        // v484 · En las paradas dice también cuántos gestionados ya no salen.
        val t = if (modo == Modo.PUNTOS || modo == Modo.AQUI) null else MapaRuta.noSalen(en.gestionados, n)
        if (t == null) {
            sinUbicacion.visibility = View.GONE
        } else {
            sinUbicacion.text = t
            sinUbicacion.contentDescription = MapaRuta.leerNoSalen(en.gestionados, n)
            sinUbicacion.visibility = View.VISIBLE
        }
        // Sin mapa (sin llave o sin servicios) el aviso de por qué se queda.
        if (mapView == null && !sinMapa) return
        if (paradas.isNotEmpty() && n >= paradas.size) ponerAviso(MapaRuta.ninguna(paradas.size))
        // v484 · Las que tienen punto, todas gestionadas: el mapa de las paradas se quedaría vacío sin decir por qué.
        else if (modo == Modo.PARADAS && en.paradas.isEmpty() && en.gestionados > 0) ponerAviso(MapaRuta.todasGestionadas())
        else aviso.visibility = View.GONE
    }

    private fun pintarBotones() {
        // Dentro de «Dónde pararme» o de «Desde aquí», un solo botón: «Ver paradas» (v475).
        val enModo = modo == Modo.PUNTOS || modo == Modo.AQUI
        donde.visibility = if ((Gala.DONDE_PARARME && modo == Modo.PARADAS) || enModo) View.VISIBLE else View.GONE
        donde.text = if (enModo) "Ver paradas" else "Dónde pararme"
        donde.contentDescription = if (enModo) "Volver a ver las paradas"
        else "Dónde pararme: el lugar desde donde alcanzas a más clientes a 150 metros o menos"
        aquiBoton.visibility = if (Gala.DESDE_AQUI && modo == Modo.PARADAS) View.VISIBLE else View.GONE
        aquiBoton.contentDescription = DesdeAqui.boton() + ": los clientes de la ruta a 150 metros o menos de donde estás"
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
        // v484 · Las que siguen en el mapa; si ya no queda ninguna (todas gestionadas), todas las que tienen punto.
        val salen = MapaRuta.enMapa(d.paradas, crudos, gestionados(), Gala.OCULTAR_GESTIONADOS).paradas
        val puntos = salen.ifEmpty { d.paradas }.mapNotNull { MapaRuta.casa(crudos[it.clienteId]) }
        encuadrado = true
        try {
            when (puntos.size) {
                0 -> m.moveCamera(CameraUpdateFactory.newLatLngZoom(VICTORIA, 13f))
                1 -> m.moveCamera(CameraUpdateFactory.newLatLngZoom(LatLng(puntos[0].lat, puntos[0].lng), 16.5f))
                else -> {
                    val b = LatLngBounds.Builder()
                    for (p in puntos) b.include(LatLng(p.lat, p.lng))
                    m.moveCamera(CameraUpdateFactory.newLatLngBounds(b.build(), margenEncuadre()))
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

    private fun icono(texto: String, estilo: Estilo): BitmapDescriptor {
        val clave = texto + "|" + estilo.name
        iconos[clave]?.let { return it }
        val lado = Gala.dpF(ctx, if (estilo == Estilo.ELEGIDO) 42f else 34f)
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
        // v473 · Los de «cerca» llevan el color de su estado (CLAUDE.md §12), un poco más grueso.
        val deEstado = estilo == Estilo.CORRIENTE || estilo == Estilo.VENCIDO || estilo == Estilo.BANCO
        p.strokeWidth = Gala.dpF(ctx, if (deEstado) 3f else 2f)
        p.color = when (estilo) {
            Estilo.NORMAL -> 0xFFD9C08A.toInt()
            Estilo.TENUE -> 0xFFA7A196.toInt()
            Estilo.SIN_DEUDA -> 0xFF1ED3C6.toInt()
            Estilo.ELEGIDO -> 0xFFF1E2B8.toInt()
            Estilo.CORRIENTE -> 0xFFFF7845.toInt()
            Estilo.VENCIDO -> 0xFFFF4D4D.toInt()
            Estilo.BANCO -> 0xFF4A9EFF.toInt()
        }
        c.drawCircle(cx, cx, r - p.strokeWidth / 2, p)
        // El número.
        p.style = Paint.Style.FILL
        p.typeface = Gala.mono(ctx)
        p.textAlign = Paint.Align.CENTER
        p.textSize = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP,
            if (texto.length >= 3) 11f else 13.5f, ctx.resources.displayMetrics)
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

    /** La marca «Párate aquí» (MarcaParate) y su ancla: el punto, en la punta del palito. */
    private fun iconoParate(): Pair<BitmapDescriptor, Float> {
        parate?.let { return it }
        val d = MarcaParate.dibujar(ctx)
        val r = Pair(BitmapDescriptorFactory.fromBitmap(d.bmp), d.anclaY)
        parate = r
        return r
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
    }

    private fun tarjetaParada(p: HoyGala.Parada, animar: Boolean) {
        tarjeta.removeAllViews()
        tarjeta.addView(fila(p), LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        // v485 · «Ya lo gestioné» abajo, a todo lo ancho; el dorado pasa a él, como en «Dónde pararme» (PLAN-GALA §41).
        val uno = Gala.GESTIONAR_UNO && p.clienteId !in gestionados()
        val botones = filaDeBotones()
        val casa = MapaRuta.casa(crudos[p.clienteId])
        if (casa != null) botones.addView(boton("Cómo llegar", oro = !uno, icono = R.drawable.gala_ic_llegar) {
            comoLlegar(casa)
        }, LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f).apply { marginEnd = Gala.dp(ctx, 10f) })
        botones.addView(boton("Ficha", oro = false) { act.fichaGala(p.clienteId) },
            LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f))
        tarjeta.addView(botones)
        if (uno) {
            val gestion = filaDeBotones()
            val b = boton(MapaRuta.YA_LO_GESTIONE, oro = true, icono = R.drawable.gala_ic_palomita) { yaLoGestione(p) }
            b.contentDescription = MapaRuta.leerYaLoGestione(p.orden, p.nombre, Gala.OCULTAR_GESTIONADOS)
            gestion.addView(b, LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f))
            tarjeta.addView(gestion)
        }
        tarjeta.visibility = View.VISIBLE
        if (animar) GalaMov.subir(tarjeta, 0L, 14f, 380L)
    }

    private fun filaDeBotones(): LinearLayout = LinearLayout(ctx).apply {
        orientation = LinearLayout.HORIZONTAL
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
            topMargin = Gala.dp(ctx, 12f)
        }
    }

    private fun boton(texto: String, oro: Boolean, icono: Int? = null, alTocar: () -> Unit): TextView = AppCompatTextView(ctx).apply {
        text = texto
        gravity = Gravity.CENTER
        maxLines = 1
        ellipsize = TextUtils.TruncateAt.END
        typeface = Gala.sansSemi(ctx)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
        // Con la letra grande del teléfono, «Cómo llegar» se cortaba (v472): se achica hasta 11 sp antes.
        TextViewCompat.setAutoSizeTextTypeUniformWithConfiguration(
            this, Gala.sp(ctx, 11f).toInt(), Gala.sp(ctx, 15f).toInt(), 1, TypedValue.COMPLEX_UNIT_PX
        )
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
        setPadding(Gala.dp(ctx, 12f), 0, Gala.dp(ctx, 12f), 0)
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
        if (modo == Modo.AQUI) {
            salirDeAqui()
            return
        }
        modo = Modo.PUNTOS
        elegida = null
        lugarElegido = null
        pintarBotones()
        // v482 · Al abrir se ve el plan entero; después de cada «Ya los gestioné», el lugar actual.
        calcularArea(moverCamara = true, encuadre = if (Gala.PLAN_PARARME) Encuadre.PLAN else Encuadre.AREA)
    }

    /**
     * v488 · Tocó algo de otro lugar en «Dónde pararme» (su etiqueta, su área o el número de uno de sus
     * clientes): ese lugar va primero tal cual y los demás se ordenan desde él (PLAN-GALA §44). Lo del
     * lugar actual, o la marca de un plan que ya cambió, no hace nada.
     */
    private fun tocarLugar(marca: String?) {
        if (!Gala.ELEGIR_LUGAR || !Gala.PLAN_PARARME || modo != Modo.PUNTOS) return
        val i = MapaRuta.lugarTocado(lugares, marca)
        if (i <= 0) return
        lienzo.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
        lugarElegido = lugares[i].ids
        calcularArea(moverCamara = true)
    }

    private fun salirDePuntos() {
        modo = Modo.PARADAS
        area = null
        lugares = emptyList()
        lugarElegido = null
        seQuedan.clear()
        elegida = null
        verNombres = false
        tarjeta.visibility = View.GONE
        deshacer.visibility = View.GONE
        manos.removeCallbacks(quitarDeshacer)
        pintarBotones()
        pintarMapa()
        pintarSinUbicacion()
        if (sinMapa) ponerVistaParate()
    }

    /**
     * Los que faltan: las paradas de hoy sin «Ya los gestioné», con punto, una
     * vez cada cliente; y cuántos no tienen punto. Los mismos para «Dónde
     * pararme» y para «Desde aquí».
     */
    private fun pendientesConPunto(d: HoyGala.Dia): Pair<List<PuntosDeGestion.Cliente>, Int> {
        val gest = gestionados()
        val pendientes = ArrayList<PuntosDeGestion.Cliente>()
        var sin = 0
        val vistos = HashSet<String>()
        for (p in d.paradas) {
            if (p.clienteId in gest || !vistos.add(p.clienteId)) continue
            val b = MapaRuta.casa(crudos[p.clienteId])
            if (b == null) {
                sin++
                continue
            }
            pendientes.add(PuntosDeGestion.Cliente(p.clienteId, b.lat, b.lng))
        }
        return Pair(pendientes, sin)
    }

    /**
     * La siguiente área con los que faltan (los de hoy sin «Ya los gestioné»).
     * v482 · Con Gala.PLAN_PARARME, el plan del día entero (PuntosDeGestion.plan):
     * - `trasMarcar`: el lugar que se acaba de terminar; el siguiente es el más
     *   cercano a donde está el gestor (sin ubicación, a ese lugar);
     * - `primero`: el lugar que debe ir primero («Deshacer» regresa al anterior);
     * - v488 · si no, el que tocó el gestor (`lugarElegido`) va primero tal cual;
     * - si no, el actual se queda primero mientras siga igual (no se reordena solo).
     */
    private fun calcularArea(
        moverCamara: Boolean,
        trasMarcar: Pair<Double, Double>? = null,
        primero: List<String>? = null,
        encuadre: Encuadre = Encuadre.AREA,
    ) {
        val d = dia ?: return
        val (pendientes, sin) = pendientesConPunto(d)
        sinPunto = sin
        val u = yoActual()
        val antes = area?.ids
        if (Gala.PLAN_PARARME) {
            val desde = u ?: trasMarcar
            // v488 · Marcar o «Deshacer» sueltan el lugar elegido; si no, va primero tal cual.
            if (trasMarcar != null || primero != null) lugarElegido = null
            val elegido = if (Gala.ELEGIR_LUGAR) lugarElegido else null
            lugares = if (elegido != null) {
                PuntosDeGestion.elegir(pendientes, elegido, desde?.first, desde?.second, GalaEstado.dejadosRuta(ctx), radioPararme())
            } else {
                val actual = primero ?: if (trasMarcar != null) emptyList() else antes ?: emptyList()
                PuntosDeGestion.plan(pendientes, desde?.first, desde?.second, actual, GalaEstado.dejadosRuta(ctx), radioPararme())
            }
            // Ya no queda ninguno de sus clientes (llegó otra ruta): deja de estar elegido.
            if (elegido != null && lugares.firstOrNull()?.ids?.any { it in elegido } != true) lugarElegido = null
            area = lugares.firstOrNull()
        } else {
            area = PuntosDeGestion.mejor(pendientes, u?.first, u?.second, radioPararme())
            lugares = listOfNotNull(area)
        }
        if (antes != area?.ids) {
            verNombres = false
            seQuedan.clear()
        }
        pintarMapa()
        pintarSinUbicacion()
        tarjetaArea(animar = antes != area?.ids || tarjeta.visibility != View.VISIBLE)
        acomodar(if (moverCamara) encuadre else Encuadre.NINGUNO)
    }

    private fun tarjetaArea(animar: Boolean) {
        val d = dia ?: return
        val a = area
        tarjeta.removeAllViews()
        botonGestione = null
        // v482 · Arriba, en letras chicas: «LUGAR 1 DE 8» (en el último, «ÚLTIMO LUGAR»).
        if (Gala.PLAN_PARARME && a != null) tarjeta.addView(TextView(ctx).apply {
            text = MapaRuta.lugar(1, lugares.size).uppercase()
            typeface = Gala.mono(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            letterSpacing = 0.12f
            setTextColor(cOroBrillo)
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = Gala.dp(ctx, 6f)
            }
        })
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
            // Compacta (v472): los números de parada en una línea, que son los del mapa; los nombres, al tocarla.
            val porId = d.paradas.associateBy { it.clienteId }
            val enArea = a.ids.mapNotNull { porId[it] }
            tarjeta.addView(renglonParadas(enArea))
            if (verNombres && Gala.PLAN_PARARME) {
                // v482 · Todos, cada uno con «Listo» / «Se queda»; con más de 4, con su propio scroll.
                // A la derecha, aire para la barra del scroll: no se come el borde de los botones.
                val lista = LinearLayout(ctx).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(0, 0, Gala.dp(ctx, 6f), 0)
                }
                for (p in enArea) lista.addView(renglonMarca(p, a.metros[p.clienteId] ?: 0.0))
                val lp = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                if (enArea.size > 4) {
                    val tope = maxOf(Gala.dp(ctx, 200f), (raiz.height * 0.4f).toInt())
                    tarjeta.addView(ScrollTope(ctx, tope).apply { addView(lista) }, lp)
                } else tarjeta.addView(lista, lp)
            } else if (verNombres) {
                val tope = 8
                for (p in enArea.take(tope)) {
                    val m = a.metros[p.clienteId] ?: 0.0
                    // v486 · Con los 150 m, «orilla» a los de más de 135 m, como en «Desde aquí».
                    val t = if (Gala.PARARME_150) DesdeAqui.distancia(m) else MapaRuta.aMetros(m)
                    val orilla = Gala.PARARME_150 && DesdeAqui.orilla(m)
                    tarjeta.addView(renglonArea(p, t, "$t del centro", if (orilla) cAmbar else cTenue))
                }
                if (enArea.size > tope) tarjeta.addView(textoTarjeta("y " + (enArea.size - tope) + " más", cTenue, 6f))
            }
        }
        MapaRuta.fueraDeLaCuenta(sinPunto)?.let { tarjeta.addView(textoTarjeta(it, cAmbar, 8f)) }
        val botones = filaDeBotones()
        if (a != null) {
            botones.addView(boton("Cómo llegar", oro = false, icono = R.drawable.gala_ic_llegar) {
                comoLlegar(MapaRuta.Punto(a.lat, a.lng))
            }, LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f).apply { marginEnd = Gala.dp(ctx, 10f) })
            val b = boton(textoBotonGestione(a), oro = true) { yaLosGestione() }
            botonGestione = b
            botones.addView(b, LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f))
        } else {
            botones.addView(boton("Ver paradas", oro = false) { salirDePuntos() },
                LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f))
        }
        tarjeta.addView(botones)
        tarjeta.contentDescription = cabeza.text.toString()
        tarjeta.visibility = View.VISIBLE
        if (animar) GalaMov.subir(tarjeta, 0L, 14f, 380L)
    }

    /** «Paradas 5 · 6 · 7 … Ver nombres»: toda la línea abre o cierra los nombres (48 dp). */
    private fun renglonParadas(enArea: List<HoyGala.Parada>): View {
        val paradas = MapaRuta.paradasArea(enArea.map { it.orden })
        val accion = MapaRuta.verNombres(verNombres)
        val renglon = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            minimumHeight = Gala.dp(ctx, 48f)
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = Gala.dp(ctx, 2f)
            }
            contentDescription = "$paradas. $accion"
            stateListAnimator = android.animation.AnimatorInflater.loadStateListAnimator(ctx, R.animator.gala_toque)
            isClickable = true
            isFocusable = true
            setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                alternarNombres()
            }
        }
        renglon.addView(TextView(ctx).apply {
            text = paradas
            typeface = Gala.mono(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
            setTextColor(cOroBrillo)
            maxLines = 2
            ellipsize = TextUtils.TruncateAt.END
        }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        renglon.addView(TextView(ctx).apply {
            text = accion
            typeface = Gala.sansSemi(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            setTextColor(cTinta)
            maxLines = 1
            setPadding(Gala.dp(ctx, 12f), 0, 0, 0)
        })
        return renglon
    }

    /** Abre o cierra los nombres; lo que se ve del mapa cambia, así que se vuelve a encuadrar. */
    private fun alternarNombres() {
        if (modo == Modo.AQUI) {
            if (aqui?.dentro.isNullOrEmpty()) return
            verNombres = !verNombres
            tarjetaAqui(animar = false)
            acomodar(Encuadre.AQUI)
            return
        }
        if (area == null) return
        verNombres = !verNombres
        tarjetaArea(animar = false)
        acomodar(Encuadre.AREA)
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

    /**
     * «3 · María Guadalupe Olvera … a 80 m»: el número de parada, el nombre y
     * la distancia (al centro del área, o al gestor en «Desde aquí»).
     */
    private fun renglonArea(p: HoyGala.Parada, distancia: String, dicha: String, colorDistancia: Int): View {
        val renglon = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            minimumHeight = Gala.dp(ctx, 30f)
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = Gala.dp(ctx, 4f)
            }
            contentDescription = "Parada " + p.orden + ": " + p.nombre + ", " + dicha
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
            text = distancia
            typeface = Gala.mono(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
            setTextColor(colorDistancia)
            setPadding(Gala.dp(ctx, 8f), 0, 0, 0)
        })
        return renglon
    }

    /** v482 · El botón de abajo: «Ya los gestioné», «Ya los gestioné (8 de 9)» o «Dejar este lugar». */
    private fun textoBotonGestione(a: PuntosDeGestion.Area): String =
        if (!Gala.PLAN_PARARME) "Ya los gestioné"
        else MapaRuta.botonGestione(a.ids.count { it !in seQuedan }, a.ids.size)

    /**
     * v482 · «5 · María Guadalupe Olvera … a 80 m [Listo]»: el renglón del
     * nombre con su botón (48 dp). «Listo» entra en «Ya los gestioné»; al
     * tocarlo, «Se queda» (ámbar): ese cliente no se marca. Otro toque lo regresa.
     */
    private fun renglonMarca(p: HoyGala.Parada, metros: Double): View {
        // v486 · Con los 150 m, «orilla» debajo de la distancia (no le quita ancho al nombre), en ámbar.
        val orilla = Gala.PARARME_150 && DesdeAqui.orilla(metros)
        val distancia = if (Gala.PARARME_150) MapaRuta.aMetrosConOrilla(metros) else MapaRuta.aMetros(metros)
        val renglon = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            minimumHeight = Gala.dp(ctx, 48f)
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        }
        renglon.addView(TextView(ctx).apply {
            text = p.orden
            typeface = Gala.mono(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            setTextColor(cOroBrillo)
            minWidth = Gala.dp(ctx, 28f)
        })
        val nombre = TextView(ctx).apply {
            text = p.nombre
            typeface = Gala.sansMedia(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f)
            setTextColor(cTinta)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        renglon.addView(nombre, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        renglon.addView(TextView(ctx).apply {
            text = distancia
            typeface = Gala.mono(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
            setTextColor(if (orilla) cAmbar else cTenue)
            gravity = Gravity.END or Gravity.CENTER_VERTICAL
            setPadding(Gala.dp(ctx, 8f), 0, Gala.dp(ctx, 8f), 0)
        })
        val marca = AppCompatTextView(ctx).apply {
            gravity = Gravity.CENTER
            maxLines = 1
            typeface = Gala.sansSemi(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
            minHeight = Gala.dp(ctx, 48f)
            minWidth = Gala.dp(ctx, 48f)
            setPadding(Gala.dp(ctx, 9f), 0, Gala.dp(ctx, 10f), 0)
            stateListAnimator = android.animation.AnimatorInflater.loadStateListAnimator(ctx, R.animator.gala_toque)
            isClickable = true
            isFocusable = true
        }
        fun pintarMarca() {
            val queda = p.clienteId in seQuedan
            val c = if (queda) cAmbar else cOroBrillo
            marca.text = if (queda) MapaRuta.SE_QUEDA else MapaRuta.LISTO
            marca.setTextColor(c)
            // La píldora se ve de 36 dp; el toque es de 48 dp (CLAUDE.md §7).
            val v = Gala.dp(ctx, 6f)
            marca.background = android.graphics.drawable.InsetDrawable(GalaPiezas.vidrio(ctx, 18f, Gala.tono(ctx, 0x0FFFFFFF), c), 0, v, 0, v)
            ContextCompat.getDrawable(ctx, if (queda) R.drawable.gala_ic_reloj else R.drawable.gala_ic_palomita)?.mutate()?.let { d ->
                d.setTint(c)
                val t = Gala.dp(ctx, 14f)
                d.setBounds(0, 0, t, t)
                marca.setCompoundDrawablesRelative(d, null, null, null)
                marca.compoundDrawablePadding = Gala.dp(ctx, 4f)
            }
            nombre.alpha = if (queda) 0.6f else 1f
            marca.contentDescription = MapaRuta.leerMarca(p.orden, p.nombre, queda)
        }
        pintarMarca()
        marca.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            if (!seQuedan.remove(p.clienteId)) seQuedan.add(p.clienteId)
            pintarMarca()
            area?.let { a -> botonGestione?.text = textoBotonGestione(a) }
        }
        renglon.addView(marca, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, Gala.dp(ctx, 48f)))
        return renglon
    }

    /** v482 · Al abrir «Dónde pararme»: todos los lugares del plan (y los clientes de cada uno) a la vista. */
    private fun encuadrarPlan() {
        val m = mapa ?: return
        val mv = mapView ?: return
        if (lugares.size <= 1) {
            encuadrarArea()
            return
        }
        if (mv.width == 0 || mv.height == 0) {
            mv.post { encuadrarPlan() }
            return
        }
        try {
            val b = LatLngBounds.Builder()
            for (l in lugares) {
                for ((la, ln) in l.contorno) b.include(LatLng(la, ln))
                b.include(LatLng(l.lat, l.lng))
                for (id in l.ids) MapaRuta.casa(crudos[id])?.let { b.include(LatLng(it.lat, it.lng)) }
            }
            m.animateCamera(CameraUpdateFactory.newLatLngBounds(b.build(), margenEncuadre()))
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.encuadrarPlan", err)
        }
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
            for (id in a.ids) MapaRuta.casa(crudos[id])?.let { b.include(LatLng(it.lat, it.lng)) }
            // Sin ancho ni alto: así respeta el relleno y el área queda en lo que se ve, no detrás de la tarjeta.
            m.animateCamera(CameraUpdateFactory.newLatLngBounds(b.build(), margenEncuadre()))
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.encuadrarArea", err)
        }
    }

    /**
     * Los del área (o, en «Desde aquí», los de dentro del círculo) salen de la cuenta, con «Deshacer».
     * v482 · En «Dónde pararme», los que están en «Se queda» no se marcan: siguen pendientes y su lugar
     * va al final si no les queda cerca de otros (GalaEstado.dejadosRuta).
     */
    private fun yaLosGestione() {
        val a = area
        val todos = if (modo == Modo.AQUI) aqui?.dentro?.map { it.id } ?: return else a?.ids ?: return
        if (todos.isEmpty()) return
        val plan = modo == Modo.PUNTOS && Gala.PLAN_PARARME
        val dejados = if (plan) todos.filter { it in seQuedan } else emptyList()
        val ids = todos.filter { it !in dejados }
        GalaEstado.ponerGestionadosRuta(ctx, gestionados() + ids)
        if (dejados.isNotEmpty()) GalaEstado.ponerDejadosRuta(ctx, GalaEstado.dejadosRuta(ctx) + dejados)
        ultimosGestionados = ids
        ultimosDejados = dejados
        ultimoLugar = if (plan) todos else emptyList()
        val texto = MapaRuta.avisoGestione(ids.size, dejados.size)
        deshacerTexto.text = texto
        deshacerBoton.contentDescription = "Deshacer: $texto"
        deshacer.visibility = View.VISIBLE
        manos.removeCallbacks(quitarDeshacer)
        if (deshacerMs > 0) manos.postDelayed(quitarDeshacer, deshacerMs)
        when {
            modo == Modo.AQUI -> calcularAqui(moverCamara = false, forzar = true)
            plan && a != null -> calcularArea(moverCamara = true, trasMarcar = Pair(a.lat, a.lng))
            else -> calcularArea(moverCamara = true)
        }
    }

    /**
     * v485 · «Ya lo gestioné» en la tarjeta de la parada: solo ese cliente sale de la cuenta (y del mapa),
     * con «Deshacer» (PLAN-GALA §41).
     */
    private fun yaLoGestione(p: HoyGala.Parada) {
        GalaEstado.ponerGestionadosRuta(ctx, gestionados() + p.clienteId)
        ultimosGestionados = listOf(p.clienteId)
        ultimosDejados = emptyList()
        ultimoLugar = emptyList()
        val texto = MapaRuta.avisoUno(p.orden)
        deshacerTexto.text = texto
        deshacerBoton.contentDescription = "Deshacer: $texto"
        deshacer.visibility = View.VISIBLE
        manos.removeCallbacks(quitarDeshacer)
        if (deshacerMs > 0) manos.postDelayed(quitarDeshacer, deshacerMs)
        elegida = null
        tarjeta.visibility = View.GONE
        pintarMapa()
        pintarSinUbicacion()
    }

    private fun deshacerUltimo() {
        if (ultimosGestionados.isEmpty() && ultimosDejados.isEmpty()) return
        GalaEstado.ponerGestionadosRuta(ctx, gestionados() - ultimosGestionados.toSet())
        if (ultimosDejados.isNotEmpty()) GalaEstado.ponerDejadosRuta(ctx, GalaEstado.dejadosRuta(ctx) - ultimosDejados.toSet())
        // v482 · Vuelve al lugar donde fue, con los que se quedaban otra vez en «Se queda».
        val lugar = ultimoLugar
        val quedaban = ultimosDejados
        val devueltos = ultimosGestionados
        ultimosGestionados = emptyList()
        ultimosDejados = emptyList()
        ultimoLugar = emptyList()
        manos.removeCallbacks(quitarDeshacer)
        deshacer.visibility = View.GONE
        when (modo) {
            Modo.PUNTOS -> {
                calcularArea(moverCamara = true, primero = lugar.ifEmpty { null })
                if (area?.ids == lugar && quedaban.isNotEmpty()) {
                    seQuedan.addAll(quedaban)
                    tarjetaArea(animar = false)
                }
            }
            Modo.AQUI -> calcularAqui(moverCamara = false, forzar = true)
            Modo.PARADAS -> {
                // v485 · El de «Ya lo gestioné» vuelve al mapa con su tarjeta abierta.
                val uno = devueltos.singleOrNull()
                if (uno != null && dia?.paradas?.any { it.clienteId == uno } == true) elegir(uno) else pintarMapa()
                pintarSinUbicacion()
            }
            Modo.CERCA -> pintarMapa()
        }
    }

    // ═════════════════════════════════════════════════════════════════
    // «DESDE AQUÍ» (v475, Gala.DESDE_AQUI) · PLAN-GALA §37
    // ═════════════════════════════════════════════════════════════════

    private fun abrirAqui() {
        if (!Gala.DESDE_AQUI || modo != Modo.PARADAS) return
        modo = Modo.AQUI
        elegida = null
        area = null
        verNombres = false
        olvidarAqui()
        pintarBotones()
        // Necesita la ubicación: si no hay permiso, se pide aquí (las fotos no tienen a quién pedírselo).
        if (!sinMapa && !permiso()) pedirPermiso()
        calcularAqui(moverCamara = true, forzar = true)
    }

    private fun salirDeAqui() {
        modo = Modo.PARADAS
        verNombres = false
        olvidarAqui()
        nota.visibility = View.GONE
        tarjeta.visibility = View.GONE
        deshacer.visibility = View.GONE
        manos.removeCallbacks(quitarDeshacer)
        pintarBotones()
        pintarMapa()
        pintarSinUbicacion()
    }

    private fun olvidarAqui() {
        aqui = null
        aquiDesde = null
        aquiPrecision = null
        buscarAquiAlLlegar = false
        circuloAqui = null
        huellaAqui = ""
    }

    /** El error de la ubicación en metros, si se sabe. */
    private fun precisionActual(): Double? =
        precisionFija ?: ubicacion?.takeIf { it.hasAccuracy() }?.accuracy?.toDouble()

    /**
     * Cuenta otra vez desde donde está. `forzar` (al entrar, al centrarse, al
     * marcar o con datos nuevos) repinta todo; con una ubicación nueva, si no
     * cambió quién queda dentro, solo se mueve el círculo y la tarjeta se
     * rehace solo si cambió lo que dice.
     */
    private fun calcularAqui(moverCamara: Boolean, forzar: Boolean) {
        if (modo != Modo.AQUI) return
        val d = dia ?: return
        val (pendientes, sin) = pendientesConPunto(d)
        sinPunto = sin
        val u = yoActual()
        if (u == null) {
            aqui = null
            aquiDesde = null
            buscarAquiAlLlegar = permiso()
            pintarMapa()
            pintarSinUbicacion()
            tarjetaAqui(animar = forzar)
            acomodar(Encuadre.NINGUNO)
            return
        }
        val nuevo = DesdeAqui.buscar(pendientes, u.first, u.second)
        val antes = aqui
        val mismos = antes != null && antes.dentro.map { it.id } == nuevo.dentro.map { it.id } &&
            antes.masCercano?.id == nuevo.masCercano?.id
        aqui = nuevo
        aquiDesde = u
        aquiPrecision = precisionActual()
        buscarAquiAlLlegar = false
        val circulo = circuloAqui
        if (!forzar && mismos && circulo != null) {
            // Solo caminó: el círculo va con él y las paradas se quedan como estaban.
            try { circulo.center = LatLng(u.first, u.second) } catch (err: Throwable) { Traza.anota("HoyRutaMapa.circuloAqui", err) }
        } else {
            pintarMapa()
            pintarSinUbicacion()
        }
        // La primera cuenta entra con su movimiento; las de después, sin moverse.
        if (forzar || huellaTarjetaAqui() != huellaAqui) tarjetaAqui(animar = (forzar && moverCamara) || antes == null)
        acomodar(if (moverCamara) Encuadre.AQUI else Encuadre.NINGUNO)
    }

    /** Lo que dice la tarjeta: si no cambió, no se rehace (la ubicación llega cada pocos metros). */
    private fun huellaTarjetaAqui(): String {
        val r = aqui ?: return "sin:" + buscarAquiAlLlegar
        val dentro = r.dentro.joinToString(",") { if (verNombres) it.id + "@" + Math.round(it.metros) else it.id }
        val cercano = r.masCercano?.let { it.id + "@" + Math.round(it.metros / 10.0) } ?: ""
        return dentro + "|" + cercano + "|" + DesdeAqui.precision(aquiPrecision) + "|" + sinPunto + "|" + verNombres
    }

    /** El círculo de 150 m alrededor del gestor; las de dentro en dorado, las demás tenues (la más cercana, si no hay nadie). */
    private fun pintarAqui(m: GoogleMap) {
        circuloAqui = null
        val d = dia ?: return
        aquiDesde?.let { (la, ln) ->
            circuloAqui = m.addCircle(
                CircleOptions()
                    .center(LatLng(la, ln))
                    .radius(DesdeAqui.RADIO_M)
                    .strokeColor(0xE6B08A3E.toInt())
                    .strokeWidth(Gala.dpF(ctx, 2.5f))
                    .fillColor(0x33D9C08A)
                    .zIndex(0.5f)
            )
        }
        val r = aqui
        val dentro = r?.dentro?.mapTo(HashSet()) { it.id } ?: emptySet()
        val cercano = if (dentro.isEmpty()) r?.masCercano?.id else null
        // v484 · Los gestionados ya no salen (en la v482, tenues como las de fuera).
        for (p in MapaRuta.enMapa(d.paradas, crudos, gestionados(), Gala.OCULTAR_GESTIONADOS).paradas) {
            val punto = puntoEnMapa(p) ?: continue
            val estilo = when {
                p.clienteId in dentro -> Estilo.ELEGIDO
                p.clienteId == cercano -> if (p.sinDeuda.isNotEmpty()) Estilo.SIN_DEUDA else Estilo.NORMAL
                else -> Estilo.TENUE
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
    }

    private fun tarjetaAqui(animar: Boolean) {
        val d = dia ?: return
        val r = aqui
        tarjeta.removeAllViews()
        val cabeza = TextView(ctx).apply {
            typeface = Gala.serif(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 26f)
            setTextColor(cTinta)
            includeFontPadding = false
        }
        tarjeta.addView(cabeza)
        val porId = d.paradas.associateBy { it.clienteId }
        val botones = filaDeBotones()
        when {
            r == null -> {
                cabeza.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
                cabeza.text = if (buscarAquiAlLlegar) DesdeAqui.buscando() else DesdeAqui.sinUbicacion()
                if (!buscarAquiAlLlegar) botones.addView(boton("Buscar dónde estoy", oro = true, icono = R.drawable.gala_ic_yo) { centrarEnMi() },
                    LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f))
            }
            r.dentro.isNotEmpty() -> {
                cabeza.text = DesdeAqui.titulo(r.dentro.size)
                tarjeta.addView(textoTarjeta(DesdeAqui.texto(), cTenue, 4f))
                val enAqui = r.dentro.mapNotNull { a -> porId[a.id]?.let { Pair(it, a.metros) } }
                tarjeta.addView(renglonParadas(enAqui.map { it.first }))
                if (verNombres) {
                    val tope = 8
                    for ((p, m) in enAqui.take(tope)) {
                        val t = DesdeAqui.distancia(m)
                        tarjeta.addView(renglonArea(p, t, "$t de ti", if (DesdeAqui.orilla(m)) cAmbar else cTenue))
                    }
                    if (enAqui.size > tope) tarjeta.addView(textoTarjeta("y " + (enAqui.size - tope) + " más", cTenue, 6f))
                }
                botones.addView(boton("Ya los gestioné", oro = true) { yaLosGestione() },
                    LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f))
            }
            r.masCercano != null -> {
                val c = r.masCercano
                cabeza.text = DesdeAqui.titulo(0)
                tarjeta.addView(textoTarjeta(DesdeAqui.nadie(porId[c.id]?.orden ?: "?", c.metros), cTenue, 4f))
                val casa = MapaRuta.casa(crudos[c.id])
                if (casa != null) botones.addView(boton("Cómo llegar", oro = true, icono = R.drawable.gala_ic_llegar) { comoLlegar(casa) },
                    LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f))
            }
            else -> {
                cabeza.text = "Listo"
                tarjeta.addView(textoTarjeta(MapaRuta.terminado(), cTenue, 4f))
                botones.addView(boton("Ver paradas", oro = false) { salirDeAqui() },
                    LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f))
            }
        }
        if (r != null) DesdeAqui.precision(aquiPrecision)?.let { tarjeta.addView(textoTarjeta(it, cAmbar, 8f)) }
        MapaRuta.fueraDeLaCuenta(sinPunto)?.let { tarjeta.addView(textoTarjeta(it, cAmbar, 8f)) }
        if (botones.childCount > 0) tarjeta.addView(botones)
        tarjeta.contentDescription = cabeza.text.toString()
        tarjeta.visibility = View.VISIBLE
        huellaAqui = huellaTarjetaAqui()
        if (animar) GalaMov.subir(tarjeta, 0L, 14f, 380L)
    }

    /** El círculo entero (y la más cercana, si no hay nadie dentro), en lo que se ve del mapa. */
    private fun encuadrarAqui() {
        val m = mapa ?: return
        val mv = mapView ?: return
        val (la, ln) = aquiDesde ?: return
        if (mv.width == 0 || mv.height == 0) {
            mv.post { encuadrarAqui() }
            return
        }
        try {
            // Los cuatro puntos cardinales del círculo (111 320 m por grado de latitud).
            val dLat = DesdeAqui.RADIO_M / 111320.0
            val dLng = DesdeAqui.RADIO_M / (111320.0 * Math.cos(Math.toRadians(la)))
            val b = LatLngBounds.Builder()
            b.include(LatLng(la + dLat, ln))
            b.include(LatLng(la - dLat, ln))
            b.include(LatLng(la, ln + dLng))
            b.include(LatLng(la, ln - dLng))
            val r = aqui
            if (r != null && r.dentro.isEmpty()) r.masCercano?.let { c ->
                MapaRuta.casa(crudos[c.id])?.let { b.include(LatLng(it.lat, it.lng)) }
            }
            m.animateCamera(CameraUpdateFactory.newLatLngBounds(b.build(), margenEncuadre()))
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.encuadrarAqui", err)
        }
    }

    // ═════════════════════════════════════════════════════════════════
    // «CERCA DE MÍ» (v473, Gala.CERCA_DE_MI) · PLAN-GALA §35
    // ═════════════════════════════════════════════════════════════════

    /**
     * Abre el mapa en «cerca» (abrir = true) o, con una carga nueva de la
     * cartera, vuelve a buscar desde el mismo punto: la lista no se mueve
     * sola al caminar, solo al abrir y al tocar «centrarme».
     */
    fun mostrarCerca(crudosLista: List<Pair<String, Map<String, Any?>>>?, abrir: Boolean) {
        if (!Gala.MAPA_RUTA || !Gala.CERCA_DE_MI) return
        if (!abrir && modo != Modo.CERCA) return
        try {
            crudosCerca = crudosLista ?: emptyList()
            if (abrir) {
                modo = Modo.CERCA
                elegida = null
                area = null
                elegidoCerca = null
                verTodosCerca = false
                cerca = null
                dondeBusque = null
                buscarAlLlegar = false
                olvidarAqui()
                tarjeta.visibility = View.GONE
                deshacer.visibility = View.GONE
                manos.removeCallbacks(quitarDeshacer)
            }
            raiz.visibility = View.VISIBLE
            visible = true
            val (t, cursiva) = Cercanos.titulo()
            titulo.text = SpannableString("$t $cursiva").apply {
                setSpan(FuenteSpanGala(Gala.serifItalica(ctx), Gala.tono(ctx, 0xFFC7D7F2)), t.length + 1, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            }
            pintarBotones()
            prepararMapa()
            if (abrir) pedirPermisoUnaVez()
            empezarUbicacion()
            if (abrir) buscarCercaAhora() else rebuscarCerca()
            pintarSinUbicacion()
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.mostrarCerca", err)
            ponerAviso(MapaRuta.falloMapa("cerca", err.message ?: err.javaClass.simpleName))
        }
    }

    /** Desde donde está ahora; si aún no se sabe, en cuanto llegue la ubicación. */
    private fun buscarCercaAhora() {
        val u = yoActual()
        if (u != null) {
            buscarCercaDesde(u.first, u.second, moverCamara = true)
            return
        }
        cerca = null
        dondeBusque = null
        buscarAlLlegar = permiso()
        pintarMapa()
        tarjetaCerca(animar = true)
        acomodar(Encuadre.NINGUNO)
    }

    private fun buscarCercaDesde(lat: Double, lng: Double, moverCamara: Boolean) {
        dondeBusque = Pair(lat, lng)
        // «Ahora» el de Hoy: el reloj fijo de las fotos o el de verdad.
        val ahora = HoyPantallaGala.relojFijo ?: System.currentTimeMillis()
        val todo = Cercanos.buscar(crudosCerca, lat, lng, ahora, java.util.TimeZone.getDefault())
        // v558 · «Ocultar datos sensibles»: sin cifra, letrero, días ni el color de su estado.
        val r = if (GalaEstado.privado(ctx)) Privado.cerca(todo) else todo
        cerca = r
        val puntos = puntosCerca()
        val abierto = puntos.firstOrNull { it.clienteId == elegidoCerca }
        if (abierto == null) elegidoCerca = null
        pintarMapa()
        if (abierto != null) tarjetaClienteCerca(abierto, animar = false) else tarjetaCerca(animar = moverCamara)
        acomodar(if (moverCamara) Encuadre.CERCA else Encuadre.NINGUNO)
    }

    /** Con la cartera nueva, desde el mismo punto; si todavía no se buscó, ahora. */
    private fun rebuscarCerca() {
        val d = dondeBusque
        if (d != null) buscarCercaDesde(d.first, d.second, moverCamara = false)
        else if (!buscarAlLlegar) buscarCercaAhora()
    }

    /** Lo que va en el mapa: los de 1 km o menos o, si no hay nadie, el más cercano. */
    private fun puntosCerca(): List<Cercanos.Cerca> {
        val r = cerca ?: return emptyList()
        return r.cerca.ifEmpty { listOfNotNull(r.masCercano) }
    }

    private fun estiloDe(t: Cercanos.Tono): Estilo = when (t) {
        Cercanos.Tono.CORRIENTE -> Estilo.CORRIENTE
        Cercanos.Tono.VENCIDO -> Estilo.VENCIDO
        Cercanos.Tono.BANCO -> Estilo.BANCO
    }

    /** El color del estado para el texto de la tarjeta (con el Sol, oscurecido por Gala.tono). */
    private fun colorDe(t: Cercanos.Tono): Int = Gala.tono(ctx, when (t) {
        Cercanos.Tono.CORRIENTE -> 0xFFFF7845
        Cercanos.Tono.VENCIDO -> 0xFFFF4D4D
        Cercanos.Tono.BANCO -> 0xFF4A9EFF
    })

    /** El color del letrero: el del estado, salvo «paga el lunes» y «al corriente», que no piden ir hoy. */
    private fun colorEtiqueta(c: Cercanos.Cerca): Int =
        if (c.tono == Cercanos.Tono.CORRIENTE && c.etiqueta != "PAGA HOY") cTenue else colorDe(c.tono)

    /** Los puntos de «cerca» y el círculo de 1 km alrededor de donde se buscó. */
    private fun pintarCerca(m: GoogleMap) {
        dondeBusque?.let { (la, ln) ->
            m.addCircle(
                CircleOptions()
                    .center(LatLng(la, ln))
                    .radius(Cercanos.RADIO_M)
                    .strokeColor(0x99B08A3E.toInt())
                    .strokeWidth(Gala.dpF(ctx, 1.5f))
                    .fillColor(0x12D9C08A)
                    .zIndex(0.2f)
            )
        }
        for (c in puntosCerca()) {
            val estilo = if (c.clienteId == elegidoCerca) Estilo.ELEGIDO else estiloDe(c.tono)
            val mk = m.addMarker(
                MarkerOptions()
                    .position(LatLng(c.lat, c.lng))
                    .icon(icono(c.orden, estilo))
                    .anchor(0.5f, 0.5f)
                    .zIndex(if (estilo == Estilo.ELEGIDO) 3f else 2f)
                    .title(c.orden + " · " + c.nombre)
            )
            mk?.tag = c.clienteId
        }
    }

    /** La tarjeta de la lista: cuántos, los 3 más cercanos y «Ver los N»; o por qué no hay lista. */
    private fun tarjetaCerca(animar: Boolean) {
        tarjeta.removeAllViews()
        val r = cerca
        val cabeza = TextView(ctx).apply {
            typeface = Gala.serif(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
            setTextColor(cTinta)
            includeFontPadding = false
        }
        tarjeta.addView(cabeza)
        when {
            r == null -> {
                cabeza.text = if (buscarAlLlegar) Cercanos.buscando() else Cercanos.sinUbicacion()
                if (!buscarAlLlegar) {
                    val botones = filaDeBotones()
                    botones.addView(boton("Buscar dónde estoy", oro = true, icono = R.drawable.gala_ic_yo) { centrarEnMi() },
                        LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f))
                    tarjeta.addView(botones)
                }
            }
            r.cerca.isNotEmpty() -> {
                cabeza.text = Cercanos.cuantos(r.cerca.size, r.dentro)
                val lista = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
                for (c in if (verTodosCerca) r.cerca else r.cerca.take(3)) lista.addView(renglonCerca(c))
                val lp = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    topMargin = Gala.dp(ctx, 6f)
                }
                if (verTodosCerca && r.cerca.size > 3) {
                    // La lista completa con su propio scroll: tope del 40 % de la pantalla, para que el mapa se siga viendo.
                    val tope = maxOf(Gala.dp(ctx, 200f), (raiz.height * 0.4f).toInt())
                    tarjeta.addView(ScrollTope(ctx, tope).apply { addView(lista) }, lp)
                } else tarjeta.addView(lista, lp)
                if (r.cerca.size > 3) tarjeta.addView(enlace(Cercanos.verTodos(r.cerca.size, verTodosCerca)) { alternarTodosCerca() })
            }
            r.masCercano != null -> {
                cabeza.text = Cercanos.nadie()
                tarjeta.addView(textoTarjeta(Cercanos.masCercano(r.masCercano), cTenue, 4f))
                tarjeta.addView(renglonCerca(r.masCercano))
            }
            else -> cabeza.text = Cercanos.sinPuntos()
        }
        tarjeta.contentDescription = cabeza.text.toString()
        tarjeta.visibility = View.VISIBLE
        if (animar) GalaMov.subir(tarjeta, 0L, 14f, 380L)
    }

    /** Un ScrollView con alto tope: la lista completa de «cerca» no tapa el mapa entero. */
    private class ScrollTope(ctx: Context, private val tope: Int) : ScrollView(ctx) {
        override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
            super.onMeasure(widthMeasureSpec, MeasureSpec.makeMeasureSpec(tope, MeasureSpec.AT_MOST))
        }
    }

    /** «Ver los 18» / «Ocultar»: texto que se toca, 48 dp de alto. */
    private fun enlace(texto: String, alTocar: () -> Unit): TextView = TextView(ctx).apply {
        text = texto
        typeface = Gala.sansSemi(ctx)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
        setTextColor(cOroBrillo)
        gravity = Gravity.CENTER_VERTICAL
        minHeight = Gala.dp(ctx, 48f)
        stateListAnimator = android.animation.AnimatorInflater.loadStateListAnimator(ctx, R.animator.gala_toque)
        isClickable = true
        isFocusable = true
        setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            alTocar()
        }
    }

    /** «1 · Nombre … a 120 m · $250 / VENCIDO»: el número, el nombre, la distancia y la cifra con su letrero. */
    private fun renglonCerca(c: Cercanos.Cerca): View {
        val renglon = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            minimumHeight = Gala.dp(ctx, 48f)
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            contentDescription = c.orden + ": " + c.nombre + ", " + Cercanos.distancia(c.metros) + ". " +
                (if (c.monto.isEmpty()) "" else c.monto + ", ") + (if (c.etiqueta.isEmpty()) "" else c.etiqueta + ". ") + "Toca para ver su tarjeta."
            stateListAnimator = android.animation.AnimatorInflater.loadStateListAnimator(ctx, R.animator.gala_toque)
            isClickable = true
            isFocusable = true
            setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                elegirCerca(c.clienteId)
            }
        }
        renglon.addView(TextView(ctx).apply {
            text = c.orden
            typeface = Gala.mono(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            setTextColor(colorDe(c.tono))
            minWidth = Gala.dp(ctx, 26f)
        })
        renglon.addView(TextView(ctx).apply {
            text = c.nombre
            typeface = Gala.sansMedia(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f)
            setTextColor(cTinta)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        renglon.addView(TextView(ctx).apply {
            text = Cercanos.distancia(c.metros)
            typeface = Gala.mono(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            setTextColor(cTenue)
            setPadding(Gala.dp(ctx, 8f), 0, 0, 0)
        })
        val cifra = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.END
            minimumWidth = Gala.dp(ctx, 70f)
            setPadding(Gala.dp(ctx, 10f), 0, 0, 0)
        }
        if (c.monto.isNotEmpty()) cifra.addView(TextView(ctx).apply {
            text = c.monto
            typeface = Gala.sansSemi(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            setTextColor(cTinta)
            gravity = Gravity.END
        })
        cifra.addView(TextView(ctx).apply {
            text = c.etiqueta
            typeface = Gala.mono(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f)
            setTextColor(colorEtiqueta(c))
            gravity = Gravity.END
            maxLines = 1
        })
        // v558 · Sin letrero (Privado.cerca), la distancia queda a la orilla.
        if (c.etiqueta.isNotEmpty()) renglon.addView(cifra)
        return renglon
    }

    /** Abre o cierra la lista completa; lo que se ve del mapa cambia, así que se vuelve a encuadrar. */
    private fun alternarTodosCerca() {
        if (cerca == null) return
        verTodosCerca = !verTodosCerca
        tarjetaCerca(animar = false)
        acomodar(Encuadre.CERCA)
    }

    private fun elegirCerca(id: String) {
        val c = puntosCerca().firstOrNull { it.clienteId == id } ?: return
        elegidoCerca = id
        pintarMapa()
        tarjetaClienteCerca(c, animar = true)
        acomodar(Encuadre.NINGUNO)
    }

    private fun cerrarClienteCerca() {
        if (elegidoCerca == null) return
        elegidoCerca = null
        pintarMapa()
        tarjetaCerca(animar = false)
        acomodar(Encuadre.NINGUNO)
    }

    /** La tarjeta del cliente: el renglón de la ruta (con WhatsApp), «Cómo llegar» y «Ficha». */
    private fun tarjetaClienteCerca(c: Cercanos.Cerca, animar: Boolean) {
        tarjeta.removeAllViews()
        val aro = colorDe(c.tono)
        val fondo = color(R.color.gala_fondo)
        val v = act.layoutInflater.inflate(R.layout.hy_gala_parada, tarjeta, false)
        v.findViewById<TextView>(R.id.hgpNodo).apply {
            text = c.orden
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(fondo)
                setStroke(Gala.dp(ctx, 2f), aro)
            }
        }
        v.findViewById<TextView>(R.id.hgpNombre).text = c.nombre
        v.findViewById<TextView>(R.id.hgpMonto).apply {
            // Sin cifra, el letrero va en su lugar («RUTA», «sin cifra»).
            text = c.monto.ifEmpty { c.etiqueta }
            setTextColor(if (c.monto.isEmpty()) colorEtiqueta(c) else cTinta)
            visibility = if (text.isEmpty()) View.GONE else View.VISIBLE
        }
        v.findViewById<TextView>(R.id.hgpNumero).text = c.numero
        v.findViewById<TextView>(R.id.hgpMeta).text = Cercanos.distancia(c.metros) + " · " + c.meta
        v.findViewById<TextView>(R.id.hgpMontoRotulo).apply {
            text = c.etiqueta
            setTextColor(colorEtiqueta(c))
            visibility = if (c.monto.isEmpty()) View.GONE else View.VISIBLE
        }
        v.findViewById<View>(R.id.hgpMarca).visibility = View.GONE
        v.contentDescription = c.nombre + ", número " + c.numero + ". " + Cercanos.distancia(c.metros) + ", " + c.meta + ". " +
            (if (c.monto.isEmpty()) "" else c.monto + ", ") + (if (c.etiqueta.isEmpty()) "" else c.etiqueta + ". ") + "Toca para abrir su ficha."
        v.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            act.fichaGala(c.clienteId)
        }
        if (Gala.WHATSAPP_EN_HOY) {
            val whats = v.findViewById<View>(R.id.hgpWhats)
            whats.visibility = View.VISIBLE
            GalaWhatsApp.vestir(whats, v.findViewById(R.id.hgpWhatsIcono), c.telefono.any { it.isDigit() }, c.nombre) {
                GalaWhatsApp.abrir(act, c.telefono, c.clienteId)
            }
        }
        tarjeta.addView(v, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        val botones = filaDeBotones()
        botones.addView(boton("Cómo llegar", oro = true, icono = R.drawable.gala_ic_llegar) {
            comoLlegar(MapaRuta.Punto(c.lat, c.lng))
        }, LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f).apply { marginEnd = Gala.dp(ctx, 10f) })
        botones.addView(boton("Ficha", oro = false) { act.fichaGala(c.clienteId) },
            LinearLayout.LayoutParams(0, Gala.dp(ctx, 48f), 1f))
        tarjeta.addView(botones)
        tarjeta.contentDescription = c.nombre
        tarjeta.visibility = View.VISIBLE
        if (animar) GalaMov.subir(tarjeta, 0L, 14f, 380L)
    }

    /** Que quepan donde buscó y los puntos, en lo que se ve del mapa. */
    private fun encuadrarCerca() {
        val m = mapa ?: return
        val mv = mapView ?: return
        val d = dondeBusque ?: return
        if (mv.width == 0 || mv.height == 0) {
            mv.post { encuadrarCerca() }
            return
        }
        try {
            val puntos = puntosCerca()
            if (puntos.isEmpty()) {
                m.animateCamera(CameraUpdateFactory.newLatLngZoom(LatLng(d.first, d.second), 15f))
                return
            }
            val b = LatLngBounds.Builder()
            b.include(LatLng(d.first, d.second))
            for (c in puntos) b.include(LatLng(c.lat, c.lng))
            m.animateCamera(CameraUpdateFactory.newLatLngBounds(b.build(), margenEncuadre()))
        } catch (err: Throwable) {
            Traza.anota("HoyRutaMapa.encuadrarCerca", err)
        }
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
        if (modo == Modo.CERCA) {
            // En «cerca», centrarse es volver a buscar desde donde está ahora (PLAN-GALA §35).
            if (u != null) buscarCercaDesde(u.first, u.second, moverCamara = true)
            else {
                buscarAlLlegar = true
                ponerNota(Cercanos.buscando())
                nota.setTextColor(cTenue)
                tarjetaCerca(animar = false)
            }
            return
        }
        if (modo == Modo.AQUI) {
            // En «Desde aquí», centrarse es volver a contar desde donde está ahora y encuadrar el círculo.
            if (u != null) calcularAqui(moverCamara = true, forzar = true)
            else {
                buscarAquiAlLlegar = true
                ponerNota(DesdeAqui.buscando())
                nota.setTextColor(cTenue)
                tarjetaAqui(animar = false)
            }
            return
        }
        if (u != null) centrarEn(u.first, u.second)
        else {
            centrarAlLlegar = true
            nota.text = "Buscando dónde estás…"
            nota.setTextColor(cTenue)
            nota.visibility = View.VISIBLE
        }
    }
}
