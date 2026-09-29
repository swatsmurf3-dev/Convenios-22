package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaPendientes — los pendientes de la ficha, sin JS (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Port de `_fichaPendientes(clienteKey)` (www/index.html): los
 * compromisos abiertos de un cliente, lo más próximo primero, como los
 * pinta la pestaña Resumen de la ficha. JS los saca de
 * window._COMPROMISOS (el onValue de /compromisos); aquí salen de
 * FirebaseNativeBridge.nodo("compromisos")?.valor, que es el MISMO nodo
 * leído por el SDK nativo.
 *
 * OJO: esto es SOLO la sección de pendientes DE LA FICHA. El panel
 * «Pendientes del cliente» (PendientesClienteSheet, alimentado por
 * _datosFicha de compromisos.js) es otra pieza y no pasa por aquí.
 *
 * ─────────────────────────────────────────────────────────────────
 * JS AL PIE DE LA LETRA
 * ─────────────────────────────────────────────────────────────────
 *  · El recorrido es el de `for (const id in todos)` sobre lo que da
 *    snap.val(): primero las claves que son índice de arreglo, luego las
 *    demás en el orden de Firebase (FichaContrato.ORDEN_OBJECT_VALUES).
 *    El SDK de Android entrega un HashMap sin orden: se ordena aquí. Si
 *    el nodo llega como arreglo, en el orden de sus índices.
 *  · `x.clienteKey !== clienteKey` y `x.estado !== 'pendiente'` son
 *    estrictos: una clave guardada como número nunca es la del cliente.
 *  · El orden: por el día de calendario (`_fechaDeCalendario`, lo
 *    ilegible al final como Infinity) y, en el mismo día, por la hora
 *    con `localeCompare`. `Infinity - Infinity` es NaN, y NaN || … pasa
 *    a la hora: dos ilegibles se ordenan por su hora.
 *  · `localeCompare` es la ICU del WebView. Lo que guarda la app en
 *    `hora` es «HH:MM» (el <input type=time> y el TimePicker de la
 *    hoja nativa) o nada; ahí el orden de la ICU es el de los pesos
 *    primarios de la CLDR: '-' < ':' < '.' < dígitos. Eso se reproduce
 *    exacto (lo mide herramientas/espejo-ficha-acciones.mjs contra la
 *    ICU real). Una hora con letras no la escribe la app: se ordena por
 *    código y el espejo del teléfono lo diría.
 *  · Los campos: `_fichaFecha(x.fecha) || String(x.fecha || '')`,
 *    `fmt(x.monto)` solo si es un pago con monto, y `x.nota || ''`
 *    CRUDA (un número sigue siendo número en el JSON).
 *
 * Kotlin puro, sin Android: lo prueba FichaPendientesTest en el CI y
 * herramientas/espejo-ficha-acciones.mjs contra la función real.
 */
object FichaPendientes {

    /** Lo que JS mete en `pendientesJson` (antes de JSON.stringify): [{fecha, monto, texto}]. */
    fun armar(compromisos: Any?, clienteKey: String): List<Map<String, Any?>> {
        val abiertos = ArrayList<Map<*, *>>()
        for (x in enOrdenJs(compromisos)) {
            // `if(!x || x.clienteKey !== clienteKey) continue`: lo que no es
            // objeto no tiene .clienteKey y se salta igual.
            val m = x as? Map<*, *> ?: continue
            if (m["clienteKey"] != clienteKey) continue
            if (m["estado"] != "pendiente") continue
            abiertos.add(m)
        }
        // sortedWith es estable, como el sort de V8.
        return abiertos.sortedWith(ORDEN).map { x ->
            val fecha = FichaContrato.fichaFecha(x["fecha"])
            linkedMapOf<String, Any?>(
                "fecha" to fecha.ifEmpty { FichaContrato.texto(FichaContrato.o(x["fecha"], "")) },
                "monto" to (if (x["tipo"] == "pago" && FichaContrato.verdadero(x["monto"])) FichaContrato.fmt(x["monto"]) else ""),
                "texto" to FichaContrato.o(x["nota"], ""),
            )
        }
    }

    /** `for (const id in (snap.val() || {}))`: los valores en el orden en que JS los recorre. */
    private fun enOrdenJs(v: Any?): List<Any?> = when {
        !FichaContrato.verdadero(v) -> emptyList()
        v is List<*> -> v.toList()
        v is Map<*, *> -> v.keys.map { it.toString() }.sortedWith(FichaContrato.ORDEN_OBJECT_VALUES).map { v[it] }
        // Un texto da sus letras, que no tienen .clienteKey; un número o true, nada.
        else -> emptyList()
    }

    /** `(cuando(a) - cuando(b)) || String(a.hora||'').localeCompare(String(b.hora||''))`. */
    private val ORDEN = Comparator<Map<*, *>> { a, b ->
        val d = cuando(a) - cuando(b)
        if (!d.isNaN() && d != 0.0) (if (d < 0.0) -1 else 1)
        else compararComoLocale(hora(a), hora(b))
    }

    private fun cuando(x: Map<*, *>): Double {
        val t = FichaContrato.fechaDeCalendario(x["fecha"])
        return if (t.isNaN()) Double.POSITIVE_INFINITY else t
    }

    private fun hora(x: Map<*, *>): String = FichaContrato.texto(FichaContrato.o(x["hora"], ""))

    /** Peso primario de la CLDR raíz para lo que puede traer una hora; -1 = fuera de ese alfabeto. */
    private fun peso(c: Char): Int = when (c) {
        '-' -> 0
        ':' -> 1
        '.' -> 2
        in '0'..'9' -> 10 + (c - '0')
        else -> -1
    }

    /**
     * `a.localeCompare(b)` para horas: letra por letra con los pesos de
     * arriba, y la más corta primero si una es principio de la otra.
     * Fuera de ese alfabeto, orden de código (ver la cabecera).
     */
    fun compararComoLocale(a: String, b: String): Int {
        if (a.all { peso(it) >= 0 } && b.all { peso(it) >= 0 }) {
            val n = minOf(a.length, b.length)
            for (i in 0 until n) {
                val d = peso(a[i]) - peso(b[i])
                if (d != 0) return if (d < 0) -1 else 1
            }
            return Integer.signum(a.length - b.length)
        }
        return Integer.signum(a.compareTo(b))
    }
}
