package mx.controla.convau

import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * PendientesContrato — la campana, el panel del día, los pendientes de
 * un cliente y los avisos de compromisos, armados del lado nativo (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Port de www/compromisos.js, de lo que arma lo que se ve:
 *
 *   refrescarCampana()   → setPendientes({ n, panelJson })        campana()
 *   _datosFicha(k)       → abrir/actualizarPendientesCliente       cliente()
 *   reprogramarAvisos()  → los avisos de LocalNotifications        avisos()
 *
 * con todo lo que usan: pendientesDeHoy, resueltosDeHoy, abiertosDe,
 * historialDe, _futuros, _orden, estaVencido, fechaLegible, hoyStr,
 * money, _itemPanel, _itemFicha, _cuandoAvisar, _textoAviso e _idAviso.
 *
 * Cada una es PURA: (el nodo /compromisos tal como lo da
 * DataSnapshot.value, la cartera cruda, el instante, la zona) → el
 * mismo árbol que JS mete en su JSON. La compara Espejos en el teléfono
 * (EspejoPendientes) y, con la compuerta abierta, es lo que pinta
 * Kotlin (PendientesDirectos) y lo que programa AvisosCompromisos.
 *
 * ─────────────────────────────────────────────────────────────────
 * JS AL PIE DE LA LETRA, CON SUS RAREZAS
 * ─────────────────────────────────────────────────────────────────
 * La regla de FichaContrato: se copia lo que JS HACE. Unas cuantas que
 * muerden y que aquí se reproducen a propósito:
 *
 *   · `{ key: k, ...t[k] }`: un compromiso con un campo propio `key`
 *     TAPA la clave de Firebase. JS lo pinta con esa `key` y los botones
 *     del panel escriben en compromisos/<esa key>, no en la suya.
 *   · Un tipo desconocido se ROTULA «Compromiso de pago» en el panel,
 *     pero su aviso usa la rama de la nota.
 *   · Una fecha fuera del rango de Date (año 300000) no se descarta en
 *     JS: llega a LocalNotifications con la fecha inválida. Aquí sale
 *     `at` null (JSON.stringify de NaN) y AvisosCompromisos la salta.
 *
 * CORREGIDO EN LA v421, EN LOS DOS LADOS A LA VEZ (antes se copiaba):
 *
 *   · Una `fecha` que no es texto (un número, un objeto) hacía que
 *     fechaLegible lanzara TypeError: la campana se quedaba con lo de
 *     antes (JS mandaba panelJson vacío) y los pendientes del cliente no
 *     abrían. Ahora se lee como su texto (`String(fecha)`), y una fecha
 *     que no da un día se enseña como está guardada en vez de
 *     «undefined undefined undefined». `lanza` ya no sale de aquí.
 *   · El aviso de un pago cuyo monto no es número decía «Se comprometió
 *     a pagar hoy · . Verifica si entró.»; ahora va sin el « · ».
 *
 * ─────────────────────────────────────────────────────────────────
 * EL ORDEN: Object.keys Y localeCompare
 * ─────────────────────────────────────────────────────────────────
 *  · El SDK de Android entrega el nodo como HashMap, SIN orden. JS lo
 *    recorre en el de Object.keys(snap.val()): primero las claves que
 *    son índice de arreglo, de menor a mayor, y luego las demás en el
 *    orden de Firebase (nameCompare). Con sort estable, ese orden decide
 *    los empates (dos pendientes del mismo día sin hora).
 *  · `_orden(a).localeCompare(_orden(b))` usa la colación de la ICU del
 *    WebView. Se usa HoyContrato.compararEs, derivada de la ICU y
 *    medida contra localeCompare. Si una clave de orden trae un carácter
 *    fuera de esa tabla, el armado sale INCIERTO: no se compara y Kotlin
 *    no pinta (la pantalla se queda con JS). En los avisos el orden solo
 *    decide entre dos compromisos con el mismo id, así que ahí no.
 *
 * ─────────────────────────────────────────────────────────────────
 * FECHAS: A MANO (CLAUDE.md §7)
 * ─────────────────────────────────────────────────────────────────
 * El Date de JS, reproducido con aritmética de días (calendario
 * gregoriano proléptico) y TimeZone.getOffset: hoyStr y «mañana»,
 * `new Date(a, m-1, d)` y `new Date(a, m-1, d, hh, mm)` con la regla del
 * año 0–99, el tope de V8 y el cambio de horario como V8 (la hora que no
 * existe usa la zona de antes del salto; la que existe dos veces, la
 * primera), y `new Date(cerradoEn)` para el ISO que escribe la app. Un
 * cerradoEn que no es ISO sale INCIERTO (el lector viejo de V8 no se
 * reproduce). La zona es parámetro para probar Monterrey, UTC y
 * Matamoros; en el teléfono es la del sistema, la misma del WebView.
 *
 * Kotlin puro, sin Android ni org.json: lo prueban PendientesContratoTest
 * en el CI y herramientas/espejo-pendientes.mjs, que lo transcribe a JS
 * y lo compara contra compromisos.js ejecutado de verdad.
 */
object PendientesContrato {

    const val TITULO_PANEL = "Campana y pendientes del día"
    const val TITULO_CLIENTE = "Pendientes del cliente"
    const val TITULO_AVISOS = "Avisos de compromisos"

    /** compromisos.js — ESTADOS, en el mismo orden. */
    val ESTADOS = listOf("pendiente", "cumplido", "incumplido", "vencido")

    private val DIAS = arrayOf("Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado")
    private val MESES = arrayOf("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")

    /** Algo que este port no reproduce exacto: no se compara y Kotlin no pinta. */
    private class Incierto(motivo: String) : RuntimeException(motivo)

    /**
     * Lo que sale de armar. `arbol` null con `incierto` (no se sabe
     * reproducir) o con `lanza` (JS lanzaría y no mandaría nada). v421:
     * `lanza` ya no sale nunca (lo único que hacía lanzar a JS era una
     * fecha que no es texto); se conserva para quien lo lee.
     */
    class Resultado(val arbol: Any?, val incierto: String?, val lanza: String?)

    // ── Las tres puertas ────────────────────────────────────────────

    /**
     * refrescarCampana(): {n, panel}. `panel` es lo que va en panelJson.
     * Hasta la v420 salía null cuando JS lanzaba al armarlo (una fecha que
     * no es texto) y mandaba panelJson vacío; desde la v421 ya no lanza.
     */
    fun campana(
        valor: Any?, clientes: List<Pair<String, Map<String, Any?>>>, ahoraMs: Long,
        zona: TimeZone = TimeZone.getDefault()
    ): Resultado {
        return try {
            val r = Reloj(ahoraMs, zona)
            val regs = registros(valor)
            val cli = mapaDeClientes(clientes)
            val abiertos = pendientesDeHoy(regs, r, true)
            val n = abiertos.size
            val panel = LinkedHashMap<String, Any?>()
            panel["n"] = n
            panel["abiertos"] = abiertos.map { itemPanel(it, cli, r) }
            panel["resueltos"] = resueltosDeHoy(regs, r).map { itemPanel(it, cli, r) }
            val arbol = LinkedHashMap<String, Any?>()
            arbol["n"] = n
            arbol["panel"] = panel
            Resultado(arbol, null, null)
        } catch (e: Incierto) {
            Resultado(null, e.message ?: "incierto", null)
        }
    }

    /** _datosFicha(clienteKey): lo que JS manda como datosJson. */
    fun cliente(
        valor: Any?, clientes: List<Pair<String, Map<String, Any?>>>, clienteKey: String, ahoraMs: Long,
        zona: TimeZone = TimeZone.getDefault()
    ): Resultado {
        return try {
            val r = Reloj(ahoraMs, zona)
            val regs = registros(valor)
            val c = mapaDeClientes(clientes)[clienteKey] ?: emptyMap<String, Any?>()
            val datos = LinkedHashMap<String, Any?>()
            datos["clienteKey"] = clienteKey
            datos["nombre"] = o(c["nombre"], "Cliente")
            datos["abiertos"] = abiertosDe(regs, clienteKey, r).map { itemFicha(it, r) }
            datos["cerrados"] = historialDe(regs, clienteKey).filter { it["estado"] != "pendiente" }.take(10).map { itemFicha(it, r) }
            Resultado(datos, null, null)
        } catch (e: Incierto) {
            Resultado(null, e.message ?: "incierto", null)
        }
    }

    /**
     * reprogramarAvisos(): los avisos que JS pondría en debenExistir, por
     * id (como texto, igual que las claves de un objeto JSON):
     * {id, title, body, at, cmpKey}. `at` null es la fecha inválida.
     */
    fun avisos(
        valor: Any?, clientes: List<Pair<String, Map<String, Any?>>>, ahoraMs: Long,
        zona: TimeZone = TimeZone.getDefault()
    ): Resultado {
        return try {
            val r = Reloj(ahoraMs, zona)
            val regs = registros(valor)
            val cli = mapaDeClientes(clientes)
            val out = LinkedHashMap<String, Any?>()
            for (c in pendientesDeHoy(regs, r, false) + futuros(regs, r)) {
                val at = cuandoAvisar(c, zona) ?: continue
                // Lo que ya pasó no se programa. Una fecha inválida (NaN)
                // SÍ pasa, como en JS (`NaN <= ahora` es false).
                if (!at.isNaN() && at <= ahoraMs.toDouble()) continue
                val id = idAviso(c.key)
                val cl = clienteDe(cli, c["clienteKey"])
                val a = LinkedHashMap<String, Any?>()
                a["id"] = id
                a["title"] = o(cl["nombre"], "Cliente")
                a["body"] = cuerpoAviso(c)
                a["at"] = if (at.isNaN()) null else at.toLong()
                a["cmpKey"] = c.key
                // Map.set de JS: si el id ya estaba, conserva su lugar y cambia el valor.
                out[id.toString()] = a
            }
            Resultado(out, null, null)
        } catch (e: Incierto) {
            Resultado(null, e.message ?: "incierto", null)
        }
    }

    // ── La compuerta, pura ──────────────────────────────────────────

    /**
     * ¿Puede Kotlin pintar la campana o un panel sin JS? null = sí. Si
     * no, el motivo que sale en Ajustes → Permisos. Mismo criterio que
     * CarteraContrato.motivoCompuertaCerrada.
     */
    fun motivoCompuerta(
        interruptor: Boolean, espejoActivo: Boolean, hayDatos: Boolean, mismoGestor: Boolean,
        identicas: Int, difieren: Int, errores: Int,
        ultimoComparable: Boolean, ultimoIdentico: Boolean
    ): String? = when {
        !interruptor -> "interruptor apagado (PendientesDirectos.DIRECTO)"
        !espejoActivo -> "espejo apagado"
        !hayDatos -> "el lado nativo aún no lee compromisos y cartera"
        difieren > 0 -> "el espejo encontró una diferencia en esta sesión"
        errores > 0 -> "el espejo tuvo un error en esta sesión"
        identicas == 0 -> "el espejo aún no confirma ninguna comparación en esta sesión"
        !mismoGestor -> "la última comparación idéntica fue con otro gestor"
        !ultimoComparable -> "lo último no se pudo comparar"
        !ultimoIdentico -> "la última comparación está por confirmarse"
        else -> null
    }

    /** ¿Tiene Kotlin los avisos de compromisos? null = sí. */
    fun motivoAvisosSinKotlin(activo: Boolean, interruptorConocido: Boolean, hayDatos: Boolean): String? = when {
        !activo -> "AvisosCompromisos.ACTIVO apagado"
        !interruptorConocido -> "JS aún no le pasa el interruptor de Ajustes → Avisos"
        !hayDatos -> "el lado nativo aún no lee compromisos y cartera"
        else -> null
    }

    // ── Los compromisos, en el orden de JS ──────────────────────────

    /** `{ key: k, ...t[k] }`. Solo un objeto pasa los filtros de JS. */
    private class Cmp(val clave: String, val d: Map<*, *>) {
        /** La `key` de un campo propio tapa la de Firebase (el spread va después). */
        val key: Any? get() = if (d.containsKey("key")) d["key"] else clave
        operator fun get(campo: String): Any? = d[campo]
    }

    /**
     * Object.keys(snap.val() || {}). Un valor que no es objeto (texto,
     * número, lista) nunca pasa ningún filtro de compromisos.js: se deja
     * fuera desde aquí.
     */
    private fun registros(valor: Any?): List<Cmp> = when (valor) {
        is Map<*, *> -> valor.keys.map { it.toString() }.sortedWith(ORDEN_OBJECT_KEYS)
            .mapNotNull { k -> (valor[k] as? Map<*, *>)?.let { Cmp(k, it) } }
        // Un nodo con claves 0,1,2… llega como lista (con null en los
        // huecos, que Object.keys de JS salta).
        is List<*> -> valor.withIndex().mapNotNull { (i, v) -> (v as? Map<*, *>)?.let { Cmp(i.toString(), it) } }
        else -> emptyList()
    }

    private fun mapaDeClientes(clientes: List<Pair<String, Map<String, Any?>>>): Map<String, Map<String, Any?>> {
        val m = HashMap<String, Map<String, Any?>>(clientes.size * 2)
        for ((k, v) in clientes) m[k] = v
        return m
    }

    /** `(window.DB || {})[clienteKey] || {}`: la clave pasa por String(). */
    private fun clienteDe(cli: Map<String, Map<String, Any?>>, clienteKey: Any?): Map<String, Any?> =
        cli[FichaContrato.texto(clienteKey)] ?: emptyMap()

    /** `_orden(x)`: fecha + hora, y los sin hora al final de su día. */
    private fun orden(c: Cmp): String =
        textoO(c["fecha"]) + (if (verdadero(c["hora"])) FichaContrato.texto(c["hora"]) else "99:99")

    /** `sort((a, b) => clave(a).localeCompare(clave(b)))`, estable como el de V8. */
    private fun ordenarPor(lista: List<Cmp>, estricto: Boolean, clave: (Cmp) -> String): List<Cmp> {
        if (lista.size < 2) return lista
        val claves = HashMap<Cmp, String>(lista.size * 2)
        for (c in lista) {
            val k = clave(c)
            if (estricto) exigirTabla(k)
            claves[c] = k
        }
        return lista.sortedWith { a, b -> HoyContrato.compararEs(claves[a]!!, claves[b]!!) }
    }

    /**
     * HoyContrato.compararEs pone un carácter fuera de su tabla después de
     * todas las letras; la ICU no. Así se sabe si lo está: un carácter de
     * la tabla va antes que "z" seguida de uno de fuera.
     */
    private fun exigirTabla(s: String) {
        for (ch in s) {
            if (HoyContrato.compararEs(ch.toString(), "z￿") >= 0) {
                throw Incierto("orden con un carácter que la tabla de la ICU no trae: U+" +
                    Integer.toHexString(ch.code).uppercase().padStart(4, '0'))
            }
        }
    }

    /** abiertosDe(clienteKey). */
    private fun abiertosDe(regs: List<Cmp>, clienteKey: String, r: Reloj): List<Cmp> =
        ordenarPor(regs.filter { it["clienteKey"] == clienteKey && it["estado"] == "pendiente" }, true) { orden(it) }

    /** historialDe(clienteKey): del más reciente al más viejo por creadoEn. */
    private fun historialDe(regs: List<Cmp>, clienteKey: String): List<Cmp> {
        val lista = regs.filter { it["clienteKey"] == clienteKey }
        if (lista.size < 2) return lista
        for (c in lista) exigirTabla(textoO(c["creadoEn"]))
        return lista.sortedWith { a, b -> HoyContrato.compararEs(textoO(b["creadoEn"]), textoO(a["creadoEn"])) }
    }

    /** pendientesDeHoy(): abiertos de hoy y los que se pasaron. */
    private fun pendientesDeHoy(regs: List<Cmp>, r: Reloj, estricto: Boolean): List<Cmp> =
        ordenarPor(regs.filter { it["estado"] == "pendiente" && textoO(it["fecha"]) <= r.hoy }, estricto) { orden(it) }

    /** _futuros(): abiertos de días que vienen, sin ordenar. */
    private fun futuros(regs: List<Cmp>, r: Reloj): List<Cmp> =
        regs.filter { it["estado"] == "pendiente" && textoO(it["fecha"]) > r.hoy }

    /**
     * resueltosDeHoy(): cerrados HOY según la fecha LOCAL de cerradoEn.
     * Del más reciente al más viejo.
     */
    private fun resueltosDeHoy(regs: List<Cmp>, r: Reloj): List<Cmp> {
        val lista = regs.filter {
            if (it["estado"] == "pendiente" || !verdadero(it["cerradoEn"])) return@filter false
            val t = instante(it["cerradoEn"], r.zona)
            if (t.isNaN()) return@filter false
            fechaTexto(camposLocales(t, r.zona)) == r.hoy
        }
        if (lista.size < 2) return lista
        for (c in lista) exigirTabla(textoO(c["cerradoEn"]))
        return lista.sortedWith { a, b -> HoyContrato.compararEs(textoO(b["cerradoEn"]), textoO(a["cerradoEn"])) }
    }

    /** estaVencido(cmp). */
    private fun estaVencido(c: Cmp, r: Reloj): Boolean =
        c["estado"] == "pendiente" && textoO(c["fecha"]) < r.hoy

    private fun estadoTxt(c: Cmp, abierto: Boolean, vencido: Boolean): String = when {
        abierto -> if (vencido) "Se pasó" else ""
        c["estado"] == "cumplido" -> "Cumplió"
        c["estado"] == "incumplido" -> "No cumplió"
        else -> "Venció"
    }

    /** `TIPOS.find(t => t.v === cmp.tipo) || TIPOS[0]`. */
    private fun tipoTxt(tipo: Any?): String = if (tipo == "nota") "Nota con fecha" else "Compromiso de pago"

    /** _itemPanel(cmp). Lo undefined no viaja en el JSON: aquí, no se pone. */
    private fun itemPanel(c: Cmp, cli: Map<String, Map<String, Any?>>, r: Reloj): Map<String, Any?> {
        val cl = clienteDe(cli, c["clienteKey"])
        val abierto = c["estado"] == "pendiente"
        val vencido = estaVencido(c, r)
        val m = LinkedHashMap<String, Any?>()
        m["key"] = c.key
        if (c["clienteKey"] != null) m["clienteKey"] = c["clienteKey"]
        if (c["tipo"] != null) m["tipo"] = c["tipo"]
        m["nombre"] = o(cl["nombre"], "Cliente")
        m["tipoTxt"] = tipoTxt(c["tipo"])
        m["cuandoTxt"] = fechaLegible(c["fecha"], c["hora"], r)
        m["montoTxt"] = if (verdadero(c["monto"])) dinero(c["monto"]) else ""
        m["nota"] = o(c["nota"], "")
        m["telefono"] = textoO(cl["telefono"])
        m["diaPagoTxt"] = if (verdadero(cl["diaPago"])) "Su día de pago: " + FichaContrato.texto(cl["diaPago"]) else ""
        m["vencido"] = vencido
        m["abierto"] = abierto
        m["estadoTxt"] = estadoTxt(c, abierto, vencido)
        m["estadoCierre"] = if (c["tipo"] == "pago") "incumplido" else "vencido"
        return m
    }

    /** _itemFicha(cmp). */
    private fun itemFicha(c: Cmp, r: Reloj): Map<String, Any?> {
        val abierto = c["estado"] == "pendiente"
        val vencido = estaVencido(c, r)
        val m = LinkedHashMap<String, Any?>()
        m["key"] = c.key
        if (c["tipo"] != null) m["tipo"] = c["tipo"]
        m["tipoTxt"] = tipoTxt(c["tipo"])
        m["cuandoTxt"] = fechaLegible(c["fecha"], c["hora"], r)
        m["montoTxt"] = if (verdadero(c["monto"])) dinero(c["monto"]) else ""
        m["nota"] = o(c["nota"], "")
        m["estadoTxt"] = estadoTxt(c, abierto, vencido)
        m["abierto"] = abierto
        m["vencido"] = vencido
        m["estadoCierre"] = if (c["tipo"] == "pago") "incumplido" else "vencido"
        return m
    }

    // ── El texto y la hora de los avisos ────────────────────────────

    /** _textoAviso(cmp).body. El de la nota va crudo (puede no ser texto). */
    private fun cuerpoAviso(c: Cmp): Any? {
        if (c["tipo"] == "pago") {
            // v421: sin cifra que enseñar (monto que no es número), sin « · ».
            val mt = if (verdadero(c["monto"])) dinero(c["monto"]) else ""
            val m = if (mt.isNotEmpty()) " · $mt" else ""
            return "Se comprometió a pagar hoy$m. Verifica si entró."
        }
        return o(c["nota"], "Tienes una nota para hoy.")
    }

    /**
     * _cuandoAvisar(cmp): el instante del aviso, sin hora a las 8:00.
     * null = JS devuelve null (no se programa); NaN = Date inválido.
     */
    private fun cuandoAvisar(c: Cmp, zona: TimeZone): Double? {
        val p = textoO(c["fecha"]).split("-").map { FichaContrato.textoANumero(it) }
        val a = p.getOrNull(0)
        val m = p.getOrNull(1)
        val d = p.getOrNull(2)
        if (!numeroVerdadero(a) || !numeroVerdadero(m) || !numeroVerdadero(d)) return null
        val horaTxt = if (verdadero(c["hora"])) FichaContrato.texto(c["hora"]) else "08:00"
        val h = horaTxt.split(":").map { FichaContrato.textoANumero(it) }
        val hh = h.getOrNull(0)
        val mm = h.getOrNull(1)
        return fechaLocal(
            a!!, m!! - 1, d!!,
            if (hh != null && finito(hh)) hh else 8.0,
            if (mm != null && finito(mm)) mm else 0.0,
            zona
        )
    }

    /**
     * _idAviso(key): el hash `(h * 31 + código) | 0` de JS y
     * `10000 + Math.abs(h % 2000000000)`. Nunca choca con 9001 y 9002.
     */
    fun idAviso(key: Any?): Int {
        val s = textoO(key)
        var h = 0
        for (ch in s) h = (h.toLong() * 31L + ch.code.toLong()).toInt()
        return 10000 + Math.abs(h % 2000000000)
    }

    // ── fechaLegible y hoyStr ───────────────────────────────────────

    /** Hoy y mañana en el reloj de JS: `hoyStr()` y el `mStr` de fechaLegible. */
    private class Reloj(val ahoraMs: Long, val zona: TimeZone) {
        val hoy: String
        val manana: String

        init {
            val local = ahoraMs + zona.getOffset(ahoraMs)
            val dias = Math.floorDiv(local, MS_DIA_L)
            hoy = fechaTexto(civilDesdeDias(dias))
            // `manana.setDate(manana.getDate() + 1)`: el día siguiente a la
            // MISMA hora local, pasado a instante como lo hace V8.
            val enElDia = local - dias * MS_DIA_L
            val u = recortarTiempo(utcDeLocal((dias + 1) * MS_DIA + enElDia, zona))
            manana = if (u.isNaN()) "NaN-NaN-NaN" else fechaTexto(camposLocales(u, zona))
        }
    }

    /** `hoyStr()` para un instante: lo usa el timbre (solo lo de HOY llama a aviso-ahora). */
    fun hoy(ahoraMs: Long, zona: TimeZone = TimeZone.getDefault()): String = Reloj(ahoraMs, zona).hoy

    /** `${getFullYear()}-${MM}-${DD}`: el año sin rellenar, mes y día a dos cifras. */
    private fun fechaTexto(f: Campos): String =
        f.anio.toString() + "-" + (f.mes + 1).toString().padStart(2, '0') + "-" + f.dia.toString().padStart(2, '0')

    /**
     * fechaLegible(fecha, hora): 'Hoy', 'Mañana' o 'Jueves 13 ago', y
     * « · hora» si trae hora. v421: una fecha que no es texto se lee como
     * su texto (`String(fecha)`; antes JS lanzaba), y una que no da un día
     * se enseña como está guardada.
     */
    private fun fechaLegible(fecha: Any?, hora: Any?, r: Reloj): String {
        if (!verdadero(fecha)) return ""
        val f = fecha as? String ?: FichaContrato.texto(fecha)
        val p = f.split("-")
        val a = FichaContrato.textoANumero(p[0])
        val m: Double? = if (p.size > 1) FichaContrato.textoANumero(p[1]) else null
        val d: Double? = if (p.size > 2) FichaContrato.textoANumero(p[2]) else null
        val cuando = when (f) {
            r.hoy -> "Hoy"
            r.manana -> "Mañana"
            else -> {
                val t = fechaLocal(a, (m ?: Double.NaN) - 1, d ?: Double.NaN, 0.0, 0.0, r.zona)
                if (t.isNaN()) f
                else {
                    val dia = DIAS[camposLocales(t, r.zona).semana]
                    val diaTxt = if (d == null) "undefined" else FichaContrato.numeroJs(d)
                    val i = if (m == null) Double.NaN else m - 1
                    val mes = if (i == Math.floor(i) && i >= 0.0 && i <= 11.0) MESES[i.toInt()] else "undefined"
                    "$dia $diaTxt $mes"
                }
            }
        }
        return if (verdadero(hora)) cuando + " · " + FichaContrato.texto(hora) else cuando
    }

    // ── Dinero ──────────────────────────────────────────────────────

    /**
     * money(n): '' si no es número finito; si no, '$' +
     * Number(n).toLocaleString('es-MX'). Un negativo que redondea a cero
     * conserva el signo ("$-0"), como la ICU.
     */
    fun dinero(v: Any?): String {
        if (v == null) return ""
        val d = FichaContrato.numero(v)
        if (d.isNaN() || d.isInfinite()) return ""
        if (d < 0.0 || (d == 0.0 && 1.0 / d < 0.0)) return "\$-" + HoyContrato.fmt(-d).substring(1)
        return HoyContrato.fmt(d)
    }

    // ── Los valores de JS ───────────────────────────────────────────

    /** `if (v)` de JS (-0.0 también es falso). */
    private fun verdadero(v: Any?): Boolean = when (v) {
        null -> false
        is Boolean -> v
        is Double -> !v.isNaN() && Math.abs(v) > 0.0
        is Float -> !v.isNaN() && Math.abs(v) > 0f
        is Number -> v.toLong() != 0L
        is String -> v.isNotEmpty()
        else -> true
    }

    private fun numeroVerdadero(d: Double?): Boolean = d != null && !d.isNaN() && d != 0.0

    private fun finito(d: Double): Boolean = !d.isNaN() && !d.isInfinite()

    /** `v || def`. */
    private fun o(v: Any?, def: Any): Any = if (verdadero(v)) v!! else def

    /** `String(v || '')`. */
    private fun textoO(v: Any?): String = if (verdadero(v)) FichaContrato.texto(v) else ""

    // ── El orden de Object.keys ─────────────────────────────────────

    private val INDICE = Regex("0|[1-9][0-9]*")
    private val ENTERO_FIREBASE = Regex("-?0*[0-9]{1,10}")

    /** Clave que JS trata como índice de arreglo (0 … 2³²−2): va primero en Object.keys. */
    private fun indiceDeArreglo(k: String): Long? =
        if (k.length <= 10 && INDICE.matches(k)) k.toLong().takeIf { it <= 4_294_967_294L } else null

    /** tryParseInt del SDK web de Firebase: entero de 32 bits, con signo y ceros a la izquierda. */
    private fun enteroFirebase(k: String): Long? =
        if (ENTERO_FIREBASE.matches(k)) k.toLongOrNull()?.takeIf { it >= Int.MIN_VALUE && it <= Int.MAX_VALUE } else null

    /** nameCompare del SDK web: enteros primero (a igual valor, el más corto), luego texto. */
    private fun ordenFirebase(a: String, b: String): Int {
        if (a == b) return 0
        val na = enteroFirebase(a)
        val nb = enteroFirebase(b)
        return when {
            na != null && nb != null -> if (na == nb) a.length - b.length else na.compareTo(nb)
            na != null -> -1
            nb != null -> 1
            else -> a.compareTo(b)
        }
    }

    private val ORDEN_OBJECT_KEYS = Comparator<String> { a, b ->
        val ia = indiceDeArreglo(a)
        val ib = indiceDeArreglo(b)
        when {
            ia != null && ib != null -> ia.compareTo(ib)
            ia != null -> -1
            ib != null -> 1
            else -> ordenFirebase(a, b)
        }
    }

    // ── El Date de JS, a mano (como FichaContrato, con la zona dada) ─

    private const val MS_DIA = 86_400_000.0
    private const val MS_DIA_L = 86_400_000L
    private const val TIEMPO_MAX = 8.64e15

    /** V8 deja pasar hasta diez días más en hora local antes de pasarla a UTC. */
    private const val LOCAL_MAX = 8.64e15 + 864e6

    private class Campos(val anio: Long, val mes: Int, val dia: Int, val semana: Int)

    private fun truncar(x: Double): Double = if (x < 0.0) Math.ceil(x) else Math.floor(x)

    /** TimeClip: fuera de ±8.64e15 ms no hay fecha. */
    private fun recortarTiempo(t: Double): Double =
        if (t.isNaN() || t.isInfinite() || Math.abs(t) > TIEMPO_MAX) Double.NaN else truncar(t) + 0.0

    /** Días desde el 1-ene-1970 de una fecha gregoriana PROLÉPTICA, mes 1..12. */
    private fun diasDesdeCivil(anio: Long, mes: Int, dia: Int): Long {
        val y = if (mes <= 2) anio - 1 else anio
        val era = Math.floorDiv(y, 400L)
        val yoe = y - era * 400
        val mp = if (mes > 2) mes - 3 else mes + 9
        val doy = (153 * mp + 2) / 5 + dia - 1
        val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146097 + doe - 719468
    }

    private fun civilDesdeDias(dias: Long): Campos {
        val z = dias + 719468
        val era = Math.floorDiv(z, 146097L)
        val doe = z - era * 146097
        val yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
        val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
        val mp = (5 * doy + 2) / 153
        val d = (doy - (153 * mp + 2) / 5 + 1).toInt()
        val m = (if (mp < 10) mp + 3 else mp - 9).toInt()
        val y = yoe + era * 400 + (if (m <= 2) 1 else 0)
        // El 1-ene-1970 fue jueves (4).
        return Campos(y, m - 1, d, Math.floorMod(dias + 4, 7L).toInt())
    }

    /** MakeDay de V8: año y mes truncados y con tope; el día se desborda solo. */
    private fun hacerDia(anio: Double, mes: Double, dia: Double): Double {
        if (!(anio >= -1_000_000.0 && anio <= 1_000_000.0)) return Double.NaN
        if (!(mes >= -10_000_000.0 && mes <= 10_000_000.0)) return Double.NaN
        if (dia.isNaN() || dia.isInfinite()) return Double.NaN
        var y = anio.toLong()
        var m = mes.toLong()
        y += m / 12
        m %= 12
        if (m < 0) {
            m += 12
            y -= 1
        }
        return diasDesdeCivil(y, m.toInt() + 1, 1).toDouble() + truncar(dia) - 1
    }

    /** Año, mes, día y día de la semana de un instante, en la zona dada. */
    private fun camposLocales(t: Double, zona: TimeZone): Campos {
        val ms = t.toLong()
        val local = ms + zona.getOffset(ms)
        return civilDesdeDias(Math.floorDiv(local, MS_DIA_L))
    }

    /**
     * Una hora LOCAL a instante, como V8: si esa hora no existe (el salto
     * de un cambio de horario) se usa la zona de ANTES del salto, y si
     * existe dos veces (el regreso), la primera.
     */
    private fun utcDeLocal(tLocal: Double, zona: TimeZone): Double {
        if (tLocal.isNaN() || Math.abs(tLocal) > LOCAL_MAX) return Double.NaN
        val t = tLocal.toLong()
        val antes = zona.getOffset(t - MS_DIA_L).toLong()
        val despues = zona.getOffset(t + MS_DIA_L).toLong()
        var elegido: Long? = null
        for (desfase in longArrayOf(antes, despues)) {
            val i = t - desfase
            if (zona.getOffset(i).toLong() == desfase && (elegido == null || i < elegido)) elegido = i
        }
        return (elegido ?: (t - antes)).toDouble()
    }

    /**
     * `new Date(anio, mes, dia, horas, minutos, 0, 0)`: hora local, con la
     * regla de JS de que un año de 0 a 99 es 1900 + año. Horas y minutos
     * llegan finitos (JS ya los cambió por 8 y 0 si no).
     */
    private fun fechaLocal(anio: Double, mes: Double, dia: Double, horas: Double, minutos: Double, zona: TimeZone): Double {
        var y = anio
        if (!y.isNaN()) {
            val yi = truncar(y)
            if (yi >= 0.0 && yi <= 99.0) y = 1900 + yi
        }
        val dias = hacerDia(y, mes, dia)
        if (dias.isNaN()) return Double.NaN
        val tiempo = truncar(horas) * 3_600_000.0 + truncar(minutos) * 60_000.0
        val t = dias * MS_DIA + tiempo
        if (t.isNaN() || t.isInfinite()) return Double.NaN
        return recortarTiempo(utcDeLocal(t, zona))
    }

    /**
     * `new Date(v)` con UN argumento, para cerradoEn. Un número es el
     * instante; true es 1 ms; un objeto es "[object Object]" (inválido);
     * un texto solo se sabe leer si es ISO (lo que escribe toISOString).
     */
    private fun instante(v: Any?, zona: TimeZone): Double = when (v) {
        null -> Double.NaN
        is String -> leerIso(v, zona)
        is Boolean -> if (v) 1.0 else 0.0
        is Number -> recortarTiempo(v.toDouble())
        is Map<*, *> -> Double.NaN
        is List<*> -> leerIso(FichaContrato.texto(v), zona)
        else -> throw Incierto("cerradoEn de un tipo desconocido")
    }

    /**
     * El formato ISO que V8 lee primero: [+-]AAAAAA o AAAA, -MM, -DD, y
     * opcionalmente T hh:mm[:ss[.fff…]] con Z, ±hh:mm o ±hhmm. Sin hora
     * es UTC; con hora y sin zona, local.
     */
    private val ISO = Regex(
        "([+-][0-9]{6}|[0-9]{4})(?:-([0-9]{2})(?:-([0-9]{2}))?)?" +
            "(?:[Tt]([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:\\.([0-9]+))?)?([Zz]|[+-][0-9]{2}:?[0-9]{2})?)?"
    )

    private fun leerIso(s: String, zona: TimeZone): Double {
        if (s.isEmpty() || s == "[object Object]") return Double.NaN
        val g = ISO.matchEntire(s)?.groupValues ?: throw Incierto("cerradoEn que no es ISO: «" + s.take(40) + "»")
        // "-000000" no es un año válido en ISO (V8 lo manda al lector viejo).
        if (g[1] == "-000000") throw Incierto("cerradoEn con el año -000000")
        val anio = g[1].toDouble()
        val mes = if (g[2].isEmpty()) 1 else g[2].toInt()
        val dia = if (g[3].isEmpty()) 1 else g[3].toInt()
        if (mes < 1 || mes > 12 || dia < 1 || dia > 31) throw Incierto("cerradoEn ISO fuera de rango: «" + s + "»")
        val conHora = g[4].isNotEmpty()
        var ms = 0.0
        if (conHora) {
            val h = g[4].toInt()
            val mi = g[5].toInt()
            val se = if (g[6].isEmpty()) 0 else g[6].toInt()
            if (h > 24 || mi > 59 || se > 59) throw Incierto("cerradoEn ISO fuera de rango: «" + s + "»")
            val mil = if (g[7].isEmpty()) 0 else (g[7] + "00").substring(0, 3).toInt()
            if (h == 24 && (mi != 0 || se != 0 || g[7].any { it != '0' })) throw Incierto("cerradoEn ISO fuera de rango: «" + s + "»")
            ms = h * 3_600_000.0 + mi * 60_000.0 + se * 1000.0 + mil
        }
        val dias = hacerDia(anio, (mes - 1).toDouble(), dia.toDouble())
        if (dias.isNaN()) return Double.NaN
        val t = dias * MS_DIA + ms
        val z = g[8]
        if (!conHora) return recortarTiempo(t)
        if (z.isEmpty()) return recortarTiempo(utcDeLocal(t, zona))
        if (z == "Z" || z == "z") return recortarTiempo(t)
        val hh = z.substring(1, 3).toInt()
        val mm = z.substring(z.length - 2).toInt()
        if (hh > 23 || mm > 59) throw Incierto("cerradoEn ISO con una zona fuera de rango: «" + s + "»")
        val desfase = (hh * 60 + mm) * 60_000.0
        return recortarTiempo(if (z[0] == '+') t - desfase else t + desfase)
    }
}
