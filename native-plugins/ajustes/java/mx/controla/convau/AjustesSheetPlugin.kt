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
 * Plugin de la pantalla AJUSTES — pieza #6, la última.
 *
 * ─────────────────────────────────────────────────────────────────
 * CONTRATO DE DATOS — JS decide todo, Kotlin solo presenta
 * ─────────────────────────────────────────────────────────────────
 *
 * Kotlin no guarda ninguna preferencia, no escribe en localStorage, no
 * habla con Firebase y no sabe qué hace ninguna de las filas. Recibe
 * una lista ya armada, la pinta, y devuelve qué se tocó.
 *
 * ── LA LISTA ──
 *
 * mostrarAjustes({ elementosJson })
 *
 *   elementosJson: arreglo PLANO, en el orden final de pantalla:
 *
 *     { tipo:"seccion", titulo:"Cartera" }
 *
 *     { tipo:"fila",
 *       clave:"zonas",             // vuelve tal cual en el evento
 *       icono:"zonas",             // nombre lógico, ver AjustesAdapter
 *       titulo:"Gestionar zonas",
 *       sub:"4 zonas activas",
 *       navega:true,               // pinta el chevron
 *       tocable:true,              // false = fila informativa
 *       confirmar:"¿Cambiar de gestor?…",   // opcional
 *       boton:{ texto:"Vaciar", clave:"vaciarMemoria",
 *               confirmar:"…" } }           // opcional
 *
 * actualizarAjustes() — mismo contrato; repinta sin apilar Activity.
 * cerrarAjustes() — la cierra desde fuera. Es lo que se usa cuando una
 *   fila lleva a otra pantalla (Cartera, Mensaje) o a un panel del
 *   HTML que todavía no es nativo: la nativa se quita de encima para
 *   que se vea lo que hay debajo.
 *
 * ── LOS PANELES ──
 *
 * mostrarPanel({ panel, titulo, camposJson, mensajeJson })
 *
 *   panel: identificador que vuelve en cada evento ("zonas", "firma"…)
 *   camposJson: el esquema de campos — ver AjustesCampos.kt:
 *     [ { tipo:"nota"|"dato"|"mono"|"texto"|"switch"|"chips"|
 *              "boton"|"filas", … } ]
 *   mensajeJson: { texto:"Guardado.", tono:"ok"|"error"|"aviso"|"" }
 *   subirNivel:  "1" si volver significa subir un nivel dentro del
 *     mismo panel (hoy solo el detalle de un día del historial de
 *     rutas); "" si volver es cerrar. Con "" la flecha y el botón de
 *     atrás cierran SIN preguntar a JS: así un puente que no estuviera
 *     escuchando no puede dejar al gestor encerrado en el panel.
 *
 * actualizarPanel() — mismo contrato. Es como llega el resultado de
 *   guardar, y también como el historial de rutas cambia de la lista
 *   de días al detalle de un día: es otro esquema, no otra pantalla.
 *
 * cerrarPanel() — lo cierra desde fuera.
 *
 * ── EVENTOS Kotlin -> JS ──
 *
 *   "ajFila"         { clave, valor }        se tocó una fila o su botón
 *   "ajCerrada"      { }
 *   "ajAccion"       { panel, clave, valor, valoresJson }
 *   "ajVolver"       { panel, clave:"", valor:"", valoresJson }
 *   "ajPanelCerrado" { panel }
 *
 * `valoresJson` trae SIEMPRE lo capturado en pantalla al momento del
 * evento, no solo del campo tocado: JS no puede leer el DOM de una
 * Activity, y sin eso un guardado perdería lo escrito en los demás
 * campos.
 *
 * Las confirmaciones ("¿seguro que quieres borrar la zona?") las
 * muestra Kotlin con un AlertDialog nativo. NO es cosmético: la
 * Activity está encima del WebView y un confirm() del navegador
 * quedaría dibujado debajo, invisible, con la pantalla esperando una
 * respuesta que nunca llega.
 */
@CapacitorPlugin(name = "AjustesSheetPlugin")
class AjustesSheetPlugin : Plugin() {

    companion object {
        private var instanciaActiva: AjustesSheetPlugin? = null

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

    private fun bundleLista(call: PluginCall): Bundle = Bundle().apply {
        putString(AjustesSheet.EXTRA_ELEMENTOS, call.getString("elementosJson") ?: "[]")
    }

    private fun bundlePanel(call: PluginCall): Bundle = Bundle().apply {
        putString(AjustesPanelSheet.EXTRA_PANEL, call.getString("panel") ?: "")
        putString(AjustesPanelSheet.EXTRA_TITULO, call.getString("titulo") ?: "")
        putString(AjustesPanelSheet.EXTRA_CAMPOS, call.getString("camposJson") ?: "[]")
        putString(AjustesPanelSheet.EXTRA_MENSAJE, call.getString("mensajeJson") ?: "{}")
        putString(AjustesPanelSheet.EXTRA_SUBIR, call.getString("subirNivel") ?: "")
    }

    @PluginMethod
    fun mostrarAjustes(call: PluginCall) {
        val act = activity
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir Ajustes: actividad no compatible.")
            return
        }

        val datos = bundleLista(call)

        // Ya abierta: se repinta en vez de apilar otra Activity — mismo
        // caso ya corregido en Hoy, Cartera, Agenda y Mensaje.
        if (AjustesSheet.yaEstaAbierta()) {
            AjustesSheet.actualizarSiEstaAbierta(datos)
            call.resolve()
            return
        }

        try {
            act.startActivity(Intent(act, AjustesSheet::class.java).putExtras(datos))
            call.resolve()
        } catch (e: Throwable) {
            call.reject("Error al abrir Ajustes: ${e.message}")
        }
    }

    @PluginMethod
    fun actualizarAjustes(call: PluginCall) {
        AjustesSheet.actualizarSiEstaAbierta(bundleLista(call))
        call.resolve()
    }

    @PluginMethod
    fun cerrarAjustes(call: PluginCall) {
        AjustesSheet.cerrarSiEstaAbierta()
        call.resolve()
    }

    @PluginMethod
    fun mostrarPanel(call: PluginCall) {
        val act = activity
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir el panel: actividad no compatible.")
            return
        }

        val datos = bundlePanel(call)

        if (AjustesPanelSheet.yaEstaAbierta()) {
            AjustesPanelSheet.actualizarSiEstaAbierta(datos)
            call.resolve()
            return
        }

        try {
            act.startActivity(Intent(act, AjustesPanelSheet::class.java).putExtras(datos))
            call.resolve()
        } catch (e: Throwable) {
            call.reject("Error al abrir el panel: ${e.message}")
        }
    }

    @PluginMethod
    fun actualizarPanel(call: PluginCall) {
        AjustesPanelSheet.actualizarSiEstaAbierta(bundlePanel(call))
        call.resolve()
    }

    @PluginMethod
    fun cerrarPanel(call: PluginCall) {
        AjustesPanelSheet.cerrarSiEstaAbierta()
        call.resolve()
    }
}
