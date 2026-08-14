package mx.controla.convau

import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min

/**
 * ═══════════════════════════════════════════════════════════════════
 * Voronoi — el mapa de zonas se calcula, no se dibuja
 * ═══════════════════════════════════════════════════════════════════
 *
 * Entra UN PUNTO por colonia y salen los polígonos que reparten el
 * plano completo, cada uno pegado a sus vecinos reales.
 *
 * ─────────────────────────────────────────────────────────────────
 * POR QUÉ CALCULADO Y NO UN SVG A MANO
 * ─────────────────────────────────────────────────────────────────
 * Un mapa dibujado a mano solo le sirve a UN gestor. García y Romero
 * tienen otras colonias y comparten el mismo APK, así que un SVG fijo
 * dejaría a dos de los tres sin mapa. Y una zona nueva en Firebase no
 * aparecería nunca — quedaría invisible, que en un mapa que además es
 * CONTROL significa inalcanzable.
 *
 * Calculándolo: zona nueva = punto nuevo = mapa redibujado, y cada
 * gestor obtiene el suyo del mismo código.
 *
 * ─────────────────────────────────────────────────────────────────
 * POR QUÉ ESTO VIVE EN KOTLIN Y NO EN JS
 * ─────────────────────────────────────────────────────────────────
 * La regla del proyecto es "JS calcula, Kotlin presenta", y esto
 * parece cálculo. Pero cae en la excepción declarada: **geometría y
 * dibujo**. Los DATOS —qué zonas hay, cuántos faltan, cuánto dinero,
 * dónde está cada centro— los sigue mandando JS ya resueltos. Lo que
 * se hace aquí es convertir quince puntos en quince siluetas, que es
 * lo mismo que teselar el panal: pintura, no negocio.
 *
 * ─────────────────────────────────────────────────────────────────
 * RECORTE DE SEMIPLANOS, NO FORTUNE
 * ─────────────────────────────────────────────────────────────────
 * Para cada zona se arranca del rectángulo completo y se le recorta un
 * semiplano por cada otra zona: queda solo lo más cercano a ella.
 *
 * Es O(n²). El algoritmo de Fortune es O(n log n) — y son unas 400
 * líneas con estructuras de datos que hay que depurar. Con quince
 * zonas, O(n²) son 225 recortes: ni se nota.
 *
 * Cuarenta líneas que se pueden leer y probar valen más que cuatrocientas
 * rápidas con un error sutil, en un proyecto donde Kotlin se compila a
 * ciegas.
 *
 * Comprobado contra herramientas/espejo-voronoi.mjs y por VoronoiTest.
 */
object Voronoi {

    data class Punto(val x: Double, val y: Double)

    data class Sitio(val clave: String, val x: Double, val y: Double)

    data class Celda(
        val clave: String,
        /** El punto de la zona: donde el gestor la colocó. */
        val sitio: Punto,
        /** La silueta de su región, en el orden en que se dibuja. */
        val poligono: List<Punto>,
    ) {
        /**
         * El centro de la silueta — NO el sitio.
         *
         * Ahí va el rótulo: con una celda alargada, el sitio queda
         * pegado a un borde y el nombre se saldría de su propia región.
         */
        val centro: Punto
            get() {
                if (poligono.isEmpty()) return sitio
                var sx = 0.0
                var sy = 0.0
                for (p in poligono) { sx += p.x; sy += p.y }
                return Punto(sx / poligono.size, sy / poligono.size)
            }
    }

    /**
     * Proyecta grados a plano. Equirectangular con corrección por el
     * coseno de la latitud media: a escala de ciudad el error es de
     * metros, y esto es un esquema, no un plano catastral.
     *
     * La `y` va NEGADA porque en pantalla crece hacia abajo y la latitud
     * crece hacia arriba. Sin eso el norte sale al sur — un error que
     * solo detecta quien conoce la ciudad.
     */
    fun proyectar(sitios: List<Sitio>): List<Sitio> {
        if (sitios.isEmpty()) return emptyList()
        val latMedia = sitios.sumOf { it.y } / sitios.size
        val k = cos(latMedia * Math.PI / 180.0)
        return sitios.map { Sitio(it.clave, it.x * k, -it.y) }
    }

    /** Lleva los puntos a la caja 0..1 con margen. */
    fun normalizar(sitios: List<Sitio>, margen: Double = 0.12): List<Sitio> {
        if (sitios.isEmpty()) return emptyList()
        var x0 = Double.MAX_VALUE; var x1 = -Double.MAX_VALUE
        var y0 = Double.MAX_VALUE; var y1 = -Double.MAX_VALUE
        for (s in sitios) {
            x0 = min(x0, s.x); x1 = max(x1, s.x)
            y0 = min(y0, s.y); y1 = max(y1, s.y)
        }
        // Una sola zona, o todas en línea: no se divide entre cero.
        val anx = if (x1 - x0 != 0.0) x1 - x0 else 1.0
        val any = if (y1 - y0 != 0.0) y1 - y0 else 1.0
        val esc = 1.0 - margen * 2
        return sitios.map {
            Sitio(it.clave, margen + (it.x - x0) / anx * esc, margen + (it.y - y0) / any * esc)
        }
    }

    /**
     * Deja del polígono solo lo más cercano a `a` que a `b`.
     *
     * La frontera es la mediatriz del segmento a–b: un punto p está del
     * lado de `a` cuando (p − M) · (b − a) ≤ 0, con M el punto medio.
     * Se recorre por aristas y se conservan los vértices de dentro más
     * los cruces exactos con la frontera (Sutherland–Hodgman).
     */
    fun recortarPorMediatriz(poligono: List<Punto>, a: Sitio, b: Sitio): List<Punto> {
        val mx = (a.x + b.x) / 2
        val my = (a.y + b.y) / 2
        val dx = b.x - a.x
        val dy = b.y - a.y

        val salida = ArrayList<Punto>(poligono.size + 2)
        for (i in poligono.indices) {
            val p1 = poligono[i]
            val p2 = poligono[(i + 1) % poligono.size]
            val f1 = (p1.x - mx) * dx + (p1.y - my) * dy
            val f2 = (p2.x - mx) * dx + (p2.y - my) * dy
            val dentro1 = f1 <= 0
            val dentro2 = f2 <= 0

            if (dentro1) salida.add(p1)
            if (dentro1 != dentro2) {
                val t = f1 / (f1 - f2)
                salida.add(Punto(p1.x + t * (p2.x - p1.x), p1.y + t * (p2.y - p1.y)))
            }
        }
        return salida
    }

    /** Una celda por sitio, repartiendo la caja 0..1 completa. */
    fun celdas(sitios: List<Sitio>): List<Celda> {
        val marco = listOf(
            Punto(0.0, 0.0), Punto(1.0, 0.0), Punto(1.0, 1.0), Punto(0.0, 1.0),
        )
        return sitios.map { a ->
            var poli = marco
            for (b in sitios) {
                if (b === a) continue
                // Dos zonas geocodificadas al MISMO punto se recortarían
                // entre sí hasta dejar las dos vacías. Se salta: la
                // segunda hereda el espacio, y avisar de esto le toca a
                // quien coloca los puntos, no al dibujo.
                if (b.x == a.x && b.y == a.y) continue
                poli = recortarPorMediatriz(poli, a, b)
                if (poli.size < 3) break
            }
            Celda(a.clave, Punto(a.x, a.y), poli)
        }
    }

    /**
     * ¿Cae el punto dentro del polígono? Cruce de rayo.
     *
     * ═══ ES LO QUE HACE QUE EL MAPA SEA UN CONTROL ═══
     * Sin esto el mapa sería una ilustración. Con esto, tocar una zona
     * la filtra. Y por lo mismo se vuelve obligatorio que las zonas que
     * NO están en el mapa tengan su propio renglón: una zona sin
     * silueta es una zona a la que el dedo no puede llegar.
     */
    fun dentro(p: Punto, poligono: List<Punto>): Boolean {
        if (poligono.size < 3) return false
        var d = false
        var j = poligono.size - 1
        for (i in poligono.indices) {
            val a = poligono[i]
            val b = poligono[j]
            if ((a.y > p.y) != (b.y > p.y) &&
                p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x
            ) d = !d
            j = i
        }
        return d
    }

    /** Qué zona contiene el punto, o null si ninguna. */
    fun celdaEn(p: Punto, celdas: List<Celda>): Celda? =
        celdas.firstOrNull { dentro(p, it.poligono) }

    /** Área por la fórmula del cordón de zapato. Para comprobar. */
    fun area(poligono: List<Punto>): Double {
        if (poligono.size < 3) return 0.0
        var s = 0.0
        for (i in poligono.indices) {
            val p = poligono[i]
            val q = poligono[(i + 1) % poligono.size]
            s += p.x * q.y - q.x * p.y
        }
        return abs(s) / 2
    }
}
