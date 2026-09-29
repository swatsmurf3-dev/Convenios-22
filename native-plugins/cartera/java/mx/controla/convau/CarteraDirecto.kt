package mx.controla.convau

import android.app.Activity
import android.content.Intent
import com.getcapacitor.JSObject
import org.json.JSONArray
import org.json.JSONObject

/**
 * ═══════════════════════════════════════════════════════════════════
 * CarteraDirecto — Cartera se abre y se repinta desde Kotlin (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo mismo que HoyDirecto hizo con Hoy (v413 y v417), ahora con Cartera:
 *
 *   · ABRIR: al tocar «Cartera» en la barra, Kotlin arma el contenido con
 *     CarteraContrato y abre la pantalla EN ESE MISMO TOQUE. El aviso a
 *     JS sale igual que siempre; cuando JS termina su parte repinta
 *     encima con lo suyo (la pantalla ya está viva: salida 5 de ShellNav).
 *   · REPINTAR: con Cartera abierta, cada lectura nueva de la cartera
 *     nativa la repinta desde Kotlin, sin esperar a que el WebView se
 *     entere del cambio y mande su actualizarCartera.
 *
 * ═══ LA COMPUERTA ═══
 * Las dos cosas pasan solo si EspejoCartera.compuertaCerrada() dice que
 * no: en ESTE arranque el espejo ya confirmó una comparación idéntica y
 * ninguna diferencia, lo último que mandó JS era comparable (sin filtro
 * que deje clientes fuera) y no hay filtro ni búsqueda puestos en la
 * pantalla. Si no, todo va por JS, exactamente como en la v416. Por eso
 * la primera Cartera de cada arranque la pinta siempre JS: es la que
 * alimenta al espejo. (JS también manda actualizarCartera en cada cambio
 * de Firebase aunque Cartera esté cerrada, así que el espejo suele estar
 * confirmado antes del primer toque.)
 *
 * Si una diferencia se confirma DESPUÉS de que Kotlin pintó, se le piden
 * los datos a JS ('carteraPideDatos', el mismo evento que usa la pantalla
 * recreada) para que no se quede a la vista la versión de Kotlin.
 *
 * ═══ LO QUE KOTLIN NO ARMA ═══
 * Las miniaturas: se usan las últimas que mandó JS
 * (EspejoCartera.miniaturas). Un cliente fotografiado hace un momento
 * sale sin foto hasta que JS repinta, que es enseguida.
 *
 * El toque sobre un cliente (la ficha) NO pasa por aquí: sigue siendo
 * 'verFichaCliente' hacia JS, como siempre.
 *
 * Interruptores, cada uno por su lado:
 *   CARTERA_DIRECTO  en false, la barra abre Cartera solo por JS.
 *   REPINTAR_NATIVO  en false, Cartera solo se repinta por JS.
 * Los dos en false: exactamente la v416.
 *
 * v418: Kotlin arma Cartera con los FILTROS que tiene JS (la copia que
 * lleva CarteraNavegacion), así que un filtro puesto ya no cierra la
 * compuerta; repinta él mismo al tocar un filtro o la búsqueda
 * (pintarCon) y abre Cartera filtrada por vencidos desde Hoy
 * (abrirConFiltros). CarteraNavegacion.FILTROS_DIRECTOS en false vuelve
 * a la v417.
 */
object CarteraDirecto {

    const val CARTERA_DIRECTO = true
    const val REPINTAR_NATIVO = true

    /**
     * Con qué modo abre: el mismo que usa JS al tocar la pestaña
     * (_TAB_A_VISTA: cartera → dashboard → _abrirCarteraNativaSiCorresponde('urgencia')).
     */
    private const val MODO_INICIAL = "urgencia"

    private val hiloRepintado = java.util.concurrent.Executors.newSingleThreadExecutor(java.util.concurrent.ThreadFactory { r ->
        Thread(r, "CarteraRepintado").apply { isDaemon = true; priority = Thread.MIN_PRIORITY }
    })

    // Contadores para Ajustes → Permisos.
    @Volatile private var directas = 0
    @Volatile private var porJs = 0
    @Volatile private var ultimoMotivo = ""
    @Volatile private var msArmado = -1L
    @Volatile private var repintados = 0
    @Volatile private var repintesPorJs = 0
    @Volatile private var ultimoMotivoRepintado = ""
    @Volatile private var devueltasAJs = 0

    /** ¿Lo que está en pantalla lo pintó Kotlin? Ver diferenciaConfirmada. */
    @Volatile private var ultimoPintorKotlin = false

    /**
     * Lo registra CarteraSheetPlugin.load() en ShellNav para la pestaña de
     * Cartera. Corre en el principal, DESPUÉS de avisar a JS y de armar
     * el cierre diferido. true = ya se abrió (o se repintó) desde aquí;
     * false = se deja al camino de JS, que ya salió. Nunca lanza.
     */
    fun intentar(saliente: Activity): Boolean {
        try {
            // v419: sin WebView no hay camino de JS al que dejarlo (ArranqueNativo).
            if (!CARTERA_DIRECTO && !ArranqueNativo.sinJs()) return dejarAJs("interruptor apagado")
            val cerrada = EspejoCartera.compuertaCerrada()
            if (cerrada != null) return dejarAJs(cerrada)
            val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return dejarAJs("sin cartera nativa")
            // v418: con los filtros que tiene JS; sin saberlos todavía, lo arma JS.
            val filtros = CarteraNavegacion.filtrosParaPintar() ?: return dejarAJs("sin el estado de los filtros de JS")

            val t0 = System.nanoTime()
            val datos = try {
                datosNativos(crudos, filtros)
            } catch (_: HoyContrato.JsLanza) {
                return dejarAJs("la búsqueda hace fallar a JS")
            }
            msArmado = (System.nanoTime() - t0) / 1_000_000L

            // Cartera ya vive (quedó debajo de otra pantalla): se repinta
            // y se cierra la de encima, igual que cuando JS la encuentra viva.
            if (CarteraSheet.yaEstaAbierta()) {
                CarteraSheet.actualizarSiEstaAbierta(
                    datos.kpisJson, datos.gruposUrgenciaJson, datos.gruposZonaJson, datos.zonasDisponiblesJson
                )
                ultimoPintorKotlin = true
                ShellNav.destinoRepintadoEnSitio()
                directas++
                Traza.anota("cartera.directo", "repintada en sitio · armado " + msArmado + " ms")
                return true
            }

            // El mismo candado de doble toque que usa el plugin: si JS
            // llega a pedirla dentro de los 800 ms, su pedido deja sus
            // datos en el buzón y no lanza otra.
            if (!ShellNav.puedeLanzar("CarteraSheet")) return dejarAJs("doble toque")

            CarteraSheet.datosPendientes = datos
            val intent = Intent(saliente, CarteraSheet::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                putExtra(CarteraSheet.EXTRA_MODO_INICIAL, MODO_INICIAL)
            }
            saliente.startActivity(intent)
            ultimoPintorKotlin = true
            directas++
            Traza.anota("cartera.directo", "abierta desde Kotlin · armado " + msArmado + " ms")
            return true
        } catch (err: Throwable) {
            // Cualquier fallo aquí se resuelve solo: el aviso a JS ya
            // salió y su camino abre Cartera como siempre.
            Traza.anota("cartera.directo", err)
            return dejarAJs("error: " + err.javaClass.simpleName)
        }
    }

    /**
     * Lo llama FirebaseNativeBridge cada vez que llega una lectura nueva
     * de clientes. Nunca lanza ni bloquea: arma en su propio hilo y
     * CarteraSheet pinta en el principal, por el mismo camino que usa
     * actualizarCartera (actualizarSiEstaAbierta).
     */
    fun alCambiarLaCarteraNativa() {
        try {
            if (!REPINTAR_NATIVO && !ArranqueNativo.sinJs()) return
            if (!CarteraSheet.yaEstaAbierta()) return
            val cerrada = EspejoCartera.compuertaCerrada()
            if (cerrada != null) {
                repintesPorJs++
                ultimoMotivoRepintado = cerrada
                return
            }
            hiloRepintado.execute {
                try {
                    val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return@execute
                    // La compuerta se vuelve a mirar ya con los datos en
                    // la mano: pudo cerrarse mientras esto esperaba turno.
                    val otraVez = EspejoCartera.compuertaCerrada()
                    if (otraVez != null) {
                        repintesPorJs++
                        ultimoMotivoRepintado = otraVez
                        return@execute
                    }
                    // v418: con los filtros de JS; sin ellos, o si la búsqueda
                    // hace lanzar a JS, lo pinta (o no) JS.
                    val filtros = CarteraNavegacion.filtrosParaPintar() ?: return@execute
                    val d = try {
                        datosNativos(crudos, filtros)
                    } catch (_: HoyContrato.JsLanza) {
                        return@execute
                    }
                    CarteraSheet.actualizarSiEstaAbierta(
                        d.kpisJson, d.gruposUrgenciaJson, d.gruposZonaJson, d.zonasDisponiblesJson
                    )
                    ultimoPintorKotlin = true
                    repintados++
                } catch (err: Throwable) {
                    Traza.anota("cartera.repintado", err)
                }
            }
        } catch (err: Throwable) {
            Traza.anota("cartera.repintado", err)
        }
    }

    /** Lo llama EspejoCartera cada vez que JS manda Cartera: lo que se ve ahora es de JS. */
    fun pintoJs() {
        ultimoPintorKotlin = false
    }

    /**
     * El espejo acaba de confirmar una diferencia. Si lo que está en
     * pantalla lo pintó Kotlin, se le piden los datos a JS para que la
     * versión de Kotlin no se quede a la vista. Solo entonces: si lo pintó
     * JS, pedírselo otra vez haría que JS mandara, el espejo volviera a
     * diferir y se lo pidiera de nuevo, sin fin.
     */
    fun diferenciaConfirmada() {
        try {
            if (!ultimoPintorKotlin || !CarteraSheet.yaEstaAbierta()) return
            ultimoPintorKotlin = false
            devueltasAJs++
            // Al principal: esto llega desde el hilo de los espejos, y
            // notificar() despierta al WebView, que solo acepta llamadas
            // desde el hilo principal.
            ShellNav.enPrincipal { CarteraSheetPlugin.notificar("carteraPideDatos", JSObject()) }
        } catch (err: Throwable) {
            Traza.anota("cartera.directo", err)
        }
    }

    /**
     * Lo que Kotlin arma para la pantalla, en la forma del buzón de
     * CarteraSheet, con los filtros de JS (v418). Lanza HoyContrato.JsLanza
     * donde JS lanzaría: quien llama no pinta.
     */
    private fun datosNativos(crudos: List<Pair<String, Map<String, Any?>>>, filtros: CarteraContrato.Filtros): CarteraSheet.Datos {
        val contrato = CarteraContrato.conMiniaturas(
            CarteraContrato.armar(crudos, System.currentTimeMillis(), filtros),
            EspejoCartera.miniaturas
        )
        return CarteraSheet.Datos(
            kpisJson = aJson(contrato["kpis"]).toString(),
            gruposUrgenciaJson = aJson(contrato["gruposUrgencia"]).toString(),
            gruposZonaJson = aJson(contrato["gruposZona"]).toString(),
            zonasDisponiblesJson = aJson(contrato["zonasDisponibles"]).toString()
        )
    }

    private fun dejarAJs(motivo: String): Boolean {
        porJs++
        ultimoMotivo = motivo
        // v420: sin WebView no hay JS que la abra; la barra lo dice y
        // manda aquí a buscar el motivo.
        if (ArranqueNativo.sinJs()) Traza.anota("cartera.directo", "no abrió sin WebView: " + motivo)
        return false
    }

    /** Mapas y listas de Kotlin a org.json, para el buzón de CarteraSheet. */
    private fun aJson(v: Any?): Any = when (v) {
        null -> JSONObject.NULL
        is Map<*, *> -> {
            val o = JSONObject()
            for ((k, x) in v) o.put(k.toString(), aJson(x))
            o
        }
        is List<*> -> {
            val a = JSONArray()
            for (x in v) a.put(aJson(x))
            a
        }
        // Nunca null: JSONObject.put(k, null) BORRA la clave en Android.
        else -> v
    }

    /** Para Ajustes → Permisos. */
    fun resumen(): JSObject {
        val o = JSObject()
        o.put("activo", CARTERA_DIRECTO)
        o.put("repintarNativo", REPINTAR_NATIVO)
        o.put("directas", directas)
        o.put("porJs", porJs)
        o.put("ultimoMotivo", ultimoMotivo)
        o.put("msArmado", msArmado)
        o.put("repintados", repintados)
        o.put("repintesPorJs", repintesPorJs)
        o.put("ultimoMotivoRepintado", ultimoMotivoRepintado)
        o.put("devueltasAJs", devueltasAJs)
        o.put("compuerta", EspejoCartera.compuertaCerrada() ?: "")
        // v418: filtros y búsqueda desde Kotlin, y «Ver los vencidos».
        try { o.put("filtros", CarteraNavegacion.resumen()) } catch (t: Throwable) { Traza.anota("CarteraDirecto.resumen", t) }
        return o
    }

    // ═══════════════════════════════════════════════════════════════
    // v418 · FILTROS, BÚSQUEDA Y «VER LOS VENCIDOS» DESDE KOTLIN
    // ═══════════════════════════════════════════════════════════════
    // CarteraNavegacion avanza los filtros con el toque y, si esto dice
    // que sí, pide pintar (o abrir) aquí. La misma compuerta de siempre:
    // la del espejo de Cartera, con la cartera nativa leída.

    /** ¿Puede Kotlin repintar un filtro? null = sí; si no, el motivo. */
    fun motivoParaPintarFiltros(): String? = when {
        !REPINTAR_NATIVO && !ArranqueNativo.sinJs() -> "repintado nativo apagado"
        !CarteraSheet.yaEstaAbierta() -> "Cartera no está abierta"
        FirebaseNativeBridge.clientesCrudosParaEspejo() == null -> "sin cartera nativa"
        else -> EspejoCartera.compuertaCerrada()
    }

    /** Arma en su hilo y pinta en el principal. Nunca lanza. */
    fun pintarCon(filtros: CarteraContrato.Filtros) {
        try {
            hiloRepintado.execute {
                try {
                    val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo()
                    // La compuerta se vuelve a mirar con los datos en la mano.
                    if (crudos == null || EspejoCartera.compuertaCerrada() != null) {
                        CarteraNavegacion.noPinto(false)
                        return@execute
                    }
                    val d = try {
                        datosNativos(crudos, filtros)
                    } catch (_: HoyContrato.JsLanza) {
                        // JS tampoco va a pintar esta búsqueda: se queda lo de antes.
                        CarteraNavegacion.noPinto(true)
                        return@execute
                    }
                    CarteraSheet.actualizarSiEstaAbierta(
                        d.kpisJson, d.gruposUrgenciaJson, d.gruposZonaJson, d.zonasDisponiblesJson
                    )
                    ultimoPintorKotlin = true
                    CarteraNavegacion.pinto()
                } catch (err: Throwable) {
                    CarteraNavegacion.noPinto(false)
                    Traza.anota("cartera.filtros.pintar", err)
                }
            }
        } catch (err: Throwable) {
            CarteraNavegacion.noPinto(false)
            Traza.anota("cartera.filtros.pintar", err)
        }
    }

    /** ¿Puede Kotlin abrir Cartera con filtros («Ver los vencidos»)? null = sí. */
    fun motivoParaAbrirConFiltros(): String? = when {
        !CARTERA_DIRECTO && !ArranqueNativo.sinJs() -> "interruptor apagado"
        FirebaseNativeBridge.clientesCrudosParaEspejo() == null -> "sin cartera nativa"
        else -> EspejoCartera.compuertaCerrada()
    }

    /**
     * «Ver los vencidos» desde Hoy: abre Cartera (o la trae al frente si
     * ya vivía debajo) con `filtros`, armada aquí. true = la abrió Kotlin;
     * false = se deja a JS, cuyo 'verVencidos' sale de todas formas.
     * Hilo principal. Nunca lanza.
     */
    fun abrirConFiltros(saliente: Activity, filtros: CarteraContrato.Filtros): Boolean {
        try {
            if (motivoParaAbrirConFiltros() != null) return false
            val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return false
            val datos = try {
                datosNativos(crudos, filtros)
            } catch (_: HoyContrato.JsLanza) {
                return false
            }
            val intent = Intent(saliente, CarteraSheet::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                putExtra(CarteraSheet.EXTRA_MODO_INICIAL, MODO_INICIAL)
            }
            if (CarteraSheet.yaEstaAbierta()) {
                // Viva debajo: se repinta y se trae al frente (sin buzón:
                // onNewIntent le pide los datos a JS, que repinta igual).
                CarteraSheet.actualizarSiEstaAbierta(
                    datos.kpisJson, datos.gruposUrgenciaJson, datos.gruposZonaJson, datos.zonasDisponiblesJson
                )
                ultimoPintorKotlin = true
                saliente.startActivity(intent)
                Traza.anota("cartera.vencidos", "al frente desde Kotlin")
                return true
            }
            if (!ShellNav.puedeLanzar("CarteraSheet")) return false
            CarteraSheet.datosPendientes = datos
            saliente.startActivity(intent)
            ultimoPintorKotlin = true
            Traza.anota("cartera.vencidos", "abierta desde Kotlin")
            return true
        } catch (err: Throwable) {
            Traza.anota("cartera.vencidos", err)
            return false
        }
    }
    // ═══ fin de FILTROS DESDE KOTLIN (v418) ═══
}
