package mx.controla.convau

import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * Actualizado — las cifras del banco del cliente siguen al día (v509, Gala.ACTUALIZADOS)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (14-nov): con el Bluebird «al actualizar los clientes automáticamente,
 * no sé a cuál ya actualicé». Y la marca, «que se reinicie igualmente en su día
 * de pago, ya que ahí es cuando obviamente debería cambiar la cifra». La lista
 * de Clientes los pinta en oro (tinte, barra a la izquierda y la joya con
 * palomita) con «ACTUALIZADO · hasta mié 18», y arriba cuenta «12 de 30
 * actualizados». PLAN-GALA.md §56.
 *
 * ACTUALIZADO: sus cifras (requerido, sugerido, días) son de su último día de
 * pago o de después. La fecha de las cifras es la de «Del banco»
 * (FichaConsulta.fechaCifras: `fechaDato` de cargas viejas, si no `pagoFecha`,
 * que escriben junto con las cifras el Bluebird, la hoja Mensaje y la carga del
 * banco). Dura hasta su próximo día de pago contado desde esa fecha
 * (SinDeuda.hasta): ese día se apaga sola, como «Sin deuda».
 *  · Con día de pago es la misma regla con que la hoja Mensaje deja de reponer
 *    las cifras (MensajeHoja.ultimoCorteISO); ActualizadoTest lo comprueba día
 *    por día.
 *  · Sin día de pago, 7 días, como «Sin deuda». La hoja Mensaje les da uno más:
 *    la marca se apaga un día antes, nunca después.
 *  · Una fecha futura cuenta como de hoy.
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba ActualizadoTest. Ningún texto sale
 * vacío (CLAUDE.md §8).
 */
object Actualizado {

    /** Hasta cuándo (D/M/AAAA: el día que se apaga), la etiqueta del renglón y lo que lee TalkBack. */
    data class Marca(val hasta: String, val etiqueta: String, val leer: String)

    /** La etiqueta sin el día, para cuando no cabe junto a las cifras. */
    const val CORTA = "ACTUALIZADO"

    /** La marca del cliente si sus cifras siguen al día; null si no (o sin fecha de las cifras). */
    fun marca(c: Map<String, Any?>, ahoraMs: Long, zona: TimeZone): Marca? {
        val f = FichaConsulta.fechaCifras(c) ?: return null
        val dia = Calendar.getInstance(zona).apply { clear(); set(f.third, f.second, f.first) }
        // 31/2 no es una fecha: Calendar la pasaría a marzo.
        if (dia.get(Calendar.DAY_OF_MONTH) != f.first || dia.get(Calendar.MONTH) != f.second) return null
        val hasta = SinDeuda.hasta(c["diaPago"], minOf(dia.timeInMillis, ahoraMs), zona)
        if (!SinDeuda.vigente(hasta, ahoraMs, zona)) return null
        val corto = SinDeuda.hastaCorto(hasta, zona)
        val largo = SinDeuda.hastaLargo(hasta, zona)
        return Marca(
            hasta,
            if (corto == null) CORTA else "$CORTA · $corto",
            if (largo == null) "actualizado" else "actualizado $largo",
        )
    }

    /**
     * Cuántos van listos de cuántos en la lista: (listos, total). Sin los
     * liquidados, que ya no se revisan, y cada cliente una vez (el «eco» de un
     * No contactable no cuenta doble).
     */
    fun contar(items: List<ClientesGala.Item>, listo: (ClientesGala.Cli) -> Boolean): Pair<Int, Int> {
        val vistos = HashSet<String>()
        var listos = 0
        var total = 0
        for (it in items) {
            if (it !is ClientesGala.Item.Renglon) continue
            val c = it.cli
            if (c.estado == "liquidado" || !vistos.add(c.clienteId)) continue
            total++
            if (listo(c)) listos++
        }
        return listos to total
    }

    /**
     * Lo que dice arriba de la lista, del más completo al más corto: la vista pone
     * el primero que cabe junto a la cuenta de clientes, con la palomita delante.
     * Vacía si ninguno: la lista se queda como estaba (como «4 de 15 escritos»).
     */
    fun cuentas(listos: Int, total: Int): List<String> {
        if (listos <= 0 || total <= 0) return emptyList()
        val n = ClientesGala.miles(listos)
        return listOf(n + " de " + ClientesGala.miles(total) + " actualizados", "$n actualizados", n)
    }

    /** Lo que lee TalkBack del contador, siempre completo. */
    fun cuentaLeer(listos: Int, total: Int): String =
        ClientesGala.miles(listos) + " de " + ClientesGala.miles(total) + " actualizados"
}
