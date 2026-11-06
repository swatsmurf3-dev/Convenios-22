package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * ContactoTest — los intentos de contacto y la regla de los 3 días (v455).
 */
class ContactoTest {

    private val zona: TimeZone = TimeZone.getTimeZone("America/Monterrey")
    /** Octubre de 2026: el 5 es lunes. */
    private fun ms(d: Int, h: Int, min: Int = 0, mes: Int = 9): Long = Calendar.getInstance(zona).apply {
        clear(); set(2026, mes, d, h, min, 0)
    }.timeInMillis
    private val E = Contacto.Tipo.ESCRITO
    private val W = Contacto.Tipo.WHATSAPP
    private val V = Contacto.Tipo.VISTA
    private val R = Contacto.Tipo.RECADO

    @Test fun anotarLeerYPurgar() {
        var g = Contacto.anotar(null, "a", E, ms(5, 10, 42))
        g = Contacto.anotar(g, "a", R, ms(3, 17, 10), "Juana Pérez")
        g = Contacto.anotar(g, "b", W, ms(2, 9, 58))
        // El mismo intento en el mismo minuto cuenta una vez.
        g = Contacto.anotar(g, "a", E, ms(5, 10, 42) + 20_000)
        val l = Contacto.leer(g)
        assertEquals(listOf(R, E), l.getValue("a").map { it.tipo })
        assertEquals("Juana Pérez", l.getValue("a")[0].detalle)
        assertEquals(1, l.getValue("b").size)
        // Más de 30 días: se va al anotar otro.
        val g2 = Contacto.anotar(g, "c", V, ms(6, 9, 0, mes = 10))
        val l2 = Contacto.leer(g2)
        assertFalse(l2.containsKey("a"))
        assertFalse(l2.containsKey("b"))
        assertEquals(1, l2.getValue("c").size)
        // Un texto roto no truena.
        assertTrue(Contacto.leer("{roto").isEmpty())
        assertTrue(Contacto.leer(null).isEmpty())
    }

    @Test fun reglaDeLosTresDias() {
        val escritoLunes = listOf(Contacto.Intento(E, ms(5, 10, 42)))
        assertFalse(Contacto.puedeContactar(escritoLunes, ms(7, 20, 0), zona))
        assertTrue(Contacto.puedeContactar(escritoLunes, ms(8, 8, 0), zona))
        assertEquals("Puedes volver a escribirle el jueves 8", Contacto.cuandoEscribir(escritoLunes, ms(6, 11, 0), zona))
        assertEquals("Puedes volver a escribirle mañana", Contacto.cuandoEscribir(escritoLunes, ms(7, 11, 0), zona))
        assertEquals("Ya puedes escribirle", Contacto.cuandoEscribir(escritoLunes, ms(8, 9, 0), zona))
        // Sin intentos: ya.
        assertTrue(Contacto.puedeContactar(emptyList(), ms(6, 9, 0), zona))
        assertEquals("Ya puedes escribirle", Contacto.cuandoEscribir(emptyList(), ms(6, 9, 0), zona))
        // La vista no lo pone a descansar; un WhatsApp abierto y un recado sí.
        assertTrue(Contacto.puedeContactar(listOf(Contacto.Intento(V, ms(6, 9, 0))), ms(6, 10, 0), zona))
        assertFalse(Contacto.puedeContactar(listOf(Contacto.Intento(W, ms(6, 9, 0))), ms(7, 10, 0), zona))
        assertFalse(Contacto.puedeContactar(listOf(Contacto.Intento(R, ms(6, 9, 0))), ms(7, 10, 0), zona))
    }

    @Test fun deHoyContactadoYRevisado() {
        val ahora = ms(6, 12, 0)
        val l = listOf(Contacto.Intento(E, ms(5, 10, 0)), Contacto.Intento(V, ms(6, 9, 30)))
        assertFalse(Contacto.contactadoHoy(l, ahora, zona))
        assertTrue(Contacto.revisadoHoy(l, ahora, zona))
        assertTrue(Contacto.contactadoHoy(l + Contacto.Intento(E, ms(6, 11, 0)), ahora, zona))
        assertFalse(Contacto.revisadoHoy(listOf(Contacto.Intento(E, ms(5, 10, 0))), ahora, zona))
    }

    @Test fun unirConLaMemoria() {
        val guardados = listOf(Contacto.Intento(E, ms(5, 10, 42)))
        // El de la memoria a 1 minuto es el mismo; el del 28 es de antes.
        val u = Contacto.unir(guardados, listOf(ms(5, 10, 43), ms(28, 17, 15, mes = 8)))
        assertEquals(2, u.size)
        assertEquals(ms(28, 17, 15, mes = 8), u.first().ms)
    }

    @Test fun memoriaYCentro() {
        val mem = "[{\"quien\":\"gestor\",\"texto\":\"Hola\",\"fecha\":" + ms(5, 10, 42) + "}," +
            "{\"quien\":\"cliente\",\"texto\":\"Sí\",\"fecha\":" + ms(5, 11, 0) + "}]"
        assertEquals(listOf(ms(5, 10, 42)), Contacto.escritosDeMemoria(mem))
        assertTrue(Contacto.escritosDeMemoria("roto").isEmpty())
        // El Centro: el día 5 ya tiene escrito; el 2 no.
        val u = Contacto.unirCentro(listOf(Contacto.Intento(E, ms(5, 10, 42))), listOf(ms(5, 0, 0), ms(2, 0, 0)), zona)
        assertEquals(2, u.size)
        assertEquals(Contacto.DEL_CENTRO, u.first().detalle)
        assertEquals("Escrito desde el Centro de envío", Contacto.textoIntento(u.first(), zona))
    }

    @Test fun textos() {
        val ahora = ms(6, 12, 0)
        assertEquals("Sin intentos", Contacto.ultimoIntentoTexto(emptyList(), ahora, zona))
        assertEquals("Último intento: miércoles 30 (hace 6 días)",
            Contacto.ultimoIntentoTexto(listOf(Contacto.Intento(E, ms(30, 10, 0, mes = 8))), ahora, zona))
        assertEquals("Último intento: ayer", Contacto.ultimoIntentoTexto(listOf(Contacto.Intento(W, ms(5, 10, 0))), ahora, zona))
        assertEquals("hoy", Contacto.dia(ms(6, 8, 0), ahora, zona))
        assertEquals("ayer", Contacto.dia(ms(5, 8, 0), ahora, zona))
        assertEquals("sábado 3", Contacto.dia(ms(3, 8, 0), ahora, zona))
        assertEquals("1/9", Contacto.dia(ms(1, 8, 0, mes = 8), ahora, zona))
        assertEquals("lun 5", Contacto.diaCorto(ms(5, 8, 0), zona))
        assertEquals("Este mes: 2 mensajes · 1 recado", Contacto.esteMes(listOf(
            Contacto.Intento(E, ms(5, 10, 0)), Contacto.Intento(E, ms(2, 10, 0)), Contacto.Intento(R, ms(3, 10, 0), "Juana"),
            Contacto.Intento(E, ms(28, 10, 0, mes = 8)), Contacto.Intento(V, ms(6, 9, 0)),
        ), ahora, zona))
        assertNull(Contacto.esteMes(listOf(Contacto.Intento(V, ms(6, 9, 0))), ahora, zona))
    }

    @Test fun historialDeLaFicha() {
        val h = Contacto.historial(listOf(
            Contacto.Intento(V, ms(24, 12, 30, mes = 8)),
            Contacto.Intento(E, ms(28, 17, 15, mes = 8)),
            Contacto.Intento(W, ms(2, 9, 58)),
            Contacto.Intento(R, ms(3, 17, 10), "Juana Pérez"),
            // El lunes: abrió WhatsApp, le escribió y vio su ficha: sale el escrito.
            Contacto.Intento(W, ms(5, 10, 40)),
            Contacto.Intento(E, ms(5, 10, 42)),
            Contacto.Intento(V, ms(5, 11, 0)),
        ), zona)
        assertEquals(listOf(
            Contacto.Renglon("lun 5", "Escrito 10:42", E),
            Contacto.Renglon("sáb 3", "Recado a su referencia · Juana Pérez", R),
            Contacto.Renglon("vie 2", "WhatsApp 9:58 · sin mensaje", W),
            Contacto.Renglon("lun 28", "Escrito 17:15", E),
            Contacto.Renglon("jue 24", "Vista 12:30", V),
        ), h)
    }

    /**
     * v498 · El botón verde de WhatsApp anota un ESCRITO con detalle
     * DE_WHATSAPP: cuenta como contactado, pone a descansar 3 días, entra al
     * «Este mes» y en el historial dice «Escrito en WhatsApp».
     */
    @Test fun elEscritoDelBotonVerdeCuentaComoEscrito() {
        val w = Contacto.Intento(E, ms(5, 10, 42), Contacto.DE_WHATSAPP)
        assertEquals("Escrito en WhatsApp 10:42", Contacto.textoIntento(w, zona))
        assertTrue(Contacto.contactadoHoy(listOf(w), ms(5, 18), zona))
        assertFalse(Contacto.puedeContactar(listOf(w), ms(7, 18), zona))
        assertTrue(Contacto.puedeContactar(listOf(w), ms(8, 8), zona))
        assertEquals("Este mes: 1 mensaje", Contacto.esteMes(listOf(w), ms(5, 18), zona))
        assertEquals(listOf(Contacto.Renglon("lun 5", "Escrito en WhatsApp 10:42", E)), Contacto.historial(listOf(w), zona))
        // Se guarda y se lee con su detalle.
        val l = Contacto.leer(Contacto.anotar(null, "a", E, ms(5, 10, 42), Contacto.DE_WHATSAPP))
        assertEquals(Contacto.DE_WHATSAPP, l.getValue("a").single().detalle)
        // Los otros escritos no cambian.
        assertEquals("Escrito 10:42", Contacto.textoIntento(Contacto.Intento(E, ms(5, 10, 42)), zona))
        assertEquals("WhatsApp 10:42 · sin mensaje", Contacto.textoIntento(Contacto.Intento(W, ms(5, 10, 42)), zona))
    }
}
