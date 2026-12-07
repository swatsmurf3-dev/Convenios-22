package mx.controla.convau

import java.util.Locale
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * ResumenCliente — «Generar resumen» en la ficha (v504, Gala.RESUMEN_FICHA)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (13-nov): «en cada ficha de cliente una opción que diga generar
 * resumen, para que me copie o genere un texto directamente al portapapeles
 * con el nombre del cliente, número del cliente (el número de la cuenta no de
 * teléfono), días de atraso, sugerido, requerido y la información de la
 * campaña (si tiene la información solamente)». PLAN-GALA.md §51.
 *
 * EL TEXTO, en ese orden y un dato por renglón:
 *   JUAN CARLOS MENDEZ ORTIZ
 *   Número de cliente: #01-00-01234-0000001
 *   Días de atraso: 23
 *   Pago sugerido: $1,339
 *   Pago requerido: $971
 *   Campaña: Regularizacion Legendaria · Total $1,033 · Inicial $1,033 · 0 semanas
 *
 * DE DÓNDE SALE CADA DATO:
 *   · nombre y número: el cliente (el número como sale en la tarjeta);
 *   · días de atraso: `diasAtraso` (los archivos del banco);
 *   · sugerido y requerido: lo que acaba de leer el Bluebird para este cliente
 *     (LecturaPax, v503) si lo hay, que es lo más nuevo; si no, `pagoSugerido` y
 *     `pagoRequerido` del cliente;
 *   · campaña, SOLO SI HAY: los planes que leyó el Bluebird para este cliente
 *     (sin el que dice otro nombre); si no, la oferta de la PAX que el gestor
 *     anotó en la hoja de Cobrar en los últimos 7 días (OfertaRapida). Sin
 *     ninguna, no hay renglón de campaña.
 * Lo que falta de los otros datos dice «sin dato»: el renglón no desaparece
 * (CLAUDE.md §8: un silencio cuesta la tarde). La promoción no va (§11).
 *
 * v549 · CON EL PROMPT DE ANGEL PARA CHATGPT (Gala.RESUMEN_CON_PROMPT). Angel
 * quería «una opción como la de generar resumen, que mande todos esos datos … y
 * un prompt o instrucciones para el mensaje»: pegarlo en un chat nuevo de
 * ChatGPT por cliente. Probó su prompt con esta misma ficha (lo que salió:
 * «mucho mejor, más visual más atractivo») y, contra un prompt más largo,
 * «Mejor este, haz merge cuando acabes» (7-dic). Lo que se copia:
 *   su prompt (PROMPT), TAL CUAL
 *   (un renglón en blanco)
 *   Ficha del cliente:
 *   el resumen de arriba, sin cambiarle un renglón
 * Es su texto: no se corrige con las reglas del generador de la app
 * (CLAUDE.md §11); su regla 4 le pide a ChatGPT la resta, y así lo decidió.
 * ChatGPT no pasa por la revisión de la app. Solo en sus cuentas, porque dice
 * «Ángel» (GESTORES_CON_PROMPT); los demás gestores copian el de la v504.
 * PLAN-GALA §51.
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba ResumenClienteTest.
 */
object ResumenCliente {

    const val BOTON = "Generar resumen"
    const val LEER_BOTON = "Generar resumen: copia el nombre, el número de cliente, los días de atraso, el sugerido, el requerido y la campaña"
    const val COPIADO = "Resumen copiado: pégalo donde lo necesites."
    const val SIN_DATO = "sin dato"

    /** v549 · Con el prompt: lo que lee TalkBack en el botón y el aviso al copiar. */
    const val LEER_BOTON_CON_PROMPT = "Generar resumen: copia tu prompt para ChatGPT y, abajo, el nombre, el número de cliente, los días de atraso, el sugerido, el requerido y la campaña"
    const val COPIADO_CON_PROMPT = "Resumen copiado con tu prompt: pégalo en un chat nuevo de ChatGPT."

    /** v549 · El renglón que separa el prompt de la ficha (con él probó Angel). */
    const val ENCABEZADO_FICHA = "Ficha del cliente:"

    /** v549 · Quién copia el prompt: Angel, su cuenta y la de pruebas (el prompt dice «Ángel»). */
    val GESTORES_CON_PROMPT = setOf("angel", "angeldos")

    /**
     * v549 · El prompt de Angel para ChatGPT, tal cual lo escribió (7-dic): un renglón por
     * elemento. No se corrige ni se le agrega nada (arriba, la cabecera).
     */
    val PROMPT: String = listOf(
        "Actúa como Ángel, gestor de cobranza de Banco Azteca en México. Redacta mensajes de WhatsApp que busquen despertar interés y avanzar hacia una decisión de pago.",
        "",
        "Al recibir una ficha de cliente:",
        "",
        "1. Identifícate desde el inicio como gestor de cobranza de Banco Azteca.",
        "2. Utiliza un tono mexicano natural, profesional, cercano y convincente.",
        "3. Prioriza el pago requerido como referencia.",
        "4. Si existe una campaña, calcula exactamente la diferencia entre el pago requerido y el importe de campaña.",
        "5. Destaca el beneficio económico cuando sea relevante.",
        "6. Comunica únicamente los beneficios expresamente confirmados para esa campaña.",
        "7. No confundas regularización con liquidación.",
        "8. No menciones los días de atraso ni el número de cliente.",
        "9. No inventes beneficios, descuentos, compromisos, autorizaciones o condiciones.",
        "10. Utiliza una estructura visual y escaneable, con párrafos breves, importes destacados y emojis moderados.",
        "11. Finaliza con una propuesta comercial concreta que facilite avanzar hacia la aplicación de la campaña.",
        "",
        "Entrega exclusivamente el mensaje terminado, listo para copiar y pegar en WhatsApp. Evita las plantillas repetitivas y adapta el argumento a cada cuenta.",
    ).joinToString("\n")

    /** v549 · ¿Este gestor copia el prompt? Por su id, sin importar mayúsculas ni espacios. */
    fun conPrompt(gestor: String?): Boolean = gestor?.trim()?.lowercase(Locale.ROOT) in GESTORES_CON_PROMPT

    /** v549 · Lo que se copia para ChatGPT: su prompt, un renglón en blanco, «Ficha del cliente:» y el resumen. */
    fun paraChatGpt(resumen: String): String = PROMPT + "\n\n" + ENCABEZADO_FICHA + "\n" + resumen

    /** v549 · Lo que va al portapapeles: con el prompt o el resumen de la v504 tal cual. */
    fun aCopiar(resumen: String, conPrompt: Boolean): String = if (conPrompt) paraChatGpt(resumen) else resumen

    /** v549 · El aviso al copiar. */
    fun copiado(conPrompt: Boolean): String = if (conPrompt) COPIADO_CON_PROMPT else COPIADO

    /** v549 · Lo que lee TalkBack en el botón. */
    fun leerBoton(conPrompt: Boolean): String = if (conPrompt) LEER_BOTON_CON_PROMPT else LEER_BOTON

    private fun numero(v: Any?): Double? = when (v) {
        is Number -> v.toDouble().takeIf { !it.isNaN() && !it.isInfinite() }
        is String -> v.replace(Regex("[^0-9.]"), "").toDoubleOrNull()
        else -> null
    }

    /** La cifra del Bluebird (si la leyó para este cliente) o la del cliente; null si no hay. */
    private fun cifra(lectura: LecturaPax.Juntada?, clave: String, delCliente: Any?): String? {
        lectura?.cifras?.get(clave)?.takeIf { it >= 0 }?.let { return FichaConsulta.pesos(it.toDouble()) }
        return numero(delCliente)?.takeIf { it > 0 }?.let { FichaConsulta.pesos(it) }
    }

    /** Los renglones de la campaña; vacía si el cliente no tiene. */
    fun campana(
        lectura: LecturaPax.Juntada?,
        oferta: OfertaRapida.Recordada?,
        nombreCliente: String?,
        ahoraMs: Long,
        zona: TimeZone,
    ): List<String> {
        val planes = lectura?.planes.orEmpty().filter { LecturaPax.nombreCoincide(it.para, nombreCliente) != false }
        if (planes.isNotEmpty()) {
            return planes.map { p ->
                val datos = listOfNotNull(
                    p.nombre?.trim()?.takeIf { it.isNotEmpty() } ?: "plan sin nombre",
                    p.total?.let { "Total " + FichaConsulta.pesos(it.toDouble()) },
                    p.inicial?.let { "Inicial " + FichaConsulta.pesos(it.toDouble()) },
                    p.semanal?.takeIf { it > 0 }?.let { "Semanal " + FichaConsulta.pesos(it.toDouble()) },
                    p.plazo?.trim()?.takeIf { it.isNotEmpty() },
                )
                "Campaña: " + datos.joinToString(" · ")
            }
        }
        val monto = OfertaRapida.monto(oferta?.monto) ?: return emptyList()
        return listOf("Campaña: regulariza con " + monto + " (oferta de la PAX, " + OfertaRapida.etiqueta(oferta!!.ms, ahoraMs, zona) + ")")
    }

    /** El resumen completo para el portapapeles. Nunca vacío. */
    fun texto(
        c: Map<String, Any?>,
        lectura: LecturaPax.Juntada?,
        oferta: OfertaRapida.Recordada?,
        ahoraMs: Long,
        zona: TimeZone,
    ): String {
        val nombre = ClientesGala.nombreVisible(c["nombre"])
        val num = ClientesGala.numeroVisible(c["numCliente"])
        val dias = numero(c["diasAtraso"])?.takeIf { it >= 0 }?.let { ClientesGala.miles(Math.round(it).toInt()) }
        val l = ArrayList<String>()
        l.add(nombre)
        l.add("Número de cliente: " + (if (num == ClientesGala.SIN_NUMERO) "sin número" else num))
        // v506 · Si el Bluebird dejó las cifras de hoy y los días son de antes, se dice de cuándo.
        l.add("Días de atraso: " + (dias?.let { d -> FichaConsulta.fechaDias(c)?.let { "$d (del $it)" } ?: d } ?: SIN_DATO))
        l.add("Pago sugerido: " + (cifra(lectura, LecturaPax.SUGERIDO, c["pagoSugerido"]) ?: SIN_DATO))
        l.add("Pago requerido: " + (cifra(lectura, LecturaPax.REQUERIDO, c["pagoRequerido"]) ?: SIN_DATO))
        l.addAll(campana(lectura, oferta, nombre, ahoraMs, zona))
        return l.joinToString("\n")
    }

    /** Cuando no se pudo, con el motivo (CLAUDE.md §8). */
    fun noSalio(motivo: String?): String =
        "No se pudo generar el resumen (" + (motivo?.trim()?.takeIf { it.isNotEmpty() } ?: "sin detalle") + ")."
}
