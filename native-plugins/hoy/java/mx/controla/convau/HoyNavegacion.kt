package mx.controla.convau

import com.getcapacitor.JSObject
import org.json.JSONObject

/**
 * ═══════════════════════════════════════════════════════════════════
 * HoyNavegacion — buscar (y mover la franja) sin esperar a JS (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Hasta la v417 cada letra del buscador de Hoy viajaba a JS
 * ('buscarHoy'), JS filtraba y mandaba el contrato de vuelta: la lista
 * cambiaba cuando el WebView contestaba. Ahora, con la compuerta de Hoy
 * abierta (el espejo ya confirmó en este arranque que HoyContrato da
 * idéntico a JS), Kotlin arma el contrato con la búsqueda nueva y
 * repinta EN ESE MISMO TOQUE (HoyDirecto.pintarNavegacion).
 *
 * EL AVISO A JS SALE IGUAL, con el mismo evento y los mismos datos, más
 * `n`: el número del toque. JS actualiza su estado como siempre, arma su
 * contrato, lo manda con estadoJson (su estado y el último `n` que
 * recibió) y el espejo lo compara contra el de Kotlin armado con ESE
 * estado. Así el estado de JS no se desfasa y cada contrato de JS se
 * sigue comparando. Lo mismo con la franja ('hoyDia', 'hoySemana',
 * 'hoyVolverHoy', hoy ocultos) y con 'hoyCerrada', que borra la búsqueda.
 *
 * La copia del estado y lo que se hace con un contrato atrasado de JS
 * (no se pinta si Kotlin ya pintó algo más nuevo) está en
 * SeguimientoDeEstado. Un desfase (JS procesó el toque y quedó en otro
 * estado) cuenta como diferencia del espejo: cierra la compuerta.
 *
 * Sin compuerta (o sin cartera nativa, o sin el estado de JS todavía),
 * el toque va solo a JS, exactamente como en la v417.
 *
 * Interruptor: NAVEGAR_DIRECTO. En false, los eventos salen sin `n`,
 * Kotlin no pinta al tocar, todo contrato de JS se pinta y el espejo
 * vuelve a comparar solo el día de hoy sin búsqueda: la v417 completa.
 */
object HoyNavegacion {

    const val NAVEGAR_DIRECTO = true

    private val seguimiento = SeguimientoDeEstado<HoyContrato.Estado>(describir = ::describir)

    // Para Ajustes → Permisos (bloque «Hoy directo»).
    @Volatile private var pintados = 0
    @Volatile private var porJs = 0
    @Volatile private var ultimoMotivo = ""
    @Volatile private var lanzan = 0
    @Volatile private var ultimoDesfase = ""

    /**
     * v421 · El «hoy» con el que se armó o se recibió la última vista (el
     * `_hoyUltimoHoy` de JS). Si cambia, alCambiarDeDia pasa la copia del
     * estado al nuevo hoy. null = todavía ninguna vista.
     */
    @Volatile private var ultimoHoy: HoyContrato.Fecha? = null

    /** Lo que se leyó del estadoJson de un contrato de JS. */
    class DeJs(val estado: HoyContrato.Estado?, val n: Long?, val sesion: String? = null)

    /**
     * El estado con el que Kotlin arma Hoy: la copia del de JS, o null si
     * todavía no llega ninguno. Con el interruptor apagado, siempre null
     * (HoyDirecto arma entonces el día de hoy sin búsqueda, como la v417).
     */
    fun estadoParaPintar(): HoyContrato.Estado? {
        if (!NAVEGAR_DIRECTO) return null
        val ahora = System.currentTimeMillis()
        // v419: sin WebView nadie manda el estado de JS. Se arranca en el
        // mismo con que arranca JS (hoy, la franja desde hoy, sin búsqueda)
        // y desde ahí lo mueven los toques, como siempre.
        if (ArranqueNativo.sinJs() && seguimiento.actual() == null) {
            seguimiento.tocar(HoyContrato.estadoDeHoy(ahora), reloj(), false)
        }
        alCambiarDeDia(ahora)
        return seguimiento.actual()
    }

    /**
     * v421 · HOY CAMBIA DE DÍA A MEDIANOCHE. Si la fecha cambió desde la
     * última vista y lo que se veía era «hoy», la copia del estado pasa al
     * nuevo hoy (HoyContrato.alCambiarDeDia), como hace JS con el suyo en
     * _hoyAlCambiarDeDia. Va aquí, antes de cualquier toque o repintado, en
     * el mismo orden que JS (que lo aplica al entrar a cada oyente y al
     * armar). No es un toque: no cambia `n` (SeguimientoDeEstado.ajustar).
     */
    private fun alCambiarDeDia(ahoraMs: Long) {
        val hoy = HoyContrato.fechaDe(ahoraMs)
        val antes = ultimoHoy
        ultimoHoy = hoy
        if (antes == null || antes == hoy) return
        seguimiento.ajustar { HoyContrato.alCambiarDeDia(it, antes, hoy) }
        Traza.anota("hoy.navegacion.dia", "cambió de día: " + HoyContrato.clave(antes) + " → " + HoyContrato.clave(hoy))
    }

    // ── Los toques de HoySheet (hilo principal) ─────────────────────

    fun buscar(texto: String) {
        val datos = JSObject()
        datos.put("texto", texto)
        tocar("buscarHoy", datos, true) { HoyContrato.alBuscar(it, texto) }
    }

    fun semana(dias: Int) {
        val datos = JSObject()
        datos.put("dias", dias)
        tocar("hoySemana", datos, true) { HoyContrato.alMoverSemana(it, dias) }
    }

    fun volverHoy() {
        tocar("hoyVolverHoy", JSObject(), true) { HoyContrato.alVolverAHoy(it, System.currentTimeMillis()) }
    }

    fun dia(fechaKey: String) {
        val datos = JSObject()
        datos.put("fechaKey", fechaKey)
        tocar("hoyDia", datos, true) { HoyContrato.alElegirDia(it, fechaKey) }
    }

    /** HoySheet.onDestroy: 'hoyCerrada' borra la búsqueda en JS. No hay pantalla que pintar. */
    fun cerrada() {
        tocar("hoyCerrada", JSObject(), false) { HoyContrato.alCerrar(it) }
    }

    /**
     * El toque: avanza la copia del estado, avisa a JS con el mismo evento
     * (más `n`) y, si la compuerta deja, pinta desde Kotlin. Nunca lanza, y
     * el aviso a JS sale siempre, una sola vez.
     */
    private fun tocar(evento: String, datos: JSObject, pintable: Boolean, cambio: (HoyContrato.Estado) -> HoyContrato.Estado?) {
        if (!NAVEGAR_DIRECTO) {
            HoySheetPlugin.emitirEvento(evento, datos)
            return
        }
        var emitido = false
        try {
            val nuevo = estadoParaPintar()?.let(cambio)
            val motivo = when {
                !pintable -> null
                nuevo == null -> "sin el estado de Hoy de JS"
                else -> HoyDirecto.motivoParaPintarNavegacion()
            }
            val pinta = pintable && motivo == null
            val n = seguimiento.tocar(nuevo, reloj(), pinta)
            datos.put("n", n)
            emitido = true
            HoySheetPlugin.emitirEvento(evento, datos)
            if (pinta && nuevo != null) {
                HoyDirecto.pintarNavegacion(nuevo)
            } else if (pintable) {
                porJs++
                ultimoMotivo = motivo ?: ""
            }
        } catch (err: Throwable) {
            Traza.anota("hoy.navegacion", err)
            if (!emitido) HoySheetPlugin.emitirEvento(evento, datos)
        }
    }

    /** Reloj monótono: la ventana de SeguimientoDeEstado no salta si cambia la hora del teléfono. */
    private fun reloj(): Long = android.os.SystemClock.elapsedRealtime()

    // ── Lo que dice HoyDirecto al pintar ────────────────────────────

    fun pinto() {
        pintados++
    }

    /** No pintó: la compuerta se cerró mientras esperaba, o la búsqueda hace lanzar a JS. */
    fun noPinto(porqueJsLanza: Boolean) {
        if (porqueJsLanza) lanzan++
        seguimiento.noPinto()
    }

    // ── Los contratos de JS (hilo principal, desde HoySheetPlugin) ──

    /**
     * estadoJson de _hoyContratoNativo: {dia, franja, busqueda, n, s}. Un
     * estado que no se deja leer (una fecha inválida de JS) sale null:
     * ese contrato no se compara con estado y no mueve la copia. Con el
     * interruptor apagado no se lee: el espejo vuelve a lo de la v417.
     */
    fun leer(estadoJson: String?): DeJs {
        if (!NAVEGAR_DIRECTO || estadoJson.isNullOrBlank()) return DeJs(null, null)
        return try {
            val o = JSONObject(estadoJson)
            val n = if (o.isNull("n")) null else (o.opt("n") as? Number)?.toLong()
            val dia = HoyContrato.fechaDeClave(o.opt("dia") as? String)
            val franja = HoyContrato.fechaDeClave(o.opt("franja") as? String)
            val busqueda = o.opt("busqueda") as? String
            val estado = if (dia != null && franja != null && busqueda != null) HoyContrato.Estado(dia, franja, busqueda) else null
            DeJs(estado, n, o.opt("s") as? String)
        } catch (err: Throwable) {
            Traza.anota("hoy.navegacion.leer", err)
            DeJs(null, null)
        }
    }

    /**
     * Llegó un contrato de JS. Devuelve si se pinta. Con un desfase, el
     * espejo de Hoy lo cuenta como diferencia (y la compuerta se cierra).
     */
    fun alLlegarDeJs(deJs: DeJs): Boolean {
        if (!NAVEGAR_DIRECTO) return true
        return try {
            val llegada = seguimiento.llegaDeJs(deJs.estado, deJs.n, deJs.sesion, reloj())
            // v421: JS armó su vista con el hoy de ahora (ya pasó por su _hoyAlCambiarDeDia).
            if (deJs.estado != null) ultimoHoy = HoyContrato.fechaDe(System.currentTimeMillis())
            val desfase = llegada.desfase
            if (desfase != null) {
                ultimoDesfase = desfase
                EspejoHoy.desfaseDeEstado(desfase)
            }
            llegada.pintar
        } catch (err: Throwable) {
            Traza.anota("hoy.navegacion.llega", err)
            true
        }
    }

    private fun describir(e: HoyContrato.Estado): String =
        "{día " + HoyContrato.clave(e.dia) + ", franja " + HoyContrato.clave(e.franja) + ", búsqueda «" + e.busqueda + "»}"

    /** Para Ajustes → Permisos, dentro de HoyDirecto.resumen(). */
    fun resumen(): JSObject {
        val o = JSObject()
        o.put("activo", NAVEGAR_DIRECTO)
        o.put("pintados", pintados)
        o.put("porJs", porJs)
        o.put("ultimoMotivo", ultimoMotivo)
        o.put("atrasados", seguimiento.atrasadosSinPintar)
        o.put("lanzan", lanzan)
        o.put("adoptados", seguimiento.adoptados)
        o.put("desfases", seguimiento.desfases)
        o.put("ultimoDesfase", ultimoDesfase)
        return o
    }
}
