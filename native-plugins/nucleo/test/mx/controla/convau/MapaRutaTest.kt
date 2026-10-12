package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * MapaRutaTest — el mapa de la ruta del banco (v470): quién lo ve, qué
 * punto vale, qué punto usa cada cosa, el enlace y los textos.
 */
class MapaRutaTest {

    @Test fun quienLoVe() {
        assertTrue(MapaRuta.permitido("angel"))
        assertTrue(MapaRuta.permitido(" Angel "))
        assertTrue(MapaRuta.permitido("angeldos"))
        assertFalse(MapaRuta.permitido("garcia"))
        assertFalse(MapaRuta.permitido(""))
        assertFalse(MapaRuta.permitido(null))
    }

    @Test fun queUnPuntoVale() {
        assertNotNull(MapaRuta.punto(23.733, -99.164))
        assertNotNull(MapaRuta.punto("23.733", " -99.164 "))
        assertNotNull(MapaRuta.punto(23L, -99L))
        assertNull(MapaRuta.punto(0.0, 0.0))                 // nunca 0.0 (CLAUDE.md §10)
        assertNull(MapaRuta.punto(23.733, 0))
        assertNull(MapaRuta.punto(Double.NaN, -99.164))
        assertNull(MapaRuta.punto(19.43, -99.13))             // Ciudad de México: fuera de Tamaulipas
        assertNull(MapaRuta.punto("abc", -99.164))
        assertNull(MapaRuta.punto(null, -99.164))
        assertNull(MapaRuta.punto(23.733, mapOf("x" to 1)))
    }

    @Test fun quePuntoUsaCadaCosa() {
        val gestor = mapOf<String, Any?>("domLat" to 23.7331, "domLng" to -99.1641, "latBanco" to 23.7340, "lngBanco" to -99.1650)
        // La casa: el del gestor; los 150 m: el del banco.
        assertEquals(23.7331, MapaRuta.casa(gestor)!!.lat, 1e-9)
        assertEquals(23.7340, MapaRuta.banco(gestor)!!.lat, 1e-9)
        // Sin el del gestor (o con uno malo), la casa es el del banco.
        val soloBanco = mapOf<String, Any?>("domLat" to 0.0, "domLng" to 0.0, "latBanco" to "23.7340", "lngBanco" to "-99.1650")
        assertEquals(23.7340, MapaRuta.casa(soloBanco)!!.lat, 1e-9)
        // Sin el del banco no hay punto para los 150 m, aunque haya casa.
        assertNull(MapaRuta.banco(mapOf("domLat" to 23.7331, "domLng" to -99.1641)))
        assertNull(MapaRuta.casa(emptyMap()))
        assertNull(MapaRuta.casa(null))
    }

    @Test fun comoLlegar() {
        assertEquals(
            "https://www.google.com/maps/dir/?api=1&destination=23.733000,-99.164000&travelmode=driving",
            MapaRuta.comoLlegar(MapaRuta.Punto(23.733, -99.164))
        )
    }

    @Test fun losTextos() {
        assertNull(MapaRuta.sinUbicacion(0))
        assertEquals("1 parada sin ubicación", MapaRuta.sinUbicacion(1))
        assertEquals("3 paradas sin ubicación", MapaRuta.sinUbicacion(3))
        assertNull(MapaRuta.sinPuntoBanco(0))
        assertEquals("2 clientes sin el punto del banco: no entran en la cuenta", MapaRuta.sinPuntoBanco(2))
        assertEquals("1 cliente", MapaRuta.tituloArea(1))
        assertEquals("5 clientes", MapaRuta.tituloArea(5))
        assertEquals("a 80 m", MapaRuta.aMetros(79.6))
        assertEquals("5 gestionados", MapaRuta.gestionados(5))
        assertEquals("El mapa no abrió (mapa · sin respuesta).", MapaRuta.falloMapa("mapa", "sin respuesta"))
        // Ninguno vacío (CLAUDE.md §8).
        for (t in listOf(MapaRuta.ninguna(1), MapaRuta.ninguna(25), MapaRuta.textoArea(1), MapaRuta.textoArea(4),
                MapaRuta.terminado(), MapaRuta.faltaLlave(), MapaRuta.sinServicios(2), MapaRuta.sinPermiso(),
                MapaRuta.falloMapa("x", ""))) {
            assertTrue(t.isNotBlank())
        }
    }
}
