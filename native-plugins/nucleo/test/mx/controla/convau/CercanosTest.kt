package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * CercanosTest — «Cerca de mí» (v473): la distancia y su texto, quién
 * entra, el orden, el radio y el tope, el más cercano cuando no hay nadie,
 * y la cifra, el letrero y el tono de cada caso. Casos inventados.
 */
class CercanosTest {

    private val zona: TimeZone = TimeZone.getTimeZone("America/Monterrey")

    /** Lunes 12 de octubre de 2026, 12:00 en Monterrey. */
    private val ahora: Long = Calendar.getInstance(zona).apply {
        clear()
        set(2026, Calendar.OCTOBER, 12, 12, 0, 0)
    }.timeInMillis

    private val yoLat = 23.7330
    private val yoLng = -99.1640

    /** Un punto a `este` y `norte` metros de donde está el gestor. */
    private fun en(este: Double, norte: Double): Map<String, Any?> {
        val m = 6371000.0 * Math.PI / 180
        return mapOf(
            "domLat" to yoLat + norte / m,
            "domLng" to yoLng + este / (m * Math.cos(Math.toRadians(yoLat))),
        )
    }

    private fun hoyTexto(): String = Cercanos.fechaDeHoy(ahora, zona)

    private fun diaDeHoy(): String = HoyContrato.DIAS_ES[Calendar.getInstance(zona).apply { timeInMillis = ahora }.get(Calendar.DAY_OF_WEEK) - 1]

    private fun diaDeManana(): String = HoyContrato.DIAS_ES[Calendar.getInstance(zona).apply { timeInMillis = ahora }.get(Calendar.DAY_OF_WEEK) % 7]

    /** Convenio con plan: 10 pagos de $250. Vencido si empezó hace semanas con un solo pago. */
    private fun convenio(nombre: String, inicio: String, hechos: Int, diaPago: String, extra: Map<String, Any?> = emptyMap()) =
        mapOf<String, Any?>(
            "nombre" to nombre, "numCliente" to "0101093781797424", "tipo" to "", "numeroPagos" to 10L,
            "pagosRealizados" to hechos.toLong(), "fechaInicio" to inicio, "cuotaSemanal" to 250L,
            "diaPago" to diaPago, "zona" to "Centro", "telefono" to "8341234567",
        ) + extra

    private fun banco(nombre: String, extra: Map<String, Any?> = emptyMap()) = mapOf<String, Any?>(
        "nombre" to nombre, "numCliente" to "0101093781797425", "tipo" to "", "zona" to "Mainero",
        "pagoRequerido" to 1250L, "diasAtraso" to 137L,
    ) + extra

    @Test fun laDistanciaYSuTexto() {
        assertEquals(111.2, PuntosDeGestion.metros(23.733, -99.164, 23.734, -99.164), 0.5)
        assertEquals("a 0 m", Cercanos.distancia(0.0))
        assertEquals("a 120 m", Cercanos.distancia(124.0))
        assertEquals("a 130 m", Cercanos.distancia(125.0))
        assertEquals("a 990 m", Cercanos.distancia(994.0))
        assertEquals("a 1.0 km", Cercanos.distancia(996.0))
        assertEquals("a 2.4 km", Cercanos.distancia(2449.0))
    }

    @Test fun quienEntra() {
        val crudos = listOf(
            "vencido" to convenio("Ana", "2026-08-03", 1, "Martes") + en(100.0, 0.0),
            "corriente" to convenio("Beto", "2026-10-09", 1, "Martes") + en(200.0, 0.0),
            "banco" to banco("Carla") + en(300.0, 0.0),
            "ruta" to mapOf<String, Any?>("nombre" to "Dora", "tipo" to "ruta") + en(400.0, 0.0),
            // Los que no entran.
            "liquidado" to convenio("Eli", "2026-08-03", 10, "Martes") + en(50.0, 0.0),
            "rutaLiquidada" to mapOf<String, Any?>("nombre" to "Fer", "tipo" to "ruta", "liquidadoManual" to true) + en(60.0, 0.0),
            "cobradoHoy" to convenio("Gil", "2026-08-03", 1, "Martes",
                mapOf("historialPagos" to listOf(mapOf("fecha" to hoyTexto(), "monto" to 250L)))) + en(70.0, 0.0),
            "cobradoHoyMapa" to convenio("Hugo", "2026-08-03", 1, "Martes",
                mapOf("historialPagos" to mapOf("0" to mapOf("fecha" to hoyTexto(), "monto" to 250L)))) + en(75.0, 0.0),
            "sinDeuda" to banco("Iris", mapOf("sinDeudaHasta" to "20/10/2026")) + en(80.0, 0.0),
            "noContactable" to banco("Juan", mapOf("noContactable" to true)) + en(90.0, 0.0),
            "cambioDomicilio" to banco("Karla", mapOf("zona" to CarteraContrato.ZONA_NC)) + en(95.0, 0.0),
            "sinPunto" to banco("Luis"),
            "puntoMalo" to banco("Mara") + mapOf("domLat" to 0.0, "domLng" to 0.0),
        )
        val r = Cercanos.buscar(crudos, yoLat, yoLng, ahora, zona)
        assertEquals(listOf("vencido", "corriente", "banco", "ruta"), r.cerca.map { it.clienteId })
        assertEquals(4, r.dentro)
        assertEquals(4, r.conPunto)
        assertNull(r.masCercano)
        // Un pago de otro día no lo saca, y un «Sin deuda» que ya venció tampoco.
        val ayer = convenio("Nora", "2026-08-03", 1, "Martes", mapOf("historialPagos" to listOf(mapOf("fecha" to "5/10/2026"))))
        assertTrue(Cercanos.entra(ayer, ahora, zona))
        assertTrue(Cercanos.entra(banco("Oti", mapOf("sinDeudaHasta" to "1/10/2026")), ahora, zona))
    }

    @Test fun elOrdenYElDesempate() {
        val crudos = listOf(
            "b" to banco("B") + en(300.0, 0.0),
            "a" to banco("A") + en(300.0, 0.0),
            "c" to banco("C") + en(0.0, 50.0),
        )
        val r = Cercanos.buscar(crudos, yoLat, yoLng, ahora, zona)
        // C es el más cercano; A y B viven en la misma casa (misma distancia): primero la clave menor.
        assertEquals(listOf("c", "a", "b"), r.cerca.map { it.clienteId })
        assertEquals(listOf("1", "2", "3"), r.cerca.map { it.orden })
        assertEquals("a 50 m", Cercanos.distancia(r.cerca[0].metros))
    }

    @Test fun elRadioYElTope() {
        val crudos = (1..7).map { i -> "k$i" to banco("Cliente $i") + en(i * 160.0, 0.0) }
        // 160, 320, 480, 640, 800, 960 m adentro; 1120 m afuera.
        val r = Cercanos.buscar(crudos, yoLat, yoLng, ahora, zona, tope = 3)
        assertEquals(listOf("k1", "k2", "k3"), r.cerca.map { it.clienteId })
        assertEquals(6, r.dentro)
        assertEquals("Los 3 más cercanos de 6, a menos de 1 km", Cercanos.cuantos(r.cerca.size, r.dentro))
        val todos = Cercanos.buscar(crudos, yoLat, yoLng, ahora, zona)
        assertEquals(6, todos.cerca.size)
        assertEquals("6 clientes a menos de 1 km", Cercanos.cuantos(todos.cerca.size, todos.dentro))
        assertEquals("1 cliente a menos de 1 km", Cercanos.cuantos(1, 1))
    }

    @Test fun nadieCerca() {
        val crudos = listOf(
            "lejos" to banco("Pedro Lejos") + en(3000.0, 0.0),
            "masLejos" to banco("Quique") + en(5000.0, 0.0),
        )
        val r = Cercanos.buscar(crudos, yoLat, yoLng, ahora, zona)
        assertTrue(r.cerca.isEmpty())
        assertEquals(0, r.dentro)
        val m = r.masCercano
        assertNotNull(m)
        assertEquals("lejos", m!!.clienteId)
        assertEquals("El más cercano: Pedro Lejos, a 3.0 km.", Cercanos.masCercano(m))
        // Sin nadie con punto, ni el más cercano.
        val vacio = Cercanos.buscar(listOf("x" to banco("X")), yoLat, yoLng, ahora, zona)
        assertNull(vacio.masCercano)
        assertEquals(0, vacio.conPunto)
    }

    @Test fun laCifraElLetreroYElTono() {
        val crudos = listOf(
            "vencido" to convenio("Ana", "2026-08-03", 1, "Martes") + en(10.0, 0.0),
            "pagaHoy" to convenio("Beto", "2026-10-09", 1, diaDeHoy()) + en(20.0, 0.0),
            "pagaManana" to convenio("Ciro", "2026-10-09", 1, diaDeManana()) + en(30.0, 0.0),
            "sinDia" to convenio("Dani", "2026-10-09", 1, "") + en(40.0, 0.0),
            "banco" to banco("Eva") + en(50.0, 0.0),
            "bancoSinCifra" to banco("Fito", mapOf("pagoRequerido" to null, "diasAtraso" to 30L)) + en(60.0, 0.0),
            "ruta" to mapOf<String, Any?>("nombre" to "Gabo", "tipo" to "ruta", "zona" to "Jaumave") + en(70.0, 0.0),
            "nada" to mapOf<String, Any?>("nombre" to "Hilda") + en(80.0, 0.0),
        )
        val r = Cercanos.buscar(crudos, yoLat, yoLng, ahora, zona).cerca.associateBy { it.clienteId }

        r.getValue("vencido").let {
            assertEquals("$250", it.monto); assertEquals("VENCIDO", it.etiqueta); assertEquals(Cercanos.Tono.VENCIDO, it.tono)
            assertEquals("Centro", it.meta); assertEquals("8341234567", it.telefono)
        }
        r.getValue("pagaHoy").let { assertEquals("PAGA HOY", it.etiqueta); assertEquals(Cercanos.Tono.CORRIENTE, it.tono) }
        r.getValue("pagaManana").let {
            assertEquals("$250", it.monto); assertEquals("paga el " + diaDeManana().lowercase(), it.etiqueta)
        }
        assertEquals("al corriente", r.getValue("sinDia").etiqueta)
        r.getValue("banco").let {
            assertEquals("$1,250", it.monto); assertEquals("pago requerido", it.etiqueta); assertEquals(Cercanos.Tono.BANCO, it.tono)
            assertEquals("Mainero · 137 días", it.meta)
        }
        r.getValue("bancoSinCifra").let { assertEquals("", it.monto); assertEquals("sin cifra", it.etiqueta); assertEquals("Mainero · 30 días", it.meta) }
        r.getValue("ruta").let {
            assertEquals("", it.monto); assertEquals("RUTA", it.etiqueta); assertEquals(Cercanos.Tono.BANCO, it.tono); assertEquals("Jaumave", it.meta)
        }
        r.getValue("nada").let { assertEquals("sin cifra", it.etiqueta); assertEquals("Sin zona", it.meta); assertEquals("", it.telefono) }
        // El nombre y el número visibles.
        assertEquals("Ana", r.getValue("vencido").nombre)
        assertEquals("Sin nombre", Cercanos.buscar(listOf("s" to banco("") + en(1.0, 1.0)), yoLat, yoLng, ahora, zona).cerca[0].nombre)
    }

    @Test fun losTextos() {
        assertEquals(Pair("Cerca", "de ti"), Cercanos.titulo())
        assertEquals("Ver los 18", Cercanos.verTodos(18, false))
        assertEquals("Ocultar", Cercanos.verTodos(18, true))
        for (t in listOf(Cercanos.nadie(), Cercanos.sinPuntos(), Cercanos.buscando(), Cercanos.sinUbicacion(),
                Cercanos.cuantos(0, 0), Cercanos.titulo().first, Cercanos.titulo().second)) {
            assertTrue(t.isNotBlank())
        }
    }
}
