package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * ContactoCompartidoTest — los intentos en Firebase (v465): la clave y el
 * valor, leer el nodo, unir sin repetir, qué subir y qué borrar.
 */
class ContactoCompartidoTest {

    private val zona: TimeZone = TimeZone.getTimeZone("America/Monterrey")
    private fun ms(m: Int, d: Int, h: Int, min: Int = 0): Long = Calendar.getInstance(zona).apply {
        clear(); set(2026, m - 1, d, h, min, 0)
    }.timeInMillis
    private val ahora = ms(10, 8, 12)
    private val E = Contacto.Tipo.ESCRITO
    private val V = Contacto.Tipo.VISTA
    private val R = Contacto.Tipo.RECADO

    @Test fun claveYValor() {
        val i = Contacto.Intento(E, 1759849200000L)
        assertEquals("1759849200000_e", ContactoCompartido.clave(i))
        assertEquals(mapOf("t" to "e", "ms" to 1759849200000L), ContactoCompartido.valor(i))
        // El detalle (la referencia de un recado) solo cuando lo hay.
        assertEquals(mapOf("t" to "r", "ms" to 5L, "d" to "Ana"), ContactoCompartido.valor(Contacto.Intento(R, 5L, "Ana")))
    }

    @Test fun leerElNodo() {
        // Como lo da DataSnapshot.value: mapas, Long, String; con basura que se salta.
        val nodo = mapOf(
            "k1" to mapOf(
                "200_e" to mapOf("t" to "e", "ms" to 200L),
                "100_v" to mapOf("t" to "v", "ms" to 100L),
                "300_r" to mapOf("t" to "r", "ms" to 300.0, "d" to " Ana "),
                "x" to mapOf("t" to "z", "ms" to 400L),          // tipo desconocido
                "y" to mapOf("t" to "e", "ms" to -1L),           // hora mala
                "z" to "texto",                                   // no es un intento
            ),
            "k2" to "nada",
            "" to mapOf("1_e" to mapOf("t" to "e", "ms" to 1L)),
        )
        val l = ContactoCompartido.leer(nodo)
        assertEquals(setOf("k1"), l.keys)
        assertEquals(listOf(Contacto.Intento(V, 100L), Contacto.Intento(E, 200L), Contacto.Intento(R, 300L, "Ana")), l["k1"])
        assertTrue(ContactoCompartido.leer(null).isEmpty())
        assertTrue(ContactoCompartido.leer("roto").isEmpty())
    }

    @Test fun unirSinRepetir() {
        val propio = Contacto.Intento(E, ms(10, 7, 10, 0))
        val mismoDeArriba = Contacto.Intento(E, ms(10, 7, 10, 0) + 30_000L)   // el mismo, medio minuto después
        val otro = Contacto.Intento(V, ms(10, 8, 9, 0))
        assertEquals(listOf(propio, otro), ContactoCompartido.unir(listOf(propio), listOf(mismoDeArriba, otro)))
        assertEquals(listOf(otro), ContactoCompartido.unir(emptyList(), listOf(otro)))
        assertEquals(listOf(propio), ContactoCompartido.unir(listOf(propio), emptyList()))
        // Dos recados al mismo minuto a referencias distintas son dos.
        val ana = Contacto.Intento(R, ms(10, 8, 9, 0), "Ana")
        val beto = Contacto.Intento(R, ms(10, 8, 9, 0) + 1_000L, "Beto")
        assertEquals(2, ContactoCompartido.unir(listOf(ana), listOf(beto)).size)
    }

    @Test fun queSubirYQueBorrar() {
        val nuevo = Contacto.Intento(E, ms(10, 8, 10, 0))
        val yaArriba = Contacto.Intento(V, ms(10, 7, 9, 0))
        val viejoPropio = Contacto.Intento(E, ms(9, 1, 10, 0))     // más de 30 días: no se sube
        val viejoArriba = Contacto.Intento(E, ms(9, 2, 10, 0))     // más de 30 días: se borra
        val c = ContactoCompartido.cambios(
            mapOf("k1" to listOf(viejoPropio, yaArriba, nuevo)),
            mapOf("k1" to listOf(viejoArriba, yaArriba), "k2" to listOf(yaArriba)),
            ahora,
        )
        assertEquals(mapOf(
            "k1/" + ContactoCompartido.clave(viejoArriba) to null,
            "k1/" + ContactoCompartido.clave(nuevo) to ContactoCompartido.valor(nuevo),
        ), c)
        // Todo al día: nada que escribir.
        assertTrue(ContactoCompartido.cambios(mapOf("k1" to listOf(yaArriba)), mapOf("k1" to listOf(yaArriba)), ahora).isEmpty())
        // Lo de otro teléfono no se borra ni se vuelve a subir.
        assertTrue(ContactoCompartido.cambios(emptyMap(), mapOf("k2" to listOf(yaArriba)), ahora).isEmpty())
    }

    @Test fun topePorCliente() {
        // 60 arriba (uno por hora) y 2 nuevos aquí: se suben los 2 y se borran los 2 más viejos de arriba.
        val base = ms(10, 5, 0)
        val arriba = (0 until Contacto.TOPE_POR_CLIENTE).map { Contacto.Intento(V, base + it * 3_600_000L) }
        val nuevos = listOf(Contacto.Intento(E, ahora - 120_000L), Contacto.Intento(E, ahora - 60_000L))
        val c = ContactoCompartido.cambios(mapOf("k" to nuevos), mapOf("k" to arriba), ahora)
        assertEquals(4, c.size)
        assertEquals(null, c["k/" + ContactoCompartido.clave(arriba[0])])
        assertEquals(null, c["k/" + ContactoCompartido.clave(arriba[1])])
        assertTrue(c.containsKey("k/" + ContactoCompartido.clave(arriba[0])))
        assertEquals(ContactoCompartido.valor(nuevos[1]), c["k/" + ContactoCompartido.clave(nuevos[1])])
        assertFalse(c.containsKey("k/" + ContactoCompartido.clave(arriba[2])))
    }

    @Test fun rutasValidas() {
        // Una clave con «/» partiría la ruta: se salta.
        val i = Contacto.Intento(E, ahora - 60_000L)
        assertTrue(ContactoCompartido.cambios(mapOf("a/b" to listOf(i), " " to listOf(i)), emptyMap(), ahora).isEmpty())
    }
}
