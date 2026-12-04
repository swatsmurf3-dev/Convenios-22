package mx.controla.convau

import android.content.Context
import android.os.Build
import com.google.firebase.database.ServerValue
import java.util.TimeZone
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit

/**
 * ═══════════════════════════════════════════════════════════════════
 * GrabadoraBluebird — la grabación de la app del banco en el Bluebird (v538, Gala.GRABAR_PAX)
 * ═══════════════════════════════════════════════════════════════════
 *
 * LectorBanco le pasa cada pantalla de la app del banco (sus nodos, ya
 * copiados de Android) y cada cosa que hace el gestor. Aquí solo se junta,
 * se comprime y se sube a `registroPax`; QUÉ se graba y cómo lo decide
 * GrabadoraPax (nucleo, JUnit). Solo lee: nunca toca la app del banco.
 *
 * TODO EN SU HILO («GrabadoraPax», prioridad mínima): armar los renglones,
 * comprimir y pedir la escritura no le quita tiempo al lector, que sigue en
 * el hilo principal. La subida es un solo update (la parte, la cuenta del
 * día y lo último): Firebase la guarda en su cola de disco y la manda sola
 * aunque no haya red en ese momento.
 *
 * QUÉ APP: la que el lector reconoció por su barra de pasos, recordada en
 * GalaEstado: después de apagarse y prenderse, el lector graba desde la
 * primera pantalla, sin esperar a reconocerla otra vez. v539: si todavía no
 * reconoció ninguna, la del banco (GrabadoraPax.paqueteInicial); la v538
 * no grababa nada hasta que se abría una pantalla de pago.
 *
 * LOS 30 DÍAS: una vez al día, con la primera parte que sube, borra los
 * días que ya no se guardan (GrabadoraPax.diasABorrar).
 *
 * CÓMO VA: `estado` (lo lee el latido del lector, `lecturaPax/lector/gr`):
 * el día, cuántas pantallas lleva, si llegó al tope y el último error de
 * Firebase. Con él la fila de Ajustes del celular dice si falta la regla.
 */
class GrabadoraBluebird(private val ctx: Context) {

    private val hilo: ScheduledExecutorService = Executors.newSingleThreadScheduledExecutor { r ->
        Thread(r, "GrabadoraPax").apply {
            isDaemon = true
            priority = Thread.MIN_PRIORITY
        }
    }

    /** Lo juntado (solo en el hilo de la grabadora). */
    private val g = GrabadoraPax.Grabacion(LecturaPax.BUILD_LECTOR)

    /** La app del banco que se graba: la recordada o, v539, la del banco (nunca vacía). */
    @Volatile private var paquete: String = GrabadoraPax.paqueteInicial(GalaEstado.paxPaquete(ctx))

    /**
     * Lo que cuenta el latido (lo escribe el hilo de la grabadora; lo lee el principal). v539:
     * desde que se crea, para que el primer latido (el de prender el lector) ya diga que graba;
     * sin él, el celular decía que esa versión no graba hasta el latido siguiente.
     */
    @Volatile var estado: Map<String, Any?>? = GrabadoraPax.aLatido("", 0, false, null)
        private set

    /** El último error de Firebase al subir (null: la última subida llegó). Hilo principal y de la grabadora. */
    @Volatile private var ultimoError: String? = null

    /** El día que ya se revisó lo que se borra (hilo de la grabadora). */
    private var limpiado = ""

    init {
        try {
            hilo.scheduleWithFixedDelay({ enHilo { g.vence(System.currentTimeMillis()) } }, VENCE_S, VENCE_S, TimeUnit.SECONDS)
        } catch (err: Throwable) {
            Traza.anota("GrabadoraBluebird.reloj", err)
        }
    }

    /** ¿Se graba esta app? Solo la del banco. */
    fun graba(pk: String?): Boolean = pk != null && pk.isNotEmpty() && pk == paquete

    /**
     * El lector reconoció la app del banco. Si es la que ya se grababa (desde la v539, casi
     * siempre), nada cambia; si es otra, se graba esa de aquí en adelante y queda recordada.
     */
    fun reconocida(pk: String) {
        if (pk.isEmpty() || pk == paquete) return
        paquete = pk
        GalaEstado.anotarPaxPaquete(ctx, pk)
    }

    /** Una pantalla de la app del banco (sus nodos ya copiados de Android). */
    fun pantalla(pk: String, actividad: String?, nodos: List<GrabadoraPax.Nodo>) {
        val t = System.currentTimeMillis()
        enHilo {
            preparar(pk, t)
            g.pantalla(t, actividad, nodos)
        }
    }

    /** Lo que hizo el gestor (o una ventana que se abrió) en la app del banco. */
    fun evento(pk: String, e: GrabadoraPax.Evento) {
        enHilo {
            preparar(pk, e.t)
            g.evento(e)
        }
    }

    /** El lector se apaga: sale lo que haya y el hilo termina. */
    fun soltar() {
        enHilo { g.cerrar() }
        try { hilo.shutdown() } catch (err: Throwable) { Traza.anota("GrabadoraBluebird.soltar", err) }
    }

    /** Corre `que` en el hilo de la grabadora; la parte que se cierre se sube. */
    private fun enHilo(que: () -> GrabadoraPax.Parte?) {
        try {
            hilo.execute {
                try {
                    que()?.let { subir(it) }
                } catch (err: Throwable) {
                    Traza.anota("GrabadoraBluebird", err)
                }
                estado = GrabadoraPax.aLatido(g.dia, g.pantallasDia, g.tope, ultimoError)
            }
        } catch (err: Throwable) {
            // Ya apagado (RejectedExecutionException): no hay nada que grabar.
            Traza.anota("GrabadoraBluebird.enHilo", err)
        }
    }

    /** La app y el día del registro: con otro día, lo del anterior sale como su última parte. */
    private fun preparar(pk: String, t: Long) {
        if (g.paquete != pk) {
            g.paquete = pk
            g.versionApp = versionDe(pk)
        }
        g.alDia(GrabadoraPax.diaDe(t, TimeZone.getDefault().getOffset(t)))?.let { subir(it) }
    }

    /** La versión de la app del banco (necesita la consulta del manifest, paso del CI de la v538). */
    private fun versionDe(pk: String): String = try {
        val pi = ctx.packageManager.getPackageInfo(pk, 0)
        @Suppress("DEPRECATION")
        val codigo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) pi.longVersionCode else pi.versionCode.toLong()
        (pi.versionName ?: "sin nombre") + " (" + codigo + ")"
    } catch (err: Throwable) {
        "sin dato: " + err.javaClass.simpleName
    }

    /** Una parte, comprimida, en un solo update con la cuenta del día y lo último. */
    private fun subir(p: GrabadoraPax.Parte) {
        val z = GrabadoraPax.comprimir(p.texto)
        if (p.dia == g.dia) g.subio(z.length)
        limpiarSiToca(p.dia)
        val cambios = aFirebase(GrabadoraPax.subida(p, z, LecturaPax.BUILD_LECTOR, g.paquete, g.versionApp, g.tope && p.dia == g.dia))
        val e = FirebaseNativeBridge.escribir("update", GrabadoraPax.NODO, cambios) { error ->
            ultimoError = error
            if (error != null) Traza.anota("GrabadoraBluebird.subir", error)
        }
        if (e.motivo != null) {
            ultimoError = e.motivo
            Traza.anota("GrabadoraBluebird.subir", e.motivo)
        }
    }

    /** Una vez al día: los días de antes de los últimos 30 se borran (su parte y su cuenta). */
    private fun limpiarSiToca(dia: String) {
        if (dia == limpiado) return
        limpiado = dia
        FirebaseNativeBridge.leerDelServidor(GrabadoraPax.NODO + "/" + GrabadoraPax.DIAS, LEER_DIAS_MS) { valor, error ->
            if (error != null) {
                Traza.anota("GrabadoraBluebird.limpiar", error)
                return@leerDelServidor
            }
            val dias = (valor as? Map<*, *>)?.keys?.map { it.toString() }.orEmpty()
            val borrar = GrabadoraPax.diasABorrar(dias, dia)
            if (borrar.isEmpty()) return@leerDelServidor
            val e = FirebaseNativeBridge.escribir("update", GrabadoraPax.NODO, GrabadoraPax.borrado(borrar)) { err ->
                if (err != null) Traza.anota("GrabadoraBluebird.borrar", err)
            }
            if (e.motivo != null) Traza.anota("GrabadoraBluebird.borrar", e.motivo)
        }
    }

    /** Las marcas de GrabadoraPax, como las entiende Firebase: la hora del servidor y la suma. */
    private fun aFirebase(m: Map<String, Any?>): Map<String, Any?> {
        val salida = LinkedHashMap<String, Any?>()
        for ((k, v) in m) salida[k] = valorFirebase(v)
        return salida
    }

    private fun valorFirebase(v: Any?): Any? = when (v) {
        is GrabadoraPax.HoraServidor -> ServerValue.TIMESTAMP
        is GrabadoraPax.Suma -> ServerValue.increment(v.n)
        is Map<*, *> -> {
            val salida = LinkedHashMap<String, Any?>()
            for ((k, x) in v) salida[k.toString()] = valorFirebase(x)
            salida
        }
        else -> v
    }

    private companion object {
        /** Cada cuánto se revisa si lo juntado ya tiene su tiempo (GrabadoraPax.PARTE_MS, PENDIENTE_MS). */
        const val VENCE_S = 5L

        /** Cuánto se espera la lista de días para borrar los viejos. */
        const val LEER_DIAS_MS = 60_000L
    }
}
