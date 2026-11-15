package mx.controla.convau

import mx.controla.convau.ConversacionWhatsApp.Nodo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * v523 · ConversacionWhatsAppTest — quién escribió, la hora y el día de un chat de WhatsApp
 * (ConversacionWhatsApp) y lo que enseña la ficha (LectorWhatsAppEstado). Una pantalla de
 * 1080 × 2400 inventada; nombres, números y mensajes inventados.
 */
class ConversacionWhatsAppTest {

    private val ANCHO = 1080
    private val ALTO = 2400
    private val HOY = "2026-11-15" // domingo

    private fun t(texto: String, id: String, l: Int, a: Int, r: Int, b: Int, desc: String = "") =
        Nodo(texto, desc, "com.whatsapp:id/$id", l, a, r, b)

    private val titulo = t("Rosa Martínez Soto (Conv·AU)", "conversation_contact_name", 200, 80, 760, 140)

    /** Un mensaje del cliente: a la izquierda y sin palomitas. */
    private fun suyo(texto: String, y: Int, hora: String, ancho: Int = 540) = listOf(
        t(texto, "message_text", 60, y, 60 + ancho, y + 60),
        t(hora, "date", 60 + ancho - 130, y + 62, 60 + ancho, y + 100),
    )

    /** Un mensaje tuyo: a la derecha y con su estado (las palomitas). */
    private fun tuyo(texto: String, y: Int, hora: String, estado: String = "Leído", ancho: Int = 540) = listOf(
        t(texto, "message_text", 1020 - ancho, y, 960, y + 60),
        t(hora, "date", 840, y + 62, 950, y + 100),
        Nodo("", estado, "com.whatsapp:id/status", 958, y + 62, 1010, y + 100),
    )

    private fun pantalla(vararg partes: List<Nodo>) = listOf(titulo) + partes.flatMap { it }

    @Test fun lasHoras() {
        assertEquals("23:05", ConversacionWhatsApp.hora("11:05 p. m."))
        assertEquals("00:30", ConversacionWhatsApp.hora("12:30 a. m."))
        assertEquals("12:10", ConversacionWhatsApp.hora("12:10 p.m."))
        assertEquals("09:07", ConversacionWhatsApp.hora("9:07"))
        assertNull(ConversacionWhatsApp.hora("25:00"))
        assertNull(ConversacionWhatsApp.hora("Hola 9:07"))
    }

    @Test fun losDiasDeLasEtiquetas() {
        assertEquals("2026-11-15", ConversacionWhatsApp.fechaDeEtiqueta("HOY", HOY))
        assertEquals("2026-11-14", ConversacionWhatsApp.fechaDeEtiqueta("Ayer", HOY))
        assertEquals("2026-11-13", ConversacionWhatsApp.fechaDeEtiqueta("VIERNES", HOY))
        assertEquals("2026-11-12", ConversacionWhatsApp.fechaDeEtiqueta("jueves", HOY))
        assertEquals("2026-11-11", ConversacionWhatsApp.fechaDeEtiqueta("MIÉRCOLES", HOY))
        assertEquals("2026-11-12", ConversacionWhatsApp.fechaDeEtiqueta("12 DE NOVIEMBRE DE 2026", HOY))
        assertEquals("2025-12-03", ConversacionWhatsApp.fechaDeEtiqueta("3 de diciembre", HOY)) // aún no llega: el año pasado
        assertEquals("2026-11-12", ConversacionWhatsApp.fechaDeEtiqueta("12/11/2026", HOY))
        assertNull(ConversacionWhatsApp.fechaDeEtiqueta("Hola", HOY))
        assertNull(ConversacionWhatsApp.fechaDeEtiqueta("31 de febrero de 2026", HOY))
    }

    @Test fun distingueQuienEscribioConSuDiaYHora() {
        val l = ConversacionWhatsApp.leer(pantalla(
            listOf(t("AYER", "conversation_row_date_divider", 480, 300, 600, 350)),
            suyo("¿Cuánto es lo de esta semana?", 380, "6:40 p. m."),
            tuyo("Son $780, ¿a qué hora paso mañana?", 520, "6:45 p. m."),
            listOf(t("HOY", "conversation_row_date_divider", 480, 700, 600, 750)),
            suyo("Ya le deposito el viernes", 800, "11:10 a. m."),
        ), ANCHO, ALTO, HOY)
        assertEquals("Rosa Martínez Soto (Conv·AU)", l.titulo)
        assertEquals(3, l.mensajes.size)
        val (a, b, c) = l.mensajes
        assertTrue(a.deCliente); assertEquals("2026-11-14", a.fecha); assertEquals("18:40", a.hora)
        assertFalse(b.deCliente); assertEquals("Son $780, ¿a qué hora paso mañana?", b.texto)
        assertTrue(c.deCliente); assertEquals("2026-11-15", c.fecha); assertEquals("11:10", c.hora)
        assertEquals(emptyList<String>(), l.descartes)
    }

    @Test fun siLasDosSenalesNoCoincidenSeDescarta() {
        // A la derecha sin palomitas, y a la izquierda con palomitas: no se le atribuye a nadie.
        val derechaSin = tuyo("Mensaje raro", 400, "9:00 a. m.").filter { it.idCorto != "status" }
        val izquierdaCon = suyo("Otro raro", 600, "9:05 a. m.") + Nodo("", "Leído", "com.whatsapp:id/status", 600, 662, 640, 700)
        val l = ConversacionWhatsApp.leer(pantalla(derechaSin, izquierdaCon), ANCHO, ALTO, HOY)
        assertEquals(0, l.mensajes.size)
        assertEquals(listOf("a la derecha sin palomitas", "a la izquierda con palomitas"), l.descartes)
    }

    @Test fun unMensajeLargoTambienSeSabeDeQueLadoEs() {
        val l = ConversacionWhatsApp.leer(pantalla(
            suyo("Mire, esta semana se me juntaron varias cosas y no he podido, pero el viernes me pagan y le aviso", 400, "8:00 a. m.", ancho = 860),
            tuyo("Entiendo, el viernes le escribo para quedar en la hora y paso a su domicilio por el abono", 700, "8:05 a. m.", ancho = 860),
        ), ANCHO, ALTO, HOY)
        assertEquals(listOf(true, false), l.mensajes.map { it.deCliente })
    }

    @Test fun sinEtiquetaALaVistaLaFechaNoSeInventa() {
        val l = ConversacionWhatsApp.leer(pantalla(suyo("Ok", 400, "10:00 a. m.", ancho = 200)), ANCHO, ALTO, HOY)
        assertEquals("", l.mensajes.single().fecha)
        assertEquals("Cliente · (fecha no segura) 10:00 — Ok", ConversacionWhatsApp.renglon(l.mensajes.single(), HOY))
    }

    @Test fun editadoBorradoAudioYAvisos() {
        val editado = tuyo("Paso a las 5", 400, "9:00 a. m.") + t("Editado", "edited", 720, 462, 830, 500)
        val borrado = suyo("Se eliminó este mensaje", 600, "9:10 a. m.")
        val audio = listOf(
            Nodo("", "Mensaje de voz, 0:12", "com.whatsapp:id/voice_note", 60, 800, 600, 860),
            t("9:20 a. m.", "date", 470, 862, 600, 900),
        )
        val cifrado = listOf(t("Los mensajes y las llamadas están cifrados de extremo a extremo.", "info", 30, 250, 1050, 330))
        val sinHora = listOf(t("Tú", "quoted_title", 80, 1000, 300, 1040))
        val l = ConversacionWhatsApp.leer(pantalla(cifrado, editado, borrado, audio, sinHora), ANCHO, ALTO, HOY)
        assertEquals(3, l.mensajes.size)
        assertTrue(l.mensajes[0].editado); assertFalse(l.mensajes[0].deCliente)
        assertTrue(l.mensajes[1].borrado); assertEquals("", l.mensajes[1].texto)
        assertEquals("audio", l.mensajes[2].tipo); assertTrue(l.mensajes[2].deCliente)
        assertEquals(listOf("aviso de WhatsApp", "sin hora (¿una cita o un nombre?)"), l.descartes)
        assertEquals("Cliente · (fecha no segura) 09:10 — (borrado)", ConversacionWhatsApp.renglon(l.mensajes[1], HOY))
    }

    @Test fun elTextoSeRecortaYLaCajaDeEscribirNoCuenta() {
        val largo = "a".repeat(500)
        val caja = listOf(t("Mensaje", "entry", 100, 2250, 900, 2330))
        val l = ConversacionWhatsApp.leer(pantalla(suyo(largo, 400, "9:00"), caja), ANCHO, ALTO, HOY)
        assertEquals(ConversacionWhatsApp.MAX_TEXTO, l.mensajes.single().texto.length)
    }

    @Test fun elChatEsDelCliente() {
        assertTrue(ConversacionWhatsApp.esDelCliente("Rosa Martínez Soto (Conv·AU)", "ROSA MARTINEZ SOTO", "8340000001"))
        assertTrue(ConversacionWhatsApp.esDelCliente("Rosa Martinez Soto", "Rosa Martínez Soto", null))
        assertTrue(ConversacionWhatsApp.esDelCliente("Rosa Martínez S…", "Rosa Martínez Soto", null))
        assertTrue(ConversacionWhatsApp.esDelCliente("+52 834 000 0001", "Otro Nombre", "8340000001"))
        assertFalse(ConversacionWhatsApp.esDelCliente("Rosa M…", "Rosa Martínez Soto", null)) // muy corto para saber
        assertFalse(ConversacionWhatsApp.esDelCliente("Juan Pérez (Conv·AU)", "Rosa Martínez Soto", "8340000001"))
        assertFalse(ConversacionWhatsApp.esDelCliente("", "Rosa Martínez Soto", "8340000001"))
    }

    // ── LectorWhatsAppEstado ────────────────────────────────────────

    private val T0 = 1_763_200_000_000L

    @Test fun elChatEsperadoDuraDiezMinutos() {
        LectorWhatsAppEstado.armar("-K1", "Rosa Martínez Soto", "8340000001", T0)
        assertEquals("-K1", LectorWhatsAppEstado.vigente(T0 + 9 * 60_000L)?.clave)
        assertNull(LectorWhatsAppEstado.vigente(T0 + 11 * 60_000L))
    }

    @Test fun deOtroChatNoSeGuardaNada() {
        val e = LectorWhatsAppEstado.Esperado("-K1", "Rosa Martínez Soto", "8340000001", T0 + 600_000L)
        val nodos = listOf(t("Juan Pérez (Conv·AU)", "conversation_contact_name", 200, 80, 760, 140)) + suyo("Hola", 400, "9:00")
        val lectura = ConversacionWhatsApp.leer(nodos, ANCHO, ALTO, HOY)
        val v = LectorWhatsAppEstado.aGuardar(e, lectura, nodos, HOY, T0)
        assertFalse(v.coincide)
        assertTrue(v.lectura.mensajes.isEmpty() && v.nodos.isEmpty())
        assertEquals(listOf("Hace un momento se abrió un chat que no es de este cliente («Juan Pérez (Conv·AU)»): no se leyó nada."),
            LectorWhatsAppEstado.renglones(v, T0 + 20_000L))
    }

    @Test fun laFichaDiceLoQueLeyoYNuncaQuedaVacia() {
        val e = LectorWhatsAppEstado.Esperado("-K1", "Rosa Martínez Soto", "8340000001", T0 + 600_000L)
        val nodos = pantalla(listOf(t("HOY", "conversation_row_date_divider", 480, 300, 600, 350)),
            suyo("Ya le deposito el viernes", 400, "11:10 a. m."), tuyo("Perfecto", 600, "11:12 a. m."))
        val v = LectorWhatsAppEstado.aGuardar(e, ConversacionWhatsApp.leer(nodos, ANCHO, ALTO, HOY), nodos, HOY, T0)
        assertEquals(listOf(
            "Hace 3 min · «Rosa Martínez Soto (Conv·AU)»",
            "2 mensajes: 1 del cliente y 1 tuyos.",
            "Cliente · hoy 11:10 — Ya le deposito el viernes",
            "Tú · hoy 11:12 — Perfecto",
            "Descartados: ninguno",
        ), LectorWhatsAppEstado.renglones(v, T0 + 3 * 60_000L))
        assertTrue(LectorWhatsAppEstado.copia(v, T0).contains("PANTALLA (id | texto | descripción | caja)\nconversation_contact_name | Rosa Martínez Soto (Conv·AU) |"))
        val vacio = LectorWhatsAppEstado.aGuardar(e, ConversacionWhatsApp.leer(listOf(titulo), ANCHO, ALTO, HOY), listOf(titulo), HOY, T0)
        assertEquals("Se abrió su chat, pero no se reconoció ningún mensaje en la pantalla.", LectorWhatsAppEstado.renglones(vacio, T0)[1])
    }
}
