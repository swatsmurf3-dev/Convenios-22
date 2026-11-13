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
        "El mejor plan para Maria Elena", "Regularizacion Legendaria", "Más tiempo para pagar",
        "y con pagos semanales más pequeños", "Inicial", "$1,033", "Semanal", "$0", "Promoción", "$338",
        "Plazo", "0 semanas", "Total a pagar con el plan", "$1,033", "Formalizar plan", "Calcular otra oferta",
        "Siguiente opción",
    )

    private val planEnRenglones = listOf("Planes de pago") + pasos + listOf(
        "El mejor plan para Maria Elena", "Regularizacion Legendaria", "Más tiempo para pagar",
        "y con pagos semanales más pequeños", "Inicial", "Semanal", "Promoción", "$1,033", "$0", "$338",
        "Plazo", "0 semanas", "Total a pagar con el plan", "$1,033", "Formalizar plan",
    )

    @Test fun reconoceLasPantallas() {
        assertEquals(LecturaPax.Pantalla.SUGERIDO, LecturaPax.pantalla(sugeridoEnColumnas))
        assertEquals(LecturaPax.Pantalla.SUGERIDO, LecturaPax.pantalla(sugeridoEnRenglones))
        assertEquals(LecturaPax.Pantalla.REQUERIDO, LecturaPax.pantalla(requerido))
        assertEquals(LecturaPax.Pantalla.ATRASO, LecturaPax.pantalla(atraso))
        assertEquals(LecturaPax.Pantalla.PLAN, LecturaPax.pantalla(plan))
        // Sin la barra de pasos ni las etiquetas del banco no se lee: un chat con las mismas palabras, tampoco.
        assertNull(LecturaPax.pantalla(listOf("Pago requerido", "$971", "Pago sugerido", "$1,339")))
        assertNull(LecturaPax.leerTextos(listOf("Juan", "Pago requerido $971")))
        assertNull(LecturaPax.pantalla(listOf("Hola, su pago requerido es de $971 y lleva moratorios por $23", "Pago sugerido")))
        // v505 · Con un paso de la barra cortado o distinto, sí (4 de 5).
        assertEquals(LecturaPax.Pantalla.SUGERIDO, LecturaPax.pantalla(sugeridoEnColumnas.filter { it != "Localiza" }))
        assertEquals(4, LecturaPax.pasosEn(sugeridoEnColumnas.filter { it != "Localiza" }))
        // v505 · Sin la barra, con las etiquetas del banco cada una en su texto.
        assertEquals(LecturaPax.Pantalla.SUGERIDO, LecturaPax.pantalla(sugeridoEnColumnas.filter { it !in pasos }))
        assertEquals(LecturaPax.Pantalla.ATRASO, LecturaPax.pantalla(atraso.filter { it !in pasos }))
        assertEquals(LecturaPax.Pantalla.PLAN, LecturaPax.pantalla(plan.filter { it !in pasos }))
        assertFalse(LecturaPax.esLaAppDelBanco(sugeridoEnColumnas.filter { it !in pasos }))
        assertTrue(LecturaPax.esLaAppDelBanco(sugeridoEnColumnas))
        // Con la barra pero en otra pantalla del banco (Localiza, Contacta…), nada.
        assertNull(LecturaPax.pantalla(listOf("Contacta") + pasos + listOf("Llamar", "Escribir")))
        assertTrue(LecturaPax.esDelBanco(plan))
        assertEquals("preparate", LecturaPax.normal("  Prepárate "))
    }

    /** v505 · Android puede dar varios textos juntos en uno: la barra, la etiqueta con su cifra, un renglón entero. */
    @Test fun losTextosJuntos() {
        val barraJunta = "Prepárate\nEn ruta\nLocaliza\nContacta\nCobra"
        assertEquals(5, LecturaPax.pasosEn(listOf(barraJunta)))
        assertEquals(0, LecturaPax.pasosEn(listOf("Contactar a cobranza", "Preparatoria")))
        val sugerido = listOf("Pago sugerido", barraJunta, "Pago sugerido\n$1,339", "Atraso $948 Moratorios $23", "Cobrar",
            "Pago requerido Cobra $971", "Pago para liquidar\n$12,461")
        assertEquals(LecturaPax.Pantalla.SUGERIDO, LecturaPax.pantalla(sugerido))
        assertEquals(
            mapOf(LecturaPax.SUGERIDO to 1339L, LecturaPax.ATRASO to 948L, LecturaPax.MORATORIOS to 23L,
                LecturaPax.REQUERIDO to 971L, LecturaPax.LIQUIDAR to 12461L),
            LecturaPax.leerTextos(sugerido)!!.cifras,
        )
        // La cifra antes de la etiqueta.
        val alReves = listOf("Pago requerido", barraJunta, "$971 Pago requerido", "$948 Atraso", "$23 Moratorios")
        assertEquals(mapOf(LecturaPax.REQUERIDO to 971L, LecturaPax.ATRASO to 948L, LecturaPax.MORATORIOS to 23L), LecturaPax.leerTextos(alReves)!!.cifras)
        // Todo el título con la barra en un solo texto.
        assertEquals(LecturaPax.Pantalla.REQUERIDO, LecturaPax.pantalla(listOf("Pago requerido " + barraJunta + " Pago requerido $971 Atraso $948")))
        // El plan con cada dato junto a su etiqueta; «pagos semanales» no es «Semanal».
        val planJunto = listOf("Planes de pago", barraJunta, "El mejor plan para Maria Elena", "Regularizacion Legendaria",
            "y con pagos semanales más pequeños", "Inicial $1,033", "Semanal $0", "Promoción $338", "Plazo 0 semanas",
            "Total a pagar con el plan $1,033")
        val p = LecturaPax.leerTextos(planJunto)!!.plan!!
        assertEquals(1033L, p.inicial)
        assertEquals(0L, p.semanal)
        assertEquals(1033L, p.total)
        assertEquals("0 semanas", p.plazo)
        assertEquals("Regularizacion Legendaria", p.nombre)
        assertTrue(LecturaPax.leerTextos(planJunto.filter { it != "Semanal $0" })!!.plan!!.semanal == null)
        // Los dos renglones juntos en un texto (las etiquetas y luego sus cifras), con las comas con que
        // Android junta los textos: en orden.
        val renglonesJuntos = listOf("Pago sugerido", barraJunta, "Pago sugerido, $1,339", "Atraso, Moratorios, $948, $23")
        assertEquals(
            mapOf(LecturaPax.SUGERIDO to 1339L, LecturaPax.ATRASO to 948L, LecturaPax.MORATORIOS to 23L),
            LecturaPax.leerTextos(renglonesJuntos)!!.cifras,
        )
        // A una etiqueta sin su cifra no le toca la de la siguiente.
        assertEquals(mapOf(LecturaPax.MORATORIOS to 23L), LecturaPax.leerTextos(listOf("Pago requerido", barraJunta, "Atraso Moratorios $23"))!!.cifras)
        val planRenglon = listOf("Planes de pago", barraJunta, "El mejor plan para Maria Elena", "Regularizacion Legendaria",
            "Inicial Semanal Promoción $1,033 $0 $338", "Plazo", "0 semanas", "Total a pagar con el plan $1,033")
        val pr = LecturaPax.leerTextos(planRenglon)!!
        assertEquals(LecturaPax.Plan("Regularizacion Legendaria", 1033L, 0L, 1033L, "0 semanas", "Maria Elena"), pr.plan)
        assertTrue(pr.cifras.isEmpty())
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
            assertEquals("Maria Elena", p.para)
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
            t("El mejor plan para Maria Elena", 290, 595, 755, 635), t("Regularizacion Legendaria", 292, 640, 767, 690),
            t("Inicial", 272, 900, 342, 930), t("$1,033", 254, 940, 362, 980),
            t("Semanal", 537, 893, 643, 922), t("$0", 571, 933, 612, 970),
            t("Promoción", 812, 885, 942, 915), t("$338", 838, 925, 917, 962),
            t("Plazo", 195, 1045, 268, 1075), t("0 semanas", 858, 1025, 1003, 1055),
            t("Total a pagar con el plan", 195, 1130, 590, 1170), t("$1,033", 913, 1118, 1006, 1150),
        )
        for (orden in listOf(planConCajas, planConCajas.reversed())) {
            val p = LecturaPax.leer(orden)!!.plan!!
            assertEquals("Regularizacion Legendaria", p.nombre)
            assertEquals("Maria Elena", p.para)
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
        // v505 · La que se leyó poco antes de empezar queda para avisarlo; el latido también.
        assertEquals(LecturaPax.Pantalla.REQUERIDO, j.anterior?.pantalla)
        assertEquals(2000L, j.lector?.ms)
        assertNull(j.visto)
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

    /** v505 · El lector cuenta lo que ve, y la ficha lo dice mientras no llega nada. */
    @Test fun elLectorCuentaLoQueVe() {
        val utc = TimeZone.getTimeZone("UTC")
        val ms = 12 * 3_600_000L + 9 * 60_000L
        // Lo que se sube se lee igual.
        val latido = LecturaPax.latido("com.banco.app", 120L, 15L, "com.banco.app", 42, 5, "sugerido") + ("ms" to ms)
        val l = LecturaPax.lector(mapOf("lector" to latido))!!
        assertEquals(LecturaPax.Lector(ms, "com.banco.app", LecturaPax.BUILD_LECTOR, 120L, 15L, "com.banco.app", 42, 5, "sugerido"), l)
        val visto = LecturaPax.aVisto("com.banco.app", listOf("Inicio", "Cobranza"), 3) + ("ms" to ms)
        assertEquals(LecturaPax.Visto(ms, "com.banco.app", "Inicio\nCobranza", 2, 3), LecturaPax.visto(mapOf("visto" to visto)))
        assertNull(LecturaPax.lector(mapOf("lector" to mapOf("pk" to "x"))))
        // Los chats nunca se leen.
        assertTrue("com.whatsapp" in LecturaPax.NO_SE_LEEN)

        val base = LecturaPax.Juntada(1000L, emptyMap(), emptyList(), emptyList(), null, "")
        // Sin latido: el Bluebird no ha mandado nada.
        assertEquals(LecturaPax.SIN_LECTOR, LecturaPax.estado(base, false, utc))
        // Con otra versión en el Bluebird.
        val viejo = l.copy(build = "v503")
        assertEquals("En el Bluebird está la v503 de Conv·AU: instálale el APK nuevo para que lea.", LecturaPax.estado(base.copy(lector = viejo), false, utc))
        assertTrue(LecturaPax.estadoEsAviso(base.copy(lector = viejo), false))
        assertTrue(LecturaPax.otraVersion("").contains("una versión anterior"))
        // Sin avisos de Android.
        val mudo = l.copy(eventos = 0L, lecturas = 0L)
        assertEquals(
            LecturaPax.ESPERANDO + "\nEl lector está prendido, pero Android no le ha avisado de ninguna pantalla (12:09). En el Bluebird apágalo y préndelo otra vez en Accesibilidad.",
            LecturaPax.estado(base.copy(lector = mudo), false, utc),
        )
        // Lo último que vio.
        val sinReconocer = l.copy(ultPantalla = "", ultPasos = 0, ultTextos = 3)
        assertEquals(
            LecturaPax.ESPERANDO + "\nLo último que vio el Bluebird (12:09): com.banco.app · 3 textos · 0 de 5 pasos de la barra.",
            LecturaPax.estado(base.copy(lector = sinReconocer), false, utc),
        )
        assertTrue(LecturaPax.vistazo(l, utc).endsWith(" · reconoció «Pago sugerido»."))
        assertFalse(LecturaPax.estadoEsAviso(base.copy(lector = l), false))
        // Vio la app del banco y no reconoció la pantalla.
        val conVisto = base.copy(lector = l, visto = LecturaPax.Visto(ms, "com.banco.app", "Inicio", 1, 3))
        assertEquals(
            "El Bluebird ve la app del banco pero no reconoció la pantalla (12:09). Toca «Copiar lo leído» y mándalo para revisarlo.",
            LecturaPax.estado(conVisto, false, utc),
        )
        assertTrue(LecturaPax.estadoEsAviso(conVisto, false))
        // Sigue en la que leyó antes de tocar «Leer de la PAX» (lo último que leyó es esa).
        val antes = LecturaPax.Guardada("sugerido", LecturaPax.Pantalla.SUGERIDO, emptyMap(), null, "", ms)
        assertEquals(
            "El Bluebird sigue en «Pago sugerido», que leyó a las 12:09, antes de que tocaras «Leer de la PAX». Si es de este cliente, sal de esa pantalla y vuelve a entrar.",
            LecturaPax.estado(base.copy(lector = l, anterior = antes), false, utc),
        )
        assertTrue(LecturaPax.estadoEsAviso(base.copy(lector = l, anterior = antes), false))
        // Si ya se movió a otra pantalla, solo se espera.
        val seMovio = base.copy(lector = sinReconocer, anterior = antes)
        assertTrue(LecturaPax.estado(seMovio, false, utc).startsWith(LecturaPax.ESPERANDO + "\nLo último que vio"))
        assertFalse(LecturaPax.estadoEsAviso(seMovio, false))
        // Sin latido no hay aviso en ámbar (el texto ya dice que no ha mandado nada).
        assertFalse(LecturaPax.estadoEsAviso(base.copy(anterior = antes), false))
        // Lo que vio sin reconocer entra en «Copiar lo leído»; si es de antes de empezar, no.
        val valor = mapOf(
            "sesion" to mapOf("c" to "k1", "ms" to 1000L),
            "lector" to latido,
            "visto" to (LecturaPax.aVisto("com.banco.app", listOf("Inicio"), 3) + ("ms" to 1500L)),
        )
        val j = LecturaPax.juntar(valor, "k1", 5000L)!!
        assertTrue(j.crudo, j.crudo.startsWith("— Lo que vio el Bluebird sin reconocerlo (com.banco.app, 3 de 5 pasos) —\nInicio"))
        val viejoVisto = valor + ("visto" to (LecturaPax.aVisto("com.banco.app", listOf("Inicio"), 3) + ("ms" to 900L)))
        assertNull(LecturaPax.juntar(viejoVisto, "k1", 5000L)!!.visto)
        // Una pantalla leída hace mucho (otra sesión) no es «de antes».
        val muyViejo = valor + ("pantallas" to mapOf("sugerido" to mapOf("p" to "sugerido", "ms" to 1000L - LecturaPax.ANTES_MS - 1, "c" to emptyMap<String, Long>())))
        assertNull(LecturaPax.juntar(muyViejo, "k1", 5000L)!!.anterior)
        // Lo que no se reconoce solo se sube si es una pantalla con cifras: la del domicilio no, aunque traiga la barra.
        assertTrue(LecturaPax.pareceDelBanco(listOf("Pago sugerido", "$1,339")))
        assertTrue(LecturaPax.pareceDelBanco(listOf("PLANES DE PAGO")))
        val domicilio = pasos + listOf("Localiza", "Calle Falsa 123", "Col. Centro")
        assertFalse(LecturaPax.pareceDelBanco(domicilio))
        assertTrue(LecturaPax.esLaAppDelBanco(domicilio))
        assertFalse(LecturaPax.pareceDelBanco(listOf("Voy en ruta", "Cobra el lunes", "Pagos sugeridos")))
        // Con tres pasos no se queda con la app: hacen falta cuatro.
        assertFalse(LecturaPax.esLaAppDelBanco(listOf("Prepárate", "En ruta", "Localiza", "Inicio")))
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

        // El estado nunca sale vacío y dice qué falta (v505: también por qué no llega nada).
        assertEquals(LecturaPax.SIN_REGLA, LecturaPax.estado(todo, sinRegla = true, zona = utc))
        assertEquals(LecturaPax.SIN_LECTOR, LecturaPax.estado(vacia, sinRegla = false, zona = utc))
        assertEquals("Leído: Pago sugerido. " + LecturaPax.PRUEBA, LecturaPax.estado(todo, sinRegla = false, zona = utc))

        // El nombre del plan contra el del cliente, en los dos órdenes y sin acentos.
        assertEquals(true, LecturaPax.nombreCoincide("María Elena", "PEREZ LOPEZ MARIA ELENA"))
        assertEquals(true, LecturaPax.nombreCoincide("Maria Elena", "MARIA ELENA PEREZ LOPEZ"))
        assertEquals(false, LecturaPax.nombreCoincide("Maria Elena", "MARIA PEREZ"))
        assertNull(LecturaPax.nombreCoincide(null, "MARIA"))
        assertNull(LecturaPax.nombreCoincide("  ", "MARIA"))

        val p = LecturaPax.leerTextos(plan)!!.plan!!
        assertEquals(listOf("Campaña · Regularizacion Legendaria", "Total $1,033 · Inicial $1,033 · 0 semanas"), LecturaPax.campana(p, "PEREZ MARIA ELENA"))
        val otro = LecturaPax.campana(p, "JUAN PEREZ")
        assertTrue(otro.last(), otro.last().startsWith("Ojo: el plan dice «Maria Elena»"))
        assertTrue(LecturaPax.hayOtroNombre(todo.copy(planes = listOf(p)), "JUAN PEREZ"))
        assertFalse(LecturaPax.hayOtroNombre(todo.copy(planes = listOf(p)), "MARIA ELENA"))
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
