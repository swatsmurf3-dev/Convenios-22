package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * DesdeAqui — a quién alcanza el gestor desde donde está (v475)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Gala.DESDE_AQUI. PLAN-GALA.md §37. Lo pinta HoyRutaMapa (hoy), modo AQUI.
 *
 * «Dónde pararme» (PuntosDeGestion) busca el mejor lugar; aquí el lugar es
 * donde está el gestor ahora: las paradas pendientes cuya casa queda a
 * RADIO_M o menos de él, las que puede gestionar sin moverse (el banco mide
 * contra el domicilio). Las de más de PuntosDeGestion.RADIO_M (los 15 m de
 * margen para el GPS con que calcula «Dónde pararme») llevan «orilla».
 *
 * Quién es pendiente (las de hoy sin «Ya los gestioné», con punto, una vez
 * cada cliente) lo arma HoyRutaMapa, igual que para «Dónde pararme».
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba DesdeAquiTest.
 */
object DesdeAqui {

    /** Lo que pide el banco: 150 m del domicilio. */
    const val RADIO_M = PuntosDeGestion.RADIO_BANCO_M

    /** Con más error que esto en la ubicación, se avisa. */
    const val PRECISION_M = 30.0

    /** Un cliente y a cuántos metros queda su casa del gestor. */
    class Alcance(val id: String, val metros: Double)

    class Resultado(
        /** Los de RADIO_M o menos, el más cercano primero (a igual distancia, en el orden de la ruta). */
        val dentro: List<Alcance>,
        /** El más cercano de los de fuera; null si no queda nadie fuera. */
        val masCercano: Alcance?,
    )

    fun buscar(pendientes: List<PuntosDeGestion.Cliente>, lat: Double, lng: Double, radio: Double = RADIO_M): Resultado {
        // sortedBy es estable: a igual distancia queda el orden de la ruta.
        val todos = pendientes.map { Alcance(it.id, PuntosDeGestion.metros(lat, lng, it.lat, it.lng)) }.sortedBy { it.metros }
        return Resultado(todos.filter { it.metros <= radio }, todos.firstOrNull { it.metros > radio })
    }

    /** ¿Pasa del margen de «Dónde pararme»? Se alcanza, pero conviene acercarse. */
    fun orilla(metros: Double): Boolean = metros > PuntosDeGestion.RADIO_M

    /** «a 120 m», o «a 142 m · orilla». */
    fun distancia(metros: Double): String = MapaRuta.aMetros(metros) + if (orilla(metros)) " · orilla" else ""

    // ── Los textos ───────────────────────────────────────────────────

    fun boton(): String = "Desde aquí"

    fun titulo(n: Int): String = when {
        n <= 0 -> "Nadie desde aquí"
        n == 1 -> "1 cliente desde aquí"
        else -> "$n clientes desde aquí"
    }

    fun texto(): String = "Estás a 150 m o menos de su casa."

    /** Nadie a 150 m: la más cercana, con su número de parada y su distancia («a 240 m», «a 3.1 km»). */
    fun nadie(orden: String, metros: Double): String =
        "Nadie de la ruta a 150 m de ti. La más cercana: parada $orden, " + Cercanos.distancia(metros) + "."

    /** El aviso de la ubicación imprecisa; null si no hace falta (o no se sabe). */
    fun precision(metros: Double?): String? =
        if (metros == null || metros <= PRECISION_M) null
        else "Tu ubicación tiene ±" + Math.round(metros) + " m: en la orilla de los 150 m el banco podría medir distinto."

    fun buscando(): String = "Buscando dónde estás…"

    fun sinUbicacion(): String = "Sin tu ubicación no se puede saber a quién alcanzas."
}
