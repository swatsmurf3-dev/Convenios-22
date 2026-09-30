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
 * ALCANCE: hasta la v417, el día de HOY y sin búsqueda. Desde la v418
 * (armarEn) cualquier día elegido, la franja de 14 días y la búsqueda,
 * con el estado que JS manda en estadoJson; Kotlin repinta Hoy él mismo
 * al tocar la búsqueda (HoyNavegacion). Sigue sin armarse `rutaJson`
 * (la lista del banco): se usa la última que mandó JS.
 *
 * Kotlin puro, sin Android: lo prueban HoyContratoTest y
 * HoyNavegacionTest en el CI, y herramientas/espejo-hoy.mjs, que lo
 * transcribe y lo compara contra el JS de producción ejecutado de verdad.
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
     *
     * Desde la v418 es armarEn() con el estado de hoy, sin la franja: un
     * solo cálculo para los dos, así el día de hoy y otro día no pueden
     * separarse sin que el espejo lo vea.
     */
    fun armar(clientes: List<Cliente>, ahoraMs: Long): Map<String, Any?> {
        val contrato = LinkedHashMap(armarEn(clientes, ahoraMs, estadoDeHoy(ahoraMs)))
        contrato.remove("franja")
        return contrato
    }

    // ═══════════════════════════════════════════════════════════════
    // v418 · HOY EN CUALQUIER DÍA, CON SU FRANJA Y CON BÚSQUEDA
    // ═══════════════════════════════════════════════════════════════
    //
    // Hasta la v417 Kotlin solo sabía armar el día de hoy sin búsqueda;
    // lo demás iba por JS y el espejo lo contaba «sin comparar». Aquí va
    // el resto de `_hoyContratoNativo()` y lo que mueve su estado: los
    // oyentes de 'hoyDia', 'hoySemana', 'hoyVolverHoy', 'buscarHoy' y
    // 'hoyCerrada' de index.html. Con eso Kotlin repinta Hoy él mismo al
    // tocar la búsqueda (o la franja, que hoy está oculta) sin esperar a
    // JS, y el espejo compara todos los estados.
    //
    // EL ESTADO ES EL DE JS. calSelectedDate, calStripStart y hoyBusqueda
    // viven en index.html; Kotlin guarda una copia que avanza con cada
    // toque (las mismas reglas que los oyentes) y que se corrige con la
    // que JS manda en cada contrato (estadoJson). Ver HoyNavegacion.kt y
    // SeguimientoDeEstado.kt.
    //
    // FALLOS DE JS QUE SE REPRODUCÍAN TAL CUAL, CORREGIDOS EN LA v421 (en
    // JS y aquí a la vez, con el espejo en verde):
    //  · fechaCompleta era SIEMPRE la de hoy, aunque se mirara otro día:
    //    en otro día la cabecera decía «Martes» con la fecha de hoy. Ahora
    //    es la del día que se ve.
    //  · calSelectedDate se fijaba al cargar la página y nada lo movía a
    //    medianoche: con la app abierta de un día para otro, Hoy seguía
    //    enseñando el día en que se abrió. Ahora, si lo que se veía era
    //    «hoy» y la fecha cambió, pasa al nuevo hoy (alCambiarDeDia; en JS
    //    _hoyAlCambiarDeDia). Y el título vacío dice el día que se ve, no
    //    «Nada programado para hoy» en cualquier día.
    //  · La búsqueda hacía `(c.numCliente||'').toLowerCase()`: un
    //    numCliente guardado como NÚMERO (o un nombre que no es texto)
    //    hacía lanzar a JS y la búsqueda no repintaba nada (Kotlin lanzaba
    //    JsLanza igual). Ahora los dos buscan en `String(x ?? '')`.

    /**
     * JS lanzaría aquí (un TypeError): quien arma no pinta nada, como JS.
     * Desde la v421 nada de HoyContrato ni de CarteraContrato la lanza (la
     * búsqueda era lo único); se conserva porque la atrapan HoyDirecto,
     * CarteraDirecto y los espejos.
     */
    class JsLanza(mensaje: String) : RuntimeException(mensaje)

    /**
     * Un día del calendario, sin hora: lo que JS guarda en calSelectedDate
     * y calStripStart (siempre la medianoche local de un día). `mes` 1–12.
     */
    data class Fecha(val anio: Int, val mes: Int, val dia: Int)

    /**
     * El estado de la pantalla Hoy que vive en JS: el día elegido
     * (calSelectedDate), el primer día de la franja (calStripStart) y la
     * búsqueda (hoyBusqueda, ya recortada y en minúsculas).
     */
    data class Estado(val dia: Fecha, val franja: Fecha, val busqueda: String)

    /** El estado con el que JS arranca: hoy, la franja desde hoy y sin búsqueda. */
    fun estadoDeHoy(ahoraMs: Long): Estado {
        val f = fechaDe(ahoraMs)
        return Estado(f, f, "")
    }

    /** El día (local, en la zona del teléfono) de un instante: `_calNormalizar(new Date(ms))`. */
    fun fechaDe(ms: Long): Fecha {
        // GregorianCalendar y no Calendar.getInstance(): con el teléfono en
        // tailandés o japonés getInstance() da otro calendario.
        val cal = java.util.GregorianCalendar(java.util.TimeZone.getDefault())
        cal.gregorianChange = java.util.Date(Long.MIN_VALUE)
        cal.timeInMillis = ms
        return Fecha(cal.get(Calendar.YEAR), cal.get(Calendar.MONTH) + 1, cal.get(Calendar.DAY_OF_MONTH))
    }

    /** Días desde el 1-ene-1970 (gregoriano proléptico, algoritmo de H. Hinnant). */
    fun diasDesdeEpoca(f: Fecha): Long {
        val a = if (f.mes <= 2) f.anio.toLong() - 1 else f.anio.toLong()
        val era = (if (a >= 0) a else a - 399) / 400
        val yoe = a - era * 400
        val mp = (f.mes + 9) % 12
        val doy = (153 * mp + 2) / 5 + f.dia - 1
        val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146097 + doe - 719468
    }

    /** El inverso de diasDesdeEpoca. */
    fun fechaDeDias(dias: Long): Fecha {
        val z = dias + 719_468L
        val era = (if (z >= 0) z else z - 146_096L) / 146_097L
        val doe = z - era * 146_097L
        val yoe = (doe - doe / 1460L + doe / 36_524L - doe / 146_096L) / 365L
        val doy = doe - (365L * yoe + yoe / 4L - yoe / 100L)
        val mp = (5L * doy + 2L) / 153L
        val d = doy - (153L * mp + 2L) / 5L + 1L
        val m = if (mp < 10L) mp + 3L else mp - 9L
        val y = yoe + era * 400L + (if (m <= 2L) 1L else 0L)
        return Fecha(y.toInt(), m.toInt(), d.toInt())
    }

    /** `new Date(y, m, d + dias)`: el día que queda, con el desborde de mes y año de JS. */
    fun sumarDias(f: Fecha, dias: Int): Fecha = fechaDeDias(diasDesdeEpoca(f) + dias)

    /** `getDay()`: 0 = domingo. El 1-ene-1970 fue jueves. */
    fun diaDeLaSemana(f: Fecha): Int = Math.floorMod(diasDesdeEpoca(f) + 4, 7L).toInt()

    /** `_calKey(d)`: AAAA-MM-DD (el año sin rellenar, como getFullYear()). */
    fun clave(f: Fecha): String =
        "" + f.anio + "-" + (if (f.mes < 10) "0" else "") + f.mes + "-" + (if (f.dia < 10) "0" else "") + f.dia

    private val CLAVE = Regex("""^(-?\d{1,6})-(\d{2})-(\d{2})$""")

    /**
     * Una clave tal como la escribe `_calKey` (la que viaja en estadoJson),
     * o null. Estricta a propósito: una fecha que JS no escribió así
     * (una «Invalid Date» da "NaN-NaN-NaN") no se adivina.
     */
    fun fechaDeClave(s: String?): Fecha? {
        val m = CLAVE.matchEntire(s ?: return null) ?: return null
        val f = Fecha(m.groupValues[1].toInt(), m.groupValues[2].toInt(), m.groupValues[3].toInt())
        return if (f.mes in 1..12 && f.dia in 1..31 && fechaDeDias(diasDesdeEpoca(f)) == f) f else null
    }

    /**
     * `_calFromKey(key)`: `key.split('-').map(Number)` y `new Date(y, m-1, d)`,
     * con lo que hace el constructor de Date: cada parte truncada, el mes
     * y el día desbordan ("2026-13-40" es el 9 de febrero de 2027) y un
     * año de 0 a 99 es 1900 + año. null = «Invalid Date» (alguna parte no
     * es número, o se sale del rango de fechas de JS).
     */
    fun fechaDeCalFromKey(key: String): Fecha? {
        val partes = key.split("-")
        fun parte(i: Int): Double = if (i < partes.size) CarteraContrato.textoANumero(partes[i]) else Double.NaN
        val y = parte(0)
        val m = parte(1) - 1
        val d = parte(2)
        if (listOf(y, m, d).any { it.isNaN() || it.isInfinite() }) return null
        var anio = truncar(y)
        if (anio in 0.0..99.0) anio += 1900.0
        val mes = truncar(m)
        val dia = truncar(d)
        // MakeDay: el mes desborda al año; el día, a los días.
        val anioTotal = anio + Math.floor(mes / 12.0)
        val mesEnAnio = Math.floorMod(mes.toLong(), 12L).toInt()
        if (Math.abs(anioTotal) > 400_000.0 || Math.abs(dia) > 1e9) return null
        val dias = diasDesdeEpoca(Fecha(anioTotal.toInt(), mesEnAnio + 1, 1)) + dia.toLong() - 1
        // TimeClip: ±8.64e15 ms son ±1e8 días exactos.
        if (Math.abs(dias) > 100_000_000L) return null
        return fechaDeDias(dias)
    }

    private fun truncar(x: Double): Double = if (x < 0) Math.ceil(x) else Math.floor(x)

    /** `toLowerCase()` de JS: el mapeo de Unicode sin idioma (Locale.ROOT, no el del teléfono: en turco la I sería otra). */
    fun minusculasJs(s: String): String = s.lowercase(java.util.Locale.ROOT)

    // ── Lo que mueve el estado: los oyentes de index.html ──────────

    /** 'buscarHoy' {texto}: `hoyBusqueda=(d&&d.texto||'').trim().toLowerCase()`. */
    fun alBuscar(e: Estado, texto: String): Estado = e.copy(busqueda = minusculasJs(Escrituras.recortarJs(texto)))

    /** 'hoyDia' {fechaKey}: `if(!d||!d.fechaKey) return; calSelectedDate=_calFromKey(d.fechaKey)`. null = JS queda con una fecha inválida. */
    fun alElegirDia(e: Estado, fechaKey: String): Estado? {
        if (fechaKey.isEmpty()) return e
        val f = fechaDeCalFromKey(fechaKey) ?: return null
        return e.copy(dia = f)
    }

    /** 'hoySemana' {dias}: la franja se mueve `dias` días; el día elegido no. */
    fun alMoverSemana(e: Estado, dias: Int): Estado = e.copy(franja = sumarDias(e.franja, dias))

    /** 'hoyVolverHoy': el día Y la franja vuelven a hoy (la búsqueda no se toca). */
    fun alVolverAHoy(e: Estado, ahoraMs: Long): Estado {
        val f = fechaDe(ahoraMs)
        return e.copy(dia = f, franja = f)
    }

    /** 'hoyCerrada': `hoyBusqueda=''` (el día y la franja se quedan). */
    fun alCerrar(e: Estado): Estado = e.copy(busqueda = "")

    /**
     * v421 · `_hoyAlCambiarDeDia()`: la fecha cambió de `hoyAntes` a
     * `hoyAhora` desde la última vista. Si el día elegido era el hoy de
     * antes (lo que se veía era «hoy»), pasa al nuevo hoy; la franja,
     * igual, si empezaba en ese día. Un día elegido a propósito y la
     * búsqueda no se tocan.
     */
    fun alCambiarDeDia(e: Estado, hoyAntes: Fecha, hoyAhora: Fecha): Estado {
        if (hoyAntes == hoyAhora) return e
        return e.copy(
            dia = if (e.dia == hoyAntes) hoyAhora else e.dia,
            franja = if (e.franja == hoyAntes) hoyAhora else e.franja,
        )
    }

    // ── La búsqueda ─────────────────────────────────────────────────

    /**
     * v421 · `String(v ?? '').toLowerCase()`: lo que falta es ''; lo que no
     * es texto, su texto de JS (FichaContrato.texto es el String() de JS).
     * Hasta la v420 era `(v||'').toLowerCase()` y lanzaba (JsLanza).
     */
    private fun minusculasDe(v: Any?): String = if (v == null) "" else minusculasJs(FichaContrato.texto(v))

    /** El `match` de `_hoyContratoNativo`: nombre o numCliente contienen la búsqueda. */
    private fun coincide(c: Cliente, q: String): Boolean {
        if (q.isEmpty()) return true
        if (minusculasDe(c.nombre).contains(q)) return true
        return minusculasDe(c.numCliente).contains(q)
    }

    // ── La franja de 14 días: `_franja14Dias()` + `_agendaCargaPorDow()` ──

    private fun franja(clientes: List<Cliente>, e: Estado, ahoraMs: Long, estado: (Cliente) -> String): List<Map<String, Any?>> {
        val conteo = IntArray(7)
        val vencido = BooleanArray(7)
        for (c in clientes) {
            if (estado(c) == "liquidado") continue
            val dow = Cartera.DIAS_SEMANA[c.base.diaPago] ?: continue
            conteo[dow]++
            if (estado(c) == "vencido") vencido[dow] = true
        }
        val hoy = fechaDe(ahoraMs)
        val out = ArrayList<Map<String, Any?>>(14)
        for (i in 0 until 14) {
            val d = sumarDias(e.franja, i)
            val dow = diaDeLaSemana(d)
            val m = LinkedHashMap<String, Any?>()
            m["fechaKey"] = clave(d)
            m["dow"] = DIAS_ES[dow].substring(0, 3)
            m["num"] = d.dia.toString()
            m["conteo"] = conteo[dow]
            m["vencido"] = vencido[dow]
            m["esHoy"] = d == hoy
            m["esSeleccionado"] = d == e.dia
            out.add(m)
        }
        return out
    }

    // ── El contrato en cualquier estado ─────────────────────────────

    /**
     * `_hoyContratoNativo()` completo, en el estado `e`: devuelve
     * {cabecera, secciones, vacio, textoMas, franja} (franja = franjaJson
     * ya como árbol). El estado de cada cliente se mide contra `ahoraMs`
     * (JS usa `new Date()`), y «cobrado» es cobrado EL DÍA ELEGIDO.
     *
     * Hasta la v420 lanzaba JsLanza cuando JS lanzaba (la búsqueda); desde
     * la v421 ya no.
     */
    fun armarEn(clientes: List<Cliente>, ahoraMs: Long, e: Estado): Map<String, Any?> {
        val hoy = fechaDe(ahoraMs)
        val sel = e.dia
        val dow = diaDeLaSemana(sel)
        // `(esDiaDeHoy?ahora:sel).toLocaleDateString('es-MX')`: en los dos
        // casos es el día elegido, D/M/AAAA sin ceros.
        val fechaDia = "" + sel.dia + "/" + sel.mes + "/" + sel.anio

        val estados = HashMap<String, String>()
        fun estado(c: Cliente): String = estados.getOrPut(c.base.clave) { Cartera.estado(c.base, ahoraMs) }
        fun dia(c: Cliente): Int? = Cartera.DIAS_SEMANA[c.base.diaPago]
        fun cobradoElDia(c: Cliente): Boolean = c.pagos.any { it.fecha == fechaDia }

        val clientesDia = clientes.filter { estado(it) != "liquidado" && dia(it) == dow }
        val pendientes = clientesDia.filter { !cobradoElDia(it) && estado(it) != "ruta" }
        val cobrados = clientesDia.filter { cobradoElDia(it) && estado(it) != "ruta" }
        val rutas = clientesDia.filter { estado(it) == "ruta" }
        val vencidos = clientes.filter { estado(it) == "vencido" && dia(it) != dow }

        val q = e.busqueda
        val pendShow = pendientes.filter { coincide(it, q) }
        val cobShow = cobrados.filter { coincide(it, q) }
        val rutShow = rutas.filter { coincide(it, q) }
        val venShow = vencidos.filter { coincide(it, q) }

        val porVisitar = pendientes.size + rutas.size + vencidos.size
        var recaudado = 0.0
        for (c in cobrados) {
            for (p in c.pagos) {
                if (p.fecha == fechaDia) {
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
        // v421: la fecha del día que se ve (hasta la v420, la de hoy aunque se mirara otro día).
        cabecera["fechaCompleta"] = "" + sel.dia + " de " + MESES_ES[sel.mes - 1] + " de " + sel.anio
        cabecera["cobrados"] = cobrados.size
        cabecera["pendientes"] = porVisitar
        cabecera["vencidos"] = vencidos.size
        cabecera["recaudadoTxt"] = fmt(recaudado)
        cabecera["pct"] = pct
        cabecera["aviso"] = ""

        var vacio: Map<String, Any?>? = null
        if (clientesDia.isEmpty() && vencidos.isEmpty() && rutas.isEmpty()) {
            vacio = linkedMapOf(
                "icono" to "\uD83D\uDE34",
                // v421: el día que se ve (decía «para hoy» en cualquier día).
                "titulo" to (if (sel == hoy) "Nada programado para hoy"
                    else "Nada programado para el " + minusculasJs(DIAS_ES[dow]) + " " + sel.dia),
                "detalle" to "No hay cobros para " + DIAS_ES[dow] + "."
            )
        } else if (q.isNotEmpty() && pendShow.isEmpty() && cobShow.isEmpty() && rutShow.isEmpty() && venShow.isEmpty()) {
            vacio = linkedMapOf(
                "icono" to "\uD83D\uDD0D",
                "titulo" to "Sin coincidencias",
                "detalle" to "Ningún cliente de hoy coincide con \"$q\"."
            )
        }

        fun conteo(mostrados: Int, total: Int): String = if (q.isNotEmpty()) "$mostrados de $total" else mostrados.toString()
        val secciones = ArrayList<Map<String, Any?>>()
        if (pendShow.isNotEmpty()) secciones.add(linkedMapOf(
            "tipo" to "pendiente", "titulo" to "Por cobrar hoy",
            "conteo" to conteo(pendShow.size, pendientes.size),
            "zonas" to zonas(pendShow) { c, i ->
                boleto(c, Opciones(numero = i, estado = "pendiente", puedeCobrar = true), ahoraMs)
            }
        ))
        if (cobShow.isNotEmpty()) secciones.add(linkedMapOf(
            "tipo" to "cobrado", "titulo" to "Ya cobrados",
            "conteo" to conteo(cobShow.size, cobrados.size),
            "zonas" to zonas(cobShow) { c, _ ->
                val h = c.pagos.firstOrNull { it.fecha == fechaDia }
                // `monto: h ? h.monto : c.cuotaSemanal` y después
                // `o.monto != null ? o.monto : c.cuotaSemanal`: un pago
                // sin monto cae a la cuota.
                boleto(c, Opciones(estado = "cobrado", estadoTexto = "Cobrado",
                    monto = h?.monto ?: c.cuotaSemanal, puedeCobrar = false), ahoraMs)
            }
        ))
        if (rutShow.isNotEmpty()) secciones.add(linkedMapOf(
            "tipo" to "ruta", "titulo" to "Rutas de hoy",
            "conteo" to conteo(rutShow.size, rutas.size),
            "zonas" to zonas(rutShow) { c, i ->
                boleto(c, Opciones(numero = i, estado = "ruta", estadoTexto = "Ruta",
                    sinMonto = true, puedeCobrar = false), ahoraMs)
            }
        ))
        var textoMas = ""
        if (venShow.isNotEmpty()) {
            val primeros = venShow.take(5)
            secciones.add(linkedMapOf(
                "tipo" to "vencido", "titulo" to "Vencidos sin cobrar",
                "conteo" to conteo(venShow.size, vencidos.size),
                "zonas" to zonas(primeros) { c, i ->
                    val atras = Cartera.atraso(c.base, ahoraMs) ?: 0
                    boleto(c, Opciones(numero = i, estado = "vencido", estadoTexto = "Vencido",
                        metaExtra = "$atras cuota" + (if (atras > 1) "s" else "") + " atrás",
                        puedeCobrar = false), ahoraMs)
                }
            ))
            if (venShow.size > 5) textoMas = "Ver los ${venShow.size - 5} vencidos restantes en Cartera"
        }

        val contrato = LinkedHashMap<String, Any?>()
        contrato["cabecera"] = cabecera
        contrato["secciones"] = secciones
        contrato["vacio"] = vacio
        contrato["textoMas"] = textoMas
        contrato["franja"] = franja(clientes, e, ahoraMs, ::estado)
        return contrato
    }
    // ═══ fin de HOY EN CUALQUIER DÍA (v418) ═══

}
