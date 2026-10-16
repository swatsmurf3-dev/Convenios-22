package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * HoyContactoTest — Hoy por contacto (v455): la ruta arriba, las zonas por
 * contactar, quién se queda fuera y los convenios de hoy.
 */
class HoyContactoTest {

    private val zona: TimeZone = TimeZone.getTimeZone("America/Monterrey")
    private fun ms(d: Int, h: Int, min: Int = 0): Long = Calendar.getInstance(zona).apply {
        clear(); set(2026, 9, d, h, min, 0)
    }.timeInMillis
    private val ahora = ms(6, 12, 0)
    private val E = Contacto.Tipo.ESCRITO
    private val V = Contacto.Tipo.VISTA
    private val W = Contacto.Tipo.WHATSAPP

    private fun cli(id: String, nombre: String, zona: String = "Centro", tel: String = "8341234567",
                    estado: String = "ruta", noContactable: Boolean = false) =
        HoyContacto.Cli(id, nombre, "01-01-0000-$id", "Calle $id", tel, zona, zona, estado, noContactable)

    private fun parada(id: String, orden: Int) =
        HoyGala.Parada(id, orden.toString(), "Parada $id", "01-01-$id", "Centro · 40 días", "$500", true, "pago requerido", "8340000000")

    private fun conv(id: String, nombre: String, cobrado: Boolean = false) = HoyGala.Cliente(
        id, nombre, "CV", "01-$id", "Calle", true, "8341111111", emptyList(), false, cobrado, if (cobrado) "Cobrado hoy" else "")

    private fun base(paradas: List<HoyGala.Parada>, zonas: List<HoyGala.Zona> = emptyList()) = HoyGala.Dia(
        rotuloFecha = "Martes · 6 de octubre", diaNombre = "Martes", vacio = false, titulo = "Hoy te esperan", detalle = null,
        total = 0, unidad = "clientes", cobrados = 0, porCobrar = 0, deRuta = 0, vencidos = 0, anillo = "DE 0",
        renglones = emptyList(), zonas = zonas, zonasTexto = "", paradas = paradas,
    )

    @Test fun rutaArribaYZonasPorContactar() {
        val clientes = listOf(
            cli("p1", "Parada Uno"), cli("p2", "Parada Dos"), cli("p3", "Parada Tres"),
            cli("a", "Ana Nunca", zona = "Centro"),
            cli("b", "Beto Viejo", zona = "Centro"),
            cli("c", "Caro Reciente", zona = "Centro"),
            cli("d", "Dora Hoy", zona = "Centro"),
            cli("e", "Elsa Mainero", zona = "Mainero"),
            cli("f", "Fito Sin Tel", zona = "Mainero", tel = ""),
            cli("g", "Gaby Liquidada", zona = "Mainero", estado = "liquidado"),
            cli("h", "Hugo No", zona = "Mainero", noContactable = true),
            cli("i", "Iris Revisada", zona = "Pedro Sosa"),
        )
        val intentos = mapOf(
            "p1" to listOf(Contacto.Intento(E, ms(6, 10, 0))),
            "p2" to listOf(Contacto.Intento(W, ms(6, 10, 5))),
            "b" to listOf(Contacto.Intento(E, ms(30 - 30 + 1, 9, 0))),   // jueves 1: ya descansó
            "c" to listOf(Contacto.Intento(E, ms(5, 9, 0))),             // ayer: descansa
            "d" to listOf(Contacto.Intento(E, ms(6, 11, 0))),            // hoy: revisado y contactado
            "i" to listOf(Contacto.Intento(V, ms(6, 9, 30))),            // vio su ficha hoy
        )
        val d = HoyContacto.armar(base(listOf(parada("p1", 1), parada("p2", 2), parada("p3", 3))), clientes,
            { id, _ -> intentos[id] ?: emptyList() }, ahora, zona)

        assertTrue(d.contacto)
        assertEquals("Ya puedes contactar", d.zonasTitulo)
        // El anillo: 1 contactado de 3 paradas; te faltan 1; revisadas sin mensaje 1.
        assertEquals(1, d.anilloHechos)
        assertEquals(3, d.anilloTotal)
        assertEquals(listOf(HoyGala.Tipo.CONTACTADOS, HoyGala.Tipo.TE_FALTAN, HoyGala.Tipo.REVISADOS), d.renglones.map { it.tipo })
        assertEquals(listOf(1, 1, 1), d.renglones.map { it.valor })
        assertTrue(d.renglones[1].tocable)

        // Centro: Ana (nunca) y Beto (jueves 1) por contactar, en ese orden; Dora revisada; Caro descansa.
        val centro = d.zonas.first { it.clave == "Centro" }
        assertEquals(listOf("Ana Nunca", "Beto Viejo"), centro.porVisitar.map { it.nombre })
        assertEquals("Sin intentos", centro.porVisitar[0].nota)
        assertTrue(centro.porVisitar[1].nota.startsWith("Último intento: jueves 1"))
        assertEquals(listOf("Dora Hoy"), centro.cobrados.map { it.nombre })
        assertEquals("Escrito 11:00", centro.cobrados[0].nota)
        assertTrue(centro.cobrados[0].notaOro)
        assertTrue(centro.porContacto)

        // Mainero: solo Elsa (sin tel., liquidada y «no contactar» fuera).
        val mainero = d.zonas.first { it.clave == "Mainero" }
        assertEquals(listOf("Elsa Mainero"), mainero.porVisitar.map { it.nombre })

        // Pedro Sosa: Iris vio su ficha hoy: revisada, zona lista y al final.
        val sosa = d.zonas.first { it.clave == "Pedro Sosa" }
        assertTrue(sosa.lista)
        assertEquals("Pedro Sosa", d.zonas.last().clave)

        // Cifra grande: 1 parada sin revisar + 3 por contactar en las zonas.
        assertEquals(4, d.total)
        assertEquals("Hoy puedes contactar a", d.titulo)
        assertEquals("3 en 2 zonas", d.zonasTexto)
        // Las paradas no se repiten en las zonas.
        assertFalse(d.zonas.flatMap { it.porVisitar + it.cobrados }.any { it.clienteId.startsWith("p") })
    }

    @Test fun conveniosDeHoyAlFinalYSinRepetir() {
        val zonaConv = HoyGala.Zona("Centro", "Centro", false,
            listOf(conv("k", "Karla Convenio"), conv("r", "Ruta De Hoy").copy(ruta = true)), listOf(conv("m", "Mario Pagó", cobrado = true)))
        val clientes = listOf(cli("k", "Karla Convenio", estado = "activo"), cli("m", "Mario Pagó", estado = "activo"), cli("n", "Nora", estado = "vencido"))
        val d = HoyContacto.armar(base(emptyList(), listOf(zonaConv)), clientes, { _, _ -> emptyList() }, ahora, zona)
        val conv = d.zonas.last()
        assertEquals(HoyContacto.CLAVE_CONVENIOS, conv.clave)
        assertEquals(listOf("Karla Convenio"), conv.porVisitar.map { it.nombre })
        assertEquals(listOf("Mario Pagó"), conv.cobrados.map { it.nombre })
        assertFalse(conv.porContacto)
        // Karla y Mario no se repiten; Nora sí está por contactar.
        assertEquals(listOf("Nora"), d.zonas.first().porVisitar.map { it.nombre })
        // Sin ruta: el anillo cuenta los contactados de hoy de todos.
        assertEquals(listOf(HoyGala.Tipo.CONTACTADOS), d.renglones.map { it.tipo })
    }

    @Test fun marcaDelRevisado() {
        val hoy = listOf(Contacto.Intento(V, ms(6, 9, 0)), Contacto.Intento(W, ms(6, 10, 5)))
        assertEquals(Triple("WhatsApp 10:05 · sin mensaje", MarcasHoy.Icono.WHATSAPP, false), HoyContacto.marcaDeHoy(hoy, zona))
        assertEquals("Escrito 10:42", HoyContacto.marcaDeHoy(hoy + Contacto.Intento(E, ms(6, 10, 42)), zona).first)
        assertEquals("Vista 9:00 · sin mensaje", HoyContacto.marcaDeHoy(hoy.take(1), zona).first)
    }

    @Test fun sinDeudaFueraDePorContactar() {
        // Hoy martes 6: «hasta el 7» vigente; «hasta el 6» ya se acabó (hoy es su día de pago).
        val clientes = listOf(
            cli("p1", "Parada Sin Deuda").copy(sinDeudaHasta = "7/10/2026"),
            cli("a", "Ana Sin Deuda").copy(sinDeudaHasta = "7/10/2026"),
            cli("b", "Beto Ya Vuelve").copy(sinDeudaHasta = "6/10/2026"),
        )
        val d = HoyContacto.armar(base(listOf(parada("p1", 1))), clientes, { _, _ -> emptyList() }, ahora, zona)
        assertEquals(listOf("Beto Ya Vuelve"), d.zonas.flatMap { it.porVisitar }.map { it.nombre })
        assertEquals("SIN DEUDA · hasta mié 7", d.paradas[0].sinDeuda)
        // La parada sin deuda cuenta como revisada: no falta.
        assertEquals(listOf(0, 0, 1), d.renglones.map { it.valor })
        // Con el interruptor apagado, como antes.
        val d2 = HoyContacto.armar(base(listOf(parada("p1", 1))), clientes, { _, _ -> emptyList() }, ahora, zona, conSinDeuda = false)
        assertEquals(2, d2.zonas.flatMap { it.porVisitar }.size)
        assertEquals("", d2.paradas[0].sinDeuda)
    }

    @Test fun paraEscribirHoy() {
        // Martes 6: dos apartados para hoy (a uno ya le escribió hoy), uno de antes y uno para mañana.
        // (Con EscribirManana.HASTA_QUITARLO, la v480.)
        val marca = { el: String, d: Int -> EscribirManana.Marca(el, ms(d, 22, 0)) }
        val clientes = listOf(
            cli("a", "Ana").copy(escribir = marca("6/10/2026", 5)),
            cli("b", "Beto").copy(escribir = marca("6/10/2026", 5)),
            cli("c", "Caro").copy(escribir = marca("5/10/2026", 4)),
            cli("d", "Dora").copy(escribir = marca("7/10/2026", 6)),
            cli("e", "Elsa"),
        )
        val intentos = mapOf("b" to listOf(Contacto.Intento(E, ms(6, 10, 0))))
        val d = HoyContacto.armar(base(emptyList()), clientes, { id, _ -> intentos[id] ?: emptyList() }, ahora, zona, conEscribir = true)
        // v480 · Hasta quitarlos: los cuatro cuentan desde que se apartan (Dora también); Beto, ya escrito.
        assertEquals(EscribirManana.Resumen(3, 1, 0, null), d.escribir)
        // Sin el interruptor, o sin nadie apartado, no hay renglón.
        assertEquals(null, HoyContacto.armar(base(emptyList()), clientes, { _, _ -> emptyList() }, ahora, zona).escribir)
        assertEquals(null, HoyContacto.armar(base(emptyList()), listOf(cli("e", "Elsa")), { _, _ -> emptyList() }, ahora, zona,
            conEscribir = true).escribir)
        // v480 · Apartado en la noche para mañana: ya sale en el renglón.
        val soloManana = listOf(cli("d", "Dora").copy(escribir = marca("7/10/2026", 6)))
        assertEquals(EscribirManana.Resumen(1, 0, 0, null),
            HoyContacto.armar(base(emptyList()), soloManana, { _, _ -> emptyList() }, ahora, zona, conEscribir = true).escribir)
        // La marca llega de la cartera cruda.
        val crudos = listOf("x" to mapOf<String, Any?>("nombre" to "Xóchitl", "escribirManana" to mapOf("el" to "6/10/2026", "ms" to 5L)))
        assertEquals(EscribirManana.Marca("6/10/2026", 5L), HoyContacto.clientes(crudos, ahora).single().escribir)
    }

    @Test fun avisoSinCartera() {
        // La causa se distingue: sin sesión nativa dice qué hacer y lo que cuesta; con sesión, que está llegando.
        val sin = HoyContacto.avisoSinCartera(sesionNativa = false)
        assertTrue(sin.contains("sesión nativa"))
        assertTrue(sin.contains("Herramientas → Cambiar de gestor"))
        assertTrue(sin.contains("entra con tu contraseña"))
        assertTrue(sin.contains("se borra la memoria de los mensajes"))
        val con = HoyContacto.avisoSinCartera(sesionNativa = true)
        assertTrue(con.startsWith("Todavía no llega tu cartera"))
        assertFalse(con.contains("contraseña"))
    }

    @Test fun todoRevisado() {
        val clientes = listOf(cli("a", "Ana"))
        val d = HoyContacto.armar(base(emptyList()), clientes,
            { _, _ -> listOf(Contacto.Intento(E, ms(6, 9, 0))) }, ahora, zona)
        assertEquals(0, d.total)
        assertFalse(d.conCifra)
        assertEquals("Por hoy ya está", d.titulo)
        assertTrue(d.detalle!!.isNotBlank())
    }

    @Test fun clientesDeLaCartera() {
        val crudos = listOf(
            "k1" to mapOf<String, Any?>("nombre" to "  Ana  Pérez ", "numCliente" to "01-01-1", "telefono" to "834 123 4567",
                "domicilio" to "C.  Hidalgo   10", "zona" to "Centro", "tipo" to "ruta", "noContactable" to true),
            "k2" to mapOf<String, Any?>("nombre" to "Beto", "zona" to "", "telefono" to "sin", "tipo" to "ruta"),
        )
        val l = HoyContacto.clientes(crudos, ahora)
        assertEquals("Centro", l[0].zonaKey)
        assertEquals("C. Hidalgo 10", l[0].domicilio)
        assertEquals("ruta", l[0].estado)
        assertTrue(l[0].noContactable)
        assertEquals(CarteraContrato.SIN_ZONA, l[1].zonaKey)
        assertEquals("Sin zona", l[1].zonaTitulo)
        assertEquals("", l[1].telefono)
    }
}
