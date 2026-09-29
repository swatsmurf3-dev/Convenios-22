package mx.controla.convau

/**
 * ArranqueNativo — la app sin WebView (paso 8 de MIGRACION.md, v419).
 *
 * UNA SOLA PREGUNTA PARA TODAS LAS PIEZAS: ¿hay JS del otro lado?
 *
 *   sinJs() == false  el WebView carga index.html como siempre. Cada
 *                     pieza nativa hace lo suyo y JS sigue de testigo
 *                     (espejos, repintados, avisos a JS).
 *   sinJs() == true   el WebView no carga la app. Nadie escucha los
 *                     eventos de los plugins: cada pieza tiene que
 *                     resolver sola lo que antes le pasaba a JS, y las
 *                     compuertas que esperaban a un espejo de JS se
 *                     abren (no hay contra qué comparar).
 *
 * Las piezas preguntan aquí y no a una constante suya: así el día que se
 * decide (o se revierte) apagar el WebView, cambia en un solo sitio.
 *
 * En esta primera tanda sinJs() es siempre false: la decisión de arranque
 * (qué se abre primero, el respaldo automático si el arranque sin WebView
 * falla) llega con la pieza que apaga el WebView.
 */
object ArranqueNativo {

    @Volatile private var activo = false

    /** true = el WebView no cargó la app en este arranque. */
    fun sinJs(): Boolean = activo

    /** Solo para la pieza de arranque. */
    internal fun fijarSinJs(valor: Boolean) {
        activo = valor
    }
}
