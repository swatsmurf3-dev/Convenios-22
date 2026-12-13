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

    /**
     * Los campos del cliente que no se mandan al servidor de mensajes (MensajeCrudo.cuerpo).
     * v536 · Tampoco lo demás que guarda el Bluebird (LecturaPax.CIFRAS_PAX, CAMPANA_PAX): son para
     * la ficha; al servidor le llega exactamente lo mismo que antes.
     * v555 · Tampoco los días con abono a gestor (AbonosGestor.CAMPO): son para la lista; el
     * generador de mensajes sigue recibiendo lo mismo.
     */
    val SOLO_EN_EL_TELEFONO = setOf("sabes", "referencias", LecturaPax.CIFRAS_PAX, LecturaPax.CAMPANA_PAX, AbonosGestor.CAMPO)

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
    /** v506 · `notaDias`: de qué fecha son los días de atraso si son más viejos que las cifras (fechaDias). */
    data class Banco(val cifras: List<Pair<String, String>>, val fecha: String, val abono: String? = null, val notaDias: String? = null)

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
        // v507 · O los calculó la app con lo del Bluebird (LecturaPax.diasCalculados).
        val notaDias = fechaDias(c)?.let { "Los días de atraso son del $it: el Bluebird no los trae." }
            ?: NOTA_DIAS_CALCULADOS.takeIf { c["diasCalculados"] == true && numero(c["diasAtraso"]) != null }
        return Banco(cifras, fecha, abono, notaDias)
    }

    /** v507 · Debajo de «Del banco» cuando los días de atraso los calculó la app. */
    const val NOTA_DIAS_CALCULADOS = "Días de atraso calculados con el atraso y el pago semanal que leyó el Bluebird."

    /**
     * v506 · De qué fecha son los días de atraso («4 nov») cuando son más viejos que las cifras: el
     * Bluebird guardó el requerido y el sugerido de hoy pero no trae los días (LecturaPax.aGuardar
     * deja `diasFecha`). null si no hay días, si son de la misma fecha que las cifras o no se sabe.
     */
    fun fechaDias(c: Map<String, Any?>): String? {
        if (numero(c["diasAtraso"])?.takeIf { it >= 0 } == null) return null
        val d = fechaDe(c["diasFecha"]) ?: return null
        if (d.second !in 0..11) return null
        val cifras = fechaDe(c["fechaDato"]) ?: fechaDe(c["pagoFecha"])
        fun orden(t: Triple<Int, Int, Int>) = t.third * 10_000 + t.second * 100 + t.first
        if (cifras != null && orden(d) >= orden(cifras)) return null
        return "" + d.first + " " + MESES[d.second]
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
        val dia = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { clear(); set(f.third, f.second, f.first) }
        val hace = diasDesde(f, ahoraMs, zona)
        val cuando = when {
            hace < 0 -> ""
            hace == 0 -> " (hoy)"
            hace == 1 -> " (ayer)"
            else -> " (hace $hace días)"
        }
        return "Último abono: " + pesos(importe) + ", el " + DIAS[dia.get(Calendar.DAY_OF_WEEK) - 1] + " " +
            dia.get(Calendar.DAY_OF_MONTH) + " " + MESES[dia.get(Calendar.MONTH)] + cuando
    }

    /** Días de la fecha (día, mes 0-11, año) a hoy, en días de calendario (negativo si es futura). */
    private fun diasDesde(f: Triple<Int, Int, Int>, ahoraMs: Long, zona: TimeZone): Int {
        val utc = TimeZone.getTimeZone("UTC")
        val dia = Calendar.getInstance(utc).apply { clear(); set(f.third, f.second, f.first) }
        val hoy = Calendar.getInstance(zona).apply { timeInMillis = ahoraMs }
        val hoyUtc = Calendar.getInstance(utc).apply {
            clear(); set(hoy.get(Calendar.YEAR), hoy.get(Calendar.MONTH), hoy.get(Calendar.DAY_OF_MONTH))
        }
        return Math.round((hoyUtc.timeInMillis - dia.timeInMillis) / 86_400_000.0).toInt()
    }

    // ── v499 · Qué tan viejas son las cifras, y el renglón de Clientes ──

    /** Desde cuántos días las cifras ya no son recientes (Angel: «de al menos 1 semana»). */
    const val CIFRAS_VIEJAS_DIAS = 7

    /**
     * Cuántos días tienen las cifras del banco: de `fechaDato` o `pagoFecha`
     * (la misma fecha que banco()) a hoy. null sin fecha o con una que no
     * sirve; una fecha futura cuenta como de hoy.
     */
    fun edadCifras(c: Map<String, Any?>, ahoraMs: Long, zona: TimeZone): Int? {
        val f = fechaCifras(c) ?: return null
        return diasDesde(f, ahoraMs, zona).coerceAtLeast(0)
    }

    /**
     * v509 · La fecha de las cifras del banco, (día, mes 0-11, año): `fechaDato`
     * (cargas viejas) o `pagoFecha`, la misma de banco() y edadCifras(). null sin
     * fecha o con una que no sirve. La usa Actualizado.
     */
    fun fechaCifras(c: Map<String, Any?>): Triple<Int, Int, Int>? {
        val f = fechaDe(c["fechaDato"]) ?: fechaDe(c["pagoFecha"]) ?: return null
        if (f.second !in 0..11 || f.first !in 1..31) return null
        return f
    }

    /** v536 · Una fecha guardada (D/M/AAAA o AAAA-MM-DD) como (día, mes 0-11, año); null si no sirve. */
    fun fechaValida(v: Any?): Triple<Int, Int, Int>? = fechaDe(v)?.takeIf { it.second in 0..11 && it.first in 1..31 }

    /** v536 · «4 dic», de una fecha (día, mes 0-11, año) que ya pasó por fechaValida o fechaCifras. */
    fun fechaCorta(f: Triple<Int, Int, Int>): String = "" + f.first + " " + MESES[f.second]

    /** v536 · Cuántos días tiene esa fecha, en días de calendario; una futura cuenta como de hoy. */
    fun edadDe(f: Triple<Int, Int, Int>, ahoraMs: Long, zona: TimeZone): Int = diasDesde(f, ahoraMs, zona).coerceAtLeast(0)

    /** v500 · Hasta cuántos días cuentan como «Cifras nuevas»: hoy, ayer y anteayer. */
    const val CIFRAS_NUEVAS_DIAS = 2

    /**
     * v500 · ¿Va en «Cifras nuevas»? Con cifras que el renglón enseña (pago
     * requerido o días de atraso, renglon()) y con fecha de hace
     * CIFRAS_NUEVAS_DIAS días o menos. Sin fecha, no: no se sabe si son nuevas.
     */
    fun cifrasNuevas(c: Map<String, Any?>, ahoraMs: Long, zona: TimeZone): Boolean {
        val edad = edadCifras(c, ahoraMs, zona) ?: return false
        return edad <= CIFRAS_NUEVAS_DIAS && renglon(c, ahoraMs, zona) != null
    }

    /**
     * v500 · La nota del renglón en «Cifras nuevas»: «Datos del 8 nov · hoy»,
     * «· ayer» o «· hace 2 días». null sin cifras o sin fecha.
     */
    fun notaCifrasNuevas(c: Map<String, Any?>, ahoraMs: Long, zona: TimeZone): String? {
        val b = banco(c) ?: return null
        val edad = edadCifras(c, ahoraMs, zona) ?: return null
        return fechaConEdad(b.fecha.replaceFirstChar { it.uppercase() }, edad)
    }

    /** La fecha de «Del banco» con su edad: «datos del 28 oct · hace 9 días». Sin edad, la fecha tal cual. */
    fun fechaConEdad(fecha: String, edad: Int?): String = when (edad) {
        null -> fecha
        0 -> "$fecha · hoy"
        1 -> "$fecha · ayer"
        else -> "$fecha · hace $edad días"
    }

    /** La nota en ámbar de «Del banco» con cifras de una semana o más; null si son recientes o sin fecha. */
    fun avisoCifras(edad: Int?): String? =
        if (edad != null && edad >= CIFRAS_VIEJAS_DIAS) "Ya tienen una semana o más: revísalas en la PAX." else null

    /**
     * Lo del banco en el renglón de Clientes: `cifras` («$1,250 · 23 días»),
     * `aviso` en ámbar si no son recientes («hace 9 d» o «sin fecha»; null si
     * son de menos de una semana) y lo que lee TalkBack.
     * v555 · Y por separado, para el renglón nuevo (Gala.ABONOS_EN_LISTA): el requerido («$1,250»)
     * arriba, los días («23 días») debajo y la edad de las cifras (null sin fecha), con la que
     * AbonosGestor.derecha dice «Cifras de hace 8 días».
     */
    data class Renglon(
        val cifras: String,
        val aviso: String?,
        val leer: String,
        val requerido: String? = null,
        val dias: String? = null,
        val edad: Int? = null,
    )

    /** null sin pago requerido ni días de atraso: el renglón queda como antes. */
    fun renglon(c: Map<String, Any?>, ahoraMs: Long, zona: TimeZone): Renglon? {
        val req = numero(c["pagoRequerido"])?.takeIf { it > 0 }
        val dias = numero(c["diasAtraso"])?.takeIf { it >= 0 }?.toInt()
        if (req == null && dias == null) return null
        val diasTxt = dias?.let { ClientesGala.miles(it) + if (it == 1) " día" else " días" }
        val cifras = listOfNotNull(req?.let { pesos(it) }, diasTxt).joinToString(" · ")
        val edad = edadCifras(c, ahoraMs, zona)
        val aviso = when {
            edad == null -> "sin fecha"
            edad >= CIFRAS_VIEJAS_DIAS -> "hace $edad d"
            else -> null
        }
        val cuando = when (edad) {
            null -> "cifras sin fecha"
            0 -> "cifras de hoy"
            1 -> "cifras de ayer"
            else -> "cifras de hace $edad días"
        }
        val leer = (listOfNotNull(req?.let { "pago requerido " + pesos(it) }, diasTxt?.let { "$it de atraso" }) + cuando)
            .joinToString(", ")
        return Renglon(cifras, aviso, leer, req?.let { pesos(it) }, diasTxt, edad)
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
