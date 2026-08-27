package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.Calendar

/**
 * ═══════════════════════════════════════════════════════════════════
 * CarteraTest — la red que faltaba
 * ═══════════════════════════════════════════════════════════════════
 *
 * POR QUÉ ESTE ARCHIVO ES EL MÁS IMPORTANTE DE LA MIGRACIÓN
 *
 * Kotlin es el único tipo de archivo del proyecto que no se puede
 * verificar antes de entregarlo. Todo lo que es JS se ejecuta y se
 * prueba; del Kotlin solo se comprueban llaves y referencias, y los
 * fallos aparecen en el teléfono. Mientras la lógica viva en JS eso es
 * tolerable, porque lo que va en Kotlin es dibujo. Cuando la lógica se
 * mude —saldos, atrasos, quién está vencido— dejaría de serlo.
 *
 * Estas pruebas corren en la JVM dentro del CI, sin emulador. Si un
 * cálculo se rompe, el build FALLA y el APK malo no llega a existir.
 *
 * ─────────────────────────────────────────────────────────────────
 * LOS RESULTADOS ESPERADOS NO LOS ESCRIBIÓ NADIE A MANO
 * ─────────────────────────────────────────────────────────────────
 * Salieron de EJECUTAR el JavaScript que hoy corre en la app, con estos
 * mismos clientes, y de anotar lo que devolvió. Así la pregunta que
 * responden no es "¿hace lo que creemos que debería?" sino la única que
 * importa durante un port: "¿hace EXACTAMENTE lo mismo que hoy?".
 *
 * Incluye a propósito casos incómodos porque son los que revelan las
 * diferencias, y dos ya cazaron algo:
 *
 *   · "sin fechaInicio" — el JS produce NaN y reporta al cliente como
 *     'activo' y 'regular' aunque deba. Es un hueco real del código de
 *     hoy; se reproduce igual y está anotado en Cartera.kt.
 *   · "ruta" — la PRIMERA versión de este port devolvía null y el JS
 *     devuelve 0, porque el Kotlin tenía un `return` de más que nadie
 *     había pedido. La prueba tumbó el build antes de que ese APK
 *     existiera. Es exactamente para lo que está.
 *
 * Además de estos casos, la lógica se compara contra el JS con 3,000
 * clientes generados al azar mediante herramientas/espejo-cartera.mjs,
 * que sí se puede ejecutar sin compilar nada.
 *
 * LA HORA ESTÁ CONGELADA al 12-ago-2026 a mediodía. Sin eso, la prueba
 * daría resultados distintos cada día que se ejecute y no serviría de
 * nada.
 */
class CarteraTest {

    private val ahora: Long = Calendar.getInstance().apply {
        clear(); set(2026, Calendar.AUGUST, 12, 12, 0, 0)
    }.timeInMillis

    private data class Caso(
        val nombre: String,
        val cliente: Cartera.Cliente,
        val pagoIdx: Int?,
        val estado: String,
        val saldo: Int,
        val atraso: Int?,
        val calidad: String?,
        val tocaHoy: Boolean,
    )

    private val casos = listOf(
        Caso(
            nombre = "al corriente",
            cliente = Cartera.Cliente(
                tipo = "convenio", numeroPagos = 52, pagosRealizados = 31,
                cuotaSemanal = 420, fechaInicio = "2026-01-05", diaPago = "Miércoles",
                liquidadoManual = false, calidadPagoManual = null,
                historialPagos = listOf("5/1/2026", "12/1/2026", "19/1/2026"),
            ),
            pagoIdx = 32, estado = "vencido", saldo = 8820,
            atraso = 1, calidad = "regular", tocaHoy = true,
        ),
        Caso(
            nombre = "vencido 3 semanas",
            cliente = Cartera.Cliente(
                tipo = "convenio", numeroPagos = 52, pagosRealizados = 29,
                cuotaSemanal = 420, fechaInicio = "2026-01-05", diaPago = "Lunes",
                liquidadoManual = false, calidadPagoManual = null,
                historialPagos = emptyList(),
            ),
            pagoIdx = 32, estado = "vencido", saldo = 9660,
            atraso = 3, calidad = "batallozo", tocaHoy = false,
        ),
        Caso(
            nombre = "liquidado",
            cliente = Cartera.Cliente(
                tipo = "convenio", numeroPagos = 10, pagosRealizados = 10,
                cuotaSemanal = 500, fechaInicio = "2026-01-05", diaPago = "Martes",
                liquidadoManual = false, calidadPagoManual = null,
                historialPagos = emptyList(),
            ),
            pagoIdx = 10, estado = "liquidado", saldo = 0,
            atraso = 0, calidad = "buena", tocaHoy = false,
        ),
        Caso(
            nombre = "ruta",
            cliente = Cartera.Cliente(
                tipo = "ruta", numeroPagos = 0, pagosRealizados = 0,
                cuotaSemanal = 0, fechaInicio = "2026-01-05", diaPago = "Miércoles",
                liquidadoManual = false, calidadPagoManual = null,
                historialPagos = emptyList(),
            ),
            pagoIdx = 0, estado = "ruta", saldo = 0,
            atraso = 0, calidad = null, tocaHoy = true,
        ),
        Caso(
            nombre = "ruta liquidada",
            cliente = Cartera.Cliente(
                tipo = "ruta", numeroPagos = 0, pagosRealizados = 0,
                cuotaSemanal = 0, fechaInicio = "2026-01-05", diaPago = "Jueves",
                liquidadoManual = true, calidadPagoManual = null,
                historialPagos = emptyList(),
            ),
            pagoIdx = 0, estado = "liquidado", saldo = 0,
            atraso = 0, calidad = null, tocaHoy = false,
        ),
        Caso(
            nombre = "sin fechaInicio",
            cliente = Cartera.Cliente(
                tipo = "convenio", numeroPagos = 52, pagosRealizados = 5,
                cuotaSemanal = 420, fechaInicio = "", diaPago = "Viernes",
                liquidadoManual = false, calidadPagoManual = null,
                historialPagos = emptyList(),
            ),
            pagoIdx = null, estado = "activo", saldo = 19740,
            atraso = null, calidad = "regular", tocaHoy = false,
        ),
        Caso(
            nombre = "con 3 huecos",
            cliente = Cartera.Cliente(
                tipo = "convenio", numeroPagos = 52, pagosRealizados = 31,
                cuotaSemanal = 400, fechaInicio = "2026-01-05", diaPago = "Sábado",
                liquidadoManual = false, calidadPagoManual = null,
                historialPagos = listOf("5/1/2026", "20/1/2026", "10/2/2026", "5/3/2026"),
            ),
            pagoIdx = 32, estado = "vencido", saldo = 8400,
            atraso = 1, calidad = "batallozo", tocaHoy = false,
        ),
        Caso(
            nombre = "calidad manual",
            cliente = Cartera.Cliente(
                tipo = "convenio", numeroPagos = 52, pagosRealizados = 31,
                cuotaSemanal = 400, fechaInicio = "2026-01-05", diaPago = "Domingo",
                liquidadoManual = false, calidadPagoManual = "buena",
                historialPagos = listOf("5/1/2026", "20/1/2026", "10/2/2026", "5/3/2026"),
            ),
            pagoIdx = 32, estado = "vencido", saldo = 8400,
            atraso = 1, calidad = "buena", tocaHoy = false,
        ),
        Caso(
            nombre = "cuota cero",
            cliente = Cartera.Cliente(
                tipo = "convenio", numeroPagos = 52, pagosRealizados = 10,
                cuotaSemanal = 0, fechaInicio = "2026-01-05", diaPago = "Lunes",
                liquidadoManual = false, calidadPagoManual = null,
                historialPagos = emptyList(),
            ),
            pagoIdx = 32, estado = "vencido", saldo = 0,
            atraso = 22, calidad = "batallozo", tocaHoy = false,
        ),
        Caso(
            nombre = "historial año corto",
            cliente = Cartera.Cliente(
                tipo = "convenio", numeroPagos = 52, pagosRealizados = 31,
                cuotaSemanal = 400, fechaInicio = "2026-01-05", diaPago = "Martes",
                liquidadoManual = false, calidadPagoManual = null,
                historialPagos = listOf("5/1/26", "12/1/26"),
            ),
            pagoIdx = 32, estado = "vencido", saldo = 8400,
            atraso = 1, calidad = "regular", tocaHoy = false,
        ),
        Caso(
            nombre = "numeroPagos cero",
            cliente = Cartera.Cliente(
                tipo = "convenio", numeroPagos = 0, pagosRealizados = 0,
                cuotaSemanal = 400, fechaInicio = "2026-01-05", diaPago = "Lunes",
                liquidadoManual = false, calidadPagoManual = null,
                historialPagos = emptyList(),
            ),
            pagoIdx = 0, estado = "liquidado", saldo = 0,
            atraso = 0, calidad = "buena", tocaHoy = false,
        ),
        Caso(
            nombre = "sin tipo",
            cliente = Cartera.Cliente(
                tipo = null, numeroPagos = 52, pagosRealizados = 20,
                cuotaSemanal = 400, fechaInicio = "2026-01-05", diaPago = "Miércoles",
                liquidadoManual = false, calidadPagoManual = null,
                historialPagos = emptyList(),
            ),
            pagoIdx = 32, estado = "vencido", saldo = 12800,
            atraso = 12, calidad = "batallozo", tocaHoy = true,
        ),
        Caso(
            nombre = "pagos de mas",
            cliente = Cartera.Cliente(
                tipo = "convenio", numeroPagos = 10, pagosRealizados = 14,
                cuotaSemanal = 400, fechaInicio = "2026-01-05", diaPago = "Jueves",
                liquidadoManual = false, calidadPagoManual = null,
                historialPagos = emptyList(),
            ),
            pagoIdx = 10, estado = "liquidado", saldo = 0,
            atraso = 0, calidad = "buena", tocaHoy = false,
        ),
        Caso(
            nombre = "inicio en el futuro",
            cliente = Cartera.Cliente(
                tipo = "convenio", numeroPagos = 52, pagosRealizados = 0,
                cuotaSemanal = 400, fechaInicio = "2026-12-01", diaPago = "Viernes",
                liquidadoManual = false, calidadPagoManual = null,
                historialPagos = emptyList(),
            ),
            pagoIdx = -15, estado = "activo", saldo = 20800,
            atraso = 0, calidad = "buena", tocaHoy = false,
        ),
        Caso(
            nombre = "dia de pago vacio",
            cliente = Cartera.Cliente(
                tipo = "convenio", numeroPagos = 52, pagosRealizados = 20,
                cuotaSemanal = 400, fechaInicio = "2026-01-05", diaPago = "",
                liquidadoManual = false, calidadPagoManual = null,
                historialPagos = emptyList(),
            ),
            pagoIdx = 32, estado = "vencido", saldo = 12800,
            atraso = 12, calidad = "batallozo", tocaHoy = false,
        ),
    )

    @Test
    fun `los calculos coinciden con el JavaScript de produccion`() {
        for (c in casos) {
            assertEquals("pagoIdx · ${c.nombre}", c.pagoIdx, Cartera.pagoIdx(c.cliente, ahora))
            assertEquals("estado · ${c.nombre}", c.estado, Cartera.estado(c.cliente, ahora))
            assertEquals("saldo · ${c.nombre}", c.saldo, Cartera.saldo(c.cliente))
            assertEquals("atraso · ${c.nombre}", c.atraso, Cartera.atraso(c.cliente, ahora))
            assertEquals("calidad · ${c.nombre}", c.calidad, Cartera.calidad(c.cliente, ahora))
            assertEquals("tocaHoy · ${c.nombre}", c.tocaHoy, Cartera.tocaHoy(c.cliente, ahora))
        }
    }

    @Test
    fun `las fechas se leen en los dos formatos que conviven en los datos`() {
        // fechaInicio viene en ISO; el historial de pagos en D/M/AAAA.
        //
        // ESTA PRUEBA AFIRMABA QUE LAS DOS DAN LO MISMO, Y ERA LA QUE
        // SOSTENÍA EL FALLO. No dan lo mismo en el JS y por eso tampoco
        // aquí: la ISO se lee en UTC y la D/M/AAAA en la zona del
        // dispositivo. Ver la nota larga de Cartera.fechaAMs.
        //
        // Se afirma la DIFERENCIA a propósito, para que el día que
        // alguien "arregle" una de las dos, esto lo detenga antes de
        // gastar una compilación y una semana de bitácora.
        val iso = Cartera.fechaAMs("2026-08-12")!!
        val dmy = Cartera.fechaDmyAMs("12/8/2026")!!
        assertEquals(
            "la diferencia entre las dos lecturas es el desfase de la zona horaria",
            java.util.TimeZone.getDefault().getOffset(dmy).toLong(),
            dmy - iso
        )
        // El JS hace `if (y < 100) y += 2000`. Se copia igual.
        assertEquals(Cartera.fechaDmyAMs("12/8/2026"), Cartera.fechaDmyAMs("12/8/26"))
        assertEquals(null, Cartera.fechaAMs(null))
        assertEquals(null, Cartera.fechaAMs(""))
        assertEquals(null, Cartera.fechaDmyAMs("no es fecha"))
        assertEquals("2026-08-12", Cartera.aIso(ahora))
    }

    @Test
    fun `fechaInicio se lee en UTC, como el new Date del JS`() {
        // Constante escrita a mano: 2026-05-06T00:00:00Z. No se calcula
        // con Calendar a propósito — si se calculara con el reloj del
        // aparato, esta prueba pasaría en cualquier zona horaria y no
        // comprobaría nada. Así falla en el CI el día que alguien
        // devuelva `fechaAMs` a medianoche local.
        assertEquals(1778025600000L, Cartera.fechaAMs("2026-05-06"))
    }

    @Test
    fun `un cliente de ruta no tiene saldo ni calidad`() {
        // No tiene estructura de convenio: no hay nada que calcular, y
        // devolver 0 en vez de null sería inventarle un dato.
        val ruta = Cartera.Cliente(tipo = "ruta", numeroPagos = 52, pagosRealizados = 10, cuotaSemanal = 400)
        assertEquals(0, Cartera.saldo(ruta))
        assertEquals(null, Cartera.calidad(ruta, ahora))
        assertEquals("ruta", Cartera.estado(ruta, ahora))
    }

    @Test
    fun `el saldo nunca es negativo ni se inventa`() {
        // Pagos de más no producen saldo negativo, y los datos
        // incompletos dan 0: un saldo inventado en un mensaje de
        // cobranza es peor que no decir nada.
        val pagoDeMas = Cartera.Cliente(tipo = "convenio", numeroPagos = 10, pagosRealizados = 12, cuotaSemanal = 400)
        assertEquals(0, Cartera.saldo(pagoDeMas))
        assertEquals(0, Cartera.saldo(Cartera.Cliente(tipo = "convenio", numeroPagos = 0, cuotaSemanal = 400)))
        assertEquals(0, Cartera.saldo(Cartera.Cliente(tipo = "convenio", numeroPagos = 52, cuotaSemanal = 0)))
    }
}
