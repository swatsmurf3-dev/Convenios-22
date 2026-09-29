package mx.controla.convau

import android.content.Intent
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Plugin de la pantalla Hoy — pieza #1 del orden de migración por
 * impacto visual. Mismo patrón arquitectónico que RutaSheetPlugin y
 * CarteraSheetPlugin: Activity vía Intent, no BottomSheetDialogFragment.
 *
 * ─────────────────────────────────────────────────────────────────
 * CONTRATO DE DATOS — JS calcula TODO, Kotlin solo presenta
 * ─────────────────────────────────────────────────────────────────
 *
 * mostrarHoy(), parámetros:
 *
 *   cabeceraJson: string (JSON)
 *     { diaNombre: "Viernes",
 *       fechaCompleta: "1 de agosto de 2026",
 *       cobrados: 4, pendientes: 11,
 *       recaudadoTxt: "$3,200",     // ya formateado por fmt() en JS
 *       pct: 27,                    // 0-100, ya redondeado
 *       aviso: "" }                 // vacío = no se muestra la tarjeta
 *
 *   seccionesJson: string (JSON) — array en el ORDEN en que se pintan:
 *     [ { tipo: "pendiente"|"cobrado"|"ruta"|"vencido",
 *         titulo: "Por cobrar hoy",
 *         conteo: "11",             // texto ya armado ("7 de 11" al buscar)
 *         zonas: [ { zonaKey, zona, clientes: [BoletoJson] } ] } ]
 *
 *   BoletoJson:
 *     { clienteId, numero, iniciales, nombre,
 *       estado: "pendiente"|"cobrado"|"ruta"|"vencido",
 *       estadoTexto: "Vencido",     // chip con TEXTO: el color nunca va solo
 *       montoTxt: "$450",           // ya formateado. VACÍO en clientes
 *                                   // de tipo ruta — no tienen cuota y
 *                                   // cualquier cálculo daría NaN
 *       domicilio, telefono,
 *       meta: "#4821 · Convenio · 3 cuotas atrás",
 *       puedeCobrar: true }         // JS decide; Kotlin no reevalúa
 *
 *   vacioJson: string (JSON) o "" — si viene, se pinta SOLO el estado
 *     vacío y se ignoran las secciones:
 *     { icono: "😴", titulo: "...", detalle: "..." }
 *
 *   textoMas: string o "" — botón al pie ("Ver los 8 vencidos
 *     restantes en Cartera"). Vacío = no se muestra.
 *
 *   rutaJson: string (JSON) — array en el orden exacto del banco (ver
 *     9-la-lista-de-ruta.md): [BoletoJson, ...], SIEMPRE presente
 *     ("[]" cuando no hay ruta cargada). Arma un hexágono más —"Ruta
 *     de hoy"— en el mismo panal de zonas; JS ya decidió el orden
 *     leyendo `ordenRuta` de cada cliente, Kotlin solo pinta la lista
 *     tal cual llega, sin agrupar por zona. Ver
 *     HoyAdapter.MODO_LISTA_RUTA_MIC.
 *
 * actualizarHoy() — mismo contrato completo, reenviado cada vez que JS
 *   recalcula tras un cambio de Firebase o de búsqueda. Kotlin nunca
 *   recalcula, solo repinta.
 *
 * marcarSinConexion({sinConexion:boolean}) — franja fija bajo la barra.
 *   Franja y no toast a propósito: trabajas sin señal seguido y tienes
 *   que poder ver en cualquier momento que el cobro no se perdió.
 *
 * cerrarHoy() — cierra la pantalla desde fuera; evita una Activity
 *   huérfana si algo la cierra del lado HTML (cerrar sesión, por
 *   ejemplo). Mismo caso que cerrarRuta() y cerrarCartera().
 *
 * Eventos Kotlin -> JS:
 *   "cobrarCliente"   {clienteId} — mismo camino que window.cobroRapido()
 *   "verFichaCliente" {clienteId} — abre la ficha (ClienteSheet)
 *   "buscarHoy"       {texto}     — JS re-filtra con su propia lógica y
 *                                   responde con actualizarHoy()
 *   "verVencidos"     {}          — abre Cartera filtrada por vencidos
 *
 * v418: 'buscarHoy', 'hoyDia', 'hoySemana', 'hoyVolverHoy' y 'hoyCerrada'
 * llevan además `n` (HoyNavegacion), que JS devuelve en estadoJson junto
 * con su estado; con la compuerta abierta Kotlin ya pintó el toque. Y con
 * el cobro rápido nativo (CobroNativo): "cobroNativo" {id, ruta,
 * valorJson} para que JS ponga en su memoria lo que Kotlin escribió, y
 * "cobroNativoFin" {id, ok} cuando Firebase contesta.
 *
 * Llamar NO pasa por JS: es un Intent de marcado puro, sin lógica de
 * negocio en medio — mismo criterio ya aplicado en Cartera.
 */
@CapacitorPlugin(name = "HoySheetPlugin")
class HoySheetPlugin : Plugin() {

    companion object {
        /**
         * Misma limitación de plataforma que RutaSheetPlugin — ver el
         * comentario largo ahí: no hay forma de tener la instancia del
         * plugin dentro de una Activity separada, y LocalBroadcastManager
         * está deprecado sin reemplazo oficial para este caso.
         */
        private var instanciaActiva: HoySheetPlugin? = null

        /** Ver el comentario de Traza: emitir sin comprobar es cómo se
         *  quedan mudos los botones de una pantalla entera. */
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
        // v413: la barra puede abrir Hoy sin esperar a JS. HoyDirecto
        // decide si hoy toca (la compuerta del espejo); si no, devuelve
        // false y todo sigue por JS como siempre.
        ShellNav.registrarAbrirSinEsperar(ShellNav.TAB_HOY) { act -> HoyDirecto.intentar(act) }
        super.load()
        instanciaActiva = this
    }

    override fun handleOnDestroy() {
        if (instanciaActiva === this) instanciaActiva = null
        super.handleOnDestroy()
    }

    @PluginMethod
    fun mostrarHoy(call: PluginCall) {
        ShellNav.enPrincipal { mostrarHoyEnPrincipal(call) }
    }

    private fun mostrarHoyEnPrincipal(call: PluginCall) {
        val act = activity
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir Hoy: actividad no compatible.")
            return
        }

        val cabeceraJson = call.getString("cabeceraJson")
        if (cabeceraJson.isNullOrBlank()) {
            call.reject("No se pudo abrir Hoy: falta la cabecera ya calculada.")
            return
        }
        val pintar = compararEnEspejo(call, cabeceraJson)

        // Si la pantalla ya está abierta, se REPINTA en vez de apilar
        // otra Activity encima. Sin esto, cada vez que se tocara "Hoy"
        // se acumularía una pantalla más en la pila y el botón atrás
        // tendría que recorrerlas todas.
        if (HoySheet.yaEstaAbierta()) {
            Traza.anota("hoy.mostrar", "repinta act=${System.identityHashCode(act)}")
            // v418: un contrato de JS atrasado respecto a lo que ya pintó
            // Kotlin no se pinta (ver HoyNavegacion); lo demás sigue igual.
            if (pintar) HoySheet.actualizarSiEstaAbierta(
                cabeceraJson,
                call.getString("seccionesJson") ?: "[]",
                call.getString("vacioJson") ?: "",
                call.getString("textoMas") ?: "",
                call.getString("franjaJson") ?: "[]",
                call.getString("rutaJson") ?: "[]"
            )
            // El destino no se lanza: ya estaba vivo y se repinta.
            // Sin esto, la pantalla que iba saliendo se quedaria
            // puesta los 1,2 s del reloj. Ver salida 5 en ShellNav.
            ShellNav.destinoRepintadoEnSitio()
            call.resolve()
            return
        }

        // Payload grande fuera del Intent (límite del Binder, ver HoySheet.datosPendientes).
        HoySheet.datosPendientes = HoySheet.Datos(
            cabeceraJson = cabeceraJson,
            seccionesJson = call.getString("seccionesJson") ?: "[]",
            vacioJson = call.getString("vacioJson") ?: "",
            textoMas = call.getString("textoMas") ?: "",
            // "[]" y no null: una franja ausente debe pintar vacío, no
            // reventar. Un APK que aún no mande el campo sigue abriendo.
            franjaJson = call.getString("franjaJson") ?: "[]",
            rutaJson = call.getString("rutaJson") ?: "[]"
        )
        val intent = Intent(act, HoySheet::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        }

        // Doble toque: la misma pantalla no se lanza dos veces
        // seguidas mientras la primera todavía arranca.
        if (!ShellNav.puedeLanzar("HoySheet")) {
            // Desde la v413 esto también pasa cuando la barra abrió Hoy
            // directo (HoyDirecto) y JS llega mientras todavía arranca:
            // sus datos ya quedaron en el buzón de arriba y Hoy los lee al
            // crearse. No es un toque perdido.
            Traza.anota("hoy.mostrar", "no lanza otra (doble toque o Hoy abierta directo): sus datos quedan en el buzón")
            call.resolve(); return
        }

        Traza.anota("hoy.mostrar", "lanza nueva, desde act=${System.identityHashCode(act)}")
        try {
            act.startActivity(intent)
            call.resolve()
        } catch (e: Throwable) {
            call.reject("Error al abrir Hoy: ${e.message}")
        }
    }

    @PluginMethod
    fun actualizarHoy(call: PluginCall) {
        ShellNav.enPrincipal { actualizarHoyEnPrincipal(call) }
    }

    private fun actualizarHoyEnPrincipal(call: PluginCall) {
        val cabeceraJson = call.getString("cabeceraJson")
        if (cabeceraJson.isNullOrBlank()) {
            call.reject("Falta la cabecera actualizada.")
            return
        }
        val pintar = compararEnEspejo(call, cabeceraJson)
        // v418: un contrato de JS atrasado respecto a lo que ya pintó Kotlin
        // no se pinta (ver HoyNavegacion).
        if (pintar) HoySheet.actualizarSiEstaAbierta(
            cabeceraJson,
            call.getString("seccionesJson") ?: "[]",
            call.getString("vacioJson") ?: "",
            call.getString("textoMas") ?: "",
            call.getString("franjaJson") ?: "[]",
            call.getString("rutaJson") ?: "[]"
        )
        call.resolve()
    }

    @PluginMethod
    fun marcarSinConexion(call: PluginCall) {
        ShellNav.enPrincipal { marcarSinConexionEnPrincipal(call) }
    }

    private fun marcarSinConexionEnPrincipal(call: PluginCall) {
        HoySheet.marcarSinConexion(call.getBoolean("sinConexion", false) ?: false)
        call.resolve()
    }

    @PluginMethod
    fun cerrarHoy(call: PluginCall) {
        ShellNav.enPrincipal { cerrarHoyEnPrincipal(call) }
    }

    private fun cerrarHoyEnPrincipal(call: PluginCall) {
        HoySheet.cerrarSiEstaAbierta()
        call.resolve()
    }

    /**
     * El tercer espejo (v412): se le pasa a EspejoHoy lo mismo que se va
     * a pintar, para que lo compare en su hilo contra lo que arma
     * HoyContrato. No bloquea y no puede tumbar la pantalla: cualquier
     * fallo se queda en la traza.
     *
     * v418: también se lee el estado que manda JS (estadoJson) para el
     * espejo y para HoyNavegacion, que devuelve si esto se pinta: false
     * solo con un contrato atrasado de JS cuando Kotlin ya pintó un toque
     * más nuevo. Corre en el hilo principal.
     */
    private fun compararEnEspejo(call: PluginCall, cabeceraJson: String): Boolean {
        // La lista de ruta del banco no la arma Kotlin todavía: HoyDirecto
        // usa la última que mandó JS.
        HoyDirecto.ultimaRutaJson = call.getString("rutaJson") ?: "[]"
        // v419: la de Kotlin (RutaBanco) se compara contra la de JS; es la
        // que se pinta con el WebView apagado.
        HoyDirecto.compararRuta(HoyDirecto.ultimaRutaJson)
        val deJs = HoyNavegacion.leer(call.getString("estadoJson"))
        try {
            EspejoHoy.comparar(
                call.getBoolean("espejoComparable", false) == true,
                deJs.estado,
                cabeceraJson,
                call.getString("seccionesJson") ?: "[]",
                call.getString("vacioJson") ?: "",
                call.getString("textoMas") ?: "",
                call.getString("franjaJson") ?: "[]"
            )
        } catch (err: Throwable) {
            Traza.anota("hoy.espejo", err)
        }
        return HoyNavegacion.alLlegarDeJs(deJs)
    }

    /** hasListeners() es protegido: esto lo deja usable desde el
     *  companion de arriba y desde Traza. */
    fun tieneOyentes(evento: String): Boolean = hasListeners(evento)

}
