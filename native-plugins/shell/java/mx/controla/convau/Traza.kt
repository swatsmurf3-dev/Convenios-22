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
     *
     * ═══ Y LE FALTABA DESPERTAR EL WEBVIEW (17-sep-2026) ═══
     * Reportado en campo: desde Hoy, entrar a "Ruta de hoy", abrir una
     * ficha y tocar WhatsApp para generar el mensaje — la ficha se
     * quedaba pegada, Mensaje no aparecía, y no dejaba abrir nada más.
     * La misma "ventana pegada al fondo" que ya se había perseguido
     * antes, en otro sitio.
     *
     * Cartera, Hoy, Mensaje y Ajustes llaman ShellNav.despertarWebView()
     * a mano ANTES de este emitir() — está en sus propios notificar()/
     * emitirEvento(). Pero este método es "el contrato igual para los
     * ocho plugins" y nunca lo hacía él mismo: dependía de que cada
     * plugin se acordara de llamarlo aparte. NativeSheetPlugin —la
     * ficha— nunca lo hizo, en ninguno de sus ocho notifyListeners
     * (accionCliente, cerradoCliente, continuar/cancelarNuevoCliente,
     * guardarEdicionCliente, masOpcionesEdicion,
     * cancelarEdicionCliente, confirmarDuplicado). Y CampanaPlugin,
     * IntroPlugin, LoginSheetPlugin y ShellPlugin tampoco, en ninguna
     * de las suyas.
     *
     * La ficha vive DENTRO de la Activity que la aloja (Hoy, Cartera):
     * abrirla no dispara onActivityResumed, así que no hay wake-up
     * automático como el que sí ocurre al cambiar de pantalla completa.
     * El WebView puede llevar rato dormido cuando el gestor por fin
     * toca un botón ahí dentro — y notifyListeners() a un WebView
     * dormido no falla, se ENCOLA: el bloque _prepararListenersHojaNativa
     * de index.html no corre hasta que algo más despierte el puente, que
     * antes solo pasaba al cerrar todo y volver.
     *
     * Se despierta AQUÍ, una sola vez, para los ocho plugins de golpe —
     * en vez de confiar en que cada notifyListeners nuevo se acuerde de
     * llamarlo aparte, que es exactamente como se perdió en la ficha.
     * Llamar de más no cuesta (ver el comentario de despertarWebView en
     * ShellNav.kt), así que repetirlo en los cuatro que ya lo hacían a
     * mano no rompe nada.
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
        // v419 · SIN WEBVIEW NO HAY A QUIÉN AVISAR. Se anota aparte, con
        // su propio rótulo: la lista de «sinJs/…» en la traza dice qué
        // eventos siguen saliendo hacia JS con el WebView apagado. Los
        // que solo informan dan igual; uno que esperaba respuesta es una
        // pieza que todavía depende de JS.
        if (ArranqueNativo.sinJs()) {
            anota("sinJs/$evento", SIN_OYENTE)
            return SIN_OYENTE
        }
        // Antes de mirar si hay puente u oyente: si el WebView está
        // dormido, da igual que los dos sean true — lo que se emita
        // ahora se encola y no corre hasta que alguien más lo despierte.
        try { ShellNav.despertarWebView() } catch (e: Throwable) { anota("emitir/$evento.despertar", e) }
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
    fun explicar(estado: String): String = when {
        // v420: sin WebView la causa se sabe, y cerrar la app no la
        // arregla: esa parte todavía le tocaba a JS. Ver sinJs/… en la traza.
        estado == SIN_OYENTE && ArranqueNativo.sinJs() -> SIN_WEBVIEW_TEXTO
        estado == SIN_PUENTE -> "La app no recibió la acción. Cierra esta pantalla y vuelve a abrirla."
        estado == SIN_OYENTE -> "La app no estaba lista para esa acción. Ciérrala y vuelve a abrirla."
        else -> ""
    }

    const val SIN_WEBVIEW_TEXTO = "Esa parte todavía dependía del WebView, que en esta versión va apagado. Quedó anotado en la traza."
}
