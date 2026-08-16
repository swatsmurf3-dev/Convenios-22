package mx.controla.convau

import android.content.Intent
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Plugin de la pantalla AGENDA — pieza #4 del orden de migración.
 * Mismo patrón que HoySheetPlugin y CarteraSheetPlugin: Activity vía
 * Intent, repintado en vez de apilado, y JS dueño de todo el cálculo.
 *
 * ─────────────────────────────────────────────────────────────────
 * CONTRATO DE DATOS — JS calcula TODO, Kotlin solo presenta
 * ─────────────────────────────────────────────────────────────────
 *
 * Aquí esa regla pesa más que en ninguna otra pantalla, porque el
 * calendario es puro cálculo de fechas: qué día está seleccionado, qué
 * 14 días muestra la franja, qué mes está en la rejilla y quién cae en
 * cada día de la semana. TODO eso ya vive en JS (calSelectedDate,
 * calStripStart, calMonth, calYear) y esta Activity NO guarda una
 * segunda copia: al tocar un día emite el evento y espera el JSON de
 * vuelta. Dos calendarios en dos lenguajes se desincronizan siempre.
 *
 * mostrarAgenda(), parámetros:
 *
 *   cabeceraJson: string (JSON)
 *     { tituloFranja: "Agosto 2026",   // mes de la franja visible
 *       mesTitulo: "Agosto 2026" }     // mes de la rejilla completa
 *
 *   franjaJson: string (JSON) — SIEMPRE 14 días, en orden:
 *     [ { fechaKey: "2026-08-01",      // clave que vuelve en el evento
 *         dow: "Vie", num: "1",
 *         conteo: 12,                  // clientes con ese día de pago
 *         vencido: true,               // alguno de ellos está vencido
 *         esHoy: true, esSeleccionado: true } ]
 *
 *   seccionesJson: string (JSON) — MISMO formato que Hoy, a propósito:
 *     la lista del día reutiliza HoyAdapter tal cual, para que un
 *     cliente se vea idéntico en Hoy y en Agenda. Ver HoySheetPlugin.kt
 *     para el detalle campo por campo de BoletoJson.
 *
 *   vacioJson: string (JSON) o "" — día sin cobros programados.
 *
 *   mesJson: string (JSON) — 42 celdas (6 semanas), incluidas las del
 *     mes anterior y siguiente para cuadrar la rejilla:
 *     [ { fechaKey: "" si es de otro mes, num: "31", otroMes: true,
 *         esHoy: false, conteo: 0, vencido: false } ]
 *
 * actualizarAgenda() — mismo contrato completo. Se reenvía en cada
 *   cambio de Firebase Y en cada navegación de fecha: la pantalla no
 *   adivina, repinta lo que JS le mande.
 *
 * cerrarAgenda() — la cierra desde fuera (cerrar sesión, por ejemplo),
 *   igual que cerrarHoy() y cerrarCartera().
 *
 * Eventos Kotlin -> JS:
 *   "agendaDia"       {fechaKey} — se tocó un día de la franja
 *   "agendaSaltarDia" {fechaKey} — se tocó un día de la rejilla del mes
 *                                  (mueve también la franja)
 *   "agendaSemana"    {dias}     — -7 o 7
 *   "agendaHoy"       {}         — botón "Hoy"
 *   "agendaMes"       {delta}    — -1 o 1 en la rejilla
 *   "cobrarCliente"   {clienteId} — mismo camino que window.cobroRapido()
 *   "verFichaCliente" {clienteId}
 *   "agendaCerrada"   {}          — se cerró con atrás
 */
@CapacitorPlugin(name = "AgendaSheetPlugin")
class AgendaSheetPlugin : Plugin() {

    companion object {
        /**
         * Misma limitación de plataforma que Hoy, Cartera y Ruta: la
         * Activity está fuera del ciclo de vida del plugin y no hay
         * forma oficial de alcanzarla desde ahí. Se limpia en
         * handleOnDestroy().
         */
        private var instanciaActiva: AgendaSheetPlugin? = null

        fun emitirEvento(evento: String, datos: JSObject) {
            instanciaActiva?.notifyListeners(evento, datos)
        }
    }

    override fun load() {
        super.load()
        instanciaActiva = this
    }

    override fun handleOnDestroy() {
        if (instanciaActiva === this) instanciaActiva = null
        super.handleOnDestroy()
    }

    @PluginMethod
    fun mostrarAgenda(call: PluginCall) {
        val act = activity
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir Agenda: actividad no compatible.")
            return
        }

        val cabeceraJson = call.getString("cabeceraJson")
        if (cabeceraJson.isNullOrBlank()) {
            call.reject("No se pudo abrir Agenda: falta la cabecera ya calculada.")
            return
        }

        // Ya abierta: se repinta. Sin esto, cada toque en la pestaña
        // apilaría otra Activity y el botón atrás tendría que
        // recorrerlas todas — mismo caso ya corregido en Hoy.
        if (AgendaSheet.yaEstaAbierta()) {
            AgendaSheet.actualizarSiEstaAbierta(
                cabeceraJson,
                call.getString("franjaJson") ?: "[]",
                call.getString("seccionesJson") ?: "[]",
                call.getString("vacioJson") ?: "",
                call.getString("mesJson") ?: "[]"
            )
            call.resolve()
            return
        }

        // Payload grande fuera del Intent (límite del Binder, ver AgendaSheet.datosPendientes).
        AgendaSheet.datosPendientes = AgendaSheet.Datos(
            cabeceraJson = cabeceraJson,
            franjaJson = call.getString("franjaJson") ?: "[]",
            seccionesJson = call.getString("seccionesJson") ?: "[]",
            vacioJson = call.getString("vacioJson") ?: "",
            mesJson = call.getString("mesJson") ?: "[]"
        )
        val intent = Intent(act, AgendaSheet::class.java).apply {
        }

        // Doble toque: la misma pantalla no se lanza dos veces
        // seguidas mientras la primera todavía arranca.
        if (!ShellNav.puedeLanzar("AgendaSheet")) { call.resolve(); return }

        try {
            act.startActivity(intent)
            call.resolve()
        } catch (e: Throwable) {
            call.reject("Error al abrir Agenda: ${e.message}")
        }
    }

    @PluginMethod
    fun actualizarAgenda(call: PluginCall) {
        val cabeceraJson = call.getString("cabeceraJson")
        if (cabeceraJson.isNullOrBlank()) {
            call.reject("Falta la cabecera actualizada.")
            return
        }
        AgendaSheet.actualizarSiEstaAbierta(
            cabeceraJson,
            call.getString("franjaJson") ?: "[]",
            call.getString("seccionesJson") ?: "[]",
            call.getString("vacioJson") ?: "",
            call.getString("mesJson") ?: "[]"
        )
        call.resolve()
    }

    @PluginMethod
    fun cerrarAgenda(call: PluginCall) {
        AgendaSheet.cerrarSiEstaAbierta()
        call.resolve()
    }
}
