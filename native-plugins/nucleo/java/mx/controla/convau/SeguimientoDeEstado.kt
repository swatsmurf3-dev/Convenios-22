package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * SeguimientoDeEstado — la copia en Kotlin de un estado que vive en JS (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Hoy (día elegido, franja, búsqueda) y Cartera (filtros y búsqueda)
 * guardan su estado en index.html. Desde la v418 Kotlin repinta esas
 * pantallas al tocar un filtro SIN esperar a JS, así que necesita saber
 * en qué estado está JS. Esto lleva esa copia:
 *
 *   · Cada toque la AVANZA con la misma regla que el oyente de JS
 *     (HoyContrato.alBuscar, CarteraContrato.conCambio…) y le pone un
 *     número `n` que viaja en el evento. JS lo guarda y lo devuelve en
 *     cada contrato (estadoJson), junto con SU estado.
 *   · Cuando llega un contrato de JS:
 *       - con el `n` del último toque: JS ya lo procesó. Su estado TIENE
 *         que ser el que calculó Kotlin; si no, es un desfase (la regla
 *         portada no es la de JS) y se cuenta como diferencia del espejo.
 *         Se adopta el de JS y se pinta lo de JS.
 *       - con un `n` anterior: JS va atrasado (el gestor teclea más
 *         rápido de lo que JS contesta). Si Kotlin ya pintó el último
 *         toque, lo de JS NO se pinta: devolvería la pantalla a una
 *         búsqueda vieja por un instante. El espejo lo compara igual.
 *       - con otro `n` y pasada la ventana (JS perdió el evento): manda
 *         JS. Se adopta su estado.
 *       - de OTRA sesión de JS (estadoJson trae la marca de la carga de la
 *         página; cambia cuando el WebView se recarga, p. ej. al cambiar de
 *         gestor): JS volvió a empezar. Se pinta lo suyo y lo que Kotlin
 *         había predicho ya no se compara. Si quedaban toques en camino, la
 *         copia queda DESCONOCIDA (actual() = null: Kotlin no pinta) hasta
 *         que JS conteste uno al día: un toque en camino se aplica sobre
 *         el estado nuevo y Kotlin no sabe si llegó.
 *   · Antes del primer contrato de JS no hay estado: nadie en Kotlin
 *     puede pintar, todo va por JS.
 *
 * Kotlin puro y sin Android: lo prueban SeguimientoDeEstadoTest y las
 * herramientas espejo-hoy.mjs y espejo-cartera-contrato.mjs (que lo
 * transcriben y lo pasean contra los oyentes REALES de index.html).
 * Todo va sincronizado: lo tocan el hilo principal y los de repintado.
 */
class SeguimientoDeEstado<E : Any>(
    private val ventanaMs: Long = VENTANA_MS,
    /** Cómo se escribe un estado en el mensaje de un desfase (sale en Permisos). */
    private val describir: (E) -> String = { it.toString() },
) {

    companion object {
        /** Cuánto se espera a que JS alcance el último toque antes de darle la razón. */
        const val VENTANA_MS = 4000L
    }

    /** Lo que se hace con un contrato de JS. */
    class Llegada(
        /** ¿Se pinta lo que mandó JS? */
        val pintar: Boolean,
        /** No null: JS ya procesó el último toque y su estado no es el que calculó Kotlin. */
        val desfase: String?,
        /** JS va atrasado respecto al último toque (no se pinta si Kotlin ya pintó). */
        val atrasado: Boolean,
    )

    private var estado: E? = null
    /** ¿`estado` es una predicción de Kotlin (un toque que JS aún no confirma)? Solo entonces un desfase cuenta. */
    private var prediccion = false
    private var sesionConocida = false
    private var sesion: String? = null
    private var contador = 0L
    /** El `n` que JS devuelve cuando ya procesó todo; -1 = ninguno (JS no ha recibido toques). */
    private var esperado = -1L
    private var ultimoToqueMs = Long.MIN_VALUE / 2
    private var kotlinPintoElUltimo = false

    // Para Ajustes → Permisos.
    @Volatile var toques = 0
        private set
    @Volatile var atrasadosSinPintar = 0
        private set
    @Volatile var desfases = 0
        private set
    @Volatile var adoptados = 0
        private set

    /**
     * El estado que Kotlin cree que tiene JS tras todos sus toques, o null
     * si no lo sabe (todavía no hay contrato de JS, o JS se recargó con
     * toques en camino). Con null, nadie en Kotlin pinta.
     */
    @Synchronized fun actual(): E? = estado

    /**
     * Un toque de la pantalla: el estado pasa a `nuevo` y devuelve el `n`
     * que va en el evento. `pinta`: Kotlin va a pintar este estado (la
     * compuerta estaba abierta). Con `estado` desconocido también cuenta:
     * JS avanza igual.
     */
    @Synchronized fun tocar(nuevo: E?, ahoraMs: Long, pinta: Boolean): Long {
        contador++
        esperado = contador
        estado = nuevo
        prediccion = nuevo != null
        ultimoToqueMs = ahoraMs
        kotlinPintoElUltimo = pinta && nuevo != null
        toques++
        return contador
    }

    /**
     * Lo que se iba a pintar no se pintó (la compuerta se cerró mientras
     * esperaba turno, o la búsqueda hace lanzar a JS): lo de JS vuelve a
     * pintarse aunque venga atrasado, como antes de la v418.
     */
    @Synchronized fun noPinto() {
        kotlinPintoElUltimo = false
    }

    /**
     * v421 · El estado cambia SIN toque, porque cambió algo que JS también
     * aplica por su cuenta (en Hoy, el cambio de día a medianoche:
     * HoyContrato.alCambiarDeDia). No cuenta como toque: no cambia `n` ni
     * lo que falta por confirmar. Con el estado desconocido no hace nada.
     */
    @Synchronized fun ajustar(cambio: (E) -> E) {
        val e = estado ?: return
        estado = cambio(e)
    }

    /**
     * Llegó un contrato de JS con su estado (`deJs`, null si no lo trajo o
     * no se pudo leer), el último `n` que JS recibió (`nDeJs`, null si
     * ninguno) y la marca de su sesión. `ahoraMs`: reloj monótono, el mismo
     * de tocar().
     */
    @Synchronized fun llegaDeJs(deJs: E?, nDeJs: Long?, sesionDeJs: String?, ahoraMs: Long): Llegada {
        if (deJs == null) return Llegada(pintar = true, desfase = null, atrasado = false)
        val n = nDeJs ?: -1L
        if (!sesionConocida || sesionDeJs != sesion) {
            // La primera vez, o JS volvió a empezar: se pinta lo que JS tiene.
            if (sesionConocida) adoptados++
            sesionConocida = true
            sesion = sesionDeJs
            estado = if (n == esperado) deJs else null
            prediccion = false
            kotlinPintoElUltimo = false
            return Llegada(pintar = true, desfase = null, atrasado = false)
        }
        if (n == esperado) {
            val previo = estado
            val desfase = if (prediccion && previo != null && previo != deJs)
                "Kotlin esperaba " + describir(previo) + " y JS tiene " + describir(deJs) else null
            estado = deJs
            prediccion = false
            if (desfase != null) desfases++
            return Llegada(pintar = true, desfase = desfase, atrasado = false)
        }
        if (ahoraMs - ultimoToqueMs < ventanaMs) {
            val pintar = !kotlinPintoElUltimo
            if (!pintar) atrasadosSinPintar++
            return Llegada(pintar = pintar, desfase = null, atrasado = true)
        }
        // JS no alcanzó el último toque en toda la ventana: se recargó o
        // perdió el evento. Manda lo que JS dice que tiene.
        estado = deJs
        esperado = n
        prediccion = false
        adoptados++
        return Llegada(pintar = true, desfase = null, atrasado = false)
    }
}
