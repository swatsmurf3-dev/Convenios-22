package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * PrivadoTest — «Ocultar datos sensibles» (v558): de lo que pintan Hoy, la
 * ruta, «Cerca de mí» y la ficha solo queda nombre, teléfono, número y
 * dirección. Se busca en TODO lo que sale, no campo por campo: si mañana
 * una pantalla gana un texto nuevo con dinero o estado, esto falla.
 * Casos inventados.
 */
class PrivadoTest {

    private val zona: TimeZone = TimeZone.getTimeZone("America/Monterrey")
    private val ahora: Long = Calendar.getInstance(zona).apply {
        clear()
        set(2026, Calendar.OCTOBER, 12, 12, 0, 0)
    }.timeInMillis

    /** Lo que no puede salir en ningún texto. */
    private val prohibido = Regex(
        "\\$|\\bd[ií]as?\\b|vencid|liquidad|convenio|cobrad|cobrar|requerid|sugerid|\\bruta\\b|sin deuda|" +
            "abon|pag[oaó]|cifra|escrito|intento|atras|promet", RegexOption.IGNORE_CASE)

    private fun limpio(que: String, texto: String) =
        assertFalse("$que dice «$texto»", prohibido.containsMatchIn(texto))

    private val cliente = HoyGala.Cliente(
        "k1", "Ana López", "AL", "0101-0937-8179", "Calle 5 #12", true, "8341234567",
        listOf(HoyGala.Etiqueta("RUTA", "ruta"), HoyGala.Etiqueta("SIN TEL.", "sinTel")), true, true,
        "Cobrado hoy · $250", "Último intento: escrito ayer", MarcasHoy.Icono.RELOJ, true,
    )
    private val parada = HoyGala.Parada("k2", "1", "Luis Mata", "0101-0937-8180", "Mainero · 138 días", "$1,000", true,
        "pago requerido", "8341234568", "SIN DEUDA · hasta mié 14")

    private fun dia(contacto: Boolean) = HoyGala.Dia(
        rotuloFecha = "Lunes · 12 de octubre", diaNombre = "Lunes", vacio = false, titulo = "Hoy te esperan",
        detalle = "Nadie tiene hoy su día de pago. Quedan los vencidos de otros días.",
        total = 3, unidad = "clientes", cobrados = 1, porCobrar = 1, deRuta = 1, vencidos = 4, anillo = "DE 3",
        renglones = listOf(
            HoyGala.Renglon(HoyGala.Tipo.COBRADOS, "Cobrados", 1, false),
            HoyGala.Renglon(HoyGala.Tipo.POR_COBRAR, "Por cobrar", 1, false),
            HoyGala.Renglon(HoyGala.Tipo.RUTA, "De ruta", 1, false),
            HoyGala.Renglon(HoyGala.Tipo.VENCIDOS, "Vencidos de otros días", 4, true),
            HoyGala.Renglon(HoyGala.Tipo.CONTACTADOS, "Contactados hoy", 1, false),
        ),
        zonas = listOf(
            HoyGala.Zona("Centro", "Centro", false, listOf(cliente), listOf(cliente.copy(clienteId = "k3")), porContacto = contacto),
            HoyGala.Zona(HoyContacto.CLAVE_CONVENIOS, "Convenios de hoy", false, listOf(cliente), listOf(cliente.copy(clienteId = "k4"))),
        ),
        zonasTexto = "2 zonas", paradas = listOf(parada), contacto = contacto,
    )

    private fun revisarCliente(c: HoyGala.Cliente) {
        for (t in listOf(c.nombre, c.numero, c.domicilio, c.detalleCobro, c.nota) + c.etiquetas.map { it.texto }) limpio("el cliente", t)
        assertFalse(c.ruta)
    }

    @Test fun hoyPorContactoSinNadaSensible() {
        val d = Privado.dia(dia(contacto = true))
        assertEquals(listOf(HoyGala.Tipo.CONTACTADOS), d.renglones.map { it.tipo })
        assertEquals(0, d.vencidos)
        assertNull(d.escribir)
        assertEquals(listOf("Centro", Privado.ZONA_DE_HOY), d.zonas.map { it.nombre })
        for (z in d.zonas) {
            limpio("la zona", z.nombre)
            (z.porVisitar + z.cobrados).forEach { revisarCliente(it) }
        }
        // La zona por contacto conserva sus dos pestañas (los que ya revisó hoy el gestor)…
        assertEquals(1, d.zonas[0].cobrados.size)
        // …y la de los convenios del día no dice quién ya pagó.
        assertEquals(listOf("k1", "k4"), d.zonas[1].porVisitar.map { it.clienteId })
        assertTrue(d.zonas[1].cobrados.isEmpty())
    }

    @Test fun hoyPorCobroSinQuienPago() {
        val d = Privado.dia(dia(contacto = false))
        assertTrue(d.renglones.isEmpty())
        limpio("el detalle", d.detalle!!)
        assertEquals(listOf("k1", "k3"), d.zonas[0].porVisitar.map { it.clienteId })
        assertTrue(d.zonas.all { it.cobrados.isEmpty() })
    }

    @Test fun loQueSiQueda() {
        val c = Privado.cliente(cliente)
        assertEquals("Ana López", c.nombre)
        assertEquals("0101-0937-8179", c.numero)
        assertEquals("Calle 5 #12", c.domicilio)
        assertEquals("8341234567", c.telefono)
        assertEquals(listOf("SIN TEL."), c.etiquetas.map { it.texto })
    }

    @Test fun laParada() {
        val p = Privado.parada(parada)
        assertEquals("Mainero", p.meta)
        for (t in listOf(p.nombre, p.numero, p.meta, p.monto, p.rotuloMonto, p.sinDeuda)) limpio("la parada", t)
        assertFalse(p.conCifra)
        assertEquals("8341234568", p.telefono)
    }

    @Test fun elLugarSinDias() {
        assertEquals("Mainero", Privado.lugar("Mainero · 138 días"))
        assertEquals("Mainero", Privado.lugar("Mainero · 1 día"))
        assertEquals("Las Flores", Privado.lugar("Las Flores"))
        assertEquals(ClientesGala.SIN_ZONA_TEXTO, Privado.lugar("138 días"))
        assertEquals(ClientesGala.SIN_ZONA_TEXTO, Privado.lugar(FichaAcciones.ZONA_NC + " · 20 días"))
    }

    @Test fun laZonaDeUnNoContactable() {
        assertEquals("Centro", Privado.zona("Centro", "Norte"))
        assertEquals("Norte", Privado.zona(FichaAcciones.ZONA_NC, "Norte"))
        assertEquals("", Privado.zona(FichaAcciones.ZONA_NC, ""))
        assertEquals("", Privado.zona(FichaAcciones.ZONA_NC, FichaAcciones.ZONA_NC))
    }

    @Test fun cercaDeMiDeUnSoloColor() {
        val base = mapOf<String, Any?>("telefono" to "8341234567", "domLat" to 23.7331, "domLng" to -99.1641)
        val crudos = listOf(
            "a" to base + mapOf("nombre" to "Ana", "numCliente" to "1", "zona" to "Centro", "tipo" to "", "numeroPagos" to 10L,
                "pagosRealizados" to 1L, "fechaInicio" to "2026-06-01", "cuotaSemanal" to 250L, "diaPago" to "Lunes"),
            "b" to base + mapOf("nombre" to "Beto", "numCliente" to "2", "zona" to "Mainero", "tipo" to "",
                "pagoRequerido" to 1250L, "diasAtraso" to 137L),
        )
        val crudo = Cercanos.buscar(crudos, 23.7330, -99.1640, ahora, zona)
        // El caso sirve: sin la opción sí hay dinero, estado y días.
        assertTrue(crudo.cerca.any { it.monto == "$250" && it.etiqueta == "VENCIDO" } && crudo.cerca.any { "137 días" in it.meta })
        val r = Privado.cerca(crudo)
        assertEquals(2, r.cerca.size)
        for (c in r.cerca) for (t in listOf(c.nombre, c.numero, c.monto, c.etiqueta, c.meta)) limpio("cerca", t)
        assertEquals(1, r.cerca.map { it.tono }.toSet().size)
        assertEquals(crudo.cerca.map { it.metros }, r.cerca.map { it.metros })
    }

    @Test fun laFichaSoloTelefonoYDomicilio() {
        val todos = FichaGala.datos("8341234567", "Calle 5 #12", "Norte", true, "Lunes", "19 oct", "1/6/2026", false)
        val d = Privado.datos(todos)
        assertEquals(listOf("telefono", "domicilio"), d.map { it.tipo })
        assertTrue(d.all { it.sub.isEmpty() })
        // Sin domicilio no sale el renglón que solo decía su zona original.
        assertEquals(listOf("telefono"), Privado.datos(FichaGala.datos("8341234567", "", "Norte", true, "", "", "", true)).map { it.tipo })
    }

    @Test fun losMensajesSinElCentroDeEnvio() {
        val f = Privado.mensajes(AjustesContrato.elementosMensajes("12 por enviar"))
        assertFalse(f.any { it["clave"] == "envio" })
        assertEquals(listOf("directos", "responder", "plantillas", "firma"), f.mapNotNull { it["clave"] })
        // Ningún rótulo se queda sin filas.
        assertEquals("seccion", f.first()["tipo"])
        assertEquals("directos", f[1]["clave"])
    }

    @Test fun laFilaDeAjustesYLosAvisos() {
        assertEquals("Encender", (Privado.fila(false)["boton"] as Map<*, *>)["texto"])
        assertEquals("Apagar", (Privado.fila(true)["boton"] as Map<*, *>)["texto"])
        assertTrue((Privado.fila(true)["sub"] as String).startsWith("Encendido"))
        limpio("el aviso", Privado.AVISO_TITULO)
        limpio("el aviso", Privado.AVISO_TEXTO)
    }
}
