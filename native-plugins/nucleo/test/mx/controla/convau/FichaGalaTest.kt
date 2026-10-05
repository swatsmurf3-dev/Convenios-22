package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * FichaGalaTest — lo que enseña la ficha del cliente en Gala (v435).
 *
 * Los textos de entrada son los de FichaContrato («$350», «lun 12 oct»,
 * «20 jul 2026»): la ficha Gala no recalcula nada, decide qué renglón sale
 * y cómo se lee. Lo que aquí falla, falla el build.
 */
class FichaGalaTest {

    private val zona: TimeZone = TimeZone.getTimeZone("America/Monterrey")

    private fun ms(a: Int, m: Int, d: Int, h: Int): Long = Calendar.getInstance(zona).apply {
        clear(); set(a, m - 1, d, h, 0, 0)
    }.timeInMillis

    @Test fun pagaLosDiasEnPlural() {
        assertEquals("Paga los lunes", FichaGala.pagaLos("Lunes"))
        assertEquals("Paga los miércoles", FichaGala.pagaLos("Miércoles"))
        assertEquals("Paga los viernes", FichaGala.pagaLos(" viernes "))
        assertEquals("Paga los sábados", FichaGala.pagaLos("Sábado"))
        assertEquals("Paga los domingos", FichaGala.pagaLos("Domingo"))
        assertEquals(FichaGala.SIN_DIA, FichaGala.pagaLos(""))
    }

    @Test fun losChipsDeEstado() {
        assertEquals(emptyList<FichaGala.Chip>(), FichaGala.chips("activo", 0, false))
        assertEquals(listOf(FichaGala.Chip("Vencido · 3 semanas", "vencido")), FichaGala.chips("vencido", 3, false))
        assertEquals(listOf(FichaGala.Chip("Vencido · 1 semana", "vencido")), FichaGala.chips("activo", 1, false))
        assertEquals(listOf(FichaGala.Chip("Vencido", "vencido")), FichaGala.chips("vencido", 0, false))
        assertEquals(listOf(FichaGala.Chip("Liquidado", "liquidado")), FichaGala.chips("liquidado", 0, false))
        assertEquals(listOf(FichaGala.Chip("Ruta", "ruta"), FichaGala.Chip("No contactable", "noContactable")),
            FichaGala.chips("ruta", 0, true))
    }

    @Test fun elTelefonoEnGrupos() {
        assertEquals("834 160 0611", FichaGala.telefonoVisible("8341600611"))
        assertEquals("834 160 0611", FichaGala.telefonoVisible(" 834 160 0611 "))
        assertEquals("1600611", FichaGala.telefonoVisible("1600611"))
        assertEquals("", FichaGala.telefonoVisible("  "))
    }

    @Test fun losDatosSoloLosQueHay() {
        val d = FichaGala.datos("8341600611", "C. 5 de Mayo 942", "", false, "Lunes", "lun 12 oct", "20 jul 2026", false)
        assertEquals(listOf("telefono", "domicilio", "dia", "desde"), d.map { it.tipo })
        assertEquals(listOf("Teléfono", "Domicilio", "Día de pago", "Cliente desde"), d.map { it.rotulo })
        assertEquals("834 160 0611", d[0].valor)
        assertEquals("Próximo pago: lun 12 oct", d[2].sub)
        assertEquals("", d[1].sub)

        val ruta = FichaGala.datos("", "", "", false, "Martes", "", "3 ago 2026", true)
        assertEquals(listOf("dia", "desde"), ruta.map { it.tipo })
        assertEquals("", ruta[0].sub)
        assertEquals("En ruta desde", ruta[1].rotulo)

        val nc = FichaGala.datos("", "", "Centro", true, "", "", "", false)
        assertEquals(1, nc.size)
        assertEquals("Sin domicilio", nc[0].valor)
        assertEquals("Zona original: Centro", nc[0].sub)
    }

    @Test fun elPlazoYSuBarra() {
        assertEquals("12 de 30 pagos · 40 %", FichaGala.plazo(false, 12, 30, 40))
        assertNull(FichaGala.plazo(true, 0, 0, 0))
        assertNull(FichaGala.plazo(false, 0, 0, 0))
        assertEquals(0.4f, FichaGala.fraccionPlazo(12, 30), 0.0001f)
        assertEquals(1f, FichaGala.fraccionPlazo(31, 30), 0.0001f)
        assertEquals(0f, FichaGala.fraccionPlazo(3, 0), 0.0001f)
    }

    @Test fun lasCifrasDelConvenio() {
        val c = FichaGala.cifras(false, "$350", "$4,550", "$10,500", "$700", 3, "$1,050")
        assertEquals(listOf("Cuota semanal", "Saldo pendiente", "Deuda total", "Pago inicial", "Atraso"), c.map { it.rotulo })
        assertEquals("3 semanas · \$1,050", c.last().valor)
        assertTrue(c.last().alerta)
        assertTrue(c.dropLast(1).none { it.alerta })
        // Sin atraso no hay renglón de atraso; lo vacío y el «—» de la ruta no salen.
        assertEquals(listOf("Cuota semanal"), FichaGala.cifras(false, "$350", "", "", "", 0, "").map { it.rotulo })
        assertEquals(emptyList<FichaGala.Cifra>(), FichaGala.cifras(true, "—", "", "", "", 0, ""))
    }

    @Test fun elBotonDeCobro() {
        assertEquals("Registrar cobro · \$350", FichaGala.textoCobro("$350"))
        assertEquals("Registrar cobro", FichaGala.textoCobro("—"))
        assertEquals("Registrar cobro", FichaGala.textoCobro(""))
        assertEquals("No contactar", FichaGala.textoNoContactar(false))
        assertEquals("Reactivar", FichaGala.textoNoContactar(true))
    }

    @Test fun losPagosALaVista() {
        val hist = (1..8).map { mapOf("fecha" to "$it/9/2026", "monto" to 1250L + it, "nota" to if (it == 1) "abonó en tienda" else "") }
        val p = FichaGala.pagos(hist, completo = false)
        assertEquals(8, p.total)
        assertEquals(5, p.visibles.size)
        assertEquals("Ver los 8 pagos", p.verTodos)
        assertEquals(FichaGala.Pago("1/9/2026", "\$1,251", "abonó en tienda"), p.visibles[0])
        val todos = FichaGala.pagos(hist, completo = true)
        assertEquals(8, todos.visibles.size)
        assertNull(todos.verTodos)
        // Pocos pagos: todos, sin botón. Montos raros no rompen.
        val pocos = FichaGala.pagos(listOf(mapOf("fecha" to "", "monto" to "300"), mapOf("monto" to null), "basura"), false)
        assertEquals(listOf("Sin fecha" to "\$300", "Sin fecha" to "\$0"), pocos.visibles.map { it.fecha to it.monto })
        assertNull(pocos.verTodos)
    }

    @Test fun losDiasDeLaSemana() {
        // Lunes 5-oct-2026: de hace seis días (martes) a hoy.
        assertEquals(listOf("Mar", "Mié", "Jue", "Vie", "Sáb", "Dom", "Lun"), FichaGala.diasCortos(ms(2026, 10, 5, 11), zona))
        // Justo después de medianoche ya es el día nuevo.
        assertEquals("Mar", FichaGala.diasCortos(ms(2026, 10, 6, 0), zona).last())
    }

    @Test fun elNumeroDeCliente() {
        assertEquals("01-01-09305-1774743", FichaGala.numeroVisible(" 01-01-09305-1774743 "))
        assertEquals(FichaGala.SIN_NUMERO, FichaGala.numeroVisible(""))
    }
}
