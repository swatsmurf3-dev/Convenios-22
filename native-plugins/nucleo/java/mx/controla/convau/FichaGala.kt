package mx.controla.convau

import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaGala — lo que enseña la ficha del cliente en Gala (v435)
 * ═══════════════════════════════════════════════════════════════════
 *
 * La ficha recibe el Bundle de siempre (FichaContrato o `datosFicha` de
 * JS: textos ya formateados, «$350», «lun 12 oct»). Aquí se decide lo que
 * la ficha Gala hace con ellos: qué chips lleva arriba, qué renglones de
 * datos y de convenio salen (un dato que no está no deja renglón), cuántos
 * pagos se ven, cómo se lee el teléfono, el texto del botón de cobro y los
 * días de la semana de mensajes. La hoja (FichaHojaGala) solo pinta.
 * PLAN-GALA.md §7.
 *
 * El color nunca va solo (CLAUDE.md §12): cada chip de estado lleva su
 * texto; el tipo solo le dice a la hoja de qué color pintarlo.
 *
 * Kotlin PURO (CLAUDE.md §1): sin Android y sin org.json. Lo prueba
 * FichaGalaTest.
 */
object FichaGala {

    const val SIN_NUMERO = ClientesGala.SIN_NUMERO
    const val SIN_DIA = "Sin día de pago"

    data class Chip(val texto: String, val tipo: String)

    /** Un renglón de «Datos». `tipo`: telefono, domicilio, dia, desde (el ícono). `sub` "" = sin segundo renglón. */
    data class Dato(val tipo: String, val rotulo: String, val valor: String, val sub: String)

    /** Una cifra del convenio. `alerta` = va en rosa (el atraso). */
    data class Cifra(val rotulo: String, val valor: String, val alerta: Boolean)

    data class Pago(val fecha: String, val monto: String, val nota: String)

    data class Pagos(val visibles: List<Pago>, val verTodos: String?, val total: Int)

    private fun limpio(s: String): String = HoyContrato.palabras(s).joinToString(" ")

    private fun texto(v: Any?): String = if (v == null) "" else FichaContrato.texto(v)

    /** Los días que en español no cambian en plural (lunes a viernes); sábado y domingo llevan «s». */
    fun pagaLos(diaPago: String): String {
        val d = limpio(diaPago).lowercase()
        if (d.isEmpty()) return SIN_DIA
        val plural = when {
            d.endsWith("s") -> d
            else -> d + "s"
        }
        return "Paga los $plural"
    }

    fun semanas(n: Int): String = if (n == 1) "1 semana" else "$n semanas"

    /**
     * Los chips de estado, en orden: el estado (si no es «al corriente») y
     * «No contactable». Con atraso manda el rosa de vencido, diga lo que
     * diga el estado calculado (como el aviso de la ficha de antes).
     */
    fun chips(estado: String, semanasAtraso: Int, esNoContactable: Boolean): List<Chip> {
        val out = ArrayList<Chip>(2)
        when {
            semanasAtraso > 0 -> out.add(Chip("Vencido · " + semanas(semanasAtraso), "vencido"))
            estado == "vencido" -> out.add(Chip("Vencido", "vencido"))
            estado == "liquidado" -> out.add(Chip("Liquidado", "liquidado"))
            estado == "ruta" -> out.add(Chip("Ruta", "ruta"))
        }
        if (esNoContactable) out.add(Chip("No contactable", "noContactable"))
        return out
    }

    /** «8341600611» → «834 160 0611». Lo que no son 10 dígitos va como venga. */
    fun telefonoVisible(tel: String): String {
        val t = limpio(tel)
        val d = t.filter { it.isDigit() }
        return if (d.length == 10 && t.none { it.isLetter() }) d.substring(0, 3) + " " + d.substring(3, 6) + " " + d.substring(6) else t
    }

    fun numeroVisible(num: String): String = ClientesGala.numeroVisible(num)

    /** Los renglones de «Datos». Sin dato, sin renglón. */
    fun datos(
        telefono: String, domicilio: String, zonaOriginal: String, esNoContactable: Boolean,
        diaPago: String, proximoPago: String, fechaInicio: String, esRuta: Boolean,
    ): List<Dato> {
        val out = ArrayList<Dato>(4)
        val tel = telefonoVisible(telefono)
        if (tel.isNotEmpty()) out.add(Dato("telefono", "Teléfono", tel, ""))
        val dom = limpio(domicilio)
        val zo = limpio(zonaOriginal)
        val subDom = if (esNoContactable && zo.isNotEmpty()) "Zona original: $zo" else ""
        if (dom.isNotEmpty()) out.add(Dato("domicilio", "Domicilio", dom, subDom))
        else if (subDom.isNotEmpty()) out.add(Dato("domicilio", "Domicilio", "Sin domicilio", subDom))
        val dia = limpio(diaPago)
        val prox = limpio(proximoPago)
        if (dia.isNotEmpty()) out.add(Dato("dia", "Día de pago", dia, if (prox.isEmpty()) "" else "Próximo pago: $prox"))
        val desde = limpio(fechaInicio)
        if (desde.isNotEmpty()) out.add(Dato("desde", if (esRuta) "En ruta desde" else "Cliente desde", desde, ""))
        return out
    }

    /** «12 de 30 pagos · 40 %», o null si no hay plazo (ruta o sin número de pagos). */
    fun plazo(esRuta: Boolean, hechos: Int, total: Int, pct: Int): String? {
        if (esRuta || total <= 0) return null
        return "$hechos de $total pagos · ${pct.coerceIn(0, 100)} %"
    }

    fun fraccionPlazo(hechos: Int, total: Int): Float =
        if (total <= 0) 0f else (hechos.toFloat() / total).coerceIn(0f, 1f)

    /** Las cifras del convenio, las que haya. El atraso, en rosa y solo con atraso. */
    fun cifras(
        esRuta: Boolean, cuota: String, saldo: String, deudaTotal: String, inicial: String,
        semanasAtraso: Int, montoAtraso: String,
    ): List<Cifra> {
        if (esRuta) return emptyList()
        val out = ArrayList<Cifra>(5)
        fun poner(r: String, v: String) {
            val x = limpio(v)
            if (x.isNotEmpty() && x != "—") out.add(Cifra(r, x, false))
        }
        poner("Cuota semanal", cuota)
        poner("Saldo pendiente", saldo)
        poner("Deuda total", deudaTotal)
        poner("Pago inicial", inicial)
        if (semanasAtraso > 0) {
            val m = limpio(montoAtraso)
            out.add(Cifra("Atraso", if (m.isEmpty()) semanas(semanasAtraso) else semanas(semanasAtraso) + " · " + m, true))
        }
        return out
    }

    /** «Registrar cobro · $350»; sin cuota, «Registrar cobro». */
    fun textoCobro(cuota: String): String {
        val c = limpio(cuota)
        return if (c.isEmpty() || c == "—") "Registrar cobro" else "Registrar cobro · $c"
    }

    fun textoNoContactar(esNoContactable: Boolean): String = if (esNoContactable) "Reactivar" else "No contactar"

    const val PAGOS_A_LA_VISTA = 5

    /**
     * Los pagos que se ven (el historial llega del más nuevo al más viejo):
     * los últimos 5 y «Ver los N pagos», o todos si ya se abrieron.
     */
    fun pagos(historial: List<*>, completo: Boolean): Pagos {
        val todos = historial.mapNotNull { it as? Map<*, *> }.map { p ->
            val m = p["monto"]
            val n = when (m) {
                is Number -> m.toDouble()
                is String -> m.trim().toDoubleOrNull()
                else -> null
            }
            Pago(
                fecha = limpio(texto(p["fecha"])).ifEmpty { "Sin fecha" },
                monto = if (n == null || n.isNaN()) "$0" else HoyContrato.fmt(n),
                nota = limpio(texto(p["nota"])),
            )
        }
        val ver = completo || todos.size <= PAGOS_A_LA_VISTA
        return Pagos(
            visibles = if (ver) todos else todos.take(PAGOS_A_LA_VISTA),
            verTodos = if (ver) null else "Ver los ${todos.size} pagos",
            total = todos.size,
        )
    }

    private val DIAS_CORTOS = listOf("Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb")

    /** Los siete días de la semana de mensajes, de hace 6 días a hoy: «Mar … Lun». */
    fun diasCortos(ahoraMs: Long, zona: TimeZone): List<String> = (6 downTo 0).map { atras ->
        val c = Calendar.getInstance(zona)
        c.timeInMillis = ahoraMs
        c.add(Calendar.DAY_OF_MONTH, -atras)
        DIAS_CORTOS[c.get(Calendar.DAY_OF_WEEK) - 1]
    }
}
