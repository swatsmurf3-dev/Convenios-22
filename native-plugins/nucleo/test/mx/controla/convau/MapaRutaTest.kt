package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * MapaRutaTest — el mapa de la ruta del banco (v470): quién lo ve, qué
 * punto vale, que el punto es el de la casa (v471), el enlace y los textos.
 */
class MapaRutaTest {

    @Test fun quienLoVe() {
        assertTrue(MapaRuta.permitido("angel"))
        assertTrue(MapaRuta.permitido(" Angel "))
        assertTrue(MapaRuta.permitido("angeldos"))
        // v476 · García también; los demás, no.
        assertTrue(MapaRuta.permitido("garcia"))
        assertTrue(MapaRuta.permitido(" Garcia "))
        assertFalse(MapaRuta.permitido("romero"))
        assertFalse(MapaRuta.permitido("camacho"))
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

    @Test fun elPuntoEsElDeLaCasa() {
        // v471: un solo punto, domLat/domLng; lo usan el mapa, «Cómo llegar» y «Dónde pararme».
        val casa = MapaRuta.casa(mapOf("domLat" to 23.7331, "domLng" to -99.1641))!!
        assertEquals(23.7331, casa.lat, 1e-9)
        assertEquals(-99.1641, casa.lng, 1e-9)
        assertEquals(23.7331, MapaRuta.casa(mapOf("domLat" to "23.7331", "domLng" to "-99.1641"))!!.lat, 1e-9)
        // El punto del banco aparte de la v470 ya no se lee: sin casa no hay punto.
        assertNull(MapaRuta.casa(mapOf("latBanco" to 23.7340, "lngBanco" to -99.1650)))
        assertNull(MapaRuta.casa(mapOf("domLat" to 0.0, "domLng" to 0.0, "latBanco" to 23.7340, "lngBanco" to -99.1650)))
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
        assertNull(MapaRuta.fueraDeLaCuenta(0))
        assertEquals("1 cliente sin ubicación: no entra en la cuenta", MapaRuta.fueraDeLaCuenta(1))
        assertEquals("2 clientes sin ubicación: no entran en la cuenta", MapaRuta.fueraDeLaCuenta(2))
        assertEquals("1 cliente", MapaRuta.tituloArea(1))
        assertEquals("5 clientes", MapaRuta.tituloArea(5))
        // v472: la marca del punto y las paradas del área en una línea.
        assertEquals("Párate aquí", MapaRuta.parateAqui())
        assertTrue(MapaRuta.textoArea(9).contains("«Párate aquí»"))
        assertTrue(MapaRuta.textoArea(9).contains("150 m o menos de los 9"))
        assertEquals("Parada 7", MapaRuta.paradasArea(listOf("7")))
        assertEquals("Paradas 5 · 6 · 10", MapaRuta.paradasArea(listOf("5", "6", "10")))
        assertEquals("Ver nombres", MapaRuta.verNombres(false))
        assertEquals("Ocultar nombres", MapaRuta.verNombres(true))
        assertEquals("a 80 m", MapaRuta.aMetros(79.6))
        assertEquals("5 gestionados", MapaRuta.gestionados(5))
        assertEquals("El mapa no abrió (mapa · sin respuesta).", MapaRuta.falloMapa("mapa", "sin respuesta"))
        // Ninguno vacío (CLAUDE.md §8).
        for (t in listOf(MapaRuta.ninguna(1), MapaRuta.ninguna(25), MapaRuta.textoArea(1), MapaRuta.textoArea(4),
                MapaRuta.terminado(), MapaRuta.faltaLlave(), MapaRuta.sinServicios(2), MapaRuta.sinPermiso(),
                MapaRuta.falloMapa("x", ""), MapaRuta.paradasArea(emptyList()))) {
            assertTrue(t.isNotBlank())
        }
    }
}
