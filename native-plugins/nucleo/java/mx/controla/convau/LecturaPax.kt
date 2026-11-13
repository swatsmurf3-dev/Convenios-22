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
 * cliente. En la v503 nada de esto se guarda en el cliente: solo se ve.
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

    /** La misma pantalla con lo mismo no se vuelve a subir antes de esto, salvo que se haya vuelto a abrir. */
    const val REPETIR_MS = 30_000L

    /** Topes al recorrer una pantalla: textos que se toman y nodos que se visitan. */
    const val MAX_TEXTOS = 150
    const val MAX_NODOS = 3000

    /** Tope del texto crudo que se sube de cada pantalla (para «Copiar lo leído»). */
    const val MAX_CRUDO = 3000

    /** La firma de la app del banco: la barra de pasos de arriba, en todas sus pantallas. */
    val PASOS = listOf("Prepárate", "En ruta", "Localiza", "Contacta", "Cobra")

    enum class Pantalla(val clave: String, val nombre: String) {
        SUGERIDO("sugerido", "Pago sugerido"),
        REQUERIDO("requerido", "Pago requerido"),
        ATRASO("atraso", "Explica el atraso"),
        PLAN("plan", "Plan de campaña"),
    }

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

    /** ¿Es una pantalla de la app del banco? Tiene los cinco pasos de la barra de arriba. */
    fun esDelBanco(textos: List<String>): Boolean = textos.map { normal(it) }.toSet().containsAll(PASOS_N)

    /** Qué pantalla es, o null si no es una de las que se leen (o no es de la app del banco). */
    fun pantalla(textos: List<String>): Pantalla? {
        val n = textos.map { normal(it) }
        if (!n.toSet().containsAll(PASOS_N)) return null
        if (n.any { it == "explica el problema del atraso" }) return Pantalla.ATRASO
        if (n.any { it.startsWith("el mejor plan para") || it == "total a pagar con el plan" || it == "formalizar plan" }) return Pantalla.PLAN
        if (n.any { it == "pago sugerido" }) return Pantalla.SUGERIDO
        if (n.any { it == "pago requerido" }) return Pantalla.REQUERIDO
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
    private val PLAZO_AL_INICIO = Regex("^plazo\\s*", RegexOption.IGNORE_CASE)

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
    ).mapValues { (_, v) -> v.sortedByDescending { it.first.length } }

    private class Item(val i: Int, val x: Texto, val n: String)

    /** Lee una pantalla con sus cajas. null si no es una de las que se leen. */
    fun leer(textos: List<Texto>): Lectura? {
        val limpios = textos.map { it.copy(t = it.t.replace(' ', ' ').trim()) }.filter { it.t.isNotEmpty() }.take(MAX_TEXTOS)
        val crudos = limpios.map { it.t }
        val p = pantalla(crudos) ?: return null
        val etiquetas = ETIQUETAS.getValue(p)
        val items = limpios.mapIndexed { i, x -> Item(i, x, normal(x.t)) }
        val cifras = LinkedHashMap<String, Long>()
        var plazo: String? = null
        fun poner(k: String, v: Long) { if (k !in cifras) cifras[k] = v }

        // 1. Etiqueta y cifra en el mismo texto («Pago requerido Cobra $971»).
        val sueltas = ArrayList<Pair<Item, String>>() // etiquetas solas, esperando su cifra
        val usados = HashSet<Int>()
        for (item in items) {
            val e = etiquetas.firstOrNull { (et, _) -> item.n == et || item.n.startsWith("$et ") } ?: continue
            usados.add(item.i)
            if (item.n == e.first) {
                sueltas.add(item to e.second)
                continue
            }
            val resto = item.n.substring(e.first.length).trim()
            if (e.second == PLAZO) {
                if (SEMANAS.matches(resto)) plazo = item.x.t.replace(PLAZO_AL_INICIO, "").trim()
            } else {
                dinero(resto)?.let { v -> poner(e.second, v) }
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
    fun leerTextos(textos: List<String>): Lectura? = leer(textos.map { Texto(it) })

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
     * El nombre del plan y para quién es. El nombre es el texto justo debajo de
     * «El mejor plan para …» (con cajas) o el que le sigue (sin cajas).
     */
    private fun nombreDelPlan(items: List<Item>): Pair<String?, String?> {
        val h = items.firstOrNull { it.n.startsWith("el mejor plan para") } ?: return null to null
        val para = h.x.t.replace(MEJOR_PLAN, "").trim().ifEmpty { null }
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

    /** Dónde se guarda en `lecturaPax/pantallas`: una por pantalla y una por plan. Sin . # $ [ ] / */
    fun clave(l: Lectura): String {
        if (l.pantalla != Pantalla.PLAN) return l.pantalla.clave
        val base = l.plan?.nombre?.let { normal(it) }?.takeIf { it.isNotEmpty() } ?: ("total " + (l.plan?.total ?: 0))
        return "plan_" + base.replace(Regex("[^a-z0-9]+"), "_").trim('_').take(40).ifEmpty { "sin_nombre" }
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

    /** Lo juntado de un cliente: las cifras (la más nueva de cada una), sus planes y qué pantallas llegaron. */
    data class Juntada(
        val desdeMs: Long,
        val cifras: Map<String, Long>,
        val planes: List<Plan>,
        val pantallas: List<Pantalla>,
        val ultimoMs: Long?,
        val crudo: String,
    )

    /**
     * Junta lo que leyó el Bluebird para `clienteId` desde que empezó su sesión.
     * null si la sesión es de otro cliente, ya venció o no hay.
     */
    fun juntar(valor: Any?, clienteId: String, ahoraMs: Long): Juntada? {
        val s = sesion(valor) ?: return null
        if (s.cliente != clienteId || ahoraMs - s.ms > SESION_MS) return null
        val nuevas = guardadas(valor).filter { it.ms >= s.ms }
        val cifras = LinkedHashMap<String, Long>()
        val planes = LinkedHashMap<String, Plan>()
        val pantallas = ArrayList<Pantalla>()
        for (g in nuevas) {
            cifras.putAll(g.cifras)
            g.plan?.let { planes[g.clave] = it }
            if (g.pantalla !in pantallas) pantallas.add(g.pantalla)
        }
        val crudo = nuevas.joinToString("\n\n") { "— " + it.pantalla.nombre + " —\n" + it.crudo }
        return Juntada(s.ms, cifras, planes.values.toList(), pantallas, nuevas.maxOfOrNull { it.ms }, crudo)
    }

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
     * ¿El nombre del plan («El mejor plan para Lucia Nereyda») es de este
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

    /** ¿Algún plan dice otro nombre? (para pintar el aviso en ámbar). */
    fun hayOtroNombre(j: Juntada, nombreCliente: String?): Boolean = j.planes.any { nombreCoincide(it.para, nombreCliente) == false }

    const val SIN_REGLA = "Falta la regla «lecturaPax» en Firebase: sin ella no llega lo que lee el Bluebird."
    const val SIN_LECTOR = "El Bluebird no ha mandado nada. En el Bluebird: entra a Conv·AU con tu usuario y préndela en Ajustes → Accesibilidad."
    const val ESPERANDO = "Esperando: abre en el Bluebird Pago sugerido, Pago requerido o los planes de este cliente."

    /** El renglón de estado debajo de las cifras. Nunca vacío. */
    fun estado(j: Juntada, sinRegla: Boolean, lectorMs: Long?): String {
        if (sinRegla) return SIN_REGLA
        if (j.pantallas.isEmpty()) return if (lectorMs == null) SIN_LECTOR else ESPERANDO
        return "Leído: " + j.pantallas.joinToString(" · ") { it.nombre } + ". " + PRUEBA
    }

    /** Cuando no se pudo copiar lo leído, con lo que dijo Android (CLAUDE.md §8). */
    fun noCopio(detalle: String?): String =
        "No se pudo copiar lo leído (" + (detalle?.trim()?.takeIf { it.isNotEmpty() } ?: "sin detalle") + ")."

    /** Cuando no se pudo pedir la lectura, con el motivo (CLAUDE.md §8). */
    fun noEmpezo(motivo: String?): String =
        "No se pudo empezar a leer (" + (motivo?.trim()?.takeIf { it.isNotEmpty() } ?: "sin detalle") + " · paso: sesión)."
}
