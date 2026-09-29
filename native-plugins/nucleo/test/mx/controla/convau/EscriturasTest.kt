package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * EscriturasTest — lo que JS escribe al cobrar y con los compromisos
 * (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ARCHIVO GENERADO. No se edita a mano:
 *
 *     node herramientas/espejo-escrituras.mjs --junit > native-plugins/nucleo/test/mx/controla/convau/EscriturasTest.kt
 *
 * LOS ESPERADOS NO LOS ESCRIBIÓ NADIE. Salen de ejecutar las funciones
 * de producción (window.cobroRapido, togglePago y registrarPago de
 * index.html; crearCompromiso, cerrarCompromiso y reabrirCompromiso de
 * compromisos.js) con un Firebase simulado, en un proceso con
 * TZ=America/Monterrey y otro con TZ=UTC. La ENTRADA de cada caso es la
 * que JS le manda al espejo (_espejoEscritura) justo después de
 * escribir: la misma que recibe Escrituras.calcular en el teléfono.
 * `null` como esperado = JS no escribe nada (y Kotlin tiene que decir
 * «nada»).
 *
 * Las pruebas decidir…() son el permiso para escribir desde Kotlin: con
 * lo que JS le pide a FirebaseNativePlugin.escribir(), Kotlin tiene que
 * decidir «Escribir» cuando el Web SDK escribió, «Rechazada» cuando el
 * Web SDK la habría rechazado, y «Difiere» si lo de JS no es lo suyo.
 *
 * Los instantes están a salvo de la tabla de zonas del CI: casi
 * medianoche en enero de 2026 (sin horario de verano en ninguna tabla)
 * y en junio de 2021 (con horario de verano en todas).
 *
 * Si falla, el mensaje dice la ruta exacta de la primera diferencia
 * (EspejoArbol), no un "expected true but was false".
 */
class EscriturasTest {

    private fun m(vararg p: Pair<String, Any?>): Map<String, Any?> = linkedMapOf(*p)
    private fun l(vararg x: Any?): List<Any?> = listOf(*x)

    private fun zona(id: String): TimeZone {
        val z = TimeZone.getTimeZone(id)
        assertEquals("la JVM no conoce la zona $id", id, z.id)
        return z
    }

    private fun revisar(nombre: String, entrada: Map<String, Any?>, mty: Map<String, Any?>?, utc: Map<String, Any?>?) {
        for ((id, esperado) in listOf("America/Monterrey" to mty, "UTC" to utc)) {
            val r = Escrituras.calcular(entrada, zona(id))
            if (esperado == null) {
                assertTrue("$nombre [$id]: JS no escribe y Kotlin dio ${r["tipo"]}", (r["tipo"] as String).startsWith("nada"))
            } else {
                assertNull("$nombre [$id]", EspejoArbol.primeraDiferencia(esperado, r))
            }
        }
    }

    private fun decide(nombre: String, entrada: Map<String, Any?>, mty: Map<String, Any?>, utc: Map<String, Any?>, espera: String) {
        for ((id, js) in listOf("America/Monterrey" to mty, "UTC" to utc)) {
            val d = Escrituras.decidir(entrada, js, zona(id))
            assertEquals("$nombre [$id]: $d", espera, d.javaClass.simpleName)
            if (d is Escrituras.Decision.Escribir) {
                assertNull("$nombre [$id]", EspejoArbol.primeraDiferencia(js, d.arbol))
                assertNull("$nombre [$id]: lo que se escribe", EspejoArbol.primeraDiferencia(js, Escrituras.aArbol(d.escritura)))
            }
        }
    }

    /** cobroRapido normal */
    @Test fun caso01_cobroRapidoNormal() = revisar(
        "cobroRapido normal",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
    )

    /** cobroRapido casi medianoche */
    @Test fun caso02_cobroRapidoCasiMedianoche() = revisar(
        "cobroRapido casi medianoche",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1768282200007L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "12/1/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "13/1/2026", "monto" to 304L, "nota" to "")))),
    )

    /** cobroRapido verano 2021 */
    @Test fun caso03_cobroRapidoVerano2021() = revisar(
        "cobroRapido verano 2021",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1623817800250L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "15/6/2021", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "16/6/2021", "monto" to 304L, "nota" to "")))),
    )

    /** cobroRapido sin pagos ni historial, cuota con centavos */
    @Test fun caso04_cobroRapidoSinPagosNiHistorialCuotaConCentavos() = revisar(
        "cobroRapido sin pagos ni historial, cuota con centavos",
        m("op" to "cobroRapido", "antes" to m("numeroPagos" to 30L, "cuotaSemanal" to 304.5), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 1L, "historialPagos" to l(m("fecha" to "28/9/2026", "monto" to 304.5, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 1L, "historialPagos" to l(m("fecha" to "28/9/2026", "monto" to 304.5, "nota" to "")))),
    )

    /** cobroRapido ya liquidado */
    @Test fun caso05_cobroRapidoYaLiquidado() = revisar(
        "cobroRapido ya liquidado",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 30L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = null,
        utc = null,
    )

    /** cobroRapido de ruta sin cuota (Firebase lo rechaza) */
    @Test fun caso06_cobroRapidoDeRutaSinCuotaFirebaseLoRechaza() = revisar(
        "cobroRapido de ruta sin cuota (Firebase lo rechaza)",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 20L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = null,
        utc = null,
    )

    /** cobroRapido cliente que no está */
    @Test fun caso07_cobroRapidoClienteQueNoEsta() = revisar(
        "cobroRapido cliente que no est\u00E1",
        m("op" to "cobroRapido", "antes" to null, "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = null,
        utc = null,
    )

    /** cobroRapido historial como objeto */
    @Test fun caso08_cobroRapidoHistorialComoObjeto() = revisar(
        "cobroRapido historial como objeto",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to m("0" to m("fecha" to "7/9/2026", "monto" to 304L), "2" to m("fecha" to "21/9/2026", "monto" to 304L), "-Nx" to m("fecha" to "1/9/2026", "monto" to 1L))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "7/9/2026", "monto" to 304L), m("fecha" to "21/9/2026", "monto" to 304L), m("fecha" to "1/9/2026", "monto" to 1L), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "7/9/2026", "monto" to 304L), m("fecha" to "21/9/2026", "monto" to 304L), m("fecha" to "1/9/2026", "monto" to 1L), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
    )

    /** cobroRapido historial con hueco (Firebase lo rechaza) */
    @Test fun caso09_cobroRapidoHistorialConHuecoFirebaseLoRechaza() = revisar(
        "cobroRapido historial con hueco (Firebase lo rechaza)",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "7/9/2026", "monto" to 304L, "nota" to ""), null, m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = null,
        utc = null,
    )

    /** cobroRapido pagos guardados como texto */
    @Test fun caso10_cobroRapidoPagosGuardadosComoTexto() = revisar(
        "cobroRapido pagos guardados como texto",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to "3", "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to "31", "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to "31", "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
    )

    /** togglePago marca el siguiente */
    @Test fun caso11_togglePagoMarcaElSiguiente() = revisar(
        "togglePago marca el siguiente",
        m("op" to "togglePago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "num" to 21L), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
    )

    /** togglePago desmarca */
    @Test fun caso12_togglePagoDesmarca() = revisar(
        "togglePago desmarca",
        m("op" to "togglePago", "antes" to m("pagosRealizados" to 2L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "num" to 2L), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 1L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 1L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to "")))),
    )

    /** togglePago desmarca el primero */
    @Test fun caso13_togglePagoDesmarcaElPrimero() = revisar(
        "togglePago desmarca el primero",
        m("op" to "togglePago", "antes" to m("pagosRealizados" to 2L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "num" to 1L), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 0L, "historialPagos" to l())),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 0L, "historialPagos" to l())),
    )

    /** togglePago fuera de orden */
    @Test fun caso14_togglePagoFueraDeOrden() = revisar(
        "togglePago fuera de orden",
        m("op" to "togglePago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "num" to 23L), "ahoraMs" to 1790618400000L),
        mty = null,
        utc = null,
    )

    /** registrarPago la cuota */
    @Test fun caso15_registrarPagoLaCuota() = revisar(
        "registrarPago la cuota",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoParam" to 304L, "notaParam" to null), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
    )

    /** registrarPago abono parcial */
    @Test fun caso16_registrarPagoAbonoParcial() = revisar(
        "registrarPago abono parcial",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoParam" to 200L, "notaParam" to ""), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 200L, "nota" to "Abono parcial")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 200L, "nota" to "Abono parcial")))),
    )

    /** registrarPago pago extra */
    @Test fun caso17_registrarPagoPagoExtra() = revisar(
        "registrarPago pago extra",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoParam" to 500L, "notaParam" to null), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 500L, "nota" to "Pago extra")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 500L, "nota" to "Pago extra")))),
    )

    /** registrarPago distinto con nota */
    @Test fun caso18_registrarPagoDistintoConNota() = revisar(
        "registrarPago distinto con nota",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoParam" to 200L, "notaParam" to "pag\u00F3 la esposa"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 200L, "nota" to "pag\u00F3 la esposa \u00B7 ")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 200L, "nota" to "pag\u00F3 la esposa \u00B7 ")))),
    )

    /** registrarPago monto del modal */
    @Test fun caso19_registrarPagoMontoDelModal() = revisar(
        "registrarPago monto del modal",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoCampo" to " 350.50", "notaCampo" to "del modal"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 350.5, "nota" to "del modal \u00B7 ")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 350.5, "nota" to "del modal \u00B7 ")))),
    )

    /** registrarPago modal vacío cae a la cuota */
    @Test fun caso20_registrarPagoModalVacioCaeALaCuota() = revisar(
        "registrarPago modal vac\u00EDo cae a la cuota",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoParam" to null, "notaParam" to null, "montoCampo" to ""), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
    )

    /** registrarPago en cero */
    @Test fun caso21_registrarPagoEnCero() = revisar(
        "registrarPago en cero",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoParam" to 0L, "notaParam" to ""), "ahoraMs" to 1790618400000L),
        mty = null,
        utc = null,
    )

    /** registrarPago ya liquidado */
    @Test fun caso22_registrarPagoYaLiquidado() = revisar(
        "registrarPago ya liquidado",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 30L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoParam" to 304L, "notaParam" to ""), "ahoraMs" to 1790618400000L),
        mty = null,
        utc = null,
    )

    /** registrarPago cuota como texto */
    @Test fun caso23_registrarPagoCuotaComoTexto() = revisar(
        "registrarPago cuota como texto",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to "304", "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoParam" to 304L, "notaParam" to ""), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "Pago extra")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "Pago extra")))),
    )

    /** crearCompromiso de pago */
    @Test fun caso24_crearCompromisoDePago() = revisar(
        "crearCompromiso de pago",
        m("op" to "crearCompromiso", "antes" to null, "params" to m("clienteKey" to " -NcobroFijo01 ", "tipo" to "pago", "fecha" to "2026-01-15", "hora" to "10:30", "monto" to "\$1,050.50", "nota" to "  el jueves  "), "ahoraMs" to 1768282200007L),
        mty = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "pago", "fecha" to "2026-01-15", "hora" to "10:30", "monto" to 1051L, "nota" to "el jueves", "estado" to "pendiente", "creadoEn" to "2026-01-13T05:30:00.007Z", "cerradoEn" to null)),
        utc = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "pago", "fecha" to "2026-01-15", "hora" to "10:30", "monto" to 1051L, "nota" to "el jueves", "estado" to "pendiente", "creadoEn" to "2026-01-13T05:30:00.007Z", "cerradoEn" to null)),
    )

    /** crearCompromiso nota sin hora */
    @Test fun caso25_crearCompromisoNotaSinHora() = revisar(
        "crearCompromiso nota sin hora",
        m("op" to "crearCompromiso", "antes" to null, "params" to m("clienteKey" to "-NcobroFijo01", "tipo" to "nota", "fecha" to "2026-09-30", "hora" to "\u00A0 ", "monto" to "500", "nota" to "est\u00E1 despu\u00E9s de las 6"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "nota", "fecha" to "2026-09-30", "hora" to null, "monto" to null, "nota" to "est\u00E1 despu\u00E9s de las 6", "estado" to "pendiente", "creadoEn" to "2026-09-28T18:00:00.000Z", "cerradoEn" to null)),
        utc = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "nota", "fecha" to "2026-09-30", "hora" to null, "monto" to null, "nota" to "est\u00E1 despu\u00E9s de las 6", "estado" to "pendiente", "creadoEn" to "2026-09-28T18:00:00.000Z", "cerradoEn" to null)),
    )

    /** crearCompromiso monto ilegible */
    @Test fun caso26_crearCompromisoMontoIlegible() = revisar(
        "crearCompromiso monto ilegible",
        m("op" to "crearCompromiso", "antes" to null, "params" to m("clienteKey" to "-NcobroFijo01", "tipo" to "pago", "fecha" to "2021-06-16", "monto" to "abc"), "ahoraMs" to 1623817800250L),
        mty = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "pago", "fecha" to "2021-06-16", "hora" to null, "monto" to null, "nota" to "", "estado" to "pendiente", "creadoEn" to "2021-06-16T04:30:00.250Z", "cerradoEn" to null)),
        utc = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "pago", "fecha" to "2021-06-16", "hora" to null, "monto" to null, "nota" to "", "estado" to "pendiente", "creadoEn" to "2021-06-16T04:30:00.250Z", "cerradoEn" to null)),
    )

    /** crearCompromiso monto 0.5 redondea a 1 */
    @Test fun caso27_crearCompromisoMonto05RedondeaA1() = revisar(
        "crearCompromiso monto 0.5 redondea a 1",
        m("op" to "crearCompromiso", "antes" to null, "params" to m("clienteKey" to "-NcobroFijo01", "fecha" to "2026-09-30", "monto" to "0.5"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "pago", "fecha" to "2026-09-30", "hora" to null, "monto" to 1L, "nota" to "", "estado" to "pendiente", "creadoEn" to "2026-09-28T18:00:00.000Z", "cerradoEn" to null)),
        utc = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "pago", "fecha" to "2026-09-30", "hora" to null, "monto" to 1L, "nota" to "", "estado" to "pendiente", "creadoEn" to "2026-09-28T18:00:00.000Z", "cerradoEn" to null)),
    )

    /** crearCompromiso sin fecha */
    @Test fun caso28_crearCompromisoSinFecha() = revisar(
        "crearCompromiso sin fecha",
        m("op" to "crearCompromiso", "antes" to null, "params" to m("clienteKey" to "-NcobroFijo01", "fecha" to "  "), "ahoraMs" to 1790618400000L),
        mty = null,
        utc = null,
    )

    /** cerrarCompromiso cumplido */
    @Test fun caso29_cerrarCompromisoCumplido() = revisar(
        "cerrarCompromiso cumplido",
        m("op" to "cerrarCompromiso", "antes" to null, "params" to m("key" to "-NcmpFijo", "estado" to "cumplido"), "ahoraMs" to 1768282200007L),
        mty = m("tipo" to "update", "ruta" to "compromisos/-NcmpFijo", "valor" to m("estado" to "cumplido", "cerradoEn" to "2026-01-13T05:30:00.007Z")),
        utc = m("tipo" to "update", "ruta" to "compromisos/-NcmpFijo", "valor" to m("estado" to "cumplido", "cerradoEn" to "2026-01-13T05:30:00.007Z")),
    )

    /** cerrarCompromiso incumplido */
    @Test fun caso30_cerrarCompromisoIncumplido() = revisar(
        "cerrarCompromiso incumplido",
        m("op" to "cerrarCompromiso", "antes" to null, "params" to m("key" to "-NcmpFijo", "estado" to "incumplido"), "ahoraMs" to 1623817800250L),
        mty = m("tipo" to "update", "ruta" to "compromisos/-NcmpFijo", "valor" to m("estado" to "incumplido", "cerradoEn" to "2021-06-16T04:30:00.250Z")),
        utc = m("tipo" to "update", "ruta" to "compromisos/-NcmpFijo", "valor" to m("estado" to "incumplido", "cerradoEn" to "2021-06-16T04:30:00.250Z")),
    )

    /** cerrarCompromiso estado inválido */
    @Test fun caso31_cerrarCompromisoEstadoInvalido() = revisar(
        "cerrarCompromiso estado inv\u00E1lido",
        m("op" to "cerrarCompromiso", "antes" to null, "params" to m("key" to "-NcmpFijo", "estado" to "hecho"), "ahoraMs" to 1790618400000L),
        mty = null,
        utc = null,
    )

    /** cerrarCompromiso clave con punto */
    @Test fun caso32_cerrarCompromisoClaveConPunto() = revisar(
        "cerrarCompromiso clave con punto",
        m("op" to "cerrarCompromiso", "antes" to null, "params" to m("key" to "a.b", "estado" to "vencido"), "ahoraMs" to 1790618400000L),
        mty = null,
        utc = null,
    )

    /** reabrirCompromiso */
    @Test fun caso33_reabrirCompromiso() = revisar(
        "reabrirCompromiso",
        m("op" to "reabrirCompromiso", "antes" to null, "params" to m("key" to "-NcmpFijo"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "compromisos/-NcmpFijo", "valor" to m("estado" to "pendiente", "cerradoEn" to null)),
        utc = m("tipo" to "update", "ruta" to "compromisos/-NcmpFijo", "valor" to m("estado" to "pendiente", "cerradoEn" to null)),
    )

    /** decidir(): cobroRapido normal → Escribir */
    @Test fun decidir01_cobroRapidoNormal() = decide(
        "cobroRapido normal",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        espera = "Escribir",
    )

    /** decidir(): cobroRapido casi medianoche → Escribir */
    @Test fun decidir02_cobroRapidoCasiMedianoche() = decide(
        "cobroRapido casi medianoche",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1768282200007L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "12/1/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "13/1/2026", "monto" to 304L, "nota" to "")))),
        espera = "Escribir",
    )

    /** decidir(): cobroRapido verano 2021 → Escribir */
    @Test fun decidir03_cobroRapidoVerano2021() = decide(
        "cobroRapido verano 2021",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1623817800250L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "15/6/2021", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "16/6/2021", "monto" to 304L, "nota" to "")))),
        espera = "Escribir",
    )

    /** decidir(): cobroRapido sin pagos ni historial, cuota con centavos → Escribir */
    @Test fun decidir04_cobroRapidoSinPagosNiHistorialCuotaConCentavos() = decide(
        "cobroRapido sin pagos ni historial, cuota con centavos",
        m("op" to "cobroRapido", "antes" to m("numeroPagos" to 30L, "cuotaSemanal" to 304.5), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 1L, "historialPagos" to l(m("fecha" to "28/9/2026", "monto" to 304.5, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 1L, "historialPagos" to l(m("fecha" to "28/9/2026", "monto" to 304.5, "nota" to "")))),
        espera = "Escribir",
    )

    /** decidir(): cobroRapido de ruta sin cuota (Firebase lo rechaza) → Rechazada */
    @Test fun decidir05_cobroRapidoDeRutaSinCuotaFirebaseLoRechaza() = decide(
        "cobroRapido de ruta sin cuota (Firebase lo rechaza)",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 20L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "nota" to "")))),
        espera = "Rechazada",
    )

    /** decidir(): cobroRapido historial como objeto → Escribir */
    @Test fun decidir06_cobroRapidoHistorialComoObjeto() = decide(
        "cobroRapido historial como objeto",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to m("0" to m("fecha" to "7/9/2026", "monto" to 304L), "2" to m("fecha" to "21/9/2026", "monto" to 304L), "-Nx" to m("fecha" to "1/9/2026", "monto" to 1L))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "7/9/2026", "monto" to 304L), m("fecha" to "21/9/2026", "monto" to 304L), m("fecha" to "1/9/2026", "monto" to 1L), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "7/9/2026", "monto" to 304L), m("fecha" to "21/9/2026", "monto" to 304L), m("fecha" to "1/9/2026", "monto" to 1L), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        espera = "Escribir",
    )

    /** decidir(): cobroRapido historial con hueco (Firebase lo rechaza) → Rechazada */
    @Test fun decidir07_cobroRapidoHistorialConHuecoFirebaseLoRechaza() = decide(
        "cobroRapido historial con hueco (Firebase lo rechaza)",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "7/9/2026", "monto" to 304L, "nota" to ""), null, m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "7/9/2026", "monto" to 304L, "nota" to ""), null, m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "7/9/2026", "monto" to 304L, "nota" to ""), null, m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        espera = "Rechazada",
    )

    /** decidir(): cobroRapido pagos guardados como texto → Escribir */
    @Test fun decidir08_cobroRapidoPagosGuardadosComoTexto() = decide(
        "cobroRapido pagos guardados como texto",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to "3", "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to "31", "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to "31", "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        espera = "Escribir",
    )

    /** decidir(): togglePago marca el siguiente → Escribir */
    @Test fun decidir09_togglePagoMarcaElSiguiente() = decide(
        "togglePago marca el siguiente",
        m("op" to "togglePago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "num" to 21L), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        espera = "Escribir",
    )

    /** decidir(): togglePago desmarca → Escribir */
    @Test fun decidir10_togglePagoDesmarca() = decide(
        "togglePago desmarca",
        m("op" to "togglePago", "antes" to m("pagosRealizados" to 2L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "num" to 2L), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 1L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 1L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to "")))),
        espera = "Escribir",
    )

    /** decidir(): togglePago desmarca el primero → Escribir */
    @Test fun decidir11_togglePagoDesmarcaElPrimero() = decide(
        "togglePago desmarca el primero",
        m("op" to "togglePago", "antes" to m("pagosRealizados" to 2L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "num" to 1L), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 0L, "historialPagos" to l())),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 0L, "historialPagos" to l())),
        espera = "Escribir",
    )

    /** decidir(): registrarPago la cuota → Escribir */
    @Test fun decidir12_registrarPagoLaCuota() = decide(
        "registrarPago la cuota",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoParam" to 304L, "notaParam" to null), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        espera = "Escribir",
    )

    /** decidir(): registrarPago abono parcial → Escribir */
    @Test fun decidir13_registrarPagoAbonoParcial() = decide(
        "registrarPago abono parcial",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoParam" to 200L, "notaParam" to ""), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 200L, "nota" to "Abono parcial")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 200L, "nota" to "Abono parcial")))),
        espera = "Escribir",
    )

    /** decidir(): registrarPago pago extra → Escribir */
    @Test fun decidir14_registrarPagoPagoExtra() = decide(
        "registrarPago pago extra",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoParam" to 500L, "notaParam" to null), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 500L, "nota" to "Pago extra")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 500L, "nota" to "Pago extra")))),
        espera = "Escribir",
    )

    /** decidir(): registrarPago distinto con nota → Escribir */
    @Test fun decidir15_registrarPagoDistintoConNota() = decide(
        "registrarPago distinto con nota",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoParam" to 200L, "notaParam" to "pag\u00F3 la esposa"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 200L, "nota" to "pag\u00F3 la esposa \u00B7 ")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 200L, "nota" to "pag\u00F3 la esposa \u00B7 ")))),
        espera = "Escribir",
    )

    /** decidir(): registrarPago monto del modal → Escribir */
    @Test fun decidir16_registrarPagoMontoDelModal() = decide(
        "registrarPago monto del modal",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoCampo" to " 350.50", "notaCampo" to "del modal"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 350.5, "nota" to "del modal \u00B7 ")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 350.5, "nota" to "del modal \u00B7 ")))),
        espera = "Escribir",
    )

    /** decidir(): registrarPago modal vacío cae a la cuota → Escribir */
    @Test fun decidir17_registrarPagoModalVacioCaeALaCuota() = decide(
        "registrarPago modal vac\u00EDo cae a la cuota",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoParam" to null, "notaParam" to null, "montoCampo" to ""), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        espera = "Escribir",
    )

    /** decidir(): registrarPago cuota como texto → Escribir */
    @Test fun decidir18_registrarPagoCuotaComoTexto() = decide(
        "registrarPago cuota como texto",
        m("op" to "registrarPago", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to "304", "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01", "montoParam" to 304L, "notaParam" to ""), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "Pago extra")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "Pago extra")))),
        espera = "Escribir",
    )

    /** decidir(): crearCompromiso de pago → Escribir */
    @Test fun decidir19_crearCompromisoDePago() = decide(
        "crearCompromiso de pago",
        m("op" to "crearCompromiso", "antes" to null, "params" to m("clienteKey" to " -NcobroFijo01 ", "tipo" to "pago", "fecha" to "2026-01-15", "hora" to "10:30", "monto" to "\$1,050.50", "nota" to "  el jueves  "), "ahoraMs" to 1768282200007L),
        mty = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "pago", "fecha" to "2026-01-15", "hora" to "10:30", "monto" to 1051L, "nota" to "el jueves", "estado" to "pendiente", "creadoEn" to "2026-01-13T05:30:00.007Z", "cerradoEn" to null)),
        utc = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "pago", "fecha" to "2026-01-15", "hora" to "10:30", "monto" to 1051L, "nota" to "el jueves", "estado" to "pendiente", "creadoEn" to "2026-01-13T05:30:00.007Z", "cerradoEn" to null)),
        espera = "Escribir",
    )

    /** decidir(): crearCompromiso nota sin hora → Escribir */
    @Test fun decidir20_crearCompromisoNotaSinHora() = decide(
        "crearCompromiso nota sin hora",
        m("op" to "crearCompromiso", "antes" to null, "params" to m("clienteKey" to "-NcobroFijo01", "tipo" to "nota", "fecha" to "2026-09-30", "hora" to "\u00A0 ", "monto" to "500", "nota" to "est\u00E1 despu\u00E9s de las 6"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "nota", "fecha" to "2026-09-30", "hora" to null, "monto" to null, "nota" to "est\u00E1 despu\u00E9s de las 6", "estado" to "pendiente", "creadoEn" to "2026-09-28T18:00:00.000Z", "cerradoEn" to null)),
        utc = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "nota", "fecha" to "2026-09-30", "hora" to null, "monto" to null, "nota" to "est\u00E1 despu\u00E9s de las 6", "estado" to "pendiente", "creadoEn" to "2026-09-28T18:00:00.000Z", "cerradoEn" to null)),
        espera = "Escribir",
    )

    /** decidir(): crearCompromiso monto ilegible → Escribir */
    @Test fun decidir21_crearCompromisoMontoIlegible() = decide(
        "crearCompromiso monto ilegible",
        m("op" to "crearCompromiso", "antes" to null, "params" to m("clienteKey" to "-NcobroFijo01", "tipo" to "pago", "fecha" to "2021-06-16", "monto" to "abc"), "ahoraMs" to 1623817800250L),
        mty = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "pago", "fecha" to "2021-06-16", "hora" to null, "monto" to null, "nota" to "", "estado" to "pendiente", "creadoEn" to "2021-06-16T04:30:00.250Z", "cerradoEn" to null)),
        utc = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "pago", "fecha" to "2021-06-16", "hora" to null, "monto" to null, "nota" to "", "estado" to "pendiente", "creadoEn" to "2021-06-16T04:30:00.250Z", "cerradoEn" to null)),
        espera = "Escribir",
    )

    /** decidir(): crearCompromiso monto 0.5 redondea a 1 → Escribir */
    @Test fun decidir22_crearCompromisoMonto05RedondeaA1() = decide(
        "crearCompromiso monto 0.5 redondea a 1",
        m("op" to "crearCompromiso", "antes" to null, "params" to m("clienteKey" to "-NcobroFijo01", "fecha" to "2026-09-30", "monto" to "0.5"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "pago", "fecha" to "2026-09-30", "hora" to null, "monto" to 1L, "nota" to "", "estado" to "pendiente", "creadoEn" to "2026-09-28T18:00:00.000Z", "cerradoEn" to null)),
        utc = m("tipo" to "push", "ruta" to "compromisos", "valor" to m("clienteKey" to "-NcobroFijo01", "tipo" to "pago", "fecha" to "2026-09-30", "hora" to null, "monto" to 1L, "nota" to "", "estado" to "pendiente", "creadoEn" to "2026-09-28T18:00:00.000Z", "cerradoEn" to null)),
        espera = "Escribir",
    )

    /** decidir(): cerrarCompromiso cumplido → Escribir */
    @Test fun decidir23_cerrarCompromisoCumplido() = decide(
        "cerrarCompromiso cumplido",
        m("op" to "cerrarCompromiso", "antes" to null, "params" to m("key" to "-NcmpFijo", "estado" to "cumplido"), "ahoraMs" to 1768282200007L),
        mty = m("tipo" to "update", "ruta" to "compromisos/-NcmpFijo", "valor" to m("estado" to "cumplido", "cerradoEn" to "2026-01-13T05:30:00.007Z")),
        utc = m("tipo" to "update", "ruta" to "compromisos/-NcmpFijo", "valor" to m("estado" to "cumplido", "cerradoEn" to "2026-01-13T05:30:00.007Z")),
        espera = "Escribir",
    )

    /** decidir(): cerrarCompromiso incumplido → Escribir */
    @Test fun decidir24_cerrarCompromisoIncumplido() = decide(
        "cerrarCompromiso incumplido",
        m("op" to "cerrarCompromiso", "antes" to null, "params" to m("key" to "-NcmpFijo", "estado" to "incumplido"), "ahoraMs" to 1623817800250L),
        mty = m("tipo" to "update", "ruta" to "compromisos/-NcmpFijo", "valor" to m("estado" to "incumplido", "cerradoEn" to "2021-06-16T04:30:00.250Z")),
        utc = m("tipo" to "update", "ruta" to "compromisos/-NcmpFijo", "valor" to m("estado" to "incumplido", "cerradoEn" to "2021-06-16T04:30:00.250Z")),
        espera = "Escribir",
    )

    /** decidir(): cerrarCompromiso clave con punto → Rechazada */
    @Test fun decidir25_cerrarCompromisoClaveConPunto() = decide(
        "cerrarCompromiso clave con punto",
        m("op" to "cerrarCompromiso", "antes" to null, "params" to m("key" to "a.b", "estado" to "vencido"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "compromisos/a.b", "valor" to m("estado" to "vencido", "cerradoEn" to "2026-09-28T18:00:00.000Z")),
        utc = m("tipo" to "update", "ruta" to "compromisos/a.b", "valor" to m("estado" to "vencido", "cerradoEn" to "2026-09-28T18:00:00.000Z")),
        espera = "Rechazada",
    )

    /** decidir(): reabrirCompromiso → Escribir */
    @Test fun decidir26_reabrirCompromiso() = decide(
        "reabrirCompromiso",
        m("op" to "reabrirCompromiso", "antes" to null, "params" to m("key" to "-NcmpFijo"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "compromisos/-NcmpFijo", "valor" to m("estado" to "pendiente", "cerradoEn" to null)),
        utc = m("tipo" to "update", "ruta" to "compromisos/-NcmpFijo", "valor" to m("estado" to "pendiente", "cerradoEn" to null)),
        espera = "Escribir",
    )

    /** decidir(): cobroRapido normal, con la ruta cambiada → Difiere */
    @Test fun decidir27_cobroRapidoNormalConLaRutaCambiada() = decide(
        "cobroRapido normal, con la ruta cambiada",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 20L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01X", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01X", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        espera = "Difiere",
    )

    /** decidir(): cobroRapido a un liquidado que JS sí escribe → Difiere */
    @Test fun decidir28_cobroRapidoAUnLiquidadoQueJSSiEscribe() = decide(
        "cobroRapido a un liquidado que JS s\u00ED escribe",
        m("op" to "cobroRapido", "antes" to m("pagosRealizados" to 30L, "numeroPagos" to 30L, "cuotaSemanal" to 304L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"))), "params" to m("k" to "-NcobroFijo01"), "ahoraMs" to 1790618400000L),
        mty = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        utc = m("tipo" to "update", "ruta" to "clientes/-NcobroFijo01", "valor" to m("pagosRealizados" to 21L, "historialPagos" to l(m("fecha" to "21/9/2026", "monto" to 304L, "nota" to ""), m("fecha" to "14/9/2026", "metodo" to "efectivo", "monto" to 200L, "nota" to "Abono parcial"), m("fecha" to "28/9/2026", "monto" to 304L, "nota" to "")))),
        espera = "Difiere",
    )

    /** String(n) de JS. */
    @Test fun numeroComoTextoDeJs() {
        assertEquals("0", Escrituras.numeroJs(0.0))
        assertEquals("4", Escrituras.numeroJs(4.0))
        assertEquals("304", Escrituras.numeroJs(304.0))
        assertEquals("304.5", Escrituras.numeroJs(304.5))
        assertEquals("1000", Escrituras.numeroJs(1000.0))
        assertEquals("1250.75", Escrituras.numeroJs(1250.75))
        assertEquals("0.30000000000000004", Escrituras.numeroJs(0.30000000000000004))
        assertEquals("99.995", Escrituras.numeroJs(99.995))
        assertEquals("1e+21", Escrituras.numeroJs(1e+21))
        assertEquals("1.5e+21", Escrituras.numeroJs(1.5e+21))
        assertEquals("1e-7", Escrituras.numeroJs(1e-7))
        assertEquals("0.0000015", Escrituras.numeroJs(0.0000015))
        assertEquals("123456789012345680000", Escrituras.numeroJs(123456789012345680000.0))
        assertEquals("-1250", Escrituras.numeroJs(-1250.0))
        assertEquals("0.000001", Escrituras.numeroJs(0.000001))
    }

    /** parseFloat(s) de JS. */
    @Test fun parseFloatDeJs() {
        assertEquals("", Double.NaN, Escrituras.parseFloatJs(""), 0.0)
        assertEquals("350", 350.0, Escrituras.parseFloatJs("350"), 0.0)
        assertEquals(" 1e3x", 1000.0, Escrituras.parseFloatJs(" 1e3x"), 0.0)
        assertEquals("1.e5", 100000.0, Escrituras.parseFloatJs("1.e5"), 0.0)
        assertEquals(".e5", Double.NaN, Escrituras.parseFloatJs(".e5"), 0.0)
        assertEquals("-.5", -0.5, Escrituras.parseFloatJs("-.5"), 0.0)
        assertEquals("12abc", 12.0, Escrituras.parseFloatJs("12abc"), 0.0)
        assertEquals("abc", Double.NaN, Escrituras.parseFloatJs("abc"), 0.0)
        assertEquals("Infinityx", Double.POSITIVE_INFINITY, Escrituras.parseFloatJs("Infinityx"), 0.0)
        assertEquals("-Infinity", Double.NEGATIVE_INFINITY, Escrituras.parseFloatJs("-Infinity"), 0.0)
        assertEquals("\u00A0\u3000 20", 20.0, Escrituras.parseFloatJs("\u00A0\u3000 20"), 0.0)
        assertEquals("0x1A", 0.0, Escrituras.parseFloatJs("0x1A"), 0.0)
        assertEquals("1.2.3", 1.2, Escrituras.parseFloatJs("1.2.3"), 0.0)
    }

    /** Number(s) de JS. */
    @Test fun textoANumeroDeJs() {
        assertEquals("", 0.0, Escrituras.textoANumero(""), 0.0)
        assertEquals(" 12 ", 12.0, Escrituras.textoANumero(" 12 "), 0.0)
        assertEquals("0x1A", 26.0, Escrituras.textoANumero("0x1A"), 0.0)
        assertEquals("0b101", 5.0, Escrituras.textoANumero("0b101"), 0.0)
        assertEquals("0o17", 15.0, Escrituras.textoANumero("0o17"), 0.0)
        assertEquals("12abc", Double.NaN, Escrituras.textoANumero("12abc"), 0.0)
        assertEquals("1e3", 1000.0, Escrituras.textoANumero("1e3"), 0.0)
        assertEquals("-Infinity", Double.NEGATIVE_INFINITY, Escrituras.textoANumero("-Infinity"), 0.0)
        assertEquals("\u2028 5 \uFEFF", 5.0, Escrituras.textoANumero("\u2028 5 \uFEFF"), 0.0)
        assertEquals(".5", 0.5, Escrituras.textoANumero(".5"), 0.0)
        assertEquals("5.", 5.0, Escrituras.textoANumero("5."), 0.0)
        assertEquals("+-5", Double.NaN, Escrituras.textoANumero("+-5"), 0.0)
    }

    /** s.trim() de JS: NBSP, U+3000, BOM y separadores sí; U+200B, U+0085 y U+180E no. */
    @Test fun recorteDeJs() {
        assertEquals("a b", Escrituras.recortarJs("  a b  "))
        assertEquals("x", Escrituras.recortarJs("\u00A0x\u3000"))
        assertEquals("y", Escrituras.recortarJs("\uFEFF\u2028y\u2029"))
        assertEquals("\u200Bz", Escrituras.recortarJs("\u200Bz"))
        assertEquals("\u0085w", Escrituras.recortarJs("\u0085w"))
        assertEquals("\u180Ev", Escrituras.recortarJs("\u180Ev"))
    }

    /** toISOString() y toLocaleDateString('es-MX') en las dos zonas. */
    @Test fun fechasDeJs() {
        assertEquals("2026-09-28T18:00:00.000Z", Escrituras.isoUtc(1790618400000L))
        assertEquals("28/9/2026", Escrituras.fechaLocal(1790618400000L, zona("America/Monterrey")))
        assertEquals("28/9/2026", Escrituras.fechaLocal(1790618400000L, zona("UTC")))
        assertEquals("2026-01-13T05:30:00.007Z", Escrituras.isoUtc(1768282200007L))
        assertEquals("12/1/2026", Escrituras.fechaLocal(1768282200007L, zona("America/Monterrey")))
        assertEquals("13/1/2026", Escrituras.fechaLocal(1768282200007L, zona("UTC")))
        assertEquals("2021-06-16T04:30:00.250Z", Escrituras.isoUtc(1623817800250L))
        assertEquals("15/6/2021", Escrituras.fechaLocal(1623817800250L, zona("America/Monterrey")))
        assertEquals("16/6/2021", Escrituras.fechaLocal(1623817800250L, zona("UTC")))
        assertEquals("1970-01-01T00:00:00.000Z", Escrituras.isoUtc(0L))
        assertEquals("31/12/1969", Escrituras.fechaLocal(0L, zona("America/Monterrey")))
        assertEquals("1/1/1970", Escrituras.fechaLocal(0L, zona("UTC")))
        assertEquals("1969-12-31T23:59:59.999Z", Escrituras.isoUtc(-1L))
        assertEquals("31/12/1969", Escrituras.fechaLocal(-1L, zona("America/Monterrey")))
        assertEquals("31/12/1969", Escrituras.fechaLocal(-1L, zona("UTC")))
        assertEquals("2001-09-09T01:46:40.000Z", Escrituras.isoUtc(1000000000000L))
        assertEquals("8/9/2001", Escrituras.fechaLocal(1000000000000L, zona("America/Monterrey")))
        assertEquals("9/9/2001", Escrituras.fechaLocal(1000000000000L, zona("UTC")))
        assertEquals("2024-02-29T23:59:59.999Z", Escrituras.isoUtc(1709251199999L))
        assertEquals("29/2/2024", Escrituras.fechaLocal(1709251199999L, zona("America/Monterrey")))
        assertEquals("29/2/2024", Escrituras.fechaLocal(1709251199999L, zona("UTC")))
        assertEquals("+010000-01-01T00:00:00.000Z", Escrituras.isoUtc(253402300800000L))
        assertEquals("-000002-12-31T23:59:59.999Z", Escrituras.isoUtc(-62198755200001L))
        assertEquals("0000-01-01T00:00:00.000Z", Escrituras.isoUtc(-62167219200000L))
    }

    /** Object.values: los índices primero y en orden, aunque el mapa llegue revuelto (así llegará del SDK nativo). */
    @Test fun historialComoObjetoEnElOrdenDeJs() {
        val revuelto = linkedMapOf<String, Any?>("2" to "c", "b" to "x", "0" to "a", "10" to "d", "01" to "y", "1" to "b")
        assertEquals(l("a", "b", "c", "d", "x", "y"), Escrituras.historial(revuelto))
    }

    /** Los interruptores y los estados que comparte con compromisos.js. */
    @Test fun interruptoresYEstados() {
        assertTrue("el espejo de escrituras está apagado", Escrituras.ACTIVO)
        assertTrue("la escritura nativa está apagada", Escrituras.ESCRIBIR_NATIVO)
        assertEquals(listOf("pendiente", "cumplido", "incumplido", "vencido"), Escrituras.ESTADOS)
    }
}
