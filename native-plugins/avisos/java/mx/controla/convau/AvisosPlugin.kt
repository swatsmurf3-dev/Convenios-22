package mx.controla.convau

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * AvisosPlugin — la puerta de JS a AvisosNativos (v417).
 *
 *   · configurar({manana, noche}) → {activo, motivo}. JS lo llama al
 *     arrancar y cada vez que el gestor cambia un interruptor en Ajustes
 *     → Avisos. Guarda los interruptores y reprograma.
 *   · estado() → {activo, motivo}. JS lo pregunta cada vez que va a
 *     programar un aviso: con activo:true se hace a un lado; con
 *     activo:false (sin cartera nativa todavía, ACTIVO apagado) programa
 *     él con LocalNotifications, como siempre. No reprograma nada.
 *   · Evento "avisosTomados": Kotlin acaba de tomar los avisos (su
 *     primera cartera en este arranque). JS cancela los suyos al oírlo.
 *
 * No toca interfaz, así que no necesita volver al hilo principal: la
 * sincronización está en AvisosNativos. Resuelve siempre; si algo falla
 * contesta activo:false, que deja a JS programando (mejor duplicado que
 * mudo).
 */
@CapacitorPlugin(name = "AvisosPlugin")
class AvisosPlugin : Plugin() {

    companion object {
        const val EVENTO_TOMADOS = "avisosTomados"

        /** Para emitir desde AvisosNativos, que no tiene la instancia. */
        @Volatile private var instancia: AvisosPlugin? = null

        /** Ver Traza.emitir: devuelve ENVIADO, SIN_PUENTE o SIN_OYENTE. */
        fun emitirTomados(): String {
            val inst = instancia
            return Traza.emitir(EVENTO_TOMADOS, inst?.instanciaViva() == true, inst?.tieneOyentes(EVENTO_TOMADOS) == true) {
                inst?.notifyListeners(EVENTO_TOMADOS, JSObject())
            }
        }
    }

    fun tieneOyentes(evento: String): Boolean = hasListeners(evento)
    fun instanciaViva(): Boolean = bridge != null

    override fun load() {
        super.load()
        instancia = this
        // Al arrancar la app: guarda el applicationContext (lo usa la
        // lectura de Firebase para reprogramar) y reprograma con lo que
        // haya. Sin cartera todavía, no cambia nada.
        try {
            AvisosNativos.iniciar(context)
        } catch (t: Throwable) {
            Traza.anota("AvisosPlugin.load", t)
        }
    }

    @PluginMethod
    fun configurar(call: PluginCall) {
        val o = JSObject()
        try {
            val manana = call.getBoolean("manana", false) ?: false
            val noche = call.getBoolean("noche", false) ?: false
            val e = AvisosNativos.configurar(context, manana, noche)
            o.put("activo", e.aCargo)
            o.put("motivo", e.motivo)
        } catch (t: Throwable) {
            // Si Kotlin no pudo, que JS siga programando como antes.
            Traza.anota("AvisosPlugin.configurar", t)
            o.put("activo", false)
            o.put("motivo", "error en Kotlin")
            o.put("error", t.javaClass.simpleName + ": " + (t.message ?: ""))
        }
        call.resolve(o)
    }

    @PluginMethod
    fun estado(call: PluginCall) {
        val o = JSObject()
        try {
            val e = AvisosNativos.estado()
            o.put("activo", e.aCargo)
            o.put("motivo", e.motivo)
        } catch (t: Throwable) {
            Traza.anota("AvisosPlugin.estado", t)
            o.put("activo", false)
            o.put("motivo", "error en Kotlin")
            o.put("error", t.javaClass.simpleName + ": " + (t.message ?: ""))
        }
        call.resolve(o)
    }
}
