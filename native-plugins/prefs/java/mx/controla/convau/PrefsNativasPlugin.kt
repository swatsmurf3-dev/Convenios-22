package mx.controla.convau

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject

/**
 * PrefsNativasPlugin — la puerta de JS a PrefsNativas (v419). La usa
 * www/prefs-nativas.js; ver allí cómo se copia localStorage sin tocar una
 * sola línea de index.html.
 *
 *   · leerTodo() → {datos: {clave: texto}, migrado}. JS lo pide UNA vez al
 *     cargar y adopta lo de aquí.
 *   · escribir({cambios: {clave: texto | null}, migrado?}) → {ok, n}.
 *   · evento 'prefsCambio' {clave, valor|null}: Kotlin escribió algo.
 *
 * Siempre resuelve o rechaza con el motivo.
 */
@CapacitorPlugin(name = "PrefsNativas")
class PrefsNativasPlugin : Plugin() {

    override fun load() {
        PrefsNativas.iniciar(context)
        PrefsNativas.alEscribirDesdeKotlin = { clave, valor ->
            val d = JSObject()
            d.put("clave", clave)
            d.put("valor", valor ?: JSONObject.NULL)
            val r = Traza.emitir("prefsCambio", true, hasListeners("prefsCambio")) {
                notifyListeners("prefsCambio", d)
            }
            // Sin oyente es normal con el WebView apagado: JS adopta al cargar.
            if (r != Traza.ENVIADO && r != Traza.SIN_OYENTE) Traza.anota("PrefsNativas.prefsCambio", r)
        }
    }

    @PluginMethod
    fun leerTodo(call: PluginCall) {
        try {
            val datos = JSObject()
            for ((k, v) in PrefsNativas.todo(context)) datos.put(k, v)
            val o = JSObject()
            o.put("datos", datos)
            o.put("migrado", PrefsNativas.migrado(context))
            call.resolve(o)
        } catch (t: Throwable) {
            Traza.anota("PrefsNativasPlugin.leerTodo", t)
            call.reject("No se pudieron leer los ajustes nativos: " + t.javaClass.simpleName + ": " + (t.message ?: ""))
        }
    }

    @PluginMethod
    fun escribir(call: PluginCall) {
        try {
            val cambios = LinkedHashMap<String, String?>()
            val c = call.data.optJSONObject("cambios")
            if (c != null) {
                val it = c.keys()
                while (it.hasNext()) {
                    val k = it.next()
                    val v = c.opt(k)
                    cambios[k] = if (v is String) v else null
                }
            }
            val m = call.data.opt("migrado")
            val n = PrefsNativas.aplicarDesdeJs(context, cambios, if (m is Boolean) m else null)
            val o = JSObject()
            o.put("ok", true)
            o.put("n", n)
            call.resolve(o)
        } catch (t: Throwable) {
            Traza.anota("PrefsNativasPlugin.escribir", t)
            call.reject("No se pudieron escribir los ajustes nativos: " + t.javaClass.simpleName + ": " + (t.message ?: ""))
        }
    }
}
