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
 * DOS PARTES: `resumen` (las zonas, sus etiquetas, el recuadro de la ciudad
 * y la zona de un punto) es barato y va en el hilo principal; `armar` suma
 * las celdas, que con 700 clientes ya pesan, y va en su hilo. El recuadro
 * sale de los puntos ± RADIO_M: es justo el de las celdas (el vértice más al
 * oeste de la celda del cliente más al oeste está a RADIO_M de él, y ningún
 * vecino lo recorta: todos le quedan al este).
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

    /** Data class: dos cargas con los mismos clientes, zonas y puntos son iguales (no se recalcula). */
    data class Cliente(val id: String, val zona: String, val lat: Double, val lng: Double)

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

    /** Lo barato: las zonas, los puntos y el recuadro de la ciudad. */
    class Resumen(
        val zonas: List<Zona>,
        val puntos: List<Cliente>,
        /** El recuadro de las zonas de la ciudad (el encuadre al abrir); null si no hay clientes. */
        val sur: Double?,
        val oeste: Double?,
        val norte: Double?,
        val este: Double?,
        val radio: Double,
    )

    /** El resumen y las celdas. */
    class Mapa(val celdas: List<Celda>, val resumen: Resumen) {
        val zonas: List<Zona> get() = resumen.zonas
        val puntos: List<Cliente> get() = resumen.puntos
        val sur: Double? get() = resumen.sur
        val oeste: Double? get() = resumen.oeste
        val norte: Double? get() = resumen.norte
        val este: Double? get() = resumen.este
        val radio: Double get() = resumen.radio
    }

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

    /** Un plano local en metros alrededor de los clientes (a escala de ciudad el error es de centímetros). */
    private class Plano(clientes: List<Cliente>) {
        private val lat0 = clientes.sumOf { it.lat } / clientes.size
        private val lng0 = clientes.sumOf { it.lng } / clientes.size
        private val k = cos(Math.toRadians(lat0))
        fun de(lat: Double, lng: Double) = P(Math.toRadians(lng - lng0) * R_TIERRA * k, Math.toRadians(lat - lat0) * R_TIERRA)
        fun lat(y: Double) = lat0 + Math.toDegrees(y / R_TIERRA)
        fun lng(x: Double) = lng0 + Math.toDegrees(x / (R_TIERRA * k))
    }

    /** Las zonas, sus etiquetas y el recuadro de la ciudad, sin las celdas: va en el hilo principal. */
    fun resumen(clientes: List<Cliente>, radio: Double = RADIO_M): Resumen {
        if (clientes.isEmpty()) return Resumen(emptyList(), emptyList(), null, null, null, null, radio)
        val plano = Plano(clientes)
        val pts = clientes.map { plano.de(it.lat, it.lng) }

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

        // El recuadro: los puntos de las zonas de la ciudad ± radio (si ninguna queda en la ciudad, todos).
        val enCiudad = zonas.filter { it.enCiudad }.mapTo(HashSet()) { it.clave }
        val base = clientes.indices.filter { enCiudad.isEmpty() || clientes[it].zona in enCiudad }
        val x0 = base.minOf { pts[it].x } - radio
        val x1 = base.maxOf { pts[it].x } + radio
        val y0 = base.minOf { pts[it].y } - radio
        val y1 = base.maxOf { pts[it].y } + radio
        return Resumen(zonas, clientes, plano.lat(y0), plano.lng(x0), plano.lat(y1), plano.lng(x1), radio)
    }

    /** El resumen y las celdas de cada cliente: con 700 clientes pesa, va en su hilo. */
    fun armar(clientes: List<Cliente>, radio: Double = RADIO_M): Mapa {
        val r = resumen(clientes, radio)
        if (clientes.isEmpty()) return Mapa(emptyList(), r)
        val plano = Plano(clientes)
        val pts = clientes.map { plano.de(it.lat, it.lng) }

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
                    lats = DoubleArray(poli.size) { plano.lat(poli[it].y) },
                    lngs = DoubleArray(poli.size) { plano.lng(poli[it].x) },
                    borde = BooleanArray(poli.size) { poli[it].lado < 0 || clientes[poli[it].lado].zona != zona },
                )
            )
        }
        return Mapa(celdas, r)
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
    fun zonaEn(r: Resumen, lat: Double, lng: Double): String? {
        var mejor: Cliente? = null
        var dMejor = Double.MAX_VALUE
        for (c in r.puntos) {
            val d = PuntosDeGestion.metros(lat, lng, c.lat, c.lng)
            if (d < dMejor) { dMejor = d; mejor = c }
        }
        return if (mejor != null && dMejor <= r.radio) mejor.zona else null
    }

    fun zonaEn(m: Mapa, lat: Double, lng: Double): String? = zonaEn(m.resumen, lat, lng)

    /** Dónde va una etiqueta: su centro, corrido (dx, dy) pixeles de su punto. */
    class Lugar(val dx: Double, val dy: Double)

    /**
     * Dónde va cada etiqueta sin encimarse. De la zona con más clientes a la
     * de menos, cada una prueba centrada en su punto, una etiqueta arriba y
     * una abajo, y toma el primer lugar que no pise a las ya puestas; si
     * ninguno cabe, no sale (null): al acercar el mapa se separan y salen.
     * Si se sale del mapa por un lado, se corre hacia adentro (hasta media
     * etiqueta). `xs`/`ys`: su punto en pantalla; `ws`/`hs`: su tamaño;
     * `ancho`: el del mapa (0 = no se sabe, no se corre); `hx`/`hy`: cuánto
     * se pueden pisar por lado sin tapar el texto (la sombra y la orilla de
     * la pastilla).
     */
    fun acomodar(
        xs: List<Double>, ys: List<Double>, ws: List<Double>, hs: List<Double>,
        pesos: List<Int>, ancho: Double, hx: Double, hy: Double,
    ): List<Lugar?> {
        val orden = xs.indices.sortedWith(compareByDescending<Int> { pesos[it] }.thenBy { it })
        val out = arrayOfNulls<Lugar>(xs.size)
        val puestas = ArrayList<DoubleArray>()
        for (i in orden) {
            val w = ws[i]
            val h = hs[i]
            var dx = 0.0
            if (ancho > 0) {
                val izq = xs[i] - w / 2
                if (izq < 0) dx = -izq else if (izq + w > ancho) dx = ancho - (izq + w)
                dx = dx.coerceIn(-w / 2, w / 2)
            }
            // Centrada, arriba, abajo: corrida lo justo para no pisar el texto de la de en medio.
            for (dy in listOf(0.0, -(h - hy), h - hy)) {
                val x0 = xs[i] + dx - w / 2
                val y0 = ys[i] + dy - h / 2
                val a = doubleArrayOf(x0, y0, x0 + w, y0 + h)
                val pisa = puestas.any { b ->
                    a[0] + hx < b[2] - hx && b[0] + hx < a[2] - hx && a[1] + hy < b[3] - hy && b[1] + hy < a[3] - hy
                }
                if (!pisa) {
                    out[i] = Lugar(dx, dy)
                    puestas.add(a)
                    break
                }
            }
        }
        return out.toList()
    }

    /** El rótulo de las fichas de abajo, según lo que haya en ellas. */
    fun rotuloFichas(lejos: Int, sinUbicar: Int): String = when {
        lejos > 0 && sinUbicar > 0 -> "Fuera de la ciudad y sin ubicar"
        lejos > 0 -> "Fuera de la ciudad"
        else -> "Sin ubicar en el mapa"
    }
}
