package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * AjustesContrato — la lista de Ajustes y sus paneles, sin JS (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * La traducción de lo que armaba www/index.html en «AJUSTES NATIVA»:
 *
 *   _ajElementos · _msgHubElementos    las dos listas (Ajustes y la
 *                                      pestaña Mensajes), con los mismos
 *                                      títulos y subtítulos vivos
 *   _ajSubZonas · _ajSubSol · _ajSubGestor · _ajSubVersion ·
 *   _ajPermisosResumen · _ajPermisosDetalle · diagnosticoHistorialIA
 *   _ajCamposZonas (+ _zonasSinRegistrar, _zonasDuplicadas,
 *   _ajCamposGrupos, _ajCamposGrupoRecibo) · _ajCamposPlantillas ·
 *   _ajCamposFirma · _ajCamposAvisos · el esquema de _ajCamposPermisos
 *   las validaciones de _ajZonaAgregar y _ajPlantillasGuardar
 *
 * Kotlin no decide aquí nada que JS no decidiera: cada texto, cada
 * pregunta de confirmación y cada campo es el mismo. Lo que cambia es de
 * DÓNDE salen los datos (PrefsNativas, FirebaseNativeBridge, MemoriaIA),
 * y eso lo pone AjustesNativos.kt.
 *
 * Una `zona` de cliente que no es texto (un número) se toma por su texto.
 * Hasta la v420 hacía lanzar a `(c.zona||'').trim()` y el panel de zonas
 * de JS no abría; en la v421 JS usa `String(c.zona||'')`, como aquí.
 *
 * Kotlin puro, sin Android: lo prueba AjustesContratoTest, que genera
 * herramientas/espejo-ajustes.mjs con las funciones REALES de index.html.
 */
object AjustesContrato {

    /**
     * El nombre de cada gestor, para «Cartera de …». Es la misma tabla que
     * NOMBRE_GESTOR de LoginSheet.kt y GESTORES de index.html; la vigila
     * herramientas/gestores-de-acuerdo.mjs.
     */
    val NOMBRE_GESTOR: Map<String, String> = mapOf(
        "angel" to "Angel Ubaldo",
        "garcia" to "García",
        "romero" to "Romero",
        "camacho" to "Carlos Camacho",
        "josue" to "Guillermo Garza",
        "angeldos" to "Angel Ubaldo",
    )

    // ── Subtítulos vivos ────────────────────────────────────────────

    fun subGestor(nombre: String?): String = if (nombre.isNullOrEmpty()) "—" else "Cartera de $nombre"

    fun subSol(encendido: Boolean): String = if (encendido)
        "Encendido: contraste al máximo para leer a plena luz."
    else "Sube el contraste al máximo para leer la pantalla al sol."

    fun subZonas(n: Int): String {
        if (n == 0) return "Sin zonas configuradas"
        return n.toString() + " zona" + (if (n != 1) "s" else "") + " activa" + (if (n != 1) "s" else "")
    }

    fun subVersion(build: String?): String {
        val t = Escrituras.recortarJs(build ?: "")
        return if (t.isNotEmpty() && t != "—") t else "Versión de desarrollo"
    }

    /** window.__PERMISOS_ESTADO: 'listo' · 'concedido' · 'negado' · 'plugin-no-cargo' · 'no-nativo' · 'error'. */
    fun permisosResumen(camara: String, ubicacion: String): String {
        val ok = camara == "concedido" && ubicacion == "concedido"
        val mal = camara == "negado" || ubicacion == "negado" ||
            camara == "plugin-no-cargo" || ubicacion == "plugin-no-cargo"
        return if (ok) "Cámara y ubicación listas"
        else if (mal) "Revisa esto — toca para ver"
        else "Toca para revisar o pedirlos"
    }

    private val TXT_PERMISO = mapOf(
        "listo" to "no pedido aún", "concedido" to "concedido", "negado" to "negado",
        "plugin-no-cargo" to "no cargó el plugin", "no-nativo" to "— (solo aplica en el APK)", "error" to "error",
    )

    fun permisosDetalle(camara: String, ubicacion: String): String =
        "Cámara: " + (TXT_PERMISO[camara] ?: camara.ifEmpty { "—" }) +
            "\nUbicación: " + (TXT_PERMISO[ubicacion] ?: ubicacion.ifEmpty { "—" })

    /** HISTORIAL_IA_MAX_DIAS de www/ia-entrada.js. */
    const val HISTORIAL_IA_MAX_DIAS = 30
    const val PREFIJO_HISTORIAL = "iaHistorial:"
    const val PREFIJO_CONTACTO = "iaContacto:"

    /** diagnosticoHistorialIA(): conversaciones, turnos (Double: puede ser NaN como en JS), contactos, kb. */
    class Memoria(val conversaciones: Int, val turnos: Double, val contactos: Int, val kb: Double)

    fun diagnosticoMemoria(memoria: Map<String, String>): Memoria {
        var conv = 0
        var turnos = 0.0
        var cont = 0
        var chars = 0L
        for ((k, raw) in memoria) {
            val esHist = k.startsWith(PREFIJO_HISTORIAL)
            val esCont = k.startsWith(PREFIJO_CONTACTO)
            if (!esHist && !esCont) continue
            chars += k.length + raw.length
            if (esCont) { cont++; continue }
            conv++
            // `(JSON.parse(raw)||[]).length`: un texto cuenta sus letras;
            // un objeto o un número dan undefined y la suma se vuelve NaN.
            val v = try { JsonPuro.leer(raw) } catch (_: IllegalArgumentException) { continue }
            turnos += when (v) {
                null, false, "" -> 0.0
                is List<*> -> v.size.toDouble()
                is String -> v.length.toDouble()
                is Number -> if (v.toDouble() == 0.0) 0.0 else Double.NaN
                else -> Double.NaN
            }
        }
        val kb = AgruparZonas.redondearJs(chars * 2 / 1024.0 * 10) / 10.0
        return Memoria(conv, turnos, cont, kb)
    }

    /** window.renderDiagnosticoHistorialIA(): la línea de la fila «Memoria de conversaciones». */
    fun subMemoria(m: Memoria): String =
        if (m.conversaciones != 0 || m.contactos != 0)
            "${m.conversaciones} conversación(es) · ${Escrituras.numeroJs(m.turnos)} mensajes · ${m.contactos} contacto(s) · " +
                "≈${Escrituras.numeroJs(m.kb)} KB de ~5,000 disponibles · se borran solos a los $HISTORIAL_IA_MAX_DIAS días"
        else "Sin conversaciones guardadas · se borran solas a los $HISTORIAL_IA_MAX_DIAS días"

    // ── Las dos listas ──────────────────────────────────────────────

    private fun seccion(t: String): Map<String, Any?> = linkedMapOf("tipo" to "seccion", "titulo" to t)

    private fun fila(vararg o: Pair<String, Any?>): Map<String, Any?> {
        val m = linkedMapOf<String, Any?>("tipo" to "fila", "navega" to true, "tocable" to true)
        for ((k, v) in o) m[k] = v
        return m
    }

    const val CONFIRMAR_MEMORIA = "¿Borrar TODAS las conversaciones guardadas en este teléfono?\n\nSolo se borra el contexto que usa la IA. Los mensajes ya enviados por WhatsApp y los datos de tus clientes no se tocan."
    const val CONFIRMAR_GESTOR = "¿Cambiar de gestor?\n\nSe cierra la sesión actual y se limpia el historial de conversaciones y el avance de envío de esta cartera. Los clientes no se tocan."

    /** _ajElementos(). */
    fun elementosAjustes(
        subZonas: String, subPermisos: String, modoSol: Boolean,
        subMemoria: String, subGestor: String, subVersion: String,
    ): List<Map<String, Any?>> = listOf(
        seccion("Cartera"),
        fila("clave" to "zonas", "icono" to "zonas", "titulo" to "Gestionar zonas", "sub" to subZonas),
        seccion("Este teléfono"),
        fila("clave" to "avisos", "icono" to "avisos", "titulo" to "Avisos",
            "sub" to "Elige qué recordatorios quieres recibir"),
        fila("clave" to "permisos", "icono" to "permisos", "titulo" to "Permisos de cámara y ubicación",
            "sub" to subPermisos),
        fila("clave" to "sol", "icono" to "avisos", "titulo" to "Modo Sol",
            "sub" to subSol(modoSol), "navega" to false, "tocable" to false,
            "boton" to linkedMapOf("texto" to (if (modoSol) "Apagar" else "Encender"), "clave" to "solCambiar")),
        fila("clave" to "memoria", "icono" to "memoria", "titulo" to "Memoria de conversaciones",
            "sub" to subMemoria, "navega" to false, "tocable" to false,
            "boton" to linkedMapOf("texto" to "Vaciar", "clave" to "memoriaVaciar", "confirmar" to CONFIRMAR_MEMORIA)),
        seccion("Tu cuenta"),
        fila("clave" to "cuenta", "icono" to "cuenta", "titulo" to "Mi cuenta", "sub" to "Cambia tu propia contraseña"),
        fila("clave" to "gestor", "icono" to "gestor", "titulo" to "Cambiar de gestor", "sub" to subGestor,
            "confirmar" to CONFIRMAR_GESTOR),
        fila("clave" to "version", "icono" to "version", "titulo" to "Versión instalada",
            "sub" to subVersion, "navega" to false, "tocable" to false),
    )

    /** _msgHubElementos(): la pestaña Mensajes. */
    fun elementosMensajes(subEnvio: String): List<Map<String, Any?>> = listOf(
        seccion("La jornada"),
        fila("clave" to "envio", "icono" to "envio", "titulo" to "Centro de envío de WhatsApp", "sub" to subEnvio),
        seccion("Uno a uno"),
        fila("clave" to "directos", "icono" to "directo", "titulo" to "Mensaje a un número libre",
            "sub" to "Para alguien que no está en tu cartera"),
        fila("clave" to "responder", "icono" to "responder", "titulo" to "Asistente de respuesta",
            "sub" to "Responde al cliente con respaldo legal"),
        seccion("Cómo se escriben"),
        fila("clave" to "plantillas", "icono" to "plantillas", "titulo" to "Plantillas de WhatsApp",
            "sub" to "Bienvenida, recordatorio, vencido, gracias"),
        fila("clave" to "firma", "icono" to "firma", "titulo" to "Firma y contacto",
            "sub" to "Nombre y teléfonos que agrega la IA"),
    )

    // ── Paneles ─────────────────────────────────────────────────────

    private val TITULOS = mapOf(
        "zonas" to "Gestionar zonas", "plantillas" to "Plantillas de WhatsApp",
        "firma" to "Firma y contacto", "avisos" to "Avisos", "permisos" to "Permisos",
        "cuenta" to "Mi cuenta", "envio" to "Centro de envío",
    )

    fun titulo(panel: String): String = TITULOS[panel] ?: "Ajustes"

    val VARIABLES: List<Pair<String, String>> = listOf(
        "nombre" to "Nombre", "cuota" to "Cuota", "diaPago" to "Día de pago",
        "saldoPend" to "Saldo pendiente", "pagosHechos" to "Pagos hechos",
        "numeroPagos" to "Total de pagos", "gestor" to "Gestor",
    )

    val PLANTILLAS: List<Pair<String, String>> = listOf(
        "bienvenida" to "Bienvenida / Convenio nuevo",
        "recordatorio" to "Recordatorio de pago",
        "vencido" to "Pago vencido / Cobranza",
        "gracias" to "Pago recibido — Gracias",
    )

    /** DEFAULT_PLANTILLAS de index.html. */
    val DEFAULT_PLANTILLAS: Map<String, String> = mapOf(
        "bienvenida" to "Hola {nombre}, le informamos que su convenio de pago ha sido registrado correctamente.\n\nCuota semanal: {cuota}\nDía de pago: {diaPago}\n\n{gestor} | Gestor de cobranza",
        "recordatorio" to "⚠️ Le recuerdo que el pago convenido de su cuenta corresponde el día de hoy.\n\nMonto a pagar: {cuota}\n\nNecesito su confirmación inmediata para concluir la gestión y evitar incumplimiento del acuerdo establecido.\n\n{gestor} | Gestor de cobranza",
        "vencido" to "⚠️ Le recuerdo que el pago convenido de su cuenta corresponde el día de hoy.\n\nMonto a pagar: {cuota}\nSaldo pendiente total: {saldoPend}\n\nNecesito su confirmación inmediata para concluir la gestión y evitar incumplimiento del acuerdo establecido.\n\n{gestor} | Gestor de cobranza",
        "gracias" to "✅ Hemos recibido su pago de {cuota}. ¡Gracias por cumplir con su compromiso!\n\nLlevamos {pagosHechos} de {numeroPagos} pagos registrados.\n\n{gestor} | Gestor de cobranza",
    )

    private fun nota(t: String): Map<String, Any?> = linkedMapOf("tipo" to "nota", "texto" to t)

    private fun boton(clave: String, texto: String, estilo: String, confirmar: String? = null): Map<String, Any?> {
        val m = linkedMapOf<String, Any?>("tipo" to "boton", "clave" to clave, "estilo" to estilo, "texto" to texto)
        if (confirmar != null) m["confirmar"] = confirmar
        return m
    }

    /** `v && v[clave] != null ? v[clave] : otro`. */
    private fun deV(v: Map<String, Any?>?, clave: String, otro: Any?): Any? =
        if (v != null && v[clave] != null) v[clave] else otro

    /**
     * ZONAS de index.html: `Object.values(zonas).filter(Boolean).sort()`.
     * El valor del nodo tal cual lo da Firebase (mapa, lista o nada).
     */
    fun zonasDelNodo(valor: Any?): List<Any?> {
        val valores: List<Any?> = when (valor) {
            is Map<*, *> -> {
                val claves = valor.keys.map { it.toString() }.sortedWith { a, b -> CarteraContrato.compararClavesFirebase(a, b) }
                CarteraContrato.ordenDeObjetoJs(claves).map { valor[it] }
            }
            is List<*> -> valor.toList()
            else -> emptyList()
        }
        // sort() sin comparador: por el texto, unidad por unidad (estable).
        return valores.filter { HoyContrato.verdadero(it) }.sortedWith { a, b -> Escrituras.textoJs(a).compareTo(Escrituras.textoJs(b)) }
    }

    /** _zonasSinRegistrar(): las que ya usan los clientes y no están en el catálogo. */
    fun zonasSinRegistrar(cartera: List<AgruparZonas.Cli>, zonas: List<Any?>): List<String> {
        val usadas = LinkedHashSet<String>()
        for (c in cartera) {
            val z0 = c.v["zona"]
            val z = if (HoyContrato.verdadero(z0)) Escrituras.recortarJs(Escrituras.textoJs(z0)) else ""
            if (z.isNotEmpty()) usadas.add(z)
        }
        for (z in zonas) if (z is String) usadas.remove(z)
        return usadas.sortedWith { a, b -> HoyContrato.compararEs(a, b) }
    }

    /** _zonasDuplicadas(): los nombres que aparecen más de una vez en el catálogo. */
    fun zonasDuplicadas(zonas: List<Any?>): List<Any?> {
        val vistas = LinkedHashMap<Any?, Int>()
        for (z in zonas) {
            val k: Any? = if (z is Number) z.toDouble() else z
            vistas[k] = (vistas[k] ?: 0) + 1
        }
        return vistas.filter { it.value > 1 }.keys.toList()
    }

    /** Lo de agrupar que el panel necesita: la propuesta calculada (o null) y lo recordado. */
    class Grupos(
        val propuesta: AgruparZonas.Propuesta?,
        val plan: AgruparZonas.Plan?,
        val cartera: Int,
        val excluidas: List<Any?>,
        val recibo: Any?,
    )

    /** Las claves de PrefsNativas donde zonas-grupos.js guarda lo recordado. */
    const val CLAVE_EXCLUIDAS = "convau_grupos_excluidas_v1"
    const val CLAVE_RECIBO = "convau_grupos_recibo_v1"

    /** _grpLeerExcluidas(): un arreglo, o [] si no hay o está roto. */
    fun excluidasDe(texto: String?): List<Any?> {
        if (texto.isNullOrEmpty()) return emptyList()
        return (JsonPuro.leerONulo(texto) as? List<*>)?.toList() ?: emptyList()
    }

    /** _grpLeerRecibo(): lo que haya, o null. */
    fun reciboDe(texto: String?): Any? = if (texto.isNullOrEmpty()) null else JsonPuro.leerONulo(texto)

    /** La propuesta ya calculada (_grpPropuesta): sobrevive hasta Aplicar, Cancelar o recalcular. */
    class Calculada(val propuesta: AgruparZonas.Propuesta, val plan: AgruparZonas.Plan, val cartera: Int)

    /** _grpCalcular(): propone y arma el plan con las exclusiones puestas. No escribe nada. */
    fun calcularGrupos(cartera: List<AgruparZonas.Cli>, excluidas: List<Any?>): Calculada {
        val p = AgruparZonas.proponerGrupos(cartera, excluidas)
        return Calculada(p, AgruparZonas.planDeAgrupar(cartera, p.grupos), cartera.size)
    }

    /** _grpEstado(): la propuesta (si hay) más lo recordado de ahora. */
    fun grupos(calculada: Calculada?, excluidas: List<Any?>, recibo: Any?): Grupos =
        Grupos(calculada?.propuesta, calculada?.plan, calculada?.cartera ?: 0, excluidas, recibo)

    /** Lo que hace _grpExcluir(zona) con la lista: si se guarda y si se recalcula. */
    class Exclusion(val lista: List<Any?>, val guardar: Boolean, val recalcular: Boolean)

    /**
     * _grpExcluir(zona): `String(zona||'').trim()`; vacía no hace nada; si
     * no estaba se agrega y se guarda; en los dos casos se recalcula.
     */
    fun conExcluida(excluidas: List<Any?>, zona: Any?): Exclusion {
        val z = if (HoyContrato.verdadero(zona)) Escrituras.recortarJs(Escrituras.textoJs(zona)) else ""
        if (z.isEmpty()) return Exclusion(excluidas, guardar = false, recalcular = false)
        if (excluidas.any { it == z }) return Exclusion(excluidas, guardar = false, recalcular = true)
        return Exclusion(excluidas + z, guardar = true, recalcular = true)
    }

    fun avisoZonaAgregada(nombre: String): String = "Zona \"$nombre\" agregada."

    const val PLANTILLAS_GUARDADAS = "Mensajes guardados."

    /** La franja de _ajGrupoCalcular: «N zonas quedarían en M. Revísalo antes de aplicar.». */
    fun avisoCalculo(p: AgruparZonas.Propuesta): String =
        "${p.zonasAntes} zonas quedarían en ${p.zonasDespues}. Revísalo antes de aplicar."

    /** _ajCamposZonas(v). */
    fun camposZonas(zonas: List<Any?>, cartera: List<AgruparZonas.Cli>, grupos: Grupos, v: Map<String, Any?>?): List<Map<String, Any?>> {
        val faltan = zonasSinRegistrar(cartera, zonas)
        val repes = zonasDuplicadas(zonas)
        val extra = ArrayList<Map<String, Any?>>()
        if (repes.isNotEmpty()) {
            extra.add(nota("Hay " + repes.size + " zona(s) repetidas en el catálogo. No rompen nada " +
                "—los clientes guardan el NOMBRE, no la entrada— pero ensucian el " +
                "desplegable al editar."))
            extra.add(boton("zonasDeduplicar", "Quitar las " + repes.size + " repetidas", "secundario",
                "¿Dejar una sola de cada zona repetida? Ningún cliente cambia."))
        }
        if (faltan.isNotEmpty()) {
            extra.add(nota("Tus clientes ya usan " + faltan.size + " zona(s) que no están en esta lista: " +
                faltan.take(6).joinToString(", ") + (if (faltan.size > 6) "…" else "") +
                ". Mientras no estén aquí, no se pueden elegir al editar un cliente."))
            extra.add(boton("zonasRecuperar", "Agregar las " + faltan.size + " que ya usan tus clientes", "primario",
                "¿Agregar " + faltan.size + " zona(s) al catálogo? No cambia ningún cliente: solo las hace elegibles."))
        }
        val out = ArrayList<Map<String, Any?>>()
        out.add(nota("Define las zonas disponibles al registrar o editar clientes. Borrar una zona no borra clientes: los que ya la tenían la conservan."))
        out.addAll(extra)
        out.addAll(camposGrupos(cartera, grupos))
        out.add(linkedMapOf("tipo" to "texto", "clave" to "nuevaZona", "etiqueta" to "Nueva zona",
            "valor" to CarteraContrato.oJs(v?.get("nuevaZona"), ""),
            "pista" to "Ej: Zona Norte, Colonia Centro…"))
        out.add(linkedMapOf("tipo" to "boton", "clave" to "zonaAgregar", "texto" to "Agregar zona", "estilo" to "primario"))
        out.add(linkedMapOf("tipo" to "chips", "clave" to "zonas", "etiqueta" to "Zonas activas", "borrable" to true,
            "claveBorrar" to "zonaBorrar",
            "confirmar" to "¿Eliminar la zona \"{v}\"? Los clientes asignados a ella conservarán su zona guardada.",
            "vacio" to "Aún no hay zonas. Escribe un nombre arriba y toca Agregar.",
            "opciones" to zonas.map { linkedMapOf("v" to it, "l" to it) }))
        return out
    }

    /** _ajCamposGrupos(). */
    fun camposGrupos(cartera: List<AgruparZonas.Cli>, st: Grupos): List<Map<String, Any?>> {
        val campos = ArrayList<Map<String, Any?>>()
        val p = st.propuesta
        val reciboVale = HoyContrato.verdadero(st.recibo)

        if (p == null) {
            var conPunto = 0
            for (c in cartera) {
                val la = c.v["domLat"]
                val ln = c.v["domLng"]
                if (la != null && ln != null && !(esCero(la) && esCero(ln))) conPunto++
            }
            if (conPunto >= 10) {
                campos.add(nota("El respaldo del banco trae la colonia tal como se dio de alta el crédito, y salen muchas zonas de pocos clientes. " +
                    conPunto + " de tus clientes traen coordenada medida: con ellas se pueden juntar las colonias vecinas en zonas de trabajo."))
                campos.add(boton("grpCalcular", "Proponer agrupamiento por cercanía", "secundario"))
            }
            if (reciboVale) campos.addAll(camposGrupoRecibo(st.recibo))
            return campos
        }

        val cambios = st.plan?.cambios ?: emptyList()
        campos.add(nota("Propuesta calculada sobre " + st.cartera + " cliente(s). Todavía no se ha escrito nada."))
        campos.add(linkedMapOf("tipo" to "dato", "etiqueta" to "Zonas ahora", "valor" to p.zonasAntes.toString()))
        campos.add(linkedMapOf("tipo" to "dato", "etiqueta" to "Zonas después", "valor" to p.zonasDespues.toString()))
        campos.add(linkedMapOf("tipo" to "dato", "etiqueta" to "Clientes que cambian de zona", "valor" to cambios.size.toString()))

        val absorbidas = ArrayList<String>()
        for (g in p.grupos) {
            if (g.absorbe.isEmpty()) continue
            campos.add(nota(g.nombre + " — " + g.n + " cliente(s), " + g.radio + " m de radio. " +
                "Se le juntan: " + g.absorbe.joinToString(", ") + "."))
            absorbidas.addAll(g.absorbe)
        }
        if (absorbidas.isNotEmpty()) {
            campos.add(linkedMapOf("tipo" to "chips", "clave" to "grpAbsorbidas", "borrable" to true, "claveBorrar" to "grpSacar",
                "etiqueta" to "Toca la ✕ de la que no encaje: se queda sola y se recalcula el resto",
                "opciones" to absorbidas.map { linkedMapOf("v" to it, "l" to it) }))
        }

        val solas = p.grupos.filter { it.absorbe.isEmpty() }.map { it.nombre }
        if (solas.isNotEmpty()) campos.add(nota("Se quedan solas: " + solas.joinToString(", ") + "."))
        if (p.sinCoordenada.isNotEmpty()) {
            campos.add(nota("Sin ninguna coordenada, así que no se pueden ubicar: " +
                p.sinCoordenada.joinToString(", ") { it.zona + " (" + it.n + ")" } +
                ". Se quedan como están — no se inventa dónde caen."))
        }
        if (st.excluidas.isNotEmpty()) {
            campos.add(nota("Sacaste " + st.excluidas.size + " colonia(s) a mano: " +
                st.excluidas.joinToString(", ") { if (it == null) "" else Escrituras.textoJs(it) } +
                ". Se quedan solas y no reciben a nadie, también en las próximas propuestas."))
            campos.add(boton("grpOlvidar", "Olvidar mis exclusiones y recalcular", "secundario"))
        }

        if (cambios.isNotEmpty()) {
            campos.add(boton("grpAplicar", "Aplicar: mover " + cambios.size + " cliente(s)", "primario",
                "¿Cambiar de zona a " + cambios.size + " cliente(s)? Solo se toca el campo de zona — " +
                    "nombre, teléfono, domicilio, notas, pagos y convenios NO se tocan. " +
                    "El catálogo se ajusta a las " + p.zonasDespues + " zonas resultantes. Se puede deshacer."))
        } else {
            campos.add(nota("No hay nada que mover: cada colonia ya está en su sitio."))
        }
        campos.add(linkedMapOf("tipo" to "boton", "clave" to "grpCerrar", "texto" to "Cancelar", "estilo" to "secundario"))
        if (reciboVale) campos.addAll(camposGrupoRecibo(st.recibo))
        return campos
    }

    /** `x === 0`: solo el número cero. */
    private fun esCero(x: Any?): Boolean = x is Number && x.toDouble() == 0.0

    /** Cuántos cambios trae el recibo: `(recibo.cambios || []).length`. */
    fun cambiosDelRecibo(recibo: Any?): Int = ((recibo as? Map<*, *>)?.get("cambios") as? List<*>)?.size ?: 0

    /** _ajCamposGrupoRecibo(recibo). */
    fun camposGrupoRecibo(recibo: Any?): List<Map<String, Any?>> {
        val n = cambiosDelRecibo(recibo)
        val aMedias = HoyContrato.verdadero((recibo as? Map<*, *>)?.get("aMedias"))
        return listOf(
            nota("Último reagrupamiento: " + n + " cliente(s) movido(s)" + (if (aMedias) " — quedó a medias." else ".")),
            boton("grpDeshacer", "Deshacer el reagrupamiento ($n)", "peligro",
                "¿Devolver a esos $n cliente(s) a la colonia que traían? Esto SÍ escribe a Firebase."),
        )
    }

    /** getPlantillasActivas(): lo guardado en plantillasMensajes, o el texto de fábrica. */
    fun plantillasActivas(nodo: Any?): Map<String, Any?> {
        val m = nodo as? Map<*, *>
        val out = LinkedHashMap<String, Any?>()
        for ((k, _) in PLANTILLAS) out[k] = CarteraContrato.oJs(m?.get(k), DEFAULT_PLANTILLAS[k])
        return out
    }

    const val CONFIRMAR_RESTAURAR = "¿Restaurar este mensaje a su versión original? Se pierde tu texto personalizado (hasta que guardes de nuevo)."

    /** _ajCamposPlantillas(v). */
    fun camposPlantillas(nodo: Any?, v: Map<String, Any?>?): List<Map<String, Any?>> {
        val tpls = plantillasActivas(nodo)
        val campos = ArrayList<Map<String, Any?>>()
        campos.add(nota("Personaliza el texto de cada mensaje automático. Coloca el cursor donde quieras y toca un botón para insertar ese dato del cliente."))
        for ((clave, etiqueta) in PLANTILLAS) {
            campos.add(linkedMapOf("tipo" to "texto", "clave" to clave, "etiqueta" to etiqueta, "lineas" to 5L,
                "valor" to deV(v, clave, tpls[clave]),
                "variables" to VARIABLES.map { linkedMapOf("v" to it.first, "l" to it.second) },
                "accion" to linkedMapOf("clave" to "plantillaRestaurar", "texto" to "Restaurar", "confirmar" to CONFIRMAR_RESTAURAR)))
        }
        campos.add(linkedMapOf("tipo" to "boton", "clave" to "plantillasGuardar", "texto" to "Guardar cambios", "estilo" to "primario"))
        return campos
    }

    /** _ajPlantillasGuardar(v) antes de escribir: lo que se guarda, o el aviso de cuál quedó vacío. */
    class Guardado(val nuevas: Map<String, String>?, val aviso: String?)

    fun plantillasAGuardar(v: Map<String, Any?>?): Guardado {
        val nuevas = LinkedHashMap<String, String>()
        for ((clave, etiqueta) in PLANTILLAS) {
            val txt = if (v != null && v[clave] != null) Escrituras.textoJs(v[clave]) else ""
            if (Escrituras.recortarJs(txt).isEmpty()) {
                return Guardado(null, "Ningún mensaje puede quedar vacío: revisa \"$etiqueta\".")
            }
            nuevas[clave] = txt
        }
        return Guardado(nuevas, null)
    }

    /** _ajCamposFirma(v), con lo guardado en este teléfono (PrefsNativas). */
    fun camposFirma(guardado: (String) -> String?, v: Map<String, Any?>?): List<Map<String, Any?>> {
        fun leer(clave: String): Any? = deV(v, clave, CarteraContrato.oJs(guardado(clave), ""))
        return listOf(
            nota("El nombre del gestor se usa para presentarte al inicio de los mensajes generados con IA. Los teléfonos se agregan en una línea debajo de la firma \"Controla Mx | Gestor asignado\". Todo se guarda solo en este teléfono."),
            linkedMapOf("tipo" to "texto", "clave" to "nombreGestor", "etiqueta" to "Nombre del gestor",
                "valor" to leer("nombreGestor"), "pista" to "Ej: Ángel Ubaldo"),
            linkedMapOf("tipo" to "texto", "clave" to "telControlaMx", "etiqueta" to "Teléfono Controla Mx", "teclado" to "tel",
                "valor" to leer("telControlaMx"), "pista" to "Ej: 8342118881"),
            linkedMapOf("tipo" to "texto", "clave" to "telGestor", "etiqueta" to "Teléfono del gestor", "teclado" to "tel",
                "valor" to leer("telGestor"), "pista" to "Ej: 8343003381"),
            linkedMapOf("tipo" to "boton", "clave" to "firmaGuardar", "texto" to "Guardar", "estilo" to "primario"),
        )
    }

    /** `((v && v.x) || '').trim()` de _ajFirmaGuardar y _ajZonaAgregar. */
    fun recortado(v: Map<String, Any?>?, clave: String): String {
        val x = v?.get(clave)
        return if (HoyContrato.verdadero(x)) Escrituras.recortarJs(Escrituras.textoJs(x)) else ""
    }

    /** _ajZonaAgregar antes de escribir: el nombre, o el aviso. */
    fun validarZonaNueva(v: Map<String, Any?>?, zonas: List<Any?>): Pair<String?, String?> {
        val nombre = recortado(v, "nuevaZona")
        if (nombre.isEmpty()) return null to "Escribe un nombre de zona."
        val bajas = zonas.map { Escrituras.textoJs(it).lowercase() }
        if (bajas.contains(nombre.lowercase())) return null to "Esa zona ya existe."
        return nombre to null
    }

    /** _ajCamposAvisos(): `disponible` = el teléfono puede programar avisos. */
    fun camposAvisos(disponible: Boolean, activo: (String) -> Boolean): List<Map<String, Any?>> {
        val campos = ArrayList<Map<String, Any?>>()
        campos.add(nota("Los avisos salen de tu propio teléfono, no de un servidor: se recalculan cada vez que abres la app. Vienen apagados; enciende solo los que te sirvan. La primera vez que enciendas uno, Android te va a pedir permiso."))
        campos.add(linkedMapOf("tipo" to "switch", "clave" to "aviso:manana", "etiqueta" to "Resumen de mañana", "activo" to disponible,
            "valor" to (disponible && activo("manana")),
            "ayuda" to "A las 8:00 a.m., cuántos cobros tienes programados y cuántos vencidos llevas en cartera."))
        campos.add(linkedMapOf("tipo" to "switch", "clave" to "aviso:noche", "etiqueta" to "Pendientes sin visitar", "activo" to disponible,
            "valor" to (disponible && activo("noche")),
            "ayuda" to "A las 8:00 p.m., si aún quedan clientes de hoy sin marcar como visitados. Nunca fuera del horario permitido de contacto."))
        campos.add(linkedMapOf("tipo" to "switch", "clave" to "aviso:compromisos", "etiqueta" to "Compromisos y notas", "activo" to disponible,
            "valor" to (disponible && activo("compromisos")),
            "ayuda" to "El día y la hora que un cliente quedó en pagar, o la fecha de una nota tuya. Sin hora, a las 8:00 a.m."))
        if (!disponible) campos.add(nota("Los avisos solo funcionan dentro de la app instalada (APK), no en el navegador."))
        return campos
    }

    /**
     * _ajCamposCuenta(v). `correo` es el de la sesión (LoginNativo.correoDeLaSesion;
     * en JS, auth.currentUser.email); null = «—».
     */
    fun camposCuenta(correo: String?, v: Map<String, Any?>?): List<Map<String, Any?>> {
        fun leer(c: String): Any? = deV(v, c, "")
        return listOf(
            nota("Cambia tu propia contraseña sin pedírsela a nadie. Se te pide la actual por seguridad: si alguien toma tu teléfono desbloqueado, no puede cambiarla sin conocerla."),
            linkedMapOf("tipo" to "dato", "etiqueta" to "Sesión iniciada como", "valor" to (if (correo.isNullOrEmpty()) "—" else correo)),
            linkedMapOf("tipo" to "texto", "clave" to "pwdActual", "etiqueta" to "Contraseña actual", "teclado" to "clave",
                "valor" to leer("pwdActual"), "pista" to "La que usas hoy"),
            linkedMapOf("tipo" to "texto", "clave" to "pwdNueva", "etiqueta" to "Contraseña nueva", "teclado" to "clave",
                "valor" to leer("pwdNueva"), "pista" to "Mínimo 6 caracteres"),
            linkedMapOf("tipo" to "texto", "clave" to "pwdRepetir", "etiqueta" to "Repite la contraseña nueva", "teclado" to "clave",
                "valor" to leer("pwdRepetir"), "pista" to "Otra vez, para confirmar"),
            linkedMapOf("tipo" to "boton", "clave" to "pwdCambiar", "texto" to "Cambiar contraseña", "estilo" to "primario"),
        )
    }

    /** Los textos de cada sección del diagnóstico. Los que solo sabe JS vienen de JS o dicen que no aplican. */
    class Diagnostico(
        val detallePermisos: String,
        val puente: String,
        val firebase: String,
        val avisos: String,
        val login: String,
        val traza: String,
    )

    /** El esquema de _ajCamposPermisos, con los textos ya resueltos. */
    fun camposPermisos(d: Diagnostico): List<Map<String, Any?>> {
        val campos = ArrayList<Map<String, Any?>>()
        campos.add(nota("Cámara: para la foto de persona y de domicilio del cliente. Ubicación: para marcar el pin y armar la ruta del día."))
        campos.add(linkedMapOf("tipo" to "mono", "texto" to d.detallePermisos))
        if (d.puente.isNotEmpty()) campos.add(linkedMapOf("tipo" to "mono", "texto" to d.puente))
        campos.add(nota("Firebase nativo — primer tramo de la migración fuera del WebView. Aquí solo se compara: si \"Clientes leídos\" no coincide con el número real de tu cartera, compárte el diagnóstico."))
        campos.add(linkedMapOf("tipo" to "mono", "texto" to d.firebase))
        campos.add(nota("Avisos del día — quién programa ahora el aviso de las 8:00 y el de las 20:00. Kotlin los toma cuando ya leyó tu cartera; mientras no, siguen en JS como siempre."))
        campos.add(linkedMapOf("tipo" to "mono", "texto" to d.avisos))
        campos.add(nota("Arranque del login — deja registrado por dónde pasó la app al abrir. Si te vuelve a salir el login viejo antes que el boleto nativo, comparte el diagnóstico justo después."))
        campos.add(linkedMapOf("tipo" to "mono", "texto" to d.login))
        campos.add(nota("Traza nativa — lo que anotaron los plugins de Kotlin en esta sesión: errores que se tragó un catch, botones que emitieron sin que nadie escuchara, transacciones que no se pudieron vaciar. Se borra al cerrar la app."))
        campos.add(linkedMapOf("tipo" to "mono", "texto" to d.traza))
        campos.add(linkedMapOf("tipo" to "boton", "clave" to "permisosPedir", "texto" to "Solicitar permisos", "estilo" to "primario"))
        campos.add(linkedMapOf("tipo" to "boton", "clave" to "permisosCopiar", "texto" to "Compartir diagnóstico completo", "estilo" to "secundario"))
        return campos
    }

    /** El mensaje de _ajPermisosPedir después de pedir. "" = nada que decir (como JS). */
    fun avisoTrasPedirPermisos(camara: String, ubicacion: String): Pair<String, String> = when {
        camara == "negado" || ubicacion == "negado" ->
            "Android negó algún permiso. Ve a Ajustes del sistema → Apps → Convenios → Permisos y actívalo ahí a mano." to "error"
        camara == "plugin-no-cargo" || ubicacion == "plugin-no-cargo" ->
            "El plugin nativo no quedó registrado. Comparte el diagnóstico para revisarlo." to "error"
        camara == "concedido" && ubicacion == "concedido" -> "Cámara y ubicación listas." to "ok"
        else -> "" to ""
    }
}
