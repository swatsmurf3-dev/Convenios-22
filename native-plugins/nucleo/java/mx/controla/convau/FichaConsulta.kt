package mx.controla.convau

import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaConsulta — la ficha para consultar (v456)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo pidió Angel: la app es su directorio de clientes. La ficha enseña
 * arriba lo que consulta: el contacto (Contacto), lo del banco con la
 * fecha de esos datos, lo que sabe del cliente y sus referencias para
 * localizarlo; y «Compartir» manda todo eso a otro gestor. PLAN-GALA.md
 * §29, lienzo «Gala · contacto», sección 2.
 *
 * CAMPOS NUEVOS DEL CLIENTE (Firebase, clientes/<clave>):
 *  · `sabes`: lo que escribió en «Detalles a saber» al mandar un mensaje,
 *    con su fecha: [{texto, fecha "D/M/AAAA", ms}], los últimos TOPE_SABES.
 *    Lo escribe la hoja Mensaje (MensajeNativo) al enviar.
 *  · `referencias`: [{nombre, telefono}]. NO lo escribe la app: llega con
 *    los archivos del banco (herramientas/referencias-banco.py), como la
 *    ruta. Solo para localizar al titular: el recado no habla del crédito
 *    (CLAUDE.md §11). Ninguno de los dos viaja al servidor de mensajes
 *    (SOLO_EN_EL_TELEFONO).
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba FichaConsultaTest.
 */
object FichaConsulta {

    /** Los campos del cliente que no se mandan al servidor de mensajes (MensajeCrudo.cuerpo). */
    val SOLO_EN_EL_TELEFONO = setOf("sabes", "referencias")

    const val TOPE_SABES = 10
    /** Días que «Detalles a saber» vuelve solo a la hoja Mensaje. */
    const val DIAS_SABE_VIGENTE = 7

    private val MESES = listOf("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")

    private fun txt(v: Any?): String = if (v == null) "" else HoyContrato.texto(v).trim()

    private fun numero(v: Any?): Double? = when (v) {
        is Number -> v.toDouble().takeIf { !it.isNaN() && !it.isInfinite() }
        is String -> v.replace(Regex("[^0-9.]"), "").toDoubleOrNull()
        else -> null
    }

    /** «$1,100». */
    fun pesos(n: Double): String = "$" + ClientesGala.miles(Math.round(n).toInt())

    // ── Lo del banco ─────────────────────────────────────────────────

    /**
     * Las cifras del banco: (valor, rótulo), de cuándo son y (v487, con `ahora`) el renglón del
     * último abono; null si no tiene abono.
     */
    data class Banco(val cifras: List<Pair<String, String>>, val fecha: String, val abono: String? = null)

    /** Una fecha D/M/AAAA o AAAA-MM-DD → (día, mes 0-11, año), o null. */
    private fun fechaDe(v: Any?): Triple<Int, Int, Int>? {
        val s = txt(v)
        Regex("^(\\d{4})-(\\d{1,2})-(\\d{1,2})").find(s)?.let {
            return Triple(it.groupValues[3].toInt(), it.groupValues[2].toInt() - 1, it.groupValues[1].toInt())
        }
        Regex("^(\\d{1,2})/(\\d{1,2})/(\\d{4})").find(s)?.let {
            return Triple(it.groupValues[1].toInt(), it.groupValues[2].toInt() - 1, it.groupValues[3].toInt())
        }
        return null
    }

    /**
     * Las cifras del banco del cliente, o null si no tiene ninguna. La fecha:
     * `fechaDato` (la del archivo del banco, si llegó con él) o `pagoFecha`
     * (cuando se capturaron en la hoja Mensaje); sin ninguna, «sin fecha».
     * v487 · Con `ahoraMs` (Gala.ULTIMO_ABONO) trae también el último abono, y
     * sale aunque el cliente solo tenga el abono.
     */
    fun banco(c: Map<String, Any?>, ahoraMs: Long? = null, zona: TimeZone = TimeZone.getDefault()): Banco? {
        val cifras = ArrayList<Pair<String, String>>(3)
        numero(c["pagoRequerido"])?.takeIf { it > 0 }?.let { cifras.add(pesos(it) to "pago requerido") }
        numero(c["pagoSugerido"])?.takeIf { it > 0 }?.let { cifras.add(pesos(it) to "pago sugerido") }
        numero(c["diasAtraso"])?.takeIf { it >= 0 }?.let { cifras.add(ClientesGala.miles(it.toInt()) to "días de atraso") }
        val abono = if (ahoraMs == null) null else ultimoAbono(c, ahoraMs, zona)
        if (cifras.isEmpty() && abono == null) return null
        val f = fechaDe(c["fechaDato"]) ?: fechaDe(c["pagoFecha"])
        val fecha = if (f == null || f.second !in 0..11) "sin fecha" else "datos del " + f.first + " " + MESES[f.second]
        return Banco(cifras, fecha, abono)
    }

    // ── v487 · El último abono (PLAN-GALA §43) ───────────────────────

    private val DIAS = listOf("dom", "lun", "mar", "mié", "jue", "vie", "sáb")

    /** En «Del banco», si trae cifras pero no abono: lo que se sabe (nunca un renglón vacío). */
    const val SIN_ABONO = "Sin abonos en los datos del banco"

    /**
     * «Último abono: $500, el mié 15 oct (hace 7 días)», de la capa del banco:
     * `fechaUltAbono` con `importeUltAbono`. La fecha sola no es pago
     * (CLAUDE.md §10): sin importe, o con 0, no hay abono (null).
     */
    fun ultimoAbono(c: Map<String, Any?>, ahoraMs: Long, zona: TimeZone): String? {
        val f = fechaDe(c["fechaUltAbono"]) ?: return null
        val importe = numero(c["importeUltAbono"])?.takeIf { it > 0 } ?: return null
        if (f.second !in 0..11 || f.first !in 1..31) return null
        val utc = TimeZone.getTimeZone("UTC")
        val dia = Calendar.getInstance(utc).apply { clear(); set(f.third, f.second, f.first) }
        val hoy = Calendar.getInstance(zona).apply { timeInMillis = ahoraMs }
        val hoyUtc = Calendar.getInstance(utc).apply {
            clear(); set(hoy.get(Calendar.YEAR), hoy.get(Calendar.MONTH), hoy.get(Calendar.DAY_OF_MONTH))
        }
        val hace = Math.round((hoyUtc.timeInMillis - dia.timeInMillis) / 86_400_000.0).toInt()
        val cuando = when {
            hace < 0 -> ""
            hace == 0 -> " (hoy)"
            hace == 1 -> " (ayer)"
            else -> " (hace $hace días)"
        }
        return "Último abono: " + pesos(importe) + ", el " + DIAS[dia.get(Calendar.DAY_OF_WEEK) - 1] + " " +
            dia.get(Calendar.DAY_OF_MONTH) + " " + MESES[dia.get(Calendar.MONTH)] + cuando
    }

    // ── Lo que sabes ─────────────────────────────────────────────────

    data class Sabe(val texto: String, val fecha: String, val ms: Long)

    /** Lo guardado en `sabes` (lista o mapa de push), del más nuevo al más viejo. */
    fun sabes(v: Any?): List<Sabe> {
        val items: Collection<*> = when (v) {
            is List<*> -> v
            is Map<*, *> -> v.values
            else -> return emptyList()
        }
        val out = ArrayList<Sabe>()
        for (x in items) {
            val m = x as? Map<*, *> ?: continue
            val t = txt(m["texto"]).replace(Regex("\\s+"), " ")
            if (t.isEmpty()) continue
            val ms = numero(m["ms"])?.toLong() ?: 0L
            out.add(Sabe(t, txt(m["fecha"]), ms))
        }
        return out.sortedByDescending { it.ms }
    }

    /** «6 oct» de un D/M/AAAA. Nunca vacío. */
    fun diaCorto(fecha: String): String {
        val f = fechaDe(fecha) ?: return fecha.ifEmpty { "sin fecha" }
        return "" + f.first + " " + MESES.getOrElse(f.second) { "" }
    }

    /**
     * La lista nueva de `sabes` con este texto al principio, para escribirla
     * entera (como historialPagos). null si no hay nada que escribir: texto
     * vacío o igual al último.
     */
    fun anotarSabe(guardado: Any?, texto: String, ahoraMs: Long, zona: TimeZone): List<Map<String, Any?>>? {
        val t = texto.trim().replace(Regex("\\s+"), " ")
        if (t.isEmpty()) return null
        val antes = sabes(guardado)
        if (antes.firstOrNull()?.texto == t) return null
        val c = Calendar.getInstance(zona).apply { timeInMillis = ahoraMs }
        val fecha = "" + c.get(Calendar.DAY_OF_MONTH) + "/" + (c.get(Calendar.MONTH) + 1) + "/" + c.get(Calendar.YEAR)
        val todos = listOf(Sabe(t, fecha, ahoraMs)) + antes.filter { it.texto != t }
        return todos.take(TOPE_SABES).map { linkedMapOf<String, Any?>("texto" to it.texto, "fecha" to it.fecha, "ms" to it.ms.toDouble()) }
    }

    /** El último «Detalles a saber» si es de los últimos DIAS_SABE_VIGENTE días (vuelve solo a la hoja), o null. */
    fun sabeVigente(guardado: Any?, ahoraMs: Long): String? {
        val u = sabes(guardado).firstOrNull() ?: return null
        if (u.ms <= 0L || ahoraMs - u.ms > DIAS_SABE_VIGENTE * 24L * 60 * 60 * 1000) return null
        return u.texto
    }

    // ── Referencias ──────────────────────────────────────────────────

    data class Referencia(val nombre: String, val telefono: String) {
        /** Los últimos 10 dígitos, o "" si no alcanza: sin teléfono no hay recado. */
        val tel10: String get() = telefono.filter { it.isDigit() }.takeLast(10).takeIf { it.length == 10 } ?: ""
    }

    /** Las referencias del cliente (lista o mapa), sin repetir teléfono. */
    fun referencias(v: Any?): List<Referencia> {
        val items: Collection<*> = when (v) {
            is List<*> -> v
            is Map<*, *> -> v.values
            else -> return emptyList()
        }
        val out = ArrayList<Referencia>()
        val vistos = HashSet<String>()
        for (x in items) {
            val m = x as? Map<*, *> ?: continue
            val nombre = txt(m["nombre"]).replace(Regex("\\s+"), " ")
            val tel = txt(m["telefono"]).ifEmpty { txt(m["celular"]) }
            if (nombre.isEmpty() && tel.isEmpty()) continue
            val r = Referencia(nombre.ifEmpty { "Referencia sin nombre" }, tel)
            if (r.tel10.isNotEmpty() && !vistos.add(r.tel10)) continue
            out.add(r)
        }
        return out
    }

    /** «834 205 1187» (10 dígitos), o el teléfono como viene. */
    fun telefonoVisible(t: String): String {
        val d = t.filter { it.isDigit() }
        if (d.length < 10) return t.ifEmpty { "Sin teléfono" }
        val u = d.takeLast(10)
        return u.substring(0, 3) + " " + u.substring(3, 6) + " " + u.substring(6)
    }

    // ── El último mensaje ────────────────────────────────────────────

    /** El último mensaje del gestor en `iaHistorial:<clave>`: (hora en ms, texto), o null. */
    fun ultimoMensaje(guardado: String?): Pair<Long, String>? {
        val turnos = JsonJs.parseONulo(guardado) as? List<*> ?: return null
        var mejor: Pair<Long, String>? = null
        for (t in turnos) {
            val m = t as? Map<*, *> ?: continue
            if (m["quien"] != "gestor") continue
            val f = (m["fecha"] as? Number)?.toLong() ?: continue
            val texto = txt(m["texto"])
            if (texto.isEmpty()) continue
            if (mejor == null || f > mejor.first) mejor = f to texto
        }
        return mejor
    }

    /**
     * v465 · La hora del último escrito cuyo texto NO está en este teléfono
     * (salió de otro teléfono del gestor o del Centro de envío), o null si el
     * último que se sabe es el de la memoria. `intentos` ya trae los de los
     * otros teléfonos (ContactoLector); `memoriaMs`, la hora del último
     * mensaje en la memoria de este (o null). Los días del Centro de antes de
     * la v455 (Contacto.DEL_CENTRO) no cuentan: no tienen hora.
     */
    fun ultimoSinTexto(intentos: List<Contacto.Intento>, memoriaMs: Long?): Long? {
        val ultimo = intentos.filter { it.tipo == Contacto.Tipo.ESCRITO && it.detalle != Contacto.DEL_CENTRO }
            .maxByOrNull { it.ms } ?: return null
        return if (memoriaMs == null || ultimo.ms > memoriaMs + 120_000L) ultimo.ms else null
    }

    /** v465 · Lo que dice la ficha debajo de un último mensaje sin su texto. */
    const val SIN_TEXTO_AQUI = "El texto de ese mensaje no está en este teléfono."

    /** v498 · …y si ese último lo escribió él mismo con el botón verde de WhatsApp. */
    const val SIN_TEXTO_WHATSAPP = "Lo escribiste en WhatsApp: la app no guarda su texto."

    /**
     * v498 · La nota debajo del último mensaje sin texto que dio
     * `ultimoSinTexto` (su hora, `ms`): si fue un escrito con el botón verde
     * (Contacto.DE_WHATSAPP), lo dice; si no, SIN_TEXTO_AQUI. Nunca vacía.
     */
    fun notaSinTexto(intentos: List<Contacto.Intento>, ms: Long): String {
        val deWhatsApp = intentos.any { it.tipo == Contacto.Tipo.ESCRITO && it.ms == ms && it.detalle == Contacto.DE_WHATSAPP }
        return if (deWhatsApp) SIN_TEXTO_WHATSAPP else SIN_TEXTO_AQUI
    }

    /** «Último mensaje · lunes 5, 10:42». */
    fun tituloUltimo(ms: Long, ahoraMs: Long, zona: TimeZone): String =
        "Último mensaje · " + Contacto.dia(ms, ahoraMs, zona) + ", " + Contacto.hora(ms, zona)

    // ── Compartir ────────────────────────────────────────────────────

    class Compartir(val texto: String, val asunto: String)

    /**
     * El texto para pasarle el cliente a otro gestor: quién es, cómo
     * contactarlo, lo del banco con su fecha, la nota, lo que sabes y las
     * referencias. Nunca vacío.
     */
    fun compartir(c: Map<String, Any?>): Compartir {
        val nombre = ClientesGala.nombreVisible(c["nombre"])
        val l = ArrayList<String>()
        l.add("👤 $nombre")
        txt(c["numCliente"]).takeIf { it.isNotEmpty() }?.let { l.add("# $it") }
        txt(c["telefono"]).takeIf { it.isNotEmpty() }?.let { l.add("📞 " + telefonoVisible(it)) }
        txt(c["domicilio"]).takeIf { it.isNotEmpty() }?.let { l.add("📍 " + it.replace(Regex("\\s+"), " ")) }
        txt(c["zona"]).takeIf { it.isNotEmpty() }?.let { l.add("Zona: $it") }
        banco(c)?.let { b ->
            l.add("")
            l.add("Del banco (" + b.fecha + "):")
            for ((v, r) in b.cifras) l.add("· " + r.replaceFirstChar { it.uppercase() } + ": " + v)
        }
        txt(c["notas"]).takeIf { it.isNotEmpty() }?.let {
            l.add("")
            l.add("Nota: " + it.replace(Regex("\\s+"), " "))
        }
        val s = sabes(c["sabes"]).take(3)
        if (s.isNotEmpty()) {
            l.add("")
            l.add("Lo que se sabe:")
            for (x in s) l.add("· " + diaCorto(x.fecha) + " · " + x.texto)
        }
        val refs = referencias(c["referencias"])
        if (refs.isNotEmpty()) {
            l.add("")
            l.add("Referencias (solo para localizarlo):")
            for (r in refs) l.add("· " + r.nombre + (if (r.telefono.isNotEmpty()) " · " + telefonoVisible(r.telefono) else ""))
        }
        return Compartir(l.joinToString("\n"), "Cliente: $nombre")
    }
}
