package mx.controla.convau

import java.util.Calendar
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * ═══════════════════════════════════════════════════════════════════
 * Ruta — el orden del día, en Kotlin
 * ═══════════════════════════════════════════════════════════════════
 *
 * SEGUNDA PIEZA DE LÓGICA QUE BAJA DEL WEBVIEW
 *
 * Cartera.kt trajo los cálculos de un cliente suelto: cuánto debe, si
 * está vencido, qué calidad tiene. Esto trae la otra mitad de lo que
 * hoy decide index.html: a quién le toca hoy, quién entra en la ruta y
 * en qué orden se recorre.
 *
 * La pantalla de Ruta ya es nativa desde hace versiones —RutaSheet,
 * RutaListaAdapter—, pero recibe la lista YA resuelta desde JS en cada
 * snapshot. Es la última pieza de esa pantalla que sigue arriba.
 *
 * ─────────────────────────────────────────────────────────────────
 * NADIE LO LLAMA TODAVÍA — Y ES A PROPÓSITO
 * ─────────────────────────────────────────────────────────────────
 * Igual que Cartera.kt en su día: este archivo se añade sin conectarse
 * a nada. La app sigue armando la ruta en JS exactamente como ayer. Si
 * algo aquí estuviera mal, no puede romper nada.
 *
 * ─────────────────────────────────────────────────────────────────
 * PORTADO LÍNEA POR LÍNEA, NO "MEJORADO"
 * ─────────────────────────────────────────────────────────────────
 * Hay tres sitios donde la tentación de mejorar rompería la ruta de un
 * día sin avisar. Están marcados uno por uno más abajo, y los tres los
 * vigila herramientas/espejo-ruta.mjs, que compara este archivo contra
 * el JS de producción sobre 2,000 rutas generadas sin compilar nada.
 *
 * El origen de cada función está anotado con su archivo.
 */
object Ruta {

    /** Radio de la Tierra en km — index.html, _distKm. */
    private const val R_TIERRA_KM = 6371.0

    /**
     * Una parada resuelta: el cliente y a qué distancia quedó de la
     * parada anterior (no del inicio — es la distancia del salto).
     */
    data class Parada(
        val cliente: Cartera.Cliente,
        val distKm: Double,
    )

    /** Lo que devuelve derivar(): la ruta ordenada y los que se quedan fuera. */
    data class Derivacion(
        val ordenados: List<Parada>,
        val sinUbicacion: List<Cartera.Cliente>,
    )

    /** Dónde está el cobrador ahora mismo. */
    data class Punto(val lat: Double, val lng: Double)

    /**
     * index.html — _distKm(lat1,lng1,lat2,lng2)
     *
     * Haversine en kilómetros. Traducción directa: las dos operan en
     * Double IEEE-754, así que el resultado es idéntico bit a bit.
     *
     * Con una coordenada nula el JS mete `undefined` en la aritmética y
     * saca NaN. Aquí entra NaN explícito por el mismo camino, para que
     * la comparación de más abajo se comporte igual.
     */
    fun distanciaKm(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Double {
        val dLat = (lat2 - lat1) * PI / 180
        val dLng = (lng2 - lng1) * PI / 180
        val a = sin(dLat / 2).pow(2) +
            cos(lat1 * PI / 180) * cos(lat2 * PI / 180) * sin(dLng / 2).pow(2)
        return R_TIERRA_KM * 2 * atan2(sqrt(a), sqrt(1 - a))
    }

    /**
     * index.html — new Date().toLocaleDateString('es-MX')
     *
     * ═══ TRAMPA Nº1, Y ES LA QUE MÁS CARO SALDRÍA ═══
     *
     * Esta cadena es contra la que se compara el historial para saber
     * si un cliente YA se cobró hoy. El JS produce "12/8/2026", sin
     * ceros delante. Si aquí se usara un DateFormat de Android con
     * Locale("es","MX") saldría "12/08/2026" — parecidísimo, y
     * distinto.
     *
     * Con esa diferencia NINGÚN cobro del día se reconocería: todos los
     * clientes ya cobrados reaparecerían en la ruta y el gestor los
     * volvería a visitar. Por eso se arma a mano y por eso el espejo lo
     * comprueba antes que ninguna otra cosa.
     */
    fun fechaHoyMx(ahoraMs: Long): String {
        val cal = Calendar.getInstance()
        cal.timeInMillis = ahoraMs
        return "${cal.get(Calendar.DAY_OF_MONTH)}/${cal.get(Calendar.MONTH) + 1}/${cal.get(Calendar.YEAR)}"
    }

    /**
     * index.html — _ordenarPorProximidad(clientes, locInicio)
     *
     * Vecino más cercano: desde donde está el cobrador, la casa más
     * próxima; desde ésa, la siguiente más próxima, y así. No es la
     * ruta óptima —eso es otro problema— pero es la que la app da hoy.
     *
     * ═══ TRAMPA Nº2: EL EMPATE ═══
     * La comparación es `d < distMin` ESTRICTA. Con dos casas a la
     * misma distancia gana la que venía antes en la lista. Un `<=`
     * daría la otra y la ruta saldría en otro orden sin motivo
     * aparente. Pasa de verdad: dos clientes en el mismo edificio
     * comparten coordenada.
     *
     * ═══ TRAMPA Nº3: TODO NaN ═══
     * `distMin` arranca en infinito y toda comparación con NaN es
     * falsa, así que si ninguna distancia se puede calcular se devuelve
     * el primero de la lista con distancia infinita. Es lo que hace el
     * JS. No se "arregla" aquí: se arreglaría en los dos a la vez.
     */
    fun ordenarPorProximidad(
        clientes: List<Cartera.Cliente>,
        inicio: Punto,
    ): List<Parada> {
        val rest = clientes.toMutableList()
        val orden = ArrayList<Parada>(clientes.size)
        var actualLat = inicio.lat
        var actualLng = inicio.lng
        while (rest.isNotEmpty()) {
            var idxMin = 0
            var distMin = Double.POSITIVE_INFINITY
            for (i in rest.indices) {
                val c = rest[i]
                val d = distanciaKm(
                    actualLat, actualLng,
                    c.domLat ?: Double.NaN, c.domLng ?: Double.NaN,
                )
                if (d < distMin) {
                    distMin = d
                    idxMin = i
                }
            }
            val elegido = rest.removeAt(idxMin)
            orden.add(Parada(elegido, distMin))
            actualLat = elegido.domLat ?: Double.NaN
            actualLng = elegido.domLng ?: Double.NaN
        }
        return orden
    }

    /**
     * index.html — enScope(c) dentro de _rutaDerivar
     *
     * `zonaActiva == null` es "toda la cartera", no "sin zona". Son dos
     * cosas distintas y el JS las distingue con una cadena literal.
     *
     * El `!c.zona` del JS es una comprobación de valor vacío: cadena
     * vacía, null y undefined cuentan todos como "Sin zona". Por eso
     * aquí es isNullOrEmpty() y no `== null`.
     */
    fun enAlcance(c: Cartera.Cliente, zonaActiva: String?): Boolean {
        if (zonaActiva == null) return true
        if (zonaActiva == "Sin zona") return c.zona.isNullOrEmpty()
        return (c.zona ?: "") == zonaActiva
    }

    /**
     * index.html — _rutaDerivar(snaps)
     *
     * Quién entra en la ruta de hoy y en qué orden.
     *
     * Entra un cliente si le toca hoy, no se ha cobrado todavía, no
     * está liquidado y cae dentro de la zona activa. Y entra TAMBIÉN,
     * salte lo que salte, si ya figura en las paradas guardadas de la
     * ruta: es lo que conserva a los que ya se marcaron como visitados
     * cuando la lista se vuelve a derivar a media jornada.
     *
     * ═══ TRAMPA Nº4: SIN GPS NO SE ORDENA ═══
     * Si no hay ubicación del cobrador, la lista sale en el orden en
     * que venía, con distancia 0 — NO ordenada desde un punto
     * inventado. Un port que ordenara "desde 0,0" mandaría al gestor al
     * otro lado del mapa con toda la confianza del mundo.
     *
     * `ahoraMs` es parámetro y no se lee dentro por el mismo motivo que
     * en Cartera.kt: sin eso la prueba daría un resultado distinto cada
     * día que se ejecute, y esto decide a quién se visita.
     */
    fun derivar(
        clientes: List<Cartera.Cliente>,
        ahoraMs: Long,
        zonaActiva: String?,
        clavesEnRuta: Set<String>,
        ubicacionCobrador: Punto?,
    ): Derivacion {
        val cal = Calendar.getInstance()
        cal.timeInMillis = ahoraMs
        val dow = cal.get(Calendar.DAY_OF_WEEK) - 1
        val fechaHoy = fechaHoyMx(ahoraMs)

        val cand = clientes.filter { c ->
            if (Cartera.estado(c, ahoraMs) == "liquidado") {
                false
            } else {
                val tocaHoy = Cartera.DIAS_SEMANA[c.diaPago] == dow &&
                    !c.historialPagos.any { it == fechaHoy }
                (tocaHoy && enAlcance(c, zonaActiva)) || clavesEnRuta.contains(c.clave)
            }
        }

        val conUbic = cand.filter { it.domLat != null && it.domLng != null }
        val sinUbic = cand.filter { it.domLat == null || it.domLng == null }

        val ordenados = if (conUbic.isNotEmpty() && ubicacionCobrador != null) {
            ordenarPorProximidad(conUbic, ubicacionCobrador)
        } else {
            conUbic.map { Parada(it, 0.0) }
        }

        return Derivacion(ordenados, sinUbic)
    }
}
