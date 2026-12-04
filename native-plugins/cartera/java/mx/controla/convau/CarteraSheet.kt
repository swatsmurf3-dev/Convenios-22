package mx.controla.convau

import android.animation.ValueAnimator
import android.content.res.ColorStateList
import android.os.Bundle
import android.text.Spannable
import android.text.SpannableString
import android.text.style.ForegroundColorSpan
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.animation.DecelerateInterpolator
import androidx.appcompat.app.AppCompatActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.content.ContextCompat
import androidx.core.graphics.ColorUtils
import androidx.recyclerview.widget.GridLayoutManager
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import androidx.transition.AutoTransition
import androidx.transition.TransitionManager
import com.getcapacitor.JSObject
import com.google.android.material.appbar.AppBarLayout
import com.google.android.material.appbar.MaterialToolbar
import com.google.android.material.button.MaterialButton
import com.google.android.material.textfield.TextInputEditText
import org.json.JSONArray
import org.json.JSONObject

/**
 * Pantalla de Cartera — fusión de Dashboard + Clientes. Es Activity
 * porque reemplaza al botón "Clientes" del menú inferior: una pantalla
 * de navegación principal donde el gestor pasa tiempo real, no una
 * acción puntual que aparece y desaparece.
 *
 * CONTRATO DE DATOS (Regla del proyecto: JS calcula, Kotlin presenta)
 * — ver el comentario largo en CarteraSheetPlugin.kt. Esta Activity
 * SOLO recibe JSON ya armado, dos veces:
 *   1) Al abrirse, vía el buzón estático datosPendientes.
 *   2) Mientras está abierta, vía actualizarSiEstaAbierta().
 *
 * ═══════════════════════════════════════════════════════════════════
 * REFINAMIENTO VISUAL — QUÉ CAMBIÓ AQUÍ
 * ═══════════════════════════════════════════════════════════════════
 * · La cabecera vive en un AppBarLayout y se recoge al desplazar la
 *   lista de una colonia; el encabezado de la colonia se queda pegado.
 *   Al entrar y al salir se vuelve a desplegar a mano: si te dejo
 *   dentro con la cabecera recogida, entras a la colonia siguiente sin
 *   ver ni el buscador ni las cifras.
 * · Las seis cifras CUENTAN hasta su valor nuevo en cada actualización
 *   —es la señal de que llegó un cobro— y las cuatro de apoyo llevan
 *   el número claro y la palabra apagada en el mismo renglón.
 * · Los dos botones de filtro se pintan encendidos cuando filtran, en
 *   vez de decir su valor con el mismo aspecto siempre.
 * · El mapa recibe un solo color: la intensidad hace el trabajo.
 */
class CarteraSheet : AppCompatActivity(), CampanaNav.Propia {

    /** Los cuatro JSON que antes iban como extras del Intent. Va en el
     *  cuerpo de la Activity, NO dentro del companion object: ahí solo se
     *  alcanzaría como CarteraSheet.Companion.Datos y los plugins la usan
     *  como CarteraSheet.Datos. */
    data class Datos(
        val kpisJson: String,
        val gruposUrgenciaJson: String,
        val gruposZonaJson: String,
        val zonasDisponiblesJson: String
    )

    companion object {
        const val EXTRA_MODO_INICIAL = "modoInicial"

        /**
         * v428 · INTERRUPTOR DE EMERGENCIA DE «TODOS LOS CLIENTES · A–Z».
         *
         * Lo pidió Angel: ver a todos los clientes de todas las zonas en
         * orden alfabético y buscarlos por nombre («pongo Eduardo y van
         * apareciendo todos los Eduardo»). Hasta la v427 solo se llegaba a
         * un cliente tocando su colonia en el mapa, y la búsqueda solo
         * apagaba colonias.
         *
         * true  = el renglón «Todos los clientes · A–Z» encima del mapa y su
         *         lista (orden y textos de CarteraTodos).
         * false = la pantalla de la v427: el renglón y la lista se quedan
         *         en gone y la colonia no gana ninguna rama.
         */
        private const val LISTA_TODOS = true

        /**
         * v428 · escribir en el buscador ESTANDO EN EL MAPA abre la lista A–Z
         * ya filtrada. Va aparte porque es lo único que cambia una conducta
         * que ya existía (antes solo encendía colonias). false = el renglón
         * se queda, pero escribir en el mapa vuelve a solo encender colonias.
         * Solo cuenta con LISTA_TODOS.
         */
        private const val ABRIR_LISTA_AL_ESCRIBIR = true

        /** La «zona» de la lista A–Z en zonaActivaEnModoZona. No choca con
         *  __sin_zona__ (CarteraContrato.SIN_ZONA) ni con __ruta__ de Hoy. */
        private const val CLAVE_TODOS = "__todos__"

        /**
         * BUZÓN DE DATOS — no van por putExtra a propósito.
         *
         * Con carteras grandes el Intent REVIENTA: el Binder tiene un
         * buffer de ~1MB por proceso, la lista viaja duplicada (por
         * urgencia y por zona) y cada miniatura suma ~5KB de base64. Al
         * pasarse, Android no lanza un error visible: mata la app.
         *
         * Caso real (10-ago-2026, cartera de García): 467 clientes
         * importados encima de 314 → la app se cerraba al abrir Cartera,
         * en sus dos teléfonos, durante 4 horas.
         */
        @Volatile
        @JvmStatic var datosPendientes: Datos? = null

        @Volatile
        private var instanciaAbierta: CarteraSheet? = null

        /**
         * ¿Cartera ya está en pantalla? Sin esto se apilaban dos
         * Carteras (showView llama en cada navegación) y al cerrarse la
         * de encima, la de abajo quedaba huérfana: cobrabas y la
         * pantalla no se movía.
         */
        fun yaEstaAbierta(): Boolean {
            val i = instanciaAbierta ?: return false
            return !i.isFinishing && !i.isDestroyed
        }

        fun actualizarSiEstaAbierta(
            kpisJson: String,
            gruposUrgenciaJson: String,
            gruposZonaJson: String,
            zonasDisponiblesJson: String
        ) {
            // v537 · Gala.CAMBIOS_EN_FONDO: desde el hilo del repintado (CarteraDirecto) los
            // grupos se leen aquí, fuera de la pantalla, y al hilo principal solo llega lo ya
            // leído. Desde el hilo principal (JS, el buzón), como siempre.
            val abierta = instanciaAbierta ?: return
            if (Gala.CAMBIOS_EN_FONDO && android.os.Looper.myLooper() != android.os.Looper.getMainLooper()) {
                val t0 = System.nanoTime()
                val leido = try {
                    Leido(
                        kpisJson, parsearGrupos(gruposUrgenciaJson), parsearGrupos(gruposZonaJson),
                        parsearZonasDisponibles(zonasDisponiblesJson)
                    )
                } catch (err: Throwable) {
                    Traza.anota("CarteraSheet.leerEnFondo", err)
                    null
                }
                if (leido != null) {
                    val ms = (System.nanoTime() - t0) / 1_000_000L
                    msLeer = ms
                    if (ms > msLeerMax) msLeerMax = ms
                    leidosEnHilo++
                    abierta.runOnUiThread { instanciaAbierta?.aplicarLeido(leido) }
                    return
                }
            }
            abierta.runOnUiThread {
                instanciaAbierta?.aplicarActualizacion(
                    kpisJson, gruposUrgenciaJson, gruposZonaJson, zonasDisponiblesJson
                )
            }
        }

        // v537 · Lo que tarda Clientes con cada cambio: leer sus grupos (fuera de la pantalla, con
        // Gala.CAMBIOS_EN_FONDO) y aplicarlos (en la pantalla). Para Ajustes → Permisos.
        @Volatile private var leidosEnHilo = 0
        @Volatile private var msLeer = 0L
        @Volatile private var msLeerMax = 0L
        @Volatile private var aplicados = 0
        @Volatile private var msPantalla = 0L
        @Volatile private var msPantallaMax = 0L

        fun resumenLectura(): JSObject = JSObject().apply {
            put("enFondo", Gala.CAMBIOS_EN_FONDO)
            put("aplicados", aplicados)
            put("enHilo", leidosEnHilo)
            put("msLeer", msLeer)
            put("msLeerMax", msLeerMax)
            put("ms", msPantalla)
            put("msMax", msPantallaMax)
        }

        private fun medirEnPantalla(t0: Long) {
            val ms = (System.nanoTime() - t0) / 1_000_000L
            msPantalla = ms
            if (ms > msPantallaMax) msPantallaMax = ms
            aplicados++
        }

        // v537 · Leer los grupos no toca la pantalla: viven aquí para que el hilo del
        // repintado (actualizarSiEstaAbierta, Gala.CAMBIOS_EN_FONDO) los lea antes de
        // pasarle nada al hilo principal. Las mismas funciones de siempre, sin cambios.
        private fun parsearZonasDisponibles(json: String): List<String> {
            return try {
                val arr = JSONArray(json)
                (0 until arr.length()).map { arr.getString(it) }
            } catch (_: Exception) {
                emptyList()
            }
        }

        private fun parsearGrupos(json: String): List<GrupoZona> {
            return try {
                val arr = JSONArray(json)
                (0 until arr.length()).map { i ->
                    val o = arr.getJSONObject(i)
                    val clientesArr = o.optJSONArray("clientes") ?: JSONArray()
                    val clientes = (0 until clientesArr.length()).map { j ->
                        parsearCliente(clientesArr.getJSONObject(j))
                    }
                    GrupoZona(
                        zonaKey = o.optString("zonaKey", o.optString("zona", "")),
                        zonaTitulo = o.optString("zonaTitulo", o.optString("zona", "")),
                        hasVencidos = o.optBoolean("hasVencidos", o.optInt("vencidos", 0) > 0),
                        total = if (o.has("total")) o.optInt("total") else clientes.size,
                        pct = o.optDouble("pct", 0.0),
                        nivel = o.optString("nivel", "ok"),
                        clientes = clientes,
                        mapaX = if (o.isNull("mapaX")) null else o.optDouble("mapaX"),
                        mapaY = if (o.isNull("mapaY")) null else o.optDouble("mapaY"),
                        pendientes = o.optInt("pendientes", 0),
                        mapaPie = o.optString("mapaPie", ""),
                    )
                }
            } catch (_: Exception) {
                emptyList()
            }
        }

        private fun parsearCliente(o: JSONObject): ClienteCartera {
            return ClienteCartera(
                clienteId = o.optString("clienteId"),
                nombre = o.optString("nombre"),
                domicilio = o.optString("domicilio"),
                telefono = o.optString("telefono"),
                numCliente = o.optString("numCliente"),
                zona = o.optString("zona"),
                tipo = o.optString("tipo"),
                diaPago = o.optString("diaPago"),
                estado = o.optString("estado"),
                deudaTotal = o.optDouble("deudaTotal", 0.0),
                pagosRealizados = o.optInt("pagosRealizados", 0),
                numeroPagos = o.optInt("numeroPagos", 1),
                esNoContactable = o.optBoolean("esNoContactable", false),
                esEcoZona = o.optBoolean("esEcoZona", false),
                sinGps = o.optBoolean("sinGps", false),
                fotoMiniDataUrl = o.optString("fotoMiniDataUrl", "")
            )
        }

        fun cerrarSiEstaAbierta() {
            instanciaAbierta?.runOnUiThread {
                instanciaAbierta?.finish()
            }
        }

        /**
         * v418 · Los botones de filtro dicen lo que tiene JS («Ver los
         * vencidos» desde Hoy lo cambia con Cartera viva debajo). Solo
         * pinta los botones: no avisa a nadie.
         */
        fun ponerFiltrosSiEstaAbierta(f: CarteraContrato.Filtros) {
            instanciaAbierta?.runOnUiThread {
                try {
                    instanciaAbierta?.ponerFiltros(f)
                } catch (err: Throwable) {
                    Traza.anota("CarteraSheet.ponerFiltros", err)
                }
            }
        }
    }

    /**
     * v433 · Clientes en Gala (Gala.CLIENTES). Con el interruptor encendido
     * esta pantalla infla cr_cartera_gala.xml y le pasa todo a CarteraGala;
     * nada de lo de abajo (toolbar, mosaico, colonias, resumen) se crea.
     * Con el interruptor apagado queda en null y la pantalla es la v432.
     */
    private var gala: CarteraGala? = null

    private lateinit var toolbar: MaterialToolbar
    private lateinit var appBar: AppBarLayout
    private lateinit var listaUrgencia: RecyclerView
    private lateinit var adaptadorUrgencia: CarteraListaAdapter
    private lateinit var mosaicoZonas: RecyclerView
    private lateinit var adaptadorMosaico: CarteraMosaicoAdapter
    private lateinit var mapaZonas: MapaZonasView

    /**
     * El marco del mapa: fondo redondeado y recorte.
     *
     * Se oculta ESTE y no el TextureView de dentro, porque el fondo
     * vive aquí — ocultar solo el mapa dejaría un recuadro vacío con
     * borde donde no hay nada que ver.
     */
    private lateinit var mapaMarco: View
    private lateinit var listaZona: RecyclerView
    private lateinit var adaptadorZona: CarteraListaAdapter

    /** v428 · la lista A–Z: su propio RecyclerView y su propio adaptador,
     *  para no compartir con la colonia el renglón abierto ni la posición.
     *  Null con LISTA_TODOS apagado (ni se crea). */
    private var listaTodos: RecyclerView? = null
    private var adaptadorTodos: CarteraListaAdapter? = null

    /** v428 · kpis.total: toda la cartera, sin filtrar («N de 607»). */
    private var totalCartera = 0

    /** v428 · estado de presentación: la búsqueda con la que se pintó la
     *  lista A–Z por última vez (si cambió, vuelve arriba). */
    private var busquedaPintadaTodos: String? = null

    /** Zonas colapsadas en el modo urgencia — mismo criterio que
     *  _zonaAccAbierta['dash'] en JS: Set en memoria, sin persistencia. */
    private val zonasAbiertas = mutableSetOf<String>()

    /**
     * SE FUE EL SELECTOR "Por urgencia / Por zona". Cartera es el mapa;
     * dos formas de ver lo mismo obligaban a elegir antes de empezar.
     * El campo se queda fijo en "zona": lo consultan la visibilidad, el
     * estado vacío y el contrato con JS.
     */
    private val modoActual = "zona"
    private var zonaActivaEnModoZona: String? = null

    private var gruposUrgenciaActuales: List<GrupoZona> = emptyList()
    private var gruposZonaActuales: List<GrupoZona> = emptyList()

    /** Filtros — null = sin filtrar. Se notifican a JS vía
     *  "cambioFiltro"; Kotlin nunca filtra por su cuenta. */
    private var filtroEstado: String? = null
    private var filtroTipo: String? = null

    /** Escoger zona es tocarla en el mapa. Se conserva porque viaja en
     *  el contrato "cambioFiltro": manda cadena vacía, que JS ya
     *  interpreta como "todas". */
    private val filtroZona: String? = null
    private var zonasDisponibles: List<String> = emptyList()

    /** Valor anterior de cada cifra, para poder contar hasta el nuevo. */
    private val valoresKpi = HashMap<Int, Double>()
    private val animadoresKpi = HashMap<Int, ValueAnimator>()

    override fun onCreate(savedInstanceState: Bundle?) {
        // Mismo orden crítico ya verificado en Login y Ruta: setTheme()
        // ANTES de super.onCreate(), o no tiene efecto.
        setTheme(R.style.Theme_ConvAU)
        super.onCreate(savedInstanceState)
        // v419: restaurada por Android sin la app detrás → se relanza la app (ArranqueNativo).
        if (ArranqueNativo.relanzarSiRestauradaSinApp(this, savedInstanceState)) return
        if (Gala.CLIENTES) {
            montarGala(savedInstanceState)
            return
        }
        setContentView(R.layout.cr_cartera)

        findViewById<com.google.android.material.floatingactionbutton.FloatingActionButton>(
            R.id.crFabNuevo
        ).setOnClickListener {
            // v419: el formulario lo abre Kotlin (FormularioNativo); si no puede, el aviso a JS de siempre.
            if (!FormularioNativo.abrirNuevo(this)) CarteraSheetPlugin.notificar("nuevoCliente", JSObject())
        }

        // Acciones del desbordamiento.
        findViewById<MaterialToolbar>(R.id.crToolbar)
            .setOnMenuItemClickListener { item ->
                if (item.itemId == R.id.crAccNuevo) {
                    if (!FormularioNativo.abrirNuevo(this)) CarteraSheetPlugin.notificar("nuevoCliente", JSObject())
                    return@setOnMenuItemClickListener true
                }
                // El resumen no sale de JS: son las vistas que ya están
                // en pantalla, colgadas de otro padre mientras la hoja
                // está abierta. No hay evento que mandar.
                if (item.itemId == R.id.crAccResumen) {
                    abrirResumen()
                    return@setOnMenuItemClickListener true
                }
                false
            }

        ShellNav.instalar(this, ShellNav.TAB_CARTERA, true)

        appBar = findViewById(R.id.crAppBar)
        toolbar = findViewById(R.id.crToolbar)
        // v426: la flecha ← es un «atrás» a la vista: sin WebView va a Hoy,
        // igual que el atrás del sistema (atrasAHoy); con WebView, lo de siempre.
        toolbar.setNavigationOnClickListener { if (!ShellNav.atrasAHoy(this@CarteraSheet)) finish() }

        configurarKpis()
        // v418: ANTES de enganchar el buscador y pintar los botones, para
        // que arranquen con los filtros que tiene JS sin volver a avisarle.
        restaurarFiltros()
        configurarBusqueda()
        configurarFiltros()
        configurarListaUrgencia()
        configurarMosaicoZonas()
        configurarListaZona()
        configurarListaTodos()

        val modoInicial = intent.getStringExtra(EXTRA_MODO_INICIAL)
        if (modoInicial == "zona") {
            // (el modo ya siempre es zona)
        }

        // Los datos se toman del buzón estático y se limpia enseguida,
        // para no dejar la lista completa retenida en memoria.
        //
        // ═══ PERO SI ANDROID RECREÓ LA PANTALLA, EL BUZÓN YA ESTÁ VACÍO ═══
        //
        // Este buzón se llena una vez, al abrir, y se vacía al leerlo. Si
        // Android mata esta Activity en segundo plano y la recrea al
        // volver —cosa que hace, y más con la cámara de por medio—, aquí
        // llega null y se aplican "{}" y "[]": la cartera sale EN BLANCO.
        //
        // Y como nadie le pedía nada a JS, se quedaba así hasta salir y
        // volver a entrar. Ahora se piden de nuevo.
        val datos = datosPendientes
        datosPendientes = null
        if (datos == null && savedInstanceState != null) {
            pedirDatos()
        }
        aplicarActualizacion(
            datos?.kpisJson ?: "{}",
            datos?.gruposUrgenciaJson ?: "[]",
            datos?.gruposZonaJson ?: "[]",
            datos?.zonasDisponiblesJson ?: "[]"
        )
    }


    // ═══ v433 · CLIENTES EN GALA ═══════════════════════════════════════
    // El mismo ciclo que el camino de siempre (buzón, datos pedidos si
    // Android la recreó, atrás), con CarteraGala pintando. Ver PLAN-GALA.md.

    private fun montarGala(savedInstanceState: Bundle?) {
        setContentView(R.layout.cr_cartera_gala)
        val g = CarteraGala(this)
        gala = g
        g.montar()
        // Después de crear CarteraGala: CampanaNav le pasa el conteo al instalarse.
        ShellNav.instalar(this, ShellNav.TAB_CARTERA, true)

        // Atrás: en una lista vuelve al inicio; en el inicio, a Hoy (v426).
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (gala?.atras() == true) return
                if (ShellNav.atrasAHoy(this@CarteraSheet)) return
                isEnabled = false
                onBackPressedDispatcher.onBackPressed()
            }
        })

        // «Ver los vencidos» desde Hoy abre esa lista; otros filtros se quitan.
        try {
            g.arrancarCon(CarteraNavegacion.filtrosParaMostrar())
        } catch (err: Throwable) {
            Traza.anota("CarteraSheet.galaFiltros", err)
        }

        // El buzón, igual que el camino de siempre (ver onCreate).
        val datos = datosPendientes
        datosPendientes = null
        if (datos == null && savedInstanceState != null) pedirDatos()
        aplicarActualizacion(
            datos?.kpisJson ?: "{}",
            datos?.gruposUrgenciaJson ?: "[]",
            datos?.gruposZonaJson ?: "[]",
            datos?.zonasDisponiblesJson ?: "[]"
        )
    }

    /** Lo que pinta Gala cuando llegan datos: los mismos JSON, ya leídos. */
    private fun aplicarGala(g: CarteraGala, kpisJson: String, urgencia: List<GrupoZona>, zona: List<GrupoZona>) {
        val o = try { JSONObject(kpisJson) } catch (_: Exception) { JSONObject() }
        totalCartera = o.optInt("total", 0)
        g.aplicar(totalCartera, o.optInt("vencidos", 0), urgencia, zona)
    }

    /** Gala: tocar un cliente (renglón o reciente) abre su ficha, como siempre. */
    internal fun verFichaGala(clienteId: String) {
        val datos = JSObject()
        datos.put("clienteId", clienteId)
        ShellNav.fichaDirecta(this, clienteId)?.let { datos.put("fichaDirecta", it) }
        CarteraSheetPlugin.notificar("verFichaCliente", datos)
    }

    /** Gala: pide los datos otra vez (el inicio necesita la cartera sin filtros). */
    internal fun pedirDatosGala() {
        try {
            pedirDatos()
        } catch (err: Throwable) {
            Traza.anota("CarteraSheet.pedirDatosGala", err)
        }
    }

    /** Gala: el botón de nuevo cliente de la cabecera. */
    internal fun nuevoClienteGala() {
        if (!FormularioNativo.abrirNuevo(this)) CarteraSheetPlugin.notificar("nuevoCliente", JSObject())
    }

    // CampanaNav.Propia: en Gala el conteo va en la tarjeta «Pendientes».
    override fun campanaPropia(): Boolean = Gala.CLIENTES

    override fun pendientesCambiaron(n: Int) {
        gala?.pendientes(n)
    }

    override fun onResume() {
        super.onResume()
        // v474 · El mapa de Google de las zonas (MapView) sigue el ciclo de vida de la pantalla.
        gala?.alReanudar()
        try {
            gala?.alVolver()
        } catch (err: Throwable) {
            Traza.anota("CarteraSheet.galaAlVolver", err)
        }
    }

    override fun onPause() {
        super.onPause()
        gala?.alPausar()
    }

    override fun onLowMemory() {
        super.onLowMemory()
        gala?.pocaMemoria()
    }
    // ═══ fin de CLIENTES EN GALA (v433) ═════════════════════════════════

    override fun onStart() {
        super.onStart()
        instanciaAbierta = this
        Traza.anota("cartera.onStart", "act=${System.identityHashCode(this)}")
        gala?.alIniciar()
    }

    override fun onStop() {
        // AQUÍ NO SE SUELTA LA REFERENCIA.
        //
        // Estaba, y era la causa de que las pantallas se apilaran.
        // onStop corre cada vez que Cartera deja de VERSE — al abrir una
        // ficha encima, el panel de Pendientes o cualquier hoja—, no solo
        // al cerrarse. Cartera se declaraba cerrada estando viva detrás:
        //
        //   · al volver, abrirCartera creía que no había ninguna y
        //     lanzaba una SEGUNDA encima de la primera;
        //   · la de abajo quedaba viva e invisible, y había que dar atrás
        //     una vez por cada capa acumulada;
        //   · y al cerrarse la de encima, su limpieza ponía la referencia
        //     en null mientras la de abajo seguía en pantalla: huérfana,
        //     sin recibir actualizaciones. Cobrabas y no se movía.
        //
        // La referencia se suelta en onDestroy, que es cuando la pantalla
        // deja de existir de verdad.
        //
        // Los animadores sí se paran aquí: una cifra a medio contar sobre
        // una pantalla que no se ve sigue pidiendo repintados.
        animadoresKpi.values.forEach { it.cancel() }
        animadoresKpi.clear()
        gala?.alDetener()
        super.onStop()
    }

    override fun onDestroy() {
        Traza.anota("cartera.onDestroy", "act=${System.identityHashCode(this)} eraLaAbierta=${instanciaAbierta === this}")
        if (instanciaAbierta === this) instanciaAbierta = null
        // El mapa ya no lleva motor nativo detrás —se dibuja con Canvas—
        // así que destruir() solo para sus animaciones. Se sigue llamando
        // aquí y no en su onDetachedFromWindow: una vista se puede
        // desprender y volver a engancharse, y este es el único momento
        // en que se sabe que no vuelve.
        if (::mapaZonas.isInitialized) mapaZonas.destruir()
        gala?.destruir()
        super.onDestroy()
    }

    // ═══ CONFIGURACIÓN INICIAL DE VISTAS ═══

    private fun configurarBusqueda() {
        val campo = findViewById<TextInputEditText>(R.id.crBusqueda)
        campo.addTextChangedListener(SimpleTextWatcher { texto, insertados ->
            // v428: escribir o pegar (no borrar) en el mapa abre la lista
            // A–Z. Cuenta lo que ENTRÓ, no el largo: pegar «1600611» sobre
            // «rodriguez» deja el texto más corto y también es escribir.
            // Solo con el foco en el campo: lo escribe el gestor, no un
            // setText (restaurarFiltros pone el suyo antes de este oyente).
            if (LISTA_TODOS && ABRIR_LISTA_AL_ESCRIBIR && insertados > 0 && texto.isNotBlank() &&
                zonaActivaEnModoZona == null && campo.hasFocus()) {
                abrirTodos()
            }
            val datos = JSObject()
            datos.put("busqueda", texto)
            // v418: Kotlin repinta con la búsqueda si su compuerta deja; el
            // aviso a JS sale igual (CarteraNavegacion).
            CarteraNavegacion.cambioFiltro(datos)
        })
    }

    // ═══ v418 · LA PANTALLA ARRANCA CON LOS FILTROS DE JS ═══
    // JS conserva filtros y búsqueda al cerrar Cartera; la pantalla nueva
    // arrancaba en «Todos» y con la búsqueda vacía mientras la lista venía
    // filtrada. Ver CarteraNavegacion. Con su interruptor apagado no hay
    // filtros que restaurar y todo queda como en la v417.

    private fun restaurarFiltros() {
        try {
            val f = CarteraNavegacion.filtrosParaMostrar() ?: return
            filtroEstado = f.estado.ifEmpty { null }
            filtroTipo = f.tipo.ifEmpty { null }
            if (f.busqueda.isNotEmpty()) findViewById<TextInputEditText>(R.id.crBusqueda).setText(f.busqueda)
        } catch (err: Throwable) {
            Traza.anota("CarteraSheet.restaurarFiltros", err)
        }
    }

    private fun ponerFiltros(f: CarteraContrato.Filtros) {
        gala?.let { it.ponerFiltros(f); return }
        if (!::btnEstado.isInitialized) return
        filtroEstado = f.estado.ifEmpty { null }
        filtroTipo = f.tipo.ifEmpty { null }
        pintarFiltros()
    }
    // ═══ fin de LOS FILTROS DE JS (v418) ═══

    /**
     * ═══════════════════════════════════════════════════════════════
     * LOS FILTROS: DOS BOTONES QUE CICLAN
     * ═══════════════════════════════════════════════════════════════
     * Eran SIETE chips en una fila que se desplazaba: ocupaban 64dp
     * permanentes, se salían por la derecha y obligaban a leer siete
     * etiquetas para saber qué estaba puesto.
     *
     * Ahora son dos botones que ciclan y una ✕ que limpia. Cada botón
     * enseña el filtro activo, no las opciones.
     *
     * Y AHORA TAMBIÉN SE VE QUE FILTRAN: encendido (contenedor de
     * marca) cuando hay algo puesto, apagado y con borde cuando dice
     * "Todos". Antes los dos se veían igual filtraran o no, así que
     * había que leerlos para saberlo.
     */
    private val opcionesEstado = listOf(
        null to "Todos", "vencido" to "Vencidos",
        "activo" to "Activos", "liquidado" to "Liquidados",
    )
    private val opcionesTipo = listOf(
        null to "Convenio y Ruta", "convenio" to "Convenio", "ruta" to "Ruta",
    )
    private lateinit var btnEstado: MaterialButton
    private lateinit var btnTipo: MaterialButton
    private lateinit var btnLimpiar: MaterialButton
    private lateinit var contenedorFiltros: android.widget.LinearLayout

    /**
     * Abre el resumen prestándole el bloque que ya vive en el layout.
     */
    private fun abrirResumen() {
        val bloque = findViewById<View>(R.id.crResumenBloque) ?: return
        ResumenCarteraSheet(this, bloque).show()
    }

    /**
     * LAS SEIS CIFRAS SE GUARDAN, NO SE BUSCAN CADA VEZ.
     *
     * Mientras la hoja del resumen está abierta, crResumenBloque cuelga
     * del diálogo y NO del árbol de la Activity — así que el
     * findViewById de aquí dejaría de encontrarlas y animarCifra se
     * saldría por su rama nula. No revienta, pero la hoja enseñaría
     * cifras congeladas mientras se mira: justo el fallo que el
     * préstamo de vistas venía a evitar.
     *
     * Guardadas en el mapa, da igual de qué padre cuelguen.
     */
    private val vistasKpi = HashMap<Int, android.widget.TextView>()

    private fun configurarKpis() {
        for (id in intArrayOf(
            R.id.crKpiVencidos, R.id.crKpiPorCobrar, R.id.crKpiTotal,
            R.id.crKpiActivos, R.id.crKpiLiquidados, R.id.crKpiRutas,
        )) {
            findViewById<android.widget.TextView>(id)?.let { vistasKpi[id] = it }
        }
    }

    private fun configurarFiltros() {
        contenedorFiltros = findViewById(R.id.crFiltrosChips)
        contenedorFiltros.removeAllViews()
        val d = resources.displayMetrics.density

        fun crear(): MaterialButton = MaterialButton(
            this, null, com.google.android.material.R.attr.materialButtonOutlinedStyle
        ).apply {
            isAllCaps = false
            cornerRadius = (18 * d).toInt()
            minHeight = (36 * d).toInt()
            minWidth = 0
            insetTop = 0
            insetBottom = 0
            strokeWidth = (1 * d).toInt()
            textSize = 13f
            setPadding((14 * d).toInt(), 0, (14 * d).toInt(), 0)
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { marginEnd = (6 * d).toInt() }
        }

        btnEstado = crear().apply {
            setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                val i = opcionesEstado.indexOfFirst { o -> o.first == filtroEstado }
                val sig = opcionesEstado[(i + 1) % opcionesEstado.size]
                filtroEstado = sig.first
                pintarFiltros()
                notificarCambioFiltro()
            }
        }
        btnTipo = crear().apply {
            setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                val i = opcionesTipo.indexOfFirst { o -> o.first == filtroTipo }
                val sig = opcionesTipo[(i + 1) % opcionesTipo.size]
                filtroTipo = sig.first
                pintarFiltros()
                notificarCambioFiltro()
            }
        }
        btnLimpiar = crear().apply {
            text = "Limpiar ✕"
            setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                filtroEstado = null
                filtroTipo = null
                pintarFiltros()
                notificarCambioFiltro()
            }
        }

        contenedorFiltros.addView(btnEstado)
        contenedorFiltros.addView(btnTipo)
        contenedorFiltros.addView(btnLimpiar)
        pintarFiltros()
    }

    /** Cada botón dice qué está puesto y si está puesto; la ✕ solo
     *  aparece cuando hay algo que limpiar — un botón que no hace nada
     *  enseña a desconfiar de los botones. */
    private fun pintarFiltros() {
        btnEstado.text = opcionesEstado.firstOrNull { it.first == filtroEstado }?.second ?: "Todos"
        btnTipo.text = opcionesTipo.firstOrNull { it.first == filtroTipo }?.second ?: "Convenio y Ruta"
        encender(btnEstado, filtroEstado != null)
        encender(btnTipo, filtroTipo != null)

        val hayFiltro = filtroEstado != null || filtroTipo != null
        if (::contenedorFiltros.isInitialized) {
            TransitionManager.beginDelayedTransition(
                contenedorFiltros, AutoTransition().setDuration(220)
            )
        }
        btnLimpiar.visibility = if (hayFiltro) View.VISIBLE else View.GONE
        encender(btnLimpiar, false)
    }

    private fun encender(boton: MaterialButton, activo: Boolean) {
        if (activo) {
            boton.backgroundTintList = ColorStateList.valueOf(
                ContextCompat.getColor(this, R.color.cau_primary_container)
            )
            boton.setTextColor(ContextCompat.getColor(this, R.color.cau_on_primary_container))
            boton.strokeColor = ColorStateList.valueOf(
                ContextCompat.getColor(this, R.color.cau_primary_container)
            )
        } else {
            boton.backgroundTintList = ColorStateList.valueOf(
                ContextCompat.getColor(this, android.R.color.transparent)
            )
            boton.setTextColor(ContextCompat.getColor(this, R.color.cau_on_surface_muted))
            boton.strokeColor = ColorStateList.valueOf(
                ContextCompat.getColor(this, R.color.cau_outline_variant)
            )
        }
    }

    private fun notificarCambioFiltro() {
        val datos = JSObject()
        datos.put("estado", filtroEstado ?: "")
        datos.put("tipo", filtroTipo ?: "")
        datos.put("zona", filtroZona ?: "")
        // v418: Kotlin repinta con el filtro si su compuerta deja; el aviso
        // a JS sale igual (CarteraNavegacion).
        CarteraNavegacion.cambioFiltro(datos)
    }

    private fun configurarListaUrgencia() {
        listaUrgencia = findViewById(R.id.crListaUrgencia)
        listaUrgencia.layoutManager = LinearLayoutManager(this)
        adaptadorUrgencia = CarteraListaAdapter(
            onVerFicha = { notificarVerFicha(it) },
            onLlamar = { notificarLlamar(it) },
            onWhatsapp = { notificarWhatsapp(it) },
            onMenu = { notificarMenu(it) },
            onToggleZona = { zonaKey ->
                if (zonasAbiertas.contains(zonaKey)) zonasAbiertas.remove(zonaKey)
                else zonasAbiertas.add(zonaKey)
                adaptadorUrgencia.actualizarZonasAbiertas(zonasAbiertas)
            }
        )
        listaUrgencia.adapter = adaptadorUrgencia
    }

    private fun configurarMosaicoZonas() {
        mosaicoZonas = findViewById(R.id.crMosaicoZonas)
        mosaicoZonas.layoutManager = GridLayoutManager(this, 2)
        adaptadorMosaico = CarteraMosaicoAdapter(onAbrirZona = { grupo -> abrirZona(grupo) })
        mosaicoZonas.adapter = adaptadorMosaico

        // EL MAPA ES UN CONTROL: tocar una zona entra en ella, igual que
        // tocar su mosaico. Se delega en abrirZona(), el mismo camino que
        // ya existía — así el mapa no inventa una segunda forma de
        // navegar que pueda divergir.
        mapaMarco = findViewById(R.id.crMapaMarco)
        mapaZonas = findViewById(R.id.crMapaZonas)
        mapaZonas.onZonaTocada = { clave ->
            // v428: el vuelo dura 200 ms y el renglón A–Z está justo encima
            // del mapa. Si en ese lapso se abrió la lista, la colonia ya no
            // se abre (quedaba debajo, con la lista encima congelada).
            if (zonaActivaEnModoZona != CLAVE_TODOS) {
                gruposZonaActuales.firstOrNull { it.zonaKey == clave }?.let { abrirZona(it) }
            }
        }

        // ═══ SI EL MOTOR 3D NO ARRANCÓ ═══
        //
        // El mapa se retira y el mosaico de zonas —que sigue debajo,
        // completo y vivo— se queda con la pantalla. Es el interruptor
        // de emergencia de siempre, solo que aquí lo acciona el propio
        // fallo en vez de una constante.
        //
        // Y SE DICE, con el paso dentro del texto. Un hueco silencioso
        // donde debería estar el mapa es media tarde adivinando; un
        // renglón que dice "cargar la librería nativa · UnsatisfiedLink"
        // cierra la investigación de una vez.
        mapaZonas.problema()?.let { motivo ->
            mapaMarco.visibility = View.GONE
            Traza.avisa("MapaZonasView", "El mapa 3D no arrancó: " + motivo)
        }

        // ATRÁS DENTRO DE UNA ZONA VUELVE AL MAPA, no cierra Cartera. El
        // botón físico es el que se aprieta por instinto; sin esto
        // cerraba la pantalla entera.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (zonaActivaEnModoZona != null) { volverAMosaico(); return }
                // v426: sin WebView, atrás en Cartera va a Hoy, como hacía
                // JS («como cualquier app con pestañas»).
                if (ShellNav.atrasAHoy(this@CarteraSheet)) return
                isEnabled = false
                onBackPressedDispatcher.onBackPressed()
            }
        })

        findViewById<android.widget.ImageButton>(R.id.crBtnVolverZonas).setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            volverAMosaico()
        }
    }

    private fun configurarListaZona() {
        listaZona = findViewById(R.id.crListaZona)
        listaZona.layoutManager = LinearLayoutManager(this)
        adaptadorZona = CarteraListaAdapter(
            onVerFicha = { notificarVerFicha(it) },
            onLlamar = { notificarLlamar(it) },
            onWhatsapp = { notificarWhatsapp(it) },
            onMenu = { notificarMenu(it) },
            onToggleZona = null // ya está dentro de una sola zona
        )
        listaZona.adapter = adaptadorZona
    }

    /** v428 · el renglón de entrada y la lista A–Z. Con LISTA_TODOS apagado
     *  no se toca nada: las dos vistas se quedan en gone, como en el XML. */
    private fun configurarListaTodos() {
        if (!LISTA_TODOS) return
        val fila = findViewById<View>(R.id.crTodosFila)
        fila.visibility = View.VISIBLE
        fila.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            abrirTodos()
        }
        val lista = findViewById<RecyclerView>(R.id.crListaTodos)
        lista.layoutManager = LinearLayoutManager(this)
        val adaptador = CarteraListaAdapter(
            onVerFicha = { notificarVerFicha(it) },
            onLlamar = { notificarLlamar(it) },
            onWhatsapp = { notificarWhatsapp(it) },
            onMenu = { notificarMenu(it) },
            onToggleZona = null,
            alTocarFila = { ocultarTeclado() }
        )
        lista.adapter = adaptador
        listaTodos = lista
        adaptadorTodos = adaptador
    }

    // ═══ PUNTO ÚNICO DE ENTRADA — al abrir y en cada actualización ═══

    private fun aplicarActualizacion(
        kpisJson: String,
        gruposUrgenciaJson: String,
        gruposZonaJson: String,
        zonasDisponiblesJson: String
    ) {
        // v537 · Leer y aplicar por separado: aplicarLeido es lo de siempre con los grupos ya
        // leídos (aquí, o en el hilo del repintado con Gala.CAMBIOS_EN_FONDO). En Gala las zonas
        // disponibles no se usaban: no se leen, como antes.
        val t0 = System.nanoTime()
        aplicarLeido(
            Leido(
                kpisJson, parsearGrupos(gruposUrgenciaJson), parsearGrupos(gruposZonaJson),
                if (gala != null) emptyList() else parsearZonasDisponibles(zonasDisponiblesJson)
            ),
            t0
        )
    }

    /** v537 · Los cuatro datos de una actualización de Clientes, ya leídos. */
    private class Leido(
        val kpisJson: String,
        val urgencia: List<GrupoZona>,
        val zona: List<GrupoZona>,
        val zonasDisponibles: List<String>,
    )

    /** El punto único de entrada con los grupos ya leídos. `t0`: desde cuándo cuenta lo de la pantalla. */
    private fun aplicarLeido(l: Leido, t0: Long = System.nanoTime()) {
        try {
            aplicarGrupos(l)
        } finally {
            medirEnPantalla(t0)
        }
    }

    private fun aplicarGrupos(l: Leido) {
        gala?.let {
            aplicarGala(it, l.kpisJson, l.urgencia, l.zona)
            return
        }
        aplicarKpis(l.kpisJson)
        gruposUrgenciaActuales = l.urgencia
        gruposZonaActuales = l.zona
        zonasDisponibles = l.zonasDisponibles

        adaptadorUrgencia.actualizar(gruposUrgenciaActuales, zonasAbiertas)
        // El MOSAICO omite las zonas que el filtro dejó sin clientes. El
        // MAPA no: las dibuja apagadas, para no cambiar de forma al
        // filtrar. Por eso reciben listas distintas del mismo origen.
        adaptadorMosaico.actualizar(gruposZonaActuales.filter { it.clientes.isNotEmpty() })
        pintarMapaZonas()

        // v428: el renglón «Todos los clientes · A–Z» dice cuántos hay.
        if (LISTA_TODOS) pintarFilaTodos()

        // Si el gestor estaba dentro de una zona, se refresca esa misma
        // zona con los datos nuevos (por ejemplo, tras registrar un
        // cobro) — sin regresarlo al mapa sin necesidad.
        // v428: la lista A–Z se repinta en su sitio (no está en gruposZona).
        val activa = zonaActivaEnModoZona
        if (LISTA_TODOS && activa == CLAVE_TODOS) pintarTodos(animar = false)
        else activa?.let { zonaKey ->
            val grupo = gruposZonaActuales.firstOrNull { it.zonaKey == zonaKey }
            if (grupo != null) {
                adaptadorZona.actualizar(listOf(grupo), emptySet())
                findViewById<android.widget.TextView>(R.id.crZonaConteo).text =
                    "${grupo.clientes.size} de ${grupo.total}"
                pintarPuntoZona(grupo)

                // Un filtro puede dejar la zona abierta sin un solo
                // cliente. Antes te quedabas dentro mirando una lista en
                // blanco, sin nada que dijera por qué.
                findViewById<View>(R.id.crZonaVacia).visibility =
                    if (grupo.clientes.isEmpty()) View.VISIBLE else View.GONE
            }
        }

        actualizarVisibilidadPorModo()
    }

    /**
     * LAS CIFRAS CUENTAN HASTA SU VALOR NUEVO.
     *
     * Los datos llegan solos desde Firebase y la pantalla se
     * actualizaba en silencio: cobrabas y el número simplemente ya era
     * otro. Contando, el cambio tiene autor. La primera pintada no se
     * anima —no hay desde dónde contar— y si el valor no cambió,
     * tampoco.
     */
    private fun aplicarKpis(kpisJson: String) {
        val o = try { JSONObject(kpisJson) } catch (_: Exception) { JSONObject() }
        totalCartera = o.optInt("total", 0)
        animarCifra(R.id.crKpiVencidos, o.optInt("vencidos", 0).toDouble()) {
            it.toInt().toString()
        }
        animarCifra(R.id.crKpiPorCobrar, o.optDouble("porCobrar", 0.0)) {
            formatearMonto(it)
        }
        animarCifra(R.id.crKpiTotal, o.optInt("total", 0).toDouble()) {
            cifraConRotulo(it.toInt(), "total")
        }
        animarCifra(R.id.crKpiActivos, o.optInt("activos", 0).toDouble()) {
            cifraConRotulo(it.toInt(), "activos")
        }
        animarCifra(R.id.crKpiLiquidados, o.optInt("liquidados", 0).toDouble()) {
            cifraConRotulo(it.toInt(), "liquidados")
        }
        animarCifra(R.id.crKpiRutas, o.optInt("rutas", 0).toDouble()) {
            cifraConRotulo(it.toInt(), "rutas")
        }
    }

    /** "341 total" en un solo TextView: el número claro y la palabra
     *  apagada. El rótulo encima del número obligaba a saltar la vista
     *  arriba y abajo cuatro veces, y costaba un renglón entero. */
    private fun cifraConRotulo(numero: Int, rotulo: String): CharSequence {
        val texto = "$numero $rotulo"
        val s = SpannableString(texto)
        s.setSpan(
            ForegroundColorSpan(ContextCompat.getColor(this, R.color.cau_on_surface)),
            0, numero.toString().length, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE
        )
        return s
    }

    private fun animarCifra(id: Int, nuevo: Double, pinta: (Double) -> CharSequence) {
        val tv = vistasKpi[id] ?: findViewById<android.widget.TextView>(id) ?: return
        val anterior = valoresKpi[id]
        valoresKpi[id] = nuevo
        animadoresKpi.remove(id)?.cancel()
        if (anterior == null || anterior == nuevo) {
            tv.text = pinta(nuevo)
            return
        }
        val anim = ValueAnimator.ofFloat(anterior.toFloat(), nuevo.toFloat()).apply {
            duration = 560
            interpolator = DecelerateInterpolator()
            addUpdateListener { tv.text = pinta((it.animatedValue as Float).toDouble()) }
        }
        animadoresKpi[id] = anim
        anim.start()
    }

    // ═══ NAVEGACIÓN DE MODO Y ZONA ═══

    private fun actualizarVisibilidadPorModo() {
        // Cartera es el mapa: el contenedor de zonas siempre visible y
        // la lista por urgencia oculta. El RecyclerView de urgencia se
        // conserva enlazado —no borrado— porque el camino sigue completo
        // abajo, y un findViewById que devuelve null revienta.
        listaUrgencia.visibility = View.GONE
        findViewById<View>(R.id.crModoZonaContenedor).visibility = View.VISIBLE

        val vacio = findViewById<View>(R.id.crVacio)
        val hayContenido = if (zonaActivaEnModoZona != null) {
            true
        } else {
            // No basta con que HAYA zonas: el mapa recibe siempre el
            // catálogo completo, incluidas las que el filtro dejó sin
            // clientes, así que la lista nunca está vacía.
            gruposZonaActuales.any { it.clientes.isNotEmpty() }
        }
        vacio.visibility = if (hayContenido) View.GONE else View.VISIBLE
        // v428: la lupa del mapa quedaba muda (crVacioTexto nunca se
        // escribía). Ahora dice por qué no hay nada (§8). Va fuera de
        // LISTA_TODOS: es un silencio de antes, no parte de la lista.
        if (!hayContenido) {
            findViewById<android.widget.TextView>(R.id.crVacioTexto).text =
                CarteraTodos.textoVacio(busquedaActual(), etiquetaEstado(), etiquetaTipo(), totalCartera)
        }
    }

    /**
     * Reparte las zonas entre el mapa y el renglón de sin ubicar.
     *
     * El renglón NO es adorno: el mapa es un CONTROL, así que una zona
     * que no está dibujada sería una zona a la que el dedo no puede
     * llegar — y "Sin zona" suele ser la más cargada del día. Van ahí
     * las que no tienen posición y las que la traen fuera del recuadro:
     * un punto en 1.4 dibujaría una celda que se come a sus vecinas.
     */
    private fun pintarMapaZonas() {
        val ubicadas = ArrayList<MapaZonasView.Zona>()
        val sinUbicar = ArrayList<GrupoZona>()

        for (g in gruposZonaActuales) {
            val x = g.mapaX
            val y = g.mapaY
            if (x == null || y == null || x !in 0.0..1.0 || y !in 0.0..1.0) {
                sinUbicar.add(g)
                continue
            }
            ubicadas.add(
                MapaZonasView.Zona(
                    clave = g.zonaKey,
                    nombre = g.zonaTitulo,
                    x = x,
                    y = y,
                    pendientes = g.pendientes,
                    total = g.total,
                    pie = g.mapaPie,
                    nivel = g.nivel,
                    color = ContextCompat.getColor(this, colorDeNivel(g)),
                    activa = g.clientes.isNotEmpty(),
                )
            )
        }

        // Si el filtro no dejó NINGUNA zona con clientes, el mapa entero
        // sería quince celdas apagadas encima del cartel de "no hay
        // nada". Un mapa donde no se puede tocar nada no es un control.
        // El motivo se vuelve a preguntar aquí y no se guarda en una
        // bandera: esta función corre en cada actualización y sería el
        // sitio exacto donde una visibilidad puesta en onCreate se
        // deshace sola.
        val hayActivas = ubicadas.any { it.activa }
        mapaMarco.visibility =
            if (ubicadas.isEmpty() || !hayActivas || mapaZonas.problema() != null) View.GONE
            else View.VISIBLE
        mapaZonas.aplicar(ubicadas)

        // ═══ EL RESALTE NO SE CALCULA AQUÍ ═══
        //
        // El paquete traía un paso que recorría los clientes con un
        // predicado coincide() del lado de Kotlin. Ese predicado NO
        // existe: la búsqueda se delega entera a JS por cambioFiltro, y
        // escribirlo habría puesto el criterio de búsqueda en dos
        // sitios que divergen el día que uno cambie.
        //
        // No hace falta. Cuando hay texto en el campo, JS ya devuelve
        // los grupos con los clientes no coincidentes fuera, así que
        // `activa` YA dice qué colonia coincide. Se resalta con eso.
        // Va después de aplicar() a propósito: aplicar puede
        // reconstruir la maqueta, y reconstruir repone los colores de
        // origen.
        val hayBusqueda = findViewById<TextInputEditText>(R.id.crBusqueda)
            .text?.isNotBlank() == true
        mapaZonas.resaltar(
            if (hayBusqueda) ubicadas.filter { it.activa }.map { it.clave }.toSet() else null
        )

        val fila = findViewById<android.widget.LinearLayout>(R.id.crSinUbicar)
        val scroll = findViewById<View>(R.id.crSinUbicarScroll)
        fila.removeAllViews()
        val visibles = sinUbicar.count { it.clientes.isNotEmpty() }
        scroll.visibility = if (visibles == 0) View.GONE else View.VISIBLE

        val d = resources.displayMetrics.density
        // Las vacías tampoco aparecen aquí: el renglón existe para
        // llegar a zonas reales, no para ofrecer callejones sin salida.
        for (g in sinUbicar.filter { it.clientes.isNotEmpty() }) {
            val chip = MaterialButton(
                this, null, com.google.android.material.R.attr.materialButtonOutlinedStyle
            )
            chip.text = "${g.zonaTitulo}  ${g.pendientes}"
            chip.isAllCaps = false
            chip.cornerRadius = (18 * d).toInt()
            chip.insetTop = 0
            chip.insetBottom = 0
            chip.minWidth = 0
            chip.minHeight = (36 * d).toInt()
            chip.strokeWidth = (1 * d).toInt()
            chip.textSize = 13f
            chip.setPadding((13 * d).toInt(), 0, (13 * d).toInt(), 0)
            chip.setTextColor(ContextCompat.getColor(this, R.color.cau_on_surface))
            chip.strokeColor = ColorStateList.valueOf(
                ContextCompat.getColor(this, R.color.cau_outline)
            )
            chip.backgroundTintList = ColorStateList.valueOf(
                ContextCompat.getColor(this, R.color.cau_surface_container_high)
            )
            chip.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                abrirZona(g)
            }
            val lp = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,
            )
            lp.marginEnd = (6 * d).toInt()
            fila.addView(chip, lp)
        }
    }

    /**
     * El color de la zona en el mapa.
     *
     * Antes eran tres (verde/ámbar/rojo) y además la transparencia
     * subía con la carga: el mismo dato dicho dos veces, y el mapa se
     * leía como manchas. Ahora todas mandan el mismo rojo y la
     * intensidad la calcula el mapa con pendientes/total — un solo
     * gradiente, que es lo que un mapa de calor debe ser.
     */
    @Suppress("UNUSED_PARAMETER")
    /**
     * El color de la zona en el mapa, con el MISMO criterio que usaba el
     * mosaico: el nivel según qué porcentaje de los COBRABLES va vencido.
     *
     * Estuvo devuelto a `= R.color.cau_peligro` a secas —rojo siempre— y
     * por eso el mapa salía entero rojo aunque no hubiera un solo
     * vencido. Con el filtro en Ruta, donde por definición nadie puede
     * estar vencido, seguía todo rojo: ahí se vio.
     *
     * Los de ruta no cuentan como cobrables porque no tienen calendario
     * que incumplir; ese cálculo lo hace JS y aquí solo se traduce.
     */
    private fun colorDeNivel(g: GrupoZona): Int = when (g.nivel) {
        "bad" -> R.color.cau_peligro
        "warn" -> R.color.cau_atencion
        else -> R.color.cau_exito
    }

    /** El punto junto al nombre de la colonia sigue el mismo criterio
     *  que el mapa: rojo, más intenso cuanto más falta. Sin vencidos se
     *  apaga a gris. */
    private fun pintarPuntoZona(grupo: GrupoZona) {
        val punto = findViewById<View>(R.id.crZonaDot)
        // El punto sigue el mismo criterio que el mapa: mismo nivel,
        // mismo color. Dos señales del mismo dato que no coincidan
        // enseñan a no fiarse de ninguna.
        //
        // Antes dividía pendientes entre el TOTAL, y con 318 clientes de
        // ruta sobre 341 eso daba casi cero siempre: el punto salía del
        // mismo rojo pálido en todas las colonias.
        val color = ContextCompat.getColor(this, colorDeNivel(grupo))
        punto.backgroundTintList = ColorStateList.valueOf(color)
    }

    private fun abrirZona(grupo: GrupoZona) {
        zonaActivaEnModoZona = grupo.zonaKey
        findViewById<View>(R.id.crNivelZonas).visibility = View.GONE

        // La cabecera pudo quedar recogida de la colonia anterior: se
        // despliega, o entrarías sin ver ni el buscador ni las cifras.
        appBar.setExpanded(true, true)
        findViewById<View>(R.id.crZonaDetalleHead).visibility = View.VISIBLE

        // La zona ENTRA desvaneciéndose y subiendo un poco, justo cuando
        // el mapa termina de acercarse y desaparecer. Sin esto había un
        // salto seco entre las dos pantallas y el acercamiento no servía
        // de nada: se veía el esfuerzo y no el resultado.
        val detalle = findViewById<View>(R.id.crZonaDetalle)
        detalle.visibility = View.VISIBLE
        detalle.alpha = 0f
        detalle.translationY = 24f * resources.displayMetrics.density
        detalle.animate()
            .alpha(1f).translationY(0f)
            .setDuration(240)
            .setInterpolator(DecelerateInterpolator())
            .start()

        findViewById<android.widget.TextView>(R.id.crZonaNombre).text = grupo.zonaTitulo
        findViewById<android.widget.TextView>(R.id.crZonaConteo).text =
            "${grupo.clientes.size} de ${grupo.total}"
        // v428: «Todos» oculta el punto (no dice nada de toda la cartera).
        findViewById<View>(R.id.crZonaDot).visibility = View.VISIBLE
        pintarPuntoZona(grupo)
        adaptadorZona.actualizar(listOf(grupo), emptySet())
        listaZona.scrollToPosition(0)
    }

    // ═══ v428 · TODOS LOS CLIENTES · A–Z ═══
    // El orden, los textos y el vacío los resuelve CarteraTodos (contrato
    // puro con espejo y JUnit); aquí solo se pinta. La entrada es
    // gruposUrgencia, que ya llega filtrado por la búsqueda y los filtros
    // (CarteraContrato.armar): la lista no filtra por su cuenta, así que el
    // mapa encendido, la colonia y la lista obedecen a la misma regla.

    /** Lo que se pasa a CarteraTodos y, en el mismo índice, su cliente. */
    private fun entradasDeTodos(): Pair<List<CarteraTodos.Entrada>, List<ClienteCartera>> {
        val entradas = ArrayList<CarteraTodos.Entrada>()
        val clientes = ArrayList<ClienteCartera>()
        for (g in gruposUrgenciaActuales) {
            for (c in g.clientes) {
                entradas.add(CarteraTodos.Entrada(c.clienteId, c.nombre, c.numCliente, g.zonaKey, g.zonaTitulo))
                clientes.add(c)
            }
        }
        return entradas to clientes
    }

    /** Las etiquetas de los botones de filtro; "" = sin filtro. */
    private fun etiquetaEstado(): String =
        if (filtroEstado == null) "" else opcionesEstado.firstOrNull { it.first == filtroEstado }?.second ?: ""

    private fun etiquetaTipo(): String =
        if (filtroTipo == null) "" else opcionesTipo.firstOrNull { it.first == filtroTipo }?.second ?: ""

    private fun busquedaActual(): String =
        findViewById<TextInputEditText>(R.id.crBusqueda).text?.toString() ?: ""

    /** El renglón de entrada: «Todos los clientes · A–Z» y la cifra. */
    private fun pintarFilaTodos() {
        val (entradas, _) = entradasDeTodos()
        val et = etiquetaEstado()
        val tt = etiquetaTipo()
        val n = CarteraTodos.cuantos(entradas)
        findViewById<android.widget.TextView>(R.id.crTodosFilaTitulo).text = CarteraTodos.entrada(et, tt)
        findViewById<android.widget.TextView>(R.id.crTodosFilaConteo).text = CarteraTodos.conteo(n, totalCartera)
        // Lo mismo que se ve, con el filtro: «Todos · Vencidos de la A a la Z, 12 de 607».
        findViewById<View>(R.id.crTodosFila).contentDescription =
            CarteraTodos.titulo(et, tt) + " de la A a la Z, " + CarteraTodos.conteo(n, totalCartera)
    }

    private fun abrirTodos() {
        if (!LISTA_TODOS) return
        zonaActivaEnModoZona = CLAVE_TODOS
        findViewById<View>(R.id.crNivelZonas).visibility = View.GONE
        findViewById<View>(R.id.crZonaDetalle).visibility = View.GONE

        // Igual que una colonia: la cabecera se despliega (buscador a la
        // vista) y el encabezado pegado dice dónde estás.
        appBar.setExpanded(true, true)
        findViewById<View>(R.id.crZonaDetalleHead).visibility = View.VISIBLE
        findViewById<View>(R.id.crZonaDot).visibility = View.GONE

        val todos = findViewById<View>(R.id.crTodos)
        todos.visibility = View.VISIBLE
        todos.alpha = 0f
        todos.translationY = 24f * resources.displayMetrics.density
        todos.animate()
            .alpha(1f).translationY(0f)
            .setDuration(240)
            .setInterpolator(DecelerateInterpolator())
            .start()

        busquedaPintadaTodos = null
        pintarTodos(animar = true)
        listaTodos?.scrollToPosition(0)
        // La lupa del mapa (crVacio) se apaga: dentro de la lista habla crTodosVacio.
        actualizarVisibilidadPorModo()
    }

    /** Pinta la lista A–Z con lo último que llegó. `animar` solo al abrirla. */
    private fun pintarTodos(animar: Boolean) {
        val adaptador = adaptadorTodos ?: return
        val (entradas, clientes) = entradasDeTodos()
        val renglones = CarteraTodos.ordenar(entradas)
        adaptador.actualizarTodos(renglones.map { clientes[it.indice] to it }, animar)

        val et = etiquetaEstado()
        val tt = etiquetaTipo()
        val b = busquedaActual()
        findViewById<android.widget.TextView>(R.id.crZonaNombre).text = CarteraTodos.titulo(et, tt)
        findViewById<android.widget.TextView>(R.id.crZonaConteo).text =
            CarteraTodos.conteo(renglones.size, totalCartera)

        val vacio = findViewById<android.widget.TextView>(R.id.crTodosVacio)
        if (renglones.isEmpty()) {
            vacio.text = CarteraTodos.textoVacio(b, et, tt, totalCartera)
            vacio.visibility = View.VISIBLE
        } else {
            vacio.visibility = View.GONE
        }

        // Cambió lo buscado: la lista vuelve arriba. Un repintado sin
        // cambio de texto (un cobro) no la mueve.
        if (busquedaPintadaTodos != null && busquedaPintadaTodos != b) listaTodos?.scrollToPosition(0)
        busquedaPintadaTodos = b
    }

    /** Al tocar un renglón de la lista A–Z: el teclado abierto tapaba
     *  Llamar y WhatsApp del panel. */
    private fun ocultarTeclado() {
        try {
            val campo = findViewById<View>(R.id.crBusqueda)
            (getSystemService(INPUT_METHOD_SERVICE) as? android.view.inputmethod.InputMethodManager)
                ?.hideSoftInputFromWindow(campo.windowToken, 0)
            campo.clearFocus()
        } catch (err: Throwable) {
            Traza.anota("CarteraSheet.ocultarTeclado", err)
        }
    }

    private fun volverAMosaico() {
        // La animación de entrada del detalle puede seguir corriendo si
        // se vuelve enseguida. Se corta y se repone la vista, o quedaría
        // a medio desvanecer la próxima vez que se abra.
        val detalle = findViewById<View>(R.id.crZonaDetalle)
        detalle.animate().cancel()
        detalle.alpha = 1f
        detalle.translationY = 0f

        // El mapa quedó acercado y casi transparente: se devuelve a su
        // escala y su opacidad para ver el reparto completo.
        mapaZonas.reiniciarZoom()
        zonaActivaEnModoZona = null
        detalle.visibility = View.GONE
        // v428: también se sale de «Todos los clientes · A–Z».
        findViewById<View>(R.id.crTodos).apply { animate().cancel(); alpha = 1f; translationY = 0f; visibility = View.GONE }
        findViewById<View>(R.id.crZonaDetalleHead).visibility = View.GONE
        findViewById<View>(R.id.crNivelZonas).visibility = View.VISIBLE
        appBar.setExpanded(true, true)
        // v428: dentro de la lista la lupa del mapa no se recalcula; al
        // volver de una búsqueda sin resultados el mapa quedaba en blanco,
        // sin el «Nadie coincide…». Con LISTA_TODOS apagado, como la v427.
        if (LISTA_TODOS) actualizarVisibilidadPorModo()
    }

    // ═══ ACCIONES — Kotlin resuelve llamar/WhatsApp directo (sistema
    //     puro, ver CarteraSheetPlugin.kt); todo lo demás delega a JS ═══

    private fun notificarVerFicha(cliente: ClienteCartera) {
        val datos = JSObject()
        datos.put("clienteId", cliente.clienteId)
        // v417: la ficha directa. Con la compuerta abierta Kotlin ya la
        // abrió y el aviso lleva su turno (JS la completa en sitio).
        ShellNav.fichaDirecta(this, cliente.clienteId)?.let { datos.put("fichaDirecta", it) }
        CarteraSheetPlugin.notificar("verFichaCliente", datos)
    }

    private fun notificarLlamar(cliente: ClienteCartera) {
        if (cliente.telefono.isBlank()) return
        val intent = android.content.Intent(
            android.content.Intent.ACTION_DIAL,
            android.net.Uri.parse("tel:${cliente.telefono}")
        )
        startActivity(intent)
    }

    private fun notificarWhatsapp(cliente: ClienteCartera) {
        if (cliente.telefono.isBlank()) return
        val soloDigitos = cliente.telefono.filter { it.isDigit() }
        val intent = android.content.Intent(
            android.content.Intent.ACTION_VIEW,
            android.net.Uri.parse("https://wa.me/52$soloDigitos")
        )
        startActivity(intent)
    }

    private fun notificarMenu(cliente: ClienteCartera) {
        // ═══ v418 (ficha): el menú del cliente es nativo ═══
        // El de JS era HTML dentro del WebView, debajo de esta pantalla.
        // Si Kotlin no puede armarlo igual (AccionesFicha.menuCliente),
        // sale el aviso de siempre.
        if (ShellNav.menuCliente(this, cliente.clienteId) { notificarVerFicha(cliente) }) return
        // ═══ fin v418 (ficha) ═══
        val datos = JSObject()
        datos.put("clienteId", cliente.clienteId)
        CarteraSheetPlugin.notificar("menuCliente", datos)
    }
    /**
     * Datos NUEVOS sobre una pantalla que ya existía.
     *
     * Con singleTop + FLAG_ACTIVITY_REORDER_TO_FRONT, tocar la barra
     * REUSA esta Activity en vez de crear otra — que es justo lo que
     * evita que se apilen. Pero al reusarse onCreate NO vuelve a correr,
     * así que sin esto la pantalla se quedaría con los datos de la vez
     * anterior: Mensaje abriría el cliente viejo, Ajustes el panel que
     * no era.
     *
     * setIntent() además actualiza el intent que verá el resto de la
     * clase, no solo esta llamada.
     */
    /**
     * Sin datos en el buzón (Android la recreó, o se reusó desde la barra):
     * se piden a JS como siempre, o —sin WebView— los repinta Kotlin con la
     * cartera nativa (v419, ArranqueNativo).
     */
    private fun pedirDatos() {
        // Después de onCreate: repintar pide la pantalla ya registrada como abierta.
        if (ArranqueNativo.sinJs()) android.os.Handler(android.os.Looper.getMainLooper()).post { CarteraDirecto.alCambiarLaCarteraNativa() }
        else CarteraSheetPlugin.notificar("carteraPideDatos", JSObject())
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        try {
            // EXTRA_MODO_INICIAL ya no hace nada (el modo siempre es
            // zona), así que aquí no hay extras que reaplicar. Lo que sí
            // hace falta es pedir los datos: el buzón estático se vació
            // al abrir la primera vez, y al reusar la pantalla no queda
            // nada que pintar.
            pedirDatos()
        } catch (err: Throwable) {
            Traza.anota("CarteraSheet.onNewIntent", err)
        }
    }
}

/** Modelo de un grupo (de zona, tanto en modo urgencia como modo zona) — sin lógica, solo lo que JS ya calculó. */
data class GrupoZona(
    val zonaKey: String,
    val zonaTitulo: String,
    val hasVencidos: Boolean,
    val total: Int,
    val pct: Double,
    val nivel: String,
    val clientes: List<ClienteCartera>,
    /**
     * Dónde va la zona en el mapa, 0..1. NULL cuando no tiene sitio —
     * "Sin zona", o una colonia nueva que todavía nadie colocó. Esas NO
     * desaparecen: salen en el renglón de sin ubicar.
     */
    val mapaX: Double? = null,
    val mapaY: Double? = null,
    /** Vencidos de la zona. Es lo que el mapa pinta. Lo cuenta JS. */
    val pendientes: Int = 0,
    /** El renglón chico bajo el nombre en el mapa. Ya redactado por JS. */
    val mapaPie: String = "",
)

/** Modelo de un cliente dentro de Cartera — sin lógica, solo los campos que JS ya calculó. */
data class ClienteCartera(
    val clienteId: String,
    val nombre: String,
    val domicilio: String,
    val telefono: String,
    val numCliente: String,
    val zona: String,
    val tipo: String,
    val diaPago: String,
    val estado: String,
    val deudaTotal: Double,
    val pagosRealizados: Int,
    val numeroPagos: Int,
    val esNoContactable: Boolean,
    val esEcoZona: Boolean,
    val sinGps: Boolean,
    val fotoMiniDataUrl: String
)

/**
 * TextWatcher mínimo — Kotlin exige implementar los 3 métodos de la
 * interfaz aunque solo se use uno; esta clase evita repetir los 2
 * vacíos cada vez que se necesita un solo callback de texto.
 */
/** `insertados` (v428): cuántos caracteres entraron en este cambio; 0 al borrar. */
class SimpleTextWatcher(private val onChanged: (String, Int) -> Unit) : android.text.TextWatcher {
    override fun afterTextChanged(s: android.text.Editable?) {}
    override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
    override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
        onChanged(s?.toString() ?: "", count)
    }


}
