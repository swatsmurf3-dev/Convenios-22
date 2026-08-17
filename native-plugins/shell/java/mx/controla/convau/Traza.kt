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

    /**
     * ═══════════════════════════════════════════════════════════════
     * POR QUÉ ESTO CUENTA EN VEZ DE ACUMULAR
     * ═══════════════════════════════════════════════════════════════
     * La primera versión guardaba una cadena por error, construía un
     * SimpleDateFormat en cada llamada y escribía al Log de Android.
     * Eso está bien para un fallo raro y es un desastre para uno que se
     * repite.
     *
     * Y hay uno que se repite: getOutline() de HexDrawable se llama para
     * CADA hexágono en CADA pase de dibujo — cientos de veces por
     * cuadro. Si el contorno no es convexo, salta la excepción siempre,
     * y con ella iban cientos de formateadores nuevos, cientos de
     * bloques sincronizados y cientos de escrituras al log por cuadro.
     * Eso se siente como una app que responde tarde al tacto, que es
     * exactamente lo que se reportó.
     *
     * Ahora un error repetido NO añade una línea: incrementa un número.
     * Es más barato y además más útil — "×3.400" dice mucho más que
     * tres mil líneas iguales.
     */
    private class Anotacion(val donde: String, val detalle: String) {
        var veces = 1
        var ultima = System.currentTimeMillis()
    }

    private val anotaciones = LinkedHashMap<String, Anotacion>()

    /** Escrituras al Log, que son caras: como mucho una por segundo y
     *  por sitio. La lista en memoria las tiene todas contadas igual. */
    private val ultimoLog = HashMap<String, Long>()

    /**
     * Anota sin molestar. Para lo que el gestor no necesita saber pero
     * yo sí cuando venga a preguntar por qué.
     *
     * Barata a propósito: sin formatear fechas —eso se hace al leer, una
     * vez— y sin tocar el Log si ya se escribió hace menos de un
     * segundo. Se puede llamar desde un catch en el camino de dibujo sin
     * que se note.
     */
    fun anota(donde: String, detalle: String) {
        try {
            val clave = donde + "\u0000" + detalle
            val ahora = System.currentTimeMillis()
            synchronized(anotaciones) {
                val previa = anotaciones[clave]
                if (previa != null) {
                    previa.veces++
                    previa.ultima = ahora
                } else {
                    anotaciones[clave] = Anotacion(donde, detalle)
                    while (anotaciones.size > TOPE) {
                        val vieja = anotaciones.keys.firstOrNull() ?: break
                        anotaciones.remove(vieja)
                    }
                }
            }
            synchronized(ultimoLog) {
                val antes = ultimoLog[clave] ?: 0L
                if (ahora - antes < 1000L) return
                ultimoLog[clave] = ahora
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

    /** Lo anotado, de lo más nuevo a lo más viejo. La hora se formatea
     *  AQUÍ, una vez por lectura, no en cada anotación. */
    fun leer(): String {
        val copia = synchronized(anotaciones) { anotaciones.values.toList() }
        if (copia.isEmpty()) return "Sin anotaciones."
        val reloj = try {
            java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.US)
        } catch (_: Throwable) {
            null
        }
        return copia.sortedByDescending { it.ultima }.joinToString("\n") { a ->
            val hora = try {
                reloj?.format(java.util.Date(a.ultima)) ?: ""
            } catch (_: Throwable) {
                ""
            }
            val repes = if (a.veces > 1) "  ×" + a.veces else ""
            hora + "  " + a.donde + " — " + a.detalle + repes
        }
    }

    fun limpiar() {
        synchronized(anotaciones) { anotaciones.clear() }
        synchronized(ultimoLog) { ultimoLog.clear() }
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
