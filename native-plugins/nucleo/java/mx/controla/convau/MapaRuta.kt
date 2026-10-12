package mx.controla.convau

import java.util.Locale

/**
 * ═══════════════════════════════════════════════════════════════════
 * MapaRuta — el mapa de la ruta del banco (v470, Gala.MAPA_RUTA)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo que decide el mapa de la ruta, sin Android: quién lo ve, qué punto
 * vale, qué punto usa cada cosa, el enlace de «Cómo llegar» y los textos.
 * Lo pinta HoyPantallaGala (hoy). PLAN-GALA.md §34.
 *
 * LOS DOS PUNTOS DE CADA CLIENTE (lo del banco va en capa aparte,
 * CLAUDE.md §10):
 *  · `latBanco`/`lngBanco`: el punto contra el que el banco mide los
 *    150 m (MultiDomicilios, el de fiScore más alto). Lo escribe quien
 *    carga la ruta; la app no lo escribe.
 *  · `domLat`/`domLng`: el del gestor (el selector del formulario).
 * El punto en el mapa y «Cómo llegar» usan el del gestor si lo hay (es
 * donde está la casa); «Dónde pararme» usa solo el del banco.
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba MapaRutaTest.
 */
object MapaRuta {

    /** Solo Angel, por ahora: su cuenta y la de pruebas. */
    val GESTORES = setOf("angel", "angeldos")

    /** Tamaulipas, con margen: lo que cae fuera es un punto malo, no una casa. */
    private const val LAT_MIN = 22.2
    private const val LAT_MAX = 27.7
    private const val LNG_MIN = -100.2
    private const val LNG_MAX = -97.1

    class Punto(val lat: Double, val lng: Double)

    fun permitido(gestor: String?): Boolean = gestor?.trim()?.lowercase(Locale.ROOT) in GESTORES

    private fun numero(v: Any?): Double? = when (v) {
        is Number -> v.toDouble()
        is String -> v.trim().toDoubleOrNull()
        else -> null
    }

    /** Un punto vale si son dos números, ninguno es 0 y cae en Tamaulipas (CLAUDE.md §10: nunca 0.0). */
    fun punto(lat: Any?, lng: Any?): Punto? {
        val a = numero(lat) ?: return null
        val b = numero(lng) ?: return null
        if (a.isNaN() || b.isNaN() || a.isInfinite() || b.isInfinite()) return null
        if (a == 0.0 || b == 0.0) return null
        if (a < LAT_MIN || a > LAT_MAX || b < LNG_MIN || b > LNG_MAX) return null
        return Punto(a, b)
    }

    /** El punto del banco: contra el que se miden los 150 m. */
    fun banco(c: Map<String, Any?>?): Punto? = punto(c?.get("latBanco"), c?.get("lngBanco"))

    /** Donde está la casa: el del gestor si lo hay; si no, el del banco. */
    fun casa(c: Map<String, Any?>?): Punto? = punto(c?.get("domLat"), c?.get("domLng")) ?: banco(c)

    private fun coord(v: Double): String = String.format(Locale.ROOT, "%.6f", v)

    /** «Cómo llegar»: Google Maps con el camino hasta el punto (sin llave y sin cobro). */
    fun comoLlegar(p: Punto): String =
        "https://www.google.com/maps/dir/?api=1&destination=" + coord(p.lat) + "," + coord(p.lng) + "&travelmode=driving"

    // ── Textos (ninguno vacío, CLAUDE.md §8) ─────────────────────────

    /** Debajo del mapa; null si todas tienen punto. */
    fun sinUbicacion(n: Int): String? = when {
        n <= 0 -> null
        n == 1 -> "1 parada sin ubicación"
        else -> "$n paradas sin ubicación"
    }

    fun ninguna(total: Int): String =
        if (total == 1) "La parada de hoy no tiene ubicación todavía."
        else "Ninguna de las $total paradas tiene ubicación todavía."

    /** En «Dónde pararme»: los que no entran en la cuenta; null si no falta ninguno. */
    fun sinPuntoBanco(n: Int): String? = when {
        n <= 0 -> null
        n == 1 -> "1 cliente sin el punto del banco: no entra en la cuenta"
        else -> "$n clientes sin el punto del banco: no entran en la cuenta"
    }

    fun tituloArea(n: Int): String = if (n == 1) "1 cliente" else "$n clientes"

    fun textoArea(n: Int): String =
        if (n == 1) "Ninguno más le queda cerca: párate frente a su casa."
        else "Desde cualquier lugar del área quedas a 150 m o menos de los $n."

    /** La distancia del centro del área a cada cliente: «a 80 m». */
    fun aMetros(m: Double): String = "a " + Math.round(m).toString() + " m"

    fun gestionados(n: Int): String = if (n == 1) "1 gestionado" else "$n gestionados"

    fun terminado(): String = "Ya no quedan clientes por alcanzar en la ruta."

    fun faltaLlave(): String = "Falta la llave del mapa (MAPS_API_KEY en GitHub)."

    fun sinServicios(codigo: Int): String =
        "Este teléfono no tiene los servicios de Google que pide el mapa (código $codigo)."

    fun sinPermiso(): String = "Sin permiso de ubicación: el mapa no puede mostrar dónde estás."

    fun falloMapa(paso: String, detalle: String): String =
        "El mapa no abrió (" + paso + (if (detalle.isBlank()) "" else " · " + detalle) + ")."
}
