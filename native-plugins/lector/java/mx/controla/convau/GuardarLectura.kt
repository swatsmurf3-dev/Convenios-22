package mx.controla.convau

import android.content.Context
import android.os.Handler
import android.os.Looper
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * GuardarLectura — lo que lee el Bluebird, al cliente, con la ficha o sin ella (v536)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Hasta la v535 lo leído solo se guardaba mientras la ficha del cliente estaba a
 * la vista (FichaLecturaGala): con la pantalla apagada, la ficha cerrada o el
 * celular en WhatsApp, lo que el Bluebird leía no llegaba al cliente.
 *
 * DOS CAMINOS, UNA SOLA ESCRITURA (guardar()):
 *  · Con la ficha a la vista, como antes: lo juntado de toda la sesión
 *    (LecturaPax.juntar, 15 minutos; la más nueva de cada cifra gana).
 *  · Sin ella (Gala.GUARDAR_EN_FONDO): al tocar «Leer de la PAX» o «Mandar a la
 *    PAX» (vigilar()) se escucha `lecturaPax` en ESTE celular (el Bluebird nunca
 *    empieza sesiones, así que nunca guarda) y se guarda lo de los primeros
 *    LecturaPax.FONDO_MS que cuadra (LecturaPax.juntarEnFondo): las pantallas de
 *    cifras no dicen de quién son y sin nadie mirando hay que ser más estricto.
 *    Se deja de escuchar al abrir la ficha de otro cliente (otraFicha), cuando la
 *    sesión ya es de otro cliente o pasado ESCUCHA_MS.
 *
 * LA MARCA (LecturaPax.hayQueGuardar): cada sesión se escribe una vez por cada
 * pantalla nueva, venga de donde venga; si después el gestor cambia las cifras a
 * mano, lo suyo se queda (antes la ficha lo volvía a pisar con cada repintado de
 * esos 15 minutos). Sin el interruptor, como en la v535: cada repintado escribe
 * lo que cambió.
 *
 * También anota la campaña de un solo pago en la oferta recordada (v514,
 * Gala.OFERTA_DE_LECTURA), con la ficha o sin ella. Todo corre en el hilo
 * principal (ahí avisa Firebase). Nunca lanza. Qué se escribe: LecturaPax
 * (nucleo, JUnit).
 */
object GuardarLectura {

    /** Con qué nombre se engancha a `lecturaPax` (la ficha usa otro: las dos escuchas conviven). */
    private const val QUIEN = "guardarLectura"

    /**
     * Cuánto se sigue escuchando después de empezar. Lo que cuenta se decide por la hora del
     * servidor (FONDO_MS); esto cubre que el celular se entere tarde (dormido o sin señal).
     */
    private const val ESCUCHA_MS = 60 * 60 * 1000L

    private val manos = Handler(Looper.getMainLooper())

    // La sesión que se escucha sin la ficha ("" = ninguna).
    private var vigilado = ""
    private var nombre = ""
    private var desdeLocal = 0L
    private var ctxApp: Context? = null

    // Lo último guardado: hasta qué pantalla, qué se escribió (para el estado de la caja) y si Firebase lo rechazó.
    private var marca: LecturaPax.MarcaGuardado? = null
    private var ultimosCambios: Map<String, Any?>? = null
    private var ultimoError: String? = null

    /** v514 · La última campaña que se anotó en la oferta recordada («cliente:monto»). */
    private var campanaAnotada = ""

    /** Lo que dice la caja de lo guardado (null: nada que decir) y si va en ámbar. */
    class Resultado(val estado: String?, val fallo: Boolean)

    private fun crudoDe(clienteId: String): Pair<Map<String, Any?>?, String?> {
        val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo()
            ?: return null to "sin cartera nativa"
        val c = crudos.firstOrNull { it.first == clienteId }?.second
            ?: return null to "el cliente no está en la cartera nativa"
        return c to null
    }

    /**
     * Escribe en `clientes/<k>` lo de `j` que cambió (LecturaPax.aGuardar), si hay algo nuevo que
     * guardar. Devuelve lo que dice la caja: guardado, qué falta o por qué no se pudo; null con
     * Gala.GUARDAR_LECTURA apagado o si todavía no llegó nada. `alFallar`: si Firebase lo rechaza
     * después (con la ficha a la vista, para avisar con su motivo).
     */
    fun guardar(clienteId: String, nombreCliente: String, j: LecturaPax.Juntada, alFallar: ((String) -> Unit)? = null): Resultado {
        if (!Gala.GUARDAR_LECTURA || clienteId.isBlank() || j.pantallas.isEmpty()) return Resultado(null, false)
        return try {
            val (c, sinCliente) = crudoDe(clienteId)
            if (c == null) return Resultado(LecturaPax.noGuardo(sinCliente), true)
            val ahora = System.currentTimeMillis()
            val zona = TimeZone.getDefault()
            val extras = Gala.TARJETA_DEL_BANCO
            if (!Gala.GUARDAR_EN_FONDO || LecturaPax.hayQueGuardar(marca, j)) {
                // v507 · Con los días calculados y «Sin deuda» solo (sus interruptores).
                val cambios = LecturaPax.aGuardar(c, j, ahora, zona, Gala.DIAS_CALCULADOS, Gala.SIN_DEUDA_SOLO, extras, nombreCliente)
                val esta = LecturaPax.marca(j)
                if (cambios != null) {
                    val e = FirebaseNativeBridge.escribir("update", "clientes/$clienteId", cambios) { error ->
                        if (error != null) {
                            Traza.anota("GuardarLectura.guardar", error)
                            manos.post {
                                // Rechazada (una regla, un permiso): se dice; no se reintenta en cada cambio del nodo.
                                if (marca == esta) ultimoError = error
                                alFallar?.invoke(LecturaPax.noGuardo(error))
                            }
                        }
                    }
                    if (e.motivo != null) return Resultado(LecturaPax.noGuardo(e.motivo), true)
                }
                marca = esta
                ultimosCambios = cambios
                ultimoError = null
            }
            ultimoError?.let { return Resultado(LecturaPax.noGuardo(it), true) }
            val deEsta = ultimosCambios.takeIf { marca?.desdeMs == j.desdeMs }
            Resultado(LecturaPax.estadoGuardado(c, deEsta, j, ahora, zona, extras, nombreCliente), false)
        } catch (err: Throwable) {
            Traza.anota("GuardarLectura.guardar", err)
            Resultado(LecturaPax.noGuardo(err.javaClass.simpleName + ": " + (err.message ?: "")), true)
        }
    }

    /**
     * v514 · La campaña de un solo pago que leyó el Bluebird, a la oferta recordada de este cliente
     * (la que llena la caja de la hoja Mensaje). Solo cuando cambia lo leído: si después el gestor
     * escribe otra en la hoja, un repintado no se la pisa. v549: solo una regularización, y la
     * liquidación que quedó de antes se quita (Gala.OFERTA_SOLO_REGULARIZACION; en false, como en la v548).
     */
    fun anotarCampana(ctx: Context, clienteId: String, nombreCliente: String, j: LecturaPax.Juntada) {
        if (!Gala.OFERTA_DE_LECTURA || clienteId.isBlank()) return
        try {
            val leida = if (Gala.OFERTA_SOLO_REGULARIZACION) {
                // La regularización, "" con «sin planes de pago» o null; con null, "" (se quita) si la
                // recordada es la liquidación que quedó de antes.
                LecturaPax.ofertaDeLaCampana(j, nombreCliente)
                    ?: if (LecturaPax.ofertaAQuitar(j, nombreCliente, GalaEstado.ofertaRecordada(ctx, clienteId)?.monto)) "" else null
            } else {
                LecturaPax.ofertaDelPrimerPlan(j, nombreCliente)
            }
            val monto = leida ?: return
            val clave = clienteId + ":" + monto
            if (clave == campanaAnotada) return
            campanaAnotada = clave
            GalaEstado.anotarOferta(ctx, clienteId, monto)
        } catch (err: Throwable) {
            Traza.anota("GuardarLectura.anotarCampana", err)
        }
    }

    // ── Sin la ficha a la vista (Gala.GUARDAR_EN_FONDO) ─────────────

    /** Al tocar «Leer de la PAX» o «Mandar a la PAX» en la ficha: esta sesión se guarda aunque se cierre. */
    fun vigilar(ctx: Context, clienteId: String, nombreCliente: String) {
        if (!Gala.GUARDAR_EN_FONDO || !Gala.GUARDAR_LECTURA || clienteId.isBlank()) return
        try {
            ctxApp = ctx.applicationContext
            vigilado = clienteId
            nombre = nombreCliente
            desdeLocal = System.currentTimeMillis()
            FirebaseNativeBridge.alCambiarNodo(LecturaPax.NODO, QUIEN) { manos.post { revisar() } }
        } catch (err: Throwable) {
            Traza.anota("GuardarLectura.vigilar", err)
        }
    }

    /** Se abrió la ficha de otro cliente: el gestor ya va con otro; lo de antes ya no se guarda sin la ficha. */
    fun otraFicha(clienteId: String) {
        if (vigilado.isNotEmpty() && clienteId != vigilado) soltar()
    }

    /** Cambió `lecturaPax`: lo que cuadra de esta sesión, al cliente. */
    private fun revisar() {
        val id = vigilado
        if (id.isEmpty()) return
        try {
            if (System.currentTimeMillis() - desdeLocal > ESCUCHA_MS) {
                soltar()
                return
            }
            val valor = FirebaseNativeBridge.nodo(LecturaPax.NODO)?.valor
            val s = LecturaPax.sesion(valor)
            if (s != null && s.cliente != id) {
                // Otra sesión (otro cliente, quizá desde otro teléfono): esta ya terminó.
                soltar()
                return
            }
            val j = LecturaPax.juntarEnFondo(valor, id) ?: return
            guardar(id, nombre, j)
            ctxApp?.let { anotarCampana(it, id, nombre, j) }
        } catch (err: Throwable) {
            Traza.anota("GuardarLectura.revisar", err)
        }
    }

    /** No hay cómo quitar una escucha: se cambia por una que no hace nada (como LectorBanco). */
    private fun soltar() {
        vigilado = ""
        try { FirebaseNativeBridge.alCambiarNodo(LecturaPax.NODO, QUIEN) { } } catch (err: Throwable) {
            Traza.anota("GuardarLectura.soltar", err)
        }
    }
}
