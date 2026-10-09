package mx.controla.convau

import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * MensajeHoja — la hoja Mensaje sin JS: esquema, estado y reglas (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Hasta la v418 la hoja nativa (MensajeSheet) solo pintaba un esquema que
 * armaba JS en www/index.html, sección «MENSAJE NATIVA». Para que la hoja
 * funcione con el WebView apagado, lo que hacían esas funciones pasa aquí,
 * una por una y en su orden:
 *
 *   _msgCampos          → esquema()        los controles de cada combinación
 *   _msgAplicar         → aplicar()        EL ORDEN IMPORTA (ver aplicar)
 *   _msgValidar         → validar()        menos las dos preguntas del recado
 *                                          que solo sabe el motor: las hace
 *                                          el servidor (precondicionCrudoIA)
 *   _msgContexto        → contexto()
 *   _msgContrato        → contrato()       lo que se le manda a MensajeSheet
 *   _msgReponerPagos    → reponerPagos()   con la regla de vigencia
 *   _msgOpcionesPlantilla, _msgTextoPlantilla (+ getPlantillasActivas,
 *   aplicarPlantilla)   → opcionesPlantilla(), textoPlantilla()
 *   _msgAbrirNativa     → abrir()          (lo que repone al abrir)
 *   oyente msgCombo     → cambiarCombo()
 *   _msgGenerar         → generar()        hasta antes de la red
 *
 * EL ESTADO que JS repartía entre index.html y los módulos IA (los chips de
 * la ficha en ia-mensajes.js, los de la negociación en ia-negociacion.js,
 * los del número libre en _msgLibre y V2D, lo tecleado en el almacén de
 * ia-campos.js) vive en una sola clase, Estado. Lo tecleado sigue las
 * reglas de ia-campos.js: los campos `ia-` se guardan por cliente y los
 * `dir-` y `resp-` en un cajón fijo. (Hasta la v420, en JS el <input> viejo
 * le ganaba al almacén al cambiar de cliente y el monto de uno se podía
 * colar al siguiente; aquí nunca pasó, y JS se corrigió en la v421.)
 *
 * LAS TABLAS de los chips son copia de las del motor (ia-nucleo.js,
 * ia-nucleo-neg.js). Cambiar una allá sin cambiarla aquí lo caza
 * herramientas/espejo-mensaje.mjs, que corre en el CI.
 *
 * Kotlin puro. Lo prueba MensajeHojaTest contra las funciones REALES de
 * index.html (herramientas/espejo-mensaje.mjs), sobre miles de estados.
 */
object MensajeHoja {

    class Op(val v: String, val l: String)
    class Situacion(val v: String, val l: String, val objetivosOff: List<String>)

    // ── Tablas del motor (ia-nucleo.js · ia-nucleo-neg.js) ─────────────
    // TABLAS-INICIO (espejo-mensaje.mjs las compara con las de JS)
    val SITUACIONES: List<Situacion> = listOf(
        Situacion("visita", "📍 Visita hoy", listOf()),
        Situacion("seguimiento", "🔁 No sé si ya pagó", listOf("hoy")),
        Situacion("notificacion", "📑 Notificación formal", listOf()),
        Situacion("dialogo", "🗣️ Saber qué pasó", listOf("hoy"))
    )
    val OBJETIVOS: List<String> = listOf("hoy", "salida")
    val PRESIONES: List<Op> = listOf(
        Op("suave", "🕊️ Suave"),
        Op("media", "⚖️ Media"),
        Op("alta", "🔥 Alta")
    )
    val SOLUCIONES: List<Op> = listOf(
        Op("auto", "🤖 Automático"),
        Op("abono", "💵 Abono parcial"),
        Op("plan", "📅 Plan de pago"),
        Op("liquidacion", "✅ Liquidación"),
        Op("reestructura", "🔄 Reestructura")
    )
    val EXTENSIONES: List<Op> = listOf(
        Op("corto", "✂️ Corto"),
        Op("normal", "📄 Normal"),
        Op("detallado", "📚 Detallado")
    )
    val RELACIONES: List<Op> = listOf(
        Op("deudor", "👤 Deudor"),
        Op("referencia", "📇 Referencia")
    )
    val MONTO_POR_ETAPA: Map<String, Boolean> = mapOf("visita" to true, "seguimiento" to false, "ultima" to false, "notificacion" to true)
    val TONOS_LEGAL: List<Op> = listOf(
        Op("formal", "📄 Formal"),
        Op("cercano", "😊 Cercano"),
        Op("firme", "⚠️ Firme"),
        Op("empatico", "🤝 Empático")
    )
    val EXTENSIONES_NEG: List<Op> = listOf(
        Op("corto", "✂️ Corto"),
        Op("normal", "📄 Normal"),
        Op("detallado", "📚 Detallado")
    )
    // TABLAS-FIN

    /** La de _iaOpcionesCobrar: no es del motor, es qué dato se manda. */
    val CIFRAS: List<Op> = listOf(Op("requerido", "Requerido"), Op("sugerido", "Sugerido"))

    val DESTINOS: List<Op> = listOf(Op("cliente", "Este cliente"), Op("libre", "Un número libre"))
    val PROPOSITOS: List<Op> = listOf(Op("cobrar", "Cobrar"), Op("negociar", "Negociar"), Op("responder", "Responder"))

    /** MSG_PLANTILLA_IA: «Escribir con IA» en «Qué mandar». */
    const val PLANTILLA_IA = "__ia__"

    /**
     * MOSTRAR_FOTO_OFERTA de index.html, que se muda aquí con el esquema: en
     * false el campo de la oferta deja de traer la cámara.
     */
    const val MOSTRAR_FOTO_OFERTA = true

    /** La migración de los tonos viejos a presión (ia-mensajes.js, _TONO_A_PRESION). */
    private val TONO_A_PRESION = mapOf("formal" to "media", "cercano" to "suave", "firme" to "alta", "empatico" to "suave")

    /** `_iaTono` al cargar ia-mensajes.js, con lo que haya en localStorage 'iaTono'. */
    fun tonoInicial(guardado: String?): String {
        val g = guardado ?: ""
        TONO_A_PRESION[g]?.let { return it }
        if (g == "suave" || g == "media" || g == "alta") return g
        return "media"
    }

    // ── ia-campos.js: qué campos se guardan y en qué cajón ──────────────
    /**
     * CAMPOS de ia-campos.js: lo tecleado de estos vive en el almacén.
     * v421: 'ia-contexto' e 'ia-oferta' entran, como en JS: vivían aparte
     * (Estado.contexto/oferta) y pasaban de un cliente al siguiente.
     */
    val CAMPOS: List<String> = listOf(
        "ia-monto-manual", "ia-atraso-manual", "ia-lineas-custom", "ia-telefono", "ia-neg-input",
        "ia-pago-sugerido", "ia-ref-tel", "ia-ref-nombre", "ia-ref-contexto", "ia-contexto", "ia-oferta",
        "dir-nombre", "dir-telefono", "dir-cuenta", "dir-monto", "dir-dias", "dir-detalle", "dir-oferta",
        "dir-lineas-custom", "dir-neg-input", "resp-input", "resp-lineas-custom"
    )
    private val VIGILADOS = CAMPOS.toSet()

    /**
     * Todo lo que la hoja de JS guardaba en variables. Los valores por
     * omisión son los de la v418 al cargar la app.
     */
    class Estado(tonoGuardado: String?) {
        var destino = "cliente"
        var proposito = "cobrar"
        var texto = ""
        var aviso = ""
        var debug = ""
        var generando = false
        /** _msgPlantillaSel: '' = nada elegido todavía. */
        var plantillaSel = ""
        /** _msgOfertaEstadoFoto: el rótulo del renglón de cámara. */
        var fotoTexto = ""
        /** window._wk: el cliente de la ficha. Decide el cajón de los campos `ia-`. */
        var clienteClave: String? = null

        // La ficha (ia-mensajes.js)
        var etapa = "visita"
        var incluirMonto = true
        var cifra = "requerido"
        var extension = "normal"
        var relacion = "deudor"
        var tono = tonoInicial(tonoGuardado)
        var objetivo = "hoy"
        // (v421: los detalles y la oferta ya no viven aquí sino en el
        // almacén, por cliente: 'ia-contexto' e 'ia-oferta' de CAMPOS.)
        var solucion = "auto"

        // La negociación de la ficha (ia-negociacion.js)
        var negExtension = "detallado"
        var negMonto = true

        // La respuesta legal (ia-legal.js)
        var respTono = "formal"
        var respExtension = "normal"

        // El número libre: _msgLibre (index.html) …
        var libreEtapa = "visita"
        var libreObjetivo = "hoy"
        var libreTono = "media"
        var libreRelacion = "deudor"
        var libreSolucion = "auto"
        var libreExtension = "normal"
        // … y lo que lee su generador (ia-directos.js): V2D, _dirSolucion, _dirExtension
        var v2dEscena = "visita"
        var v2dResultado = "hoy"
        var v2dRelacion = "deudor"
        var v2dPresion = "suave"
        var dirSolucion = "auto"
        var dirExtension = "normal"
        var dirNegExtension = "normal"
        var dirNegMonto = false

        /** El almacén de ia-campos.js: "ámbito::id" → lo tecleado. */
        val almacen = HashMap<String, String>()

        /**
         * Lo de un campo que NO está en CAMPOS (vive solo en su <input>).
         * Hasta la v420 eran 'ia-contexto' e 'ia-oferta'; desde la v421
         * todos los campos de la hoja están en CAMPOS y esto queda vacío.
         */
        val dom = HashMap<String, String>()

        /** setTonoIA escribe localStorage 'iaTono': lo último que hay que guardar, o null. */
        var tonoParaGuardar: String? = null
    }

    // ── Verdades y textos de JS ─────────────────────────────────────────
    private fun v(x: Any?): Boolean = HoyContrato.verdadero(x)
    private fun txt(x: Any?): String = Escrituras.textoJs(x)
    /** `String(x == null ? '' : x)`. */
    private fun txtO(x: Any?): String = if (x == null) "" else txt(x)
    private fun trim(s: String): String = Escrituras.recortarJs(s)
    private val NO_DIGITO = Regex("\\D")
    private fun digitos(s: String): String = s.replace(NO_DIGITO, "")
    private fun ultimos10(s: String): String = digitos(s).let { if (it.length > 10) it.substring(it.length - 10) else it }

    private fun ambito(e: Estado, id: String): String =
        if (id.startsWith("ia-")) "cliente:" + (e.clienteClave?.takeIf { it.isNotEmpty() } ?: "sin-cliente") else "suelto"

    /** campoTexto()/_msgVal(): lo tecleado en ese campo, '' si nada. */
    fun campo(e: Estado, id: String): String {
        if (id in VIGILADOS) return e.almacen[ambito(e, id) + "::" + id] ?: ""
        val d = e.dom[id] ?: ""
        return if (trim(d).isNotEmpty()) d else ""
    }

    /** _msgSet() → campoEscribir(): en su cajón (o en su textarea, si no está vigilado). */
    fun escribirCampo(e: Estado, id: String, valor: Any?) {
        val t = if (valor == null) "" else txt(valor)
        if (id in VIGILADOS) e.almacen[ambito(e, id) + "::" + id] = t else e.dom[id] = t
    }

    /** camposLimpiar(prefijo): borra ese prefijo de su cajón. */
    fun limpiarCampos(e: Estado, prefijo: String) {
        for (id in CAMPOS) if (id.startsWith(prefijo)) e.almacen.remove(ambito(e, id) + "::" + id)
    }

    // ── El árbitro, lo que la hoja necesita de él ───────────────────────
    /** resolverSituacionV2({etapa, objetivo}).objetivoEf (ia-nucleo.js). */
    fun objetivoEncajado(etapa: String, objetivo: String): String {
        val sit = SITUACIONES.firstOrNull { it.v == etapa } ?: SITUACIONES[0]
        val disponibles = OBJETIVOS.filter { it !in sit.objetivosOff }
        val ok = if (disponibles.isNotEmpty()) disponibles else OBJETIVOS
        return if (objetivo in ok) objetivo else ok[0]
    }

    fun combo(e: Estado): String = e.destino + ":" + e.proposito

    // ══════════════════════════════════════════════════════════════════
    // _msgCampos — el esquema de la combinación activa
    // ══════════════════════════════════════════════════════════════════
    private fun opciones(t: List<Op>): List<Map<String, Any?>> = t.map { linkedMapOf<String, Any?>("v" to it.v, "l" to it.l) }
    private fun situaciones(): List<Map<String, Any?>> = SITUACIONES.map { linkedMapOf<String, Any?>("v" to it.v, "l" to it.l) }

    private fun cTexto(e: Estado, clave: String, etiqueta: String, id: String, principal: Boolean = false,
                       lineas: Int = 3, pista: String = "", ayuda: String = "",
                       conFoto: Boolean = false, fotoTexto: String = ""): Map<String, Any?> =
        linkedMapOf("tipo" to "texto", "clave" to clave, "etiqueta" to etiqueta, "ayuda" to ayuda, "pista" to pista,
            "principal" to principal, "lineas" to lineas, "valor" to campo(e, id),
            "conFoto" to conFoto, "fotoTexto" to fotoTexto)

    private fun cNum(e: Estado, clave: String, etiqueta: String, id: String, ayuda: String = "", pista: String = ""): Map<String, Any?> =
        linkedMapOf("tipo" to "numero", "clave" to clave, "etiqueta" to etiqueta, "ayuda" to ayuda, "pista" to pista,
            "principal" to false, "valor" to campo(e, id))

    /** _msgCampoChipsTabla: `valor || opciones[0].v`, repinta en etapa y relación. */
    private fun cChipsTabla(clave: String, etiqueta: String, ops: List<Map<String, Any?>>, valor: String, ayuda: String = ""): Map<String, Any?> =
        linkedMapOf("tipo" to "chips", "clave" to clave, "etiqueta" to etiqueta, "ayuda" to ayuda, "principal" to false,
            "repinta" to (clave == "etapa" || clave == "relacion"),
            "opciones" to ops, "valor" to (if (valor.isNotEmpty()) valor else ops[0]["v"]))

    /**
     * _msgCampoChips: los chips que pintaba el módulo en el DOM. El marcado
     * es el del estado; si el estado no es una opción, ninguno quedaba
     * marcado y el valor es la primera.
     */
    private fun cChipsDom(clave: String, etiqueta: String, t: List<Op>, estado: String): Map<String, Any?> =
        linkedMapOf("tipo" to "chips", "clave" to clave, "etiqueta" to etiqueta, "ayuda" to "", "principal" to false,
            "opciones" to opciones(t), "valor" to (if (t.any { it.v == estado }) estado else t[0].v))

    private fun cSwitch(clave: String, etiqueta: String, valor: Boolean, ayuda: String = ""): Map<String, Any?> =
        linkedMapOf("tipo" to "switch", "clave" to clave, "etiqueta" to etiqueta, "ayuda" to ayuda, "principal" to false, "valor" to valor)

    private fun grupo(clave: String, etiqueta: String, hijos: List<Map<String, Any?>>): Map<String, Any?> =
        linkedMapOf("tipo" to "grupo", "clave" to clave, "etiqueta" to etiqueta, "principal" to false, "campos" to hijos)

    private const val AYUDA_OFERTA = "Copia lo que leíste en PAX, sin cuidar la redacción. Las cifras salen exactas al mensaje; el texto no se pega, se usa para redactarlo. Sin esto, el mensaje no habla de ninguna oferta."
    private const val PISTA_OFERTA = "Cantidad a pagar, descuento y condiciones. Escríbelo como te salga"
    private const val PISTA_CONTEXTO = "Lo que sabes y el mensaje no: no contestó los de ayer, lleva 3 sin abrir, cobra los viernes…"
    private const val AYUDA_CONTEXTO = "Escríbelo como te salga, no se copia al mensaje: cambia por dónde entra y en qué se apoya. Si dice que no ha contestado, deja de escribirse como un primer contacto."

    /** @param plantillas el nodo plantillasMensajes (para «Qué mandar»). */
    fun esquema(e: Estado, plantillas: Any?): List<Map<String, Any?>> {
        val campos = ArrayList<Map<String, Any?>>()

        if (e.destino == "libre") {
            val ref = e.libreRelacion == "referencia"
            campos.add(cTexto(e, "nombre", if (ref) "A quién buscas" else "Nombre de la persona", "dir-nombre",
                principal = true, lineas = 1, pista = if (ref) "El cliente, no la referencia" else "Como se le va a saludar"))
            campos.add(cTexto(e, "telefono", if (ref) "Teléfono de la referencia" else "Teléfono (10 dígitos)", "dir-telefono",
                principal = true, lineas = 1, pista = "55 1234 5678"))
        }

        when (combo(e)) {
            "cliente:cobrar" -> {
                campos.add(linkedMapOf("tipo" to "chips", "clave" to "plantilla", "etiqueta" to "Qué mandar",
                    "principal" to true, "opciones" to opcionesPlantilla(plantillas),
                    "valor" to (if (e.plantillaSel.isNotEmpty()) e.plantillaSel else PLANTILLA_IA),
                    "ayuda" to "Con una plantilla, \"Generar\" solo sustituye los datos del cliente. Se editan en Ajustes → Plantillas de WhatsApp."))
                campos.add(cChipsTabla("etapa", "Situación", situaciones(), e.etapa))
                campos.add(cChipsTabla("tono", "Presión", opciones(PRESIONES), e.tono))
                campos.add(grupo("grupoCifras", "Cifras del mensaje", listOf(
                    cSwitch("monto", "Incluir cifras en el mensaje", e.incluirMonto,
                        "Sin monto autorizado abajo, el mensaje sale sin ninguna cifra."),
                    cChipsTabla("cifra", "Cifra del mensaje", opciones(CIFRAS), e.cifra,
                        "Requerido: el mensaje INFORMA cuánto trae de atraso y la cantidad la decide él. Sugerido: el mensaje PIDE esa cantidad exacta. Nunca salen las dos."),
                    cNum(e, "montoManual", "Pago requerido", "ia-monto-manual",
                        "Lo que trae de atraso. Solo lo que leíste en PAX. Nunca se calcula."),
                    cNum(e, "pagoSugerido", "Pago sugerido", "ia-pago-sugerido",
                        "La cantidad que le vas a pedir. Solo entra con el chip en Sugerido."),
                    cNum(e, "atraso", "Días de atraso", "ia-atraso-manual",
                        "Se llena solo si lo trajiste importado; corrígelo si el PAX marca otro. No aplica en seguimiento."),
                    cTexto(e, "oferta", "Oferta autorizada en PAX", "ia-oferta", lineas = 3,
                        conFoto = MOSTRAR_FOTO_OFERTA, fotoTexto = e.fotoTexto, pista = PISTA_OFERTA, ayuda = AYUDA_OFERTA)
                )))
                campos.add(cChipsTabla("relacion", "¿Quién es?", opciones(RELACIONES), e.relacion))
                if (e.relacion == "referencia") {
                    campos.add(cNum(e, "refTel", "Teléfono de la referencia", "ia-ref-tel",
                        "A ESTE número se manda el recado, no al del cliente. Sin él, Enviar se detiene.", "55 1234 5678"))
                    campos.add(cTexto(e, "refNombre", "Nombre de la referencia", "ia-ref-nombre", lineas = 1,
                        pista = "Opcional. Como la vas a saludar",
                        ayuda = "Si lo escribes, el recado la saluda por su nombre. Si lo dejas vacío, abre solo por el momento del día."))
                    campos.add(cTexto(e, "refContexto", "Detalles del recado", "ia-ref-contexto", lineas = 3,
                        pista = "Ella no contestó el anterior · el cliente no responde · quedó de avisarle · ya no la trata…",
                        ayuda = "Escríbelo como te salga. No se copia al mensaje: cambia cómo se escribe. Si dice que ella no contestó, deja de presentarse desde cero; si dice que no la trata, el recado pasa a solo agradecer y no pide nada."))
                }
                if (e.relacion != "referencia") {
                    campos.add(cTexto(e, "contexto", "Detalles a saber", "ia-contexto", lineas = 3,
                        pista = PISTA_CONTEXTO, ayuda = AYUDA_CONTEXTO))
                }
                campos.add(grupo("grupoAfinar", "Afinar el mensaje", listOf(
                    cChipsTabla("solucion", "Alternativa a ofrecer", opciones(SOLUCIONES), e.solucion,
                        "No entra al mensaje si eligen Extensión Corto, ni si hay oferta capturada en Cifras del mensaje: en ambos casos no hay espacio o ya hay una cifra que manda."),
                    cChipsTabla("extension", "Extensión", opciones(EXTENSIONES), e.extension),
                    cNum(e, "lineas", "Líneas exactas", "ia-lineas-custom", "Vacío = usar la extensión de arriba."),
                    cTexto(e, "telContacto", "Teléfonos a incluir en el mensaje", "ia-telefono", lineas = 1, pista = "Opcional")
                )))
            }
            "cliente:negociar" -> {
                campos.add(cTexto(e, "entrada", "Lo que contestó el cliente", "ia-neg-input", principal = true, lineas = 4,
                    pista = "Pega aquí su mensaje: sin eso no hay qué negociar"))
                campos.add(cChipsDom("extensionNeg", "Extensión", EXTENSIONES_NEG, e.negExtension))
                campos.add(cSwitch("montoNeg", "Incluir cifras en el mensaje", e.negMonto))
                campos.add(cNum(e, "montoManual", "Saldo autorizado", "ia-monto-manual", "Solo lo que leíste en PAX."))
            }
            "cliente:responder", "libre:responder" -> {
                campos.add(cTexto(e, "entradaResp", "Mensaje del cliente a responder", "resp-input", principal = true, lineas = 4,
                    pista = "Pega su reclamo o argumento tal cual"))
                campos.add(cChipsDom("tonoResp", "Tono", TONOS_LEGAL, e.respTono))
                campos.add(cChipsDom("extensionResp", "Extensión", EXTENSIONES, e.respExtension))
                campos.add(cNum(e, "lineasResp", "Líneas exactas", "resp-lineas-custom", "Vacío = usar la extensión de arriba."))
            }
            "libre:cobrar" -> {
                campos.add(cChipsTabla("etapa", "Situación", situaciones(), e.libreEtapa))
                campos.add(cChipsTabla("tono", "Presión", opciones(PRESIONES), e.libreTono))
                campos.add(cChipsTabla("relacion", "¿Quién es?", opciones(RELACIONES), e.libreRelacion))
                campos.add(grupo("grupoCifras", "Cifras del mensaje", listOf(
                    cNum(e, "montoManual", "Monto de atraso autorizado", "dir-monto", "Solo lo que leíste en PAX. Nunca se calcula."),
                    cNum(e, "atraso", "Días de atraso", "dir-dias", "Solo si viene en PAX."),
                    cTexto(e, "cuenta", "Número de cuenta", "dir-cuenta", lineas = 1,
                        pista = "Opcional. Lo enciende la Notificación formal."),
                    cTexto(e, "oferta", "Oferta autorizada en PAX", "dir-oferta", lineas = 3,
                        conFoto = MOSTRAR_FOTO_OFERTA, fotoTexto = e.fotoTexto, pista = PISTA_OFERTA, ayuda = AYUDA_OFERTA)
                )))
                campos.add(cTexto(e, "contexto", "Detalles a saber", "dir-detalle", lineas = 3,
                    pista = PISTA_CONTEXTO, ayuda = AYUDA_CONTEXTO))
                campos.add(grupo("grupoAfinar", "Afinar el mensaje", listOf(
                    cChipsTabla("solucion", "Alternativa a ofrecer", opciones(SOLUCIONES), e.libreSolucion,
                        "No entra al mensaje si eligen Extensión Corto: no hay espacio para explicarla."),
                    cChipsTabla("extension", "Extensión", opciones(EXTENSIONES), e.libreExtension)
                )))
            }
            "libre:negociar" -> {
                campos.add(cTexto(e, "entradaDirNeg", "Lo que contestó la persona", "dir-neg-input", principal = true, lineas = 4,
                    pista = "Pega su mensaje o escanea la conversación"))
                campos.add(cChipsDom("extensionDirNeg", "Extensión", EXTENSIONES_NEG, e.dirNegExtension))
                campos.add(cSwitch("montoDirNeg", "Incluir el monto capturado", e.dirNegMonto))
                campos.add(cNum(e, "montoDir", "Monto", "dir-monto", "Lo que leíste en PAX."))
            }
        }
        return campos
    }

    // ══════════════════════════════════════════════════════════════════
    // _msgAplicar — los valores de la hoja, en el orden de siempre
    // ══════════════════════════════════════════════════════════════════
    /** setEtapaIA: repone el monto al de la etapa y reencaja el objetivo. */
    private fun ponerEtapa(e: Estado, x: String) {
        if (x == e.etapa) return   // tocar el chip ya activo NO repone el monto
        e.etapa = x
        e.incluirMonto = MONTO_POR_ETAPA[x] ?: true
        e.objetivo = objetivoEncajado(x, e.objetivo)
    }

    /** window.v2dSet: pone el campo y reencaja el objetivo con la escena. */
    private fun v2dPoner(e: Estado, k: String, x: String) {
        when (k) {
            "escena" -> e.v2dEscena = x
            "resultado" -> e.v2dResultado = x
            "presion" -> e.v2dPresion = x
            "relacion" -> e.v2dRelacion = x
        }
        e.v2dResultado = objetivoEncajado(e.v2dEscena, e.v2dResultado)
    }

    /**
     * El ORDEN importa y no es cosmético (ver _msgAplicar): setEtapaIA repone
     * el monto por omisión de la etapa, así que el interruptor se aplica
     * DESPUÉS; setExtensionIA limpia las líneas exactas, así que las líneas
     * se escriben DESPUÉS. AUSENTE NO ES VACÍO: un campo que no viene no
     * se toca (un evento parcial no borra lo capturado).
     */
    fun aplicar(e: Estado, valores: Map<String, Any?>) {
        fun num(x: Any?): String = if (x == null) "" else digitos(txt(x))
        val g = valores
        if (v(g["plantilla"])) e.plantillaSel = txt(g["plantilla"])

        if (e.destino == "libre") {
            if (g["nombre"] != null) escribirCampo(e, "dir-nombre", g["nombre"])
            if (g["telefono"] != null) escribirCampo(e, "dir-telefono", g["telefono"])
        }

        when (combo(e)) {
            "cliente:cobrar" -> {
                if (v(g["etapa"])) ponerEtapa(e, txt(g["etapa"]))
                if (v(g["objetivo"])) e.objetivo = txt(g["objetivo"])
                if (v(g["tono"])) { e.tono = txt(g["tono"]); e.tonoParaGuardar = e.tono }
                if (v(g["solucion"])) e.solucion = txt(g["solucion"])
                if (v(g["relacion"])) e.relacion = txt(g["relacion"])
                if (g["refTel"] != null) escribirCampo(e, "ia-ref-tel", num(g["refTel"]))
                if (g["refNombre"] != null) escribirCampo(e, "ia-ref-nombre", g["refNombre"])
                if (g["refContexto"] != null) escribirCampo(e, "ia-ref-contexto", g["refContexto"])
                // v421: por cliente, en el almacén. En JS setContextoIA y
                // _msgSet escriben los dos ahí; gana el segundo (String(v)).
                if (g["contexto"] != null) escribirCampo(e, "ia-contexto", g["contexto"])
                if (g["oferta"] != null) escribirCampo(e, "ia-oferta", g["oferta"])
                if (v(g["extension"])) e.extension = txt(g["extension"])
                // v421: AUSENTE NO ES VACÍO, también el interruptor: la foto de
                // la oferta llega como {oferta} a secas y lo apagaba.
                if (g["monto"] != null) e.incluirMonto = v(g["monto"])
                if (g["montoManual"] != null) escribirCampo(e, "ia-monto-manual", num(g["montoManual"]))
                if (v(g["cifra"])) e.cifra = if (g["cifra"] == "sugerido") "sugerido" else "requerido"
                if (g["pagoSugerido"] != null) escribirCampo(e, "ia-pago-sugerido", num(g["pagoSugerido"]))
                if (g["atraso"] != null) escribirCampo(e, "ia-atraso-manual", num(g["atraso"]))
                if (g["lineas"] != null) escribirCampo(e, "ia-lineas-custom", num(g["lineas"]))
                if (g["telContacto"] != null) escribirCampo(e, "ia-telefono", g["telContacto"])
            }
            "cliente:negociar" -> {
                if (g["entrada"] != null) escribirCampo(e, "ia-neg-input", g["entrada"])
                if (v(g["extensionNeg"])) e.negExtension = txt(g["extensionNeg"])
                if (g["montoNeg"] != null) e.negMonto = v(g["montoNeg"])   // v421: ausente no es vacío
                if (g["montoManual"] != null) escribirCampo(e, "ia-monto-manual", num(g["montoManual"]))
            }
            "cliente:responder", "libre:responder" -> {
                if (g["entradaResp"] != null) escribirCampo(e, "resp-input", g["entradaResp"])
                if (v(g["tonoResp"])) e.respTono = txt(g["tonoResp"])
                if (v(g["extensionResp"])) e.respExtension = txt(g["extensionResp"])
                if (g["lineasResp"] != null) escribirCampo(e, "resp-lineas-custom", num(g["lineasResp"]))
            }
            "libre:cobrar" -> {
                if (v(g["etapa"])) { e.libreEtapa = txt(g["etapa"]); v2dPoner(e, "escena", e.libreEtapa) }
                if (v(g["objetivo"])) e.libreObjetivo = txt(g["objetivo"])
                // El reencaje va DESPUÉS de escribir los dos, y siempre.
                e.libreObjetivo = objetivoEncajado(e.libreEtapa, e.libreObjetivo)
                v2dPoner(e, "resultado", e.libreObjetivo)
                if (v(g["tono"])) { e.libreTono = txt(g["tono"]); v2dPoner(e, "presion", e.libreTono) }
                if (v(g["relacion"])) { e.libreRelacion = txt(g["relacion"]); v2dPoner(e, "relacion", e.libreRelacion) }
                if (v(g["solucion"])) { e.libreSolucion = txt(g["solucion"]); e.dirSolucion = e.libreSolucion }
                if (v(g["extension"])) { e.libreExtension = txt(g["extension"]); e.dirExtension = e.libreExtension }
                if (g["contexto"] != null) escribirCampo(e, "dir-detalle", g["contexto"])
                if (g["cuenta"] != null) escribirCampo(e, "dir-cuenta", g["cuenta"])
                if (g["oferta"] != null) escribirCampo(e, "dir-oferta", g["oferta"])
                if (g["montoManual"] != null) escribirCampo(e, "dir-monto", num(g["montoManual"]))
                if (g["atraso"] != null) escribirCampo(e, "dir-dias", num(g["atraso"]))
            }
            "libre:negociar" -> {
                if (g["entradaDirNeg"] != null) escribirCampo(e, "dir-neg-input", g["entradaDirNeg"])
                if (v(g["extensionDirNeg"])) e.dirNegExtension = txt(g["extensionDirNeg"])
                if (g["montoDirNeg"] != null) e.dirNegMonto = v(g["montoDirNeg"])   // v421: ausente no es vacío
                if (g["montoDir"] != null) escribirCampo(e, "dir-monto", num(g["montoDir"]))
            }
        }
    }

    // ══════════════════════════════════════════════════════════════════
    // _msgValidar — las precondiciones, con los mismos textos
    // ══════════════════════════════════════════════════════════════════
    /**
     * El primer problema, o '' si se puede generar. Las dos preguntas del
     * recado que solo sabe el motor (el nombre que le contaría el asunto a
     * la referencia y la nota que dice que no se le escriba) NO están: van
     * en el crudo como `validar` y las contesta el servidor sin llamar a
     * Gemini (ver validarEnServidor). En _msgValidar venían justo después de
     * la del teléfono de la referencia y antes de las de responder y
     * negociar, que son de otras combinaciones: el primer aviso es el mismo.
     *
     * @param cliente el de la ficha (window.DB[window._wk]), o null.
     */
    fun validar(e: Estado, valores: Map<String, Any?>, cliente: Map<String, Any?>?): String {
        val g = valores
        val c = combo(e)
        val tel10 = ultimos10(txt(if (v(g["telefono"])) g["telefono"] else ""))
        if (e.destino == "cliente" && cliente == null)
            return "No hay cliente seleccionado. Abre este mensaje desde la ficha del cliente."
        if (e.destino == "libre" && e.proposito != "responder") {
            if (trim(txt(if (v(g["nombre"])) g["nombre"] else "")).isEmpty()) return "Escribe el nombre de la persona."
            if (tel10.length < 10) return "Escribe un teléfono válido de 10 dígitos."
        }
        if (c == "cliente:negociar" && trim(txt(if (v(g["entrada"])) g["entrada"] else "")).isEmpty())
            return "Pega lo que contestó el cliente: sin eso no hay nada que negociar."
        if (c == "cliente:cobrar" && g["cifra"] == "sugerido" && v(g["monto"]) && digitos(txtO(g["pagoSugerido"])).isEmpty())
            return "Escribe el pago sugerido, o cambia el chip a Requerido. Con Sugerido y el campo vacío el mensaje saldría con el atraso, no con lo que querías pedir."
        if (c == "cliente:cobrar" && g["cifra"] == "sugerido" && g["etapa"] == "notificacion")
            return "La notificación formal no lleva cantidad fijada: el documento informa el adeudo y el importe lo decide el cliente. Cambia el chip a Requerido, o la situación a visita o seguimiento."
        if ((c == "cliente:cobrar" || c == "libre:cobrar") && g["etapa"] == "dialogo") {
            if (g["cifra"] == "sugerido")
                return "«Saber qué pasó» no pide ninguna cantidad, así que no lleva pago sugerido. Cambia el chip a Requerido, o la situación a Visita hoy."
            if (trim(txtO(g["oferta"])).isNotEmpty())
                return "«Saber qué pasó» no comunica ofertas del PAX. Borra la oferta de abajo, o cambia la situación a Visita hoy o Notificación formal."
            if (v(g["solucion"]) && g["solucion"] != "auto")
                return "«Saber qué pasó» no ofrece una alternativa concreta. Deja «Alternativa a ofrecer» en Automático, o cambia la situación."
        }
        if (c == "cliente:cobrar" && g["relacion"] == "referencia" &&
            ultimos10(txt(if (v(g["refTel"])) g["refTel"] else "")).length < 10)
            return "Escribe el teléfono de la referencia: el recado se manda a ese número, no al del cliente."
        // (aquí iban las dos del motor: validarEnServidor)
        if (e.proposito == "responder" && trim(txt(if (v(g["entradaResp"])) g["entradaResp"] else "")).isEmpty())
            return "Pega el mensaje del cliente que vas a responder."
        if (c == "libre:negociar" && trim(txt(if (v(g["entradaDirNeg"])) g["entradaDirNeg"] else "")).isEmpty())
            return "Pega lo que contestó la persona, o escanea la conversación desde la versión web."
        return ""
    }

    /**
     * Lo que viaja en el crudo como `validar` para las dos preguntas del
     * motor, o null si no aplican: solo un recado de la ficha.
     */
    fun validarEnServidor(e: Estado, valores: Map<String, Any?>): Map<String, Any?>? {
        if (combo(e) != "cliente:cobrar" || valores["relacion"] != "referencia") return null
        return linkedMapOf(
            "refNombre" to txt(if (v(valores["refNombre"])) valores["refNombre"] else ""),
            "refContexto" to txt(if (v(valores["refContexto"])) valores["refContexto"] else "")
        )
    }

    // ══════════════════════════════════════════════════════════════════
    // _msgContexto — a quién le va a llegar esto, en una línea
    // ══════════════════════════════════════════════════════════════════
    /** window._iaDestinoMensaje: {esRecado, tel, listo, nombre}. */
    class Destino(val esRecado: Boolean, val tel: String, val listo: Boolean, val nombre: String)

    fun destino(e: Estado, cliente: Map<String, Any?>?): Destino {
        val esRecado = e.relacion == "referencia"
        val tel = if (esRecado) ultimos10(campo(e, "ia-ref-tel"))
                  else ultimos10(txt(cliente?.get("telefono").takeIf { v(it) } ?: ""))
        val nombre = if (esRecado) trim(campo(e, "ia-ref-nombre"))
                     else txt(cliente?.get("nombre").takeIf { v(it) } ?: "")
        return Destino(esRecado, tel, tel.length == 10, nombre)
    }

    fun contexto(e: Estado, cliente: Map<String, Any?>?): Map<String, Any?> {
        if (e.destino == "libre")
            return linkedMapOf("titulo" to "Contacto fuera de la cartera",
                "detalle" to "No se guarda como cliente. La conversación sí queda en la memoria del número.")
        val c = cliente ?: return linkedMapOf("titulo" to "Sin cliente seleccionado", "detalle" to "Ábrelo desde la ficha de un cliente.")
        val d = destino(e, c)
        if (e.proposito == "cobrar" && d.esRecado) {
            val partes = listOf(
                if (d.listo) d.tel else "falta el teléfono",
                if (v(c["nombre"])) "recado para localizar a " + txt(c["nombre"]) else "recado"
            ).filter { it.isNotEmpty() }
            return linkedMapOf("titulo" to (if (d.nombre.isNotEmpty()) d.nombre else "Referencia (sin nombre)"),
                "detalle" to partes.joinToString(" · "))
        }
        val partes = listOf<Any?>(
            if (v(c["numCliente"])) "#" + txt(c["numCliente"]) else "",
            if (c["tipo"] == "ruta") "Ruta" else "Convenio",
            c["telefono"].takeIf { v(it) } ?: ""
        ).filter { v(it) }
        return linkedMapOf("titulo" to (c["nombre"].takeIf { v(it) } ?: "Sin nombre"),
            "detalle" to partes.joinToString(" · ") { txt(it) })
    }

    // ══════════════════════════════════════════════════════════════════
    // _msgContrato — lo que pinta MensajeSheet
    // ══════════════════════════════════════════════════════════════════
    /** Qué botones aplican (la tabla _MSG_SALIDA). */
    fun acciones(e: Estado): Map<String, Any?> {
        val c = combo(e)
        val enviar = c == "cliente:cobrar" || c == "cliente:negociar" || c == "libre:cobrar" || c == "libre:negociar" || e.proposito == "responder"
        val guardar = c == "cliente:cobrar" || c == "cliente:negociar"
        return linkedMapOf("enviar" to enviar, "guardar" to guardar)
    }

    /** ¿La combinación tiene generador? (_MSG_SALIDA[_msgCombo()]) */
    fun tieneGenerador(e: Estado): Boolean = combo(e) in setOf(
        "cliente:cobrar", "cliente:negociar", "cliente:responder", "libre:responder", "libre:cobrar", "libre:negociar")

    /**
     * El contrato completo, como árbol (MensajeNativo lo pasa a JSON): los
     * ocho parámetros de mostrarMensaje/actualizarMensaje.
     */
    fun contrato(e: Estado, cliente: Map<String, Any?>?, plantillas: Any?): Map<String, Any?> = linkedMapOf(
        "destinos" to opciones(DESTINOS),
        "propositos" to opciones(PROPOSITOS),
        "seleccion" to linkedMapOf<String, Any?>("destino" to e.destino, "proposito" to e.proposito),
        "contexto" to contexto(e, cliente),
        "campos" to esquema(e, plantillas),
        "texto" to e.texto,
        "acciones" to acciones(e),
        "estado" to linkedMapOf<String, Any?>("generando" to e.generando, "aviso" to e.aviso, "debug" to e.debug)
    )

    // ══════════════════════════════════════════════════════════════════
    // _msgReponerPagos — las cifras guardadas se reponen, pero caducan
    // ══════════════════════════════════════════════════════════════════
    private val DIAS_MAP = mapOf("Domingo" to 0, "Lunes" to 1, "Martes" to 2, "Miércoles" to 3, "Jueves" to 4, "Viernes" to 5, "Sábado" to 6)

    /** _msgUltimoCorteISO: AAAA-MM-DD del último día de pago, en hora local, armado a mano. */
    fun ultimoCorteISO(diaPago: Any?, ahoraMs: Long, zona: TimeZone): String {
        val d = Calendar.getInstance(zona)
        d.timeInMillis = ahoraMs
        val objetivo = DIAS_MAP[trim(txt(if (v(diaPago)) diaPago else ""))]
        if (objetivo == null) d.add(Calendar.DAY_OF_MONTH, -7)
        else {
            val hoy = d.get(Calendar.DAY_OF_WEEK) - 1
            d.add(Calendar.DAY_OF_MONTH, -((hoy - objetivo + 7) % 7))
        }
        fun p(n: Int) = n.toString().padStart(2, '0')
        return d.get(Calendar.YEAR).toString() + "-" + p(d.get(Calendar.MONTH) + 1) + "-" + p(d.get(Calendar.DAY_OF_MONTH))
    }

    /** `Math.round(Number(x)||0)`. */
    private fun redondo(x: Any?): Long {
        val n = CarteraContrato.numeroJs(x)
        val d = if (n.isNaN() || n == 0.0) 0.0 else n
        return Math.round(d)
    }

    /**
     * Pone en los campos las cifras guardadas en el cliente si siguen
     * vigentes. Devuelve el aviso si ya cruzaron el día de pago ('' si no).
     */
    fun reponerPagos(e: Estado, cliente: Map<String, Any?>?, ahoraMs: Long, zona: TimeZone): String {
        val c = cliente ?: return ""
        val req = redondo(c["pagoRequerido"])
        val sug = redondo(c["pagoSugerido"])
        val dias = redondo(c["diasAtraso"])
        if (req <= 0 && sug <= 0 && dias <= 0) return ""
        val fecha = trim(txt(if (v(c["pagoFecha"])) c["pagoFecha"] else ""))
        if (fecha.isEmpty()) return ""
        if (fecha < ultimoCorteISO(c["diaPago"], ahoraMs, zona)) {
            val partes = fecha.split("-")
            val m = partes.getOrNull(1) ?: "undefined"
            val dd = partes.getOrNull(2) ?: "undefined"
            return "Las cifras guardadas son del $dd/$m y ya cruzó el día de pago. Vuelve a leerlas del PAX."
        }
        if (req > 0) escribirCampo(e, "ia-monto-manual", req.toString())
        if (sug > 0) escribirCampo(e, "ia-pago-sugerido", sug.toString())
        if (dias > 0) escribirCampo(e, "ia-atraso-manual", dias.toString())
        return ""
    }

    // ══════════════════════════════════════════════════════════════════
    // LAS PLANTILLAS (Qué mandar)
    // ══════════════════════════════════════════════════════════════════
    val DEFAULT_PLANTILLAS: Map<String, String> = linkedMapOf(
        "bienvenida" to "Hola {nombre}, le informamos que su convenio de pago ha sido registrado correctamente.\n\nCuota semanal: {cuota}\nDía de pago: {diaPago}\n\n{gestor} | Gestor de cobranza",
        "recordatorio" to "⚠️ Le recuerdo que el pago convenido de su cuenta corresponde el día de hoy.\n\nMonto a pagar: {cuota}\n\nNecesito su confirmación inmediata para concluir la gestión y evitar incumplimiento del acuerdo establecido.\n\n{gestor} | Gestor de cobranza",
        "vencido" to "⚠️ Le recuerdo que el pago convenido de su cuenta corresponde el día de hoy.\n\nMonto a pagar: {cuota}\nSaldo pendiente total: {saldoPend}\n\nNecesito su confirmación inmediata para concluir la gestión y evitar incumplimiento del acuerdo establecido.\n\n{gestor} | Gestor de cobranza",
        "gracias" to "✅ Hemos recibido su pago de {cuota}. ¡Gracias por cumplir con su compromiso!\n\nLlevamos {pagosHechos} de {numeroPagos} pagos registrados.\n\n{gestor} | Gestor de cobranza"
    )
    private val NOMBRES_PLANTILLA = linkedMapOf("bienvenida" to "Bienvenida", "recordatorio" to "Recordatorio", "vencido" to "Vencido", "gracias" to "Gracias")

    private fun personalizadas(plantillas: Any?): Map<*, *> {
        val p = (plantillas as? Map<*, *>)?.get("personalizadas")
        return if (p is Map<*, *>) p else emptyMap<String, Any?>()
    }

    private fun espaciosAUno(s: String): String {
        val sb = StringBuilder()
        var enEspacio = false
        for (ch in s) {
            if (HoyContrato.esEspacioJs(ch)) { if (!enEspacio) sb.append(' '); enEspacio = true }
            else { sb.append(ch); enEspacio = false }
        }
        return sb.toString()
    }

    /** _msgOpcionesPlantilla: IA, las cuatro fijas y las guardadas (la más nueva primero). */
    fun opcionesPlantilla(plantillas: Any?): List<Map<String, Any?>> {
        val ops = ArrayList<Map<String, Any?>>()
        ops.add(linkedMapOf("v" to PLANTILLA_IA, "l" to "Escribir con IA"))
        for ((k, n) in NOMBRES_PLANTILLA) ops.add(linkedMapOf("v" to k, "l" to n))
        val pers = personalizadas(plantillas)
        val entradas = JsonJs.clavesEnOrdenJs(pers).map { it to pers[it] }
        fun fecha(x: Any?): Double {
            val f = (x as? Map<*, *>)?.get("fecha")
            val n = if (v(f)) CarteraContrato.numeroJs(f) else 0.0
            return if (n.isNaN()) 0.0 else n
        }
        // Array.prototype.sort es estable en V8: los empates conservan su orden.
        for ((id, pl) in entradas.sortedWith { a, b -> fecha(b.second).compareTo(fecha(a.second)) }) {
            val t0 = (pl as? Map<*, *>)?.get("texto")
            val t = trim(espaciosAUno(txt(if (v(t0)) t0 else "")))
            ops.add(linkedMapOf("v" to "pers:$id", "l" to "✏️ " + (if (t.length > 28) t.substring(0, 28) + "…" else t)))
        }
        return ops
    }

    private val MARCADOR = Regex("\\{(\\w+)\\}")

    /** aplicarPlantilla: {clave} → su valor; lo que no esté, se queda. */
    fun aplicarPlantilla(tpl: String, vars: Map<String, String>): String =
        MARCADOR.replace(tpl) { m -> vars[m.groupValues[1]] ?: m.value }

    /**
     * _msgTextoPlantilla: el texto con los datos del cliente ('' si no hay
     * cliente o la plantilla no existe).
     * @param nombreGestor localStorage 'nombreGestor' tal cual
     * @param nombreGestorActivo GESTOR_ACTIVO.nombre (o null)
     */
    fun textoPlantilla(clave: String, cliente: Map<String, Any?>?, plantillas: Any?,
                       nombreGestor: String?, nombreGestorActivo: String?, montoHoja: Double = 0.0): String {
        val c = cliente ?: return ""
        if (clave.startsWith("pers:")) {
            val pl = personalizadas(plantillas)[clave.substring(5)]
            if (!v(pl)) return ""
            val t = (pl as? Map<*, *>)?.get("texto")
            return if (v(t)) txt(t) else ""
        }
        val guardadas = plantillas as? Map<*, *>
        val tpl = DEFAULT_PLANTILLAS[clave]?.let { def ->
            val suya = guardadas?.get(clave)
            if (v(suya)) txt(suya) else def
        } ?: return ""
        val pagosHechos = c["pagosRealizados"].takeIf { v(it) } ?: 0L
        val np = c["numeroPagos"].takeIf { v(it) } ?: 0L
        val pendientes = CarteraContrato.numeroJs(np) - CarteraContrato.numeroJs(pagosHechos)
        val saldo = maxJs(0.0, pendientes * CarteraContrato.numeroJs(c["cuotaSemanal"].takeIf { v(it) } ?: 0L))
        val gestor = trim(nombreGestor ?: "").ifEmpty { nombreGestorActivo ?: "Su gestor" }
        val vars = linkedMapOf(
            "nombre" to txt(c["nombre"]),
            "cuota" to CobroRapido.fmtJs(c["cuotaSemanal"]),
            "diaPago" to txt(c["diaPago"]),
            "saldoPend" to CobroRapido.fmtJs(saldo),
            "pagosHechos" to txt(pagosHechos),
            "numeroPagos" to txt(np),
            "gestor" to gestor
        )
        // v431: sin cuota, {cuota} es lo que el gestor escribió en la hoja;
        // sin eso, y sin cuota o número de pagos para {saldoPend}, el
        // marcador se queda y generar() avisa en vez de mandar «$0».
        val cuotaNum = CarteraContrato.numeroJs(c["cuotaSemanal"])
        if (!(cuotaNum > 0)) {
            if (montoHoja > 0) vars["cuota"] = CobroRapido.fmtJs(montoHoja) else vars.remove("cuota")
        }
        if (!(cuotaNum > 0 && CarteraContrato.numeroJs(c["numeroPagos"]) > 0)) vars.remove("saldoPend")
        return aplicarPlantilla(tpl, vars)
    }

    /**
     * v431 · _msgMontoDeHoja: la cantidad de «Cifras del mensaje» para la
     * plantilla. Con el chip en Sugerido, el pago sugerido; si no (o si está
     * vacío), el requerido. 0 si el gestor no escribió ninguna.
     */
    fun montoDeHoja(e: Estado): Double {
        fun n(id: String): Double {
            val d = CarteraContrato.numeroJs(digitos(campo(e, id)))
            return if (d.isNaN() || d == 0.0) 0.0 else d
        }
        val sug = n("ia-pago-sugerido")
        return if (e.cifra == "sugerido" && sug > 0) sug else n("ia-monto-manual")
    }

    /** v431 · _msgAvisoPlantillaSinCifra: lo que el cliente no tiene NO sale en $0. */
    fun avisoPlantillaSinCifra(falta: String): String =
        if (falta == "saldoPend")
            "Esta plantilla lleva el saldo pendiente total y este cliente no tiene cuota semanal o número de pagos para calcularlo: saldría \$0. Usa Recordatorio o «Escribir con IA»."
        else
            "Este cliente no tiene cuota semanal y la plantilla saldría con \$0. Escribe la cantidad en «Cifras del mensaje» (Pago requerido) o usa «Escribir con IA»."

    /** Math.max(0, x): NaN si x es NaN. */
    private fun maxJs(a: Double, b: Double): Double = if (b.isNaN()) Double.NaN else maxOf(a, b)

    // ══════════════════════════════════════════════════════════════════
    // LA VIDA DE LA HOJA
    // ══════════════════════════════════════════════════════════════════
    /**
     * _msgAbrirNativa (y openWaModal, que fija el cliente): lo que se
     * repone al abrir. La relación nace en «deudor» cada vez y las cifras
     * guardadas se reponen si siguen vigentes. La plantilla elegida NO se
     * repone (así estaba en JS: solo al cambiar de combinación).
     * @param clave el cliente (destino 'cliente'); null deja el de antes.
     */
    fun abrir(e: Estado, destino: String?, proposito: String?, clave: String?, cliente: Map<String, Any?>?,
              ahoraMs: Long, zona: TimeZone) {
        if (clave != null) e.clienteClave = clave
        if (!destino.isNullOrEmpty()) e.destino = destino
        if (!proposito.isNullOrEmpty()) e.proposito = proposito
        e.texto = ""; e.aviso = ""; e.debug = ""; e.generando = false
        if (e.destino == "cliente") e.relacion = "deudor"
        if (e.destino == "cliente") {
            val aviso = reponerPagos(e, cliente, ahoraMs, zona)
            if (aviso.isNotEmpty()) e.aviso = aviso
        }
    }

    /** El oyente msgCombo: lo capturado se conserva al cambiar de propósito. */
    fun cambiarCombo(e: Estado, destino: String?, proposito: String?, valores: Map<String, Any?>) {
        aplicar(e, valores)
        if (!destino.isNullOrEmpty()) e.destino = destino
        if (!proposito.isNullOrEmpty()) e.proposito = proposito
        val validos = PROPOSITOS.map { it.v }
        if (e.proposito !in validos) e.proposito = validos[0]
        e.texto = ""; e.aviso = ""; e.debug = ""
        e.plantillaSel = ""
    }

    /** Lo que decide _msgGenerar antes de ir a la red. */
    sealed class Paso {
        /** Con plantilla: el texto ya está (o el aviso de que quedó vacía). */
        object Plantilla : Paso()
        /** Una precondición no se cumple (el aviso ya está en el estado). */
        object Aviso : Paso()
        /** Hay que pedir el mensaje al servidor con este tipo de crudo. */
        data class Generar(val tipo: String) : Paso()
    }

    /** El tipo del crudo de cada combinación. */
    fun tipoCrudo(e: Estado): String? = when (combo(e)) {
        "cliente:cobrar" -> "cobranza"
        "cliente:negociar" -> "negociacion"
        "cliente:responder", "libre:responder" -> "legal"
        "libre:cobrar" -> "libre"
        "libre:negociar" -> "negociacionDirecta"
        else -> null
    }

    /**
     * _msgGenerar hasta la red: limpia lo anterior, resuelve la plantilla o
     * valida, y deja el estado en «Generando…» si hay que pedirlo.
     */
    fun generar(e: Estado, valores: Map<String, Any?>, cliente: Map<String, Any?>?, plantillas: Any?,
                nombreGestor: String?, nombreGestorActivo: String?): Paso {
        e.texto = ""; e.debug = ""
        val elegida = if (v(valores["plantilla"])) txt(valores["plantilla"]) else PLANTILLA_IA
        if (combo(e) == "cliente:cobrar" && elegida != PLANTILLA_IA) {
            aplicar(e, valores)
            val texto = textoPlantilla(elegida, cliente, plantillas, nombreGestor, nombreGestorActivo, montoDeHoja(e))
            // v431: un {marcador} de dinero que quedó es un dato que el
            // cliente no tiene. Las guardadas (pers:) se mandan tal cual.
            val falta = if (elegida.startsWith("pers:")) ""
                else if (texto.contains("{saldoPend}")) "saldoPend"
                else if (texto.contains("{cuota}")) "cuota" else ""
            e.generando = false
            if (texto.isEmpty()) e.aviso = "Esa plantilla quedó vacía. Revísala en Ajustes → Plantillas de WhatsApp."
            else if (falta.isNotEmpty()) e.aviso = avisoPlantillaSinCifra(falta)
            else { e.texto = texto; e.aviso = "" }
            return Paso.Plantilla
        }
        val tipo = tipoCrudo(e)
        if (tipo == null) {
            e.generando = false
            e.aviso = "Esa combinación todavía no tiene generador."
            return Paso.Aviso
        }
        aplicar(e, valores)
        val problema = validar(e, valores, cliente)
        if (problema.isNotEmpty()) {
            e.generando = false
            e.aviso = problema
            return Paso.Aviso
        }
        e.generando = true
        e.aviso = ""
        return Paso.Generar(tipo)
    }

    /** El oyente msgFoto: '🔄 Leyendo…' mientras se lee. */
    fun alEmpezarFoto(e: Estado) { e.fotoTexto = "🔄 Leyendo…" }

    /**
     * Leída: el texto cae en el campo de la oferta, como si se hubiera
     * tecleado. v421: ya no apaga «Incluir cifras» (aplicar no toca el
     * interruptor si el evento no lo trae).
     */
    fun alLeerFoto(e: Estado, texto: String) {
        aplicar(e, mapOf("oferta" to texto))
        e.fotoTexto = ""
    }

    /** No se pudo: el rótulo del renglón y el aviso general dicen por qué. */
    fun alFallarFoto(e: Estado, motivo: String?) {
        val m = if (!motivo.isNullOrEmpty()) motivo else null
        e.fotoTexto = "❌ " + (m ?: "No se pudo leer la imagen") + " — toca para reintentar"
        e.aviso = "❌ " + (m ?: "No se pudo leer la imagen.")
    }
}
