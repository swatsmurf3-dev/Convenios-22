package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * JsonJs — JSON.parse y JSON.stringify de JS, en Kotlin puro (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * La memoria de los mensajes (MemoriaIA) guarda TEXTO que escribe y lee
 * JS: el historial de la conversación es un JSON.stringify de una lista de
 * turnos. Cuando Kotlin agrega el turno al enviar (MensajeCrudo.turnoAlEnviar)
 * tiene que leer ese texto como lo lee JS y escribirlo como lo escribiría
 * JS, porque después lo lee JS (o el servidor, que es JS).
 *
 * org.json no sirve aquí: en las pruebas JUnit (JVM sin Android) es un
 * esqueleto que lanza, y además reordena y escribe los números a su
 * manera. Esto es corto y hace lo de JS:
 *
 *  · parse: JSON estricto; los números salen como Double (como en JS);
 *    los objetos como LinkedHashMap (una clave repetida conserva su primer
 *    sitio y el último valor, como en V8); lo que no es JSON LANZA.
 *  · stringify: las claves de un objeto en el orden de JS (primero las que
 *    son índices, en orden numérico; luego las demás en orden de llegada),
 *    los números como Number.prototype.toString, y las cadenas escapadas
 *    exactamente como JSON.stringify (\b \f \n \r \t, el resto de control
 *    como \u00xx, y los sustitutos sueltos como \udxxx).
 *
 * Lo comprueba MensajeHojaTest contra el JS real (herramientas/espejo-mensaje.mjs).
 */
object JsonJs {

    class Error(msg: String) : RuntimeException(msg)

    fun parse(s: String): Any? {
        val p = Lector(s)
        p.espacio()
        val v = p.valor()
        p.espacio()
        if (p.i != s.length) throw Error("JSON: sobra texto en " + p.i)
        return v
    }

    /** JSON.parse que no lanza: null si no se entiende (la mitad de los `try{ JSON.parse }catch` de JS). */
    fun parseONulo(s: String?): Any? = try { if (s == null) null else parse(s) } catch (e: Throwable) { null }

    private class Lector(val s: String) {
        var i = 0
        fun espacio() {
            while (i < s.length && (s[i] == ' ' || s[i] == '\t' || s[i] == '\n' || s[i] == '\r')) i++
        }
        fun valor(): Any? {
            if (i >= s.length) throw Error("JSON: se acabó")
            return when (val c = s[i]) {
                '{' -> objeto()
                '[' -> lista()
                '"' -> cadena()
                't' -> literal("true", true)
                'f' -> literal("false", false)
                'n' -> literal("null", null)
                else -> if (c == '-' || c in '0'..'9') numero() else throw Error("JSON: carácter inesperado en $i")
            }
        }
        private fun literal(t: String, v: Any?): Any? {
            if (!s.startsWith(t, i)) throw Error("JSON: literal inválido en $i")
            i += t.length
            return v
        }
        private fun objeto(): Map<String, Any?> {
            val m = LinkedHashMap<String, Any?>()
            i++
            espacio()
            if (i < s.length && s[i] == '}') { i++; return m }
            while (true) {
                espacio()
                if (i >= s.length || s[i] != '"') throw Error("JSON: se esperaba una clave en $i")
                val k = cadena()
                espacio()
                if (i >= s.length || s[i] != ':') throw Error("JSON: se esperaba ':' en $i")
                i++
                espacio()
                m[k] = valor()
                espacio()
                if (i >= s.length) throw Error("JSON: objeto sin cerrar")
                if (s[i] == ',') { i++; continue }
                if (s[i] == '}') { i++; return m }
                throw Error("JSON: se esperaba ',' o '}' en $i")
            }
        }
        private fun lista(): List<Any?> {
            val l = ArrayList<Any?>()
            i++
            espacio()
            if (i < s.length && s[i] == ']') { i++; return l }
            while (true) {
                espacio()
                l.add(valor())
                espacio()
                if (i >= s.length) throw Error("JSON: lista sin cerrar")
                if (s[i] == ',') { i++; continue }
                if (s[i] == ']') { i++; return l }
                throw Error("JSON: se esperaba ',' o ']' en $i")
            }
        }
        private fun cadena(): String {
            val sb = StringBuilder()
            i++
            while (true) {
                if (i >= s.length) throw Error("JSON: cadena sin cerrar")
                val c = s[i++]
                when {
                    c == '"' -> return sb.toString()
                    c == '\\' -> {
                        if (i >= s.length) throw Error("JSON: escape sin terminar")
                        when (val e = s[i++]) {
                            '"' -> sb.append('"'); '\\' -> sb.append('\\'); '/' -> sb.append('/')
                            'b' -> sb.append('\b'); 'f' -> sb.append('\u000C'); 'n' -> sb.append('\n')
                            'r' -> sb.append('\r'); 't' -> sb.append('\t')
                            'u' -> {
                                if (i + 4 > s.length) throw Error("JSON: \\u incompleto")
                                val h = s.substring(i, i + 4)
                                if (!h.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }) throw Error("JSON: \\u inválido")
                                sb.append(h.toInt(16).toChar())
                                i += 4
                            }
                            else -> throw Error("JSON: escape inválido \\$e")
                        }
                    }
                    c < ' ' -> throw Error("JSON: carácter de control en una cadena")
                    else -> sb.append(c)
                }
            }
        }
        private fun numero(): Double {
            val ini = i
            if (s[i] == '-') i++
            if (i >= s.length) throw Error("JSON: número incompleto")
            if (s[i] == '0') i++
            else if (s[i] in '1'..'9') { while (i < s.length && s[i] in '0'..'9') i++ }
            else throw Error("JSON: número inválido en $ini")
            if (i < s.length && s[i] == '.') {
                i++
                if (i >= s.length || s[i] !in '0'..'9') throw Error("JSON: decimal inválido")
                while (i < s.length && s[i] in '0'..'9') i++
            }
            if (i < s.length && (s[i] == 'e' || s[i] == 'E')) {
                i++
                if (i < s.length && (s[i] == '+' || s[i] == '-')) i++
                if (i >= s.length || s[i] !in '0'..'9') throw Error("JSON: exponente inválido")
                while (i < s.length && s[i] in '0'..'9') i++
            }
            return s.substring(ini, i).toDouble()
        }
    }

    /** ¿Es un índice de arreglo de JS ("0", "12"; no "01" ni "4294967295")? */
    private fun esIndice(k: String): Boolean {
        if (k.isEmpty() || k.length > 10) return false
        if (k.length > 1 && k[0] == '0') return false
        if (!k.all { it in '0'..'9' }) return false
        return k.toLong() < 4294967295L
    }

    /** Las claves en el orden en que las recorre JS. */
    fun clavesEnOrdenJs(m: Map<*, *>): List<String> {
        val todas = m.keys.map { it.toString() }
        val indices = todas.filter { esIndice(it) }.sortedBy { it.toLong() }
        return indices + todas.filter { !esIndice(it) }
    }

    fun stringify(v: Any?): String {
        val sb = StringBuilder()
        escribir(v, sb)
        return sb.toString()
    }

    private fun escribir(v: Any?, sb: StringBuilder) {
        when (v) {
            null -> sb.append("null")
            is String -> cadena(v, sb)
            is Boolean -> sb.append(v.toString())
            is Double -> sb.append(if (v.isNaN() || v.isInfinite()) "null" else Escrituras.numeroJs(v))
            is Float -> escribir(v.toDouble(), sb)
            is Number -> sb.append(v.toLong().toString())
            is Map<*, *> -> {
                sb.append('{')
                var primero = true
                for (k in clavesEnOrdenJs(v)) {
                    val x = v[k]
                    if (!primero) sb.append(',')
                    primero = false
                    cadena(k, sb)
                    sb.append(':')
                    escribir(x, sb)
                }
                sb.append('}')
            }
            is List<*> -> {
                sb.append('[')
                for ((n, x) in v.withIndex()) {
                    if (n > 0) sb.append(',')
                    escribir(x, sb)
                }
                sb.append(']')
            }
            else -> cadena(v.toString(), sb)
        }
    }

    private fun hex4(c: Int): String = "\\u" + Integer.toHexString(c).padStart(4, '0')

    /** Una cadena como la escribe JSON.stringify (ES2019: sustitutos sueltos escapados). */
    fun cadena(s: String, sb: StringBuilder) {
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
                c < ' ' -> sb.append(hex4(c.code))
                Character.isHighSurrogate(c) -> {
                    if (i + 1 < s.length && Character.isLowSurrogate(s[i + 1])) {
                        sb.append(c).append(s[i + 1])
                        i++
                    } else sb.append(hex4(c.code))
                }
                Character.isLowSurrogate(c) -> sb.append(hex4(c.code))
                else -> sb.append(c)
            }
            i++
        }
        sb.append('"')
    }
}
