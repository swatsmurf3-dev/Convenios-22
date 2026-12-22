package mx.controla.convau

import android.animation.ValueAnimator
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Paint
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.text.SpannableString
import android.text.Spanned
import android.text.StaticLayout
import android.text.TextPaint
import android.text.style.AbsoluteSizeSpan
import android.text.style.ForegroundColorSpan
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.LayoutInflater
import android.view.View
import android.view.animation.LinearInterpolator
import android.view.animation.PathInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.core.widget.NestedScrollView
import java.util.Calendar

/**
 * ═══════════════════════════════════════════════════════════════════
 * HOY EN GALA (v434) — lo que pinta HoySheet con Gala.HOY
 * ═══════════════════════════════════════════════════════════════════
 *
 * Los tableros «App-Hoy», «App-Zona» y «App-Ruta» del lienzo, en la MISMA
 * Activity: HoySheet sigue siendo la pantalla (abrir, repintar, buzón de
 * datos, yaEstaAbierta, cierre, atrás) y le pasa aquí lo que llega. Con el
 * interruptor apagado esta clase ni se crea. Ver PLAN-GALA.md §6.
 *
 * TRES NIVELES (estado de presentación, CLAUDE.md §1, como la zona
 * abierta del tablero de antes): TABLERO → ZONA y TABLERO → RUTA. Se
 * guarda la CLAVE de la zona, no su posición: si Firebase reordena
 * mientras el gestor está dentro, sigue en la misma; si la zona se vacía,
 * se vuelve al tablero en vez de dejar una pantalla en blanco.
 *
 * QUIÉN DECIDE QUÉ:
 *   · El día (quién toca hoy, cobrados, vencidos): HoyContrato, el de
 *     siempre, que llega como JSON.
 *   · Qué se enseña (la cifra grande, la tarjeta, las zonas y su orden,
 *     las pestañas de la zona, las paradas, los textos): HoyGala (puro,
 *     con JUnit).
 *   · Aquí: qué nivel se ve, dibujo, movimiento y a quién se le avisa
 *     (HoySheet abre la ficha, marca, abre Clientes o Mensajes).
 *
 * MOVIMIENTO. Las entradas del lienzo solo al abrir (o al entrar a un
 * nivel): la cifra cuenta de 0 a N, el anillo se traza, las barras
 * crecen y los renglones suben en cascada. Los repintados de Firebase
 * cambian las cifras en su sitio, sin volver a animar. El brillo de la
 * tarjeta y el halo del punto de conexión solo corren con la pantalla al
 * frente (onResume/onPause). Con las animaciones del teléfono apagadas,
 * Android pone las duraciones en cero solo.
 */
class HoyPantallaGala(private val act: HoySheet) {

    companion object {
        /** Solo las fotos de Paparazzi lo fijan: la hora del saludo. */
        @Volatile @JvmStatic var relojFijo: Long? = null

        /** Renglones que entran en cascada; los demás aparecen ya puestos. */
        private const val EN_CASCADA = 8

        /**
         * v462 · Cuántos clientes enseña una zona de una vez (Gala.ZONA_EN_PARTES);
         * «Ver más» suma otros tantos. Var solo para que las fotos lo bajen.
         */
        @Volatile @JvmStatic var topeZona = 40

        /** v462 · Solo las fotos de Paparazzi lo fijan: Hoy por contacto se calcula en el hilo de la pantalla. */
        @Volatile @JvmStatic var sincrono = false

        /**
         * v462 · El último Hoy por contacto pintado (de cualquier pantalla de
         * Hoy en este proceso): la siguiente lo enseña de una vez mientras
         * calcula el nuevo en segundo plano. Solo si es del mismo gestor y día.
         */
        @Volatile @JvmStatic var ultimoContacto: Triple<String, String, HoyGala.Dia>? = null

        /** v462 · Un solo hilo para Hoy por contacto: un cálculo a la vez, en orden. */
        private val trabajo: java.util.concurrent.ExecutorService = java.util.concurrent.Executors.newSingleThreadExecutor { r ->
            Thread(r, "hoy-contacto").apply { isDaemon = true }
        }
    }

    private enum class Nivel { TABLERO, ZONA, RUTA, CERCA }

    private val ctx: Context = act
    private val inflador = LayoutInflater.from(act)

    // ── VISTAS ───────────────────────────────────────────────────────
    private val raiz = act.findViewById<FrameLayout>(R.id.hygRaiz)
    private val tablero = act.findViewById<NestedScrollView>(R.id.hygTablero)
    private val vistaZona = act.findViewById<NestedScrollView>(R.id.hygZona)
    private val vistaRuta = act.findViewById<NestedScrollView>(R.id.hygRuta)

    private val cabecera = act.findViewById<View>(R.id.hygCabecera)
    private val gestor = act.findViewById<TextView>(R.id.hygGestor)
    private val saludo = act.findViewById<TextView>(R.id.hygSaludo)
    private val conexionPunto = act.findViewById<View>(R.id.hygConexionPunto)
    private val conexionHalo = act.findViewById<View>(R.id.hygConexionHalo)
    private val conexion = act.findViewById<TextView>(R.id.hygConexion)
    private val campana = act.findViewById<FrameLayout>(R.id.hygCampana)
    private val campanaCuenta = act.findViewById<TextView>(R.id.hygCampanaCuenta)

    private val fecha = act.findViewById<TextView>(R.id.hygFecha)
    private val titulo = act.findViewById<TextView>(R.id.hygTitulo)
    private val cifraFila = act.findViewById<LinearLayout>(R.id.hygCifraFila)
    private val cifra = act.findViewById<TextView>(R.id.hygCifra)
    private val unidad = act.findViewById<TextView>(R.id.hygUnidad)
    private val detalle = act.findViewById<TextView>(R.id.hygDetalle)
    /** v463 · «Entrar con tu contraseña», debajo del aviso sin sesión nativa. */
    private val sesionBoton = act.findViewById<TextView>(R.id.hygSesion)
    /** v535 · «Versión nueva v535 lista · Actualizar» (ActualizarApp, Gala.ACTUALIZAR). */
    private val actualizarBoton = act.findViewById<TextView>(R.id.hygActualizar)

    private val tarjeta = act.findViewById<FrameLayout>(R.id.hygTarjeta)
    private val brillo = act.findViewById<View>(R.id.hygBrillo)
    private val anilloMarco = act.findViewById<View>(R.id.hygAnilloMarco)
    private val anillo = act.findViewById<AnilloDiaGala>(R.id.hygAnillo)
    private val anilloCifra = act.findViewById<TextView>(R.id.hygAnilloCifra)
    private val anilloDe = act.findViewById<TextView>(R.id.hygAnilloDe)
    private val renglones = act.findViewById<LinearLayout>(R.id.hygRenglones)

    // v479 · «Para escribir hoy» (Gala.ESCRIBIR_MANANA).
    private val escribir = act.findViewById<View>(R.id.hygEscribir)
    private val escribirCirculo = act.findViewById<View>(R.id.hygEscribirCirculo)
    private val escribirIcono = act.findViewById<ImageView>(R.id.hygEscribirIcono)
    private val escribirTitulo = act.findViewById<TextView>(R.id.hygEscribirTitulo)
    private val escribirSub = act.findViewById<TextView>(R.id.hygEscribirSub)
    private val escribirCifra = act.findViewById<TextView>(R.id.hygEscribirCifra)
    private val escribirDe = act.findViewById<TextView>(R.id.hygEscribirDe)
    private val escribirFlecha = act.findViewById<ImageView>(R.id.hygEscribirFlecha)

    private val atajos = act.findViewById<LinearLayout>(R.id.hygAtajos)
    private val atajoRuta = act.findViewById<View>(R.id.hygAtajoRuta)
    private val atajoCerca = act.findViewById<View>(R.id.hygAtajoCerca)
    private val atajoNuevo = act.findViewById<View>(R.id.hygAtajoNuevo)
    private val atajoEscribir = act.findViewById<View>(R.id.hygAtajoEscribir)
    private val atajoBuscar = act.findViewById<View>(R.id.hygAtajoBuscar)

    private val zonasCabeza = act.findViewById<View>(R.id.hygZonasCabeza)
    private val zonasCuenta = act.findViewById<TextView>(R.id.hygZonasCuenta)
    private val zonasTitulo = act.findViewById<TextView>(R.id.hygZonasTitulo)
    private val zonas = act.findViewById<LinearLayout>(R.id.hygZonas)

    private val zonaChip = act.findViewById<TextView>(R.id.hygZonaChip)
    private val zonaPunto = act.findViewById<View>(R.id.hygZonaPunto)
    private val zonaRotulo = act.findViewById<TextView>(R.id.hygZonaRotulo)
    private val zonaNombre = act.findViewById<TextView>(R.id.hygZonaNombre)
    private val zonaCifra = act.findViewById<TextView>(R.id.hygZonaCifra)
    private val zonaCifraRotulo = act.findViewById<TextView>(R.id.hygZonaCifraRotulo)
    private val zonaSelector = act.findViewById<View>(R.id.hygZonaSelector)
    private val zonaIndicador = act.findViewById<View>(R.id.hygZonaIndicador)
    private val zonaTabVisitar = act.findViewById<TextView>(R.id.hygZonaTabVisitar)
    private val zonaTabCobrados = act.findViewById<TextView>(R.id.hygZonaTabCobrados)
    private val zonaLista = act.findViewById<LinearLayout>(R.id.hygZonaLista)
    private val zonaVacio = act.findViewById<View>(R.id.hygZonaVacio)
    private val zonaVacioTitulo = act.findViewById<TextView>(R.id.hygZonaVacioTitulo)
    private val zonaVacioTexto = act.findViewById<TextView>(R.id.hygZonaVacioTexto)

    private val rutaTitulo = act.findViewById<TextView>(R.id.hygRutaTitulo)
    private val rutaCifras = act.findViewById<LinearLayout>(R.id.hygRutaCifras)
    private val rutaParadas = act.findViewById<LinearLayout>(R.id.hygRutaParadas)

    /** v454 · Las marcas de hoy en la zona y en la ruta (Gala.MARCAS_EN_HOY). */
    private val marcas = HoyMarcas(act)

    /** v470 · La ruta en el mapa y «Dónde pararme» (Gala.MAPA_RUTA, Angel y, desde la v476, García). */
    private val mapaRuta = HoyRutaMapa(
        act,
        alVolver = { irATablero() },
        alElegirLista = { elegirVistaRuta("lista") },
        fila = { p -> filaParada(p, primera = true, ultima = true) },
        // v558 · Con «Ocultar datos sensibles», ninguna va apagada: eso dice que ya le escribió.
        marcada = { p -> !GalaEstado.privado(act) && marcas.linea(p.clienteId, p.telefono) != null },
    )
    private val cajaVistaLista = act.findViewById<FrameLayout>(R.id.hygRutaVistaLista)
    private val cajaVistaMapa = act.findViewById<FrameLayout>(R.id.hygRutaVistaMapa)
    private var selectorLista: SelectorRuta? = null
    private var selectorMapa: SelectorRuta? = null
    /** v470 · «lista» o «mapa» en la ruta (estado de presentación, se recuerda). */
    private var vistaRutaElegida = GalaEstado.vistaRuta(act)

    // ── COLORES ──────────────────────────────────────────────────────
    private fun color(id: Int) = ContextCompat.getColor(ctx, id)
    private val cTinta = color(R.color.gala_tinta)
    private val cTenue = color(R.color.gala_tenue)
    private val cApagado = color(R.color.gala_apagado)
    private val cSecundario = color(R.color.gala_secundario)
    private val cOro = color(R.color.gala_oro)
    private val cSobreOro = color(R.color.gala_sobre_oro)
    private val cSalvia = color(R.color.gala_salvia)
    private val cAmbar = color(R.color.gala_ambar)
    private val cRosa = color(R.color.gala_rosa)
    private val cAcero = color(R.color.gala_acero)
    private val cFondo = color(R.color.gala_fondo)

    // ── ESTADO ───────────────────────────────────────────────────────
    private var dia: HoyGala.Dia? = null
    /** v558 · El mismo día antes de Privado.dia: lo que se vuelve a pintar si se apaga la opción. */
    private var diaEntero: HoyGala.Dia? = null
    /** v558 · «Ocultar datos sensibles» (Gala.PRIVACIDAD), como estaba en lo último que se pintó. */
    private var privado = GalaEstado.privado(act)
    private var nivel = Nivel.TABLERO
    private var zonaClave: String? = null
    private var verCobrados = false
    private var primeraPintura = true
    private var pendientes = 0
    private var sinConexionJs = false
    private var conectadoPintado: Boolean? = null
    private var alFrente = false
    /** El oro del selector va de camino: el ajuste por medida no lo pisa. */
    private var deslizando = false

    private var contador: ValueAnimator? = null
    private var animBrillo: ValueAnimator? = null
    private var animHalo: ValueAnimator? = null
    private val oyenteConexion: () -> Unit = { act.runOnUiThread { pintarConexion() } }
    /** v535 · ActualizarApp avisa (en el hilo principal) que cambió lo de la versión nueva. */
    private val oyenteActualizar: () -> Unit = { pintarActualizar() }

    /** v462 · Cuántos clientes enseña la pestaña abierta de la zona (Gala.ZONA_EN_PARTES). */
    private var zonaMostrados = topeZona
    /** v462 · Cada cálculo de Hoy por contacto lleva su número: solo el último se pinta. */
    @Volatile private var generacion = 0
    @Volatile private var destruida = false
    /** v462 · Hoy enseña el aviso de que falta la cartera nativa: cuando llegue, se repinta solo. */
    private var esperandoCartera = false
    /** v462 · Protege la caché de clientes de Hoy por contacto (la usa también el hilo de fondo). */
    private val candado = Any()

    /** v455 · Lo último que llegó a pintar(): al volver se rearma (Hoy por contacto). */
    private var ultimoPintar: List<String>? = null
    /** v455 · Los clientes de Hoy por contacto, de la cartera cruda (por identidad). */
    private var crudosContacto: Any? = null
    private var clientesContacto: List<HoyContacto.Cli> = emptyList()

    /** La cartera cruda de la última búsqueda de fichas (por identidad). */
    private var crudosVistos: Any? = null
    private var fichas: Map<String, HoyGala.Ficha> = emptyMap()

    // ═════════════════════════════════════════════════════════════════
    // MONTAJE
    // ═════════════════════════════════════════════════════════════════

    fun montar() {
        try {
            act.window.statusBarColor = cFondo
            act.window.navigationBarColor = cFondo
            Gala.barrasDelSistema(act)
        } catch (err: Throwable) {
            Traza.anota("HoyPantallaGala.barras", err)
        }
        raiz.background = GalaFondo(ctx)

        // El gestor: un anillo de oro con su inicial (lienzo: 150°, #2A251C → #121110).
        gestor.background = GradientDrawable(
            GradientDrawable.Orientation.TL_BR, intArrayOf(Gala.tono(ctx, 0xFF2A251C), Gala.tono(ctx, 0xFF121110))
        ).apply {
            shape = GradientDrawable.OVAL
            setStroke(Gala.dp(ctx, 1f), Gala.tono(ctx, 0x99D9C08A))
        }

        campana.background = GalaPiezas.vidrio(ctx, 24f, Gala.tono(ctx, 0x0DFFFFFF), Gala.tono(ctx, 0x1AFFFFFF))
        campana.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            CampanaNav.tocar(act)
        }
        // La insignia de oro con su aro del color del fondo (lo separa de la campana).
        campanaCuenta.background = GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(color(R.color.gala_oro_boton_arriba), color(R.color.gala_oro_boton_abajo))
        ).apply {
            cornerRadius = Gala.dpF(ctx, 13f)
            setStroke(Gala.dp(ctx, 3f), cFondo)
        }

        // La tarjeta de avance y su brillo (se recorta a la forma de la tarjeta).
        tarjeta.background = GalaPiezas.vidrio(ctx, 26f, Gala.tono(ctx, 0x0BFFFFFF), Gala.tono(ctx, 0x17FFFFFF), conToque = false)
        tarjeta.clipToOutline = true
        brillo.background = GradientDrawable(
            GradientDrawable.Orientation.LEFT_RIGHT, intArrayOf(Gala.tono(ctx, 0x00FFFFFF), Gala.tono(ctx, 0x17FFF0D2), Gala.tono(ctx, 0x00FFFFFF))
        )
        brillo.rotation = 20f
        // 2 dp en el XML × 80 = 160 dp: más alto que la tarjeta, ya inclinado.
        brillo.scaleY = 80f

        // v479 · «Para escribir hoy»: el velo fucsia, el separador en su círculo; abre Clientes con el filtro.
        escribir.background = GalaEscribir.fondoVelo(ctx, 20f)
        escribirCirculo.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setStroke(Gala.dp(ctx, 1f), GalaEscribir.borde(ctx))
        }
        escribirIcono.setColorFilter(GalaEscribir.fucsia(ctx))
        escribirCifra.setTextColor(GalaEscribir.fucsia(ctx))
        escribirFlecha.setColorFilter(color(R.color.gala_tenue))
        escribir.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            CarteraGala.filtroAlAbrir = ClientesGala.Filtro.ESCRIBIR_HOY
            act.irAPestanaGala(R.id.shTabCartera)
        }

        montarAtajo(atajoRuta, R.drawable.gala_ic_mapa, "Ruta") { abrirRuta() }
        // v473 · «Cerca de mí»: el ícono de «centrarme», el de dónde estás.
        montarAtajo(atajoCerca, R.drawable.gala_ic_yo, "Cerca") { abrirCerca() }
        atajoCerca.contentDescription = "Cerca de mí: los clientes de tu cartera a menos de 1 kilómetro"
        montarAtajo(atajoNuevo, R.drawable.gala_ic_nuevo_cliente, "Nuevo") { act.nuevoClienteGala() }
        montarAtajo(atajoEscribir, R.drawable.gala_ic_mensaje, "Escribir") { act.irAPestanaGala(R.id.shTabMensajes) }
        montarAtajo(atajoBuscar, R.drawable.gala_ic_buscar, "Buscar") {
            // Clientes abre con el buscador listo (lo lee CarteraGala.alVolver).
            CarteraGala.buscarAlAbrir = true
            act.irAPestanaGala(R.id.shTabCartera)
        }
        atajoRuta.findViewById<TextView>(R.id.hgaCuenta).background = GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, 10f)
            setColor(Gala.tono(ctx, 0xFF1A1813))
            setStroke(Gala.dp(ctx, 1f), Gala.tono(ctx, 0x80D9C08A))
        }

        // La zona.
        val volver = { v: View ->
            v.background = GalaPiezas.vidrio(ctx, 24f, Gala.tono(ctx, 0x0DFFFFFF), Gala.tono(ctx, 0x1AFFFFFF))
            v.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                irATablero()
            }
        }
        volver(act.findViewById(R.id.hygZonaVolver))
        volver(act.findViewById(R.id.hygRutaVolver))
        // v470 · La ruta en el mapa (Gala.MAPA_RUTA): su volver, su «Lista | Mapa» y el mapa.
        if (Gala.MAPA_RUTA) {
            volver(act.findViewById(R.id.hygRutaMapaVolver))
            mapaRuta.montar()
            selectorLista = SelectorRuta(cajaVistaLista)
            selectorMapa = SelectorRuta(act.findViewById(R.id.hygRutaVistaMapa))
        }
        zonaChip.background = GalaPiezas.vidrio(ctx, 16f, Gala.tono(ctx, 0x0DFFFFFF), Gala.tono(ctx, 0x1AFFFFFF), conToque = false)
        ContextCompat.getDrawable(ctx, R.drawable.gala_ic_hoy)?.mutate()?.let { d ->
            val lado = Gala.dp(ctx, 14f)
            d.setBounds(0, 0, lado, lado)
            d.setTint(cOro)
            zonaChip.setCompoundDrawablesRelative(d, null, null, null)
        }
        zonaSelector.background = GalaPiezas.vidrio(ctx, 22f, Gala.tono(ctx, 0x0BFFFFFF), Gala.tono(ctx, 0x17FFFFFF), conToque = false)
        zonaIndicador.background = GalaPiezas.oro(ctx, 17f)
        zonaIndicador.elevation = Gala.dpF(ctx, 6f)
        sombraDeOro(zonaIndicador)
        zonaTabVisitar.setOnClickListener { elegirPestana(cobrados = false) }
        zonaTabCobrados.setOnClickListener { elegirPestana(cobrados = true) }
        // El indicador se coloca cuando ya mide (en la primera pasada aún no).
        zonaIndicador.addOnLayoutChangeListener { v, _, _, _, _, _, _, _, _ ->
            if (!deslizando) v.translationX = if (verCobrados) v.width.toFloat() else 0f
        }
        zonaVacio.background = GalaPiezas.vidrio(ctx, 24f, Gala.tono(ctx, 0x08FFFFFF), Gala.tono(ctx, 0x2EFFFFFF), conToque = false, punteado = true)

        rutaCifras.background = GalaPiezas.vidrio(ctx, 22f, Gala.tono(ctx, 0x0BFFFFFF), Gala.tono(ctx, 0x17FFFFFF), conToque = false)

        // v463 · El botón del aviso: abre la sesión nativa sin cambiar de gestor.
        sesionBoton.background = GalaPiezas.vidrio(ctx, 26f, Gala.tono(ctx, 0x0BFFFFFF), Gala.tono(ctx, 0x2EFFFFFF))
        sesionBoton.setTextColor(cOro)
        sesionBoton.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            abrirSesion()
        }

        // v535 · El renglón de la versión nueva: al tocarlo, Android la instala encima.
        actualizarBoton.background = GalaPiezas.vidrio(ctx, 26f, Gala.tono(ctx, 0x0BFFFFFF), Gala.tono(ctx, 0x2EFFFFFF))
        actualizarBoton.setTextColor(cOro)
        actualizarBoton.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            ActualizarApp.tocar(act)
        }

        // v462 · Si Hoy enseña que falta la cartera nativa, se rearma solo en
        // cuanto llega. Débil: el puente vive más que esta pantalla (no hay
        // cómo soltar un oyente; la siguiente pantalla de Hoy lo reemplaza).
        val yo = java.lang.ref.WeakReference(this)
        FirebaseNativeBridge.alCambiarNodo("clientes", "hoyGala") {
            val p = yo.get() ?: return@alCambiarNodo
            p.act.runOnUiThread { p.alLlegarCartera() }
        }
        // v465 · Un intento de otro teléfono del gestor cambia a quién puedes
        // contactar: por contacto, Hoy se rearma (en su hilo, v462).
        if (Gala.INTENTOS_COMPARTIDOS) FirebaseNativeBridge.alCambiarNodo(ContactoCompartido.NODO, "hoyGala") {
            val p = yo.get() ?: return@alCambiarNodo
            p.act.runOnUiThread { p.alCambiarIntentos() }
        }
    }

    /** v465 · Llegaron intentos (de otro teléfono o de este). Detrás de otra pantalla no: al volver se rearma igual. */
    private fun alCambiarIntentos() {
        if (destruida || !alFrente || !Gala.HOY_CONTACTO || dia?.contacto != true) return
        ultimoPintar?.let { pintar(it[0], it[1], it[2], it[3]) }
    }

    /**
     * v463 · «Entrar con tu contraseña» (SesionDialogo): abre la sesión nativa
     * del gestor activo. Al quedar abierta, Hoy se rearma: ya no ofrece el
     * botón y espera la cartera, que llega con las escuchas nuevas.
     */
    private fun abrirSesion() {
        SesionDialogo.abrir(act, idGestor(), nombreGestor()) {
            if (!destruida) ultimoPintar?.let { pintar(it[0], it[1], it[2], it[3]) }
        }
    }

    /** v462 · Llegó (o cambió) la cartera nativa: si Hoy la estaba esperando, se rearma. */
    private fun alLlegarCartera() {
        if (!esperandoCartera || destruida) return
        ultimoPintar?.let { pintar(it[0], it[1], it[2], it[3]) }
    }

    private fun montarAtajo(v: View, icono: Int, rotulo: String, alTocar: () -> Unit) {
        v.findViewById<View>(R.id.hgaBoton).background = GalaPiezas.vidrio(ctx, 22f, Gala.tono(ctx, 0x0BFFFFFF), Gala.tono(ctx, 0x17FFFFFF))
        v.findViewById<ImageView>(R.id.hgaIcono).setImageResource(icono)
        v.findViewById<TextView>(R.id.hgaRotulo).text = rotulo
        v.contentDescription = rotulo
        v.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            alTocar()
        }
    }

    /** La sombra dorada de lo que es de oro (el lienzo: 0 8px 18px oro al 22 %). Desde la API 28. */
    private fun sombraDeOro(v: View) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            v.outlineSpotShadowColor = cOro
            v.outlineAmbientShadowColor = cOro
        }
    }

    // ═════════════════════════════════════════════════════════════════
    // LO QUE LLEGA DE HOYSHEET
    // ═════════════════════════════════════════════════════════════════

    private fun leer(json: String): Any? = try { JsonPuro.leer(json) } catch (_: Throwable) { null }

    /** La ficha de la cartera nativa: el número de cliente y el nombre sin el orden de la ruta. */
    private fun ficha(id: String): HoyGala.Ficha? {
        val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return null
        if (crudos !== crudosVistos) {
            val m = HashMap<String, HoyGala.Ficha>(crudos.size * 2)
            for ((k, v) in crudos) m[k] = HoyGala.Ficha(v["nombre"], v["numCliente"])
            fichas = m
            crudosVistos = crudos
            // Un tono por zona, el mismo que en Clientes (ver GalaJoyas.registrarCrudos).
            GalaJoyas.registrarCrudos(crudos)
        }
        return fichas[id]
    }

    fun pintar(cabeceraJson: String, seccionesJson: String, vacioJson: String, rutaJson: String) {
        ultimoPintar = listOf(cabeceraJson, seccionesJson, vacioJson, rutaJson)
        // v462 · Un cálculo de fondo que siga en curso ya no vale: lo que pinte este pintar() manda.
        val gen = ++generacion
        val base = try {
            HoyGala.armar(
                leer(cabeceraJson), leer(seccionesJson),
                if (vacioJson.isBlank()) null else leer(vacioJson), leer(rutaJson)
            ) { ficha(it) }
        } catch (err: Throwable) {
            mostrarFallo(err)
            return
        }
        if (!Gala.HOY_CONTACTO) {
            mostrar(base)
            return
        }
        // v462 · Sin la cartera nativa (sin sesión nativa: el WebView sigue y la
        // cartera no llega a Kotlin) no se sabe a quién puedes contactar. Antes
        // salía «Hoy puedes contactar a» solo con las paradas de la ruta (García,
        // Honor X8: 25 contra 1049 en su otro teléfono). Ahora sale el día por
        // cobro, que sí llega, con la causa y qué hacer.
        val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo()
        if (crudos == null) {
            esperandoCartera = true
            val sesion = try { FirebaseNativeBridge.haySesionNativa() } catch (_: Throwable) { false }
            // v463 · Sin sesión, con el botón para abrirla aquí mismo (Gala.SESION_DESDE_HOY).
            val conBoton = !sesion && Gala.SESION_DESDE_HOY
            mostrar(base.copy(aviso = HoyContacto.avisoSinCartera(sesion, conBoton),
                avisoBoton = if (conBoton) SesionDesdeHoy.BOTON else null))
            return
        }
        esperandoCartera = false
        pintarContacto(base, crudos, gen)
    }

    /** Nunca en silencio (CLAUDE.md §8): se dice en la pantalla. */
    private fun mostrarFallo(err: Throwable) {
        Traza.anota("HoyPantallaGala.armar", err)
        titulo.text = "No se pudo pintar el día"
        detalle.text = "Falló al armar Hoy (" + (err.message ?: err.javaClass.simpleName) + "). Sal de la pantalla y vuelve a entrar."
        detalle.visibility = View.VISIBLE
        cifraFila.visibility = View.GONE
    }

    /** Pinta un día ya armado: el tablero y, si está abierta, la zona o la ruta. */
    private fun mostrar(entero: HoyGala.Dia) {
        val animar = primeraPintura
        diaEntero = entero
        privado = GalaEstado.privado(act)
        // v558 · Con la opción encendida, lo sensible se quita aquí, antes de pintar nada.
        val d = if (privado) Privado.dia(entero) else entero
        dia = d
        marcas.refrescar()
        pintarCabecera()
        pintarDia(d, animar)
        when (nivel) {
            Nivel.ZONA -> {
                val z = d.zonas.firstOrNull { it.clave == zonaClave }
                if (z == null) irATablero() else pintarZona(z, animar = false)
            }
            Nivel.RUTA -> if (d.paradas.isEmpty()) irATablero() else repintarRuta(d)
            // v473 · Una carga nueva: se vuelve a buscar desde el mismo punto (un cobro de hoy lo saca).
            Nivel.CERCA -> mapaRuta.mostrarCerca(FirebaseNativeBridge.clientesCrudosParaEspejo(), abrir = false)
            Nivel.TABLERO -> {}
        }
        primeraPintura = false
        if (d.contacto) ultimoContacto = Triple(idGestor(), MarcasHoy.dia(System.currentTimeMillis(), java.util.TimeZone.getDefault()), entero)
    }

    /**
     * v462 · Hoy por contacto sin trabar la pantalla (Gala.HOY_EN_FONDO). Con
     * 1000+ clientes el cálculo tarda cientos de milisegundos en un teléfono de
     * gama media y se repetía en el hilo de la pantalla con cada repintado (al
     * volver de una ficha, con cada cambio de la cartera). Ahora se calcula en
     * su hilo y mientras tanto se queda lo que ya se veía; solo el último
     * cálculo se pinta. La primera vez, sin nada que enseñar, se calcula aquí.
     */
    private fun pintarContacto(base: HoyGala.Dia, crudos: List<Pair<String, Map<String, Any?>>>, gen: Int) {
        val hoyClave = MarcasHoy.dia(System.currentTimeMillis(), java.util.TimeZone.getDefault())
        val previo = diaEntero?.takeIf { it.contacto }
            ?: ultimoContacto?.takeIf { it.first == idGestor() && it.second == hoyClave }?.third
        if (!Gala.HOY_EN_FONDO || sincrono || previo == null) {
            val d = try { porContacto(base, crudos) } catch (err: Throwable) {
                mostrarFallo(err)
                return
            }
            mostrar(d)
            return
        }
        if (diaEntero !== previo || privado != GalaEstado.privado(act)) mostrar(previo)
        trabajo.execute {
            // Llegó otro pintar() mientras este esperaba turno: ese es el que cuenta.
            if (gen != generacion || destruida) return@execute
            val d = try { porContacto(base, crudos) } catch (err: Throwable) {
                act.runOnUiThread { if (gen == generacion && !destruida) mostrarFallo(err) }
                return@execute
            }
            act.runOnUiThread { if (gen == generacion && !destruida) mostrar(d) }
        }
    }

    /**
     * v455 · Hoy por contacto (Gala.HOY_CONTACTO): el mismo día con las
     * cuentas de contacto (HoyContacto, nucleo, JUnit) y los intentos de
     * cada cliente (ContactoLector). v462: puede correr en el hilo de fondo.
     */
    private fun porContacto(base: HoyGala.Dia, crudos: List<Pair<String, Map<String, Any?>>>): HoyGala.Dia {
        val ahora = relojFijo ?: System.currentTimeMillis()
        val clientes = synchronized(candado) {
            if (crudos !== crudosContacto) {
                clientesContacto = HoyContacto.clientes(crudos, ahora)
                crudosContacto = crudos
            }
            clientesContacto
        }
        val lector = ContactoLector(act)
        return HoyContacto.armar(base, clientes, { id, tel -> lector.de(id, tel) }, ahora, java.util.TimeZone.getDefault(),
            conSinDeuda = Gala.SIN_DEUDA, conEscribir = Gala.ESCRIBIR_MANANA && Gala.FILTROS_CONTACTO)
    }

    /** El conteo de la campana (CampanaNav.Propia). */
    fun pendientes(n: Int) {
        pendientes = if (n < 0) 0 else n
        // v558 · Los pendientes son promesas de pago: con la opción encendida no hay ni campana.
        campana.visibility = if (GalaEstado.privado(act)) View.GONE else View.VISIBLE
        if (pendientes > 0) {
            campanaCuenta.text = if (pendientes > 99) "99+" else pendientes.toString()
            campanaCuenta.visibility = View.VISIBLE
            campana.contentDescription = "Pendientes: $pendientes"
        } else {
            campanaCuenta.visibility = View.GONE
            campana.contentDescription = "Pendientes: ninguno"
        }
    }

    /** JS avisó que no hay conexión (con el WebView encendido). */
    fun marcarSinConexion(sin: Boolean) {
        sinConexionJs = sin
        pintarConexion()
    }

    /** v470 · El ciclo de vida del mapa de la ruta (HoySheet.onStart / onStop / onLowMemory). */
    fun alIniciar() = mapaRuta.alIniciar()

    fun alDetener() = mapaRuta.alDetener()

    fun pocaMemoria() = mapaRuta.pocaMemoria()

    fun alReanudar() {
        mapaRuta.alReanudar()
        alFrente = true
        FirebaseNativeBridge.alCambiarConexion = oyenteConexion
        conectadoPintado = null
        pintarCabecera()
        iniciarBrillo()
        repintarMarcas()
        // v535 · Al abrir y al volver (como mucho cada 30 min): ¿hay versión nueva? v540: al abrir la
        // app otra vez, sin esperar los 30 min (ActualizarApp.alAbrirLaApp).
        ActualizarApp.alCambiar = oyenteActualizar
        pintarActualizar()
        ActualizarApp.revisar(act)
        // v537 · La batería sin restricciones: se pide sola UNA vez en el teléfono, con Hoy ya a la
        // vista (si en ese rato se abrió otra pantalla, como la ficha al volver, espera a otra vez).
        if (Gala.PEDIR_BATERIA) {
            raiz.removeCallbacks(pedirBateria)
            raiz.postDelayed(pedirBateria, BateriaApp.ESPERA_PEDIR_MS)
        }
    }

    /** v537 · GalaBateria.pedirUnaVez decide si toca (restringida y nunca pedida). */
    private val pedirBateria = Runnable {
        if (!destruida && alFrente) GalaBateria.pedirUnaVez(act)
    }

    /**
     * v535 · El renglón de la versión nueva (Actualizacion.renglon): solo si hay una.
     * Mientras baja o instala se ve, pero no se toca.
     */
    private fun pintarActualizar() {
        if (destruida) return
        val e = ActualizarApp.estado
        val texto = if (Gala.ACTUALIZAR) Actualizacion.renglon(e) else null
        if (texto == null) {
            actualizarBoton.visibility = View.GONE
            return
        }
        actualizarBoton.text = texto
        actualizarBoton.contentDescription = texto
        val tocable = Actualizacion.tocable(e)
        actualizarBoton.isEnabled = tocable
        actualizarBoton.alpha = if (tocable) 1f else 0.7f
        actualizarBoton.visibility = View.VISIBLE
    }

    /**
     * v454 · Al volver de una ficha o de WhatsApp: la zona o la ruta abierta
     * se repinta sin animar para que salga la marca nueva.
     */
    private fun repintarMarcas() {
        // v455 · Por contacto, un intento nuevo cambia quién va dónde: se rearma todo.
        if (Gala.HOY_CONTACTO) {
            ultimoPintar?.let { pintar(it[0], it[1], it[2], it[3]) }
            return
        }
        if (!Gala.MARCAS_EN_HOY) return
        val d = dia ?: return
        marcas.refrescar()
        when (nivel) {
            Nivel.ZONA -> d.zonas.firstOrNull { it.clave == zonaClave }?.let { pintarListaZona(it, colorDeZona(it), animar = false) }
            Nivel.RUTA -> if (d.paradas.isNotEmpty()) repintarRuta(d)
            Nivel.CERCA -> {}
            Nivel.TABLERO -> {}
        }
    }

    fun alPausar() {
        mapaRuta.alPausar()
        alFrente = false
        raiz.removeCallbacks(pedirBateria)
        if (FirebaseNativeBridge.alCambiarConexion === oyenteConexion) FirebaseNativeBridge.alCambiarConexion = null
        if (ActualizarApp.alCambiar === oyenteActualizar) ActualizarApp.alCambiar = null
        pararBrillo()
        pararHalo()
    }

    /** Atrás: en una zona o en la ruta vuelve al tablero (en el mapa, antes cierra lo abierto). true = lo atendió. */
    fun atras(): Boolean {
        if (nivel == Nivel.TABLERO) return false
        if ((nivel == Nivel.RUTA || nivel == Nivel.CERCA) && mapaRuta.atras()) return true
        irATablero()
        return true
    }

    fun destruir() {
        mapaRuta.destruir()
        destruida = true
        alPausar()
        contador?.cancel()
        contador = null
    }

    // ═════════════════════════════════════════════════════════════════
    // EL TABLERO
    // ═════════════════════════════════════════════════════════════════

    private fun idGestor(): String = try { PrefsNativas.texto("gestorActivo") } catch (_: Throwable) { "" }

    private fun nombreGestor(): String =
        (AjustesContrato.NOMBRE_GESTOR[idGestor()] ?: "").trim().split(Regex("\\s+")).firstOrNull() ?: ""

    private fun pintarCabecera() {
        val nombre = nombreGestor()
        val inicial = (nombre.ifEmpty { idGestor() }).firstOrNull { it.isLetter() }?.uppercaseChar()?.toString()
        if (inicial == null) {
            gestor.visibility = View.GONE
        } else {
            gestor.visibility = View.VISIBLE
            gestor.text = inicial
        }
        val hora = Calendar.getInstance().apply { timeInMillis = relojFijo ?: System.currentTimeMillis() }
            .get(Calendar.HOUR_OF_DAY)
        saludo.text = HoyGala.saludo(hora, nombre)
        pintarConexion()
        pendientes(pendientes)
    }

    private fun ovalo(c: Int) = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(c) }

    private fun pintarConexion() {
        val con = !sinConexionJs && try { FirebaseNativeBridge.estaConectado() } catch (_: Throwable) { false }
        conexion.text = HoyGala.conexion(con)
        conexionPunto.background = ovalo(if (con) cSalvia else cAmbar)
        conexionHalo.background = ovalo(cSalvia)
        if (con != conectadoPintado) {
            conectadoPintado = con
            if (con && alFrente) iniciarHalo() else pararHalo()
        }
    }

    private fun pintarDia(d: HoyGala.Dia, animar: Boolean) {
        fecha.text = d.rotuloFecha
        titulo.text = d.titulo

        if (d.conCifra) {
            cifraFila.visibility = View.VISIBLE
            detalle.visibility = View.GONE
            unidad.text = d.unidad
            ajustarCifra(d.total.toString(), d.unidad)
            cifraFila.contentDescription = ClientesGala.miles(d.total) + " " + d.unidad
            contador?.cancel()
            if (animar) contar(d.total) else cifra.text = d.total.toString()
        } else {
            cifraFila.visibility = View.GONE
            detalle.visibility = View.VISIBLE
            detalle.text = d.detalle ?: d.titulo
        }
        // v462 · El aviso (falta la cartera nativa), en ámbar: debajo de la
        // cifra o después del texto, nunca en lugar de lo que sí se sabe.
        d.aviso?.let { aviso ->
            val antes = if (d.conCifra) "" else (d.detalle ?: d.titulo) + "\n\n"
            detalle.text = SpannableString(antes + aviso).apply {
                setSpan(ForegroundColorSpan(cAmbar), antes.length, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            }
            detalle.visibility = View.VISIBLE
        }
        // v463 · El botón para abrir la sesión nativa, debajo del aviso.
        sesionBoton.visibility = if (d.avisoBoton != null) View.VISIBLE else View.GONE
        d.avisoBoton?.let {
            sesionBoton.text = it
            sesionBoton.contentDescription = it
        }

        // La tarjeta: el anillo solo con cifra; los renglones, los que haya.
        tarjeta.visibility = if (d.renglones.isEmpty()) View.GONE else View.VISIBLE
        // v455 · Por contacto, el anillo es de la ruta (o de los contactados de hoy) y sale aunque no haya cifra.
        anilloMarco.visibility = if (if (d.contacto) d.anilloTotal > 0 else d.conCifra) View.VISIBLE else View.GONE
        anillo.fraccion = if (d.anilloTotal > 0) d.anilloHechos.toFloat() / d.anilloTotal else 0f
        anilloCifra.text = ClientesGala.miles(d.anilloHechos)
        anilloDe.text = d.anillo
        anilloMarco.contentDescription = (if (d.contacto) "Contactados " else "Cobrados ") +
            ClientesGala.miles(d.anilloHechos) + " " + d.anillo.lowercase()
        pintarRenglones(d)
        pintarEscribir(d)
        pintarActualizar()

        // Ruta solo si llegó ruta del banco; con su número.
        atajoRuta.visibility = if (d.paradas.isEmpty()) View.GONE else View.VISIBLE
        // v473 · Cerca, solo para quien ve los mapas (MapaRuta.permitido) y con el mapa.
        atajoCerca.visibility = if (cercaPermitido()) View.VISIBLE else View.GONE
        atajoRuta.findViewById<TextView>(R.id.hgaCuenta).apply {
            text = ClientesGala.miles(d.paradas.size)
            visibility = if (d.paradas.isEmpty()) View.GONE else View.VISIBLE
        }
        atajoRuta.contentDescription = "Ruta del banco: " + ClientesGala.miles(d.paradas.size) +
            (if (d.paradas.size == 1) " parada" else " paradas")

        zonasCabeza.visibility = if (d.zonas.isEmpty()) View.GONE else View.VISIBLE
        zonasTitulo.text = d.zonasTitulo
        zonasCuenta.text = d.zonasTexto
        pintarZonas(d, animar)

        if (animar) {
            GalaMov.aparecer(cabecera, 80L, 700L)
            GalaMov.subir(fecha, 150L, duracionMs = 700L)
            GalaMov.subir(titulo, 230L, duracionMs = 700L)
            if (d.conCifra) GalaMov.subir(cifraFila, 300L, duracionMs = 800L) else GalaMov.subir(detalle, 300L, duracionMs = 700L)
            if (d.conCifra && d.aviso != null) GalaMov.subir(detalle, 360L, duracionMs = 700L)
            if (d.avisoBoton != null) GalaMov.subir(sesionBoton, 400L, duracionMs = 700L)
            if (tarjeta.visibility == View.VISIBLE) {
                GalaMov.subir(tarjeta, 420L, duracionMs = 800L)
                trazarAnillo()
            }
            var i = 0
            for (k in 0 until atajos.childCount) {
                val a = atajos.getChildAt(k)
                if (a.visibility != View.VISIBLE) continue
                GalaMov.pop(a, 560L + 60L * i, 650L)
                i++
            }
            if (zonasCabeza.visibility == View.VISIBLE) GalaMov.subir(zonasCabeza, 760L, duracionMs = 700L)
        }
    }

    /**
     * v479 · El renglón «Para escribir hoy»: solo con apartados (HoyContacto.armar lo deja en null si no).
     * v480 · Sin nadie pendiente hoy y con apartados para mañana (en la noche), dice «Para mañana».
     */
    private fun pintarEscribir(d: HoyGala.Dia) {
        val r = d.escribir
        if (!Gala.ESCRIBIR_MANANA || r == null) {
            escribir.visibility = View.GONE
            return
        }
        escribir.visibility = View.VISIBLE
        val t = EscribirManana.renglon(r, java.util.TimeZone.getDefault())
        escribirTitulo.text = t.titulo
        escribirSub.text = t.sub
        escribirCifra.text = t.cifra
        escribirDe.text = t.de
        escribirDe.visibility = if (t.de.isEmpty()) View.GONE else View.VISIBLE
        escribir.contentDescription = t.leer
    }

    /** La cifra grande cuenta de 0 a N (el «rodar» del lienzo). */
    private fun contar(n: Int) {
        cifra.text = "0"
        if (n <= 0) { cifra.text = n.toString(); return }
        contador = ValueAnimator.ofInt(0, n).apply {
            startDelay = 350L
            duration = 1300L
            interpolator = PathInterpolator(0.12f, 0.8f, 0.18f, 1f)
            addUpdateListener { cifra.text = (it.animatedValue as Int).toString() }
            start()
        }
    }

    private fun trazarAnillo() {
        anillo.avance = 0f
        ValueAnimator.ofFloat(0f, 1f).apply {
            startDelay = 650L
            duration = 1200L
            interpolator = PathInterpolator(0.3f, 0.7f, 0.1f, 1f)
            addUpdateListener { anillo.avance = it.animatedValue as Float }
            start()
        }
    }

    /**
     * Si «18 clientes» no cabe a lo ancho (letra grande del teléfono), los
     * dos bajan juntos. Se mide con las fuentes de verdad, no se adivina.
     */
    private fun ajustarCifra(numero: String, unidadTxt: String) {
        val ancho = ctx.resources.displayMetrics.widthPixels - Gala.dp(ctx, 40f)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.typeface = Gala.serif(ctx)
        p.textSize = Gala.sp(ctx, 116f)
        p.letterSpacing = -0.035f
        // El ancho del número más ancho de esos dígitos: no cambia de tamaño mientras cuenta.
        val wCifra = p.measureText("8".repeat(numero.length))
        p.typeface = Gala.serifItalica(ctx)
        p.textSize = Gala.sp(ctx, 46f)
        p.letterSpacing = 0f
        val wUnidad = p.measureText(unidadTxt)
        val todo = wCifra + Gala.dp(ctx, 12f) + wUnidad
        val f = if (todo > ancho) (ancho / todo).coerceAtLeast(0.4f) else 1f
        val tam = Gala.sp(ctx, 116f) * f
        cifra.setTextSize(TypedValue.COMPLEX_UNIT_PX, tam)
        unidad.setTextSize(TypedValue.COMPLEX_UNIT_PX, Gala.sp(ctx, 46f) * f)
        // Instrument Serif reserva 0.99 em arriba de la línea base y 0.31 abajo;
        // las cifras llegan a 0.745 y casi no bajan. Sin recortar ese aire, la
        // cifra queda lejos de «Hoy te esperan» y de la tarjeta (el lienzo la
        // pega: caja de 94 px para 116). Se recorta con márgenes negativos.
        (cifraFila.layoutParams as? LinearLayout.LayoutParams)?.let { lp ->
            lp.topMargin = Gala.dp(ctx, 6f) - (tam * (0.99f - 0.745f)).toInt()
            lp.bottomMargin = -(tam * (0.31f - 0.03f)).toInt()
            cifraFila.layoutParams = lp
        }
    }

    private fun colorDeRenglon(t: HoyGala.Tipo): Int = when (t) {
        HoyGala.Tipo.COBRADOS -> cSalvia
        HoyGala.Tipo.POR_COBRAR -> cOro
        HoyGala.Tipo.RUTA -> cAcero
        HoyGala.Tipo.VENCIDOS -> cRosa
        HoyGala.Tipo.CONTACTADOS -> cSalvia
        HoyGala.Tipo.TE_FALTAN -> cOro
        HoyGala.Tipo.REVISADOS -> cTenue
    }

    private fun pintarRenglones(d: HoyGala.Dia) {
        renglones.removeAllViews()
        for ((i, r) in d.renglones.withIndex()) {
            if (i > 0) {
                renglones.addView(View(ctx).apply { setBackgroundColor(Gala.tono(ctx, 0x12FFFFFF)) },
                    LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, Gala.dp(ctx, 1f)))
            }
            val v = inflador.inflate(R.layout.hy_gala_renglon, renglones, false)
            v.findViewById<View>(R.id.hgrPunto).background = ovalo(colorDeRenglon(r.tipo))
            v.findViewById<TextView>(R.id.hgrRotulo).text = r.rotulo
            v.findViewById<TextView>(R.id.hgrValor).text = ClientesGala.miles(r.valor)
            v.contentDescription = r.rotulo + ": " + ClientesGala.miles(r.valor)
            if (r.tocable) {
                v.minimumHeight = Gala.dp(ctx, 48f)
                v.findViewById<View>(R.id.hgrFlecha).visibility = View.VISIBLE
                v.background = RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x24D9C08A)), null, ColorDrawable(Color.WHITE))
                v.isClickable = true
                v.isFocusable = true
                val aLaRuta = r.tipo == HoyGala.Tipo.TE_FALTAN
                v.contentDescription = r.rotulo + ": " + ClientesGala.miles(r.valor) + (if (aLaRuta) ". Abrir la ruta" else ". Abrir en Clientes")
                v.setOnClickListener {
                    it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                    // v455 · «Te faltan de la ruta» abre la ruta del banco.
                    if (aLaRuta) abrirRuta() else act.verVencidosGala()
                }
            }
            renglones.addView(v)
        }
    }

    private fun colorDeZona(z: HoyGala.Zona): Int = GalaJoyas.color(ctx, if (z.sinZona) null else z.nombre)

    /** Entra subiendo hasta `alfa` (las zonas listas quedan al 50 %). */
    private fun entrar(v: View, retrasoMs: Long, alfa: Float = 1f, duracionMs: Long = 700L) {
        v.animate().cancel()
        v.alpha = 0f
        v.translationY = Gala.dpF(ctx, 18f)
        v.animate().alpha(alfa).translationY(0f).setStartDelay(retrasoMs).setDuration(duracionMs)
            .setInterpolator(Gala.curvaEntrada()).start()
    }

    private fun pintarZonas(d: HoyGala.Dia, animar: Boolean) {
        zonas.removeAllViews()
        val ultima = d.zonas.lastIndex
        for ((i, z) in d.zonas.withIndex()) {
            val v = inflador.inflate(R.layout.hy_gala_zona, zonas, false)
            v.background = GalaPiezas.renglon(ctx, i == 0, i == ultima)
            val col = colorDeZona(z)
            val joya = v.findViewById<TextView>(R.id.hgzJoya)
            joya.text = GalaJoyas.inicial(if (z.sinZona) null else z.nombre)
            GalaPiezas.joya(joya, col, punteado = z.sinZona, alfaBorde = 0x99)
            v.findViewById<TextView>(R.id.hgzNombre).text = z.nombre
            v.findViewById<TextView>(R.id.hgzSub).text = ClientesGala.clientes(z.total)
            v.findViewById<View>(R.id.hgzPista).background = GradientDrawable().apply {
                cornerRadius = Gala.dpF(ctx, 2f); setColor(Gala.tono(ctx, 0x14FFFFFF))
            }
            val avance = v.findViewById<View>(R.id.hgzAvance)
            avance.background = GradientDrawable().apply { cornerRadius = Gala.dpF(ctx, 2f); setColor(col) }
            avance.pivotX = 0f
            val frac = if (z.total > 0) z.cobrados.size.toFloat() / z.total else 0f
            avance.scaleX = frac
            v.findViewById<TextView>(R.id.hgzFaltan).text = HoyGala.faltanTexto(z)
            v.findViewById<TextView>(R.id.hgzFaltanRotulo).text = HoyGala.faltanRotulo(z)
            val alfa = if (z.lista) 0.5f else 1f
            v.alpha = alfa
            v.contentDescription = z.nombre + ": " + when {
                z.porContacto && z.lista -> "lista, " + ClientesGala.clientes(z.total) + " revisados hoy"
                z.porContacto -> ClientesGala.miles(z.faltan) + " por contactar de " + ClientesGala.clientes(z.total)
                z.lista -> "lista, " + ClientesGala.clientes(z.total) + " cobrados"
                else -> ClientesGala.miles(z.faltan) + " por ver de " + ClientesGala.clientes(z.total)
            }
            v.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                abrirZona(z.clave)
            }
            zonas.addView(v)
            if (animar && i < EN_CASCADA) {
                entrar(v, 820L + 60L * i, alfa)
                avance.scaleX = 0f
                avance.animate().scaleX(frac).setStartDelay(900L + 50L * minOf(i, 4)).setDuration(900L)
                    .setInterpolator(PathInterpolator(0.3f, 0.7f, 0.1f, 1f)).start()
            }
        }
    }

    // ── El brillo de la tarjeta y el halo de la conexión ─────────────

    private fun iniciarBrillo() {
        if (animBrillo != null || tarjeta.visibility != View.VISIBLE) return
        val curva = PathInterpolator(0.4f, 0f, 0.2f, 1f)
        animBrillo = ValueAnimator.ofFloat(0f, 1f).apply {
            startDelay = 2000L
            duration = 9000L
            repeatCount = ValueAnimator.INFINITE
            interpolator = LinearInterpolator()
            addUpdateListener {
                val f = it.animatedValue as Float
                val w = brillo.width.toFloat()
                if (f < 0.26f && w > 0f) {
                    val t = curva.getInterpolation(f / 0.26f)
                    brillo.visibility = View.VISIBLE
                    brillo.translationX = -1.8f * w + (tarjeta.width + 2.4f * w) * t
                } else {
                    brillo.visibility = View.INVISIBLE
                }
            }
            start()
        }
    }

    private fun pararBrillo() {
        animBrillo?.cancel()
        animBrillo = null
        brillo.visibility = View.INVISIBLE
    }

    private fun iniciarHalo() {
        if (animHalo != null) return
        animHalo = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 2400L
            repeatCount = ValueAnimator.INFINITE
            addUpdateListener {
                val f = it.animatedValue as Float
                val e = 1f + 1.6f * f
                conexionHalo.scaleX = e
                conexionHalo.scaleY = e
                conexionHalo.alpha = 0.8f * (1f - f)
            }
            start()
        }
    }

    private fun pararHalo() {
        animHalo?.cancel()
        animHalo = null
        conexionHalo.alpha = 0f
    }

    // ═════════════════════════════════════════════════════════════════
    // LOS NIVELES
    // ═════════════════════════════════════════════════════════════════

    private fun mostrar(n: Nivel) {
        nivel = n
        tablero.visibility = if (n == Nivel.TABLERO) View.VISIBLE else View.GONE
        vistaZona.visibility = if (n == Nivel.ZONA) View.VISIBLE else View.GONE
        // v470 · La ruta en el mapa o en la lista (Gala.MAPA_RUTA); v473 · «Cerca de mí», en el mismo mapa.
        val enMapa = (n == Nivel.RUTA && rutaEnMapa()) || n == Nivel.CERCA
        vistaRuta.visibility = if (n == Nivel.RUTA && !enMapa) View.VISIBLE else View.GONE
        // «Lista | Mapa» es de la ruta: en «Cerca» no va (INVISIBLE: el encabezado no se mueve).
        cajaVistaMapa.visibility = if (n == Nivel.CERCA) View.INVISIBLE else View.VISIBLE
        if (!enMapa) mapaRuta.ocultar()
    }

    private fun irATablero() {
        if (nivel == Nivel.TABLERO) return
        zonaClave = null
        mostrar(Nivel.TABLERO)
        GalaMov.aparecer(tablero, 0L, 280L)
        if (alFrente) iniciarBrillo()
    }

    private fun abrirZona(clave: String) {
        val z = dia?.zonas?.firstOrNull { it.clave == clave } ?: return
        zonaClave = clave
        zonaMostrados = topeZona
        // Una zona ya terminada abre en sus cobrados: «Por visitar» estaría vacía.
        verCobrados = z.lista
        pararBrillo()
        mostrar(Nivel.ZONA)
        vistaZona.scrollTo(0, 0)
        pintarZona(z, animar = true)
        GalaMov.entrarDeLado(vistaZona)
    }

    private fun abrirRuta() {
        val d = dia ?: return
        if (d.paradas.isEmpty()) return
        pararBrillo()
        pintarSelectores(animar = false)
        mostrar(Nivel.RUTA)
        if (rutaEnMapa()) {
            mapaRuta.mostrar(d, FirebaseNativeBridge.clientesCrudosParaEspejo(), abrir = true)
            return
        }
        vistaRuta.scrollTo(0, 0)
        pintarRuta(d, animar = true)
        GalaMov.entrarDeLado(vistaRuta)
    }

    // ── v473 · «Cerca de mí» (Gala.CERCA_DE_MI) ──────────────────────

    private fun cercaPermitido(): Boolean = Gala.CERCA_DE_MI && Gala.MAPA_RUTA && MapaRuta.permitido(idGestor())

    /** El mapa centrado en el gestor con los clientes de su cartera a 1 km o menos (PLAN-GALA §35). */
    private fun abrirCerca() {
        if (!cercaPermitido()) return
        pararBrillo()
        mostrar(Nivel.CERCA)
        mapaRuta.mostrarCerca(FirebaseNativeBridge.clientesCrudosParaEspejo(), abrir = true)
    }

    // ── v470 · Lista | Mapa en la ruta (Gala.MAPA_RUTA) ──────────────

    /** El mapa de la ruta: con el interruptor, para Angel y si lo eligió. */
    private fun rutaEnMapa(): Boolean = Gala.MAPA_RUTA && MapaRuta.permitido(idGestor()) && vistaRutaElegida == "mapa"

    /** La ruta abierta, otra vez con lo nuevo: en el mapa o en la lista. */
    private fun repintarRuta(d: HoyGala.Dia) {
        if (rutaEnMapa()) mapaRuta.mostrar(d, FirebaseNativeBridge.clientesCrudosParaEspejo(), abrir = false)
        else pintarRuta(d, animar = false)
    }

    private fun pintarSelectores(animar: Boolean) {
        val puede = Gala.MAPA_RUTA && MapaRuta.permitido(idGestor())
        cajaVistaLista.visibility = if (puede) View.VISIBLE else View.GONE
        val enMapa = vistaRutaElegida == "mapa"
        selectorLista?.pintar(enMapa, animar)
        selectorMapa?.pintar(enMapa, animar)
    }

    private fun elegirVistaRuta(v: String) {
        if (v == vistaRutaElegida) return
        vistaRutaElegida = v
        GalaEstado.ponerVistaRuta(ctx, v)
        pintarSelectores(animar = true)
        val d = dia ?: return
        if (nivel != Nivel.RUTA || d.paradas.isEmpty()) return
        mostrar(Nivel.RUTA)
        if (rutaEnMapa()) mapaRuta.mostrar(d, FirebaseNativeBridge.clientesCrudosParaEspejo(), abrir = true)
        else {
            vistaRuta.scrollTo(0, 0)
            pintarRuta(d, animar = false)
        }
    }

    /** «Lista | Mapa», el mismo de Zonas en Clientes: uno arriba de la lista y otro arriba del mapa. */
    private inner class SelectorRuta(caja: FrameLayout) {
        private val indicador = View(ctx)
        private val lista = TextView(ctx)
        private val mapa = TextView(ctx)

        init {
            caja.addView(View(ctx).apply { background = GalaPiezas.vidrio(ctx, 19f, conToque = false) },
                FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, Gala.dp(ctx, 38f), Gravity.CENTER_VERTICAL))
            indicador.background = GradientDrawable().apply {
                cornerRadius = Gala.dpF(ctx, 16f)
                setColor(Gala.tono(ctx, 0x2ED9C08A))
                setStroke(Gala.dp(ctx, 1f), Gala.tono(ctx, 0x73D9C08A))
            }
            caja.addView(indicador, FrameLayout.LayoutParams(Gala.dp(ctx, 72f), Gala.dp(ctx, 32f),
                Gravity.CENTER_VERTICAL or Gravity.START).apply { marginStart = Gala.dp(ctx, 3f) })
            val fila = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
            for ((tv, nombre, vista) in listOf(Triple(lista, "Lista", "lista"), Triple(mapa, "Mapa", "mapa"))) {
                tv.text = nombre
                tv.gravity = Gravity.CENTER
                tv.setTextAppearance(R.style.TextAppearance_Gala_NombreChico)
                tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
                tv.setOnClickListener {
                    it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                    elegirVistaRuta(vista)
                }
                fila.addView(tv, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f))
            }
            caja.addView(fila, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
            caja.contentDescription = "Cómo ver la ruta"
        }

        fun pintar(enMapa: Boolean, animar: Boolean) {
            val destino = if (enMapa) Gala.dpF(ctx, 72f) else 0f
            if (animar) indicador.animate().translationX(destino).setDuration(500L).setInterpolator(Gala.curvaEntrada()).start()
            else indicador.translationX = destino
            val activo = color(R.color.gala_oro_brillo)
            lista.setTextColor(if (enMapa) cTenue else activo)
            mapa.setTextColor(if (enMapa) activo else cTenue)
            lista.isSelected = !enMapa
            mapa.isSelected = enMapa
            lista.contentDescription = "Ver la ruta en lista" + if (!enMapa) ", elegido" else ""
            mapa.contentDescription = "Ver la ruta en el mapa" + if (enMapa) ", elegido" else ""
        }
    }

    // ═════════════════════════════════════════════════════════════════
    // UNA ZONA
    // ═════════════════════════════════════════════════════════════════

    private fun pintarZona(z: HoyGala.Zona, animar: Boolean) {
        val d = dia ?: return
        val col = colorDeZona(z)
        // v558 · Los convenios del día, sin «día de pago» ni la pestaña «Cobrados» (Privado.dia ya los juntó).
        val sinPestanas = privado && !z.porContacto
        zonaChip.text = if (z.porContacto || privado) d.diaNombre else HoyGala.chipDia(d.diaNombre)
        zonaSelector.visibility = if (sinPestanas) View.GONE else View.VISIBLE
        zonaPunto.background = ovalo(col)
        zonaRotulo.setTextColor(col)
        zonaNombre.text = z.nombre
        val cifraTxt = SpannableString(ClientesGala.miles(z.faltan) + "/" + ClientesGala.miles(z.total))
        val corte = ClientesGala.miles(z.faltan).length
        cifraTxt.setSpan(AbsoluteSizeSpan(22, true), corte, cifraTxt.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        cifraTxt.setSpan(ForegroundColorSpan(cTenue), corte, cifraTxt.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        zonaCifra.text = cifraTxt
        zonaCifra.contentDescription = HoyGala.zonaParaLeer(z)
        zonaCifraRotulo.text = if (z.porContacto) "Por contactar" else "Por visitar"
        ajustarNombreZona(z.nombre)

        zonaTabVisitar.text = HoyGala.pestanaPorVisitar(z)
        zonaTabCobrados.text = HoyGala.pestanaCobrados(z)
        pintarPestanas(deslizar = false)
        pintarListaZona(z, col, animar)

        if (animar) {
            GalaMov.subir(zonaNombre, 120L, duracionMs = 650L)
            if (!sinPestanas) GalaMov.subir(zonaSelector, 220L, duracionMs = 650L)
        }
    }

    /** El nombre en serif 50 si cabe; si no, más chico, hasta dos renglones sin partir palabras. */
    private fun ajustarNombreZona(nombre: String) {
        val dm = ctx.resources.displayMetrics
        val p = TextPaint(Paint.ANTI_ALIAS_FLAG)
        p.typeface = Gala.serif(ctx)
        p.textSize = Gala.sp(ctx, 40f)
        val derecha = maxOf(p.measureText("88/88"), Gala.dpF(ctx, 80f)) + Gala.dp(ctx, 12f)
        val ancho = (dm.widthPixels - Gala.dp(ctx, 40f) - derecha).toInt().coerceAtLeast(Gala.dp(ctx, 120f))
        val palabras = nombre.split(' ').filter { it.isNotEmpty() }
        var elegido = 28f
        for (sp in floatArrayOf(50f, 44f, 38f, 33f, 28f)) {
            p.textSize = Gala.sp(ctx, sp)
            if (palabras.any { p.measureText(it) > ancho }) continue
            val l = StaticLayout.Builder.obtain(nombre, 0, nombre.length, p, ancho).build()
            if (l.lineCount <= 2) { elegido = sp; break }
        }
        zonaNombre.setTextSize(TypedValue.COMPLEX_UNIT_SP, elegido)
    }

    private fun elegirPestana(cobrados: Boolean) {
        if (verCobrados == cobrados) return
        verCobrados = cobrados
        zonaMostrados = topeZona
        zonaSelector.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
        pintarPestanas(deslizar = true)
        val z = dia?.zonas?.firstOrNull { it.clave == zonaClave } ?: return
        pintarListaZona(z, colorDeZona(z), animar = true)
    }

    private fun pintarPestanas(deslizar: Boolean) {
        zonaTabVisitar.setTextColor(if (verCobrados) cSecundario else cSobreOro)
        zonaTabCobrados.setTextColor(if (verCobrados) cSobreOro else cSecundario)
        zonaTabVisitar.isSelected = !verCobrados
        zonaTabCobrados.isSelected = verCobrados
        val destino = if (verCobrados) zonaIndicador.width.toFloat() else 0f
        if (deslizar && zonaIndicador.width > 0) {
            deslizando = true
            zonaIndicador.animate().translationX(destino).setDuration(320L)
                .setInterpolator(Gala.curvaToque()).withEndAction { deslizando = false }.start()
        } else {
            zonaIndicador.animate().cancel()
            deslizando = false
            zonaIndicador.translationX = destino
        }
    }

    private fun pintarListaZona(z: HoyGala.Zona, col: Int, animar: Boolean) {
        zonaLista.removeAllViews()
        val lista = if (verCobrados) z.cobrados else z.porVisitar
        if (lista.isEmpty()) {
            val (t, x) = if (verCobrados) HoyGala.vacioCobrados(z) else HoyGala.vacioPorVisitar(z)
            zonaVacioTitulo.text = t
            zonaVacioTexto.text = x
            zonaVacio.visibility = View.VISIBLE
            if (animar) GalaMov.subir(zonaVacio, 200L)
            return
        }
        zonaVacio.visibility = View.GONE
        agregarRenglones(z, col, lista, 0, animar)
    }

    /**
     * Los renglones de la zona desde `desde`. v462 · De `topeZona` en
     * `topeZona` (Gala.ZONA_EN_PARTES): una zona de cientos inflaba cientos de
     * renglones de golpe y trababa el teléfono. «Ver más» agrega los siguientes.
     */
    private fun agregarRenglones(z: HoyGala.Zona, col: Int, lista: List<HoyGala.Cliente>, desde: Int, animar: Boolean) {
        val hasta = if (Gala.ZONA_EN_PARTES) minOf(lista.size, maxOf(desde + 1, zonaMostrados)) else lista.size
        val ultima = hasta - 1
        for (i in desde until hasta) {
            val c = lista[i]
            // v455 · Por contacto, los revisados hoy son renglones de cliente apagados, con su marca.
            val v = when {
                verCobrados && z.porContacto -> filaCliente(c, col, i == 0, i == ultima).also { f ->
                    val g = f as android.view.ViewGroup
                    for (k in 0 until g.childCount) g.getChildAt(k).alpha = 0.6f
                }
                verCobrados -> filaCobrado(c, i == 0, i == ultima)
                else -> filaCliente(c, col, i == 0, i == ultima)
            }
            zonaLista.addView(v)
            if (animar && i - desde < EN_CASCADA) entrar(v, 300L + 70L * (i - desde), duracionMs = 650L)
        }
        val quedan = lista.size - hasta
        if (quedan <= 0) return
        zonaLista.addView(botonVerMas(quedan) {
            // El que era el último deja de serlo: se rehace sin su esquina redonda.
            zonaLista.removeViewAt(zonaLista.childCount - 1)
            zonaLista.removeViewAt(zonaLista.childCount - 1)
            zonaMostrados = hasta + topeZona
            agregarRenglones(z, col, lista, hasta - 1, animar = false)
        })
    }

    /** v462 · «Ver 40 más · quedan 260»: del alto de un dedo (48 dp), de vidrio. */
    private fun botonVerMas(quedan: Int, alTocar: () -> Unit): View = TextView(ctx).apply {
        val siguientes = minOf(quedan, topeZona)
        text = if (siguientes >= quedan) "Ver los " + ClientesGala.miles(quedan) + " que quedan"
            else "Ver " + ClientesGala.miles(siguientes) + " más · quedan " + ClientesGala.miles(quedan)
        contentDescription = text
        setTextAppearance(R.style.TextAppearance_Gala_Texto)
        setTextColor(cOro)
        gravity = Gravity.CENTER
        minHeight = Gala.dp(ctx, 52f)
        background = GalaPiezas.vidrio(ctx, 24f, Gala.tono(ctx, 0x0BFFFFFF), Gala.tono(ctx, 0x2EFFFFFF))
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            topMargin = Gala.dp(ctx, 12f)
        }
        isClickable = true
        isFocusable = true
        setOnClickListener {
            // Un toque que llega cuando la lista ya se repintó (otro cálculo) no toca la nueva.
            if (it.parent !== zonaLista) return@setOnClickListener
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            alTocar()
        }
    }

    private fun etiqueta(tv: TextView, fondo: Int, texto: Int) {
        tv.background = GradientDrawable().apply { cornerRadius = Gala.dpF(ctx, 10f); setColor(fondo) }
        tv.setTextColor(texto)
    }

    private fun filaCliente(c: HoyGala.Cliente, col: Int, primera: Boolean, ultima: Boolean): View {
        val v = inflador.inflate(R.layout.hy_gala_cliente, zonaLista, false)
        v.background = GalaGrupo(ctx, primera, ultima)
        val toque = v.findViewById<View>(R.id.hgcToque)
        toque.background = RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x1FFFFFFF)), null, ColorDrawable(Color.WHITE))
        val joya = v.findViewById<TextView>(R.id.hgcJoya)
        joya.text = c.iniciales
        GalaPiezas.joya(joya, col)
        v.findViewById<TextView>(R.id.hgcNombre).text = c.nombre
        v.findViewById<TextView>(R.id.hgcNumero).text = c.numero
        v.findViewById<TextView>(R.id.hgcDomicilio).apply {
            text = c.domicilio
            setTextColor(if (c.hayDomicilio) cTenue else cApagado)
        }
        val ruta = v.findViewById<TextView>(R.id.hgcEtiquetaRuta)
        val tel = v.findViewById<TextView>(R.id.hgcEtiquetaTel)
        ruta.visibility = if (c.etiquetas.any { it.tipo == "ruta" }) View.VISIBLE else View.GONE
        tel.visibility = if (c.etiquetas.any { it.tipo == "sinTel" }) View.VISIBLE else View.GONE
        etiqueta(ruta, Gala.tono(ctx, 0x299DB8E8), Gala.tono(ctx, 0xFFB7CCF0))
        etiqueta(tel, Gala.tono(ctx, 0x29E8A3A3), cRosa)
        // v454 · La marca de hoy, la misma que en Clientes.
        // v455 · Sin marca de hoy, por contacto: cuándo fue su último intento.
        val deNota = c.nota.takeIf { it.isNotEmpty() }?.let { MarcasHoy.Linea(it, c.notaIcono, c.notaOro, it) }
        val marca = if (privado) null else if (deNota != null) deNota else marcas.linea(c.clienteId, c.telefono)
        GalaMarca.pintar(v.findViewById(R.id.hgcMarca), marca)
        toque.contentDescription = c.nombre + ", número " + c.numero + ". " + c.domicilio +
            (if (c.etiquetas.isEmpty()) "" else ". " + c.etiquetas.joinToString(", ") { it.texto.lowercase() }) +
            (if (marca == null) "" else ". " + marca.leer)
        toque.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            act.fichaGala(c.clienteId)
        }

        val llamar = v.findViewById<FrameLayout>(R.id.hgcLlamar)
        val icono = v.findViewById<ImageView>(R.id.hgcLlamarIcono)
        if (Gala.WHATSAPP_EN_HOY) {
            // v443 · WhatsApp en vez de llamar (lo pidió Angel). El mismo
            // botón que en Clientes, del alto del círculo de antes.
            icono.layoutParams = (icono.layoutParams as FrameLayout.LayoutParams).apply {
                width = Gala.dp(ctx, 44f); height = Gala.dp(ctx, 44f)
            }
            icono.setPadding(Gala.dp(ctx, 11f), Gala.dp(ctx, 11f), Gala.dp(ctx, 11f), Gala.dp(ctx, 11f))
            llamar.elevation = 0f
            GalaWhatsApp.vestir(llamar, icono, c.telefono.isNotEmpty(), c.nombre) {
                GalaWhatsApp.abrir(act, c.telefono, c.clienteId)
            }
            return v
        }
        if (c.telefono.isNotEmpty()) {
            llamar.background = RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x33FFFFFF)), GalaPiezas.oro(ctx, 25f), null)
            llamar.elevation = Gala.dpF(ctx, 6f)
            sombraDeOro(llamar)
            icono.setColorFilter(cSobreOro)
            llamar.isClickable = true
            llamar.isFocusable = true
            llamar.contentDescription = "Llamar a " + c.nombre
            llamar.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                act.llamarGala(c.telefono)
            }
        } else {
            llamar.background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(0)
                setStroke(Gala.dp(ctx, 1f), Gala.tono(ctx, 0x2EFFFFFF), Gala.dpF(ctx, 3f), Gala.dpF(ctx, 3f))
            }
            llamar.elevation = 0f
            icono.setColorFilter(Gala.tono(ctx, 0xFF6E695F))
            llamar.isClickable = false
            llamar.isFocusable = false
            llamar.stateListAnimator = null
            llamar.contentDescription = "Sin teléfono registrado"
        }
        return v
    }

    private fun filaCobrado(c: HoyGala.Cliente, primera: Boolean, ultima: Boolean): View {
        val v = inflador.inflate(R.layout.hy_gala_cobrado, zonaLista, false)
        v.background = GalaPiezas.renglon(ctx, primera, ultima)
        v.findViewById<View>(R.id.hgkMarca).background = ovalo(Gala.tono(ctx, 0x299CCFAF))
        v.findViewById<TextView>(R.id.hgkNombre).text = c.nombre
        v.findViewById<TextView>(R.id.hgkNumero).text = c.numero
        v.findViewById<TextView>(R.id.hgkDetalle).text = c.detalleCobro
        v.findViewById<View>(R.id.hgkDetalle).visibility = if (c.detalleCobro.isEmpty()) View.GONE else View.VISIBLE
        v.contentDescription = c.nombre + ", número " + c.numero + ". " + c.detalleCobro
        v.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            act.fichaGala(c.clienteId)
        }
        return v
    }

    // ═════════════════════════════════════════════════════════════════
    // LA RUTA DEL BANCO
    // ═════════════════════════════════════════════════════════════════

    private fun pintarRuta(d: HoyGala.Dia, animar: Boolean) {
        val (t, cursiva) = HoyGala.tituloRuta(d.paradas.size)
        if (cursiva.isEmpty()) {
            rutaTitulo.text = t
        } else {
            val s = SpannableString("$t $cursiva")
            s.setSpan(FuenteSpanGala(Gala.serifItalica(ctx), Gala.tono(ctx, 0xFFC7D7F2)), t.length + 1, s.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            rutaTitulo.text = s
        }

        rutaCifras.removeAllViews()
        // v558 · «Con cifra» y «sin cifra» hablan de lo que deben; cuántas paradas ya lo dice el título.
        rutaCifras.visibility = if (privado) View.GONE else View.VISIBLE
        for ((i, par) in HoyGala.cifrasRuta(d.paradas).withIndex()) {
            if (i > 0) {
                rutaCifras.addView(View(ctx).apply { setBackgroundColor(Gala.tono(ctx, 0x12FFFFFF)) },
                    LinearLayout.LayoutParams(Gala.dp(ctx, 1f), LinearLayout.LayoutParams.MATCH_PARENT))
            }
            val celda = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(Gala.dp(ctx, 14f), Gala.dp(ctx, 12f), Gala.dp(ctx, 14f), Gala.dp(ctx, 12f))
                contentDescription = par.first + " " + par.second
            }
            celda.addView(TextView(ctx).apply {
                text = par.first
                typeface = Gala.serif(ctx)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 28f)
                setTextColor(cTinta)
                includeFontPadding = false
                maxLines = 1
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            })
            celda.addView(TextView(ctx).apply {
                text = par.second
                typeface = Gala.sans(ctx)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f)
                setTextColor(cTenue)
                maxLines = 1
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                setPadding(0, Gala.dp(ctx, 3f), 0, 0)
            })
            rutaCifras.addView(celda, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        }

        rutaParadas.removeAllViews()
        val ultima = d.paradas.lastIndex
        for ((i, p) in d.paradas.withIndex()) {
            val v = filaParada(p, primera = i == 0, ultima = i == ultima)
            rutaParadas.addView(v)
            if (animar && i < EN_CASCADA) {
                entrar(v, 300L + 60L * i, duracionMs = 650L)
                GalaMov.pop(v.findViewById(R.id.hgpNodo), 380L + 60L * i, 600L)
            }
        }
        if (animar) GalaMov.subir(rutaTitulo, 100L, duracionMs = 650L)
    }

    /**
     * v470 · El renglón de una parada (antes dentro de pintarRuta): su número,
     * nombre, cifra, marca de hoy, «Sin deuda» y WhatsApp; al tocarlo, la
     * ficha. Lo usan la lista de la ruta y la tarjeta del mapa (primera y
     * última a la vez: sin la línea que une las paradas).
     */
    private fun filaParada(p: HoyGala.Parada, primera: Boolean, ultima: Boolean): View {
        // El centro del anillo dentro del renglón (4 dp de margen + 22 dp; 6 dp arriba + 22 dp).
        val cx = Gala.dpF(ctx, 26f)
        val cy = Gala.dpF(ctx, 28f)
        val v = inflador.inflate(R.layout.hy_gala_parada, rutaParadas, false)
        v.background = LineaParadasGala(ctx, primera, ultima, cx, cy)
        v.foreground = RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x1FFFFFFF)), null, ColorDrawable(Color.WHITE))
        val nodo = v.findViewById<TextView>(R.id.hgpNodo)
        nodo.text = p.orden
        if (p.orden.length >= 3) nodo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
        nodo.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(cFondo)
            setStroke(Gala.dp(ctx, 1f), Gala.tono(ctx, 0x8CD9C08A))
        }
        v.findViewById<TextView>(R.id.hgpNombre).text = p.nombre
        v.findViewById<TextView>(R.id.hgpMonto).apply {
            text = p.monto
            setTextColor(if (p.conCifra) cTinta else cTenue)
        }
        v.findViewById<TextView>(R.id.hgpNumero).text = p.numero
        v.findViewById<TextView>(R.id.hgpMeta).text = p.meta
        v.findViewById<TextView>(R.id.hgpMontoRotulo).text = p.rotuloMonto
        if (privado) {
            v.findViewById<View>(R.id.hgpMonto).visibility = View.GONE
            v.findViewById<View>(R.id.hgpMontoRotulo).visibility = View.GONE
        }
        // v454 · La marca de hoy, la misma que en Clientes.
        val marca = if (privado) null else marcas.linea(p.clienteId, p.telefono)
        // v458 · Sin deuda: la etiqueta turquesa en lugar de la marca.
        if (p.sinDeuda.isNotEmpty()) GalaSinDeuda.etiqueta(v.findViewById(R.id.hgpMarca), p.sinDeuda)
        else GalaMarca.pintar(v.findViewById(R.id.hgpMarca), marca)
        v.contentDescription = if (privado) "Parada " + p.orden + ": " + p.nombre + ", número " + p.numero + ". " + p.meta
        else "Parada " + p.orden + ": " + p.nombre + ", número " + p.numero + ". " +
            p.meta + ". " + p.monto + (if (p.conCifra) ", pago requerido" else ", el banco no la mandó") +
            (if (p.sinDeuda.isNotEmpty()) ". " + p.sinDeuda.lowercase() else if (marca == null) "" else ". " + marca.leer)
        v.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            act.fichaGala(p.clienteId)
        }
        if (Gala.WHATSAPP_EN_HOY) {
            val whats = v.findViewById<View>(R.id.hgpWhats)
            whats.visibility = View.VISIBLE
            GalaWhatsApp.vestir(whats, v.findViewById(R.id.hgpWhatsIcono), p.telefono.any { it.isDigit() }, p.nombre) {
                GalaWhatsApp.abrir(act, p.telefono, p.clienteId)
            }
        }
        return v
    }
}
