package mx.controla.convau

import java.math.BigDecimal
import java.math.RoundingMode

/**
 * ═══════════════════════════════════════════════════════════════════
 * UbicacionReglas — lo que se escribe al ubicar un domicilio (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Port de las reglas de texto de la ubicación de www/index.html, para el
 * GPS y el mapa nativos del formulario (FormularioNativo):
 *
 *   domicilioDesdeNominatim   _domicilioDesdeNominatim: «Calle 12, Col. Centro»
 *   avisoSinDireccion/SinRed  los avisos de obtenerUbicacionActualDirecta
 *   textoReverso              lo que pone mpReverseGeocode bajo el mapa
 *   precision                 mpMostrarPrecision (±m y su color)
 *   alConfirmar               confirmarUbicacionMapa: qué queda en el
 *                             domicilio y en los campos ocultos lat/lng
 *
 * COORDENADAS → TEXTO ES SEGURO; TEXTO → COORDENADAS NO (CLAUDE.md §10).
 * Por eso aquí no hay nada del buscador del mapa de JS (buscarEnMapa,
 * Nominatim /search): el mapa nativo solo pone el pin donde el gestor
 * toca o donde dice el GPS, y el texto sale de esas coordenadas como un
 * borrador que el gestor corrige.
 *
 * La respuesta de Nominatim llega aquí ya como mapas y listas de Kotlin
 * (el JSON lo lee UbicacionNativa): Kotlin puro, sin Android ni org.json.
 * Lo prueban FormularioClienteTest y herramientas/espejo-formularios.mjs
 * contra las funciones reales de index.html.
 */
object UbicacionReglas {

    // ── Textos, letra por letra de index.html ───────────────────────
    const val AVISO_SIN_DIRECCION = "Ubicación guardada. No se encontró una dirección: escríbela tú."
    const val AVISO_SIN_RED = "Ubicación guardada, pero no hubo red para buscar la dirección: escríbela tú."
    const val ERROR_GPS = "No se pudo obtener tu ubicación. Revisa el GPS e inténtalo de nuevo."
    const val BUSCANDO_DIRECCION = "Buscando dirección…"
    const val MUEVE_EL_PIN = "Mueve el pin para ver la dirección aquí…"
    const val OBTENIENDO_GPS = "Obteniendo tu ubicación por GPS…"
    const val GPS_TARDO = "El GPS tardó demasiado. Sal a cielo abierto e intenta de nuevo, o busca la calle arriba."
    const val GPS_FALLO_MAPA = "No se pudo obtener tu ubicación. Revisa los permisos y que el GPS esté encendido."

    /**
     * `_domicilioDesdeNominatim(d)`: calle + número + colonia de los
     * campos sueltos de `address`; sin ellos, `display_name`; y si no hay
     * nada, ''. Lo que no es texto se escribe como lo haría JS.
     */
    fun domicilioDesdeNominatim(d: Any?): String {
        val m = d as? Map<*, *>
        val a = m?.get("address")
        if (!verdadero(a)) return textoO(m?.get("display_name"))
        val dir = a as? Map<*, *> ?: emptyMap<Any?, Any?>()
        val calle = primero(dir, "road", "pedestrian", "residential", "footway")
        val numero = primero(dir, "house_number")
        val colonia = primero(dir, "neighbourhood", "suburb", "quarter", "city_district")
        val partes = ArrayList<String>()
        if (verdadero(calle)) partes.add(if (verdadero(numero)) Escrituras.textoJs(calle) + " " + Escrituras.textoJs(numero) else Escrituras.textoJs(calle))
        if (verdadero(colonia)) partes.add("Col. " + Escrituras.textoJs(colonia))
        if (partes.isEmpty()) return textoO(m?.get("display_name"))
        return partes.joinToString(", ")
    }

    /** `a.x || a.y || … || ''`. */
    private fun primero(a: Map<*, *>, vararg claves: String): Any? {
        for (k in claves) if (verdadero(a[k])) return a[k]
        return ""
    }

    /** `(v) || ''` pasado por el value de un input: texto. */
    private fun textoO(v: Any?): String = if (verdadero(v)) Escrituras.textoJs(v) else ""

    /**
     * mpReverseGeocode: con respuesta, `display_name` o «Lat …, Lng …
     * (sin dirección legible)»; sin red (o sin JSON), el aviso de
     * escribirla a mano.
     */
    fun textoReverso(lat: Double, lng: Double, respuesta: Any?, fallo: Boolean): String {
        val coords = "Lat " + toFixed(lat, 5) + ", Lng " + toFixed(lng, 5)
        if (fallo) return "$coords (no se pudo obtener la dirección, puedes escribirla manualmente)"
        val nombre = (respuesta as? Map<*, *>)?.get("display_name")
        return if (verdadero(nombre)) Escrituras.textoJs(nombre) else "$coords (sin dirección legible)"
    }

    /** El texto y el color de mpMostrarPrecision. nivel: "" (sin dato), "verde", "ambar" o "rojo". */
    class Precision(val texto: String, val nivel: String)

    fun precision(acc: Double?): Precision {
        if (acc == null || acc.isNaN() || acc.isInfinite()) return Precision("", "")
        val m = Escrituras.numeroJs(FormularioCliente.redondearJs(acc) + 0.0)
        return when {
            FormularioCliente.redondearJs(acc) <= 25 -> Precision("📍 Precisión ±$m m — confiable.", "verde")
            FormularioCliente.redondearJs(acc) <= 100 -> Precision("📍 Precisión ±$m m — ajusta el pin si hace falta.", "ambar")
            else -> Precision("📍 Precisión ±$m m — muy imprecisa. Sal a cielo abierto y vuelve a intentar, o coloca el pin a mano.", "rojo")
        }
    }

    /** Lo que deja confirmarUbicacionMapa: el domicilio y los campos ocultos lat y lng. */
    class Confirmado(val domicilio: String, val lat: String, val lng: String)

    /**
     * `confirmarUbicacionMapa()`: el texto de debajo del mapa si ya es una
     * dirección (no «Buscando…» ni «Mueve el pin…»); si no, «Lat …, Lng …»
     * con las coordenadas; y las coordenadas a los campos ocultos
     * (`_mpLat ?? ''`, que en el input se vuelve texto).
     */
    fun alConfirmar(textoMapa: String, lat: Double?, lng: Double?): Confirmado {
        val addr = Escrituras.recortarJs(textoMapa)
        val valido = addr.isNotEmpty() && !addr.contains("Buscando") && !addr.contains("Mueve el pin")
        val dom = when {
            valido -> addr
            lat != null -> "Lat " + toFixed(lat, 5) + ", Lng " + toFixed(lng ?: Double.NaN, 5)
            else -> ""
        }
        return Confirmado(dom, lat?.let { Escrituras.numeroJs(it) } ?: "", lng?.let { Escrituras.numeroJs(it) } ?: "")
    }

    /** `Number.prototype.toFixed(f)` para |x| < 1e21: redondeo del valor EXACTO, con el empate hacia arriba. */
    fun toFixed(x: Double, f: Int): String {
        if (x.isNaN()) return "NaN"
        if (x.isInfinite()) return if (x > 0) "Infinity" else "-Infinity"
        if (Math.abs(x) >= 1e21) return Escrituras.numeroJs(x)
        val negativo = x < 0
        val s = BigDecimal(Math.abs(x)).setScale(f, RoundingMode.HALF_UP).toPlainString()
        return if (negativo) "-$s" else s
    }

    private fun verdadero(v: Any?): Boolean = FichaContrato.verdadero(v)
}
