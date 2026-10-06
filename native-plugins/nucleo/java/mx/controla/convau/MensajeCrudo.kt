package mx.controla.convau

import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * MensajeCrudo — lo que la hoja manda al servidor y lo que pasa al
 * enviar, sin JS (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * EL CRUDO. Cada generador del teléfono juntaba, antes de pedir el
 * mensaje, «la hoja» (lo elegido y lo tecleado), lo del gestor, su reloj y
 * la memoria que iba a leer, y se lo mandaba a armar-prompt en el modo
 * `crudo` (v418): generarMensajeIA (_hoja), generarMensajeNegociacionIA
 * (_hojaNeg), generarMensajeDirecto (_hojaDir). La negociación directa y
 * la respuesta legal mandaban la entrada ya armada; desde la v419 el
 * servidor también las entiende crudas (ia-entrada.js). Aquí se junta lo
 * mismo, del Estado de MensajeHoja, para que Kotlin lo mande él.
 *
 * LA MEMORIA QUE VIAJA: exactamente las claves que lee la entrada del
 * servidor (lo que apuntaba lectorQueAnotaIA en el teléfono) MÁS las que
 * solo se leen para escribir (clavesParaEscribirIA en ia-salida.js). El
 * historial entero pesaría megas; una clave de menos haría que el
 * servidor escribiera sin saber qué había.
 *
 * AL ENVIAR: a qué teléfono sale, con qué aviso se para, y qué turno se
 * guarda en la conversación (agregarTurnoHistorialIA, portado con su purga
 * de 30 días y su tope de 20 turnos) — lo que hacían enviarMensajeIA,
 * enviarMensajeNegociacionIA, enviarMensajeDirecto, enviarNegociacionDirecto
 * y _msgEnviarRespuesta. Y el aviso de horario de abrirWhatsAppTexto.
 *
 * LA FOTO DE LA OFERTA: cómo se lee lo que contesta Gemini y cómo se
 * arma el texto (escanearOfertaPaxMensaje de ia-directos.js).
 *
 * Kotlin puro. Lo prueban MensajeHojaTest y herramientas/espejo-mensaje.mjs
 * contra el JS real.
 */
object MensajeCrudo {

    private fun v(x: Any?): Boolean = HoyContrato.verdadero(x)
    private fun txt(x: Any?): String = Escrituras.textoJs(x)
    private fun trim(s: String): String = Escrituras.recortarJs(s)
    private val NO_DIGITO = Regex("\\D")
    private fun digitos(s: String): String = s.replace(NO_DIGITO, "")
    private fun ultimos10(s: String): String = digitos(s).let { if (it.length > 10) it.substring(it.length - 10) else it }

    // ══════════════════════════════════════════════════════════════════
    // LA HOJA DE CADA GENERADOR
    // ══════════════════════════════════════════════════════════════════
    /** Lo que cada generador del teléfono leía de sus variables y de sus campos. */
    fun hoja(e: MensajeHoja.Estado, tipo: String): Map<String, Any?> {
        fun c(id: String) = MensajeHoja.campo(e, id)
        return when (tipo) {
            "cobranza" -> linkedMapOf(
                "etapa" to e.etapa, "objetivo" to e.objetivo, "tono" to e.tono, "solucion" to e.solucion,
                "extension" to e.extension, "monto" to e.incluirMonto, "relacion" to e.relacion, "cifra" to e.cifra,
                // v421: los del cliente abierto (campoTexto en generarMensajeIA).
                "contexto" to c("ia-contexto"), "oferta" to c("ia-oferta"),
                "telContacto" to c("ia-telefono"), "lineas" to c("ia-lineas-custom"),
                "montoManual" to c("ia-monto-manual"), "atraso" to c("ia-atraso-manual"),
                "pagoSugerido" to c("ia-pago-sugerido"),
                "refTel" to c("ia-ref-tel"), "refNombre" to c("ia-ref-nombre"), "refContexto" to c("ia-ref-contexto"))
            // V2N.ofertaPax solo lo escribe el panel v2 de la web: aquí siempre vacío.
            "negociacion" -> linkedMapOf(
                "entrada" to c("ia-neg-input"), "extension" to e.negExtension, "monto" to e.negMonto,
                "montoManual" to c("ia-monto-manual"), "ofertaPax" to "")
            "libre" -> linkedMapOf(
                "nombre" to c("dir-nombre"), "telefono" to c("dir-telefono"), "detalle" to c("dir-detalle"),
                "lineas" to c("dir-lineas-custom"), "monto" to c("dir-monto"), "dias" to c("dir-dias"),
                "cuenta" to c("dir-cuenta"), "oferta" to c("dir-oferta"),
                "escena" to e.v2dEscena, "resultado" to e.v2dResultado, "presion" to e.v2dPresion,
                "relacion" to e.v2dRelacion, "solucion" to e.dirSolucion, "extension" to e.dirExtension)
            "negociacionDirecta" -> linkedMapOf(
                "nombre" to c("dir-nombre"), "telefono" to c("dir-telefono"), "entrada" to c("dir-neg-input"),
                "extension" to e.dirNegExtension, "monto" to e.dirNegMonto,
                "montoTexto" to c("dir-monto"), "dias" to c("dir-dias"))
            "legal" -> linkedMapOf(
                "entrada" to c("resp-input"), "tono" to e.respTono, "extension" to e.respExtension,
                "lineas" to c("resp-lineas-custom"))
            else -> linkedMapOf()
        }
    }

    // ══════════════════════════════════════════════════════════════════
    // LAS CLAVES DE MEMORIA QUE VIAJAN
    // ══════════════════════════════════════════════════════════════════
    /** claveHistorialDeIA: el teléfono si tiene 10 dígitos, si no la clave. */
    fun claveHistorial(cliente: Map<String, Any?>?, clave: String?): String {
        val t = cliente?.get("telefono")
        val tel = if (v(t)) ultimos10(txt(t)) else ""
        if (tel.length == 10) return "tel:$tel"
        return clave ?: ""
    }

    /**
     * Las claves que se leen (entrada) y las que se leen para escribir.
     * Cada una en el orden en que las lee el teléfono.
     */
    fun clavesMemoria(tipo: String, h: Map<String, Any?>, cliente: Map<String, Any?>?, clave: String?): List<String> {
        val k = LinkedHashSet<String>()
        val clv = clave ?: "undefined"
        when (tipo) {
            "cobranza" -> {
                k.add("iaPrevMsg:" + clv + ":" + txt(h["etapa"]))
                val recado = h["relacion"] == "referencia"
                val ref10 = ultimos10(txt(h["refTel"] ?: ""))
                val claveRecado = if (recado) (if (ref10.length == 10) "tel:$ref10" else "") else claveHistorial(cliente, clave)
                if (claveRecado.isNotEmpty()) k.add("iaHistorial:$claveRecado")
                k.add("iaPalancas:" + (if (recado) "recado" else clv))
                k.add("iaVar:" + (if (recado) "recado" else "ficha"))
            }
            "negociacion" -> {
                k.add("iaPrevMsg:$clv:negociacion")
                k.add("iaVar:neg")
                k.add("iaHistorial:" + claveHistorial(cliente, clave))
            }
            "libre" -> {
                val tel10 = ultimos10(trim(txt(h["telefono"] ?: "")))
                val recado = h["relacion"] == "referencia"
                k.add("iaVar:" + (if (recado) "recado" else "dir"))
                k.add("iaPrevMsg:dir:$tel10:directo")
                k.add("iaHistorial:tel:$tel10")
                k.add("iaPalancas:" + (if (recado) "recado" else "tel:$tel10"))
                // Para escribir: la ficha del número. (v421: las palancas se
                // guardan en la misma llave de la que se leen, la de arriba;
                // hasta la v420 un recado las guardaba con la del teléfono y
                // aquí viajaba también esa.)
                if (tel10.length == 10) k.add("iaContacto:tel:$tel10")
            }
            "negociacionDirecta" -> {
                val tel10 = ultimos10(trim(txt(h["telefono"] ?: "")))
                k.add("iaHistorial:tel:$tel10")
                k.add("iaPrevMsg:dir:$tel10:negociacion")
                k.add("iaVar:neg")
                if (tel10.length == 10) k.add("iaContacto:tel:$tel10")
            }
        }
        return k.toList()
    }

    /** _compromisosDelClienteIA: los de este cliente, crudos. */
    fun compromisosDelCliente(nodo: Any?, clave: String?): Map<String, Any?> {
        val out = LinkedHashMap<String, Any?>()
        val t = nodo as? Map<*, *> ?: return out
        for (k in JsonJs.clavesEnOrdenJs(t)) {
            val x = t[k]
            if (v(x) && (x as? Map<*, *>)?.get("clienteKey") == clave) out[k] = x
        }
        return out
    }

    /**
     * El cuerpo que se manda a armar-prompt: {crudo, final:true}.
     *
     * @param gestor nombreGestor, telControlaMx, telGestor TAL COMO se
     *        guardaron (PrefsNativas), null si no hay
     * @param memoria clave → texto guardado (o null) para clavesMemoria
     * @param compromisos el nodo /compromisos (solo 'cobranza')
     * @param validar MensajeHoja.validarEnServidor (solo un recado de la ficha)
     * @param build el BUILD_IA del APK, para la línea de diagnóstico
     */
    fun cuerpo(tipo: String, h: Map<String, Any?>, cliente: Map<String, Any?>?, clave: String?,
               gestor: Map<String, String?>, ahoraMs: Long, zona: String,
               memoria: Map<String, String?>, compromisos: Any?, validar: Map<String, Any?>?, build: String?): Map<String, Any?> {
        val g = LinkedHashMap<String, Any?>()
        if (tipo == "cobranza" || tipo == "libre" || tipo == "legal") {
            g["nombre"] = gestor["nombreGestor"]
            g["telControlaMx"] = gestor["telControlaMx"]
            g["telGestor"] = gestor["telGestor"]
        }
        g["ahora"] = ahoraMs
        g["zona"] = zona
        val c = LinkedHashMap<String, Any?>()
        c["v"] = 1L
        c["tipo"] = tipo
        if (tipo == "cobranza" || tipo == "negociacion") {
            // v456 · Lo que se sabe y las referencias no salen del teléfono (CLAUDE.md §11).
            c["cliente"] = cliente?.filterKeys { it !in FichaConsulta.SOLO_EN_EL_TELEFONO }
            c["clave"] = clave
        }
        c["hoja"] = h
        c["gestor"] = g
        c["memoria"] = memoria
        if (tipo == "cobranza") c["compromisos"] = compromisosDelCliente(compromisos, clave)
        if (validar != null) c["validar"] = validar
        if (build != null) c["build"] = build
        return linkedMapOf("crudo" to c, "final" to true)
    }

    // ══════════════════════════════════════════════════════════════════
    // AL ENVIAR
    // ══════════════════════════════════════════════════════════════════
    const val HISTORIAL_MAX_TURNOS = 20
    const val HISTORIAL_MAX_DIAS = 30

    /** Lo que decide cada botón «Enviar». */
    class Envio(
        /** El teléfono (10 dígitos) al que se abre WhatsApp, o null. */
        val tel: String?,
        /** El aviso que se pinta (y entonces no se abre nada), o ''. */
        val aviso: String,
        /** La conversación donde se guarda el turno del gestor, o null. */
        val claveTurno: String?,
        /** El número libre deja el formulario limpio para el siguiente. */
        val limpiarLibre: Boolean,
        /**
         * v421: la negociación del número libre vacía lo que contestó la
         * persona (enviarNegociacionDirecto), para pegar su siguiente
         * respuesta. Hasta la v420 JS vaciaba solo el <input> y la
         * respuesta vieja reaparecía; aquí no se vaciaba.
         */
        val limpiarRespuestaNeg: Boolean = false
    )

    /**
     * _MSG_SALIDA[combo].enviar (o _msgEnviarRespuesta) hasta el borde de
     * abrirWhatsAppTexto. El turno se guarda, el formulario libre se limpia
     * y la respuesta de la negociación libre se vacía SOLO si WhatsApp de
     * verdad se abrió: MensajeNativo lo hace desde la v419 y JS desde la
     * v421 (hasta entonces JS lo hacía aunque abrirWhatsAppTexto se
     * detuviera, sin teléfono o fuera de horario).
     *
     * `tel` es el que se le pasaba a abrirWhatsAppTexto, que todavía puede
     * parar (horario, menos de 10 dígitos): ver puertaWhatsApp.
     */
    fun envio(e: MensajeHoja.Estado, texto: String, cliente: Map<String, Any?>?): Envio {
        fun c(id: String) = MensajeHoja.campo(e, id)
        return when (MensajeHoja.combo(e)) {
            "cliente:cobrar" -> {
                if (cliente == null) return Envio(null, "", null, false)
                if (texto.isEmpty()) return Envio(null, "No hay mensaje para enviar.", null, false)
                val esRecado = e.relacion == "referencia"
                val destino = if (esRecado) ultimos10(c("ia-ref-tel")) else txt(cliente["telefono"].takeIf { v(it) } ?: "")
                if (esRecado && destino.length < 10)
                    return Envio(null, "Falta el teléfono de la referencia. Escríbelo arriba, en \"¿Quién es?\": este mensaje NO se manda al cliente.", null, false)
                Envio(destino, "", if (esRecado) "tel:$destino" else claveHistorial(cliente, e.clienteClave), false)
            }
            "cliente:negociar" -> {
                if (cliente == null) return Envio(null, "", null, false)
                if (texto.isEmpty()) return Envio(null, "No hay mensaje para enviar.", null, false)
                Envio(txt(cliente["telefono"].takeIf { v(it) } ?: ""), "", claveHistorial(cliente, e.clienteClave), false)
            }
            "cliente:responder", "libre:responder" -> {
                val t0 = if (e.destino == "cliente") txt(cliente?.get("telefono").takeIf { v(it) } ?: "") else c("dir-telefono")
                val tel = ultimos10(t0)
                if (tel.length < 10) Envio(null, "No hay un teléfono de 10 dígitos para enviar.", null, false)
                else Envio(tel, "", null, false)
            }
            "libre:cobrar" -> {
                if (texto.isEmpty()) return Envio(null, "No hay mensaje para enviar.", null, false)
                val tel = digitos(trim(c("dir-telefono")))
                if (tel.length < 10) return Envio(null, "Escribe un teléfono válido (10 dígitos).", null, false)
                Envio(tel, "", "tel:" + tel.substring(tel.length - 10), true)
            }
            "libre:negociar" -> {
                if (texto.isEmpty()) return Envio(null, "No hay mensaje para enviar.", null, false)
                val tel = digitos(c("dir-telefono"))
                if (tel.length < 10) return Envio(null, "Escribe un teléfono válido (10 dígitos).", null, false)
                Envio(tel, "", "tel:" + tel.substring(tel.length - 10), false, limpiarRespuestaNeg = true)
            }
            else -> Envio(null, "", null, false)
        }
    }

    /**
     * limpiarFormDirecto (ia-directos.js), tras mandar el número libre: los
     * campos `dir-` vacíos y la extensión, la alternativa y la negociación
     * de vuelta a sus valores. Los chips de la hoja (_msgLibre) no se
     * tocaban, y aquí tampoco.
     */
    fun limpiarFormularioLibre(e: MensajeHoja.Estado) {
        MensajeHoja.limpiarCampos(e, "dir-")
        e.dirExtension = "normal"
        e.dirSolucion = "auto"
        e.dirNegExtension = "normal"
        e.dirNegMonto = false
    }

    /**
     * v421 · enviarNegociacionDirecto, tras mandar: lo que contestó la
     * persona queda vacío (campoEscribir('dir-neg-input','')). El resto del
     * formulario se queda: la negociación es un ida y vuelta con la misma
     * persona.
     */
    fun limpiarRespuestaNegociacion(e: MensajeHoja.Estado) {
        MensajeHoja.escribirCampo(e, "dir-neg-input", "")
    }

    /**
     * La puerta de abrirWhatsAppTexto: el teléfono listo ("52"+10 dígitos) o
     * el aviso. `esHorario`: el aviso es el del horario (hay que recordar el
     * texto para dejarlo pasar al segundo toque).
     */
    class Puerta(val telefono: String?, val aviso: String, val esHorario: Boolean)

    /**
     * abrirWhatsAppTexto: menos de 10 dígitos para, y fuera de 8:00–21:00
     * (hora de Monterrey, como dentroDeHorarioIA) AVISA la primera vez para
     * ese mismo texto y deja pasar la segunda (`yaAvisado`). Avisa, no
     * bloquea: el gestor sabe si el cliente le pidió que le escribiera a esa
     * hora.
     */
    fun puertaWhatsApp(telefono: String?, texto: String, ahoraMs: Long, yaAvisado: String?): Puerta {
        val tel = ultimos10(telefono ?: "")
        if (tel.length < 10) return Puerta(null, "Ese contacto no tiene un teléfono de 10 dígitos: no se puede abrir WhatsApp.", false)
        val h = horaEnMonterrey(ahoraMs)
        if (!(h >= 8 && h < 21) && yaAvisado != texto) {
            return Puerta(null, "Son las $h:00. El horario permitido para contactar es de 8:00 a 21:00. Toca Enviar otra vez si aun asi quieres mandarlo.", true)
        }
        return Puerta("52$tel", "", false)
    }

    /** _ahoraEnZona().h de ia-nucleo.js (ZONA_GESTOR = America/Monterrey). */
    fun horaEnMonterrey(ahoraMs: Long): Int {
        val c = Calendar.getInstance(TimeZone.getTimeZone("America/Monterrey"))
        c.timeInMillis = ahoraMs
        return c.get(Calendar.HOUR_OF_DAY)
    }

    // ── agregarTurnoHistorialIA, con su purga ───────────────────────────
    private fun esFechaVigente(t: Any?, limite: Double): Boolean {
        if (!v(t)) return false
        val f = (t as? Map<*, *>)?.get("fecha")
        if (!v(f)) return false
        val n = CarteraContrato.numeroJs(f)
        return !n.isNaN() && n >= limite
    }

    /**
     * Los cambios de memoria que deja agregar un turno: {clave: texto|null}.
     * `guardado` es lo que había en iaHistorial:<clave> (o null). Igual que
     * en JS: si lo guardado es JSON que no es lista, JS lanzaba y no se
     * escribía nada; aquí tampoco.
     */
    fun turnoAlEnviar(clave: String, quien: String, texto0: String, guardado: String?, ahoraMs: Long): Map<String, String?> {
        val cambios = LinkedHashMap<String, String?>()
        val texto = trim(texto0)
        if (texto.isEmpty()) return cambios
        val k = "iaHistorial:$clave"
        val turnos: List<Any?> = if (guardado.isNullOrEmpty()) emptyList() else {
            val p = JsonJs.parseONulo(guardado)
            when {
                p == null && guardado != "null" -> emptyList()   // no es JSON: turnosDesdeIA da []
                p is List<*> -> p
                else -> return cambios                            // JSON que no es lista: JS lanzaba
            }
        }
        val limite = ahoraMs.toDouble() - HISTORIAL_MAX_DIAS * 24.0 * 60 * 60 * 1000
        val vigentes = ArrayList<Any?>(turnos.filter { esFechaVigente(it, limite) })
        fun escribir(l: List<Any?>) { cambios[k] = if (l.isNotEmpty()) JsonJs.stringify(l) else null }
        if (vigentes.size != turnos.size) escribir(vigentes)
        val ultimo = vigentes.lastOrNull() as? Map<*, *>
        if (ultimo != null && ultimo["quien"] == quien && ultimo["texto"] == texto) return cambios
        vigentes.add(linkedMapOf("quien" to quien, "texto" to (if (texto.length > 600) texto.substring(0, 600) else texto), "fecha" to ahoraMs))
        while (vigentes.size > HISTORIAL_MAX_TURNOS) vigentes.removeAt(0)
        escribir(vigentes)
        return cambios
    }

    // ══════════════════════════════════════════════════════════════════
    // GUARDAR COMO PLANTILLA
    // ══════════════════════════════════════════════════════════════════
    /**
     * Lo que guardarMensajeIA / guardarMensajeNegociacionIA empujan a
     * plantillasMensajes/personalizadas, o null si la combinación no guarda.
     */
    fun plantillaAGuardar(e: MensajeHoja.Estado, texto: String, ahoraMs: Long): Map<String, Any?>? = when (MensajeHoja.combo(e)) {
        "cliente:cobrar" -> linkedMapOf("texto" to texto, "etapa" to e.etapa, "tono" to e.tono, "fecha" to ahoraMs)
        "cliente:negociar" -> linkedMapOf("texto" to texto, "etapa" to "negociacion", "tono" to "negociacion", "fecha" to ahoraMs)
        else -> null
    }

    // ══════════════════════════════════════════════════════════════════
    // LA FOTO DE LA OFERTA (escanearOfertaPaxMensaje)
    // ══════════════════════════════════════════════════════════════════
    /** Lado mayor y calidad de ia-imagen.js (ESCANEO_NORMAL). */
    const val ESCANEO_LADO = 1400
    const val ESCANEO_CALIDAD = 75
    /** TOPE_BASE64_KB de ia-imagen.js. */
    const val TOPE_BASE64_KB = 3500

    /** partirDataUrl: el aviso si la imagen no sirve, o null. */
    fun problemaDeImagen(base64Largo: Int): String? {
        if (base64Largo <= 0) return "La imagen llegó vacía. Vuelve a tomar la foto."
        val kb = Math.round(base64Largo / 1024.0)
        if (kb > TOPE_BASE64_KB) {
            val mb = Math.round(kb / 1024.0 * 10) / 10.0
            return "La imagen pesa ${Escrituras.numeroJs(mb)} MB y el servidor solo admite unos 3 MB. Toma la foto más cerca de la pantalla, sin abarcar todo el escritorio."
        }
        return null
    }

    /** _cfgEscaneo(modelo, 300): el parámetro de pensamiento es de la familia del modelo. */
    fun configEscaneo(modelo: String, tokens: Int): Map<String, Any?> =
        if (modelo.startsWith("gemini-3"))
            linkedMapOf("maxOutputTokens" to tokens, "temperature" to 0.1, "thinkingConfig" to linkedMapOf<String, Any?>("thinkingLevel" to "MINIMAL"))
        else
            linkedMapOf("maxOutputTokens" to tokens, "temperature" to 0.1, "thinkingConfig" to linkedMapOf<String, Any?>("thinkingBudget" to 0))

    /** El resultado de leer la respuesta de Gemini: el texto para el campo, o el motivo. */
    class LecturaOferta(val texto: String?, val motivo: String?)

    // \s de JS (más que el de Java) y fin de texto de verdad: el `$` de Java
    // también casa antes de un salto final y el de JS no.
    private const val ESP = "[\\t\\n\\u000B\\f\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]"
    private val CERCO = Regex("^```(?:json)?$ESP*|$ESP*```\\z")
    private val OBJETO = Regex("\\{[\\s\\S]*\\}")
    private val NO_NUMERO = Regex("[^\\d.]")
    private val PREFIJO_FLOTANTE = Regex("^(\\d+\\.?\\d*|\\.\\d+)")

    /** `dig`: parseFloat de solo dígitos y punto; entero redondeado, o null. */
    fun digito(x: Any?): Long? {
        val s = (if (x == null) "" else txt(x)).replace(NO_NUMERO, "")
        val m = PREFIJO_FLOTANTE.find(s) ?: return null
        val n = m.value.toDouble()
        if (n.isNaN() || n.isInfinite() || n < 0) return null
        return Math.round(n)
    }

    /** _formatearOfertaPax: cinco campos planos → un texto legible. */
    fun formatearOferta(nombrePlan: String?, inicial: Long?, semanal: Long?, promocion: Long?, plazo: Long?, total: Long?): String {
        val partes = ArrayList<String>()
        if (inicial != null && inicial != 0L) partes.add("inicial \$$inicial")
        if (semanal != null && semanal != 0L && plazo != null && plazo != 0L) partes.add("\$$semanal semanales por $plazo semanas")
        if (promocion != null && promocion != 0L) partes.add("promoción \$$promocion")
        if (total != null && total != 0L) partes.add("total a pagar \$$total")
        val nombre = if (!nombrePlan.isNullOrEmpty()) "$nombrePlan: " else ""
        return nombre + partes.joinToString(", ")
    }

    /**
     * Lo que hacía escanearOfertaPaxMensaje con la respuesta ya parseada de
     * gemini-proxy: el texto de las partes que no son pensamiento, sin el
     * cerco de markdown, como JSON (o el primer {…}), y armado. Los
     * motivos son los de JS.
     */
    fun leerOferta(respuesta: Any?): LecturaOferta {
        val r = respuesta as? Map<*, *>
        val err = r?.get("error")
        if (v(err)) {
            // JS pasaba al siguiente modelo y, sin ninguno, lanzaba el mensaje
            // del último error o el de la conexión (hoy hay un solo modelo).
            val m = (err as? Map<*, *>)?.get("message")
            return LecturaOferta(null, if (v(m)) txt(m) else "No se pudo leer la imagen (revisa tu conexión).")
        }
        val partes = (((r?.get("candidates") as? List<*>)?.getOrNull(0) as? Map<*, *>)
            ?.get("content") as? Map<*, *>)?.get("parts") as? List<*> ?: emptyList<Any?>()
        var texto = trim(partes.filter { p -> val m = p as? Map<*, *>; m != null && !v(m["thought"]) && v(m["text"]) }
            .joinToString("") { txt((it as Map<*, *>)["text"]) })
        texto = trim(texto.replace(CERCO, ""))
        var ex: Any? = try { JsonJs.parse(texto) } catch (e: Throwable) { SIN_JSON }
        if (ex === SIN_JSON) {
            val m = OBJETO.find(texto)
            ex = if (m != null) (try { JsonJs.parse(m.value) } catch (e: Throwable) { null }) else null
        }
        if (!v(ex)) return LecturaOferta(null, "La respuesta no vino en JSON válido, intenta con otra foto.")
        val o = ex as? Map<*, *> ?: emptyMap<String, Any?>()
        val np = o["nombrePlan"]
        val nombre: String? = when {
            !v(np) -> null
            np is String -> trim(np).ifEmpty { null }
            // JS: (ex.nombrePlan||'').trim() revienta con algo que no es texto.
            else -> return LecturaOferta(null, "La respuesta trae el nombre del plan en un formato raro, intenta con otra foto.")
        }
        val t = formatearOferta(nombre, digito(o["inicial"]), digito(o["semanal"]), digito(o["promocion"]), digito(o["plazo"]), digito(o["total"]))
        if (trim(t).isEmpty()) return LecturaOferta(null, "No se leyó ningún dato del plan, intenta con otra foto.")
        return LecturaOferta(t, null)
    }

    /**
     * v421 · leerOferta con el código HTTP de gemini-proxy delante (res.ok,
     * CLAUDE.md §9), igual que escanearOfertaPaxMensaje desde la v421: un
     * HTTP de error que no trae {error:{message}} dice el código; con ese
     * mensaje, lo dice. `respuesta` es el cuerpo ya parseado (null si no
     * era un objeto JSON). Vivía dentro de MensajeNativo, sin espejo.
     */
    fun leerOfertaHttp(ok: Boolean, codigo: Int, respuesta: Any?): LecturaOferta {
        if (!ok) {
            val m = ((respuesta as? Map<*, *>)?.get("error") as? Map<*, *>)?.get("message")
            if (!(m is String && trim(m).isNotEmpty())) return LecturaOferta(null, "El servidor contestó HTTP $codigo.")
        }
        return leerOferta(respuesta)
    }

    private val SIN_JSON = Any()
}
