package mx.controla.convau

import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * EscribirManana — «Escribirle mañana»: el cuaderno de Angel (v479)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Gala.ESCRIBIR_MANANA. PLAN-GALA.md §38. Lo pidió Angel: al terminar su
 * turno, en casa, revisa a quién escribirle al día siguiente y lo anotaba
 * en un cuaderno. Desde la ficha lo aparta y sale en «Para escribir hoy»
 * (Clientes, y un renglón en Hoy).
 *
 * v480 · HASTA_QUITARLO (Angel: «Que salgan siempre, no al día siguiente,
 * hasta que yo los borre»): sale de una vez y se queda hasta que lo quite
 * («Quitar» en su ficha o «Quitar a todos»). Escribirle no lo saca: cuenta
 * en «ya les escribiste» y su renglón lo dice. En false, la v479: al otro
 * día, se van conforme les escribe y los de antes llevan «DE AYER».
 *
 * DATO: `escribirManana` en el cliente (Firebase): { el: "16/10/2026", ms }.
 *  · el: el día en que toca escribirle, D/M/AAAA sin ceros (CLAUDE.md §10).
 *    Apartado a las HORA_DE_CORTE o después, el día siguiente; de
 *    madrugada, ese mismo día (está planeando el día que empieza).
 *  · ms: cuándo lo apartó. Un escrito o un WhatsApp desde esa hora es «ya le
 *    escribiste» (la vista y el recado no: abrir la ficha o escribirle a una
 *    referencia no es escribirle a él).
 *
 * Nada más se guarda: dónde va cada uno (hoy, de antes, mañana o ya
 * escrito) se calcula con los intentos de ContactoLector.
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba EscribirMananaTest.
 */
object EscribirManana {

    /** El campo en el cliente. */
    const val CAMPO = "escribirManana"

    /**
     * v480 · Sale de una vez y se queda hasta que lo quite (Angel). false = la v479: sale el día que le
     * toca y se va al escribirle. Las funciones lo reciben (`hasta`) para que las pruebas cubran los dos.
     */
    const val HASTA_QUITARLO = true

    /** Antes de esta hora, apartar es para ese mismo día. */
    const val HORA_DE_CORTE = 5

    /** Apartado ayer desde esta hora: «anoche». */
    const val HORA_DE_NOCHE = 18

    private const val DIA_MS = 24L * 60 * 60 * 1000

    private val DIAS = listOf("domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado")
    private val DIAS_CORTOS = listOf("dom", "lun", "mar", "mié", "jue", "vie", "sáb")
    private val FECHA = Regex("^(\\d{1,2})/(\\d{1,2})/(\\d{4})$")

    /** La marca guardada: el día en que toca escribirle y cuándo lo apartó. */
    data class Marca(val el: String, val ms: Long)

    /** Dónde va un apartado que todavía no tiene mensaje. */
    enum class Cuando { HOY, ANTES, MANANA }

    /**
     * Lo que Clientes necesita de un cliente con marca: dónde va (null = ya
     * le escribió), si le escribió hoy (cuenta en «ya les escribiste»; con
     * HASTA_QUITARLO, desde que lo apartó, cualquier día), la etiqueta de los
     * de antes («DE AYER», «DEL LUN 13»; "" en los demás), el día que le toca
     * (D/M/AAAA: la cabecera de los de mañana lo dice) y si va en la lista
     * (v480: con HASTA_QUITARLO, siempre, aunque ya le haya escrito).
     */
    data class Estado(
        val cuando: Cuando?,
        val escritoHoy: Boolean,
        val etiqueta: String,
        val el: String = "",
        val enLista: Boolean = cuando == Cuando.HOY || cuando == Cuando.ANTES,
    )

    /** Las cuentas de Hoy, de la tarjeta de Clientes y de la lista. */
    data class Resumen(
        /** Los de hoy y los de antes que todavía no tienen mensaje. */
        val faltan: Int,
        /** Los de hoy o de antes a los que hoy les escribió. */
        val escritosHoy: Int,
        /** Los apartados para mañana. */
        val manana: Int,
        /** El día de los de mañana (D/M/AAAA); null si no hay. */
        val diaManana: String?,
    ) {
        /** Los de hoy: los que faltan y a los que ya les escribió. */
        val total: Int get() = faltan + escritosHoy
    }

    /** La tarjeta de «Para atender» en Clientes, ya resuelta. */
    data class Tarjeta(val cifra: String, val de: String, val titulo: String, val sub: String, val leer: String)

    // ── Días ─────────────────────────────────────────────────────────

    private fun cal(ms: Long, zona: TimeZone): Calendar = Calendar.getInstance(zona).apply { timeInMillis = ms }

    private fun inicio(ms: Long, zona: TimeZone): Long = cal(ms, zona).apply {
        set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    /** Armada a mano (CLAUDE.md §7): «16/10/2026». */
    private fun aTexto(ms: Long, zona: TimeZone): String {
        val c = cal(ms, zona)
        return "" + c.get(Calendar.DAY_OF_MONTH) + "/" + (c.get(Calendar.MONTH) + 1) + "/" + c.get(Calendar.YEAR)
    }

    /** D/M/AAAA → el inicio de ese día, o null si no se entiende (o no existe, como el 31/2). */
    private fun deTexto(v: Any?, zona: TimeZone): Long? {
        val s = (v as? String)?.trim() ?: return null
        val m = FECHA.find(s) ?: return null
        val (d, mes, a) = m.destructured
        val c = Calendar.getInstance(zona)
        c.clear()
        c.set(a.toInt(), mes.toInt() - 1, d.toInt())
        if (c.get(Calendar.DAY_OF_MONTH) != d.toInt() || c.get(Calendar.MONTH) != mes.toInt() - 1) return null
        return c.timeInMillis
    }

    /** Días de un inicio de día a otro. Redondeado: un día con cambio de horario no tiene 24 h. */
    private fun diasEntre(desde: Long, hasta: Long): Int = Math.round((hasta - desde).toDouble() / DIA_MS).toInt()

    /** «jueves 16». */
    private fun diaLargo(inicioMs: Long, zona: TimeZone): String {
        val c = cal(inicioMs, zona)
        return DIAS[c.get(Calendar.DAY_OF_WEEK) - 1] + " " + c.get(Calendar.DAY_OF_MONTH)
    }

    /** «lun 13». */
    private fun diaCorto(inicioMs: Long, zona: TimeZone): String {
        val c = cal(inicioMs, zona)
        return DIAS_CORTOS[c.get(Calendar.DAY_OF_WEEK) - 1] + " " + c.get(Calendar.DAY_OF_MONTH)
    }

    // ── La marca ─────────────────────────────────────────────────────

    /** El día que toca si se aparta ahora: mañana; de madrugada (antes de HORA_DE_CORTE), hoy. */
    fun diaPara(ahoraMs: Long, zona: TimeZone): String {
        val madrugada = cal(ahoraMs, zona).get(Calendar.HOUR_OF_DAY) < HORA_DE_CORTE
        val d = cal(inicio(ahoraMs, zona), zona)
        if (!madrugada) d.add(Calendar.DAY_OF_MONTH, 1)
        return aTexto(d.timeInMillis, zona)
    }

    /** Lo que guarda la ficha al apartarlo (`update` de clientes/<id>/escribirManana). */
    fun marcar(ahoraMs: Long, zona: TimeZone): Map<String, Any> =
        linkedMapOf("el" to diaPara(ahoraMs, zona), "ms" to ahoraMs)

    /** La marca como la da Firebase ({el, ms}); null si no hay o no se entiende. */
    fun leer(v: Any?): Marca? {
        val m = v as? Map<*, *> ?: return null
        val el = (m["el"] as? String)?.trim() ?: return null
        if (!FECHA.matches(el)) return null
        val ms = (m["ms"] as? Number)?.toLong() ?: return null
        if (ms <= 0L) return null
        return Marca(el, ms)
    }

    private fun escribe(i: Contacto.Intento): Boolean = i.tipo == Contacto.Tipo.ESCRITO || i.tipo == Contacto.Tipo.WHATSAPP

    /** ¿Le escribió (un escrito o un WhatsApp) desde que lo apartó? */
    fun yaEscrito(m: Marca, intentos: List<Contacto.Intento>): Boolean = intentos.any { escribe(it) && it.ms >= m.ms }

    /**
     * Dónde va; null si no hay marca, no se entiende o ya le escribió. v480: con `hasta`, todo el que
     * no tiene mensaje desde que lo apartó es de hoy (sale de una vez, sin importar su día).
     */
    fun cuando(m: Marca?, intentos: List<Contacto.Intento>, ahoraMs: Long, zona: TimeZone,
               hasta: Boolean = HASTA_QUITARLO): Cuando? {
        if (m == null) return null
        val el = deTexto(m.el, zona) ?: return null
        if (yaEscrito(m, intentos)) return null
        if (hasta) return Cuando.HOY
        val hoy = inicio(ahoraMs, zona)
        return when {
            el > hoy -> Cuando.MANANA
            el == hoy -> Cuando.HOY
            else -> Cuando.ANTES
        }
    }

    /** ¿Va en «Para escribir hoy»? Los de hoy y los de antes. */
    fun pendiente(c: Cuando?): Boolean = c == Cuando.HOY || c == Cuando.ANTES

    /**
     * ¿Cuenta en «ya les escribiste»? Su día ya llegó y hoy le escribió, después de apartarlo. v480: con
     * `hasta`, le escribió después de apartarlo, cualquier día (se queda en la lista hasta que lo quite).
     */
    fun escritoHoy(m: Marca?, intentos: List<Contacto.Intento>, ahoraMs: Long, zona: TimeZone,
                   hasta: Boolean = HASTA_QUITARLO): Boolean {
        if (m == null) return false
        val el = deTexto(m.el, zona) ?: return false
        if (hasta) return yaEscrito(m, intentos)
        val hoy = inicio(ahoraMs, zona)
        if (el > hoy) return false
        return intentos.any { escribe(it) && it.ms >= m.ms && it.ms >= hoy }
    }

    /** La etiqueta de un apartado de antes: «DE AYER», «DEL LUN 13». "" si su día no ha pasado. */
    fun etiqueta(m: Marca?, ahoraMs: Long, zona: TimeZone): String {
        val el = deTexto(m?.el, zona) ?: return ""
        val dias = diasEntre(el, inicio(ahoraMs, zona))
        return when {
            dias <= 0 -> ""
            dias == 1 -> "DE AYER"
            else -> "DEL " + diaCorto(el, zona).uppercase()
        }
    }

    /** Lo que Clientes necesita de un cliente; null si no tiene marca (o no se entiende). */
    fun estado(m: Marca?, intentos: List<Contacto.Intento>, ahoraMs: Long, zona: TimeZone,
               hasta: Boolean = HASTA_QUITARLO): Estado? {
        if (m == null || deTexto(m.el, zona) == null) return null
        val c = cuando(m, intentos, ahoraMs, zona, hasta)
        val escrito = escritoHoy(m, intentos, ahoraMs, zona, hasta)
        if (hasta) return Estado(c, escrito, "", m.el, enLista = true)
        return Estado(c, escrito, if (c == Cuando.ANTES) etiqueta(m, ahoraMs, zona) else "", m.el)
    }

    /** Cuenta a los apartados: cada uno es su marca y sus intentos. */
    fun resumen(apartados: List<Pair<Marca?, List<Contacto.Intento>>>, ahoraMs: Long, zona: TimeZone,
                hasta: Boolean = HASTA_QUITARLO): Resumen =
        resumenDe(apartados.mapNotNull { (m, intentos) -> estado(m, intentos, ahoraMs, zona, hasta) }, zona)

    /** Cuenta los estados, uno por cliente (Clientes ya los tiene calculados). */
    fun resumenDe(estados: List<Estado>, zona: TimeZone): Resumen {
        var faltan = 0
        var escritos = 0
        var manana = 0
        var diaManana: Long? = null
        for (e in estados) {
            when (e.cuando) {
                Cuando.HOY, Cuando.ANTES -> faltan++
                Cuando.MANANA -> {
                    manana++
                    val d = deTexto(e.el, zona)
                    val previo = diaManana
                    if (d != null && (previo == null || d < previo)) diaManana = d
                }
                null -> Unit
            }
            if (e.escritoHoy) escritos++
        }
        return Resumen(faltan, escritos, manana, diaManana?.let { aTexto(it, zona) })
    }

    // ── Los textos (ninguno vacío: CLAUDE.md §8) ─────────────────────

    const val BOTON = "Escribirle mañana"
    const val TITULO = "Para escribir hoy"
    /** El nombre en la fila de filtros de Clientes. */
    const val FILTRO = "Escribir hoy"
    const val TITULO_MANANA = "Para mañana"
    const val AVISO_QUITADO = "Ya no está apartado"
    const val BOTON_QUITAR = "Quitar a todos los de hoy"
    /** v480 · Con HASTA_QUITARLO el botón quita a todos los de la lista (escritos o no). */
    const val BOTON_QUITAR_TODOS = "Quitar a todos"

    /** El botón de abajo de la lista. */
    fun botonQuitar(hasta: Boolean = HASTA_QUITARLO): String = if (hasta) BOTON_QUITAR_TODOS else BOTON_QUITAR
    const val CONFIRMAR_TEXTO = "Solo salen de esta lista. No se borra nada de los clientes, y puedes volver a apartarlos."
    const val VACIO_TITULO = "Nadie apartado"
    const val VACIO_TEXTO = "Aquí salen los que apartas con «Escribirle mañana» en su ficha."

    private fun miles(n: Int): String = ClientesGala.miles(n)

    /** «hoy», «mañana, jueves 16», «desde el martes 14» o «el viernes 17». */
    private fun cuandoTexto(el: String, ahoraMs: Long, zona: TimeZone): String {
        val d = deTexto(el, zona) ?: return "otro día"
        val dias = diasEntre(inicio(ahoraMs, zona), d)
        return when {
            dias == 0 -> "hoy"
            dias == 1 -> "mañana, " + diaLargo(d, zona)
            dias < 0 -> "desde el " + diaLargo(d, zona)
            else -> "el " + diaLargo(d, zona)
        }
    }

    /** Lo que lee TalkBack del botón sin apartar. */
    fun botonLeer(ahoraMs: Long, zona: TimeZone): String =
        "$BOTON: apartarlo para escribirle " + cuandoTexto(diaPara(ahoraMs, zona), ahoraMs, zona)

    /** El botón apartado: «Para escribirle mañana, jueves 16 · Quitar». */
    fun apartado(m: Marca, ahoraMs: Long, zona: TimeZone): String =
        "Para escribirle " + cuandoTexto(m.el, ahoraMs, zona) + " · Quitar"

    /** Lo que lee TalkBack del botón apartado. */
    fun apartadoLeer(m: Marca, ahoraMs: Long, zona: TimeZone): String =
        "Apartado para escribirle " + cuandoTexto(m.el, ahoraMs, zona) + ". Tocar para quitarlo"

    /** El aviso al apartarlo: «Apartado para escribirle mañana, jueves 16». */
    fun avisoApartado(el: String, ahoraMs: Long, zona: TimeZone): String =
        "Apartado para escribirle " + cuandoTexto(el, ahoraMs, zona)

    /** La línea del renglón: «Apartado hoy», «Apartado anoche», «Apartado ayer», «Apartado el martes 14». */
    fun nota(m: Marca, ahoraMs: Long, zona: TimeZone): String {
        val dia = inicio(m.ms, zona)
        val dias = diasEntre(dia, inicio(ahoraMs, zona))
        return when {
            dias <= 0 -> "Apartado hoy"
            dias == 1 -> if (cal(m.ms, zona).get(Calendar.HOUR_OF_DAY) >= HORA_DE_NOCHE) "Apartado anoche" else "Apartado ayer"
            else -> "Apartado el " + diaLargo(dia, zona)
        }
    }

    /**
     * Si todavía descansa (la regla de los 3 días, Contacto): «Descansa hasta
     * el miércoles 14», con el último día de descanso. null si ya puede.
     */
    fun descansa(intentos: List<Contacto.Intento>, ahoraMs: Long, zona: TimeZone): String? {
        val u = Contacto.ultimoDescanso(intentos) ?: return null
        val desde = Contacto.puedeDesde(u.ms, zona)
        if (ahoraMs >= desde) return null
        val ultimo = inicio(cal(desde, zona).apply { add(Calendar.DAY_OF_MONTH, -1) }.timeInMillis, zona)
        val dias = diasEntre(inicio(ahoraMs, zona), ultimo)
        return when {
            dias <= 0 -> "Descansa hasta hoy"
            dias == 1 -> "Descansa hasta mañana"
            else -> "Descansa hasta el " + diaLargo(ultimo, zona)
        }
    }

    /** «te faltan 5 de 8», «te falta 1 de 3». */
    private fun faltanDe(r: Resumen): String =
        (if (r.faltan == 1) "te falta 1" else "te faltan " + miles(r.faltan)) + " de " + miles(r.total)

    /** «ya les escribiste a todos» (o, con uno solo, «ya le escribiste»). */
    private fun todosEscritos(r: Resumen): String = if (r.total == 1) "ya le escribiste" else "ya les escribiste a todos"

    // Hoy: el renglón debajo del anillo.

    /** Debajo de «Para escribir hoy». */
    fun renglonSub(r: Resumen): String = when {
        r.faltan == 0 -> todosEscritos(r)
        r.manana > 0 -> masManana(r)
        else -> "los que apartaste"
    }

    /** v480 · «y 6 para mañana»: los que ya apartó para el día siguiente, junto a lo de hoy. */
    private fun masManana(r: Resumen): String = "y " + miles(r.manana) + " para mañana"

    /** Debajo de la cifra: «DE 8». */
    fun deTotal(r: Resumen): String = "DE " + miles(r.total)

    fun renglonLeer(r: Resumen): String =
        "$TITULO: " + (if (r.faltan == 0) todosEscritos(r) else faltanDe(r)) +
            (if (r.manana > 0) ", " + masManana(r) else "") + ". Toca para verlos."

    /**
     * v480 · Lo de hoy si falta alguno (o si no hay nada para mañana); si no, lo de mañana: en la noche,
     * cuando ya se escribió a todos los de hoy o no había, se ven los que va apartando para el otro día.
     */
    private fun conHoy(r: Resumen): Boolean = r.faltan > 0 || (r.total > 0 && r.manana == 0)

    /** v480 · Hoy: el renglón, con lo de hoy o, en la noche, con lo de mañana (como la tarjeta de Clientes). */
    fun renglon(r: Resumen, zona: TimeZone): Tarjeta = when {
        conHoy(r) -> Tarjeta(miles(r.faltan), deTotal(r), TITULO, renglonSub(r), renglonLeer(r))
        r.manana > 0 -> deManana(r, zona)
        else -> nadie()
    }

    /** «6 · Para mañana · los que apartaste para el viernes 16». */
    private fun deManana(r: Resumen, zona: TimeZone): Tarjeta {
        val d = deTexto(r.diaManana, zona)
        val para = if (d == null) "para mañana" else "para el " + diaLargo(d, zona)
        return Tarjeta(miles(r.manana), "", TITULO_MANANA, "los que apartaste $para",
            "$TITULO_MANANA: " + (if (r.manana == 1) "1 apartado " else miles(r.manana) + " apartados ") + para)
    }

    private fun nadie(): Tarjeta = Tarjeta("0", "", TITULO, "apártalos desde su ficha",
        "$TITULO: nadie apartado. Apártalos desde su ficha con «$BOTON»")

    // Clientes: la tarjeta de «Para atender».

    fun tarjeta(r: Resumen, zona: TimeZone): Tarjeta = when {
        conHoy(r) -> {
            val sub = when {
                r.faltan == 0 -> todosEscritos(r)
                r.manana > 0 -> masManana(r)
                r.escritosHoy == 1 -> "ya le escribiste a 1"
                r.escritosHoy > 1 -> "ya les escribiste a " + miles(r.escritosHoy)
                else -> "los que apartaste"
            }
            Tarjeta(miles(r.faltan), " de " + miles(r.total), TITULO, sub,
                "$TITULO: " + (if (r.faltan == 0) todosEscritos(r) else faltanDe(r)) +
                    (if (r.manana > 0) ", " + masManana(r) else ""))
        }
        r.manana > 0 -> deManana(r, zona)
        else -> nadie()
    }

    // Clientes: la lista del filtro «Escribir hoy».

    /** Debajo del título de la lista. */
    fun subtitulo(r: Resumen): String = when {
        r.faltan > 0 -> faltanDe(r).replaceFirstChar { it.uppercase() } + " · por zona"
        r.total > 0 -> todosEscritos(r).replaceFirstChar { it.uppercase() } +
            (if (r.manana > 0) " · " + miles(r.manana) + " para mañana" else "")
        r.manana > 0 -> "Nadie para hoy · " + miles(r.manana) + " para mañana"
        else -> "Nadie para hoy"
    }

    /** La cabecera del grupo de mañana: «PARA MAÑANA · JUEVES 16». */
    fun grupoManana(diaManana: String?, zona: TimeZone): String {
        val d = deTexto(diaManana, zona) ?: return TITULO_MANANA.uppercase()
        return TITULO_MANANA.uppercase() + " · " + diaLargo(d, zona).uppercase()
    }

    /** La línea debajo de los de hoy. */
    fun yaEscritos(n: Int): String =
        if (n == 1) "Ya le escribiste a 1 · está en «Escritos hoy»" else "Ya les escribiste a " + miles(n) + " · están en «Escritos hoy»"

    /** La pregunta antes de quitar a todos los que faltan hoy (v480: con `hasta`, a todos los de la lista). */
    fun confirmarTitulo(n: Int, hasta: Boolean = HASTA_QUITARLO): String = when {
        hasta && n == 1 -> "¿Quitar al único de la lista?"
        hasta -> "¿Quitar a los " + miles(n) + " de la lista?"
        n == 1 -> "¿Quitar de la lista al que falta hoy?"
        else -> "¿Quitar a los " + miles(n) + " de hoy de la lista?"
    }

    /** El aviso después de quitarlos. */
    fun avisoQuitados(n: Int): String = "Quitaste a " + miles(n) + " de la lista"
}
