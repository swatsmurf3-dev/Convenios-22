package mx.controla.convau

import java.math.BigDecimal
import java.math.RoundingMode
import java.util.Calendar

/**
 * ═══════════════════════════════════════════════════════════════════
 * HoyContrato — el contrato de Hoy, armado del lado nativo (v412)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Port de `_hoyContratoNativo()` (www/index.html) y de las funciones de
 * las que depende: `_hoyZonasAJson`, `_hoyBoletoAJson`, `_agruparZona`,
 * `_hoyIniciales`, `_hoyApellido` y `fmt`. Produce el MISMO árbol que JS
 * manda a HoySheet, como mapas y listas de Kotlin.
 *
 * SIGUE SIN ENTREGARSE A NADIE. Hoy se pinta con lo que manda JS. Esto
 * solo lo usa EspejoHoy para comparar, en el teléfono, contrato contra
 * contrato. El día que el espejo diga "idéntico" durante varios días de
 * campo, un interruptor podrá abrir Hoy desde aquí sin pasar por el
 * WebView — y con eso desaparece el viaje que causa las ventanas
 * muertas.
 *
 * ALCANCE: el día de HOY y sin búsqueda, que es como se usa en la
 * calle. Otro día del calendario o una búsqueda activa no se comparan
 * (JS lo avisa con `espejoComparable`). Tampoco se arman `franjaJson`
 * (oculta desde la v179) ni `rutaJson` (la lista del banco): van en su
 * propio tramo.
 *
 * Kotlin puro, sin Android: lo prueban HoyContratoTest en el CI y
 * herramientas/espejo-hoy.mjs, que lo transcribe y lo compara contra el
 * JS de producción ejecutado de verdad.
 */
object HoyContrato {

    /** Un pago del historial. `monto` null = ausente (undefined en JS). */
    data class Pago(val fecha: String?, val monto: Double?)

    /**
     * Un cliente como lo ve Hoy. Los campos de texto van CRUDOS (Any?)
     * porque JS los usa con su verdad de JS: `c.telefono||''` deja pasar
     * un número como número. Convertirlos aquí a texto haría que el
     * espejo acusara diferencias que la pantalla no tiene.
     */
    data class Cliente(
        val base: Cartera.Cliente,
        val nombre: Any? = null,
        val numCliente: Any? = null,
        val domicilio: Any? = null,
        val telefono: Any? = null,
        val zona: Any? = null,
        val cuotaSemanal: Double? = null,
        val pagos: List<Pago> = emptyList(),
    )

    val DIAS_ES = listOf("Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado")
    val MESES_ES = listOf(
        "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
        "agosto", "septiembre", "octubre", "noviembre", "diciembre"
    )
    private const val SIN_ZONA = "__sin_zona__"

    // ── Verdades de JS ──────────────────────────────────────────────

    /** `if (v)` de JS. */
    fun verdadero(v: Any?): Boolean = when (v) {
        null -> false
        is Boolean -> v
        is Double -> v != 0.0 && !v.isNaN()
        is Float -> v != 0f && !v.isNaN()
        is Number -> v.toLong() != 0L
        is String -> v.isNotEmpty()
        else -> true
    }

    /** `String(v)` de JS, para los tipos que llegan de Firebase. */
    fun texto(v: Any?): String = when (v) {
        null -> "null"
        is String -> v
        is Double -> numeroATexto(v)
        is Float -> numeroATexto(v.toDouble())
        is Number -> v.toLong().toString()
        is Boolean -> v.toString()
        is Map<*, *> -> "[object Object]"
        is List<*> -> v.joinToString(",") { if (it == null) "" else texto(it) }
        else -> v.toString()
    }

    /** Un número como lo escribe JS: 1774743, no 1774743.0. */
    fun numeroATexto(d: Double): String {
        if (d.isNaN()) return "NaN"
        if (d.isInfinite()) return if (d > 0) "Infinity" else "-Infinity"
        if (d == Math.floor(d) && Math.abs(d) < 1e21) {
            return BigDecimal.valueOf(d).setScale(0, RoundingMode.UNNECESSARY).toPlainString()
        }
        return BigDecimal.valueOf(d).stripTrailingZeros().toPlainString()
    }

    /** `\s` de JS: más que el de Java, que solo ve los ASCII. */
    fun esEspacioJs(c: Char): Boolean = when (c) {
        '\u0009', '\u000A', '\u000B', '\u000C', '\u000D', '\u0020', '\u00A0', '\u1680',
        '\u2028', '\u2029', '\u202F', '\u205F', '\u3000', '\uFEFF' -> true
        else -> c in '\u2000'..'\u200A'
    }

    /** `s.trim().split(/\s+/).filter(Boolean)`. */
    fun palabras(s: String): List<String> {
        val out = ArrayList<String>()
        val sb = StringBuilder()
        for (c in s) {
            if (esEspacioJs(c)) {
                if (sb.isNotEmpty()) { out.add(sb.toString()); sb.setLength(0) }
            } else {
                sb.append(c)
            }
        }
        if (sb.isNotEmpty()) out.add(sb.toString())
        return out
    }

    /** `_hoyIniciales`. */
    fun iniciales(nombre: Any?): String {
        val p = palabras(if (verdadero(nombre)) texto(nombre) else "")
        if (p.isEmpty()) return ""
        val dos = p[0].substring(0, 1) + (if (p.size > 1) p[1].substring(0, 1) else "")
        return dos.uppercase()
    }

    /** `_hoyApellido`: la PRIMERA palabra, a propósito. Ver el JS. */
    fun apellido(nombre: Any?): String {
        val p = palabras(if (verdadero(nombre)) texto(nombre) else "")
        return if (p.isEmpty()) "" else p[0]
    }

    // ── Dinero ──────────────────────────────────────────────────────

    /**
     * `fmt(n)`: '$' + toLocaleString('es-MX', {minimumFractionDigits:0}).
     *
     * Hasta tres decimales, redondeo "half expand" (el .5 se aleja del
     * cero), coma de miles DESDE el millar ("$1,000", no "$1000" como en
     * es-ES) y el signo después del "$" ("$-1,250"). Medido contra la ICU
     * real en herramientas/espejo-hoy.mjs.
     */
    fun fmt(n: Double?): String {
        val v: Double = n?.takeIf { !it.isNaN() } ?: 0.0
        if (v.isInfinite()) return if (v > 0) "\$\u221E" else "\$-\u221E"
        var bd = BigDecimal.valueOf(v).setScale(3, RoundingMode.HALF_UP)
        val negativo = bd.signum() < 0
        if (negativo) bd = bd.negate()
        val plano = bd.stripTrailingZeros().toPlainString()
        val entero = plano.substringBefore('.')
        val decimales = if (plano.contains('.')) plano.substringAfter('.') else ""
        val sb = StringBuilder()
        for (i in entero.indices) {
            if (i > 0 && (entero.length - i) % 3 == 0) sb.append(',')
            sb.append(entero[i])
        }
        return "\$" + (if (negativo) "-" else "") + sb.toString() +
            (if (decimales.isNotEmpty()) ".$decimales" else "")
    }

    // ── Orden de zonas: localeCompare(b, 'es') ─────────────────────

    /**
     * La colación española de la ICU —la que usa Chrome, y por tanto el
     * WebView— en tres niveles: letra, acento, mayúscula. Cada renglón
     * es una letra base; dentro, sus variantes por acento; dentro de
     * cada variante, minúscula antes que mayúscula.
     *
     * NO SE USA java.text.Collator. En el teléfono Android lo implementa
     * con ICU, pero las pruebas JUnit corren en la JVM del CI, que trae
     * otro: la prueba estaría verificando un orden que el teléfono no
     * usa. Esta tabla se DERIVÓ de la ICU real y el modelo coincidió con
     * localeCompare en 300,000 pares al azar (herramientas/espejo-hoy.mjs
     * lo vuelve a comprobar en cada corrida).
     *
     * Un carácter fuera de la tabla va después de todas las letras, por
     * su código. Con nombres de colonia en español no debería pasar; si
     * pasa, el espejo lo va a decir.
     */
    private val TABLA_ES: List<List<String>> = listOf(
        listOf("\u0009"),
        listOf("\u0020"),
        listOf("\u005F"),
        listOf("\u002D"),
        listOf("\u002C"),
        listOf("\u003B"),
        listOf("\u003A"),
        listOf("\u0021"),
        listOf("\u00A1"),
        listOf("\u003F"),
        listOf("\u00BF"),
        listOf("\u002E"),
        listOf("\u0027"),
        listOf("\u0022"),
        listOf("\u00AB"),
        listOf("\u00BB"),
        listOf("\u0028"),
        listOf("\u0029"),
        listOf("\u005B"),
        listOf("\u005D"),
        listOf("\u007B"),
        listOf("\u007D"),
        listOf("\u0040"),
        listOf("\u002A"),
        listOf("\u002F"),
        listOf("\u005C"),
        listOf("\u0026"),
        listOf("\u0023"),
        listOf("\u0025"),
        listOf("\u0060"),
        listOf("\u005E"),
        listOf("\u00B0"),
        listOf("\u002B"),
        listOf("\u003C"),
        listOf("\u003D"),
        listOf("\u003E"),
        listOf("\u007C"),
        listOf("\u007E"),
        listOf("\u0024"),
        listOf("0"),
        listOf("1"),
        listOf("2"),
        listOf("3"),
        listOf("4"),
        listOf("5"),
        listOf("6"),
        listOf("7"),
        listOf("8"),
        listOf("9"),
        listOf("aA", "\u00E1\u00C1", "\u00E0\u00C0", "\u00E2\u00C2", "\u00E4\u00C4"),
        listOf("bB"),
        listOf("cC", "\u00E7\u00C7"),
        listOf("dD"),
        listOf("eE", "\u00E9\u00C9", "\u00E8\u00C8", "\u00EA\u00CA", "\u00EB\u00CB"),
        listOf("fF"),
        listOf("gG"),
        listOf("hH"),
        listOf("iI", "\u00ED\u00CD", "\u00EC\u00CC", "\u00EE\u00CE", "\u00EF\u00CF"),
        listOf("jJ"),
        listOf("kK"),
        listOf("lL"),
        listOf("mM"),
        listOf("nN"),
        listOf("\u00F1\u00D1"),
        listOf("oO", "\u00F3\u00D3", "\u00F2\u00D2", "\u00F4\u00D4", "\u00F6\u00D6"),
        listOf("pP"),
        listOf("qQ"),
        listOf("rR"),
        listOf("sS"),
        listOf("tT"),
        listOf("uU", "\u00FA\u00DA", "\u00F9\u00D9", "\u00FB\u00DB", "\u00FC\u00DC"),
        listOf("vV"),
        listOf("wW"),
        listOf("xX"),
        listOf("yY"),
        listOf("zZ"),
    )

    private val PESOS: Map<Char, IntArray> by lazy {
        val m = HashMap<Char, IntArray>()
        for ((p, grupo) in TABLA_ES.withIndex()) {
            for ((s, variante) in grupo.withIndex()) {
                for ((t, c) in variante.withIndex()) m[c] = intArrayOf(p, s, t)
            }
        }
        m
    }

    private fun peso(c: Char, nivel: Int): Int {
        val w = PESOS[c] ?: return if (nivel == 0) 1_000_000 + c.code else 0
        return w[nivel]
    }

    fun compararEs(a: String, b: String): Int {
        for (nivel in 0..2) {
            val n = minOf(a.length, b.length)
            for (i in 0 until n) {
                val x = peso(a[i], nivel)
                val y = peso(b[i], nivel)
                if (x != y) return if (x < y) -1 else 1
            }
            if (a.length != b.length) return if (a.length < b.length) -1 else 1
        }
        return 0
    }

    // ── Fechas ──────────────────────────────────────────────────────

    /**
     * `toLocaleDateString('es-MX')`: D/M/AAAA SIN ceros. Armada a mano:
     * el formateador de Android da "12/08/2026" y con eso ningún cobro
     * del día se reconocería (ver 4-diccionario-de-datos).
     */
    fun fechaDelHistorial(ahoraMs: Long): String {
        val cal = Calendar.getInstance()
        cal.timeInMillis = ahoraMs
        return "" + cal.get(Calendar.DAY_OF_MONTH) + "/" + (cal.get(Calendar.MONTH) + 1) + "/" + cal.get(Calendar.YEAR)
    }

    // ── El contrato ─────────────────────────────────────────────────

    private class Opciones(
        val numero: Int? = null,
        val estado: String = "pendiente",
        val estadoTexto: String = "",
        val monto: Double? = null,
        val sinMonto: Boolean = false,
        val metaExtra: String = "",
        val puedeCobrar: Boolean = false,
    )

    /** `_hoyBoletoAJson`. */
    private fun boleto(c: Cliente, o: Opciones, ahoraMs: Long): Map<String, Any?> {
        val esRuta = Cartera.estado(c.base, ahoraMs) == "ruta"
        val meta = listOf(
            if (verdadero(c.numCliente)) "#" + texto(c.numCliente) else "",
            o.metaExtra
        ).filter { it.isNotEmpty() }.joinToString(" · ")
        val sinMonto = esRuta || o.sinMonto
        val m = LinkedHashMap<String, Any?>()
        m["clienteId"] = c.base.clave
        m["numero"] = o.numero?.toString() ?: "·"
        m["iniciales"] = iniciales(c.nombre)
        m["nombre"] = if (verdadero(c.nombre)) c.nombre else "Sin nombre"
        m["apellido"] = apellido(c.nombre)
        m["estado"] = o.estado
        m["estadoTexto"] = o.estadoTexto
        m["montoTxt"] = if (sinMonto) "" else fmt(o.monto ?: c.cuotaSemanal)
        m["montoNum"] = if (sinMonto) 0.0 else (o.monto ?: (if (verdadero(c.cuotaSemanal)) c.cuotaSemanal else 0.0))
        m["domicilio"] = if (verdadero(c.domicilio)) c.domicilio else ""
        m["telefono"] = if (verdadero(c.telefono)) c.telefono else ""
        m["meta"] = meta
        m["puedeCobrar"] = o.puedeCobrar
        return m
    }

    /** `_agruparZona` + `_hoyZonasAJson`. `i` numera a través de las zonas. */
    private fun zonas(
        arr: List<Cliente>,
        hacer: (Cliente, Int) -> Map<String, Any?>
    ): List<Map<String, Any?>> {
        val grupos = LinkedHashMap<String, MutableList<Cliente>>()
        for (c in arr) {
            val z = if (verdadero(c.zona)) texto(c.zona) else SIN_ZONA
            grupos.getOrPut(z) { ArrayList() }.add(c)
        }
        val claves = grupos.keys.sortedWith(Comparator { a, b ->
            when {
                a == b -> 0
                a == SIN_ZONA -> 1
                b == SIN_ZONA -> -1
                else -> compararEs(a, b)
            }
        })
        var i = 0
        val out = ArrayList<Map<String, Any?>>()
        for (k in claves) {
            val boletos = ArrayList<Map<String, Any?>>()
            for (c in grupos.getValue(k)) { i++; boletos.add(hacer(c, i)) }
            val pendientes = boletos.filter { it["estado"] != "cobrado" }
            var suma = 0.0
            for (b in pendientes) suma += (b["montoNum"] as? Double) ?: 0.0
            val nRuta = pendientes.count { it["estado"] == "ruta" }
            val nVenc = pendientes.count { it["estado"] == "vencido" }
            val resumenTxt = when {
                suma > 0 -> fmt(suma)
                nRuta > 0 -> "$nRuta de ruta"
                nVenc > 0 -> "$nVenc vencido" + (if (nVenc > 1) "s" else "")
                else -> ""
            }
            val z = LinkedHashMap<String, Any?>()
            z["zonaKey"] = k
            z["zona"] = if (k == SIN_ZONA) "Sin zona" else k
            z["totalClientes"] = boletos.size
            z["pendientes"] = pendientes.size
            z["montoPendienteTxt"] = if (suma > 0) fmt(suma) else ""
            z["resumenTxt"] = resumenTxt
            z["clientes"] = boletos
            out.add(z)
        }
        return out
    }

    /**
     * `_hoyContratoNativo()` para el día de hoy y sin búsqueda.
     *
     * Devuelve {cabecera, secciones, vacio, textoMas}: los mismos cuatro
     * campos que JS manda como cabeceraJson, seccionesJson, vacioJson y
     * textoMas, ya como árbol. `vacio` es null cuando JS manda ''.
     *
     * `clientes` va en el orden de Firebase, que es el de getList().
     */
    fun armar(clientes: List<Cliente>, ahoraMs: Long): Map<String, Any?> {
        val cal = Calendar.getInstance()
        cal.timeInMillis = ahoraMs
        val dow = cal.get(Calendar.DAY_OF_WEEK) - 1
        val fechaHoy = fechaDelHistorial(ahoraMs)

        val estados = HashMap<String, String>()
        fun estado(c: Cliente): String = estados.getOrPut(c.base.clave) { Cartera.estado(c.base, ahoraMs) }
        fun dia(c: Cliente): Int? = Cartera.DIAS_SEMANA[c.base.diaPago]
        fun cobradoHoy(c: Cliente): Boolean = c.pagos.any { it.fecha == fechaHoy }

        val clientesHoy = clientes.filter { estado(it) != "liquidado" && dia(it) == dow }
        val pendientes = clientesHoy.filter { !cobradoHoy(it) && estado(it) != "ruta" }
        val cobrados = clientesHoy.filter { cobradoHoy(it) && estado(it) != "ruta" }
        val rutas = clientesHoy.filter { estado(it) == "ruta" }
        val vencidos = clientes.filter { estado(it) == "vencido" && dia(it) != dow }

        val porVisitar = pendientes.size + rutas.size + vencidos.size
        var recaudado = 0.0
        for (c in cobrados) {
            for (p in c.pagos) {
                if (p.fecha == fechaHoy) {
                    val m = p.monto
                    if (m != null && !m.isNaN()) recaudado += m
                }
            }
        }
        val meta = porVisitar + cobrados.size
        // Math.round de Java y no kotlin.math.round: el de Kotlin redondea
        // el .5 al par (2.5 -> 2) y el de JS lo sube (2.5 -> 3).
        val pct = if (meta > 0) Math.round(cobrados.size.toDouble() / meta * 100).toInt() else 0

        val cabecera = LinkedHashMap<String, Any?>()
        cabecera["diaNombre"] = DIAS_ES[dow]
        cabecera["fechaCompleta"] = "" + cal.get(Calendar.DAY_OF_MONTH) + " de " +
            MESES_ES[cal.get(Calendar.MONTH)] + " de " + cal.get(Calendar.YEAR)
        cabecera["cobrados"] = cobrados.size
        cabecera["pendientes"] = porVisitar
        cabecera["vencidos"] = vencidos.size
        cabecera["recaudadoTxt"] = fmt(recaudado)
        cabecera["pct"] = pct
        cabecera["aviso"] = ""

        var vacio: Map<String, Any?>? = null
        if (clientesHoy.isEmpty() && vencidos.isEmpty() && rutas.isEmpty()) {
            vacio = linkedMapOf(
                "icono" to "\uD83D\uDE34",
                "titulo" to "Nada programado para hoy",
                "detalle" to "No hay cobros para " + DIAS_ES[dow] + "."
            )
        }

        val secciones = ArrayList<Map<String, Any?>>()
        if (pendientes.isNotEmpty()) secciones.add(linkedMapOf(
            "tipo" to "pendiente", "titulo" to "Por cobrar hoy",
            "conteo" to pendientes.size.toString(),
            "zonas" to zonas(pendientes) { c, i ->
                boleto(c, Opciones(numero = i, estado = "pendiente", puedeCobrar = true), ahoraMs)
            }
        ))
        if (cobrados.isNotEmpty()) secciones.add(linkedMapOf(
            "tipo" to "cobrado", "titulo" to "Ya cobrados",
            "conteo" to cobrados.size.toString(),
            "zonas" to zonas(cobrados) { c, _ ->
                val h = c.pagos.firstOrNull { it.fecha == fechaHoy }
                // `monto: h ? h.monto : c.cuotaSemanal` y después
                // `o.monto != null ? o.monto : c.cuotaSemanal`: un pago
                // sin monto cae a la cuota.
                boleto(c, Opciones(estado = "cobrado", estadoTexto = "Cobrado",
                    monto = h?.monto ?: c.cuotaSemanal, puedeCobrar = false), ahoraMs)
            }
        ))
        if (rutas.isNotEmpty()) secciones.add(linkedMapOf(
            "tipo" to "ruta", "titulo" to "Rutas de hoy",
            "conteo" to rutas.size.toString(),
            "zonas" to zonas(rutas) { c, i ->
                boleto(c, Opciones(numero = i, estado = "ruta", estadoTexto = "Ruta",
                    sinMonto = true, puedeCobrar = false), ahoraMs)
            }
        ))
        var textoMas = ""
        if (vencidos.isNotEmpty()) {
            val primeros = vencidos.take(5)
            secciones.add(linkedMapOf(
                "tipo" to "vencido", "titulo" to "Vencidos sin cobrar",
                "conteo" to vencidos.size.toString(),
                "zonas" to zonas(primeros) { c, i ->
                    val atras = Cartera.atraso(c.base, ahoraMs) ?: 0
                    boleto(c, Opciones(numero = i, estado = "vencido", estadoTexto = "Vencido",
                        metaExtra = "$atras cuota" + (if (atras > 1) "s" else "") + " atrás",
                        puedeCobrar = false), ahoraMs)
                }
            ))
            if (vencidos.size > 5) textoMas = "Ver los ${vencidos.size - 5} vencidos restantes en Cartera"
        }

        val contrato = LinkedHashMap<String, Any?>()
        contrato["cabecera"] = cabecera
        contrato["secciones"] = secciones
        contrato["vacio"] = vacio
        contrato["textoMas"] = textoMas
        return contrato
    }
}
