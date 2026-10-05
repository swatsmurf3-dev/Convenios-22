package mx.controla.convau.fotos

import mx.controla.convau.Cartera
import mx.controla.convau.HoyContrato
import java.util.Calendar
import java.util.TimeZone
import kotlin.random.Random

/**
 * Una cartera inventada con la forma y la escala de la real (CLAUDE.md §0 y
 * §10): ~320 clientes, 12 zonas de Ciudad Victoria más Jaumave y «Sin
 * zona», nombres en los dos órdenes y largos, rutas sin monto, vencidos de
 * pocos y muchos días, liquidados y cobrados hoy. Nada de seis clientes y
 * «Centro». Semilla fija: las fotos salen iguales en cada corrida (con «ahora»
 * fijo en AHORA).
 */
object CarteraDePrueba {

    val ZONA_HORARIA: TimeZone = TimeZone.getTimeZone("America/Monterrey")

    private val ZONAS = listOf(
        "Centro", "Pedro Sosa", "Mainero", "Tamatán", "Echeverría", "Libertad",
        "Las Brisas", "Infonavit Framboyanes", "Valle de Aguayo", "Revolución Verde",
        "Vamos Tamaulipas Poniente", "Hidalgo Oriente", "Jaumave", ""
    )
    private val PESO_ZONA = listOf(30, 28, 27, 26, 30, 25, 24, 29, 27, 22, 26, 23, 18, 5)

    private val NOMBRES = listOf(
        "María Guadalupe", "José Luis", "Juana", "Francisco Javier", "Ana Laura", "Kenia Judith",
        "Rosa Elena", "Juan Carlos", "Ma. del Carmen", "Alejandra", "Ricardo", "Leticia",
        "Brenda Yaneth", "Héctor Hugo", "Martha Patricia", "Óscar", "Yolanda", "Jesús Alberto",
        "Norma Alicia", "Luis Fernando", "Sandra", "Raúl", "Claudia Ivette", "Gerardo",
        "Maribel", "Eduardo", "Eduardo Daniel", "Perla Lizeth", "Arturo", "Silvia", "Rogelio",
        "María de los Ángeles", "Ernesto", "Diana Laura", "Margarita", "Josefina", "Tomás"
    )
    private val APELLIDOS = listOf(
        "Hernández", "Martínez", "Rodríguez", "García", "Ruvalcaba", "Castillo", "Zúñiga",
        "Villarreal", "Treviño", "Cárdenas", "Ibarra", "Salazar", "Peña", "Montelongo",
        "Balderas", "de la Garza", "Rangel", "Guevara", "Sánchez", "Lara", "Medina",
        "Castañeda", "Vázquez", "Torres", "Puente", "Olvera", "Maldonado", "Rocha", "Báez"
    )
    private val CALLES = listOf(
        "C. HIDALGO", "C. 5 DE MAYO", "AV. FRANCISCO I. MADERO", "C. MATAMOROS", "C. ALDAMA",
        "C. JUAN B. TIJERINA", "C. ZARAGOZA", "BLVD. TAMAULIPAS", "C. MORELOS", "C. GUERRERO",
        "C. PINO SUÁREZ", "PRIV. LOS FRESNOS", "C. ANDADOR LAS PALMAS", "C. ROSALES"
    )
    private val DIAS = listOf("Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado")
    private val NOTAS = listOf("", "", "", "Paga en la tienda de la esquina", "Buscar después de las 4",
        "Trabaja en el mercado", "Avisar al aval si no está", "")

    /**
     * «Ahora» fijo: lunes 5 de octubre de 2026, 11:20 en Ciudad Victoria.
     * Media jornada: ya hay cobrados, faltan muchos. Las pantallas que
     * arman con System.currentTimeMillis() se alimentan aquí con este
     * instante, para que la foto no cambie con el día en que se corre.
     */
    val AHORA: Long = Calendar.getInstance(ZONA_HORARIA).apply {
        clear(); set(2026, Calendar.OCTOBER, 5, 11, 20, 0)
    }.timeInMillis

    private fun hoyCal(): Calendar = Calendar.getInstance(ZONA_HORARIA).apply { timeInMillis = AHORA }

    fun fechaDM(c: Calendar): String =
        "${c.get(Calendar.DAY_OF_MONTH)}/${c.get(Calendar.MONTH) + 1}/${c.get(Calendar.YEAR)}"

    private fun iso(c: Calendar): String =
        String.format("%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))

    private fun diaNombre(c: Calendar): String =
        HoyContrato.DIAS_ES[c.get(Calendar.DAY_OF_WEEK) - 1]

    /** Clave → nodo de Firebase, en el orden en que los da el SDK (por clave). */
    val crudos: List<Pair<String, Map<String, Any?>>> by lazy { generar() }

    private fun generar(): List<Pair<String, Map<String, Any?>>> {
        val r = Random(42)
        val hoy = hoyCal()
        val hoyDia = diaNombre(hoy)
        val salida = ArrayList<Pair<String, Map<String, Any?>>>()
        var n = 0
        var ordenRuta = 1
        for ((iz, zona) in ZONAS.withIndex()) {
            repeat(PESO_ZONA[iz]) {
                n++
                val clave = "-OC" + String.format("%05d", n) + "x" + (r.nextInt(900) + 100)
                val apellidos = APELLIDOS[r.nextInt(APELLIDOS.size)] + " " + APELLIDOS[r.nextInt(APELLIDOS.size)]
                val nombrePila = NOMBRES[r.nextInt(NOMBRES.size)]
                val nombre = if (r.nextInt(10) < 3) (apellidos + " " + nombrePila).uppercase() else "$nombrePila $apellidos"
                val esRuta = r.nextInt(100) < 14
                // Repartidos en la semana (un sexto toca hoy); Jaumave, cargado al día de ir.
                val diaPago = if (zona == "Jaumave" && r.nextInt(3) == 0) hoyDia else DIAS[r.nextInt(DIAS.size)]
                val numeroPagos = listOf(20, 24, 26, 30, 36, 40)[r.nextInt(6)]
                val cuota = listOf(150, 180, 220, 250, 304, 350, 400, 450, 520, 650, 1250)[r.nextInt(11)]
                val semanas = r.nextInt(2, numeroPagos + 4)
                // fechaInicio alineada con el día de pago, `semanas` atrás.
                val ini = hoyCal().apply {
                    add(Calendar.DAY_OF_YEAR, -7 * semanas)
                    val objetivo = Cartera.DIAS_SEMANA[diaPago]!! + 1
                    while (get(Calendar.DAY_OF_WEEK) != objetivo) add(Calendar.DAY_OF_YEAR, -1)
                }
                val pagoIdx = minOf(semanas + 1, numeroPagos)
                val tiro = r.nextInt(100)
                val atraso = when {
                    tiro < 62 -> 0
                    tiro < 80 -> r.nextInt(1, 3)
                    tiro < 94 -> r.nextInt(3, 13)
                    else -> -99 // liquidado
                }
                val cobradoHoy = diaPago == hoyDia && atraso == 0 && r.nextInt(100) < 25
                // El pago de hoy cuenta en pagoIdx: quien paga hoy y no ha
                // pasado el gestor todavía va un pago abajo (así lo calcula la app).
                val debeHoy = diaPago == hoyDia && atraso == 0 && !cobradoHoy
                val realizados = when {
                    atraso == -99 -> numeroPagos
                    debeHoy -> maxOf(0, pagoIdx - 1)
                    else -> maxOf(0, pagoIdx - atraso)
                }
                val hist = ArrayList<Map<String, Any?>>()
                val f = ini.clone() as Calendar
                for (k in 0 until realizados) {
                    hist.add(mapOf("fecha" to fechaDM(f), "monto" to cuota.toLong(), "nota" to if (r.nextInt(9) == 0) "abonó en tienda" else ""))
                    f.add(Calendar.DAY_OF_YEAR, 7)
                }
                val m = LinkedHashMap<String, Any?>()
                m["nombre"] = nombre
                m["numCliente"] = "01-01-0" + (9300 + r.nextInt(80)) + "-" + (1700000 + r.nextInt(99999))
                m["telefono"] = if (r.nextInt(12) == 0) "" else "834" + (1000000 + r.nextInt(8999999))
                m["domicilio"] = CALLES[r.nextInt(CALLES.size)] + " " + (r.nextInt(1, 2400)) +
                    (if (zona.isNotEmpty()) " COL. " + zona.uppercase() else "")
                m["zona"] = zona
                m["diaPago"] = diaPago
                m["fechaInicio"] = iso(ini)
                m["notas"] = NOTAS[r.nextInt(NOTAS.size)]
                if (esRuta) {
                    m["tipo"] = "ruta"
                    if (ordenRuta <= 14 && r.nextBoolean()) {
                        m["ordenRuta"] = ordenRuta++.toLong()
                        if (r.nextInt(5) > 0) m["pagoRequerido"] = (r.nextInt(4, 40) * 50).toLong()
                        m["diasAtraso"] = r.nextInt(8, 160).toLong()
                    }
                } else {
                    m["tipo"] = "convenio"
                    m["numeroPagos"] = numeroPagos.toLong()
                    m["pagosRealizados"] = realizados.toLong()
                    m["cuotaSemanal"] = cuota.toLong()
                    m["pagoInicial"] = (cuota * 2).toLong()
                    m["historialPagos"] = hist
                    if (r.nextInt(15) == 0) m["calidadPagoManual"] = listOf("buena", "regular", "batallozo")[r.nextInt(3)]
                }
                salida.add(clave to m)
            }
        }
        return salida.sortedBy { it.first }
    }

    /** /zonas: el catálogo de Ajustes → Gestionar zonas (clave push → nombre). */
    val zonas: Map<String, Any?> by lazy {
        ZONAS.filter { it.isNotEmpty() }.withIndex().associate { (i, z) -> "-Zn" + String.format("%03d", i) to z }
    }

    /**
     * /compromisos: lo que el gestor anotó en la calle. De hoy (con y sin
     * hora), atrasados, de los próximos días y ya cerrados.
     */
    val compromisos: Map<String, Any?> by lazy {
        val r = Random(7)
        val conv = crudos.filter { it.second["tipo"] == "convenio" }
        fun dia(d: Int) = iso(hoyCal().apply { add(Calendar.DAY_OF_YEAR, d) })
        val salida = LinkedHashMap<String, Any?>()
        val plan = listOf(
            Triple(0, "pago", "pendiente"), Triple(0, "pago", "pendiente"), Triple(0, "nota", "pendiente"),
            Triple(0, "pago", "cumplido"), Triple(-1, "pago", "pendiente"), Triple(-3, "nota", "pendiente"),
            Triple(-2, "pago", "incumplido"), Triple(1, "pago", "pendiente"), Triple(2, "nota", "pendiente"),
            Triple(4, "pago", "pendiente"), Triple(0, "pago", "pendiente"), Triple(-6, "pago", "pendiente")
        )
        for ((i, p) in plan.withIndex()) {
            val (d, tipo, estado) = p
            val c = conv[(i * 23 + 5) % conv.size]
            val m = LinkedHashMap<String, Any?>()
            m["clienteKey"] = c.first
            m["tipo"] = tipo
            m["fecha"] = dia(d)
            if (r.nextBoolean()) m["hora"] = listOf("09:30", "12:00", "16:00", "18:30")[r.nextInt(4)]
            if (tipo == "pago") m["monto"] = ((c.second["cuotaSemanal"] as Long) * (1 + r.nextInt(3)))
            m["nota"] = if (tipo == "nota") listOf("Pasar por el recibo de luz para el cambio de domicilio",
                "Dijo que su hijo deposita el viernes", "Regresar con el aval")[i % 3] else
                listOf("", "Me lo deja con la vecina", "Paga cuando le pague el patrón")[i % 3]
            m["estado"] = estado
            m["creadoEn"] = AHORA - (5 + i) * 86_400_000L
            if (estado != "pendiente") m["cerradoEn"] = AHORA - 3_600_000L
            salida["-Cm" + String.format("%03d", i)] = m
        }
        salida
    }

    /** El cliente con más compromisos anotados, para sus pendientes. */
    val clienteConCompromisos: String by lazy {
        compromisos.values.map { (it as Map<*, *>)["clienteKey"] as String }.groupingBy { it }.eachCount().maxByOrNull { it.value }!!.key
    }

    // ── Los mismos modelos que arma FirebaseNativeBridge desde el nodo ──

    private fun num(v: Any?): Int = when (v) {
        is Long -> v.toInt(); is Double -> v.toInt(); is Int -> v
        null -> 0
        else -> v.toString().toDoubleOrNull()?.toInt() ?: 0
    }

    private fun numero(v: Any?): Double? = when (v) {
        is Double -> v; is Long -> v.toDouble(); is Int -> v.toDouble()
        is String -> v.trim().toDoubleOrNull()
        else -> null
    }

    @Suppress("UNCHECKED_CAST")
    private fun historial(m: Map<String, Any?>): List<Map<String, Any?>> =
        (m["historialPagos"] as? List<Map<String, Any?>>) ?: emptyList()

    fun aCartera(clave: String, m: Map<String, Any?>): Cartera.Cliente = Cartera.Cliente(
        tipo = m["tipo"]?.toString(),
        numeroPagos = num(m["numeroPagos"]),
        pagosRealizados = num(m["pagosRealizados"]),
        cuotaSemanal = num(m["cuotaSemanal"]),
        fechaInicio = m["fechaInicio"]?.toString(),
        diaPago = m["diaPago"]?.toString(),
        liquidadoManual = m["liquidadoManual"] == true,
        calidadPagoManual = m["calidadPagoManual"]?.toString(),
        historialPagos = historial(m).mapNotNull { it["fecha"]?.toString() },
        clave = clave,
        zona = m["zona"]?.toString(),
        domLat = numero(m["domLat"]),
        domLng = numero(m["domLng"]),
    )

    fun aHoy(clave: String, m: Map<String, Any?>): HoyContrato.Cliente = HoyContrato.Cliente(
        base = aCartera(clave, m),
        nombre = m["nombre"],
        numCliente = m["numCliente"],
        domicilio = m["domicilio"],
        telefono = m["telefono"],
        zona = m["zona"],
        cuotaSemanal = numero(m["cuotaSemanal"]),
        pagos = historial(m).map { HoyContrato.Pago(it["fecha"] as? String, numero(it["monto"])) },
    )

    val hoy: List<HoyContrato.Cliente> by lazy { crudos.map { aHoy(it.first, it.second) } }

    /** Mapas y listas de Kotlin a org.json (lo mismo que aJson de los *Directo). */
    fun aJson(v: Any?): Any = when (v) {
        null -> org.json.JSONObject.NULL
        is Map<*, *> -> org.json.JSONObject().also { o -> for ((k, x) in v) o.put(k.toString(), aJson(x)) }
        is List<*> -> org.json.JSONArray().also { a -> for (x in v) a.put(aJson(x)) }
        else -> v
    }

    /** El primer cliente que cumple, para las fichas. */
    fun primero(f: (Map<String, Any?>) -> Boolean): Pair<String, Map<String, Any?>> = crudos.first { f(it.second) }
}
