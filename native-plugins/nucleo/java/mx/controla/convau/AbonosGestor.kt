package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * AbonosGestor — quién abona con gestor (v555, Gala.ABONOS_EN_LISTA)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (12-dic): «necesito identificar eso, los clientes que más abonan a
 * gestores o a mí, ya que eso para mí es lo potencial»; «identificarlos un
 * poquito mejor y que revises bien la lógica». PLAN-GALA.md §68.
 *
 * EL DATO. La carga del banco escribe en `clientes/<k>/abonosGestor` los días
 * con abono a gestor de las últimas 12 semanas, del `HistorialGestiones` del
 * Backup (herramientas/abonos-gestor.py). La app nunca lo escribe:
 *
 *     {f: "2026-12-11", dias: {"2026-12-06": 1, "2026-11-28": 0}}
 *
 *  · 1 = lo registró el dueño del handheld de ese Backup (el gestor de esta
 *    cartera): «te abonó». 0 = otro gestor. Sin números de empleado ni importes.
 *  · Un día con dos abonos cuenta una vez (1 si alguno fue tuyo).
 *  · `f` es la fecha del Backup; la cuenta no la usa (va contra hoy).
 *
 * LOS NIVELES, contados hoy en los últimos 84 días (hoy incluido):
 *  · TE_ABONA: 2 días o más contigo («Te abonó 3 veces»).
 *  · TE_ABONO_UNA_VEZ: 1 día contigo («Te abonó 1 de 4 veces»).
 *  · CON_GESTOR: ninguno contigo, 3 días o más con gestor y el último hace 28
 *    días o menos («Abonó 5 veces con gestor»).
 * Salen de los 10 Backups del 16-nov al 12-dic, probados hacia adelante: en
 * cuatro cortes (del 11-oct al 20-nov), lo que pasó en los 14 días siguientes.
 * Abonaron con gestor 50 %, 33 % y 45 %, contra 12 % del resto; contigo, 22 %,
 * 8 % y 3 %, contra 1 %.
 *
 * LA TERCERA LÍNEA del renglón nuevo, a la derecha (derecha): las cifras
 * viejas mandan; luego el nivel; luego el último abono del banco. Cada texto
 * tiene su forma corta, para que la marca de hoy de la izquierda quepa.
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba AbonosGestorTest.
 */
object AbonosGestor {

    const val CAMPO = "abonosGestor"

    /** La ventana: 12 semanas, hoy incluido. */
    const val VENTANA_DIAS = 84

    /** «Te abona seguido»: días contigo, desde aquí. */
    const val TUYOS_SEGUIDO = 2

    /** «Seguido con gestor»: días con gestor, desde aquí… */
    const val GESTOR_SEGUIDO = 3

    /** …y el último, hace estos días o menos. */
    const val GESTOR_RECIENTE_DIAS = 28

    /** El último abono del banco va en rosa con más de estos días. */
    const val ABONO_VIEJO_DIAS = 30

    /** Lo que se dice de la ventana (cabeceras del filtro y TalkBack). */
    const val VENTANA_TEXTO = "en 12 semanas"

    /** Del que más vale al que menos: el orden del filtro «Abonan con gestor». */
    enum class Nivel { TE_ABONA, TE_ABONO_UNA_VEZ, CON_GESTOR }

    /**
     * Un cliente contado hoy: su nivel, los días contigo, los días con cualquier
     * gestor (contigo incluido) y hace cuántos días fue el último.
     */
    data class Abonos(val nivel: Nivel, val tuyos: Int, val total: Int, val haceUltimo: Int)

    /** Lo que dice el renglón del nivel: la forma larga, la corta y lo que lee TalkBack. */
    data class Texto(val largo: String, val corto: String, val leer: String)

    /** El último abono del banco (`fechaUltAbono` con `importeUltAbono`): «$300» y hace cuántos días. */
    data class Ultimo(val importe: String, val hace: Int) {
        /** «último abono $300, hace 9 días». */
        val leer: String get() = "último abono " + importe + ", " + cuando(hace, false)
    }

    /**
     * El color de lo de la derecha (lo pone la pantalla; el texto siempre lo dice):
     * AVISO ámbar, TUYO salvia, GESTOR tinta y secundario, RECIENTE tenue, VIEJO rosa.
     */
    enum class Tono { AVISO, TUYO, GESTOR, RECIENTE, VIEJO }

    /** Lo de la derecha de la tercera línea, en sus dos formas. `corto` va al principio de `largo` con GESTOR. */
    data class Derecha(val largo: String, val corto: String, val tono: Tono)

    // ── El nivel ─────────────────────────────────────────────────────

    /**
     * El nivel del cliente hoy (`hoyISO`, «2026-12-13»); null sin el campo, sin días en la
     * ventana o sin llegar a ningún nivel. Los días futuros o que no son fecha no cuentan.
     */
    fun de(crudo: Map<String, Any?>?, hoyISO: String): Abonos? {
        val campo = crudo?.get(CAMPO) as? Map<*, *> ?: return null
        val dias = campo["dias"] as? Map<*, *> ?: return null
        val hoy = dia(hoyISO) ?: return null
        // Día → ¿fue tuyo? El mismo día escrito de dos formas («2026-12-06» y «6/12/2026») cuenta una vez,
        // y es tuyo si alguna lo dice.
        val porDia = HashMap<Int, Boolean>()
        for ((k, v) in dias) {
            val d = dia(LecturaPax.iso(k?.toString())) ?: continue
            val hace = hoy - d
            if (hace < 0 || hace >= VENTANA_DIAS) continue
            porDia[d] = porDia[d] == true || esTuyo(v)
        }
        val masReciente = porDia.keys.maxOrNull() ?: return null
        val total = porDia.size
        val tuyos = porDia.values.count { it }
        val ultimo = hoy - masReciente
        val nivel = when {
            tuyos >= TUYOS_SEGUIDO -> Nivel.TE_ABONA
            tuyos == 1 -> Nivel.TE_ABONO_UNA_VEZ
            total >= GESTOR_SEGUIDO && ultimo <= GESTOR_RECIENTE_DIAS -> Nivel.CON_GESTOR
            else -> return null
        }
        return Abonos(nivel, tuyos, total, ultimo)
    }

    /** 1, true o «1»: lo registró el gestor de esta cartera. */
    private fun esTuyo(v: Any?): Boolean = when (v) {
        is Boolean -> v
        is Number -> v.toDouble() == 1.0
        is String -> v.trim() == "1"
        else -> false
    }

    /** «Te abonó 2 de 5 veces» / «Te abonó 2 veces»; «Abonó 5 veces con gestor» / «Abonó 5 veces». */
    fun texto(a: Abonos): Texto = when (a.nivel) {
        Nivel.TE_ABONA, Nivel.TE_ABONO_UNA_VEZ -> {
            val corto = "Te abonó " + veces(a.tuyos)
            val largo = if (a.tuyos >= a.total) corto else "Te abonó " + ClientesGala.miles(a.tuyos) + " de " + veces(a.total)
            Texto(largo, corto, "te abonó " + largo.removePrefix("Te abonó ") + " " + VENTANA_TEXTO)
        }
        Nivel.CON_GESTOR -> {
            val corto = "Abonó " + veces(a.total)
            Texto("$corto con gestor", corto, "abonó " + veces(a.total) + " con gestor " + VENTANA_TEXTO)
        }
    }

    private fun veces(n: Int): String = ClientesGala.miles(n) + if (n == 1) " vez" else " veces"

    /**
     * El orden del filtro: el nivel; dentro de él, más días contigo y luego más días en total.
     * Los que no tienen nivel, al final. Empata en 0: quien ordena deja el A–Z que ya traía.
     */
    fun comparar(a: Abonos?, b: Abonos?): Int {
        if (a == null || b == null) return if (a == b) 0 else if (a == null) 1 else -1
        if (a.nivel != b.nivel) return a.nivel.ordinal - b.nivel.ordinal
        if (a.tuyos != b.tuyos) return b.tuyos - a.tuyos
        return b.total - a.total
    }

    // ── El último abono del banco ────────────────────────────────────

    /**
     * El último abono de la capa del banco: `fechaUltAbono` con `importeUltAbono`. La fecha sola no
     * es pago (CLAUDE.md §10): sin importe, con 0 o con una fecha futura o que no es fecha, null.
     */
    fun ultimoAbono(crudo: Map<String, Any?>?, hoyISO: String): Ultimo? {
        if (crudo == null) return null
        val d = dia(LecturaPax.iso(crudo["fechaUltAbono"])) ?: return null
        val importe = numero(crudo["importeUltAbono"])?.takeIf { it > 0 } ?: return null
        val hoy = dia(hoyISO) ?: return null
        val hace = hoy - d
        if (hace < 0) return null
        return Ultimo(FichaConsulta.pesos(importe), hace)
    }

    private fun numero(v: Any?): Double? = when (v) {
        is Number -> v.toDouble().takeIf { !it.isNaN() && !it.isInfinite() }
        is String -> v.replace(Regex("[^0-9.]"), "").toDoubleOrNull()
        else -> null
    }

    /** «hoy», «ayer», «hace 9 días» (o «hace 9 d», corto). */
    private fun cuando(hace: Int, corto: Boolean): String = when (hace) {
        0 -> "hoy"
        1 -> "ayer"
        else -> "hace " + ClientesGala.miles(hace) + if (corto) " d" else " días"
    }

    // ── Lo de la derecha de la tercera línea ─────────────────────────

    /**
     * Lo que va a la derecha en el renglón nuevo, en este orden:
     *  1. las cifras viejas (FichaConsulta.renglon con aviso): «Cifras de hace 8 días» / «… 8 d»,
     *     o «Cifras sin fecha». Mandan: el requerido de arriba puede no ser el de hoy;
     *  2. el nivel (texto);
     *  3. el último abono del banco: «Abonó $300 hace 9 días» / «Abonó hace 9 d», en rosa con
     *     más de ABONO_VIEJO_DIAS;
     *  4. nada (null).
     */
    fun derecha(cifras: FichaConsulta.Renglon?, abonos: Abonos?, ultimo: Ultimo?): Derecha? {
        if (cifras?.aviso != null) {
            val e = cifras.edad
            return if (e == null) Derecha("Cifras sin fecha", "Cifras sin fecha", Tono.AVISO)
            else Derecha("Cifras de hace " + ClientesGala.miles(e) + " días", "Cifras de hace " + ClientesGala.miles(e) + " d", Tono.AVISO)
        }
        if (abonos != null) {
            val t = texto(abonos)
            return Derecha(t.largo, t.corto, if (abonos.nivel == Nivel.CON_GESTOR) Tono.GESTOR else Tono.TUYO)
        }
        if (ultimo != null) {
            return Derecha("Abonó " + ultimo.importe + " " + cuando(ultimo.hace, false), "Abonó " + cuando(ultimo.hace, true),
                if (ultimo.hace > ABONO_VIEJO_DIAS) Tono.VIEJO else Tono.RECIENTE)
        }
        return null
    }

    /**
     * La forma que va: la larga si cabe junto a lo de la izquierda (`izquierda`, ya en su forma
     * más corta; 0 si no hay), la corta si no. Lo de la derecha nunca se recorta: si ni la corta
     * cabe, va la corta y se recorta lo de la izquierda, como desde la v499.
     */
    fun forma(d: Derecha, izquierda: Float, separacion: Float, cabe: Float, medir: (String) -> Float): String =
        if (izquierda <= 0f || izquierda + separacion + medir(d.largo) <= cabe) d.largo else d.corto

    // ── Fechas ───────────────────────────────────────────────────────

    private val ISO = Regex("^(\\d{4})-(\\d{2})-(\\d{2})$")

    /** «2026-12-06» → días desde el 1-ene-1970 (sin zona horaria: es un día del calendario); null si no es fecha. */
    fun dia(iso: String?): Int? {
        val m = ISO.find(iso?.trim().orEmpty()) ?: return null
        val a = m.groupValues[1].toInt()
        val mes = m.groupValues[2].toInt()
        val d = m.groupValues[3].toInt()
        if (mes !in 1..12 || d < 1 || d > diasDelMes(a, mes)) return null
        // Días desde la época del calendario civil (H. Hinnant, «days_from_civil»).
        val y = if (mes <= 2) a - 1 else a
        val era = (if (y >= 0) y else y - 399) / 400
        val yoe = y - era * 400
        val doy = (153 * (mes + (if (mes > 2) -3 else 9)) + 2) / 5 + d - 1
        val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146097 + doe - 719468
    }

    private fun diasDelMes(a: Int, m: Int): Int = when (m) {
        2 -> if ((a % 4 == 0 && a % 100 != 0) || a % 400 == 0) 29 else 28
        4, 6, 9, 11 -> 30
        else -> 31
    }
}
