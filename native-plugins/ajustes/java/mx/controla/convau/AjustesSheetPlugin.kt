package mx.controla.convau

import android.content.Intent
import android.os.Bundle
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Plugin de la pantalla AJUSTES — pieza #6, la última.
 *
 * ─────────────────────────────────────────────────────────────────
 * CONTRATO DE DATOS — JS decide todo, Kotlin solo presenta
 * ─────────────────────────────────────────────────────────────────
 *
 * Kotlin no guarda ninguna preferencia, no escribe en localStorage, no
 * habla con Firebase y no sabe qué hace ninguna de las filas. Recibe
 * una lista ya armada, la pinta, y devuelve qué se tocó.
 *
 * ── LA LISTA ──
 *
 * mostrarAjustes({ elementosJson })
 *
 *   elementosJson: arreglo PLANO, en el orden final de pantalla:
 *
 *     { tipo:"seccion", titulo:"Cartera" }
 *
 *     { tipo:"fila",
 *       clave:"zonas",             // vuelve tal cual en el evento
 *       icono:"zonas",             // nombre lógico, ver AjustesAdapter
 *       titulo:"Gestionar zonas",
 *       sub:"4 zonas activas",
 *       navega:true,               // pinta el chevron
 *       tocable:true,              // false = fila informativa
 *       confirmar:"¿Cambiar de gestor?…",   // opcional
 *       boton:{ texto:"Vaciar", clave:"vaciarMemoria",
 *               confirmar:"…" } }           // opcional
 *
 * actualizarAjustes() — mismo contrato; repinta sin apilar Activity.
 * cerrarAjustes() — la cierra desde fuera. Es lo que se usa cuando una
 *   fila lleva a otra pantalla (Cartera, Mensaje) o a un panel del
 *   HTML que todavía no es nativo: la nativa se quita de encima para
 *   que se vea lo que hay debajo.
 *
 * ── LOS PANELES ──
 *
 * mostrarPanel({ panel, titulo, camposJson, mensajeJson })
 *
 *   panel: identificador que vuelve en cada evento ("zonas", "firma"…)
 *   camposJson: el esquema de campos — ver AjustesCampos.kt:
 *     [ { tipo:"nota"|"dato"|"mono"|"texto"|"switch"|"chips"|
 *              "boton"|"filas", … } ]
 *   mensajeJson: { texto:"Guardado.", tono:"ok"|"error"|"aviso"|"" }
 *   subirNivel:  "1" si volver significa subir un nivel dentro del
 *     mismo panel (hoy solo el detalle de un día del historial de
 *     rutas); "" si volver es cerrar. Con "" la flecha y el botón de
 *     atrás cierran SIN preguntar a JS: así un puente que no estuviera
 *     escuchando no puede dejar al gestor encerrado en el panel.
 *
 * actualizarPanel() — mismo contrato. Es como llega el resultado de
 *   guardar, y también como el historial de rutas cambia de la lista
 *   de días al detalle de un día: es otro esquema, no otra pantalla.
 *
 * cerrarPanel() — lo cierra desde fuera.
 *
 * ── EVENTOS Kotlin -> JS ──
 *
 *   "ajFila"         { clave, valor }        se tocó una fila o su botón
 *   "ajCerrada"      { }
 *   "ajAccion"       { panel, clave, valor, valoresJson }
 *   "ajVolver"       { panel, clave:"", valor:"", valoresJson }
 *   "ajPanelCerrado" { panel }
 *
 * `valoresJson` trae SIEMPRE lo capturado en pantalla al momento del
 * evento, no solo del campo tocado: JS no puede leer el DOM de una
 * Activity, y sin eso un guardado perdería lo escrito en los demás
 * campos.
 *
 * Las confirmaciones ("¿seguro que quieres borrar la zona?") las
 * muestra Kotlin con un AlertDialog nativo. NO es cosmético: la
 * Activity está encima del WebView y un confirm() del navegador
 * quedaría dibujado debajo, invisible, con la pantalla esperando una
 * respuesta que nunca llega.
 */
@CapacitorPlugin(name = "AjustesSheetPlugin")
class AjustesSheetPlugin : Plugin() {

    companion object {
        private var instanciaActiva: AjustesSheetPlugin? = null

        /**
         * DIAGNÓSTICO (11-ago-2026). Emitir era una sola línea que, si
         * fallaba, no dejaba rastro: `instanciaActiva?.notify…` con el
         * puente caído simplemente no hace nada, en silencio. En campo eso
         * se ve como una pantalla que se queda pensando para siempre — sin
         * error, sin aviso, sin forma de saber por dónde se perdió.
         *
         * Ahora devuelve QUÉ pasó, para que quien llama pueda decirlo en
         * pantalla. Son tres estados bien distintos y cada uno se arregla
         * en un lugar diferente:
         *   · SIN_PUENTE  — no hay instancia del plugin: el WebView que la
         *                   hospeda se destruyó.
         *   · SIN_OYENTE  — hay puente, pero JS nunca registró ese evento.
         *   · ENVIADO     — salió; si igual no pasa nada, el problema está
         *                   del lado de JS.
         */
        const val SIN_PUENTE = "SIN_PUENTE"
        const val SIN_OYENTE = "SIN_OYENTE"
        const val ENVIADO = "ENVIADO"

        fun emitirEvento(evento: String, datos: JSObject): String {
            // Todo lo que se emite espera que JS conteste, y JS no corre
            // con el WebView dormido — que es justo el estado en que lo
            // deja Capacitor cuando una pantalla nativa está al frente.
            ShellNav.despertarWebView()
            val inst = instanciaActiva ?: return SIN_PUENTE
            if (!inst.tieneOyentes(evento)) return SIN_OYENTE
            inst.notifyListeners(evento, datos)
            return ENVIADO
        }
    }

    /** hasListeners() es protegido en Plugin; esto solo lo deja usable
     *  desde el companion de arriba. */
    fun tieneOyentes(evento: String): Boolean = hasListeners(evento)

    override fun load() {
        // El WebView del puente, para que ShellNav pueda despertarlo
        // cuando una pantalla nativa pase al frente. Basta con que lo
        // registre un plugin; se hace en todos por si cambia el orden de
        // carga o se retira alguno.
        ShellNav.registrarWebView(bridge?.getWebView())
        // Y se arranca el seguimiento de Activities desde YA, no cuando
        // se abra la primera pantalla que lo pedía. Es lo que despierta
        // el WebView en cada cambio de pantalla, y sin él la app se
        // queda muda en cuanto una Activity nativa toma el frente.
        activity?.let { ShellNav.seguirActividades(it) }
        super.load()
        instanciaActiva = this
        // v419: Ajustes y Mensajes desde Kotlin (la barra los abre sin JS).
        try {
            AjustesNativos.instalar(context)
        } catch (e: Throwable) {
            Traza.anota("AjustesSheetPlugin.load", e)
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // v419 — AJUSTES DESDE KOTLIN (AjustesNativos.ACTIVO)
    // ═══════════════════════════════════════════════════════════════
    // Con el interruptor encendido la lista y los paneles los arma Kotlin.
    // JS pregunta modo() al cargar y, en vez de armar su contrato, pide
    // abrirNativo(). Si JS llega a mandar su contrato antes de saberlo,
    // mostrarAjustes lo ignora y abre la de Kotlin: no hay dos dueños.
    // Los paneles que todavía son de JS (AjustesNativos.panelDeJs) siguen
    // entrando por mostrarPanel como en la v418.

    /** {ajustes, centro}: qué arma Kotlin. */
    @PluginMethod
    fun modo(call: PluginCall) {
        val o = JSObject()
        o.put("ajustes", AjustesNativos.ACTIVO)
        o.put("centro", AjustesNativos.ACTIVO && CentroEnvioNativo.ACTIVO)
        call.resolve(o)
    }

    /** JS pide la lista ({destino: 'ajustes'|'mensajes'}); la arma Kotlin. */
    @PluginMethod
    fun abrirNativo(call: PluginCall) {
        ShellNav.enPrincipal {
            val act = ShellNav.activityVisible() ?: activity
            if (act == null) {
                call.reject("No se pudo abrir Ajustes: no hay pantalla activa.")
                return@enPrincipal
            }
            if (AjustesNativos.abrirLista(act, call.getString("destino") ?: ShellNav.TAB_AJUSTES)) call.resolve()
            else call.reject("No se pudo abrir Ajustes desde Kotlin (ver la traza nativa).")
        }
    }

    /** JS contesta `ajPideDiagnosticoJs` con sus textos del diagnóstico. */
    @PluginMethod
    fun entregarDiagnosticoJs(call: PluginCall) {
        try {
            @Suppress("UNCHECKED_CAST")
            val datos = JsonPuro.leerONulo(call.getString("datosJson")) as? Map<String, Any?>
            AjustesNativos.recibirDiagnosticoJs(datos)
            call.resolve()
        } catch (e: Throwable) {
            Traza.anota("AjustesSheetPlugin.entregarDiagnosticoJs", e)
            call.reject("No se pudo leer el diagnóstico de JS: " + (e.message ?: e.javaClass.simpleName))
        }
    }

    override fun handleOnDestroy() {
        if (instanciaActiva === this) instanciaActiva = null
        super.handleOnDestroy()
    }

    private fun bundleLista(call: PluginCall): Bundle = Bundle().apply {
        putString(AjustesSheet.EXTRA_ELEMENTOS, call.getString("elementosJson") ?: "[]")
        putString(AjustesSheet.EXTRA_TITULO, call.getString("titulo") ?: "Ajustes")
        putString(AjustesSheet.EXTRA_TAB, call.getString("tab") ?: "ajustes")
    }

    private fun bundlePanel(call: PluginCall): Bundle = Bundle().apply {
        putString(AjustesPanelSheet.EXTRA_PANEL, call.getString("panel") ?: "")
        putString(AjustesPanelSheet.EXTRA_TITULO, call.getString("titulo") ?: "")
        putString(AjustesPanelSheet.EXTRA_CAMPOS, call.getString("camposJson") ?: "[]")
        putString(AjustesPanelSheet.EXTRA_MENSAJE, call.getString("mensajeJson") ?: "{}")
        putString(AjustesPanelSheet.EXTRA_SUBIR, call.getString("subirNivel") ?: "")
        putString(AjustesPanelSheet.EXTRA_SOLO_MENSAJE, call.getString("soloMensaje") ?: "")
    }

    @PluginMethod
    fun mostrarAjustes(call: PluginCall) {
        ShellNav.enPrincipal { mostrarAjustesEnPrincipal(call) }
    }

    private fun mostrarAjustesEnPrincipal(call: PluginCall) {
        val act = activity
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir Ajustes: actividad no compatible.")
            return
        }

        // v419: la lista es de Kotlin; lo que mandó JS no se pinta.
        if (AjustesNativos.ACTIVO) {
            val destino = call.getString("tab") ?: ShellNav.TAB_AJUSTES
            if (AjustesNativos.abrirLista(ShellNav.activityVisible() ?: act, destino)) call.resolve()
            else call.reject("No se pudo abrir Ajustes desde Kotlin (ver la traza nativa).")
            return
        }

        val datos = bundleLista(call)

        // Ya abierta: se repinta en vez de apilar otra Activity — mismo
        // caso ya corregido en Hoy, Cartera, Agenda y Mensaje.
        if (AjustesSheet.yaEstaAbierta()) {
            AjustesSheet.actualizarSiEstaAbierta(datos)
            // El destino no se lanza: ya estaba vivo y se repinta.
            // Sin esto, la pantalla que iba saliendo se quedaria
            // puesta los 1,2 s del reloj. Ver salida 5 en ShellNav.
            ShellNav.destinoRepintadoEnSitio()
            call.resolve()
            return
        }

        // Doble toque: la misma pantalla no se lanza dos veces
        // seguidas mientras la primera todavía arranca.
        if (!ShellNav.puedeLanzar("AjustesSheet")) { call.resolve(); return }

        try {
            act.startActivity(Intent(act, AjustesSheet::class.java).putExtras(datos).apply {
                // ═══ SIN ESTO SE APILAN ═══
                // La barra de abajo navega entre estas pantallas todo el
                // día. Con un startActivity normal, CADA toque crea una
                // Activity nueva y la deja en la pila: se acumulan
                // invisibles detrás y al retroceder salen todas de golpe.
                //
                // REORDER_TO_FRONT mueve al frente la que ya existe en vez
                // de crear otra. Es el mismo patrón que NativeSheetPlugin
                // ya usaba para la ficha; a estas cinco nunca se les puso.
                addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            })
            call.resolve()
        } catch (e: Throwable) {
            call.reject("Error al abrir Ajustes: ${e.message}")
        }
    }

    @PluginMethod
    fun actualizarAjustes(call: PluginCall) {
        ShellNav.enPrincipal { actualizarAjustesEnPrincipal(call) }
    }

    private fun actualizarAjustesEnPrincipal(call: PluginCall) {
        // v419: con la lista de Kotlin, JS ya no la repinta (lo hace Kotlin).
        if (AjustesNativos.ACTIVO) {
            AjustesNativos.repintarLista()
            call.resolve()
            return
        }
        AjustesSheet.actualizarSiEstaAbierta(bundleLista(call))
        call.resolve()
    }

    @PluginMethod
    fun cerrarAjustes(call: PluginCall) {
        ShellNav.enPrincipal { cerrarAjustesEnPrincipal(call) }
    }

    private fun cerrarAjustesEnPrincipal(call: PluginCall) {
        AjustesSheet.cerrarSiEstaAbierta()
        call.resolve()
    }

    @PluginMethod
    fun mostrarPanel(call: PluginCall) {
        ShellNav.enPrincipal { mostrarPanelEnPrincipal(call) }
    }

    private fun mostrarPanelEnPrincipal(call: PluginCall) {
        val act = activity
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir el panel: actividad no compatible.")
            return
        }

        // v419: solo los paneles que todavía arma JS entran por aquí.
        val panelJs = call.getString("panel") ?: ""
        if (AjustesNativos.ACTIVO && !AjustesNativos.panelDeJs(panelJs)) {
            Traza.anota("AjustesSheetPlugin.mostrarPanel", "JS pidió «$panelJs», que ya arma Kotlin: se ignora")
            call.resolve()
            return
        }

        val datos = bundlePanel(call)

        if (AjustesPanelSheet.yaEstaAbierta()) {
            AjustesPanelSheet.actualizarSiEstaAbierta(datos)
            call.resolve()
            return
        }

        // Doble toque: la misma pantalla no se lanza dos veces
        // seguidas mientras la primera todavía arranca.
        if (!ShellNav.puedeLanzar("AjustesPanelSheet")) { call.resolve(); return }

        try {
            act.startActivity(Intent(act, AjustesPanelSheet::class.java).putExtras(datos).apply {
                // ═══ SIN ESTO SE APILAN ═══
                // La barra de abajo navega entre estas pantallas todo el
                // día. Con un startActivity normal, CADA toque crea una
                // Activity nueva y la deja en la pila: se acumulan
                // invisibles detrás y al retroceder salen todas de golpe.
                //
                // REORDER_TO_FRONT mueve al frente la que ya existe en vez
                // de crear otra. Es el mismo patrón que NativeSheetPlugin
                // ya usaba para la ficha; a estas cinco nunca se les puso.
                addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            })
            call.resolve()
        } catch (e: Throwable) {
            call.reject("Error al abrir el panel: ${e.message}")
        }
    }

    @PluginMethod
    fun actualizarPanel(call: PluginCall) {
        ShellNav.enPrincipal { actualizarPanelEnPrincipal(call) }
    }

    private fun actualizarPanelEnPrincipal(call: PluginCall) {
        // v419: JS solo repinta los paneles que todavía son suyos.
        if (AjustesNativos.ACTIVO && !AjustesNativos.panelDeJs(call.getString("panel") ?: "")) {
            call.resolve()
            return
        }
        AjustesPanelSheet.actualizarSiEstaAbierta(bundlePanel(call))
        call.resolve()
    }

    @PluginMethod
    fun cerrarPanel(call: PluginCall) {
        ShellNav.enPrincipal { cerrarPanelEnPrincipal(call) }
    }

    private fun cerrarPanelEnPrincipal(call: PluginCall) {
        AjustesPanelSheet.cerrarSiEstaAbierta()
        call.resolve()
    }

    /**
     * AVISO EN FRANJA CON ACCIÓN — el Snackbar de Android.
     *
     * POR QUÉ HACÍA FALTA: la app confirmaba las cosas de dos maneras,
     * y ninguna era la de Android. Con una franja de texto fija dentro
     * del panel, que se queda ahí hasta que algo la reemplace; o con un
     * AlertDialog, que exige tocar "Aceptar" para seguir. Para "ya
     * quedó, ¿lo deshago?" el idioma de Android es el Snackbar: aparece
     * abajo, trae UNA acción, y se va solo sin que nadie lo cierre.
     *
     * La acción no la decide Kotlin: JS manda la clave y la recibe de
     * vuelta por el mismo evento ajAccion que ya usan todos los botones
     * de los paneles, así que no hay un camino nuevo que mantener.
     *
     * Sale sobre la Activity que de verdad está arriba, no sobre
     * MainActivity — misma corrección que ya obligó a existir
     * ShellNav.activityVisible().
     */
    @PluginMethod
    fun avisar(call: PluginCall) {
        ShellNav.enPrincipal { avisarEnPrincipal(call) }
    }

    private fun avisarEnPrincipal(call: PluginCall) {
        val texto = call.getString("texto") ?: ""
        if (texto.isBlank()) { call.resolve(); return }
        val act = ShellNav.activityVisible() ?: activity
        if (act == null) { call.resolve(); return }
        val accion = call.getString("accion") ?: ""
        val claveAccion = call.getString("claveAccion") ?: ""
        val panel = call.getString("panel") ?: ""
        val largo = call.getBoolean("largo", false) == true
        act.runOnUiThread {
            try {
                val raiz = act.findViewById<android.view.View>(android.R.id.content)
                val barra = com.google.android.material.snackbar.Snackbar.make(
                    raiz,
                    texto,
                    if (largo) com.google.android.material.snackbar.Snackbar.LENGTH_LONG
                    else com.google.android.material.snackbar.Snackbar.LENGTH_SHORT
                )
                if (accion.isNotBlank() && claveAccion.isNotBlank()) {
                    barra.setAction(accion) {
                        val datos = JSObject()
                        datos.put("panel", panel)
                        datos.put("clave", claveAccion)
                        datos.put("valor", "")
                        datos.put("valoresJson", "{}")
                        emitirEvento("ajAccion", datos)
                    }
                    barra.setActionTextColor(
                        androidx.core.content.ContextCompat.getColor(act, R.color.cau_primary)
                    )
                }
                barra.show()
            } catch (err: Throwable) {
                // Un aviso que no se puede pintar no debe tumbar la acción
                // que ya se completó: el trabajo real ya se hizo del lado
                // de JS antes de llamar aquí.
                Traza.anota("AjustesSheetPlugin.avisar", err)
            }
        }
        call.resolve()
    }

    /**
     * ABRIR WHATSAPP CON EL MENSAJE YA ESCRITO — para el Centro de envío.
     *
     * En el HTML esto era window.open(wa.me/...). Desde el panel nativo
     * eso no sirve: el WebView está DEBAJO de esta Activity, y una
     * ventana que abre una página que nadie está viendo es exactamente
     * el tipo de fallo silencioso que ya costó dos correcciones en esta
     * pantalla (el confirm() invisible, el <input type="file"> fuera de
     * alcance). Aquí el Intent sale de la Activity que de verdad está
     * arriba, igual que en llamarCliente()/abrirWhatsapp() de Cartera.
     *
     * Kotlin NO decide a quién le toca ni qué dice el mensaje: JS ya
     * resolvió las dos cosas y manda el número formateado y el texto
     * final. Esto solo abre la app.
     */
    @PluginMethod
    fun abrirWhatsapp(call: PluginCall) {
        ShellNav.enPrincipal { abrirWhatsappEnPrincipal(call) }
    }

    private fun abrirWhatsappEnPrincipal(call: PluginCall) {
        val telefono = call.getString("telefono")
        if (telefono.isNullOrBlank()) {
            call.reject("Falta el número de teléfono.")
            return
        }
        val act = ShellNav.activityVisible() ?: activity
        if (act == null) {
            call.reject("No se pudo abrir WhatsApp: no hay pantalla activa.")
            return
        }
        try {
            val texto = android.net.Uri.encode(call.getString("texto") ?: "")
            val intent = Intent(
                Intent.ACTION_VIEW,
                android.net.Uri.parse("https://wa.me/$telefono?text=$texto")
            )
            act.startActivity(intent)
            call.resolve()
        } catch (e: Throwable) {
            call.reject("No se pudo abrir WhatsApp: ${e.message}")
        }
    }
}
