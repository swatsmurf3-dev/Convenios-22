package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/**
 * v503 · Lo que el Bluebird lee de la app del banco (LecturaPax). Los textos y
 * las cajas salen de las fotos de Angel del 13-nov (Pago sugerido, Pago
 * requerido y las dos de campaña).
 */
class LecturaPaxTest {

    private val pasos = listOf("Prepárate", "En ruta", "Localiza", "Contacta", "Cobra")

    private val sugeridoEnColumnas = listOf("Pago sugerido") + pasos + listOf(
        "Pago sugerido", "$1,339", "Atraso", "$948", "Moratorios", "$23", "Cobrar",
        "Pago requerido Cobra $971", "Pago para liquidar $12,461",
    )

    // Los mismos, como podría darlos Android: renglón por renglón y con la fila del requerido partida.
    private val sugeridoEnRenglones = listOf("Navegar hacia arriba", "Pago sugerido", "Más opciones") + pasos + listOf(
        "Pago sugerido", "$1,339", "Atraso", "Moratorios", "$948", "$23", "Cobrar",
        "Pago requerido", "Cobra $971", "Pago para liquidar", "$12,461",
    )

    private val requerido = listOf("Pago requerido") + pasos + listOf(
        "Pago requerido", "$971", "Atraso", "$948", "Moratorios", "$23", "Cobrar",
        "Ir a Pago de otra cantidad", "Pago para liquidar $12,461",
    )

    private val atraso = listOf("Planes de pago") + pasos + listOf(
        "Explica el problema del atraso", "Pagos atrasados", "3", "Saldo atrasado", "$948", "Moratorios", "$23",
        "Pago semanal", "$368", "Pago sugerido para hoy", "$1,339",
        "Para que la deuda no siga creciendo, hoy necesita cubrir $1,339 en un solo pago.", "Continuar",
    )

    private val plan = listOf("Planes de pago") + pasos + listOf(
        "El mejor plan para Lucia Nereyda", "Regularizacion Legendaria", "Más tiempo para pagar",
        "y con pagos semanales más pequeños", "Inicial", "$1,033", "Semanal", "$0", "Promoción", "$338",
        "Plazo", "0 semanas", "Total a pagar con el plan", "$1,033", "Formalizar plan", "Calcular otra oferta",
        "Siguiente opción",
    )

    private val planEnRenglones = listOf("Planes de pago") + pasos + listOf(
        "El mejor plan para Lucia Nereyda", "Regularizacion Legendaria", "Más tiempo para pagar",
        "y con pagos semanales más pequeños", "Inicial", "Semanal", "Promoción", "$1,033", "$0", "$338",
        "Plazo", "0 semanas", "Total a pagar con el plan", "$1,033", "Formalizar plan",
    )

    @Test fun reconoceLasPantallas() {
        assertEquals(LecturaPax.Pantalla.SUGERIDO, LecturaPax.pantalla(sugeridoEnColumnas))
        assertEquals(LecturaPax.Pantalla.SUGERIDO, LecturaPax.pantalla(sugeridoEnRenglones))
        assertEquals(LecturaPax.Pantalla.REQUERIDO, LecturaPax.pantalla(requerido))
        assertEquals(LecturaPax.Pantalla.ATRASO, LecturaPax.pantalla(atraso))
        assertEquals(LecturaPax.Pantalla.PLAN, LecturaPax.pantalla(plan))
        // Sin la barra de pasos no es la app del banco: un chat con las mismas palabras no se lee.
        assertNull(LecturaPax.pantalla(listOf("Pago requerido", "$971", "Pago sugerido", "$1,339")))
        assertNull(LecturaPax.pantalla(sugeridoEnColumnas.filter { it != "Localiza" }))
        assertNull(LecturaPax.leerTextos(listOf("Juan", "Pago requerido $971")))
        // Con la barra pero en otra pantalla del banco (Localiza, Contacta…), nada.
        assertNull(LecturaPax.pantalla(listOf("Contacta") + pasos + listOf("Llamar", "Escribir")))
        assertTrue(LecturaPax.esDelBanco(plan))
        assertEquals("preparate", LecturaPax.normal("  Prepárate "))
    }

    @Test fun lasCantidades() {
        assertEquals(1339L, LecturaPax.dinero("$1,339"))
        assertEquals(12461L, LecturaPax.dinero("$12,461"))
        assertEquals(0L, LecturaPax.dinero("$0"))
        assertEquals(971L, LecturaPax.dinero("Cobra $971"))
        assertEquals(368L, LecturaPax.dinero("$ 368"))
        assertEquals(1340L, LecturaPax.dinero("$1,339.50"))
        assertEquals(1339L, LecturaPax.dinero("$1,339.49"))
        assertNull(LecturaPax.dinero("3"))
        assertNull(LecturaPax.dinero("Pago requerido"))
        assertNull(LecturaPax.dinero(null))
    }

    private fun cifrasDel(l: LecturaPax.Lectura?) = assertNotNull(l).let { l!!.cifras }

    @Test fun leeElSugeridoEnCualquierOrden() {
        for (textos in listOf(sugeridoEnColumnas, sugeridoEnRenglones)) {
            val c = cifrasDel(LecturaPax.leerTextos(textos))
            assertEquals(textos.toString(), 1339L, c[LecturaPax.SUGERIDO])
            assertEquals(971L, c[LecturaPax.REQUERIDO])
            assertEquals(948L, c[LecturaPax.ATRASO])
            assertEquals(23L, c[LecturaPax.MORATORIOS])
            assertEquals(12461L, c[LecturaPax.LIQUIDAR])
            assertEquals(5, c.size)
        }
    }

    @Test fun leeElRequerido() {
        val l = LecturaPax.leerTextos(requerido)!!
        assertEquals(LecturaPax.Pantalla.REQUERIDO, l.pantalla)
        assertEquals(mapOf(LecturaPax.REQUERIDO to 971L, LecturaPax.ATRASO to 948L, LecturaPax.MORATORIOS to 23L, LecturaPax.LIQUIDAR to 12461L), l.cifras)
        assertNull(l.plan)
    }

    @Test fun leeElAtrasoSinPagosAtrasadosNiLaOracion() {
        val c = cifrasDel(LecturaPax.leerTextos(atraso))
        assertEquals(mapOf(LecturaPax.ATRASO to 948L, LecturaPax.MORATORIOS to 23L, LecturaPax.SEMANAL to 368L, LecturaPax.SUGERIDO to 1339L), c)
    }

    @Test fun leeElPlanSinLaPromocion() {
        for (textos in listOf(plan, planEnRenglones)) {
            val l = LecturaPax.leerTextos(textos)!!
            assertEquals(LecturaPax.Pantalla.PLAN, l.pantalla)
            val p = l.plan!!
            assertEquals("Regularizacion Legendaria", p.nombre)
            assertEquals("Lucia Nereyda", p.para)
            assertEquals(textos.toString(), 1033L, p.inicial)
            assertEquals(0L, p.semanal)
            assertEquals(1033L, p.total)
            assertEquals("0 semanas", p.plazo)
            // La promoción (lo que se ahorra) no se guarda en ningún lado.
            assertTrue(l.cifras.isEmpty())
            assertFalse(LecturaPax.aMapa(l).values.any { it == 338L })
        }
        assertEquals("plan_regularizacion_legendaria", LecturaPax.clave(LecturaPax.leerTextos(plan)!!))
        // Plazo y cifra en el mismo texto.
        val junto = plan.map { if (it == "Plazo") "Plazo 12 semanas" else it }.filter { it != "0 semanas" }
        assertEquals("12 semanas", LecturaPax.leerTextos(junto)!!.plan!!.plazo)
    }

    private fun t(s: String, l: Int, a: Int, r: Int, b: Int) = LecturaPax.Texto(s, l, a, r, b)

    @Test fun conCajasNoImportaElOrden() {
        val conCajas = listOf(
            t("Pago sugerido", 600, 150, 865, 200),
            t("Prepárate", 355, 285, 475, 320), t("En ruta", 528, 285, 615, 320), t("Localiza", 680, 288, 776, 322),
            t("Contacta", 830, 290, 942, 325), t("Cobra", 1005, 295, 1080, 328),
            t("Pago sugerido", 625, 410, 830, 450), t("$1,339", 662, 510, 787, 555),
            t("Atraso", 460, 595, 548, 630), t("Moratorios", 865, 600, 1017, 640),
            t("$948", 463, 685, 541, 725), t("$23", 910, 690, 970, 730),
            t("Cobrar", 663, 808, 777, 850),
            t("Pago requerido", 320, 1005, 568, 1050), t("Cobra $971", 580, 1010, 740, 1045),
            t("Pago para liquidar", 320, 1170, 610, 1215), t("$12,461", 620, 1175, 730, 1212),
        )
        val esperado = mapOf(
            LecturaPax.SUGERIDO to 1339L, LecturaPax.ATRASO to 948L, LecturaPax.MORATORIOS to 23L,
            LecturaPax.REQUERIDO to 971L, LecturaPax.LIQUIDAR to 12461L,
        )
        assertEquals(esperado, LecturaPax.leer(conCajas)!!.cifras)
        // Al revés (las cifras antes que sus etiquetas): con cajas da lo mismo. El título de arriba no se queda con el sugerido.
        assertEquals(esperado, LecturaPax.leer(conCajas.reversed())!!.cifras)
        assertEquals(esperado, LecturaPax.leer(conCajas.sortedBy { it.t })!!.cifras)

        val planConCajas = listOf(
            t("Planes de pago", 440, 335, 720, 380),
            t("Prepárate", 215, 480, 330, 512), t("En ruta", 385, 475, 470, 505), t("Localiza", 535, 470, 630, 500),
            t("Contacta", 685, 465, 795, 495), t("Cobra", 860, 460, 932, 492),
            t("El mejor plan para Lucia Nereyda", 290, 595, 755, 635), t("Regularizacion Legendaria", 292, 640, 767, 690),
            t("Inicial", 272, 900, 342, 930), t("$1,033", 254, 940, 362, 980),
            t("Semanal", 537, 893, 643, 922), t("$0", 571, 933, 612, 970),
            t("Promoción", 812, 885, 942, 915), t("$338", 838, 925, 917, 962),
            t("Plazo", 195, 1045, 268, 1075), t("0 semanas", 858, 1025, 1003, 1055),
            t("Total a pagar con el plan", 195, 1130, 590, 1170), t("$1,033", 913, 1118, 1006, 1150),
        )
        for (orden in listOf(planConCajas, planConCajas.reversed())) {
            val p = LecturaPax.leer(orden)!!.plan!!
            assertEquals("Regularizacion Legendaria", p.nombre)
            assertEquals("Lucia Nereyda", p.para)
            assertEquals(1033L, p.inicial)
            assertEquals(0L, p.semanal)
            assertEquals(1033L, p.total)
            assertEquals("0 semanas", p.plazo)
        }
    }

    private fun guardada(p: String, ms: Long, vararg c: Pair<String, Long>) =
        mapOf("p" to p, "ms" to ms, "c" to mapOf(*c), "t" to "texto de $p")

    @Test fun juntaLasPantallasDeEseClienteDesdeQueEmpezo() {
        val l = LecturaPax.leerTextos(plan)!!
        val planMapa = LecturaPax.aMapa(l) + ("ms" to 2000L)
        val valor = mapOf(
            "sesion" to mapOf("c" to "k1", "ms" to 1000L),
            "pantallas" to mapOf(
                "sugerido" to guardada("sugerido", 1500L, "sugerido" to 1339L, "atraso" to 948L),
                // De antes de tocar «Leer de la PAX»: es del cliente anterior.
                "requerido" to guardada("requerido", 900L, "requerido" to 999L),
                LecturaPax.clave(l) to planMapa,
            ),
            "lector" to mapOf("ms" to 2000L),
        )
        val j = LecturaPax.juntar(valor, "k1", 5000L)!!
        assertEquals(mapOf("sugerido" to 1339L, "atraso" to 948L), j.cifras)
        assertEquals(listOf(LecturaPax.Pantalla.SUGERIDO, LecturaPax.Pantalla.PLAN), j.pantallas)
        assertEquals(listOf(l.plan), j.planes)
        assertEquals(2000L, j.ultimoMs)
        assertEquals(1000L, j.desdeMs)
        assertTrue(j.crudo.contains("— Pago sugerido —"))
        assertEquals(2000L, LecturaPax.lectorMs(valor))
        // Otro cliente, sesión vencida o sin sesión: nada.
        assertNull(LecturaPax.juntar(valor, "k2", 5000L))
        assertNull(LecturaPax.juntar(valor, "k1", 1000L + LecturaPax.SESION_MS + 1))
        assertNull(LecturaPax.juntar(mapOf("pantallas" to valor["pantallas"]), "k1", 5000L))
        assertNull(LecturaPax.juntar(null, "k1", 5000L))
        // Ir y volver: la más nueva de cada cifra gana y nada se borra.
        val despues = valor + ("pantallas" to ((valor["pantallas"] as Map<*, *>) +
            ("requerido" to guardada("requerido", 2500L, "requerido" to 971L, "atraso" to 950L))))
        val j2 = LecturaPax.juntar(despues, "k1", 5000L)!!
        assertEquals(mapOf("sugerido" to 1339L, "atraso" to 950L, "requerido" to 971L), j2.cifras)
        assertEquals(3, j2.pantallas.size)
        // Firebase puede dar los números como Double o texto.
        val raro = mapOf("sesion" to mapOf("c" to "k1", "ms" to 1000.0), "pantallas" to mapOf("sugerido" to mapOf("p" to "sugerido", "ms" to "1500", "c" to mapOf("sugerido" to 1339.0))))
        assertEquals(1339L, LecturaPax.juntar(raro, "k1", 5000L)!!.cifras["sugerido"])
    }

    @Test fun loQueSeSubeSeLeeIgual() {
        for (textos in listOf(sugeridoEnColumnas, requerido, atraso, plan)) {
            val l = LecturaPax.leerTextos(textos)!!
            val clave = LecturaPax.clave(l)
            assertTrue(clave, Regex("^[a-z0-9_]+$").matches(clave))
            val g = LecturaPax.guardadas(mapOf("pantallas" to mapOf(clave to LecturaPax.aMapa(l) + ("ms" to 7L)))).single()
            assertEquals(l.pantalla, g.pantalla)
            assertEquals(l.cifras, g.cifras)
            assertEquals(l.plan, g.plan)
            assertEquals(7L, g.ms)
        }
        assertEquals(LecturaPax.huella(LecturaPax.leerTextos(sugeridoEnColumnas)!!), LecturaPax.huella(LecturaPax.leerTextos(sugeridoEnRenglones)!!))
        assertFalse(LecturaPax.huella(LecturaPax.leerTextos(sugeridoEnColumnas)!!) == LecturaPax.huella(LecturaPax.leerTextos(requerido)!!))
        // Lo crudo no pasa del tope.
        val largo = LecturaPax.leerTextos(sugeridoEnColumnas + List(400) { "texto largo número $it" })!!
        assertTrue((LecturaPax.aMapa(largo)["t"] as String).length <= LecturaPax.MAX_CRUDO)
    }

    @Test fun losTextosDeLaFicha() {
        val utc = TimeZone.getTimeZone("UTC")
        assertEquals("12:09", LecturaPax.hora(12 * 3_600_000L + 9 * 60_000L, utc))
        assertEquals("07:05", LecturaPax.hora(7 * 3_600_000L + 5 * 60_000L, utc))
        val todo = LecturaPax.Juntada(
            0L,
            mapOf("requerido" to 971L, "sugerido" to 1339L, "atraso" to 948L, "moratorios" to 23L, "liquidar" to 12461L, "semanal" to 368L),
            emptyList(), listOf(LecturaPax.Pantalla.SUGERIDO), 12 * 3_600_000L + 9 * 60_000L, "",
        )
        assertEquals(
            listOf("Requerido $971 · Sugerido $1,339", "Atraso $948 · Moratorios $23", "Liquidar $12,461 · Pago semanal $368"),
            LecturaPax.renglones(todo),
        )
        for (r in LecturaPax.renglones(todo)) assertTrue(r, r.split(" · ").size <= 3)
        assertEquals("Del Bluebird · 12:09", LecturaPax.rotulo(todo, utc))
        val vacia = todo.copy(cifras = emptyMap(), pantallas = emptyList(), ultimoMs = null)
        assertTrue(LecturaPax.renglones(vacia).isEmpty())
        assertEquals("Del Bluebird · esperando", LecturaPax.rotulo(vacia, utc))

        // El estado nunca sale vacío y dice qué falta.
        assertEquals(LecturaPax.SIN_REGLA, LecturaPax.estado(todo, sinRegla = true, lectorMs = 5L))
        assertEquals(LecturaPax.SIN_LECTOR, LecturaPax.estado(vacia, sinRegla = false, lectorMs = null))
        assertEquals(LecturaPax.ESPERANDO, LecturaPax.estado(vacia, sinRegla = false, lectorMs = 5L))
        assertEquals("Leído: Pago sugerido. " + LecturaPax.PRUEBA, LecturaPax.estado(todo, sinRegla = false, lectorMs = 5L))

        // El nombre del plan contra el del cliente, en los dos órdenes y sin acentos.
        assertEquals(true, LecturaPax.nombreCoincide("Lucía Nereyda", "PEREZ LOPEZ LUCIA NEREYDA"))
        assertEquals(true, LecturaPax.nombreCoincide("Lucia Nereyda", "LUCIA NEREYDA PEREZ LOPEZ"))
        assertEquals(false, LecturaPax.nombreCoincide("Lucia Nereyda", "LUCIA PEREZ"))
        assertNull(LecturaPax.nombreCoincide(null, "LUCIA"))
        assertNull(LecturaPax.nombreCoincide("  ", "LUCIA"))

        val p = LecturaPax.leerTextos(plan)!!.plan!!
        assertEquals(listOf("Campaña · Regularizacion Legendaria", "Total $1,033 · Inicial $1,033 · 0 semanas"), LecturaPax.campana(p, "PEREZ LUCIA NEREYDA"))
        val otro = LecturaPax.campana(p, "JUAN PEREZ")
        assertTrue(otro.last(), otro.last().startsWith("Ojo: el plan dice «Lucia Nereyda»"))
        assertTrue(LecturaPax.hayOtroNombre(todo.copy(planes = listOf(p)), "JUAN PEREZ"))
        assertFalse(LecturaPax.hayOtroNombre(todo.copy(planes = listOf(p)), "LUCIA NEREYDA"))
        assertEquals("Campaña · plan sin nombre", LecturaPax.campana(LecturaPax.Plan(null, null, 500L, null, null, null), null).first())
        assertEquals("Semanal $500", LecturaPax.campana(LecturaPax.Plan(null, null, 500L, null, null, null), null).last())

        assertEquals("No se pudo empezar a leer (sin sesión nativa · paso: sesión).", LecturaPax.noEmpezo("sin sesión nativa"))
        assertTrue(LecturaPax.noEmpezo(null).contains("sin detalle"))
        assertEquals("No se pudo copiar lo leído (sin portapapeles).", LecturaPax.noCopio("sin portapapeles"))
        assertEquals("No se pudo copiar lo leído (sin detalle).", LecturaPax.noCopio(" "))
        for (s in listOf(LecturaPax.BOTON, LecturaPax.LEER_BOTON, LecturaPax.COPIAR, LecturaPax.COPIADO, LecturaPax.PRUEBA,
            LecturaPax.SIN_REGLA, LecturaPax.SIN_LECTOR, LecturaPax.ESPERANDO)) assertTrue("vacío: «$s»", s.isNotBlank())
    }
}
