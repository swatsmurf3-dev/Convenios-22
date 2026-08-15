package mx.controla.convau

import android.app.AlertDialog
import android.os.Bundle
import android.view.View
import androidx.appcompat.app.AppCompatActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.GridLayoutManager
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.getcapacitor.JSObject
import com.google.android.material.appbar.MaterialToolbar
import com.google.android.material.button.MaterialButton
import com.google.android.material.textfield.TextInputEditText
import org.json.JSONArray
import org.json.JSONObject

/**
 * Pantalla de Cartera — cuarta pantalla nativa completa de la
 * migración, fusión de Dashboard + Clientes. A diferencia de Login
 * (BottomSheetDialogFragment) y Ruta (Activity por el MapView),
 * Cartera es Activity por una razón distinta: reemplaza directamente
 * el botón "Clientes" del menú inferior — es una pantalla de
 * navegación principal donde el gestor pasa tiempo real, no una
 * acción puntual que aparece y desaparece.
 *
 * CONTRATO DE DATOS (Regla del proyecto: JS calcula, Kotlin presenta)
 * — ver el comentario largo en CarteraSheetPlugin.kt para el detalle
 * completo. Esta Activity SOLO recibe JSON ya armado, dos veces:
 *   1) Al abrirse, vía los extras del Intent (mostrarCartera()).
 *   2) Mientras está abierta, vía actualizarSiEstaAbierta() — llamado
 *      por CarteraSheetPlugin.actualizarCartera(), cada vez que JS
 *      recalcula tras un cambio de Firebase o de filtro.
 *
 * Los dos modos ("Por urgencia" / "Por zona") viven en la misma
 * pantalla, alternados por visibility — mismo patrón que
 * #cli2-zonas-view/#cli2-clientes-view ya usa en el HTML, sin
 * necesitar Fragments anidados ni Navigation Component para algo tan
 * simple como 2-3 contenedores que se muestran/ocultan.
 */
class CarteraSheet : AppCompatActivity() {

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
        // Solo modoInicial sigue viajando por Intent: es un string corto y
        // no crece con el tamaño de la cartera.
        const val EXTRA_MODO_INICIAL = "modoInicial"

        /**
         * BUZÓN DE DATOS — no van por putExtra a propósito.
         *
         * Antes los cuatro JSON viajaban dentro del Intent. Con carteras
         * grandes eso REVIENTA: el Binder de Android tiene un buffer de
         * ~1MB por proceso, y la lista de clientes viaja DUPLICADA (una vez
         * agrupada por urgencia y otra por zona), más ~5KB de base64 por
         * cada miniatura de foto. Al pasarse, Android no lanza un error
         * visible: mata la app entera.
         *
         * Caso real (10-ago-2026, cartera de García): 467 clientes
         * importados encima de 314 existentes → la app se cerraba al abrir
         * Cartera, en sus dos teléfonos, durante 4 horas, hasta que se
         * quitaron esos clientes de la base. En otro teléfono la MISMA
         * cuenta no crasheaba, porque el buffer es compartido por proceso y
         * depende de qué más esté en vuelo — no es un umbral fijo.
         *
         * Un campo estático no tiene ese límite: no se serializa ni cruza
         * el Binder, la Activity lo lee directo de memoria. Mismo patrón
         * que instanciaAbierta más abajo y que ya se usa para las fotos
         * (Fragment properties, nunca Bundle).
         */
        @JvmStatic var datosPendientes: Datos? = null


        /**
         * Misma limitación de plataforma que RutaSheet.instanciaAbierta
         * — ver ese archivo para el detalle completo (LocalBroadcastManager
         * deprecado, sin mecanismo oficial mejor de Capacitor para este
         * caso). Se limpia en onDestroy().
         */
        private var instanciaAbierta: CarteraSheet? = null

        /**
         * ¿Cartera ya está en pantalla?
         *
         * ═══ FALTABA, Y COSTABA DOS SÍNTOMAS A LA VEZ ═══
         * CarteraSheetPlugin.abrirCartera lanzaba la Activity sin
         * preguntar. Y showView('dashboard') / showView('clientes')
         * llaman a _abrirCarteraNativaSiCorresponde en CADA navegación,
         * así que estando ya en Cartera se apilaba una segunda encima.
         *
         * De ahí salían las dos cosas a la vez:
         *
         *   · PANTALLAS APILADAS. Al volver atrás aparecía otra Cartera
         *     debajo, idéntica, como si no se cerrara nunca.
         *
         *   · CARTERA CONGELADA. Al cerrarse la de encima, su onDestroy
         *     ponía instanciaAbierta = null —correctamente, porque era
         *     la suya— y la de abajo se quedaba visible pero huérfana.
         *     actualizarSiEstaAbierta ya no encontraba a nadie: cobrabas
         *     y la pantalla no se movía.
         *
         * Ajustes, Hoy, Agenda y Mensaje ya preguntaban. El comentario
         * de AjustesSheetPlugin incluso dice que Cartera también — la
         * corrección se perdió en algún momento y el comentario se
         * quedó mintiendo.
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
            instanciaAbierta?.runOnUiThread {
                instanciaAbierta?.aplicarActualizacion(
                    kpisJson, gruposUrgenciaJson, gruposZonaJson, zonasDisponiblesJson
                )
            }
        }

        fun cerrarSiEstaAbierta() {
            instanciaAbierta?.runOnUiThread {
                instanciaAbierta?.finish()
            }
        }
    }

    private lateinit var toolbar: MaterialToolbar
    private lateinit var listaUrgencia: RecyclerView
    private lateinit var adaptadorUrgencia: CarteraListaAdapter
    private lateinit var mosaicoZonas: RecyclerView
    private lateinit var adaptadorMosaico: CarteraMosaicoAdapter
    private lateinit var mapaZonas: MapaZonasView
    private lateinit var listaZona: RecyclerView
    private lateinit var adaptadorZona: CarteraListaAdapter

    /** Zonas colapsadas en el modo urgencia — mismo criterio que
     *  _zonaAccAbierta['dash'] en JS: Set en memoria, sin persistencia,
     *  se pierde al cerrar la pantalla. */
    private val zonasAbiertas = mutableSetOf<String>()

    /**
     * SE FUE EL SELECTOR "Por urgencia / Por zona".
     *
     * Cartera es el mapa. Dos formas de ver lo mismo obligaban a elegir
     * antes de empezar, y una de las dos siempre estaba de más — que es
     * justo de lo que se quejó García: miles de opciones.
     *
     * El campo se queda fijo en "zona" en vez de borrarlo de golpe: lo
     * consultan la visibilidad, el estado vacío y el contrato con JS. Un
     * solo sitio decide, y el camino de urgencia sigue vivo abajo por si
     * hubiera que devolverlo.
     */
    private val modoActual = "zona"
    private var zonaActivaEnModoZona: String? = null

    /** Estado actual, actualizado por aplicarActualizacion() — la
     *  única fuente de verdad para el render de los 3 listados. */
    private var gruposUrgenciaActuales: List<GrupoZona> = emptyList()
    private var gruposZonaActuales: List<GrupoZona> = emptyList()

    /** Filtros — mismo criterio que dashFiltroEstado/dashFiltroTipo/
     *  dashFiltroZona en JS: null = sin filtrar, aplican en AMBOS
     *  modos (urgencia y zona), y se notifican a JS vía el evento
     *  "cambioFiltro" ya existente en el contrato del plugin — JS
     *  vuelve a filtrar con la misma lógica de renderDash()/cli2*() y
     *  responde con actualizarCartera(), Kotlin nunca filtra por su
     *  cuenta. */
    private var filtroEstado: String? = null
    private var filtroTipo: String? = null
    /**
     * Filtro de zona. Se quedó SIEMPRE en null al retirar el botón que
     * lo movía: escoger zona es tocarla en el mapa.
     *
     * No se borra porque viaja en el contrato "cambioFiltro" hacia JS, y
     * quitarlo de ahí obligaría a tocar el filtrado del otro lado sin
     * ganar nada. Manda cadena vacía, que es lo que JS ya interpreta
     * como "todas".
     */
    private val filtroZona: String? = null
    private var zonasDisponibles: List<String> = emptyList()


    override fun onCreate(savedInstanceState: Bundle?) {
        // Mismo orden crítico ya verificado y corregido en Login y
        // Ruta: setTheme() debe ir ANTES de super.onCreate(), o no
        // tiene efecto — la Activity ya habría resuelto su tema por
        // defecto (el de Capacitor) dentro de super.onCreate().
        setTheme(R.style.Theme_ConvAU)
        super.onCreate(savedInstanceState)
        setContentView(R.layout.cr_cartera)

        // El menú nativo, el mismo de todas las pantallas — ver ShellNav.kt.
        // Nuevo cliente: Kotlin no sabe ni tiene que saber qué es dar de
        // alta un cliente. Avisa que se tocó el botón y JS abre el
        // formulario de siempre — el mismo camino que usaba la pestaña
        // que este botón reemplazó.
        findViewById<com.google.android.material.floatingactionbutton.FloatingActionButton>(
            R.id.crFabNuevo
        ).setOnClickListener {
            CarteraSheetPlugin.notificar("nuevoCliente", JSObject())
        }

        // Acciones del desbordamiento. Kotlin no sabe qué es importar ni
        // qué es un reporte: manda la clave y JS abre lo que ya existía
        // cuando estas dos filas vivían dentro de Ajustes.
        findViewById<com.google.android.material.appbar.MaterialToolbar>(R.id.crToolbar)
            .setOnMenuItemClickListener { item ->
                // Nuevo cliente no pasa por JS con una clave: emite su
                // propio evento, el mismo que emitía el botón flotante,
                // para no cambiar nada del otro lado del puente.
                if (item.itemId == R.id.crAccNuevo) {
                    CarteraSheetPlugin.notificar("nuevoCliente", JSObject())
                    return@setOnMenuItemClickListener true
                }
                val clave = when (item.itemId) {
                    R.id.crAccImportar -> "importar"
                    else -> ""
                }
                if (clave.isBlank()) {
                    false
                } else {
                    val datos = JSObject()
                    datos.put("clave", clave)
                    CarteraSheetPlugin.notificar("accionCartera", datos)
                    true
                }
            }

        ShellNav.instalar(this, ShellNav.TAB_CARTERA, true)

        toolbar = findViewById(R.id.crToolbar)
        toolbar.setNavigationOnClickListener { finish() }

        // configurarModoToggle() se fue con el selector.
        configurarBusqueda()
        configurarFiltros()
        configurarListaUrgencia()
        configurarMosaicoZonas()
        configurarListaZona()

        // Las entradas "dashboard" y "clientes" del menú convergen en
        // esta misma pantalla — JS decide con qué modo abrir según
        // cuál de las dos se tocó (ver showView() en el HTML). Se
        // aplica ANTES de aplicarActualizacion(), que ya usa
        // modoActual para decidir la visibilidad inicial.
        //
        // RIESGO CONOCIDO, sin confirmar si sigue vigente: un issue
        // real del repositorio de material-components-android
        // (#2263) reporta selección múltiple incorrecta al combinar
        // app:selectionRequired+app:singleSelection en XML con
        // .check(id) en tiempo de ejecución — confirmado roto en
        // 1.4.0-rc01, normal en 1.3.0. El proyecto usa 1.11.0 (muy
        // posterior), razonable esperar que ya esté corregido, pero
        // sin confirmación explícita sin compilar de verdad. Impacto
        // acotado: solo afecta si el gestor entra por "dashboard" (la
        // entrada menos usada en móvil, solo alcanzable desde
        // Ajustes hoy) — si se ve mal en campo, revisar aquí primero.
        val modoInicial = intent.getStringExtra(EXTRA_MODO_INICIAL)
        if (modoInicial == "zona") {
            // (el modo ya siempre es zona)
        }

        // Los datos ya no vienen del Intent (ver datosPendientes arriba: con
        // carteras grandes el Intent revienta el límite del Binder y Android
        // mata la app). Se toman del buzón estático y se limpia enseguida,
        // para no dejar la lista completa de clientes retenida en memoria
        // más tiempo del necesario.
        val datos = datosPendientes
        datosPendientes = null
        aplicarActualizacion(
            datos?.kpisJson ?: "{}",
            datos?.gruposUrgenciaJson ?: "[]",
            datos?.gruposZonaJson ?: "[]",
            datos?.zonasDisponiblesJson ?: "[]"
        )
    }

    override fun onStart() {
        super.onStart()
        instanciaAbierta = this
    }

    override fun onStop() {
        if (instanciaAbierta === this) instanciaAbierta = null
        super.onStop()
    }

    // ═══ CONFIGURACIÓN INICIAL DE VISTAS ═══

    // configurarModoToggle() se eliminó junto con el selector: asignaba
    // modoActual, que ahora es un val fijo en "zona".


    private fun configurarBusqueda() {
        val campo = findViewById<TextInputEditText>(R.id.crBusqueda)
        campo.addTextChangedListener(SimpleTextWatcher { texto ->
            val datos = JSObject()
            datos.put("busqueda", texto)
            CarteraSheetPlugin.notificar("cambioFiltro", datos)
        })
    }

    /**
     * Construye los chips de Estado y Tipo dinámicamente dentro de
     * crFiltrosChips (contenedor ya en el layout, antes vacío), más
     * el botón de Zona que abre un diálogo — mismo criterio de diseño
     * ya justificado: Estado y Tipo son listas cortas y fijas (3 y 2
     * valores), caben como chips horizontales; Zona es una lista
     * variable que puede crecer mucho, no tiene sentido como chips
     * horizontales, se resuelve con un AlertDialog de selección única
     * — mismo patrón ya usado y probado en RutaSheet.kt
     * (confirmarTerminarRuta, mostrarDialogoMonto), sin introducir un
     * componente nuevo.
     *
     * Cada cambio de filtro notifica el mismo evento "cambioFiltro"
     * ya existente en el contrato del plugin — JS vuelve a filtrar
     * con la misma lógica de renderDash()/cli2*() y responde con
     * actualizarCartera(); Kotlin nunca filtra por su cuenta.
     */
    /**
     * ═══════════════════════════════════════════════════════════════
     * LOS FILTROS, COMO EL DISEÑO
     * ═══════════════════════════════════════════════════════════════
     * Eran SIETE chips en una fila que se desplazaba: cuatro de estado
     * y tres de tipo. Ocupaban 64dp permanentes, se salían por la
     * derecha —"Liquidado…" siempre cortado— y obligaban a leer siete
     * etiquetas para saber qué estaba puesto.
     *
     * Ahora son dos botones que CICLAN y una ✕ que limpia. Cada botón
     * enseña el filtro activo, no las opciones: se lee de un vistazo lo
     * que hay puesto en vez de buscar cuál está resaltado.
     *
     * La ✕ solo aparece cuando hay algo que limpiar. Un botón que no
     * hace nada es un botón que enseña a desconfiar de los botones.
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

    private fun configurarFiltros() {
        val contenedor = findViewById<android.widget.LinearLayout>(R.id.crFiltrosChips)
        contenedor.removeAllViews()
        val d = resources.displayMetrics.density

        fun crear(): MaterialButton = MaterialButton(
            this, null, com.google.android.material.R.attr.materialButtonOutlinedStyle
        ).apply {
            isAllCaps = false
            cornerRadius = (18 * d).toInt()
            minHeight = (40 * d).toInt()
            insetTop = 0
            insetBottom = 0
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { marginEnd = (6 * d).toInt() }
        }

        btnEstado = crear().apply {
            setOnClickListener {
                val i = opcionesEstado.indexOfFirst { it.first == filtroEstado }
                val sig = opcionesEstado[(i + 1) % opcionesEstado.size]
                filtroEstado = sig.first
                pintarFiltros()
                notificarCambioFiltro()
            }
        }
        btnTipo = crear().apply {
            setOnClickListener {
                val i = opcionesTipo.indexOfFirst { it.first == filtroTipo }
                val sig = opcionesTipo[(i + 1) % opcionesTipo.size]
                filtroTipo = sig.first
                pintarFiltros()
                notificarCambioFiltro()
            }
        }
        btnLimpiar = crear().apply {
            text = "Limpiar ✕"
            setOnClickListener {
                filtroEstado = null
                filtroTipo = null
                pintarFiltros()
                notificarCambioFiltro()
            }
        }

        contenedor.addView(btnEstado)
        contenedor.addView(btnTipo)
        contenedor.addView(btnLimpiar)
        pintarFiltros()
    }

    /** Cada botón dice qué está puesto; la ✕ solo si hay algo puesto. */
    private fun pintarFiltros() {
        btnEstado.text = opcionesEstado.firstOrNull { it.first == filtroEstado }?.second ?: "Todos"
        btnTipo.text = opcionesTipo.firstOrNull { it.first == filtroTipo }?.second ?: "Convenio y Ruta"
        val hayFiltro = filtroEstado != null || filtroTipo != null
        btnLimpiar.visibility = if (hayFiltro) View.VISIBLE else View.GONE
    }

    // mostrarDialogoZona() se eliminó con el botón: el mapa es el
    // único selector de zona.


    private fun notificarCambioFiltro(){
        val datos = JSObject()
        datos.put("estado", filtroEstado ?: "")
        datos.put("tipo", filtroTipo ?: "")
        datos.put("zona", filtroZona ?: "")
        CarteraSheetPlugin.notificar("cambioFiltro", datos)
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
        // tocar su mosaico. Se busca el grupo por su clave y se delega
        // en abrirZona(), el mismo camino que ya existía — así el mapa
        // no inventa una segunda forma de navegar que pueda divergir.
        mapaZonas = findViewById(R.id.crMapaZonas)
        mapaZonas.onZonaTocada = { clave ->
            gruposZonaActuales.firstOrNull { it.zonaKey == clave }?.let { abrirZona(it) }
        }

        // ATRÁS DENTRO DE UNA ZONA VUELVE AL MAPA, no cierra Cartera.
        //
        // Faltaba, y dejaba atrapado: al entrar a una colonia desde el
        // mapa, el botón físico —que es el que se aprieta por instinto—
        // cerraba la pantalla entera y había que volver a navegar desde
        // Hoy. El botón de la cabecera sí funcionaba, pero nadie lo
        // busca teniendo el del sistema debajo del pulgar.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (zonaActivaEnModoZona != null) { volverAMosaico(); return }
                isEnabled = false
                onBackPressedDispatcher.onBackPressed()
            }
        })

        findViewById<android.widget.ImageButton>(R.id.crBtnVolverZonas).setOnClickListener {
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
            onToggleZona = null // el modo zona no tiene acordeones — ya está dentro de una sola zona
        )
        listaZona.adapter = adaptadorZona
    }

    // ═══ PUNTO ÚNICO DE ENTRADA — llamado al abrir y en cada actualización ═══

    private fun aplicarActualizacion(
        kpisJson: String,
        gruposUrgenciaJson: String,
        gruposZonaJson: String,
        zonasDisponiblesJson: String
    ) {
        aplicarKpis(kpisJson)
        gruposUrgenciaActuales = parsearGrupos(gruposUrgenciaJson)
        gruposZonaActuales = parsearGrupos(gruposZonaJson)
        zonasDisponibles = parsearZonasDisponibles(zonasDisponiblesJson)

        // Si la zona que tenía filtrada ya no existe en la lista nueva
        // (por ejemplo, se eliminó desde Ajustes mientras Cartera
        // estaba abierta), se limpia el filtro en vez de dejarlo
        // apuntando a algo que ya no está — evita que el botón se
        // quede mostrando una zona fantasma sin poder quitarla.
        // (antes, si la zona filtrada desaparecía de la lista, había que
        //  reponer el botón. Ya no hay botón ni filtro de zona.)

        adaptadorUrgencia.actualizar(gruposUrgenciaActuales, zonasAbiertas)
        // El MOSAICO omite las zonas que el filtro dejó sin clientes.
        // El MAPA no: las dibuja apagadas, para no cambiar de forma al
        // filtrar. Por eso reciben listas distintas del mismo origen.
        adaptadorMosaico.actualizar(gruposZonaActuales.filter { it.clientes.isNotEmpty() })
        pintarMapaZonas()

        // Si el gestor estaba dentro de una zona, se refresca esa misma
        // zona con los datos nuevos (por ejemplo, tras registrar un
        // cobro) — sin regresarlo al mosaico sin necesidad.
        zonaActivaEnModoZona?.let { zonaKey ->
            val grupo = gruposZonaActuales.firstOrNull { it.zonaKey == zonaKey }
            if (grupo != null) {
                adaptadorZona.actualizar(listOf(grupo), emptySet())
                findViewById<android.widget.TextView>(R.id.crZonaConteo).text =
                    "${grupo.clientes.size} de ${grupo.total}"

                // Un filtro puede dejar la zona abierta sin un solo
                // cliente. Antes te quedabas dentro mirando una lista en
                // blanco, sin nada que dijera por qué — parecía que la
                // app se había colgado. Ahora se dice.
                findViewById<View>(R.id.crZonaVacia).visibility =
                    if (grupo.clientes.isEmpty()) View.VISIBLE else View.GONE
            }
        }

        actualizarVisibilidadPorModo()
    }

    private fun parsearZonasDisponibles(json: String): List<String> {
        return try {
            val arr = JSONArray(json)
            (0 until arr.length()).map { arr.getString(it) }
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun aplicarKpis(kpisJson: String) {
        val o = try { JSONObject(kpisJson) } catch (_: Exception) { JSONObject() }
        findViewById<android.widget.TextView>(R.id.crKpiVencidos).text = o.optInt("vencidos", 0).toString()
        findViewById<android.widget.TextView>(R.id.crKpiPorCobrar).text = formatearMonto(o.optDouble("porCobrar", 0.0))
        // Las cuatro de apoyo llevan su rótulo PEGADO al número, en el
        // mismo TextView: "341 total" se lee de corrido, mientras que el
        // número encima de su etiqueta obliga a saltar la vista arriba y
        // abajo cuatro veces. Y ahorra el renglón de rótulos, que era la
        // mitad de los 54dp que ocupaba esta fila.
        findViewById<android.widget.TextView>(R.id.crKpiTotal).text =
            "${o.optInt("total", 0)} total"
        findViewById<android.widget.TextView>(R.id.crKpiActivos).text =
            "${o.optInt("activos", 0)} activos"
        findViewById<android.widget.TextView>(R.id.crKpiLiquidados).text =
            "${o.optInt("liquidados", 0)} liquidados"
        findViewById<android.widget.TextView>(R.id.crKpiRutas).text =
            "${o.optInt("rutas", 0)} rutas"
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

    // ═══ NAVEGACIÓN DE MODO Y ZONA ═══

    private fun actualizarVisibilidadPorModo() {
        // Cartera es el mapa: el contenedor de zonas está siempre visible
        // y la lista por urgencia ya no se muestra. El RecyclerView de
        // urgencia se conserva enlazado —no borrado— porque el camino
        // sigue completo abajo por si hubiera que devolverlo, y un
        // findViewById que devuelve null revienta en el arranque.
        listaUrgencia.visibility = View.GONE
        findViewById<View>(R.id.crModoZonaContenedor).visibility = View.VISIBLE

        val vacio = findViewById<View>(R.id.crVacio)
        val hayContenido = if (zonaActivaEnModoZona != null) {
            // Una zona abierta siempre tiene algo, o ya se habría vuelto.
            true
        } else {
            // No basta con que HAYA zonas: el mapa recibe siempre el
            // catálogo completo, incluidas las que el filtro dejó sin
            // clientes, así que la lista nunca está vacía.
            gruposZonaActuales.any { it.clientes.isNotEmpty() }
        }
        vacio.visibility = if (hayContenido) View.GONE else View.VISIBLE
    }

    /**
     * Reparte las zonas entre el mapa y el renglón de sin ubicar.
     *
     * ═══ EL RENGLÓN NO ES ADORNO ═══
     * El mapa es un CONTROL: tocar una zona la abre. Por eso una zona
     * que no está dibujada sería una zona a la que el dedo no puede
     * llegar — y "Sin zona" suele ser la más cargada del día.
     *
     * Van ahí las que no tienen posición y, además, cualquiera cuya
     * posición venga fuera del recuadro: un punto en 1.4 dibujaría una
     * celda que se sale del mapa y se comería a sus vecinas.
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
                    color = ContextCompat.getColor(this, colorDeNivel(g)),
                    activa = g.clientes.isNotEmpty(),
                )
            )
        }

        // Si el filtro no dejó NINGUNA zona con clientes, el mapa entero
        // sería quince celdas apagadas encima del cartel de "no hay
        // nada". Se esconde: un mapa donde no se puede tocar nada no es
        // un control, es ruido.
        val hayActivas = ubicadas.any { it.activa }
        mapaZonas.visibility = if (ubicadas.isEmpty() || !hayActivas) View.GONE else View.VISIBLE
        mapaZonas.aplicar(ubicadas)

        val fila = findViewById<android.widget.LinearLayout>(R.id.crSinUbicar)
        val scroll = findViewById<View>(R.id.crSinUbicarScroll)
        fila.removeAllViews()
        val visibles = sinUbicar.count { it.clientes.isNotEmpty() }
        scroll.visibility = if (visibles == 0) View.GONE else View.VISIBLE

        val d = resources.displayMetrics.density
        // Las vacías tampoco aparecen aquí: el renglón existe para
        // llegar a zonas reales, no para ofrecer callejones sin salida.
        for (g in sinUbicar.filter { it.clientes.isNotEmpty() }) {
            val chip = com.google.android.material.button.MaterialButton(
                this, null, com.google.android.material.R.attr.materialButtonOutlinedStyle
            )
            chip.text = "${g.zonaTitulo}  ${g.pendientes}"
            chip.isAllCaps = false
            chip.cornerRadius = (16 * d).toInt()
            chip.insetTop = 0
            chip.insetBottom = 0
            chip.minHeight = (40 * d).toInt()
            chip.setOnClickListener { abrirZona(g) }
            val lp = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,
            )
            lp.marginEnd = (6 * d).toInt()
            fila.addView(chip, lp)
        }
    }

    /** El color de la zona en el mapa: el mismo criterio del mosaico. */
    /**
     * El color de la zona en el mapa, con el MISMO criterio que el
     * mosaico: nivel según qué porcentaje de los cobrables va vencido.
     * Dos vistas del mismo dato tienen que decir lo mismo, o el gestor
     * deja de creerle a las dos.
     */
    private fun colorDeNivel(g: GrupoZona): Int = when (g.nivel) {
        "bad" -> R.color.cau_peligro
        "warn" -> R.color.cau_atencion
        else -> R.color.cau_exito
    }

    private fun abrirZona(grupo: GrupoZona) {
        zonaActivaEnModoZona = grupo.zonaKey
        findViewById<View>(R.id.crNivelZonas).visibility = View.GONE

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
            .setInterpolator(android.view.animation.DecelerateInterpolator())
            .start()
        findViewById<android.widget.TextView>(R.id.crZonaNombre).text = grupo.zonaTitulo
        findViewById<android.widget.TextView>(R.id.crZonaConteo).text = "${grupo.clientes.size} de ${grupo.total}"
        adaptadorZona.actualizar(listOf(grupo), emptySet())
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
        findViewById<View>(R.id.crZonaDetalle).visibility = View.GONE
        findViewById<View>(R.id.crNivelZonas).visibility = View.VISIBLE
    }

    // ═══ ACCIONES — Kotlin resuelve llamar/WhatsApp directo (sistema
    //     puro, ver CarteraSheetPlugin.kt); todo lo demás delega a JS ═══

    private fun notificarVerFicha(cliente: ClienteCartera) {
        val datos = JSObject()
        datos.put("clienteId", cliente.clienteId)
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
        val datos = JSObject()
        datos.put("clienteId", cliente.clienteId)
        CarteraSheetPlugin.notificar("menuCliente", datos)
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
     * "Sin zona", o una colonia nueva que todavía nadie colocó.
     *
     * Esas NO desaparecen: salen en el renglón de sin ubicar. En un mapa
     * que además es control, una zona no dibujada sería inalcanzable.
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
class SimpleTextWatcher(private val onChanged: (String) -> Unit) : android.text.TextWatcher {
    override fun afterTextChanged(s: android.text.Editable?) {}
    override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
    override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
        onChanged(s?.toString() ?: "")
    }
}
