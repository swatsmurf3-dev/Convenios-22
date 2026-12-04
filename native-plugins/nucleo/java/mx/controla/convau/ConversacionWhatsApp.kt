package mx.controla.convau

import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * ConversacionWhatsApp — lo que se lee de un chat de WhatsApp (v523, Gala.LECTOR_WHATSAPP)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (15-nov): «¿ese lector sí distinguirá bien quién soy yo y quién es el cliente?».
 * Puro y con JUnit (ConversacionWhatsAppTest): el servicio (LectorWhatsApp) solo junta
 * los textos de la pantalla con su caja; aquí se decide qué es cada cosa.
 *
 * QUIÉN ESCRIBIÓ, con dos señales que tienen que coincidir:
 *   · el lado: la burbuja (el texto con su hora y sus palomitas) más pegada a la
 *     derecha es tuya; a la izquierda, del cliente;
 *   · las palomitas: solo tus mensajes llevan su estado (enviado, entregado, leído),
 *     el que TalkBack lee en voz alta.
 * Si no coinciden, el mensaje se descarta con su razón: mejor perder uno que
 * atribuirle al cliente algo tuyo o al revés.
 *
 * LA HORA: la de cada burbuja. EL DÍA: la etiqueta de encima (HOY, AYER, un día de la
 * semana o una fecha); sin etiqueta a la vista, la fecha queda vacía («no segura»):
 * nunca se inventa.
 *
 * Solo lee; nunca toca. Paso 1 (v523): lo leído solo se enseña en la ficha.
 */
object ConversacionWhatsApp {

    /** Un texto de la pantalla con su caja (en píxeles) y su id de vista. */
    data class Nodo(
        val texto: String,
        val desc: String,
        val id: String,
        val izq: Int,
        val arriba: Int,
        val der: Int,
        val abajo: Int,
    ) {
        val cx: Int get() = (izq + der) / 2
        val cy: Int get() = (arriba + abajo) / 2
        val idCorto: String get() = id.substringAfterLast('/')
    }

    /** Un mensaje leído. `fecha` en AAAA-MM-DD, vacía si no se supo. `hora` en HH:MM. */
    data class Mensaje(
        val deCliente: Boolean,
        val texto: String,
        val hora: String,
        val fecha: String,
        val editado: Boolean = false,
        val borrado: Boolean = false,
        val tipo: String = TEXTO,
    )

    /** Lo leído de una pantalla: el título del chat, los mensajes y lo que se descartó (con su razón). */
    data class Lectura(val titulo: String, val mensajes: List<Mensaje>, val descartes: List<String>)

    const val TEXTO = "texto"
    /** Lo más largo que se guarda de un mensaje. */
    const val MAX_TEXTO = 300

    /**
     * v541 · Los dos WhatsApp que se leen (y se graban): el normal y Business (Angel: «uso los dos»).
     * Los mismos de lector_whatsapp.xml (packageNames) y del paso del CI «Declarar WhatsApp para leer
     * su versión (v541)»: si cambia, se cambian los tres.
     */
    val PAQUETES = setOf("com.whatsapp", "com.whatsapp.w4b")

    // ── Lo que dice WhatsApp en español ─────────────────────────────
    private val HORA_RX = Regex("""^(\d{1,2}):(\d{2})(?:\s*([ap])\.?\s*m\.?)?$""", RegexOption.IGNORE_CASE)
    private val ESTADO_RX = Regex("""\b(le[ií]do|entregado|enviado|pendiente|read|delivered|sent|pending)\b""", RegexOption.IGNORE_CASE)
    private val BORRADO_RX = Regex("""^(se elimin[oó] este mensaje|eliminaste este mensaje|este mensaje fue eliminado|you deleted this message|this message was deleted)\.?$""", RegexOption.IGNORE_CASE)
    private val EDITADO_RX = Regex("""^(editado|edited)$""", RegexOption.IGNORE_CASE)
    private val NO_LEIDOS_RX = Regex("""mensajes? no le[ií]dos?|unread messages?""", RegexOption.IGNORE_CASE)
    private val MEDIOS = listOf(
        "audio" to Regex("""mensaje de voz|nota de voz|\baudio\b|voice message""", RegexOption.IGNORE_CASE),
        "foto" to Regex("""\bfoto\b|\bimagen\b|\bphoto\b|\bimage\b""", RegexOption.IGNORE_CASE),
        "video" to Regex("""\bvideo\b|\bvídeo\b""", RegexOption.IGNORE_CASE),
        "sticker" to Regex("""\bsticker\b""", RegexOption.IGNORE_CASE),
        "documento" to Regex("""\bdocumento\b|\bdocument\b""", RegexOption.IGNORE_CASE),
        "ubicación" to Regex("""\bubicaci[oó]n\b|\blocation\b""", RegexOption.IGNORE_CASE),
    )
    private val DIAS = listOf("domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado")
    private val MESES = listOf("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
        "septiembre", "octubre", "noviembre", "diciembre")
    private val FECHA_LARGA_RX = Regex("""^(\d{1,2}) de ([a-z]+)(?: de (\d{4}))?$""")
    private val FECHA_CORTA_RX = Regex("""^(\d{1,2})/(\d{1,2})/(\d{2,4})$""")

    /** Sin acentos, en minúsculas y con un solo espacio. */
    fun normal(t: String): String = java.text.Normalizer.normalize(t, java.text.Normalizer.Form.NFD)
        .replace(Regex("\\p{M}+"), "").lowercase().replace(Regex("\\s+"), " ").trim()

    /** «11:05 p. m.» → «23:05»; null si no es una hora. */
    fun hora(t: String): String? {
        val m = HORA_RX.find(t.trim()) ?: return null
        var h = m.groupValues[1].toInt()
        val min = m.groupValues[2].toInt()
        if (h > 23 || min > 59) return null
        when (m.groupValues[3].lowercase()) {
            "a" -> if (h == 12) h = 0
            "p" -> if (h < 12) h += 12
        }
        return "%02d:%02d".format(h, min)
    }

    /**
     * La etiqueta de día de WhatsApp en AAAA-MM-DD, contando desde `hoy` (AAAA-MM-DD);
     * null si no es una etiqueta de día.
     */
    fun fechaDeEtiqueta(etiqueta: String, hoy: String): String? {
        val t = normal(etiqueta)
        val base = cal(hoy) ?: return null
        when (t) {
            "hoy", "today" -> return iso(base)
            "ayer", "yesterday" -> { base.add(Calendar.DAY_OF_MONTH, -1); return iso(base) }
        }
        val dia = DIAS.indexOf(t)
        if (dia >= 0) {
            // Los días de la semana van de antier a hace seis días (hoy y ayer tienen su etiqueta).
            for (k in 2..6) {
                val c = cal(hoy)!!
                c.add(Calendar.DAY_OF_MONTH, -k)
                if (c.get(Calendar.DAY_OF_WEEK) - 1 == dia) return iso(c)
            }
            return null
        }
        FECHA_LARGA_RX.find(t)?.let { m ->
            val mes = MESES.indexOf(m.groupValues[2])
            if (mes < 0) return null
            val d = m.groupValues[1].toInt()
            var y = m.groupValues[3].toIntOrNull() ?: base.get(Calendar.YEAR)
            if (m.groupValues[3].isEmpty() && (mes > base.get(Calendar.MONTH) || (mes == base.get(Calendar.MONTH) && d > base.get(Calendar.DAY_OF_MONTH)))) y -= 1
            return valida(y, mes, d)
        }
        FECHA_CORTA_RX.find(t)?.let { m ->
            val d = m.groupValues[1].toInt()
            val mes = m.groupValues[2].toInt() - 1
            var y = m.groupValues[3].toInt()
            if (y < 100) y += 2000
            return valida(y, mes, d)
        }
        return null
    }

    private fun cal(isoDia: String): Calendar? {
        val m = Regex("""^(\d{4})-(\d{2})-(\d{2})$""").find(isoDia) ?: return null
        return Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
            clear()
            set(m.groupValues[1].toInt(), m.groupValues[2].toInt() - 1, m.groupValues[3].toInt(), 12, 0, 0)
        }
    }

    private fun iso(c: Calendar): String =
        "%04d-%02d-%02d".format(c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))

    private fun valida(y: Int, mes: Int, d: Int): String? {
        if (mes !in 0..11 || d !in 1..31) return null
        val c = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { clear(); isLenient = false; set(y, mes, d, 12, 0, 0) }
        return try { iso(c) } catch (e: Exception) { null }
    }

    /**
     * ¿El chat de la pantalla es el de este cliente? Por el nombre de arriba: el de la agenda
     * («Juana Pérez López (Conv·AU)», v520), el nombre solo, o el número si no está guardado.
     * Un nombre cortado con «…» cuenta si el principio coincide (8 letras o más).
     */
    fun esDelCliente(titulo: String, nombre: String?, telefono: String?): Boolean {
        val crudo = titulo.trim()
        if (crudo.isEmpty()) return false
        val digitosT = crudo.filter { it.isDigit() }
        val digitosC = (telefono ?: "").filter { it.isDigit() }
        if (digitosT.length >= 10 && digitosC.length >= 10 && digitosT.takeLast(10) == digitosC.takeLast(10)) return true
        val cortado = crudo.endsWith("…") || crudo.endsWith("...")
        val t = normal(crudo.removeSuffix("…").removeSuffix("...").replace(AgendaWhatsApp.SUFIJO.trim(), ""))
        val n = normal(ClientesGala.nombreVisible(nombre))
        if (t.isEmpty() || n.isEmpty()) return false
        return t == n || (cortado && t.length >= 8 && n.startsWith(t))
    }

    /** ¿Ocupa casi todo el ancho? Las burbujas no: es un aviso de WhatsApp (el de cifrado, por ejemplo). */
    private fun deLadoALado(n: Nodo, ancho: Int) = n.izq < ancho * 0.06 && n.der > ancho * 0.94

    /**
     * Lee una pantalla de chat: los nodos de la ventana de WhatsApp, el tamaño de la
     * pantalla y la fecha de hoy (AAAA-MM-DD).
     */
    fun leer(nodos: List<Nodo>, ancho: Int, alto: Int, hoy: String): Lectura {
        val descartes = mutableListOf<String>()
        if (ancho <= 0 || alto <= 0) return Lectura("", emptyList(), listOf("pantalla sin tamaño"))

        // El título del chat: su id de WhatsApp, o el texto más alto de la barra de arriba.
        val barra = alto * 0.12
        val nodoTitulo = nodos.firstOrNull { it.idCorto == "conversation_contact_name" && it.texto.isNotBlank() }
            ?: nodos.filter { it.texto.isNotBlank() && it.abajo <= barra && hora(it.texto) == null }
                .sortedWith(compareBy({ it.arriba }, { it.izq })).firstOrNull()
        val titulo = nodoTitulo?.texto?.trim() ?: ""

        // La zona de los mensajes: debajo de la barra (su abajo es el del título y lo que va junto a él,
        // como «en línea») y arriba de la caja de escribir.
        val arriba = if (nodoTitulo == null) alto * 0.10
            else nodos.filter { it.texto.isNotBlank() && it.arriba < nodoTitulo.abajo + alto * 0.02 && it.abajo <= barra }
                .maxOfOrNull { it.abajo }?.toDouble()?.plus(1) ?: (nodoTitulo.abajo + 1.0)
        // v523 · El piso: la caja de escribir (su id es «entry»), o el 93 % de la pantalla.
        val piso = nodos.firstOrNull { it.idCorto == "entry" }?.arriba?.toDouble() ?: (alto * 0.93)
        val zona = nodos.filter { it.arriba >= arriba && it.abajo <= piso && it.idCorto != "entry" }

        data class Etiqueta(val y: Int, val fecha: String)
        val etiquetas = mutableListOf<Etiqueta>()
        val horas = mutableListOf<Nodo>()
        val estados = mutableListOf<Nodo>()
        val editados = mutableListOf<Nodo>()
        val textos = mutableListOf<Pair<Nodo, String>>() // el nodo y su tipo

        for (n in zona) {
            val t = n.texto.trim()
            val centrado = kotlin.math.abs(n.cx - ancho / 2) < ancho * 0.12
            if (t.isNotEmpty()) {
                val f = if (centrado) fechaDeEtiqueta(t, hoy) else null
                when {
                    f != null -> etiquetas += Etiqueta(n.arriba, f)
                    hora(t) != null -> { horas += n; if (ESTADO_RX.containsMatchIn(n.desc)) estados += n }
                    EDITADO_RX.matches(t) -> editados += n
                    NO_LEIDOS_RX.containsMatchIn(t) -> {}
                    // (v523 · En el WhatsApp de Angel el de cifrado trae el id «info» y no va de lado a lado.)
                    n.idCorto == "info" || deLadoALado(n, ancho) -> descartes += "aviso de WhatsApp"
                    else -> textos += n to TEXTO
                }
            } else if (n.desc.isNotBlank()) {
                val d = n.desc.trim()
                when {
                    n.idCorto == "status" || (ESTADO_RX.containsMatchIn(d) && n.der - n.izq < ancho * 0.12) -> estados += n
                    else -> MEDIOS.firstOrNull { it.second.containsMatchIn(d) }?.let { textos += n to it.first }
                }
            } else if (n.idCorto == "status") estados += n
        }

        // Cada hora va con el texto más cercano que tenga encima o a su lado (el de abajo de la burbuja).
        val ordenados = textos.sortedBy { it.first.arriba }
        val horaDe = HashMap<Int, Nodo>()
        for (h in horas.sortedBy { it.arriba }) {
            val i = ordenados.indices.filter { j ->
                val n = ordenados[j].first
                j !in horaDe && n.arriba <= h.cy && h.arriba <= n.abajo + alto * 0.05 &&
                    h.der >= n.izq - ancho * 0.05 && h.izq <= n.der + ancho * 0.30
            }.maxByOrNull { ordenados[it].first.arriba } ?: continue
            horaDe[i] = h
        }

        val mensajes = mutableListOf<Mensaje>()
        val fechas = etiquetas.sortedBy { it.y }
        for ((i, par) in ordenados.withIndex()) {
            val (n, tipo) = par
            val h = horaDe[i]
            if (h == null) {
                // v523 · El último, cortado por la caja de escribir: su hora quedó fuera de la pantalla.
                descartes += if (n.abajo >= piso - alto * 0.03) "cortado abajo: falta su hora" else "sin hora (¿una cita o un nombre?)"
                continue
            }
            val cerca = alto * 0.025
            val estadoNodo = estados.firstOrNull { e ->
                kotlin.math.abs(e.cy - h.cy) < cerca && e.izq >= h.izq - ancho * 0.03 && e.izq <= h.der + ancho * 0.12
            }
            val estado = estadoNodo != null || ESTADO_RX.containsMatchIn(h.desc)
            val editado = editados.any { e -> kotlin.math.abs(e.cy - h.cy) < cerca && e.der <= h.izq + ancho * 0.02 && e.der >= h.izq - ancho * 0.25 }
            val izq = minOf(n.izq, h.izq)
            // (Las palomitas van pegadas a la orilla de la burbuja: cuentan para su lado.)
            val der = maxOf(n.der, h.der, estadoNodo?.der ?: 0)
            val margenIzq = izq
            val margenDer = ancho - der
            val umbral = (ancho * 0.05).toInt()
            val derecha = margenIzq > margenDer + umbral
            val izquierda = margenDer > margenIzq + umbral
            val deCliente = when {
                derecha && estado -> false
                izquierda && !estado -> true
                derecha -> { descartes += "a la derecha sin palomitas"; continue }
                izquierda -> { descartes += "a la izquierda con palomitas"; continue }
                else -> { descartes += "no se sabe de qué lado está"; continue }
            }
            val t = (if (tipo == TEXTO) n.texto else "").trim()
            val borrado = tipo == TEXTO && BORRADO_RX.matches(t)
            val fecha = fechas.lastOrNull { it.y < n.arriba }?.fecha ?: ""
            mensajes += Mensaje(deCliente, if (borrado) "" else recortar(t), hora(h.texto)!!, fecha, editado, borrado, tipo)
        }
        return Lectura(titulo, mensajes, descartes)
    }

    /** Lo más largo que se guarda de un mensaje, con «…» si se cortó. */
    fun recortar(t: String): String = if (t.length <= MAX_TEXTO) t else t.take(MAX_TEXTO - 1).trimEnd() + "…"

    /** Las razones de lo descartado, contadas: «sin hora: 2 · a la derecha sin palomitas: 1». */
    fun resumenDescartes(descartes: List<String>): String =
        if (descartes.isEmpty()) "ninguno"
        else descartes.groupingBy { it }.eachCount().entries.joinToString(" · ") { "${it.key}: ${it.value}" }

    /** «hoy 11:10», «ayer 18:40», «12/11 09:05» o «(fecha no segura) 09:05». */
    fun cuando(m: Mensaje, hoy: String): String {
        if (m.fecha.isEmpty()) return "(fecha no segura) ${m.hora}"
        if (m.fecha == hoy) return "hoy ${m.hora}"
        val ayer = cal(hoy)?.apply { add(Calendar.DAY_OF_MONTH, -1) }?.let { iso(it) }
        if (m.fecha == ayer) return "ayer ${m.hora}"
        val p = m.fecha.split("-")
        return "${p[2].trimStart('0')}/${p[1].trimStart('0')} ${m.hora}"
    }

    /** Un renglón para la ficha: «Cliente · hoy 11:10 — Ya le deposito el viernes». */
    fun renglon(m: Mensaje, hoy: String): String {
        val quien = if (m.deCliente) "Cliente" else "Tú"
        val que = when {
            m.borrado -> "(borrado)"
            m.tipo != TEXTO -> "(${m.tipo})"
            else -> m.texto
        }
        return "$quien · ${cuando(m, hoy)} — $que" + if (m.editado) " (editado)" else ""
    }
}
