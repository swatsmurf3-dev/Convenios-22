package mx.controla.convau

import android.app.AlertDialog
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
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

        /**
         * "1" = esta actualización solo trae la franja de resultado; los
         * campos NO se vuelven a pintar.
         *
         * Existe por el Centro de envío: generar los mensajes de una
         * cartera del día es un ciclo de veinte o treinta llamadas a la
         * IA, y avisar del avance ("generando 7 de 24") repintando el
         * panel entero en cada vuelta significaría destruir y recrear
         * veinticuatro cajas de texto por mensaje generado, perdiendo el
         * lugar de la lista y el foco del teclado si el gestor estaba
         * corrigiendo algo. Con esto, el avance cuesta una línea de
         * texto.
         */
        const val EXTRA_SOLO_MENSAJE = "soloMensaje"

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

    /**
     * SELECTOR DE ARCHIVO NATIVO — primer uso de ActivityResultContracts en
     * el proyecto, y a propósito NO se resuelve con un <input type="file">
     * de HTML: cuando este panel está abierto, Ajustes cerró MainActivity
     * (ShellNav.instalar(..., cerrarAlNavegar = true)), así que el WebView
     * donde viviría ese input no existe en ese momento — document.getElementById
     * desde JS no tiene nada que encontrar. ACTION_OPEN_DOCUMENT es el
     * mecanismo de Android para "el usuario elige un archivo cualquiera",
     * y no depende de que exista ningún WebView: abre el selector de
     * sistema (Descargas incluido) directo desde esta Activity.
     *
     * Debe registrarse ANTES de STARTED (aquí, como propiedad, antes de
     * onCreate) — registrarlo después del ciclo de vida revienta en
     * tiempo de ejecución, no en compilación, así que este orden importa
     * aunque el compilador no lo exija.
     */
    private val selectorArchivo = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) leerArchivoYEmitir(uri) else emitirArchivoElegido(null, "", "")
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        setTheme(R.style.Theme_ConvAU)
        super.onCreate(savedInstanceState)
        setContentView(R.layout.aj_panel)
        // Bordes del sistema — ver Bordes.kt. Sin menú inferior: el
        // panel es pantalla de tarea. Con teclado porque casi todos los
        // paneles tienen campos.
        Bordes.aplicar(
            this,
            conTeclado = listOf(findViewById<android.view.View>(R.id.ajPanelScroll))
        )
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
        val m = try {
            JSONObject(datos.getString(EXTRA_MENSAJE) ?: "{}")
        } catch (_: Throwable) {
            JSONObject()
        }

        // Avance sin repintar: ver EXTRA_SOLO_MENSAJE.
        if ((datos.getString(EXTRA_SOLO_MENSAJE) ?: "") == "1") {
            AjustesCampos.pintarMensaje(this, mensaje, m)
            return
        }

        panel = datos.getString(EXTRA_PANEL) ?: ""
        subirNivel = (datos.getString(EXTRA_SUBIR) ?: "") == "1"
        toolbar.title = datos.getString(EXTRA_TITULO) ?: ""

        val campos = try {
            JSONArray(datos.getString(EXTRA_CAMPOS) ?: "[]")
        } catch (_: Throwable) {
            JSONArray()
        }

        // Repintar es destruir y recrear todas las vistas, así que el
        // scroll vuelve solo hasta arriba. En los paneles cortos daba
        // igual; en el Centro de envío, marcar como enviado al cliente
        // número veinte te mandaba de vuelta al principio de la lista en
        // cada toque. Se restaura después del siguiente pase de medida,
        // que es cuando el contenido ya tiene alto real y el scroll
        // puede moverse a donde estaba.
        val scroll = findViewById<androidx.core.widget.NestedScrollView>(R.id.ajPanelScroll)
        val posicion = scroll?.scrollY ?: 0

        vivos = AjustesCampos.pintar(this, contenedor, campos) { clave, valor, confirmar ->
            confirmarYEmitir(clave, valor, confirmar)
        }

        AjustesCampos.pintarMensaje(this, mensaje, m)

        if (scroll != null && posicion > 0) {
            scroll.post { scroll.scrollTo(0, posicion) }
        }
    }

    private fun confirmarYEmitir(clave: String, valor: String, confirmar: String) {
        if (clave.isBlank()) return
        // Interceptado aquí, no como ajAccion genérico: este botón no le
        // pide nada a JS, abre el selector nativo directo. JS se entera del
        // resultado por el evento nuevo "impArchivoLeido", ver
        // leerArchivoYEmitir() más abajo.
        if (clave == "impElegirArchivo") {
            selectorArchivo.launch(arrayOf(
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
                "application/vnd.ms-excel",                                          // .xls
                "*/*" // Algunos administradores de archivos de Android no anotan el mime type
                      // correcto para .xlsx y lo reportan como octet-stream; sin este
                      // comodín, ACTION_OPEN_DOCUMENT los oculta del selector aunque el
                      // archivo sí sea un Excel válido. El filtrado real por contenido ya
                      // lo hace XLSX.read() del lado JS al intentar parsearlo.
            ))
            return
        }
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
     * Lee el Uri elegido con el ContentResolver de la propia Activity (no
     * hace falta ningún permiso de almacenamiento adicional: el sistema ya
     * concedió acceso de lectura a ESTE archivo específico al elegirlo en
     * el selector — es la garantía que da ACTION_OPEN_DOCUMENT). Se manda
     * a JS como base64, mismo formato que ya usa toda la lectura de fotos
     * (FileReader + readAsDataURL en el lado JS): así XLSX.read() del
     * módulo import-clientes.js no necesita saber si el archivo vino de
     * un <input> de HTML o de aquí, es el mismo tipo de dato en ambos casos.
     */
    private fun leerArchivoYEmitir(uri: Uri) {
        try {
            val bytes = contentResolver.openInputStream(uri)?.use { it.readBytes() }
            if (bytes == null) {
                emitirArchivoElegido(null, "", "No se pudo abrir el archivo elegido.")
                return
            }
            val base64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
            val nombre = nombreDesdeUri(uri)
            emitirArchivoElegido(base64, nombre, "")
        } catch (e: Throwable) {
            emitirArchivoElegido(null, "", "Error al leer el archivo: ${e.message}")
        }
    }

    /** El Uri de ACTION_OPEN_DOCUMENT no trae el nombre de archivo como
     *  string directo — hay que consultarlo por la columna DISPLAY_NAME
     *  del propio content provider. Si esa consulta falla por cualquier
     *  motivo, un nombre genérico no bloquea el resto del flujo: JS solo
     *  lo usa para mostrarlo en pantalla, no para decidir nada. */
    private fun nombreDesdeUri(uri: Uri): String {
        return try {
            contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                val idx = cursor.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME)
                if (idx != -1 && cursor.moveToFirst()) cursor.getString(idx) else "archivo.xlsx"
            } ?: "archivo.xlsx"
        } catch (_: Throwable) {
            "archivo.xlsx"
        }
    }

    private fun emitirArchivoElegido(base64: String?, nombre: String, error: String) {
        val datos = JSObject()
        datos.put("panel", panel)
        datos.put("base64", base64 ?: "")
        datos.put("nombre", nombre)
        datos.put("error", error)
        AjustesSheetPlugin.emitirEvento("impArchivoLeido", datos)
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
