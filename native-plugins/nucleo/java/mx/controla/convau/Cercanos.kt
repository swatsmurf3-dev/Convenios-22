package mx.controla.convau

import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * Cercanos — «Cerca de mí» (v473, Gala.CERCA_DE_MI)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Los clientes de la cartera a 1 km o menos de donde está el gestor, por
 * cercanía, con la cifra, el letrero y el tono de cada uno. Lo pinta
 * HoyRutaMapa (hoy) en su modo «cerca». PLAN-GALA.md §35.
 *
 * QUIÉN ENTRA: toda la cartera con punto (MapaRuta.casa), menos los
 * liquidados, los cobrados hoy, los de «Sin deuda» vigente y los no
 * contactables (a esos no se les visita).
 *
 * LA DISTANCIA es la del banco (PuntosDeGestion.metros).
 *
 * LA CIFRA Y EL LETRERO, por caso:
 *  · convenio (con plan, numeroPagos > 0): la cuota semanal; «VENCIDO», o
 *    «PAGA HOY» / «paga el lunes» / «al corriente»;
 *  · del banco (sin plan y con pagoRequerido o diasAtraso): el pago
 *    requerido y «pago requerido», o «sin cifra»;
 *  · tipo ruta sin capa del banco: sin cifra y «RUTA» (ruta no trae monto);
 *  · lo demás: sin cifra y «sin cifra».
 *
 * Kotlin PURO (CLAUDE.md §1): sin Android. Lo prueba CercanosTest. Ningún
 * texto sale vacío (CLAUDE.md §8), salvo `monto`, que vacío quiere decir
 * «sin cifra» y lo dice el letrero.
 */
object Cercanos {

    /** Hasta dónde es «cerca». */
    const val RADIO_M = 1000.0

    /** Cuántos como máximo: más puntos ya no se leen en el mapa. */
    const val TOPE = 30

    /** El color del aro del número (el de CLAUDE.md §12), siempre con su letrero. */
    enum class Tono { CORRIENTE, VENCIDO, BANCO }

    class Cerca(
        val clienteId: String,
        /** El número por cercanía: «1» es el más cercano. */
        val orden: String,
        val nombre: String,
        val numero: String,
        val metros: Double,
        /** «$250»; "" sin cifra (el letrero lo dice). */
        val monto: String,
        val etiqueta: String,
        val tono: Tono,
        /** «Mainero · 137 días»: la zona y, si es del banco, sus días de atraso. */
        val meta: String,
        /** Para WhatsApp, tal como viene; "" sin teléfono. */
        val telefono: String,
        val lat: Double,
        val lng: Double,
    )

    class Resultado(
        /** Los de 1 km o menos, por cercanía, hasta el tope. */
        val cerca: List<Cerca>,
        /** Cuántos había a 1 km o menos (puede ser más que `cerca`). */
        val dentro: Int,
        /** Si no hay nadie a 1 km, el más cercano de todos; si no, null. */
        val masCercano: Cerca?,
        /** Cuántos de la cartera entran y tienen punto. */
        val conPunto: Int,
    )

    private class Candidato(val clave: String, val v: Map<String, Any?>, val punto: MapaRuta.Punto, val metros: Double)

    fun buscar(
        crudos: List<Pair<String, Map<String, Any?>>>,
        yoLat: Double,
        yoLng: Double,
        ahoraMs: Long,
        zona: TimeZone,
        radio: Double = RADIO_M,
        tope: Int = TOPE,
    ): Resultado {
        val hoy = fechaDeHoy(ahoraMs, zona)
        val todos = ArrayList<Candidato>()
        for ((clave, v) in crudos) {
            val p = MapaRuta.casa(v) ?: continue
            if (!entra(v, ahoraMs, zona, hoy)) continue
            todos.add(Candidato(clave, v, p, PuntosDeGestion.metros(yoLat, yoLng, p.lat, p.lng)))
        }
        todos.sortWith(compareBy<Candidato> { it.metros }.thenBy { it.clave })
        val dentro = todos.filter { it.metros <= radio }
        val cerca = dentro.take(maxOf(1, tope)).mapIndexed { i, c -> armar(c, i + 1, ahoraMs, zona) }
        val masCercano = if (cerca.isEmpty()) todos.firstOrNull()?.let { armar(it, 1, ahoraMs, zona) } else null
        return Resultado(cerca, dentro.size, masCercano, todos.size)
    }

    /** ¿Se le puede ir a ver hoy? */
    fun entra(v: Map<String, Any?>, ahoraMs: Long, zona: TimeZone, hoy: String = fechaDeHoy(ahoraMs, zona)): Boolean {
        if (CarteraContrato.estadoJs(v, ahoraMs) == "liquidado") return false
        if (cobradoHoy(v, hoy)) return false
        if (SinDeuda.vigente(v["sinDeudaHasta"], ahoraMs, zona)) return false
        if (CarteraContrato.esNoContactable(v)) return false
        return true
    }

    /** D/M/AAAA sin ceros, armada a mano (CLAUDE.md §7): la de historialPagos. */
    fun fechaDeHoy(ahoraMs: Long, zona: TimeZone): String {
        val c = Calendar.getInstance(zona).apply { timeInMillis = ahoraMs }
        return "" + c.get(Calendar.DAY_OF_MONTH) + "/" + (c.get(Calendar.MONTH) + 1) + "/" + c.get(Calendar.YEAR)
    }

    /** Un pago con la fecha de hoy en historialPagos (lista o mapa, como llega de Firebase). */
    private fun cobradoHoy(v: Map<String, Any?>, hoy: String): Boolean {
        val pagos: Collection<Any?> = when (val h = v["historialPagos"]) {
            is List<*> -> h
            is Map<*, *> -> h.values
            else -> emptyList()
        }
        return pagos.any { it is Map<*, *> && it["fecha"]?.let { f -> HoyContrato.texto(f) } == hoy }
    }

    private fun armar(c: Candidato, n: Int, ahoraMs: Long, zona: TimeZone): Cerca {
        val v = c.v
        val estado = CarteraContrato.estadoJs(v, ahoraMs)
        val conPlan = v["tipo"] != "ruta" && CarteraContrato.numeroJs(v["numeroPagos"]) > 0.0
        val req = v["pagoRequerido"]
        val hayReq = req != null && CarteraContrato.numeroJs(req) > 0.0
        val dias = v["diasAtraso"]
        val delBanco = !conPlan && (hayReq || dias != null)
        val cuota = v["cuotaSemanal"]
        val hayCuota = cuota != null && CarteraContrato.numeroJs(cuota) > 0.0

        val monto: String
        val etiqueta: String
        val tono: Tono
        when {
            conPlan && estado == "vencido" -> {
                monto = if (hayCuota) CobroRapido.fmtJs(cuota) else ""
                etiqueta = "VENCIDO"
                tono = Tono.VENCIDO
            }
            conPlan -> {
                monto = if (hayCuota) CobroRapido.fmtJs(cuota) else ""
                val dia = (v["diaPago"] as? String)?.trim()
                etiqueta = when {
                    ClientesGala.pagaHoy(v["diaPago"], estado, ahoraMs, zona) -> "PAGA HOY"
                    dia != null && Cartera.DIAS_SEMANA[dia] != null -> "paga el " + dia.lowercase(Locale.ROOT)
                    else -> "al corriente"
                }
                tono = Tono.CORRIENTE
            }
            delBanco -> {
                monto = if (hayReq) CobroRapido.fmtJs(req) else ""
                etiqueta = if (hayReq) "pago requerido" else "sin cifra"
                tono = Tono.BANCO
            }
            estado == "ruta" -> {
                monto = ""
                etiqueta = "RUTA"
                tono = Tono.BANCO
            }
            else -> {
                monto = ""
                etiqueta = "sin cifra"
                tono = Tono.CORRIENTE
            }
        }
        val partes = ArrayList<String>()
        val z = HoyContrato.texto(CarteraContrato.oJs(v["zona"], ""))
        if (z.isNotBlank()) partes.add(z.trim())
        if (delBanco && dias != null) partes.add(HoyContrato.texto(dias) + " días")
        return Cerca(
            clienteId = c.clave,
            orden = n.toString(),
            nombre = ClientesGala.nombreVisible(v["nombre"]),
            numero = ClientesGala.numeroVisible(v["numCliente"]),
            metros = c.metros,
            monto = monto,
            etiqueta = etiqueta,
            tono = tono,
            meta = if (partes.isEmpty()) "Sin zona" else partes.joinToString(" · "),
            telefono = HoyContrato.texto(CarteraContrato.oJs(v["telefono"], "")),
            lat = c.punto.lat,
            lng = c.punto.lng,
        )
    }

    // ── Textos (ninguno vacío, CLAUDE.md §8) ─────────────────────────

    /** «a 120 m» (a 10 m), o «a 2.4 km» desde 1 km. */
    fun distancia(m: Double): String {
        val r = Math.round(m / 10.0) * 10
        return if (r < 1000) "a $r m" else "a " + String.format(Locale.ROOT, "%.1f", m / 1000.0) + " km"
    }

    /** El título del mapa, con su parte en cursiva (como el de la ruta). */
    fun titulo(): Pair<String, String> = Pair("Cerca", "de ti")

    fun cuantos(mostrados: Int, dentro: Int): String = when {
        mostrados < dentro -> "Los $mostrados más cercanos de $dentro, a menos de 1 km"
        dentro == 1 -> "1 cliente a menos de 1 km"
        else -> "$dentro clientes a menos de 1 km"
    }

    fun nadie(): String = "Nadie de tu cartera a menos de 1 km."

    fun masCercano(c: Cerca): String = "El más cercano: " + c.nombre + ", " + distancia(c.metros) + "."

    fun sinPuntos(): String = "Ningún cliente de tu cartera tiene ubicación todavía."

    fun buscando(): String = "Buscando dónde estás…"

    fun sinUbicacion(): String = "Sin tu ubicación no se puede saber quién está cerca."

    fun verTodos(n: Int, abiertos: Boolean): String = if (abiertos) "Ocultar" else "Ver los $n"
}
