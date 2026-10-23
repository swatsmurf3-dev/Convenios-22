package mx.controla.convau

import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * ═══════════════════════════════════════════════════════════════════
 * PuntosDeGestion — «Dónde pararme» (v470, Gala.DONDE_PARARME)
 * ═══════════════════════════════════════════════════════════════════
 *
 * La gestión le cuenta al gestor si la registra a 150 m o menos del punto
 * del cliente. Esto busca el área desde donde más clientes quedan a esa
 * distancia; al marcarlos como gestionados, la pantalla vuelve a llamar
 * con los que faltan y sale la siguiente. PLAN-GALA.md §34.
 *
 * LA DISTANCIA ES LA DEL BANCO: en línea recta, con el coseno de la
 * latitud media (`metros`). En el MIC de Angel, su `fiDistanciaEntrePuntos`
 * coincide con esta cuenta en 166 de 166 gestiones (comprobado fuera del
 * repo; las pruebas usan casos inventados).
 *
 * 135 M Y NO 150: el GPS del teléfono se va 10 o 15 m; con el margen, el
 * área sigue contando aunque el punto azul baile. Desde la v486, a pedido
 * de Angel, la pantalla calcula con RADIO_150_M (Gala.PARARME_150) y dice
 * «orilla» a los que quedan a más de RADIO_M del centro.
 *
 * LA CUENTA ES EXACTA. Si un círculo de radio r alcanza a varios
 * clientes, se puede correr hasta que pase por dos de ellos (o hasta que
 * su centro caiga en uno, si alcanza a uno solo) sin soltar a ninguno.
 * Así que basta probar como centro cada cliente y, por cada par a menos
 * de 2r, los dos centros del círculo de radio r que pasa por ambos. Con
 * las ~25 paradas de una ruta son unos cientos de centros: instantáneo.
 *
 * EL ÁREA es la intersección de los círculos de radio r de los clientes
 * alcanzados: desde cualquier punto de dentro se alcanza a todos. Cada
 * círculo se aproxima con un polígono INSCRITO (sus vértices sobre el
 * círculo), así que el área dibujada queda dentro de la verdadera: nunca
 * promete un lugar que no cumple. Su centro (el centroide del polígono,
 * que es convexo) es el que se ofrece para «Cómo llegar».
 *
 * EMPATE (dos áreas con los mismos clientes de más): la más cercana al
 * gestor; sin su ubicación, la que deja más margen; luego, la que tiene
 * la parada de número más bajo.
 *
 * EL PLAN DEL DÍA (v482, `plan`): las mismas áreas (cada una, la mejor de
 * los que quedan) en el orden en que conviene ir: el primero, el más
 * cercano al gestor; cada siguiente, el más cercano al anterior. El lugar
 * actual se queda primero mientras siga igual, y los lugares hechos solo
 * de clientes que el gestor dejó pendientes van al final. PLAN-GALA.md §39.
 *
 * EL LUGAR ELEGIDO (v488, `elegir`): el que tocó el gestor va primero tal
 * cual, y el resto se planea desde él. PLAN-GALA.md §44.
 *
 * Kotlin PURO (CLAUDE.md §1), sin servicios de Google. Lo prueba
 * PuntosDeGestionTest.
 */
object PuntosDeGestion {

    /** Lo que pide el banco para que la gestión cuente. */
    const val RADIO_BANCO_M = 150.0

    /** Con lo que se calcula: 15 m de margen para el GPS del teléfono. */
    const val RADIO_M = 135.0

    /**
     * v486 · Lo que pidió Angel (Gala.PARARME_150, PLAN-GALA §42): los 150 m del banco, sin el
     * margen del GPS. Medio metro abajo: con 150 justos, la orilla del área quedaba hasta a 150.05 m
     * con la cuenta del banco, y a 150.3 m en una ruta con Victoria y Jaumave (el plano de la cuenta
     * se estira); con 149.5, a 149.55 y 149.81 (comprobado fuera del repo, 3,300 rutas).
     */
    const val RADIO_150_M = 149.5

    private const val R_TIERRA = 6371000.0
    private const val LADOS = 64

    /** Holgura para comparar distancias (un círculo que pasa justo por un cliente lo alcanza). */
    private const val TOL = 0.05

    /** Un cliente pendiente con el punto de su casa (MapaRuta.casa), en el orden de la ruta. */
    class Cliente(val id: String, val lat: Double, val lng: Double)

    /**
     * El área: los clientes que alcanza (en el orden de la ruta), su centro,
     * su contorno (lat, lng; vacío si es tan angosta que no hay polígono) y
     * cuántos metros hay del centro a cada cliente.
     */
    class Area(
        val ids: List<String>,
        val lat: Double,
        val lng: Double,
        val contorno: List<Pair<Double, Double>>,
        val metros: Map<String, Double>,
    )

    /** Metros entre dos puntos, como los mide el banco. */
    fun metros(aLat: Double, aLng: Double, bLat: Double, bLng: Double): Double {
        val k = cos(Math.toRadians((aLat + bLat) / 2))
        val dy = Math.toRadians(bLat - aLat) * R_TIERRA
        val dx = Math.toRadians(bLng - aLng) * R_TIERRA * k
        return hypot(dx, dy)
    }

    private class P(val x: Double, val y: Double)

    private fun d(a: P, b: P): Double = hypot(a.x - b.x, a.y - b.y)

    /**
     * La mejor área para los clientes que faltan; null si no falta ninguno.
     * `yoLat`/`yoLng`: dónde está el gestor (para el empate), si se sabe.
     */
    fun mejor(clientes: List<Cliente>, yoLat: Double? = null, yoLng: Double? = null, radio: Double = RADIO_M): Area? {
        if (clientes.isEmpty()) return null
        // Un plano local en metros, centrado en los clientes (a escala de ciudad el error es de centímetros).
        val lat0 = clientes.sumOf { it.lat } / clientes.size
        val lng0 = clientes.sumOf { it.lng } / clientes.size
        val k = cos(Math.toRadians(lat0))
        fun aPlano(lat: Double, lng: Double) = P(Math.toRadians(lng - lng0) * R_TIERRA * k, Math.toRadians(lat - lat0) * R_TIERRA)
        fun aLatLng(p: P): Pair<Double, Double> =
            Pair(lat0 + Math.toDegrees(p.y / R_TIERRA), lng0 + Math.toDegrees(p.x / (R_TIERRA * k)))
        val pts = clientes.map { aPlano(it.lat, it.lng) }

        // Los centros candidatos.
        val candidatos = ArrayList<P>(pts.size * pts.size)
        candidatos.addAll(pts)
        for (i in pts.indices) for (j in i + 1 until pts.size) {
            val dist = d(pts[i], pts[j])
            if (dist <= 0.0 || dist > 2 * radio + TOL) continue
            val mx = (pts[i].x + pts[j].x) / 2
            val my = (pts[i].y + pts[j].y) / 2
            val h = sqrt(max(0.0, radio * radio - (dist / 2) * (dist / 2)))
            val ux = -(pts[j].y - pts[i].y) / dist
            val uy = (pts[j].x - pts[i].x) / dist
            candidatos.add(P(mx + h * ux, my + h * uy))
            candidatos.add(P(mx - h * ux, my - h * uy))
        }

        // A quiénes alcanza cada uno; se queda un candidato por grupo distinto.
        val grupos = LinkedHashMap<String, Pair<List<Int>, P>>()
        var masGrande = 0
        for (c in candidatos) {
            val alcanza = pts.indices.filter { d(c, pts[it]) <= radio + TOL }
            if (alcanza.size < masGrande) continue
            masGrande = max(masGrande, alcanza.size)
            val clave = alcanza.joinToString(",")
            if (clave !in grupos) grupos[clave] = Pair(alcanza, c)
        }
        val mejores = grupos.values.filter { it.first.size == masGrande }

        class Opcion(val alcanza: List<Int>, val centro: P, val contorno: List<P>, val margen: Double, val aMi: Double)
        val yo = if (yoLat != null && yoLng != null) aPlano(yoLat, yoLng) else null
        val opciones = mejores.map { (alcanza, candidato) ->
            val contorno = interseccion(alcanza.map { pts[it] }, radio)
            val centro = if (contorno.size >= 3) centroide(contorno) else candidato
            val lejano = alcanza.maxOf { d(centro, pts[it]) }
            Opcion(alcanza, centro, contorno, radio - lejano, if (yo != null) d(yo, centro) else 0.0)
        }
        // Redondeados (al metro y al decímetro): dos áreas iguales no se desempatan por el ruido de la cuenta.
        val gana = opciones.sortedWith(
            compareBy<Opcion> { if (yo != null) Math.round(it.aMi) else 0L }
                .thenByDescending { Math.round(it.margen * 10) }
                .thenBy { it.alcanza.first() }
        ).first()

        val (cLat, cLng) = aLatLng(gana.centro)
        val ids = gana.alcanza.map { clientes[it].id }
        val dist = LinkedHashMap<String, Double>()
        for (i in gana.alcanza) dist[clientes[i].id] = metros(cLat, cLng, clientes[i].lat, clientes[i].lng)
        return Area(ids, cLat, cLng, gana.contorno.map { aLatLng(it) }, dist)
    }

    /**
     * v482 · El plan del día: las áreas de siempre (cada una, `mejor` con los
     * que quedan) en el orden en que conviene ir. Vacío si no falta nadie.
     *
     * - `desdeLat`/`desdeLng`: dónde está el gestor (o el lugar que acaba de
     *   terminar). El primero es el más cercano a ese punto; sin él, el que
     *   alcanza a más. Cada siguiente, el más cercano al anterior.
     * - `actual`: los clientes del lugar que ya se estaba enseñando. Si sigue
     *   siendo un lugar del plan, va primero (el plan no se reordena solo).
     * - `alFinal`: los que el gestor dejó pendientes. Un lugar hecho solo de
     *   ellos va al final, para no volver a mandarlo al mismo lugar.
     */
    fun plan(
        clientes: List<Cliente>,
        desdeLat: Double? = null,
        desdeLng: Double? = null,
        actual: Collection<String> = emptyList(),
        alFinal: Set<String> = emptySet(),
        radio: Double = RADIO_M,
    ): List<Area> {
        val areas = ArrayList<Area>()
        var resto = clientes
        while (resto.isNotEmpty()) {
            val a = mejor(resto, desdeLat, desdeLng, radio) ?: break
            areas.add(a)
            val fuera = a.ids.toSet()
            // Todo while que descuenta, descuenta (CLAUDE.md §7): un área siempre alcanza al menos a uno.
            resto = resto.filter { it.id !in fuera }
        }
        if (areas.size <= 1) return areas
        val primeros = areas.filter { a -> !a.ids.all { it in alFinal } }
        val ultimos = areas.filter { a -> a.ids.all { it in alFinal } }
        val orden = ArrayList<Area>(areas.size)
        val enMano = actual.toSet()
        // Al metro, y luego el orden en que salieron: dos lugares iguales no se desempatan por el ruido.
        fun masCercano(de: List<Area>, lat: Double, lng: Double): Area =
            de.minWithOrNull(compareBy<Area> { Math.round(metros(lat, lng, it.lat, it.lng)) }.thenBy { areas.indexOf(it) })!!
        fun recorrer(de: List<Area>) {
            val quedan = de.toMutableList()
            while (quedan.isNotEmpty()) {
                val ultimo = orden.lastOrNull()
                val sig = if (ultimo != null) masCercano(quedan, ultimo.lat, ultimo.lng) else {
                    val dlat = desdeLat
                    val dlng = desdeLng
                    quedan.firstOrNull { enMano.isNotEmpty() && it.ids.toSet() == enMano }
                        ?: if (dlat != null && dlng != null) masCercano(quedan, dlat, dlng) else quedan.first()
                }
                orden.add(sig)
                quedan.remove(sig)
            }
        }
        recorrer(primeros)
        recorrer(ultimos)
        return orden
    }

    /**
     * v488 · El lugar que eligió el gestor (Gala.ELEGIR_LUGAR, PLAN-GALA §44): tocó «Lugar 3», su área
     * o a uno de sus clientes. Sus clientes que sigan pendientes van primero, en el área de ellos (la
     * intersección de sus círculos, la misma que se veía); los demás son el plan de siempre de los que
     * quedan, empezando por el más cercano al elegido. No se agranda con clientes de otros lugares.
     * Sin ninguno de sus clientes pendiente, el plan de siempre desde `desdeLat`/`desdeLng`.
     */
    fun elegir(
        clientes: List<Cliente>,
        elegido: Collection<String>,
        desdeLat: Double? = null,
        desdeLng: Double? = null,
        alFinal: Set<String> = emptySet(),
        radio: Double = RADIO_M,
    ): List<Area> {
        val suyos = elegido.toSet()
        val primero = mejor(clientes.filter { it.id in suyos }, radio = radio)
            ?: return plan(clientes, desdeLat, desdeLng, alFinal = alFinal, radio = radio)
        val fuera = primero.ids.toSet()
        return listOf(primero) + plan(clientes.filter { it.id !in fuera }, primero.lat, primero.lng, alFinal = alFinal, radio = radio)
    }

    /** El polígono inscrito en el círculo de radio r alrededor de c (en sentido contrario a las agujas del reloj). */
    private fun circulo(c: P, r: Double): List<P> =
        (0 until LADOS).map { n -> val t = 2 * Math.PI * n / LADOS; P(c.x + r * cos(t), c.y + r * sin(t)) }

    /** La parte de `poli` que queda del lado izquierdo de la recta a→b (Sutherland–Hodgman). */
    private fun recortar(poli: List<P>, a: P, b: P): List<P> {
        if (poli.isEmpty()) return poli
        fun lado(p: P) = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
        val out = ArrayList<P>(poli.size + 1)
        for (i in poli.indices) {
            val p = poli[i]
            val q = poli[(i + 1) % poli.size]
            val lp = lado(p)
            val lq = lado(q)
            if (lp >= 0) out.add(p)
            if ((lp >= 0) != (lq >= 0)) {
                val t = lp / (lp - lq)
                out.add(P(p.x + t * (q.x - p.x), p.y + t * (q.y - p.y)))
            }
        }
        return out
    }

    /** La intersección de los círculos (inscritos) de radio r: vacía si no queda polígono. */
    private fun interseccion(centros: List<P>, r: Double): List<P> {
        var poli = circulo(centros.first(), r)
        for (c in centros.drop(1)) {
            val lados = circulo(c, r)
            for (i in lados.indices) {
                poli = recortar(poli, lados[i], lados[(i + 1) % lados.size])
                if (poli.size < 3) return emptyList()
            }
        }
        return if (abs(area(poli)) < 1.0) emptyList() else poli
    }

    private fun area(p: List<P>): Double {
        var a = 0.0
        for (i in p.indices) {
            val u = p[i]
            val v = p[(i + 1) % p.size]
            a += u.x * v.y - v.x * u.y
        }
        return a / 2
    }

    private fun centroide(p: List<P>): P {
        val a = area(p)
        var cx = 0.0
        var cy = 0.0
        for (i in p.indices) {
            val u = p[i]
            val v = p[(i + 1) % p.size]
            val cr = u.x * v.y - v.x * u.y
            cx += (u.x + v.x) * cr
            cy += (u.y + v.y) * cr
        }
        return P(cx / (6 * a), cy / (6 * a))
    }
}
