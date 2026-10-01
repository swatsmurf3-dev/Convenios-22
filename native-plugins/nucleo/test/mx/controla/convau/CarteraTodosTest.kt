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
        e("-N255s", " Ma. Guadalupe Hernandez Agüero", null, "Echeverría", "Echeverría"),
        e("-N2b9r", "Pena Kenia\u00A0", null, "Centro", "Centro"),
        e("-N2hdq", " SIERRA \u00A0 SALAZAR JUAN-CARLOS", 12345678901234567000.0, "Altavista", "Altavista"),
        e("-N2nhp", "ÚRSULA GARCÍA \u00A0 GÜEMES", "43878439989345908089", sinZona, "Sin zona"),
        e("-N2tlo", "  AARÓN RUVALCABA  MUÑIZ  ", "   ", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N2zpn", " \u00A0Íñigo Hernandez Pena ", "03051714636660377078", "Centro", "Centro"),
        e("-N35tm", 0L, "95580041679533820805", "Jaumave", "Jaumave"),
        e("-N3bxl", " \u00A0Íñigo Hernandez Pena ", "67383641590223705132", "Tamatán", "Tamatán"),
        e("-N3i1k", " \u00A0Íñigo Hernandez Pena ", "37122135100845415727", "Teocaltiche", "Teocaltiche"),
        e("-N3o5j", "MUÑOZ\u0009HERNANDEZ PEDRO\u0009", "74324574110089890844", "Niños Héroes", "Niños Héroes"),
        e("-N3u9i", "de la Cruz Muñoz Jorge \u00A0", "64323091439955248895", "Unidad Modelo", "Unidad Modelo"),
        e("-N40dh", "Ñeli\u3000Lara Del Ángel", "47368176585774244064", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N46hg", "Llamas Chávez Óscar  ", "52622268095433732159", "Adelitas", "Adelitas"),
        e("-N27fw", " \u00A0Oscar Agüero Treviño", "85174661671228950493", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2djv", " \u00A0Ángel  Ruvalcaba \u00A0 Garza  ", "66735077547553491891", "Jaumave", "Jaumave"),
        e("-N2jnu", "Salazar\u2003Hernandez Judith\u0009", "78774695866954598565", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2prt", 12345L, "41845308543707642875", "Las Flores", "Las Flores"),
        e("-N2vvs", " \u00A0Treviño \u00A0 Muñiz Pedro  ", "33108052080426630685", "Pedro Sosa", "Pedro Sosa"),
        e("-N31zr", "  SALAZAR\u00A0YANEZ\u3000ZOILA \u00A0", "97181695203077892917", "Centro", "Centro"),
        e("-N383q", "GÜEMES\u0009LLAMAS\u3000ÉDER", null, "Teocaltiche", "Teocaltiche"),
        e("-N3e7p", " LOPEZ PEDRO", "#01-01-08624-8847692", "El Mirador", "El Mirador"),
        e("-N3kbo", "Solís\u3000Éder \u00A0", "78943143003575899584", "Teocaltiche", "Teocaltiche"),
        e("-N3qfn", "zapata óscar\u0009", null, "Tamatán", "Tamatán"),
        e("-N3wjm", " \u00A0Ángel  Ruvalcaba \u00A0 Garza  ", "22831240572474985722", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N42nl", " \u00A0de la Cruz Ana", 12345L, "Las Flores", "Las Flores"),
        e("-N48rk", "López\u3000Ma. Guadalupe  ", "", "Zozaya", "Zozaya"),
        e("-N29q0", " SIERRA \u00A0 SALAZAR JUAN-CARLOS", "23306590877901035175", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2ftz", "Sierra Ma. Guadalupe", "54196837281692000863", "Sierra Gorda", "Sierra Gorda"),
        e("-N2lxy", "Álvarez \u00A0 Yáñez \u00A0 Úrsula\u00A0", "   ", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N2s1x", " ZOILA ZUNIGA", "31472736138927879286", "Adelitas", "Adelitas"),
        e("-N2y5w", " \u00A0MARÍA RUVALCABA GARZA", "#01-01-08624-4336961", "El Mirador", "El Mirador"),
        e("-N349v", "Juan Lara", "81670163236651453360", "Centro", "Centro"),
        e("-N3adu", " \u00A0Agüero Castillo José  ", "01783908143723738554", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3ght", "\u00A0Luis\u00A0Sánchez O'Neil\u00A0", "89242923954401747931", "Unidad Modelo", "Unidad Modelo"),
        e("-N3mls", "\u0009ana\u3000espinoza", "91188093270947072196", "Centro", "Centro"),
        e("-N3spr", "\u0009ana\u3000espinoza", "94758737803658384536", "Echeverría", "Echeverría"),
        e("-N3ytq", " Aarón \u00A0 Peña Peña \u00A0", "34447613277302675967", "Benito Juárez", "Benito Juárez"),
        e("-N44xp", "Kenia Judith Ruvalcaba Hdz", "76095672263791513971", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N25w5", "\u0009JORGE\u3000CHÁVEZ YÁÑEZ\u00A0", "32878520676671017961", "Echeverría", "Echeverría"),
        e("-N2c04", "Kenia Judith Ruvalcaba Hdz", "80925843735666698016", "Altavista", "Altavista"),
        e("-N2i43", "\u0009hernández \u00A0 nuñez\u2003maría \u00A0", "", "Altavista", "Altavista"),
        e("-N2o82", "  HERNANDEZ\u00A0CHÁVEZ KENIA ", "", "Niños Héroes", "Niños Héroes"),
        e("-N2uc1", "maría treviño", "", "Centro", "Centro"),
        e("-N30g0", "Yanez\u00A0de la Cruz\u3000José", 12345L, "Centro", "Centro"),
        e("-N36jz", "JUAN-CARLOS \u00A0 LARA NÚÑEZ", "#01-01-08624-2571432", "Jaumave", "Jaumave"),
        e("-N3cny", "PEDRO URIBE CHÁVEZ", "93464850324520636729", "Pedro Sosa", "Pedro Sosa"),
        e("-N3irx", "  Garza Luis", "97632046653650627985", "Las Flores", "Las Flores"),
        e("-N3ovw", "  pena muñiz\u2003juan-carlos\u0009", "   ", sinZona, "Sin zona"),
        e("-N3uzv", "SIN NOMBRE", "38210086371611272102", "Centro", "Centro"),
        e("-N413u", "\u0009ORTIZ LARA ÚRSULA\u00A0", "98067166002043392129", "El Mirador", "El Mirador"),
        e("-N477t", "Lopez Pedro", "02111941022799767543", "Ampliación Norte", "Ampliación Norte"),
        e("-N2869", "Güemes  Ángel", 12345678901234567000.0, "Niños Héroes", "Niños Héroes"),
        e("-N2ea8", "jorge wong", null, "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2ke7", " NUNEZ LLAMAS\u0009ÓSCAR\u00A0", "94576010074483254981", "Unidad Modelo", "Unidad Modelo"),
        e("-N2qi6", "Lopez\u0009Íñigo ", "11762221599261338633", "Adelitas", "Adelitas"),
        e("-N2wm5", "ÉDER \u00A0 URIBE", null, "Centro", "Centro"),
        e("-N32q4", "\u00A0Treviño Hernandez\u3000Ñeli", "83256915957700341748", "Tamatán", "Tamatán"),
        e("-N38u3", "  Zuniga Rosa\u0009", " 0101\u00A00862 4123 ", "Centro", "Centro"),
        e("-N3ey2", "sin nombre", "13469859023104461074", "El Mirador", "El Mirador"),
        e("-N3l21", " \u00A0Ana\u2003Zuniga Yanez \u00A0", "59098537254290337952", "Framboyanes", "Framboyanes"),
        e("-N3r60", "Inés  Sánchez\u00A0", "01199550362535581883", "Liberal", "Liberal"),
        e("-N3x9z", "  CHÁVEZ URIBE\u2003ÑELI \u00A0", "#01-01-08624-1180968", "Altavista", "Altavista"),
        e("-N43dy", true, "93976518543133565057", "Las Flores", "Las Flores"),
        e("-N49hx", "López\u3000Ma. Guadalupe  ", null, "Centro", "Centro"),
        e("-N2agd", "Ñeli\u3000Lara Del Ángel", "63147805545012082856", "Mainero", "Mainero"),
        e("-N2gkc", 12345L, "91598801482534672139", "Altavista", "Altavista"),
        e("-N2mob", "\u00A0úrsula lópez  ", "70719689425603101233", "Benito Juárez", "Benito Juárez"),
        e("-N2ssa", "  JUDITH SALAZAR", "", "Las Flores", "Las Flores"),
        e("-N2yw9", " VÁZQUEZ \u00A0 JUDITH  ", "95794025621642600395", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3508", "zapata óscar\u0009", "85689269242207241026", "Unidad Modelo", "Unidad Modelo"),
        e("-N3b47", " \u00A0HERNÁNDEZ OSCAR \u00A0", "87817402696436453309", "Liberal", "Liberal"),
        e("-N3h86", "  JOSÉ \u00A0 O'NEIL\u00A0", "74518778942008790336", "Las Flores", "Las Flores"),
        e("-N3nc5", "Agüero  José", "33142683883098948258", "Pedro Sosa", "Pedro Sosa"),
        e("-N3tg4", "Inés\u00A0Becerra  Muñoz ", " 0101\u00A00862 4123 ", "Liberal", "Liberal"),
        e("-N3zk3", "zapata óscar\u0009", null, "Pedro Sosa", "Pedro Sosa"),
        e("-N45o2", "\u00A0Éder\u00A0Del Ángel", "98859397665966633846", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N26mi", "JOSÉ  LÓPEZ MUÑIZ", "45398331716091763971", "Centro", "Centro"),
        e("-N2cqh", "Inés \u00A0 Yanez\u00A0Pena \u00A0", 12345L, "Unidad Modelo", "Unidad Modelo"),
        e("-N2iug", "\u0009Íñigo\u3000Zapata\u00A0", "46988958276720753088", "Tamatán", "Tamatán"),
        e("-N2oyf", "Ñeli\u3000Lara Del Ángel", "#01-01-08624-2271859", "Mainero", "Mainero"),
        e("-N2v2e", "\u00A0Ibáñez \u00A0 Ma. Guadalupe\u0009", "51320469441240483105", "El Mirador", "El Mirador"),
        e("-N316d", "", "14249851507356270820", "Las Flores", "Las Flores"),
        e("-N37ac", "Ñeli Zúñiga Agüero", 0L, "El Mirador", "El Mirador"),
        e("-N3deb", "Lopez \u00A0 Vázquez\u2003Ñeli ", "99582372651616805855", "Zozaya", "Zozaya"),
        e("-N3jia", " \u00A0Kenia \u00A0 Salazar", "70808729250300038879", "Centro", "Centro"),
        e("-N3pm9", "\u00A0Chávez  Judith\u00A0", "94048223979339686371", "Framboyanes", "Framboyanes"),
        e("-N3vq8", "José Agüero\u00A0", " 0101\u00A00862 4123 ", "Tamatán", "Tamatán"),
        e("-N41u7", "\u00A0MARÍA  ALVAREZ BECERRA", "66920333742240015957", "Centro", "Centro"),
        e("-N47y6", "  AGUSTÍN\u3000TREVIÑO LÓPEZ", "14279020138420145092", "Mainero", "Mainero"),
        e("-N28wm", " \u00A0LARA\u0009JORGE", "#01-01-08624-7152621", "Jaumave", "Jaumave"),
        e("-N2f0l", "Jorge  Yanez\u00A0Del Ángel", " 0101\u00A00862 4123 ", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N2l4k", 0L, "38268313631049845905", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N2r8j", false, "18757051121887421356", "Tamatán", "Tamatán"),
        e("-N2xci", 304.5, "", "Centro", "Centro"),
        e("-N33gh", " \u00A0OSCAR DE LA CRUZ ", "09526015034038864534", "Zozaya", "Zozaya"),
        e("-N39kg", " VÁZQUEZ \u00A0 JUDITH  ", "73091798862586626085", "Centro", "Centro"),
        e("-N3fof", " Sánchez Nunez  Ángel", "92741951505413141016", "Tamatán", "Tamatán"),
        e("-N3lse", "\u0009castillo \u00A0 éder  ", 12345678901234567000.0, "Tamatán", "Tamatán"),
        e("-N3rwd", "de la Cruz \u00A0 Úrsula\u00A0", "#01-01-08624-6394309", "Echeverría", "Echeverría"),
        e("-N3y0c", "SALAZAR JOSÉ", "#01-01-08624-4944738", "Framboyanes", "Framboyanes"),
        e("-N444b", "SÁNCHEZ\u3000JUAN", "   ", "Centro", "Centro"),
        e("-N4a8a", "\u0009PEDRO\u3000LÓPEZ", 12345678901234567000.0, "Sierra Gorda", "Sierra Gorda"),
        e("-N2b6q", "\u00A0 \u0009", "43618617663560510412", "Jaumave", "Jaumave"),
        e("-N2hap", " KENIA \u00A0 ORTIZ  ", "44506829199161832516", "Centro", "Centro"),
        e("-N2neo", "  Salazar Ana", 12345L, "Teocaltiche", "Teocaltiche"),
        e("-N2tin", " \u00A0Kenia \u00A0 Salazar", "", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N2zmm", "  Inés Sierra", "89838143314739675399", "Tamatán", "Tamatán"),
        e("-N35ql", "\u00A0Juan\u00A0Lara Solís  ", "27616767395155765565", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N3buk", "Zapata \u00A0 Xicoténcatl\u00A0María  ", 0L, "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3hyj", "  Del Ángel Aarón  ", "   ", sinZona, "Sin zona"),
        e("-N3o2i", "Juan García", 12345L, "Framboyanes", "Framboyanes"),
        e("-N3u6h", "VÁZQUEZ ÑELI", "27646664023894803947", "Liberal", "Liberal"),
        e("-N40ag", "\u00A0", "19002164946957911633", "Altavista", "Altavista"),
        e("-N46ef", " Sánchez Nunez  Ángel", "80279458031127688166", "El Mirador", "El Mirador"),
        e("-N27cv", " TREVIÑO\u3000AGUSTÍN\u0009", "12466357573905348617", "Centro", "Centro"),
        e("-N2dgu", " \u00A0Éder Muñoz Vázquez", "58289152074524940066", "Echeverría", "Echeverría"),
        e("-N2jkt", "   ", "79413515391626705979", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N2pos", " \u00A0VÁZQUEZ\u00A0DE LA CRUZ ROSA ", "87429192510397087427", "Tamatán", "Tamatán"),
        e("-N2vsr", "Alvarez \u00A0 Uribe\u0009José ", "80664075195083110266", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N31wq", "Juan-Carlos Nuñez Vázquez \u00A0", "36902367087594528329", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N380p", " Aarón  Llamas\u00A0", null, "Teocaltiche", "Teocaltiche"),
        e("-N3e4o", " \u00A0Castillo\u2003Inés", "#01-01-08624-3442395", "Echeverría", "Echeverría"),
        e("-N3k8n", "JUAN-CARLOS ÁLVAREZ BECERRA", "", "Altavista", "Altavista"),
        e("-N3qcm", " \u00A0ma. guadalupe \u00A0 lopez hernández \u00A0", "66991620837657737593", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N3wgl", "Castillo Luis\u0009", "40317977565302653007", "Jaumave", "Jaumave"),
        e("-N42kk", "GARZA\u0009OSCAR", "", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N48oj", " \u00A0hernandez óscar", "08538029824535941071", "Liberal", "Liberal"),
        e("-N29mz", "solís llamas \u00A0 josé  ", 12345L, "Centro", "Centro"),
        e("-N2fqy", "\u00A0ÁLVAREZ ÓSCAR", "97764845867475545633", "Niños Héroes", "Niños Héroes"),
        e("-N2lux", "Núñez Ortiz Rosa", "20113039395530164650", "Benito Juárez", "Benito Juárez"),
        e("-N2ryw", "sin nombre", 12345678901234567000.0, "El Mirador", "El Mirador"),
        e("-N2y2v", "Lopez Rosa  ", "08457701927387895386", "El Mirador", "El Mirador"),
        e("-N346u", "ÁNGEL  LOPEZ\u00A0", null, "Ampliación Norte", "Ampliación Norte"),
        e("-N3aat", "Ma. Guadalupe \u00A0 Zúñiga", "77587631895993017780", "Tamatán", "Tamatán"),
        e("-N3ges", "\u0009Ángel\u2003O'Neil Nuñez\u0009", "", "Centro", "Centro"),
        e("-N3mir", " \u00A0OSCAR NUÑEZ", null, "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3smq", "\u0009INÉS GARCÍA", "94637696935116910498", "Framboyanes", "Framboyanes"),
        e("-N3yqp", "Rosa Nunez Álvarez", null, "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N44uo", "Aarón \u00A0 Hernandez Güemes  ", "71625570500811667074", "Zozaya", "Zozaya"),
        e("-N25t4", "Ñeli \u00A0 Güemes  Del Ángel", "09166915679444282726", "Jaumave", "Jaumave"),
        e("-N2bx3", "  Luis Nuñez\u2003Llamas ", "67789150593353480140", "Tamatán", "Tamatán"),
        e("-N2i12", "\u0009Sierra Judith\u00A0", 12345678901234567000.0, "Altavista", "Altavista"),
        e("-N2o51", 0L, "", "Liberal", "Liberal"),
        e("-N2u90", " ALVAREZ NÚÑEZ ANA", "", "Tamatán", "Tamatán"),
        e("-N30cz", "  KENIA\u3000LÓPEZ", 12345678901234567000.0, "Echeverría", "Echeverría"),
        e("-N36gy", "YANEZ JUAN-CARLOS", "", "Sierra Gorda", "Sierra Gorda"),
        e("-N3ckx", " Muñoz Inés", "70440652230371518741", "Tamatán", "Tamatán"),
        e("-N3iow", null, "92577179001502113381", "Centro", "Centro"),
        e("-N3osv", "José\u2003Hernandez \u00A0 Yáñez", 12345L, "Adelitas", "Adelitas"),
        e("-N3uwu", "\u0009Inés Castillo \u00A0 Núñez", "54857459071272083481", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N410t", "SÁNCHEZ\u0009SOLÍS\u2003KENIA", "88685578358689656175", "Liberal", "Liberal"),
        e("-N474s", "Xicoténcatl\u00A0Kenia", " 0101\u00A00862 4123 ", "El Mirador", "El Mirador"),
        e("-N2838", "\u00A0Zapata\u3000Hernandez  Aarón\u0009", "48536665522806728677", "Centro", "Centro"),
        e("-N2e77", " KENIA GARCÍA", "#01-01-08624-1687638", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2kb6", "Kenia Judith Ruvalcaba Hdz", 0L, "Benito Juárez", "Benito Juárez"),
        e("-N2qf5", "LUIS  HERNÁNDEZ", "88232684372193292342", "Echeverría", "Echeverría"),
        e("-N2wj4", "AARÓN\u3000ÁLVAREZ\u00A0", "#01-01-08624-7230025", "Sierra Gorda", "Sierra Gorda"),
        e("-N32n3", " \u00A0AARÓN\u00A0PEÑA\u0009", "14660939887862474096", "El Mirador", "El Mirador"),
        e("-N38r2", " \u00A0Nuñez\u3000Muñiz Jorge", "61938111821537975616", "Centro", "Centro"),
        e("-N3ev1", "Agüero  Zapata\u0009Úrsula", "55898088405885630612", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3kz0", "Óscar\u2003Agüero Becerra\u00A0", null, "Valle de Aguayo", "Valle de Aguayo"),
        e("-N3r2z", "Jorge\u3000Yáñez Alvarez", null, sinZona, "Sin zona"),
        e("-N3x6y", "AARÓN WONG\u3000LLAMAS", "95346827165351621393", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N43ax", "Becerra\u2003Alvarez Ñeli\u0009", "35055029444984304860", "Tamatán", "Tamatán"),
        e("-N49ew", "Ñeli Solís de la Cruz", "#01-01-08624-3433256", "Infonavit", "Infonavit"),
        e("-N2adc", "López\u3000Ma. Guadalupe  ", "77183623909555013983", "Centro", "Centro"),
        e("-N2ghb", "ÚRSULA AGÜERO\u0009HERNANDEZ", "22702852490958886957", "Centro", "Centro"),
        e("-N2mla", "ANA  TREVIÑO ", 12345L, "Unidad Modelo", "Unidad Modelo"),
        e("-N2sp9", "\u0009Lopez\u2003Inés \u00A0", 12345L, "El Mirador", "El Mirador"),
        e("-N2yt8", "  José\u3000Treviño\u0009Ruvalcaba ", "10710626322959659835", "Tamatán", "Tamatán"),
        e("-N34x7", " \u00A0ÁNGEL URIBE\u00A0GARCÍA", "12894648087236000547", "Niños Héroes", "Niños Héroes"),
        e("-N3b16", " ÁNGEL  ORTIZ\u0009NUÑEZ", "98746353265298071036", "Infonavit", "Infonavit"),
        e("-N3h55", "jorge wong", "89225505495419750229", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N3n94", " Rosa\u3000Zapata", "#01-01-08624-6983509", "Altavista", "Altavista"),
        e("-N3td3", "AGUSTÍN O'NEIL \u00A0 CHÁVEZ", 12345L, "Sierra Gorda", "Sierra Gorda"),
        e("-N3zh2", "Aarón Castillo\u2003Nuñez  ", "64259893198152674835", "Mainero", "Mainero"),
        e("-N45l1", "\u00A0José Güemes\u3000Hernández", "41900380510449051393", "Altavista", "Altavista"),
        e("-N26jh", "  aarón\u00A0ortiz\u00A0lopez", "60454899008159741519", "Benito Juárez", "Benito Juárez"),
        e("-N2cng", "JUAN ESPINOZA\u0009", "32369637682160930615", "Benito Juárez", "Benito Juárez"),
        e("-N2irf", "  Peña\u00A0Ñeli", "#01-01-08624-6728079", "Altavista", "Altavista"),
        e("-N2ove", "\u00A0alvarez\u0009ángel  ", "52424032808466272291", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N2uzd", "\u00A0ángel yanez", "", "Ampliación Norte", "Ampliación Norte"),
        e("-N313c", "  CHÁVEZ URIBE\u2003ÑELI \u00A0", "55415191385659122489", "Zozaya", "Zozaya"),
        e("-N377b", "Luis Núñez  ", 12345678901234567000.0, "Liberal", "Liberal"),
        e("-N3dba", "Ana Chávez", "63082846926998916213", "Altavista", "Altavista"),
        e("-N3jf9", "SIERRA ÉDER", "28069880490019367424", "Infonavit", "Infonavit"),
        e("-N3pj8", "AGUSTÍN CASTILLO ", "31588967046766506557", "Pedro Sosa", "Pedro Sosa"),
        e("-N3vn7", "LUIS \u00A0 ÁLVAREZ HERNANDEZ", 12345678901234567000.0, "Framboyanes", "Framboyanes"),
        e("-N41r6", "BECERRA JORGE  ", "77969948455630516230", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N47v5", "  Luis Nuñez\u2003Llamas ", "", "Adelitas", "Adelitas"),
        e("-N28tl", "Ana Salazar  ", " 0101\u00A00862 4123 ", "Mainero", "Mainero"),
        e("-N2exk", "AARÓN\u2003MUÑIZ\u00A0", "86676890137606558199", "Unidad Modelo", "Unidad Modelo"),
        e("-N2l1j", "Becerra\u3000Óscar", "", "Centro", "Centro"),
        e("-N2r5i", "ÉDER \u00A0 URIBE", "29548320208241903604", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N2x9h", "KENIA SIERRA", "66324862401219141745", "Echeverría", "Echeverría"),
        e("-N33dg", "Sierra\u00A0Inés  ", "87022704849471757253", sinZona, "Sin zona"),
        e("-N39hf", "Solís Zapata\u00A0Éder", "26180637888771818611", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3fle", "  Íñigo \u00A0 Becerra López", "", "Zozaya", "Zozaya"),
        e("-N3lpd", "oscar zapata\u2003treviño  ", 12345L, "Centro", "Centro"),
        e("-N3rtc", "PEDRO URIBE CHÁVEZ", "", "Mainero", "Mainero"),
        e("-N3xxb", "zoila  sierra\u0009", "93395621330331860789", "Adelitas", "Adelitas"),
        e("-N441a", "Ángel Del Ángel", "53344693371681563112", "Pedro Sosa", "Pedro Sosa"),
        e("-N4a59", "\u0009María\u0009Hernandez", "01740481505497238532", "Sierra Gorda", "Sierra Gorda"),
        e("-N2b3p", "MUÑOZ SIERRA MA. GUADALUPE", "92391928760777228181", "Liberal", "Liberal"),
        e("-N2h7o", "\u00A0", "66308695040524440628", "Mainero", "Mainero"),
        e("-N2nbn", "ÓSCAR YÁÑEZ \u00A0 HERNANDEZ ", " 0101\u00A00862 4123 ", "Jaumave", "Jaumave"),
        e("-N2tfm", "Pedro\u00A0Yanez\u0009", "#01-01-08624-6829189", "Sierra Gorda", "Sierra Gorda"),
        e("-N2zjl", "\u00A0 \u0009", "", "Centro", "Centro"),
        e("-N35nk", " \u00A0Lopez\u3000Agustín", "   ", "Sierra Gorda", "Sierra Gorda"),
        e("-N3brj", "garcía\u00A0maría", "16196388500560374422", "Altavista", "Altavista"),
        e("-N3hvi", "  JUDITH SALAZAR", "52085707133458627486", "Ampliación Norte", "Ampliación Norte"),
        e("-N3nzh", "juan llamas\u3000xicoténcatl ", "#01-01-08624-8321794", "Unidad Modelo", "Unidad Modelo"),
        e("-N3u3g", "MA. GUADALUPE \u00A0 ZAPATA", "   ", "Mainero", "Mainero"),
        e("-N407f", "Éder\u00A0Hernández \u00A0 Ruvalcaba", " 0101\u00A00862 4123 ", "Mainero", "Mainero"),
        e("-N46be", "de la Cruz Oscar \u00A0", "", "Ampliación Norte", "Ampliación Norte"),
        e("-N279u", " \u00A0María\u3000Ortiz  Muñiz", "93786027894505525170", "El Mirador", "El Mirador"),
        e("-N2ddt", " \u00A0Úrsula \u00A0 Ruvalcaba", 12345L, "Altavista", "Altavista"),
        e("-N2jhs", "nunez \u00A0 álvarez juan-carlos\u00A0", "63077638685027108307", "Benito Juárez", "Benito Juárez"),
        e("-N2plr", null, "", "Centro", "Centro"),
        e("-N2vpq", "\u00A0Castillo Yáñez María\u0009", "", "Infonavit", "Infonavit"),
        e("-N31tp", "garcía\u00A0maría", "   ", "Centro", "Centro"),
        e("-N37xo", " \u00A0ÁNGEL URIBE\u00A0GARCÍA", "27049908308977044322", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N3e1n", " ZOILA ZUNIGA", " 0101\u00A00862 4123 ", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3k5m", "kenia\u2003ruvalcaba pena ", "#01-01-08624-4930489", "Centro", "Centro"),
        e("-N3q9l", "Ortiz\u3000López\u0009Rosa ", "#01-01-08624-0254660", "Adelitas", "Adelitas"),
        e("-N3wdk", " \u00A0PEÑA\u0009PEÑA ROSA", "67591903142686020917", "Jaumave", "Jaumave"),
        e("-N42hj", "\u0009Yáñez\u3000Solís Óscar", "41498664988289028123", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N48li", "Hernandez Juan-Carlos", "97351357425123024834", "Centro", "Centro"),
        e("-N29jy", "  Ma. Guadalupe Núñez Lara ", "67922398132811844597", "Centro", "Centro"),
        e("-N2fnx", " Lara\u00A0Güemes  Juan-Carlos \u00A0", "75783649308815997880", "Centro", "Centro"),
        e("-N2lrw", "\u0009Vázquez Judith", "26319707986587055150", "Niños Héroes", "Niños Héroes"),
        e("-N2rvv", " JUAN-CARLOS YÁÑEZ YANEZ \u00A0", "#01-01-08624-7872625", "Sierra Gorda", "Sierra Gorda"),
        e("-N2xzu", false, "37617480334177866023", "Infonavit", "Infonavit"),
        e("-N343t", "Ñeli\u3000Lara Del Ángel", 12345678901234567000.0, "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3a7s", "\u00A0 \u0009", null, "Jaumave", "Jaumave"),
        e("-N3gbr", "Jorge Hernández ", "#01-01-08624-4307966", "Las Flores", "Las Flores"),
        e("-N3mfq", "HERNÁNDEZ\u00A0IBÁÑEZ JUDITH", 12345L, "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3sjp", "CASTILLO\u2003ZUNIGA JORGE  ", "56257847613672044305", "Pedro Sosa", "Pedro Sosa"),
        e("-N3yno", "NUÑEZ\u3000ZUNIGA\u00A0ANA \u00A0", "60987391820801127737", sinZona, "Sin zona"),
        e("-N44rn", " Ma. Guadalupe Álvarez", null, "Tamatán", "Tamatán"),
        e("-N25q3", "BECERRA HERNÁNDEZ\u0009ÚRSULA", "52220496264205337578", "Altavista", "Altavista"),
        e("-N2bu2", " \u00A0Ma. Guadalupe  Nunez \u00A0 Muñiz\u00A0", "", "Las Flores", "Las Flores"),
        e("-N2hy1", "\u00A0", "95912044783073786116", "Centro", "Centro"),
        e("-N2o20", "Lopez \u00A0 Vázquez\u2003Ñeli ", "89366793854703135227", sinZona, "Sin zona"),
        e("-N2u5z", "María Becerra", " 0101\u00A00862 4123 ", "Centro", "Centro"),
        e("-N309y", "garcía\u00A0maría", "16344669693257607811", "Ampliación Norte", "Ampliación Norte"),
        e("-N36dx", "Agustín Treviño\u00A0Pena", "17689601191960529472", "Infonavit", "Infonavit"),
        e("-N3chw", "  Garza\u2003Juan", "#01-01-08624-6686487", "El Mirador", "El Mirador"),
        e("-N3ilv", "\u00A0ÑELI\u00A0ALVAREZ\u3000ALVAREZ", "#01-01-08624-0094621", "Ampliación Norte", "Ampliación Norte"),
        e("-N3opu", " Alvarez\u2003Zoila", 12345678901234567000.0, "Infonavit", "Infonavit"),
        e("-N3utt", "Sin nombre", "00773205411103336925", "Tamatán", "Tamatán"),
        e("-N40xs", "  JUDITH SALAZAR", null, sinZona, "Sin zona"),
        e("-N471r", "  Núñez Zoila", " 0101\u00A00862 4123 ", "Altavista", "Altavista"),
        e("-N2807", "JUDITH O'NEIL\u00A0VÁZQUEZ", "02718269397842495181", "Jaumave", "Jaumave"),
        e("-N2e46", "Éder Peña\u2003Muñoz\u0009", 12345L, "Tamatán", "Tamatán"),
        e("-N2k85", " \u00A0ÁNGEL URIBE\u00A0GARCÍA", 12345678901234567000.0, sinZona, "Sin zona"),
        e("-N2qc4", " Íñigo\u2003Becerra", "89713009682613793773", "Altavista", "Altavista"),
        e("-N2wg3", "García\u0009Oscar\u00A0", 12345L, "El Mirador", "El Mirador"),
        e("-N32k2", "Ñeli  Hernandez", "49061980261099289411", "Centro", "Centro"),
        e("-N38o1", "Luis Chávez Garza \u00A0", "", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N3es0", null, "55093044055508293509", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N3kvz", "\u00A0Chávez  Judith\u00A0", "27522163394252070378", sinZona, "Sin zona"),
        e("-N3qzy", "\u00A0yáñez ángel \u00A0", null, "Centro", "Centro"),
        e("-N3x3x", " SALAZAR ZUNIGA KENIA", "39197650517151106016", "Unidad Modelo", "Unidad Modelo"),
        e("-N437w", "Núñez  Aarón", " 0101\u00A00862 4123 ", "Centro", "Centro"),
        e("-N49bv", "sin nombre", "36716494982350189675", "Framboyanes", "Framboyanes"),
        e("-N2aab", "Ruvalcaba Jorge \u00A0", "", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2gea", "\u0009Treviño Íñigo", "66757021657591230883", "Jaumave", "Jaumave"),
        e("-N2mi9", "chávez güemes juan-carlos", "#01-01-08624-0739579", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2sm8", "LUIS GARZA", "01743806180252963834", "Altavista", "Altavista"),
        e("-N2yq7", "Uribe\u3000Ortiz  Ana", "99031899835423914498", "Adelitas", "Adelitas"),
        e("-N34u6", "Vázquez Ñeli\u00A0", "", "Framboyanes", "Framboyanes"),
        e("-N3ay5", "SIN NOMBRE", "59952001182297966852", "Mainero", "Mainero"),
        e("-N3h24", "\u00A0 \u0009", "#01-01-08624-6980134", "El Mirador", "El Mirador"),
        e("-N3n63", "güemes \u00A0 wong óscar", "82477459627551692219", "Sierra Gorda", "Sierra Gorda"),
        e("-N3ta2", "Luis \u00A0 Güemes", 12345L, "Echeverría", "Echeverría"),
        e("-N3ze1", "Garza  Zúñiga\u00A0Kenia \u00A0", "98983483208732413747", "Benito Juárez", "Benito Juárez"),
        e("-N45i0", "Judith Lopez", "91893277221809216960", "Pedro Sosa", "Pedro Sosa"),
        e("-N26gg", "Juan\u0009Álvarez \u00A0", "45750984940304242005", "Adelitas", "Adelitas"),
        e("-N2ckf", "ROSA NUÑEZ ZAPATA  ", 12345L, "Mainero", "Mainero"),
        e("-N2ioe", " \u00A0Garza Agustín", "20779608909016979510", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N2osd", "\u00A0 \u0009", "19618920127905820314", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2uwc", "sin nombre", "08402286203091719627", "Echeverría", "Echeverría"),
        e("-N310b", "Zuniga\u2003Pedro", "42716233128944187508", "Benito Juárez", "Benito Juárez"),
        e("-N374a", "José\u2003Hernandez \u00A0 Yáñez", "67712250955810761257", "Mainero", "Mainero"),
        e("-N3d89", "Kenia Judith Ruvalcaba Hdz", "32572619025157316389", "Echeverría", "Echeverría"),
        e("-N3jc8", "María Nuñez García \u00A0", "83237263964295989105", "Mainero", "Mainero"),
        e("-N3pg7", "\u0009WONG ALVAREZ\u3000ANA  ", "04789346696967090874", "Framboyanes", "Framboyanes"),
        e("-N3vk6", "López Juan ", "", "Tamatán", "Tamatán"),
        e("-N41o5", "\u00A0luis sánchez  ", "96107463854193859497", "Centro", "Centro"),
        e("-N47s4", "Úrsula\u00A0Güemes Uribe \u00A0", "95227147362094069925", "Pedro Sosa", "Pedro Sosa"),
        e("-N28qk", "\u00A0JUAN GARZA  PEÑA", "   ", "Centro", "Centro"),
        e("-N2euj", "CASTILLO ÑELI", "#01-01-08624-8842880", "Altavista", "Altavista"),
        e("-N2kyi", "ANA \u00A0 LOPEZ\u00A0", "83500529304322754937", "Centro", "Centro"),
        e("-N2r2h", "  Zuniga Rosa\u0009", 12345L, "Ampliación Norte", "Ampliación Norte"),
        e("-N2x6g", "Luis  Güemes ", " 0101\u00A00862 4123 ", "Pedro Sosa", "Pedro Sosa"),
        e("-N33af", "Íñigo Espinoza García\u00A0", "38092085270807077366", sinZona, "Sin zona"),
        e("-N39ee", "\u0009ÓSCAR  BECERRA", "08086966995756335743", "Ampliación Norte", "Ampliación Norte"),
        e("-N3fid", "\u0009Güemes\u3000Úrsula", "41258706812328578086", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3lmc", "Chávez Ruvalcaba\u0009Ma. Guadalupe\u00A0", "66605819793871601221", "Adelitas", "Adelitas"),
        e("-N3rqb", "Núñez Ortiz Rosa", null, "Las Flores", "Las Flores"),
        e("-N3xua", " Hernandez \u00A0 Agustín", "#01-01-08624-5812503", "Liberal", "Liberal"),
        e("-N43y9", "\u00A0Ñeli Xicoténcatl Xicoténcatl", "#01-01-08624-3118799", "Tamatán", "Tamatán"),
        e("-N4a28", "Ma. Guadalupe  Lopez\u2003Wong", "20301534351866396731", "Altavista", "Altavista"),
        e("-N2b0o", "MA. GUADALUPE YANEZ ", 12345L, "Teocaltiche", "Teocaltiche"),
        e("-N2h4n", "Luis Núñez  ", "33942600004037133024", "Echeverría", "Echeverría"),
        e("-N2n8m", "ÚRSULA VÁZQUEZ ", 12345L, "Centro", "Centro"),
        e("-N2tcl", "URIBE\u0009RUVALCABA ÁNGEL", "07323024237698872640", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2zgk", "ÁNGEL O'NEIL", "", "Mainero", "Mainero"),
        e("-N35kj", "Inés Del Ángel\u3000Ortiz", "69765512202957831502", "Centro", "Centro"),
        e("-N3boi", "nuñez maría", "84765501959166146641", "Mainero", "Mainero"),
        e("-N3hsh", "ZOILA CASTILLO\u00A0LOPEZ", "#01-01-08624-6474313", "Centro", "Centro"),
        e("-N3nwg", "BECERRA CASTILLO \u00A0 ANA  ", 12345678901234567000.0, "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N3u0f", "\u0009Becerra Ñeli", "57696477236104802305", "Centro", "Centro"),
        e("-N404e", "LÓPEZ PENA  AARÓN", null, "Álvaro Obregón", "Álvaro Obregón"),
        e("-N468d", " \u00A0Álvarez Éder", "27313541123461274113", "Teocaltiche", "Teocaltiche"),
        e("-N276t", "JOSÉ\u00A0SALAZAR", " 0101\u00A00862 4123 ", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2das", "hernández\u0009hernández aarón", "54713380076785019426", "Las Flores", "Las Flores"),
        e("-N2jer", "del ángel peña  inés", "", "Tamatán", "Tamatán"),
        e("-N2piq", "ÑELI \u00A0 SOLÍS ZAPATA  ", "27812753213822567730", "Jaumave", "Jaumave"),
        e("-N2vmp", "\u0009Oscar Espinoza", "24524314389468673857", "Centro", "Centro"),
        e("-N31qo", "\u00A0lópez\u0009güemes éder \u00A0", "16741554348199160961", "Infonavit", "Infonavit"),
        e("-N37un", "SIN NOMBRE", null, "Mainero", "Mainero"),
        e("-N3dym", "Alvarez Zapata Aarón", "42423606404715126208", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3k2l", "ZOILA\u0009PENA\u2003LÓPEZ", "", "Framboyanes", "Framboyanes"),
        e("-N3q6k", "MUÑIZ\u00A0GÜEMES  MARÍA\u00A0", "63882504569715101583", "Teocaltiche", "Teocaltiche"),
        e("-N3waj", "María\u00A0Wong", " 0101\u00A00862 4123 ", "Framboyanes", "Framboyanes"),
        e("-N42ei", "lara íñigo \u00A0", "", sinZona, "Sin zona"),
        e("-N48ih", " Juan-Carlos  Ruvalcaba\u0009Hernandez\u0009", "50216748349212322504", "Liberal", "Liberal"),
        e("-N29gx", "Chávez  Lara Kenia", "55434751325293120600", "Centro", "Centro"),
        e("-N2fkw", " judith güemes\u0009garcía \u00A0", "", "Centro", "Centro"),
        e("-N2lov", "SOLÍS\u00A0JOSÉ\u00A0", null, "Altavista", "Altavista"),
        e("-N2rsu", " \u00A0Kenia\u0009Chávez ", "61142491552430100268", "Centro", "Centro"),
        e("-N2xwt", "Salazar Becerra Kenia", "58552698351472146450", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N340s", "Núñez Ortiz Rosa", "70782765298557145037", "Ampliación Norte", "Ampliación Norte"),
        e("-N3a4r", "\u00A0Zapata Agüero Oscar  ", "#01-01-08624-0914324", "Benito Juárez", "Benito Juárez"),
        e("-N3g8q", "Ñeli\u2003Muñoz \u00A0 Nunez", "89284824319918166476", "Zozaya", "Zozaya"),
        e("-N3mcp", "  ÑELI\u0009PEÑA ", 12345L, "Framboyanes", "Framboyanes"),
        e("-N3sgo", false, "", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3ykn", "Juan-Carlos\u2003López\u3000Sánchez", "", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N44om", "MA. GUADALUPE\u2003PEÑA \u00A0 PEÑA\u00A0", "73631518313556874649", "Framboyanes", "Framboyanes"),
        e("-N25n2", "María\u00A0de la Cruz Ibáñez", "#01-01-08624-2005145", "Mainero", "Mainero"),
        e("-N2br1", "Úrsula Ruvalcaba", " 0101\u00A00862 4123 ", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2hv0", "\u00A0 \u0009", "#01-01-08624-6884114", "Adelitas", "Adelitas"),
        e("-N2nyz", "Óscar \u00A0 Wong", "63354454789995396609", "Adelitas", "Adelitas"),
        e("-N2u2y", " TREVIÑO\u3000AGUSTÍN\u0009", null, "Sierra Gorda", "Sierra Gorda"),
        e("-N306x", "sin nombre", 12345L, "Tamatán", "Tamatán"),
        e("-N36aw", " O'Neil\u0009Pedro\u00A0", null, "Liberal", "Liberal"),
        e("-N3cev", "Ñeli Solís Solís  ", " 0101\u00A00862 4123 ", sinZona, "Sin zona"),
        e("-N3iiu", "SIN NOMBRE", "87300081547925394116", sinZona, "Sin zona"),
        e("-N3omt", " Hernandez Ibáñez Rosa", "22517259520662226049", "Ampliación Norte", "Ampliación Norte"),
        e("-N3uqs", "  García\u0009Juan", "08750308730735776740", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N40ur", " \u00A0JUAN\u2003CHÁVEZ\u3000ÁLVAREZ", "44167489297573432856", "Niños Héroes", "Niños Héroes"),
        e("-N46yq", "ÁNGEL\u0009ALVAREZ\u0009", "89211887220340054972", "Las Flores", "Las Flores"),
        e("-N27x6", " \u00A0Kenia \u00A0 Salazar", 12345678901234567000.0, "Unidad Modelo", "Unidad Modelo"),
        e("-N2e15", "José\u3000García\u2003Zapata", 12345678901234567000.0, sinZona, "Sin zona"),
        e("-N2k54", "  aarón \u00A0 solís castillo", 12345L, "Ampliación Norte", "Ampliación Norte"),
        e("-N2q93", "\u00A0AARÓN NÚÑEZ ", "#01-01-08624-9807939", "Ampliación Norte", "Ampliación Norte"),
        e("-N2wd2", "LUIS \u00A0 LÓPEZ\u00A0", 12345L, "Altavista", "Altavista"),
        e("-N32h1", " Zapata\u0009Xicoténcatl José \u00A0", "   ", "Ampliación Norte", "Ampliación Norte"),
        e("-N38l0", "ÑELI \u00A0 SOLÍS ZAPATA  ", " 0101\u00A00862 4123 ", "Benito Juárez", "Benito Juárez"),
        e("-N3eoz", "Aarón\u0009Castillo Alvarez", "53069677489283517367", "Las Flores", "Las Flores"),
        e("-N3ksy", "Ruvalcaba\u00A0Agustín", "", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N3qwx", " VÁZQUEZ \u00A0 JUDITH  ", "09883366444340582596", "Tamatán", "Tamatán"),
        e("-N3x0w", "\u00A0 \u0009", "89703521015097640770", "Benito Juárez", "Benito Juárez"),
        e("-N434v", "íñigo yanez lara \u00A0", null, "Altavista", "Altavista"),
        e("-N498u", "Aarón\u0009Castillo Alvarez", "#01-01-08624-5971391", "Centro", "Centro"),
        e("-N2a7a", "Úrsula Garza Lopez", "#01-01-08624-0044672", "Mainero", "Mainero"),
        e("-N2gb9", "\u00A0NÚÑEZ URIBE ÍÑIGO", "61820775849034703821", "Altavista", "Altavista"),
        e("-N2mf8", "\u00A0 \u0009", "#01-01-08624-5672248", "Benito Juárez", "Benito Juárez"),
        e("-N2sj7", " \u00A0Luis\u3000Zúñiga\u0009", "61165141116089516046", "Las Flores", "Las Flores"),
        e("-N2yn6", "\u00A0Sánchez Del Ángel\u00A0Juan-Carlos\u0009", "", "Centro", "Centro"),
        e("-N34r5", "íñigo  ortiz ibáñez \u00A0", "85573100429264643112", "Zozaya", "Zozaya"),
        e("-N3av4", "  Castillo de la Cruz\u3000Kenia", "34669385478297926518", "El Mirador", "El Mirador"),
        e("-N3gz3", " Muñiz Juan\u0009", "94981408337403491595", "Echeverría", "Echeverría"),
        e("-N3n32", "\u00A0Aarón García\u00A0Becerra", "35532229092744445961", "Infonavit", "Infonavit"),
        e("-N3t71", "Hernández Inés\u00A0", "   ", "El Mirador", "El Mirador"),
        e("-N3zb0", "RUVALCABA\u00A0AGUSTÍN  ", "15161088593687357331", "Framboyanes", "Framboyanes"),
        e("-N45ez", " Juan-Carlos\u2003Nuñez Nunez", "40696158265562856377", sinZona, "Sin zona"),
        e("-N26df", "jorge yáñez", "56719894104249501686", "Centro", "Centro"),
        e("-N2che", "\u0009NUNEZ PENA JUAN\u00A0", "42707637552900789108", "Liberal", "Liberal"),
        e("-N2ild", "\u0009Alvarez Inés", "84331697995721444996", "Zozaya", "Zozaya"),
        e("-N2opc", "   ", "72790994692658014798", "El Mirador", "El Mirador"),
        e("-N2utb", "Kenia Judith Ruvalcaba Hdz", "15605940100272800791", "Sierra Gorda", "Sierra Gorda"),
        e("-N30xa", "\u0009MA. GUADALUPE ZUNIGA", " 0101\u00A00862 4123 ", "Altavista", "Altavista"),
        e("-N3719", 304.5, 0L, "Jaumave", "Jaumave"),
        e("-N3d58", "Lopez Éder\u0009", "34343434438388420592", "Framboyanes", "Framboyanes"),
        e("-N3j97", "Zuniga\u00A0Nuñez Óscar", "36488655698904122731", sinZona, "Sin zona"),
        e("-N3pd6", "ÍÑIGO\u3000ESPINOZA LOPEZ", "23289346150503875979", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N3vh5", "   ", 0L, "Jaumave", "Jaumave"),
        e("-N41l4", "Ángel  Ruvalcaba \u00A0", "95561040509427677180", "Framboyanes", "Framboyanes"),
        e("-N47p3", " \u00A0Garza Agustín", "21921974012571328628", "Zozaya", "Zozaya"),
        e("-N28nj", "Ñeli\u00A0Sánchez Salazar", "90704808424078500361", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N2eri", " Ma. Guadalupe Álvarez", "19747486715024216073", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N2kvh", "NUÑEZ MA. GUADALUPE", "46943969664891199331", "Adelitas", "Adelitas"),
        e("-N2qzg", "GARCÍA BECERRA ÚRSULA", "96015699356713239597", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2x3f", "PEDRO LLAMAS\u00A0", "39274277280478831034", "Unidad Modelo", "Unidad Modelo"),
        e("-N337e", "\u0009ÍÑIGO NÚÑEZ ", "28526736819914728513", sinZona, "Sin zona"),
        e("-N39bd", "\u0009GÜEMES O'NEIL\u00A0AGUSTÍN", "37883331444340306144", "Adelitas", "Adelitas"),
        e("-N3ffc", "  Muñoz Íñigo", 12345L, "Unidad Modelo", "Unidad Modelo"),
        e("-N3ljb", 304.5, "84920905587328583705", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N3rna", "zuniga\u0009lópez  jorge  ", "79639980419289027919", "Centro", "Centro"),
        e("-N3xr9", " LÓPEZ\u3000MA. GUADALUPE", "10954522777052077102", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N43v8", " Agustín Chávez Uribe\u0009", "", "Liberal", "Liberal"),
        e("-N49z7", "LOPEZ  TREVIÑO\u2003ÑELI\u0009", "25298482378913811716", "Tamatán", "Tamatán"),
        e("-N2axn", "ana garza lopez  ", "#01-01-08624-5959069", "Centro", "Centro"),
        e("-N2h1m", " ÁNGEL RUVALCABA  ", "99795135870759021569", "Tamatán", "Tamatán"),
        e("-N2n5l", "\u00A0Jorge Agüero", 0L, "Centro", "Centro"),
        e("-N2t9k", "  aarón \u00A0 solís castillo", "#01-01-08624-3612078", "Teocaltiche", "Teocaltiche"),
        e("-N2zdj", "Güemes Solís\u0009Kenia  ", "   ", "Tamatán", "Tamatán"),
        e("-N35hi", "Úrsula\u0009Lara \u00A0 Salazar", null, "Centro", "Centro"),
        e("-N3blh", "  Zuniga Rosa", "61390325883485960299", "Tamatán", "Tamatán"),
        e("-N3hpg", "ÉDER\u3000ZÚÑIGA VÁZQUEZ", "05965826109664032430", "Centro", "Centro"),
        e("-N3ntf", "  TREVIÑO PEÑA\u2003JUAN-CARLOS \u00A0", "#01-01-08624-2506821", "El Mirador", "El Mirador"),
        e("-N3txe", "\u00A0Uribe\u0009Chávez  Rosa", "14967467073184066580", "Tamatán", "Tamatán"),
        e("-N401d", "López\u2003Juan-Carlos \u00A0", 12345L, "Álvaro Obregón", "Álvaro Obregón"),
        e("-N465c", "LLAMAS JORGE ", "91700180101480332387", "Jaumave", "Jaumave"),
        e("-N273s", 0L, null, "Framboyanes", "Framboyanes"),
        e("-N2d7r", "", "#01-01-08624-7666965", "Adelitas", "Adelitas"),
        e("-N2jbq", "Sin nombre", "#01-01-08624-7341648", "Ampliación Norte", "Ampliación Norte"),
        e("-N2pfp", "Úrsula\u3000Garza ", null, "Echeverría", "Echeverría"),
        e("-N2vjo", "Nunez \u00A0 Llamas María \u00A0", "78780215490740106124", "Centro", "Centro"),
        e("-N31nn", 0L, "#01-01-08624-1919579", "Infonavit", "Infonavit"),
        e("-N37rm", "ÉDER SIERRA", "", "Zozaya", "Zozaya"),
        e("-N3dvl", "  ÑELI\u2003LARA", "18130524030498518963", "Niños Héroes", "Niños Héroes"),
        e("-N3jzk", " \u00A0María\u0009Zapata", "76509519718739216766", "Altavista", "Altavista"),
        e("-N3q3j", "\u00A0ÍÑIGO  ORTIZ\u3000SOLÍS ", "61348764429975093325", "Las Flores", "Las Flores"),
        e("-N3w7i", "LLAMAS \u00A0 PENA JOSÉ", "15917169696518605109", "Zozaya", "Zozaya"),
        e("-N42bh", "SIN NOMBRE", 12345L, "Centro", "Centro"),
        e("-N48fg", "\u00A0Ñeli \u00A0 Treviño \u00A0", 12345L, "Infonavit", "Infonavit"),
        e("-N29dw", " José\u0009Uribe Pena\u00A0", "12335256308680523848", "Niños Héroes", "Niños Héroes"),
        e("-N2fhv", "\u0009INÉS ZAPATA", "49529910991091489586", "Zozaya", "Zozaya"),
        e("-N2llu", "María\u0009Peña", "06196655556086242103", "Adelitas", "Adelitas"),
        e("-N2rpt", "\u00A0ÍÑIGO  ORTIZ\u3000SOLÍS ", "54982027464230039098", "Mainero", "Mainero"),
        e("-N2xts", "Juan-Carlos\u00A0Yanez\u0009", "43132884795476922254", "Sierra Gorda", "Sierra Gorda"),
        e("-N33xr", "Treviño\u3000Zapata Zoila ", "01672674093942334728", "Jaumave", "Jaumave"),
        e("-N3a1q", " \u00A0HERNÁNDEZ XICOTÉNCATL ÚRSULA", 12345678901234567000.0, "Adelitas", "Adelitas"),
        e("-N3g5p", "\u00A0García Jorge ", "   ", "Adelitas", "Adelitas"),
        e("-N3m9o", "SIN NOMBRE", "83212949500753155406", "Echeverría", "Echeverría"),
        e("-N3sdn", "José Castillo Garza\u0009", "45071570198430807771", "Centro", "Centro"),
        e("-N3yhm", " \u00A0Nuñez\u3000Muñiz Jorge", "10346810374119426947", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N44ll", "\u0009Treviño  Hernández\u00A0José ", "67869127833062874362", "Niños Héroes", "Niños Héroes"),
        e("-N25k1", "Úrsula Güemes\u2003Nunez  ", "54745594257455578768", "Jaumave", "Jaumave"),
        e("-N2bo0", "Kenia Judith Ruvalcaba Hdz", "25100783112108966361", "El Mirador", "El Mirador"),
        e("-N2hrz", "Hernandez\u3000Xicoténcatl\u2003Ma. Guadalupe ", 0L, "Infonavit", "Infonavit"),
        e("-N2nvy", "  María\u3000López Zapata", "53972506449047041297", sinZona, "Sin zona"),
        e("-N2tzx", "Zapata\u00A0Oscar", "", "Jaumave", "Jaumave"),
        e("-N303w", "Wong\u0009Muñoz\u3000Óscar", "47229875393661332168", "Pedro Sosa", "Pedro Sosa"),
        e("-N367v", "Judith\u3000Ruvalcaba Vázquez", "74467860398441957457", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N3cbu", false, " 0101\u00A00862 4123 ", "Las Flores", "Las Flores"),
        e("-N3ift", " \u00A0PENA ÁNGEL\u00A0", "93106362115172624330", "El Mirador", "El Mirador"),
        e("-N3ojs", "Inés Peña\u0009Muñiz  ", 12345L, "Altavista", "Altavista"),
        e("-N3unr", " \u00A0Inés\u0009Chávez Núñez", "14408463458967364241", "Framboyanes", "Framboyanes"),
        e("-N40rq", "Ana Muñiz \u00A0", "86498038222758460216", "Las Flores", "Las Flores"),
        e("-N46vp", 12345L, "80425326831071445777", "Valle de Aguayo", "Valle de Aguayo"),
        e("-N27u5", "Güemes Agustín", "", "Centro", "Centro"),
        e("-N2dy4", " Aarón  Llamas\u00A0", null, "Liberal", "Liberal"),
        e("-N2k23", "Ibáñez Castillo Ángel", "86273308055924843706", "Jaumave", "Jaumave"),
        e("-N2q62", "\u00A0HERNÁNDEZ\u00A0AGUSTÍN\u00A0", "32911330731669303543", "Tamatán", "Tamatán"),
        e("-N2wa1", " Úrsula\u0009Nunez \u00A0 García", "73296368795681296544", "Centro", "Centro"),
        e("-N32e0", " Judith García", "46287576617793662549", "Centro", "Centro"),
        e("-N38hz", " \u00A0Kenia Zúñiga", "00903805112489078130", "Altavista", "Altavista"),
        e("-N3ely", null, "", "Centro", "Centro"),
        e("-N3kpx", "  Ortiz\u3000Aarón ", "", "Centro", "Centro"),
        e("-N3qtw", "uribe del ángel aarón  ", "   ", "Echeverría", "Echeverría"),
        e("-N3wxv", 0L, "11341858665339890874", "Jaumave", "Jaumave"),
        e("-N431u", " ÉDER\u0009ESPINOZA\u0009", "43492554273063867934", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N495t", "ESPINOZA\u2003SOLÍS\u2003KENIA", null, "Pedro Sosa", "Pedro Sosa"),
        e("-N2a49", "\u00A0Luis\u00A0Sánchez O'Neil\u00A0", null, "Pedro Sosa", "Pedro Sosa"),
        e("-N2g88", "Zoila\u2003Yanez", 12345L, "Zozaya", "Zozaya"),
        e("-N2mc7", "ñeli\u3000yáñez", "15809270169713656609", "Las Flores", "Las Flores"),
        e("-N2sg6", null, 12345678901234567000.0, "Centro", "Centro"),
        e("-N2yk5", " \u00A0Nuñez\u0009Zoila \u00A0", "07651498964665541239", "Jaumave", "Jaumave"),
        e("-N34o4", " Llamas Zuniga Ana", "08187032044207139419", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N3as3", "Oscar\u3000Agüero\u00A0", "53843108126451435229", "Pedro Sosa", "Pedro Sosa"),
        e("-N3gw2", "Pedro Garza\u2003Salazar\u0009", "77827259172833854134", "Altavista", "Altavista"),
        e("-N3n01", "  López\u3000Lara Juan", "51358258655013677730", "Mainero", "Mainero"),
        e("-N3t40", " \u00A0Sierra\u00A0Ortiz  Óscar", "67814319671709752429", "Benito Juárez", "Benito Juárez"),
        e("-N3z7z", " URIBE  LUIS", "40200275506174763841", "Teocaltiche", "Teocaltiche"),
        e("-N45by", "Llamas Ruvalcaba\u2003Aarón", "13122232855463670605", "Centro", "Centro"),
        e("-N26ae", "\u00A0ÓSCAR\u00A0LÓPEZ", " 0101\u00A00862 4123 ", "El Mirador", "El Mirador"),
        e("-N2ced", "ANA\u00A0PENA AGÜERO", "", "Ampliación Norte", "Ampliación Norte"),
        e("-N2iic", "ÓSCAR BECERRA GARZA ", "12411290699032021818", "Echeverría", "Echeverría"),
        e("-N2omb", " O'Neil  O'Neil Luis", "58874588263397297349", "Centro", "Centro"),
        e("-N2uqa", " \u00A0ANA  ZÚÑIGA", 12345L, "El Mirador", "El Mirador"),
        e("-N30u9", "\u0009WONG GARZA ÁNGEL\u00A0", "30350750293798981723", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N36y8", "Muñiz\u3000Ibáñez Ana", null, "Niños Héroes", "Niños Héroes"),
        e("-N3d27", "ÁLVAREZ\u0009AGUSTÍN", null, "Centro", "Centro"),
        e("-N3j66", "ÉDER CHÁVEZ\u2003ALVAREZ ", "19343919574048701920", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N3pa5", "juan\u2003agüero\u3000hernandez", null, "Echeverría", "Echeverría"),
        e("-N3ve4", "ÍÑIGO CHÁVEZ", "14909260509438040822", "Unidad Modelo", "Unidad Modelo"),
        e("-N41i3", "  Úrsula  García\u2003Xicoténcatl\u00A0", "   ", "Unidad Modelo", "Unidad Modelo"),
        e("-N47m2", "YÁÑEZ\u00A0LUIS", 12345L, "Tamatán", "Tamatán"),
        e("-N28ki", "MA. GUADALUPE \u00A0 CHÁVEZ\u2003CHÁVEZ", "#01-01-08624-1069234", "Pedro Sosa", "Pedro Sosa"),
        e("-N2eoh", "  Aarón\u2003Ortiz Muñoz\u0009", "   ", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2ksg", "Aarón\u2003Agüero Solís", "", "Ampliación Norte", "Ampliación Norte"),
        e("-N2qwf", "Muñiz Juan", "84550077808006686185", "El Mirador", "El Mirador"),
        e("-N2x0e", "INÉS\u00A0PENA  ", "03759878018814540984", "Altavista", "Altavista"),
        e("-N334d", "Kenia Judith Ruvalcaba Hdz", "27908168335585278524", "Infonavit", "Infonavit"),
        e("-N398c", "Inés Garza López\u00A0", "19212443393466516453", "Zozaya", "Zozaya"),
        e("-N3fcb", " \u00A0Ibáñez Óscar  ", "60141951346868846864", "Benito Juárez", "Benito Juárez"),
        e("-N3lga", "  Judith Peña  ", "11340423540737977217", "Centro", "Centro"),
        e("-N3rk9", "O'Neil Pedro", "86079560445037186155", "Centro", "Centro"),
        e("-N3xo8", "Castillo \u00A0 Lopez José", "61625353244510045991", "Sierra Gorda", "Sierra Gorda"),
        e("-N43s7", " \u00A0Ibáñez\u2003Pedro\u00A0", "08032375310665590336", "Jaumave", "Jaumave"),
        e("-N49w6", "\u00A0Del Ángel\u0009Zuniga Rosa\u00A0", "#01-01-08624-0485230", "Zozaya", "Zozaya"),
        e("-N2aum", "Agustín  Hernandez\u00A0Solís\u0009", "#01-01-08624-2018264", "Niños Héroes", "Niños Héroes"),
        e("-N2gyl", "", 12345L, "Unidad Modelo", "Unidad Modelo"),
        e("-N2n2k", "Juan Zúñiga\u00A0", "#01-01-08624-5277824", "Altavista", "Altavista"),
        e("-N2t6j", "Óscar\u3000Wong", " 0101\u00A00862 4123 ", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N2zai", "Rosa Ibáñez", "53353298002740093481", "Zozaya", "Zozaya"),
        e("-N35eh", "Oscar\u00A0Güemes \u00A0 Solís\u00A0", "12730236116871504242", "Altavista", "Altavista"),
        e("-N3big", " \u00A0Ma. Guadalupe Chávez\u00A0", "25388752358802713016", "Centro", "Centro"),
        e("-N3hmf", "\u00A0", "#01-01-08624-6761980", "Framboyanes", "Framboyanes"),
        e("-N3nqe", "\u0009Yáñez Ortiz Judith", "78537718471883768227", "Teocaltiche", "Teocaltiche"),
        e("-N3tud", "Ángel \u00A0 Hernández", " 0101\u00A00862 4123 ", "Mainero", "Mainero"),
        e("-N3zyc", " ÚRSULA  GARZA", " 0101\u00A00862 4123 ", "Centro", "Centro"),
        e("-N462b", " \u00A0Lara\u2003Úrsula", "#01-01-08624-0578416", "Pedro Sosa", "Pedro Sosa"),
        e("-N270r", "SALAZAR \u00A0 JOSÉ", "45276413372479603606", "Centro", "Centro"),
        e("-N2d4q", "\u00A0", "36016626233841910727", "Ampliación Norte", "Ampliación Norte"),
        e("-N2j8p", "Güemes \u00A0 Lopez Juan-Carlos", "", "Centro", "Centro"),
        e("-N2pco", "\u0009Ortiz Zapata\u3000Aarón\u00A0", "50852045107838177784", "Framboyanes", "Framboyanes"),
        e("-N2vgn", "Ana Chávez", "68579759636813490166", sinZona, "Sin zona"),
        e("-N31km", "Inés\u00A0Becerra  Muñoz ", " 0101\u00A00862 4123 ", "Benito Juárez", "Benito Juárez"),
        e("-N37ol", "NÚÑEZ\u3000SOLÍS\u00A0JUAN", "#01-01-08624-4600443", "Infonavit", "Infonavit"),
        e("-N3dsk", true, " 0101\u00A00862 4123 ", "Centro", "Centro"),
        e("-N3jwj", "  Núñez Yanez  Íñigo", "#01-01-08624-7942823", "El Mirador", "El Mirador"),
        e("-N3q0i", "\u00A0 \u0009", "50715317633362167670", "Ampliación Norte", "Ampliación Norte"),
        e("-N3w4h", "Ortiz Luis", 12345678901234567000.0, "Las Flores", "Las Flores"),
        e("-N428g", "Aarón\u2003Agüero Solís", "90181756002427178766", "El Mirador", "El Mirador"),
        e("-N48cf", "Ñeli Solís\u0009", "55710124648857616851", "El Mirador", "El Mirador"),
        e("-N29av", "\u00A0García\u2003Pena\u3000Pedro  ", "32381554262549559707", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N2feu", " \u00A0LUIS ESPINOZA", "41166343461545993893", "Unidad Modelo", "Unidad Modelo"),
        e("-N2lit", "LLAMAS ÁLVAREZ JUAN-CARLOS", null, "Altavista", "Altavista"),
        e("-N2rms", " \u00A0MA. GUADALUPE NUÑEZ", "48787265455830805168", "Benito Juárez", "Benito Juárez"),
        e("-N2xqr", "AARÓN ESPINOZA  LARA", "42745942182062623230", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N33uq", "  Xicoténcatl  Judith", null, "Álvaro Obregón", "Álvaro Obregón"),
        e("-N39yp", "Óscar\u2003Yanez  ", 12345678901234567000.0, "Infonavit", "Infonavit"),
        e("-N3g2o", "\u00A0 \u0009", "   ", "Niños Héroes", "Niños Héroes"),
        e("-N3m6n", "\u00A0Kenia Solís\u00A0Treviño", 12345L, "Adelitas", "Adelitas"),
        e("-N3sam", "PENA\u00A0SOLÍS INÉS\u0009", "", "Centro", "Centro"),
        e("-N3yel", "Ruvalcaba Jorge \u00A0", "   ", "Altavista", "Altavista"),
        e("-N44ik", "PENA  OSCAR\u00A0", "94145806876286613247", "Jaumave", "Jaumave"),
        e("-N25h0", "  BECERRA\u0009LLAMAS OSCAR \u00A0", "26894438932754733594", "Tamatán", "Tamatán"),
        e("-N2bkz", " \u00A0Úrsula  Treviño  Pena", "73428156790616346793", "El Mirador", "El Mirador"),
        e("-N2hoy", "María O'Neil \u00A0 Del Ángel ", null, "Sierra Gorda", "Sierra Gorda"),
        e("-N2nsx", "\u00A0 \u0009", " 0101\u00A00862 4123 ", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N2tww", "LÓPEZ\u00A0NUÑEZ ÍÑIGO ", "98910154120171470915", "Tamatán", "Tamatán"),
        e("-N300v", "\u0009García Zapata Ángel\u0009", "#01-01-08624-5355365", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N364u", " \u00A0úrsula zuniga", "34510665057471895049", "Pedro Sosa", "Pedro Sosa"),
        e("-N3c8t", " \u00A0LOPEZ LOPEZ \u00A0 JOSÉ", "06282898298443535350", "Niños Héroes", "Niños Héroes"),
        e("-N3ics", "  Xicoténcatl  Judith", "41719392079013539413", "Jaumave", "Jaumave"),
        e("-N3ogr", "\u00A0Treviño\u0009Hernandez\u3000Úrsula ", "21950989310559362368", "El Mirador", "El Mirador"),
        e("-N3ukq", "  María\u0009Núñez", 12345L, "Las Flores", "Las Flores"),
        e("-N40op", "LÓPEZ OSCAR  ", "96560244572865101213", "Centro", "Centro"),
        e("-N46so", "sin nombre", "69439897215920221191", "Unidad Modelo", "Unidad Modelo"),
        e("-N27r4", "\u0009Salazar\u00A0Uribe\u00A0Úrsula ", "65219739540720955938", "Centro", "Centro"),
        e("-N2dv3", "Ñeli\u0009Lara \u00A0", "45338646423286557863", "Centro", "Centro"),
        e("-N2jz2", 0L, "43637007682790132823", "Centro", "Centro"),
        e("-N2q31", false, "#01-01-08624-4167348", "Altavista", "Altavista"),
        e("-N2w70", "Uribe  Salazar Juan", "91425415934263720314", "Centro", "Centro"),
        e("-N32az", "  ÑELI XICOTÉNCATL SALAZAR", "21860353886355412322", "Álvaro Obregón", "Álvaro Obregón"),
        e("-N38ey", " \u00A0Alvarez\u2003Ma. Guadalupe  ", "27093949109758870412", "Infonavit", "Infonavit"),
        e("-N3eix", "MA. GUADALUPE DEL ÁNGEL", "14488697404795191629", "Niños Héroes", "Niños Héroes"),
        e("-N3kmw", "Ángel\u00A0Ortiz\u3000Agüero", "77460915121899894843", "Niños Héroes", "Niños Héroes"),
        e("-N3qqv", "  ESPINOZA \u00A0 LOPEZ \u00A0 JUDITH", "", "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N3wuu", "BECERRA HERNÁNDEZ\u0009ÚRSULA", "35751952291908953360", "Altavista", "Altavista"),
        e("-N42yt", "Chávez\u0009Inés", null, "Fraccionamiento Las Palmas", "Fraccionamiento Las Palmas"),
        e("-N492s", "MUÑOZ\u0009HERNANDEZ PEDRO\u0009", "60856330086620898008", "Liberal", "Liberal"),
        e("-N2a18", "  Luis\u00A0Güemes \u00A0 Hernandez", "#01-01-08624-7142868", "Altavista", "Altavista"),
        e("-N2g57", "  éder  sierra", "", "Niños Héroes", "Niños Héroes"),
        e("-N2m96", "\u00A0BECERRA ORTIZ MARÍA", "32506394047755996754", "Centro", "Centro"),
        e("-N2sd5", "José Solís", "", "Las Flores", "Las Flores"),
        e("-N2yh4", "  ANA\u3000ZAPATA", "45477949714058293578", "Unidad Modelo", "Unidad Modelo"),
        e("-N34l3", "Xicoténcatl  Güemes Juan  ", "83290154555588704098", "Pedro Sosa", "Pedro Sosa"),
        e("-N3ap2", " Muñiz O'Neil José  ", "15029856600828742201", "Pedro Sosa", "Pedro Sosa"),
        e("-N3gt1", "sin nombre", "11775858347817742870", "Jaumave", "Jaumave"),
        e("-N3mx0", "", null, "Centro", "Centro"),
        e("-N3t0z", "\u0009Ángel Muñiz", "07339237709719346087", "Jaumave", "Jaumave"),
        e("-N3z4y", "\u0009Sánchez\u3000Zúñiga  Úrsula", "17261368325764666475", "Teocaltiche", "Teocaltiche"),
        e("-N458x", "Pedro\u0009Zuniga", "53842692748315086300", "Framboyanes", "Framboyanes"),
        e("-N267d", "Sin nombre", "78880951532912490858", "Centro", "Centro"),
        e("-N2cbc", "\u00A0Jorge Vázquez", "53684974944049222284", "Mariano Matamoros", "Mariano Matamoros"),
        e("-N2ifb", "Oscar  Nunez Yáñez", "", "Framboyanes", "Framboyanes"),
        e("-N2oja", "\u00A0Zapata Agüero Oscar  ", "00805295897028014427", "Framboyanes", "Framboyanes"),
        e("-N2un9", "  Ma. Guadalupe\u2003de la Cruz Alvarez", "29803094181901165883", "Echeverría", "Echeverría"),
        e("-N30r8", "Hernández Zoila\u0009", "08021774530911399494", "Teocaltiche", "Teocaltiche"),
        e("-N36v7", "Uribe Kenia", "   ", "Las Flores", "Las Flores"),
        e("-N3cz6", "\u00A0ángel\u00A0becerra  ", " 0101\u00A00862 4123 ", "Ampliación Norte", "Ampliación Norte"),
        e("-N3j35", "Vázquez\u0009José  ", "17845091159392456374", "Mainero", "Mainero"),
        e("-N3p74", "\u00A0Oscar Wong", 12345L, "Echeverría", "Echeverría"),
        e("-N3vb3", "chávez \u00A0 chávez luis", 12345L, "Liberal", "Liberal"),
        e("-N41f2", "ZOILA MUÑIZ", "05044390578435902352", "Adelitas", "Adelitas"),
        e("-N47j1", "JUAN-CARLOS ÁLVAREZ BECERRA", null, "Centro", "Centro"),
        e("-N28hh", "Oscar Nuñez  ", "", "Centro", "Centro"),
        e("-N2elg", 12345L, "#01-01-08624-6761256", "Las Flores", "Las Flores"),
        e("-N2kpf", "Rosa\u0009García\u00A0Vázquez\u0009", " 0101\u00A00862 4123 ", "Pedro Sosa", "Pedro Sosa"),
        e("-N2qte", " \u00A0Treviño Óscar", "   ", "Centro", "Centro"),
        e("-N2wxd", "JUDITH\u0009O'NEIL\u3000LÓPEZ \u00A0", "64827400052971155893", "Tamatán", "Tamatán"),
        e("-N331c", " Pena\u00A0Del Ángel\u00A0Luis  ", "87888150402645043379", "Centro", "Centro"),
        e("-N395b", "  LOPEZ\u0009ÚRSULA ", "28090699604030233127", "Echeverría", "Echeverría"),
        e("-N3f9a", "Agustín \u00A0 Solís", "", "Liberal", "Liberal"),
        e("-N3ld9", "\u00A0", "#01-01-08624-1156194", "Teocaltiche", "Teocaltiche"),
        e("-N3rh8", "\u0009Agüero\u0009Del Ángel  Jorge\u00A0", "07021485933702322856", "Liberal", "Liberal"),
        e("-N3xl7", "Juan  Muñiz", "16237400295897681170", "Centro", "Centro"),
        e("-N43p6", "Nunez Del Ángel\u0009Éder \u00A0", "73755330097358604566", "Ampliación Norte", "Ampliación Norte"),
        e("-N49t5", "CASTILLO  ÉDER", " 0101\u00A00862 4123 ", "Ampliación Norte", "Ampliación Norte")
    )

    private fun esperadoGrande(): List<CarteraTodos.Renglon> = listOf(
        r(558, "-N2jz2", "0", "Centro · 43637007682790132823"),
        r(417, "-N273s", "0", "Framboyanes"),
        r(422, "-N31nn", "0", "Infonavit · #01-01-08624-1919579"),
        r(6, "-N35tm", "0", "Jaumave · 95580041679533820805"),
        r(465, "-N3wxv", "0", "Jaumave · 11341858665339890874"),
        r(142, "-N2o51", "0", "Liberal"),
        r(91, "-N2l4k", "0", "Valle de Aguayo · 38268313631049845905"),
        r(65, "-N2gkc", "12345", "Altavista · 91598801482534672139"),
        r(595, "-N2elg", "12345", "Las Flores · #01-01-08624-6761256"),
        r(16, "-N2prt", "12345", "Las Flores · 41845308543707642875"),
        r(454, "-N46vp", "12345", "Valle de Aguayo · 80425326831071445777"),
        r(93, "-N2xci", "304.5", "Centro"),
        r(385, "-N3719", "304.5", "Jaumave · 0"),
        r(400, "-N3ljb", "304.5", "Valle de Aguayo · 84920905587328583705"),
        r(495, "-N2ksg", "Aarón Agüero Solís", "Ampliación Norte"),
        r(529, "-N428g", "Aarón Agüero Solís", "El Mirador · 90181756002427178766"),
        r(156, "-N2wj4", "AARÓN ÁLVAREZ", "Sierra Gorda · #01-01-08624-7230025"),
        r(366, "-N498u", "Aarón Castillo Alvarez", "Centro · #01-01-08624-5971391"),
        r(361, "-N3eoz", "Aarón Castillo Alvarez", "Las Flores · 53069677489283517367"),
        r(175, "-N3zh2", "Aarón Castillo Nuñez", "Mainero · 64259893198152674835"),
        r(535, "-N2xqr", "AARÓN ESPINOZA LARA", "Álvaro Obregón · 42745942182062623230"),
        r(375, "-N3n32", "Aarón García Becerra", "Infonavit · 35532229092744445961"),
        r(138, "-N44uo", "Aarón Hernandez Güemes", "Zozaya · 71625570500811667074"),
        r(456, "-N2dy4", "Aarón Llamas", "Liberal"),
        r(120, "-N380p", "Aarón Llamas", "Teocaltiche"),
        r(191, "-N2exk", "AARÓN MUÑIZ", "Unidad Modelo · 86676890137606558199"),
        r(357, "-N2q93", "AARÓN NÚÑEZ", "Ampliación Norte · #01-01-08624-9807939"),
        r(177, "-N26jh", "aarón ortiz lopez", "Benito Juárez · 60454899008159741519"),
        r(494, "-N2eoh", "Aarón Ortiz Muñoz", "Álvaro Obregón"),
        r(157, "-N32n3", "AARÓN PEÑA", "El Mirador · 14660939887862474096"),
        r(36, "-N3ytq", "Aarón Peña Peña", "Benito Juárez · 34447613277302675967"),
        r(4, "-N2tlo", "AARÓN RUVALCABA MUÑIZ", "Valle de Aguayo"),
        r(356, "-N2k54", "aarón solís castillo", "Ampliación Norte · 12345"),
        r(408, "-N2t9k", "aarón solís castillo", "Teocaltiche · #01-01-08624-3612078"),
        r(162, "-N3x6y", "AARÓN WONG LLAMAS", "Álvaro Obregón · 95346827165351621393"),
        r(32, "-N3adu", "Agüero Castillo José", "Álvaro Obregón · 01783908143723738554"),
        r(603, "-N3rh8", "Agüero Del Ángel Jorge", "Liberal · 07021485933702322856"),
        r(72, "-N3nc5", "Agüero José", "Pedro Sosa · 33142683883098948258"),
        r(159, "-N3ev1", "Agüero Zapata Úrsula", "Álvaro Obregón · 55898088405885630612"),
        r(186, "-N3pj8", "AGUSTÍN CASTILLO", "Pedro Sosa · 31588967046766506557"),
        r(403, "-N43v8", "Agustín Chávez Uribe", "Liberal"),
        r(506, "-N2aum", "Agustín Hernandez Solís", "Niños Héroes · #01-01-08624-2018264"),
        r(174, "-N3td3", "AGUSTÍN O'NEIL CHÁVEZ", "Sierra Gorda · 12345"),
        r(601, "-N3f9a", "Agustín Solís", "Liberal"),
        r(88, "-N47y6", "AGUSTÍN TREVIÑO LÓPEZ", "Mainero · 14279020138420145092"),
        r(246, "-N36dx", "Agustín Treviño Pena", "Infonavit · 17689601191960529472"),
        r(487, "-N3d27", "ÁLVAREZ AGUSTÍN", "Centro"),
        r(180, "-N2ove", "alvarez ángel", "Mariano Matamoros · 52424032808466272291"),
        r(315, "-N468d", "Álvarez Éder", "Teocaltiche · 27313541123461274113"),
        r(381, "-N2ild", "Alvarez Inés", "Zozaya · 84331697995721444996"),
        r(562, "-N38ey", "Alvarez Ma. Guadalupe", "Infonavit · 27093949109758870412"),
        r(143, "-N2u90", "ALVAREZ NÚÑEZ ANA", "Tamatán"),
        r(128, "-N2fqy", "ÁLVAREZ ÓSCAR", "Niños Héroes · 97764845867475545633"),
        r(118, "-N2vsr", "Alvarez Uribe José", "Fraccionamiento Las Palmas · 80664075195083110266"),
        r(28, "-N2lxy", "Álvarez Yáñez Úrsula", "Fraccionamiento Las Palmas"),
        r(323, "-N3dym", "Alvarez Zapata Aarón", "Álvaro Obregón · 42423606404715126208"),
        r(249, "-N3opu", "Alvarez Zoila", "Infonavit · 12345678901234567000"),
        r(184, "-N3dba", "Ana Chávez", "Altavista · 63082846926998916213"),
        r(522, "-N2vgn", "Ana Chávez", "Sin zona · 68579759636813490166"),
        r(34, "-N3mls", "ana espinoza", "Centro · 91188093270947072196"),
        r(35, "-N3spr", "ana espinoza", "Echeverría · 94758737803658384536"),
        r(405, "-N2axn", "ana garza lopez", "Centro · #01-01-08624-5959069"),
        r(293, "-N2kyi", "ANA LOPEZ", "Centro · 83500529304322754937"),
        r(453, "-N40rq", "Ana Muñiz", "Las Flores · 86498038222758460216"),
        r(481, "-N2ced", "ANA PENA AGÜERO", "Ampliación Norte"),
        r(190, "-N28tl", "Ana Salazar", "Mainero · 0101 0862 4123"),
        r(167, "-N2mla", "ANA TREVIÑO", "Unidad Modelo · 12345"),
        r(573, "-N2yh4", "ANA ZAPATA", "Unidad Modelo · 45477949714058293578"),
        r(59, "-N3l21", "Ana Zuniga Yanez", "Framboyanes · 59098537254290337952"),
        r(484, "-N2uqa", "ANA ZÚÑIGA", "El Mirador · 12345"),
        r(353, "-N46yq", "ÁNGEL ALVAREZ", "Las Flores · 89211887220340054972"),
        r(588, "-N3cz6", "ángel becerra", "Ampliación Norte · 0101 0862 4123"),
        r(201, "-N441a", "Ángel Del Ángel", "Pedro Sosa · 53344693371681563112"),
        r(515, "-N3tud", "Ángel Hernández", "Mainero · 0101 0862 4123"),
        r(132, "-N346u", "ÁNGEL LOPEZ", "Ampliación Norte"),
        r(578, "-N3t0z", "Ángel Muñiz", "Jaumave · 07339237709719346087"),
        r(308, "-N2zgk", "ÁNGEL O'NEIL", "Mainero"),
        r(134, "-N3ges", "Ángel O'Neil Nuñez", "Centro"),
        r(564, "-N3kmw", "Ángel Ortiz Agüero", "Niños Héroes · 77460915121899894843"),
        r(171, "-N3b16", "ÁNGEL ORTIZ NUÑEZ", "Infonavit · 98746353265298071036"),
        r(390, "-N41l4", "Ángel Ruvalcaba", "Framboyanes · 95561040509427677180"),
        r(406, "-N2h1m", "ÁNGEL RUVALCABA", "Tamatán · 99795135870759021569"),
        r(23, "-N3wjm", "Ángel Ruvalcaba Garza", "Álvaro Obregón · 22831240572474985722"),
        r(14, "-N2djv", "Ángel Ruvalcaba Garza", "Jaumave · 66735077547553491891"),
        r(221, "-N37xo", "ÁNGEL URIBE GARCÍA", "Fraccionamiento Las Palmas · 27049908308977044322"),
        r(170, "-N34x7", "ÁNGEL URIBE GARCÍA", "Niños Héroes · 12894648087236000547"),
        r(255, "-N2k85", "ÁNGEL URIBE GARCÍA", "Sin zona · 12345678901234567000"),
        r(181, "-N2uzd", "ángel yanez", "Ampliación Norte"),
        r(163, "-N43ax", "Becerra Alvarez Ñeli", "Tamatán · 35055029444984304860"),
        r(312, "-N3nwg", "BECERRA CASTILLO ANA", "Fraccionamiento Las Palmas · 12345678901234567000"),
        r(240, "-N25q3", "BECERRA HERNÁNDEZ ÚRSULA", "Altavista · 52220496264205337578"),
        r(566, "-N3wuu", "BECERRA HERNÁNDEZ ÚRSULA", "Altavista · 35751952291908953360"),
        r(188, "-N41r6", "BECERRA JORGE", "Valle de Aguayo · 77969948455630516230"),
        r(543, "-N25h0", "BECERRA LLAMAS OSCAR", "Tamatán · 26894438932754733594"),
        r(313, "-N3u0f", "Becerra Ñeli", "Centro · 57696477236104802305"),
        r(571, "-N2m96", "BECERRA ORTIZ MARÍA", "Centro · 32506394047755996754"),
        r(192, "-N2l1j", "Becerra Óscar", "Centro"),
        r(373, "-N3av4", "Castillo de la Cruz Kenia", "El Mirador · 34669385478297926518"),
        r(97, "-N3lse", "castillo éder", "Tamatán · 12345678901234567000"),
        r(606, "-N49t5", "CASTILLO ÉDER", "Ampliación Norte · 0101 0862 4123"),
        r(121, "-N3e4o", "Castillo Inés", "Echeverría · #01-01-08624-3442395"),
        r(503, "-N3xo8", "Castillo Lopez José", "Sierra Gorda · 61625353244510045991"),
        r(124, "-N3wgl", "Castillo Luis", "Jaumave · 40317977565302653007"),
        r(292, "-N2euj", "CASTILLO ÑELI", "Altavista · #01-01-08624-8842880"),
        r(219, "-N2vpq", "Castillo Yáñez María", "Infonavit"),
        r(237, "-N3sjp", "CASTILLO ZUNIGA JORGE", "Pedro Sosa · 56257847613672044305"),
        r(591, "-N3vb3", "chávez chávez luis", "Liberal · 12345"),
        r(268, "-N2mi9", "chávez güemes juan-carlos", "Álvaro Obregón · #01-01-08624-0739579"),
        r(567, "-N42yt", "Chávez Inés", "Fraccionamiento Las Palmas"),
        r(85, "-N3pm9", "Chávez Judith", "Framboyanes · 94048223979339686371"),
        r(261, "-N3kvz", "Chávez Judith", "Sin zona · 27522163394252070378"),
        r(329, "-N29gx", "Chávez Lara Kenia", "Centro · 55434751325293120600"),
        r(299, "-N3lmc", "Chávez Ruvalcaba Ma. Guadalupe", "Adelitas · 66605819793871601221"),
        r(61, "-N3x9z", "CHÁVEZ URIBE ÑELI", "Altavista · #01-01-08624-1180968"),
        r(182, "-N313c", "CHÁVEZ URIBE ÑELI", "Zozaya · 55415191385659122489"),
        r(24, "-N42nl", "de la Cruz Ana", "Las Flores · 12345"),
        r(10, "-N3u9i", "de la Cruz Muñoz Jorge", "Unidad Modelo · 64323091439955248895"),
        r(214, "-N46be", "de la Cruz Oscar", "Ampliación Norte"),
        r(98, "-N3rwd", "de la Cruz Úrsula", "Echeverría · #01-01-08624-6394309"),
        r(109, "-N3hyj", "Del Ángel Aarón", "Sin zona"),
        r(318, "-N2jer", "del ángel peña inés", "Tamatán"),
        r(505, "-N49w6", "Del Ángel Zuniga Rosa", "Zozaya · #01-01-08624-0485230"),
        r(488, "-N3j66", "ÉDER CHÁVEZ ALVAREZ", "Álvaro Obregón · 19343919574048701920"),
        r(75, "-N45o2", "Éder Del Ángel", "Álvaro Obregón · 98859397665966633846"),
        r(466, "-N431u", "ÉDER ESPINOZA", "Fraccionamiento Las Palmas · 43492554273063867934"),
        r(213, "-N407f", "Éder Hernández Ruvalcaba", "Mainero · 0101 0862 4123"),
        r(115, "-N2dgu", "Éder Muñoz Vázquez", "Echeverría · 58289152074524940066"),
        r(254, "-N2e46", "Éder Peña Muñoz", "Tamatán · 12345"),
        r(570, "-N2g57", "éder sierra", "Niños Héroes"),
        r(423, "-N37rm", "ÉDER SIERRA", "Zozaya"),
        r(55, "-N2wm5", "ÉDER URIBE", "Centro"),
        r(193, "-N2r5i", "ÉDER URIBE", "Mariano Matamoros · 29548320208241903604"),
        r(412, "-N3hpg", "ÉDER ZÚÑIGA VÁZQUEZ", "Centro · 05965826109664032430"),
        r(565, "-N3qqv", "ESPINOZA LOPEZ JUDITH", "Fraccionamiento Las Palmas"),
        r(467, "-N495t", "ESPINOZA SOLÍS KENIA", "Pedro Sosa"),
        r(559, "-N2q31", "false", "Altavista · #01-01-08624-4167348"),
        r(338, "-N3sgo", "false", "Álvaro Obregón"),
        r(232, "-N2xzu", "false", "Infonavit · 37617480334177866023"),
        r(449, "-N3cbu", "false", "Las Flores · 0101 0862 4123"),
        r(92, "-N2r8j", "false", "Tamatán · 18757051121887421356"),
        r(395, "-N2qzg", "GARCÍA BECERRA ÚRSULA", "Álvaro Obregón · 96015699356713239597"),
        r(437, "-N3g5p", "García Jorge", "Adelitas"),
        r(351, "-N3uqs", "García Juan", "Valle de Aguayo · 08750308730735776740"),
        r(209, "-N3brj", "garcía maría", "Altavista · 16196388500560374422"),
        r(245, "-N309y", "garcía maría", "Ampliación Norte · 16344669693257607811"),
        r(220, "-N31tp", "garcía maría", "Centro"),
        r(257, "-N2wg3", "García Oscar", "El Mirador · 12345"),
        r(531, "-N29av", "García Pena Pedro", "Álvaro Obregón · 32381554262549559707"),
        r(548, "-N300v", "García Zapata Ángel", "Álvaro Obregón · #01-01-08624-5355365"),
        r(280, "-N2ioe", "Garza Agustín", "Valle de Aguayo · 20779608909016979510"),
        r(391, "-N47p3", "Garza Agustín", "Zozaya · 21921974012571328628"),
        r(247, "-N3chw", "Garza Juan", "El Mirador · #01-01-08624-6686487"),
        r(46, "-N3irx", "Garza Luis", "Las Flores · 97632046653650627985"),
        r(125, "-N42kk", "GARZA OSCAR", "Álvaro Obregón"),
        r(276, "-N3ze1", "Garza Zúñiga Kenia", "Benito Juárez · 98983483208732413747"),
        r(455, "-N27u5", "Güemes Agustín", "Centro"),
        r(51, "-N2869", "Güemes Ángel", "Niños Héroes · 12345678901234567000"),
        r(19, "-N383q", "GÜEMES LLAMAS ÉDER", "Teocaltiche"),
        r(520, "-N2j8p", "Güemes Lopez Juan-Carlos", "Centro"),
        r(398, "-N39bd", "GÜEMES O'NEIL AGUSTÍN", "Adelitas · 37883331444340306144"),
        r(409, "-N2zdj", "Güemes Solís Kenia", "Tamatán"),
        r(298, "-N3fid", "Güemes Úrsula", "Álvaro Obregón · 41258706812328578086"),
        r(274, "-N3n63", "güemes wong óscar", "Sierra Gorda · 82477459627551692219"),
        r(301, "-N3xua", "Hernandez Agustín", "Liberal · #01-01-08624-5812503"),
        r(458, "-N2q62", "HERNÁNDEZ AGUSTÍN", "Tamatán · 32911330731669303543"),
        r(41, "-N2o82", "HERNANDEZ CHÁVEZ KENIA", "Niños Héroes"),
        r(317, "-N2das", "hernández hernández aarón", "Las Flores · 54713380076785019426"),
        r(236, "-N3mfq", "HERNÁNDEZ IBÁÑEZ JUDITH", "Álvaro Obregón · 12345"),
        r(350, "-N3omt", "Hernandez Ibáñez Rosa", "Ampliación Norte · 22517259520662226049"),
        r(376, "-N3t71", "Hernández Inés", "El Mirador"),
        r(227, "-N48li", "Hernandez Juan-Carlos", "Centro · 97351357425123024834"),
        r(40, "-N2i43", "hernández nuñez maría", "Altavista"),
        r(126, "-N48oj", "hernandez óscar", "Liberal · 08538029824535941071"),
        r(70, "-N3b47", "HERNÁNDEZ OSCAR", "Liberal · 87817402696436453309"),
        r(444, "-N2hrz", "Hernandez Xicoténcatl Ma. Guadalupe", "Infonavit · 0"),
        r(436, "-N3a1q", "HERNÁNDEZ XICOTÉNCATL ÚRSULA", "Adelitas · 12345678901234567000"),
        r(586, "-N30r8", "Hernández Zoila", "Teocaltiche · 08021774530911399494"),
        r(457, "-N2k23", "Ibáñez Castillo Ángel", "Jaumave · 86273308055924843706"),
        r(80, "-N2v2e", "Ibáñez Ma. Guadalupe", "El Mirador · 51320469441240483105"),
        r(500, "-N3fcb", "Ibáñez Óscar", "Benito Juárez · 60141951346868846864"),
        r(504, "-N43s7", "Ibáñez Pedro", "Jaumave · 08032375310665590336"),
        r(523, "-N31km", "Inés Becerra Muñoz", "Benito Juárez · 0101 0862 4123"),
        r(73, "-N3tg4", "Inés Becerra Muñoz", "Liberal · 0101 0862 4123"),
        r(149, "-N3uwu", "Inés Castillo Núñez", "Mariano Matamoros · 54857459071272083481"),
        r(452, "-N3unr", "Inés Chávez Núñez", "Framboyanes · 14408463458967364241"),
        r(309, "-N35kj", "Inés Del Ángel Ortiz", "Centro · 69765512202957831502"),
        r(136, "-N3smq", "INÉS GARCÍA", "Framboyanes · 94637696935116910498"),
        r(499, "-N398c", "Inés Garza López", "Zozaya · 19212443393466516453"),
        r(497, "-N2x0e", "INÉS PENA", "Altavista · 03759878018814540984"),
        r(451, "-N3ojs", "Inés Peña Muñiz", "Altavista · 12345"),
        r(60, "-N3r60", "Inés Sánchez", "Liberal · 01199550362535581883"),
        r(106, "-N2zmm", "Inés Sierra", "Tamatán · 89838143314739675399"),
        r(77, "-N2cqh", "Inés Yanez Pena", "Unidad Modelo · 12345"),
        r(431, "-N2fhv", "INÉS ZAPATA", "Zozaya · 49529910991091489586"),
        r(256, "-N2qc4", "Íñigo Becerra", "Altavista · 89713009682613793773"),
        r(197, "-N3fle", "Íñigo Becerra López", "Zozaya"),
        r(490, "-N3ve4", "ÍÑIGO CHÁVEZ", "Unidad Modelo · 14909260509438040822"),
        r(296, "-N33af", "Íñigo Espinoza García", "Sin zona · 38092085270807077366"),
        r(388, "-N3pd6", "ÍÑIGO ESPINOZA LOPEZ", "Fraccionamiento Las Palmas · 23289346150503875979"),
        r(5, "-N2zpn", "Íñigo Hernandez Pena", "Centro · 03051714636660377078"),
        r(7, "-N3bxl", "Íñigo Hernandez Pena", "Tamatán · 67383641590223705132"),
        r(8, "-N3i1k", "Íñigo Hernandez Pena", "Teocaltiche · 37122135100845415727"),
        r(397, "-N337e", "ÍÑIGO NÚÑEZ", "Sin zona · 28526736819914728513"),
        r(372, "-N34r5", "íñigo ortiz ibáñez", "Zozaya · 85573100429264643112"),
        r(426, "-N3q3j", "ÍÑIGO ORTIZ SOLÍS", "Las Flores · 61348764429975093325"),
        r(433, "-N2rpt", "ÍÑIGO ORTIZ SOLÍS", "Mainero · 54982027464230039098"),
        r(365, "-N434v", "íñigo yanez lara", "Altavista"),
        r(78, "-N2iug", "Íñigo Zapata", "Tamatán · 46988958276720753088"),
        r(407, "-N2n5l", "Jorge Agüero", "Centro · 0"),
        r(38, "-N25w5", "JORGE CHÁVEZ YÁÑEZ", "Echeverría · 32878520676671017961"),
        r(235, "-N3gbr", "Jorge Hernández", "Las Flores · #01-01-08624-4307966"),
        r(582, "-N2cbc", "Jorge Vázquez", "Mariano Matamoros · 53684974944049222284"),
        r(52, "-N2ea8", "jorge wong", "Álvaro Obregón"),
        r(172, "-N3h55", "jorge wong", "Mariano Matamoros · 89225505495419750229"),
        r(90, "-N2f0l", "Jorge Yanez Del Ángel", "Fraccionamiento Las Palmas · 0101 0862 4123"),
        r(379, "-N26df", "jorge yáñez", "Centro · 56719894104249501686"),
        r(161, "-N3r2z", "Jorge Yáñez Alvarez", "Sin zona"),
        r(86, "-N3vq8", "José Agüero", "Tamatán · 0101 0862 4123"),
        r(439, "-N3sdn", "José Castillo Garza", "Centro · 45071570198430807771"),
        r(355, "-N2e15", "José García Zapata", "Sin zona · 12345678901234567000"),
        r(176, "-N45l1", "José Güemes Hernández", "Altavista · 41900380510449051393"),
        r(148, "-N3osv", "José Hernandez Yáñez", "Adelitas · 12345"),
        r(284, "-N374a", "José Hernandez Yáñez", "Mainero · 67712250955810761257"),
        r(76, "-N26mi", "JOSÉ LÓPEZ MUÑIZ", "Centro · 45398331716091763971"),
        r(71, "-N3h86", "JOSÉ O'NEIL", "Las Flores · 74518778942008790336"),
        r(316, "-N276t", "JOSÉ SALAZAR", "Álvaro Obregón · 0101 0862 4123"),
        r(572, "-N2sd5", "José Solís", "Las Flores"),
        r(169, "-N2yt8", "José Treviño Ruvalcaba", "Tamatán · 10710626322959659835"),
        r(430, "-N29dw", "José Uribe Pena", "Niños Héroes · 12335256308680523848"),
        r(489, "-N3pa5", "juan agüero hernandez", "Echeverría"),
        r(278, "-N26gg", "Juan Álvarez", "Adelitas · 45750984940304242005"),
        r(352, "-N40ur", "JUAN CHÁVEZ ÁLVAREZ", "Niños Héroes · 44167489297573432856"),
        r(178, "-N2cng", "JUAN ESPINOZA", "Benito Juárez · 32369637682160930615"),
        r(110, "-N3o2i", "Juan García", "Framboyanes · 12345"),
        r(291, "-N28qk", "JUAN GARZA PEÑA", "Centro"),
        r(31, "-N349v", "Juan Lara", "Centro · 81670163236651453360"),
        r(107, "-N35ql", "Juan Lara Solís", "Mariano Matamoros · 27616767395155765565"),
        r(211, "-N3nzh", "juan llamas xicoténcatl", "Unidad Modelo · #01-01-08624-8321794"),
        r(604, "-N3xl7", "Juan Muñiz", "Centro · 16237400295897681170"),
        r(508, "-N2n2k", "Juan Zúñiga", "Altavista · #01-01-08624-5277824"),
        r(122, "-N3k8n", "JUAN-CARLOS ÁLVAREZ BECERRA", "Altavista"),
        r(593, "-N47j1", "JUAN-CARLOS ÁLVAREZ BECERRA", "Centro"),
        r(44, "-N36jz", "JUAN-CARLOS LARA NÚÑEZ", "Jaumave · #01-01-08624-2571432"),
        r(339, "-N3ykn", "Juan-Carlos López Sánchez", "Mariano Matamoros"),
        r(378, "-N45ez", "Juan-Carlos Nuñez Nunez", "Sin zona · 40696158265562856377"),
        r(119, "-N31wq", "Juan-Carlos Nuñez Vázquez", "Fraccionamiento Las Palmas · 36902367087594528329"),
        r(328, "-N48ih", "Juan-Carlos Ruvalcaba Hernandez", "Liberal · 50216748349212322504"),
        r(434, "-N2xts", "Juan-Carlos Yanez", "Sierra Gorda · 43132884795476922254"),
        r(231, "-N2rvv", "JUAN-CARLOS YÁÑEZ YANEZ", "Sierra Gorda · #01-01-08624-7872625"),
        r(460, "-N32e0", "Judith García", "Centro · 46287576617793662549"),
        r(330, "-N2fkw", "judith güemes garcía", "Centro"),
        r(277, "-N45i0", "Judith Lopez", "Pedro Sosa · 91893277221809216960"),
        r(598, "-N2wxd", "JUDITH O'NEIL LÓPEZ", "Tamatán · 64827400052971155893"),
        r(253, "-N2807", "JUDITH O'NEIL VÁZQUEZ", "Jaumave · 02718269397842495181"),
        r(501, "-N3lga", "Judith Peña", "Centro · 11340423540737977217"),
        r(448, "-N367v", "Judith Ruvalcaba Vázquez", "Valle de Aguayo · 74467860398441957457"),
        r(210, "-N3hvi", "JUDITH SALAZAR", "Ampliación Norte · 52085707133458627486"),
        r(67, "-N2ssa", "JUDITH SALAZAR", "Las Flores"),
        r(251, "-N40xs", "JUDITH SALAZAR", "Sin zona"),
        r(332, "-N2rsu", "Kenia Chávez", "Centro · 61142491552430100268"),
        r(153, "-N2e77", "KENIA GARCÍA", "Álvaro Obregón · #01-01-08624-1687638"),
        r(39, "-N2c04", "Kenia Judith Ruvalcaba Hdz", "Altavista · 80925843735666698016"),
        r(37, "-N44xp", "Kenia Judith Ruvalcaba Hdz", "Álvaro Obregón · 76095672263791513971"),
        r(154, "-N2kb6", "Kenia Judith Ruvalcaba Hdz", "Benito Juárez · 0"),
        r(285, "-N3d89", "Kenia Judith Ruvalcaba Hdz", "Echeverría · 32572619025157316389"),
        r(443, "-N2bo0", "Kenia Judith Ruvalcaba Hdz", "El Mirador · 25100783112108966361"),
        r(498, "-N334d", "Kenia Judith Ruvalcaba Hdz", "Infonavit · 27908168335585278524"),
        r(383, "-N2utb", "Kenia Judith Ruvalcaba Hdz", "Sierra Gorda · 15605940100272800791"),
        r(144, "-N30cz", "KENIA LÓPEZ", "Echeverría · 12345678901234567000"),
        r(103, "-N2hap", "KENIA ORTIZ", "Centro · 44506829199161832516"),
        r(223, "-N3k5m", "kenia ruvalcaba pena", "Centro · #01-01-08624-4930489"),
        r(84, "-N3jia", "Kenia Salazar", "Centro · 70808729250300038879"),
        r(354, "-N27x6", "Kenia Salazar", "Unidad Modelo · 12345678901234567000"),
        r(105, "-N2tin", "Kenia Salazar", "Valle de Aguayo"),
        r(194, "-N2x9h", "KENIA SIERRA", "Echeverría · 66324862401219141745"),
        r(539, "-N3m6n", "Kenia Solís Treviño", "Adelitas · 12345"),
        r(461, "-N38hz", "Kenia Zúñiga", "Altavista · 00903805112489078130"),
        r(229, "-N2fnx", "Lara Güemes Juan-Carlos", "Centro · 75783649308815997880"),
        r(327, "-N42ei", "lara íñigo", "Sin zona"),
        r(89, "-N28wm", "LARA JORGE", "Jaumave · #01-01-08624-7152621"),
        r(517, "-N462b", "Lara Úrsula", "Pedro Sosa · #01-01-08624-0578416"),
        r(533, "-N2lit", "LLAMAS ÁLVAREZ JUAN-CARLOS", "Altavista"),
        r(12, "-N46hg", "Llamas Chávez Óscar", "Adelitas · 52622268095433732159"),
        r(416, "-N465c", "LLAMAS JORGE", "Jaumave · 91700180101480332387"),
        r(427, "-N3w7i", "LLAMAS PENA JOSÉ", "Zozaya · 15917169696518605109"),
        r(479, "-N45by", "Llamas Ruvalcaba Aarón", "Centro · 13122232855463670605"),
        r(473, "-N34o4", "Llamas Zuniga Ana", "Fraccionamiento Las Palmas · 08187032044207139419"),
        r(208, "-N35nk", "Lopez Agustín", "Sierra Gorda"),
        r(386, "-N3d58", "Lopez Éder", "Framboyanes · 34343434438388420592"),
        r(321, "-N31qo", "lópez güemes éder", "Infonavit · 16741554348199160961"),
        r(168, "-N2sp9", "Lopez Inés", "El Mirador · 12345"),
        r(54, "-N2qi6", "Lopez Íñigo", "Adelitas · 11762221599261338633"),
        r(288, "-N3vk6", "López Juan", "Tamatán"),
        r(415, "-N401d", "López Juan-Carlos", "Álvaro Obregón · 12345"),
        r(476, "-N3n01", "López Lara Juan", "Mainero · 51358258655013677730"),
        r(550, "-N3c8t", "LOPEZ LOPEZ JOSÉ", "Niños Héroes · 06282898298443535350"),
        r(165, "-N2adc", "López Ma. Guadalupe", "Centro · 77183623909555013983"),
        r(63, "-N49hx", "López Ma. Guadalupe", "Centro"),
        r(25, "-N48rk", "López Ma. Guadalupe", "Zozaya"),
        r(402, "-N3xr9", "LÓPEZ MA. GUADALUPE", "Álvaro Obregón · 10954522777052077102"),
        r(547, "-N2tww", "LÓPEZ NUÑEZ ÍÑIGO", "Tamatán · 98910154120171470915"),
        r(554, "-N40op", "LÓPEZ OSCAR", "Centro · 96560244572865101213"),
        r(50, "-N477t", "Lopez Pedro", "Ampliación Norte · 02111941022799767543"),
        r(20, "-N3e7p", "LOPEZ PEDRO", "El Mirador · #01-01-08624-8847692"),
        r(314, "-N404e", "LÓPEZ PENA AARÓN", "Álvaro Obregón"),
        r(131, "-N2y2v", "Lopez Rosa", "El Mirador · 08457701927387895386"),
        r(404, "-N49z7", "LOPEZ TREVIÑO ÑELI", "Tamatán · 25298482378913811716"),
        r(600, "-N395b", "LOPEZ ÚRSULA", "Echeverría · 28090699604030233127"),
        r(83, "-N3deb", "Lopez Vázquez Ñeli", "Zozaya · 99582372651616805855"),
        r(243, "-N2o20", "Lopez Vázquez Ñeli", "Sin zona · 89366793854703135227"),
        r(187, "-N3vn7", "LUIS ÁLVAREZ HERNANDEZ", "Framboyanes · 12345678901234567000"),
        r(259, "-N38o1", "Luis Chávez Garza", "Valle de Aguayo"),
        r(532, "-N2feu", "LUIS ESPINOZA", "Unidad Modelo · 41166343461545993893"),
        r(269, "-N2sm8", "LUIS GARZA", "Altavista · 01743806180252963834"),
        r(275, "-N3ta2", "Luis Güemes", "Echeverría · 12345"),
        r(295, "-N2x6g", "Luis Güemes", "Pedro Sosa · 0101 0862 4123"),
        r(569, "-N2a18", "Luis Güemes Hernandez", "Altavista · #01-01-08624-7142868"),
        r(155, "-N2qf5", "LUIS HERNÁNDEZ", "Echeverría · 88232684372193292342"),
        r(358, "-N2wd2", "LUIS LÓPEZ", "Altavista · 12345"),
        r(305, "-N2h4n", "Luis Núñez", "Echeverría · 33942600004037133024"),
        r(183, "-N377b", "Luis Núñez", "Liberal · 12345678901234567000"),
        r(189, "-N47v5", "Luis Nuñez Llamas", "Adelitas"),
        r(140, "-N2bx3", "Luis Nuñez Llamas", "Tamatán · 67789150593353480140"),
        r(289, "-N41o5", "luis sánchez", "Centro · 96107463854193859497"),
        r(468, "-N2a49", "Luis Sánchez O'Neil", "Pedro Sosa"),
        r(33, "-N3ght", "Luis Sánchez O'Neil", "Unidad Modelo · 89242923954401747931"),
        r(370, "-N2sj7", "Luis Zúñiga", "Las Flores · 61165141116089516046"),
        r(393, "-N2eri", "Ma. Guadalupe Álvarez", "Mariano Matamoros · 19747486715024216073"),
        r(239, "-N44rn", "Ma. Guadalupe Álvarez", "Tamatán"),
        r(512, "-N3big", "Ma. Guadalupe Chávez", "Centro · 25388752358802713016"),
        r(493, "-N28ki", "MA. GUADALUPE CHÁVEZ CHÁVEZ", "Pedro Sosa · #01-01-08624-1069234"),
        r(585, "-N2un9", "Ma. Guadalupe de la Cruz Alvarez", "Echeverría · 29803094181901165883"),
        r(563, "-N3eix", "MA. GUADALUPE DEL ÁNGEL", "Niños Héroes · 14488697404795191629"),
        r(0, "-N255s", "Ma. Guadalupe Hernandez Agüero", "Echeverría"),
        r(123, "-N3qcm", "ma. guadalupe lopez hernández", "Mariano Matamoros · 66991620837657737593"),
        r(303, "-N4a28", "Ma. Guadalupe Lopez Wong", "Altavista · 20301534351866396731"),
        r(241, "-N2bu2", "Ma. Guadalupe Nunez Muñiz", "Las Flores"),
        r(534, "-N2rms", "MA. GUADALUPE NUÑEZ", "Benito Juárez · 48787265455830805168"),
        r(228, "-N29jy", "Ma. Guadalupe Núñez Lara", "Centro · 67922398132811844597"),
        r(340, "-N44om", "MA. GUADALUPE PEÑA PEÑA", "Framboyanes · 73631518313556874649"),
        r(304, "-N2b0o", "MA. GUADALUPE YANEZ", "Teocaltiche · 12345"),
        r(212, "-N3u3g", "MA. GUADALUPE ZAPATA", "Mainero"),
        r(384, "-N30xa", "MA. GUADALUPE ZUNIGA", "Altavista · 0101 0862 4123"),
        r(133, "-N3aat", "Ma. Guadalupe Zúñiga", "Tamatán · 77587631895993017780"),
        r(87, "-N41u7", "MARÍA ALVAREZ BECERRA", "Centro · 66920333742240015957"),
        r(244, "-N2u5z", "María Becerra", "Centro · 0101 0862 4123"),
        r(341, "-N25n2", "María de la Cruz Ibáñez", "Mainero · #01-01-08624-2005145"),
        r(202, "-N4a59", "María Hernandez", "Sierra Gorda · 01740481505497238532"),
        r(445, "-N2nvy", "María López Zapata", "Sin zona · 53972506449047041297"),
        r(553, "-N3ukq", "María Núñez", "Las Flores · 12345"),
        r(286, "-N3jc8", "María Nuñez García", "Mainero · 83237263964295989105"),
        r(545, "-N2hoy", "María O'Neil Del Ángel", "Sierra Gorda"),
        r(215, "-N279u", "María Ortiz Muñiz", "El Mirador · 93786027894505525170"),
        r(432, "-N2llu", "María Peña", "Adelitas · 06196655556086242103"),
        r(30, "-N2y5w", "MARÍA RUVALCABA GARZA", "El Mirador · #01-01-08624-4336961"),
        r(42, "-N2uc1", "maría treviño", "Centro"),
        r(326, "-N3waj", "María Wong", "Framboyanes · 0101 0862 4123"),
        r(425, "-N3jzk", "María Zapata", "Altavista · 76509519718739216766"),
        r(325, "-N3q6k", "MUÑIZ GÜEMES MARÍA", "Teocaltiche · 63882504569715101583"),
        r(486, "-N36y8", "Muñiz Ibáñez Ana", "Niños Héroes"),
        r(374, "-N3gz3", "Muñiz Juan", "Echeverría · 94981408337403491595"),
        r(496, "-N2qwf", "Muñiz Juan", "El Mirador · 84550077808006686185"),
        r(575, "-N3ap2", "Muñiz O'Neil José", "Pedro Sosa · 15029856600828742201"),
        r(568, "-N492s", "MUÑOZ HERNANDEZ PEDRO", "Liberal · 60856330086620898008"),
        r(9, "-N3o5j", "MUÑOZ HERNANDEZ PEDRO", "Niños Héroes · 74324574110089890844"),
        r(146, "-N3ckx", "Muñoz Inés", "Tamatán · 70440652230371518741"),
        r(399, "-N3ffc", "Muñoz Íñigo", "Unidad Modelo · 12345"),
        r(203, "-N2b3p", "MUÑOZ SIERRA MA. GUADALUPE", "Liberal · 92391928760777228181"),
        r(217, "-N2jhs", "nunez álvarez juan-carlos", "Benito Juárez · 63077638685027108307"),
        r(605, "-N43p6", "Nunez Del Ángel Éder", "Ampliación Norte · 73755330097358604566"),
        r(421, "-N2vjo", "Nunez Llamas María", "Centro · 78780215490740106124"),
        r(53, "-N2ke7", "NUNEZ LLAMAS ÓSCAR", "Unidad Modelo · 94576010074483254981"),
        r(380, "-N2che", "NUNEZ PENA JUAN", "Liberal · 42707637552900789108"),
        r(264, "-N437w", "Núñez Aarón", "Centro · 0101 0862 4123"),
        r(394, "-N2kvh", "NUÑEZ MA. GUADALUPE", "Adelitas · 46943969664891199331"),
        r(310, "-N3boi", "nuñez maría", "Mainero · 84765501959166146641"),
        r(158, "-N38r2", "Nuñez Muñiz Jorge", "Centro · 61938111821537975616"),
        r(440, "-N3yhm", "Nuñez Muñiz Jorge", "Fraccionamiento Las Palmas · 10346810374119426947"),
        r(334, "-N340s", "Núñez Ortiz Rosa", "Ampliación Norte · 70782765298557145037"),
        r(129, "-N2lux", "Núñez Ortiz Rosa", "Benito Juárez · 20113039395530164650"),
        r(300, "-N3rqb", "Núñez Ortiz Rosa", "Las Flores"),
        r(524, "-N37ol", "NÚÑEZ SOLÍS JUAN", "Infonavit · #01-01-08624-4600443"),
        r(368, "-N2gb9", "NÚÑEZ URIBE ÍÑIGO", "Altavista · 61820775849034703821"),
        r(526, "-N3jwj", "Núñez Yanez Íñigo", "El Mirador · #01-01-08624-7942823"),
        r(472, "-N2yk5", "Nuñez Zoila", "Jaumave · 07651498964665541239"),
        r(252, "-N471r", "Núñez Zoila", "Altavista · 0101 0862 4123"),
        r(238, "-N3yno", "NUÑEZ ZUNIGA ANA", "Sin zona · 60987391820801127737"),
        r(248, "-N3ilv", "ÑELI ALVAREZ ALVAREZ", "Ampliación Norte · #01-01-08624-0094621"),
        r(139, "-N25t4", "Ñeli Güemes Del Ángel", "Jaumave · 09166915679444282726"),
        r(258, "-N32k2", "Ñeli Hernandez", "Centro · 49061980261099289411"),
        r(557, "-N2dv3", "Ñeli Lara", "Centro · 45338646423286557863"),
        r(424, "-N3dvl", "ÑELI LARA", "Niños Héroes · 18130524030498518963"),
        r(233, "-N343t", "Ñeli Lara Del Ángel", "Álvaro Obregón · 12345678901234567000"),
        r(64, "-N2agd", "Ñeli Lara Del Ángel", "Mainero · 63147805545012082856"),
        r(79, "-N2oyf", "Ñeli Lara Del Ángel", "Mainero · #01-01-08624-2271859"),
        r(11, "-N40dh", "Ñeli Lara Del Ángel", "Valle de Aguayo · 47368176585774244064"),
        r(336, "-N3g8q", "Ñeli Muñoz Nunez", "Zozaya · 89284824319918166476"),
        r(337, "-N3mcp", "ÑELI PEÑA", "Framboyanes · 12345"),
        r(392, "-N28nj", "Ñeli Sánchez Salazar", "Mariano Matamoros · 90704808424078500361"),
        r(530, "-N48cf", "Ñeli Solís", "El Mirador · 55710124648857616851"),
        r(164, "-N49ew", "Ñeli Solís de la Cruz", "Infonavit · #01-01-08624-3433256"),
        r(348, "-N3cev", "Ñeli Solís Solís", "Sin zona · 0101 0862 4123"),
        r(360, "-N38l0", "ÑELI SOLÍS ZAPATA", "Benito Juárez · 0101 0862 4123"),
        r(319, "-N2piq", "ÑELI SOLÍS ZAPATA", "Jaumave · 27812753213822567730"),
        r(429, "-N48fg", "Ñeli Treviño", "Infonavit · 12345"),
        r(561, "-N32az", "ÑELI XICOTÉNCATL SALAZAR", "Álvaro Obregón · 21860353886355412322"),
        r(302, "-N43y9", "Ñeli Xicoténcatl Xicoténcatl", "Tamatán · #01-01-08624-3118799"),
        r(470, "-N2mc7", "ñeli yáñez", "Las Flores · 15809270169713656609"),
        r(82, "-N37ac", "Ñeli Zúñiga Agüero", "El Mirador · 0"),
        r(483, "-N2omb", "O'Neil O'Neil Luis", "Centro · 58874588263397297349"),
        r(502, "-N3rk9", "O'Neil Pedro", "Centro · 86079560445037186155"),
        r(347, "-N36aw", "O'Neil Pedro", "Liberal"),
        r(463, "-N3kpx", "Ortiz Aarón", "Centro"),
        r(49, "-N413u", "ORTIZ LARA ÚRSULA", "El Mirador · 98067166002043392129"),
        r(224, "-N3q9l", "Ortiz López Rosa", "Adelitas · #01-01-08624-0254660"),
        r(528, "-N3w4h", "Ortiz Luis", "Las Flores · 12345678901234567000"),
        r(521, "-N2pco", "Ortiz Zapata Aarón", "Framboyanes · 50852045107838177784"),
        r(474, "-N3as3", "Oscar Agüero", "Pedro Sosa · 53843108126451435229"),
        r(160, "-N3kz0", "Óscar Agüero Becerra", "Valle de Aguayo"),
        r(13, "-N27fw", "Oscar Agüero Treviño", "Álvaro Obregón · 85174661671228950493"),
        r(297, "-N39ee", "ÓSCAR BECERRA", "Ampliación Norte · 08086966995756335743"),
        r(482, "-N2iic", "ÓSCAR BECERRA GARZA", "Echeverría · 12411290699032021818"),
        r(94, "-N33gh", "OSCAR DE LA CRUZ", "Zozaya · 09526015034038864534"),
        r(320, "-N2vmp", "Oscar Espinoza", "Centro · 24524314389468673857"),
        r(511, "-N35eh", "Oscar Güemes Solís", "Altavista · 12730236116871504242"),
        r(480, "-N26ae", "ÓSCAR LÓPEZ", "El Mirador · 0101 0862 4123"),
        r(583, "-N2ifb", "Oscar Nunez Yáñez", "Framboyanes"),
        r(594, "-N28hh", "Oscar Nuñez", "Centro"),
        r(135, "-N3mir", "OSCAR NUÑEZ", "Álvaro Obregón"),
        r(590, "-N3p74", "Oscar Wong", "Echeverría · 12345"),
        r(344, "-N2nyz", "Óscar Wong", "Adelitas · 63354454789995396609"),
        r(509, "-N2t6j", "Óscar Wong", "Mariano Matamoros · 0101 0862 4123"),
        r(537, "-N39yp", "Óscar Yanez", "Infonavit · 12345678901234567000"),
        r(205, "-N2nbn", "ÓSCAR YÁÑEZ HERNANDEZ", "Jaumave · 0101 0862 4123"),
        r(198, "-N3lpd", "oscar zapata treviño", "Centro · 12345"),
        r(475, "-N3gw2", "Pedro Garza Salazar", "Altavista · 77827259172833854134"),
        r(396, "-N2x3f", "PEDRO LLAMAS", "Unidad Modelo · 39274277280478831034"),
        r(101, "-N4a8a", "PEDRO LÓPEZ", "Sierra Gorda · 12345678901234567000"),
        r(199, "-N3rtc", "PEDRO URIBE CHÁVEZ", "Mainero"),
        r(45, "-N3cny", "PEDRO URIBE CHÁVEZ", "Pedro Sosa · 93464850324520636729"),
        r(206, "-N2tfm", "Pedro Yanez", "Sierra Gorda · #01-01-08624-6829189"),
        r(580, "-N458x", "Pedro Zuniga", "Framboyanes · 53842692748315086300"),
        r(450, "-N3ift", "PENA ÁNGEL", "El Mirador · 93106362115172624330"),
        r(599, "-N331c", "Pena Del Ángel Luis", "Centro · 87888150402645043379"),
        r(1, "-N2b9r", "Pena Kenia", "Centro"),
        r(47, "-N3ovw", "pena muñiz juan-carlos", "Sin zona"),
        r(542, "-N44ik", "PENA OSCAR", "Jaumave · 94145806876286613247"),
        r(540, "-N3sam", "PENA SOLÍS INÉS", "Centro"),
        r(179, "-N2irf", "Peña Ñeli", "Altavista · #01-01-08624-6728079"),
        r(225, "-N3wdk", "PEÑA PEÑA ROSA", "Jaumave · 67591903142686020917"),
        r(596, "-N2kpf", "Rosa García Vázquez", "Pedro Sosa · 0101 0862 4123"),
        r(510, "-N2zai", "Rosa Ibáñez", "Zozaya · 53353298002740093481"),
        r(137, "-N3yqp", "Rosa Nunez Álvarez", "Fraccionamiento Las Palmas"),
        r(279, "-N2ckf", "ROSA NUÑEZ ZAPATA", "Mainero · 12345"),
        r(173, "-N3n94", "Rosa Zapata", "Altavista · #01-01-08624-6983509"),
        r(362, "-N3ksy", "Ruvalcaba Agustín", "Valle de Aguayo"),
        r(377, "-N3zb0", "RUVALCABA AGUSTÍN", "Framboyanes · 15161088593687357331"),
        r(541, "-N3yel", "Ruvalcaba Jorge", "Altavista"),
        r(266, "-N2aab", "Ruvalcaba Jorge", "Álvaro Obregón"),
        r(104, "-N2neo", "Salazar Ana", "Teocaltiche · 12345"),
        r(333, "-N2xwt", "Salazar Becerra Kenia", "Mariano Matamoros · 58552698351472146450"),
        r(15, "-N2jnu", "Salazar Hernandez Judith", "Álvaro Obregón · 78774695866954598565"),
        r(518, "-N270r", "SALAZAR JOSÉ", "Centro · 45276413372479603606"),
        r(99, "-N3y0c", "SALAZAR JOSÉ", "Framboyanes · #01-01-08624-4944738"),
        r(556, "-N27r4", "Salazar Uribe Úrsula", "Centro · 65219739540720955938"),
        r(18, "-N31zr", "SALAZAR YANEZ ZOILA", "Centro · 97181695203077892917"),
        r(263, "-N3x3x", "SALAZAR ZUNIGA KENIA", "Unidad Modelo · 39197650517151106016"),
        r(371, "-N2yn6", "Sánchez Del Ángel Juan-Carlos", "Centro"),
        r(100, "-N444b", "SÁNCHEZ JUAN", "Centro"),
        r(113, "-N46ef", "Sánchez Nunez Ángel", "El Mirador · 80279458031127688166"),
        r(96, "-N3fof", "Sánchez Nunez Ángel", "Tamatán · 92741951505413141016"),
        r(150, "-N410t", "SÁNCHEZ SOLÍS KENIA", "Liberal · 88685578358689656175"),
        r(579, "-N3z4y", "Sánchez Zúñiga Úrsula", "Teocaltiche · 17261368325764666475"),
        r(185, "-N3jf9", "SIERRA ÉDER", "Infonavit · 28069880490019367424"),
        r(195, "-N33dg", "Sierra Inés", "Sin zona · 87022704849471757253"),
        r(141, "-N2i12", "Sierra Judith", "Altavista · 12345678901234567000"),
        r(27, "-N2ftz", "Sierra Ma. Guadalupe", "Sierra Gorda · 54196837281692000863"),
        r(477, "-N3t40", "Sierra Ortiz Óscar", "Benito Juárez · 67814319671709752429"),
        r(2, "-N2hdq", "SIERRA SALAZAR JUAN-CARLOS", "Altavista · 12345678901234567000"),
        r(26, "-N29q0", "SIERRA SALAZAR JUAN-CARLOS", "Álvaro Obregón · 23306590877901035175"),
        r(282, "-N2uwc", "sin nombre", "Echeverría · 08402286203091719627"),
        r(130, "-N2ryw", "sin nombre", "El Mirador · 12345678901234567000"),
        r(58, "-N3ey2", "sin nombre", "El Mirador · 13469859023104461074"),
        r(265, "-N49bv", "sin nombre", "Framboyanes · 36716494982350189675"),
        r(576, "-N3gt1", "sin nombre", "Jaumave · 11775858347817742870"),
        r(346, "-N306x", "sin nombre", "Tamatán · 12345"),
        r(555, "-N46so", "sin nombre", "Unidad Modelo · 69439897215920221191"),
        r(48, "-N3uzv", "SIN NOMBRE", "Centro · 38210086371611272102"),
        r(428, "-N42bh", "SIN NOMBRE", "Centro · 12345"),
        r(438, "-N3m9o", "SIN NOMBRE", "Echeverría · 83212949500753155406"),
        r(322, "-N37un", "SIN NOMBRE", "Mainero"),
        r(272, "-N3ay5", "SIN NOMBRE", "Mainero · 59952001182297966852"),
        r(349, "-N3iiu", "SIN NOMBRE", "Sin zona · 87300081547925394116"),
        r(21, "-N3kbo", "Solís Éder", "Teocaltiche · 78943143003575899584"),
        r(331, "-N2lov", "SOLÍS JOSÉ", "Altavista"),
        r(127, "-N29mz", "solís llamas josé", "Centro · 12345"),
        r(196, "-N39hf", "Solís Zapata Éder", "Álvaro Obregón · 26180637888771818611"),
        r(114, "-N27cv", "TREVIÑO AGUSTÍN", "Centro · 12466357573905348617"),
        r(345, "-N2u2y", "TREVIÑO AGUSTÍN", "Sierra Gorda"),
        r(441, "-N44ll", "Treviño Hernández José", "Niños Héroes · 67869127833062874362"),
        r(56, "-N32q4", "Treviño Hernandez Ñeli", "Tamatán · 83256915957700341748"),
        r(552, "-N3ogr", "Treviño Hernandez Úrsula", "El Mirador · 21950989310559362368"),
        r(267, "-N2gea", "Treviño Íñigo", "Jaumave · 66757021657591230883"),
        r(17, "-N2vvs", "Treviño Muñiz Pedro", "Pedro Sosa · 33108052080426630685"),
        r(597, "-N2qte", "Treviño Óscar", "Centro"),
        r(413, "-N3ntf", "TREVIÑO PEÑA JUAN-CARLOS", "El Mirador · #01-01-08624-2506821"),
        r(435, "-N33xr", "Treviño Zapata Zoila", "Jaumave · 01672674093942334728"),
        r(525, "-N3dsk", "true", "Centro · 0101 0862 4123"),
        r(62, "-N43dy", "true", "Las Flores · 93976518543133565057"),
        r(414, "-N3txe", "Uribe Chávez Rosa", "Tamatán · 14967467073184066580"),
        r(464, "-N3qtw", "uribe del ángel aarón", "Echeverría"),
        r(587, "-N36v7", "Uribe Kenia", "Las Flores"),
        r(478, "-N3z7z", "URIBE LUIS", "Teocaltiche · 40200275506174763841"),
        r(270, "-N2yq7", "Uribe Ortiz Ana", "Adelitas · 99031899835423914498"),
        r(307, "-N2tcl", "URIBE RUVALCABA ÁNGEL", "Álvaro Obregón · 07323024237698872640"),
        r(560, "-N2w70", "Uribe Salazar Juan", "Centro · 91425415934263720314"),
        r(166, "-N2ghb", "ÚRSULA AGÜERO HERNANDEZ", "Centro · 22702852490958886957"),
        r(3, "-N2nhp", "ÚRSULA GARCÍA GÜEMES", "Sin zona · 43878439989345908089"),
        r(491, "-N41i3", "Úrsula García Xicoténcatl", "Unidad Modelo"),
        r(420, "-N2pfp", "Úrsula Garza", "Echeverría"),
        r(516, "-N3zyc", "ÚRSULA GARZA", "Centro · 0101 0862 4123"),
        r(367, "-N2a7a", "Úrsula Garza Lopez", "Mainero · #01-01-08624-0044672"),
        r(442, "-N25k1", "Úrsula Güemes Nunez", "Jaumave · 54745594257455578768"),
        r(290, "-N47s4", "Úrsula Güemes Uribe", "Pedro Sosa · 95227147362094069925"),
        r(410, "-N35hi", "Úrsula Lara Salazar", "Centro"),
        r(66, "-N2mob", "úrsula lópez", "Benito Juárez · 70719689425603101233"),
        r(459, "-N2wa1", "Úrsula Nunez García", "Centro · 73296368795681296544"),
        r(216, "-N2ddt", "Úrsula Ruvalcaba", "Altavista · 12345"),
        r(342, "-N2br1", "Úrsula Ruvalcaba", "Álvaro Obregón · 0101 0862 4123"),
        r(544, "-N2bkz", "Úrsula Treviño Pena", "El Mirador · 73428156790616346793"),
        r(306, "-N2n8m", "ÚRSULA VÁZQUEZ", "Centro · 12345"),
        r(549, "-N364u", "úrsula zuniga", "Pedro Sosa · 34510665057471895049"),
        r(117, "-N2pos", "VÁZQUEZ DE LA CRUZ ROSA", "Tamatán · 87429192510397087427"),
        r(589, "-N3j35", "Vázquez José", "Mainero · 17845091159392456374"),
        r(230, "-N2lrw", "Vázquez Judith", "Niños Héroes · 26319707986587055150"),
        r(68, "-N2yw9", "VÁZQUEZ JUDITH", "Álvaro Obregón · 95794025621642600395"),
        r(95, "-N39kg", "VÁZQUEZ JUDITH", "Centro · 73091798862586626085"),
        r(363, "-N3qwx", "VÁZQUEZ JUDITH", "Tamatán · 09883366444340582596"),
        r(271, "-N34u6", "Vázquez Ñeli", "Framboyanes"),
        r(111, "-N3u6h", "VÁZQUEZ ÑELI", "Liberal · 27646664023894803947"),
        r(287, "-N3pg7", "WONG ALVAREZ ANA", "Framboyanes · 04789346696967090874"),
        r(485, "-N30u9", "WONG GARZA ÁNGEL", "Fraccionamiento Las Palmas · 30350750293798981723"),
        r(447, "-N303w", "Wong Muñoz Óscar", "Pedro Sosa · 47229875393661332168"),
        r(574, "-N34l3", "Xicoténcatl Güemes Juan", "Pedro Sosa · 83290154555588704098"),
        r(536, "-N33uq", "Xicoténcatl Judith", "Álvaro Obregón"),
        r(551, "-N3ics", "Xicoténcatl Judith", "Jaumave · 41719392079013539413"),
        r(151, "-N474s", "Xicoténcatl Kenia", "El Mirador · 0101 0862 4123"),
        r(43, "-N30g0", "Yanez de la Cruz José", "Centro · 12345"),
        r(145, "-N36gy", "YANEZ JUAN-CARLOS", "Sierra Gorda"),
        r(262, "-N3qzy", "yáñez ángel", "Centro"),
        r(492, "-N47m2", "YÁÑEZ LUIS", "Tamatán · 12345"),
        r(514, "-N3nqe", "Yáñez Ortiz Judith", "Teocaltiche · 78537718471883768227"),
        r(226, "-N42hj", "Yáñez Solís Óscar", "Fraccionamiento Las Palmas · 41498664988289028123"),
        r(335, "-N3a4r", "Zapata Agüero Oscar", "Benito Juárez · #01-01-08624-0914324"),
        r(584, "-N2oja", "Zapata Agüero Oscar", "Framboyanes · 00805295897028014427"),
        r(152, "-N2838", "Zapata Hernandez Aarón", "Centro · 48536665522806728677"),
        r(446, "-N2tzx", "Zapata Oscar", "Jaumave"),
        r(74, "-N3zk3", "zapata óscar", "Pedro Sosa"),
        r(22, "-N3qfn", "zapata óscar", "Tamatán"),
        r(69, "-N3508", "zapata óscar", "Unidad Modelo · 85689269242207241026"),
        r(359, "-N32h1", "Zapata Xicoténcatl José", "Ampliación Norte"),
        r(108, "-N3buk", "Zapata Xicoténcatl María", "Álvaro Obregón · 0"),
        r(311, "-N3hsh", "ZOILA CASTILLO LOPEZ", "Centro · #01-01-08624-6474313"),
        r(592, "-N41f2", "ZOILA MUÑIZ", "Adelitas · 05044390578435902352"),
        r(324, "-N3k2l", "ZOILA PENA LÓPEZ", "Framboyanes"),
        r(200, "-N3xxb", "zoila sierra", "Adelitas · 93395621330331860789"),
        r(469, "-N2g88", "Zoila Yanez", "Zozaya · 12345"),
        r(29, "-N2s1x", "ZOILA ZUNIGA", "Adelitas · 31472736138927879286"),
        r(222, "-N3e1n", "ZOILA ZUNIGA", "Álvaro Obregón · 0101 0862 4123"),
        r(401, "-N3rna", "zuniga lópez jorge", "Centro · 79639980419289027919"),
        r(387, "-N3j97", "Zuniga Nuñez Óscar", "Sin zona · 36488655698904122731"),
        r(283, "-N310b", "Zuniga Pedro", "Benito Juárez · 42716233128944187508"),
        r(294, "-N2r2h", "Zuniga Rosa", "Ampliación Norte · 12345"),
        r(57, "-N38u3", "Zuniga Rosa", "Centro · 0101 0862 4123"),
        r(411, "-N3blh", "Zuniga Rosa", "Tamatán · 61390325883485960299"),
        r(418, "-N2d7r", "Sin nombre", "Adelitas · #01-01-08624-7666965"),
        r(343, "-N2hv0", "Sin nombre", "Adelitas · #01-01-08624-6884114"),
        r(112, "-N40ag", "Sin nombre", "Altavista · 19002164946957911633"),
        r(281, "-N2osd", "Sin nombre", "Álvaro Obregón · 19618920127905820314"),
        r(519, "-N2d4q", "Sin nombre", "Ampliación Norte · 36016626233841910727"),
        r(419, "-N2jbq", "Sin nombre", "Ampliación Norte · #01-01-08624-7341648"),
        r(527, "-N3q0i", "Sin nombre", "Ampliación Norte · 50715317633362167670"),
        r(369, "-N2mf8", "Sin nombre", "Benito Juárez · #01-01-08624-5672248"),
        r(364, "-N3x0w", "Sin nombre", "Benito Juárez · 89703521015097640770"),
        r(581, "-N267d", "Sin nombre", "Centro · 78880951532912490858"),
        r(242, "-N2hy1", "Sin nombre", "Centro · 95912044783073786116"),
        r(218, "-N2plr", "Sin nombre", "Centro"),
        r(471, "-N2sg6", "Sin nombre", "Centro · 12345678901234567000"),
        r(207, "-N2zjl", "Sin nombre", "Centro"),
        r(462, "-N3ely", "Sin nombre", "Centro"),
        r(147, "-N3iow", "Sin nombre", "Centro · 92577179001502113381"),
        r(577, "-N3mx0", "Sin nombre", "Centro"),
        r(382, "-N2opc", "Sin nombre", "El Mirador · 72790994692658014798"),
        r(273, "-N3h24", "Sin nombre", "El Mirador · #01-01-08624-6980134"),
        r(546, "-N2nsx", "Sin nombre", "Fraccionamiento Las Palmas · 0101 0862 4123"),
        r(260, "-N3es0", "Sin nombre", "Fraccionamiento Las Palmas · 55093044055508293509"),
        r(513, "-N3hmf", "Sin nombre", "Framboyanes · #01-01-08624-6761980"),
        r(102, "-N2b6q", "Sin nombre", "Jaumave · 43618617663560510412"),
        r(234, "-N3a7s", "Sin nombre", "Jaumave"),
        r(389, "-N3vh5", "Sin nombre", "Jaumave · 0"),
        r(81, "-N316d", "Sin nombre", "Las Flores · 14249851507356270820"),
        r(204, "-N2h7o", "Sin nombre", "Mainero · 66308695040524440628"),
        r(538, "-N3g2o", "Sin nombre", "Niños Héroes"),
        r(250, "-N3utt", "Sin nombre", "Tamatán · 00773205411103336925"),
        r(602, "-N3ld9", "Sin nombre", "Teocaltiche · #01-01-08624-1156194"),
        r(507, "-N2gyl", "Sin nombre", "Unidad Modelo · 12345"),
        r(116, "-N2jkt", "Sin nombre", "Valle de Aguayo · 79413515391626705979")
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
