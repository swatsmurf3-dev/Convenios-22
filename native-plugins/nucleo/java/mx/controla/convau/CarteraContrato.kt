package mx.controla.convau

import java.math.BigInteger
import java.text.Normalizer
import java.util.Calendar
import java.util.Date
import java.util.GregorianCalendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * CarteraContrato — lo que JS le manda a Cartera, armado en Kotlin (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Port de la sección «CARTERA NATIVA» de www/index.html: lo que arman
 * `_kpisCarteraAJson`, `_agruparZona` + `_grupoUrgenciaAJson`,
 * `_cli2PorZona` / `_cli2PorZonaFiltrada` + `_gruposZonaConMapa` +
 * `_grupoZonaAJson` (con `_cli2ZonaStats`, `_cli2Nivel` y el mapa:
 * `_mapaHash`, `_mapaPuntoDe`, `_mapaSepararPuntos`, `_mapaPosiciones`)
 * y `_clienteCarteraAJson`, más `getList`, `estadoCliente`, `pagoIdx` y
 * `esNoContactable`. Produce el MISMO árbol que JS le entrega a
 * CarteraSheetPlugin en mostrarCartera/actualizarCartera:
 *
 *   { kpis, gruposUrgencia, gruposZona, zonasDisponibles }
 *
 * que son kpisJson, gruposUrgenciaJson, gruposZonaJson y
 * zonasDisponiblesJson ya como mapas y listas.
 *
 * Hoy, sin WebView, ES lo que se pinta: CarteraDirecto le da a la
 * pantalla este árbol (con las miniaturas de JS), y EspejoCartera lo
 * compara contra el de JS cuando JS manda (ver MIGRACION.md, paso 3).
 *
 * ALCANCE: la cartera SIN miniaturas; hasta la v417 también sin filtros
 * ni búsqueda. Desde la v418 armar() recibe los filtros que JS dice tener
 * (estadoJson: `_carteraFiltro*` y `dashBusqueda`) y los aplica igual que
 * `_listaFiltradaCartera`. La miniatura (`fotoMiniDataUrl`) sale de las
 * que mandó JS. EspejoCartera quita la miniatura de lo que mandó JS
 * (sinMiniaturas); sin el estado de JS (interruptor apagado) no compara
 * cuando algún filtro dejó clientes fuera (dejaClientesFuera).
 *
 * ─────────────────────────────────────────────────────────────────
 * TRABAJA SOBRE LA CARTERA CRUDA, CON LA ARITMÉTICA DE JS
 * ─────────────────────────────────────────────────────────────────
 * La entrada es la cartera tal como la guarda Firebase (clave + el mapa
 * de DataSnapshot.value), no Cartera.Cliente. Y por eso NO se reutiliza
 * Cartera.estado(): trabaja con campos Int, y JS trabaja con lo que haya
 * guardado, con sus reglas de JS:
 *
 *   · Un número guardado como TEXTO se compara como texto contra otro
 *     texto: pagosRealizados "9" >= numeroPagos "30" es VERDADERO ("9"
 *     va después de "3"), y JS dice «liquidado». Cartera.kt los pasa a
 *     Int y diría «vencido».
 *   · numeroPagos ausente es NaN: el convenio sale «activo» y su deuda
 *     `null` (JSON.stringify(NaN)). Cartera.kt lo lee como 0 y diría
 *     «liquidado».
 *   · fechaInicio "2026-3-5" (sin ceros) o con espacios alrededor, V8 la
 *     lee a medianoche LOCAL; "2026-03-05", a medianoche UTC. Cartera.kt
 *     lee las dos en UTC.
 *
 * HoyContrato vive con esas tres exclusiones anotadas (espejo-hoy.mjs).
 * Aquí la entrada es cruda y no hay dónde esconderlas, así que se
 * reproducen: numeroJs, menorJs y fechaJs son el ToNumber, el `<` y el
 * `new Date(x)` de JS, uno por uno. Cuando Hoy también lea la cartera
 * cruda, puede usarlos y las exclusiones desaparecen de los dos lados.
 *
 * SÍ se reutiliza HoyContrato donde ya resuelve lo mismo: la verdad de
 * JS (`verdadero`), `String(x)` (`texto`), el `\s` de JS y el orden de
 * `localeCompare(b, 'es')` (`compararEs`, medido contra la ICU).
 *
 * ─────────────────────────────────────────────────────────────────
 * EL ORDEN DE LOS CLIENTES ES EL DE JS, NO EL DE ANDROID
 * ─────────────────────────────────────────────────────────────────
 * Dentro de cada zona los clientes van por urgencia con un sort ESTABLE:
 * a igual urgencia manda el orden de getList(), que es
 * `Object.entries(snap.val())`. El SDK Web arma ese objeto recorriendo
 * los hijos en el orden de claves de Firebase (enteros de 32 bits
 * primero, por valor; luego texto) y V8 pone al frente las claves que
 * parecen índice de arreglo ("7", "12"), de menor a mayor. El SDK de
 * Android entrega los hijos en SU orden. Para no depender de eso,
 * enOrdenDeJs() ordena la cartera cruda exactamente como la ve JS.
 * Lo mismo con Object.keys de los grupos por zona: una colonia que se
 * llama "10" va antes que "Centro" (ordenDeObjetoJs).
 *
 * ─────────────────────────────────────────────────────────────────
 * EL MAPA SE CALCULA CON EL Math.hypot DE V8
 * ─────────────────────────────────────────────────────────────────
 * `_mapaSepararPuntos` repite hasta 200 vueltas de empujones con
 * Math.hypot. El de V8 (suma de Kahan normalizada) y el de Java (fdlibm)
 * pueden diferir en el último bit, y 200 vueltas lo convierten en otra
 * posición. hypotV8() es el algoritmo de V8 (src/builtins/math.tq).
 *
 * Kotlin puro, sin Android y SIN org.json (en las pruebas JUnit del CI
 * org.json es un esqueleto que lanza). Lo prueban CarteraContratoTest y
 * herramientas/espejo-cartera-contrato.mjs, que transcribe este archivo
 * y lo compara contra el JS de producción ejecutado de verdad.
 */
object CarteraContrato {

    /** La clave interna de «Sin zona»: la misma que usa Hoy. */
    const val SIN_ZONA = "__sin_zona__"

    /** index.html — ZONA_NC. */
    const val ZONA_NC = "Cambio de domicilio"

    /** La única parte del cliente que Kotlin no puede armar: ver sinMiniaturas. */
    const val CAMPO_MINIATURA = "fotoMiniDataUrl"

    /** `7*864e5` de pagoIdx. */
    private const val MS_SEMANA = 7 * 864e5

    /** index.html — _ORDEN_URG_CARTERA. */
    private val ORDEN_URG = mapOf("vencido" to 0, "activo" to 1, "ruta" to 2, "liquidado" to 3)

    /**
     * Un elemento de getList(): `{...v, _k: k}`.
     *
     * `eco` es la copia `{...c, _ecoZona: true}` que _cli2PorZona pone en
     * la zona original de un No contactable. También vale si el propio
     * cliente trae un `_ecoZona` guardado: JS pregunta `c._ecoZona` y no
     * distingue una cosa de la otra.
     */
    class Cli(val clave: String, val v: Map<String, Any?>, marcadoEco: Boolean = false) {
        val eco: Boolean = marcadoEco || HoyContrato.verdadero(v["_ecoZona"])
    }

    // ── Verdades de JS que HoyContrato no tenía ─────────────────────

    /** `a || b`: devuelve el valor tal cual, no un booleano. */
    fun oJs(a: Any?, b: Any?): Any? = if (HoyContrato.verdadero(a)) a else b

    /**
     * ToNumber de JS. null es `undefined` (Firebase no guarda null: un
     * campo que falta, falta). Un mapa es "[object Object]" → NaN; una
     * lista pasa por su texto: [5] → "5" → 5, [] → "" → 0.
     */
    fun numeroJs(v: Any?): Double = when (v) {
        null -> Double.NaN
        is Boolean -> if (v) 1.0 else 0.0
        is Number -> v.toDouble()
        is String -> textoANumero(v)
        is List<*> -> textoANumero(HoyContrato.texto(v))
        else -> Double.NaN
    }

    private val DECIMAL_JS = Regex("""^[+-]?(?:Infinity|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)$""")

    /**
     * StringToNumber de JS: " 12 " → 12, "" → 0, "0x1F" → 31, "12abc" y
     * "1_000" → NaN. No se usa toDoubleOrNull(): acepta "12f", "NaN" y
     * hexadecimales con exponente que JS rechaza.
     */
    fun textoANumero(s: String): Double {
        val t = recortar(s, false)
        if (t.isEmpty()) return 0.0
        if (t.length > 2 && t[0] == '0') {
            val base = when (t[1]) {
                'x', 'X' -> 16
                'o', 'O' -> 8
                'b', 'B' -> 2
                else -> 0
            }
            if (base != 0) {
                val cuerpo = t.substring(2)
                for (c in cuerpo) if (digitoAscii(c) !in 0 until base) return Double.NaN
                return BigInteger(cuerpo, base).toDouble()
            }
        }
        if (!DECIMAL_JS.matches(t)) return Double.NaN
        return when (t) {
            "Infinity", "+Infinity" -> Double.POSITIVE_INFINITY
            "-Infinity" -> Double.NEGATIVE_INFINITY
            else -> t.toDouble()
        }
    }

    /** Solo dígitos ASCII: Character.digit también acepta los arábigos. */
    private fun digitoAscii(c: Char): Int = when (c) {
        in '0'..'9' -> c - '0'
        in 'a'..'z' -> c - 'a' + 10
        in 'A'..'Z' -> c - 'A' + 10
        else -> 99
    }

    /**
     * `trim()` de JS. `deFecha`: el analizador de fechas de V8 salta los
     * mismos espacios MENOS U+2028 y U+2029 (medido: con ellos da NaN).
     */
    private fun recortar(s: String, deFecha: Boolean): String {
        fun espacio(c: Char): Boolean =
            HoyContrato.esEspacioJs(c) && !(deFecha && (c == '\u2028' || c == '\u2029'))
        var i = 0
        var j = s.length
        while (i < j && espacio(s[i])) i++
        while (j > i && espacio(s[j - 1])) j--
        return s.substring(i, j)
    }

    /** ToPrimitive: un mapa es "[object Object]"; una lista, su texto. */
    private fun primitivo(v: Any?): Any? = when (v) {
        is Map<*, *> -> "[object Object]"
        is List<*> -> HoyContrato.texto(v)
        else -> v
    }

    /**
     * `a < b` de JS. null = undefined (algún lado es NaN), que hace
     * falsos a `<`, `>` y `>=` a la vez.
     *
     * Si los DOS son texto se comparan como texto, carácter por carácter
     * (unidades UTF-16, igual que String.compareTo): "9" < "30" es falso.
     * Si no, los dos pasan a número.
     */
    fun menorJs(a: Any?, b: Any?): Boolean? {
        val x = primitivo(a)
        val y = primitivo(b)
        if (x is String && y is String) return x < y
        val p = numeroJs(x)
        val q = numeroJs(y)
        if (p.isNaN() || q.isNaN()) return null
        return p < q
    }

    /** `a >= b`: undefined también da falso. */
    fun mayorOIgualJs(a: Any?, b: Any?): Boolean = menorJs(a, b) == false

    /** `a > b`. */
    fun mayorJs(a: Any?, b: Any?): Boolean = menorJs(b, a) == true

    /** `a !== b` negado, para lo que llega de Firebase. Dos mapas o dos listas nunca son el mismo objeto. */
    fun igualEstrictoJs(a: Any?, b: Any?): Boolean = when {
        a == null || b == null -> a == null && b == null
        a is Number && b is Number -> a.toDouble() == b.toDouble()
        a is String && b is String -> a == b
        a is Boolean && b is Boolean -> a == b
        else -> false
    }

    // ── Fechas: new Date(x) ─────────────────────────────────────────

    private val ISO_FECHA = Regex("""^(\d{4})-(\d{2})-(\d{2})$""")
    private val ISO_FECHA_HORA = Regex("""^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:\d{2})?$""")
    private val FECHA_SUELTA = Regex("""^([1-9]\d{3})[-/](\d{1,2})[-/](\d{1,2})$""")

    /**
     * `new Date(v).getTime()` con UN argumento, como lo hace pagoIdx con
     * `c.fechaInicio`. NaN = fecha inválida.
     *
     * Un número son milisegundos; un booleano, 0 o 1; un mapa, NaN; una
     * lista, su texto. El texto, en fechaTextoAMs.
     */
    fun fechaJs(v: Any?): Double = when (v) {
        null -> Double.NaN
        is String -> recorteDeTiempo(fechaTextoAMs(v))
        is Map<*, *> -> Double.NaN
        is List<*> -> recorteDeTiempo(fechaTextoAMs(HoyContrato.texto(v)))
        else -> recorteDeTiempo(numeroJs(v))
    }

    /**
     * Date.parse de V8 en las formas que de verdad pueden estar en
     * fechaInicio. Medidas una por una contra V8 en espejo-cartera-contrato:
     *
     *   "2026-07-20"                 medianoche UTC (lo que guarda el
     *                                <input type="date">; ver CAMBIOS-v414)
     *   "2026-07-20T10:00[:00[.5]]"  hora LOCAL; con Z o ±HH:mm, esa zona
     *   "2026-7-5", "2026/07/20",
     *   " 2026-07-20 "               medianoche LOCAL (el analizador
     *                                viejo de V8, no el ISO)
     *
     * Día 1–31 sin mirar el mes, como V8: "2026-02-30" es el 2 de marzo.
     *
     * Todo lo demás da NaN aquí. V8 adivina algunas formas más ("5/3/2026"
     * es el 3 de MAYO; "12" es diciembre de 2001) que no se reproducen: si
     * alguna aparece en la cartera real, el espejo lo dice con la clave
     * del cliente, que es justo lo que hace falta para corregir el dato.
     */
    fun fechaTextoAMs(s: String): Double {
        val iso = ISO_FECHA.matchEntire(s)
        if (iso != null) {
            val g = iso.groupValues
            return msDe(g[1].toInt(), g[2].toInt(), g[3].toInt(), 0, 0, 0, 0, local = false, desfaseMin = 0)
        }
        val completa = ISO_FECHA_HORA.matchEntire(s)
        if (completa != null) {
            val g = completa.groupValues
            val seg = if (g[6].isEmpty()) 0 else g[6].toInt()
            // Solo cuentan tres decimales, sin redondear: ".9999" son 999 ms.
            val ms = if (g[7].isEmpty()) 0 else (g[7] + "00").substring(0, 3).toInt()
            val zona = g[8]
            var desfase = 0
            if (zona.length == 6) {
                val hh = zona.substring(1, 3).toInt()
                val mm = zona.substring(4, 6).toInt()
                if (hh > 23 || mm > 59) return Double.NaN
                desfase = (hh * 60 + mm) * (if (zona[0] == '-') -1 else 1)
            }
            return msDe(g[1].toInt(), g[2].toInt(), g[3].toInt(), g[4].toInt(), g[5].toInt(), seg, ms,
                local = zona.isEmpty(), desfaseMin = desfase)
        }
        val suelta = FECHA_SUELTA.matchEntire(recortar(s, true))
        if (suelta != null) {
            val g = suelta.groupValues
            return msDe(g[1].toInt(), g[2].toInt(), g[3].toInt(), 0, 0, 0, 0, local = true, desfaseMin = 0)
        }
        return Double.NaN
    }

    /**
     * La marca de tiempo de una fecha y hora ya validadas en rango (el
     * día puede desbordar el mes, como en V8). `local`: en la zona del
     * teléfono, como hace JS; si no, UTC menos `desfaseMin`.
     */
    private fun msDe(
        a: Int, mes: Int, dia: Int, h: Int, mi: Int, s: Int, ms: Int,
        local: Boolean, desfaseMin: Int
    ): Double {
        if (mes !in 1..12 || dia !in 1..31 || h !in 0..24 || mi !in 0..59 || s !in 0..59) return Double.NaN
        if (h == 24 && (mi != 0 || s != 0 || ms != 0)) return Double.NaN
        if (local) {
            // GregorianCalendar y no Calendar.getInstance(): con el
            // teléfono en tailandés o japonés, getInstance() da otro
            // calendario. Y gregoriano hacia atrás sin fin, como JS: el
            // de Java cambia a juliano antes de 1582.
            val cal = GregorianCalendar(TimeZone.getDefault())
            cal.gregorianChange = Date(Long.MIN_VALUE)
            cal.clear()
            cal.set(a, mes - 1, dia, h, mi, s)
            cal.set(Calendar.MILLISECOND, ms)
            return cal.timeInMillis.toDouble()
        }
        val dias = diasDesdeEpoca(a.toLong(), mes, 1) + (dia - 1)
        return dias * 86_400_000.0 + h * 3_600_000.0 + mi * 60_000.0 + s * 1000.0 + ms - desfaseMin * 60_000.0
    }

    /** Días desde el 1-ene-1970 de una fecha del calendario gregoriano (algoritmo de H. Hinnant). */
    private fun diasDesdeEpoca(a0: Long, m: Int, d: Int): Long {
        val a = if (m <= 2) a0 - 1 else a0
        val era = (if (a >= 0) a else a - 399) / 400
        val yoe = a - era * 400
        val mp = (m + 9) % 12
        val doy = (153 * mp + 2) / 5 + d - 1
        val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146097 + doe - 719468
    }

    /** TimeClip: fuera de ±8.64e15 ms no es fecha; lo demás, entero hacia el cero. */
    private fun recorteDeTiempo(t: Double): Double {
        if (t.isNaN() || t.isInfinite() || Math.abs(t) > 8.64e15) return Double.NaN
        return (if (t < 0) Math.ceil(t) else Math.floor(t)) + 0.0
    }

    // ── estadoCliente, pagoIdx, esNoContactable ────────────────────

    /** index.html — pagoIdx(c), con NaN y todo. */
    fun pagoIdxJs(v: Map<String, Any?>, ahoraMs: Long): Double {
        val ini = fechaJs(v["fechaInicio"])
        val semanas = Math.floor((ahoraMs.toDouble() - ini) / MS_SEMANA) + 1
        return Math.min(semanas, numeroJs(v["numeroPagos"]))
    }

    /**
     * index.html — estadoCliente(c). El orden de las preguntas es el de
     * JS (CLAUDE.md §10): ruta primero, porque no trae monto ni plazo.
     */
    fun estadoJs(v: Map<String, Any?>, ahoraMs: Long): String {
        if (v["tipo"] == "ruta") return if (HoyContrato.verdadero(v["liquidadoManual"])) "liquidado" else "ruta"
        val hechos = oJs(v["pagosRealizados"], 0L)
        if (mayorOIgualJs(hechos, v["numeroPagos"])) return "liquidado"
        if (mayorJs(pagoIdxJs(v, ahoraMs), hechos)) return "vencido"
        return "activo"
    }

    /** index.html — esNoContactable(c). */
    fun esNoContactable(v: Map<String, Any?>): Boolean =
        HoyContrato.verdadero(v["noContactable"]) || v["zona"] == ZONA_NC

    // ── El orden de JS ──────────────────────────────────────────────

    private val ENTERO_FIREBASE = Regex("""^-?(0*)\d{1,10}$""")

    /** tryParseInt de firebase-database 10.12.2: un entero de 32 bits, o null. */
    fun enteroFirebase(k: String): Long? {
        if (!ENTERO_FIREBASE.matches(k)) return null
        val n = k.toLong()
        return if (n >= Int.MIN_VALUE && n <= Int.MAX_VALUE) n else null
    }

    /**
     * nameCompare de firebase-database 10.12.2: el orden en que el SDK Web
     * recorre los hijos al armar snap.val(). Enteros primero, por valor (a
     * igual valor, el más corto: "7" antes que "007"); luego el texto.
     */
    fun compararClavesFirebase(a: String, b: String): Int {
        if (a == b) return 0
        val x = enteroFirebase(a)
        val y = enteroFirebase(b)
        return when {
            x != null && y != null -> if (x == y) a.length - b.length else x.compareTo(y)
            x != null -> -1
            y != null -> 1
            else -> if (a < b) -1 else 1
        }
    }

    /** ¿La clave es índice de arreglo? Esas van al frente de un objeto de JS. */
    fun esIndiceJs(k: String): Boolean {
        if (k.isEmpty() || k.length > 10) return false
        if (k == "0") return true
        if (k[0] !in '1'..'9') return false
        for (c in k) if (c !in '0'..'9') return false
        return k.toLong() <= 4294967294L
    }

    /** El orden de Object.keys: los índices de menor a mayor y luego lo demás en el orden en que entró. */
    fun ordenDeObjetoJs(claves: Collection<String>): List<String> {
        val indices = claves.filter { esIndiceJs(it) }.sortedBy { it.toLong() }
        return indices + claves.filter { !esIndiceJs(it) }
    }

    /** La cartera cruda en el orden de getList(). Ver la cabecera. */
    fun enOrdenDeJs(crudos: List<Pair<String, Map<String, Any?>>>): List<Pair<String, Map<String, Any?>>> {
        val porFirebase = crudos.sortedWith(Comparator { a, b -> compararClavesFirebase(a.first, b.first) })
        val indices = porFirebase.filter { esIndiceJs(it.first) }.sortedBy { it.first.toLong() }
        return indices + porFirebase.filter { !esIndiceJs(it.first) }
    }

    // ── El mapa ─────────────────────────────────────────────────────

    /**
     * Math.hypot de V8 (src/builtins/math.tq), para dos valores: se
     * normaliza al mayor y se suma con compensación de Kahan. No es el
     * Math.hypot de Java; ver la cabecera.
     */
    fun hypotV8(a: Double, b: Double): Double {
        val valores = doubleArrayOf(a, b)
        val abs = DoubleArray(2)
        var hayNaN = false
        var max = 0.0
        for (i in 0..1) {
            val v = valores[i]
            if (v.isNaN()) {
                hayNaN = true
            } else {
                val x = Math.abs(v)
                abs[i] = x
                if (x > max) max = x
            }
        }
        if (max == Double.POSITIVE_INFINITY) return Double.POSITIVE_INFINITY
        if (hayNaN) return Double.NaN
        if (max == 0.0) return 0.0
        var suma = 0.0
        var compensacion = 0.0
        for (i in 0..1) {
            val n = abs[i] / max
            val sumando = n * n - compensacion
            val preliminar = suma + sumando
            compensacion = (preliminar - suma) - sumando
            suma = preliminar
        }
        return Math.sqrt(suma) * max
    }

    /** index.html — _mapaHash: FNV-1a sobre las unidades UTF-16, sin signo. */
    fun mapaHash(txt: String): Long {
        var h = -2128831035           // 2166136261 en 32 bits
        for (c in txt) {
            h = h xor c.code
            h *= 16777619             // Math.imul: se queda con los 32 bits bajos
        }
        return h.toLong() and 0xFFFFFFFFL
    }

    /** Un punto del mapa, con su nombre. */
    class Punto(val n: String, var x: Double, var y: Double)

    /** index.html — _mapaPuntoDe. */
    fun mapaPuntoDe(nombre: String): Punto {
        val h = mapaHash(nombre)
        val h2 = (h.toInt() * -1640531535).toLong() and 0xFFFFFFFFL   // Math.imul(h, 2654435761) >>> 0
        return Punto(
            nombre,
            0.08 + (h % 10000).toDouble() / 10000 * 0.84,
            0.08 + (h2 % 10000).toDouble() / 10000 * 0.84
        )
    }

    /** index.html — _mapaSepararPuntos, empujón por empujón y en el mismo orden. */
    fun separarPuntos(pts: List<Punto>): List<Punto> {
        val n = pts.size
        if (n < 2) return pts
        val min = 0.78 / Math.sqrt(n.toDouble())
        val p = pts.map { Punto(it.n, it.x, it.y) }
        for (vuelta in 0 until 200) {
            var movio = false
            for (i in 0 until n) {
                for (j in i + 1 until n) {
                    var dx = p[j].x - p[i].x
                    var dy = p[j].y - p[i].y
                    var d = hypotV8(dx, dy)
                    if (d >= min) continue
                    if (d < 1e-9) {
                        dx = 1e-3
                        dy = if (i % 2 != 0) 1e-3 else -1e-3
                        d = hypotV8(dx, dy)
                    }
                    val empuje = (min - d) / 2 / d
                    p[i].x -= dx * empuje
                    p[i].y -= dy * empuje
                    p[j].x += dx * empuje
                    p[j].y += dy * empuje
                    movio = true
                }
            }
            for (o in p) {
                o.x = Math.min(0.94, Math.max(0.06, o.x))
                o.y = Math.min(0.94, Math.max(0.06, o.y))
            }
            if (!movio) break
        }
        return p
    }

    /** index.html — _mapaPosiciones. */
    fun mapaPosiciones(nombres: List<String>): Map<String, Punto> {
        val m = HashMap<String, Punto>()
        for (p in separarPuntos(nombres.map { mapaPuntoDe(it) })) m[p.n] = p
        return m
    }

    // ── Lo que viaja a Cartera ──────────────────────────────────────

    /** JSON.stringify de un número: NaN e Infinity viajan como null. */
    private fun numeroAJson(d: Double): Any? = if (d.isNaN() || d.isInfinite()) null else d

    /** `c.zona || '__sin_zona__'` como clave de objeto (String(zona)). v474: la usa también ZonasPrecisas (internal). */
    internal fun claveZona(zona: Any?): String = if (HoyContrato.verdadero(zona)) HoyContrato.texto(zona) else SIN_ZONA

    /** index.html — _clienteCarteraAJson, sin fotoMiniDataUrl. */
    private fun clienteAJson(c: Cli, esEcoZona: Boolean, estado: String): Map<String, Any?> {
        val v = c.v
        val hechos = oJs(v["pagosRealizados"], 0L)
        val m = LinkedHashMap<String, Any?>()
        m["clienteId"] = c.clave
        m["nombre"] = oJs(v["nombre"], "")
        m["domicilio"] = oJs(v["domicilio"], "")
        m["telefono"] = oJs(v["telefono"], "")
        m["numCliente"] = oJs(v["numCliente"], "")
        m["zona"] = oJs(v["zona"], "")
        m["tipo"] = oJs(v["tipo"], "")
        m["diaPago"] = oJs(v["diaPago"], "")
        m["estado"] = estado
        // Ruta no trae numeroPagos ni cuota (CLAUDE.md §10): NaN, y JSON lo manda como null.
        m["deudaTotal"] = numeroAJson(
            Math.max(0.0, numeroJs(v["numeroPagos"]) - numeroJs(hechos)) * numeroJs(oJs(v["cuotaSemanal"], 0L))
        )
        m["pagosRealizados"] = hechos
        m["numeroPagos"] = oJs(v["numeroPagos"], 1L)
        m["esNoContactable"] = esNoContactable(v)
        m["esEcoZona"] = esEcoZona
        m["sinGps"] = !(HoyContrato.verdadero(v["domLat"]) && HoyContrato.verdadero(v["domLng"]))
        return m
    }

    /** Por urgencia, estable: a igual urgencia queda el orden de getList(). */
    private fun porUrgencia(clientes: List<Cli>, estado: (Cli) -> String): List<Cli> =
        clientes.sortedBy { ORDEN_URG[estado(it)] ?: 9 }

    /** index.html — _agruparZona + _grupoUrgenciaAJson. */
    private fun gruposUrgencia(lista: List<Cli>, estado: (Cli) -> String): List<Map<String, Any?>> {
        val g = LinkedHashMap<String, MutableList<Cli>>()
        for (c in lista) g.getOrPut(claveZona(c.v["zona"])) { ArrayList() }.add(c)
        val claves = ordenDeObjetoJs(g.keys).sortedWith(Comparator { a, b ->
            when {
                a == b -> 0
                a == SIN_ZONA -> 1
                b == SIN_ZONA -> -1
                else -> HoyContrato.compararEs(a, b)
            }
        })
        val out = ArrayList<Map<String, Any?>>()
        for (k in claves) {
            val clientes = g.getValue(k)
            val ord = porUrgencia(clientes, estado)
            val m = LinkedHashMap<String, Any?>()
            m["zonaKey"] = k
            m["zonaTitulo"] = if (k == SIN_ZONA) "Sin zona" else k
            m["hasVencidos"] = ord.any { estado(it) == "vencido" }
            m["total"] = clientes.size
            m["clientes"] = ord.map { clienteAJson(it, false, estado(it)) }
            out.add(m)
        }
        return out
    }

    /**
     * index.html — _cli2PorZonaFiltrada (y _cli2PorZona sobre la lista
     * completa): cada cliente en su zona y, si es No contactable con otra
     * zona original, su copia «eco» allá. Las claves salen en el orden de
     * inserción; quien las recorra pasa por ordenDeObjetoJs.
     */
    private fun porZona(lista: List<Cli>): LinkedHashMap<String, MutableList<Cli>> {
        val grupos = LinkedHashMap<String, MutableList<Cli>>()
        for (c in lista) grupos.getOrPut(claveZona(c.v["zona"])) { ArrayList() }.add(c)
        for (c in lista) {
            val original = c.v["zonaOriginal"]
            if (esNoContactable(c.v) && HoyContrato.verdadero(original) && !igualEstrictoJs(original, c.v["zona"])) {
                grupos.getOrPut(HoyContrato.texto(original)) { ArrayList() }.add(Cli(c.clave, c.v, marcadoEco = true))
            }
        }
        return grupos
    }

    /** index.html — _cli2Nivel. */
    private fun nivel(pct: Int): String = if (pct >= 35) "bad" else if (pct >= 15) "warn" else "ok"

    /** index.html — _grupoZonaAJson (con _cli2ZonaStats). */
    private fun grupoZona(zona: String, clientes: List<Cli>, pos: Punto?, estado: (Cli) -> String): Map<String, Any?> {
        val ord = porUrgencia(clientes, estado)
        // Los «eco» no cuentan para la urgencia; los de ruta tampoco:
        // no tienen calendario que incumplir.
        val cobrables = clientes.filter { !it.eco && estado(it) != "ruta" }
        val vencidos = cobrables.count { estado(it) == "vencido" }
        // Math.round de Java: el .5 sube, como en JS (kotlin.math.round lo manda al par).
        val pct = if (cobrables.isNotEmpty()) Math.round(vencidos.toDouble() / cobrables.size * 100).toInt() else 0
        val total = clientes.size
        val m = LinkedHashMap<String, Any?>()
        m["zonaKey"] = zona
        m["zonaTitulo"] = if (zona == SIN_ZONA) "Sin zona" else zona
        m["hasVencidos"] = vencidos > 0
        m["total"] = total
        m["pct"] = pct
        m["nivel"] = nivel(pct)
        m["mapaX"] = pos?.x
        m["mapaY"] = pos?.y
        m["pendientes"] = vencidos
        m["mapaPie"] = if (vencidos > 0) "$vencidos" + (if (vencidos == 1) " vencido" else " vencidos")
            else "$total" + (if (total == 1) " cliente" else " clientes")
        m["clientes"] = ord.map { clienteAJson(it, it.eco, estado(it)) }
        return m
    }

    /**
     * El contrato de Cartera. `crudos` es
     * FirebaseNativeBridge.clientesCrudosParaEspejo(), en cualquier orden.
     * `ahoraMs` hace de `new Date()` en pagoIdx. `filtros` (v418): los de
     * JS (`_listaFiltradaCartera`); sin ellos, la cartera completa.
     *
     * Hasta la v420 lanzaba HoyContrato.JsLanza donde JS lanzaba (la
     * búsqueda sobre un cliente sin nombre o numCliente de texto). Desde la
     * v421 la búsqueda de JS ya no lanza y esto tampoco (ver filtrar()).
     *
     * `porPalabras` (v428): la regla de la búsqueda; ver
     * BUSQUEDA_POR_PALABRAS. Solo las pruebas lo pasan a mano.
     */
    fun armar(
        crudos: List<Pair<String, Map<String, Any?>>>, ahoraMs: Long, filtros: Filtros = Filtros(),
        porPalabras: Boolean = BUSQUEDA_POR_PALABRAS
    ): Map<String, Any?> {
        val lista = enOrdenDeJs(crudos).map { Cli(it.first, it.second) }
        val estados = HashMap<String, String>()
        // Función local y no lambda en un val: se llama desde varios sitios (CLAUDE.md §7).
        fun estado(c: Cli): String = estados.getOrPut(c.clave) { estadoJs(c.v, ahoraMs) }
        val filtrada = if (filtros.vacios()) lista else filtrar(lista, filtros, ::estado, porPalabras)

        // _kpisCarteraAJson — siempre sobre la cartera completa. OJO: aquí
        // la cuota va SIN `||0`, así que un cliente sin cuota (una ruta del
        // banco) vuelve NaN la suma entera y JS manda porCobrar: null.
        var porCobrar = 0.0
        for (c in lista) {
            porCobrar += Math.max(0.0, numeroJs(c.v["numeroPagos"]) - numeroJs(oJs(c.v["pagosRealizados"], 0L))) *
                numeroJs(c.v["cuotaSemanal"])
        }
        val kpis = LinkedHashMap<String, Any?>()
        kpis["vencidos"] = lista.count { estado(it) == "vencido" }
        kpis["porCobrar"] = numeroAJson(porCobrar)
        kpis["total"] = lista.size
        kpis["activos"] = lista.count { estado(it) == "activo" }
        kpis["liquidados"] = lista.count { estado(it) == "liquidado" }
        kpis["rutas"] = lista.count { estado(it) == "ruta" }

        // _gruposZonaConMapa(_cli2PorZonaFiltrada(listaFiltrada)): el
        // catálogo (todas las zonas, para que el mapa no cambie de forma al
        // filtrar) primero, luego lo filtrado.
        val catalogo = porZona(lista)
        val grupos = porZona(filtrada)
        val nombres = LinkedHashSet<String>()
        nombres.addAll(ordenDeObjetoJs(catalogo.keys))
        nombres.addAll(ordenDeObjetoJs(grupos.keys))
        val pos = mapaPosiciones(nombres.toList())
        val gruposZona = nombres.map { z -> grupoZona(z, grupos[z] ?: emptyList(), pos[z], ::estado) }

        val contrato = LinkedHashMap<String, Any?>()
        contrato["kpis"] = kpis
        contrato["gruposUrgencia"] = gruposUrgencia(filtrada, ::estado)
        contrato["gruposZona"] = gruposZona
        contrato["zonasDisponibles"] = ordenDeObjetoJs(catalogo.keys)
        return contrato
    }

    // ── Lo que EspejoCartera hace con lo que mandó JS ───────────────

    /**
     * Lo que mandó JS, sin `fotoMiniDataUrl` en ningún cliente.
     *
     * La miniatura sale de window.fotoMini(), que la lee de fotosMini/,
     * un nodo de Firebase que el lado nativo no escucha. Se quita en vez
     * de dar por buena cualquier cosa: todo lo demás del cliente se
     * compara igual.
     */
    fun sinMiniaturas(arbol: Map<String, Any?>): Map<String, Any?> {
        val out = LinkedHashMap<String, Any?>(arbol)
        for (clave in listOf("gruposUrgencia", "gruposZona")) {
            val grupos = arbol[clave] as? List<*> ?: continue
            val nuevos = ArrayList<Any?>(grupos.size)
            for (g in grupos) nuevos.add(grupoSinMiniaturas(g))
            out[clave] = nuevos
        }
        return out
    }

    private fun grupoSinMiniaturas(g: Any?): Any? {
        if (g !is Map<*, *>) return g
        val copia = LinkedHashMap<String, Any?>()
        for ((k, x) in g) copia[k.toString()] = x
        val clientes = g["clientes"] as? List<*> ?: return copia
        val limpios = ArrayList<Any?>(clientes.size)
        for (c in clientes) {
            if (c is Map<*, *>) {
                val m = LinkedHashMap<String, Any?>()
                for ((k, x) in c) if (k != CAMPO_MINIATURA) m[k.toString()] = x
                limpios.add(m)
            } else {
                limpios.add(c)
            }
        }
        copia["clientes"] = limpios
        return copia
    }

    /**
     * ¿Algún filtro o la búsqueda dejaron clientes fuera?
     *
     * Kotlin no conoce los filtros de JS, pero no le hace falta: la lista
     * filtrada es un pedazo de getList() EN EL MISMO ORDEN, y cada cliente
     * cae en exactamente un grupo de urgencia. Si los grupos de urgencia
     * suman kpis.total (que JS cuenta siempre sin filtrar), no quedó nadie
     * fuera y el árbol es idéntico al de sin filtros, haya filtro puesto o
     * no. Si suman menos, ese árbol no se puede armar desde aquí.
     */
    fun dejaClientesFuera(arbol: Map<String, Any?>): Boolean {
        val total = (arbol["kpis"] as? Map<*, *>)?.get("total") as? Number ?: return true
        val grupos = arbol["gruposUrgencia"] as? List<*> ?: return true
        var n = 0
        for (g in grupos) n += ((g as? Map<*, *>)?.get("clientes") as? List<*>)?.size ?: 0
        return n.toDouble() != total.toDouble()
    }

    // ── Lo que CarteraDirecto necesita para pintar (v417) ──────────

    /**
     * Las miniaturas que mandó JS, por cliente (solo las que traen algo).
     *
     * Kotlin no lee fotosMini/, así que para pintar Cartera él solo se
     * queda con las últimas que mandó JS. `completo`: la lista de JS
     * traía a TODOS los clientes (sin filtro que excluya) y reemplaza lo
     * anterior; si no, solo se actualizan los que venían, para que un
     * filtro no le borre la foto a los que dejó fuera.
     */
    fun miniaturasNuevas(previas: Map<String, String>, arbolJs: Map<String, Any?>, completo: Boolean): Map<String, String> {
        val out: HashMap<String, String> = if (completo) HashMap() else HashMap(previas)
        for (clave in listOf("gruposUrgencia", "gruposZona")) {
            val grupos = arbolJs[clave] as? List<*> ?: continue
            for (g in grupos) {
                val clientes = (g as? Map<*, *>)?.get("clientes") as? List<*> ?: continue
                for (c in clientes) {
                    val m = c as? Map<*, *> ?: continue
                    val id = m["clienteId"] as? String ?: continue
                    val foto = m[CAMPO_MINIATURA] as? String
                    if (foto.isNullOrEmpty()) out.remove(id) else out[id] = foto
                }
            }
        }
        return out
    }

    /**
     * El árbol de armar() con la miniatura de cada cliente, como la pone
     * _clienteCarteraAJson: la que haya, o '' si no hay. Es lo que
     * CarteraDirecto le da a la pantalla; sin esto, abrir o repintar
     * desde Kotlin dejaría a todos sin foto.
     */
    fun conMiniaturas(arbol: Map<String, Any?>, miniaturas: Map<String, String>): Map<String, Any?> {
        val out = LinkedHashMap<String, Any?>(arbol)
        for (clave in listOf("gruposUrgencia", "gruposZona")) {
            val grupos = arbol[clave] as? List<*> ?: continue
            val nuevos = ArrayList<Any?>(grupos.size)
            for (g in grupos) {
                if (g !is Map<*, *>) { nuevos.add(g); continue }
                val copia = LinkedHashMap<String, Any?>()
                for ((k, x) in g) copia[k.toString()] = x
                val clientes = g["clientes"] as? List<*>
                if (clientes != null) {
                    val conFoto = ArrayList<Any?>(clientes.size)
                    for (c in clientes) {
                        if (c is Map<*, *>) {
                            val m = LinkedHashMap<String, Any?>()
                            for ((k, x) in c) m[k.toString()] = x
                            m[CAMPO_MINIATURA] = miniaturas[c["clienteId"] as? String ?: ""] ?: ""
                            conFoto.add(m)
                        } else {
                            conFoto.add(c)
                        }
                    }
                    copia["clientes"] = conFoto
                }
                nuevos.add(copia)
            }
            out[clave] = nuevos
        }
        return out
    }

    /**
     * La compuerta de CarteraDirecto: ¿puede Kotlin abrir o repintar
     * Cartera sin esperar a JS? null = sí; si no, el motivo, que sale en
     * Ajustes → Permisos. Pura, para que la prueben CarteraContratoTest y
     * espejo-cartera-contrato.mjs; el estado lo pone EspejoCartera.
     *
     * Todo se mide en ESTE arranque: un «idéntico» de ayer no dice nada
     * de la cartera ni del SDK de hoy. Una sola diferencia confirmada (o
     * un error del espejo) la cierra hasta reiniciar la app.
     *
     * Y con un filtro o una búsqueda puestos, cerrada: Kotlin arma la
     * cartera SIN filtrar, y pintarla encima de una filtrada le enseñaría
     * al gestor clientes que acaba de esconder. Se mira dos veces: lo
     * último que mandó JS (¿dejaba clientes fuera?) y lo último que la
     * pantalla le pidió a JS (`filtroEnPantalla`), porque un filtro que
     * hoy no deja a nadie fuera puede dejar a alguien con el cobro de
     * mañana.
     */
    fun motivoCompuertaCerrada(
        activo: Boolean, identicas: Int, difieren: Int, errores: Int,
        ultimoComparable: Boolean, ultimoIdentico: Boolean, filtroEnPantalla: Boolean
    ): String? = when {
        !activo -> "espejo apagado"
        difieren > 0 -> "el espejo encontró una diferencia en esta sesión"
        errores > 0 -> "el espejo tuvo un error en esta sesión"
        identicas == 0 -> "el espejo aún no confirma ninguna comparación en esta sesión"
        !ultimoComparable -> "la última Cartera de JS tenía un filtro o búsqueda que dejaba clientes fuera"
        filtroEnPantalla -> "hay un filtro o una búsqueda puestos en Cartera"
        !ultimoIdentico -> "la última comparación está por confirmarse"
        else -> null
    }

    // ═══════════════════════════════════════════════════════════════
    // v418 · LOS FILTROS Y LA BÚSQUEDA DE JS
    // ═══════════════════════════════════════════════════════════════
    //
    // Hasta la v417 Kotlin armaba Cartera SIN filtros y, con un filtro que
    // dejaba clientes fuera, el espejo no comparaba. Aquí van
    // `_listaFiltradaCartera` y la regla con la que el oyente de
    // 'cambioFiltro' mezcla lo que manda la pantalla: con eso Kotlin
    // repinta Cartera al tocar un filtro sin esperar a JS, y el espejo
    // compara con los filtros que JS dice tener (estadoJson).
    //
    // FALLOS DE JS QUE SE REPRODUCÍAN TAL CUAL, CORREGIDOS EN LA v421 (en
    // JS y aquí a la vez, con el espejo en verde):
    //  · La búsqueda hacía `c.nombre.toLowerCase()` y
    //    `c.numCliente.toLowerCase()` SIN `||''`: bastaba UN cliente sin
    //    numCliente (o con un nombre que no es texto) cuyo nombre no
    //    contuviera lo buscado para que JS lanzara y la búsqueda no
    //    repintara nada (Kotlin lanzaba HoyContrato.JsLanza igual). Ahora
    //    los dos buscan en `String(x ?? '')`.
    //  · El filtro de tipo «Convenio» comparaba `c.tipo === 'convenio'`:
    //    los convenios guardados con tipo '' (los del formulario) no salían.
    //    Ahora «Convenio» es todo lo que no es ruta (CLAUDE.md §10).
    //
    // Y uno que ya estaba resuelto desde la v418:
    //  · El filtro se queda en JS al cerrar Cartera, pero la pantalla nueva
    //    arrancaba con los botones en «Todos» y la búsqueda vacía: una lista
    //    filtrada que decía no estarlo. Desde la v418 CarteraSheet arranca
    //    con los filtros que Kotlin sabe que tiene JS (CarteraNavegacion).

    /** Los filtros de Cartera en JS: _carteraFiltroEstado, _carteraFiltroTipo, _carteraFiltroZona y dashBusqueda. */
    data class Filtros(val estado: String = "", val tipo: String = "", val zona: String = "", val busqueda: String = "") {
        fun vacios(): Boolean = estado.isEmpty() && tipo.isEmpty() && zona.isEmpty() && busqueda.isEmpty()
    }

    /**
     * El oyente de 'cambioFiltro': cada llave que llega COMO TEXTO
     * reemplaza la suya (`typeof datos.x === 'string'`); las demás se
     * quedan como estaban. La búsqueda se guarda tal cual, sin recortar.
     */
    fun conCambio(f: Filtros, estado: Any?, tipo: Any?, zona: Any?, busqueda: Any?): Filtros = Filtros(
        estado = estado as? String ?: f.estado,
        tipo = tipo as? String ?: f.tipo,
        zona = zona as? String ?: f.zona,
        busqueda = busqueda as? String ?: f.busqueda,
    )

    /**
     * v421 · `String(v ?? '').toLowerCase()`: lo que falta se busca como '',
     * lo que no es texto como su texto de JS (FichaContrato.texto es el
     * String() de JS). Hasta la v420 era `c.x.toLowerCase()` y lanzaba.
     */
    private fun minusculasDe(v: Any?): String =
        if (v == null) "" else HoyContrato.minusculasJs(FichaContrato.texto(v))

    /**
     * v421 · el filtro de tipo: «convenio» es todo lo que no es ruta
     * (`c.tipo!=='ruta'`); cualquier otro valor, igualdad estricta.
     */
    private fun tipoCoincide(tipo: Any?, filtro: String): Boolean =
        if (filtro == "convenio") !igualEstrictoJs(tipo, "ruta") else igualEstrictoJs(tipo, filtro)

    /**
     * index.html — _listaFiltradaCartera, sobre la lista ya en el orden de
     * getList(). `porPalabras`: la búsqueda de la v428 (coincideBusqueda);
     * en false, la de la v421 a la v427, tal cual.
     */
    private fun filtrar(lista: List<Cli>, f: Filtros, estado: (Cli) -> String, porPalabras: Boolean): List<Cli> {
        val q = HoyContrato.minusculasJs(f.busqueda)
        // v428: sin palabras (vacía o solo espacios) no se filtra por búsqueda.
        val normal = if (porPalabras) normalBusqueda(f.busqueda) else ""
        val palabras = if (porPalabras) HoyContrato.palabras(normal) else emptyList()
        val tel10 = if (porPalabras) telefonoDeBusqueda(normal) else null
        return lista.filter { c ->
            val encontrado = if (porPalabras) {
                palabras.isEmpty() || coincideBusqueda(c.v, palabras, tel10)
            } else {
                q.isEmpty() || minusculasDe(c.v["nombre"]).contains(q) ||
                    minusculasDe(c.v["numCliente"]).contains(q)
            }
            encontrado &&
                (f.zona.isEmpty() || igualEstrictoJs(c.v["zona"], f.zona)) &&
                (f.estado.isEmpty() || estado(c) == f.estado) &&
                (f.tipo.isEmpty() || tipoCoincide(c.v["tipo"], f.tipo))
        }
    }
    // ═══ fin de LOS FILTROS (v418) ═══

    // ═══════════════════════════════════════════════════════════════
    // v428 · LA BÚSQUEDA POR PALABRAS
    // ═══════════════════════════════════════════════════════════════
    //
    // Hasta la v427 lo escrito tenía que estar TAL CUAL dentro del nombre
    // o del número de cliente: «juan perez» no encontraba a «PEREZ
    // HERNANDEZ JUAN», «nunez» no encontraba a «NUÑEZ» y el teléfono no se
    // buscaba. Ahora cada palabra se busca por su lado, en cualquier
    // orden, sin acentos ni mayúsculas; y la que es número, también entre
    // los dígitos del teléfono: «834160» y «160-06» encuentran
    // «834 160 0611» y el 8341600611 guardado como número.

    /**
     * INTERRUPTOR DE EMERGENCIA de la búsqueda de Cartera. true = la regla
     * de la v428 (por palabras, en cualquier orden, sin acentos y por
     * teléfono); false = la de la v421 a la v427, intacta en filtrar().
     * Va igual que _BUSQUEDA_POR_PALABRAS de index.html: el espejo
     * (espejo-cartera-contrato.mjs) exige que valgan igual.
     */
    const val BUSQUEDA_POR_PALABRAS = true

    /**
     * Las marcas que deja NFD: acentos, la tilde de la ñ, la diéresis. Y
     * las de dirección (U+200E, U+200F, U+202A–U+202E, U+2066–U+2069) que
     * WhatsApp pega alrededor de un número al copiarlo: con ellas pegadas,
     * «+52» y «0611» ya no serían palabras de solo dígitos.
     */
    private val MARCAS = Regex("""[\u0300-\u036f\u200e\u200f\u202a-\u202e\u2066-\u2069]""")

    /**
     * index.html — _normalBusquedaCartera: `s.normalize('NFD')` sin las
     * MARCAS y en minúsculas. «Núñez» y «NUÑEZ» quedan «nunez»; «JOSÉ»,
     * «jose».
     */
    fun normalBusqueda(s: String): String =
        HoyContrato.minusculasJs(MARCAS.replace(Normalizer.normalize(s, Normalizer.Form.NFD), ""))

    /** `String(v ?? '')`, como minusculasDe: lo que falta es '', lo demás su String() de JS. */
    private fun textoDe(v: Any?): String = if (v == null) "" else FichaContrato.texto(v)

    /** Los dígitos ASCII: `replace(/\D/g, '')` (sin la bandera u, `\d` es solo 0–9). */
    private fun digitos(s: String): String {
        val sb = StringBuilder()
        for (c in s) if (c in '0'..'9') sb.append(c)
        return sb.toString()
    }

    /** ¿Palabra «numérica»? Solo [0-9()+.-] y al menos un dígito: «834», «160-06», «(834)». */
    private fun esNumerica(w: String): Boolean {
        var hayDigito = false
        for (c in w) {
            if (c in '0'..'9') hayDigito = true
            else if (c != '(' && c != ')' && c != '+' && c != '.' && c != '-') return false
        }
        return hayDigito
    }

    /**
     * index.html — _telefonoDeBusquedaCartera: la búsqueda (ya normal) que
     * es SOLO un teléfono —dígitos, espacios del \s de JS y ( ) + . -— con
     * 10 dígitos o más da sus últimos 10. «+52 834 160 0611», «+52 1 834 160
     * 0611» y «+528341600611», como los copia el gestor de WhatsApp, quedan
     * «8341600611», como lo guarda el alta. Si no, null.
     */
    fun telefonoDeBusqueda(normal: String): String? {
        for (c in normal) {
            if (c !in '0'..'9' && c != '(' && c != ')' && c != '+' && c != '.' && c != '-' && !HoyContrato.esEspacioJs(c)) return null
        }
        val d = digitos(normal)
        return if (d.length >= 10) d.substring(d.length - 10) else null
    }

    /**
     * index.html — _coincideBusquedaCartera: CADA palabra está en el
     * nombre o en el número de cliente (sin acentos), o es numérica y sus
     * dígitos están entre los del teléfono. El "\n" separa los dos campos:
     * una palabra no lleva espacios, así que no puede quedar a caballo.
     * O (`tel10`, de telefonoDeBusqueda) los últimos 10 dígitos de una
     * búsqueda que es un teléfono completo están en el teléfono: «+52» no
     * está en un teléfono guardado sin lada, y sin esto ese número no
     * encontraba a su dueño.
     */
    private fun coincideBusqueda(v: Map<String, Any?>, palabras: List<String>, tel10: String?): Boolean {
        val donde = normalBusqueda(textoDe(v["nombre"])) + "\n" + normalBusqueda(textoDe(v["numCliente"]))
        val tel = digitos(textoDe(v["telefono"]))
        return palabras.all { w -> donde.contains(w) || (esNumerica(w) && tel.contains(digitos(w))) } ||
            (tel10 != null && tel.contains(tel10))
    }
    // ═══ fin de LA BÚSQUEDA POR PALABRAS (v428) ═══
}
