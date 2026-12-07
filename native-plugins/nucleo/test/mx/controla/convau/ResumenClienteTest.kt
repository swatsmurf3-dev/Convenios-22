package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/** v504 · «Generar resumen» en la ficha (ResumenCliente). */
class ResumenClienteTest {

    private val utc = TimeZone.getTimeZone("UTC")
    private val dia = 86_400_000L
    private val ahora = 20_000 * dia + 12 * 3_600_000L

    private val cliente = mapOf<String, Any?>(
        "nombre" to "JUAN CARLOS MENDEZ ORTIZ",
        "numCliente" to "#01-00-01234-0000001",
        "telefono" to "8341234567",
        "diasAtraso" to 23L,
        "pagoSugerido" to 1250L,
        "pagoRequerido" to "$900",
    )

    private val plan = LecturaPax.Plan("Regularizacion Legendaria", 1033L, 0L, 1033L, "0 semanas", "Juan Carlos")

    private fun lectura(cifras: Map<String, Long>, planes: List<LecturaPax.Plan> = emptyList()) =
        LecturaPax.Juntada(0L, cifras, planes, emptyList(), null, "")

    @Test fun losDatosEnSuOrden() {
        val t = ResumenCliente.texto(cliente, null, null, ahora, utc)
        assertEquals(
            listOf(
                "JUAN CARLOS MENDEZ ORTIZ",
                "Número de cliente: #01-00-01234-0000001",
                "Días de atraso: 23",
                "Pago sugerido: $1,250",
                "Pago requerido: $900",
            ).joinToString("\n"),
            t,
        )
        // El número de la cuenta, nunca el teléfono.
        assertFalse(t.contains("8341234567"))
    }

    @Test fun loQueFaltaDiceSinDato() {
        val t = ResumenCliente.texto(mapOf("nombre" to "ANA LOPEZ"), null, null, ahora, utc).split("\n")
        assertEquals("ANA LOPEZ", t[0])
        assertEquals("Número de cliente: sin número", t[1])
        assertEquals("Días de atraso: sin dato", t[2])
        assertEquals("Pago sugerido: sin dato", t[3])
        assertEquals("Pago requerido: sin dato", t[4])
        assertEquals(5, t.size)
        // Cero días de atraso sí es un dato; un pago en 0 no.
        val cero = ResumenCliente.texto(mapOf("diasAtraso" to 0, "pagoSugerido" to 0), null, null, ahora, utc)
        assertTrue(cero.contains("Días de atraso: 0"))
        assertTrue(cero.contains("Pago sugerido: sin dato"))
    }

    @Test fun loDelBluebirdEsLoMasNuevo() {
        val t = ResumenCliente.texto(cliente, lectura(mapOf("sugerido" to 1339L, "requerido" to 971L)), null, ahora, utc)
        assertTrue(t.contains("Pago sugerido: $1,339"))
        assertTrue(t.contains("Pago requerido: $971"))
        // Solo lo que leyó: lo demás, del cliente.
        val solo = ResumenCliente.texto(cliente, lectura(mapOf("requerido" to 971L)), null, ahora, utc)
        assertTrue(solo.contains("Pago sugerido: $1,250"))
        assertTrue(solo.contains("Pago requerido: $971"))
    }

    @Test fun laCampanaSoloSiHay() {
        assertFalse(ResumenCliente.texto(cliente, null, null, ahora, utc).contains("Campaña"))
        assertFalse(ResumenCliente.texto(cliente, lectura(mapOf("sugerido" to 1L)), null, ahora, utc).contains("Campaña"))
        // La que leyó el Bluebird, en un renglón por plan, sin la promoción.
        val t = ResumenCliente.texto(cliente, lectura(emptyMap(), listOf(plan)), null, ahora, utc)
        assertTrue(t, t.endsWith("\nCampaña: Regularizacion Legendaria · Total $1,033 · Inicial $1,033 · 0 semanas"))
        // Un plan que dice otro nombre no entra.
        val otro = plan.copy(para = "Maria Elena")
        assertFalse(ResumenCliente.texto(cliente, lectura(emptyMap(), listOf(otro)), null, ahora, utc).contains("Campaña"))
        // Sin lo del Bluebird, la oferta de la PAX que se anotó en la hoja de Cobrar.
        val oferta = OfertaRapida.Recordada("1033", ahora - dia)
        val conOferta = ResumenCliente.texto(cliente, null, oferta, ahora, utc)
        assertTrue(conOferta, conOferta.endsWith("\nCampaña: regulariza con $1,033 (oferta de la PAX, " + OfertaRapida.etiqueta(ahora - dia, ahora, utc) + ")"))
        assertTrue(conOferta.contains("la de ayer"))
        // Con las dos, gana lo que leyó el Bluebird.
        val ambas = ResumenCliente.campana(lectura(emptyMap(), listOf(plan)), oferta, "JUAN CARLOS", ahora, utc)
        assertEquals(1, ambas.size)
        assertTrue(ambas[0].startsWith("Campaña: Regularizacion Legendaria"))
        // Semanal solo si es más de 0; sin nombre, «plan sin nombre».
        val sem = ResumenCliente.campana(lectura(emptyMap(), listOf(LecturaPax.Plan(null, null, 250L, 3000L, "12 semanas", null))), null, "X", ahora, utc)
        assertEquals(listOf("Campaña: plan sin nombre · Total $3,000 · Semanal $250 · 12 semanas"), sem)
    }

    /** v506 · Con las cifras de hoy que guardó el Bluebird, los días de antes dicen de cuándo son. */
    @Test fun losDiasDeAntes() {
        val conBluebird = cliente + mapOf("pagoFecha" to "2026-11-13", "diasFecha" to "2026-11-04")
        assertTrue(ResumenCliente.texto(conBluebird, null, null, ahora, utc).contains("\nDías de atraso: 23 (del 4 nov)\n"))
        assertTrue(ResumenCliente.texto(cliente, null, null, ahora, utc).contains("\nDías de atraso: 23\n"))
    }

    /**
     * v549 · Angel (7-dic): su prompt para ChatGPT, «Mejor este, haz merge cuando acabes». Arriba su prompt tal cual,
     * un renglón en blanco, «Ficha del cliente:» y el resumen sin cambiarle un renglón: lo que probó.
     */
    @Test fun conElPromptParaChatGpt() {
        val resumen = ResumenCliente.texto(cliente, lectura(emptyMap(), listOf(plan)), null, ahora, utc)
        val t = ResumenCliente.paraChatGpt(resumen)
        assertEquals(ResumenCliente.PROMPT + "\n\nFicha del cliente:\n" + resumen, t)
        // Su prompt, tal cual lo escribió: el principio, sus 11 reglas en su orden y el final.
        assertTrue(t.startsWith(
            "Actúa como Ángel, gestor de cobranza de Banco Azteca en México. Redacta mensajes de WhatsApp que busquen " +
                "despertar interés y avanzar hacia una decisión de pago.\n\nAl recibir una ficha de cliente:\n\n" +
                "1. Identifícate desde el inicio como gestor de cobranza de Banco Azteca.\n"
        ))
        val renglones = ResumenCliente.PROMPT.split("\n")
        assertEquals(17, renglones.size)
        val reglas = renglones.filter { Regex("^\\d+\\. ").containsMatchIn(it) }
        assertEquals((1..11).map { "$it." }, reglas.map { it.substringBefore(" ") })
        assertEquals("4. Si existe una campaña, calcula exactamente la diferencia entre el pago requerido y el importe de campaña.", reglas[3])
        assertEquals("8. No menciones los días de atraso ni el número de cliente.", reglas[7])
        assertEquals(
            "Entrega exclusivamente el mensaje terminado, listo para copiar y pegar en WhatsApp. Evita las plantillas " +
                "repetitivas y adapta el argumento a cada cuenta.",
            renglones.last(),
        )
        // Abajo, la ficha de siempre: empieza por el nombre y termina con la campaña.
        assertTrue(t.endsWith("\n\nFicha del cliente:\nJUAN CARLOS MENDEZ ORTIZ\nNúmero de cliente: #01-00-01234-0000001\n" +
            "Días de atraso: 23\nPago sugerido: $1,250\nPago requerido: $900\n" +
            "Campaña: Regularizacion Legendaria · Total $1,033 · Inicial $1,033 · 0 semanas"))
        // El teléfono tampoco va con el prompt.
        assertFalse(t.contains("8341234567"))
    }

    /** v549 · El prompt dice «Ángel»: solo en sus cuentas. Los demás copian el resumen de la v504 tal cual. */
    @Test fun elPromptSoloEnLasCuentasDeAngel() {
        assertTrue(ResumenCliente.conPrompt("angel"))
        assertTrue(ResumenCliente.conPrompt(" Angel "))
        assertTrue(ResumenCliente.conPrompt("angeldos"))
        assertFalse(ResumenCliente.conPrompt("garcia"))
        assertFalse(ResumenCliente.conPrompt("romero"))
        assertFalse(ResumenCliente.conPrompt("camacho"))
        assertFalse(ResumenCliente.conPrompt(""))
        assertFalse(ResumenCliente.conPrompt(null))
        val resumen = ResumenCliente.texto(cliente, null, null, ahora, utc)
        assertEquals(resumen, ResumenCliente.aCopiar(resumen, false))
        assertEquals(ResumenCliente.paraChatGpt(resumen), ResumenCliente.aCopiar(resumen, true))
        assertEquals(ResumenCliente.COPIADO, ResumenCliente.copiado(false))
        assertEquals(ResumenCliente.COPIADO_CON_PROMPT, ResumenCliente.copiado(true))
        assertEquals(ResumenCliente.LEER_BOTON, ResumenCliente.leerBoton(false))
        assertEquals(ResumenCliente.LEER_BOTON_CON_PROMPT, ResumenCliente.leerBoton(true))
    }

    @Test fun losTextos() {
        assertEquals("No se pudo generar el resumen (sin cartera nativa).", ResumenCliente.noSalio("sin cartera nativa"))
        assertEquals("No se pudo generar el resumen (sin detalle).", ResumenCliente.noSalio(null))
        for (s in listOf(
            ResumenCliente.BOTON, ResumenCliente.LEER_BOTON, ResumenCliente.COPIADO, ResumenCliente.SIN_DATO,
            ResumenCliente.LEER_BOTON_CON_PROMPT, ResumenCliente.COPIADO_CON_PROMPT, ResumenCliente.ENCABEZADO_FICHA,
            ResumenCliente.PROMPT,
        )) {
            assertTrue("vacío: «$s»", s.isNotBlank())
        }
        assertTrue(ResumenCliente.texto(emptyMap(), null, null, ahora, utc).isNotBlank())
    }
}
