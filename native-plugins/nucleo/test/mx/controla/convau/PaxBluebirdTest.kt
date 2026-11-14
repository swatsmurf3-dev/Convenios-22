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

    @Test fun losTextos() {
        assertEquals("El Bluebird no contestó: va con el teclado.", PaxBluebird.noContesto(true))
        assertTrue(PaxBluebird.noContesto(false).contains("internet"))
        assertEquals("No encontré la caja «Nombre o C.U.» en el Bluebird. Va con el teclado.", PaxBluebird.conTeclado(PaxBluebird.SIN_CAJA))
        assertEquals("Algo. Va con el teclado.", PaxBluebird.conTeclado("Algo"))
        assertEquals("El Bluebird no pudo. Va con el teclado.", PaxBluebird.conTeclado(" "))
        assertEquals("No se pudo mandar por el Bluebird (sin sesión nativa).", PaxBluebird.noSePudo("sin sesión nativa"))
        assertTrue(PaxBluebird.noSePudo(null).contains("sin detalle"))
        for (t in listOf(PaxBluebird.ESCRITO, PaxBluebird.ESCRITO_SIN_BUSCAR, PaxBluebird.NO_ES_BUSQUEDA, PaxBluebird.OTRA_APP,
            PaxBluebird.SIN_PANTALLA, PaxBluebird.SIN_CAJA, PaxBluebird.NO_ACEPTO, PaxBluebird.NO_QUEDO)) {
            assertTrue("vacío: «$t»", t.isNotBlank())
        }
    }
}
