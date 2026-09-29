package mx.controla.convau

import com.getcapacitor.JSObject
import com.getcapacitor.PluginCall
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong

/**
 * ═══════════════════════════════════════════════════════════════════
 * EscrituraNativa — Kotlin escribe los cobros y los compromisos
 * (v417, segundo tramo; paso 2 de MIGRACION.md)
 * ═══════════════════════════════════════════════════════════════════
 *
 * JS, en vez de llamar a update()/push() del Web SDK, llama a
 * FirebaseNativePlugin.escribir() con la MISMA entrada del espejo
 * ({op, antes, params, ahoraMs}) y con lo que iba a escribir
 * ({tipo, ruta, valor}). Aquí:
 *
 *   1. Escrituras.decidir() lo calcula en Kotlin y lo compara.
 *   2. Idéntico → se escribe LO DE KOTLIN con el SDK nativo
 *      (FirebaseNativeBridge.escribir). Distinto → no se escribe nada
 *      desde aquí y JS escribe con el Web SDK exactamente como antes.
 *   3. La comparación se cuenta en el espejo "escrituras" (el mismo de
 *      Ajustes → Permisos), una sola vez: JS no vuelve a mandar esa
 *      escritura al espejo si la respuesta trae `comparado`.
 *
 * DOS LLAMADAS, COMO EL WEB SDK. update() del Web SDK aplica el cambio
 * en su caché local EN EL ACTO (las vistas lo ven) y su promesa termina
 * cuando el servidor confirma — sin señal, nunca. Para dar lo mismo:
 *
 *   escribir({entradaJson, jsJson})  resuelve en cuanto la escritura
 *     quedó emitida (o se decidió no hacerla):
 *       {emitida:true, id, clave?, comparado:true}
 *       {ok:false, difiere|sinSesion|noEmitida|rechazada|apagado:true, detalle?, comparado?}
 *     JS aplica entonces el cambio en su memoria, como el caché local.
 *   confirmacion({id})  resuelve cuando Firebase confirma:
 *       {ok:true, via:'nativo', clave?}  ·  {ok:false, error}
 *     Es el `await` del Web SDK: sin señal no termina hasta que vuelve
 *     la red, y el mensaje de «cobrado» espera igual que antes.
 *
 * Una sola llamada que resolviera al completar no dejaría a JS saber
 * cuándo aplicar el cambio sin inventar un «guardado» no confirmado.
 */
object EscrituraNativa {

    private const val ESPEJO = "escrituras"

    /** Una escritura emitida esperando su confirmación. */
    private class Pendiente(val creadaMs: Long) {
        var clave: String? = null
        var fin: JSObject? = null
        var llamada: PluginCall? = null
    }

    private val pendientes = ConcurrentHashMap<String, Pendiente>()
    private val contador = AtomicLong(0)

    /** FirebaseNativePlugin.escribir(). `entrada` y `deJs` ya como árbol (Espejos.aArbol). */
    fun escribir(entrada: Any?, deJs: Any?): JSObject {
        return when (val d = Escrituras.decidir(entrada, deJs)) {
            is Escrituras.Decision.Apagado -> no("apagado", null, false)
            is Escrituras.Decision.Rechazada -> no("rechazada", d.motivo, false)
            is Escrituras.Decision.Difiere -> {
                contar(deJs, d.arbol)
                no("difiere", d.detalle, true)
            }
            is Escrituras.Decision.Escribir -> {
                contar(deJs, d.arbol)
                emitir(d.escritura)
            }
        }
    }

    private fun emitir(r: Escrituras.Resultado): JSObject {
        val tipo: String
        val ruta: String
        val valor: Map<String, Any?>
        when (r) {
            is Escrituras.Resultado.Actualiza -> { tipo = "update"; ruta = r.ruta; valor = r.valor }
            is Escrituras.Resultado.Agrega -> { tipo = "push"; ruta = r.ruta; valor = r.valor }
            is Escrituras.Resultado.Nada -> return no("difiere", "Kotlin no escribe: " + r.motivo, true)
        }
        limpiar()
        val id = "e" + contador.incrementAndGet() + "-" + System.currentTimeMillis()
        val p = Pendiente(System.currentTimeMillis())
        pendientes[id] = p
        val em = FirebaseNativeBridge.escribir(tipo, ruta, valor) { error -> terminar(id, error) }
        if (em.motivo != null) {
            pendientes.remove(id)
            return no(if (em.sinSesion) "sinSesion" else "noEmitida", em.motivo, true)
        }
        synchronized(p) { p.clave = em.clave }
        val o = JSObject()
        o.put("emitida", true)
        o.put("id", id)
        o.put("comparado", true)
        if (em.clave != null) o.put("clave", em.clave)
        return o
    }

    /** FirebaseNativePlugin.confirmacion(): resuelve ya si Firebase ya contestó; si no, cuando conteste. */
    fun confirmacion(id: String, call: PluginCall) {
        val p = pendientes[id]
        if (p == null) {
            val o = JSObject()
            o.put("ok", false)
            o.put("error", "escritura nativa desconocida ($id)")
            call.resolve(o)
            return
        }
        val fin = synchronized(p) {
            if (p.fin == null) p.llamada = call
            p.fin
        }
        if (fin != null) {
            pendientes.remove(id)
            call.resolve(conClave(fin, p))
        }
    }

    /** El CompletionListener de Firebase (hilo principal). */
    private fun terminar(id: String, error: String?) {
        val p = pendientes[id] ?: return
        val fin = JSObject()
        fin.put("ok", error == null)
        if (error == null) fin.put("via", "nativo") else fin.put("error", error)
        val llamada = synchronized(p) {
            p.fin = fin
            p.llamada
        }
        if (llamada != null) {
            pendientes.remove(id)
            llamada.resolve(conClave(fin, p))
        }
    }

    private fun conClave(fin: JSObject, p: Pendiente): JSObject {
        val clave = synchronized(p) { p.clave }
        if (clave != null) fin.put("clave", clave)
        return fin
    }

    /**
     * Las que Firebase ya contestó y nadie vino a recoger (JS se recargó
     * a medio camino) se sueltan a los diez minutos; las que siguen sin
     * contestar (sin señal), al día. La escritura en sí no depende de
     * esto: ya está en la cola del SDK.
     */
    private fun limpiar() {
        val ahora = System.currentTimeMillis()
        val it = pendientes.entries.iterator()
        while (it.hasNext()) {
            val e = it.next()
            val p = e.value
            val contestada = synchronized(p) { p.fin != null }
            val edad = ahora - p.creadaMs
            if ((contestada && edad > 600_000L) || edad > 86_400_000L) it.remove()
        }
    }

    /** Se cuenta en el mismo espejo que alimenta JS, en su hilo. */
    private fun contar(deJs: Any?, arbol: Map<String, Any?>) {
        try {
            Espejos.de(ESPEJO, Escrituras.TITULO).activo = Escrituras.ACTIVO
            Espejos.comparar(ESPEJO, Escrituras.TITULO, deJs, confirmar = false) { arbol }
        } catch (t: Throwable) {
            Traza.anota("EscrituraNativa.contar", t)
        }
    }

    private fun no(que: String, detalle: String?, comparado: Boolean): JSObject {
        val o = JSObject()
        o.put("ok", false)
        o.put(que, true)
        if (detalle != null) o.put("detalle", detalle)
        if (comparado) o.put("comparado", true)
        return o
    }
}
