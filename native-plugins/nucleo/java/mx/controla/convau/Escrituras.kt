package mx.controla.convau

import java.math.BigDecimal
import java.math.BigInteger
import java.util.TimeZone
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.truncate

/**
 * ═══════════════════════════════════════════════════════════════════
 * Escrituras — lo que JS escribe en Firebase al cobrar y con los
 * compromisos, calculado del lado nativo (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Port de las seis operaciones que escriben en la cartera y en los
 * compromisos:
 *
 *   www/index.html      window.cobroRapido    update clientes/{k}
 *                       window.togglePago     update clientes/{k}
 *                       window.registrarPago  update clientes/{k}
 *   www/compromisos.js  crearCompromiso       push   compromisos
 *                       cerrarCompromiso      update compromisos/{key}
 *                       reabrirCompromiso     update compromisos/{key}
 *
 * Cada una es una función PURA: (estado de antes, parámetros, instante)
 * → exactamente lo que se escribe (ruta relativa y valor), o `Nada` con
 * el motivo cuando JS no escribiría.
 *
 * DOS USOS, LOS DOS DE LA v417:
 *  · El espejo: justo después de una escritura del Web SDK, JS manda a
 *    EspejosDesdeJs lo que tenía antes, los parámetros, el instante y lo
 *    que escribió; aquí se vuelve a calcular y Espejos lo compara.
 *  · La escritura (segundo tramo, paso 2 de MIGRACION.md): en vez de
 *    escribir, JS le pasa lo mismo a FirebaseNativePlugin.escribir();
 *    decidir() lo calcula aquí y, SOLO si da idéntico a lo que JS iba a
 *    escribir, EscrituraNativa lo escribe con el SDK nativo. Si no,
 *    JS escribe con el Web SDK exactamente como antes. Lo que se
 *    escribe es lo de Kotlin; la igualdad con JS es el permiso.
 *
 * ─────────────────────────────────────────────────────────────────
 * LA VERDAD DE JS, NO LA DE KOTLIN
 * ─────────────────────────────────────────────────────────────────
 * Lo que JS escribe depende de reglas de JS que Kotlin no tiene:
 * `c.pagosRealizados||0`, `p>=c.numeroPagos` con un número guardado
 * como texto ("3" + 1 da "31"), `monto!==c.cuotaSemanal` entre 304 y
 * 304.0, `parseFloat(" 1e3x")`, `String(x).trim()`. Por eso las
 * comparaciones y sumas van por funciones con la semántica de JS
 * (menorJs, suma, estrictoIgual, parseFloatJs…) y NO con los
 * operadores de Kotlin. Portado línea por línea, no «mejorado»: si hay
 * algo que corregir, se corrige en los dos lados a la vez.
 *
 * Por ejemplo, registrarPago con una nota Y un monto distinto de la
 * cuota dejaba la nota terminada en " · " sin el «Abono parcial»/«Pago
 * extra» (CAMBIOS-v417): se corrigió en la v421 en JS y aquí a la vez.
 *
 * ─────────────────────────────────────────────────────────────────
 * null ES undefined (y cuándo no)
 * ─────────────────────────────────────────────────────────────────
 * JS manda el estado de antes como JSON: un campo undefined no viaja
 * (aquí falta la clave → null) y un hueco de un arreglo llega como
 * null. Firebase nunca guarda null, así que en los datos de un cliente
 * un null SIEMPRE fue un undefined de JS. Y eso decide si se escribe:
 * el SDK de Firebase rechaza en el acto un valor con undefined
 * (update lanza antes de tocar la red), NaN o Infinity. Un cobro rápido
 * a un cliente sin cuotaSemanal NO se guarda: JS muestra «Error al
 * guardar». Aquí sale `Nada` con el motivo.
 *
 * En los compromisos es al revés: `hora`, `monto` y `cerradoEn` valen
 * null a propósito (lo pone el propio código) y Firebase los acepta.
 * Por eso la revisión de undefined solo se hace en los cobros.
 *
 * ─────────────────────────────────────────────────────────────────
 * FECHAS: A MANO (CLAUDE.md §7)
 * ─────────────────────────────────────────────────────────────────
 *  · historialPagos[].fecha = `new Date().toLocaleDateString('es-MX')`:
 *    D/M/AAAA SIN ceros, en la hora LOCAL del teléfono. Un formateador
 *    de Android daría 12/08/2026 y ningún cobro del día se reconocería.
 *  · creadoEn / cerradoEn = `new Date().toISOString()`: siempre UTC,
 *    con milisegundos y la Z.
 * Las dos se arman con aritmética de días (calendario gregoriano
 * proléptico, como JS), sin Calendar ni java.time (minSdk 23). La zona
 * se recibe como parámetro para poder probar Monterrey y UTC; en el
 * teléfono es la del sistema, la misma que usa el WebView… salvo que
 * el Android del teléfono tenga una tabla de zonas vieja (México quitó
 * el horario de verano en 2022): entonces entre las 23:00 y las 24:00
 * de verano las dos fechas no coinciden, y el espejo lo va a decir.
 *
 * Kotlin puro, sin Android ni Capacitor: lo prueban EscriturasTest en
 * el CI y herramientas/espejo-escrituras.mjs, que lo transcribe a JS y
 * lo compara contra las funciones REALES de index.html y
 * compromisos.js ejecutadas con un Firebase simulado.
 */
object Escrituras {

    /**
     * Interruptor del espejo. En false EspejosDesdeJs no compara y en
     * Ajustes → Permisos sale «apagado». No toca ninguna escritura: JS
     * escribe igual con o sin esto.
     */
    const val ACTIVO = true

    /**
     * Interruptor de la ESCRITURA nativa (v417, segundo tramo). En true,
     * FirebaseNativePlugin.escribir() escribe con el SDK nativo lo que
     * calcula aquí cuando da idéntico a lo que calculó JS. En false
     * responde {ok:false, apagado:true} y JS escribe con el Web SDK como
     * siempre. El espejo sigue comparando igual con uno u otro.
     * JS tiene su propio interruptor, ESCRIBIR_NATIVO en index.html.
     */
    const val ESCRIBIR_NATIVO = true

    /** El nombre en Ajustes → Permisos. */
    const val TITULO = "Escrituras (cobro y compromisos)"

    /** compromisos.js — ESTADOS, en el mismo orden. espejo-escrituras.mjs los compara. */
    val ESTADOS = listOf("pendiente", "cumplido", "incumplido", "vencido")

    private const val DIA_MS = 86_400_000L

    /** Lo que una operación deja en Firebase. */
    sealed class Resultado {
        /** update(ref(db, ruta), valor): solo toca las claves de `valor`. */
        data class Actualiza(val ruta: String, val valor: Map<String, Any?>) : Resultado()

        /** push(ref(db, ruta), valor): un hijo nuevo. La clave es al azar y no se compara. */
        data class Agrega(val ruta: String, val valor: Map<String, Any?>) : Resultado()

        /**
         * JS no escribiría nada. El motivo sale en la diferencia si JS sí
         * escribió. `rechazoFirebase`: no es una regla del cobro sino el
         * SDK, que lanzaría antes de tocar la red (undefined, NaN, una
         * ruta con . # $ [ ]). Ver decidir().
         */
        data class Nada(val motivo: String, val rechazoFirebase: Boolean = false) : Resultado()
    }

    // ── La puerta del espejo ────────────────────────────────────────

    /**
     * Lo que manda JS desde _espejoEscritura (index.html):
     * {op, antes, params, ahoraMs}. Devuelve el árbol que se compara
     * contra el de JS: {tipo: "update"|"push", ruta, valor}, o
     * {tipo: "nada: <motivo>"} — así, si JS escribió y aquí no, la
     * diferencia de Permisos dice por qué.
     */
    fun calcular(entrada: Any?, zona: TimeZone = TimeZone.getDefault()): Map<String, Any?> =
        aArbol(resolver(entrada, zona))

    fun resolver(entrada: Any?, zona: TimeZone): Resultado {
        val e = entrada as? Map<*, *> ?: return Resultado.Nada("JS no mandó la entrada")
        val p: Map<*, *> = e["params"] as? Map<*, *> ?: emptyMap<String, Any?>()
        val antes = e["antes"] as? Map<*, *>
        val op = e["op"]
        if (op == "reabrirCompromiso") return reabrirCompromiso(p["key"])
        val ahora = (e["ahoraMs"] as? Number)?.toLong() ?: return Resultado.Nada("JS no mandó el instante")
        return when (op) {
            "cobroRapido" -> cobroRapido(p["k"], antes, ahora, zona)
            "togglePago" -> togglePago(p["k"], p["num"], antes, ahora, zona)
            "registrarPago" -> registrarPago(
                p["k"], antes, p["montoParam"], p["notaParam"], p["montoCampo"], p["notaCampo"], ahora, zona
            )
            "crearCompromiso" -> crearCompromiso(p, ahora)
            "cerrarCompromiso" -> cerrarCompromiso(p["key"], p["estado"], ahora)
            else -> Resultado.Nada("operación desconocida: " + textoJs(op))
        }
    }

    fun aArbol(r: Resultado): Map<String, Any?> = when (r) {
        is Resultado.Actualiza -> linkedMapOf<String, Any?>("tipo" to "update", "ruta" to r.ruta, "valor" to r.valor)
        is Resultado.Agrega -> linkedMapOf<String, Any?>("tipo" to "push", "ruta" to r.ruta, "valor" to r.valor)
        is Resultado.Nada -> linkedMapOf<String, Any?>("tipo" to "nada: " + r.motivo)
    }

    // ── La decisión de escribir desde Kotlin (v417, segundo tramo) ──

    /** Qué hace FirebaseNativePlugin.escribir() con lo que manda JS. */
    sealed class Decision {
        /** ESCRIBIR_NATIVO en false: JS escribe como siempre. */
        object Apagado : Decision()

        /**
         * El SDK rechazaría la escritura (Kotlin lo calcula así). No se
         * escribe desde aquí ni se cuenta: JS lo intenta con el Web SDK,
         * que lanza como hoy. Si el Web SDK sí la aceptara, el espejo de
         * después la compara y la diferencia se ve en Permisos.
         */
        data class Rechazada(val motivo: String) : Decision()

        /** Kotlin no da lo mismo que JS: no se escribe desde aquí y se cuenta en el espejo. */
        data class Difiere(val detalle: String, val arbol: Map<String, Any?>) : Decision()

        /** Idéntico a lo que JS iba a escribir: se escribe ESTO (lo de Kotlin) con el SDK nativo. */
        data class Escribir(val escritura: Resultado, val arbol: Map<String, Any?>) : Decision()
    }

    /**
     * La regla del segundo tramo: Kotlin escribe SOLO lo que calcula él
     * y SOLO si es idéntico (EspejoArbol) a lo que JS iba a escribir.
     * `deJs` es {tipo, ruta, valor} tal como lo manda JS (JSON: un
     * undefined de JS no viaja). Puro: lo prueba EscriturasTest.
     */
    fun decidir(entrada: Any?, deJs: Any?, zona: TimeZone = TimeZone.getDefault()): Decision {
        if (!ESCRIBIR_NATIVO) return Decision.Apagado
        val r = resolver(entrada, zona)
        if (r is Resultado.Nada && r.rechazoFirebase) return Decision.Rechazada(r.motivo)
        val arbol = aArbol(r)
        val dif = EspejoArbol.primeraDiferencia(deJs, arbol)
        return when (r) {
            is Resultado.Actualiza, is Resultado.Agrega ->
                if (dif == null) Decision.Escribir(r, arbol) else Decision.Difiere(dif, arbol)
            is Resultado.Nada -> Decision.Difiere(dif ?: ("Kotlin no escribe: " + r.motivo), arbol)
        }
    }

    // ── Cobros (www/index.html) ─────────────────────────────────────
    //
    // `antes` es el cliente como lo tenía JS en memoria (DB[k]); solo se
    // leen pagosRealizados, numeroPagos, cuotaSemanal e historialPagos.
    // null = `if(!c) return`.

    /** window.cobroRapido(k): un pago de la cuota, con nota vacía. */
    fun cobroRapido(k: Any?, antes: Map<*, *>?, ahoraMs: Long, zona: TimeZone): Resultado {
        val c = antes ?: return Resultado.Nada("el cliente no está en la cartera")
        val p = o(c["pagosRealizados"], 0L)
        if (mayorOIgual(p, c["numeroPagos"])) return Resultado.Nada("ya liquidó todos sus pagos")
        val hist = historial(c["historialPagos"])
        val monto = c["cuotaSemanal"]
        hist.add(pago(fechaLocal(ahoraMs, zona), monto, ""))
        return escribirCliente(k, linkedMapOf("pagosRealizados" to suma(p, 1L), "historialPagos" to hist))
    }

    /**
     * window.togglePago(k, num): el punto número `num` de la ficha HTML.
     * Si ya estaba pagado se desmarca (y todos los de después); si es el
     * siguiente, se marca con la cuota. Desmarcar pide confirmación en
     * JS: si el gestor dice que no, no se escribe y el espejo ni llega.
     * Aquí se calcula lo que se escribe cuando dijo que sí.
     */
    fun togglePago(k: Any?, num: Any?, antes: Map<*, *>?, ahoraMs: Long, zona: TimeZone): Resultado {
        val c = antes ?: return Resultado.Nada("el cliente no está en la cartera")
        val p = o(c["pagosRealizados"], 0L)
        val hist = historial(c["historialPagos"])
        val np: Any?
        val nh: MutableList<Any?>
        if (menorOIgual(num, p)) {
            np = resta(num, 1L)
            nh = rebanada(hist, resta(num, 1L))
        } else if (estrictoIgual(num, suma(p, 1L))) {
            np = num
            nh = ArrayList(hist)
            nh.add(pago(fechaLocal(ahoraMs, zona), c["cuotaSemanal"], ""))
        } else {
            return Resultado.Nada("pagos fuera de orden (Registra los pagos en orden)")
        }
        return escribirCliente(k, linkedMapOf("pagosRealizados" to np, "historialPagos" to nh))
    }

    /**
     * window.registrarPago(k, montoParam, notaParam). `montoCampo` y
     * `notaCampo` son lo que había en #pago-monto y #pago-nota del modal
     * HTML (null si no existen): JS los lee cuando no le pasan monto o
     * nota.
     */
    fun registrarPago(
        k: Any?, antes: Map<*, *>?, montoParam: Any?, notaParam: Any?,
        montoCampo: Any?, notaCampo: Any?, ahoraMs: Long, zona: TimeZone
    ): Resultado {
        val c = antes ?: return Resultado.Nada("el cliente no está en la cartera")
        val p = o(c["pagosRealizados"], 0L)
        if (mayorOIgual(p, c["numeroPagos"])) return Resultado.Nada("ya liquidó todos sus pagos")
        val cuota = c["cuotaSemanal"]
        val monto: Any? =
            if (montoParam != null && !aNumero(montoParam).isNaN()) montoParam
            else o(numero(parseFloatJs(montoCampo)), cuota)
        if (menorOIgual(monto, 0L)) return Resultado.Nada("el monto no es mayor a \$0")
        val nota: Any? = notaParam ?: o(notaCampo, "")
        val hist = historial(c["historialPagos"])
        val esDiferente = !estrictoIgual(monto, cuota)
        // v421: `nota + (esDiferente ? (nota ? ' · ' : '') + etiqueta : '')`.
        // Antes, con nota, quedaba «nota · » sin la etiqueta.
        val cola = if (!esDiferente) "" else
            (if (HoyContrato.verdadero(nota)) " · " else "") + (if (menor(monto, cuota)) "Abono parcial" else "Pago extra")
        hist.add(pago(fechaLocal(ahoraMs, zona), monto, suma(nota, cola)))
        return escribirCliente(k, linkedMapOf("pagosRealizados" to suma(p, 1L), "historialPagos" to hist))
    }

    /** Un renglón nuevo del historial, con las claves en el orden de JS. */
    private fun pago(fecha: String, monto: Any?, nota: Any?): Map<String, Any?> =
        linkedMapOf("fecha" to fecha, "monto" to monto, "nota" to nota)

    /** update(ref(db, `clientes/${k}`), valor), con lo que el SDK rechaza antes de escribir. */
    private fun escribirCliente(k: Any?, valor: Map<String, Any?>): Resultado {
        val ruta = "clientes/" + textoJs(k)
        if (!rutaValida(ruta)) return Resultado.Nada("Firebase rechaza la ruta «$ruta»", rechazoFirebase = true)
        val malo = valorRechazado(valor, "")
        if (malo != null) return Resultado.Nada("Firebase rechaza el valor: $malo", rechazoFirebase = true)
        return Resultado.Actualiza(ruta, valor)
    }

    /**
     * validateFirebaseData del SDK Web: undefined (aquí null, ver la
     * cabecera), NaN o Infinity en cualquier parte hacen que update()
     * lance. Devuelve dónde, o null si Firebase lo acepta.
     */
    private fun valorRechazado(v: Any?, ruta: String): String? {
        when (v) {
            null -> return (if (ruta.isEmpty()) "(raíz)" else ruta) + " es undefined"
            is Double -> if (v.isNaN() || v.isInfinite()) return ruta + " es " + numeroJs(v)
            is Float -> if (v.isNaN() || v.isInfinite()) return ruta + " es " + numeroJs(v.toDouble())
            is Map<*, *> -> for ((k, x) in v) {
                val m = valorRechazado(x, if (ruta.isEmpty()) k.toString() else ruta + "." + k)
                if (m != null) return m
            }
            is List<*> -> for (i in v.indices) {
                val m = valorRechazado(v[i], "$ruta[$i]")
                if (m != null) return m
            }
        }
        return null
    }

    /**
     * `getHist(c)`: `(Array.isArray(h) ? [...h] : Object.values(h || {})).filter(x => x != null)`.
     * v421: sin los huecos (null), como JS; un cobro escribe el historial
     * ya compactado.
     */
    fun historial(h: Any?): MutableList<Any?> {
        val out = ArrayList<Any?>()
        when {
            h is List<*> -> out.addAll(h)
            !HoyContrato.verdadero(h) -> {}
            h is Map<*, *> -> out.addAll(valoresEnOrdenJs(h))
            h is String -> for (ch in h) out.add(ch.toString())
            else -> {}   // Object.values(5) y Object.values(true) son []
        }
        out.removeAll { it == null }
        return out
    }

    /**
     * `Object.values(m)`: primero las claves que son índice de arreglo
     * ("0", "1"… hasta 2³²−2, sin ceros a la izquierda) de menor a mayor,
     * luego las demás en el orden en que llegaron. Con lo que manda JS
     * ya viene en ese orden; con un HashMap del SDK nativo (v418) no.
     */
    private fun valoresEnOrdenJs(m: Map<*, *>): List<Any?> {
        val indices = ArrayList<Pair<Long, Any?>>()
        val resto = ArrayList<Any?>()
        for ((k, v) in m) {
            val clave = k.toString()
            if (esIndiceJs(clave)) indices.add(Pair(clave.toLong(), v)) else resto.add(v)
        }
        indices.sortBy { it.first }
        val out = ArrayList<Any?>()
        for (x in indices) out.add(x.second)
        out.addAll(resto)
        return out
    }

    private fun esIndiceJs(k: String): Boolean {
        if (k.isEmpty() || k.length > 10) return false
        for (ch in k) if (ch !in '0'..'9') return false
        if (k.length > 1 && k[0] == '0') return false
        return k.toLong() <= 4_294_967_294L
    }

    // ── Compromisos (www/compromisos.js) ────────────────────────────

    /** crearCompromiso(datos): push a `compromisos`. */
    fun crearCompromiso(datos: Map<*, *>, ahoraMs: Long): Resultado {
        val clienteKey = recortarJs(textoO(datos["clienteKey"]))
        val tipo = if (datos["tipo"] == "nota") "nota" else "pago"
        val fecha = recortarJs(textoO(datos["fecha"]))
        if (clienteKey.isEmpty() || fecha.isEmpty()) return Resultado.Nada("faltan cliente o fecha")

        // parseFloat(String(monto ?? '').replace(/[^\d.]/g, '')), y
        // Math.round si es finito y mayor que cero.
        var monto: Any? = null
        if (tipo == "pago") {
            val crudo = datos["monto"]
            val limpio = (if (crudo == null) "" else textoJs(crudo)).filter { it in '0'..'9' || it == '.' }
            val n = parseFloatJs(limpio)
            if (!n.isNaN() && !n.isInfinite() && n > 0) monto = redondearJs(n)
        }

        val registro = linkedMapOf<String, Any?>(
            "clienteKey" to clienteKey,
            "tipo" to tipo,
            "fecha" to fecha,
            "hora" to recortarJs(textoO(datos["hora"])).ifEmpty { null },
            "monto" to monto,
            "nota" to recortarJs(textoO(datos["nota"])),
            "estado" to "pendiente",
            "creadoEn" to isoUtc(ahoraMs),
            "cerradoEn" to null,
        )
        return Resultado.Agrega("compromisos", registro)
    }

    /** cerrarCompromiso(key, estado). */
    fun cerrarCompromiso(key: Any?, estado: Any?, ahoraMs: Long): Resultado {
        if (estado !is String || estado !in ESTADOS) return Resultado.Nada("estado no válido: " + textoJs(estado))
        val ruta = "compromisos/" + textoJs(key)
        if (!rutaValida(ruta)) return Resultado.Nada("Firebase rechaza la ruta «$ruta»", rechazoFirebase = true)
        return Resultado.Actualiza(ruta, linkedMapOf("estado" to estado, "cerradoEn" to isoUtc(ahoraMs)))
    }

    /** reabrirCompromiso(key). No depende del instante ni de lo que había. */
    fun reabrirCompromiso(key: Any?): Resultado {
        val ruta = "compromisos/" + textoJs(key)
        if (!rutaValida(ruta)) return Resultado.Nada("Firebase rechaza la ruta «$ruta»", rechazoFirebase = true)
        return Resultado.Actualiza(ruta, linkedMapOf("estado" to "pendiente", "cerradoEn" to null))
    }

    /**
     * ref(db, ruta) del SDK Web lanza con una ruta vacía o con
     * . # $ [ ] o caracteres de control (isValidPathString).
     */
    fun rutaValida(ruta: String): Boolean {
        if (ruta.isEmpty()) return false
        for (ch in ruta) {
            if (ch == '.' || ch == '#' || ch == '$' || ch == '[' || ch == ']') return false
            if (ch <= '\u001F' || ch == '\u007F') return false
        }
        return true
    }

    // ── Fechas, a mano ──────────────────────────────────────────────

    /** `new Date(ms).toLocaleDateString('es-MX')`: D/M/AAAA sin ceros, en la zona dada. */
    fun fechaLocal(ahoraMs: Long, zona: TimeZone): String {
        val f = civil(dividirPiso(ahoraMs + zona.getOffset(ahoraMs), DIA_MS))
        return "" + f[2] + "/" + f[1] + "/" + f[0]
    }

    /** `new Date(ms).toISOString()`: AAAA-MM-DDTHH:mm:ss.sssZ, siempre en UTC. */
    fun isoUtc(ms: Long): String {
        val dias = dividirPiso(ms, DIA_MS)
        val resto = ms - dias * DIA_MS
        val f = civil(dias)
        val a = f[0]
        val anio = if (a in 0L..9999L) ceros(a, 4) else (if (a < 0) "-" else "+") + ceros(abs(a), 6)
        return anio + "-" + ceros(f[1], 2) + "-" + ceros(f[2], 2) +
            "T" + ceros(resto / 3_600_000L, 2) + ":" + ceros(resto / 60_000L % 60, 2) +
            ":" + ceros(resto / 1000L % 60, 2) + "." + ceros(resto % 1000L, 3) + "Z"
    }

    private fun ceros(n: Long, ancho: Int): String {
        val s = n.toString()
        return if (s.length >= ancho) s else "0".repeat(ancho - s.length) + s
    }

    private fun dividirPiso(a: Long, b: Long): Long {
        val q = a / b
        return if ((a % b != 0L) && ((a < 0) != (b < 0))) q - 1 else q
    }

    /**
     * Días desde 1970-01-01 → [año, mes, día] del calendario gregoriano
     * proléptico (el de JS). Algoritmo civil_from_days de H. Hinnant.
     */
    private fun civil(dias: Long): LongArray {
        val z = dias + 719_468L
        val era = (if (z >= 0) z else z - 146_096L) / 146_097L
        val doe = z - era * 146_097L
        val yoe = (doe - doe / 1460L + doe / 36_524L - doe / 146_096L) / 365L
        val doy = doe - (365L * yoe + yoe / 4L - yoe / 100L)
        val mp = (5L * doy + 2L) / 153L
        val d = doy - (153L * mp + 2L) / 5L + 1L
        val m = if (mp < 10L) mp + 3L else mp - 9L
        val y = yoe + era * 400L + (if (m <= 2L) 1L else 0L)
        return longArrayOf(y, m, d)
    }

    // ── Verdades de JS ──────────────────────────────────────────────
    // Una por operador que usan las seis funciones. null = undefined.

    /** `a || b`. */
    private fun o(a: Any?, b: Any?): Any? = if (HoyContrato.verdadero(a)) a else b

    /** `String(v || '')`. */
    private fun textoO(v: Any?): String = if (HoyContrato.verdadero(v)) textoJs(v) else ""

    /** `String(v)`. null es undefined (ver la cabecera). */
    fun textoJs(v: Any?): String = when (v) {
        null -> "undefined"
        is String -> v
        is Boolean -> v.toString()
        is Double -> numeroJs(v)
        is Float -> numeroJs(v.toDouble())
        is Number -> v.toLong().toString()
        is Map<*, *> -> "[object Object]"
        is List<*> -> v.joinToString(",") { if (it == null) "" else textoJs(it) }
        else -> v.toString()
    }

    /**
     * Number.prototype.toString(): 1050, 304.5, 0.0000015, 1e-7, 1e+21.
     * Los dígitos más cortos salen de Double.toString (vía BigDecimal).
     */
    fun numeroJs(d: Double): String {
        if (d.isNaN()) return "NaN"
        if (d == 0.0) return "0"
        if (d.isInfinite()) return if (d > 0) "Infinity" else "-Infinity"
        if (d < 0) return "-" + numeroJs(-d)
        val bd = BigDecimal.valueOf(d).stripTrailingZeros()
        val s = bd.unscaledValue().toString()
        val k = s.length
        val n = k - bd.scale()
        return when {
            n in k..21 -> s + "0".repeat(n - k)
            n in 1..21 -> s.substring(0, n) + "." + s.substring(n)
            n in -5..0 -> "0." + "0".repeat(-n) + s
            else -> {
                val e = n - 1
                val exp = (if (e >= 0) "+" else "-") + abs(e)
                if (k == 1) s + "e" + exp else s.substring(0, 1) + "." + s.substring(1) + "e" + exp
            }
        }
    }

    /** `String.prototype.trim()`: el espacio de JS, que no es el de Kotlin. */
    fun recortarJs(s: String): String {
        var i = 0
        var j = s.length
        while (i < j && HoyContrato.esEspacioJs(s[i])) i++
        while (j > i && HoyContrato.esEspacioJs(s[j - 1])) j--
        return s.substring(i, j)
    }

    /** ToPrimitive: un objeto o un arreglo se vuelve texto. */
    private fun primitivo(v: Any?): Any? = if (v is Map<*, *> || v is List<*>) textoJs(v) else v

    /** `Number(v)`. */
    fun aNumero(v: Any?): Double = when (v) {
        null -> Double.NaN
        is Boolean -> if (v) 1.0 else 0.0
        is Number -> v.toDouble()
        is String -> textoANumero(v)
        else -> textoANumero(textoJs(v))
    }

    private val DECIMAL = Regex("[+-]?(\\d+\\.?\\d*|\\.\\d+)([eE][+-]?\\d+)?")
    private val PREFIJO_DECIMAL = Regex("^[+-]?(Infinity|(\\d+\\.?\\d*|\\.\\d+)([eE][+-]?\\d+)?)")

    /** StringToNumber: "" → 0, " 12 " → 12, "0x1A" → 26, "12abc" → NaN. */
    fun textoANumero(s: String): Double {
        val t = recortarJs(s)
        if (t.isEmpty()) return 0.0
        if (t == "Infinity" || t == "+Infinity") return Double.POSITIVE_INFINITY
        if (t == "-Infinity") return Double.NEGATIVE_INFINITY
        if (t.length > 2 && t[0] == '0') {
            val base = when (t[1]) {
                'x', 'X' -> 16
                'o', 'O' -> 8
                'b', 'B' -> 2
                else -> 0
            }
            if (base != 0) {
                val cifras = t.substring(2)
                for (ch in cifras) if (digitoAscii(ch) !in 0 until base) return Double.NaN
                return BigInteger(cifras, base).toDouble()
            }
        }
        return if (DECIMAL.matches(t)) t.toDouble() else Double.NaN
    }

    private fun digitoAscii(ch: Char): Int = when (ch) {
        in '0'..'9' -> ch - '0'
        in 'a'..'z' -> ch - 'a' + 10
        in 'A'..'Z' -> ch - 'A' + 10
        else -> -1
    }

    /** `parseFloat(v)`: el prefijo numérico más largo; "12abc" → 12, "abc" → NaN. */
    fun parseFloatJs(v: Any?): Double {
        if (v == null) return Double.NaN
        val s = textoJs(v)
        var i = 0
        while (i < s.length && HoyContrato.esEspacioJs(s[i])) i++
        val t = PREFIJO_DECIMAL.find(s.substring(i))?.value ?: return Double.NaN
        return when (t) {
            "Infinity", "+Infinity" -> Double.POSITIVE_INFINITY
            "-Infinity" -> Double.NEGATIVE_INFINITY
            else -> t.toDouble()
        }
    }

    /** Un número de JS: entero exacto como Long (lo que Firebase guarda), lo demás como Double. */
    private fun numero(d: Double): Any =
        if (!d.isNaN() && !d.isInfinite() && d == floor(d) && abs(d) < 9.007199254740992E15) d.toLong() else d

    /** `Math.round(n)` para n finito y mayor que cero (la única forma en que se usa). */
    private fun redondearJs(n: Double): Any = if (n >= 4.503599627370496E15) numero(n) else Math.round(n)

    /** `a + b`: si alguno es texto, concatena; si no, suma. */
    fun suma(a: Any?, b: Any?): Any? {
        val pa = primitivo(a)
        val pb = primitivo(b)
        if (pa is String || pb is String) return textoJs(pa) + textoJs(pb)
        return numero(aNumero(pa) + aNumero(pb))
    }

    /** `a - b`: siempre número. */
    private fun resta(a: Any?, b: Any?): Any = numero(aNumero(a) - aNumero(b))

    /** IsLessThan de JS: `a < b`. null cuando alguno es NaN (el «undefined» del algoritmo). */
    private fun menorJs(a: Any?, b: Any?): Boolean? {
        val pa = primitivo(a)
        val pb = primitivo(b)
        if (pa is String && pb is String) return pa < pb
        val x = aNumero(pa)
        val y = aNumero(pb)
        if (x.isNaN() || y.isNaN()) return null
        return x < y
    }

    /** `a < b`. */
    fun menor(a: Any?, b: Any?): Boolean = menorJs(a, b) == true

    /** `a <= b`: !(b < a), y false si hay NaN. */
    fun menorOIgual(a: Any?, b: Any?): Boolean = menorJs(b, a) == false

    /** `a >= b`: !(a < b), y false si hay NaN. */
    fun mayorOIgual(a: Any?, b: Any?): Boolean = menorJs(a, b) == false

    /** `a === b`. 304 y 304.0 son el mismo número; dos objetos, solo si son el mismo. */
    fun estrictoIgual(a: Any?, b: Any?): Boolean = when {
        a == null || b == null -> a == null && b == null
        a is Number && b is Number -> a.toDouble() == b.toDouble()
        a is String && b is String -> a == b
        a is Boolean && b is Boolean -> a == b
        a is Map<*, *> && b is Map<*, *> -> a === b
        a is List<*> && b is List<*> -> a === b
        else -> false
    }

    /** `lista.slice(0, fin)` con `fin` ya número: negativo cuenta desde el final. */
    private fun rebanada(l: List<Any?>, fin: Any?): MutableList<Any?> {
        val x = aNumero(fin)
        val rel = if (x.isNaN()) 0.0 else if (x.isInfinite()) x else truncate(x)
        val n = l.size.toDouble()
        val f = if (rel < 0) max(n + rel, 0.0) else min(rel, n)
        return ArrayList(l.subList(0, f.toInt()))
    }
}
