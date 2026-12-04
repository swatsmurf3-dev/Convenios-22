package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * BateriaApp — la batería sin restricciones para la app (v537)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Con restricciones de batería, Android puede cerrar la app en segundo
 * plano y al volver arranca de cero (desde la v536 regresa a la ficha con
 * «Volviendo…», pero ese arranque tarda).
 *
 * La app la pide UNA vez, sola, al abrir Hoy, con el diálogo de Android
 * («¿Permitir que se ejecute siempre en segundo plano?»). En Ajustes,
 * debajo de Permisos, una fila dice cómo está y, si sigue restringida,
 * trae el botón para pedirla otra vez. Nada más: sin menús ni ajustes.
 *
 * Kotlin PURO (CLAUDE.md §1): la parte de Android (PowerManager, el
 * diálogo, lo que se recuerda) está en GalaBateria. Lo prueba
 * BateriaAppTest. Ningún texto sale vacío (CLAUDE.md §8).
 */
object BateriaApp {

    const val CLAVE_FILA = "bateria"
    const val CLAVE_PERMITIR = "bateriaPermitir"
    const val TITULO_FILA = "Batería sin restricciones"
    const val ICONO = "bateria"
    const val BOTON = "Quitar restricción"

    /** Cuánto espera Hoy antes de pedirla: primero se ve la pantalla. */
    const val ESPERA_PEDIR_MS = 1500L

    /**
     * ¿Se pide sola al abrir Hoy? Solo si Android dice que está restringida
     * (null = no se pudo saber: no se pide) y nunca se pidió sola en este
     * teléfono. Si el gestor dijo que no, no se le vuelve a preguntar: la
     * fila de Ajustes queda para cuando quiera.
     */
    fun pedirSola(sinRestricciones: Boolean?, yaSePidio: Boolean): Boolean =
        sinRestricciones == false && !yaSePidio

    /** Xiaomi (también Redmi y POCO) tiene su propio candado en Recientes, aparte de lo de Android. */
    fun esXiaomi(marca: String): Boolean {
        val m = marca.trim().lowercase()
        return m.contains("xiaomi") || m.contains("redmi") || m.contains("poco")
    }

    private fun candado(marca: String): String =
        if (esXiaomi(marca)) " En Xiaomi, además, ponle el candado en Recientes." else ""

    /** Lo que dice la fila de Ajustes. `marca`: Build.MANUFACTURER. */
    fun estado(sinRestricciones: Boolean?, marca: String): String = when (sinRestricciones) {
        true -> "Sin restricciones: Android no la cierra para ahorrar batería." + candado(marca)
        false -> "Con restricciones: Android puede cerrarla en segundo plano y al volver arranca de cero." + candado(marca)
        null -> "No se pudo saber si Android la restringe en este teléfono."
    }

    /**
     * La fila de Ajustes, con la misma forma que las demás (AjustesGala la
     * pinta): sin navegar, con su estado y, si sigue restringida, el botón.
     */
    fun fila(sinRestricciones: Boolean?, marca: String): Map<String, Any?> {
        val m = linkedMapOf<String, Any?>(
            "tipo" to "fila", "navega" to false, "tocable" to false,
            "clave" to CLAVE_FILA, "icono" to ICONO, "titulo" to TITULO_FILA,
            "sub" to estado(sinRestricciones, marca),
        )
        if (sinRestricciones == false) m["boton"] = linkedMapOf("texto" to BOTON, "clave" to CLAVE_PERMITIR)
        return m
    }

    /** Cómo se abrió lo de Android al tocar el botón, para el aviso. */
    enum class Apertura { DIALOGO, LISTA, FICHA_DE_LA_APP, NINGUNA }

    /**
     * El aviso después de tocar el botón. Con el diálogo no hace falta
     * explicar nada (la fila se repinta al volver); con las otras dos se
     * dice qué tocar; si nada se abrió, el error con su dato (CLAUDE.md §8).
     */
    fun avisoAlPedir(a: Apertura, error: String): String = when (a) {
        Apertura.DIALOGO -> "Toca «Permitir» en el aviso de Android; al volver, esta fila lo dice."
        Apertura.LISTA -> "Busca Convenios en la lista y elige «No optimizar» (o «Sin restricciones»)."
        Apertura.FICHA_DE_LA_APP -> "En Batería, elige «Sin restricciones»."
        Apertura.NINGUNA -> "No se pudo abrir lo de la batería de Android (" + error.ifBlank { "sin detalle" } +
            "). En los ajustes del teléfono: Apps → Convenios → Batería → Sin restricciones."
    }
}
