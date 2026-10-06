package mx.controla.convau

import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * OfertaRapida — la oferta de PAX con solo el monto (v450)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo pidió Angel: a los clientes que tienen oferta en PAX les escribe
 * siempre la misma frase y solo cambia el monto; teclearla una y otra vez
 * es lento. Aquí: la frase con el monto, leer el monto de vuelta de una
 * oferta ya escrita, y recordar la de cada cliente 7 días (con su fecha a
 * la vista). PLAN-GALA.md §22.
 *
 * EL MONTO LO TECLEA EL GESTOR (CLAUDE.md §11: la IA nunca calcula ni
 * infiere montos de oferta; los autoriza PAX). Aquí solo se le da formato.
 * Kotlin puro: lo prueba OfertaRapidaTest.
 */
object OfertaRapida {

    const val DIAS = 7
    private const val DIA_MS = 86_400_000L
    private const val MAX_DIGITOS = 9

    private const val ANTES = "Hoy regulariza con "
    private const val DESPUES = " y con eso cubre tu atraso al día de hoy y tu próximo pago semanal también queda cubierto."
    private val LEER = Regex("^\\s*Hoy regulariza con \\$\\s*([0-9][0-9,]*) y con eso cubre tu atraso al día de hoy y tu próximo pago semanal también queda cubierto\\.?\\s*$")

    /** Solo los dígitos, sin ceros al frente y con un tope (un número de teléfono pegado no es un monto). */
    fun digitos(s: String?): String {
        val d = (s ?: "").filter { it in '0'..'9' }.trimStart('0')
        return if (d.length > MAX_DIGITOS) d.substring(0, MAX_DIGITOS) else d
    }

    /** «$1,250». null si no hay monto. */
    fun monto(s: String?): String? {
        val d = digitos(s)
        if (d.isEmpty()) return null
        return "$" + ClientesGala.miles(d.toInt())
    }

    /** La frase de siempre con el monto; null = sin oferta. */
    fun frase(s: String?): String? = monto(s)?.let { ANTES + it + DESPUES }

    /** El monto (dígitos) de una oferta que es la frase de siempre; null si es otro texto o está vacía. */
    fun montoDe(oferta: String?): String? {
        val m = LEER.find(oferta ?: "") ?: return null
        return digitos(m.groupValues[1]).ifEmpty { null }
    }

    // ── La que se recuerda por cliente ──────────────────────────────

    data class Recordada(val monto: String, val ms: Long)

    fun leer(guardado: String?): Map<String, Recordada> {
        val o = JsonJs.parseONulo(guardado) as? Map<*, *> ?: return emptyMap()
        val out = LinkedHashMap<String, Recordada>()
        for ((k, v) in o) {
            val id = k as? String ?: continue
            val m = v as? Map<*, *> ?: continue
            val d = digitos(m["m"] as? String)
            val t = (m["t"] as? Number)?.toLong() ?: continue
            if (d.isNotEmpty() && t > 0) out[id] = Recordada(d, t)
        }
        return out
    }

    /**
     * El texto nuevo: la oferta del cliente anotada (monto vacío = ya no
     * tiene, se borra). Las de más de [DIAS] días se tiran al escribir.
     */
    fun anotar(guardado: String?, clienteId: String, monto: String?, ahoraMs: Long): String {
        val todas = LinkedHashMap(leer(guardado).filter { ahoraMs - it.value.ms < DIAS * DIA_MS })
        if (clienteId.isNotBlank()) {
            val d = digitos(monto)
            if (d.isEmpty()) todas.remove(clienteId) else todas[clienteId] = Recordada(d, ahoraMs)
        }
        val o = LinkedHashMap<String, Any?>()
        for ((id, r) in todas) o[id] = linkedMapOf("m" to r.monto, "t" to r.ms.toDouble())
        return JsonJs.stringify(o)
    }

    /** La oferta del cliente si es de los últimos [DIAS] días (o null). */
    fun vigente(guardado: String?, clienteId: String, ahoraMs: Long): Recordada? {
        val r = leer(guardado)[clienteId] ?: return null
        val edad = ahoraMs - r.ms
        return if (edad in 0 until DIAS * DIA_MS) r else null
    }

    private val DIA = arrayOf("domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado")

    /** «la de hoy», «la de ayer, lunes 5», «la del jueves 1»: de cuándo es, armado a mano (CLAUDE.md §7). */
    fun etiqueta(ms: Long, ahoraMs: Long, zona: TimeZone): String {
        fun dia0(x: Long) = Calendar.getInstance(zona).apply {
            timeInMillis = x
            set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }
        val a = dia0(ms)
        val b = dia0(ahoraMs)
        val dias = Math.round((b.timeInMillis - a.timeInMillis) / DIA_MS.toDouble()).toInt()
        val nombre = DIA[a.get(Calendar.DAY_OF_WEEK) - 1] + " " + a.get(Calendar.DAY_OF_MONTH)
        return when {
            dias <= 0 -> "la de hoy"
            dias == 1 -> "la de ayer, $nombre"
            else -> "la del $nombre"
        }
    }
}
