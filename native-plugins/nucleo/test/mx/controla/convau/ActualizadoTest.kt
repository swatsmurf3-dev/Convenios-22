package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/** v509 · ActualizadoTest — la marca de los clientes con las cifras al día (Actualizado). */
class ActualizadoTest {

    private val zona: TimeZone = TimeZone.getTimeZone("America/Monterrey")

    /** Noviembre de 2026: el 11 y el 18 son miércoles; el 14, sábado. */
    private fun ms(d: Int, h: Int = 11): Long = Calendar.getInstance(zona).apply { clear(); set(2026, 10, d, h, 0, 0) }.timeInMillis

    private fun cli(vararg kv: Pair<String, Any?>): Map<String, Any?> = mapOf(*kv)

    @Test fun hastaSuDiaDePago() {
        // Leído el miércoles 11, su día de pago: hasta el miércoles 18.
        val m = Actualizado.marca(cli("pagoFecha" to "2026-11-11", "diaPago" to "Miércoles", "pagoRequerido" to 971), ms(14), zona)!!
        assertEquals("18/11/2026", m.hasta)
        assertEquals("ACTUALIZADO · hasta mié 18", m.etiqueta)
        assertEquals("actualizado hasta el miércoles 18", m.leer)
        // El martes 17 en la noche sigue; el miércoles 18 desde la medianoche ya no: ese día cambia la cifra.
        val del11 = cli("pagoFecha" to "2026-11-11", "diaPago" to "Miércoles")
        assertNotNull(Actualizado.marca(del11, ms(17, 23), zona))
        assertNull(Actualizado.marca(del11, ms(18, 0), zona))
        // Leído el martes 10, antes de su día de pago: el miércoles 11 ya cambió.
        assertNull(Actualizado.marca(cli("pagoFecha" to "2026-11-10", "diaPago" to "Miércoles"), ms(14), zona))
        // Leído el mismo miércoles 18: hasta el 25.
        assertEquals("25/11/2026", Actualizado.marca(cli("pagoFecha" to "2026-11-18", "diaPago" to "Miércoles"), ms(18, 9), zona)!!.hasta)
        // Cruza el mes: paga los martes, leído el viernes 27 → martes 1 de diciembre.
        assertEquals("ACTUALIZADO · hasta mar 1",
            Actualizado.marca(cli("pagoFecha" to "2026-11-27", "diaPago" to "Martes"), ms(28), zona)!!.etiqueta)
    }

    @Test fun sinDiaDePagoSieteDias() {
        // Leído el martes 10: hasta el martes 17, como «Sin deuda».
        val c = cli("pagoFecha" to "2026-11-10")
        assertEquals("ACTUALIZADO · hasta mar 17", Actualizado.marca(c, ms(16, 23), zona)!!.etiqueta)
        assertNull(Actualizado.marca(c, ms(17, 0), zona))
        assertNotNull(Actualizado.marca(cli("pagoFecha" to "2026-11-10", "diaPago" to ""), ms(16), zona))
        assertNull(Actualizado.marca(cli("pagoFecha" to "2026-11-10", "diaPago" to "algún día"), ms(17), zona))
    }

    @Test fun laFechaDeLasCifras() {
        // Como «Del banco»: `fechaDato` (de cargas viejas) manda sobre `pagoFecha`.
        assertNull(Actualizado.marca(cli("fechaDato" to "4/11/2026", "pagoFecha" to "2026-11-13", "diaPago" to "Miércoles"), ms(14), zona))
        assertNotNull(Actualizado.marca(cli("fechaDato" to "13/11/2026", "diaPago" to "Miércoles"), ms(14), zona))
        // Una fecha futura cuenta como de hoy.
        assertEquals("18/11/2026", Actualizado.marca(cli("pagoFecha" to "2026-12-01", "diaPago" to "Miércoles"), ms(14), zona)!!.hasta)
        // Sin fecha, o una que no es fecha: sin marca.
        assertNull(Actualizado.marca(cli("pagoRequerido" to 971, "diaPago" to "Miércoles"), ms(14), zona))
        assertNull(Actualizado.marca(cli("pagoFecha" to ""), ms(14), zona))
        assertNull(Actualizado.marca(cli("pagoFecha" to "ayer"), ms(14), zona))
        assertNull(Actualizado.marca(cli("pagoFecha" to "2026-02-31"), ms(14), zona))
        assertNull(Actualizado.marca(cli("pagoFecha" to null), ms(14), zona))
    }

    @Test fun laMismaReglaQueLaHojaMensaje() {
        // Con día de pago, la marca sale justo mientras la hoja Mensaje repone las cifras guardadas
        // (MensajeHoja.reponerPagos: pagoFecha ≥ ultimoCorteISO). Día por día: siete días de pago, del 6
        // al 26 de noviembre, con cifras de hoy hasta de hace 9 días.
        val dias = listOf("Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado")
        var vigentes = 0
        for (dp in dias) for (hoy in 6..26) for (atras in 0..9) {
            val ahora = ms(hoy, 10)
            val f = Calendar.getInstance(zona).apply { timeInMillis = ahora; add(Calendar.DAY_OF_MONTH, -atras) }
            val iso = "%04d-%02d-%02d".format(f.get(Calendar.YEAR), f.get(Calendar.MONTH) + 1, f.get(Calendar.DAY_OF_MONTH))
            val hoja = iso >= MensajeHoja.ultimoCorteISO(dp, ahora, zona)
            if (hoja) vigentes++
            assertEquals("$dp, hoy $hoy, cifras del $iso", hoja,
                Actualizado.marca(cli("pagoFecha" to iso, "diaPago" to dp), ahora, zona) != null)
        }
        // Que la prueba compare las dos salidas, no solo una.
        assertTrue(vigentes in 1 until dias.size * 21 * 10)
    }

    @Test fun laCuenta() {
        assertEquals(listOf("12 de 30 actualizados", "12 actualizados", "12"), Actualizado.cuentas(12, 30))
        assertEquals("1,204 de 1,500 actualizados", Actualizado.cuentas(1204, 1500).first())
        assertTrue(Actualizado.cuentas(0, 30).isEmpty())
        assertTrue(Actualizado.cuentas(3, 0).isEmpty())
        assertEquals("12 de 30 actualizados", Actualizado.cuentaLeer(12, 30))
        for (t in Actualizado.cuentas(1, 1)) assertTrue("vacío: «$t»", t.isNotBlank())

        // Sin los liquidados y cada cliente una vez (el eco de un No contactable no cuenta doble).
        fun cli(id: String, estado: String = "activo", eco: Boolean = false) = ClientesGala.Cli(clienteId = id,
            nombre = "Cliente $id", numCliente = "01-$id", telefono = "834000000$id", zonaKey = "Centro",
            zonaTitulo = "Centro", estado = estado, eco = eco)
        fun renglon(c: ClientesGala.Cli) = ClientesGala.Item.Renglon(c, "Cliente " + c.clienteId, "01-" + c.clienteId,
            "Centro", "", false, false, false)
        val items = listOf(
            ClientesGala.Item.Grupo("VENCIDOS", "2 clientes", ClientesGala.Cabeza.TEXTO, null),
            renglon(cli("1", "vencido")), renglon(cli("2")),
            ClientesGala.Item.Grupo("LOS DEMÁS · A–Z", "3 clientes", ClientesGala.Cabeza.TEXTO, null),
            renglon(cli("3", "liquidado")), renglon(cli("1", "vencido", eco = true)), renglon(cli("4")),
            ClientesGala.Item.Pie("Ya escritos", false, "Ya escritos"),
        )
        val listos = setOf("1", "3", "4")
        assertEquals(2 to 3, Actualizado.contar(items) { it.clienteId in listos })
        assertEquals(0 to 0, Actualizado.contar(emptyList()) { true })
    }

    @Test fun losDiasDeSinDeuda() {
        // Los dos usan el mismo día (SinDeuda.hastaCorto y hastaLargo).
        assertEquals("hasta mié 18", SinDeuda.hastaCorto("18/11/2026", zona))
        assertEquals("hasta el miércoles 18", SinDeuda.hastaLargo("18/11/2026", zona))
        assertNull(SinDeuda.hastaCorto("roto", zona))
        assertNull(SinDeuda.hastaLargo(null, zona))
        assertEquals("SIN DEUDA · hasta mié 18", SinDeuda.etiqueta("18/11/2026", zona))
        assertEquals("Sin deuda hasta el miércoles 18", SinDeuda.frase("18/11/2026", zona))
    }
}
