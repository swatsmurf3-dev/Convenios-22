package mx.controla.convau

import java.math.BigDecimal
import java.math.BigInteger
import java.math.MathContext
import java.math.RoundingMode
import java.util.TimeZone
import java.util.regex.Pattern

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaContrato — la ficha del cliente, armada del lado nativo (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Port de la parte de `window.openModal` (www/index.html) que arma
 * `datosFicha` —lo que JS le manda a NativeSheetPlugin.mostrarCliente—
 * y de las funciones de las que depende: estadoCliente, pagoIdx, fmt,
 * getHist, esNoContactable, _domicilioEsCoordenadas, _fichaFecha,
 * _fechaDeCalendario y _fichaProximoPago.
 *
 * NO SE LE ENTREGA A NADIE. La hoja se sigue pintando con lo que manda
 * JS. Esto solo lo usa el espejo de la ficha (NativeSheetPlugin →
 * EspejoFicha → Espejos.comparar) para decir, en el teléfono, si Kotlin
 * arma lo mismo. Es el paso 3 de MIGRACION.md.
 *
 * ─────────────────────────────────────────────────────────────────
 * QUÉ SE ARMA Y QUÉ NO
 * ─────────────────────────────────────────────────────────────────
 * Solo lo que sale del REGISTRO DEL CLIENTE (clientes/{clave} tal como
 * lo da DataSnapshot.value) y del reloj: los 31 campos de CAMPOS.
 *
 * Quedan FUERA, y el espejo no los compara (EXCLUIDOS):
 *   · fotoPersona, fotoDomicilio — salen de fotosClientes/{clave} por la
 *     red o de la memoria de _fotoFicha (v414), con un reloj de 2,5 s.
 *     El cliente solo trae las banderas; la foto no está en el registro.
 *   · pendientesJson — sale del nodo /compromisos (window._COMPROMISOS),
 *     que el lado nativo no lee.
 *   · fichaDirecta — el turno con el que Kotlin ya abrió esta ficha al
 *     tocar el cliente (v417, FichaDirecta.kt). Es del viaje, no del
 *     cliente.
 *   · fotosOrigen — de dónde salieron las fotos de JS ('memoria', 'red',
 *     'se agotó'…), para que el espejo de las fotos (v418,
 *     FichaCompleta.kt) no cuente un reloj agotado como diferencia.
 * Ningún otro campo depende de la interfaz: puedeCobrar, mostrarSaldo y
 * los demás son cálculo puro sobre el cliente.
 *
 * ─────────────────────────────────────────────────────────────────
 * JS AL PIE DE LA LETRA, CON SUS RAREZAS
 * ─────────────────────────────────────────────────────────────────
 * La misma regla que Cartera.kt: se copia lo que JS HACE, no lo que
 * quiso hacer. Si un día se corrige algo, se corrige en los dos lados a
 * la vez y con el espejo en verde.
 *
 * Por eso aquí NO se reutilizan Cartera.estado ni Cartera.pagoIdx:
 * Cartera.Cliente convierte todo a Int al leerlo y con eso pierde justo
 * lo que la ficha enseña. Con un número guardado como TEXTO, JS hace
 * cosas que un Int no reproduce:
 *
 *   · `"5" >= "30"` compara LETRAS: es true, y el cliente sale liquidado.
 *   · `c.pagoInicial + (...)` con pagoInicial "500" PEGA textos:
 *     "500" + 9120 = "5009120", y la deuda sale "$5,009,120".
 *   · `(c.pagosRealizados||0) + 1` con "5" da "51": el próximo pago se
 *     va 51 semanas adelante.
 *   · un convenio SIN numeroPagos: `0 >= undefined` es false, así que
 *     JS lo deja 'activo' donde Cartera.kt diría 'liquidado'.
 *
 * Todo eso es un defecto de datos, no de este port, y se reproduce tal
 * cual para que el espejo diga «idéntico» sobre la cartera real. Lo que
 * sí se reutiliza de HoyContrato es lo que ya resuelve exactamente lo
 * mismo: `esEspacioJs` (el `\s` de JS) y `fmt` para los números finitos
 * (medido contra la ICU real en espejo-hoy.mjs). `verdadero` y `texto`
 * se reescriben aquí porque la ficha llega a casos que Hoy no: un -0
 * calculado, y números con decimales o de más de 2^53 escritos como
 * texto (ver cada función).
 *
 * ─────────────────────────────────────────────────────────────────
 * LAS FECHAS (v414)
 * ─────────────────────────────────────────────────────────────────
 * Conviven DOS lecturas de fechaInicio y hay que copiar las dos:
 *
 *   · pagoIdx:              new Date('2026-07-20')  → medianoche UTC
 *   · _fichaFecha y
 *     _fichaProximoPago:    _fechaDeCalendario       → medianoche LOCAL
 *
 * La segunda es la corrección de la v414: en Monterrey la primera cae
 * el día 19 a las 18:00 y la ficha enseñaba el inicio un día antes y el
 * próximo pago en otro día de la semana. pagoIdx se dejó como estaba a
 * propósito (ver CAMBIOS-v414.md), y aquí también.
 *
 * El Date de JS se arma A MANO (días civiles + TimeZone.getOffset), no
 * con java.util.Calendar: Calendar es juliano antes de 1582, no sabe la
 * regla de JS de los años 0–99 (`new Date(99, 0, 1)` es 1999) y resuelve
 * a su manera la hora que no existe en un cambio de horario. Aquí se
 * sigue lo que hace V8, que es lo que corre en el WebView.
 *
 * `new Date(texto)` solo se sabe leer para lo que de verdad guarda la
 * app: AAAA-MM-DD (del <input type="date">), el formato ISO completo
 * con hora y zona, y la forma «vieja» AAAA-M-D con espacios u hora
 * (V8 la lee en hora local). Cualquier otra cosa que V8 adivine
 * («07/20/2026», «20 jul 2026») aquí da fecha inválida, y el espejo lo
 * dirá como diferencia: es un aviso de un dato raro, no un silencio.
 *
 * Kotlin puro, sin Android: lo prueban FichaContratoTest en el CI y
 * herramientas/espejo-ficha.mjs, que lo transcribe y lo compara contra
 * el openModal de producción ejecutado de verdad, en cinco zonas
 * horarias.
 */
object FichaContrato {

    /** Los campos de datosFicha que se arman aquí y compara el espejo, en el orden de openModal. */
    val CAMPOS: List<String> = listOf(
        "clienteId", "nombre", "telefono", "domicilio", "estado", "estadoTexto", "cuota", "diaPago",
        "saldoTexto", "mostrarWhatsapp", "mostrarSaldo", "mostrarProgreso", "pagosHechos", "pagosTotal",
        "pagosPct", "esNoContactable", "zonaOriginal", "puedeCobrar", "historialJson", "numCliente",
        "zona", "tipo", "deudaTotal", "inicial", "totalAbonado", "saldo", "fechaInicio", "proximoPago",
        "semanasAtraso", "montoAtraso", "notas",
    )

    /** Los de datosFicha que NO salen del registro del cliente. Ver la cabecera. */
    val EXCLUIDOS: List<String> = listOf("fotoPersona", "fotoDomicilio", "pendientesJson", "fichaDirecta", "fotosOrigen")

    private const val ZONA_NC = "Cambio de domicilio"
    private const val SIN_DIRECCION = "Sin dirección escrita · solo ubicación"
    private val ESTADO_TEXTO = mapOf(
        "liquidado" to "Liquidado", "activo" to "Activo", "vencido" to "Vencido", "ruta" to "Ruta"
    )
    private val DIAS = listOf("dom", "lun", "mar", "mié", "jue", "vie", "sáb")
    private val MESES = listOf("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")

    // ── La ficha ────────────────────────────────────────────────────

    /** Con lo que da FirebaseNativeBridge.clientesCrudosParaEspejo(): (clave, DataSnapshot.value). */
    fun armar(crudo: Pair<String, Map<String, Any?>>, ahoraMs: Long): Map<String, Any?> =
        armar(crudo.first, crudo.second, ahoraMs)

    /**
     * Los campos de CAMPOS, con los mismos valores que datosFicha después
     * de viajar por el puente de Capacitor (JSON): un NaN o un Infinity
     * llegan como null, y `historialJson` va ya leído como lista (la
     * hoja lo lee con JSONArray; el espejo compara lo que la hoja ve, no
     * los espacios del texto).
     *
     * Los valores del cliente van CRUDOS donde JS los pasa crudos
     * (`c.telefono || ''` deja pasar un número como número), igual que
     * en HoyContrato.
     */
    fun armar(clave: String, c: Map<String, Any?>, ahoraMs: Long): Map<String, Any?> {
        val hoy = ahoraMs.toDouble()
        val e = estado(c, hoy)
        val p: Any = o(c["pagosRealizados"], 0L)
        val esRuta = c["tipo"] == "ruta"
        val puedeCobrar = !esRuta && e != "liquidado"
        val pct = redondear(numero(p) / numero(c["numeroPagos"]) * 100)
        val acordado = sumar(c["pagoInicial"], numero(c["numeroPagos"]) * numero(c["cuotaSemanal"]))
        val cobrado = sumar(c["pagoInicial"], numero(p) * numero(c["cuotaSemanal"]))
        val pend = Math.max(0.0, numero(acordado) - numero(cobrado))
        val nc = esNoContactable(c)
        // JS llama a pagoIdx dos veces en la misma línea; con el mismo
        // reloj da lo mismo, así que aquí se calcula una.
        val atraso = Math.max(0.0, pagoIdx(c, hoy) - numero(p))

        val m = LinkedHashMap<String, Any?>()
        m["clienteId"] = clave
        m["nombre"] = o(c["nombre"], "")
        m["telefono"] = o(c["telefono"], "")
        m["domicilio"] = if (domicilioEsCoordenadas(c["domicilio"])) SIN_DIRECCION else o(c["domicilio"], "")
        m["estado"] = e
        m["estadoTexto"] = ESTADO_TEXTO[e] ?: e
        m["cuota"] = if (esRuta) "—" else fmt(c["cuotaSemanal"])
        m["diaPago"] = o(c["diaPago"], "")
        m["saldoTexto"] = if (esRuta) "" else if (pend > 0.0) "Saldo pendiente: " + fmt(pend) else "Liquidado"
        m["mostrarWhatsapp"] = verdadero(c["telefono"])
        m["mostrarSaldo"] = !esRuta
        m["mostrarProgreso"] = !esRuta
        m["pagosHechos"] = p
        m["pagosTotal"] = o(c["numeroPagos"], 0L)
        m["pagosPct"] = if (esRuta) 0L else json(pct)
        m["esNoContactable"] = nc
        m["zonaOriginal"] = if (nc && verdadero(c["zonaOriginal"])) c["zonaOriginal"] else ""
        m["puedeCobrar"] = puedeCobrar
        m["historialJson"] = historialDeLaFicha(c["historialPagos"])
        m["numCliente"] = texto(o(c["numCliente"], ""))
        m["zona"] = o(c["zona"], "")
        m["tipo"] = o(c["tipo"], "convenio")
        m["deudaTotal"] = if (esRuta) "" else fmt(acordado)
        m["inicial"] = if (esRuta) "" else fmt(o(c["pagoInicial"], 0L))
        // Sin la guarda de ruta, como en JS: una ruta enseña "$0".
        m["totalAbonado"] = fmt(cobrado)
        m["saldo"] = if (esRuta) "" else fmt(pend)
        m["fechaInicio"] = fichaFecha(c["fechaInicio"])
        m["proximoPago"] = if (esRuta) "" else fichaProximoPago(c)
        m["semanasAtraso"] = if (esRuta) 0L else json(atraso)
        m["montoAtraso"] = if (esRuta) "" else fmt(atraso * numero(o(c["cuotaSemanal"], 0L)))
        m["notas"] = o(c["notas"], "")
        return m
    }

    /** `({liquidado:'Liquidado',…})[e] || e` — la etiqueta del estado (v418: también la usa compartir). */
    internal fun estadoTexto(e: String): String = ESTADO_TEXTO[e] ?: e

    /** index.html — estadoCliente(c), con las comparaciones de JS. */
    fun estado(c: Map<String, Any?>, hoy: Double): String {
        if (c["tipo"] == "ruta") return if (verdadero(c["liquidadoManual"])) "liquidado" else "ruta"
        val p = o(c["pagosRealizados"], 0L)
        if (mayorOIgual(p, c["numeroPagos"])) return "liquidado"
        if (mayorQue(pagoIdx(c, hoy), p)) return "vencido"
        return "activo"
    }

    /**
     * index.html — pagoIdx(c): `new Date(c.fechaInicio)` (medianoche UTC
     * para AAAA-MM-DD) y `Math.min(..., c.numeroPagos)`. NaN donde JS da
     * NaN: sin fecha, o sin numeroPagos.
     */
    fun pagoIdx(c: Map<String, Any?>, hoy: Double): Double {
        val ini = nuevaFecha(c["fechaInicio"])
        return Math.min(Math.floor((hoy - ini) / (7 * 864e5)) + 1, numero(c["numeroPagos"]))
    }

    /**
     * `hist.slice().reverse().map(x=>({fecha:x.fecha||'', monto:x.monto||0, nota:x.nota||''}))`
     * sobre getHist(c). Un pago que no es objeto (texto suelto de un
     * formato viejo) no tiene .fecha: sale con los tres por omisión.
     * La fecha va CRUDA: la ficha no la lee, solo la enseña.
     */
    private fun historialDeLaFicha(h: Any?): List<Map<String, Any?>> {
        fun campo(x: Any?, k: String): Any? = (x as? Map<*, *>)?.get(k)
        val out = ArrayList<Map<String, Any?>>()
        for (x in historial(h).asReversed()) {
            val pago = LinkedHashMap<String, Any?>()
            pago["fecha"] = o(campo(x, "fecha"), "")
            pago["monto"] = o(campo(x, "monto"), 0L)
            pago["nota"] = o(campo(x, "nota"), "")
            out.add(pago)
        }
        return out
    }

    /**
     * index.html — getHist(c):
     * `(Array.isArray(h) ? [...h] : Object.values(h || {})).filter(x => x != null)`.
     *
     * Si Firebase lo guardó como OBJETO (claves push, o índices tan
     * salteados que ya no es arreglo), el SDK de Android lo entrega como
     * HashMap, SIN orden. JS lo recorre en el orden de Object.values:
     * primero las claves que son índice de arreglo, de menor a mayor, y
     * después las demás en el orden en que el SDK web las fue poniendo,
     * que es el de las claves de Firebase. Aquí se ordena igual; si no,
     * el historial saldría barajado.
     */
    private fun historial(h: Any?): List<Any?> = when {
        h is List<*> -> ArrayList(h)
        !verdadero(h) -> emptyList()
        h is Map<*, *> -> h.keys.map { it.toString() }.sortedWith(ORDEN_OBJECT_VALUES).map { h[it] }
        // Object.values de un texto da sus letras; de un número, nada.
        h is String -> h.map { it.toString() }
        else -> emptyList()
    }.filter { it != null }   // v421: sin los huecos, como getHist

    private val INDICE = Regex("0|[1-9][0-9]*")
    private val ENTERO_FIREBASE = Regex("-?0*[0-9]{1,10}")

    /** Clave que JS trata como índice de arreglo (0 … 2³²−2): va primero en Object.values. */
    private fun indiceDeArreglo(k: String): Long? =
        if (k.length <= 10 && INDICE.matches(k)) k.toLong().takeIf { it <= 4_294_967_294L } else null

    /** tryParseInt del SDK de Firebase: entero de 32 bits, con signo y ceros a la izquierda. */
    private fun enteroFirebase(k: String): Long? =
        if (ENTERO_FIREBASE.matches(k)) k.toLongOrNull()?.takeIf { it >= Int.MIN_VALUE && it <= Int.MAX_VALUE } else null

    /** nameCompare del SDK de Firebase: enteros primero (a igual valor, el más corto), luego texto. */
    private fun ordenFirebase(a: String, b: String): Int {
        if (a == b) return 0
        val na = enteroFirebase(a)
        val nb = enteroFirebase(b)
        return when {
            na != null && nb != null -> if (na == nb) a.length - b.length else na.compareTo(nb)
            na != null -> -1
            nb != null -> 1
            else -> a.compareTo(b)
        }
    }

    // internal (v418): FichaPendientes recorre /compromisos en este mismo orden.
    internal val ORDEN_OBJECT_VALUES = Comparator<String> { a, b ->
        val ia = indiceDeArreglo(a)
        val ib = indiceDeArreglo(b)
        when {
            ia != null && ib != null -> ia.compareTo(ib)
            ia != null -> -1
            ib != null -> 1
            else -> ordenFirebase(a, b)
        }
    }

    /** index.html — esNoContactable(c). */
    private fun esNoContactable(c: Map<String, Any?>): Boolean =
        verdadero(c["noContactable"]) || c["zona"] == ZONA_NC

    // ── Dinero ──────────────────────────────────────────────────────

    /**
     * `fmt(n)`: '$' + Number(n||0).toLocaleString('es-MX').
     *
     * HoyContrato.fmt recibe el número ya convertido; aquí falta lo de
     * antes y lo de las orillas:
     *   · `Number("abc")` es NaN y la ICU escribe "NaN": "$NaN" (un NaN
     *     que ya era número es falso en `n||0` y sale "$0");
     *   · un negativo que redondea a cero conserva el signo: "$-0".
     */
    fun fmt(v: Any?): String {
        val d = numero(o(v, 0L))
        if (d.isNaN()) return "\$NaN"
        if (d < 0.0 || (d == 0.0 && 1.0 / d < 0.0)) return "\$-" + HoyContrato.fmt(-d).substring(1)
        return HoyContrato.fmt(d)
    }

    // ── Domicilio ───────────────────────────────────────────────────

    /** `\s` de JS, que en Java solo serían los ASCII. Ver HoyContrato.esEspacioJs. */
    private const val ESP = "[\\t\\n\\u000B\\f\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]"

    /**
     * index.html — _domicilioEsCoordenadas:
     * `/^\s*Lat\s*-?\d+\.\d+\s*,\s*Lng\s*-?\d+\.\d+/i`. Solo el
     * principio (lookingAt, sin `$`). El `i` de JS sin `u` solo iguala
     * letras ASCII, igual que CASE_INSENSITIVE de Java sin UNICODE_CASE.
     */
    private val COORDENADAS: Pattern = Pattern.compile(
        "$ESP*Lat$ESP*-?[0-9]+\\.[0-9]+$ESP*,$ESP*Lng$ESP*-?[0-9]+\\.[0-9]+",
        Pattern.CASE_INSENSITIVE
    )

    fun domicilioEsCoordenadas(v: Any?): Boolean =
        COORDENADAS.matcher(texto(o(v, ""))).lookingAt()

    // ── Las fechas de la ficha ──────────────────────────────────────

    /** index.html — _fichaFecha: "20 jul 2026". Lo ilegible se enseña tal cual. */
    fun fichaFecha(v: Any?): String {
        if (!verdadero(v)) return ""
        val t = fechaDeCalendario(v)
        if (t.isNaN()) return texto(v)
        val f = camposLocales(t)
        return "" + f.dia + " " + MESES[f.mes] + " " + f.anio
    }

    /**
     * index.html — _fichaProximoPago: "lun 28 sep". Suma DÍAS de
     * calendario al inicio, como JS desde la v414. `(p + 1) * 7` con la
     * suma de JS: con pagosRealizados "5" son 51 semanas. Si la fecha
     * sale inválida, JS escribe literalmente "undefined NaN undefined".
     */
    fun fichaProximoPago(c: Map<String, Any?>): String {
        val fi = c["fechaInicio"]
        if (!verdadero(fi)) return ""
        val ini = fechaDeCalendario(fi)
        if (ini.isNaN()) return ""
        val f = camposLocales(ini)
        val salto = numero(sumar(o(c["pagosRealizados"], 0L), 1.0)) * 7
        val sig = fechaLocal(f.anio.toDouble(), f.mes.toDouble(), f.dia + salto)
        if (sig.isNaN()) return "undefined NaN undefined"
        val s = camposLocales(sig)
        return DIAS[s.semana] + " " + s.dia + " " + MESES[s.mes]
    }

    private val CALENDARIO = Regex("$ESP*([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})$ESP*")

    /**
     * index.html — _fechaDeCalendario (v414): AAAA-MM-DD es un DÍA del
     * calendario y se arma en hora local; lo demás va por `new Date(v)`
     * con el valor ORIGINAL (un número sigue siendo número).
     */
    fun fechaDeCalendario(v: Any?): Double {
        val m = CALENDARIO.matchEntire(if (v == null) "" else texto(v))
        if (m != null) {
            val g = m.groupValues
            return fechaLocal(g[1].toDouble(), g[2].toDouble() - 1, g[3].toDouble())
        }
        return nuevaFecha(v)
    }

    // ── El Date de JS, a mano ───────────────────────────────────────

    private const val MS_DIA = 86_400_000.0
    private const val MS_DIA_L = 86_400_000L
    private const val TIEMPO_MAX = 8.64e15
    /** V8 deja pasar hasta diez días más en hora local antes de pasarla a UTC. */
    private const val LOCAL_MAX = 8.64e15 + 864e6

    private class Campos(val anio: Long, val mes: Int, val dia: Int, val semana: Int)

    private fun truncar(x: Double): Double = if (x < 0.0) Math.ceil(x) else Math.floor(x)

    /** TimeClip: fuera de ±8.64e15 ms no hay fecha. */
    private fun recortarTiempo(t: Double): Double =
        if (t.isNaN() || t.isInfinite() || Math.abs(t) > TIEMPO_MAX) Double.NaN else truncar(t) + 0.0

    /** Días desde el 1-ene-1970 de una fecha gregoriana PROLÉPTICA (la de JS), mes 1..12. */
    private fun diasDesdeCivil(anio: Long, mes: Int, dia: Int): Long {
        val y = if (mes <= 2) anio - 1 else anio
        val era = Math.floorDiv(y, 400L)
        val yoe = y - era * 400
        val mp = if (mes > 2) mes - 3 else mes + 9
        val doy = (153 * mp + 2) / 5 + dia - 1
        val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146097 + doe - 719468
    }

    private fun civilDesdeDias(dias: Long): Campos {
        val z = dias + 719468
        val era = Math.floorDiv(z, 146097L)
        val doe = z - era * 146097
        val yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
        val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
        val mp = (5 * doy + 2) / 153
        val d = (doy - (153 * mp + 2) / 5 + 1).toInt()
        val m = (if (mp < 10) mp + 3 else mp - 9).toInt()
        val y = yoe + era * 400 + (if (m <= 2) 1 else 0)
        // El 1-ene-1970 fue jueves (4).
        return Campos(y, m - 1, d, Math.floorMod(dias + 4, 7L).toInt())
    }

    /** MakeDay de V8: año y mes truncados y con tope; el día se desborda solo. */
    private fun hacerDia(anio: Double, mes: Double, dia: Double): Double {
        if (!(anio >= -1_000_000.0 && anio <= 1_000_000.0)) return Double.NaN
        if (!(mes >= -10_000_000.0 && mes <= 10_000_000.0)) return Double.NaN
        if (dia.isNaN() || dia.isInfinite()) return Double.NaN
        var y = anio.toLong()
        var m = mes.toLong()
        y += m / 12
        m %= 12
        if (m < 0) {
            m += 12
            y -= 1
        }
        return diasDesdeCivil(y, m.toInt() + 1, 1).toDouble() + truncar(dia) - 1
    }

    /** Año, mes, día y día de la semana de un instante, en la zona del teléfono. */
    private fun camposLocales(t: Double): Campos {
        val ms = t.toLong()
        val local = ms + TimeZone.getDefault().getOffset(ms)
        return civilDesdeDias(Math.floorDiv(local, MS_DIA_L))
    }

    /**
     * Una hora LOCAL a instante, como V8: si esa hora no existe (el
     * salto de un cambio de horario) se usa la zona de ANTES del salto,
     * y si existe dos veces (el regreso), la primera.
     */
    private fun utcDeLocal(tLocal: Double): Double {
        if (tLocal.isNaN() || Math.abs(tLocal) > LOCAL_MAX) return Double.NaN
        val tz = TimeZone.getDefault()
        val t = tLocal.toLong()
        val antes = tz.getOffset(t - MS_DIA_L).toLong()
        val despues = tz.getOffset(t + MS_DIA_L).toLong()
        var elegido: Long? = null
        for (desfase in longArrayOf(antes, despues)) {
            val i = t - desfase
            if (tz.getOffset(i).toLong() == desfase && (elegido == null || i < elegido)) elegido = i
        }
        return (elegido ?: (t - antes)).toDouble()
    }

    /**
     * `new Date(anio, mes, dia)`: hora local, con la regla de JS de que
     * un año de 0 a 99 es 1900 + año.
     */
    private fun fechaLocal(anio: Double, mes: Double, dia: Double): Double {
        var y = anio
        if (!y.isNaN()) {
            val yi = truncar(y)
            if (yi >= 0.0 && yi <= 99.0) y = 1900 + yi
        }
        val dias = hacerDia(y, mes, dia)
        if (dias.isNaN()) return Double.NaN
        return recortarTiempo(utcDeLocal(dias * MS_DIA))
    }

    /** `new Date(v)` con UN argumento. */
    fun nuevaFecha(v: Any?): Double = when (val p = primitivo(v)) {
        null -> Double.NaN
        is String -> leerFecha(p)
        is Boolean -> if (p) 1.0 else 0.0
        is Double -> recortarTiempo(p)
        else -> Double.NaN
    }

    /**
     * El formato ISO que V8 lee primero: [+-]AAAAAA o AAAA, -MM, -DD, y
     * opcionalmente T hh:mm[:ss[.fff…]] con Z, ±hh:mm o ±hhmm. Sin hora
     * es UTC; con hora y sin zona, local. La t y la z minúsculas también
     * valen en V8.
     */
    private val ISO = Regex(
        "([+-][0-9]{6}|[0-9]{4})(?:-([0-9]{2})(?:-([0-9]{2}))?)?" +
            "(?:[Tt]([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:\\.([0-9]+))?)?([Zz]|[+-][0-9]{2}:?[0-9]{2})?)?"
    )

    /** El `\s` del lector viejo de V8: el de JS menos U+2028 y U+2029 (medido). */
    private const val ESP_V8 = "[\\t\\n\\u000B\\f\\r \\u00A0\\u1680\\u2000-\\u200A\\u202F\\u205F\\u3000\\uFEFF]"

    /**
     * La parte del lector viejo de V8 que puede salir de esta app:
     * AAAA-M-D (sin ceros, o con espacios alrededor) y AAAA-M-D h:mm[:ss[.f]].
     * Siempre en hora LOCAL, a diferencia de AAAA-MM-DD a secas.
     */
    private val LEGADO = Regex(
        "$ESP_V8*([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})" +
            "(?:$ESP_V8+([0-9]{1,2}):([0-9]{1,2})(?::([0-9]{1,2})(?:\\.([0-9]+))?)?)?$ESP_V8*"
    )

    private fun leerFecha(s: String): Double {
        val iso = ISO.matchEntire(s)
        if (iso != null) return fechaIso(iso.groupValues)
        val leg = LEGADO.matchEntire(s)
        if (leg != null) return fechaLegado(leg.groupValues)
        return Double.NaN
    }

    /** Los primeros tres dígitos de la fracción, como ReadMilliseconds de V8. */
    private fun milisegundos(fraccion: String): Int =
        if (fraccion.isEmpty()) 0 else (fraccion + "00").substring(0, 3).toInt()

    private fun fechaIso(g: List<String>): Double {
        // "-000000" no es un año válido en ISO (V8 lo manda al lector
        // viejo, que inventa otra cosa): aquí es fecha inválida.
        if (g[1] == "-000000") return Double.NaN
        val anio = g[1].toDouble()
        val mes = if (g[2].isEmpty()) 1 else g[2].toInt()
        val dia = if (g[3].isEmpty()) 1 else g[3].toInt()
        if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return Double.NaN
        val conHora = g[4].isNotEmpty()
        var ms = 0.0
        if (conHora) {
            val h = g[4].toInt()
            val mi = g[5].toInt()
            val se = if (g[6].isEmpty()) 0 else g[6].toInt()
            if (h > 24 || mi > 59 || se > 59) return Double.NaN
            // 24:00 solo con todo lo demás en cero.
            if (h == 24 && (mi != 0 || se != 0 || g[7].any { it != '0' })) return Double.NaN
            ms = h * 3_600_000.0 + mi * 60_000.0 + se * 1000.0 + milisegundos(g[7])
        }
        val dias = hacerDia(anio, (mes - 1).toDouble(), dia.toDouble())
        if (dias.isNaN()) return Double.NaN
        val t = dias * MS_DIA + ms
        val zona = g[8]
        if (!conHora) return recortarTiempo(t)
        if (zona.isEmpty()) return recortarTiempo(utcDeLocal(t))
        if (zona == "Z" || zona == "z") return recortarTiempo(t)
        val hh = zona.substring(1, 3).toInt()
        val mm = zona.substring(zona.length - 2).toInt()
        if (hh > 23 || mm > 59) return Double.NaN
        val desfase = (hh * 60 + mm) * 60_000.0
        return recortarTiempo(if (zona[0] == '+') t - desfase else t + desfase)
    }

    private fun fechaLegado(g: List<String>): Double {
        var anio = g[1].toInt()
        // Con un "año" de 1 a 31 V8 lee mes/día/año: fuera de lo que se
        // sabe leer aquí.
        if (anio in 1..31) return Double.NaN
        if (anio in 0..49) anio += 2000 else if (anio in 50..99) anio += 1900
        val mes = g[2].toInt()
        val dia = g[3].toInt()
        if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return Double.NaN
        var ms = 0.0
        if (g[4].isNotEmpty()) {
            val h = g[4].toInt()
            val mi = g[5].toInt()
            val se = if (g[6].isEmpty()) 0 else g[6].toInt()
            val mil = milisegundos(g[7])
            if (h > 24 || mi > 59 || se > 59) return Double.NaN
            if (h == 24 && (mi != 0 || se != 0 || mil != 0)) return Double.NaN
            ms = h * 3_600_000.0 + mi * 60_000.0 + se * 1000.0 + mil
        }
        val dias = hacerDia(anio.toDouble(), (mes - 1).toDouble(), dia.toDouble())
        if (dias.isNaN()) return Double.NaN
        return recortarTiempo(utcDeLocal(dias * MS_DIA + ms))
    }

    // ── Los valores de JS ───────────────────────────────────────────

    /**
     * `if (v)` de JS. Igual que HoyContrato.verdadero salvo en una cosa:
     * aquí -0.0 TAMBIÉN es falso, y sin depender de cómo compara Kotlin
     * un Double que llegó como Any (con equals(), -0.0 no es 0.0). El
     * -0 sí sale en la ficha: 0 semanas de atraso por una cuota negativa
     * da -0, y JS escribe "$0", no "$-0".
     */
    // internal (v418): FichaPendientes y FichaAcciones usan las mismas verdades de JS.
    internal fun verdadero(v: Any?): Boolean = when (v) {
        null -> false
        is Boolean -> v
        is Double -> !v.isNaN() && Math.abs(v) > 0.0
        is Float -> !v.isNaN() && Math.abs(v) > 0f
        is Number -> v.toLong() != 0L
        is String -> v.isNotEmpty()
        else -> true
    }

    /** `v || def`. */
    internal fun o(v: Any?, def: Any): Any = if (verdadero(v)) v!! else def

    /** Lo que pasa por JSON.stringify: NaN e Infinity llegan como null. */
    private fun json(d: Double): Any? = if (d.isNaN() || d.isInfinite()) null else d

    /**
     * ToPrimitive: null (undefined), Boolean, Double o String. Un objeto
     * es "[object Object]" y un arreglo, sus elementos unidos con comas.
     */
    private fun primitivo(v: Any?): Any? = when (v) {
        null -> null
        is String -> v
        is Boolean -> v
        is Number -> v.toDouble()
        is Map<*, *> -> "[object Object]"
        is List<*> -> texto(v)
        else -> v.toString()
    }

    /** `Number(v)`. */
    fun numero(v: Any?): Double = when (val p = primitivo(v)) {
        null -> Double.NaN
        is Boolean -> if (p) 1.0 else 0.0
        is Double -> p
        is String -> textoANumero(p)
        else -> Double.NaN
    }

    /** `a + b` con b número: si a es texto, PEGA. */
    internal fun sumar(a: Any?, b: Double): Any {
        val p = primitivo(a)
        if (p is String) return p + numeroJs(b)
        return numero(p) + b
    }

    /** IsLessThan de JS: dos textos se comparan letra por letra; si no, como números. null = undefined (hubo NaN). */
    private fun menorQue(a: Any?, b: Any?): Boolean? {
        val pa = primitivo(a)
        val pb = primitivo(b)
        if (pa is String && pb is String) return pa < pb
        val x = numero(pa)
        val y = numero(pb)
        if (x.isNaN() || y.isNaN()) return null
        return x < y
    }

    private fun mayorOIgual(a: Any?, b: Any?): Boolean = menorQue(a, b) == false
    private fun mayorQue(a: Any?, b: Any?): Boolean = menorQue(b, a) == true

    /** Math.round de JS: el .5 hacia arriba, también en negativos (-2.5 → -2). */
    private fun redondear(x: Double): Double {
        if (x.isNaN() || x.isInfinite()) return x
        val f = Math.floor(x)
        return if (x - f >= 0.5) f + 1 else f
    }

    /** `String(v)` de JS para lo que llega de Firebase. */
    fun texto(v: Any?): String = when (v) {
        null -> "undefined"
        is String -> v
        is Boolean -> v.toString()
        is Long, is Int, is Short, is Byte -> {
            val l = (v as Number).toLong()
            // Más allá de 2^53 JS ya tiene un double redondeado.
            if (l >= -(1L shl 53) && l <= (1L shl 53)) l.toString() else numeroJs(l.toDouble())
        }
        is Number -> numeroJs(v.toDouble())
        is Map<*, *> -> "[object Object]"
        is List<*> -> v.joinToString(",") { if (it == null) "" else texto(it) }
        else -> v.toString()
    }

    /**
     * Number.prototype.toString de JS: los dígitos MÁS CORTOS que vuelven
     * al mismo double, con exponente desde 1e21 y desde 1e-7.
     *
     * No se usa Double.toString: antes de Java 19 no siempre da los más
     * cortos, y el formato es otro ("1.0E21" contra "1e+21").
     */
    fun numeroJs(d: Double): String {
        if (d.isNaN()) return "NaN"
        if (d == 0.0) return "0"
        if (d.isInfinite()) return if (d > 0.0) "Infinity" else "-Infinity"
        if (d < 0.0) return "-" + numeroJs(-d)
        if (d < 9.007199254740992E15 && d == Math.floor(d)) return d.toLong().toString()
        val (digitos, n) = digitosCortos(d)
        val k = digitos.length
        return when {
            n in k..21 -> digitos + "0".repeat(n - k)
            n in 1..21 -> digitos.substring(0, n) + "." + digitos.substring(n)
            n in -5..0 -> "0." + "0".repeat(-n) + digitos
            else -> {
                val e = n - 1
                (if (k == 1) digitos else digitos.substring(0, 1) + "." + digitos.substring(1)) +
                    "e" + (if (e >= 0) "+" else "-") + Math.abs(e)
            }
        }
    }

    /**
     * Los k dígitos más cortos s y el exponente n con d = 0.s × 10^n. Con
     * k dígitos se prueban los dos vecinos del valor exacto; si los dos
     * vuelven a d, gana el más cercano (el que da HALF_EVEN).
     */
    private fun digitosCortos(d: Double): Pair<String, Int> {
        val exacto = BigDecimal(d)
        for (p in 1..17) {
            val cerca = exacto.round(MathContext(p, RoundingMode.HALF_EVEN))
            var elegido: BigDecimal? = if (vuelve(cerca, d)) cerca else null
            if (elegido == null) {
                val modo = if (cerca < exacto) RoundingMode.CEILING else RoundingMode.FLOOR
                val otro = exacto.round(MathContext(p, modo))
                if (vuelve(otro, d)) elegido = otro
            }
            if (elegido != null) {
                val limpio = elegido.stripTrailingZeros()
                val digitos = limpio.unscaledValue().toString()
                return digitos to (digitos.length - limpio.scale())
            }
        }
        // 17 dígitos siempre bastan para un double; no se llega aquí.
        val limpio = exacto.round(MathContext(17, RoundingMode.HALF_EVEN)).stripTrailingZeros()
        val digitos = limpio.unscaledValue().toString()
        return digitos to (digitos.length - limpio.scale())
    }

    private fun vuelve(b: BigDecimal, d: Double): Boolean = java.lang.Double.parseDouble(b.toString()) == d

    private val DECIMAL = Regex("[+-]?(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)(?:[eE][+-]?[0-9]+)?")
    private val HEX = Regex("0[xX]([0-9a-fA-F]+)")
    private val OCTAL = Regex("0[oO]([0-7]+)")
    private val BINARIO = Regex("0[bB]([01]+)")

    /**
     * `Number(texto)`: sin espacios de JS a los lados; vacío es 0;
     * "Infinity", 0x…, 0o…, 0b… y decimales con exponente. Lo demás NaN
     * ("1,250" y "12px" también: Number no es parseFloat).
     */
    fun textoANumero(s: String): Double {
        var i = 0
        var j = s.length
        while (i < j && HoyContrato.esEspacioJs(s[i])) i++
        while (j > i && HoyContrato.esEspacioJs(s[j - 1])) j--
        val t = s.substring(i, j)
        if (t.isEmpty()) return 0.0
        when (t) {
            "Infinity", "+Infinity" -> return Double.POSITIVE_INFINITY
            "-Infinity" -> return Double.NEGATIVE_INFINITY
        }
        HEX.matchEntire(t)?.let { return entero(it.groupValues[1], 16) }
        OCTAL.matchEntire(t)?.let { return entero(it.groupValues[1], 8) }
        BINARIO.matchEntire(t)?.let { return entero(it.groupValues[1], 2) }
        if (DECIMAL.matches(t)) return java.lang.Double.parseDouble(t)
        return Double.NaN
    }

    private fun entero(digitos: String, base: Int): Double =
        java.lang.Double.parseDouble(BigInteger(digitos, base).toString())
}
