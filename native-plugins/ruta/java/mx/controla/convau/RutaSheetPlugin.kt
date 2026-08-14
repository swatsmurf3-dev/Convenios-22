package mx.controla.convau

import android.content.Intent
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Plugin de la pantalla Ruta — tercera pieza nativa de la migración,
 * después del piloto (ficha de cliente) y Login.
 *
 * DIFERENCIA DE ARQUITECTURA respecto a Login y al piloto: Ruta se
 * lanza como una Activity completa (Intent + startActivity), NO como
 * un BottomSheetDialogFragment con .show(). La razón es MapView de
 * MapLibre: su documentación oficial exige reenviar TODOS los eventos
 * de ciclo de vida (onCreate, onStart, onResume, onPause, onStop,
 * onDestroy, onSaveInstanceState, onLowMemory) — "de lo contrario, tu
 * mapa no funciona correctamente". Un Fragment alojado dentro de la
 * misma Activity que ya tiene el WebView de Capacitor viviendo no da
 * ese control limpio; una Activity propia sí.
 *
 * Este es exactamente el patrón "Native Screen" que la documentación
 * oficial de Capacitor describe para este caso: "para presentar una
 * pantalla nativa sobre la pantalla de Capacitor usamos Intents...
 * la mayoría de las veces solo quieres presentar la Activity, dispara
 * la acción relevante" — sin necesitar startActivityForResult, porque
 * el resultado (cobros registrados, ruta cerrada) vuelve por eventos
 * de plugin, igual que en Login.
 *
 * JS ya calculó todo lo que Ruta necesita mostrar — orden por
 * proximidad, distancias, membresía — dentro de _construirRuta() y
 * _ordenarPorProximidad(). Este plugin NO recalcula nada de eso: solo
 * recibe el resultado ya armado como JSON y lo pasa a la Activity.
 *
 * mostrarRuta() — abre la pantalla de ruta con la lista ya ordenada.
 *   Parámetros esperados desde JS:
 *     paradasJson: string (JSON) — array de
 *       {clienteId, nombre, domicilio, cuotaSemanal, domLat, domLng,
 *        tipo, numCliente, zona, dist, visitado, excluido}
 *     sinUbicacionJson: string (JSON) — array de clientes sin domLat/domLng
 *     fechaKey: string — clave de Firebase de la ruta activa (_rutaFKey)
 *     zonaLabel: string — nombre de la zona si la ruta se limitó a una
 *     latCobrador/lngCobrador: double — posición GPS ya obtenida por
 *       _construirRuta(), para no volver a pedir permiso de ubicación
 *       en Kotlin cuando JS ya lo tiene.
 *
 * Evento "rutaCerrada" — el gestor tocó "Terminar ruta". JS debe hacer
 *   lo mismo que _cerrarRutaNativa() hace hoy.
 * Evento "cobroRegistrado" — {clienteId, monto} — JS debe actualizar
 *   Firebase exactamente como _cobroRapidoRuta() ya hace; este plugin
 *   NO escribe a Firebase directamente, delega siempre a JS.
 * Evento "verFichaCliente" — {clienteId} — JS debe abrir la ficha
 *   (openModal / NativeSheet.mostrarCliente), igual que el toque en el
 *   hero-parada del HTML ya hace.
 */
@CapacitorPlugin(name = "RutaSheetPlugin")
class RutaSheetPlugin : Plugin() {

    @PluginMethod
    fun mostrarRuta(call: PluginCall) {
        val act = activity
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir la ruta nativa: actividad no compatible.")
            return
        }

        val paradasJson = call.getString("paradasJson")
        if (paradasJson.isNullOrBlank()) {
            call.reject("No se pudo abrir la ruta nativa: faltan las paradas ya ordenadas.")
            return
        }

        // Payload grande fuera del Intent (límite del Binder, ver RutaSheet.datosPendientes).
        RutaSheet.datosPendientes = RutaSheet.Datos(
            paradasJson = paradasJson,
            sinUbicacionJson = call.getString("sinUbicacionJson") ?: "[]"
        )
        // Ya abierta: se repinta en vez de apilar otra. Mismo caso que
        // Cartera, y por el mismo camino: el botón del HTML puede
        // dispararse otra vez sin que nadie haya cerrado la anterior.
        if (RutaSheet.yaEstaAbierta()) {
            RutaSheet.actualizarSiEstaAbierta(
                call.getString("paradasJson") ?: "[]",
                call.getString("sinUbicacionJson") ?: "[]"
            )
            call.resolve()
            return
        }

        val intent = Intent(act, RutaSheet::class.java).apply {
            putExtra(RutaSheet.EXTRA_FECHA_KEY, call.getString("fechaKey") ?: "")
            putExtra(RutaSheet.EXTRA_ZONA_LABEL, call.getString("zonaLabel") ?: "")
            putExtra(RutaSheet.EXTRA_LAT_COBRADOR, call.getDouble("latCobrador") ?: 0.0)
            putExtra(RutaSheet.EXTRA_LNG_COBRADOR, call.getDouble("lngCobrador") ?: 0.0)
        }

        try {
            act.startActivity(intent)
            call.resolve()
        } catch (e: Throwable) {
            call.reject("Error al abrir la ruta nativa: ${e.message}")
        }
    }

    /**
     * Segunda pieza del contrato, necesaria porque JS sigue siendo dueño
     * del cálculo mientras la ruta está abierta: _rutaDerivar() en el
     * HTML recalcula membresía completa (estadoCliente, getHist, zona,
     * proximidad) cada vez que Firebase notifica un cambio vía
     * _gemRutaListen() — esa lógica NUNCA se reescribe en Kotlin.
     *
     * actualizarRuta() es lo que JS llama cada vez que ese recálculo
     * produce un resultado nuevo, para reenviarlo a la Activity ya
     * abierta — el mismo patrón que _renderRutaLista(ordenados,
     * sinUbic, snaps) en el HTML: RECIBE datos ya armados, nunca los
     * recalcula desde cero.
     */
    @PluginMethod
    fun actualizarRuta(call: PluginCall) {
        val paradasJson = call.getString("paradasJson")
        if (paradasJson.isNullOrBlank()) {
            call.reject("Faltan las paradas actualizadas.")
            return
        }
        RutaSheet.actualizarSiEstaAbierta(
            paradasJson,
            call.getString("sinUbicacionJson") ?: "[]"
        )
        call.resolve()
    }

    /**
     * Cierra la pantalla nativa desde fuera — necesario para el caso
     * donde el gestor toca "✕ Cerrar ruta" en el HTML mientras la
     * pantalla nativa sigue abierta encima: sin esto, quedaría una
     * Activity huérfana mostrando datos de una ruta que JS ya
     * considera cerrada. Si la Activity no está abierta, no hace nada
     * — no es un error, es el caso normal de "nunca se abrió" o "ya
     * se cerró sola desde su propio botón Terminar ruta".
     */
    @PluginMethod
    fun cerrarRuta(call: PluginCall) {
        RutaSheet.cerrarSiEstaAbierta()
        call.resolve()
    }

    /**
     * RutaSheet (la Activity) llama a este método estático desde su
     * propio código para notificar eventos de vuelta a JS — no hay
     * instancia directa del plugin disponible dentro de una Activity
     * separada, así que se usa el mismo patrón de "instancia activa"
     * que la propia comunidad de Capacitor usa para este caso (no hay
     * mecanismo oficial mejor: un hilo de discusión oficial del
     * proyecto confirma que ni singleton ni estático "están
     * permitidos" del modo directo, y la solución de la comunidad es
     * exactamente esta).
     *
     * Se descartó LocalBroadcastManager para actualizarRuta() por la
     * misma razón: está deprecado desde 2018 (razón oficial de Google:
     * "es un bus de eventos a nivel de aplicación entera... cualquier
     * componente puede escuchar eventos de cualquier otro"). Usar el
     * mismo patrón de referencia estática en las dos direcciones
     * (Kotlin->JS aquí, JS->Kotlin en RutaSheet.actualizarSiEstaAbierta)
     * mantiene un solo mecanismo en vez de introducir uno deprecado
     * además.
     *
     * RIESGO CONOCIDO, documentado en un issue abierto de Capacitor:
     * notifyListeners() desde fuera del ciclo de vida normal del
     * plugin puede fallar en silencio si el bridge se reconstruye
     * mientras la Activity está abierta (por ejemplo, si Android mata
     * el proceso en segundo plano). load()/handleOnDestroy() limpian
     * la referencia en los bordes conocidos del ciclo de vida del
     * plugin, pero no elimina el riesgo por completo — es una
     * limitación real de la plataforma, no de este código.
     */
    companion object {
        private var instanciaActiva: RutaSheetPlugin? = null

        fun notificar(evento: String, datos: JSObject) {
            instanciaActiva?.notifyListeners(evento, datos)
        }
    }

    override fun load() {
        super.load()
        instanciaActiva = this
    }

    override fun handleOnDestroy() {
        super.handleOnDestroy()
        if (instanciaActiva === this) instanciaActiva = null
    }
}
