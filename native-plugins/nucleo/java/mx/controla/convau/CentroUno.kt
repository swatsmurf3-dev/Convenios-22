package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * CentroUno — el Centro de envío de uno en uno (v447)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo pidió Angel: el panel del Centro obliga a bajar mucho. Con el Centro
 * MANDANDO (el esquema trae un `relevo`), esto reacomoda el esquema que ya
 * armó CentroEnvio (el espejo de centro-envio.js, que no se toca) para que
 * se lea de uno en uno. PLAN-GALA.md §19.
 *
 *  · Arriba la cifra («3 /6 ENVIADOS HOY») y, justo debajo, el cliente en
 *    turno con su mensaje (y los que necesitan tu mano).
 *  · El botón de mandar de la tarjeta se quita: lo hace el relevo, que va
 *    fijo abajo desde el principio (`desde` = -1), con el mismo texto
 *    («Mandar a Fulano», «Ya lo mandé · sigue Mengana»).
 *  · «Siguientes», «En la cola» y «Ruta de hoy» se pliegan en un renglón
 *    «Faltan N» con los primeros nombres; tocarlo los despliega debajo
 *    (estado de presentación, `abierto`).
 *  · Lo demás (elegidos, generar, cambiar la selección, resumen,
 *    reiniciar) queda abajo, en su orden.
 *
 * Sin relevo (eligiendo, resumen, o mandando sin nadie en turno) el
 * esquema pasa igual. Kotlin puro: lo prueba CentroUnoTest.
 */
object CentroUno {

    const val TIPO_FALTAN = "faltan"
    /** La acción local del renglón «Faltan N» (no va a CentroEnvio). */
    const val CLAVE_FALTAN = "ceFaltan"

    private val CUENTA = Regex("·\\s*(\\d+)\\s*$")

    private fun texto(x: Any?): String = x as? String ?: ""

    private fun esPlegable(c: Map<String, Any?>): Boolean {
        val et = texto(c["etiqueta"])
        return when (c["tipo"]) {
            "filas" -> et.startsWith("Siguientes") || et.startsWith("Ruta de hoy")
            "dato" -> et == "En la cola"
            else -> false
        }
    }

    /** «Siguientes · 12» → 12. Sin número legible, los renglones que trae. */
    fun cuentaDe(c: Map<String, Any?>): Int {
        CUENTA.find(texto(c["etiqueta"]))?.groupValues?.get(1)?.toIntOrNull()?.let { return it }
        return (c["filas"] as? List<*>)?.size ?: 0
    }

    fun aplica(campos: List<Map<String, Any?>>): Boolean = campos.any { it["tipo"] == "relevo" }

    fun ordenar(campos: List<Map<String, Any?>>, abierto: Boolean): List<Map<String, Any?>> {
        if (!aplica(campos)) return campos
        val relevo = campos.first { it["tipo"] == "relevo" }
        val claveRelevo = texto(relevo["clave"])

        val corte = campos.indexOfFirst { it["tipo"] == "dato" && it["etiqueta"] == "Clientes elegidos" }
            .let { if (it >= 0) it else campos.indexOfFirst { c -> !(c["tipo"] == "dato" && c["grande"] == true) } }
            .let { if (it < 0) campos.size else it }
        val cabeza = campos.subList(0, corte)
        val cuerpo = campos.subList(corte, campos.size)

        val turno = ArrayList<Map<String, Any?>>()
        val plegables = ArrayList<Map<String, Any?>>()
        val resto = ArrayList<Map<String, Any?>>()
        for (c in cuerpo) {
            when {
                c["tipo"] == "relevo" -> turno.add(LinkedHashMap(c).apply { put("desde", -1L) })
                c["tipo"] == "mensajes" && c["clave"] == "previa" -> turno.add(sinMandar(c, claveRelevo))
                c["tipo"] == "mensajes" -> turno.add(c)
                esPlegable(c) -> plegables.add(c)
                else -> resto.add(c)
            }
        }

        val out = ArrayList<Map<String, Any?>>(cabeza)
        out.addAll(turno)
        val grupos = plegables.filter { it["tipo"] == "filas" }
        if (grupos.isNotEmpty()) {
            val n = grupos.sumOf { cuentaDe(it) }
            val nombres = grupos.flatMap { g -> (g["filas"] as? List<*>).orEmpty().mapNotNull { f -> texto((f as? Map<*, *>)?.get("titulo")).ifBlank { null } } }
            val vistos = nombres.take(2)
            val mas = n - vistos.size
            val linea = vistos.joinToString(" · ") + if (mas > 0) " y " + ClientesGala.miles(mas) + " más" else ""
            out.add(linkedMapOf(
                "tipo" to TIPO_FALTAN, "clave" to CLAVE_FALTAN,
                "etiqueta" to "Faltan " + ClientesGala.miles(n),
                "texto" to linea.ifBlank { ClientesGala.clientes(n) },
                "abierto" to abierto,
            ))
            if (abierto) out.addAll(plegables)
        } else {
            out.addAll(plegables)
        }
        out.addAll(resto)
        return out
    }

    /** La tarjeta en turno sin su botón de mandar (lo hace el relevo, fijo abajo). */
    private fun sinMandar(c: Map<String, Any?>, claveRelevo: String): Map<String, Any?> {
        if (claveRelevo.isBlank()) return c
        val items = (c["items"] as? List<*>)?.map { it ->
            val m = it as? Map<*, *> ?: return@map it
            val acciones = (m["acciones"] as? List<*>)?.filter { a -> (a as? Map<*, *>)?.get("clave") != claveRelevo }
            LinkedHashMap<String, Any?>().apply {
                for ((k, v) in m) put(k.toString(), v)
                if (acciones != null) put("acciones", acciones)
            }
        } ?: return c
        return LinkedHashMap(c).apply { put("items", items) }
    }
}
