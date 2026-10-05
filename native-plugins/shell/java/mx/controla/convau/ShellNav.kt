package mx.controla.convau

import android.app.Activity
import android.view.View
import com.google.android.material.bottomnavigation.BottomNavigationView

/**
 * MENÚ NATIVO COMPARTIDO — una sola implementación para todas las
 * pantallas de nivel superior.
 *
 * PROBLEMA REAL QUE RESUELVE (reportado en campo): al abrir cualquier
 * pantalla nativa el menú desaparecía y había que dar atrás para
 * recuperarlo. No era un olvido, era estructural: cada pantalla nativa
 * es una Activity que se abre ENCIMA del WebView, y el menú de siempre
 * (#mobile-nav) vivía DENTRO del WebView. Todo lo nativo lo tapaba por
 * definición, y no había forma de arreglarlo sin sacar el menú del
 * HTML.
 *
 * CÓMO FUNCIONA: el mismo layout sh_nav.xml se incluye en el
 * contenedor del WebView y en cada Activity nativa. Da igual qué
 * pantalla estés viendo — el menú siempre está, porque lo pinta la
 * pantalla en la que estás, no una capa de abajo.
 *
 * QUIÉN DECIDE QUÉ PASA AL TOCAR UNA PESTAÑA: JS, siempre. Kotlin no
 * duplica la navegación — emite el evento y window.navegarA() del HTML
 * resuelve, igual que hoy resuelve showView(). Así una sola pieza sabe
 * qué pantallas existen y cuáles ya son nativas, en vez de dos copias
 * que se desincronizan.
 *
 * Si la pantalla actual es una Activity secundaria (Hoy, Cartera),
 * primero se cierra a sí misma y luego avisa: así no se van apilando
 * pantallas al saltar entre pestañas.
 *
 * PANTALLAS QUE NO LLEVAN MENÚ, a propósito: Ruta, Nuevo cliente,
 * Ficha, Editar y Mensaje. Son pantallas de tarea — estás haciendo una
 * cosa concreta y salir de ahí a media captura sería un error, no una
 * comodidad.
 *
 * SEGUNDO TRABAJO, AÑADIDO TRAS UN BUG REAL EN CAMPO ("Ver ficha no
 * responde, solo WhatsApp funciona"): recordar cuál es la Activity que
 * de verdad se ve en pantalla ahora mismo.
 *
 * POR QUÉ HACE FALTA: `Plugin.activity`, la propiedad que Capacitor le
 * da a cualquier plugin, SIEMPRE apunta a la Activity que aloja el
 * puente de Capacitor — en este proyecto, MainActivity, sin importar
 * qué Activity nativa (Hoy, Cartera, Agenda, Ajustes) esté encima en
 * ese momento. NativeSheetPlugin.kt usaba esa propiedad a ciegas para
 * decidir DÓNDE adjuntar la hoja de un cliente — y adjuntar un
 * BottomSheetDialogFragment a una Activity oculta no truena: Android
 * lo "muestra" sin error, pero su ventana queda detrás de la que sí se
 * ve. Nada visible pasa, sin ningún aviso — exactamente "no pasa nada
 * al presionar la ficha". El botón de WhatsApp sí funcionaba porque
 * abre un Intent externo, ajeno a cuál Activity lo haya disparado.
 *
 * CÓMO SE RESUELVE: instalar() YA se llama, en el momento correcto,
 * desde CADA pantalla que de verdad pasa a estar visible — Hoy,
 * Cartera, Agenda, Ajustes, y MainActivity mismo a través de
 * ShellPlugin.activarMenuNativo(). Aprovechar ese mismo punto para
 * recordar la Activity es más simple y más confiable que inventar un
 * mecanismo de seguimiento aparte.
 *
 * WeakReference a propósito: si algo saliera mal y nunca se
 * actualizara la referencia, no debe impedir que esa Activity se
 * libere de memoria cuando Android quiera recolectarla.
 */
object ShellNav {

    const val TAB_HOY = "hoy"
    const val TAB_CARTERA = "cartera"
    const val TAB_MENSAJES = "mensajes"
    /**
     * Agenda dejó de ser pestaña (la franja de 14 días vive dentro de
     * Hoy). La constante SE QUEDA porque la pantalla del mes sigue
     * existiendo y sigue llamando a instalar() — solo que ahora marca
     * la pestaña de Hoy, que es de donde se abre. Borrarla obligaría a
     * tocar AgendaSheet.kt sin necesidad, y la regla del proyecto es no
     * quitar lo que aún funciona hasta que lo nuevo lleve tiempo en
     * campo.
     */
    // TAB_AGENDA se fue con la pantalla de Agenda (v222): nunca estuvo
    // en el menú de abajo y ya no hay nada que identificar.
    const val TAB_AJUSTES = "ajustes"

    /**
     * v426 · INTERRUPTOR DE EMERGENCIA DE «ATRÁS COMO EN LAS PESTAÑAS».
     *
     * Hasta la v418 «atrás» lo manejaba JS (index.html, App.backButton):
     * cierra lo que esté encima, si no estás en Hoy regresa a Hoy, y en Hoy
     * pregunta «¿Salir de Convenios?». Sin WebView (v419) nadie lo hacía:
     * atrás en Cartera, Mensajes o Ajustes cerraba esa pantalla, MainActivity
     * quedaba sola y ArranqueNativo cerraba la app; en Hoy salía sin preguntar.
     *
     * true  = sin WebView, atrás en Cartera, Mensajes o Ajustes va a Hoy
     *         (atrasAHoy, como tocar Hoy en la barra) y en Hoy pregunta antes
     *         de salir (HoySheet.preguntarSalir).
     * false = exactamente la v425. Con WebView no cambia nada.
     */
    const val ATRAS_COMO_PESTANAS = true

    /**
     * v426: «atrás» en una pestaña que no es Hoy (Cartera, Mensajes,
     * Ajustes). Va a Hoy por la barra: mover la selección por código
     * dispara el listener de instalar() igual que un dedo, así que abre (o
     * repinta) Hoy y cierra esta pantalla cuando Hoy ya está encima.
     * true = atrás quedó atendido; false = que siga lo de siempre (se
     * cierra la pantalla). Nunca lanza.
     */
    fun atrasAHoy(activity: Activity): Boolean {
        if (!ATRAS_COMO_PESTANAS || !ArranqueNativo.sinJs()) return false
        return try {
            // Ya va de salida (cierre diferido pendiente): un segundo atrás
            // abriría dos Hoy. Se consume sin hacer nada.
            if (yaSeVa(activity)) return true
            val nav = activity.findViewById<View>(R.id.shellNav) as? BottomNavigationView
            if (nav == null) {
                Traza.anota("ShellNav.atras", activity.javaClass.simpleName + " sin barra: atrás cierra la pantalla, como siempre")
                return false
            }
            if (nav.selectedItemId == R.id.shTabHoy) return false
            nav.selectedItemId = R.id.shTabHoy
            if (nav.selectedItemId != R.id.shTabHoy) {
                // El listener no la dejó moverse: Hoy no abrió sin WebView y
                // ya lo dijo en pantalla («No se pudo abrir Hoy…»). Se queda
                // aquí; cerrar la app en vez de eso perdería lo que se veía.
                Traza.anota("ShellNav.atras", "Hoy no abrió desde atrás: se queda en " + activity.javaClass.simpleName)
                return true
            }
            Traza.anota("ShellNav.atras", activity.javaClass.simpleName + " → Hoy (como tocar Hoy en la barra)")
            true
        } catch (err: Throwable) {
            Traza.anota("ShellNav.atras", err)
            false
        }
    }

    /** Última pestaña marcada. Sirve para que al abrir otra pantalla
     *  el menú ya llegue con la pestaña correcta encendida. */
    private var tabActual = TAB_HOY

    fun tabActual(): String = tabActual

    private var refActividadVisible: java.lang.ref.WeakReference<Activity>? = null

    /**
     * La Activity que de verdad está en pantalla ahora mismo, o null si
     * ninguna pantalla ha llamado a instalar() todavía (arranque en
     * frío) o si la última registrada ya se cerró. NativeSheetPlugin.kt
     * la usa con "?: activity" — si esto da null, cae de vuelta al
     * comportamiento de siempre.
     *
     * ═══ NO SE CREE A CIEGAS EN refActividadVisible (17-sep-2026) ═══
     * Reportado en campo: un aluvión de toques rápidos —tocar varias
     * veces seguidas un cliente que "no abría"— dejó seis fichas
     * seguidas colgadas del MainActivity en vez de Hoy, mientras Hoy
     * seguía viva (su onDestroy llegó después, no antes). Algo hizo
     * que onActivityResumed(MainActivity) se disparara con Hoy todavía
     * en pantalla, y refActividadVisible se lo creyó sin contrastarlo.
     *
     * Si lo marcado es justo el contenedor del WebView pero
     * pantallasVivas (que lleva onActivityStarted, no onResume) dice
     * que otra pantalla nuestra sigue viva y sin cerrarse, se prefiere
     * esa otra — adjuntar una hoja al MainActivity mientras algo
     * nuestro sigue encima la deja invisible detrás de él, que es
     * exactamente el síntoma.
     */
    fun activityVisible(): Activity? {
        val marcada = refActividadVisible?.get()
        val marcadaValida = marcada != null && !marcada.isFinishing && !marcada.isDestroyed

        val resultado: Activity?
        if (marcadaValida && ShellPlugin.esElContenedorDelWebView(marcada!!)) {
            val otraViva = pantallaVivaDistintaDe(marcada)
            if (otraViva != null) {
                Traza.anota(
                    "ShellNav.activityVisible.corregido",
                    "marcada=MainActivity, prefiere ${otraViva.javaClass.simpleName}"
                )
                return otraViva
            }
            resultado = marcada
        } else if (marcadaValida) {
            resultado = marcada
        } else {
            resultado = pantallaVivaDistintaDe(null)
        }

        // ═══ DIAGNÓSTICO (18-sep-2026) ═══
        // Reportado en campo MÁS de una vez, incluso después de la
        // corrección de arriba: esto aterriza en MainActivity con Hoy
        // (o Cartera) todavía viva por lo que el gestor ve, y la
        // corrección no la encuentra — su propio onDestroy llega
        // segundos DESPUÉS de este resultado, no antes. No se ha
        // podido reproducir a voluntad para ver el porqué exacto. En
        // vez de seguir adivinando causas, esto deja anotado, justo en
        // el caso sospechoso, el estado completo que activityVisible()
        // tenía enfrente — refActividadVisible, y cada pantalla en
        // pantallasVivas con su isFinishing/isDestroyed — para que la
        // próxima vez que pase, la traza diga cuál de las tres
        // condiciones falló en vez de tener que reconstruirlo a ciegas.
        if (resultado != null && ShellPlugin.esElContenedorDelWebView(resultado)) {
            Traza.anota("ShellNav.activityVisible.aMainActivity", volcarPantallasVivas())
        }
        return resultado
    }

    /** Volcado de diagnóstico: qué tenía activityVisible() enfrente al
     *  resolver — para ShellNav.activityVisible.aMainActivity. */
    private fun volcarPantallasVivas(): String {
        val marcada = refActividadVisible?.get()
        val estadoMarcada = if (marcada == null) "null" else
            "${marcada.javaClass.simpleName}(fin=${marcada.isFinishing},dest=${marcada.isDestroyed})"
        val vivas = synchronized(pantallasVivas) {
            pantallasVivas.mapNotNull { it.get() }.map {
                "${it.javaClass.simpleName}(fin=${it.isFinishing},dest=${it.isDestroyed})"
            }
        }
        return "marcada=$estadoMarcada vivas=$vivas"
    }

    /** v419: ¿hay otra pantalla nuestra viva además de `distintaDe`? (ArranqueNativo). */
    fun hayOtraPantallaViva(distintaDe: Activity): Boolean = pantallaVivaDistintaDe(distintaDe) != null

    /** La pantalla nuestra viva más reciente que no sea `distintaDe`,
     *  según pantallasVivas (onActivityStarted la mantiene). */
    private fun pantallaVivaDistintaDe(distintaDe: Activity?): Activity? {
        synchronized(pantallasVivas) {
            for (ref in pantallasVivas.asReversed()) {
                val a = ref.get() ?: continue
                if (a !== distintaDe && !a.isFinishing && !a.isDestroyed) return a
            }
        }
        return null
    }

    /** Ya se enganchó el seguimiento a la Application. */
    private var siguiendo = false

    // ═══════════════════════════════════════════════════════════════
    // CERRAR LA QUE SALE CUANDO LA QUE ENTRA YA ESTÁ ENCIMA
    // ═══════════════════════════════════════════════════════════════
    //
    // EL FALLO, REPORTADO EN CAMPO: al saltar entre pestañas se veía un
    // instante la pantalla HTML de debajo.
    //
    // No era un parpadeo de dibujo: era estructural. El menú hacía esto
    // en dos líneas seguidas —
    //
    //     ShellPlugin.emitirNavegar(destino)   // avisa a JS, ASÍNCRONO
    //     activity.finish()                    // se cierra YA
    //
    // — así que la pantalla de salida se cerraba ANTES de que JS
    // hubiera empezado siquiera a pedir la de entrada. En ese hueco
    // —dos animaciones, 300 a 500 ms— el MainActivity queda al frente
    // con su `.view.active` puesta. El WebView es la base de toda la
    // pila: TODA navegación entre pantallas nativas pasaba por encima
    // de él.
    //
    // LA CORRECCIÓN es no cerrar todavía. La pantalla de salida se
    // queda en pantalla —tapando el WebView, que es justo lo que hace
    // falta— y se cierra cuando otra ya está encima. Cerrar una
    // Activity que está detrás de otra no se ve ni se anima.
    //
    // CUATRO SALIDAS, y ninguna puede faltar:
    //
    //   1. Llegó otra pantalla   -> se cierra ahora (onActivityResumed).
    //   2. Volvió al frente ELLA -> se cancela. Ajustes y Mensajes son
    //      la MISMA Activity con otra pestaña: el plugin la repinta en
    //      sitio en vez de lanzarla, así que sin esto se apagaría sola
    //      1,2 s después de navegar.
    //   3. La repintaron         -> se cancela, por lo mismo, desde
    //      instalar(), que es por donde pasa toda repintada.
    //   4. No llegó nadie        -> ANTES: a los 1,2 s se cerraba igual.
    //      AHORA (23-sep-2026): se queda, se suelta el cierre y el menú
    //      vuelve a marcar su pestaña. Ver CERRAR_AL_VENCER abajo — la
    //      traza de campo demostró que ese cierre podía matar la
    //      pantalla que el gestor estaba usando.
    private val manoPrincipal = android.os.Handler(android.os.Looper.getMainLooper())

    /** Más que arrancar una Activity, menos que la paciencia de nadie. */
    private const val ESPERA_MAX_CIERRE = 1200L

    /**
     * ═══ INTERRUPTOR DE EMERGENCIA — LA SALIDA 4 (23-sep-2026) ═══
     *
     * false (lo de hoy): si a los 1,2 s no llegó nadie y la app está al
     * frente, la pantalla saliente NO se cierra. Se suelta el cierre y
     * el menú vuelve a marcar su pestaña; tocarla otra vez reintenta.
     *
     * true (lo de antes): a los 1,2 s se le hace finish() aunque nadie
     * haya llegado. Ese camino sigue completo abajo, en el reloj.
     *
     * POR QUÉ SE APAGÓ. La traza de campo del 23-sep lo dejó escrito:
     *
     *     cierreDiferido — nadie llegó en 1200 ms
     *     ficha.mostrar.rechazada — MainActivity justo tras un cierre  ×7
     *     activityVisible.aMainActivity — vivas=[HoySheet(fin=true) …]
     *
     * Un toque en la barra armó el reloj, el destino no llegó en 1,2 s
     * y el reloj le hizo finish() a Hoy MIENTRAS SE USABA. Hoy queda
     * fin=true —se sigue viendo unos cientos de ms— y Android reanuda
     * MainActivity debajo; cada ficha que se toca resuelve a
     * MainActivity y la guardia la rechaza. Para el gestor: una
     * pantalla viva que no responde. La corrección del 18-sep solo
     * cubría el reloj vencido en segundo plano; aquí la app estaba al
     * frente.
     *
     * Las cuatro pestañas abren siempre una pantalla nativa, así que
     * "nadie llegó" solo puede significar que tardó o que falló — y en
     * ninguno de los dos casos conviene cerrar la que sí funciona.
     *
     * Si el destino llega tarde, se abre ENCIMA y la saliente queda
     * debajo: el mismo apilado que ya existe con «Ver los vencidos».
     *
     * (v411: esta corrección se escribió para la v410, que nunca llegó
     * al repositorio. Se repuso tal cual sobre la v409.)
     */
    private const val CERRAR_AL_VENCER = false

    /**
     * ═══ EL RELOJ DEL VIAJE (v411) ═══
     *
     * Cuánto tarda un toque en la barra en convertirse en la pantalla
     * nueva. Si pasa de 1,2 s, el reloj de cierre vence antes de que
     * llegue nadie — y eso es la raíz de todo lo de arriba. Se mide
     * aquí el total (toque -> onResume del destino); JS mide y anota
     * sus dos tramos (toque -> JS, y lo que tarda showView). Con las
     * tres cifras en el diagnóstico se sabe en qué tramo se va el
     * tiempo, en vez de adivinarlo.
     */
    @Volatile private var toqueMenuMs = 0L
    @Volatile private var toqueMenuTab = ""

    /**
     * ═══ ABRIR SIN ESPERAR A JS (v413) ═══
     *
     * Una pantalla que Kotlin ya sabe armar sola se registra aquí, y el
     * menú la abre EN EL MISMO TOQUE, sin esperar el viaje por el
     * WebView. Devuelve true si la abrió; false si se la deja a JS.
     *
     * Hoy la registra HoySheetPlugin (ver HoyDirecto). ShellNav no sabe
     * nada de Hoy a propósito: la barra no depende de ninguna pantalla
     * concreta.
     *
     * UNA POR PESTAÑA (v417). Era una sola función, que ponía Hoy y que
     * se llamaba en cada toque con el destino para que ella decidiera.
     * Con Cartera aprendiendo a armarse sola (CarteraDirecto) habrían
     * sido dos plugins escribiendo la misma variable: el último en
     * cargar borraba al otro, en silencio. Ahora cada plugin registra la
     * suya bajo su pestaña y el menú llama solo la del destino. Para Hoy
     * es lo mismo que antes: su función ya contestaba false a todo lo
     * que no fuera TAB_HOY.
     *
     * El aviso a JS sale SIEMPRE, antes que esto: JS repinta encima con
     * su propio contrato y su estado (vista activa, telón) queda igual
     * que si la hubiera abierto él.
     */
    private val abrirSinEsperar = java.util.concurrent.ConcurrentHashMap<String, (Activity) -> Boolean>()

    /**
     * La pantalla de `tab` sabe abrirse sola. `abrir` recibe la pantalla
     * que sale y devuelve true si abrió (o repintó) la suya; false para
     * dejársela a JS. Registrar otra vez la misma pestaña la reemplaza
     * (Capacitor vuelve a cargar los plugins al recrear el puente).
     */
    fun registrarAbrirSinEsperar(tab: String, abrir: (Activity) -> Boolean) {
        abrirSinEsperar[tab] = abrir
    }

    /**
     * LA FICHA DIRECTA (v417). La registra NativeSheetPlugin al cargar;
     * Hoy y Cartera la llaman con fichaDirecta() al tocar un cliente,
     * ANTES de avisar a JS. Devuelve el turno de la ficha que se abrió
     * desde Kotlin (va en el aviso), o null si se deja todo a JS. Por
     * aquí y no directo para que Hoy y Cartera no dependan de la carpeta
     * de la ficha. Ver FichaDirecta.kt.
     */
    @Volatile var abrirFichaDirecta: ((Activity, String) -> Long?)? = null

    /** Nunca lanza: si algo falla, el aviso sale sin turno y JS la abre. */
    fun fichaDirecta(act: Activity, clienteId: String): Long? {
        // v433 · «Vistos hace poco» de Clientes: la ficha se abre por aquí
        // desde Hoy y desde Clientes, la abra Kotlin o JS. Nunca lanza.
        if (Gala.CLIENTES) GalaEstado.anotarReciente(act, clienteId)
        val abrir = abrirFichaDirecta ?: return null
        return try {
            abrir(act, clienteId)
        } catch (err: Throwable) {
            Traza.anota("ShellNav.fichaDirecta", err)
            null
        }
    }

    // ═══ EL MENÚ DEL CLIENTE, NATIVO (v418, ficha) ═══
    //
    // El ⋮ de un cliente en Cartera emitía 'menuCliente' y JS armaba un
    // menú HTML DENTRO del WebView: debajo de Cartera, invisible. Lo
    // registra NativeSheetPlugin (AccionesFicha.menuCliente) y Cartera
    // lo pide antes de emitir; por aquí, igual que la ficha directa, para
    // que Cartera no dependa de la carpeta de la ficha. `verFicha` es lo
    // que hace Cartera al tocar la fila.
    @Volatile var abrirMenuCliente: ((Activity, String, () -> Unit) -> Boolean)? = null

    /** true = se abrió el menú nativo; false = que lo arme JS como antes. Nunca lanza. */
    fun menuCliente(act: Activity, clienteId: String, verFicha: () -> Unit): Boolean {
        val abrir = abrirMenuCliente ?: return false
        return try {
            abrir(act, clienteId, verFicha)
        } catch (err: Throwable) {
            Traza.anota("ShellNav.menuCliente", err)
            false
        }
    }
    // ═══ fin del menú del cliente (v418) ═══

    private var refPorCerrar: java.lang.ref.WeakReference<Activity>? = null
    private var relojDeCierre: Runnable? = null

    // ═══ ¿LA APP ESTÁ EN PRIMER PLANO? (18-sep-2026) ═══
    // Conteo de Activities nuestras arrancadas: onActivityStarted suma,
    // onActivityStopped resta. En 0, ninguna está visible — la app está
    // en segundo plano, sea porque el gestor cambió a otra app o porque
    // WhatsApp tomó el frente. maxOf(0, …) por si algún onStop llega
    // sin su onStart pareja durante el arranque en frío.
    private var actividadesEnPrimerPlano = 0
    private fun appEnPrimerPlano(): Boolean = actividadesEnPrimerPlano > 0

    /**
     * ¿Esta pantalla ya está esperando su turno para cerrarse?
     *
     * Sigue viéndose y sigue respondiendo al tacto —a propósito, es lo
     * que tapa el WebView— pero su menú ya no debe navegar otra vez.
     * Sin esta guardia, un segundo toque en la barra durante esos
     * milisegundos manda a abrir DOS pantallas.
     */
    fun yaSeVa(act: Activity): Boolean = refPorCerrar?.get() === act

    private fun olvidarCierre() {
        val reloj = relojDeCierre
        if (reloj != null) manoPrincipal.removeCallbacks(reloj)
        relojDeCierre = null
        refPorCerrar = null
    }

    private fun cerrarPendiente(motivo: String) {
        val act = refPorCerrar?.get()
        olvidarCierre()
        if (act == null || act.isFinishing || act.isDestroyed) return
        Traza.anota("ShellNav.cierreDiferido", motivo)
        // Se marca el instante: ver huboCierreForzadoReciente() más
        // abajo — sirve para que una hoja no aterrice en MainActivity
        // justo en el hueco de esta transición.
        ultimoCierreMs = System.currentTimeMillis()
        try {
            act.finish()
        } catch (err: Throwable) {
            Traza.anota("ShellNav.cerrarPendiente", err)
        }
    }

    private var ultimoCierreMs: Long = 0

    /**
     * ═══ ¿SE ACABA DE CERRAR ALGO NUESTRO? (17-sep-2026) ═══
     *
     * Reportado en campo, tres veces seguidas con causas distintas cada
     * vez: una ficha termina colgada de MainActivity justo en el hueco
     * de milisegundos entre que el reloj de 1200 ms cierra una pantalla
     * y que el siguiente toque del gestor llega a procesarse. Las dos
     * cosas se disparan casi al mismo tiempo en el hilo principal, y
     * cuál gana la carrera no es determinista.
     *
     * No hay forma de ganar esa carrera con certeza. Pero SÍ se puede
     * reconocer cuándo se perdió: si algo nuestro se cerró hace apenas
     * un instante, aterrizar en MainActivity ahora casi seguro es ese
     * hueco, no una sesión que de verdad nace en el WebView. Mejor
     * rechazar con un mensaje claro que el gestor entiende — "otra vez"
     * cuesta un toque — que colgar la ficha donde no se ve.
     *
     * AMPLIADO (18-sep-2026): "se cerró" ya no significa solo "lo
     * cerramos nosotros con el reloj de 1.2s" — significa CUALQUIER
     * pantalla nuestra que se destruya, onActivityDestroyed abajo lo
     * marca siempre. Hacía falta: una pantalla también puede morir
     * porque Android la mató en segundo plano (típico al volver de
     * WhatsApp), y ese caso deja exactamente el mismo síntoma.
     */
    fun huboCierreForzadoReciente(ventanaMs: Long = 1500): Boolean =
        (System.currentTimeMillis() - ultimoCierreMs) < ventanaMs

    /**
     * ═══ SALIDA 5 — EL DESTINO YA ESTABA ABIERTO DEBAJO ═══
     *
     * La llaman los plugins cuando `yaEstaAbierta()` sale true y la
     * pantalla se REPINTA en sitio en vez de lanzarse. Ahí no hay
     * startActivity, así que no hay onResume, así que la salida 1 nunca
     * dispara y la saliente se quedaba puesta los 1,2 s del reloj.
     *
     * Cuándo pasa de verdad: dos pantallas nuestras vivas a la vez,
     * cosa que ocurre cuando la navegación la inicia el HTML y no el
     * menú. «Ver los vencidos» desde Hoy abre Cartera ENCIMA de Hoy sin
     * cerrarla; al tocar después «Hoy» en la barra, el plugin ve que
     * sigue viva y la repinta. El destino ya está abajo, listo para
     * verse en cuanto la de encima se vaya — así que se va ahora.
     *
     * Un menú que tarda un segundo en responder se siente roto, y este
     * es el único camino donde el cierre diferido lo haría.
     *
     * NO se pone dentro de instalar(): Hoy y Cartera solo lo llaman en
     * su onCreate, nunca al repintar. Habría sido código muerto en el
     * único caso para el que existe.
     *
     * Y es seguro llamarla siempre. En Ajustes→Mensajes el destino es
     * la MISMA Activity, y para cuando esto corre la salida 3 ya
     * canceló el cierre desde pintar() — no queda nada pendiente que
     * cerrar.
     */
    fun destinoRepintadoEnSitio() {
        // v420: el viaje terminó aquí (la pantalla ya vivía y se repintó).
        // Sin esto el reloj se lo cobraba a la siguiente pantalla que se
        // abriera: «ajustes: llegó AjustesPanelSheet en 2359 ms» era un
        // panel abierto después, no un viaje lento.
        val t0 = toqueMenuMs
        if (t0 > 0L) {
            toqueMenuMs = 0L
            val ms = android.os.SystemClock.uptimeMillis() - t0
            if (ms < 15000L) Traza.anota("ShellNav.viaje", toqueMenuTab + ": repintada en sitio en " + ms + " ms")
        }
        if (refPorCerrar?.get() == null) return
        cerrarPendiente("el destino ya estaba abierto y se repintó")
    }

    /** La llama el menú en vez de `finish()`. Ver el bloque de arriba.
     *  `tabPropia` es la pestaña de la saliente: si al vencer el reloj
     *  se queda, el menú tiene que volver a marcarla. */
    fun cerrarCuandoLlegueLaSiguiente(saliente: Activity, tabPropia: String) {
        val previa = refPorCerrar?.get()
        // Dos pantallas esperando turno serían una pila que nadie pidió.
        if (previa != null && previa !== saliente) cerrarPendiente("otra tomó el turno")
        olvidarCierre()
        refPorCerrar = java.lang.ref.WeakReference(saliente)
        val reloj = Runnable {
            // ═══ EL RELOJ NO SABE QUE LA APP SE FUE (18-sep-2026) ═══
            // Reportado en campo, reproducible: cambiar a otra app (o
            // mandar un mensaje, que abre WhatsApp) justo después de
            // armar este reloj, y volver, dejaba la siguiente ficha
            // colgada de MainActivity. La traza de
            // ShellNav.activityVisible.aMainActivity lo confirmó:
            // HoySheet con fin=true, onDestroy todavía sin llegar,
            // justo cuando algo intentó usarla.
            //
            // La causa: postDelayed NO se pausa porque el WebView no
            // se vea — sigue corriendo en segundo plano. "Nadie llegó
            // en 1200 ms" cierra la pantalla creyendo que la
            // navegación se abandonó, pero si la app entera está en
            // segundo plano, nadie PUDO llegar — no es abandono, es
            // que el gestor está en otro lado. Cerrar ahí mismo deja a
            // Hoy a medio morir (fin=true) esperando su turno de
            // verdad, y el primer toque al volver aterriza en ese
            // hueco.
            //
            // La corrección: si no hay ninguna Activity nuestra en
            // primer plano, no se cierra nada todavía. refPorCerrar se
            // queda armado tal cual, y onActivityResumed —arriba, las
            // salidas 1 y 2— lo resuelve solo en cuanto algo nuestro
            // vuelva a arrancar: si es la misma saliente, se cancela;
            // si es otra, se cierra entonces, ya en primer plano de
            // verdad, sin la carrera contra el próximo toque.
            //
            // ═══ Y AUN CON LA APP AL FRENTE, NO SE CIERRA (23-sep-2026) ═══
            // Ver CERRAR_AL_VENCER: matar la saliente a los 1,2 s podía
            // dejar a Hoy fin=true justo cuando el gestor tocaba un
            // cliente. Con el interruptor en true vuelve el camino de
            // antes, intacto.
            if (!appEnPrimerPlano()) {
                Traza.anota("ShellNav.cierreDiferido", "reloj cumplido en segundo plano, se deja pendiente")
            } else if (CERRAR_AL_VENCER) {
                cerrarPendiente("nadie llegó en " + ESPERA_MAX_CIERRE + " ms")
            } else {
                soltarSinCerrar(saliente, tabPropia)
            }
        }
        relojDeCierre = reloj
        manoPrincipal.postDelayed(reloj, ESPERA_MAX_CIERRE)
    }

    /**
     * Vence el reloj con la app al frente y nadie llegó: la saliente se
     * queda. Se suelta el cierre (refPorCerrar y reloj) y se reinstala
     * su menú, que es lo que devuelve la marca a su pestaña — el toque
     * la había movido a la del destino que nunca llegó, y sin esto
     * quedaría resaltada una pestaña que no es la que se ve, y volver a
     * tocarla no haría nada (el menú ignora la pestaña ya marcada).
     *
     * instalar() es idempotente y apaga el oyente antes de mover la
     * selección, así que reinstalar no navega. Va en try/catch: un
     * fallo aquí no puede tumbar una pantalla que estaba bien.
     */
    private fun soltarSinCerrar(saliente: Activity, tabPropia: String) {
        olvidarCierre()
        Traza.anota(
            "ShellNav.cierreDiferido",
            "nadie llegó en " + ESPERA_MAX_CIERRE + " ms: la pantalla se queda, no se cierra"
        )
        if (saliente.isFinishing || saliente.isDestroyed) return
        try {
            instalar(saliente, tabPropia, true)
        } catch (err: Throwable) {
            Traza.anota("ShellNav.soltarSinCerrar", err)
        }
    }

    /**
     * ═══ SALIDA 6 — SE LE SIGUE USANDO, NO SE LE ARRANCA LA PANTALLA (17-sep-2026) ═══
     *
     * Reportado en campo: se tocó una pestaña del menú (arma el cierre
     * diferido de Hoy) pero el destino esperado nunca llegó a
     * confirmarlo — en vez de eso, el gestor abrió una ficha DENTRO de
     * Hoy, que sigue siendo territorio válido: la pantalla nunca dejó
     * de estar en uso. Como abrir una hoja no es un Activity nuevo, no
     * hay onActivityResumed que dispare la salida 2, y a los 1200 ms el
     * reloj la cerró de todos modos — con la ficha recién abierta
     * colgando de ella. Eso es justo cuando aterriza en MainActivity:
     * activityVisible() ya no la cuenta como viva.
     *
     * Las salidas 1-4 asumen que "nadie llegó" significa que la
     * pantalla quedó abandonada. Pero hay una tercera posibilidad que
     * no es ni "llegó otra" ni "no llegó nadie": el gestor se quedó
     * AQUÍ. mostrarClienteEnPrincipal la llama justo después de colgar
     * la ficha con éxito — la evidencia más directa posible de que la
     * pantalla sigue en uso.
     */
    fun avisarEnUso(act: Activity) {
        if (refPorCerrar?.get() === act) {
            Traza.anota("ShellNav.cierreDiferido", "cancelado: se le abrió una hoja, sigue en uso")
            olvidarCierre()
        }
    }


    // ═══════════════════════════════════════════════════════════════
    //
    // El cierre diferido quita el hueco de la navegación por el menú,
    // pero no todos los caminos pasan por ahí: el botón atrás, una
    // pantalla que se abre desde otro sitio, un arranque en frío. En
    // todos ellos el WebView vuelve a quedar al frente con su HTML.
    //
    // Así que el WebView lleva su propio telón: un div opaco del color
    // del fondo que se pone cuando la pantalla de delante NO es la que
    // aloja el puente. El DOM no se toca —sigue vivo, JS sigue
    // calculando—, simplemente no se ve. Que es lo que se pidió.
    //
    // POR QUÉ SE MANDA DESDE AQUÍ y no desde cada pantalla: esto ya
    // escucha el ciclo de vida de la Application, o sea que se entera
    // de CADA Activity que se reanuda —instale menú o no, exista hoy o
    // se escriba mañana. Cartera, por ejemplo, no emite ningún evento
    // de cierre: apoyar el telón en los eventos de cada pantalla lo
    // habría dejado puesto para siempre al salir de ella.
    //
    // Se manda en cada reanudación, no solo cuando cambia: cuesta un
    // JSObject y deja el estado del telón reparándose solo.
    private fun avisarTelon(a: Activity) {
        try {
            ShellPlugin.emitirTelon(!ShellPlugin.esElContenedorDelWebView(a))
        } catch (err: Throwable) {
            Traza.anota("ShellNav.avisarTelon", err)
        }
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * QUIÉN ESTÁ DE VERDAD ENCIMA
     * ═══════════════════════════════════════════════════════════════
     * `refActividadVisible` se asignaba SOLO en instalar(), que corre en
     * onCreate. O sea que no marcaba la pantalla visible: marcaba la
     * última que se creó e instaló el menú. Y hay pantallas que no lo
     * instalan — el panel de Pendientes y la lista de un cliente.
     *
     * De ahí salía el apilado invisible:
     *
     *   1. Se abre Cartera            -> ref = Cartera
     *   2. Se abre Pendientes          -> no instala menú, ref sigue en
     *                                     Cartera
     *   3. Desde Pendientes se toca un cliente
     *   4. actividadDestino() devuelve CARTERA, que está DEBAJO
     *   5. La ficha aparece sobre Cartera: invisible, tapada
     *
     * Y cada toque apilaba otra ficha invisible. "Ya no abre" era eso —
     * sí abría, detrás. Los "atrás" de más eran ir descartándolas.
     *
     * Se resuelve escuchando el ciclo de vida de la Application: Android
     * avisa de CADA Activity que se reanuda, instale menú o no, exista
     * hoy o se escriba mañana. Una sola suscripción, sin tocar las ocho
     * pantallas y sin que la siguiente pueda olvidarse.
     */
    /**
     * ═══════════════════════════════════════════════════════════════
     * UNA HOJA A LA VEZ
     * ═══════════════════════════════════════════════════════════════
     * `show()` con una etiqueta que ya existe NO reemplaza la hoja
     * anterior: añade otra. Y como son diálogos, la vieja se queda
     * debajo, invisible, ocupando un sitio en la pila.
     *
     * Las nueve Activities del proyecto tienen su guardia
     * —`yaEstaAbierta()`— desde hace tiempo. Las hojas nunca la
     * tuvieron, y son siete: ficha de cliente, nuevo, editar, opciones
     * de mensaje, login y los dos selectores de fecha.
     *
     * Ahí estaba lo que quedaba del apilado invisible. Tocar dos veces
     * un cliente, o abrir opciones y volver a abrirlas, dejaba una hoja
     * muerta detrás. Con varias encima, había que dar atrás una vez por
     * cada una.
     *
     * Se descarta la anterior ANTES de poner la nueva. Las dos
     * operaciones son transacciones del FragmentManager y se ejecutan en
     * orden, así que no se pisan.
     *
     * `dismissAllowingStateLoss` y no `dismiss`: si la Activity ya
     * guardó su estado —pasa al girar el teléfono o al volver de
     * segundo plano— `dismiss` lanza excepción y tumba la app. Aquí solo
     * se está quitando algo que ya no se ve; perder ese estado no cuesta
     * nada.
     */
    /** Cuándo se lanzó por última vez cada pantalla. Ver puedeLanzar(). */
    // Concurrente y no HashMap: lo tocaban las Activities desde el hilo
    // principal y los plugins desde el de Capacitor. Un HashMap normal
    // escrito desde dos hilos no solo pierde una entrada — puede quedarse
    // dando vueltas dentro de get() al redimensionar. Ahora que los
    // plugins se reponen ya no debería pasar, pero esta garantía no
    // depende de que nadie olvide reponerse mañana.
    private val ultimoLanzamiento = java.util.concurrent.ConcurrentHashMap<String, Long>()

    /**
     * ═══════════════════════════════════════════════════════════════
     * LA CARRERA DEL DOBLE TOQUE
     * ═══════════════════════════════════════════════════════════════
     * `yaEstaAbierta()` lee `instanciaAbierta`, que se asigna en
     * onCreate. Entre `startActivity()` y ese onCreate pasan cientos de
     * milisegundos, y en esa ventana el guardia sigue diciendo que no
     * hay ninguna:
     *
     *     toque 1 -> yaEstaAbierta() = false -> startActivity
     *     toque 2 -> yaEstaAbierta() = false TODAVÍA -> startActivity
     *
     * Dos Activities, y el guardia sin ver nada raro. Basta con tocar
     * dos veces seguidas —cosa normal caminando, con una mano— o con
     * que JS llame dos veces en el mismo repintado: showView('dashboard')
     * y showView('clientes') acaban las dos en abrirCartera.
     *
     * Esto cierra esa ventana: la misma pantalla no se lanza dos veces
     * en menos de 800ms. Es más que el tiempo de arranque de una
     * Activity y menos que cualquier intención real de reabrir algo.
     */
    /**
     * ═══════════════════════════════════════════════════════════════
     * TODO LO QUE TOQUE PANTALLA PASA POR AQUÍ
     * ═══════════════════════════════════════════════════════════════
     *
     * MEDIDO, NO SUPUESTO. La traza del teléfono lo dijo con nombre y
     * apellido: `NativeSheet.hilo — CapacitorPlugins ×15`. Un método de
     * plugin de Capacitor NO llega en el hilo principal; la entrada
     * desde JS es un @JavascriptInterface, que el WebView invoca en un
     * hilo suyo, y Capacitor lo reenvía a su propio HandlerThread.
     *
     * QUÉ SE ROMPÍA CON ESO:
     *
     *   · `executePendingTransactions()` LANZA fuera del principal.
     *     Iba en un catch que solo anota, así que la cola de fragmentos
     *     no se vaciaba nunca y la defensa por etiqueta de
     *     mostrarUnaSola quedaba ciega. De ahí la ficha duplicada.
     *
     *   · `yaEstaAbierta()` lee un estático que se escribe en onCreate
     *     y onDestroy, o sea EN EL PRINCIPAL. Leerlo desde otro hilo
     *     sin sincronizar puede devolver un valor viejo: con un
     *     "sigue abierta" caducado la pantalla no se lanza y la
     *     llamada dice que sí — el clásico "toco y no pasa nada".
     *
     *   · `datosPendientes` se escribe aquí y se lee en onCreate, en el
     *     principal. Es el buzón por el que viajan los 400 clientes que
     *     no caben en un Intent. Un null visto tarde es la pantalla en
     *     blanco que ya se reportó.
     *
     * Reponerse cuesta un salto de mensaje. Si ya venimos en el
     * principal se ejecuta en línea y no cuesta nada: nunca es peor.
     *
     * Está en ShellNav porque los ocho plugins ya dependen de él, así
     * que no añade préstamos nuevos entre carpetas.
     */
    fun enPrincipal(bloque: () -> Unit) {
        if (android.os.Looper.myLooper() == android.os.Looper.getMainLooper()) {
            bloque()
        } else {
            // Se anota una vez por hilo distinto (Traza cuenta, no
            // acumula). Es la prueba, leíble desde Ajustes, de en qué
            // hilo entrega Capacitor de verdad.
            Traza.anota("hilo.plugin", Thread.currentThread().name)
            android.os.Handler(android.os.Looper.getMainLooper()).post { bloque() }
        }
    }

    fun puedeLanzar(clase: String): Boolean {
        val ahora = android.os.SystemClock.elapsedRealtime()
        val antes = ultimoLanzamiento[clase] ?: 0L
        if (ahora - antes < 800L) return false
        ultimoLanzamiento[clase] = ahora
        return true
    }

    /** Pantallas nuestras que están vivas ahora mismo. */
    private val pantallasVivas =
        java.util.Collections.synchronizedList(
            mutableListOf<java.lang.ref.WeakReference<Activity>>()
        )

    /**
     * ¿Esta Activity es la que el gestor está viendo?
     *
     * Sirve para decidir si el MainActivity vale como respaldo al colgar
     * una hoja. Si hay OTRA pantalla nuestra viva, la de abajo NO puede
     * recibir hojas: quedarían invisibles detrás de ella, que es
     * exactamente cómo se acumulaban las fichas.
     */
    fun esLaDeArriba(act: Activity): Boolean {
        val marcada = refActividadVisible?.get()
        if (marcada != null) return marcada === act
        // Nadie marcado todavía: solo vale si no hay otra pantalla viva.
        synchronized(pantallasVivas) {
            for (ref in pantallasVivas) {
                val a = ref.get() ?: continue
                if (a !== act && !a.isFinishing && !a.isDestroyed) return false
            }
        }
        return true
    }

    /**
     * Dónde se mostró por última vez cada hoja.
     *
     * Referencia DÉBIL: si esa Activity se destruye, esto no la retiene.
     */
    // ═══ TODOS, NO EL ÚLTIMO ═══
    //
    // Era una sola referencia por etiqueta. Pero la ficha se abre desde
    // MainActivity, desde Cartera y desde Hoy, y CADA Activity tiene su
    // propio FragmentManager: son tres fragmentos distintos con la misma
    // etiqueta. Recordando solo el último, el primero no se miraba nunca
    // y se quedaba vivo debajo.
    //
    // Síntoma en la calle: la misma ficha abierta hasta tres veces, una
    // por pantalla, que van apareciendo al ir hacia atrás.
    //
    // Referencias DÉBILES: si esas Activities mueren, esto no las retiene.
    private val gestoresPorEtiqueta =
        HashMap<String, MutableList<java.lang.ref.WeakReference<androidx.fragment.app.FragmentManager>>>()

    /** Los FragmentManager vivos donde se mostró esta etiqueta. */
    private fun gestoresDe(etiqueta: String): List<androidx.fragment.app.FragmentManager> {
        val lista = gestoresPorEtiqueta[etiqueta] ?: return emptyList()
        lista.removeAll { it.get() == null }
        return lista.mapNotNull { it.get() }.filter { !it.isDestroyed }
    }

    private fun recordarGestor(etiqueta: String, fm: androidx.fragment.app.FragmentManager) {
        val lista = gestoresPorEtiqueta.getOrPut(etiqueta) { mutableListOf() }
        lista.removeAll { it.get() == null || it.get() === fm }
        lista.add(java.lang.ref.WeakReference(fm))
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * LA ÚLTIMA HOJA MANDADA A MOSTRAR, AUNQUE AÚN NO SE HAYA AÑADIDO
     * ═══════════════════════════════════════════════════════════════
     * Toda la defensa de mostrarUnaSola se apoyaba en
     * findFragmentByTag(). Y esa función NO ve una hoja que todavía
     * está en la cola: show() no añade nada, encola un commit().
     *
     * La referencia al objeto sí sirve siempre. ft.add() le asigna su
     * FragmentManager a la hoja en el mismo instante, de forma
     * síncrona, así que dismissAllowingStateLoss() funciona incluso
     * sobre una hoja que aún no ha llegado a existir en pantalla.
     *
     * Débil a propósito: esto no retiene una hoja muerta.
     */
    private val ultimaHojaPorEtiqueta =
        HashMap<String, java.lang.ref.WeakReference<androidx.fragment.app.DialogFragment>>()

    private fun ultimaHoja(etiqueta: String): androidx.fragment.app.DialogFragment? =
        ultimaHojaPorEtiqueta[etiqueta]?.get()

    private fun recordarHoja(etiqueta: String, hoja: androidx.fragment.app.DialogFragment) {
        ultimaHojaPorEtiqueta[etiqueta] = java.lang.ref.WeakReference(hoja)
    }

    /**
     * Ejecuta AHORA lo que ese gestor de fragmentos tenga encolado.
     *
     * Lanza si ya hay una transacción en curso y lanza si se llama
     * fuera del hilo principal. En los dos casos se sigue igual —era lo
     * que se hacía antes— pero queda anotado, que es la diferencia
     * entre depurar esto en una tarde o en cinco entregas.
     */
    private fun vaciarCola(fm: androidx.fragment.app.FragmentManager) {
        if (fm.isDestroyed) return
        try { fm.executePendingTransactions() }
        catch (err: Throwable) { Traza.anota("ShellNav.vaciarCola", err) }
    }

    /**
     * Devuelve si la hoja SE MOSTRÓ DE VERDAD.
     *
     * Antes esto era `Unit` y salía por un `return` mudo cuando el
     * gestor de fragmentos ya había guardado su estado — cosa que pasa
     * cada vez que la app vuelve de segundo plano, o sea cada vez que
     * se vuelve de WhatsApp. El llamador seguía adelante y hacía
     * `call.resolve()`, así que JS creía que la hoja estaba abierta y
     * no decía nada.
     *
     * Para el gestor eso es "toco el cliente y no pasa nada": ni ficha,
     * ni error, ni pista. Ahora quien llama se entera y puede decirlo o
     * reintentar.
     */
    fun mostrarUnaSola(
        fm: androidx.fragment.app.FragmentManager,
        etiqueta: String,
        hoja: androidx.fragment.app.DialogFragment,
    ): Boolean {
        if (fm.isStateSaved || fm.isDestroyed) return false

        // ═══════════════════════════════════════════════════════════
        // POR QUÉ SALÍAN DOS FICHAS IGUALES, UNA DETRÁS DE LA OTRA
        // ═══════════════════════════════════════════════════════════
        //
        // show() NO añade nada: encola un commit(). Hasta que el hilo
        // principal ejecuta esa transacción, findFragmentByTag()
        // devuelve null — y findFragmentByTag era la ÚNICA forma que
        // tenía esta función de saber que ya había una hoja abierta.
        //
        // O sea que toda la defensa de aquí era ciega justo durante el
        // rato en que hace falta. Dos aperturas seguidas —un doble
        // toque, o el mismo toque llegando por dos caminos— caían las
        // dos en ese hueco: ninguna veía a la otra, las dos llamaban a
        // show(), y salían DOS BottomSheetDialog con la misma etiqueta,
        // uno encima del otro. Es exactamente la foto de la ficha
        // duplicada.
        //
        // Ni siquiera hace falta que corran en paralelo: basta con que
        // las dos llamadas lleguen a la cola de mensajes antes de que
        // corra el commit de la primera, que es lo normal.
        //
        // Se cierra por los dos lados:
        //   1. Vaciar la cola ANTES de mirar (esta función se apoyaba
        //      en un vaciado que solo ocurría DESPUÉS de encontrar algo
        //      — y no encontraba nada, así que nunca vaciaba).
        //   2. Guardar la referencia a la hoja anterior, que sirve
        //      aunque su transacción no haya corrido.
        //   3. showNow() al final: ejecuta la transacción en el acto,
        //      así que la nueva hoja queda registrada ANTES de volver y
        //      la siguiente llamada sí la ve.
        //
        // Los tres exigen el hilo principal — ver la nota de
        // enPrincipal() en NativeSheetPlugin.kt.

        vaciarCola(fm)

        // ═══ SE DESCARTA LA ANTERIOR ESTÉ DONDE ESTÉ ═══
        //
        // Cada Activity tiene su propio FragmentManager, así que una
        // ficha abierta sobre otra pantalla quedaba intacta.
        //
        // Y fuera la guarda de isStateSaved que había aquí: en cuanto
        // una Activity pasa a segundo plano su FragmentManager guarda
        // estado, así que la condición fallaba y esa hoja NO se
        // descartaba. Abres la ficha en Cartera, vas a Hoy, abres otra:
        // la de Cartera se queda. La función que se llama es
        // dismissAllowingStateLoss(), hecha EXACTAMENTE para funcionar
        // con el estado ya guardado.
        for (previo in gestoresDe(etiqueta)) {
            if (previo === fm) continue
            vaciarCola(previo)
            // Nombrada y no encadenada: una línea que empieza con "("
            // detrás de una llamada se puede leer como invocarla.
            val vieja = previo.findFragmentByTag(etiqueta) as? androidx.fragment.app.DialogFragment
            if (vieja != null && vieja.isAdded) {
                try { vieja.dismissAllowingStateLoss() } catch (err: Throwable) { Traza.anota("ShellNav.mostrarUnaSola", err) }
            }
            vaciarCola(previo)
        }

        // La anterior POR REFERENCIA, no por etiqueta: es la única que
        // caza una hoja mandada a mostrar hace un instante y todavía en
        // la cola. dismissAllowingStateLoss() sobre una hoja ya
        // descartada no hace nada (mDismissed la corta), así que esto
        // es seguro llamarlo siempre.
        val anterior = ultimaHoja(etiqueta)
        if (anterior != null && anterior !== hoja) {
            try { anterior.dismissAllowingStateLoss() } catch (err: Throwable) { Traza.anota("ShellNav.mostrarUnaSola.ref", err) }
        }

        val previa = fm.findFragmentByTag(etiqueta) as? androidx.fragment.app.DialogFragment
        if (previa != null && previa.isAdded) {
            try { previa.dismissAllowingStateLoss() } catch (err: Throwable) { Traza.anota("ShellNav.mostrarUnaSola", err) }
        }

        // dismiss() tampoco quita nada todavía: encola. Se vacía para
        // que la etiqueta quede libre AHORA y no en el siguiente ciclo,
        // que es cuando show() reventaría con "Fragment already added".
        if (fm.findFragmentByTag(etiqueta) != null) vaciarCola(fm)

        return try {
            if (fm.findFragmentByTag(etiqueta) != null) return false
            // showNow() en vez de show(): ejecuta la transacción en el
            // acto en vez de encolarla. Es lo que cierra la ventana por
            // la que entraban las hojas dobles.
            //
            // Puede lanzar si se llama desde dentro de otra transacción
            // o fuera del hilo principal. En ese caso se cae a show(),
            // que es literalmente lo que había antes: peor, pero no
            // peor que ayer.
            try {
                hoja.showNow(fm, etiqueta)
            } catch (err: Throwable) {
                Traza.anota("ShellNav.mostrarUnaSola.showNow", err)
                hoja.show(fm, etiqueta)
            }
            recordarGestor(etiqueta, fm)
            recordarHoja(etiqueta, hoja)
            true
        } catch (err: Throwable) {
            Traza.anota("ShellNav.mostrarUnaSola.show", err)
            false
        }
    }

    /**
     * Descarta una hoja esté donde esté.
     *
     * mostrarUnaSola ya recuerda en qué FragmentManager se mostró cada
     * etiqueta, justo porque las fichas se abren desde cualquier
     * pantalla y activityVisible() puede devolver null en el hueco
     * entre una Activity y la siguiente.
     *
     * Pero al CERRAR nadie usaba ese dato: cerrarCliente buscaba el
     * fragmento solo en actividadDestino(), y si la ficha se había
     * mostrado sobre Cartera o sobre Hoy, no la encontraba y la dejaba
     * viva. Desde fuera: la ficha se queda pegada al fondo y hay que
     * cerrar la app entera.
     *
     * ═══ Y gestoresDe() PODÍA NO ALCANZAR (17-sep-2026) ═══
     * Reportado otra vez, con las tres defensas de aquí ya puestas: la
     * ficha seguía quedándose pegada, sin verse, bloqueando hasta que se
     * daba atrás a todo y se cerraba a mano.
     *
     * Las dos primeras defensas —por referencia (`ultimaHoja`) y por los
     * FragmentManager que `recordarGestor` fue anotando— dependen de que
     * ALGUIEN haya anotado bien el sitio en el momento de mostrarla. Si
     * por lo que sea esa anotación no cuadra con la Activity real donde
     * quedó la hoja —dos aperturas casi seguidas, un `actividadDestino()`
     * que resolvió distinto al mostrar y al cerrar—, las dos fallan
     * calladas y esta función devuelve `false` sin haber mirado en el
     * único sitio que de verdad importa: las pantallas que SIGUEN VIVAS
     * ahora mismo.
     *
     * TERCERA RED: se barren TODAS —`pantallasVivas` ya las trae, es la
     * misma lista que usa esLaDeArriba()— sin depender de que quedara
     * anotado nada de antes. Es más barato de lo que sueña: nunca hay
     * más de un puñado de Activities nuestras vivas a la vez.
     *
     * @return true si encontró y descartó alguna.
     */
    fun descartarHoja(etiqueta: String, fmActual: androidx.fragment.app.FragmentManager?): Boolean {
        var cerrada = false

        // Primero por REFERENCIA. Si la hoja se mandó a mostrar hace un
        // instante y su transacción sigue en la cola, no está registrada
        // con su etiqueta en ningún sitio y el barrido de abajo no la
        // encuentra: se quedaba abierta detrás de todo justo después de
        // pedir cerrarla.
        val pendiente = ultimaHoja(etiqueta)
        if (pendiente != null) {
            try {
                pendiente.dismissAllowingStateLoss()
                cerrada = true
            } catch (err: Throwable) { Traza.anota("ShellNav.descartarHoja.ref", err) }
        }
        ultimaHojaPorEtiqueta.remove(etiqueta)

        val fragmentManagers = ArrayList<androidx.fragment.app.FragmentManager>()
        fmActual?.let { fragmentManagers.add(it) }
        fragmentManagers.addAll(gestoresDe(etiqueta))
        // TERCERA RED — ver el comentario largo de arriba. Se añaden al
        // final, después de las dos que ya sabían dónde buscar: si esas
        // dos ya la encontraron, esto solo repite el mismo hallazgo.
        synchronized(pantallasVivas) {
            for (ref in pantallasVivas) {
                val a = ref.get() ?: continue
                if (a.isFinishing || a.isDestroyed) continue
                (a as? androidx.fragment.app.FragmentActivity)?.let { fragmentManagers.add(it.supportFragmentManager) }
            }
        }

        for (fm in fragmentManagers.distinct()) {
            if (fm.isDestroyed) continue
            (fm.findFragmentByTag(etiqueta) as? androidx.fragment.app.DialogFragment)?.let { hoja ->
                try {
                    hoja.dismissAllowingStateLoss()
                    // Mismo motivo que en mostrarUnaSola: dismiss solo
                    // ENCOLA. Sin vaciar aquí, esta función decía "ya la
                    // cerré" con el fragmento todavía registrado, y quien
                    // intentara abrir enseguida chocaba con la etiqueta
                    // ocupada.
                    try { fm.executePendingTransactions() } catch (e2: Throwable) { Traza.anota("ShellNav.descartarHoja.cola", e2) }
                    cerrada = true
                } catch (err: Throwable) {
                    Traza.anota("ShellNav.descartarHoja", err)
                }
            }
        }
        if (cerrada) gestoresPorEtiqueta.remove(etiqueta)
        else Traza.anota("ShellNav.descartarHoja.nada", "$etiqueta — ${fragmentManagers.size} FragmentManager revisados, ninguno la tenía")
        return cerrada
    }

    // ═══════════════════════════════════════════════════════════════
    // EL WEBVIEW DEL PUENTE
    // ═══════════════════════════════════════════════════════════════
    //
    // Mensaje, Cartera, Hoy y Ajustes son Activities SEPARADAS de la que
    // aloja el WebView. Cuando una de ellas está encima, Capacitor llama
    // a webView.onPause() — y eso SUSPENDE la ejecución de JavaScript.
    //
    // Toda la lógica de esta app vive en JS: generar el mensaje, leer la
    // cartera, cobrar, escanear. Con el WebView dormido, nada de eso
    // corre. Y no falla: se ENCOLA. Por eso la pantalla se quedaba en
    // "Generando…" para siempre, y por eso empezaba a funcionar justo
    // después de cerrar ventanas y volver — al volver, el WebView
    // despierta y ejecuta de golpe todo lo que quedó esperando.
    //
    // Se guarda con referencia débil: si el proceso recicla el WebView,
    // esto no lo retiene.
    private var refWebView: java.lang.ref.WeakReference<android.webkit.WebView>? = null

    /** Lo registra cualquier plugin en su load(). Basta con uno. */
    fun registrarWebView(wv: android.webkit.WebView?) {
        if (wv != null) refWebView = java.lang.ref.WeakReference(wv)
    }

    /**
     * Despierta el WebView. Se llama cada vez que una pantalla nativa
     * pasa al frente, porque es justo cuando Capacitor acaba de dormirlo.
     *
     * Llamar de más no cuesta: si ya estaba despierto, no hacen nada.
     */
    fun despertarWebView() {
        val wv = refWebView?.get() ?: return
        try {
            wv.onResume()
            wv.resumeTimers()
        } catch (err: Throwable) {
            Traza.anota("ShellNav.despertarWebView", err)
        }
    }

    fun seguirActividades(activity: Activity) {
        if (siguiendo) return
        val app = activity.application ?: return
        siguiendo = true
        app.registerActivityLifecycleCallbacks(
            object : android.app.Application.ActivityLifecycleCallbacks {
                override fun onActivityResumed(a: Activity) {
                    // Capacitor acaba de dormir el WebView al ceder el
                    // frente a esta pantalla. Se despierta ahora, no
                    // cuando alguien note que nada responde.
                    despertarWebView()
                    refActividadVisible = java.lang.ref.WeakReference(a)

                    // Reloj del viaje: la primera pantalla que se reanuda
                    // tras un toque en la barra, y que no es la que se iba,
                    // es el destino. Más de 15 s ya no es este viaje.
                    val t0 = toqueMenuMs
                    if (t0 > 0L && refPorCerrar?.get() !== a) {
                        toqueMenuMs = 0L
                        val ms = android.os.SystemClock.uptimeMillis() - t0
                        if (ms < 15000L) {
                            Traza.anota(
                                "ShellNav.viaje",
                                toqueMenuTab + ": llegó " + a.javaClass.simpleName + " en " + ms + " ms"
                            )
                        }
                    }

                    // Salidas 1 y 2 del cierre diferido. Ver el bloque
                    // CERRAR LA QUE SALE, arriba.
                    val pendiente = refPorCerrar?.get()
                    if (pendiente != null) {
                        if (pendiente === a) olvidarCierre()
                        else cerrarPendiente("ya hay otra encima")
                    }

                    avisarTelon(a)
                }

                override fun onActivityDestroyed(a: Activity) {
                    synchronized(pantallasVivas) {
                        pantallasVivas.removeAll { it.get() == null || it.get() === a }
                    }
                    // ═══ AMPLIADO (18-sep-2026) ═══
                    // Antes esto solo se marcaba dentro de cerrarPendiente()
                    // — el cierre forzado por NUESTRO propio reloj de
                    // 1.2s. Pero una pantalla nativa también puede morir
                    // por fuera de ese mecanismo: Android la recrea "en
                    // segundo plano" (ver el comentario de
                    // HoySheet.onCreate sobre savedInstanceState) y en
                    // equipos que matan procesos en segundo plano de forma
                    // agresiva puede llegar a destruirla del todo mientras
                    // el gestor estaba fuera — reportado en campo, justo
                    // al volver de WhatsApp de mandar un mensaje. El
                    // síntoma es idéntico: la siguiente ficha aterriza en
                    // MainActivity, invisible. Así que la señal tiene que
                    // ser la misma — cualquier pantalla nuestra que muera
                    // cuenta, no solo la que cerramos nosotros a propósito.
                    if (!ShellPlugin.esElContenedorDelWebView(a)) {
                        ultimoCierreMs = System.currentTimeMillis()
                    }
                    // Se fue por su cuenta: ya no hay nada que cerrar, y
                    // dejar el reloj armado sería tener apuntada una
                    // pantalla muerta durante segundo y medio.
                    if (refPorCerrar?.get() === a) olvidarCierre()
                    // Si la que muere era la marcada, se suelta: dejar
                    // apuntando a una pantalla destruida haría que
                    // activityVisible() devolviera null y todo cayera al
                    // MainActivity, que es el mismo problema al revés.
                    if (refActividadVisible?.get() === a) refActividadVisible = null
                }

                override fun onActivityCreated(a: Activity, b: android.os.Bundle?) {}
                override fun onActivityStarted(a: Activity) {
                    // Se anota como viva: así se puede saber si el
                    // MainActivity está tapado por alguna pantalla.
                    synchronized(pantallasVivas) {
                        pantallasVivas.removeAll { it.get() == null || it.get() === a }
                        pantallasVivas.add(java.lang.ref.WeakReference(a))
                    }
                    actividadesEnPrimerPlano++
                }
                override fun onActivityPaused(a: Activity) {}
                override fun onActivityStopped(a: Activity) {
                    actividadesEnPrimerPlano = maxOf(0, actividadesEnPrimerPlano - 1)
                }
                override fun onActivitySaveInstanceState(a: Activity, o: android.os.Bundle) {}
            }
        )
    }

    private fun idDeTab(tab: String): Int = when (tab) {
        TAB_CARTERA -> R.id.shTabCartera
        TAB_MENSAJES -> R.id.shTabMensajes
        TAB_AJUSTES -> R.id.shTabAjustes
        else -> R.id.shTabHoy
    }

    /** El rótulo de la pestaña, como en res/menu/sh_nav.xml. */
    private fun nombreDeTab(tab: String): String = when (tab) {
        // v433: con la barra Gala, «Clientes» (lo que dice la pantalla).
        TAB_CARTERA -> if (Gala.BARRA) GalaBarra.rotuloCartera() else "Cartera"
        TAB_MENSAJES -> "Mensajes"
        // v436: con Mensajes y Herramientas en Gala, «Herramientas».
        TAB_AJUSTES -> if (Gala.BARRA) GalaBarra.rotuloAjustes() else "Ajustes"
        else -> "Hoy"
    }

    private fun tabDeId(id: Int): String = when (id) {
        R.id.shTabCartera -> TAB_CARTERA
        R.id.shTabMensajes -> TAB_MENSAJES
        R.id.shTabAjustes -> TAB_AJUSTES
        else -> TAB_HOY
    }

    /**
     * Engancha el menú de una pantalla.
     *
     * @param activity la pantalla que lo aloja.
     * @param tabPropia qué pestaña representa esta pantalla. Al tocar
     *        esa misma pestaña no pasa nada — ya estás ahí.
     * @param cerrarAlNavegar true en las Activities secundarias (Hoy,
     *        Cartera): se cierran solas antes de avisar, para no
     *        apilar pantallas. false en el contenedor del WebView, que
     *        es la pantalla base y nunca se cierra.
     */
    fun instalar(activity: Activity, tabPropia: String, cerrarAlNavegar: Boolean) {
        // Se engancha el seguimiento antes que nada: aunque esta pantalla
        // no tuviera menú y saliera por el return de abajo, a partir de
        // aquí Android ya avisa de cada Activity que se reanuda.
        seguirActividades(activity)

        // Salida 3 del cierre diferido: esta pantalla se está pintando
        // como la actual, así que resultó ser el destino. Pasa cada vez
        // que se va de Ajustes a Mensajes —misma Activity, otra
        // pestaña—, donde el plugin repinta en sitio y NO lanza nada:
        // sin esto, el reloj la apagaría 1,2 s después de llegar.
        //
        // Va antes del findViewById a propósito: si algún día una
        // pantalla sin menú llamara a instalar(), el `return` de abajo
        // no debe dejarla condenada.
        // Salida 3 del cierre diferido: esta pantalla se está pintando
        // como la actual, así que resultó ser el destino. Pasa cada vez
        // que se va de Ajustes a Mensajes —misma Activity, otra
        // pestaña—, donde el plugin repinta en sitio y NO lanza nada:
        // sin esto, el reloj la apagaría 1,2 s después de llegar.
        if (yaSeVa(activity)) olvidarCierre()

        val nav = activity.findViewById<View>(R.id.shellNav) as? BottomNavigationView ?: return

        // v433 · Gala: la misma barra, vestida de píldora de vidrio (ver
        // GalaBarra). Idempotente; con Gala.BARRA en false, la de la v432.
        if (Gala.BARRA) GalaBarra.vestir(nav)

        // Mientras una pantalla espera su turno para cerrarse, la que
        // de verdad se ve es ELLA — no se cerró todavía. Y a esta
        // función la llama también el MainActivity en cada showView
        // (marcarPestana). Dejarle reclamar la visibilidad en ese
        // hueco mandaría cualquier hoja a una pantalla tapada, que es
        // el fallo de "ver ficha no responde" otra vez.
        val esperandoTurno = refPorCerrar?.get()
        if (esperandoTurno == null || esperandoTurno === activity) {
            refActividadVisible = java.lang.ref.WeakReference(activity)
        }

        // La campana de pendientes se cuelga aquí y no en cada pantalla:
        // esta función ya la llaman las seis Activities del shell, así
        // que es UNA edición en vez de seis — y ninguna pantalla nueva
        // se puede olvidar de ella. Si tiene menú, tiene campana.
        //
        // instalar() de CampanaNav es idempotente, lo cual importa
        // porque esta función se llama muchas veces sobre la misma
        // Activity (cada showView del HTML reinstala el menú).
        CampanaNav.instalar(activity)

        // CORREGIDO — rebote real en campo ("selecciono cartera, luego
        // nuevo y se regresa a cartera"). instalar() se llama muchas
        // veces sobre el MISMO menú (cada showView() del HTML lo
        // reinstala para marcar la pestaña correcta). En la segunda
        // llamada en adelante, el listener de la llamada ANTERIOR seguía
        // enganchado cuando se movía la selección — y mover la selección
        // por código dispara el listener igual que un dedo. Ese listener
        // viejo veía "destino distinto al mío", emitía navegar, JS
        // navegaba, showView reinstalaba, se volvía a mover la selección,
        // y otra vez. El menú se navegaba solo.
        //
        // Se apaga ANTES de tocar la selección y se vuelve a enganchar
        // después. Así mover la pestaña por código nunca se confunde con
        // un toque del gestor.
        nav.setOnItemSelectedListener(null)
        nav.setOnItemReselectedListener(null)

        tabActual = tabPropia
        val idPropio = idDeTab(tabPropia)
        if (nav.selectedItemId != idPropio) nav.selectedItemId = idPropio

        nav.setOnItemSelectedListener { item ->
            val destino = tabDeId(item.itemId)

            // Ya no hay ninguna pestaña que necesite trato especial.
            // La excepción anterior existía porque "Nuevo" era una
            // acción metida en una barra de destinos, y había que
            // devolver false para que el menú no la marcara. Nuevo
            // cliente pasó a ser el botón flotante de Hoy y Cartera,
            // así que los cinco elementos de la barra son ahora lo
            // mismo: lugares.

            if (destino == tabPropia) return@setOnItemSelectedListener true

            // Esta pantalla ya está esperando su turno para cerrarse.
            // Sigue viéndose —es lo que tapa el WebView— pero ya no
            // manda: un segundo toque aquí abriría DOS pantallas.
            if (yaSeVa(activity)) return@setOnItemSelectedListener false

            tabActual = destino
            // ═══ DESPERTAR ANTES DE HABLARLE (v411) ═══
            // El WebView se despertaba solo en onActivityResumed. Pero al
            // abrir una pantalla nativa Android reanuda la nueva ANTES de
            // detener MainActivity: si Capacitor o Chromium duermen el
            // WebView en ese onStop, se queda dormido justo cuando el
            // gestor toca la barra, y el evento espera. Llamarlo de más
            // no cuesta nada (ver despertarWebView).
            despertarWebView()
            toqueMenuMs = android.os.SystemClock.uptimeMillis()
            toqueMenuTab = destino
            // v420 · SIN WEBVIEW NADIE OYE «navegar». En la v419 el aviso
            // salía igual y cada toque de la barra enseñaba «No se pudo
            // cambiar de pantalla… Ciérrala y vuelve a abrirla» aunque la
            // pantalla sí abría (la abre el atajo de abajo).
            val sinJs = ArranqueNativo.sinJs()
            if (!sinJs) ShellPlugin.emitirNavegar(destino)
            // NO `activity.finish()`. Ver el bloque CERRAR LA QUE SALE,
            // arriba: cerrarla aquí es lo que dejaba asomar el HTML.
            if (cerrarAlNavegar) cerrarCuandoLlegueLaSiguiente(activity, tabPropia)
            // v413: DESPUÉS de armar el cierre, no antes — si el destino
            // ya estaba vivo y se repinta en sitio, esa salida cierra la
            // pendiente, y tiene que haber una pendiente que cerrar.
            val atajo = abrirSinEsperar[destino]
            var abrio = false
            if (atajo != null) {
                try {
                    abrio = atajo(activity)
                } catch (err: Throwable) {
                    Traza.anota("ShellNav.abrirSinEsperar", err)
                }
            }
            // Sin WebView el atajo es el único camino: si no abrió, la que
            // sale se queda (sin cierre pendiente), la barra no se mueve y
            // se dice. El motivo lo anota cada pantalla en la traza.
            if (sinJs && !abrio) {
                if (yaSeVa(activity)) olvidarCierre()
                tabActual = tabPropia
                toqueMenuMs = 0L
                Traza.avisa("navegar", "No se pudo abrir " + nombreDeTab(destino) + ". " +
                    (if (atajo == null) "Esa pantalla todavía no sabe abrirse sin el WebView."
                    else "El motivo quedó en la traza (Ajustes → Permisos)."))
                return@setOnItemSelectedListener false
            }
            true
        }

        // Volver a tocar la pestaña en la que ya estás no debe
        // recargar la pantalla. En una app de campo eso solo sirve
        // para perder el lugar donde ibas leyendo.
        nav.setOnItemReselectedListener { }
    }
}
