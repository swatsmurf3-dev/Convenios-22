package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * CobroRapidoTest — el botón «Cobrar» de Hoy, igual que JS (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-cobro-rapido.mjs --junit-kotlin \
 *         > native-plugins/nucleo/test/mx/controla/convau/CobroRapidoTest.kt
 *
 * Los esperados salen de EJECUTAR window.cobroRapido de www/index.html con
 * un Firebase simulado: lo que escribe, y lo que dicen syncBadge y _aviso.
 * La zona horaria va fija (Monterrey) para que la fecha del historial no
 * dependa de la del CI.
 */
class CobroRapidoTest {

    private val zona = TimeZone.getTimeZone("America/Monterrey")
    private val ahora: Long = Calendar.getInstance(zona).apply {
        clear(); set(2026, Calendar.SEPTEMBER, 28, 12, 0, 0)
    }.timeInMillis

    /** un convenio al corriente. */
    @Test
    fun cobro_normal() {
        val c: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to "Ana L\u00F3pez",
            "numeroPagos" to 30L,
            "pagosRealizados" to 3L,
            "cuotaSemanal" to 304L,
            "historialPagos" to listOf<Any?>(
                mapOf<String, Any?>(
                    "fecha" to "21/9/2026",
                    "monto" to 304L,
                    "nota" to ""
                )
            )
        )
        val paso = CobroRapido.decidir("-K1", c, ahora, zona)
        assertTrue(paso.toString(), paso is CobroRapido.Paso.Escribir)
        paso as CobroRapido.Paso.Escribir
        assertEquals("clientes/-K1", paso.ruta)
        // syncBadge al confirmar: ok:¡$304 cobrado a Ana!
        assertEquals("\u00A1\$304 cobrado a Ana!", paso.siConfirma)
        assertNull(EspejoArbol.primeraDiferencia(mapOf<String, Any?>(
            "pagosRealizados" to 4L,
            "historialPagos" to listOf<Any?>(
                mapOf<String, Any?>(
                    "fecha" to "21/9/2026",
                    "monto" to 304L,
                    "nota" to ""
                ),
                mapOf<String, Any?>(
                    "fecha" to "28/9/2026",
                    "monto" to 304L,
                    "nota" to ""
                )
            )
        ), paso.valor))
    }

    /** ya pagó todo: solo el aviso. */
    @Test
    fun cobro_yaLiquido() {
        val c: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to "Ana",
            "numeroPagos" to 12L,
            "pagosRealizados" to 12L,
            "cuotaSemanal" to 304L
        )
        val paso = CobroRapido.decidir("-K1", c, ahora, zona)
        assertEquals(CobroRapido.Paso.Aviso("Ya liquid\u00F3 todos sus pagos."), paso)
    }

    /** ruta sin cuotaSemanal: no se intenta y se dice por qué (v421; antes Firebase rechazaba y decía «Error al guardar»). */
    @Test
    fun cobro_rutaSinCuota() {
        val c: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to "ZU\u00D1IGA LOPEZ MARIA",
            "tipo" to "ruta"
        )
        val paso = CobroRapido.decidir("-K1", c, ahora, zona)
        assertEquals(CobroRapido.Paso.Aviso("No se registr\u00F3: no tiene cuota semanal guardada. Registra el cobro desde su ficha, con el monto."), paso)
    }

    /** cuota como texto y pagos como texto ("3" + 1 = "31"). */
    @Test
    fun cobro_cuotaTexto() {
        val c: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to "YANEZ ESPINOZA",
            "numeroPagos" to "30",
            "pagosRealizados" to "3",
            "cuotaSemanal" to "304"
        )
        val paso = CobroRapido.decidir("-K1", c, ahora, zona)
        assertTrue(paso.toString(), paso is CobroRapido.Paso.Escribir)
        paso as CobroRapido.Paso.Escribir
        assertEquals("clientes/-K1", paso.ruta)
        // syncBadge al confirmar: ok:¡$304 cobrado a YANEZ!
        assertEquals("\u00A1\$304 cobrado a YANEZ!", paso.siConfirma)
        assertNull(EspejoArbol.primeraDiferencia(mapOf<String, Any?>(
            "pagosRealizados" to "31",
            "historialPagos" to listOf<Any?>(
                mapOf<String, Any?>(
                    "fecha" to "28/9/2026",
                    "monto" to "304",
                    "nota" to ""
                )
            )
        ), paso.valor))
    }

    /** nombre guardado como número: se guarda y lo dice con su texto (v421; antes «Error al guardar»). */
    @Test
    fun cobro_sinNombre() {
        val c: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to 12345L,
            "numeroPagos" to 30L,
            "pagosRealizados" to 3L,
            "cuotaSemanal" to 304.5
        )
        val paso = CobroRapido.decidir("-K1", c, ahora, zona)
        assertTrue(paso.toString(), paso is CobroRapido.Paso.Escribir)
        paso as CobroRapido.Paso.Escribir
        assertEquals("clientes/-K1", paso.ruta)
        // syncBadge al confirmar: ok:¡$304.5 cobrado a 12345!
        assertEquals("\u00A1\$304.5 cobrado a 12345!", paso.siConfirma)
        assertNull(EspejoArbol.primeraDiferencia(mapOf<String, Any?>(
            "pagosRealizados" to 4L,
            "historialPagos" to listOf<Any?>(
                mapOf<String, Any?>(
                    "fecha" to "28/9/2026",
                    "monto" to 304.5,
                    "nota" to ""
                )
            )
        ), paso.valor))
    }

    /** nombre que empieza con espacio: se recorta (v421; antes «cobrado a !»). */
    @Test
    fun cobro_nombreConEspacio() {
        val c: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to " Ana P\u00E9rez",
            "numeroPagos" to 30L,
            "pagosRealizados" to 0L,
            "cuotaSemanal" to 1250L
        )
        val paso = CobroRapido.decidir("-K1", c, ahora, zona)
        assertTrue(paso.toString(), paso is CobroRapido.Paso.Escribir)
        paso as CobroRapido.Paso.Escribir
        assertEquals("clientes/-K1", paso.ruta)
        // syncBadge al confirmar: ok:¡$1,250 cobrado a Ana!
        assertEquals("\u00A1\$1,250 cobrado a Ana!", paso.siConfirma)
        assertNull(EspejoArbol.primeraDiferencia(mapOf<String, Any?>(
            "pagosRealizados" to 1L,
            "historialPagos" to listOf<Any?>(
                mapOf<String, Any?>(
                    "fecha" to "28/9/2026",
                    "monto" to 1250L,
                    "nota" to ""
                )
            )
        ), paso.valor))
    }

    /** sin nombre: «¡$X cobrado!» (v421). */
    @Test
    fun cobro_nombreAusente() {
        val c: Map<String, Any?> = mapOf<String, Any?>(
            "numeroPagos" to 30L,
            "pagosRealizados" to 0L,
            "cuotaSemanal" to 304L
        )
        val paso = CobroRapido.decidir("-K1", c, ahora, zona)
        assertTrue(paso.toString(), paso is CobroRapido.Paso.Escribir)
        paso as CobroRapido.Paso.Escribir
        assertEquals("clientes/-K1", paso.ruta)
        // syncBadge al confirmar: ok:¡$304 cobrado!
        assertEquals("\u00A1\$304 cobrado!", paso.siConfirma)
        assertNull(EspejoArbol.primeraDiferencia(mapOf<String, Any?>(
            "pagosRealizados" to 1L,
            "historialPagos" to listOf<Any?>(
                mapOf<String, Any?>(
                    "fecha" to "28/9/2026",
                    "monto" to 304L,
                    "nota" to ""
                )
            )
        ), paso.valor))
    }

    /** historial como objeto: se escribe como arreglo. */
    @Test
    fun cobro_historialObjeto() {
        val c: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to "Ana",
            "numeroPagos" to 30L,
            "pagosRealizados" to 2L,
            "cuotaSemanal" to 304L,
            "historialPagos" to mapOf<String, Any?>(
                "0" to mapOf<String, Any?>(
                    "fecha" to "7/9/2026",
                    "monto" to 304L
                ),
                "2" to mapOf<String, Any?>(
                    "fecha" to "21/9/2026",
                    "monto" to 304L
                )
            )
        )
        val paso = CobroRapido.decidir("-K1", c, ahora, zona)
        assertTrue(paso.toString(), paso is CobroRapido.Paso.Escribir)
        paso as CobroRapido.Paso.Escribir
        assertEquals("clientes/-K1", paso.ruta)
        // syncBadge al confirmar: ok:¡$304 cobrado a Ana!
        assertEquals("\u00A1\$304 cobrado a Ana!", paso.siConfirma)
        assertNull(EspejoArbol.primeraDiferencia(mapOf<String, Any?>(
            "pagosRealizados" to 3L,
            "historialPagos" to listOf<Any?>(
                mapOf<String, Any?>(
                    "fecha" to "7/9/2026",
                    "monto" to 304L
                ),
                mapOf<String, Any?>(
                    "fecha" to "21/9/2026",
                    "monto" to 304L
                ),
                mapOf<String, Any?>(
                    "fecha" to "28/9/2026",
                    "monto" to 304L,
                    "nota" to ""
                )
            )
        ), paso.valor))
    }

    /** historial con hueco: se guarda compactado (v421; antes Firebase lo rechazaba). */
    @Test
    fun cobro_conHueco() {
        val c: Map<String, Any?> = mapOf<String, Any?>(
            "nombre" to "Ana",
            "numeroPagos" to 30L,
            "pagosRealizados" to 2L,
            "cuotaSemanal" to 304L,
            "historialPagos" to listOf<Any?>(
                mapOf<String, Any?>(
                    "fecha" to "21/9/2026",
                    "monto" to 304L
                ),
                null,
                mapOf<String, Any?>(
                    "fecha" to "28/9/2026",
                    "monto" to 304L
                )
            )
        )
        val paso = CobroRapido.decidir("-K1", c, ahora, zona)
        assertTrue(paso.toString(), paso is CobroRapido.Paso.Escribir)
        paso as CobroRapido.Paso.Escribir
        assertEquals("clientes/-K1", paso.ruta)
        // syncBadge al confirmar: ok:¡$304 cobrado a Ana!
        assertEquals("\u00A1\$304 cobrado a Ana!", paso.siConfirma)
        assertNull(EspejoArbol.primeraDiferencia(mapOf<String, Any?>(
            "pagosRealizados" to 3L,
            "historialPagos" to listOf<Any?>(
                mapOf<String, Any?>(
                    "fecha" to "21/9/2026",
                    "monto" to 304L
                ),
                mapOf<String, Any?>(
                    "fecha" to "28/9/2026",
                    "monto" to 304L
                ),
                mapOf<String, Any?>(
                    "fecha" to "28/9/2026",
                    "monto" to 304L,
                    "nota" to ""
                )
            )
        ), paso.valor))
    }

    @Test
    fun elClienteQueNoEstaSeLoPasaAJs() {
        assertEquals(CobroRapido.Paso.NoEsta, CobroRapido.decidir("-K1", null, ahora, zona))
    }

    @Test
    fun fmtConLoQueHayaGuardado() {
        assertEquals("\$304", CobroRapido.fmtJs(304L))
        assertEquals("\$304", CobroRapido.fmtJs("304"))
        assertEquals("\$0", CobroRapido.fmtJs(""))
        assertEquals("\$0", CobroRapido.fmtJs(0L))
        assertEquals("\$1", CobroRapido.fmtJs(true))
        assertEquals("\$99.995", CobroRapido.fmtJs(99.995))
        assertEquals("\$NaN", CobroRapido.fmtJs("abc"))
        assertEquals("\$5", CobroRapido.fmtJs(listOf(5L)))
        assertEquals("\$0", CobroRapido.fmtJs(null))
    }
}
