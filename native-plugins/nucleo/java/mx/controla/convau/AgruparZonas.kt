package mx.controla.convau

import java.text.Normalizer

/**
 * ═══════════════════════════════════════════════════════════════════
 * AgruparZonas — www/agrupar-zonas.js, en Kotlin (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Ajustes → Zonas → «Proponer agrupamiento por cercanía», sin JS. Junta
 * las colonias vecinas de pocos clientes en zonas de trabajo con las
 * coordenadas MEDIDAS (domLat/domLng). Todo el porqué —el piso de diez
 * clientes, el diámetro de 1500 m, «el más chico primero», no inventar
 * nombres ni coordenadas— está en la cabecera de agrupar-zonas.js y no
 * se repite aquí: esto es la traducción literal, línea por línea.
 *
 * LO QUE SE CUIDA PARA QUE DÉ LO MISMO QUE V8:
 *  · `Math.hypot` es el de V8 (CarteraContrato.hypotV8), no el de Java.
 *  · `Math.cos` es StrictMath.cos: el fdlibm que también usa V8.
 *  · `localeCompare(b, 'es')` es HoyContrato.compararEs (la tabla medida
 *    contra la ICU), no java.text.Collator.
 *  · `Number(v)` y `String(v)` con las reglas de JS (CarteraContrato /
 *    Escrituras): "23.75" es una coordenada, "" no, {} tampoco.
 *  · `Math.round` de JS (el .5 va hacia +∞).
 *  · Los `sort` son estables, como el de V8.
 *
 * herramientas/espejo-ajustes.mjs corre el agrupar-zonas.js REAL sobre
 * carteras al azar y genera AgruparZonasTest.kt con lo que dio; si este
 * archivo se aparta, la prueba falla en el CI.
 *
 * Kotlin puro, sin Android.
 */
object AgruparZonas {

    const val PISO_CLIENTES = 10
    const val DIAMETRO_MAX_M = 1500.0

    private const val R_TIERRA = 6371000.0

    /** Un cliente de getList(): `{...v, _k: k}`. */
    class Cli(val k: String, val v: Map<String, Any?>)

    class Punto(val lat: Double, val lng: Double)

    /** Una fila por colonia (centrosDeZona). lat/lng/radio null = sin coordenada. */
    class Fila(val zona: String, val n: Int, val conCoordenada: Int, val lat: Double?, val lng: Double?, val radio: Double?)

    class Grupo(
        val nombre: String,
        val zonas: List<String>,
        val n: Int,
        val radio: Long,
        val lat: Double,
        val lng: Double,
        val corto: Boolean,
        val fija: Boolean,
        val absorbe: List<String>,
    )

    class Propuesta(
        val grupos: List<Grupo>,
        val sinCoordenada: List<Fila>,
        val zonasAntes: Int,
        val zonasDespues: Int,
        val piso: Int,
        val diametro: Double,
    )

    class Cambio(val clave: String?, val numCliente: Any?, val nombre: Any?, val de: String, val a: String)

    class Plan(val cambios: List<Cambio>, val zonasQueQuedan: List<String>, val zonasARetirar: List<String>)

    class Reponer(val clave: String, val numCliente: Any?, val zona: Any?)

    class PlanDeshacer(val reponer: List<Reponer>, val zonasAReponer: List<String>)

    /** Metros entre dos puntos (equirectangular, como el JS). */
    fun metros(aLat: Double, aLng: Double, bLat: Double, bLng: Double): Double {
        val k = StrictMath.cos((aLat + bLat) / 2 * Math.PI / 180)
        val dy = (bLat - aLat) * Math.PI / 180 * R_TIERRA
        val dx = (bLng - aLng) * Math.PI / 180 * R_TIERRA * k
        return CarteraContrato.hypotV8(dx, dy)
    }

    /** puntoDe(c): acepta domLat/domLng o lat/lng; 0,0 y fuera de rango no son punto. */
    fun puntoDe(c: Map<String, Any?>): Punto? {
        val la = num(if (c["domLat"] != null) c["domLat"] else c["lat"]) ?: return null
        val ln = num(if (c["domLng"] != null) c["domLng"] else c["lng"]) ?: return null
        if (la == 0.0 && ln == 0.0) return null
        if (la < -90 || la > 90 || ln < -180 || ln > 180) return null
        return Punto(la, ln)
    }

    /** `_num(v)`: null o '' no es número; lo demás, Number(v) si es finito. */
    private fun num(v: Any?): Double? {
        if (v == null || v == "") return null
        val n = CarteraContrato.numeroJs(v)
        return if (n.isNaN() || n.isInfinite()) null else n
    }

    /** `_txt(v)`: String(v ?? '').trim(). */
    fun txt(v: Any?): String = if (v == null) "" else Escrituras.recortarJs(Escrituras.textoJs(v))

    fun centrosDeZona(clientes: List<Cli>): List<Fila> {
        val porZona = LinkedHashMap<String, Pair<IntArray, MutableList<Punto>>>()
        for (c in clientes) {
            val z = txt(c.v["zona"])
            if (z.isEmpty()) continue
            val f = porZona.getOrPut(z) { IntArray(1) to mutableListOf() }
            f.first[0]++
            val p = puntoDe(c.v)
            if (p != null) f.second.add(p)
        }
        val filas = ArrayList<Fila>()
        for ((zona, f) in porZona) {
            val centro = centro(f.second)
            filas.add(Fila(zona, f.first[0], f.second.size, centro?.lat, centro?.lng,
                if (centro != null) radio(centro, f.second) else null))
        }
        return filas.sortedWith { a, b -> porTamanoLuegoNombre(a.n, a.zona, b.n, b.zona) }
    }

    private fun centro(puntos: List<Punto>): Punto? {
        if (puntos.isEmpty()) return null
        var la = 0.0
        var ln = 0.0
        for (p in puntos) { la += p.lat; ln += p.lng }
        return Punto(la / puntos.size, ln / puntos.size)
    }

    private fun radio(centro: Punto, puntos: List<Punto>): Double {
        var m = 0.0
        for (p in puntos) m = maxJs(m, metros(centro.lat, centro.lng, p.lat, p.lng))
        return m
    }

    /** Math.max de JS: NaN gana. */
    private fun maxJs(a: Double, b: Double): Double = if (a.isNaN() || b.isNaN()) Double.NaN else Math.max(a, b)

    private fun porTamanoLuegoNombre(an: Int, az: String, bn: Int, bz: String): Int {
        if (bn != an) return bn - an
        return HoyContrato.compararEs(az, bz)
    }

    /** `_clave(z)`: sin acentos, en minúsculas, recortada. */
    fun clave(z: Any?): String {
        val t = if (HoyContrato.verdadero(z)) Escrituras.textoJs(z) else ""
        val sinMarcas = Normalizer.normalize(t, Normalizer.Form.NFD).replace(Regex("[\\u0300-\\u036f]"), "")
        return Escrituras.recortarJs(sinMarcas.lowercase())
    }

    private class G(
        val zonas: List<String>,
        val n: Int,
        val puntos: List<Punto>,
        val lat: Double,
        val lng: Double,
        val radio: Double,
        val fija: Boolean,
    )

    /** Signo de una resta de JS usada como comparador (NaN cuenta como 0). */
    private fun signo(d: Double): Int = if (d < 0) -1 else if (d > 0) 1 else 0

    fun proponerGrupos(
        clientes: List<Cli>,
        excluidas: List<Any?> = emptyList(),
        piso: Int = PISO_CLIENTES,
        diametro: Double = DIAMETRO_MAX_M,
    ): Propuesta {
        val fuera = excluidas.map { clave(it) }.toSet()

        val filas = centrosDeZona(clientes)
        val sinCoordenada = filas.filter { it.lat == null }
        val ubicables = filas.filter { it.lat != null }

        val puntosPorZona = HashMap<String, MutableList<Punto>>()
        for (c in clientes) {
            val z = txt(c.v["zona"])
            if (z.isEmpty()) continue
            val p = puntoDe(c.v) ?: continue
            puntosPorZona.getOrPut(z) { mutableListOf() }.add(p)
        }

        val g = ArrayList<G>()
        for (f in ubicables) {
            g.add(G(listOf(f.zona), f.n, (puntosPorZona[f.zona] ?: emptyList<Punto>()).toList(),
                f.lat!!, f.lng!!, f.radio!!, fuera.contains(clave(f.zona))))
        }

        var vueltas = 0
        val tope = g.size * 4 + 10
        while (vueltas++ < tope) {
            val chicos = g.indices
                .filter { !g[it].fija && g[it].n < piso }
                .sortedWith { ia, ib ->
                    val a = g[ia]
                    val b = g[ib]
                    val r1 = a.n - b.n
                    if (r1 != 0) return@sortedWith signo(r1.toDouble())
                    val r2 = a.lat - b.lat
                    if (r2 != 0.0 && !r2.isNaN()) return@sortedWith signo(r2)
                    val r3 = a.lng - b.lng
                    if (r3 != 0.0 && !r3.isNaN()) return@sortedWith signo(r3)
                    HoyContrato.compararEs(a.zonas[0], b.zonas[0])
                }
            if (chicos.isEmpty()) break

            var fundio = false
            for (iChico in chicos) {
                val chico = g[iChico]
                val candidatos = g.indices
                    .filter { it != iChico && !g[it].fija }
                    .sortedWith { ia, ib ->
                        signo(metros(chico.lat, chico.lng, g[ia].lat, g[ia].lng) -
                            metros(chico.lat, chico.lng, g[ib].lat, g[ib].lng))
                    }
                for (iVecino in candidatos) {
                    val vecino = g[iVecino]
                    val puntos = chico.puntos + vecino.puntos
                    val c = centro(puntos)!!
                    val r = radio(c, puntos)
                    if (r * 2 > diametro) continue
                    g[iVecino] = G(vecino.zonas + chico.zonas, vecino.n + chico.n, puntos, c.lat, c.lng, r, false)
                    g.removeAt(iChico)
                    fundio = true
                    break
                }
                if (fundio) break
            }
            if (!fundio) break
        }

        val nPorZona = HashMap<String, Int>()
        for (f in filas) if (!nPorZona.containsKey(f.zona)) nPorZona[f.zona] = f.n
        val grupos = g.map { x ->
            val zonas = x.zonas.sortedWith { a, b ->
                val na = nPorZona[a] ?: 0
                val nb = nPorZona[b] ?: 0
                if (nb != na) nb - na else HoyContrato.compararEs(a, b)
            }
            Grupo(
                nombre = zonas[0], zonas = zonas, n = x.n, radio = redondearJs(x.radio),
                lat = x.lat, lng = x.lng, corto = x.n < piso, fija = x.fija, absorbe = zonas.drop(1),
            )
        }.sortedWith { a, b -> if (b.n != a.n) b.n - a.n else HoyContrato.compararEs(a.nombre, b.nombre) }

        return Propuesta(grupos, sinCoordenada, filas.size, grupos.size + sinCoordenada.size, piso, diametro)
    }

    /** Math.round de JS para un número finito: el .5 va hacia +∞. */
    fun redondearJs(x: Double): Long {
        val f = Math.floor(x)
        return (if (x - f >= 0.5) f + 1 else f).toLong()
    }

    fun planDeAgrupar(clientes: List<Cli>, grupos: List<Grupo>): Plan {
        val destino = HashMap<String, String>()
        for (gr in grupos) for (z in gr.zonas) {
            if (z == gr.nombre) continue
            destino[z] = gr.nombre
        }
        val cambios = ArrayList<Cambio>()
        for (c in clientes) {
            val z = txt(c.v["zona"])
            if (z.isEmpty()) continue
            val a = destino[z] ?: continue
            if (a == z) continue
            // `c._k || c.clave || null`: _k es la clave de getList (siempre texto).
            val clave: String? = if (c.k.isNotEmpty()) c.k
                else if (HoyContrato.verdadero(c.v["clave"])) Escrituras.textoJs(c.v["clave"]) else null
            cambios.add(Cambio(clave, CarteraContrato.oJs(c.v["numCliente"], ""), CarteraContrato.oJs(c.v["nombre"], ""), z, a))
        }
        val quedan = LinkedHashSet<String>()
        for (gr in grupos) quedan.add(gr.nombre)
        val retirar = ArrayList<String>()
        for (gr in grupos) retirar.addAll(gr.absorbe)
        return Plan(cambios, quedan.sortedWith { a, b -> HoyContrato.compararEs(a, b) }, retirar)
    }

    /**
     * planDeDesagrupar(recibo): cada cliente vuelve a su `de`. El recibo es
     * el JSON que se guardó al aplicar (PrefsNativas convau_grupos_recibo_v1).
     */
    fun planDeDesagrupar(recibo: Any?): PlanDeshacer {
        val reponer = ArrayList<Reponer>()
        val cambios = (recibo as? Map<*, *>)?.get("cambios") as? List<*> ?: emptyList<Any?>()
        for (x in cambios) {
            val c = x as? Map<*, *> ?: continue
            val clave = c["clave"]
            if (!HoyContrato.verdadero(clave)) continue
            reponer.add(Reponer(Escrituras.textoJs(clave), c["numCliente"], c["de"]))
        }
        val zonas = LinkedHashSet<String>()
        for (r in reponer) zonas.add(Escrituras.textoJs(r.zona))
        return PlanDeshacer(reponer, zonas.sortedWith { a, b -> HoyContrato.compararEs(a, b) })
    }

    // ── Árboles, para comparar con JS y para guardar el recibo ──────

    fun aArbol(p: Propuesta): Map<String, Any?> = linkedMapOf(
        "grupos" to p.grupos.map { aArbol(it) },
        "sinCoordenada" to p.sinCoordenada.map { aArbol(it) },
        "zonasAntes" to p.zonasAntes.toLong(),
        "zonasDespues" to p.zonasDespues.toLong(),
        "piso" to p.piso.toLong(),
        "diametro" to p.diametro,
    )

    fun aArbol(g: Grupo): Map<String, Any?> = linkedMapOf(
        "nombre" to g.nombre, "zonas" to g.zonas, "n" to g.n.toLong(), "radio" to g.radio,
        "lat" to g.lat, "lng" to g.lng, "corto" to g.corto, "fija" to g.fija, "absorbe" to g.absorbe,
    )

    fun aArbol(f: Fila): Map<String, Any?> = linkedMapOf(
        "zona" to f.zona, "n" to f.n.toLong(), "conCoordenada" to f.conCoordenada.toLong(),
        "lat" to f.lat, "lng" to f.lng, "radio" to f.radio,
    )

    fun aArbol(c: Cambio): Map<String, Any?> = linkedMapOf(
        "clave" to c.clave, "numCliente" to c.numCliente, "nombre" to c.nombre, "de" to c.de, "a" to c.a,
    )

    fun aArbol(p: Plan): Map<String, Any?> = linkedMapOf(
        "cambios" to p.cambios.map { aArbol(it) },
        "zonasQueQuedan" to p.zonasQueQuedan,
        "zonasARetirar" to p.zonasARetirar,
    )

    fun aArbol(p: PlanDeshacer): Map<String, Any?> = linkedMapOf(
        "reponer" to p.reponer.map { linkedMapOf("clave" to it.clave, "numCliente" to it.numCliente, "zona" to it.zona) },
        "zonasAReponer" to p.zonasAReponer,
    )
}
