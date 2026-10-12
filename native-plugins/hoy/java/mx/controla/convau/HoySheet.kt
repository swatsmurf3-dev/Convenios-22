package mx.controla.convau

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.view.View
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.recyclerview.widget.GridLayoutManager
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.getcapacitor.JSObject
import com.google.android.material.appbar.MaterialToolbar
import com.google.android.material.button.MaterialButton
import com.google.android.material.progressindicator.LinearProgressIndicator
import com.google.android.material.textfield.TextInputEditText
import org.json.JSONArray
import org.json.JSONObject

/**
 * HOY — pantalla #1 de la migración nativa, la que abres todos los días.
 *
 * Activity, no BottomSheetDialogFragment: es destino de navegación
 * principal, igual criterio que Ruta y Cartera. Login es sheet porque
 * es una acción puntual; esto es donde vives.
 *
 * CONTRATO DE DATOS (Regla del proyecto: JS calcula, Kotlin presenta).
 * Ver HoySheetPlugin.kt para el detalle campo por campo. Esta Activity
 * no sabe qué es un convenio ni una ruta, no calcula cuotas, no lee
 * Firebase y no decide quién está vencido: recibe JSON ya resuelto dos
 * veces —al abrir (extras del Intent) y mientras está abierta
 * (actualizarSiEstaAbierta, cada vez que Firebase cambia)— y avisa qué
 * se tocó.
 *
 * Esto importa especialmente aquí: los clientes de tipo ruta NO tienen
 * numeroPagos ni cuotaSemanal, y cualquier cálculo hecho sobre ellos
 * produce NaN. Manteniendo el cálculo del lado de JS, esa regla se
 * respeta en un solo lugar en vez de volver a implementarse en Kotlin.
 */
class HoySheet : AppCompatActivity(), CampanaNav.Propia {

    // En el cuerpo de la Activity, no en el companion: si no, sería
    // HoySheet.Companion.Datos y el plugin la usa como HoySheet.Datos.
    data class Datos(
        val cabeceraJson: String,
        val seccionesJson: String,
        val vacioJson: String,
        val textoMas: String,
        // AGENDA SE FUSIONÓ AQUÍ. Era el mismo lugar —la lista de un
        // día— con otro día seleccionado, y tenerla como pestaña
        // aparte obligaba a salir de Hoy para ver el martes y volver
        // para ver hoy. La franja llega igual que todo lo demás: ya
        // resuelta desde JS, con el día marcado y el conteo de cada
        // uno. Kotlin no sabe qué día es hoy.
        val franjaJson: String,
        // LISTA DE RUTA DEL BANCO — ver 9-la-lista-de-ruta.md y
        // HoyAdapter.MODO_LISTA_RUTA_MIC. "[]" cuando no hay ruta
        // cargada: no es un campo opcional que pueda faltar, JS
        // siempre lo manda, vacío o lleno.
        val rutaJson: String
    )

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
        @Volatile
        @JvmStatic var datosPendientes: Datos? = null

        /**
         * Misma limitación de plataforma que RutaSheet y CarteraSheet
         * — ver esos archivos. Se limpia en onDestroy().
         */
        @Volatile
        private var instanciaAbierta: HoySheet? = null

        fun actualizarSiEstaAbierta(
            cabeceraJson: String,
            seccionesJson: String,
            vacioJson: String,
            textoMas: String,
            franjaJson: String,
            rutaJson: String
        ) {
            val inst = instanciaAbierta ?: return
            inst.runOnUiThread {
                try {
                    inst.pintar(cabeceraJson, seccionesJson, vacioJson, textoMas, franjaJson, rutaJson)
                } catch (err: Throwable) {
                    // Un JSON mal formado nunca debe tumbar la pantalla
                    // que el gestor tiene abierta a media calle.
                    Traza.anota("HoySheet.actualizarSiEstaAbierta", err)
                }
            }
        }

        /** ¿Ya hay una pantalla Hoy viva? Lo consulta el plugin para
         *  repintar en vez de abrir otra encima. */
        fun yaEstaAbierta(): Boolean = instanciaAbierta?.estaViva() == true

        /** v425: ¿queda una HoySheet sin destruir, aunque ya se esté
         *  cerrando? ArranqueNativo espera su onDestroy antes de volver a
         *  abrir Hoy: ese onDestroy limpia la búsqueda (HoyNavegacion.cerrada). */
        fun hayInstancia(): Boolean = instanciaAbierta != null

        fun cerrarSiEstaAbierta() {
            instanciaAbierta?.runOnUiThread { instanciaAbierta?.finish() }
        }

        fun marcarSinConexion(sinConexion: Boolean) {
            val inst = instanciaAbierta ?: return
            inst.runOnUiThread {
                // v434 · En Gala la conexión va en la cabecera (no hay franja).
                val g = inst.gala
                if (g != null) g.marcarSinConexion(sinConexion)
                else inst.sinConexion.visibility = if (sinConexion) View.VISIBLE else View.GONE
            }
        }
    }

    private lateinit var lista: RecyclerView
    private lateinit var adaptador: HoyAdapter
    // La franja de 14 días, heredada de Agenda. Se reutiliza su
    // adaptador tal cual: es el mismo dato y la misma fila.
    private lateinit var sinConexion: View

    private lateinit var diaNombre: android.widget.TextView
    private lateinit var fechaCompleta: android.widget.TextView
    private lateinit var kpiCobrados: android.widget.TextView
    private lateinit var kpiPendientes: android.widget.TextView
    private lateinit var kpiRecaudado: android.widget.TextView
    private lateinit var progreso: LinearProgressIndicator

    // ── LA BARRA DEL DÍA ──────────────────────────────────────────
    // Las cuatro cifras del marcador nuevo. Los tres KPI de arriba
    // siguen enlazados y siguen recibiendo su valor aunque ya no se
    // vean: quitar un id del layout es un cierre inesperado en el
    // arranque, y eso no se descubre hasta que el APK está en la calle.
    private lateinit var diaCobrados: android.widget.TextView
    private lateinit var diaFaltan: android.widget.TextView
    private lateinit var diaVencidos: android.widget.TextView
    private lateinit var diaRecaudado: android.widget.TextView
    private lateinit var aviso: View
    private lateinit var avisoTexto: android.widget.TextView

    /** Evita reenviar a JS la misma búsqueda mientras se teclea. */
    private var ultimaBusqueda = ""

    /** v421 · El día (del teléfono) en que se pintó por última vez. Ver onResume. */
    private var hoyAlPintar: HoyContrato.Fecha? = null

    /**
     * v434 · HOY EN GALA (Gala.HOY): la pantalla la pinta HoyPantallaGala
     * con el MISMO contrato. null = la pantalla de la v432, entera, con sus
     * vistas de abajo (que en Gala ni se inflan: nada de ellas se toca).
     */
    private var gala: HoyPantallaGala? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        // setTheme() ANTES de super.onCreate(), o la Activity se infla
        // con el tema por defecto de Capacitor — mismo orden que ya
        // usan RutaSheet y CarteraSheet.
        setTheme(R.style.Theme_ConvAU)
        super.onCreate(savedInstanceState)
        // v419: restaurada por Android sin la app detrás → se relanza la app (ArranqueNativo).
        if (ArranqueNativo.relanzarSiRestauradaSinApp(this, savedInstanceState)) return
        // v434 · Hoy en Gala. Con Gala.HOY en false, todo lo de abajo como en la v432.
        if (Gala.HOY) {
            montarGala(savedInstanceState)
            return
        }
        setContentView(R.layout.hy_hoy)
        instanciaAbierta = this
        Traza.anota("hoy.onCreate", "act=${System.identityHashCode(this)}")

        // ═══ EL BUZÓN SE VACÍA AL LEERLO ═══
        // datosPendientes se llena una vez al abrir. Si Android recreó
        // esta Activity en segundo plano, aquí ya es null y Hoy saldría
        // sin una sola línea — y nadie le pedía nada a JS, así que se
        // quedaba en blanco hasta salir y volver a entrar.
        if (savedInstanceState != null) {
            pedirDatos()
        }

        diaNombre = findViewById(R.id.hyDiaNombre)
        fechaCompleta = findViewById(R.id.hyFechaCompleta)
        kpiCobrados = findViewById(R.id.hyKpiCobrados)
        kpiPendientes = findViewById(R.id.hyKpiPendientes)
        kpiRecaudado = findViewById(R.id.hyKpiRecaudado)
        progreso = findViewById(R.id.hyProgreso)
        diaCobrados = findViewById(R.id.hyDiaCobrados)
        diaFaltan = findViewById(R.id.hyDiaFaltan)
        diaVencidos = findViewById(R.id.hyDiaVencidos)
        diaRecaudado = findViewById(R.id.hyDiaRecaudado)
        aviso = findViewById(R.id.hyAviso)
        avisoTexto = findViewById(R.id.hyAvisoTexto)
        sinConexion = findViewById(R.id.hySinConexion)

        val toolbar = findViewById<MaterialToolbar>(R.id.hyToolbar)
        toolbar.setNavigationOnClickListener { finish() }

        // El menú ⋮ de Hoy se retiró con la pantalla de Agenda (v222):
        // su única opción era "Ver el mes". Un botón que abre un
        // desplegable vacío invita a tocarlo y no hace nada.


        // El menú nativo. Antes vivía en el HTML y cualquier pantalla
        // nativa lo tapaba — ver el comentario largo en ShellNav.kt.
        // Nuevo cliente: Kotlin no sabe ni tiene que saber qué es dar de
        // alta un cliente. Avisa que se tocó el botón y JS abre el
        // formulario de siempre — el mismo camino que usaba la pestaña
        // que este botón reemplazó.
        // v419: el formulario lo abre Kotlin (FormularioNativo); si no puede
        // (interruptor o compuerta), el aviso a JS de siempre.
        findViewById<com.google.android.material.floatingactionbutton.FloatingActionButton>(
            R.id.hyFabNuevo
        ).setOnClickListener { if (!FormularioNativo.abrirNuevo(this)) emitirSimple("nuevoCliente") }

        ShellNav.instalar(this, ShellNav.TAB_HOY, true)

        // Línea perforada del boleto del día — 20 puntos, mismo
        // mecanismo que ya usa LoginSheet.kt (un layout estático no
        // puede repetir un drawable N veces por sí solo).
        val perforacion = findViewById<android.widget.LinearLayout>(R.id.hyPerforacion)
        repeat(20) {
            val punto = View(this).apply {
                setBackgroundResource(R.drawable.hy_perforacion_punto)
                layoutParams = android.widget.LinearLayout.LayoutParams(
                    0, android.view.ViewGroup.LayoutParams.MATCH_PARENT, 1f
                )
            }
            perforacion.addView(punto)
        }

        adaptador = HoyAdapter(
            // v418: el cobro y «ver los vencidos» pueden resolverse en
            // Kotlin (con su compuerta); si no, salen a JS como siempre.
            onCobrar = { id -> cobrar(id) },
            onFicha = { id -> emitirFicha(id) },
            onLlamar = { tel -> llamar(tel) },
            onWhatsapp = { tel -> whatsapp(tel) },
            onVerMas = { verVencidos() }
        )
        lista = findViewById(R.id.hyLista)

        // REJILLA, NO LISTA. El primer nivel de Hoy son mosaicos de
        // zona a 3 columnas; todo lo demás —barra, clientes, secciones,
        // vacío— ocupa el ancho completo. Quién ocupa qué lo decide el
        // adaptador en spanDe(), porque es él quien sabe qué fila hay
        // en cada posición.
        val gestor = GridLayoutManager(this, HoyAdapter.COLUMNAS)
        gestor.spanSizeLookup = object : GridLayoutManager.SpanSizeLookup() {
            override fun getSpanSize(position: Int): Int = adaptador.spanDe(position)
        }
        lista.layoutManager = gestor
        lista.adapter = adaptador

        // ATRÁS DENTRO DE UNA ZONA vuelve al tablero, no cierra Hoy.
        // Sin esto el gestor sale de la pantalla entera cuando lo único
        // que quería era regresar a escoger otra colonia.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (adaptador.cerrarZona()) return
                // v426: sin WebView, en Hoy sin nada abierto se pregunta
                // antes de salir, como hacía JS (App.backButton).
                if (ShellNav.ATRAS_COMO_PESTANAS && ArranqueNativo.sinJs()) {
                    preguntarSalir()
                    return
                }
                isEnabled = false
                onBackPressedDispatcher.onBackPressed()
            }
        })

        // ── LA FRANJA DE 14 DÍAS SE FUE ─────────────────────────
        // Estaba en visibility="gone" desde la v179: se comía ~230dp para
        // contestar "¿qué me toca el sábado?", una pregunta que casi no
        // se hace de pie en la calle.
        //
        // Pero Hoy SEGUÍA alimentándola: creaba el adaptador y le pasaba
        // los catorce días en cada repintado, sobre una vista invisible.
        // Trabajo en cada actualización para dibujar nada.
        //
        // Al retirar la pantalla de Agenda, ese adaptador se va con ella,
        // así que este enganche tenía que irse igual.

        findViewById<MaterialButton>(R.id.hySemanaAnterior).setOnClickListener { emitirSemana(-7) }
        findViewById<MaterialButton>(R.id.hySemanaSiguiente).setOnClickListener { emitirSemana(7) }
        // v418: por HoyNavegacion, que avisa a JS con el mismo evento.
        findViewById<MaterialButton>(R.id.hyBtnHoy).setOnClickListener { HoyNavegacion.volverHoy() }

        // INICIAR RUTA SE FUE. Con 53 de 57 clientes sin coordenadas, la
        // ruta solo podía ordenar cuatro casas: la función no estaba
        // aburrida, estaba muerta. El botón, su vista de mapa, el
        // selector de zona y la sección "Sin ubicación guardada" se
        // retiran juntos. El GPS sobrevive con otro oficio — rellenar el
        // domicilio escrito desde la puerta del cliente.

        findViewById<TextInputEditText>(R.id.hyBuscar).addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun afterTextChanged(s: Editable?) {
                val txt = s?.toString()?.trim().orEmpty()
                if (txt == ultimaBusqueda) return
                ultimaBusqueda = txt
                // v418: Kotlin repinta con la búsqueda nueva si su compuerta
                // deja, y el aviso 'buscarHoy' a JS sale igual (HoyNavegacion).
                HoyNavegacion.buscar(txt)
            }
        })

        pintar(
            // Del buzón estático, no del Intent (ver datosPendientes arriba).
            datosPendientes?.cabeceraJson ?: "{}",
            datosPendientes?.seccionesJson ?: "[]",
            datosPendientes?.vacioJson ?: "",
            datosPendientes?.textoMas ?: "",
            datosPendientes?.franjaJson ?: "[]",
            (datosPendientes?.rutaJson ?: "[]").also { datosPendientes = null }
        )
    }

    /**
     * v434 · HOY EN GALA. La misma Activity y el mismo contrato: abrir,
     * repintar (actualizarSiEstaAbierta), el buzón, yaEstaAbierta, el cierre
     * y onNewIntent no cambian. Lo que cambia es quién pinta (HoyPantallaGala)
     * y el atrás: en una zona o en la ruta del banco vuelve al tablero; en el
     * tablero, la pregunta de salir de siempre (v426).
     */
    private fun montarGala(savedInstanceState: Bundle?) {
        setContentView(R.layout.hy_hoy_gala)
        instanciaAbierta = this
        Traza.anota("hoy.onCreate", "act=${System.identityHashCode(this)} gala")
        if (savedInstanceState != null) pedirDatos()

        val g = HoyPantallaGala(this)
        gala = g
        g.montar()
        // Después de montar: la campana se cuelga sola (CampanaNav.Propia) y
        // le pasa su conteo a la cabecera.
        ShellNav.instalar(this, ShellNav.TAB_HOY, true)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (gala?.atras() == true) return
                if (ShellNav.ATRAS_COMO_PESTANAS && ArranqueNativo.sinJs()) {
                    preguntarSalir()
                    return
                }
                isEnabled = false
                onBackPressedDispatcher.onBackPressed()
            }
        })

        pintar(
            datosPendientes?.cabeceraJson ?: "{}",
            datosPendientes?.seccionesJson ?: "[]",
            datosPendientes?.vacioJson ?: "",
            datosPendientes?.textoMas ?: "",
            datosPendientes?.franjaJson ?: "[]",
            (datosPendientes?.rutaJson ?: "[]").also { datosPendientes = null }
        )
    }

    // ── Lo que HoyPantallaGala le pide a la pantalla ─────────────────

    internal fun fichaGala(clienteId: String) = emitirFicha(clienteId)

    internal fun llamarGala(telefono: String) = llamar(telefono)

    internal fun verVencidosGala() = verVencidos()

    internal fun nuevoClienteGala() {
        if (!FormularioNativo.abrirNuevo(this)) emitirSimple("nuevoCliente")
    }

    /** Ir a otra pestaña como si se tocara en la barra (abre la pantalla y cierra Hoy cuando llega). */
    internal fun irAPestanaGala(idMenu: Int) {
        try {
            val nav = findViewById<View>(R.id.shellNav) as? com.google.android.material.bottomnavigation.BottomNavigationView
            if (nav == null) {
                Traza.avisa("hoy.atajo", "No se encontró la barra de abajo para cambiar de pantalla. Usa la barra.")
                return
            }
            if (nav.selectedItemId != idMenu) nav.selectedItemId = idMenu
        } catch (err: Throwable) {
            Traza.anota("HoySheet.irAPestanaGala", err)
        }
    }

    override fun campanaPropia(): Boolean = gala != null

    override fun pendientesCambiaron(n: Int) {
        gala?.pendientes(n)
    }

    override fun onPause() {
        super.onPause()
        gala?.alPausar()
    }

    // v470 · El mapa de la ruta (MapView) sigue el ciclo de vida completo de la pantalla.
    override fun onStart() {
        super.onStart()
        gala?.alIniciar()
    }

    override fun onStop() {
        gala?.alDetener()
        super.onStop()
    }

    override fun onLowMemory() {
        super.onLowMemory()
        gala?.pocaMemoria()
    }

    /**
     * Reusada por la barra: el buzón estático ya está vacío, así que se
     * piden los datos otra vez. Sin esto, volver a Hoy desde la barra
     * mostraría la pantalla sin una sola línea.
     */
    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        try {
            pedirDatos()
        } catch (err: Throwable) {
            Traza.anota("HoySheet.onNewIntent", err)
        }
    }

    /**
     * v421 · HOY CAMBIA DE DÍA A MEDIANOCHE. Si lo que está pintado es de
     * otro día (la app quedó abierta de un día para otro), al volver a la
     * pantalla se piden los datos otra vez: quien arma (JS con
     * _hoyAlCambiarDeDia, o Kotlin con HoyNavegacion) pasa la vista al nuevo
     * hoy si lo que se veía era «hoy».
     */
    override fun onResume() {
        super.onResume()
        gala?.alReanudar()
        try {
            val pintadoEl = hoyAlPintar
            if (pintadoEl != null && pintadoEl != HoyContrato.fechaDe(System.currentTimeMillis())) {
                Traza.anota("hoy.onResume", "pintada el " + HoyContrato.clave(pintadoEl) + ": se piden los datos del día nuevo")
                pedirDatos()
            }
        } catch (err: Throwable) {
            Traza.anota("HoySheet.onResume", err)
        }
    }

    private fun pintar(
        cabeceraJson: String,
        seccionesJson: String,
        vacioJson: String,
        textoMas: String,
        franjaJson: String,
        rutaJson: String
    ) {
        // v434 · En Gala pinta HoyPantallaGala (las vistas de abajo no existen).
        gala?.let {
            hoyAlPintar = HoyContrato.fechaDe(System.currentTimeMillis())   // v421: ver onResume
            it.pintar(cabeceraJson, seccionesJson, vacioJson, rutaJson)
            return
        }
        val cab = try { JSONObject(cabeceraJson) } catch (_: Throwable) { JSONObject() }
        hoyAlPintar = HoyContrato.fechaDe(System.currentTimeMillis())   // v421: ver onResume

        diaNombre.text = cab.optString("diaNombre", "—")
        fechaCompleta.text = cab.optString("fechaCompleta", "")
        kpiCobrados.text = cab.optInt("cobrados", 0).toString()
        kpiPendientes.text = cab.optInt("pendientes", 0).toString()
        kpiRecaudado.text = cab.optString("recaudadoTxt", "$0")
        progreso.setProgressCompat(cab.optInt("pct", 0), true)

        // LA BARRA DEL DÍA. Las mismas cifras que los KPI, más los
        // vencidos, que antes no cabían en el talón y son justo los que
        // deciden por dónde empezar. `vencidos` lo manda JS ya contado
        // —Kotlin no sabe quién está vencido— y si un contrato viejo no
        // lo trae, sale 0 en vez de romper la pantalla.
        diaCobrados.text = cab.optInt("cobrados", 0).toString()
        diaFaltan.text = cab.optInt("pendientes", 0).toString()
        diaVencidos.text = cab.optInt("vencidos", 0).toString()
        diaRecaudado.text = cab.optString("recaudadoTxt", "$0")

        val txtAviso = cab.optString("aviso", "")
        if (txtAviso.isBlank()) {
            aviso.visibility = View.GONE
        } else {
            aviso.visibility = View.VISIBLE
            avisoTexto.text = txtAviso
        }

        val secciones = try { JSONArray(seccionesJson) } catch (_: Throwable) { JSONArray() }
        val vacio = if (vacioJson.isBlank()) null else try {
            JSONObject(vacioJson)
        } catch (_: Throwable) { null }

        val ruta = try { JSONArray(rutaJson) } catch (_: Throwable) { JSONArray() }
        adaptador.aplicar(secciones, vacio, textoMas, ruta)

        // (franjaJson sigue llegando en el contrato con JS y se ignora:
        //  quitarlo del otro lado es una limpieza aparte, y un campo de
        //  más que nadie lee no cuesta nada.)
    }

    private fun emitirFecha(evento: String, fechaKey: String) {
        // v418: 'hoyDia' pasa por HoyNavegacion (mismo evento, más `n`).
        if (evento == "hoyDia") {
            HoyNavegacion.dia(fechaKey)
            return
        }
        val datos = JSObject()
        datos.put("fechaKey", fechaKey)
        HoySheetPlugin.emitirEvento(evento, datos)
    }

    private fun emitirSemana(dias: Int) {
        // v418: por HoyNavegacion (mismo evento 'hoySemana', más `n`).
        HoyNavegacion.semana(dias)
    }

    /** v418: el cobro rápido; CobroNativo decide si lo hace Kotlin o se lo pasa a JS. */
    private fun cobrar(clienteId: String) {
        if (clienteId.isBlank()) return
        CobroNativo.cobrar(clienteId) { emitir("cobrarCliente", clienteId) }
    }

    /**
     * v418: «Ver los vencidos restantes en Cartera». Con los filtros
     * directos, Kotlin pone el filtro de vencidos en Cartera (y se lo dice a
     * JS) y, si su compuerta deja, la abre él mismo; el aviso a JS sale
     * igual que siempre. Ver CarteraNavegacion.antesDeVerVencidos.
     */
    private fun verVencidos() {
        try {
            CarteraNavegacion.antesDeVerVencidos(this)
        } catch (err: Throwable) {
            Traza.anota("HoySheet.verVencidos", err)
        }
        emitirSimple("verVencidos")
    }

    /**
     * Llamar es una acción de sistema operativo pura (abrir un Intent
     * con un esquema), sin ninguna lógica de negocio en medio — igual
     * que en el HTML es un <a href="tel:">. Kotlin la resuelve directo,
     * mismo criterio ya aplicado en Cartera.
     */
    private fun llamar(telefono: String) {
        if (telefono.isBlank()) return
        try {
            startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$telefono")))
        } catch (err: Throwable) {
            Traza.anota("HoySheet.llamar", err)
        }
    }

    /**
     * WhatsApp directo — misma acción de sistema pura que llamar(),
     * mismo criterio ya aplicado en Cartera (notificarWhatsapp). Solo
     * la usa el botón de llamar de "Ruta de hoy" (ver Fila.Cliente en
     * HoyAdapter); el resto de la app sigue marcando por teléfono.
     */
    private fun whatsapp(telefono: String) {
        if (telefono.isBlank()) return
        try {
            val soloDigitos = telefono.filter { it.isDigit() }
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/52$soloDigitos")))
        } catch (err: Throwable) {
            Traza.anota("HoySheet.whatsapp", err)
        }
    }

    private fun emitir(evento: String, clienteId: String) {
        if (clienteId.isBlank()) return
        val datos = JSObject()
        datos.put("clienteId", clienteId)
        HoySheetPlugin.emitirEvento(evento, datos)
    }

    /**
     * El toque en un cliente (v417): con la compuerta abierta, Kotlin
     * abre la ficha aquí mismo y el aviso a JS lleva su turno, para que
     * JS la complete en sitio en vez de abrir otra. Sin turno, todo como
     * en la v416. Ver FichaDirecta.kt.
     */
    private fun emitirFicha(clienteId: String) {
        if (clienteId.isBlank()) return
        val datos = JSObject()
        datos.put("clienteId", clienteId)
        ShellNav.fichaDirecta(this, clienteId)?.let { datos.put("fichaDirecta", it) }
        HoySheetPlugin.emitirEvento("verFichaCliente", datos)
    }

    /**
     * La pantalla quedó sin datos (Android la recreó, o se reusó desde la
     * barra): se piden a JS como siempre, o —sin WebView— los repinta
     * Kotlin con la cartera nativa (v419, ArranqueNativo).
     */
    private fun pedirDatos() {
        // Después de onCreate: repintar pide la pantalla ya registrada como abierta.
        if (ArranqueNativo.sinJs()) android.os.Handler(android.os.Looper.getMainLooper()).post { HoyDirecto.alCambiarLaCarteraNativa() }
        else HoySheetPlugin.emitirEvento("hoyPideDatos", JSObject())
    }

    private fun emitirSimple(evento: String) {
        HoySheetPlugin.emitirEvento(evento, JSObject())
    }

    override fun onDestroy() {
        Traza.anota("hoy.onDestroy", "act=${System.identityHashCode(this)} eraLaAbierta=${instanciaAbierta === this}")
        gala?.destruir()
        if (instanciaAbierta === this) {
            instanciaAbierta = null
            // Avisa a JS que esta pantalla ya no está: sin esto, JS
            // seguiría creyendo que sigue abierta y volver a tocar
            // "Hoy" no la reabriría. v418: por HoyNavegacion, que borra
            // también la búsqueda de su copia (como hace JS al oírlo).
            HoyNavegacion.cerrada()
        }
        super.onDestroy()
    }

    /** Para que el plugin no apile una Activity encima de otra. */
    fun estaViva(): Boolean = !isFinishing && !isDestroyed

    /**
     * v426: el «¿Salir de Convenios?» que hacía JS en Hoy (window._confirmar:
     * Continuar / Cancelar). Continuar cierra la app entera, como
     * App.exitApp(): finishAffinity cierra Hoy, lo que haya quedado debajo
     * (una Cartera o un Ajustes que el cierre diferido soltó sin cerrar) y
     * MainActivity. Con finish() a secas, esa pantalla de debajo aparecía en
     * vez de salir. Sin poder preguntar, la respuesta segura es no salir, y
     * se dice.
     */
    private fun preguntarSalir() {
        try {
            android.app.AlertDialog.Builder(this)
                .setMessage("¿Salir de Convenios?")
                .setPositiveButton("Continuar") { _, _ ->
                    Traza.anota("hoy.atras", "salir confirmado")
                    finishAffinity()
                }
                .setNegativeButton("Cancelar", null)
                .show()
        } catch (err: Throwable) {
            Traza.avisa("hoy.atras", "No se pudo mostrar la pregunta para salir (" +
                (err.message ?: err.javaClass.simpleName) + "). No se hizo nada; inténtalo otra vez.")
        }
    }


}
