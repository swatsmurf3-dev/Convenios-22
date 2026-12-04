package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** v541 · Lo que el celular graba de los chats con tus clientes (GrabadoraWhatsApp). */
class GrabadoraWhatsAppTest {

    private val dia = "2026-12-04"
    private val seisHoras = -6 * 3_600_000
    private val ahora = 1_796_430_600_000L // 4 dic 18:30 en Victoria

    private val chatRosa = GrabadoraWhatsApp.Chat("-K1", 7, "Salazar Treviño Rosa (Conv·AU)")

    private fun toque(t: Long, id: String = "com.whatsapp:id/send") =
        GrabadoraPax.Evento(GrabadoraPax.Tipo.TOQUE, t, "android.widget.ImageButton", id = id)

    private fun escrito(t: Long, texto: String, id: String = "com.whatsapp:id/entry") =
        GrabadoraPax.Evento(GrabadoraPax.Tipo.TEXTO, t, "android.widget.EditText", id = id, texto = texto)

    private fun aviso(ventana: Int, e: GrabadoraPax.Evento) = GrabadoraWhatsApp.Aviso(ventana, e)

    private fun chat(pk: String, mensaje: String) = listOf(
        GrabadoraPax.Nodo(0, "android.widget.FrameLayout", null, null, null, hijos = 3, r = 1080, b = 2400),
        GrabadoraPax.Nodo(1, "android.widget.TextView", "$pk:id/conversation_contact_name", "Salazar Treviño Rosa (Conv·AU)", null, t = 80, b = 140),
        GrabadoraPax.Nodo(1, "android.widget.TextView", "$pk:id/message_text", mensaje, null, l = 300, t = 900, r = 1040, b = 1100),
        GrabadoraPax.Nodo(1, "android.widget.EditText", "$pk:id/entry", null, null, t = 2200, b = 2300, editable = true),
    )

    @Test fun soloSeGrabaElChatDelCliente() {
        val p = GrabadoraWhatsApp.Puerta()
        p.aviso(aviso(7, toque(1_000L)))
        val primero = p.pantalla(chatRosa)
        assertNotNull(primero)
        assertTrue("la primera pantalla de su chat empieza la grabación", primero!!.empieza)
        assertEquals(listOf(GrabadoraPax.Tipo.TOQUE), primero.eventos.map { it.tipo })

        // Sigue en su chat: no empieza otra vez.
        p.aviso(aviso(7, escrito(2_000L, "Buenas tardes")))
        val segundo = p.pantalla(chatRosa)!!
        assertFalse(segundo.empieza)
        assertEquals(listOf("Buenas tardes"), segundo.eventos.map { it.texto })

        // Salió (otro chat, la lista, otra app): no se graba nada y lo que esperaba se olvida.
        p.aviso(aviso(7, escrito(3_000L, "algo en otra pantalla")))
        assertNull(p.pantalla(null))
        assertEquals(0, p.esperando)

        // Volvió a su chat: empieza otra vez, sin lo de antes.
        val vuelta = p.pantalla(chatRosa)!!
        assertTrue(vuelta.empieza)
        assertTrue(vuelta.eventos.isEmpty())
    }

    @Test fun loDeOtraVentanaNoSale() {
        val p = GrabadoraWhatsApp.Puerta()
        p.aviso(aviso(9, escrito(1_000L, "busco a alguien en la lista de chats", id = "com.whatsapp:id/search_src_text")))
        p.aviso(aviso(7, toque(1_500L)))
        val paso = p.pantalla(chatRosa)!!
        assertEquals(listOf(1_500L), paso.eventos.map { it.t })
        assertEquals(0, p.esperando)
    }

    @Test fun otroClienteUOtraVentanaEmpiezaOtroChat() {
        val p = GrabadoraWhatsApp.Puerta()
        assertTrue(p.pantalla(chatRosa)!!.empieza)
        assertTrue(p.pantalla(chatRosa.copy(clave = "-K2", titulo = "Juan Pérez"))!!.empieza)
        assertTrue(p.pantalla(chatRosa.copy(clave = "-K2", titulo = "Juan Pérez", ventana = 8))!!.empieza)
        assertFalse(p.pantalla(chatRosa.copy(clave = "-K2", titulo = "Juan Pérez", ventana = 8))!!.empieza)
        // Pasaron los 10 minutos (olvidar): el siguiente vuelve a empezar.
        p.olvidar()
        assertTrue(p.pantalla(chatRosa.copy(clave = "-K2", titulo = "Juan Pérez", ventana = 8))!!.empieza)
    }

    @Test fun loEscritoSeguidoQuedaEnLoUltimo() {
        val p = GrabadoraWhatsApp.Puerta()
        p.aviso(aviso(7, escrito(1_000L, "B")))
        p.aviso(aviso(7, escrito(1_100L, "Bu")))
        p.aviso(aviso(7, escrito(1_200L, "Buenas")))
        p.aviso(aviso(7, toque(1_300L)))
        p.aviso(aviso(7, escrito(1_400L, "Otra")))
        p.aviso(aviso(7, escrito(1_500L, "en otra caja", id = "com.whatsapp:id/caption")))
        val paso = p.pantalla(chatRosa)!!
        assertEquals(listOf("Buenas", null, "Otra", "en otra caja"), paso.eventos.map { it.texto })
        assertEquals(listOf(1_200L, 1_300L, 1_400L, 1_500L), paso.eventos.map { it.t })
    }

    @Test fun losAvisosTienenTope() {
        val p = GrabadoraWhatsApp.Puerta()
        for (i in 1..(GrabadoraWhatsApp.MAX_AVISOS + 50)) p.aviso(aviso(7, toque(i.toLong())))
        assertEquals(GrabadoraWhatsApp.MAX_AVISOS, p.esperando)
        val paso = p.pantalla(chatRosa)!!
        assertEquals(51L, paso.eventos.first().t)
        assertEquals((GrabadoraWhatsApp.MAX_AVISOS + 50).toLong(), paso.eventos.last().t)
    }

    /** Angel: «la grabadora debe detectar el WhatsApp normal y el WhatsApp Business ya que uso los dos». */
    @Test fun grabaLosDosWhatsApp() {
        assertEquals(setOf("com.whatsapp", "com.whatsapp.w4b"), ConversacionWhatsApp.PAQUETES)
        for (pk in ConversacionWhatsApp.PAQUETES) {
            val g = GrabadoraPax.Grabacion("v541")
            g.paquete = pk
            g.versionApp = "2.24.25.78 (242578000)"
            assertNull(g.alDia(dia))
            assertNull(g.marca(1_000L, GrabadoraWhatsApp.renglonChat(1_000L, pk, "-K1", "ROSA MARTINEZ SOTO", "Salazar Treviño Rosa (Conv·AU)")))
            assertNull(g.evento(toque(1_100L, "$pk:id/send")))
            assertNull(g.pantalla(1_200L, "com.whatsapp.Conversation", chat(pk, "Le recuerdo que hoy es su día de pago")))
            val p = g.cerrar()!!
            val r = p.texto.split("\n").map { JsonPuro.leer(it) as Map<*, *> }
            assertEquals(listOf("i", "c", "t", "e", "p"), r.map { it["k"] })
            assertEquals(pk, r[0]["pk"])
            assertEquals(pk, r[1]["pk"])
            assertEquals(pk, r[3]["pk"])
            // El chat no cuenta como pantalla ni como evento; sí como chat.
            assertEquals(1, p.pantallas)
            assertEquals(1, p.eventos)
            assertEquals(1, GrabadoraWhatsApp.chatsEn(p.texto))
        }
        // Lo último guarda la versión de los dos.
        val una = GrabadoraWhatsApp.sumarInfo(null, "v541", mapOf("com.whatsapp" to "2.24.25.78"), 1L)
        val dos = GrabadoraWhatsApp.sumarInfo(JsonPuro.leer(JsonPuro.escribir(una)), "v541", mapOf("com.whatsapp.w4b" to ""), 2L)
        assertEquals(mapOf("com.whatsapp" to "2.24.25.78", "com.whatsapp.w4b" to "sin dato"), dos["apps"])
        assertEquals(2L, dos["ultimo"])
        assertEquals("v541", dos["b"])
        // Una versión nueva de una de las dos reemplaza la anterior; la otra se queda.
        val tres = GrabadoraWhatsApp.sumarInfo(dos, "v542", mapOf("com.whatsapp" to "2.24.26.1", "" to "x"), 3L)
        assertEquals(mapOf("com.whatsapp" to "2.24.26.1", "com.whatsapp.w4b" to "sin dato"), tres["apps"])
        val enc = GrabadoraWhatsApp.encabezado(1, ahora, seisHoras, "v541", "angel", JsonPuro.leer(JsonPuro.escribir(dos)), listOf(dia))
        assertTrue(enc.contains("WhatsApp: com.whatsapp versión 2.24.25.78 · com.whatsapp.w4b versión sin dato"))
    }

    @Test fun elRenglonDelChatDiceQuienEs() {
        val r = JsonPuro.leer(GrabadoraWhatsApp.renglonChat(5L, "com.whatsapp.w4b", "01010862400000000041", " ROSA ", "Rosa (Conv·AU)")) as Map<*, *>
        assertEquals(mapOf("k" to "c", "t" to 5L, "pk" to "com.whatsapp.w4b", "cl" to "01010862400000000041", "n" to "ROSA", "ti" to "Rosa (Conv·AU)"), r)
        val sinNombre = JsonPuro.leer(GrabadoraWhatsApp.renglonChat(5L, "com.whatsapp", "-K1", "", "  ")) as Map<*, *>
        assertEquals(setOf("k", "t", "pk", "cl"), sinNombre.keys)
        // Sin día o con su tope, la marca no se graba (como lo demás).
        val g = GrabadoraPax.Grabacion("v541")
        assertNull(g.marca(1L, GrabadoraWhatsApp.renglonChat(1L, "com.whatsapp", "-K1", "", "")))
        assertNull(g.cerrar())
        assertEquals(0, GrabadoraWhatsApp.chatsEn(""))
        assertEquals(2, GrabadoraWhatsApp.chatsEn("{\"k\":\"i\"}\n{\"k\":\"c\",\"t\":1}\n{\"k\":\"p\"}\n{\"k\":\"c\",\"t\":2}"))
    }

    @Test fun laCuentaDelDiaYLoQueHay() {
        val g = GrabadoraPax.Grabacion("v541")
        g.paquete = "com.whatsapp"
        assertNull(g.alDia(dia))
        assertNull(g.marca(1_000L, GrabadoraWhatsApp.renglonChat(1_000L, "com.whatsapp", "-K1", "ROSA", "Rosa")))
        assertNull(g.pantalla(1_200L, "com.whatsapp.Conversation", chat("com.whatsapp", "Hola")))
        val p = g.cerrar()!!
        val una = GrabadoraWhatsApp.sumarCuenta(null, p, 500, 10L, false)
        assertEquals(mapOf("pantallas" to 1L, "eventos" to 0L, "chats" to 1L, "bytes" to 500L, "partes" to 1L, "ultimo" to 10L), una)
        // Ida y vuelta por el archivo (JSON), y una parte más.
        val dos = GrabadoraWhatsApp.sumarCuenta(JsonPuro.leer(JsonPuro.escribir(una)), p, 300, 20L, true)
        assertEquals(2L, dos["pantallas"])
        assertEquals(2L, dos["chats"])
        assertEquals(800L, dos["bytes"])
        assertEquals(2L, dos["partes"])
        assertEquals(true, dos["tope"])
        assertEquals(true, GrabadoraWhatsApp.sumarCuenta(dos, p, 1, 30L, false)["tope"])

        val r = GrabadoraWhatsApp.resumen(mapOf("2026-12-03" to una, dia to dos, "roto" to "nada"), dia)!!
        assertEquals(GrabadoraWhatsApp.Resumen(2, 3L, 3L, 1300L, 20L, true), r)
        assertNull(GrabadoraWhatsApp.resumen(emptyMap(), dia))
        assertNull(GrabadoraWhatsApp.resumen(mapOf(dia to "nada"), dia))
        assertFalse(GrabadoraWhatsApp.resumen(mapOf("2026-12-03" to dos), dia)!!.topeHoy)

        assertEquals(dia, GrabadoraWhatsApp.diaDeArchivo("$dia.partes", GrabadoraWhatsApp.EXT_PARTES))
        assertEquals(dia, GrabadoraWhatsApp.diaDeArchivo("$dia.cuenta", GrabadoraWhatsApp.EXT_CUENTA))
        assertNull(GrabadoraWhatsApp.diaDeArchivo("$dia.cuenta", GrabadoraWhatsApp.EXT_PARTES))
        assertNull(GrabadoraWhatsApp.diaDeArchivo(GrabadoraWhatsApp.INFO, GrabadoraWhatsApp.EXT_PARTES))
        assertNull(GrabadoraWhatsApp.diaDeArchivo("2026-13-40.partes", GrabadoraWhatsApp.EXT_PARTES))
        // Los 30 días se cuentan como los del Bluebird.
        assertEquals(listOf("2026-11-04"), GrabadoraPax.diasABorrar(listOf("2026-11-04", "2026-11-05", dia), dia))
    }

    @Test fun laFilaDiceQueHayYQueFalta() {
        val r = GrabadoraWhatsApp.Resumen(2, 14, 1_234, 2_345_678, ahora - 60_000L, false)
        val f = GrabadoraWhatsApp.fila(r, true, true, null, ahora, seisHoras)!!
        assertEquals(GrabadoraWhatsApp.CLAVE_FILA, f["clave"])
        assertEquals(GrabadoraWhatsApp.TITULO_FILA, f["titulo"])
        assertEquals(GrabadoraWhatsApp.ICONO, f["icono"])
        assertEquals("fila", f["tipo"])
        assertEquals("2 días · 14 chats · 1,234 pantallas · 2.3 MB · lo último: hoy 18:29.", f["sub"])
        assertEquals(mapOf("texto" to GrabadoraPax.BOTON, "clave" to GrabadoraWhatsApp.CLAVE_COMPARTIR), f["boton"])

        // Con lo grabado y el lector apagado (Android lo apaga a veces al actualizar): lo dice.
        assertEquals(
            "1 día · 1 chat · 1 pantalla · 1 KB. " + GrabadoraWhatsApp.APAGADO,
            GrabadoraWhatsApp.fila(GrabadoraWhatsApp.Resumen(1, 1, 1, 10, null, false), false, true, null, ahora, seisHoras)!!["sub"]
        )
        assertTrue((GrabadoraWhatsApp.fila(r.copy(topeHoy = true), true, true, null, ahora, seisHoras)!!["sub"] as String).contains("Hoy llegó a su tope"))

        // Sin nada grabado.
        assertEquals(GrabadoraWhatsApp.LISTO, GrabadoraWhatsApp.fila(null, true, false, null, ahora, seisHoras)!!["sub"])
        assertNull(GrabadoraWhatsApp.fila(null, true, false, null, ahora, seisHoras)!!["boton"])
        assertEquals(GrabadoraWhatsApp.APAGADO, GrabadoraWhatsApp.fila(null, false, true, null, ahora, seisHoras)!!["sub"])
        assertEquals("No se pudo leer lo grabado: sin espacio.", GrabadoraWhatsApp.fila(null, true, true, "sin espacio", ahora, seisHoras)!!["sub"])
        // Nunca prendido en este teléfono y nada grabado: un gestor que no lo usa no ve la fila.
        assertNull(GrabadoraWhatsApp.fila(null, false, false, null, ahora, seisHoras))
    }

    @Test fun ningunTextoSaleVacio() {
        val resumenes = listOf(null, GrabadoraWhatsApp.Resumen(1, 0, 0, 0, null, false), GrabadoraWhatsApp.Resumen(1, 1, 1, 1, ahora, true))
        for (r in resumenes) for (prendido in listOf(true, false)) for (usado in listOf(true, false)) for (err in listOf(null, "", "x")) {
            val f = GrabadoraWhatsApp.fila(r, prendido, usado, err, ahora, seisHoras) ?: continue
            assertTrue((f["sub"] as String).isNotBlank())
        }
        for (s in listOf(
            GrabadoraWhatsApp.avisoNoSeJunto("", ""), GrabadoraWhatsApp.AVISO_JUNTANDO, GrabadoraWhatsApp.AVISO_YA_JUNTANDO,
            GrabadoraWhatsApp.AVISO_NADA, GrabadoraWhatsApp.LISTO, GrabadoraWhatsApp.APAGADO,
        )) assertTrue(s.isNotBlank())
        assertEquals("No se pudieron juntar los chats grabados (leer el 2026-12-04): sin espacio.", GrabadoraWhatsApp.avisoNoSeJunto("leer el 2026-12-04", "sin espacio"))
    }

    @Test fun elArchivoDiceQueSeGrabaYComoSeLee() {
        val enc = GrabadoraWhatsApp.encabezado(2, ahora, seisHoras, "v541", "angel", null, listOf("2026-12-03", dia))
        assertTrue(enc.startsWith("CONVAU · LOS CHATS CON TUS CLIENTES QUE GRABÓ EL CELULAR (WHATSAPP Y BUSINESS) · formato 1 · archivo 2\n"))
        assertTrue(enc.contains("Generado: 2026-12-04 18:30 · Conv·AU v541 · gestor angel"))
        assertTrue(enc.contains("WhatsApp: sin dato"))
        assertTrue(enc.contains("Días grabados: 2026-12-03 a 2026-12-04 (2)"))
        assertTrue(enc.contains("solo el chat del cliente que abriste con su botón de WhatsApp en Conv·AU (durante 10 minutos)"))
        assertTrue(enc.contains("Renglones: c = empieza el chat de un cliente"))
        assertTrue(enc.contains(GrabadoraPax.RENGLONES))
        assertTrue(enc.contains(GrabadoraPax.COMO_SE_LEE))
        assertTrue(enc.endsWith("---\n"))
        // El del Bluebird dice lo mismo que antes de la v541.
        val banco = GrabadoraPax.encabezado(1, ahora, seisHoras, "v541", "angel", null, listOf(dia))
        assertTrue(banco.contains("\nRenglones: i = inicio de parte · e = esqueleto de una pantalla"))
        assertTrue(banco.contains("\nCómo se lee: cada renglón «parte» lleva"))
        assertTrue(banco.contains("\nBanderas: c se toca"))

        val nombre = GrabadoraWhatsApp.nombreArchivo(ahora, seisHoras, 1)
        assertEquals("registro-whatsapp-2026-12-04-1.txt", nombre)
        // Cada «Compartir» borra solo la copia anterior de lo suyo: ningún prefijo es el principio del otro.
        assertFalse(GrabadoraWhatsApp.PREFIJO_ARCHIVO.startsWith(GrabadoraPax.PREFIJO_ARCHIVO))
        assertFalse(GrabadoraPax.PREFIJO_ARCHIVO.startsWith(GrabadoraWhatsApp.PREFIJO_ARCHIVO))
        assertFalse(GrabadoraWhatsApp.PREFIJO_ARCHIVO.contains('%') || GrabadoraWhatsApp.PREFIJO_ARCHIVO.contains('_'))
        assertFalse(GrabadoraWhatsApp.CLAVE_COMPARTIR == GrabadoraPax.CLAVE_COMPARTIR)
        assertFalse(GrabadoraWhatsApp.CLAVE_FILA == GrabadoraPax.CLAVE_FILA)
    }
}
