package mx.controla.convau

import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * Contacto — los intentos de contacto de cada cliente y cuándo se le
 * puede volver a escribir (v455)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo pidió Angel: la app no es para cobrar, es su directorio y su control
 * de contacto. Hoy y la ficha dicen a quién ya contactó y a quién puede
 * contactar sin que se sienta hostigado. PLAN-GALA.md §27.
 *
 * QUÉ SE GUARDA, por gestor, 30 días (GalaEstado guarda el texto):
 *  · ESCRITO  — le mandó un mensaje (la hoja Mensaje o el Centro de envío).
 *               Es lo único que cuenta como «contactado». v498: también el
 *               botón verde de WhatsApp (Gala.WHATSAPP_ES_ESCRITO), con el
 *               detalle DE_WHATSAPP: Angel escribe él mismo el mensaje.
 *  · WHATSAPP — abrió su conversación con el botón verde (puede que el
 *               número ni tenga WhatsApp).
 *  · VISTA    — abrió su ficha.
 *  · RECADO   — le mandó un recado a una de sus referencias para que lo
 *               busque (lleva el nombre de la referencia).
 *
 * LA REGLA DE LOS 3 DÍAS: el cliente descansa DIAS_DESCANSO días desde su
 * último ESCRITO, WHATSAPP o RECADO y vuelve a «Ya puedes contactar» al
 * siguiente (escrito el lunes 5 → el jueves 8). La VISTA no lo pone a
 * descansar: abrir la ficha para consultar es lo que más hace; solo lo saca
 * de los pendientes de ese día. La app no sabe si el cliente contestó: el
 * descanso cuenta desde el último intento.
 *
 * Kotlin PURO (CLAUDE.md §1): sin Android. Lo prueba ContactoTest.
 */
object Contacto {

    enum class Tipo(val clave: String) { ESCRITO("e"), WHATSAPP("w"), VISTA("v"), RECADO("r") }

    /** Un intento: qué fue, cuándo y, en un recado, a quién. */
    data class Intento(val tipo: Tipo, val ms: Long, val detalle: String = "")

    /** Días que se guardan: los mismos que la memoria de mensajes (MensajeCrudo). */
    const val DIAS_HISTORIAL = 30

    /** Días de descanso después de un intento (escrito, WhatsApp, recado). */
    const val DIAS_DESCANSO = 3

    /** Tope de intentos por cliente: los más viejos se van primero. */
    const val TOPE_POR_CLIENTE = 60

    private const val DIA_MS = 24L * 60 * 60 * 1000

    // ── Guardar y leer ───────────────────────────────────────────────

    /** clienteId → intentos (del más viejo al más nuevo). Un texto roto da un mapa vacío. */
    fun leer(guardado: String?): Map<String, List<Intento>> {
        val o = JsonJs.parseONulo(guardado) as? Map<*, *> ?: return emptyMap()
        val out = LinkedHashMap<String, List<Intento>>()
        for ((k, v) in o) {
            val id = k as? String ?: continue
            val l = v as? List<*> ?: continue
            val intentos = ArrayList<Intento>(l.size)
            for (x in l) {
                val par = x as? List<*> ?: continue
                val tipo = Tipo.values().firstOrNull { it.clave == par.getOrNull(0) } ?: continue
                val ms = (par.getOrNull(1) as? Number)?.toDouble() ?: continue
                if (ms.isNaN() || ms <= 0.0) continue
                intentos.add(Intento(tipo, ms.toLong(), par.getOrNull(2) as? String ?: ""))
            }
            if (intentos.isNotEmpty()) out[id] = intentos.sortedBy { it.ms }
        }
        return out
    }

    /**
     * El texto nuevo con el intento anotado. Se van los de más de
     * DIAS_HISTORIAL días (de todos los clientes) y, por cliente, los que
     * pasen de TOPE_POR_CLIENTE. Dos intentos iguales en el mismo minuto
     * cuentan como uno.
     */
    fun anotar(guardado: String?, clienteId: String, tipo: Tipo, ahoraMs: Long, detalle: String = ""): String {
        val todos = LinkedHashMap(leer(guardado))
        if (clienteId.isNotBlank()) {
            val antes = todos[clienteId] ?: emptyList()
            val repetido = antes.any { it.tipo == tipo && it.detalle == detalle && Math.abs(it.ms - ahoraMs) < 60_000L }
            if (!repetido) todos[clienteId] = antes + Intento(tipo, ahoraMs, detalle)
        }
        val limite = ahoraMs - DIAS_HISTORIAL * DIA_MS
        val o = LinkedHashMap<String, Any?>()
        for ((id, l) in todos) {
            val vivos = l.filter { it.ms >= limite }.sortedBy { it.ms }.takeLast(TOPE_POR_CLIENTE)
            if (vivos.isEmpty()) continue
            o[id] = vivos.map { i ->
                if (i.detalle.isEmpty()) listOf(i.tipo.clave, i.ms.toDouble())
                else listOf(i.tipo.clave, i.ms.toDouble(), i.detalle)
            }
        }
        return JsonJs.stringify(o)
    }

    /**
     * Los intentos de un cliente con los mensajes que ya guardaba la memoria
     * de mensajes (`iaHistorial`, las horas de sus mensajes): así la ficha y
     * Hoy saben de los escritos de antes de la v455. Un escrito de la memoria
     * a menos de 2 minutos de uno guardado es el mismo.
     */
    fun unir(guardados: List<Intento>, escritosMemoria: List<Long>): List<Intento> {
        val out = ArrayList(guardados)
        for (ms in escritosMemoria) {
            if (out.none { it.tipo == Tipo.ESCRITO && Math.abs(it.ms - ms) < 120_000L }) out.add(Intento(Tipo.ESCRITO, ms))
        }
        return out.sortedBy { it.ms }
    }

    /** Las horas de los mensajes del gestor en `iaHistorial:<clave>` (la memoria de mensajes). */
    fun escritosDeMemoria(guardado: String?): List<Long> {
        val turnos = JsonJs.parseONulo(guardado) as? List<*> ?: return emptyList()
        val out = ArrayList<Long>()
        for (t in turnos) {
            val m = t as? Map<*, *> ?: continue
            if (m["quien"] != "gestor") continue
            val f = (m["fecha"] as? Number)?.toDouble() ?: continue
            if (f.isNaN() || f <= 0.0) continue
            out.add(f.toLong())
        }
        return out
    }

    /** El detalle de un escrito del Centro de envío de antes de la v455: se sabe el día, no la hora. */
    const val DEL_CENTRO = "centro"

    /**
     * v498 · El detalle de un escrito con el botón verde de WhatsApp: el
     * gestor escribió él mismo en WhatsApp; la app sabe la hora, no el texto.
     */
    const val DE_WHATSAPP = "whatsapp"

    /**
     * Suma los días en que el Centro de envío le mandó mensaje (sin hora) a
     * los que no tienen ya un escrito ese día. `dias` son inicios de día.
     */
    fun unirCentro(intentos: List<Intento>, dias: List<Long>, zona: TimeZone): List<Intento> {
        val out = ArrayList(intentos)
        for (d in dias) {
            if (out.none { it.tipo == Tipo.ESCRITO && inicioDelDia(it.ms, zona) == inicioDelDia(d, zona) }) {
                out.add(Intento(Tipo.ESCRITO, inicioDelDia(d, zona) + 60_000L, DEL_CENTRO))
            }
        }
        return out.sortedBy { it.ms }
    }

    // ── Días ─────────────────────────────────────────────────────────

    private fun cal(ms: Long, zona: TimeZone): Calendar = Calendar.getInstance(zona).apply { timeInMillis = ms }

    /** El inicio del día de `ms` en la zona. */
    fun inicioDelDia(ms: Long, zona: TimeZone): Long = cal(ms, zona).apply {
        set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    private fun mismoDia(a: Long, b: Long, zona: TimeZone): Boolean = inicioDelDia(a, zona) == inicioDelDia(b, zona)

    /** ¿Este intento pone al cliente a descansar? Todos menos la vista. */
    fun descansa(i: Intento): Boolean = i.tipo != Tipo.VISTA

    /** El último intento que lo pone a descansar (null si nunca). */
    fun ultimoDescanso(intentos: List<Intento>): Intento? = intentos.filter { descansa(it) }.maxByOrNull { it.ms }

    /** Desde cuándo se le puede volver a escribir: el inicio del día, DIAS_DESCANSO días después. */
    fun puedeDesde(ultimoMs: Long, zona: TimeZone): Long = cal(inicioDelDia(ultimoMs, zona), zona).apply {
        add(Calendar.DAY_OF_MONTH, DIAS_DESCANSO)
    }.timeInMillis

    /** ¿Ya descansó? Sin intentos, sí. */
    fun puedeContactar(intentos: List<Intento>, ahoraMs: Long, zona: TimeZone): Boolean {
        val u = ultimoDescanso(intentos) ?: return true
        return ahoraMs >= puedeDesde(u.ms, zona)
    }

    /** Los intentos de hoy. */
    fun deHoy(intentos: List<Intento>, ahoraMs: Long, zona: TimeZone): List<Intento> =
        intentos.filter { mismoDia(it.ms, ahoraMs, zona) }

    /** ¿Le escribió hoy? Es lo único que cuenta como contactado. */
    fun contactadoHoy(intentos: List<Intento>, ahoraMs: Long, zona: TimeZone): Boolean =
        deHoy(intentos, ahoraMs, zona).any { it.tipo == Tipo.ESCRITO }

    /** ¿Lo revisó hoy de cualquier forma? Sale de los pendientes del día. */
    fun revisadoHoy(intentos: List<Intento>, ahoraMs: Long, zona: TimeZone): Boolean =
        deHoy(intentos, ahoraMs, zona).isNotEmpty()

    // ── Lo que se lee ────────────────────────────────────────────────

    private val DIAS = listOf("domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado")
    private val DIAS_CORTOS = listOf("dom", "lun", "mar", "mié", "jue", "vie", "sáb")

    /** «9:58», «17:15». Armada a mano (CLAUDE.md §7). */
    fun hora(ms: Long, zona: TimeZone): String = MarcasHoy.hora(ms, zona)

    /** «hoy», «ayer», «lunes 5» (esta semana y la pasada), y si no «5/10». Nunca vacío. */
    fun dia(ms: Long, ahoraMs: Long, zona: TimeZone): String {
        val dias = ((inicioDelDia(ahoraMs, zona) - inicioDelDia(ms, zona)) / DIA_MS).toInt()
        val c = cal(ms, zona)
        return when {
            dias == 0 -> "hoy"
            dias == 1 -> "ayer"
            dias in 2..13 || dias < 0 -> DIAS[c.get(Calendar.DAY_OF_WEEK) - 1] + " " + c.get(Calendar.DAY_OF_MONTH)
            else -> "" + c.get(Calendar.DAY_OF_MONTH) + "/" + (c.get(Calendar.MONTH) + 1)
        }
    }

    /** «lun 5»: la columna de la fecha en el historial. */
    fun diaCorto(ms: Long, zona: TimeZone): String {
        val c = cal(ms, zona)
        return DIAS_CORTOS[c.get(Calendar.DAY_OF_WEEK) - 1] + " " + c.get(Calendar.DAY_OF_MONTH)
    }

    /**
     * Lo que dice la ficha de cuándo escribirle: «Ya puedes escribirle»,
     * «Puedes volver a escribirle el jueves 8» o «Puedes volver a escribirle
     * mañana». Nunca vacío.
     */
    fun cuandoEscribir(intentos: List<Intento>, ahoraMs: Long, zona: TimeZone): String {
        val u = ultimoDescanso(intentos) ?: return "Ya puedes escribirle"
        val desde = puedeDesde(u.ms, zona)
        if (ahoraMs >= desde) return "Ya puedes escribirle"
        val dias = ((desde - inicioDelDia(ahoraMs, zona)) / DIA_MS).toInt()
        if (dias == 1) return "Puedes volver a escribirle mañana"
        val c = cal(desde, zona)
        return "Puedes volver a escribirle el " + DIAS[c.get(Calendar.DAY_OF_WEEK) - 1] + " " + c.get(Calendar.DAY_OF_MONTH)
    }

    /** Lo que dice Hoy de cuándo fue el último intento: «Sin intentos», «Último intento: miércoles 30 (hace 6 días)». */
    fun ultimoIntentoTexto(intentos: List<Intento>, ahoraMs: Long, zona: TimeZone): String {
        val u = ultimoDescanso(intentos) ?: return "Sin intentos"
        val dias = ((inicioDelDia(ahoraMs, zona) - inicioDelDia(u.ms, zona)) / DIA_MS).toInt()
        val c = cal(u.ms, zona)
        val nombre = DIAS[c.get(Calendar.DAY_OF_WEEK) - 1] + " " + c.get(Calendar.DAY_OF_MONTH)
        return when {
            dias <= 0 -> "Último intento: hoy"
            dias == 1 -> "Último intento: ayer"
            else -> "Último intento: $nombre (hace $dias días)"
        }
    }

    /** Un renglón del historial: «lun 5» · «Escrito 10:42». */
    data class Renglon(val dia: String, val texto: String, val tipo: Tipo)

    /** El texto de un intento en el historial. Nunca vacío. */
    fun textoIntento(i: Intento, zona: TimeZone): String {
        val h = hora(i.ms, zona)
        return when (i.tipo) {
            Tipo.ESCRITO -> when (i.detalle) {
                DEL_CENTRO -> "Escrito desde el Centro de envío"
                DE_WHATSAPP -> "Escrito en WhatsApp $h"
                else -> "Escrito $h"
            }
            Tipo.WHATSAPP -> "WhatsApp $h · sin mensaje"
            Tipo.VISTA -> "Vista $h"
            Tipo.RECADO -> if (i.detalle.isBlank()) "Recado a su referencia $h" else "Recado a su referencia · ${i.detalle}"
        }
    }

    /**
     * El historial de la ficha, del más nuevo al más viejo: un renglón por
     * intento. Un WhatsApp con un escrito el mismo día no sale (lo tapa el
     * escrito), y de las vistas solo la última del día.
     */
    fun historial(intentos: List<Intento>, zona: TimeZone): List<Renglon> {
        val out = ArrayList<Renglon>()
        val porDia = intentos.groupBy { inicioDelDia(it.ms, zona) }.toSortedMap(compareByDescending { it })
        for ((_, delDia) in porDia) {
            val conEscrito = delDia.any { it.tipo == Tipo.ESCRITO }
            val ultimaVista = delDia.filter { it.tipo == Tipo.VISTA }.maxByOrNull { it.ms }
            val quedan = delDia.filter {
                when (it.tipo) {
                    Tipo.WHATSAPP -> !conEscrito
                    Tipo.VISTA -> it === ultimaVista && delDia.size == delDia.count { x -> x.tipo == Tipo.VISTA }
                    else -> true
                }
            }.sortedByDescending { it.ms }
            for (i in quedan) out.add(Renglon(diaCorto(i.ms, zona), textoIntento(i, zona), i.tipo))
        }
        return out
    }

    /** «Este mes: 3 mensajes · 1 recado» (el mes de calendario). null si no hubo ninguno. */
    fun esteMes(intentos: List<Intento>, ahoraMs: Long, zona: TimeZone): String? {
        val hoy = cal(ahoraMs, zona)
        val delMes = intentos.filter {
            val c = cal(it.ms, zona)
            c.get(Calendar.YEAR) == hoy.get(Calendar.YEAR) && c.get(Calendar.MONTH) == hoy.get(Calendar.MONTH)
        }
        val m = delMes.count { it.tipo == Tipo.ESCRITO }
        val r = delMes.count { it.tipo == Tipo.RECADO }
        if (m == 0 && r == 0) return null
        val partes = ArrayList<String>(2)
        if (m > 0) partes.add(if (m == 1) "1 mensaje" else "$m mensajes")
        if (r > 0) partes.add(if (r == 1) "1 recado" else "$r recados")
        return "Este mes: " + partes.joinToString(" · ")
    }
}
