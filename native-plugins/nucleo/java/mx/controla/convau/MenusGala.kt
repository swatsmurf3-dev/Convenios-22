package mx.controla.convau

import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * MenusGala — Mensajes y Herramientas en Gala (v436)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Las filas, secciones, botones y preguntas de las dos listas los sigue
 * armando AjustesContrato. Aquí se decide lo que Gala les agrega: el chip
 * del horario de contacto, la tarjeta del Centro de envío (cuántos van,
 * cuántos faltan, cuál sigue), las cifras de la tarjeta del gestor y sus
 * textos. La pantalla (AjustesGala) solo pinta. PLAN-GALA.md §8.
 *
 * EL HORARIO. Se contacta de 8:00 a 21:00 (CONDUSEF, DOF 14-oct-2022,
 * CLAUDE.md §11): a las 21:00 en punto ya es fuera de horario.
 *
 * EL AVANCE. Es el mismo `smsProgreso_<D/M/AAAA>` que lee
 * CentroEnvio.subtituloFila: `orden` (la cola de hoy) y `enviados`. Se
 * compara como JS (igualEstrictoJs): una clave número no es una clave
 * texto.
 *
 * Kotlin PURO (CLAUDE.md §1): sin Android y sin org.json. Lo prueba
 * MenusGalaTest.
 */
object MenusGala {

    private const val INICIO_MIN = 8 * 60
    private const val FIN_MIN = 21 * 60

    data class Horario(val texto: String, val dentro: Boolean, val descripcion: String)

    private fun dosDigitos(n: Int): String = if (n < 10) "0$n" else n.toString()

    fun horario(ahoraMs: Long, zona: TimeZone): Horario {
        val c = Calendar.getInstance(zona)
        c.timeInMillis = ahoraMs
        val h = c.get(Calendar.HOUR_OF_DAY)
        val m = c.get(Calendar.MINUTE)
        val hora = "$h:" + dosDigitos(m)
        val min = h * 60 + m
        val dentro = min in INICIO_MIN until FIN_MIN
        return Horario(
            texto = hora + (if (dentro) " · en horario" else " · fuera de horario"),
            dentro = dentro,
            descripcion = "Son las $hora, " + (if (dentro) "dentro" else "fuera") + " del horario permitido de 8:00 a 21:00",
        )
    }

    /**
     * El avance de hoy del Centro de envío. `marcas`: una por cliente de la
     * cola, en su orden, true si ya se envió. null = hoy no hay cola.
     */
    data class Avance(
        val total: Int,
        val enviados: Int,
        val siguiente: String?,
        val marcas: List<Boolean>,
    ) {
        val porEnviar: Int get() = total - enviados
        val listo: Boolean get() = total > 0 && enviados >= total
    }

    fun avance(crudoDisco: String?): Avance? {
        val d = JsonPuro.leerONulo(crudoDisco) as? Map<*, *> ?: return null
        val orden = d["orden"] as? List<*> ?: return null
        if (orden.isEmpty()) return null
        val enviados = d["enviados"] as? List<*> ?: emptyList<Any?>()
        val marcas = orden.map { k -> enviados.any { CarteraContrato.igualEstrictoJs(it, k) } }
        val siguiente = orden.withIndex().firstOrNull { !marcas[it.index] }?.value
        return Avance(
            total = orden.size,
            enviados = marcas.count { it },
            siguiente = siguiente?.let { FichaContrato.texto(it) },
            marcas = marcas,
        )
    }

    /** El renglón de abajo de las marcas: («6 enviados», «12 pendientes»). */
    fun pieAvance(a: Avance): Pair<String, String> = Pair(
        if (a.enviados == 1) "1 enviado" else ClientesGala.miles(a.enviados) + " enviados",
        if (a.porEnviar == 1) "1 pendiente" else ClientesGala.miles(a.porEnviar) + " pendientes",
    )

    /** Lo que dice el botón de la tarjeta: Empezar, Seguir enviando o, ya terminado, Ver lo enviado. */
    fun botonEnvio(a: Avance?): String = when {
        a == null -> "Empezar"
        a.listo -> "Ver lo enviado"
        else -> "Seguir enviando"
    }

    /** La unidad junto a la cifra grande. */
    fun porEnviar(a: Avance): String = if (a.listo) "enviados hoy" else "por enviar"

    /** La cifra grande: los que faltan o, ya terminado, los enviados. */
    fun cifraEnvio(a: Avance): Int = if (a.listo) a.enviados else a.porEnviar

    /** Las tres cifras de la tarjeta del gestor: (valor, rótulo). */
    fun cifrasGestor(clientes: Int, zonas: Int, paraHoy: Int): List<Pair<String, String>> = listOf(
        ClientesGala.miles(clientes) to (if (clientes == 1) "cliente" else "clientes"),
        ClientesGala.miles(zonas) to (if (zonas == 1) "zona" else "zonas"),
        ClientesGala.miles(paraHoy) to "para hoy",
    )

    fun carteraDe(nombre: String?): String {
        val n = HoyContrato.palabras(nombre ?: "").joinToString(" ")
        return if (n.isEmpty()) "Cartera sin gestor elegido" else "Cartera de $n"
    }

    /** El título de cada pestaña en Gala (Ajustes pasa a llamarse Herramientas, como en el lienzo). */
    fun titulo(tabMensajes: Boolean): String = if (tabMensajes) "Mensajes" else "Herramientas"
}
