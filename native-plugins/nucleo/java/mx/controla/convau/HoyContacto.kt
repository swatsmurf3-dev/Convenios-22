package mx.controla.convau

import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * HoyContacto — Hoy por contacto, no por cobro (v455)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo pidió Angel: casi nunca registra un cobro; usa la app para saber a
 * quién ya contactó y a quién puede contactar. Hoy deja de contar cobros.
 * PLAN-GALA.md §27, lienzo «Gala · contacto».
 *
 * Arma el mismo HoyGala.Dia que pinta HoyPantallaGala, con otras cuentas:
 *  · LA CIFRA GRANDE: «Hoy puedes contactar a N clientes»: las paradas de la
 *    ruta del banco que no ha revisado hoy y los que ya descansaron en las
 *    zonas.
 *  · EL ANILLO: la ruta del banco de hoy: contactados (solo mensajes
 *    enviados) de las paradas. Sin ruta, los contactados de hoy de todos.
 *  · LOS RENGLONES: contactados, te faltan (abre la ruta) y revisadas sin
 *    mensaje.
 *  · LAS ZONAS, «Ya puedes contactar»: en cada una, «Por contactar» (ya
 *    descansaron 3 días desde su último intento, Contacto) y «Revisados
 *    hoy» (cualquier intento hoy, también ver su ficha). Primero los que
 *    llevan más tiempo sin intento. Se quedan fuera los liquidados, los
 *    marcados «no contactar», los que no tienen teléfono y las paradas de
 *    la ruta (ya van arriba). Una zona se termina (se apaga y baja) cuando
 *    no le queda nadie por contactar.
 *  · AL FINAL, «Convenios de hoy»: los convenios cuyo día de pago es hoy,
 *    con su cobro, como siempre (la zona de la v434: por visitar y
 *    cobrados). Esos no se repiten en las zonas de contacto.
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba HoyContactoTest.
 */
object HoyContacto {

    /** La clave de la zona «Convenios de hoy». No choca con una zona de verdad (las claves son su nombre). */
    const val CLAVE_CONVENIOS = "__convenios_de_hoy__"

    /** Lo que Hoy por contacto necesita de cada cliente de la cartera. */
    data class Cli(
        val clienteId: String,
        val nombre: String,
        val numero: String,
        val domicilio: String,
        val telefono: String,
        val zonaKey: String,
        val zonaTitulo: String,
        /** activo · vencido · liquidado · ruta (CarteraContrato.estadoJs). */
        val estado: String,
        val noContactable: Boolean,
        /** v458 · `sinDeudaHasta` del cliente (D/M/AAAA), "" si no tiene. */
        val sinDeudaHasta: String = "",
        /** v479 · Su «Escribirle mañana» (EscribirManana.leer); null si no está apartado. */
        val escribir: EscribirManana.Marca? = null,
    )

    private fun txt(v: Any?): String = if (v == null) "" else HoyContrato.texto(v).trim()

    /** Compilada una vez: con 1000+ clientes, compilarla en cada uno se notaba. */
    private val ESPACIOS = Regex("\\s+")

    /**
     * v462 · Lo que dice Hoy cuando el teléfono no tiene la cartera nativa y
     * por eso no puede contar a quién contactar (enseña el día por cobro, que
     * sí llega). La causa se distingue (CLAUDE.md §8):
     *  · sin sesión nativa: la app sigue con el WebView (más lenta) y Hoy
     *    solo ve lo del día. Se arregla entrando otra vez con la contraseña:
     *    queda la sesión nativa y el siguiente arranque apaga el WebView. El
     *    único camino es «Cambiar de gestor», y al volver a entrar borra en
     *    ese teléfono la memoria de los mensajes (LoginReglas.PREFIJOS_CARTERA,
     *    aunque entre el mismo gestor): el aviso lo dice antes de mandarlo ahí.
     *  · con sesión pero sin cartera todavía: está llegando; no se sugiere nada.
     * v463 · `conBoton` (Gala.SESION_DESDE_HOY): debajo va «Entrar con tu
     * contraseña» (SesionDesdeHoy), que abre la sesión sin cambiar de gestor;
     * el aviso ya no manda a «Cambiar de gestor».
     */
    fun avisoSinCartera(sesionNativa: Boolean, conBoton: Boolean = false): String = when {
        sesionNativa -> "Todavía no llega tu cartera a este teléfono. En cuanto llegue, Hoy cuenta a quién puedes contactar."
        conBoton -> "Este teléfono no tiene la sesión nativa: Hoy no ve toda tu cartera y la app va más lenta. " +
            "Entra con tu contraseña para abrirla; no se borra nada."
        else -> "Este teléfono no tiene la sesión nativa: Hoy no ve toda tu cartera y la app va más lenta. " +
            "Para arreglarlo: Herramientas → Cambiar de gestor, entra con tu contraseña y vuelve a abrir la app. " +
            "En este teléfono se borra la memoria de los mensajes."
    }

    /** Los clientes de la cartera cruda (clienteId → mapa de Firebase), en su orden. */
    fun clientes(crudos: List<Pair<String, Map<String, Any?>>>, ahoraMs: Long): List<Cli> = crudos.map { (id, c) ->
        val zona = txt(c["zona"])
        val clave = if (zona.isEmpty()) CarteraContrato.SIN_ZONA else zona
        val tel = txt(c["telefono"])
        Cli(
            clienteId = id,
            nombre = ClientesGala.nombreVisible(c["nombre"]),
            numero = ClientesGala.numeroVisible(c["numCliente"]),
            domicilio = txt(c["domicilio"]).split(ESPACIOS).filter { it.isNotEmpty() }.joinToString(" "),
            telefono = if (tel.none { it.isDigit() }) "" else tel,
            zonaKey = clave,
            zonaTitulo = if (clave == CarteraContrato.SIN_ZONA) "Sin zona" else zona,
            estado = CarteraContrato.estadoJs(c, ahoraMs),
            noContactable = c["noContactable"] == true,
            sinDeudaHasta = txt(c["sinDeudaHasta"]),
            escribir = EscribirManana.leer(c[EscribirManana.CAMPO]),
        )
    }

    /**
     * La marca de hoy de un revisado, del intento que manda: un escrito
     * (oro) tapa a un recado, un recado a un WhatsApp y un WhatsApp a una
     * vista. «Escrito 10:42», «WhatsApp 10:05 · sin mensaje», «Vista 10:47 ·
     * sin mensaje», «Recado a su referencia 10:40».
     */
    fun marcaDeHoy(hoy: List<Contacto.Intento>, zona: TimeZone): Triple<String, MarcasHoy.Icono, Boolean> {
        val orden = listOf(Contacto.Tipo.ESCRITO, Contacto.Tipo.RECADO, Contacto.Tipo.WHATSAPP, Contacto.Tipo.VISTA)
        val tipo = orden.firstOrNull { t -> hoy.any { it.tipo == t } } ?: return Triple("Revisado hoy", MarcasHoy.Icono.OJO, false)
        val i = hoy.filter { it.tipo == tipo }.maxByOrNull { it.ms }!!
        val h = Contacto.hora(i.ms, zona)
        return when (tipo) {
            Contacto.Tipo.ESCRITO -> Triple(if (i.detalle == Contacto.DEL_CENTRO) "Escrito desde el Centro" else "Escrito $h", MarcasHoy.Icono.PALOMITA, true)
            Contacto.Tipo.RECADO -> Triple("Recado a su referencia $h", MarcasHoy.Icono.RELOJ, false)
            Contacto.Tipo.WHATSAPP -> Triple("WhatsApp $h · sin mensaje", MarcasHoy.Icono.WHATSAPP, false)
            Contacto.Tipo.VISTA -> Triple("Vista $h · sin mensaje", MarcasHoy.Icono.OJO, false)
        }
    }

    private fun clienteGala(c: Cli, nota: String, icono: MarcasHoy.Icono = MarcasHoy.Icono.RELOJ, oro: Boolean = false): HoyGala.Cliente {
        val etiquetas = ArrayList<HoyGala.Etiqueta>(1)
        if (c.estado == "ruta") etiquetas.add(HoyGala.Etiqueta("RUTA", "ruta"))
        return HoyGala.Cliente(
            clienteId = c.clienteId,
            nombre = c.nombre,
            iniciales = if (c.nombre == ClientesGala.SIN_NOMBRE) "?" else HoyContrato.iniciales(c.nombre).ifEmpty { "?" },
            numero = c.numero,
            domicilio = c.domicilio.ifEmpty { HoyGala.SIN_DOMICILIO },
            hayDomicilio = c.domicilio.isNotEmpty(),
            telefono = c.telefono,
            etiquetas = etiquetas,
            ruta = c.estado == "ruta",
            cobrado = false,
            detalleCobro = "",
            nota = nota,
            notaIcono = icono,
            notaOro = oro,
        )
    }

    private val porZona = Comparator<HoyGala.Zona> { a, b ->
        when {
            a.sinZona != b.sinZona -> if (a.sinZona) 1 else -1
            else -> HoyContrato.compararEs(a.nombre, b.nombre)
        }
    }

    /**
     * El día por contacto. `base` es el Dia de siempre (HoyGala.armar): de
     * ahí salen la fecha, la ruta del banco y los convenios de hoy.
     * `intentos` da los de cada cliente (ContactoLector en el teléfono).
     */
    fun armar(
        base: HoyGala.Dia,
        clientes: List<Cli>,
        intentos: (clienteId: String, telefono: String) -> List<Contacto.Intento>,
        ahoraMs: Long,
        zona: TimeZone,
        /** v458 · Gala.SIN_DEUDA (el interruptor vive en el plugin gala). */
        conSinDeuda: Boolean = true,
        /** v479 · Gala.ESCRIBIR_MANANA: el renglón «Para escribir hoy» debajo del anillo. */
        conEscribir: Boolean = false,
    ): HoyGala.Dia {
        val enRuta = base.paradas.map { it.clienteId }.toHashSet()
        val telefonoDe = HashMap<String, String>(clientes.size * 2)
        for (c in clientes) telefonoDe[c.clienteId] = c.telefono
        // v458 · Los «Sin deuda» vigentes (SinDeuda): fuera de por contactar; en la ruta, su etiqueta.
        val sinDeuda = HashMap<String, String>()
        if (conSinDeuda) for (c in clientes) {
            if (SinDeuda.vigente(c.sinDeudaHasta, ahoraMs, zona)) sinDeuda[c.clienteId] = SinDeuda.etiqueta(c.sinDeudaHasta, zona)
        }
        val paradas = base.paradas.map { p -> sinDeuda[p.clienteId]?.let { p.copy(sinDeuda = it) } ?: p }

        // La ruta del banco de hoy.
        var rutaContactados = 0
        var rutaRevisadas = 0
        for (p in base.paradas) {
            val i = intentos(p.clienteId, telefonoDe[p.clienteId] ?: p.telefono)
            if (Contacto.contactadoHoy(i, ahoraMs, zona)) rutaContactados++
            // Una parada sin deuda no hace falta contactarla: cuenta como revisada.
            else if (Contacto.revisadoHoy(i, ahoraMs, zona) || p.clienteId in sinDeuda) rutaRevisadas++
        }
        val rutaFaltan = base.paradas.size - rutaContactados - rutaRevisadas

        // Los convenios de hoy: los de la zona de siempre que no son de ruta.
        val convPor = base.zonas.flatMap { z -> z.porVisitar.filter { !it.ruta } }
        val convCob = base.zonas.flatMap { it.cobrados }
        val enConvenios = (convPor + convCob).map { it.clienteId }.toHashSet()

        // Las zonas por contacto.
        class Junta(val clave: String, val nombre: String, val sinZona: Boolean) {
            val por = ArrayList<Pair<Long, HoyGala.Cliente>>()
            val revisados = ArrayList<Pair<Long, HoyGala.Cliente>>()
        }
        val juntas = LinkedHashMap<String, Junta>()
        var contactadosHoy = 0
        for (c in clientes) {
            if (c.estado == "liquidado" || c.noContactable || c.telefono.isEmpty()) continue
            if (c.clienteId in enRuta || c.clienteId in enConvenios || c.clienteId in sinDeuda) continue
            val i = intentos(c.clienteId, c.telefono)
            val hoy = Contacto.deHoy(i, ahoraMs, zona)
            val junta = { juntas.getOrPut(c.zonaKey) {
                Junta(c.zonaKey, ClientesGala.zonaVisible(c.zonaKey, c.zonaTitulo), c.zonaKey == CarteraContrato.SIN_ZONA)
            } }
            when {
                hoy.isNotEmpty() -> {
                    if (hoy.any { it.tipo == Contacto.Tipo.ESCRITO }) contactadosHoy++
                    val (t, ic, oro) = marcaDeHoy(hoy, zona)
                    junta().revisados.add(hoy.maxOf { it.ms } to clienteGala(c, t, ic, oro))
                }
                Contacto.puedeContactar(i, ahoraMs, zona) -> {
                    val u = Contacto.ultimoDescanso(i)
                    junta().por.add((u?.ms ?: 0L) to clienteGala(c, Contacto.ultimoIntentoTexto(i, ahoraMs, zona)))
                }
            }
        }
        val porNombre = Comparator<Pair<Long, HoyGala.Cliente>> { a, b -> HoyContrato.compararEs(a.second.nombre, b.second.nombre) }
        val zonas = juntas.values.map { j ->
            HoyGala.Zona(
                clave = j.clave, nombre = j.nombre, sinZona = j.sinZona,
                // Primero los que nunca tuvieron intento (0), luego el más viejo.
                porVisitar = j.por.sortedWith(compareBy<Pair<Long, HoyGala.Cliente>> { it.first }.then(porNombre)).map { it.second },
                // Los revisados: el más reciente arriba.
                cobrados = j.revisados.sortedByDescending { it.first }.map { it.second },
                porContacto = true,
            )
        }.filter { it.total > 0 }
        val ordenadas = zonas.filter { !it.lista }.sortedWith(porZona) + zonas.filter { it.lista }.sortedWith(porZona)
        val convenios = if (convPor.isEmpty() && convCob.isEmpty()) emptyList() else listOf(
            HoyGala.Zona(CLAVE_CONVENIOS, "Convenios de hoy", false, convPor, convCob)
        )

        val porContactar = rutaFaltan + ordenadas.sumOf { it.faltan }
        val conRuta = base.paradas.isNotEmpty()
        val contactadosRuta = if (conRuta) rutaContactados else contactadosHoy
        val renglones = ArrayList<HoyGala.Renglon>(3)
        if (conRuta) {
            renglones.add(HoyGala.Renglon(HoyGala.Tipo.CONTACTADOS, "Ruta: contactados", rutaContactados, false))
            renglones.add(HoyGala.Renglon(HoyGala.Tipo.TE_FALTAN, "Te faltan de la ruta", rutaFaltan, rutaFaltan > 0))
            if (rutaRevisadas > 0) renglones.add(HoyGala.Renglon(HoyGala.Tipo.REVISADOS, "Revisadas sin mensaje", rutaRevisadas, false))
        } else if (contactadosHoy > 0 || porContactar > 0) {
            renglones.add(HoyGala.Renglon(HoyGala.Tipo.CONTACTADOS, "Contactados hoy", contactadosHoy, false))
        }
        val titulo: String
        val detalle: String?
        if (porContactar > 0) {
            titulo = "Hoy puedes contactar a"
            detalle = null
        } else {
            titulo = "Por hoy ya está"
            detalle = if (conRuta || contactadosHoy > 0) "Ya revisaste a todos los que tocaban hoy. Los demás descansan: vuelven a los 3 días de su último intento."
            else "Nadie tiene que ser contactado hoy: todos descansan, vuelven a los 3 días de su último intento."
        }
        val anilloTotal = if (conRuta) base.paradas.size else contactadosHoy + ordenadas.sumOf { it.faltan }
        // v479 · «Para escribir hoy»: solo los apartados piden sus intentos (son pocos).
        // v480 · También con solo los de mañana: en la noche se ven los que va apartando.
        val escribir = if (!conEscribir) null else EscribirManana.resumen(
            clientes.filter { it.escribir != null }.map { it.escribir to intentos(it.clienteId, it.telefono) }, ahoraMs, zona,
        ).takeIf { it.total > 0 || it.manana > 0 }
        return base.copy(
            vacio = false,
            titulo = titulo,
            detalle = detalle,
            total = porContactar,
            unidad = if (porContactar == 1) "cliente" else "clientes",
            renglones = renglones,
            zonas = ordenadas + convenios,
            zonasTexto = if (porContactar == 0) cuantas(ordenadas.size) else
                ClientesGala.miles(ordenadas.sumOf { it.faltan }) + " en " + cuantas(ordenadas.count { !it.lista }),
            anillo = "DE " + ClientesGala.miles(anilloTotal),
            anilloHechos = contactadosRuta,
            anilloTotal = anilloTotal,
            paradas = paradas,
            zonasTitulo = "Ya puedes contactar",
            contacto = true,
            escribir = escribir,
        )
    }

    private fun cuantas(n: Int): String = HoyGala.cuantasZonas(n)
}
