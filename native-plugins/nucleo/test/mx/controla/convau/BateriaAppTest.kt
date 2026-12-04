package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** v537 · La batería sin restricciones: cuándo se pide sola y lo que dice la fila de Ajustes (BateriaApp). */
class BateriaAppTest {

    @Test fun seLePideUnaSolaVezYSoloSiEstaRestringida() {
        assertTrue(BateriaApp.pedirSola(sinRestricciones = false, yaSePidio = false))
        // Ya se pidió (dijo que sí o que no): no se vuelve a preguntar sola.
        assertFalse(BateriaApp.pedirSola(sinRestricciones = false, yaSePidio = true))
        // Ya está sin restricciones: nada que pedir.
        assertFalse(BateriaApp.pedirSola(sinRestricciones = true, yaSePidio = false))
        // No se pudo saber: no se pide a ciegas.
        assertFalse(BateriaApp.pedirSola(sinRestricciones = null, yaSePidio = false))
    }

    @Test fun laFilaDiceComoEstaYSoloRestringidaTraeBoton() {
        val restringida = BateriaApp.fila(false, "samsung")
        assertEquals(BateriaApp.CLAVE_FILA, restringida["clave"])
        assertEquals(BateriaApp.TITULO_FILA, restringida["titulo"])
        assertEquals("fila", restringida["tipo"])
        assertEquals(false, restringida["navega"])
        assertEquals(
            "Con restricciones: Android puede cerrarla en segundo plano y al volver arranca de cero.",
            restringida["sub"]
        )
        @Suppress("UNCHECKED_CAST")
        val boton = restringida["boton"] as Map<String, Any?>
        assertEquals(BateriaApp.BOTON, boton["texto"])
        assertEquals(BateriaApp.CLAVE_PERMITIR, boton["clave"])

        val libre = BateriaApp.fila(true, "motorola")
        assertEquals("Sin restricciones: Android no la cierra para ahorrar batería.", libre["sub"])
        assertNull(libre["boton"])

        val noSe = BateriaApp.fila(null, "motorola")
        assertEquals("No se pudo saber si Android la restringe en este teléfono.", noSe["sub"])
        assertNull(noSe["boton"])
    }

    @Test fun enXiaomiTambienElCandado() {
        assertTrue(BateriaApp.esXiaomi("Xiaomi"))
        assertTrue(BateriaApp.esXiaomi(" XIAOMI "))
        assertTrue(BateriaApp.esXiaomi("Redmi"))
        assertTrue(BateriaApp.esXiaomi("POCO"))
        assertFalse(BateriaApp.esXiaomi("samsung"))
        assertFalse(BateriaApp.esXiaomi(""))
        assertTrue(BateriaApp.estado(true, "Xiaomi").endsWith("En Xiaomi, además, ponle el candado en Recientes."))
        assertTrue(BateriaApp.estado(false, "Xiaomi").endsWith("En Xiaomi, además, ponle el candado en Recientes."))
        assertFalse(BateriaApp.estado(true, "samsung").contains("candado"))
    }

    @Test fun ningunTextoSaleVacio() {
        for (s in listOf(true, false, null)) for (marca in listOf("", "Xiaomi", "samsung")) {
            assertTrue(BateriaApp.estado(s, marca).isNotBlank())
        }
        for (a in BateriaApp.Apertura.values()) {
            assertTrue(BateriaApp.avisoAlPedir(a, "").isNotBlank())
        }
        // Sin abrir nada: el dato del error va en el aviso, y si no hay, lo dice.
        assertTrue(BateriaApp.avisoAlPedir(BateriaApp.Apertura.NINGUNA, "ActivityNotFoundException").contains("(ActivityNotFoundException)"))
        assertTrue(BateriaApp.avisoAlPedir(BateriaApp.Apertura.NINGUNA, " ").contains("(sin detalle)"))
    }
}
