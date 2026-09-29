package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaContratoTest — la ficha del cliente, igual que la de JS (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA. Los esperados salen de
 * ejecutar el `window.openModal` de producción (www/index.html) sobre
 * los clientes de abajo, y de las funciones reales de JS y V8:
 *
 *     node herramientas/espejo-ficha.mjs --junit=kotlin > native-plugins/nucleo/test/mx/controla/convau/FichaContratoTest.kt
 *
 * Se generó en DOS zonas horarias, Monterrey y UTC, y la prueba corre
 * en las dos poniendo la zona de la JVM a mano (y regresándola): la
 * corrección de la v414 solo se ve en Monterrey, y un CI en UTC no la
 * probaría.
 *
 * LA HORA ESTÁ CONGELADA: lunes 28-sep-2026, 12:00 en Monterrey.
 *
 * Cada cliente es una trampa de la cartera real (el comentario de cada
 * caso dice cuál). Los mapas de historialPagos van en desorden a
 * propósito: el SDK de Android los entrega como HashMap.
 *
 * Aquí se prueba además lo que la herramienta no puede: los dígitos de
 * numeroJs contra String(d) de JS, y el -0 que llega como Any.
 *
 * Si falla, el mensaje dice la ruta exacta de la primera diferencia
 * (EspejoArbol), no un "expected true but was false".
 */
class FichaContratoTest {

    private class Caso(val clave: String, val crudo: Map<String, Any?>, val monterrey: Map<String, Any?>, val utc: Map<String, Any?>)

    private val ahora = 1790618400000L

    private fun enZona(zona: String, bloque: () -> Unit) {
        val antes = TimeZone.getDefault()
        try {
            TimeZone.setDefault(TimeZone.getTimeZone(zona))
            bloque()
        } finally {
            TimeZone.setDefault(antes)
        }
    }

    private fun casos(): List<Caso> = listOf(
        caso01(),
        caso02(),
        caso03(),
        caso04(),
        caso05(),
        caso06(),
        caso07(),
        caso08(),
        caso09(),
        caso10(),
        caso11(),
        caso12(),
        caso13(),
        caso14(),
        caso15(),
        caso16(),
        caso17(),
        caso18(),
        caso19(),
        caso20(),
        caso21(),
        caso22(),
        caso23(),
        caso24(),
        caso25(),
        caso26(),
        caso27(),
        caso28(),
        caso29(),
        caso30()
    )

    @Test
    fun fichaIgualQueJsEnMonterrey() = enZona("America/Monterrey") {
        for (c in casos()) assertNull(c.clave, EspejoArbol.primeraDiferencia(c.monterrey, FichaContrato.armar(c.clave to c.crudo, ahora)))
    }

    @Test
    fun fichaIgualQueJsEnUtc() = enZona("UTC") {
        for (c in casos()) assertNull(c.clave, EspejoArbol.primeraDiferencia(c.utc, FichaContrato.armar(c.clave to c.crudo, ahora)))
    }

    @Test
    fun losCamposSonLosDeDatosFicha() {
        // Todo campo de datosFicha está portado o excluido a propósito.
        val deJs = listOf("clienteId", "nombre", "telefono", "domicilio", "estado", "estadoTexto", "cuota", "diaPago", "saldoTexto", "mostrarWhatsapp", "mostrarSaldo", "fotoPersona", "fotoDomicilio", "fotosOrigen", "mostrarProgreso", "pagosHechos", "pagosTotal", "pagosPct", "esNoContactable", "zonaOriginal", "puedeCobrar", "historialJson", "numCliente", "zona", "tipo", "deudaTotal", "inicial", "totalAbonado", "saldo", "fechaInicio", "proximoPago", "semanasAtraso", "montoAtraso", "notas", "pendientesJson", "fichaDirecta")
        assertEquals(deJs.sorted(), (FichaContrato.CAMPOS + FichaContrato.EXCLUIDOS).sorted())
    }

    private fun comparaFechas(casos: List<Pair<Any?, Long?>>) {
        for ((v, t) in casos) {
            val k = FichaContrato.nuevaFecha(v)
            if (t == null) assertTrue("new Date($v) es inválida en V8 y aquí da $k", k.isNaN())
            else assertEquals("new Date($v)", t.toDouble(), k, 0.0)
        }
    }

    @Test
    fun fechasComoV8EnMonterrey() = enZona("America/Monterrey") {
        comparaFechas(listOf(
            "2026-07-20" to 1784505600000L,
            "2026-7-5" to 1783231200000L,
            " 2026-07-20" to 1784527200000L,
            "2026-07-20 " to 1784527200000L,
            "2026-07-20T00:00" to 1784527200000L,
            "2026-07-20T10:00:00.5" to 1784563200500L,
            "2026-07-20T10:00:00.123456" to 1784563200123L,
            "2026-07-20T24:00" to 1784613600000L,
            "2026-07-20T10:00Z" to 1784541600000L,
            "2026-07-20T10:00+05:30" to 1784521800000L,
            "2026-07-20T10:00:00+0530" to 1784521800000L,
            "2026-07-20 10:00" to 1784563200000L,
            "2026-02-30" to 1772409600000L,
            "2026-13-01" to null,
            "2026-07" to 1782864000000L,
            "2026" to 1767225600000L,
            "+002026-07-20" to 1784505600000L,
            "-000001-01-01" to -62198755200000L,
            "20/07/2026" to null,
            "pronto" to null,
            "" to null,
            "2026-07-20t10:00" to 1784563200000L,
            "2026-07-20T10:00z" to 1784541600000L,
            "2026-07-20T10" to null,
            "0049-7-5" to 2509077600000L,
            "0099-7-5" to 931150800000L,
            "2026-7-5 24:00" to 1783317600000L,
            "2026-7-5 24:01" to null,
            "2026-07-20T23:59:60" to null,
            "+275760-09-13" to 8640000000000000L,
            "+275760-09-14" to null,
            "2026-07-20\u2028" to null,
            "\u00A02026-07-20" to 1784527200000L,
            "2026T10:00" to 1767283200000L,
            "2026-07T10:00" to 1782921600000L,
            "1969-12-31T23:59:59.999" to 21599999L,
            1784000000000L to 1784000000000L,
            8640000000000000L to 8640000000000000L,
            8640000000000001L to null,
            true to 1L,
            false to 0L,
            0L to 0L
        ))
    }

    @Test
    fun fechasComoV8EnUtc() = enZona("UTC") {
        comparaFechas(listOf(
            "2026-07-20" to 1784505600000L,
            "2026-7-5" to 1783209600000L,
            " 2026-07-20" to 1784505600000L,
            "2026-07-20 " to 1784505600000L,
            "2026-07-20T00:00" to 1784505600000L,
            "2026-07-20T10:00:00.5" to 1784541600500L,
            "2026-07-20T10:00:00.123456" to 1784541600123L,
            "2026-07-20T24:00" to 1784592000000L,
            "2026-07-20T10:00Z" to 1784541600000L,
            "2026-07-20T10:00+05:30" to 1784521800000L,
            "2026-07-20T10:00:00+0530" to 1784521800000L,
            "2026-07-20 10:00" to 1784541600000L,
            "2026-02-30" to 1772409600000L,
            "2026-13-01" to null,
            "2026-07" to 1782864000000L,
            "2026" to 1767225600000L,
            "+002026-07-20" to 1784505600000L,
            "-000001-01-01" to -62198755200000L,
            "20/07/2026" to null,
            "pronto" to null,
            "" to null,
            "2026-07-20t10:00" to 1784541600000L,
            "2026-07-20T10:00z" to 1784541600000L,
            "2026-07-20T10" to null,
            "0049-7-5" to 2509056000000L,
            "0099-7-5" to 931132800000L,
            "2026-7-5 24:00" to 1783296000000L,
            "2026-7-5 24:01" to null,
            "2026-07-20T23:59:60" to null,
            "+275760-09-13" to 8640000000000000L,
            "+275760-09-14" to null,
            "2026-07-20\u2028" to null,
            "\u00A02026-07-20" to 1784505600000L,
            "2026T10:00" to 1767261600000L,
            "2026-07T10:00" to 1782900000000L,
            "1969-12-31T23:59:59.999" to -1L,
            1784000000000L to 1784000000000L,
            8640000000000000L to 8640000000000000L,
            8640000000000001L to null,
            true to 1L,
            false to 0L,
            0L to 0L
        ))
    }

    @Test
    fun numerosComoLosEscribeJs() {
        // Por bits: un literal decimal podría no ser el mismo double.
        val casos = listOf(
            4591870180066957722L to "0.1",
            4596373779694328218L to "0.2",
            4599075939470750516L to "0.30000000000000004",
            4599676419421066581L to "0.3333333333333333",
            4604180019048437077L to "0.6666666666666666",
            4644064436842135552L to "304.5",
            4921056587992461136L to "1e+21",
            4502148214488346440L to "1e-7",
            4504762867522569078L to "1.5e-7",
            4517329193108106637L to "0.000001",
            4338849366666414990L to "1.23e-18",
            1L to "5e-324",
            9218868437227405311L to "1.7976931348623157e+308",
            4845873199050653696L to "9007199254740992",
            4845873199050653697L to "9007199254740994",
            4877398396442247168L to "1152921504606847000",
            4890909195324358656L to "9223372036854776000",
            4698053240436593525L to "1234567.891",
            4636737291354636288L to "100",
            4906019910204099648L to "100000000000000000000",
            4533405228038781114L to "0.000012345678901234568",
            4616583683022153318L to "4.35",
            4589708452245819884L to "0.07",
            4950912855330343670L to "1e+23",
            4950912855330343670L to "1e+23",
            3L to "1.5e-323",
            4907451598986591450L to "123456789012345680000",
            -4613937818241073152L to "-1.5",
            Long.MIN_VALUE to "0",
            9221120237041090560L to "NaN",
            9218868437227405312L to "Infinity",
            -4503599627370496L to "-Infinity",
            4636736939510915400L to "99.995",
            4607184670599831093L to "1.0005",
            4512825593480736141L to "5e-7",
            4523013384356194545L to "0.0000025",
            4831355200913801218L to "1000000000000000.2",
            4599075939470750516L to "0.30000000000000004",
            4755540809450782720L to "8341600611",
            4892433759222981601L to "12345678901234567000",
            100L to "4.94e-322",
            4503599627370496L to "2.2250738585072014e-308",
            4863887597560135680L to "144115188075855870",
            4517801429756393602L to "0.0000011",
            4907423718797849648L to "123000000000000000000",
            4606281698874543310L to "0.9000000000000001"
        )
        for ((b, s) in casos) assertEquals("String(${Double.fromBits(b)})", s, FichaContrato.numeroJs(Double.fromBits(b)))
    }

    @Test
    fun textoANumeroComoNumberDeJs() {
        val casos = listOf(
            "" to 0L,
            " " to 0L,
            "30" to 4629137466983448576L,
            " 30 " to 4629137466983448576L,
            "1,250" to 9221120237041090560L,
            "12px" to 9221120237041090560L,
            "0x1F" to 4629418941960159232L,
            "0o17" to 4624633867356078080L,
            "0b101" to 4617315517961601024L,
            "+0x10" to 9221120237041090560L,
            "1e3" to 4652007308841189376L,
            "1e400" to 9218868437227405312L,
            ".5" to 4602678819172646912L,
            "5." to 4617315517961601024L,
            "+.5" to 4602678819172646912L,
            "-0" to Long.MIN_VALUE,
            "Infinity" to 9218868437227405312L,
            "-Infinity" to -4503599627370496L,
            "infinity" to 9221120237041090560L,
            "1_000" to 9221120237041090560L,
            "\u00A030\u3000" to 4629137466983448576L,
            "\u202830\u2029" to 4629137466983448576L,
            "1e" to 9221120237041090560L,
            "e1" to 9221120237041090560L,
            ".." to 9221120237041090560L,
            "0.1" to 4591870180066957722L,
            "00012" to 4622945017495814144L,
            "-" to 9221120237041090560L,
            "+" to 9221120237041090560L,
            "NaN" to 9221120237041090560L,
            "0X1f" to 4629418941960159232L,
            "0xg" to 9221120237041090560L,
            "0x" to 9221120237041090560L,
            "1e-400" to 0L,
            "\uFEFF7" to 4619567317775286272L,
            "\u180E7" to 9221120237041090560L,
            "123456789012345678901234567890" to 5042042089369253694L,
            "0x1fffffffffffff1" to 4863887597560135679L
        )
        for ((s, b) in casos) {
            assertEquals("Number($s)", java.lang.Double.doubleToLongBits(Double.fromBits(b)), java.lang.Double.doubleToLongBits(FichaContrato.textoANumero(s)))
        }
    }

    @Test
    fun fmtConLasOrillasDeJs() {
        val casos = listOf(
            Pair<Any?, String>(0L, "\$0"),
            Pair<Any?, String>(304L, "\$304"),
            Pair<Any?, String>(304.5, "\$304.5"),
            Pair<Any?, String>(1250L, "\$1,250"),
            Pair<Any?, String>(-1250L, "\$-1,250"),
            Pair<Any?, String>("304", "\$304"),
            Pair<Any?, String>(" 304 ", "\$304"),
            Pair<Any?, String>("abc", "\$NaN"),
            Pair<Any?, String>("", "\$0"),
            Pair<Any?, String>("-0", "\$-0"),
            Pair<Any?, String>(-0.0001, "\$-0"),
            Pair<Any?, String>("1e400", "\$\u221E"),
            Pair<Any?, String>(Double.NaN, "\$0"),
            Pair<Any?, String>(Double.POSITIVE_INFINITY, "\$\u221E"),
            Pair<Any?, String>("Infinity", "\$\u221E"),
            Pair<Any?, String>("-Infinity", "\$-\u221E"),
            Pair<Any?, String>(true, "\$1"),
            Pair<Any?, String>("0x10", "\$16"),
            Pair<Any?, String>(listOf(
                5L
            ), "\$5"),
            Pair<Any?, String>(mapOf(
                "a" to 1L
            ), "\$NaN"),
            Pair<Any?, String>(1234567.891, "\$1,234,567.891"),
            Pair<Any?, String>(99.995, "\$99.995"),
            Pair<Any?, String>(-0.0, "\$0")
        )
        for ((v, s) in casos) assertEquals("fmt($v)", s, FichaContrato.fmt(v))
        // El -0 que sale de 0 × una cuota negativa llega como Any: JS lo ve falso y escribe "$0".
        val menosCero: Any = -0.0
        assertEquals("\$0", FichaContrato.fmt(menosCero))
    }

    @Test
    fun domicilioComoCoordenadas() {
        val casos = listOf(
            "C. 5 DE MAYO \"B\" 214" to false,
            "Lat 23.75700, Lng -99.13481" to true,
            "lat 23.1,lng -99.2 extra" to true,
            " LAT -23.5 , LNG 99.1" to true,
            "Lat 23, Lng -99" to false,
            "Lat\u00A023.1,\u3000Lng -99.1" to true,
            "Lat 23.1, Lng" to false,
            "Calle Lat 23.1, Lng -99.1" to false,
            "\u2028Lat 1.0,Lng 2.0" to true,
            "Privada \u00C1lamos 3" to false,
            "" to false,
            834L to false,
            "Lat 23.757.1, Lng -99.1" to false,
            "Lat -0.5, Lng -0.5" to true,
            "LAT 1.1 , lng 2.2" to true,
            "\uFEFFLat 1.5,Lng 2.5" to true,
            "lAt 1.0,LnG 2.0" to true,
            "Lat 1.0 ,Lng 2.0 y m\u00E1s" to true,
            "Lat\u20281.0,Lng 2.0" to true
        )
        for ((s, b) in casos) assertEquals("¿coordenadas? $s", b, FichaContrato.domicilioEsCoordenadas(s))
    }

    /** -J01 — inicio 2026-07-20: «20 jul 2026» y próximo «lun 28 sep» también en Monterrey (v414) */
    private fun caso01(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Kenia Judith Ruvalcaba Hern\u00E1ndez",
            "numCliente" to "01-01-09305-1774743",
            "domicilio" to "C. 5 DE MAYO \"B\" 214",
            "telefono" to "8341600611",
            "notas" to "Paga en la tienda",
            "historialPagos" to listOf(
                mapOf(
                    "fecha" to "27/7/2026",
                    "monto" to 304L,
                    "nota" to ""
                ),
                mapOf(
                    "fecha" to "3/8/2026",
                    "monto" to 304L,
                    "nota" to "abon\u00F3"
                ),
                mapOf(
                    "fecha" to "10/8/2026",
                    "monto" to 304L
                )
            )
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J01",
            "nombre" to "Kenia Judith Ruvalcaba Hern\u00E1ndez",
            "telefono" to "8341600611",
            "domicilio" to "C. 5 DE MAYO \"B\" 214",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to true,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf(
                mapOf(
                    "fecha" to "10/8/2026",
                    "monto" to 304L,
                    "nota" to ""
                ),
                mapOf(
                    "fecha" to "3/8/2026",
                    "monto" to 304L,
                    "nota" to "abon\u00F3"
                ),
                mapOf(
                    "fecha" to "27/7/2026",
                    "monto" to 304L,
                    "nota" to ""
                )
            ),
            "numCliente" to "01-01-09305-1774743",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$608",
            "notas" to "Paga en la tienda"
        )
        return Caso("-J01", crudo, monterrey, monterrey)
    }

    /** -J02 — vencido: once semanas de atraso */
    private fun caso02(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 10L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-05-11",
            "diaPago" to "Martes",
            "zona" to "Centro",
            "nombre" to "YANEZ ESPINOZA JORGE ALBERTO"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J02",
            "nombre" to "YANEZ ESPINOZA JORGE ALBERTO",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Martes",
            "saldoTexto" to "Saldo pendiente: \$6,080",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 10L,
            "pagosTotal" to 30L,
            "pagosPct" to 33L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,540",
            "saldo" to "\$6,080",
            "fechaInicio" to "11 may 2026",
            "proximoPago" to "lun 27 jul",
            "semanasAtraso" to 11L,
            "montoAtraso" to "\$3,344",
            "notas" to ""
        )
        return Caso("-J02", crudo, monterrey, monterrey)
    }

    /** -J03 — liquidado por pagos */
    private fun caso03(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 30L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Ya Liquidado"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J03",
            "nombre" to "Ya Liquidado",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "liquidado",
            "estadoTexto" to "Liquidado",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Liquidado",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 30L,
            "pagosTotal" to 30L,
            "pagosPct" to 100L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to false,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$9,620",
            "saldo" to "\$0",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 22 feb",
            "semanasAtraso" to 0L,
            "montoAtraso" to "\$0",
            "notas" to ""
        )
        return Caso("-J03", crudo, monterrey, monterrey)
    }

    /** -J04 — ruta sin monto: cuota «—» y totalAbonado «$0» */
    private fun caso04(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "ruta",
            "nombre" to "ZU\u00D1IGA LOPEZ MARIA",
            "zona" to "Obrera",
            "diaPago" to "Lunes",
            "numCliente" to "01-01-08624-0077643"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J04",
            "nombre" to "ZU\u00D1IGA LOPEZ MARIA",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "ruta",
            "estadoTexto" to "Ruta",
            "cuota" to "\u2014",
            "diaPago" to "Lunes",
            "saldoTexto" to "",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to false,
            "mostrarProgreso" to false,
            "pagosHechos" to 0L,
            "pagosTotal" to 0L,
            "pagosPct" to 0L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to false,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "01-01-08624-0077643",
            "zona" to "Obrera",
            "tipo" to "ruta",
            "deudaTotal" to "",
            "inicial" to "",
            "totalAbonado" to "\$0",
            "saldo" to "",
            "fechaInicio" to "",
            "proximoPago" to "",
            "semanasAtraso" to 0L,
            "montoAtraso" to "",
            "notas" to ""
        )
        return Caso("-J04", crudo, monterrey, monterrey)
    }

    /** -J05 — ruta cerrada a mano */
    private fun caso05(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "ruta",
            "nombre" to "Ruta Cerrada",
            "zona" to "Obrera",
            "diaPago" to "Lunes",
            "liquidadoManual" to true,
            "pagosRealizados" to 3L
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J05",
            "nombre" to "Ruta Cerrada",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "liquidado",
            "estadoTexto" to "Liquidado",
            "cuota" to "\u2014",
            "diaPago" to "Lunes",
            "saldoTexto" to "",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to false,
            "mostrarProgreso" to false,
            "pagosHechos" to 3L,
            "pagosTotal" to 0L,
            "pagosPct" to 0L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to false,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Obrera",
            "tipo" to "ruta",
            "deudaTotal" to "",
            "inicial" to "",
            "totalAbonado" to "\$0",
            "saldo" to "",
            "fechaInicio" to "",
            "proximoPago" to "",
            "semanasAtraso" to 0L,
            "montoAtraso" to "",
            "notas" to ""
        )
        return Caso("-J05", crudo, monterrey, monterrey)
    }

    /** -J06 — números como TEXTO: "5" >= "30" es true (liquidado), la deuda PEGA "500"+9135 y el próximo pago va 51 semanas adelante */
    private fun caso06(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to "30",
            "pagosRealizados" to "5",
            "cuotaSemanal" to "304.5",
            "pagoInicial" to "500",
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Numeros Texto"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J06",
            "nombre" to "Numeros Texto",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "liquidado",
            "estadoTexto" to "Liquidado",
            "cuota" to "\$304.5",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$7,612.5",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to "5",
            "pagosTotal" to "30",
            "pagosPct" to 17L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to false,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$5,009,135",
            "inicial" to "\$500",
            "totalAbonado" to "\$5,001,522.5",
            "saldo" to "\$7,612.5",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 12 jul",
            "semanasAtraso" to 6L,
            "montoAtraso" to "\$1,827",
            "notas" to ""
        )
        return Caso("-J06", crudo, monterrey, monterrey)
    }

    /** -J07 — convenio SIN numeroPagos: activo, porcentaje y atraso nulos */
    private fun caso07(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Sin Plazo"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J07",
            "nombre" to "Sin Plazo",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "activo",
            "estadoTexto" to "Activo",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Liquidado",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 0L,
            "pagosPct" to null,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$0",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$0",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to null,
            "montoAtraso" to "\$0",
            "notas" to ""
        )
        return Caso("-J07", crudo, monterrey, monterrey)
    }

    /** -J08 — sin fecha de inicio */
    private fun caso08(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Sin Fecha"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J08",
            "nombre" to "Sin Fecha",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "activo",
            "estadoTexto" to "Activo",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "",
            "proximoPago" to "",
            "semanasAtraso" to null,
            "montoAtraso" to "\$0",
            "notas" to ""
        )
        return Caso("-J08", crudo, monterrey, monterrey)
    }

    /** -J09 — inicio el 1 de enero: no se va al año anterior */
    private fun caso09(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 0L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2027-01-01",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "A\u00F1o Nuevo"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J09",
            "nombre" to "A\u00F1o Nuevo",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "activo",
            "estadoTexto" to "Activo",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$9,120",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 0L,
            "pagosTotal" to 30L,
            "pagosPct" to 0L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$500",
            "saldo" to "\$9,120",
            "fechaInicio" to "1 ene 2027",
            "proximoPago" to "vie 8 ene",
            "semanasAtraso" to 0L,
            "montoAtraso" to "\$0",
            "notas" to ""
        )
        return Caso("-J09", crudo, monterrey, monterrey)
    }

    /** -J10 — inicio como instante con zona: el día cambia entre Monterrey y UTC. EN UTC CAMBIA. */
    private fun caso10(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20T22:30:00-06:00",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Con Hora"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J10",
            "nombre" to "Con Hora",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to 1L,
            "montoAtraso" to "\$304",
            "notas" to ""
        )
        val utc: Map<String, Any?> = mapOf(
            "clienteId" to "-J10",
            "nombre" to "Con Hora",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "21 jul 2026",
            "proximoPago" to "mar 29 sep",
            "semanasAtraso" to 1L,
            "montoAtraso" to "\$304",
            "notas" to ""
        )
        return Caso("-J10", crudo, monterrey, utc)
    }

    /** -J11 — inicio sin ceros «2026-7-5»: calendario local y V8 viejo en hora local */
    private fun caso11(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-7-5",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Sin Ceros"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J11",
            "nombre" to "Sin Ceros",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "5 jul 2026",
            "proximoPago" to "dom 13 sep",
            "semanasAtraso" to 4L,
            "montoAtraso" to "\$1,216",
            "notas" to ""
        )
        return Caso("-J11", crudo, monterrey, monterrey)
    }

    /** -J12 — inicio ilegible: se enseña tal cual y no hay próximo pago */
    private fun caso12(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "pronto",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Fecha Rara"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J12",
            "nombre" to "Fecha Rara",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "activo",
            "estadoTexto" to "Activo",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "pronto",
            "proximoPago" to "",
            "semanasAtraso" to null,
            "montoAtraso" to "\$0",
            "notas" to ""
        )
        return Caso("-J12", crudo, monterrey, monterrey)
    }

    /** -J13 — domicilio que son coordenadas */
    private fun caso13(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Solo Ubicacion",
            "domicilio" to "Lat 23.75700, Lng -99.13481"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J13",
            "nombre" to "Solo Ubicacion",
            "telefono" to "",
            "domicilio" to "Sin direcci\u00F3n escrita \u00B7 solo ubicaci\u00F3n",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$608",
            "notas" to ""
        )
        return Caso("-J13", crudo, monterrey, monterrey)
    }

    /** -J14 — no contactable por zona, con zona original */
    private fun caso14(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Cambio de domicilio",
            "nombre" to "Se Mudo",
            "zonaOriginal" to "Centro"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J14",
            "nombre" to "Se Mudo",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to true,
            "zonaOriginal" to "Centro",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Cambio de domicilio",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$608",
            "notas" to ""
        )
        return Caso("-J14", crudo, monterrey, monterrey)
    }

    /** -J15 — no contactable por bandera, sin zona original */
    private fun caso15(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Bandera NC",
            "noContactable" to true
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J15",
            "nombre" to "Bandera NC",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to true,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$608",
            "notas" to ""
        )
        return Caso("-J15", crudo, monterrey, monterrey)
    }

    /** -J16 — teléfono guardado como número */
    private fun caso16(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Tel Numero",
            "telefono" to 8341600611L
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J16",
            "nombre" to "Tel Numero",
            "telefono" to 8341600611L,
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to true,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$608",
            "notas" to ""
        )
        return Caso("-J16", crudo, monterrey, monterrey)
    }

    /** -J17 — numCliente número y nombre con espacio duro */
    private fun caso17(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "jos\u00E9  \u00E1ngel\u00A0garc\u00EDa",
            "numCliente" to 1774743L
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J17",
            "nombre" to "jos\u00E9  \u00E1ngel\u00A0garc\u00EDa",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "1774743",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$608",
            "notas" to ""
        )
        return Caso("-J17", crudo, monterrey, monterrey)
    }

    /** -J18 — historial como OBJETO con claves push (Android lo da en desorden), pago sin monto y fecha con ceros */
    private fun caso18(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Historial Push",
            "historialPagos" to mapOf(
                "-Na9" to mapOf(
                    "fecha" to "14/9/2026",
                    "nota" to "olvid\u00F3 el monto"
                ),
                "-Nc1" to mapOf(
                    "fecha" to "28/09/2026",
                    "monto" to 420L,
                    "nota" to ""
                ),
                "-N_z" to mapOf(
                    "fecha" to "7/9/2026",
                    "monto" to "304"
                ),
                "-Nb2" to mapOf(
                    "fecha" to "21/9/2026",
                    "monto" to 304L
                )
            )
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J18",
            "nombre" to "Historial Push",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf(
                mapOf(
                    "fecha" to "28/09/2026",
                    "monto" to 420L,
                    "nota" to ""
                ),
                mapOf(
                    "fecha" to "21/9/2026",
                    "monto" to 304L,
                    "nota" to ""
                ),
                mapOf(
                    "fecha" to "14/9/2026",
                    "monto" to 0L,
                    "nota" to "olvid\u00F3 el monto"
                ),
                mapOf(
                    "fecha" to "7/9/2026",
                    "monto" to "304",
                    "nota" to ""
                )
            ),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$608",
            "notas" to ""
        )
        return Caso("-J18", crudo, monterrey, monterrey)
    }

    /** -J19 — historial como texto: Object.values da sus letras */
    private fun caso19(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Historial Texto",
            "historialPagos" to "ab"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J19",
            "nombre" to "Historial Texto",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf(
                mapOf(
                    "fecha" to "",
                    "monto" to 0L,
                    "nota" to ""
                ),
                mapOf(
                    "fecha" to "",
                    "monto" to 0L,
                    "nota" to ""
                )
            ),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$608",
            "notas" to ""
        )
        return Caso("-J19", crudo, monterrey, monterrey)
    }

    /** -J20 — pagoInicial ilegible: «$NaN» */
    private fun caso20(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to "abc",
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Inicial Rara"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J20",
            "nombre" to "Inicial Rara",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Liquidado",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$NaN",
            "inicial" to "\$NaN",
            "totalAbonado" to "\$NaN",
            "saldo" to "\$0",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$608",
            "notas" to ""
        )
        return Caso("-J20", crudo, monterrey, monterrey)
    }

    /** -J21 — cuota con decimales y sin enganche */
    private fun caso21(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304.5,
            "pagoInicial" to 0L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Cuota Decimal"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J21",
            "nombre" to "Cuota Decimal",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304.5",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,394.5",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,135",
            "inicial" to "\$0",
            "totalAbonado" to "\$2,740.5",
            "saldo" to "\$6,394.5",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$609",
            "notas" to ""
        )
        return Caso("-J21", crudo, monterrey, monterrey)
    }

    /** -J22 — pagosRealizados ilegible: «undefined NaN undefined» */
    private fun caso22(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to "abc",
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Pagos Raros"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J22",
            "nombre" to "Pagos Raros",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "activo",
            "estadoTexto" to "Activo",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Liquidado",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to "abc",
            "pagosTotal" to 30L,
            "pagosPct" to null,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$0",
            "saldo" to "\$0",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "undefined NaN undefined",
            "semanasAtraso" to null,
            "montoAtraso" to "\$0",
            "notas" to ""
        )
        return Caso("-J22", crudo, monterrey, monterrey)
    }

    /** -J23 — año 0099: JS lo lee como 1999 */
    private fun caso23(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "0099-01-01",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Anio Corto"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J23",
            "nombre" to "Anio Corto",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "1 ene 1999",
            "proximoPago" to "vie 12 mar",
            "semanasAtraso" to 21L,
            "montoAtraso" to "\$6,384",
            "notas" to ""
        )
        return Caso("-J23", crudo, monterrey, monterrey)
    }

    /** -J24 — 30 de febrero: se desborda a marzo */
    private fun caso24(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-02-30",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Treinta Feb"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J24",
            "nombre" to "Treinta Feb",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "2 mar 2026",
            "proximoPago" to "lun 11 may",
            "semanasAtraso" to 21L,
            "montoAtraso" to "\$6,384",
            "notas" to ""
        )
        return Caso("-J24", crudo, monterrey, monterrey)
    }

    /** -J25 — más pagos que el plazo: saldo «$0» y «Liquidado» */
    private fun caso25(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 33L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Pago De Mas"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J25",
            "nombre" to "Pago De Mas",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "liquidado",
            "estadoTexto" to "Liquidado",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Liquidado",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 33L,
            "pagosTotal" to 30L,
            "pagosPct" to 110L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to false,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$10,532",
            "saldo" to "\$0",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 15 mar",
            "semanasAtraso" to 0L,
            "montoAtraso" to "\$0",
            "notas" to ""
        )
        return Caso("-J25", crudo, monterrey, monterrey)
    }

    /** -J26 — sin tipo ni día de pago */
    private fun caso26(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "zona" to "Centro",
            "nombre" to "Sin Tipo"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J26",
            "nombre" to "Sin Tipo",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$608",
            "notas" to ""
        )
        return Caso("-J26", crudo, monterrey, monterrey)
    }

    /** -J27 — fecha de inicio como número (milisegundos). EN UTC CAMBIA. */
    private fun caso27(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to 1784000000000L,
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Fecha Numero"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J27",
            "nombre" to "Fecha Numero",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "13 jul 2026",
            "proximoPago" to "lun 21 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$608",
            "notas" to ""
        )
        val utc: Map<String, Any?> = mapOf(
            "clienteId" to "-J27",
            "nombre" to "Fecha Numero",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "14 jul 2026",
            "proximoPago" to "mar 22 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$608",
            "notas" to ""
        )
        return Caso("-J27", crudo, monterrey, utc)
    }

    /** -J28 — pagoInicial "-0": «$-0» y la deuda pegada «$-9,120» */
    private fun caso28(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to "-0",
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Menos Cero"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J28",
            "nombre" to "Menos Cero",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Liquidado",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$-9,120",
            "inicial" to "\$-0",
            "totalAbonado" to "\$-2,736",
            "saldo" to "\$0",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$608",
            "notas" to ""
        )
        return Caso("-J28", crudo, monterrey, monterrey)
    }

    /** -J29 — cuota negativa con atraso cero: 0 × -40 es -0 y JS escribe «$0» */
    private fun caso29(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 11L,
            "cuotaSemanal" to -40L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Cuota Negativa"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J29",
            "nombre" to "Cuota Negativa",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "activo",
            "estadoTexto" to "Activo",
            "cuota" to "\$-40",
            "diaPago" to "Lunes",
            "saldoTexto" to "Liquidado",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 11L,
            "pagosTotal" to 30L,
            "pagosPct" to 37L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$-700",
            "inicial" to "\$500",
            "totalAbonado" to "\$60",
            "saldo" to "\$0",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 12 oct",
            "semanasAtraso" to 0L,
            "montoAtraso" to "\$0",
            "notas" to ""
        )
        return Caso("-J29", crudo, monterrey, monterrey)
    }

    /** -J30 — inicio con hora local sin zona y espacios «viejos» */
    private fun caso30(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20 10:00",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Hora Local"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "clienteId" to "-J30",
            "nombre" to "Hora Local",
            "telefono" to "",
            "domicilio" to "",
            "estado" to "vencido",
            "estadoTexto" to "Vencido",
            "cuota" to "\$304",
            "diaPago" to "Lunes",
            "saldoTexto" to "Saldo pendiente: \$6,384",
            "mostrarWhatsapp" to false,
            "mostrarSaldo" to true,
            "mostrarProgreso" to true,
            "pagosHechos" to 9L,
            "pagosTotal" to 30L,
            "pagosPct" to 30L,
            "esNoContactable" to false,
            "zonaOriginal" to "",
            "puedeCobrar" to true,
            "historialJson" to listOf<Any?>(),
            "numCliente" to "",
            "zona" to "Centro",
            "tipo" to "convenio",
            "deudaTotal" to "\$9,620",
            "inicial" to "\$500",
            "totalAbonado" to "\$3,236",
            "saldo" to "\$6,384",
            "fechaInicio" to "20 jul 2026",
            "proximoPago" to "lun 28 sep",
            "semanasAtraso" to 2L,
            "montoAtraso" to "\$608",
            "notas" to ""
        )
        return Caso("-J30", crudo, monterrey, monterrey)
    }
}
