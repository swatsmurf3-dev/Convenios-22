package mx.controla.convau

import java.util.concurrent.atomic.AtomicLong

/**
 * ═══════════════════════════════════════════════════════════════════
 * EspejoPendientes — la campana y los pendientes, comparados en el
 * teléfono, y la compuerta que decide si los pinta Kotlin (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Cada vez que JS manda la campana (setPendientes) o los pendientes de
 * un cliente (abrir/actualizarPendientesCliente), aquí se arma lo mismo
 * con PendientesContrato a partir de /compromisos y de la cartera que
 * lee FirebaseNativeBridge, a la hora en que llegó lo de JS, y se
 * compara árbol contra árbol. Dos piezas, cada una con su contador en
 * Espejos (Ajustes → Permisos) y su compuerta:
 *
 *   panel    «Campana y pendientes del día»   n + panelJson
 *   cliente  «Pendientes del cliente»          datosJson
 *
 * ═══ UNA DIFERENCIA SOLO CUENTA SI SE QUEDA ═══
 *   1. Difiere: la compuerta se cierra YA (la pantalla vuelve a lo de
 *      JS, PendientesDirectos.devolverAJs) y se vuelve a medir a los 3 s
 *      con los datos nativos de ese momento (tras una escritura, un SDK
 *      ve el cambio antes que el otro).
 *   2. Sigue difiriendo: se le pide a JS que vuelva a mandar lo suyo
 *      ('pendientesPideDatos'), UNA vez por diferencia. JS no repinta la
 *      campana cuando cambia la cartera (solo cuando cambia /compromisos),
 *      así que lo que mandó pudo salir de una cartera que ya no tiene.
 *   3. Si JS no manda nada nuevo en 3 s más, o lo nuevo también difiere
 *      y ya se le había pedido, la diferencia se cuenta y la compuerta
 *      queda cerrada toda la sesión (como Cartera y la ficha).
 *   Una comparación idéntica en cualquier punto la da por buena
 *   («pasajera» si fue en un reintento).
 *
 * Lo que JS manda antes de tener datos de verdad (datosListos false) no
 * se compara: se cuenta «sin comparar». Lo que el port no sabe
 * reproducir (PendientesContrato: INCIERTO) tampoco, y deja la compuerta
 * cerrada hasta la siguiente comparación que sí se pueda.
 *
 * TODO corre en el hilo de PendientesDirectos (uno solo): los estados de
 * aquí y los de la pantalla no se pisan.
 *
 * Interruptor: ACTIVO. En false no se compara nada, las compuertas
 * quedan cerradas («espejo apagado») y todo lo pinta JS, como en la v417.
 */
object EspejoPendientes {

    const val ACTIVO = true

    private const val ESPERA_S = 3L

    /** El estado de UNA pieza y su compuerta. */
    class Pieza(val nombre: String, val titulo: String) {
        @Volatile var ultimoComparable = false
        @Volatile var ultimoIdentico = false
        /** El gestor con el que salió la última comparación idéntica. */
        @Volatile var gestorIdentico = ""
        /** Ya se le pidió a JS que volviera a mandar (una vez por diferencia). */
        @Volatile var pidioAJs = false
        @Volatile var pedidos = 0
        @Volatile var ultimoIncierto = ""
        internal val gen = AtomicLong(0)
    }

    val panel = Pieza("pendientes", PendientesContrato.TITULO_PANEL)
    val cliente = Pieza("pendientesCliente", PendientesContrato.TITULO_CLIENTE)

    /** ¿Ya leyó el lado nativo los dos nodos que hacen falta? */
    fun hayDatos(): Boolean =
        FirebaseNativeBridge.nodo("compromisos") != null && FirebaseNativeBridge.clientesCrudosParaEspejo() != null

    /** null = Kotlin puede pintar esta pieza sin JS. Si no, el motivo (Permisos). */
    fun compuerta(p: Pieza): String? {
        // v419: sin WebView no hay JS contra qué comparar; basta con tener
        // los datos nativos (ArranqueNativo).
        if (ArranqueNativo.sinJs()) return if (hayDatos()) null else "sin compromisos o cartera nativos todavía"
        // Sin preguntarle a Espejos: de() crearía una línea vacía en
        // Permisos para un espejo apagado.
        if (!ACTIVO) return "espejo apagado"
        val c = Espejos.de(p.nombre, p.titulo)
        return PendientesContrato.motivoCompuerta(
            PendientesDirectos.DIRECTO, c.activo, hayDatos(),
            p.gestorIdentico == FirebaseNativeBridge.gestorActivo(),
            c.identicas, c.difieren, c.errores, p.ultimoComparable, p.ultimoIdentico
        )
    }

    /** JS mandó algo que no sale de datos de verdad todavía. */
    fun sinComparar(p: Pieza) {
        if (!ACTIVO) return
        Espejos.sinComparar(p.nombre, p.titulo)
    }

    /**
     * Compara lo que mandó JS con lo que arma Kotlin a `ahoraMs`. `leerJs`
     * lee el JSON de JS (en el hilo, no en el principal); `armar` arma lo
     * nativo con los datos de ESE momento, o null si aún no los hay.
     * Se llama desde el hilo de PendientesDirectos.
     */
    fun comparar(p: Pieza, leerJs: () -> Any?, ahoraMs: Long, armar: (Long) -> PendientesContrato.Resultado?) {
        if (!ACTIVO) return
        val gen = p.gen.incrementAndGet()
        val c = Espejos.de(p.nombre, p.titulo)
        val js = try {
            leerJs()
        } catch (err: Throwable) {
            // Un JSON de JS que no se deja leer es un error del espejo, no una diferencia.
            c.errores++
            c.ultimoError = err.javaClass.simpleName + ": " + (err.message ?: "")
            Traza.anota("EspejoPendientes." + p.nombre, err)
            return
        }
        PendientesDirectos.enHilo { intento(p, c, gen, js, ahoraMs, armar, 1) }
    }

    private fun intento(
        p: Pieza, c: Espejos.Contador, gen: Long, js: Any?, ahoraMs: Long,
        armar: (Long) -> PendientesContrato.Resultado?, n: Int
    ) {
        // Llegó algo más nuevo de JS: esto ya no dice nada.
        if (gen != p.gen.get()) return
        try {
            val t0 = System.nanoTime()
            val r = armar(ahoraMs)
            c.msArmado = (System.nanoTime() - t0) / 1_000_000L
            if (r == null) {
                c.sinDatos++
                return
            }
            if (r.incierto != null) {
                c.sinComparar++
                p.ultimoComparable = false
                p.ultimoIncierto = r.incierto
                PendientesDirectos.devolverAJs(p)
                return
            }
            p.ultimoComparable = true
            // Si Kotlin dice que JS lanzaría pero JS sí mandó, eso ES una diferencia.
            val nativo: Any? = r.arbol ?: mapOf("lanza" to (r.lanza ?: ""))
            val dif = EspejoArbol.primeraDiferencia(js, nativo)
            if (dif == null) {
                c.identicas++
                if (n > 1) c.pasajeras++
                c.ultimaIdenticaMs = System.currentTimeMillis()
                p.ultimoIdentico = true
                p.gestorIdentico = FirebaseNativeBridge.gestorActivo()
                p.pidioAJs = false
                return
            }
            p.ultimoIdentico = false
            PendientesDirectos.devolverAJs(p)
            when {
                n == 1 -> PendientesDirectos.enHiloLuego(ESPERA_S) { intento(p, c, gen, js, ahoraMs, armar, 2) }
                n == 2 && !p.pidioAJs -> {
                    p.pidioAJs = true
                    p.pedidos++
                    PendientesDirectos.pedirDatosAJs()
                    PendientesDirectos.enHiloLuego(ESPERA_S) { intento(p, c, gen, js, ahoraMs, armar, 3) }
                }
                else -> {
                    c.difieren++
                    c.ultimaDiferencia = dif
                    c.ultimaDiferenciaMs = System.currentTimeMillis()
                    Traza.anota("Espejo." + p.nombre, dif)
                }
            }
        } catch (err: Throwable) {
            c.errores++
            c.ultimoError = err.javaClass.simpleName + ": " + (err.message ?: "")
            Traza.anota("Espejo." + p.nombre, err)
        }
    }
}
