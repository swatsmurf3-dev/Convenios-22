package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * PegarPax — «Pegar en la PAX» (v533, Gala.PEGAR_EN_PAX)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (19-nov): «¿Hay forma de copiar un texto en mi teléfono y mandarlo a
 * la PAX?»; «donde tenga el cursor o donde tenga seleccionado, quiero una
 * opción aparte»; la opción, «al seleccionar texto».
 *
 * En cualquier app del celular (WhatsApp, notas…), al seleccionar un texto, el
 * menú de Android trae «Pegar en la PAX» (y también sale en «Compartir»):
 * PegarPaxActivity lo deja en Firebase y el lector del Bluebird (LectorBanco)
 * lo pone en la caja que tenga el cursor en la app del banco. Si en esa caja hay
 * texto seleccionado, lo reemplaza; si solo está el cursor, lo inserta ahí, sin
 * borrar lo que ya estaba. Revisa que quedó y contesta.
 *
 *   lecturaPax/pegar   {id, t (el texto), ms}: lo escribe el celular y lo quita
 *                      al recibir la respuesta o si no llega a tiempo.
 *   lecturaPax/pegado  {id, ok, m (lo que se le dice al gestor), ms}: lo escribe
 *                      el Bluebird.
 *
 * EL LECTOR SOLO ESCRIBE EN LA CAJA QUE YA TIENE EL CURSOR: no la busca, no
 * navega, no le da a buscar ni a ningún botón. Sin una caja con el cursor, no
 * escribe nada y lo dice. Sin el Bluebird no hay otro camino: el teclado
 * Bluetooth no escribe bien letras ni acentos.
 *
 * v536 · A LA PRIMERA (Gala.PEGAR_RECONECTAR), con la receta de la v534 para
 * «Mandar a la PAX» (PaxBluebird): se reconecta Firebase al tocar si está
 * desconectado, y a los CONFIRMAR_MS si no confirmó el pedido y dice estar
 * conectado (conexión colgada). A los ESPERA_MS sin respuesta ya no se rinde: el
 * aviso dice «Sigo esperando…» (sigoEsperando) hasta ESPERA_TOTAL_MS, y al final
 * dice si el texto no salió del celular o si el Bluebird no lo tomó (noLoTomo).
 * Un Bluebird con una versión que no sabe pegar no lo va a tomar nunca: con él se
 * rinde a los ESPERA_MS, como antes (alVencer).
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba PegarPaxTest. Ningún texto sale vacío
 * (CLAUDE.md §8).
 */
object PegarPax {

    const val PEDIDO = "pegar"
    const val RESPUESTA = "pegado"

    /**
     * Cuánto espera el celular la respuesta del Bluebird. v536: con Gala.PEGAR_RECONECTAR, a los
     * ESPERA_MS ya no se rinde: avisa que sigue esperando (alVencer).
     */
    const val ESPERA_MS = 8000L

    /** v536 · Sin confirmación de Firebase en esto, se revisa la conexión (como PaxBluebird.CONFIRMAR_MS). */
    const val CONFIRMAR_MS = PaxBluebird.CONFIRMAR_MS

    /**
     * v536 · Cuánto se espera al Bluebird en total antes de rendirse: lo que tarda en reconectar un
     * Bluebird que acaba de despertar (como PaxBluebird.ESPERA_TOTAL_MS). Menos que VIGENCIA_MS: si
     * el Bluebird lo recibe al final, todavía lo pega.
     */
    const val ESPERA_TOTAL_MS = PaxBluebird.ESPERA_TOTAL_MS

    /** Un pedido más viejo que esto contra el último latido del lector ya no se atiende: es de antes. */
    const val VIGENCIA_MS = 60_000L

    /** Desde qué versión el lector del Bluebird sabe pegar texto (su latido, LecturaPax.BUILD_LECTOR). */
    const val DESDE_VERSION = 533

    /** Lo más que se manda de una vez (un comentario largo de la PAX cabe de sobra). */
    const val MAX = 2000

    data class Pedido(val id: String, val texto: String, val ms: Long?)

    data class Respuesta(val id: String, val ok: Boolean, val motivo: String)

    /** El texto listo para mandar, o por qué no se puede (nunca los dos). */
    data class Limpio(val texto: String?, val error: String?)

    /** Lo que queda en la caja y dónde se deja el cursor (al final de lo pegado). */
    data class Combinado(val texto: String, val cursor: Int)

    // ── El texto ─────────────────────────────────────────────────────

    /**
     * Los saltos de línea de Windows o viejos Mac quedan en «\n»; fuera los caracteres de control
     * (menos el salto y el tabulador), y los espacios de las orillas. Vacío o más largo que MAX, no va.
     */
    fun limpiar(crudo: CharSequence?): Limpio {
        val t = crudo?.toString().orEmpty()
            .replace("\r\n", "\n").replace('\r', '\n')
            .filter { it == '\n' || it == '\t' || !Character.isISOControl(it) }
            .trim()
        if (t.isEmpty()) return Limpio(null, VACIO)
        if (t.length > MAX) return Limpio(null, largo(t.length))
        return Limpio(t, null)
    }

    // ── El viaje por Firebase ────────────────────────────────────────

    private fun numero(v: Any?): Long? = when (v) {
        is Number -> v.toLong()
        is String -> v.trim().toLongOrNull()
        else -> null
    }

    private fun mapa(v: Any?): Map<*, *>? = v as? Map<*, *>

    /** Lo que sube el celular (sin la hora: la pone el servidor). */
    fun aPedido(id: String, texto: String): Map<String, Any?> = linkedMapOf("id" to id, "t" to texto)

    /** El pedido de `lecturaPax`, o null si no hay uno que se pueda pegar. */
    fun pedido(valor: Any?): Pedido? {
        val m = mapa(mapa(valor)?.get(PEDIDO)) ?: return null
        val id = (m["id"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val t = limpiar(m["t"] as? String).texto ?: return null
        return Pedido(id, t, numero(m["ms"]))
    }

    /** Lo que sube el Bluebird (sin la hora: la pone el servidor). */
    fun aRespuesta(r: Respuesta): Map<String, Any?> = linkedMapOf("id" to r.id, "ok" to r.ok, "m" to r.motivo)

    fun respuesta(valor: Any?): Respuesta? {
        val m = mapa(mapa(valor)?.get(RESPUESTA)) ?: return null
        val id = (m["id"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val ok = m["ok"] == true
        val motivo = (m["m"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: if (ok) PEGADO else noSePudo(null)
        return Respuesta(id, ok, motivo)
    }

    /** ¿El pedido ya es de antes? (más viejo que VIGENCIA_MS contra el último latido del lector). */
    fun vencido(p: Pedido, lectorMs: Long?): Boolean = p.ms != null && lectorMs != null && p.ms + VIGENCIA_MS < lectorMs

    /** ¿El lector del Bluebird ya sabe pegar texto? */
    fun hayLector(l: LecturaPax.Lector?): Boolean = (PaxBluebird.version(l?.build) ?: 0) >= DESDE_VERSION

    // ── v536 · La espera ─────────────────────────────────────────────

    /** Qué se hace cuando pasan ESPERA_MS sin respuesta del Bluebird. */
    enum class AlVencer { SEGUIR, RENDIRSE }

    /**
     * Con `esperaLarga` (Gala.PEGAR_RECONECTAR) se sigue esperando hasta ESPERA_TOTAL_MS, salvo que
     * el latido diga que el Bluebird trae una versión que no sabe pegar: esa no lo toma nunca y se
     * dice ya (noContesto). Sin latido todavía (el nodo no ha llegado a este celular) se espera:
     * no se sabe. Sin `esperaLarga`, como en la v535: se rinde.
     */
    fun alVencer(lector: LecturaPax.Lector?, esperaLarga: Boolean): AlVencer = when {
        !esperaLarga -> AlVencer.RENDIRSE
        lector != null && !hayLector(lector) -> AlVencer.RENDIRSE
        else -> AlVencer.SEGUIR
    }

    // ── En el Bluebird: la caja ──────────────────────────────────────

    /**
     * Lo pegado sobre lo que ya tiene la caja: si hay texto seleccionado (ini ≠ fin), lo reemplaza;
     * si solo está el cursor, lo inserta ahí; si la caja no dice dónde está el cursor (-1), al final.
     * La letra gris de la pista no cuenta como texto. Posiciones fuera de rango se ajustan a la caja.
     */
    fun combinar(actual: String?, mostrandoPista: Boolean, ini: Int, fin: Int, nuevo: String): Combinado {
        val base = if (mostrandoPista) "" else actual.orEmpty()
        if (ini < 0 || fin < 0) return (base + nuevo).let { Combinado(it, it.length) }
        val a = minOf(ini, fin).coerceIn(0, base.length)
        val b = maxOf(ini, fin).coerceIn(0, base.length)
        return Combinado(base.substring(0, a) + nuevo + base.substring(b), a + nuevo.length)
    }

    private fun normal(t: String?): String = t.orEmpty().replace("\r\n", "\n").replace('\r', '\n')

    /** ¿La caja quedó con lo que se le puso? (los saltos de línea de cualquier tipo cuentan igual). */
    fun quedo(enCaja: String?, esperado: String): Boolean = normal(enCaja) == normal(esperado)

    // ── Los textos ───────────────────────────────────────────────────

    const val NOMBRE = "Pegar en la PAX"
    const val MANDANDO = "Mandando a la PAX…"
    const val PEGADO = "Listo: el texto quedó en la PAX, donde tenías el cursor."
    const val SIN_CURSOR = "En el Bluebird toca la caja donde va el texto (que tenga el cursor) y vuelve a mandarlo."
    const val NO_ES_CAJA = "En el Bluebird el cursor no está en una caja de texto: toca la caja donde va y vuelve a mandarlo."
    const val OTRA_APP = "En el Bluebird está abierta otra app: abre la app del banco en la caja donde va el texto."
    const val SIN_PANTALLA = "El Bluebird no deja ver su pantalla: revisa que esté prendido y desbloqueado."
    const val NO_ACEPTO = "La caja del Bluebird no aceptó el texto."
    const val VACIO = "No hay texto que mandar: selecciona el texto y vuelve a tocar «Pegar en la PAX»."
    const val SIN_GESTOR = "Abre Conv·AU y entra con tu usuario: así sabe a qué Bluebird mandarlo."
    const val SIN_SESION = "Conv·AU no tiene tu sesión abierta en este celular: ábrela, entra y vuelve a intentarlo."
    const val APAGADO = "«Pegar en la PAX» está apagado en esta versión de Conv·AU."

    fun largo(n: Int): String = "El texto tiene ${miles(n)} caracteres; a la PAX van hasta ${miles(MAX)}."

    /** Quedó otra cosa en la caja (por ejemplo, una caja con límite de largo). */
    fun noQuedo(quedaron: Int, esperados: Int): String =
        "En la caja del Bluebird quedaron ${miles(quedaron)} de ${miles(esperados)} caracteres (puede que la caja tenga un límite)."

    /** El Bluebird no contestó a tiempo; con su latido se dice por qué, si se sabe. */
    fun noContesto(l: LecturaPax.Lector?): String = when {
        l == null -> "El Bluebird no contestó. Revisa que tenga internet y el lector prendido en Accesibilidad."
        !hayLector(l) -> "En el Bluebird está " + (l.build.trim().takeIf { it.isNotEmpty() }?.let { "la $it" } ?: "una versión anterior") +
            " de Conv·AU: instálale el APK nuevo para pegar texto."
        else -> "El Bluebird no contestó a tiempo. Revisa que tenga internet y vuelve a intentarlo."
    }

    /**
     * v536 · A los ESPERA_MS, mientras se sigue esperando: si el texto ya salió del celular
     * (`llego`: Firebase lo confirmó) y, si se sabe, cuándo dio señales el Bluebird por última vez.
     */
    fun sigoEsperando(llego: Boolean, lector: LecturaPax.Lector?, zona: java.util.TimeZone): String =
        if (!llego) "El texto todavía no sale de tu celular: estoy reconectando con Firebase. Sigo intentando…"
        else "El texto ya salió de tu celular; el Bluebird todavía no lo toma" + PaxBluebird.ultimaSenal(lector, zona) + ". Sigo esperando…"

    /**
     * v536 · Pasó ESPERA_TOTAL_MS: dónde se quedó. Sin confirmación de Firebase, el texto no salió
     * del celular (la señal del celular); con ella, el Bluebird no lo tomó.
     */
    fun noLoTomo(llego: Boolean, lector: LecturaPax.Lector?, zona: java.util.TimeZone): String {
        val s = (ESPERA_TOTAL_MS / 1000).toString()
        if (!llego) {
            return "El texto no salió de tu celular en $s s: no hay conexión con Firebase. Revisa tu señal y vuelve a mandarlo."
        }
        if (lector == null) {
            return "El texto salió, pero el Bluebird no lo tomó en $s s. Revisa que tenga internet y el lector prendido en Accesibilidad."
        }
        return "El texto salió, pero el Bluebird no lo tomó en $s s" + PaxBluebird.ultimaSenal(lector, zona) +
            ". Revisa que tenga internet y vuelve a mandarlo."
    }

    /** No se pudo pedir o algo falló en el Bluebird, con el motivo (CLAUDE.md §8). */
    fun noSePudo(motivo: String?): String =
        "No se pudo pegar en la PAX (" + (motivo?.trim()?.takeIf { it.isNotEmpty() } ?: "sin detalle") + ")."

    private fun miles(n: Int): String = n.toString().reversed().chunked(3).joinToString(",").reversed()
}
