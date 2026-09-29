package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.Calendar

/**
 * ═══════════════════════════════════════════════════════════════════
 * HoyContratoTest — el contrato de Hoy, igual que el de JS (v412)
 * ═══════════════════════════════════════════════════════════════════
 *
 * LOS ESPERADOS NO LOS ESCRIBIÓ NADIE A MANO. Salen de ejecutar el
 * `_hoyContratoNativo()` de producción (www/index.html) sobre la
 * cartera fija de abajo:
 *
 *     node herramientas/espejo-hoy.mjs --junit
 *
 * y de generar este archivo con lo que devolvió. Se generó en hora de
 * Monterrey y se comprobó que en UTC sale idéntico: el CI no depende de
 * su zona horaria.
 *
 * La cartera tiene un cliente por trampa conocida: nombre por apellido
 * y por nombre, espacio duro (NBSP) dentro del nombre, teléfono
 * guardado como número, cliente de ruta sin monto, ruta cerrada a mano,
 * pago de hoy SIN monto (cae a la cuota), fecha de historial CON ceros
 * ("28/09/2026", que NO es un cobro de hoy), vencido cuyo día es hoy,
 * siete vencidos (sale «ver más»), zona vacía, «centro» en minúscula,
 * «Ñandú», «Élite», «Zona 10» antes que «Zona 2» y
 * «Ampliación Unidad Nacional».
 *
 * LA HORA ESTÁ CONGELADA: lunes 28-sep-2026 a mediodía.
 *
 * Si esta prueba falla, el mensaje dice la ruta exacta de la primera
 * diferencia (EspejoArbol), no un "expected true but was false".
 */
class HoyContratoTest {

    private val ahora: Long = Calendar.getInstance().apply {
        clear(); set(2026, Calendar.SEPTEMBER, 28, 12, 0, 0)
    }.timeInMillis

    private val clientes = listOf(
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 20, cuotaSemanal = 304,
                fechaInicio = "2026-07-20", diaPago = "Lunes", liquidadoManual = false, clave = "-J01"),
            nombre = "Kenia Judith Ruvalcaba Hern\u00E1ndez", numCliente = "01-01-09305-1774743", domicilio = "C. 5 DE MAYO \"B\" 214", telefono = "8341600611", zona = "Centro",
            cuotaSemanal = 304.0,
            pagos = listOf(),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 20, cuotaSemanal = 1250,
                fechaInicio = "2026-07-20", diaPago = "Lunes", liquidadoManual = false, clave = "-J02"),
            nombre = "YANEZ ESPINOZA JORGE ALBERTO", numCliente = null, domicilio = null, telefono = 8341600611L, zona = "\u00C1lamos",
            cuotaSemanal = 1250.0,
            pagos = listOf(),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 20, cuotaSemanal = 304,
                fechaInicio = "2026-07-20", diaPago = "Lunes", liquidadoManual = false, clave = "-J03"),
            nombre = "Ana Ram\u00EDrez", numCliente = null, domicilio = null, telefono = null, zona = "Centro",
            cuotaSemanal = 304.0,
            pagos = listOf(HoyContrato.Pago("21/9/2026", 304.0), HoyContrato.Pago("28/9/2026", 420.0)),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 20, cuotaSemanal = 350,
                fechaInicio = "2026-07-20", diaPago = "Lunes", liquidadoManual = false, clave = "-J04"),
            nombre = "Pago Sin Monto", numCliente = null, domicilio = null, telefono = null, zona = "Ampliaci\u00F3n Unidad Nacional",
            cuotaSemanal = 350.0,
            pagos = listOf(HoyContrato.Pago("28/9/2026", null)),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "ruta", numeroPagos = 0, pagosRealizados = 0, cuotaSemanal = 0,
                fechaInicio = null, diaPago = "Lunes", liquidadoManual = false, clave = "-J05"),
            nombre = "ZU\u00D1IGA LOPEZ MARIA", numCliente = "01-01-08624-0077643", domicilio = null, telefono = null, zona = "Obrera",
            cuotaSemanal = null,
            pagos = listOf(),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "ruta", numeroPagos = 0, pagosRealizados = 0, cuotaSemanal = 0,
                fechaInicio = null, diaPago = "Lunes", liquidadoManual = true, clave = "-J06"),
            nombre = "Ruta Cerrada", numCliente = null, domicilio = null, telefono = null, zona = "Obrera",
            cuotaSemanal = null,
            pagos = listOf(),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 30, cuotaSemanal = 304,
                fechaInicio = "2026-07-20", diaPago = "Lunes", liquidadoManual = false, clave = "-J07"),
            nombre = "Ya Liquidado", numCliente = null, domicilio = null, telefono = null, zona = "Centro",
            cuotaSemanal = 304.0,
            pagos = listOf(),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 20, cuotaSemanal = 304,
                fechaInicio = "2026-07-20", diaPago = "Lunes", liquidadoManual = false, clave = "-J08"),
            nombre = "jos\u00E9  \u00E1ngel\u00A0garc\u00EDa", numCliente = null, domicilio = null, telefono = null, zona = null,
            cuotaSemanal = 304.5,
            pagos = listOf(),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 10, cuotaSemanal = 304,
                fechaInicio = "2026-05-11", diaPago = "Martes", liquidadoManual = false, clave = "-J09"),
            nombre = "\u00D1and\u00FA Primero", numCliente = null, domicilio = null, telefono = null, zona = "\u00D1and\u00FA",
            cuotaSemanal = 304.0,
            pagos = listOf(),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 10, cuotaSemanal = 304,
                fechaInicio = "2026-05-11", diaPago = "Martes", liquidadoManual = false, clave = "-J10"),
            nombre = "Nogal Segundo", numCliente = null, domicilio = null, telefono = null, zona = "Nogal",
            cuotaSemanal = 304.0,
            pagos = listOf(),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 20, cuotaSemanal = 304,
                fechaInicio = "2026-05-11", diaPago = "Martes", liquidadoManual = false, clave = "-J11"),
            nombre = "centro min\u00FAscula", numCliente = null, domicilio = null, telefono = null, zona = "centro",
            cuotaSemanal = 304.0,
            pagos = listOf(),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 10, cuotaSemanal = 304,
                fechaInicio = "2026-05-11", diaPago = "Martes", liquidadoManual = false, clave = "-J12"),
            nombre = "Zona Diez", numCliente = null, domicilio = null, telefono = null, zona = "Zona 10",
            cuotaSemanal = 304.0,
            pagos = listOf(),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 10, cuotaSemanal = 304,
                fechaInicio = "2026-05-11", diaPago = "Martes", liquidadoManual = false, clave = "-J13"),
            nombre = "Zona Dos", numCliente = null, domicilio = null, telefono = null, zona = "Zona 2",
            cuotaSemanal = 304.0,
            pagos = listOf(),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 10, cuotaSemanal = 304,
                fechaInicio = "2026-05-11", diaPago = "Martes", liquidadoManual = false, clave = "-J14"),
            nombre = "Sin Zona Vacia", numCliente = null, domicilio = null, telefono = null, zona = "",
            cuotaSemanal = 304.0,
            pagos = listOf(),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 10, cuotaSemanal = 304,
                fechaInicio = "2026-05-11", diaPago = "Martes", liquidadoManual = false, clave = "-J15"),
            nombre = "\u00C9lite Siete", numCliente = null, domicilio = null, telefono = null, zona = "\u00C9lite",
            cuotaSemanal = 304.0,
            pagos = listOf(),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 20, cuotaSemanal = 304,
                fechaInicio = "2026-07-20", diaPago = "Lunes", liquidadoManual = false, clave = "-J16"),
            nombre = "Fecha Con Ceros", numCliente = null, domicilio = null, telefono = null, zona = "Centro",
            cuotaSemanal = 304.0,
            pagos = listOf(HoyContrato.Pago("28/09/2026", 304.0)),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 20, cuotaSemanal = 304,
                fechaInicio = "2026-07-20", diaPago = "Martes", liquidadoManual = false, clave = "-J17"),
            nombre = "Martes Al Corriente", numCliente = null, domicilio = null, telefono = null, zona = "Centro",
            cuotaSemanal = 304.0,
            pagos = listOf(),
        ),
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 10, cuotaSemanal = 304,
                fechaInicio = "2026-05-11", diaPago = "Lunes", liquidadoManual = false, clave = "-J18"),
            nombre = "Vencido De Lunes", numCliente = null, domicilio = null, telefono = null, zona = "Centro",
            cuotaSemanal = 304.0,
            pagos = listOf(),
        ),
    )

    private val esperado: Map<String, Any?> = mapOf(
            "cabecera" to mapOf(
                "diaNombre" to "Lunes",
                "fechaCompleta" to "28 de septiembre de 2026",
                "cobrados" to 2,
                "pendientes" to 13,
                "vencidos" to 7,
                "recaudadoTxt" to "\$420",
                "pct" to 13,
                "aviso" to ""
            ),
            "secciones" to listOf(
                mapOf(
                    "tipo" to "pendiente",
                    "titulo" to "Por cobrar hoy",
                    "conteo" to "5",
                    "zonas" to listOf(
                        mapOf(
                            "zonaKey" to "\u00C1lamos",
                            "zona" to "\u00C1lamos",
                            "totalClientes" to 1,
                            "pendientes" to 1,
                            "montoPendienteTxt" to "\$1,250",
                            "resumenTxt" to "\$1,250",
                            "clientes" to listOf(
                                mapOf(
                                    "clienteId" to "-J02",
                                    "numero" to "1",
                                    "iniciales" to "YE",
                                    "nombre" to "YANEZ ESPINOZA JORGE ALBERTO",
                                    "apellido" to "YANEZ",
                                    "estado" to "pendiente",
                                    "estadoTexto" to "",
                                    "montoTxt" to "\$1,250",
                                    "montoNum" to 1250,
                                    "domicilio" to "",
                                    "telefono" to 8341600611L,
                                    "meta" to "",
                                    "puedeCobrar" to true
                                )
                            )
                        ),
                        mapOf(
                            "zonaKey" to "Centro",
                            "zona" to "Centro",
                            "totalClientes" to 3,
                            "pendientes" to 3,
                            "montoPendienteTxt" to "\$912",
                            "resumenTxt" to "\$912",
                            "clientes" to listOf(
                                mapOf(
                                    "clienteId" to "-J01",
                                    "numero" to "2",
                                    "iniciales" to "KJ",
                                    "nombre" to "Kenia Judith Ruvalcaba Hern\u00E1ndez",
                                    "apellido" to "Kenia",
                                    "estado" to "pendiente",
                                    "estadoTexto" to "",
                                    "montoTxt" to "\$304",
                                    "montoNum" to 304,
                                    "domicilio" to "C. 5 DE MAYO \"B\" 214",
                                    "telefono" to "8341600611",
                                    "meta" to "#01-01-09305-1774743",
                                    "puedeCobrar" to true
                                ),
                                mapOf(
                                    "clienteId" to "-J16",
                                    "numero" to "3",
                                    "iniciales" to "FC",
                                    "nombre" to "Fecha Con Ceros",
                                    "apellido" to "Fecha",
                                    "estado" to "pendiente",
                                    "estadoTexto" to "",
                                    "montoTxt" to "\$304",
                                    "montoNum" to 304,
                                    "domicilio" to "",
                                    "telefono" to "",
                                    "meta" to "",
                                    "puedeCobrar" to true
                                ),
                                mapOf(
                                    "clienteId" to "-J18",
                                    "numero" to "4",
                                    "iniciales" to "VD",
                                    "nombre" to "Vencido De Lunes",
                                    "apellido" to "Vencido",
                                    "estado" to "pendiente",
                                    "estadoTexto" to "",
                                    "montoTxt" to "\$304",
                                    "montoNum" to 304,
                                    "domicilio" to "",
                                    "telefono" to "",
                                    "meta" to "",
                                    "puedeCobrar" to true
                                )
                            )
                        ),
                        mapOf(
                            "zonaKey" to "__sin_zona__",
                            "zona" to "Sin zona",
                            "totalClientes" to 1,
                            "pendientes" to 1,
                            "montoPendienteTxt" to "\$304.5",
                            "resumenTxt" to "\$304.5",
                            "clientes" to listOf(
                                mapOf(
                                    "clienteId" to "-J08",
                                    "numero" to "5",
                                    "iniciales" to "J\u00C1",
                                    "nombre" to "jos\u00E9  \u00E1ngel\u00A0garc\u00EDa",
                                    "apellido" to "jos\u00E9",
                                    "estado" to "pendiente",
                                    "estadoTexto" to "",
                                    "montoTxt" to "\$304.5",
                                    "montoNum" to 304.5,
                                    "domicilio" to "",
                                    "telefono" to "",
                                    "meta" to "",
                                    "puedeCobrar" to true
                                )
                            )
                        )
                    )
                ),
                mapOf(
                    "tipo" to "cobrado",
                    "titulo" to "Ya cobrados",
                    "conteo" to "2",
                    "zonas" to listOf(
                        mapOf(
                            "zonaKey" to "Ampliaci\u00F3n Unidad Nacional",
                            "zona" to "Ampliaci\u00F3n Unidad Nacional",
                            "totalClientes" to 1,
                            "pendientes" to 0,
                            "montoPendienteTxt" to "",
                            "resumenTxt" to "",
                            "clientes" to listOf(
                                mapOf(
                                    "clienteId" to "-J04",
                                    "numero" to "\u00B7",
                                    "iniciales" to "PS",
                                    "nombre" to "Pago Sin Monto",
                                    "apellido" to "Pago",
                                    "estado" to "cobrado",
                                    "estadoTexto" to "Cobrado",
                                    "montoTxt" to "\$350",
                                    "montoNum" to 350,
                                    "domicilio" to "",
                                    "telefono" to "",
                                    "meta" to "",
                                    "puedeCobrar" to false
                                )
                            )
                        ),
                        mapOf(
                            "zonaKey" to "Centro",
                            "zona" to "Centro",
                            "totalClientes" to 1,
                            "pendientes" to 0,
                            "montoPendienteTxt" to "",
                            "resumenTxt" to "",
                            "clientes" to listOf(
                                mapOf(
                                    "clienteId" to "-J03",
                                    "numero" to "\u00B7",
                                    "iniciales" to "AR",
                                    "nombre" to "Ana Ram\u00EDrez",
                                    "apellido" to "Ana",
                                    "estado" to "cobrado",
                                    "estadoTexto" to "Cobrado",
                                    "montoTxt" to "\$420",
                                    "montoNum" to 420,
                                    "domicilio" to "",
                                    "telefono" to "",
                                    "meta" to "",
                                    "puedeCobrar" to false
                                )
                            )
                        )
                    )
                ),
                mapOf(
                    "tipo" to "ruta",
                    "titulo" to "Rutas de hoy",
                    "conteo" to "1",
                    "zonas" to listOf(
                        mapOf(
                            "zonaKey" to "Obrera",
                            "zona" to "Obrera",
                            "totalClientes" to 1,
                            "pendientes" to 1,
                            "montoPendienteTxt" to "",
                            "resumenTxt" to "1 de ruta",
                            "clientes" to listOf(
                                mapOf(
                                    "clienteId" to "-J05",
                                    "numero" to "1",
                                    "iniciales" to "ZL",
                                    "nombre" to "ZU\u00D1IGA LOPEZ MARIA",
                                    "apellido" to "ZU\u00D1IGA",
                                    "estado" to "ruta",
                                    "estadoTexto" to "Ruta",
                                    "montoTxt" to "",
                                    "montoNum" to 0,
                                    "domicilio" to "",
                                    "telefono" to "",
                                    "meta" to "#01-01-08624-0077643",
                                    "puedeCobrar" to false
                                )
                            )
                        )
                    )
                ),
                mapOf(
                    "tipo" to "vencido",
                    "titulo" to "Vencidos sin cobrar",
                    "conteo" to "7",
                    "zonas" to listOf(
                        mapOf(
                            "zonaKey" to "centro",
                            "zona" to "centro",
                            "totalClientes" to 1,
                            "pendientes" to 1,
                            "montoPendienteTxt" to "\$304",
                            "resumenTxt" to "\$304",
                            "clientes" to listOf(
                                mapOf(
                                    "clienteId" to "-J11",
                                    "numero" to "1",
                                    "iniciales" to "CM",
                                    "nombre" to "centro min\u00FAscula",
                                    "apellido" to "centro",
                                    "estado" to "vencido",
                                    "estadoTexto" to "Vencido",
                                    "montoTxt" to "\$304",
                                    "montoNum" to 304,
                                    "domicilio" to "",
                                    "telefono" to "",
                                    "meta" to "1 cuota atr\u00E1s",
                                    "puedeCobrar" to false
                                )
                            )
                        ),
                        mapOf(
                            "zonaKey" to "Nogal",
                            "zona" to "Nogal",
                            "totalClientes" to 1,
                            "pendientes" to 1,
                            "montoPendienteTxt" to "\$304",
                            "resumenTxt" to "\$304",
                            "clientes" to listOf(
                                mapOf(
                                    "clienteId" to "-J10",
                                    "numero" to "2",
                                    "iniciales" to "NS",
                                    "nombre" to "Nogal Segundo",
                                    "apellido" to "Nogal",
                                    "estado" to "vencido",
                                    "estadoTexto" to "Vencido",
                                    "montoTxt" to "\$304",
                                    "montoNum" to 304,
                                    "domicilio" to "",
                                    "telefono" to "",
                                    "meta" to "11 cuotas atr\u00E1s",
                                    "puedeCobrar" to false
                                )
                            )
                        ),
                        mapOf(
                            "zonaKey" to "\u00D1and\u00FA",
                            "zona" to "\u00D1and\u00FA",
                            "totalClientes" to 1,
                            "pendientes" to 1,
                            "montoPendienteTxt" to "\$304",
                            "resumenTxt" to "\$304",
                            "clientes" to listOf(
                                mapOf(
                                    "clienteId" to "-J09",
                                    "numero" to "3",
                                    "iniciales" to "\u00D1P",
                                    "nombre" to "\u00D1and\u00FA Primero",
                                    "apellido" to "\u00D1and\u00FA",
                                    "estado" to "vencido",
                                    "estadoTexto" to "Vencido",
                                    "montoTxt" to "\$304",
                                    "montoNum" to 304,
                                    "domicilio" to "",
                                    "telefono" to "",
                                    "meta" to "11 cuotas atr\u00E1s",
                                    "puedeCobrar" to false
                                )
                            )
                        ),
                        mapOf(
                            "zonaKey" to "Zona 10",
                            "zona" to "Zona 10",
                            "totalClientes" to 1,
                            "pendientes" to 1,
                            "montoPendienteTxt" to "\$304",
                            "resumenTxt" to "\$304",
                            "clientes" to listOf(
                                mapOf(
                                    "clienteId" to "-J12",
                                    "numero" to "4",
                                    "iniciales" to "ZD",
                                    "nombre" to "Zona Diez",
                                    "apellido" to "Zona",
                                    "estado" to "vencido",
                                    "estadoTexto" to "Vencido",
                                    "montoTxt" to "\$304",
                                    "montoNum" to 304,
                                    "domicilio" to "",
                                    "telefono" to "",
                                    "meta" to "11 cuotas atr\u00E1s",
                                    "puedeCobrar" to false
                                )
                            )
                        ),
                        mapOf(
                            "zonaKey" to "Zona 2",
                            "zona" to "Zona 2",
                            "totalClientes" to 1,
                            "pendientes" to 1,
                            "montoPendienteTxt" to "\$304",
                            "resumenTxt" to "\$304",
                            "clientes" to listOf(
                                mapOf(
                                    "clienteId" to "-J13",
                                    "numero" to "5",
                                    "iniciales" to "ZD",
                                    "nombre" to "Zona Dos",
                                    "apellido" to "Zona",
                                    "estado" to "vencido",
                                    "estadoTexto" to "Vencido",
                                    "montoTxt" to "\$304",
                                    "montoNum" to 304,
                                    "domicilio" to "",
                                    "telefono" to "",
                                    "meta" to "11 cuotas atr\u00E1s",
                                    "puedeCobrar" to false
                                )
                            )
                        )
                    )
                )
            ),
            "vacio" to null,
            "textoMas" to "Ver los 2 vencidos restantes en Cartera"
        )

    @Test
    fun contratoIgualAlDeJs() {
        assertEquals(null, EspejoArbol.primeraDiferencia(esperado, HoyContrato.armar(clientes, ahora)))
    }

    @Test
    fun fmtIgualQueLaIcuDeMexico() {
        val casos = listOf(
            0.0 to "\$0",
            4.0 to "\$4",
            304.0 to "\$304",
            999.0 to "\$999",
            1000.0 to "\$1,000",
            1250.0 to "\$1,250",
            12500.0 to "\$12,500",
            1234567.0 to "\$1,234,567",
            304.5 to "\$304.5",
            304.123456 to "\$304.123",
            1250.9999 to "\$1,251",
            99.995 to "\$99.995",
            1.0005 to "\$1.001",
            -1250.0 to "\$-1,250"
        )
        for ((n, txt) in casos) assertEquals("fmt($n)", txt, HoyContrato.fmt(n))
        assertEquals("\$0", HoyContrato.fmt(null))
        assertEquals("\$0", HoyContrato.fmt(Double.NaN))
    }

    @Test
    fun zonasEnElOrdenDeLocaleCompare() {
        val esperadas = listOf("2 de Abril", "Alamos", "\u00C1lamos", "Ampliaci\u00F3n Unidad Nacional", "centro", "Centro", "eje", "\u00C9lite", "Lomas", "Lomas Norte", "Obrera", "Zona 10", "Zona 2")
        val barajadas = esperadas.reversed()
        assertEquals(esperadas, barajadas.sortedWith(Comparator { a, b -> HoyContrato.compararEs(a, b) }))
    }

    @Test
    fun inicialesYApellidoComoJs() {
        val casos = listOf(
            Triple("Kenia Judith Ruvalcaba Hern\u00E1ndez", "KJ", "Kenia"),
            Triple("YANEZ ESPINOZA JORGE ALBERTO", "YE", "YANEZ"),
            Triple("  Luis  P\u00E9rez ", "LP", "Luis"),
            Triple("jos\u00E9  \u00E1ngel\u00A0garc\u00EDa", "J\u00C1", "jos\u00E9"),
            Triple("Mar\u00EDa\u2003de la Luz", "MD", "Mar\u00EDa"),
            Triple("", "", ""),
            Triple("Ana", "A", "Ana")
        )
        for ((nombre, ini, ape) in casos) {
            assertEquals("iniciales de «$nombre»", ini, HoyContrato.iniciales(nombre))
            assertEquals("apellido de «$nombre»", ape, HoyContrato.apellido(nombre))
        }
        assertEquals("", HoyContrato.iniciales(null))
        assertEquals("", HoyContrato.apellido(null))
    }

    @Test
    fun fechaDelHistorialSinCeros() {
        // El formateador de Android daría "28/09/2026" y ningún cobro del
        // día se reconocería.
        assertEquals("28/9/2026", HoyContrato.fechaDelHistorial(ahora))
    }

    @Test
    fun elPuntoCincoSeRedondeaHaciaArribaComoEnJs() {
        // 1 cobrado de 8 = 12.5 %. JS dice 13; kotlin.math.round diría 12.
        val base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 20,
            fechaInicio = "2026-07-20", diaPago = "Lunes")
        val lista = (0 until 8).map { i ->
            HoyContrato.Cliente(
                base = base.copy(clave = "-N0$i"), nombre = "Cliente $i", zona = "Centro", cuotaSemanal = 300.0,
                pagos = if (i == 0) listOf(HoyContrato.Pago("28/9/2026", 300.0)) else emptyList()
            )
        }
        @Suppress("UNCHECKED_CAST")
        val cabecera = HoyContrato.armar(lista, ahora)["cabecera"] as Map<String, Any?>
        assertEquals(13, cabecera["pct"])
    }

    @Test
    fun elComparadorNombraRutaClienteYValores() {
        val js = mapOf("secciones" to listOf(mapOf("zonas" to listOf(mapOf("clientes" to listOf(
            mapOf("clienteId" to "-Nx7", "apellido" to "YANEZ", "montoNum" to 1250)
        ))))))
        val nat = mapOf("secciones" to listOf(mapOf("zonas" to listOf(mapOf("clientes" to listOf(
            mapOf("clienteId" to "-Nx7", "apellido" to "YA\u00D1EZ", "montoNum" to 1250.0)
        ))))))
        assertEquals(
            "secciones[0].zonas[0].clientes[0]{-Nx7}.apellido: JS \u00ABYANEZ\u00BB \u00B7 nativo \u00ABYA\u00D1EZ\u00BB",
            EspejoArbol.primeraDiferencia(js, nat)
        )
        // 1250 y 1250.0 son el mismo número.
        assertNull(EspejoArbol.primeraDiferencia(mapOf("a" to 1250), mapOf("a" to 1250.0)))
        // Un teléfono número contra texto SÍ es diferencia: se pintaría distinto.
        assertNotNull(EspejoArbol.primeraDiferencia(mapOf("t" to "8341600611"), mapOf("t" to 8341600611L)))
        // Una lista más corta se dice como tal.
        assertEquals("l: JS trae 2 \u00B7 nativo 1", EspejoArbol.primeraDiferencia(mapOf("l" to listOf(1, 2)), mapOf("l" to listOf(1))))
    }
}
