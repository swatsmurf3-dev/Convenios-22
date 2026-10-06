package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

/** IntroRondaTest — el guion de «La ronda» (v448). */
class IntroRondaTest {

    @Test fun laCompletaSoloLaPrimeraVezDelDia() {
        assertSame(IntroRonda.COMPLETA, IntroRonda.cual(null, "6/10/2026"))
        assertSame(IntroRonda.COMPLETA, IntroRonda.cual("5/10/2026", "6/10/2026"))
        assertSame(IntroRonda.CORTA, IntroRonda.cual("6/10/2026", "6/10/2026"))
    }

    @Test fun losTiemposDelGuion() {
        val g = IntroRonda.COMPLETA
        assertEquals(2800L, g.total)
        assertEquals(800L, IntroRonda.CORTA.total)
        // El último pago termina de encajar antes del cierre (o justo en él).
        assertTrue(g.pago(11) + g.caida <= g.cierre + 1)
        assertTrue(g.cierre < g.palomita && g.palomita < g.nombre && g.nombre < g.vuelo && g.vuelo < g.total)
        assertEquals(g.pago(11), g.pago(40))
    }

    @Test fun laCortaCabeEnSuTiempo() {
        val g = IntroRonda.CORTA
        assertTrue(g.pago(11) + g.caida <= g.cierre + 1)
        assertTrue(g.vuelo < g.total)
        assertEquals(-1L, g.nombre)
    }
}
