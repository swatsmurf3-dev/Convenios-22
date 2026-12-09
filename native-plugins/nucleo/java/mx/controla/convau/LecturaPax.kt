package mx.controla.convau

import java.text.Normalizer
import java.util.Calendar
import java.util.TimeZone
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * ═══════════════════════════════════════════════════════════════════
 * LecturaPax — lo que el Bluebird lee de la app del banco (v503, Gala.LECTOR_BANCO)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (13-nov): «Es muy tardado así» (teclear lo que dice la PAX) y «lo que
 * quiero evitar, estar tome y tome fotos». La PAX ahora es una Bluebird SP60 a
 * la que sí le puede instalar apps. Conv·AU, instalada también ahí, lee con un
 * servicio de accesibilidad (LectorBanco) las pantallas de la app del banco y lo
 * manda por Firebase a la ficha del cliente en su celular. La app del banco no
 * deja capturar su pantalla (FLAG_SECURE), pero la accesibilidad lee el TEXTO,
 * no la imagen. PLAN-GALA.md §50.
 *
 * LAS PANTALLAS (las fotos de Angel del 13-nov). Todas llevan arriba la barra de
 * pasos «Prepárate · En ruta · Localiza · Contacta · Cobra»: esa es la firma de
 * la app del banco (PASOS) y sin ella no se lee nada, venga de la app que venga.
 *   · Pago sugerido: el sugerido grande, atraso, moratorios y, abajo, «Pago
 *     requerido Cobra $971» y «Pago para liquidar $12,461».
 *   · Pago requerido: el requerido grande, atraso, moratorios y el de liquidar.
 *   · Planes de pago · «Explica el problema del atraso» (solo con campaña):
 *     saldo atrasado, moratorios, pago semanal y «Pago sugerido para hoy».
 *   · Planes de pago · «El mejor plan para …» (solo con campaña): el nombre del
 *     plan, inicial, semanal, promoción, plazo y «Total a pagar con el plan».
 *     v534: el mismo plan con el encabezado gris dice «Plan para diferir el
 *     atraso en pagos» en lugar de «El mejor plan para …» (fotos de Angel del 3-dic).
 *
 * CÓMO SE EMPAREJA CADA ETIQUETA CON SU CIFRA, sin depender del orden en que
 * Android entrega los textos: con las cajas de cada texto en pantalla (Texto),
 * la cifra que está a la derecha en el mismo renglón o justo debajo en la misma
 * columna; gana la más cercana y cada cifra se usa una vez (así el título de
 * arriba no le roba la cifra a la etiqueta verde). Sin cajas (las pruebas), en
 * orden: cada cifra va a la etiqueta más vieja que la espera.
 *
 * VARIAS PANTALLAS SIN FALLAS ENTRE UNA Y OTRA: cada pantalla se guarda aparte
 * en Firebase (`lecturaPax/pantallas/<clave>`, con la hora del servidor) y el
 * celular junta las que llegaron desde que tocó «Leer de la PAX» o «Mandar a la
 * PAX» en la ficha de ESE cliente (`lecturaPax/sesion`). Ir y volver entre
 * pantallas no borra nada: la más nueva de cada cifra gana.
 *
 * NO SE GUARDA: la promoción (lo que se ahorra; CLAUDE.md §11: nunca en los
 * mensajes) ni «Pagos atrasados» (los mensajes van en días, no en periodos). El
 * nombre que sale en el plan solo sirve para avisar si no coincide con el
 * cliente. En la v503 nada de esto se guardaba en el cliente: solo se veía.
 * v506 (Gala.GUARDAR_LECTURA): el requerido y el sugerido se guardan en el
 * cliente con la fecha de hoy (aGuardar); la campaña, todavía no.
 * v536 (Gala.TARJETA_DEL_BANCO): también las demás cifras (`cifrasPax`) y la
 * campaña (`campanaPax`, sin la promoción ni el nombre del plan), para que la
 * ficha las enseñe después (TarjetaBanco). Y se guarda sin la ficha a la vista
 * (Gala.GUARDAR_EN_FONDO, juntarEnFondo, GuardarLectura).
 *
 * v506 · LA APP DEL BANCO REAL (com.bancoazteca.cobranzamovil, 13-nov) no deja
 * ver su barra de pasos a la accesibilidad: el lector la reconoce por sus
 * etiquetas (firmaSinBarra). Su aviso «El cliente no tiene planes de pago
 * disponibles» es la pantalla SIN_PLANES (sin campaña).
 *
 * v542 · «PLANES DE PAGO 0 DISPONIBLES» (Gala.LISTA_CAMPANAS, `otraCantidad`): en
 * «Pago de otra cantidad», el renglón de los planes (#tvSiguienteOpcion) en 0
 * también es SIN_PLANES. Con 0 Angel ya no abre la lista, así que el aviso de
 * arriba casi nunca sale (grabación del 4-dic). Con 1 o más, esa pantalla no se
 * lee. PLAN-GALA.md §67.
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba LecturaPaxTest. Ningún texto sale vacío
 * (CLAUDE.md §8).
 */
object LecturaPax {

    /** El nodo de Firebase: `lecturaPax/{sesion, pantallas/<clave>, lector}`. Necesita su regla. */
    const val NODO = "lecturaPax"
    const val SESION = "sesion"
    const val PANTALLAS = "pantallas"
    const val LECTOR = "lector"

    /** Cuánto dura la lectura de un cliente desde que se tocó «Leer de la PAX» o «Mandar a la PAX». */
    const val SESION_MS = 15 * 60 * 1000L

    /** Después del último aviso de la pantalla, lo que se espera para leerla: los avisos llegan en ráfaga. */
    const val ESPERA_LEER_MS = 400L

    /**
     * v505 · Pero sin esperar más que esto desde el primer aviso de la ráfaga: una pantalla que no
     * deja de moverse también se lee, y la última versión de la pantalla siempre se lee (la v503
     * tiraba los avisos que llegaban seguidos y podía quedarse con la pantalla a medio armar).
     */
    const val MAX_ESPERA_MS = 1500L

    /** v505 · El lector cuenta lo que ve (`lector`) cada tanto, aunque no reconozca nada. */
    const val LATIDO_MS = 15_000L

    /**
     * v505 · La versión del lector: si el Bluebird trae otra, la ficha pide instalarle el APK nuevo.
     * v506: el aviso «no tiene planes de pago» lo reconoce el lector. v508: escribe el número de
     * «Mandar a la PAX» (PaxBluebird.DESDE_VERSION). v533: pega el texto de «Pegar en la PAX»
     * (PegarPax.DESDE_VERSION). v534: reconecta Firebase al prenderse la pantalla
     * (Gala.PAX_RECONECTAR) y lee el nombre del plan de encabezado gris. v538: graba la app del
     * banco (Gala.GRABAR_PAX, GrabadoraPax). v539: la graba desde la primera pantalla, sin esperar
     * a reconocerla (GrabadoraPax.PAQUETE_BANCO). v542: «Planes de pago 0 disponibles» es sin campaña
     * (Gala.LISTA_CAMPANAS). v543: revisa las campañas solo, un cliente a la vez (RecorridoPax,
     * Gala.REVISAR_CAMPANAS). v544: toca los botones de la PAX aunque Android los dé «editables» y no
     * busca un número sin guiones (RecorridoPax.esCaja, PaxBluebird.aEscribir). v545: con el aviso «no puedes
     * recibir abonos», vuelve a abrir al cliente hasta 4 veces (RecorridoPax.REINTENTOS_BLOQUEO). v546: sigue
     * por «Pago Comprometido» y por los avisos de cobertura, de rango y de plazos (RecorridoPax). v552: toca
     * «Planes de pago 0 disponibles» y, con «Atraso $0», no abre los planes (RecorridoPax.TOCAR_CERO_PLANES,
     * AL_CORRIENTE_SIN_PLANES). v553: no se traba en «Planes de pago» vacía (RecorridoPax.RECONOCER_PLANES_VACIA).
     * v555: cierra con «Cancelar» los avisos que no conocía y espera «No tienes conexión a internet»
     * (RecorridoPax.CERRAR_AVISOS, ESPERAR_SIN_INTERNET).
     */
    const val BUILD_LECTOR = "v555"

    /** Topes al recorrer una pantalla: textos que se toman y nodos que se visitan. */
    const val MAX_TEXTOS = 300
    const val MAX_NODOS = 3000

    /** Tope del texto crudo que se sube de cada pantalla (para «Copiar lo leído»). */
    const val MAX_CRUDO = 4000

    /** La firma de la app del banco: la barra de pasos de arriba, en todas sus pantallas. */
    val PASOS = listOf("Prepárate", "En ruta", "Localiza", "Contacta", "Cobra")

    /**
     * v505 · Con cuántos pasos de la barra ya se sabe que es la app del banco: uno puede venir
     * cortado o escrito distinto.
     */
    const val PASOS_FIRMA = 4

    /** v505 · Apps que el lector no lee nunca, aunque digan las mismas palabras (los chats con los clientes). */
    val NO_SE_LEEN = setOf(
        "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "com.facebook.orca",
        "com.google.android.apps.messaging", "com.samsung.android.messaging", "com.android.mms",
    )

    /** v505 · Donde el lector deja lo último que vio de una pantalla que parece del banco y no reconoció. */
    const val VISTO = "visto"

    enum class Pantalla(val clave: String, val nombre: String) {
        SUGERIDO("sugerido", "Pago sugerido"),
        REQUERIDO("requerido", "Pago requerido"),
        ATRASO("atraso", "Explica el atraso"),
        PLAN("plan", "Plan de campaña"),

        /** v506 · El aviso «El cliente no tiene planes de pago disponibles»: sin campaña. */
        SIN_PLANES("sinplanes", "Sin planes de pago"),
    }

    /** v506 · Lo que dice el aviso de la app del banco cuando el cliente no tiene campaña. */
    private const val SIN_PLANES_FRASE = "no tiene planes de pago"

    /** v542 · El título de «Pago de otra cantidad», ya normalizado (el texto entero, no «Ir a Pago de otra cantidad»). */
    private const val OTRA_CANTIDAD = "pago de otra cantidad"

    /** v542 · Su renglón «Planes de pago 2 disponibles» (en un texto o partido en dos). */
    private val PLANES_DISPONIBLES = Regex("planes de pago(?: \\|)? (\\d{1,2})(?: \\|)? disponibles?")

    // Las cifras: claves en Firebase y en lo juntado.
    const val REQUERIDO = "requerido"
    const val SUGERIDO = "sugerido"
    const val ATRASO = "atraso"
    const val MORATORIOS = "moratorios"
    const val LIQUIDAR = "liquidar"
    const val SEMANAL = "semanal"
    private const val PLAN_INICIAL = "inicial"
    private const val PLAN_SEMANAL = "planSemanal"
    private const val PLAN_TOTAL = "total"
    private const val PLAZO = "plazo"

    /** Se lee para no desacomodar las columnas del plan, pero no se guarda (CLAUDE.md §11). */
    private const val PROMOCION = "promocion"

    /** Un texto de la pantalla y su caja (en píxeles de pantalla; todo en 0 = sin caja). */
    data class Texto(val t: String, val izq: Int = 0, val arriba: Int = 0, val der: Int = 0, val abajo: Int = 0) {
        val conCaja: Boolean get() = der > izq && abajo > arriba
    }

    /** El plan de la campaña tal cual lo muestra el banco. */
    data class Plan(
        val nombre: String?,
        val inicial: Long?,
        val semanal: Long?,
        val total: Long?,
        val plazo: String?,
        val para: String?,
    )

    /** Lo leído de una pantalla. */
    data class Lectura(val pantalla: Pantalla, val cifras: Map<String, Long>, val plan: Plan?, val textos: List<String>)

    // ── Reconocer la pantalla ────────────────────────────────────────

    /** Minúsculas, sin acentos y con un solo espacio: para comparar. */
    fun normal(s: String?): String {
        val sinAcentos = Normalizer.normalize(s.orEmpty(), Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "")
        return sinAcentos.lowercase().replace(' ', ' ').replace(Regex("\\s+"), " ").trim()
    }

    private val PASOS_N = PASOS.map { normal(it) }.toSet()

    /** «La palabra (o frase) suelta», no dentro de otra: «semanal» no está en «semanales». */
    private fun palabra(frase: String) = Regex("(?<![a-z0-9])" + Regex.escape(frase) + "(?![a-z0-9])")

    private val PASOS_RE = PASOS_N.map { palabra(it) }

    /**
     * v505 · Cuántos de los cinco pasos de la barra salen en la pantalla: como palabras sueltas en
     * cualquier texto, también si vienen juntos en uno solo («Prepárate En ruta Localiza…»). La v503
     * pedía cada uno como texto aparte y exacto.
     */
    fun pasosEn(textos: List<String>): Int {
        val todo = textos.joinToString(" | ") { normal(it) }
        return PASOS_RE.count { it.containsMatchIn(todo) }
    }

    /** El texto es la etiqueta, o empieza con ella («Moratorios $23»). */
    private fun empiezaCon(n: String, et: String): Boolean = n == et || n.startsWith("$et ")

    /**
     * v505 · Sin la barra de pasos: etiquetas que solo salen juntas en la app del banco, cada una al
     * principio de su texto (una burbuja de chat no empieza con «Moratorios»).
     */
    private fun firmaSinBarra(n: List<String>, otraCantidad: Boolean): Boolean {
        fun hay(et: String) = n.any { empiezaCon(it, et) }
        return (hay("moratorios") && (hay("pago sugerido") || hay("pago requerido") || hay("saldo atrasado"))) ||
            hay("explica el problema del atraso") || hay("total a pagar con el plan") ||
            n.any { it.contains(SIN_PLANES_FRASE) } ||
            (otraCantidad && planesEnOtraCantidad(n) == 0)
    }

    /**
     * v542 · Cuántos planes dice «Pago de otra cantidad» en su renglón «Planes de pago N disponibles»;
     * null si no es esa pantalla (su título, tal cual) o no se lee el número. `n`: los textos normalizados.
     */
    private fun planesEnOtraCantidad(n: List<String>): Int? {
        if (n.none { it == OTRA_CANTIDAD }) return null
        return PLANES_DISPONIBLES.find(n.joinToString(" | "))?.groupValues?.get(1)?.toIntOrNull()
    }

    /** v542 · planesEnOtraCantidad con los textos tal cual (para las pruebas y el recorrido del paso 2). */
    fun planesDisponibles(textos: List<String>): Int? = planesEnOtraCantidad(textos.map { normal(it) })

    /**
     * ¿Es una pantalla de la app del banco? Con su barra de pasos o, sin ella, con sus etiquetas. v542:
     * con `otraCantidad` (Gala.LISTA_CAMPANAS), también «Pago de otra cantidad» con 0 planes.
     */
    fun esDelBanco(textos: List<String>, otraCantidad: Boolean = false): Boolean =
        pasosEn(textos) >= PASOS_FIRMA || firmaSinBarra(textos.map { normal(it) }, otraCantidad)

    /** v505 · Solo con la barra se sabe que la app es la del banco (para quedarse con ella). */
    fun esLaAppDelBanco(textos: List<String>): Boolean = pasosEn(textos) >= PASOS_FIRMA

    /**
     * v505 · Las etiquetas de las pantallas con cifras. Una pantalla que trae alguna y no se
     * reconoce se sube tal cual (`visto`) para revisarla; las del banco sin cifras (domicilio,
     * teléfonos) no se suben nunca, aunque traigan la barra de pasos.
     */
    private val FRASES_CIFRAS = listOf(
        "pago sugerido", "pago requerido", "moratorios", "pago para liquidar", "saldo atrasado",
        "planes de pago", "explica el problema del atraso", "total a pagar con el plan",
    ).map { palabra(it) }

    /** v505 · ¿Es una pantalla con cifras aunque no se reconozca? (para subirla y revisarla). */
    fun pareceDelBanco(textos: List<String>): Boolean {
        val todo = textos.joinToString(" | ") { normal(it) }
        return FRASES_CIFRAS.any { it.containsMatchIn(todo) }
    }

    /**
     * Qué pantalla es, o null si no es una de las que se leen (o no es de la app del banco). v505:
     * por frases en todo lo que se ve, también si vienen juntas con otros textos. v542: con
     * `otraCantidad` (Gala.LISTA_CAMPANAS), «Planes de pago 0 disponibles» es SIN_PLANES.
     */
    fun pantalla(textos: List<String>, otraCantidad: Boolean = false): Pantalla? {
        if (!esDelBanco(textos, otraCantidad)) return null
        val todo = textos.joinToString(" | ") { normal(it) }
        if (todo.contains(SIN_PLANES_FRASE)) return Pantalla.SIN_PLANES
        if (otraCantidad && planesDisponibles(textos) == 0) return Pantalla.SIN_PLANES
        if (todo.contains("explica el problema del atraso")) return Pantalla.ATRASO
        if (todo.contains("el mejor plan para") || todo.contains("total a pagar con el plan") || todo.contains("formalizar plan")) return Pantalla.PLAN
        if (Regex("pago sugerido(?! para hoy)").containsMatchIn(todo)) return Pantalla.SUGERIDO
        if (todo.contains("pago requerido")) return Pantalla.REQUERIDO
        return null
    }

    // ── Las cifras ───────────────────────────────────────────────────

    private val DINERO = Regex("\\$\\s*([0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\\.([0-9]{1,2}))?")

    /** La primera cantidad en pesos del texto («Cobra $971» → 971; «$1,339.50» → 1340), o null. */
    fun dinero(s: String?): Long? {
        val m = DINERO.find(s.orEmpty()) ?: return null
        val entero = m.groupValues[1].replace(",", "").toLongOrNull() ?: return null
        val dec = m.groupValues[2]
        return if (dec.isNotEmpty() && dec.padEnd(2, '0').toInt() >= 50) entero + 1 else entero
    }

    /** Lo que queda del texto sin su cantidad, para saber si es «solo una cifra» y no una oración. */
    private fun sinDinero(n: String): String = DINERO.replace(n, "").trim()

    private fun esCifra(n: String): Boolean = dinero(n) != null && sinDinero(n).length <= 12

    private val SEMANAS = Regex("^\\d+ semanas?$")
    private val SEMANAS_EN = Regex("\\d+ semanas?")

    private val ETIQUETAS_PAGO = listOf(
        "pago sugerido" to SUGERIDO,
        "pago requerido" to REQUERIDO,
        "atraso" to ATRASO,
        "moratorios" to MORATORIOS,
        "pago para liquidar" to LIQUIDAR,
    )

    /** Las etiquetas de cada pantalla, de la más larga a la más corta (gana la más específica). */
    private val ETIQUETAS: Map<Pantalla, List<Pair<String, String>>> = mapOf(
        Pantalla.SUGERIDO to ETIQUETAS_PAGO,
        Pantalla.REQUERIDO to ETIQUETAS_PAGO,
        Pantalla.ATRASO to listOf(
            "saldo atrasado" to ATRASO,
            "moratorios" to MORATORIOS,
            "pago semanal" to SEMANAL,
            "pago sugerido para hoy" to SUGERIDO,
        ),
        Pantalla.PLAN to listOf(
            "inicial" to PLAN_INICIAL,
            "semanal" to PLAN_SEMANAL,
            "promocion" to PROMOCION,
            "total a pagar con el plan" to PLAN_TOTAL,
            "plazo" to PLAZO,
        ),
        Pantalla.SIN_PLANES to emptyList(),
    ).mapValues { (_, v) -> v.sortedByDescending { it.first.length } }

    private class Item(val i: Int, val x: Texto, val n: String)

    /** v505 · Una etiqueta dentro de un texto: dónde empieza y acaba, y su clave. */
    private class Marca(val ini: Int, val fin: Int, val clave: String)

    /**
     * v505 · Dónde sale cada etiqueta dentro del texto: como palabras sueltas, la más larga
     * primero y sin encimarse («pago sugerido para hoy» gana a «pago sugerido»).
     */
    private fun marcas(n: String, etiquetas: List<Pair<String, String>>): List<Marca> {
        val salida = ArrayList<Marca>()
        for ((et, clave) in etiquetas) {
            var desde = 0
            while (desde <= n.length - et.length) {
                val i = n.indexOf(et, desde)
                if (i < 0) break
                val f = i + et.length
                val suelta = (i == 0 || !n[i - 1].isLetterOrDigit()) && (f == n.length || !n[f].isLetterOrDigit())
                if (suelta && salida.none { i < it.fin && f > it.ini }) salida.add(Marca(i, f, clave))
                desde = i + max(1, et.length)
            }
        }
        return salida.sortedBy { it.ini }
    }

    /** v505 · El texto no trae más que la etiqueta (quizá con «:»). */
    private fun soloEtiqueta(n: String, m: Marca): Boolean = n.removeRange(m.ini, m.fin).none { it.isLetterOrDigit() }

    /** v505 · Un pedazo de un texto: una etiqueta (clave), una cifra (valor) o un plazo (semanas). */
    private class Pieza(val pos: Int, val clave: String? = null, val valor: Long? = null, val semanas: String? = null)

    /** v505 · Las etiquetas, cifras y plazos de un texto, en el orden en que salen (las cifras fuera de una etiqueta). */
    private fun piezas(n: String, ms: List<Marca>): List<Pieza> {
        fun libre(r: IntRange) = ms.none { r.first < it.fin && r.last >= it.ini }
        val salida = ArrayList<Pieza>()
        for (m in ms) salida.add(Pieza(m.ini, clave = m.clave))
        for (d in DINERO.findAll(n)) if (libre(d.range)) dinero(d.value)?.let { salida.add(Pieza(d.range.first, valor = it)) }
        for (x in SEMANAS_EN.findAll(n)) if (libre(x.range)) salida.add(Pieza(x.range.first, semanas = x.value))
        return salida.sortedBy { it.pos }
    }

    /**
     * Lee una pantalla con sus cajas. null si no es una de las que se leen. v542: `otraCantidad`
     * (Gala.LISTA_CAMPANAS), «Planes de pago 0 disponibles» es SIN_PLANES (pantalla()).
     */
    fun leer(textos: List<Texto>, otraCantidad: Boolean = false): Lectura? {
        val limpios = textos.map { it.copy(t = it.t.replace(' ', ' ').trim()) }.filter { it.t.isNotEmpty() }.take(MAX_TEXTOS)
        val crudos = limpios.map { it.t }
        val p = pantalla(crudos, otraCantidad) ?: return null
        val etiquetas = ETIQUETAS.getValue(p)
        val items = limpios.mapIndexed { i, x -> Item(i, x, normal(x.t)) }
        val cifras = LinkedHashMap<String, Long>()
        var plazo: String? = null
        fun poner(k: String, v: Long) { if (k !in cifras) cifras[k] = v }

        // 1. Las etiquetas dentro de cada texto. Con su cifra en el mismo texto («Pago requerido Cobra
        //    $971», v505: también «Atraso $948 Moratorios $23» y «$948 Atraso») se toma ahí; las que
        //    vienen solas esperan su cifra (2).
        val sueltas = ArrayList<Pair<Item, String>>()
        val usados = HashSet<Int>()
        for (item in items) {
            val ms = marcas(item.n, etiquetas)
            if (ms.isEmpty()) continue
            usados.add(item.i)
            if (ms.size == 1 && soloEtiqueta(item.n, ms[0])) {
                sueltas.add(item to ms[0].clave)
                continue
            }
            val tramos = ms.mapIndexed { j, m -> item.n.substring(m.fin, if (j + 1 < ms.size) ms[j + 1].ini else item.n.length) }
            if (tramos.any { t -> DINERO.findAll(t).count() >= 2 }) {
                // v505 · Varias cifras seguidas tras una etiqueta: los dos renglones juntos en un texto
                // («Atraso Moratorios $948 $23»). En orden: cada cifra a la etiqueta más vieja que la espera.
                val esperando = ArrayList<String>()
                for (pz in piezas(item.n, ms)) {
                    val c = pz.clave
                    if (c != null) {
                        if (c !in esperando) esperando.add(c)
                        continue
                    }
                    val k = if (pz.semanas != null) esperando.indexOf(PLAZO) else esperando.indexOfFirst { it != PLAZO }
                    if (k < 0) continue
                    val et = esperando.removeAt(k)
                    if (pz.semanas != null) plazo = plazo ?: pz.semanas else pz.valor?.let { poner(et, it) }
                }
                continue
            }
            for ((j, m) in ms.withIndex()) {
                val tramo = tramos[j]
                if (m.clave == PLAZO) {
                    SEMANAS_EN.find(tramo)?.let { plazo = plazo ?: it.value }
                    continue
                }
                // La cifra después de la etiqueta; con una sola etiqueta, también antes («$948 Atraso»).
                val v = dinero(tramo) ?: if (ms.size == 1) dinero(item.n.substring(0, m.ini)) else null
                if (v != null) poner(m.clave, v)
            }
        }
        // 2. Las cifras sueltas («$1,339») y los plazos («0 semanas»).
        val candidatas = items.filter { it.i !in usados && (esCifra(it.n) || SEMANAS.matches(it.n)) }
        val conCajas = sueltas.all { it.first.x.conCaja } && candidatas.all { it.x.conCaja }
        val pares = emparejar(sueltas, candidatas, conCajas)
        for ((et, c) in pares) {
            if (et.second == PLAZO) {
                if (SEMANAS.matches(c.n)) plazo = plazo ?: c.x.t
            } else if (!SEMANAS.matches(c.n)) {
                dinero(c.n)?.let { v -> poner(et.second, v) }
            }
        }
        cifras.remove(PROMOCION)
        val plan = if (p == Pantalla.PLAN) {
            val (nombre, para) = nombreDelPlan(items)
            Plan(nombre, cifras.remove(PLAN_INICIAL), cifras.remove(PLAN_SEMANAL), cifras.remove(PLAN_TOTAL), plazo, para)
        } else null
        return Lectura(p, cifras, plan, crudos)
    }

    /** Lee una pantalla sin cajas (en el orden en que vienen los textos). */
    fun leerTextos(textos: List<String>, otraCantidad: Boolean = false): Lectura? = leer(textos.map { Texto(it) }, otraCantidad)

    /**
     * Cada etiqueta suelta con su cifra. Con cajas: la más cercana a la derecha
     * en el mismo renglón o debajo en la misma columna, de menor a mayor
     * distancia, una cifra por etiqueta. Sin cajas: en orden, cada cifra a la
     * etiqueta más vieja que la espera; un texto que no es etiqueta ni cifra
     * corta la espera.
     */
    private fun emparejar(
        sueltas: List<Pair<Item, String>>,
        candidatas: List<Item>,
        conCajas: Boolean,
    ): List<Pair<Pair<Item, String>, Item>> {
        if (conCajas) {
            val opciones = ArrayList<Triple<Pair<Item, String>, Item, Double>>()
            for (e in sueltas) for (c in candidatas) {
                val plazoConPlazo = (e.second == PLAZO) == SEMANAS.matches(c.n)
                if (!plazoConPlazo) continue
                costo(e.first.x, c.x)?.let { opciones.add(Triple(e, c, it)) }
            }
            opciones.sortWith(compareBy({ it.third }, { it.first.first.i }, { it.second.i }))
            val etiquetaUsada = HashSet<Int>()
            val cifraUsada = HashSet<Int>()
            val salida = ArrayList<Pair<Pair<Item, String>, Item>>()
            for ((e, c, _) in opciones) {
                if (e.first.i in etiquetaUsada || c.i in cifraUsada) continue
                etiquetaUsada.add(e.first.i)
                cifraUsada.add(c.i)
                salida.add(e to c)
            }
            return salida
        }
        // Sin cajas: en orden.
        val porIndice = (sueltas.map { it.first.i to it } + candidatas.map { it.i to null }).sortedBy { it.first }
        val esCandidata = candidatas.associateBy { it.i }
        val todos = (sueltas.map { it.first.i } + candidatas.map { it.i }).toSet()
        val salida = ArrayList<Pair<Pair<Item, String>, Item>>()
        val esperando = ArrayList<Pair<Item, String>>()
        var ultimo = -1
        for ((i, et) in porIndice) {
            // Un texto que no es etiqueta ni cifra entre el anterior y este corta la espera.
            if (ultimo >= 0 && (ultimo + 1 until i).any { it !in todos }) esperando.clear()
            ultimo = i
            if (et != null) {
                if (esperando.none { it.second == et.second }) esperando.add(et)
                continue
            }
            val c = esCandidata.getValue(i)
            val k = esperando.indexOfFirst { (it.second == PLAZO) == SEMANAS.matches(c.n) }
            if (k >= 0) salida.add(esperando.removeAt(k) to c)
        }
        return salida
    }

    /** Qué tan cerca está la cifra de la etiqueta, o null si no le toca. */
    private fun costo(e: Texto, m: Texto): Double? {
        val he = max(1, e.abajo - e.arriba)
        val hm = max(1, m.abajo - m.arriba)
        val cye = (e.arriba + e.abajo) / 2.0
        val cym = (m.arriba + m.abajo) / 2.0
        // A la derecha, en el mismo renglón.
        if (abs(cye - cym) <= 0.8 * max(he, hm) && m.izq >= e.izq + (e.der - e.izq) / 2) {
            return 1.0 + max(0, m.izq - e.der) * 0.5
        }
        // Debajo, en la misma columna.
        val dy = m.arriba - e.abajo
        val solapa = min(e.der, m.der) - max(e.izq, m.izq)
        val cxe = (e.izq + e.der) / 2.0
        val cxm = (m.izq + m.der) / 2.0
        val mismaColumna = solapa > 0 || abs(cxe - cxm) <= max(e.der - e.izq, m.der - m.izq) / 2.0
        if (dy >= -he / 2 && dy <= 4 * max(he, hm) && mismaColumna) {
            return 1.0 + max(0, dy) + abs(cxe - cxm) * 0.3
        }
        return null
    }

    private val MEJOR_PLAN = Regex("^el mejor plan para\\s*", RegexOption.IGNORE_CASE)

    /**
     * v534 · El renglón de arriba del nombre en el encabezado gris: «Plan para diferir el atraso en
     * pagos» (Angel, 3-dic: con él salía «plan sin nombre»). No dice para quién es.
     */
    private val PLAN_PARA = Regex("^plan para\\b")

    /** El renglón de arriba del nombre: «El mejor plan para …» (verde) o «Plan para …» (gris, v534). */
    private fun esEncabezadoDelPlan(n: String): Boolean = n.startsWith("el mejor plan para") || PLAN_PARA.containsMatchIn(n)

    /**
     * El nombre del plan y para quién es. El nombre es el texto justo debajo del
     * encabezado (con cajas) o el que le sigue (sin cajas). Para quién, solo de
     * «El mejor plan para …»: «Plan para diferir…» no trae nombre de cliente.
     */
    private fun nombreDelPlan(items: List<Item>): Pair<String?, String?> {
        val h = items.firstOrNull { esEncabezadoDelPlan(it.n) } ?: return null to null
        val para = if (h.n.startsWith("el mejor plan para")) h.x.t.replace(MEJOR_PLAN, "").trim().ifEmpty { null } else null
        fun vale(it: Item) = it !== h && it.n.isNotEmpty() && it.n !in PASOS_N && dinero(it.n) == null
        val nombre = if (h.x.conCaja) {
            val mitad = h.x.arriba + (h.x.abajo - h.x.arriba) / 2
            items.filter { vale(it) && it.x.conCaja && it.x.arriba >= mitad }
                .minByOrNull { max(0, it.x.arriba - h.x.abajo) + abs(it.x.izq - h.x.izq) * 0.2 }?.x?.t
        } else {
            items.getOrNull(items.indexOf(h) + 1)?.takeIf { vale(it) }?.x?.t
        }
        return nombre to para
    }

    /**
     * Dónde se guarda en `lecturaPax/pantallas`: una por pantalla y una por plan. Sin . # $ [ ] /
     * v534: un plan de encabezado gris lleva además lo que dice ese encabezado («diferir el atraso en
     * pagos»), para no pisar a uno verde con el mismo nombre.
     */
    fun clave(l: Lectura): String {
        if (l.pantalla != Pantalla.PLAN) return l.pantalla.clave
        val nombre = l.plan?.nombre?.let { normal(it) }?.takeIf { it.isNotEmpty() }
        val gris = l.textos.map { normal(it) }.firstOrNull { PLAN_PARA.containsMatchIn(it) }
            ?.replace(PLAN_PARA, "")?.trim()?.takeIf { it.isNotEmpty() }
        val base = when {
            nombre == null -> "total " + (l.plan?.total ?: 0)
            gris != null -> "$nombre $gris"
            else -> nombre
        }
        return "plan_" + base.replace(Regex("[^a-z0-9]+"), "_").trim('_').take(40).trim('_').ifEmpty { "sin_nombre" }
    }

    /** Para no subir dos veces lo mismo: la pantalla, sus cifras y su plan. */
    fun huella(l: Lectura): String =
        l.pantalla.clave + "|" + l.cifras.toSortedMap().entries.joinToString(",") { it.key + "=" + it.value } + "|" + l.plan

    // ── Firebase: lo que se sube y lo que se lee ─────────────────────

    /** Lo que se sube de una pantalla (sin la hora: la pone el servidor). */
    fun aMapa(l: Lectura): Map<String, Any?> {
        val m = LinkedHashMap<String, Any?>()
        m["p"] = l.pantalla.clave
        m["c"] = LinkedHashMap(l.cifras)
        l.plan?.let { p ->
            p.nombre?.let { m["pn"] = it }
            p.inicial?.let { m["pi"] = it }
            p.semanal?.let { m["ps"] = it }
            p.total?.let { m["pt"] = it }
            p.plazo?.let { m["pp"] = it }
            p.para?.let { m["pa"] = it }
        }
        m["t"] = l.textos.joinToString("\n").take(MAX_CRUDO)
        return m
    }

    /** La sesión de lectura: de qué cliente y desde cuándo (hora del servidor). */
    data class Sesion(val cliente: String, val ms: Long)

    /** Una pantalla leída tal como quedó en Firebase. */
    data class Guardada(
        val clave: String,
        val pantalla: Pantalla,
        val cifras: Map<String, Long>,
        val plan: Plan?,
        val crudo: String,
        val ms: Long,
    )

    private fun numero(v: Any?): Long? = when (v) {
        is Number -> v.toLong()
        is String -> v.trim().toLongOrNull()
        else -> null
    }

    private fun mapa(v: Any?): Map<*, *>? = v as? Map<*, *>

    fun sesion(valor: Any?): Sesion? {
        val s = mapa(mapa(valor)?.get(SESION)) ?: return null
        val c = (s["c"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val ms = numero(s["ms"]) ?: return null
        return Sesion(c, ms)
    }

    /** Cuándo dio señales el lector del Bluebird por última vez (hora del servidor), o null. */
    fun lectorMs(valor: Any?): Long? = numero(mapa(mapa(valor)?.get(LECTOR))?.get("ms"))

    // ── v505 · Lo que cuenta el lector de sí mismo ───────────────────

    /**
     * El latido del lector (`lecturaPax/lector`): su versión, cuántos avisos de pantalla le ha
     * dado Android, cuántas pantallas leyó y lo último que vio (la app, cuántos textos, cuántos
     * pasos de la barra y si reconoció la pantalla). Sin el texto de nada: eso solo va en `visto`.
     */
    data class Lector(
        val ms: Long,
        val paquete: String,
        val build: String,
        val eventos: Long,
        val lecturas: Long,
        val ultApp: String,
        val ultTextos: Int,
        val ultPasos: Int,
        val ultPantalla: String,
    )

    fun lector(valor: Any?): Lector? {
        val m = mapa(mapa(valor)?.get(LECTOR)) ?: return null
        val ms = numero(m["ms"]) ?: return null
        fun txt(k: String) = (m[k] as? String).orEmpty()
        return Lector(
            ms, txt("pk"), txt("b"), numero(m["ev"]) ?: 0L, numero(m["lec"]) ?: 0L,
            txt("ua"), (numero(m["un"]) ?: 0L).toInt(), (numero(m["up"]) ?: 0L).toInt(), txt("us"),
        )
    }

    /** Lo que se sube como latido (sin la hora: la pone el servidor). */
    fun latido(
        paquete: String?,
        eventos: Long,
        lecturas: Long,
        ultApp: String?,
        ultTextos: Int,
        ultPasos: Int,
        ultPantalla: String?,
    ): Map<String, Any?> = linkedMapOf(
        "pk" to paquete.orEmpty(), "b" to BUILD_LECTOR, "ev" to eventos, "lec" to lecturas,
        "ua" to ultApp.orEmpty(), "un" to ultTextos.toLong(), "up" to ultPasos.toLong(), "us" to ultPantalla.orEmpty(),
    )

    /** Una pantalla que parece del banco y no se reconoció: su texto tal cual, para revisarla. */
    data class Visto(val ms: Long, val paquete: String, val texto: String, val textos: Int, val pasos: Int)

    fun visto(valor: Any?): Visto? {
        val m = mapa(mapa(valor)?.get(VISTO)) ?: return null
        val ms = numero(m["ms"]) ?: return null
        return Visto(ms, (m["pk"] as? String).orEmpty(), (m["t"] as? String).orEmpty(), (numero(m["n"]) ?: 0L).toInt(), (numero(m["p"]) ?: 0L).toInt())
    }

    /** Lo que se sube de una pantalla sin reconocer (sin la hora: la pone el servidor). */
    fun aVisto(paquete: String, textos: List<String>, pasos: Int): Map<String, Any?> = linkedMapOf(
        "pk" to paquete, "t" to textos.joinToString("\n").take(MAX_CRUDO), "n" to textos.size.toLong(), "p" to pasos.toLong(),
    )

    /** Las pantallas guardadas, de la más vieja a la más nueva. Las que no se entienden se saltan. */
    fun guardadas(valor: Any?): List<Guardada> {
        val ps = mapa(mapa(valor)?.get(PANTALLAS)) ?: return emptyList()
        val salida = ArrayList<Guardada>()
        for ((k, v) in ps) {
            val m = mapa(v) ?: continue
            val pantalla = Pantalla.values().firstOrNull { it.clave == m["p"] } ?: continue
            val ms = numero(m["ms"]) ?: continue
            val cifras = LinkedHashMap<String, Long>()
            mapa(m["c"])?.forEach { (ck, cv) -> numero(cv)?.let { cifras[ck.toString()] = it } }
            val plan = if (pantalla == Pantalla.PLAN) {
                Plan(m["pn"] as? String, numero(m["pi"]), numero(m["ps"]), numero(m["pt"]), m["pp"] as? String, m["pa"] as? String)
            } else null
            salida.add(Guardada(k.toString(), pantalla, cifras, plan, (m["t"] as? String).orEmpty(), ms))
        }
        return salida.sortedBy { it.ms }
    }

    /**
     * Lo juntado de un cliente: las cifras (la más nueva de cada una), sus planes y qué pantallas
     * llegaron. v505: y para decir por qué no llega nada: la última pantalla que se leyó poco
     * antes de empezar (`anterior`), lo que el Bluebird vio y no reconoció (`visto`) y su latido.
     */
    data class Juntada(
        val desdeMs: Long,
        val cifras: Map<String, Long>,
        val planes: List<Plan>,
        val pantallas: List<Pantalla>,
        val ultimoMs: Long?,
        val crudo: String,
        val anterior: Guardada? = null,
        val visto: Visto? = null,
        val lector: Lector? = null,
    )

    /** v505 · Qué tanto antes de empezar la sesión cuenta una pantalla leída para avisar «se leyó antes». */
    const val ANTES_MS = 10 * 60 * 1000L

    /**
     * Junta lo que leyó el Bluebird para `clienteId` desde que empezó su sesión.
     * null si la sesión es de otro cliente, ya venció o no hay.
     */
    fun juntar(valor: Any?, clienteId: String, ahoraMs: Long): Juntada? {
        val s = sesion(valor) ?: return null
        if (s.cliente != clienteId || ahoraMs - s.ms > SESION_MS) return null
        val nuevas = guardadas(valor).filter { it.ms >= s.ms }
        val visto = visto(valor)?.takeIf { it.ms >= s.ms }
        val anterior = guardadas(valor).filter { it.ms < s.ms && s.ms - it.ms <= ANTES_MS }.maxByOrNull { it.ms }
        return juntada(s, nuevas, visto, anterior, lector(valor))
    }

    /** Las pantallas de una sesión, juntas: la cifra más nueva gana; cada plan, una vez. */
    private fun juntada(s: Sesion, nuevas: List<Guardada>, visto: Visto?, anterior: Guardada?, lector: Lector?): Juntada {
        val cifras = LinkedHashMap<String, Long>()
        val planes = LinkedHashMap<String, Plan>()
        val pantallas = ArrayList<Pantalla>()
        for (g in nuevas) {
            cifras.putAll(g.cifras)
            g.plan?.let { planes[g.clave] = it }
            if (g.pantalla !in pantallas) pantallas.add(g.pantalla)
        }
        val crudo = (nuevas.map { "— " + it.pantalla.nombre + " —\n" + it.crudo } +
            listOfNotNull(visto?.let { "— Lo que vio el Bluebird sin reconocerlo (" + it.paquete + ", " + it.pasos + " de 5 pasos) —\n" + it.texto }))
            .joinToString("\n\n")
        return Juntada(s.ms, cifras, planes.values.toList(), pantallas, nuevas.maxOfOrNull { it.ms }, crudo, anterior, visto, lector)
    }

    // ── v536 · Lo que se guarda sin la ficha a la vista (GuardarLectura, Gala.GUARDAR_EN_FONDO) ──

    /**
     * v536 · Cuánto después de empezar la sesión cuenta lo que lea el Bluebird para guardarlo sin la
     * ficha a la vista (la ficha a la vista sigue con sus SESION_MS). Tocar «Mandar a la PAX» y abrir
     * las pantallas es cosa de uno o dos minutos; con más tiempo crece la probabilidad de que lo
     * que llegue sea de otro cliente, que el gestor abrió en el Bluebird sin pasar por el celular
     * (las pantallas de cifras del banco no traen el nombre: no hay cómo saber de quién son).
     */
    const val FONDO_MS = 5 * 60 * 1000L

    /** v536 · Las cifras que traen dos o más pantallas del mismo cliente (el semanal solo sale en una). */
    private val COMPARTIDAS = listOf(REQUERIDO, SUGERIDO, ATRASO, MORATORIOS, LIQUIDAR)

    /**
     * v536 · Lo juntado para guardar sin la ficha a la vista: como juntar(), pero
     *   · solo con las pantallas que subió el Bluebird en los primeros FONDO_MS de la sesión, por la
     *     hora del servidor (aunque el celular se entere tarde, al despertar, cuenta lo mismo);
     *   · y hasta la primera que no cuadra con las anteriores: una cifra que ya trajo otra pantalla
     *     con otro valor (el «Pago para liquidar» de dos clientes casi nunca es igual) dice que ya es
     *     otro cliente. Esa y las que siguen no se guardan. Un cobro a la mitad también cambia las
     *     cifras: sin la ficha a la vista se queda lo de antes del cobro (con la ficha, lo más nuevo).
     * Sin el «ahora»: no vence. null si la sesión no es de ese cliente o no llegó nada a tiempo.
     */
    fun juntarEnFondo(valor: Any?, clienteId: String): Juntada? {
        val s = sesion(valor) ?: return null
        if (s.cliente != clienteId) return null
        val cuadran = ArrayList<Guardada>()
        val vistas = HashMap<String, Long>()
        for (g in guardadas(valor).filter { it.ms >= s.ms && it.ms - s.ms <= FONDO_MS }) {
            val otroCliente = COMPARTIDAS.any { k ->
                val v = g.cifras[k]
                val antes = vistas[k]
                v != null && antes != null && v != antes
            }
            if (otroCliente) break
            for (k in COMPARTIDAS) {
                val v = g.cifras[k] ?: continue
                if (k !in vistas) vistas[k] = v
            }
            cuadran.add(g)
        }
        if (cuadran.isEmpty()) return null
        return juntada(s, cuadran, null, null, null)
    }

    /** v536 · Hasta dónde se guardó una sesión: su inicio y la pantalla más nueva que ya se escribió. */
    data class MarcaGuardado(val desdeMs: Long, val hastaMs: Long)

    /**
     * v536 · ¿Hay algo nuevo que guardar? Sí con otra sesión o con una pantalla más nueva que la
     * última guardada; no si ya se guardó esa (ni otra vez si después el gestor cambió las cifras a
     * mano: lo suyo se queda). Sin pantallas, nada.
     */
    fun hayQueGuardar(ultima: MarcaGuardado?, j: Juntada): Boolean {
        val hasta = j.ultimoMs ?: return false
        return ultima == null || ultima.desdeMs != j.desdeMs || hasta > ultima.hastaMs
    }

    /** v536 · La marca de lo que se acaba de guardar (null sin pantallas). */
    fun marca(j: Juntada): MarcaGuardado? = j.ultimoMs?.let { MarcaGuardado(j.desdeMs, it) }

    // ── Los textos de la ficha ───────────────────────────────────────

    const val BOTON = "Leer de la PAX"
    const val LEER_BOTON = "Leer de la PAX: lo que el Bluebird lea de la app del banco aparece aquí, en este cliente"
    const val COPIAR = "Copiar lo leído"
    const val COPIADO = "Lo leído quedó copiado."
    const val PRUEBA = "Prueba: todavía no se guarda en el cliente."

    private fun pesos(n: Long): String = "$" + ClientesGala.miles(n.toInt())

    /** «12:09», a mano (CLAUDE.md §7: sin formateador de locale). */
    fun hora(ms: Long, zona: TimeZone): String {
        val c = Calendar.getInstance(zona).apply { timeInMillis = ms }
        return c.get(Calendar.HOUR_OF_DAY).toString().padStart(2, '0') + ":" + c.get(Calendar.MINUTE).toString().padStart(2, '0')
    }

    /** El rótulo del bloque: «Del Bluebird · 12:09» o «Del Bluebird · esperando». */
    fun rotulo(j: Juntada, zona: TimeZone): String =
        "Del Bluebird · " + (j.ultimoMs?.let { hora(it, zona) } ?: "esperando")

    /** Las cifras, tres datos por renglón como mucho (CLAUDE.md §12). Vacía si todavía no hay. */
    fun renglones(j: Juntada): List<String> {
        val c = j.cifras
        fun dato(k: String, nombre: String) = c[k]?.let { "$nombre ${pesos(it)}" }
        return listOf(
            listOfNotNull(dato(REQUERIDO, "Requerido"), dato(SUGERIDO, "Sugerido")),
            listOfNotNull(dato(ATRASO, "Atraso"), dato(MORATORIOS, "Moratorios")),
            listOfNotNull(dato(LIQUIDAR, "Liquidar"), dato(SEMANAL, "Pago semanal")),
        ).filter { it.isNotEmpty() }.map { it.joinToString(" · ") }
    }

    /**
     * ¿El nombre del plan («El mejor plan para Maria Elena») es de este
     * cliente? Cada palabra del banco tiene que estar en su nombre, en el orden
     * que sea (CLAUDE.md §10: el nombre viene en dos órdenes). null si no hay nombre.
     */
    fun nombreCoincide(para: String?, nombreCliente: String?): Boolean? {
        val delBanco = normal(para).split(" ").filter { it.length >= 2 }
        if (delBanco.isEmpty()) return null
        val suyo = normal(nombreCliente).split(" ").toSet()
        return delBanco.all { it in suyo }
    }

    /** Los renglones de cada plan de campaña. */
    fun campana(p: Plan, nombreCliente: String?): List<String> {
        val r = ArrayList<String>()
        r.add("Campaña · " + (p.nombre?.trim()?.takeIf { it.isNotEmpty() } ?: "plan sin nombre"))
        val datos = listOfNotNull(
            p.total?.let { "Total ${pesos(it)}" },
            p.inicial?.let { "Inicial ${pesos(it)}" },
            p.plazo?.trim()?.takeIf { it.isNotEmpty() },
        )
        if (datos.isNotEmpty()) r.add(datos.joinToString(" · "))
        p.semanal?.takeIf { it > 0 }?.let { r.add("Semanal ${pesos(it)}") }
        when (nombreCoincide(p.para, nombreCliente)) {
            false -> r.add("Ojo: el plan dice «" + p.para.orEmpty().trim() + "», no parece este cliente.")
            else -> Unit
        }
        return r
    }

    /**
     * v549 · El monto de la campaña para la caja «Oferta autorizada en PAX» de la hoja Mensaje
     * (v514; Angel, 14-nov: «el precio de la campaña que se escanea… no se rellena automáticamente»).
     * La caja dice «Hoy regulariza con…»: solo una REGULARIZACIÓN de un solo pago, con el mismo
     * criterio y el mismo monto que la lista de campañas (CampanasZona.regularizacion y pago: el
     * nombre empieza con «Regularizacion», sin importar acentos ni mayúsculas, como «Regularizacion
     * Especial», «Legendaria» o, sin internet, «Regularización Especial Offline»), de los planes que
     * no dicen el nombre de otro cliente. Una liquidación ahí era una cifra equivocada en el mensaje
     * (PLAN-MOTOR.md §10, paso 0). Los dígitos, o:
     *   · "" si el banco dijo que no tiene planes de pago (la oferta recordada se quita);
     *   · null si no hay nada que poner y la caja se queda como estaba: sin planes leídos, solo la
     *     liquidación, solo en semanas, un plan sin nombre o el de otro cliente (y ofertaAQuitar).
     * Gala.OFERTA_SOLO_REGULARIZACION en false = ofertaDelPrimerPlan, como en la v548.
     */
    fun ofertaDeLaCampana(j: Juntada, nombreCliente: String?): String? {
        val reg = CampanasZona.regularizacion(j.planes.filter { nombreCoincide(it.para, nombreCliente) != false })
        if (reg != null) CampanasZona.pago(reg)?.let { return it.toString() }
        return if (j.planes.isEmpty() && Pantalla.SIN_PLANES in j.pantallas) "" else null
    }

    /**
     * v549 · ¿La oferta recordada de este cliente es la que dejó el camino de antes con un plan que no es
     * regularización (la liquidación)? Sí, si con esta lectura la caja no se llena
     * (ofertaDeLaCampana da null) y la recordada es justo la cifra que habría puesto antes con lo
     * mismo (ofertaDelPrimerPlan). Entonces se quita, para que la hoja Mensaje y el resumen no digan
     * «regulariza con» la liquidación. Una regularización recordada de otra lectura se queda: su
     * cifra no es esa. `recordada`: los dígitos de la oferta recordada, o null si no hay.
     */
    fun ofertaAQuitar(j: Juntada, nombreCliente: String?, recordada: String?): Boolean {
        val r = OfertaRapida.digitos(recordada)
        if (r.isEmpty() || ofertaDeLaCampana(j, nombreCliente) != null) return false
        return ofertaDelPrimerPlan(j, nombreCliente) == r
    }

    /**
     * v514 a v548 · El camino de antes, vivo para Gala.OFERTA_SOLO_REGULARIZACION en false: el
     * PRIMER plan de un solo pago (semanal y plazo en 0 o sin leer: los planes en semanas no le
     * interesan), sin mirar su nombre (también una liquidación), que no diga el nombre de otro
     * cliente; su «Total a pagar con el plan» (o el inicial, si el total no se leyó). Los dígitos, o:
     *   · "" si el banco dijo que no tiene planes de pago (la oferta recordada se quita);
     *   · null si no hay nada que poner (sin planes leídos, solo en semanas, o de otro cliente).
     */
    fun ofertaDelPrimerPlan(j: Juntada, nombreCliente: String?): String? {
        fun plazoEnCero(p: Plan): Boolean {
            val d = p.plazo?.filter { it in '0'..'9' }.orEmpty()
            return d.isEmpty() || d.trimStart('0').isEmpty()
        }
        val unPago = j.planes.firstOrNull { p ->
            (p.semanal ?: 0L) == 0L && plazoEnCero(p) && ((p.total ?: 0L) > 0L || (p.inicial ?: 0L) > 0L) &&
                nombreCoincide(p.para, nombreCliente) != false
        }
        if (unPago != null) return ((unPago.total?.takeIf { it > 0L }) ?: unPago.inicial!!).toString()
        return if (j.planes.isEmpty() && Pantalla.SIN_PLANES in j.pantallas) "" else null
    }

    /** ¿Algún plan dice otro nombre? (para pintar el aviso en ámbar). */
    fun hayOtroNombre(j: Juntada, nombreCliente: String?): Boolean = j.planes.any { nombreCoincide(it.para, nombreCliente) == false }

    const val SIN_REGLA = "Falta la regla «lecturaPax» en Firebase: sin ella no llega lo que lee el Bluebird."
    const val SIN_LECTOR = "El Bluebird no ha mandado nada. En el Bluebird: entra a Conv·AU con tu usuario y préndela en Ajustes → Accesibilidad."
    const val ESPERANDO = "Esperando: abre en el Bluebird Pago sugerido, Pago requerido o los planes de este cliente."

    /**
     * El renglón de estado debajo de las cifras. Nunca vacío. v505: mientras no llega nada, dice
     * por qué: el Bluebird trae otra versión, vio una pantalla con cifras y no la reconoció, sigue
     * en la que leyó antes de tocar «Leer de la PAX», o qué fue lo último que vio.
     */
    fun estado(j: Juntada, sinRegla: Boolean, zona: TimeZone, guardado: String? = null): String {
        if (sinRegla) return SIN_REGLA
        if (j.pantallas.isNotEmpty()) return "Leído: " + j.pantallas.joinToString(" · ") { it.nombre } + ". " + (guardado ?: PRUEBA)
        val l = j.lector ?: return SIN_LECTOR
        if (l.build != BUILD_LECTOR) return otraVersion(l.build)
        j.visto?.let {
            return "El Bluebird ve la app del banco pero no reconoció la pantalla (" + hora(it.ms, zona) +
                "). Toca «Copiar lo leído» y mándalo para revisarlo."
        }
        sigueEnLaDeAntes(j)?.let {
            return "El Bluebird sigue en «" + it.pantalla.nombre + "», que leyó a las " + hora(it.ms, zona) +
                ", antes de que tocaras «Leer de la PAX». Si es de este cliente, sal de esa pantalla y vuelve a entrar."
        }
        return ESPERANDO + "\n" + vistazo(l, zona)
    }

    /**
     * v505 · La pantalla que se leyó poco antes de empezar, si el Bluebird sigue en ella (lo último
     * que leyó es esa misma). Si ya se movió a otra, no hay nada que avisar: se está esperando.
     */
    private fun sigueEnLaDeAntes(j: Juntada): Guardada? =
        j.anterior?.takeIf { j.lector != null && it.pantalla.clave == j.lector.ultPantalla }

    /** v505 · ¿El estado es un aviso (en ámbar) y no solo una espera? */
    fun estadoEsAviso(j: Juntada, sinRegla: Boolean): Boolean =
        sinRegla || (j.pantallas.isEmpty() && j.lector != null &&
            (j.lector.build != BUILD_LECTOR || j.visto != null || sigueEnLaDeAntes(j) != null))

    /** v505 · Lo último que vio el lector, para saber dónde se queda. */
    fun vistazo(l: Lector, zona: TimeZone): String {
        if (l.eventos == 0L && l.lecturas == 0L) {
            return "El lector está prendido, pero Android no le ha avisado de ninguna pantalla (" + hora(l.ms, zona) +
                "). En el Bluebird apágalo y préndelo otra vez en Accesibilidad."
        }
        val reconocio = Pantalla.values().firstOrNull { it.clave == l.ultPantalla }?.let { " · reconoció «" + it.nombre + "»" }.orEmpty()
        return "Lo último que vio el Bluebird (" + hora(l.ms, zona) + "): " + l.ultApp.ifBlank { "sin app" } + " · " +
            l.ultTextos + " textos · " + l.ultPasos + " de 5 pasos de la barra" + reconocio + "."
    }

    /**
     * v505 · El Bluebird trae otra versión de Conv·AU. v535 · Desde la v535 la app se actualiza
     * sola (ActualizarApp, sin notificaciones): a un Bluebird de la v535 o posterior basta con
     * abrir Convenios y tocar «Actualizar» en Hoy; a uno anterior, el APK a mano.
     */
    fun otraVersion(build: String): String {
        val numero = Regex("^v(\\d+)$").find(build.trim())?.groupValues?.get(1)?.toIntOrNull() ?: 0
        val como = if (numero >= 535) "abre Convenios en el Bluebird y toca «Actualizar» en Hoy" else "instálale el APK nuevo"
        return "En el Bluebird está " + (build.trim().takeIf { it.isNotEmpty() }?.let { "la $it" } ?: "una versión anterior") +
            " de Conv·AU: " + como + " para que lea."
    }

    // ── v506 · Lo leído se guarda en el cliente (Gala.GUARDAR_LECTURA) ──

    const val GUARDADO = "Guardado en el cliente."
    const val FALTA_SUGERIDO = "Para guardarlo en el cliente, abre también Pago sugerido en el Bluebird."
    const val SIN_CAMPANA = "Sin campaña: el banco dice que no tiene planes de pago."

    /** Cuando no se pudo guardar, con el motivo (CLAUDE.md §8). */
    fun noGuardo(motivo: String?): String =
        "No se pudo guardar en el cliente (" + (motivo?.trim()?.takeIf { it.isNotEmpty() } ?: "sin detalle") + ")."

    /** Qué falta para guardar: null si ya hay requerido y sugerido (la pantalla Pago sugerido trae los dos) o si no llegó nada. */
    fun faltaParaGuardar(j: Juntada): String? =
        if (j.pantallas.isEmpty() || (j.cifras[REQUERIDO] != null && j.cifras[SUGERIDO] != null)) null else FALTA_SUGERIDO

    /** «2026-11-13», a mano (CLAUDE.md §7), como `pagoFecha` de la hoja Mensaje y de la carga del banco. */
    fun hoyISO(ms: Long, zona: TimeZone): String {
        val c = Calendar.getInstance(zona).apply { timeInMillis = ms }
        return c.get(Calendar.YEAR).toString() + "-" + (c.get(Calendar.MONTH) + 1).toString().padStart(2, '0') + "-" +
            c.get(Calendar.DAY_OF_MONTH).toString().padStart(2, '0')
    }

    /** Una fecha guardada («2026-11-13» o «13/11/2026») como «2026-11-13»; null si no se entiende. */
    fun iso(v: Any?): String? {
        val t = (v as? String)?.trim().orEmpty()
        Regex("^(\\d{4})-(\\d{1,2})-(\\d{1,2})").find(t)?.let {
            return it.groupValues[1] + "-" + it.groupValues[2].padStart(2, '0') + "-" + it.groupValues[3].padStart(2, '0')
        }
        Regex("^(\\d{1,2})/(\\d{1,2})/(\\d{4})").find(t)?.let {
            return it.groupValues[3] + "-" + it.groupValues[2].padStart(2, '0') + "-" + it.groupValues[1].padStart(2, '0')
        }
        return null
    }

    /**
     * Lo guardado y lo nuevo valen lo mismo (Firebase da los números como Long, Double o texto).
     * v536 · También mapas y listas (cifrasPax, campanaPax), campo por campo: comparar su texto
     * fallaba por el orden de las claves (Firebase da un HashMap) y se escribiría cada vez.
     */
    private fun igual(a: Any?, b: Any?): Boolean {
        if (a == null || b == null) return a == null && b == null
        val la = lista(a)
        val lb = lista(b)
        if (la != null || lb != null) {
            if (la == null || lb == null || la.size != lb.size) return false
            return la.indices.all { igual(la[it], lb[it]) }
        }
        if (a is Map<*, *> || b is Map<*, *>) {
            val ma = sinNulos(a) ?: return false
            val mb = sinNulos(b) ?: return false
            return ma.keys == mb.keys && ma.all { (k, v) -> igual(v, mb[k]) }
        }
        if (a !is String || b !is String) {
            val na = if (a is Number) Math.round(a.toDouble()) else (a as? String)?.trim()?.toLongOrNull()
            val nb = if (b is Number) Math.round(b.toDouble()) else (b as? String)?.trim()?.toLongOrNull()
            if (na != null && nb != null) return na == nb
        }
        return a.toString() == b.toString()
    }

    /** v536 · Una lista tal cual o como la puede dar Firebase (un mapa con claves 0, 1, 2…); null si no es lista. */
    private fun lista(v: Any?): List<Any?>? = when {
        v is List<*> -> v
        v is Map<*, *> && v.isNotEmpty() && v.keys.all { k -> k.toString().isNotEmpty() && k.toString().all { it in '0'..'9' } } ->
            v.entries.sortedBy { it.key.toString().toLongOrNull() ?: 0L }.map { it.value }
        else -> null
    }

    /** v536 · Un mapa con claves de texto y sin los valores nulos (que en Firebase no existen); null si no es mapa. */
    private fun sinNulos(v: Any?): Map<String, Any?>? {
        val m = v as? Map<*, *> ?: return null
        val salida = LinkedHashMap<String, Any?>()
        for ((k, x) in m) if (x != null) salida[k.toString()] = x
        return salida
    }

    // ── v536 · Lo demás que lee el Bluebird, también al cliente (Gala.TARJETA_DEL_BANCO) ──

    /**
     * v536 · `clientes/<k>/cifrasPax`: las cifras que lee el Bluebird y no tienen campo propio en el
     * cliente: {f (la fecha de las cifras, como pagoFecha), r (el requerido con que se leyeron), atraso,
     * moratorios, liquidar, semanal} (las que se leyeron). Con `f` y `r` la ficha sabe si siguen siendo
     * de las cifras que tiene el cliente: si después llegan otras (la carga del banco, la hoja
     * Mensaje), ya no se enseñan. No viaja al servidor de mensajes (FichaConsulta.SOLO_EN_EL_TELEFONO).
     */
    const val CIFRAS_PAX = "cifrasPax"

    /**
     * v536 · `clientes/<k>/campanaPax`: la campaña que leyó el Bluebird, con su fecha: {f, planes:
     * [{n (nombre), t (total), i (inicial), s (semanal), p (plazo)}]} o {f, sin: true} si el banco dijo
     * que no tiene planes de pago. Nunca la promoción (CLAUDE.md §11) ni el nombre que dice el plan, y
     * ningún plan que diga el nombre de otro cliente. Tampoco viaja al servidor de mensajes.
     */
    const val CAMPANA_PAX = "campanaPax"

    /** v536 · Las cifras de `cifrasPax`, en el orden en que se enseñan. */
    val EXTRAS = listOf(ATRASO, MORATORIOS, LIQUIDAR, SEMANAL)

    /** v536 · Lo que va en `cifrasPax`; null si no se leyó ninguna de las EXTRAS (la de antes se borra). */
    fun cifrasPax(j: Juntada, requerido: Long, hoyISO: String): Map<String, Any?>? {
        val leidas = EXTRAS.filter { j.cifras[it] != null }
        if (leidas.isEmpty()) return null
        val m = LinkedHashMap<String, Any?>()
        m["f"] = hoyISO
        m["r"] = requerido
        for (k in leidas) m[k] = j.cifras[k]
        return m
    }

    /**
     * v536 · Lo que va en `campanaPax`: los planes de este cliente (nombreCoincide no dice que sea
     * otro) o «sin campaña» si el banco lo dijo; null si en esta sesión no se leyó nada de campaña
     * (la guardada se queda como estaba).
     */
    fun campanaPax(j: Juntada, nombreCliente: String?, hoyISO: String): Map<String, Any?>? {
        val suyos = j.planes.filter { nombreCoincide(it.para, nombreCliente) != false }
        if (suyos.isNotEmpty()) {
            val planes = suyos.map { p ->
                val m = LinkedHashMap<String, Any?>()
                p.nombre?.trim()?.takeIf { it.isNotEmpty() }?.let { m["n"] = it }
                p.total?.let { m["t"] = it }
                p.inicial?.let { m["i"] = it }
                p.semanal?.let { m["s"] = it }
                p.plazo?.trim()?.takeIf { it.isNotEmpty() }?.let { m["p"] = it }
                m
            }
            return linkedMapOf("f" to hoyISO, "planes" to planes)
        }
        if (j.planes.isEmpty() && Pantalla.SIN_PLANES in j.pantallas) return linkedMapOf("f" to hoyISO, "sin" to true)
        return null
    }

    /**
     * v536 · Los planes guardados en `campanaPax` (sin «para»: el aviso de otro nombre es de la
     * lectura), o una lista vacía si dice «sin campaña» o no se entiende.
     */
    fun planesGuardados(campana: Any?): List<Plan> {
        val m = campana as? Map<*, *> ?: return emptyList()
        val planes = lista(m["planes"]) ?: return emptyList()
        return planes.mapNotNull { x ->
            val p = x as? Map<*, *> ?: return@mapNotNull null
            Plan((p["n"] as? String)?.trim()?.takeIf { it.isNotEmpty() }, numero(p["i"]), numero(p["s"]), numero(p["t"]),
                (p["p"] as? String)?.trim()?.takeIf { it.isNotEmpty() }, null)
        }
    }

    /** v536 · ¿`campanaPax` dice que el banco no tiene planes de pago para él? */
    fun sinCampanaGuardada(campana: Any?): Boolean = (campana as? Map<*, *>)?.get("sin") == true

    private val PAGOS_ATRASADOS_RX = Regex("(?im)^\\s*pagos atrasados\\s*\\n\\s*(\\d{1,3})\\s*$")

    /**
     * v515 · Los «Pagos atrasados» que dice el banco en «Explica el problema del atraso» (solo con
     * campaña), del texto que subió el Bluebird: la etiqueta y, en el texto siguiente, el número.
     * No se guarda en el cliente (los mensajes van en días): solo sirve para los días. null si esa
     * pantalla no se leyó o el número no viene justo después.
     */
    fun pagosDelBanco(j: Juntada): Long? =
        PAGOS_ATRASADOS_RX.find(j.crudo)?.groupValues?.get(1)?.toLongOrNull()?.takeIf { it in 1L..MAX_PAGOS_ATRASADOS }

    /** v507 · Más pagos atrasados que esto no cuadran (el pago semanal salió mal): no se calculan los días. */
    const val MAX_PAGOS_ATRASADOS = 156L

    /**
     * v507 · Los días de atraso, con lo que trae la pantalla Pago sugerido (la tienen todos los
     * clientes, con campaña o sin ella) y el día de pago del cliente. Los días no salen en ninguna
     * pantalla del banco (Angel, 13-nov):
     *   pago semanal      = sugerido − requerido (el sugerido es el requerido más el pago de la
     *                       semana: $1,339 − $971 = $368, el «Pago semanal» que enseña el banco);
     *   pagos atrasados   = v515: los «Pagos atrasados» que dice el banco, si se leyó «Explica el
     *                       problema del atraso» (pagosDelBanco); si no, atraso ÷ pago semanal, al
     *                       más cercano (v507 redondeaba hacia arriba: $384 ÷ $89 = 4.3 daba 5 y el
     *                       banco dice 4, 7 días de más; $948 ÷ $368 = 2.6 → 3 sigue igual);
     *   el pago más viejo = el último día de pago, HOY INCLUIDO, 7 días antes por cada pago atrasado
     *                       de más. v517: en su día de pago el banco ya cuenta el de hoy como atrasado
     *                       (Angel, 14-nov: «Pagos atrasados 8», atraso $2,936 = 8 × $360 y unos pesos,
     *                       el banco dice 49 días y la v507 daba 56: empezaba en el de la semana pasada);
     *   días de atraso    = de ese día a hoy, como el banco (la fecha del dato − el primer recibo
     *                       atrasado, CLAUDE.md §10).
     * Con atraso $0, 0. null si no se puede: sin el atraso, sin requerido o sugerido, sin día de
     * pago, o con un pago semanal que no cuadra (0 o menos, o más de MAX_PAGOS_ATRASADOS pagos).
     * Un cliente con más de un crédito puede dar menos días que el banco, que cuenta el más atrasado.
     */
    fun diasCalculados(
        requerido: Long?, sugerido: Long?, atraso: Long?, diaPago: Any?, ahoraMs: Long, zona: TimeZone,
        pagosBanco: Long? = null,
    ): Long? {
        if (atraso == null) return null
        if (atraso <= 0L) return 0L
        val pagos = if (pagosBanco != null && pagosBanco >= 1L) pagosBanco else {
            if (requerido == null || sugerido == null) return null
            val semanal = sugerido - requerido
            if (semanal <= 0L) return null
            maxOf(1L, (2L * atraso + semanal) / (2L * semanal))
        }
        if (pagos < 1L || pagos > MAX_PAGOS_ATRASADOS) return null
        val dia = Cartera.DIAS_SEMANA[(diaPago as? String)?.trim()] ?: return null
        val hoy = Calendar.getInstance(zona).apply { timeInMillis = ahoraMs }.get(Calendar.DAY_OF_WEEK) - 1
        val atras = (hoy - dia + 7) % 7
        return atras + 7L * (pagos - 1)
    }

    /**
     * v506 · Lo que se escribe en el cliente (`clientes/<k>`, update) con lo que leyó el Bluebird
     * para él: el requerido, el sugerido y `pagoFecha` = hoy, la fecha de las cifras, como la escriben
     * la carga del banco y la hoja Mensaje (herramientas/archivos-del-banco.md: «Va siempre junto con
     * requerido, sugerido y atraso»). Así las toman la hoja Mensaje, «Del banco», el renglón de
     * Clientes y el resumen. Hacen falta los dos (la pantalla Pago sugerido trae los dos): null si
     * falta uno.
     *
     * LOS DÍAS DE ATRASO no salen en el Bluebird (su «Atraso» es dinero):
     *   · Atraso $0: va al corriente, `diasAtraso` = 0.
     *   · v507 (`calcularDias`, Gala.DIAS_CALCULADOS): con atraso, los calculados (diasCalculados) y
     *     `diasCalculados` = true para decirlo en la ficha.
     *   · Si no se pueden calcular (sin día de pago) o con `calcularDias` en false, como en la v506:
     *     con días, se quedan y `diasFecha` dice de qué fecha son (FichaConsulta.fechaDias); sin días
     *     (o en 0), se quitan: debe, pero no se sabe cuántos.
     * `fechaDato` (de cargas viejas) se quita: manda sobre `pagoFecha` y dejaría la fecha vieja.
     *
     * v507 · «SIN DEUDA» SOLO (`sinDeuda`, Gala.SIN_DEUDA_SOLO): con requerido $0 y atraso $0, si no
     * está marcado, `sinDeudaHasta` = su próximo día de pago (SinDeuda.hasta), lo mismo que marca el
     * gestor al revisar la PAX; si debe y está marcado, la marca se quita: la PAX dice que sí debe.
     *
     * Solo lo que cambia; null si ya está todo igual (no se escribe dos veces lo mismo). Un valor
     * null en el mapa borra el campo (updateChildren).
     *
     * v536 · Con `extras` (Gala.TARJETA_DEL_BANCO), también lo demás que leyó: `cifrasPax` (atraso,
     * moratorios, liquidar y semanal) junto con el requerido y el sugerido, y `campanaPax` (los planes
     * de la campaña de `nombreCliente` o «sin campaña»), que va solo: se guarda aunque falte el
     * sugerido.
     */
    fun aGuardar(
        cliente: Map<String, Any?>,
        j: Juntada,
        ahoraMs: Long,
        zona: TimeZone,
        calcularDias: Boolean = true,
        sinDeuda: Boolean = true,
        extras: Boolean = false,
        nombreCliente: String? = null,
    ): Map<String, Any?>? {
        val hoyISO = hoyISO(ahoraMs, zona)
        val cambios = LinkedHashMap<String, Any?>()
        val req = j.cifras[REQUERIDO]
        val sug = j.cifras[SUGERIDO]
        if (req != null && sug != null) principales(cambios, cliente, j, req, sug, hoyISO, ahoraMs, zona, calcularDias, sinDeuda)
        if (extras) {
            if (req != null && sug != null) cambios[CIFRAS_PAX] = cifrasPax(j, req, hoyISO)
            campanaPax(j, nombreCliente, hoyISO)?.let { cambios[CAMPANA_PAX] = it }
        }
        val reales = cambios.filter { (k, v) -> !igual(cliente[k], v) }
        return if (reales.isEmpty()) null else LinkedHashMap(reales)
    }

    /** El requerido, el sugerido, su fecha, los días y «Sin deuda» (lo de la v506 y la v507). */
    private fun principales(
        cambios: MutableMap<String, Any?>,
        cliente: Map<String, Any?>,
        j: Juntada,
        req: Long,
        sug: Long,
        hoyISO: String,
        ahoraMs: Long,
        zona: TimeZone,
        calcularDias: Boolean,
        sinDeuda: Boolean,
    ) {
        cambios["pagoRequerido"] = req
        cambios["pagoSugerido"] = sug
        cambios["pagoFecha"] = hoyISO
        cambios["fechaDato"] = null
        val atraso = j.cifras[ATRASO]
        if (atraso != null) {
            val calculados = if (calcularDias) diasCalculados(req, sug, atraso, cliente["diaPago"], ahoraMs, zona, pagosDelBanco(j)) else null
            val dias = numero(cliente["diasAtraso"])
            when {
                atraso <= 0L -> {
                    cambios["diasAtraso"] = 0L
                    cambios["diasFecha"] = null
                    cambios["diasCalculados"] = null
                }
                calculados != null -> {
                    cambios["diasAtraso"] = calculados
                    cambios["diasFecha"] = null
                    cambios["diasCalculados"] = true
                }
                dias == null || dias <= 0L -> {
                    cambios["diasAtraso"] = null
                    cambios["diasFecha"] = null
                    cambios["diasCalculados"] = null
                }
                else -> {
                    // Se quedan los días: de la fecha que ya decían o de la de las cifras de antes.
                    val deCuando = iso(cliente["diasFecha"]) ?: iso(cliente["fechaDato"]) ?: iso(cliente["pagoFecha"])
                    cambios["diasFecha"] = deCuando?.takeIf { it < hoyISO }
                }
            }
            if (sinDeuda) {
                val marcado = SinDeuda.vigente(cliente["sinDeudaHasta"], ahoraMs, zona)
                if (req <= 0L && atraso <= 0L) {
                    if (!marcado) cambios["sinDeudaHasta"] = SinDeuda.hasta(cliente["diaPago"], ahoraMs, zona)
                } else if (marcado) {
                    cambios["sinDeudaHasta"] = null
                }
            }
        }
    }

    /**
     * v507 · Lo que dice el estado de la caja al guardar: GUARDADO y, del cliente como quedó, lo que
     * vale saber: «Sin deuda hasta el miércoles 18.», «16 días de atraso, calculados.» o, si debe y no
     * se pudieron calcular los días, por qué. `cambios`: lo que se acaba de escribir (null: nada).
     */
    fun textoGuardado(cliente: Map<String, Any?>, cambios: Map<String, Any?>?, j: Juntada, ahoraMs: Long, zona: TimeZone): String {
        val c = LinkedHashMap(cliente).apply { cambios?.let { putAll(it) } }
        val atraso = j.cifras[ATRASO]
        val extra = when {
            SinDeuda.vigente(c["sinDeudaHasta"], ahoraMs, zona) && (j.cifras[REQUERIDO] ?: 1L) <= 0L && (atraso ?: 1L) <= 0L ->
                SinDeuda.frase(c["sinDeudaHasta"], zona) + "."
            atraso == null || atraso <= 0L -> null
            c["diasCalculados"] == true -> numero(c["diasAtraso"])?.let { d -> ClientesGala.miles(d.toInt()) + (if (d == 1L) " día" else " días") + " de atraso, calculados." }
            Cartera.DIAS_SEMANA[(c["diaPago"] as? String)?.trim()] == null -> "Sin día de pago: los días de atraso no se pudieron calcular."
            else -> null
        }
        return if (extra == null) GUARDADO else "$GUARDADO $extra"
    }

    /** v536 · La campaña se guardó, las cifras todavía no (falta el requerido o el sugerido). */
    const val CAMPANA_SIN_CIFRAS = "La campaña quedó guardada en el cliente. Para guardar las cifras, abre también Pago sugerido en el Bluebird."

    /**
     * v536 · El estado de lo guardado, para la caja: qué falta (FALTA_SUGERIDO, o CAMPANA_SIN_CIFRAS si
     * con `extras` la campaña sí se guardó) o, con el requerido y el sugerido, textoGuardado.
     */
    fun estadoGuardado(
        cliente: Map<String, Any?>,
        cambios: Map<String, Any?>?,
        j: Juntada,
        ahoraMs: Long,
        zona: TimeZone,
        extras: Boolean,
        nombreCliente: String?,
    ): String {
        val falta = faltaParaGuardar(j)
        if (falta != null) return if (extras && campanaPax(j, nombreCliente, hoyISO(ahoraMs, zona)) != null) CAMPANA_SIN_CIFRAS else falta
        return textoGuardado(cliente, cambios, j, ahoraMs, zona)
    }

    /** Cuando no se pudo copiar lo leído, con lo que dijo Android (CLAUDE.md §8). */
    fun noCopio(detalle: String?): String =
        "No se pudo copiar lo leído (" + (detalle?.trim()?.takeIf { it.isNotEmpty() } ?: "sin detalle") + ")."

    /** Cuando no se pudo pedir la lectura, con el motivo (CLAUDE.md §8). */
    fun noEmpezo(motivo: String?): String =
        "No se pudo empezar a leer (" + (motivo?.trim()?.takeIf { it.isNotEmpty() } ?: "sin detalle") + " · paso: sesión)."
}
