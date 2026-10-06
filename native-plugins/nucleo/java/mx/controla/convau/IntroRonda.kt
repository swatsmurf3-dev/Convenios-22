package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * IntroRonda — el guion de la intro «La ronda» (v448, v449)
 * ═══════════════════════════════════════════════════════════════════
 *
 * El ícono «El avance» cobra vida (PLAN-GALA.md §22, lienzo «Gala · paso
 * a paso»). Aquí solo los tiempos; el dibujo y el movimiento son de
 * RondaAnimador (login). Kotlin puro: lo prueba IntroRondaTest.
 *
 * v449: 4.6 s y CADA VEZ que la app arranca desde cero (la de la v448 solo
 * era completa la primera vez del día; las demás duraba 0.8 s y Angel la
 * veía como si no saliera). Volver de otra app no la muestra: no se vuelve
 * a crear la pantalla principal.
 *
 *   0.00  negro; motas de oro flotan hacia el centro
 *   0.50  se juntan en una chispa; sale la línea de luz (vibra corto)
 *   0.90  los 12 pagos llegan en espiral con su estela, uno cada 80 ms,
 *         con un golpecito de vibración cada uno
 *   2.00  el anillo se cierra: destello, onda, chispas y temblor (vibra fuerte)
 *   2.40  el anillo da una vuelta con un brillo; rayos de luz detrás
 *   2.90  la palomita se dibuja sola y se enciende
 *   3.30  «CONVENIOS» cae letra por letra; luego «COBRANZA DE CAMPO»
 *   4.00  la cámara se mete por el centro del anillo
 *   4.60  se usa la app. Tocar la salta siempre.
 */
object IntroRonda {

    class Guion(
        val total: Long,
        val polvo: Long,       // las motas de oro
        val chispa: Long,      // se juntan en la chispa y sale la línea de luz
        val pagos: Long,       // llega el primer pago
        val entrePagos: Long,  // entre un pago y el siguiente
        val caida: Long,       // lo que tarda cada pago en encajar
        val cierre: Long,      // destello, onda, chispas, temblor, vibración fuerte
        val giro: Long,        // la vuelta completa con el brillo
        val duracionGiro: Long,
        val palomita: Long,    // se dibuja
        val duracionPalomita: Long,
        val nombre: Long,      // la primera letra de «CONVENIOS»
        val entreLetras: Long,
        val caidaLetra: Long,
        val sub: Long,         // «COBRANZA DE CAMPO»
        val vuelo: Long,       // la cámara entra al anillo
    ) {
        /** Cuándo llega el pago `i` (0..11). */
        fun pago(i: Int): Long = pagos + entrePagos * i.coerceIn(0, 11)
        /** Cuándo encaja el pago `i` (su golpecito de vibración). */
        fun encaja(i: Int): Long = pago(i) + caida
        /** Cuándo cae la letra `i` de «CONVENIOS». */
        fun letra(i: Int): Long = nombre + entreLetras * i.coerceAtLeast(0)
    }

    const val NOMBRE = "CONVENIOS"

    val COMPLETA = Guion(
        total = 4600, polvo = 0, chispa = 500, pagos = 900, entrePagos = 80, caida = 220,
        cierre = 2000, giro = 2400, duracionGiro = 520, palomita = 2900, duracionPalomita = 380,
        nombre = 3300, entreLetras = 40, caidaLetra = 340, sub = 3800, vuelo = 4000,
    )

    /** La de cada arranque (v449: siempre la completa). */
    fun alArrancar(): Guion = COMPLETA
}
