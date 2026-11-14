package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * PaxBluebird — «Mandar a la PAX» por el Bluebird (v508, Gala.PAX_POR_BLUEBIRD)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (14-nov): con el teclado Bluetooth, «Mandar a la PAX» «a veces no pone
 * el número correcto o entero… y es un poco lento a veces». Sus fotos de
 * «Búsqueda de clientes» en el Bluebird lo explican: al primer dígito la app
 * del banco cambia al teclado de números, y en ese cambio se pierden teclas.
 * Ahora el número viaja por Firebase y el lector del Bluebird (LectorBanco) lo
 * pone completo y de una vez en la caja «Nombre o C.U.», revisa que quedó
 * entero y le da buscar. PLAN-GALA.md §55.
 *
 *   lecturaPax/teclear   {id, n (los dígitos), ms}: lo escribe el celular al
 *                        tocar «Mandar a la PAX» y lo quita al recibir la
 *                        respuesta o si no llega a tiempo (ESPERA_MS).
 *   lecturaPax/tecleado  {id, ok, b (le dio buscar), k (que vaya con el
 *                        teclado), m (lo que se le dice al gestor), ms}: lo
 *                        escribe el Bluebird.
 *
 * EL LECTOR SOLO ESCRIBE AHÍ: en la caja de «Búsqueda de clientes», que el
 * gestor tiene abierta en el Bluebird, lo mismo que hacía el teclado. No
 * navega ni toca nada más; si la pantalla no es esa, no escribe y lo dice.
 * Sin respuesta a tiempo, o si la caja no acepta el número, va con el teclado
 * Bluetooth como antes (si ya está conectado a la PAX).
 *
 * Solo con un lector que lo sabe hacer (su latido dice v508 o más): un gestor
 * sin Bluebird sigue con el teclado, sin esperar a nadie.
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba PaxBluebirdTest. Ningún texto sale
 * vacío (CLAUDE.md §8).
 */
object PaxBluebird {

    const val PEDIDO = "teclear"
    const val RESPUESTA = "tecleado"

    /** Cuánto espera el celular la respuesta del Bluebird antes de ir con el teclado. */
    const val ESPERA_MS = 8000L

    /** Tras darle buscar, cuánto espera el Bluebird para ver si la pantalla cambió. */
    const val VER_BUSQUEDA_MS = 1800L

    /** Un pedido más viejo que esto contra el último latido del lector ya no se atiende: es de antes. */
    const val VIGENCIA_MS = 60_000L

    /** Desde qué versión el lector del Bluebird sabe escribir el número. */
    const val DESDE_VERSION = 508

    data class Pedido(val id: String, val digitos: String, val ms: Long?)

    data class Respuesta(
        val id: String,
        val ok: Boolean,
        val buscado: Boolean,
        val conTeclado: Boolean,
        val motivo: String,
    )

    private fun numero(v: Any?): Long? = when (v) {
        is Number -> v.toLong()
        is String -> v.trim().toLongOrNull()
        else -> null
    }

    private fun mapa(v: Any?): Map<*, *>? = v as? Map<*, *>

    /** Lo que sube el celular (sin la hora: la pone el servidor). */
    fun aPedido(id: String, digitos: String): Map<String, Any?> = linkedMapOf("id" to id, "n" to digitos)

    fun pedido(valor: Any?): Pedido? {
        val m = mapa(mapa(valor)?.get(PEDIDO)) ?: return null
        val id = (m["id"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val n = TecladoPax.digitos(m["n"]?.toString()).takeIf { it.isNotEmpty() } ?: return null
        return Pedido(id, n, numero(m["ms"]))
    }

    /** Lo que sube el Bluebird (sin la hora: la pone el servidor). */
    fun aRespuesta(r: Respuesta): Map<String, Any?> =
        linkedMapOf("id" to r.id, "ok" to r.ok, "b" to r.buscado, "k" to r.conTeclado, "m" to r.motivo)

    fun respuesta(valor: Any?): Respuesta? {
        val m = mapa(mapa(valor)?.get(RESPUESTA)) ?: return null
        val id = (m["id"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val ok = m["ok"] == true
        val motivo = (m["m"] as? String)?.trim()?.takeIf { it.isNotEmpty() }
            ?: if (ok) ESCRITO_SIN_BUSCAR else noSePudo(null)
        return Respuesta(id, ok, m["b"] == true, m["k"] == true, motivo)
    }

    /** ¿El pedido ya es de antes? (más viejo que VIGENCIA_MS contra el último latido del lector). */
    fun vencido(p: Pedido, lectorMs: Long?): Boolean = p.ms != null && lectorMs != null && p.ms + VIGENCIA_MS < lectorMs

    /** «v508» → 508; null si no se entiende. */
    fun version(build: String?): Int? = Regex("(\\d+)").find(build.orEmpty())?.groupValues?.get(1)?.toIntOrNull()

    /** ¿Hay un lector en el Bluebird que sepa escribir el número? (si no, directo con el teclado). */
    fun hayLector(l: LecturaPax.Lector?): Boolean = (version(l?.build) ?: 0) >= DESDE_VERSION

    // ── En el Bluebird: la pantalla y la caja ────────────────────────

    /** ¿Es «Búsqueda de clientes»? Por su título o por la caja «Nombre o C.U.». */
    fun esBusqueda(textos: List<String>): Boolean {
        val todo = textos.joinToString(" | ") { LecturaPax.normal(it) }
        return todo.contains("busqueda de clientes") || todo.contains("nombre o c.u")
    }

    /** Una caja donde se puede escribir: lo que tiene, su pista (la letra gris) y si tiene el cursor. */
    data class Caja(val texto: String?, val pista: String?, val enfocada: Boolean)

    private fun esLaDelBanco(c: Caja): Boolean =
        LecturaPax.normal(c.pista).contains("nombre o c") || LecturaPax.normal(c.texto).contains("nombre o c")

    /** Cuál caja: la de «Nombre o C.U.»; si no, la que tiene el cursor; si no, la única. null si no se sabe. */
    fun elegirCaja(cajas: List<Caja>): Int? {
        if (cajas.isEmpty()) return null
        cajas.indexOfFirst { esLaDelBanco(it) }.takeIf { it >= 0 }?.let { return it }
        cajas.indexOfFirst { it.enfocada }.takeIf { it >= 0 }?.let { return it }
        return if (cajas.size == 1) 0 else null
    }

    /** ¿La caja tiene el número entero? (solo los dígitos: la app puede ponerle espacios o guiones). */
    fun quedoEntero(textoCaja: String?, digitos: String): Boolean =
        digitos.isNotEmpty() && TecladoPax.digitos(textoCaja) == digitos

    /** ¿Le dio buscar? La pantalla cambió después de pedirlo (salieron resultados, el cliente u otra pantalla). */
    fun yaBusco(antes: List<String>, despues: List<String>): Boolean = antes.toSet() != despues.toSet()

    // ── Los textos ───────────────────────────────────────────────────

    const val ESCRITO = "La PAX tiene el número completo y ya buscó al cliente."
    const val ESCRITO_SIN_BUSCAR = "La PAX tiene el número completo: toca buscar en el Bluebird."
    const val NO_ES_BUSQUEDA = "En el Bluebird abre «Búsqueda de clientes» y vuelve a tocar «Mandar a la PAX»."
    const val OTRA_APP = "En el Bluebird está abierta otra app: abre la app del banco en «Búsqueda de clientes»."
    const val SIN_PANTALLA = "El Bluebird no deja ver su pantalla: revisa que esté prendido y desbloqueado."
    const val SIN_CAJA = "No encontré la caja «Nombre o C.U.» en el Bluebird."
    const val NO_ACEPTO = "La caja del Bluebird no aceptó el número."
    const val NO_QUEDO = "El número no quedó entero en la caja del Bluebird."

    /** El Bluebird no contestó a tiempo; `conTeclado`: va con el teclado Bluetooth. */
    fun noContesto(conTeclado: Boolean): String =
        if (conTeclado) "El Bluebird no contestó: va con el teclado." else
            "El Bluebird no contestó. Revisa que tenga internet y el lector prendido en Accesibilidad."

    /** El Bluebird no pudo y va con el teclado. */
    fun conTeclado(motivo: String): String = motivo.trim().ifEmpty { "El Bluebird no pudo." }.let {
        if (it.endsWith(".")) "$it Va con el teclado." else "$it. Va con el teclado."
    }

    /** No se pudo escribir el pedido o algo falló en el Bluebird, con el motivo (CLAUDE.md §8). */
    fun noSePudo(motivo: String?): String =
        "No se pudo mandar por el Bluebird (" + (motivo?.trim()?.takeIf { it.isNotEmpty() } ?: "sin detalle") + ")."
}
