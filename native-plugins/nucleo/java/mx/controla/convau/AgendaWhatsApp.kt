package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * AgendaWhatsApp — quién no tiene WhatsApp, por la agenda (v520)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (15-nov): saber solo, sin leer la pantalla de WhatsApp (CLAUDE.md
 * §12 lo descarta), qué clientes no tienen WhatsApp. El camino es la agenda
 * de Android: cuando WhatsApp (com.whatsapp) o WhatsApp Business
 * (com.whatsapp.w4b) revisa los contactos del teléfono, por cada número que
 * SÍ tiene WhatsApp escribe su propio contacto de su cuenta, con el número
 * (el JID «5218341234567@s.whatsapp.net» y a veces un renglón de teléfono).
 * Cualquier app con permiso de contactos lo puede leer.
 *
 * Lo que hace la app (AgendaContactos, en gala, con el hilo y el
 * ContentResolver):
 *  1. Guarda a cada cliente con teléfono de 10 dígitos en la agenda LOCAL del
 *     teléfono (sin cuenta de Google: no sube a la nube), como
 *     «<nombre> (Conv·AU)», con una marca invisible (MIME_MARCA, DATA1 = la
 *     clave del cliente, DATA2 = el gestor) para encontrar y borrar SOLO lo
 *     suyo. Si el número ya está en la agenda del gestor, no crea otro.
 *  2. Lee qué números tienen contacto de WhatsApp y decide (decidir):
 *     · Con WhatsApp: alguno de sus números lo tiene (últimos 10 dígitos).
 *     · Sin WhatsApp: pasaron 15 minutos desde que se guardó su contacto,
 *       WhatsApp ya revisó su tanda (otro cliente guardado en la misma tanda,
 *       o en una después, ya tiene su contacto de WhatsApp) y él no.
 *     · Si la agenda no tiene NINGÚN contacto de WhatsApp, WhatsApp no está
 *       revisando: no se marca a nadie.
 *     · Un número que ya estaba en la agenda del gestor cuenta como revisado
 *       si hay contactos de WhatsApp.
 *     · Con dos números, «Sin WhatsApp» solo si ninguno lo tiene.
 *     · Lo que todavía no se puede decidir queda pendiente (sin marca).
 *  3. Si el número del cliente cambia, cambia el de su contacto y vuelve a
 *     pendiente con una tanda nueva.
 *
 * Kotlin PURO (CLAUDE.md §1, la excepción de Gala): sin Android. Lo prueba
 * AgendaWhatsAppTest. Aquí no se lee ni se escribe la agenda: se decide qué
 * hacer con lo que se leyó.
 */
object AgendaWhatsApp {

    /** El tipo del renglón invisible que marca un contacto como de la app. */
    const val MIME_MARCA = "vnd.android.cursor.item/vnd.mx.controla.convau.cliente"

    /** ContactsContract.CommonDataKinds.Phone.CONTENT_ITEM_TYPE. */
    const val MIME_TELEFONO = "vnd.android.cursor.item/phone_v2"

    /**
     * El principio de los tipos de dato de WhatsApp y WhatsApp Business
     * (…vnd.com.whatsapp.profile, …vnd.com.whatsapp.w4b.profile, las llamadas).
     */
    const val MIME_WHATSAPP = "vnd.android.cursor.item/vnd.com.whatsapp"

    /** Las cuentas con que WhatsApp y WhatsApp Business escriben sus contactos. */
    val CUENTAS_WHATSAPP = listOf("com.whatsapp", "com.whatsapp.w4b")

    /** Lo que va después del nombre del cliente en la agenda. */
    const val SUFIJO = " (Conv·AU)"

    /** Cuántos clientes por tanda (un applyBatch cada una). */
    const val TANDA = 25

    /** Lo que se espera desde que se guarda un contacto antes de decir «Sin WhatsApp». */
    const val ESPERA_MS = 15 * 60_000L

    /** La lada con que se guarda el número (WhatsApp lo lee igual con o sin el país del teléfono). */
    const val LADA = "+52"

    /** La etiqueta del renglón y de la ficha (el rojo nunca va solo, CLAUDE.md §12). */
    const val ETIQUETA = "SIN WHATSAPP"

    /** Lo que lee TalkBack. */
    const val LEER = "sin WhatsApp"

    /** El título de la fila de Ajustes. */
    const val TITULO_FILA = "Quitar mis clientes de la agenda"

    /** Las claves de los botones de la fila de Ajustes (AjustesNativos los atiende). */
    const val CLAVE_FILA = "agenda"
    const val CLAVE_PERMITIR = "agendaPermitir"
    const val CLAVE_QUITAR = "agendaQuitar"
    const val CLAVE_VOLVER = "agendaVolver"

    enum class Estado(val clave: String) { CON("con"), SIN("sin"), PENDIENTE("pen") }

    // ═════════════════════════════════════════════════════════════════
    // LOS NÚMEROS
    // ═════════════════════════════════════════════════════════════════

    /** Los últimos 10 dígitos de un teléfono (con +52, 521, espacios o guiones), o null si no llega a 10. */
    fun diez(texto: String?): String? {
        val d = (texto ?: "").filter { it in '0'..'9' }
        return if (d.length >= 10) d.takeLast(10) else null
    }

    /** Lo que separa dos teléfonos en el mismo campo: «/», «,», «;», «|», un renglón, « y », « o ». */
    private val SEPARADORES = Regex("""[/,;|\n]+|\s+[yoó]\s+""", RegexOption.IGNORE_CASE)

    /**
     * Los números (10 dígitos) del campo `telefono` del cliente, sin repetir:
     * uno, o dos si vienen separados («834 123 4567 / 834 765 4321») o pegados
     * (20 dígitos). Un pedazo con menos de 10 dígitos no cuenta.
     */
    fun numeros(telefono: Any?): List<String> {
        val texto = if (telefono == null) "" else FichaContrato.texto(telefono)
        val out = LinkedHashSet<String>()
        for (pedazo in texto.split(SEPARADORES)) {
            val d = pedazo.filter { it in '0'..'9' }
            if (d.length >= 20 && d.length % 10 == 0) {
                for (i in 0 until d.length / 10) out.add(d.substring(i * 10, i * 10 + 10))
            } else if (d.length >= 10) {
                out.add(d.takeLast(10))
            }
        }
        return out.toList()
    }

    private val SOLO_TELEFONO = Regex("""^[+\d\s().\-]+$""")

    /**
     * El número (10 dígitos) que trae un dato de un contacto de WhatsApp: el
     * JID («5218341234567@s.whatsapp.net», también con 52 sin el 1) o un
     * teléfono escrito («+52 834 123 4567»). Un JID que no es de teléfono
     * (@lid, @g.us) u otro texto da null.
     */
    fun numeroDeWhatsApp(dato: String?): String? {
        val t = dato?.trim().orEmpty()
        if (t.isEmpty()) return null
        val arroba = t.indexOf('@')
        val cuerpo = if (arroba >= 0) {
            val dominio = t.substring(arroba + 1).lowercase()
            if (dominio != "s.whatsapp.net" && dominio != "c.us") return null
            t.substring(0, arroba)
        } else {
            if (!SOLO_TELEFONO.matches(t)) return null
            t
        }
        val d = cuerpo.filter { it in '0'..'9' }
        return if (d.length in 10..15) d.takeLast(10) else null
    }

    /** El número como se guarda en la agenda: +52 y los 10 dígitos. */
    fun paraAgenda(diez: String): String = LADA + diez

    /** El nombre del contacto: «Juana Pérez López (Conv·AU)». */
    fun nombreEnAgenda(nombre: Any?): String = ClientesGala.nombreVisible(nombre) + SUFIJO

    // ═════════════════════════════════════════════════════════════════
    // LO QUE HAY EN LA AGENDA
    // ═════════════════════════════════════════════════════════════════

    /** Un renglón de ContactsContract.Data, con lo que se lee: contacto, tipo, DATA1 y DATA2. */
    data class Fila(val raw: Long, val mime: String, val dato1: String?, val dato2: String?)

    /** Un contacto que guardó la app (lleva la marca): de qué cliente, de qué gestor y sus números. */
    data class Nuestro(val raw: Long, val clienteId: String, val gestor: String, val numeros: List<String>)

    /**
     * La agenda leída: los números con contacto de WhatsApp, los números del
     * gestor (sus contactos, sin los de WhatsApp ni los de la app para esta
     * cartera) y los contactos de la app (de todos los gestores).
     */
    data class Agenda(val whatsapp: Set<String>, val propios: Set<String>, val nuestros: List<Nuestro>)

    /** ¿Este contacto de la app es de la cartera de `gestor`? (sin gestor escrito, sí). */
    fun deEste(n: Nuestro, gestor: String): Boolean = n.gestor.isBlank() || n.gestor == gestor

    /**
     * Arma la agenda desde los renglones leídos. `rawsWhatsApp` son los
     * contactos de las cuentas de WhatsApp; `syncWhatsApp`, sus SYNC1–SYNC3
     * (ahí WhatsApp también deja el JID).
     */
    fun leerAgenda(filas: List<Fila>, rawsWhatsApp: Set<Long>, syncWhatsApp: List<String?>, gestor: String): Agenda {
        val whatsapp = LinkedHashSet<String>()
        for (s in syncWhatsApp) numeroDeWhatsApp(s)?.let { whatsapp.add(it) }
        val marcas = LinkedHashMap<Long, Pair<String, String>>()
        for (f in filas) {
            val esWhatsApp = f.raw in rawsWhatsApp || f.mime.startsWith(MIME_WHATSAPP)
            if (esWhatsApp) {
                numeroDeWhatsApp(f.dato1)?.let { whatsapp.add(it) }
                continue
            }
            if (f.mime == MIME_MARCA) {
                val id = f.dato1?.trim().orEmpty()
                if (id.isNotEmpty() && f.raw !in marcas) marcas[f.raw] = id to f.dato2?.trim().orEmpty()
            }
        }
        val numerosDe = LinkedHashMap<Long, LinkedHashSet<String>>()
        val propios = LinkedHashSet<String>()
        for (f in filas) {
            if (f.mime != MIME_TELEFONO || f.raw in rawsWhatsApp) continue
            val n = diez(f.dato1) ?: continue
            val m = marcas[f.raw]
            if (m != null) numerosDe.getOrPut(f.raw) { LinkedHashSet() }.add(n)
            if (m == null || (m.second.isNotBlank() && m.second != gestor)) propios.add(n)
        }
        val nuestros = marcas.map { (raw, m) -> Nuestro(raw, m.first, m.second, numerosDe[raw]?.toList() ?: emptyList()) }
        return Agenda(whatsapp, propios, nuestros)
    }

    /** Los contactos de la app que «Quitar mis clientes de la agenda» borra: solo los marcados de esta cartera. */
    fun aBorrar(nuestros: List<Nuestro>, gestor: String): List<Long> =
        nuestros.filter { deEste(it, gestor) && it.raw > 0 }.map { it.raw }.distinct()

    // ═════════════════════════════════════════════════════════════════
    // LO QUE RECUERDA ESTE TELÉFONO (GalaEstado, por gestor)
    // ═════════════════════════════════════════════════════════════════

    /**
     * Un cliente: sus números la última vez (`tel`), los que van en el
     * contacto de la app (`enContacto`), ese contacto (`raw`, 0 = ninguno),
     * cuándo se guardó o cambió (`ms`), en qué tanda y lo último que se decidió.
     */
    data class Guardado(
        val tel: List<String>,
        val enContacto: List<String>,
        val raw: Long,
        val ms: Long,
        val tanda: String,
        val estado: Estado,
    )

    /** Todo lo de una cartera en este teléfono. `quitadaMs` > 0: el gestor quitó sus clientes de la agenda. */
    data class Recuerdo(val clientes: Map<String, Guardado>, val quitadaMs: Long = 0L) {
        val quitada: Boolean get() = quitadaMs > 0L
    }

    val VACIO = Recuerdo(emptyMap(), 0L)

    private fun lista(v: Any?): List<String> = when (v) {
        is List<*> -> v.mapNotNull { (it as? String)?.takeIf { s -> s.isNotBlank() } }
        is String -> v.split(',').map { it.trim() }.filter { it.isNotEmpty() }
        else -> emptyList()
    }

    private fun largo(v: Any?): Long = (v as? Number)?.toLong() ?: 0L

    private fun estadoDe(v: Any?): Estado = Estado.values().firstOrNull { it.clave == v } ?: Estado.PENDIENTE

    /** Lee lo guardado; vacío si no hay o está roto (se vuelve a armar). */
    fun leer(texto: String?): Recuerdo {
        val o = (try { JsonPuro.leerONulo(texto) } catch (_: Throwable) { null }) as? Map<*, *> ?: return VACIO
        val c = o["c"] as? Map<*, *> ?: emptyMap<Any?, Any?>()
        val out = LinkedHashMap<String, Guardado>()
        for ((k, v) in c) {
            val id = k as? String ?: continue
            val m = v as? Map<*, *> ?: continue
            out[id] = Guardado(lista(m["t"]), lista(m["n"]), largo(m["r"]), largo(m["ms"]), (m["k"] as? String).orEmpty(), estadoDe(m["e"]))
        }
        return Recuerdo(out, largo(o["q"]))
    }

    fun escribir(r: Recuerdo): String {
        val c = LinkedHashMap<String, Any?>()
        for ((id, g) in r.clientes) {
            c[id] = linkedMapOf(
                "t" to g.tel.joinToString(","), "n" to g.enContacto.joinToString(","),
                "r" to g.raw.toDouble(), "ms" to g.ms.toDouble(), "k" to g.tanda, "e" to g.estado.clave,
            )
        }
        return JsonPuro.escribir(linkedMapOf("v" to 1.0, "q" to r.quitadaMs.toDouble(), "c" to c))
    }

    // ═════════════════════════════════════════════════════════════════
    // QUÉ ESCRIBIR EN LA AGENDA
    // ═════════════════════════════════════════════════════════════════

    /** Un cliente de la cartera: clave, nombre para la agenda y sus números de 10 dígitos. */
    data class Cliente(val id: String, val nombre: String, val numeros: List<String>)

    /** De la cartera cruda (clave + el mapa de Firebase). */
    fun clientes(crudos: List<Pair<String, Map<String, Any?>>>): List<Cliente> =
        crudos.map { (k, v) -> Cliente(k, nombreEnAgenda(v["nombre"]), numeros(v["telefono"])) }

    /** Lo que se le hace a la agenda por un cliente. `tel` son sus números de ahora. */
    sealed class Accion {
        abstract val clienteId: String
        abstract val tel: List<String>

        /** Un contacto nuevo con `numeros` (los que no estaban ya en la agenda del gestor). */
        data class Crear(override val clienteId: String, override val tel: List<String>, val nombre: String, val numeros: List<String>) : Accion()

        /** Su número cambió: el contacto `raw` se queda con `numeros`. */
        data class Cambiar(override val clienteId: String, override val tel: List<String>, val raw: Long, val numeros: List<String>) : Accion()

        /** Se borra el contacto `raw` de la app (un repetido, o su número nuevo ya está en la agenda del gestor). */
        data class Borrar(override val clienteId: String, override val tel: List<String>, val raw: Long) : Accion()
    }

    /** Lo que hay que escribir y lo recordado ya con los contactos adoptados (que no se escriben). */
    data class Plan(val acciones: List<Accion>, val recuerdo: Recuerdo)

    private fun mismos(a: List<String>, b: List<String>): Boolean = a.toSet() == b.toSet()

    /** El nombre de la tanda de los contactos que ya estaban en la agenda y se recordaron sin escribir. */
    fun tandaAdoptada(ms: Long): String = "a$ms"

    /** El nombre de una tanda escrita: cuándo y cuál fue. */
    fun nombreTanda(ms: Long, n: Int): String = "$ms-$n"

    /**
     * Qué escribir para que cada cliente con teléfono esté en la agenda (con la
     * cartera quitada, nada). Un contacto de la app que ya está en la agenda y
     * que el teléfono no recordaba (se borraron los datos de la app) se adopta
     * sin escribir; los repetidos de un cliente se borran.
     */
    fun planear(clientes: List<Cliente>, recuerdo: Recuerdo, agenda: Agenda, gestor: String, ahoraMs: Long): Plan {
        if (recuerdo.quitada) return Plan(emptyList(), recuerdo)
        val acciones = ArrayList<Accion>()
        val nuevo = LinkedHashMap(recuerdo.clientes)
        val porCliente = agenda.nuestros.filter { deEste(it, gestor) }.groupBy { it.clienteId }
        for (c in clientes) {
            val g = recuerdo.clientes[c.id]
            val mios = porCliente[c.id] ?: emptyList()
            val queda = mios.firstOrNull { g != null && it.raw == g.raw } ?: mios.maxByOrNull { it.raw }
            for (otro in mios) if (otro !== queda) acciones.add(Accion.Borrar(c.id, c.numeros, otro.raw))
            if (c.numeros.isEmpty()) {
                // Le quitaron el teléfono: su contacto ya no es de nadie.
                if (queda != null) acciones.add(Accion.Borrar(c.id, c.numeros, queda.raw))
                else if (g != null) nuevo.remove(c.id)
                continue
            }
            val cambio = g != null && !mismos(g.tel, c.numeros)
            val deseados = c.numeros.filter { it !in agenda.propios }
            when {
                deseados.isEmpty() -> when {
                    // Su número nuevo ya está en la agenda del gestor: el contacto de la app sobra.
                    queda != null && cambio -> acciones.add(Accion.Borrar(c.id, c.numeros, queda.raw))
                    queda != null && g == null ->
                        nuevo[c.id] = Guardado(c.numeros, queda.numeros, queda.raw, ahoraMs, tandaAdoptada(ahoraMs), Estado.PENDIENTE)
                    queda != null -> nuevo[c.id] = g!!.copy(raw = queda.raw)
                    else -> nuevo[c.id] = Guardado(c.numeros, emptyList(), 0L, 0L, "",
                        if (g == null || cambio) Estado.PENDIENTE else g.estado)
                }
                queda == null -> acciones.add(Accion.Crear(c.id, c.numeros, c.nombre, deseados))
                g == null -> {
                    if (c.numeros.containsAll(queda.numeros) && queda.numeros.isNotEmpty()) {
                        nuevo[c.id] = Guardado(c.numeros, queda.numeros, queda.raw, ahoraMs, tandaAdoptada(ahoraMs), Estado.PENDIENTE)
                    } else {
                        acciones.add(Accion.Cambiar(c.id, c.numeros, queda.raw, deseados))
                    }
                }
                cambio -> acciones.add(Accion.Cambiar(c.id, c.numeros, queda.raw, deseados))
                g.raw != queda.raw -> nuevo[c.id] = g.copy(raw = queda.raw)
                else -> {}
            }
        }
        return Plan(acciones, Recuerdo(nuevo, recuerdo.quitadaMs))
    }

    /**
     * Lo recordado después de escribir una tanda: `creados` es la clave del
     * cliente → el contacto nuevo (los que no volvieron no quedan guardados y
     * se intentan otra vez en la siguiente revisión).
     */
    fun trasTanda(recuerdo: Recuerdo, tanda: List<Accion>, creados: Map<String, Long>, ms: Long, nombre: String): Recuerdo {
        val out = LinkedHashMap(recuerdo.clientes)
        for (a in tanda) {
            when (a) {
                is Accion.Crear -> {
                    val raw = creados[a.clienteId] ?: continue
                    out[a.clienteId] = Guardado(a.tel, a.numeros, raw, ms, nombre, Estado.PENDIENTE)
                }
                is Accion.Cambiar -> out[a.clienteId] = Guardado(a.tel, a.numeros, a.raw, ms, nombre, Estado.PENDIENTE)
                is Accion.Borrar -> {
                    val g = out[a.clienteId]
                    // Un repetido no toca lo recordado; el suyo sí.
                    if (g == null || g.raw == a.raw || g.raw == 0L) {
                        if (a.tel.isEmpty()) out.remove(a.clienteId)
                        else out[a.clienteId] = Guardado(a.tel, emptyList(), 0L, 0L, "", Estado.PENDIENTE)
                    }
                }
            }
        }
        return Recuerdo(out, recuerdo.quitadaMs)
    }

    // ═════════════════════════════════════════════════════════════════
    // QUIÉN TIENE WHATSAPP
    // ═════════════════════════════════════════════════════════════════

    /**
     * Decide el estado de cada cliente de la cartera con lo que hay en la
     * agenda. Con la cartera quitada, las marcas se quedan como estaban
     * (congelar).
     */
    fun decidir(recuerdo: Recuerdo, clientes: List<Cliente>, agenda: Agenda, ahoraMs: Long): Recuerdo {
        if (recuerdo.quitada) return congelar(recuerdo, clientes)
        val hay = agenda.whatsapp.isNotEmpty()
        // Las tandas que WhatsApp ya revisó: las de un contacto de la app con su contacto de WhatsApp.
        val revisados = recuerdo.clientes.filter { (_, g) -> g.raw != 0L && g.enContacto.any { it in agenda.whatsapp } }
            .map { (id, g) -> id to g.ms }
        val out = LinkedHashMap(recuerdo.clientes)
        for (c in clientes) {
            val g = recuerdo.clientes[c.id] ?: continue
            if (c.numeros.isEmpty()) continue
            val porNumero = c.numeros.map { n ->
                when {
                    n in agenda.whatsapp -> Estado.CON
                    g.raw != 0L && n in g.enContacto -> {
                        val tandaRevisada = revisados.any { (id, ms) -> id != c.id && ms >= g.ms }
                        if (hay && ahoraMs - g.ms >= ESPERA_MS && tandaRevisada) Estado.SIN else Estado.PENDIENTE
                    }
                    n in agenda.propios -> if (hay) Estado.SIN else Estado.PENDIENTE
                    else -> Estado.PENDIENTE
                }
            }
            val e = when {
                porNumero.any { it == Estado.CON } -> Estado.CON
                porNumero.all { it == Estado.SIN } -> Estado.SIN
                else -> Estado.PENDIENTE
            }
            out[c.id] = g.copy(estado = e)
        }
        return Recuerdo(out, recuerdo.quitadaMs)
    }

    /**
     * Cuánto falta (ms) para que el primer contacto de la app que sigue
     * pendiente cumpla sus 15 minutos, para volver a revisar sola; null si no
     * hay ninguno esperando.
     */
    fun proximaRevision(recuerdo: Recuerdo, ahoraMs: Long): Long? {
        if (recuerdo.quitada) return null
        return recuerdo.clientes.values
            .filter { it.raw != 0L && it.estado == Estado.PENDIENTE && ahoraMs - it.ms < ESPERA_MS }
            .minOfOrNull { ESPERA_MS - (ahoraMs - it.ms).coerceAtLeast(0L) }
    }

    /** Con la cartera quitada: las marcas se quedan, salvo la de un cliente cuyo número cambió. */
    fun congelar(recuerdo: Recuerdo, clientes: List<Cliente>): Recuerdo {
        val out = LinkedHashMap(recuerdo.clientes)
        for (c in clientes) {
            val g = out[c.id] ?: continue
            if (!mismos(g.tel, c.numeros) && g.estado != Estado.PENDIENTE) out[c.id] = g.copy(estado = Estado.PENDIENTE)
        }
        return Recuerdo(out, recuerdo.quitadaMs)
    }

    /** «Quitar mis clientes de la agenda»: los contactos se borran, las marcas se quedan. */
    fun quitar(recuerdo: Recuerdo, ahoraMs: Long): Recuerdo {
        val out = LinkedHashMap<String, Guardado>()
        for ((id, g) in recuerdo.clientes) out[id] = g.copy(enContacto = emptyList(), raw = 0L, ms = 0L, tanda = "")
        return Recuerdo(out, ahoraMs.coerceAtLeast(1L))
    }

    /** «Volver a guardar»: la cartera vuelve a la agenda en la siguiente revisión. */
    fun volver(recuerdo: Recuerdo): Recuerdo = Recuerdo(recuerdo.clientes, 0L)

    /**
     * ¿Se marca «Sin WhatsApp»? Solo si lo decidido es de sus números de
     * ahora (si el número cambió y todavía no se revisa, no).
     */
    fun marcado(g: Guardado?, telefono: Any?): Boolean =
        g != null && g.estado == Estado.SIN && mismos(g.tel, numeros(telefono))

    // ═════════════════════════════════════════════════════════════════
    // LO QUE DICE AJUSTES
    // ═════════════════════════════════════════════════════════════════

    data class Resumen(
        val conTelefono: Int,
        val enAgenda: Int,
        val con: Int,
        val sin: Int,
        val porRevisar: Int,
        val hayWhatsApp: Boolean,
        /** Los contactos de la app de esta cartera que hay en la agenda (los que borra «Quitar»). */
        val nuestros: Int,
        val quitada: Boolean,
    )

    fun resumen(recuerdo: Recuerdo, clientes: List<Cliente>, agenda: Agenda?, gestor: String): Resumen {
        var conTel = 0
        var enAgenda = 0
        var con = 0
        var sin = 0
        var pen = 0
        for (c in clientes) {
            if (c.numeros.isEmpty()) continue
            conTel++
            val g = recuerdo.clientes[c.id]
            val guardados = if (g != null && g.raw != 0L) g.enContacto.toSet() else emptySet()
            if (c.numeros.all { it in guardados || (agenda != null && it in agenda.propios) }) enAgenda++
            when {
                g == null -> pen++
                g.estado == Estado.CON -> con++
                // Como la marca (marcado): lo decidido tiene que ser de sus números de ahora.
                g.estado == Estado.SIN && mismos(g.tel, c.numeros) -> sin++
                else -> pen++
            }
        }
        val nuestros = agenda?.nuestros?.count { deEste(it, gestor) } ?: 0
        return Resumen(conTel, enAgenda, con, sin, pen, agenda?.whatsapp?.isNotEmpty() == true, nuestros, recuerdo.quitada)
    }

    /**
     * La línea de la fila de Ajustes: nunca vacía (CLAUDE.md §8). `trabajando`
     * es el paso de una revisión en curso («Guardando en la agenda: tanda 2 de
     * 12…»); `error`, lo que falló la última vez.
     */
    fun estadoFila(permiso: Boolean, r: Resumen?, trabajando: String?, error: String?): String {
        if (!permiso) return "Falta el permiso de contactos: sin él no se sabe quién no tiene WhatsApp. Toca «Permitir»."
        if (r != null && r.quitada) {
            return "Quitaste tus clientes de la agenda. Sin WhatsApp: ${ClientesGala.miles(r.sin)} (las marcas se quedan como estaban)."
        }
        if (!trabajando.isNullOrBlank()) return trabajando
        val antes = if (error.isNullOrBlank()) "" else "No se pudo guardar en la agenda: $error. "
        if (r == null) return antes + "Revisando la agenda…"
        if (r.conTelefono == 0) return antes + "Ningún cliente tiene teléfono de 10 dígitos."
        val agenda = "En la agenda: ${ClientesGala.miles(r.enAgenda)}"
        if (!r.hayWhatsApp) return "$antes$agenda · WhatsApp no ha revisado tu agenda: ábrelo una vez"
        val revisar = if (r.porRevisar > 0) " · Por revisar: ${ClientesGala.miles(r.porRevisar)} (abre WhatsApp una vez)" else ""
        return "$antes$agenda · Sin WhatsApp: ${ClientesGala.miles(r.sin)}$revisar"
    }

    /** La pregunta antes de quitar, con cuántos se van. */
    fun confirmarQuitar(n: Int): String {
        val cuantos = if (n == 1) "el contacto" else "los ${ClientesGala.miles(n)} contactos"
        return "¿Quitar tus clientes de la agenda?\n\nSe borran de este teléfono $cuantos «… (Conv·AU)» que guardó la app. " +
            "Tus otros contactos no se tocan y las marcas de «Sin WhatsApp» se quedan como están.\n\n" +
            "La app ya no los vuelve a guardar hasta que toques «Volver a guardar»."
    }

    /** El aviso al terminar de quitar. */
    fun avisoQuitado(borrados: Int, error: String?): String = when {
        error != null -> "No se pudieron quitar todos (${ClientesGala.miles(borrados)} quitados): $error"
        borrados == 1 -> "Listo: se quitó 1 contacto de la agenda."
        else -> "Listo: se quitaron ${ClientesGala.miles(borrados)} contactos de la agenda."
    }

    /** El paso de una revisión con tandas, para la fila de Ajustes. */
    fun pasoTanda(i: Int, de: Int): String = "Guardando en la agenda: tanda ${i + 1} de $de…"

    /**
     * La fila de Ajustes, en el formato de AjustesContrato (va en «Este
     * teléfono», debajo de Permisos). El botón según el caso: «Permitir» sin
     * permiso; «Quitar» (con su pregunta) si hay contactos de la app (también
     * si al quitar quedaron algunos); «Volver a guardar» con la cartera
     * quitada; si no, ninguno.
     */
    fun fila(permiso: Boolean, r: Resumen?, trabajando: String?, error: String?): Map<String, Any?> {
        val m = linkedMapOf<String, Any?>(
            "tipo" to "fila", "navega" to false, "tocable" to false,
            "clave" to CLAVE_FILA, "icono" to "agenda", "titulo" to TITULO_FILA,
            "sub" to estadoFila(permiso, r, trabajando, error),
        )
        val boton: Map<String, Any?>? = when {
            !permiso -> linkedMapOf("texto" to "Permitir", "clave" to CLAVE_PERMITIR)
            r != null && r.nuestros > 0 -> linkedMapOf("texto" to "Quitar", "clave" to CLAVE_QUITAR, "confirmar" to confirmarQuitar(r.nuestros))
            r != null && r.quitada -> linkedMapOf("texto" to "Volver a guardar", "clave" to CLAVE_VOLVER)
            else -> null
        }
        if (boton != null) m["boton"] = boton
        return m
    }
}
