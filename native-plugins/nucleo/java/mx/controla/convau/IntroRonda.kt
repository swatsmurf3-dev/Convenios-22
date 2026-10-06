package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * IntroRonda — el guion de la intro «La ronda» (v448)
 * ═══════════════════════════════════════════════════════════════════
 *
 * El ícono «El avance» cobra vida (PLAN-GALA.md §20, lienzo «Gala · ícono
 * e intro»). Aquí solo los tiempos y cuál toca; el dibujo y el movimiento
 * son de RondaAnimador (login). Kotlin puro: lo prueba IntroRondaTest.
 *
 * COMPLETA (2.8 s), la primera vez del día:
 *   0.00  negro; una línea de luz de oro corta la pantalla (vibra corto)
 *   0.35  los 12 pagos caen y encajan, uno cada 60 ms
 *   1.20  el anillo se cierra: destello y onda de luz (vibra fuerte)
 *   1.40  entra la palomita de golpe, con un rebote
 *   1.70  «CONVENIOS» con las letras separadas que se juntan; un brillo
 *   2.30  la cámara atraviesa el anillo y aparece Hoy
 *   2.80  se usa la app
 * CORTA (0.8 s), las demás veces ese día: los pagos caen rápido, se
 * cierra el anillo y entra Hoy. Tocar la salta siempre.
 */
object IntroRonda {

    class Guion(
        val total: Long,
        val linea: Long,       // empieza la línea de luz (o -1 si no va)
        val pagos: Long,       // cae el primer pago
        val entrePagos: Long,  // entre un pago y el siguiente
        val caida: Long,       // lo que tarda cada pago en encajar
        val cierre: Long,      // destello, onda y vibración fuerte
        val palomita: Long,
        val nombre: Long,      // «CONVENIOS» (o -1 si no va)
        val brillo: Long,      // el brillo que recorre el oro (o -1)
        val vuelo: Long,       // la cámara atraviesa el anillo
    ) {
        /** Cuándo cae el pago `i` (0..11). */
        fun pago(i: Int): Long = pagos + entrePagos * i.coerceIn(0, 11)
    }

    val COMPLETA = Guion(
        total = 2800, linea = 0, pagos = 350, entrePagos = 60, caida = 180,
        cierre = 1200, palomita = 1400, nombre = 1700, brillo = 1950, vuelo = 2300,
    )

    val CORTA = Guion(
        total = 800, linea = -1, pagos = 0, entrePagos = 15, caida = 160,
        cierre = 360, palomita = 380, nombre = -1, brillo = -1, vuelo = 440,
    )

    /** La completa solo la primera vez del día (`ultimoDia` = el día de la última completa). */
    fun cual(ultimoDia: String?, hoy: String): Guion = if (ultimoDia != hoy) COMPLETA else CORTA
}
