package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.fail
import org.junit.Test

/**
 * EscaneoAltaTest — la lectura de la foto del alta, igual que JS (v419).
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-escaneo-alta.mjs --junit-kotlin \
 *         > native-plugins/nucleo/test/mx/controla/convau/EscaneoAltaTest.kt
 *
 * Los esperados salen de EJECUTAR _analizarImagenAlta de www/ia-mensajes.js.
 */
class EscaneoAltaTest {

    private val hoy = "29/9/2026"

    @Test
    fun caso1() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to "",
            "telefono" to 8341234567L,
            "diaPago" to 3L,
            "fechaInicio" to " 2026-06-27 ",
            "pagoInicial" to 750L,
            "numeroPagos" to "1.234.567",
            "cuotaSemanal" to ".5",
            "srcPagoRequerido" to "",
            "srcPagoLiquidar" to listOf<Any?>(5000L),
            "srcImporteAtraso" to null,
            "srcMoratorio" to "\$5,000.00"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "",
            "nombre" to null,
            "telefono" to "8341234567",
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to null,
            "pagoInicial" to "750",
            "numeroPagos" to "1",
            "cuotaSemanal" to "1",
            "fechaInicio" to "2026-06-27",
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Pago para liquidar: \$5,000\u000A\u00B7 Moratorio: \$5,000"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso2() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to 1234567L,
            "nombre" to null,
            "telefono" to "52 834 123 4567",
            "tipo" to 1L,
            "diaPago" to "MI\u00C9RCOLES",
            "deudaTotal" to 1234.5,
            "pagoInicial" to mapOf<String, Any?>(
                "a" to 1L
            ),
            "numeroPagos" to "750",
            "srcPagoSugerido" to "1.234.567",
            "srcRecibosAtrasados" to "3.000,75",
            "srcPlanPago" to "SIN PLAN"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "1234567",
            "nombre" to null,
            "telefono" to "8341234567",
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to "Mi\u00E9rcoles",
            "deudaTotal" to "1235",
            "pagoInicial" to null,
            "numeroPagos" to "750",
            "cuotaSemanal" to null,
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Segmento/plan: SIN PLAN\u000A\u00B7 Recibos atrasados: 3001\u000A\u00B7 Pago sugerido: \$1"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso3() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
            "nombre" to "",
            "telefono" to "",
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to "SIN PLAN",
            "diaPago" to "MI\u00C9RCOLES",
            "pagoInicial" to 750L,
            "numeroPagos" to 20L,
            "cuotaSemanal" to 250L,
            "deudaTotal" to "7,500",
            "srcPagoSugerido" to mapOf<String, Any?>(
                "a" to 1L
            ),
            "srcImporteAtraso" to -300L,
            "srcPeriodoAtraso" to 1234.5,
            "srcRecibosAtrasados" to "1.2.3"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
            "nombre" to "",
            "telefono" to "",
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to null,
            "diaPago" to "Mi\u00E9rcoles",
            "deudaTotal" to "7500",
            "pagoInicial" to "750",
            "numeroPagos" to "20",
            "cuotaSemanal" to "250",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Recibos atrasados: 1\u000A\u00B7 Importe en atraso: \$300\u000A\u00B7 Periodos de atraso: 1235"
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 20 pagos \u00D7 \$250 = \$5,000, pero la deuda le\u00EDda es \$7,500. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso4() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to "Convenio",
            "numeroPagos" to ".5",
            "cuotaSemanal" to "sin dato",
            "srcMoratorio" to "1,234,56",
            "srcPeriodoAtraso" to "12,345.678",
            "srcProximoRecibo" to ""
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to null,
            "telefono" to null,
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to null,
            "pagoInicial" to null,
            "numeroPagos" to "1",
            "cuotaSemanal" to null,
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Moratorio: \$1\u000A\u00B7 Periodos de atraso: 12346"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso5() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to "",
            "nombre" to "nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn",
            "domicilio" to "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
            "tipo" to null,
            "diaPago" to "S\u00E1bado",
            "deudaTotal" to mapOf<String, Any?>(
                "a" to 1L
            ),
            "pagoInicial" to "5,000,000",
            "numeroPagos" to -300L,
            "cuotaSemanal" to ".5",
            "srcPagoRequerido" to "sin dato",
            "srcPagoLiquidar" to "",
            "srcSaldoActual" to listOf<Any?>(5000L)
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "",
            "nombre" to "nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn",
            "telefono" to null,
            "domicilio" to "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
            "tipo" to null,
            "diaPago" to "S\u00E1bado",
            "deudaTotal" to null,
            "pagoInicial" to "5000000",
            "numeroPagos" to "300",
            "cuotaSemanal" to "1",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Saldo actual (lo que resta hoy): \$5,000"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso6() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to "Kenia Judith Ruvalcaba",
            "telefono" to "834 123 4567",
            "diaPago" to "Lunes",
            "pagoInicial" to "5000,50",
            "numeroPagos" to "12.500",
            "cuotaSemanal" to "sin dato",
            "srcPagoRequerido" to mapOf<String, Any?>(
                "a" to 1L
            ),
            "srcPagoSugerido" to "1.2.3",
            "srcPagoLiquidar" to "1,234,56",
            "srcImporteAtraso" to "12,5",
            "srcPeriodoAtraso" to "1.234.567",
            "srcRecibosAtrasados" to "12,345.678",
            "srcProximoRecibo" to null
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to "Kenia Judith Ruvalcaba",
            "telefono" to "8341234567",
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to "Lunes",
            "deudaTotal" to null,
            "pagoInicial" to "5001",
            "numeroPagos" to "12500",
            "cuotaSemanal" to null,
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Recibos atrasados: 12346\u000A\u00B7 Pago sugerido: \$1\u000A\u00B7 Pago para liquidar: \$1\u000A\u00B7 Importe en atraso: \$13\u000A\u00B7 Periodos de atraso: 1"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso7() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to " 12345 ",
            "nombre" to "",
            "telefono" to null,
            "tipo" to "convenio",
            "diaPago" to "",
            "deudaTotal" to "1.234.567",
            "cuotaSemanal" to "12,345.678",
            "srcSaldoTotal" to "1,234,56",
            "srcPeriodoAtraso" to "\$ 1 250"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "12345",
            "nombre" to "",
            "telefono" to null,
            "domicilio" to null,
            "tipo" to "convenio",
            "diaPago" to null,
            "deudaTotal" to "1",
            "pagoInicial" to null,
            "numeroPagos" to null,
            "cuotaSemanal" to "12346",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Saldo total: \$1\u000A\u00B7 Periodos de atraso: 1250"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso8() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to null,
            "telefono" to null,
            "domicilio" to null,
            "deudaTotal" to 3000L,
            "numeroPagos" to "24",
            "cuotaSemanal" to 500L,
            "srcPagoRequerido" to "0",
            "srcPagoSugerido" to "750",
            "srcPagoLiquidar" to 1234.5
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to null,
            "telefono" to null,
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to "3000",
            "pagoInicial" to null,
            "numeroPagos" to "24",
            "cuotaSemanal" to "500",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Pago requerido: \$0\u000A\u00B7 Pago sugerido: \$750\u000A\u00B7 Pago para liquidar: \$1,235"
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 24 pagos \u00D7 \$500 = \$12,000, pero la deuda le\u00EDda es \$3,000. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso9() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to "",
            "nombre" to " RUVALCABA HERNANDEZ KENIA ",
            "telefono" to "(834)123-4567",
            "domicilio" to "  ",
            "tipo" to 1L,
            "diaPago" to "domingo ",
            "numeroPagos" to "3.000,75",
            "cuotaSemanal" to "12.500",
            "srcPagoSugerido" to "5000,50",
            "srcRecibosAtrasados" to "5000,50"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "",
            "nombre" to "RUVALCABA HERNANDEZ KENIA",
            "telefono" to "8341234567",
            "domicilio" to "",
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to null,
            "pagoInicial" to null,
            "numeroPagos" to "3001",
            "cuotaSemanal" to "12500",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Recibos atrasados: 5001\u000A\u00B7 Pago sugerido: \$5,001"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso10() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to " 12345 ",
            "nombre" to "Kenia Judith Ruvalcaba",
            "tipo" to "Convenio",
            "diaPago" to "",
            "deudaTotal" to "7,500",
            "pagoInicial" to "\$ 1 250",
            "numeroPagos" to "24",
            "cuotaSemanal" to 500L,
            "srcRecibosAtrasados" to "5,000,000"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "12345",
            "nombre" to "Kenia Judith Ruvalcaba",
            "telefono" to null,
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to "7500",
            "pagoInicial" to "1250",
            "numeroPagos" to "24",
            "cuotaSemanal" to "500",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Recibos atrasados: 5000000"
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 24 pagos \u00D7 \$500 = \$12,000, pero la deuda le\u00EDda es \$7,500. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso11() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to "0101-08757-5796-62",
            "nombre" to " RUVALCABA HERNANDEZ KENIA ",
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "diaPago" to "miercoles",
            "deudaTotal" to "\$5,000.00",
            "pagoInicial" to "12,5",
            "cuotaSemanal" to "sin dato",
            "srcPagoRequerido" to -300L,
            "srcPagoLiquidar" to "\$ 1 250",
            "srcMoratorio" to "12,345.678"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "0101-08757-5796-62",
            "nombre" to "RUVALCABA HERNANDEZ KENIA",
            "telefono" to null,
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to null,
            "diaPago" to "Mi\u00E9rcoles",
            "deudaTotal" to "5000",
            "pagoInicial" to "13",
            "numeroPagos" to null,
            "cuotaSemanal" to null,
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Pago requerido: \$300\u000A\u00B7 Pago para liquidar: \$1,250\u000A\u00B7 Moratorio: \$12,346"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso12() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to "",
            "telefono" to 8341234567L,
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to "ruta",
            "deudaTotal" to "1.234.567",
            "pagoInicial" to -300L,
            "numeroPagos" to "12,345.678",
            "cuotaSemanal" to "1.234.567",
            "srcPagoLiquidar" to "5000,50",
            "srcImporteAtraso" to "12,345.678",
            "srcMoratorio" to "\$5,000.00",
            "srcPeriodoAtraso" to -300L,
            "srcRecibosAtrasados" to listOf<Any?>(5000L),
            "srcPlanPago" to " Segmento A ",
            "srcProximoRecibo" to null
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to "",
            "telefono" to "8341234567",
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to "ruta",
            "diaPago" to null,
            "deudaTotal" to "1",
            "pagoInicial" to "300",
            "numeroPagos" to "12346",
            "cuotaSemanal" to "1",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Segmento/plan: Segmento A\u000A\u00B7 Recibos atrasados: 5000\u000A\u00B7 Pago para liquidar: \$5,001\u000A\u00B7 Importe en atraso: \$12,346\u000A\u00B7 Moratorio: \$5,000\u000A\u00B7 Periodos de atraso: 300"
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 12346 pagos \u00D7 \$1 = \$12,346, pero la deuda le\u00EDda es \$1. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso13() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to 1234567L,
            "telefono" to "(834)123-4567",
            "diaPago" to "",
            "pagoInicial" to "\$ 1 250",
            "numeroPagos" to null,
            "cuotaSemanal" to 750L,
            "srcPagoSugerido" to "750"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "1234567",
            "nombre" to null,
            "telefono" to "8341234567",
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to null,
            "pagoInicial" to "1250",
            "numeroPagos" to null,
            "cuotaSemanal" to "750",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Pago sugerido: \$750"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso14() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
            "nombre" to " RUVALCABA HERNANDEZ KENIA ",
            "telefono" to "52 834 123 4567",
            "diaPago" to "Juev",
            "deudaTotal" to listOf<Any?>(5000L),
            "pagoInicial" to 1234.5,
            "numeroPagos" to "1,234,56",
            "cuotaSemanal" to 750L,
            "srcPagoSugerido" to 750L,
            "srcPagoLiquidar" to "5,000,000",
            "srcImporteAtraso" to "12.500",
            "srcSaldoActual" to "12.500",
            "srcRecibosAtrasados" to ""
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
            "nombre" to "RUVALCABA HERNANDEZ KENIA",
            "telefono" to "8341234567",
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to "5000",
            "pagoInicial" to "1235",
            "numeroPagos" to "1",
            "cuotaSemanal" to "750",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Saldo actual (lo que resta hoy): \$12,500\u000A\u00B7 Pago sugerido: \$750\u000A\u00B7 Pago para liquidar: \$5,000,000\u000A\u00B7 Importe en atraso: \$12,500"
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 1 pagos \u00D7 \$750 = \$750, pero la deuda le\u00EDda es \$5,000. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso15() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to "",
            "nombre" to null,
            "telefono" to "",
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to "Convenio",
            "diaPago" to 3L,
            "fechaInicio" to 20260627L,
            "pagoInicial" to "\$ 1 250",
            "numeroPagos" to "750",
            "srcPeriodoAtraso" to 750L,
            "srcPlanPago" to 0L
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "",
            "nombre" to null,
            "telefono" to "",
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to null,
            "pagoInicial" to "1250",
            "numeroPagos" to "750",
            "cuotaSemanal" to null,
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Periodos de atraso: 750"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso16() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to "0101-08757-5796-62",
            "nombre" to "",
            "telefono" to "12345",
            "domicilio" to "  ",
            "fechaInicio" to " 2026-06-27 ",
            "deudaTotal" to 6000L,
            "numeroPagos" to 20L,
            "cuotaSemanal" to "300",
            "srcSaldoTotal" to "3.000,75",
            "srcPagoSugerido" to 750L,
            "srcMoratorio" to "750"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "0101-08757-5796-62",
            "nombre" to "",
            "telefono" to null,
            "domicilio" to "",
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to "6000",
            "pagoInicial" to null,
            "numeroPagos" to "20",
            "cuotaSemanal" to "300",
            "fechaInicio" to "2026-06-27",
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Saldo total: \$3,001\u000A\u00B7 Pago sugerido: \$750\u000A\u00B7 Moratorio: \$750"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso17() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to "Kenia Judith Ruvalcaba",
            "domicilio" to "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
            "tipo" to "ruta",
            "diaPago" to "S\u00E1bado",
            "deudaTotal" to null,
            "pagoInicial" to "0",
            "numeroPagos" to ".5",
            "srcImporteAtraso" to "12.500",
            "srcMoratorio" to 750L
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to "Kenia Judith Ruvalcaba",
            "telefono" to null,
            "domicilio" to "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
            "tipo" to "ruta",
            "diaPago" to "S\u00E1bado",
            "deudaTotal" to null,
            "pagoInicial" to "0",
            "numeroPagos" to "1",
            "cuotaSemanal" to null,
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Importe en atraso: \$12,500\u000A\u00B7 Moratorio: \$750"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso18() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to 1234567L,
            "nombre" to null,
            "telefono" to "-",
            "domicilio" to "  ",
            "tipo" to "ruta",
            "diaPago" to "Lunes",
            "fechaInicio" to "27/06/2026",
            "deudaTotal" to "12.500",
            "pagoInicial" to -300L,
            "numeroPagos" to "750",
            "cuotaSemanal" to 750L,
            "srcPagoSugerido" to "12,5",
            "srcMoratorio" to "sin dato",
            "srcProximoRecibo" to "03/10/2026 \$250.00"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "1234567",
            "nombre" to null,
            "telefono" to "",
            "domicilio" to "",
            "tipo" to "ruta",
            "diaPago" to "Lunes",
            "deudaTotal" to "12500",
            "pagoInicial" to "300",
            "numeroPagos" to "750",
            "cuotaSemanal" to "750",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Pr\u00F3ximo recibo: 03/10/2026 \$250.00\u000A\u00B7 Pago sugerido: \$13"
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 750 pagos \u00D7 \$750 = \$562,500, pero la deuda le\u00EDda es \$12,500. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso19() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to 1234567L,
            "nombre" to null,
            "domicilio" to "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
            "tipo" to "SIN PLAN",
            "diaPago" to "miercoles",
            "fechaInicio" to " 2026-06-27 ",
            "pagoInicial" to null,
            "numeroPagos" to "0",
            "cuotaSemanal" to "1.234.567",
            "srcPagoSugerido" to -300L,
            "srcPeriodoAtraso" to "\$5,000.00",
            "srcPlanPago" to ""
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "1234567",
            "nombre" to null,
            "telefono" to null,
            "domicilio" to "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
            "tipo" to null,
            "diaPago" to "Mi\u00E9rcoles",
            "deudaTotal" to null,
            "pagoInicial" to null,
            "numeroPagos" to "0",
            "cuotaSemanal" to "1",
            "fechaInicio" to "2026-06-27",
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Pago sugerido: \$300\u000A\u00B7 Periodos de atraso: 5000"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso20() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to " RUVALCABA HERNANDEZ KENIA ",
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to "ruta",
            "diaPago" to 3L,
            "deudaTotal" to 6000L,
            "pagoInicial" to 750L,
            "numeroPagos" to "24",
            "cuotaSemanal" to 500L,
            "srcImporteAtraso" to "1.234.567"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to "RUVALCABA HERNANDEZ KENIA",
            "telefono" to null,
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to "ruta",
            "diaPago" to null,
            "deudaTotal" to "6000",
            "pagoInicial" to "750",
            "numeroPagos" to "24",
            "cuotaSemanal" to "500",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Importe en atraso: \$1"
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 24 pagos \u00D7 \$500 = \$12,000, pero la deuda le\u00EDda es \$6,000. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso21() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to "nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn",
            "telefono" to "-",
            "tipo" to 1L,
            "fechaInicio" to "27/06/2026",
            "pagoInicial" to 750L,
            "cuotaSemanal" to "300",
            "numeroPagos" to 20L,
            "deudaTotal" to 3000L,
            "srcPagoSugerido" to null,
            "srcImporteAtraso" to "750",
            "srcPlanPago" to "SIN PLAN",
            "srcProximoRecibo" to null
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to "nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn",
            "telefono" to "",
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to "3000",
            "pagoInicial" to "750",
            "numeroPagos" to "20",
            "cuotaSemanal" to "300",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Segmento/plan: SIN PLAN\u000A\u00B7 Importe en atraso: \$750"
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 20 pagos \u00D7 \$300 = \$6,000, pero la deuda le\u00EDda es \$3,000. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso22() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to "",
            "telefono" to "-",
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to "ruta",
            "diaPago" to 3L,
            "deudaTotal" to "1,234,56",
            "pagoInicial" to null,
            "cuotaSemanal" to "1.234.567",
            "srcPagoSugerido" to "5000,50",
            "srcRecibosAtrasados" to "5,000,000"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "",
            "nombre" to null,
            "telefono" to "",
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to "ruta",
            "diaPago" to null,
            "deudaTotal" to "1",
            "pagoInicial" to null,
            "numeroPagos" to null,
            "cuotaSemanal" to "1",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Recibos atrasados: 5000000\u000A\u00B7 Pago sugerido: \$5,001"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso23() {
        val ex: Map<String, Any?> = emptyMap<String, Any?>()
        try {
            EscaneoAlta.normalizar(ex, hoy)
            fail("JS lanza: " + "No se ley\u00F3 ning\u00FAn dato. Acerca m\u00E1s la c\u00E1mara o mejora la luz.")
        } catch (e: EscaneoAlta.SinDatos) {
            assertEquals("No se ley\u00F3 ning\u00FAn dato. Acerca m\u00E1s la c\u00E1mara o mejora la luz.", e.message)
        }
    }

    @Test
    fun caso24() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to "",
            "fechaInicio" to "2026-06-27",
            "deudaTotal" to "12,5",
            "numeroPagos" to "12,345.678",
            "srcSaldoTotal" to "",
            "srcSaldoActual" to "\$5,000.00",
            "srcPlanPago" to " Segmento A ",
            "srcProximoRecibo" to ""
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to "",
            "telefono" to null,
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to "13",
            "pagoInicial" to null,
            "numeroPagos" to "12346",
            "cuotaSemanal" to null,
            "fechaInicio" to "2026-06-27",
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Segmento/plan: Segmento A\u000A\u00B7 Saldo actual (lo que resta hoy): \$5,000"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso25() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to "nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn",
            "telefono" to "",
            "domicilio" to "  ",
            "diaPago" to "S\u00E1bado",
            "fechaInicio" to null,
            "pagoInicial" to "1.2.3",
            "numeroPagos" to "1.2.3",
            "cuotaSemanal" to "12,5",
            "srcPagoLiquidar" to "",
            "srcImporteAtraso" to "12,5",
            "srcPlanPago" to " Segmento A "
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to "nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn",
            "telefono" to "",
            "domicilio" to "",
            "tipo" to null,
            "diaPago" to "S\u00E1bado",
            "deudaTotal" to null,
            "pagoInicial" to "1",
            "numeroPagos" to "1",
            "cuotaSemanal" to "13",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Segmento/plan: Segmento A\u000A\u00B7 Importe en atraso: \$13"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso26() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to null,
            "telefono" to null,
            "diaPago" to "sabado",
            "fechaInicio" to "2026-6-7",
            "deudaTotal" to "3.000,75",
            "pagoInicial" to "1,234,56",
            "cuotaSemanal" to "0",
            "srcMoratorio" to "\$ 1 250",
            "srcProximoRecibo" to ""
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to null,
            "telefono" to null,
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to "S\u00E1bado",
            "deudaTotal" to "3001",
            "pagoInicial" to "1",
            "numeroPagos" to null,
            "cuotaSemanal" to "0",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Moratorio: \$1,250"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso27() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to " 12345 ",
            "domicilio" to "  ",
            "tipo" to "SIN PLAN",
            "fechaInicio" to 20260627L,
            "deudaTotal" to "7,500",
            "pagoInicial" to "5,000,000",
            "numeroPagos" to 20L,
            "cuotaSemanal" to 500L,
            "srcPagoSugerido" to -300L,
            "srcMoratorio" to "\$ 1 250",
            "srcSaldoActual" to 750L
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "12345",
            "nombre" to null,
            "telefono" to null,
            "domicilio" to "",
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to "7500",
            "pagoInicial" to "5000000",
            "numeroPagos" to "20",
            "cuotaSemanal" to "500",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Saldo actual (lo que resta hoy): \$750\u000A\u00B7 Pago sugerido: \$300\u000A\u00B7 Moratorio: \$1,250"
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 20 pagos \u00D7 \$500 = \$10,000, pero la deuda le\u00EDda es \$7,500. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso28() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to "0101-08757-5796-62",
            "nombre" to "nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn",
            "telefono" to "52 834 123 4567",
            "domicilio" to "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
            "tipo" to null,
            "diaPago" to "miercoles",
            "fechaInicio" to " 2026-06-27 ",
            "deudaTotal" to 6000L,
            "pagoInicial" to "1.234.567",
            "numeroPagos" to "24",
            "cuotaSemanal" to 250L,
            "srcSaldoTotal" to "12,345.678",
            "srcPagoRequerido" to "3.000,75",
            "srcImporteAtraso" to "\$ 1 250"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "0101-08757-5796-62",
            "nombre" to "nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn",
            "telefono" to "8341234567",
            "domicilio" to "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
            "tipo" to null,
            "diaPago" to "Mi\u00E9rcoles",
            "deudaTotal" to "6000",
            "pagoInicial" to "1",
            "numeroPagos" to "24",
            "cuotaSemanal" to "250",
            "fechaInicio" to "2026-06-27",
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Saldo total: \$12,346\u000A\u00B7 Pago requerido: \$3,001\u000A\u00B7 Importe en atraso: \$1,250"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso29() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to null,
            "fechaInicio" to 20260627L,
            "deudaTotal" to 12000L,
            "numeroPagos" to 20L,
            "cuotaSemanal" to 500L
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to null,
            "telefono" to null,
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to "12000",
            "pagoInicial" to null,
            "numeroPagos" to "20",
            "cuotaSemanal" to "500",
            "fechaInicio" to null,
            "notas" to null
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 20 pagos \u00D7 \$500 = \$10,000, pero la deuda le\u00EDda es \$12,000. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso30() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to 1234567L,
            "nombre" to "",
            "telefono" to null,
            "domicilio" to null,
            "tipo" to "convenio",
            "fechaInicio" to "2026-06-27",
            "deudaTotal" to 12000L,
            "pagoInicial" to null,
            "numeroPagos" to 12L,
            "cuotaSemanal" to 250L,
            "srcPagoSugerido" to -300L,
            "srcImporteAtraso" to -300L,
            "srcSaldoActual" to "1.234.567",
            "srcProximoRecibo" to ""
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "1234567",
            "nombre" to "",
            "telefono" to null,
            "domicilio" to null,
            "tipo" to "convenio",
            "diaPago" to null,
            "deudaTotal" to "12000",
            "pagoInicial" to null,
            "numeroPagos" to "12",
            "cuotaSemanal" to "250",
            "fechaInicio" to "2026-06-27",
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Saldo actual (lo que resta hoy): \$1\u000A\u00B7 Pago sugerido: \$300\u000A\u00B7 Importe en atraso: \$300"
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 12 pagos \u00D7 \$250 = \$3,000, pero la deuda le\u00EDda es \$12,000. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso31() {
        val ex: Map<String, Any?> = emptyMap<String, Any?>()
        try {
            EscaneoAlta.normalizar(ex, hoy)
            fail("JS lanza: " + "No se ley\u00F3 ning\u00FAn dato. Acerca m\u00E1s la c\u00E1mara o mejora la luz.")
        } catch (e: EscaneoAlta.SinDatos) {
            assertEquals("No se ley\u00F3 ning\u00FAn dato. Acerca m\u00E1s la c\u00E1mara o mejora la luz.", e.message)
        }
    }

    @Test
    fun caso32() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to " RUVALCABA HERNANDEZ KENIA ",
            "telefono" to "12345",
            "fechaInicio" to "",
            "deudaTotal" to "5000,50",
            "pagoInicial" to "12.500",
            "numeroPagos" to "\$5,000.00",
            "cuotaSemanal" to "sin dato",
            "srcRecibosAtrasados" to "1.2.3"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to "RUVALCABA HERNANDEZ KENIA",
            "telefono" to null,
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to "5001",
            "pagoInicial" to "12500",
            "numeroPagos" to "5000",
            "cuotaSemanal" to null,
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Recibos atrasados: 1"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso33() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to 1234567L,
            "nombre" to "",
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to "Convenio",
            "diaPago" to "MI\u00C9RCOLES",
            "deudaTotal" to 6000L,
            "pagoInicial" to "5000,50",
            "numeroPagos" to "24",
            "cuotaSemanal" to 500L,
            "srcImporteAtraso" to "5000,50",
            "srcRecibosAtrasados" to null,
            "srcProximoRecibo" to null
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "1234567",
            "nombre" to "",
            "telefono" to null,
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to null,
            "diaPago" to "Mi\u00E9rcoles",
            "deudaTotal" to "6000",
            "pagoInicial" to "5001",
            "numeroPagos" to "24",
            "cuotaSemanal" to "500",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Importe en atraso: \$5,001"
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 24 pagos \u00D7 \$500 = \$12,000, pero la deuda le\u00EDda es \$6,000. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso34() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to "Kenia Judith Ruvalcaba",
            "telefono" to "52 834 123 4567",
            "domicilio" to "  ",
            "tipo" to 1L,
            "diaPago" to "sabado",
            "deudaTotal" to "3.000,75",
            "numeroPagos" to "12,345.678",
            "cuotaSemanal" to "12,345.678",
            "srcPagoRequerido" to "750",
            "srcPagoSugerido" to "12.500",
            "srcSaldoActual" to "12,345.678"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to "Kenia Judith Ruvalcaba",
            "telefono" to "8341234567",
            "domicilio" to "",
            "tipo" to null,
            "diaPago" to "S\u00E1bado",
            "deudaTotal" to "3001",
            "pagoInicial" to null,
            "numeroPagos" to "12346",
            "cuotaSemanal" to "12346",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Saldo actual (lo que resta hoy): \$12,346\u000A\u00B7 Pago requerido: \$750\u000A\u00B7 Pago sugerido: \$12,500"
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 12346 pagos \u00D7 \$12,346 = \$152,423,716, pero la deuda le\u00EDda es \$3,001. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso35() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to " RUVALCABA HERNANDEZ KENIA ",
            "domicilio" to "  ",
            "diaPago" to "",
            "deudaTotal" to "7,500",
            "numeroPagos" to "24",
            "cuotaSemanal" to 500L,
            "srcSaldoTotal" to "1.2.3",
            "srcPagoLiquidar" to "3.000,75",
            "srcMoratorio" to null,
            "srcPeriodoAtraso" to "750",
            "srcRecibosAtrasados" to "sin dato"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to "RUVALCABA HERNANDEZ KENIA",
            "telefono" to null,
            "domicilio" to "",
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to "7500",
            "pagoInicial" to null,
            "numeroPagos" to "24",
            "cuotaSemanal" to "500",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Saldo total: \$1\u000A\u00B7 Pago para liquidar: \$3,001\u000A\u00B7 Periodos de atraso: 750"
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 24 pagos \u00D7 \$500 = \$12,000, pero la deuda le\u00EDda es \$7,500. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso36() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to 1234567L,
            "nombre" to "nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn",
            "telefono" to 8341234567L,
            "diaPago" to "",
            "pagoInicial" to null,
            "numeroPagos" to "\$ 1 250",
            "cuotaSemanal" to "3.000,75",
            "srcSaldoTotal" to listOf<Any?>(5000L),
            "srcMoratorio" to "1,234,56"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "1234567",
            "nombre" to "nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn",
            "telefono" to "8341234567",
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to null,
            "pagoInicial" to null,
            "numeroPagos" to "1250",
            "cuotaSemanal" to "3001",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Saldo total: \$5,000\u000A\u00B7 Moratorio: \$1"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso37() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to "",
            "nombre" to null,
            "telefono" to "(834)123-4567",
            "domicilio" to "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
            "diaPago" to "domingo ",
            "fechaInicio" to 20260627L,
            "pagoInicial" to listOf<Any?>(5000L),
            "numeroPagos" to "",
            "cuotaSemanal" to "5,000,000",
            "srcMoratorio" to 1234.5
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "",
            "nombre" to null,
            "telefono" to "8341234567",
            "domicilio" to "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to null,
            "pagoInicial" to "5000",
            "numeroPagos" to null,
            "cuotaSemanal" to "5000000",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Moratorio: \$1,235"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso38() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to " 12345 ",
            "telefono" to "12345",
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "diaPago" to "",
            "fechaInicio" to "27/06/2026",
            "deudaTotal" to 12000L,
            "pagoInicial" to ".5",
            "cuotaSemanal" to 500L,
            "numeroPagos" to "24",
            "srcSaldoTotal" to ".5",
            "srcPlanPago" to " Segmento A "
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "12345",
            "nombre" to null,
            "telefono" to null,
            "domicilio" to "Calle 5 #12, Centro, Victoria",
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to "12000",
            "pagoInicial" to "1",
            "numeroPagos" to "24",
            "cuotaSemanal" to "500",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Segmento/plan: Segmento A\u000A\u00B7 Saldo total: \$1"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso39() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numCliente" to 1234567L,
            "nombre" to "nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn",
            "telefono" to "",
            "domicilio" to "  ",
            "tipo" to "SIN PLAN",
            "diaPago" to "S\u00E1bado",
            "deudaTotal" to "12,5",
            "pagoInicial" to "750",
            "numeroPagos" to "\$5,000.00",
            "cuotaSemanal" to listOf<Any?>(5000L),
            "srcSaldoTotal" to "5,000,000",
            "srcPagoLiquidar" to "750",
            "srcMoratorio" to ".5",
            "srcPlanPago" to ""
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to "1234567",
            "nombre" to "nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn",
            "telefono" to "",
            "domicilio" to "",
            "tipo" to null,
            "diaPago" to "S\u00E1bado",
            "deudaTotal" to "13",
            "pagoInicial" to "750",
            "numeroPagos" to "5000",
            "cuotaSemanal" to "5000",
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Saldo total: \$5,000,000\u000A\u00B7 Pago para liquidar: \$750\u000A\u00B7 Moratorio: \$1"
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 5000 pagos \u00D7 \$5,000 = \$25,000,000, pero la deuda le\u00EDda es \$13. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso40() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to "Kenia Judith Ruvalcaba",
            "tipo" to null,
            "diaPago" to 3L,
            "deudaTotal" to mapOf<String, Any?>(
                "a" to 1L
            ),
            "srcRecibosAtrasados" to ".5"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to "Kenia Judith Ruvalcaba",
            "telefono" to null,
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to null,
            "pagoInicial" to null,
            "numeroPagos" to null,
            "cuotaSemanal" to null,
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Recibos atrasados: 1"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso41() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "numeroPagos" to 12L,
            "cuotaSemanal" to 250L,
            "deudaTotal" to 4000L
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to null,
            "telefono" to null,
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to "4000",
            "pagoInicial" to null,
            "numeroPagos" to "12",
            "cuotaSemanal" to "250",
            "fechaInicio" to null,
            "notas" to null
        ), r.lim)
        assertEquals("\u26A0\uFE0F No cuadra: 12 pagos \u00D7 \$250 = \$3,000, pero la deuda le\u00EDda es \$4,000. Revisa esos tres n\u00FAmeros contra la pantalla antes de aplicar.", r.avisoCuadre)
    }

    @Test
    fun caso42() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "srcPagoRequerido" to "\$1,696.00",
            "srcPlanPago" to "SIN PLAN",
            "srcPeriodoAtraso" to "3"
        )
        val r = EscaneoAlta.normalizar(ex, hoy)
        assertEquals(mapOf<String, Any?>(
            "numCliente" to null,
            "nombre" to null,
            "telefono" to null,
            "domicilio" to null,
            "tipo" to null,
            "diaPago" to null,
            "deudaTotal" to null,
            "pagoInicial" to null,
            "numeroPagos" to null,
            "cuotaSemanal" to null,
            "fechaInicio" to null,
            "notas" to "Le\u00EDdo del Sistema Regional el 29/9/2026:\u000A\u00B7 Segmento/plan: SIN PLAN\u000A\u00B7 Pago requerido: \$1,696\u000A\u00B7 Periodos de atraso: 3"
        ), r.lim)
        assertEquals("", r.avisoCuadre)
    }

    @Test
    fun caso43() {
        val ex: Map<String, Any?> = mapOf<String, Any?>(
            "tipo" to "SIN PLAN",
            "telefono" to "12345"
        )
        try {
            EscaneoAlta.normalizar(ex, hoy)
            fail("JS lanza: " + "No se ley\u00F3 ning\u00FAn dato. Acerca m\u00E1s la c\u00E1mara o mejora la luz.")
        } catch (e: EscaneoAlta.SinDatos) {
            assertEquals("No se ley\u00F3 ning\u00FAn dato. Acerca m\u00E1s la c\u00E1mara o mejora la luz.", e.message)
        }
    }

    @Test
    fun caso44() {
        val ex: Map<String, Any?> = emptyMap<String, Any?>()
        try {
            EscaneoAlta.normalizar(ex, hoy)
            fail("JS lanza: " + "No se ley\u00F3 ning\u00FAn dato. Acerca m\u00E1s la c\u00E1mara o mejora la luz.")
        } catch (e: EscaneoAlta.SinDatos) {
            assertEquals("No se ley\u00F3 ning\u00FAn dato. Acerca m\u00E1s la c\u00E1mara o mejora la luz.", e.message)
        }
    }
}
