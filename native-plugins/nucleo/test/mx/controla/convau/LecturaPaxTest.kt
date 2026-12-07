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

    // v506 · Lo que leyó el Bluebird de la app del banco de verdad (13-nov, «Copiar lo leído»): sin la
    // barra de pasos, que esa app no deja ver a la accesibilidad. Solo cifras, sin datos del cliente.
    private val realSugerido = listOf("Pago sugerido", "Pago sugerido", "$242", "Atraso", "Moratorios", "$0", "$0", "Cobrar",
        "Pago requerido Cobra $0", "Pago para liquidar $8,400")
    private val realRequerido = listOf("Pago requerido", "Pago requerido", "$0", "Atraso", "Moratorios", "$0", "$0", "Cobrar",
        "Ir a Pago de otra cantidad", "Pago para liquidar $8,400")
    private val realSinPlanes = listOf("Atención", "Lo sentimos! El cliente no tiene planes de pago disponibles", "Cancelar", "Reintentar")

    @Test fun laAppDelBancoDeVerdad() {
        // De la barra solo sale el «Cobra» de «Pago requerido Cobra $0»: no basta, la reconocen sus etiquetas.
        assertEquals(1, LecturaPax.pasosEn(realSugerido))
        assertFalse(LecturaPax.esLaAppDelBanco(realSugerido))
        val s = LecturaPax.leerTextos(realSugerido)!!
        assertEquals(LecturaPax.Pantalla.SUGERIDO, s.pantalla)
        assertEquals(
            mapOf(LecturaPax.SUGERIDO to 242L, LecturaPax.ATRASO to 0L, LecturaPax.MORATORIOS to 0L,
                LecturaPax.REQUERIDO to 0L, LecturaPax.LIQUIDAR to 8400L),
            s.cifras,
        )
        val r = LecturaPax.leerTextos(realRequerido)!!
        assertEquals(LecturaPax.Pantalla.REQUERIDO, r.pantalla)
        assertEquals(mapOf(LecturaPax.REQUERIDO to 0L, LecturaPax.ATRASO to 0L, LecturaPax.MORATORIOS to 0L, LecturaPax.LIQUIDAR to 8400L), r.cifras)
        // El aviso de que no tiene campaña es una pantalla (ya no sale como «no reconocida»).
        val sp = LecturaPax.leerTextos(realSinPlanes)!!
        assertEquals(LecturaPax.Pantalla.SIN_PLANES, sp.pantalla)
        assertTrue(sp.cifras.isEmpty())
        assertNull(sp.plan)
        assertEquals("sinplanes", LecturaPax.clave(sp))
        // Las tres juntas en la ficha.
        val valor = mapOf(
            "sesion" to mapOf("c" to "k1", "ms" to 1000L),
            "pantallas" to mapOf(
                "sugerido" to LecturaPax.aMapa(s) + ("ms" to 1500L),
                "requerido" to LecturaPax.aMapa(r) + ("ms" to 1600L),
                "sinplanes" to LecturaPax.aMapa(sp) + ("ms" to 1700L),
            ),
        )
        val j = LecturaPax.juntar(valor, "k1", 5000L)!!
        assertEquals(listOf(LecturaPax.Pantalla.SUGERIDO, LecturaPax.Pantalla.REQUERIDO, LecturaPax.Pantalla.SIN_PLANES), j.pantallas)
        assertEquals(listOf("Requerido $0 · Sugerido $242", "Atraso $0 · Moratorios $0", "Liquidar $8,400"), LecturaPax.renglones(j))
        assertTrue(j.planes.isEmpty())
        assertEquals("Leído: Pago sugerido · Pago requerido · Sin planes de pago. " + LecturaPax.GUARDADO,
            LecturaPax.estado(j, false, TimeZone.getTimeZone("UTC"), LecturaPax.GUARDADO))
    }

    /** v506 · Lo que se escribe en el cliente con lo leído. */
    @Test fun loLeidoSeGuardaEnElCliente() {
        val hoy = "2026-11-13"
        val utc = TimeZone.getTimeZone("UTC")
        val ahora = java.util.Calendar.getInstance(utc).apply { clear(); set(2026, 10, 13, 12, 0) }.timeInMillis
        // Como en la v506 (sin calcular los días ni marcar «Sin deuda»): lo de la v507 va en su prueba.
        fun guardar(c: Map<String, Any?>, j: LecturaPax.Juntada) = LecturaPax.aGuardar(c, j, ahora, utc, calcularDias = false, sinDeuda = false)
        fun j(vararg c: Pair<String, Long>) = LecturaPax.Juntada(1000L, mapOf(*c), emptyList(), listOf(LecturaPax.Pantalla.SUGERIDO), 2000L, "")
        val alCorriente = j(LecturaPax.REQUERIDO to 0L, LecturaPax.SUGERIDO to 242L, LecturaPax.ATRASO to 0L, LecturaPax.MORATORIOS to 0L)
        // Cifras de antes y días: con Atraso $0 va al corriente; la fecha es la de hoy y fechaDato (de cargas viejas) se quita.
        val antes = mapOf("pagoRequerido" to 971L, "pagoSugerido" to 1339.0, "pagoFecha" to "2026-11-04", "diasAtraso" to 23L, "fechaDato" to "4/11/2026")
        assertEquals(
            mapOf("pagoRequerido" to 0L, "pagoSugerido" to 242L, "pagoFecha" to hoy, "fechaDato" to null, "diasAtraso" to 0L),
            guardar(antes, alCorriente),
        )
        // Ya guardado (Firebase da los números como Double): nada que escribir.
        assertNull(guardar(mapOf("pagoRequerido" to 0L, "pagoSugerido" to 242.0, "pagoFecha" to hoy, "diasAtraso" to 0.0), alCorriente))
        // Con atraso, los días se quedan y dicen de qué fecha son.
        val debe = j(LecturaPax.REQUERIDO to 971L, LecturaPax.SUGERIDO to 1339L, LecturaPax.ATRASO to 948L)
        val conDias = mapOf("pagoRequerido" to 900L, "pagoSugerido" to "1250", "pagoFecha" to "2026-11-04", "diasAtraso" to 23L)
        val g = guardar(conDias, debe)!!
        assertEquals(mapOf("pagoRequerido" to 971L, "pagoSugerido" to 1339L, "pagoFecha" to hoy, "diasFecha" to "2026-11-04"), g)
        // Otra lectura el mismo día: los días siguen siendo del 4, nada que escribir.
        assertNull(guardar(conDias + g, debe))
        // La fecha de los días también sale de fechaDato (D/M/AAAA).
        assertEquals("2026-11-04", guardar(mapOf("diasAtraso" to 23L, "fechaDato" to "4/11/2026"), debe)!!["diasFecha"])
        // Debe y no tenía días (o tenía 0): se quitan; no se sabe cuántos.
        assertEquals(
            mapOf("pagoRequerido" to 971L, "pagoSugerido" to 1339L, "pagoFecha" to hoy, "diasAtraso" to null),
            guardar(mapOf("pagoRequerido" to 0L, "pagoSugerido" to 242L, "pagoFecha" to "2026-11-04", "diasAtraso" to 0L), debe),
        )
        // Los días de hoy (la carga de hoy): sin fecha aparte.
        assertEquals(mapOf("pagoSugerido" to 1339L), guardar(mapOf("pagoRequerido" to 971L, "pagoSugerido" to 1300L, "pagoFecha" to hoy, "diasAtraso" to 23L), debe))
        // Sin el Atraso leído, los días no se tocan.
        assertEquals(mapOf("pagoRequerido" to 971L, "pagoSugerido" to 1339L, "pagoFecha" to hoy),
            guardar(mapOf("diasAtraso" to 23L), j(LecturaPax.REQUERIDO to 971L, LecturaPax.SUGERIDO to 1339L)))
        // Sin el requerido o sin el sugerido no se guarda, y el estado dice qué falta.
        val soloRequerido = LecturaPax.Juntada(1000L, mapOf(LecturaPax.REQUERIDO to 971L), emptyList(), listOf(LecturaPax.Pantalla.REQUERIDO), 2000L, "")
        assertNull(guardar(antes, soloRequerido))
        assertEquals(LecturaPax.FALTA_SUGERIDO, LecturaPax.faltaParaGuardar(soloRequerido))
        assertNull(LecturaPax.faltaParaGuardar(alCorriente))
        assertNull(LecturaPax.faltaParaGuardar(soloRequerido.copy(pantallas = emptyList())))
        // Los textos.
        assertEquals("Leído: Pago sugerido. Guardado en el cliente.", LecturaPax.estado(alCorriente, false, utc, LecturaPax.GUARDADO))
        assertEquals("Leído: Pago sugerido. " + LecturaPax.PRUEBA, LecturaPax.estado(alCorriente, false, utc))
        assertEquals("No se pudo guardar en el cliente (sin sesión nativa).", LecturaPax.noGuardo("sin sesión nativa"))
        assertTrue(LecturaPax.noGuardo(" ").contains("sin detalle"))
        for (t in listOf(LecturaPax.GUARDADO, LecturaPax.FALTA_SUGERIDO, LecturaPax.SIN_CAMPANA)) assertTrue("vacío: «$t»", t.isNotBlank())
        // Las fechas, a mano.
        val c = java.util.Calendar.getInstance(utc).apply { clear(); set(2026, 10, 13, 23, 59) }
        assertEquals(hoy, LecturaPax.hoyISO(c.timeInMillis, utc))
        assertEquals("2026-11-14", LecturaPax.hoyISO(c.timeInMillis + 60_000L, utc))
        assertEquals(hoy, LecturaPax.iso("13/11/2026"))
        assertEquals("2026-01-05", LecturaPax.iso("2026-1-5"))
        assertNull(LecturaPax.iso("ayer"))
        assertNull(LecturaPax.iso(null))
    }

    /** v507 · Los días de atraso calculados con lo del Bluebird y «Sin deuda» solo. */
    @Test fun losDiasCalculadosYSinDeuda() {
        val utc = TimeZone.getTimeZone("UTC")
        fun el(dia: Int) = java.util.Calendar.getInstance(utc).apply { clear(); set(2026, 10, dia, 12, 0) }.timeInMillis
        val viernes13 = el(13)
        // El cliente de las fotos: $1,339 − $971 = $368 a la semana; $948 ÷ $368 → 3 pagos; paga los miércoles.
        // El más viejo sin pagar fue el miércoles 28 de octubre: al viernes 13, 16 días.
        assertEquals(16L, LecturaPax.diasCalculados(971L, 1339L, 948L, "Miércoles", viernes13, utc))
        // v517 · En su día de pago, el de hoy ya cuenta como atrasado (el banco: «Pagos atrasados 8», 49 días; la v507 daba 56).
        assertEquals(14L, LecturaPax.diasCalculados(971L, 1339L, 948L, "Miércoles", el(11), utc))
        assertEquals(49L, LecturaPax.diasCalculados(3202L, 3562L, 2936L, "Sábado", el(14), utc, pagosBanco = 8L))
        assertEquals(49L, LecturaPax.diasCalculados(3202L, 3562L, 2936L, "Sábado", el(14), utc))
        // Un pago atrasado en su día de pago: 0 días (es el de hoy).
        assertEquals(0L, LecturaPax.diasCalculados(200L, 400L, 200L, "Sábado", el(14), utc))
        assertEquals(15L, LecturaPax.diasCalculados(971L, 1339L, 948L, " Miércoles ", el(12), utc))
        // v515 · Al más cercano: un pago justo, uno y un poco (1), uno y medio (2), y menos de medio pago (1, nunca 0).
        assertEquals(2L, LecturaPax.diasCalculados(368L, 736L, 368L, "Miércoles", viernes13, utc))
        assertEquals(2L, LecturaPax.diasCalculados(369L, 737L, 369L, "Miércoles", viernes13, utc))
        assertEquals(9L, LecturaPax.diasCalculados(200L, 300L, 150L, "Miércoles", viernes13, utc))
        assertEquals(2L, LecturaPax.diasCalculados(200L, 300L, 30L, "Miércoles", viernes13, utc))
        // Las fotos del 14-nov: $513 − $424 = $89; $384 ÷ $89 = 4.3 → 4, los «Pagos atrasados 4» del banco (v507 daba 5:
        // 7 días de más). Pagando los lunes, al sábado 14 el más viejo sin pagar fue el lunes 19 de octubre: 26 días.
        val sabado14 = el(14)
        assertEquals(26L, LecturaPax.diasCalculados(424L, 513L, 384L, "Lunes", sabado14, utc))
        // Con los «Pagos atrasados» del banco, esos mandan (aunque el cálculo diera otro número).
        assertEquals(19L, LecturaPax.diasCalculados(424L, 513L, 384L, "Lunes", sabado14, utc, pagosBanco = 3L))
        assertEquals(26L, LecturaPax.diasCalculados(424L, 513L, 384L, "Lunes", sabado14, utc, pagosBanco = 0L))
        // Con ellos, ni el requerido ni el sugerido hacen falta.
        assertEquals(26L, LecturaPax.diasCalculados(null, null, 384L, "Lunes", sabado14, utc, pagosBanco = 4L))
        // Al corriente: 0. Sin lo necesario o con un pago semanal que no cuadra: no se calcula.
        assertEquals(0L, LecturaPax.diasCalculados(0L, 242L, 0L, "Miércoles", viernes13, utc))
        assertNull(LecturaPax.diasCalculados(971L, 1339L, 948L, null, viernes13, utc))
        assertNull(LecturaPax.diasCalculados(971L, 1339L, 948L, "", viernes13, utc))
        assertNull(LecturaPax.diasCalculados(971L, 971L, 948L, "Miércoles", viernes13, utc))
        assertNull(LecturaPax.diasCalculados(971L, 972L, 948L, "Miércoles", viernes13, utc))
        assertNull(LecturaPax.diasCalculados(null, 1339L, 948L, "Miércoles", viernes13, utc))
        assertNull(LecturaPax.diasCalculados(971L, 1339L, null, "Miércoles", viernes13, utc))

        fun j(vararg c: Pair<String, Long>) = LecturaPax.Juntada(1000L, mapOf(*c), emptyList(), listOf(LecturaPax.Pantalla.SUGERIDO), 2000L, "")
        val debe = j(LecturaPax.REQUERIDO to 971L, LecturaPax.SUGERIDO to 1339L, LecturaPax.ATRASO to 948L)
        val cliente = mapOf("diaPago" to "Miércoles", "pagoRequerido" to 900L, "pagoSugerido" to 1250L, "pagoFecha" to "2026-11-04",
            "diasAtraso" to 23L, "diasFecha" to "2026-11-01")
        // Con atraso: los días calculados, sin fecha aparte.
        val g = LecturaPax.aGuardar(cliente, debe, viernes13, utc)!!
        assertEquals(
            mapOf("pagoRequerido" to 971L, "pagoSugerido" to 1339L, "pagoFecha" to "2026-11-13", "diasAtraso" to 16L,
                "diasFecha" to null, "diasCalculados" to true),
            g,
        )
        assertEquals("Guardado en el cliente. 16 días de atraso, calculados.", LecturaPax.textoGuardado(cliente, g, debe, viernes13, utc))
        assertNull(LecturaPax.aGuardar(cliente + g, debe, viernes13, utc))
        assertEquals("Guardado en el cliente. 16 días de atraso, calculados.", LecturaPax.textoGuardado(cliente + g, null, debe, viernes13, utc))
        // Sin día de pago: como en la v506 (los de antes, con su fecha) y el estado dice por qué.
        val sinDia = cliente - "diaPago"
        val g2 = LecturaPax.aGuardar(sinDia, debe, viernes13, utc)!!
        assertEquals(mapOf("pagoRequerido" to 971L, "pagoSugerido" to 1339L, "pagoFecha" to "2026-11-13"), g2)
        assertEquals("Guardado en el cliente. Sin día de pago: los días de atraso no se pudieron calcular.",
            LecturaPax.textoGuardado(sinDia, g2, debe, viernes13, utc))
        // Al corriente: 0 días y «Sin deuda» hasta su próximo día de pago (el miércoles 18).
        val alCorriente = j(LecturaPax.REQUERIDO to 0L, LecturaPax.SUGERIDO to 242L, LecturaPax.ATRASO to 0L)
        val g3 = LecturaPax.aGuardar(cliente, alCorriente, viernes13, utc)!!
        assertEquals(0L, g3["diasAtraso"])
        assertEquals("18/11/2026", g3["sinDeudaHasta"])
        assertTrue(g3.containsKey("diasFecha") && g3["diasFecha"] == null)
        assertEquals("Guardado en el cliente. Sin deuda hasta el miércoles 18.", LecturaPax.textoGuardado(cliente, g3, alCorriente, viernes13, utc))
        // Ya marcado: la marca no se vuelve a escribir.
        assertNull(LecturaPax.aGuardar(cliente + g3, alCorriente, viernes13, utc))
        // Debe y estaba marcado: la marca se quita (la PAX dice que sí debe). Una marca ya vencida no se toca.
        val g4 = LecturaPax.aGuardar(cliente + ("sinDeudaHasta" to "18/11/2026"), debe, viernes13, utc)!!
        assertTrue(g4.containsKey("sinDeudaHasta") && g4["sinDeudaHasta"] == null)
        assertFalse(LecturaPax.aGuardar(cliente + ("sinDeudaHasta" to "1/11/2026"), debe, viernes13, utc)!!.containsKey("sinDeudaHasta"))
        // Con los interruptores apagados, como en la v506.
        assertFalse(LecturaPax.aGuardar(cliente, alCorriente, viernes13, utc, sinDeuda = false)!!.containsKey("sinDeudaHasta"))
        val sinCalculo = LecturaPax.aGuardar(cliente, debe, viernes13, utc, calcularDias = false)!!
        assertFalse(sinCalculo.containsKey("diasCalculados"))
        assertFalse(sinCalculo.containsKey("diasAtraso"))
    }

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

    // v534 · El mismo plan con el encabezado gris (foto de Angel del 3-dic): «Plan para diferir el atraso en
    // pagos» en lugar de «El mejor plan para …». Con él salía «plan sin nombre».
    private val planGris = listOf("Planes de pago") + pasos + listOf(
        "Plan para diferir el atraso en pagos", "Regularizacion Especial", "Más tiempo para pagar",
        "y con pagos semanales más pequeños", "Inicial", "$779", "Semanal", "$0", "Promoción", "$108",
        "Plazo", "0 semanas", "Total a pagar con el plan", "$779", "Formalizar plan", "Calcular otra oferta",
    )

    @Test fun leeElPlanDeEncabezadoGris() {
        val l = LecturaPax.leerTextos(planGris)!!
        assertEquals(LecturaPax.Pantalla.PLAN, l.pantalla)
        // No dice para quién es: sin «para», nunca el aviso de otro cliente.
        assertEquals(LecturaPax.Plan("Regularizacion Especial", 779L, 0L, 779L, "0 semanas", null), l.plan)
        assertEquals(listOf("Campaña · Regularizacion Especial", "Total $779 · Inicial $779 · 0 semanas"), LecturaPax.campana(l.plan!!, "YANETH BALDERAS"))
        assertNull(LecturaPax.nombreCoincide(l.plan!!.para, "YANETH BALDERAS"))
        // Su clave no pisa a un plan verde con el mismo nombre.
        val verde = LecturaPax.leerTextos(plan.map { if (it == "Regularizacion Legendaria") "Regularizacion Especial" else it })!!
        assertEquals("plan_regularizacion_especial", LecturaPax.clave(verde))
        assertEquals("plan_regularizacion_especial_diferir_el_atras", LecturaPax.clave(l))
        // Con cajas, igual que el verde: el nombre es el texto de debajo del encabezado.
        val conCajas = listOf(
            t("Planes de pago", 440, 335, 720, 380),
            t("Prepárate", 215, 480, 330, 512), t("En ruta", 385, 475, 470, 505), t("Localiza", 535, 470, 630, 500),
            t("Contacta", 685, 465, 795, 495), t("Cobra", 860, 460, 932, 492),
            t("Plan para diferir el atraso en pagos", 372, 490, 1000, 530), t("Regularizacion Especial", 370, 540, 912, 595),
            t("Más tiempo para pagar", 447, 670, 1050, 730),
            t("Inicial", 327, 850, 415, 885), t("$779", 318, 905, 420, 950),
            t("Semanal", 668, 862, 803, 897), t("$0", 709, 917, 760, 960),
            t("Promoción", 1025, 872, 1193, 907), t("$108", 1056, 927, 1158, 970),
            t("Plazo", 211, 1035, 305, 1070), t("0 semanas", 1077, 1058, 1265, 1095),
            t("Total a pagar con el plan", 205, 1157, 720, 1203), t("$779", 1175, 1185, 1265, 1225),
        )
        for (orden in listOf(conCajas, conCajas.reversed())) {
            assertEquals(LecturaPax.Plan("Regularizacion Especial", 779L, 0L, 779L, "0 semanas", null), LecturaPax.leer(orden)!!.plan)
        }
        // «Planes de pago» (el título) no es el encabezado del plan.
        assertNull(LecturaPax.leerTextos(planGris.filter { it != "Plan para diferir el atraso en pagos" })!!.plan!!.nombre)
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
        // v535 · Desde la v535 el Bluebird se actualiza solo: se le dice que toque «Actualizar».
        assertEquals("En el Bluebird está la v535 de Conv·AU: abre Convenios en el Bluebird y toca «Actualizar» en Hoy para que lea.",
            LecturaPax.otraVersion("v535"))
        assertTrue(LecturaPax.otraVersion("v534").endsWith("instálale el APK nuevo para que lea."))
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

    /** v515 · Los «Pagos atrasados» del banco, del texto que subió el Bluebird de «Explica el problema del atraso». */
    @Test fun losPagosAtrasadosDelBanco() {
        fun j(crudo: String) = LecturaPax.Juntada(1000L, emptyMap(), emptyList(), listOf(LecturaPax.Pantalla.ATRASO), 2000L, crudo)
        val texto = "— Explica el atraso —\n" + atraso.joinToString("\n")
        assertEquals(3L, LecturaPax.pagosDelBanco(j(texto)))
        assertEquals(4L, LecturaPax.pagosDelBanco(j(texto.replace("Pagos atrasados\n3", "Pagos atrasados\n4"))))
        // Sin esa pantalla, o si después de la etiqueta no viene el número: null (se calculan).
        assertNull(LecturaPax.pagosDelBanco(j("— Pago sugerido —\n" + sugeridoEnColumnas.joinToString("\n"))))
        assertNull(LecturaPax.pagosDelBanco(j(texto.replace("Pagos atrasados\n3", "Pagos atrasados\nSaldo atrasado"))))
        assertNull(LecturaPax.pagosDelBanco(j(texto.replace("Pagos atrasados\n3", "Pagos atrasados\n0"))))
        // Y llegan a lo que se guarda: 3 pagos, aunque la cuenta ($1,500 ÷ $368 = 4.1) diera 4.
        val utc = TimeZone.getTimeZone("UTC")
        val viernes13 = java.util.Calendar.getInstance(utc).apply { clear(); set(2026, 10, 13, 12, 0) }.timeInMillis
        val conBanco = LecturaPax.Juntada(1000L, mapOf(LecturaPax.REQUERIDO to 971L, LecturaPax.SUGERIDO to 1339L, LecturaPax.ATRASO to 1500L),
            emptyList(), listOf(LecturaPax.Pantalla.SUGERIDO, LecturaPax.Pantalla.ATRASO), 2000L, texto)
        assertEquals(16L, LecturaPax.aGuardar(mapOf("diaPago" to "Miércoles"), conBanco, viernes13, utc)!!["diasAtraso"])
    }

    /** v514 · El total de la campaña de un solo pago, a la caja de oferta (las fotos de Angel del 14-nov). */
    @Test fun laCampanaVaALaOferta() {
        fun j(planes: List<LecturaPax.Plan>, vararg p: LecturaPax.Pantalla) =
            LecturaPax.Juntada(1000L, emptyMap(), planes, p.toList().ifEmpty { listOf(LecturaPax.Pantalla.PLAN) }, 2000L, "")
        val unPago = LecturaPax.Plan("Regularizacion Legendaria", 339L, 0L, 339L, "0 semanas", "Ramon Alberto")
        assertEquals("339", LecturaPax.ofertaDeLaCampana(j(listOf(unPago)), "RAMON ALBERTO CRUZ PEÑA"))
        // Sin el total leído, el inicial (v549: el inicial primero, como la lista; sin él, el total);
        // sin plazo ni semanal leídos, cuenta como un solo pago.
        assertEquals("339", LecturaPax.ofertaDeLaCampana(j(listOf(unPago.copy(total = null))), "RAMON ALBERTO CRUZ PEÑA"))
        assertEquals("339", LecturaPax.ofertaDeLaCampana(j(listOf(unPago.copy(inicial = null))), "RAMON ALBERTO CRUZ PEÑA"))
        assertEquals("339", LecturaPax.ofertaDeLaCampana(j(listOf(unPago.copy(semanal = null, plazo = null))), "RAMON ALBERTO CRUZ PEÑA"))
        // Sin el nombre del cliente no se puede comprobar que el plan es suyo: no.
        assertNull(LecturaPax.ofertaDeLaCampana(j(listOf(unPago)), null))
        // Un plan sin nombre de cliente sí.
        assertEquals("339", LecturaPax.ofertaDeLaCampana(j(listOf(unPago.copy(para = null))), null))
        // Un plan en semanas no; si también viene el de un solo pago, ese.
        val enSemanas = LecturaPax.Plan("Regularizacion", 300L, 150L, 900L, "4 semanas", "Ramon Alberto")
        assertNull(LecturaPax.ofertaDeLaCampana(j(listOf(enSemanas)), "RAMON ALBERTO CRUZ PEÑA"))
        assertNull(LecturaPax.ofertaDeLaCampana(j(listOf(enSemanas.copy(semanal = 0L))), "RAMON ALBERTO CRUZ PEÑA"))
        assertEquals("339", LecturaPax.ofertaDeLaCampana(j(listOf(enSemanas, unPago)), "RAMON ALBERTO CRUZ PEÑA"))
        // El plan de otro cliente no.
        assertNull(LecturaPax.ofertaDeLaCampana(j(listOf(unPago.copy(para = "Maria Elena"))), "RAMON ALBERTO CRUZ PEÑA"))
        // Sin cifras, no.
        assertNull(LecturaPax.ofertaDeLaCampana(j(listOf(unPago.copy(inicial = null, total = null))), "RAMON ALBERTO CRUZ PEÑA"))
        // «Sin planes de pago» la quita; sin planes leídos y sin ese aviso, nada.
        assertEquals("", LecturaPax.ofertaDeLaCampana(j(emptyList(), LecturaPax.Pantalla.SIN_PLANES), null))
        assertNull(LecturaPax.ofertaDeLaCampana(j(emptyList(), LecturaPax.Pantalla.SUGERIDO), null))
    }

    // ── v549 · La caja de la oferta solo toma una regularización (PLAN-MOTOR.md §10, paso 0) ──
    // Los nombres de los planes, como los escribe la PAX (sin acentos; sin internet, con acento y
    // «Offline»); el cliente y las cifras, inventados.

    private val ramon = "RAMON ALBERTO CRUZ PEÑA"

    private fun lectura(planes: List<LecturaPax.Plan>, vararg p: LecturaPax.Pantalla) =
        LecturaPax.Juntada(1000L, emptyMap(), planes, p.toList().ifEmpty { listOf(LecturaPax.Pantalla.PLAN) }, 2000L, "")

    /** Un plan de la primera página: un solo pago, «Inicial» igual al total. */
    private fun unPago(nombre: String?, monto: Long, para: String? = "Ramon Alberto") =
        LecturaPax.Plan(nombre, monto, 0L, monto, "0 semanas", para)

    private val regEnSemanas = LecturaPax.Plan("Regularizacion Especial", 300L, 250L, 3300L, "12 semanas", "Ramon Alberto")

    @Test fun conSoloLaLiquidacionLaCajaNoSeToca() {
        val liq = unPago("Liquidacion Especial", 4100L)
        assertNull(LecturaPax.ofertaDeLaCampana(lectura(listOf(liq)), ramon))
        assertNull(LecturaPax.ofertaDeLaCampana(lectura(listOf(unPago("Liquidacion Legendaria", 5200L))), ramon))
        assertNull(LecturaPax.ofertaDeLaCampana(lectura(listOf(unPago("Liquidacion Inmediata", 3900L))), ramon))
        // Con la regularización en semanas (la segunda página), tampoco: la liquidación no la sustituye.
        assertNull(LecturaPax.ofertaDeLaCampana(lectura(listOf(regEnSemanas, liq)), ramon))
        // Un plan de un solo pago sin nombre o con otro nombre: no se sabe que sea regularización.
        assertNull(LecturaPax.ofertaDeLaCampana(lectura(listOf(unPago(null, 850L))), ramon))
        assertNull(LecturaPax.ofertaDeLaCampana(lectura(listOf(unPago("Plan Diferido", 850L))), ramon))
        // El camino de antes sí la tomaba: es el camino de Gala.OFERTA_SOLO_REGULARIZACION en false.
        assertEquals("4100", LecturaPax.ofertaDelPrimerPlan(lectura(listOf(liq)), ramon))
        assertEquals("850", LecturaPax.ofertaDelPrimerPlan(lectura(listOf(unPago(null, 850L))), ramon))
    }

    @Test fun laLiquidacionLeidaAntesQueLaRegularizacion() {
        val liq = unPago("Liquidacion Especial", 4100L)
        val reg = unPago("Regularizacion Especial", 850L)
        assertEquals("850", LecturaPax.ofertaDeLaCampana(lectura(listOf(liq, reg)), ramon))
        assertEquals("850", LecturaPax.ofertaDeLaCampana(lectura(listOf(reg, liq)), ramon))
        // «Legendaria» e «inmediata» también son regularización (4-dic).
        assertEquals("700", LecturaPax.ofertaDeLaCampana(
            lectura(listOf(unPago("Liquidacion Legendaria", 5200L), unPago("Regularizacion Legendaria", 700L))), ramon))
        assertEquals("990", LecturaPax.ofertaDeLaCampana(
            lectura(listOf(unPago("Liquidacion Inmediata", 3900L), unPago("Regularizacion inmediata", 990L))), ramon))
        // La de un solo pago, aunque la de semanas se haya leído antes.
        assertEquals("850", LecturaPax.ofertaDeLaCampana(lectura(listOf(liq, regEnSemanas, reg)), ramon))
        // La regularización de otro cliente no cuenta: la liquidación tampoco entra en su lugar.
        assertNull(LecturaPax.ofertaDeLaCampana(lectura(listOf(liq, reg.copy(para = "Maria Elena"))), ramon))
        // El camino de antes tomaba la primera que se leyó.
        assertEquals("4100", LecturaPax.ofertaDelPrimerPlan(lectura(listOf(liq, reg)), ramon))
    }

    @Test fun losNombresSinInternet() {
        // 4-dic, sin conexión: la PAX escribe los nombres con acento y «Offline».
        val reg = unPago("Regularización Especial Offline", 850L)
        val liq = unPago("Liquidación Especial Offline", 4100L)
        assertEquals("850", LecturaPax.ofertaDeLaCampana(lectura(listOf(reg)), ramon))
        assertEquals("850", LecturaPax.ofertaDeLaCampana(lectura(listOf(liq, reg)), ramon))
        assertNull(LecturaPax.ofertaDeLaCampana(lectura(listOf(liq)), ramon))
        // Con el acento separado de la letra, en mayúsculas o con espacios de más, igual.
        assertEquals("850", LecturaPax.ofertaDeLaCampana(lectura(listOf(reg.copy(nombre = "Regularización Especial Offline"))), ramon))
        assertEquals("850", LecturaPax.ofertaDeLaCampana(lectura(listOf(reg.copy(nombre = "  REGULARIZACIÓN  ESPECIAL OFFLINE"))), ramon))
    }

    @Test fun laLiquidacionQueQuedoDeAntesSeQuita() {
        val liq = unPago("Liquidacion Especial", 4100L)
        val reg = unPago("Regularizacion Especial", 850L)
        // La caja tiene justo la liquidación que se acaba de leer: quedó de antes, se quita.
        assertTrue(LecturaPax.ofertaAQuitar(lectura(listOf(liq)), ramon, "4100"))
        assertTrue(LecturaPax.ofertaAQuitar(lectura(listOf(unPago("Liquidación Especial Offline", 4100L))), ramon, "4100"))
        assertTrue(LecturaPax.ofertaAQuitar(lectura(listOf(regEnSemanas, liq)), ramon, "4100"))
        // Una regularización recordada de otra lectura se queda.
        assertFalse(LecturaPax.ofertaAQuitar(lectura(listOf(liq)), ramon, "850"))
        // Sin oferta recordada, nada que quitar.
        assertFalse(LecturaPax.ofertaAQuitar(lectura(listOf(liq)), ramon, null))
        assertFalse(LecturaPax.ofertaAQuitar(lectura(listOf(liq)), ramon, ""))
        // Con la regularización leída, la caja se llena con ella: no hay nada que quitar.
        assertFalse(LecturaPax.ofertaAQuitar(lectura(listOf(liq, reg)), ramon, "4100"))
        // La liquidación de otro cliente no dice nada de la suya.
        assertFalse(LecturaPax.ofertaAQuitar(lectura(listOf(liq.copy(para = "Maria Elena"))), ramon, "4100"))
        // Sin planes leídos, tampoco; «sin planes de pago» ya la quita ofertaDeLaCampana ("").
        assertFalse(LecturaPax.ofertaAQuitar(lectura(emptyList(), LecturaPax.Pantalla.SUGERIDO), ramon, "4100"))
        assertFalse(LecturaPax.ofertaAQuitar(lectura(emptyList(), LecturaPax.Pantalla.SIN_PLANES), ramon, "4100"))
    }

    /** Lo mismo que lee el Bluebird, por los dos caminos: la caja dice lo que la lista llama regularización. */
    @Test fun laCajaYLaListaDicenLoMismo() {
        val hoy = "2026-12-05"
        val cli = ClientesGala.Cli("k1", ramon, "01-01-08624-0012345", "8341234567", "centro", "Centro", "vencido", false)
        val noEsRegularizacion = setOf(CampanasZona.TEXTO_SOLO_LIQUIDACION, CampanasZona.TEXTO_EN_SEMANAS, CampanasZona.TEXTO_SIN_REGULARIZACION)
        val casos = listOf(
            listOf(unPago("Regularizacion Especial", 850L), unPago("Liquidacion Especial", 4100L)),
            listOf(unPago("Liquidacion Especial", 4100L), unPago("Regularizacion Especial", 850L)),
            listOf(unPago("Liquidacion Especial", 4100L)),
            listOf(unPago("Liquidación Especial Offline", 4100L), unPago("Regularización Especial Offline", 850L)),
            listOf(regEnSemanas, unPago("Liquidacion Especial", 4100L)),
            listOf(regEnSemanas),
            listOf(unPago("Plan Diferido", 1000L)),
            listOf(unPago("Regularizacion Legendaria", 700L).copy(total = null)),
            // Si el inicial y el total no cuadraran, las dos dicen el inicial (lo que el cliente paga).
            listOf(LecturaPax.Plan("Regularizacion Especial", 850L, 0L, 900L, "0 semanas", "Ramon Alberto")),
        )
        for (planes in casos) {
            val j = lectura(planes)
            val fila = CampanasZona.fila(cli, mapOf(LecturaPax.CAMPANA_PAX to LecturaPax.campanaPax(j, ramon, hoy)), hoy)
            val esperada = if (fila.detalle in noEsRegularizacion) null else fila.monto
            assertEquals(planes.toString(), esperada, OfertaRapida.monto(LecturaPax.ofertaDeLaCampana(j, ramon)))
        }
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

    /** v536 · Lo demás que leyó el Bluebird (las otras cifras y la campaña) también se guarda en el cliente. */
    @Test fun loDemasTambienSeGuarda() {
        val utc = TimeZone.getTimeZone("UTC")
        val ahora = java.util.Calendar.getInstance(utc).apply { clear(); set(2026, 11, 4, 12, 0) }.timeInMillis
        val hoy = "2026-12-04"
        val nombre = "PEREZ LOPEZ MARIA ELENA"
        val p = LecturaPax.leerTextos(plan)!!.plan!!
        val todo = LecturaPax.Juntada(
            1000L,
            mapOf("requerido" to 971L, "sugerido" to 1339L, "atraso" to 948L, "moratorios" to 23L, "liquidar" to 12461L, "semanal" to 368L),
            listOf(p), listOf(LecturaPax.Pantalla.SUGERIDO, LecturaPax.Pantalla.ATRASO, LecturaPax.Pantalla.PLAN), 2000L, "",
        )
        fun guardar(c: Map<String, Any?>, j: LecturaPax.Juntada, extras: Boolean = true, quien: String? = nombre) =
            LecturaPax.aGuardar(c, j, ahora, utc, calcularDias = false, sinDeuda = false, extras = extras, nombreCliente = quien)
        val g = guardar(emptyMap(), todo)!!
        assertEquals(
            mapOf("f" to hoy, "r" to 971L, "atraso" to 948L, "moratorios" to 23L, "liquidar" to 12461L, "semanal" to 368L),
            g[LecturaPax.CIFRAS_PAX],
        )
        // La campaña sin la promoción ni el nombre que dice el plan.
        assertEquals(
            mapOf("f" to hoy, "planes" to listOf(mapOf("n" to "Regularizacion Legendaria", "t" to 1033L, "i" to 1033L, "s" to 0L, "p" to "0 semanas"))),
            g[LecturaPax.CAMPANA_PAX],
        )
        assertFalse(g.toString(), g.toString().contains("338") || g.toString().contains("Maria Elena"))
        // Ya guardado, como lo devuelve Firebase (HashMap, Double, otro orden): nada que escribir.
        val comoFirebase = HashMap<String, Any?>(g).apply {
            put(LecturaPax.CIFRAS_PAX, hashMapOf("semanal" to 368.0, "liquidar" to 12461L, "moratorios" to 23L, "atraso" to 948.0, "r" to 971L, "f" to hoy))
            put(LecturaPax.CAMPANA_PAX, hashMapOf("planes" to arrayListOf(hashMapOf("p" to "0 semanas", "s" to 0L, "i" to 1033.0, "t" to 1033L, "n" to "Regularizacion Legendaria")), "f" to hoy))
        }
        assertNull(guardar(comoFirebase, todo))
        // También si Firebase da la lista como mapa con claves 0, 1…
        val comoMapa = HashMap(comoFirebase).apply {
            put(LecturaPax.CAMPANA_PAX, mapOf("f" to hoy, "planes" to mapOf("0" to mapOf("n" to "Regularizacion Legendaria", "t" to 1033L, "i" to 1033L, "s" to 0L, "p" to "0 semanas"))))
        }
        assertNull(guardar(comoMapa, todo))
        // El mismo día, la misma campaña y sin cifras: nada. Otro día, la misma campaña: cambia su fecha.
        assertNull(guardar(comoFirebase, todo.copy(cifras = emptyMap())))
        val otroDia = LecturaPax.aGuardar(comoFirebase, todo, ahora + 86_400_000L, utc, false, false, true, nombre)!!
        assertEquals("2026-12-05", (otroDia[LecturaPax.CAMPANA_PAX] as Map<*, *>)["f"])
        // Sin el interruptor: como antes, ni cifrasPax ni campanaPax.
        val sinExtras = guardar(emptyMap(), todo, extras = false)!!
        assertFalse(sinExtras.containsKey(LecturaPax.CIFRAS_PAX) || sinExtras.containsKey(LecturaPax.CAMPANA_PAX))
        // El plan de otro cliente no se guarda.
        assertFalse(guardar(emptyMap(), todo, quien = "JUAN PEREZ")!!.containsKey(LecturaPax.CAMPANA_PAX))
        // «Sin planes de pago»: sin campaña, con su fecha.
        val sinPlanes = todo.copy(planes = emptyList(), pantallas = listOf(LecturaPax.Pantalla.SUGERIDO, LecturaPax.Pantalla.SIN_PLANES))
        assertEquals(mapOf("f" to hoy, "sin" to true), guardar(emptyMap(), sinPlanes)!![LecturaPax.CAMPANA_PAX])
        // Sin nada de campaña leído, la guardada se queda como estaba.
        val soloCifras = todo.copy(planes = emptyList(), pantallas = listOf(LecturaPax.Pantalla.SUGERIDO))
        assertFalse(guardar(mapOf(LecturaPax.CAMPANA_PAX to mapOf("f" to "2026-12-01", "sin" to true)), soloCifras)!!.containsKey(LecturaPax.CAMPANA_PAX))
        // Solo la campaña (sin el sugerido): se guarda sola y el estado lo dice.
        val soloPlan = LecturaPax.Juntada(1000L, emptyMap(), listOf(p), listOf(LecturaPax.Pantalla.PLAN), 2000L, "")
        assertEquals(setOf(LecturaPax.CAMPANA_PAX), guardar(emptyMap(), soloPlan)!!.keys)
        assertEquals(LecturaPax.CAMPANA_SIN_CIFRAS, LecturaPax.estadoGuardado(emptyMap(), null, soloPlan, ahora, utc, true, nombre))
        assertEquals(LecturaPax.FALTA_SUGERIDO, LecturaPax.estadoGuardado(emptyMap(), null, soloPlan, ahora, utc, false, nombre))
        assertEquals(LecturaPax.FALTA_SUGERIDO, LecturaPax.estadoGuardado(emptyMap(), null, soloPlan, ahora, utc, true, "JUAN PEREZ"))
        assertTrue(LecturaPax.estadoGuardado(emptyMap(), g, todo, ahora, utc, true, nombre).startsWith(LecturaPax.GUARDADO))
        // Sin ninguna de las demás cifras: la cifrasPax de antes se borra (sería de otra lectura).
        val sinDemas = todo.copy(cifras = mapOf("requerido" to 971L, "sugerido" to 1339L))
        val borra = guardar(mapOf(LecturaPax.CIFRAS_PAX to mapOf("f" to "2026-12-01", "r" to 900L, "atraso" to 1L)), sinDemas)!!
        assertTrue(borra.containsKey(LecturaPax.CIFRAS_PAX))
        assertNull(borra[LecturaPax.CIFRAS_PAX])
        assertFalse(guardar(emptyMap(), sinDemas)!!.containsKey(LecturaPax.CIFRAS_PAX))
        // Lo guardado se vuelve a leer como planes (sin «para»).
        assertEquals(listOf(LecturaPax.Plan("Regularizacion Legendaria", 1033L, 0L, 1033L, "0 semanas", null)), LecturaPax.planesGuardados(g[LecturaPax.CAMPANA_PAX]))
        assertEquals(listOf(LecturaPax.Plan("Regularizacion Legendaria", 1033L, 0L, 1033L, "0 semanas", null)), LecturaPax.planesGuardados(comoMapa[LecturaPax.CAMPANA_PAX]))
        assertTrue(LecturaPax.planesGuardados(mapOf("f" to hoy, "sin" to true)).isEmpty())
        assertTrue(LecturaPax.sinCampanaGuardada(mapOf("f" to hoy, "sin" to true)))
        assertFalse(LecturaPax.sinCampanaGuardada(g[LecturaPax.CAMPANA_PAX]))
        assertTrue(LecturaPax.planesGuardados("basura").isEmpty())
        assertTrue(LecturaPax.CAMPANA_SIN_CIFRAS.isNotBlank())
        // Ninguno de los dos viaja al servidor de mensajes.
        assertTrue(LecturaPax.CIFRAS_PAX in FichaConsulta.SOLO_EN_EL_TELEFONO && LecturaPax.CAMPANA_PAX in FichaConsulta.SOLO_EN_EL_TELEFONO)
    }

    /** v536 · Sin la ficha a la vista: los primeros minutos de la sesión y hasta que las cifras ya no cuadran. */
    @Test fun enFondoSoloLoDeEseCliente() {
        val l = LecturaPax.leerTextos(plan)!!
        val pantallas = linkedMapOf<String, Any?>(
            "sugerido" to guardada("sugerido", 1500L, "sugerido" to 1339L, "requerido" to 971L, "atraso" to 948L, "moratorios" to 23L, "liquidar" to 12461L),
            "atraso" to guardada("atraso", 1800L, "atraso" to 948L, "moratorios" to 23L, "semanal" to 368L, "sugerido" to 1339L),
            LecturaPax.clave(l) to LecturaPax.aMapa(l) + ("ms" to 2000L),
            // De antes de empezar: del cliente anterior.
            "requerido" to guardada("requerido", 900L, "requerido" to 999L),
        )
        val valor = mapOf("sesion" to mapOf("c" to "k1", "ms" to 1000L), "pantallas" to pantallas)
        val j = LecturaPax.juntarEnFondo(valor, "k1")!!
        assertEquals(
            mapOf("sugerido" to 1339L, "requerido" to 971L, "atraso" to 948L, "moratorios" to 23L, "liquidar" to 12461L, "semanal" to 368L),
            j.cifras,
        )
        assertEquals(listOf(LecturaPax.Pantalla.SUGERIDO, LecturaPax.Pantalla.ATRASO, LecturaPax.Pantalla.PLAN), j.pantallas)
        assertEquals(2000L, j.ultimoMs)
        assertTrue(j.crudo, j.crudo.contains("— Explica el atraso —\ntexto de atraso"))
        // Sin el «ahora»: no vence (el celular se puede enterar tarde, al despertar).
        assertEquals(j, LecturaPax.juntarEnFondo(valor, "k1"))
        // Otro cliente que el gestor abrió en el Bluebird sin tocar «Mandar a la PAX»: su «Pago para
        // liquidar» no cuadra; esa pantalla y las que siguen no cuentan, aunque sean del plan.
        val otro = valor + ("pantallas" to (pantallas + mapOf(
            "requerido" to guardada("requerido", 2500L, "requerido" to 500L, "atraso" to 500L, "moratorios" to 0L, "liquidar" to 9000L),
            "plan_otro" to mapOf("p" to "plan", "ms" to 2600L, "c" to emptyMap<String, Long>(), "pn" to "Otro plan", "pt" to 400L, "t" to ""),
        )))
        val cortada = LecturaPax.juntarEnFondo(otro, "k1")!!
        assertEquals(971L, cortada.cifras["requerido"])
        assertEquals(12461L, cortada.cifras["liquidar"])
        assertEquals(listOf(l.plan), cortada.planes)
        assertEquals(2000L, cortada.ultimoMs)
        // Con la ficha a la vista, como siempre: la más nueva gana.
        assertEquals(500L, LecturaPax.juntar(otro, "k1", 5000L)!!.cifras["requerido"])
        // Lo que llega después de FONDO_MS no cuenta (con la ficha a la vista, sí, hasta SESION_MS).
        val tarde = mapOf("sesion" to mapOf("c" to "k1", "ms" to 1000L),
            "pantallas" to mapOf("sugerido" to guardada("sugerido", 1000L + LecturaPax.FONDO_MS + 1, "sugerido" to 1339L, "requerido" to 971L)))
        assertNull(LecturaPax.juntarEnFondo(tarde, "k1"))
        assertEquals(1339L, LecturaPax.juntar(tarde, "k1", 1000L + LecturaPax.FONDO_MS + 2)!!.cifras["sugerido"])
        // La primera pantalla, aunque solo traiga una cifra, empieza la cuenta.
        val soloUna = mapOf("sesion" to mapOf("c" to "k1", "ms" to 1000L), "pantallas" to mapOf(
            "requerido" to guardada("requerido", 1100L, "requerido" to 971L),
            "sugerido" to guardada("sugerido", 1200L, "sugerido" to 1339L, "requerido" to 980L),
        ))
        assertEquals(mapOf("requerido" to 971L), LecturaPax.juntarEnFondo(soloUna, "k1")!!.cifras)
        // Otro cliente en la sesión, sin pantallas a tiempo o sin sesión: nada.
        assertNull(LecturaPax.juntarEnFondo(valor, "k2"))
        assertNull(LecturaPax.juntarEnFondo(mapOf("sesion" to mapOf("c" to "k1", "ms" to 5000L), "pantallas" to pantallas), "k1"))
        assertNull(LecturaPax.juntarEnFondo(mapOf("pantallas" to pantallas), "k1"))
        assertNull(LecturaPax.juntarEnFondo(null, "k1"))

        // Qué ya se guardó: otra sesión o una pantalla más nueva, sí; la misma, no (lo que cambió el gestor a mano se queda).
        val m = LecturaPax.marca(j)!!
        assertEquals(LecturaPax.MarcaGuardado(1000L, 2000L), m)
        assertTrue(LecturaPax.hayQueGuardar(null, j))
        assertFalse(LecturaPax.hayQueGuardar(m, j))
        assertFalse(LecturaPax.hayQueGuardar(LecturaPax.MarcaGuardado(1000L, 2600L), j))
        assertTrue(LecturaPax.hayQueGuardar(LecturaPax.MarcaGuardado(1000L, 1800L), j))
        assertTrue(LecturaPax.hayQueGuardar(LecturaPax.MarcaGuardado(500L, 2000L), j))
        val sinPantallas = j.copy(pantallas = emptyList(), ultimoMs = null)
        assertFalse(LecturaPax.hayQueGuardar(null, sinPantallas))
        assertNull(LecturaPax.marca(sinPantallas))
    }

    /**
     * v542 · «Pago de otra cantidad» con «Planes de pago 0 disponibles» es «sin campaña» (Gala.LISTA_CAMPANAS).
     * Los textos, en el orden de la grabación del 4-dic (#tvMainTitle, #tvInstrucciones, … #tvSiguienteOpcion,
     * #tvFinalizarCredito); las cifras son inventadas.
     */
    @Test fun ceroPlanesEsSinCampana() {
        fun otraCantidad(planes: String) = listOf(
            "Pago de otra cantidad", "Informa que la cantidad debe ser igual o mayor $1,000.", "Ingresa una cantidad",
            "Cantidad recomendada: mayor a $1,000", "Ingresa una cantidad", "Cantidad recomendada $1,000", "Cobrar",
            planes, "Pago para liquidar Cobra $8,400",
        )
        val cero = otraCantidad("Planes de pago 0 disponibles")
        val dos = otraCantidad("Planes de pago 2 disponibles")
        assertEquals(0, LecturaPax.planesDisponibles(cero))
        assertEquals(2, LecturaPax.planesDisponibles(dos))
        // Partido en dos textos, y con otro número.
        assertEquals(1, LecturaPax.planesDisponibles(listOf("Pago de otra cantidad", "Planes de pago", "1 disponibles")))
        // Solo en esa pantalla: «Ir a Pago de otra cantidad» de Pago requerido no es su título.
        assertNull(LecturaPax.planesDisponibles(realRequerido + "Planes de pago 0 disponibles"))
        assertNull(LecturaPax.planesDisponibles(listOf("Pago de otra cantidad", "Cobrar")))

        // Con el interruptor apagado, como en la v541: no se lee (sigue subiendo como «no reconocida»).
        assertNull(LecturaPax.leerTextos(cero))
        assertTrue(LecturaPax.pareceDelBanco(cero))
        // Con él, es la pantalla SIN_PLANES, sin cifras ni plan: ni «Cantidad recomendada» ni «Pago para liquidar».
        val sp = LecturaPax.leerTextos(cero, otraCantidad = true)!!
        assertEquals(LecturaPax.Pantalla.SIN_PLANES, sp.pantalla)
        assertTrue(sp.cifras.isEmpty())
        assertNull(sp.plan)
        assertEquals("sinplanes", LecturaPax.clave(sp))
        assertTrue(LecturaPax.esDelBanco(cero, otraCantidad = true))
        assertFalse(LecturaPax.esDelBanco(cero))
        // Con planes, esa pantalla no se lee.
        assertNull(LecturaPax.leerTextos(dos, otraCantidad = true))
        assertFalse(LecturaPax.esDelBanco(dos, otraCantidad = true))
        // Lo de siempre no cambia con el interruptor.
        assertEquals(LecturaPax.Pantalla.REQUERIDO, LecturaPax.leerTextos(realRequerido, otraCantidad = true)!!.pantalla)
        assertEquals(LecturaPax.Pantalla.SIN_PLANES, LecturaPax.leerTextos(realSinPlanes, otraCantidad = true)!!.pantalla)

        // Y se guarda como «sin campaña», igual que el aviso del banco.
        val valor = mapOf(
            "sesion" to mapOf("c" to "k1", "ms" to 1000L),
            "pantallas" to mapOf(
                "sugerido" to LecturaPax.aMapa(LecturaPax.leerTextos(realSugerido)!!) + ("ms" to 1500L),
                "sinplanes" to LecturaPax.aMapa(sp) + ("ms" to 1700L),
            ),
        )
        val j = LecturaPax.juntarEnFondo(valor, "k1")!!
        assertEquals(mapOf("f" to "2026-12-04", "sin" to true), LecturaPax.campanaPax(j, null, "2026-12-04"))
        assertEquals("", LecturaPax.ofertaDeLaCampana(j, null))
    }
}
