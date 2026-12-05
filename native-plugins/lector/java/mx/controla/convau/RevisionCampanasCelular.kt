package mx.controla.convau

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import mx.controla.convau.RecorridoPax.Fin
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * RevisionCampanasCelular — la vuelta en el celular (v543, Gala.REVISAR_CAMPANAS)
 * ═══════════════════════════════════════════════════════════════════
 *
 * «Revisar los 18 que faltan» en la hoja «Campañas» (CampanasGala) empieza aquí.
 * PLAN-GALA.md §67, paso 2. Un cliente a la vez y lo manda el celular, como
 * «Mandar a la PAX»:
 *   1. escribe en una sola escritura la sesión de ese cliente y el pedido
 *      (`lecturaPax/sesion` y `lecturaPax/revisar`, LecturaPaxNube.pedirRevision);
 *   2. el Bluebird lo abre en la PAX hasta la oferta y contesta en
 *      `lecturaPax/revisado` (RecorridoBluebird);
 *   3. con la respuesta, guarda en el cliente lo que leyó el Bluebird con lo mismo de
 *      siempre (LecturaPax.juntarEnFondo → GuardarLectura.guardar y anotarCampana):
 *      el Bluebird nunca escribe en el cliente. Lo que no cabe en el cliente va a
 *      GalaEstado (solo ese día) para «No se pudo revisar»;
 *   4. manda el siguiente, MIN_POR_CLIENTE_MS después del anterior como mínimo.
 * Al terminar, con «Detener» o sin respuesta en SIN_RESPUESTA_MS, quita el pedido: el
 * Bluebird deja de tocar y deja la PAX donde está.
 *
 * Qué entra, en qué orden, qué queda de cada respuesta y qué se dice lo decide
 * RevisionCampanas (nucleo, RevisionCampanasTest); aquí solo se manda, se escucha y
 * se guarda. Las esperas cuentan con el reloj que se para cuando el celular duerme
 * (SystemClock.uptimeMillis): dormido no recibe nada y no es culpa del Bluebird.
 *
 * Vive mientras viva la app: si Android la cierra, la vuelta se pierde y la hoja vuelve
 * a ofrecer «Revisar los N que faltan» (lo revisado ya quedó guardado). Todo corre en el
 * hilo principal. Nunca lanza.
 */
object RevisionCampanasCelular {

    /** Con qué nombre se engancha a `lecturaPax` (la ficha y GuardarLectura usan otros). */
    private const val QUIEN = "revisionCampanas"

    /** Cada cuánto se revisa si toca mandar el siguiente o si ya tardó mucho. */
    private const val LATIDO_MS = 1_000L

    /**
     * Cuánto se espera para repintar la hoja después de guardar en el cliente: que la cartera
     * nativa ya traiga lo guardado (si no, por un instante diría «no quedó guardada»).
     */
    private const val REPINTAR_MS = 600L

    private val manos = Handler(Looper.getMainLooper())
    private val latir = Runnable { latido() }
    private val repintarYa = Runnable { repintar() }
    private val revisarLlegada = Runnable { alRevisarLlegada() }

    private var vuelta: RevisionCampanas.Vuelta? = null
    private var ctxApp: Context? = null

    /** v534 · Si Firebase ya confirmó el pedido del que se está revisando. */
    private var llego = false

    /** La vuelta de esta vida de la app (sigue, se detuvo o terminó), o null si no hubo. */
    fun vuelta(): RevisionCampanas.Vuelta? = vuelta

    /** Mientras revisa: lo que dice la ficha en vez de empezar otra lectura. null si no está revisando. */
    fun ocupada(): String? = vuelta?.takeIf { it.sigue }?.let { RevisionCampanas.ocupada(it) }

    private fun ahora(): Long = SystemClock.uptimeMillis()

    /**
     * Empieza la vuelta de esta zona con estos clientes (CampanasZona.Hoja.porRevisar). null = empezó
     * (o no había a quién); si no, por qué no. v547 · Con CampanasZona.TODOS, la de todos los clientes.
     */
    fun empezar(ctx: Context, zonaKey: String, items: List<RevisionCampanas.Item>): String? {
        if (!Gala.REVISAR_CAMPANAS) return RecorridoPax.APAGADA
        vuelta?.takeIf { it.sigue }?.let { return RevisionCampanas.ocupada(it) }
        return try {
            val v = RevisionCampanas.empezar(zonaKey, items)
            vuelta = v
            ctxApp = ctx.applicationContext
            if (!v.sigue) {
                repintar()
                return null
            }
            FirebaseNativeBridge.alCambiarNodo(LecturaPax.NODO, QUIEN) { manos.post { revisarRespuesta() } }
            manos.removeCallbacks(latir)
            manos.post(latir)
            repintar()
            null
        } catch (err: Throwable) {
            Traza.anota("RevisionCampanasCelular.empezar", err)
            err.javaClass.simpleName + ": " + (err.message ?: "")
        }
    }

    /** «Detener» en la hoja: el que se estaba revisando queda sin revisar. */
    fun detener() {
        val v = vuelta ?: return
        if (!v.sigue) return
        detenerCon(v, RevisionCampanas.DETENIDA_POR_TI)
    }

    private fun detenerCon(v: RevisionCampanas.Vuelta, motivo: String) {
        vuelta = RevisionCampanas.detener(v, motivo)
        terminar()
    }

    /**
     * Terminó, se detuvo o no contestó: se quita el pedido (el Bluebird deja de tocar) y se deja de escuchar.
     * Recién guardado algo en el cliente, la hoja se repinta un instante después (REPINTAR_MS).
     */
    private fun terminar(repintarYaMismo: Boolean = true) {
        manos.removeCallbacks(latir)
        manos.removeCallbacks(revisarLlegada)
        LecturaPaxNube.quitarRevision()
        // No hay cómo quitar una escucha: se cambia por una que no hace nada (como GuardarLectura).
        try { FirebaseNativeBridge.alCambiarNodo(LecturaPax.NODO, QUIEN) { } } catch (err: Throwable) {
            Traza.anota("RevisionCampanasCelular.soltar", err)
        }
        if (repintarYaMismo) repintar() else repintarPronto()
    }

    private fun repintarPronto() {
        manos.removeCallbacks(repintarYa)
        manos.postDelayed(repintarYa, REPINTAR_MS)
    }

    // ── Cada LATIDO_MS ───────────────────────────────────────────────

    private fun latido() {
        try {
            // Por si la respuesta llegó y el aviso de Firebase no (o llegó antes que el pedido).
            revisarRespuesta()
            val v = vuelta ?: return
            if (!v.sigue) return
            val t = ahora()
            if (RevisionCampanas.sinRespuesta(v, t)) {
                val actual = v.actual
                val m = RevisionCampanas.noContesto(actual?.nombre.orEmpty(), LecturaPaxNube.lector()?.ms, TimeZone.getDefault())
                if (actual != null) anotar(actual.clienteId, RevisionCampanas.Resultado(Fin.DETENIDO.clave, false, m, System.currentTimeMillis()))
                detenerCon(v, m)
                return
            }
            val sig = RevisionCampanas.siguiente(v)
            if (sig != null && t >= RevisionCampanas.cuandoMandar(v)) mandar(v, sig, t)
            if (vuelta?.sigue == true) manos.postDelayed(latir, LATIDO_MS)
        } catch (err: Throwable) {
            Traza.anota("RevisionCampanasCelular.latido", err)
            vuelta?.takeIf { it.sigue }?.let { detenerCon(it, "No pude seguir la revisión (" + err.javaClass.simpleName + ").") }
        }
    }

    private fun mandar(v: RevisionCampanas.Vuelta, item: RevisionCampanas.Item, t: Long) {
        // v534 · Desconectado (el celular venía dormido): se reconecta ya y el pedido sale al conectar.
        if (Gala.PAX_RECONECTAR) reconectarSi(PaxBluebird.reconectarAlEmpezar(conectado()), "revisar campañas")
        llego = false
        val (id, motivo) = LecturaPaxNube.pedirRevision(item.clienteId, item.digitos) { error ->
            manos.post { alLlegar(item.clienteId, error) }
        }
        if (id == null) {
            detenerCon(v, RevisionCampanas.noSeMando(motivo))
            return
        }
        vuelta = RevisionCampanas.mandado(v, id, t)
        if (Gala.PAX_RECONECTAR) {
            manos.removeCallbacks(revisarLlegada)
            manos.postDelayed(revisarLlegada, PaxBluebird.CONFIRMAR_MS)
        }
        repintar()
    }

    /** Firebase confirmó el pedido (error null) o lo rechazó: rechazado, no hay a quién esperar. */
    private fun alLlegar(clienteId: String, error: String?) {
        val v = vuelta ?: return
        if (!v.sigue || v.actual?.clienteId != clienteId) return
        if (error == null) {
            llego = true
            return
        }
        detenerCon(v, RevisionCampanas.noSeMando(error))
    }

    /** v534 · A los CONFIRMAR_MS sin confirmación y «conectado»: la conexión se quedó colgada. */
    private fun alRevisarLlegada() {
        if (vuelta?.actual == null) return
        reconectarSi(PaxBluebird.reconectarSinConfirmar(llego, conectado()), "revisar campañas sin confirmar")
    }

    private fun conectado(): Boolean = try { FirebaseNativeBridge.estaConectado() } catch (err: Throwable) {
        Traza.anota("RevisionCampanasCelular.conectado", err)
        false
    }

    private fun reconectarSi(si: Boolean, motivo: String) {
        if (!si) return
        FirebaseNativeBridge.reconectar(motivo)?.let { Traza.anota("RevisionCampanasCelular.reconectar", it) }
    }

    // ── La respuesta del Bluebird ────────────────────────────────────

    /** Cambió `lecturaPax`: ¿ya contestó el Bluebird al que se está revisando? */
    private fun revisarRespuesta() {
        val v = vuelta ?: return
        if (!v.sigue) return
        val pedidoId = v.pedidoId ?: return
        val actual = v.actual ?: return
        try {
            val r = LecturaPaxNube.respuestaRevision(pedidoId) ?: return
            manos.removeCallbacks(revisarLlegada)
            val ctx = ctxApp
            val noGuardo = if (r.fin == Fin.OFERTA || r.fin == Fin.SIN_PLANES) guardar(actual, r) else null
            val previo = ctx?.let { GalaEstado.revisionHoy(it)[actual.clienteId] }
            val res = RevisionCampanas.resultado(r, previo, RevisionCampanas.yaReintentado(v), noGuardo, System.currentTimeMillis())
            anotar(actual.clienteId, res)
            val w = RevisionCampanas.respondido(v, res)
            vuelta = w
            // Lo guardado en el cliente llega a la cartera un instante después: entonces se repinta.
            if (!w.sigue) terminar(repintarYaMismo = false) else repintarPronto()
        } catch (err: Throwable) {
            Traza.anota("RevisionCampanasCelular.respuesta", err)
            vuelta?.takeIf { it.sigue }?.let {
                detenerCon(it, "No pude guardar lo que contestó el Bluebird de " + actual.nombre.ifBlank { "este cliente" } +
                    " (" + err.javaClass.simpleName + ").")
            }
        }
    }

    /**
     * Lo que leyó el Bluebird de este cliente, al cliente (como «Mandar a la PAX» sin la ficha). null = se
     * guardó; si no, por qué no (RevisionCampanas.NO_LLEGO o el motivo de GuardarLectura).
     */
    private fun guardar(item: RevisionCampanas.Item, r: RecorridoPax.Respuesta): String? {
        val valor = FirebaseNativeBridge.nodo(LecturaPax.NODO)?.valor
        val j = LecturaPax.juntarEnFondo(valor, item.clienteId)
        if (j == null || !RevisionCampanas.llego(r.fin, j)) return RevisionCampanas.NO_LLEGO
        val suya = RevisionCampanas.deSuCU(j)
        val g = GuardarLectura.guardar(item.clienteId, item.nombre, suya) { motivo ->
            // Firebase lo rechazó después: «No se pudo revisar», con su motivo.
            anotar(item.clienteId, RevisionCampanas.Resultado(RevisionCampanas.NO_GUARDO, r.esp, motivo, System.currentTimeMillis()))
            repintar()
        }
        if (g.fallo) return g.estado ?: RevisionCampanas.NO_SE_GUARDO
        ctxApp?.let { GuardarLectura.anotarCampana(it, item.clienteId, item.nombre, suya) }
        return null
    }

    private fun anotar(clienteId: String, r: RevisionCampanas.Resultado) {
        val ctx = ctxApp ?: return
        GalaEstado.anotarRevision(ctx, clienteId, r)
    }

    private fun repintar() {
        try { CampanasGala.repintarSiEstaAbierta() } catch (err: Throwable) { Traza.anota("RevisionCampanasCelular.repintar", err) }
    }
}
