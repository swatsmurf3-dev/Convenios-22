package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * PanelesGala — los paneles de Herramientas en Gala (v437)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Los campos de cada panel los sigue armando AjustesContrato (o
 * CentroEnvio): aquí solo se decide lo que Gala les pone encima. El rótulo
 * de la cabecera y el título partido en su parte recta y su cola en
 * cursiva («Gestionar *zonas*»). La pantalla (AjustesPanelSheet con
 * AjustesCamposGala) solo pinta. PLAN-GALA.md §9.
 *
 * EL RÓTULO es la sección donde vive la fila que abre el panel, y se busca
 * en las MISMAS dos listas de AjustesContrato: si un día una fila cambia de
 * sección, su panel la sigue sin tocar nada aquí. Un panel que no sale en
 * ninguna lista dice «Herramientas»: nunca vacío (CLAUDE.md §8).
 *
 * Kotlin PURO (CLAUDE.md §1): sin Android y sin org.json. Lo prueba
 * PanelesGalaTest.
 */
object PanelesGala {

    const val ROTULO_SIN_SECCION = "Herramientas"

    /** Sección de cada fila de las dos listas: clave → título de la sección. */
    private val secciones: Map<String, String> by lazy {
        val out = LinkedHashMap<String, String>()
        val listas = AjustesContrato.elementosAjustes("", "", false, "", "", "") +
            AjustesContrato.elementosMensajes("")
        var actual = ""
        for (e in listas) {
            when (e["tipo"]) {
                "seccion" -> actual = (e["titulo"] as? String).orEmpty().trim()
                "fila" -> {
                    val clave = (e["clave"] as? String).orEmpty()
                    if (clave.isNotEmpty() && actual.isNotEmpty() && clave !in out) out[clave] = actual
                }
            }
        }
        out
    }

    /** El rótulo de la cabecera del panel (la pantalla lo pinta en mayúsculas). */
    fun rotulo(panel: String?): String = secciones[panel.orEmpty().trim()] ?: ROTULO_SIN_SECCION

    /**
     * El título partido: la primera palabra recta y el resto en cursiva,
     * como «Zonas *de trabajo*» en el lienzo. Una sola palabra va entera y
     * recta (cursiva vacía). Sin título, el de la sección de Herramientas.
     */
    fun titulo(texto: String?): Pair<String, String> {
        val p = HoyContrato.palabras(texto.orEmpty())
        if (p.isEmpty()) return ROTULO_SIN_SECCION to ""
        return p[0] to p.drop(1).joinToString(" ")
    }
}
