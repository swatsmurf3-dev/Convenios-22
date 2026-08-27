package mx.controla.convau

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Bundle
import android.view.View
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import com.getcapacitor.JSObject
import com.google.android.material.appbar.MaterialToolbar
import com.google.android.material.button.MaterialButton
import com.google.android.material.snackbar.Snackbar
import org.json.JSONArray
import org.json.JSONObject

/**
 * MENSAJE — pantalla #5 de la migración nativa, y la fusión más grande
 * del rediseño.
 *
 * QUÉ REEMPLAZA: los cuatro lugares donde hoy se redacta un mensaje —
 * el modal de WhatsApp (que solo, adentro, tiene 8 caminos), el Centro
 * de envío, Mensajes Directos y el Asistente de respuesta. Los cuatro
 * hacen lo mismo (producir un texto para mandar por WhatsApp) y cada
 * uno reimplementó los mismos controles: 6 versiones del selector de
 * extensión y 4 del de tono, repartidas en 18 funciones de chips.
 *
 * CÓMO QUEDA: dos selectores arriba —¿A quién? y ¿Para qué?— y un solo
 * generador abajo. Las combinaciones cubren los caminos actuales.
 *
 * LO QUE NO CAMBIA, Y ES DELIBERADO: los motores de prompt siguen
 * siendo motores separados por debajo, con sus pools, sus few-shots,
 * sus ramas y su ia-guardrail.js. Cada uno de esos prompts carga
 * riesgo legal real porque el texto sale a un deudor real a nombre de
 * Banco Azteca. Se unifica la interfaz, NO los prompts. Kotlin ni
 * siquiera sabe qué motores existen: manda la combinación elegida y
 * los valores, y JS decide qué motor corre.
 *
 * VALIDACIÓN, Y POR QUÉ VIVE DE ESTE LADO: los generadores avisan de
 * un dato faltante con alert() del navegador. Con una Activity nativa
 * encima, ese alert nace en el WebView que quedó debajo y el gestor no
 * lo ve nunca — se quedaría mirando una pantalla que no responde. Por
 * eso el adaptador de JS revisa las precondiciones ANTES de llamar al
 * motor y devuelve el aviso como estado, que sí se pinta aquí.
 *
 * SIN MENÚ INFERIOR, a propósito: es una pantalla de tarea. Estás
 * redactando algo concreto y salir de ahí a media captura sería un
 * error, no una comodidad. Mismo criterio que Ruta y Nuevo cliente.
 */
class MensajeSheet : AppCompatActivity() {

    companion object {
        const val EXTRA_DESTINOS = "destinosJson"
        const val EXTRA_PROPOSITOS = "propositosJson"
        const val EXTRA_SELECCION = "seleccionJson"
        const val EXTRA_CONTEXTO = "contextoJson"
        const val EXTRA_CAMPOS = "camposJson"
        const val EXTRA_TEXTO = "texto"
        const val EXTRA_ACCIONES = "accionesJson"
        const val EXTRA_ESTADO = "estadoJson"

        @Volatile
        private var instanciaAbierta: MensajeSheet? = null

        /** @return si de verdad había una pantalla que repintar. JS usa
         *  esta respuesta para corregir su propia bandera. */
        fun actualizarSiEstaAbierta(datos: Bundle): Boolean {
            val inst = instanciaAbierta ?: return false
            inst.runOnUiThread {
                try {
                    inst.pintar(datos)
                } catch (e: Throwable) {
                    // Un JSON mal formado nunca debe tumbar la pantalla
                    // con el mensaje a medio redactar. Pero tampoco puede
                    // quedarse callado: antes, un fallo aquí dejaba todo
                    // igual que estaba y el gestor veía "no pasa nada",
                    // sin una sola pista. Misma corrección que ya llevaba
                    // AjustesPanelSheet.
                    inst.avisoLocal(
                        "No se pudo actualizar la pantalla: " +
                            (e.message ?: e.javaClass.simpleName)
                    )
                }
            }
            return true
        }

        fun yaEstaAbierta(): Boolean = instanciaAbierta?.estaViva() == true

        fun cerrarSiEstaAbierta() {
            instanciaAbierta?.runOnUiThread { instanciaAbierta?.finish() }
        }
    }

    private lateinit var filaDestinos: LinearLayout
    private lateinit var filaPropositos: LinearLayout
    private lateinit var contextoTitulo: TextView
    private lateinit var contextoDetalle: TextView
    private lateinit var camposPrincipales: LinearLayout
    private lateinit var btnOpciones: MaterialButton
    private lateinit var btnGenerar: MaterialButton
    private lateinit var estado: TextView
    private lateinit var tarjetaResultado: View
    private lateinit var preview: EditText
    private lateinit var btnEnviar: MaterialButton
    private lateinit var btnGuardar: MaterialButton
    private lateinit var btnCopiar: MaterialButton
    private lateinit var debug: TextView

    private var destinos = JSONArray()
    private var propositos = JSONArray()
    private var destinoSel = ""
    private var propositoSel = ""
    private var campos = JSONArray()
    private var vivosPrincipales: List<MensajeCampos.CampoVivo> = emptyList()

    /** true mientras JS está hablando con el modelo. */
    private var generando = false

    /** El guardián que suelta el botón si JS no contesta. Se cancela al
     *  llegar la respuesta y al morir la pantalla. */
    private var guardianGenerar: Runnable? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        // Esta pantalla no pasa por ShellNav.instalar(), así que
        // engancha aquí el seguimiento de actividades. Sin saber qué
        // pantalla está encima, las hojas se muestran detrás de ella.
        ShellNav.seguirActividades(this)

        // setTheme() ANTES de super.onCreate() — mismo orden ya
        // verificado en las cinco pantallas anteriores.
        setTheme(R.style.Theme_ConvAU)
        super.onCreate(savedInstanceState)
        setContentView(R.layout.ms_mensaje)
        instanciaAbierta = this

        filaDestinos = findViewById(R.id.msDestinos)
        filaPropositos = findViewById(R.id.msPropositos)
        contextoTitulo = findViewById(R.id.msContextoTitulo)
        contextoDetalle = findViewById(R.id.msContextoDetalle)
        camposPrincipales = findViewById(R.id.msCamposPrincipales)
        btnOpciones = findViewById(R.id.msBtnOpciones)
        btnGenerar = findViewById(R.id.msBtnGenerar)
        estado = findViewById(R.id.msEstado)
        tarjetaResultado = findViewById(R.id.msResultadoCard)
        preview = findViewById(R.id.msPreview)
        btnEnviar = findViewById(R.id.msBtnEnviar)
        btnGuardar = findViewById(R.id.msBtnGuardar)
        btnCopiar = findViewById(R.id.msBtnCopiar)
        debug = findViewById(R.id.msDebug)

        findViewById<MaterialToolbar>(R.id.msToolbar).setNavigationOnClickListener { finish() }

        btnOpciones.setOnClickListener { abrirOpciones() }
        btnGenerar.setOnClickListener { generar() }
        btnEnviar.setOnClickListener { emitirTexto("msgEnviar") }
        btnGuardar.setOnClickListener { emitirTexto("msgGuardar") }
        btnCopiar.setOnClickListener { copiar() }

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
            Traza.anota("MensajeSheet.onNewIntent", err)
        }
    }

    private fun pintar(datos: Bundle) {
        destinos = leerArray(datos.getString(EXTRA_DESTINOS))
        propositos = leerArray(datos.getString(EXTRA_PROPOSITOS))
        campos = leerArray(datos.getString(EXTRA_CAMPOS))

        val sel = leerObjeto(datos.getString(EXTRA_SELECCION))
        destinoSel = sel.optString("destino", "")
        propositoSel = sel.optString("proposito", "")

        MensajeCampos.pintarSelector(this, filaDestinos, destinos, destinoSel) { v ->
            emitirCombo(v, propositoSel)
        }
        MensajeCampos.pintarSelector(this, filaPropositos, propositos, propositoSel) { v ->
            emitirCombo(destinoSel, v)
        }

        val ctx = leerObjeto(datos.getString(EXTRA_CONTEXTO))
        contextoTitulo.text = ctx.optString("titulo", "—")
        val detalle = ctx.optString("detalle", "")
        contextoDetalle.visibility = if (detalle.isBlank()) View.GONE else View.VISIBLE
        contextoDetalle.text = detalle

        vivosPrincipales = MensajeCampos.pintar(this, camposPrincipales, campos, principales = true)

        val cuantasOpciones = contarNoPrincipales()
        btnOpciones.visibility = if (cuantasOpciones == 0) View.GONE else View.VISIBLE
        btnOpciones.text = "Opciones de generación · $cuantasOpciones"

        val est = leerObjeto(datos.getString(EXTRA_ESTADO))
        generando = est.optBoolean("generando", false)
        // JS contestó: el guardián ya no hace falta y se retira.
        if (!generando) guardianGenerar?.let { btnGenerar.removeCallbacks(it) }
        val aviso = est.optString("aviso", "")
        estado.visibility = if (aviso.isBlank()) View.GONE else View.VISIBLE
        estado.text = aviso
        btnGenerar.isEnabled = !generando
        btnGenerar.text = if (generando) "Generando…" else "Generar mensaje"

        val linea = est.optString("debug", "")
        debug.visibility = if (linea.isBlank()) View.GONE else View.VISIBLE
        debug.text = linea

        val texto = datos.getString(EXTRA_TEXTO) ?: ""
        // No se pisa lo que el gestor está escribiendo: solo se
        // sobrescribe cuando el texto que llega es realmente otro.
        if (texto.isNotBlank() && texto != preview.text?.toString()) preview.setText(texto)
        tarjetaResultado.visibility = if (texto.isBlank()) View.GONE else View.VISIBLE

        val acc = leerObjeto(datos.getString(EXTRA_ACCIONES))
        btnEnviar.visibility = if (acc.optBoolean("enviar", false)) View.VISIBLE else View.GONE
        btnGuardar.visibility = if (acc.optBoolean("guardar", false)) View.VISIBLE else View.GONE
        // Copiar siempre está: aunque el envío no aplique, el texto
        // tiene que poder salir de aquí.
        btnCopiar.visibility = View.VISIBLE
    }

    private fun contarNoPrincipales(): Int {
        var n = 0
        for (i in 0 until campos.length()) {
            if (campos.optJSONObject(i)?.optBoolean("principal", false) == false) n++
        }
        return n
    }

    private fun abrirOpciones() {
        val hoja = MensajeOpcionesSheet.nueva(campos.toString())
        hoja.alAplicar = { valores -> guardarValoresOpciones(valores) }
        // Sin mirar el resultado, "Opciones" no hacía nada y no decía
        // nada cuando la app venía de segundo plano.
        if (!ShellNav.mostrarUnaSola(supportFragmentManager, "opcionesMensaje", hoja)) {
            avisoLocal("Las opciones no se pudieron abrir en este momento. Toca otra vez.")
        }
    }

    /**
     * Los valores elegidos en la hoja se escriben de vuelta en el
     * esquema. Así, al reabrirla, los chips salen donde el gestor los
     * dejó, y al generar se manda todo junto.
     */
    private fun guardarValoresOpciones(valores: JSONObject) {
        // ── ANTES SOLO MIRABA LA RAÍZ, Y AHÍ SE PERDÍA TODO ────────────
        // Este bucle recorría `campos` a un solo nivel. Pero desde que
        // hay grupos plegables, la mayoría de los controles vive DENTRO
        // de uno: extension, solucion, lineas, contexto, montoManual y
        // atraso están en `grupoCifras` y `grupoAfinar`.
        //
        // MensajeCampos los pintaba bien y `valores()` los devolvía bien
        // —el fallo no estaba ahí—, pero al escribirlos de vuelta al
        // esquema no se encontraba su clave y se descartaban en silencio.
        // De ahí a JS ya no llegaba nada.
        //
        // El síntoma en la calle: el gestor elegía "Detallado", la
        // pantalla lo mostraba marcado, y el mensaje salía en normal.
        // Los únicos controles que funcionaban eran los tres de la raíz
        // —situación, objetivo y presión—, que son justo los que sí se
        // veían responder.
        aplicarValores(campos, valores)
        btnOpciones.text = "Opciones de generación · ${contarNoPrincipales()}"

        // ── Y SE LE AVISA A JS, QUE ES LO QUE FALTABA ─────────────────
        // Hasta aquí, "Aplicar" solo escribía en la copia local del
        // esquema. JS nunca se enteraba, así que _iaExtension seguía en
        // 'normal'. Y en cuanto JS repintaba por cualquier motivo,
        // mandaba un esquema nuevo armado desde SU estado —el viejo— y
        // pintar() lo sobrescribía entero:
        //
        //     campos = leerArray(datos.getString(EXTRA_CAMPOS))
        //
        // Ese es el síntoma que se ve en la calle: eliges Detallado,
        // das Aplicar, la hoja se cierra y los chips vuelven solos a lo
        // de antes. No era la hoja: era JS repintando encima.
        //
        // Se usa el mismo camino que ya funciona para msgCombo.
        // ── EL PAQUETE VA COMPLETO, NO SOLO LA HOJA ──────────────────
        // _msgAplicar en JS reconstruye la pantalla entera desde lo que
        // recibe: lo que no viene, lo BORRA. Mandar solo los valores de
        // la hoja dejaba fuera nombre y teléfono, que viven en la
        // pantalla principal, y el gestor tenía que volver a teclearlos
        // cada vez que tocaba Aplicar.
        //
        // Se arma igual que en generar(): primero los principales de la
        // pantalla, luego los del esquema entrando en los grupos.
        val completo = MensajeCampos.valores(vivosPrincipales)
        recogerValores(campos, completo)

        val datos = JSObject()
        datos.put("valoresJson", completo.toString())
        val envio = MensajeSheetPlugin.emitirEvento("msgOpciones", datos)
        if (envio != MensajeSheetPlugin.ENVIADO) {
            avisoLocal("La app no recibió las opciones ($envio). Ciérrala y vuelve a abrirla.")
        }
    }

    /** Junta los valores del esquema para mandarlos, entrando en los grupos. */
    private fun recogerValores(lista: JSONArray, destino: JSONObject) {
        for (i in 0 until lista.length()) {
            val campo = lista.optJSONObject(i) ?: continue
            if (campo.optString("tipo", "") == "grupo") {
                campo.optJSONArray("campos")?.let { recogerValores(it, destino) }
                continue
            }
            if (campo.optBoolean("principal", false)) continue
            val clave = campo.optString("clave", "")
            if (clave.isBlank()) continue
            try {
                destino.put(clave, campo.opt("valor") ?: "")
            } catch (err: Throwable) {
                Traza.anota("MensajeSheet.recogerValores", err)
            }
        }
    }

    /** Escribe los valores en el esquema, entrando en los grupos. */
    private fun aplicarValores(lista: JSONArray, valores: JSONObject) {
        for (i in 0 until lista.length()) {
            val campo = lista.optJSONObject(i) ?: continue
            if (campo.optString("tipo", "") == "grupo") {
                campo.optJSONArray("campos")?.let { aplicarValores(it, valores) }
                continue
            }
            if (campo.optBoolean("principal", false)) continue
            val clave = campo.optString("clave", "")
            if (clave.isBlank() || !valores.has(clave)) continue
            try {
                campo.put("valor", valores.get(clave))
            } catch (err: Throwable) {
                Traza.anota("MensajeSheet.aplicarValores", err)
            }
        }
    }

    private fun generar() {
        if (generando) return
        val valores = MensajeCampos.valores(vivosPrincipales)
        // Se suman los de la hoja de opciones, que viven en el esquema.
        // ENTRANDO EN LOS GRUPOS: este bucle también era plano, igual que
        // el de guardarValoresOpciones, así que aunque el esquema tuviera
        // el valor no salía de aquí. Los dos sitios tenían el mismo fallo
        // y hacía falta arreglar los dos: uno guarda y el otro manda.
        recogerValores(campos, valores)

        // ═══ SIN ESTO, GENERAR NO GENERA ═══
        // Toda la redacción vive en JS. Con esta Activity al frente,
        // Capacitor durmió el WebView y el evento msgGenerar se encola
        // sin ejecutarse: la pantalla se queda en "Generando…" hasta que
        // el gestor va atrás, cierra ventanas y vuelve — y ahí funciona,
        // porque al volver el WebView despierta y suelta lo encolado.
        //
        // ShellNav ya lo despierta en cada cambio de pantalla; esto es la
        // segunda red, por si se durmió entre medias.
        ShellNav.despertarWebView()

        generando = true
        btnGenerar.isEnabled = false
        btnGenerar.text = "Generando…"

        // ── GUARDIÁN: el botón se suelta solo ─────────────────────────
        // Todo el desbloqueo dependía de que JS contestara con
        // generando:false. Si esa respuesta no llega —el puente cayó, la
        // app venía de segundo plano, el WebView se recicló—, el botón
        // se queda muerto y la única salida es cerrar la pantalla y
        // volver a entrar, perdiendo el mensaje a medio hacer.
        //
        // 45 s: más que el tope de JS (40 s), para que gane el aviso
        // bueno cuando sí llega y este solo actúe si de verdad no hubo
        // ninguno.
        // Se guarda para poder CANCELARLO. Sin esto, el Runnable seguía
        // en la cola aunque la pantalla ya se hubiera cerrado, sujetando
        // vistas muertas y disparando sobre una Activity destruida.
        guardianGenerar?.let { btnGenerar.removeCallbacks(it) }
        guardianGenerar = Runnable {
            if (generando && estaViva()) {
                generando = false
                btnGenerar.isEnabled = true
                btnGenerar.text = "Generar mensaje"
                avisoLocal("No hubo respuesta. Revisa la señal y toca Generar otra vez.")
            }
        }
        btnGenerar.postDelayed(guardianGenerar, 45000L)
        estado.visibility = View.GONE

        val datos = JSObject()
        datos.put("destino", destinoSel)
        datos.put("proposito", propositoSel)
        datos.put("valoresJson", valores.toString())

        // Si el evento no sale, hay que DESHACER el bloqueo aquí mismo:
        // JS nunca va a contestar con generando:false, y la pantalla se
        // quedaría en "Generando…" con el botón muerto y sin salida.
        val envio = MensajeSheetPlugin.emitirEvento("msgGenerar", datos)
        if (envio != MensajeSheetPlugin.ENVIADO) {
            generando = false
            btnGenerar.isEnabled = true
            btnGenerar.text = "Generar mensaje"
            avisoLocal("La app no recibió la acción ($envio). Cierra la pantalla y vuelve a abrirla.")
        }
    }

    /**
     * Escribe en la franja de estado sin pasar por JS. Es el único aviso
     * que no depende del puente — que es justo lo que hace falta cuando
     * el puente es el que falló.
     */
    internal fun avisoLocal(texto: String) {
        try {
            estado.visibility = View.VISIBLE
            estado.text = texto
        } catch (err: Throwable) {
            Traza.anota("MensajeSheet.avisoLocal", err)
        }
    }

    private fun emitirCombo(destino: String, proposito: String) {
        val datos = JSObject()
        datos.put("destino", destino)
        datos.put("proposito", proposito)
        // Se manda también lo escrito en los campos de la pantalla: al
        // cambiar de propósito, lo que el cliente contestó sigue siendo
        // lo mismo y volver a teclearlo sería absurdo.
        datos.put("valoresJson", MensajeCampos.valores(vivosPrincipales).toString())
        val envio = MensajeSheetPlugin.emitirEvento("msgCombo", datos)
        if (envio != MensajeSheetPlugin.ENVIADO) {
            avisoLocal("La app no recibió el cambio ($envio). Cierra la pantalla y vuelve a abrirla.")
        }
    }

    private fun emitirTexto(evento: String) {
        val texto = preview.text?.toString()?.trim().orEmpty()
        if (texto.isBlank()) {
            Snackbar.make(preview, "No hay mensaje todavía.", Snackbar.LENGTH_SHORT).show()
            return
        }
        val datos = JSObject()
        datos.put("texto", texto)
        datos.put("destino", destinoSel)
        datos.put("proposito", propositoSel)
        val envio = MensajeSheetPlugin.emitirEvento(evento, datos)
        if (envio != MensajeSheetPlugin.ENVIADO) {
            avisoLocal("La app no recibió la acción ($envio). El mensaje NO salió. Cópialo antes de cerrar.")
        }
    }

    /**
     * Copiar es una acción de sistema operativo pura, sin lógica de
     * negocio en medio — mismo criterio ya aplicado con Llamar en Hoy
     * y Cartera.
     */
    private fun copiar() {
        val texto = preview.text?.toString()?.trim().orEmpty()
        if (texto.isBlank()) return
        try {
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("Mensaje Conv·AU", texto))
            Snackbar.make(preview, "Mensaje copiado", Snackbar.LENGTH_SHORT).show()
        } catch (err: Throwable) {
            Traza.anota("MensajeSheet.copiar", err)
        }
    }

    private fun leerArray(s: String?): JSONArray =
        try { JSONArray(s ?: "[]") } catch (_: Throwable) { JSONArray() }

    private fun leerObjeto(s: String?): JSONObject =
        try { JSONObject(s ?: "{}") } catch (_: Throwable) { JSONObject() }

    override fun onDestroy() {
        // btnGenerar es lateinit: si Android mata la pantalla mientras
        // todavía arranca, onDestroy puede correr ANTES de que se le
        // asigne, y tocarlo aquí lanzaría UninitializedPropertyAccess.
        // Raro, pero es justo el caso en que la app ya va mal y un cierre
        // limpio importa más.
        if (::btnGenerar.isInitialized) {
            guardianGenerar?.let { btnGenerar.removeCallbacks(it) }
        }
        guardianGenerar = null
        if (instanciaAbierta === this) {
            instanciaAbierta = null
            // Sin vigilar el resultado: la pantalla ya se va.
            MensajeSheetPlugin.emitirEvento("msgCerrada", JSObject())
        }
        super.onDestroy()
    }

    fun estaViva(): Boolean = !isFinishing && !isDestroyed


}
