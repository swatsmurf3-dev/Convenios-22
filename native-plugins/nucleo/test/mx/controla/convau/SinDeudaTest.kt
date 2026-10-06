package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/** SinDeudaTest — la marca «Sin deuda» hasta su próximo día de pago (v458). */
class SinDeudaTest {

    private val zona: TimeZone = TimeZone.getTimeZone("America/Monterrey")
    /** Octubre de 2026: el 5 es lunes, el 7 miércoles. */
    private fun ms(d: Int, h: Int = 11): Long = Calendar.getInstance(zona).apply { clear(); set(2026, 9, d, h, 0, 0) }.timeInMillis

    @Test fun hastaSuDiaDePago() {
        // Lunes 5, paga los miércoles → el miércoles 7.
        assertEquals("7/10/2026", SinDeuda.hasta("Miércoles", ms(5), zona))
        // El mismo miércoles → el de la semana siguiente.
        assertEquals("14/10/2026", SinDeuda.hasta("Miércoles", ms(7), zona))
        // Paga los lunes, marcado el martes 6 → el lunes 12.
        assertEquals("12/10/2026", SinDeuda.hasta("Lunes", ms(6), zona))
        // Sin día de pago → 7 días.
        assertEquals("12/10/2026", SinDeuda.hasta(null, ms(5), zona))
        assertEquals("12/10/2026", SinDeuda.hasta("", ms(5), zona))
        // Cruza el mes: viernes 30 de octubre, paga los lunes → 2 de noviembre.
        assertEquals("2/11/2026", SinDeuda.hasta("Lunes", ms(30), zona))
    }

    @Test fun vigenteHastaElDiaAntes() {
        assertTrue(SinDeuda.vigente("7/10/2026", ms(5), zona))
        assertTrue(SinDeuda.vigente("7/10/2026", ms(6, 23), zona))
        // El día de pago ya no.
        assertFalse(SinDeuda.vigente("7/10/2026", ms(7, 0), zona))
        assertFalse(SinDeuda.vigente("7/10/2026", ms(9), zona))
        // Sin dato o roto: no.
        assertFalse(SinDeuda.vigente(null, ms(5), zona))
        assertFalse(SinDeuda.vigente("mañana", ms(5), zona))
        assertFalse(SinDeuda.vigente("31/2/2026", ms(1), zona))
    }

    @Test fun fueraDePorEscribir() {
        fun cli(id: String) = ClientesGala.Cli(clienteId = id, nombre = "Cliente $id", numCliente = "01-$id", telefono = "834000000$id",
            zonaKey = "Centro", zonaTitulo = "Centro", estado = "activo")
        val cs = listOf(cli("1"), cli("2"), cli("3"))
        val hecho = { c: ClientesGala.Cli -> c.clienteId == "1" }
        val fuera = { c: ClientesGala.Cli -> c.clienteId == "2" }
        val n = ClientesGala.cuentaHoy(ClientesGala.Lista.TODOS, cs, "", ClientesGala.Mensajes.TODOS, { false }, hecho, fuera)
        assertEquals(3, n.todos)
        assertEquals(1, n.porEscribir)
        assertEquals(1, n.escritos)
        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "", ClientesGala.Mensajes.TODOS, { false }, 3,
            ClientesGala.Hoy.POR_ESCRIBIR, hecho, fuera)
        assertEquals(listOf("3"), r.items.filterIsInstance<ClientesGala.Item.Renglon>().map { it.cli.clienteId })
    }

    @Test fun textos() {
        assertEquals("SIN DEUDA · hasta mié 14", SinDeuda.etiqueta("14/10/2026", zona))
        assertEquals("Sin deuda hasta el miércoles 14", SinDeuda.frase("14/10/2026", zona))
        assertEquals("SIN DEUDA", SinDeuda.etiqueta("roto", zona))
        assertEquals("Sin deuda", SinDeuda.frase(null, zona))
    }
}
