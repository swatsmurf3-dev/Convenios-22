package mx.controla.convau

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * AvisosPlugin — la puerta de JS a AvisosNativos (v417).
 *
 * configurar({manana, noche}) → {activo}. JS lo llama al arrancar y cada
 * vez que el gestor cambia un interruptor en Ajustes → Avisos. Con
 * {activo:true}, JS deja de programar 9001 y 9002 con LocalNotifications
 * (ver window.__avisosNativos en index.html); con {activo:false}
 * (AvisosNativos.ACTIVO apagado, o un fallo aquí) sigue como siempre.
 *
 * No toca interfaz, así que no necesita volver al hilo principal: la
 * sincronización está en AvisosNativos. Resuelve siempre.
 */
@CapacitorPlugin(name = "AvisosPlugin")
class AvisosPlugin : Plugin() {

    override fun load() {
        super.load()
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
            o.put("activo", AvisosNativos.configurar(context, manana, noche))
        } catch (t: Throwable) {
            // Si Kotlin no pudo, que JS siga programando como antes: un
            // aviso doble es mejor que ninguno.
            Traza.anota("AvisosPlugin.configurar", t)
            o.put("activo", false)
            o.put("error", t.javaClass.simpleName + ": " + (t.message ?: ""))
        }
        call.resolve(o)
    }
}
