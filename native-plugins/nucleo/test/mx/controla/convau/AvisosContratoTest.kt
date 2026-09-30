package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.GregorianCalendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * AvisosContratoTest — los avisos del día, igual que los de JS (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * LOS ESPERADOS NO LOS ESCRIBIÓ NADIE A MANO. Salen de ejecutar el
 * renderHoy() y los dos avisos de producción (www/index.html) sobre la
 * cartera fija de abajo, y de capturar lo que le mandan al espejo:
 *
 *     node herramientas/espejo-avisos.mjs --junit
 *
 * El bloque entre los dos rótulos se pega tal cual. Si alguien cambia en
 * JS el texto o la hora de un aviso, `node herramientas/espejo-avisos.mjs`
 * avisa de que este archivo se quedó atrás.
 *
 * LA ZONA VA EXPLÍCITA en cada caso: en el teléfono es la del sistema,
 * pero aquí la del CI (UTC) haría que la prueba dijera otra cosa que el
 * teléfono. Tres zonas: Monterrey (la de campo), UTC y Matamoros (la
 * frontera de Tamaulipas, con horario de verano).
 *
 * Los once momentos son los que muerden: 7:59:59.999 y las 8:00 en punto
 * (el de la mañana pasa de hoy a mañana), 19:59:59.999 y las 20:00 en
 * punto (el de la noche deja de programarse), el último instante del
 * lunes y el primero del martes (el cobro del 28 deja de ser de hoy), el
 * sábado (mañana es domingo: 6 -> 0), el fin de año y las dos noches en
 * que Matamoros cambia la hora.
 *
 * La cartera, como la entrega Firebase Android (DataSnapshot.value): los
 * enteros son Long, el historial llega como lista o como mapa. Una trampa
 * por renglón: cobro de hoy, fecha con ceros ("28/09/2026", que NO es de
 * hoy), historial con claves de push, pago guardado como texto suelto,
 * fecha guardada como número, ruta, ruta cerrada a mano, liquidado,
 * vencido cuyo día es hoy, tipo ausente o vacío, "Miercoles" sin acento,
 * sin fecha de inicio, sin día de pago y sin pagosRealizados.
 *
 * Si falla, el mensaje dice el caso y la ruta de la primera diferencia
 * (EspejoArbol), no un "expected true but was false".
 *
 * DESDE LA v417 LOS AVISOS LOS PROGRAMA KOTLIN (AvisosNativos) con
 * AvisosContrato.decidir(). Sus pruebas usan los MISMOS esperados: con
 * el interruptor encendido tiene que programar a esa hora y con ese
 * texto (la noche, solo si JS la habría programado); apagado, cancelar.
 */
class AvisosContratoTest {

    private data class Caso(
        val zona: String,
        /** El momento en la hora local de `zona`, para leer el caso. */
        val cuando: String,
        val ahoraMs: Long,
        val cual: String,
        val esperado: Map<String, Any?>,
    )

    // ── CASO FIJO · generado con `node herramientas/espejo-avisos.mjs --junit` ──

    private val cartera: List<Pair<String, Map<String, Any?>>> = listOf(
        "-A01" to mapOf("tipo" to "convenio", "nombre" to "Al Corriente Lunes", "diaPago" to "Lunes", "numeroPagos" to 30L, "pagosRealizados" to 11L, "fechaInicio" to "2026-07-20", "cuotaSemanal" to 304L),
        "-A02" to mapOf("tipo" to "convenio", "nombre" to "Cobrado Hoy", "diaPago" to "Lunes", "numeroPagos" to 30L, "pagosRealizados" to 11L, "fechaInicio" to "2026-07-20", "historialPagos" to listOf(mapOf("fecha" to "21/9/2026", "monto" to 304L), mapOf("fecha" to "28/9/2026", "monto" to 304L, "nota" to ""))),
        "-A03" to mapOf("tipo" to "convenio", "nombre" to "Fecha Con Ceros", "diaPago" to "Lunes", "numeroPagos" to 30L, "pagosRealizados" to 11L, "fechaInicio" to "2026-07-20", "historialPagos" to listOf(mapOf("fecha" to "28/09/2026", "monto" to 304L))),
        "-A04" to mapOf("tipo" to "convenio", "nombre" to "Historial Con Claves", "diaPago" to "Lunes", "numeroPagos" to 30L, "pagosRealizados" to 11L, "fechaInicio" to "2026-07-20", "historialPagos" to mapOf("-Nq1" to mapOf("fecha" to "28/9/2026", "monto" to 420L))),
        "-A05" to mapOf("tipo" to "convenio", "nombre" to "Pago Como Texto", "diaPago" to "Lunes", "numeroPagos" to 30L, "pagosRealizados" to 11L, "fechaInicio" to "2026-07-20", "historialPagos" to listOf("28/9/2026")),
        "-A06" to mapOf("tipo" to "convenio", "nombre" to "Fecha Como Numero", "diaPago" to "Lunes", "numeroPagos" to 30L, "pagosRealizados" to 11L, "fechaInicio" to "2026-07-20", "historialPagos" to listOf(mapOf("fecha" to 2892026L, "monto" to 304L))),
        "-A07" to mapOf("tipo" to "ruta", "nombre" to "Ruta Lunes", "diaPago" to "Lunes"),
        "-A08" to mapOf("tipo" to "ruta", "nombre" to "Ruta Cerrada", "diaPago" to "Martes", "liquidadoManual" to true),
        "-A09" to mapOf("tipo" to "convenio", "nombre" to "Ya Liquidado", "diaPago" to "Martes", "numeroPagos" to 12L, "pagosRealizados" to 12L, "fechaInicio" to "2026-01-05"),
        "-A10" to mapOf("tipo" to "convenio", "nombre" to "Vencido De Lunes", "diaPago" to "Lunes", "numeroPagos" to 30L, "pagosRealizados" to 5L, "fechaInicio" to "2026-05-11"),
        "-A11" to mapOf("tipo" to "convenio", "nombre" to "Vencido De Jueves", "diaPago" to "Jueves", "numeroPagos" to 30L, "pagosRealizados" to 5L, "fechaInicio" to "2026-05-11"),
        "-A12" to mapOf("tipo" to "convenio", "nombre" to "Martes Al Corriente", "diaPago" to "Martes", "numeroPagos" to 40L, "pagosRealizados" to 11L, "fechaInicio" to "2026-07-21"),
        "-A13" to mapOf("nombre" to "Sin Tipo Martes", "diaPago" to "Martes", "numeroPagos" to 30L, "pagosRealizados" to 12L, "fechaInicio" to "2026-07-20"),
        "-A14" to mapOf("tipo" to "", "nombre" to "Miercoles Sin Acento", "diaPago" to "Miercoles", "numeroPagos" to 30L, "pagosRealizados" to 2L, "fechaInicio" to "2026-07-20"),
        "-A15" to mapOf("tipo" to "convenio", "nombre" to "Sin Fecha De Inicio", "diaPago" to "Martes", "numeroPagos" to 30L, "pagosRealizados" to 0L),
        "-A16" to mapOf("tipo" to "convenio", "nombre" to "Sin Dia De Pago", "numeroPagos" to 30L, "pagosRealizados" to 1L, "fechaInicio" to "2026-09-01"),
        "-A17" to mapOf("tipo" to "convenio", "nombre" to "Domingo", "diaPago" to "Domingo", "numeroPagos" to 30L, "pagosRealizados" to 12L, "fechaInicio" to "2026-07-19"),
        "-A18" to mapOf("tipo" to "convenio", "nombre" to "Viernes", "diaPago" to "Viernes", "numeroPagos" to 52L, "pagosRealizados" to 30L, "fechaInicio" to "2026-06-05"),
        "-A19" to mapOf("tipo" to "ruta", "nombre" to "Ruta Domingo", "diaPago" to "Domingo", "liquidadoManual" to false),
        "-A20" to mapOf("tipo" to "convenio", "nombre" to "Sabado Con Pagos", "diaPago" to "S\u00E1bado", "numeroPagos" to 30L, "pagosRealizados" to 11L, "fechaInicio" to "2026-07-18", "historialPagos" to listOf(mapOf("fecha" to "3/10/2026", "monto" to 300L), mapOf("fecha" to "7/3/2026"))),
        "-A21" to mapOf("tipo" to "convenio", "nombre" to "Sin Pagos Realizados", "diaPago" to "Lunes", "numeroPagos" to 30L, "fechaInicio" to "2026-09-21"),
        "-A22" to mapOf("tipo" to "convenio", "nombre" to "Cuota Con Decimales", "diaPago" to "Jueves", "numeroPagos" to 20L, "pagosRealizados" to 3L, "fechaInicio" to "2026-08-10", "cuotaSemanal" to 304.5),
        "-A23" to mapOf("tipo" to "ruta", "nombre" to "Ruta Sabado", "diaPago" to "S\u00E1bado", "numeroPagos" to 0L),
        "-A24" to mapOf("tipo" to "convenio", "nombre" to "Historial Con Hueco", "diaPago" to "Lunes", "numeroPagos" to 30L, "pagosRealizados" to 11L, "fechaInicio" to "2026-07-20", "historialPagos" to listOf(null, mapOf("fecha" to "28/9/2026", "monto" to 304L)))
    )

    private val casos: List<Caso> = listOf(
        Caso("America/Monterrey", "28/9/2026 12:00:00.000", 1790618400000L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790690400000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("America/Monterrey", "28/9/2026 12:00:00.000", 1790618400000L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to true, "hora" to "28/9/2026 20:00", "horaMs" to 1790647200000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("America/Monterrey", "28/9/2026 7:59:59.999", 1790603999999L, "manana",
            mapOf("pendientesManana" to 9, "vencidosTotal" to 6, "hora" to "28/9/2026 8:00", "horaMs" to 1790604000000L, "body" to "Hoy: 9 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("America/Monterrey", "28/9/2026 7:59:59.999", 1790603999999L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to true, "hora" to "28/9/2026 20:00", "horaMs" to 1790647200000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("America/Monterrey", "28/9/2026 8:00:00.000", 1790604000000L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790690400000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("America/Monterrey", "28/9/2026 8:00:00.000", 1790604000000L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to true, "hora" to "28/9/2026 20:00", "horaMs" to 1790647200000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("America/Monterrey", "28/9/2026 19:59:59.999", 1790647199999L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790690400000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("America/Monterrey", "28/9/2026 19:59:59.999", 1790647199999L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to true, "hora" to "28/9/2026 20:00", "horaMs" to 1790647200000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("America/Monterrey", "28/9/2026 20:00:00.000", 1790647200000L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790690400000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("America/Monterrey", "28/9/2026 20:00:00.000", 1790647200000L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to false, "hora" to "28/9/2026 20:00", "horaMs" to 1790647200000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("America/Monterrey", "28/9/2026 23:59:59.999", 1790661599999L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790690400000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("America/Monterrey", "28/9/2026 23:59:59.999", 1790661599999L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to false, "hora" to "28/9/2026 20:00", "horaMs" to 1790647200000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("America/Monterrey", "29/9/2026 0:00:00.000", 1790661600000L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790690400000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("America/Monterrey", "29/9/2026 0:00:00.000", 1790661600000L, "noche",
            mapOf("pendientesHoy" to 3, "seProgramaria" to true, "hora" to "29/9/2026 20:00", "horaMs" to 1790733600000L, "body" to "A\u00FAn tienes 3 clientes de hoy sin marcar como visitado.")),
        Caso("America/Monterrey", "3/10/2026 18:30:00.000", 1791073800000L, "manana",
            mapOf("pendientesManana" to 1, "vencidosTotal" to 7, "hora" to "4/10/2026 8:00", "horaMs" to 1791122400000L, "body" to "Hoy: 1 cobro programado \u00B7 7 vencidos en cartera.")),
        Caso("America/Monterrey", "3/10/2026 18:30:00.000", 1791073800000L, "noche",
            mapOf("pendientesHoy" to 0, "seProgramaria" to false, "hora" to "3/10/2026 20:00", "horaMs" to 1791079200000L, "body" to "A\u00FAn tienes 0 clientes de hoy sin marcar como visitado.")),
        Caso("America/Monterrey", "31/12/2026 21:00:00.000", 1798772400000L, "manana",
            mapOf("pendientesManana" to 1, "vencidosTotal" to 18, "hora" to "1/1/2027 8:00", "horaMs" to 1798812000000L, "body" to "Hoy: 1 cobro programado \u00B7 18 vencidos en cartera.")),
        Caso("America/Monterrey", "31/12/2026 21:00:00.000", 1798772400000L, "noche",
            mapOf("pendientesHoy" to 2, "seProgramaria" to false, "hora" to "31/12/2026 20:00", "horaMs" to 1798768800000L, "body" to "A\u00FAn tienes 2 clientes de hoy sin marcar como visitado.")),
        Caso("America/Monterrey", "7/3/2026 22:00:00.000", 1772942400000L, "manana",
            mapOf("pendientesManana" to 1, "vencidosTotal" to 0, "hora" to "8/3/2026 8:00", "horaMs" to 1772978400000L, "body" to "Hoy: 1 cobro programado.")),
        Caso("America/Monterrey", "7/3/2026 22:00:00.000", 1772942400000L, "noche",
            mapOf("pendientesHoy" to 0, "seProgramaria" to false, "hora" to "7/3/2026 20:00", "horaMs" to 1772935200000L, "body" to "A\u00FAn tienes 0 clientes de hoy sin marcar como visitado.")),
        Caso("America/Monterrey", "31/10/2026 22:00:00.000", 1793505600000L, "manana",
            mapOf("pendientesManana" to 1, "vencidosTotal" to 17, "hora" to "1/11/2026 8:00", "horaMs" to 1793541600000L, "body" to "Hoy: 1 cobro programado \u00B7 17 vencidos en cartera.")),
        Caso("America/Monterrey", "31/10/2026 22:00:00.000", 1793505600000L, "noche",
            mapOf("pendientesHoy" to 1, "seProgramaria" to false, "hora" to "31/10/2026 20:00", "horaMs" to 1793498400000L, "body" to "A\u00FAn tienes 1 cliente de hoy sin marcar como visitado.")),
        Caso("UTC", "28/9/2026 12:00:00.000", 1790596800000L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790668800000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("UTC", "28/9/2026 12:00:00.000", 1790596800000L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to true, "hora" to "28/9/2026 20:00", "horaMs" to 1790625600000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("UTC", "28/9/2026 7:59:59.999", 1790582399999L, "manana",
            mapOf("pendientesManana" to 9, "vencidosTotal" to 6, "hora" to "28/9/2026 8:00", "horaMs" to 1790582400000L, "body" to "Hoy: 9 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("UTC", "28/9/2026 7:59:59.999", 1790582399999L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to true, "hora" to "28/9/2026 20:00", "horaMs" to 1790625600000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("UTC", "28/9/2026 8:00:00.000", 1790582400000L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790668800000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("UTC", "28/9/2026 8:00:00.000", 1790582400000L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to true, "hora" to "28/9/2026 20:00", "horaMs" to 1790625600000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("UTC", "28/9/2026 19:59:59.999", 1790625599999L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790668800000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("UTC", "28/9/2026 19:59:59.999", 1790625599999L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to true, "hora" to "28/9/2026 20:00", "horaMs" to 1790625600000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("UTC", "28/9/2026 20:00:00.000", 1790625600000L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790668800000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("UTC", "28/9/2026 20:00:00.000", 1790625600000L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to false, "hora" to "28/9/2026 20:00", "horaMs" to 1790625600000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("UTC", "28/9/2026 23:59:59.999", 1790639999999L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790668800000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("UTC", "28/9/2026 23:59:59.999", 1790639999999L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to false, "hora" to "28/9/2026 20:00", "horaMs" to 1790625600000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("UTC", "29/9/2026 0:00:00.000", 1790640000000L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790668800000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("UTC", "29/9/2026 0:00:00.000", 1790640000000L, "noche",
            mapOf("pendientesHoy" to 3, "seProgramaria" to true, "hora" to "29/9/2026 20:00", "horaMs" to 1790712000000L, "body" to "A\u00FAn tienes 3 clientes de hoy sin marcar como visitado.")),
        Caso("UTC", "3/10/2026 18:30:00.000", 1791052200000L, "manana",
            mapOf("pendientesManana" to 1, "vencidosTotal" to 7, "hora" to "4/10/2026 8:00", "horaMs" to 1791100800000L, "body" to "Hoy: 1 cobro programado \u00B7 7 vencidos en cartera.")),
        Caso("UTC", "3/10/2026 18:30:00.000", 1791052200000L, "noche",
            mapOf("pendientesHoy" to 0, "seProgramaria" to false, "hora" to "3/10/2026 20:00", "horaMs" to 1791057600000L, "body" to "A\u00FAn tienes 0 clientes de hoy sin marcar como visitado.")),
        Caso("UTC", "31/12/2026 21:00:00.000", 1798750800000L, "manana",
            mapOf("pendientesManana" to 1, "vencidosTotal" to 17, "hora" to "1/1/2027 8:00", "horaMs" to 1798790400000L, "body" to "Hoy: 1 cobro programado \u00B7 17 vencidos en cartera.")),
        Caso("UTC", "31/12/2026 21:00:00.000", 1798750800000L, "noche",
            mapOf("pendientesHoy" to 2, "seProgramaria" to false, "hora" to "31/12/2026 20:00", "horaMs" to 1798747200000L, "body" to "A\u00FAn tienes 2 clientes de hoy sin marcar como visitado.")),
        Caso("UTC", "7/3/2026 22:00:00.000", 1772920800000L, "manana",
            mapOf("pendientesManana" to 1, "vencidosTotal" to 0, "hora" to "8/3/2026 8:00", "horaMs" to 1772956800000L, "body" to "Hoy: 1 cobro programado.")),
        Caso("UTC", "7/3/2026 22:00:00.000", 1772920800000L, "noche",
            mapOf("pendientesHoy" to 0, "seProgramaria" to false, "hora" to "7/3/2026 20:00", "horaMs" to 1772913600000L, "body" to "A\u00FAn tienes 0 clientes de hoy sin marcar como visitado.")),
        Caso("UTC", "31/10/2026 22:00:00.000", 1793484000000L, "manana",
            mapOf("pendientesManana" to 1, "vencidosTotal" to 17, "hora" to "1/11/2026 8:00", "horaMs" to 1793520000000L, "body" to "Hoy: 1 cobro programado \u00B7 17 vencidos en cartera.")),
        Caso("UTC", "31/10/2026 22:00:00.000", 1793484000000L, "noche",
            mapOf("pendientesHoy" to 1, "seProgramaria" to false, "hora" to "31/10/2026 20:00", "horaMs" to 1793476800000L, "body" to "A\u00FAn tienes 1 cliente de hoy sin marcar como visitado.")),
        Caso("America/Matamoros", "28/9/2026 12:00:00.000", 1790614800000L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790686800000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("America/Matamoros", "28/9/2026 12:00:00.000", 1790614800000L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to true, "hora" to "28/9/2026 20:00", "horaMs" to 1790643600000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("America/Matamoros", "28/9/2026 7:59:59.999", 1790600399999L, "manana",
            mapOf("pendientesManana" to 9, "vencidosTotal" to 6, "hora" to "28/9/2026 8:00", "horaMs" to 1790600400000L, "body" to "Hoy: 9 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("America/Matamoros", "28/9/2026 7:59:59.999", 1790600399999L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to true, "hora" to "28/9/2026 20:00", "horaMs" to 1790643600000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("America/Matamoros", "28/9/2026 8:00:00.000", 1790600400000L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790686800000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("America/Matamoros", "28/9/2026 8:00:00.000", 1790600400000L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to true, "hora" to "28/9/2026 20:00", "horaMs" to 1790643600000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("America/Matamoros", "28/9/2026 19:59:59.999", 1790643599999L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790686800000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("America/Matamoros", "28/9/2026 19:59:59.999", 1790643599999L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to true, "hora" to "28/9/2026 20:00", "horaMs" to 1790643600000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("America/Matamoros", "28/9/2026 20:00:00.000", 1790643600000L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790686800000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("America/Matamoros", "28/9/2026 20:00:00.000", 1790643600000L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to false, "hora" to "28/9/2026 20:00", "horaMs" to 1790643600000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("America/Matamoros", "28/9/2026 23:59:59.999", 1790657999999L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790686800000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("America/Matamoros", "28/9/2026 23:59:59.999", 1790657999999L, "noche",
            mapOf("pendientesHoy" to 6, "seProgramaria" to false, "hora" to "28/9/2026 20:00", "horaMs" to 1790643600000L, "body" to "A\u00FAn tienes 6 clientes de hoy sin marcar como visitado.")),
        Caso("America/Matamoros", "29/9/2026 0:00:00.000", 1790658000000L, "manana",
            mapOf("pendientesManana" to 3, "vencidosTotal" to 6, "hora" to "29/9/2026 8:00", "horaMs" to 1790686800000L, "body" to "Hoy: 3 cobros programados \u00B7 6 vencidos en cartera.")),
        Caso("America/Matamoros", "29/9/2026 0:00:00.000", 1790658000000L, "noche",
            mapOf("pendientesHoy" to 3, "seProgramaria" to true, "hora" to "29/9/2026 20:00", "horaMs" to 1790730000000L, "body" to "A\u00FAn tienes 3 clientes de hoy sin marcar como visitado.")),
        Caso("America/Matamoros", "3/10/2026 18:30:00.000", 1791070200000L, "manana",
            mapOf("pendientesManana" to 1, "vencidosTotal" to 7, "hora" to "4/10/2026 8:00", "horaMs" to 1791118800000L, "body" to "Hoy: 1 cobro programado \u00B7 7 vencidos en cartera.")),
        Caso("America/Matamoros", "3/10/2026 18:30:00.000", 1791070200000L, "noche",
            mapOf("pendientesHoy" to 0, "seProgramaria" to false, "hora" to "3/10/2026 20:00", "horaMs" to 1791075600000L, "body" to "A\u00FAn tienes 0 clientes de hoy sin marcar como visitado.")),
        Caso("America/Matamoros", "31/12/2026 21:00:00.000", 1798772400000L, "manana",
            mapOf("pendientesManana" to 1, "vencidosTotal" to 18, "hora" to "1/1/2027 8:00", "horaMs" to 1798812000000L, "body" to "Hoy: 1 cobro programado \u00B7 18 vencidos en cartera.")),
        Caso("America/Matamoros", "31/12/2026 21:00:00.000", 1798772400000L, "noche",
            mapOf("pendientesHoy" to 2, "seProgramaria" to false, "hora" to "31/12/2026 20:00", "horaMs" to 1798768800000L, "body" to "A\u00FAn tienes 2 clientes de hoy sin marcar como visitado.")),
        Caso("America/Matamoros", "7/3/2026 22:00:00.000", 1772942400000L, "manana",
            mapOf("pendientesManana" to 1, "vencidosTotal" to 0, "hora" to "8/3/2026 8:00", "horaMs" to 1772974800000L, "body" to "Hoy: 1 cobro programado.")),
        Caso("America/Matamoros", "7/3/2026 22:00:00.000", 1772942400000L, "noche",
            mapOf("pendientesHoy" to 0, "seProgramaria" to false, "hora" to "7/3/2026 20:00", "horaMs" to 1772935200000L, "body" to "A\u00FAn tienes 0 clientes de hoy sin marcar como visitado.")),
        Caso("America/Matamoros", "31/10/2026 22:00:00.000", 1793502000000L, "manana",
            mapOf("pendientesManana" to 1, "vencidosTotal" to 17, "hora" to "1/11/2026 8:00", "horaMs" to 1793541600000L, "body" to "Hoy: 1 cobro programado \u00B7 17 vencidos en cartera.")),
        Caso("America/Matamoros", "31/10/2026 22:00:00.000", 1793502000000L, "noche",
            mapOf("pendientesHoy" to 1, "seProgramaria" to false, "hora" to "31/10/2026 20:00", "horaMs" to 1793494800000L, "body" to "A\u00FAn tienes 1 cliente de hoy sin marcar como visitado."))
    )

    // ── fin del caso fijo ──

    @Test
    fun losCasosFijosDanLoMismoQueJs() {
        val fallos = ArrayList<String>()
        for (c in casos) {
            val nativo = AvisosContrato.armar(cartera, c.cual, c.ahoraMs, TimeZone.getTimeZone(c.zona))
            val dif = EspejoArbol.primeraDiferencia(c.esperado, nativo)
            if (dif != null) fallos.add(c.zona + " · " + c.cuando + " · " + c.cual + " · " + dif)
        }
        assertEquals("", fallos.joinToString("\n"))
        // Las tres zonas y los dos avisos, en cada uno de los once momentos.
        assertEquals(66, casos.size)
    }

    @Test
    fun laZonaSeReconoce() {
        // TimeZone.getTimeZone() no falla con un nombre que no conoce:
        // devuelve GMT callado, y la prueba de arriba mediría otra cosa.
        for (z in listOf("America/Monterrey", "America/Matamoros")) {
            assertEquals(z, TimeZone.getTimeZone(z).id)
        }
    }

    @Test
    fun elCobroDeHoySeReconoceSoloSinCeros() {
        val mty = TimeZone.getTimeZone("America/Monterrey")
        val lunes = GregorianCalendar(mty).apply { clear(); set(2026, 8, 28, 12, 0, 0) }.timeInMillis
        assertEquals("28/9/2026", AvisosContrato.fechaDelHistorial(lunes, mty))
        fun pendientes(historial: Any?): Int {
            val c = mapOf("tipo" to "convenio", "diaPago" to "Lunes", "numeroPagos" to 30L,
                "pagosRealizados" to 11L, "fechaInicio" to "2026-07-20", "historialPagos" to historial)
            return AvisosContrato.conteos(listOf(AvisosContrato.desdeCrudo("-X", c)), lunes, mty).pendientesHoy
        }
        assertEquals("sin historial", 1, pendientes(null))
        assertEquals("cobro de hoy en lista", 0, pendientes(listOf(mapOf("fecha" to "28/9/2026"))))
        assertEquals("cobro de hoy con clave de push", 0, pendientes(mapOf("-Nq" to mapOf("fecha" to "28/9/2026"))))
        assertEquals("con ceros no es de hoy", 1, pendientes(listOf(mapOf("fecha" to "28/09/2026"))))
        assertEquals("texto suelto no es un pago", 1, pendientes(listOf("28/9/2026")))
        assertEquals("fecha como n\u00FAmero no es de hoy", 1, pendientes(listOf(mapOf("fecha" to 2892026L))))
    }

    @Test
    fun decidirProgramaLoMismoQueProgramabaJs() {
        val fallos = ArrayList<String>()
        for (c in casos) {
            val zona = TimeZone.getTimeZone(c.zona)
            val id = if (c.cual == "manana") AvisosContrato.ID_MANANA else AvisosContrato.ID_NOCHE
            for (encendido in listOf(true, false)) {
                val d = AvisosContrato.decidir(cartera, encendido, encendido, emptyMap(), c.ahoraMs, zona).single { it.id == id }
                val debe = encendido && (c.cual == "manana" || c.esperado["seProgramaria"] == true)
                val bien = if (debe) {
                    d.accion == "programar" && d.horaMs == c.esperado["horaMs"] &&
                        d.hora == c.esperado["hora"] && d.body == c.esperado["body"]
                } else {
                    d.accion == "cancelar"
                }
                if (!bien) fallos.add(c.zona + " · " + c.cuando + " · " + c.cual + " · encendido=" + encendido + " · " + d)
            }
        }
        assertEquals("", fallos.joinToString("\n"))
    }

    @Test
    fun sinDatosSeDejaLoEncendidoYSeCancelaLoApagado() {
        val mty = TimeZone.getTimeZone("America/Monterrey")
        val ahora = GregorianCalendar(mty).apply { clear(); set(2026, 8, 28, 12, 0, 0) }.timeInMillis
        val dec = AvisosContrato.decidir(null, true, false, emptyMap(), ahora, mty)
        assertEquals("dejar", dec.single { it.id == AvisosContrato.ID_MANANA }.accion)
        assertEquals("cancelar", dec.single { it.id == AvisosContrato.ID_NOCHE }.accion)
    }

    @Test
    fun unaAlarmaAtrasadaMenosDeUnaHoraNoSePisa() {
        val mty = TimeZone.getTimeZone("America/Monterrey")
        fun a(h: Int, m: Int) = GregorianCalendar(mty).apply { clear(); set(2026, 8, 28, h, m, 0) }.timeInMillis
        val porEntregar = mapOf(AvisosContrato.ID_MANANA to a(8, 0))
        // 8:20 y la de las 8:00 no ha sonado (Android la atrasó): se deja.
        val a820 = AvisosContrato.decidir(cartera, true, true, porEntregar, a(8, 20), mty)
        assertEquals("dejar", a820.single { it.id == AvisosContrato.ID_MANANA }.accion)
        // 9:00: una hora tarde se da por perdida y va la de mañana.
        val a900 = AvisosContrato.decidir(cartera, true, true, porEntregar, a(9, 0), mty).single { it.id == AvisosContrato.ID_MANANA }
        assertEquals("programar", a900.accion)
        assertEquals("29/9/2026 8:00", a900.hora)
        // Apagarlo gana: un aviso apagado no puede sonar.
        val apagado = AvisosContrato.decidir(cartera, false, true, porEntregar, a(8, 20), mty)
        assertEquals("cancelar", apagado.single { it.id == AvisosContrato.ID_MANANA }.accion)
    }

    @Test
    fun kotlinSoloTomaLosAvisosConLaCarteraNativa() {
        // Sin cartera, JS sigue programando: mejor duplicado que mudo.
        assertEquals(null, AvisosContrato.motivoSinKotlin(activo = true, hayCartera = true))
        assertEquals("sin cartera nativa", AvisosContrato.motivoSinKotlin(activo = true, hayCartera = false))
        assertEquals("AvisosNativos.ACTIVO apagado", AvisosContrato.motivoSinKotlin(activo = false, hayCartera = true))
        assertEquals("AvisosNativos.ACTIVO apagado", AvisosContrato.motivoSinKotlin(activo = false, hayCartera = false))
    }

    @Test
    fun soloSeComparaLoQueJsSabeMandar() {
        assertTrue(AvisosContrato.comparable("manana", 1L))
        assertTrue(AvisosContrato.comparable("noche", 1L))
        assertFalse(AvisosContrato.comparable("tarde", 1L))
        assertFalse("sin reloj no se compara", AvisosContrato.comparable("manana", 0L))
    }
}
