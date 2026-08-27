package mx.controla.convau

import android.app.AlertDialog
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import com.google.android.material.button.MaterialButton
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

        @Volatile
        private var instanciaAbierta: AjustesPanelSheet? = null

        fun actualizarSiEstaAbierta(datos: Bundle) {
            val inst = instanciaAbierta ?: return
            inst.runOnUiThread {
                try {
                    inst.pintar(datos)
                    // Marca de que SÍ llegó un repintado. La usa volver()
                    // para saber si el puente contestó o no.
                    inst.ultimoPintado = System.currentTimeMillis()
                } catch (e: Throwable) {
                    // ANTES: catch vacío. Un fallo aquí dejaba la pantalla
                    // igual que estaba y el gestor veía "no pasa nada", sin
                    // una sola pista de qué ocurrió. Un error que no se ve
                    // es un error que no se puede reportar.
                    try {
                        val aviso = JSONObject()
                        aviso.put("texto", "No se pudo actualizar la pantalla: " + (e.message ?: e.javaClass.simpleName))
                        aviso.put("tono", "error")
                        AjustesCampos.pintarMensaje(inst, inst.mensaje, aviso)
                    } catch (err: Throwable) {
                        Traza.anota("AjustesPanelSheet.actualizarSiEstaAbierta", err)
                    }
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
    private var relevo: LinearLayout? = null
    private var relevoBoton: MaterialButton? = null
    private var relevoClave = ""
    private var relevoDesde = 0
    internal lateinit var mensaje: TextView

    private var panel = ""
    private var subirNivel = false
    private var vivos: List<AjustesCampos.CampoVivo> = emptyList()
    /** El último esquema pintado. La hoja de zonas saca de aquí su
     *  catálogo en vez de pedírselo a JS con otro viaje por el puente. */
    private var camposActuales: JSONArray = JSONArray()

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
        instanciaAbierta = this

        toolbar = findViewById(R.id.ajPanelToolbar)
        contenedor = findViewById(R.id.ajPanelCampos)
        mensaje = findViewById(R.id.ajPanelMensaje)

        // ── Relevo inferior ──
        // El mismo botón de mandar, repetido donde está el pulgar cuando
        // la tarjeta del cliente en turno ya se fue hacia arriba. Solo
        // existe si el esquema trae un campo `relevo`; en los otros cinco
        // paneles se queda en gone y no estorba.
        relevo = findViewById(R.id.ajPanelRelevo)
        relevoBoton = findViewById<MaterialButton>(R.id.ajPanelRelevoBoton).apply {
            setOnClickListener {
                if (relevoClave.isNotBlank()) confirmarYEmitir(relevoClave, "", "")
            }
        }
        findViewById<MaterialButton>(R.id.ajPanelRelevoSubir).setOnClickListener {
            findViewById<androidx.core.widget.NestedScrollView>(R.id.ajPanelScroll)
                ?.smoothScrollTo(0, 0)
        }
        // Objeto explícito y no lambda: View y NestedScrollView declaran
        // cada uno su propio setOnScrollChangeListener, y con una lambda
        // Kotlin no siempre resuelve cuál de las dos sobrecargas es.
        // Escribir el tipo quita la ambigüedad de raíz — y esto se
        // compila a ciegas, así que no hay dónde enterarse.
        findViewById<androidx.core.widget.NestedScrollView>(R.id.ajPanelScroll)
            ?.setOnScrollChangeListener(
                androidx.core.widget.NestedScrollView.OnScrollChangeListener {
                    _, _, scrollY, _, _ -> actualizarRelevo(scrollY)
                }
            )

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

    /** Momento del último repintado recibido desde JS. Ver volver(). */
    internal var ultimoPintado: Long = 0L

    /**
     * VOLVER, CON SALIDA GARANTIZADA.
     *
     * EL PROBLEMA REAL (11-ago-2026, panel Importar): en un panel de dos
     * niveles, volver no cerraba nada — mandaba "ajVolver" a JS y se
     * quedaba esperando a que JS contestara repintando el nivel de
     * arriba. Si esa respuesta no llegaba, el gestor quedaba encerrado en
     * el detalle sin ninguna forma de salir: ni la flecha ni el botón
     * físico hacían nada. Hubo que matar la app desde recientes.
     *
     * El propio archivo ya razonaba esto para los paneles de UN nivel
     * ("si el puente no estuviera escuchando, dejaría al gestor
     * encerrado") y por eso ahí volver cierra directo. El caso de dos
     * niveles se quedó sin esa red.
     *
     * AHORA: se sigue preguntando a JS, porque subir un nivel es lo
     * correcto cuando contesta. Pero se apunta la hora y se revisa medio
     * segundo después: si en ese rato NO llegó ningún repintado, se
     * cierra el panel entero. Se pierde el nivel intermedio, que es un
     * precio ridículo comparado con quedarse atrapado.
     */
    private fun volver() {
        if (!subirNivel) {
            finish()
            return
        }
        val antes = ultimoPintado
        emitir("ajVolver", "", "")
        mensaje.postDelayed({
            if (!isFinishing && !isDestroyed && ultimoPintado == antes) {
                finish()
            }
        }, 600L)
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

        camposActuales = campos
        vivos = AjustesCampos.pintar(this, contenedor, campos) { clave, valor, confirmar ->
            confirmarYEmitir(clave, valor, confirmar)
        }

        AjustesCampos.pintarMensaje(this, mensaje, m)

        // El relevo se configura desde el esquema, no desde el código:
        // {tipo:'relevo', clave:'smsEnviar', texto:'Mandar a Fulano',
        //  desde: 260} — `desde` es cuánto hay que desplazar para que
        //  aparezca, o sea el alto de la tarjeta en turno.
        var cfg: JSONObject? = null
        for (i in 0 until campos.length()) {
            val c = campos.optJSONObject(i) ?: continue
            if (c.optString("tipo", "") == "relevo") { cfg = c; break }
        }
        relevoClave = cfg?.optString("clave", "") ?: ""
        relevoDesde = cfg?.optInt("desde", 240) ?: 0
        relevoUmbralPx = (relevoDesde * resources.displayMetrics.density).toInt()
        relevoBoton?.text = cfg?.optString("texto", "") ?: ""
        actualizarRelevo(scroll?.scrollY ?: 0)

        if (scroll != null && posicion > 0) {
            scroll.post { scroll.scrollTo(0, posicion); actualizarRelevo(posicion) }
        }
    }

    /**
     * Aparece cuando ya se desplazó más que el alto de la tarjeta en
     * turno. Se compara contra un umbral en dp que manda JS y no contra
     * la posición real de la vista: pedirle coordenadas a una vista
     * recién creada devuelve ceros hasta el siguiente pase de medida, y
     * eso hacía parpadear el botón en cada repintado.
     */
    /** Umbral en pixeles, calculado UNA vez por repintado. Antes se
     *  multiplicaba por la densidad en cada cuadro de desplazamiento. */
    private var relevoUmbralPx = 0

    private fun actualizarRelevo(y: Int) {
        val v = relevo ?: return
        val visible = relevoClave.isNotBlank() && y > relevoUmbralPx
        val quiero = if (visible) View.VISIBLE else View.GONE
        if (v.visibility == quiero) return
        v.visibility = quiero

        // El relevo flota ENCIMA del contenido, así que al aparecer tapa
        // los últimos ~90dp — donde justamente vive "Reiniciar avance de
        // hoy". Se le añade ese hueco al final del scroll mientras está
        // visible, y se le quita al ocultarse. Sin esto hay un botón que
        // existe y no se puede tocar, que es peor que no tenerlo.
        val scroll = findViewById<androidx.core.widget.NestedScrollView>(R.id.ajPanelScroll)
        val base = dp(28f)
        scroll?.setPadding(
            scroll.paddingLeft,
            scroll.paddingTop,
            scroll.paddingRight,
            if (visible) base + dp(90f) else base
        )
    }

    private fun dp(v: Float): Int = (v * resources.displayMetrics.density).toInt()

    /**
     * HOJA DE ZONAS. Se intercepta aquí, como el selector de archivos:
     * este botón no le pide nada a JS, abre la hoja directo. JS se entera
     * del resultado con el evento normal ajAccion + la lista elegida.
     *
     * El catálogo viene en el propio campo del esquema, así que la hoja
     * no consulta nada: JS ya sabe cuántos pendientes trae cada colonia
     * —lo calcula al armar la lista— y mandarlo dos veces sería tener dos
     * cuentas que se desincronizan.
     */
    private fun abrirHojaZonas() {
        var cfg: JSONObject? = null
        for (i in 0 until camposActuales.length()) {
            val c = camposActuales.optJSONObject(i) ?: continue
            if (c.optString("tipo", "") == "zonas") { cfg = c; break }
        }
        val zonas = cfg?.optJSONArray("opciones") ?: JSONArray()
        val activas = cfg?.optJSONArray("valor") ?: JSONArray()
        val hoja = AjustesZonasSheet.nueva(zonas.toString(), activas.toString())
        hoja.alAplicar = { elegidas ->
            val arr = JSONArray()
            for (z in elegidas) arr.put(z)
            val estado = AjustesSheetPlugin.emitirEvento("ajAccion", JSObject().apply {
                put("clave", cfg?.optString("accion", "smsZonas") ?: "smsZonas")
                put("valor", arr.toString())
                put("valoresJson", AjustesCampos.valores(vivos).toString())
            })
            // Igual que emitir(): si no salió, se dice. Aquí duele más
            // que en otros sitios porque la hoja ya se cerró y el filtro
            // parecería no haberse aplicado sin ninguna explicación.
            if (estado != AjustesSheetPlugin.ENVIADO) {
                avisoLocal("La app no recibió el filtro ($estado). Cierra el panel y vuelve a abrirlo.")
            }
        }
        // Se muestra por ShellNav como todas las demás: show() directo
        // revienta con "Fragment already added" si la anterior sigue en
        // cola, y ahí el panel se queda sin poder abrir zonas hasta
        // reiniciar la app. Es el mismo fallo que ya se corrigió para
        // las fichas.
        if (!ShellNav.mostrarUnaSola(supportFragmentManager, "ajZonas", hoja)) {
            avisoLocal("No se pudo abrir el filtro de zonas. Toca otra vez.")
        }
    }

    private fun confirmarYEmitir(clave: String, valor: String, confirmar: String) {
        if (clave.isBlank()) return
        if (clave == "ajAbrirZonas") { abrirHojaZonas(); return }
        // Interceptado aquí, no como ajAccion genérico: este botón no le
        // pide nada a JS, abre el selector nativo directo. JS se entera del
        // resultado por el evento nuevo "impArchivoLeido", ver
        // leerArchivoYEmitir() más abajo.
        // Dos claves, el mismo selector: importar clientes nuevos y
        // rellenar domicilios de los que YA existen usan el mismo archivo.
        // Cuál de las dos cosas se hace lo decide JS con una bandera; aquí
        // solo se abre el selector.
        if (clave == "impElegirArchivo" || clave == "impDomiciliosElegir") {
            if (clave == "impDomiciliosElegir") {
                // Se avisa a JS ANTES de abrir, para que marque el modo:
                // cuando el archivo vuelva, ya sabrá qué hacer con él.
                AjustesSheetPlugin.emitirEvento("ajAccion", JSObject().apply {
                    put("clave", "impDomiciliosModo")
                    put("valor", "")
                })
            }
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
        // El primer aviso lo pinta KOTLIN, no JS, y a propósito: es el
        // único que no depende del puente. Entre que el selector se cierra
        // y JS termina de clasificar pasan varios segundos, y hasta ahora
        // la pantalla se quedaba exactamente igual que antes de elegir el
        // archivo — sin forma de distinguir "está trabajando" de "no pasó
        // nada". Si el puente fallara, al menos esto se ve.
        avisoLocal("Leyendo el archivo…")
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

    /** Escribe en la franja del panel sin pasar por JS. */
    private fun avisoLocal(texto: String) {
        try {
            val aviso = JSONObject()
            aviso.put("texto", texto)
            aviso.put("tono", "")
            AjustesCampos.pintarMensaje(this, mensaje, aviso)
        } catch (err: Throwable) {
            Traza.anota("AjustesPanelSheet.avisoLocal", err)
        }
    }

    private fun emitirArchivoElegido(base64: String?, nombre: String, error: String) {
        val datos = JSObject()
        datos.put("panel", panel)
        datos.put("base64", base64 ?: "")
        datos.put("nombre", nombre)
        datos.put("error", error)

        val kb = (base64?.length ?: 0) / 1024
        when (AjustesSheetPlugin.emitirEvento("impArchivoLeido", datos)) {
            AjustesSheetPlugin.SIN_PUENTE ->
                avisoLocal("El archivo se leyó ($kb KB) pero la app no está disponible para procesarlo. Cierra el panel y vuelve a abrirlo.")
            AjustesSheetPlugin.SIN_OYENTE ->
                avisoLocal("El archivo se leyó ($kb KB) pero la app no está escuchando. Cierra el panel y vuelve a abrirlo.")
            else -> {
                // Salió. Si JS no repinta nada en un buen rato, el problema
                // está del otro lado y hay que decirlo — quedarse en
                // "Leyendo el archivo…" para siempre no informa de nada.
                //
                // 12 segundos, no 4. Clasificar 347 clientes suelta el hilo
                // media docena de veces, y con el WebView DETRÁS de esta
                // Activity el navegador estrangula los temporizadores a uno
                // por segundo. Con 4s el aviso saltaba sobre una importación
                // que iba bien, y mandaba a cerrar el panel a media faena.
                val antes = ultimoPintado
                mensaje.postDelayed({
                    if (!isFinishing && !isDestroyed && ultimoPintado == antes) {
                        avisoLocal("El archivo se leyó ($kb KB) y la app no ha contestado. Si acabas de instalar, ábrela una vez con internet; si no, cierra el panel y vuelve a intentar.")
                    }
                }, 12000L)
            }
        }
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
        val estado = AjustesSheetPlugin.emitirEvento(evento, datos)
        // Un botón que no hace NADA es el peor de los errores posibles:
        // no se distingue de un botón que sí funcionó pero no cambió nada
        // visible. Si el aviso no salió, se dice.
        if (estado != AjustesSheetPlugin.ENVIADO) {
            avisoLocal("La app no recibió la acción ($estado). Cierra el panel y vuelve a abrirlo.")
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
            Traza.anota("AjustesPanelSheet.onNewIntent", err)
        }
    }

    override fun onDestroy() {
        if (instanciaAbierta === this) {
            instanciaAbierta = null
            val datos = JSObject()
            datos.put("panel", panel)
            AjustesSheetPlugin.emitirEvento("ajPanelCerrado", datos)  // sin vigilar: la pantalla ya se va
        }
        super.onDestroy()
    }

    fun estaViva(): Boolean = !isFinishing && !isDestroyed


}
