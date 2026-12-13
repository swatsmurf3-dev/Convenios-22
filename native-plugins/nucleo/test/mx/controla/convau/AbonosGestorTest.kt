package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * v555 · Quién abona con gestor (AbonosGestor, PLAN-GALA.md §68). Los días son inventados; «hoy» es el
 * domingo 13-dic-2026.
 */
class AbonosGestorTest {

    private val hoy = "2026-12-13"

    /** El día `hace` días antes de hoy, como lo escribe la carga («2026-12-06»). */
    private fun dia(hace: Int): String {
        val c = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { clear(); set(2026, 11, 13) }
        c.add(Calendar.DAY_OF_MONTH, -hace)
        return "%04d-%02d-%02d".format(c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
    }

    /** Un cliente con `abonosGestor`: hace cuántos días y si fue tuyo (1) u otro gestor (0). */
    private fun crudo(vararg dias: Pair<Int, Any?>): Map<String, Any?> =
        mapOf(AbonosGestor.CAMPO to mapOf("f" to "2026-12-11", "dias" to dias.associate { (h, v) -> dia(h) to v }))

    private fun de(vararg dias: Pair<Int, Any?>) = AbonosGestor.de(crudo(*dias), hoy)

    @Test fun losNiveles() {
        // Te abona seguido: 2 o más días contigo.
        val dos = de(3 to 1L, 20 to 1L)!!
        assertEquals(AbonosGestor.Abonos(AbonosGestor.Nivel.TE_ABONA, 2, 2, 3), dos)
        assertEquals(AbonosGestor.Texto("Te abonó 2 veces", "Te abonó 2 veces", "te abonó 2 veces en 12 semanas"),
            AbonosGestor.texto(dos))
        val mezcla = de(3 to 1L, 10 to 0L, 20 to 1L, 30 to 0L, 40 to 0L)!!
        assertEquals(AbonosGestor.Abonos(AbonosGestor.Nivel.TE_ABONA, 2, 5, 3), mezcla)
        assertEquals(AbonosGestor.Texto("Te abonó 2 de 5 veces", "Te abonó 2 veces", "te abonó 2 de 5 veces en 12 semanas"),
            AbonosGestor.texto(mezcla))

        // Te abonó una vez.
        val una = de(50 to 1L, 7 to 0L, 14 to 0L, 21 to 0L)!!
        assertEquals(AbonosGestor.Abonos(AbonosGestor.Nivel.TE_ABONO_UNA_VEZ, 1, 4, 7), una)
        assertEquals(AbonosGestor.Texto("Te abonó 1 de 4 veces", "Te abonó 1 vez", "te abonó 1 de 4 veces en 12 semanas"),
            AbonosGestor.texto(una))
        val solo = de(60 to 1L)!!
        assertEquals(AbonosGestor.Nivel.TE_ABONO_UNA_VEZ, solo.nivel)
        assertEquals(AbonosGestor.Texto("Te abonó 1 vez", "Te abonó 1 vez", "te abonó 1 vez en 12 semanas"), AbonosGestor.texto(solo))
        // Una vez contigo, aunque fuera hace mucho dentro de la ventana: no le pide nada al último.
        assertEquals(AbonosGestor.Nivel.TE_ABONO_UNA_VEZ, de(83 to 1L)?.nivel)

        // Seguido con gestor: 3 o más, ninguno contigo, el último hace 28 días o menos.
        val gestor = de(28 to 0L, 40 to 0L, 70 to 0L)!!
        assertEquals(AbonosGestor.Abonos(AbonosGestor.Nivel.CON_GESTOR, 0, 3, 28), gestor)
        assertEquals(AbonosGestor.Texto("Abonó 3 veces con gestor", "Abonó 3 veces", "abonó 3 veces con gestor en 12 semanas"),
            AbonosGestor.texto(gestor))
        assertNull("el último hace 29 días", de(29 to 0L, 40 to 0L, 70 to 0L))
        assertNull("solo 2 con gestor", de(1 to 0L, 8 to 0L))
        assertEquals(12, de(*Array(12) { (it * 7) to 0L })!!.total)
    }

    @Test fun laVentana() {
        // 84 días con hoy: hace 83 cuenta, hace 84 no; un día futuro tampoco.
        assertEquals(AbonosGestor.Nivel.TE_ABONA, de(0 to 1L, 83 to 1L)?.nivel)
        assertEquals(AbonosGestor.Nivel.TE_ABONO_UNA_VEZ, de(0 to 1L, 84 to 1L)?.nivel)
        assertEquals(AbonosGestor.Nivel.TE_ABONO_UNA_VEZ, de(0 to 1L, -1 to 1L)?.nivel)
        assertNull("todo fuera de la ventana", de(84 to 1L, 90 to 1L, 120 to 0L))
        // Lo de hace más de 12 semanas se cae solo con los días, sin otra carga: de «te abona» a nada.
        val c = crudo(80 to 1L, 82 to 1L)
        assertEquals(AbonosGestor.Nivel.TE_ABONA, AbonosGestor.de(c, hoy)?.nivel)
        assertEquals(AbonosGestor.Nivel.TE_ABONO_UNA_VEZ, AbonosGestor.de(c, "2026-12-15")?.nivel)
        assertNull(AbonosGestor.de(c, "2026-12-17"))
    }

    @Test fun loQueTraeLaCarga() {
        // Tuyo: 1 (Long o Double, como lo da Firebase), true o «1». Lo demás, otro gestor.
        for (v in listOf<Any?>(1L, 1, 1.0, true, "1", " 1 ")) assertEquals("$v", 1, de(3 to v)?.tuyos)
        for (v in listOf<Any?>(0L, 0.0, false, "0", null, "sí", 2L)) assertEquals("$v", 0, AbonosGestor.de(
            crudo(3 to v, 10 to 0L, 17 to 0L), hoy)?.tuyos)
        // El mismo día escrito de dos formas cuenta una vez, y es tuyo si alguna lo dice.
        val doble = mapOf(AbonosGestor.CAMPO to mapOf("dias" to mapOf("2026-12-06" to 0L, "6/12/2026" to 1L)))
        assertEquals(AbonosGestor.Abonos(AbonosGestor.Nivel.TE_ABONO_UNA_VEZ, 1, 1, 7), AbonosGestor.de(doble, hoy))
        // En el otro orden, igual: el «otro gestor» que llega después no borra el tuyo.
        val alReves = mapOf(AbonosGestor.CAMPO to mapOf("dias" to mapOf("6/12/2026" to 1L, "2026-12-06" to 0L)))
        assertEquals(AbonosGestor.Abonos(AbonosGestor.Nivel.TE_ABONO_UNA_VEZ, 1, 1, 7), AbonosGestor.de(alReves, hoy))
        // Lo que no es fecha no cuenta.
        val raro = mapOf(AbonosGestor.CAMPO to mapOf("dias" to mapOf("2026-02-30" to 1L, "ayer" to 1L, "" to 1L, "2026-12-10" to 1L)))
        assertEquals(1, AbonosGestor.de(raro, hoy)?.total)
        // Sin el campo, sin días, con otra forma o sin hoy: nada.
        assertNull(AbonosGestor.de(null, hoy))
        assertNull(AbonosGestor.de(emptyMap(), hoy))
        assertNull(AbonosGestor.de(mapOf(AbonosGestor.CAMPO to mapOf("f" to hoy)), hoy))
        assertNull(AbonosGestor.de(mapOf(AbonosGestor.CAMPO to "2026-12-06"), hoy))
        assertNull(AbonosGestor.de(mapOf(AbonosGestor.CAMPO to mapOf("dias" to listOf("2026-12-06"))), hoy))
        assertNull(AbonosGestor.de(crudo(3 to 1L), "13/12/2026"))
        // No viaja al servidor de mensajes.
        assertTrue(AbonosGestor.CAMPO in FichaConsulta.SOLO_EN_EL_TELEFONO)
    }

    @Test fun elOrdenDelFiltro() {
        val a = AbonosGestor.Abonos(AbonosGestor.Nivel.TE_ABONA, 3, 3, 1)
        val b = AbonosGestor.Abonos(AbonosGestor.Nivel.TE_ABONA, 2, 6, 1)
        val c = AbonosGestor.Abonos(AbonosGestor.Nivel.TE_ABONA, 2, 4, 1)
        val d = AbonosGestor.Abonos(AbonosGestor.Nivel.TE_ABONO_UNA_VEZ, 1, 7, 1)
        val e = AbonosGestor.Abonos(AbonosGestor.Nivel.CON_GESTOR, 0, 9, 1)
        val f = AbonosGestor.Abonos(AbonosGestor.Nivel.CON_GESTOR, 0, 3, 1)
        val orden = listOf(f, null, d, b, e, c, a).sortedWith(Comparator { x, y -> AbonosGestor.comparar(x, y) })
        assertEquals(listOf(a, b, c, d, e, f, null), orden)
        assertEquals(0, AbonosGestor.comparar(null, null))
        assertEquals(0, AbonosGestor.comparar(c, c.copy(haceUltimo = 50)))
    }

    @Test fun elUltimoAbonoDelBanco() {
        fun u(f: Any?, i: Any?) = AbonosGestor.ultimoAbono(mapOf("fechaUltAbono" to f, "importeUltAbono" to i), hoy)
        assertEquals(AbonosGestor.Ultimo("$300", 9), u("2026-12-04", 300L))
        assertEquals(AbonosGestor.Ultimo("$1,250", 38), u("5/11/2026", 1250.0))
        assertEquals(AbonosGestor.Ultimo("$80", 0), u(hoy, "80"))
        assertEquals("último abono $300, hace 9 días", u("2026-12-04", 300L)!!.leer)
        assertEquals("último abono $80, hoy", u(hoy, 80L)!!.leer)
        // La fecha sola no es pago; ni el importe sin fecha, ni una fecha futura o que no es fecha.
        assertNull(u("2026-12-04", null))
        assertNull(u("2026-12-04", 0L))
        assertNull(u(null, 300L))
        assertNull(u("2026-12-14", 300L))
        assertNull(u("31/02/2026", 300L))
        assertNull(AbonosGestor.ultimoAbono(null, hoy))
    }

    @Test fun loDeLaDerecha() {
        val viejas = FichaConsulta.Renglon("$1,250 · 23 días", "hace 8 d", "", "$1,250", "23 días", 8)
        val sinFecha = FichaConsulta.Renglon("$1,250", "sin fecha", "", "$1,250", null, null)
        val alDia = FichaConsulta.Renglon("$1,250 · 23 días", null, "", "$1,250", "23 días", 2)
        val tuyo = de(3 to 1L, 20 to 1L, 30 to 0L)
        val gestor = de(5 to 0L, 12 to 0L, 19 to 0L, 26 to 0L, 33 to 0L)
        val reciente = AbonosGestor.Ultimo("$300", 9)

        // 1. Las cifras viejas mandan.
        assertEquals(AbonosGestor.Derecha("Cifras de hace 8 días", "Cifras de hace 8 d", AbonosGestor.Tono.AVISO),
            AbonosGestor.derecha(viejas, tuyo, reciente))
        assertEquals(AbonosGestor.Derecha("Cifras sin fecha", "Cifras sin fecha", AbonosGestor.Tono.AVISO),
            AbonosGestor.derecha(sinFecha, null, null))
        // 2. El nivel.
        assertEquals(AbonosGestor.Derecha("Te abonó 2 de 3 veces", "Te abonó 2 veces", AbonosGestor.Tono.TUYO),
            AbonosGestor.derecha(alDia, tuyo, reciente))
        assertEquals(AbonosGestor.Derecha("Abonó 5 veces con gestor", "Abonó 5 veces", AbonosGestor.Tono.GESTOR),
            AbonosGestor.derecha(null, gestor, reciente))
        // 3. El último abono del banco: tenue, en rosa con más de 30 días.
        assertEquals(AbonosGestor.Derecha("Abonó $300 hace 9 días", "Abonó hace 9 d", AbonosGestor.Tono.RECIENTE),
            AbonosGestor.derecha(alDia, null, reciente))
        assertEquals(AbonosGestor.Derecha("Abonó $300 hace 30 días", "Abonó hace 30 d", AbonosGestor.Tono.RECIENTE),
            AbonosGestor.derecha(null, null, AbonosGestor.Ultimo("$300", 30)))
        assertEquals(AbonosGestor.Derecha("Abonó $1,250 hace 1,204 días", "Abonó hace 1,204 d", AbonosGestor.Tono.VIEJO),
            AbonosGestor.derecha(null, null, AbonosGestor.Ultimo("$1,250", 1204)))
        assertEquals("Abonó $300 hoy", AbonosGestor.derecha(null, null, AbonosGestor.Ultimo("$300", 0))!!.largo)
        assertEquals("Abonó ayer", AbonosGestor.derecha(null, null, AbonosGestor.Ultimo("$300", 1))!!.corto)
        // 4. Nada.
        assertNull(AbonosGestor.derecha(alDia, null, null))
        assertNull(AbonosGestor.derecha(null, null, null))

        // La corta va al principio de la larga con GESTOR: la pantalla pinta esa parte en tinta.
        for (n in 3..15) {
            val d = AbonosGestor.derecha(null, AbonosGestor.Abonos(AbonosGestor.Nivel.CON_GESTOR, 0, n, 2), null)!!
            assertTrue(d.largo, d.largo.startsWith(d.corto) && d.largo.length > d.corto.length)
        }
    }

    @Test fun laFormaQueCabe() {
        val d = AbonosGestor.Derecha("Abonó 5 veces con gestor", "Abonó 5 veces", AbonosGestor.Tono.GESTOR)
        val medir: (String) -> Float = { it.length * 6f }  // 24 y 13 letras: 144 y 78
        assertEquals(d.largo, AbonosGestor.forma(d, 0f, 8f, 100f, medir))  // sin nada a la izquierda, la larga
        assertEquals(d.largo, AbonosGestor.forma(d, 70f, 8f, 222f, medir))  // 70 + 8 + 144 = 222
        assertEquals(d.corto, AbonosGestor.forma(d, 71f, 8f, 222f, medir))
        assertEquals(d.corto, AbonosGestor.forma(d, 200f, 8f, 222f, medir))  // ni la corta cabe: la corta igual
    }

    @Test fun losDias() {
        assertEquals(0, AbonosGestor.dia("1970-01-01"))
        assertEquals(-1, AbonosGestor.dia("1969-12-31"))
        assertEquals(11017, AbonosGestor.dia("2000-03-01"))
        assertEquals(19782, AbonosGestor.dia("2024-02-29"))
        assertEquals(20800, AbonosGestor.dia(hoy))
        assertNull(AbonosGestor.dia("2026-02-29"))
        assertNull(AbonosGestor.dia("2026-13-01"))
        assertNull(AbonosGestor.dia("2026-12-1"))
        assertNull(AbonosGestor.dia(null))
    }

    @Test fun lasCifrasPorSeparado() {
        val utc = TimeZone.getTimeZone("UTC")
        val ahora = Calendar.getInstance(utc).apply { clear(); set(2026, 11, 13, 12, 0) }.timeInMillis
        val r = FichaConsulta.renglon(mapOf("pagoRequerido" to 1250L, "diasAtraso" to 23L, "pagoFecha" to "2026-12-05"), ahora, utc)
        assertNotNull(r)
        assertEquals("$1,250 · 23 días", r!!.cifras)
        assertEquals("$1,250", r.requerido)
        assertEquals("23 días", r.dias)
        assertEquals(8, r.edad)
        assertEquals("hace 8 d", r.aviso)
        val soloDias = FichaConsulta.renglon(mapOf("diasAtraso" to 1L), ahora, utc)!!
        assertNull(soloDias.requerido)
        assertEquals("1 día", soloDias.dias)
        assertNull(soloDias.edad)
    }
}
