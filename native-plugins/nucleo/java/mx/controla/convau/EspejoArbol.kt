package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * EspejoArbol — dónde difieren dos contratos (v412)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Compara el árbol que manda JS contra el que arma Kotlin y devuelve la
 * PRIMERA diferencia con su ruta completa, o null si son iguales:
 *
 *   secciones[0].zonas[2].clientes[4]{-Nx7…}.apellido: JS «YANEZ» · nativo «YAÑEZ»
 *
 * La ruta es el dato que importa. Un "difiere" a secas no se puede
 * investigar sin computadora, que es justo lo que este proyecto no
 * tiene. Con la ruta y el id del cliente, basta abrir su ficha.
 *
 * REGLAS
 *  · Mapas: mismas claves; el orden de las claves no cuenta (JSON no
 *    lo garantiza y org.json lo pierde).
 *  · Listas: mismo orden y misma longitud. Se compara primero el tramo
 *    común, para que la diferencia señalada sea la primera de verdad y
 *    no un "trae 30 · trae 31" que esconde cuál se movió.
 *  · Números: por valor. 1250 de JSON y 1250.0 de Kotlin son el mismo.
 *  · Todo lo demás: igualdad estricta, SIN convertir tipos. Un
 *    teléfono guardado como número en un lado y como texto en el otro
 *    SÍ es una diferencia — la pantalla lo pintaría distinto.
 *
 * Kotlin puro, sin Android: lo prueba HoyContratoTest en el CI.
 */
object EspejoArbol {

    fun primeraDiferencia(js: Any?, nativo: Any?): String? = diferencia(js, nativo, "")

    private fun diferencia(a: Any?, b: Any?, ruta: String): String? {
        if (a is Map<*, *> && b is Map<*, *>) {
            val id = a["clienteId"]
            val aqui = if (id != null) ruta + "{" + id + "}" else ruta
            for (k in a.keys) {
                val sub = unir(aqui, k.toString())
                if (!b.containsKey(k)) return "$sub: falta del lado nativo"
                val d = diferencia(a[k], b[k], sub)
                if (d != null) return d
            }
            for (k in b.keys) {
                if (!a.containsKey(k)) return unir(aqui, k.toString()) + ": sobra del lado nativo"
            }
            return null
        }
        if (a is List<*> && b is List<*>) {
            val n = minOf(a.size, b.size)
            for (i in 0 until n) {
                val d = diferencia(a[i], b[i], "$ruta[$i]")
                if (d != null) return d
            }
            if (a.size != b.size) return nombre(ruta) + ": JS trae " + a.size + " · nativo " + b.size
            return null
        }
        if (a is Number && b is Number) {
            val x = a.toDouble()
            val y = b.toDouble()
            if (x == y || (x.isNaN() && y.isNaN())) return null
            return nombre(ruta) + ": JS " + muestra(a) + " · nativo " + muestra(b)
        }
        if (a == b) return null
        return nombre(ruta) + ": JS " + muestra(a) + " · nativo " + muestra(b)
    }

    private fun unir(ruta: String, clave: String): String = if (ruta.isEmpty()) clave else "$ruta.$clave"

    private fun nombre(ruta: String): String = if (ruta.isEmpty()) "(raíz)" else ruta

    /** Un valor para leerlo en el diagnóstico: corto, y con su tipo a la vista. */
    fun muestra(v: Any?): String = when (v) {
        null -> "nada"
        is String -> "«" + (if (v.length > 60) v.substring(0, 60) + "…" else v) + "»"
        is Double -> if (v == Math.floor(v) && !v.isInfinite() && Math.abs(v) < 1e15) v.toLong().toString() else v.toString()
        is Number -> v.toString()
        is Boolean -> v.toString()
        is Map<*, *> -> "{" + v.size + " campos}"
        is List<*> -> "[" + v.size + "]"
        else -> v.toString()
    }
}
