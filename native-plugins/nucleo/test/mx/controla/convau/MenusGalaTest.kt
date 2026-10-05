package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * MenusGalaTest — Mensajes y Herramientas en Gala (v436): el horario de
 * contacto en sus bordes, el avance del Centro de envío (con y sin cola,
 * claves número y texto como JS), el que sigue, las cifras del gestor y
 * los textos.
 */
class MenusGalaTest {

    private val zona: TimeZone = TimeZone.getTimeZone("America/Monterrey")

    private fun ms(h: Int, m: Int): Long = Calendar.getInstance(zona).apply {
        clear(); set(2026, Calendar.OCTOBER, 5, h, m, 0)
    }.timeInMillis

    @Test fun elHorarioDeContacto() {
        assertEquals(MenusGala.Horario("11:20 · en horario", true, "Son las 11:20, dentro del horario permitido de 8:00 a 21:00"),
            MenusGala.horario(ms(11, 20), zona))
        assertFalse(MenusGala.horario(ms(7, 59), zona).dentro)
        assertTrue(MenusGala.horario(ms(8, 0), zona).dentro)
        assertTrue(MenusGala.horario(ms(20, 59), zona).dentro)
        assertFalse(MenusGala.horario(ms(21, 0), zona).dentro)
        assertEquals("21:00 · fuera de horario", MenusGala.horario(ms(21, 0), zona).texto)
        assertEquals("8:05 · en horario", MenusGala.horario(ms(8, 5), zona).texto)
        assertEquals("Son las 0:30, fuera del horario permitido de 8:00 a 21:00", MenusGala.horario(ms(0, 30), zona).descripcion)
    }

    @Test fun elAvanceDelCentroDeEnvio() {
        val a = MenusGala.avance("{\"orden\":[\"-A\",\"-B\",\"-C\",\"-D\"],\"enviados\":[\"-B\",\"-A\"],\"mensajes\":{}}")!!
        assertEquals(4, a.total)
        assertEquals(2, a.enviados)
        assertEquals(2, a.porEnviar)
        assertEquals("-C", a.siguiente)
        assertEquals(listOf(true, true, false, false), a.marcas)
        assertFalse(a.listo)
        assertEquals("2 enviados" to "2 pendientes", MenusGala.pieAvance(a))
        assertEquals("Seguir enviando", MenusGala.botonEnvio(a))
        assertEquals("por enviar", MenusGala.porEnviar(a))
        assertEquals(2, MenusGala.cifraEnvio(a))
    }

    @Test fun sinColaNoHayAvance() {
        assertNull(MenusGala.avance(null))
        assertNull(MenusGala.avance(""))
        assertNull(MenusGala.avance("no es json"))
        assertNull(MenusGala.avance("{\"orden\":[],\"enviados\":[]}"))
        assertNull(MenusGala.avance("{\"enviados\":[\"-A\"]}"))
        assertEquals("Empezar", MenusGala.botonEnvio(null))
    }

    @Test fun terminadoYClavesComoJs() {
        val listo = MenusGala.avance("{\"orden\":[\"-A\",\"-B\"],\"enviados\":[\"-A\",\"-B\",\"-Z\"]}")!!
        assertTrue(listo.listo)
        assertNull(listo.siguiente)
        assertEquals("Ver lo enviado", MenusGala.botonEnvio(listo))
        assertEquals("enviados hoy", MenusGala.porEnviar(listo))
        assertEquals(2, MenusGala.cifraEnvio(listo))
        // Una clave número no es la clave texto (igualdad estricta de JS).
        val raro = MenusGala.avance("{\"orden\":[1,\"1\"],\"enviados\":[\"1\"]}")!!
        assertEquals(listOf(false, true), raro.marcas)
        assertEquals("1", raro.siguiente)
        assertEquals("1 enviado" to "1 pendiente", MenusGala.pieAvance(raro))
    }

    @Test fun lasCifrasDelGestor() {
        assertEquals(listOf("340" to "clientes", "13" to "zonas", "18" to "para hoy"), MenusGala.cifrasGestor(340, 13, 18))
        assertEquals(listOf("1" to "cliente", "1" to "zona", "0" to "para hoy"), MenusGala.cifrasGestor(1, 1, 0))
        assertEquals("1,204", MenusGala.cifrasGestor(1204, 0, 0)[0].first)
    }

    @Test fun losTextos() {
        assertEquals("Cartera de Angel", MenusGala.carteraDe(" Angel "))
        assertEquals("Cartera sin gestor elegido", MenusGala.carteraDe(null))
        assertEquals("Mensajes", MenusGala.titulo(true))
        assertEquals("Herramientas", MenusGala.titulo(false))
    }
}
