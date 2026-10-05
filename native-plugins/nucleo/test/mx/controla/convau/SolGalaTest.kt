package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * SolGalaTest — el Modo Sol de Gala (v441): cada tono escrito en el código
 * tiene su versión sobre papel, lo que se lee llega a 5:1 y la opacidad no
 * cambia.
 */
class SolGalaTest {

    private fun sobrePapel(argb: Int) = SolGala.contraste(argb and 0xFFFFFF, SolGala.PAPEL and 0xFFFFFF)

    @Test fun laPaletaTieneSuPareja() {
        assertEquals(0xFF15120D.toInt(), SolGala.tono(0xFFF3EFE6.toInt()))
        assertEquals(0xFF7A5A1E.toInt(), SolGala.tono(0xFFD9C08A.toInt()))
        assertEquals(0xFF1E7A45.toInt(), SolGala.tono(0xFF9CCFAF.toInt()))
        assertEquals(0xFFA33A48.toInt(), SolGala.tono(0xFFF0B8B8.toInt()))
        assertEquals(0xFF2F5E9E.toInt(), SolGala.tono(0xFF9DB8E8.toInt()))
    }

    @Test fun elVidrioPasaATintaConLaMismaOpacidad() {
        assertEquals(0x0B15120D, SolGala.tono(0x0BFFFFFF))
        assertEquals(0x1F15120D, SolGala.tono(0x1FFFFFFF))
        assertEquals(0x247A5A1E, SolGala.tono(0x24D9C08A))
    }

    @Test fun lasSuperficiesPasanAPapel() {
        assertTrue(SolGala.luminancia(SolGala.tono(0xFF0B0B0D.toInt()) and 0xFFFFFF) > 0.95)
        // Una superficie con algo de luz queda entonada, pero sigue siendo clara.
        val medallon = SolGala.tono(0xFF2E281D.toInt())
        assertTrue(SolGala.luminancia(medallon and 0xFFFFFF) > 0.8)
        // El texto oscuro sobre el botón de oro pasa a claro (el botón Sol es oscuro).
        assertTrue(SolGala.luminancia(SolGala.tono(0xFF1A1407.toInt()) and 0xFFFFFF) > 0.9)
    }

    @Test fun laSombraSeAligera() {
        assertEquals(0x47000000, SolGala.tono(0xCC000000.toInt()))
    }

    @Test fun loQueSeLeeLlegaACinco() {
        // Las tintas y los estados de la paleta.
        for (c in listOf(0xF3EFE6, 0xE7E1D4, 0xCFC9BD, 0xA7A196, 0xD9C08A, 0xE8D5A6,
            0x9CCFAF, 0xE9C47E, 0xF0B8B8, 0x9DB8E8, 0xCFC2F5)) {
            val sol = SolGala.tono(0xFF000000.toInt() or c)
            assertTrue("%06X → %06X".format(c, sol and 0xFFFFFF), sobrePapel(sol) >= 5.0)
        }
    }

    @Test fun lasJoyasYLosGestoresSeOscurecenHastaCinco() {
        val joyas = listOf(0xFF8FD4A8, 0xFF9AA7B8, 0xFFE7A0A8, 0xFF7FC8B8, 0xFFB5C77A, 0xFFE0D38A,
            0xFFE9C47E, 0xFF9AA5FF, 0xFFD49BD1, 0xFFE0A27E).map { it.toInt() }
        for (j in joyas) {
            val sol = SolGala.tono(j)
            assertTrue("%08X".format(j), sobrePapel(sol) >= 5.0)
            assertEquals(0xFF, (sol ushr 24) and 0xFF)
        }
    }

    @Test fun oscurecerConservaElMatiz() {
        // El verde sigue siendo verde: el canal que mandaba sigue mandando.
        val c = SolGala.oscurecer(0x8FD4A8)
        val r = (c shr 16) and 0xFF
        val g = (c shr 8) and 0xFF
        val b = c and 0xFF
        assertTrue(g > r && g > b)
    }

    @Test fun unTonoQueYaSeLeeNoCambia() {
        assertEquals(0xFF6E5A30.toInt(), SolGala.tono(0xFF6E5A30.toInt()))
    }
}
