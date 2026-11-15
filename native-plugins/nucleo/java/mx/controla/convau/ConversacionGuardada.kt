package mx.controla.convau

import mx.controla.convau.ConversacionWhatsApp.Mensaje
import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * ConversacionGuardada — la conversación de un cliente, guardada (v524, Gala.LECTOR_WHATSAPP)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Paso 2 del lector de WhatsApp (PLAN-GALA §58): lo que LectorWhatsApp lee se junta con
 * lo guardado en `conversaciones/<cliente>` (aparte de la cartera: no baja con ella).
 * Puro, con JUnit (ConversacionGuardadaTest).
 *
 * JUNTAR SIN DUPLICAR (Angel: «¿no duplicaría la información si abro una y otra vez el
 * chat?»): lo que se ve se empata como secuencia con lo guardado —no mensaje por mensaje—,
 * así dos «Ok» seguidos del mismo minuto siguen siendo dos. Un editado reemplaza su texto,
 * un borrado se marca, y una fecha que antes no se supo se completa. Si no hay nada nuevo,
 * `juntar` devuelve null y no se escribe nada.
 *
 * CUÁNTO: los últimos MAX_MENSAJES, y nada con fecha de hace más de MAX_DIAS.
 */
object ConversacionGuardada {

    const val NODO = "conversaciones"
    const val MAX_MENSAJES = 100
    const val MAX_DIAS = 90
    /** Cuántos van al servidor de mensajes para la IA (los más recientes). */
    const val PARA_LA_IA = 20

    private fun norm(t: String) = ConversacionWhatsApp.normal(t)

    private fun fechasCompatibles(a: String, b: String) = a.isEmpty() || b.isEmpty() || a == b

    /** El mismo mensaje, con el mismo texto (para anclar). */
    private fun igual(a: Mensaje, b: Mensaje): Boolean =
        a.deCliente == b.deCliente && a.hora == b.hora && a.tipo == b.tipo && fechasCompatibles(a.fecha, b.fecha) &&
            (norm(a.texto) == norm(b.texto) || (a.borrado && b.borrado))

    /** El mismo mensaje, aunque se haya editado o borrado desde entonces (para seguir la secuencia). */
    private fun mismo(guardado: Mensaje, visto: Mensaje): Boolean =
        guardado.deCliente == visto.deCliente && guardado.hora == visto.hora && guardado.tipo == visto.tipo &&
            fechasCompatibles(guardado.fecha, visto.fecha) &&
            (norm(guardado.texto) == norm(visto.texto) || visto.editado || visto.borrado || guardado.borrado)

    /** ¿Aquí puede empezar el empate? El mismo mensaje con su texto, o el editado o borrado de ese. */
    private fun ancla(g: Mensaje, v: Mensaje): Boolean = igual(g, v) || ((v.editado || v.borrado) && mismo(g, v))

    /** Lo guardado con lo que se volvió a ver: el texto nuevo si se editó, borrado si se borró, la fecha si faltaba. */
    private fun unir(g: Mensaje, v: Mensaje): Mensaje = g.copy(
        texto = if (v.borrado || g.borrado) "" else if (v.editado) v.texto else g.texto,
        fecha = g.fecha.ifEmpty { v.fecha },
        editado = g.editado || v.editado,
        borrado = g.borrado || v.borrado,
    )

    /** El orden de un mensaje con fecha («2026-09-01 13:53»), o null sin fecha. */
    private fun orden(m: Mensaje): String? = if (m.fecha.isEmpty()) null else m.fecha + " " + m.hora

    /** ¿Cuántos de `vistos` desde `j` siguen la secuencia de `guardados` desde `i`? null si alguno no. */
    private fun empate(guardados: List<Mensaje>, i: Int, vistos: List<Mensaje>, j: Int): Int? {
        var k = 0
        while (i + k < guardados.size && j + k < vistos.size) {
            if (!mismo(guardados[i + k], vistos[j + k])) return null
            k++
        }
        return k
    }

    /**
     * Lo guardado más lo que se vio, en orden, sin repetir; null si no cambió nada.
     * `hoy` (AAAA-MM-DD) para quitar lo de hace más de MAX_DIAS.
     */
    fun juntar(guardados: List<Mensaje>, vistos: List<Mensaje>, hoy: String): List<Mensaje>? {
        if (vistos.isEmpty()) return null
        val out: List<Mensaje>
        // 1) Lo visto empieza dentro de lo guardado (lo de siempre: abrió el chat y ve lo último).
        var mejor: Pair<Int, Int>? = null
        for (i in guardados.indices) {
            if (!ancla(guardados[i], vistos[0])) continue
            val k = empate(guardados, i, vistos, 0) ?: continue
            if (mejor == null || k >= mejor.second) mejor = i to k
        }
        // 2) Lo visto empieza antes y alcanza el principio de lo guardado (subió en el chat).
        var antes: Pair<Int, Int>? = null
        if (mejor == null && guardados.isNotEmpty()) {
            for (j in vistos.indices) {
                if (!ancla(guardados[0], vistos[j])) continue
                val k = empate(guardados, 0, vistos, j) ?: continue
                antes = j to k
                break
            }
        }
        out = when {
            mejor != null -> {
                val (i, k) = mejor
                guardados.subList(0, i) + (0 until k).map { unir(guardados[i + it], vistos[it]) } +
                    guardados.subList(i + k, guardados.size) + vistos.subList(k, vistos.size)
            }
            antes != null -> {
                val (j, k) = antes
                vistos.subList(0, j) + (0 until k).map { unir(guardados[it], vistos[j + it]) } +
                    guardados.subList(k, guardados.size) + vistos.subList(j + k, vistos.size)
            }
            guardados.isEmpty() -> vistos
            else -> {
                // Sin empate: por fecha, si se sabe; si no, al final lo que no esté ya.
                val ultimoG = orden(guardados.last())
                val primeroG = orden(guardados.first())
                val primeroV = orden(vistos.first())
                val ultimoV = orden(vistos.last())
                when {
                    ultimoG != null && primeroV != null && primeroV >= ultimoG -> guardados + vistos
                    primeroG != null && ultimoV != null && ultimoV <= primeroG -> vistos + guardados
                    else -> guardados + vistos.filter { v -> guardados.none { igual(it, v) } }
                }
            }
        }
        val recortado = podar(out, hoy)
        return if (recortado == guardados) null else recortado
    }

    /** Sin lo de hace más de MAX_DIAS (con fecha) y solo los últimos MAX_MENSAJES. */
    fun podar(lista: List<Mensaje>, hoy: String): List<Mensaje> {
        val limite = haceDias(hoy, MAX_DIAS)
        val vivos = if (limite == null) lista else lista.filter { it.fecha.isEmpty() || it.fecha >= limite }
        return vivos.takeLast(MAX_MENSAJES)
    }

    private fun haceDias(hoy: String, dias: Int): String? {
        val m = Regex("""^(\d{4})-(\d{2})-(\d{2})$""").find(hoy) ?: return null
        val c = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
            clear(); set(m.groupValues[1].toInt(), m.groupValues[2].toInt() - 1, m.groupValues[3].toInt(), 12, 0, 0)
            add(Calendar.DAY_OF_MONTH, -dias)
        }
        return "%04d-%02d-%02d".format(c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
    }

    // ── En Firebase ─────────────────────────────────────────────────
    // conversaciones/<cliente> = { v: 1, ms: <cuándo se escribió>, m: [ {c, t, h, f, e, b, tp} ] }
    //   c: true si lo escribió el cliente · t: texto · h: HH:MM · f: AAAA-MM-DD o "" ·
    //   e: editado · b: borrado · tp: el tipo si no es texto (audio, foto…). Lo falso o vacío no se escribe.

    fun aMapa(m: Mensaje): Map<String, Any?> = LinkedHashMap<String, Any?>().apply {
        put("c", m.deCliente)
        if (m.texto.isNotEmpty()) put("t", m.texto)
        put("h", m.hora)
        if (m.fecha.isNotEmpty()) put("f", m.fecha)
        if (m.editado) put("e", true)
        if (m.borrado) put("b", true)
        if (m.tipo != ConversacionWhatsApp.TEXTO) put("tp", m.tipo)
    }

    fun aNodo(lista: List<Mensaje>, ms: Long): Map<String, Any?> =
        linkedMapOf("v" to 1L, "ms" to ms, "m" to lista.map { aMapa(it) })

    /** Lo de Firebase (o lo que llegó del servidor), tolerante: una lista o un mapa de índices; lo roto se salta. */
    fun deNodo(v: Any?): List<Mensaje> {
        val m = (v as? Map<*, *>)?.get("m") ?: return emptyList()
        val filas: List<Any?> = when (m) {
            is List<*> -> m
            is Map<*, *> -> m.entries.sortedBy { (it.key as? String)?.toIntOrNull() ?: Int.MAX_VALUE }.map { it.value }
            else -> return emptyList()
        }
        return filas.mapNotNull { f ->
            val x = f as? Map<*, *> ?: return@mapNotNull null
            val h = x["h"] as? String ?: return@mapNotNull null
            if (!Regex("""^\d{2}:\d{2}$""").matches(h)) return@mapNotNull null
            Mensaje(
                deCliente = x["c"] == true,
                texto = ConversacionWhatsApp.recortar((x["t"] as? String).orEmpty()),
                hora = h,
                fecha = (x["f"] as? String)?.takeIf { Regex("""^\d{4}-\d{2}-\d{2}$""").matches(it) }.orEmpty(),
                editado = x["e"] == true,
                borrado = x["b"] == true,
                tipo = (x["tp"] as? String)?.takeIf { it.isNotBlank() } ?: ConversacionWhatsApp.TEXTO,
            )
        }
    }

    /** Lo que va al servidor de mensajes en el crudo (`conversacion`): los PARA_LA_IA más recientes. */
    fun paraElServidor(lista: List<Mensaje>): Map<String, Any?>? =
        if (lista.isEmpty()) null else linkedMapOf("v" to 1L, "m" to lista.takeLast(PARA_LA_IA).map { aMapa(it) })

    /**
     * Para «Negociar»: lo que el cliente escribió después de tu último mensaje, en orden, un
     * renglón cada uno (sin los borrados ni lo que no es texto); "" si el último fue tuyo.
     */
    fun loQueContesto(lista: List<Mensaje>): String {
        val i = lista.indexOfLast { !it.deCliente }
        return lista.subList(i + 1, lista.size)
            .filter { it.deCliente && !it.borrado && it.tipo == ConversacionWhatsApp.TEXTO && it.texto.isNotBlank() }
            .joinToString("\n") { it.texto }
    }
}
