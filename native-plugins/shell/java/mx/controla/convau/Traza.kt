package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * TRAZA — donde van a parar los fallos que antes nadie oía
 * ═══════════════════════════════════════════════════════════════════
 *
 * POR QUÉ EXISTE. El síntoma más caro de esta app no es que se caiga:
 * es que un botón no haga nada. Una pantalla que se cae deja un reporte
 * y se arregla; un botón mudo se reporta como "a veces falla" y hay que
 * ir a buscarlo a ciegas, entrega tras entrega.
 *
 * Y hay muchas formas de quedarse mudo:
 *   · un notifyListeners() cuando JS todavía no registró ese evento
 *   · un puente caído porque el WebView que lo aloja se destruyó
 *   · una hoja que no se muestra porque la Activity guardó su estado
 *   · un catch que se traga la excepción para no tumbar la pantalla
 *
 * Todas son razonables por separado. Juntas producen una app que a
 * veces no responde y nunca dice por qué.
 *
 * QUÉ HACE. Dos cosas, y ninguna puede fallar:
 *
 *   1. Guarda las últimas ANOTACIONES en memoria, para poder leerlas
 *      después desde Ajustes sin cable ni computadora.
 *   2. Si el fallo le importa al gestor —un botón que no hizo lo que
 *      prometía— lo enseña como franja sobre la pantalla que de verdad
 *      se está viendo, no sobre la que aloja el puente.
 *
 * Deliberadamente sin dependencias del tema ni del sistema de diseño:
 * esto tiene que funcionar incluso cuando lo que falló es el diseño.
 */
object Traza {

    /** Cuántas se guardan. Suficiente para una jornada de fallos raros
     *  sin retener memoria de verdad. */
    private const val TOPE = 60

    private val anotaciones = java.util.Collections.synchronizedList(mutableListOf<String>())

    private fun ahora(): String = try {
        java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.US)
            .format(java.util.Date())
    } catch (_: Throwable) {
        ""
    }

    /**
     * Anota sin molestar. Para lo que el gestor no necesita saber pero
     * yo sí cuando venga a preguntar por qué.
     */
    fun anota(donde: String, detalle: String) {
        try {
            synchronized(anotaciones) {
                anotaciones.add(ahora() + "  " + donde + " — " + detalle)
                while (anotaciones.size > TOPE) anotaciones.removeAt(0)
            }
            android.util.Log.w("ConvAU/traza", "$donde — $detalle")
        } catch (_: Throwable) {
        }
    }

    fun anota(donde: String, e: Throwable) {
        anota(donde, e.message ?: e.javaClass.simpleName)
    }

    /**
     * Anota Y AVISA. Para cuando el gestor tocó algo y no pasó lo que
     * esperaba: eso no se puede quedar en un registro que nadie mira.
     *
     * La franja se cuelga de ShellNav.activityVisible() — la pantalla
     * que de verdad se ve. Colgarla del MainActivity la dejaría debajo
     * de la Activity nativa, que es exactamente el problema que esto
     * viene a resolver.
     */
    fun avisa(donde: String, textoParaElGestor: String) {
        anota(donde, textoParaElGestor)
        val act = ShellNav.activityVisible() ?: return
        try {
            act.runOnUiThread {
                try {
                    val raiz = act.findViewById<android.view.View>(android.R.id.content)
                        ?: return@runOnUiThread
                    com.google.android.material.snackbar.Snackbar
                        .make(raiz, textoParaElGestor,
                            com.google.android.material.snackbar.Snackbar.LENGTH_LONG)
                        .show()
                } catch (_: Throwable) {
                }
            }
        } catch (_: Throwable) {
        }
    }

    /** Lo anotado, de lo más nuevo a lo más viejo. Lo lee el panel de
     *  diagnóstico de Ajustes. */
    fun leer(): String {
        synchronized(anotaciones) {
            if (anotaciones.isEmpty()) return "Sin anotaciones."
            return anotaciones.reversed().joinToString("\n")
        }
    }

    fun limpiar() {
        synchronized(anotaciones) { anotaciones.clear() }
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * EL CONTRATO DE EMISIÓN, IGUAL PARA LOS OCHO PLUGINS
     * ═══════════════════════════════════════════════════════════════
     * Antes solo Ajustes y Mensaje comprobaban si JS estaba escuchando.
     * Los demás emitían a ciegas: si el evento no llegaba, el botón
     * simplemente no hacía nada. Ocho de esas emisiones eran de la ficha
     * de cliente — cobrar, editar, eliminar, WhatsApp.
     */
    const val SIN_PUENTE = "SIN_PUENTE"
    const val SIN_OYENTE = "SIN_OYENTE"
    const val ENVIADO = "ENVIADO"

    /**
     * @param hayPuente  si el plugin tiene instancia viva.
     * @param hayOyente  si JS registró ese evento (hasListeners es
     *                   protegido, así que lo comprueba el plugin).
     * @param emitir     la emisión de verdad.
     */
    fun emitir(
        evento: String,
        hayPuente: Boolean,
        hayOyente: Boolean,
        emitir: () -> Unit
    ): String {
        if (!hayPuente) { anota("emitir/$evento", SIN_PUENTE); return SIN_PUENTE }
        if (!hayOyente) { anota("emitir/$evento", SIN_OYENTE); return SIN_OYENTE }
        return try {
            emitir()
            ENVIADO
        } catch (e: Throwable) {
            anota("emitir/$evento", e)
            SIN_PUENTE
        }
    }

    /** El mensaje que se le enseña al gestor cuando una acción no salió. */
    fun explicar(estado: String): String = when (estado) {
        SIN_PUENTE -> "La app no recibió la acción. Cierra esta pantalla y vuelve a abrirla."
        SIN_OYENTE -> "La app no estaba lista para esa acción. Ciérrala y vuelve a abrirla."
        else -> ""
    }
}
