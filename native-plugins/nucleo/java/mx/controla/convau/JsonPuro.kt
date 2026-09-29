package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * JsonPuro — JSON.parse y JSON.stringify de JS, sin org.json (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * POR QUÉ NO org.json. En las pruebas JUnit del CI org.json es un
 * esqueleto que lanza (ver CarteraContrato.kt), y lo que se guarda aquí
 * —el avance del Centro de envío, `smsProgreso_<D/M/AAAA>`— tiene que
 * salir byte por byte como lo escribía `JSON.stringify` en localStorage:
 * es la MISMA clave, y el avance de hoy no se puede perder al pasar de JS
 * a Kotlin. Así que se prueba, y para probarlo tiene que ser Kotlin puro.
 *
 * LO QUE REPRODUCE DE JS:
 *  · Escribir: mapas en el orden en que se armaron (quien necesite el
 *    orden de un objeto de JS —los índices primero— lo ordena antes, ver
 *    CentroEnvio.objetoJs); texto con los escapes de JSON.stringify
 *    (`\"`, `\\`, `\b \f \n \r \t`, el resto de controles como `\u00xx`
 *    en minúscula, surrogados sueltos también); U+2028/2029 tal cual;
 *    NaN e Infinity como null; enteros sin punto.
 *  · Leer: objetos como LinkedHashMap (orden de llegada), arreglos como
 *    ArrayList, enteros que caben como Long (lo que da Firebase nativo),
 *    lo demás como Double. Lanza IllegalArgumentException con la
 *    posición si el texto no es JSON — JSON.parse también lanza.
 *
 * Kotlin puro, sin Android: lo prueba CentroEnvioTest.
 */
object JsonPuro {

    fun escribir(v: Any?): String {
        val sb = StringBuilder()
        valor(sb, v)
        return sb.toString()
    }

    private fun valor(sb: StringBuilder, v: Any?) {
        when (v) {
            null -> sb.append("null")
            is String -> cadena(sb, v)
            is Boolean -> sb.append(if (v) "true" else "false")
            is Double -> numero(sb, v)
            is Float -> numero(sb, v.toDouble())
            is Number -> sb.append(v.toLong())
            is Map<*, *> -> {
                sb.append('{')
                var primero = true
                for ((k, x) in v) {
                    if (!primero) sb.append(',')
                    primero = false
                    cadena(sb, k.toString())
                    sb.append(':')
                    valor(sb, x)
                }
                sb.append('}')
            }
            is Collection<*> -> {
                sb.append('[')
                var primero = true
                for (x in v) {
                    if (!primero) sb.append(',')
                    primero = false
                    valor(sb, x)
                }
                sb.append(']')
            }
            is Array<*> -> valor(sb, v.toList())
            else -> cadena(sb, v.toString())
        }
    }

    private fun numero(sb: StringBuilder, d: Double) {
        if (d.isNaN() || d.isInfinite()) {
            sb.append("null")
            return
        }
        sb.append(Escrituras.numeroJs(d))
    }

    private const val HEX = "0123456789abcdef"

    /** La cadena con los escapes de JSON.stringify (ES2019: surrogados sueltos escapados). */
    fun cadena(sb: StringBuilder, s: String) {
        sb.append('"')
        var i = 0
        while (i < s.length) {
            val c = s[i]
            when {
                c == '"' -> sb.append("\\\"")
                c == '\\' -> sb.append("\\\\")
                c == '\b' -> sb.append("\\b")
                c == '\u000C' -> sb.append("\\f")
                c == '\n' -> sb.append("\\n")
                c == '\r' -> sb.append("\\r")
                c == '\t' -> sb.append("\\t")
                c.code < 0x20 -> unicode(sb, c)
                Character.isHighSurrogate(c) -> {
                    if (i + 1 < s.length && Character.isLowSurrogate(s[i + 1])) {
                        sb.append(c).append(s[i + 1])
                        i++
                    } else {
                        unicode(sb, c)
                    }
                }
                Character.isLowSurrogate(c) -> unicode(sb, c)
                else -> sb.append(c)
            }
            i++
        }
        sb.append('"')
    }

    private fun unicode(sb: StringBuilder, c: Char) {
        val n = c.code
        sb.append("\\u")
        sb.append(HEX[(n shr 12) and 15]).append(HEX[(n shr 8) and 15])
        sb.append(HEX[(n shr 4) and 15]).append(HEX[n and 15])
    }

    // ── Leer ────────────────────────────────────────────────────────

    fun leer(texto: String): Any? {
        val p = Lector(texto)
        p.espacios()
        val v = p.valor()
        p.espacios()
        if (p.i != texto.length) p.falla("sobra texto")
        return v
    }

    /** leer() que no lanza: null si el texto no es JSON. */
    fun leerONulo(texto: String?): Any? {
        if (texto == null) return null
        return try { leer(texto) } catch (_: IllegalArgumentException) { null }
    }

    private class Lector(val s: String) {
        var i = 0

        fun falla(que: String): Nothing = throw IllegalArgumentException("JSON inválido en la posición $i: $que")

        fun espacios() {
            while (i < s.length && (s[i] == ' ' || s[i] == '\t' || s[i] == '\n' || s[i] == '\r')) i++
        }

        fun valor(): Any? {
            if (i >= s.length) falla("se acabó el texto")
            return when (val c = s[i]) {
                '{' -> objeto()
                '[' -> arreglo()
                '"' -> cadena()
                't' -> literal("true", true)
                'f' -> literal("false", false)
                'n' -> literal("null", null)
                else -> if (c == '-' || c in '0'..'9') numero() else falla("carácter inesperado «$c»")
            }
        }

        fun literal(palabra: String, v: Any?): Any? {
            if (!s.startsWith(palabra, i)) falla("se esperaba $palabra")
            i += palabra.length
            return v
        }

        fun objeto(): Map<String, Any?> {
            val m = LinkedHashMap<String, Any?>()
            i++
            espacios()
            if (i < s.length && s[i] == '}') { i++; return m }
            while (true) {
                espacios()
                if (i >= s.length || s[i] != '"') falla("se esperaba una clave")
                val k = cadena()
                espacios()
                if (i >= s.length || s[i] != ':') falla("se esperaba «:»")
                i++
                espacios()
                // Clave repetida: JSON.parse se queda con la ÚLTIMA pero en
                // el lugar de la primera. LinkedHashMap hace lo mismo.
                m[k] = valor()
                espacios()
                if (i >= s.length) falla("objeto sin cerrar")
                if (s[i] == ',') { i++; continue }
                if (s[i] == '}') { i++; return m }
                falla("se esperaba «,» o «}»")
            }
        }

        fun arreglo(): List<Any?> {
            val a = ArrayList<Any?>()
            i++
            espacios()
            if (i < s.length && s[i] == ']') { i++; return a }
            while (true) {
                espacios()
                a.add(valor())
                espacios()
                if (i >= s.length) falla("arreglo sin cerrar")
                if (s[i] == ',') { i++; continue }
                if (s[i] == ']') { i++; return a }
                falla("se esperaba «,» o «]»")
            }
        }

        fun cadena(): String {
            val sb = StringBuilder()
            i++
            while (true) {
                if (i >= s.length) falla("texto sin cerrar")
                val c = s[i]
                if (c == '"') { i++; return sb.toString() }
                if (c.code < 0x20) falla("control sin escapar")
                if (c != '\\') { sb.append(c); i++; continue }
                i++
                if (i >= s.length) falla("escape incompleto")
                when (s[i]) {
                    '"' -> sb.append('"')
                    '\\' -> sb.append('\\')
                    '/' -> sb.append('/')
                    'b' -> sb.append('\b')
                    'f' -> sb.append('\u000C')
                    'n' -> sb.append('\n')
                    'r' -> sb.append('\r')
                    't' -> sb.append('\t')
                    'u' -> {
                        if (i + 4 >= s.length) falla("\\u incompleto")
                        val h = s.substring(i + 1, i + 5)
                        val n = h.toIntOrNull(16) ?: falla("\\u con «$h»")
                        sb.append(n.toChar())
                        i += 4
                    }
                    else -> falla("escape desconocido")
                }
                i++
            }
        }

        fun numero(): Any {
            val ini = i
            if (s[i] == '-') i++
            if (i >= s.length) falla("número incompleto")
            if (s[i] == '0') i++
            else if (s[i] in '1'..'9') { while (i < s.length && s[i] in '0'..'9') i++ }
            else falla("número mal formado")
            var entero = true
            if (i < s.length && s[i] == '.') {
                entero = false
                i++
                if (i >= s.length || s[i] !in '0'..'9') falla("decimales vacíos")
                while (i < s.length && s[i] in '0'..'9') i++
            }
            if (i < s.length && (s[i] == 'e' || s[i] == 'E')) {
                entero = false
                i++
                if (i < s.length && (s[i] == '+' || s[i] == '-')) i++
                if (i >= s.length || s[i] !in '0'..'9') falla("exponente vacío")
                while (i < s.length && s[i] in '0'..'9') i++
            }
            val t = s.substring(ini, i)
            if (entero) {
                val l = t.toLongOrNull()
                // Como JS: más allá de 2^53 ya no es exacto; se queda en Double.
                if (l != null && Math.abs(l) <= 9_007_199_254_740_992L) return l
            }
            return t.toDouble()
        }
    }
}
