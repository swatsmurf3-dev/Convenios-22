package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

/** CentroUnoTest — el Centro de envío de uno en uno (v447). */
class CentroUnoTest {

    private fun fila(t: String) = linkedMapOf<String, Any?>("titulo" to t, "sub" to "Hoy · Centro", "derecha" to "$150")

    private fun mandando(): List<Map<String, Any?>> = listOf(
        linkedMapOf("tipo" to "dato", "grande" to true, "valor" to "3", "total" to "/6"),
        linkedMapOf("tipo" to "dato", "etiqueta" to "Clientes elegidos", "valor" to "6 de 44"),
        linkedMapOf("tipo" to "boton", "clave" to "smsAbrirLista", "texto" to "Cambiar la selección"),
        linkedMapOf("tipo" to "mensajes", "clave" to "previa", "items" to listOf(linkedMapOf(
            "v" to "k1", "l" to "José Luis",
            "acciones" to listOf(
                linkedMapOf("clave" to "smsGuardar", "texto" to "Guardar"),
                linkedMapOf("clave" to "smsEnviar", "texto" to "Mandar"),
            ),
        ))),
        linkedMapOf("tipo" to "relevo", "clave" to "smsEnviar", "desde" to 230L, "texto" to "Mandar a José Luis"),
        linkedMapOf("tipo" to "filas", "etiqueta" to "Siguientes · 7", "filas" to listOf(fila("Ana"), fila("Beto"), fila("Carla"), fila("Dora"))),
        linkedMapOf("tipo" to "dato", "etiqueta" to "En la cola", "valor" to "3 más"),
        linkedMapOf("tipo" to "filas", "etiqueta" to "Ruta de hoy · 2", "filas" to listOf(fila("Eva"), fila("Fito"))),
        linkedMapOf("tipo" to "boton", "clave" to "smsReiniciar", "texto" to "Reiniciar avance de hoy"),
    )

    @Test fun sinRelevoPasaIgual() {
        val eligiendo = listOf<Map<String, Any?>>(linkedMapOf("tipo" to "dato", "grande" to true), linkedMapOf("tipo" to "casillas"))
        assertSame(eligiendo, CentroUno.ordenar(eligiendo, false))
        assertFalse(CentroUno.aplica(eligiendo))
    }

    @Test fun elTurnoArribaYLoDemasAbajo() {
        val r = CentroUno.ordenar(mandando(), false)
        assertEquals(listOf("dato", "mensajes", "relevo", "faltan", "dato", "boton", "boton"), r.map { it["tipo"] })
        assertEquals("Clientes elegidos", r[4]["etiqueta"])
        assertEquals("smsReiniciar", r[6]["clave"])
        // El relevo se ve desde el principio.
        assertEquals(-1L, r[2]["desde"])
        assertEquals("Mandar a José Luis", r[2]["texto"])
    }

    @Test fun laTarjetaSinSuBotonDeMandar() {
        val r = CentroUno.ordenar(mandando(), false)
        val item = (r[1]["items"] as List<*>)[0] as Map<*, *>
        assertEquals(listOf("smsGuardar"), (item["acciones"] as List<*>).map { (it as Map<*, *>)["clave"] })
        assertEquals("José Luis", item["l"])
    }

    @Test fun faltanConSuCuentaYNombres() {
        val r = CentroUno.ordenar(mandando(), false)
        val f = r.first { it["tipo"] == CentroUno.TIPO_FALTAN }
        assertEquals("Faltan 9", f["etiqueta"])
        assertEquals("Ana · Beto y 7 más", f["texto"])
        assertEquals(CentroUno.CLAVE_FALTAN, f["clave"])
        assertTrue(r.none { it["etiqueta"] == "En la cola" })
    }

    @Test fun abiertoDespliegaDebajo() {
        val r = CentroUno.ordenar(mandando(), true)
        val i = r.indexOfFirst { it["tipo"] == CentroUno.TIPO_FALTAN }
        assertEquals("Siguientes · 7", r[i + 1]["etiqueta"])
        assertEquals("En la cola", r[i + 2]["etiqueta"])
        assertEquals("Ruta de hoy · 2", r[i + 3]["etiqueta"])
        assertEquals(true, r[i]["abierto"])
    }

    @Test fun laCuentaSinNumeroUsaLosRenglones() {
        assertEquals(2, CentroUno.cuentaDe(linkedMapOf("etiqueta" to "Siguientes", "filas" to listOf(fila("a"), fila("b")))))
        assertEquals(12, CentroUno.cuentaDe(linkedMapOf("etiqueta" to "Siguientes · 12")))
    }
}
