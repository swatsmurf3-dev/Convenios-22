package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

/** IntroRondaTest — el guion de «La ronda» (v448, v449). */
class IntroRondaTest {

    @Test fun completaEnCadaArranque() {
        assertSame(IntroRonda.COMPLETA, IntroRonda.alArrancar())
        assertEquals(4600L, IntroRonda.COMPLETA.total)
    }

    @Test fun cadaParteCabeEnSuTiempo() {
        val g = IntroRonda.COMPLETA
        // El último pago encaja justo cuando el anillo se cierra, no después.
        assertTrue(g.encaja(11) <= g.cierre)
        assertTrue(g.chispa < g.pagos && g.cierre < g.giro && g.giro + g.duracionGiro <= g.palomita + 20)
        assertTrue(g.palomita + g.duracionPalomita <= g.nombre)
        // La última letra termina de caer antes de que la cámara entre.
        assertTrue(g.letra(IntroRonda.NOMBRE.length - 1) + g.caidaLetra <= g.vuelo)
        assertTrue(g.sub < g.vuelo && g.vuelo < g.total)
        assertEquals(g.pago(11), g.pago(40))
    }

    @Test fun losDoceGolpecitosTienenRitmo() {
        val g = IntroRonda.COMPLETA
        val tiempos = (0 until 12).map { g.encaja(it) }
        assertEquals(tiempos.sorted(), tiempos)
        assertTrue(tiempos.zipWithNext().all { (a, b) -> b - a >= 60 })
    }
}
