package mx.controla.convau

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
 * nada; Cartera no se entera.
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
            val gen = ultimo.incrementAndGet()
            hilo.execute { preparar(gen, ahora, kpis, urgencia, zona, disponibles) }
        } catch (err: Throwable) {
            Traza.anota("EspejoCartera.recibir", err)
        }
    }

    private fun preparar(gen: Long, ahora: Long, kpis: String, urgencia: String, zona: String, disponibles: String) {
        if (gen != ultimo.get()) return
        try {
            // Las mismas cuatro llaves que devuelve CarteraContrato.armar.
            val arbol = LinkedHashMap<String, Any?>()
            arbol["kpis"] = Espejos.aArbol(JSONTokener(kpis).nextValue())
            arbol["gruposUrgencia"] = Espejos.aArbol(JSONTokener(urgencia).nextValue())
            arbol["gruposZona"] = Espejos.aArbol(JSONTokener(zona).nextValue())
            arbol["zonasDisponibles"] = Espejos.aArbol(JSONTokener(disponibles).nextValue())
            val js = CarteraContrato.sinMiniaturas(arbol)
            if (CarteraContrato.dejaClientesFuera(js)) {
                Espejos.sinComparar(NOMBRE, TITULO)
                return
            }
            Espejos.comparar(NOMBRE, TITULO, js, confirmar = true) {
                val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return@comparar null
                CarteraContrato.armar(crudos, ahora)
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
