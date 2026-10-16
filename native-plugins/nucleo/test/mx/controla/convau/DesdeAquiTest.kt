package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * DesdeAquiTest — «Desde aquí» (v475): el radio, el orden, la más cercana
 * de fuera, sin pendientes, la orilla, la precisión y los textos. Casos
 * inventados.
 */
class DesdeAquiTest {

    private val yoLat = 23.7330
    private val yoLng = -99.1640
    private val m = 6371000.0 * Math.PI / 180

    /** Un cliente a `este` y `norte` metros del gestor. */
    private fun cli(id: String, este: Double, norte: Double = 0.0) = PuntosDeGestion.Cliente(
        id, yoLat + norte / m, yoLng + este / (m * Math.cos(Math.toRadians(yoLat))),
    )

    @Test fun elRadio() {
        val r = DesdeAqui.buscar(listOf(cli("dentro", 149.9), cli("fuera", 0.0, 151.0)), yoLat, yoLng)
        assertEquals(listOf("dentro"), r.dentro.map { it.id })
        assertEquals("fuera", r.masCercano?.id)
        assertEquals(149.9, r.dentro.single().metros, 0.5)
    }

    @Test fun elOrden() {
        // El más cercano primero; a igual distancia (la misma casa), el orden de la ruta.
        val r = DesdeAqui.buscar(listOf(cli("c", 120.0), cli("a", 40.0), cli("b1", 80.0), cli("b2", 80.0)), yoLat, yoLng)
        assertEquals(listOf("a", "b1", "b2", "c"), r.dentro.map { it.id })
        assertNull(r.masCercano)
    }

    @Test fun laMasCercanaDeFuera() {
        val r = DesdeAqui.buscar(listOf(cli("lejos", 900.0), cli("cerca", 0.0, -240.0)), yoLat, yoLng)
        assertTrue(r.dentro.isEmpty())
        assertEquals("cerca", r.masCercano?.id)
        assertEquals(240.0, r.masCercano!!.metros, 0.5)
        assertEquals("Nadie de la ruta a 150 m de ti. La más cercana: parada 7, a 240 m.", DesdeAqui.nadie("7", r.masCercano!!.metros))
        assertEquals("Nadie de la ruta a 150 m de ti. La más cercana: parada 12, a 3.1 km.", DesdeAqui.nadie("12", 3120.0))
    }

    @Test fun sinPendientes() {
        val r = DesdeAqui.buscar(emptyList(), yoLat, yoLng)
        assertTrue(r.dentro.isEmpty())
        assertNull(r.masCercano)
    }

    @Test fun laOrilla() {
        assertFalse(DesdeAqui.orilla(135.0))
        assertTrue(DesdeAqui.orilla(136.0))
        assertEquals("a 120 m", DesdeAqui.distancia(120.0))
        assertEquals("a 142 m · orilla", DesdeAqui.distancia(142.4))
    }

    @Test fun laPrecision() {
        assertNull(DesdeAqui.precision(null))
        assertNull(DesdeAqui.precision(30.0))
        assertEquals("Tu ubicación tiene ±45 m: en la orilla de los 150 m el banco podría medir distinto.", DesdeAqui.precision(45.2))
    }

    @Test fun losTextos() {
        assertEquals("Nadie desde aquí", DesdeAqui.titulo(0))
        assertEquals("1 cliente desde aquí", DesdeAqui.titulo(1))
        assertEquals("3 clientes desde aquí", DesdeAqui.titulo(3))
        for (t in listOf(DesdeAqui.boton(), DesdeAqui.texto(), DesdeAqui.buscando(), DesdeAqui.sinUbicacion())) {
            assertTrue(t.isNotBlank())
        }
    }
}
