package mx.controla.convau

import java.util.Calendar

/**
 * ═══════════════════════════════════════════════════════════════════
 * CentroEnvio — el Centro de envío de WhatsApp sin JS (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * La parte de www/centro-envio.js que decide, traducida línea por línea:
 * quién es la cartera del día (_smsPendientesHoyCalcular), qué se ve con
 * el filtro de zonas, la cola y su orden (_smsEnCola, _smsOrdenarCola),
 * quién está en turno, el esquema completo del panel (_smsCamposNativos y
 * _smsCamposResumen), lo que llega de la pantalla (_smsIngerir), cada
 * acción (_smsAccionNativa), la plantilla (_smsAplicarPlantilla) y el
 * avance guardado (_smsGuardarProgreso / _smsCargarProgreso) con la MISMA
 * clave y el MISMO JSON: `smsProgreso_<D/M/AAAA>`. El avance que JS dejó
 * hoy lo lee Kotlin tal cual, y al revés.
 *
 * Lo que NO está aquí, porque no es cálculo: la red (armar-prompt), abrir
 * WhatsApp y guardar en PrefsNativas. Eso vive en CentroEnvioNativo.kt,
 * que llama a estas funciones antes y después de cada efecto.
 *
 * NO SE PORTARON (código muerto en centro-envio.js, nadie los llama):
 * _smsClavesVentana, _smsResumen, _smsTarjeta, _smsBotonEnvio, ni la
 * versión HTML (renderSmsPanel, smsExportarCSV…), que solo se ve en el
 * navegador.
 *
 * FALLOS DE JS QUE SE REPRODUCÍAN O EN LOS QUE KOTLIN DIFERÍA: corregidos
 * en JS en la v421.
 *  · Un historial de pagos con HUECOS (null dentro del arreglo) hacía
 *    lanzar a getHist+some en JS (`undefined.fecha`) y el panel entero no
 *    abría. Aquí el hueco siempre se saltó; ahora JS también (`h &&`).
 *  · Si el panel se reabría mientras la IA contestaba, JS escribía el
 *    mensaje en el objeto `_smsMensajes` de ANTES (`_smsMensajes[k] = await
 *    …`) y se perdía; Kotlin lo reproducía (versionMensajes). Ahora el
 *    mensaje llega al almacén de ahora, en los dos.
 *
 * DIFERENCIAS CON JS, a propósito y solo con datos rotos:
 *  · Si cuotaSemanal / numeroPagos / pagosRealizados no son números ni
 *    texto numérico, la resta del comparador de _smsOrdenarCola da NaN y
 *    el orden de V8 deja de estar definido. Aquí NaN cuenta como empate.
 *  · En el avance guardado, etapa/tono/extensión/fuente/plantilla que no
 *    sean texto se toman como ausentes (JS los guardaría tal cual).
 * Las dos las documenta herramientas/espejo-ajustes.mjs.
 *
 * Kotlin puro, sin Android: lo prueba CentroEnvioTest, que genera la
 * herramienta con el centro-envio.js REAL.
 */
object CentroEnvio {

    /** SMS_SIN_ZONA: la marca de «Sin zona» dentro del filtro. */
    const val SIN_ZONA = "\u0000sinzona"
    const val VENTANA = 4
    const val REVISAR_MAX = 4
    const val PREFIJO_AVANCE = "smsProgreso_"

    /** ETAPAS_IA de www/ia-nucleo.js (v y l; lo demás es del motor, en el servidor). */
    val ETAPAS: List<Pair<String, String>> = listOf(
        "visita" to "📍 Visita hoy",
        "seguimiento" to "🔁 Seguimiento",
        "ultima" to "⏰ Última advertencia",
        "notificacion" to "📑 Notificación formal",
    )

    /** TONOS_IA de www/ia-nucleo.js. */
    val TONOS: List<Pair<String, String>> = listOf(
        "formal" to "📄 Formal",
        "cercano" to "😊 Cercano",
        "firme" to "⚠️ Firme",
        "empatico" to "🤝 Empático",
    )

    /** VAR_CHIPS de www/index.html. */
    val VAR_CHIPS: List<Pair<String, String>> = listOf(
        "nombre" to "👤 Nombre",
        "cuota" to "💵 Cuota",
        "diaPago" to "📅 Día de pago",
        "saldoPend" to "💰 Saldo pendiente",
        "pagosHechos" to "✅ Pagos hechos",
        "numeroPagos" to "🔢 Total de pagos",
        "gestor" to "🪪 Gestor",
    )

    /** Un cliente de la jornada: `{...c, _k, _smsOrigen}`. */
    class Cli(val k: String, val v: Map<String, Any?>, val origen: String)

    /**
     * El estado del panel: los `let _sms…` de centro-envio.js. Vive en
     * memoria mientras viva el proceso (como las variables del módulo) y
     * se guarda en disco en cada cambio.
     */
    class Estado {
        val seleccion = LinkedHashSet<String>()
        var fuente = "ia"
        var etapa = "visita"
        var tono = "formal"
        var extension = "normal"
        /** clave → texto. `Any?` porque es un objeto de JS: lo que venga del disco se respeta. */
        val mensajes = LinkedHashMap<String, Any?>()
        val estado = LinkedHashMap<String, Any?>()
        val enviados = LinkedHashSet<String>()
        var orden: MutableList<String> = ArrayList()
        var abiertoK: String? = null
        var filtroZonas: List<Any?> = emptyList()
        var etapaPanel = "eligiendo"
        val horas = LinkedHashMap<String, Any?>()
        var quienAbierto = false
        var comoAbierto = false
        var enviadosAbierto = false
        var plantilla = ""
        var generando = false
        var tandaId = 0
    }

    /** La cartera cruda y el momento: lo que JS leía de window.DB y new Date(). */
    class Datos(crudos: List<Pair<String, Map<String, Any?>>>, val ahoraMs: Long) {
        val lista: List<Pair<String, Map<String, Any?>>> = CarteraContrato.enOrdenDeJs(crudos)
        val db: Map<String, Map<String, Any?>> = HashMap<String, Map<String, Any?>>().also { m ->
            for ((k, v) in crudos) m[k] = v
        }
        fun dato(k: String): Map<String, Any?> = db[k] ?: emptyMap()
        fun esRuta(k: String): Boolean = CarteraContrato.estadoJs(dato(k), ahoraMs) == "ruta"

        private var todos: List<Cli>? = null
        /** _smsPendientesHoy(), calculado una vez por repintado (la misma memoria de 250 ms de JS). */
        fun pendientesHoy(): List<Cli> = todos ?: calcularPendientesHoy(this).also { todos = it }
    }

    // ── Verdades de JS ──────────────────────────────────────────────

    private fun v(x: Any?): Boolean = HoyContrato.verdadero(x)
    private fun o(a: Any?, b: Any?): Any? = CarteraContrato.oJs(a, b)
    private fun s(x: Any?): String = Escrituras.textoJs(x)
    private fun fmt(x: Any?): String = CobroRapido.fmtJs(x)

    // ── La jornada ──────────────────────────────────────────────────

    /** El día de la semana (0 = domingo) en la zona del teléfono. */
    fun diaDeLaSemana(ahoraMs: Long): Int {
        val cal = Calendar.getInstance()
        cal.timeInMillis = ahoraMs
        return cal.get(Calendar.DAY_OF_WEEK) - 1
    }

    /** `DIAS_MAP[c.diaPago]`: la clave pasa por String(). */
    private fun diaDe(x: Any?): Int? = if (x == null) null else Cartera.DIAS_SEMANA[s(x)]

    /**
     * `getHist(c).some(h => h.fecha === fechaHoyStr)`. getHist copia el
     * arreglo o toma Object.values; un texto da sus letras (sin .fecha).
     */
    private fun cobradoHoy(c: Map<String, Any?>, fecha: String): Boolean {
        val elementos: Collection<Any?> = when (val h = c["historialPagos"]) {
            is List<*> -> h
            is Map<*, *> -> h.values
            else -> emptyList()
        }
        for (e in elementos) {
            // El hueco (null) hace lanzar a JS; aquí se salta. Ver la cabecera.
            if (e is Map<*, *> && e["fecha"] == fecha) return true
        }
        return false
    }

    private fun calcularPendientesHoy(d: Datos): List<Cli> {
        val dow = diaDeLaSemana(d.ahoraMs)
        val fecha = HoyContrato.fechaDelHistorial(d.ahoraMs)
        val hoy = d.lista.filter { (_, c) ->
            val e = CarteraContrato.estadoJs(c, d.ahoraMs)
            e != "liquidado" && diaDe(c["diaPago"]) == dow
        }
        val pendientes = hoy.filter { (_, c) -> !cobradoHoy(c, fecha) && CarteraContrato.estadoJs(c, d.ahoraMs) != "ruta" }
            .map { (k, c) -> Cli(k, c, "pendiente") }
        val rutas = hoy.filter { (_, c) -> CarteraContrato.estadoJs(c, d.ahoraMs) == "ruta" && !cobradoHoy(c, fecha) }
            .map { (k, c) -> Cli(k, c, "ruta") }
        return pendientes + rutas
    }

    /** `c.zona || SMS_SIN_ZONA`, tal cual (un número sigue siendo número). */
    private fun zonaCruda(c: Map<String, Any?>): Any? = if (v(c["zona"])) c["zona"] else SIN_ZONA

    /** _smsVisibles(): el filtro de zonas es una forma de mirar. */
    fun visibles(st: Estado, d: Datos): List<Cli> {
        val todos = d.pendientesHoy()
        if (st.filtroZonas.isEmpty()) return todos
        return todos.filter { c ->
            val z = zonaCruda(c.v)
            st.filtroZonas.any { CarteraContrato.igualEstrictoJs(it, z) }
        }
    }

    /** _smsCatalogoZonas(): [{v, l, n}], «Sin zona» primero y el resto por nombre. */
    fun catalogoZonas(d: Datos): List<Map<String, Any?>> {
        val cuenta = LinkedHashMap<String, Int>()
        for (c in d.pendientesHoy()) {
            val z = s(zonaCruda(c.v))
            cuenta[z] = (cuenta[z] ?: 0) + 1
        }
        val nombres = cuenta.keys.filter { it != SIN_ZONA }.sortedWith { a, b -> HoyContrato.compararEs(a, b) }
        val lista = ArrayList<Map<String, Any?>>()
        cuenta[SIN_ZONA]?.let { lista.add(linkedMapOf("v" to SIN_ZONA, "l" to "Sin zona", "n" to it.toLong())) }
        for (z in nombres) lista.add(linkedMapOf("v" to z, "l" to z, "n" to cuenta[z]!!.toLong()))
        return lista
    }

    /** _smsEnCola(): el orden fijado al generar, contra la jornada de AHORA. */
    fun enCola(st: Estado, d: Datos): List<String> {
        val vivos = d.pendientesHoy().map { it.k }.toHashSet()
        return st.orden.filter { vivos.contains(it) && st.seleccion.contains(it) && v(st.mensajes[it]) }
    }

    /** `/^\s*(⛔\s*\[REVISAR|⚠️\s*\[CORTADO)/`, con el \s de JS. */
    fun marcadoParaRevisar(texto: String): Boolean {
        var i = 0
        while (i < texto.length && HoyContrato.esEspacioJs(texto[i])) i++
        fun sigue(prefijo: String, resto: String): Boolean {
            if (!texto.startsWith(prefijo, i)) return false
            var j = i + prefijo.length
            while (j < texto.length && HoyContrato.esEspacioJs(texto[j])) j++
            return texto.startsWith(resto, j)
        }
        return sigue("⛔", "[REVISAR") || sigue("⚠️", "[CORTADO")
    }

    fun necesitaRevision(st: Estado, k: String): Boolean = marcadoParaRevisar(s(o(st.mensajes[k], "")))

    /** _smsClavesRevisar(): falló la generación o el revisor lo marcó. */
    fun clavesRevisar(st: Estado, d: Datos): List<String> =
        d.pendientesHoy().map { it.k }.filter { k ->
            st.seleccion.contains(k) && !st.enviados.contains(k) &&
                (st.estado[k] == "error" || necesitaRevision(st, k))
        }

    /** Resta de JS usada como comparador; NaN empata (ver la cabecera). */
    private fun signo(x: Double): Int = if (x < 0) -1 else if (x > 0) 1 else 0

    /** `Math.max(0, x)` de JS: NaN sigue siendo NaN. */
    private fun maxCero(x: Double): Double = if (x.isNaN()) x else Math.max(0.0, x)

    /** _smsSaldo(k): Math.max(0, (Number(numeroPagos||0) - Number(pagosRealizados||0)) * Number(cuotaSemanal||0)). */
    fun saldo(d: Datos, k: String): Double {
        val c = d.dato(k)
        val n = CarteraContrato.numeroJs(o(c["numeroPagos"], 0L))
        val p = CarteraContrato.numeroJs(o(c["pagosRealizados"], 0L))
        val q = CarteraContrato.numeroJs(o(c["cuotaSemanal"], 0L))
        return maxCero((n - p) * q)
    }

    /** _smsOrdenarCola(): de mayor a menor cuota (luego saldo); la ruta al final, por saldo. */
    fun ordenarCola(d: Datos, claves: List<String>): List<String> {
        fun cuota(k: String): Double = CarteraContrato.numeroJs(o(d.dato(k)["cuotaSemanal"], 0L))
        val cobro = claves.filter { !d.esRuta(it) }.sortedWith { a, b ->
            val r = cuota(b) - cuota(a)
            if (r != 0.0 && !r.isNaN()) signo(r) else signo(saldo(d, b) - saldo(d, a))
        }
        val ruta = claves.filter { d.esRuta(it) }.sortedWith { a, b -> signo(saldo(d, b) - saldo(d, a)) }
        return cobro + ruta
    }

    /** _smsProximo(excluir). */
    fun proximo(st: Estado, d: Datos, excluir: String?): String? =
        enCola(st, d).firstOrNull { it != excluir && !st.enviados.contains(it) && !necesitaRevision(st, it) }

    /** El monto que se enseña: vacío para ruta (no trae cuota). */
    fun monto(d: Datos, k: String): String = if (d.esRuta(k)) "" else fmt(o(d.dato(k)["cuotaSemanal"], 0L))

    class Turno(val k: String, val abierto: Boolean, val insignia: String, val texto: String, val textoLargo: String)

    /** _smsTurno(): quién está en turno y qué dice su botón. */
    fun turno(st: Estado, d: Datos): Turno? {
        val ab = st.abiertoK
        val pendienteConfirmar = ab != null && ab.isNotEmpty() &&
            !st.enviados.contains(ab) && !necesitaRevision(st, ab) && enCola(st, d).contains(ab)
        if (pendienteConfirmar && ab != null) {
            val sig = proximo(st, d, ab)
            val nom = if (sig != null) o(d.dato(sig)["nombre"], "") else ""
            return Turno(ab, true, "WhatsApp abierto", "Ya lo mandé",
                if (sig != null) "Ya lo mandé · sigue " + s(nom) else "Ya lo mandé")
        }
        val k = proximo(st, d, null) ?: return null
        val c = d.dato(k)
        return Turno(k, false,
            if (d.esRuta(k)) "En turno · Ruta, sin cobro" else "En turno",
            "Mandar", "Mandar a " + s(o(c["nombre"], "")))
    }

    // ── El esquema ──────────────────────────────────────────────────

    private fun opciones(lista: List<Pair<String, String>>): List<Map<String, Any?>> =
        lista.map { linkedMapOf<String, Any?>("v" to it.first, "l" to it.second) }

    private fun etiquetaDe(lista: List<Pair<String, String>>, valor: String): String =
        lista.firstOrNull { it.first == valor }?.second ?: ""

    private fun nombreO(c: Map<String, Any?>): Any? = o(c["nombre"], "(sin nombre)")

    /** _smsCamposNativos(). */
    fun campos(st: Estado, d: Datos): List<Map<String, Any?>> {
        if (st.etapaPanel == "resumen") return camposResumen(st, d)

        val todos = d.pendientesHoy()
        val lista = visibles(st, d)
        val catalogo = catalogoZonas(d)
        val campos = ArrayList<Map<String, Any?>>()

        val elegidos = todos.filter { st.seleccion.contains(it.k) }
        val cola = enCola(st, d)
        val enviados = cola.count { st.enviados.contains(it) }
        val porRevisar = clavesRevisar(st, d)
        val eligiendo = st.etapaPanel == "eligiendo"

        val cN = if (eligiendo) elegidos.size else enviados
        val cT = if (eligiendo) todos.size else (if (elegidos.isNotEmpty()) elegidos.size else todos.size)
        campos.add(linkedMapOf(
            "tipo" to "dato", "grande" to true,
            "valor" to cN.toString(), "total" to "/$cT",
            "rotulo" to (if (eligiendo) "Elegidos" else "Enviados hoy"),
            "progreso" to (if (cT != 0) cN.toDouble() / cT else 0L),
            "progresoTono" to (if (eligiendo) "primario" else "exito"),
            "accion" to (if (eligiendo) "" else "smsVerEnviados"),
            "accionTexto" to (if (eligiendo) "" else (if (st.enviadosAbierto) "Cerrar ▴" else "Ver ▾")),
        ))

        if (!eligiendo && st.enviadosAbierto) {
            val hechas = cola.filter { st.enviados.contains(it) }.reversed()
            campos.add(linkedMapOf(
                "tipo" to "filas", "etiqueta" to "Enviados hoy", "conDerecha" to true,
                "vacio" to "Todavía no mandas ninguno.",
                "filas" to hechas.map { k ->
                    linkedMapOf<String, Any?>(
                        "titulo" to nombreO(d.dato(k)),
                        "sub" to o(st.horas[k], ""),
                        "derecha" to o(monto(d, k), "—"),
                    )
                },
            ))
            campos.add(linkedMapOf("tipo" to "boton", "clave" to "smsVerResumen", "texto" to "Resumen del día",
                "estilo" to "secundario"))
        }

        if (eligiendo) {
            if (catalogo.size > 1) {
                val f = st.filtroZonas
                campos.add(linkedMapOf(
                    "tipo" to "zonas", "etiqueta" to "Zonas", "accion" to "smsZonas",
                    "opciones" to catalogo, "valor" to f,
                    "resumen" to (if (f.isNotEmpty())
                        (if (f.size == 1) (if (f[0] == SIN_ZONA) "Sin zona" else f[0]) else f.size.toString() + " zonas")
                    else "Todas"),
                ))
            }

            campos.add(linkedMapOf(
                "tipo" to "casillas", "clave" to "clientes", "etiqueta" to "Pendientes",
                "vacio" to (if (st.filtroZonas.isNotEmpty()) "Ningún pendiente de hoy en esas zonas."
                    else "No hay clientes pendientes de cobro hoy."),
                "items" to lista.map { c ->
                    linkedMapOf<String, Any?>(
                        "v" to c.k,
                        "l" to nombreO(c.v),
                        "sub" to (if (c.origen == "ruta") "RUTA · " else "Hoy · ") + s(o(c.v["zona"], "Sin zona")),
                        "subTono" to (if (c.origen == "ruta") "info" else "apagado"),
                        "monto" to monto(d, c.k),
                        "marcado" to st.seleccion.contains(c.k),
                    )
                },
            ))

            if (lista.isNotEmpty()) {
                campos.add(linkedMapOf("tipo" to "boton", "clave" to "smsQuien", "estilo" to "secundario",
                    "texto" to "Quién escribe · " + (if (st.fuente == "ia") "IA" else "Plantilla") +
                        (if (st.quienAbierto) "  ▴" else "  ▾")))
                if (st.quienAbierto) {
                    campos.add(linkedMapOf("tipo" to "opciones", "clave" to "fuente", "accion" to "smsFuente",
                        "valor" to st.fuente,
                        "opciones" to listOf(
                            linkedMapOf("v" to "ia", "l" to "Generar con IA"),
                            linkedMapOf("v" to "plantilla", "l" to "Usar plantilla"),
                        )))
                    if (st.fuente == "plantilla") {
                        campos.add(linkedMapOf("tipo" to "texto", "clave" to "plantilla", "etiqueta" to "Plantilla",
                            "ayuda" to "Toca una variable para insertarla.",
                            "pista" to "Hola {nombre}, tu pago de {cuota}…",
                            "lineas" to 4L, "valor" to st.plantilla,
                            "variables" to opciones(VAR_CHIPS)))
                    }
                }

                if (st.fuente == "ia") {
                    val et = etiquetaDe(ETAPAS, st.etapa)
                    val to = etiquetaDe(TONOS, st.tono)
                    campos.add(linkedMapOf("tipo" to "boton", "clave" to "smsComo", "estilo" to "secundario",
                        "texto" to "Cómo suena · " + listOf(et, to).joinToString(" · ") +
                            (if (st.comoAbierto) "  ▴" else "  ▾")))
                    if (st.comoAbierto) {
                        campos.add(linkedMapOf("tipo" to "opciones", "clave" to "etapa", "etiqueta" to "Etapa",
                            "accion" to "smsEtapa", "valor" to st.etapa, "opciones" to opciones(ETAPAS)))
                        campos.add(linkedMapOf("tipo" to "opciones", "clave" to "tono", "etiqueta" to "Tono",
                            "accion" to "smsTono", "valor" to st.tono, "opciones" to opciones(TONOS)))
                    }
                }

                val faltan = elegidos.count { !v(st.mensajes[it.k]) }
                if (elegidos.isNotEmpty()) {
                    campos.add(linkedMapOf("tipo" to "boton", "clave" to "smsGenerar", "estilo" to "primario",
                        "texto" to (if (faltan != 0 && faltan < elegidos.size) "Generar los $faltan que faltan"
                            else "Generar ${elegidos.size} " + (if (elegidos.size == 1) "mensaje" else "mensajes"))))
                }
                if (cola.isNotEmpty()) {
                    campos.add(linkedMapOf("tipo" to "boton", "clave" to "smsVolverAMandar", "estilo" to "secundario",
                        "texto" to "Volver a mandar"))
                }
            }
            return campos
        }

        // ═══ MANDANDO ═══
        campos.add(linkedMapOf("tipo" to "dato", "etiqueta" to "Clientes elegidos",
            "valor" to "${elegidos.size} de ${todos.size}"))

        val sinMensaje = elegidos.count { !v(st.mensajes[it.k]) }
        if (sinMensaje != 0) {
            campos.add(linkedMapOf("tipo" to "dato", "etiqueta" to "Sin mensaje todavía", "valor" to sinMensaje.toString()))
            campos.add(linkedMapOf("tipo" to "boton", "clave" to "smsGenerar", "estilo" to "primario",
                "texto" to (if (sinMensaje == 1) "Generar el que falta" else "Generar los $sinMensaje que faltan")))
        }

        campos.add(linkedMapOf("tipo" to "boton", "clave" to "smsAbrirLista", "texto" to "Cambiar la selección",
            "estilo" to "secundario"))

        val turno = turno(st, d)
        if (turno != null) {
            val c = d.dato(turno.k)
            val ruta = d.esRuta(turno.k)
            campos.add(linkedMapOf(
                "tipo" to "mensajes", "clave" to "previa", "accionMarcar" to "smsMarcar",
                "items" to listOf(linkedMapOf<String, Any?>(
                    "v" to turno.k,
                    "l" to nombreO(c),
                    "sub" to s(o(c["telefono"], "sin teléfono")) + " · " + s(o(c["zona"], "Sin zona")),
                    "texto" to o(st.mensajes[turno.k], ""),
                    "estado" to (if (turno.abierto) "actual" else (if (ruta) "pendiente" else "actual")),
                    "insignia" to turno.insignia,
                    "monto" to (if (ruta) "" else monto(d, turno.k)),
                    "montoTono" to "primario",
                    "acciones" to listOf(
                        linkedMapOf("clave" to "smsGuardar", "texto" to "Guardar", "estilo" to "secundario"),
                        linkedMapOf("clave" to "smsEnviar", "texto" to turno.texto, "estilo" to "primario"),
                    ),
                    "pie" to "Mandar guarda lo escrito",
                )),
            ))
            campos.add(linkedMapOf("tipo" to "relevo", "clave" to "smsEnviar", "desde" to 230L, "texto" to turno.textoLargo))
        }

        if (porRevisar.isNotEmpty()) {
            campos.add(linkedMapOf(
                "tipo" to "mensajes", "clave" to "revisar", "accionMarcar" to "smsMarcar",
                "etiqueta" to "Necesita tu mano",
                "ayuda" to (if (porRevisar.size > REVISAR_MAX) "${porRevisar.size} en total. Se muestran $REVISAR_MAX." else ""),
                "items" to porRevisar.take(REVISAR_MAX).map { k ->
                    val c = d.dato(k)
                    linkedMapOf<String, Any?>(
                        "v" to k, "l" to nombreO(c),
                        "sub" to s(o(c["telefono"], "sin teléfono")) + " · " + s(o(c["zona"], "Sin zona")),
                        "texto" to o(st.mensajes[k], ""), "estado" to "error",
                        "insignia" to (if (st.estado[k] == "error") "Falló — escríbelo tú" else "Revisar antes de enviar"),
                        "monto" to monto(d, k), "montoTono" to "peligro",
                        "acciones" to listOf(linkedMapOf("clave" to "smsGuardar", "texto" to "Guardar", "estilo" to "primario")),
                        "pie" to "Al quedar bien vuelve al final de la cola",
                    )
                },
            ))
        }

        val enRevision = porRevisar.toHashSet()
        val resto = cola.filter { !st.enviados.contains(it) && it != turno?.k && !enRevision.contains(it) }
        val cobro = resto.filter { !d.esRuta(it) }
        val ruta = resto.filter { d.esRuta(it) }

        if (cobro.isNotEmpty()) {
            campos.add(linkedMapOf(
                "tipo" to "filas", "conDerecha" to true,
                "etiqueta" to "Siguientes · ${cobro.size}",
                "filas" to cobro.take(VENTANA).map { k ->
                    val c = d.dato(k)
                    linkedMapOf<String, Any?>("titulo" to nombreO(c),
                        "sub" to "Hoy · " + s(o(c["zona"], "Sin zona")),
                        "derecha" to monto(d, k))
                },
            ))
            if (cobro.size > VENTANA) {
                campos.add(linkedMapOf("tipo" to "dato", "etiqueta" to "En la cola",
                    "valor" to "${cobro.size - VENTANA} más"))
            }
        }

        if (ruta.isNotEmpty()) {
            campos.add(linkedMapOf(
                "tipo" to "filas", "conDerecha" to true,
                "etiqueta" to "Ruta de hoy · ${ruta.size}",
                "ayuda" to "Sin monto de cuota: el mensaje habla del saldo.",
                "filas" to ruta.take(VENTANA).map { k ->
                    val c = d.dato(k)
                    linkedMapOf<String, Any?>("titulo" to nombreO(c),
                        "sub" to s(o(c["zona"], "Sin zona")) + " · saldo " + fmt(saldo(d, k)),
                        "derecha" to "")
                },
            ))
        }

        if (turno == null && porRevisar.isEmpty()) {
            campos.add(linkedMapOf("tipo" to "boton", "clave" to "smsVerResumen", "estilo" to "primario",
                "texto" to "Ver el resumen del día"))
        }
        campos.add(linkedMapOf("tipo" to "boton", "clave" to "smsReiniciar", "texto" to "Reiniciar avance de hoy",
            "estilo" to "secundario",
            "confirmar" to "¿Reiniciar el avance de envío de hoy?\n\nLos mensajes generados se conservan; solo se desmarcan los que ya enviaste."))
        return campos
    }

    /** _smsCamposResumen(). */
    fun camposResumen(st: Estado, d: Datos): List<Map<String, Any?>> {
        val cola = enCola(st, d)
        val hechas = cola.filter { st.enviados.contains(it) }
        val porRevisar = clavesRevisar(st, d)
        val zonas = HashSet<Any?>()
        for (k in hechas) {
            val z = o(d.dato(k)["zona"], "Sin zona")
            zonas.add(if (z is Number) z.toDouble() else z)
        }
        val horas = hechas.map { st.horas[it] }.filter { v(it) }.sortedWith { a, b -> s(a).compareTo(s(b)) }
        val campos = ArrayList<Map<String, Any?>>()

        campos.add(linkedMapOf("tipo" to "dato", "grande" to true, "valor" to hechas.size.toString(),
            "total" to "/" + cola.size, "rotulo" to "Mensajes enviados",
            "progreso" to (if (cola.isNotEmpty()) hechas.size.toDouble() / cola.size else 0L), "progresoTono" to "exito"))

        if (horas.size > 1) {
            campos.add(linkedMapOf("tipo" to "dato", "etiqueta" to "Del primero al último",
                "valor" to s(horas[0]) + "–" + s(horas[horas.size - 1])))
        }
        campos.add(linkedMapOf("tipo" to "dato", "etiqueta" to "Zonas alcanzadas",
            "valor" to "${zonas.size} de ${catalogoZonas(d).size}"))
        campos.add(linkedMapOf("tipo" to "dato", "etiqueta" to "Sin mandar",
            "valor" to (cola.size - hechas.size).toString()))

        if (porRevisar.isNotEmpty()) {
            campos.add(linkedMapOf("tipo" to "filas", "etiqueta" to "Quedaron por revisar",
                "filas" to porRevisar.map { k ->
                    linkedMapOf<String, Any?>("titulo" to nombreO(d.dato(k)),
                        "sub" to (if (st.estado[k] == "error") "Falló la generación" else "Marcado por el revisor"))
                }))
        }

        campos.add(linkedMapOf("tipo" to "boton", "clave" to "smsCerrarResumen", "estilo" to "primario",
            "texto" to (if (hechas.size < cola.size) "Seguir mandando" else "Volver")))
        return campos
    }

    // ── Lo que llega de la pantalla ─────────────────────────────────

    /** Object.keys de un objeto de JS: los índices primero, de menor a mayor. */
    private fun clavesJs(m: Map<*, *>): List<String> = CarteraContrato.ordenDeObjetoJs(m.keys.map { it.toString() })

    /**
     * _smsIngerir(v): lo capturado en pantalla, de vuelta al estado. NO
     * guarda: quien llama guarda después (CentroEnvioNativo), igual que
     * el _smsGuardarProgreso() del final de la función de JS.
     */
    fun ingerir(st: Estado, d: Datos, valores: Map<String, Any?>) {
        val clientes = valores["clientes"]
        if (clientes is List<*>) {
            for (c in visibles(st, d)) st.seleccion.remove(c.k)
            for (k in clientes) if (k is String) st.seleccion.add(k)
        }
        (valores["fuente"] as? String)?.takeIf { it.isNotEmpty() }?.let { st.fuente = it }
        (valores["etapa"] as? String)?.takeIf { it.isNotEmpty() }?.let { st.etapa = it }
        (valores["tono"] as? String)?.takeIf { it.isNotEmpty() }?.let { st.tono = it }
        (valores["extension"] as? String)?.takeIf { it.isNotEmpty() }?.let { st.extension = it }
        (valores["plantilla"] as? String)?.let { st.plantilla = it }

        for ((claveTextos, claveEnviados) in listOf("previa" to "previaEnviados", "revisar" to "revisarEnviados")) {
            val textos = valores[claveTextos] as? Map<*, *> ?: continue
            val pintadas = clavesJs(textos)
            for (k in pintadas) {
                val t = s(o(textos[k], ""))
                st.mensajes[k] = t
                if (t.isNotEmpty() && st.estado[k] == "error") st.estado[k] = "pendiente"
            }
            val marcados = valores[claveEnviados]
            if (marcados is List<*>) {
                val set = marcados.toHashSet()
                for (k in pintadas) {
                    if (set.contains(k)) st.enviados.add(k) else st.enviados.remove(k)
                }
            }
        }
    }

    /** Qué hay que hacer después de una acción. */
    sealed class Efecto {
        /** Repintar el panel con esta franja de resultado. */
        class Repintar(val texto: String, val tono: String) : Efecto()
        object Generar : Efecto()
        object Enviar : Efecto()
        /** Clave que JS tampoco atendía: no pasa nada (solo se guardó lo capturado). */
        object Nada : Efecto()
    }

    /**
     * _smsAccionNativa(clave, valor, v) sin los efectos: ingiere, cambia el
     * estado y dice qué sigue. Quien llama guarda el avance después.
     */
    fun accion(st: Estado, d: Datos, clave: String, valor: String, valores: Map<String, Any?>): Efecto {
        val veniaEnRevisar = if (clave == "smsGuardar" && valor.isNotEmpty())
            (st.estado[valor] == "error" || necesitaRevision(st, valor)) else false

        ingerir(st, d, valores)

        return when (clave) {
            "smsZona", "smsFuente", "smsEtapa", "smsTono", "smsExtension" -> Efecto.Repintar("", "")
            "smsGenerar" -> Efecto.Generar
            "smsEnviar" -> Efecto.Enviar
            "smsZonas" -> {
                val lista = JsonPuro.leerONulo(if (valor.isEmpty()) "[]" else valor)
                st.filtroZonas = (lista as? List<*>)?.toList() ?: emptyList()
                Efecto.Repintar("", "")
            }
            "smsQuien" -> { st.quienAbierto = !st.quienAbierto; Efecto.Repintar("", "") }
            "smsComo" -> { st.comoAbierto = !st.comoAbierto; Efecto.Repintar("", "") }
            "smsVerEnviados" -> { st.enviadosAbierto = !st.enviadosAbierto; Efecto.Repintar("", "") }
            "smsVerResumen" -> {
                st.etapaPanel = "resumen"
                st.enviadosAbierto = false
                Efecto.Repintar("", "")
            }
            "smsCerrarResumen" -> {
                st.etapaPanel = if (proximo(st, d, null) != null || clavesRevisar(st, d).isNotEmpty()) "mandando" else "eligiendo"
                Efecto.Repintar("", "")
            }
            "smsGuardar" -> {
                if (veniaEnRevisar && !necesitaRevision(st, valor) && v(st.mensajes[valor])) {
                    st.estado[valor] = "pendiente"
                    st.orden = (st.orden.filter { it != valor } + valor).toMutableList()
                }
                Efecto.Repintar("", "")
            }
            "smsAbrirLista" -> { st.etapaPanel = "eligiendo"; Efecto.Repintar("", "") }
            "smsVolverAMandar" -> { st.etapaPanel = "mandando"; Efecto.Repintar("", "") }
            "smsMarcar" -> {
                if (st.abiertoK == valor && st.enviados.contains(valor)) st.abiertoK = null
                Efecto.Repintar("", "")
            }
            "smsReiniciar" -> {
                st.enviados.clear()
                st.abiertoK = null
                Efecto.Repintar("Avance reiniciado. Los mensajes generados siguen ahí.", "aviso")
            }
            else -> Efecto.Nada
        }
    }

    // ── Generar ─────────────────────────────────────────────────────

    sealed class Arranque {
        class Aviso(val texto: String, val tono: String, val soloFranja: Boolean) : Arranque()
        /** A generar: las claves en orden, la plantilla recortada y la tanda que las pide. */
        class Tanda(val claves: List<String>, val plantilla: String, val tanda: Int) : Arranque()
    }

    /** El principio de _smsGenerarNativo: validar y decidir qué se genera. */
    fun arrancarGeneracion(st: Estado, d: Datos): Arranque {
        if (st.generando) return Arranque.Aviso("Ya se están generando los mensajes. Espera a que termine.", "aviso", true)
        val base = if (st.etapaPanel == "mandando") d.pendientesHoy() else visibles(st, d)
        val seleccionados = base.map { it.k }.filter { st.seleccion.contains(it) }
        if (seleccionados.isEmpty()) return Arranque.Aviso("Selecciona al menos un cliente.", "error", false)
        val plantilla = Escrituras.recortarJs(st.plantilla)
        if (st.fuente == "plantilla" && plantilla.isEmpty()) return Arranque.Aviso("Escribe una plantilla primero.", "error", false)
        val faltan = seleccionados.filter { !v(st.mensajes[it]) }
        st.generando = true
        return Arranque.Tanda(if (faltan.isNotEmpty()) faltan else seleccionados, plantilla, st.tandaId)
    }

    /** La franja de avance de cada vuelta. */
    fun textoAvance(hechos: Int, total: Int): String = "Generando ${hechos + 1} de $total…"

    private val REGEX_CUOTA = Regex("429|quota|RESOURCE_EXHAUSTED|exhaust", RegexOption.IGNORE_CASE)
    private val REGEX_RED = Regex("network|fetch|timeout", RegexOption.IGNORE_CASE)

    /** ¿El (primer) motivo dice que se acabó la cuota? Entonces se frena la tanda. */
    fun esCuota(motivo: String): Boolean = REGEX_CUOTA.containsMatchIn(motivo)

    /** La espera tras un fallo por cuota: min(2 s × seguidos, 10 s). */
    fun esperaPorCuota(seguidos: Int): Long = Math.min(2000L * seguidos, 10000L)

    /** Uno que falló. */
    fun alFallarUno(st: Estado, k: String) {
        st.mensajes[k] = ""
        st.estado[k] = "error"
    }

    /**
     * El final de _smsGenerarTanda: el orden de la cola (sobre la jornada
     * SIN filtro), el panel pasa a mandar si salió alguno, y la franja.
     * Quien llama guarda después.
     */
    fun terminarTanda(st: Estado, d: Datos, ok: Int, fallidos: Int, motivo: String): Efecto.Repintar {
        st.orden = ordenarCola(d, d.pendientesHoy().map { it.k }.filter { st.seleccion.contains(it) && v(st.mensajes[it]) })
            .toMutableList()
        st.abiertoK = null
        if (ok != 0) st.etapaPanel = "mandando"
        val pista = when {
            esCuota(motivo) -> " Se agotó la cuota diaria de la IA, que es compartida entre los gestores. Usa una plantilla, o inténtalo mañana."
            REGEX_RED.containsMatchIn(motivo) -> " Parece que no hubo red. Revisa la señal y vuelve a generar."
            motivo.isNotEmpty() -> " Motivo: $motivo"
            else -> ""
        }
        return if (fallidos != 0) Efecto.Repintar("$ok mensajes listos. $fallidos fallaron.$pista", "aviso")
        else Efecto.Repintar("$ok mensajes listos. Revísalos y toca Enviar.", "ok")
    }

    /**
     * _smsAplicarPlantilla(texto, c). Cada `replace` de JS con su regla de
     * `$` en el texto de reemplazo ($$, $&, $`, $'), que un nombre podría traer.
     */
    fun aplicarPlantilla(texto: String, c: Map<String, Any?>): String {
        val pendientes = CarteraContrato.numeroJs(c["numeroPagos"]) - CarteraContrato.numeroJs(o(c["pagosRealizados"], 0L))
        val saldoPend = fmt(maxCero(pendientes * CarteraContrato.numeroJs(c["cuotaSemanal"])))
        var t = texto
        t = reemplazarJs(t, "{nombre}", s(o(c["nombre"], "")))
        t = reemplazarJs(t, "{cuota}", fmt(c["cuotaSemanal"]))
        t = reemplazarJs(t, "{diaPago}", s(o(c["diaPago"], "")))
        t = reemplazarJs(t, "{saldoPend}", saldoPend)
        t = reemplazarJs(t, "{pagosHechos}", s(o(c["pagosRealizados"], 0L)))
        t = reemplazarJs(t, "{numeroPagos}", s(o(c["numeroPagos"], 0L)))
        return t
    }

    /** `texto.replace(/patrón literal/g, reemplazo)` con GetSubstitution sin grupos. */
    fun reemplazarJs(texto: String, patron: String, reemplazo: String): String {
        if (patron.isEmpty()) return texto
        val sb = StringBuilder()
        var desde = 0
        while (true) {
            val i = texto.indexOf(patron, desde)
            if (i < 0) break
            sb.append(texto, desde, i)
            var j = 0
            while (j < reemplazo.length) {
                val ch = reemplazo[j]
                if (ch == '$' && j + 1 < reemplazo.length) {
                    when (reemplazo[j + 1]) {
                        '$' -> { sb.append('$'); j += 2; continue }
                        '&' -> { sb.append(patron); j += 2; continue }
                        '`' -> { sb.append(texto, 0, i); j += 2; continue }
                        '\'' -> { sb.append(texto, i + patron.length, texto.length); j += 2; continue }
                    }
                }
                sb.append(ch)
                j++
            }
            desde = i + patron.length
        }
        sb.append(texto, desde, texto.length)
        return sb.toString()
    }

    // ── Enviar ──────────────────────────────────────────────────────

    sealed class Envio {
        /** `guardar`: JS guardaba el avance antes de avisar (en «revisar» no). */
        class Aviso(val texto: String, val tono: String, val guardar: Boolean) : Envio()
        /** Abrir WhatsApp de `k` con `telefono` (ya con el 52) y `texto`. */
        class Abrir(val k: String, val telefono: String, val texto: String, val nombre: Any?) : Envio()
    }

    /** _smsEnviarNativo() hasta el Intent. Si devuelve Aviso con `guardar`, quien llama guarda. */
    fun decidirEnvio(st: Estado, d: Datos): Envio {
        val ab = st.abiertoK
        if (ab != null && ab.isNotEmpty() && !st.enviados.contains(ab)) {
            st.enviados.add(ab)
            st.abiertoK = null
        }
        val k = proximo(st, d, null) ?: return Envio.Aviso("Terminaste todos los envíos de hoy.", "ok", true)
        val c = d.dato(k)
        val tel = s(o(c["telefono"], "")).filter { it in '0'..'9' }
        if (tel.isEmpty()) {
            st.enviados.add(k)
            return Envio.Aviso(s(o(c["nombre"], "Ese cliente")) + " no tiene teléfono: se saltó.", "error", true)
        }
        if (necesitaRevision(st, k)) {
            return Envio.Aviso("El mensaje de " + s(o(c["nombre"], "ese cliente")) + " está marcado para revisar. " +
                "Corrígelo en su tarjeta y borra la marca del inicio, o márcalo a mano para saltarlo.", "error", false)
        }
        return Envio.Abrir(k, "52$tel", s(o(st.mensajes[k], "")), c["nombre"])
    }

    /** WhatsApp sí abrió: queda en turno hasta que se confirme. Quien llama guarda. */
    fun alAbrirWhatsapp(st: Estado, k: String, nombre: Any?, hora: String): Efecto.Repintar {
        st.abiertoK = k
        st.horas[k] = hora
        return Efecto.Repintar("Se abrió WhatsApp de " + s(o(nombre, "")) + ". Al volver, toca el botón para marcarlo y seguir.", "")
    }

    /** No abrió: nada se marca, sigue pendiente (y NO se guarda, igual que JS). */
    fun alFallarWhatsapp(st: Estado, nombre: Any?, motivo: String): Efecto.Repintar {
        st.abiertoK = null
        return Efecto.Repintar("No se pudo abrir WhatsApp de " + s(o(nombre, "ese cliente")) + ": " +
            (motivo.ifEmpty { "error" }) + ". Sigue pendiente.", "error")
    }

    /** `toLocaleTimeString('es-MX', {hour:'2-digit', minute:'2-digit', hour12:false})`. */
    fun horaDe(ahoraMs: Long): String {
        val cal = Calendar.getInstance()
        cal.timeInMillis = ahoraMs
        return String.format(java.util.Locale.ROOT, "%02d:%02d", cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE))
    }

    // ── La secuencia de cada acción ─────────────────────────────────

    /**
     * Lo que el Centro de envío necesita de fuera. CentroEnvioNativo lo
     * implementa con Android (PrefsNativas, el panel, armar-prompt,
     * WhatsApp); CentroEnvioTest, con grabadoras. Así la prueba recorre la
     * MISMA secuencia que corre el teléfono: qué se guarda, cuándo y qué
     * franja sale.
     */
    interface Mundo {
        /** La cartera de este momento (window.DB y new Date()). */
        fun datos(): Datos
        /** _smsGuardarProgreso(): escribe avanceJson(st) en `smsProgreso_<hoy>`. */
        fun guardar(st: Estado)
        /** window._ajRepintarPanel(texto, tono). */
        fun repintar(texto: String, tono: String)
        /** window._ajAvisoRapido(texto, tono): solo la franja. */
        fun avisoRapido(texto: String, tono: String)
        /** Correr la tanda: en el teléfono en su propio hilo; en la prueba, aquí mismo. */
        fun lanzarTanda(t: Arranque.Tanda)
        /** Un mensaje con IA para `c` (armar-prompt). Lanza con el motivo si no hay. */
        fun generarIA(k: String, c: Map<String, Any?>): String
        /** La espera tras un 429. */
        fun dormir(ms: Long)
        /** Abrir WhatsApp. null = abrió; si no, el motivo. */
        fun abrirWhatsapp(telefono: String, texto: String): String?

        /** v445 · Se le abrió WhatsApp a `k` con su mensaje (para la marca de hoy en Clientes). */
        fun alEnviado(k: String) {}
        fun ahora(): Long
    }

    /**
     * _smsAccionNativa(clave, valor, v) completa. Quien llama la corre con
     * el candado del estado tomado (synchronized(st)): la tanda de generar
     * suelta el candado solo mientras espera a la red, que es justo donde
     * JS soltaba el hilo (los `await`).
     */
    fun ejecutarAccion(st: Estado, clave: String, valor: String, valores: Map<String, Any?>, m: Mundo) {
        val ef = accion(st, m.datos(), clave, valor, valores)
        // _smsIngerir guarda siempre; las ramas que cambian lo guardado
        // (Guardar, Marcar, Reiniciar) vuelven a guardar. Guardar una vez
        // al final deja en disco lo mismo.
        m.guardar(st)
        when (ef) {
            is Efecto.Repintar -> m.repintar(ef.texto, ef.tono)
            is Efecto.Generar -> generar(st, m)
            is Efecto.Enviar -> enviar(st, m)
            is Efecto.Nada -> Unit
        }
    }

    /** _smsGenerarNativo(). */
    fun generar(st: Estado, m: Mundo) {
        when (val a = arrancarGeneracion(st, m.datos())) {
            is Arranque.Aviso -> if (a.soloFranja) m.avisoRapido(a.texto, a.tono) else m.repintar(a.texto, a.tono)
            is Arranque.Tanda -> m.lanzarTanda(a)
        }
    }

    /**
     * _smsGenerarTanda(seleccionados, plantilla). Toma y suelta el candado
     * del estado por su cuenta: la llamada a la IA va FUERA. Devuelve
     * false si la tanda quedó invalidada (se reabrió el panel): ahí no
     * se toca el orden ni se repinta, igual que el `return` de JS.
     */
    fun correrTanda(st: Estado, t: Arranque.Tanda, m: Mundo): Boolean {
        var ok = 0
        var fallidos = 0
        var motivo = ""
        var seguidos429 = 0
        try {
            for (k in t.claves) {
                // null = invalidada; Pair(null, _) = ya no está en la cartera.
                val turno: Pair<Map<String, Any?>?, Boolean>? = synchronized(st) {
                    if (t.tanda != st.tandaId) {
                        null
                    } else {
                        val cli = m.datos().db[k]
                        if (cli != null) m.avisoRapido(textoAvance(ok + fallidos, t.claves.size), "aviso")
                        Pair(cli, st.fuente == "ia")
                    }
                }
                if (turno == null) return false
                val c = turno.first ?: continue
                val conIA = turno.second
                var texto: String? = null
                var error: String? = null
                try {
                    texto = if (conIA) m.generarIA(k, c) else aplicarPlantilla(t.plantilla, c)
                } catch (e: Throwable) {
                    error = e.message?.takeIf { it.isNotEmpty() } ?: "error"
                }
                var espera = 0L
                synchronized(st) {
                    if (texto != null) {
                        // v421: al almacén de AHORA aunque el panel se haya
                        // reabierto durante la espera (antes se perdía, como en JS).
                        st.mensajes[k] = texto
                        st.estado[k] = "pendiente"
                        ok++
                        seguidos429 = 0
                    } else {
                        alFallarUno(st, k)
                        fallidos++
                        if (motivo.isEmpty()) motivo = error ?: "error"
                        if (esCuota(motivo)) {
                            seguidos429++
                            espera = esperaPorCuota(seguidos429)
                        }
                    }
                }
                if (espera > 0) m.dormir(espera)
                synchronized(st) { m.guardar(st) }
            }
            synchronized(st) {
                val r = terminarTanda(st, m.datos(), ok, fallidos, motivo)
                m.guardar(st)
                m.repintar(r.texto, r.tono)
            }
            return true
        } finally {
            // El `finally` de _smsGenerarNativo: se apaga aunque la tanda
            // haya quedado invalidada (en JS también).
            synchronized(st) { st.generando = false }
        }
    }

    /** _smsEnviarNativo() completo. */
    fun enviar(st: Estado, m: Mundo) {
        when (val e = decidirEnvio(st, m.datos())) {
            is Envio.Aviso -> {
                if (e.guardar) m.guardar(st)
                m.repintar(e.texto, e.tono)
            }
            is Envio.Abrir -> {
                val error = m.abrirWhatsapp(e.telefono, e.texto)
                if (error == null) {
                    m.alEnviado(e.k)
                    val r = alAbrirWhatsapp(st, e.k, e.nombre, horaDe(m.ahora()))
                    m.guardar(st)
                    m.repintar(r.texto, r.tono)
                } else {
                    val r = alFallarWhatsapp(st, e.nombre, error)
                    m.repintar(r.texto, r.tono)
                }
            }
        }
    }

    // ── El avance guardado ──────────────────────────────────────────

    /** `'smsProgreso_' + new Date().toLocaleDateString('es-MX')`. */
    fun claveAvance(ahoraMs: Long): String = PREFIJO_AVANCE + HoyContrato.fechaDelHistorial(ahoraMs)

    /** Un objeto de JS en el orden de Object.keys, listo para JSON.stringify. */
    fun objetoJs(m: Map<String, Any?>): Map<String, Any?> {
        val out = LinkedHashMap<String, Any?>()
        for (k in CarteraContrato.ordenDeObjetoJs(m.keys)) out[k] = m[k]
        return out
    }

    /** _smsGuardarProgreso(): el JSON exacto que va a `smsProgreso_<fecha>`. */
    fun avanceJson(st: Estado): String {
        val o = LinkedHashMap<String, Any?>()
        o["seleccion"] = st.seleccion.toList()
        o["mensajes"] = objetoJs(st.mensajes)
        o["estado"] = objetoJs(st.estado)
        o["enviados"] = st.enviados.toList()
        o["orden"] = st.orden.toList()
        o["abiertoK"] = st.abiertoK
        o["etapa"] = st.etapa
        o["tono"] = st.tono
        o["extension"] = st.extension
        o["fuente"] = st.fuente
        o["horas"] = objetoJs(st.horas)
        o["plantilla"] = st.plantilla
        return JsonPuro.escribir(o)
    }

    private fun textoO(x: Any?, def: String): String = if (x is String && x.isNotEmpty()) x else def

    /**
     * _smsCargarProgreso() con lo que había en disco. Lo de memoria gana en
     * lo ya generado; el orden, el turno y las opciones vienen del disco.
     * Devuelve si quedaron mensajes. `crudo` null o roto = false sin tocar nada.
     */
    fun cargarAvance(st: Estado, crudo: String?): Boolean {
        if (crudo == null) return false
        // JSON.parse que falla o da null: JS sale por el catch sin tocar
        // nada. Cualquier otro valor que no sea objeto sigue como `{}`.
        val d: Map<*, *> = when (val x = JsonPuro.leerONulo(crudo)) {
            null -> return false
            is Map<*, *> -> x
            else -> emptyMap<Any?, Any?>()
        }

        fun fundir(destino: LinkedHashMap<String, Any?>, disco: Any?) {
            val deDisco = disco as? Map<*, *>
            val nuevo = LinkedHashMap<String, Any?>()
            if (deDisco != null) for (k in clavesJs(deDisco)) nuevo[k] = deDisco[k]
            for ((k, x) in destino) nuevo[k] = x
            destino.clear()
            destino.putAll(nuevo)
        }
        fundir(st.mensajes, d["mensajes"])
        fundir(st.estado, d["estado"])

        if (st.seleccion.isEmpty()) {
            (d["seleccion"] as? List<*>)?.forEach { if (it is String) st.seleccion.add(it) }
        }
        val env = LinkedHashSet<String>()
        (d["enviados"] as? List<*>)?.forEach { if (it is String) env.add(it) }
        env.addAll(st.enviados)
        st.enviados.clear()
        st.enviados.addAll(env)

        st.orden = ((d["orden"] as? List<*>)?.filterIsInstance<String>() ?: emptyList()).toMutableList()
        st.abiertoK = (d["abiertoK"] as? String)?.takeIf { it.isNotEmpty() }
        st.etapa = textoO(d["etapa"], "visita")
        st.tono = textoO(d["tono"], "formal")
        st.extension = textoO(d["extension"], "normal")
        st.fuente = textoO(d["fuente"], "ia")
        st.plantilla = textoO(d["plantilla"], "")
        fundir(st.horas, d["horas"])
        return st.mensajes.isNotEmpty()
    }

    /**
     * _smsPrepararNativo(): lo que pasa al abrir el panel. Invalida la
     * tanda anterior, funde memoria y disco, y abre en MANDAR si ya hay
     * mensajes o en ELEGIR si no.
     */
    fun preparar(st: Estado, crudoDisco: String?) {
        st.tandaId++
        st.generando = false
        val habiaEnMemoria = st.mensajes.isNotEmpty() || st.seleccion.isNotEmpty()
        val habiaEnDisco = cargarAvance(st, crudoDisco)
        if (!(habiaEnDisco || habiaEnMemoria)) {
            st.seleccion.clear()
            st.mensajes.clear()
            st.estado.clear()
            st.enviados.clear()
            st.orden = ArrayList()
            st.abiertoK = null
        }
        st.filtroZonas = emptyList()
        st.etapaPanel = if (st.mensajes.isNotEmpty()) "mandando" else "eligiendo"
        st.quienAbierto = false
        st.comoAbierto = false
        st.enviadosAbierto = false
    }

    /**
     * v421 · «Cambiar de gestor» sin WebView: el proceso sigue vivo y este
     * estado (las variables del módulo de JS) traía la selección, los
     * mensajes y el turno de la cartera ANTERIOR, que el siguiente guardado
     * volvía a escribir en `smsProgreso_`. En JS esto lo hacía la recarga de
     * la página. Queda como recién cargado; la tanda que corra, invalidada.
     */
    fun olvidar(st: Estado) {
        st.tandaId++
        st.generando = false
        st.seleccion.clear()
        st.fuente = "ia"
        st.etapa = "visita"
        st.tono = "formal"
        st.extension = "normal"
        st.mensajes.clear()
        st.estado.clear()
        st.enviados.clear()
        st.orden = ArrayList()
        st.abiertoK = null
        st.filtroZonas = emptyList()
        st.etapaPanel = "eligiendo"
        st.horas.clear()
        st.quienAbierto = false
        st.comoAbierto = false
        st.enviadosAbierto = false
        st.plantilla = ""
    }

    /** _ajSubEnvio(): el subtítulo de la fila, con el avance de hoy. */
    fun subtituloFila(crudoDisco: String?): String {
        val d = JsonPuro.leerONulo(crudoDisco) as? Map<*, *>
        if (d != null) {
            val orden = d["orden"] as? List<*> ?: emptyList<Any?>()
            val enviados = d["enviados"] as? List<*> ?: emptyList<Any?>()
            if (orden.isNotEmpty()) {
                val hechos = orden.count { k -> enviados.any { CarteraContrato.igualEstrictoJs(it, k) } }
                return if (hechos >= orden.size) "Listo: ${orden.size} enviados hoy"
                else "Avance de hoy: $hechos de ${orden.size} enviados"
            }
        }
        return "Genera y envía los pendientes de hoy, uno por uno"
    }
}
