package mx.controla.convau

import android.app.AlertDialog
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.getcapacitor.JSObject
import org.json.JSONArray

/**
 * AJUSTES — pantalla #6 y última del orden de migración.
 *
 * QUÉ REEMPLAZA: la vista `#view-ajustes` del HTML, trece filas
 * sueltas sin agrupar, más los diez paneles de pantalla completa que
 * colgaban de ellas.
 *
 * QUÉ CAMBIA DE VERDAD, y no es cosmético:
 *
 * 1. Las filas quedan agrupadas en secciones con nombre. Trece filas
 *    seguidas obligan a recordar el orden; cuatro grupos se recorren
 *    por descarte.
 *
 * 2. Tres filas dejaron de tener panel propio. Mensajes Directos y el
 *    Asistente de respuesta abren la pantalla Mensaje, que es donde ya
 *    viven desde la pieza #5. No se duplicó nada: la fila manda a
 *    donde ya está la herramienta.
 *
 * 3. Los diálogos de confirmación son nativos. Esto NO es un detalle
 *    de estilo: `confirm()` del navegador nace en el WebView, que aquí
 *    queda DEBAJO de esta Activity. Borrar una zona o cambiar de
 *    gestor desde el HTML habría dejado la pantalla congelada
 *    esperando una respuesta a una pregunta que el gestor nunca ve. Es
 *    el mismo problema que ya obligó a mover la validación de la
 *    pantalla Mensaje al lado de JS.
 *
 * LO QUE NO CAMBIA: cada fila sigue llamando a la misma función de JS
 * de siempre. Kotlin no guarda una preferencia, no escribe en
 * localStorage y no habla con Firebase. La lista entera llega armada
 * desde JS y esta Activity solo la pinta.
 *
 * CON MENÚ INFERIOR: Ajustes es una pestaña de nivel superior.
 */
class AjustesSheet : AppCompatActivity() {

    companion object {
        const val EXTRA_ELEMENTOS = "elementosJson"

        /**
         * ESTA ACTIVITY SIRVE A DOS DESTINOS, no solo a Ajustes.
         *
         * "Mensajes" es exactamente la misma forma: un título, secciones
         * con nombre y filas que llevan a algún lado. Escribir una
         * segunda Activity idéntica para cambiarle el rótulo habría sido
         * duplicar el adaptador, el layout y el manejo de eventos para
         * no ganar nada — el mismo argumento por el que los seis
         * paneles comparten AjustesPanelSheet.
         *
         * Lo único que cambia entre uno y otro es el título y qué
         * pestaña queda marcada abajo, así que eso es lo que viaja.
         */
        const val EXTRA_TITULO = "titulo"
        const val EXTRA_TAB = "tab"

        @Volatile
        private var instanciaAbierta: AjustesSheet? = null

        fun actualizarSiEstaAbierta(datos: Bundle) {
            val inst = instanciaAbierta ?: return
            inst.runOnUiThread {
                try {
                    inst.pintar(datos)
                } catch (err: Throwable) {
                    // Un JSON mal formado no debe tumbar la pantalla.
                    Traza.anota("AjustesSheet.actualizarSiEstaAbierta", err)
                }
            }
        }

        fun yaEstaAbierta(): Boolean = instanciaAbierta?.estaViva() == true

        fun cerrarSiEstaAbierta() {
            instanciaAbierta?.runOnUiThread { instanciaAbierta?.finish() }
        }
    }

    private lateinit var lista: RecyclerView
    private lateinit var adaptador: AjustesAdapter

    override fun onCreate(savedInstanceState: Bundle?) {
        // setTheme() ANTES de super.onCreate() — mismo orden ya
        // verificado en las cinco pantallas anteriores.
        setTheme(R.style.Theme_ConvAU)
        super.onCreate(savedInstanceState)
        setContentView(R.layout.aj_ajustes)
        instanciaAbierta = this

        // La barra NO lleva flecha de volver: Ajustes es una pestaña de
        // nivel superior, no una pantalla a la que se entró desde otra.
        // El botón físico de atrás cierra la Activity y descubre el
        // WebView, que es exactamente lo que se espera.

        adaptador = AjustesAdapter(
            alTocarFila = { clave, confirmar -> confirmarYEmitir("ajFila", clave, "", confirmar) },
            alTocarBoton = { clave, confirmar -> confirmarYEmitir("ajFila", clave, "", confirmar) }
        )

        lista = findViewById(R.id.ajLista)
        lista.layoutManager = LinearLayoutManager(this)
        lista.adapter = adaptador

        pintar(intent.extras ?: Bundle())
    }

    /**
     * Datos NUEVOS sobre una pantalla que ya existía.
     *
     * Con singleTop + FLAG_ACTIVITY_REORDER_TO_FRONT, tocar la barra
     * REUSA esta Activity en vez de crear otra — que es justo lo que
     * evita que se apilen. Pero al reusarse onCreate NO vuelve a correr,
     * así que sin esto la pantalla se quedaría con los datos de la vez
     * anterior: Mensaje abriría el cliente viejo, Ajustes el panel que
     * no era.
     *
     * setIntent() además actualiza el intent que verá el resto de la
     * clase, no solo esta llamada.
     */
    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        try {
            pintar(intent.extras ?: Bundle())
        } catch (err: Throwable) {
            Traza.anota("AjustesSheet.onNewIntent", err)
        }
    }

    private fun pintar(datos: Bundle) {
        // Título y pestaña se aplican EN CADA pintada, no solo al crear
        // la Activity: pasar de Ajustes a Mensajes reutiliza la misma
        // instancia (ver yaEstaAbierta en el plugin), así que si esto
        // viviera en onCreate el rótulo se quedaría en el destino
        // anterior mientras la lista ya mostraría el nuevo.
        val tab = datos.getString(EXTRA_TAB).takeUnless { it.isNullOrBlank() }
            ?: ShellNav.TAB_AJUSTES
        findViewById<com.google.android.material.appbar.MaterialToolbar>(R.id.ajToolbar)
            .title = datos.getString(EXTRA_TITULO).takeUnless { it.isNullOrBlank() } ?: "Ajustes"
        ShellNav.instalar(this, tab, cerrarAlNavegar = true)

        val elementos = try {
            JSONArray(datos.getString(EXTRA_ELEMENTOS) ?: "[]")
        } catch (_: Throwable) {
            JSONArray()
        }
        adaptador.actualizar(elementos)
    }

    /**
     * Pregunta primero si la fila lo pide, y solo entonces avisa a JS.
     *
     * El texto de la pregunta viene de JS junto con la fila, no está
     * escrito aquí: quien sabe que borrar una zona no borra clientes es
     * el mismo código que borra la zona.
     */
    private fun confirmarYEmitir(evento: String, clave: String, valor: String, confirmar: String) {
        if (confirmar.isBlank()) {
            emitir(evento, clave, valor)
            return
        }
        AlertDialog.Builder(this)
            .setMessage(confirmar)
            .setNegativeButton("Cancelar", null)
            .setPositiveButton("Continuar") { _, _ -> emitir(evento, clave, valor) }
            .show()
    }

    private fun emitir(evento: String, clave: String, valor: String) {
        val datos = JSObject()
        datos.put("clave", clave)
        datos.put("valor", valor)
        AjustesSheetPlugin.emitirEvento(evento, datos)
    }

    override fun onDestroy() {
        if (instanciaAbierta === this) {
            instanciaAbierta = null
            AjustesSheetPlugin.emitirEvento("ajCerrada", JSObject())
        }
        super.onDestroy()
    }

    fun estaViva(): Boolean = !isFinishing && !isDestroyed


}
