package mx.controla.convau

import java.text.Normalizer

/**
 * LAS JOYAS DE ZONA (Gala, v433).
 *
 * Un color fijo por nombre de zona, como la app ya hacía (colorDeZona), con
 * una paleta de tonos joya pensada para el fondo oscuro: todos claros y al
 * mismo valor, para que ninguna zona pese más que otra. La zona se
 * reconoce por su NOMBRE, que siempre va escrito al lado: el color ayuda a
 * encontrarla de un vistazo, nunca la dice solo (CLAUDE.md §12).
 *
 * POR QUÉ UN HASH Y NO UN ORDEN. Repartir por orden alfabético daría
 * colores sin repetir, pero agregar una zona cambiaría el color de todas
 * las que van después: el gestor que ya ubicaba «Centro» por su rosa lo
 * perdería. Con el hash del nombre cada zona conserva su color.
 *
 * Y SIN REPETIR (registrar). Con el hash solo, dos zonas pueden caer en el
 * mismo tono, y en el mapa dos vecinas iguales se leen como una. Por eso
 * la pantalla registra TODAS las zonas de la cartera: cada una toma el
 * tono de su hash y, si ya lo tomó otra, el siguiente libre (en orden
 * alfabético). Agregar una zona solo puede mover el tono de la que estaba
 * en su lugar, nunca el de todas. Con más de 38 zonas se repiten.
 *
 * El nombre se compara sin acentos, sin mayúsculas y con un solo espacio:
 * «Echeverría» y «ECHEVERRIA» son la misma zona y el mismo color.
 *
 * Es dibujo (CLAUDE.md §1, excepción 2): no decide nada del negocio.
 */
object GalaJoyas {

    /** Los 38 tonos del lienzo (las zonas de Angel y las de García). */
    private val PALETA = intArrayOf(
        0xFF8FD4A8.toInt(), 0xFF9AA7B8.toInt(), 0xFFE7A0A8.toInt(), 0xFF7FC8B8.toInt(),
        0xFFB5C77A.toInt(), 0xFFB7A6F0.toInt(), 0xFFD8C27A.toInt(), 0xFFF2A88C.toInt(),
        0xFF8FD0DE.toInt(), 0xFFA8D59B.toInt(), 0xFFA3AEF0.toInt(), 0xFFE9B98A.toInt(),
        0xFFDDA3E0.toInt(), 0xFFE0D38A.toInt(), 0xFFF0A39A.toInt(), 0xFFC9A0DC.toInt(),
        0xFFA3C4D9.toInt(), 0xFFC2DB8F.toInt(), 0xFFCDB7A3.toInt(), 0xFFE6A6C9.toInt(),
        0xFF94B8E6.toInt(), 0xFF9FC6E8.toInt(), 0xFFF2C38F.toInt(), 0xFFC7A3E8.toInt(),
        0xFF9ED9B5.toInt(), 0xFFE8B0B9.toInt(), 0xFFB9D98F.toInt(), 0xFFA8C4A0.toInt(),
        0xFFF0D48F.toInt(), 0xFFA0B5E6.toInt(), 0xFF8FC9D9.toInt(), 0xFFE8A8D0.toInt(),
        0xFFD9B48F.toInt(), 0xFFB4A8E6.toInt(), 0xFF9FD9CF.toInt(), 0xFFE6A890.toInt(),
        0xFFC9C08F.toInt(), 0xFFD0A8C9.toInt(),
    )

    /**
     * El tono de una zona en la pantalla que lo pinta: en el Modo Sol,
     * oscurecido hasta leerse sobre papel (Gala.tono, v441). Las pantallas
     * usan este; el de abajo es el tono tal cual, para las cuentas.
     */
    fun color(ctx: android.content.Context, zona: String?): Int = Gala.tono(ctx, color(zona))

    /** «Sin zona»: ámbar, el de «falta algo». Va con anillo punteado. */
    const val SIN_ZONA = 0xFFE9C47E.toInt()

    private val MARCAS = Regex("[\\u0300-\\u036f]")

    /** Los prefijos que no dicen nada de la zona (como en agrupar-zonas). */
    private val PREFIJOS = Regex("^(amp|ampl|ampliacion|fracc|fraccionamiento|col|colonia|ej|ejido|barr|barrio)\\.?\\s+", RegexOption.IGNORE_CASE)

    private fun normal(s: String): String =
        MARCAS.replace(Normalizer.normalize(s, Normalizer.Form.NFD), "")
            .lowercase().trim().replace(Regex("\\s+"), " ")

    /** ¿Es «Sin zona»? La clave de CarteraContrato, el texto, o vacío. */
    fun esSinZona(zona: String?): Boolean {
        if (zona.isNullOrBlank()) return true
        if (zona == CarteraContrato.SIN_ZONA) return true
        return normal(zona) == "sin zona"
    }

    /** FNV-1a de 32 bits: el mismo nombre da el mismo color en cualquier teléfono. */
    private fun fnv(s: String): Long {
        var h = 0x811C9DC5L
        for (c in s) {
            h = h xor (c.code.toLong() and 0xFFFF)
            h = (h * 0x01000193L) and 0xFFFFFFFFL
        }
        return h
    }

    /** nombre normal → tono, de la última cartera registrada. */
    @Volatile private var asignados: Map<String, Int> = emptyMap()

    /**
     * Reparte los tonos para estas zonas, sin repetir mientras alcancen.
     * Hay que darle TODAS las zonas de la cartera (no las de un filtro):
     * el mismo conjunto da siempre el mismo reparto, en cualquier pantalla.
     */
    fun registrar(nombres: Collection<String>) {
        val normales = nombres.filter { !esSinZona(it) }.map { normal(it) }.filter { it.isNotEmpty() }.distinct().sorted()
        val usados = BooleanArray(PALETA.size)
        val m = HashMap<String, Int>()
        for (n in normales) {
            var i = (fnv(n) % PALETA.size).toInt()
            var vueltas = 0
            while (usados[i] && vueltas < PALETA.size) {
                i = (i + 1) % PALETA.size
                vueltas++
            }
            usados[i] = true
            m[n] = PALETA[i]
        }
        asignados = m
    }

    /** La última cartera cruda registrada (por identidad: cada lectura nueva es otra lista). */
    @Volatile private var carteraRegistrada: Any? = null

    /**
     * v434 · Registra las zonas de la cartera nativa cruda (la de
     * FirebaseNativeBridge), una vez por lectura. Hoy y Clientes registran
     * la MISMA lista, así una zona sale del mismo tono en las dos pantallas
     * aunque se abra primero una u otra.
     */
    fun registrarCrudos(crudos: List<Pair<String, Map<String, Any?>>>) {
        if (crudos === carteraRegistrada) return
        registrar(crudos.mapNotNull { it.second["zona"] as? String })
        carteraRegistrada = crudos
    }

    fun color(zona: String?): Int {
        if (esSinZona(zona)) return SIN_ZONA
        val n = normal(zona!!)
        return asignados[n] ?: PALETA[(fnv(n) % PALETA.size).toInt()]
    }

    /** La letra dentro de la joya: la primera que dice algo («Amp. Echeverría» → E). «?» sin zona. */
    fun inicial(zona: String?): String {
        if (esSinZona(zona)) return "?"
        val sinPrefijo = PREFIJOS.replace(zona!!.trim(), "")
        val c = sinPrefijo.firstOrNull { it.isLetterOrDigit() } ?: zona.trim().firstOrNull() ?: return "?"
        return c.uppercaseChar().toString()
    }
}
