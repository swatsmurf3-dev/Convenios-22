package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.util.Calendar

/**
 * ═══════════════════════════════════════════════════════════════════
 * HoyNavegacionTest — Hoy en cualquier día, con franja y búsqueda (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-hoy.mjs --junit-kotlin \
 *         > native-plugins/nucleo/test/mx/controla/convau/HoyNavegacionTest.kt
 *
 * Los esperados salen de EJECUTAR el JS de producción de www/index.html
 * (_hoyContratoNativo con su franja y los oyentes de 'buscarHoy',
 * 'hoyDia', 'hoySemana', 'hoyVolverHoy' y 'hoyCerrada') sobre la cartera
 * fija de HoyContratoTest, y de preguntarle a V8 (_calFromKey, trim,
 * toLowerCase). La herramienta falla si este archivo no es idéntico a lo
 * que genera, y lo genera en cuatro zonas horarias.
 *
 * LA HORA ESTÁ CONGELADA: lunes 28-sep-2026 a mediodía, hora local.
 *
 * Si falla, el mensaje dice la ruta exacta de la primera diferencia
 * (EspejoArbol), no un "expected true but was false".
 */
class HoyNavegacionTest {

    private val ahora: Long = Calendar.getInstance().apply {
        clear(); set(2026, Calendar.SEPTEMBER, 28, 12, 0, 0)
    }.timeInMillis

    private fun f(a: Int, m: Int, d: Int) = HoyContrato.Fecha(a, m, d)

    /** La cartera de HoyContratoTest, como la da FirebaseNativeBridge. */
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
        )
    )

    /** La misma, más un numCliente guardado como número (hasta la v420 la búsqueda de JS lanzaba con él). */
    private val conNumero = clientes + listOf(
        HoyContrato.Cliente(
            base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = 20, cuotaSemanal = 304,
                fechaInicio = "2026-07-20", diaPago = "Lunes", liquidadoManual = false, clave = "-J19"),
            nombre = "Numero Como Numero", numCliente = 1774743L, domicilio = null, telefono = null, zona = "Centro",
            cuotaSemanal = 304.0,
            pagos = listOf(),
        )
    )

    /** el martes 29, con la franja desde el lunes 21: cobrados de ESE día, la fecha de ESE día en la cabecera (v421), sin búsqueda. */
    private fun otroDia(): Map<String, Any?> = mapOf<String, Any?>(
        "cabecera" to mapOf<String, Any?>(
            "diaNombre" to "Martes",
            "fechaCompleta" to "29 de septiembre de 2026",
            "cobrados" to 0,
            "pendientes" to 9,
            "vencidos" to 1,
            "recaudadoTxt" to "\$0",
            "pct" to 0,
            "aviso" to ""
        ),
        "secciones" to listOf<Any?>(
            mapOf<String, Any?>(
                "tipo" to "pendiente",
                "titulo" to "Por cobrar hoy",
                "conteo" to "8",
                "zonas" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "zonaKey" to "centro",
                        "zona" to "centro",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J11",
                                "numero" to "1",
                                "iniciales" to "CM",
                                "nombre" to "centro min\u00FAscula",
                                "apellido" to "centro",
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
                    mapOf<String, Any?>(
                        "zonaKey" to "Centro",
                        "zona" to "Centro",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J17",
                                "numero" to "2",
                                "iniciales" to "MA",
                                "nombre" to "Martes Al Corriente",
                                "apellido" to "Martes",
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
                    mapOf<String, Any?>(
                        "zonaKey" to "\u00C9lite",
                        "zona" to "\u00C9lite",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J15",
                                "numero" to "3",
                                "iniciales" to "\u00C9S",
                                "nombre" to "\u00C9lite Siete",
                                "apellido" to "\u00C9lite",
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
                    mapOf<String, Any?>(
                        "zonaKey" to "Nogal",
                        "zona" to "Nogal",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J10",
                                "numero" to "4",
                                "iniciales" to "NS",
                                "nombre" to "Nogal Segundo",
                                "apellido" to "Nogal",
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
                    mapOf<String, Any?>(
                        "zonaKey" to "\u00D1and\u00FA",
                        "zona" to "\u00D1and\u00FA",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J09",
                                "numero" to "5",
                                "iniciales" to "\u00D1P",
                                "nombre" to "\u00D1and\u00FA Primero",
                                "apellido" to "\u00D1and\u00FA",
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
                    mapOf<String, Any?>(
                        "zonaKey" to "Zona 10",
                        "zona" to "Zona 10",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J12",
                                "numero" to "6",
                                "iniciales" to "ZD",
                                "nombre" to "Zona Diez",
                                "apellido" to "Zona",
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
                    mapOf<String, Any?>(
                        "zonaKey" to "Zona 2",
                        "zona" to "Zona 2",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J13",
                                "numero" to "7",
                                "iniciales" to "ZD",
                                "nombre" to "Zona Dos",
                                "apellido" to "Zona",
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
                    mapOf<String, Any?>(
                        "zonaKey" to "__sin_zona__",
                        "zona" to "Sin zona",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J14",
                                "numero" to "8",
                                "iniciales" to "SZ",
                                "nombre" to "Sin Zona Vacia",
                                "apellido" to "Sin",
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
                    )
                )
            ),
            mapOf<String, Any?>(
                "tipo" to "vencido",
                "titulo" to "Vencidos sin cobrar",
                "conteo" to "1",
                "zonas" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "zonaKey" to "Centro",
                        "zona" to "Centro",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J18",
                                "numero" to "1",
                                "iniciales" to "VD",
                                "nombre" to "Vencido De Lunes",
                                "apellido" to "Vencido",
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
        "textoMas" to "",
        "franja" to listOf<Any?>(
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-21",
                "dow" to "Lun",
                "num" to "21",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-22",
                "dow" to "Mar",
                "num" to "22",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-23",
                "dow" to "Mi\u00E9",
                "num" to "23",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-24",
                "dow" to "Jue",
                "num" to "24",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-25",
                "dow" to "Vie",
                "num" to "25",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-26",
                "dow" to "S\u00E1b",
                "num" to "26",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-27",
                "dow" to "Dom",
                "num" to "27",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-28",
                "dow" to "Lun",
                "num" to "28",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to true,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-29",
                "dow" to "Mar",
                "num" to "29",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to true
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-30",
                "dow" to "Mi\u00E9",
                "num" to "30",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-01",
                "dow" to "Jue",
                "num" to "1",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-02",
                "dow" to "Vie",
                "num" to "2",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-03",
                "dow" to "S\u00E1b",
                "num" to "3",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-04",
                "dow" to "Dom",
                "num" to "4",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            )
        )
    )

    /** hoy, buscando «an» (nombre en minúsculas, conteo «x de y»). */
    private fun busqueda(): Map<String, Any?> = mapOf<String, Any?>(
        "cabecera" to mapOf<String, Any?>(
            "diaNombre" to "Lunes",
            "fechaCompleta" to "28 de septiembre de 2026",
            "cobrados" to 2,
            "pendientes" to 13,
            "vencidos" to 7,
            "recaudadoTxt" to "\$420",
            "pct" to 13,
            "aviso" to ""
        ),
        "secciones" to listOf<Any?>(
            mapOf<String, Any?>(
                "tipo" to "pendiente",
                "titulo" to "Por cobrar hoy",
                "conteo" to "1 de 5",
                "zonas" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "zonaKey" to "\u00C1lamos",
                        "zona" to "\u00C1lamos",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$1,250",
                        "resumenTxt" to "\$1,250",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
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
                    )
                )
            ),
            mapOf<String, Any?>(
                "tipo" to "cobrado",
                "titulo" to "Ya cobrados",
                "conteo" to "1 de 2",
                "zonas" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "zonaKey" to "Centro",
                        "zona" to "Centro",
                        "totalClientes" to 1,
                        "pendientes" to 0,
                        "montoPendienteTxt" to "",
                        "resumenTxt" to "",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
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
            mapOf<String, Any?>(
                "tipo" to "vencido",
                "titulo" to "Vencidos sin cobrar",
                "conteo" to "1 de 7",
                "zonas" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "zonaKey" to "\u00D1and\u00FA",
                        "zona" to "\u00D1and\u00FA",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J09",
                                "numero" to "1",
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
                    )
                )
            )
        ),
        "vacio" to null,
        "textoMas" to "",
        "franja" to listOf<Any?>(
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-28",
                "dow" to "Lun",
                "num" to "28",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to true,
                "esSeleccionado" to true
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-29",
                "dow" to "Mar",
                "num" to "29",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-30",
                "dow" to "Mi\u00E9",
                "num" to "30",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-01",
                "dow" to "Jue",
                "num" to "1",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-02",
                "dow" to "Vie",
                "num" to "2",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-03",
                "dow" to "S\u00E1b",
                "num" to "3",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-04",
                "dow" to "Dom",
                "num" to "4",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-05",
                "dow" to "Lun",
                "num" to "5",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-06",
                "dow" to "Mar",
                "num" to "6",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-07",
                "dow" to "Mi\u00E9",
                "num" to "7",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-08",
                "dow" to "Jue",
                "num" to "8",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-09",
                "dow" to "Vie",
                "num" to "9",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-10",
                "dow" to "S\u00E1b",
                "num" to "10",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-11",
                "dow" to "Dom",
                "num" to "11",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            )
        )
    )

    /** hoy, buscando por número de cliente «09305». */
    private fun busquedaPorNumero(): Map<String, Any?> = mapOf<String, Any?>(
        "cabecera" to mapOf<String, Any?>(
            "diaNombre" to "Lunes",
            "fechaCompleta" to "28 de septiembre de 2026",
            "cobrados" to 2,
            "pendientes" to 13,
            "vencidos" to 7,
            "recaudadoTxt" to "\$420",
            "pct" to 13,
            "aviso" to ""
        ),
        "secciones" to listOf<Any?>(
            mapOf<String, Any?>(
                "tipo" to "pendiente",
                "titulo" to "Por cobrar hoy",
                "conteo" to "1 de 5",
                "zonas" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "zonaKey" to "Centro",
                        "zona" to "Centro",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J01",
                                "numero" to "1",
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
                            )
                        )
                    )
                )
            )
        ),
        "vacio" to null,
        "textoMas" to "",
        "franja" to listOf<Any?>(
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-28",
                "dow" to "Lun",
                "num" to "28",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to true,
                "esSeleccionado" to true
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-29",
                "dow" to "Mar",
                "num" to "29",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-30",
                "dow" to "Mi\u00E9",
                "num" to "30",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-01",
                "dow" to "Jue",
                "num" to "1",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-02",
                "dow" to "Vie",
                "num" to "2",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-03",
                "dow" to "S\u00E1b",
                "num" to "3",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-04",
                "dow" to "Dom",
                "num" to "4",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-05",
                "dow" to "Lun",
                "num" to "5",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-06",
                "dow" to "Mar",
                "num" to "6",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-07",
                "dow" to "Mi\u00E9",
                "num" to "7",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-08",
                "dow" to "Jue",
                "num" to "8",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-09",
                "dow" to "Vie",
                "num" to "9",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-10",
                "dow" to "S\u00E1b",
                "num" to "10",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-11",
                "dow" to "Dom",
                "num" to "11",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            )
        )
    )

    /** hoy, una búsqueda que nadie cumple: el vacío de la lupa. */
    private fun sinCoincidencias(): Map<String, Any?> = mapOf<String, Any?>(
        "cabecera" to mapOf<String, Any?>(
            "diaNombre" to "Lunes",
            "fechaCompleta" to "28 de septiembre de 2026",
            "cobrados" to 2,
            "pendientes" to 13,
            "vencidos" to 7,
            "recaudadoTxt" to "\$420",
            "pct" to 13,
            "aviso" to ""
        ),
        "secciones" to emptyList<Any?>(),
        "vacio" to mapOf<String, Any?>(
            "icono" to "\uD83D\uDD0D",
            "titulo" to "Sin coincidencias",
            "detalle" to "Ning\u00FAn cliente de hoy coincide con \"zzz\"."
        ),
        "textoMas" to "",
        "franja" to listOf<Any?>(
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-28",
                "dow" to "Lun",
                "num" to "28",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to true,
                "esSeleccionado" to true
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-29",
                "dow" to "Mar",
                "num" to "29",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-30",
                "dow" to "Mi\u00E9",
                "num" to "30",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-01",
                "dow" to "Jue",
                "num" to "1",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-02",
                "dow" to "Vie",
                "num" to "2",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-03",
                "dow" to "S\u00E1b",
                "num" to "3",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-04",
                "dow" to "Dom",
                "num" to "4",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-05",
                "dow" to "Lun",
                "num" to "5",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-06",
                "dow" to "Mar",
                "num" to "6",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-07",
                "dow" to "Mi\u00E9",
                "num" to "7",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-08",
                "dow" to "Jue",
                "num" to "8",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-09",
                "dow" to "Vie",
                "num" to "9",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-10",
                "dow" to "S\u00E1b",
                "num" to "10",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-11",
                "dow" to "Dom",
                "num" to "11",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            )
        )
    )

    /** un domingo: nadie paga ese día, pero los vencidos de los otros días salen igual. */
    private fun domingo(): Map<String, Any?> = mapOf<String, Any?>(
        "cabecera" to mapOf<String, Any?>(
            "diaNombre" to "Domingo",
            "fechaCompleta" to "4 de octubre de 2026",
            "cobrados" to 0,
            "pendientes" to 8,
            "vencidos" to 8,
            "recaudadoTxt" to "\$0",
            "pct" to 0,
            "aviso" to ""
        ),
        "secciones" to listOf<Any?>(
            mapOf<String, Any?>(
                "tipo" to "vencido",
                "titulo" to "Vencidos sin cobrar",
                "conteo" to "8",
                "zonas" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "zonaKey" to "centro",
                        "zona" to "centro",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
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
                    mapOf<String, Any?>(
                        "zonaKey" to "Nogal",
                        "zona" to "Nogal",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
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
                    mapOf<String, Any?>(
                        "zonaKey" to "\u00D1and\u00FA",
                        "zona" to "\u00D1and\u00FA",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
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
                    mapOf<String, Any?>(
                        "zonaKey" to "Zona 10",
                        "zona" to "Zona 10",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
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
                    mapOf<String, Any?>(
                        "zonaKey" to "Zona 2",
                        "zona" to "Zona 2",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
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
        "textoMas" to "Ver los 3 vencidos restantes en Cartera",
        "franja" to listOf<Any?>(
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-28",
                "dow" to "Lun",
                "num" to "28",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to true,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-29",
                "dow" to "Mar",
                "num" to "29",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-30",
                "dow" to "Mi\u00E9",
                "num" to "30",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-01",
                "dow" to "Jue",
                "num" to "1",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-02",
                "dow" to "Vie",
                "num" to "2",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-03",
                "dow" to "S\u00E1b",
                "num" to "3",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-04",
                "dow" to "Dom",
                "num" to "4",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to true
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-05",
                "dow" to "Lun",
                "num" to "5",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-06",
                "dow" to "Mar",
                "num" to "6",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-07",
                "dow" to "Mi\u00E9",
                "num" to "7",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-08",
                "dow" to "Jue",
                "num" to "8",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-09",
                "dow" to "Vie",
                "num" to "9",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-10",
                "dow" to "S\u00E1b",
                "num" to "10",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-11",
                "dow" to "Dom",
                "num" to "11",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            )
        )
    )

    /** el martes 29 buscando «zona»: vencidos de otros días que coinciden, con «x de y». */
    private fun otroDiaConBusqueda(): Map<String, Any?> = mapOf<String, Any?>(
        "cabecera" to mapOf<String, Any?>(
            "diaNombre" to "Martes",
            "fechaCompleta" to "29 de septiembre de 2026",
            "cobrados" to 0,
            "pendientes" to 9,
            "vencidos" to 1,
            "recaudadoTxt" to "\$0",
            "pct" to 0,
            "aviso" to ""
        ),
        "secciones" to listOf<Any?>(
            mapOf<String, Any?>(
                "tipo" to "pendiente",
                "titulo" to "Por cobrar hoy",
                "conteo" to "3 de 8",
                "zonas" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "zonaKey" to "Zona 10",
                        "zona" to "Zona 10",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J12",
                                "numero" to "1",
                                "iniciales" to "ZD",
                                "nombre" to "Zona Diez",
                                "apellido" to "Zona",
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
                    mapOf<String, Any?>(
                        "zonaKey" to "Zona 2",
                        "zona" to "Zona 2",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J13",
                                "numero" to "2",
                                "iniciales" to "ZD",
                                "nombre" to "Zona Dos",
                                "apellido" to "Zona",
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
                    mapOf<String, Any?>(
                        "zonaKey" to "__sin_zona__",
                        "zona" to "Sin zona",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J14",
                                "numero" to "3",
                                "iniciales" to "SZ",
                                "nombre" to "Sin Zona Vacia",
                                "apellido" to "Sin",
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
                    )
                )
            )
        ),
        "vacio" to null,
        "textoMas" to "",
        "franja" to listOf<Any?>(
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-28",
                "dow" to "Lun",
                "num" to "28",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to true,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-29",
                "dow" to "Mar",
                "num" to "29",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to true
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-30",
                "dow" to "Mi\u00E9",
                "num" to "30",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-01",
                "dow" to "Jue",
                "num" to "1",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-02",
                "dow" to "Vie",
                "num" to "2",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-03",
                "dow" to "S\u00E1b",
                "num" to "3",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-04",
                "dow" to "Dom",
                "num" to "4",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-05",
                "dow" to "Lun",
                "num" to "5",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-06",
                "dow" to "Mar",
                "num" to "6",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-07",
                "dow" to "Mi\u00E9",
                "num" to "7",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-08",
                "dow" to "Jue",
                "num" to "8",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-09",
                "dow" to "Vie",
                "num" to "9",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-10",
                "dow" to "S\u00E1b",
                "num" to "10",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-11",
                "dow" to "Dom",
                "num" to "11",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            )
        )
    )

    private fun busquedaNumero(): Map<String, Any?> = mapOf<String, Any?>(
        "cabecera" to mapOf<String, Any?>(
            "diaNombre" to "Lunes",
            "fechaCompleta" to "28 de septiembre de 2026",
            "cobrados" to 2,
            "pendientes" to 14,
            "vencidos" to 7,
            "recaudadoTxt" to "\$420",
            "pct" to 13,
            "aviso" to ""
        ),
        "secciones" to listOf<Any?>(
            mapOf<String, Any?>(
                "tipo" to "pendiente",
                "titulo" to "Por cobrar hoy",
                "conteo" to "1 de 6",
                "zonas" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "zonaKey" to "Centro",
                        "zona" to "Centro",
                        "totalClientes" to 1,
                        "pendientes" to 1,
                        "montoPendienteTxt" to "\$304",
                        "resumenTxt" to "\$304",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J19",
                                "numero" to "1",
                                "iniciales" to "NC",
                                "nombre" to "Numero Como Numero",
                                "apellido" to "Numero",
                                "estado" to "pendiente",
                                "estadoTexto" to "",
                                "montoTxt" to "\$304",
                                "montoNum" to 304,
                                "domicilio" to "",
                                "telefono" to "",
                                "meta" to "#1774743",
                                "puedeCobrar" to true
                            )
                        )
                    )
                )
            )
        ),
        "vacio" to null,
        "textoMas" to "",
        "franja" to listOf<Any?>(
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-28",
                "dow" to "Lun",
                "num" to "28",
                "conteo" to 9,
                "vencido" to true,
                "esHoy" to true,
                "esSeleccionado" to true
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-29",
                "dow" to "Mar",
                "num" to "29",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-30",
                "dow" to "Mi\u00E9",
                "num" to "30",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-01",
                "dow" to "Jue",
                "num" to "1",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-02",
                "dow" to "Vie",
                "num" to "2",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-03",
                "dow" to "S\u00E1b",
                "num" to "3",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-04",
                "dow" to "Dom",
                "num" to "4",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-05",
                "dow" to "Lun",
                "num" to "5",
                "conteo" to 9,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-06",
                "dow" to "Mar",
                "num" to "6",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-07",
                "dow" to "Mi\u00E9",
                "num" to "7",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-08",
                "dow" to "Jue",
                "num" to "8",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-09",
                "dow" to "Vie",
                "num" to "9",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-10",
                "dow" to "S\u00E1b",
                "num" to "10",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-11",
                "dow" to "Dom",
                "num" to "11",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            )
        )
    )

    /** v421: una búsqueda que nadie cumple, con el numCliente numérico en la cartera. */
    private fun numeroZzz(): Map<String, Any?> = mapOf<String, Any?>(
        "cabecera" to mapOf<String, Any?>(
            "diaNombre" to "Lunes",
            "fechaCompleta" to "28 de septiembre de 2026",
            "cobrados" to 2,
            "pendientes" to 14,
            "vencidos" to 7,
            "recaudadoTxt" to "\$420",
            "pct" to 13,
            "aviso" to ""
        ),
        "secciones" to emptyList<Any?>(),
        "vacio" to mapOf<String, Any?>(
            "icono" to "\uD83D\uDD0D",
            "titulo" to "Sin coincidencias",
            "detalle" to "Ning\u00FAn cliente de hoy coincide con \"zzz\"."
        ),
        "textoMas" to "",
        "franja" to listOf<Any?>(
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-28",
                "dow" to "Lun",
                "num" to "28",
                "conteo" to 9,
                "vencido" to true,
                "esHoy" to true,
                "esSeleccionado" to true
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-29",
                "dow" to "Mar",
                "num" to "29",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-30",
                "dow" to "Mi\u00E9",
                "num" to "30",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-01",
                "dow" to "Jue",
                "num" to "1",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-02",
                "dow" to "Vie",
                "num" to "2",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-03",
                "dow" to "S\u00E1b",
                "num" to "3",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-04",
                "dow" to "Dom",
                "num" to "4",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-05",
                "dow" to "Lun",
                "num" to "5",
                "conteo" to 9,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-06",
                "dow" to "Mar",
                "num" to "6",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-07",
                "dow" to "Mi\u00E9",
                "num" to "7",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-08",
                "dow" to "Jue",
                "num" to "8",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-09",
                "dow" to "Vie",
                "num" to "9",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-10",
                "dow" to "S\u00E1b",
                "num" to "10",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-11",
                "dow" to "Dom",
                "num" to "11",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            )
        )
    )

    /** v421: buscando «177474», que solo está en el numCliente guardado como número. */
    private fun numeroPorNumero(): Map<String, Any?> = mapOf<String, Any?>(
        "cabecera" to mapOf<String, Any?>(
            "diaNombre" to "Lunes",
            "fechaCompleta" to "28 de septiembre de 2026",
            "cobrados" to 2,
            "pendientes" to 14,
            "vencidos" to 7,
            "recaudadoTxt" to "\$420",
            "pct" to 13,
            "aviso" to ""
        ),
        "secciones" to listOf<Any?>(
            mapOf<String, Any?>(
                "tipo" to "pendiente",
                "titulo" to "Por cobrar hoy",
                "conteo" to "2 de 6",
                "zonas" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "zonaKey" to "Centro",
                        "zona" to "Centro",
                        "totalClientes" to 2,
                        "pendientes" to 2,
                        "montoPendienteTxt" to "\$608",
                        "resumenTxt" to "\$608",
                        "clientes" to listOf<Any?>(
                            mapOf<String, Any?>(
                                "clienteId" to "-J01",
                                "numero" to "1",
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
                            mapOf<String, Any?>(
                                "clienteId" to "-J19",
                                "numero" to "2",
                                "iniciales" to "NC",
                                "nombre" to "Numero Como Numero",
                                "apellido" to "Numero",
                                "estado" to "pendiente",
                                "estadoTexto" to "",
                                "montoTxt" to "\$304",
                                "montoNum" to 304,
                                "domicilio" to "",
                                "telefono" to "",
                                "meta" to "#1774743",
                                "puedeCobrar" to true
                            )
                        )
                    )
                )
            )
        ),
        "vacio" to null,
        "textoMas" to "",
        "franja" to listOf<Any?>(
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-28",
                "dow" to "Lun",
                "num" to "28",
                "conteo" to 9,
                "vencido" to true,
                "esHoy" to true,
                "esSeleccionado" to true
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-29",
                "dow" to "Mar",
                "num" to "29",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-30",
                "dow" to "Mi\u00E9",
                "num" to "30",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-01",
                "dow" to "Jue",
                "num" to "1",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-02",
                "dow" to "Vie",
                "num" to "2",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-03",
                "dow" to "S\u00E1b",
                "num" to "3",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-04",
                "dow" to "Dom",
                "num" to "4",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-05",
                "dow" to "Lun",
                "num" to "5",
                "conteo" to 9,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-06",
                "dow" to "Mar",
                "num" to "6",
                "conteo" to 8,
                "vencido" to true,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-07",
                "dow" to "Mi\u00E9",
                "num" to "7",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-08",
                "dow" to "Jue",
                "num" to "8",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-09",
                "dow" to "Vie",
                "num" to "9",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-10",
                "dow" to "S\u00E1b",
                "num" to "10",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-11",
                "dow" to "Dom",
                "num" to "11",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            )
        )
    )

    /** v421: una cartera vacía, hoy. */
    private fun vacioHoy(): Map<String, Any?> = mapOf<String, Any?>(
        "cabecera" to mapOf<String, Any?>(
            "diaNombre" to "Lunes",
            "fechaCompleta" to "28 de septiembre de 2026",
            "cobrados" to 0,
            "pendientes" to 0,
            "vencidos" to 0,
            "recaudadoTxt" to "\$0",
            "pct" to 0,
            "aviso" to ""
        ),
        "secciones" to emptyList<Any?>(),
        "vacio" to mapOf<String, Any?>(
            "icono" to "\uD83D\uDE34",
            "titulo" to "Nada programado para hoy",
            "detalle" to "No hay cobros para Lunes."
        ),
        "textoMas" to "",
        "franja" to listOf<Any?>(
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-28",
                "dow" to "Lun",
                "num" to "28",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to true,
                "esSeleccionado" to true
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-29",
                "dow" to "Mar",
                "num" to "29",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-30",
                "dow" to "Mi\u00E9",
                "num" to "30",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-01",
                "dow" to "Jue",
                "num" to "1",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-02",
                "dow" to "Vie",
                "num" to "2",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-03",
                "dow" to "S\u00E1b",
                "num" to "3",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-04",
                "dow" to "Dom",
                "num" to "4",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-05",
                "dow" to "Lun",
                "num" to "5",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-06",
                "dow" to "Mar",
                "num" to "6",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-07",
                "dow" to "Mi\u00E9",
                "num" to "7",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-08",
                "dow" to "Jue",
                "num" to "8",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-09",
                "dow" to "Vie",
                "num" to "9",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-10",
                "dow" to "S\u00E1b",
                "num" to "10",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-11",
                "dow" to "Dom",
                "num" to "11",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            )
        )
    )

    /** v421: una cartera vacía, el martes 29: el título dice ese día. */
    private fun vacioOtroDia(): Map<String, Any?> = mapOf<String, Any?>(
        "cabecera" to mapOf<String, Any?>(
            "diaNombre" to "Martes",
            "fechaCompleta" to "29 de septiembre de 2026",
            "cobrados" to 0,
            "pendientes" to 0,
            "vencidos" to 0,
            "recaudadoTxt" to "\$0",
            "pct" to 0,
            "aviso" to ""
        ),
        "secciones" to emptyList<Any?>(),
        "vacio" to mapOf<String, Any?>(
            "icono" to "\uD83D\uDE34",
            "titulo" to "Nada programado para el martes 29",
            "detalle" to "No hay cobros para Martes."
        ),
        "textoMas" to "",
        "franja" to listOf<Any?>(
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-28",
                "dow" to "Lun",
                "num" to "28",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to true,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-29",
                "dow" to "Mar",
                "num" to "29",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to true
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-09-30",
                "dow" to "Mi\u00E9",
                "num" to "30",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-01",
                "dow" to "Jue",
                "num" to "1",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-02",
                "dow" to "Vie",
                "num" to "2",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-03",
                "dow" to "S\u00E1b",
                "num" to "3",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-04",
                "dow" to "Dom",
                "num" to "4",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-05",
                "dow" to "Lun",
                "num" to "5",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-06",
                "dow" to "Mar",
                "num" to "6",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-07",
                "dow" to "Mi\u00E9",
                "num" to "7",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-08",
                "dow" to "Jue",
                "num" to "8",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-09",
                "dow" to "Vie",
                "num" to "9",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-10",
                "dow" to "S\u00E1b",
                "num" to "10",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            ),
            mapOf<String, Any?>(
                "fechaKey" to "2026-10-11",
                "dow" to "Dom",
                "num" to "11",
                "conteo" to 0,
                "vencido" to false,
                "esHoy" to false,
                "esSeleccionado" to false
            )
        )
    )

    @Test
    fun contrato_otroDia() {
        assertNull(EspejoArbol.primeraDiferencia(otroDia(), HoyContrato.armarEn(clientes, ahora, HoyContrato.Estado(f(2026, 9, 29), f(2026, 9, 21), ""))))
    }

    @Test
    fun contrato_busqueda() {
        assertNull(EspejoArbol.primeraDiferencia(busqueda(), HoyContrato.armarEn(clientes, ahora, HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "an"))))
    }

    @Test
    fun contrato_busquedaPorNumero() {
        assertNull(EspejoArbol.primeraDiferencia(busquedaPorNumero(), HoyContrato.armarEn(clientes, ahora, HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "09305"))))
    }

    @Test
    fun contrato_sinCoincidencias() {
        assertNull(EspejoArbol.primeraDiferencia(sinCoincidencias(), HoyContrato.armarEn(clientes, ahora, HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "zzz"))))
    }

    @Test
    fun contrato_domingo() {
        assertNull(EspejoArbol.primeraDiferencia(domingo(), HoyContrato.armarEn(clientes, ahora, HoyContrato.Estado(f(2026, 10, 4), f(2026, 9, 28), ""))))
    }

    @Test
    fun contrato_otroDiaConBusqueda() {
        assertNull(EspejoArbol.primeraDiferencia(otroDiaConBusqueda(), HoyContrato.armarEn(clientes, ahora, HoyContrato.Estado(f(2026, 9, 29), f(2026, 9, 28), "zona"))))
    }

    @Test
    fun laBusquedaYaNoLanzaConUnNumClienteNumerico() {
        // v421 · hasta la v420, (c.numCliente||'').toLowerCase() hacía lanzar a JS (y a Kotlin, por copiarlo)
        // con un numCliente guardado como número. Ahora se busca en String(x ?? '').
        try {
            assertNull(EspejoArbol.primeraDiferencia(numeroZzz(),
                HoyContrato.armarEn(conNumero, ahora, HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "zzz"))))
            assertNull(EspejoArbol.primeraDiferencia(numeroPorNumero(),
                HoyContrato.armarEn(conNumero, ahora, HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "177474"))))
        } catch (e: HoyContrato.JsLanza) {
            fail("la búsqueda vuelve a lanzar: " + e.message)
        }
        assertNull(EspejoArbol.primeraDiferencia(busquedaNumero(),
            HoyContrato.armarEn(conNumero, ahora, HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "numero"))))
    }

    @Test
    fun elVacioDiceElDiaQueSeVe() {
        // v421 · el título decía «Nada programado para hoy» en cualquier día.
        assertNull(EspejoArbol.primeraDiferencia(vacioHoy(),
            HoyContrato.armarEn(emptyList(), ahora, HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), ""))))
        assertNull(EspejoArbol.primeraDiferencia(vacioOtroDia(),
            HoyContrato.armarEn(emptyList(), ahora, HoyContrato.Estado(f(2026, 9, 29), f(2026, 9, 28), ""))))
    }

    @Test
    fun hoyEsArmarEnConElEstadoDeHoySinFranja() {
        val conFranja = HoyContrato.armarEn(clientes, ahora, HoyContrato.estadoDeHoy(ahora))
        assertTrue(conFranja.containsKey("franja"))
        val sin = LinkedHashMap(conFranja)
        sin.remove("franja")
        assertNull(EspejoArbol.primeraDiferencia(sin, HoyContrato.armar(clientes, ahora)))
        assertFalse(HoyContrato.armar(clientes, ahora).containsKey("franja"))
    }

    @Test
    fun cambioDeDiaComoJs() {
        // v421 · lo que deja _hoyAlCambiarDeDia (el JS real) cuando la fecha cambia desde la última vista (lunes 28).
        // lo que se veía era «hoy»: pasa al martes, con la franja
        assertEquals(HoyContrato.Estado(f(2026, 9, 29), f(2026, 9, 29), "an"), HoyContrato.alCambiarDeDia(HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "an"), f(2026, 9, 28), f(2026, 9, 29)))
        // un día elegido a propósito se queda; la franja que empezaba hoy, no
        assertEquals(HoyContrato.Estado(f(2026, 10, 2), f(2026, 9, 29), ""), HoyContrato.alCambiarDeDia(HoyContrato.Estado(f(2026, 10, 2), f(2026, 9, 28), ""), f(2026, 9, 28), f(2026, 9, 29)))
        // hoy con la franja desde antes: el día pasa, la franja se queda
        assertEquals(HoyContrato.Estado(f(2026, 9, 29), f(2026, 9, 21), ""), HoyContrato.alCambiarDeDia(HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 21), ""), f(2026, 9, 28), f(2026, 9, 29)))
        // el mismo día, más tarde: nada cambia
        assertEquals(HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), ""), HoyContrato.alCambiarDeDia(HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), ""), f(2026, 9, 28), f(2026, 9, 28)))
        // tres días después: al nuevo hoy
        assertEquals(HoyContrato.Estado(f(2026, 10, 1), f(2026, 10, 1), ""), HoyContrato.alCambiarDeDia(HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), ""), f(2026, 9, 28), f(2026, 10, 1)))
        // SeguimientoDeEstado.ajustar no es un toque: no cambia n ni lo que falta por confirmar.
        val s = SeguimientoDeEstado<HoyContrato.Estado>(4000L)
        s.ajustar { HoyContrato.alCambiarDeDia(it, f(2026, 9, 28), f(2026, 9, 29)) }
        assertNull(s.actual())
        s.llegaDeJs(HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), ""), null, "A", 0L)   // primer contrato de JS: se adopta
        assertEquals(1L, s.tocar(HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "a"), 100L, true))
        s.ajustar { HoyContrato.alCambiarDeDia(it, f(2026, 9, 28), f(2026, 9, 29)) }
        assertEquals(HoyContrato.Estado(f(2026, 9, 29), f(2026, 9, 29), "a"), s.actual())
        assertEquals(1, s.toques)
        // JS procesó el toque ya en el día nuevo (su cambio de día va antes del toque): el mismo estado, sin desfase.
        assertNull(s.llegaDeJs(HoyContrato.Estado(f(2026, 9, 29), f(2026, 9, 29), "a"), 1L, "A", 200L).desfase)
    }

    @Test
    fun calFromKeyComoV8() {
        assertEquals("2026-09-29", "2026-09-29", HoyContrato.fechaDeCalFromKey("2026-09-29")?.let { HoyContrato.clave(it) })
        assertEquals("2026-13-40", "2027-02-09", HoyContrato.fechaDeCalFromKey("2026-13-40")?.let { HoyContrato.clave(it) })
        assertEquals("2026-02-30", "2026-03-02", HoyContrato.fechaDeCalFromKey("2026-02-30")?.let { HoyContrato.clave(it) })
        assertEquals("2026-00-00", "2025-11-30", HoyContrato.fechaDeCalFromKey("2026-00-00")?.let { HoyContrato.clave(it) })
        assertEquals("2026-1-5", "2026-01-05", HoyContrato.fechaDeCalFromKey("2026-1-5")?.let { HoyContrato.clave(it) })
        assertEquals("0026-09-29", "1926-09-29", HoyContrato.fechaDeCalFromKey("0026-09-29")?.let { HoyContrato.clave(it) })
        assertEquals("99-12-31", "1999-12-31", HoyContrato.fechaDeCalFromKey("99-12-31")?.let { HoyContrato.clave(it) })
        assertEquals("100-01-01", "100-01-01", HoyContrato.fechaDeCalFromKey("100-01-01")?.let { HoyContrato.clave(it) })
        assertEquals("2026-09", null, HoyContrato.fechaDeCalFromKey("2026-09")?.let { HoyContrato.clave(it) })
        assertEquals("2026-09-29-7", "2026-09-29", HoyContrato.fechaDeCalFromKey("2026-09-29-7")?.let { HoyContrato.clave(it) })
        assertEquals(" 2026 - 09 - 29 ", "2026-09-29", HoyContrato.fechaDeCalFromKey(" 2026 - 09 - 29 ")?.let { HoyContrato.clave(it) })
        assertEquals("2026-0x1-0x1F", "2026-01-31", HoyContrato.fechaDeCalFromKey("2026-0x1-0x1F")?.let { HoyContrato.clave(it) })
        assertEquals("2026-1e1-1", "2026-10-01", HoyContrato.fechaDeCalFromKey("2026-1e1-1")?.let { HoyContrato.clave(it) })
        assertEquals("2026-2.9-3.9", "2026-02-03", HoyContrato.fechaDeCalFromKey("2026-2.9-3.9")?.let { HoyContrato.clave(it) })
        assertEquals("-5-01-01", "1900-05-01", HoyContrato.fechaDeCalFromKey("-5-01-01")?.let { HoyContrato.clave(it) })
        assertEquals("2026--1-1", "2025-12-01", HoyContrato.fechaDeCalFromKey("2026--1-1")?.let { HoyContrato.clave(it) })
        assertEquals("x-1-1", null, HoyContrato.fechaDeCalFromKey("x-1-1")?.let { HoyContrato.clave(it) })
        assertEquals("", null, HoyContrato.fechaDeCalFromKey("")?.let { HoyContrato.clave(it) })
        assertEquals("2026-09-29T10", null, HoyContrato.fechaDeCalFromKey("2026-09-29T10")?.let { HoyContrato.clave(it) })
        assertEquals("275761-01-01", null, HoyContrato.fechaDeCalFromKey("275761-01-01")?.let { HoyContrato.clave(it) })
        assertEquals("1970-01-01", "1970-01-01", HoyContrato.fechaDeCalFromKey("1970-01-01")?.let { HoyContrato.clave(it) })
        assertEquals("1582-10-10", "1582-10-10", HoyContrato.fechaDeCalFromKey("1582-10-10")?.let { HoyContrato.clave(it) })
    }

    @Test
    fun clavesQueSeLeenYQueNo() {
        assertEquals(f(2026, 9, 29), HoyContrato.fechaDeClave("2026-09-29"))
        assertEquals(f(-5, 1, 1), HoyContrato.fechaDeClave("-5-01-01"))
        assertNull(HoyContrato.fechaDeClave("NaN-NaN-NaN"))
        assertNull(HoyContrato.fechaDeClave("2026-02-30"))
        assertNull(HoyContrato.fechaDeClave("2026-9-29"))
        assertNull(HoyContrato.fechaDeClave("2026-13-01"))
        assertNull(HoyContrato.fechaDeClave(""))
        assertNull(HoyContrato.fechaDeClave(" 2026-09-29"))
        assertNull(HoyContrato.fechaDeClave(null))
    }

    @Test
    fun diasSemanasYClaves() {
        assertEquals(1, HoyContrato.diaDeLaSemana(f(2026, 9, 28)))
        assertEquals("2026-09-28", HoyContrato.clave(f(2026, 9, 28)))
        assertEquals(f(2025, 8, 24), HoyContrato.sumarDias(f(2026, 9, 28), -400))
        assertEquals(f(2026, 9, 27), HoyContrato.sumarDias(f(2026, 9, 28), -1))
        assertEquals(f(2026, 9, 29), HoyContrato.sumarDias(f(2026, 9, 28), 1))
        assertEquals(f(2026, 10, 5), HoyContrato.sumarDias(f(2026, 9, 28), 7))
        assertEquals(f(2027, 9, 29), HoyContrato.sumarDias(f(2026, 9, 28), 366))
        assertEquals(4, HoyContrato.diaDeLaSemana(f(1970, 1, 1)))
        assertEquals("1970-01-01", HoyContrato.clave(f(1970, 1, 1)))
        assertEquals(f(1968, 11, 27), HoyContrato.sumarDias(f(1970, 1, 1), -400))
        assertEquals(f(1969, 12, 31), HoyContrato.sumarDias(f(1970, 1, 1), -1))
        assertEquals(f(1970, 1, 2), HoyContrato.sumarDias(f(1970, 1, 1), 1))
        assertEquals(f(1970, 1, 8), HoyContrato.sumarDias(f(1970, 1, 1), 7))
        assertEquals(f(1971, 1, 2), HoyContrato.sumarDias(f(1970, 1, 1), 366))
        assertEquals(2, HoyContrato.diaDeLaSemana(f(2000, 2, 29)))
        assertEquals("2000-02-29", HoyContrato.clave(f(2000, 2, 29)))
        assertEquals(f(1999, 1, 25), HoyContrato.sumarDias(f(2000, 2, 29), -400))
        assertEquals(f(2000, 2, 28), HoyContrato.sumarDias(f(2000, 2, 29), -1))
        assertEquals(f(2000, 3, 1), HoyContrato.sumarDias(f(2000, 2, 29), 1))
        assertEquals(f(2000, 3, 7), HoyContrato.sumarDias(f(2000, 2, 29), 7))
        assertEquals(f(2001, 3, 1), HoyContrato.sumarDias(f(2000, 2, 29), 366))
        assertEquals(0, HoyContrato.diaDeLaSemana(f(1582, 10, 10)))
        assertEquals("1582-10-10", HoyContrato.clave(f(1582, 10, 10)))
        assertEquals(f(1581, 9, 5), HoyContrato.sumarDias(f(1582, 10, 10), -400))
        assertEquals(f(1582, 10, 9), HoyContrato.sumarDias(f(1582, 10, 10), -1))
        assertEquals(f(1582, 10, 11), HoyContrato.sumarDias(f(1582, 10, 10), 1))
        assertEquals(f(1582, 10, 17), HoyContrato.sumarDias(f(1582, 10, 10), 7))
        assertEquals(f(1583, 10, 11), HoyContrato.sumarDias(f(1582, 10, 10), 366))
        assertEquals(4, HoyContrato.diaDeLaSemana(f(2026, 12, 31)))
        assertEquals("2026-12-31", HoyContrato.clave(f(2026, 12, 31)))
        assertEquals(f(2025, 11, 26), HoyContrato.sumarDias(f(2026, 12, 31), -400))
        assertEquals(f(2026, 12, 30), HoyContrato.sumarDias(f(2026, 12, 31), -1))
        assertEquals(f(2027, 1, 1), HoyContrato.sumarDias(f(2026, 12, 31), 1))
        assertEquals(f(2027, 1, 7), HoyContrato.sumarDias(f(2026, 12, 31), 7))
        assertEquals(f(2028, 1, 1), HoyContrato.sumarDias(f(2026, 12, 31), 366))
        assertEquals(3, HoyContrato.diaDeLaSemana(f(-5, 3, 1)))
        assertEquals("-5-03-01", HoyContrato.clave(f(-5, 3, 1)))
        assertEquals(f(-6, 1, 25), HoyContrato.sumarDias(f(-5, 3, 1), -400))
        assertEquals(f(-5, 2, 28), HoyContrato.sumarDias(f(-5, 3, 1), -1))
        assertEquals(f(-5, 3, 2), HoyContrato.sumarDias(f(-5, 3, 1), 1))
        assertEquals(f(-5, 3, 8), HoyContrato.sumarDias(f(-5, 3, 1), 7))
        assertEquals(f(-4, 3, 1), HoyContrato.sumarDias(f(-5, 3, 1), 366))
        assertEquals(f(2026, 9, 28), HoyContrato.fechaDe(ahora))
    }

    @Test
    fun minusculasYRecorteComoJs() {
        // toLowerCase de V8 contra lowercase(Locale.ROOT) de la JVM.
        assertEquals("\u00F1and\u00FA", HoyContrato.minusculasJs("\u00D1AND\u00DA"))
        assertEquals("i\u0307stanbul", HoyContrato.minusculasJs("\u0130STANBUL"))
        assertEquals("\u03BF\u03B4\u03BF\u03C2", HoyContrato.minusculasJs("\u039F\u0394\u039F\u03A3"))
        assertEquals("\u03C3\u03B1\u03C2 \u03B1", HoyContrato.minusculasJs("\u03A3\u0391\u03A3 \u0391"))
        assertEquals("\u01C6", HoyContrato.minusculasJs("\u01C5"))
        assertEquals("\u00E9rika \u00FCrsula", HoyContrato.minusculasJs("\u00C9RIKA \u00DCRSULA"))
        assertEquals("\u00DF", HoyContrato.minusculasJs("\u00DF"))
        assertEquals("\u217B", HoyContrato.minusculasJs("\u216B"))
        assertEquals("\uFF41", HoyContrato.minusculasJs("\uFF21"))
        // trim de V8: no es el de Kotlin (U+FEFF sí; U+001F y U+0085 no).
        assertEquals("Ana", Escrituras.recortarJs("  Ana  "))
        assertEquals("Ana", Escrituras.recortarJs("\u00A0Ana\u3000"))
        assertEquals("ana", Escrituras.recortarJs("\uFEFFana"))
        assertEquals("\u001Fana", Escrituras.recortarJs("\u001Fana"))
        assertEquals("ana", Escrituras.recortarJs("ana\u2028"))
        assertEquals("\u200Bana", Escrituras.recortarJs("\u200Bana"))
        assertEquals("\u0085ana", Escrituras.recortarJs("\u0085ana"))
        assertEquals("\u180Eana", Escrituras.recortarJs("\u180Eana"))
        assertEquals("ana", Escrituras.recortarJs("\u0009\u000A ana \u000D"))
    }

    @Test
    fun losToquesComoLosOyentesDeJs() {
        // Cada paso: el toque en Kotlin y el estado que dejó en JS su oyente REAL.
        var e: HoyContrato.Estado? = HoyContrato.estadoDeHoy(ahora)
        e = HoyContrato.alBuscar(e!!, "  \u00D1AND\u00DA ")   // buscarHoy
        assertEquals(HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "\u00F1and\u00FA"), e)
        e = HoyContrato.alBuscar(e!!, "\uFEFFKenia\u00A0")   // buscarHoy
        assertEquals(HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "kenia"), e)
        e = HoyContrato.alMoverSemana(e!!, 7)   // hoySemana
        assertEquals(HoyContrato.Estado(f(2026, 9, 28), f(2026, 10, 5), "kenia"), e)
        e = HoyContrato.alMoverSemana(e!!, -14)   // hoySemana
        assertEquals(HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 21), "kenia"), e)
        e = HoyContrato.alElegirDia(e!!, "2026-10-02")   // hoyDia
        assertEquals(HoyContrato.Estado(f(2026, 10, 2), f(2026, 9, 21), "kenia"), e)
        e = HoyContrato.alElegirDia(e!!, "2026-13-40")   // hoyDia
        assertEquals(HoyContrato.Estado(f(2027, 2, 9), f(2026, 9, 21), "kenia"), e)
        e = HoyContrato.alElegirDia(e!!, "")   // hoyDia
        assertEquals(HoyContrato.Estado(f(2027, 2, 9), f(2026, 9, 21), "kenia"), e)
        e = HoyContrato.alVolverAHoy(e!!, ahora)   // hoyVolverHoy
        assertEquals(HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "kenia"), e)
        e = HoyContrato.alCerrar(e!!)   // hoyCerrada
        assertEquals(HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), ""), e)
    }

    private fun est(dia: Int, q: String) = HoyContrato.Estado(f(2026, 9, dia), f(2026, 9, 28), q)

    @Test
    fun seguimientoDelEstadoDeJs() {
        val s = SeguimientoDeEstado<HoyContrato.Estado>(4000L)
        // primer contrato de JS: se adopta
        s.llegaDeJs(est(28, ""), null, "A", 0L).let {
            assertEquals(true, it.pintar)
            assertEquals(false, it.desfase != null)
            assertEquals(false, it.atrasado)
        }
        assertEquals(est(28, ""), s.actual())
        // toque que pinta Kotlin
        assertEquals(1L, s.tocar(est(28, "a"), 100L, true))
        // otro toque
        assertEquals(2L, s.tocar(est(28, "an"), 150L, true))
        // JS atrasado (n=1 de 2): no se pinta
        s.llegaDeJs(est(28, "a"), 1L, "A", 300L).let {
            assertEquals(false, it.pintar)
            assertEquals(false, it.desfase != null)
            assertEquals(true, it.atrasado)
        }
        assertEquals(est(28, "an"), s.actual())
        // JS al día e igual: se pinta, sin desfase
        s.llegaDeJs(est(28, "an"), 2L, "A", 400L).let {
            assertEquals(true, it.pintar)
            assertEquals(false, it.desfase != null)
            assertEquals(false, it.atrasado)
        }
        assertEquals(est(28, "an"), s.actual())
        // toque con la compuerta cerrada: no pinta Kotlin
        assertEquals(3L, s.tocar(est(28, "ana"), 500L, false))
        // JS atrasado pero Kotlin no pintó: se pinta
        s.llegaDeJs(est(28, "an"), 2L, "A", 600L).let {
            assertEquals(true, it.pintar)
            assertEquals(false, it.desfase != null)
            assertEquals(true, it.atrasado)
        }
        assertEquals(est(28, "ana"), s.actual())
        // JS al día con OTRO estado: desfase
        s.llegaDeJs(est(28, "anA"), 3L, "A", 700L).let {
            assertEquals(true, it.pintar)
            assertEquals(true, it.desfase != null)
            assertEquals(false, it.atrasado)
        }
        assertEquals(est(28, "anA"), s.actual())
        // toque
        assertEquals(4L, s.tocar(est(28, ""), 800L, true))
        // JS no alcanzó el toque en toda la ventana: se adopta lo suyo
        s.llegaDeJs(est(28, "x"), 3L, "A", 5000L).let {
            assertEquals(true, it.pintar)
            assertEquals(false, it.desfase != null)
            assertEquals(false, it.atrasado)
        }
        assertEquals(est(28, "x"), s.actual())
        // toque
        assertEquals(5L, s.tocar(est(28, "k"), 5100L, true))
        // JS se recargó (otra sesión) con un toque en camino: se pinta y el estado queda desconocido
        s.llegaDeJs(est(28, ""), null, "B", 5200L).let {
            assertEquals(true, it.pintar)
            assertEquals(false, it.desfase != null)
            assertEquals(false, it.atrasado)
        }
        assertNull(s.actual())
        // la página nueva procesó el toque: al día, y lo predicho antes de la recarga no cuenta
        s.llegaDeJs(est(28, "k"), 5L, "B", 5300L).let {
            assertEquals(true, it.pintar)
            assertEquals(false, it.desfase != null)
            assertEquals(false, it.atrasado)
        }
        assertEquals(est(28, "k"), s.actual())
        // otro contrato al día: se adopta tal cual
        s.llegaDeJs(est(29, "k"), 5L, "B", 5400L).let {
            assertEquals(true, it.pintar)
            assertEquals(false, it.desfase != null)
            assertEquals(false, it.atrasado)
        }
        assertEquals(est(29, "k"), s.actual())
        assertEquals(5, s.toques)
        assertEquals(1, s.atrasadosSinPintar)
        assertEquals(1, s.desfases)
        assertEquals(2, s.adoptados)
    }
}
