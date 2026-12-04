package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** v508 · «Mandar a la PAX» por el Bluebird (PaxBluebird). Las pantallas, de las fotos de Angel del 14-nov. */
class PaxBluebirdTest {

    // «Búsqueda de clientes» como en las fotos: vacía, con el teclado, y con el primer número.
    private val vacia = listOf("Búsqueda de clientes", "Nombre o C.U.")
    private val conTeclado = listOf("Búsqueda de clientes", "Nombre o C.U.", "No se encontraron resultados")

    @Test fun elPedidoYLaRespuestaViajanIgual() {
        val p = PaxBluebird.pedido(mapOf("teclear" to (PaxBluebird.aPedido("a1b2", "12345678901234567890") + ("ms" to 5000L))))!!
        assertEquals(PaxBluebird.Pedido("a1b2", "12345678901234567890", 5000L), p)
        // Firebase puede dar la hora como Double; un número con guiones se queda en dígitos.
        assertEquals("0100012340000001", PaxBluebird.pedido(mapOf("teclear" to mapOf("id" to "x", "n" to "#01-00-01234-0000001", "ms" to 5.0)))!!.digitos)
        assertNull(PaxBluebird.pedido(mapOf("teclear" to mapOf("id" to "x", "n" to ""))))
        assertNull(PaxBluebird.pedido(mapOf("teclear" to mapOf("n" to "123"))))
        assertNull(PaxBluebird.pedido(null))

        val r = PaxBluebird.Respuesta("a1b2", true, true, false, PaxBluebird.ESCRITO)
        assertEquals(r, PaxBluebird.respuesta(mapOf("tecleado" to (PaxBluebird.aRespuesta(r) + ("ms" to 6000L)))))
        // Sin texto, nunca vacía.
        assertEquals(PaxBluebird.ESCRITO_SIN_BUSCAR, PaxBluebird.respuesta(mapOf("tecleado" to mapOf("id" to "a", "ok" to true)))!!.motivo)
        assertTrue(PaxBluebird.respuesta(mapOf("tecleado" to mapOf("id" to "a", "ok" to false)))!!.motivo.contains("sin detalle"))
        assertNull(PaxBluebird.respuesta(mapOf("tecleado" to mapOf("ok" to true))))
    }

    @Test fun soloUnPedidoDeAhora() {
        val p = PaxBluebird.Pedido("a", "123", 100_000L)
        assertFalse(PaxBluebird.vencido(p, 100_000L))
        assertFalse(PaxBluebird.vencido(p, 100_000L + PaxBluebird.VIGENCIA_MS))
        assertTrue(PaxBluebird.vencido(p, 100_001L + PaxBluebird.VIGENCIA_MS))
        assertFalse(PaxBluebird.vencido(p, null))
        assertFalse(PaxBluebird.vencido(p.copy(ms = null), 999_999L))
    }

    @Test fun soloConUnLectorQueSabe() {
        fun lector(b: String) = LecturaPax.Lector(1L, "com.bancoazteca.cobranzamovil", b, 0L, 0L, "", 0, 0, "")
        assertTrue(PaxBluebird.hayLector(lector("v508")))
        assertTrue(PaxBluebird.hayLector(lector("v512")))
        assertFalse(PaxBluebird.hayLector(lector("v507")))
        assertFalse(PaxBluebird.hayLector(lector("")))
        assertFalse(PaxBluebird.hayLector(null))
        assertEquals(508, PaxBluebird.version("v508"))
        assertNull(PaxBluebird.version("sin versión"))
    }

    @Test fun reconoceLaBusquedaYSuCaja() {
        assertTrue(PaxBluebird.esBusqueda(vacia))
        assertTrue(PaxBluebird.esBusqueda(conTeclado))
        assertTrue(PaxBluebird.esBusqueda(listOf("BÚSQUEDA DE CLIENTES")))
        // Otra pantalla del banco (Pago sugerido) o un chat: no se escribe.
        assertFalse(PaxBluebird.esBusqueda(listOf("Pago sugerido", "$242", "Atraso", "Moratorios")))
        assertFalse(PaxBluebird.esBusqueda(emptyList()))

        // La caja «Nombre o C.U.»: por su pista, o por su texto (Android da la pista como texto si está vacía).
        assertEquals(1, PaxBluebird.elegirCaja(listOf(PaxBluebird.Caja("", "Otra", false), PaxBluebird.Caja(null, "Nombre o C.U.", false))))
        assertEquals(0, PaxBluebird.elegirCaja(listOf(PaxBluebird.Caja("Nombre o C.U.", null, false))))
        // Si no, la que tiene el cursor; si no, la única.
        assertEquals(1, PaxBluebird.elegirCaja(listOf(PaxBluebird.Caja("", null, false), PaxBluebird.Caja("4", null, true))))
        assertEquals(0, PaxBluebird.elegirCaja(listOf(PaxBluebird.Caja("", null, false))))
        assertNull(PaxBluebird.elegirCaja(listOf(PaxBluebird.Caja("", null, false), PaxBluebird.Caja("", null, false))))
        assertNull(PaxBluebird.elegirCaja(emptyList()))

        assertTrue(PaxBluebird.quedoEntero("12345678901234567890", "12345678901234567890"))
        assertTrue(PaxBluebird.quedoEntero("1234 5678 9012", "123456789012"))
        assertFalse(PaxBluebird.quedoEntero("1234567890", "12345678901234567890"))
        assertFalse(PaxBluebird.quedoEntero("Nombre o C.U.", "123"))
        assertFalse(PaxBluebird.quedoEntero("", ""))

        // Le dio buscar si la pantalla cambió (salió el cliente o la lista); igual = no buscó.
        val escrito = listOf("Búsqueda de clientes", "123456", "No se encontraron resultados")
        assertFalse(PaxBluebird.yaBusco(escrito, escrito))
        assertTrue(PaxBluebird.yaBusco(escrito, listOf("Búsqueda de clientes", "123456", "PEREZ LOPEZ MARIA ELENA")))
        assertTrue(PaxBluebird.yaBusco(escrito, listOf("Prepárate", "En ruta")))
    }

    /**
     * v544 · Lo que se escribe en la caja antes de buscar (grabación del 4-dic con el lector v543): la PAX le
     * pone los guiones al número, salvo si la caja ya tenía esos mismos dígitos; entonces lo deja sin guiones y
     * al buscar dice «Debes capturar un CU válido».
     */
    @Test fun laCajaAntesDeBuscar() {
        val d = "0101086240084952"
        assertEquals("01-01-08624-0084952", PaxBluebird.enLaCaja(d))
        assertEquals("01-23-45678-9012345", PaxBluebird.enLaCaja("0123456789012345"))
        assertNull(PaxBluebird.enLaCaja("12345"))
        assertNull(PaxBluebird.enLaCaja("12345678901234567890"))
        assertTrue(PaxBluebird.conGuiones("01-01-08624-0084952", d))
        assertTrue(PaxBluebird.conGuiones(" 01-01-08624-0084952 ", d))
        assertFalse(PaxBluebird.conGuiones("0101086240084952", d))
        assertFalse(PaxBluebird.conGuiones("01-01-08624-0084953", d))
        assertFalse(PaxBluebird.conGuiones(null, d))
        assertFalse("sin 16 dígitos no hay guiones que revisar", PaxBluebird.conGuiones("12345", "12345"))
        // Vacía (su pista) u otro cliente: se escribe, como desde la v508.
        assertEquals(listOf(d), PaxBluebird.aEscribir("Nombre o C.U.", d))
        assertEquals(listOf(d), PaxBluebird.aEscribir(null, d))
        assertEquals(listOf(d), PaxBluebird.aEscribir("01-01-00000-0000001", d))
        // El mismo, con sus guiones: no se toca, solo se busca.
        assertEquals(emptyList<String>(), PaxBluebird.aEscribir("01-01-08624-0084952", d))
        // El mismo, sin guiones: se vacía antes de escribirlo.
        assertEquals(listOf("", d), PaxBluebird.aEscribir("0101086240084952", d))
        assertEquals(listOf("", d), PaxBluebird.aEscribir("0101 0862 4008 4952", d))
        // Un número que no es de 16 (el de un pedido viejo): igual, sin revisar guiones.
        assertEquals(listOf("12345"), PaxBluebird.aEscribir("", "12345"))
        assertEquals(listOf("", "12345"), PaxBluebird.aEscribir("12345", "12345"))
    }

    @Test fun losTextos() {
        assertEquals("El Bluebird no contestó: va con el teclado.", PaxBluebird.noContesto(true))
        assertTrue(PaxBluebird.noContesto(false).contains("internet"))
        assertEquals("No encontré la caja «Nombre o C.U.» en el Bluebird. Va con el teclado.", PaxBluebird.conTeclado(PaxBluebird.SIN_CAJA))
        assertEquals("Algo. Va con el teclado.", PaxBluebird.conTeclado("Algo"))
        assertEquals("El Bluebird no pudo. Va con el teclado.", PaxBluebird.conTeclado(" "))
        assertEquals("No se pudo mandar por el Bluebird (sin sesión nativa).", PaxBluebird.noSePudo("sin sesión nativa"))
        assertTrue(PaxBluebird.noSePudo(null).contains("sin detalle"))
        for (t in listOf(PaxBluebird.ESCRITO, PaxBluebird.ESCRITO_SIN_BUSCAR, PaxBluebird.NO_ES_BUSQUEDA, PaxBluebird.OTRA_APP,
            PaxBluebird.SIN_PANTALLA, PaxBluebird.SIN_CAJA, PaxBluebird.NO_ACEPTO, PaxBluebird.NO_QUEDO, PaxBluebird.SIN_GUIONES)) {
            assertTrue("vacío: «$t»", t.isNotBlank())
        }
    }

    // ── v534 · A la primera: la conexión y la espera ───────────────────

    private val zona = java.util.TimeZone.getTimeZone("America/Monterrey")

    /** El latido de las 19:22 del 3-dic-2026 en Ciudad Victoria (UTC−6): 01:22 UTC del 4-dic. */
    private val lector1922 = LecturaPax.Lector(1_796_347_320_000L, "com.banco.app", "v533", 10L, 2L, "com.banco.app", 12, 0, "")

    @Test fun reconectaSoloCuandoHaceFalta() {
        // Al tocar (o al despertar el Bluebird): solo si Firebase dice que no está conectado.
        assertTrue(PaxBluebird.reconectarAlEmpezar(false))
        assertFalse(PaxBluebird.reconectarAlEmpezar(true))
        // Sin confirmación y «conectado»: conexión colgada, se reconecta.
        assertTrue(PaxBluebird.reconectarSinConfirmar(llego = false, conectado = true))
        // Sin confirmación y desconectado: ya está reconectando, no se le interrumpe.
        assertFalse(PaxBluebird.reconectarSinConfirmar(llego = false, conectado = false))
        // Confirmado: nada que hacer.
        assertFalse(PaxBluebird.reconectarSinConfirmar(llego = true, conectado = true))
        assertFalse(PaxBluebird.reconectarSinConfirmar(llego = true, conectado = false))
    }

    @Test fun laEsperaLarga() {
        assertEquals(PaxBluebird.AlVencer.TECLADO, PaxBluebird.alVencer(tecladoListo = true, esperaLarga = true))
        assertEquals(PaxBluebird.AlVencer.TECLADO, PaxBluebird.alVencer(tecladoListo = true, esperaLarga = false))
        assertEquals(PaxBluebird.AlVencer.SEGUIR, PaxBluebird.alVencer(tecladoListo = false, esperaLarga = true))
        // El interruptor apagado: como la v533, se rinde a los ESPERA_MS.
        assertEquals(PaxBluebird.AlVencer.RENDIRSE, PaxBluebird.alVencer(tecladoListo = false, esperaLarga = false))
        // Los tiempos en orden: revisar la conexión, el aviso de que sigue, rendirse; y el Bluebird todavía
        // atiende un pedido que recibe al final de la espera.
        assertTrue(PaxBluebird.CONFIRMAR_MS < PaxBluebird.ESPERA_MS)
        assertTrue(PaxBluebird.ESPERA_MS < PaxBluebird.ESPERA_TOTAL_MS)
        assertTrue(PaxBluebird.ESPERA_TOTAL_MS < PaxBluebird.VIGENCIA_MS)
        // Lo que tarda un Bluebird recién despertado en reconectar a su turno: hasta 30 s.
        assertTrue(PaxBluebird.ESPERA_TOTAL_MS >= 30_000L)
    }

    @Test fun losTextosDeLaEspera() {
        assertEquals("19:22", LecturaPax.hora(lector1922.ms, zona))
        assertTrue(PaxBluebird.sigoEsperando(false, lector1922, zona).contains("no sale de tu celular"))
        assertEquals(
            "El número ya salió de tu celular; el Bluebird todavía no lo toma (lo último que supe de él: 19:22). Sigo esperando…",
            PaxBluebird.sigoEsperando(true, lector1922, zona),
        )
        assertEquals("El número ya salió de tu celular; el Bluebird todavía no lo toma. Sigo esperando…", PaxBluebird.sigoEsperando(true, null, zona))

        // Al rendirse, dónde se quedó: el celular sin conexión, o el Bluebird que no lo tomó (con su hora si se sabe).
        val sinSalir = PaxBluebird.noLoTomo(false, lector1922, zona)
        assertTrue(sinSalir.contains("no salió de tu celular en 30 s") && sinSalir.contains("tu señal"))
        assertFalse(sinSalir.contains("Bluebird"))
        assertEquals(
            "El número salió, pero el Bluebird no lo tomó en 30 s (lo último que supe de él: 19:22). Revisa que tenga internet y vuelve a tocar «Mandar a la PAX».",
            PaxBluebird.noLoTomo(true, lector1922, zona),
        )
        assertTrue(PaxBluebird.noLoTomo(true, null, zona).contains("lector prendido en Accesibilidad"))
        for (llego in listOf(true, false)) for (l in listOf(lector1922, null)) {
            assertTrue(PaxBluebird.sigoEsperando(llego, l, zona).isNotBlank())
            assertTrue(PaxBluebird.noLoTomo(llego, l, zona).isNotBlank())
        }
    }
}
