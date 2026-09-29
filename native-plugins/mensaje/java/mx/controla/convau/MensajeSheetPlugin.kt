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
 * Plugin de la pantalla MENSAJE — pieza #5 del orden de migración.
 *
 * ─────────────────────────────────────────────────────────────────
 * CONTRATO DE DATOS — JS decide qué motor corre, Kotlin solo presenta
 * ─────────────────────────────────────────────────────────────────
 *
 * Esta es la pantalla donde la regla del proyecto más protege: el
 * texto que sale de aquí llega a un deudor real a nombre de Banco
 * Azteca. Kotlin no sabe qué es una etapa, un tono ni una alternativa;
 * no arma prompts, no llama a Gemini y no valida nada de negocio.
 * Manda la combinación elegida y los valores tal cual, y el adaptador
 * de JS decide qué motor corre y con qué datos.
 *
 * mostrarMensaje(), parámetros (todos cadenas JSON):
 *
 *   destinosJson: [ {v:"cliente", l:"Este cliente"}, … ]   ¿A quién?
 *   propositosJson: [ {v:"cobrar", l:"Cobrar"}, … ]        ¿Para qué?
 *   seleccionJson: { destino:"cliente", proposito:"cobrar" }
 *
 *   contextoJson: { titulo:"María López",
 *                   detalle:"#4821 · Convenio · Vencido" }
 *
 *   camposJson: el ESQUEMA de controles que aplican a la combinación
 *     activa. Kotlin lo pinta genéricamente — ver MensajeCampos.kt:
 *     [ { tipo:"chips"|"switch"|"numero"|"texto",
 *         clave:"tono", etiqueta:"Tono", ayuda:"",
 *         principal:false,      // true = va en la pantalla, no en la hoja
 *         valor:"cercano",
 *         opciones:[{v,l}] } ]  // solo para chips
 *
 *   texto: el mensaje generado, o "" si todavía no hay.
 *
 *   accionesJson: { enviar:true, guardar:true } — qué botones aplican
 *     a esta combinación. Copiar siempre está.
 *
 *   estadoJson: { generando:false,
 *                 aviso:"Falta pegar lo que contestó el cliente.",
 *                 debug:"build … · guardrail: 0 avisos" }
 *
 *     `aviso` es donde aparecen las validaciones. Existe porque los
 *     motores avisan con alert() del navegador, y con una Activity
 *     nativa encima ese alert nace en el WebView de abajo y no se ve
 *     nunca. El adaptador valida antes de llamar al motor.
 *
 * actualizarMensaje() — mismo contrato completo. Es como llega el
 *   texto generado, porque generar es asíncrono: la pantalla queda en
 *   "Generando…" hasta que JS responde.
 *
 * cerrarMensaje() — la cierra desde fuera.
 *
 * Eventos Kotlin -> JS:
 *   "msgOpciones" {valoresJson} — un chip marcado repinta:true cambió
 *                 (hoy solo 'etapa'); JS filtra opciones y responde con
 *                 actualizar. (Faltaba en este comentario; el código
 *                 siempre la emitió — ver alCambiarChip en MensajeSheet.)
 *   "msgCombo"   {destino, proposito, valoresJson} — cambió un selector;
 *                 JS arma el esquema nuevo y responde con actualizar
 *   "msgGenerar" {destino, proposito, valoresJson}
 *   "msgEnviar"  {texto, destino, proposito} — texto YA editado a mano
 *   "msgGuardar" {texto, destino, proposito}
 *   "msgFoto"    {clave, dataUrl} — se tocó el renglón de cámara de un
 *                 campo con conFoto:true en su esquema (hoy solo
 *                 'oferta'); dataUrl ya viene reducida y lista para
 *                 Gemini. JS lee, arma el texto y responde con
 *                 actualizar — igual que si el gestor lo hubiera
 *                 tecleado.
 *   "msgCerrada" {}
 *
 * ═══ v419: LA HOJA DE KOTLIN (MensajeNativo.DESDE_KOTLIN) ═══
 * Con el interruptor encendido, mostrarMensaje NO pinta el contrato de JS:
 * lee qué pidió abrir (seleccionJson y claveCliente) y se lo pasa a
 * MensajeNativo.abrirDesdeJs, que abre la hoja con su propio esquema y ya
 * no le manda a JS ningún evento (salvo msgCerrada). Si Kotlin no puede
 * (el cliente no está en la cartera nativa), se pinta lo de JS como en la
 * v418. actualizarMensaje sobre una hoja de Kotlin contesta abierta:false
 * sin pintar nada: así JS apaga su bandera y sus avisos no la pisan.
 */
@CapacitorPlugin(name = "MensajeSheetPlugin")
class MensajeSheetPlugin : Plugin() {

    companion object {
        private var instanciaActiva: MensajeSheetPlugin? = null

        /**
         * DIAGNÓSTICO. Esto era una sola línea que, si fallaba, no dejaba
         * rastro: `instanciaActiva?.notifyListeners(...)` con el puente
         * caído simplemente no hace nada, en silencio.
         *
         * Aquí duele más que en Ajustes: generar() deshabilita el botón
         * ANTES de emitir, así que un evento que no sale deja la pantalla
         * en "Generando…" para siempre, con el botón muerto y sin una
         * sola pista de por dónde se perdió.
         *
         * Mismo contrato que AjustesSheetPlugin, para que sea el mismo
         * mensaje en las dos pantallas:
         *   · SIN_PUENTE — no hay instancia: el WebView que la hospeda
         *                  se destruyó.
         *   · SIN_OYENTE — hay puente, pero JS nunca registró ese evento.
         *   · ENVIADO    — salió.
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
     *  desde el companion de arriba. Misma receta que en Ajustes. */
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
        // v419: «Mensajes Directos» y «Asistente de respuesta» de Ajustes y de
        // la pestaña Mensajes abren la hoja de Kotlin (AjustesNativos).
        AjustesNativos.abrirMensajeLibre = { act, proposito -> MensajeNativo.abrirLibre(act, proposito) }
        super.load()
        instanciaActiva = this
    }

    override fun handleOnDestroy() {
        if (instanciaActiva === this) instanciaActiva = null
        super.handleOnDestroy()
    }

    /** Empaqueta los parámetros de la llamada en un Bundle único. */
    private fun aBundle(call: PluginCall): Bundle = Bundle().apply {
        putString(MensajeSheet.EXTRA_DESTINOS, call.getString("destinosJson") ?: "[]")
        putString(MensajeSheet.EXTRA_PROPOSITOS, call.getString("propositosJson") ?: "[]")
        putString(MensajeSheet.EXTRA_SELECCION, call.getString("seleccionJson") ?: "{}")
        putString(MensajeSheet.EXTRA_CONTEXTO, call.getString("contextoJson") ?: "{}")
        putString(MensajeSheet.EXTRA_CAMPOS, call.getString("camposJson") ?: "[]")
        putString(MensajeSheet.EXTRA_TEXTO, call.getString("texto") ?: "")
        putString(MensajeSheet.EXTRA_ACCIONES, call.getString("accionesJson") ?: "{}")
        putString(MensajeSheet.EXTRA_ESTADO, call.getString("estadoJson") ?: "{}")
    }

    @PluginMethod
    fun mostrarMensaje(call: PluginCall) {
        ShellNav.enPrincipal { mostrarMensajeEnPrincipal(call) }
    }

    private fun mostrarMensajeEnPrincipal(call: PluginCall) {
        // `activity` a secas es SIEMPRE MainActivity (Plugin.activity de
        // Capacitor), sin importar qué pantalla nativa esté de verdad
        // encima — el mismo bug ya documentado y corregido en
        // NativeSheetPlugin.kt (actividadDestino()). Aquí se había
        // quedado sin corregir (reportado en campo 18-sep-2026: "mismo
        // problema al abrir... mensajes").
        val act = ShellNav.activityVisible() ?: activity
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir Mensaje: actividad no compatible.")
            return
        }

        // v419: la hoja de Kotlin abre lo que JS pidió, con su propio esquema.
        if (MensajeNativo.DESDE_KOTLIN) {
            val sel = try { org.json.JSONObject(call.getString("seleccionJson") ?: "{}") } catch (err: Throwable) { org.json.JSONObject() }
            if (MensajeNativo.abrirDesdeJs(act, sel.optString("destino", ""), sel.optString("proposito", ""), call.getString("claveCliente"))) {
                call.resolve()
                return
            }
            Traza.anota("mensaje.mostrar", "la hoja de Kotlin no abrió (" + MensajeNativo.ultimoMotivo() + "): se pinta la de JS")
        }

        val datos = aBundle(call)

        // Ya abierta: se repinta en vez de apilar otra Activity — mismo
        // caso ya corregido en Hoy, Cartera y Agenda.
        if (MensajeSheet.yaEstaAbierta()) {
            Traza.anota("mensaje.mostrar", "repinta act=${System.identityHashCode(act)}")
            MensajeSheet.actualizarSiEstaAbierta(datos)
            call.resolve()
            return
        }

        // Doble toque: la misma pantalla no se lanza dos veces
        // seguidas mientras la primera todavía arranca.
        if (!ShellNav.puedeLanzar("MensajeSheet")) {
            Traza.anota("mensaje.mostrar", "bloqueado por puedeLanzar (doble toque)")
            call.resolve(); return
        }

        Traza.anota("mensaje.mostrar", "lanza nueva, desde act=${System.identityHashCode(act)}")
        try {
            act.startActivity(Intent(act, MensajeSheet::class.java).putExtras(datos).apply {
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
            call.reject("Error al abrir Mensaje: ${e.message}")
        }
    }

    @PluginMethod
    fun actualizarMensaje(call: PluginCall) {
        ShellNav.enPrincipal { actualizarMensajeEnPrincipal(call) }
    }

    private fun actualizarMensajeEnPrincipal(call: PluginCall) {
        // Se contesta SI HABÍA pantalla que repintar. JS lleva su propia
        // bandera `_msgAbierta`, y esa bandera se queda pegada en true
        // cuando la pantalla muere con el puente ya caído: el evento de
        // cierre no llega nunca. A partir de ahí JS manda avisos a una
        // pantalla que no existe y el gestor no ve ninguno. Con esta
        // respuesta la bandera se corrige sola.
        // v419: una hoja de Kotlin no se repinta con lo de JS.
        if (MensajeSheet.esDeKotlin()) {
            call.resolve(JSObject().apply { put("abierta", false) })
            return
        }
        val habia = MensajeSheet.actualizarSiEstaAbierta(aBundle(call))
        call.resolve(JSObject().apply { put("abierta", habia) })
    }

    @PluginMethod
    fun cerrarMensaje(call: PluginCall) {
        ShellNav.enPrincipal { cerrarMensajeEnPrincipal(call) }
    }

    private fun cerrarMensajeEnPrincipal(call: PluginCall) {
        MensajeSheet.cerrarSiEstaAbierta()
        call.resolve()
    }
}
