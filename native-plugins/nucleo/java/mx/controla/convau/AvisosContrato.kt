package mx.controla.convau

import java.util.Calendar
import java.util.GregorianCalendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * AvisosContrato — los dos avisos locales del día, del lado nativo (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Port de lo que decide los dos avisos locales que hoy programa JS:
 *
 *   · 9001, 8:00  · window.programarResumenManana(pendientesManana, vencidosTotal)
 *   · 9002, 20:00 · window.programarRecordatorioNoche(pendientesHoy)
 *
 * Los NÚMEROS los cuenta `renderHoy()` (función protegida, index.html)
 * sobre la cartera; la HORA y el TEXTO los arma el primer <script>
 * clásico de index.html. Aquí sale todo junto desde la cartera CRUDA que
 * lee FirebaseNativeBridge (clientesCrudosParaEspejo), sin el WebView.
 *
 * DOS USOS, EL MISMO CÁLCULO:
 *
 *   · AvisosNativos.kt PROGRAMA los dos avisos con esto (decidir(), al
 *     final del archivo) desde la v417: con AlarmManager, en cada
 *     lectura nativa de la cartera, sin esperar al WebView.
 *   · El espejo (EspejosDesdeJs, rama "avisos") sigue comparándolo con
 *     lo que calcula JS cada vez que renderHoy pasa por los avisos.
 *     Una diferencia ahí es una diferencia en lo que de verdad suena.
 *
 * ─────────────────────────────────────────────────────────────────
 * QUÉ SE COMPARA Y QUÉ NO
 * ─────────────────────────────────────────────────────────────────
 * Entra en la comparación todo lo que sale de la cartera y del reloj:
 * los números, la hora a la que se programaría el aviso (en texto y en
 * milisegundos) y su texto. Para el de la noche, además, si se
 * programaría (hay pendientes y aún no son las 20:00).
 *
 * Queda FUERA del espejo si el aviso está encendido y si Android dio el
 * permiso. No son cálculo: son estado del teléfono. Por eso JS manda su
 * parte del espejo aunque el aviso esté apagado. Para programar, los
 * interruptores llegan por AvisosPlugin.configurar() y el permiso lo
 * consulta AvisosNativos al publicar.
 *
 * ─────────────────────────────────────────────────────────────────
 * EL RELOJ Y LA ZONA
 * ─────────────────────────────────────────────────────────────────
 * El instante lo manda JS (`ahoraMs`), para que los dos lados cuenten
 * el MISMO día: si Kotlin leyera su propio reloj, un renderHoy a las
 * 23:59:59 se compararía contra el día siguiente.
 *
 * La zona es la del teléfono, igual que en JS: `new Date().setHours(8)`
 * usa la del WebView, que es la del sistema, y aquí la da
 * TimeZone.getDefault(). En campo es la de México (America/Monterrey,
 * sin horario de verano desde 2022; la frontera de Tamaulipas sí lo
 * tiene). Las pruebas la pasan explícita para no depender de la del CI.
 *
 * Se usa GregorianCalendar y no Calendar.getInstance(): este último
 * elige el calendario por el idioma del teléfono (budista en tailandés,
 * imperial en japonés) y JS siempre cuenta en gregoriano.
 *
 * Las fechas que se comparan se ARMAN A MANO (CLAUDE.md §7): el
 * historial guarda "28/9/2026" sin ceros y el formateador de Android
 * daría "28/09/2026", y con eso ningún cobro del día se reconocería.
 *
 * ─────────────────────────────────────────────────────────────────
 * PORTADO LÍNEA POR LÍNEA, NO "MEJORADO"
 * ─────────────────────────────────────────────────────────────────
 * Mismo criterio que Cartera.kt y HoyContrato.kt. El estado del cliente
 * es Cartera.estado(), con sus diferencias ya anotadas contra el JS
 * (numeroPagos ausente, fechaInicio sin ceros, números como texto,
 * liquidadoManual que no es booleano): si alguna aparece en campo, el
 * espejo la dirá aquí igual que en Hoy, y se corrige en los dos lados.
 *
 * Lo prueban AvisosContratoTest en el CI y herramientas/espejo-avisos.mjs,
 * que transcribe este archivo y lo compara contra el renderHoy y los
 * avisos REALES de index.html ejecutados de verdad.
 */
object AvisosContrato {

    /**
     * Interruptor del espejo de los avisos. En false no se compara nada y
     * Ajustes → Permisos dice «apagado». No toca los avisos: esos los
     * sigue programando JS, esté como esté esto.
     */
    const val ACTIVO = true

    /** Las horas del script clásico: `setHours(8, 0, 0, 0)` y `setHours(20, 0, 0, 0)`. */
    const val HORA_MANANA = 8
    const val HORA_NOCHE = 20

    /** Un cliente con lo que miran los avisos: su estado y las fechas de sus pagos. */
    data class Cliente(val base: Cartera.Cliente, val fechasPago: List<String>)

    /** Los tres números que renderHoy le pasa a los avisos. */
    data class Conteos(val pendientesHoy: Int, val pendientesManana: Int, val vencidosTotal: Int)

    /** Lo que JS puede mandar en `cual`. Otra cosa no se compara. */
    fun comparable(cual: String, ahoraMs: Long): Boolean =
        (cual == "manana" || cual == "noche") && ahoraMs > 0L

    // ── De la cartera cruda al cliente ──────────────────────────────

    /**
     * Un cliente tal como lo guarda Firebase (el mapa que da
     * DataSnapshot.value: String, Long, Double, Boolean, List, Map).
     *
     * Los campos del estado se leen EXACTAMENTE como los lee
     * FirebaseNativeBridge.aCliente() para Hoy: si aquí se leyeran de
     * otra forma, este espejo y el de Hoy podrían contradecirse sobre el
     * mismo cliente.
     *
     * Del historial solo cuenta la fecha, y solo si es texto: en JS
     * `h.fecha === '28/9/2026'` es estricto, así que un pago guardado
     * como texto suelto (un formato viejo, sin `.fecha`) o una fecha
     * guardada como número nunca son un cobro de hoy. El historial llega
     * como List (índices 0, 1, 2…) o como Map (claves de push): JS los
     * lee igual (getHist), y aquí también.
     *
     * Un historial con HUECOS (un pago borrado de en medio: índices 0 y 2
     * sin el 1) aquí llega como una lista con un null, que se salta. Hasta
     * la v420, en JS, getHist() lo copiaba con `[...arr]`, el hueco se
     * volvía undefined y `h.fecha` reventaba: renderHoy se caía antes de
     * llegar a los avisos. v421: getHist quita los huecos y renderHoy lee
     * `h&&h.fecha`: los avisos se programan (lo prueba espejo-avisos.mjs).
     */
    fun desdeCrudo(clave: String, v: Map<String, Any?>): Cliente {
        fun txt(k: String): String? = v[k]?.toString()
        fun num(k: String): Int {
            val x = v[k] ?: return 0
            return when (x) {
                is Long -> x.toInt()
                is Double -> x.toInt()
                is Int -> x
                else -> x.toString().toDoubleOrNull()?.toInt() ?: 0
            }
        }
        val pagos: Collection<Any?> = when (val h = v["historialPagos"]) {
            is List<*> -> h
            is Map<*, *> -> h.values
            else -> emptyList<Any?>()
        }
        val fechas = ArrayList<String>()
        for (p in pagos) {
            val f = (p as? Map<*, *>)?.get("fecha") as? String
            if (f != null) fechas.add(f)
        }
        val base = Cartera.Cliente(
            tipo = txt("tipo"),
            numeroPagos = num("numeroPagos"),
            pagosRealizados = num("pagosRealizados"),
            fechaInicio = txt("fechaInicio"),
            diaPago = txt("diaPago"),
            liquidadoManual = v["liquidadoManual"] == true,
            clave = clave,
        )
        return Cliente(base, fechas)
    }

    // ── Fechas y horas, armadas a mano ──────────────────────────────

    private fun calendario(ms: Long, zona: TimeZone): GregorianCalendar {
        val cal = GregorianCalendar(zona)
        cal.timeInMillis = ms
        return cal
    }

    /**
     * `ahora.toLocaleDateString('es-MX')`: D/M/AAAA SIN ceros, en la zona
     * dada. Es con lo que renderHoy busca el cobro de hoy en el historial.
     */
    fun fechaDelHistorial(ahoraMs: Long, zona: TimeZone): String {
        val cal = calendario(ahoraMs, zona)
        return "" + cal.get(Calendar.DAY_OF_MONTH) + "/" + (cal.get(Calendar.MONTH) + 1) + "/" + cal.get(Calendar.YEAR)
    }

    /**
     * La hora del aviso para leerla en Ajustes → Permisos: "29/9/2026 8:00".
     * La misma que arma el espejo en JS con getDate(), getHours()… Va
     * además de los milisegundos porque un «horaMs: JS 1790690400000 ·
     * nativo 1790776800000» no se entiende en la calle.
     */
    fun horaATexto(cal: Calendar): String {
        val min = cal.get(Calendar.MINUTE)
        return "" + cal.get(Calendar.DAY_OF_MONTH) + "/" + (cal.get(Calendar.MONTH) + 1) + "/" + cal.get(Calendar.YEAR) +
            " " + cal.get(Calendar.HOUR_OF_DAY) + ":" + (if (min < 10) "0" else "") + min
    }

    /** `d.setHours(h, 0, 0, 0)`: la misma fecha, a esa hora en punto. */
    private fun aLas(ahoraMs: Long, hora: Int, zona: TimeZone): GregorianCalendar {
        val cal = calendario(ahoraMs, zona)
        cal.set(Calendar.HOUR_OF_DAY, hora)
        cal.set(Calendar.MINUTE, 0)
        cal.set(Calendar.SECOND, 0)
        cal.set(Calendar.MILLISECOND, 0)
        return cal
    }

    // ── Los números: la parte de renderHoy ──────────────────────────

    /**
     * renderHoy(), solo lo que llega a los avisos:
     *
     *   pendientesHoy    = de hoy (día de pago = hoy, sin liquidados),
     *                      sin cobro de hoy en el historial y sin ruta.
     *                      Es `totalPendientes`, lo que recibe el de la
     *                      noche. Un vencido cuyo día es hoy SÍ cuenta.
     *   pendientesManana = día de pago = el día en que SUENA el de las
     *                      8:00 (v421): hoy si todavía no dan las 8:00, si
     *                      no mañana. Ni liquidado ni ruta. (El nombre se
     *                      queda: es el campo que compara el espejo.)
     *   vencidosTotal    = todos los vencidos, sea cual sea su día.
     *
     * `DIAS_MAP[c.diaPago] === dowHoy`: un día mal escrito ("Miercoles"
     * sin acento) o ausente no es ningún día, en los dos lados.
     */
    fun conteos(clientes: List<Cliente>, ahoraMs: Long, zona: TimeZone): Conteos {
        val dowHoy = calendario(ahoraMs, zona).get(Calendar.DAY_OF_WEEK) - 1
        // v421: el día en que suena el de las 8:00 (`ahora.getHours()<8 ? dowHoy : dowHoy+1` en renderHoy).
        val dowManana = if (calendario(ahoraMs, zona).get(Calendar.HOUR_OF_DAY) < HORA_MANANA) dowHoy else (dowHoy + 1) % 7
        val fechaHoy = fechaDelHistorial(ahoraMs, zona)
        var pendientesHoy = 0
        var pendientesManana = 0
        var vencidosTotal = 0
        for (c in clientes) {
            val e = Cartera.estado(c.base, ahoraMs)
            val dia = Cartera.DIAS_SEMANA[c.base.diaPago]
            val cobradoHoy = c.fechasPago.any { it == fechaHoy }
            if (e != "liquidado" && dia == dowHoy && !cobradoHoy && e != "ruta") pendientesHoy++
            if (e != "liquidado" && e != "ruta" && dia == dowManana) pendientesManana++
            if (e == "vencido") vencidosTotal++
        }
        return Conteos(pendientesHoy, pendientesManana, vencidosTotal)
    }

    // ── La hora y el texto: la parte del script clásico ─────────────

    /**
     * programarResumenManana(): las 8:00 de hoy si todavía no llegan (el
     * `<=` es de JS: a las 8:00:00.000 en punto ya es mañana), si no las
     * de mañana. `add(DAY_OF_MONTH, 1)` conserva la hora de reloj igual
     * que `setDate(getDate() + 1)`, también el día que cambia el horario.
     *
     * CORREGIDO EN LA v421 (en JS y aquí a la vez, con el espejo en
     * verde): el texto decía «Mañana:» y contaba los clientes del día de
     * DESPUÉS del momento del cálculo. Calculado después de las 8:00 (lo
     * normal) sonaba mañana a las 8:00 hablando de ese mismo día pero
     * llamándolo «Mañana»; calculado antes, sonaba hoy y contaba los de
     * mañana. Ahora el aviso describe el día en que SUENA: dice «Hoy:» y
     * `pendientesManana` son los cobros de ese día (ver conteos()).
     * `vencidosTotal` sigue siendo el del momento del cálculo.
     */
    fun manana(pendientesManana: Int, vencidosTotal: Int, ahoraMs: Long, zona: TimeZone): Map<String, Any?> {
        val proxima = aLas(ahoraMs, HORA_MANANA, zona)
        if (proxima.timeInMillis <= ahoraMs) proxima.add(Calendar.DAY_OF_MONTH, 1)
        val partes = ArrayList<String>()
        if (pendientesManana > 0) partes.add(
            "$pendientesManana cobro" + (if (pendientesManana == 1) "" else "s") +
                " programado" + (if (pendientesManana == 1) "" else "s")
        )
        if (vencidosTotal > 0) partes.add("$vencidosTotal vencido" + (if (vencidosTotal == 1) "" else "s") + " en cartera")
        val body = if (partes.isNotEmpty()) "Hoy: " + partes.joinToString(" · ") + "."
            else "Hoy no tienes cobros programados."
        val m = LinkedHashMap<String, Any?>()
        m["pendientesManana"] = pendientesManana
        m["vencidosTotal"] = vencidosTotal
        m["hora"] = horaATexto(proxima)
        m["horaMs"] = proxima.timeInMillis
        m["body"] = body
        return m
    }

    /**
     * programarRecordatorioNoche(): las 20:00 de HOY, nunca de mañana.
     * `seProgramaria` es lo que decide el script además del interruptor
     * y el permiso: que haya pendientes y que aún no sean las 20:00 (a
     * las 20:00:00.000 en punto ya no se programa).
     */
    fun noche(pendientesHoy: Int, ahoraMs: Long, zona: TimeZone): Map<String, Any?> {
        val hoyA20 = aLas(ahoraMs, HORA_NOCHE, zona)
        val m = LinkedHashMap<String, Any?>()
        m["pendientesHoy"] = pendientesHoy
        m["seProgramaria"] = pendientesHoy > 0 && hoyA20.timeInMillis > ahoraMs
        m["hora"] = horaATexto(hoyA20)
        m["horaMs"] = hoyA20.timeInMillis
        m["body"] = "Aún tienes $pendientesHoy cliente" + (if (pendientesHoy == 1) "" else "s") +
            " de hoy sin marcar como visitado."
        return m
    }

    // ── Todo junto ──────────────────────────────────────────────────

    /**
     * El aviso `cual` ("manana" o "noche") desde la cartera cruda, con el
     * mismo árbol que manda JS al espejo. `crudos` va en cualquier orden:
     * solo se cuenta.
     */
    fun armar(
        crudos: List<Pair<String, Map<String, Any?>>>, cual: String, ahoraMs: Long,
        zona: TimeZone = TimeZone.getDefault()
    ): Map<String, Any?> {
        val clientes = crudos.map { desdeCrudo(it.first, it.second) }
        val n = conteos(clientes, ahoraMs, zona)
        return when (cual) {
            "manana" -> manana(n.pendientesManana, n.vencidosTotal, ahoraMs, zona)
            "noche" -> noche(n.pendientesHoy, ahoraMs, zona)
            else -> throw IllegalArgumentException("aviso desconocido: $cual")
        }
    }

    // ── Qué programar: la decisión de AvisosNativos ─────────────────
    //
    // Desde la v417 los avisos 9001 y 9002 los programa Kotlin
    // (AvisosNativos.kt). Lo que se decide aquí es puro —sin Android— y
    // lo prueba AvisosContratoTest contra los mismos esperados que salen
    // del JS de producción. AvisosNativos solo ejecuta: AlarmManager,
    // SharedPreferences y la notificación.

    const val ID_MANANA = 9001
    const val ID_NOCHE = 9002

    /**
     * Lo más que Android atrasa una alarma que ya debía sonar: una hora
     * (el tope que Android 12+ pone a las inexactas; las exactas llegan
     * a tiempo). Ver `decidir`, «por entregar».
     */
    const val VENTANA_ENTREGA_MS = 60L * 60L * 1000L

    /**
     * ¿Quién tiene los avisos? null = Kotlin; si no, por qué los sigue
     * programando JS. Kotlin los toma SOLO con la cartera nativa de este
     * gestor ya leída en este arranque: sin ella no puede calcular nada,
     * y si JS se hiciera a un lado igual, el día que la conexión nativa
     * no lea (sesión nativa caída, sin señal desde el arranque) no
     * sonaría ningún aviso y nadie se enteraría. Mejor duplicado que mudo.
     */
    fun motivoSinKotlin(activo: Boolean, hayCartera: Boolean): String? = when {
        !activo -> "AvisosNativos.ACTIVO apagado"
        !hayCartera -> "sin cartera nativa"
        else -> null
    }

    /**
     * Qué hacer con un aviso: "programar" (a `horaMs`, con `body`),
     * "cancelar" o "dejar" (no tocar lo que ya haya). `motivo` es para
     * leerlo en la traza.
     */
    data class Decision(
        val id: Int,
        val accion: String,
        val motivo: String,
        val horaMs: Long = 0L,
        val hora: String = "",
        val body: String = "",
    )

    /**
     * El MISMO criterio que el script clásico de hoy, con la hora y el
     * texto de manana()/noche() (los que compara el espejo):
     *
     *   · 9001: se programa siempre que el interruptor esté encendido.
     *   · 9002: encendido, con pendientes de hoy, y antes de las 20:00.
     *   · Lo que no toca (apagado, sin pendientes, ya pasó la hora), se
     *     cancela.
     *
     * El permiso de Android NO entra aquí: JS lo consultaba al programar
     * y AvisosNativos lo consulta al PUBLICAR, que es cuando importa (se
     * puede dar o quitar entre una cosa y la otra).
     *
     * Dos casos en que se DEJA lo que haya, sin cancelar ni reprogramar:
     *
     *   · Sin datos (`crudos` null: el lado nativo aún no leyó la cartera
     *     de este gestor). Sin datos no se sabe más que antes. Salvo con
     *     el interruptor apagado: eso no depende de la cartera, y un
     *     aviso apagado no puede sonar.
     *   · «Por entregar»: su hora ya pasó hace menos de VENTANA_ENTREGA_MS
     *     y todavía no sonó (`porEntregar` son los programados que aún no
     *     se publican). Android puede atrasar una alarma; si en ese rato
     *     llega una lectura de la cartera, reprogramar la pisaría con la
     *     de mañana y el aviso de hoy no sonaría nunca. Kotlin reprograma
     *     en CADA lectura, así que esto pasaría mucho más que con JS. Más
     *     de una hora tarde se da por perdida (un cierre forzado borra las
     *     alarmas) y se reprograma normal.
     */
    fun decidir(
        crudos: List<Pair<String, Map<String, Any?>>>?,
        mananaEncendido: Boolean, nocheEncendido: Boolean,
        porEntregar: Map<Int, Long>, ahoraMs: Long,
        zona: TimeZone = TimeZone.getDefault()
    ): List<Decision> {
        val out = ArrayList<Decision>()
        fun esperando(id: Int): Boolean {
            val at = porEntregar[id] ?: return false
            return at <= ahoraMs && ahoraMs - at < VENTANA_ENTREGA_MS
        }
        var n: Conteos? = null
        fun cuentas(): Conteos? {
            if (n == null && crudos != null) n = conteos(crudos.map { desdeCrudo(it.first, it.second) }, ahoraMs, zona)
            return n
        }

        if (!mananaEncendido) out.add(Decision(ID_MANANA, "cancelar", "apagado"))
        else if (esperando(ID_MANANA)) out.add(Decision(ID_MANANA, "dejar", "por entregar"))
        else {
            val c = cuentas()
            if (c == null) out.add(Decision(ID_MANANA, "dejar", "sin datos"))
            else {
                val m = manana(c.pendientesManana, c.vencidosTotal, ahoraMs, zona)
                out.add(Decision(ID_MANANA, "programar", "encendido", m["horaMs"] as Long, m["hora"] as String, m["body"] as String))
            }
        }

        if (!nocheEncendido) out.add(Decision(ID_NOCHE, "cancelar", "apagado"))
        else if (esperando(ID_NOCHE)) out.add(Decision(ID_NOCHE, "dejar", "por entregar"))
        else {
            val c = cuentas()
            if (c == null) out.add(Decision(ID_NOCHE, "dejar", "sin datos"))
            else {
                val m = noche(c.pendientesHoy, ahoraMs, zona)
                if (m["seProgramaria"] == true) {
                    out.add(Decision(ID_NOCHE, "programar", "encendido", m["horaMs"] as Long, m["hora"] as String, m["body"] as String))
                } else {
                    val motivo = if (c.pendientesHoy > 0) "ya pasaron las 20:00" else "sin pendientes"
                    out.add(Decision(ID_NOCHE, "cancelar", motivo))
                }
            }
        }
        return out
    }
}
