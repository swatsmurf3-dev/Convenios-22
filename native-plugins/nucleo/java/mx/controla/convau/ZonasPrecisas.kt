package mx.controla.convau

import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

/**
 * ═══════════════════════════════════════════════════════════════════
 * ZonasPrecisas — las zonas en el mapa, desde cada cliente (v474)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Gala.ZONAS_EN_MAPA. PLAN-GALA.md §36. Lo dibujan ZonasDibujo y
 * ZonasMapaGala (cartera) sobre el mapa de Google.
 *
 * EL MOSAICO DE ANTES (MapaZonasView + Voronoi) repartía el plano con UN
 * punto por zona: la raya entre dos zonas era la mitad del camino entre sus
 * centros. Aquí cada CLIENTE tiene su celda: la parte del mapa más cerca de
 * él que de cualquier otro cliente, hasta RADIO_M. Las celdas de una misma
 * zona se juntan solas, y la raya entre dos zonas pasa justo entre sus
 * clientes. Un cliente con la zona equivocada queda como isla de su color.
 *
 * LA CELDA es un círculo de RADIO_M (polígono inscrito de LADOS lados)
 * recortado por la mediatriz con cada vecino a menos de 2·RADIO_M. Cada
 * lado guarda si es RAYA: el borde de afuera (el arco) o la mediatriz con un
 * vecino de otra zona. La mediatriz con uno de la misma zona no se pinta.
 *
 * LA ZONA DE UN PUNTO (el toque) es la de su cliente más cercano si está a
 * RADIO_M o menos: la misma regla que las celdas.
 *
 * LEJOS: una zona cuyo centro queda a más de LEJOS_M del centro de la
 * cartera (la mediana, para que Jaumave no la jale) se dibuja igual, pero
 * no entra en el encuadre de la ciudad y sale en las fichas de abajo.
 *
 * Kotlin PURO (CLAUDE.md §1, excepción 2: geometría). Lo prueba
 * ZonasPrecisasTest.
 */
object ZonasPrecisas {

    /** Hasta dónde llega la celda de un cliente. */
    const val RADIO_M = 350.0

    /** Más allá de esto del centro de la cartera, la zona es «fuera de la ciudad». */
    const val LEJOS_M = 10_000.0

    private const val LADOS = 40
    private const val R_TIERRA = 6371000.0

    class Cliente(val id: String, val zona: String, val lat: Double, val lng: Double)

    /** La celda de un cliente: sus vértices y, por lado, si es raya (`borde[i]`: el lado i → i+1). */
    class Celda(
        val clienteId: String,
        val zona: String,
        val lats: DoubleArray,
        val lngs: DoubleArray,
        val borde: BooleanArray,
    )

    /** Una zona: cuántos clientes con punto, dónde va su etiqueta y si está en la ciudad. */
    class Zona(val clave: String, val clientes: Int, val lat: Double, val lng: Double, val enCiudad: Boolean)

    class Mapa(
        val celdas: List<Celda>,
        val zonas: List<Zona>,
        val puntos: List<Cliente>,
        /** El recuadro de las zonas de la ciudad (el encuadre al abrir); null si no hay ninguna. */
        val sur: Double?,
        val oeste: Double?,
        val norte: Double?,
        val este: Double?,
        val radio: Double,
    )

    /** Los clientes con zona (sin «Sin zona», que no es un lugar) y con punto (MapaRuta.casa). */
    fun clientesDe(crudos: List<Pair<String, Map<String, Any?>>>): List<Cliente> = crudos.mapNotNull { (k, v) ->
        val zona = CarteraContrato.claveZona(v["zona"])
        if (zona == CarteraContrato.SIN_ZONA) return@mapNotNull null
        val p = MapaRuta.casa(v) ?: return@mapNotNull null
        Cliente(k, zona, p.lat, p.lng)
    }

    private class P(val x: Double, val y: Double)

    /** Un vértice de la celda y la etiqueta del lado que sale de él: -1 el arco, o el índice del vecino. */
    private class V(val x: Double, val y: Double, val lado: Int)

    fun armar(clientes: List<Cliente>, radio: Double = RADIO_M): Mapa {
        if (clientes.isEmpty()) return Mapa(emptyList(), emptyList(), emptyList(), null, null, null, null, radio)
        // Un plano local en metros (a escala de ciudad el error es de centímetros).
        val lat0 = clientes.sumOf { it.lat } / clientes.size
        val lng0 = clientes.sumOf { it.lng } / clientes.size
        val k = cos(Math.toRadians(lat0))
        fun aPlano(lat: Double, lng: Double) = P(Math.toRadians(lng - lng0) * R_TIERRA * k, Math.toRadians(lat - lat0) * R_TIERRA)
        fun lat(y: Double) = lat0 + Math.toDegrees(y / R_TIERRA)
        fun lng(x: Double) = lng0 + Math.toDegrees(x / (R_TIERRA * k))
        val pts = clientes.map { aPlano(it.lat, it.lng) }

        // Los vecinos: ordenados por x, solo se miran los que caben en 2·radio.
        val orden = pts.indices.sortedBy { pts[it].x }
        val celdas = ArrayList<Celda>(clientes.size)
        for ((pos, i) in orden.withIndex()) {
            val a = pts[i]
            var poli = (0 until LADOS).map { n ->
                val t = 2 * Math.PI * n / LADOS
                V(a.x + radio * cos(t), a.y + radio * sin(t), -1)
            }
            fun vecino(j: Int) {
                val b = pts[j]
                val d = hypot(b.x - a.x, b.y - a.y)
                if (d <= 0.0 || d > 2 * radio) return
                val ux = (b.x - a.x) / d
                val uy = (b.y - a.y) / d
                poli = recortar(poli, ux, uy, ux * (a.x + b.x) / 2 + uy * (a.y + b.y) / 2, j)
            }
            var q = pos - 1
            while (q >= 0 && a.x - pts[orden[q]].x <= 2 * radio && poli.size >= 3) { vecino(orden[q]); q-- }
            q = pos + 1
            while (q < orden.size && pts[orden[q]].x - a.x <= 2 * radio && poli.size >= 3) { vecino(orden[q]); q++ }
            if (poli.size < 3) continue
            val zona = clientes[i].zona
            celdas.add(
                Celda(
                    clienteId = clientes[i].id,
                    zona = zona,
                    lats = DoubleArray(poli.size) { lat(poli[it].y) },
                    lngs = DoubleArray(poli.size) { lng(poli[it].x) },
                    borde = BooleanArray(poli.size) { poli[it].lado < 0 || clientes[poli[it].lado].zona != zona },
                )
            )
        }

        // El centro de la cartera: la mediana (Jaumave no la jala).
        val mx = pts.map { it.x }.sorted()[pts.size / 2]
        val my = pts.map { it.y }.sorted()[pts.size / 2]
        val porZona = LinkedHashMap<String, MutableList<Int>>()
        for (i in clientes.indices) porZona.getOrPut(clientes[i].zona) { ArrayList() }.add(i)
        val zonas = porZona.map { (clave, idx) ->
            val cx = idx.sumOf { pts[it].x } / idx.size
            val cy = idx.sumOf { pts[it].y } / idx.size
            // La etiqueta va en el cliente más cercano al centro: cae dentro de su propia zona.
            val e = idx.minByOrNull { hypot(pts[it].x - cx, pts[it].y - cy) }!!
            Zona(clave, idx.size, clientes[e].lat, clientes[e].lng, hypot(cx - mx, cy - my) <= LEJOS_M)
        }
        val enCiudad = zonas.filter { it.enCiudad }.mapTo(HashSet()) { it.clave }
        var sur: Double? = null
        var norte: Double? = null
        var oeste: Double? = null
        var este: Double? = null
        for (c in celdas) {
            if (c.zona !in enCiudad) continue
            for (n in c.lats.indices) {
                sur = minOf(sur ?: c.lats[n], c.lats[n]); norte = maxOf(norte ?: c.lats[n], c.lats[n])
                oeste = minOf(oeste ?: c.lngs[n], c.lngs[n]); este = maxOf(este ?: c.lngs[n], c.lngs[n])
            }
        }
        return Mapa(celdas, zonas, clientes, sur, oeste, norte, este, radio)
    }

    /** Sutherland–Hodgman contra ux·x + uy·y ≤ c; el lado nuevo, sobre la mediatriz, lleva la etiqueta del vecino. */
    private fun recortar(poli: List<V>, ux: Double, uy: Double, c: Double, vecino: Int): List<V> {
        val out = ArrayList<V>(poli.size + 2)
        for (n in poli.indices) {
            val p = poli[n]
            val q = poli[(n + 1) % poli.size]
            val fp = ux * p.x + uy * p.y - c
            val fq = ux * q.x + uy * q.y - c
            if (fp <= 0) {
                out.add(p)
                if (fq > 0) {
                    val t = fp / (fp - fq)
                    out.add(V(p.x + t * (q.x - p.x), p.y + t * (q.y - p.y), vecino))
                }
            } else if (fq <= 0) {
                val t = fp / (fp - fq)
                out.add(V(p.x + t * (q.x - p.x), p.y + t * (q.y - p.y), p.lado))
            }
        }
        return out
    }

    /** La zona del punto tocado: la de su cliente más cercano, si está a `radio` o menos. */
    fun zonaEn(m: Mapa, lat: Double, lng: Double): String? {
        var mejor: Cliente? = null
        var dMejor = Double.MAX_VALUE
        for (c in m.puntos) {
            val d = PuntosDeGestion.metros(lat, lng, c.lat, c.lng)
            if (d < dMejor) { dMejor = d; mejor = c }
        }
        return if (mejor != null && dMejor <= m.radio) mejor.zona else null
    }

    /** El rótulo de las fichas de abajo, según lo que haya en ellas. */
    fun rotuloFichas(lejos: Int, sinUbicar: Int): String = when {
        lejos > 0 && sinUbicar > 0 -> "Fuera de la ciudad y sin ubicar"
        lejos > 0 -> "Fuera de la ciudad"
        else -> "Sin ubicar en el mapa"
    }
}
