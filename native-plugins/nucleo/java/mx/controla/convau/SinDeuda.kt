package mx.controla.convau

import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * SinDeuda — «revisé en la PAX y no debe» hasta su día de pago (v458)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo pidió Angel: revisa en la PAX a los que les escribió hace días y,
 * si no deben, no tiene caso volver a revisarlos hasta que tengan deuda.
 * Desde la ficha los marca «Sin deuda» y la marca dura hasta su próximo
 * día de pago; ese día vuelven solos a la normalidad. PLAN-GALA.md §29.
 *
 * DATO: `sinDeudaHasta` en el cliente (Firebase), en D/M/AAAA sin ceros
 * (CLAUDE.md §10). Es el día en que se acaba (su próximo día de pago):
 *  · marcado un lunes con día de pago miércoles → el miércoles de esa semana;
 *  · marcado el mismo día de pago → el de la semana siguiente;
 *  · sin día de pago → 7 días.
 * Vigente desde que se marca hasta el día antes de `sinDeudaHasta`.
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba SinDeudaTest.
 */
object SinDeuda {

    const val DIAS_SIN_DIA_DE_PAGO = 7

    private val DIAS = listOf("domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado")
    private val DIAS_CORTOS = listOf("dom", "lun", "mar", "mié", "jue", "vie", "sáb")

    private fun inicio(ms: Long, zona: TimeZone): Calendar = Calendar.getInstance(zona).apply {
        timeInMillis = ms
        set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
    }

    private fun aTexto(c: Calendar): String =
        "" + c.get(Calendar.DAY_OF_MONTH) + "/" + (c.get(Calendar.MONTH) + 1) + "/" + c.get(Calendar.YEAR)

    /** D/M/AAAA → el inicio de ese día, o null si no se entiende. */
    private fun deTexto(v: Any?, zona: TimeZone): Calendar? {
        val s = (v as? String)?.trim() ?: return null
        val m = Regex("^(\\d{1,2})/(\\d{1,2})/(\\d{4})$").find(s) ?: return null
        val (d, mes, a) = m.destructured
        val c = Calendar.getInstance(zona)
        c.clear()
        c.set(a.toInt(), mes.toInt() - 1, d.toInt())
        if (c.get(Calendar.DAY_OF_MONTH) != d.toInt()) return null
        return c
    }

    /** El día en que se acaba si se marca ahora: su próximo día de pago (nunca hoy). */
    fun hasta(diaPago: Any?, ahoraMs: Long, zona: TimeZone): String {
        val c = inicio(ahoraMs, zona)
        val dia = Cartera.DIAS_SEMANA[(diaPago as? String)?.trim()]
        if (dia == null) {
            c.add(Calendar.DAY_OF_MONTH, DIAS_SIN_DIA_DE_PAGO)
            return aTexto(c)
        }
        // Calendar: domingo = 1; DIAS_SEMANA: domingo = 0.
        var faltan = (dia - (c.get(Calendar.DAY_OF_WEEK) - 1) + 7) % 7
        if (faltan == 0) faltan = 7
        c.add(Calendar.DAY_OF_MONTH, faltan)
        return aTexto(c)
    }

    /** ¿Sigue vigente? Sí desde que se marcó hasta el día antes de `sinDeudaHasta`. */
    fun vigente(sinDeudaHasta: Any?, ahoraMs: Long, zona: TimeZone): Boolean {
        val fin = deTexto(sinDeudaHasta, zona) ?: return false
        return inicio(ahoraMs, zona).timeInMillis < fin.timeInMillis
    }

    /** «hasta mié 14» de una fecha D/M/AAAA; null si no se entiende. v509: también la usa Actualizado. */
    fun hastaCorto(hasta: Any?, zona: TimeZone): String? {
        val c = deTexto(hasta, zona) ?: return null
        return "hasta " + DIAS_CORTOS[c.get(Calendar.DAY_OF_WEEK) - 1] + " " + c.get(Calendar.DAY_OF_MONTH)
    }

    /** «hasta el miércoles 14» de una fecha D/M/AAAA; null si no se entiende. */
    fun hastaLargo(hasta: Any?, zona: TimeZone): String? {
        val c = deTexto(hasta, zona) ?: return null
        return "hasta el " + DIAS[c.get(Calendar.DAY_OF_WEEK) - 1] + " " + c.get(Calendar.DAY_OF_MONTH)
    }

    /** «SIN DEUDA · hasta mié 14» (la etiqueta del renglón). */
    fun etiqueta(sinDeudaHasta: Any?, zona: TimeZone): String =
        hastaCorto(sinDeudaHasta, zona)?.let { "SIN DEUDA · $it" } ?: "SIN DEUDA"

    /** «Sin deuda hasta el miércoles 14» (la ficha y el aviso). */
    fun frase(sinDeudaHasta: Any?, zona: TimeZone): String =
        hastaLargo(sinDeudaHasta, zona)?.let { "Sin deuda $it" } ?: "Sin deuda"
}
