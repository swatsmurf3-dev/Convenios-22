package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/** v536 · La tarjeta «Del banco» de la ficha, con lo guardado en el cliente (TarjetaBanco). */
class TarjetaBancoTest {

    private val utc = TimeZone.getTimeZone("UTC")
    private val ahora = Calendar.getInstance(utc).apply { clear(); set(2026, 11, 4, 12, 0) }.timeInMillis

    /** Como queda YANETH después de leerla en el Bluebird hoy (la foto de Angel del 4-dic). */
    private val leidaHoy = mapOf<String, Any?>(
        "pagoRequerido" to 971L, "pagoSugerido" to 1339L, "pagoFecha" to "2026-12-04", "diasAtraso" to 16L, "diasCalculados" to true,
        "cifrasPax" to mapOf("f" to "2026-12-04", "r" to 971L, "atraso" to 948L, "moratorios" to 23L, "liquidar" to 12461L, "semanal" to 368L),
        "campanaPax" to mapOf("f" to "2026-12-04", "planes" to listOf(mapOf("n" to "Regularizacion Legendaria", "t" to 1033L, "i" to 1033L, "s" to 0L, "p" to "0 semanas"))),
    )

    @Test fun loLeidoHoySeVeEnLaFicha() {
        val t = TarjetaBanco.de(leidaHoy, ahora, utc, conAbono = true, conEdad = true)!!
        assertEquals("Del banco · 4 dic · hoy", t.rotulo)
        assertEquals(listOf("$971" to "pago requerido", "$1,339" to "pago sugerido", "16" to "días de atraso"), t.cifras)
        assertEquals(listOf("Atraso $948 · Moratorios $23", "Liquidar $12,461 · Pago semanal $368"), t.renglones)
        assertEquals(listOf(listOf("Campaña · Regularizacion Legendaria", "Total $1,033 · Inicial $1,033 · 0 semanas")), t.campana)
        assertNull(t.campanaFecha)
        assertEquals(FichaConsulta.NOTA_DIAS_CALCULADOS, t.nota)
        assertEquals(FichaConsulta.SIN_ABONO, t.abono)
        assertNull(t.aviso)
        // Tres datos por renglón como mucho (CLAUDE.md §12).
        for (r in t.renglones + t.campana.flatten()) assertTrue(r, r.split(" · ").size <= 3)
    }

    @Test fun lasDemasCifrasSoloSiSonDeEsasCifras() {
        // Después llegaron otras cifras (la carga del banco, la hoja Mensaje): ya no se enseñan.
        val otroRequerido = leidaHoy + ("pagoRequerido" to 1200L)
        assertTrue(TarjetaBanco.de(otroRequerido, ahora, utc, true, true)!!.renglones.isEmpty())
        val otroDia = leidaHoy + ("pagoFecha" to "2026-12-05")
        assertTrue(TarjetaBanco.de(otroDia, ahora, utc, true, true)!!.renglones.isEmpty())
        // fechaDato (cargas viejas) manda sobre pagoFecha, como en «Del banco».
        val conFechaDato = leidaHoy + ("fechaDato" to "1/12/2026")
        assertTrue(TarjetaBanco.de(conFechaDato, ahora, utc, true, true)!!.renglones.isEmpty())
        // Firebase da los números como Double o texto, y la fecha en D/M/AAAA también sirve.
        val raro = leidaHoy + ("pagoRequerido" to 971.0) + ("cifrasPax" to mapOf("f" to "4/12/2026", "r" to "971", "atraso" to 948.0))
        assertEquals(listOf("Atraso $948"), TarjetaBanco.de(raro, ahora, utc, true, true)!!.renglones)
        // Sin cifrasPax o sin `r`: nada.
        assertTrue(TarjetaBanco.de(leidaHoy - "cifrasPax", ahora, utc, true, true)!!.renglones.isEmpty())
        assertTrue(TarjetaBanco.de(leidaHoy + ("cifrasPax" to mapOf("f" to "2026-12-04", "atraso" to 1L)), ahora, utc, true, true)!!.renglones.isEmpty())
    }

    @Test fun laCampanaConSuFecha() {
        // De otro día que las cifras: se dice de cuándo.
        val vieja = leidaHoy + ("campanaPax" to mapOf("f" to "2026-12-01", "planes" to listOf(mapOf("n" to "Regularizacion", "t" to 900L))))
        val t = TarjetaBanco.de(vieja, ahora, utc, true, true)!!
        assertEquals(listOf(listOf("Campaña · Regularizacion", "Total $900")), t.campana)
        assertEquals("Campaña leída el 1 dic · hace 3 días", t.campanaFecha)
        // Sin campaña, con su fecha.
        val sin = leidaHoy + ("campanaPax" to mapOf("f" to "2026-12-03", "sin" to true))
        val ts = TarjetaBanco.de(sin, ahora, utc, true, true)!!
        assertEquals(listOf(listOf(LecturaPax.SIN_CAMPANA)), ts.campana)
        assertEquals("Leído el 3 dic · ayer", ts.campanaFecha)
        // Dos planes, cada uno con sus renglones.
        val dos = leidaHoy + ("campanaPax" to mapOf("f" to "2026-12-04", "planes" to listOf(
            mapOf("n" to "Uno", "t" to 900L), mapOf("n" to "Dos", "i" to 300L, "s" to 150L, "p" to "4 semanas"))))
        assertEquals(
            listOf(listOf("Campaña · Uno", "Total $900"), listOf("Campaña · Dos", "Inicial $300 · 4 semanas", "Semanal $150")),
            TarjetaBanco.de(dos, ahora, utc, true, true)!!.campana,
        )
        // Solo la campaña (sin cifras): el rótulo lleva su fecha y, de una semana o más, el aviso.
        val soloCampana = mapOf<String, Any?>("campanaPax" to mapOf("f" to "2026-11-20", "planes" to listOf(mapOf("n" to "Regularizacion", "t" to 900L))))
        val tc = TarjetaBanco.de(soloCampana, ahora, utc, conAbono = false, conEdad = true)!!
        assertEquals("Del banco · 20 nov · hace 14 días", tc.rotulo)
        assertNull(tc.campanaFecha)
        assertTrue(tc.cifras.isEmpty() && tc.renglones.isEmpty())
        assertEquals(TarjetaBanco.CAMPANA_VIEJA, tc.aviso)
        assertNull(tc.abono)
    }

    @Test fun comoDelBancoSinLoDelBluebird() {
        // Un cliente de la carga del banco, sin nada del Bluebird: lo de «Del banco» de antes.
        val delBanco = mapOf<String, Any?>("pagoRequerido" to 1250L, "diasAtraso" to 23L, "fechaDato" to "20/11/2026",
            "fechaUltAbono" to "15/11/2026", "importeUltAbono" to 500L)
        val t = TarjetaBanco.de(delBanco, ahora, utc, true, true)!!
        assertEquals("Del banco · 20 nov · hace 14 días", t.rotulo)
        assertEquals(listOf("$1,250" to "pago requerido", "23" to "días de atraso"), t.cifras)
        assertTrue(t.renglones.isEmpty() && t.campana.isEmpty())
        assertEquals("Último abono: $500, el dom 15 nov (hace 19 días)", t.abono)
        assertEquals(FichaConsulta.avisoCifras(14), t.aviso)
        // Sin los interruptores de la edad y del abono: la fecha tal cual y sin abono ni aviso.
        val sin = TarjetaBanco.de(delBanco, ahora, utc, conAbono = false, conEdad = false)!!
        assertEquals("Del banco · 20 nov", sin.rotulo)
        assertNull(sin.abono)
        assertNull(sin.aviso)
        // Cifras sin fecha.
        assertEquals("Del banco · sin fecha", TarjetaBanco.de(mapOf("pagoRequerido" to 900L), ahora, utc, true, true)!!.rotulo)
        // Sin nada del banco: no hay tarjeta. Con solo el abono, sí.
        assertNull(TarjetaBanco.de(mapOf("nombre" to "X"), ahora, utc, true, true))
        assertNull(TarjetaBanco.de(mapOf("fechaUltAbono" to "15/11/2026", "importeUltAbono" to 500L), ahora, utc, conAbono = false, conEdad = true))
        assertEquals("Último abono: $500, el dom 15 nov (hace 19 días)",
            TarjetaBanco.de(mapOf("fechaUltAbono" to "15/11/2026", "importeUltAbono" to 500L), ahora, utc, true, true)!!.abono)
        // Durante la lectura, el abono solo si lo hay.
        assertEquals("Último abono: $500, el dom 15 nov (hace 19 días)", TarjetaBanco.abonoEnLectura(delBanco, ahora, utc, true))
        assertNull(TarjetaBanco.abonoEnLectura(leidaHoy, ahora, utc, true))
        assertNull(TarjetaBanco.abonoEnLectura(delBanco, ahora, utc, false))
    }

    @Test fun ningunTextoVacio() {
        val casos = listOf(
            leidaHoy,
            leidaHoy + ("campanaPax" to mapOf("f" to "2026-12-03", "sin" to true)),
            mapOf("pagoRequerido" to 900L),
            mapOf<String, Any?>("campanaPax" to mapOf("f" to "basura", "planes" to listOf(mapOf<String, Any?>()))),
        )
        for (c in casos) {
            val t = TarjetaBanco.de(c, ahora, utc, true, true) ?: continue
            val textos = listOf(t.rotulo) + t.cifras.flatMap { listOf(it.first, it.second) } + t.renglones + t.campana.flatten() +
                listOfNotNull(t.campanaFecha, t.nota, t.abono, t.aviso)
            for (x in textos) assertTrue("vacío en $c", x.isNotBlank())
        }
        assertTrue(TarjetaBanco.CAMPANA_VIEJA.isNotBlank() && TarjetaBanco.TITULO.isNotBlank())
    }
}
