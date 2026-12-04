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
 * v534 · A LA PRIMERA (Gala.PAX_RECONECTAR). Angel (3-dic): «a veces sale "El
 * Bluebird no contestó" y no manda los datos… debo volver a presionar». Con un
 * equipo recién despertado, Firebase esperaba su turno para reconectar (hasta
 * 30 s) y el celular se rendía a los ESPERA_MS. Ahora se reconecta en el acto
 * (reconectarAlEmpezar, reconectarSinConfirmar), sin el teclado listo se sigue
 * esperando hasta ESPERA_TOTAL_MS (alVencer) y el aviso final dice si el número
 * no salió del celular o si el Bluebird no lo tomó (noLoTomo).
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

    /**
     * v534 · Si Firebase no confirma que recibió el pedido en esto, se revisa la conexión
     * (reconectarSinConfirmar). Da tiempo a una reconexión normal: el saludo seguro y la sesión.
     */
    const val CONFIRMAR_MS = 4000L

    /**
     * v534 · Sin el teclado listo, cuánto se espera al Bluebird en total antes de rendirse: lo que
     * tarda en reconectar un Bluebird que acaba de despertar. Menos que VIGENCIA_MS, para que el
     * Bluebird todavía lo atienda si lo recibe al final.
     */
    const val ESPERA_TOTAL_MS = 30_000L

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

    // ── v534 · La conexión y la espera ──────────────────────────────

    /**
     * Al mandar el pedido (o al despertar el Bluebird): si Firebase no está conectado, se
     * reconecta ya, sin esperar el turno del SDK (hasta 30 s tras un rato dormido).
     */
    fun reconectarAlEmpezar(conectado: Boolean): Boolean = !conectado

    /**
     * A los CONFIRMAR_MS sin que Firebase confirme lo escrito: si dice que está conectado, esa
     * conexión se quedó colgada y se reconecta; si dice que no, ya está reconectando: se le deja.
     */
    fun reconectarSinConfirmar(llego: Boolean, conectado: Boolean): Boolean = !llego && conectado

    /** Qué se hace cuando pasan ESPERA_MS sin respuesta del Bluebird. */
    enum class AlVencer { TECLADO, SEGUIR, RENDIRSE }

    /**
     * Con el teclado Bluetooth listo, va con él (como desde la v508). Sin él, con `esperaLarga`
     * (Gala.PAX_RECONECTAR) se sigue esperando hasta ESPERA_TOTAL_MS; sin ella, se rinde (v533).
     */
    fun alVencer(tecladoListo: Boolean, esperaLarga: Boolean): AlVencer = when {
        tecladoListo -> AlVencer.TECLADO
        esperaLarga -> AlVencer.SEGUIR
        else -> AlVencer.RENDIRSE
    }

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

    /**
     * v544 · Como deja la PAX el número en la caja cuando le pone los guiones: «01-01-08624-0084952» (2-2-5-7,
     * con sus ceros; grabación del 4-dic). null si no son 16 dígitos.
     */
    fun enLaCaja(digitos: String): String? {
        val d = TecladoPax.digitos(digitos)
        if (d.length != 16) return null
        return d.substring(0, 2) + "-" + d.substring(2, 4) + "-" + d.substring(4, 9) + "-" + d.substring(9, 16)
    }

    /** v544 · ¿La caja tiene el número con los guiones de la PAX? (solo con 16 dígitos: si no, no se sabe). */
    fun conGuiones(textoCaja: String?, digitos: String): Boolean {
        val f = enLaCaja(digitos) ?: return false
        return textoCaja?.trim() == f
    }

    /**
     * v544 · Lo que se escribe en la caja, en orden, antes de darle buscar. La PAX le pone los guiones al
     * número que se le escribe, salvo si la caja ya tenía esos mismos dígitos: entonces lo deja sin guiones y
     * al buscar dice «Debes capturar un CU válido» (grabación del 4-dic con el lector v543, al revisar otra
     * vez al mismo cliente). Con el mismo número y sus guiones, nada (solo se busca); con los mismos dígitos
     * sin guiones, primero vaciarla; lo demás, el número, como desde la v508.
     */
    fun aEscribir(textoCaja: String?, digitos: String): List<String> = when {
        conGuiones(textoCaja, digitos) -> emptyList()
        quedoEntero(textoCaja, digitos) -> listOf("", digitos)
        else -> listOf(digitos)
    }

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
    const val SIN_GUIONES = "La PAX no le puso los guiones al número: no le di buscar."

    /** El Bluebird no contestó a tiempo; `conTeclado`: va con el teclado Bluetooth. */
    fun noContesto(conTeclado: Boolean): String =
        if (conTeclado) "El Bluebird no contestó: va con el teclado." else
            "El Bluebird no contestó. Revisa que tenga internet y el lector prendido en Accesibilidad."

    /**
     * v534 · A los ESPERA_MS, mientras se sigue esperando: si el número ya salió del celular
     * (`llego`: Firebase lo confirmó) y, si se sabe, cuándo dio señales el Bluebird por última vez.
     */
    fun sigoEsperando(llego: Boolean, lector: LecturaPax.Lector?, zona: java.util.TimeZone): String =
        if (!llego) "El número todavía no sale de tu celular: estoy reconectando con Firebase. Sigo intentando…"
        else "El número ya salió de tu celular; el Bluebird todavía no lo toma" + ultimaSenal(lector, zona) + ". Sigo esperando…"

    /**
     * v534 · Pasó ESPERA_TOTAL_MS: dónde se quedó. Sin confirmación de Firebase, el número no salió
     * del celular (la señal del celular); con ella, el Bluebird no lo tomó.
     */
    fun noLoTomo(llego: Boolean, lector: LecturaPax.Lector?, zona: java.util.TimeZone): String {
        val s = (ESPERA_TOTAL_MS / 1000).toString()
        if (!llego) {
            return "El número no salió de tu celular en $s s: no hay conexión con Firebase. Revisa tu señal y vuelve a tocar «Mandar a la PAX»."
        }
        if (lector == null) {
            return "El número salió, pero el Bluebird no lo tomó en $s s. Revisa que tenga internet y el lector prendido en Accesibilidad."
        }
        return "El número salió, pero el Bluebird no lo tomó en $s s" + ultimaSenal(lector, zona) +
            ". Revisa que tenga internet y vuelve a tocar «Mandar a la PAX»."
    }

    /** « (lo último que supe de él: 19:22)», o nada si nunca dio señales. v536: también lo usa PegarPax. */
    fun ultimaSenal(lector: LecturaPax.Lector?, zona: java.util.TimeZone): String =
        lector?.let { " (lo último que supe de él: " + LecturaPax.hora(it.ms, zona) + ")" }.orEmpty()

    /** El Bluebird no pudo y va con el teclado. */
    fun conTeclado(motivo: String): String = motivo.trim().ifEmpty { "El Bluebird no pudo." }.let {
        if (it.endsWith(".")) "$it Va con el teclado." else "$it. Va con el teclado."
    }

    /** No se pudo escribir el pedido o algo falló en el Bluebird, con el motivo (CLAUDE.md §8). */
    fun noSePudo(motivo: String?): String =
        "No se pudo mandar por el Bluebird (" + (motivo?.trim()?.takeIf { it.isNotEmpty() } ?: "sin detalle") + ")."
}
