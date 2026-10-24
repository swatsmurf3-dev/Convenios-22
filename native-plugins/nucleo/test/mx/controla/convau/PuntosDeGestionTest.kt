package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.cos

/**
 * PuntosDeGestionTest — «Dónde pararme» (v470): la distancia del banco, la
 * mejor área, el orden al ir marcando, el empate y que el área cumpla.
 * v482: el plan del día por cercanía, el actual que se queda y los dejados.
 * Casos inventados alrededor de Ciudad Victoria.
 */
class PuntosDeGestionTest {

    private val baseLat = 23.7330
    private val baseLng = -99.1640
    private val mPorGrado = 6371000.0 * Math.PI / 180

    /** Un cliente a `este` metros al este y `norte` metros al norte de la base. */
    private fun cli(id: String, este: Double, norte: Double): PuntosDeGestion.Cliente {
        val lat = baseLat + norte / mPorGrado
        val lng = baseLng + este / (mPorGrado * cos(Math.toRadians(baseLat)))
        return PuntosDeGestion.Cliente(id, lat, lng)
    }

    private fun cumple(a: PuntosDeGestion.Area) {
        for ((id, m) in a.metros) assertTrue("$id a $m m del centro", m <= PuntosDeGestion.RADIO_M + 0.1)
        assertEquals(a.ids.toSet(), a.metros.keys)
    }

    @Test fun laDistanciaDelBanco() {
        // Una milésima de grado de latitud: 111.2 m.
        assertEquals(111.19, PuntosDeGestion.metros(23.733, -99.164, 23.734, -99.164), 0.05)
        assertEquals(PuntosDeGestion.metros(23.733, -99.164, 23.735, -99.161),
            PuntosDeGestion.metros(23.735, -99.161, 23.733, -99.164), 1e-9)
        assertEquals(0.0, PuntosDeGestion.metros(23.733, -99.164, 23.733, -99.164), 1e-9)
        assertTrue(PuntosDeGestion.RADIO_M < PuntosDeGestion.RADIO_BANCO_M)
    }

    @Test fun vacioYUno() {
        assertNull(PuntosDeGestion.mejor(emptyList()))
        val a = PuntosDeGestion.mejor(listOf(cli("a", 0.0, 0.0)))!!
        assertEquals(listOf("a"), a.ids)
        assertTrue(a.metros.getValue("a") < 1.0)
        assertTrue(a.contorno.size >= 3)
        cumple(a)
    }

    @Test fun dosCercaYDosLejos() {
        // A 250 m caben en una sola área (cada uno a 125 m del centro).
        val juntos = PuntosDeGestion.mejor(listOf(cli("a", 0.0, 0.0), cli("b", 250.0, 0.0)))!!
        assertEquals(listOf("a", "b"), juntos.ids)
        cumple(juntos)
        // A 300 m no: gana uno solo, el de número más bajo…
        val lejos = listOf(cli("a", 0.0, 0.0), cli("b", 300.0, 0.0))
        assertEquals(listOf("a"), PuntosDeGestion.mejor(lejos)!!.ids)
        // …o el que tiene más cerca el gestor.
        val yo = cli("yo", 290.0, 10.0)
        assertEquals(listOf("b"), PuntosDeGestion.mejor(lejos, yo.lat, yo.lng)!!.ids)
    }

    @Test fun elGrupoYLuegoElSuelto() {
        // Cinco en una cuadra (todos a menos de 100 m de un punto) y uno a un kilómetro.
        val ruta = listOf(
            cli("1", -60.0, 20.0), cli("2", 40.0, 70.0), cli("3", 0.0, -80.0),
            cli("4", 1000.0, 0.0), cli("5", 70.0, -30.0), cli("6", -20.0, 60.0),
        )
        val primera = PuntosDeGestion.mejor(ruta)!!
        assertEquals(listOf("1", "2", "3", "5", "6"), primera.ids)
        cumple(primera)
        // Al marcarlos como gestionados, sale el que faltaba.
        val resto = ruta.filter { it.id !in primera.ids }
        val segunda = PuntosDeGestion.mejor(resto)!!
        assertEquals(listOf("4"), segunda.ids)
        assertNull(PuntosDeGestion.mejor(resto.filter { it.id !in segunda.ids }))
    }

    @Test fun empateEntreDosParejas() {
        // Dos parejas iguales, a 2 km una de otra.
        val ruta = listOf(cli("a1", 0.0, 0.0), cli("a2", 200.0, 0.0), cli("b1", 2000.0, 0.0), cli("b2", 2200.0, 0.0))
        // Sin ubicación: la de la parada de número más bajo.
        assertEquals(listOf("a1", "a2"), PuntosDeGestion.mejor(ruta)!!.ids)
        // Con el gestor junto a la segunda, la segunda.
        val yo = cli("yo", 2100.0, 50.0)
        assertEquals(listOf("b1", "b2"), PuntosDeGestion.mejor(ruta, yo.lat, yo.lng)!!.ids)
    }

    @Test fun enFilaYEnElMismoPunto() {
        // Tres en fila a 200 m: caben dos (los primeros, por el número).
        val fila = PuntosDeGestion.mejor(listOf(cli("a", 0.0, 0.0), cli("b", 200.0, 0.0), cli("c", 400.0, 0.0)))!!
        assertEquals(listOf("a", "b"), fila.ids)
        cumple(fila)
        // Dos en el mismo punto (dos créditos en la misma casa): una sola área.
        val misma = PuntosDeGestion.mejor(listOf(cli("a", 0.0, 0.0), cli("b", 0.0, 0.0)))!!
        assertEquals(listOf("a", "b"), misma.ids)
    }

    /** v482 · Tres grupos en línea: A (3) al oeste, B (2) a 1 km, C (4) a 2 km. */
    private val tresGrupos = listOf(
        cli("a1", 0.0, 0.0), cli("a2", 60.0, 30.0), cli("a3", -40.0, 50.0),
        cli("b1", 1000.0, 0.0), cli("b2", 1080.0, 40.0),
        cli("c1", 2000.0, 0.0), cli("c2", 2050.0, 60.0), cli("c3", 1960.0, -50.0), cli("c4", 2030.0, -40.0),
    )
    private val gA = listOf("a1", "a2", "a3")
    private val gB = listOf("b1", "b2")
    private val gC = listOf("c1", "c2", "c3", "c4")

    /** v482 · El plan: las mismas áreas que ir llamando a `mejor`, en orden de cercanía. */
    @Test fun elPlanPorCercania() {
        assertTrue(PuntosDeGestion.plan(emptyList()).isEmpty())
        assertEquals(listOf(listOf("a")), PuntosDeGestion.plan(listOf(cli("a", 0.0, 0.0))).map { it.ids })
        // Las áreas son las de siempre: ir llamando a mejor() con los que quedan (C, A, B).
        val seguidas = ArrayList<List<String>>()
        var resto = tresGrupos
        while (true) {
            val a = PuntosDeGestion.mejor(resto) ?: break
            seguidas.add(a.ids)
            resto = resto.filter { it.id !in a.ids }
        }
        assertEquals(listOf(gC, gA, gB), seguidas)
        // Sin ubicación: primero el que alcanza a más (C) y luego el más cercano al anterior (B, A).
        val sinUbicacion = PuntosDeGestion.plan(tresGrupos)
        assertEquals(listOf(gC, gB, gA), sinUbicacion.map { it.ids })
        sinUbicacion.forEach { cumple(it) }
        // Con el gestor junto a A: A, B, C, aunque C alcance a más.
        val yo = cli("yo", -100.0, 0.0)
        assertEquals(listOf(gA, gB, gC), PuntosDeGestion.plan(tresGrupos, yo.lat, yo.lng).map { it.ids })
    }

    /** v482 · El plan no se reordena solo: el lugar que se estaba enseñando se queda primero. */
    @Test fun elActualSeQueda() {
        val yoEnC = cli("yo", 1900.0, 0.0)
        assertEquals(listOf(gA, gB, gC), PuntosDeGestion.plan(tresGrupos, yoEnC.lat, yoEnC.lng, actual = gA).map { it.ids })
        // Si el actual ya no es un lugar del plan (cambió), manda la cercanía.
        assertEquals(gC, PuntosDeGestion.plan(tresGrupos, yoEnC.lat, yoEnC.lng, actual = listOf("a1", "a2")).first().ids)
    }

    /** v482 · Los que se dejaron pendientes: su lugar va al final; uno dejado dentro de un grupo no lo mueve. */
    @Test fun losDejadosAlFinal() {
        val yoEnA = cli("yo", 0.0, 10.0)
        assertEquals(listOf(gB, gC, gA),
            PuntosDeGestion.plan(tresGrupos, yoEnA.lat, yoEnA.lng, alFinal = gA.toSet()).map { it.ids })
        assertEquals(gA, PuntosDeGestion.plan(tresGrupos, yoEnA.lat, yoEnA.lng, alFinal = setOf("a2")).first().ids)
        // Marcó a1 y a3 y dejó a a2: el siguiente es B, no otra vez el mismo lugar.
        val trasDejar = tresGrupos.filter { it.id != "a1" && it.id != "a3" }
        assertEquals(listOf(gB, gC, listOf("a2")),
            PuntosDeGestion.plan(trasDejar, yoEnA.lat, yoEnA.lng, alFinal = setOf("a2")).map { it.ids })
        // Si solo quedan los dejados, salen (el más cercano primero).
        assertEquals(listOf(listOf("a2")), PuntosDeGestion.plan(listOf(cli("a2", 60.0, 30.0)), alFinal = setOf("a2")).map { it.ids })
    }

    /**
     * v488 · El lugar que eligió el gestor (PLAN-GALA §44): va primero tal cual se veía y el resto se
     * planea desde él; con algunos ya marcados, con los que quedan; sin ninguno, el plan de siempre.
     */
    @Test fun elLugarElegido() {
        // Sin ubicación el plan es C, B, A. Elegir A: A, y desde ahí B y C.
        val plan = PuntosDeGestion.plan(tresGrupos)
        val a = plan[2]
        assertEquals(gA, a.ids)
        val conA = PuntosDeGestion.elegir(tresGrupos, a.ids)
        assertEquals(listOf(gA, gB, gC), conA.map { it.ids })
        conA.forEach { cumple(it) }
        // El mismo lugar que se veía: el mismo centro y el mismo contorno.
        val elegido = conA.first()
        assertTrue(PuntosDeGestion.metros(a.lat, a.lng, elegido.lat, elegido.lng) < 0.5)
        assertEquals(a.contorno.size, elegido.contorno.size)
        for (i in a.contorno.indices) {
            val (la1, ln1) = a.contorno[i]
            val (la2, ln2) = elegido.contorno[i]
            assertTrue("vértice $i", PuntosDeGestion.metros(la1, ln1, la2, ln2) < 0.5)
        }
        // Elegir B: después, el más cercano a B (C está a unos 970 m; A, a unos 1,030).
        assertEquals(listOf(gB, gC, gA), PuntosDeGestion.elegir(tresGrupos, gB).map { it.ids })
        // Ya marcó a a1: el lugar sigue, con los que quedan.
        val sinA1 = tresGrupos.filter { it.id != "a1" }
        assertEquals(listOf("a2", "a3"), PuntosDeGestion.elegir(sinA1, gA).first().ids)
        // Ya no queda ninguno de los suyos: el plan de siempre (aquí, desde el gestor junto a C).
        val yoEnC = cli("yo", 1900.0, 0.0)
        val sinA = tresGrupos.filter { it.id !in gA }
        assertEquals(PuntosDeGestion.plan(sinA, yoEnC.lat, yoEnC.lng).map { it.ids },
            PuntosDeGestion.elegir(sinA, gA, yoEnC.lat, yoEnC.lng).map { it.ids })
        assertTrue(PuntosDeGestion.elegir(emptyList(), gA).isEmpty())
        // Los dejados siguen al final, pero el elegido va primero aunque sea de dejados.
        assertEquals(listOf(gC, gA, gB), PuntosDeGestion.elegir(tresGrupos, gC, alFinal = gB.toSet()).map { it.ids })
        assertEquals(gB, PuntosDeGestion.elegir(tresGrupos, gB, alFinal = gB.toSet()).first().ids)
        // No se agranda: desde el lugar de x3 también se alcanzaría a x2, pero el elegido es el que se vio.
        val fila = listOf(cli("x1", 0.0, 0.0), cli("x2", 200.0, 0.0), cli("x3", 400.0, 0.0))
        assertEquals(listOf(listOf("x1", "x2"), listOf("x3")), PuntosDeGestion.plan(fila).map { it.ids })
        assertEquals(listOf(listOf("x3"), listOf("x1", "x2")), PuntosDeGestion.elegir(fila, listOf("x3")).map { it.ids })
    }

    /** v488 · En rutas inventadas, elegir cualquier lugar: va primero, nadie se pierde ni se repite y todo cumple. */
    @Test fun elegirCualquierLugarCumple() {
        val azar = java.util.Random(488)
        for (r in listOf(PuntosDeGestion.RADIO_M, PuntosDeGestion.RADIO_150_M)) repeat(40) {
            val ruta = (0 until 6 + azar.nextInt(20)).map { cli("c$it", azar.nextDouble() * 1500 - 750, azar.nextDouble() * 1500 - 750) }
            val porId = ruta.associateBy { it.id }
            val plan = PuntosDeGestion.plan(ruta, radio = r)
            for (l in plan) {
                val nuevo = PuntosDeGestion.elegir(ruta, l.ids, radio = r)
                assertEquals(l.ids, nuevo.first().ids)
                val todos = nuevo.flatMap { it.ids }
                assertEquals(ruta.size, todos.size)
                assertEquals(ruta.map { it.id }.toSet(), todos.toSet())
                for (a in nuevo) for (id in a.ids) {
                    val c = porId.getValue(id)
                    val m = PuntosDeGestion.metros(a.lat, a.lng, c.lat, c.lng)
                    assertTrue("$id a $m m del centro (radio $r)", m <= r + 0.1)
                }
            }
        }
    }

    @Test fun ningunLugarAlcanzaAMas() {
        // Contra una búsqueda a lo bruto en una cuadrícula de 5 m: ninguna esquina alcanza a más.
        val azar = java.util.Random(470)
        repeat(12) {
            val ruta = (0 until 9).map { cli("c$it", azar.nextDouble() * 600 - 300, azar.nextDouble() * 600 - 300) }
            val a = PuntosDeGestion.mejor(ruta)!!
            cumple(a)
            var mejorRejilla = 0
            var x = -450.0
            while (x <= 450.0) {
                var y = -450.0
                while (y <= 450.0) {
                    val p = cli("p", x, y)
                    val n = ruta.count { PuntosDeGestion.metros(p.lat, p.lng, it.lat, it.lng) <= PuntosDeGestion.RADIO_M }
                    if (n > mejorRejilla) mejorRejilla = n
                    y += 5.0
                }
                x += 5.0
            }
            assertTrue("la rejilla alcanza a $mejorRejilla y el área a ${a.ids.size}", mejorRejilla <= a.ids.size)
        }
    }

    /** v486 · Con los 150 m (Gala.PARARME_150): RADIO_150_M, medio metro abajo de los 150 del banco. */
    @Test fun aCientoCincuenta() {
        val r = PuntosDeGestion.RADIO_150_M
        assertTrue(r > PuntosDeGestion.RADIO_M && r < PuntosDeGestion.RADIO_BANCO_M)
        // A 290 m caben en un solo lugar con los 150 m (con 135, no); a 300 m, tampoco con los 150.
        val juntos = listOf(cli("a", 0.0, 0.0), cli("b", 290.0, 0.0))
        val a = PuntosDeGestion.mejor(juntos, radio = r)!!
        assertEquals(listOf("a", "b"), a.ids)
        for ((id, m) in a.metros) assertTrue("$id a $m m del centro", m <= r + 0.1)
        assertEquals(listOf("a"), PuntosDeGestion.mejor(juntos)!!.ids)
        assertEquals(listOf("a"), PuntosDeGestion.mejor(listOf(cli("a", 0.0, 0.0), cli("b", 300.0, 0.0)), radio = r)!!.ids)
        // Con más radio, el mejor lugar alcanza a los mismos o a más.
        val azar = java.util.Random(486)
        repeat(10) {
            val ruta = (0 until 20).map { cli("c$it", azar.nextDouble() * 1000 - 500, azar.nextDouble() * 1000 - 500) }
            assertTrue(PuntosDeGestion.mejor(ruta, radio = r)!!.ids.size >= PuntosDeGestion.mejor(ruta)!!.ids.size)
        }
    }

    /**
     * v486 · Toda el área cumple, no solo el centro: «Párate aquí», cada vértice del contorno y
     * puntos sobre sus orillas quedan a la distancia de la cuenta (más 0.1 m) o menos de cada
     * cliente del lugar, con la cuenta del banco. Con 135 m y con los 150 m.
     */
    @Test fun elAreaEnteraCumple() {
        val azar = java.util.Random(4860)
        for (r in listOf(PuntosDeGestion.RADIO_M, PuntosDeGestion.RADIO_150_M)) repeat(60) {
            val ruta = (0 until 6 + azar.nextInt(20)).map { cli("c$it", azar.nextDouble() * 1500 - 750, azar.nextDouble() * 1500 - 750) }
            val porId = ruta.associateBy { it.id }
            for (a in PuntosDeGestion.plan(ruta, radio = r)) {
                val del = a.ids.map { porId.getValue(it) }
                fun cumpleDesde(lat: Double, lng: Double, que: String) {
                    for (c in del) {
                        val m = PuntosDeGestion.metros(lat, lng, c.lat, c.lng)
                        assertTrue("$que a $m m de ${c.id} (radio $r)", m <= r + 0.1)
                    }
                }
                cumpleDesde(a.lat, a.lng, "el centro")
                val p = a.contorno
                for (i in p.indices) {
                    val u = p[i]
                    val v = p[(i + 1) % p.size]
                    for (s in 0 until 4) {
                        val t = s / 4.0
                        cumpleDesde(u.first + t * (v.first - u.first), u.second + t * (v.second - u.second), "el contorno")
                    }
                }
            }
        }
    }
}
