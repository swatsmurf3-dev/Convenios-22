package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * MarcasHoyTest — lo que el gestor ya hizo hoy con cada cliente (v445):
 * vista, escrito y WhatsApp con su hora; qué manda; dónde iba y el siguiente.
 */
class MarcasHoyTest {

    private val zona: TimeZone = TimeZone.getTimeZone("America/Monterrey")
    private fun ms(d: Int, h: Int, min: Int = 0): Long = Calendar.getInstance(zona).apply {
        clear(); set(2026, 9, d, h, min, 0)
    }.timeInMillis
    private val ahora = ms(6, 11, 0)

    private fun cli(id: String, nombre: String, estado: String = "activo", zona: String = "centro") = ClientesGala.Cli(
        clienteId = id, nombre = nombre, numCliente = "01-01-0000$id", telefono = "834123456$id",
        zonaKey = zona, zonaTitulo = zona.replaceFirstChar { it.uppercase() }, estado = estado,
    )

    @Test fun anotarYLeer() {
        var g = MarcasHoy.anotar(null, "a", MarcasHoy.Tipo.VISTA, ms(6, 10, 47))
        g = MarcasHoy.anotar(g, "b", MarcasHoy.Tipo.WHATSAPP, ms(6, 10, 5))
        g = MarcasHoy.anotar(g, "a", MarcasHoy.Tipo.ESCRITO, ms(6, 10, 52))
        val m = MarcasHoy.leer(g)
        assertEquals(ms(6, 10, 47), m.getValue("a").vista)
        assertEquals(ms(6, 10, 52), m.getValue("a").escrito)
        assertEquals(ms(6, 10, 5), m.getValue("b").whatsapp)
        assertNull(m.getValue("b").vista)
        // Una hora más vieja no pisa a la nueva.
        val g2 = MarcasHoy.anotar(g, "a", MarcasHoy.Tipo.VISTA, ms(6, 9, 0))
        assertEquals(ms(6, 10, 47), MarcasHoy.leer(g2).getValue("a").vista)
        // Un texto roto no truena.
        assertTrue(MarcasHoy.leer("{no es json").isEmpty())
    }

    @Test fun elEscritoMandaSobreWhatsAppYVista() {
        val m = MarcasHoy.Marca(vista = ms(6, 10, 47), whatsapp = ms(6, 10, 5))
        assertEquals(MarcasHoy.Tipo.WHATSAPP, MarcasHoy.estado(m, null, false).tipo)
        assertEquals(MarcasHoy.Tipo.ESCRITO, MarcasHoy.estado(m, ms(6, 9, 58), false).tipo)
        assertEquals(ms(6, 9, 58), MarcasHoy.estado(m, ms(6, 9, 58), false).ms)
        // El Centro de envío de antes no trae hora: escrito sin hora.
        val c = MarcasHoy.estado(MarcasHoy.Marca(vista = ms(6, 10, 0)), null, true)
        assertEquals(MarcasHoy.Tipo.ESCRITO, c.tipo)
        assertNull(c.ms)
        assertEquals(MarcasHoy.Tipo.VISTA, MarcasHoy.estado(MarcasHoy.Marca(vista = ms(6, 10, 0)), null, false).tipo)
        assertEquals(MarcasHoy.NADA, MarcasHoy.estado(null, null, false))
    }

    @Test fun soloEscritoCuentaComoHecho() {
        assertTrue(MarcasHoy.Estado(MarcasHoy.Tipo.ESCRITO, null).hecho)
        // v452: abrir WhatsApp no es mandar (el número puede no tener WhatsApp).
        assertFalse(MarcasHoy.Estado(MarcasHoy.Tipo.WHATSAPP, 1L).hecho)
        assertFalse(MarcasHoy.Estado(MarcasHoy.Tipo.VISTA, 1L).hecho)
        assertFalse(MarcasHoy.NADA.hecho)
    }

    @Test fun losTextosConSuHora() {
        assertEquals("9:58", MarcasHoy.hora(ms(6, 9, 58), zona))
        assertEquals("10:05", MarcasHoy.hora(ms(6, 10, 5), zona))
        assertEquals("Escrito 10:42", MarcasHoy.texto(MarcasHoy.Estado(MarcasHoy.Tipo.ESCRITO, ms(6, 10, 42)), zona))
        assertEquals("Escrito", MarcasHoy.texto(MarcasHoy.Estado(MarcasHoy.Tipo.ESCRITO, null), zona))
        assertEquals("WhatsApp 10:05", MarcasHoy.texto(MarcasHoy.Estado(MarcasHoy.Tipo.WHATSAPP, ms(6, 10, 5)), zona))
        assertEquals("Vista 10:47", MarcasHoy.texto(MarcasHoy.Estado(MarcasHoy.Tipo.VISTA, ms(6, 10, 47)), zona))
        assertNull(MarcasHoy.texto(MarcasHoy.NADA, zona))
        assertEquals("Viste su ficha 10:47 · sin mensaje", MarcasHoy.fraseDondeIbas(MarcasHoy.Estado(MarcasHoy.Tipo.VISTA, ms(6, 10, 47)), zona))
        assertEquals("Le escribiste 10:42", MarcasHoy.fraseDondeIbas(MarcasHoy.Estado(MarcasHoy.Tipo.ESCRITO, ms(6, 10, 42)), zona))
        assertEquals("Aquí ibas", MarcasHoy.fraseDondeIbas(MarcasHoy.NADA, zona))
    }

    @Test fun elUltimoEnvioDeHoyEnLaMemoria() {
        val turnos = JsonJs.stringify(listOf(
            mapOf("quien" to "gestor", "fecha" to ms(5, 18, 0).toDouble(), "texto" to "ayer"),
            mapOf("quien" to "gestor", "fecha" to ms(6, 9, 58).toDouble(), "texto" to "hoy"),
            mapOf("quien" to "cliente", "fecha" to ms(6, 10, 30).toDouble(), "texto" to "contestó"),
        ))
        assertEquals(ms(6, 9, 58), MarcasHoy.ultimoEnvioHoy(turnos, ahora, zona))
        assertNull(MarcasHoy.ultimoEnvioHoy(null, ahora, zona))
        assertNull(MarcasHoy.ultimoEnvioHoy("[]", ahora, zona))
    }

    @Test fun elLugarSoloValeHoy() {
        val l = MarcasHoy.Lugar(ClientesGala.Lista.TODOS, null, null, "vencido", ClientesGala.Mensajes.TODOS,
            ClientesGala.Hoy.POR_ESCRIBIR, "b", ms(6, 10, 47))
        val g = MarcasHoy.guardarLugar(l)
        assertEquals(l, MarcasHoy.leerLugar(g, ahora, zona))
        assertNull(MarcasHoy.leerLugar(g, ms(7, 8, 0), zona))
        assertNull(MarcasHoy.leerLugar("{}", ahora, zona))
        assertNull(MarcasHoy.leerLugar(null, ahora, zona))
        // v469 · Guarda el filtro de la fila; uno guardado antes de la v469 abre en Todos.
        val conFiltro = l.copy(filtro = ClientesGala.Filtro.VOLVER)
        assertEquals(conFiltro, MarcasHoy.leerLugar(MarcasHoy.guardarLugar(conFiltro), ahora, zona))
        val viejo = g.replace(",\"filtro\":\"TODOS\"", "")
        assertTrue(!viejo.contains("filtro"))
        assertEquals(ClientesGala.Filtro.TODOS, MarcasHoy.leerLugar(viejo, ahora, zona)?.filtro)
    }

    @Test fun elSiguienteSinMarca() {
        val cs = listOf(cli("1", "Ana"), cli("2", "Beto"), cli("3", "Carla"), cli("4", "Dora"))
        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "", ClientesGala.Mensajes.TODOS, { false }, 4)
        val marcas = mapOf("1" to MarcasHoy.Estado(MarcasHoy.Tipo.ESCRITO, 1L), "2" to MarcasHoy.Estado(MarcasHoy.Tipo.VISTA, 2L),
            "3" to MarcasHoy.Estado(MarcasHoy.Tipo.WHATSAPP, 3L))
        val estado = { c: ClientesGala.Cli -> marcas[c.clienteId] ?: MarcasHoy.NADA }
        // Desde Beto (visto), el siguiente sin ninguna marca es Dora.
        assertEquals("4", MarcasHoy.siguiente(r.items, "2", estado)?.clienteId)
        // Si el cliente ya no está en la lista, el primero sin marca.
        assertEquals("4", MarcasHoy.siguiente(r.items, "x", estado)?.clienteId)
        // Después del último, nadie.
        assertNull(MarcasHoy.siguiente(r.items, "4", estado))
        assertTrue(MarcasHoy.posicion(r.items, "3") > MarcasHoy.posicion(r.items, "2"))
        assertEquals(-1, MarcasHoy.posicion(r.items, "x"))
    }

    @Test fun lasPestanasDeHoy() {
        val cs = listOf(cli("1", "Ana", "vencido"), cli("2", "Beto"), cli("3", "Carla", "vencido"), cli("1", "Ana", "vencido").copy(eco = true))
        val hecho = { c: ClientesGala.Cli -> c.clienteId == "1" }
        val n = ClientesGala.cuentaHoy(ClientesGala.Lista.TODOS, cs, "", ClientesGala.Mensajes.TODOS, { false }, hecho)
        assertEquals(ClientesGala.CuentaHoy(3, 2, 1), n)
        val v = ClientesGala.cuentaHoy(ClientesGala.Lista.TODOS, cs, "vencido", ClientesGala.Mensajes.TODOS, { false }, hecho)
        assertEquals(ClientesGala.CuentaHoy(2, 1, 1), v)
        val por = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "", ClientesGala.Mensajes.TODOS, { false }, 3,
            ClientesGala.Hoy.POR_ESCRIBIR, hecho)
        assertEquals(listOf("2", "3"), por.items.filterIsInstance<ClientesGala.Item.Renglon>().map { it.cli.clienteId })
        assertEquals("Por escribir", por.titulo)
        val esc = ClientesGala.armar(ClientesGala.Lista.TODOS, emptyList(), null, null, "", "", ClientesGala.Mensajes.TODOS, { false }, 3,
            ClientesGala.Hoy.ESCRITOS, hecho)
        assertEquals("Todavía nadie hoy", esc.vacioTitulo)
        assertTrue(esc.vacioTexto.isNotEmpty())
    }

    @Test fun laCuentaDeCadaGrupo() {
        val cs = listOf(cli("1", "Ana"), cli("2", "Alma"), cli("3", "Beto"))
        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "", ClientesGala.Mensajes.TODOS, { false }, 3)
        val g = MarcasHoy.hechosPorGrupo(r.items) { it.clienteId == "1" }
        assertEquals(listOf(1 to 2, 0 to 1), g.values.toList())
        assertEquals("1 de 2 escritos", MarcasHoy.cuentaGrupo(1, 2))
        assertEquals("4 de 15 escritos", MarcasHoy.cuentaGrupo(4, 15))
        assertNull(MarcasHoy.cuentaGrupo(0, 15))
    }

    // ── v454 · El seguimiento ────────────────────────────────────────

    @Test fun seguimientoCuandoToca() {
        val escrito = MarcasHoy.Estado(MarcasHoy.Tipo.ESCRITO, ms(6, 10, 42))
        // Antes de los 20 minutos todavía no; desde el minuto 20, sí.
        assertFalse(MarcasHoy.tocaSeguimiento(escrito, ms(6, 11, 1), zona))
        assertTrue(MarcasHoy.tocaSeguimiento(escrito, ms(6, 11, 2), zona))
        assertTrue(MarcasHoy.tocaSeguimiento(escrito, ms(6, 15, 30), zona))
        // Después de las 21:00 ya no se contacta.
        assertFalse(MarcasHoy.tocaSeguimiento(escrito, ms(6, 21, 0), zona))
        // Un mensaje de las 20:45: el seguimiento caería a las 21:05.
        assertFalse(MarcasHoy.tocaSeguimiento(MarcasHoy.Estado(MarcasHoy.Tipo.ESCRITO, ms(6, 20, 45)), ms(6, 20, 59), zona))
        // Sin hora (el Centro de antes), de otro día, o que no es Escrito: no.
        assertFalse(MarcasHoy.tocaSeguimiento(MarcasHoy.Estado(MarcasHoy.Tipo.ESCRITO, null), ahora, zona))
        assertFalse(MarcasHoy.tocaSeguimiento(MarcasHoy.Estado(MarcasHoy.Tipo.ESCRITO, ms(5, 10, 0)), ahora, zona))
        assertFalse(MarcasHoy.tocaSeguimiento(MarcasHoy.Estado(MarcasHoy.Tipo.WHATSAPP, ms(6, 9, 0)), ahora, zona))
        assertFalse(MarcasHoy.tocaSeguimiento(MarcasHoy.Estado(MarcasHoy.Tipo.VISTA, ms(6, 9, 0)), ahora, zona))
    }

    @Test fun lineaDelRenglon() {
        val escrito = MarcasHoy.Estado(MarcasHoy.Tipo.ESCRITO, ms(6, 10, 42))
        val solo = MarcasHoy.Linea("Escrito 10:42", MarcasHoy.Icono.PALOMITA, true, "Escrito 10:42")
        // Sin la pestaña «Escritos hoy», la marca sola aunque ya toque.
        assertEquals(solo, MarcasHoy.linea(escrito, ms(6, 11, 5), zona, conSeguimiento = false))
        // En «Escritos hoy»: la marca hasta el minuto 20, luego «Toca seguimiento».
        assertEquals(solo, MarcasHoy.linea(escrito, ms(6, 10, 45), zona, conSeguimiento = true))
        assertEquals(MarcasHoy.Linea("Toca seguimiento", MarcasHoy.Icono.RELOJ, true, "Escrito 10:42, toca seguimiento", toca = true),
            MarcasHoy.linea(escrito, ms(6, 11, 5), zona, conSeguimiento = true))
        // Del Centro de antes, sin hora: «Escrito» y nada más.
        assertEquals(MarcasHoy.Linea("Escrito", MarcasHoy.Icono.PALOMITA, true, "Escrito"),
            MarcasHoy.linea(MarcasHoy.Estado(MarcasHoy.Tipo.ESCRITO, null), ahora, zona, conSeguimiento = true))
        assertEquals(MarcasHoy.Linea("Vista 10:47", MarcasHoy.Icono.OJO, false, "Vista 10:47"),
            MarcasHoy.linea(MarcasHoy.Estado(MarcasHoy.Tipo.VISTA, ms(6, 10, 47)), ahora, zona, conSeguimiento = true))
        assertEquals(MarcasHoy.Linea("WhatsApp 10:05", MarcasHoy.Icono.WHATSAPP, false, "WhatsApp 10:05"),
            MarcasHoy.linea(MarcasHoy.Estado(MarcasHoy.Tipo.WHATSAPP, ms(6, 10, 5)), ahora, zona, conSeguimiento = false))
        assertNull(MarcasHoy.linea(MarcasHoy.NADA, ahora, zona, conSeguimiento = true))
    }

    @Test fun marcaDesdeIntentos() {
        // v465 · Lo que llega de otro teléfono: solo lo de hoy, la hora más nueva de cada tipo; el recado no es marca.
        val E = Contacto.Tipo.ESCRITO
        val l = listOf(
            Contacto.Intento(E, ms(5, 18, 0)),                         // ayer: no cuenta
            Contacto.Intento(Contacto.Tipo.VISTA, ms(6, 9, 0)),
            Contacto.Intento(E, ms(6, 10, 0)),
            Contacto.Intento(E, ms(6, 10, 42)),
            Contacto.Intento(Contacto.Tipo.RECADO, ms(6, 10, 50), "Ana"),
        )
        assertEquals(MarcasHoy.Marca(vista = ms(6, 9, 0), escrito = ms(6, 10, 42)), MarcasHoy.deIntentos(l, ahora, zona))
        assertNull(MarcasHoy.deIntentos(l.take(1), ahora, zona))
        assertNull(MarcasHoy.deIntentos(listOf(Contacto.Intento(Contacto.Tipo.RECADO, ms(6, 9, 0))), ahora, zona))
        // Unir: la más nueva de cada tipo; con una sola, esa.
        val a = MarcasHoy.Marca(vista = ms(6, 9, 0), escrito = ms(6, 10, 0))
        val b = MarcasHoy.Marca(escrito = ms(6, 10, 42), whatsapp = ms(6, 8, 0))
        assertEquals(MarcasHoy.Marca(ms(6, 9, 0), ms(6, 10, 42), ms(6, 8, 0)), MarcasHoy.unir(a, b))
        assertEquals(a, MarcasHoy.unir(a, null))
        assertEquals(b, MarcasHoy.unir(null, b))
        assertNull(MarcasHoy.unir(null, null))
    }
}
