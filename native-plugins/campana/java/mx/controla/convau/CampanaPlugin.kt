package mx.controla.convau

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * ═══════════════════════════════════════════════════════════════════
 * CampanaPlugin — el puente entre el conteo que calcula JS y la campana
 * que dibuja Kotlin
 * ═══════════════════════════════════════════════════════════════════
 *
 * CONTRATO, EN DOS DIRECCIONES
 *
 *   JS  →  Kotlin   setPendientes({ n })
 *                   Cada vez que cambia el espejo de /compromisos, JS
 *                   manda cuántos pendientes hay para hoy. Kotlin no
 *                   cuenta nada: no sabe qué es "pendiente de hoy" ni
 *                   debe saberlo. `JS calcula, Kotlin presenta`.
 *
 *   Kotlin  →  JS   evento "campanaTocada"
 *                   El gestor tocó la campana. JS decide qué abrir.
 *
 * POR QUÉ EL CONTEO VIAJA Y NO SE CALCULA AQUÍ
 * "Pendiente de hoy" incluye reglas que van a cambiar: los que se
 * pasaron de fecha cuentan, los cerrados no, y en el paso 5 entrará el
 * cierre automático de las 23:59. Si esa lógica viviera en Kotlin habría
 * que recompilar el APK para tocarla — y las tres reglas ya están
 * escritas y probadas en compromisos.js.
 *
 * QUÉ PASA SI JS NUNCA LLAMA
 * La campana se queda en cero y por lo tanto oculta. Es el modo correcto
 * de fallar: sin datos no se inventa una alerta.
 */
@CapacitorPlugin(name = "Campana")
class CampanaPlugin : Plugin() {

    override fun load() {
        super.load()
        // Se engancha una sola vez, al cargar el plugin. CampanaNav no
        // conoce a Capacitor y no debe: solo sabe que al tocarla hay que
        // avisar a alguien.
        CampanaNav.onTocada = {
            notifyListeners("campanaTocada", JSObject())
        }
    }

    @PluginMethod
    fun setPendientes(call: PluginCall) {
        val n = call.getInt("n") ?: 0
        CampanaNav.actualizar(n)
        call.resolve()
    }
}
