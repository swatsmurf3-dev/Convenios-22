package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * GrabadoraWhatsApp — lo que el celular graba de los chats con tus clientes (v541, Gala.GRABAR_WHATSAPP)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (4-dic): «quiero que hagas un lector como el que se implementó para analizar la
 * aplicación del banco pero ahora también WhatsApp, no toda la aplicación de WhatsApp, sino
 * las conversaciones con los clientes, se puede activar cuando presione el icono de WhatsApp
 * del cliente». Hoy sus mensajes los escribe con ChatGPT: esto es para analizar lo que se
 * manda, cómo contestan los clientes, y mejorar el generador de la app. Y: «la grabadora
 * debe detectar el WhatsApp normal y el WhatsApp Business ya que uso los dos».
 *
 * QUÉ SE GRABA: lo mismo que del banco (GrabadoraPax: cada pantalla con sus nodos tal cual,
 * las ventanas y lo que hace el gestor —toques, lo que escribe o pega, lo que elige y lo que
 * desliza—), pero solo del chat del cliente: el que la app abrió con su botón de WhatsApp
 * (LectorWhatsAppEstado, 10 minutos), en WhatsApp o en Business (ConversacionWhatsApp.PAQUETES),
 * y solo mientras el título del chat es el de ese cliente (ConversacionWhatsApp.esDelCliente).
 * Nada de otro chat, de la lista de chats, de los estados ni de una referencia (su botón no
 * deja anotado ningún chat). Solo lee: nunca toca WhatsApp.
 *
 * LA PUERTA (Puerta): lo que hace el gestor llega antes de saber en qué pantalla quedó. Espera
 * a la pantalla siguiente: si es el chat del cliente, sale lo que pasó en esa misma ventana;
 * si no, se olvida. Cada vez que empieza a grabarse un chat (otro cliente, otra ventana, o
 * volvió después de salir) va antes un renglón «c» con quién es.
 *
 * DÓNDE: en el celular (GrabadoraWhatsAppCelular y GrabadoWhatsApp, lector), no en Firebase:
 * lo graba y lo comparte el mismo teléfono. Un archivo de partes por día, con su cuenta, 30
 * días (GrabadoraPax.GUARDAR_DIAS). «Compartir» en Ajustes → «Chats grabados de WhatsApp».
 * Los archivos llevan el formato del banco y los abre herramientas/registro-pax.py. Trae
 * datos de clientes: nunca va al servidor de mensajes ni al repo (CLAUDE.md §10).
 *
 * Puro (CLAUDE.md §1), con JUnit (GrabadoraWhatsAppTest). Ningún texto sale vacío (§8).
 */
object GrabadoraWhatsApp {

    // ── Dónde vive: en el celular ────────────────────────────────────

    /** La carpeta, dentro de los archivos de la app (no la caché: Android no la borra sola). */
    const val CARPETA = "registro-whatsapp"

    /** Las partes de un día («2026-12-04.partes»): un renglón cada una, tal como van en el archivo para compartir. */
    const val EXT_PARTES = ".partes"

    /** La cuenta de un día («2026-12-04.cuenta», JSON): pantallas, eventos, chats, bytes, partes y lo último. */
    const val EXT_CUENTA = ".cuenta"

    /** Lo último (JSON): la versión de Conv·AU y la de cada WhatsApp que se grabó. */
    const val INFO = "info.json"

    // ═════════════════════════════════════════════════════════════════
    // LA PUERTA: SOLO EL CHAT DEL CLIENTE
    // ═════════════════════════════════════════════════════════════════

    /** Un aviso de WhatsApp que espera a la pantalla siguiente, con la ventana de Android donde pasó. */
    class Aviso(val ventana: Int, val evento: GrabadoraPax.Evento)

    /** El chat que se graba: de qué cliente (su clave en Conv·AU), en qué ventana y con qué título. */
    data class Chat(val clave: String, val ventana: Int, val titulo: String)

    /** Lo que sale con una pantalla del chat del cliente: si ahí empieza a grabarse y lo que hizo el gestor en esa ventana. */
    class Paso(val empieza: Boolean, val eventos: List<GrabadoraPax.Evento>)

    /** Cuántos avisos esperan como mucho a su pantalla (de más, se van los más viejos). */
    const val MAX_AVISOS = 200

    /** La puerta de la grabación. La usa un solo hilo (el principal, en LectorWhatsApp). */
    class Puerta {
        private val avisos = ArrayList<Aviso>()
        private var chat: Chat? = null

        /** Cuántos esperan (para las pruebas). */
        val esperando: Int get() = avisos.size

        /**
         * Lo que hizo el gestor o una ventana que se abrió. Lo escrito seguido en la misma caja
         * queda en lo último: cada letra que teclea trae el texto entero hasta ahí.
         */
        fun aviso(a: Aviso) {
            val ultimo = avisos.lastOrNull()
            if (ultimo != null && a.evento.tipo == GrabadoraPax.Tipo.TEXTO && ultimo.evento.tipo == GrabadoraPax.Tipo.TEXTO &&
                ultimo.ventana == a.ventana && ultimo.evento.id == a.evento.id
            ) {
                avisos[avisos.size - 1] = a
            } else {
                avisos.add(a)
            }
            while (avisos.size > MAX_AVISOS) avisos.removeAt(0)
        }

        /**
         * La pantalla que se leyó. `visto`: el chat del cliente que está en ella, o null si es otra
         * cosa (otro chat, la lista de chats, un menú, otra app) o no se pudo saber. null = no se
         * graba nada y lo que esperaba se olvida; si es su chat, lo que se graba antes de la pantalla.
         */
        fun pantalla(visto: Chat?): Paso? {
            if (visto == null) {
                olvidar()
                return null
            }
            val empieza = visto != chat
            chat = visto
            val eventos = avisos.filter { it.ventana == visto.ventana }.map { it.evento }
            avisos.clear()
            return Paso(empieza, eventos)
        }

        /** Ya no se espera ningún chat (pasaron los 10 minutos) o se salió de él: lo pendiente se olvida. */
        fun olvidar() {
            avisos.clear()
            chat = null
        }
    }

    // ═════════════════════════════════════════════════════════════════
    // EL RENGLÓN DEL CHAT
    // ═════════════════════════════════════════════════════════════════

    /**
     * El renglón con que empieza la grabación del chat de un cliente:
     * c = {k, t, pk (WhatsApp o Business), cl (su clave en Conv·AU), n (su nombre), ti (el título del chat)}.
     */
    fun renglonChat(t: Long, pk: String, clave: String, nombre: String, titulo: String): String {
        val m = linkedMapOf<String, Any?>("k" to "c", "t" to t, "pk" to pk, "cl" to clave)
        if (nombre.isNotBlank()) m["n"] = nombre.trim()
        if (titulo.isNotBlank()) m["ti"] = titulo.trim()
        return JsonPuro.escribir(m)
    }

    private const val INICIO_CHAT = "{\"k\":\"c\""

    /** Cuántos chats empiezan en los renglones de una parte. */
    fun chatsEn(texto: String): Int {
        var n = 0
        for (r in texto.split('\n')) if (r.startsWith(INICIO_CHAT)) n++
        return n
    }

    // ═════════════════════════════════════════════════════════════════
    // LA CUENTA DE CADA DÍA Y LO ÚLTIMO
    // ═════════════════════════════════════════════════════════════════

    /** La cuenta de un día con una parte más (`antes`: lo que había, o null). `tope`: hoy ya llegó a su tope. */
    fun sumarCuenta(antes: Any?, p: GrabadoraPax.Parte, bytes: Int, ms: Long, tope: Boolean): Map<String, Any?> {
        val a = antes as? Map<*, *>
        val m = linkedMapOf<String, Any?>(
            "pantallas" to num(a?.get("pantallas")) + p.pantallas,
            "eventos" to num(a?.get("eventos")) + p.eventos,
            "chats" to num(a?.get("chats")) + chatsEn(p.texto),
            "bytes" to num(a?.get("bytes")) + bytes,
            "partes" to num(a?.get("partes")) + 1,
            "ultimo" to ms,
        )
        if (tope || a?.get("tope") == true) m["tope"] = true
        return m
    }

    /**
     * Lo último: la versión de Conv·AU y la de cada WhatsApp que se ha grabado (las dos, si usa las
     * dos). `apps`: la app y su versión, de las que vio la grabadora; lo de antes se conserva.
     */
    fun sumarInfo(antes: Any?, build: String, apps: Map<String, String>, ms: Long): Map<String, Any?> {
        val todas = LinkedHashMap<String, Any?>()
        ((antes as? Map<*, *>)?.get("apps") as? Map<*, *>)?.forEach { (k, v) ->
            if (k is String && k.isNotBlank() && v != null) todas[k] = v.toString()
        }
        for ((pk, version) in apps) if (pk.isNotBlank()) todas[pk] = version.ifBlank { "sin dato" }
        return linkedMapOf("b" to build, "apps" to todas, "ultimo" to ms)
    }

    /** El día de un archivo de la carpeta («2026-12-04.partes» → «2026-12-04»), o null si no es de un día. */
    fun diaDeArchivo(nombre: String, ext: String): String? {
        if (!nombre.endsWith(ext)) return null
        val d = nombre.removeSuffix(ext)
        return if (GrabadoraPax.numeroDeDia(d) != null) d else null
    }

    /** Lo que hay en el celular. */
    data class Resumen(val dias: Int, val chats: Long, val pantallas: Long, val bytes: Long, val ultimoMs: Long?, val topeHoy: Boolean)

    /** `cuentas`: cada día con su cuenta (lo leído de su .cuenta). null si no hay ningún día. */
    fun resumen(cuentas: Map<String, Any?>, hoy: String): Resumen? {
        var n = 0
        var chats = 0L
        var pantallas = 0L
        var bytes = 0L
        var ultimo: Long? = null
        var topeHoy = false
        for ((dia, v) in cuentas) {
            val m = v as? Map<*, *> ?: continue
            n++
            chats += num(m["chats"])
            pantallas += num(m["pantallas"])
            bytes += num(m["bytes"])
            val u = (m["ultimo"] as? Number)?.toLong()
            if (u != null && (ultimo == null || u > ultimo)) ultimo = u
            if (dia == hoy && m["tope"] == true) topeHoy = true
        }
        return if (n == 0) null else Resumen(n, chats, pantallas, bytes, ultimo, topeHoy)
    }

    private fun num(v: Any?): Long = (v as? Number)?.toLong() ?: 0L

    // ═════════════════════════════════════════════════════════════════
    // LA FILA DE AJUSTES
    // ═════════════════════════════════════════════════════════════════

    const val CLAVE_FILA = "grabadoWhatsApp"
    const val CLAVE_COMPARTIR = "grabadoWhatsAppCompartir"
    const val TITULO_FILA = "Chats grabados de WhatsApp"
    const val ICONO = "grabadoWhatsApp"
    const val ASUNTO = "Los chats con mis clientes que grabó Conv·AU"

    const val AVISO_JUNTANDO = "Juntando los chats grabados… en un momento se abre el menú para mandarlos."
    const val AVISO_YA_JUNTANDO = "Ya los estoy juntando: en un momento se abre el menú para mandarlos."
    const val AVISO_NADA = "Todavía no hay ningún chat grabado: se graba el de cada cliente que abres con su botón de WhatsApp."
    const val LISTO =
        "Listo para grabar: se graba el chat de cada cliente que abres con su botón de WhatsApp, en WhatsApp o en Business."
    const val APAGADO =
        "Está apagado «Conv·AU · WhatsApp» (Ajustes del teléfono → Accesibilidad): sin él no se graba ningún chat."

    /**
     * La fila «Chats grabados de WhatsApp» (debajo de la del Bluebird), con la forma de las demás.
     * null = no va: el lector de WhatsApp nunca se ha prendido en este teléfono y no hay nada
     * grabado (un gestor que no lo usa no la ve). «Compartir» solo cuando hay algo que mandar.
     *  · `prendido`: «Conv·AU · WhatsApp» está prendido en Accesibilidad.
     *  · `usado`: se prendió alguna vez en este teléfono (si Android lo apaga, la fila lo dice).
     */
    fun fila(r: Resumen?, prendido: Boolean, usado: Boolean, errorLectura: String?, ahoraMs: Long, desfaseMs: Int): Map<String, Any?>? {
        val sub = subtitulo(r, prendido, usado, errorLectura, ahoraMs, desfaseMs) ?: return null
        val m = linkedMapOf<String, Any?>(
            "tipo" to "fila", "navega" to false, "tocable" to false,
            "clave" to CLAVE_FILA, "icono" to ICONO, "titulo" to TITULO_FILA, "sub" to sub,
        )
        if (r != null && r.bytes > 0) m["boton"] = linkedMapOf("texto" to GrabadoraPax.BOTON, "clave" to CLAVE_COMPARTIR)
        return m
    }

    private fun subtitulo(r: Resumen?, prendido: Boolean, usado: Boolean, errorLectura: String?, ahoraMs: Long, desfaseMs: Int): String? {
        if (r != null && r.bytes > 0) {
            val partes = mutableListOf(
                r.dias.toString() + (if (r.dias == 1) " día" else " días"),
                GrabadoraPax.miles(r.chats) + (if (r.chats == 1L) " chat" else " chats"),
                GrabadoraPax.miles(r.pantallas) + (if (r.pantallas == 1L) " pantalla" else " pantallas"),
                GrabadoraPax.tamano(r.bytes),
            )
            r.ultimoMs?.let { partes.add("lo último: " + GrabadoraPax.cuando(it, ahoraMs, desfaseMs)) }
            var s = partes.joinToString(" · ")
            if (r.topeHoy) s += ". Hoy llegó a su tope: lo demás de hoy ya no se grabó"
            s += "."
            if (!prendido) s += " $APAGADO"
            return s
        }
        if (errorLectura != null) return "No se pudo leer lo grabado: " + errorLectura.ifBlank { "sin detalle" } + "."
        if (prendido) return LISTO
        if (usado) return APAGADO
        return null
    }

    // ═════════════════════════════════════════════════════════════════
    // EL ARCHIVO PARA COMPARTIR
    // ═════════════════════════════════════════════════════════════════

    /**
     * Con lo que empieza el nombre de cada archivo (y su copia en Descargas › Convenios). Distinto del
     * del Bluebird: cada «Compartir» borra solo la copia anterior de lo suyo.
     */
    const val PREFIJO_ARCHIVO = "registro-whatsapp-"

    /** «registro-whatsapp-2026-12-04-1.txt». */
    fun nombreArchivo(generadoMs: Long, desfaseMs: Int, numero: Int): String =
        PREFIJO_ARCHIVO + GrabadoraPax.diaDe(generadoMs, desfaseMs) + "-" + numero + ".txt"

    /** El aviso cuando no se pudo juntar lo grabado: en qué paso y el dato. */
    fun avisoNoSeJunto(paso: String, error: String): String =
        "No se pudieron juntar los chats grabados (" + paso.ifBlank { "sin paso" } + "): " + error.ifBlank { "sin detalle" } + "."

    /** El encabezado de cada archivo: de qué es, qué se graba y cómo se lee. `info`: lo de INFO. */
    fun encabezado(numero: Int, generadoMs: Long, desfaseMs: Int, appVersion: String, gestor: String, info: Any?, dias: List<String>): String {
        val i = info as? Map<*, *>
        val apps = (i?.get("apps") as? Map<*, *>)?.entries
            ?.filter { it.key != null && it.value != null }
            ?.joinToString(" · ") { it.key.toString() + " versión " + it.value.toString() }
            ?.takeIf { it.isNotBlank() } ?: "sin dato"
        val rango = if (dias.isEmpty()) "ninguno" else dias.first() + " a " + dias.last() + " (" + dias.size + ")"
        return listOf(
            "CONVAU · LOS CHATS CON TUS CLIENTES QUE GRABÓ EL CELULAR (WHATSAPP Y BUSINESS) · formato ${GrabadoraPax.FORMATO} · archivo $numero",
            "Generado: " + GrabadoraPax.diaDe(generadoMs, desfaseMs) + " " + GrabadoraPax.horaDe(generadoMs, desfaseMs) +
                " · Conv·AU " + appVersion.ifBlank { "sin dato" } + " · gestor " + gestor.ifBlank { "sin dato" },
            "WhatsApp: $apps",
            "Días grabados: $rango",
            "Qué se graba: solo el chat del cliente que abriste con su botón de WhatsApp en Conv·AU (durante " +
                LectorWhatsAppEstado.MINUTOS + " minutos), en WhatsApp o en Business, y solo mientras el título del chat es " +
                "el de ese cliente. Nunca otro chat, la lista de chats ni una referencia.",
            GrabadoraPax.COMO_SE_LEE,
            "Renglones: c = empieza el chat de un cliente (pk: la app, cl: su clave en Conv·AU, n: su nombre, " +
                "ti: el título del chat) · " + GrabadoraPax.RENGLONES,
            GrabadoraPax.BANDERAS,
            "No se graba lo escrito en contraseñas o NIP; de una tarjeta, solo los últimos 4.",
            "---",
        ).joinToString("\n") + "\n"
    }
}
