package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/** OfertaRapidaTest — la oferta de PAX con solo el monto (v450). */
class OfertaRapidaTest {

    private val zona: TimeZone = TimeZone.getTimeZone("America/Monterrey")
    private fun ms(d: Int, h: Int = 10): Long = Calendar.getInstance(zona).apply { clear(); set(2026, 9, d, h, 0, 0) }.timeInMillis

    @Test fun laFraseConElMonto() {
        assertEquals("Hoy regulariza con $1,250 y con eso cubre tu atraso al día de hoy y tu próximo pago semanal también queda cubierto.",
            OfertaRapida.frase("1250"))
        assertEquals("$980", OfertaRapida.monto(" $ 980 "))
        assertNull(OfertaRapida.frase(""))
        assertNull(OfertaRapida.frase("000"))
        assertNull(OfertaRapida.frase(null))
    }

    @Test fun elMontoDeVuelta() {
        assertEquals("1250", OfertaRapida.montoDe(OfertaRapida.frase("1250")))
        assertEquals("980", OfertaRapida.montoDe(OfertaRapida.frase("980")))
        // Otra oferta escrita a mano no es la frase: no se toca.
        assertNull(OfertaRapida.montoDe("Descuento del 30% si liquida hoy con $4,000"))
        assertNull(OfertaRapida.montoDe(""))
    }

    @Test fun seRecuerdaSieteDias() {
        var g = OfertaRapida.anotar(null, "a", "980", ms(5))
        g = OfertaRapida.anotar(g, "b", "1,250", ms(6))
        assertEquals(OfertaRapida.Recordada("980", ms(5)), OfertaRapida.vigente(g, "a", ms(6)))
        assertEquals("1250", OfertaRapida.vigente(g, "b", ms(6))?.monto)
        assertNull(OfertaRapida.vigente(g, "a", ms(12, 11)))
        assertNull(OfertaRapida.vigente(g, "x", ms(6)))
        // Vaciar el monto = ya no tiene.
        g = OfertaRapida.anotar(g, "a", "", ms(6))
        assertNull(OfertaRapida.vigente(g, "a", ms(6)))
        // Al escribir se tiran las viejas.
        val viejo = OfertaRapida.anotar(g, "c", "500", ms(20))
        assertTrue(OfertaRapida.leer(viejo).keys == setOf("c"))
        assertTrue(OfertaRapida.leer("{roto").isEmpty())
    }

    @Test fun deCuandoEs() {
        assertEquals("la de hoy", OfertaRapida.etiqueta(ms(6, 9), ms(6, 18), zona))
        assertEquals("la de ayer, lunes 5", OfertaRapida.etiqueta(ms(5), ms(6), zona))
        assertEquals("la del jueves 1", OfertaRapida.etiqueta(ms(1), ms(6), zona))
    }
}
