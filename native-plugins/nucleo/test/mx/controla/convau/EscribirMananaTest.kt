package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * EscribirMananaTest — «Escribirle mañana» (v479): el día, la marca, dónde
 * va cada uno, las cuentas y los textos. Octubre de 2026: el jueves 15, el
 * viernes 16, el sábado 17. Casos inventados.
 */
class EscribirMananaTest {

    private val zona = TimeZone.getTimeZone("America/Mexico_City")

    private fun ms(d: Int, mes: Int, h: Int, min: Int = 0, a: Int = 2026): Long =
        Calendar.getInstance(zona).apply { clear(); set(a, mes - 1, d, h, min) }.timeInMillis

    private fun intento(t: Contacto.Tipo, ms: Long) = Contacto.Intento(t, ms)

    /** El «ahora» de casi todas: el viernes 16 a las 10 de la mañana. */
    private val ahora = ms(16, 10, 10)

    /** Apartado el jueves 15 en la noche, para el viernes 16. */
    private val deAnoche = EscribirManana.Marca("16/10/2026", ms(15, 10, 22))

    @Test fun elDia() {
        assertEquals("16/10/2026", EscribirManana.diaPara(ms(15, 10, 22), zona))
        // De madrugada es para ese mismo día: está planeando el día que empieza.
        assertEquals("16/10/2026", EscribirManana.diaPara(ms(16, 10, 1, 30), zona))
        assertEquals("16/10/2026", EscribirManana.diaPara(ms(16, 10, 4, 59), zona))
        assertEquals("17/10/2026", EscribirManana.diaPara(ms(16, 10, 5), zona))
        assertEquals("1/11/2026", EscribirManana.diaPara(ms(31, 10, 21), zona))
        assertEquals("1/1/2027", EscribirManana.diaPara(ms(31, 12, 23), zona))
        val m = EscribirManana.marcar(ms(15, 10, 22), zona)
        assertEquals("16/10/2026", m["el"])
        assertEquals(ms(15, 10, 22), m["ms"])
    }

    @Test fun leerLaMarca() {
        assertEquals(deAnoche, EscribirManana.leer(mapOf("el" to "16/10/2026", "ms" to ms(15, 10, 22))))
        // Firebase puede dar el número como Double.
        assertEquals(deAnoche, EscribirManana.leer(mapOf("el" to " 16/10/2026 ", "ms" to ms(15, 10, 22).toDouble())))
        assertNull(EscribirManana.leer(mapOf("el" to "16-10-2026", "ms" to 5L)))
        assertNull(EscribirManana.leer(mapOf("el" to "16/10/2026")))
        assertNull(EscribirManana.leer(mapOf("el" to "16/10/2026", "ms" to 0L)))
        assertNull(EscribirManana.leer("16/10/2026"))
        assertNull(EscribirManana.leer(null))
        // Una fecha que no existe se lee, pero no cuenta en ningún lado.
        val rara = EscribirManana.leer(mapOf("el" to "31/2/2026", "ms" to 5L))
        assertNull(EscribirManana.cuando(rara, emptyList(), ahora, zona))
        assertNull(EscribirManana.estado(rara, emptyList(), ahora, zona))
        assertNull(EscribirManana.estado(rara, emptyList(), ahora, zona, hasta = false))
    }

    /** La v479 (HASTA_QUITARLO en false): al otro día, se van al escribirles, los de antes con su etiqueta. */
    @Test fun dondeVa() {
        assertEquals(EscribirManana.Cuando.HOY, EscribirManana.cuando(deAnoche, emptyList(), ahora, zona, hasta = false))
        // Un escrito o un WhatsApp después de apartarlo lo saca.
        assertNull(EscribirManana.cuando(deAnoche, listOf(intento(Contacto.Tipo.ESCRITO, ms(16, 10, 9))), ahora, zona, hasta = false))
        assertNull(EscribirManana.cuando(deAnoche, listOf(intento(Contacto.Tipo.WHATSAPP, ms(16, 10, 9))), ahora, zona, hasta = false))
        // La vista y el recado no; lo de antes de apartarlo, tampoco.
        assertEquals(EscribirManana.Cuando.HOY, EscribirManana.cuando(deAnoche, listOf(
            intento(Contacto.Tipo.VISTA, ms(16, 10, 9)), intento(Contacto.Tipo.RECADO, ms(16, 10, 9, 30)),
            intento(Contacto.Tipo.ESCRITO, ms(15, 10, 12)),
        ), ahora, zona, hasta = false))
        // Su día ya pasó y no le escribió: de antes, con su etiqueta.
        val deAyer = EscribirManana.Marca("15/10/2026", ms(14, 10, 21))
        assertEquals(EscribirManana.Cuando.ANTES, EscribirManana.cuando(deAyer, emptyList(), ahora, zona, hasta = false))
        assertEquals("DE AYER", EscribirManana.etiqueta(deAyer, ahora, zona))
        val delMartes = EscribirManana.Marca("13/10/2026", ms(12, 10, 20))
        assertEquals("DEL MAR 13", EscribirManana.etiqueta(delMartes, ahora, zona))
        assertEquals("", EscribirManana.etiqueta(deAnoche, ahora, zona))
        // Apartado hoy en la noche: para mañana.
        val paraManana = EscribirManana.Marca("17/10/2026", ms(16, 10, 22))
        assertEquals(EscribirManana.Cuando.MANANA, EscribirManana.cuando(paraManana, emptyList(), ms(16, 10, 23), zona, hasta = false))
        assertTrue(EscribirManana.pendiente(EscribirManana.Cuando.HOY))
        assertTrue(EscribirManana.pendiente(EscribirManana.Cuando.ANTES))
        assertFalse(EscribirManana.pendiente(EscribirManana.Cuando.MANANA))
        assertFalse(EscribirManana.pendiente(null))
    }

    @Test fun escritosDeHoy() {
        val hoy = listOf(intento(Contacto.Tipo.ESCRITO, ms(16, 10, 9)))
        assertTrue(EscribirManana.escritoHoy(deAnoche, hoy, ahora, zona, hasta = false))
        // Le escribió esa misma noche, después de apartarlo: ya no va, pero no es de hoy.
        val esaNoche = listOf(intento(Contacto.Tipo.ESCRITO, ms(15, 10, 23)))
        assertNull(EscribirManana.cuando(deAnoche, esaNoche, ahora, zona, hasta = false))
        assertFalse(EscribirManana.escritoHoy(deAnoche, esaNoche, ahora, zona, hasta = false))
        // Los de mañana no cuentan en lo de hoy.
        val paraManana = EscribirManana.Marca("17/10/2026", ms(16, 10, 8))
        assertFalse(EscribirManana.escritoHoy(paraManana, hoy, ahora, zona, hasta = false))
        val e = EscribirManana.estado(deAnoche, hoy, ahora, zona, hasta = false)!!
        assertNull(e.cuando)
        assertTrue(e.escritoHoy)
    }

    @Test fun lasCuentas() {
        val r = EscribirManana.resumen(listOf(
            deAnoche to emptyList(),
            EscribirManana.Marca("15/10/2026", ms(14, 10, 21)) to emptyList(),
            deAnoche to listOf(intento(Contacto.Tipo.ESCRITO, ms(16, 10, 9))),
            EscribirManana.Marca("17/10/2026", ms(16, 10, 8)) to emptyList(),
            EscribirManana.Marca("18/10/2026", ms(16, 10, 8)) to emptyList(),
            null to emptyList(),
        ), ahora, zona, hasta = false)
        assertEquals(2, r.faltan)
        assertEquals(1, r.escritosHoy)
        assertEquals(3, r.total)
        assertEquals(2, r.manana)
        assertEquals("17/10/2026", r.diaManana)
        assertEquals(EscribirManana.Resumen(0, 0, 0, null), EscribirManana.resumen(emptyList(), ahora, zona, hasta = false))
    }

    /** v480 · HASTA_QUITARLO: sale de una vez y se queda hasta que lo quite, aunque ya le haya escrito. */
    @Test fun hastaQuitarlo() {
        assertTrue(EscribirManana.HASTA_QUITARLO)
        // Apartado esta noche para mañana: ya está en la lista, como de hoy.
        val paraManana = EscribirManana.Marca("17/10/2026", ms(16, 10, 22))
        val noche = ms(16, 10, 23)
        assertEquals(EscribirManana.Cuando.HOY, EscribirManana.cuando(paraManana, emptyList(), noche, zona))
        assertEquals(EscribirManana.Estado(EscribirManana.Cuando.HOY, false, "", "17/10/2026", enLista = true),
            EscribirManana.estado(paraManana, emptyList(), noche, zona))
        // De antes: sin etiqueta, sigue en la lista.
        val delMartes = EscribirManana.Marca("13/10/2026", ms(12, 10, 20))
        assertEquals(EscribirManana.Estado(EscribirManana.Cuando.HOY, false, "", "13/10/2026", enLista = true),
            EscribirManana.estado(delMartes, emptyList(), ahora, zona))
        // Ya le escribió (hoy o ayer, después de apartarlo): sigue en la lista y cuenta como escrito.
        val ayer = listOf(intento(Contacto.Tipo.WHATSAPP, ms(15, 10, 23)))
        val e = EscribirManana.estado(deAnoche, ayer, ahora, zona)!!
        assertNull(e.cuando)
        assertTrue(e.escritoHoy)
        assertTrue(e.enLista)
        // Lo de antes de apartarlo, la vista y el recado no lo cuentan como escrito.
        val noCuenta = listOf(intento(Contacto.Tipo.ESCRITO, ms(15, 10, 12)), intento(Contacto.Tipo.VISTA, ms(16, 10, 9)),
            intento(Contacto.Tipo.RECADO, ms(16, 10, 9, 30)))
        assertFalse(EscribirManana.estado(deAnoche, noCuenta, ahora, zona)!!.escritoHoy)
        // Las cuentas: todos los apartados, los que ya tienen mensaje y los que faltan; nada «para mañana».
        val r = EscribirManana.resumen(listOf(
            deAnoche to emptyList(),
            delMartes to emptyList(),
            deAnoche to ayer,
            paraManana to emptyList(),
            null to emptyList(),
        ), ahora, zona)
        assertEquals(EscribirManana.Resumen(3, 1, 0, null), r)
        assertEquals(4, r.total)
        // El botón de la lista quita a todos, escritos o no.
        assertEquals("Quitar a todos", EscribirManana.botonQuitar())
        assertEquals("¿Quitar a los 4 de la lista?", EscribirManana.confirmarTitulo(4))
        assertEquals("¿Quitar al único de la lista?", EscribirManana.confirmarTitulo(1))
        assertEquals("Quitar a todos los de hoy", EscribirManana.botonQuitar(hasta = false))
        assertEquals("¿Quitar a los 4 de hoy de la lista?", EscribirManana.confirmarTitulo(4, hasta = false))
    }

    @Test fun laLineaDelRenglon() {
        assertEquals("Apartado hoy", EscribirManana.nota(EscribirManana.Marca("17/10/2026", ms(16, 10, 8)), ahora, zona))
        assertEquals("Apartado anoche", EscribirManana.nota(deAnoche, ahora, zona))
        assertEquals("Apartado ayer", EscribirManana.nota(EscribirManana.Marca("16/10/2026", ms(15, 10, 11)), ahora, zona))
        assertEquals("Apartado el martes 13", EscribirManana.nota(EscribirManana.Marca("14/10/2026", ms(13, 10, 20)), ahora, zona))
        // La regla de los 3 días: el último día que descansa.
        val e = { d: Int -> listOf(intento(Contacto.Tipo.ESCRITO, ms(d, 10, 12))) }
        assertEquals("Descansa hasta hoy", EscribirManana.descansa(e(14), ahora, zona))
        assertEquals("Descansa hasta mañana", EscribirManana.descansa(e(15), ahora, zona))
        assertEquals("Descansa hasta el domingo 18", EscribirManana.descansa(e(16), ahora, zona))
        assertNull(EscribirManana.descansa(e(12), ahora, zona))
        assertNull(EscribirManana.descansa(listOf(intento(Contacto.Tipo.VISTA, ms(16, 10, 9))), ahora, zona))
        assertNull(EscribirManana.descansa(emptyList(), ahora, zona))
    }

    @Test fun elBoton() {
        val noche = ms(16, 10, 22)
        assertEquals("Escribirle mañana: apartarlo para escribirle mañana, sábado 17", EscribirManana.botonLeer(noche, zona))
        assertEquals("Escribirle mañana: apartarlo para escribirle hoy", EscribirManana.botonLeer(ms(17, 10, 2), zona))
        val m = EscribirManana.Marca("17/10/2026", noche)
        assertEquals("Para escribirle mañana, sábado 17 · Quitar", EscribirManana.apartado(m, noche, zona))
        assertEquals("Apartado para escribirle mañana, sábado 17. Tocar para quitarlo", EscribirManana.apartadoLeer(m, noche, zona))
        assertEquals("Apartado para escribirle mañana, sábado 17", EscribirManana.avisoApartado("17/10/2026", noche, zona))
        assertEquals("Para escribirle hoy · Quitar", EscribirManana.apartado(deAnoche, ahora, zona))
        assertEquals("Para escribirle desde el miércoles 14 · Quitar",
            EscribirManana.apartado(EscribirManana.Marca("14/10/2026", ms(13, 10, 20)), ahora, zona))
    }

    @Test fun hoyYLaTarjeta() {
        val r = EscribirManana.Resumen(5, 3, 0, null)
        assertEquals("los que apartaste", EscribirManana.renglonSub(r))
        assertEquals("DE 8", EscribirManana.deTotal(r))
        assertEquals("Para escribir hoy: te faltan 5 de 8. Toca para verlos.", EscribirManana.renglonLeer(r))
        assertEquals("ya les escribiste a todos", EscribirManana.renglonSub(EscribirManana.Resumen(0, 8, 0, null)))
        assertEquals("Para escribir hoy: te falta 1 de 1. Toca para verlos.", EscribirManana.renglonLeer(EscribirManana.Resumen(1, 0, 0, null)))
        assertEquals("ya le escribiste", EscribirManana.renglonSub(EscribirManana.Resumen(0, 1, 0, null)))

        val t = EscribirManana.tarjeta(r, zona)
        assertEquals("5", t.cifra)
        assertEquals(" de 8", t.de)
        assertEquals("Para escribir hoy", t.titulo)
        assertEquals("ya les escribiste a 3", t.sub)
        // v480 · Con los de mañana junto a lo de hoy, la tarjeta los dice.
        assertEquals("y 2 para mañana", EscribirManana.tarjeta(EscribirManana.Resumen(4, 0, 2, "17/10/2026"), zona).sub)
        val m = EscribirManana.tarjeta(EscribirManana.Resumen(0, 0, 6, "17/10/2026"), zona)
        assertEquals("6", m.cifra)
        assertEquals("", m.de)
        assertEquals("Para mañana", m.titulo)
        assertEquals("los que apartaste para el sábado 17", m.sub)
        val nada = EscribirManana.tarjeta(EscribirManana.Resumen(0, 0, 0, null), zona)
        assertEquals("0", nada.cifra)
        assertEquals("Para escribir hoy", nada.titulo)
        assertEquals("apártalos desde su ficha", nada.sub)
    }

    /** v480 · En la noche: lo de mañana se ve en Hoy y en Clientes en cuanto no falta nadie de hoy. */
    @Test fun deNoche() {
        // Con pendientes de hoy: lo de hoy, y los de mañana en la línea de abajo.
        val ambos = EscribirManana.renglon(EscribirManana.Resumen(4, 0, 2, "17/10/2026"), zona)
        assertEquals("4", ambos.cifra)
        assertEquals("DE 4", ambos.de)
        assertEquals("Para escribir hoy", ambos.titulo)
        assertEquals("y 2 para mañana", ambos.sub)
        assertEquals("Para escribir hoy: te faltan 4 de 4, y 2 para mañana. Toca para verlos.", ambos.leer)
        assertEquals(EscribirManana.Tarjeta("5", "DE 8", "Para escribir hoy", "los que apartaste",
            "Para escribir hoy: te faltan 5 de 8. Toca para verlos."),
            EscribirManana.renglon(EscribirManana.Resumen(5, 3, 0, null), zona))
        // Solo los de mañana (apartados esta noche): «Para mañana», sin el «DE».
        val noche = EscribirManana.renglon(EscribirManana.Resumen(0, 0, 6, "17/10/2026"), zona)
        assertEquals("6", noche.cifra)
        assertEquals("", noche.de)
        assertEquals("Para mañana", noche.titulo)
        assertEquals("los que apartaste para el sábado 17", noche.sub)
        assertEquals("Para mañana: 6 apartados para el sábado 17", noche.leer)
        // Ya les escribió a todos los de hoy: también lo de mañana, en Hoy y en la tarjeta.
        assertEquals(noche, EscribirManana.renglon(EscribirManana.Resumen(0, 8, 6, "17/10/2026"), zona))
        assertEquals("Para mañana", EscribirManana.tarjeta(EscribirManana.Resumen(0, 8, 6, "17/10/2026"), zona).titulo)
        assertEquals("Ya les escribiste a todos · 6 para mañana", EscribirManana.subtitulo(EscribirManana.Resumen(0, 8, 6, "17/10/2026")))
        // Sin nada para mañana, lo de hoy aunque ya esté todo escrito.
        val listos = EscribirManana.renglon(EscribirManana.Resumen(0, 8, 0, null), zona)
        assertEquals("0", listos.cifra)
        assertEquals("ya les escribiste a todos", listos.sub)
        assertEquals("1 apartado para el sábado 17", EscribirManana.renglon(EscribirManana.Resumen(0, 0, 1, "17/10/2026"), zona).leer
            .removePrefix("Para mañana: "))
    }

    @Test fun laLista() {
        assertEquals("Te faltan 5 de 8 · por zona", EscribirManana.subtitulo(EscribirManana.Resumen(5, 3, 0, null)))
        assertEquals("Te falta 1 de 1 · por zona", EscribirManana.subtitulo(EscribirManana.Resumen(1, 0, 0, null)))
        assertEquals("Ya les escribiste a todos", EscribirManana.subtitulo(EscribirManana.Resumen(0, 8, 0, null)))
        assertEquals("Nadie para hoy · 6 para mañana", EscribirManana.subtitulo(EscribirManana.Resumen(0, 0, 6, "17/10/2026")))
        assertEquals("Nadie para hoy", EscribirManana.subtitulo(EscribirManana.Resumen(0, 0, 0, null)))
        assertEquals("PARA MAÑANA · SÁBADO 17", EscribirManana.grupoManana("17/10/2026", zona))
        assertEquals("PARA MAÑANA", EscribirManana.grupoManana(null, zona))
        assertEquals("Ya le escribiste a 1 · está en «Escritos hoy»", EscribirManana.yaEscritos(1))
        assertEquals("Ya les escribiste a 3 · están en «Escritos hoy»", EscribirManana.yaEscritos(3))
        assertEquals("¿Quitar de la lista al que falta hoy?", EscribirManana.confirmarTitulo(1, hasta = false))
        assertEquals("¿Quitar a los 5 de hoy de la lista?", EscribirManana.confirmarTitulo(5, hasta = false))
        assertEquals("Quitaste a 5 de la lista", EscribirManana.avisoQuitados(5))
    }

    @Test fun ningunTextoVacio() {
        val textos = mutableListOf(
            EscribirManana.BOTON, EscribirManana.TITULO, EscribirManana.FILTRO, EscribirManana.TITULO_MANANA,
            EscribirManana.AVISO_QUITADO, EscribirManana.BOTON_QUITAR, EscribirManana.CONFIRMAR_TEXTO,
            EscribirManana.VACIO_TITULO, EscribirManana.VACIO_TEXTO,
        )
        for (r in listOf(EscribirManana.Resumen(0, 0, 0, null), EscribirManana.Resumen(3, 0, 0, null),
                EscribirManana.Resumen(0, 2, 0, null), EscribirManana.Resumen(0, 0, 4, "rara"),
                EscribirManana.Resumen(2, 1, 3, "17/10/2026"), EscribirManana.Resumen(0, 2, 3, "17/10/2026"))) {
            val t = EscribirManana.tarjeta(r, zona)
            val h = EscribirManana.renglon(r, zona)
            textos += listOf(t.cifra, t.titulo, t.sub, t.leer, EscribirManana.subtitulo(r), EscribirManana.renglonSub(r),
                EscribirManana.renglonLeer(r), EscribirManana.deTotal(r), h.cifra, h.titulo, h.sub, h.leer)
        }
        val rara = EscribirManana.Marca("rara", 5L)
        textos += listOf(EscribirManana.apartado(rara, ahora, zona), EscribirManana.nota(rara, ahora, zona),
            EscribirManana.grupoManana("rara", zona))
        for (t in textos) assertTrue("vacío: «$t»", t.isNotBlank())
    }
}
