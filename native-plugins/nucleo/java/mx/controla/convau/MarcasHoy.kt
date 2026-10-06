package mx.controla.convau

import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * MarcasHoy — lo que el gestor ya hizo hoy con cada cliente (v445)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo pidió Angel: abre una ficha, revisa en la PAX si tiene deuda, a veces
 * no le escribe; la app se cierra por descuido y ya no sabe dónde iba. Y en
 * la lista le cuesta ver a quién ya le escribió. PLAN-GALA.md §17.
 *
 * TRES MARCAS POR CLIENTE Y POR DÍA, cada una con su hora:
 *  · VISTA     — abrió su ficha.
 *  · ESCRITO   — le mandó un mensaje (la hoja Mensaje o el Centro de envío).
 *  · WHATSAPP  — abrió su conversación con el botón verde. La app sabe que
 *                la abrió, no qué mandó: por eso tiene nombre propio.
 * Mandan en ese orden al revés: un escrito tapa a un WhatsApp y los dos a
 * una vista. Solo Escrito cuenta como «hecho» (el renglón se apaga y sale de
 * «Por escribir»); la vista y WhatsApp no (v452: abrir WhatsApp no es
 * mandar, y el número puede ni tener WhatsApp).
 *
 * DÓNDE IBAS: el último lugar desde el que abrió una ficha (o un WhatsApp)
 * en una lista de Clientes: la lista, sus filtros y el cliente. Con eso la
 * pantalla reabre la misma lista, bajada hasta ahí, y propone el siguiente
 * de esa lista que no tiene ninguna marca hoy.
 *
 * Todo se guarda en el teléfono, por gestor y por día (GalaEstado guarda los
 * textos que salen de aquí). Kotlin PURO (CLAUDE.md §1): sin Android. Lo
 * prueba MarcasHoyTest.
 */
object MarcasHoy {

    enum class Tipo(val clave: String) { VISTA("v"), ESCRITO("e"), WHATSAPP("w") }

    /** Las horas (ms) de cada marca de un cliente hoy; null = no la tiene. */
    data class Marca(val vista: Long? = null, val escrito: Long? = null, val whatsapp: Long? = null)

    /** La marca que manda y su hora (null si no se sabe la hora: un envío del Centro de antes). */
    data class Estado(val tipo: Tipo?, val ms: Long?) {
        /**
         * Solo Escrito: el renglón se apaga y sale de «Por escribir».
         * v452: WhatsApp ya no cuenta. Abrir su conversación no es mandarle
         * nada (Angel abrió una con un número sin WhatsApp y quedó como
         * escrito); se queda como aviso, igual que la vista.
         */
        val hecho: Boolean get() = tipo == Tipo.ESCRITO
    }

    val NADA = Estado(null, null)

    /** La clave del día (D/M/AAAA, sin ceros) en la zona dada. */
    fun dia(ahoraMs: Long, zona: TimeZone): String {
        val c = Calendar.getInstance(zona).apply { timeInMillis = ahoraMs }
        return "" + c.get(Calendar.DAY_OF_MONTH) + "/" + (c.get(Calendar.MONTH) + 1) + "/" + c.get(Calendar.YEAR)
    }

    // ── Guardar y leer ───────────────────────────────────────────────

    /** clienteId → Marca, del texto guardado. Un texto roto da un mapa vacío. */
    fun leer(guardado: String?): Map<String, Marca> {
        val o = JsonJs.parseONulo(guardado) as? Map<*, *> ?: return emptyMap()
        val out = LinkedHashMap<String, Marca>()
        for ((k, v) in o) {
            val id = k as? String ?: continue
            val m = v as? Map<*, *> ?: continue
            out[id] = Marca(ms(m["v"]), ms(m["e"]), ms(m["w"]))
        }
        return out
    }

    /** El texto nuevo con la marca anotada (la hora más nueva gana). */
    fun anotar(guardado: String?, clienteId: String, tipo: Tipo, ahoraMs: Long): String {
        val todas = LinkedHashMap(leer(guardado))
        if (clienteId.isNotBlank()) {
            val m = todas[clienteId] ?: Marca()
            todas[clienteId] = when (tipo) {
                Tipo.VISTA -> m.copy(vista = maxOf(m.vista ?: 0L, ahoraMs))
                Tipo.ESCRITO -> m.copy(escrito = maxOf(m.escrito ?: 0L, ahoraMs))
                Tipo.WHATSAPP -> m.copy(whatsapp = maxOf(m.whatsapp ?: 0L, ahoraMs))
            }
        }
        val o = LinkedHashMap<String, Any?>()
        for ((id, m) in todas) {
            val c = LinkedHashMap<String, Any?>()
            m.vista?.let { c["v"] = it.toDouble() }
            m.escrito?.let { c["e"] = it.toDouble() }
            m.whatsapp?.let { c["w"] = it.toDouble() }
            o[id] = c
        }
        return JsonJs.stringify(o)
    }

    private fun ms(v: Any?): Long? {
        val d = (v as? Number)?.toDouble() ?: return null
        if (d.isNaN() || d.isInfinite() || d <= 0.0) return null
        return d.toLong()
    }

    // ── Qué manda ────────────────────────────────────────────────────

    /**
     * La marca que manda para un cliente. `envioMemoria` es la hora del
     * último mensaje de hoy en la memoria de mensajes (o null); `centroHoy`
     * dice si el Centro de envío lo tiene como enviado hoy (sin hora).
     */
    fun estado(m: Marca?, envioMemoria: Long?, centroHoy: Boolean): Estado {
        val escrito = listOfNotNull(m?.escrito, envioMemoria).maxOrNull()
        return when {
            escrito != null -> Estado(Tipo.ESCRITO, escrito)
            centroHoy -> Estado(Tipo.ESCRITO, null)
            m?.whatsapp != null -> Estado(Tipo.WHATSAPP, m.whatsapp)
            m?.vista != null -> Estado(Tipo.VISTA, m.vista)
            else -> NADA
        }
    }

    /** La hora como la lee el gestor: «9:58», «10:42». Armada a mano (CLAUDE.md §7). */
    fun hora(ms: Long, zona: TimeZone): String {
        val c = Calendar.getInstance(zona).apply { timeInMillis = ms }
        val m = c.get(Calendar.MINUTE)
        return "" + c.get(Calendar.HOUR_OF_DAY) + ":" + (if (m < 10) "0$m" else "$m")
    }

    /** Lo que dice el renglón: «Escrito 10:42», «WhatsApp 10:05», «Vista 10:47». null = nada que decir. */
    fun texto(e: Estado, zona: TimeZone): String? {
        val t = e.tipo ?: return null
        val nombre = when (t) {
            Tipo.ESCRITO -> "Escrito"
            Tipo.WHATSAPP -> "WhatsApp"
            Tipo.VISTA -> "Vista"
        }
        return if (e.ms == null) nombre else nombre + " " + hora(e.ms, zona)
    }

    /** La frase de la tarjeta «Donde ibas»: «Viste su ficha 10:47 · sin mensaje». Nunca vacía. */
    fun fraseDondeIbas(e: Estado, zona: TimeZone): String {
        val h = e.ms?.let { " " + hora(it, zona) } ?: ""
        return when (e.tipo) {
            Tipo.ESCRITO -> "Le escribiste$h"
            Tipo.WHATSAPP -> "Abriste su WhatsApp$h"
            Tipo.VISTA -> "Viste su ficha$h · sin mensaje"
            null -> "Aquí ibas"
        }
    }

    // ── La memoria de mensajes ───────────────────────────────────────

    /** La hora del último mensaje del gestor HOY en `iaHistorial:<clave>` (o null). */
    fun ultimoEnvioHoy(guardado: String?, ahoraMs: Long, zona: TimeZone): Long? {
        val turnos = JsonJs.parseONulo(guardado) as? List<*> ?: return null
        val hoy = dia(ahoraMs, zona)
        var mejor: Long? = null
        for (t in turnos) {
            val m = t as? Map<*, *> ?: continue
            if (m["quien"] != "gestor") continue
            val f = ms(m["fecha"]) ?: continue
            if (dia(f, zona) != hoy) continue
            if (mejor == null || f > mejor) mejor = f
        }
        return mejor
    }

    // ── Dónde ibas ───────────────────────────────────────────────────

    /** Desde qué lista se abrió la última ficha: lo necesario para reabrirla igual. */
    data class Lugar(
        val lista: ClientesGala.Lista,
        val zonaKey: String?,
        val zonaTitulo: String?,
        val estadoFiltro: String,
        val mensajes: ClientesGala.Mensajes,
        val hoy: ClientesGala.Hoy,
        val clienteId: String,
        val ms: Long,
    )

    fun guardarLugar(l: Lugar): String = JsonJs.stringify(linkedMapOf<String, Any?>(
        "lista" to l.lista.name, "zonaKey" to l.zonaKey, "zonaTitulo" to l.zonaTitulo,
        "estado" to l.estadoFiltro, "mensajes" to l.mensajes.name, "hoy" to l.hoy.name,
        "cliente" to l.clienteId, "ms" to l.ms.toDouble(),
    ))

    /** El lugar guardado, solo si es de HOY y está completo. */
    fun leerLugar(guardado: String?, ahoraMs: Long, zona: TimeZone): Lugar? {
        val o = JsonJs.parseONulo(guardado) as? Map<*, *> ?: return null
        val ms = ms(o["ms"]) ?: return null
        if (dia(ms, zona) != dia(ahoraMs, zona)) return null
        val cliente = o["cliente"] as? String ?: return null
        if (cliente.isBlank()) return null
        val lista = ClientesGala.Lista.values().firstOrNull { it.name == o["lista"] } ?: return null
        return Lugar(
            lista = lista,
            zonaKey = o["zonaKey"] as? String,
            zonaTitulo = o["zonaTitulo"] as? String,
            estadoFiltro = o["estado"] as? String ?: "",
            mensajes = ClientesGala.Mensajes.values().firstOrNull { it.name == o["mensajes"] } ?: ClientesGala.Mensajes.TODOS,
            hoy = ClientesGala.Hoy.values().firstOrNull { it.name == o["hoy"] } ?: ClientesGala.Hoy.TODOS,
            clienteId = cliente,
            ms = ms,
        )
    }

    /**
     * El siguiente renglón de la lista después de `clienteId` que no tiene
     * ninguna marca hoy (ni vista). Si el cliente ya no está en la lista, el
     * primero sin marca desde arriba. null si no queda nadie.
     */
    fun siguiente(items: List<ClientesGala.Item>, clienteId: String, estado: (ClientesGala.Cli) -> Estado): ClientesGala.Cli? {
        val filas = items.filterIsInstance<ClientesGala.Item.Renglon>().map { it.cli }
        val i = filas.indexOfFirst { it.clienteId == clienteId }
        val desde = if (i < 0) 0 else i + 1
        for (j in desde until filas.size) {
            val c = filas[j]
            if (c.clienteId != clienteId && estado(c).tipo == null) return c
        }
        return null
    }

    /** La posición del renglón de `clienteId` en `items` (para bajar la lista hasta ahí), o -1. */
    fun posicion(items: List<ClientesGala.Item>, clienteId: String): Int =
        items.indexOfFirst { it is ClientesGala.Item.Renglon && it.cli.clienteId == clienteId }

    /**
     * Cuántos «hechos» hay en cada grupo: posición de la cabecera en `items` →
     * (hechos, renglones). Para «4 de 15 escritos» sin gastar alto.
     */
    fun hechosPorGrupo(items: List<ClientesGala.Item>, hecho: (ClientesGala.Cli) -> Boolean): Map<Int, Pair<Int, Int>> {
        val out = LinkedHashMap<Int, Pair<Int, Int>>()
        var cab = -1
        var h = 0
        var n = 0
        fun cerrar() { if (cab >= 0) out[cab] = h to n }
        for ((i, it) in items.withIndex()) {
            when (it) {
                is ClientesGala.Item.Grupo -> { cerrar(); cab = i; h = 0; n = 0 }
                is ClientesGala.Item.Renglon -> { n++; if (hecho(it.cli)) h++ }
            }
        }
        cerrar()
        return out
    }

    /** «4 de 15 escritos»; null si ninguno (la cabecera se queda como estaba). */
    fun cuentaGrupo(hechos: Int, total: Int): String? =
        if (hechos <= 0) null else ClientesGala.miles(hechos) + " de " + ClientesGala.miles(total) + " escritos"
}
