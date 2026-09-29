package mx.controla.convau

import android.content.Intent
import android.net.Uri
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Plugin de la pantalla Cartera — cuarta pieza nativa de la migración,
 * fusión de Dashboard + Clientes. Mismo patrón arquitectónico que
 * RutaSheetPlugin.kt: Activity completa (Intent + startActivity), no
 * un BottomSheetDialogFragment como Login — Cartera reemplaza
 * directamente el botón "Clientes" del menú inferior, es una pantalla
 * de navegación principal donde el gestor pasa tiempo real, no una
 * acción puntual que aparece encima y desaparece.
 *
 * JS ya calculó TODO lo que Cartera necesita mostrar — KPIs
 * (renderDash), agrupamiento por urgencia (_agruparZona + ORDEN_URG),
 * agrupamiento por zona con la doble pertenencia de "No contactables"
 * (_cli2PorZona, incluye clientes con _ecoZona:true), y los filtros ya
 * aplicados. Este plugin NO recalcula nada de eso: solo recibe el
 * resultado ya armado como JSON y lo pasa a la Activity — exactamente
 * el mismo principio que RutaSheetPlugin ya usa.
 *
 * ESPEJO (v417): además, mostrarCartera y actualizarCartera le pasan lo
 * recibido a EspejoCartera, que arma lo mismo con CarteraContrato desde
 * la cartera nativa y lo compara en su propio hilo. Cuando el espejo ya
 * confirmó en esta sesión que da idéntico, CarteraDirecto abre y repinta
 * Cartera desde Kotlin sin esperar a JS (ver CarteraDirecto.kt); JS
 * sigue repintando encima con lo suyo.
 *
 * mostrarCartera() — abre la pantalla con los 3 bloques de datos ya
 *   armados. Parámetros esperados desde JS:
 *     kpisJson: string (JSON) —
 *       {vencidos, porCobrar, total, activos, liquidados, rutas}
 *     gruposUrgenciaJson: string (JSON) — array de
 *       {zonaKey, zonaTitulo, hasVencidos, clientes:[ClienteJson]}
 *       (mismo orden que _agruparZona() + ORDEN_URG dentro de cada uno)
 *     gruposZonaJson: string (JSON) — array de
 *       {zona, total, vencidos, pct, nivel, clientes:[ClienteJson]}
 *       (incluye clientes "eco" con esEcoZona:true — la doble
 *       pertenencia de No contactables que SOLO existe en este modo,
 *       nunca en gruposUrgenciaJson)
 *     zonasDisponiblesJson: string (JSON) — array de nombres de zona,
 *       para el selector de filtro
 *     modoInicial: string, "urgencia" o "zona" — con qué modo abre la
 *       pantalla. Las entradas "dashboard" y "clientes" del menú
 *       convergen en esta misma Activity; JS decide cuál corresponde
 *       según cuál de las dos se tocó (ver showView() en el HTML).
 *       Default "urgencia" si no se especifica.
 *
 *   ClienteJson: {clienteId, nombre, domicilio, telefono, numCliente,
 *     zona, tipo, diaPago, estado, deudaTotal, pagosRealizados,
 *     numeroPagos, esNoContactable, esEcoZona, sinGps, tieneFoto}
 *
 * actualizarCartera() — mismo contrato completo, reenviado cada vez
 *   que JS recalcula tras un cambio de Firebase o de filtro — igual
 *   patrón que actualizarRuta(): Kotlin nunca recalcula, solo repinta.
 *
 * cerrarCartera() — cierra la pantalla desde fuera, mismo caso que
 *   cerrarRuta(): evita una Activity huérfana si algo la cierra desde
 *   el lado HTML.
 *
 * Eventos Kotlin -> JS:
 *   "verFichaCliente" {clienteId} — abre la ficha completa.
 *   "menuCliente" {clienteId} — abre el menú de más acciones
 *     (_abrirMenuCliente ya existente: editar, no contactable, eliminar).
 *   "cambioFiltro" {zona?, estado?, tipo?, busqueda?} — el gestor tocó
 *     un filtro o escribió en la búsqueda; JS re-filtra con la misma
 *     lógica de renderDash()/cli2*() y responde con actualizarCartera().
 *     v418: lleva además `n` (CarteraNavegacion), que JS devuelve en
 *     estadoJson junto con sus filtros; con la compuerta abierta Kotlin
 *     ya repintó el toque él mismo.
 *
 * Llamar y WhatsApp NO pasan por JS: en el HTML son enlaces <a href=
 * "tel:..."> / <a href="https://wa.me/..."> puros, sin ninguna función
 * intermedia con lógica de negocio — es una acción de sistema
 * operativo pura (abrir un Intent con un esquema), así que Kotlin la
 * resuelve directo, igual de válido que hacerlo desde el navegador.
 */
@CapacitorPlugin(name = "CarteraSheetPlugin")
class CarteraSheetPlugin : Plugin() {

    @PluginMethod
    fun mostrarCartera(call: PluginCall) {
        // El espejo (v417) solo lee lo que llegó y lo encola en su hilo:
        // la pantalla se abre con lo de JS igual que siempre. Ver
        // EspejoCartera.kt.
        EspejoCartera.recibir(call)
        ShellNav.enPrincipal { mostrarCarteraEnPrincipal(call) }
    }

    private fun mostrarCarteraEnPrincipal(call: PluginCall) {
        val act = activity
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir Cartera: actividad no compatible.")
            return
        }

        val kpisJson = call.getString("kpisJson")
        if (kpisJson.isNullOrBlank()) {
            call.reject("No se pudo abrir Cartera: faltan los KPIs ya calculados.")
            return
        }
        // v418: los filtros que dice tener JS; false solo con una lista de JS
        // atrasada respecto a lo que Kotlin ya pintó (ver CarteraNavegacion).
        val pintar = CarteraNavegacion.alLlegarDeJs(CarteraNavegacion.leer(call.getString("estadoJson")))

        // Los JSON grandes NO van en el Intent: con carteras grandes se pasa
        // el límite de ~1MB del Binder y Android mata la app (ver
        // CarteraSheet.datosPendientes para el caso real que lo provocó).
        CarteraSheet.datosPendientes = CarteraSheet.Datos(
            kpisJson = kpisJson,
            gruposUrgenciaJson = call.getString("gruposUrgenciaJson") ?: "[]",
            gruposZonaJson = call.getString("gruposZonaJson") ?: "[]",
            zonasDisponiblesJson = call.getString("zonasDisponiblesJson") ?: "[]"
        )
        // YA ABIERTA: se repinta en vez de apilar otra Activity.
        //
        // showView('dashboard') y showView('clientes') llaman aquí en
        // CADA navegación, así que sin esta pregunta bastaba con volver
        // a entrar a Cartera estando ya en Cartera para tener dos.
        if (CarteraSheet.yaEstaAbierta()) {
            val d = CarteraSheet.datosPendientes
            Traza.anota("cartera.mostrar", "repinta act=${System.identityHashCode(act)}")
            if (d != null && pintar) {
                CarteraSheet.actualizarSiEstaAbierta(
                    d.kpisJson, d.gruposUrgenciaJson, d.gruposZonaJson, d.zonasDisponiblesJson
                )
                // Lo que está en pantalla ahora lo pintó JS (ver CarteraDirecto).
                CarteraDirecto.pintoJs()
            }
            // El holder se suelta SIEMPRE: si se quedara lleno, la
            // siguiente apertura de verdad leería datos viejos y
            // además se estarían reteniendo los 400 clientes en
            // memoria sin que nadie los use.
            CarteraSheet.datosPendientes = null
            // El destino no se lanza: ya estaba vivo y se repinta.
            // Sin esto, la pantalla que iba saliendo se quedaria
            // puesta los 1,2 s del reloj. Ver salida 5 en ShellNav.
            ShellNav.destinoRepintadoEnSitio()
            call.resolve()
            return
        }

        val intent = Intent(act, CarteraSheet::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            putExtra(CarteraSheet.EXTRA_MODO_INICIAL, call.getString("modoInicial") ?: "urgencia")
        }

        // Doble toque: la misma pantalla no se lanza dos veces
        // seguidas mientras la primera todavía arranca.
        if (!ShellNav.puedeLanzar("CarteraSheet")) {
            Traza.anota("cartera.mostrar", "bloqueado por puedeLanzar (doble toque)")
            call.resolve(); return
        }

        Traza.anota("cartera.mostrar", "lanza nueva, desde act=${System.identityHashCode(act)}")
        try {
            act.startActivity(intent)
            CarteraDirecto.pintoJs()
            call.resolve()
        } catch (e: Throwable) {
            CarteraSheet.datosPendientes = null
            call.reject("Error al abrir Cartera: ${e.message}")
        }
    }

    @PluginMethod
    fun actualizarCartera(call: PluginCall) {
        // Llega en cada cambio de Firebase, esté Cartera abierta o no: el
        // espejo compara todas. Ver EspejoCartera.kt.
        EspejoCartera.recibir(call)
        ShellNav.enPrincipal { actualizarCarteraEnPrincipal(call) }
    }

    private fun actualizarCarteraEnPrincipal(call: PluginCall) {
        val kpisJson = call.getString("kpisJson")
        if (kpisJson.isNullOrBlank()) {
            call.reject("Faltan los KPIs actualizados.")
            return
        }
        // v418: una lista de JS atrasada respecto a lo que Kotlin ya pintó
        // no se pinta (ver CarteraNavegacion); el espejo la compara igual.
        if (CarteraNavegacion.alLlegarDeJs(CarteraNavegacion.leer(call.getString("estadoJson")))) {
            CarteraSheet.actualizarSiEstaAbierta(
                kpisJson,
                call.getString("gruposUrgenciaJson") ?: "[]",
                call.getString("gruposZonaJson") ?: "[]",
                call.getString("zonasDisponiblesJson") ?: "[]"
            )
            // Lo que está en pantalla ahora lo pintó JS (ver CarteraDirecto).
            CarteraDirecto.pintoJs()
        }
        call.resolve()
    }

    @PluginMethod
    fun cerrarCartera(call: PluginCall) {
        ShellNav.enPrincipal { cerrarCarteraEnPrincipal(call) }
    }

    private fun cerrarCarteraEnPrincipal(call: PluginCall) {
        CarteraSheet.cerrarSiEstaAbierta()
        call.resolve()
    }

    /**
     * Llamar — acción de sistema pura, sin lógica de negocio. Se
     * abre con ACTION_DIAL (no ACTION_CALL, que requiere el permiso
     * peligroso CALL_PHONE): ACTION_DIAL solo abre el marcador con el
     * número ya escrito, el gestor confirma la llamada él mismo —
     * mismo comportamiento real que un enlace tel: en el navegador,
     * que tampoco marca solo.
     */
    @PluginMethod
    fun llamarCliente(call: PluginCall) {
        ShellNav.enPrincipal { llamarClienteEnPrincipal(call) }
    }

    private fun llamarClienteEnPrincipal(call: PluginCall) {
        val telefono = call.getString("telefono")
        if (telefono.isNullOrBlank()) {
            call.reject("Falta el número de teléfono.")
            return
        }
        try {
            val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$telefono"))
            activity?.startActivity(intent)
            call.resolve()
        } catch (e: Throwable) {
            call.reject("No se pudo abrir el marcador: ${e.message}")
        }
    }

    /**
     * WhatsApp — misma razón que llamarCliente(): acción de sistema
     * pura. El número ya debe llegar formateado (52 + dígitos) porque
     * eso es lo que la propia app ya arma en waHref, no algo que
     * Kotlin deba calcular.
     */
    @PluginMethod
    fun abrirWhatsapp(call: PluginCall) {
        ShellNav.enPrincipal { abrirWhatsappEnPrincipal(call) }
    }

    private fun abrirWhatsappEnPrincipal(call: PluginCall) {
        val telefono = call.getString("telefono")
        if (telefono.isNullOrBlank()) {
            call.reject("Falta el número de teléfono.")
            return
        }
        try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$telefono"))
            activity?.startActivity(intent)
            call.resolve()
        } catch (e: Throwable) {
            call.reject("No se pudo abrir WhatsApp: ${e.message}")
        }
    }

    /**
     * Mismo patrón de "instancia activa" ya usado y documentado en
     * RutaSheetPlugin.kt — ver ese archivo para el detalle completo
     * de por qué (LocalBroadcastManager deprecado, sin mecanismo
     * oficial mejor de Capacitor para este caso) y el riesgo conocido
     * de notifyListeners() fuera del ciclo de vida normal del plugin.
     */
    companion object {
        private var instanciaActiva: CarteraSheetPlugin? = null

        /** Ver el comentario de Traza: emitir sin comprobar es cómo se
         *  quedan mudos los botones de una pantalla entera. */
        fun notificar(evento: String, datos: JSObject): String {
            // v417: la compuerta de CarteraDirecto se cierra en el mismo
            // toque del filtro o de la búsqueda (ver EspejoCartera.anotarFiltro).
            if (evento == "cambioFiltro") EspejoCartera.anotarFiltro(datos)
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
        // v417: la barra puede abrir Cartera sin esperar a JS.
        // CarteraDirecto decide si toca (la compuerta del espejo); si no,
        // devuelve false y todo sigue por JS como siempre.
        ShellNav.registrarAbrirSinEsperar(ShellNav.TAB_CARTERA) { act -> CarteraDirecto.intentar(act) }
        super.load()
        instanciaActiva = this
    }

    override fun handleOnDestroy() {
        super.handleOnDestroy()
        if (instanciaActiva === this) instanciaActiva = null
    }

    /** hasListeners() es protegido: esto lo deja usable desde el
     *  companion de arriba y desde Traza. */
    fun tieneOyentes(evento: String): Boolean = hasListeners(evento)

}
