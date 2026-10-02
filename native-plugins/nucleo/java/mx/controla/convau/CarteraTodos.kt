package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * CarteraTodos — «Todos los clientes» de Cartera, de la A a la Z (v428)
 * ═══════════════════════════════════════════════════════════════════
 *
 * El contrato de la lista que junta a toda la cartera en un solo orden
 * alfabético: quién entra, en qué orden, qué dice cada renglón y los
 * textos de arriba (título, conteo) y de la lista vacía. La pantalla
 * solo pinta lo que sale de aquí.
 *
 * ─────────────────────────────────────────────────────────────────
 * POR QUÉ VIVE EN KOTLIN
 * ─────────────────────────────────────────────────────────────────
 * En campo ya no hay WebView: Cartera se arma del lado nativo. «JS
 * calcula, Kotlin presenta» (CLAUDE.md §1) se sostiene bajando la
 * decisión como cálculo PURO con espejo en JS y pruebas JUnit: si el
 * Kotlin y su transcripción se separan, el build falla. Sin Android y
 * SIN org.json (en las pruebas JUnit del CI org.json es un esqueleto
 * que lanza).
 *
 * ─────────────────────────────────────────────────────────────────
 * EL ORDEN
 * ─────────────────────────────────────────────────────────────────
 *   1. Por nombre visible con HoyContrato.compararEs: la colación
 *      española de la ICU, la de localeCompare(b, 'es'), la misma que
 *      ya ordena las zonas. NO java.text.Collator: en la JVM del CI es
 *      otro y la prueba verificaría un orden que el teléfono no usa
 *      (ver HoyContrato). «Nunez», «Nuñez», «Ñeli»; «Álvarez» junto a
 *      «Alvarez»; a igual letra, minúscula antes que mayúscula.
 *   2. «Sin nombre» al final. Por la S quedaría entre «Salazar» y
 *      «Solís», justo donde el gestor busca a alguien que sí tiene
 *      nombre; al final no estorba y quedan todos juntos. Cuenta el
 *      texto que se ve: un cliente guardado como «Sin nombre» va con
 *      ellos, no dos renglones iguales en dos sitios.
 *   3. Mismo nombre: por zona visible, «Sin zona» al final. Los
 *      nombres se repiten (dos «JUAN PEREZ», uno en cada colonia).
 *   4. Mismo nombre y misma zona: por clienteId en orden de código
 *      (String.compareTo, el `<` de JS). El orden queda TOTAL: la lista
 *      no baila entre un repintado y otro, y el espejo compara renglón
 *      por renglón sin depender de un sort estable.
 *
 * Un clienteId repetido se descarta y gana el primero: si la lista sale
 * de gruposZona, el «eco» de un No contactable vuelve a traer al mismo
 * cliente en su zona original (CarteraContrato.porZona). `indice` es la
 * posición de la entrada que quedó, para que la pantalla vuelva a su
 * cliente sin buscarlo.
 *
 * ─────────────────────────────────────────────────────────────────
 * EL TEXTO QUE SE VE
 * ─────────────────────────────────────────────────────────────────
 * El nombre y el número llegan CRUDOS (Any?): Firebase trae a veces un
 * número o un booleano donde va texto. Se leen con el String() de JS
 * (FichaContrato.texto) y null es vacío. Los espacios se normalizan con
 * el \s de JS (HoyContrato.palabras): con el NBSP del banco o un espacio
 * al inicio, « Ana» quedaría antes que «Aarón» (el espacio pesa menos
 * que cualquier letra) y dos «ANA  LOPEZ» no se verían como el mismo
 * nombre.
 *
 * Ningún texto sale vacío (CLAUDE.md §8): «Sin nombre», «Sin zona», el
 * renglón de abajo es la zona aunque no haya número, y la lista vacía
 * dice POR QUÉ con el dato (la búsqueda, el filtro, cuántos llegaron).
 *
 * Lo prueban CarteraTodosTest (generado, no se edita a mano) y
 * herramientas/espejo-cartera-todos.mjs, que transcribe este archivo y
 * compara su orden contra localeCompare de la ICU en miles de listas al
 * azar.
 */
object CarteraTodos {

    /** Lo que se ve cuando el nombre queda vacío. */
    const val SIN_NOMBRE = "Sin nombre"

    /** Lo que se ve cuando no hay zona (la misma etiqueta que Hoy y Cartera). */
    const val SIN_ZONA_TEXTO = "Sin zona"

    /** Entre dato y dato de un renglón o un título. */
    private const val SEP = " · "

    /** La búsqueda que se cita en la lista vacía, hasta aquí; luego «…». */
    private const val BUSQUEDA_MAX = 30

    private const val QUITAR_FILTRO = " El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕."

    /**
     * Un cliente como llega a la lista. `nombre` y `numCliente` CRUDOS,
     * como los da Firebase; `zonaKey` y `zonaTitulo` como los arma
     * CarteraContrato (la clave de «Sin zona» es CarteraContrato.SIN_ZONA).
     */
    data class Entrada(val clienteId: String, val nombre: Any?, val numCliente: Any?, val zonaKey: String, val zonaTitulo: String)

    /** Un renglón ya resuelto: `meta` es «zona · número», o solo la zona. */
    data class Renglon(val indice: Int, val clienteId: String, val nombre: String, val meta: String)

    /** null es vacío; lo demás, con el String() de JS. */
    private fun texto(v: Any?): String = if (v == null) "" else FichaContrato.texto(v)

    /** Los espacios con el \s de JS: fuera los de las orillas y uno solo entre palabras. */
    private fun limpio(s: String): String = HoyContrato.palabras(s).joinToString(" ")

    private fun zonaVisible(zonaKey: String, zonaTitulo: String): String {
        if (zonaKey == CarteraContrato.SIN_ZONA) return SIN_ZONA_TEXTO
        val z = limpio(zonaTitulo)
        return if (z.isEmpty()) SIN_ZONA_TEXTO else z
    }

    /** Un renglón con la zona visible aparte: la usa el desempate. */
    private class Fila(val r: Renglon, val zona: String)

    private fun comparar(a: Fila, b: Fila): Int {
        val aSin = a.r.nombre == SIN_NOMBRE
        val bSin = b.r.nombre == SIN_NOMBRE
        if (aSin != bSin) return if (aSin) 1 else -1
        val n = HoyContrato.compararEs(a.r.nombre, b.r.nombre)
        if (n != 0) return n
        val aSinZona = a.zona == SIN_ZONA_TEXTO
        val bSinZona = b.zona == SIN_ZONA_TEXTO
        if (aSinZona != bSinZona) return if (aSinZona) 1 else -1
        val z = HoyContrato.compararEs(a.zona, b.zona)
        if (z != 0) return z
        return a.r.clienteId.compareTo(b.r.clienteId)
    }

    /** La lista de la A a la Z, sin repetidos. */
    fun ordenar(entradas: List<Entrada>): List<Renglon> {
        val vistos = HashSet<String>()
        val filas = ArrayList<Fila>()
        for ((i, e) in entradas.withIndex()) {
            if (!vistos.add(e.clienteId)) continue
            val nombre = limpio(texto(e.nombre))
            val zona = zonaVisible(e.zonaKey, e.zonaTitulo)
            val numero = limpio(texto(e.numCliente))
            val meta = if (numero.isEmpty()) zona else zona + SEP + numero
            filas.add(Fila(Renglon(i, e.clienteId, if (nombre.isEmpty()) SIN_NOMBRE else nombre, meta), zona))
        }
        return filas.sortedWith(Comparator { a, b -> comparar(a, b) }).map { it.r }
    }

    /** Cuántos clientes distintos llegaron (por clienteId). */
    fun cuantos(entradas: List<Entrada>): Int = entradas.mapTo(HashSet()) { it.clienteId }.size

    /** Las etiquetas que sí dicen algo, unidas. Vacío = sin filtro. */
    private fun filtro(etiquetaEstado: String, etiquetaTipo: String): String =
        listOf(etiquetaEstado, etiquetaTipo).filter { it.isNotEmpty() }.joinToString(SEP)

    /** «Todos los clientes», o «Todos · Vencidos · Ruta» con filtro. */
    fun titulo(etiquetaEstado: String, etiquetaTipo: String): String {
        val f = filtro(etiquetaEstado, etiquetaTipo)
        return if (f.isEmpty()) "Todos los clientes" else "Todos" + SEP + f
    }

    /** El título con el orden a la vista: «Todos los clientes · A–Z». */
    fun entrada(etiquetaEstado: String, etiquetaTipo: String): String =
        titulo(etiquetaEstado, etiquetaTipo) + SEP + "A–Z"

    /** «607», o «12 de 607» cuando algo deja clientes fuera. */
    fun conteo(n: Int, total: Int): String = if (n == total) "$total" else "$n de $total"

    /**
     * Lo que dice la lista cuando no queda nadie. NUNCA vacío: dice qué
     * dejó fuera a todos, con el dato, y cómo se quita el filtro.
     */
    fun textoVacio(busqueda: String, etiquetaEstado: String, etiquetaTipo: String, total: Int): String {
        if (total == 0) return "La cartera no tiene clientes (llegaron 0)."
        val limpia = limpio(busqueda)
        val b = if (limpia.length > BUSQUEDA_MAX) limpia.substring(0, BUSQUEDA_MAX) + "…" else limpia
        val f = filtro(etiquetaEstado, etiquetaTipo)
        return when {
            b.isNotEmpty() && f.isEmpty() ->
                "Nadie coincide con «$b» " + (if (total == 1) "en el único cliente." else "en los $total clientes.")
            b.isNotEmpty() -> "Nadie coincide con «$b» con el filtro $f.$QUITAR_FILTRO"
            f.isNotEmpty() -> "Ningún cliente con el filtro $f.$QUITAR_FILTRO"
            else -> "La lista llegó vacía aunque la cartera tiene " + (if (total == 1) "1 cliente." else "$total clientes.")
        }
    }
}
