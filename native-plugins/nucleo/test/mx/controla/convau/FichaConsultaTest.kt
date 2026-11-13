package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * FichaConsultaTest — la ficha para consultar (v456): lo del banco con su
 * fecha, lo que sabes, las referencias, el último mensaje y compartir.
 */
class FichaConsultaTest {

    private val zona: TimeZone = TimeZone.getTimeZone("America/Monterrey")
    private fun ms(d: Int, h: Int, min: Int = 0): Long = Calendar.getInstance(zona).apply {
        clear(); set(2026, 9, d, h, min, 0)
    }.timeInMillis

    /** v506 · El Bluebird guardó las cifras de hoy y los días son de antes: se dice de cuándo. */
    @Test fun losDiasDeAntes() {
        val c = mapOf("pagoRequerido" to 971L, "diasAtraso" to 23L, "pagoFecha" to "2026-11-13", "diasFecha" to "2026-11-04")
        assertEquals("4 nov", FichaConsulta.fechaDias(c))
        assertEquals("Los días de atraso son del 4 nov: el Bluebird no los trae.", FichaConsulta.banco(c)!!.notaDias)
        assertEquals("datos del 13 nov", FichaConsulta.banco(c)!!.fecha)
        assertEquals("4 nov", FichaConsulta.fechaDias(c + ("diasFecha" to "4/11/2026")))
        // De la misma fecha que las cifras, sin días o sin su fecha: nada.
        assertNull(FichaConsulta.fechaDias(c + ("diasFecha" to "2026-11-13")))
        assertNull(FichaConsulta.fechaDias(c - "diasFecha"))
        assertNull(FichaConsulta.fechaDias(c - "diasAtraso"))
        assertNull(FichaConsulta.fechaDias(c + ("diasFecha" to "ayer")))
        assertNull(FichaConsulta.banco(c - "diasFecha")!!.notaDias)
        // v507 · Los que calculó la app con lo del Bluebird lo dicen.
        val calc = mapOf("pagoRequerido" to 971L, "diasAtraso" to 16L, "pagoFecha" to "2026-11-13", "diasCalculados" to true)
        assertEquals(FichaConsulta.NOTA_DIAS_CALCULADOS, FichaConsulta.banco(calc)!!.notaDias)
        assertNull(FichaConsulta.banco(calc - "diasCalculados")!!.notaDias)
    }

    @Test fun banco() {
        val b = FichaConsulta.banco(mapOf("pagoRequerido" to 1100L, "pagoSugerido" to "650", "diasAtraso" to 52.0, "pagoFecha" to "2026-10-03"))!!
        assertEquals(listOf("$1,100" to "pago requerido", "$650" to "pago sugerido", "52" to "días de atraso"), b.cifras)
        assertEquals("datos del 3 oct", b.fecha)
        // fechaDato (la del archivo del banco) gana a pagoFecha.
        assertEquals("datos del 1 oct", FichaConsulta.banco(mapOf("diasAtraso" to 10, "fechaDato" to "1/10/2026", "pagoFecha" to "2026-10-03"))!!.fecha)
        assertEquals("sin fecha", FichaConsulta.banco(mapOf("pagoRequerido" to 500))!!.fecha)
        assertNull(FichaConsulta.banco(mapOf("pagoRequerido" to 0, "nombre" to "Ana")))
    }

    /** v487 · El último abono en «Del banco» (PLAN-GALA §43). «Ahora»: jueves 22 de octubre de 2026. */
    @Test fun ultimoAbono() {
        val ahora = ms(22, 18)
        fun abono(fecha: Any?, importe: Any?) = FichaConsulta.ultimoAbono(mapOf("fechaUltAbono" to fecha, "importeUltAbono" to importe), ahora, zona)
        assertEquals("Último abono: $500, el jue 15 oct (hace 7 días)", abono("2026-10-15", 500L))
        assertEquals("Último abono: $1,250, el mié 21 oct (ayer)", abono("2026-10-21", "1250"))
        assertEquals("Último abono: $300, el jue 22 oct (hoy)", abono("22/10/2026", 300.0))
        assertEquals("Último abono: $80, el mar 29 sep (hace 23 días)", abono("2026-09-29", 80))
        // La fecha sola no es pago (CLAUDE.md §10); una fecha que aún no llega va sin «hace».
        assertNull(abono("2026-10-15", 0))
        assertNull(abono("2026-10-15", null))
        assertNull(abono(null, 500))
        assertNull(abono("hace rato", 500))
        assertEquals("Último abono: $500, el vie 23 oct", abono("2026-10-23", 500))
        // En la tarjeta: con `ahora` trae el abono; sin cifras pero con abono, sale igual; sin `ahora`, como antes.
        val conTodo = mapOf("pagoRequerido" to 1100L, "fechaUltAbono" to "2026-10-15", "importeUltAbono" to 500L)
        assertEquals("Último abono: $500, el jue 15 oct (hace 7 días)", FichaConsulta.banco(conTodo, ahora, zona)!!.abono)
        assertNull(FichaConsulta.banco(conTodo)!!.abono)
        val soloAbono = mapOf("fechaUltAbono" to "2026-10-15", "importeUltAbono" to 500L)
        assertTrue(FichaConsulta.banco(soloAbono, ahora, zona)!!.cifras.isEmpty())
        assertNull(FichaConsulta.banco(soloAbono))
        assertNull(FichaConsulta.banco(mapOf("pagoRequerido" to 1100L), ahora, zona)!!.abono)
        assertTrue(FichaConsulta.SIN_ABONO.isNotBlank())
    }

    @Test fun loQueSabes() {
        val l1 = FichaConsulta.anotarSabe(null, "  llevar   recibo ", ms(2, 10), zona)!!
        assertEquals("llevar recibo", l1[0]["texto"])
        assertEquals("2/10/2026", l1[0]["fecha"])
        // El mismo texto otra vez no se escribe.
        assertNull(FichaConsulta.anotarSabe(l1, "llevar recibo", ms(3, 10), zona))
        assertNull(FichaConsulta.anotarSabe(l1, "   ", ms(3, 10), zona))
        val l2 = FichaConsulta.anotarSabe(l1, "dice que paga el sábado", ms(6, 10), zona)!!
        val s = FichaConsulta.sabes(l2)
        assertEquals(listOf("dice que paga el sábado", "llevar recibo"), s.map { it.texto })
        assertEquals("6 oct", FichaConsulta.diaCorto(s[0].fecha))
        // Un mapa de push también se lee, ordenado por hora.
        val m = mapOf("-a" to mapOf("texto" to "viejo", "ms" to 1.0), "-b" to mapOf("texto" to "nuevo", "ms" to 2.0))
        assertEquals(listOf("nuevo", "viejo"), FichaConsulta.sabes(m).map { it.texto })
        // Vuelve solo a la hoja 7 días.
        assertEquals("dice que paga el sábado", FichaConsulta.sabeVigente(l2, ms(12, 9)))
        assertNull(FichaConsulta.sabeVigente(l2, ms(14, 11)))
        // Tope de 10.
        var g: Any? = null
        for (i in 1..12) g = FichaConsulta.anotarSabe(g, "nota $i", ms(1, 8) + i * 60_000L, zona)
        assertEquals(FichaConsulta.TOPE_SABES, FichaConsulta.sabes(g).size)
    }

    @Test fun referencias() {
        val r = FichaConsulta.referencias(listOf(
            mapOf("nombre" to " Juana  Pérez ", "telefono" to "(834) 205-1187"),
            mapOf("nombre" to "Repetida", "telefono" to "8342051187"),
            mapOf("nombre" to "Lucía", "telefono" to ""),
            mapOf("nombre" to "", "telefono" to ""),
        ))
        assertEquals(listOf("Juana Pérez", "Lucía"), r.map { it.nombre })
        assertEquals("8342051187", r[0].tel10)
        assertEquals("", r[1].tel10)
        assertEquals("834 205 1187", FichaConsulta.telefonoVisible(r[0].telefono))
        assertEquals("Sin teléfono", FichaConsulta.telefonoVisible(""))
        assertTrue(FichaConsulta.referencias("nada").isEmpty())
    }

    @Test fun ultimoMensaje() {
        val mem = "[{\"quien\":\"gestor\",\"texto\":\"Primero\",\"fecha\":" + ms(2, 10) + "}," +
            "{\"quien\":\"gestor\",\"texto\":\"Buenas tardes\",\"fecha\":" + ms(5, 10, 42) + "}," +
            "{\"quien\":\"cliente\",\"texto\":\"Sí\",\"fecha\":" + ms(5, 11) + "}]"
        assertEquals(ms(5, 10, 42) to "Buenas tardes", FichaConsulta.ultimoMensaje(mem))
        assertNull(FichaConsulta.ultimoMensaje(null))
        assertEquals("Último mensaje · lunes 5, 10:42", FichaConsulta.tituloUltimo(ms(5, 10, 42), ms(13, 9), zona))
        assertEquals("Último mensaje · ayer, 10:42", FichaConsulta.tituloUltimo(ms(5, 10, 42), ms(6, 9), zona))
    }

    @Test fun compartir() {
        val c = mapOf<String, Any?>(
            "nombre" to "Rogelio Zúñiga Medina", "numCliente" to "01-01-09338-1730530", "telefono" to "8341172290",
            "domicilio" to "C. Hidalgo  2196", "zona" to "Centro", "pagoRequerido" to 1100, "diasAtraso" to 52, "pagoFecha" to "2026-10-03",
            "notas" to "Trabaja en el mercado",
            "sabes" to listOf(mapOf("texto" to "dice que paga el sábado", "fecha" to "6/10/2026", "ms" to 2.0)),
            "referencias" to listOf(mapOf("nombre" to "Juana Pérez", "telefono" to "8342051187")),
        )
        val s = FichaConsulta.compartir(c)
        assertEquals("Cliente: Rogelio Zúñiga Medina", s.asunto)
        assertEquals("""
            👤 Rogelio Zúñiga Medina
            # 01-01-09338-1730530
            📞 834 117 2290
            📍 C. Hidalgo 2196
            Zona: Centro

            Del banco (datos del 3 oct):
            · Pago requerido: $1,100
            · Días de atraso: 52

            Nota: Trabaja en el mercado

            Lo que se sabe:
            · 6 oct · dice que paga el sábado

            Referencias (solo para localizarlo):
            · Juana Pérez · 834 205 1187
        """.trimIndent(), s.texto)
        // Sin nada más que el nombre, nunca vacío.
        assertEquals("👤 Sin nombre", FichaConsulta.compartir(emptyMap()).texto.lines().first().replace(ClientesGala.SIN_NOMBRE, "Sin nombre"))
    }

    @Test fun ultimoSinTexto() {
        // v465 · El último escrito vino de otro teléfono: la memoria de este tiene uno más viejo.
        val E = Contacto.Tipo.ESCRITO
        val intentos = listOf(Contacto.Intento(E, ms(3, 10)), Contacto.Intento(Contacto.Tipo.VISTA, ms(6, 9)), Contacto.Intento(E, ms(5, 10, 42)))
        assertEquals(ms(5, 10, 42), FichaConsulta.ultimoSinTexto(intentos, memoriaMs = ms(3, 10)))
        // El último escrito es el de la memoria (o casi a la misma hora): no hay nada que avisar.
        assertNull(FichaConsulta.ultimoSinTexto(intentos, memoriaMs = ms(5, 10, 43)))
        // Sin memoria, el último escrito.
        assertEquals(ms(5, 10, 42), FichaConsulta.ultimoSinTexto(intentos, memoriaMs = null))
        // Sin escritos, o solo días del Centro sin hora: nada.
        assertNull(FichaConsulta.ultimoSinTexto(intentos.filter { it.tipo != E }, null))
        assertNull(FichaConsulta.ultimoSinTexto(listOf(Contacto.Intento(E, ms(5, 0, 1), Contacto.DEL_CENTRO)), null))
        assertTrue(FichaConsulta.SIN_TEXTO_AQUI.isNotBlank())
    }

    @Test fun elUltimoEscritoEnWhatsAppLoDice() {
        // v498 · Lo escribió él mismo con el botón verde: la memoria no tiene su texto.
        val E = Contacto.Tipo.ESCRITO
        val w = Contacto.Intento(E, ms(5, 10, 42), Contacto.DE_WHATSAPP)
        val intentos = listOf(Contacto.Intento(E, ms(3, 10)), w)
        val sinTexto = FichaConsulta.ultimoSinTexto(intentos, memoriaMs = ms(3, 10))
        assertEquals(ms(5, 10, 42), sinTexto)
        assertEquals(FichaConsulta.SIN_TEXTO_WHATSAPP, FichaConsulta.notaSinTexto(intentos, sinTexto!!))
        // Uno de otro teléfono sigue diciendo lo de antes.
        assertEquals(FichaConsulta.SIN_TEXTO_AQUI, FichaConsulta.notaSinTexto(intentos, ms(3, 10)))
        assertEquals(FichaConsulta.SIN_TEXTO_AQUI, FichaConsulta.notaSinTexto(emptyList(), ms(3, 10)))
        assertTrue(FichaConsulta.SIN_TEXTO_WHATSAPP.isNotBlank())
    }

    // ── v499 · La edad de las cifras y el renglón de Clientes ────────

    @Test fun laEdadDeLasCifras() {
        val hoy = ms(22, 18, 30)
        // fechaDato manda sobre pagoFecha, como en banco(); los dos formatos.
        assertEquals(9, FichaConsulta.edadCifras(mapOf("fechaDato" to "13/10/2026", "pagoFecha" to "2026-10-22"), hoy, zona))
        assertEquals(0, FichaConsulta.edadCifras(mapOf("pagoFecha" to "2026-10-22"), hoy, zona))
        assertEquals(1, FichaConsulta.edadCifras(mapOf("pagoFecha" to "2026-10-21"), hoy, zona))
        // Recién pasada la medianoche ya es otro día.
        assertEquals(1, FichaConsulta.edadCifras(mapOf("pagoFecha" to "2026-10-21"), ms(22, 0, 5), zona))
        // Una fecha futura cuenta como de hoy; sin fecha o una que no sirve, null.
        assertEquals(0, FichaConsulta.edadCifras(mapOf("pagoFecha" to "2026-10-25"), hoy, zona))
        assertNull(FichaConsulta.edadCifras(mapOf("pagoRequerido" to 500), hoy, zona))
        assertNull(FichaConsulta.edadCifras(mapOf("pagoFecha" to "ayer"), hoy, zona))
        assertNull(FichaConsulta.edadCifras(mapOf("fechaDato" to "40/13/2026"), hoy, zona))

        assertEquals("datos del 13 oct · hace 9 días", FichaConsulta.fechaConEdad("datos del 13 oct", 9))
        assertEquals("datos del 22 oct · hoy", FichaConsulta.fechaConEdad("datos del 22 oct", 0))
        assertEquals("datos del 21 oct · ayer", FichaConsulta.fechaConEdad("datos del 21 oct", 1))
        assertEquals("sin fecha", FichaConsulta.fechaConEdad("sin fecha", null))

        // El aviso, desde una semana (Angel: «de al menos 1 semana»).
        assertNull(FichaConsulta.avisoCifras(6))
        assertTrue(FichaConsulta.avisoCifras(FichaConsulta.CIFRAS_VIEJAS_DIAS)!!.isNotBlank())
        assertTrue(FichaConsulta.avisoCifras(30)!!.contains("PAX"))
        assertNull(FichaConsulta.avisoCifras(null))
    }

    /** v500 · «Cifras nuevas»: con cifras del banco de hoy, ayer o anteayer. */
    @Test fun lasCifrasNuevas() {
        val hoy = ms(22, 18, 30)
        val con = { f: String -> mapOf("pagoRequerido" to 1250L, "diasAtraso" to 23.0, "pagoFecha" to f) }
        assertTrue(FichaConsulta.cifrasNuevas(con("2026-10-22"), hoy, zona))
        assertTrue(FichaConsulta.cifrasNuevas(con("2026-10-21"), hoy, zona))
        assertTrue(FichaConsulta.cifrasNuevas(con("2026-10-20"), hoy, zona))
        assertFalse(FichaConsulta.cifrasNuevas(con("2026-10-19"), hoy, zona))
        // fechaDato manda, como en banco(): cifras viejas aunque pagoFecha sea de hoy.
        assertFalse(FichaConsulta.cifrasNuevas(con("2026-10-22") + ("fechaDato" to "13/10/2026"), hoy, zona))
        // Sin fecha no se sabe si son nuevas; sin requerido ni días no hay nada que ver.
        assertFalse(FichaConsulta.cifrasNuevas(mapOf("pagoRequerido" to 500L), hoy, zona))
        assertFalse(FichaConsulta.cifrasNuevas(mapOf("pagoSugerido" to 800L, "pagoFecha" to "2026-10-22"), hoy, zona))
        // Solo los días de atraso también cuentan (el renglón los enseña).
        assertTrue(FichaConsulta.cifrasNuevas(mapOf("diasAtraso" to 0L, "pagoFecha" to "2026-10-21"), hoy, zona))

        assertEquals("Datos del 22 oct · hoy", FichaConsulta.notaCifrasNuevas(con("2026-10-22"), hoy, zona))
        assertEquals("Datos del 21 oct · ayer", FichaConsulta.notaCifrasNuevas(con("2026-10-21"), hoy, zona))
        assertEquals("Datos del 20 oct · hace 2 días", FichaConsulta.notaCifrasNuevas(con("2026-10-20"), hoy, zona))
        assertNull(FichaConsulta.notaCifrasNuevas(mapOf("pagoRequerido" to 500L), hoy, zona))
        assertNull(FichaConsulta.notaCifrasNuevas(mapOf("pagoFecha" to "2026-10-22"), hoy, zona))
    }

    @Test fun lasCifrasEnElRenglon() {
        val hoy = ms(22, 18, 30)
        // Recientes: solo las cifras, sin aviso.
        val r = FichaConsulta.renglon(mapOf("pagoRequerido" to 1250L, "diasAtraso" to 23.0, "pagoFecha" to "2026-10-20"), hoy, zona)!!
        assertEquals("$1,250 · 23 días", r.cifras)
        assertNull(r.aviso)
        assertEquals("pago requerido $1,250, 23 días de atraso, cifras de hace 2 días", r.leer)
        // De una semana o más: «hace N d» en ámbar.
        val v = FichaConsulta.renglon(mapOf("pagoRequerido" to "12345", "diasAtraso" to 120, "fechaDato" to "15/10/2026"), hoy, zona)!!
        assertEquals("$12,345 · 120 días", v.cifras)
        assertEquals("hace 7 d", v.aviso)
        assertEquals("pago requerido $12,345, 120 días de atraso, cifras de hace 7 días", v.leer)
        // Sin fecha: lo dice (nunca un silencio).
        val s = FichaConsulta.renglon(mapOf("diasAtraso" to 1), hoy, zona)!!
        assertEquals("1 día", s.cifras)
        assertEquals("sin fecha", s.aviso)
        assertEquals("1 día de atraso, cifras sin fecha", s.leer)
        // Solo el requerido; 0 días sí es una cifra.
        assertEquals("$900", FichaConsulta.renglon(mapOf("pagoRequerido" to 900, "pagoFecha" to "2026-10-22"), hoy, zona)!!.cifras)
        assertEquals("0 días", FichaConsulta.renglon(mapOf("diasAtraso" to 0, "pagoFecha" to "2026-10-22"), hoy, zona)!!.cifras)
        // Sin requerido ni días (o solo el sugerido): nada, el renglón queda como antes.
        assertNull(FichaConsulta.renglon(mapOf("pagoSugerido" to 650, "pagoFecha" to "2026-10-22"), hoy, zona))
        assertNull(FichaConsulta.renglon(mapOf("pagoRequerido" to 0, "nombre" to "Ana"), hoy, zona))
        assertNull(FichaConsulta.renglon(emptyMap(), hoy, zona))
    }
}
