package mx.controla.convau

import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * CampanasZona — la hoja «Campañas» de una zona (v542, Gala.LISTA_CAMPANAS)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (4-dic): «voy checando de uno por uno si tienen campañas que sean
 * beneficiosas y así puedo conseguir un abono y les mando mensaje». Aprobó el
 * criterio y la especificación («Si al terminar haz merge»). PLAN-GALA.md §67.
 *
 * EL CRITERIO. La campaña es BUENA si el «Inicial» de su regularización (lo que
 * paga con ella) queda abajo de su pago requerido:
 *   · cuenta el plan «Regularizacion …» («Especial» o «Legendaria») de un solo
 *     pago (semanal en 0 y plazo en 0 o sin leer); la liquidación queda fuera;
 *   · el requerido y el sugerido, solo los que leyó el Bluebird HOY (vigentes()):
 *     ni los de la carga del banco ni los que escribió el gestor;
 *   · lo que ahorra, contra su sugerido, nunca contra el requerido (CLAUDE.md §11).
 *
 * DE DÓNDE SALE: lo mismo que enseña la ficha (TarjetaBanco), lo que guarda
 * GuardarLectura en el cliente: `campanaPax` con `f` de hoy y las cifras de hoy
 * con su `cifrasPax`. Paso 1: la lista se llena cuando el gestor abre los planes
 * con «Mandar a la PAX», como siempre; el Bluebird que los abre solo es el paso 2.
 *
 * LOS GRUPOS: abajo de su requerido (de la diferencia más grande a la más chica),
 * con campaña (de lo que ahorra más a lo que ahorra menos), sin campaña y sin
 * revisar hoy (en el orden de la zona: vencidos primero y de la A a la Z). Tres
 * datos por renglón: el nombre, el monto y una línea.
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba CampanasZonaTest. Ningún texto sale
 * vacío (CLAUDE.md §8): lo que no va, en null.
 */
object CampanasZona {

    const val BOTON = "Campañas"
    const val BOTON_LEER = "Campañas de la zona: lo que leyó el Bluebird hoy"

    const val TEXTO_SIN = "El banco no tiene planes para él"
    const val TEXTO_FALTA = "Falta abrir sus planes en la PAX"
    const val TEXTO_ARRIBA = "Arriba de su requerido"
    const val TEXTO_SIN_REQUERIDO = "Sin su requerido de hoy"
    const val TEXTO_SOLO_LIQUIDACION = "Solo liquidación"
    const val TEXTO_EN_SEMANAS = "Su regularización se leyó en semanas"
    const val TEXTO_SIN_REGULARIZACION = "Sin regularización de un solo pago"
    const val AYUDA = "Se llena sola cuando abres en la PAX los planes de cada cliente con «Mandar a la PAX»."
    const val VACIO = "En esta zona no hay clientes que deban."

    enum class Grupo(val rotulo: String) {
        ABAJO("ABAJO DE SU REQUERIDO"),
        CON("CON CAMPAÑA"),
        SIN("SIN CAMPAÑA"),
        FALTA("SIN REVISAR HOY"),
    }

    /** Lo que leyó el Bluebird hoy de un cliente, de lo guardado en él. */
    data class Leido(
        /** `campanaPax` con la fecha de hoy (sus planes o «sin campaña»). */
        val deHoy: Boolean,
        val planes: List<LecturaPax.Plan>,
        val sinCampana: Boolean,
        /** Solo si son las cifras que leyó el Bluebird hoy (vigentes()); si no, null. */
        val requerido: Long?,
        val sugerido: Long?,
    )

    data class Fila(
        val clienteId: String,
        val nombre: String,
        val grupo: Grupo,
        /** «$850» a la derecha (lo que pagaría con la campaña); null sin monto. */
        val monto: String?,
        /** La línea de abajo, un solo dato. */
        val detalle: String,
        /** Para TalkBack. */
        val leer: String,
        /** Para ordenar dentro de su grupo, de mayor a menor (la diferencia o lo que ahorra); null al final. */
        val orden: Long?,
    )

    data class Seccion(val grupo: Grupo, val cuenta: String, val filas: List<Fila>)

    data class Hoja(
        /** «Campañas · Centro». */
        val titulo: String,
        /** «12 de 30 revisados hoy · 4 abajo de su requerido». */
        val resumen: String,
        /** Cómo se llena; null si ya no falta nadie. */
        val ayuda: String?,
        val secciones: List<Seccion>,
        /** null si hay clientes. */
        val vacio: String?,
    )

    // ── Lo leído ─────────────────────────────────────────────────────

    /** Como TarjetaBanco: Firebase da Long, Double o texto («1250», «$1,250»). */
    private fun numero(v: Any?): Long? = when (v) {
        is Number -> v.toDouble().takeIf { !it.isNaN() && !it.isInfinite() }?.let { Math.round(it) }
        is String -> v.replace(Regex("[^0-9.]"), "").toDoubleOrNull()?.let { Math.round(it) }
        else -> null
    }

    /**
     * El requerido y el sugerido, si los leyó el Bluebird hoy: `cifrasPax` de hoy, leída con el mismo
     * requerido que tiene el cliente, y `pagoFecha` de hoy (lo que escriben juntos LecturaPax.aGuardar).
     * Si después cambiaron (la carga del banco, la hoja Mensaje o el gestor a mano), null.
     */
    fun vigentes(c: Map<String, Any?>, hoyISO: String): Pair<Long, Long?>? {
        val cp = c[LecturaPax.CIFRAS_PAX] as? Map<*, *> ?: return null
        if (LecturaPax.iso(cp["f"]) != hoyISO || LecturaPax.iso(c["pagoFecha"]) != hoyISO) return null
        val req = numero(c["pagoRequerido"]) ?: return null
        if (numero(cp["r"]) != req) return null
        return req to numero(c["pagoSugerido"])
    }

    fun leido(c: Map<String, Any?>?, hoyISO: String): Leido {
        val cp = c?.get(LecturaPax.CAMPANA_PAX)
        val deHoy = LecturaPax.iso((cp as? Map<*, *>)?.get("f")) == hoyISO
        val cifras = if (c != null) vigentes(c, hoyISO) else null
        return Leido(
            deHoy = deHoy,
            planes = if (deHoy) LecturaPax.planesGuardados(cp) else emptyList(),
            sinCampana = deHoy && LecturaPax.sinCampanaGuardada(cp),
            requerido = cifras?.first,
            sugerido = cifras?.second,
        )
    }

    // ── Los planes ───────────────────────────────────────────────────

    /** De un solo pago: semanal en 0 (o sin leer) y el plazo en 0 o sin leer. */
    fun unSoloPago(p: LecturaPax.Plan): Boolean {
        val d = p.plazo?.filter { it in '0'..'9' }.orEmpty()
        return (p.semanal ?: 0L) == 0L && (d.isEmpty() || d.trimStart('0').isEmpty())
    }

    /** Lo que paga con el plan: su «Inicial» (en la primera página es igual al total). */
    fun pago(p: LecturaPax.Plan): Long? = (p.inicial ?: p.total)?.takeIf { it > 0L }

    private fun empiezaCon(p: LecturaPax.Plan, palabra: String): Boolean = LecturaPax.normal(p.nombre).startsWith(palabra)

    /** La regularización de un solo pago («Especial», «Legendaria»…), o null. */
    fun regularizacion(planes: List<LecturaPax.Plan>): LecturaPax.Plan? =
        planes.firstOrNull { empiezaCon(it, "regularizacion") && unSoloPago(it) && pago(it) != null }

    private fun pesos(n: Long): String = "$" + ClientesGala.miles(n.toInt())

    // ── El renglón ───────────────────────────────────────────────────

    fun fila(cli: ClientesGala.Cli, c: Map<String, Any?>?, hoyISO: String): Fila {
        val nombre = ClientesGala.nombreVisible(cli.nombre)
        val l = leido(c, hoyISO)
        fun f(grupo: Grupo, monto: Long?, detalle: String, orden: Long? = null): Fila {
            val m = monto?.let { pesos(it) }
            val leer = nombre + ". " + (m?.let { "Campaña de $it. " } ?: "") + detalle + "."
            return Fila(cli.clienteId, nombre, grupo, m, detalle, leer, orden)
        }
        if (!l.deHoy) return f(Grupo.FALTA, null, TEXTO_FALTA)
        if (l.planes.isEmpty()) return if (l.sinCampana) f(Grupo.SIN, null, TEXTO_SIN) else f(Grupo.FALTA, null, TEXTO_FALTA)
        val reg = regularizacion(l.planes)
        val req = l.requerido
        val sug = l.sugerido
        if (reg != null) {
            val p = pago(reg)!!
            if (req != null && p < req) return f(Grupo.ABAJO, p, pesos(req - p) + " abajo de su requerido", req - p)
            return when {
                sug != null && sug > p -> f(Grupo.CON, p, "Ahorra " + pesos(sug - p) + " de su sugerido", sug - p)
                req != null -> f(Grupo.CON, p, TEXTO_ARRIBA)
                else -> f(Grupo.CON, p, TEXTO_SIN_REQUERIDO)
            }
        }
        // Sin regularización de un solo pago: la liquidación (fuera del criterio) o lo que haya.
        val liquidacion = l.planes.firstOrNull { empiezaCon(it, "liquidacion") && unSoloPago(it) && pago(it) != null }
        if (liquidacion != null) return f(Grupo.CON, pago(liquidacion), TEXTO_SOLO_LIQUIDACION)
        if (l.planes.any { empiezaCon(it, "regularizacion") }) return f(Grupo.CON, null, TEXTO_EN_SEMANAS)
        return f(Grupo.CON, l.planes.firstOrNull { unSoloPago(it) }?.let { pago(it) }, TEXTO_SIN_REGULARIZACION)
    }

    // ── La hoja ──────────────────────────────────────────────────────

    /**
     * Los de la zona que deben (sin liquidados ni sus «eco»), en el orden de la lista de la zona:
     * vencidos primero y de la A a la Z.
     */
    fun deLaZona(clientes: List<ClientesGala.Cli>): List<ClientesGala.Cli> {
        val vistos = HashSet<String>()
        val cs = clientes.filter { !it.eco && it.estado != "liquidado" && vistos.add(it.clienteId) }
        val az = CarteraTodos.ordenar(cs.map { CarteraTodos.Entrada(it.clienteId, it.nombre, it.numCliente, it.zonaKey, it.zonaTitulo) })
            .map { cs[it.indice] }
        return az.filter { it.estado == "vencido" } + az.filter { it.estado != "vencido" }
    }

    fun hoja(
        zonaKey: String,
        zonaTitulo: String,
        clientes: List<ClientesGala.Cli>,
        crudo: (String) -> Map<String, Any?>?,
        ahoraMs: Long,
        zona: TimeZone,
    ): Hoja {
        val hoy = LecturaPax.hoyISO(ahoraMs, zona)
        val filas = deLaZona(clientes).map { fila(it, crudo(it.clienteId), hoy) }
        val secciones = Grupo.values().mapNotNull { g ->
            val fs = filas.filter { it.grupo == g }
            if (fs.isEmpty()) return@mapNotNull null
            // sortedWith es estable: a igual orden se queda el de la zona.
            val orden = if (g == Grupo.ABAJO || g == Grupo.CON) fs.sortedWith(compareBy { -(it.orden ?: Long.MIN_VALUE / 2) }) else fs
            Seccion(g, ClientesGala.clientes(fs.size), orden)
        }
        val total = filas.size
        val revisados = filas.count { it.grupo != Grupo.FALTA }
        val abajo = filas.count { it.grupo == Grupo.ABAJO }
        return Hoja(
            titulo = BOTON + " · " + ClientesGala.zonaVisible(zonaKey, zonaTitulo),
            resumen = resumen(revisados, total, abajo),
            ayuda = if (filas.any { it.grupo == Grupo.FALTA }) AYUDA else null,
            secciones = secciones,
            vacio = if (total == 0) VACIO else null,
        )
    }

    /** «12 de 30 revisados hoy · 4 abajo de su requerido». */
    fun resumen(revisados: Int, total: Int, abajo: Int): String {
        val base = ClientesGala.miles(revisados) + " de " + ClientesGala.miles(total) + (if (total == 1) " revisado hoy" else " revisados hoy")
        return when {
            revisados == 0 -> base
            abajo == 0 -> "$base · ninguno abajo de su requerido"
            else -> base + " · " + ClientesGala.miles(abajo) + " abajo de su requerido"
        }
    }
}
