package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * ═══════════════════════════════════════════════════════════════════
 * CarteraTodosTest — «Todos los clientes» de la A a la Z (v428)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-cartera-todos.mjs --junit-kotlin \
 *         > native-plugins/nucleo/test/mx/controla/convau/CarteraTodosTest.kt
 *
 * Los esperados salen de la transcripción de CarteraTodos.kt, y la
 * herramienta no genera nada si esa transcripción no da lo mismo que
 * una referencia escrita aparte con localeCompare(b, 'es') de la ICU (la
 * del WebView). Falla también si este archivo no es idéntico a lo que
 * genera.
 *
 * La lista fija tiene un cliente por trampa: los nombres reales en sus
 * dos órdenes («María Zúñiga López», «NUÑEZ OSCAR», «YANEZ ESPINOZA
 * JOSE», «José Yáñez», «Kenia Judith Ruvalcaba Hernández»), Nunez,
 * Nuñez y Ñeli, mayúsculas y minúsculas, espacios de más y NBSP, nombre
 * vacío, null, número y booleano, «Sin nombre» guardado como texto, el
 * mismo nombre en cuatro zonas (dos de ellas «Sin zona», una en blanco)
 * y dos veces en la misma, clienteId que solo difieren en mayúscula, uno
 * repetido, numCliente vacío, número y de 20 dígitos, y nombre y zona de
 * 26 caracteres. Y una cartera de 607 clientes en 25 zonas.
 *
 * Si falla, el mensaje dice el primer renglón distinto.
 */
class CarteraTodosTest {

    private val sinZona = CarteraContrato.SIN_ZONA

    private fun e(id: String, nombre: Any?, numCliente: Any?, zonaKey: String, zonaTitulo: String) =
        CarteraTodos.Entrada(id, nombre, numCliente, zonaKey, zonaTitulo)

    private fun r(indice: Int, id: String, nombre: String, meta: String) = CarteraTodos.Renglon(indice, id, nombre, meta)

    private fun mismaLista(esperado: List<CarteraTodos.Renglon>, real: List<CarteraTodos.Renglon>) {
        for (i in 0 until minOf(esperado.size, real.size)) assertEquals("renglón $i", esperado[i], real[i])
        assertEquals("cuántos renglones", esperado.size, real.size)
    }

    /** Un cliente por trampa, en el orden en que llegan (el -K02 viene dos veces). */
    private fun fijos(): List<CarteraTodos.Entrada> = listOf(
        e("-K01", "María Zúñiga López", "01010862412345678901", "Centro", "Centro"),
        e("-K02", "ZÚÑIGA LÓPEZ MARÍA", "01010862412345678902", "Tamatán", "Tamatán"),
        e("-K03", "NUÑEZ OSCAR", 12345L, "Álvaro Obregón", "Álvaro Obregón"),
        e("-K04", "Oscar Nunez", "", "Centro", "Centro"),
        e("-K05", "Ñeli Garza", null, sinZona, "Sin zona"),
        e("-K06", "YANEZ ESPINOZA JOSE", "#01-01-08624-0012345", "Jaumave", "Jaumave"),
        e("-K07", "José Yáñez", 12345678901234567000.0, "Jaumave", "Jaumave"),
        e("-K08", "Kenia Judith Ruvalcaba Hernández", " 0101\u00A00862 4123 ", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-K09", "  ana   lópez ", "", "Centro", "Centro"),
        e("-K10", "Ana\u00A0López", "", "Centro", "Centro"),
        e("-K11", "ANA LOPEZ", "", "Centro", "Centro"),
        e("-K12", "Ana López", "", "   ", "   "),
        e("-K13", "Ana López", "", sinZona, "Sin zona"),
        e("-K14", "Ana López", "", "Tamatán", "Tamatán"),
        e("-K16", "Ana López", "", "Centro", " Centro "),
        e("-K15", "Ana López", "", "Centro", "Centro"),
        e("-K17", "", "1", "Centro", "Centro"),
        e("-K18", null, null, sinZona, ""),
        e("-K19", "\u00A0 ", "", "Tamatán", "Tamatán"),
        e("-K20", 12345L, "", "Centro", "Centro"),
        e("-K21", true, "", "Centro", "Centro"),
        e("-K22", "Salazar Treviño Rosa", "01010862400000000022", "Sierra Gorda", "Sierra Gorda"),
        e("-K23", "Solís Peña Luis", "01010862400000000023", "Zozaya", "Zozaya"),
        e("-K24", "Sin nombre", "", "Mainero", "Mainero"),
        e("-K02", "Repetido Que No Entra", "", "Centro", "Centro"),
        e("-K25", "Nunez Pedro", "", "Mainero", "Mainero"),
        e("-K26", "Nuñez Pedro", "", "Mainero", "Mainero"),
        e("-K27", "nuñez pedro", "", "Mainero", "Mainero"),
        e("-K28", "Álvarez Íñigo", "", "Liberal", "Liberal"),
        e("-K29", "Alvarez Inigo", "", "Liberal", "Liberal"),
        e("-K30", "Kenia Judith Ruvalcaba Hdz", "01010862400000000030", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("b-1", "Rosa Peña", "", "Mainero", "Mainero"),
        e("B-1", "Rosa Peña", "", "Mainero", "Mainero"),
        e("-K31", "Zúñiga María", "", "Sin zona", "Sin zona"),
        e("-K32", "sin nombre", "", "Centro", "Centro")
    )

    private fun esperadoFijos(): List<CarteraTodos.Renglon> = listOf(
        r(19, "-K20", "12345", "Centro"),
        r(29, "-K29", "Alvarez Inigo", "Liberal"),
        r(28, "-K28", "Álvarez Íñigo", "Liberal"),
        r(10, "-K11", "ANA LOPEZ", "Centro"),
        r(8, "-K09", "ana lópez", "Centro"),
        r(9, "-K10", "Ana López", "Centro"),
        r(15, "-K15", "Ana López", "Centro"),
        r(14, "-K16", "Ana López", "Centro"),
        r(13, "-K14", "Ana López", "Tamatán"),
        r(11, "-K12", "Ana López", "Sin zona"),
        r(12, "-K13", "Ana López", "Sin zona"),
        r(6, "-K07", "José Yáñez", "Jaumave · 12345678901234567000"),
        r(30, "-K30", "Kenia Judith Ruvalcaba Hdz", "Fraccionamiento Las Palmas · 01010862400000000030"),
        r(7, "-K08", "Kenia Judith Ruvalcaba Hernández", "Fraccionamiento Las Palmas · 0101 0862 4123"),
        r(0, "-K01", "María Zúñiga López", "Centro · 01010862412345678901"),
        r(25, "-K25", "Nunez Pedro", "Mainero"),
        r(2, "-K03", "NUÑEZ OSCAR", "Álvaro Obregón · 12345"),
        r(27, "-K27", "nuñez pedro", "Mainero"),
        r(26, "-K26", "Nuñez Pedro", "Mainero"),
        r(4, "-K05", "Ñeli Garza", "Sin zona"),
        r(3, "-K04", "Oscar Nunez", "Centro"),
        r(32, "B-1", "Rosa Peña", "Mainero"),
        r(31, "b-1", "Rosa Peña", "Mainero"),
        r(21, "-K22", "Salazar Treviño Rosa", "Sierra Gorda · 01010862400000000022"),
        r(34, "-K32", "sin nombre", "Centro"),
        r(22, "-K23", "Solís Peña Luis", "Zozaya · 01010862400000000023"),
        r(20, "-K21", "true", "Centro"),
        r(5, "-K06", "YANEZ ESPINOZA JOSE", "Jaumave · #01-01-08624-0012345"),
        r(1, "-K02", "ZÚÑIGA LÓPEZ MARÍA", "Tamatán · 01010862412345678902"),
        r(33, "-K31", "Zúñiga María", "Sin zona"),
        r(16, "-K17", "Sin nombre", "Centro · 1"),
        r(23, "-K24", "Sin nombre", "Mainero"),
        r(18, "-K19", "Sin nombre", "Tamatán"),
        r(17, "-K18", "Sin nombre", "Sin zona")
    )

    /** 607 clientes en 25 zonas, nombres en dos órdenes, uno de cada diez repetido. */
    private fun grande(): List<CarteraTodos.Entrada> = listOf(
        e("-N255s", "ESPINOZA\u2003LOPEZ JUAN", "22838143017721880069", "Echeverría", "Echeverría"),
        e("-N2b9r", "Muñoz Úrsula", "27836716767905951140", "Sierra Gorda", "Sierra Gorda"),
        e("-N2hdq", "Íñigo\u3000Yanez García\u0009", "39820962835327716302", "Pedro Sosa", "Pedro Sosa"),
        e("-N2nhp", "Sin nombre", 12345L, "Tamatán", "Tamatán"),
        e("-N2tlo", "Ortiz\u00A0Sierra Óscar", "#01-01-08624-1529936", "Benito Juárez", "Benito Juárez"),
        e("-N2zpn", "Muñoz Úrsula", null, "Centro", "Centro"),
        e("-N35tm", "LUIS\u2003MUÑOZ SALAZAR", "#01-01-08624-1938353", "Pedro Sosa", "Pedro Sosa"),
        e("-N3bxl", " Oscar  Nunez", "27023172281049325436", "Echeverría", "Echeverría"),
        e("-N3i1k", "ÉDER\u0009HERNANDEZ\u3000GARCÍA ", 0L, "Unidad Modelo", "Unidad Modelo"),
        e("-N3o5j", "INÉS\u00A0SOLÍS", 12345678901234567000.0, "Centro", "Centro"),
        e("-N3u9i", "ÁNGEL  MUÑOZ", "32601782573405751794", "Pedro Sosa", "Pedro Sosa"),
        e("-N40dh", "HERNÁNDEZ ÉDER  ", "25147279663048263662", "Centro", "Centro"),
        e("-N46hg", "AARÓN\u3000IBÁÑEZ", null, "Sierra Gorda", "Sierra Gorda"),
        e("-N27fw", "AGÜERO\u2003JOSÉ  ", "54415307850996786607", "Liberal", "Liberal"),
        e("-N2djv", "\u0009Vázquez \u00A0 Kenia", 12345678901234567000.0, "Centro", "Centro"),
        e("-N2jnu", "Muñoz Luis", "", "Niños Héroes", "Niños Héroes"),
        e("-N2prt", "Pedro  Castillo\u00A0Ruvalcaba\u0009", "67924111208799590523", "Ampliación Norte", "Ampliación Norte"),
        e("-N2vvs", "  Juan  Uribe Yáñez  ", "87013472107702556909", "Altavista", "Altavista"),
        e("-N31zr", " SALAZAR OSCAR \u00A0", "51542403256725265402", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N383q", "Inés \u00A0 Sierra Lara\u00A0", "95287922487952099567", "Framboyanes", "Framboyanes"),
        e("-N3e7p", " \u00A0ÑELI AGÜERO", "46028728967556499063", "Teocaltiche", "Teocaltiche"),
        e("-N3kbo", "\u0009Agüero\u3000Juan  ", "73004268271981592270", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3qfn", "ESPINOZA\u2003LOPEZ JUAN", null, "Pedro Sosa", "Pedro Sosa"),
        e("-N3wjm", "\u0009Alvarez\u2003Muñiz  Ñeli", "#01-01-08624-8711706", "Centro", "Centro"),
        e("-N42nl", "  Vázquez\u0009Chávez Ma. Guadalupe", "66475102125312643576", "Framboyanes", "Framboyanes"),
        e("-N48rk", "Nunez Juan-Carlos ", "65755802955963047365", "Zozaya", "Zozaya"),
        e("-N29q0", "  Judith\u3000Lopez Espinoza", "98945034766656782559", "Pedro Sosa", "Pedro Sosa"),
        e("-N2ftz", "Llamas \u00A0 Nuñez\u00A0Ma. Guadalupe", 12345L, "Zozaya", "Zozaya"),
        e("-N2lxy", "Muñoz Úrsula", 12345678901234567000.0, "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2s1x", "Aarón Salazar  ", "58521950580163007929", "Ampliación Norte", "Ampliación Norte"),
        e("-N2y5w", "HERNANDEZ TREVIÑO\u00A0ZOILA", "#01-01-08624-2352166", "Centro", "Centro"),
        e("-N349v", "\u0009ÚRSULA\u00A0ZAPATA", null, "Niños Héroes", "Niños Héroes"),
        e("-N3adu", "ESPINOZA\u2003LOPEZ JUAN", "08226232070835606714", "Mainero", "Mainero"),
        e("-N3ght", "Hernandez Nunez\u3000Juan-Carlos \u00A0", "", "Tamatán", "Tamatán"),
        e("-N3mls", "del ángel maría", "49132023044252024583", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N3spr", "Nunez Juan-Carlos ", "#01-01-08624-3427811", "Jaumave", "Jaumave"),
        e("-N3ytq", "ÚRSULA DE LA CRUZ ZÚÑIGA", "69989251797778461292", "Tamatán", "Tamatán"),
        e("-N44xp", "Agüero\u2003Ñeli", "37284107176993370028", "Ampliación Norte", "Ampliación Norte"),
        e("-N25w5", "ÚRSULA\u00A0XICOTÉNCATL\u0009", "05922780089408198706", sinZona, "Sin zona"),
        e("-N2c04", "\u00A0Garza\u00A0José", "", "Adelitas", "Adelitas"),
        e("-N2i43", "\u0009José Agüero\u0009Muñoz", "97206023831107828576", "Tamatán", "Tamatán"),
        e("-N2o82", "", 0L, "Altavista", "Altavista"),
        e("-N2uc1", "ÉDER\u0009HERNANDEZ\u3000GARCÍA ", 12345L, "El Mirador", "El Mirador"),
        e("-N30g0", "Aarón\u0009Alvarez", "#01-01-08624-6971210", "Las Flores", "Las Flores"),
        e("-N36jz", "   ", "", "Centro", "Centro"),
        e("-N3cny", "\u0009ÁLVAREZ ÓSCAR", null, "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3irx", "Aarón Salazar  ", "88636030116054977574", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N3ovw", "Lara \u00A0 Judith", "20049435650928630044", "Jaumave", "Jaumave"),
        e("-N3uzv", "Becerra \u00A0 Llamas Judith", "#01-01-08624-3410790", "Centro", "Centro"),
        e("-N413u", "Xicoténcatl\u00A0Nunez\u0009Ana ", 12345L, "Niños Héroes", "Niños Héroes"),
        e("-N477t", " AARÓN MUÑOZ YANEZ  ", "76971447853153583038", "Unidad Modelo", "Unidad Modelo"),
        e("-N2869", "\u00A0José de la Cruz", "   ", "Pedro Sosa", "Pedro Sosa"),
        e("-N2ea8", "\u00A0Uribe  Jorge ", "84598427560032332879", "Centro", "Centro"),
        e("-N2ke7", "Sánchez Éder", "   ", "Centro", "Centro"),
        e("-N2qi6", "\u0009Oscar  Uribe\u3000Hernández  ", "28276388063824110044", sinZona, "Sin zona"),
        e("-N2wm5", "  DEL ÁNGEL GARZA AARÓN", null, "Centro", "Centro"),
        e("-N32q4", "LUIS\u2003MUÑOZ SALAZAR", "82677443987262561243", "Niños Héroes", "Niños Héroes"),
        e("-N38u3", "ROSA DEL ÁNGEL  HERNÁNDEZ", "62245852948799846983", "Altavista", "Altavista"),
        e("-N3ey2", "\u00A0Álvarez  Agüero\u3000Zoila\u00A0", null, "Zozaya", "Zozaya"),
        e("-N3l21", "  Sánchez\u2003Treviño Rosa", 12345L, "Sierra Gorda", "Sierra Gorda"),
        e("-N3r60", "PEÑA  KENIA", "36229683941294344007", "Mainero", "Mainero"),
        e("-N3x9z", "O'Neil \u00A0 Llamas\u3000Inés", "95731429681524909769", "Centro", "Centro"),
        e("-N43dy", "  Yanez\u00A0Inés", "40600908066544928832", sinZona, "Sin zona"),
        e("-N49hx", "del ángel alvarez ñeli \u00A0", "88352949324614822754", "Adelitas", "Adelitas"),
        e("-N2agd", "HERNÁNDEZ\u3000ALVAREZ\u0009LUIS", "   ", "Ampliación Norte", "Ampliación Norte"),
        e("-N2gkc", "Inés\u2003Zapata \u00A0", "92651649766269257686", "Las Flores", "Las Flores"),
        e("-N2mob", " Ma. Guadalupe\u2003Garza \u00A0 Xicoténcatl\u00A0", "51378053583616392282", "Tamatán", "Tamatán"),
        e("-N2ssa", " Úrsula \u00A0 Espinoza", "", "Centro", "Centro"),
        e("-N2yw9", "JORGE \u00A0 SIERRA", "25924685363006731324", "El Mirador", "El Mirador"),
        e("-N3508", "\u00A0aarón\u0009zuniga\u3000o'neil", "69148793963472462374", "Benito Juárez", "Benito Juárez"),
        e("-N3b47", "PEÑA\u2003AARÓN \u00A0", "91759573844329376828", "Echeverría", "Echeverría"),
        e("-N3h86", "Zúñiga Oscar\u0009", "61229194701467612188", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N3nc5", "\u00A0Ñeli\u0009Güemes\u00A0Hernández ", "99756423549371051852", "Adelitas", "Adelitas"),
        e("-N3tg4", " \u00A0PEDRO\u00A0NÚÑEZ DE LA CRUZ ", 12345L, "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N3zk3", "Rosa \u00A0 García Ortiz", "#01-01-08624-7658181", "Zozaya", "Zozaya"),
        e("-N45o2", "JUDITH  ZÚÑIGA LLAMAS", "", "Mainero", "Mainero"),
        e("-N26mi", "Luis\u2003Agüero  ", "20425989142014475736", "Pedro Sosa", "Pedro Sosa"),
        e("-N2cqh", " \u00A0ZÚÑIGA YÁÑEZ ÁNGEL ", "95189245408036509164", "Zozaya", "Zozaya"),
        e("-N2iug", "  Oscar  Zuniga\u2003Del Ángel \u00A0", "", "Centro", "Centro"),
        e("-N2oyf", "  Juan\u00A0Lopez\u0009Hernández", "   ", "Adelitas", "Adelitas"),
        e("-N2v2e", "Ortiz\u2003Kenia", null, "Álvaro Obregón", "Álvaro Obregón"),
        e("-N316d", "\u00A0JUDITH\u2003LLAMAS", "10800200805045945224", "Infonavit", "Infonavit"),
        e("-N37ac", "\u0009JUAN-CARLOS\u3000LLAMAS\u0009HERNÁNDEZ \u00A0", null, "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N3deb", "\u00A0", "75182634189810849956", sinZona, "Sin zona"),
        e("-N3jia", "\u00A0Agustín Uribe Ibáñez \u00A0", "", "Sierra Gorda", "Sierra Gorda"),
        e("-N3pm9", "HERNÁNDEZ ÉDER  ", "", "Benito Juárez", "Benito Juárez"),
        e("-N3vq8", "  GARZA \u00A0 LLAMAS JUDITH", 12345L, "Unidad Modelo", "Unidad Modelo"),
        e("-N41u7", "  Del Ángel\u00A0José", "", "Infonavit", "Infonavit"),
        e("-N47y6", "\u0009Pedro Solís", "87659073761437283029", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N28wm", "PEÑA\u2003AARÓN \u00A0", "87702091256169206020", "Mainero", "Mainero"),
        e("-N2f0l", "MUÑOZ\u00A0ÁNGEL", 0L, "El Mirador", "El Mirador"),
        e("-N2l4k", " Álvarez Peña\u3000Óscar ", "", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N2r8j", "ÓSCAR IBÁÑEZ RUVALCABA\u0009", "50515746933329567717", "Tamatán", "Tamatán"),
        e("-N2xci", "\u0009Alvarez\u2003Muñiz  Ñeli", "70029315334970452670", "Liberal", "Liberal"),
        e("-N33gh", "Sánchez Sierra Éder", "38604405390333580237", "Las Flores", "Las Flores"),
        e("-N39kg", "  treviño ibáñez josé", null, sinZona, "Sin zona"),
        e("-N3fof", "Lopez \u00A0 Óscar  ", "83131296403148213289", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N3lse", "  peña\u3000íñigo  ", null, "Infonavit", "Infonavit"),
        e("-N3rwd", " becerra\u3000yanez ñeli", "", sinZona, "Sin zona"),
        e("-N3y0c", "Alvarez\u00A0Llamas\u3000Aarón", " 0101\u00A00862 4123 ", "Centro", "Centro"),
        e("-N444b", "\u00A0O'Neil\u0009Pena\u2003José", "81394617847830335466", "Benito Juárez", "Benito Juárez"),
        e("-N4a8a", "  Óscar\u00A0Sánchez Yáñez", null, "Zozaya", "Zozaya"),
        e("-N2b6q", "  VÁZQUEZ\u00A0TREVIÑO ÚRSULA", 12345678901234567000.0, "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N2hap", "Wong\u3000Álvarez\u0009Éder\u00A0", "39197218665239662943", "Zozaya", "Zozaya"),
        e("-N2neo", true, "88427728288701435194", "Liberal", "Liberal"),
        e("-N2tin", " JOSÉ SÁNCHEZ BECERRA", "83464217797920182349", "Adelitas", "Adelitas"),
        e("-N2zmm", "\u0009Treviño Sánchez Inés  ", "59501835233050257572", "Ampliación Norte", "Ampliación Norte"),
        e("-N35ql", "ángel\u0009lopez\u0009", null, "Jaumave", "Jaumave"),
        e("-N3buk", "Nunez\u3000Aarón", "23106279080338191912", "Echeverría", "Echeverría"),
        e("-N3hyj", "Rosa\u00A0Yanez", "", "Unidad Modelo", "Unidad Modelo"),
        e("-N3o2i", "\u00A0maría \u00A0 muñiz  ", "99883559901013979747", "Zozaya", "Zozaya"),
        e("-N3u6h", "Zuniga\u3000Aarón", "82589441533363760637", "Tamatán", "Tamatán"),
        e("-N40ag", 0L, null, "Altavista", "Altavista"),
        e("-N46ef", "TREVIÑO\u2003JUAN-CARLOS", "", "Las Flores", "Las Flores"),
        e("-N27cv", "  VÁZQUEZ CHÁVEZ ÚRSULA \u00A0", "39016849026453508511", "Ampliación Norte", "Ampliación Norte"),
        e("-N2dgu", true, "02198149751402406152", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N2jkt", "GÜEMES SIERRA  ÑELI", "03603601541557254578", "Liberal", "Liberal"),
        e("-N2pos", "  ana  lara  ", "#01-01-08624-7224475", "Centro", "Centro"),
        e("-N2vsr", "Sin nombre", "19930234680963564050", "Zozaya", "Zozaya"),
        e("-N31wq", null, "24973505398022643105", "Ampliación Norte", "Ampliación Norte"),
        e("-N380p", "Rosa \u00A0 Solís \u00A0 Chávez", "93768154641223609571", "Unidad Modelo", "Unidad Modelo"),
        e("-N3e4o", " JUDITH  XICOTÉNCATL\u00A0NUNEZ", null, "Centro", "Centro"),
        e("-N3k8n", "KENIA ZUNIGA \u00A0", "99631152520941666953", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N3qcm", 12345L, "57259024981110157635", "Centro", "Centro"),
        e("-N3wgl", "vázquez  ángel \u00A0", "95458927193810885965", "Altavista", "Altavista"),
        e("-N42kk", "Rosa\u00A0Sierra  García\u0009", "97245144854864145797", "Centro", "Centro"),
        e("-N48oj", "Sánchez Sierra Éder", 0L, "Tamatán", "Tamatán"),
        e("-N29mz", "  Güemes\u2003Peña  Pedro", "   ", "Framboyanes", "Framboyanes"),
        e("-N2fqy", "JORGE ZAPATA \u00A0 GARZA \u00A0", "22269873453192281371", "Niños Héroes", "Niños Héroes"),
        e("-N2lux", " \u00A0Zúñiga\u0009Pena Íñigo ", "11609758739970774352", "Tamatán", "Tamatán"),
        e("-N2ryw", " \u00A0ZOILA  NUÑEZ  ALVAREZ", "#01-01-08624-7665379", "Jaumave", "Jaumave"),
        e("-N2y2v", "\u00A0Luis\u00A0Muñiz\u00A0Zúñiga\u00A0", 12345678901234567000.0, "Centro", "Centro"),
        e("-N346u", "  Yáñez Chávez\u3000María\u00A0", null, sinZona, "Sin zona"),
        e("-N3aat", " \u00A0Wong\u3000Ortiz Luis ", "74306173163980507280", "Mainero", "Mainero"),
        e("-N3ges", "\u00A0ÓSCAR \u00A0 GARCÍA ", "02531996244861137330", "Adelitas", "Adelitas"),
        e("-N3mir", "Ortiz Oscar \u00A0", "96854419678802699887", "Centro", "Centro"),
        e("-N3smq", "Nunez\u3000María", "12031219140918351616", "Centro", "Centro"),
        e("-N3yqp", "LARA  NUNEZ\u2003JUDITH\u00A0", "99930606491356042121", "Adelitas", "Adelitas"),
        e("-N44uo", "\u00A0Salazar\u0009Ortiz Inés  ", "94545224832990540401", "Pedro Sosa", "Pedro Sosa"),
        e("-N25t4", "\u0009Nunez  Kenia", "#01-01-08624-2429562", "Benito Juárez", "Benito Juárez"),
        e("-N2bx3", "\u00A0éder\u3000lópez \u00A0 espinoza", null, sinZona, "Sin zona"),
        e("-N2i12", "\u00A0DE LA CRUZ\u00A0BECERRA ÁNGEL", "34760034227144653275", "Infonavit", "Infonavit"),
        e("-N2o51", "  Ana Solís García", "36390390706828617466", "Ampliación Norte", "Ampliación Norte"),
        e("-N2u90", "Ibáñez Luis", "#01-01-08624-4859522", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N30cz", "Íñigo\u3000Yanez García\u0009", "12907928374048420946", "Unidad Modelo", "Unidad Modelo"),
        e("-N36gy", "AARÓN ZUNIGA", "14964928525583530481", "Centro", "Centro"),
        e("-N3ckx", "Agustín Hernández\u00A0", "86416273835144200409", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3iow", "\u0009Güemes Sánchez\u00A0Pedro", "42087448183845585657", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N3osv", " vázquez \u00A0 judith\u00A0", "12416863148516809184", "Ampliación Norte", "Ampliación Norte"),
        e("-N3uwu", "ORTIZ ÚRSULA", "62960220128242639207", "Liberal", "Liberal"),
        e("-N410t", "\u00A0Garza\u0009Muñoz Juan-Carlos", "#01-01-08624-7753770", "Las Flores", "Las Flores"),
        e("-N474s", "HERNANDEZ\u00A0XICOTÉNCATL\u0009ÑELI", "88332632719596123183", "Ampliación Norte", "Ampliación Norte"),
        e("-N2838", "Oscar Xicoténcatl Nunez", "   ", "Centro", "Centro"),
        e("-N2e77", " ZUNIGA ÚRSULA", "98370073492395976469", "El Mirador", "El Mirador"),
        e("-N2kb6", "Ñeli Pena", "60701006603785204466", "Altavista", "Altavista"),
        e("-N2qf5", "García Óscar", "95773730471752648167", "Centro", "Centro"),
        e("-N2wj4", "Judith Álvarez Pena", "38157407055384570705", "Centro", "Centro"),
        e("-N32n3", "Jorge\u0009Yanez \u00A0", "71209279751580912911", "El Mirador", "El Mirador"),
        e("-N38r2", 12345L, "48946699354099785899", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N3ev1", "AGUSTÍN \u00A0 ZÚÑIGA NUNEZ  ", "#01-01-08624-9318101", "Framboyanes", "Framboyanes"),
        e("-N3kz0", "ÑELI SOLÍS\u0009", "06933020494546380274", "Echeverría", "Echeverría"),
        e("-N3r2z", "Sin nombre", "13716104464579477106", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N3x6y", " DEL ÁNGEL\u00A0JUAN-CARLOS  ", "93378751902576585977", "Centro", "Centro"),
        e("-N43ax", "Ñeli Salazar", "95083438647048300756", "Framboyanes", "Framboyanes"),
        e("-N49ew", "JUAN WONG\u0009DE LA CRUZ", "", sinZona, "Sin zona"),
        e("-N2adc", "\u0009Del Ángel\u2003Oscar\u0009", "16084375299564416157", "Centro", "Centro"),
        e("-N2ghb", "Ñeli \u00A0 Xicoténcatl\u0009Núñez", "82648823986157856507", "Benito Juárez", "Benito Juárez"),
        e("-N2mla", "INÉS DE LA CRUZ MUÑOZ", 12345678901234567000.0, "Valle de Aguayo", "Valle de Aguayo"),
        e("-N2sp9", "\u00A0Uribe  Jorge ", "#01-01-08624-4053357", "Echeverría", "Echeverría"),
        e("-N2yt8", "Chávez\u3000Pedro", "#01-01-08624-9501601", "Teocaltiche", "Teocaltiche"),
        e("-N34x7", "  José de la Cruz ", "   ", "Echeverría", "Echeverría"),
        e("-N3b16", "Del Ángel  Agustín", "#01-01-08624-7757629", "El Mirador", "El Mirador"),
        e("-N3h55", "  Nuñez\u00A0Hernández\u3000Judith", "41641074652376282195", "Pedro Sosa", "Pedro Sosa"),
        e("-N3n94", " ZÚÑIGA PENA  ANA", "35833627519105081589", "Ampliación Norte", "Ampliación Norte"),
        e("-N3td3", " \u00A0Solís Chávez\u0009Óscar", "70631330863198733979", "Teocaltiche", "Teocaltiche"),
        e("-N3zh2", "  José \u00A0 Zapata\u00A0", 12345678901234567000.0, "Tamatán", "Tamatán"),
        e("-N45l1", "Agustín\u2003Ortiz ", "12312530675389832771", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N26jh", "\u0009Ñeli\u2003Peña", null, "Zozaya", "Zozaya"),
        e("-N2cng", "\u00A0KENIA\u2003VÁZQUEZ", "25928310759642304879", "Tamatán", "Tamatán"),
        e("-N2irf", "  Inés\u3000Lopez Nuñez\u00A0", 0L, "Valle de Aguayo", "Valle de Aguayo"),
        e("-N2ove", "Uribe Núñez Ángel\u00A0", "16316362740973437596", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N2uzd", " AARÓN MUÑOZ YANEZ  ", "", "Teocaltiche", "Teocaltiche"),
        e("-N313c", "espinoza peña  jorge  ", "36329203811779797190", "Las Flores", "Las Flores"),
        e("-N377b", "MUÑIZ\u3000ÓSCAR", null, "Las Flores", "Las Flores"),
        e("-N3dba", "\u0009Güemes Agüero Luis\u0009", "49165639169595002754", "Adelitas", "Adelitas"),
        e("-N3jf9", "Hernandez Inés  ", "80141852886546494482", "Jaumave", "Jaumave"),
        e("-N3pj8", "solís ma. guadalupe  ", "", "El Mirador", "El Mirador"),
        e("-N3vn7", "  PEDRO \u00A0 PENA", "10149418259178132410", "Sierra Gorda", "Sierra Gorda"),
        e("-N41r6", "HERNANDEZ\u3000ANA", "", "Unidad Modelo", "Unidad Modelo"),
        e("-N47v5", " \u00A0núñez \u00A0 ana \u00A0", "   ", "Centro", "Centro"),
        e("-N28tl", "MUÑOZ\u0009JORGE", "69432080081040615781", "Teocaltiche", "Teocaltiche"),
        e("-N2exk", "\u00A0ESPINOZA AGÜERO ÁNGEL", "12399674929914836037", "Tamatán", "Tamatán"),
        e("-N2l1j", "Éder\u2003de la Cruz Treviño", "00441037485244952997", "Tamatán", "Tamatán"),
        e("-N2r5i", "XICOTÉNCATL PENA  ÉDER", "12290474720061306352", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N2x9h", "Íñigo Álvarez \u00A0 Llamas", "34180264991240056406", "Centro", "Centro"),
        e("-N33dg", "Llamas\u0009Yáñez \u00A0 Juan-Carlos", 12345678901234567000.0, "Unidad Modelo", "Unidad Modelo"),
        e("-N39hf", "Peña\u3000Zapata\u3000Zoila\u00A0", "51426656628016806702", "Framboyanes", "Framboyanes"),
        e("-N3fle", "ÁLVAREZ\u3000JOSÉ", "37203660872179229102", "Niños Héroes", "Niños Héroes"),
        e("-N3lpd", "Espinoza Ma. Guadalupe \u00A0", "34519471538657522772", "Pedro Sosa", "Pedro Sosa"),
        e("-N3rtc", "", "17388490680702456201", "Unidad Modelo", "Unidad Modelo"),
        e("-N3xxb", "ÍÑIGO  LLAMAS\u0009NÚÑEZ\u00A0", "75255249456272754240", "Niños Héroes", "Niños Héroes"),
        e("-N441a", "\u0009WONG\u3000AGÜERO\u2003ROSA  ", "76880209513234665424", "Framboyanes", "Framboyanes"),
        e("-N4a59", " José Xicoténcatl Muñiz", "16143532294890773523", "Framboyanes", "Framboyanes"),
        e("-N2b3p", 12345L, 12345L, "Ampliación Norte", "Ampliación Norte"),
        e("-N2h7o", "Rosa\u00A0Agüero \u00A0 Salazar", "44310250551880974648", "Centro", "Centro"),
        e("-N2nbn", "uribe\u00A0castillo ángel\u00A0", "00569658397191366924", "Jaumave", "Jaumave"),
        e("-N2tfm", " \u00A0Aarón \u00A0 Agüero", "44030808898368055229", "Echeverría", "Echeverría"),
        e("-N2zjl", "Ma. Guadalupe\u0009Del Ángel\u2003Muñoz ", "49799887918536641383", "Centro", "Centro"),
        e("-N35nk", "Ñeli Sierra Wong  ", "86436775570292854724", "Centro", "Centro"),
        e("-N3brj", "\u00A0Ortiz Ma. Guadalupe \u00A0", "93799388640727651389", "Altavista", "Altavista"),
        e("-N3hvi", "Wong Óscar", null, "Benito Juárez", "Benito Juárez"),
        e("-N3nzh", 304.5, "28494258407963268280", "Framboyanes", "Framboyanes"),
        e("-N3u3g", " ÉDER\u2003GARZA", "09812422149795703040", "Echeverría", "Echeverría"),
        e("-N407f", "\u0009agustín\u00A0alvarez  ", "05926810086894141371", "Ampliación Norte", "Ampliación Norte"),
        e("-N46be", " \u00A0IBÁÑEZ XICOTÉNCATL\u0009PEDRO", "74283534590384674960", "Mainero", "Mainero"),
        e("-N279u", "Peña \u00A0 Lara\u0009Oscar", "60329226638511804538", "Sierra Gorda", "Sierra Gorda"),
        e("-N2ddt", "HERNÁNDEZ\u3000ALVAREZ\u0009LUIS", "70563605546107930903", "El Mirador", "El Mirador"),
        e("-N2jhs", "Hernandez \u00A0 Pedro  ", "19478750766975969331", "Las Flores", "Las Flores"),
        e("-N2plr", "López\u0009Nuñez Agustín\u0009", 12345L, "Altavista", "Altavista"),
        e("-N2vpq", " PEDRO \u00A0 ZÚÑIGA  ", "46947261333390461175", "Niños Héroes", "Niños Héroes"),
        e("-N31tp", "AGUSTÍN\u0009BECERRA RUVALCABA ", "98084217247620074105", "Mainero", "Mainero"),
        e("-N37xo", "  Llamas\u00A0Zoila", "   ", "Echeverría", "Echeverría"),
        e("-N3e1n", "ÓSCAR \u00A0 GÜEMES", "#01-01-08624-4717396", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N3k5m", "Éder\u2003de la Cruz Treviño", 12345678901234567000.0, "Jaumave", "Jaumave"),
        e("-N3q9l", "  JORGE VÁZQUEZ\u3000ESPINOZA", "80623185770204994551", "Jaumave", "Jaumave"),
        e("-N3wdk", "Kenia Judith Ruvalcaba Hdz", "08178006570497957628", "Framboyanes", "Framboyanes"),
        e("-N42hj", "Agustín Hernández\u00A0", 12345L, "Jaumave", "Jaumave"),
        e("-N48li", "Del Ángel\u0009Ortiz Jorge\u00A0", "", "Teocaltiche", "Teocaltiche"),
        e("-N29jy", "ORTIZ\u2003MA. GUADALUPE", "82365895752150930362", "Zozaya", "Zozaya"),
        e("-N2fnx", "del ángel éder\u0009", "06661173050647119290", sinZona, "Sin zona"),
        e("-N2lrw", " \u00A0Ángel\u0009Ibáñez", "34262744712558313617", "Sierra Gorda", "Sierra Gorda"),
        e("-N2rvv", "\u00A0DE LA CRUZ\u00A0BECERRA ÁNGEL", null, "Unidad Modelo", "Unidad Modelo"),
        e("-N2xzu", "\u00A0YANEZ\u3000O'NEIL ZOILA", "70185134795210455032", "Jaumave", "Jaumave"),
        e("-N343t", " \u00A0YÁÑEZ YANEZ  OSCAR", "56455326891761225652", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3a7s", "del ángel\u0009muñiz\u0009juan-carlos", "", "Adelitas", "Adelitas"),
        e("-N3gbr", " \u00A0MUÑOZ ZUNIGA\u3000ÉDER", "77989639073931347812", "Las Flores", "Las Flores"),
        e("-N3mfq", "\u00A0peña maría  ", "01787807135346557485", "Pedro Sosa", "Pedro Sosa"),
        e("-N3sjp", "\u00A0María \u00A0 Castillo", "#01-01-08624-9595835", "Centro", "Centro"),
        e("-N3yno", "de la cruz\u3000vázquez  éder  ", "29745756158262215677", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N44rn", " Lopez Aarón", "46230977819612504384", "Tamatán", "Tamatán"),
        e("-N25q3", "Yáñez Nunez Luis\u00A0", "96730225778548807250", "Adelitas", "Adelitas"),
        e("-N2bu2", "  treviño ibáñez josé", "07634918508682035378", "Tamatán", "Tamatán"),
        e("-N2hy1", "Luis\u2003Peña", 0L, "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2o20", "sin nombre", "06079815266266582868", "Pedro Sosa", "Pedro Sosa"),
        e("-N2u5z", "Yáñez Aarón", "92443909392257841526", "Tamatán", "Tamatán"),
        e("-N309y", "juan-carlos\u2003sánchez  ", "", "Centro", "Centro"),
        e("-N36dx", " \u00A0Pedro Yáñez", "   ", "Centro", "Centro"),
        e("-N3chw", "HERNANDEZ\u00A0PEDRO \u00A0", null, "Centro", "Centro"),
        e("-N3ilv", " \u00A0Éder\u0009Peña", null, "Infonavit", "Infonavit"),
        e("-N3opu", "agüero\u00A0lopez juan-carlos", "", "Ampliación Norte", "Ampliación Norte"),
        e("-N3utt", "ibáñez úrsula", "41997725570535441765", "Tamatán", "Tamatán"),
        e("-N40xs", "Nuñez\u2003Agustín  ", "03162308965731880954", "Sierra Gorda", "Sierra Gorda"),
        e("-N471r", "ÁLVAREZ\u2003ÚRSULA", "   ", "Altavista", "Altavista"),
        e("-N2807", "peña\u3000espinoza judith", 12345L, "Adelitas", "Adelitas"),
        e("-N2e46", " Rosa Espinoza Zuniga\u0009", "#01-01-08624-3818935", "Infonavit", "Infonavit"),
        e("-N2k85", "", "32226131152548613396", "Las Flores", "Las Flores"),
        e("-N2qc4", "", "40195408177988094918", "Centro", "Centro"),
        e("-N2wg3", "  DEL ÁNGEL GARZA AARÓN", 0L, sinZona, "Sin zona"),
        e("-N32k2", "Güemes\u2003Agüero José\u0009", "68337489610072710942", "Mainero", "Mainero"),
        e("-N38o1", "Lara Luis \u00A0", "62798733417620945404", "Tamatán", "Tamatán"),
        e("-N3es0", "ÍÑIGO \u00A0 MUÑIZ HERNÁNDEZ", " 0101\u00A00862 4123 ", "Pedro Sosa", "Pedro Sosa"),
        e("-N3kvz", "Jorge\u0009Yanez \u00A0", "", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3qzy", "\u00A0YANEZ\u2003GÜEMES MARÍA", 12345L, "Teocaltiche", "Teocaltiche"),
        e("-N3x3x", "Agustín\u2003Zapata  Ruvalcaba", 12345L, "Sierra Gorda", "Sierra Gorda"),
        e("-N437w", " \u00A0ÚRSULA\u2003NUNEZ", "", "Centro", "Centro"),
        e("-N49bv", 0L, "#01-01-08624-8118421", "Ampliación Norte", "Ampliación Norte"),
        e("-N2aab", "\u0009Treviño\u0009Juan ", "28018081143847593978", "Teocaltiche", "Teocaltiche"),
        e("-N2gea", "\u00A0JUAN-CARLOS GARCÍA \u00A0 NUNEZ  ", " 0101\u00A00862 4123 ", "Centro", "Centro"),
        e("-N2mi9", " PEDRO URIBE RUVALCABA\u0009", "   ", "Niños Héroes", "Niños Héroes"),
        e("-N2sm8", "ÓSCAR\u00A0DE LA CRUZ", 12345L, "Echeverría", "Echeverría"),
        e("-N2yq7", "\u00A0", "71156034520179216512", "Zozaya", "Zozaya"),
        e("-N34u6", "SIN NOMBRE", "", "Mainero", "Mainero"),
        e("-N3ay5", "LARA  NUNEZ\u2003JUDITH\u00A0", "43945005999608326525", "Benito Juárez", "Benito Juárez"),
        e("-N3h24", null, "55952726410972977316", "Tamatán", "Tamatán"),
        e("-N3n63", "\u00A0Óscar Becerra", "79457029510835359008", "Adelitas", "Adelitas"),
        e("-N3ta2", "ROSA\u2003ÁLVAREZ O'NEIL", " 0101\u00A00862 4123 ", "Tamatán", "Tamatán"),
        e("-N3ze1", " \u00A0José Garza Alvarez\u0009", "12722795033211858619", sinZona, "Sin zona"),
        e("-N45i0", "  Sánchez\u2003Lara\u0009José", "29603677481574225214", "Las Flores", "Las Flores"),
        e("-N26gg", "José\u2003Xicoténcatl\u00A0Yáñez ", "", "Adelitas", "Adelitas"),
        e("-N2ckf", "JUAN \u00A0 LLAMAS\u2003ESPINOZA ", "#01-01-08624-7720327", sinZona, "Sin zona"),
        e("-N2ioe", "ZAPATA VÁZQUEZ MARÍA", "05693123563598510962", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2osd", "Zúñiga Luis  ", "64910610870000059839", "Pedro Sosa", "Pedro Sosa"),
        e("-N2uwc", " \u00A0Salazar Ñeli \u00A0", "66352585696524336085", "Altavista", "Altavista"),
        e("-N310b", " JOSÉ SÁNCHEZ BECERRA", "", "Centro", "Centro"),
        e("-N374a", "Oscar Castillo", "55471424604922213684", "Altavista", "Altavista"),
        e("-N3d89", "Juan\u3000Del Ángel", "#01-01-08624-4073081", "Mainero", "Mainero"),
        e("-N3jc8", "agüero de la cruz\u00A0kenia \u00A0", "90273301264516528190", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3pg7", "Chávez\u2003Castillo \u00A0 Luis", "79111722450949525006", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3vk6", "\u0009Ana  Garza", "43773457463075569620", "Centro", "Centro"),
        e("-N41o5", "ÁLVAREZ\u2003ÚRSULA", "48402449776310807539", "Unidad Modelo", "Unidad Modelo"),
        e("-N47s4", " ÁLVAREZ\u0009JUAN\u0009", "   ", "Unidad Modelo", "Unidad Modelo"),
        e("-N28qk", "\u0009Lopez\u3000Rosa\u00A0", "16377678162041336335", "Centro", "Centro"),
        e("-N2euj", "ALVAREZ JUAN", " 0101\u00A00862 4123 ", "Pedro Sosa", "Pedro Sosa"),
        e("-N2kyi", "kenia espinoza\u0009", "38605580437284765300", "El Mirador", "El Mirador"),
        e("-N2r2h", "JORGE\u2003NUÑEZ YÁÑEZ", "09585970584344565060", "Centro", "Centro"),
        e("-N2x6g", "  ANA \u00A0 NÚÑEZ\u00A0WONG\u0009", "#01-01-08624-7815074", "Infonavit", "Infonavit"),
        e("-N33af", "Sánchez  María", " 0101\u00A00862 4123 ", "Infonavit", "Infonavit"),
        e("-N39ee", " \u00A0GARCÍA\u2003GÜEMES\u3000ROSA", "28705536843812255675", "Jaumave", "Jaumave"),
        e("-N3fid", "Ángel\u2003Solís ", 12345L, "Adelitas", "Adelitas"),
        e("-N3lmc", false, " 0101\u00A00862 4123 ", "Tamatán", "Tamatán"),
        e("-N3rqb", "Ñeli Pena", "65909659846584891815", "Ampliación Norte", "Ampliación Norte"),
        e("-N3xua", "Pedro  Castillo\u00A0Ruvalcaba\u0009", "", "Adelitas", "Adelitas"),
        e("-N43y9", "", "81535861195959227347", "Sierra Gorda", "Sierra Gorda"),
        e("-N4a28", "de la Cruz \u00A0 Del Ángel Jorge ", "#01-01-08624-5522045", "Centro", "Centro"),
        e("-N2b0o", "Óscar\u2003García", "50029020449029826203", "Liberal", "Liberal"),
        e("-N2h4n", "\u0009alvarez aarón ", "90175559142610681851", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N2n8m", "Rosa\u3000Peña \u00A0 Lara", null, "Unidad Modelo", "Unidad Modelo"),
        e("-N2tcl", "TREVIÑO \u00A0 O'NEIL\u3000LUIS", "05391092489928939011", "Sierra Gorda", "Sierra Gorda"),
        e("-N2zgk", "Muñiz Hernández Kenia", "10236026117437952413", "Centro", "Centro"),
        e("-N35kj", "peña\u3000espinoza judith", "#01-01-08624-6096550", "Benito Juárez", "Benito Juárez"),
        e("-N3boi", 304.5, 12345678901234567000.0, "Pedro Sosa", "Pedro Sosa"),
        e("-N3hsh", "Salazar  María", null, "Framboyanes", "Framboyanes"),
        e("-N3nwg", "Judith Peña", "#01-01-08624-1602285", "Ampliación Norte", "Ampliación Norte"),
        e("-N3u0f", "Oscar Castillo", "79090165100935695352", "Pedro Sosa", "Pedro Sosa"),
        e("-N404e", "Óscar\u00A0Solís Nunez", "79288130657584563798", "Altavista", "Altavista"),
        e("-N468d", "josé\u0009nunez", "82044418352115978444", "Sierra Gorda", "Sierra Gorda"),
        e("-N276t", " \u00A0úrsula\u2003hernández\u0009garcía", "", "Tamatán", "Tamatán"),
        e("-N2das", "\u00A0", "03115396893798612400", "Liberal", "Liberal"),
        e("-N2jer", "PENA JUDITH ", 12345678901234567000.0, "El Mirador", "El Mirador"),
        e("-N2piq", "Treviño Rosa", " 0101\u00A00862 4123 ", "Centro", "Centro"),
        e("-N2vmp", "\u00A0MARÍA\u00A0SIERRA", "04728065512791958004", "Zozaya", "Zozaya"),
        e("-N31qo", "Jorge \u00A0 Ortiz Zapata", "16960736916231208861", "Sierra Gorda", "Sierra Gorda"),
        e("-N37un", " \u00A0PEDRO NUNEZ\u0009", "71650703730736453790", "Benito Juárez", "Benito Juárez"),
        e("-N3dym", "\u0009Sierra Óscar\u0009", "04044612734019496696", "Echeverría", "Echeverría"),
        e("-N3k2l", "ÁNGEL  MUÑOZ", "22381106821604213919", "Altavista", "Altavista"),
        e("-N3q6k", "Xicoténcatl\u00A0Nunez\u0009Ana ", "95630645003641726212", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3waj", "Juan  O'Neil ", "95553517191781226553", "Zozaya", "Zozaya"),
        e("-N42ei", "Agustín de la Cruz  ", "79553269119940559427", "Teocaltiche", "Teocaltiche"),
        e("-N48ih", "\u00A0SALAZAR \u00A0 YANEZ\u0009ÓSCAR\u00A0", " 0101\u00A00862 4123 ", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N29gx", "ñeli del ángel", "20686904370490623929", "Ampliación Norte", "Ampliación Norte"),
        e("-N2fkw", 304.5, "   ", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N2lov", "  Muñoz  Kenia \u00A0", null, "Centro", "Centro"),
        e("-N2rsu", " \u00A0Zoila Uribe", "42254642309379425164", "Jaumave", "Jaumave"),
        e("-N2xwt", "LUIS  O'NEIL\u00A0SÁNCHEZ ", "67435897341155755320", "Benito Juárez", "Benito Juárez"),
        e("-N340s", "  Kenia\u0009Treviño\u00A0O'Neil ", "26131320721076057020", "Benito Juárez", "Benito Juárez"),
        e("-N3a4r", "José\u2003Xicoténcatl\u00A0Yáñez ", "#01-01-08624-5976649", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N3g8q", "\u00A0", "73975970482110557769", "Echeverría", "Echeverría"),
        e("-N3mcp", "del ángel\u0009muñiz\u0009juan-carlos", "50623743915685078848", "Zozaya", "Zozaya"),
        e("-N3sgo", "Ma. Guadalupe\u2003Peña Vázquez", "16449285235867527290", "Centro", "Centro"),
        e("-N3ykn", "\u00A0ANA MUÑIZ  RUVALCABA \u00A0", " 0101\u00A00862 4123 ", "Liberal", "Liberal"),
        e("-N44om", " Güemes Castillo \u00A0 Íñigo", "", "Zozaya", "Zozaya"),
        e("-N25n2", "Treviño \u00A0 Oscar  ", "", "Infonavit", "Infonavit"),
        e("-N2br1", "Kenia Judith Ruvalcaba Hdz", 12345L, "Echeverría", "Echeverría"),
        e("-N2hv0", "maría\u00A0xicoténcatl ", "22602225679474493794", "Echeverría", "Echeverría"),
        e("-N2nyz", "YÁÑEZ ÁLVAREZ OSCAR", null, "Infonavit", "Infonavit"),
        e("-N2u2y", " \u00A0hernandez\u3000kenia ", 12345L, "Altavista", "Altavista"),
        e("-N306x", "Ruvalcaba\u3000Íñigo", null, "Liberal", "Liberal"),
        e("-N36aw", "\u00A0 \u0009", "59958278351636072097", "Unidad Modelo", "Unidad Modelo"),
        e("-N3cev", "HERNÁNDEZ LÓPEZ ÉDER \u00A0", "", "Liberal", "Liberal"),
        e("-N3iiu", true, "43750720443919907309", "Benito Juárez", "Benito Juárez"),
        e("-N3omt", " \u00A0Lopez\u00A0Zoila \u00A0", null, "Unidad Modelo", "Unidad Modelo"),
        e("-N3uqs", "SIN NOMBRE", "76331088098522602680", "Framboyanes", "Framboyanes"),
        e("-N40ur", " úrsula alvarez \u00A0 hernández", "78092657755923375544", "Jaumave", "Jaumave"),
        e("-N46yq", " Llamas \u00A0 Chávez Pedro", null, "Pedro Sosa", "Pedro Sosa"),
        e("-N27x6", "Lopez\u2003Núñez \u00A0 Juan-Carlos", "57832017268210075080", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N2e15", "Ruvalcaba\u00A0Jorge\u0009", "63874536952437876921", "Mainero", "Mainero"),
        e("-N2k54", "\u00A0Judith \u00A0 Llamas\u0009", "44751815871794065396", "Teocaltiche", "Teocaltiche"),
        e("-N2q93", "  Zapata Espinoza \u00A0 Aarón\u00A0", "", "Tamatán", "Tamatán"),
        e("-N2wd2", "CHÁVEZ  PENA \u00A0 JOSÉ \u00A0", "28626097114719597793", "El Mirador", "El Mirador"),
        e("-N32h1", "\u0009Del Ángel Muñoz Ñeli", " 0101\u00A00862 4123 ", "Benito Juárez", "Benito Juárez"),
        e("-N38l0", "  García\u3000Castillo  Juan-Carlos\u0009", "76047500424076265971", "Pedro Sosa", "Pedro Sosa"),
        e("-N3eoz", "ESPINOZA\u2003LOPEZ JUAN", "86301715412212901122", "Tamatán", "Tamatán"),
        e("-N3ksy", "\u00A0", "15202379271385910878", "Infonavit", "Infonavit"),
        e("-N3qwx", "\u00A0ROSA XICOTÉNCATL\u0009", "", "Jaumave", "Jaumave"),
        e("-N3x0w", "\u0009Zoila\u0009Zuniga Yáñez ", "70046860076370288038", "Sierra Gorda", "Sierra Gorda"),
        e("-N434v", "\u00A0peña maría  ", "38977773073955212559", sinZona, "Sin zona"),
        e("-N498u", "Oscar Xicoténcatl Nunez", "#01-01-08624-4377826", "Las Flores", "Las Flores"),
        e("-N2a7a", "\u00A0maría \u00A0 muñiz  ", null, "Centro", "Centro"),
        e("-N2gb9", "Kenia Judith Ruvalcaba Hdz", "14886464274647217054", "Niños Héroes", "Niños Héroes"),
        e("-N2mf8", "IBÁÑEZ GÜEMES JORGE\u0009", " 0101\u00A00862 4123 ", "Centro", "Centro"),
        e("-N2sj7", "Becerra Chávez\u3000Óscar  ", 12345678901234567000.0, "Centro", "Centro"),
        e("-N2yn6", "\u00A0Güemes Hernandez Kenia  ", "09161524100196432715", "Framboyanes", "Framboyanes"),
        e("-N34r5", "YÁÑEZ\u0009ÚRSULA", 0L, "Echeverría", "Echeverría"),
        e("-N3av4", "úrsula\u0009salazar", "#01-01-08624-0505949", "Sierra Gorda", "Sierra Gorda"),
        e("-N3gz3", "Ma. Guadalupe\u2003Sánchez", "77575225536536589587", "Tamatán", "Tamatán"),
        e("-N3n32", "Úrsula \u00A0 Sánchez\u0009Uribe ", "04841519221054318424", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N3t71", "\u00A0Llamas\u0009Kenia \u00A0", "#01-01-08624-7249908", "Jaumave", "Jaumave"),
        e("-N3zb0", "\u0009LARA \u00A0 ÓSCAR  ", " 0101\u00A00862 4123 ", "Pedro Sosa", "Pedro Sosa"),
        e("-N45ez", 0L, "52756888035693528935", "Altavista", "Altavista"),
        e("-N26df", " \u00A0hernandez\u3000kenia ", 0L, "Zozaya", "Zozaya"),
        e("-N2che", "Del Ángel\u2003Oscar", "23810610152263892709", "Unidad Modelo", "Unidad Modelo"),
        e("-N2ild", "Aarón Nuñez \u00A0", "59622744059398866969", "Teocaltiche", "Teocaltiche"),
        e("-N2opc", "SIERRA\u00A0ZOILA ", "14064755293733881232", "Liberal", "Liberal"),
        e("-N2utb", "ÓSCAR IBÁÑEZ RUVALCABA\u0009", "01631368315546035485", "Adelitas", "Adelitas"),
        e("-N30xa", "Zapata \u00A0 Sánchez \u00A0 Zoila", "64547650206863459776", "Liberal", "Liberal"),
        e("-N3719", "\u00A0ROSA\u3000MUÑIZ\u2003VÁZQUEZ", "", "Centro", "Centro"),
        e("-N3d58", " O'NEIL ZAPATA\u00A0KENIA", "#01-01-08624-1829303", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N3j97", "\u0009Sierra\u00A0Yanez Oscar\u00A0", " 0101\u00A00862 4123 ", "Benito Juárez", "Benito Juárez"),
        e("-N3pd6", " \u00A0WONG  ÁLVAREZ\u3000JUDITH", "72190116262884213446", "Framboyanes", "Framboyanes"),
        e("-N3vh5", "RUVALCABA HERNANDEZ\u2003ÉDER ", "63556950090596117548", "Infonavit", "Infonavit"),
        e("-N41l4", "PENA JUDITH ", "", "Framboyanes", "Framboyanes"),
        e("-N47p3", "Salazar Llamas\u3000Aarón", "52199051543640591947", sinZona, "Sin zona"),
        e("-N28nj", "\u00A0ÁNGEL\u0009CASTILLO  DEL ÁNGEL", "03703586912286557435", "Framboyanes", "Framboyanes"),
        e("-N2eri", "María\u0009Uribe Nunez  ", null, "Adelitas", "Adelitas"),
        e("-N2kvh", "Ana Zúñiga Yanez", "29036806044404528419", "Las Flores", "Las Flores"),
        e("-N2qzg", 12345L, "98299979536287385111", "Unidad Modelo", "Unidad Modelo"),
        e("-N2x3f", " URIBE \u00A0 MA. GUADALUPE", "   ", "Pedro Sosa", "Pedro Sosa"),
        e("-N337e", "", "82533025870279944139", "Echeverría", "Echeverría"),
        e("-N39bd", 0L, "13439058456880805835", "Niños Héroes", "Niños Héroes"),
        e("-N3ffc", " \u00A0Juan-Carlos Güemes \u00A0", "#01-01-08624-4870060", "Centro", "Centro"),
        e("-N3ljb", "MA. GUADALUPE GÜEMES", "58976592605114335359", "Infonavit", "Infonavit"),
        e("-N3rna", "Del Ángel Ortiz\u3000Aarón", 0L, "Tamatán", "Tamatán"),
        e("-N3xr9", "\u00A0Ñeli Lara\u0009Treviño ", " 0101\u00A00862 4123 ", "Teocaltiche", "Teocaltiche"),
        e("-N43v8", "Álvarez Núñez Kenia ", 12345678901234567000.0, "Centro", "Centro"),
        e("-N49z7", " ZUNIGA ÚRSULA", " 0101\u00A00862 4123 ", "Centro", "Centro"),
        e("-N2axn", "\u00A0ROSA LARA\u00A0NUÑEZ\u00A0", "54941541701787979409", "Benito Juárez", "Benito Juárez"),
        e("-N2h1m", "Ñeli  Del Ángel  ", "52985453211444255066", "Ampliación Norte", "Ampliación Norte"),
        e("-N2n5l", "CHÁVEZ  DEL ÁNGEL\u00A0KENIA\u00A0", "   ", "Framboyanes", "Framboyanes"),
        e("-N2t9k", " \u00A0JUDITH \u00A0 CHÁVEZ NÚÑEZ", 12345L, "Teocaltiche", "Teocaltiche"),
        e("-N2zdj", true, null, "Sierra Gorda", "Sierra Gorda"),
        e("-N35hi", "Oscar\u00A0Nunez Ruvalcaba", "07462323220075830615", "Liberal", "Liberal"),
        e("-N3blh", " Muñiz de la Cruz\u0009Agustín \u00A0", " 0101\u00A00862 4123 ", "Infonavit", "Infonavit"),
        e("-N3hpg", "Alvarez Judith", "#01-01-08624-8536469", "Zozaya", "Zozaya"),
        e("-N3ntf", "\u00A0ana vázquez nunez  ", "#01-01-08624-5631797", "Infonavit", "Infonavit"),
        e("-N3txe", "Oscar\u2003Núñez", "26547795412806137971", "Tamatán", "Tamatán"),
        e("-N401d", "Hernandez\u2003Inés ", "   ", "Unidad Modelo", "Unidad Modelo"),
        e("-N465c", " \u00A0YÁÑEZ JORGE ", "33166431168419143063", "Zozaya", "Zozaya"),
        e("-N273s", "\u00A0maría \u00A0 muñiz  ", "75510111665990298265", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N2d7r", "Zapata Ñeli", "", sinZona, "Sin zona"),
        e("-N2jbq", "Núñez\u2003Sierra \u00A0 María ", "69363926574245438920", "Zozaya", "Zozaya"),
        e("-N2pfp", true, 12345L, sinZona, "Sin zona"),
        e("-N2vjo", "PEÑA  KENIA", "39598433946001308962", "Pedro Sosa", "Pedro Sosa"),
        e("-N31nn", " \u00A0MA. GUADALUPE\u3000XICOTÉNCATL\u0009", "#01-01-08624-3563432", "Infonavit", "Infonavit"),
        e("-N37rm", " DEL ÁNGEL\u2003MUÑOZ INÉS  ", null, "Centro", "Centro"),
        e("-N3dvl", "INÉS ORTIZ\u00A0IBÁÑEZ", "29322927831674375368", "Adelitas", "Adelitas"),
        e("-N3jzk", "Juan Xicoténcatl", null, "Tamatán", "Tamatán"),
        e("-N3q3j", "\u0009ÑELI\u0009PENA", "#01-01-08624-5054282", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N3w7i", "Xicoténcatl Ortiz\u3000José", "88371160651211342537", "Mainero", "Mainero"),
        e("-N42bh", "\u0009ÁLVAREZ ÓSCAR", "", "Sierra Gorda", "Sierra Gorda"),
        e("-N48fg", " Éder Álvarez ", "   ", "Centro", "Centro"),
        e("-N29dw", "Agustín Chávez\u0009Hernández ", "37444220779269914704", "Framboyanes", "Framboyanes"),
        e("-N2fhv", "LOPEZ\u3000SÁNCHEZ JOSÉ", "#01-01-08624-6915943", "Framboyanes", "Framboyanes"),
        e("-N2llu", "AGUSTÍN CHÁVEZ", "   ", "Jaumave", "Jaumave"),
        e("-N2rpt", "  Treviño Castillo Judith  ", "67519247492822884830", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2xts", "Ruvalcaba Aarón", "82721550133333800494", "Tamatán", "Tamatán"),
        e("-N33xr", "Úrsula Wong\u00A0Uribe", "", "Sierra Gorda", "Sierra Gorda"),
        e("-N3a1q", "\u00A0Aarón Ortiz", "   ", "Tamatán", "Tamatán"),
        e("-N3g5p", "  ZÚÑIGA WONG JUAN-CARLOS", "   ", sinZona, "Sin zona"),
        e("-N3m9o", " \u00A0ZUNIGA  ÑELI", "78546644303110466838", "Jaumave", "Jaumave"),
        e("-N3sdn", "   ", "#01-01-08624-3201469", "Niños Héroes", "Niños Héroes"),
        e("-N3yhm", "Núñez Zuniga Úrsula \u00A0", "", "Echeverría", "Echeverría"),
        e("-N44ll", "ñeli\u3000treviño del ángel ", "   ", "Altavista", "Altavista"),
        e("-N25k1", 12345L, "21165204184726032839", "Tamatán", "Tamatán"),
        e("-N2bo0", "güemes nuñez\u3000rosa", 0L, "Adelitas", "Adelitas"),
        e("-N2hrz", "Ángel Ortiz Espinoza", "38999968675432169934", sinZona, "Sin zona"),
        e("-N2nvy", "\u0009Íñigo\u00A0Salazar  ", "", "Adelitas", "Adelitas"),
        e("-N2tzx", "Álvarez\u2003Xicoténcatl\u0009Ana\u0009", "46471724851226307704", "Sierra Gorda", "Sierra Gorda"),
        e("-N303w", "Ruvalcaba Solís\u2003Oscar \u00A0", "98215046293501826839", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N367v", "Del Ángel  Óscar  ", "70578473940950951786", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3cbu", " Úrsula\u0009Sierra Yanez ", "#01-01-08624-4538997", "Liberal", "Liberal"),
        e("-N3ift", "\u00A0Ángel Ruvalcaba  ", "99252764550829057156", "Jaumave", "Jaumave"),
        e("-N3ojs", "Judith Álvarez Pena", 0L, "Jaumave", "Jaumave"),
        e("-N3unr", "sierra sánchez\u0009luis", "91120723999130806653", "Zozaya", "Zozaya"),
        e("-N40rq", "José\u0009Ibáñez Garza", " 0101\u00A00862 4123 ", "Centro", "Centro"),
        e("-N46vp", "Uribe Juan  ", "", "Centro", "Centro"),
        e("-N27u5", 0L, "80111134151303102813", "Altavista", "Altavista"),
        e("-N2dy4", "Pena Óscar\u00A0", "19831800791095861739", "Zozaya", "Zozaya"),
        e("-N2k23", "  Álvarez \u00A0 Úrsula\u0009", null, "Mainero", "Mainero"),
        e("-N2q62", " José Garza\u00A0", 12345L, "Adelitas", "Adelitas"),
        e("-N2wa1", "", " 0101\u00A00862 4123 ", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N32e0", "OSCAR \u00A0 GARZA \u00A0 O'NEIL", null, "Niños Héroes", "Niños Héroes"),
        e("-N38hz", "O'Neil\u3000Ibáñez  Pedro\u0009", "#01-01-08624-9559455", "Infonavit", "Infonavit"),
        e("-N3ely", "Pedro Sierra  Castillo", "12988273006609907952", "Adelitas", "Adelitas"),
        e("-N3kpx", "Zoila \u00A0 Zuniga\u0009", "83018672747551017161", "Sierra Gorda", "Sierra Gorda"),
        e("-N3qtw", "\u0009ÓSCAR SÁNCHEZ\u3000CHÁVEZ", null, "Benito Juárez", "Benito Juárez"),
        e("-N3wxv", " \u00A0YÁÑEZ JORGE ", "89095165218166598704", "Niños Héroes", "Niños Héroes"),
        e("-N431u", "  Ana Güemes\u3000Solís", "20627883704534697779", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N495t", "Agustín\u2003Ortiz ", null, "Centro", "Centro"),
        e("-N2a49", "Agüero\u2003Agüero Óscar", "65686748511136681036", "Benito Juárez", "Benito Juárez"),
        e("-N2g88", "PEDRO\u3000PEÑA  ", "20284296436978364819", "Adelitas", "Adelitas"),
        e("-N2mc7", "López\u0009Nuñez Agustín\u0009", "#01-01-08624-5052151", "Centro", "Centro"),
        e("-N2sg6", "ÁLVAREZ\u2003ÚRSULA", 12345L, "Echeverría", "Echeverría"),
        e("-N2yk5", "HERNÁNDEZ\u3000ALVAREZ\u0009LUIS", null, "Teocaltiche", "Teocaltiche"),
        e("-N34o4", "Zapata Ángel  ", 12345678901234567000.0, "Altavista", "Altavista"),
        e("-N3as3", "Álvarez\u0009Ñeli\u00A0", "#01-01-08624-5033313", "Adelitas", "Adelitas"),
        e("-N3gw2", "\u00A0Uribe  Jorge ", "95246838428431832418", "Pedro Sosa", "Pedro Sosa"),
        e("-N3n01", "Éder Llamas", "00421296178802450460", "Liberal", "Liberal"),
        e("-N3t40", "  Becerra Luis", "94620674366603085319", "El Mirador", "El Mirador"),
        e("-N3z7z", "Ángel \u00A0 Zuniga Garza", "", "Centro", "Centro"),
        e("-N45by", "Alvarez  García\u3000Zoila", "", "Pedro Sosa", "Pedro Sosa"),
        e("-N26ae", "Úrsula Pena", "#01-01-08624-2722000", "Ampliación Norte", "Ampliación Norte"),
        e("-N2ced", "  ÑELI\u0009RUVALCABA\u3000SIERRA", "#01-01-08624-0074130", "Benito Juárez", "Benito Juárez"),
        e("-N2iic", "ÓSCAR ZUNIGA TREVIÑO", "#01-01-08624-7019574", "Altavista", "Altavista"),
        e("-N2omb", "  Ma. Guadalupe Salazar  ", "#01-01-08624-2671007", "Centro", "Centro"),
        e("-N2uqa", "CHÁVEZ MARÍA", "71245523762924121307", "Tamatán", "Tamatán"),
        e("-N30u9", "  Sánchez\u2003Treviño Rosa", "53880654591640929551", "Altavista", "Altavista"),
        e("-N36y8", "NUÑEZ ÚRSULA", "#01-01-08624-1082283", "Tamatán", "Tamatán"),
        e("-N3d27", "  XICOTÉNCATL\u00A0LUIS", "94996335946926242683", "Jaumave", "Jaumave"),
        e("-N3j66", "LUIS\u3000PENA NUNEZ", "09445509925131286662", "Centro", "Centro"),
        e("-N3pa5", " JUAN-CARLOS ÁLVAREZ", 0L, "Benito Juárez", "Benito Juárez"),
        e("-N3ve4", " \u00A0Zuniga\u3000Becerra \u00A0 Úrsula", "79427699974758354043", "Jaumave", "Jaumave"),
        e("-N41i3", 304.5, "69751528033173257608", "Benito Juárez", "Benito Juárez"),
        e("-N47m2", "Juan-Carlos\u00A0Hernández", "93710644769145453478", "Echeverría", "Echeverría"),
        e("-N28ki", 304.5, null, "Unidad Modelo", "Unidad Modelo"),
        e("-N2eoh", " \u00A0María  Zúñiga Zuniga ", "77988221333380635930", "Adelitas", "Adelitas"),
        e("-N2ksg", "\u0009espinoza\u3000agüero\u3000inés\u00A0", "82061539621962614578", "Framboyanes", "Framboyanes"),
        e("-N2qwf", " \u00A0MARÍA YANEZ ", "97222835334251612905", "El Mirador", "El Mirador"),
        e("-N2x0e", "Rosa  Ortiz", "45081342168195357450", "Liberal", "Liberal"),
        e("-N334d", "LÓPEZ ORTIZ JORGE", "20952727067604053085", "Tamatán", "Tamatán"),
        e("-N398c", " Oscar  Nunez", "66198004135014609845", "Centro", "Centro"),
        e("-N3fcb", "Solís\u3000Pedro", "73187039388701353968", "Las Flores", "Las Flores"),
        e("-N3lga", "Lara\u3000Ñeli", 12345L, "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3rk9", "Zuniga\u0009Muñiz\u2003Rosa \u00A0", null, "Framboyanes", "Framboyanes"),
        e("-N3xo8", "  Ma. Guadalupe\u2003Ortiz\u2003Hernandez\u00A0", "98511821735541830648", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N43s7", 12345L, "60262885715585490954", "Sierra Gorda", "Sierra Gorda"),
        e("-N49w6", "LÓPEZ ORTIZ JORGE", "90917287967268515296", "Centro", "Centro"),
        e("-N2aum", 304.5, "", "Centro", "Centro"),
        e("-N2gyl", "ÚRSULA\u0009DEL ÁNGEL VÁZQUEZ", "", "Infonavit", "Infonavit"),
        e("-N2n2k", "TREVIÑO\u0009LOPEZ PEDRO", "", "Liberal", "Liberal"),
        e("-N2t6j", "\u0009Becerra José\u00A0", "#01-01-08624-7819536", "Zozaya", "Zozaya"),
        e("-N2zai", "Oscar Espinoza\u0009", "#01-01-08624-4136153", "Centro", "Centro"),
        e("-N35eh", "  AGUSTÍN \u00A0 SÁNCHEZ \u00A0 GÜEMES\u0009", "99244861902623787583", "Jaumave", "Jaumave"),
        e("-N3big", "\u00A0Inés \u00A0 Álvarez López ", " 0101\u00A00862 4123 ", "El Mirador", "El Mirador"),
        e("-N3hmf", "GÜEMES\u3000RUVALCABA\u3000MA. GUADALUPE  ", "73222241821737865834", "Pedro Sosa", "Pedro Sosa"),
        e("-N3nqe", "ángel llamas \u00A0", 12345L, "Centro", "Centro"),
        e("-N3tud", "NUNEZ AARÓN  ", "56553688390894396306", "Jaumave", "Jaumave"),
        e("-N3zyc", "Muñoz Úrsula", "29283665225900832153", "Centro", "Centro"),
        e("-N462b", "DEL ÁNGEL\u00A0ANA  ", "57325533649814399067", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N270r", "\u00A0Yanez\u00A0Ortiz \u00A0 Agustín", 0L, "Liberal", "Liberal"),
        e("-N2d4q", "Juan\u3000Espinoza", "07823943272812089470", "Mainero", "Mainero"),
        e("-N2j8p", "  ÉDER PEÑA\u3000ZÚÑIGA \u00A0", "   ", "El Mirador", "El Mirador"),
        e("-N2pco", "\u0009Ángel\u0009Alvarez \u00A0 Wong ", "#01-01-08624-9759207", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2vgn", "\u00A0agüero  inés", "", "Echeverría", "Echeverría"),
        e("-N31km", "JUAN-CARLOS SALAZAR  ", "", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N37ol", "\u00A0Aarón\u0009O'Neil  Becerra", "41463975378840238960", "Liberal", "Liberal"),
        e("-N3dsk", "\u00A0Espinoza\u00A0Ibáñez Úrsula", "32018568698992969903", "Centro", "Centro"),
        e("-N3jwj", "Zúñiga\u0009Ortiz Pedro \u00A0", 12345L, "Las Flores", "Las Flores"),
        e("-N3q0i", "\u00A0ÉDER LLAMAS  ", "20146621058445015709", "Pedro Sosa", "Pedro Sosa"),
        e("-N3w4h", "Del Ángel Ortiz Oscar", 12345L, "Benito Juárez", "Benito Juárez"),
        e("-N428g", " muñiz garcía rosa  ", "36548797998257728698", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N48cf", " \u00A0Pedro Nunez", "60004117826552252386", "Tamatán", "Tamatán"),
        e("-N29av", "XICOTÉNCATL PENA  ÉDER", "57891722937603121290", "Altavista", "Altavista"),
        e("-N2feu", "  Judith  Sierra  ", "45051331144881540720", "Unidad Modelo", "Unidad Modelo"),
        e("-N2lit", "ZAPATA LÓPEZ JUAN-CARLOS \u00A0", "91536881741595712792", "Benito Juárez", "Benito Juárez"),
        e("-N2rms", "\u0009RUVALCABA\u2003AARÓN  ", "17249784636761726064", "Tamatán", "Tamatán"),
        e("-N2xqr", "\u00A0BECERRA ÑELI", "   ", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N33uq", "Éder\u2003Xicoténcatl \u00A0", "25930803339852268196", sinZona, "Sin zona"),
        e("-N39yp", true, "19155905686363913437", "Zozaya", "Zozaya"),
        e("-N3g2o", " \u00A0Rosa Castillo Salazar\u0009", "50855298876338792342", "Niños Héroes", "Niños Héroes"),
        e("-N3m6n", "Kenia Judith Ruvalcaba Hdz", "63398752496790639193", "Jaumave", "Jaumave"),
        e("-N3sam", " O'Neil Éder", "#01-01-08624-8078765", "Adelitas", "Adelitas"),
        e("-N3yel", "zuniga\u3000jorge ", "72122894637545504598", "Zozaya", "Zozaya"),
        e("-N44ik", "\u00A0Oscar Zuniga\u00A0Lopez", "", "Echeverría", "Echeverría"),
        e("-N25h0", " MA. GUADALUPE ALVAREZ", "#01-01-08624-6594225", "Mainero", "Mainero"),
        e("-N2bkz", "  Ibáñez \u00A0 Agüero\u3000Juan-Carlos", 12345678901234567000.0, "Las Flores", "Las Flores"),
        e("-N2hoy", 0L, " 0101\u00A00862 4123 ", "Las Flores", "Las Flores"),
        e("-N2nsx", "Íñigo Álvarez \u00A0 Llamas", "56835206330721840394", "Pedro Sosa", "Pedro Sosa"),
        e("-N2tww", "José\u2003Xicoténcatl\u00A0Yáñez ", " 0101\u00A00862 4123 ", "Echeverría", "Echeverría"),
        e("-N300v", 12345L, " 0101\u00A00862 4123 ", "Centro", "Centro"),
        e("-N364u", "\u00A0zuniga\u2003aarón\u0009", "", sinZona, "Sin zona"),
        e("-N3c8t", " ORTIZ ORTIZ JORGE", "49214156121389615229", "Centro", "Centro"),
        e("-N3ics", " \u00A0Sánchez Treviño\u00A0Juan-Carlos", null, "Liberal", "Liberal"),
        e("-N3ogr", "José\u00A0Pena  ", "", "Echeverría", "Echeverría"),
        e("-N3ukq", "\u0009Jorge  Muñoz Lopez", null, "Adelitas", "Adelitas"),
        e("-N40op", "  ibáñez oscar", "79729476428928175541", "Centro", "Centro"),
        e("-N46so", "\u00A0Juan\u00A0Sierra \u00A0 O'Neil", "", "Liberal", "Liberal"),
        e("-N27r4", "  Sánchez Garza Kenia ", "", "Centro", "Centro"),
        e("-N2dv3", "Muñiz Zuniga Judith", "#01-01-08624-0673515", "Tamatán", "Tamatán"),
        e("-N2jz2", "NUNEZ\u3000PEDRO\u0009", "25315234160404927388", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N2q31", "", "48731263371789996572", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N2w70", true, "24255452777438848844", "Altavista", "Altavista"),
        e("-N32az", "\u0009Ruvalcaba Peña Pedro", "77523886118408407933", "Echeverría", "Echeverría"),
        e("-N38ey", "SIN NOMBRE", "#01-01-08624-6717593", "Las Flores", "Las Flores"),
        e("-N3eix", "sin nombre", "87631792411502290258", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3kmw", "de la Cruz Úrsula", "08868004844989539168", "Las Flores", "Las Flores"),
        e("-N3qqv", "pedro lópez", "#01-01-08624-1119871", "Centro", "Centro"),
        e("-N3wuu", " Óscar Salazar Pena", "22197187426066407194", "Infonavit", "Infonavit"),
        e("-N42yt", "Chávez\u2003Castillo \u00A0 Luis", "53533747299396521525", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N492s", " Espinoza\u3000Úrsula", "49673764795670929960", "Benito Juárez", "Benito Juárez"),
        e("-N2a18", "  Judith\u3000Lopez Espinoza", " 0101\u00A00862 4123 ", "Unidad Modelo", "Unidad Modelo"),
        e("-N2g57", "Óscar Muñoz", "93523996565970536379", "Centro", "Centro"),
        e("-N2m96", "\u00A0NUÑEZ ANA\u0009", "21056909719021262570", "Niños Héroes", "Niños Héroes"),
        e("-N2sd5", null, "71237758979551655624", "Mainero", "Mainero"),
        e("-N2yh4", "Hernández\u0009Del Ángel José", "37405032358011980916", "Pedro Sosa", "Pedro Sosa"),
        e("-N34l3", "ZOILA GÜEMES", "59793138270277036619", "Mainero", "Mainero"),
        e("-N3ap2", "  Nunez\u3000Becerra Luis  ", "45151530479943551783", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3gt1", " \u00A0ÉDER DEL ÁNGEL  ", "65260967160841350825", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N3mx0", 0L, "61208893750845331031", "Niños Héroes", "Niños Héroes"),
        e("-N3t0z", "Juan García\u00A0", " 0101\u00A00862 4123 ", "Centro", "Centro"),
        e("-N3z4y", "Kenia Judith Ruvalcaba Hdz", " 0101\u00A00862 4123 ", "Infonavit", "Infonavit"),
        e("-N458x", "ZOILA  GÜEMES ALVAREZ", "73445200806479415595", "Zozaya", "Zozaya"),
        e("-N267d", "ZÚÑIGA \u00A0 JOSÉ \u00A0", "38716542172570378781", "Teocaltiche", "Teocaltiche"),
        e("-N2cbc", "Juan\u00A0García \u00A0", "45256292076001564292", "Pedro Sosa", "Pedro Sosa"),
        e("-N2ifb", " Rosa Espinoza Zuniga\u0009", " 0101\u00A00862 4123 ", "Altavista", "Altavista"),
        e("-N2oja", "ROSA\u0009NUNEZ", "59124950987653409724", "Adelitas", "Adelitas"),
        e("-N2un9", " BECERRA  ÉDER  ", 0L, "Adelitas", "Adelitas"),
        e("-N30r8", "DE LA CRUZ\u3000NUÑEZ\u0009ÑELI\u0009", "77737061592264571217", "Centro", "Centro"),
        e("-N36v7", null, "", "Mainero", "Mainero"),
        e("-N3cz6", "  Juan \u00A0 Xicoténcatl\u0009", null, "Altavista", "Altavista"),
        e("-N3j35", "ma. guadalupe  chávez \u00A0", "   ", "Framboyanes", "Framboyanes"),
        e("-N3p74", " \u00A0kenia\u2003zuniga ruvalcaba\u00A0", "74770429778670989698", "Liberal", "Liberal"),
        e("-N3vb3", "\u0009YANEZ ZOILA", "93223213267657138906", "Framboyanes", "Framboyanes"),
        e("-N41f2", " LUIS GARCÍA", 12345L, "Centro", "Centro"),
        e("-N47j1", "Hernandez Muñoz Luis", 12345L, "Mariano Matamoros", "Mariano Matamoros"),
        e("-N28hh", "\u0009WONG\u3000AGÜERO\u2003ROSA  ", "", "Infonavit", "Infonavit"),
        e("-N2elg", "", "12414213071553713258", "Mainero", "Mainero"),
        e("-N2kpf", " Íñigo\u3000Yanez\u00A0", "78006076574304541044", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N2qte", "\u0009ÓSCAR SÁNCHEZ\u3000CHÁVEZ", "87010481991066856378", "Benito Juárez", "Benito Juárez"),
        e("-N2wxd", "  DEL ÁNGEL\u0009JUAN-CARLOS", "68829034963233664519", "Mainero", "Mainero"),
        e("-N331c", 304.5, 12345L, "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N395b", "\u0009Agustín Hernandez\u0009", null, "Mainero", "Mainero"),
        e("-N3f9a", "  PEÑA\u3000KENIA", 0L, "Centro", "Centro"),
        e("-N3ld9", " Zúñiga\u0009Nuñez\u00A0Inés \u00A0", "#01-01-08624-5114896", "Echeverría", "Echeverría"),
        e("-N3rh8", "Solís\u00A0Juan-Carlos\u0009", "#01-01-08624-0185360", "Tamatán", "Tamatán"),
        e("-N3xl7", "AARÓN\u00A0ÁLVAREZ  ", 0L, "Tamatán", "Tamatán"),
        e("-N43p6", "", "07213743741005456746", "Unidad Modelo", "Unidad Modelo"),
        e("-N49t5", "nuñez juan\u0009", "", "Mariano Matamoros", "Mariano Matamoros")
    )

    private fun esperadoGrande(): List<CarteraTodos.Renglon> = listOf(
        r(455, "-N27u5", "0", "Altavista · 80111134151303102813"),
        r(112, "-N40ag", "0", "Altavista"),
        r(378, "-N45ez", "0", "Altavista · 52756888035693528935"),
        r(265, "-N49bv", "0", "Ampliación Norte · #01-01-08624-8118421"),
        r(545, "-N2hoy", "0", "Las Flores · 0101 0862 4123"),
        r(398, "-N39bd", "0", "Niños Héroes · 13439058456880805835"),
        r(577, "-N3mx0", "0", "Niños Héroes · 61208893750845331031"),
        r(203, "-N2b3p", "12345", "Ampliación Norte · 12345"),
        r(548, "-N300v", "12345", "Centro · 0101 0862 4123"),
        r(123, "-N3qcm", "12345", "Centro · 57259024981110157635"),
        r(158, "-N38r2", "12345", "Fraccionamiento Las Palmas · 48946699354099785899"),
        r(504, "-N43s7", "12345", "Sierra Gorda · 60262885715585490954"),
        r(442, "-N25k1", "12345", "Tamatán · 21165204184726032839"),
        r(395, "-N2qzg", "12345", "Unidad Modelo · 98299979536287385111"),
        r(491, "-N41i3", "304.5", "Benito Juárez · 69751528033173257608"),
        r(506, "-N2aum", "304.5", "Centro"),
        r(599, "-N331c", "304.5", "Fraccionamiento Las Palmas · 12345"),
        r(211, "-N3nzh", "304.5", "Framboyanes · 28494258407963268280"),
        r(310, "-N3boi", "304.5", "Pedro Sosa · 12345678901234567000"),
        r(493, "-N28ki", "304.5", "Unidad Modelo"),
        r(330, "-N2fkw", "304.5", "Valle de Aguayo"),
        r(206, "-N2tfm", "Aarón Agüero", "Echeverría · 44030808898368055229"),
        r(43, "-N30g0", "Aarón Alvarez", "Las Flores · #01-01-08624-6971210"),
        r(604, "-N3xl7", "AARÓN ÁLVAREZ", "Tamatán · 0"),
        r(12, "-N46hg", "AARÓN IBÁÑEZ", "Sierra Gorda"),
        r(181, "-N2uzd", "AARÓN MUÑOZ YANEZ", "Teocaltiche"),
        r(50, "-N477t", "AARÓN MUÑOZ YANEZ", "Unidad Modelo · 76971447853153583038"),
        r(381, "-N2ild", "Aarón Nuñez", "Teocaltiche · 59622744059398866969"),
        r(524, "-N37ol", "Aarón O'Neil Becerra", "Liberal · 41463975378840238960"),
        r(436, "-N3a1q", "Aarón Ortiz", "Tamatán"),
        r(29, "-N2s1x", "Aarón Salazar", "Ampliación Norte · 58521950580163007929"),
        r(46, "-N3irx", "Aarón Salazar", "Mariano Matamoros · 88636030116054977574"),
        r(145, "-N36gy", "AARÓN ZUNIGA", "Centro · 14964928525583530481"),
        r(69, "-N3508", "aarón zuniga o'neil", "Benito Juárez · 69148793963472462374"),
        r(468, "-N2a49", "Agüero Agüero Óscar", "Benito Juárez · 65686748511136681036"),
        r(286, "-N3jc8", "agüero de la cruz kenia", "Álvaro Obregón · 90273301264516528190"),
        r(522, "-N2vgn", "agüero inés", "Echeverría"),
        r(13, "-N27fw", "AGÜERO JOSÉ", "Liberal · 54415307850996786607"),
        r(21, "-N3kbo", "Agüero Juan", "Álvaro Obregón · 73004268271981592270"),
        r(249, "-N3opu", "agüero lopez juan-carlos", "Ampliación Norte"),
        r(37, "-N44xp", "Agüero Ñeli", "Ampliación Norte · 37284107176993370028"),
        r(213, "-N407f", "agustín alvarez", "Ampliación Norte · 05926810086894141371"),
        r(220, "-N31tp", "AGUSTÍN BECERRA RUVALCABA", "Mainero · 98084217247620074105"),
        r(432, "-N2llu", "AGUSTÍN CHÁVEZ", "Jaumave"),
        r(430, "-N29dw", "Agustín Chávez Hernández", "Framboyanes · 37444220779269914704"),
        r(327, "-N42ei", "Agustín de la Cruz", "Teocaltiche · 79553269119940559427"),
        r(600, "-N395b", "Agustín Hernandez", "Mainero"),
        r(146, "-N3ckx", "Agustín Hernández", "Álvaro Obregón · 86416273835144200409"),
        r(226, "-N42hj", "Agustín Hernández", "Jaumave · 12345"),
        r(176, "-N45l1", "Agustín Ortiz", "Álvaro Obregón · 12312530675389832771"),
        r(467, "-N495t", "Agustín Ortiz", "Centro"),
        r(511, "-N35eh", "AGUSTÍN SÁNCHEZ GÜEMES", "Jaumave · 99244861902623787583"),
        r(84, "-N3jia", "Agustín Uribe Ibáñez", "Sierra Gorda"),
        r(263, "-N3x3x", "Agustín Zapata Ruvalcaba", "Sierra Gorda · 12345"),
        r(159, "-N3ev1", "AGUSTÍN ZÚÑIGA NUNEZ", "Framboyanes · #01-01-08624-9318101"),
        r(305, "-N2h4n", "alvarez aarón", "Mariano Matamoros · 90175559142610681851"),
        r(58, "-N3ey2", "Álvarez Agüero Zoila", "Zozaya"),
        r(479, "-N45by", "Alvarez García Zoila", "Pedro Sosa"),
        r(197, "-N3fle", "ÁLVAREZ JOSÉ", "Niños Héroes · 37203660872179229102"),
        r(292, "-N2euj", "ALVAREZ JUAN", "Pedro Sosa · 0101 0862 4123"),
        r(290, "-N47s4", "ÁLVAREZ JUAN", "Unidad Modelo"),
        r(412, "-N3hpg", "Alvarez Judith", "Zozaya · #01-01-08624-8536469"),
        r(99, "-N3y0c", "Alvarez Llamas Aarón", "Centro · 0101 0862 4123"),
        r(23, "-N3wjm", "Alvarez Muñiz Ñeli", "Centro · #01-01-08624-8711706"),
        r(93, "-N2xci", "Alvarez Muñiz Ñeli", "Liberal · 70029315334970452670"),
        r(403, "-N43v8", "Álvarez Núñez Kenia", "Centro · 12345678901234567000"),
        r(474, "-N3as3", "Álvarez Ñeli", "Adelitas · #01-01-08624-5033313"),
        r(45, "-N3cny", "ÁLVAREZ ÓSCAR", "Álvaro Obregón"),
        r(428, "-N42bh", "ÁLVAREZ ÓSCAR", "Sierra Gorda"),
        r(91, "-N2l4k", "Álvarez Peña Óscar", "Fraccionamiento Las Palmas"),
        r(457, "-N2k23", "Álvarez Úrsula", "Mainero"),
        r(252, "-N471r", "ÁLVAREZ ÚRSULA", "Altavista"),
        r(471, "-N2sg6", "ÁLVAREZ ÚRSULA", "Echeverría · 12345"),
        r(289, "-N41o5", "ÁLVAREZ ÚRSULA", "Unidad Modelo · 48402449776310807539"),
        r(446, "-N2tzx", "Álvarez Xicoténcatl Ana", "Sierra Gorda · 46471724851226307704"),
        r(288, "-N3vk6", "Ana Garza", "Centro · 43773457463075569620"),
        r(466, "-N431u", "Ana Güemes Solís", "Fraccionamiento Las Palmas · 20627883704534697779"),
        r(117, "-N2pos", "ana lara", "Centro · #01-01-08624-7224475"),
        r(339, "-N3ykn", "ANA MUÑIZ RUVALCABA", "Liberal · 0101 0862 4123"),
        r(295, "-N2x6g", "ANA NÚÑEZ WONG", "Infonavit · #01-01-08624-7815074"),
        r(142, "-N2o51", "Ana Solís García", "Ampliación Norte · 36390390706828617466"),
        r(413, "-N3ntf", "ana vázquez nunez", "Infonavit · #01-01-08624-5631797"),
        r(394, "-N2kvh", "Ana Zúñiga Yanez", "Las Flores · 29036806044404528419"),
        r(521, "-N2pco", "Ángel Alvarez Wong", "Álvaro Obregón · #01-01-08624-9759207"),
        r(392, "-N28nj", "ÁNGEL CASTILLO DEL ÁNGEL", "Framboyanes · 03703586912286557435"),
        r(230, "-N2lrw", "Ángel Ibáñez", "Sierra Gorda · 34262744712558313617"),
        r(514, "-N3nqe", "ángel llamas", "Centro · 12345"),
        r(107, "-N35ql", "ángel lopez", "Jaumave"),
        r(324, "-N3k2l", "ÁNGEL MUÑOZ", "Altavista · 22381106821604213919"),
        r(10, "-N3u9i", "ÁNGEL MUÑOZ", "Pedro Sosa · 32601782573405751794"),
        r(444, "-N2hrz", "Ángel Ortiz Espinoza", "Sin zona · 38999968675432169934"),
        r(450, "-N3ift", "Ángel Ruvalcaba", "Jaumave · 99252764550829057156"),
        r(298, "-N3fid", "Ángel Solís", "Adelitas · 12345"),
        r(478, "-N3z7z", "Ángel Zuniga Garza", "Centro"),
        r(370, "-N2sj7", "Becerra Chávez Óscar", "Centro · 12345678901234567000"),
        r(585, "-N2un9", "BECERRA ÉDER", "Adelitas · 0"),
        r(509, "-N2t6j", "Becerra José", "Zozaya · #01-01-08624-7819536"),
        r(48, "-N3uzv", "Becerra Llamas Judith", "Centro · #01-01-08624-3410790"),
        r(477, "-N3t40", "Becerra Luis", "El Mirador · 94620674366603085319"),
        r(535, "-N2xqr", "BECERRA ÑELI", "Mariano Matamoros"),
        r(98, "-N3rwd", "becerra yanez ñeli", "Sin zona"),
        r(287, "-N3pg7", "Chávez Castillo Luis", "Álvaro Obregón · 79111722450949525006"),
        r(567, "-N42yt", "Chávez Castillo Luis", "Valle de Aguayo · 53533747299396521525"),
        r(407, "-N2n5l", "CHÁVEZ DEL ÁNGEL KENIA", "Framboyanes"),
        r(484, "-N2uqa", "CHÁVEZ MARÍA", "Tamatán · 71245523762924121307"),
        r(169, "-N2yt8", "Chávez Pedro", "Teocaltiche · #01-01-08624-9501601"),
        r(358, "-N2wd2", "CHÁVEZ PENA JOSÉ", "El Mirador · 28626097114719597793"),
        r(141, "-N2i12", "DE LA CRUZ BECERRA ÁNGEL", "Infonavit · 34760034227144653275"),
        r(231, "-N2rvv", "DE LA CRUZ BECERRA ÁNGEL", "Unidad Modelo"),
        r(303, "-N4a28", "de la Cruz Del Ángel Jorge", "Centro · #01-01-08624-5522045"),
        r(586, "-N30r8", "DE LA CRUZ NUÑEZ ÑELI", "Centro · 77737061592264571217"),
        r(564, "-N3kmw", "de la Cruz Úrsula", "Las Flores · 08868004844989539168"),
        r(238, "-N3yno", "de la cruz vázquez éder", "Álvaro Obregón · 29745756158262215677"),
        r(171, "-N3b16", "Del Ángel Agustín", "El Mirador · #01-01-08624-7757629"),
        r(63, "-N49hx", "del ángel alvarez ñeli", "Adelitas · 88352949324614822754"),
        r(517, "-N462b", "DEL ÁNGEL ANA", "Fraccionamiento Las Palmas · 57325533649814399067"),
        r(229, "-N2fnx", "del ángel éder", "Sin zona · 06661173050647119290"),
        r(55, "-N2wm5", "DEL ÁNGEL GARZA AARÓN", "Centro"),
        r(257, "-N2wg3", "DEL ÁNGEL GARZA AARÓN", "Sin zona · 0"),
        r(87, "-N41u7", "Del Ángel José", "Infonavit"),
        r(162, "-N3x6y", "DEL ÁNGEL JUAN-CARLOS", "Centro · 93378751902576585977"),
        r(598, "-N2wxd", "DEL ÁNGEL JUAN-CARLOS", "Mainero · 68829034963233664519"),
        r(34, "-N3mls", "del ángel maría", "Mariano Matamoros · 49132023044252024583"),
        r(234, "-N3a7s", "del ángel muñiz juan-carlos", "Adelitas"),
        r(337, "-N3mcp", "del ángel muñiz juan-carlos", "Zozaya · 50623743915685078848"),
        r(423, "-N37rm", "DEL ÁNGEL MUÑOZ INÉS", "Centro"),
        r(359, "-N32h1", "Del Ángel Muñoz Ñeli", "Benito Juárez · 0101 0862 4123"),
        r(401, "-N3rna", "Del Ángel Ortiz Aarón", "Tamatán · 0"),
        r(227, "-N48li", "Del Ángel Ortiz Jorge", "Teocaltiche"),
        r(528, "-N3w4h", "Del Ángel Ortiz Oscar", "Benito Juárez · 12345"),
        r(165, "-N2adc", "Del Ángel Oscar", "Centro · 16084375299564416157"),
        r(380, "-N2che", "Del Ángel Oscar", "Unidad Modelo · 23810610152263892709"),
        r(448, "-N367v", "Del Ángel Óscar", "Álvaro Obregón · 70578473940950951786"),
        r(429, "-N48fg", "Éder Álvarez", "Centro"),
        r(223, "-N3k5m", "Éder de la Cruz Treviño", "Jaumave · 12345678901234567000"),
        r(192, "-N2l1j", "Éder de la Cruz Treviño", "Tamatán · 00441037485244952997"),
        r(576, "-N3gt1", "ÉDER DEL ÁNGEL", "Fraccionamiento Las Palmas · 65260967160841350825"),
        r(212, "-N3u3g", "ÉDER GARZA", "Echeverría · 09812422149795703040"),
        r(42, "-N2uc1", "ÉDER HERNANDEZ GARCÍA", "El Mirador · 12345"),
        r(8, "-N3i1k", "ÉDER HERNANDEZ GARCÍA", "Unidad Modelo · 0"),
        r(476, "-N3n01", "Éder Llamas", "Liberal · 00421296178802450460"),
        r(527, "-N3q0i", "ÉDER LLAMAS", "Pedro Sosa · 20146621058445015709"),
        r(140, "-N2bx3", "éder lópez espinoza", "Sin zona"),
        r(248, "-N3ilv", "Éder Peña", "Infonavit"),
        r(520, "-N2j8p", "ÉDER PEÑA ZÚÑIGA", "El Mirador"),
        r(536, "-N33uq", "Éder Xicoténcatl", "Sin zona · 25930803339852268196"),
        r(191, "-N2exk", "ESPINOZA AGÜERO ÁNGEL", "Tamatán · 12399674929914836037"),
        r(495, "-N2ksg", "espinoza agüero inés", "Framboyanes · 82061539621962614578"),
        r(525, "-N3dsk", "Espinoza Ibáñez Úrsula", "Centro · 32018568698992969903"),
        r(0, "-N255s", "ESPINOZA LOPEZ JUAN", "Echeverría · 22838143017721880069"),
        r(32, "-N3adu", "ESPINOZA LOPEZ JUAN", "Mainero · 08226232070835606714"),
        r(22, "-N3qfn", "ESPINOZA LOPEZ JUAN", "Pedro Sosa"),
        r(361, "-N3eoz", "ESPINOZA LOPEZ JUAN", "Tamatán · 86301715412212901122"),
        r(198, "-N3lpd", "Espinoza Ma. Guadalupe", "Pedro Sosa · 34519471538657522772"),
        r(182, "-N313c", "espinoza peña jorge", "Las Flores · 36329203811779797190"),
        r(568, "-N492s", "Espinoza Úrsula", "Benito Juárez · 49673764795670929960"),
        r(299, "-N3lmc", "false", "Tamatán · 0101 0862 4123"),
        r(360, "-N38l0", "García Castillo Juan-Carlos", "Pedro Sosa · 76047500424076265971"),
        r(297, "-N39ee", "GARCÍA GÜEMES ROSA", "Jaumave · 28705536843812255675"),
        r(155, "-N2qf5", "García Óscar", "Centro · 95773730471752648167"),
        r(39, "-N2c04", "Garza José", "Adelitas"),
        r(86, "-N3vq8", "GARZA LLAMAS JUDITH", "Unidad Modelo · 12345"),
        r(150, "-N410t", "Garza Muñoz Juan-Carlos", "Las Flores · #01-01-08624-7753770"),
        r(258, "-N32k2", "Güemes Agüero José", "Mainero · 68337489610072710942"),
        r(184, "-N3dba", "Güemes Agüero Luis", "Adelitas · 49165639169595002754"),
        r(340, "-N44om", "Güemes Castillo Íñigo", "Zozaya"),
        r(371, "-N2yn6", "Güemes Hernandez Kenia", "Framboyanes · 09161524100196432715"),
        r(443, "-N2bo0", "güemes nuñez rosa", "Adelitas · 0"),
        r(127, "-N29mz", "Güemes Peña Pedro", "Framboyanes"),
        r(513, "-N3hmf", "GÜEMES RUVALCABA MA. GUADALUPE", "Pedro Sosa · 73222241821737865834"),
        r(147, "-N3iow", "Güemes Sánchez Pedro", "Fraccionamiento Las Palmas · 42087448183845585657"),
        r(116, "-N2jkt", "GÜEMES SIERRA ÑELI", "Liberal · 03603601541557254578"),
        r(64, "-N2agd", "HERNÁNDEZ ALVAREZ LUIS", "Ampliación Norte"),
        r(216, "-N2ddt", "HERNÁNDEZ ALVAREZ LUIS", "El Mirador · 70563605546107930903"),
        r(472, "-N2yk5", "HERNÁNDEZ ALVAREZ LUIS", "Teocaltiche"),
        r(188, "-N41r6", "HERNANDEZ ANA", "Unidad Modelo"),
        r(573, "-N2yh4", "Hernández Del Ángel José", "Pedro Sosa · 37405032358011980916"),
        r(85, "-N3pm9", "HERNÁNDEZ ÉDER", "Benito Juárez"),
        r(11, "-N40dh", "HERNÁNDEZ ÉDER", "Centro · 25147279663048263662"),
        r(185, "-N3jf9", "Hernandez Inés", "Jaumave · 80141852886546494482"),
        r(415, "-N401d", "Hernandez Inés", "Unidad Modelo"),
        r(345, "-N2u2y", "hernandez kenia", "Altavista · 12345"),
        r(379, "-N26df", "hernandez kenia", "Zozaya · 0"),
        r(348, "-N3cev", "HERNÁNDEZ LÓPEZ ÉDER", "Liberal"),
        r(593, "-N47j1", "Hernandez Muñoz Luis", "Mariano Matamoros · 12345"),
        r(33, "-N3ght", "Hernandez Nunez Juan-Carlos", "Tamatán"),
        r(217, "-N2jhs", "Hernandez Pedro", "Las Flores · 19478750766975969331"),
        r(247, "-N3chw", "HERNANDEZ PEDRO", "Centro"),
        r(30, "-N2y5w", "HERNANDEZ TREVIÑO ZOILA", "Centro · #01-01-08624-2352166"),
        r(151, "-N474s", "HERNANDEZ XICOTÉNCATL ÑELI", "Ampliación Norte · 88332632719596123183"),
        r(544, "-N2bkz", "Ibáñez Agüero Juan-Carlos", "Las Flores · 12345678901234567000"),
        r(369, "-N2mf8", "IBÁÑEZ GÜEMES JORGE", "Centro · 0101 0862 4123"),
        r(143, "-N2u90", "Ibáñez Luis", "Álvaro Obregón · #01-01-08624-4859522"),
        r(554, "-N40op", "ibáñez oscar", "Centro · 79729476428928175541"),
        r(250, "-N3utt", "ibáñez úrsula", "Tamatán · 41997725570535441765"),
        r(214, "-N46be", "IBÁÑEZ XICOTÉNCATL PEDRO", "Mainero · 74283534590384674960"),
        r(512, "-N3big", "Inés Álvarez López", "El Mirador · 0101 0862 4123"),
        r(167, "-N2mla", "INÉS DE LA CRUZ MUÑOZ", "Valle de Aguayo · 12345678901234567000"),
        r(179, "-N2irf", "Inés Lopez Nuñez", "Valle de Aguayo · 0"),
        r(424, "-N3dvl", "INÉS ORTIZ IBÁÑEZ", "Adelitas · 29322927831674375368"),
        r(19, "-N383q", "Inés Sierra Lara", "Framboyanes · 95287922487952099567"),
        r(9, "-N3o5j", "INÉS SOLÍS", "Centro · 12345678901234567000"),
        r(65, "-N2gkc", "Inés Zapata", "Las Flores · 92651649766269257686"),
        r(194, "-N2x9h", "Íñigo Álvarez Llamas", "Centro · 34180264991240056406"),
        r(546, "-N2nsx", "Íñigo Álvarez Llamas", "Pedro Sosa · 56835206330721840394"),
        r(200, "-N3xxb", "ÍÑIGO LLAMAS NÚÑEZ", "Niños Héroes · 75255249456272754240"),
        r(260, "-N3es0", "ÍÑIGO MUÑIZ HERNÁNDEZ", "Pedro Sosa · 0101 0862 4123"),
        r(445, "-N2nvy", "Íñigo Salazar", "Adelitas"),
        r(596, "-N2kpf", "Íñigo Yanez", "Valle de Aguayo · 78006076574304541044"),
        r(2, "-N2hdq", "Íñigo Yanez García", "Pedro Sosa · 39820962835327716302"),
        r(144, "-N30cz", "Íñigo Yanez García", "Unidad Modelo · 12907928374048420946"),
        r(553, "-N3ukq", "Jorge Muñoz Lopez", "Adelitas"),
        r(294, "-N2r2h", "JORGE NUÑEZ YÁÑEZ", "Centro · 09585970584344565060"),
        r(321, "-N31qo", "Jorge Ortiz Zapata", "Sierra Gorda · 16960736916231208861"),
        r(68, "-N2yw9", "JORGE SIERRA", "El Mirador · 25924685363006731324"),
        r(224, "-N3q9l", "JORGE VÁZQUEZ ESPINOZA", "Jaumave · 80623185770204994551"),
        r(261, "-N3kvz", "Jorge Yanez", "Álvaro Obregón"),
        r(157, "-N32n3", "Jorge Yanez", "El Mirador · 71209279751580912911"),
        r(128, "-N2fqy", "JORGE ZAPATA GARZA", "Niños Héroes · 22269873453192281371"),
        r(40, "-N2i43", "José Agüero Muñoz", "Tamatán · 97206023831107828576"),
        r(170, "-N34x7", "José de la Cruz", "Echeverría"),
        r(51, "-N2869", "José de la Cruz", "Pedro Sosa"),
        r(458, "-N2q62", "José Garza", "Adelitas · 12345"),
        r(276, "-N3ze1", "José Garza Alvarez", "Sin zona · 12722795033211858619"),
        r(453, "-N40rq", "José Ibáñez Garza", "Centro · 0101 0862 4123"),
        r(315, "-N468d", "josé nunez", "Sierra Gorda · 82044418352115978444"),
        r(552, "-N3ogr", "José Pena", "Echeverría"),
        r(105, "-N2tin", "JOSÉ SÁNCHEZ BECERRA", "Adelitas · 83464217797920182349"),
        r(283, "-N310b", "JOSÉ SÁNCHEZ BECERRA", "Centro"),
        r(202, "-N4a59", "José Xicoténcatl Muñiz", "Framboyanes · 16143532294890773523"),
        r(278, "-N26gg", "José Xicoténcatl Yáñez", "Adelitas"),
        r(547, "-N2tww", "José Xicoténcatl Yáñez", "Echeverría · 0101 0862 4123"),
        r(335, "-N3a4r", "José Xicoténcatl Yáñez", "Valle de Aguayo · #01-01-08624-5976649"),
        r(175, "-N3zh2", "José Zapata", "Tamatán · 12345678901234567000"),
        r(285, "-N3d89", "Juan Del Ángel", "Mainero · #01-01-08624-4073081"),
        r(519, "-N2d4q", "Juan Espinoza", "Mainero · 07823943272812089470"),
        r(578, "-N3t0z", "Juan García", "Centro · 0101 0862 4123"),
        r(582, "-N2cbc", "Juan García", "Pedro Sosa · 45256292076001564292"),
        r(279, "-N2ckf", "JUAN LLAMAS ESPINOZA", "Sin zona · #01-01-08624-7720327"),
        r(79, "-N2oyf", "Juan Lopez Hernández", "Adelitas"),
        r(326, "-N3waj", "Juan O'Neil", "Zozaya · 95553517191781226553"),
        r(555, "-N46so", "Juan Sierra O'Neil", "Liberal"),
        r(17, "-N2vvs", "Juan Uribe Yáñez", "Altavista · 87013472107702556909"),
        r(164, "-N49ew", "JUAN WONG DE LA CRUZ", "Sin zona"),
        r(588, "-N3cz6", "Juan Xicoténcatl", "Altavista"),
        r(425, "-N3jzk", "Juan Xicoténcatl", "Tamatán"),
        r(489, "-N3pa5", "JUAN-CARLOS ÁLVAREZ", "Benito Juárez · 0"),
        r(267, "-N2gea", "JUAN-CARLOS GARCÍA NUNEZ", "Centro · 0101 0862 4123"),
        r(399, "-N3ffc", "Juan-Carlos Güemes", "Centro · #01-01-08624-4870060"),
        r(492, "-N47m2", "Juan-Carlos Hernández", "Echeverría · 93710644769145453478"),
        r(82, "-N37ac", "JUAN-CARLOS LLAMAS HERNÁNDEZ", "Fraccionamiento Las Palmas"),
        r(523, "-N31km", "JUAN-CARLOS SALAZAR", "Álvaro Obregón"),
        r(245, "-N309y", "juan-carlos sánchez", "Centro"),
        r(156, "-N2wj4", "Judith Álvarez Pena", "Centro · 38157407055384570705"),
        r(451, "-N3ojs", "Judith Álvarez Pena", "Jaumave · 0"),
        r(408, "-N2t9k", "JUDITH CHÁVEZ NÚÑEZ", "Teocaltiche · 12345"),
        r(356, "-N2k54", "Judith Llamas", "Teocaltiche · 44751815871794065396"),
        r(81, "-N316d", "JUDITH LLAMAS", "Infonavit · 10800200805045945224"),
        r(26, "-N29q0", "Judith Lopez Espinoza", "Pedro Sosa · 98945034766656782559"),
        r(569, "-N2a18", "Judith Lopez Espinoza", "Unidad Modelo · 0101 0862 4123"),
        r(312, "-N3nwg", "Judith Peña", "Ampliación Norte · #01-01-08624-1602285"),
        r(532, "-N2feu", "Judith Sierra", "Unidad Modelo · 45051331144881540720"),
        r(121, "-N3e4o", "JUDITH XICOTÉNCATL NUNEZ", "Centro"),
        r(75, "-N45o2", "JUDITH ZÚÑIGA LLAMAS", "Mainero"),
        r(293, "-N2kyi", "kenia espinoza", "El Mirador · 38605580437284765300"),
        r(342, "-N2br1", "Kenia Judith Ruvalcaba Hdz", "Echeverría · 12345"),
        r(225, "-N3wdk", "Kenia Judith Ruvalcaba Hdz", "Framboyanes · 08178006570497957628"),
        r(579, "-N3z4y", "Kenia Judith Ruvalcaba Hdz", "Infonavit · 0101 0862 4123"),
        r(539, "-N3m6n", "Kenia Judith Ruvalcaba Hdz", "Jaumave · 63398752496790639193"),
        r(368, "-N2gb9", "Kenia Judith Ruvalcaba Hdz", "Niños Héroes · 14886464274647217054"),
        r(334, "-N340s", "Kenia Treviño O'Neil", "Benito Juárez · 26131320721076057020"),
        r(178, "-N2cng", "KENIA VÁZQUEZ", "Tamatán · 25928310759642304879"),
        r(122, "-N3k8n", "KENIA ZUNIGA", "Valle de Aguayo · 99631152520941666953"),
        r(590, "-N3p74", "kenia zuniga ruvalcaba", "Liberal · 74770429778670989698"),
        r(47, "-N3ovw", "Lara Judith", "Jaumave · 20049435650928630044"),
        r(259, "-N38o1", "Lara Luis", "Tamatán · 62798733417620945404"),
        r(137, "-N3yqp", "LARA NUNEZ JUDITH", "Adelitas · 99930606491356042121"),
        r(272, "-N3ay5", "LARA NUNEZ JUDITH", "Benito Juárez · 43945005999608326525"),
        r(501, "-N3lga", "Lara Ñeli", "Álvaro Obregón · 12345"),
        r(377, "-N3zb0", "LARA ÓSCAR", "Pedro Sosa · 0101 0862 4123"),
        r(353, "-N46yq", "Llamas Chávez Pedro", "Pedro Sosa"),
        r(376, "-N3t71", "Llamas Kenia", "Jaumave · #01-01-08624-7249908"),
        r(27, "-N2ftz", "Llamas Nuñez Ma. Guadalupe", "Zozaya · 12345"),
        r(195, "-N33dg", "Llamas Yáñez Juan-Carlos", "Unidad Modelo · 12345678901234567000"),
        r(221, "-N37xo", "Llamas Zoila", "Echeverría"),
        r(239, "-N44rn", "Lopez Aarón", "Tamatán · 46230977819612504384"),
        r(218, "-N2plr", "López Nuñez Agustín", "Altavista · 12345"),
        r(470, "-N2mc7", "López Nuñez Agustín", "Centro · #01-01-08624-5052151"),
        r(354, "-N27x6", "Lopez Núñez Juan-Carlos", "Valle de Aguayo · 57832017268210075080"),
        r(505, "-N49w6", "LÓPEZ ORTIZ JORGE", "Centro · 90917287967268515296"),
        r(498, "-N334d", "LÓPEZ ORTIZ JORGE", "Tamatán · 20952727067604053085"),
        r(96, "-N3fof", "Lopez Óscar", "Valle de Aguayo · 83131296403148213289"),
        r(291, "-N28qk", "Lopez Rosa", "Centro · 16377678162041336335"),
        r(431, "-N2fhv", "LOPEZ SÁNCHEZ JOSÉ", "Framboyanes · #01-01-08624-6915943"),
        r(350, "-N3omt", "Lopez Zoila", "Unidad Modelo"),
        r(76, "-N26mi", "Luis Agüero", "Pedro Sosa · 20425989142014475736"),
        r(592, "-N41f2", "LUIS GARCÍA", "Centro · 12345"),
        r(131, "-N2y2v", "Luis Muñiz Zúñiga", "Centro · 12345678901234567000"),
        r(56, "-N32q4", "LUIS MUÑOZ SALAZAR", "Niños Héroes · 82677443987262561243"),
        r(6, "-N35tm", "LUIS MUÑOZ SALAZAR", "Pedro Sosa · #01-01-08624-1938353"),
        r(333, "-N2xwt", "LUIS O'NEIL SÁNCHEZ", "Benito Juárez · 67435897341155755320"),
        r(488, "-N3j66", "LUIS PENA NUNEZ", "Centro · 09445509925131286662"),
        r(242, "-N2hy1", "Luis Peña", "Álvaro Obregón · 0"),
        r(543, "-N25h0", "MA. GUADALUPE ALVAREZ", "Mainero · #01-01-08624-6594225"),
        r(589, "-N3j35", "ma. guadalupe chávez", "Framboyanes"),
        r(207, "-N2zjl", "Ma. Guadalupe Del Ángel Muñoz", "Centro · 49799887918536641383"),
        r(66, "-N2mob", "Ma. Guadalupe Garza Xicoténcatl", "Tamatán · 51378053583616392282"),
        r(400, "-N3ljb", "MA. GUADALUPE GÜEMES", "Infonavit · 58976592605114335359"),
        r(503, "-N3xo8", "Ma. Guadalupe Ortiz Hernandez", "Valle de Aguayo · 98511821735541830648"),
        r(338, "-N3sgo", "Ma. Guadalupe Peña Vázquez", "Centro · 16449285235867527290"),
        r(483, "-N2omb", "Ma. Guadalupe Salazar", "Centro · #01-01-08624-2671007"),
        r(374, "-N3gz3", "Ma. Guadalupe Sánchez", "Tamatán · 77575225536536589587"),
        r(422, "-N31nn", "MA. GUADALUPE XICOTÉNCATL", "Infonavit · #01-01-08624-3563432"),
        r(237, "-N3sjp", "María Castillo", "Centro · #01-01-08624-9595835"),
        r(367, "-N2a7a", "maría muñiz", "Centro"),
        r(417, "-N273s", "maría muñiz", "Valle de Aguayo · 75510111665990298265"),
        r(110, "-N3o2i", "maría muñiz", "Zozaya · 99883559901013979747"),
        r(320, "-N2vmp", "MARÍA SIERRA", "Zozaya · 04728065512791958004"),
        r(393, "-N2eri", "María Uribe Nunez", "Adelitas"),
        r(343, "-N2hv0", "maría xicoténcatl", "Echeverría · 22602225679474493794"),
        r(496, "-N2qwf", "MARÍA YANEZ", "El Mirador · 97222835334251612905"),
        r(494, "-N2eoh", "María Zúñiga Zuniga", "Adelitas · 77988221333380635930"),
        r(411, "-N3blh", "Muñiz de la Cruz Agustín", "Infonavit · 0101 0862 4123"),
        r(529, "-N428g", "muñiz garcía rosa", "Mariano Matamoros · 36548797998257728698"),
        r(308, "-N2zgk", "Muñiz Hernández Kenia", "Centro · 10236026117437952413"),
        r(183, "-N377b", "MUÑIZ ÓSCAR", "Las Flores"),
        r(557, "-N2dv3", "Muñiz Zuniga Judith", "Tamatán · #01-01-08624-0673515"),
        r(90, "-N2f0l", "MUÑOZ ÁNGEL", "El Mirador · 0"),
        r(190, "-N28tl", "MUÑOZ JORGE", "Teocaltiche · 69432080081040615781"),
        r(331, "-N2lov", "Muñoz Kenia", "Centro"),
        r(15, "-N2jnu", "Muñoz Luis", "Niños Héroes"),
        r(28, "-N2lxy", "Muñoz Úrsula", "Álvaro Obregón · 12345678901234567000"),
        r(5, "-N2zpn", "Muñoz Úrsula", "Centro"),
        r(516, "-N3zyc", "Muñoz Úrsula", "Centro · 29283665225900832153"),
        r(1, "-N2b9r", "Muñoz Úrsula", "Sierra Gorda · 27836716767905951140"),
        r(235, "-N3gbr", "MUÑOZ ZUNIGA ÉDER", "Las Flores · 77989639073931347812"),
        r(108, "-N3buk", "Nunez Aarón", "Echeverría · 23106279080338191912"),
        r(515, "-N3tud", "NUNEZ AARÓN", "Jaumave · 56553688390894396306"),
        r(575, "-N3ap2", "Nunez Becerra Luis", "Álvaro Obregón · 45151530479943551783"),
        r(35, "-N3spr", "Nunez Juan-Carlos", "Jaumave · #01-01-08624-3427811"),
        r(25, "-N48rk", "Nunez Juan-Carlos", "Zozaya · 65755802955963047365"),
        r(139, "-N25t4", "Nunez Kenia", "Benito Juárez · #01-01-08624-2429562"),
        r(136, "-N3smq", "Nunez María", "Centro · 12031219140918351616"),
        r(558, "-N2jz2", "NUNEZ PEDRO", "Fraccionamiento Las Palmas · 25315234160404927388"),
        r(251, "-N40xs", "Nuñez Agustín", "Sierra Gorda · 03162308965731880954"),
        r(571, "-N2m96", "NUÑEZ ANA", "Niños Héroes · 21056909719021262570"),
        r(189, "-N47v5", "núñez ana", "Centro"),
        r(172, "-N3h55", "Nuñez Hernández Judith", "Pedro Sosa · 41641074652376282195"),
        r(606, "-N49t5", "nuñez juan", "Mariano Matamoros"),
        r(419, "-N2jbq", "Núñez Sierra María", "Zozaya · 69363926574245438920"),
        r(486, "-N36y8", "NUÑEZ ÚRSULA", "Tamatán · #01-01-08624-1082283"),
        r(440, "-N3yhm", "Núñez Zuniga Úrsula", "Echeverría"),
        r(20, "-N3e7p", "ÑELI AGÜERO", "Teocaltiche · 46028728967556499063"),
        r(329, "-N29gx", "ñeli del ángel", "Ampliación Norte · 20686904370490623929"),
        r(406, "-N2h1m", "Ñeli Del Ángel", "Ampliación Norte · 52985453211444255066"),
        r(72, "-N3nc5", "Ñeli Güemes Hernández", "Adelitas · 99756423549371051852"),
        r(402, "-N3xr9", "Ñeli Lara Treviño", "Teocaltiche · 0101 0862 4123"),
        r(154, "-N2kb6", "Ñeli Pena", "Altavista · 60701006603785204466"),
        r(300, "-N3rqb", "Ñeli Pena", "Ampliación Norte · 65909659846584891815"),
        r(426, "-N3q3j", "ÑELI PENA", "Mariano Matamoros · #01-01-08624-5054282"),
        r(177, "-N26jh", "Ñeli Peña", "Zozaya"),
        r(481, "-N2ced", "ÑELI RUVALCABA SIERRA", "Benito Juárez · #01-01-08624-0074130"),
        r(163, "-N43ax", "Ñeli Salazar", "Framboyanes · 95083438647048300756"),
        r(208, "-N35nk", "Ñeli Sierra Wong", "Centro · 86436775570292854724"),
        r(160, "-N3kz0", "ÑELI SOLÍS", "Echeverría · 06933020494546380274"),
        r(441, "-N44ll", "ñeli treviño del ángel", "Altavista"),
        r(166, "-N2ghb", "Ñeli Xicoténcatl Núñez", "Benito Juárez · 82648823986157856507"),
        r(540, "-N3sam", "O'Neil Éder", "Adelitas · #01-01-08624-8078765"),
        r(461, "-N38hz", "O'Neil Ibáñez Pedro", "Infonavit · #01-01-08624-9559455"),
        r(61, "-N3x9z", "O'Neil Llamas Inés", "Centro · 95731429681524909769"),
        r(100, "-N444b", "O'Neil Pena José", "Benito Juárez · 81394617847830335466"),
        r(386, "-N3d58", "O'NEIL ZAPATA KENIA", "Fraccionamiento Las Palmas · #01-01-08624-1829303"),
        r(80, "-N2v2e", "Ortiz Kenia", "Álvaro Obregón"),
        r(209, "-N3brj", "Ortiz Ma. Guadalupe", "Altavista · 93799388640727651389"),
        r(228, "-N29jy", "ORTIZ MA. GUADALUPE", "Zozaya · 82365895752150930362"),
        r(550, "-N3c8t", "ORTIZ ORTIZ JORGE", "Centro · 49214156121389615229"),
        r(135, "-N3mir", "Ortiz Oscar", "Centro · 96854419678802699887"),
        r(4, "-N2tlo", "Ortiz Sierra Óscar", "Benito Juárez · #01-01-08624-1529936"),
        r(149, "-N3uwu", "ORTIZ ÚRSULA", "Liberal · 62960220128242639207"),
        r(274, "-N3n63", "Óscar Becerra", "Adelitas · 79457029510835359008"),
        r(284, "-N374a", "Oscar Castillo", "Altavista · 55471424604922213684"),
        r(313, "-N3u0f", "Oscar Castillo", "Pedro Sosa · 79090165100935695352"),
        r(269, "-N2sm8", "ÓSCAR DE LA CRUZ", "Echeverría · 12345"),
        r(510, "-N2zai", "Oscar Espinoza", "Centro · #01-01-08624-4136153"),
        r(304, "-N2b0o", "Óscar García", "Liberal · 50029020449029826203"),
        r(134, "-N3ges", "ÓSCAR GARCÍA", "Adelitas · 02531996244861137330"),
        r(460, "-N32e0", "OSCAR GARZA O'NEIL", "Niños Héroes"),
        r(222, "-N3e1n", "ÓSCAR GÜEMES", "Mariano Matamoros · #01-01-08624-4717396"),
        r(383, "-N2utb", "ÓSCAR IBÁÑEZ RUVALCABA", "Adelitas · 01631368315546035485"),
        r(92, "-N2r8j", "ÓSCAR IBÁÑEZ RUVALCABA", "Tamatán · 50515746933329567717"),
        r(570, "-N2g57", "Óscar Muñoz", "Centro · 93523996565970536379"),
        r(499, "-N398c", "Oscar Nunez", "Centro · 66198004135014609845"),
        r(7, "-N3bxl", "Oscar Nunez", "Echeverría · 27023172281049325436"),
        r(410, "-N35hi", "Oscar Nunez Ruvalcaba", "Liberal · 07462323220075830615"),
        r(414, "-N3txe", "Oscar Núñez", "Tamatán · 26547795412806137971"),
        r(566, "-N3wuu", "Óscar Salazar Pena", "Infonavit · 22197187426066407194"),
        r(597, "-N2qte", "ÓSCAR SÁNCHEZ CHÁVEZ", "Benito Juárez · 87010481991066856378"),
        r(464, "-N3qtw", "ÓSCAR SÁNCHEZ CHÁVEZ", "Benito Juárez"),
        r(101, "-N4a8a", "Óscar Sánchez Yáñez", "Zozaya"),
        r(314, "-N404e", "Óscar Solís Nunez", "Altavista · 79288130657584563798"),
        r(54, "-N2qi6", "Oscar Uribe Hernández", "Sin zona · 28276388063824110044"),
        r(152, "-N2838", "Oscar Xicoténcatl Nunez", "Centro"),
        r(366, "-N498u", "Oscar Xicoténcatl Nunez", "Las Flores · #01-01-08624-4377826"),
        r(78, "-N2iug", "Oscar Zuniga Del Ángel", "Centro"),
        r(542, "-N44ik", "Oscar Zuniga Lopez", "Echeverría"),
        r(482, "-N2iic", "ÓSCAR ZUNIGA TREVIÑO", "Altavista · #01-01-08624-7019574"),
        r(301, "-N3xua", "Pedro Castillo Ruvalcaba", "Adelitas"),
        r(16, "-N2prt", "Pedro Castillo Ruvalcaba", "Ampliación Norte · 67924111208799590523"),
        r(565, "-N3qqv", "pedro lópez", "Centro · #01-01-08624-1119871"),
        r(530, "-N48cf", "Pedro Nunez", "Tamatán · 60004117826552252386"),
        r(322, "-N37un", "PEDRO NUNEZ", "Benito Juárez · 71650703730736453790"),
        r(73, "-N3tg4", "PEDRO NÚÑEZ DE LA CRUZ", "Fraccionamiento Las Palmas · 12345"),
        r(187, "-N3vn7", "PEDRO PENA", "Sierra Gorda · 10149418259178132410"),
        r(469, "-N2g88", "PEDRO PEÑA", "Adelitas · 20284296436978364819"),
        r(462, "-N3ely", "Pedro Sierra Castillo", "Adelitas · 12988273006609907952"),
        r(88, "-N47y6", "Pedro Solís", "Álvaro Obregón · 87659073761437283029"),
        r(268, "-N2mi9", "PEDRO URIBE RUVALCABA", "Niños Héroes"),
        r(246, "-N36dx", "Pedro Yáñez", "Centro"),
        r(219, "-N2vpq", "PEDRO ZÚÑIGA", "Niños Héroes · 46947261333390461175"),
        r(318, "-N2jer", "PENA JUDITH", "El Mirador · 12345678901234567000"),
        r(390, "-N41l4", "PENA JUDITH", "Framboyanes"),
        r(456, "-N2dy4", "Pena Óscar", "Zozaya · 19831800791095861739"),
        r(70, "-N3b47", "PEÑA AARÓN", "Echeverría · 91759573844329376828"),
        r(89, "-N28wm", "PEÑA AARÓN", "Mainero · 87702091256169206020"),
        r(253, "-N2807", "peña espinoza judith", "Adelitas · 12345"),
        r(309, "-N35kj", "peña espinoza judith", "Benito Juárez · #01-01-08624-6096550"),
        r(97, "-N3lse", "peña íñigo", "Infonavit"),
        r(601, "-N3f9a", "PEÑA KENIA", "Centro · 0"),
        r(60, "-N3r60", "PEÑA KENIA", "Mainero · 36229683941294344007"),
        r(421, "-N2vjo", "PEÑA KENIA", "Pedro Sosa · 39598433946001308962"),
        r(215, "-N279u", "Peña Lara Oscar", "Sierra Gorda · 60329226638511804538"),
        r(236, "-N3mfq", "peña maría", "Pedro Sosa · 01787807135346557485"),
        r(365, "-N434v", "peña maría", "Sin zona · 38977773073955212559"),
        r(196, "-N39hf", "Peña Zapata Zoila", "Framboyanes · 51426656628016806702"),
        r(204, "-N2h7o", "Rosa Agüero Salazar", "Centro · 44310250551880974648"),
        r(275, "-N3ta2", "ROSA ÁLVAREZ O'NEIL", "Tamatán · 0101 0862 4123"),
        r(538, "-N3g2o", "Rosa Castillo Salazar", "Niños Héroes · 50855298876338792342"),
        r(57, "-N38u3", "ROSA DEL ÁNGEL HERNÁNDEZ", "Altavista · 62245852948799846983"),
        r(583, "-N2ifb", "Rosa Espinoza Zuniga", "Altavista · 0101 0862 4123"),
        r(254, "-N2e46", "Rosa Espinoza Zuniga", "Infonavit · #01-01-08624-3818935"),
        r(74, "-N3zk3", "Rosa García Ortiz", "Zozaya · #01-01-08624-7658181"),
        r(405, "-N2axn", "ROSA LARA NUÑEZ", "Benito Juárez · 54941541701787979409"),
        r(385, "-N3719", "ROSA MUÑIZ VÁZQUEZ", "Centro"),
        r(584, "-N2oja", "ROSA NUNEZ", "Adelitas · 59124950987653409724"),
        r(497, "-N2x0e", "Rosa Ortiz", "Liberal · 45081342168195357450"),
        r(306, "-N2n8m", "Rosa Peña Lara", "Unidad Modelo"),
        r(125, "-N42kk", "Rosa Sierra García", "Centro · 97245144854864145797"),
        r(120, "-N380p", "Rosa Solís Chávez", "Unidad Modelo · 93768154641223609571"),
        r(363, "-N3qwx", "ROSA XICOTÉNCATL", "Jaumave"),
        r(109, "-N3hyj", "Rosa Yanez", "Unidad Modelo"),
        r(434, "-N2xts", "Ruvalcaba Aarón", "Tamatán · 82721550133333800494"),
        r(534, "-N2rms", "RUVALCABA AARÓN", "Tamatán · 17249784636761726064"),
        r(389, "-N3vh5", "RUVALCABA HERNANDEZ ÉDER", "Infonavit · 63556950090596117548"),
        r(346, "-N306x", "Ruvalcaba Íñigo", "Liberal"),
        r(355, "-N2e15", "Ruvalcaba Jorge", "Mainero · 63874536952437876921"),
        r(561, "-N32az", "Ruvalcaba Peña Pedro", "Echeverría · 77523886118408407933"),
        r(447, "-N303w", "Ruvalcaba Solís Oscar", "Álvaro Obregón · 98215046293501826839"),
        r(391, "-N47p3", "Salazar Llamas Aarón", "Sin zona · 52199051543640591947"),
        r(311, "-N3hsh", "Salazar María", "Framboyanes"),
        r(282, "-N2uwc", "Salazar Ñeli", "Altavista · 66352585696524336085"),
        r(138, "-N44uo", "Salazar Ortiz Inés", "Pedro Sosa · 94545224832990540401"),
        r(18, "-N31zr", "SALAZAR OSCAR", "Valle de Aguayo · 51542403256725265402"),
        r(328, "-N48ih", "SALAZAR YANEZ ÓSCAR", "Álvaro Obregón · 0101 0862 4123"),
        r(53, "-N2ke7", "Sánchez Éder", "Centro"),
        r(556, "-N27r4", "Sánchez Garza Kenia", "Centro"),
        r(277, "-N45i0", "Sánchez Lara José", "Las Flores · 29603677481574225214"),
        r(296, "-N33af", "Sánchez María", "Infonavit · 0101 0862 4123"),
        r(94, "-N33gh", "Sánchez Sierra Éder", "Las Flores · 38604405390333580237"),
        r(126, "-N48oj", "Sánchez Sierra Éder", "Tamatán · 0"),
        r(551, "-N3ics", "Sánchez Treviño Juan-Carlos", "Liberal"),
        r(485, "-N30u9", "Sánchez Treviño Rosa", "Altavista · 53880654591640929551"),
        r(59, "-N3l21", "Sánchez Treviño Rosa", "Sierra Gorda · 12345"),
        r(323, "-N3dym", "Sierra Óscar", "Echeverría · 04044612734019496696"),
        r(452, "-N3unr", "sierra sánchez luis", "Zozaya · 91120723999130806653"),
        r(387, "-N3j97", "Sierra Yanez Oscar", "Benito Juárez · 0101 0862 4123"),
        r(382, "-N2opc", "SIERRA ZOILA", "Liberal · 14064755293733881232"),
        r(563, "-N3eix", "sin nombre", "Álvaro Obregón · 87631792411502290258"),
        r(243, "-N2o20", "sin nombre", "Pedro Sosa · 06079815266266582868"),
        r(351, "-N3uqs", "SIN NOMBRE", "Framboyanes · 76331088098522602680"),
        r(562, "-N38ey", "SIN NOMBRE", "Las Flores · #01-01-08624-6717593"),
        r(271, "-N34u6", "SIN NOMBRE", "Mainero"),
        r(174, "-N3td3", "Solís Chávez Óscar", "Teocaltiche · 70631330863198733979"),
        r(603, "-N3rh8", "Solís Juan-Carlos", "Tamatán · #01-01-08624-0185360"),
        r(186, "-N3pj8", "solís ma. guadalupe", "El Mirador"),
        r(500, "-N3fcb", "Solís Pedro", "Las Flores · 73187039388701353968"),
        r(433, "-N2rpt", "Treviño Castillo Judith", "Álvaro Obregón · 67519247492822884830"),
        r(241, "-N2bu2", "treviño ibáñez josé", "Tamatán · 07634918508682035378"),
        r(95, "-N39kg", "treviño ibáñez josé", "Sin zona"),
        r(266, "-N2aab", "Treviño Juan", "Teocaltiche · 28018081143847593978"),
        r(113, "-N46ef", "TREVIÑO JUAN-CARLOS", "Las Flores"),
        r(508, "-N2n2k", "TREVIÑO LOPEZ PEDRO", "Liberal"),
        r(307, "-N2tcl", "TREVIÑO O'NEIL LUIS", "Sierra Gorda · 05391092489928939011"),
        r(341, "-N25n2", "Treviño Oscar", "Infonavit"),
        r(319, "-N2piq", "Treviño Rosa", "Centro · 0101 0862 4123"),
        r(106, "-N2zmm", "Treviño Sánchez Inés", "Ampliación Norte · 59501835233050257572"),
        r(560, "-N2w70", "true", "Altavista · 24255452777438848844"),
        r(349, "-N3iiu", "true", "Benito Juárez · 43750720443919907309"),
        r(115, "-N2dgu", "true", "Fraccionamiento Las Palmas · 02198149751402406152"),
        r(104, "-N2neo", "true", "Liberal · 88427728288701435194"),
        r(409, "-N2zdj", "true", "Sierra Gorda"),
        r(537, "-N39yp", "true", "Zozaya · 19155905686363913437"),
        r(420, "-N2pfp", "true", "Sin zona · 12345"),
        r(205, "-N2nbn", "uribe castillo ángel", "Jaumave · 00569658397191366924"),
        r(52, "-N2ea8", "Uribe Jorge", "Centro · 84598427560032332879"),
        r(168, "-N2sp9", "Uribe Jorge", "Echeverría · #01-01-08624-4053357"),
        r(475, "-N3gw2", "Uribe Jorge", "Pedro Sosa · 95246838428431832418"),
        r(454, "-N46vp", "Uribe Juan", "Centro"),
        r(396, "-N2x3f", "URIBE MA. GUADALUPE", "Pedro Sosa"),
        r(180, "-N2ove", "Uribe Núñez Ángel", "Valle de Aguayo · 16316362740973437596"),
        r(352, "-N40ur", "úrsula alvarez hernández", "Jaumave · 78092657755923375544"),
        r(36, "-N3ytq", "ÚRSULA DE LA CRUZ ZÚÑIGA", "Tamatán · 69989251797778461292"),
        r(507, "-N2gyl", "ÚRSULA DEL ÁNGEL VÁZQUEZ", "Infonavit"),
        r(67, "-N2ssa", "Úrsula Espinoza", "Centro"),
        r(316, "-N276t", "úrsula hernández garcía", "Tamatán"),
        r(264, "-N437w", "ÚRSULA NUNEZ", "Centro"),
        r(480, "-N26ae", "Úrsula Pena", "Ampliación Norte · #01-01-08624-2722000"),
        r(373, "-N3av4", "úrsula salazar", "Sierra Gorda · #01-01-08624-0505949"),
        r(375, "-N3n32", "Úrsula Sánchez Uribe", "Valle de Aguayo · 04841519221054318424"),
        r(449, "-N3cbu", "Úrsula Sierra Yanez", "Liberal · #01-01-08624-4538997"),
        r(435, "-N33xr", "Úrsula Wong Uribe", "Sierra Gorda"),
        r(38, "-N25w5", "ÚRSULA XICOTÉNCATL", "Sin zona · 05922780089408198706"),
        r(31, "-N349v", "ÚRSULA ZAPATA", "Niños Héroes"),
        r(124, "-N3wgl", "vázquez ángel", "Altavista · 95458927193810885965"),
        r(24, "-N42nl", "Vázquez Chávez Ma. Guadalupe", "Framboyanes · 66475102125312643576"),
        r(114, "-N27cv", "VÁZQUEZ CHÁVEZ ÚRSULA", "Ampliación Norte · 39016849026453508511"),
        r(148, "-N3osv", "vázquez judith", "Ampliación Norte · 12416863148516809184"),
        r(14, "-N2djv", "Vázquez Kenia", "Centro · 12345678901234567000"),
        r(102, "-N2b6q", "VÁZQUEZ TREVIÑO ÚRSULA", "Fraccionamiento Las Palmas · 12345678901234567000"),
        r(201, "-N441a", "WONG AGÜERO ROSA", "Framboyanes · 76880209513234665424"),
        r(594, "-N28hh", "WONG AGÜERO ROSA", "Infonavit"),
        r(103, "-N2hap", "Wong Álvarez Éder", "Zozaya · 39197218665239662943"),
        r(388, "-N3pd6", "WONG ÁLVAREZ JUDITH", "Framboyanes · 72190116262884213446"),
        r(133, "-N3aat", "Wong Ortiz Luis", "Mainero · 74306173163980507280"),
        r(210, "-N3hvi", "Wong Óscar", "Benito Juárez"),
        r(487, "-N3d27", "XICOTÉNCATL LUIS", "Jaumave · 94996335946926242683"),
        r(325, "-N3q6k", "Xicoténcatl Nunez Ana", "Álvaro Obregón · 95630645003641726212"),
        r(49, "-N413u", "Xicoténcatl Nunez Ana", "Niños Héroes · 12345"),
        r(427, "-N3w7i", "Xicoténcatl Ortiz José", "Mainero · 88371160651211342537"),
        r(531, "-N29av", "XICOTÉNCATL PENA ÉDER", "Altavista · 57891722937603121290"),
        r(193, "-N2r5i", "XICOTÉNCATL PENA ÉDER", "Valle de Aguayo · 12290474720061306352"),
        r(262, "-N3qzy", "YANEZ GÜEMES MARÍA", "Teocaltiche · 12345"),
        r(62, "-N43dy", "Yanez Inés", "Sin zona · 40600908066544928832"),
        r(232, "-N2xzu", "YANEZ O'NEIL ZOILA", "Jaumave · 70185134795210455032"),
        r(518, "-N270r", "Yanez Ortiz Agustín", "Liberal · 0"),
        r(591, "-N3vb3", "YANEZ ZOILA", "Framboyanes · 93223213267657138906"),
        r(244, "-N2u5z", "Yáñez Aarón", "Tamatán · 92443909392257841526"),
        r(344, "-N2nyz", "YÁÑEZ ÁLVAREZ OSCAR", "Infonavit"),
        r(132, "-N346u", "Yáñez Chávez María", "Sin zona"),
        r(465, "-N3wxv", "YÁÑEZ JORGE", "Niños Héroes · 89095165218166598704"),
        r(416, "-N465c", "YÁÑEZ JORGE", "Zozaya · 33166431168419143063"),
        r(240, "-N25q3", "Yáñez Nunez Luis", "Adelitas · 96730225778548807250"),
        r(372, "-N34r5", "YÁÑEZ ÚRSULA", "Echeverría · 0"),
        r(233, "-N343t", "YÁÑEZ YANEZ OSCAR", "Álvaro Obregón · 56455326891761225652"),
        r(473, "-N34o4", "Zapata Ángel", "Altavista · 12345678901234567000"),
        r(357, "-N2q93", "Zapata Espinoza Aarón", "Tamatán"),
        r(533, "-N2lit", "ZAPATA LÓPEZ JUAN-CARLOS", "Benito Juárez · 91536881741595712792"),
        r(418, "-N2d7r", "Zapata Ñeli", "Sin zona"),
        r(384, "-N30xa", "Zapata Sánchez Zoila", "Liberal · 64547650206863459776"),
        r(280, "-N2ioe", "ZAPATA VÁZQUEZ MARÍA", "Álvaro Obregón · 05693123563598510962"),
        r(574, "-N34l3", "ZOILA GÜEMES", "Mainero · 59793138270277036619"),
        r(580, "-N458x", "ZOILA GÜEMES ALVAREZ", "Zozaya · 73445200806479415595"),
        r(130, "-N2ryw", "ZOILA NUÑEZ ALVAREZ", "Jaumave · #01-01-08624-7665379"),
        r(332, "-N2rsu", "Zoila Uribe", "Jaumave · 42254642309379425164"),
        r(463, "-N3kpx", "Zoila Zuniga", "Sierra Gorda · 83018672747551017161"),
        r(364, "-N3x0w", "Zoila Zuniga Yáñez", "Sierra Gorda · 70046860076370288038"),
        r(549, "-N364u", "zuniga aarón", "Sin zona"),
        r(111, "-N3u6h", "Zuniga Aarón", "Tamatán · 82589441533363760637"),
        r(490, "-N3ve4", "Zuniga Becerra Úrsula", "Jaumave · 79427699974758354043"),
        r(541, "-N3yel", "zuniga jorge", "Zozaya · 72122894637545504598"),
        r(502, "-N3rk9", "Zuniga Muñiz Rosa", "Framboyanes"),
        r(438, "-N3m9o", "ZUNIGA ÑELI", "Jaumave · 78546644303110466838"),
        r(404, "-N49z7", "ZUNIGA ÚRSULA", "Centro · 0101 0862 4123"),
        r(153, "-N2e77", "ZUNIGA ÚRSULA", "El Mirador · 98370073492395976469"),
        r(581, "-N267d", "ZÚÑIGA JOSÉ", "Teocaltiche · 38716542172570378781"),
        r(281, "-N2osd", "Zúñiga Luis", "Pedro Sosa · 64910610870000059839"),
        r(602, "-N3ld9", "Zúñiga Nuñez Inés", "Echeverría · #01-01-08624-5114896"),
        r(526, "-N3jwj", "Zúñiga Ortiz Pedro", "Las Flores · 12345"),
        r(71, "-N3h86", "Zúñiga Oscar", "Valle de Aguayo · 61229194701467612188"),
        r(173, "-N3n94", "ZÚÑIGA PENA ANA", "Ampliación Norte · 35833627519105081589"),
        r(129, "-N2lux", "Zúñiga Pena Íñigo", "Tamatán · 11609758739970774352"),
        r(437, "-N3g5p", "ZÚÑIGA WONG JUAN-CARLOS", "Sin zona"),
        r(77, "-N2cqh", "ZÚÑIGA YÁÑEZ ÁNGEL", "Zozaya · 95189245408036509164"),
        r(41, "-N2o82", "Sin nombre", "Altavista · 0"),
        r(459, "-N2wa1", "Sin nombre", "Álvaro Obregón · 0101 0862 4123"),
        r(119, "-N31wq", "Sin nombre", "Ampliación Norte · 24973505398022643105"),
        r(256, "-N2qc4", "Sin nombre", "Centro · 40195408177988094918"),
        r(44, "-N36jz", "Sin nombre", "Centro"),
        r(397, "-N337e", "Sin nombre", "Echeverría · 82533025870279944139"),
        r(336, "-N3g8q", "Sin nombre", "Echeverría · 73975970482110557769"),
        r(362, "-N3ksy", "Sin nombre", "Infonavit · 15202379271385910878"),
        r(255, "-N2k85", "Sin nombre", "Las Flores · 32226131152548613396"),
        r(317, "-N2das", "Sin nombre", "Liberal · 03115396893798612400"),
        r(595, "-N2elg", "Sin nombre", "Mainero · 12414213071553713258"),
        r(572, "-N2sd5", "Sin nombre", "Mainero · 71237758979551655624"),
        r(587, "-N36v7", "Sin nombre", "Mainero"),
        r(161, "-N3r2z", "Sin nombre", "Mariano Matamoros · 13716104464579477106"),
        r(439, "-N3sdn", "Sin nombre", "Niños Héroes · #01-01-08624-3201469"),
        r(302, "-N43y9", "Sin nombre", "Sierra Gorda · 81535861195959227347"),
        r(3, "-N2nhp", "Sin nombre", "Tamatán · 12345"),
        r(273, "-N3h24", "Sin nombre", "Tamatán · 55952726410972977316"),
        r(347, "-N36aw", "Sin nombre", "Unidad Modelo · 59958278351636072097"),
        r(199, "-N3rtc", "Sin nombre", "Unidad Modelo · 17388490680702456201"),
        r(605, "-N43p6", "Sin nombre", "Unidad Modelo · 07213743741005456746"),
        r(559, "-N2q31", "Sin nombre", "Valle de Aguayo · 48731263371789996572"),
        r(118, "-N2vsr", "Sin nombre", "Zozaya · 19930234680963564050"),
        r(270, "-N2yq7", "Sin nombre", "Zozaya · 71156034520179216512"),
        r(83, "-N3deb", "Sin nombre", "Sin zona · 75182634189810849956")
    )

    @Test
    fun losNombresRealesDeLaAALaZ() {
        mismaLista(esperadoFijos(), CarteraTodos.ordenar(fijos()))
    }

    @Test
    fun elOrdenDeLlegadaNoImporta() {
        // Sin repetidos, al revés: los mismos clientes en el mismo orden (el orden es total).
        val ids = esperadoFijos().map { it.clienteId }
        assertEquals(ids, CarteraTodos.ordenar(fijos().distinctBy { it.clienteId }.reversed()).map { it.clienteId })
    }

    @Test
    fun unRepetidoEntraUnaVezYGanaElPrimero() {
        val lista = CarteraTodos.ordenar(fijos())
        assertEquals(34, CarteraTodos.cuantos(fijos()))
        assertEquals(CarteraTodos.cuantos(fijos()), lista.size)
        assertEquals(lista.size, lista.map { it.clienteId }.toSet().size)
        assertEquals(1, lista.single { it.clienteId == "-K02" }.indice)
    }

    @Test
    fun laCarteraGrande() {
        mismaLista(esperadoGrande(), CarteraTodos.ordenar(grande()))
        assertEquals(607, CarteraTodos.cuantos(grande()))
    }

    @Test
    fun laListaVacia() {
        assertTrue(CarteraTodos.ordenar(emptyList()).isEmpty())
        assertEquals(0, CarteraTodos.cuantos(emptyList()))
    }

    @Test
    fun ningunRenglonDiceNada() {
        for (renglon in CarteraTodos.ordenar(fijos()) + CarteraTodos.ordenar(grande())) {
            assertTrue(renglon.toString(), renglon.nombre.isNotEmpty() && renglon.meta.isNotEmpty())
        }
    }

    private fun titulo(titulo: String, entrada: String, estado: String, tipo: String) {
        assertEquals(titulo, CarteraTodos.titulo(estado, tipo))
        assertEquals(entrada, CarteraTodos.entrada(estado, tipo))
    }

    @Test
    fun losTitulos() {
        titulo("Todos los clientes", "Todos los clientes · A–Z", "", "")
        titulo("Todos · Convenio", "Todos · Convenio · A–Z", "", "Convenio")
        titulo("Todos · Ruta", "Todos · Ruta · A–Z", "", "Ruta")
        titulo("Todos · Vencidos", "Todos · Vencidos · A–Z", "Vencidos", "")
        titulo("Todos · Vencidos · Convenio", "Todos · Vencidos · Convenio · A–Z", "Vencidos", "Convenio")
        titulo("Todos · Vencidos · Ruta", "Todos · Vencidos · Ruta · A–Z", "Vencidos", "Ruta")
        titulo("Todos · Activos", "Todos · Activos · A–Z", "Activos", "")
        titulo("Todos · Activos · Convenio", "Todos · Activos · Convenio · A–Z", "Activos", "Convenio")
        titulo("Todos · Activos · Ruta", "Todos · Activos · Ruta · A–Z", "Activos", "Ruta")
        titulo("Todos · Liquidados", "Todos · Liquidados · A–Z", "Liquidados", "")
        titulo("Todos · Liquidados · Convenio", "Todos · Liquidados · Convenio · A–Z", "Liquidados", "Convenio")
        titulo("Todos · Liquidados · Ruta", "Todos · Liquidados · Ruta · A–Z", "Liquidados", "Ruta")
    }

    @Test
    fun losConteos() {
        assertEquals("0", CarteraTodos.conteo(0, 0))
        assertEquals("0 de 1", CarteraTodos.conteo(0, 1))
        assertEquals("1", CarteraTodos.conteo(1, 1))
        assertEquals("0 de 607", CarteraTodos.conteo(0, 607))
        assertEquals("12 de 607", CarteraTodos.conteo(12, 607))
        assertEquals("606 de 607", CarteraTodos.conteo(606, 607))
        assertEquals("607", CarteraTodos.conteo(607, 607))
    }

    private fun vacio(esperado: String, busqueda: String, estado: String, tipo: String, total: Int) =
        assertEquals(esperado, CarteraTodos.textoVacio(busqueda, estado, tipo, total))

    @Test
    fun laListaVaciaDicePorQue() {
        vacio("La cartera no tiene clientes (llegaron 0).", "", "", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "", "", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "", "", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "", "Vencidos", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "", "Vencidos", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "", "Vencidos", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "", "Activos", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "", "Activos", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "", "Activos", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "", "Liquidados", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "", "Liquidados", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "", "Liquidados", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "   ", "", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "   ", "", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "   ", "", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "   ", "Vencidos", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "   ", "Vencidos", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "   ", "Vencidos", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "   ", "Activos", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "   ", "Activos", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "   ", "Activos", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "   ", "Liquidados", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "   ", "Liquidados", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "   ", "Liquidados", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "ana", "", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "ana", "", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "ana", "", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "ana", "Vencidos", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "ana", "Vencidos", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "ana", "Vencidos", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "ana", "Activos", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "ana", "Activos", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "ana", "Activos", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "ana", "Liquidados", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "ana", "Liquidados", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "ana", "Liquidados", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "  María\u00A0 Zúñiga ", "", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "  María\u00A0 Zúñiga ", "", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "  María\u00A0 Zúñiga ", "", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "  María\u00A0 Zúñiga ", "Vencidos", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "  María\u00A0 Zúñiga ", "Vencidos", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "  María\u00A0 Zúñiga ", "Vencidos", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "  María\u00A0 Zúñiga ", "Activos", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "  María\u00A0 Zúñiga ", "Activos", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "  María\u00A0 Zúñiga ", "Activos", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "  María\u00A0 Zúñiga ", "Liquidados", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "  María\u00A0 Zúñiga ", "Liquidados", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "  María\u00A0 Zúñiga ", "Liquidados", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánd", "", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánd", "", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánd", "", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánd", "Vencidos", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánd", "Vencidos", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánd", "Vencidos", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánd", "Activos", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánd", "Activos", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánd", "Activos", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánd", "Liquidados", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánd", "Liquidados", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánd", "Liquidados", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánde", "", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánde", "", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánde", "", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánde", "Vencidos", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánde", "Vencidos", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánde", "Vencidos", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánde", "Activos", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánde", "Activos", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánde", "Activos", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánde", "Liquidados", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánde", "Liquidados", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernánde", "Liquidados", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernández de la Garza", "", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernández de la Garza", "", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernández de la Garza", "", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernández de la Garza", "Vencidos", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernández de la Garza", "Vencidos", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernández de la Garza", "Vencidos", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernández de la Garza", "Activos", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernández de la Garza", "Activos", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernández de la Garza", "Activos", "Ruta", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernández de la Garza", "Liquidados", "", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernández de la Garza", "Liquidados", "Convenio", 0)
        vacio("La cartera no tiene clientes (llegaron 0).", "Kenia Judith Ruvalcaba Hernández de la Garza", "Liquidados", "Ruta", 0)
        vacio("La lista llegó vacía aunque la cartera tiene 1 cliente.", "", "", "", 1)
        vacio("Ningún cliente con el filtro Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "", "Convenio", 1)
        vacio("Ningún cliente con el filtro Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "", "Ruta", 1)
        vacio("Ningún cliente con el filtro Vencidos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Vencidos", "", 1)
        vacio("Ningún cliente con el filtro Vencidos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Vencidos", "Convenio", 1)
        vacio("Ningún cliente con el filtro Vencidos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Vencidos", "Ruta", 1)
        vacio("Ningún cliente con el filtro Activos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Activos", "", 1)
        vacio("Ningún cliente con el filtro Activos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Activos", "Convenio", 1)
        vacio("Ningún cliente con el filtro Activos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Activos", "Ruta", 1)
        vacio("Ningún cliente con el filtro Liquidados. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Liquidados", "", 1)
        vacio("Ningún cliente con el filtro Liquidados · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Liquidados", "Convenio", 1)
        vacio("Ningún cliente con el filtro Liquidados · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Liquidados", "Ruta", 1)
        vacio("La lista llegó vacía aunque la cartera tiene 1 cliente.", "   ", "", "", 1)
        vacio("Ningún cliente con el filtro Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "", "Convenio", 1)
        vacio("Ningún cliente con el filtro Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "", "Ruta", 1)
        vacio("Ningún cliente con el filtro Vencidos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Vencidos", "", 1)
        vacio("Ningún cliente con el filtro Vencidos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Vencidos", "Convenio", 1)
        vacio("Ningún cliente con el filtro Vencidos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Vencidos", "Ruta", 1)
        vacio("Ningún cliente con el filtro Activos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Activos", "", 1)
        vacio("Ningún cliente con el filtro Activos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Activos", "Convenio", 1)
        vacio("Ningún cliente con el filtro Activos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Activos", "Ruta", 1)
        vacio("Ningún cliente con el filtro Liquidados. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Liquidados", "", 1)
        vacio("Ningún cliente con el filtro Liquidados · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Liquidados", "Convenio", 1)
        vacio("Ningún cliente con el filtro Liquidados · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Liquidados", "Ruta", 1)
        vacio("Nadie coincide con «ana» en el único cliente.", "ana", "", "", 1)
        vacio("Nadie coincide con «ana» con el filtro Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "", "Convenio", 1)
        vacio("Nadie coincide con «ana» con el filtro Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "", "Ruta", 1)
        vacio("Nadie coincide con «ana» con el filtro Vencidos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Vencidos", "", 1)
        vacio("Nadie coincide con «ana» con el filtro Vencidos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Vencidos", "Convenio", 1)
        vacio("Nadie coincide con «ana» con el filtro Vencidos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Vencidos", "Ruta", 1)
        vacio("Nadie coincide con «ana» con el filtro Activos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Activos", "", 1)
        vacio("Nadie coincide con «ana» con el filtro Activos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Activos", "Convenio", 1)
        vacio("Nadie coincide con «ana» con el filtro Activos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Activos", "Ruta", 1)
        vacio("Nadie coincide con «ana» con el filtro Liquidados. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Liquidados", "", 1)
        vacio("Nadie coincide con «ana» con el filtro Liquidados · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Liquidados", "Convenio", 1)
        vacio("Nadie coincide con «ana» con el filtro Liquidados · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Liquidados", "Ruta", 1)
        vacio("Nadie coincide con «María Zúñiga» en el único cliente.", "  María\u00A0 Zúñiga ", "", "", 1)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "", "Convenio", 1)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "", "Ruta", 1)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Vencidos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Vencidos", "", 1)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Vencidos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Vencidos", "Convenio", 1)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Vencidos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Vencidos", "Ruta", 1)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Activos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Activos", "", 1)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Activos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Activos", "Convenio", 1)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Activos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Activos", "Ruta", 1)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Liquidados. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Liquidados", "", 1)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Liquidados · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Liquidados", "Convenio", 1)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Liquidados · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Liquidados", "Ruta", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» en el único cliente.", "Kenia Judith Ruvalcaba Hernánd", "", "", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "", "Convenio", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "", "Ruta", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Vencidos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Vencidos", "", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Vencidos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Vencidos", "Convenio", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Vencidos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Vencidos", "Ruta", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Activos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Activos", "", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Activos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Activos", "Convenio", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Activos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Activos", "Ruta", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Liquidados. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Liquidados", "", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Liquidados · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Liquidados", "Convenio", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Liquidados · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Liquidados", "Ruta", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» en el único cliente.", "Kenia Judith Ruvalcaba Hernánde", "", "", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "", "Convenio", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "", "Ruta", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Vencidos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Vencidos", "", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Vencidos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Vencidos", "Convenio", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Vencidos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Vencidos", "Ruta", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Activos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Activos", "", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Activos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Activos", "Convenio", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Activos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Activos", "Ruta", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Liquidados. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Liquidados", "", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Liquidados · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Liquidados", "Convenio", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Liquidados · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Liquidados", "Ruta", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» en el único cliente.", "Kenia Judith Ruvalcaba Hernández de la Garza", "", "", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "", "Convenio", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "", "Ruta", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Vencidos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Vencidos", "", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Vencidos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Vencidos", "Convenio", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Vencidos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Vencidos", "Ruta", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Activos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Activos", "", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Activos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Activos", "Convenio", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Activos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Activos", "Ruta", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Liquidados. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Liquidados", "", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Liquidados · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Liquidados", "Convenio", 1)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Liquidados · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Liquidados", "Ruta", 1)
        vacio("La lista llegó vacía aunque la cartera tiene 607 clientes.", "", "", "", 607)
        vacio("Ningún cliente con el filtro Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "", "Convenio", 607)
        vacio("Ningún cliente con el filtro Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "", "Ruta", 607)
        vacio("Ningún cliente con el filtro Vencidos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Vencidos", "", 607)
        vacio("Ningún cliente con el filtro Vencidos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Vencidos", "Convenio", 607)
        vacio("Ningún cliente con el filtro Vencidos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Vencidos", "Ruta", 607)
        vacio("Ningún cliente con el filtro Activos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Activos", "", 607)
        vacio("Ningún cliente con el filtro Activos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Activos", "Convenio", 607)
        vacio("Ningún cliente con el filtro Activos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Activos", "Ruta", 607)
        vacio("Ningún cliente con el filtro Liquidados. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Liquidados", "", 607)
        vacio("Ningún cliente con el filtro Liquidados · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Liquidados", "Convenio", 607)
        vacio("Ningún cliente con el filtro Liquidados · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "", "Liquidados", "Ruta", 607)
        vacio("La lista llegó vacía aunque la cartera tiene 607 clientes.", "   ", "", "", 607)
        vacio("Ningún cliente con el filtro Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "", "Convenio", 607)
        vacio("Ningún cliente con el filtro Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "", "Ruta", 607)
        vacio("Ningún cliente con el filtro Vencidos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Vencidos", "", 607)
        vacio("Ningún cliente con el filtro Vencidos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Vencidos", "Convenio", 607)
        vacio("Ningún cliente con el filtro Vencidos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Vencidos", "Ruta", 607)
        vacio("Ningún cliente con el filtro Activos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Activos", "", 607)
        vacio("Ningún cliente con el filtro Activos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Activos", "Convenio", 607)
        vacio("Ningún cliente con el filtro Activos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Activos", "Ruta", 607)
        vacio("Ningún cliente con el filtro Liquidados. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Liquidados", "", 607)
        vacio("Ningún cliente con el filtro Liquidados · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Liquidados", "Convenio", 607)
        vacio("Ningún cliente con el filtro Liquidados · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "   ", "Liquidados", "Ruta", 607)
        vacio("Nadie coincide con «ana» en los 607 clientes.", "ana", "", "", 607)
        vacio("Nadie coincide con «ana» con el filtro Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "", "Convenio", 607)
        vacio("Nadie coincide con «ana» con el filtro Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "", "Ruta", 607)
        vacio("Nadie coincide con «ana» con el filtro Vencidos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Vencidos", "", 607)
        vacio("Nadie coincide con «ana» con el filtro Vencidos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Vencidos", "Convenio", 607)
        vacio("Nadie coincide con «ana» con el filtro Vencidos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Vencidos", "Ruta", 607)
        vacio("Nadie coincide con «ana» con el filtro Activos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Activos", "", 607)
        vacio("Nadie coincide con «ana» con el filtro Activos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Activos", "Convenio", 607)
        vacio("Nadie coincide con «ana» con el filtro Activos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Activos", "Ruta", 607)
        vacio("Nadie coincide con «ana» con el filtro Liquidados. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Liquidados", "", 607)
        vacio("Nadie coincide con «ana» con el filtro Liquidados · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Liquidados", "Convenio", 607)
        vacio("Nadie coincide con «ana» con el filtro Liquidados · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "ana", "Liquidados", "Ruta", 607)
        vacio("Nadie coincide con «María Zúñiga» en los 607 clientes.", "  María\u00A0 Zúñiga ", "", "", 607)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "", "Convenio", 607)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "", "Ruta", 607)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Vencidos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Vencidos", "", 607)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Vencidos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Vencidos", "Convenio", 607)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Vencidos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Vencidos", "Ruta", 607)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Activos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Activos", "", 607)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Activos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Activos", "Convenio", 607)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Activos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Activos", "Ruta", 607)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Liquidados. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Liquidados", "", 607)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Liquidados · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Liquidados", "Convenio", 607)
        vacio("Nadie coincide con «María Zúñiga» con el filtro Liquidados · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "  María\u00A0 Zúñiga ", "Liquidados", "Ruta", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» en los 607 clientes.", "Kenia Judith Ruvalcaba Hernánd", "", "", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "", "Convenio", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "", "Ruta", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Vencidos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Vencidos", "", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Vencidos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Vencidos", "Convenio", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Vencidos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Vencidos", "Ruta", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Activos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Activos", "", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Activos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Activos", "Convenio", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Activos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Activos", "Ruta", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Liquidados. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Liquidados", "", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Liquidados · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Liquidados", "Convenio", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» con el filtro Liquidados · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánd", "Liquidados", "Ruta", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» en los 607 clientes.", "Kenia Judith Ruvalcaba Hernánde", "", "", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "", "Convenio", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "", "Ruta", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Vencidos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Vencidos", "", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Vencidos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Vencidos", "Convenio", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Vencidos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Vencidos", "Ruta", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Activos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Activos", "", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Activos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Activos", "Convenio", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Activos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Activos", "Ruta", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Liquidados. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Liquidados", "", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Liquidados · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Liquidados", "Convenio", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Liquidados · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernánde", "Liquidados", "Ruta", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» en los 607 clientes.", "Kenia Judith Ruvalcaba Hernández de la Garza", "", "", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "", "Convenio", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "", "Ruta", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Vencidos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Vencidos", "", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Vencidos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Vencidos", "Convenio", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Vencidos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Vencidos", "Ruta", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Activos. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Activos", "", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Activos · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Activos", "Convenio", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Activos · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Activos", "Ruta", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Liquidados. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Liquidados", "", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Liquidados · Convenio. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Liquidados", "Convenio", 607)
        vacio("Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Liquidados · Ruta. El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.", "Kenia Judith Ruvalcaba Hernández de la Garza", "Liquidados", "Ruta", 607)
    }
}
