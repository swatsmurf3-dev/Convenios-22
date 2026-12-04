package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** v533 · «Pegar en la PAX» (PegarPax): el texto, el viaje por Firebase y cómo queda la caja. */
class PegarPaxTest {

    private fun lector(b: String) = LecturaPax.Lector(1L, "com.bancoazteca.cobranzamovil", b, 0L, 0L, "", 0, 0, "")

    @Test fun elTextoSeLimpiaSinPerderLoQueImporta() {
        assertEquals("Pagará el viernes.\nDice que en la tarde.", PegarPax.limpiar("  Pagará el viernes.\r\nDice que en la tarde.  ").texto)
        // Acentos, ñ y emojis se quedan; los caracteres de control no.
        assertEquals("Señora Núñez 👍", PegarPax.limpiar("Señora\u0000 Núñez 👍").texto?.replace("  ", " "))
        assertEquals("a\tb\nc", PegarPax.limpiar("a\tb\rc").texto)
        // Vacío o solo espacios: no va, y se dice por qué.
        assertNull(PegarPax.limpiar("   \n ").texto)
        assertEquals(PegarPax.VACIO, PegarPax.limpiar(null).error)
        // Hasta MAX; uno más, no, con la cifra.
        assertEquals(PegarPax.MAX, PegarPax.limpiar("x".repeat(PegarPax.MAX)).texto?.length)
        val largo = PegarPax.limpiar("x".repeat(PegarPax.MAX + 1))
        assertNull(largo.texto)
        assertEquals("El texto tiene 2,001 caracteres; a la PAX van hasta 2,000.", largo.error)
    }

    @Test fun elPedidoYLaRespuestaViajanIgual() {
        val p = PegarPax.pedido(mapOf("pegar" to (PegarPax.aPedido("a1b2", "Pagó $500 en tienda.") + ("ms" to 5000L))))!!
        assertEquals(PegarPax.Pedido("a1b2", "Pagó $500 en tienda.", 5000L), p)
        // Firebase puede dar la hora como Double.
        assertEquals(5L, PegarPax.pedido(mapOf("pegar" to mapOf("id" to "x", "t" to "hola", "ms" to 5.0)))!!.ms)
        // Sin id, sin texto o con un texto que no se puede mandar: no hay pedido.
        assertNull(PegarPax.pedido(mapOf("pegar" to mapOf("t" to "hola"))))
        assertNull(PegarPax.pedido(mapOf("pegar" to mapOf("id" to "x", "t" to "  "))))
        assertNull(PegarPax.pedido(mapOf("pegar" to mapOf("id" to "x", "t" to "x".repeat(PegarPax.MAX + 1)))))
        assertNull(PegarPax.pedido(mapOf("teclear" to mapOf("id" to "x", "n" to "123"))))
        assertNull(PegarPax.pedido(null))

        val r = PegarPax.Respuesta("a1b2", true, PegarPax.PEGADO)
        assertEquals(r, PegarPax.respuesta(mapOf("pegado" to (PegarPax.aRespuesta(r) + ("ms" to 6000L)))))
        // Sin texto, nunca vacía.
        assertEquals(PegarPax.PEGADO, PegarPax.respuesta(mapOf("pegado" to mapOf("id" to "a", "ok" to true)))!!.motivo)
        assertTrue(PegarPax.respuesta(mapOf("pegado" to mapOf("id" to "a", "ok" to false)))!!.motivo.contains("sin detalle"))
        assertNull(PegarPax.respuesta(mapOf("pegado" to mapOf("ok" to true))))
        // La respuesta de «Mandar a la PAX» no es la de pegar.
        assertNull(PegarPax.respuesta(mapOf("tecleado" to mapOf("id" to "a", "ok" to true))))
    }

    @Test fun soloUnPedidoDeAhora() {
        val p = PegarPax.Pedido("a", "hola", 100_000L)
        assertFalse(PegarPax.vencido(p, 100_000L + PegarPax.VIGENCIA_MS))
        assertTrue(PegarPax.vencido(p, 100_001L + PegarPax.VIGENCIA_MS))
        assertFalse(PegarPax.vencido(p, null))
        assertFalse(PegarPax.vencido(p.copy(ms = null), 999_999L))
    }

    @Test fun soloUnLectorQueSabePegar() {
        assertTrue(PegarPax.hayLector(lector("v533")))
        assertTrue(PegarPax.hayLector(lector("v540")))
        assertFalse(PegarPax.hayLector(lector("v508")))
        assertFalse(PegarPax.hayLector(lector("")))
        assertFalse(PegarPax.hayLector(null))
        // El lector de esta versión sabe pegar (si no, el celular nunca le mandaría nada).
        assertTrue(PegarPax.hayLector(lector(LecturaPax.BUILD_LECTOR)))
    }

    @Test fun conElCursorSeInsertaSinBorrarLoQueHabia() {
        // «Pagará |mañana» con el cursor en 7.
        assertEquals(PegarPax.Combinado("Pagará el viernes mañana", 18), PegarPax.combinar("Pagará mañana", false, 7, 7, "el viernes "))
        // Al principio y al final.
        assertEquals(PegarPax.Combinado("Hola mundo", 5), PegarPax.combinar("mundo", false, 0, 0, "Hola "))
        assertEquals(PegarPax.Combinado("mundo feliz", 11), PegarPax.combinar("mundo", false, 5, 5, " feliz"))
    }

    @Test fun conTextoSeleccionadoSeReemplaza() {
        // «Pagará [mañana]» → «Pagará el viernes».
        assertEquals(PegarPax.Combinado("Pagará el viernes", 17), PegarPax.combinar("Pagará mañana", false, 7, 13, "el viernes"))
        // La selección al revés (de derecha a izquierda) es la misma.
        assertEquals(PegarPax.Combinado("Pagará el viernes", 17), PegarPax.combinar("Pagará mañana", false, 13, 7, "el viernes"))
        // Todo seleccionado: queda solo lo pegado.
        assertEquals(PegarPax.Combinado("nuevo", 5), PegarPax.combinar("viejo", false, 0, 5, "nuevo"))
    }

    @Test fun laPistaNoCuentaYSinCursorVaAlFinal() {
        // La letra gris («Comentarios») no es texto: queda solo lo pegado.
        assertEquals(PegarPax.Combinado("Pagó en tienda", 14), PegarPax.combinar("Comentarios", true, 0, 0, "Pagó en tienda"))
        assertEquals(PegarPax.Combinado("Pagó en tienda", 14), PegarPax.combinar("Comentarios", true, -1, -1, "Pagó en tienda"))
        // La caja no dice dónde está el cursor: al final, sin borrar.
        assertEquals(PegarPax.Combinado("Ya pagó. Mandó ticket", 21), PegarPax.combinar("Ya pagó.", false, -1, -1, " Mandó ticket"))
        // Caja vacía (null) y posiciones fuera de rango.
        assertEquals(PegarPax.Combinado("hola", 4), PegarPax.combinar(null, false, 3, 9, "hola"))
        assertEquals(PegarPax.Combinado("abcXY", 5), PegarPax.combinar("abc", false, 10, 12, "XY"))
    }

    @Test fun seRevisaQueQuedo() {
        assertTrue(PegarPax.quedo("Uno\r\nDos", "Uno\nDos"))
        assertFalse(PegarPax.quedo("Uno", "Uno\nDos"))
        assertFalse(PegarPax.quedo(null, "x"))
        assertEquals("En la caja del Bluebird quedaron 100 de 1,234 caracteres (puede que la caja tenga un límite).", PegarPax.noQuedo(100, 1234))
    }

    @Test fun ningunAvisoVaVacio() {
        for (t in listOf(PegarPax.NOMBRE, PegarPax.MANDANDO, PegarPax.PEGADO, PegarPax.SIN_CURSOR, PegarPax.NO_ES_CAJA, PegarPax.OTRA_APP,
                PegarPax.SIN_PANTALLA, PegarPax.NO_ACEPTO, PegarPax.VACIO, PegarPax.SIN_GESTOR, PegarPax.SIN_SESION, PegarPax.APAGADO,
                PegarPax.noSePudo(null), PegarPax.noSePudo("  "), PegarPax.noContesto(null))) {
            assertTrue(t, t.isNotBlank())
        }
        assertEquals("No se pudo pegar en la PAX (sin detalle).", PegarPax.noSePudo(" "))
        assertEquals("No se pudo pegar en la PAX (sin sesión nativa).", PegarPax.noSePudo("sin sesión nativa"))
        // Sin respuesta: con el latido se sabe si es la versión del Bluebird.
        assertEquals("En el Bluebird está la v508 de Conv·AU: instálale el APK nuevo para pegar texto.", PegarPax.noContesto(lector("v508")))
        assertTrue(PegarPax.noContesto(lector("v533")).contains("no contestó a tiempo"))
        assertTrue(PegarPax.noContesto(null).contains("Accesibilidad"))
    }

    // ── v536 · A la primera: la espera larga, como «Mandar a la PAX» en la v534 ──

    private val zona = java.util.TimeZone.getTimeZone("America/Monterrey")

    /** El latido de las 19:22 del 3-dic-2026 en Ciudad Victoria (UTC−6), de un lector que sabe pegar. */
    private val lector1922 = LecturaPax.Lector(1_796_347_320_000L, "com.banco.app", "v534", 10L, 2L, "com.banco.app", 12, 0, "")

    @Test fun laEsperaLargaYCuandoRendirse() {
        // Con el interruptor: se sigue esperando con un lector que sabe pegar, o sin latido todavía (no se sabe).
        assertEquals(PegarPax.AlVencer.SEGUIR, PegarPax.alVencer(lector1922, esperaLarga = true))
        assertEquals(PegarPax.AlVencer.SEGUIR, PegarPax.alVencer(null, esperaLarga = true))
        // Un Bluebird con una versión que no sabe pegar no lo toma nunca: se dice ya, con su versión.
        assertEquals(PegarPax.AlVencer.RENDIRSE, PegarPax.alVencer(lector("v508"), esperaLarga = true))
        // El interruptor apagado: como la v535, se rinde a los ESPERA_MS.
        assertEquals(PegarPax.AlVencer.RENDIRSE, PegarPax.alVencer(lector1922, esperaLarga = false))
        assertEquals(PegarPax.AlVencer.RENDIRSE, PegarPax.alVencer(null, esperaLarga = false))
        // Los tiempos en orden: revisar la conexión, el aviso de que sigue, rendirse; y el Bluebird todavía
        // atiende un pedido que recibe al final de la espera.
        assertTrue(PegarPax.CONFIRMAR_MS < PegarPax.ESPERA_MS)
        assertTrue(PegarPax.ESPERA_MS < PegarPax.ESPERA_TOTAL_MS)
        assertTrue(PegarPax.ESPERA_TOTAL_MS < PegarPax.VIGENCIA_MS)
        // Lo mismo que espera «Mandar a la PAX»: lo que tarda un Bluebird recién despertado en reconectar.
        assertEquals(PaxBluebird.ESPERA_TOTAL_MS, PegarPax.ESPERA_TOTAL_MS)
        assertEquals(PaxBluebird.CONFIRMAR_MS, PegarPax.CONFIRMAR_MS)
    }

    @Test fun losAvisosDeLaEspera() {
        assertEquals("19:22", LecturaPax.hora(lector1922.ms, zona))
        assertEquals(
            "El texto todavía no sale de tu celular: estoy reconectando con Firebase. Sigo intentando…",
            PegarPax.sigoEsperando(false, lector1922, zona),
        )
        assertEquals(
            "El texto ya salió de tu celular; el Bluebird todavía no lo toma (lo último que supe de él: 19:22). Sigo esperando…",
            PegarPax.sigoEsperando(true, lector1922, zona),
        )
        assertEquals("El texto ya salió de tu celular; el Bluebird todavía no lo toma. Sigo esperando…", PegarPax.sigoEsperando(true, null, zona))

        // Al rendirse, dónde se quedó: el celular sin conexión, o el Bluebird que no lo tomó (con su hora si se sabe).
        val sinSalir = PegarPax.noLoTomo(false, lector1922, zona)
        assertEquals("El texto no salió de tu celular en 30 s: no hay conexión con Firebase. Revisa tu señal y vuelve a mandarlo.", sinSalir)
        assertEquals(
            "El texto salió, pero el Bluebird no lo tomó en 30 s (lo último que supe de él: 19:22). Revisa que tenga internet y vuelve a mandarlo.",
            PegarPax.noLoTomo(true, lector1922, zona),
        )
        assertTrue(PegarPax.noLoTomo(true, null, zona).contains("lector prendido en Accesibilidad"))
        for (llego in listOf(true, false)) for (l in listOf(lector1922, null)) {
            assertTrue(PegarPax.sigoEsperando(llego, l, zona).isNotBlank())
            assertTrue(PegarPax.noLoTomo(llego, l, zona).isNotBlank())
        }
    }
}
