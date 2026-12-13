package mx.controla.convau

import java.text.Normalizer
import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * ClientesGala — las listas de Clientes en Gala (v433)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Qué cliente va en qué lista, en qué grupo y en qué orden; la letra del
 * índice; qué días de la semana se le escribió; los títulos, subtítulos,
 * textos del buscador y de la lista vacía; y las cuatro cifras de «Para
 * atender». La pantalla (CarteraGala) solo pinta lo que sale de aquí.
 * Ver PLAN-GALA.md §5.3 y §5.4.
 *
 * Kotlin PURO (CLAUDE.md §1): sin Android y sin org.json, para que lo
 * verifique ClientesGalaTest en el CI. No tiene gemelo en JS: sin WebView
 * solo lo pinta Kotlin, igual que CarteraTodos.
 *
 * ─────────────────────────────────────────────────────────────────
 * LO QUE NO DECIDE AQUÍ
 * ─────────────────────────────────────────────────────────────────
 * El filtro de ESTADO y la BÚSQUEDA ya vienen aplicados: los aplica
 * CarteraContrato.armar (los dos los pide la pantalla con
 * CarteraNavegacion.cambioFiltro, como siempre). Aquí llegan los clientes
 * que sobrevivieron y se decide lo que Gala agrega: el filtro de mensajes,
 * «Por completar», los grupos y los textos.
 *
 * El orden es el de CarteraTodos.ordenar (colación española, «Sin nombre»
 * al final, desempate por zona y por clienteId): una sola regla de orden
 * para las dos pantallas.
 *
 * Ningún texto sale vacío (CLAUDE.md §8).
 */
object ClientesGala {

    const val SIN_NOMBRE = CarteraTodos.SIN_NOMBRE
    const val SIN_ZONA_TEXTO = CarteraTodos.SIN_ZONA_TEXTO

    /** Lo que se ve en el renglón cuando el cliente no tiene número. */
    const val SIN_NUMERO = "Sin número de cliente"

    /** La letra de los nombres que no empiezan con una letra. */
    const val LETRA_OTROS = "#"

    /** Las letras del índice, en el orden del español. */
    val INDICE: List<String> = listOf(
        "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "Ñ",
        "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z"
    )

    /** El índice sale con más de estos grupos de letra. */
    private const val GRUPOS_PARA_INDICE = 5

    private const val BUSQUEDA_MAX = 30
    private const val SEP = " · "

    /** v555 · Las cabeceras de «Abonan con gestor» en una zona. */
    const val GRUPO_TE_ABONAN = "TE ABONAN"
    const val GRUPO_OTROS_GESTORES = "CON OTROS GESTORES"

    /** v555 · La lista vacía de «Abonan con gestor»: qué sale y de dónde (sin el dato de la carga, nadie). */
    const val VACIO_ABONAN = "Aquí salen los que te abonaron en las últimas 12 semanas y los que abonan seguido con otros " +
        "gestores, según los archivos del banco."

    /** Un cliente como lo pinta Clientes: los datos crudos de ClienteCartera y su grupo. */
    data class Cli(
        val clienteId: String,
        val nombre: Any?,
        val numCliente: Any?,
        val telefono: Any?,
        /** CarteraContrato.SIN_ZONA cuando no tiene. */
        val zonaKey: String,
        val zonaTitulo: String,
        /** El estado que calculó CarteraContrato: activo, vencido, liquidado o ruta. */
        val estado: String,
        /** La copia «eco» de un No contactable en su zona original. */
        val eco: Boolean = false,
    )

    enum class Lista { TODOS, ZONA, COMPLETAR }

    enum class Mensajes { TODOS, SIN, CON }

    /**
     * v445 · Las pestañas de hoy: todos, los que todavía no tienen un mensaje
     * (ni un WhatsApp) hoy, y los que sí. La vista sola no cuenta como hecho.
     */
    enum class Hoy { TODOS, POR_ESCRIBIR, ESCRITOS }

    /** Los números de las pestañas de hoy (clientes distintos). */
    data class CuentaHoy(val todos: Int, val porEscribir: Int, val escritos: Int)

    /**
     * v469 · Los filtros de la fila (Gala.FILTROS_CONTACTO), uno a la vez.
     * PLAN-GALA.md §33. Reemplazan Estado, Mensajes y las pestañas de hoy.
     * v479 · ESCRIBIR_HOY: «Escribirle mañana» (EscribirManana, §38), después
     * de Todos. El lugar guardado lo lee por nombre: agregarlo no mueve nada.
     * v500 · CIFRAS_NUEVAS: cifras del banco de hoy, ayer o anteayer
     * (FichaConsulta.cifrasNuevas, Gala.CIFRAS_NUEVAS), al final de la fila.
     */
    /** v555 · ABONAN, «Abonan con gestor», va junto a «Todos» (Gala.ABONOS_EN_LISTA; PLAN-GALA §68). */
    enum class Filtro { TODOS, ABONAN, ESCRIBIR_HOY, VOLVER, PAGAN_HOY, ESCRITOS, SIN_DEUDA, CONVENIOS, CIFRAS_NUEVAS }

    /**
     * v469 · Lo que el teléfono sabe de cada cliente para los filtros. Lo arma
     * CarteraGala con los intentos (ContactoLector), la cartera cruda y las
     * marcas de hoy; las reglas de cada uno viven aquí (paraVolver, pagaHoy,
     * esConvenio).
     */
    class Criterios(
        val volver: (Cli) -> Boolean,
        val paganHoy: (Cli) -> Boolean,
        val escrito: (Cli) -> Boolean,
        val sinDeuda: (Cli) -> Boolean,
        val convenio: (Cli) -> Boolean,
        /** v479 · Su «Escribirle mañana» (EscribirManana.estado); null = no está apartado. */
        val apartado: (Cli) -> EscribirManana.Estado? = { null },
        /** v480 · Los apartados se quedan hasta quitarlos, escritos o no (EscribirManana.HASTA_QUITARLO). */
        val hastaQuitarlo: Boolean = EscribirManana.HASTA_QUITARLO,
        /** v500 · Sus cifras del banco son de hoy, ayer o anteayer (FichaConsulta.cifrasNuevas). */
        val cifrasNuevas: (Cli) -> Boolean = { false },
        /** v555 · Su nivel de abonos con gestor (AbonosGestor.de); null = ninguno. */
        val abono: (Cli) -> AbonosGestor.Abonos? = { null },
    )

    /** Cómo se ve la cabecera de un grupo. */
    enum class Cabeza { LETRA, ZONA, TEXTO }

    sealed class Item {
        /** La cabecera de un grupo. `zonaKey` solo en los grupos por zona. */
        data class Grupo(val titulo: String, val cuenta: String, val tipo: Cabeza, val zonaKey: String?) : Item()

        /** Un renglón: el cliente y lo que se ve, ya resuelto. */
        data class Renglon(
            val cli: Cli,
            val nombre: String,
            val numero: String,
            val zona: String,
            /** VENCIDO o LIQUIDADO en las listas por zona; "" en las demás. */
            val etiqueta: String,
            /** La zona a la derecha (no en una zona, ni en los grupos por zona). */
            val verZona: Boolean,
            val primera: Boolean,
            val ultima: Boolean,
        ) : Item()

        /**
         * v479 · Lo que va después de los renglones de «Escribir hoy»: la línea
         * de los ya escritos o, con `boton`, «Quitar a todos los de hoy».
         */
        data class Pie(val texto: String, val boton: Boolean, val leer: String) : Item()
    }

    data class Resultado(
        val items: List<Item>,
        /** Letra → posición de su cabecera en `items`. Solo en las listas por letra. */
        val letras: Map<String, Int>,
        val conIndice: Boolean,
        val tipoCabeza: Cabeza,
        /** Cuántos clientes distintos quedaron. */
        val filtrados: Int,
        val titulo: String,
        val subtitulo: String,
        val buscador: String,
        val vacioTitulo: String,
        val vacioTexto: String,
    )

    data class Atender(val vencidos: Int, val sinMensaje: Int, val porCompletar: Int)

    // ─────────────────────────────────────────────────────────────────
    // TEXTO
    // ─────────────────────────────────────────────────────────────────

    private fun texto(v: Any?): String = if (v == null) "" else FichaContrato.texto(v)

    private fun limpio(s: String): String = HoyContrato.palabras(s).joinToString(" ")

    /** El nombre que se ve: sin espacios de más, «Sin nombre» si queda vacío. */
    fun nombreVisible(v: Any?): String = limpio(texto(v)).ifEmpty { SIN_NOMBRE }

    fun zonaVisible(zonaKey: String, zonaTitulo: String): String {
        if (zonaKey == CarteraContrato.SIN_ZONA) return SIN_ZONA_TEXTO
        return limpio(zonaTitulo).ifEmpty { SIN_ZONA_TEXTO }
    }

    fun numeroVisible(v: Any?): String = limpio(texto(v)).ifEmpty { SIN_NUMERO }

    /** 1248 → «1,248», como lo escribe es-MX. Sin depender del Locale del teléfono. */
    fun miles(n: Int): String {
        val neg = n < 0
        val d = (if (neg) -n.toLong() else n.toLong()).toString()
        val sb = StringBuilder()
        for ((i, c) in d.withIndex()) {
            if (i > 0 && (d.length - i) % 3 == 0) sb.append(',')
            sb.append(c)
        }
        return (if (neg) "-" else "") + sb
    }

    fun clientes(n: Int): String = if (n == 1) "1 cliente" else miles(n) + " clientes"

    private fun citar(busqueda: String): String {
        val b = limpio(busqueda)
        return if (b.length > BUSQUEDA_MAX) b.substring(0, BUSQUEDA_MAX) + "…" else b
    }

    /**
     * La letra del índice para un nombre ya visible. Sin acentos (Á → A,
     * Ü → U) salvo la Ñ, que es letra propia en el índice. Lo que no empieza
     * con una letra de la A a la Z va en «#».
     */
    fun letra(nombre: String): String {
        val c = nombre.firstOrNull() ?: return LETRA_OTROS
        if (c == 'Ñ' || c == 'ñ') return "Ñ"
        val base = Normalizer.normalize(c.toString(), Normalizer.Form.NFD).firstOrNull() ?: return LETRA_OTROS
        val m = base.uppercaseChar()
        return if (m in 'A'..'Z') m.toString() else LETRA_OTROS
    }

    // ─────────────────────────────────────────────────────────────────
    // DATOS QUE FALTAN
    // ─────────────────────────────────────────────────────────────────

    /** Sin un teléfono de 10 dígitos no se le puede escribir ni marcar bien. */
    fun sinTelefono(c: Cli): Boolean = texto(c.telefono).count { it in '0'..'9' } < 10

    fun sinZona(c: Cli): Boolean = c.zonaKey == CarteraContrato.SIN_ZONA || limpio(c.zonaTitulo).isEmpty()

    fun porCompletar(c: Cli): Boolean = sinTelefono(c) || sinZona(c)

    // ── v469 · Los filtros por contacto ──────────────────────────────

    /** El nombre del botón (y el título de la lista). */
    fun nombreFiltro(f: Filtro): String = when (f) {
        Filtro.TODOS -> "Todos"
        Filtro.ABONAN -> "Abonan con gestor"
        Filtro.ESCRIBIR_HOY -> EscribirManana.FILTRO
        Filtro.VOLVER -> "Para volver a escribir"
        Filtro.PAGAN_HOY -> "Pagan hoy"
        Filtro.ESCRITOS -> "Escritos hoy"
        Filtro.SIN_DEUDA -> "Sin deuda"
        Filtro.CONVENIOS -> "Convenios"
        Filtro.CIFRAS_NUEVAS -> "Cifras nuevas"
    }

    /** El título de la lista de un filtro: el nombre del botón, menos «Escribir hoy» → «Para escribir hoy». */
    fun tituloFiltro(f: Filtro): String = if (f == Filtro.ESCRIBIR_HOY) EscribirManana.TITULO else nombreFiltro(f)

    /** ¿Lo deja pasar el filtro? */
    fun deja(f: Filtro, c: Cli, k: Criterios): Boolean = when (f) {
        Filtro.TODOS -> true
        // v555 · Con su nivel, menos los liquidados (como lo del banco en el renglón).
        Filtro.ABONAN -> c.estado != "liquidado" && k.abono(c) != null
        Filtro.ESCRIBIR_HOY -> k.apartado(c)?.enLista == true
        Filtro.VOLVER -> k.volver(c)
        Filtro.PAGAN_HOY -> k.paganHoy(c)
        Filtro.ESCRITOS -> k.escrito(c)
        Filtro.SIN_DEUDA -> k.sinDeuda(c)
        Filtro.CONVENIOS -> k.convenio(c)
        Filtro.CIFRAS_NUEVAS -> k.cifrasNuevas(c)
    }

    /**
     * «Para volver a escribir»: ya le escribió (un escrito, un WhatsApp o un
     * recado en los 30 días que se guardan) y ya pasaron sus 3 días de
     * descanso (Contacto). Sin intentos no: esos están en Hoy.
     */
    fun paraVolver(intentos: List<Contacto.Intento>, ahoraMs: Long, zona: TimeZone): Boolean =
        Contacto.ultimoDescanso(intentos) != null && Contacto.puedeContactar(intentos, ahoraMs, zona)

    /**
     * Lo que además pide «Para volver a escribir»: con teléfono, sin «Sin
     * deuda» vigente, sin «No contactar» y sin liquidar.
     */
    fun contactable(c: Cli, sinDeuda: Boolean, noContactable: Boolean): Boolean =
        !sinTelefono(c) && !sinDeuda && !noContactable && c.estado != "liquidado"

    /** Su día de pago es hoy («Lunes» … «Domingo», como lo guarda la cartera). Un liquidado ya no tiene. */
    fun pagaHoy(diaPago: Any?, estado: String, ahoraMs: Long, zona: TimeZone): Boolean {
        if (estado == "liquidado") return false
        val dia = Cartera.DIAS_SEMANA[(diaPago as? String)?.trim()] ?: return false
        return java.util.Calendar.getInstance(zona).apply { timeInMillis = ahoraMs }.get(java.util.Calendar.DAY_OF_WEEK) - 1 == dia
    }

    /**
     * La línea del renglón en «Para volver a escribir»: corta, porque va junto
     * al número de cliente («Hace 4 días», como «Escrito 10:42»), y lo que lee
     * TalkBack («Último intento: jueves 1 (hace 4 días)»). null sin intentos.
     */
    fun notaVolver(intentos: List<Contacto.Intento>, ahoraMs: Long, zona: TimeZone): Pair<String, String>? {
        val u = Contacto.ultimoDescanso(intentos) ?: return null
        val dias = ((Contacto.inicioDelDia(ahoraMs, zona) - Contacto.inicioDelDia(u.ms, zona)) / 86_400_000L).toInt()
        val corto = when {
            dias <= 0 -> "Hoy"
            dias == 1 -> "Ayer"
            else -> "Hace $dias días"
        }
        return corto to Contacto.ultimoIntentoTexto(intentos, ahoraMs, zona)
    }

    /** Convenio = todo lo que no es de la ruta del banco (`tipo` vacío o distinto de «ruta»). */
    fun esConvenio(tipo: Any?): Boolean = (tipo as? String)?.trim() != "ruta"

    /**
     * Cuántos deja cada filtro en la lista abierta, sin la búsqueda (los
     * números no cambian mientras se escribe). Cada cliente cuenta una vez.
     */
    fun cuentaFiltros(lista: Lista, clientes: List<Cli>, k: Criterios): Map<Filtro, Int> {
        val n = IntArray(Filtro.values().size)
        val vistos = HashSet<String>()
        for (c in clientes) {
            if (lista == Lista.COMPLETAR && !porCompletar(c)) continue
            if (!vistos.add(c.clienteId)) continue
            for (f in Filtro.values()) if (deja(f, c, k)) n[f.ordinal]++
        }
        return Filtro.values().associateWith { n[it.ordinal] }
    }

    // ─────────────────────────────────────────────────────────────────
    // PARA ATENDER
    // ─────────────────────────────────────────────────────────────────

    /**
     * Las cifras del inicio sobre la cartera completa (sin filtros). Cada
     * cliente cuenta una vez aunque traiga su «eco». `vencidos` llega de
     * kpis (CarteraContrato), el mismo número que la lista que abre.
     */
    fun atender(todos: List<Cli>, vencidos: Int, conMensaje: (Cli) -> Boolean): Atender {
        val vistos = HashSet<String>()
        var sinMsg = 0
        var completar = 0
        for (c in todos) {
            if (c.eco || !vistos.add(c.clienteId)) continue
            if (!conMensaje(c)) sinMsg++
            if (porCompletar(c)) completar++
        }
        return Atender(vencidos, sinMsg, completar)
    }

    // ─────────────────────────────────────────────────────────────────
    // LAS LISTAS
    // ─────────────────────────────────────────────────────────────────

    private val TITULO_ESTADO = mapOf(
        "vencido" to "Vencidos", "activo" to "Activos", "liquidado" to "Liquidados", "ruta" to "Ruta"
    )

    private val ETIQUETA = mapOf("vencido" to "VENCIDO", "liquidado" to "LIQUIDADO")

    /** Lo que dicen los botones de filtro cuando filtran, para los textos. */
    fun etiquetaFiltros(estado: String, mensajes: Mensajes): String = listOfNotNull(
        TITULO_ESTADO[estado],
        when (mensajes) { Mensajes.TODOS -> null; Mensajes.SIN -> "Sin mensaje"; Mensajes.CON -> "Con mensaje" }
    ).joinToString(SEP)

    /** El texto del buscador en el inicio. */
    fun buscadorInicio(total: Int): String = "Buscar entre " + clientes(total)

    /** Ordena A–Z con la regla de CarteraTodos y devuelve los clientes en ese orden. */
    private fun ordenar(cs: List<Cli>): List<Pair<Cli, CarteraTodos.Renglon>> {
        val entradas = cs.map { CarteraTodos.Entrada(it.clienteId, it.nombre, it.numCliente, it.zonaKey, it.zonaTitulo) }
        return CarteraTodos.ordenar(entradas).map { cs[it.indice] to it }
    }

    /**
     * Arma la lista.
     *
     * @param clientes los que dejó CarteraContrato con el estado y la
     *        búsqueda puestos: gruposUrgencia para TODOS y COMPLETAR, los
     *        de la zona (gruposZona, con sus «eco») para ZONA.
     * @param zonaTitulo el nombre de la zona en ZONA (para títulos).
     * @param zonaKey la clave de la zona en ZONA.
     * @param estado el filtro de estado puesto ("" = todos).
     * @param busqueda lo escrito en el buscador.
     * @param base cuántos tiene la lista SIN filtros ni búsqueda: toda la
     *        cartera, la zona entera o todos los «por completar». Es el
     *        «de N» de los textos.
     */
    fun armar(
        lista: Lista,
        clientes: List<Cli>,
        zonaKey: String?,
        zonaTitulo: String?,
        estado: String,
        busqueda: String,
        mensajes: Mensajes,
        conMensaje: (Cli) -> Boolean,
        base: Int,
        hoy: Hoy = Hoy.TODOS,
        hecho: (Cli) -> Boolean = { false },
        /** v458 · Fuera de «Por escribir» sin estar escritos: los «Sin deuda» vigentes (SinDeuda). */
        fueraDePorEscribir: (Cli) -> Boolean = { false },
        /** v469 · El filtro de la fila y con qué se decide (Gala.FILTROS_CONTACTO). Sin criterios, Todos. */
        filtro: Filtro = Filtro.TODOS,
        criterios: Criterios? = null,
        /** v479 · La zona horaria del día de los de mañana («PARA MAÑANA · SÁBADO 17»). */
        zonaHoraria: java.util.TimeZone = java.util.TimeZone.getDefault(),
    ): Resultado {
        val buscando = limpio(busqueda).isNotEmpty()
        var cs = filtrar(lista, clientes, estado, mensajes, conMensaje)
        cs = when (hoy) {
            Hoy.TODOS -> cs
            Hoy.POR_ESCRIBIR -> cs.filter { !hecho(it) && !fueraDePorEscribir(it) }
            Hoy.ESCRITOS -> cs.filter { hecho(it) }
        }
        val f = if (criterios == null) Filtro.TODOS else filtro
        // v479 · «Escribir hoy»: deja pasa a los de hoy y a los de antes; los de mañana van en su grupo al
        // final (en la noche se revisa la lista). Buscando, todos juntos y A–Z, como los demás filtros.
        val escribir = f == Filtro.ESCRIBIR_HOY && criterios != null
        val estados: Map<String, EscribirManana.Estado> = if (!escribir || criterios == null) emptyMap() else {
            val m = LinkedHashMap<String, EscribirManana.Estado>()
            for (c in cs) if (c.clienteId !in m) criterios.apartado(c)?.let { m[c.clienteId] = it }
            m
        }
        var deManana = cs.filter { estados[it.clienteId]?.cuando == EscribirManana.Cuando.MANANA }
        if (criterios != null && f != Filtro.TODOS) cs = cs.filter { deja(f, it, criterios) }
        if (escribir && buscando) {
            cs = cs + deManana
            deManana = emptyList()
        }
        // v469 · «Para volver a escribir» y «Pagan hoy» van por zona: así se trabaja la calle. v479: «Escribir hoy» también.
        // v500: «Cifras nuevas» también (Angel: «que también esté separado por zonas»).
        // v555 · «Abonan con gestor» también va por zona en «Todos».
        val porZona = (f == Filtro.VOLVER || f == Filtro.PAGAN_HOY || f == Filtro.ESCRIBIR_HOY || f == Filtro.CIFRAS_NUEVAS ||
            f == Filtro.ABONAN) && lista == Lista.TODOS
        // v555 · En «Abonan con gestor», los que te abonan primero: más días contigo, luego más días en total
        // (AbonosGestor.comparar); el A–Z desempata (sortedWith es estable). Así quedan dentro de cada grupo y zona.
        // Buscando, A–Z con sus letras, como los demás filtros.
        val abonan = f == Filtro.ABONAN && criterios != null && !buscando
        val ordenados = if (abonan && criterios != null) {
            ordenar(cs).sortedWith(Comparator { a, b -> AbonosGestor.comparar(criterios.abono(a.first), criterios.abono(b.first)) })
        } else ordenar(cs)

        val grupos = ArrayList<Triple<Item.Grupo, List<Pair<Cli, CarteraTodos.Renglon>>, Boolean>>()
        val tipo: Cabeza
        when {
            // v555 · «Abonan con gestor» en una zona: los que te abonan y los de otros gestores, en ese orden.
            abonan && criterios != null && lista == Lista.ZONA -> {
                tipo = Cabeza.TEXTO
                val otros = ordenados.filter { criterios.abono(it.first)?.nivel == AbonosGestor.Nivel.CON_GESTOR }
                val tuyos = ordenados.filter { criterios.abono(it.first)?.nivel != AbonosGestor.Nivel.CON_GESTOR }
                val ventana = SEP + AbonosGestor.VENTANA_TEXTO
                if (tuyos.isNotEmpty()) grupos.add(Triple(Item.Grupo(GRUPO_TE_ABONAN, clientes(tuyos.size) + ventana, tipo, null), tuyos, true))
                if (otros.isNotEmpty()) grupos.add(Triple(Item.Grupo(GRUPO_OTROS_GESTORES, clientes(otros.size) + ventana, tipo, null), otros, true))
            }
            lista == Lista.ZONA -> {
                tipo = Cabeza.TEXTO
                val v = ordenados.filter { it.first.estado == "vencido" }
                val resto = ordenados.filter { it.first.estado != "vencido" }
                if (v.isNotEmpty()) grupos.add(Triple(Item.Grupo("VENCIDOS", clientes(v.size), tipo, null), v, true))
                if (resto.isNotEmpty()) grupos.add(Triple(
                    Item.Grupo(if (v.isNotEmpty()) "LOS DEMÁS · A–Z" else "DE LA A A LA Z", clientes(resto.size), tipo, null),
                    resto, true
                ))
            }
            lista == Lista.COMPLETAR -> {
                tipo = Cabeza.TEXTO
                val tel = ordenados.filter { sinTelefono(it.first) }
                val zona = ordenados.filter { sinZona(it.first) }
                if (tel.isNotEmpty()) grupos.add(Triple(Item.Grupo("SIN TELÉFONO", clientes(tel.size), tipo, null), tel, false))
                if (zona.isNotEmpty()) grupos.add(Triple(Item.Grupo("SIN ZONA", clientes(zona.size), tipo, null), zona, false))
            }
            (estado == "vencido" || porZona) && !buscando -> {
                tipo = Cabeza.ZONA
                val por = LinkedHashMap<String, MutableList<Pair<Cli, CarteraTodos.Renglon>>>()
                val nombres = HashMap<String, String>()
                for (p in ordenados) {
                    val k = if (sinZona(p.first)) CarteraContrato.SIN_ZONA else p.first.zonaKey
                    por.getOrPut(k) { ArrayList() }.add(p)
                    nombres[k] = zonaVisible(k, p.first.zonaTitulo)
                }
                val claves = por.keys.sortedWith(Comparator { a, b ->
                    val aSin = a == CarteraContrato.SIN_ZONA
                    val bSin = b == CarteraContrato.SIN_ZONA
                    when {
                        aSin != bSin -> if (aSin) 1 else -1
                        else -> HoyContrato.compararEs(nombres.getValue(a), nombres.getValue(b))
                    }
                })
                for (k in claves) {
                    val g = por.getValue(k)
                    grupos.add(Triple(Item.Grupo(nombres.getValue(k), clientes(g.size), tipo, k), g, true))
                }
            }
            f == Filtro.CONVENIOS && !buscando -> {
                // v469 · Los convenios: los vencidos arriba y los demás A–Z, con su etiqueta.
                tipo = Cabeza.TEXTO
                val v = ordenados.filter { it.first.estado == "vencido" }
                val resto = ordenados.filter { it.first.estado != "vencido" }
                if (v.isNotEmpty()) grupos.add(Triple(Item.Grupo("VENCIDOS", clientes(v.size), tipo, null), v, true))
                if (resto.isNotEmpty()) grupos.add(Triple(
                    Item.Grupo(if (v.isNotEmpty()) "LOS DEMÁS · A–Z" else "DE LA A A LA Z", clientes(resto.size), tipo, null),
                    resto, true
                ))
            }
            else -> {
                tipo = Cabeza.LETRA
                var actual: String? = null
                var lote = ArrayList<Pair<Cli, CarteraTodos.Renglon>>()
                fun cerrar() {
                    val t = actual ?: return
                    grupos.add(Triple(Item.Grupo(t, clientes(lote.size), tipo, null), lote, false))
                }
                for (p in ordenados) {
                    val n = p.second.nombre
                    val l = if (n == SIN_NOMBRE) SIN_NOMBRE else letra(n)
                    if (l != actual) {
                        cerrar()
                        actual = l
                        lote = ArrayList()
                    }
                    lote.add(p)
                }
                cerrar()
            }
        }

        val items = ArrayList<Item>()
        val letras = LinkedHashMap<String, Int>()
        fun agregar(cab: Item.Grupo, filas: List<Pair<Cli, CarteraTodos.Renglon>>, conEtiqueta: Boolean, verZona: Boolean) {
            items.add(cab)
            for ((i, p) in filas.withIndex()) {
                val c = p.first
                // v479 · En «Escribir hoy», la etiqueta de los de antes («DE AYER») manda sobre VENCIDO.
                val deAntes = estados[c.clienteId]?.etiqueta ?: ""
                items.add(Item.Renglon(
                    cli = c,
                    nombre = p.second.nombre,
                    numero = numeroVisible(c.numCliente),
                    zona = zonaVisible(c.zonaKey, c.zonaTitulo),
                    etiqueta = when {
                        deAntes.isNotEmpty() -> deAntes
                        conEtiqueta -> ETIQUETA[c.estado] ?: ""
                        else -> ""
                    },
                    verZona = verZona,
                    primera = i == 0,
                    ultima = i == filas.size - 1,
                ))
            }
        }
        for ((cab, filas, conEtiqueta) in grupos) {
            if (tipo == Cabeza.LETRA && cab.titulo.length == 1 && cab.titulo != LETRA_OTROS) letras[cab.titulo] = items.size
            agregar(cab, filas, conEtiqueta, lista != Lista.ZONA && tipo != Cabeza.ZONA)
        }
        // v479 · «Escribir hoy»: los ya escritos de hoy, el botón para quitar a los que faltan y los de mañana.
        // v480 · Con hastaQuitarlo los escritos siguen en la lista (sin la línea) y el botón quita a todos.
        val hasta = criterios?.hastaQuitarlo ?: EscribirManana.HASTA_QUITARLO
        val resumen = if (escribir) EscribirManana.resumenDe(estados.values.toList(), zonaHoraria) else null
        if (resumen != null && !buscando) {
            if (resumen.escritosHoy > 0 && !hasta) {
                val t = EscribirManana.yaEscritos(resumen.escritosHoy)
                items.add(Item.Pie(t, false, t))
            }
            if (ordenados.isNotEmpty()) {
                val boton = EscribirManana.botonQuitar(hasta)
                items.add(Item.Pie(boton, true, boton + ": " + EscribirManana.confirmarTitulo(ordenados.size, hasta)))
            }
            if (deManana.isNotEmpty()) {
                val filas = ordenar(deManana)
                agregar(Item.Grupo(EscribirManana.grupoManana(resumen.diaManana, zonaHoraria), clientes(filas.size), Cabeza.TEXTO, null),
                    filas, false, lista != Lista.ZONA)
            }
        }
        val filtrados = ordenados.size
        val gruposLetra = if (tipo == Cabeza.LETRA) grupos.size else 0
        val conIndice = tipo == Cabeza.LETRA && gruposLetra > GRUPOS_PARA_INDICE && !buscando

        val zona = if (zonaKey != null) zonaVisible(zonaKey, zonaTitulo ?: "") else SIN_ZONA_TEXTO
        val titulo = when {
            lista == Lista.ZONA -> zona
            lista == Lista.COMPLETAR -> "Por completar"
            buscando -> "Resultados"
            f != Filtro.TODOS -> tituloFiltro(f)
            TITULO_ESTADO[estado] != null -> TITULO_ESTADO.getValue(estado)
            mensajes == Mensajes.SIN -> "Sin mensaje"
            mensajes == Mensajes.CON -> "Con mensaje"
            hoy == Hoy.POR_ESCRIBIR -> "Por escribir"
            hoy == Hoy.ESCRITOS -> "Escritos hoy"
            else -> "Todos"
        }
        val deCuantos = if (filtrados == base) clientes(base) else miles(filtrados) + " de " + miles(base)
        val como = when {
            // v469 · En una zona o buscando, el título no dice el filtro: lo dice aquí.
            f != Filtro.TODOS && (lista == Lista.ZONA || buscando) -> SEP + nombreFiltro(f)
            tipo == Cabeza.ZONA -> SEP + "por zona"
            conIndice -> SEP + "de la A a la Z"
            else -> ""
        }
        val subtitulo = if (resumen != null && !buscando && lista == Lista.TODOS) EscribirManana.subtitulo(resumen)
            else (if (buscando) miles(filtrados) + " de " + miles(base) + " coinciden" else deCuantos) + como
        val buscador = when (lista) {
            Lista.ZONA -> "Buscar en $zona"
            Lista.COMPLETAR -> "Buscar entre estos " + miles(base)
            Lista.TODOS -> "Nombre, número o teléfono"
        }

        val filtros = etiquetaFiltros(estado, mensajes)
        val b = citar(busqueda)
        val vacioTitulo = when {
            buscando -> "Nadie con «$b»"
            f == Filtro.ESCRIBIR_HOY -> EscribirManana.VACIO_TITULO
            f == Filtro.VOLVER -> "Nadie para volver a escribir"
            f == Filtro.PAGAN_HOY -> "Nadie paga hoy"
            f == Filtro.ESCRITOS -> "Todavía nadie hoy"
            f == Filtro.SIN_DEUDA -> "Nadie sin deuda"
            f == Filtro.CONVENIOS -> "Sin convenios"
            f == Filtro.CIFRAS_NUEVAS -> "Nadie con cifras nuevas"
            f == Filtro.ABONAN -> "Nadie abona con gestor"
            filtros.isEmpty() && hoy == Hoy.ESCRITOS -> "Todavía nadie hoy"
            filtros.isEmpty() && hoy == Hoy.POR_ESCRIBIR -> "Ya no falta nadie"
            filtros.isNotEmpty() -> "Nadie con esos filtros"
            lista == Lista.COMPLETAR -> "No falta nada"
            lista == Lista.ZONA -> "Zona sin clientes"
            else -> "Sin clientes"
        }
        val vacioTexto = when {
            buscando && f != Filtro.TODOS ->
                "Nadie coincide con «$b» en «" + nombreFiltro(f) + "». Toca «Todos» para buscar en toda la lista."
            f == Filtro.ESCRIBIR_HOY -> EscribirManana.VACIO_TEXTO
            f == Filtro.VOLVER -> "Aquí salen a los que ya les escribiste y ya pasaron sus 3 días de descanso."
            f == Filtro.PAGAN_HOY -> "Aquí salen los que tienen hoy su día de pago."
            f == Filtro.ESCRITOS -> "Aquí salen los clientes a los que hoy les mandes un mensaje."
            f == Filtro.SIN_DEUDA -> "Aquí salen los que marcas «Sin deuda» en su ficha, hasta su día de pago."
            f == Filtro.CONVENIOS -> "Aquí salen los clientes que no son de la ruta del banco."
            f == Filtro.CIFRAS_NUEVAS -> "Aquí salen los clientes con cifras del banco de hoy, ayer o anteayer."
            f == Filtro.ABONAN -> VACIO_ABONAN
            buscando && filtros.isNotEmpty() ->
                "Nadie coincide con «$b» con el filtro $filtros. Quita los filtros con la ✕."
            buscando ->
                "Nadie coincide entre " + (if (base == 1) "el único cliente" else "los " + miles(base) + " clientes") +
                    ". Prueba con un apellido o con 4 cifras del número."
            filtros.isNotEmpty() -> "Ningún cliente con el filtro $filtros. Quita los filtros con la ✕."
            hoy == Hoy.ESCRITOS -> "Aquí salen los clientes a los que hoy les mandes un mensaje o abras su WhatsApp."
            hoy == Hoy.POR_ESCRIBIR -> "Hoy ya tienen mensaje o WhatsApp todos los de esta lista."
            lista == Lista.COMPLETAR -> "Todos los clientes tienen un teléfono de 10 dígitos y su zona."
            lista == Lista.ZONA -> "$zona no tiene clientes en la cartera."
            else -> "La lista llegó vacía (" + clientes(base) + " en la cartera)."
        }
        return Resultado(items, letras, conIndice, tipo, filtrados, titulo, subtitulo, buscador, vacioTitulo, vacioTexto)
    }

    /**
     * Lo que deja una lista antes de las pestañas de hoy: el estado (ya lo
     * aplicó CarteraContrato; se vuelve a aplicar con el mismo criterio porque
     * al tocar «Vencidos» la pantalla se pinta ANTES de que lleguen los datos
     * filtrados, y sin esto se verían por un instante todos), «por completar»
     * y los mensajes de 7 días.
     */
    private fun filtrar(lista: Lista, clientes: List<Cli>, estado: String, mensajes: Mensajes, conMensaje: (Cli) -> Boolean): List<Cli> {
        var cs = clientes
        if (estado.isNotEmpty()) cs = cs.filter { it.estado == estado }
        if (lista == Lista.COMPLETAR) cs = cs.filter { porCompletar(it) }
        return when (mensajes) {
            Mensajes.TODOS -> cs
            Mensajes.SIN -> cs.filter { !conMensaje(it) }
            Mensajes.CON -> cs.filter { conMensaje(it) }
        }
    }

    /**
     * v445 · Los números de las pestañas de hoy sobre la misma lista (con sus
     * filtros, sin la pestaña). Cada cliente cuenta una vez aunque traiga su eco.
     */
    fun cuentaHoy(lista: Lista, clientes: List<Cli>, estado: String, mensajes: Mensajes, conMensaje: (Cli) -> Boolean, hecho: (Cli) -> Boolean,
                  fueraDePorEscribir: (Cli) -> Boolean = { false }): CuentaHoy {
        val vistos = HashSet<String>()
        var todos = 0
        var hechos = 0
        var fuera = 0
        for (c in filtrar(lista, clientes, estado, mensajes, conMensaje)) {
            if (!vistos.add(c.clienteId)) continue
            todos++
            if (hecho(c)) hechos++ else if (fueraDePorEscribir(c)) fuera++
        }
        return CuentaHoy(todos, todos - hechos - fuera, hechos)
    }

    // ─────────────────────────────────────────────────────────────────
    // LA SEMANA DE MENSAJES
    // ─────────────────────────────────────────────────────────────────
    //
    // Siete días: [0] es hace seis días y [6] es hoy, por día del
    // calendario en la zona horaria del teléfono (no «hace 24 horas»: un
    // mensaje de anoche a las 23:50 es de ayer).
    //
    // Dos fuentes, las dos que la app ya guarda:
    //  · La memoria de los mensajes, `iaHistorial:<clave>` (MemoriaIA): los
    //    turnos con quien == "gestor" son lo que se mandó desde la hoja
    //    Mensaje (MensajeCrudo.turnoAlEnviar). La clave la da
    //    MensajeCrudo.claveHistorial, la misma con la que se escribe.
    //  · El avance del Centro de envío, `smsProgreso_<D/M/AAAA>`
    //    (PrefsNativas): su lista `enviados` trae los clientes a los que se
    //    les abrió WhatsApp ese día.

    private fun calendario(ms: Long, zona: TimeZone): Calendar =
        Calendar.getInstance(zona).apply { timeInMillis = ms }

    /** El día del calendario de `ms` (días desde 1970 en esa zona). */
    private fun diaCivil(ms: Long, zona: TimeZone): Long {
        val c = calendario(ms, zona)
        val y = c.get(Calendar.YEAR).toLong()
        val m = c.get(Calendar.MONTH) + 1
        val d = c.get(Calendar.DAY_OF_MONTH)
        // Días desde 1970-01-01 (algoritmo de días civiles).
        val yy = if (m <= 2) y - 1 else y
        val era = (if (yy >= 0) yy else yy - 399) / 400
        val yoe = yy - era * 400
        val mp = (m + 9) % 12
        val doy = (153 * mp + 2) / 5 + d - 1
        val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146097 + doe - 719468
    }

    /** 0..6 si `ms` cae en los últimos siete días (6 = hoy); null si no. */
    fun indiceDelDia(ms: Long, ahoraMs: Long, zona: TimeZone): Int? {
        val atras = diaCivil(ahoraMs, zona) - diaCivil(ms, zona)
        return if (atras in 0..6) (6 - atras).toInt() else null
    }

    /** Los días de la semana con un mensaje del gestor, de lo guardado en iaHistorial:<clave>. */
    fun semanaDeHistorial(guardado: String?, ahoraMs: Long, zona: TimeZone): BooleanArray {
        val dias = BooleanArray(7)
        val turnos = JsonJs.parseONulo(guardado) as? List<*> ?: return dias
        for (t in turnos) {
            val m = t as? Map<*, *> ?: continue
            if (m["quien"] != "gestor") continue
            val f = (m["fecha"] as? Number)?.toDouble() ?: continue
            if (f.isNaN() || f.isInfinite()) continue
            indiceDelDia(f.toLong(), ahoraMs, zona)?.let { dias[it] = true }
        }
        return dias
    }

    /**
     * v498 · Los días de la semana con un escrito del botón verde de WhatsApp
     * (Contacto.DE_WHATSAPP): no dejan texto en la memoria, así que el globo
     * con el día («ayer», «jue») los toma de los intentos. [0] hace seis días … [6] hoy.
     */
    fun semanaDeWhatsApp(intentos: List<Contacto.Intento>, ahoraMs: Long, zona: TimeZone): BooleanArray {
        val dias = BooleanArray(7)
        for (i in intentos) {
            if (i.tipo != Contacto.Tipo.ESCRITO || i.detalle != Contacto.DE_WHATSAPP) continue
            indiceDelDia(i.ms, ahoraMs, zona)?.let { dias[it] = true }
        }
        return dias
    }

    /** `smsProgreso_<D/M/AAAA>` de cada uno de los siete días: [0] hace seis días … [6] hoy. */
    fun clavesCentro(ahoraMs: Long, zona: TimeZone): List<String> = (6 downTo 0).map { atras ->
        val c = calendario(ahoraMs, zona)
        c.add(Calendar.DAY_OF_MONTH, -atras)
        CentroEnvio.PREFIJO_AVANCE + c.get(Calendar.DAY_OF_MONTH) + "/" + (c.get(Calendar.MONTH) + 1) + "/" + c.get(Calendar.YEAR)
    }

    /**
     * clienteId → días, de los avances del Centro de envío. `avances[i]` es
     * el JSON guardado en clavesCentro()[i] (o null). Un JSON roto no cuenta.
     */
    fun semanaDeCentro(avances: List<String?>): Map<String, BooleanArray> {
        val out = HashMap<String, BooleanArray>()
        for ((i, json) in avances.withIndex()) {
            if (i > 6) break
            val o = JsonJs.parseONulo(json) as? Map<*, *> ?: continue
            val enviados = o["enviados"] as? List<*> ?: continue
            for (k in enviados) {
                val id = when (k) {
                    is String -> k
                    is Number -> FichaContrato.texto(k)
                    else -> continue
                }
                out.getOrPut(id) { BooleanArray(7) }[i] = true
            }
        }
        return out
    }

    fun unir(a: BooleanArray?, b: BooleanArray?): BooleanArray {
        val out = BooleanArray(7)
        for (i in 0 until 7) out[i] = (a != null && i < a.size && a[i]) || (b != null && i < b.size && b[i])
        return out
    }

    private val INICIAL_DIA = arrayOf("D", "L", "M", "M", "J", "V", "S")
    private val NOMBRE_DIA = arrayOf("domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado")
    private val DIA_CORTO = arrayOf("dom", "lun", "mar", "mié", "jue", "vie", "sáb")


    private fun diaDeLaSemana(ahoraMs: Long, atras: Int, zona: TimeZone): Int {
        val c = calendario(ahoraMs, zona)
        c.add(Calendar.DAY_OF_MONTH, -atras)
        return c.get(Calendar.DAY_OF_WEEK) - 1
    }

    /** Las iniciales de los siete días, la última es hoy: «M M J V S D L» un lunes. */
    fun guia(ahoraMs: Long, zona: TimeZone): List<String> =
        (6 downTo 0).map { INICIAL_DIA[diaDeLaSemana(ahoraMs, it, zona)] }

    /** Lo que dicen los puntos, con palabras: «Le escribiste: jueves, ayer y hoy». */
    fun textoSemana(dias: BooleanArray, ahoraMs: Long, zona: TimeZone): String {
        val cuales = ArrayList<String>()
        for (i in 0 until 7) {
            if (i >= dias.size || !dias[i]) continue
            cuales.add(when (i) {
                6 -> "hoy"
                5 -> "ayer"
                else -> NOMBRE_DIA[diaDeLaSemana(ahoraMs, 6 - i, zona)]
            })
        }
        if (cuales.isEmpty()) return "Sin mensajes en 7 días"
        val lista = if (cuales.size == 1) cuales[0]
            else cuales.dropLast(1).joinToString(", ") + " y " + cuales.last()
        return "Le escribiste: $lista"
    }

    /**
     * v442 · El día del último mensaje de la semana, para ponerlo junto al
     * globo en el renglón (los siete puntos solos no se entendían): «hoy» ·
     * «ayer» · «jue». null = ninguno en 7 días (el renglón no pinta nada; la
     * frase completa, «Sin mensajes en 7 días», va a TalkBack con textoSemana).
     * Corto a propósito: el número de cliente no se puede recortar.
     */
    fun diaDelUltimoMensaje(dias: BooleanArray, ahoraMs: Long, zona: TimeZone): String? {
        for (i in 6 downTo 0) {
            if (i >= dias.size || !dias[i]) continue
            return when (i) {
                6 -> "hoy"
                5 -> "ayer"
                else -> DIA_CORTO[diaDeLaSemana(ahoraMs, 6 - i, zona)]
            }
        }
        return null
    }

    /** El teléfono del cliente tal como viene (para WhatsApp; lo limpia la puerta). */
    fun telefonoDe(c: Cli): String = texto(c.telefono)

    /**
     * v442 · WhatsApp directo desde el renglón, sin abrir la ficha (como el
     * botón de la Cartera de antes). Pasa por la MISMA puerta que la hoja
     * Mensaje (MensajeCrudo.puertaWhatsApp): sin 10 dígitos no abre, y fuera
     * de 8:00–21:00 (CONDUSEF) avisa y abre solo si se vuelve a tocar el
     * mismo cliente. `yaAvisado` es la clave del cliente al que ya se le
     * avisó. El aviso dice el botón que hay que tocar, no «Enviar».
     */
    fun puertaWhatsApp(c: Cli, ahoraMs: Long, yaAvisado: String?): MensajeCrudo.Puerta =
        puertaWhatsApp(telefonoDe(c), c.clienteId, ahoraMs, yaAvisado)

    /**
     * v443 · La misma puerta para quien no trae un Cli (los renglones de Hoy:
     * la zona y la ruta del banco). `clave` es la del cliente: el aviso de
     * horario vale solo para él.
     */
    fun puertaWhatsApp(telefono: String?, clave: String, ahoraMs: Long, yaAvisado: String?): MensajeCrudo.Puerta {
        val p = MensajeCrudo.puertaWhatsApp(telefono, clave, ahoraMs, yaAvisado)
        if (!p.esHorario) return p
        val h = MensajeCrudo.horaEnMonterrey(ahoraMs)
        return MensajeCrudo.Puerta(null,
            "Son las $h:00. El horario permitido para contactar es de 8:00 a 21:00. Toca WhatsApp otra vez si aun así quieres abrirlo.",
            true)
    }
}