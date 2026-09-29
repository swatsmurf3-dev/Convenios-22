package mx.controla.convau

import android.app.Activity
import com.getcapacitor.JSObject
import org.json.JSONObject

/**
 * ═══════════════════════════════════════════════════════════════════
 * CarteraNavegacion — filtros y búsqueda de Cartera sin esperar a JS (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Hasta la v417 un filtro o una letra del buscador de Cartera viajaba a
 * JS ('cambioFiltro'), JS filtraba y mandaba la lista de vuelta; y con un
 * filtro puesto la compuerta se cerraba: Kotlin solo sabía armar la
 * cartera sin filtrar. Ahora CarteraContrato.armar aplica los filtros
 * igual que `_listaFiltradaCartera`, así que con la compuerta de Cartera
 * abierta Kotlin repinta EN EL MISMO TOQUE (CarteraDirecto.pintarCon).
 *
 * EL AVISO A JS SALE IGUAL, con el mismo evento y los mismos datos, más
 * `n` (el número del toque). JS mezcla los filtros como siempre, manda su
 * lista con estadoJson (sus filtros y el último `n` que recibió) y el
 * espejo la compara contra la de Kotlin armada con ESOS filtros. La copia
 * del estado y lo que se hace con una lista atrasada de JS está en
 * SeguimientoDeEstado; un desfase cuenta como diferencia del espejo.
 *
 * LA PANTALLA ENSEÑA EL ESTADO QUE PINTA. JS conserva los filtros al
 * cerrar Cartera; la pantalla nueva arrancaba con los botones en «Todos»
 * y la búsqueda vacía mientras la lista venía filtrada. Con esta copia,
 * CarteraSheet arranca con los filtros y la búsqueda que tiene JS.
 *
 * «VER LOS VENCIDOS» (el pie de Hoy): JS hacía showView('dashboard') y
 * filtrarVencidosDash(), que filtra el Dashboard HTML y NO la Cartera
 * nativa: se abría sin filtro (fallo de JS, anotado). Con esto, Kotlin
 * le manda a JS 'cambioFiltro' {estado:'vencido'} ANTES de 'verVencidos',
 * así JS abre Cartera ya filtrada; y si la compuerta deja, Kotlin la abre
 * él mismo en el toque.
 *
 * Interruptor: FILTROS_DIRECTOS. En false: los eventos salen sin `n`,
 * Kotlin no pinta al tocar, toda lista de JS se pinta, la compuerta se
 * cierra con cualquier filtro puesto, la pantalla arranca en «Todos» y
 * «Ver los vencidos» es solo 'verVencidos': la v417 completa.
 */
object CarteraNavegacion {

    const val FILTROS_DIRECTOS = true

    private val seguimiento = SeguimientoDeEstado<CarteraContrato.Filtros>(describir = ::describir)

    // Para Ajustes → Permisos (bloque «Cartera directo»).
    @Volatile private var pintados = 0
    @Volatile private var porJs = 0
    @Volatile private var ultimoMotivo = ""
    @Volatile private var lanzan = 0
    @Volatile private var ultimoDesfase = ""
    @Volatile private var vencidosKotlin = 0
    @Volatile private var vencidosJs = 0

    /** Lo que se leyó del estadoJson de una lista de JS. */
    class DeJs(val filtros: CarteraContrato.Filtros?, val n: Long?, val sesion: String? = null)

    /**
     * Con qué filtros arma Kotlin: la copia de los de JS, o null si aún no
     * llega ninguna lista de JS. Con el interruptor apagado, sin filtros
     * (la v417: la compuerta ya no deja pintar con uno puesto).
     */
    fun filtrosParaPintar(): CarteraContrato.Filtros? =
        if (FILTROS_DIRECTOS) actualOSinJs() else CarteraContrato.Filtros()

    /** Con qué arranca la pantalla: los filtros de JS, o null (interruptor apagado o aún sin saberlos). */
    fun filtrosParaMostrar(): CarteraContrato.Filtros? = if (FILTROS_DIRECTOS) actualOSinJs() else null

    /**
     * v419: sin WebView nadie manda los filtros de JS. Se arranca sin
     * filtros ni búsqueda (como arranca JS) y desde ahí los mueven los toques.
     */
    private fun actualOSinJs(): CarteraContrato.Filtros? {
        if (ArranqueNativo.sinJs() && seguimiento.actual() == null) {
            seguimiento.tocar(CarteraContrato.Filtros(), reloj(), false)
        }
        return seguimiento.actual()
    }

    // ── Los toques de CarteraSheet (hilo principal) ─────────────────

    /**
     * Un filtro o la búsqueda: `datos` es lo que la pantalla le manda a JS
     * en 'cambioFiltro'. Avanza la copia con la regla del oyente de JS,
     * avisa a JS (más `n`) y, si la compuerta deja, pinta. Nunca lanza, y
     * el aviso a JS sale siempre, una sola vez.
     */
    fun cambioFiltro(datos: JSObject) {
        if (!FILTROS_DIRECTOS) {
            CarteraSheetPlugin.notificar("cambioFiltro", datos)
            return
        }
        var emitido = false
        try {
            val nuevo = actualOSinJs()?.let {
                CarteraContrato.conCambio(it, datos.opt("estado"), datos.opt("tipo"), datos.opt("zona"), datos.opt("busqueda"))
            }
            val motivo = if (nuevo == null) "sin el estado de los filtros de JS" else CarteraDirecto.motivoParaPintarFiltros()
            val pinta = motivo == null
            val n = seguimiento.tocar(nuevo, reloj(), pinta)
            datos.put("n", n)
            emitido = true
            CarteraSheetPlugin.notificar("cambioFiltro", datos)
            if (pinta && nuevo != null) {
                CarteraDirecto.pintarCon(nuevo)
            } else {
                porJs++
                ultimoMotivo = motivo ?: ""
            }
        } catch (err: Throwable) {
            Traza.anota("cartera.navegacion", err)
            if (!emitido) CarteraSheetPlugin.notificar("cambioFiltro", datos)
        }
    }

    /**
     * El pie «Ver los N vencidos restantes en Cartera» de Hoy, ANTES de
     * que HoySheet mande 'verVencidos' (hilo principal). Ver la cabecera.
     * Nunca lanza.
     */
    fun antesDeVerVencidos(act: Activity) {
        if (!FILTROS_DIRECTOS) return
        var emitido = false
        val datos = JSObject()
        datos.put("estado", "vencido")
        try {
            val nuevo = actualOSinJs()?.let { CarteraContrato.conCambio(it, "vencido", null, null, null) }
            val motivo = if (nuevo == null) "sin el estado de los filtros de JS" else CarteraDirecto.motivoParaAbrirConFiltros()
            val n = seguimiento.tocar(nuevo, reloj(), motivo == null)
            datos.put("n", n)
            emitido = true
            // PRIMERO el filtro: JS lo tiene puesto cuando le llega 'verVencidos'.
            CarteraSheetPlugin.notificar("cambioFiltro", datos)
            // Si Cartera ya vivía debajo, sus botones dicen lo que se va a ver.
            if (nuevo != null) CarteraSheet.ponerFiltrosSiEstaAbierta(nuevo)
            if (motivo == null && nuevo != null && CarteraDirecto.abrirConFiltros(act, nuevo)) {
                vencidosKotlin++
            } else {
                seguimiento.noPinto()
                vencidosJs++
                if (motivo != null) ultimoMotivo = motivo
            }
        } catch (err: Throwable) {
            Traza.anota("cartera.vencidos", err)
            seguimiento.noPinto()
            if (!emitido) CarteraSheetPlugin.notificar("cambioFiltro", datos)
        }
    }

    /** Reloj monótono: la ventana de SeguimientoDeEstado no salta si cambia la hora del teléfono. */
    private fun reloj(): Long = android.os.SystemClock.elapsedRealtime()

    // ── Lo que dice CarteraDirecto al pintar ────────────────────────

    fun pinto() {
        pintados++
    }

    /** No pintó: la compuerta se cerró mientras esperaba, o la búsqueda hace lanzar a JS. */
    fun noPinto(porqueJsLanza: Boolean) {
        if (porqueJsLanza) lanzan++
        seguimiento.noPinto()
    }

    // ── Las listas de JS ────────────────────────────────────────────

    /**
     * estadoJson de _carteraEstadoJson: {estado, tipo, zona, busqueda, n, s}.
     * Sin el interruptor, o sin alguno de los cuatro como texto, null: esa
     * lista se compara como en la v417.
     */
    fun leer(estadoJson: String?): DeJs {
        if (!FILTROS_DIRECTOS || estadoJson.isNullOrBlank()) return DeJs(null, null)
        return try {
            val o = JSONObject(estadoJson)
            val n = if (o.isNull("n")) null else (o.opt("n") as? Number)?.toLong()
            val e = o.opt("estado") as? String
            val t = o.opt("tipo") as? String
            val z = o.opt("zona") as? String
            val b = o.opt("busqueda") as? String
            DeJs(if (e != null && t != null && z != null && b != null) CarteraContrato.Filtros(e, t, z, b) else null, n, o.opt("s") as? String)
        } catch (err: Throwable) {
            Traza.anota("cartera.navegacion.leer", err)
            DeJs(null, null)
        }
    }

    /**
     * Llegó una lista de JS (hilo principal, desde CarteraSheetPlugin).
     * Devuelve si se pinta. Un desfase cuenta como diferencia del espejo.
     */
    fun alLlegarDeJs(deJs: DeJs): Boolean {
        if (!FILTROS_DIRECTOS) return true
        return try {
            val llegada = seguimiento.llegaDeJs(deJs.filtros, deJs.n, deJs.sesion, reloj())
            val desfase = llegada.desfase
            if (desfase != null) {
                ultimoDesfase = desfase
                EspejoCartera.desfaseDeFiltros(desfase)
            }
            llegada.pintar
        } catch (err: Throwable) {
            Traza.anota("cartera.navegacion.llega", err)
            true
        }
    }

    private fun describir(f: CarteraContrato.Filtros): String =
        "{estado «" + f.estado + "», tipo «" + f.tipo + "», zona «" + f.zona + "», búsqueda «" + f.busqueda + "»}"

    /** Para Ajustes → Permisos, dentro de CarteraDirecto.resumen(). */
    fun resumen(): JSObject {
        val o = JSObject()
        o.put("activo", FILTROS_DIRECTOS)
        o.put("pintados", pintados)
        o.put("porJs", porJs)
        o.put("ultimoMotivo", ultimoMotivo)
        o.put("atrasados", seguimiento.atrasadosSinPintar)
        o.put("lanzan", lanzan)
        o.put("adoptados", seguimiento.adoptados)
        o.put("desfases", seguimiento.desfases)
        o.put("ultimoDesfase", ultimoDesfase)
        o.put("vencidosKotlin", vencidosKotlin)
        o.put("vencidosJs", vencidosJs)
        return o
    }
}
