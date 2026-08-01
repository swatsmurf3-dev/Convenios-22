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
 */
object ShellNav {

    const val TAB_HOY = "hoy"
    const val TAB_CARTERA = "cartera"
    const val TAB_NUEVO = "nuevo"
    const val TAB_AGENDA = "agenda"
    const val TAB_AJUSTES = "ajustes"

    /** Última pestaña marcada. Sirve para que al abrir otra pantalla
     *  el menú ya llegue con la pestaña correcta encendida. */
    private var tabActual = TAB_HOY

    fun tabActual(): String = tabActual

    private fun idDeTab(tab: String): Int = when (tab) {
        TAB_CARTERA -> R.id.shTabCartera
        TAB_NUEVO -> R.id.shTabNuevo
        TAB_AGENDA -> R.id.shTabAgenda
        TAB_AJUSTES -> R.id.shTabAjustes
        else -> R.id.shTabHoy
    }

    private fun tabDeId(id: Int): String = when (id) {
        R.id.shTabCartera -> TAB_CARTERA
        R.id.shTabNuevo -> TAB_NUEVO
        R.id.shTabAgenda -> TAB_AGENDA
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
        val nav = activity.findViewById<View>(R.id.shellNav) as? BottomNavigationView ?: return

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

            // "Nuevo" es una ACCIÓN, no un destino: abre el formulario y
            // la pestaña marcada debe quedarse donde estaba. Devolver
            // false le dice al menú que no la marque — si se marcara,
            // al cerrar el formulario el menú diría "Nuevo" mientras la
            // pantalla muestra otra cosa.
            if (destino == TAB_NUEVO) {
                ShellPlugin.emitirNavegar(destino)
                if (cerrarAlNavegar) activity.finish()
                return@setOnItemSelectedListener false
            }

            if (destino == tabPropia) return@setOnItemSelectedListener true

            tabActual = destino
            ShellPlugin.emitirNavegar(destino)
            if (cerrarAlNavegar) activity.finish()
            true
        }

        // Volver a tocar la pestaña en la que ya estás no debe
        // recargar la pantalla. En una app de campo eso solo sirve
        // para perder el lugar donde ibas leyendo.
        nav.setOnItemReselectedListener { }
    }
}
