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

    /** v482 · El plan del día y marcar uno por uno. */
    @Test fun losTextosDelPlan() {
        assertEquals("Lugar 1 de 8", MapaRuta.lugar(1, 8))
        assertEquals("Último lugar", MapaRuta.lugar(1, 1))
        assertEquals("Lugar 2", MapaRuta.etiquetaLugar(2))
        assertEquals("Ya los gestioné", MapaRuta.botonGestione(9, 9))
        assertEquals("Ya los gestioné (8 de 9)", MapaRuta.botonGestione(8, 9))
        assertEquals("Dejar este lugar", MapaRuta.botonGestione(0, 9))
        assertEquals("8 gestionados", MapaRuta.avisoGestione(8, 0))
        assertEquals("1 gestionado · 1 se queda", MapaRuta.avisoGestione(1, 1))
        assertEquals("7 gestionados · 2 se quedan", MapaRuta.avisoGestione(7, 2))
        assertEquals("Lo dejaste para el final", MapaRuta.avisoGestione(0, 3))
        assertEquals("Parada 5, Ana: cuenta como gestionado. Toca para dejarlo pendiente.", MapaRuta.leerMarca("5", "Ana", false))
        assertEquals("Parada 5, Ana: se queda pendiente. Toca para contarlo como gestionado.", MapaRuta.leerMarca("5", "Ana", true))
        val textos = listOf(MapaRuta.lugar(3, 8), MapaRuta.lugar(8, 8), MapaRuta.etiquetaLugar(3), MapaRuta.LISTO,
            MapaRuta.SE_QUEDA, MapaRuta.botonGestione(0, 1), MapaRuta.avisoGestione(0, 0), MapaRuta.avisoGestione(0, 1))
        for (t in textos) assertTrue("vacío: «$t»", t.isNotBlank())
    }

    /** v484 · Los gestionados ya no salen en el mapa; solo del mapa (PLAN-GALA §40). */
    @Test fun losGestionadosNoSalen() {
        fun parada(id: String, orden: Int) =
            HoyGala.Parada(id, orden.toString(), "Parada $id", "01-01-$id", "Centro · 40 días", "$500", true, "pago requerido")
        val casa = mapOf<String, Any?>("domLat" to 23.733, "domLng" to -99.164)
        // a, b y c con punto; d sin punto; b trae dos paradas (un solo cliente).
        val paradas = listOf(parada("a", 1), parada("b", 2), parada("c", 3), parada("d", 4), parada("b", 5))
        val crudos = mapOf("a" to casa, "b" to casa, "c" to casa, "d" to mapOf<String, Any?>("domLat" to 0.0))
        val gest = setOf("b", "d", "x")
        val con = MapaRuta.enMapa(paradas, crudos, gest, ocultar = true)
        assertEquals(listOf("1", "3"), con.paradas.map { it.orden })
        assertEquals(1, con.gestionados)      // b una vez, con sus dos paradas; d no tiene punto y x no es de hoy
        assertEquals(1, con.sinUbicacion)     // d, como antes
        // Con el interruptor apagado, la v482: salen todas las que tienen punto.
        val sin = MapaRuta.enMapa(paradas, crudos, gest, ocultar = false)
        assertEquals(listOf("1", "2", "3", "5"), sin.paradas.map { it.orden })
        assertEquals(0, sin.gestionados)
        assertEquals(1, sin.sinUbicacion)
        // Todas las que tienen punto, gestionadas: no queda ninguna por dibujar.
        val todas = MapaRuta.enMapa(paradas, crudos, setOf("a", "b", "c"), ocultar = true)
        assertTrue(todas.paradas.isEmpty())
        assertEquals(3, todas.gestionados)
        assertEquals(1, todas.sinUbicacion)
        // Sin gestionados, no cambia nada.
        assertEquals(4, MapaRuta.enMapa(paradas, crudos, emptySet(), ocultar = true).paradas.size)
    }

    @Test fun losTextosDeLosQueNoSalen() {
        assertNull(MapaRuta.noSalen(0, 0))
        assertEquals("2 paradas sin ubicación", MapaRuta.noSalen(0, 2))
        assertEquals("1 gestionado ya no sale", MapaRuta.noSalen(1, 0))
        assertEquals("8 gestionados ya no salen", MapaRuta.noSalen(8, 0))
        assertEquals("8 gestionados · 2 sin ubicación", MapaRuta.noSalen(8, 2))
        assertEquals("1 gestionado · 1 sin ubicación", MapaRuta.noSalen(1, 1))
        assertEquals("2 paradas sin ubicación. Toca para verlas en la lista.", MapaRuta.leerNoSalen(0, 2))
        assertEquals("8 gestionados ya no salen en el mapa; 2 paradas sin ubicación. Toca para ver la lista.",
            MapaRuta.leerNoSalen(8, 2))
        assertEquals("1 gestionado ya no sale en el mapa. Toca para ver la lista.", MapaRuta.leerNoSalen(1, 0))
        val textos = listOf(MapaRuta.leerNoSalen(0, 0), MapaRuta.todasGestionadas(), MapaRuta.noSalen(3, 0)!!, MapaRuta.noSalen(3, 4)!!)
        for (t in textos) assertTrue("vacío: «$t»", t.isNotBlank())
    }

    /** v486 · Con los 150 m, «orilla» debajo de la distancia a los de más de 135 m (PLAN-GALA §42). */
    @Test fun laOrillaConLosCientoCincuenta() {
        assertEquals("a 142 m\norilla", MapaRuta.aMetrosConOrilla(142.3))
        assertEquals("a 149 m\norilla", MapaRuta.aMetrosConOrilla(149.4))
        assertEquals("a 135 m", MapaRuta.aMetrosConOrilla(135.0))
        assertEquals("a 80 m", MapaRuta.aMetrosConOrilla(80.4))
    }

    /** v485 · «Ya lo gestioné» en la tarjeta de la parada (PLAN-GALA §41). */
    @Test fun losTextosDeUnoEnUno() {
        assertEquals("Ya lo gestioné", MapaRuta.YA_LO_GESTIONE)
        assertEquals("Ya lo gestioné: parada 7, Ana Ruiz. Deja de salir en el mapa.",
            MapaRuta.leerYaLoGestione("7", "Ana Ruiz", ocultar = true))
        assertEquals("Ya lo gestioné: parada 7, Ana Ruiz. Sale de la cuenta de «Dónde pararme».",
            MapaRuta.leerYaLoGestione("7", "Ana Ruiz", ocultar = false))
        assertEquals("Parada 7 · gestionado", MapaRuta.avisoUno("7"))
        val textos = listOf(MapaRuta.YA_LO_GESTIONE, MapaRuta.leerYaLoGestione("", "", true), MapaRuta.avisoUno(""))
        for (t in textos) assertTrue("vacío: «$t»", t.isNotBlank())
    }

    /** v488 · Qué lugar se tocó en «Dónde pararme»: su etiqueta, su área o el número de un cliente (PLAN-GALA §44). */
    @Test fun lugarTocado() {
        fun lugar(vararg ids: String) = PuntosDeGestion.Area(ids.toList(), 23.733, -99.164, emptyList(), emptyMap())
        val a = lugar("a1", "a2")
        val b = lugar("b1")
        val lugares = listOf(a, b)
        assertEquals(1, MapaRuta.lugarTocado(lugares, MapaRuta.marcaLugar(b)))
        assertEquals(0, MapaRuta.lugarTocado(lugares, MapaRuta.marcaLugar(a)))
        assertEquals(1, MapaRuta.lugarTocado(lugares, "b1"))
        assertEquals(0, MapaRuta.lugarTocado(lugares, "a2"))
        // La marca de un lugar que ya no está (otros clientes), «Párate aquí», un cliente sin lugar o nada: ninguno.
        assertEquals(-1, MapaRuta.lugarTocado(lugares, MapaRuta.marcaLugar(lugar("a1"))))
        assertEquals(-1, MapaRuta.lugarTocado(lugares, "·área·"))
        assertEquals(-1, MapaRuta.lugarTocado(lugares, "z9"))
        assertEquals(-1, MapaRuta.lugarTocado(lugares, null))
        assertEquals(-1, MapaRuta.lugarTocado(lugares, ""))
        assertEquals(-1, MapaRuta.lugarTocado(emptyList(), "a1"))
        // Lo que lee TalkBack en la etiqueta.
        assertEquals("Lugar 3 · 2 clientes. Tócalo para ir ahí primero.", MapaRuta.leerLugar(3, 2))
        assertEquals("Lugar 2 · 1 cliente. Tócalo para ir ahí primero.", MapaRuta.leerLugar(2, 1))
    }
}
