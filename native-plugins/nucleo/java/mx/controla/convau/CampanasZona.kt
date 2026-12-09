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
 * con campaña (de lo que ahorra más a lo que ahorra menos), sin campaña, no se
 * pudo revisar (v543) y sin revisar hoy (en el orden de la zona: vencidos primero
 * y de la A a la Z). Tres datos por renglón: el nombre, el monto y una línea.
 *
 * v548 · EL % ABAJO DE SU SUGERIDO (Angel, 5-dic: «me gustaría que se ordenaran o el
 * criterio sea que el entre mayor % debajo del sugerido es mejor»; POR_PORCENTAJE):
 * en «Abajo de su requerido» y en «Con campaña», primero el de mayor % abajo de su
 * sugerido, y su línea dice ese %: «57 % abajo de su sugerido». Los grupos no
 * cambian: abajo de su requerido, el cliente paga menos de lo que pagaría para
 * ponerse al corriente. Sin su sugerido de hoy, o si la campaña no baja de él, la
 * línea de antes y al final de su grupo.
 *
 * v543 · CON LA REVISIÓN (Gala.REVISAR_CAMPANAS, RevisionCampanas): lo que contestó
 * el Bluebird y no cabe en el cliente (ya tiene plan, no es de su portafolio, no lo
 * encontró, la PAX no deja abrirlo, no calculó su oferta (v546), se detuvo o no se pudo
 * guardar) va a «No se pudo revisar» con su motivo; los que no tienen número de cliente,
 * también. Lo guardado en el cliente manda. Si salió «Campaña especial», su línea lo
 * dice. La hoja trae, además, a quiénes manda la vuelta (porRevisar).
 *
 * v547 · TODOS LOS CLIENTES (Angel, 4-dic: «que las campañas también pueda checarlas en general de
 * todos y no solo de una zona»; Gala.CAMPANAS_TODOS): la misma hoja con la clave TODOS y los clientes
 * de toda la cartera. Mismo criterio, mismos grupos y el mismo orden para la vuelta (vencidos primero y
 * de la A a la Z, ya sin importar la zona; los que la PAX no dejaba abrir, al final). Lo revisado cuenta
 * igual en la hoja de su zona y en la de todos: se guarda en el cliente y en GalaEstado, por cliente.
 *
 * v551 · EL % EN LA LISTA DE LA ZONA (Angel, 7-dic: «también cuando los revise por zona, debajo diga
 * cuánto % de descuento es que tienen» y «la lista normal de la zona»; Gala.CAMPANA_EN_LISTA): enLista()
 * da la línea del renglón de Clientes, «Campaña: 57 % abajo de su sugerido», con la misma cuenta que la
 * línea de la hoja. Solo cuando la hoja diría un %: lo demás (sin campaña, solo liquidación, sin revisar
 * hoy…) no va en la lista.
 *
 * v552 · AL CORRIENTE Y BORRADOS (Angel, 9-dic): el que tenía «Atraso $0» en Pago sugerido (el Bluebird no
 * abrió sus planes, RecorridoPax.AL_CORRIENTE_SIN_PLANES) va a «Sin campaña» con su línea, «Su atraso está en
 * $0: no abrí sus planes», y cuenta como revisado. El que se borró de la cartera porque la PAX dijo que no
 * pertenece a tu portafolio (RevisionCampanas.BORRAR_NO_PORTAFOLIO) sigue en «No se pudo revisar» mientras la
 * hoja esté abierta, con «lo borré de tu cartera», y su renglón ya no abre la ficha (Fila.tocable).
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba CampanasZonaTest. Ningún texto sale
 * vacío (CLAUDE.md §8): lo que no va, en null.
 */
object CampanasZona {

    const val BOTON = "Campañas"
    const val BOTON_LEER = "Campañas de la zona: lo que leyó el Bluebird hoy"

    /**
     * v547 · La clave de la hoja y de la vuelta de todos los clientes. Ninguna zona se llama así: la clave de
     * una zona es su nombre, y la de «Sin zona», CarteraContrato.SIN_ZONA.
     */
    const val TODOS = "__todos__"
    const val TITULO_TODOS = "Todos los clientes"
    const val BOTON_LEER_TODOS = "Campañas de todos los clientes: lo que leyó el Bluebird hoy"
    const val VACIO_TODOS = "No hay clientes que deban."

    const val TEXTO_SIN = "El banco no tiene planes para él"
    const val TEXTO_FALTA = "Falta abrir sus planes en la PAX"
    const val TEXTO_ARRIBA = "Arriba de su requerido"
    const val TEXTO_SIN_REQUERIDO = "Sin su requerido de hoy"
    const val TEXTO_SOLO_LIQUIDACION = "Solo liquidación"
    const val TEXTO_EN_SEMANAS = "Su regularización se leyó en semanas"
    const val TEXTO_SIN_REGULARIZACION = "Sin regularización de un solo pago"
    const val AYUDA = "Se llena sola cuando abres en la PAX los planes de cada cliente con «Mandar a la PAX»."

    /**
     * v548 · Interruptor: true = dentro de «Abajo de su requerido» y de «Con campaña», del mayor % abajo de su
     * sugerido al menor, con ese % en la línea. false = la v547: la diferencia con su requerido y lo que ahorra
     * de su sugerido, en pesos.
     */
    const val POR_PORCENTAJE = true

    /** v548 · Lo que va después del %: «57 % abajo de su sugerido». */
    const val ABAJO_DEL_SUGERIDO = " abajo de su sugerido"

    /** v551 · Lo que va antes del % en la lista de una zona: «Campaña: 57 % abajo de su sugerido». */
    const val EN_LISTA = "Campaña: "

    /** v551 · Lo que va después del % en la forma corta de la lista, si la larga no cabe: «Campaña: 57 % abajo». */
    const val ABAJO_CORTO = " abajo"

    /** v543 · La línea de quien tenía «Campaña especial» (el Bluebird tocó «Ir a pago sugerido»). */
    const val TEXTO_ESP = "Revisa a mano su «Campaña especial»"

    /** v552 · La línea de quien tenía «Atraso $0» en Pago sugerido: el Bluebird no abrió sus planes. */
    const val TEXTO_AL_CORRIENTE = "Su atraso está en $0: no abrí sus planes"
    const val VACIO = "En esta zona no hay clientes que deban."

    enum class Grupo(val rotulo: String) {
        ABAJO("ABAJO DE SU REQUERIDO"),
        CON("CON CAMPAÑA"),
        SIN("SIN CAMPAÑA"),
        NO_SE_PUDO("NO SE PUDO REVISAR"),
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
        /**
         * Para ordenar dentro de su grupo, de mayor a menor (la diferencia o lo que ahorra); null al final.
         * v548 · Con POR_PORCENTAJE, lo que baja de su sugerido en millonésimas (abajoDelSugerido).
         */
        val orden: Long?,
        /** v543 · ¿Cuenta como revisado hoy? (si no, entra a la vuelta, si tiene número). */
        val revisado: Boolean,
        /** v552 · ¿Abre su ficha? El que se borró de la cartera, no. */
        val tocable: Boolean = true,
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
        /** v543 · A quiénes manda la vuelta, en orden (vacía sin la revisión). */
        val porRevisar: List<RevisionCampanas.Item> = emptyList(),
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

    /**
     * v548 · Cuánto baja lo que paga con la campaña de su sugerido, en millonésimas del sugerido (575 000 = 57.5 %),
     * para ordenar sin redondear. null si no hay sugerido o la campaña no baja de él.
     */
    fun abajoDelSugerido(pago: Long, sugerido: Long?): Long? {
        if (sugerido == null || pago <= 0L || sugerido <= pago) return null
        return (sugerido - pago) * 1_000_000L / sugerido
    }

    /**
     * v548 · «57 %»: el entero de abajo (57.5 % es «57 %»: nunca más de lo que baja). Si baja algo, nunca «0 %»;
     * y nunca «100 %»: siempre paga algo.
     */
    fun porcentaje(millonesimas: Long): String = (millonesimas / 10_000L).coerceIn(1L, 99L).toString() + " %"

    // ── El renglón ───────────────────────────────────────────────────

    /**
     * v543 · `r`: lo que contestó hoy el Bluebird de este cliente en la revisión (RevisionCampanas);
     * `conRevision`: la revisión está prendida y el lector la sabe hacer (los que no tienen número
     * de cliente van a «No se pudo revisar»).
     */
    fun fila(cli: ClientesGala.Cli, c: Map<String, Any?>?, hoyISO: String, r: RevisionCampanas.Resultado? = null, conRevision: Boolean = false): Fila {
        val nombre = ClientesGala.nombreVisible(cli.nombre)
        val l = leido(c, hoyISO)
        // «Campaña especial»: su línea lo dice (tres datos por renglón); TalkBack dice las dos cosas. v552: también al corriente.
        val alCorriente = r?.clave == RecorridoPax.Fin.AL_CORRIENTE.clave
        val esp = r?.esp == true && (r.clave == RecorridoPax.Fin.OFERTA.clave || alCorriente)
        fun f(grupo: Grupo, monto: Long?, detalle: String, orden: Long? = null, revisado: Boolean = true, tocable: Boolean = true): Fila {
            val m = monto?.let { pesos(it) }
            val linea = if (esp && grupo != Grupo.FALTA && grupo != Grupo.NO_SE_PUDO) TEXTO_ESP else detalle
            val leer = nombre + ". " + (m?.let { "Campaña de $it. " } ?: "") + detalle + "." + (if (linea != detalle) " $linea." else "")
            return Fila(cli.clienteId, nombre, grupo, m, linea, leer, orden, revisado, tocable)
        }
        fun noSePudo(): Fila? {
            if (r != null) {
                return f(Grupo.NO_SE_PUDO, null, RevisionCampanas.detalle(r), revisado = RevisionCampanas.cuenta(r),
                    tocable = RevisionCampanas.sePuedeAbrir(r))
            }
            if (conRevision) RevisionCampanas.sinNumero(cli)?.let { return f(Grupo.NO_SE_PUDO, null, it, revisado = false) }
            return null
        }
        // v552 · «Atraso $0»: el Bluebird no abrió sus planes; sin campaña que buscar (lo leído a mano hoy manda).
        if (!l.deHoy && alCorriente) return f(Grupo.SIN, null, TEXTO_AL_CORRIENTE)
        if (!l.deHoy) return noSePudo() ?: f(Grupo.FALTA, null, TEXTO_FALTA, revisado = false)
        if (l.planes.isEmpty()) {
            return if (l.sinCampana) f(Grupo.SIN, null, TEXTO_SIN) else noSePudo() ?: f(Grupo.FALTA, null, TEXTO_FALTA, revisado = false)
        }
        val reg = regularizacion(l.planes)
        val req = l.requerido
        val sug = l.sugerido
        if (reg != null) {
            val p = pago(reg)!!
            // v548 · El % abajo de su sugerido ordena y va en la línea; sin él, la línea de antes y al final.
            val bajo = if (POR_PORCENTAJE) abajoDelSugerido(p, sug) else null
            if (req != null && p < req) {
                if (bajo != null) return f(Grupo.ABAJO, p, porcentaje(bajo) + ABAJO_DEL_SUGERIDO, bajo)
                return f(Grupo.ABAJO, p, pesos(req - p) + " abajo de su requerido", if (POR_PORCENTAJE) null else req - p)
            }
            return when {
                bajo != null -> f(Grupo.CON, p, porcentaje(bajo) + ABAJO_DEL_SUGERIDO, bajo)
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

    // ── La lista de la zona (v551) ───────────────────────────────────

    /**
     * v551 · Las listas de Clientes con el % en el renglón: solo la de una zona («la lista normal de la zona»).
     * En «Todos los clientes» y en «Por completar», el renglón queda como estaba.
     */
    fun conPorcentaje(lista: ClientesGala.Lista): Boolean = when (lista) {
        ClientesGala.Lista.ZONA -> true
        ClientesGala.Lista.TODOS, ClientesGala.Lista.COMPLETAR -> false
    }

    /** v551 · La línea del % en el renglón de la lista de una zona (enLista). */
    data class EnLista(
        /** «Campaña: 57 % abajo de su sugerido». */
        val texto: String,
        /** «Campaña: 57 % abajo»: para un teléfono angosto (la forma que quepa la escoge quien dibuja). */
        val corto: String,
        /** Para TalkBack: «campaña 57 % abajo de su sugerido». */
        val leer: String,
    )

    /**
     * v551 · El % de su campaña en el renglón de la lista de una zona (Gala.CAMPANA_EN_LISTA). La misma cuenta que
     * la línea de la hoja (fila): su regularización de un solo pago, si el Bluebird la leyó hoy, contra su sugerido
     * de hoy (vigentes: nunca el de la carga del banco ni el que escribió el gestor), con el entero de abajo. null si
     * la hoja no diría un %: sin lectura de hoy, sin campaña, sin regularización de un solo pago, sin su sugerido de
     * hoy o si la campaña no baja de él. No mira la revisión: con «Campaña especial», la hoja dice que la revises a
     * mano y aquí va el % de la regularización, que sí se leyó.
     */
    fun enLista(c: Map<String, Any?>?, hoyISO: String): EnLista? {
        val l = leido(c, hoyISO)
        val reg = regularizacion(l.planes) ?: return null
        val bajo = abajoDelSugerido(pago(reg) ?: return null, l.sugerido) ?: return null
        val pct = porcentaje(bajo)
        return EnLista(EN_LISTA + pct + ABAJO_DEL_SUGERIDO, EN_LISTA + pct + ABAJO_CORTO, "campaña " + pct + ABAJO_DEL_SUGERIDO)
    }

    // ── La hoja ──────────────────────────────────────────────────────

    /**
     * Los de la zona que deben (sin liquidados ni sus «eco»), en el orden de la lista de la zona:
     * vencidos primero y de la A a la Z. v547: con los de toda la cartera, igual, sin importar la zona.
     */
    fun deLaZona(clientes: List<ClientesGala.Cli>): List<ClientesGala.Cli> {
        val vistos = HashSet<String>()
        val cs = clientes.filter { !it.eco && it.estado != "liquidado" && vistos.add(it.clienteId) }
        val az = CarteraTodos.ordenar(cs.map { CarteraTodos.Entrada(it.clienteId, it.nombre, it.numCliente, it.zonaKey, it.zonaTitulo) })
            .map { cs[it.indice] }
        return az.filter { it.estado == "vencido" } + az.filter { it.estado != "vencido" }
    }

    /**
     * v543 · `resultados`: lo que contestó hoy el Bluebird en la revisión, por cliente (GalaEstado);
     * `conRevision`: la revisión está prendida y el lector la sabe hacer.
     */
    fun hoja(
        zonaKey: String,
        zonaTitulo: String,
        clientes: List<ClientesGala.Cli>,
        crudo: (String) -> Map<String, Any?>?,
        ahoraMs: Long,
        zona: TimeZone,
        resultados: Map<String, RevisionCampanas.Resultado> = emptyMap(),
        conRevision: Boolean = false,
    ): Hoja {
        val hoy = LecturaPax.hoyISO(ahoraMs, zona)
        val cs = deLaZona(clientes)
        val filas = cs.map { fila(it, crudo(it.clienteId), hoy, resultados[it.clienteId], conRevision) }
        // La vuelta: los que faltan y tienen número, en el orden de la zona; los que la PAX no dejaba abrir, al final.
        val faltan = if (!conRevision) emptyList() else cs.indices.filter { !filas[it].revisado }.mapNotNull { i ->
            RevisionCampanas.numero(cs[i])?.let { RevisionCampanas.Item(cs[i].clienteId, filas[i].nombre, it) }
        }
        val porRevisar = faltan.filter { !RevisionCampanas.bloqueado(resultados[it.clienteId]) } +
            faltan.filter { RevisionCampanas.bloqueado(resultados[it.clienteId]) }
        val secciones = Grupo.values().mapNotNull { g ->
            val fs = filas.filter { it.grupo == g }
            if (fs.isEmpty()) return@mapNotNull null
            // sortedWith es estable: a igual orden se queda el de la zona.
            val orden = if (g == Grupo.ABAJO || g == Grupo.CON) fs.sortedWith(compareBy { -(it.orden ?: Long.MIN_VALUE / 2) }) else fs
            Seccion(g, ClientesGala.clientes(fs.size), orden)
        }
        val total = filas.size
        val revisados = filas.count { it.revisado }
        val abajo = filas.count { it.grupo == Grupo.ABAJO }
        return Hoja(
            titulo = BOTON + " · " + (if (zonaKey == TODOS) TITULO_TODOS else ClientesGala.zonaVisible(zonaKey, zonaTitulo)),
            resumen = resumen(revisados, total, abajo),
            ayuda = when {
                filas.all { it.revisado } -> null
                porRevisar.isNotEmpty() -> RevisionCampanas.AYUDA
                else -> AYUDA
            },
            secciones = secciones,
            vacio = if (total == 0) (if (zonaKey == TODOS) VACIO_TODOS else VACIO) else null,
            porRevisar = porRevisar,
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
