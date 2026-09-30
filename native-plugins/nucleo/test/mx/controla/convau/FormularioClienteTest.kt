package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * FormularioClienteTest — nuevo y editar cliente, igual que JS (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-formularios.mjs --junit-kotlin \
 *         > native-plugins/nucleo/test/mx/controla/convau/FormularioClienteTest.kt
 *
 * Los esperados salen de EJECUTAR guardarCliente, guardarEdicion,
 * openEditModal, buscarDuplicados, actualizarResumenNuevo,
 * fotosGuardarPara, _reducir, _pesoKB, _domicilioDesdeNominatim,
 * mpReverseGeocode, mpMostrarPrecision y confirmarUbicacionMapa de
 * www/index.html y www/fotos-cliente.js, con un DOM y un Firebase de
 * mentira. La zona horaria va fija (Monterrey).
 *
 * Aquí se prueba además lo que la herramienta no puede: el trim de JS
 * contra el de Kotlin, lowercase(Locale.ROOT) contra toLowerCase, los
 * dígitos de toFixed y de numeroJs, y los Long/Double que ve Firebase.
 */
class FormularioClienteTest {

    private val monterrey = TimeZone.getTimeZone("America/Monterrey")

    private fun enMonterrey(bloque: () -> Unit) {
        val antes = TimeZone.getDefault()
        try {
            TimeZone.setDefault(monterrey)
            bloque()
        } finally {
            TimeZone.setDefault(antes)
        }
    }

    private fun hora(anio: Int, mes: Int, dia: Int, h: Int, m: Int): Long = Calendar.getInstance(monterrey).apply {
        clear(); set(anio, mes - 1, dia, h, m, 0)
    }.timeInMillis

    /** Nuevo: un convenio completo. */
    @Test
    fun nuevo_normal() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "numCliente" to "01020123450000123",
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "pagosRealizados" to 0L,
            "historialPagos" to emptyList<Any?>(),
            "creadoEn" to "2026-09-28T18:00:00.000Z"
        ), paso.valor))
        assertEquals(null, paso.zonaNueva)
        assertEquals("\u2705 \"Ana L\u00F3pez\" registrado correctamente.", paso.exito)
        assertEquals("\u00A1Cliente guardado!", paso.badge)
        // Firebase guarda Long los enteros: 5000L / 10L
        assertTrue(paso.valor["numeroPagos"] is Long)
    }

    /** Nuevo: ruta: sin montos, un pago, deuda 0. */
    @Test
    fun nuevo_ruta() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "ruta",
            deuda = "",
            inicial = "1000",
            npagos = "",
            cuota = "",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "numCliente" to "01020123450000123",
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 0L,
            "pagoInicial" to 0L,
            "numeroPagos" to 1L,
            "cuotaSemanal" to 0L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "ruta",
            "pagosRealizados" to 0L,
            "historialPagos" to emptyList<Any?>(),
            "creadoEn" to "2026-09-28T18:00:00.000Z"
        ), paso.valor))
        assertEquals(null, paso.zonaNueva)
        assertEquals("\u2705 \"Ana L\u00F3pez\" registrado correctamente.", paso.exito)
        assertEquals("\u00A1Cliente guardado!", paso.badge)
        // Firebase guarda Long los enteros: 0L / 1L
        assertTrue(paso.valor["numeroPagos"] is Long)
    }

    /** Nuevo: sin cuota. */
    @Test
    fun nuevo_faltanCampos() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertEquals(FormularioCliente.Paso.Aviso("\u26A0\uFE0F Completa todos los campos obligatorios."), paso)
    }

    /** Nuevo: el número ya existe. */
    @Test
    fun nuevo_numeroRepetido() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000999",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertEquals(FormularioCliente.Paso.Aviso("\u26A0\uFE0F Ya existe un cliente con ese n\u00FAmero."), paso)
    }

    /** Nuevo: mismo teléfono con otro formato: diálogo. */
    @Test
    fun nuevo_duplicadoPorTelefono() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Otra Persona",
            telefono = "834-987-6543",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val primero = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(primero.toString(), primero is FormularioCliente.Paso.Duplicados)
        assertNull(EspejoArbol.primeraDiferencia(listOf<Any?>(
            linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "zona" to "Mainero",
                "numCliente" to "01020123450000999"
            )
        ), (primero as FormularioCliente.Paso.Duplicados).lista))
    }

    /** Nuevo: nombre contenido en otro: diálogo. */
    @Test
    fun nuevo_duplicadoPorNombre() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "yanez espinoza",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val primero = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(primero.toString(), primero is FormularioCliente.Paso.Duplicados)
        assertNull(EspejoArbol.primeraDiferencia(listOf<Any?>(
            linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "zona" to "Mainero",
                "numCliente" to "01020123450000999"
            )
        ), (primero as FormularioCliente.Paso.Duplicados).lista))
    }

    /** Nuevo: el gestor registra de todas formas. */
    @Test
    fun nuevo_duplicadoForzado() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Pedro P\u00E9rez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val primero = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(primero.toString(), primero is FormularioCliente.Paso.Duplicados)
        assertNull(EspejoArbol.primeraDiferencia(listOf<Any?>(
            linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "zona" to "Centro",
                "numCliente" to "01020123450000777"
            )
        ), (primero as FormularioCliente.Paso.Duplicados).lista))
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, true, ahora)
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "numCliente" to "01020123450000123",
            "nombre" to "Pedro P\u00E9rez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "pagosRealizados" to 0L,
            "historialPagos" to emptyList<Any?>(),
            "creadoEn" to "2026-09-28T18:00:00.000Z"
        ), paso.valor))
        assertEquals(null, paso.zonaNueva)
        assertEquals("\u2705 \"Pedro P\u00E9rez\" registrado correctamente.", paso.exito)
        assertEquals("\u00A1Cliente guardado!", paso.badge)
        // Firebase guarda Long los enteros: 5000L / 10L
        assertTrue(paso.valor["numeroPagos"] is Long)
    }

    /** Nuevo: zona escrita que no está en el catálogo. */
    @Test
    fun nuevo_zonaNueva() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = " Pedregal ",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "numCliente" to "01020123450000123",
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Pedregal",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "pagosRealizados" to 0L,
            "historialPagos" to emptyList<Any?>(),
            "creadoEn" to "2026-09-28T18:00:00.000Z"
        ), paso.valor))
        assertEquals("Pedregal", paso.zonaNueva)
        assertEquals("\u2705 \"Ana L\u00F3pez\" registrado correctamente.", paso.exito)
        assertEquals("\u00A1Cliente guardado!", paso.badge)
        // Firebase guarda Long los enteros: 5000L / 10L
        assertTrue(paso.valor["numeroPagos"] is Long)
    }

    /** Nuevo: sin fecha a las 20:30: la de HOY en el reloj del teléfono (v421; antes la de UTC, que ya era mañana). */
    @Test
    fun nuevo_sinFechaDeNoche() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 20, 30)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "numCliente" to "01020123450000123",
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "pagosRealizados" to 0L,
            "historialPagos" to emptyList<Any?>(),
            "creadoEn" to "2026-09-29T02:30:00.000Z"
        ), paso.valor))
        assertEquals(null, paso.zonaNueva)
        assertEquals("\u2705 \"Ana L\u00F3pez\" registrado correctamente.", paso.exito)
        assertEquals("\u00A1Cliente guardado!", paso.badge)
        // Firebase guarda Long los enteros: 5000L / 10L
        assertTrue(paso.valor["numeroPagos"] is Long)
    }

    /** Nuevo: 2026-02-30 no es fecha: la de hoy. */
    @Test
    fun nuevo_fechaInvalida() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-02-30",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "numCliente" to "01020123450000123",
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "pagosRealizados" to 0L,
            "historialPagos" to emptyList<Any?>(),
            "creadoEn" to "2026-09-28T18:00:00.000Z"
        ), paso.valor))
        assertEquals(null, paso.zonaNueva)
        assertEquals("\u2705 \"Ana L\u00F3pez\" registrado correctamente.", paso.exito)
        assertEquals("\u00A1Cliente guardado!", paso.badge)
        // Firebase guarda Long los enteros: 5000L / 10L
        assertTrue(paso.valor["numeroPagos"] is Long)
    }

    /** Nuevo: NBSP y BOM alrededor (Kotlin no quita el BOM; JS sí). */
    @Test
    fun nuevo_espaciosDeJs() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "\uFEFF01020123450000123 ",
            nombre = "\u00A0Ana L\u00F3pez\uFEFF",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "numCliente" to "01020123450000123",
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "pagosRealizados" to 0L,
            "historialPagos" to emptyList<Any?>(),
            "creadoEn" to "2026-09-28T18:00:00.000Z"
        ), paso.valor))
        assertEquals(null, paso.zonaNueva)
        assertEquals("\u2705 \"Ana L\u00F3pez\" registrado correctamente.", paso.exito)
        assertEquals("\u00A1Cliente guardado!", paso.badge)
        // Firebase guarda Long los enteros: 5000L / 10L
        assertTrue(paso.valor["numeroPagos"] is Long)
    }

    /** Nuevo: los saltos de línea se van del campo de texto. */
    @Test
    fun nuevo_saltosDeLinea() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "dos\u000D\u000Arenglones",
            domicilio = "Madero 12\u000ACol. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "numCliente" to "01020123450000123",
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "dosrenglones",
            "domicilio" to "Madero 12Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "pagosRealizados" to 0L,
            "historialPagos" to emptyList<Any?>(),
            "creadoEn" to "2026-09-28T18:00:00.000Z"
        ), paso.valor))
        assertEquals(null, paso.zonaNueva)
        assertEquals("\u2705 \"Ana L\u00F3pez\" registrado correctamente.", paso.exito)
        assertEquals("\u00A1Cliente guardado!", paso.badge)
        // Firebase guarda Long los enteros: 5000L / 10L
        assertTrue(paso.valor["numeroPagos"] is Long)
    }

    /** Nuevo: "5,000" es 5, "10.7" pagos son 10, "0x10" de cuota es 0. */
    @Test
    fun nuevo_montosRaros() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5,000",
            inicial = "abc",
            npagos = "10.7",
            cuota = "400abc",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "numCliente" to "01020123450000123",
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5L,
            "pagoInicial" to 0L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "pagosRealizados" to 0L,
            "historialPagos" to emptyList<Any?>(),
            "creadoEn" to "2026-09-28T18:00:00.000Z"
        ), paso.valor))
        assertEquals(null, paso.zonaNueva)
        assertEquals("\u2705 \"Ana L\u00F3pez\" registrado correctamente.", paso.exito)
        assertEquals("\u00A1Cliente guardado!", paso.badge)
        // Firebase guarda Long los enteros: 5L / 10L
        assertTrue(paso.valor["numeroPagos"] is Long)
    }

    /** Nuevo: parseInt("0x10") = 16. */
    @Test
    fun nuevo_pagosHex() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "0x10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "numCliente" to "01020123450000123",
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 16L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "pagosRealizados" to 0L,
            "historialPagos" to emptyList<Any?>(),
            "creadoEn" to "2026-09-28T18:00:00.000Z"
        ), paso.valor))
        assertEquals(null, paso.zonaNueva)
        assertEquals("\u2705 \"Ana L\u00F3pez\" registrado correctamente.", paso.exito)
        assertEquals("\u00A1Cliente guardado!", paso.badge)
        // Firebase guarda Long los enteros: 5000L / 16L
        assertTrue(paso.valor["numeroPagos"] is Long)
    }

    /** Nuevo: sin ubicación: domLat y domLng null, nunca 0. */
    @Test
    fun nuevo_sinCoordenadas() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "",
            domLng = ""
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "numCliente" to "01020123450000123",
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to null,
            "domLng" to null,
            "tipo" to "convenio",
            "pagosRealizados" to 0L,
            "historialPagos" to emptyList<Any?>(),
            "creadoEn" to "2026-09-28T18:00:00.000Z"
        ), paso.valor))
        assertEquals(null, paso.zonaNueva)
        assertEquals("\u2705 \"Ana L\u00F3pez\" registrado correctamente.", paso.exito)
        assertEquals("\u00A1Cliente guardado!", paso.badge)
        // Firebase guarda Long los enteros: 5000L / 10L
        assertTrue(paso.valor["numeroPagos"] is Long)
    }

    /** Nuevo: una coordenada que no es número: Firebase rechaza. */
    @Test
    fun nuevo_coordenadaIlegible() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "abc",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Rechazada)
        assertEquals("\u274C Error. Verifica tu conexi\u00F3n.", (paso as FormularioCliente.Paso.Rechazada).texto)
        // syncBadge: sync:Guardando… → err:Error al guardar
        assertEquals("Error al guardar", paso.badge)
    }

    /** Nuevo: "Infinity" pasa la validación y Firebase lo rechaza. */
    @Test
    fun nuevo_deudaInfinita() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "Infinity",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Rechazada)
        assertEquals("\u274C Error. Verifica tu conexi\u00F3n.", (paso as FormularioCliente.Paso.Rechazada).texto)
        // syncBadge: sync:Guardando… → err:Error al guardar
        assertEquals("Error al guardar", paso.badge)
    }

    /** Nuevo: un cliente sin nombre en la cartera ya no es «posible duplicado» de toda alta (v421). */
    @Test
    fun nuevo_clienteSinNombre() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            ),
            "-Nc3" to linkedMapOf<String, Any?>(
                "telefono" to "8341111111",
                "numCliente" to "1"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "numCliente" to "01020123450000123",
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "pagosRealizados" to 0L,
            "historialPagos" to emptyList<Any?>(),
            "creadoEn" to "2026-09-28T18:00:00.000Z"
        ), paso.valor))
        assertEquals(null, paso.zonaNueva)
        assertEquals("\u2705 \"Ana L\u00F3pez\" registrado correctamente.", paso.exito)
        assertEquals("\u00A1Cliente guardado!", paso.badge)
        // Firebase guarda Long los enteros: 5000L / 10L
        assertTrue(paso.valor["numeroPagos"] is Long)
    }

    /** Nuevo: teléfono y nombre guardados como NÚMERO en la cartera: se comparan por su texto (v421; JS lanzaba y el alta no se guardaba). */
    @Test
    fun nuevo_carteraConNumeros() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Otra Persona",
            telefono = "834-987-6543",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val cartera = listOf<Pair<String, Map<String, Any?>>>(
            "-Na1" to linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "numCliente" to "01020123450000999",
                "zona" to "Mainero"
            ),
            "-Nb2" to linkedMapOf<String, Any?>(
                "nombre" to "Pedro P\u00E9rez",
                "telefono" to "(834) 555-12-12",
                "numCliente" to "01020123450000777",
                "zona" to "Centro"
            ),
            "-Nc4" to linkedMapOf<String, Any?>(
                "nombre" to 12345L,
                "telefono" to 8349876543L,
                "numCliente" to "01020123450000555"
            )
        )
        val zonas = linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "Jaumave"
        )
        val ahora = hora(2026, 9, 28, 12, 0)
        val primero = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)
        assertTrue(primero.toString(), primero is FormularioCliente.Paso.Duplicados)
        assertNull(EspejoArbol.primeraDiferencia(listOf<Any?>(
            linkedMapOf<String, Any?>(
                "nombre" to "YANEZ ESPINOZA JORGE",
                "telefono" to "8349876543",
                "zona" to "Mainero",
                "numCliente" to "01020123450000999"
            ),
            linkedMapOf<String, Any?>(
                "nombre" to "12345",
                "telefono" to "8349876543",
                "zona" to "",
                "numCliente" to "01020123450000555"
            )
        ), (primero as FormularioCliente.Paso.Duplicados).lista))
    }

    /** Editar: cambia nombre y cuota; historial y capa del banco no se tocan. */
    @Test
    fun edicion_normal() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana Mar\u00EDa L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "450",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val prev: Map<String, Any?> = linkedMapOf<String, Any?>(
            "nombre" to "Ana L\u00F3pez",
            "zona" to "Centro",
            "historialPagos" to listOf<Any?>(
                linkedMapOf<String, Any?>(
                    "fecha" to "21/9/2026",
                    "monto" to 400L
                )
            ),
            "pagosRealizados" to 3L,
            "pagoRequerido" to 1200L
        )
        val paso = FormularioCliente.edicion(campos, prev, linkedMapOf<String, Any?>(
            "fotoPersona" to false,
            "fotoDomicilio" to false
        ))
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        // Lo que escribió guardarEdicion (update de clientes/{k}); lo demás del cliente queda como estaba.
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "nombre" to "Ana Mar\u00EDa L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 450L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "fotoPersona" to false,
            "fotoDomicilio" to false
        ), paso.valor))
        assertEquals("\u2705 Cliente actualizado correctamente.", paso.exito)
        assertEquals("\u00A1Cambios guardados!", paso.badge)
        assertEquals(false, paso.valor.containsKey("zonaOriginal"))
    }

    /** Editar: pasa a «Cambio de domicilio»: guarda la zona de antes. */
    @Test
    fun edicion_aNoContactable() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Cambio de domicilio",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val prev: Map<String, Any?> = linkedMapOf<String, Any?>(
            "zona" to "Mainero"
        )
        val paso = FormularioCliente.edicion(campos, prev, linkedMapOf<String, Any?>(
            "fotoPersona" to false,
            "fotoDomicilio" to false
        ))
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        // Lo que escribió guardarEdicion (update de clientes/{k}); lo demás del cliente queda como estaba.
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Cambio de domicilio",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "noContactable" to true,
            "zonaOriginal" to "Mainero",
            "fotoPersona" to false,
            "fotoDomicilio" to false
        ), paso.valor))
        assertEquals("\u2705 Cliente actualizado correctamente.", paso.exito)
        assertEquals("\u00A1Cambios guardados!", paso.badge)
        assertEquals(true, paso.valor.containsKey("zonaOriginal"))
    }

    /** Editar: ya tenía zonaOriginal: se conserva. */
    @Test
    fun edicion_conservaZonaOriginal() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Cambio de domicilio",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val prev: Map<String, Any?> = linkedMapOf<String, Any?>(
            "zona" to "Cambio de domicilio",
            "zonaOriginal" to "Centro",
            "noContactable" to true
        )
        val paso = FormularioCliente.edicion(campos, prev, linkedMapOf<String, Any?>(
            "fotoPersona" to false,
            "fotoDomicilio" to false
        ))
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        // Lo que escribió guardarEdicion (update de clientes/{k}); lo demás del cliente queda como estaba.
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Cambio de domicilio",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "noContactable" to true,
            "zonaOriginal" to "Centro",
            "fotoPersona" to false,
            "fotoDomicilio" to false
        ), paso.valor))
        assertEquals("\u2705 Cliente actualizado correctamente.", paso.exito)
        assertEquals("\u00A1Cambios guardados!", paso.badge)
        assertEquals(true, paso.valor.containsKey("zonaOriginal"))
    }

    /** Editar: deja «Cambio de domicilio»: se reactiva. */
    @Test
    fun edicion_saleDeNoContactable() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val prev: Map<String, Any?> = linkedMapOf<String, Any?>(
            "zona" to "Cambio de domicilio",
            "noContactable" to true,
            "zonaOriginal" to "Centro"
        )
        val paso = FormularioCliente.edicion(campos, prev, linkedMapOf<String, Any?>(
            "fotoPersona" to false,
            "fotoDomicilio" to false
        ))
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        // Lo que escribió guardarEdicion (update de clientes/{k}); lo demás del cliente queda como estaba.
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "noContactable" to false,
            "zonaOriginal" to null,
            "fotoPersona" to false,
            "fotoDomicilio" to false
        ), paso.valor))
        assertEquals("\u2705 Cliente actualizado correctamente.", paso.exito)
        assertEquals("\u00A1Cambios guardados!", paso.badge)
        assertEquals(true, paso.valor.containsKey("zonaOriginal"))
    }

    /** Editar: con las banderas de fotos al final. */
    @Test
    fun edicion_conBanderas() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val prev: Map<String, Any?> = linkedMapOf<String, Any?>()
        val paso = FormularioCliente.edicion(campos, prev, linkedMapOf<String, Any?>(
            "fotoPersona" to true,
            "fotoDomicilio" to false
        ))
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        // Lo que escribió guardarEdicion (update de clientes/{k}); lo demás del cliente queda como estaba.
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "fotoPersona" to true,
            "fotoDomicilio" to false
        ), paso.valor))
        assertEquals("\u2705 Cliente actualizado correctamente.", paso.exito)
        assertEquals("\u00A1Cambios guardados!", paso.badge)
        assertEquals(false, paso.valor.containsKey("zonaOriginal"))
    }

    /** Editar: ruta y sin fecha: fechaInicio vacía (al editar no hay fecha por omisión). */
    @Test
    fun edicion_rutaSinFecha() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "ruta",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val prev: Map<String, Any?> = linkedMapOf<String, Any?>()
        val paso = FormularioCliente.edicion(campos, prev, linkedMapOf<String, Any?>(
            "fotoPersona" to false,
            "fotoDomicilio" to false
        ))
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        // Lo que escribió guardarEdicion (update de clientes/{k}); lo demás del cliente queda como estaba.
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 0L,
            "pagoInicial" to 0L,
            "numeroPagos" to 1L,
            "cuotaSemanal" to 0L,
            "diaPago" to "Lunes",
            "fechaInicio" to "",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "ruta",
            "fotoPersona" to false,
            "fotoDomicilio" to false
        ), paso.valor))
        assertEquals("\u2705 Cliente actualizado correctamente.", paso.exito)
        assertEquals("\u00A1Cambios guardados!", paso.badge)
        assertEquals(false, paso.valor.containsKey("zonaOriginal"))
    }

    /** Editar: sin teléfono. */
    @Test
    fun edicion_faltanCampos() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "  ",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val prev: Map<String, Any?> = linkedMapOf<String, Any?>()
        val paso = FormularioCliente.edicion(campos, prev, linkedMapOf<String, Any?>(
            "fotoPersona" to false,
            "fotoDomicilio" to false
        ))
        assertEquals(FormularioCliente.Paso.Aviso("\u26A0\uFE0F Completa todos los campos obligatorios."), paso)
    }

    /** Editar: coordenada ilegible guardada: Firebase rechaza. */
    @Test
    fun edicion_coordenadaIlegible() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "1000",
            npagos = "10",
            cuota = "400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "[object Object]",
            domLng = "-99.1411"
        )
        val prev: Map<String, Any?> = linkedMapOf<String, Any?>()
        val paso = FormularioCliente.edicion(campos, prev, linkedMapOf<String, Any?>(
            "fotoPersona" to false,
            "fotoDomicilio" to false
        ))
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Rechazada)
        assertEquals("\u274C Error al guardar.", (paso as FormularioCliente.Paso.Rechazada).texto)
        assertEquals("Error", paso.badge)
    }

    /** Editar: montos guardados como texto con comas y «$»: «5,000» es 5000 (v421; antes 5). */
    @Test
    fun edicion_deudaConComas() = enMonterrey {
        val campos = FormularioCliente.Campos(
            num = "01020123450000123",
            nombre = "Ana L\u00F3pez",
            telefono = "834 123 4567",
            tipo = "convenio",
            deuda = "5,000",
            inicial = "\$1,000",
            npagos = "10",
            cuota = "\$ 400",
            fecha = "2026-09-28",
            diaPago = "Lunes",
            zona = "Centro",
            notas = "port\u00F3n verde",
            domicilio = "Hidalgo 12, Col. Centro",
            domLat = "23.7369",
            domLng = "-99.1411"
        )
        val prev: Map<String, Any?> = linkedMapOf<String, Any?>(
            "deudaTotal" to "5,000"
        )
        val paso = FormularioCliente.edicion(campos, prev, linkedMapOf<String, Any?>(
            "fotoPersona" to false,
            "fotoDomicilio" to false
        ))
        assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)
        paso as FormularioCliente.Paso.Escribir
        // Lo que escribió guardarEdicion (update de clientes/{k}); lo demás del cliente queda como estaba.
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "834 123 4567",
            "deudaTotal" to 5000L,
            "pagoInicial" to 1000L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 400L,
            "diaPago" to "Lunes",
            "fechaInicio" to "2026-09-28",
            "zona" to "Centro",
            "notas" to "port\u00F3n verde",
            "domicilio" to "Hidalgo 12, Col. Centro",
            "domLat" to 23.7369,
            "domLng" to -99.1411,
            "tipo" to "convenio",
            "fotoPersona" to false,
            "fotoDomicilio" to false
        ), paso.valor))
        assertEquals("\u2705 Cliente actualizado correctamente.", paso.exito)
        assertEquals("\u00A1Cambios guardados!", paso.badge)
        assertEquals(false, paso.valor.containsKey("zonaOriginal"))
    }

    /** Lo que la hoja de editar muestra al abrir: completo. */
    @Test
    fun alAbrirEdicion_completo() {
        val c: Map<String, Any?> = linkedMapOf<String, Any?>(
            "nombre" to "Ana L\u00F3pez",
            "telefono" to "8341234567",
            "tipo" to "",
            "deudaTotal" to 5000L,
            "pagoInicial" to 0L,
            "numeroPagos" to 10L,
            "cuotaSemanal" to 304.5,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Mi\u00E9rcoles",
            "zona" to "Centro",
            "domicilio" to "Hidalgo 12",
            "notas" to "x",
            "domLat" to 23.7369,
            "domLng" to -99.1411
        )
        assertEquals(FormularioCliente.Campos(
            num = "",
            nombre = "Ana L\u00F3pez",
            telefono = "8341234567",
            tipo = "convenio",
            deuda = "5000",
            inicial = "0",
            npagos = "10",
            cuota = "304.5",
            fecha = "2026-07-20",
            diaPago = "Mi\u00E9rcoles",
            zona = "Centro",
            notas = "x",
            domicilio = "Hidalgo 12",
            domLat = "23.7369",
            domLng = "-99.1411"
        ), FormularioCliente.alAbrirEdicion(c))
    }

    /** Lo que la hoja de editar muestra al abrir: numerosYTextos. */
    @Test
    fun alAbrirEdicion_numerosYTextos() {
        val c: Map<String, Any?> = linkedMapOf<String, Any?>(
            "nombre" to 12345L,
            "telefono" to 8341234567L,
            "tipo" to "ruta",
            "deudaTotal" to "5,000",
            "numeroPagos" to "20",
            "diaPago" to "miercoles",
            "zona" to "Fuera",
            "domLat" to "23.7"
        )
        assertEquals(FormularioCliente.Campos(
            num = "",
            nombre = "12345",
            telefono = "8341234567",
            tipo = "ruta",
            deuda = "5,000",
            inicial = "0",
            npagos = "20",
            cuota = "",
            fecha = "",
            diaPago = "Mi\u00E9rcoles",
            zona = "Fuera",
            notas = "",
            domicilio = "",
            domLat = "23.7",
            domLng = ""
        ), FormularioCliente.alAbrirEdicion(c))
    }

    /** Lo que la hoja de editar muestra al abrir: vacio. */
    @Test
    fun alAbrirEdicion_vacio() {
        val c: Map<String, Any?> = linkedMapOf<String, Any?>()
        assertEquals(FormularioCliente.Campos(
            num = "",
            nombre = "",
            telefono = "",
            tipo = "convenio",
            deuda = "",
            inicial = "0",
            npagos = "",
            cuota = "",
            fecha = "",
            diaPago = "Lunes",
            zona = "",
            notas = "",
            domicilio = "",
            domLat = "",
            domLng = ""
        ), FormularioCliente.alAbrirEdicion(c))
    }

    /** Lo que la hoja de editar muestra al abrir: diaFueraDeLista. */
    @Test
    fun alAbrirEdicion_diaFueraDeLista() {
        val c: Map<String, Any?> = linkedMapOf<String, Any?>(
            "nombre" to "Ana",
            "telefono" to "8341234567",
            "diaPago" to "Diario"
        )
        assertEquals(FormularioCliente.Campos(
            num = "",
            nombre = "Ana",
            telefono = "8341234567",
            tipo = "convenio",
            deuda = "",
            inicial = "0",
            npagos = "",
            cuota = "",
            fecha = "",
            diaPago = "Diario",
            zona = "",
            notas = "",
            domicilio = "",
            domLat = "",
            domLng = ""
        ), FormularioCliente.alAbrirEdicion(c))
    }

    /** Lo que la hoja de editar muestra al abrir: diaConEspaciosYMayusculas. */
    @Test
    fun alAbrirEdicion_diaConEspaciosYMayusculas() {
        val c: Map<String, Any?> = linkedMapOf<String, Any?>(
            "nombre" to "Ana",
            "telefono" to "8341234567",
            "diaPago" to " SABADO "
        )
        assertEquals(FormularioCliente.Campos(
            num = "",
            nombre = "Ana",
            telefono = "8341234567",
            tipo = "convenio",
            deuda = "",
            inicial = "0",
            npagos = "",
            cuota = "",
            fecha = "",
            diaPago = "S\u00E1bado",
            zona = "",
            notas = "",
            domicilio = "",
            domLat = "",
            domLng = ""
        ), FormularioCliente.alAbrirEdicion(c))
    }

    /** v421: el día que no está tal cual en la lista se normaliza o se conserva; ya no se vuelve «Lunes». */
    @Test
    fun diaDePagoAlEditar() {
        assertEquals("Lunes", FormularioCliente.diaParaEditar("Lunes"))
        assertEquals(listOf("Lunes", "Martes", "Mi\u00E9rcoles", "Jueves", "Viernes", "S\u00E1bado", "Domingo"), FormularioCliente.opcionesDeDia("Lunes"))
        assertEquals("Mi\u00E9rcoles", FormularioCliente.diaParaEditar("Miercoles"))
        assertEquals(listOf("Lunes", "Martes", "Mi\u00E9rcoles", "Jueves", "Viernes", "S\u00E1bado", "Domingo"), FormularioCliente.opcionesDeDia("Mi\u00E9rcoles"))
        assertEquals("Mi\u00E9rcoles", FormularioCliente.diaParaEditar("mi\u00E9rcoles"))
        assertEquals(listOf("Lunes", "Martes", "Mi\u00E9rcoles", "Jueves", "Viernes", "S\u00E1bado", "Domingo"), FormularioCliente.opcionesDeDia("Mi\u00E9rcoles"))
        assertEquals("Lunes", FormularioCliente.diaParaEditar("lunes"))
        assertEquals(listOf("Lunes", "Martes", "Mi\u00E9rcoles", "Jueves", "Viernes", "S\u00E1bado", "Domingo"), FormularioCliente.opcionesDeDia("Lunes"))
        assertEquals("Martes", FormularioCliente.diaParaEditar(" Martes "))
        assertEquals(listOf("Lunes", "Martes", "Mi\u00E9rcoles", "Jueves", "Viernes", "S\u00E1bado", "Domingo"), FormularioCliente.opcionesDeDia("Martes"))
        assertEquals("S\u00E1bado", FormularioCliente.diaParaEditar("S\u00C1BADO"))
        assertEquals(listOf("Lunes", "Martes", "Mi\u00E9rcoles", "Jueves", "Viernes", "S\u00E1bado", "Domingo"), FormularioCliente.opcionesDeDia("S\u00E1bado"))
        assertEquals("S\u00E1bado", FormularioCliente.diaParaEditar("sabado"))
        assertEquals(listOf("Lunes", "Martes", "Mi\u00E9rcoles", "Jueves", "Viernes", "S\u00E1bado", "Domingo"), FormularioCliente.opcionesDeDia("S\u00E1bado"))
        assertEquals("Domingo", FormularioCliente.diaParaEditar("Domingo\u00A0"))
        assertEquals(listOf("Lunes", "Martes", "Mi\u00E9rcoles", "Jueves", "Viernes", "S\u00E1bado", "Domingo"), FormularioCliente.opcionesDeDia("Domingo"))
        assertEquals("Diario", FormularioCliente.diaParaEditar("Diario"))
        assertEquals(listOf("Lunes", "Martes", "Mi\u00E9rcoles", "Jueves", "Viernes", "S\u00E1bado", "Domingo", "Diario"), FormularioCliente.opcionesDeDia("Diario"))
        assertEquals("Lunes y jueves", FormularioCliente.diaParaEditar("Lunes y jueves"))
        assertEquals(listOf("Lunes", "Martes", "Mi\u00E9rcoles", "Jueves", "Viernes", "S\u00E1bado", "Domingo", "Lunes y jueves"), FormularioCliente.opcionesDeDia("Lunes y jueves"))
        assertEquals("Lunes", FormularioCliente.diaParaEditar(""))
        assertEquals(listOf("Lunes", "Martes", "Mi\u00E9rcoles", "Jueves", "Viernes", "S\u00E1bado", "Domingo"), FormularioCliente.opcionesDeDia("Lunes"))
        assertEquals("Lunes", FormularioCliente.diaParaEditar("   "))
        assertEquals(listOf("Lunes", "Martes", "Mi\u00E9rcoles", "Jueves", "Viernes", "S\u00E1bado", "Domingo"), FormularioCliente.opcionesDeDia("Lunes"))
    }

    @Test
    fun resumenEnVivo() = enMonterrey {
        assertEquals("<strong>10</strong> pagos de <strong>\$400</strong> (\$4,000 en cuotas) + \$1,000 inicial = <strong>\$5,000</strong> total \u00B7 termina ~ 07/12/2026", FormularioCliente.resumen("convenio", "5000", "1000", "10", "400", "2026-09-28"))
        assertEquals("<strong>10</strong> pagos de <strong>\$400</strong> (\$4,000 en cuotas) = <strong>\$4,000</strong> total", FormularioCliente.resumen("convenio", "4000", "0", "10", "400", ""))
        assertEquals(null, FormularioCliente.resumen("ruta", "5000", "0", "10", "400", "2026-09-28"))
        assertEquals(null, FormularioCliente.resumen("convenio", "", "", "", "", ""))
        assertEquals("<strong>12</strong> pagos de <strong>\$304.5</strong> (\$3,654 en cuotas) + \$100.25 inicial = <strong>\$3,754.25</strong> total \u00B7 termina ~ 23/05/2026", FormularioCliente.resumen("convenio", "1250.5", "100.25", "12", "304.5", "2026-02-28"))
        assertEquals("<strong>10</strong> pagos de <strong>\$400</strong> (\$4,000 en cuotas) = <strong>\$4,000</strong> total", FormularioCliente.resumen("convenio", "5000", "0", "10", "400", "2026-02-30"))
        assertEquals("<strong>99999999999</strong> pagos de <strong>\$400</strong> (\$39,999,999,999,600 en cuotas) = <strong>\$39,999,999,999,600</strong> total \u00B7 termina ~ NaN/NaN/NaN", FormularioCliente.resumen("convenio", "5000", "0", "99999999999", "400", "2026-01-01"))
        assertEquals("<strong>16</strong> pagos de <strong>\$0</strong> (\$0 en cuotas) = <strong>\$0</strong> total \u00B7 termina ~ 18/01/2027", FormularioCliente.resumen("convenio", "0x10", "", "0x10", "", "2026-09-28"))
    }

    @Test
    fun nombreSimilarComoJs() {
        assertEquals(true, FormularioCliente.nombreSimilar("\u0130STANBUL", "i\u0307stanbul"))
        assertEquals(true, FormularioCliente.nombreSimilar("\u039F\u0394\u039F\u03A3", "\u03BF\u03B4\u03BF\u03C2"))
        assertEquals(true, FormularioCliente.nombreSimilar("\u00D1AND\u00DA PE\u00D1A", "\u00F1and\u00FA"))
        assertEquals(true, FormularioCliente.nombreSimilar("\u00A0Ana\uFEFF", "ana"))
        assertEquals(false, FormularioCliente.nombreSimilar("", "Ana"))
        assertEquals(false, FormularioCliente.nombreSimilar("Ana L\u00F3pez", "L\u00D3PEZ ANA"))
        assertEquals(false, FormularioCliente.nombreSimilar("Stra\u00DFe", "STRASSE"))
    }

    @Test
    fun fotosComoFotosClienteJs() {
        assertEquals(listOf(640, 480), FormularioCliente.medidas(1600, 1200, 640).toList())
        assertEquals(listOf(675, 900), FormularioCliente.medidas(1200, 1600, 900).toList())
        assertEquals(listOf(640, 480), FormularioCliente.medidas(640, 480, 640).toList())
        assertEquals(listOf(640, 427), FormularioCliente.medidas(1601, 1067, 640).toList())
        assertEquals(listOf(900, 675), FormularioCliente.medidas(1333, 1000, 900).toList())
        assertEquals(listOf(96, 96), FormularioCliente.medidas(1599, 1601, 96).toList())
        assertEquals(listOf(96, 48), FormularioCliente.medidas(100, 50, 96).toList())
        assertEquals(0L, FormularioCliente.pesoKB(0))
        assertEquals(1L, FormularioCliente.pesoKB(1365))
        assertEquals(400L, FormularioCliente.pesoKB(546133))
        assertEquals(400L, FormularioCliente.pesoKB(546134))
        assertEquals(401L, FormularioCliente.pesoKB(546816))
        assertEquals(401L, FormularioCliente.pesoKB(547500))
        assertEquals("La imagen de Domicilio qued\u00F3 en 463 KB, demasiado pesada.", FormularioCliente.demasiadoPesada("domicilio", 463L))
        assertEquals(640, FormularioCliente.MAX_LADO_PERSONA)
        assertEquals(900, FormularioCliente.MAX_LADO_DOMICILIO)
        assertEquals(400, FormularioCliente.LIMITE_KB)
    }

    @Test
    fun planDeFotosComoFotosGuardarPara() {
        val plan = FormularioCliente.planFotos(FormularioCliente.Foto.Conocida("data:image/jpeg;base64,PERSONA"), FormularioCliente.Foto.Conocida(null), hora(2026, 9, 28, 12, 0))
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "persona" to "data:image/jpeg;base64,PERSONA",
            "domicilio" to null,
            "actualizado" to "2026-09-28T18:00:00.000Z"
        ), plan.nodo))
        assertNull(EspejoArbol.primeraDiferencia(linkedMapOf<String, Any?>(
            "fotoPersona" to true,
            "fotoDomicilio" to false
        ), plan.banderas))
        assertTrue(plan.tocarMini)
        assertEquals("data:image/jpeg;base64,PERSONA", plan.mini)
        // Lo que no se pudo leer no se toca (JS lo borraba): sin nodo, sin banderas, sin miniatura.
        val nada = FormularioCliente.planFotos(FormularioCliente.Foto.Desconocida, FormularioCliente.Foto.Desconocida, 0L)
        assertNull(nada.nodo)
        assertTrue(nada.banderas.isEmpty() && !nada.tocarMini)
        val soloDomicilio = FormularioCliente.planFotos(FormularioCliente.Foto.Desconocida, FormularioCliente.Foto.Conocida(null), 0L)
        assertEquals(listOf("domicilio", "actualizado"), soloDomicilio.nodo!!.keys.toList())
        assertEquals(mapOf("fotoDomicilio" to false), soloDomicilio.banderas)
    }

    @Test
    fun domicilioDesdeNominatim() {
        assertEquals("Calle Francisco I. Madero 12, Col. Centro", UbicacionReglas.domicilioDesdeNominatim(linkedMapOf<String, Any?>(
            "address" to linkedMapOf<String, Any?>(
                "road" to "Calle Francisco I. Madero",
                "house_number" to "12",
                "neighbourhood" to "Centro",
                "city" to "Victoria"
            ),
            "display_name" to "Calle Francisco I. Madero, Centro, Victoria, Tamaulipas, 87000, M\u00E9xico"
        )))
        assertEquals("Andador 5, Col. Mainero", UbicacionReglas.domicilioDesdeNominatim(linkedMapOf<String, Any?>(
            "address" to linkedMapOf<String, Any?>(
                "pedestrian" to "Andador 5",
                "suburb" to "Mainero"
            ),
            "display_name" to "x"
        )))
        assertEquals("Col. Pedregal", UbicacionReglas.domicilioDesdeNominatim(linkedMapOf<String, Any?>(
            "address" to linkedMapOf<String, Any?>(
                "quarter" to "Pedregal"
            ),
            "display_name" to "x"
        )))
        assertEquals("Tamaulipas, M\u00E9xico", UbicacionReglas.domicilioDesdeNominatim(linkedMapOf<String, Any?>(
            "address" to linkedMapOf<String, Any?>(
                "state" to "Tamaulipas"
            ),
            "display_name" to "Tamaulipas, M\u00E9xico"
        )))
        assertEquals("Alg\u00FAn lugar", UbicacionReglas.domicilioDesdeNominatim(linkedMapOf<String, Any?>(
            "display_name" to "Alg\u00FAn lugar"
        )))
        assertEquals("", UbicacionReglas.domicilioDesdeNominatim(linkedMapOf<String, Any?>(
            "error" to "Unable to geocode"
        )))
        assertEquals("Calle 17 305", UbicacionReglas.domicilioDesdeNominatim(linkedMapOf<String, Any?>(
            "address" to linkedMapOf<String, Any?>(
                "road" to "Calle 17",
                "house_number" to 305L
            )
        )))
    }

    @Test
    fun textoBajoElMapa() {
        assertEquals("Madero 12, Centro, Victoria", UbicacionReglas.textoReverso(23.736945, -99.141105, linkedMapOf<String, Any?>(
            "display_name" to "Madero 12, Centro, Victoria"
        ), false))
        assertEquals("Lat 23.73690, Lng -99.14110 (sin direcci\u00F3n legible)", UbicacionReglas.textoReverso(23.7369, -99.1411, linkedMapOf<String, Any?>(), false))
        assertEquals("Lat 23.73695, Lng -99.10000 (no se pudo obtener la direcci\u00F3n, puedes escribirla manualmente)", UbicacionReglas.textoReverso(23.73694500001, -99.1, null, true))
        assertEquals("Lat 1.00001, Lng -0.00000 (sin direcci\u00F3n legible)", UbicacionReglas.textoReverso(1.000005, -0.000001, linkedMapOf<String, Any?>(), false))
        UbicacionReglas.precision(3.2).let { assertEquals("\uD83D\uDCCD Precisi\u00F3n \u00B13 m \u2014 confiable.", it.texto); assertEquals("verde", it.nivel) }
        UbicacionReglas.precision(25.4).let { assertEquals("\uD83D\uDCCD Precisi\u00F3n \u00B125 m \u2014 confiable.", it.texto); assertEquals("verde", it.nivel) }
        UbicacionReglas.precision(25.5).let { assertEquals("\uD83D\uDCCD Precisi\u00F3n \u00B126 m \u2014 ajusta el pin si hace falta.", it.texto); assertEquals("ambar", it.nivel) }
        UbicacionReglas.precision(99.5).let { assertEquals("\uD83D\uDCCD Precisi\u00F3n \u00B1100 m \u2014 ajusta el pin si hace falta.", it.texto); assertEquals("ambar", it.nivel) }
        UbicacionReglas.precision(100.4).let { assertEquals("\uD83D\uDCCD Precisi\u00F3n \u00B1100 m \u2014 ajusta el pin si hace falta.", it.texto); assertEquals("ambar", it.nivel) }
        UbicacionReglas.precision(1500.0).let { assertEquals("\uD83D\uDCCD Precisi\u00F3n \u00B11500 m \u2014 muy imprecisa. Sal a cielo abierto y vuelve a intentar, o coloca el pin a mano.", it.texto); assertEquals("rojo", it.nivel) }
        UbicacionReglas.precision(null).let { assertEquals("", it.texto); assertEquals("", it.nivel) }
        UbicacionReglas.alConfirmar("Madero 12, Centro", 23.7369, -99.1411).let { assertEquals("Madero 12, Centro", it.domicilio); assertEquals("23.7369", it.lat); assertEquals("-99.1411", it.lng) }
        UbicacionReglas.alConfirmar("Buscando direcci\u00F3n\u2026", 23.736945, -99.141105).let { assertEquals("Lat 23.73694, Lng -99.14110", it.domicilio); assertEquals("23.736945", it.lat); assertEquals("-99.141105", it.lng) }
        UbicacionReglas.alConfirmar("Mueve el pin para ver la direcci\u00F3n aqu\u00ED\u2026", null, null).let { assertEquals("", it.domicilio); assertEquals("", it.lat); assertEquals("", it.lng) }
        UbicacionReglas.alConfirmar("  ", 23.5, -99.0).let { assertEquals("Lat 23.50000, Lng -99.00000", it.domicilio); assertEquals("23.5", it.lat); assertEquals("-99", it.lng) }
        UbicacionReglas.alConfirmar("Lat 23.73690, Lng -99.14110 (sin direcci\u00F3n legible)", 23.7369, -99.1411).let { assertEquals("Lat 23.73690, Lng -99.14110 (sin direcci\u00F3n legible)", it.domicilio); assertEquals("23.7369", it.lat); assertEquals("-99.1411", it.lng) }
        assertEquals("23.73694", UbicacionReglas.toFixed(23.736945, 5))
        assertEquals("-99.14110", UbicacionReglas.toFixed(-99.141105, 5))
        assertEquals("1.00001", UbicacionReglas.toFixed(1.000005, 5))
        assertEquals("0.50000", UbicacionReglas.toFixed(0.5, 5))
        assertEquals("-0.00000", UbicacionReglas.toFixed(-0.000001, 5))
        assertEquals("0.00000", UbicacionReglas.toFixed(0.0000025, 5))
        assertEquals("99.99999", UbicacionReglas.toFixed(99.999995, 5))
    }

    @Test
    fun zonasComoLasOrdenaJs() {
        assertEquals(listOf("123", "Centro", "Mainero", "centro", "\u00C1ngeles"), FormularioCliente.sugerenciasDeZona(linkedMapOf<String, Any?>(
            "-Z1" to "Mainero",
            "-Z2" to "Centro",
            "-Z3" to "",
            "-Z4" to "centro",
            "-Z5" to 123L,
            "-Z6" to "\u00C1ngeles"
        )))
    }
}
