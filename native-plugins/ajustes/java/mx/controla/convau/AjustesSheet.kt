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

        /** v520 · La pregunta del permiso de contactos (la fila de la agenda). */
        private const val PEDIR_PERMISOS_AGENDA = 5200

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

        /**
         * v419: quién pintó la lista y a quién van sus toques.
         * "kotlin" = AjustesNativos (la arma y la atiende Kotlin);
         * "js" o nada = la v418 (evento ajFila a JS).
         */
        const val EXTRA_DUENO = "dueno"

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

    /**
     * v436 · MENSAJES Y HERRAMIENTAS EN GALA (Gala.MENUS): la lista la pinta
     * AjustesGala con los MISMOS elementos y los mismos toques. null = la
     * lista de la v432 (con su barra de título y su adaptador).
     */
    private var gala: AjustesGala? = null

    /** Ver EXTRA_DUENO. Se fija en cada pintada. */
    private var dueno = AjustesNativos.DUENO_JS

    override fun onCreate(savedInstanceState: Bundle?) {
        // setTheme() ANTES de super.onCreate() — mismo orden ya
        // verificado en las cinco pantallas anteriores.
        setTheme(R.style.Theme_ConvAU)
        super.onCreate(savedInstanceState)
        // v419: restaurada por Android sin la app detrás → se relanza la app (ArranqueNativo).
        if (ArranqueNativo.relanzarSiRestauradaSinApp(this, savedInstanceState)) return
        // v436 · Mensajes y Herramientas en Gala. Con Gala.MENUS en false, la de la v432.
        if (Gala.MENUS) {
            setContentView(R.layout.aj_ajustes_gala)
            gala = AjustesGala(this).also { it.montar() }
        } else {
            setContentView(R.layout.aj_ajustes)
        }
        instanciaAbierta = this

        // La barra NO lleva flecha de volver: Ajustes es una pestaña de
        // nivel superior, no una pantalla a la que se entró desde otra.
        // Con WebView, el botón físico de atrás cierra la Activity y
        // descubre el WebView. v426: sin WebView no hay nada debajo; atrás
        // va a Hoy, como hacía JS (también en la pestaña Mensajes).
        onBackPressedDispatcher.addCallback(this, object : androidx.activity.OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (ShellNav.atrasAHoy(this@AjustesSheet)) return
                isEnabled = false
                onBackPressedDispatcher.onBackPressed()
            }
        })

        if (gala == null) {
            adaptador = AjustesAdapter(
                alTocarFila = { clave, confirmar -> confirmarYEmitir("ajFila", clave, "", confirmar) },
                alTocarBoton = { clave, confirmar -> confirmarYEmitir("ajFila", clave, "", confirmar) }
            )

            lista = findViewById(R.id.ajLista)
            lista.layoutManager = LinearLayoutManager(this)
            lista.adapter = adaptador
        }

        val extras = intent.extras ?: Bundle()
        // v419: una lista de Kotlin se vuelve a armar al crearse. Android la
        // recrea al cambiar el modo sol (y al volver de memoria), y los
        // extras del Intent son los de la primera vez: «Encender» seguiría
        // diciendo «Encender» con el modo ya encendido.
        if (AjustesNativos.ACTIVO && extras.getString(EXTRA_DUENO) == AjustesNativos.DUENO_KOTLIN) {
            pintar(try {
                AjustesNativos.bundleLista(extras.getString(EXTRA_TAB) ?: ShellNav.TAB_AJUSTES)
            } catch (err: Throwable) {
                Traza.anota("AjustesSheet.onCreate", err)
                extras
            })
        } else {
            pintar(extras)
        }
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
        dueno = datos.getString(EXTRA_DUENO).takeUnless { it.isNullOrBlank() } ?: AjustesNativos.DUENO_JS
        val tab = datos.getString(EXTRA_TAB).takeUnless { it.isNullOrBlank() }
            ?: ShellNav.TAB_AJUSTES
        val g = gala
        if (g == null) {
            findViewById<com.google.android.material.appbar.MaterialToolbar>(R.id.ajToolbar)
                .title = datos.getString(EXTRA_TITULO).takeUnless { it.isNullOrBlank() } ?: "Ajustes"
        }
        ShellNav.instalar(this, tab, cerrarAlNavegar = true)

        val elementos = try {
            JSONArray(datos.getString(EXTRA_ELEMENTOS) ?: "[]")
        } catch (_: Throwable) {
            JSONArray()
        }
        if (g != null) g.pintar(elementos, tab) else adaptador.actualizar(elementos)
    }

    /** v436: un toque de la lista Gala, por el mismo camino que el adaptador de siempre. */
    internal fun tocarFilaGala(clave: String, confirmar: String) = confirmarYEmitir("ajFila", clave, "", confirmar)

    override fun onResume() {
        super.onResume()
        gala?.alReanudar()
        // v520 · De vuelta de los ajustes de Android (el permiso de contactos): la fila de la agenda.
        if (dueno == AjustesNativos.DUENO_KOTLIN) AjustesNativos.alVolverALista()
    }

    // ── v520 · El permiso de contactos (la fila de la agenda, Gala.AGENDA_WHATSAPP) ──
    // CLAUDE.md §7: el permiso se pide en la pantalla nativa, como AjustesPanelSheet.
    private var alTerminarPermisos: (() -> Unit)? = null

    /** Pide los permisos y llama `alTerminar` con la respuesta ya en el sistema. */
    fun pedirPermisos(permisos: Array<String>, alTerminar: () -> Unit) {
        alTerminarPermisos = alTerminar
        try {
            androidx.core.app.ActivityCompat.requestPermissions(this, permisos, PEDIR_PERMISOS_AGENDA)
        } catch (err: Throwable) {
            Traza.anota("AjustesSheet.pedirPermisos", err)
            alTerminarPermisos = null
            alTerminar()
        }
    }

    @Suppress("DEPRECATION")
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != PEDIR_PERMISOS_AGENDA) return
        val f = alTerminarPermisos
        alTerminarPermisos = null
        try {
            f?.invoke()
        } catch (err: Throwable) {
            Traza.anota("AjustesSheet.permisos", err)
        }
    }

    override fun onPause() {
        super.onPause()
        gala?.alPausar()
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
        // v419: la lista de Kotlin la atiende Kotlin (AjustesNativos).
        if (dueno == AjustesNativos.DUENO_KOTLIN) {
            try {
                AjustesNativos.alTocarFila(this, clave)
            } catch (err: Throwable) {
                Traza.anota("AjustesSheet.alTocarFila", err)
            }
            return
        }
        val datos = JSObject()
        datos.put("clave", clave)
        datos.put("valor", valor)
        AjustesSheetPlugin.emitirEvento(evento, datos)
    }

    override fun onDestroy() {
        if (instanciaAbierta === this) {
            instanciaAbierta = null
            // La de Kotlin no le avisa a JS: JS no la abrió ni lleva su bandera.
            if (dueno != AjustesNativos.DUENO_KOTLIN) AjustesSheetPlugin.emitirEvento("ajCerrada", JSObject())
        }
        super.onDestroy()
    }

    fun estaViva(): Boolean = !isFinishing && !isDestroyed


}
