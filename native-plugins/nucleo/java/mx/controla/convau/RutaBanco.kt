package mx.controla.convau

/**
 * RutaBanco — la lista «Ruta de hoy» de Hoy, armada en Kotlin (v419).
 *
 * Port de `_rutaListaAJson()` y `_rutaListaBoletoAJson(c, orden)` de
 * www/index.html. Hasta la v418 esta lista solo la armaba JS y Kotlin
 * reusaba la última que llegó (HoyDirecto.ultimaRutaJson). Con el WebView
 * apagado no llega ninguna: sin esto, el hexágono «Ruta de hoy» no
 * aparecería.
 *
 * Con JS encendido se sigue pintando la de JS y esta solo se compara
 * (espejo «rutaBanco», Ajustes → Permisos). La comprueba contra el JS real
 * herramientas/espejo-ruta-banco.mjs, y RutaBancoTest con sus casos.
 *
 * NO confundir con el TIPO de cliente 'ruta' (estadoCliente): esta es la
 * lista que manda el banco, en su orden (`ordenRuta`), con su cifra
 * (`pagoRequerido`, que no es cuotaSemanal).
 *
 * Los valores van CRUDOS donde JS los pasa crudos (`c.telefono||''` deja
 * pasar un número como número), igual que HoyContrato y FichaContrato.
 */
object RutaBanco {

    /**
     * `lista.filter(c=>c.ordenRuta!=null)
     *       .sort((a,b)=>(a.ordenRuta||0)-(b.ordenRuta||0))
     *       .map(c=>_rutaListaBoletoAJson(c, c.ordenRuta))`
     *
     * `crudos` en el orden de la cartera (el de getList()). sortedWith es
     * estable, como el sort de V8: a igual orden, se queda el de la cartera.
     */
    fun lista(crudos: List<Pair<String, Map<String, Any?>>>): List<Map<String, Any?>> =
        crudos.filter { it.second["ordenRuta"] != null }
            .sortedWith { a, b -> comparar(a.second["ordenRuta"], b.second["ordenRuta"]) }
            .map { boleto(it.first, it.second, it.second["ordenRuta"]) }

    /** `(a||0)-(b||0)` como resultado de comparador: NaN cuenta como empate. */
    internal fun comparar(a: Any?, b: Any?): Int {
        val x = CarteraContrato.numeroJs(CarteraContrato.oJs(a, 0L)) -
            CarteraContrato.numeroJs(CarteraContrato.oJs(b, 0L))
        return when {
            x.isNaN() || x == 0.0 -> 0
            x < 0.0 -> -1
            else -> 1
        }
    }

    /** `_rutaListaBoletoAJson(c, orden)`. */
    fun boleto(clave: String, c: Map<String, Any?>, orden: Any?): Map<String, Any?> {
        val req = c["pagoRequerido"]
        // req!=null && req>0: `>` pasa por ToNumber ("500" > 0 es true).
        val hayReq = req != null && CarteraContrato.numeroJs(req) > 0.0
        val dias = c["diasAtraso"]
        // [c.zona||'', (dias!=null?`${dias} días`:'')].filter(Boolean).join(' · ')
        val partes = listOf<Any?>(
            CarteraContrato.oJs(c["zona"], ""),
            if (dias != null) HoyContrato.texto(dias) + " días" else ""
        ).filter { HoyContrato.verdadero(it) }
        val meta = partes.joinToString(" · ") { HoyContrato.texto(it) }
        val nombre = CarteraContrato.oJs(c["nombre"], "Sin nombre")

        val m = LinkedHashMap<String, Any?>()
        m["clienteId"] = clave
        m["numero"] = HoyContrato.texto(orden)
        m["iniciales"] = HoyContrato.iniciales(c["nombre"])
        m["nombre"] = HoyContrato.texto(orden) + " · " + HoyContrato.texto(nombre)
        m["apellido"] = HoyContrato.apellido(c["nombre"])
        m["estado"] = "ruta"
        m["estadoTexto"] = if (hayReq) "" else "Sin cifra"
        m["montoTxt"] = if (hayReq) CobroRapido.fmtJs(req) else ""
        m["montoNum"] = if (hayReq) req else 0L
        m["domicilio"] = CarteraContrato.oJs(c["domicilio"], "")
        m["telefono"] = CarteraContrato.oJs(c["telefono"], "")
        m["meta"] = meta
        m["puedeCobrar"] = false
        return m
    }
}
