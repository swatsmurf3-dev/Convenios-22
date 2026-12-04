package mx.controla.convau

import android.content.Context
import com.google.firebase.database.ServerValue

/**
 * ═══════════════════════════════════════════════════════════════════
 * LecturaPaxNube — el nodo `lecturaPax` en Firebase (v503, Gala.LECTOR_BANCO)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo que comparten el Bluebird y el celular del gestor, con el SDK nativo
 * (FirebaseNativeBridge) y la sesión del gestor activo. PLAN-GALA.md §50.
 *
 *   lecturaPax/sesion              {c: clienteId, ms: hora del servidor}
 *                                  La escribe el celular al tocar «Leer de la
 *                                  PAX» o «Mandar a la PAX» en la ficha.
 *   lecturaPax/pantallas/<clave>   lo leído de cada pantalla (LecturaPax.aMapa)
 *                                  más `ms`, la hora del servidor. Lo escribe el
 *                                  lector del Bluebird (LectorBanco).
 *   lecturaPax/lector              el latido del lector: {ms, pk (la app del banco),
 *                                  b (su versión), ev, lec, ua, un, up, us (lo último
 *                                  que vio: app, textos, pasos, pantalla)}. v505.
 *   lecturaPax/teclear · tecleado  v508 · «Mandar a la PAX» por el Bluebird: el
 *                                  pedido del celular y la respuesta del lector
 *                                  (PaxBluebird).
 *   lecturaPax/pegar · pegado      v533 · «Pegar en la PAX»: el texto que mandó el
 *                                  celular y la respuesta del lector (PegarPax).
 *   lecturaPax/revisar · revisado  v543 · la revisión de campañas: el cliente que el
 *                                  celular manda revisar {id, c, n, ms} y cómo
 *                                  terminó su recorrido {id, fin, esp, paso, m, ms}
 *                                  (RecorridoPax, RecorridoBluebird).
 *   lecturaPax/visto               v505 · lo último que el Bluebird vio de una
 *                                  pantalla con cifras que no reconoció (nunca las
 *                                  del domicilio o los teléfonos): {ms, pk, t (el
 *                                  texto tal cual), n, p}.
 *
 * Las dos horas son del servidor (ServerValue.TIMESTAMP): así el celular puede
 * comparar «leído después de empezar» aunque los relojes de los dos equipos no
 * coincidan. Qué se junta y cómo se dice lo decide LecturaPax (nucleo, JUnit).
 *
 * Necesita la regla de `lecturaPax` en Firebase (REGLAS-FIREBASE.txt); sin ella
 * la ficha lo dice (LecturaPax.SIN_REGLA). Nunca lanza.
 */
object LecturaPaxNube {

    private fun lectura(): Any? = FirebaseNativeBridge.nodo(LecturaPax.NODO)?.valor

    // ── En el celular ────────────────────────────────────────────────

    /** Empieza la lectura de este cliente. null = se pidió; si no, por qué no se pudo. */
    fun empezar(clienteId: String): String? {
        if (!Gala.LECTOR_BANCO || clienteId.isBlank()) return null
        return try {
            val e = FirebaseNativeBridge.escribir(
                "set",
                LecturaPax.NODO + "/" + LecturaPax.SESION,
                mapOf("c" to clienteId, "ms" to ServerValue.TIMESTAMP),
            ) { error -> if (error != null) Traza.anota("LecturaPaxNube.empezar", error) }
            e.motivo
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.empezar", err)
            err.javaClass.simpleName + ": " + (err.message ?: "")
        }
    }

    /** Lo leído para este cliente desde que empezó su lectura, o null si no hay una suya vigente. */
    fun juntada(clienteId: String): LecturaPax.Juntada? = try {
        LecturaPax.juntar(lectura(), clienteId, System.currentTimeMillis())
    } catch (err: Throwable) {
        Traza.anota("LecturaPaxNube.juntada", err)
        null
    }

    /** ¿Firebase negó el nodo? (falta su regla). */
    fun sinRegla(): Boolean = FirebaseNativeBridge.errorDeNodo(LecturaPax.NODO)?.contains("ermission") == true

    /** v508 · El latido del lector del Bluebird, o null si nunca dio señales. */
    fun lector(): LecturaPax.Lector? = try { LecturaPax.lector(lectura()) } catch (err: Throwable) {
        Traza.anota("LecturaPaxNube.lector", err)
        null
    }

    /**
     * v508 · Le pide al Bluebird que escriba este número en «Búsqueda de clientes» (PaxBluebird).
     * Devuelve el id del pedido, o null y por qué no se pudo pedir. v534 · `alLlegar` corre cuando
     * Firebase confirma que lo recibió (null) o lo rechaza (el motivo); nunca si no llega.
     */
    fun pedirTecleo(digitos: String, alLlegar: (String?) -> Unit = {}): Pair<String?, String?> {
        return try {
            val id = java.util.UUID.randomUUID().toString().substring(0, 8)
            val e = FirebaseNativeBridge.escribir(
                "set",
                LecturaPax.NODO + "/" + PaxBluebird.PEDIDO,
                conHora(PaxBluebird.aPedido(id, digitos)),
            ) { error ->
                if (error != null) Traza.anota("LecturaPaxNube.pedirTecleo", error)
                try { alLlegar(error) } catch (err: Throwable) { Traza.anota("LecturaPaxNube.pedirTecleo", err) }
            }
            if (e.motivo == null) id to null else null to e.motivo
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.pedirTecleo", err)
            null to (err.javaClass.simpleName + ": " + (err.message ?: ""))
        }
    }

    /** v508 · La respuesta del Bluebird a ese pedido, o null si todavía no llega. */
    fun respuestaTecleo(id: String): PaxBluebird.Respuesta? = try {
        PaxBluebird.respuesta(lectura())?.takeIf { it.id == id }
    } catch (err: Throwable) {
        Traza.anota("LecturaPaxNube.respuestaTecleo", err)
        null
    }

    /** v508 · Quita el pedido (ya contestado o sin respuesta a tiempo): el Bluebird ya no lo atiende. */
    fun quitarPedido() {
        try {
            val e = FirebaseNativeBridge.escribir("remove", LecturaPax.NODO + "/" + PaxBluebird.PEDIDO, null) { error ->
                if (error != null) Traza.anota("LecturaPaxNube.quitarPedido", error)
            }
            if (e.motivo != null) Traza.anota("LecturaPaxNube.quitarPedido", e.motivo)
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.quitarPedido", err)
        }
    }

    /**
     * v533 · Le pide al Bluebird que pegue este texto en la caja que tenga el cursor (PegarPax).
     * Devuelve el id del pedido, o null y por qué no se pudo pedir. v536 · `alLlegar` corre cuando
     * Firebase confirma que lo recibió (null) o lo rechaza (el motivo); nunca si no llega.
     */
    fun pedirPegado(texto: String, alLlegar: (String?) -> Unit = {}): Pair<String?, String?> {
        return try {
            val id = java.util.UUID.randomUUID().toString().substring(0, 8)
            val e = FirebaseNativeBridge.escribir(
                "set",
                LecturaPax.NODO + "/" + PegarPax.PEDIDO,
                conHora(PegarPax.aPedido(id, texto)),
            ) { error ->
                if (error != null) Traza.anota("LecturaPaxNube.pedirPegado", error)
                try { alLlegar(error) } catch (err: Throwable) { Traza.anota("LecturaPaxNube.pedirPegado", err) }
            }
            if (e.motivo == null) id to null else null to e.motivo
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.pedirPegado", err)
            null to (err.javaClass.simpleName + ": " + (err.message ?: ""))
        }
    }

    /** v533 · La respuesta del Bluebird a ese pedido de pegar, o null si todavía no llega. */
    fun respuestaPegado(id: String): PegarPax.Respuesta? = try {
        PegarPax.respuesta(lectura())?.takeIf { it.id == id }
    } catch (err: Throwable) {
        Traza.anota("LecturaPaxNube.respuestaPegado", err)
        null
    }

    /** v533 · Quita el pedido de pegar (ya contestado o sin respuesta a tiempo). */
    fun quitarPegado() {
        try {
            val e = FirebaseNativeBridge.escribir("remove", LecturaPax.NODO + "/" + PegarPax.PEDIDO, null) { error ->
                if (error != null) Traza.anota("LecturaPaxNube.quitarPegado", error)
            }
            if (e.motivo != null) Traza.anota("LecturaPaxNube.quitarPegado", e.motivo)
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.quitarPegado", err)
        }
    }

    /**
     * v543 · Le pide al Bluebird que revise a este cliente (RecorridoPax): en una sola escritura, la
     * sesión de su lectura (lo que el Bluebird lea desde ahora es suyo) y el pedido. Devuelve el id
     * del pedido, o null y por qué no se pudo pedir. `alLlegar` corre cuando Firebase lo confirma
     * (null) o lo rechaza (el motivo).
     */
    fun pedirRevision(clienteId: String, digitos: String, alLlegar: (String?) -> Unit = {}): Pair<String?, String?> {
        return try {
            val id = java.util.UUID.randomUUID().toString().substring(0, 8)
            val e = FirebaseNativeBridge.escribir(
                "update",
                LecturaPax.NODO,
                mapOf(
                    LecturaPax.SESION to mapOf("c" to clienteId, "ms" to ServerValue.TIMESTAMP),
                    RecorridoPax.PEDIDO to conHora(RecorridoPax.aPedido(id, clienteId, digitos)),
                ),
            ) { error ->
                if (error != null) Traza.anota("LecturaPaxNube.pedirRevision", error)
                try { alLlegar(error) } catch (err: Throwable) { Traza.anota("LecturaPaxNube.pedirRevision", err) }
            }
            if (e.motivo == null) id to null else null to e.motivo
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.pedirRevision", err)
            null to (err.javaClass.simpleName + ": " + (err.message ?: ""))
        }
    }

    /** v543 · La respuesta del Bluebird a ese pedido de revisar, o null si todavía no llega. */
    fun respuestaRevision(id: String): RecorridoPax.Respuesta? = try {
        RecorridoPax.respuesta(lectura())?.takeIf { it.id == id }
    } catch (err: Throwable) {
        Traza.anota("LecturaPaxNube.respuestaRevision", err)
        null
    }

    /** v543 · Quita el pedido de revisar (terminó la vuelta, «Detener» o sin respuesta): el Bluebird deja de tocar. */
    fun quitarRevision() {
        try {
            val e = FirebaseNativeBridge.escribir("remove", LecturaPax.NODO + "/" + RecorridoPax.PEDIDO, null) { error ->
                if (error != null) Traza.anota("LecturaPaxNube.quitarRevision", error)
            }
            if (e.motivo != null) Traza.anota("LecturaPaxNube.quitarRevision", e.motivo)
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.quitarRevision", err)
        }
    }

    // ── En el Bluebird ───────────────────────────────────────────────

    /**
     * Al prenderse el lector: activa la sesión nativa del gestor que entró en la
     * app (aunque la app no esté abierta). El lector avisa después con su latido.
     */
    fun prepararLector(ctx: Context) {
        try {
            PrefsNativas.iniciar(ctx)
            val gestor = PrefsNativas.texto("gestorActivo")
            if (gestor.isNotBlank() && FirebaseNativeBridge.gestorActivo() != gestor) {
                FirebaseNativeBridge.activarGestor(ctx.applicationContext, gestor)
            }
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.prepararLector", err)
        }
    }

    /** Sube lo leído de una pantalla y el latido del lector, cada uno con la hora del servidor. */
    fun subir(l: LecturaPax.Lectura, latido: Map<String, Any?>) {
        try {
            escribir(
                mapOf(
                    LecturaPax.PANTALLAS + "/" + LecturaPax.clave(l) to conHora(LecturaPax.aMapa(l)),
                    LecturaPax.LECTOR to conHora(latido),
                ),
                "subir",
            )
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.subir", err)
        }
    }

    /**
     * v505 · El latido del lector solo (LecturaPax.latido). v534 · `alLlegar` corre cuando Firebase
     * lo confirma (null) o lo rechaza (el motivo): así el Bluebird sabe si su conexión entrega.
     */
    fun latido(latido: Map<String, Any?>, alLlegar: (String?) -> Unit = {}) {
        try {
            escribir(mapOf(LecturaPax.LECTOR to conHora(latido)), "latido", alLlegar)
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.latido", err)
        }
    }

    /** v505 · Una pantalla que parece del banco y no se reconoció (LecturaPax.aVisto), con el latido. */
    fun visto(visto: Map<String, Any?>, latido: Map<String, Any?>) {
        try {
            escribir(mapOf(LecturaPax.VISTO to conHora(visto), LecturaPax.LECTOR to conHora(latido)), "visto")
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.visto", err)
        }
    }

    /** v508 · El Bluebird contesta un pedido de «Mandar a la PAX». */
    fun responder(r: PaxBluebird.Respuesta) {
        try {
            escribir(mapOf(PaxBluebird.RESPUESTA to conHora(PaxBluebird.aRespuesta(r))), "responder")
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.responder", err)
        }
    }

    /** v533 · El Bluebird contesta un pedido de «Pegar en la PAX». */
    fun responderPegado(r: PegarPax.Respuesta) {
        try {
            escribir(mapOf(PegarPax.RESPUESTA to conHora(PegarPax.aRespuesta(r))), "responderPegado")
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.responderPegado", err)
        }
    }

    /** v543 · El Bluebird contesta cómo terminó el recorrido de un cliente. */
    fun responderRevision(r: RecorridoPax.Respuesta) {
        try {
            escribir(mapOf(RecorridoPax.RESPUESTA to conHora(RecorridoPax.aRespuesta(r))), "responderRevision")
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.responderRevision", err)
        }
    }

    private fun conHora(m: Map<String, Any?>): Map<String, Any?> = LinkedHashMap(m).apply { put("ms", ServerValue.TIMESTAMP) }

    private fun escribir(cambios: Map<String, Any?>, paso: String, alLlegar: (String?) -> Unit = {}) {
        val e = FirebaseNativeBridge.escribir("update", LecturaPax.NODO, cambios) { error ->
            if (error != null) Traza.anota("LecturaPaxNube.$paso", error)
            try { alLlegar(error) } catch (err: Throwable) { Traza.anota("LecturaPaxNube.$paso", err) }
        }
        if (e.motivo != null) Traza.anota("LecturaPaxNube.$paso", e.motivo)
    }
}
