package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * ZonasPrecisasTest — las zonas en el mapa (v474): la mediatriz entre dos
 * zonas, la zona de un punto, el radio de la celda, qué lados son raya, la
 * isla, la zona lejana, qué clientes entran y el vacío. Casos inventados.
 */
class ZonasPrecisasTest {

    private val lat0 = 23.7330
    private val lng0 = -99.1640
    private val m = 6371000.0 * Math.PI / 180

    private fun lat(norte: Double) = lat0 + norte / m
    private fun lng(este: Double) = lng0 + este / (m * Math.cos(Math.toRadians(lat0)))
    private fun cli(id: String, zona: String, este: Double, norte: Double) = ZonasPrecisas.Cliente(id, zona, lat(norte), lng(este))

    @Test fun laMediatrizEntreDosZonas() {
        val mapa = ZonasPrecisas.armar(listOf(cli("a", "Centro", 0.0, 0.0), cli("b", "Mainero", 200.0, 0.0)))
        // El punto es de la zona de su cliente más cercano: la raya va a la mitad, a 100 m.
        assertEquals("Centro", ZonasPrecisas.zonaEn(mapa, lat(0.0), lng(90.0)))
        assertEquals("Mainero", ZonasPrecisas.zonaEn(mapa, lat(0.0), lng(110.0)))
        // A más de 350 m de todos, de nadie.
        assertNull(ZonasPrecisas.zonaEn(mapa, lat(0.0), lng(600.0)))
        assertEquals("Mainero", ZonasPrecisas.zonaEn(mapa, lat(0.0), lng(540.0)))
        // Ningún vértice de la celda de A pasa de la mediatriz.
        val a = mapa.celdas.first { it.clienteId == "a" }
        assertTrue(a.lngs.all { it <= lng(100.0) + 1e-9 })
        // El lado sobre la mediatriz es raya (las zonas son distintas).
        assertTrue(a.borde.indices.any { i -> a.borde[i] && Math.abs(a.lngs[i] - lng(100.0)) < 1e-7 })
    }

    @Test fun laCeldaLlegaHasta350m() {
        val mapa = ZonasPrecisas.armar(listOf(cli("solo", "Centro", 0.0, 0.0)))
        val c = mapa.celdas.single()
        for (i in c.lats.indices) {
            val d = PuntosDeGestion.metros(lat0, lng0, c.lats[i], c.lngs[i])
            assertEquals(ZonasPrecisas.RADIO_M, d, 0.5)
        }
        // Solo, todos sus lados son el borde de afuera.
        assertTrue(c.borde.all { it })
        assertEquals(1, mapa.zonas.single().clientes)
    }

    @Test fun entreLaMismaZonaNoHayRaya() {
        val mapa = ZonasPrecisas.armar(listOf(cli("a", "Centro", 0.0, 0.0), cli("b", "Centro", 200.0, 0.0)))
        val a = mapa.celdas.first { it.clienteId == "a" }
        // El lado sobre la mediatriz con B (misma zona) no es raya; el arco sí.
        val enMediatriz = a.borde.indices.filter { Math.abs(a.lngs[it] - lng(100.0)) < 1e-7 && Math.abs(a.lngs[(it + 1) % a.lngs.size] - lng(100.0)) < 1e-7 }
        assertEquals(1, enMediatriz.size)
        assertFalse(a.borde[enMediatriz[0]])
        assertTrue(a.borde.count { it } >= a.borde.size - 1)
    }

    @Test fun elDeZonaEquivocadaQuedaComoIsla() {
        // Ocho de «Mainero» en anillo y uno de «Centro» en medio: su celda queda rodeada de Mainero.
        val anillo = (0 until 8).map { n ->
            val t = 2 * Math.PI * n / 8
            cli("m$n", "Mainero", 150 * Math.cos(t), 150 * Math.sin(t))
        }
        val mapa = ZonasPrecisas.armar(anillo + cli("isla", "Centro", 0.0, 0.0))
        val isla = mapa.celdas.first { it.clienteId == "isla" }
        // Todos sus lados son raya (con otra zona), y no llega a 350 m: la cercan los vecinos.
        assertTrue(isla.borde.all { it })
        for (i in isla.lats.indices) assertTrue(PuntosDeGestion.metros(lat0, lng0, isla.lats[i], isla.lngs[i]) < 100.0)
        assertEquals("Centro", ZonasPrecisas.zonaEn(mapa, lat(10.0), lng(10.0)))
        assertEquals("Mainero", ZonasPrecisas.zonaEn(mapa, lat(0.0), lng(140.0)))
    }

    @Test fun laZonaLejanaNoEntraEnElEncuadre() {
        val ciudad = (0 until 6).map { cli("c$it", "Centro", it * 100.0, 0.0) } + (0 until 3).map { cli("s$it", "Sur", it * 100.0, -600.0) }
        val jaumave = (0 until 4).map { cli("j$it", "Jaumave", 40000.0 + it * 80.0, -20000.0) }
        val mapa = ZonasPrecisas.armar(ciudad + jaumave)
        val porClave = mapa.zonas.associateBy { it.clave }
        assertTrue(porClave.getValue("Centro").enCiudad)
        assertTrue(porClave.getValue("Sur").enCiudad)
        assertFalse(porClave.getValue("Jaumave").enCiudad)
        // El recuadro de la ciudad no llega a Jaumave, pero sus celdas sí se dibujan.
        assertNotNull(mapa.este)
        assertTrue(mapa.este!! < lng(10000.0))
        assertTrue(mapa.celdas.any { it.zona == "Jaumave" })
        // La etiqueta cae en uno de sus clientes.
        val centro = porClave.getValue("Centro")
        assertTrue(ciudad.any { it.lat == centro.lat && it.lng == centro.lng })
        assertEquals(6, centro.clientes)
    }

    @Test fun quienEntraAlMapa() {
        val crudos = listOf(
            "a" to mapOf<String, Any?>("zona" to "Centro", "domLat" to 23.7331, "domLng" to -99.1641),
            "sinZona" to mapOf<String, Any?>("zona" to "", "domLat" to 23.7332, "domLng" to -99.1642),
            "sinPunto" to mapOf<String, Any?>("zona" to "Centro"),
            "cero" to mapOf<String, Any?>("zona" to "Centro", "domLat" to 0.0, "domLng" to 0.0),
            "texto" to mapOf<String, Any?>("zona" to "Mainero", "domLat" to "23.7340", "domLng" to "-99.1650"),
        )
        val cs = ZonasPrecisas.clientesDe(crudos)
        assertEquals(listOf("a", "texto"), cs.map { it.id })
        assertEquals(listOf("Centro", "Mainero"), cs.map { it.zona })
    }

    @Test fun vacioYRotulos() {
        val mapa = ZonasPrecisas.armar(emptyList())
        assertTrue(mapa.celdas.isEmpty())
        assertNull(mapa.sur)
        assertNull(ZonasPrecisas.zonaEn(mapa, lat0, lng0))
        assertEquals("Fuera de la ciudad", ZonasPrecisas.rotuloFichas(1, 0))
        assertEquals("Sin ubicar en el mapa", ZonasPrecisas.rotuloFichas(0, 2))
        assertEquals("Fuera de la ciudad y sin ubicar", ZonasPrecisas.rotuloFichas(1, 1))
    }

    @Test fun setecientosClientesEnPocoTiempo() {
        // La cartera de Angel: ~700 clientes en la ciudad. Debe salir en mucho menos de un segundo.
        val r = java.util.Random(474)
        val cs = (0 until 700).map { cli("k$it", "Z" + (it % 14), r.nextGaussian() * 2500, r.nextGaussian() * 2500) }
        val t0 = System.nanoTime()
        val mapa = ZonasPrecisas.armar(cs)
        val ms = (System.nanoTime() - t0) / 1_000_000
        assertEquals(700, mapa.celdas.size)
        assertTrue("tardó $ms ms", ms < 2000)
    }
}
