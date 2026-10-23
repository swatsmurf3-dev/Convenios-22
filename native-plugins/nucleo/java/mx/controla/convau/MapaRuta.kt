package mx.controla.convau

import java.util.Locale

/**
 * ═══════════════════════════════════════════════════════════════════
 * MapaRuta — el mapa de la ruta del banco (v470, Gala.MAPA_RUTA)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo que decide el mapa de la ruta, sin Android: quién lo ve, qué punto
 * vale, el enlace de «Cómo llegar» y los textos. Lo pinta HoyPantallaGala
 * (hoy). PLAN-GALA.md §34.
 *
 * UN SOLO PUNTO POR CLIENTE, EL DE SU CASA (`domLat`/`domLng`, v471): con
 * él se dibuja la parada, se llega con «Cómo llegar» y se cuentan los
 * 150 m de «Dónde pararme». A los clientes de la ruta se lo pone la carga
 * desde `Cliente_CreditoCU`; el gestor lo corrige con el selector del
 * formulario. Vale para los 150 m porque el banco mide contra el domicilio
 * del cliente más cercano a la gestión, y el de `Cliente_CreditoCU`
 * siempre es uno de ellos (comprobado fuera del repo, con conteos, en los
 * archivos de Angel). La v470 leía aparte un punto del banco
 * (`latBanco`/`lngBanco`) que nadie escribía.
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba MapaRutaTest.
 */
object MapaRuta {

    /**
     * Quién ve los mapas (la ruta con «Dónde pararme» y «Desde aquí», «Cerca
     * de mí» y las zonas de Clientes): Angel (su cuenta y la de pruebas) y,
     * desde la v476, García. Los demás, como antes del mapa.
     */
    val GESTORES = setOf("angel", "angeldos", "garcia")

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

    /** Donde está la casa: la parada en el mapa, «Cómo llegar» y los 150 m de «Dónde pararme». */
    fun casa(c: Map<String, Any?>?): Punto? = punto(c?.get("domLat"), c?.get("domLng"))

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

    /** En «Dónde pararme»: los que no entran en la cuenta por no tener punto; null si no falta ninguno. */
    fun fueraDeLaCuenta(n: Int): String? = when {
        n <= 0 -> null
        n == 1 -> "1 cliente sin ubicación: no entra en la cuenta"
        else -> "$n clientes sin ubicación: no entran en la cuenta"
    }

    fun tituloArea(n: Int): String = if (n == 1) "1 cliente" else "$n clientes"

    /** La marca del mapa en el punto donde pararse (v472): con texto, para que no se confunda con una parada. */
    fun parateAqui(): String = "Párate aquí"

    fun textoArea(n: Int): String =
        if (n == 1) "Ninguno más le queda cerca: párate frente a su casa."
        else "Ve a «Párate aquí» o a cualquier parte del área dorada: quedas a 150 m o menos de los $n."

    /** Los números de parada del área, en una línea: «Paradas 5 · 6 · 7» (son los de los puntos del mapa). */
    fun paradasArea(ordenes: List<String>): String = when (ordenes.size) {
        0 -> "Sin paradas en el área"
        1 -> "Parada " + ordenes[0]
        else -> "Paradas " + ordenes.joinToString(" · ")
    }

    /** El botón que abre o cierra los nombres del área. */
    fun verNombres(abiertos: Boolean): String = if (abiertos) "Ocultar nombres" else "Ver nombres"

    /** La distancia del centro del área a cada cliente: «a 80 m». */
    fun aMetros(m: Double): String = "a " + Math.round(m).toString() + " m"

    /**
     * v486 · Con los 150 m (Gala.PARARME_150): «a 142 m» y, debajo, «orilla» si pasa de los 135 m
     * (el margen del GPS que ya no tiene la cuenta), como en «Desde aquí».
     */
    fun aMetrosConOrilla(m: Double): String = aMetros(m) + if (DesdeAqui.orilla(m)) "\norilla" else ""

    fun gestionados(n: Int): String = if (n == 1) "1 gestionado" else "$n gestionados"

    // ── v482 · El plan del día y marcar uno por uno (PLAN-GALA §39) ──

    /** Arriba de la tarjeta (en mayúsculas en la pantalla): «Lugar 1 de 8»; el último, «Último lugar». */
    fun lugar(n: Int, de: Int): String = if (n >= de) "Último lugar" else "Lugar $n de $de"

    /** La etiqueta de los demás lugares en el mapa: «Lugar 2». */
    fun etiquetaLugar(n: Int): String = "Lugar $n"

    /** v488 · Lo que lee TalkBack en la etiqueta de otro lugar (Gala.ELEGIR_LUGAR: tocarla lo elige). */
    fun leerLugar(n: Int, clientes: Int): String = etiquetaLugar(n) + " · " + tituloArea(clientes) + ". Tócalo para ir ahí primero."

    private const val MARCA_LUGAR = "·lugar·"

    /** v488 · La marca de otro lugar en el mapa (su etiqueta y su área): «·lugar·» y sus clientes. */
    fun marcaLugar(a: PuntosDeGestion.Area): String = MARCA_LUGAR + a.ids.joinToString(",")

    /**
     * v488 · Qué lugar se tocó en «Dónde pararme» (Gala.ELEGIR_LUGAR, PLAN-GALA §44): la marca de su
     * etiqueta o de su área (`marcaLugar`), o el número de uno de sus clientes (la marca de una parada
     * es su cliente). El índice en `lugares`; -1 si no es de ninguno: el plan cambió entre que se vio y
     * se tocó, o es «Párate aquí».
     */
    fun lugarTocado(lugares: List<PuntosDeGestion.Area>, marca: String?): Int {
        if (marca.isNullOrEmpty()) return -1
        if (marca.startsWith(MARCA_LUGAR)) return lugares.indexOfFirst { marcaLugar(it) == marca }
        return lugares.indexOfFirst { marca in it.ids }
    }

    /** En cada nombre: así entra en «Ya los gestioné» (corto, para que el nombre se vea)… */
    const val LISTO = "Listo"

    /** …o se queda pendiente para otro lugar. */
    const val SE_QUEDA = "Se queda"

    /** El botón de abajo, según cuántos va a marcar de los del lugar. */
    fun botonGestione(marca: Int, total: Int): String = when {
        marca >= total -> "Ya los gestioné"
        marca <= 0 -> "Dejar este lugar"
        else -> "Ya los gestioné ($marca de $total)"
    }

    /** El aviso de abajo, con su «Deshacer». */
    fun avisoGestione(marcados: Int, dejados: Int): String = when {
        dejados <= 0 -> gestionados(marcados)
        marcados <= 0 -> "Lo dejaste para el final"
        else -> gestionados(marcados) + " · " + (if (dejados == 1) "1 se queda" else "$dejados se quedan")
    }

    /** Lo que lee TalkBack del botón de cada nombre. */
    fun leerMarca(orden: String, nombre: String, seQueda: Boolean): String =
        "Parada $orden, $nombre: " + (if (seQueda) "se queda pendiente. Toca para contarlo como gestionado."
            else "cuenta como gestionado. Toca para dejarlo pendiente.")

    // ── v484 · Los gestionados ya no salen en el mapa (PLAN-GALA §40) ──

    /**
     * Lo que dibuja el mapa de la ruta (`paradas`), cuántos clientes no salen
     * por gestionados (una vez cada uno, de los que tienen punto) y cuántas
     * paradas no salen por no tener punto.
     */
    class EnMapa(val paradas: List<HoyGala.Parada>, val gestionados: Int, val sinUbicacion: Int)

    /**
     * Las paradas con punto (`casa`) y, con `ocultar` (Gala.OCULTAR_GESTIONADOS),
     * sin las de los clientes gestionados hoy. Sin `ocultar`, como la v482:
     * salen todas las que tienen punto.
     */
    fun enMapa(
        paradas: List<HoyGala.Parada>,
        crudos: Map<String, Map<String, Any?>>,
        gestionados: Set<String>,
        ocultar: Boolean,
    ): EnMapa {
        val salen = ArrayList<HoyGala.Parada>()
        val fuera = HashSet<String>()
        var sin = 0
        for (p in paradas) {
            if (casa(crudos[p.clienteId]) == null) {
                sin++
                continue
            }
            if (ocultar && p.clienteId in gestionados) {
                fuera.add(p.clienteId)
                continue
            }
            salen.add(p)
        }
        return EnMapa(salen, fuera.size, sin)
    }

    /**
     * Debajo del mapa, en las paradas: lo que no sale y por qué; null si sale
     * todo. Al tocarlo pasa a la lista, donde están todas.
     */
    fun noSalen(gestionados: Int, sinUbicacion: Int): String? = when {
        gestionados <= 0 -> sinUbicacion(sinUbicacion)
        sinUbicacion <= 0 -> if (gestionados == 1) "1 gestionado ya no sale" else "$gestionados gestionados ya no salen"
        else -> gestionados(gestionados) + " · $sinUbicacion sin ubicación"
    }

    /** Lo que lee TalkBack de ese botón. */
    fun leerNoSalen(gestionados: Int, sinUbicacion: Int): String {
        if (gestionados <= 0) return (sinUbicacion(sinUbicacion) ?: "Todas las paradas salen en el mapa") + ". Toca para verlas en la lista."
        val g = if (gestionados == 1) "1 gestionado ya no sale en el mapa" else "$gestionados gestionados ya no salen en el mapa"
        return g + (sinUbicacion(sinUbicacion)?.let { "; $it" } ?: "") + ". Toca para ver la lista."
    }

    /** En medio del mapa de las paradas, si ya no queda ninguna por dibujar: las que tienen punto, todas gestionadas. */
    fun todasGestionadas(): String = "Ya gestionaste todas las paradas con ubicación. Siguen en la lista."

    // ── v485 · «Ya lo gestioné» de uno en uno (PLAN-GALA §41) ──

    /** El botón de la tarjeta de la parada. */
    const val YA_LO_GESTIONE = "Ya lo gestioné"

    /** Lo que lee TalkBack de ese botón; `ocultar` = Gala.OCULTAR_GESTIONADOS. */
    fun leerYaLoGestione(orden: String, nombre: String, ocultar: Boolean): String =
        "Ya lo gestioné: parada $orden, $nombre. " +
            (if (ocultar) "Deja de salir en el mapa." else "Sale de la cuenta de «Dónde pararme».")

    /** El aviso de abajo, con su «Deshacer». */
    fun avisoUno(orden: String): String = "Parada $orden · gestionado"

    fun terminado(): String = "Ya no quedan clientes por alcanzar en la ruta."

    fun faltaLlave(): String = "Falta la llave del mapa (MAPS_API_KEY en GitHub)."

    fun sinServicios(codigo: Int): String =
        "Este teléfono no tiene los servicios de Google que pide el mapa (código $codigo)."

    fun sinPermiso(): String = "Sin permiso de ubicación: el mapa no puede mostrar dónde estás."

    fun falloMapa(paso: String, detalle: String): String =
        "El mapa no abrió (" + paso + (if (detalle.isBlank()) "" else " · " + detalle) + ")."
}
