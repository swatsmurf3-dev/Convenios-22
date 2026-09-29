package mx.controla.convau

import org.junit.Assert.assertNull
import org.junit.Test

/**
 * RutaBancoTest — la lista «Ruta de hoy» igual que JS (v419).
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-ruta-banco.mjs --junit-kotlin \
 *         > native-plugins/nucleo/test/mx/controla/convau/RutaBancoTest.kt
 *
 * Los esperados salen de EJECUTAR _rutaListaAJson de www/index.html.
 */
class RutaBancoTest {

    @Test
    fun caso1() {
        val cartera: List<Pair<String, Map<String, Any?>>> = listOf(
            "0101100005970560" to mapOf<String, Any?>(
                "nombre" to "  Mar\u00EDa  L\u00F3pez ",
                "diasAtraso" to 0L,
                "telefono" to "8341234567"
            ),
            "0101100019973731" to mapOf<String, Any?>(
                "nombre" to "RUVALCABA HERNANDEZ KENIA",
                "pagoRequerido" to 1200L,
                "diasAtraso" to 8L,
                "zona" to "Sin zona"
            ),
            "0101100020637129" to mapOf<String, Any?>(
                "nombre" to "Ana",
                "ordenRuta" to 36L,
                "pagoRequerido" to 2450L,
                "diasAtraso" to 3L,
                "zona" to "Jaumave"
            )
        )
        val esperado: Any? = listOf<Any?>(
            mapOf<String, Any?>(
                "clienteId" to "0101100020637129",
                "numero" to "36",
                "iniciales" to "A",
                "nombre" to "36 \u00B7 Ana",
                "apellido" to "Ana",
                "estado" to "ruta",
                "estadoTexto" to "",
                "montoTxt" to "\$2,450",
                "montoNum" to 2450L,
                "domicilio" to "",
                "telefono" to "",
                "meta" to "Jaumave \u00B7 3 d\u00EDas",
                "puedeCobrar" to false
            )
        )
        assertNull(EspejoArbol.primeraDiferencia(esperado, RutaBanco.lista(cartera)))
    }

    @Test
    fun caso2() {
        val cartera: List<Pair<String, Map<String, Any?>>> = listOf(
            "0101100008358519" to mapOf<String, Any?>(
                "nombre" to "Kenia Judith Ruvalcaba Hern\u00E1ndez",
                "ordenRuta" to 7L,
                "diasAtraso" to 35L,
                "zona" to "FRACC LAS FLORES",
                "telefono" to 8341234567L
            ),
            "0101100012005634" to mapOf<String, Any?>(
                "nombre" to "  Mar\u00EDa  L\u00F3pez ",
                "ordenRuta" to 12L,
                "zona" to "Jaumave",
                "domicilio" to "",
                "telefono" to 8341234567L
            ),
            "0101100022373584" to mapOf<String, Any?>(
                "nombre" to "  Mar\u00EDa  L\u00F3pez ",
                "ordenRuta" to 19L,
                "pagoRequerido" to 1400L,
                "diasAtraso" to 92L,
                "zona" to "Centro"
            ),
            "0101100036175689" to mapOf<String, Any?>(
                "ordenRuta" to 20L,
                "pagoRequerido" to 1900L,
                "zona" to "Centro",
                "telefono" to "8341234567"
            )
        )
        val esperado: Any? = listOf<Any?>(
            mapOf<String, Any?>(
                "clienteId" to "0101100008358519",
                "numero" to "7",
                "iniciales" to "KJ",
                "nombre" to "7 \u00B7 Kenia Judith Ruvalcaba Hern\u00E1ndez",
                "apellido" to "Kenia",
                "estado" to "ruta",
                "estadoTexto" to "Sin cifra",
                "montoTxt" to "",
                "montoNum" to 0L,
                "domicilio" to "",
                "telefono" to 8341234567L,
                "meta" to "FRACC LAS FLORES \u00B7 35 d\u00EDas",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "0101100012005634",
                "numero" to "12",
                "iniciales" to "ML",
                "nombre" to "12 \u00B7   Mar\u00EDa  L\u00F3pez ",
                "apellido" to "Mar\u00EDa",
                "estado" to "ruta",
                "estadoTexto" to "Sin cifra",
                "montoTxt" to "",
                "montoNum" to 0L,
                "domicilio" to "",
                "telefono" to 8341234567L,
                "meta" to "Jaumave",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "0101100022373584",
                "numero" to "19",
                "iniciales" to "ML",
                "nombre" to "19 \u00B7   Mar\u00EDa  L\u00F3pez ",
                "apellido" to "Mar\u00EDa",
                "estado" to "ruta",
                "estadoTexto" to "",
                "montoTxt" to "\$1,400",
                "montoNum" to 1400L,
                "domicilio" to "",
                "telefono" to "",
                "meta" to "Centro \u00B7 92 d\u00EDas",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "0101100036175689",
                "numero" to "20",
                "iniciales" to "",
                "nombre" to "20 \u00B7 Sin nombre",
                "apellido" to "",
                "estado" to "ruta",
                "estadoTexto" to "",
                "montoTxt" to "\$1,900",
                "montoNum" to 1900L,
                "domicilio" to "",
                "telefono" to "8341234567",
                "meta" to "Centro",
                "puedeCobrar" to false
            )
        )
        assertNull(EspejoArbol.primeraDiferencia(esperado, RutaBanco.lista(cartera)))
    }

    @Test
    fun caso3() {
        val cartera: List<Pair<String, Map<String, Any?>>> = listOf(
            "0101100002831514" to mapOf<String, Any?>(
                "nombre" to "Jos\u00E9 \u00D1\u00FA\u00F1ez",
                "ordenRuta" to 15L,
                "pagoRequerido" to -300L,
                "diasAtraso" to 35L,
                "domicilio" to "",
                "telefono" to "8341234567"
            ),
            "0101100018756640" to mapOf<String, Any?>(
                "nombre" to "Ana",
                "ordenRuta" to 34L,
                "pagoRequerido" to 700L,
                "diasAtraso" to 92L,
                "zona" to "Centro",
                "domicilio" to "Calle 5 #12"
            ),
            "0101100022776784" to mapOf<String, Any?>(
                "nombre" to "  Mar\u00EDa  L\u00F3pez ",
                "zona" to "FRACC LAS FLORES",
                "domicilio" to ""
            ),
            "0101100035065835" to mapOf<String, Any?>(
                "pagoRequerido" to -300L,
                "zona" to "",
                "telefono" to "8341234567"
            ),
            "0101100043376520" to mapOf<String, Any?>(
                "nombre" to "",
                "pagoRequerido" to 750L,
                "diasAtraso" to 5L,
                "zona" to "Jaumave",
                "telefono" to "8341234567"
            )
        )
        val esperado: Any? = listOf<Any?>(
            mapOf<String, Any?>(
                "clienteId" to "0101100002831514",
                "numero" to "15",
                "iniciales" to "J\u00D1",
                "nombre" to "15 \u00B7 Jos\u00E9 \u00D1\u00FA\u00F1ez",
                "apellido" to "Jos\u00E9",
                "estado" to "ruta",
                "estadoTexto" to "Sin cifra",
                "montoTxt" to "",
                "montoNum" to 0L,
                "domicilio" to "",
                "telefono" to "8341234567",
                "meta" to "35 d\u00EDas",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "0101100018756640",
                "numero" to "34",
                "iniciales" to "A",
                "nombre" to "34 \u00B7 Ana",
                "apellido" to "Ana",
                "estado" to "ruta",
                "estadoTexto" to "",
                "montoTxt" to "\$700",
                "montoNum" to 700L,
                "domicilio" to "Calle 5 #12",
                "telefono" to "",
                "meta" to "Centro \u00B7 92 d\u00EDas",
                "puedeCobrar" to false
            )
        )
        assertNull(EspejoArbol.primeraDiferencia(esperado, RutaBanco.lista(cartera)))
    }

    @Test
    fun caso4() {
        val cartera: List<Pair<String, Map<String, Any?>>> = listOf(
            "0101100005524492" to mapOf<String, Any?>(
                "nombre" to "RUVALCABA HERNANDEZ KENIA",
                "ordenRuta" to "26",
                "zona" to "Jaumave",
                "domicilio" to "Lat 23.73, Lng -99.14",
                "telefono" to "8341234567"
            ),
            "0101100013119002" to mapOf<String, Any?>(
                "nombre" to "Kenia Judith Ruvalcaba Hern\u00E1ndez",
                "pagoRequerido" to 850L,
                "zona" to "",
                "telefono" to "8341234567"
            ),
            "0101100029825863" to mapOf<String, Any?>(
                "nombre" to "  Mar\u00EDa  L\u00F3pez ",
                "ordenRuta" to "",
                "pagoRequerido" to 1850L,
                "zona" to "Centro",
                "telefono" to "8341234567"
            ),
            "0101100034335914" to mapOf<String, Any?>(
                "nombre" to "Jos\u00E9 \u00D1\u00FA\u00F1ez",
                "ordenRuta" to 36L,
                "pagoRequerido" to 300L,
                "diasAtraso" to 7L,
                "zona" to "Jaumave",
                "domicilio" to "Calle 5 #12",
                "telefono" to "8341234567"
            ),
            "0101100048150366" to mapOf<String, Any?>(
                "nombre" to "RUVALCABA HERNANDEZ KENIA",
                "ordenRuta" to 7L,
                "pagoRequerido" to 1234.5,
                "zona" to "Jaumave",
                "domicilio" to "Lat 23.73, Lng -99.14",
                "telefono" to "8341234567"
            ),
            "0101100059901420" to mapOf<String, Any?>(
                "nombre" to "RUVALCABA HERNANDEZ KENIA",
                "ordenRuta" to 28L,
                "pagoRequerido" to 0L,
                "zona" to "Centro",
                "domicilio" to "Calle 5 #12",
                "telefono" to "8341234567"
            )
        )
        val esperado: Any? = listOf<Any?>(
            mapOf<String, Any?>(
                "clienteId" to "0101100029825863",
                "numero" to "",
                "iniciales" to "ML",
                "nombre" to " \u00B7   Mar\u00EDa  L\u00F3pez ",
                "apellido" to "Mar\u00EDa",
                "estado" to "ruta",
                "estadoTexto" to "",
                "montoTxt" to "\$1,850",
                "montoNum" to 1850L,
                "domicilio" to "",
                "telefono" to "8341234567",
                "meta" to "Centro",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "0101100048150366",
                "numero" to "7",
                "iniciales" to "RH",
                "nombre" to "7 \u00B7 RUVALCABA HERNANDEZ KENIA",
                "apellido" to "RUVALCABA",
                "estado" to "ruta",
                "estadoTexto" to "",
                "montoTxt" to "\$1,234.5",
                "montoNum" to 1234.5,
                "domicilio" to "Lat 23.73, Lng -99.14",
                "telefono" to "8341234567",
                "meta" to "Jaumave",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "0101100005524492",
                "numero" to "26",
                "iniciales" to "RH",
                "nombre" to "26 \u00B7 RUVALCABA HERNANDEZ KENIA",
                "apellido" to "RUVALCABA",
                "estado" to "ruta",
                "estadoTexto" to "Sin cifra",
                "montoTxt" to "",
                "montoNum" to 0L,
                "domicilio" to "Lat 23.73, Lng -99.14",
                "telefono" to "8341234567",
                "meta" to "Jaumave",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "0101100059901420",
                "numero" to "28",
                "iniciales" to "RH",
                "nombre" to "28 \u00B7 RUVALCABA HERNANDEZ KENIA",
                "apellido" to "RUVALCABA",
                "estado" to "ruta",
                "estadoTexto" to "Sin cifra",
                "montoTxt" to "",
                "montoNum" to 0L,
                "domicilio" to "Calle 5 #12",
                "telefono" to "8341234567",
                "meta" to "Centro",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "0101100034335914",
                "numero" to "36",
                "iniciales" to "J\u00D1",
                "nombre" to "36 \u00B7 Jos\u00E9 \u00D1\u00FA\u00F1ez",
                "apellido" to "Jos\u00E9",
                "estado" to "ruta",
                "estadoTexto" to "",
                "montoTxt" to "\$300",
                "montoNum" to 300L,
                "domicilio" to "Calle 5 #12",
                "telefono" to "8341234567",
                "meta" to "Jaumave \u00B7 7 d\u00EDas",
                "puedeCobrar" to false
            )
        )
        assertNull(EspejoArbol.primeraDiferencia(esperado, RutaBanco.lista(cartera)))
    }

    @Test
    fun caso5() {
        val cartera: List<Pair<String, Map<String, Any?>>> = listOf(
            "0101100000615592" to mapOf<String, Any?>(
                "ordenRuta" to 7L,
                "pagoRequerido" to 1000L,
                "diasAtraso" to 61L,
                "telefono" to 8341234567L
            ),
            "0101100011577894" to mapOf<String, Any?>(
                "nombre" to "Jos\u00E9 \u00D1\u00FA\u00F1ez",
                "pagoRequerido" to -300L,
                "diasAtraso" to 87L,
                "zona" to "Centro",
                "domicilio" to "Calle 5 #12",
                "telefono" to "8341234567"
            ),
            "0101100022603830" to mapOf<String, Any?>(
                "nombre" to "  Mar\u00EDa  L\u00F3pez ",
                "pagoRequerido" to "2600",
                "diasAtraso" to 0L,
                "zona" to "Jaumave",
                "domicilio" to ""
            ),
            "0101100039867663" to mapOf<String, Any?>(
                "nombre" to "Jos\u00E9 \u00D1\u00FA\u00F1ez",
                "pagoRequerido" to 2800L,
                "diasAtraso" to 105L
            ),
            "0101100045480761" to mapOf<String, Any?>(
                "nombre" to "Jos\u00E9 \u00D1\u00FA\u00F1ez",
                "ordenRuta" to 25L,
                "pagoRequerido" to 2900L,
                "diasAtraso" to 101L,
                "domicilio" to "",
                "telefono" to "8341234567"
            ),
            "0101100055163483" to mapOf<String, Any?>(
                "nombre" to "Ana",
                "ordenRuta" to 17L,
                "domicilio" to "Lat 23.73, Lng -99.14",
                "telefono" to 8341234567L
            ),
            "0101100065118490" to mapOf<String, Any?>(
                "nombre" to "  Mar\u00EDa  L\u00F3pez ",
                "ordenRuta" to 4L,
                "pagoRequerido" to 50L,
                "diasAtraso" to 38L,
                "zona" to "",
                "telefono" to 8341234567L
            )
        )
        val esperado: Any? = listOf<Any?>(
            mapOf<String, Any?>(
                "clienteId" to "0101100065118490",
                "numero" to "4",
                "iniciales" to "ML",
                "nombre" to "4 \u00B7   Mar\u00EDa  L\u00F3pez ",
                "apellido" to "Mar\u00EDa",
                "estado" to "ruta",
                "estadoTexto" to "",
                "montoTxt" to "\$50",
                "montoNum" to 50L,
                "domicilio" to "",
                "telefono" to 8341234567L,
                "meta" to "38 d\u00EDas",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "0101100000615592",
                "numero" to "7",
                "iniciales" to "",
                "nombre" to "7 \u00B7 Sin nombre",
                "apellido" to "",
                "estado" to "ruta",
                "estadoTexto" to "",
                "montoTxt" to "\$1,000",
                "montoNum" to 1000L,
                "domicilio" to "",
                "telefono" to 8341234567L,
                "meta" to "61 d\u00EDas",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "0101100055163483",
                "numero" to "17",
                "iniciales" to "A",
                "nombre" to "17 \u00B7 Ana",
                "apellido" to "Ana",
                "estado" to "ruta",
                "estadoTexto" to "Sin cifra",
                "montoTxt" to "",
                "montoNum" to 0L,
                "domicilio" to "Lat 23.73, Lng -99.14",
                "telefono" to 8341234567L,
                "meta" to "",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "0101100045480761",
                "numero" to "25",
                "iniciales" to "J\u00D1",
                "nombre" to "25 \u00B7 Jos\u00E9 \u00D1\u00FA\u00F1ez",
                "apellido" to "Jos\u00E9",
                "estado" to "ruta",
                "estadoTexto" to "",
                "montoTxt" to "\$2,900",
                "montoNum" to 2900L,
                "domicilio" to "",
                "telefono" to "8341234567",
                "meta" to "101 d\u00EDas",
                "puedeCobrar" to false
            )
        )
        assertNull(EspejoArbol.primeraDiferencia(esperado, RutaBanco.lista(cartera)))
    }

    @Test
    fun caso6() {
        val cartera: List<Pair<String, Map<String, Any?>>> = listOf(
            "0101100005799999" to mapOf<String, Any?>(
                "diasAtraso" to "15",
                "zona" to "Centro",
                "domicilio" to ""
            ),
            "0101100016501417" to mapOf<String, Any?>(
                "nombre" to "RUVALCABA HERNANDEZ KENIA",
                "zona" to "",
                "domicilio" to "Calle 5 #12"
            ),
            "0101100026898772" to mapOf<String, Any?>(
                "nombre" to "  Mar\u00EDa  L\u00F3pez ",
                "ordenRuta" to 12L,
                "pagoRequerido" to 2650L,
                "zona" to "FRACC LAS FLORES",
                "domicilio" to "Lat 23.73, Lng -99.14"
            ),
            "0101100031138906" to mapOf<String, Any?>(
                "nombre" to "Kenia Judith Ruvalcaba Hern\u00E1ndez",
                "pagoRequerido" to 1550L,
                "zona" to "Jaumave"
            ),
            "0101100046480455" to mapOf<String, Any?>(
                "nombre" to "  Mar\u00EDa  L\u00F3pez ",
                "diasAtraso" to 0L,
                "zona" to "",
                "domicilio" to "Calle 5 #12"
            ),
            "0101100058621244" to mapOf<String, Any?>(
                "ordenRuta" to "",
                "pagoRequerido" to 2000L,
                "diasAtraso" to 119L,
                "zona" to "Centro",
                "telefono" to 8341234567L
            ),
            "0101100061749757" to mapOf<String, Any?>(
                "nombre" to "Kenia Judith Ruvalcaba Hern\u00E1ndez",
                "ordenRuta" to 15L,
                "zona" to "",
                "telefono" to 8341234567L
            ),
            "0101100071576653" to mapOf<String, Any?>(
                "nombre" to "Ana",
                "ordenRuta" to 27L,
                "pagoRequerido" to 450L,
                "diasAtraso" to 101L,
                "zona" to "Sin zona"
            )
        )
        val esperado: Any? = listOf<Any?>(
            mapOf<String, Any?>(
                "clienteId" to "0101100058621244",
                "numero" to "",
                "iniciales" to "",
                "nombre" to " \u00B7 Sin nombre",
                "apellido" to "",
                "estado" to "ruta",
                "estadoTexto" to "",
                "montoTxt" to "\$2,000",
                "montoNum" to 2000L,
                "domicilio" to "",
                "telefono" to 8341234567L,
                "meta" to "Centro \u00B7 119 d\u00EDas",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "0101100026898772",
                "numero" to "12",
                "iniciales" to "ML",
                "nombre" to "12 \u00B7   Mar\u00EDa  L\u00F3pez ",
                "apellido" to "Mar\u00EDa",
                "estado" to "ruta",
                "estadoTexto" to "",
                "montoTxt" to "\$2,650",
                "montoNum" to 2650L,
                "domicilio" to "Lat 23.73, Lng -99.14",
                "telefono" to "",
                "meta" to "FRACC LAS FLORES",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "0101100061749757",
                "numero" to "15",
                "iniciales" to "KJ",
                "nombre" to "15 \u00B7 Kenia Judith Ruvalcaba Hern\u00E1ndez",
                "apellido" to "Kenia",
                "estado" to "ruta",
                "estadoTexto" to "Sin cifra",
                "montoTxt" to "",
                "montoNum" to 0L,
                "domicilio" to "",
                "telefono" to 8341234567L,
                "meta" to "",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "0101100071576653",
                "numero" to "27",
                "iniciales" to "A",
                "nombre" to "27 \u00B7 Ana",
                "apellido" to "Ana",
                "estado" to "ruta",
                "estadoTexto" to "",
                "montoTxt" to "\$450",
                "montoNum" to 450L,
                "domicilio" to "",
                "telefono" to "",
                "meta" to "Sin zona \u00B7 101 d\u00EDas",
                "puedeCobrar" to false
            )
        )
        assertNull(EspejoArbol.primeraDiferencia(esperado, RutaBanco.lista(cartera)))
    }

    @Test
    fun caso7() {
        val cartera: List<Pair<String, Map<String, Any?>>> = listOf(
            "-A" to mapOf<String, Any?>(
                "nombre" to "Ana L\u00F3pez",
                "ordenRuta" to 2L,
                "pagoRequerido" to 760L,
                "diasAtraso" to 45L,
                "zona" to "Centro",
                "telefono" to 8341234567L
            ),
            "-B" to mapOf<String, Any?>(
                "nombre" to "Beto",
                "ordenRuta" to 1L,
                "zona" to ""
            ),
            "-C" to mapOf<String, Any?>(
                "nombre" to "Sin orden"
            )
        )
        val esperado: Any? = listOf<Any?>(
            mapOf<String, Any?>(
                "clienteId" to "-B",
                "numero" to "1",
                "iniciales" to "B",
                "nombre" to "1 \u00B7 Beto",
                "apellido" to "Beto",
                "estado" to "ruta",
                "estadoTexto" to "Sin cifra",
                "montoTxt" to "",
                "montoNum" to 0L,
                "domicilio" to "",
                "telefono" to "",
                "meta" to "",
                "puedeCobrar" to false
            ),
            mapOf<String, Any?>(
                "clienteId" to "-A",
                "numero" to "2",
                "iniciales" to "AL",
                "nombre" to "2 \u00B7 Ana L\u00F3pez",
                "apellido" to "Ana",
                "estado" to "ruta",
                "estadoTexto" to "",
                "montoTxt" to "\$760",
                "montoNum" to 760L,
                "domicilio" to "",
                "telefono" to 8341234567L,
                "meta" to "Centro \u00B7 45 d\u00EDas",
                "puedeCobrar" to false
            )
        )
        assertNull(EspejoArbol.primeraDiferencia(esperado, RutaBanco.lista(cartera)))
    }
}
