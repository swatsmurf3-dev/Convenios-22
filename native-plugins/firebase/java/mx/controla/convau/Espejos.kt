package mx.controla.convau

import com.getcapacitor.JSObject
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong

/**
 * ═══════════════════════════════════════════════════════════════════
 * Espejos — la base común de los espejos de la migración (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Un espejo arma del lado nativo lo mismo que ya arma JS y lo compara
 * SIN USARLO. Es el primer paso del método de la migración (ver
 * MIGRACION.md): Kotlin toma el control de una pieza solo cuando su
 * espejo lleva días de campo diciendo «idéntico».
 *
 * EspejoHoy (v412) fue el primero y se escribió a mano de punta a
 * punta. Esto saca de ahí lo que se repite para que cada espejo nuevo
 * sea solo su cálculo:
 *
 *   · un contador por espejo, con el mismo resumen para todos;
 *   · un hilo propio, fuera del principal, compartido;
 *   · la confirmación a los 3 s: una diferencia se vuelve a armar con
 *     los datos nativos de ESE momento y solo cuenta si persiste (tras
 *     una escritura, el SDK nativo ve el cambio cientos de milisegundos
 *     después que JS);
 *   · el paso de org.json a mapas y listas, que es lo que compara
 *     EspejoArbol.
 *
 * El resumen de todos sale en FirebaseNativeBridge.diagnostico() bajo
 * "espejos" y JS lo pinta en Ajustes → Permisos (_ajFbEspejosTexto).
 *
 * DOS FORMAS DE ALIMENTAR UN ESPEJO:
 *
 *   1. Desde un plugin que ya recibe el contrato de JS (Cartera, la
 *      ficha): el plugin llama a comparar() con lo que recibió y con una
 *      función que arma lo nativo.
 *   2. Desde JS directo, para lo que no pasa por ninguna pantalla (una
 *      escritura, un aviso): JS llama a FirebaseNativePlugin.espejo()
 *      con nombre, entrada y su propio resultado, y el plugin despacha a
 *      la función de ese espejo.
 */
object Espejos {

    private const val ESPERA_CONFIRMAR_S = 3L

    /** El contador de UN espejo. Solo lo escribe el hilo de los espejos. */
    class Contador(val nombre: String, @Volatile var titulo: String) {
        @Volatile var activo = true
        @Volatile var identicas = 0
        @Volatile var difieren = 0
        @Volatile var pasajeras = 0
        @Volatile var sinDatos = 0
        @Volatile var sinComparar = 0
        @Volatile var errores = 0
        @Volatile var ultimaDiferencia = ""
        @Volatile var ultimaDiferenciaMs = 0L
        @Volatile var ultimaIdenticaMs = 0L
        @Volatile var ultimoError = ""
        @Volatile var msArmado = -1L
        internal val generacion = AtomicLong(0)

        fun resumen(): JSObject {
            val o = JSObject()
            o.put("titulo", titulo)
            o.put("activo", activo)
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
            return o
        }
    }

    private val registro = ConcurrentHashMap<String, Contador>()
    private val orden = java.util.Collections.synchronizedList(ArrayList<String>())

    private val hilo = Executors.newSingleThreadScheduledExecutor(java.util.concurrent.ThreadFactory { r ->
        Thread(r, "Espejos").apply { isDaemon = true; priority = Thread.MIN_PRIORITY }
    })

    /** El contador de ese espejo; lo crea la primera vez. */
    fun de(nombre: String, titulo: String): Contador {
        val c = registro.getOrPut(nombre) {
            orden.add(nombre)
            Contador(nombre, titulo)
        }
        if (c.titulo != titulo) c.titulo = titulo
        return c
    }

    /**
     * Compara lo que dio JS con lo que arma el lado nativo, fuera del
     * hilo principal.
     *
     * `armarNativo` devuelve el árbol nativo (mapas, listas, números,
     * textos) o null si el lado nativo todavía no tiene datos; en ese
     * caso se cuenta como «sin datos», no como diferencia.
     *
     * `deJs` puede llegar ya como árbol o como org.json; se convierte.
     *
     * `confirmar`: si una diferencia se vuelve a medir a los 3 s. Sirve
     * cuando lo nativo depende de la cartera que ve el SDK (que llega
     * tarde tras una escritura). Para un cálculo puro sobre una entrada
     * que manda JS no hace falta: la misma entrada da el mismo resultado.
     */
    fun comparar(
        nombre: String, titulo: String, deJs: Any?, confirmar: Boolean = true,
        armarNativo: () -> Any?
    ) {
        val c = de(nombre, titulo)
        if (!c.activo) return
        try {
            val gen = c.generacion.incrementAndGet()
            val js = aArbol(deJs)
            hilo.execute { intentar(c, gen, js, confirmar, armarNativo, false) }
        } catch (err: Throwable) {
            Traza.anota("Espejos.$nombre", err)
        }
    }

    /** Para cuando JS mandó algo que el espejo no puede comparar (otro día, una búsqueda…). */
    fun sinComparar(nombre: String, titulo: String) {
        de(nombre, titulo).sinComparar++
    }

    private fun intentar(
        c: Contador, gen: Long, js: Any?, confirmar: Boolean,
        armarNativo: () -> Any?, esConfirmacion: Boolean
    ) {
        try {
            if (gen != c.generacion.get()) return
            val t0 = System.nanoTime()
            val nativo = armarNativo()
            c.msArmado = (System.nanoTime() - t0) / 1_000_000L
            if (nativo == null) {
                c.sinDatos++
                return
            }
            val dif = EspejoArbol.primeraDiferencia(js, aArbol(nativo))
            if (dif == null) {
                c.identicas++
                if (esConfirmacion) c.pasajeras++
                c.ultimaIdenticaMs = System.currentTimeMillis()
                return
            }
            if (confirmar && !esConfirmacion) {
                hilo.schedule(Runnable {
                    intentar(c, gen, js, confirmar, armarNativo, true)
                }, ESPERA_CONFIRMAR_S, TimeUnit.SECONDS)
                return
            }
            c.difieren++
            c.ultimaDiferencia = dif
            c.ultimaDiferenciaMs = System.currentTimeMillis()
            Traza.anota("Espejo." + c.nombre, dif)
        } catch (err: Throwable) {
            c.errores++
            c.ultimoError = err.javaClass.simpleName + ": " + (err.message ?: "")
            Traza.anota("Espejo." + c.nombre, err)
        }
    }

    /** Todos los espejos, en el orden en que se registraron. */
    fun resumen(): JSObject {
        val o = JSObject()
        val nombres = synchronized(orden) { ArrayList(orden) }
        for (n in nombres) {
            val c = registro[n] ?: continue
            o.put(n, c.resumen())
        }
        return o
    }

    /** org.json (o texto JSON) a mapas y listas de Kotlin. Lo demás pasa tal cual. */
    fun aArbol(v: Any?): Any? = when (v) {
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
        is Map<*, *> -> {
            val m = LinkedHashMap<String, Any?>()
            for ((k, x) in v) m[k.toString()] = aArbol(x)
            m
        }
        is List<*> -> v.map { aArbol(it) }
        else -> v
    }
}
