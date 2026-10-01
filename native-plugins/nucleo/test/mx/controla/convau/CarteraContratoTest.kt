package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.util.Calendar
import java.util.GregorianCalendar

/**
 * ═══════════════════════════════════════════════════════════════════
 * CarteraContratoTest — el contenido de Cartera, igual que el de JS (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-cartera-contrato.mjs --junit-kotlin \
 *         > native-plugins/nucleo/test/mx/controla/convau/CarteraContratoTest.kt
 *
 * Los esperados salen de EJECUTAR el JS de producción de www/index.html
 * (_abrirCarteraNativaSiCorresponde y _actualizarCarteraNativa, con todo
 * lo que llaman) sobre las carteras fijas de abajo, y las piezas sueltas
 * de preguntarle a V8: Math.hypot, _mapaHash, _mapaSepararPuntos,
 * Number(), `<`, new Date() y el orden de Object.keys. La herramienta
 * falla si este archivo no es idéntico a lo que genera, y lo genera en
 * cuatro zonas horarias: el CI no depende de la suya.
 *
 * La cartera fija tiene un cliente por trampa conocida: números
 * guardados como texto ("9" >= "30" es liquidado), ruta del banco sin
 * plazo ni cuota (deuda y porCobrar en null), ruta del formulario, ruta
 * cerrada a mano, convenio sin fecha y sin plazo, fecha sin ceros (hora
 * local), con hora, con Z y como número, No contactable con su «eco» en
 * la zona original (y uno que crea una zona nueva al final), colonias
 * con acento, en minúscula, vacías y con nombre de número ("10", "2" y
 * 5, que V8 pone al frente), teléfono como número, coordenada en 0, dos
 * miniaturas, claves que Firebase y V8 ordenan distinto ("7", "12",
 * "-5", "007"), y (v421) un convenio de tipo vacío y otro sin tipo, con
 * nombre y numCliente como número.
 *
 * También fija lo de CarteraDirecto (v417): que armar + las miniaturas de
 * JS sea exactamente lo que JS le dio a la pantalla, y la compuerta en
 * sus 128 combinaciones. Y (v418) los filtros y la búsqueda armados con
 * los filtros que dice tener JS y cómo mezcla los cambios el oyente de
 * 'cambioFiltro'. v421: la búsqueda ya no lanza con un cliente sin
 * numCliente (o con un nombre que no es texto) y «Convenio» es todo lo
 * que no es ruta, también el tipo vacío del formulario. Y (v428) la
 * búsqueda por palabras —sin acentos, en cualquier orden y por teléfono—
 * con las DOS reglas del interruptor BUSQUEDA_POR_PALABRAS (armar con
 * porPalabras = true y = false, contra el JS con su interruptor en true y
 * en false), y normalBusqueda contra el normalize de V8.
 *
 * LA HORA ESTÁ CONGELADA: lunes 28-sep-2026 a mediodía, hora local.
 *
 * Si falla, el mensaje dice la ruta exacta de la primera diferencia
 * (EspejoArbol), no un "expected true but was false".
 */
class CarteraContratoTest {

    private val ahora: Long = Calendar.getInstance().apply {
        clear(); set(2026, Calendar.SEPTEMBER, 28, 12, 0, 0)
    }.timeInMillis

    /** La cartera como la da FirebaseNativeBridge.clientesCrudosParaEspejo(), en un orden cualquiera. */
    private fun crudos(): List<Pair<String, Map<String, Any?>>> = listOf<Pair<String, Map<String, Any?>>>(
        "-J24" to mapOf<String, Any?>(
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "nombre" to 12345L,
            "zona" to "Nogal",
            "numCliente" to 1774743L
        ),
        "-J22" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "nombre" to "centro min\u00FAscula",
            "zona" to "centro"
        ),
        "007" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "nombre" to "Clave Con Ceros",
            "zona" to "Centro"
        ),
        "12" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "nombre" to "Clave Doce",
            "zona" to "Centro"
        ),
        "-5" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 10L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-05-07",
            "diaPago" to "Lunes",
            "nombre" to "Clave Menos Cinco",
            "zona" to "Centro"
        ),
        "7" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 10L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-05-07",
            "diaPago" to "Lunes",
            "nombre" to "Clave Siete",
            "zona" to "Centro"
        ),
        "-J20" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304.5,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "nombre" to "Colonia Cinco Numero",
            "zona" to 5L
        ),
        "-J18" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 10L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-05-07",
            "diaPago" to "Lunes",
            "nombre" to "Colonia Diez",
            "zona" to "10"
        ),
        "-J19" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "nombre" to "Colonia Dos",
            "zona" to "2"
        ),
        "-J23" to mapOf<String, Any?>(
            "tipo" to "",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "nombre" to "Convenio Del Formulario",
            "zona" to "Nogal"
        ),
        "-J17" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "nombre" to "Eco A Zona Nueva",
            "zona" to "Obrera",
            "noContactable" to "si",
            "zonaOriginal" to "Lomas Norte"
        ),
        "-J14" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 5L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to 1784196000000L,
            "diaPago" to "Lunes",
            "nombre" to "Fecha Como Numero",
            "zona" to "eje"
        ),
        "-J12" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 16L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-06-11T10:00",
            "diaPago" to "Lunes",
            "nombre" to "Fecha Con Hora",
            "zona" to "\u00C9lite"
        ),
        "-J13" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 15L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-06-11T23:30:00Z",
            "diaPago" to "Lunes",
            "nombre" to "Fecha En UTC",
            "zona" to "eje"
        ),
        "-J11" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 10L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-3-5",
            "diaPago" to "Lunes",
            "nombre" to "Fecha Sin Ceros",
            "zona" to "\u00C9lite"
        ),
        "-J01" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "nombre" to "Kenia Judith Ruvalcaba Hern\u00E1ndez",
            "zona" to "Centro",
            "numCliente" to "01-01-09305-1774743",
            "domicilio" to "C. 5 DE MAYO \"B\" 214",
            "telefono" to "8341600611",
            "domLat" to 23.7361,
            "domLng" to -99.1462
        ),
        "-J15" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 10L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-05-07",
            "diaPago" to "Lunes",
            "nombre" to "No Contactable",
            "zona" to "Cambio de domicilio",
            "noContactable" to true,
            "zonaOriginal" to "\u00C1lamos"
        ),
        "-J16" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "nombre" to "No Contactable Misma Zona",
            "zona" to "Cambio de domicilio",
            "zonaOriginal" to "Cambio de domicilio"
        ),
        "-J04" to mapOf<String, Any?>(
            "tipo" to "ruta",
            "nombre" to "Ruta Cerrada",
            "zona" to "Obrera",
            "diaPago" to "Martes",
            "liquidadoManual" to true
        ),
        "-J05" to mapOf<String, Any?>(
            "tipo" to "ruta",
            "nombre" to "Ruta Del Formulario",
            "zona" to "Centro",
            "numeroPagos" to 1L,
            "cuotaSemanal" to 0L,
            "pagosRealizados" to 0L,
            "fechaInicio" to "2026-09-03",
            "diaPago" to "Lunes"
        ),
        "-J09" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "nombre" to "Sin Fecha De Inicio",
            "zona" to "\u00D1and\u00FA",
            "numeroPagos" to 30L,
            "pagosRealizados" to 3L,
            "cuotaSemanal" to 304L,
            "diaPago" to "Lunes"
        ),
        "-J10" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "nombre" to "Sin Numero De Pagos",
            "zona" to "\u00D1and\u00FA",
            "pagosRealizados" to 3L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes"
        ),
        "-J21" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "nombre" to "Sin Zona",
            "zona" to "",
            "domLat" to 23.7,
            "domLng" to 0L
        ),
        "-J08" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to " 12 ",
            "pagosRealizados" to "",
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-05-07",
            "diaPago" to "Lunes",
            "nombre" to "Texto Con Espacios",
            "zona" to "Nogal"
        ),
        "-J07" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to "30",
            "pagosRealizados" to "9",
            "cuotaSemanal" to "304",
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "nombre" to "Texto Contra Texto",
            "zona" to "Nogal"
        ),
        "-J06" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 30L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "nombre" to "Ya Liquidado",
            "zona" to "Centro"
        ),
        "-J02" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 10L,
            "cuotaSemanal" to 1250L,
            "fechaInicio" to "2026-05-07",
            "diaPago" to "Lunes",
            "nombre" to "YANEZ ESPINOZA JORGE ALBERTO",
            "zona" to "\u00C1lamos",
            "telefono" to 8341600611L
        ),
        "-J03" to mapOf<String, Any?>(
            "tipo" to "ruta",
            "nombre" to "ZU\u00D1IGA LOPEZ MARIA",
            "zona" to "Obrera",
            "diaPago" to "Lunes",
            "numCliente" to "01-01-08624-0077643"
        )
    )

    /** Lo que JS le mandó a Cartera (mostrarCartera), ya leído: CON las miniaturas. */
    private fun deJs(): Map<String, Any?> = mapOf(
        "kpis" to kpisDeJs(),
        "gruposUrgencia" to urgenciaDeJs(),
        "gruposZona" to zonaDeJs(),
        "zonasDisponibles" to disponiblesDeJs()
    )

    private fun kpisDeJs(): Any? = mapOf<String, Any?>(
        "vencidos" to 9,
        "porCobrar" to null,
        "total" to 28,
        "activos" to 14,
        "liquidados" to 3,
        "rutas" to 2
    )

    private fun urgenciaDeJs(): Any? = listOf<Any?>(
        mapOf<String, Any?>(
            "zonaKey" to "10",
            "zonaTitulo" to "10",
            "hasVencidos" to true,
            "total" to 1,
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J18",
                    "nombre" to "Colonia Diez",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "10",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 6080,
                    "pagosRealizados" to 10,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "2",
            "zonaTitulo" to "2",
            "hasVencidos" to false,
            "total" to 1,
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J19",
                    "nombre" to "Colonia Dos",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "2",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "5",
            "zonaTitulo" to "5",
            "hasVencidos" to false,
            "total" to 1,
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J20",
                    "nombre" to "Colonia Cinco Numero",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to 5,
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3045,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "\u00C1lamos",
            "zonaTitulo" to "\u00C1lamos",
            "hasVencidos" to true,
            "total" to 1,
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J02",
                    "nombre" to "YANEZ ESPINOZA JORGE ALBERTO",
                    "domicilio" to "",
                    "telefono" to 8341600611L,
                    "numCliente" to "",
                    "zona" to "\u00C1lamos",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 25000,
                    "pagosRealizados" to 10,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "Cambio de domicilio",
            "zonaTitulo" to "Cambio de domicilio",
            "hasVencidos" to true,
            "total" to 2,
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J15",
                    "nombre" to "No Contactable",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Cambio de domicilio",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 6080,
                    "pagosRealizados" to 10,
                    "numeroPagos" to 30,
                    "esNoContactable" to true,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/2wBDAAg="
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J16",
                    "nombre" to "No Contactable Misma Zona",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Cambio de domicilio",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to true,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "centro",
            "zonaTitulo" to "centro",
            "hasVencidos" to false,
            "total" to 1,
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J22",
                    "nombre" to "centro min\u00FAscula",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "centro",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "Centro",
            "zonaTitulo" to "Centro",
            "hasVencidos" to true,
            "total" to 7,
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "7",
                    "nombre" to "Clave Siete",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Centro",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 6080,
                    "pagosRealizados" to 10,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-5",
                    "nombre" to "Clave Menos Cinco",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Centro",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 6080,
                    "pagosRealizados" to 10,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "12",
                    "nombre" to "Clave Doce",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Centro",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "007",
                    "nombre" to "Clave Con Ceros",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Centro",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J01",
                    "nombre" to "Kenia Judith Ruvalcaba Hern\u00E1ndez",
                    "domicilio" to "C. 5 DE MAYO \"B\" 214",
                    "telefono" to "8341600611",
                    "numCliente" to "01-01-09305-1774743",
                    "zona" to "Centro",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to false,
                    "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/4AAQSkZJRg=="
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J05",
                    "nombre" to "Ruta Del Formulario",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Centro",
                    "tipo" to "ruta",
                    "diaPago" to "Lunes",
                    "estado" to "ruta",
                    "deudaTotal" to 0,
                    "pagosRealizados" to 0,
                    "numeroPagos" to 1,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J06",
                    "nombre" to "Ya Liquidado",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Centro",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "liquidado",
                    "deudaTotal" to 0,
                    "pagosRealizados" to 30,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "eje",
            "zonaTitulo" to "eje",
            "hasVencidos" to true,
            "total" to 2,
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J13",
                    "nombre" to "Fecha En UTC",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "eje",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 4560,
                    "pagosRealizados" to 15,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J14",
                    "nombre" to "Fecha Como Numero",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "eje",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 7600,
                    "pagosRealizados" to 5,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "\u00C9lite",
            "zonaTitulo" to "\u00C9lite",
            "hasVencidos" to true,
            "total" to 2,
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J11",
                    "nombre" to "Fecha Sin Ceros",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "\u00C9lite",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 6080,
                    "pagosRealizados" to 10,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J12",
                    "nombre" to "Fecha Con Hora",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "\u00C9lite",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 4256,
                    "pagosRealizados" to 16,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "Nogal",
            "zonaTitulo" to "Nogal",
            "hasVencidos" to true,
            "total" to 4,
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J08",
                    "nombre" to "Texto Con Espacios",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Nogal",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 3648,
                    "pagosRealizados" to 0,
                    "numeroPagos" to " 12 ",
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J23",
                    "nombre" to "Convenio Del Formulario",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Nogal",
                    "tipo" to "",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J24",
                    "nombre" to 12345,
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to 1774743,
                    "zona" to "Nogal",
                    "tipo" to "",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J07",
                    "nombre" to "Texto Contra Texto",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Nogal",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "liquidado",
                    "deudaTotal" to 6384,
                    "pagosRealizados" to "9",
                    "numeroPagos" to "30",
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "\u00D1and\u00FA",
            "zonaTitulo" to "\u00D1and\u00FA",
            "hasVencidos" to false,
            "total" to 2,
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J09",
                    "nombre" to "Sin Fecha De Inicio",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "\u00D1and\u00FA",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 8208,
                    "pagosRealizados" to 3,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J10",
                    "nombre" to "Sin Numero De Pagos",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "\u00D1and\u00FA",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to null,
                    "pagosRealizados" to 3,
                    "numeroPagos" to 1,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "Obrera",
            "zonaTitulo" to "Obrera",
            "hasVencidos" to false,
            "total" to 3,
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J17",
                    "nombre" to "Eco A Zona Nueva",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Obrera",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to true,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J03",
                    "nombre" to "ZU\u00D1IGA LOPEZ MARIA",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "01-01-08624-0077643",
                    "zona" to "Obrera",
                    "tipo" to "ruta",
                    "diaPago" to "Lunes",
                    "estado" to "ruta",
                    "deudaTotal" to null,
                    "pagosRealizados" to 0,
                    "numeroPagos" to 1,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J04",
                    "nombre" to "Ruta Cerrada",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Obrera",
                    "tipo" to "ruta",
                    "diaPago" to "Martes",
                    "estado" to "liquidado",
                    "deudaTotal" to null,
                    "pagosRealizados" to 0,
                    "numeroPagos" to 1,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "__sin_zona__",
            "zonaTitulo" to "Sin zona",
            "hasVencidos" to false,
            "total" to 1,
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J21",
                    "nombre" to "Sin Zona",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        )
    )

    private fun zonaDeJs(): Any? = listOf<Any?>(
        mapOf<String, Any?>(
            "zonaKey" to "2",
            "zonaTitulo" to "2",
            "hasVencidos" to false,
            "total" to 1,
            "pct" to 0,
            "nivel" to "ok",
            "mapaX" to 0.7109007136560128,
            "mapaY" to 0.4540227153207849,
            "pendientes" to 0,
            "mapaPie" to "1 cliente",
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J19",
                    "nombre" to "Colonia Dos",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "2",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "5",
            "zonaTitulo" to "5",
            "hasVencidos" to false,
            "total" to 1,
            "pct" to 0,
            "nivel" to "ok",
            "mapaX" to 0.3122123786010191,
            "mapaY" to 0.49895225309649816,
            "pendientes" to 0,
            "mapaPie" to "1 cliente",
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J20",
                    "nombre" to "Colonia Cinco Numero",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to 5,
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3045,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "10",
            "zonaTitulo" to "10",
            "hasVencidos" to true,
            "total" to 1,
            "pct" to 100,
            "nivel" to "bad",
            "mapaX" to 0.6494846658573038,
            "mapaY" to 0.94,
            "pendientes" to 1,
            "mapaPie" to "1 vencido",
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J18",
                    "nombre" to "Colonia Diez",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "10",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 6080,
                    "pagosRealizados" to 10,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "Centro",
            "zonaTitulo" to "Centro",
            "hasVencidos" to true,
            "total" to 7,
            "pct" to 33,
            "nivel" to "warn",
            "mapaX" to 0.821216,
            "mapaY" to 0.09814400000000001,
            "pendientes" to 2,
            "mapaPie" to "2 vencidos",
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "7",
                    "nombre" to "Clave Siete",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Centro",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 6080,
                    "pagosRealizados" to 10,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-5",
                    "nombre" to "Clave Menos Cinco",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Centro",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 6080,
                    "pagosRealizados" to 10,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "12",
                    "nombre" to "Clave Doce",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Centro",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "007",
                    "nombre" to "Clave Con Ceros",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Centro",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J01",
                    "nombre" to "Kenia Judith Ruvalcaba Hern\u00E1ndez",
                    "domicilio" to "C. 5 DE MAYO \"B\" 214",
                    "telefono" to "8341600611",
                    "numCliente" to "01-01-09305-1774743",
                    "zona" to "Centro",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to false,
                    "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/4AAQSkZJRg=="
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J05",
                    "nombre" to "Ruta Del Formulario",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Centro",
                    "tipo" to "ruta",
                    "diaPago" to "Lunes",
                    "estado" to "ruta",
                    "deudaTotal" to 0,
                    "pagosRealizados" to 0,
                    "numeroPagos" to 1,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J06",
                    "nombre" to "Ya Liquidado",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Centro",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "liquidado",
                    "deudaTotal" to 0,
                    "pagosRealizados" to 30,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "\u00C1lamos",
            "zonaTitulo" to "\u00C1lamos",
            "hasVencidos" to true,
            "total" to 2,
            "pct" to 100,
            "nivel" to "bad",
            "mapaX" to 0.8447104273253774,
            "mapaY" to 0.6475931986249464,
            "pendientes" to 1,
            "mapaPie" to "1 vencido",
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J02",
                    "nombre" to "YANEZ ESPINOZA JORGE ALBERTO",
                    "domicilio" to "",
                    "telefono" to 8341600611L,
                    "numCliente" to "",
                    "zona" to "\u00C1lamos",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 25000,
                    "pagosRealizados" to 10,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J15",
                    "nombre" to "No Contactable",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Cambio de domicilio",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 6080,
                    "pagosRealizados" to 10,
                    "numeroPagos" to 30,
                    "esNoContactable" to true,
                    "esEcoZona" to true,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/2wBDAAg="
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "Obrera",
            "zonaTitulo" to "Obrera",
            "hasVencidos" to false,
            "total" to 3,
            "pct" to 0,
            "nivel" to "ok",
            "mapaX" to 0.2831892757082643,
            "mapaY" to 0.7412558398669473,
            "pendientes" to 0,
            "mapaPie" to "3 clientes",
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J17",
                    "nombre" to "Eco A Zona Nueva",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Obrera",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to true,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J03",
                    "nombre" to "ZU\u00D1IGA LOPEZ MARIA",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "01-01-08624-0077643",
                    "zona" to "Obrera",
                    "tipo" to "ruta",
                    "diaPago" to "Lunes",
                    "estado" to "ruta",
                    "deudaTotal" to null,
                    "pagosRealizados" to 0,
                    "numeroPagos" to 1,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J04",
                    "nombre" to "Ruta Cerrada",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Obrera",
                    "tipo" to "ruta",
                    "diaPago" to "Martes",
                    "estado" to "liquidado",
                    "deudaTotal" to null,
                    "pagosRealizados" to 0,
                    "numeroPagos" to 1,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "Nogal",
            "zonaTitulo" to "Nogal",
            "hasVencidos" to true,
            "total" to 4,
            "pct" to 25,
            "nivel" to "warn",
            "mapaX" to 0.6539152426183967,
            "mapaY" to 0.7315833191735678,
            "pendientes" to 1,
            "mapaPie" to "1 vencido",
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J08",
                    "nombre" to "Texto Con Espacios",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Nogal",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 3648,
                    "pagosRealizados" to 0,
                    "numeroPagos" to " 12 ",
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J23",
                    "nombre" to "Convenio Del Formulario",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Nogal",
                    "tipo" to "",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J24",
                    "nombre" to 12345,
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to 1774743,
                    "zona" to "Nogal",
                    "tipo" to "",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J07",
                    "nombre" to "Texto Contra Texto",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Nogal",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "liquidado",
                    "deudaTotal" to 6384,
                    "pagosRealizados" to "9",
                    "numeroPagos" to "30",
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "\u00D1and\u00FA",
            "zonaTitulo" to "\u00D1and\u00FA",
            "hasVencidos" to false,
            "total" to 2,
            "pct" to 0,
            "nivel" to "ok",
            "mapaX" to 0.22941987997668162,
            "mapaY" to 0.11895482835150194,
            "pendientes" to 0,
            "mapaPie" to "2 clientes",
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J09",
                    "nombre" to "Sin Fecha De Inicio",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "\u00D1and\u00FA",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 8208,
                    "pagosRealizados" to 3,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J10",
                    "nombre" to "Sin Numero De Pagos",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "\u00D1and\u00FA",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to null,
                    "pagosRealizados" to 3,
                    "numeroPagos" to 1,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "\u00C9lite",
            "zonaTitulo" to "\u00C9lite",
            "hasVencidos" to true,
            "total" to 2,
            "pct" to 50,
            "nivel" to "bad",
            "mapaX" to 0.4677795934396065,
            "mapaY" to 0.6377181874049862,
            "pendientes" to 1,
            "mapaPie" to "1 vencido",
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J11",
                    "nombre" to "Fecha Sin Ceros",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "\u00C9lite",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 6080,
                    "pagosRealizados" to 10,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J12",
                    "nombre" to "Fecha Con Hora",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "\u00C9lite",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 4256,
                    "pagosRealizados" to 16,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "eje",
            "zonaTitulo" to "eje",
            "hasVencidos" to true,
            "total" to 2,
            "pct" to 100,
            "nivel" to "bad",
            "mapaX" to 0.0819200767632339,
            "mapaY" to 0.7955499685842279,
            "pendientes" to 2,
            "mapaPie" to "2 vencidos",
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J13",
                    "nombre" to "Fecha En UTC",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "eje",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 4560,
                    "pagosRealizados" to 15,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J14",
                    "nombre" to "Fecha Como Numero",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "eje",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 7600,
                    "pagosRealizados" to 5,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "Cambio de domicilio",
            "zonaTitulo" to "Cambio de domicilio",
            "hasVencidos" to true,
            "total" to 2,
            "pct" to 50,
            "nivel" to "bad",
            "mapaX" to 0.8444918917034138,
            "mapaY" to 0.8663160483894417,
            "pendientes" to 1,
            "mapaPie" to "1 vencido",
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J15",
                    "nombre" to "No Contactable",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Cambio de domicilio",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "vencido",
                    "deudaTotal" to 6080,
                    "pagosRealizados" to 10,
                    "numeroPagos" to 30,
                    "esNoContactable" to true,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/2wBDAAg="
                ),
                mapOf<String, Any?>(
                    "clienteId" to "-J16",
                    "nombre" to "No Contactable Misma Zona",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Cambio de domicilio",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to true,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "__sin_zona__",
            "zonaTitulo" to "Sin zona",
            "hasVencidos" to false,
            "total" to 1,
            "pct" to 0,
            "nivel" to "ok",
            "mapaX" to 0.4633490166785136,
            "mapaY" to 0.8461348682314184,
            "pendientes" to 0,
            "mapaPie" to "1 cliente",
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J21",
                    "nombre" to "Sin Zona",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "centro",
            "zonaTitulo" to "centro",
            "hasVencidos" to false,
            "total" to 1,
            "pct" to 0,
            "nivel" to "ok",
            "mapaX" to 0.5063900082990397,
            "mapaY" to 0.413618331257466,
            "pendientes" to 0,
            "mapaPie" to "1 cliente",
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J22",
                    "nombre" to "centro min\u00FAscula",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "centro",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to false,
                    "esEcoZona" to false,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        ),
        mapOf<String, Any?>(
            "zonaKey" to "Lomas Norte",
            "zonaTitulo" to "Lomas Norte",
            "hasVencidos" to false,
            "total" to 1,
            "pct" to 0,
            "nivel" to "ok",
            "mapaX" to 0.4048608293731377,
            "mapaY" to 0.23154974889418445,
            "pendientes" to 0,
            "mapaPie" to "1 cliente",
            "clientes" to listOf<Any?>(
                mapOf<String, Any?>(
                    "clienteId" to "-J17",
                    "nombre" to "Eco A Zona Nueva",
                    "domicilio" to "",
                    "telefono" to "",
                    "numCliente" to "",
                    "zona" to "Obrera",
                    "tipo" to "convenio",
                    "diaPago" to "Lunes",
                    "estado" to "activo",
                    "deudaTotal" to 3040,
                    "pagosRealizados" to 20,
                    "numeroPagos" to 30,
                    "esNoContactable" to true,
                    "esEcoZona" to true,
                    "sinGps" to true,
                    "fotoMiniDataUrl" to ""
                )
            )
        )
    )

    private fun disponiblesDeJs(): Any? = listOf<Any?>(
        "2",
        "5",
        "10",
        "Centro",
        "\u00C1lamos",
        "Obrera",
        "Nogal",
        "\u00D1and\u00FA",
        "\u00C9lite",
        "eje",
        "Cambio de domicilio",
        "__sin_zona__",
        "centro",
        "Lomas Norte"
    )

    /** El caso chico de los filtros: cuatro clientes, todos en Centro. */
    private fun crudosFiltros(): List<Pair<String, Map<String, Any?>>> = listOf<Pair<String, Map<String, Any?>>>(
        "-F1" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "nombre" to "Vencido",
            "zona" to "Centro",
            "numeroPagos" to 30L,
            "pagosRealizados" to 10L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-05-07",
            "diaPago" to "Lunes",
            "numCliente" to "01-01-09305-1000001"
        ),
        "-F2" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "nombre" to "Al Corriente",
            "zona" to "Centro",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Martes",
            "numCliente" to "01-01-09305-1000002"
        ),
        "-F3" to mapOf<String, Any?>(
            "tipo" to "ruta",
            "nombre" to "De Ruta",
            "zona" to "Centro",
            "diaPago" to "Lunes",
            "numCliente" to "01-01-08624-0077643"
        ),
        "-F4" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "nombre" to "Con Foto",
            "zona" to "Centro",
            "numeroPagos" to 12L,
            "pagosRealizados" to 12L,
            "cuotaSemanal" to 150L,
            "fechaInicio" to "2026-02-26",
            "diaPago" to "Lunes",
            "numCliente" to "01-01-09305-1000004"
        )
    )

    /** actualizarCartera con el filtro de zona en Centro: no deja a nadie fuera. */
    private fun filtroCentro(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 1,
            "porCobrar" to null,
            "total" to 4,
            "activos" to 1,
            "liquidados" to 1,
            "rutas" to 1
        ),
        "gruposUrgencia" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to true,
                "total" to 4,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F1",
                        "nombre" to "Vencido",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000001",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-F2",
                        "nombre" to "Al Corriente",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000002",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Martes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-F3",
                        "nombre" to "De Ruta",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-08624-0077643",
                        "zona" to "Centro",
                        "tipo" to "ruta",
                        "diaPago" to "Lunes",
                        "estado" to "ruta",
                        "deudaTotal" to null,
                        "pagosRealizados" to 0,
                        "numeroPagos" to 1,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-F4",
                        "nombre" to "Con Foto",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000004",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "liquidado",
                        "deudaTotal" to 0,
                        "pagosRealizados" to 12,
                        "numeroPagos" to 12,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/AAAA"
                    )
                )
            )
        ),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to true,
                "total" to 4,
                "pct" to 33,
                "nivel" to "warn",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F1",
                        "nombre" to "Vencido",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000001",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-F2",
                        "nombre" to "Al Corriente",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000002",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Martes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-F3",
                        "nombre" to "De Ruta",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-08624-0077643",
                        "zona" to "Centro",
                        "tipo" to "ruta",
                        "diaPago" to "Lunes",
                        "estado" to "ruta",
                        "deudaTotal" to null,
                        "pagosRealizados" to 0,
                        "numeroPagos" to 1,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-F4",
                        "nombre" to "Con Foto",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000004",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "liquidado",
                        "deudaTotal" to 0,
                        "pagosRealizados" to 12,
                        "numeroPagos" to 12,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/AAAA"
                    )
                )
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "Centro"
        )
    )

    /** actualizarCartera con el filtro de estado en «vencido»: deja fuera a tres. */
    private fun filtroVencidos(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 1,
            "porCobrar" to null,
            "total" to 4,
            "activos" to 1,
            "liquidados" to 1,
            "rutas" to 1
        ),
        "gruposUrgencia" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to true,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F1",
                        "nombre" to "Vencido",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000001",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to true,
                "total" to 1,
                "pct" to 100,
                "nivel" to "bad",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F1",
                        "nombre" to "Vencido",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000001",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "Centro"
        )
    )

    @Test
    fun contratoIgualAlDeJs() {
        val js = CarteraContrato.sinMiniaturas(deJs())
        assertFalse("sin filtros no falta nadie", CarteraContrato.dejaClientesFuera(js))
        assertNull(EspejoArbol.primeraDiferencia(js, CarteraContrato.armar(crudos(), ahora)))
    }

    @Test
    fun elOrdenEnQueLlegaLaCarteraNoImporta() {
        // Android entrega los hijos en SU orden; CarteraContrato los pone en el de JS.
        val js = CarteraContrato.sinMiniaturas(deJs())
        assertNull(EspejoArbol.primeraDiferencia(js, CarteraContrato.armar(crudos().reversed(), ahora)))
        assertNull(EspejoArbol.primeraDiferencia(js, CarteraContrato.armar(crudos().sortedBy { it.first }, ahora)))
    }

    @Test
    fun laMiniaturaEsLoUnicoQueSeQuita() {
        val dif = EspejoArbol.primeraDiferencia(deJs(), CarteraContrato.armar(crudos(), ahora))
        assertNotNull(dif)
        assertTrue(dif!!, dif.endsWith("." + CarteraContrato.CAMPO_MINIATURA + ": falta del lado nativo"))
    }

    @Test
    fun unFiltroQueNoDejaANadieFueraSeCompara() {
        val js = CarteraContrato.sinMiniaturas(filtroCentro())
        assertFalse(CarteraContrato.dejaClientesFuera(js))
        assertNull(EspejoArbol.primeraDiferencia(js, CarteraContrato.armar(crudosFiltros(), ahora)))
    }

    @Test
    fun unFiltroQueDejaClientesFueraNoSeCompara() {
        assertTrue(CarteraContrato.dejaClientesFuera(CarteraContrato.sinMiniaturas(filtroVencidos())))
        // Y sin kpis o sin grupos tampoco: no hay con qué saberlo.
        assertTrue(CarteraContrato.dejaClientesFuera(emptyMap()))
    }

    @Test
    fun loQuePintaKotlinEsLoQueMandaJsConFotos() {
        // CarteraDirecto le da a la pantalla armar() con las miniaturas que
        // mandó JS: tiene que ser, campo por campo, lo que JS le dio.
        val mini = CarteraContrato.miniaturasNuevas(emptyMap(), deJs(), true)
        assertEquals(2, mini.size)
        assertNull(EspejoArbol.primeraDiferencia(deJs(), CarteraContrato.conMiniaturas(CarteraContrato.armar(crudos(), ahora), mini)))
        // Una lista de JS con filtro no le borra la foto a los que dejó fuera…
        assertEquals(mini, CarteraContrato.miniaturasNuevas(mini, filtroVencidos(), false))
        // …y una completa reemplaza todo.
        assertEquals(1, CarteraContrato.miniaturasNuevas(mini, filtroCentro(), true).size)
    }

    /** actualizarCartera con zona Centro. */
    private fun filtroF0(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 1,
            "porCobrar" to null,
            "total" to 4,
            "activos" to 1,
            "liquidados" to 1,
            "rutas" to 1
        ),
        "gruposUrgencia" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to true,
                "total" to 4,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F1",
                        "nombre" to "Vencido",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000001",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-F2",
                        "nombre" to "Al Corriente",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000002",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Martes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-F3",
                        "nombre" to "De Ruta",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-08624-0077643",
                        "zona" to "Centro",
                        "tipo" to "ruta",
                        "diaPago" to "Lunes",
                        "estado" to "ruta",
                        "deudaTotal" to null,
                        "pagosRealizados" to 0,
                        "numeroPagos" to 1,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-F4",
                        "nombre" to "Con Foto",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000004",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "liquidado",
                        "deudaTotal" to 0,
                        "pagosRealizados" to 12,
                        "numeroPagos" to 12,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/AAAA"
                    )
                )
            )
        ),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to true,
                "total" to 4,
                "pct" to 33,
                "nivel" to "warn",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F1",
                        "nombre" to "Vencido",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000001",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-F2",
                        "nombre" to "Al Corriente",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000002",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Martes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-F3",
                        "nombre" to "De Ruta",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-08624-0077643",
                        "zona" to "Centro",
                        "tipo" to "ruta",
                        "diaPago" to "Lunes",
                        "estado" to "ruta",
                        "deudaTotal" to null,
                        "pagosRealizados" to 0,
                        "numeroPagos" to 1,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-F4",
                        "nombre" to "Con Foto",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000004",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "liquidado",
                        "deudaTotal" to 0,
                        "pagosRealizados" to 12,
                        "numeroPagos" to 12,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/AAAA"
                    )
                )
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "Centro"
        )
    )

    /** actualizarCartera con solo vencidos. */
    private fun filtroF1(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 1,
            "porCobrar" to null,
            "total" to 4,
            "activos" to 1,
            "liquidados" to 1,
            "rutas" to 1
        ),
        "gruposUrgencia" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to true,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F1",
                        "nombre" to "Vencido",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000001",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to true,
                "total" to 1,
                "pct" to 100,
                "nivel" to "bad",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F1",
                        "nombre" to "Vencido",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000001",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "Centro"
        )
    )

    /** actualizarCartera con solo ruta. */
    private fun filtroF2(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 1,
            "porCobrar" to null,
            "total" to 4,
            "activos" to 1,
            "liquidados" to 1,
            "rutas" to 1
        ),
        "gruposUrgencia" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F3",
                        "nombre" to "De Ruta",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-08624-0077643",
                        "zona" to "Centro",
                        "tipo" to "ruta",
                        "diaPago" to "Lunes",
                        "estado" to "ruta",
                        "deudaTotal" to null,
                        "pagosRealizados" to 0,
                        "numeroPagos" to 1,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 1,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 0,
                "mapaPie" to "1 cliente",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F3",
                        "nombre" to "De Ruta",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-08624-0077643",
                        "zona" to "Centro",
                        "tipo" to "ruta",
                        "diaPago" to "Lunes",
                        "estado" to "ruta",
                        "deudaTotal" to null,
                        "pagosRealizados" to 0,
                        "numeroPagos" to 1,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "Centro"
        )
    )

    /** actualizarCartera con búsqueda por nombre. */
    private fun filtroF3(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 1,
            "porCobrar" to null,
            "total" to 4,
            "activos" to 1,
            "liquidados" to 1,
            "rutas" to 1
        ),
        "gruposUrgencia" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F4",
                        "nombre" to "Con Foto",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000004",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "liquidado",
                        "deudaTotal" to 0,
                        "pagosRealizados" to 12,
                        "numeroPagos" to 12,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/AAAA"
                    )
                )
            )
        ),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 1,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 0,
                "mapaPie" to "1 cliente",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F4",
                        "nombre" to "Con Foto",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000004",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "liquidado",
                        "deudaTotal" to 0,
                        "pagosRealizados" to 12,
                        "numeroPagos" to 12,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/AAAA"
                    )
                )
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "Centro"
        )
    )

    /** actualizarCartera con búsqueda por número de cliente. */
    private fun filtroF4(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 1,
            "porCobrar" to null,
            "total" to 4,
            "activos" to 1,
            "liquidados" to 1,
            "rutas" to 1
        ),
        "gruposUrgencia" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F3",
                        "nombre" to "De Ruta",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-08624-0077643",
                        "zona" to "Centro",
                        "tipo" to "ruta",
                        "diaPago" to "Lunes",
                        "estado" to "ruta",
                        "deudaTotal" to null,
                        "pagosRealizados" to 0,
                        "numeroPagos" to 1,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 1,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 0,
                "mapaPie" to "1 cliente",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F3",
                        "nombre" to "De Ruta",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-08624-0077643",
                        "zona" to "Centro",
                        "tipo" to "ruta",
                        "diaPago" to "Lunes",
                        "estado" to "ruta",
                        "deudaTotal" to null,
                        "pagosRealizados" to 0,
                        "numeroPagos" to 1,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "Centro"
        )
    )

    /** actualizarCartera con estado, tipo y búsqueda con mayúscula a la vez. */
    private fun filtroF5(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 1,
            "porCobrar" to null,
            "total" to 4,
            "activos" to 1,
            "liquidados" to 1,
            "rutas" to 1
        ),
        "gruposUrgencia" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F2",
                        "nombre" to "Al Corriente",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000002",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Martes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 1,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 0,
                "mapaPie" to "1 cliente",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-F2",
                        "nombre" to "Al Corriente",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "01-01-09305-1000002",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Martes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "Centro"
        )
    )

    /** actualizarCartera con una zona sin nadie: el mapa queda, apagado. */
    private fun filtroF6(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 1,
            "porCobrar" to null,
            "total" to 4,
            "activos" to 1,
            "liquidados" to 1,
            "rutas" to 1
        ),
        "gruposUrgencia" to emptyList<Any?>(),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "Centro"
        )
    )

    /** actualizarCartera: zona Nogal en la cartera grande. */
    private fun filtroJ0(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 9,
            "porCobrar" to null,
            "total" to 28,
            "activos" to 14,
            "liquidados" to 3,
            "rutas" to 2
        ),
        "gruposUrgencia" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Nogal",
                "zonaTitulo" to "Nogal",
                "hasVencidos" to true,
                "total" to 4,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J08",
                        "nombre" to "Texto Con Espacios",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Nogal",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 3648,
                        "pagosRealizados" to 0,
                        "numeroPagos" to " 12 ",
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J23",
                        "nombre" to "Convenio Del Formulario",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Nogal",
                        "tipo" to "",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J24",
                        "nombre" to 12345,
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to 1774743,
                        "zona" to "Nogal",
                        "tipo" to "",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J07",
                        "nombre" to "Texto Contra Texto",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Nogal",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "liquidado",
                        "deudaTotal" to 6384,
                        "pagosRealizados" to "9",
                        "numeroPagos" to "30",
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "2",
                "zonaTitulo" to "2",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.7109007136560128,
                "mapaY" to 0.4540227153207849,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "5",
                "zonaTitulo" to "5",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.3122123786010191,
                "mapaY" to 0.49895225309649816,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "10",
                "zonaTitulo" to "10",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.6494846658573038,
                "mapaY" to 0.94,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00C1lamos",
                "zonaTitulo" to "\u00C1lamos",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.8447104273253774,
                "mapaY" to 0.6475931986249464,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Obrera",
                "zonaTitulo" to "Obrera",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.2831892757082643,
                "mapaY" to 0.7412558398669473,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Nogal",
                "zonaTitulo" to "Nogal",
                "hasVencidos" to true,
                "total" to 4,
                "pct" to 25,
                "nivel" to "warn",
                "mapaX" to 0.6539152426183967,
                "mapaY" to 0.7315833191735678,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J08",
                        "nombre" to "Texto Con Espacios",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Nogal",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 3648,
                        "pagosRealizados" to 0,
                        "numeroPagos" to " 12 ",
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J23",
                        "nombre" to "Convenio Del Formulario",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Nogal",
                        "tipo" to "",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J24",
                        "nombre" to 12345,
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to 1774743,
                        "zona" to "Nogal",
                        "tipo" to "",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J07",
                        "nombre" to "Texto Contra Texto",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Nogal",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "liquidado",
                        "deudaTotal" to 6384,
                        "pagosRealizados" to "9",
                        "numeroPagos" to "30",
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00D1and\u00FA",
                "zonaTitulo" to "\u00D1and\u00FA",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.22941987997668162,
                "mapaY" to 0.11895482835150194,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00C9lite",
                "zonaTitulo" to "\u00C9lite",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.4677795934396065,
                "mapaY" to 0.6377181874049862,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "eje",
                "zonaTitulo" to "eje",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.0819200767632339,
                "mapaY" to 0.7955499685842279,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Cambio de domicilio",
                "zonaTitulo" to "Cambio de domicilio",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.8444918917034138,
                "mapaY" to 0.8663160483894417,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "__sin_zona__",
                "zonaTitulo" to "Sin zona",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.4633490166785136,
                "mapaY" to 0.8461348682314184,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "centro",
                "zonaTitulo" to "centro",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.5063900082990397,
                "mapaY" to 0.413618331257466,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Lomas Norte",
                "zonaTitulo" to "Lomas Norte",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.4048608293731377,
                "mapaY" to 0.23154974889418445,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "2",
            "5",
            "10",
            "Centro",
            "\u00C1lamos",
            "Obrera",
            "Nogal",
            "\u00D1and\u00FA",
            "\u00C9lite",
            "eje",
            "Cambio de domicilio",
            "__sin_zona__",
            "centro",
            "Lomas Norte"
        )
    )

    /** actualizarCartera: vencidos en la cartera grande. */
    private fun filtroJ1(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 9,
            "porCobrar" to null,
            "total" to 28,
            "activos" to 14,
            "liquidados" to 3,
            "rutas" to 2
        ),
        "gruposUrgencia" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "10",
                "zonaTitulo" to "10",
                "hasVencidos" to true,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J18",
                        "nombre" to "Colonia Diez",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "10",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00C1lamos",
                "zonaTitulo" to "\u00C1lamos",
                "hasVencidos" to true,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J02",
                        "nombre" to "YANEZ ESPINOZA JORGE ALBERTO",
                        "domicilio" to "",
                        "telefono" to 8341600611L,
                        "numCliente" to "",
                        "zona" to "\u00C1lamos",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 25000,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Cambio de domicilio",
                "zonaTitulo" to "Cambio de domicilio",
                "hasVencidos" to true,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J15",
                        "nombre" to "No Contactable",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Cambio de domicilio",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to true,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/2wBDAAg="
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to true,
                "total" to 2,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "7",
                        "nombre" to "Clave Siete",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-5",
                        "nombre" to "Clave Menos Cinco",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "eje",
                "zonaTitulo" to "eje",
                "hasVencidos" to true,
                "total" to 2,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J13",
                        "nombre" to "Fecha En UTC",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "eje",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 4560,
                        "pagosRealizados" to 15,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J14",
                        "nombre" to "Fecha Como Numero",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "eje",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 7600,
                        "pagosRealizados" to 5,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00C9lite",
                "zonaTitulo" to "\u00C9lite",
                "hasVencidos" to true,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J11",
                        "nombre" to "Fecha Sin Ceros",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "\u00C9lite",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Nogal",
                "zonaTitulo" to "Nogal",
                "hasVencidos" to true,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J08",
                        "nombre" to "Texto Con Espacios",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Nogal",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 3648,
                        "pagosRealizados" to 0,
                        "numeroPagos" to " 12 ",
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "2",
                "zonaTitulo" to "2",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.7109007136560128,
                "mapaY" to 0.4540227153207849,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "5",
                "zonaTitulo" to "5",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.3122123786010191,
                "mapaY" to 0.49895225309649816,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "10",
                "zonaTitulo" to "10",
                "hasVencidos" to true,
                "total" to 1,
                "pct" to 100,
                "nivel" to "bad",
                "mapaX" to 0.6494846658573038,
                "mapaY" to 0.94,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J18",
                        "nombre" to "Colonia Diez",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "10",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to true,
                "total" to 2,
                "pct" to 100,
                "nivel" to "bad",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 2,
                "mapaPie" to "2 vencidos",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "7",
                        "nombre" to "Clave Siete",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-5",
                        "nombre" to "Clave Menos Cinco",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00C1lamos",
                "zonaTitulo" to "\u00C1lamos",
                "hasVencidos" to true,
                "total" to 2,
                "pct" to 100,
                "nivel" to "bad",
                "mapaX" to 0.8447104273253774,
                "mapaY" to 0.6475931986249464,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J02",
                        "nombre" to "YANEZ ESPINOZA JORGE ALBERTO",
                        "domicilio" to "",
                        "telefono" to 8341600611L,
                        "numCliente" to "",
                        "zona" to "\u00C1lamos",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 25000,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J15",
                        "nombre" to "No Contactable",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Cambio de domicilio",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to true,
                        "esEcoZona" to true,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/2wBDAAg="
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Obrera",
                "zonaTitulo" to "Obrera",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.2831892757082643,
                "mapaY" to 0.7412558398669473,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Nogal",
                "zonaTitulo" to "Nogal",
                "hasVencidos" to true,
                "total" to 1,
                "pct" to 100,
                "nivel" to "bad",
                "mapaX" to 0.6539152426183967,
                "mapaY" to 0.7315833191735678,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J08",
                        "nombre" to "Texto Con Espacios",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Nogal",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 3648,
                        "pagosRealizados" to 0,
                        "numeroPagos" to " 12 ",
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00D1and\u00FA",
                "zonaTitulo" to "\u00D1and\u00FA",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.22941987997668162,
                "mapaY" to 0.11895482835150194,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00C9lite",
                "zonaTitulo" to "\u00C9lite",
                "hasVencidos" to true,
                "total" to 1,
                "pct" to 100,
                "nivel" to "bad",
                "mapaX" to 0.4677795934396065,
                "mapaY" to 0.6377181874049862,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J11",
                        "nombre" to "Fecha Sin Ceros",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "\u00C9lite",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "eje",
                "zonaTitulo" to "eje",
                "hasVencidos" to true,
                "total" to 2,
                "pct" to 100,
                "nivel" to "bad",
                "mapaX" to 0.0819200767632339,
                "mapaY" to 0.7955499685842279,
                "pendientes" to 2,
                "mapaPie" to "2 vencidos",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J13",
                        "nombre" to "Fecha En UTC",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "eje",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 4560,
                        "pagosRealizados" to 15,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J14",
                        "nombre" to "Fecha Como Numero",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "eje",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 7600,
                        "pagosRealizados" to 5,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Cambio de domicilio",
                "zonaTitulo" to "Cambio de domicilio",
                "hasVencidos" to true,
                "total" to 1,
                "pct" to 100,
                "nivel" to "bad",
                "mapaX" to 0.8444918917034138,
                "mapaY" to 0.8663160483894417,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J15",
                        "nombre" to "No Contactable",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Cambio de domicilio",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to true,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/2wBDAAg="
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "__sin_zona__",
                "zonaTitulo" to "Sin zona",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.4633490166785136,
                "mapaY" to 0.8461348682314184,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "centro",
                "zonaTitulo" to "centro",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.5063900082990397,
                "mapaY" to 0.413618331257466,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Lomas Norte",
                "zonaTitulo" to "Lomas Norte",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.4048608293731377,
                "mapaY" to 0.23154974889418445,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "2",
            "5",
            "10",
            "Centro",
            "\u00C1lamos",
            "Obrera",
            "Nogal",
            "\u00D1and\u00FA",
            "\u00C9lite",
            "eje",
            "Cambio de domicilio",
            "__sin_zona__",
            "centro",
            "Lomas Norte"
        )
    )

    /** actualizarCartera: «Convenio»: también los de tipo vacío o sin tipo (v421; hasta la v420 no salían). */
    private fun filtroJ2(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 9,
            "porCobrar" to null,
            "total" to 28,
            "activos" to 14,
            "liquidados" to 3,
            "rutas" to 2
        ),
        "gruposUrgencia" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "10",
                "zonaTitulo" to "10",
                "hasVencidos" to true,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J18",
                        "nombre" to "Colonia Diez",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "10",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "2",
                "zonaTitulo" to "2",
                "hasVencidos" to false,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J19",
                        "nombre" to "Colonia Dos",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "2",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "5",
                "zonaTitulo" to "5",
                "hasVencidos" to false,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J20",
                        "nombre" to "Colonia Cinco Numero",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to 5,
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3045,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00C1lamos",
                "zonaTitulo" to "\u00C1lamos",
                "hasVencidos" to true,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J02",
                        "nombre" to "YANEZ ESPINOZA JORGE ALBERTO",
                        "domicilio" to "",
                        "telefono" to 8341600611L,
                        "numCliente" to "",
                        "zona" to "\u00C1lamos",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 25000,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Cambio de domicilio",
                "zonaTitulo" to "Cambio de domicilio",
                "hasVencidos" to true,
                "total" to 2,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J15",
                        "nombre" to "No Contactable",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Cambio de domicilio",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to true,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/2wBDAAg="
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J16",
                        "nombre" to "No Contactable Misma Zona",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Cambio de domicilio",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to true,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "centro",
                "zonaTitulo" to "centro",
                "hasVencidos" to false,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J22",
                        "nombre" to "centro min\u00FAscula",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to true,
                "total" to 6,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "7",
                        "nombre" to "Clave Siete",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-5",
                        "nombre" to "Clave Menos Cinco",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "12",
                        "nombre" to "Clave Doce",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "007",
                        "nombre" to "Clave Con Ceros",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J01",
                        "nombre" to "Kenia Judith Ruvalcaba Hern\u00E1ndez",
                        "domicilio" to "C. 5 DE MAYO \"B\" 214",
                        "telefono" to "8341600611",
                        "numCliente" to "01-01-09305-1774743",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to false,
                        "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/4AAQSkZJRg=="
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J06",
                        "nombre" to "Ya Liquidado",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "liquidado",
                        "deudaTotal" to 0,
                        "pagosRealizados" to 30,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "eje",
                "zonaTitulo" to "eje",
                "hasVencidos" to true,
                "total" to 2,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J13",
                        "nombre" to "Fecha En UTC",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "eje",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 4560,
                        "pagosRealizados" to 15,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J14",
                        "nombre" to "Fecha Como Numero",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "eje",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 7600,
                        "pagosRealizados" to 5,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00C9lite",
                "zonaTitulo" to "\u00C9lite",
                "hasVencidos" to true,
                "total" to 2,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J11",
                        "nombre" to "Fecha Sin Ceros",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "\u00C9lite",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J12",
                        "nombre" to "Fecha Con Hora",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "\u00C9lite",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 4256,
                        "pagosRealizados" to 16,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Nogal",
                "zonaTitulo" to "Nogal",
                "hasVencidos" to true,
                "total" to 4,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J08",
                        "nombre" to "Texto Con Espacios",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Nogal",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 3648,
                        "pagosRealizados" to 0,
                        "numeroPagos" to " 12 ",
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J23",
                        "nombre" to "Convenio Del Formulario",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Nogal",
                        "tipo" to "",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J24",
                        "nombre" to 12345,
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to 1774743,
                        "zona" to "Nogal",
                        "tipo" to "",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J07",
                        "nombre" to "Texto Contra Texto",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Nogal",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "liquidado",
                        "deudaTotal" to 6384,
                        "pagosRealizados" to "9",
                        "numeroPagos" to "30",
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00D1and\u00FA",
                "zonaTitulo" to "\u00D1and\u00FA",
                "hasVencidos" to false,
                "total" to 2,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J09",
                        "nombre" to "Sin Fecha De Inicio",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "\u00D1and\u00FA",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 8208,
                        "pagosRealizados" to 3,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J10",
                        "nombre" to "Sin Numero De Pagos",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "\u00D1and\u00FA",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to null,
                        "pagosRealizados" to 3,
                        "numeroPagos" to 1,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Obrera",
                "zonaTitulo" to "Obrera",
                "hasVencidos" to false,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J17",
                        "nombre" to "Eco A Zona Nueva",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Obrera",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to true,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "__sin_zona__",
                "zonaTitulo" to "Sin zona",
                "hasVencidos" to false,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J21",
                        "nombre" to "Sin Zona",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "2",
                "zonaTitulo" to "2",
                "hasVencidos" to false,
                "total" to 1,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.7109007136560128,
                "mapaY" to 0.4540227153207849,
                "pendientes" to 0,
                "mapaPie" to "1 cliente",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J19",
                        "nombre" to "Colonia Dos",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "2",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "5",
                "zonaTitulo" to "5",
                "hasVencidos" to false,
                "total" to 1,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.3122123786010191,
                "mapaY" to 0.49895225309649816,
                "pendientes" to 0,
                "mapaPie" to "1 cliente",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J20",
                        "nombre" to "Colonia Cinco Numero",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to 5,
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3045,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "10",
                "zonaTitulo" to "10",
                "hasVencidos" to true,
                "total" to 1,
                "pct" to 100,
                "nivel" to "bad",
                "mapaX" to 0.6494846658573038,
                "mapaY" to 0.94,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J18",
                        "nombre" to "Colonia Diez",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "10",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to true,
                "total" to 6,
                "pct" to 33,
                "nivel" to "warn",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 2,
                "mapaPie" to "2 vencidos",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "7",
                        "nombre" to "Clave Siete",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-5",
                        "nombre" to "Clave Menos Cinco",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "12",
                        "nombre" to "Clave Doce",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "007",
                        "nombre" to "Clave Con Ceros",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J01",
                        "nombre" to "Kenia Judith Ruvalcaba Hern\u00E1ndez",
                        "domicilio" to "C. 5 DE MAYO \"B\" 214",
                        "telefono" to "8341600611",
                        "numCliente" to "01-01-09305-1774743",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to false,
                        "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/4AAQSkZJRg=="
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J06",
                        "nombre" to "Ya Liquidado",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "liquidado",
                        "deudaTotal" to 0,
                        "pagosRealizados" to 30,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00C1lamos",
                "zonaTitulo" to "\u00C1lamos",
                "hasVencidos" to true,
                "total" to 2,
                "pct" to 100,
                "nivel" to "bad",
                "mapaX" to 0.8447104273253774,
                "mapaY" to 0.6475931986249464,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J02",
                        "nombre" to "YANEZ ESPINOZA JORGE ALBERTO",
                        "domicilio" to "",
                        "telefono" to 8341600611L,
                        "numCliente" to "",
                        "zona" to "\u00C1lamos",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 25000,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J15",
                        "nombre" to "No Contactable",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Cambio de domicilio",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to true,
                        "esEcoZona" to true,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/2wBDAAg="
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Obrera",
                "zonaTitulo" to "Obrera",
                "hasVencidos" to false,
                "total" to 1,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.2831892757082643,
                "mapaY" to 0.7412558398669473,
                "pendientes" to 0,
                "mapaPie" to "1 cliente",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J17",
                        "nombre" to "Eco A Zona Nueva",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Obrera",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to true,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Nogal",
                "zonaTitulo" to "Nogal",
                "hasVencidos" to true,
                "total" to 4,
                "pct" to 25,
                "nivel" to "warn",
                "mapaX" to 0.6539152426183967,
                "mapaY" to 0.7315833191735678,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J08",
                        "nombre" to "Texto Con Espacios",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Nogal",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 3648,
                        "pagosRealizados" to 0,
                        "numeroPagos" to " 12 ",
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J23",
                        "nombre" to "Convenio Del Formulario",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Nogal",
                        "tipo" to "",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J24",
                        "nombre" to 12345,
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to 1774743,
                        "zona" to "Nogal",
                        "tipo" to "",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J07",
                        "nombre" to "Texto Contra Texto",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Nogal",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "liquidado",
                        "deudaTotal" to 6384,
                        "pagosRealizados" to "9",
                        "numeroPagos" to "30",
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00D1and\u00FA",
                "zonaTitulo" to "\u00D1and\u00FA",
                "hasVencidos" to false,
                "total" to 2,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.22941987997668162,
                "mapaY" to 0.11895482835150194,
                "pendientes" to 0,
                "mapaPie" to "2 clientes",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J09",
                        "nombre" to "Sin Fecha De Inicio",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "\u00D1and\u00FA",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 8208,
                        "pagosRealizados" to 3,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J10",
                        "nombre" to "Sin Numero De Pagos",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "\u00D1and\u00FA",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to null,
                        "pagosRealizados" to 3,
                        "numeroPagos" to 1,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00C9lite",
                "zonaTitulo" to "\u00C9lite",
                "hasVencidos" to true,
                "total" to 2,
                "pct" to 50,
                "nivel" to "bad",
                "mapaX" to 0.4677795934396065,
                "mapaY" to 0.6377181874049862,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J11",
                        "nombre" to "Fecha Sin Ceros",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "\u00C9lite",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J12",
                        "nombre" to "Fecha Con Hora",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "\u00C9lite",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 4256,
                        "pagosRealizados" to 16,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "eje",
                "zonaTitulo" to "eje",
                "hasVencidos" to true,
                "total" to 2,
                "pct" to 100,
                "nivel" to "bad",
                "mapaX" to 0.0819200767632339,
                "mapaY" to 0.7955499685842279,
                "pendientes" to 2,
                "mapaPie" to "2 vencidos",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J13",
                        "nombre" to "Fecha En UTC",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "eje",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 4560,
                        "pagosRealizados" to 15,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J14",
                        "nombre" to "Fecha Como Numero",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "eje",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 7600,
                        "pagosRealizados" to 5,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Cambio de domicilio",
                "zonaTitulo" to "Cambio de domicilio",
                "hasVencidos" to true,
                "total" to 2,
                "pct" to 50,
                "nivel" to "bad",
                "mapaX" to 0.8444918917034138,
                "mapaY" to 0.8663160483894417,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J15",
                        "nombre" to "No Contactable",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Cambio de domicilio",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to true,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to "data:image/jpeg;base64,/9j/2wBDAAg="
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-J16",
                        "nombre" to "No Contactable Misma Zona",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Cambio de domicilio",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to true,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "__sin_zona__",
                "zonaTitulo" to "Sin zona",
                "hasVencidos" to false,
                "total" to 1,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.4633490166785136,
                "mapaY" to 0.8461348682314184,
                "pendientes" to 0,
                "mapaPie" to "1 cliente",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J21",
                        "nombre" to "Sin Zona",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "centro",
                "zonaTitulo" to "centro",
                "hasVencidos" to false,
                "total" to 1,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.5063900082990397,
                "mapaY" to 0.413618331257466,
                "pendientes" to 0,
                "mapaPie" to "1 cliente",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J22",
                        "nombre" to "centro min\u00FAscula",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Lomas Norte",
                "zonaTitulo" to "Lomas Norte",
                "hasVencidos" to false,
                "total" to 1,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.4048608293731377,
                "mapaY" to 0.23154974889418445,
                "pendientes" to 0,
                "mapaPie" to "1 cliente",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J17",
                        "nombre" to "Eco A Zona Nueva",
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to "",
                        "zona" to "Obrera",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to true,
                        "esEcoZona" to true,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "2",
            "5",
            "10",
            "Centro",
            "\u00C1lamos",
            "Obrera",
            "Nogal",
            "\u00D1and\u00FA",
            "\u00C9lite",
            "eje",
            "Cambio de domicilio",
            "__sin_zona__",
            "centro",
            "Lomas Norte"
        )
    )

    /** actualizarCartera: una búsqueda sin coincidencias con clientes sin numCliente: ya no lanza (v421). */
    private fun filtroJ3(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 9,
            "porCobrar" to null,
            "total" to 28,
            "activos" to 14,
            "liquidados" to 3,
            "rutas" to 2
        ),
        "gruposUrgencia" to emptyList<Any?>(),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "2",
                "zonaTitulo" to "2",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.7109007136560128,
                "mapaY" to 0.4540227153207849,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "5",
                "zonaTitulo" to "5",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.3122123786010191,
                "mapaY" to 0.49895225309649816,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "10",
                "zonaTitulo" to "10",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.6494846658573038,
                "mapaY" to 0.94,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00C1lamos",
                "zonaTitulo" to "\u00C1lamos",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.8447104273253774,
                "mapaY" to 0.6475931986249464,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Obrera",
                "zonaTitulo" to "Obrera",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.2831892757082643,
                "mapaY" to 0.7412558398669473,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Nogal",
                "zonaTitulo" to "Nogal",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.6539152426183967,
                "mapaY" to 0.7315833191735678,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00D1and\u00FA",
                "zonaTitulo" to "\u00D1and\u00FA",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.22941987997668162,
                "mapaY" to 0.11895482835150194,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00C9lite",
                "zonaTitulo" to "\u00C9lite",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.4677795934396065,
                "mapaY" to 0.6377181874049862,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "eje",
                "zonaTitulo" to "eje",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.0819200767632339,
                "mapaY" to 0.7955499685842279,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Cambio de domicilio",
                "zonaTitulo" to "Cambio de domicilio",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.8444918917034138,
                "mapaY" to 0.8663160483894417,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "__sin_zona__",
                "zonaTitulo" to "Sin zona",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.4633490166785136,
                "mapaY" to 0.8461348682314184,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "centro",
                "zonaTitulo" to "centro",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.5063900082990397,
                "mapaY" to 0.413618331257466,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Lomas Norte",
                "zonaTitulo" to "Lomas Norte",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.4048608293731377,
                "mapaY" to 0.23154974889418445,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "2",
            "5",
            "10",
            "Centro",
            "\u00C1lamos",
            "Obrera",
            "Nogal",
            "\u00D1and\u00FA",
            "\u00C9lite",
            "eje",
            "Cambio de domicilio",
            "__sin_zona__",
            "centro",
            "Lomas Norte"
        )
    )

    /** actualizarCartera: una búsqueda que encuentra un nombre guardado como número (v421). */
    private fun filtroJ4(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 9,
            "porCobrar" to null,
            "total" to 28,
            "activos" to 14,
            "liquidados" to 3,
            "rutas" to 2
        ),
        "gruposUrgencia" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Nogal",
                "zonaTitulo" to "Nogal",
                "hasVencidos" to false,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J24",
                        "nombre" to 12345,
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to 1774743,
                        "zona" to "Nogal",
                        "tipo" to "",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "2",
                "zonaTitulo" to "2",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.7109007136560128,
                "mapaY" to 0.4540227153207849,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "5",
                "zonaTitulo" to "5",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.3122123786010191,
                "mapaY" to 0.49895225309649816,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "10",
                "zonaTitulo" to "10",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.6494846658573038,
                "mapaY" to 0.94,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00C1lamos",
                "zonaTitulo" to "\u00C1lamos",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.8447104273253774,
                "mapaY" to 0.6475931986249464,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Obrera",
                "zonaTitulo" to "Obrera",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.2831892757082643,
                "mapaY" to 0.7412558398669473,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Nogal",
                "zonaTitulo" to "Nogal",
                "hasVencidos" to false,
                "total" to 1,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.6539152426183967,
                "mapaY" to 0.7315833191735678,
                "pendientes" to 0,
                "mapaPie" to "1 cliente",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-J24",
                        "nombre" to 12345,
                        "domicilio" to "",
                        "telefono" to "",
                        "numCliente" to 1774743,
                        "zona" to "Nogal",
                        "tipo" to "",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00D1and\u00FA",
                "zonaTitulo" to "\u00D1and\u00FA",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.22941987997668162,
                "mapaY" to 0.11895482835150194,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00C9lite",
                "zonaTitulo" to "\u00C9lite",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.4677795934396065,
                "mapaY" to 0.6377181874049862,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "eje",
                "zonaTitulo" to "eje",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.0819200767632339,
                "mapaY" to 0.7955499685842279,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Cambio de domicilio",
                "zonaTitulo" to "Cambio de domicilio",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.8444918917034138,
                "mapaY" to 0.8663160483894417,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "__sin_zona__",
                "zonaTitulo" to "Sin zona",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.4633490166785136,
                "mapaY" to 0.8461348682314184,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "centro",
                "zonaTitulo" to "centro",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.5063900082990397,
                "mapaY" to 0.413618331257466,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Lomas Norte",
                "zonaTitulo" to "Lomas Norte",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.4048608293731377,
                "mapaY" to 0.23154974889418445,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "2",
            "5",
            "10",
            "Centro",
            "\u00C1lamos",
            "Obrera",
            "Nogal",
            "\u00D1and\u00FA",
            "\u00C9lite",
            "eje",
            "Cambio de domicilio",
            "__sin_zona__",
            "centro",
            "Lomas Norte"
        )
    )

    @Test
    fun losFiltrosSeArmanConLosDeJs() {
        // v418: con los filtros que manda JS en estadoJson, Kotlin arma lo mismo aunque deje clientes fuera.
        assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(filtroF0()), CarteraContrato.armar(crudosFiltros(), ahora, CarteraContrato.Filtros("", "", "Centro", ""))))
        assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(filtroF1()), CarteraContrato.armar(crudosFiltros(), ahora, CarteraContrato.Filtros("vencido", "", "", ""))))
        assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(filtroF2()), CarteraContrato.armar(crudosFiltros(), ahora, CarteraContrato.Filtros("", "ruta", "", ""))))
        assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(filtroF3()), CarteraContrato.armar(crudosFiltros(), ahora, CarteraContrato.Filtros("", "", "", "con"))))
        assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(filtroF4()), CarteraContrato.armar(crudosFiltros(), ahora, CarteraContrato.Filtros("", "", "", "0077643"))))
        assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(filtroF5()), CarteraContrato.armar(crudosFiltros(), ahora, CarteraContrato.Filtros("activo", "convenio", "", "O"))))
        assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(filtroF6()), CarteraContrato.armar(crudosFiltros(), ahora, CarteraContrato.Filtros("", "", "Obrera", ""))))
        assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(filtroJ0()), CarteraContrato.armar(crudos(), ahora, CarteraContrato.Filtros("", "", "Nogal", ""))))
        assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(filtroJ1()), CarteraContrato.armar(crudos(), ahora, CarteraContrato.Filtros("vencido", "", "", ""))))
        assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(filtroJ2()), CarteraContrato.armar(crudos(), ahora, CarteraContrato.Filtros("", "convenio", "", ""))))
        assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(filtroJ3()), CarteraContrato.armar(crudos(), ahora, CarteraContrato.Filtros("", "", "", "zzz"))))
        assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(filtroJ4()), CarteraContrato.armar(crudos(), ahora, CarteraContrato.Filtros("", "", "", "123"))))
    }

    /** Los clienteId de una Cartera armada (de sus grupos por urgencia). */
    private fun idsDe(contrato: Map<String, Any?>): Set<Any?> =
        (contrato["gruposUrgencia"] as List<*>).flatMap { g -> ((g as Map<*, *>)["clientes"] as List<*>).map { (it as Map<*, *>)["clienteId"] } }.toSet()

    @Test
    fun laBusquedaYaNoLanzaYConvenioEsTodoLoQueNoEsRuta() {
        // v421 · hasta la v420, c.numCliente.toLowerCase() sin ||'' hacía lanzar a JS (y a Kotlin, por copiarlo)
        // con un cliente sin numCliente cuyo nombre no coincide. Ahora se busca en String(x ?? '').
        try {
            assertTrue(idsDe(CarteraContrato.armar(crudos(), ahora, CarteraContrato.Filtros(busqueda = "zzz"))).isEmpty())
        } catch (e: HoyContrato.JsLanza) {
            fail("la búsqueda vuelve a lanzar: " + e.message)
        }
        // v421 · «Convenio» es todo lo que no es ruta (CLAUDE.md §10): salen los de tipo vacío o sin tipo.
        val convenios = idsDe(CarteraContrato.armar(crudos(), ahora, CarteraContrato.Filtros(tipo = "convenio")))
        for (k in listOf("-J23", "-J24")) assertTrue("«Convenio» deja fuera a $k", k in convenios)
        assertTrue(CarteraContrato.Filtros().vacios())
        assertFalse(CarteraContrato.Filtros(zona = "Centro").vacios())
    }

    /** v428 · La cartera fija de la búsqueda: un cliente por trampa de la regla por palabras. */
    private fun crudosBusqueda(): List<Pair<String, Map<String, Any?>>> = listOf<Pair<String, Map<String, Any?>>>(
        "-B01" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "PEREZ HERNANDEZ JUAN",
            "numCliente" to "01-01-09305-1774743",
            "telefono" to "834 160 0611"
        ),
        "-B02" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "zona" to "Obrera",
            "nombre" to "NU\u00D1EZ RAMOS ANA",
            "numCliente" to "01-01-09305-1000002",
            "telefono" to "(834) 312-4455"
        ),
        "-B03" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 10L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-05-07",
            "diaPago" to "Lunes",
            "zona" to "Obrera",
            "nombre" to "N\u00FA\u00F1ez P\u00E9rez Luis",
            "telefono" to 8341600611L
        ),
        "-B04" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "JOS\u00C9 GARC\u00CDA L\u00D3PEZ",
            "numCliente" to "01-01-08624-0077643",
            "telefono" to "+52 834 999 0000"
        ),
        "-B05" to mapOf<String, Any?>(
            "tipo" to "ruta",
            "nombre" to "LOPEZ EDUARDO",
            "zona" to "Centro",
            "diaPago" to "Martes",
            "telefono" to "8343124455"
        ),
        "-B06" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "nombre" to "Eduardo Ruiz",
            "numCliente" to "01-01-09305-1000006"
        ),
        "-B07" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "zona" to "Obrera",
            "nombre" to "JOSE\u0301 PE\u0301REZ",
            "telefono" to "sin tel"
        ),
        "-B08" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "numCliente" to 1774743L,
            "telefono" to "834-160-0611"
        ),
        "-B09" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "zona" to "\u00D1and\u00FA",
            "nombre" to 12345L
        ),
        "-B10" to mapOf<String, Any?>(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 20L,
            "cuotaSemanal" to 304L,
            "fechaInicio" to "2026-07-16",
            "diaPago" to "Lunes",
            "zona" to "\u00D1and\u00FA",
            "nombre" to "\u00D1AND\u00DA RAMOS JOSEFINA",
            "telefono" to ""
        )
    )

    /** actualizarCartera con la búsqueda «perez», con la regla por palabras (v428). */
    private fun perezPorPalabras(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 1,
            "porCobrar" to null,
            "total" to 10,
            "activos" to 8,
            "liquidados" to 0,
            "rutas" to 1
        ),
        "gruposUrgencia" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-B01",
                        "nombre" to "PEREZ HERNANDEZ JUAN",
                        "domicilio" to "",
                        "telefono" to "834 160 0611",
                        "numCliente" to "01-01-09305-1774743",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Obrera",
                "zonaTitulo" to "Obrera",
                "hasVencidos" to true,
                "total" to 2,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-B03",
                        "nombre" to "N\u00FA\u00F1ez P\u00E9rez Luis",
                        "domicilio" to "",
                        "telefono" to 8341600611L,
                        "numCliente" to "",
                        "zona" to "Obrera",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-B07",
                        "nombre" to "JOSE\u0301 PE\u0301REZ",
                        "domicilio" to "",
                        "telefono" to "sin tel",
                        "numCliente" to "",
                        "zona" to "Obrera",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 1,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 0,
                "mapaPie" to "1 cliente",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-B01",
                        "nombre" to "PEREZ HERNANDEZ JUAN",
                        "domicilio" to "",
                        "telefono" to "834 160 0611",
                        "numCliente" to "01-01-09305-1774743",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Obrera",
                "zonaTitulo" to "Obrera",
                "hasVencidos" to true,
                "total" to 2,
                "pct" to 50,
                "nivel" to "bad",
                "mapaX" to 0.376688,
                "mapaY" to 0.7637599999999999,
                "pendientes" to 1,
                "mapaPie" to "1 vencido",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-B03",
                        "nombre" to "N\u00FA\u00F1ez P\u00E9rez Luis",
                        "domicilio" to "",
                        "telefono" to 8341600611L,
                        "numCliente" to "",
                        "zona" to "Obrera",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "vencido",
                        "deudaTotal" to 6080,
                        "pagosRealizados" to 10,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    ),
                    mapOf<String, Any?>(
                        "clienteId" to "-B07",
                        "nombre" to "JOSE\u0301 PE\u0301REZ",
                        "domicilio" to "",
                        "telefono" to "sin tel",
                        "numCliente" to "",
                        "zona" to "Obrera",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00D1and\u00FA",
                "zonaTitulo" to "\u00D1and\u00FA",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.3089,
                "mapaY" to 0.178532,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "Centro",
            "Obrera",
            "\u00D1and\u00FA"
        )
    )

    /** actualizarCartera con la búsqueda «perez», con la regla de la v427. */
    private fun perezV427(): Map<String, Any?> = mapOf<String, Any?>(
        "kpis" to mapOf<String, Any?>(
            "vencidos" to 1,
            "porCobrar" to null,
            "total" to 10,
            "activos" to 8,
            "liquidados" to 0,
            "rutas" to 1
        ),
        "gruposUrgencia" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 1,
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-B01",
                        "nombre" to "PEREZ HERNANDEZ JUAN",
                        "domicilio" to "",
                        "telefono" to "834 160 0611",
                        "numCliente" to "01-01-09305-1774743",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            )
        ),
        "gruposZona" to listOf<Any?>(
            mapOf<String, Any?>(
                "zonaKey" to "Centro",
                "zonaTitulo" to "Centro",
                "hasVencidos" to false,
                "total" to 1,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.821216,
                "mapaY" to 0.09814400000000001,
                "pendientes" to 0,
                "mapaPie" to "1 cliente",
                "clientes" to listOf<Any?>(
                    mapOf<String, Any?>(
                        "clienteId" to "-B01",
                        "nombre" to "PEREZ HERNANDEZ JUAN",
                        "domicilio" to "",
                        "telefono" to "834 160 0611",
                        "numCliente" to "01-01-09305-1774743",
                        "zona" to "Centro",
                        "tipo" to "convenio",
                        "diaPago" to "Lunes",
                        "estado" to "activo",
                        "deudaTotal" to 3040,
                        "pagosRealizados" to 20,
                        "numeroPagos" to 30,
                        "esNoContactable" to false,
                        "esEcoZona" to false,
                        "sinGps" to true,
                        "fotoMiniDataUrl" to ""
                    )
                )
            ),
            mapOf<String, Any?>(
                "zonaKey" to "Obrera",
                "zonaTitulo" to "Obrera",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.376688,
                "mapaY" to 0.7637599999999999,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            ),
            mapOf<String, Any?>(
                "zonaKey" to "\u00D1and\u00FA",
                "zonaTitulo" to "\u00D1and\u00FA",
                "hasVencidos" to false,
                "total" to 0,
                "pct" to 0,
                "nivel" to "ok",
                "mapaX" to 0.3089,
                "mapaY" to 0.178532,
                "pendientes" to 0,
                "mapaPie" to "0 clientes",
                "clientes" to emptyList<Any?>()
            )
        ),
        "zonasDisponibles" to listOf<Any?>(
            "Centro",
            "Obrera",
            "\u00D1and\u00FA"
        )
    )

    /** Los clienteId de una Cartera armada, en el orden de sus grupos por urgencia. */
    private fun idsEnOrden(contrato: Map<String, Any?>): List<Any?> =
        (contrato["gruposUrgencia"] as List<*>).flatMap { g -> ((g as Map<*, *>)["clientes"] as List<*>).map { (it as Map<*, *>)["clienteId"] } }

    @Test
    fun laBusquedaPorPalabrasComoLaDeJs() {
        // v428 · cada búsqueda con las DOS reglas: porPalabras = true (la de la v428) y = false
        // (la de la v421 a la v427), contra el JS de producción con su interruptor en true y en false.
        assertEquals("\u00AB\u00BB por palabras", listOf<Any?>("-B01", "-B04", "-B06", "-B08", "-B05", "-B09", "-B10", "-B03", "-B02", "-B07"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = ""), porPalabras = true)))
        assertEquals("\u00AB\u00BB como la v427", listOf<Any?>("-B01", "-B04", "-B06", "-B08", "-B05", "-B09", "-B10", "-B03", "-B02", "-B07"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = ""), porPalabras = false)))
        assertEquals("\u00AB  \u00BB por palabras", listOf<Any?>("-B01", "-B04", "-B06", "-B08", "-B05", "-B09", "-B10", "-B03", "-B02", "-B07"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "  "), porPalabras = true)))
        assertEquals("\u00AB  \u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "  "), porPalabras = false)))
        assertEquals("\u00ABjuan perez\u00BB por palabras", listOf<Any?>("-B01"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "juan perez"), porPalabras = true)))
        assertEquals("\u00ABjuan perez\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "juan perez"), porPalabras = false)))
        assertEquals("\u00ABperez juan\u00BB por palabras", listOf<Any?>("-B01"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "perez juan"), porPalabras = true)))
        assertEquals("\u00ABperez juan\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "perez juan"), porPalabras = false)))
        assertEquals("\u00ABPEREZ\u00BB por palabras", listOf<Any?>("-B01", "-B03", "-B07"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "PEREZ"), porPalabras = true)))
        assertEquals("\u00ABPEREZ\u00BB como la v427", listOf<Any?>("-B01"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "PEREZ"), porPalabras = false)))
        assertEquals("\u00ABP\u00E9rez\u00BB por palabras", listOf<Any?>("-B01", "-B03", "-B07"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "P\u00E9rez"), porPalabras = true)))
        assertEquals("\u00ABP\u00E9rez\u00BB como la v427", listOf<Any?>("-B03"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "P\u00E9rez"), porPalabras = false)))
        assertEquals("\u00ABpe\u0301rez\u00BB por palabras", listOf<Any?>("-B01", "-B03", "-B07"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "pe\u0301rez"), porPalabras = true)))
        assertEquals("\u00ABpe\u0301rez\u00BB como la v427", listOf<Any?>("-B07"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "pe\u0301rez"), porPalabras = false)))
        assertEquals("\u00ABnunez\u00BB por palabras", listOf<Any?>("-B03", "-B02"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "nunez"), porPalabras = true)))
        assertEquals("\u00ABnunez\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "nunez"), porPalabras = false)))
        assertEquals("\u00ABN\u00FA\u00F1ez\u00BB por palabras", listOf<Any?>("-B03", "-B02"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "N\u00FA\u00F1ez"), porPalabras = true)))
        assertEquals("\u00ABN\u00FA\u00F1ez\u00BB como la v427", listOf<Any?>("-B03"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "N\u00FA\u00F1ez"), porPalabras = false)))
        assertEquals("\u00ABNU\u00D1EZ\u00BB por palabras", listOf<Any?>("-B03", "-B02"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "NU\u00D1EZ"), porPalabras = true)))
        assertEquals("\u00ABNU\u00D1EZ\u00BB como la v427", listOf<Any?>("-B02"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "NU\u00D1EZ"), porPalabras = false)))
        assertEquals("\u00ABjose\u00BB por palabras", listOf<Any?>("-B04", "-B10", "-B07"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "jose"), porPalabras = true)))
        assertEquals("\u00ABjose\u00BB como la v427", listOf<Any?>("-B10", "-B07"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "jose"), porPalabras = false)))
        assertEquals("\u00ABJOS\u00C9\u00BB por palabras", listOf<Any?>("-B04", "-B10", "-B07"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "JOS\u00C9"), porPalabras = true)))
        assertEquals("\u00ABJOS\u00C9\u00BB como la v427", listOf<Any?>("-B04"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "JOS\u00C9"), porPalabras = false)))
        assertEquals("\u00ABeduardo\u00BB por palabras", listOf<Any?>("-B06", "-B05"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "eduardo"), porPalabras = true)))
        assertEquals("\u00ABeduardo\u00BB como la v427", listOf<Any?>("-B06", "-B05"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "eduardo"), porPalabras = false)))
        assertEquals("\u00ABedu\u00BB por palabras", listOf<Any?>("-B06", "-B05"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "edu"), porPalabras = true)))
        assertEquals("\u00ABedu\u00BB como la v427", listOf<Any?>("-B06", "-B05"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "edu"), porPalabras = false)))
        assertEquals("\u00ABeduardo lopez\u00BB por palabras", listOf<Any?>("-B05"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "eduardo lopez"), porPalabras = true)))
        assertEquals("\u00ABeduardo lopez\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "eduardo lopez"), porPalabras = false)))
        assertEquals("\u00AB834160\u00BB por palabras", listOf<Any?>("-B01", "-B08", "-B03"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "834160"), porPalabras = true)))
        assertEquals("\u00AB834160\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "834160"), porPalabras = false)))
        assertEquals("\u00AB160-06\u00BB por palabras", listOf<Any?>("-B01", "-B08", "-B03"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "160-06"), porPalabras = true)))
        assertEquals("\u00AB160-06\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "160-06"), porPalabras = false)))
        assertEquals("\u00AB(834) 160\u00BB por palabras", listOf<Any?>("-B01", "-B08", "-B03"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "(834) 160"), porPalabras = true)))
        assertEquals("\u00AB(834) 160\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "(834) 160"), porPalabras = false)))
        assertEquals("\u00AB+52 834\u00BB por palabras", listOf<Any?>("-B04"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "+52 834"), porPalabras = true)))
        assertEquals("\u00AB+52 834\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "+52 834"), porPalabras = false)))
        assertEquals("\u00AB1600611\u00BB por palabras", listOf<Any?>("-B01", "-B08", "-B03"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "1600611"), porPalabras = true)))
        assertEquals("\u00AB1600611\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "1600611"), porPalabras = false)))
        assertEquals("\u00AB01-01-09305\u00BB por palabras", listOf<Any?>("-B01", "-B06", "-B02"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "01-01-09305"), porPalabras = true)))
        assertEquals("\u00AB01-01-09305\u00BB como la v427", listOf<Any?>("-B01", "-B06", "-B02"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "01-01-09305"), porPalabras = false)))
        assertEquals("\u00AB01-01\u00BB por palabras", listOf<Any?>("-B01", "-B04", "-B06", "-B02"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "01-01"), porPalabras = true)))
        assertEquals("\u00AB01-01\u00BB como la v427", listOf<Any?>("-B01", "-B04", "-B06", "-B02"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "01-01"), porPalabras = false)))
        assertEquals("\u00ABgarcia \u00BB por palabras", listOf<Any?>("-B04"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "garcia "), porPalabras = true)))
        assertEquals("\u00ABgarcia \u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "garcia "), porPalabras = false)))
        assertEquals("\u00ABgarcia\u00BB por palabras", listOf<Any?>("-B04"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "garcia"), porPalabras = true)))
        assertEquals("\u00ABgarcia\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "garcia"), porPalabras = false)))
        assertEquals("\u00ABgarcia jose\u00BB por palabras", listOf<Any?>("-B04"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "garcia jose"), porPalabras = true)))
        assertEquals("\u00ABgarcia jose\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "garcia jose"), porPalabras = false)))
        assertEquals("\u00ABzzz\u00BB por palabras", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "zzz"), porPalabras = true)))
        assertEquals("\u00ABzzz\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "zzz"), porPalabras = false)))
        assertEquals("\u00AB1774743\u00BB por palabras", listOf<Any?>("-B01", "-B08"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "1774743"), porPalabras = true)))
        assertEquals("\u00AB1774743\u00BB como la v427", listOf<Any?>("-B01", "-B08"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "1774743"), porPalabras = false)))
        assertEquals("\u00AB123\u00BB por palabras", listOf<Any?>("-B09"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "123"), porPalabras = true)))
        assertEquals("\u00AB123\u00BB como la v427", listOf<Any?>("-B09"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "123"), porPalabras = false)))
        assertEquals("\u00AB\u00F1andu\u00BB por palabras", listOf<Any?>("-B10"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "\u00F1andu"), porPalabras = true)))
        assertEquals("\u00AB\u00F1andu\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "\u00F1andu"), porPalabras = false)))
        assertEquals("\u00AB-\u00BB por palabras", listOf<Any?>("-B01", "-B04", "-B06", "-B02"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "-"), porPalabras = true)))
        assertEquals("\u00AB-\u00BB como la v427", listOf<Any?>("-B01", "-B04", "-B06", "-B02"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "-"), porPalabras = false)))
        assertEquals("\u00AB.\u00BB por palabras", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "."), porPalabras = true)))
        assertEquals("\u00AB.\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "."), porPalabras = false)))
        assertEquals("\u00ABana 4455\u00BB por palabras", listOf<Any?>("-B02"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "ana 4455"), porPalabras = true)))
        assertEquals("\u00ABana 4455\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "ana 4455"), porPalabras = false)))
        assertEquals("\u00ABluis\u00A0nunez\u00BB por palabras", listOf<Any?>("-B03"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "luis\u00A0nunez"), porPalabras = true)))
        assertEquals("\u00ABluis\u00A0nunez\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "luis\u00A0nunez"), porPalabras = false)))
        assertEquals("\u00AB+52 834 160 0611\u00BB por palabras", listOf<Any?>("-B01", "-B08", "-B03"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "+52 834 160 0611"), porPalabras = true)))
        assertEquals("\u00AB+52 834 160 0611\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "+52 834 160 0611"), porPalabras = false)))
        assertEquals("\u00AB+52 1 834 160 0611\u00BB por palabras", listOf<Any?>("-B01", "-B08", "-B03"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "+52 1 834 160 0611"), porPalabras = true)))
        assertEquals("\u00AB+52 1 834 160 0611\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "+52 1 834 160 0611"), porPalabras = false)))
        assertEquals("\u00AB+528341600611\u00BB por palabras", listOf<Any?>("-B01", "-B08", "-B03"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "+528341600611"), porPalabras = true)))
        assertEquals("\u00AB+528341600611\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "+528341600611"), porPalabras = false)))
        assertEquals("\u00AB\u202A+52 834 160 0611\u202C\u00BB por palabras", listOf<Any?>("-B01", "-B08", "-B03"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "\u202A+52 834 160 0611\u202C"), porPalabras = true)))
        assertEquals("\u00AB\u202A+52 834 160 0611\u202C\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "\u202A+52 834 160 0611\u202C"), porPalabras = false)))
        assertEquals("\u00AB\u2066+52 834 312 4455\u2069\u00BB por palabras", listOf<Any?>("-B05", "-B02"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "\u2066+52 834 312 4455\u2069"), porPalabras = true)))
        assertEquals("\u00AB\u2066+52 834 312 4455\u2069\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "\u2066+52 834 312 4455\u2069"), porPalabras = false)))
        assertEquals("\u00AB834 160 0611\u00BB por palabras", listOf<Any?>("-B01", "-B08", "-B03"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "834 160 0611"), porPalabras = true)))
        assertEquals("\u00AB834 160 0611\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "834 160 0611"), porPalabras = false)))
        assertEquals("\u00AB+52 834 999 0000\u00BB por palabras", listOf<Any?>("-B04"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "+52 834 999 0000"), porPalabras = true)))
        assertEquals("\u00AB+52 834 999 0000\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "+52 834 999 0000"), porPalabras = false)))
        assertEquals("\u00AB01-01-09305-1774743\u00BB por palabras", listOf<Any?>("-B01"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "01-01-09305-1774743"), porPalabras = true)))
        assertEquals("\u00AB01-01-09305-1774743\u00BB como la v427", listOf<Any?>("-B01"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "01-01-09305-1774743"), porPalabras = false)))
        assertEquals("\u00AB+52 834 000 0000\u00BB por palabras", listOf<Any?>("-B04"), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "+52 834 000 0000"), porPalabras = true)))
        assertEquals("\u00AB+52 834 000 0000\u00BB como la v427", emptyList<Any?>(), idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "+52 834 000 0000"), porPalabras = false)))
        // Y el árbol completo de una búsqueda, con las dos reglas.
        assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(perezPorPalabras()), CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "perez"), porPalabras = true)))
        assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(perezV427()), CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "perez"), porPalabras = false)))
        // Sin decir la regla, armar() va con el interruptor.
        assertEquals(idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "nunez"), porPalabras = CarteraContrato.BUSQUEDA_POR_PALABRAS)),
            idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "nunez"))))
    }

    @Test
    fun normalBusquedaComoLaDeJs() {
        // v428 · normalBusqueda (el Normalizer de Java) contra _normalBusquedaCartera (el normalize de V8).
        assertEquals("nunez", CarteraContrato.normalBusqueda("N\u00FA\u00F1ez"))
        assertEquals("nunez", CarteraContrato.normalBusqueda("NU\u00D1EZ"))
        assertEquals("nunez", CarteraContrato.normalBusqueda("Nun\u0303ez"))
        assertEquals("jose", CarteraContrato.normalBusqueda("JOS\u00C9"))
        assertEquals("jose", CarteraContrato.normalBusqueda("JOSE\u0301"))
        assertEquals("nandu", CarteraContrato.normalBusqueda("\u00D1and\u00FA"))
        assertEquals("el unico", CarteraContrato.normalBusqueda("\u00C9l \u00DAnico"))
        assertEquals("perez hernandez", CarteraContrato.normalBusqueda("P\u00E9rez Hern\u00E1ndez"))
        assertEquals("u u c c a \u00F8", CarteraContrato.normalBusqueda("\u00FC \u00DC \u00E7 \u00C7 \u00E5 \u00D8"))
        assertEquals("i", CarteraContrato.normalBusqueda("\u0130"))
        assertEquals("834 160 0611", CarteraContrato.normalBusqueda("834 160 0611"))
        assertEquals("o'connor", CarteraContrato.normalBusqueda("o'connor"))
        assertEquals("", CarteraContrato.normalBusqueda(""))
        assertEquals("\uD83C\uDFE0 casa", CarteraContrato.normalBusqueda("\uD83C\uDFE0 Casa"))
        assertEquals("garcia\u00A0lopez", CarteraContrato.normalBusqueda("garc\u00EDa\u00A0l\u00F3pez"))
        assertEquals("+52 834 160 0611", CarteraContrato.normalBusqueda("\u202A+52 834 160 0611\u202C"))
        assertEquals("834 lopez", CarteraContrato.normalBusqueda("\u2066834\u2069 \u200EL\u00F3pez\u200F"))
        assertEquals("8341600611", CarteraContrato.telefonoDeBusqueda("+52 834 160 0611"))
        assertEquals("8341600611", CarteraContrato.telefonoDeBusqueda("+52 1 834 160 0611"))
        assertEquals("8341600611", CarteraContrato.telefonoDeBusqueda("+528341600611"))
        assertEquals("8341600611", CarteraContrato.telefonoDeBusqueda("834 160 0611"))
        assertEquals(null, CarteraContrato.telefonoDeBusqueda("834-160-06"))
        assertEquals("8341600611", CarteraContrato.telefonoDeBusqueda("(834) 160 0611"))
        assertEquals("3051774743", CarteraContrato.telefonoDeBusqueda("01-01-09305-1774743"))
        assertEquals(null, CarteraContrato.telefonoDeBusqueda("+52 834"))
        assertEquals(null, CarteraContrato.telefonoDeBusqueda("juan 8341600611"))
        assertEquals("8341600611", CarteraContrato.telefonoDeBusqueda("834\u00A0160\u00A00611"))
        assertEquals("8341600611", CarteraContrato.telefonoDeBusqueda("834.160.0611"))
        assertEquals(null, CarteraContrato.telefonoDeBusqueda(""))
        assertEquals(null, CarteraContrato.telefonoDeBusqueda("  "))
        assertEquals(null, CarteraContrato.telefonoDeBusqueda("8341600611x"))
    }

    @Test
    fun losCambiosComoElOyenteDeJs() {
        // Cada paso: lo que manda la pantalla y los filtros que dejó en JS su oyente REAL.
        var f = CarteraContrato.Filtros()
        f = CarteraContrato.conCambio(f, "vencido", "", "", null)
        assertEquals(CarteraContrato.Filtros("vencido", "", "", ""), f)
        f = CarteraContrato.conCambio(f, null, null, null, "Ana ")
        assertEquals(CarteraContrato.Filtros("vencido", "", "", "Ana "), f)
        f = CarteraContrato.conCambio(f, "", "ruta", "", null)
        assertEquals(CarteraContrato.Filtros("", "ruta", "", "Ana "), f)
        f = CarteraContrato.conCambio(f, null, null, null, 5)
        assertEquals(CarteraContrato.Filtros("", "ruta", "", "Ana "), f)
        f = CarteraContrato.conCambio(f, "activo", null, null, null)
        assertEquals(CarteraContrato.Filtros("activo", "ruta", "", "Ana "), f)
        f = CarteraContrato.conCambio(f, null, null, null, null)
        assertEquals(CarteraContrato.Filtros("activo", "ruta", "", "Ana "), f)
        f = CarteraContrato.conCambio(f, null, null, null, "")
        assertEquals(CarteraContrato.Filtros("activo", "ruta", "", ""), f)
    }

    private fun compuerta(esperado: String?, activo: Boolean, identicas: Int, difieren: Int, errores: Int, comparable: Boolean, identico: Boolean, filtro: Boolean) =
        assertEquals(esperado, CarteraContrato.motivoCompuertaCerrada(activo, identicas, difieren, errores, comparable, identico, filtro))

    @Test
    fun laCompuertaDeCarteraDirecto() {
        // Las 128 combinaciones; solo una abre.
        compuerta("espejo apagado", false, 0, 0, 0, false, false, false)
        compuerta("espejo apagado", false, 0, 0, 0, false, false, true)
        compuerta("espejo apagado", false, 0, 0, 0, false, true, false)
        compuerta("espejo apagado", false, 0, 0, 0, false, true, true)
        compuerta("espejo apagado", false, 0, 0, 0, true, false, false)
        compuerta("espejo apagado", false, 0, 0, 0, true, false, true)
        compuerta("espejo apagado", false, 0, 0, 0, true, true, false)
        compuerta("espejo apagado", false, 0, 0, 0, true, true, true)
        compuerta("espejo apagado", false, 0, 0, 1, false, false, false)
        compuerta("espejo apagado", false, 0, 0, 1, false, false, true)
        compuerta("espejo apagado", false, 0, 0, 1, false, true, false)
        compuerta("espejo apagado", false, 0, 0, 1, false, true, true)
        compuerta("espejo apagado", false, 0, 0, 1, true, false, false)
        compuerta("espejo apagado", false, 0, 0, 1, true, false, true)
        compuerta("espejo apagado", false, 0, 0, 1, true, true, false)
        compuerta("espejo apagado", false, 0, 0, 1, true, true, true)
        compuerta("espejo apagado", false, 0, 1, 0, false, false, false)
        compuerta("espejo apagado", false, 0, 1, 0, false, false, true)
        compuerta("espejo apagado", false, 0, 1, 0, false, true, false)
        compuerta("espejo apagado", false, 0, 1, 0, false, true, true)
        compuerta("espejo apagado", false, 0, 1, 0, true, false, false)
        compuerta("espejo apagado", false, 0, 1, 0, true, false, true)
        compuerta("espejo apagado", false, 0, 1, 0, true, true, false)
        compuerta("espejo apagado", false, 0, 1, 0, true, true, true)
        compuerta("espejo apagado", false, 0, 1, 1, false, false, false)
        compuerta("espejo apagado", false, 0, 1, 1, false, false, true)
        compuerta("espejo apagado", false, 0, 1, 1, false, true, false)
        compuerta("espejo apagado", false, 0, 1, 1, false, true, true)
        compuerta("espejo apagado", false, 0, 1, 1, true, false, false)
        compuerta("espejo apagado", false, 0, 1, 1, true, false, true)
        compuerta("espejo apagado", false, 0, 1, 1, true, true, false)
        compuerta("espejo apagado", false, 0, 1, 1, true, true, true)
        compuerta("espejo apagado", false, 3, 0, 0, false, false, false)
        compuerta("espejo apagado", false, 3, 0, 0, false, false, true)
        compuerta("espejo apagado", false, 3, 0, 0, false, true, false)
        compuerta("espejo apagado", false, 3, 0, 0, false, true, true)
        compuerta("espejo apagado", false, 3, 0, 0, true, false, false)
        compuerta("espejo apagado", false, 3, 0, 0, true, false, true)
        compuerta("espejo apagado", false, 3, 0, 0, true, true, false)
        compuerta("espejo apagado", false, 3, 0, 0, true, true, true)
        compuerta("espejo apagado", false, 3, 0, 1, false, false, false)
        compuerta("espejo apagado", false, 3, 0, 1, false, false, true)
        compuerta("espejo apagado", false, 3, 0, 1, false, true, false)
        compuerta("espejo apagado", false, 3, 0, 1, false, true, true)
        compuerta("espejo apagado", false, 3, 0, 1, true, false, false)
        compuerta("espejo apagado", false, 3, 0, 1, true, false, true)
        compuerta("espejo apagado", false, 3, 0, 1, true, true, false)
        compuerta("espejo apagado", false, 3, 0, 1, true, true, true)
        compuerta("espejo apagado", false, 3, 1, 0, false, false, false)
        compuerta("espejo apagado", false, 3, 1, 0, false, false, true)
        compuerta("espejo apagado", false, 3, 1, 0, false, true, false)
        compuerta("espejo apagado", false, 3, 1, 0, false, true, true)
        compuerta("espejo apagado", false, 3, 1, 0, true, false, false)
        compuerta("espejo apagado", false, 3, 1, 0, true, false, true)
        compuerta("espejo apagado", false, 3, 1, 0, true, true, false)
        compuerta("espejo apagado", false, 3, 1, 0, true, true, true)
        compuerta("espejo apagado", false, 3, 1, 1, false, false, false)
        compuerta("espejo apagado", false, 3, 1, 1, false, false, true)
        compuerta("espejo apagado", false, 3, 1, 1, false, true, false)
        compuerta("espejo apagado", false, 3, 1, 1, false, true, true)
        compuerta("espejo apagado", false, 3, 1, 1, true, false, false)
        compuerta("espejo apagado", false, 3, 1, 1, true, false, true)
        compuerta("espejo apagado", false, 3, 1, 1, true, true, false)
        compuerta("espejo apagado", false, 3, 1, 1, true, true, true)
        compuerta("el espejo a\u00FAn no confirma ninguna comparaci\u00F3n en esta sesi\u00F3n", true, 0, 0, 0, false, false, false)
        compuerta("el espejo a\u00FAn no confirma ninguna comparaci\u00F3n en esta sesi\u00F3n", true, 0, 0, 0, false, false, true)
        compuerta("el espejo a\u00FAn no confirma ninguna comparaci\u00F3n en esta sesi\u00F3n", true, 0, 0, 0, false, true, false)
        compuerta("el espejo a\u00FAn no confirma ninguna comparaci\u00F3n en esta sesi\u00F3n", true, 0, 0, 0, false, true, true)
        compuerta("el espejo a\u00FAn no confirma ninguna comparaci\u00F3n en esta sesi\u00F3n", true, 0, 0, 0, true, false, false)
        compuerta("el espejo a\u00FAn no confirma ninguna comparaci\u00F3n en esta sesi\u00F3n", true, 0, 0, 0, true, false, true)
        compuerta("el espejo a\u00FAn no confirma ninguna comparaci\u00F3n en esta sesi\u00F3n", true, 0, 0, 0, true, true, false)
        compuerta("el espejo a\u00FAn no confirma ninguna comparaci\u00F3n en esta sesi\u00F3n", true, 0, 0, 0, true, true, true)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 0, 0, 1, false, false, false)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 0, 0, 1, false, false, true)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 0, 0, 1, false, true, false)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 0, 0, 1, false, true, true)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 0, 0, 1, true, false, false)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 0, 0, 1, true, false, true)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 0, 0, 1, true, true, false)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 0, 0, 1, true, true, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 0, false, false, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 0, false, false, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 0, false, true, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 0, false, true, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 0, true, false, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 0, true, false, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 0, true, true, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 0, true, true, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 1, false, false, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 1, false, false, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 1, false, true, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 1, false, true, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 1, true, false, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 1, true, false, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 1, true, true, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 0, 1, 1, true, true, true)
        compuerta("la \u00FAltima Cartera de JS ten\u00EDa un filtro o b\u00FAsqueda que dejaba clientes fuera", true, 3, 0, 0, false, false, false)
        compuerta("la \u00FAltima Cartera de JS ten\u00EDa un filtro o b\u00FAsqueda que dejaba clientes fuera", true, 3, 0, 0, false, false, true)
        compuerta("la \u00FAltima Cartera de JS ten\u00EDa un filtro o b\u00FAsqueda que dejaba clientes fuera", true, 3, 0, 0, false, true, false)
        compuerta("la \u00FAltima Cartera de JS ten\u00EDa un filtro o b\u00FAsqueda que dejaba clientes fuera", true, 3, 0, 0, false, true, true)
        compuerta("la \u00FAltima comparaci\u00F3n est\u00E1 por confirmarse", true, 3, 0, 0, true, false, false)
        compuerta("hay un filtro o una b\u00FAsqueda puestos en Cartera", true, 3, 0, 0, true, false, true)
        compuerta(null, true, 3, 0, 0, true, true, false)
        compuerta("hay un filtro o una b\u00FAsqueda puestos en Cartera", true, 3, 0, 0, true, true, true)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 3, 0, 1, false, false, false)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 3, 0, 1, false, false, true)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 3, 0, 1, false, true, false)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 3, 0, 1, false, true, true)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 3, 0, 1, true, false, false)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 3, 0, 1, true, false, true)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 3, 0, 1, true, true, false)
        compuerta("el espejo tuvo un error en esta sesi\u00F3n", true, 3, 0, 1, true, true, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 0, false, false, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 0, false, false, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 0, false, true, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 0, false, true, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 0, true, false, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 0, true, false, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 0, true, true, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 0, true, true, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 1, false, false, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 1, false, false, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 1, false, true, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 1, false, true, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 1, true, false, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 1, true, false, true)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 1, true, true, false)
        compuerta("el espejo encontr\u00F3 una diferencia en esta sesi\u00F3n", true, 3, 1, 1, true, true, true)
    }

    private fun hypot(a: Double, b: Double, v8: Double) = assertEquals("hypot($a, $b)", v8, CarteraContrato.hypotV8(a, b), 0.0)

    @Test
    fun hypotComoElDeV8() {
        hypot(3.0, 4.0, 5.0)
        hypot(0.001, -0.001, 0.0014142135623730952)
        hypot(0.123456789, 0.987654321, 0.99534046262581)
        hypot(0.3, 0.1, 0.31622776601683794)
        hypot(1e-9, 2e-9, 2.2360679774997897e-9)
        hypot(0.07, -0.0501, 0.08608141495119606)
        hypot(0.2, 0.2, 0.28284271247461906)
        hypot(0.0, 0.0, 0.0)
    }

    private fun punto(n: String, hash: Long, x: Double, y: Double) {
        assertEquals("hash de «$n»", hash, CarteraContrato.mapaHash(n))
        val p = CarteraContrato.mapaPuntoDe(n)
        assertEquals("x de «$n»", x, p.x, 0.0)
        assertEquals("y de «$n»", y, p.y, 0.0)
    }

    @Test
    fun elMapaComoElDeJs() {
        punto("Centro", 818868824L, 0.821216, 0.09814400000000001)
        punto("\u00C1lamos", 3599537300L, 0.6931999999999999, 0.7899679999999999)
        punto("Obrera", 3771003532L, 0.376688, 0.7637599999999999)
        punto("\u00D1and\u00FA", 4089202725L, 0.3089, 0.178532)
        punto("__sin_zona__", 3335605512L, 0.5430079999999999, 0.86288)
        punto("10", 468396612L, 0.635408, 0.863888)
        punto("", 2166136261L, 0.6059239999999999, 0.18390800000000002)
        punto("Ampliaci\u00F3n Unidad Nacional", 3910436844L, 0.6548959999999999, 0.430448)
        punto("\uD83C\uDFE0 Casa", 480592515L, 0.29126, 0.125948)
        // _mapaSepararPuntos: 200 vueltas de empujones, bit por bit.
        val nombres = listOf("Centro", "centro", "Obrera", "Nogal", "\u00D1and\u00FA", "\u00C9lite", "eje", "10", "2", "5", "__sin_zona__", "Lomas Norte", "\u00C1lamos")
        val p = CarteraContrato.separarPuntos(nombres.map { CarteraContrato.mapaPuntoDe(it) })
        assertEquals("Centro", p[0].n)
        assertEquals(0.821216, p[0].x, 0.0)
        assertEquals(0.09814400000000001, p[0].y, 0.0)
        assertEquals("centro", p[1].n)
        assertEquals(0.5000594415261768, p[1].x, 0.0)
        assertEquals(0.41043380941312324, p[1].y, 0.0)
        assertEquals("Obrera", p[2].n)
        assertEquals(0.3110718509256568, p[2].x, 0.0)
        assertEquals(0.7743371059659898, p[2].y, 0.0)
        assertEquals("Nogal", p[3].n)
        assertEquals(0.683155231321717, p[3].x, 0.0)
        assertEquals(0.6247695172427274, p[3].y, 0.0)
        assertEquals("\u00D1and\u00FA", p[4].n)
        assertEquals(0.2179696806423791, p[4].x, 0.0)
        assertEquals(0.11264633631435556, p[4].y, 0.0)
        assertEquals("\u00C9lite", p[5].n)
        assertEquals(0.46682290846541274, p[5].x, 0.0)
        assertEquals(0.6241984764423139, p[5].y, 0.0)
        assertEquals("eje", p[6].n)
        assertEquals(0.09549519441003691, p[6].x, 0.0)
        assertEquals(0.7924120932563434, p[6].y, 0.0)
        assertEquals("10", p[7].n)
        assertEquals(0.7024883714109756, p[7].x, 0.0)
        assertEquals(0.94, p[7].y, 0.0)
        assertEquals("2", p[8].n)
        assertEquals(0.716391764382481, p[8].x, 0.0)
        assertEquals(0.41100485021353683, p[8].y, 0.0)
        assertEquals("5", p[9].n)
        assertEquals(0.27080224741596814, p[9].x, 0.0)
        assertEquals(0.5293820364631369, p[9].y, 0.0)
        assertEquals("__sin_zona__", p[10].n)
        assertEquals(0.4910090988727444, p[10].x, 0.0)
        assertEquals(0.8944311807624938, p[10].y, 0.0)
        assertEquals("Lomas Norte", p[11].n)
        assertEquals(0.4089809359620909, p[11].x, 0.0)
        assertEquals(0.21420764952557722, p[11].y, 0.0)
        assertEquals("\u00C1lamos", p[12].n)
        assertEquals(0.8404092746643606, p[12].x, 0.0)
        assertEquals(0.7733331933294142, p[12].y, 0.0)
    }

    private fun numero(s: String, js: Double) = assertEquals("Number(«$s»)", js, CarteraContrato.numeroJs(s), 0.0)

    @Test
    fun numerosComoLosLeeJs() {
        numero("12", 12.0)
        numero(" 12 ", 12.0)
        numero("", 0.0)
        numero("  ", 0.0)
        numero("12.50", 12.5)
        numero("1e3", 1000.0)
        numero("0x1F", 31.0)
        numero("0b101", 5.0)
        numero("0o17", 15.0)
        numero("-0x10", Double.NaN)
        numero("12abc", Double.NaN)
        numero("1_000", Double.NaN)
        numero("Infinity", Double.POSITIVE_INFINITY)
        numero("-Infinity", Double.NEGATIVE_INFINITY)
        numero("infinity", Double.NaN)
        numero(".5", 0.5)
        numero("5.", 5.0)
        numero("+7", 7.0)
        numero("\u00A012\u3000", 12.0)
        numero("\uFEFF3", 3.0)
        numero("\u200B3", Double.NaN)
        numero("\u0663", Double.NaN)
        numero("abc", Double.NaN)
        numero("NaN", Double.NaN)
        assertEquals(12.0, CarteraContrato.numeroJs(listOf("12")), 0.0)
        assertEquals(0.0, CarteraContrato.numeroJs(emptyList<Any?>()), 0.0)
        assertEquals(Double.NaN, CarteraContrato.numeroJs(mapOf("a" to 1)), 0.0)
        assertEquals(Double.NaN, CarteraContrato.numeroJs(null), 0.0)
    }

    private fun compara(a: Any?, b: Any?, menor: Boolean, mayorOIgual: Boolean, mayor: Boolean) {
        assertEquals("$a < $b", menor, CarteraContrato.menorJs(a, b) == true)
        assertEquals("$a >= $b", mayorOIgual, CarteraContrato.mayorOIgualJs(a, b))
        assertEquals("$a > $b", mayor, CarteraContrato.mayorJs(a, b))
    }

    @Test
    fun comparacionesComoLasHaceJs() {
        // null es undefined: un campo que falta.
        compara("9", "9", false, true, false)
        compara("9", "30", false, true, true)
        compara("9", 9L, false, true, false)
        compara("9", 30L, true, false, false)
        compara("9", "", false, true, true)
        compara("9", 0L, false, true, true)
        compara("9", " 12 ", false, true, true)
        compara("9", 12L, true, false, false)
        compara("9", true, false, true, true)
        compara("9", "abc", true, false, false)
        compara("9", null, false, false, false)
        compara("9", "10", false, true, true)
        compara("9", "2", false, true, true)
        compara("30", "9", true, false, false)
        compara("30", "30", false, true, false)
        compara("30", 9L, false, true, true)
        compara("30", 30L, false, true, false)
        compara("30", "", false, true, true)
        compara("30", 0L, false, true, true)
        compara("30", " 12 ", false, true, true)
        compara("30", 12L, false, true, true)
        compara("30", true, false, true, true)
        compara("30", "abc", true, false, false)
        compara("30", null, false, false, false)
        compara("30", "10", false, true, true)
        compara("30", "2", false, true, true)
        compara(9L, "9", false, true, false)
        compara(9L, "30", true, false, false)
        compara(9L, 9L, false, true, false)
        compara(9L, 30L, true, false, false)
        compara(9L, "", false, true, true)
        compara(9L, 0L, false, true, true)
        compara(9L, " 12 ", true, false, false)
        compara(9L, 12L, true, false, false)
        compara(9L, true, false, true, true)
        compara(9L, "abc", false, false, false)
        compara(9L, null, false, false, false)
        compara(9L, "10", true, false, false)
        compara(9L, "2", false, true, true)
        compara(30L, "9", false, true, true)
        compara(30L, "30", false, true, false)
        compara(30L, 9L, false, true, true)
        compara(30L, 30L, false, true, false)
        compara(30L, "", false, true, true)
        compara(30L, 0L, false, true, true)
        compara(30L, " 12 ", false, true, true)
        compara(30L, 12L, false, true, true)
        compara(30L, true, false, true, true)
        compara(30L, "abc", false, false, false)
        compara(30L, null, false, false, false)
        compara(30L, "10", false, true, true)
        compara(30L, "2", false, true, true)
        compara("", "9", true, false, false)
        compara("", "30", true, false, false)
        compara("", 9L, true, false, false)
        compara("", 30L, true, false, false)
        compara("", "", false, true, false)
        compara("", 0L, false, true, false)
        compara("", " 12 ", true, false, false)
        compara("", 12L, true, false, false)
        compara("", true, true, false, false)
        compara("", "abc", true, false, false)
        compara("", null, false, false, false)
        compara("", "10", true, false, false)
        compara("", "2", true, false, false)
        compara(0L, "9", true, false, false)
        compara(0L, "30", true, false, false)
        compara(0L, 9L, true, false, false)
        compara(0L, 30L, true, false, false)
        compara(0L, "", false, true, false)
        compara(0L, 0L, false, true, false)
        compara(0L, " 12 ", true, false, false)
        compara(0L, 12L, true, false, false)
        compara(0L, true, true, false, false)
        compara(0L, "abc", false, false, false)
        compara(0L, null, false, false, false)
        compara(0L, "10", true, false, false)
        compara(0L, "2", true, false, false)
        compara(" 12 ", "9", true, false, false)
        compara(" 12 ", "30", true, false, false)
        compara(" 12 ", 9L, false, true, true)
        compara(" 12 ", 30L, true, false, false)
        compara(" 12 ", "", false, true, true)
        compara(" 12 ", 0L, false, true, true)
        compara(" 12 ", " 12 ", false, true, false)
        compara(" 12 ", 12L, false, true, false)
        compara(" 12 ", true, false, true, true)
        compara(" 12 ", "abc", true, false, false)
        compara(" 12 ", null, false, false, false)
        compara(" 12 ", "10", true, false, false)
        compara(" 12 ", "2", true, false, false)
        compara(12L, "9", false, true, true)
        compara(12L, "30", true, false, false)
        compara(12L, 9L, false, true, true)
        compara(12L, 30L, true, false, false)
        compara(12L, "", false, true, true)
        compara(12L, 0L, false, true, true)
        compara(12L, " 12 ", false, true, false)
        compara(12L, 12L, false, true, false)
        compara(12L, true, false, true, true)
        compara(12L, "abc", false, false, false)
        compara(12L, null, false, false, false)
        compara(12L, "10", false, true, true)
        compara(12L, "2", false, true, true)
        compara(true, "9", true, false, false)
        compara(true, "30", true, false, false)
        compara(true, 9L, true, false, false)
        compara(true, 30L, true, false, false)
        compara(true, "", false, true, true)
        compara(true, 0L, false, true, true)
        compara(true, " 12 ", true, false, false)
        compara(true, 12L, true, false, false)
        compara(true, true, false, true, false)
        compara(true, "abc", false, false, false)
        compara(true, null, false, false, false)
        compara(true, "10", true, false, false)
        compara(true, "2", true, false, false)
        compara("abc", "9", false, true, true)
        compara("abc", "30", false, true, true)
        compara("abc", 9L, false, false, false)
        compara("abc", 30L, false, false, false)
        compara("abc", "", false, true, true)
        compara("abc", 0L, false, false, false)
        compara("abc", " 12 ", false, true, true)
        compara("abc", 12L, false, false, false)
        compara("abc", true, false, false, false)
        compara("abc", "abc", false, true, false)
        compara("abc", null, false, false, false)
        compara("abc", "10", false, true, true)
        compara("abc", "2", false, true, true)
        compara(null, "9", false, false, false)
        compara(null, "30", false, false, false)
        compara(null, 9L, false, false, false)
        compara(null, 30L, false, false, false)
        compara(null, "", false, false, false)
        compara(null, 0L, false, false, false)
        compara(null, " 12 ", false, false, false)
        compara(null, 12L, false, false, false)
        compara(null, true, false, false, false)
        compara(null, "abc", false, false, false)
        compara(null, null, false, false, false)
        compara(null, "10", false, false, false)
        compara(null, "2", false, false, false)
        compara("10", "9", true, false, false)
        compara("10", "30", true, false, false)
        compara("10", 9L, false, true, true)
        compara("10", 30L, true, false, false)
        compara("10", "", false, true, true)
        compara("10", 0L, false, true, true)
        compara("10", " 12 ", false, true, true)
        compara("10", 12L, true, false, false)
        compara("10", true, false, true, true)
        compara("10", "abc", true, false, false)
        compara("10", null, false, false, false)
        compara("10", "10", false, true, false)
        compara("10", "2", true, false, false)
        compara("2", "9", true, false, false)
        compara("2", "30", true, false, false)
        compara("2", 9L, true, false, false)
        compara("2", 30L, true, false, false)
        compara("2", "", false, true, true)
        compara("2", 0L, false, true, true)
        compara("2", " 12 ", false, true, true)
        compara("2", 12L, true, false, false)
        compara("2", true, false, true, true)
        compara("2", "abc", true, false, false)
        compara("2", null, false, false, false)
        compara("2", "10", false, true, true)
        compara("2", "2", false, true, false)
    }

    private fun fecha(v: Any?, v8: Double) = assertEquals("new Date($v)", v8, CarteraContrato.fechaJs(v), 0.0)

    private fun local(a: Int, m: Int, d: Int, h: Int = 0, mi: Int = 0): Double =
        GregorianCalendar(a, m - 1, d, h, mi).timeInMillis.toDouble()

    @Test
    fun fechasComoLasLeeV8() {
        // Las que no dependen de la zona horaria, con lo que dijo V8.
        fecha("2026-07-20", 1784505600000.0)
        fecha("2026-07-20T10:00:00Z", 1784541600000.0)
        fecha("2026-07-20T10:00:00.5+05:30", 1784521800500.0)
        fecha("2026-07-20T24:00Z", 1784592000000.0)
        fecha("2026-02-30", 1772409600000.0)
        fecha("2026-02-32", Double.NaN)
        fecha("2026-13-01", Double.NaN)
        fecha("2026-00-10", Double.NaN)
        fecha("", Double.NaN)
        fecha("pronto", Double.NaN)
        fecha("20260305", Double.NaN)
        fecha("2026-3-32", Double.NaN)
        fecha("2026-03-05T25:00", Double.NaN)
        fecha("0000-01-01", -62167219200000.0)
        fecha("1500-06-15", -14817513600000.0)
        fecha("2026-07-20T10:00+24:00", Double.NaN)
        fecha("2026-07-20T10:00:00.Z", Double.NaN)
        fecha(1784541600000L, 1784541600000.0)
        fecha(true, 1.0)
        fecha(false, 0.0)
        fecha(mapOf<String, Any?>(
            "a" to 1L
        ), Double.NaN)
        fecha(listOf<Any?>(
            "2026-07-20"
        ), 1784505600000.0)
        fecha(emptyList<Any?>(), Double.NaN)
        fecha(1.7, 1.0)
        fecha(-1.7, -1.0)
        fecha(8640000000000001L, Double.NaN)
        // Las LOCALES: V8 las lee en la zona del teléfono (la herramienta lo
        // mide en cuatro zonas). Aquí basta con que caigan en la rama local.
        fecha("2026-3-5", local(2026, 3, 5))
        fecha(" 2026-03-05\n", local(2026, 3, 5))
        fecha("2026/3/5", local(2026, 3, 5))
        fecha("2026-07-20T10:00", local(2026, 7, 20, 10, 0))
        fecha("2026-3-5\u2028", Double.NaN)
    }

    @Test
    fun clavesEnElOrdenDeGetList() {
        // El orden de Object.entries(snap.val()) en V8 con el SDK Web.
        val claves = listOf("-J01", "12", "7", "-5", "007", "-J02", "0", "4294967294", "4294967295", "01010930500017747430", "3000000000", "-0x", "a", "B", "-N1", "2147483648")
        val esperado = listOf("0", "7", "12", "2147483648", "3000000000", "4294967294", "-5", "007", "-0x", "-J01", "-J02", "-N1", "01010930500017747430", "4294967295", "B", "a")
        assertEquals(esperado, CarteraContrato.enOrdenDeJs(claves.map { it to emptyMap<String, Any?>() }).map { it.first })
        assertEquals(esperado, CarteraContrato.enOrdenDeJs(claves.reversed().map { it to emptyMap<String, Any?>() }).map { it.first })
    }
}
