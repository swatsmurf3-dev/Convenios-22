package mx.controla.convau

import android.app.Activity
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * ═══════════════════════════════════════════════════════════════════
 * CampanaPlugin — el puente entre los pendientes que calcula JS y lo
 * que dibuja Kotlin: la campana (paso 3) y el panel del día (paso 4)
 * ═══════════════════════════════════════════════════════════════════
 *
 * CONTRATO, EN DOS DIRECCIONES
 *
 *   JS  →  Kotlin   setPendientes({ n, panelJson })
 *                   Cada vez que cambia el espejo de /compromisos, JS
 *                   manda cuántos pendientes hay para hoy (n, para el
 *                   globo de la campana) y el contenido completo del
 *                   panel, ya calculado y ya formateado (panelJson).
 *                   Kotlin no cuenta nada ni formatea nada:
 *                   `JS calcula, Kotlin presenta`.
 *
 *                   panelJson: string (JSON)
 *                     { n: 3,
 *                       abiertos:  [ ItemJson… ],   // en el orden a pintar
 *                       resueltos: [ ItemJson… ] }  // los cerrados HOY
 *
 *                   ItemJson:
 *                     { key, clienteKey, tipo: "pago"|"nota",
 *                       nombre, tipoTxt, cuandoTxt,   // "Hoy · 10:00"
 *                       montoTxt,                     // "$500" o ""
 *                       nota, telefono,               // tel vacío = sin botón Llamar
 *                       diaPagoTxt,                   // "Su día de pago: Viernes" o ""
 *                       vencido: bool,                // pinta el borde rojo
 *                       abierto: bool,
 *                       estadoTxt,                    // "Se pasó"|"Cumplió"|"No cumplió"|"Venció"|""
 *                       estadoCierre }                // qué estado manda "No cumplió":
 *                                                     // 'incumplido' (pago) o 'vencido' (nota).
 *                                                     // Lo decide JS; Kotlin solo lo devuelve.
 *
 *   Kotlin  →  JS   evento "panelAccion" { accion, key, clienteKey, estado }
 *                     accion: 'cerrar' | 'reabrir' | 'escribir' | 'ficha'
 *                   El gestor tocó un botón del panel. JS hace el
 *                   trabajo real (Firebase, abrir generador, abrir
 *                   ficha) y responde con setPendientes actualizado.
 *
 *                   evento "campanaTocada" {} — SOLO como respaldo: se
 *                   emite si el panel nativo no pudo abrirse, y JS
 *                   abre entonces el modal HTML de siempre. Toda
 *                   pantalla nativa del proyecto conserva su
 *                   equivalente HTML como red de seguridad; este es el
 *                   del panel.
 *
 *   JS  →  Kotlin   avisar({ texto })
 *                   Un Toast nativo. Existe porque cuando el panel
 *                   está abierto el WebView queda DEBAJO: un alert()
 *                   de JS se dibujaría invisible y el fallo parecería
 *                   que "no pasó nada" — el mismo motivo por el que
 *                   AjustesPanelSheet usa diálogos nativos.
 *
 * POR QUÉ EL CONTEO Y EL CONTENIDO VIAJAN Y NO SE CALCULAN AQUÍ
 * "Pendiente de hoy" incluye reglas que van a cambiar: los que se
 * pasaron de fecha cuentan, los cerrados no, y en el paso 5 entrará el
 * cierre automático de las 23:59. Si esa lógica viviera en Kotlin habría
 * que recompilar el APK para tocarla — y las tres reglas ya están
 * escritas y probadas en compromisos.js.
 *
 * QUÉ PASA SI JS NUNCA LLAMA
 * La campana se queda en cero y por lo tanto oculta, y el panel sin
 * datos pinta "Nada pendiente hoy". Es el modo correcto de fallar: sin
 * datos no se inventa una alerta.
 *
 * DESDE LA v418 (PendientesDirectos, EspejoPendientes, AvisosCompromisos)
 * Kotlin arma lo mismo que JS con los compromisos y la cartera que lee el
 * SDK nativo (PendientesContrato) y lo compara con cada setPendientes y
 * abrir/actualizarPendientesCliente. Con la compuerta abierta pinta él,
 * resuelve los botones y programa los avisos; lo de JS se compara y no
 * se pinta encima. Con la compuerta cerrada, todo lo de arriba sigue
 * igual. Lo nuevo del contrato:
 *   JS → Kotlin   setPendientes({ …, datosListos })  si lo de JS ya sale
 *                   de datos de verdad (si no, no se compara).
 *                 configurarAvisos({ encendido }) → { activo, motivo }
 *                   JS pregunta antes de programar los avisos de
 *                   compromisos (y le pasa el interruptor de Ajustes).
 *   Kotlin → JS   "pendientesPideDatos"  que JS vuelva a mandar lo suyo.
 *                 "avisosCompromisosTomados"  Kotlin tomó los avisos:
 *                   JS cancela los suyos.
 * Y el toque de un aviso que publicó Kotlin llega en el Intent del
 * MainActivity (load y handleOnNewIntent).
 */
@CapacitorPlugin(name = "Campana")
class CampanaPlugin : Plugin() {

    companion object {
        /**
         * Misma limitación de plataforma que HoySheetPlugin y
         * RutaSheetPlugin — ver el comentario largo ahí: no hay forma
         * de tener la instancia del plugin dentro de una Activity
         * separada, así que el panel emite sus eventos a través de
         * este puente estático.
         */
        private var instanciaActiva: CampanaPlugin? = null

        /**
         * Antes emitía a ciegas: con el puente caído o sin oyente en JS,
         * el contador de la campana simplemente no cambiaba y no había
         * forma de saber por qué. Ahora devuelve qué pasó.
         */
        fun emitirEvento(evento: String, datos: JSObject): String {
            // Todo lo que se emite espera que JS conteste, y JS no corre
            // con el WebView dormido — que es justo el estado en que lo
            // deja Capacitor cuando una pantalla nativa está al frente.
            ShellNav.despertarWebView()
            val inst = instanciaActiva
            return Traza.emitir(evento, inst != null, inst?.tieneOyentes(evento) == true) {
                inst?.notifyListeners(evento, datos)
            }
        }
    }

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
        // Al tocar la campana se abre el panel nativo en Compose sobre
        // la pantalla actual. Si eso truena —la Activity no quedó
        // declarada en el manifest, o el runtime de Compose no cargó—
        // se avisa a JS y el modal HTML de siempre toma el relevo. El
        // gestor nunca se queda con una campana que no responde.
        CampanaNav.onTocada = { act ->
            try {
                PanelPendientesSheet.abrir(act)
            } catch (e: Throwable) {
                // Antes esto emitía a ciegas: si JS no escuchaba ese evento,
                // el botón simplemente no hacía nada y nadie se enteraba.
                val estado1 = Traza.emitir("campanaTocada", instanciaViva(), tieneOyentes("campanaTocada")) {
                    notifyListeners("campanaTocada", JSObject())
                }
                if (estado1 != Traza.ENVIADO) {
                    Traza.avisa("campanaTocada", "No se pudo abrir los pendientes. " + Traza.explicar(estado1))
                }
            }
        }
        // v418: la campana, los paneles y los avisos de compromisos desde
        // Kotlin, y el toque de un aviso que abrió la app.
        try { PendientesDirectos.iniciar(context) } catch (e: Throwable) { Traza.anota("CampanaPlugin.load", e) }
        try { PendientesDirectos.alTocarAviso(activity?.intent, activity) } catch (e: Throwable) { Traza.anota("CampanaPlugin.load", e) }
    }

    /** La app ya estaba viva y se tocó un aviso de compromiso de Kotlin (v418). */
    override fun handleOnNewIntent(intent: Intent) {
        super.handleOnNewIntent(intent)
        try { PendientesDirectos.alTocarAviso(intent, activity) } catch (e: Throwable) { Traza.anota("CampanaPlugin.nuevoIntent", e) }
    }

    /**
     * La Activity desde la que hay que lanzar una pantalla nueva.
     *
     * `activity` a secas es la del puente de Capacitor —MainActivity,
     * la del WebView— y casi nunca es la que el gestor está viendo:
     * encima suele haber Hoy, Cartera o Ficha. Lanzar desde ahí mete la
     * pantalla nueva en un sitio equivocado de la pila, y al cerrarla
     * aparece el WebView en lugar de la pantalla nativa de la que se
     * venía.
     *
     * Es el MISMO fallo que ya corrigió NativeSheetPlugin en v92 con
     * actividadDestino(), y por eso se resuelve igual. Que haya vuelto a
     * aparecer aquí es señal de que conviene copiar el patrón sin
     * pensarlo cada vez que una pantalla nativa abra otra.
     */
    private fun actividadDestino(): Activity? {
        // Mismo criterio que NativeSheetPlugin: el respaldo al
        // MainActivity solo vale si de verdad es lo que se está viendo.
        // Colgar algo a una pantalla tapada lo deja invisible y vivo.
        val visible = ShellNav.activityVisible()
        if (visible != null) return visible
        val base = activity ?: return null
        return if (!base.isFinishing && !base.isDestroyed && ShellNav.esLaDeArriba(base)) base
               else null
    }

    override fun handleOnDestroy() {
        if (instanciaActiva === this) instanciaActiva = null
        super.handleOnDestroy()
    }

    @PluginMethod
    fun setPendientes(call: PluginCall) {
        ShellNav.enPrincipal { setPendientesEnPrincipal(call) }
    }

    private fun setPendientesEnPrincipal(call: PluginCall) {
        val n = call.getInt("n") ?: 0
        // panelJson es opcional a propósito: un JS viejo que solo mande
        // n sigue moviendo la campana, y un APK viejo que reciba
        // panelJson simplemente lo ignora. Las dos mitades pueden
        // desfasarse una versión sin romperse.
        val panelJson = call.getString("panelJson")
        // v418: PendientesDirectos lo compara y decide quién pinta; con su
        // interruptor apagado devuelve false y se pinta como siempre.
        val datosListos = if (call.data.has("datosListos")) call.getBoolean("datosListos", true) else null
        val tomado = try {
            PendientesDirectos.deJsPanel(n, panelJson, datosListos)
        } catch (e: Throwable) {
            Traza.anota("CampanaPlugin.setPendientes", e)
            false
        }
        if (!tomado) {
            CampanaNav.actualizar(n)
            if (!panelJson.isNullOrBlank()) {
                PanelPendientesSheet.recibirDatos(panelJson)
            }
        }
        call.resolve()
    }

    /**
     * JS pide abrir el panel, opcionalmente directo en el detalle de un
     * pendiente. Lo llama el toque de una notificación: el destino debe
     * ser el mismo que tocar ese renglón en la lista.
     *
     * Si abrir() truena, se rechaza la llamada y JS cae al modal HTML —
     * el mismo respaldo que ya tiene la campana. El gestor nunca toca
     * una notificación y se queda sin nada.
     */
    @PluginMethod
    fun abrirPanel(call: PluginCall) {
        ShellNav.enPrincipal { abrirPanelEnPrincipal(call) }
    }

    private fun abrirPanelEnPrincipal(call: PluginCall) {
        val key = call.getString("key") ?: ""
        val act = actividadDestino()
        if (act == null) { call.reject("sin actividad"); return }
        act.runOnUiThread {
            try {
                PanelPendientesSheet.abrir(act, key)
                call.resolve()
            } catch (e: Throwable) {
                call.reject("no se pudo abrir el panel")
            }
        }
    }

    /**
     * JS pide abrir los pendientes de UN cliente, con la lista ya
     * calculada y formateada dentro de datosJson.
     *
     * El payload viaja por aquí y NO en el Intent: es el mismo límite
     * del Binder que obligó a los companion object en Hoy y Cartera.
     * Aquí la lista es corta, pero la regla se respeta igual para no
     * dejar una excepción que alguien copie después.
     *
     * Si abrir() truena, se rechaza y JS cae al modal HTML de siempre.
     */
    @PluginMethod
    fun abrirPendientesCliente(call: PluginCall) {
        ShellNav.enPrincipal { abrirPendientesClienteEnPrincipal(call) }
    }

    private fun abrirPendientesClienteEnPrincipal(call: PluginCall) {
        val json = call.getString("datosJson") ?: ""
        val act = actividadDestino()
        if (act == null) { call.reject("sin actividad"); return }
        act.runOnUiThread {
            try {
                // v418: con la compuerta abierta abre con lo que arma
                // Kotlin; si no, con lo de JS. Compara siempre.
                PendientesDirectos.abrirClienteDeJs(act, json)
                call.resolve()
            } catch (e: Throwable) {
                call.reject("no se pudo abrir la pantalla de pendientes")
            }
        }
    }

    /** Contenido nuevo para la pantalla de pendientes del cliente, si
     *  está abierta. Se llama tras cada cambio del nodo. */
    @PluginMethod
    fun actualizarPendientesCliente(call: PluginCall) {
        ShellNav.enPrincipal { actualizarPendientesClienteEnPrincipal(call) }
    }

    private fun actualizarPendientesClienteEnPrincipal(call: PluginCall) {
        val json = call.getString("datosJson") ?: ""
        if (json.isNotBlank()) {
            // v418: PendientesDirectos lo compara y, si la pantalla es de
            // Kotlin, no lo pinta encima. Si truena, el camino de siempre.
            try {
                PendientesDirectos.deJsCliente(json)
            } catch (e: Throwable) {
                Traza.anota("CampanaPlugin.actualizarPendientesCliente", e)
                PendientesClienteSheet.recibirDatos(json)
            }
        }
        call.resolve()
    }

    /**
     * v418 · JS pregunta ANTES de programar los avisos de compromisos, y
     * de paso le pasa el interruptor de Ajustes → Avisos. {activo:true}:
     * los tiene Kotlin (AvisosCompromisos) y JS solo cancela los suyos.
     * No toca pantalla: no hace falta el hilo principal. Resuelve siempre;
     * si algo falla contesta activo:false y JS programa como antes.
     */
    @PluginMethod
    fun configurarAvisos(call: PluginCall) {
        val o = JSObject()
        try {
            val e = AvisosCompromisos.configurar(context, call.getBoolean("encendido", false) ?: false)
            o.put("activo", e.aCargo)
            o.put("motivo", e.motivo)
        } catch (t: Throwable) {
            Traza.anota("CampanaPlugin.configurarAvisos", t)
            o.put("activo", false)
            o.put("motivo", "error en Kotlin")
            o.put("error", t.javaClass.simpleName + ": " + (t.message ?: ""))
        }
        call.resolve(o)
    }

    @PluginMethod
    fun avisar(call: PluginCall) {
        ShellNav.enPrincipal { avisarEnPrincipal(call) }
    }

    private fun avisarEnPrincipal(call: PluginCall) {
        val texto = call.getString("texto") ?: ""
        if (texto.isNotBlank()) {
            // Handler del hilo principal y no runOnUiThread de la
            // Activity del bridge: cuando el panel está abierto esa
            // Activity puede estar detenida, y el contexto de
            // aplicación basta para un Toast.
            Handler(Looper.getMainLooper()).post {
                try {
                    Toast.makeText(context, texto, Toast.LENGTH_LONG).show()
                } catch (err: Throwable) {
                    Traza.anota("CampanaPlugin.avisar", err)
                }
            }
        }
        call.resolve()
    }

    /** hasListeners() es protegido: esto lo deja usable desde Traza. */
    fun tieneOyentes(evento: String): Boolean = hasListeners(evento)

    /** Si el puente sigue vivo. */
    private fun instanciaViva(): Boolean = bridge != null

}
