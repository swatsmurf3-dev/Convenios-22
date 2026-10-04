package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/**
 * v431 · Una plantilla de «Qué mandar» nunca sale con $0.
 *
 * Con la cartera de García (ruta del banco, sin cuotaSemanal), Recordatorio
 * salía con «Monto a pagar: $0» aunque el gestor hubiera escrito 1,533 en
 * «Pago requerido». Lo mismo comprueba herramientas/plantilla-sin-cero.mjs
 * sobre la hoja de JS (con la v430 plantada como negativo), y
 * MensajeHojaTest que Kotlin y JS dan lo mismo en 2 500 casos al azar.
 */
class PlantillaSinCeroTest {
    private val zona = TimeZone.getTimeZone("America/Monterrey")
    private val ahora = 1_790_000_000_000L

    private val ruta = linkedMapOf<String, Any?>("nombre" to "ARACELI MARTINEZ SOLIS", "telefono" to "8341600611",
        "tipo" to "ruta", "diaPago" to "Sábado", "numCliente" to "01-01-07604-44859523", "pagoRequerido" to 1533L)
    private val convenio = linkedMapOf<String, Any?>("nombre" to "JUAN PEREZ", "telefono" to "8341234567", "tipo" to "",
        "diaPago" to "Lunes", "numeroPagos" to 30L, "pagosRealizados" to 5L, "cuotaSemanal" to 304L)

    private fun valores(plantilla: String, monto: String, sugerido: String = "", cifra: String = "requerido") =
        linkedMapOf<String, Any?>("plantilla" to plantilla, "etapa" to "visita", "tono" to "media", "monto" to true,
            "cifra" to cifra, "montoManual" to monto, "pagoSugerido" to sugerido, "atraso" to "", "oferta" to "",
            "relacion" to "deudor", "contexto" to "", "solucion" to "auto", "extension" to "normal", "lineas" to "",
            "telContacto" to "")

    private fun generar(cliente: Map<String, Any?>, v: Map<String, Any?>): MensajeHoja.Estado {
        val e = MensajeHoja.Estado(null)
        MensajeHoja.abrir(e, "cliente", "cobrar", "-K1", cliente, ahora, zona)
        assertTrue(MensajeHoja.generar(e, v, cliente, null, "Juan García", "García") is MensajeHoja.Paso.Plantilla)
        return e
    }

    private val cero = Regex("\\$0(?![\\d.,])")

    @Test fun sinCuotaLaPlantillaLlevaLoQueSeEscribio() {
        for (pl in listOf("recordatorio", "gracias", "bienvenida")) {
            val e = generar(ruta, valores(pl, "1533"))
            assertTrue("$pl: ${e.texto}", e.texto.contains("\$1,533"))
            assertFalse("$pl: ${e.texto}", cero.containsMatchIn(e.texto))
            assertEquals("", e.aviso)
        }
        val s = generar(ruta, valores("recordatorio", "1533", "800", "sugerido"))
        assertTrue(s.texto, s.texto.contains("Monto a pagar: \$800"))
    }

    @Test fun sinCifraQuePonerAvisaYNoHayTexto() {
        val e = generar(ruta, valores("recordatorio", ""))
        assertEquals("", e.texto)
        assertEquals(MensajeHoja.avisoPlantillaSinCifra("cuota"), e.aviso)
        val v = generar(ruta, valores("vencido", "1533"))
        assertEquals("", v.texto)
        assertEquals(MensajeHoja.avisoPlantillaSinCifra("saldoPend"), v.aviso)
    }

    @Test fun elConvenioConCuotaComoSiempre() {
        val e = generar(convenio, valores("vencido", "1533"))
        assertTrue(e.texto, e.texto.contains("Monto a pagar: \$304"))
        assertTrue(e.texto, e.texto.contains("Saldo pendiente total: \$7,600"))
        assertEquals("", e.aviso)
    }

    @Test fun laPlantillaQueSeQuedaPuestaTampocoDaCero() {
        // La plantilla elegida no se repone al abrir otro cliente (como en JS).
        val e = MensajeHoja.Estado(null)
        MensajeHoja.abrir(e, "cliente", "cobrar", "-K1", convenio, ahora, zona)
        MensajeHoja.generar(e, valores("recordatorio", ""), convenio, null, "Juan García", "García")
        MensajeHoja.abrir(e, "cliente", "cobrar", "-K2", ruta, ahora, zona)
        MensajeHoja.generar(e, valores(e.plantillaSel, "2000"), ruta, null, "Juan García", "García")
        assertTrue(e.texto, e.texto.contains("Monto a pagar: \$2,000"))
    }
}
