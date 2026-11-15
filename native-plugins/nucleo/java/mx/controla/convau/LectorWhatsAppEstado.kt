package mx.controla.convau

import java.util.concurrent.ConcurrentHashMap

/**
 * ═══════════════════════════════════════════════════════════════════
 * LectorWhatsAppEstado — qué chat se espera y lo que se leyó (v523, Gala.LECTOR_WHATSAPP)
 * ═══════════════════════════════════════════════════════════════════
 *
 * El lector (LectorWhatsApp) solo lee el chat que la app acaba de abrir: el botón de
 * WhatsApp de un cliente (GalaWhatsApp) deja anotado «el siguiente chat es de este
 * cliente, con este número, durante MINUTOS». Si en la pantalla de WhatsApp está otro
 * chat, no se guarda nada de él (solo que no cuadró y con qué título).
 *
 * Paso 1 (v523): lo leído se queda en la memoria del teléfono (aquí) y la ficha lo
 * enseña con «Copiar lo leído»; no va a Firebase ni a la IA. Los textos de la ficha se
 * arman aquí (puros, JUnit: LectorWhatsAppEstadoTest).
 */
object LectorWhatsAppEstado {

    /** Cuánto dura anotado el chat que abrió la app. */
    const val MINUTOS = 10
    const val TITULO = "Lo que leyó en WhatsApp (prueba)"
    /** v524 · El título de la tarjeta de la ficha (paso 2: lo guardado). */
    const val TITULO_FICHA = "Conversación en WhatsApp"
    const val BORRAR = "Borrar lo guardado"
    const val BORRAR_SEGURO = "Toca otra vez para borrar la conversación de este cliente"
    const val BORRADO = "Se borró la conversación guardada de este cliente"
    const val COPIAR = "Copiar lo leído"
    const val COPIADO = "Copiado: pégalo en el chat con Claude para revisarlo"
    /** Cuántos mensajes enseña la ficha (los más recientes). */
    const val MAX_RENGLONES = 20
    /** Cuántos nodos van en «Copiar lo leído» para revisar cómo los ve el lector. */
    const val MAX_NODOS_COPIA = 200

    data class Esperado(val clave: String, val nombre: String, val telefono: String, val hastaMs: Long)

    /** Lo último que se leyó del chat de un cliente. `nodos`: la pantalla tal cual, para «Copiar lo leído». */
    data class Visto(
        val clave: String,
        val coincide: Boolean,
        val lectura: ConversacionWhatsApp.Lectura,
        val hoy: String,
        val ms: Long,
        val nodos: List<ConversacionWhatsApp.Nodo>,
    )

    @Volatile private var esperado: Esperado? = null
    private val vistos = ConcurrentHashMap<String, Visto>()

    /** El botón de WhatsApp de un cliente: el siguiente chat es el suyo. */
    fun armar(clave: String, nombre: String, telefono: String, ahoraMs: Long) {
        if (clave.isBlank()) return
        esperado = Esperado(clave, nombre, telefono, ahoraMs + MINUTOS * 60_000L)
    }

    /** El chat que se espera, o null si no hay o ya pasó su tiempo. */
    fun vigente(ahoraMs: Long): Esperado? = esperado?.takeIf { ahoraMs <= it.hastaMs }

    fun guardar(v: Visto) { vistos[v.clave] = v }

    fun visto(clave: String): Visto? = vistos[clave]

    /** v524 · «Borrar lo guardado»: también lo último leído de ese cliente. */
    fun olvidar(clave: String) { vistos.remove(clave) }

    /** Lo que guarda el lector de una pantalla: si el chat no es del cliente, ni los mensajes ni los nodos. */
    fun aGuardar(e: Esperado, lectura: ConversacionWhatsApp.Lectura, nodos: List<ConversacionWhatsApp.Nodo>, hoy: String, ahoraMs: Long): Visto {
        val coincide = ConversacionWhatsApp.esDelCliente(lectura.titulo, e.nombre, e.telefono)
        return if (coincide) Visto(e.clave, true, lectura, hoy, ahoraMs, nodos.take(MAX_NODOS_COPIA))
        else Visto(e.clave, false, ConversacionWhatsApp.Lectura(lectura.titulo, emptyList(), emptyList()), hoy, ahoraMs, emptyList())
    }

    private fun hace(ms: Long, ahoraMs: Long): String {
        val min = ((ahoraMs - ms) / 60_000L).coerceAtLeast(0)
        return when {
            min < 1 -> "hace un momento"
            min < 60 -> "hace $min min"
            else -> "hace ${min / 60} h"
        }
    }

    /** Los renglones de la ficha (nunca vacío). */
    fun renglones(v: Visto, ahoraMs: Long): List<String> {
        val titulo = v.lectura.titulo.ifBlank { "(sin título)" }
        if (!v.coincide) return listOf(
            "${hace(v.ms, ahoraMs).replaceFirstChar { it.uppercase() }} se abrió un chat que no es de este cliente («$titulo»): no se leyó nada.",
        )
        val l = mutableListOf("${hace(v.ms, ahoraMs).replaceFirstChar { it.uppercase() }} · «$titulo»")
        val ms = v.lectura.mensajes
        if (ms.isEmpty()) l += "Se abrió su chat, pero no se reconoció ningún mensaje en la pantalla."
        else {
            val tuyos = ms.count { !it.deCliente }
            l += "${ms.size} mensajes: ${ms.size - tuyos} del cliente y $tuyos tuyos."
            l += ms.takeLast(MAX_RENGLONES).map { ConversacionWhatsApp.renglon(it, v.hoy) }
        }
        l += "Descartados: " + ConversacionWhatsApp.resumenDescartes(v.lectura.descartes)
        return l
    }

    /**
     * v524 · ¿Va la tarjeta en la ficha? Con algo guardado o leído de este cliente. Un problema
     * solo (sin nada leído) no la saca: sin la regla de Firebase, los gestores que no usan el
     * lector verían el aviso en todas las fichas.
     */
    fun mostrarEnFicha(guardados: List<ConversacionWhatsApp.Mensaje>?, visto: Visto?): Boolean =
        !guardados.isNullOrEmpty() || visto != null

    /**
     * v524 · Los renglones de la tarjeta (nunca vacío): lo guardado (los últimos MAX_RENGLONES),
     * el problema si lo hay, y lo de la última lectura.
     */
    fun renglonesFicha(guardados: List<ConversacionWhatsApp.Mensaje>?, visto: Visto?, problema: String?, hoy: String, ahoraMs: Long): List<String> {
        val l = mutableListOf<String>()
        val g = guardados.orEmpty()
        if (g.isEmpty()) l += "Todavía no hay conversación guardada de este cliente."
        else {
            val suyos = g.count { it.deCliente }
            l += "Guardados: ${g.size} mensajes (${suyos} del cliente y ${g.size - suyos} tuyos)."
            l += g.takeLast(MAX_RENGLONES).map { ConversacionWhatsApp.renglon(it, hoy) }
        }
        if (!problema.isNullOrBlank()) l += problema
        if (visto != null) {
            val cuando = hace(visto.ms, ahoraMs)
            l += if (!visto.coincide) "Última lectura, $cuando: el chat abierto no era de este cliente («${visto.lectura.titulo.ifBlank { "(sin título)" }}»); no se leyó nada."
            else "Última lectura, $cuando: ${visto.lectura.mensajes.size} en pantalla · descartados: " +
                ConversacionWhatsApp.resumenDescartes(visto.lectura.descartes)
        }
        return l
    }

    /** «Copiar lo leído»: los renglones y la pantalla tal cual (para revisar cómo la ve el lector). */
    fun copia(v: Visto, ahoraMs: Long): String {
        val b = StringBuilder()
        b.append(TITULO).append('\n')
        renglones(v, ahoraMs).forEach { b.append(it).append('\n') }
        if (v.nodos.isNotEmpty()) {
            b.append("\nPANTALLA (id | texto | descripción | caja)\n")
            for (n in v.nodos) {
                b.append(n.idCorto.ifEmpty { "-" }).append(" | ").append(n.texto.replace('\n', ' '))
                    .append(" | ").append(n.desc.replace('\n', ' '))
                    .append(" | ").append("${n.izq},${n.arriba},${n.der},${n.abajo}").append('\n')
            }
        }
        return b.toString().trimEnd()
    }
}
