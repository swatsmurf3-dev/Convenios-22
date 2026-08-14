package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * ═══════════════════════════════════════════════════════════════════
 * VoronoiTest — que el mapa reparta bien antes de dibujarlo
 * ═══════════════════════════════════════════════════════════════════
 *
 * Corre en la JVM dentro del CI, ANTES de compilar. Si el reparto
 * diverge, el build falla y el APK malo no llega a existir.
 *
 * ─────────────────────────────────────────────────────────────────
 * LOS ESPERADOS NO LOS ESCRIBIÓ NADIE A MANO
 * ─────────────────────────────────────────────────────────────────
 * Salieron de EJECUTAR herramientas/espejo-voronoi.mjs con estos
 * mismos quince puntos — el arreglo de zonas que Angel dio por bueno —
 * y de anotar lo que devolvió, con nueve decimales.
 *
 * La pregunta que responden no es "¿reparte de forma razonable?" sino
 * "¿reparte EXACTAMENTE como el espejo?". Es lo único que permite
 * seguir usando el espejo para probar cambios sin compilar.
 *
 * ─────────────────────────────────────────────────────────────────
 * LAS TRES PROPIEDADES QUE IMPORTAN
 * ─────────────────────────────────────────────────────────────────
 *   1. Las áreas SUMAN 1. Si no, hay huecos o solapes: partes del mapa
 *      donde el dedo no cae en ninguna zona, o cae en dos.
 *   2. Cada zona queda DENTRO de su propia celda. Si no, el rótulo se
 *      dibuja fuera de su región y el mapa miente.
 *   3. La prueba de impacto devuelve la zona correcta. Es lo que
 *      convierte el mapa en control.
 */
class VoronoiTest {

    /** El arreglo aprobado. x/y ya normalizados: los colocó el gestor. */
    private val sitios = listOf(
        Voronoi.Sitio("Centro", 0.50, 0.50),
        Voronoi.Sitio("Mainero", 0.44, 0.34),
        Voronoi.Sitio("Libertad", 0.32, 0.62),
        Voronoi.Sitio("Obrera", 0.36, 0.75),
        Voronoi.Sitio("Adelitas", 0.55, 0.82),
        Voronoi.Sitio("Horacio Terán", 0.66, 0.24),
        Voronoi.Sitio("Norberto Treviño", 0.52, 0.14),
        Voronoi.Sitio("Santa Martha", 0.70, 0.55),
        Voronoi.Sitio("Florida", 0.24, 0.44),
        Voronoi.Sitio("México", 0.22, 0.80),
        Voronoi.Sitio("Adolfo López Mateos", 0.34, 0.18),
        Voronoi.Sitio("Asunción Gómez", 0.78, 0.34),
        Voronoi.Sitio("Cuentas Pase", 0.82, 0.68),
        Voronoi.Sitio("Pedro Mendez", 0.16, 0.26),
        Voronoi.Sitio("Florida Norte", 0.62, 0.66),
    )

    private val delta = 1e-9

    @Test
    fun `las celdas reparten el plano completo, sin huecos ni solapes`() {
        val suma = Voronoi.celdas(sitios).sumOf { Voronoi.area(it.poligono) }
        assertEquals("las áreas deben sumar exactamente 1", 1.0, suma, 1e-9)
    }

    @Test
    fun `cada zona queda dentro de su propia celda`() {
        for (c in Voronoi.celdas(sitios)) {
            assertTrue(
                "${c.clave}: su punto queda fuera de su celda",
                Voronoi.dentro(c.sitio, c.poligono),
            )
        }
    }

    @Test
    fun `el reparto coincide con el espejo, area por area`() {
        // clave · lados · área. Del espejo, no de memoria.
        val esperado = listOf(
            Triple("Centro", 8, 0.042130242),
            Triple("Mainero", 5, 0.039456895),
            Triple("Libertad", 4, 0.041815761),
            Triple("Obrera", 6, 0.039562858),
            Triple("Adelitas", 4, 0.083999799),
            Triple("Horacio Terán", 5, 0.073552972),
            Triple("Norberto Treviño", 4, 0.053163833),
            Triple("Santa Martha", 4, 0.038613245),
            Triple("Florida", 7, 0.071159736),
            Triple("México", 5, 0.110402196),
            Triple("Adolfo López Mateos", 5, 0.058007511),
            Triple("Asunción Gómez", 6, 0.105898638),
            Triple("Cuentas Pase", 6, 0.120534911),
            Triple("Pedro Mendez", 4, 0.087233333),
            Triple("Florida Norte", 5, 0.034468069),
        )
        val celdas = Voronoi.celdas(sitios)
        assertEquals(esperado.size, celdas.size)
        for (i in esperado.indices) {
            val (clave, lados, area) = esperado[i]
            assertEquals("orden de las celdas", clave, celdas[i].clave)
            assertEquals("$clave: número de lados", lados, celdas[i].poligono.size)
            assertEquals("$clave: área", area, Voronoi.area(celdas[i].poligono), 1e-9)
        }
    }

    @Test
    fun `la geometria exacta de una celda no cambia`() {
        // Centro tiene ocho lados: es la celda rodeada por más vecinas y
        // la que primero delataría un recorte mal hecho.
        val centro = Voronoi.celdas(sitios).first { it.clave == "Centro" }
        val esperado = listOf(
            0.470076 to 0.647443,
            0.467234 to 0.645851,
            0.364857 to 0.492286,
            0.373158 to 0.456316,
            0.588835 to 0.375437,
            0.628475 to 0.399831,
            0.630435 to 0.403261,
            0.592308 to 0.555769,
        )
        assertEquals(esperado.size, centro.poligono.size)
        for (i in esperado.indices) {
            assertEquals("vértice $i x", esperado[i].first, centro.poligono[i].x, 1e-6)
            assertEquals("vértice $i y", esperado[i].second, centro.poligono[i].y, 1e-6)
        }
    }

    @Test
    fun `la prueba de impacto devuelve la zona correcta`() {
        val celdas = Voronoi.celdas(sitios)
        val casos = listOf(
            Triple(0.50, 0.50, "Centro"),
            Triple(0.10, 0.10, "Pedro Mendez"),
            Triple(0.90, 0.90, "Cuentas Pase"),
            Triple(0.50, 0.05, "Norberto Treviño"),
            Triple(0.99, 0.50, "Cuentas Pase"),
        )
        for ((x, y, esperada) in casos) {
            val c = Voronoi.celdaEn(Voronoi.Punto(x, y), celdas)
            assertNotNull("($x, $y) no cayó en ninguna zona", c)
            assertEquals("($x, $y)", esperada, c!!.clave)
        }
    }

    @Test
    fun `el rotulo va al centro de la celda, no al sitio`() {
        // En una celda alargada el sitio queda pegado a un borde. El
        // centro tiene que caer dentro de la propia silueta o el nombre
        // se dibujaría encima de la zona vecina.
        for (c in Voronoi.celdas(sitios)) {
            assertTrue(
                "${c.clave}: el centro de la celda cae fuera de ella",
                Voronoi.dentro(c.centro, c.poligono),
            )
        }
    }

    @Test
    fun `una sola zona se queda con el mapa entero`() {
        val c = Voronoi.celdas(listOf(Voronoi.Sitio("Única", 0.5, 0.5)))
        assertEquals(1, c.size)
        assertEquals(1.0, Voronoi.area(c[0].poligono), delta)
    }

    @Test
    fun `sin zonas no truena`() {
        assertTrue(Voronoi.celdas(emptyList()).isEmpty())
        assertTrue(Voronoi.normalizar(emptyList()).isEmpty())
        assertTrue(Voronoi.proyectar(emptyList()).isEmpty())
    }

    @Test
    fun `dos zonas en el mismo punto no dejan el mapa vacio`() {
        // Puede pasar geocodificando: dos colonias que Nominatim
        // resuelve al mismo sitio. Sin la guardia, las dos se recortarían
        // entre sí hasta quedar sin celda y el mapa saldría en blanco.
        val c = Voronoi.celdas(listOf(
            Voronoi.Sitio("A", 0.5, 0.5),
            Voronoi.Sitio("B", 0.5, 0.5),
            Voronoi.Sitio("C", 0.2, 0.2),
        ))
        assertEquals(3, c.size)
        for (x in c) assertTrue("${x.clave} quedó sin celda", x.poligono.size >= 3)
    }

    @Test
    fun `normalizar mete todo en la caja con margen`() {
        val n = Voronoi.normalizar(sitios, 0.12)
        for (s in n) {
            assertTrue("${s.clave} fuera de la caja", s.x in 0.0..1.0 && s.y in 0.0..1.0)
        }
    }
}
