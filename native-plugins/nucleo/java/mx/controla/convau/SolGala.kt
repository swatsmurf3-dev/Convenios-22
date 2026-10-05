package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * SolGala — el Modo Sol de Gala (v441)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Gala es oscura (fondo #0B0B0D). Con el Modo Sol encendido se pasa a
 * papel (#FFFDF8), tinta (#15120D) y oro oscuro (#7A5A1E): lo que se lee
 * a mediodía en la calle (tablero «App-Sol» del lienzo, PLAN-GALA.md §13).
 *
 * Los colores de Gala viven en dos sitios. Los RECURSOS (@color/gala_*)
 * cambian solos con la carpeta values-night (el Sol es el modo noche de
 * Android, ver tema/values-night/colors_convau.xml). Los que están
 * ESCRITOS EN EL CÓDIGO (el vidrio al 4 %, los velos de oro, las joyas de
 * las zonas, el color del gestor…) pasan por aquí, con Gala.tono. La
 * carpeta values-night/colors_gala.xml se escribió con esta misma regla.
 *
 * LA REGLA, en orden:
 *  1. Un tono de la paleta oscura tiene su pareja Sol escrita a mano
 *     (PAREJAS): la tinta pasa a tinta, el oro a oro oscuro, los estados a
 *     su versión sobre papel. El blanco translúcido (el vidrio) pasa a
 *     tinta translúcida: sobre papel, el vidrio es una sombra leve.
 *  2. El negro (las sombras) se queda negro, a un tercio de su opacidad:
 *     sobre papel, una sombra entera ensucia.
 *  3. Una SUPERFICIE oscura (luminancia < 3 %: el fondo, el medallón, la
 *     hoja) pasa a papel, entonada de oro lo poco que tenía de luz.
 *  4. Un tono claro que sobre papel no llega a 5:1 (las joyas, el color
 *     del gestor, los velos de color) se oscurece conservando su matiz
 *     hasta llegar.
 *  5. Lo demás se queda como está.
 * La opacidad nunca cambia (salvo la sombra del paso 2): un velo al 14 %
 * sigue siendo un velo al 14 %.
 *
 * NO ES IDEMPOTENTE: pasar dos veces el mismo color lo estropea (la tinta
 * Sol es una superficie oscura para el paso 3). Por eso solo pasan los
 * colores escritos en el código, nunca uno que salió de un recurso
 * (herramientas/sol-gala.py lo vigila).
 *
 * Kotlin PURO (CLAUDE.md §1): sin Android. Lo prueba SolGalaTest.
 */
object SolGala {

    const val PAPEL = 0xFFFFFDF8.toInt()
    const val TINTA = 0xFF15120D.toInt()
    const val ORO = 0xFF7A5A1E.toInt()

    /** El contraste mínimo de un tono sobre papel (AA pide 4.5; se deja margen para el sol). */
    const val CONTRASTE = 5.0

    /** Debajo de esta luminancia relativa un color es una superficie, no una tinta. */
    const val SUPERFICIE = 0.03

    /** Cuánto oro lleva la superficie más clara que se considera superficie. */
    private const val ENTONADO = 0.12

    /** Lo que conserva la sombra de su opacidad. */
    private const val SOMBRA = 0.35

    /**
     * La pareja Sol de cada tono de la paleta oscura (solo RGB: la
     * opacidad se conserva). Son los mismos de values-night/colors_gala.xml.
     */
    val PAREJAS: Map<Int, Int> = mapOf(
        0xFFFFFF to 0x15120D, // el vidrio y sus bordes → tinta translúcida
        0xF3EFE6 to 0x15120D, // tinta
        0xF6F1E6 to 0x15120D, // el número sobre su tarjeta
        0xE7E1D4 to 0x2A251C, // tinta del número
        0xEFE7D6 to 0x2A251C, // el teléfono bajo el número
        0xCFC9BD to 0x4A443A, // secundario
        0xA7A196 to 0x5E574B, // tenue
        0x8F897D to 0x6E675B, // apagado
        0xD9C08A to 0x7A5A1E, // oro
        0xE8D5A6 to 0x85642A, // oro claro
        0xF1E2B8 to 0x93712F, // oro brillo (el destello, no se lee)
        0xEBD7A8 to 0x86652A, // el botón de oro, arriba
        0xC7A96C to 0x6A4D17, // el botón de oro, abajo
        0x9CCFAF to 0x1E7A45, // salvia (cobrado)
        0xE9C47E to 0x8A5A12, // ámbar
        0xF0B8B8 to 0xA33A48, // rosa (vencido)
        0x9DB8E8 to 0x2F5E9E, // acero (ruta)
        0xCFC2F5 to 0x5B4A9E, // lila
    )

    /** El color Sol de un color de Gala escrito en el código (ARGB). */
    fun tono(argb: Int): Int {
        val alfa = (argb ushr 24) and 0xFF
        val rgb = argb and 0xFFFFFF
        PAREJAS[rgb]?.let { return (alfa shl 24) or it }
        if (rgb == 0) return ((alfa * SOMBRA).toInt() shl 24)
        val l = luminancia(rgb)
        val nuevo = when {
            l < SUPERFICIE -> mezcla(PAPEL and 0xFFFFFF, ORO and 0xFFFFFF, ENTONADO * l / SUPERFICIE)
            contraste(rgb, PAPEL and 0xFFFFFF) < CONTRASTE -> oscurecer(rgb)
            else -> rgb
        }
        return (alfa shl 24) or nuevo
    }

    /**
     * El mismo matiz, más oscuro, hasta llegar a CONTRASTE sobre papel.
     * Baja en pasos fijos de 2 %: a lo más 50 vueltas, y en cero (negro)
     * cualquier tono llega.
     */
    fun oscurecer(rgb: Int): Int {
        for (paso in 0..50) {
            val f = 1.0 - paso * 0.02
            val c = escalar(rgb, f)
            if (contraste(c, PAPEL and 0xFFFFFF) >= CONTRASTE) return c
        }
        return 0
    }

    /** Luminancia relativa (WCAG 2.x) de un RGB. */
    fun luminancia(rgb: Int): Double {
        fun canal(v: Int): Double {
            val s = v / 255.0
            return if (s <= 0.03928) s / 12.92 else Math.pow((s + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * canal((rgb shr 16) and 0xFF) +
            0.7152 * canal((rgb shr 8) and 0xFF) +
            0.0722 * canal(rgb and 0xFF)
    }

    /** Contraste WCAG entre dos RGB (1 a 21). */
    fun contraste(a: Int, b: Int): Double {
        val la = luminancia(a)
        val lb = luminancia(b)
        return (maxOf(la, lb) + 0.05) / (minOf(la, lb) + 0.05)
    }

    private fun escalar(rgb: Int, f: Double): Int {
        fun c(v: Int) = (v * f).toInt().coerceIn(0, 255)
        return (c((rgb shr 16) and 0xFF) shl 16) or (c((rgb shr 8) and 0xFF) shl 8) or c(rgb and 0xFF)
    }

    private fun mezcla(a: Int, b: Int, t: Double): Int {
        fun c(sh: Int): Int {
            val x = (a shr sh) and 0xFF
            val y = (b shr sh) and 0xFF
            return (x + (y - x) * t).toInt().coerceIn(0, 255)
        }
        return (c(16) shl 16) or (c(8) shl 8) or c(0)
    }
}
