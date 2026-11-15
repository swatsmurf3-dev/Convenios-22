package mx.controla.convau

import mx.controla.convau.ConversacionWhatsApp.Mensaje
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * ═══════════════════════════════════════════════════════════════════
 * ConversacionesNube — `conversaciones/<cliente>` en Firebase (v524, Gala.LECTOR_WHATSAPP)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Paso 2 del lector de WhatsApp (PLAN-GALA §58). La conversación de cada cliente vive en su
 * propio nodo, aparte de `clientes`: la cartera no la baja; solo se lee al abrir la ficha o la
 * hoja Mensaje de ese cliente, o cuando el lector necesita juntar.
 *
 * Una copia en memoria (`cache`) para que la hoja y la ficha no esperen a la red. Solo se
 * escribe a Firebase lo que se juntó sobre una lectura buena: si no se pudo leer (sin señal,
 * sin la regla), lo nuevo queda en `soloAqui` y no se pisa lo que haya allá. Qué se junta lo
 * decide ConversacionGuardada (nucleo, JUnit); aquí solo se lee y se escribe.
 */
object ConversacionesNube {

    /** Lo leído de Firebase (o juntado sobre eso): lo que se puede escribir encima. */
    private val cache = ConcurrentHashMap<String, List<Mensaje>>()
    /** Lo juntado sin poder leer Firebase: se enseña y va a la IA, pero no se escribe. */
    private val soloAqui = ConcurrentHashMap<String, List<Mensaje>>()
    /** El último problema de cada cliente (leer o escribir), para la ficha. */
    private val problemas = ConcurrentHashMap<String, String>()

    private fun ruta(clave: String) = ConversacionGuardada.NODO + "/" + clave

    /** Lo que se sabe de este cliente ahora mismo (sin red), o null si todavía no se leyó. */
    fun guardada(clave: String): List<Mensaje>? = soloAqui[clave] ?: cache[clave]

    fun problema(clave: String): String? = problemas[clave]

    /** Lee de Firebase (una vez) y avisa en el hilo principal. */
    fun cargar(clave: String, alTerminar: (List<Mensaje>?, String?) -> Unit = { _, _ -> }) {
        if (clave.isBlank()) { alTerminar(null, "sin cliente"); return }
        FirebaseNativeBridge.leerUnaVez(ruta(clave), 5_000L) { valor, error ->
            if (error == null) {
                val l = ConversacionGuardada.deNodo(valor)
                cache[clave] = l
                // Lo que se juntó sin red se vuelve a juntar sobre lo leído.
                soloAqui.remove(clave)?.let { pendiente -> juntarSobre(clave, l, pendiente) }
                if (problemas[clave]?.startsWith(LEER) == true) problemas.remove(clave)
                alTerminar(guardada(clave), null)
            } else {
                problemas[clave] = LEER + error + ayuda(error)
                alTerminar(guardada(clave), error)
            }
        }
    }

    /** Desde un hilo de fondo (la hoja Mensaje, al generar): lo que haya, esperando a la red hasta `topeMs`. */
    fun esperar(clave: String, topeMs: Long): List<Mensaje>? {
        guardada(clave)?.let { return it }
        val listo = CountDownLatch(1)
        var r: List<Mensaje>? = null
        cargar(clave) { l, _ -> r = l; listo.countDown() }
        listo.await(topeMs, TimeUnit.MILLISECONDS)
        return r ?: guardada(clave)
    }

    /** Lo que leyó el lector: se junta con lo guardado y, si cambió algo, se escribe. Hilo principal. */
    fun juntarYGuardar(clave: String, vistos: List<Mensaje>, hoy: String) {
        if (vistos.isEmpty()) return
        val base = cache[clave]
        if (base != null) { juntarSobre(clave, base, vistos, hoy); return }
        cargar(clave) { _, error ->
            if (error == null) juntarSobre(clave, cache[clave] ?: emptyList(), vistos, hoy)
            else ConversacionGuardada.juntar(soloAqui[clave] ?: emptyList(), vistos, hoy)?.let { soloAqui[clave] = it }
        }
    }

    private fun juntarSobre(clave: String, base: List<Mensaje>, vistos: List<Mensaje>, hoy: String = hoyDe()) {
        val j = ConversacionGuardada.juntar(base, vistos, hoy) ?: return
        cache[clave] = j
        val em = FirebaseNativeBridge.escribir("set", ruta(clave), ConversacionGuardada.aNodo(j, System.currentTimeMillis())) { error ->
            if (error != null) problemas[clave] = GUARDAR + error + ayuda(error) else if (problemas[clave]?.startsWith(GUARDAR) == true) problemas.remove(clave)
        }
        if (em.motivo != null) problemas[clave] = GUARDAR + em.motivo
    }

    /** «Borrar lo guardado» de la ficha: en Firebase y aquí. */
    fun borrar(clave: String, alTerminar: (String?) -> Unit) {
        cache[clave] = emptyList()
        soloAqui.remove(clave)
        LectorWhatsAppEstado.olvidar(clave)
        val em = FirebaseNativeBridge.escribir("remove", ruta(clave), null) { error -> alTerminar(error) }
        if (em.motivo != null) alTerminar(em.motivo)
    }

    private fun hoyDe(): String {
        val c = java.util.Calendar.getInstance()
        return "%04d-%02d-%02d".format(c.get(java.util.Calendar.YEAR), c.get(java.util.Calendar.MONTH) + 1, c.get(java.util.Calendar.DAY_OF_MONTH))
    }

    /** Sin la regla de Firebase el error dice «Permission denied»: que se sepa qué hacer. */
    private fun ayuda(error: String): String =
        if (error.contains("ermission", ignoreCase = true)) " · falta la regla de «conversaciones» en Firebase (REGLAS-FIREBASE.txt)" else ""

    private const val LEER = "No se pudo leer lo guardado: "
    private const val GUARDAR = "No se guardó en Firebase: "
}
