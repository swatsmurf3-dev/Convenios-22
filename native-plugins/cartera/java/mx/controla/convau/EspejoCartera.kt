package mx.controla.convau

import com.getcapacitor.JSObject
import com.getcapacitor.PluginCall
import org.json.JSONTokener
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicLong

/**
 * ═══════════════════════════════════════════════════════════════════
 * EspejoCartera — el contenido de Cartera, comparado en el teléfono (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Cada vez que JS le entrega a Cartera sus cuatro JSON (mostrarCartera o
 * actualizarCartera), aquí se arma lo mismo con CarteraContrato a partir
 * de la cartera cruda que ve FirebaseNativeBridge, y Espejos compara
 * árbol contra árbol. El resultado sale en Ajustes → Permisos, en la
 * línea «Cartera nativa».
 *
 * NO TOCA LA PANTALLA. Cartera se sigue pintando con lo de JS, sin un
 * solo cambio: esto solo lee lo que el plugin ya recibió.
 *
 * ═══ QUÉ SE COMPARA Y QUÉ NO ═══
 *   · Se compara TODO lo que mandó JS: KPIs, grupos por urgencia, grupos
 *     por zona con su lugar en el mapa, y la lista de zonas del selector.
 *   · Menos la miniatura de cada cliente (fotoMiniDataUrl): sale del
 *     nodo fotosMini/, que el lado nativo no lee. Se quita de lo de JS
 *     y el resto del cliente se compara igual (CarteraContrato.sinMiniaturas).
 *   · Si un filtro (estado, tipo, zona) o la búsqueda dejaron clientes
 *     fuera, NO se compara y se cuenta «sin comparar»: esos filtros son
 *     estado de JS que Kotlin no ve. Se sabe sin preguntarle a JS porque
 *     los grupos de urgencia suman menos que kpis.total
 *     (CarteraContrato.dejaClientesFuera). Un filtro que no deja a nadie
 *     fuera da el mismo árbol que sin filtro, y ése sí se compara.
 *
 * ═══ FUERA DEL HILO PRINCIPAL, Y FUERA DEL DE CAPACITOR ═══
 * Los JSON de Cartera con 400 clientes y sus miniaturas pueden pasar de
 * 1 MB (van dos veces: por urgencia y por zona). Leerlos con org.json en
 * el hilo principal se notaría al abrir Cartera;
 * en el hilo de los plugins retrasaría la llamada siguiente de JS (tras
 * cada cambio de Firebase llegan actualizarCartera y actualizarHoy
 * juntos). Por eso aquí solo se toman las cadenas y se encolan: la
 * lectura va en un hilo propio, y la comparación, en el de Espejos.
 * Espejos.comparar convierte `deJs` en el hilo de quien llama, así que
 * se le entrega ya como árbol, desde este hilo.
 *
 * ═══ LA HORA ES LA DE LA LLEGADA ═══
 * pagoIdx lee `new Date()`, y JS la leyó justo antes de llamar al
 * plugin. Se toma la hora al recibir la llamada y se usa también en la
 * confirmación de los 3 s: lo que se pregunta entonces es si la cartera
 * nativa de ESE momento da lo mismo que JS a SU hora. Con la hora de la
 * confirmación, un cliente que cruza de semana justo ahí saldría como
 * diferencia sin serlo.
 *
 * Interruptor: ACTIVO. En false no se lee, no se arma y no se compara
 * nada; Cartera no se entera (y CarteraDirecto no abre ni repinta: su
 * compuerta dice «espejo apagado»).
 *
 * ═══ LA COMPUERTA DE CarteraDirecto (v417) ═══
 * De aquí sale lo que CarteraDirecto necesita para abrir o repintar
 * Cartera sin JS: si en ESTE arranque el espejo ya confirmó una
 * comparación idéntica y ninguna diferencia, si lo último de JS era
 * comparable y si no hay filtro puesto (compuertaCerrada). También
 * guarda las últimas miniaturas que mandó JS, que Kotlin no sabe leer
 * de Firebase y sin las que la lista saldría sin fotos.
 */
object EspejoCartera {

    const val ACTIVO = true

    private const val NOMBRE = "cartera"
    private const val TITULO = "Cartera nativa"

    private val hilo = Executors.newSingleThreadExecutor(java.util.concurrent.ThreadFactory { r ->
        Thread(r, "EspejoCartera").apply { isDaemon = true; priority = Thread.MIN_PRIORITY }
    })

    /** El último contrato recibido: si llega otro antes de leer éste, éste ya no dice nada. */
    private val ultimo = AtomicLong(0)

    // La compuerta. Los escribe el hilo de este espejo (ultimoComparable)
    // y el de Espejos (ultimoIdentico); los lee el principal.
    @Volatile private var ultimoComparable = false
    @Volatile private var ultimoIdentico = false

    // Los filtros que la pantalla le pidió a JS, con la MISMA mezcla que
    // hace el oyente de 'cambioFiltro' en index.html: cada llave que
    // viene reemplaza la suya; la que no viene se queda como estaba.
    @Volatile private var filtroEstado = ""
    @Volatile private var filtroTipo = ""
    @Volatile private var filtroZona = ""
    @Volatile private var busqueda = ""

    /** Las últimas miniaturas que mandó JS, por clienteId. Ver CarteraContrato.miniaturasNuevas. */
    @Volatile var miniaturas: Map<String, String> = emptyMap()
        private set

    /**
     * ¿Puede Kotlin abrir o repintar Cartera sin esperar a JS? null = sí.
     * Si no, el motivo, que sale en Permisos. Ver
     * CarteraContrato.motivoCompuertaCerrada.
     */
    fun compuertaCerrada(): String? {
        // v419: sin WebView no hay JS contra qué comparar (ArranqueNativo).
        if (ArranqueNativo.sinJs()) return null
        // Sin preguntarle a Espejos: de() crearía una línea «Cartera
        // nativa» vacía en Permisos para un espejo apagado.
        if (!ACTIVO) return "espejo apagado"
        val c = Espejos.de(NOMBRE, TITULO)
        // v418: con los filtros directos Kotlin arma CON los filtros de JS,
        // así que un filtro puesto ya no la cierra (la v417 sí).
        return CarteraContrato.motivoCompuertaCerrada(
            c.activo, c.identicas, c.difieren, c.errores,
            ultimoComparable, ultimoIdentico, !CarteraNavegacion.FILTROS_DIRECTOS && hayFiltroEnPantalla()
        )
    }

    /**
     * v418 · JS ya procesó el último toque de filtros de Kotlin y quedó con
     * OTROS filtros (CarteraNavegacion): la regla portada no es la de JS.
     * Cuenta como diferencia confirmada: la compuerta se cierra en esta sesión.
     */
    fun desfaseDeFiltros(detalle: String) {
        if (!ACTIVO) return
        try {
            hilo.execute {
                try {
                    val c = Espejos.de(NOMBRE, TITULO)
                    ultimoIdentico = false
                    c.difieren++
                    c.ultimaDiferencia = "filtros de Cartera: $detalle"
                    c.ultimaDiferenciaMs = System.currentTimeMillis()
                    Traza.anota("EspejoCartera", c.ultimaDiferencia)
                } catch (err: Throwable) {
                    Traza.anota("EspejoCartera.desfase", err)
                }
            }
        } catch (err: Throwable) {
            Traza.anota("EspejoCartera.desfase", err)
        }
    }

    private fun hayFiltroEnPantalla(): Boolean =
        filtroEstado.isNotEmpty() || filtroTipo.isNotEmpty() || filtroZona.isNotEmpty() || busqueda.isNotEmpty()

    /**
     * Lo llama CarteraSheetPlugin.notificar con cada 'cambioFiltro' que
     * la pantalla le manda a JS. Así la compuerta se cierra en el MISMO
     * toque del filtro, sin esperar a que JS devuelva la lista filtrada.
     */
    fun anotarFiltro(datos: JSObject) {
        try {
            if (datos.has("estado")) filtroEstado = datos.optString("estado", "")
            if (datos.has("tipo")) filtroTipo = datos.optString("tipo", "")
            if (datos.has("zona")) filtroZona = datos.optString("zona", "")
            if (datos.has("busqueda")) busqueda = datos.optString("busqueda", "")
        } catch (err: Throwable) {
            Traza.anota("EspejoCartera.anotarFiltro", err)
        }
    }

    /**
     * Lo llaman mostrarCartera y actualizarCartera con la misma llamada
     * que reciben. Nunca lanza y nunca bloquea: toma las cadenas, las
     * encola y vuelve.
     */
    fun recibir(call: PluginCall) {
        if (!ACTIVO) return
        try {
            val ahora = System.currentTimeMillis()
            val kpis = call.getString("kpisJson")
            // Sin KPIs el plugin rechaza la llamada: no hay nada que comparar.
            if (kpis.isNullOrBlank()) return
            val urgencia = call.getString("gruposUrgenciaJson") ?: "[]"
            val zona = call.getString("gruposZonaJson") ?: "[]"
            val disponibles = call.getString("zonasDisponiblesJson") ?: "[]"
            // v418: los filtros que dice tener JS (null sin el interruptor de
            // CarteraNavegacion). «Lo pintó JS» (CarteraDirecto.pintoJs) lo
            // dice ahora el plugin, que es quien sabe si lo pinta.
            val filtros = CarteraNavegacion.leer(call.getString("estadoJson")).filtros
            val gen = ultimo.incrementAndGet()
            hilo.execute { preparar(gen, ahora, kpis, urgencia, zona, disponibles, filtros) }
        } catch (err: Throwable) {
            Traza.anota("EspejoCartera.recibir", err)
        }
    }

    private fun preparar(
        gen: Long, ahora: Long, kpis: String, urgencia: String, zona: String, disponibles: String,
        filtros: CarteraContrato.Filtros?
    ) {
        if (gen != ultimo.get()) return
        try {
            // Las mismas cuatro llaves que devuelve CarteraContrato.armar.
            val arbol = LinkedHashMap<String, Any?>()
            arbol["kpis"] = Espejos.aArbol(JSONTokener(kpis).nextValue())
            arbol["gruposUrgencia"] = Espejos.aArbol(JSONTokener(urgencia).nextValue())
            arbol["gruposZona"] = Espejos.aArbol(JSONTokener(zona).nextValue())
            arbol["zonasDisponibles"] = Espejos.aArbol(JSONTokener(disponibles).nextValue())
            val js = CarteraContrato.sinMiniaturas(arbol)
            val completa = !CarteraContrato.dejaClientesFuera(js)
            miniaturas = CarteraContrato.miniaturasNuevas(miniaturas, arbol, completa)
            // v418: con los filtros de JS se compara SIEMPRE (Kotlin arma con
            // ellos); sin ellos, como la v417: solo si no dejó a nadie fuera.
            val comparable = filtros != null || completa
            ultimoComparable = comparable
            if (!comparable) {
                Espejos.sinComparar(NOMBRE, TITULO)
                return
            }
            // La compuerta necesita saber cómo salió ESTA comparación, y
            // Espejos solo cuenta. Así que aquí también se compara (es
            // barato junto a armar): la primera vez que difiere, la
            // compuerta se cierra mientras se confirma; si a los 3 s sigue
            // igual de distinta, Espejos la cuenta y se cierra ya para
            // toda la sesión.
            var intentos = 0
            Espejos.comparar(NOMBRE, TITULO, js, confirmar = true) {
                val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return@comparar null
                val nativo: Map<String, Any?> = try {
                    CarteraContrato.armar(crudos, ahora, filtros ?: CarteraContrato.Filtros())
                } catch (e: HoyContrato.JsLanza) {
                    // JS armó su lista y Kotlin dice que JS lanzaría: diferencia.
                    // (en «kpis», para que la diferencia lo diga en la primera línea).
                    mapOf("kpis" to "Kotlin lanzaría: " + (e.message ?: "JsLanza"))
                }
                intentos++
                val igual = EspejoArbol.primeraDiferencia(js, nativo) == null
                ultimoIdentico = igual
                if (!igual && intentos > 1) CarteraDirecto.diferenciaConfirmada()
                nativo
            }
        } catch (err: Throwable) {
            // Un JSON de JS que no se deja leer es un error del espejo, no
            // una diferencia: se cuenta como tal para que se vea en Permisos.
            val c = Espejos.de(NOMBRE, TITULO)
            c.errores++
            c.ultimoError = err.javaClass.simpleName + ": " + (err.message ?: "")
            Traza.anota("EspejoCartera", err)
        }
    }
}
