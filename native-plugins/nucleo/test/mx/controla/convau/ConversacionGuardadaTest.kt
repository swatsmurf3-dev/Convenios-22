package mx.controla.convau

import mx.controla.convau.ConversacionWhatsApp.Mensaje
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * v524 · ConversacionGuardadaTest — juntar lo leído con lo guardado sin duplicar, cuánto se
 * guarda, cómo va en Firebase y lo que va a «Negociar» (ConversacionGuardada). Mensajes inventados.
 */
class ConversacionGuardadaTest {

    private val HOY = "2026-11-15"
    private fun c(t: String, h: String, f: String = HOY) = Mensaje(true, t, h, f)
    private fun yo(t: String, h: String, f: String = HOY) = Mensaje(false, t, h, f)

    private val base = listOf(yo("¿A qué hora paso mañana?", "10:00"), c("Ya le deposito el viernes", "11:10"), yo("Perfecto", "11:12"))

    @Test fun laPrimeraVezSeGuardaTodo() {
        assertEquals(base, ConversacionGuardada.juntar(emptyList(), base, HOY))
    }

    @Test fun abrirOtraVezElMismoChatNoDuplicaNiEscribe() {
        assertNull(ConversacionGuardada.juntar(base, base, HOY))
        assertNull(ConversacionGuardada.juntar(base, base.takeLast(2), HOY))
    }

    @Test fun loNuevoSeAgregaAlFinal() {
        val vistos = listOf(c("Ya le deposito el viernes", "11:10"), yo("Perfecto", "11:12"), c("Ok gracias", "11:15"))
        assertEquals(base + c("Ok gracias", "11:15"), ConversacionGuardada.juntar(base, vistos, HOY))
    }

    @Test fun dosOkDelMismoMinutoSonDos() {
        val guardado = listOf(yo("¿Le parece a las 5?", "09:00"), c("Ok", "09:01"))
        val vistos = listOf(yo("¿Le parece a las 5?", "09:00"), c("Ok", "09:01"), c("Ok", "09:01"))
        assertEquals(guardado + c("Ok", "09:01"), ConversacionGuardada.juntar(guardado, vistos, HOY))
        // Y al volver a abrirlo con los dos, ya no cambia.
        assertNull(ConversacionGuardada.juntar(guardado + c("Ok", "09:01"), vistos, HOY))
    }

    @Test fun elEditadoCambiaSuTextoYElBorradoSeMarca() {
        val vistos = listOf(yo("¿A qué hora paso el lunes?", "10:00").copy(editado = true),
            c("", "11:10").copy(borrado = true), yo("Perfecto", "11:12"))
        val j = ConversacionGuardada.juntar(base, vistos, HOY)!!
        assertEquals(3, j.size)
        assertEquals("¿A qué hora paso el lunes?", j[0].texto); assertTrue(j[0].editado)
        assertTrue(j[1].borrado); assertEquals("", j[1].texto)
    }

    @Test fun laFechaQueNoSeSupoSeCompleta() {
        val sinFecha = base.map { it.copy(fecha = "") }
        val j = ConversacionGuardada.juntar(sinFecha, base, HOY)!!
        assertEquals(listOf(HOY, HOY, HOY), j.map { it.fecha })
    }

    @Test fun loDeMasArribaVaAntes() {
        // Subió en el chat: ve un mensaje de antes y el principio de lo guardado.
        val antes = yo("Buenas tardes, le escribo por su cuenta", "16:00", "2026-11-14")
        val vistos = listOf(antes, yo("¿A qué hora paso mañana?", "10:00"), c("Ya le deposito el viernes", "11:10"))
        assertEquals(listOf(antes) + base, ConversacionGuardada.juntar(base, vistos, HOY))
    }

    @Test fun sinEmpateSeOrdenaPorFecha() {
        val nuevo = listOf(c("¿Ya pasó?", "08:00", "2026-11-16"))
        assertEquals(base + nuevo, ConversacionGuardada.juntar(base, nuevo, "2026-11-16"))
        val viejo = listOf(c("Hola", "08:00", "2026-11-01"))
        assertEquals(viejo + base, ConversacionGuardada.juntar(base, viejo, HOY))
    }

    @Test fun seGuardanCienYNadaDeHaceMasDeNoventaDias() {
        val muchos = (0 until 130).map { c("m$it", "%02d:%02d".format(it / 60, it % 60)) }
        val j = ConversacionGuardada.juntar(emptyList(), muchos, HOY)!!
        assertEquals(100, j.size); assertEquals("m30", j.first().texto)
        val viejos = listOf(c("viejo", "10:00", "2026-08-01"), c("reciente", "10:00", "2026-11-01"), c("sin fecha", "10:00", ""))
        assertEquals(listOf("reciente", "sin fecha"), ConversacionGuardada.podar(viejos, HOY).map { it.texto })
    }

    @Test fun deIdaYVueltaPorFirebase() {
        val lista = base + c("", "12:00").copy(tipo = "audio") + c("", "12:01", "").copy(borrado = true)
        val nodo = ConversacionGuardada.aNodo(lista, 123L)
        assertEquals(lista, ConversacionGuardada.deNodo(nodo))
        // Firebase puede devolver la lista como mapa de índices; lo roto se salta.
        val comoMapa = mapOf("m" to mapOf("1" to mapOf("c" to true, "t" to "b", "h" to "10:01"), "0" to mapOf("c" to false, "t" to "a", "h" to "10:00"),
            "2" to mapOf("t" to "sin hora")))
        assertEquals(listOf("a", "b"), ConversacionGuardada.deNodo(comoMapa).map { it.texto })
        assertEquals(emptyList<Mensaje>(), ConversacionGuardada.deNodo(null))
    }

    @Test fun alServidorVanLosVeinteMasRecientes() {
        val muchos = (0 until 30).map { c("m$it", "10:%02d".format(it)) }
        val p = ConversacionGuardada.paraElServidor(muchos)!!
        assertEquals(20, (p["m"] as List<*>).size)
        assertNull(ConversacionGuardada.paraElServidor(emptyList()))
    }

    @Test fun aNegociarVaLoQueContestoDespuesDeTuUltimo() {
        assertEquals("", ConversacionGuardada.loQueContesto(base))
        val conRespuesta = base + c("No tengo ahorita", "12:00") + c("", "12:01").copy(tipo = "audio") + c("El sábado le doy", "12:02")
        assertEquals("No tengo ahorita\nEl sábado le doy", ConversacionGuardada.loQueContesto(conRespuesta))
        assertEquals("Hola", ConversacionGuardada.loQueContesto(listOf(c("Hola", "09:00"))))
    }

    @Test fun elTextoLargoSeCortaConPuntos() {
        val t = ConversacionWhatsApp.recortar("a".repeat(400))
        assertEquals(ConversacionWhatsApp.MAX_TEXTO, t.length)
        assertTrue(t.endsWith("…"))
        assertEquals("corto", ConversacionWhatsApp.recortar("corto"))
    }

    // ── La tarjeta de la ficha (LectorWhatsAppEstado) ────────────────

    @Test fun laTarjetaDeLaFicha() {
        val T0 = 1_763_200_000_000L
        assertTrue(!LectorWhatsAppEstado.mostrarEnFicha(null, null) && !LectorWhatsAppEstado.mostrarEnFicha(emptyList(), null))
        assertTrue(LectorWhatsAppEstado.mostrarEnFicha(base, null))
        assertEquals(listOf(
            "Guardados: 3 mensajes (1 del cliente y 2 tuyos).",
            "Tú · hoy 10:00 — ¿A qué hora paso mañana?",
            "Cliente · hoy 11:10 — Ya le deposito el viernes",
            "Tú · hoy 11:12 — Perfecto",
            "No se guardó en Firebase: Permission denied",
        ), LectorWhatsAppEstado.renglonesFicha(base, null, "No se guardó en Firebase: Permission denied", HOY, T0))
        val otroChat = LectorWhatsAppEstado.Visto("-K1", false, ConversacionWhatsApp.Lectura("Juan (Conv·AU)", emptyList(), emptyList()), HOY, T0, emptyList())
        assertEquals(listOf("Todavía no hay conversación guardada de este cliente.",
            "Última lectura, hace 2 min: el chat abierto no era de este cliente («Juan (Conv·AU)»); no se leyó nada."),
            LectorWhatsAppEstado.renglonesFicha(null, otroChat, null, HOY, T0 + 120_000L))
    }
}
