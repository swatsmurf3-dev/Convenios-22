package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * ContactoCompartido — los intentos de contacto en Firebase, para que
 * todos los teléfonos del gestor vean lo mismo (v465)
 * ═══════════════════════════════════════════════════════════════════
 *
 * García usa dos teléfonos: cada uno guardaba sus intentos (Contacto,
 * GalaEstado) y Hoy decía 1029 en uno y 995 en el otro; la regla de los 3
 * días no lo protegía entre teléfonos. PLAN-GALA.md §32.
 *
 * EL NODO, en la base del gestor y fuera de `clientes` (una escritura ahí
 * hace releer la cartera entera en todos los teléfonos):
 *
 *   intentosContacto/<clienteId>/<ms>_<tipo> = { t, ms, d }
 *
 * `t` es la clave del tipo (Contacto.Tipo), `ms` la hora y `d` el detalle,
 * solo si lo hay (el nombre de la referencia de un recado). La clave sale
 * del intento: el mismo intento escrito dos veces cae en el mismo lugar.
 *
 * Aquí solo se decide qué se escribe y cómo se junta; lo escribe y lo lee
 * IntentosCompartidos (gala). Kotlin PURO (CLAUDE.md §1): sin Android. Lo
 * prueba ContactoCompartidoTest.
 */
object ContactoCompartido {

    /** El nodo en la base del gestor (con su regla en REGLAS-FIREBASE.txt). */
    const val NODO = "intentosContacto"

    private const val DIA_MS = 24L * 60 * 60 * 1000

    /** Dos intentos del mismo tipo y detalle a menos de esto son el mismo (como Contacto.anotar). */
    private const val MISMO_MS = 60_000L

    /** La clave del intento dentro de su cliente: «1759849200000_e». */
    fun clave(i: Contacto.Intento): String = i.ms.toString() + "_" + i.tipo.clave

    /** El valor que se escribe. */
    fun valor(i: Contacto.Intento): Map<String, Any> =
        if (i.detalle.isEmpty()) linkedMapOf("t" to i.tipo.clave, "ms" to i.ms)
        else linkedMapOf("t" to i.tipo.clave, "ms" to i.ms, "d" to i.detalle)

    /**
     * El nodo leído (el valor de DataSnapshot: Map, Long, Double, String):
     * clienteId → intentos, del más viejo al más nuevo. Lo que no se
     * entiende se salta; un nodo vacío o roto da un mapa vacío.
     */
    fun leer(nodo: Any?): Map<String, List<Contacto.Intento>> {
        val o = nodo as? Map<*, *> ?: return emptyMap()
        val out = LinkedHashMap<String, List<Contacto.Intento>>()
        for ((k, v) in o) {
            val id = k as? String ?: continue
            if (id.isBlank()) continue
            val hijos = v as? Map<*, *> ?: continue
            val l = ArrayList<Contacto.Intento>(hijos.size)
            for (h in hijos.values) {
                val m = h as? Map<*, *> ?: continue
                val tipo = Contacto.Tipo.values().firstOrNull { it.clave == m["t"] } ?: continue
                val ms = (m["ms"] as? Number)?.toDouble() ?: continue
                if (ms.isNaN() || ms.isInfinite() || ms <= 0.0) continue
                l.add(Contacto.Intento(tipo, ms.toLong(), (m["d"] as? String)?.trim() ?: ""))
            }
            if (l.isNotEmpty()) out[id] = l.sortedBy { it.ms }
        }
        return out
    }

    private fun mismo(a: Contacto.Intento, b: Contacto.Intento): Boolean =
        a.tipo == b.tipo && a.detalle == b.detalle && Math.abs(a.ms - b.ms) < MISMO_MS

    /** Los intentos de este teléfono y los de arriba, sin repetir, del más viejo al más nuevo. */
    fun unir(propios: List<Contacto.Intento>, remotos: List<Contacto.Intento>): List<Contacto.Intento> {
        if (remotos.isEmpty()) return propios
        if (propios.isEmpty()) return remotos
        val out = ArrayList(propios)
        for (r in remotos) if (out.none { mismo(it, r) }) out.add(r)
        return out.sortedBy { it.ms }
    }

    /**
     * Lo que hay que escribir en el nodo para que quede al día: por ruta
     * relativa al nodo («<clienteId>/<clave>»), el valor de lo que se sube
     * o null para lo que se borra. Vacío = nada que hacer.
     *
     *  · Se sube lo de este teléfono de los últimos DIAS_HISTORIAL días que
     *    no está arriba.
     *  · Se borra de arriba lo de más de DIAS_HISTORIAL días y, por
     *    cliente, lo que pase de TOPE_POR_CLIENTE (los más viejos primero;
     *    lo que se iba a subir y no cabe, no se sube).
     */
    fun cambios(
        propios: Map<String, List<Contacto.Intento>>,
        remotos: Map<String, List<Contacto.Intento>>,
        ahoraMs: Long,
    ): Map<String, Any?> {
        val limite = ahoraMs - Contacto.DIAS_HISTORIAL * DIA_MS
        val out = LinkedHashMap<String, Any?>()
        for (id in (propios.keys + remotos.keys)) {
            if (id.isBlank() || id.contains('/')) continue
            val arriba = remotos[id] ?: emptyList()
            for (r in arriba) if (r.ms < limite) out["$id/" + clave(r)] = null
            val vivos = arriba.filter { it.ms >= limite }
            val subir = (propios[id] ?: emptyList()).filter { p -> p.ms >= limite && vivos.none { mismo(it, p) } }
            val todos = (vivos.map { it to true } + subir.map { it to false }).sortedBy { it.first.ms }
            val sobran = todos.size - Contacto.TOPE_POR_CLIENTE
            for ((n, par) in todos.withIndex()) {
                val (i, esDeArriba) = par
                if (n < sobran) {
                    if (esDeArriba) out["$id/" + clave(i)] = null
                } else if (!esDeArriba) {
                    out["$id/" + clave(i)] = valor(i)
                }
            }
        }
        return out
    }
}
