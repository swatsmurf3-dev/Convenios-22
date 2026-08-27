package mx.controla.convau

import android.app.Activity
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
        CampanaNav.actualizar(n)
        // panelJson es opcional a propósito: un JS viejo que solo mande
        // n sigue moviendo la campana, y un APK viejo que reciba
        // panelJson simplemente lo ignora. Las dos mitades pueden
        // desfasarse una versión sin romperse.
        val panelJson = call.getString("panelJson")
        if (!panelJson.isNullOrBlank()) {
            PanelPendientesSheet.recibirDatos(panelJson)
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
                PendientesClienteSheet.abrir(act, json)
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
        if (json.isNotBlank()) PendientesClienteSheet.recibirDatos(json)
        call.resolve()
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
