package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * HoyGala — lo que enseña Hoy en Gala (v434)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Toma el contrato de Hoy de siempre (HoyContrato: cabecera, secciones,
 * vacío) y la lista de la ruta del banco (RutaBanco), y decide lo que la
 * pantalla Gala enseña: cuántos clientes te esperan, las cifras de la
 * tarjeta, qué zonas salen y en qué orden, quién va en cada pestaña de la
 * zona, las paradas de la ruta y todos los textos. La pantalla
 * (HoyPantallaGala) solo dibuja. PLAN-GALA.md §6.
 *
 * QUÉ CUENTA COMO «DE HOY». Los clientes cuyo día de pago es hoy: los de
 * «Por cobrar hoy», «Ya cobrados» y «Rutas de hoy» del contrato. La
 * sección «Vencidos sin cobrar» son vencidos de OTROS días (el contrato
 * trae solo los primeros 5, por orden de Firebase): no entran en las
 * zonas ni en la cifra grande; van en su renglón de la tarjeta, que abre
 * Clientes → Vencidos con todos.
 *
 * «COBRADOS», NO «ATENDIDOS». Lo único que la app sabe de una visita es
 * si quedó un pago del día. Los de ruta no traen monto y nunca salen como
 * cobrados: se quedan «por visitar», que es la verdad de lo que se guarda.
 *
 * EL NÚMERO DE CLIENTE no viene aparte en el boleto (va metido en `meta`
 * como «#…»), y el nombre de una parada de la ruta llega como «7 · Ana»:
 * los dos se buscan en la cartera por `clienteId` (`fichas`). Nunca se
 * desarma el texto del boleto.
 *
 * Kotlin PURO (CLAUDE.md §1): sin Android y sin org.json. Recibe árboles
 * como los arma HoyContrato o como los lee JsonPuro (mapas, listas, Long,
 * Int o Double). Lo prueba HoyGalaTest.
 */
object HoyGala {

    const val SIN_DOMICILIO = "Sin domicilio"
    const val SIN_CIFRA = "Sin cifra"

    /** Lo que la cartera sabe de un cliente y el boleto no trae aparte. */
    data class Ficha(val nombre: Any?, val numCliente: Any?)

    /** «RUTA» (acero) o «SIN TEL.» (rosa). El color lo pone la pantalla por el tipo. */
    data class Etiqueta(val texto: String, val tipo: String)

    data class Cliente(
        val clienteId: String,
        val nombre: String,
        val iniciales: String,
        val numero: String,
        /** Visible: el domicilio o «Sin domicilio». */
        val domicilio: String,
        val hayDomicilio: Boolean,
        /** Para marcar, tal como viene. "" sin teléfono. */
        val telefono: String,
        val etiquetas: List<Etiqueta>,
        val ruta: Boolean,
        val cobrado: Boolean,
        /** «Cobrado hoy · $250» en los cobrados; "" en los demás (no se pinta). */
        val detalleCobro: String,
        /** v455 · Por contacto: «Sin intentos», «Último intento: …», «Escrito 10:42». "" = nada (no se pinta). */
        val nota: String = "",
        /** v455 · El ícono de la nota y si va en oro (un escrito) o tenue. */
        val notaIcono: MarcasHoy.Icono = MarcasHoy.Icono.RELOJ,
        val notaOro: Boolean = false,
    )

    data class Zona(
        val clave: String,
        val nombre: String,
        val sinZona: Boolean,
        val porVisitar: List<Cliente>,
        val cobrados: List<Cliente>,
        /**
         * v455 · Una zona de Hoy por contacto (HoyContacto): `porVisitar` son
         * los que ya puedes contactar y `cobrados` los revisados hoy.
         */
        val porContacto: Boolean = false,
    ) {
        val total: Int get() = porVisitar.size + cobrados.size
        val faltan: Int get() = porVisitar.size
        val lista: Boolean get() = porVisitar.isEmpty()
    }

    data class Parada(
        val clienteId: String,
        val orden: String,
        val nombre: String,
        val numero: String,
        /** «Mainero · 138 días», o «Sin zona». */
        val meta: String,
        /** La cifra («$1,000») o «Sin cifra». */
        val monto: String,
        val conCifra: Boolean,
        /** «pago requerido» o «el banco no la mandó». */
        val rotuloMonto: String,
        /** v443 · Para WhatsApp, tal como viene. "" sin teléfono (como Cliente.telefono). */
        val telefono: String = "",
        /** v458 · «SIN DEUDA · hasta mié 14» si está marcada sin deuda (SinDeuda); "" si no. */
        val sinDeuda: String = "",
    )

    /** v455 · CONTACTADOS, TE_FALTAN y REVISADOS: la tarjeta de Hoy por contacto (la ruta del banco). */
    enum class Tipo { COBRADOS, POR_COBRAR, RUTA, VENCIDOS, CONTACTADOS, TE_FALTAN, REVISADOS }

    data class Renglon(val tipo: Tipo, val rotulo: String, val valor: Int, val tocable: Boolean)

    data class Dia(
        /** «Lunes · 5 de octubre» (la pantalla lo pone en mayúsculas). */
        val rotuloFecha: String,
        val diaNombre: String,
        /** El contrato mandó `vacio`: no hay nada que enseñar en el día. */
        val vacio: Boolean,
        /** «Hoy te esperan», «Hoy no hay cobros del día» o el título del vacío. */
        val titulo: String,
        /** Debajo del título cuando no hay cifra grande; null si va la cifra. */
        val detalle: String?,
        /** N: por cobrar + cobrados + de ruta. */
        val total: Int,
        /** «clientes» o «cliente». */
        val unidad: String,
        val cobrados: Int,
        val porCobrar: Int,
        val deRuta: Int,
        /** Vencidos de otros días (todos, no solo los 5 del contrato). */
        val vencidos: Int,
        /** Debajo de los cobrados en el anillo: «DE 18». */
        val anillo: String,
        val renglones: List<Renglon>,
        val zonas: List<Zona>,
        /** «12 zonas». */
        val zonasTexto: String,
        val paradas: List<Parada>,
        /** v455 · El anillo: lo hecho de cuánto (por cobro, los cobrados del total). */
        val anilloHechos: Int = cobrados,
        val anilloTotal: Int = total,
        /** v455 · El título de la lista de zonas. */
        val zonasTitulo: String = "Zonas de hoy",
        /** v455 · Hoy por contacto (HoyContacto). */
        val contacto: Boolean = false,
        /**
         * v462 · Un aviso debajo de la cifra, en ámbar: por qué Hoy no puede
         * contar a quién contactar (HoyContacto.avisoSinCartera). null = nada.
         */
        val aviso: String? = null,
        /** v463 · El botón debajo del aviso (SesionDesdeHoy.BOTON: abrir la sesión nativa). null = sin botón. */
        val avisoBoton: String? = null,
        /** v479 · «Para escribir hoy» (EscribirManana, Gala.ESCRIBIR_MANANA): el renglón debajo del anillo. null = no sale. */
        val escribir: EscribirManana.Resumen? = null,
    ) {
        val conCifra: Boolean get() = !vacio && total > 0
    }

    // ── Lectura de los árboles ──────────────────────────────────────

    private fun texto(v: Any?): String = if (v == null) "" else FichaContrato.texto(v)

    private fun limpio(s: String): String = HoyContrato.palabras(s).joinToString(" ")

    private fun entero(v: Any?): Int = when (v) {
        is Number -> {
            val d = v.toDouble()
            if (d.isNaN()) 0 else d.toInt()
        }
        is String -> v.trim().toDoubleOrNull()?.toInt() ?: 0
        else -> 0
    }

    private fun mapa(v: Any?): Map<*, *> = v as? Map<*, *> ?: emptyMap<Any?, Any?>()

    private fun lista(v: Any?): List<*> = v as? List<*> ?: emptyList<Any?>()

    // ── Textos sueltos ──────────────────────────────────────────────

    /** «Buenos días» de 5:00 a 11:59, «Buenas tardes» de 12:00 a 18:59, «Buenas noches» el resto. */
    fun saludo(hora: Int, nombre: String): String {
        val s = when (hora) {
            in 5..11 -> "Buenos días"
            in 12..18 -> "Buenas tardes"
            else -> "Buenas noches"
        }
        val n = limpio(nombre)
        return if (n.isEmpty()) s else "$s, $n"
    }

    private val ANIO_AL_FINAL = Regex("\\s+de\\s+\\d{4}\\s*$")

    /** «Lunes» + «5 de octubre de 2026» → «Lunes · 5 de octubre». */
    fun rotuloFecha(diaNombre: String, fechaCompleta: String): String {
        val dia = limpio(diaNombre).ifEmpty { "Hoy" }
        val fecha = limpio(ANIO_AL_FINAL.replace(fechaCompleta, ""))
        return if (fecha.isEmpty()) dia else "$dia · $fecha"
    }

    /** El chip de la zona: «Lunes · día de pago». */
    fun chipDia(diaNombre: String): String = limpio(diaNombre).ifEmpty { "Hoy" } + " · día de pago"

    fun conexion(conectado: Boolean): String =
        if (conectado) "Conectado" else "Sin conexión · ves lo guardado en el teléfono"

    fun cuantasZonas(n: Int): String = if (n == 1) "1 zona" else ClientesGala.miles(n) + " zonas"

    fun faltanTexto(z: Zona): String = if (z.lista) "✓" else ClientesGala.miles(z.faltan)

    fun faltanRotulo(z: Zona): String = when {
        z.lista -> "LISTA"
        z.porContacto -> "FALTAN"
        else -> "POR VER"
    }

    fun pestanaPorVisitar(z: Zona): String =
        (if (z.porContacto) "Por contactar · " else "Por visitar · ") + ClientesGala.miles(z.faltan)

    fun pestanaCobrados(z: Zona): String =
        (if (z.porContacto) "Revisados hoy · " else "Cobrados · ") + ClientesGala.miles(z.cobrados.size)

    /** Título y texto de una pestaña vacía de la zona. */
    fun vacioPorVisitar(z: Zona): Pair<String, String> =
        if (z.porContacto) "Zona terminada" to "Ya revisaste a todos los que tocaban hoy en ${z.nombre}."
        else "Zona terminada" to "Ya cobraste a todos los de hoy en ${z.nombre}."

    fun vacioCobrados(z: Zona): Pair<String, String> =
        if (z.porContacto) "Nadie revisado todavía" to "Aquí bajan los que contactes o revises hoy en ${z.nombre}."
        else "Nadie cobrado todavía" to "Aquí salen los pagos de hoy en ${z.nombre}."

    /** v455 · La cifra de la zona: «5/12 por contactar» o «5/12 por visitar» (para TalkBack). */
    fun zonaParaLeer(z: Zona): String =
        ClientesGala.miles(z.faltan) + " de " + ClientesGala.miles(z.total) + (if (z.porContacto) " por contactar" else " por visitar")

    /** «14 paradas,» + «en orden» (en cursiva). Con una sola parada no hay orden que presumir. */
    fun tituloRuta(n: Int): Pair<String, String> =
        if (n == 1) "1 parada" to "" else ClientesGala.miles(n) + " paradas," to "en orden"

    /** Las tres cifras de la ruta: (valor, rótulo). */
    fun cifrasRuta(paradas: List<Parada>): List<Pair<String, String>> {
        val con = paradas.count { it.conCifra }
        return listOf(
            ClientesGala.miles(paradas.size) to (if (paradas.size == 1) "parada" else "paradas"),
            ClientesGala.miles(con) to "con cifra",
            ClientesGala.miles(paradas.size - con) to "sin cifra",
        )
    }

    // ── Clientes y paradas ──────────────────────────────────────────

    private fun nombreDe(b: Map<*, *>, f: Ficha?): String =
        if (f != null) ClientesGala.nombreVisible(f.nombre) else ClientesGala.nombreVisible(b["nombre"])

    private fun inicialesDe(nombre: String): String =
        if (nombre == ClientesGala.SIN_NOMBRE) "?" else HoyContrato.iniciales(nombre).ifEmpty { "?" }

    private fun cliente(b: Map<*, *>, fichas: (String) -> Ficha?): Cliente {
        val id = texto(b["clienteId"])
        val f = if (id.isEmpty()) null else fichas(id)
        val nombre = nombreDe(b, f)
        val dom = limpio(texto(b["domicilio"]))
        val tel = texto(b["telefono"]).trim()
        val estado = texto(b["estado"])
        val ruta = estado == "ruta"
        val cobrado = estado == "cobrado"
        val sinTel = tel.none { it.isDigit() }
        val etiquetas = ArrayList<Etiqueta>(2)
        if (ruta) etiquetas.add(Etiqueta("RUTA", "ruta"))
        if (sinTel) etiquetas.add(Etiqueta("SIN TEL.", "sinTel"))
        val monto = limpio(texto(b["montoTxt"]))
        return Cliente(
            clienteId = id,
            nombre = nombre,
            iniciales = inicialesDe(nombre),
            numero = ClientesGala.numeroVisible(f?.numCliente),
            domicilio = dom.ifEmpty { SIN_DOMICILIO },
            hayDomicilio = dom.isNotEmpty(),
            telefono = if (sinTel) "" else tel,
            etiquetas = etiquetas,
            ruta = ruta,
            cobrado = cobrado,
            detalleCobro = if (!cobrado) "" else if (monto.isEmpty()) "Cobrado hoy" else "Cobrado hoy · $monto",
        )
    }

    private fun parada(b: Map<*, *>, fichas: (String) -> Ficha?): Parada {
        val id = texto(b["clienteId"])
        val f = if (id.isEmpty()) null else fichas(id)
        val monto = limpio(texto(b["montoTxt"]))
        val con = monto.isNotEmpty()
        val tel = texto(b["telefono"]).trim()
        return Parada(
            clienteId = id,
            orden = limpio(texto(b["numero"])).ifEmpty { "·" },
            nombre = nombreDe(b, f),
            numero = ClientesGala.numeroVisible(f?.numCliente),
            meta = limpio(texto(b["meta"])).ifEmpty { ClientesGala.SIN_ZONA_TEXTO },
            monto = if (con) monto else SIN_CIFRA,
            conCifra = con,
            rotuloMonto = if (con) "pago requerido" else "el banco no la mandó",
            telefono = if (tel.none { it.isDigit() }) "" else tel,
        )
    }

    private val porNombre = Comparator<Cliente> { a, b -> HoyContrato.compararEs(a.nombre, b.nombre) }

    private val porZona = Comparator<Zona> { a, b ->
        when {
            a.sinZona != b.sinZona -> if (a.sinZona) 1 else -1
            else -> HoyContrato.compararEs(a.nombre, b.nombre)
        }
    }

    // ── Todo junto ──────────────────────────────────────────────────

    /**
     * El día en Gala. `cabecera`, `secciones` y `vacio` son los del
     * contrato de Hoy (vacío: null o un mapa); `ruta`, la lista de la ruta
     * del banco ya en su orden. `fichas` busca en la cartera por clave.
     */
    fun armar(cabecera: Any?, secciones: Any?, vacio: Any?, ruta: Any?, fichas: (String) -> Ficha?): Dia {
        val cab = mapa(cabecera)
        val diaNombre = limpio(texto(cab["diaNombre"])).ifEmpty { "Hoy" }
        val vencidos = maxOf(0, entero(cab["vencidos"]))

        // Las zonas de hoy, fusionadas entre secciones por su clave.
        class Junta(val clave: String, val nombre: String, val sinZona: Boolean) {
            val porVisitar = ArrayList<Cliente>()
            val cobrados = ArrayList<Cliente>()
        }
        val juntas = LinkedHashMap<String, Junta>()
        var cobrados = 0
        var porCobrar = 0
        var deRuta = 0
        for (s in lista(secciones)) {
            val sec = mapa(s)
            // Los vencidos de otros días no son de hoy: su renglón los cuenta.
            if (texto(sec["tipo"]) == "vencido") continue
            for (z in lista(sec["zonas"])) {
                val zona = mapa(z)
                val clave = texto(zona["zonaKey"])
                val junta = juntas.getOrPut(clave) {
                    val sinZona = clave == CarteraContrato.SIN_ZONA || limpio(texto(zona["zona"])).isEmpty()
                    Junta(clave, ClientesGala.zonaVisible(if (sinZona) CarteraContrato.SIN_ZONA else clave, texto(zona["zona"])), sinZona)
                }
                for (b in lista(zona["clientes"])) {
                    val c = cliente(mapa(b), fichas)
                    when {
                        c.cobrado -> { junta.cobrados.add(c); cobrados++ }
                        c.ruta -> { junta.porVisitar.add(c); deRuta++ }
                        else -> { junta.porVisitar.add(c); porCobrar++ }
                    }
                }
            }
        }
        val deHoy = juntas.values
            .map { Zona(it.clave, it.nombre, it.sinZona, it.porVisitar.sortedWith(porNombre), it.cobrados.sortedWith(porNombre)) }
            .filter { it.total > 0 }
        // Primero las que tienen pendientes y luego las listas, cada grupo
        // A–Z con «Sin zona» al final: una zona solo cambia de lugar
        // cuando se termina (se apaga y baja, no desaparece).
        val ordenadas = deHoy.filter { !it.lista }.sortedWith(porZona) + deHoy.filter { it.lista }.sortedWith(porZona)

        val total = cobrados + porCobrar + deRuta
        val v = vacio as? Map<*, *>
        val titulo: String
        val detalle: String?
        when {
            v != null -> {
                titulo = limpio(texto(v["titulo"])).ifEmpty { "Nada programado para hoy" }
                detalle = limpio(texto(v["detalle"])).ifEmpty { "No hay cobros para $diaNombre." }
            }
            total == 0 -> {
                titulo = "Hoy no hay cobros del día"
                detalle = if (vencidos > 0) "Nadie tiene hoy su día de pago. Quedan los vencidos de otros días."
                else "Nadie tiene hoy su día de pago."
            }
            else -> {
                titulo = "Hoy te esperan"
                detalle = null
            }
        }

        val renglones = ArrayList<Renglon>(4)
        if (v == null) {
            if (total > 0) {
                renglones.add(Renglon(Tipo.COBRADOS, "Cobrados", cobrados, false))
                renglones.add(Renglon(Tipo.POR_COBRAR, "Por cobrar", porCobrar, false))
                if (deRuta > 0) renglones.add(Renglon(Tipo.RUTA, "De ruta", deRuta, false))
            }
            if (vencidos > 0) renglones.add(Renglon(Tipo.VENCIDOS, "Vencidos de otros días", vencidos, true))
        }

        val paradas = lista(ruta).map { parada(mapa(it), fichas) }

        return Dia(
            rotuloFecha = rotuloFecha(diaNombre, texto(cab["fechaCompleta"])),
            diaNombre = diaNombre,
            vacio = v != null,
            titulo = titulo,
            detalle = detalle,
            total = total,
            unidad = if (total == 1) "cliente" else "clientes",
            cobrados = cobrados,
            porCobrar = porCobrar,
            deRuta = deRuta,
            vencidos = vencidos,
            anillo = "DE " + ClientesGala.miles(total),
            renglones = renglones,
            zonas = if (v != null) emptyList() else ordenadas,
            zonasTexto = cuantasZonas(if (v != null) 0 else ordenadas.size),
            paradas = paradas,
        )
    }
}
