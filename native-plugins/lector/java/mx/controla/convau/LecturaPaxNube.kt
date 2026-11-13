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
 *   lecturaPax/lector              {ms, pk, b}: el Bluebird dio señales (y con
 *                                  qué app del banco y qué versión de Conv·AU).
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

    /** Cuándo dio señales el lector del Bluebird (hora del servidor), o null si nunca. */
    fun lectorMs(): Long? = try { LecturaPax.lectorMs(lectura()) } catch (_: Throwable) { null }

    /** ¿Firebase negó el nodo? (falta su regla). */
    fun sinRegla(): Boolean = FirebaseNativeBridge.errorDeNodo(LecturaPax.NODO)?.contains("ermission") == true

    // ── En el Bluebird ───────────────────────────────────────────────

    /**
     * Al prenderse el lector: activa la sesión nativa del gestor que entró en la
     * app (aunque la app no esté abierta) y avisa que el lector está listo.
     */
    fun prepararLector(ctx: Context, paquete: String?) {
        try {
            PrefsNativas.iniciar(ctx)
            val gestor = PrefsNativas.texto("gestorActivo")
            if (gestor.isNotBlank() && FirebaseNativeBridge.gestorActivo() != gestor) {
                FirebaseNativeBridge.activarGestor(ctx.applicationContext, gestor)
            }
            escribir(mapOf(LecturaPax.LECTOR to latido(paquete)), "latido")
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.prepararLector", err)
        }
    }

    /** Sube lo leído de una pantalla, con la hora del servidor, y el latido del lector. */
    fun subir(l: LecturaPax.Lectura, paquete: String?) {
        try {
            val m = LinkedHashMap(LecturaPax.aMapa(l))
            m["ms"] = ServerValue.TIMESTAMP
            escribir(
                mapOf(
                    LecturaPax.PANTALLAS + "/" + LecturaPax.clave(l) to m,
                    LecturaPax.LECTOR to latido(paquete),
                ),
                "subir",
            )
        } catch (err: Throwable) {
            Traza.anota("LecturaPaxNube.subir", err)
        }
    }

    private fun latido(paquete: String?): Map<String, Any?> =
        mapOf("ms" to ServerValue.TIMESTAMP, "pk" to (paquete ?: ""), "b" to "v503")

    private fun escribir(cambios: Map<String, Any?>, paso: String) {
        val e = FirebaseNativeBridge.escribir("update", LecturaPax.NODO, cambios) { error ->
            if (error != null) Traza.anota("LecturaPaxNube.$paso", error)
        }
        if (e.motivo != null) Traza.anota("LecturaPaxNube.$paso", e.motivo)
    }
}
