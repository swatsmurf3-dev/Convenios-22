package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaTurnosTest — las reglas de la ficha directa (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Los mismos casos que herramientas/espejo-ficha.mjs corre contra el
 * openModal real (sección «ficha directa»), aquí sobre el Kotlin de
 * verdad: misma ficha, doble toque, otra ficha antes de que llegue JS,
 * cierre a medias, cerrar y volver a tocar, y un pedido de JS sin turno.
 */
class FichaTurnosTest {

    private val completar = FichaTurnos.AlLlegar.COMPLETAR
    private val viejo = FichaTurnos.AlLlegar.IGNORAR_VIEJO
    private val cerrada = FichaTurnos.AlLlegar.IGNORAR_CERRADA
    private val deSiempre = FichaTurnos.AlLlegar.CAMINO_DE_SIEMPRE

    @Test
    fun mismaFichaSeCompletaEnSitio() {
        val t = FichaTurnos()
        val turno = t.abierta("-X", 1_000L)
        assertEquals(1L, turno)
        assertEquals(completar, t.alLlegarDeJs(turno, "-X", hojaViva = true))
        // Un segundo pedido de JS con el mismo turno vuelve a completar: es idempotente.
        assertEquals(completar, t.alLlegarDeJs(turno, "-X", hojaViva = true))
    }

    @Test
    fun dobleToqueRepiteElTurnoSinAbrirOtra() {
        val t = FichaTurnos()
        t.abierta("-X", 1_000L)
        assertTrue(t.esDobleToque("-X", hojaViva = true, ahoraMs = 1_000L + FichaTurnos.DOBLE_TOQUE_MS - 1))
        assertFalse("pasado el candado ya no es doble toque", t.esDobleToque("-X", true, 1_000L + FichaTurnos.DOBLE_TOQUE_MS))
        assertFalse("otro cliente no es doble toque", t.esDobleToque("-Y", true, 1_100L))
        assertFalse("con la hoja cerrada, se abre otra", t.esDobleToque("-X", false, 1_100L))
        assertFalse("sin ninguna abierta todavía", FichaTurnos().esDobleToque("", true, 0L))
    }

    @Test
    fun otraFichaAntesDeQueLlegueJs() {
        val t = FichaTurnos()
        val tx = t.abierta("-X", 1_000L)
        val ty = t.abierta("-Y", 1_060L)
        // El pedido de JS para X ya no viene al caso: el gestor tocó a Y.
        assertEquals(viejo, t.alLlegarDeJs(tx, "-X", hojaViva = false))
        assertEquals(completar, t.alLlegarDeJs(ty, "-Y", hojaViva = true))
    }

    @Test
    fun cierreAMediasNoReabre() {
        val t = FichaTurnos()
        val tx = t.abierta("-X", 1_000L)
        assertEquals(cerrada, t.alLlegarDeJs(tx, "-X", hojaViva = false))
    }

    @Test
    fun cerrarYVolverATocarCompletaLaSegunda() {
        val t = FichaTurnos()
        val t1 = t.abierta("-X", 1_000L)
        assertFalse(t.esDobleToque("-X", hojaViva = false, ahoraMs = 1_100L))
        val t2 = t.abierta("-X", 1_100L)
        assertEquals(viejo, t.alLlegarDeJs(t1, "-X", hojaViva = true))
        assertEquals(completar, t.alLlegarDeJs(t2, "-X", hojaViva = true))
    }

    @Test
    fun sinTurnoOTurnoAjenoEsElCaminoDeSiempre() {
        val t = FichaTurnos()
        val tx = t.abierta("-X", 1_000L)
        assertEquals("la campana: sin turno", deSiempre, t.alLlegarDeJs(0L, "-Y", hojaViva = true))
        assertEquals("un turno que Kotlin no dio", deSiempre, t.alLlegarDeJs(tx + 1, "-X", hojaViva = true))
        assertEquals("el turno de X para otro cliente", deSiempre, t.alLlegarDeJs(tx, "-Y", hojaViva = true))
        assertEquals("antes de abrir ninguna", deSiempre, FichaTurnos().alLlegarDeJs(3L, "-X", hojaViva = true))
    }

    @Test
    fun laCompuerta() {
        assertNull(FichaTurnos.compuerta(true, true, identicas = 1, difieren = 0, errores = 0))
        assertEquals("interruptor apagado (FICHA_DIRECTA)", FichaTurnos.compuerta(false, true, 5, 0, 0))
        assertEquals("espejo de la ficha apagado", FichaTurnos.compuerta(true, false, 5, 0, 0))
        assertEquals("el espejo aún no confirma ninguna ficha en esta sesión", FichaTurnos.compuerta(true, true, 0, 0, 0))
        // Una diferencia la cierra aunque después haya muchas idénticas.
        assertEquals("el espejo encontró una diferencia en esta sesión", FichaTurnos.compuerta(true, true, 40, 1, 0))
        assertEquals("el espejo tuvo un error en esta sesión", FichaTurnos.compuerta(true, true, 40, 0, 1))
    }
}
