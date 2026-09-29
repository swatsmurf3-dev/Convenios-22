package mx.controla.convau

import com.getcapacitor.JSObject
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong

/**
 * ═══════════════════════════════════════════════════════════════════
 * EspejoHoy — el contrato de Hoy, comparado en el teléfono (v412)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Cada vez que JS le entrega su contrato a Hoy (mostrarHoy o
 * actualizarHoy), aquí se arma el mismo contrato con HoyContrato a
 * partir de los datos que ve FirebaseNativeBridge, y se comparan árbol
 * contra árbol. El resultado sale en Ajustes → Permisos.
 *
 * NO TOCA LA PANTALLA. Hoy se sigue pintando con lo de JS, sin un solo
 * cambio. Esto es el tercer espejo de la migración, después del de los
 * datos (huellas) y el de los cálculos (resumen): el que dice si Hoy se
 * puede armar sin el WebView. Cuando diga "idéntico" durante días de
 * campo, el menú podrá abrir Hoy directo — y el viaje por JS que causa
 * las ventanas muertas deja de existir para la pantalla que más se usa.
 *
 * ═══ UNA DIFERENCIA SE CONFIRMA ANTES DE CONTARLA ═══
 * Tras un cobro, JS escribe con su SDK y ve el cambio al instante; el
 * SDK nativo lo recibe del servidor cientos de milisegundos después. Si
 * se comparara justo ahí, saldría "difiere" cada vez que se cobra, y un
 * espejo que grita siempre enseña a no mirarlo. Por eso una diferencia
 * se vuelve a comparar a los 3 s con los datos nativos de ESE momento.
 * Solo si persiste se cuenta. Si mientras tanto JS mandó un contrato
 * más nuevo, la comparación vieja se descarta: la nueva manda.
 *
 * FUERA DEL HILO PRINCIPAL. Armar 400 clientes y comparar el árbol es
 * poco, pero no es cero, y Hoy se repinta con cada cambio de Firebase.
 * Va en un hilo propio, uno solo, así que los contadores no se pisan.
 *
 * Interruptor: ACTIVO. En false no se compara nada y Hoy no se entera.
 */
object EspejoHoy {

    private const val ACTIVO = true
    private const val ESPERA_CONFIRMAR_S = 3L

    private val hilo = Executors.newSingleThreadScheduledExecutor(java.util.concurrent.ThreadFactory { r ->
        Thread(r, "EspejoHoy").apply { isDaemon = true; priority = Thread.MIN_PRIORITY }
    })
    private val generacion = AtomicLong(0)

    // Contadores: solo los escribe el hilo del espejo, salvo sinComparar,
    // que solo lo escribe el hilo principal. @Volatile para leerlos
    // desde el diagnóstico.
    @Volatile private var identicas = 0
    @Volatile private var difieren = 0
    @Volatile private var pasajeras = 0
    @Volatile private var sinDatos = 0
    @Volatile private var sinComparar = 0
    @Volatile private var errores = 0
    @Volatile private var ultimaDiferencia = ""
    @Volatile private var ultimaDiferenciaMs = 0L
    @Volatile private var ultimaIdenticaMs = 0L
    @Volatile private var ultimoError = ""
    @Volatile private var msArmado = -1L

    // La compuerta de HoyDirecto (v413). ultimoComparable lo escribe el
    // hilo principal; ultimoIdentico, el del espejo.
    @Volatile private var ultimoComparable = false
    @Volatile private var ultimoIdentico = false

    /**
     * ¿Puede HoyDirecto abrir Hoy sin esperar a JS? null = sí. Si no, el
     * motivo, que sale en el diagnóstico.
     *
     * Todo se mide en ESTE arranque de la app: un "idéntico" de ayer no
     * dice nada de la cartera de hoy ni del SDK que se conectó hoy. Y
     * una sola diferencia confirmada la cierra hasta reiniciar: no hay
     * forma de saber desde aquí si la causa ya pasó.
     */
    fun compuertaCerrada(): String? = when {
        !ACTIVO -> "espejo apagado"
        difieren > 0 -> "el espejo encontró una diferencia en esta sesión"
        identicas == 0 -> "el espejo aún no confirma ninguna comparación en esta sesión"
        !ultimoComparable -> "Hoy estaba en otro día o con búsqueda"
        !ultimoIdentico -> "la última comparación está por confirmarse"
        else -> null
    }

    /**
     * Lo llaman mostrarHoy y actualizarHoy con lo mismo que reciben.
     * Nunca lanza y nunca bloquea: se encola y vuelve.
     */
    fun comparar(comparable: Boolean, cabeceraJson: String, seccionesJson: String, vacioJson: String, textoMas: String) {
        if (!ACTIVO) return
        ultimoComparable = comparable
        if (!comparable) {
            // Otro día del calendario o una búsqueda activa: HoyContrato
            // solo arma el día de hoy sin búsqueda.
            sinComparar++
            return
        }
        try {
            val gen = generacion.incrementAndGet()
            hilo.execute { intentar(gen, cabeceraJson, seccionesJson, vacioJson, textoMas, false) }
        } catch (err: Throwable) {
            Traza.anota("EspejoHoy.comparar", err)
        }
    }

    private fun intentar(
        gen: Long, cabeceraJson: String, seccionesJson: String, vacioJson: String, textoMas: String,
        esConfirmacion: Boolean
    ) {
        try {
            // Llegó un contrato más nuevo: éste ya no dice nada.
            if (gen != generacion.get()) return
            val clientes = FirebaseNativeBridge.clientesParaEspejo()
            if (clientes == null) {
                sinDatos++
                return
            }
            val t0 = System.nanoTime()
            val nativo = HoyContrato.armar(clientes, System.currentTimeMillis())
            msArmado = (System.nanoTime() - t0) / 1_000_000L

            val js = LinkedHashMap<String, Any?>()
            js["cabecera"] = aArbol(JSONObject(cabeceraJson))
            js["secciones"] = aArbol(JSONArray(seccionesJson))
            js["vacio"] = if (vacioJson.isBlank()) null else aArbol(JSONObject(vacioJson))
            js["textoMas"] = textoMas

            val dif = EspejoArbol.primeraDiferencia(js, nativo)
            if (dif == null) {
                ultimoIdentico = true
                identicas++
                if (esConfirmacion) pasajeras++
                ultimaIdenticaMs = System.currentTimeMillis()
                return
            }
            // Mientras se confirma, la compuerta se cierra: si la
            // diferencia es de verdad, abrir directo pintaría la versión
            // equivocada.
            ultimoIdentico = false
            if (!esConfirmacion) {
                // Runnable explícito: schedule() también acepta Callable,
                // y una lambda que devuelve Unit encaja en los dos.
                hilo.schedule(Runnable {
                    intentar(gen, cabeceraJson, seccionesJson, vacioJson, textoMas, true)
                }, ESPERA_CONFIRMAR_S, TimeUnit.SECONDS)
                return
            }
            difieren++
            ultimaDiferencia = dif
            ultimaDiferenciaMs = System.currentTimeMillis()
            Traza.anota("EspejoHoy", dif)
        } catch (err: Throwable) {
            errores++
            ultimoError = err.javaClass.simpleName + ": " + (err.message ?: "")
            Traza.anota("EspejoHoy", err)
        }
    }

    /** org.json a mapas y listas de Kotlin, que es lo que compara EspejoArbol. */
    private fun aArbol(v: Any?): Any? = when (v) {
        null, JSONObject.NULL -> null
        is JSONObject -> {
            val m = LinkedHashMap<String, Any?>()
            val claves = v.keys()
            while (claves.hasNext()) {
                val k = claves.next()
                m[k] = aArbol(v.opt(k))
            }
            m
        }
        is JSONArray -> {
            val l = ArrayList<Any?>(v.length())
            for (i in 0 until v.length()) l.add(aArbol(v.opt(i)))
            l
        }
        else -> v
    }

    /** Para Ajustes → Permisos. */
    fun resumen(): JSObject {
        val o = JSObject()
        o.put("activo", ACTIVO)
        o.put("identicas", identicas)
        o.put("difieren", difieren)
        o.put("pasajeras", pasajeras)
        o.put("sinDatos", sinDatos)
        o.put("sinComparar", sinComparar)
        o.put("errores", errores)
        o.put("ultimaDiferencia", ultimaDiferencia)
        o.put("ultimaDiferenciaMs", ultimaDiferenciaMs)
        o.put("ultimaIdenticaMs", ultimaIdenticaMs)
        o.put("ultimoError", ultimoError)
        o.put("msArmado", msArmado)
        o.put("compuerta", compuertaCerrada() ?: "")
        return o
    }
}
