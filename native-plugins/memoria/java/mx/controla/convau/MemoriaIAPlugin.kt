package mx.controla.convau

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * MemoriaIAPlugin — la puerta de JS a MemoriaIA (v418). La usa
 * www/ia-memoria.js; ver allí el porqué de la copia en memoria y del
 * respaldo en localStorage.
 *
 *   · leerTodo() → {datos: {clave: texto}, migrado, gestor}. JS lo pide
 *     UNA vez al cargar y desde ahí lee de su copia, sin esperar.
 *   · escribir({cambios: {clave: texto | null}, migrado?, gestor?}) →
 *     {ok, n}. null borra la clave. JS junta las escrituras de una vuelta
 *     en una sola llamada.
 *
 * Siempre resuelve o rechaza con el motivo: una promesa colgada dejaría
 * a JS esperando la copia para siempre (y leyendo de localStorage, que
 * está al día, pero sin saber por qué).
 */
@CapacitorPlugin(name = "MemoriaIA")
class MemoriaIAPlugin : Plugin() {

    companion object {
        @Volatile private var instancia: MemoriaIAPlugin? = null

        /**
         * v419: lo que Kotlin escribió en MemoriaIA sin pasar por JS (la hoja
         * Mensaje de Kotlin: lo que devuelve el servidor y el turno al
         * enviar). Evento 'memoriaCambio' {cambiosJson: {clave: texto|null}}:
         * www/ia-memoria.js lo pone en su copia y en localStorage. Callado:
         * con el WebView apagado nadie escucha, y JS lo lee todo al cargar.
         */
        fun avisarCambios(cambios: Map<String, String?>) {
            if (cambios.isEmpty()) return
            val inst = instancia ?: return
            // Sin oyente (JS aún no carga, o WebView apagado): JS lo lee todo
            // de MemoriaIA al cargar, no se pierde nada.
            if (!inst.tieneOyentes("memoriaCambio")) {
                Traza.anota("MemoriaIAPlugin.avisarCambios", "sin oyente: " + cambios.size + " cambio(s) quedan solo en MemoriaIA")
                return
            }
            try {
                val d = JSObject()
                d.put("cambiosJson", JsonJs.stringify(cambios))
                inst.notifyListeners("memoriaCambio", d)
            } catch (t: Throwable) {
                Traza.anota("MemoriaIAPlugin.avisarCambios", t)
            }
        }
    }

    /** hasListeners() es protegido en Plugin: así lo usa el companion (misma receta que MensajeSheetPlugin). */
    fun tieneOyentes(evento: String): Boolean = hasListeners(evento)

    override fun load() {
        super.load()
        instancia = this
    }

    override fun handleOnDestroy() {
        if (instancia === this) instancia = null
        super.handleOnDestroy()
    }

    @PluginMethod
    fun leerTodo(call: PluginCall) {
        try {
            val datos = JSObject()
            for ((k, v) in MemoriaIA.todo(context)) datos.put(k, v)
            val o = JSObject()
            o.put("datos", datos)
            o.put("migrado", MemoriaIA.migrado(context))
            o.put("gestor", MemoriaIA.gestor(context))
            call.resolve(o)
        } catch (t: Throwable) {
            Traza.anota("MemoriaIAPlugin.leerTodo", t)
            call.reject("No se pudo leer la memoria nativa: " + t.javaClass.simpleName + ": " + (t.message ?: ""))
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
                    // Lo que no sea texto (null incluido) borra: JS solo
                    // manda texto o null.
                    cambios[k] = if (v is String) v else null
                }
            }
            val m = call.data.opt("migrado")
            val g = call.data.opt("gestor")
            val n = MemoriaIA.aplicar(
                context, cambios,
                if (m is Boolean) m else null,
                if (g is String) g else null
            )
            val o = JSObject()
            o.put("ok", true)
            o.put("n", n)
            call.resolve(o)
        } catch (t: Throwable) {
            Traza.anota("MemoriaIAPlugin.escribir", t)
            call.reject("No se pudo escribir la memoria nativa: " + t.javaClass.simpleName + ": " + (t.message ?: ""))
        }
    }
}
