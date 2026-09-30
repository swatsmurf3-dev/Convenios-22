package mx.controla.convau

import java.text.Normalizer
import java.util.GregorianCalendar
import java.util.Locale
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * FormularioCliente — nuevo y editar cliente, calculados en Kotlin (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Port de lo que hace JS hoy cuando el gestor toca «Guardar» en la hoja
 * nativa de Nuevo o de Editar cliente (www/index.html):
 *
 *   NUEVO   la hoja (NuevoClienteSheet) llena los campos f-* del HTML y
 *           llama a guardarCliente() 🔒: validación, «ya existe ese
 *           número», posibles duplicados (buscarDuplicados/nombreSimilar),
 *           push(clientes) y luego fotosGuardarPara + update de banderas.
 *   EDITAR  la hoja (EditarClienteSheet) emite guardarEdicionCliente; JS
 *           llena e-* y llama a guardarEdicion(): validación, la regla de
 *           «Cambio de domicilio» (noContactable/zonaOriginal), fotos y
 *           update(clientes/{k}).
 *
 * Y lo que ve el gestor mientras llena: el resumen en vivo
 * (actualizarResumenNuevo) y las fotos (fotos-cliente.js: tamaños,
 * calidad, límite de 400 KB y sus textos).
 *
 * LA ENTRADA son los textos EXACTOS que la hoja le pasaba a JS (Campos).
 * Lo que el DOM les hacía en el camino también está aquí, porque cambia
 * lo que se guarda:
 *   · <input type="text"|"tel"> quita los saltos de línea (\r \n);
 *   · <input type="date"> deja '' si no es una fecha AAAA-MM-DD válida;
 *   · <select> devuelve el valor tal cual (setSelect crea la opción);
 *   · <input type="hidden"> no toca nada;
 *   · y g() hace trim() con el espacio de JS, que no es el de Kotlin.
 *
 * LO QUE SE GUARDA, CAMPO POR CAMPO, COMO JS:
 *   deudaTotal = ruta ? 0 : parseFloat · pagoInicial = ruta ? 0 : parseFloat||0
 *   numeroPagos = ruta ? 1 : parseInt · cuotaSemanal = ruta ? 0 : parseFloat
 *   (al editar, los tres montos sin separadores de miles, «$» ni espacios)
 *   fechaInicio (nuevo) = la del campo o la de HOY en el reloj del teléfono
 *   domLat/domLng = parseFloat del campo oculto, o null (NUNCA 0.0)
 *   tipo = el del select ('convenio' o 'ruta' desde la hoja nativa)
 *   pagosRealizados 0, historialPagos [] y creadoEn (ISO en UTC) al crear.
 *   Al editar se escribe SOLO lo del formulario (update): historialPagos,
 *   pagosRealizados, numCliente, creadoEn y la capa del banco quedan.
 *
 * FALLOS DE JS QUE SE REPRODUCÍAN TAL CUAL: corregidos en la v421, igual
 * en JS y aquí.
 *  · Sin fecha, el alta tomaba la de HOY EN UTC (después de las 18:00 en
 *    Victoria el convenio empezaba mañana): ahora hoy LOCAL, a mano.
 *  · Una deuda guardada como texto "5,000" se volvía 5 al editar: ahora
 *    se quitan separadores de miles, «$» y espacios (montoDelCampo).
 *  · Un cliente sin nombre salía como «posible duplicado» de cualquier
 *    alta (''.includes): un nombre vacío ya no se parece a nadie.
 *  · El día de pago que no estaba tal cual en la lista («Miercoles»,
 *    «lunes») se volvía «Lunes» al editar: ahora se normaliza y, si de
 *    verdad no casa, se conserva (diaParaEditar). Esto era solo del
 *    Spinner de las hojas nativas.
 *
 * Los que Kotlin ya no reproducía desde la v419 también se corrigieron en
 * JS en la v421: un teléfono o un nombre que no son texto hacían LANZAR a
 * buscarDuplicados (el alta no se guardaba nunca), y guardar una edición
 * con las fotos todavía sin cargar las BORRABA (fotos-cliente.js).
 *
 * Kotlin puro, sin Android ni org.json: lo prueban FormularioClienteTest
 * y herramientas/espejo-formularios.mjs, que corre las funciones REALES de
 * index.html y fotos-cliente.js con un DOM y un Firebase de mentira.
 */
object FormularioCliente {

    // ── Los textos, letra por letra de index.html ───────────────────
    const val FALTAN_CAMPOS = "⚠️ Completa todos los campos obligatorios."
    const val NUMERO_REPETIDO = "⚠️ Ya existe un cliente con ese número."
    const val ERROR_CONEXION = "❌ Error. Verifica tu conexión."
    const val ERROR_EDICION = "❌ Error al guardar."
    const val EDICION_OK = "✅ Cliente actualizado correctamente."
    const val GUARDANDO = "Guardando…"
    const val CLIENTE_GUARDADO = "¡Cliente guardado!"
    const val CAMBIOS_GUARDADOS = "¡Cambios guardados!"
    const val BADGE_ERROR_NUEVO = "Error al guardar"
    const val BADGE_ERROR_EDICION = "Error"
    const val ZONA_NC = "Cambio de domicilio"

    /** `` `✅ "${nombre}" registrado correctamente.` `` */
    fun registrado(nombre: String): String = "✅ \"" + nombre + "\" registrado correctamente."

    /**
     * Lo que manda la hoja, con los nombres de escribirCamposYGuardar
     * (nuevo) y de guardarEdicionCliente (editar). num no se usa al editar.
     */
    data class Campos(
        val num: String = "",
        val nombre: String = "",
        val telefono: String = "",
        val tipo: String = "",
        val deuda: String = "",
        val inicial: String = "",
        val npagos: String = "",
        val cuota: String = "",
        val fecha: String = "",
        val diaPago: String = "",
        val zona: String = "",
        val notas: String = "",
        val domicilio: String = "",
        val domLat: String = "",
        val domLng: String = "",
    )

    sealed class Paso {
        /** form-msg / edit-msg con ⚠️: no se escribe nada. */
        data class Aviso(val texto: String) : Paso()

        /** mostrarAlertaDuplicado: la lista del diálogo ({nombre, telefono, zona, numCliente}). */
        data class Duplicados(val lista: List<Map<String, String>>) : Paso()

        /** Firebase rechazaría el valor (NaN o Infinity) antes de tocar la red: el catch de JS. */
        data class Rechazada(val motivo: String, val texto: String, val badge: String) : Paso()

        /**
         * Se escribe `valor`: push a clientes (nuevo) o update de
         * clientes/{k} (editar). `zonaNueva` != null: antes se agrega al
         * catálogo (push a zonas). `exito` es el texto del formulario y
         * `badge` el de syncBadge al confirmar.
         */
        data class Escribir(val valor: Map<String, Any?>, val zonaNueva: String?, val exito: String, val badge: String) : Paso()
    }

    // ═══ NUEVO — guardarCliente(forzar) ═══════════════════════════════

    /**
     * `cartera`: los clientes crudos (clave, mapa de Firebase) en el orden
     * de Firebase. `zonas`: el valor crudo del nodo /zonas. `forzar`: el
     * gestor ya dijo «Registrar de todas formas».
     */
    fun nuevo(c: Campos, cartera: List<Pair<String, Map<String, Any?>>>, zonas: Any?, forzar: Boolean, ahoraMs: Long): Paso {
        val num = texto(c.num)
        val nombre = texto(c.nombre)
        val tel = texto(c.telefono)
        val tipo = seleccion(c.tipo)
        val esRuta = tipo == "ruta"
        val deuda = if (esRuta) 0.0 else Escrituras.parseFloatJs(texto(c.deuda))
        val inicial = if (esRuta) 0.0 else o(Escrituras.parseFloatJs(texto(c.inicial)))
        val npagos = if (esRuta) 1.0 else parseIntJs(texto(c.npagos))
        val cuota = if (esRuta) 0.0 else Escrituras.parseFloatJs(texto(c.cuota))
        val dia = seleccion(c.diaPago)
        // v421: sin fecha, la de HOY en el reloj del teléfono (antes la de UTC).
        val fecha = fechaDelInput(c.fecha).ifEmpty { hoyLocal(ahoraMs) }
        val notas = texto(c.notas)
        // continuarNuevoCliente: zonaNueva = (datos.zona||'').trim(), con su opción creada.
        val zona = seleccion(c.zona)
        val domicilio = texto(c.domicilio)
        val lat = coordenada(c.domLat)
        val lng = coordenada(c.domLng)

        if (num.isEmpty() || nombre.isEmpty() || tel.isEmpty() ||
            (!esRuta && (!verdadero(deuda) || !verdadero(npagos) || !verdadero(cuota)))) return Paso.Aviso(FALTAN_CAMPOS)
        if (cartera.any { Escrituras.estrictoIgual(it.second["numCliente"], num) }) return Paso.Aviso(NUMERO_REPETIDO)
        if (!forzar) {
            val dups = buscarDuplicados(nombre, tel, cartera, null)
            if (dups.isNotEmpty()) return Paso.Duplicados(dups.map { filaDuplicado(it.second) })
        }
        val valor = linkedMapOf<String, Any?>(
            "numCliente" to num,
            "nombre" to nombre,
            "telefono" to tel,
            "deudaTotal" to numeroFirebase(deuda),
            "pagoInicial" to numeroFirebase(inicial),
            "numeroPagos" to numeroFirebase(npagos),
            "cuotaSemanal" to numeroFirebase(cuota),
            "diaPago" to dia,
            "fechaInicio" to fecha,
            "zona" to zona,
            "notas" to notas,
            "domicilio" to domicilio,
            "domLat" to lat?.let { numeroFirebase(it) },
            "domLng" to lng?.let { numeroFirebase(it) },
            "tipo" to tipo,
            "pagosRealizados" to 0L,
            "historialPagos" to emptyList<Any?>(),
            "creadoEn" to Escrituras.isoUtc(ahoraMs),
        )
        rechazo(valor, "")?.let { return Paso.Rechazada(it, ERROR_CONEXION, BADGE_ERROR_NUEVO) }
        val nueva = if (zona.isNotEmpty() && zonasDelCatalogo(zonas).none { Escrituras.estrictoIgual(it, zona) }) zona else null
        return Paso.Escribir(valor, nueva, registrado(nombre), CLIENTE_GUARDADO)
    }

    // ═══ EDITAR — guardarEdicion() ════════════════════════════════════

    /**
     * `prev`: el cliente como está AHORA en la cartera (DB[_ek] || {}).
     * `banderas`: lo que devolvió el plan de fotos (fotoPersona/
     * fotoDomicilio); va al final del update, como `..._flags`.
     */
    fun edicion(c: Campos, prev: Map<String, Any?>?, banderas: Map<String, Any?>): Paso {
        val nombre = texto(c.nombre)
        val tel = texto(c.telefono)
        val tipo = seleccion(c.tipo)
        val esRuta = tipo == "ruta"
        // v421: los montos sin separadores («5,000» guardado como texto era 5).
        val deuda = if (esRuta) 0.0 else montoDelCampo(texto(c.deuda))
        val inicial = if (esRuta) 0.0 else o(montoDelCampo(texto(c.inicial)))
        val npagos = if (esRuta) 1.0 else parseIntJs(texto(c.npagos))
        val cuota = if (esRuta) 0.0 else montoDelCampo(texto(c.cuota))
        val dia = seleccion(c.diaPago)
        val fecha = fechaDelInput(c.fecha)
        val notas = texto(c.notas)
        val zona = seleccion(c.zona)
        val domicilio = texto(c.domicilio)
        val lat = coordenada(c.domLat)
        val lng = coordenada(c.domLng)

        if (nombre.isEmpty() || tel.isEmpty() ||
            (!esRuta && (!verdadero(deuda) || !verdadero(npagos) || !verdadero(cuota)))) return Paso.Aviso(FALTAN_CAMPOS)

        val p = prev ?: emptyMap()
        val valor = linkedMapOf<String, Any?>(
            "nombre" to nombre,
            "telefono" to tel,
            "deudaTotal" to numeroFirebase(deuda),
            "pagoInicial" to numeroFirebase(inicial),
            "numeroPagos" to numeroFirebase(npagos),
            "cuotaSemanal" to numeroFirebase(cuota),
            "diaPago" to dia,
            "fechaInicio" to fecha,
            "zona" to zona,
            "notas" to notas,
            "domicilio" to domicilio,
            "domLat" to lat?.let { numeroFirebase(it) },
            "domLng" to lng?.let { numeroFirebase(it) },
            "tipo" to tipo,
        )
        // «No contactable» coherente con la zona elegida en el editor.
        if (zona == ZONA_NC) {
            valor["noContactable"] = true
            valor["zonaOriginal"] = when {
                verdadero(p["zonaOriginal"]) -> p["zonaOriginal"]
                verdadero(p["zona"]) && !Escrituras.estrictoIgual(p["zona"], ZONA_NC) -> p["zona"]
                else -> ""
            }
        } else if (verdadero(p["noContactable"]) || Escrituras.estrictoIgual(p["zona"], ZONA_NC)) {
            valor["noContactable"] = false
            valor["zonaOriginal"] = null
        }
        for ((k, v) in banderas) valor[k] = v
        rechazo(valor, "")?.let { return Paso.Rechazada(it, ERROR_EDICION, BADGE_ERROR_EDICION) }
        return Paso.Escribir(valor, null, EDICION_OK, CAMBIOS_GUARDADOS)
    }

    /**
     * Lo que la hoja de editar muestra al abrir: openEditModal arma los
     * argumentos (`c.nombre||''`, `String(c.deudaTotal??'')`…), el puente
     * los pasa por getString y EditarClienteSheet los pone; domLat/domLng
     * los deja _abrirEditModalHTML en el campo oculto (`c.domLat??''`).
     * El día pasa por diaParaEditar (v421): antes, el que no estaba tal
     * cual en la lista caía en «Lunes», como el Spinner.
     */
    fun alAbrirEdicion(c: Map<String, Any?>): Campos {
        fun oVacio(v: Any?): String = if (verdadero(v)) Escrituras.textoJs(v) else ""
        fun oNulo(v: Any?, def: String): String = if (v == null) def else Escrituras.textoJs(v)
        val tipo = if (verdadero(c["tipo"])) Escrituras.textoJs(c["tipo"]) else "convenio"
        val dia = if (verdadero(c["diaPago"])) Escrituras.textoJs(c["diaPago"]) else "Lunes"
        return Campos(
            num = oVacio(c["numCliente"]),
            nombre = oVacio(c["nombre"]),
            telefono = oVacio(c["telefono"]),
            tipo = tipo.ifBlank { "convenio" },
            deuda = oNulo(c["deudaTotal"], ""),
            inicial = oNulo(c["pagoInicial"], "0"),
            npagos = oNulo(c["numeroPagos"], ""),
            cuota = oNulo(c["cuotaSemanal"], ""),
            fecha = oVacio(c["fechaInicio"]),
            diaPago = diaParaEditar(dia),
            zona = oVacio(c["zona"]),
            notas = oVacio(c["notas"]),
            domicilio = oVacio(c["domicilio"]),
            domLat = oNulo(c["domLat"], ""),
            domLng = oNulo(c["domLng"], ""),
        )
    }

    /** Los días del Spinner de las dos hojas, en su orden. */
    val DIAS = listOf("Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo")

    private val MARCAS = Regex("\\p{Mn}+")

    /** Sin acentos, en minúsculas y sin orillas: para casar «Miercoles» o «lunes» con la lista. */
    private fun normalDia(s: String): String =
        Escrituras.recortarJs(Normalizer.normalize(s, Normalizer.Form.NFD).replace(MARCAS, "").lowercase(Locale.ROOT))

    /** El día de la lista que es `s` sin fijarse en acentos, mayúsculas ni orillas; null si ninguno. */
    fun diaDeLaLista(s: String): String? {
        val n = normalDia(s)
        if (n.isEmpty()) return null
        return DIAS.firstOrNull { normalDia(it) == n }
    }

    /**
     * v421: el día que muestra la hoja de editar. Uno de la lista escrito
     * de otra forma («Miercoles», «lunes», « Martes ») es ese de la lista;
     * uno que de verdad no casa se CONSERVA (el Spinner lo lleva como
     * opción de más, ver opcionesDeDia) en vez de volverse «Lunes». Solo
     * vacío (o puro espacio) sigue siendo «Lunes», como en openEditModal.
     */
    fun diaParaEditar(s: String): String {
        if (Escrituras.recortarJs(s).isEmpty()) return DIAS[0]
        return diaDeLaLista(s) ?: s
    }

    /** Las opciones del Spinner del día: la lista, y el día que traía el cliente si no está en ella. */
    fun opcionesDeDia(actual: String): List<String> = if (actual in DIAS) DIAS else DIAS + actual

    // ═══ DUPLICADOS — buscarDuplicados / nombreSimilar ════════════════

    /**
     * `buscarDuplicados(nombre, tel, excluirKey)`: misma cuenta de dígitos
     * (8 o más) o nombre parecido, en el orden de la cartera.
     *
     * Un teléfono o un nombre guardados como número se comparan con su
     * texto (los hay: ver NativeSheetPlugin.datosDeLaHoja). Hasta la v420
     * JS LANZABA ahí (`c.telefono.replace`, `c.nombre.toLowerCase`) y el
     * alta no se guardaba nunca; en la v421 JS hace lo mismo que aquí.
     */
    fun buscarDuplicados(nombre: String, tel: String, cartera: List<Pair<String, Map<String, Any?>>>, excluir: String?): List<Pair<String, Map<String, Any?>>> {
        val digTel = soloDigitos(tel)
        return cartera.filter { (k, c) ->
            if (k == excluir) return@filter false
            val t = c["telefono"]
            val mismaTel = tel.isNotEmpty() && verdadero(t) && soloDigitos(Escrituras.textoJs(t)) == digTel && digTel.length >= 8
            val n = c["nombre"]
            mismaTel || nombreSimilar(if (verdadero(n)) Escrituras.textoJs(n) else "", nombre)
        }
    }

    /**
     * `nombreSimilar(a, b)`: iguales, o uno contiene al otro, en minúsculas
     * y sin orillas. v421: un nombre vacío no se parece a nadie (''.includes
     * hacía «posible duplicado» de TODA alta a un cliente sin nombre).
     */
    fun nombreSimilar(a: String, b: String): Boolean {
        val x = Escrituras.recortarJs(a.lowercase(Locale.ROOT))
        val y = Escrituras.recortarJs(b.lowercase(Locale.ROOT))
        if (x.isEmpty() || y.isEmpty()) return false
        return x == y || x.contains(y) || y.contains(x)
    }

    /** Una fila del diálogo: `{nombre:c.nombre||'', telefono:c.telefono||'', zona:c.zona||'', numCliente:c.numCliente||''}`. */
    fun filaDuplicado(c: Map<String, Any?>): Map<String, String> {
        fun t(v: Any?): String = if (verdadero(v)) Escrituras.textoJs(v) else ""
        return linkedMapOf("nombre" to t(c["nombre"]), "telefono" to t(c["telefono"]), "zona" to t(c["zona"]), "numCliente" to t(c["numCliente"]))
    }

    /** `/\D/g` sin la bandera u: fuera todo lo que no sea 0-9 ASCII. */
    private fun soloDigitos(s: String): String {
        val sb = StringBuilder()
        for (ch in s) if (ch in '0'..'9') sb.append(ch)
        return sb.toString()
    }

    // ═══ ZONAS ═══════════════════════════════════════════════════════

    /**
     * ZONAS de JS: `Object.values(data).filter(Boolean).sort()` si el nodo
     * es un objeto; si no, []. Crudas (un número sigue siendo número).
     */
    fun zonasDelCatalogo(nodo: Any?): List<Any?> {
        val valores: List<Any?> = when (nodo) {
            is Map<*, *> -> ArrayList(nodo.values)
            is List<*> -> nodo.filterNotNull()
            else -> return emptyList()
        }
        return valores.filter { verdadero(it) }.sortedWith { a, b -> Escrituras.textoJs(a).compareTo(Escrituras.textoJs(b)) }
    }

    /** Las sugerencias del campo Zona: el catálogo como texto (lo que daba JSONArray.getString). */
    fun sugerenciasDeZona(nodo: Any?): List<String> = zonasDelCatalogo(nodo).map { Escrituras.textoJs(it) }

    // ═══ RESUMEN EN VIVO — actualizarResumenNuevo ═════════════════════

    /**
     * El innerHTML de #nuevo-resumen, o null si se oculta. Lee los campos
     * SIN trim (como JS: parseFloat ya salta el espacio del principio).
     */
    fun resumen(tipo: String, deuda: String, inicial: String, npagos: String, cuota: String, fecha: String): String? {
        if (tipo == "ruta" || tipo == "") return null
        val d = o(Escrituras.parseFloatJs(sinSaltos(deuda)))
        val i = o(Escrituras.parseFloatJs(sinSaltos(inicial)))
        val n = o(parseIntJs(sinSaltos(npagos)))
        val q = o(Escrituras.parseFloatJs(sinSaltos(cuota)))
        if (!verdadero(d) && !verdadero(n) && !verdadero(q)) return null
        val totalCuotas = n * q
        val totalConvenio = i + totalCuotas
        var termina = ""
        val f = fechaDelInput(fecha)
        if (f.isNotEmpty() && verdadero(n)) {
            val ini = FichaContrato.nuevaFecha(f + "T00:00:00")
            if (!ini.isNaN()) termina = " · termina ~ " + fechaCorta(ini + n * 7 * 864e5)
        }
        return "<strong>" + Escrituras.numeroJs(n) + "</strong> pagos de <strong>" + FichaContrato.fmt(q) +
            "</strong> (" + FichaContrato.fmt(totalCuotas) + " en cuotas)" +
            (if (verdadero(i)) " + " + FichaContrato.fmt(i) + " inicial" else "") +
            " = <strong>" + FichaContrato.fmt(totalConvenio) + "</strong> total" + termina
    }

    /** `new Date(t)` → `DD/MM/AAAA` con getDate/getMonth/getFullYear locales; «NaN/NaN/NaN» si no hay fecha. */
    private fun fechaCorta(t: Double): String {
        if (t.isNaN() || t.isInfinite() || Math.abs(t) > 8.64e15) return "NaN/NaN/NaN"
        val ms = if (t < 0) Math.ceil(t).toLong() else Math.floor(t).toLong()
        val cal = GregorianCalendar(TimeZone.getDefault())
        cal.gregorianChange = java.util.Date(Long.MIN_VALUE)
        cal.timeInMillis = ms
        val anio = if (cal.get(java.util.Calendar.ERA) == GregorianCalendar.BC) 1 - cal.get(java.util.Calendar.YEAR) else cal.get(java.util.Calendar.YEAR)
        return dos(cal.get(java.util.Calendar.DAY_OF_MONTH)) + "/" + dos(cal.get(java.util.Calendar.MONTH) + 1) + "/" + anio
    }

    private fun dos(n: Int): String = if (n in 0..9) "0$n" else n.toString()

    // ═══ FOTOS — fotos-cliente.js ═════════════════════════════════════

    const val MAX_LADO_PERSONA = 640
    const val MAX_LADO_DOMICILIO = 900
    /** CALIDAD = 0.62 de canvas.toDataURL, en la escala de Bitmap.compress. */
    const val CALIDAD = 62
    const val LIMITE_KB = 400
    const val MINI_LADO = 96
    const val MINI_CALIDAD = 55

    fun maxLado(tipo: String): Int = if (tipo == "domicilio") MAX_LADO_DOMICILIO else MAX_LADO_PERSONA

    /** ETIQUETA de fotos-cliente.js. */
    fun etiqueta(tipo: String): String = if (tipo == "domicilio") "Domicilio" else "Persona"

    /** `_reducir`: si el lado mayor pasa de maxLado, se escala con Math.round. [ancho, alto]. */
    fun medidas(ancho: Int, alto: Int, maxLado: Int): IntArray {
        val mayor = Math.max(ancho, alto)
        if (mayor <= maxLado) return intArrayOf(ancho, alto)
        val f = maxLado.toDouble() / mayor
        return intArrayOf(redondearJs(ancho * f).toInt(), redondearJs(alto * f).toInt())
    }

    /** `_pesoKB`: Math.round(largo del base64 × 0.75 / 1024). */
    fun pesoKB(largoBase64: Int): Long = redondearJs(largoBase64 * 0.75 / 1024).toLong()

    /** El error de fotosSetDesdeNativo cuando la foto reducida pasa de 400 KB. */
    fun demasiadoPesada(tipo: String, kb: Long): String = "La imagen de " + etiqueta(tipo) + " quedó en " + kb + " KB, demasiado pesada."

    /** Una foto del formulario al guardar: se sabe qué hay (null = no hay) o no se pudo saber. */
    sealed class Foto {
        object Desconocida : Foto()
        data class Conocida(val dataUrl: String?) : Foto()
    }

    /**
     * Lo que fotosGuardarPara escribe. `nodo`: update de
     * fotosClientes/{k} (null = no se toca). `mini`: la foto de la que
     * sale la miniatura (update de fotosMini) si `tocarMini` y no es
     * null; null con `tocarMini` = remove de fotosMini/{k}.
     */
    class PlanFotos(val nodo: Map<String, Any?>?, val tocarMini: Boolean, val mini: String?, val banderas: Map<String, Any?>)

    /**
     * fotosGuardarPara: el nodo con persona, domicilio (null borra) y
     * actualizado; la miniatura de la persona (o se quita), y las banderas.
     *
     * Lo que no se pudo leer no se toca: ni su hijo del nodo, ni su
     * bandera, ni (si es la persona) la miniatura. Hasta la v420 JS
     * escribía {persona:null, domicilio:null} y BORRABA las fotos cuando
     * fotosCargar no había contestado; en la v421 fotos-cliente.js
     * (`sinLeer`) hace lo mismo que aquí.
     */
    fun planFotos(persona: Foto, domicilio: Foto, ahoraMs: Long): PlanFotos {
        val nodo = linkedMapOf<String, Any?>()
        val banderas = linkedMapOf<String, Any?>()
        if (persona is Foto.Conocida) {
            nodo["persona"] = persona.dataUrl
            banderas["fotoPersona"] = persona.dataUrl != null && persona.dataUrl.isNotEmpty()
        }
        if (domicilio is Foto.Conocida) {
            nodo["domicilio"] = domicilio.dataUrl
            banderas["fotoDomicilio"] = domicilio.dataUrl != null && domicilio.dataUrl.isNotEmpty()
        }
        if (nodo.isEmpty()) return PlanFotos(null, false, null, banderas)
        nodo["actualizado"] = Escrituras.isoUtc(ahoraMs)
        val p = (persona as? Foto.Conocida)?.dataUrl?.takeIf { it.isNotEmpty() }
        return PlanFotos(nodo, persona is Foto.Conocida, p, banderas)
    }

    // ═══ LO QUE HACE EL DOM Y LOS OPERADORES DE JS ═════════════════════

    /** `<input type="text">` (value sin \r \n) y luego g(): trim de JS. */
    fun texto(s: String): String = Escrituras.recortarJs(sinSaltos(s))

    /** `<select>` con la opción asegurada, y g(). */
    fun seleccion(s: String): String = Escrituras.recortarJs(s)

    /** Quita los saltos de línea, como el value de un input de texto. */
    fun sinSaltos(s: String): String {
        if (s.indexOf('\n') < 0 && s.indexOf('\r') < 0) return s
        val sb = StringBuilder(s.length)
        for (ch in s) if (ch != '\n' && ch != '\r') sb.append(ch)
        return sb.toString()
    }

    /**
     * `<input type="date">`: una «fecha válida» AAAA-MM-DD (año de 4 o
     * más cifras, mayor que 0 y hasta el tope de Chrome) o ''. Nada de
     * espacios: una fecha con espacios tampoco es válida.
     */
    fun fechaDelInput(s: String): String {
        val m = FECHA_VALIDA.matchEntire(s) ?: return ""
        val anio = m.groupValues[1].toLongOrNull() ?: return ""
        val mes = m.groupValues[2].toInt()
        val dia = m.groupValues[3].toInt()
        if (anio < 1 || anio > 275760 || mes < 1 || mes > 12 || dia < 1) return ""
        val bisiesto = (anio % 4 == 0L && anio % 100 != 0L) || anio % 400 == 0L
        val maximo = when (mes) { 2 -> if (bisiesto) 29 else 28; 4, 6, 9, 11 -> 30; else -> 31 }
        if (dia > maximo) return ""
        if (anio == 275760L && (mes > 9 || (mes == 9 && dia > 13))) return ""
        return s
    }

    private val FECHA_VALIDA = Regex("([0-9]{4,})-([0-9]{2})-([0-9]{2})")

    /**
     * v421: `_montoDelCampo(s)` de guardarEdicion: parseFloat sin separadores
     * de miles, «$» ni espacios (el \s de JS). «5,000» es 5000, no 5.
     */
    fun montoDelCampo(s: String): Double = Escrituras.parseFloatJs(sinSeparadores(s))

    /** El texto de un monto sin «,», «$» ni espacios de JS. Las hojas lo usan también para validar. */
    fun sinSeparadores(s: String): String {
        val sb = StringBuilder(s.length)
        for (ch in s) if (ch != ',' && ch != '$' && !HoyContrato.esEspacioJs(ch)) sb.append(ch)
        return sb.toString()
    }

    /**
     * v421: `_fechaLocalISO(new Date())` de guardarCliente: AAAA-MM-DD en la
     * zona del teléfono, armada a mano (CLAUDE.md §7). Antes era la de UTC.
     */
    fun hoyLocal(ahoraMs: Long): String {
        val cal = GregorianCalendar(TimeZone.getDefault())
        cal.timeInMillis = ahoraMs
        return cal.get(java.util.Calendar.YEAR).toString() + "-" + dos(cal.get(java.util.Calendar.MONTH) + 1) + "-" +
            dos(cal.get(java.util.Calendar.DAY_OF_MONTH))
    }

    /** `g('...-lat') ? parseFloat(g('...-lat')) : null` (el campo oculto no quita nada). */
    private fun coordenada(s: String): Double? {
        val t = Escrituras.recortarJs(s)
        return if (t.isEmpty()) null else Escrituras.parseFloatJs(t)
    }

    /**
     * `parseInt(s)` sin base: espacio de JS al principio, signo, 0x/0X es
     * hexadecimal, y el prefijo de cifras más largo. Sin cifras, NaN.
     * "-0" es -0 (falso, como en JS).
     */
    fun parseIntJs(s: String): Double {
        var i = 0
        while (i < s.length && HoyContrato.esEspacioJs(s[i])) i++
        var signo = 1.0
        if (i < s.length && (s[i] == '-' || s[i] == '+')) {
            if (s[i] == '-') signo = -1.0
            i++
        }
        var base = 10
        if (i + 1 < s.length && s[i] == '0' && (s[i + 1] == 'x' || s[i + 1] == 'X')) {
            base = 16
            i += 2
        }
        val ini = i
        while (i < s.length && cifra(s[i]) in 0 until base) i++
        if (i == ini) return Double.NaN
        val cifras = s.substring(ini, i)
        val v = if (base == 10) cifras.toDouble() else java.math.BigInteger(cifras, 16).toDouble()
        return signo * v
    }

    private fun cifra(ch: Char): Int = when (ch) {
        in '0'..'9' -> ch - '0'
        in 'a'..'z' -> ch - 'a' + 10
        in 'A'..'Z' -> ch - 'A' + 10
        else -> 99
    }

    /** `x || 0` para un número. */
    private fun o(x: Double): Double = if (verdadero(x)) x else 0.0

    /** `if (x)` para un número: ni 0, ni -0, ni NaN. */
    private fun verdadero(x: Double): Boolean = !x.isNaN() && x != 0.0

    private fun verdadero(v: Any?): Boolean = FichaContrato.verdadero(v)

    /** Math.round de JS: el entero más cercano, y en el empate hacia +∞. */
    fun redondearJs(x: Double): Double {
        if (x.isNaN() || x.isInfinite()) return x
        val piso = Math.floor(x)
        return if (x - piso >= 0.5) piso + 1 else piso
    }

    /** Un número de JS como lo guarda Firebase: entero exacto como Long; lo demás, Double. */
    fun numeroFirebase(d: Double): Any =
        if (!d.isNaN() && !d.isInfinite() && d == Math.floor(d) && Math.abs(d) < 9.007199254740992E15) d.toLong() else d

    /** validateFirebaseData del SDK Web: NaN e Infinity no se pueden guardar. null = se puede. */
    private fun rechazo(v: Any?, ruta: String): String? {
        when (v) {
            is Double -> if (v.isNaN() || v.isInfinite()) return "$ruta es ${Escrituras.numeroJs(v)}"
            is Float -> if (v.isNaN() || v.isInfinite()) return "$ruta es $v"
            is Map<*, *> -> for ((k, x) in v) rechazo(x, if (ruta.isEmpty()) k.toString() else "$ruta.$k")?.let { return it }
            is List<*> -> for ((i, x) in v.withIndex()) rechazo(x, "$ruta.$i")?.let { return it }
        }
        return null
    }
}
