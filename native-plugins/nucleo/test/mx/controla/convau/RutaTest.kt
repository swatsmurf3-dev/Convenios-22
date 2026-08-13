package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar

/**
 * ═══════════════════════════════════════════════════════════════════
 * RutaTest — que la ruta del día no cambie de orden a escondidas
 * ═══════════════════════════════════════════════════════════════════
 *
 * Misma razón de ser que CarteraTest: Kotlin es el único archivo del
 * proyecto que no se puede verificar antes de entregarlo, y esto ya no
 * es dibujo — decide a qué casa va el gestor y en qué orden. Estas
 * pruebas corren en la JVM dentro del CI; si algo diverge, el build
 * FALLA y el APK malo no llega a existir.
 *
 * ─────────────────────────────────────────────────────────────────
 * LOS RESULTADOS ESPERADOS NO LOS ESCRIBIÓ NADIE A MANO
 * ─────────────────────────────────────────────────────────────────
 * Salieron de EJECUTAR el JavaScript que hoy corre en la app, con estos
 * mismos once clientes, y de anotar lo que devolvió — órdenes y
 * distancias incluidas, con seis decimales. La pregunta que responden
 * no es "¿hace lo que creemos?" sino "¿hace EXACTAMENTE lo de hoy?".
 *
 * Los once clientes están puestos para tocar las ramas que de verdad
 * se rompen en un port:
 *
 *   · empateA / empateB — misma coordenada exacta. Cazan un `<=` donde
 *     el JS tiene `<`. Dos clientes del mismo edificio son esto.
 *   · yaCobrado — su historial incluye la fecha de hoy en el formato
 *     "12/8/2026". Caza el DateFormat con ceros delante: si el Kotlin
 *     armara "12/08/2026", este cliente reaparecería en la ruta.
 *   · sinGps — sin coordenadas. Tiene que salir aparte, nunca ordenado.
 *   · liquidado / otroDia — no entran... salvo que otroDia ya figure en
 *     las paradas guardadas, y entonces sí.
 *
 * Además, la lógica se compara contra el JS con 2,000 rutas y 15,010
 * clientes generados al azar mediante herramientas/espejo-ruta.mjs, que
 * sí se puede ejecutar sin compilar nada.
 *
 * LA HORA ESTÁ CONGELADA al miércoles 12-ago-2026 a mediodía. Sin eso,
 * la prueba daría un resultado distinto cada día que se ejecute: el día
 * de la semana es la mitad de lo que decide quién entra.
 */
class RutaTest {

    private val ahora: Long = Calendar.getInstance().apply {
        clear(); set(2026, Calendar.AUGUST, 12, 12, 0, 0)
    }.timeInMillis

    /** Tolerancia de distancia. Se comparan seis decimales de km: un milímetro. */
    private val delta = 1e-6

    private fun cliente(
        clave: String,
        diaPago: String = "Miércoles",
        zona: String? = "Zona Norte",
        pagosRealizados: Int = 10,
        lat: Double? = null,
        lng: Double? = null,
        historial: List<String> = listOf("5/1/2026"),
    ) = Cartera.Cliente(
        tipo = "convenio",
        numeroPagos = 52,
        pagosRealizados = pagosRealizados,
        cuotaSemanal = 400,
        fechaInicio = "2026-01-05",
        diaPago = diaPago,
        liquidadoManual = false,
        calidadPagoManual = null,
        historialPagos = historial,
        clave = clave,
        zona = zona,
        domLat = lat,
        domLng = lng,
    )

    /** Once clientes alrededor de Tampico. El orden de la lista importa. */
    private val clientes = listOf(
        cliente("lejos", lat = 22.2900, lng = -97.8400),
        cliente("cerca", lat = 22.2510, lng = -97.8690),
        cliente("medio", lat = 22.2700, lng = -97.8550),
        cliente("empateA", lat = 22.2600, lng = -97.8600),
        cliente("empateB", lat = 22.2600, lng = -97.8600),
        cliente("sinGps"),
        cliente("otroDia", diaPago = "Lunes", lat = 22.2550, lng = -97.8650),
        cliente("yaCobrado", lat = 22.2520, lng = -97.8680, historial = listOf("5/1/2026", "12/8/2026")),
        cliente("liquidado", pagosRealizados = 52, lat = 22.2530, lng = -97.8670),
        cliente("otraZona", zona = "Zona Sur", lat = 22.2540, lng = -97.8660),
        cliente("sinZona", zona = "", lat = 22.2560, lng = -97.8640),
    )

    private val loc = Ruta.Punto(22.2500, -97.8700)

    private fun claves(d: Ruta.Derivacion) = d.ordenados.joinToString(",") { it.cliente.clave }
    private fun sinUbic(d: Ruta.Derivacion) = d.sinUbicacion.joinToString(",") { it.clave }

    @Test
    fun `la fecha de hoy sale sin ceros delante, como toLocaleDateString es-MX`() {
        // Si esto falla, ningún cobro del día se reconocería. Va primero
        // a propósito: cualquier otro fallo sería ruido comparado.
        assertEquals("12/8/2026", Ruta.fechaHoyMx(ahora))
    }

    @Test
    fun `toda la cartera, con GPS del cobrador`() {
        val d = Ruta.derivar(clientes, ahora, null, emptySet(), loc)
        assertEquals("cerca,otraZona,sinZona,empateA,empateB,medio,lejos", claves(d))
        assertEquals("sinGps", sinUbic(d))

        val esperadas = doubleArrayOf(
            0.151512, 0.454532, 0.303019, 0.606032, 0.000000, 1.225220, 2.706993,
        )
        assertEquals(esperadas.size, d.ordenados.size)
        for (i in esperadas.indices) {
            assertEquals(
                "distancia de la parada $i (${d.ordenados[i].cliente.clave})",
                esperadas[i], d.ordenados[i].distKm, delta,
            )
        }
    }

    @Test
    fun `dos clientes en la misma coordenada, gana el que venia antes`() {
        // empateA está antes que empateB en la lista y los dos comparten
        // coordenada exacta. Con `<=` en vez de `<` saldrían al revés.
        val d = Ruta.derivar(clientes, ahora, null, emptySet(), loc)
        val orden = d.ordenados.map { it.cliente.clave }
        assertTrue(orden.indexOf("empateA") < orden.indexOf("empateB"))
        // Y el salto entre los dos es exactamente cero.
        assertEquals(0.0, d.ordenados[orden.indexOf("empateB")].distKm, delta)
    }

    @Test
    fun `sin ubicacion del cobrador no se ordena nada`() {
        // Sale en el orden en que venía y todas las distancias en cero.
        // Un port que ordenara "desde 0,0" daría otro orden y mandaría
        // al gestor al otro lado del mapa.
        val d = Ruta.derivar(clientes, ahora, null, emptySet(), null)
        assertEquals("lejos,cerca,medio,empateA,empateB,otraZona,sinZona", claves(d))
        assertEquals("sinGps", sinUbic(d))
        for (p in d.ordenados) assertEquals(0.0, p.distKm, delta)
    }

    @Test
    fun `ruta limitada a una zona`() {
        val d = Ruta.derivar(clientes, ahora, "Zona Norte", emptySet(), loc)
        assertEquals("cerca,empateA,empateB,medio,lejos", claves(d))
        assertEquals("sinGps", sinUbic(d))

        val esperadas = doubleArrayOf(0.151512, 1.363583, 0.000000, 1.225220, 2.706993)
        for (i in esperadas.indices) {
            assertEquals(esperadas[i], d.ordenados[i].distKm, delta)
        }
    }

    @Test
    fun `Sin zona es una zona, no es toda la cartera`() {
        // El cliente con zona vacía es el único que entra. Que
        // zonaActiva sea null significa otra cosa distinta: todos.
        val d = Ruta.derivar(clientes, ahora, "Sin zona", emptySet(), loc)
        assertEquals("sinZona", claves(d))
        assertEquals(0.909063, d.ordenados[0].distKm, delta)
        assertEquals("", sinUbic(d))
    }

    @Test
    fun `una parada ya guardada se conserva aunque no toque hoy`() {
        // otroDia paga los lunes y hoy es miércoles: normalmente no
        // entra. Pero ya figura en las paradas de la ruta, así que se
        // queda — es lo que evita que un cliente ya visitado desaparezca
        // de la lista a media jornada.
        val d = Ruta.derivar(clientes, ahora, "Zona Sur", setOf("otroDia"), loc)
        assertEquals("otraZona,otroDia", claves(d))
        assertEquals(0.606044, d.ordenados[0].distKm, delta)
        assertEquals(0.151510, d.ordenados[1].distKm, delta)
    }

    @Test
    fun `el cobrado de hoy y el liquidado no entran`() {
        val d = Ruta.derivar(clientes, ahora, null, emptySet(), loc)
        val todos = claves(d) + "," + sinUbic(d)
        assertTrue("yaCobrado no debe entrar", !todos.contains("yaCobrado"))
        assertTrue("liquidado no debe entrar", !todos.contains("liquidado"))
    }

    @Test
    fun `haversine sobre una distancia conocida`() {
        // Un grado de latitud sobre el mismo meridiano son ~111.19 km.
        assertEquals(111.194, Ruta.distanciaKm(22.0, -97.0, 23.0, -97.0), 0.01)
        // Y el mismo punto contra sí mismo, cero exacto.
        assertEquals(0.0, Ruta.distanciaKm(22.25, -97.87, 22.25, -97.87), 1e-12)
    }
}
