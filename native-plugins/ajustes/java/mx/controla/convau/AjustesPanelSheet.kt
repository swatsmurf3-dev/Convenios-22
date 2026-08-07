package mx.controla.convau

import android.app.AlertDialog
import android.os.Bundle
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import com.getcapacitor.JSObject
import com.google.android.material.appbar.MaterialToolbar
import org.json.JSONArray
import org.json.JSONObject

/**
 * PANEL DE AJUSTES — una sola Activity para los seis paneles nativos:
 * zonas, plantillas de WhatsApp, firma y contacto, avisos, permisos,
 * mi cuenta e historial de rutas.
 *
 * POR QUÉ UNA Y NO SEIS: los seis son la misma forma — un título, algo
 * de texto explicativo, unos campos y un botón que guarda. En el HTML
 * eso está escrito seis veces, con seis botones de volver y seis
 * juegos de estilos en línea que ya no coinciden entre sí. Aquí el
 * esquema lo manda JS y Kotlin lo pinta; ver AjustesCampos.kt.
 *
 * EL PANEL NO GUARDA NADA POR SU CUENTA. Al tocar un botón manda a JS
 * la clave de la acción y todo lo capturado; JS hace el trabajo real
 * (Firebase, localStorage, Firebase Auth) y responde con el esquema ya
 * actualizado y el mensaje de resultado. Por eso los paneles pueden
 * navegar entre niveles sin código extra: el historial de rutas cambia
 * de la lista de días al detalle de un día simplemente porque JS manda
 * otro esquema.
 *
 * DIÁLOGOS NATIVOS Y NO confirm(): esta Activity está ENCIMA del
 * WebView. Un confirm() del navegador se dibujaría debajo, invisible,
 * y la pantalla parecería trabada. Mismo motivo por el que la
 * validación de la pantalla Mensaje vive del lado de JS.
 */
class AjustesPanelSheet : AppCompatActivity() {

    companion object {
        const val EXTRA_PANEL = "panel"
        const val EXTRA_TITULO = "titulo"
        const val EXTRA_CAMPOS = "camposJson"
        const val EXTRA_MENSAJE = "mensajeJson"
        const val EXTRA_SUBIR = "subirNivel"

        private var instanciaAbierta: AjustesPanelSheet? = null

        fun actualizarSiEstaAbierta(datos: Bundle) {
            val inst = instanciaAbierta ?: return
            inst.runOnUiThread {
                try {
                    inst.pintar(datos)
                } catch (_: Throwable) {
                }
            }
        }

        fun yaEstaAbierta(): Boolean = instanciaAbierta?.estaViva() == true

        fun cerrarSiEstaAbierta() {
            instanciaAbierta?.runOnUiThread { instanciaAbierta?.finish() }
        }
    }

    private lateinit var toolbar: MaterialToolbar
    private lateinit var contenedor: LinearLayout
    private lateinit var mensaje: TextView

    private var panel = ""
    private var subirNivel = false
    private var vivos: List<AjustesCampos.CampoVivo> = emptyList()

    override fun onCreate(savedInstanceState: Bundle?) {
        setTheme(R.style.Theme_ConvAU)
        super.onCreate(savedInstanceState)
        setContentView(R.layout.aj_panel)
        instanciaAbierta = this

        toolbar = findViewById(R.id.ajPanelToolbar)
        contenedor = findViewById(R.id.ajPanelCampos)
        mensaje = findViewById(R.id.ajPanelMensaje)

        // VOLVER — la flecha y el botón físico de atrás hacen lo mismo.
        //
        // Por qué NO se pregunta siempre a JS: si el panel es de un solo
        // nivel (zonas, firma, contraseña…), volver es cerrar y punto.
        // Mandar el evento y esperar a que JS conteste `cerrarPanel()`
        // introduce un viaje de ida y vuelta que, si el puente no
        // estuviera escuchando, dejaría al gestor encerrado en el panel
        // sin salida. Con la bandera, ese caso deja de existir: solo se
        // consulta a JS cuando JS mismo dijo que hay un nivel arriba —
        // hoy únicamente el detalle de un día en el historial de rutas.
        toolbar.setNavigationOnClickListener { volver() }

        pintar(intent.extras ?: Bundle())
    }

    /**
     * onBackPressed() y no onBackPressedDispatcher: está deprecado pero
     * es lo que RutaSheet ya usa y lo único que este proyecto tiene
     * comprobado que compila. Estrenar API aquí no aporta nada y cada
     * error de compilación cuesta un ciclo completo de Actions.
     */
    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        volver()
    }

    private fun volver() {
        if (subirNivel) emitir("ajVolver", "", "") else finish()
    }

    private fun pintar(datos: Bundle) {
        panel = datos.getString(EXTRA_PANEL) ?: ""
        subirNivel = (datos.getString(EXTRA_SUBIR) ?: "") == "1"
        toolbar.title = datos.getString(EXTRA_TITULO) ?: ""

        val campos = try {
            JSONArray(datos.getString(EXTRA_CAMPOS) ?: "[]")
        } catch (_: Throwable) {
            JSONArray()
        }

        vivos = AjustesCampos.pintar(this, contenedor, campos) { clave, valor, confirmar ->
            confirmarYEmitir(clave, valor, confirmar)
        }

        val m = try {
            JSONObject(datos.getString(EXTRA_MENSAJE) ?: "{}")
        } catch (_: Throwable) {
            JSONObject()
        }
        AjustesCampos.pintarMensaje(this, mensaje, m)
    }

    private fun confirmarYEmitir(clave: String, valor: String, confirmar: String) {
        if (clave.isBlank()) return
        if (confirmar.isBlank()) {
            emitir("ajAccion", clave, valor)
            return
        }
        AlertDialog.Builder(this)
            .setMessage(confirmar)
            .setNegativeButton("Cancelar", null)
            .setPositiveButton("Continuar") { _, _ -> emitir("ajAccion", clave, valor) }
            .show()
    }

    /**
     * Todo evento lleva SIEMPRE lo capturado en pantalla. Sin eso, JS
     * tendría que adivinar qué había escrito el gestor al momento de
     * tocar el botón — y en el panel de contraseña eso significa
     * perder los tres campos por no mandarlos junto con la acción.
     */
    private fun emitir(evento: String, clave: String, valor: String) {
        val datos = JSObject()
        datos.put("panel", panel)
        datos.put("clave", clave)
        datos.put("valor", valor)
        datos.put("valoresJson", AjustesCampos.valores(vivos).toString())
        AjustesSheetPlugin.emitirEvento(evento, datos)
    }

    override fun onDestroy() {
        if (instanciaAbierta === this) {
            instanciaAbierta = null
            val datos = JSObject()
            datos.put("panel", panel)
            AjustesSheetPlugin.emitirEvento("ajPanelCerrado", datos)
        }
        super.onDestroy()
    }

    fun estaViva(): Boolean = !isFinishing && !isDestroyed
}
