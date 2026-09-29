package mx.controla.convau

import java.text.Normalizer

/**
 * EscaneoAlta — lo que se hace con la lectura de la foto del alta (v419).
 *
 * Port de la normalización de `_analizarImagenAlta` (www/ia-mensajes.js):
 * Gemini devuelve un JSON con lo que leyó del convenio, del PAX o del
 * Sistema Regional, y aquí se deja listo para los campos de Nuevo cliente:
 * importes con la convención mexicana (coma de miles, punto decimal),
 * teléfono a 10 dígitos, día de pago con su acento, las cifras del SRCyC a
 * Notas (nunca a los campos del convenio) y el aviso cuando plazo × cuota
 * no cuadra con la deuda.
 *
 * Con esto la hoja de Nuevo cliente lee la foto sin JS: la reducción de la
 * imagen y la llamada a Gemini las hace EscaneoAltaNativo (nativesheet/).
 * Lo comprueba contra el JS real herramientas/espejo-escaneo-alta.mjs, que
 * genera EscaneoAltaTest.
 *
 * Los valores de `ex` son los de JSON.parse: String, Number (Long/Double),
 * Boolean, Map, List o null. Se tratan con las verdades de JS.
 */
object EscaneoAlta {

    /** La lectura no trajo ningún campo del alta: el texto que dice JS. */
    class SinDatos : Exception("No se leyó ningún dato. Acerca más la cámara o mejora la luz.")

    /** `lim` en el orden de JS; `avisoCuadre` "" si cuadra o no se puede saber. */
    class Resultado(val lim: LinkedHashMap<String, String?>, val avisoCuadre: String)

    /** Los campos del alta (ALTA_CAMPOS): si ninguno llegó, no se leyó nada. */
    val CAMPOS = listOf(
        "numCliente", "nombre", "telefono", "domicilio", "tipo", "diaPago",
        "deudaTotal", "pagoInicial", "numeroPagos", "cuotaSemanal", "fechaInicio", "notas"
    )

    private val DIAS = listOf("Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo")

    /**
     * La normalización completa. `hoy` es `new Date().toLocaleDateString('es-MX')`
     * (D/M/AAAA sin ceros), para el encabezado de las notas del SRCyC.
     * Lanza SinDatos si no quedó ningún campo.
     */
    fun normalizar(ex: Map<String, Any?>, hoy: String): Resultado {
        val lim = LinkedHashMap<String, String?>()
        lim["numCliente"] = ex["numCliente"]?.let { recortar(trimJs(texto(it)), 40) }
        lim["nombre"] = ex["nombre"]?.let { recortar(trimJs(texto(it)), 80) }
        lim["telefono"] = ex["telefono"]?.let { ultimos(texto(it).filter { c -> c in '0'..'9' }, 10) }
        lim["domicilio"] = ex["domicilio"]?.let { recortar(trimJs(texto(it)), 200) }
        val tipo = ex["tipo"]
        lim["tipo"] = if (tipo == "convenio" || tipo == "ruta") tipo as String else null
        lim["diaPago"] = null
        lim["deudaTotal"] = num(ex["deudaTotal"])
        lim["pagoInicial"] = num(ex["pagoInicial"])
        lim["numeroPagos"] = num(ex["numeroPagos"])
        lim["cuotaSemanal"] = num(ex["cuotaSemanal"])
        val tel = lim["telefono"]
        if (tel != null && tel.isNotEmpty() && tel.length < 10) lim["telefono"] = null

        val notas = ArrayList<String>()
        val fi = ex["fechaInicio"]
        lim["fechaInicio"] = if (HoyContrato.verdadero(fi) && Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(trimJs(texto(fi)))) trimJs(texto(fi)) else null

        if (HoyContrato.verdadero(ex["srcPlanPago"])) notas.add("Segmento/plan: " + recortar(trimJs(texto(ex["srcPlanPago"])), 40))
        mny(ex["srcSaldoActual"])?.let { notas.add("Saldo actual (lo que resta hoy): $it") }
        if (HoyContrato.verdadero(ex["srcProximoRecibo"])) notas.add("Próximo recibo: " + recortar(trimJs(texto(ex["srcProximoRecibo"])), 40))
        num(ex["srcRecibosAtrasados"])?.let { notas.add("Recibos atrasados: $it") }
        mny(ex["srcSaldoTotal"])?.let { notas.add("Saldo total: $it") }
        mny(ex["srcPagoRequerido"])?.let { notas.add("Pago requerido: $it") }
        mny(ex["srcPagoSugerido"])?.let { notas.add("Pago sugerido: $it") }
        mny(ex["srcPagoLiquidar"])?.let { notas.add("Pago para liquidar: $it") }
        mny(ex["srcImporteAtraso"])?.let { notas.add("Importe en atraso: $it") }
        mny(ex["srcMoratorio"])?.let { notas.add("Moratorio: $it") }
        num(ex["srcPeriodoAtraso"])?.let { notas.add("Periodos de atraso: $it") }
        lim["notas"] = if (notas.isEmpty()) null else "Leído del Sistema Regional el $hoy:\n· " + notas.joinToString("\n· ")

        val dia = ex["diaPago"]
        if (HoyContrato.verdadero(dia)) {
            val d = sinAcentos(texto(dia).lowercase())
            DIAS.firstOrNull { sinAcentos(it.lowercase()) == d }?.let { lim["diaPago"] = it }
        }

        // Number(lim.x): un texto de dígitos o null (→ 0).
        var aviso = ""
        val np = lim["numeroPagos"]?.toDoubleOrNull() ?: 0.0
        val cu = lim["cuotaSemanal"]?.toDoubleOrNull() ?: 0.0
        val dt = lim["deudaTotal"]?.toDoubleOrNull() ?: 0.0
        if (np > 0 && cu > 0 && dt > 0) {
            val esperado = np * cu
            val desvio = Math.abs(esperado - dt) / dt
            if (desvio > 0.02) {
                aviso = "⚠️ No cuadra: ${HoyContrato.texto(np)} pagos × \$${local(cu)} = \$${local(esperado)}, " +
                    "pero la deuda leída es \$${local(dt)}. Revisa esos tres números contra la pantalla antes de aplicar."
            }
        }

        if (CAMPOS.none { lim[it] != null }) throw SinDatos()
        return Resultado(lim, aviso)
    }

    /**
     * `num` de JS: importes y conteos a un entero en texto, o null. La coma
     * separa miles y el punto decimales; un único separador seguido de
     * EXACTAMENTE 3 dígitos es de miles ("12.500" son doce mil quinientos).
     */
    fun num(v: Any?): String? {
        if (v == null) return null
        var t = texto(v).filter { it in '0'..'9' || it == '.' || it == ',' }
        if (t.isEmpty()) return null
        val separadores = t.count { it == '.' || it == ',' }
        if (separadores == 1 && Regex("[.,]\\d{3}$").containsMatchIn(t)) {
            t = t.filter { it != '.' && it != ',' }
        } else {
            val ultimoPunto = t.lastIndexOf('.')
            val ultimaComa = t.lastIndexOf(',')
            if (ultimoPunto > -1 && ultimoPunto > ultimaComa) {
                t = t.replace(",", "")
            } else if (ultimaComa > -1 && Regex(",\\d{1,2}$").containsMatchIn(t)) {
                // .replace(',', '.') de JS cambia SOLO la primera coma.
                t = t.replace(".", "").replaceFirst(",", ".")
            } else {
                t = t.filter { it != '.' && it != ',' }
            }
        }
        val n = redondearJs(parseFloatJs(t))
        return if (!n.isNaN() && !n.isInfinite() && n >= 0) HoyContrato.texto(n + 0.0) else null
    }

    /** `num(v)` → '$' + toLocaleString('es-MX'); "0" también cuenta (es texto). */
    private fun mny(v: Any?): String? = num(v)?.let { HoyContrato.fmt(it.toDouble()) }

    /** Number.toLocaleString('es-MX') (sin el "$" de fmt). */
    private fun local(d: Double): String = HoyContrato.fmt(d).substring(1)

    /** parseFloat de JS sobre un texto de solo dígitos, puntos y comas. */
    internal fun parseFloatJs(t: String): Double {
        val m = Regex("^(\\d+(\\.\\d*)?|\\.\\d+)").find(t) ?: return Double.NaN
        return m.value.toDouble()
    }

    /** Math.round de JS (el .5 va hacia +∞). */
    internal fun redondearJs(x: Double): Double {
        if (x.isNaN() || x.isInfinite()) return x
        val piso = Math.floor(x)
        return if (x - piso >= 0.5) piso + 1 else piso
    }

    /** `String(v)` de JS para lo que da JSON.parse. */
    private fun texto(v: Any?): String = HoyContrato.texto(v)

    /** String.prototype.trim de JS (sus espacios, no los de Java). */
    internal fun trimJs(s: String): String {
        var i = 0
        var j = s.length
        while (i < j && HoyContrato.esEspacioJs(s[i])) i++
        while (j > i && HoyContrato.esEspacioJs(s[j - 1])) j--
        return s.substring(i, j)
    }

    /** `.slice(0, n)` en unidades UTF-16, como JS. */
    private fun recortar(s: String, n: Int): String = if (s.length <= n) s else s.substring(0, n)

    /** `.slice(-n)`. */
    private fun ultimos(s: String, n: Int): String = if (s.length <= n) s else s.substring(s.length - n)

    /** `.normalize('NFD').replace(/[̀-ͯ]/g, '')`. */
    private fun sinAcentos(s: String): String =
        Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("[\\u0300-\\u036f]"), "")

    /**
     * Lo que hacía `limpiar` antes de pasar el resultado a la hoja por el
     * puente: saltos de línea a " · ", fuera comillas y barras, trim. La hoja
     * nativa se escribió para ese texto, así que se le entrega igual.
     */
    fun paraLaHoja(v: String?): String? = v?.let {
        trimJs(it.replace(Regex("[\\r\\n]+"), " · ").replace(Regex("[\\\\\"'\\u201C\\u201D]"), ""))
    }
}
