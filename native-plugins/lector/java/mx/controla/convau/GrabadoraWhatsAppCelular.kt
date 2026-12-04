package mx.controla.convau

import android.content.Context
import android.os.Build
import java.util.TimeZone
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit

/**
 * ═══════════════════════════════════════════════════════════════════
 * GrabadoraWhatsAppCelular — la grabación de los chats con tus clientes (v541, Gala.GRABAR_WHATSAPP)
 * ═══════════════════════════════════════════════════════════════════
 *
 * LectorWhatsApp le pasa cada pantalla del chat del cliente (sus nodos, ya copiados de
 * Android) con lo que hizo el gestor en ella, solo cuando la puerta (GrabadoraWhatsApp.Puerta)
 * ya comprobó que es el chat que la app abrió con su botón de WhatsApp. Aquí solo se junta, se
 * comprime y se guarda en el celular (GrabadoWhatsApp); QUÉ se graba y cómo lo decide
 * GrabadoraPax (nucleo, JUnit), igual que lo del banco. Solo lee: nunca toca WhatsApp.
 *
 * TODO EN SU HILO («GrabadoraWhatsApp», prioridad mínima): armar los renglones, comprimir y
 * escribir no le quita tiempo al lector, que sigue en el hilo principal. Cada pantalla, con su
 * renglón «c» (si ahí empieza el chat) y lo que hizo el gestor, va en una sola tarea: el reloj
 * (vence) no se mete en medio.
 *
 * WHATSAPP Y BUSINESS (Angel: «uso los dos»): cada pantalla dice de cuál es; la grabación lleva
 * la versión de la que va grabando (el renglón «i» de cada parte) y GrabadoWhatsApp recuerda
 * la de las dos (info.json, va en el encabezado del archivo).
 *
 * `actual`: la del lector prendido, para que «Compartir» saque primero lo que todavía tiene
 * juntado (vaciar). null si el lector está apagado.
 */
class GrabadoraWhatsAppCelular(private val ctx: Context) {

    private val hilo: ScheduledExecutorService = Executors.newSingleThreadScheduledExecutor { r ->
        Thread(r, "GrabadoraWhatsApp").apply {
            isDaemon = true
            priority = Thread.MIN_PRIORITY
        }
    }

    /** La versión de Conv·AU que graba (va en cada parte). */
    private val build: String = try {
        ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName ?: "sin nombre"
    } catch (err: Throwable) {
        "sin dato: " + err.javaClass.simpleName
    }

    /** Lo juntado (solo en el hilo de la grabadora). */
    private val g = GrabadoraPax.Grabacion(build)

    /** Cada WhatsApp que se ha grabado con su versión (solo en el hilo de la grabadora). */
    private val versiones = LinkedHashMap<String, String>()

    init {
        try {
            hilo.scheduleWithFixedDelay({ enHilo { salir -> salir(g.vence(System.currentTimeMillis())) } }, VENCE_S, VENCE_S, TimeUnit.SECONDS)
        } catch (err: Throwable) {
            Traza.anota("GrabadoraWhatsApp.reloj", err)
        }
    }

    /** De quién es el chat que empieza a grabarse: su clave en Conv·AU, su nombre y el título del chat. */
    class Inicio(val clave: String, val nombre: String, val titulo: String)

    /**
     * Una pantalla del chat del cliente. `inicio`: de quién es, si aquí empieza a grabarse (va
     * antes su renglón «c»), o null si sigue el mismo. `eventos`: lo que hizo el gestor en esa
     * ventana antes de ella. `nodos`: la pantalla, ya copiada de Android.
     */
    fun pantalla(pk: String, inicio: Inicio?, eventos: List<GrabadoraPax.Evento>, actividad: String?, nodos: List<GrabadoraPax.Nodo>) {
        val t = System.currentTimeMillis()
        enHilo { salir ->
            preparar(pk, t, salir)
            if (inicio != null) {
                // Con la hora de lo primero que pasó en el chat: los renglones quedan en orden.
                val desde = minOf(t, eventos.firstOrNull()?.t ?: t)
                salir(g.marca(desde, GrabadoraWhatsApp.renglonChat(desde, pk, inicio.clave, inicio.nombre, inicio.titulo)))
            }
            for (e in eventos) salir(g.evento(e))
            salir(g.pantalla(t, actividad, nodos))
        }
    }

    /**
     * Lo juntado sale ya a su archivo (antes de «Compartir»). Espera hasta `topeMs` a que quede
     * escrito; nunca en el hilo principal. Devuelve si alcanzó.
     */
    fun vaciar(topeMs: Long): Boolean {
        val listo = CountDownLatch(1)
        val pedido = enHilo { salir ->
            try { salir(g.cerrar()) } finally { listo.countDown() }
        }
        if (!pedido) return false
        return try {
            listo.await(topeMs, TimeUnit.MILLISECONDS)
        } catch (err: InterruptedException) {
            Thread.currentThread().interrupt()
            false
        }
    }

    /** El lector se apaga: sale lo que haya y el hilo termina. */
    fun soltar() {
        enHilo { salir -> salir(g.cerrar()) }
        try { hilo.shutdown() } catch (err: Throwable) { Traza.anota("GrabadoraWhatsApp.soltar", err) }
    }

    /**
     * Corre `que` en el hilo de la grabadora; cada parte que se cierre (puede ser más de una) se
     * guarda. Devuelve si quedó pedido (false: el hilo ya terminó).
     */
    private fun enHilo(que: (salir: (GrabadoraPax.Parte?) -> Unit) -> Unit): Boolean = try {
        hilo.execute {
            try {
                que { p -> if (p != null) guardar(p) }
            } catch (err: Throwable) {
                Traza.anota("GrabadoraWhatsApp", err)
            }
        }
        true
    } catch (err: Throwable) {
        // Ya apagado (RejectedExecutionException): no hay nada que grabar.
        Traza.anota("GrabadoraWhatsApp.enHilo", err)
        false
    }

    /** La app (WhatsApp o Business) y el día del registro: con otro día, lo del anterior sale como su última parte. */
    private fun preparar(pk: String, t: Long, salir: (GrabadoraPax.Parte?) -> Unit) {
        if (g.paquete != pk) {
            g.paquete = pk
            g.versionApp = versiones.getOrPut(pk) { versionDe(pk) }
        }
        salir(g.alDia(GrabadoraPax.diaDe(t, TimeZone.getDefault().getOffset(t))))
    }

    /** La versión de WhatsApp o de Business (necesita la consulta del manifest, paso del CI de la v541). */
    private fun versionDe(pk: String): String = try {
        val pi = ctx.packageManager.getPackageInfo(pk, 0)
        @Suppress("DEPRECATION")
        val codigo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) pi.longVersionCode else pi.versionCode.toLong()
        (pi.versionName ?: "sin nombre") + " (" + codigo + ")"
    } catch (err: Throwable) {
        "sin dato: " + err.javaClass.simpleName
    }

    /** Una parte, comprimida, al final del archivo de su día (GrabadoWhatsApp). */
    private fun guardar(p: GrabadoraPax.Parte) {
        val z = GrabadoraPax.comprimir(p.texto)
        if (p.dia == g.dia) g.subio(z.length)
        try {
            GrabadoWhatsApp.guardarParte(ctx, p, z, g.tope && p.dia == g.dia, build, versiones)
        } catch (err: Throwable) {
            Traza.anota("GrabadoraWhatsApp.guardar", err)
        }
    }

    companion object {
        /** La del lector prendido (null: apagado). La pone y la quita LectorWhatsApp. */
        @Volatile var actual: GrabadoraWhatsAppCelular? = null

        /** Cada cuánto se revisa si lo juntado ya tiene su tiempo (GrabadoraPax.PARTE_MS, PENDIENTE_MS). */
        private const val VENCE_S = 5L
    }
}
