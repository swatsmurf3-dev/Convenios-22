package mx.controla.convau

import mx.controla.convau.RecorridoPax.Accion
import mx.controla.convau.RecorridoPax.Estado
import mx.controla.convau.RecorridoPax.Fin
import mx.controla.convau.RecorridoPax.Hacer
import mx.controla.convau.RecorridoPax.Pantalla
import mx.controla.convau.RecorridoPax.Vista
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * v543 · El recorrido del Bluebird (RecorridoPax). Las pantallas son las de la grabación del 4-dic
 * (app del banco 5088): sus ids, sus textos fijos y su forma, escritos a mano. Los nombres, los C.U. y
 * las cifras son inventados. v544: con la clase de cada vista, y los botones de la PAX «editables»
 * como los da Android (grabación del 4-dic con el lector v543). v546: «Pago Comprometido», la oferta
 * vacía y los avisos de cobertura, de rango y de plazos (grabación del 4-dic con el lector v545, app del
 * banco 5090). v552: «Planes de pago 0 disponibles» también se toca, el aviso de que no tiene planes y el
 * atraso en $0 (Angel, 9-dic). v553: «Planes de pago» con la lista vacía (grabación del 8-dic con el lector
 * v552, app del banco 5090), donde se trababa. v555: los avisos con «Cancelar» que no conocía (el de los abonos del
 * día, que la detuvo el 7-dic) y «No tienes conexión a internet» (grabación del 4 al 8-dic, app del banco 5090).
 */
class RecorridoPaxTest {

    // ── Las pantallas, como las da Android (en preorden, con su profundidad) ──

    private class Arbol {
        val vs = ArrayList<Vista>()
        private val pila = ArrayList<Int>()

        fun n(
            prof: Int, id: String, texto: String = "", tocable: Boolean = false, activo: Boolean = true,
            editable: Boolean = false, contrasena: Boolean = false, clase: String = "",
        ): Arbol {
            while (pila.size > prof) pila.removeAt(pila.size - 1)
            val padre = if (prof == 0) -1 else pila[prof - 1]
            vs.add(Vista(id, texto, padre, tocable, activo, editable, contrasena, clase))
            pila.add(vs.size - 1)
            return this
        }

        /** Un botón de la PAX: Android lo da «editable» (#btnContinuar, #btnCancelar, #btnNegative…). */
        fun boton(prof: Int, id: String, texto: String, activo: Boolean = true): Arbol =
            n(prof, id, texto, tocable = true, activo = activo, editable = true, clase = BOTON)

        /** Una caja de texto de verdad (#tvBusqueda, #etMontoAbono, #etContrasena…). */
        fun caja(prof: Int, id: String, texto: String, contrasena: Boolean = false): Arbol =
            n(prof, id, texto, tocable = true, editable = true, contrasena = contrasena, clase = CAJA)
    }

    private companion object {
        const val BOTON = "android.widget.Button"
        const val CAJA = "android.widget.EditText"
    }

    private val digitos = "0101086240084952"
    private val suCU = "CU: 1-1-8624-84952 "

    private fun busqueda(resultados: List<Pair<String, String>> = emptyList(), caja: String = "Nombre o C.U."): List<Vista> {
        val a = Arbol().n(0, "action_bar_root").n(1, "content").n(2, "clBusquedaContainer").n(3, "appBarBusqueda").n(4, "tbMain")
            .n(5, "btnAtras", tocable = true).n(5, "tvMainTitle", "Búsqueda de clientes").n(5, "btnMenu")
            .caja(3, "tvBusqueda", caja).n(3, "rvClientes")
        for ((cu, nombre) in resultados) {
            a.n(4, "cvInfoCliente", tocable = true).n(5, "civCliente").n(5, "tvNombreCliente", nombre).n(5, "tvCU", cu)
                .n(5, "tvRFC", "XAXX010101").n(5, "ivDetalleVisita")
        }
        return a.vs
    }

    private fun consultando() = Arbol().n(0, "content").n(1, "parentPanel").n(2, "topPanel").n(3, "title_template")
        .n(4, "alertTitle", "Atención").n(1, "customPanel").n(2, "custom").n(3, "body").n(4, "progress")
        .n(4, "message", "Consultando información\nEspere un momento...").vs

    private fun aviso(mensaje: String) = Arbol().n(0, "action_bar_root").n(1, "content").n(2, "parentPanel").n(3, "topPanel")
        .n(4, "title_template").n(5, "alertTitle", "Atención").n(3, "contentPanel").n(4, "scrollView").n(5, "message", mensaje)
        .n(3, "buttonPanel").n(4, "button1", "ACEPTAR", tocable = true, clase = BOTON).vs

    private fun bloqueo() = aviso("Por el momento no puedes recibir abonos de este cliente")
    private fun noSeEncontro() = aviso("No se encontro información con los datos porporcionados")

    private fun noPortafolio() = Arbol().n(0, "content").n(1, "", tocable = true).n(2, "ivIcn").n(2, "tvTitle", "Atención")
        .n(2, "tvMsg", "Lo sentimos! El cliente no pertenece a tu portafolio.").n(2, "clBotones")
        .boton(3, "btnNegative", "Cancelar").boton(3, "btnPositive", "Reintentar").vs

    /**
     * v552 · El aviso de que no tiene planes: los textos que vio el lector el 13-nov, en el diálogo de «no pertenece». v553:
     * así salió en la grabación del 8-dic (el mismo diálogo, #tvMsg, #btnNegative «Cancelar» y #btnPositive «Reintentar»).
     */
    private fun sinPlanesAviso() = Arbol().n(0, "content").n(1, "", tocable = true).n(2, "ivIcn").n(2, "tvTitle", "Atención")
        .n(2, "tvMsg", "Lo sentimos! El cliente no tiene planes de pago disponibles").n(2, "clBotones")
        .boton(3, "btnNegative", "Cancelar").boton(3, "btnPositive", "Reintentar").vs

    /**
     * v555 · El mismo diálogo que «no pertenece» con otro mensaje: el de los abonos del día salió al tocar «Planes de pago 2
     * disponibles» (grabación del 7-dic, app del banco 5090) y la detuvo más de 3 minutos.
     */
    private fun avisoCancelar(mensaje: String) = Arbol().n(0, "content").n(1, "", tocable = true).n(2, "ivIcn").n(2, "tvTitle", "Atención")
        .n(2, "tvMsg", mensaje).n(2, "clBotones")
        .boton(3, "btnNegative", "Cancelar").boton(3, "btnPositive", "Reintentar").vs

    private val abonosDelDia = "Durante el día se recibieron abonos del cliente. Por tal motivo no se puede ofrecer una alternativa " +
        "de pago hoy, pero si se pueden seguir recibiendo pagos."
    private fun abonosHoy() = avisoCancelar(abonosDelDia)

    /** v555 · Lo que dice el gestor: un aviso de la PAX que no está en la grabación (por su texto, del mismo diálogo). */
    private fun diasDePago() = avisoCancelar("El cliente tiene diferentes días de pago en sus pedidos.")

    /**
     * v555 · «No tienes conexión a internet» (grabación del 4 y 7-dic): al tocar «Planes de pago N disponibles»; se quitó
     * sola de 1 a 23 s después, al abrir los planes que descargó. Solo «Entendido».
     */
    private fun sinInternet() = Arbol().n(0, "content").n(1, "", tocable = true).n(2, "ivIcn")
        .n(2, "tvTitle", "No tienes conexión a internet")
        .n(2, "tvMsg", "Puedes ofrecer los planes que se descargaron. Cuando recuperes la señal, el estatus del plan se validará.")
        .n(2, "clBotones").boton(3, "btnPositive", "Entendido").vs

    private fun calculando() = Arbol().n(0, "content").n(1, "", tocable = true).n(2, "tvTitle", "Calculando la oferta")
        .n(2, "tvMsg", "Espera un momento.").vs

    private fun cabecera(titulo: String) = Arbol().n(0, "action_bar_root").n(1, "content").n(2, "clContent").n(3, "toolbar")
        .n(4, "appbarMain").n(5, "tbMain").n(6, "ivAtras", tocable = true).n(6, "tvMainTitle", titulo)
        .n(3, "fcHostContainer").n(4, "flContainer")

    /** v552 · `atraso`: lo que dice #tvAtraso (null = sin esa vista). */
    private fun sugerido(atraso: String? = "$900"): List<Vista> {
        val a = cabecera("Pago sugerido").n(5, "", tocable = true).n(6, "includeSugerido", tocable = true)
            .n(7, "llHeader").n(7, "tvTitle", "Pago sugerido").n(7, "tvMontoPago", "$1,000").n(7, "tvAtrasoTitle", "Atraso")
            .n(7, "tvMoratoriosTitle", "Moratorios")
        if (atraso != null) a.n(7, "tvAtraso", atraso)
        return a.n(7, "tvMoratorios", "$23")
            .boton(7, "buttonPagar", "Cobrar")
            .n(6, "tvSiguienteOpcion", "Pago requerido\nCobra $971", tocable = true)
            .n(6, "tvFinalizarCredito", "Pago para liquidar $12,345", tocable = true).vs
    }

    private fun requerido(titulo: String = "Pago requerido", tvTitle: String = "Pago requerido") = cabecera(titulo)
        .n(5, "includePagoRequerido", tocable = true).n(6, "llHeader").n(6, "tvTitle", tvTitle).n(6, "tvMontoPago", "$971")
        .boton(6, "buttonPagar", "Cobrar").n(6, "tvSiguienteOpcion", "Ir a Pago de otra cantidad", tocable = true)
        .n(6, "tvFinalizarCredito", "Pago para liquidar $12,345", tocable = true).vs

    private fun conPlan() = requerido("Plan de pago", "Pago requerido plan")

    private fun otraCantidad(planes: Int) = cabecera("Pago de otra cantidad").n(5, "", tocable = true).n(6, "clInstrucciones")
        .n(7, "tvInstrucciones", "Escribe la cantidad que va a abonar el cliente.").n(6, "clOtraCantidad")
        .n(7, "tvTipoCredito", "Celulares y computo").caja(7, "etMontoAbono", "Monto del abono")
        .boton(7, "btnContinuar", "Cobrar")
        .n(6, "tvSiguienteOpcion", "Planes de pago $planes disponibles", tocable = true)
        .n(6, "tvFinalizarCredito", "Pago para liquidar\nCobra $12,345", tocable = true).vs

    private fun planes(vararg nombres: String, continuarActivo: Boolean = true): List<Vista> {
        val a = cabecera("Planes de pago").n(5, "ivRibbon").n(5, "clInstrucciones").n(6, "tvOfrecerPlanes", "Es hora de ofrecer planes")
            .n(5, "clOpciones").n(6, "tvPlanesCliente", "Planes para el cliente").n(6, "rvOpcionesPlanes")
        nombres.forEachIndexed { i, nombre ->
            a.n(7, "clOpcionPlan", tocable = true)
            if (i == 0) a.n(8, "tvMejoprPlan", "El mejor plan")
            a.n(8, "tvNombrePlan", nombre).n(8, "ivRibbon")
        }
        return a.boton(5, "btnContinuar", "Continuar", activo = continuarActivo).vs
    }

    /**
     * v553 · «Planes de pago» con la lista vacía (grabación del 8-dic, app del banco 5090): la misma pantalla que la lista,
     * con #rvOpcionesPlanes sin ningún renglón y «Continuar» apagado.
     */
    private fun planesVacia() = planes(continuarActivo = false)

    private fun atraso() = cabecera("Planes de pago").n(5, "", tocable = true).n(6, "ivSadSqueare")
        .n(6, "tvExplicaProblema", "Explica el problema del atraso").n(6, "tvSaldoAtrasado", "Saldo atrasado")
        .n(6, "tvSaldoAtrasadoTotal", "$900").n(6, "tvPagoNecesario", "Pago sugerido para hoy\n\n$1,000")
        .boton(5, "btnContinuar", "Continuar").vs

    private fun oferta(inicial: String = "$700") = cabecera("Planes de pago").n(5, "flContentPlanes").n(6, "rvPlazos")
        .n(7, "clInfoPlan", tocable = true).n(8, "tvMejorPLan", "El mejor plan para CLIENTE UNO").n(8, "tvNombrePlan", "Regularizacion Especial")
        .n(8, "tvInicial", "Inicial").n(8, "tvSemanal", "Semanal").n(8, "tvPromocion", "Promoción")
        .n(8, "tvInicialValor", inicial).n(8, "tvSemanalValor", "$0").n(8, "tvPromocionValor", "$300")
        .n(8, "tvSemanasPlazo", "0 semanas").n(8, "tvTotalPlan", "$700")
        .boton(8, "btnFormalizar", "Formalizar plan").n(8, "tvCalcularOferta", "Calcular otra oferta", tocable = true)
        .boton(8, "btnSiguienteOpcion", "Siguiente opción")
        .n(6, "clCalculadora").n(7, "tvHeaderCalculadora", "Calcular otra oferta")
        .caja(7, "etPagoInicial", "$700").boton(7, "btnCalcular", "Calcular").vs

    private fun campanaEspecial() = cabecera("Campaña especial").n(5, "clContent").n(6, "clMensaje").n(7, "appCompatTextView35", "¡Tenemos algo para ti!")
        .n(6, "clBeneficios").n(7, "tvNombrePlan", "Regularización especial").n(7, "tvInstruccionesBeneficios", "Ofrece al cliente la campaña.")
        .boton(6, "btnContinuar", "Conocer el descuento").boton(6, "btnCancelar", "Ir a pago sugerido").vs

    /** v546 · Tiene un compromiso de pago: sale en lugar de Pago sugerido (grabación del 4-dic, lector v545). */
    private fun comprometido(conSugerido: Boolean = true): List<Vista> {
        val a = cabecera("Pago Comprometido").n(5, "", tocable = true).n(6, "clInstrucciones").n(7, "appCompatImageView9")
            .n(7, "tvInstrucciones", "Di: Te visito por el compromiso que acordamos hoy.")
            .n(6, "", tocable = true).n(7, "llHeader").n(7, "tvTitle", "Pago Comprometido").n(7, "tvMontoPago", "$500")
            .n(7, "divider").n(7, "tvFechaTitle", "Fecha").n(7, "tvHoraTitle", "Hora").n(7, "tvFecha", "Hoy")
            .n(7, "tvHora", "10:30 AM").boton(7, "buttonPagar", "Cobrar")
        if (conSugerido) a.n(6, "tvPagoSugerido", "Pago sugerido\nCobra $1,000", tocable = true)
        return a.n(6, "tvFinalizarCredito", "Pago para liquidar  $12,345", tocable = true).vs
    }

    /** v546 · Los avisos nuevos, tal cual (con el «puedieron» de la PAX). */
    private fun sinCobertura() = aviso("No se cuenta con cobertura para realizar la operación")
    private fun fueraDeRango() = aviso("El pago semanal debe de estar dentro del rango permitido")
    private fun sinPlazos() = aviso("No se puedieron consultar los plazos para el plan. Valida tu conexion a internet.")

    /** v546 · «Planes de pago» tras el aviso de rango: la calculadora, sin ningún plan. */
    private fun ofertaVacia() = cabecera("Planes de pago").n(5, "flContentPlanes").n(6, "rvPlazos").n(6, "layoutDots")
        .n(6, "tvCalcularOferta", "Calcular otra oferta", tocable = true).boton(6, "btnSiguienteOpcion", "Siguiente opción")
        .n(5, "clCalculadora").n(6, "bsCalculadora").n(7, "clHeaderBSB").n(8, "tvHeaderCalculadora", "Calcular otra oferta")
        .n(7, "tvPagoInicial", "Pago inicial").n(7, "tvPagoSemanal", "Pago semanal")
        .caja(7, "etPagoInicial", "$700").caja(7, "etPagoSemanal", "$100")
        .n(7, "tvRangoInicial", "De $500 hasta $900").n(7, "tvRangoSemanal", "De $50 hasta $150")
        .boton(7, "btnCalcular", "Calcular").vs

    private fun tablero() = Arbol().n(0, "action_bar_root").n(1, "content").n(2, "drawerLayout").n(3, "constraintLayout15")
        .n(4, "ivMenu", tocable = true).n(4, "tvTitle", "Menú principal").boton(3, "btnContinuar", "Ver ruta").vs

    private fun login() = Arbol().n(0, "action_bar_root").n(1, "content").n(2, "tvInicioSesion", "Inicio de sesión")
        .n(2, "tvContrasena", "Contraseña").caja(2, "etContrasena", "", contrasena = true)
        .n(2, "btnIniciarSesion", "Iniciar sesión", tocable = true, clase = BOTON).vs

    private fun i(vs: List<Vista>, id: String, texto: String? = null): Int =
        vs.indexOfFirst { it.id == id && (texto == null || it.texto == texto) }

    // ── El reloj del recorrido ───────────────────────────────────────

    private var t = 1_000_000L

    private fun paso(e: Estado, vs: List<Vista>, ms: Long = RecorridoPax.TICK_MS, app: Boolean = true): Pair<Estado, Accion> {
        t += ms
        return RecorridoPax.decidir(e, vs, t, app)
    }

    /** La misma pantalla, cada TICK_MS, hasta que haya algo que hacer (o `max` vueltas). */
    private fun hasta(e0: Estado, vs: List<Vista>, max: Int = 200, app: Boolean = true): Pair<Estado, Accion> {
        var e = e0
        repeat(max) {
            val (e2, a) = paso(e, vs, app = app)
            e = e2
            if (a.hacer != Hacer.ESPERAR) return e2 to a
        }
        return e to Accion(Hacer.ESPERAR)
    }

    private fun tocar(a: Accion, vs: List<Vista>, id: String, leer: Boolean = false) {
        assertEquals(Hacer.TOCAR, a.hacer)
        assertEquals(id, vs[a.indice].id)
        assertEquals(leer, a.leer)
        assertTrue("permitido: $id", RecorridoPax.permitido(vs, a.indice, digitos))
    }

    // ── Las pruebas ──────────────────────────────────────────────────

    @Test fun cadaPantallaSeReconoce() {
        assertEquals(Pantalla.BUSQUEDA, RecorridoPax.pantalla(busqueda()))
        assertEquals(Pantalla.BUSQUEDA, RecorridoPax.pantalla(busqueda(listOf(suCU to "CLIENTE UNO"), digitos)))
        assertEquals(Pantalla.CONSULTANDO, RecorridoPax.pantalla(consultando()))
        assertEquals(Pantalla.BLOQUEO, RecorridoPax.pantalla(bloqueo()))
        assertEquals(Pantalla.NO_ENCONTRADO, RecorridoPax.pantalla(noSeEncontro()))
        assertEquals(Pantalla.CU_INVALIDO, RecorridoPax.pantalla(aviso("Debes capturar un CU válido (Ej. 01-01-01234-1234).")))
        assertEquals(Pantalla.NO_PORTAFOLIO, RecorridoPax.pantalla(noPortafolio()))
        // v552 · El aviso de que no tiene planes (el mismo diálogo); sin su «Cancelar», no es ese.
        assertEquals(Pantalla.SIN_PLANES_AVISO, RecorridoPax.pantalla(sinPlanesAviso()))
        assertEquals("el aviso «no tiene planes de pago disponibles»", RecorridoPax.nombre(sinPlanesAviso()))
        assertEquals(Pantalla.OTRA, RecorridoPax.pantalla(sinPlanesAviso().filter { it.id != "btnNegative" }))
        assertEquals(Pantalla.CALCULANDO, RecorridoPax.pantalla(calculando()))
        assertEquals(Pantalla.SUGERIDO, RecorridoPax.pantalla(sugerido()))
        assertEquals(Pantalla.REQUERIDO, RecorridoPax.pantalla(requerido()))
        assertEquals(Pantalla.CON_PLAN, RecorridoPax.pantalla(conPlan()))
        assertEquals(Pantalla.OTRA_CANTIDAD, RecorridoPax.pantalla(otraCantidad(2)))
        assertEquals(Pantalla.PLANES, RecorridoPax.pantalla(planes("Regularizacion Especial", "Liquidacion Especial")))
        assertEquals(Pantalla.ATRASO, RecorridoPax.pantalla(atraso()))
        assertEquals(Pantalla.OFERTA, RecorridoPax.pantalla(oferta()))
        assertEquals(Pantalla.CAMPANA_ESPECIAL, RecorridoPax.pantalla(campanaEspecial()))
        assertEquals(Pantalla.TABLERO, RecorridoPax.pantalla(tablero()))
        assertEquals(Pantalla.CONTRASENA, RecorridoPax.pantalla(login()))
        // v546 · Grabación del 4-dic con el lector v545 (app del banco 5090).
        assertEquals(Pantalla.COMPROMETIDO, RecorridoPax.pantalla(comprometido()))
        assertEquals(Pantalla.OTRA, RecorridoPax.pantalla(comprometido(conSugerido = false)))
        assertEquals("Pago Comprometido", RecorridoPax.nombre(comprometido(conSugerido = false)))
        assertEquals(Pantalla.SIN_COBERTURA, RecorridoPax.pantalla(sinCobertura()))
        assertEquals(Pantalla.FUERA_DE_RANGO, RecorridoPax.pantalla(fueraDeRango()))
        assertEquals(Pantalla.FUERA_DE_RANGO, RecorridoPax.pantalla(aviso("El pago inicial debe de estar dentro del rango permitido")))
        assertEquals(Pantalla.SIN_PLAZOS, RecorridoPax.pantalla(sinPlazos()))
        assertEquals(Pantalla.SIN_PLAZOS, RecorridoPax.pantalla(aviso("No se pudieron consultar los plazos para el plan.")))
        assertEquals(Pantalla.OFERTA_VACIA, RecorridoPax.pantalla(ofertaVacia()))
        // v553 · La lista vacía (grabación del 8-dic), con su nombre; sin la lista, no se sabe qué es.
        assertEquals(Pantalla.PLANES_VACIA, RecorridoPax.pantalla(planesVacia()))
        assertEquals(Pantalla.PLANES_VACIA, RecorridoPax.pantalla(planes()))
        assertEquals("Planes de pago sin ningún plan", RecorridoPax.nombre(planesVacia()))
        val sinLista = planesVacia().filter { it.id != "rvOpcionesPlanes" }
        assertEquals(Pantalla.OTRA, RecorridoPax.pantalla(sinLista))
        assertEquals("Planes de pago", RecorridoPax.nombre(sinLista))
        // Otro aviso con ACEPTAR (el de la ruta, el de la versión nueva) no es ninguno de los de la lista. v555: se nombra con
        // lo que dice, para que el gestor sepa qué dijo la PAX.
        assertEquals(Pantalla.OTRA, RecorridoPax.pantalla(aviso("Se actualizó correctamente el orden de visita.")))
        assertEquals("el aviso «Se actualizó correctamente el orden de visita»", RecorridoPax.nombre(aviso("Se actualizó correctamente el orden de visita.")))
        assertEquals(Pantalla.OTRA, RecorridoPax.pantalla(aviso("Hay una nueva versión disponible\n Versión: 5091")))
        assertEquals("el aviso «Hay una nueva versión disponible Versión: 5091»", RecorridoPax.nombre(aviso("Hay una nueva versión disponible\n Versión: 5091")))
        assertEquals(Pantalla.OTRA, RecorridoPax.pantalla(emptyList()))
        // v555 · El diálogo de «no pertenece» con otro mensaje (los abonos del día, el 7-dic; el de los días de pago): AVISO,
        // con lo que dice. Sin su «Cancelar», no es ese: una que no conoce, también con lo que dice.
        assertTrue(RecorridoPax.CERRAR_AVISOS)
        assertEquals(Pantalla.AVISO, RecorridoPax.pantalla(abonosHoy()))
        assertEquals("el aviso «${abonosDelDia.removeSuffix(".")}»", RecorridoPax.nombre(abonosHoy()))
        assertEquals(Pantalla.AVISO, RecorridoPax.pantalla(diasDePago()))
        assertEquals("el aviso «El cliente tiene diferentes días de pago en sus pedidos»", RecorridoPax.nombre(diasDePago()))
        val sinCancelar = abonosHoy().filter { it.id != "btnNegative" }
        assertEquals(Pantalla.OTRA, RecorridoPax.pantalla(sinCancelar))
        assertEquals("el aviso «${abonosDelDia.removeSuffix(".")}»", RecorridoPax.nombre(sinCancelar))
        assertEquals(Pantalla.OTRA, RecorridoPax.pantalla(avisoCancelar("")))
        assertEquals("una pantalla que no conozco", RecorridoPax.nombre(avisoCancelar("")))
        // Los suyos siguen siendo los suyos.
        assertEquals(Pantalla.NO_PORTAFOLIO, RecorridoPax.pantalla(avisoCancelar("Lo sentimos! El cliente no pertenece a tu portafolio.")))
        assertEquals(Pantalla.SIN_PLANES_AVISO, RecorridoPax.pantalla(avisoCancelar("Lo sentimos! El cliente no tiene planes de pago disponibles")))
        // v555 · «No tienes conexión a internet»: se espera (con su «Entendido» y sin «Cancelar»).
        assertTrue(RecorridoPax.ESPERAR_SIN_INTERNET)
        assertEquals(Pantalla.SIN_INTERNET, RecorridoPax.pantalla(sinInternet()))
        assertEquals("el aviso «No tienes conexión a internet»", RecorridoPax.nombre(sinInternet()))
        // El mensaje del aviso: en un renglón, sin el punto final, con tope; sin texto, null.
        assertEquals("Uno dos", RecorridoPax.mensajeDeAviso(avisoCancelar("  Uno\n dos. ")))
        assertEquals("Por el momento no puedes recibir abonos de este cliente", RecorridoPax.mensajeDeAviso(bloqueo()))
        assertEquals(160, RecorridoPax.mensajeDeAviso(avisoCancelar("x".repeat(400)))!!.length)
        assertNull(RecorridoPax.mensajeDeAviso(avisoCancelar(" ")))
        assertNull(RecorridoPax.mensajeDeAviso(sugerido()))
        // Los nombres: de la lista de títulos conocidos, nunca un título cualquiera (puede ser un nombre).
        assertEquals("Menú principal", RecorridoPax.nombre(tablero()))
        assertEquals("una pantalla que no conozco", RecorridoPax.nombre(cabecera("CLIENTE UNO").vs))
        assertEquals("tvCU", RecorridoPax.idCorto("com.bancoazteca.cobranzamovil:id/tvCU"))
        assertEquals("", RecorridoPax.idCorto(null))
    }

    @Test fun elCUDeLosResultados() {
        assertEquals(listOf(1L, 1L, 8624L, 84952L), RecorridoPax.partes(digitos))
        assertEquals("1-1-8624-84952", RecorridoPax.comoEnLaPax("#01-01-08624-0084952"))
        assertTrue(RecorridoPax.esSuCU(suCU, digitos))
        // Con sus ceros, como en otras pantallas del banco, también.
        assertTrue(RecorridoPax.esSuCU("01-01-08624-0084952", digitos))
        // Otro folio, otra sucursal, otro canal: no.
        assertFalse(RecorridoPax.esSuCU("CU: 1-1-8624-84953 ", digitos))
        assertFalse(RecorridoPax.esSuCU("CU: 1-1-8625-84952 ", digitos))
        assertFalse(RecorridoPax.esSuCU("CU: 1-15-8624-84952 ", digitos))
        assertFalse(RecorridoPax.esSuCU("CU: 1-1-8624 ", digitos))
        // Un número que no trae 16 dígitos no se puede comprobar: nunca coincide.
        assertNull(RecorridoPax.partes("12345"))
        assertFalse(RecorridoPax.esSuCU("CU: 1-2-3-45 ", "12345"))

        val dos = busqueda(listOf("CU: 1-1-8624-84953 " to "CLIENTE DOS", suCU to "CLIENTE UNO"), digitos)
        val suyas = RecorridoPax.suyas(dos, digitos)
        assertEquals(1, suyas.size)
        assertEquals("CLIENTE UNO", RecorridoPax.textoDe(dos, suyas[0]).split(" CU:")[0])
        assertEquals(2, RecorridoPax.suyas(busqueda(listOf(suCU to "CLIENTE UNO", suCU to "CLIENTE UNO"), digitos), digitos).size)
        assertTrue(RecorridoPax.suyas(busqueda(), digitos).isEmpty())
    }

    @Test fun soloSeTocaLoDeLaLista() {
        val p = { vs: List<Vista>, id: String, texto: String? -> RecorridoPax.permitido(vs, i(vs, id, texto), digitos) }
        val res = busqueda(listOf("CU: 1-1-8624-84953 " to "CLIENTE DOS", suCU to "CLIENTE UNO"), digitos)
        val tarjetas = res.indices.filter { res[it].id == "cvInfoCliente" }
        assertFalse(RecorridoPax.permitido(res, tarjetas[0], digitos))
        assertTrue(RecorridoPax.permitido(res, tarjetas[1], digitos))
        assertFalse("la caja no se toca: se escribe", p(res, "tvBusqueda", null))
        assertFalse("nunca el atrás de la app", p(res, "btnAtras", null))
        // Dos resultados con su C.U.: ninguno.
        val dobles = busqueda(listOf(suCU to "CLIENTE UNO", suCU to "CLIENTE UNO"), digitos)
        assertFalse(dobles.indices.any { dobles[it].id == "cvInfoCliente" && RecorridoPax.permitido(dobles, it, digitos) })

        assertTrue(p(sugerido(), "tvSiguienteOpcion", null))
        assertFalse("Cobrar en Pago sugerido", p(sugerido(), "buttonPagar", null))
        assertFalse("Pago para liquidar", p(sugerido(), "tvFinalizarCredito", null))
        assertTrue(p(requerido(), "tvSiguienteOpcion", null))
        assertFalse("Cobrar en Pago requerido", p(requerido(), "buttonPagar", null))
        assertFalse("con plan no se toca nada", p(conPlan(), "tvSiguienteOpcion", null))
        assertTrue(p(otraCantidad(2), "tvSiguienteOpcion", null))
        // v552 · Con 0 planes también se toca (Angel, 9-dic); sin poder leer cuántos, nunca.
        assertTrue(RecorridoPax.TOCAR_CERO_PLANES)
        assertTrue("con 0 planes también se toca", p(otraCantidad(0), "tvSiguienteOpcion", null))
        val sinCuantos = otraCantidad(2).map { if (it.id == "tvSiguienteOpcion") it.copy(texto = "Planes de pago") else it }
        assertFalse("sin saber cuántos planes", p(sinCuantos, "tvSiguienteOpcion", null))
        // v552 · El aviso de que no tiene planes: solo su «Cancelar»; «Reintentar», nunca.
        val sp = sinPlanesAviso()
        assertEquals(listOf(i(sp, "btnNegative")), sp.indices.filter { RecorridoPax.permitido(sp, it, digitos) })
        assertFalse("Reintentar", p(sp, "btnPositive", null))
        assertFalse("btnContinuar dice Cobrar en Pago de otra cantidad", p(otraCantidad(2), "btnContinuar", null))
        assertFalse("ninguna cantidad", p(otraCantidad(2), "etMontoAbono", null))
        val pl = planes("Liquidacion Especial", "Regularizacion Especial")
        assertTrue(pl.indices.filter { pl[it].id == "clOpcionPlan" }.all { RecorridoPax.permitido(pl, it, digitos) })
        assertTrue(p(pl, "btnContinuar", null))
        assertTrue(p(atraso(), "btnContinuar", null))
        val of = oferta()
        assertFalse("Formalizar plan", p(of, "btnFormalizar", null))
        assertFalse("Calcular otra oferta", p(of, "tvCalcularOferta", null))
        assertFalse("Siguiente opción", p(of, "btnSiguienteOpcion", null))
        assertFalse("la calculadora", p(of, "btnCalcular", null))
        assertFalse("la oferta no se toca", of.indices.any { RecorridoPax.permitido(of, it, digitos) })
        assertTrue(p(campanaEspecial(), "btnCancelar", null))
        assertFalse("Conocer el descuento", p(campanaEspecial(), "btnContinuar", null))
        assertTrue(p(bloqueo(), "button1", null))
        assertTrue(p(noSeEncontro(), "button1", null))
        assertFalse("ACEPTAR de otro aviso", p(aviso("Se actualizó correctamente el orden de visita."), "button1", null))
        assertTrue(p(noPortafolio(), "btnNegative", null))
        assertFalse("Reintentar", p(noPortafolio(), "btnPositive", null))
        assertFalse("el tablero", tablero().indices.any { RecorridoPax.permitido(tablero(), it, digitos) })
        assertFalse("la contraseña", login().indices.any { RecorridoPax.permitido(login(), it, digitos) })
        assertFalse(RecorridoPax.permitido(sugerido(), -1, digitos))
        assertFalse(RecorridoPax.permitido(sugerido(), 999, digitos))

        // «Cobrar» nunca, aunque el id sea uno de la lista y la pantalla la de siempre.
        val trampaPlanes = planes("Regularizacion Especial").map { if (it.id == "btnContinuar") it.copy(texto = "Cobrar") else it }
        assertFalse(p(trampaPlanes, "btnContinuar", null))
        val trampaSugerido = sugerido().map { if (it.id == "tvSiguienteOpcion") it.copy(texto = "Cobrar $971") else it }
        assertFalse(p(trampaSugerido, "tvSiguienteOpcion", null))
        val trampaAtraso = atraso().map { if (it.id == "btnContinuar") it.copy(texto = "Formalizar plan") else it }
        assertFalse(p(trampaAtraso, "btnContinuar", null))
        val trampaBloqueo = bloqueo().map { if (it.id == "button1") it.copy(texto = "Reintentar") else it }
        assertFalse(p(trampaBloqueo, "button1", null))
        // Lo que solo para PROHIBIDAS: un renglón permitido por su id que trae «Cobrar» o «Formalizar» adentro.
        val planCobrar = Arbol().n(0, "x").n(1, "tvMainTitle", "Planes de pago").n(1, "clOpcionPlan", tocable = true)
            .n(2, "tvNombrePlan", "Regularizacion Especial").n(2, "btnPagar", "Cobrar", tocable = true).vs
        assertEquals(Pantalla.PLANES, RecorridoPax.pantalla(planCobrar))
        assertFalse(p(planCobrar, "clOpcionPlan", null))
        val tarjetaFormalizar = busqueda(listOf(suCU to "CLIENTE UNO"), digitos).toMutableList()
        tarjetaFormalizar.add(Vista("btnFormalizar", "Formalizar plan", tarjetaFormalizar.indexOfFirst { it.id == "cvInfoCliente" }, tocable = true))
        assertFalse(p(tarjetaFormalizar, "cvInfoCliente", null))

        // v546 · «Pago Comprometido»: solo «Pago sugerido Cobra $…»; nunca «Cobrar», «Pago para liquidar» ni el atrás de la app.
        val co = comprometido()
        assertTrue(p(co, "tvPagoSugerido", null))
        assertFalse("Cobrar en Pago Comprometido", p(co, "buttonPagar", null))
        assertFalse("Pago para liquidar", p(co, "tvFinalizarCredito", null))
        assertFalse("nunca el atrás de la app", p(co, "ivAtras", null))
        assertEquals(listOf(i(co, "tvPagoSugerido")), co.indices.filter { RecorridoPax.permitido(co, it, digitos) })
        val trampaComprometido = co.map { if (it.id == "tvPagoSugerido") it.copy(texto = "Pago sugerido · Cobrar") else it }
        assertFalse(p(trampaComprometido, "tvPagoSugerido", null))
        // Los tres avisos: su «ACEPTAR»; la oferta vacía, nada (la calculadora tampoco).
        for (a in listOf(sinCobertura(), fueraDeRango(), sinPlazos())) assertTrue(p(a, "button1", null))
        val ov = ofertaVacia()
        assertFalse("la oferta vacía no se toca", ov.indices.any { RecorridoPax.permitido(ov, it, digitos) })
        // v553 · La lista vacía: nada, ni su «Continuar» (viene apagado; prendido, tampoco).
        for (pv in listOf(planesVacia(), planes())) {
            assertFalse("la lista vacía no se toca", pv.indices.any { RecorridoPax.permitido(pv, it, digitos) })
        }
        // v555 · Un aviso del diálogo de «no pertenece» con otro mensaje: solo su «Cancelar»; «Reintentar», nunca.
        for (av in listOf(abonosHoy(), diasDePago())) {
            assertEquals(listOf(i(av, "btnNegative")), av.indices.filter { RecorridoPax.permitido(av, it, digitos) })
            assertFalse("Reintentar", p(av, "btnPositive", null))
        }
        // Sin «Cancelar» (el mismo diálogo, otro botón): nada.
        val otroBoton = abonosHoy().map { if (it.id == "btnNegative") it.copy(texto = "Aceptar") else it }
        assertFalse(otroBoton.indices.any { RecorridoPax.permitido(otroBoton, it, digitos) })
        // Con «Aceptar» en lugar de «Reintentar», ese no; y un segundo #btnNegative que no dice «Cancelar», tampoco.
        val conAceptar = abonosHoy().map { if (it.id == "btnPositive") it.copy(texto = "Aceptar") else it }
        assertEquals(Pantalla.AVISO, RecorridoPax.pantalla(conAceptar))
        assertEquals(listOf(i(conAceptar, "btnNegative")), conAceptar.indices.filter { RecorridoPax.permitido(conAceptar, it, digitos) })
        val dosNegativos = abonosHoy() + Vista(
            "btnNegative", "Aceptar", abonosHoy().indexOfFirst { it.id == "clBotones" }, tocable = true, editable = true, clase = BOTON,
        )
        assertEquals(Pantalla.AVISO, RecorridoPax.pantalla(dosNegativos))
        assertTrue(RecorridoPax.permitido(dosNegativos, i(dosNegativos, "btnNegative", "Cancelar"), digitos))
        assertFalse(RecorridoPax.permitido(dosNegativos, dosNegativos.size - 1, digitos))
        // v555 · «No tienes conexión a internet»: nada, ni su «Entendido» (se quita sola).
        val si = sinInternet()
        assertFalse("sin internet no se toca", si.indices.any { RecorridoPax.permitido(si, it, digitos) })
    }

    /**
     * v544 · Android da «editables» los botones de la PAX: #btnContinuar, #btnCancelar, #btnNegative…, todos con
     * la clase Button (grabación del 4-dic con el lector v543; un toque largo en «Continuar» abrió «Autocompletar»).
     * La v543 no tocaba nada editable y se detenía en «Planes de pago» con todo cliente que tenía planes.
     */
    @Test fun losBotonesDeLaPaxSeAnuncianEditables() {
        val pl = planes("Liquidacion Inmediata", "Regularizacion inmediata")
        val cont = i(pl, "btnContinuar")
        assertTrue(pl[cont].editable)
        assertFalse(RecorridoPax.esCaja(pl[cont]))
        assertTrue(RecorridoPax.permitido(pl, cont, digitos))
        assertTrue(RecorridoPax.permitido(atraso(), i(atraso(), "btnContinuar"), digitos))
        assertTrue(RecorridoPax.permitido(campanaEspecial(), i(campanaEspecial(), "btnCancelar"), digitos))
        assertTrue(RecorridoPax.permitido(noPortafolio(), i(noPortafolio(), "btnNegative"), digitos))
        // Una caja de texto, nunca: ni con el id y el texto de un botón de la lista.
        val trampa = pl.map { if (it.id == "btnContinuar") it.copy(clase = CAJA) else it }
        assertTrue(RecorridoPax.esCaja(trampa[cont]))
        assertFalse(RecorridoPax.permitido(trampa, cont, digitos))
        // Editable sin clase (no se sabe qué es): tampoco.
        val sinClase = pl.map { if (it.id == "btnContinuar") it.copy(clase = "") else it }
        assertFalse(RecorridoPax.permitido(sinClase, cont, digitos))
        // El botón de los avisos no se anuncia editable; las cajas de la PAX siguen siendo cajas.
        assertFalse(RecorridoPax.esCaja(bloqueo()[i(bloqueo(), "button1")]))
        assertTrue(RecorridoPax.esCaja(busqueda()[i(busqueda(), "tvBusqueda")]))
        assertTrue(RecorridoPax.esCaja(otraCantidad(2)[i(otraCantidad(2), "etMontoAbono")]))
        assertTrue(RecorridoPax.esCaja(oferta()[i(oferta(), "etPagoInicial")]))
        // Lo prohibido sigue prohibido aunque ahora los botones se puedan tocar.
        assertFalse(RecorridoPax.permitido(oferta(), i(oferta(), "btnFormalizar"), digitos))
        assertFalse(RecorridoPax.permitido(campanaEspecial(), i(campanaEspecial(), "btnContinuar"), digitos))
        assertFalse(RecorridoPax.permitido(noPortafolio(), i(noPortafolio(), "btnPositive"), digitos))
        assertFalse(RecorridoPax.permitido(sugerido(), i(sugerido(), "buttonPagar"), digitos))
    }

    /** v544 · «Debes capturar un CU válido»: la PAX no le puso los guiones al número. Se detiene y lo dice. */
    @Test fun elAvisoDelCUInvalido() {
        val malo = aviso("Debes capturar un CU válido (Ej. 01-01-01234-1234).")
        assertEquals(Pantalla.CU_INVALIDO, RecorridoPax.pantalla(malo))
        assertEquals("el aviso «Debes capturar un CU válido»", RecorridoPax.nombre(malo))
        assertFalse("su ACEPTAR no está en la lista", RecorridoPax.permitido(malo, i(malo, "button1"), digitos))
        var e = RecorridoPax.empezar(digitos, t)
        e = hasta(e, busqueda()).first
        val a = hasta(e, malo).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertEquals(RecorridoPax.CU_INVALIDO, a.m)
    }

    @Test fun quePlanEscoge() {
        val a = planes("Liquidacion Especial", "Regularizacion Legendaria")
        assertEquals("tvNombrePlan", a[a.indexOfFirst { it.texto == "Regularizacion Legendaria" }].id)
        assertTrue(RecorridoPax.textoDe(a, RecorridoPax.planAElegir(a)).contains("Regularizacion Legendaria"))
        val b = planes("Liquidacion Especial", "Pago en partes")
        assertTrue(RecorridoPax.textoDe(b, RecorridoPax.planAElegir(b)).contains("Liquidacion Especial"))
        assertEquals(-1, RecorridoPax.planAElegir(sugerido()))
        assertEquals(2, RecorridoPax.planesDisponibles(otraCantidad(2)))
        assertEquals(0, RecorridoPax.planesDisponibles(otraCantidad(0)))
        assertNull(RecorridoPax.planesDisponibles(sugerido()))
        assertTrue(RecorridoPax.ofertaCompleta(oferta()))
        assertFalse(RecorridoPax.ofertaCompleta(oferta(inicial = "")))
    }

    /** Del número a la oferta y de regreso, como Angel el 4-dic. */
    @Test fun elRecorridoCompleto() {
        var e = RecorridoPax.empezar(digitos, t)
        var a: Accion

        val vacia = busqueda()
        hasta(e, vacia).let { e = it.first; a = it.second }
        assertEquals(Hacer.ESCRIBIR, a.hacer)
        assertEquals("tvBusqueda", vacia[a.indice].id)

        hasta(e, consultando(), max = 4).let { e = it.first; assertEquals(Hacer.ESPERAR, it.second.hacer) }
        val res = busqueda(listOf("CU: 1-1-8624-84953 " to "CLIENTE DOS", suCU to "CLIENTE UNO"), digitos)
        hasta(e, res).let { e = it.first; a = it.second }
        tocar(a, res, "cvInfoCliente")
        assertTrue(RecorridoPax.textoDe(res, a.indice).contains("CLIENTE UNO"))

        hasta(e, consultando(), max = 10).let { e = it.first; assertEquals(Hacer.ESPERAR, it.second.hacer) }
        hasta(e, sugerido()).let { e = it.first; a = it.second }
        tocar(a, sugerido(), "tvSiguienteOpcion", leer = true)
        hasta(e, requerido()).let { e = it.first; a = it.second }
        tocar(a, requerido(), "tvSiguienteOpcion", leer = true)
        hasta(e, otraCantidad(2)).let { e = it.first; a = it.second }
        tocar(a, otraCantidad(2), "tvSiguienteOpcion")
        hasta(e, consultando(), max = 4).let { e = it.first }
        val pl = planes("Regularizacion Especial", "Liquidacion Especial")
        hasta(e, pl).let { e = it.first; a = it.second }
        tocar(a, pl, "clOpcionPlan")
        assertTrue(RecorridoPax.textoDe(pl, a.indice).contains("Regularizacion"))
        // La pausa y «Continuar».
        val tElegido = t
        hasta(e, pl).let { e = it.first; a = it.second }
        assertTrue(t - tElegido >= RecorridoPax.PAUSA_PLAN_MS)
        tocar(a, pl, "btnContinuar")
        hasta(e, atraso()).let { e = it.first; a = it.second }
        tocar(a, atraso(), "btnContinuar", leer = true)
        hasta(e, calculando(), max = 4).let { e = it.first; assertEquals(Hacer.ESPERAR, it.second.hacer) }
        hasta(e, oferta()).let { e = it.first; a = it.second }
        // La oferta se lee y empieza el regreso.
        assertEquals(Hacer.ATRAS, a.hacer)
        assertTrue(a.leer)
        assertEquals(Fin.OFERTA, e.fin)

        // De regreso, como en la grabación: el atraso, la lista (tras «Consultando»), otra cantidad, sugerido.
        for (vs in listOf(atraso(), planes("Regularizacion Especial"), otraCantidad(2), sugerido())) {
            hasta(e, consultando(), max = 2).let { e = it.first }
            hasta(e, vs).let { e = it.first; a = it.second }
            assertEquals(Hacer.ATRAS, a.hacer)
            assertFalse(a.leer)
        }
        assertEquals(5, e.atras)
        hasta(e, res).let { e = it.first; a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.OFERTA, a.fin)
        assertFalse(e.esp)
        assertTrue(a.m.isNotBlank())
    }

    /** v552 · Abre al cliente hasta tocar «Planes de pago 0 disponibles» (leyéndola antes): queda esperando lo que salga. */
    private fun alTocarCero(): Estado {
        var e = alAbrir()
        var a: Accion
        e = hasta(e, sugerido()).first
        e = hasta(e, requerido()).first
        hasta(e, otraCantidad(0)).let { e = it.first; a = it.second }
        tocar(a, otraCantidad(0), "tvSiguienteOpcion", leer = true)
        assertTrue(e.ceroPlanes)
        assertEquals(RecorridoPax.Paso.PLANES, e.paso)
        return e
    }

    /**
     * v552 · Angel (9-dic): «si dice 0 campañas necesito que aún así presione el botón». Con «Planes de pago 0
     * disponibles» se lee la pantalla (con 0 ya es «sin campaña») y se toca el renglón. Lo que salga: «no pertenece a tu
     * portafolio» (como el 4-dic: «Cancelar»; el celular lo borra), el aviso de que no tiene planes («Cancelar» y sin
     * campaña), la lista de planes (sigue como siempre) o nada (otra vez a los REINTENTO_MS y, si sigue igual, sin campaña).
     */
    @Test fun conCeroPlanesSeTocaDeTodosModos() {
        val lista = busqueda(listOf(suCU to "CLIENTE UNO"), digitos)
        var e: Estado
        var a: Accion

        // «no pertenece a tu portafolio» después de «Consultando información» (el 4-dic): «Cancelar», nunca «Reintentar».
        e = alTocarCero()
        hasta(e, consultando(), max = 10).let { e = it.first; assertEquals(Hacer.ESPERAR, it.second.hacer) }
        hasta(e, noPortafolio()).let { e = it.first; a = it.second }
        tocar(a, noPortafolio(), "btnNegative")
        assertEquals(Fin.NO_PORTAFOLIO, e.fin)
        // Al cerrarlo vuelve a «Pago de otra cantidad», todavía con 0: de regreso, sin tocarla otra vez.
        for (vs in listOf(otraCantidad(0), requerido(), sugerido())) {
            hasta(e, vs).let { e = it.first; a = it.second }
            assertEquals(Hacer.ATRAS, a.hacer)
        }
        hasta(e, lista).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.NO_PORTAFOLIO, a.fin)
        assertEquals(RecorridoPax.textoFin(Fin.NO_PORTAFOLIO, false), a.m)

        // El aviso de que no tiene planes: se lee, «Cancelar» y sin campaña.
        e = alTocarCero()
        hasta(e, consultando(), max = 10).let { e = it.first }
        hasta(e, sinPlanesAviso()).let { e = it.first; a = it.second }
        tocar(a, sinPlanesAviso(), "btnNegative", leer = true)
        assertEquals(Fin.SIN_PLANES, e.fin)
        for (vs in listOf(otraCantidad(0), requerido(), sugerido())) {
            hasta(e, vs).let { e = it.first; a = it.second }
            assertEquals(Hacer.ATRAS, a.hacer)
            assertFalse(a.leer)
        }
        hasta(e, lista).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.SIN_PLANES, a.fin)
        assertEquals(RecorridoPax.textoFin(Fin.SIN_PLANES, false), a.m)
        // El aviso no se cerró con «Cancelar»: otra vez, pero no antes de REINTENTO_MS.
        e = hasta(alTocarCero(), sinPlanesAviso()).let { tocar(it.second, sinPlanesAviso(), "btnNegative", leer = true); it.first }
        val cancelado = t
        hasta(e, sinPlanesAviso()).let { e = it.first; a = it.second }
        tocar(a, sinPlanesAviso(), "btnNegative")
        assertTrue(t - cancelado >= RecorridoPax.REINTENTO_MS)
        assertEquals(Fin.SIN_PLANES, e.fin)

        // La lista de planes (el 0 ya no era cierto): sigue como siempre.
        e = alTocarCero()
        val pl = planes("Regularizacion Especial", "Liquidacion Especial")
        hasta(e, pl).let { e = it.first; a = it.second }
        tocar(a, pl, "clOpcionPlan")
        assertEquals(RecorridoPax.Paso.ELEGIR, e.paso)

        // Nada: otra vez a los REINTENTO_MS (leyéndola), una sola; si sigue igual, sin campaña y de regreso (no se detiene).
        e = alTocarCero()
        val tocado = t
        hasta(e, otraCantidad(0)).let { e = it.first; a = it.second }
        tocar(a, otraCantidad(0), "tvSiguienteOpcion", leer = true)
        assertTrue(t - tocado >= RecorridoPax.REINTENTO_MS)
        val otraVez = t
        hasta(e, otraCantidad(0)).let { e = it.first; a = it.second }
        assertEquals(Hacer.ATRAS, a.hacer)
        assertTrue(a.leer)
        assertTrue(t - otraVez > RecorridoPax.PANTALLA_MS)
        assertEquals(RecorridoPax.Paso.REGRESO, e.paso)
        assertEquals(Fin.SIN_PLANES, e.fin)
        hasta(e, requerido()).let { e = it.first; a = it.second }
        assertEquals(Hacer.ATRAS, a.hacer)
        hasta(e, lista).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.SIN_PLANES, a.fin)

        // Otra pantalla después de tocarlo: se detiene sin tocar nada, como siempre.
        a = hasta(alTocarCero(), tablero()).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertEquals("La PAX quedó en «Menú principal» en el paso «abrir los planes».", a.m)
    }

    /**
     * v553 · Angel (9-dic): «No funciona, se traba» (grabación del 8-dic con el lector v552, app del banco 5090). Tras tocar
     * «Planes de pago 0 disponibles», la PAX abrió «Planes de pago» con la lista vacía, sin ningún aviso, y la revisión se
     * detuvo ahí (no conocía esa pantalla); con el mismo cliente, al cerrar «no pertenece» con «Cancelar» salió la misma, y
     * se detuvo de regreso (sin borrarlo). Ahora: tras tocar el 0, si se queda ESTABLE_MS, sin campaña y de regreso; de
     * regreso, «atrás» también ahí. Con planes y la lista vacía se sigue deteniendo, con su nombre.
     */
    @Test fun laListaVaciaNoLaTraba() {
        val lista = busqueda(listOf(suCU to "CLIENTE UNO"), digitos)
        assertTrue(RecorridoPax.RECONOCER_PLANES_VACIA)
        var e: Estado
        var a: Accion

        // Tras tocar el 0, «Consultando información» y la lista vacía, sin aviso: espera ESTABLE_MS y «atrás», sin tocar nada
        // ni leerla (el 0 ya se leyó al tocarlo). Sin campaña, de regreso como siempre.
        e = alTocarCero()
        hasta(e, consultando(), max = 6).let { e = it.first; assertEquals(Hacer.ESPERAR, it.second.hacer) }
        val llego = t + RecorridoPax.TICK_MS
        hasta(e, planesVacia()).let { e = it.first; a = it.second }
        assertEquals(Hacer.ATRAS, a.hacer)
        assertFalse(a.leer)
        assertTrue(t - llego >= RecorridoPax.ESTABLE_MS)
        assertEquals(RecorridoPax.Paso.REGRESO, e.paso)
        assertEquals(Fin.SIN_PLANES, e.fin)
        for (vs in listOf(otraCantidad(0), requerido(), sugerido())) {
            hasta(e, vs).let { e = it.first; a = it.second }
            assertEquals(Hacer.ATRAS, a.hacer)
            assertFalse(a.leer)
        }
        hasta(e, lista).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.SIN_PLANES, a.fin)
        assertEquals(RecorridoPax.textoFin(Fin.SIN_PLANES, false), a.m)

        // El «atrás» no se tomó: otra vez, no antes de REINTENTO_MS.
        e = hasta(alTocarCero(), planesVacia()).let { assertEquals(Hacer.ATRAS, it.second.hacer); it.first }
        val primero = t
        hasta(e, planesVacia()).let { e = it.first; a = it.second }
        assertEquals(Hacer.ATRAS, a.hacer)
        assertTrue(t - primero >= RecorridoPax.REINTENTO_MS)
        assertEquals(2, e.atras)

        // La lista o un aviso llegan antes de ESTABLE_MS: mandan ellos.
        val pl = planes("Regularizacion Especial", "Liquidacion Especial")
        e = hasta(alTocarCero(), planesVacia(), max = 2).let { assertEquals(Hacer.ESPERAR, it.second.hacer); it.first }
        hasta(e, pl).let { e = it.first; a = it.second }
        tocar(a, pl, "clOpcionPlan")
        assertEquals(RecorridoPax.Paso.ELEGIR, e.paso)
        e = hasta(alTocarCero(), planesVacia(), max = 2).first
        hasta(e, noPortafolio()).let { e = it.first; a = it.second }
        tocar(a, noPortafolio(), "btnNegative")
        assertEquals(Fin.NO_PORTAFOLIO, e.fin)

        // «no pertenece», «Cancelar» y la lista vacía (como el 8-dic): «atrás» también ahí, y termina «no pertenece» (el
        // celular lo borra).
        e = alTocarCero()
        hasta(e, consultando(), max = 6).let { e = it.first }
        hasta(e, noPortafolio()).let { e = it.first; a = it.second }
        tocar(a, noPortafolio(), "btnNegative")
        for (vs in listOf(planesVacia(), otraCantidad(0), requerido(), sugerido())) {
            hasta(e, vs).let { e = it.first; a = it.second }
            assertEquals(Hacer.ATRAS, a.hacer)
            assertFalse(a.leer)
        }
        hasta(e, lista).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.NO_PORTAFOLIO, a.fin)
        assertEquals(RecorridoPax.textoFin(Fin.NO_PORTAFOLIO, false), a.m)

        // El aviso de que no tiene planes, «Cancelar» y la lista vacía (así salió a mano el 8-dic): igual, sin campaña.
        e = alTocarCero()
        hasta(e, sinPlanesAviso()).let { e = it.first; a = it.second }
        tocar(a, sinPlanesAviso(), "btnNegative", leer = true)
        for (vs in listOf(planesVacia(), otraCantidad(0), requerido(), sugerido())) {
            hasta(e, vs).let { e = it.first; a = it.second }
            assertEquals(Hacer.ATRAS, a.hacer)
        }
        hasta(e, lista).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.SIN_PLANES, a.fin)

        // Con planes y la lista vacía (la PAX dijo que tenía): se detiene sin tocar nada, ahora con su nombre.
        e = alAbrir()
        e = hasta(e, sugerido()).first
        e = hasta(e, requerido()).first
        hasta(e, otraCantidad(2)).let { e = it.first; a = it.second }
        tocar(a, otraCantidad(2), "tvSiguienteOpcion")
        assertFalse(e.ceroPlanes)
        val antes = t + RecorridoPax.TICK_MS
        a = hasta(e, planesVacia()).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertTrue(t - antes >= RecorridoPax.ESTABLE_MS)
        assertEquals("La PAX quedó en «Planes de pago sin ningún plan» en el paso «abrir los planes».", a.m)
    }

    /**
     * v552 · Angel (9-dic): «si su atraso es 0 que no vaya hasta planes, que siga con el próximo cliente». En Pago sugerido,
     * con «Atraso $0» se lee la pantalla (sus cifras van al cliente) y de regreso, «al corriente». Sin cifra que leer, o con
     * centavos, sigue hasta los planes como siempre.
     */
    @Test fun conAtrasoEnCeroNoAbreLosPlanes() {
        val lista = busqueda(listOf(suCU to "CLIENTE UNO"), digitos)
        assertTrue(RecorridoPax.AL_CORRIENTE_SIN_PLANES)
        var e = alAbrir()
        var a: Accion
        hasta(e, sugerido(atraso = "$0")).let { e = it.first; a = it.second }
        assertEquals(Hacer.ATRAS, a.hacer)
        assertTrue("se lee: sus cifras van al cliente", a.leer)
        assertEquals(RecorridoPax.Paso.REGRESO, e.paso)
        assertEquals(Fin.AL_CORRIENTE, e.fin)
        hasta(e, lista).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.AL_CORRIENTE, a.fin)
        assertEquals("Su atraso está en $0: no abrí sus planes.", a.m)
        assertEquals("al_corriente", Fin.AL_CORRIENTE.clave)

        // Con «Campaña especial»: lo dice, para que la revise a mano.
        e = alAbrir()
        hasta(e, campanaEspecial()).let { e = it.first; a = it.second }
        tocar(a, campanaEspecial(), "btnCancelar")
        hasta(e, sugerido(atraso = "$0.00")).let { e = it.first; a = it.second }
        assertEquals(Hacer.ATRAS, a.hacer)
        assertEquals(Fin.AL_CORRIENTE, e.fin)
        hasta(e, campanaEspecial()).let { e = it.first; a = it.second }
        assertEquals(Hacer.ATRAS, a.hacer)
        hasta(e, lista).let { a = it.second }
        assertEquals("Su atraso está en $0: no abrí sus planes. Tenía «Campaña especial»: revísala a mano.", a.m)

        // Desde «Pago Comprometido»: igual, y de regreso por ella.
        e = alAbrir()
        hasta(e, comprometido()).let { e = it.first; a = it.second }
        tocar(a, comprometido(), "tvPagoSugerido")
        hasta(e, sugerido(atraso = "$0")).let { e = it.first; a = it.second }
        assertEquals(Fin.AL_CORRIENTE, e.fin)
        hasta(e, comprometido()).let { e = it.first; a = it.second }
        assertEquals(Hacer.ATRAS, a.hacer)
        hasta(e, lista).let { a = it.second }
        assertEquals(Fin.AL_CORRIENTE, a.fin)

        // Con atraso, con centavos o sin la cifra: hasta los planes, como siempre.
        for (atraso in listOf("$900", "$0.40", "$1,000", "", null)) {
            val vs = sugerido(atraso = atraso)
            hasta(alAbrir(), vs).let { e = it.first; a = it.second }
            tocar(a, vs, "tvSiguienteOpcion", leer = true)
            assertEquals(RecorridoPax.Paso.REQUERIDO, e.paso)
            assertNull(e.fin)
        }
        assertTrue(RecorridoPax.sinAtraso(sugerido(atraso = "$0")))
        assertTrue(RecorridoPax.sinAtraso(sugerido(atraso = "$ 0.00")))
        assertFalse(RecorridoPax.sinAtraso(sugerido(atraso = "$0.40")))
        assertFalse(RecorridoPax.sinAtraso(sugerido(atraso = "$10")))
        assertFalse(RecorridoPax.sinAtraso(sugerido(atraso = "0 días")))
        assertFalse(RecorridoPax.sinAtraso(sugerido(atraso = null)))
        assertFalse(RecorridoPax.sinAtraso(requerido()))
    }

    /** Busca, toca su resultado y queda esperando lo que abra. */
    private fun alAbrir(): Estado {
        var e = RecorridoPax.empezar(digitos, t)
        e = hasta(e, busqueda()).first
        e = hasta(e, consultando(), max = 3).first
        val (e2, a) = hasta(e, busqueda(listOf(suCU to "CLIENTE UNO"), digitos))
        assertEquals(Hacer.TOCAR, a.hacer)
        return hasta(e2, consultando(), max = 3).first
    }

    @Test fun losAvisosYLasOtrasSalidas() {
        // Bloqueo: ACEPTAR y otra vez su resultado (v545; elAvisoDeAbonosSeReintenta).
        var e = alAbrir()
        var a: Accion
        hasta(e, bloqueo()).let { e = it.first; a = it.second }
        tocar(a, bloqueo(), "button1")
        assertEquals(RecorridoPax.Paso.OTRA_VEZ, e.paso)
        hasta(e, busqueda(listOf(suCU to "CLIENTE UNO"), digitos)).let { a = it.second }
        tocar(a, busqueda(listOf(suCU to "CLIENTE UNO"), digitos), "cvInfoCliente")

        // Ya tiene un plan: no se toca nada, «atrás».
        e = alAbrir()
        hasta(e, conPlan()).let { e = it.first; a = it.second }
        assertEquals(Hacer.ATRAS, a.hacer)
        hasta(e, busqueda(listOf(suCU to "CLIENTE UNO"), digitos)).let { a = it.second }
        assertEquals(Fin.CON_PLAN, a.fin)

        // «Campaña especial»: «Ir a pago sugerido», marcada, y sigue hasta la oferta.
        e = alAbrir()
        hasta(e, campanaEspecial()).let { e = it.first; a = it.second }
        tocar(a, campanaEspecial(), "btnCancelar")
        assertTrue(e.esp)
        hasta(e, consultando(), max = 3).let { e = it.first }
        hasta(e, sugerido()).let { e = it.first; a = it.second }
        tocar(a, sugerido(), "tvSiguienteOpcion", leer = true)

        // «no pertenece a tu portafolio», en cualquier paso: «Cancelar», nunca «Reintentar».
        hasta(e, noPortafolio()).let { e = it.first; a = it.second }
        tocar(a, noPortafolio(), "btnNegative")
        assertEquals(Fin.NO_PORTAFOLIO, e.fin)
        hasta(e, sugerido()).let { e = it.first; a = it.second }
        assertEquals(Hacer.ATRAS, a.hacer)
        hasta(e, busqueda(), max = 10).let { a = it.second }
        assertEquals(Fin.NO_PORTAFOLIO, a.fin)
        assertTrue(RecorridoPax.textoFin(Fin.OFERTA, true).contains("Campaña especial"))
    }

    /**
     * v545 · El aviso «no puedes recibir abonos» (Angel, 4-dic: «que reintente unas 4 veces»): «ACEPTAR», una pausa en
     * «Búsqueda de clientes» y otra vez su resultado, hasta REINTENTOS_BLOQUEO veces; luego, bloqueado con cuántas.
     */
    @Test fun elAvisoDeAbonosSeReintenta() {
        val lista = busqueda(listOf(suCU to "CLIENTE UNO"), digitos)

        /** Desde el aviso: «ACEPTAR», la pausa y su resultado otra vez; queda esperando lo que abra. */
        fun otraVez(e0: Estado): Estado {
            var (e, a) = hasta(e0, bloqueo())
            tocar(a, bloqueo(), "button1")
            assertEquals(RecorridoPax.Paso.OTRA_VEZ, e.paso)
            val aceptado = t
            hasta(e, lista).let { e = it.first; a = it.second }
            tocar(a, lista, "cvInfoCliente")
            assertTrue("la pausa antes de tocarlo otra vez", t - aceptado >= RecorridoPax.PAUSA_OTRA_VEZ_MS)
            assertEquals(RecorridoPax.Paso.ABRIR, e.paso)
            return hasta(e, consultando(), max = 3).first
        }

        // Abre al tercer intento: sigue como siempre.
        var e = otraVez(otraVez(alAbrir()))
        assertEquals(2, e.bloqueos)
        var a: Accion
        hasta(e, sugerido()).let { e = it.first; a = it.second }
        tocar(a, sugerido(), "tvSiguienteOpcion", leer = true)

        // Nunca abre: 4 reintentos y, al quinto aviso, bloqueado con cuántas veces.
        assertEquals(4, RecorridoPax.REINTENTOS_BLOQUEO)
        e = alAbrir()
        repeat(RecorridoPax.REINTENTOS_BLOQUEO) { e = otraVez(e) }
        assertEquals(4, e.bloqueos)
        hasta(e, bloqueo()).let { e = it.first; a = it.second }
        tocar(a, bloqueo(), "button1")
        assertEquals(RecorridoPax.Paso.REGRESO, e.paso)
        assertEquals(Fin.BLOQUEADO, e.fin)
        hasta(e, lista).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.BLOQUEADO, a.fin)
        assertEquals("La PAX no deja recibirle abonos por el momento: lo intenté 5 veces.", a.m)

        // Al cuarto intento sale «no pertenece a tu portafolio»: es eso.
        e = otraVez(otraVez(otraVez(alAbrir())))
        hasta(e, noPortafolio()).let { e = it.first; a = it.second }
        tocar(a, noPortafolio(), "btnNegative")
        hasta(e, lista, max = 10).let { a = it.second }
        assertEquals(Fin.NO_PORTAFOLIO, a.fin)

        // El aviso no se cerró con «ACEPTAR»: otra vez «ACEPTAR», pero no antes de REINTENTO_MS.
        hasta(alAbrir(), bloqueo()).let { e = it.first; a = it.second }
        tocar(a, bloqueo(), "button1")
        val aceptado = t
        hasta(e, bloqueo()).let { e = it.first; a = it.second }
        tocar(a, bloqueo(), "button1")
        assertTrue(t - aceptado >= RecorridoPax.REINTENTO_MS)
        assertEquals(RecorridoPax.Paso.OTRA_VEZ, e.paso)
        assertEquals(1, e.bloqueos)

        // Su resultado ya no está en la lista: se detiene sin tocar nada.
        hasta(alAbrir(), bloqueo()).let { e = it.first; a = it.second }
        tocar(a, bloqueo(), "button1")
        hasta(e, busqueda()).let { a = it.second }
        assertEquals(Hacer.DETENER, a.hacer)
        assertEquals(RecorridoPax.SIN_RESULTADO_OTRA_VEZ, a.m)

        // Con una sola vez (REINTENTOS_BLOQUEO = 0, la v544), el texto de siempre.
        assertEquals(RecorridoPax.textoFin(Fin.BLOQUEADO, false), RecorridoPax.textoBloqueado(1))
    }

    /** v546 · Abre al cliente y llega hasta tocar «Continuar» en la explicación del atraso: queda esperando la oferta. */
    private fun alCalcular(): Estado {
        var e = alAbrir()
        var a: Accion
        e = hasta(e, sugerido()).first
        e = hasta(e, requerido()).first
        hasta(e, otraCantidad(2)).let { e = it.first; a = it.second }
        tocar(a, otraCantidad(2), "tvSiguienteOpcion")
        val pl = planes("Regularizacion Especial", "Liquidacion Especial")
        e = hasta(e, pl).first
        hasta(e, pl).let { e = it.first; a = it.second }
        tocar(a, pl, "btnContinuar")
        hasta(e, atraso()).let { e = it.first; a = it.second }
        tocar(a, atraso(), "btnContinuar", leer = true)
        assertEquals(RecorridoPax.Paso.OFERTA, e.paso)
        return e
    }

    /**
     * v546 · «Pago Comprometido» sale en lugar de Pago sugerido (el cliente tiene un compromiso de pago; grabación del
     * 4-dic, se detenía ahí cada vez): como Angel, «Pago sugerido Cobra $…» y sigue como siempre; de regreso, «atrás»
     * también ahí.
     */
    @Test fun elPagoComprometido() {
        var e = alAbrir()
        var a: Accion
        hasta(e, comprometido()).let { e = it.first; a = it.second }
        tocar(a, comprometido(), "tvPagoSugerido")
        assertEquals(RecorridoPax.Paso.ABRIR, e.paso)
        hasta(e, consultando(), max = 3).let { e = it.first }
        hasta(e, sugerido()).let { e = it.first; a = it.second }
        tocar(a, sugerido(), "tvSiguienteOpcion", leer = true)
        hasta(e, requerido()).let { e = it.first; a = it.second }
        tocar(a, requerido(), "tvSiguienteOpcion", leer = true)
        // v552 · Con 0 planes se toca (conCeroPlanesSeTocaDeTodosModos): aquí sale el aviso de que no tiene planes.
        hasta(e, otraCantidad(0)).let { e = it.first; a = it.second }
        tocar(a, otraCantidad(0), "tvSiguienteOpcion", leer = true)
        hasta(e, sinPlanesAviso()).let { e = it.first; a = it.second }
        tocar(a, sinPlanesAviso(), "btnNegative", leer = true)
        assertEquals(Fin.SIN_PLANES, e.fin)
        // De regreso, como lo hizo Angel: Pago de otra cantidad, Pago sugerido, «Pago Comprometido» y Búsqueda de clientes.
        for (vs in listOf(otraCantidad(0), sugerido(), comprometido())) {
            hasta(e, vs).let { e = it.first; a = it.second }
            assertEquals(Hacer.ATRAS, a.hacer)
        }
        hasta(e, busqueda(listOf(suCU to "CLIENTE UNO"), digitos)).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.SIN_PLANES, a.fin)

        // No tomó el toque: otra vez a los REINTENTO_MS, una sola.
        hasta(alAbrir(), comprometido()).let { e = it.first; a = it.second }
        val tocado = t
        hasta(e, comprometido()).let { e = it.first; a = it.second }
        tocar(a, comprometido(), "tvPagoSugerido")
        assertTrue(t - tocado >= RecorridoPax.REINTENTO_MS)
        a = hasta(e, comprometido()).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertTrue(a.m, a.m.startsWith("La PAX no pasó de «Pago Comprometido» en 15 s"))

        // Sin «Pago sugerido» no es la que conoce: se detiene sin tocar nada.
        a = hasta(alAbrir(), comprometido(conSugerido = false)).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertEquals("La PAX quedó en «Pago Comprometido» en el paso «abrir al cliente».", a.m)
    }

    /**
     * v546 · «No se cuenta con cobertura para realizar la operación» al abrirlo (grabación del 4-dic: tras dos avisos de
     * abonos; a los 90 s abrió): como el de abonos, en los mismos REINTENTOS_BLOQUEO. Si es el último, de regreso y se
     * detiene en «Búsqueda de clientes» con lo que dijo la PAX (sin cobertura, el siguiente tampoco abriría).
     */
    @Test fun elAvisoDeCobertura() {
        val lista = busqueda(listOf(suCU to "CLIENTE UNO"), digitos)
        var e = alAbrir()
        var a: Accion
        // Una vez: «ACEPTAR», la pausa y otra vez su resultado; abre y sigue como siempre.
        hasta(e, sinCobertura()).let { e = it.first; a = it.second }
        tocar(a, sinCobertura(), "button1")
        assertEquals(RecorridoPax.Paso.OTRA_VEZ, e.paso)
        assertEquals(1, e.bloqueos)
        val aceptado = t
        hasta(e, lista).let { e = it.first; a = it.second }
        tocar(a, lista, "cvInfoCliente")
        assertTrue(t - aceptado >= RecorridoPax.PAUSA_OTRA_VEZ_MS)
        hasta(e, consultando(), max = 3).let { e = it.first }
        hasta(e, sugerido()).let { e = it.first; a = it.second }
        tocar(a, sugerido(), "tvSiguienteOpcion", leer = true)

        // Los de abonos y los de cobertura cuentan en los mismos 4 reintentos.
        e = alAbrir()
        for (vs in listOf(bloqueo(), bloqueo(), sinCobertura(), bloqueo())) {
            hasta(e, vs).let { e = it.first; a = it.second }
            tocar(a, vs, "button1")
            assertEquals(RecorridoPax.Paso.OTRA_VEZ, e.paso)
            hasta(e, lista).let { e = it.first; a = it.second }
            tocar(a, lista, "cvInfoCliente")
            e = hasta(e, consultando(), max = 3).first
        }
        assertEquals(4, e.bloqueos)
        // El quinto es el de cobertura: «ACEPTAR», de regreso, y se detiene en Búsqueda con lo que dijo la PAX.
        hasta(e, sinCobertura()).let { e = it.first; a = it.second }
        tocar(a, sinCobertura(), "button1")
        assertEquals(RecorridoPax.Paso.REGRESO, e.paso)
        hasta(e, lista).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.DETENIDO, a.fin)
        assertEquals(
            "La PAX dijo «No se cuenta con cobertura para realizar la operación» en el paso «abrir al cliente» (lo intenté 5 veces). " +
                "Toca «Seguir» para intentarlo otra vez.",
            a.m,
        )
        // El celular no le agrega «Iba en el paso «regresar…»»: ya dice en cuál salió.
        assertEquals(a.m, RevisionCampanas.conPaso(a.m, RecorridoPax.Paso.REGRESO.nombre))

        // El aviso no se cerró con «ACEPTAR»: otra vez, pero no antes de REINTENTO_MS, y sin contarlo.
        hasta(alAbrir(), sinCobertura()).let { e = it.first; a = it.second }
        tocar(a, sinCobertura(), "button1")
        val primero = t
        hasta(e, sinCobertura()).let { e = it.first; a = it.second }
        tocar(a, sinCobertura(), "button1")
        assertTrue(t - primero >= RecorridoPax.REINTENTO_MS)
        assertEquals(RecorridoPax.Paso.OTRA_VEZ, e.paso)
        assertEquals(1, e.bloqueos)
    }

    /**
     * v546 · «El pago semanal debe de estar dentro del rango permitido» al calcular la oferta (grabación del 4-dic:
     * las 4 veces que se le pidió a un cliente): «ACEPTAR», de regreso por la oferta vacía y termina «sin oferta»
     * con lo que dijo la PAX; la vuelta sigue con el siguiente.
     */
    @Test fun laOfertaQueLaPaxNoCalcula() {
        var e = alCalcular()
        var a: Accion
        hasta(e, calculando(), max = 4).let { e = it.first; assertEquals(Hacer.ESPERAR, it.second.hacer) }
        hasta(e, fueraDeRango()).let { e = it.first; a = it.second }
        tocar(a, fueraDeRango(), "button1")
        assertEquals(RecorridoPax.Paso.REGRESO, e.paso)
        assertEquals(Fin.SIN_OFERTA, e.fin)
        // De regreso: la oferta vacía, el atraso, la lista (tras «Consultando»), otra cantidad y sugerido.
        for (vs in listOf(ofertaVacia(), atraso(), planes("Regularizacion Especial"), otraCantidad(2), sugerido())) {
            hasta(e, consultando(), max = 2).let { e = it.first }
            hasta(e, vs).let { e = it.first; a = it.second }
            assertEquals(Hacer.ATRAS, a.hacer)
            assertFalse(a.leer)
        }
        hasta(e, busqueda(listOf(suCU to "CLIENTE UNO"), digitos)).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.SIN_OFERTA, a.fin)
        assertEquals("La PAX no calculó su oferta: dijo «El pago semanal debe de estar dentro del rango permitido».", a.m)

        // Con otras palabras («El pago inicial…»), lo que dijo, tal cual; sin texto, el de la grabación.
        val inicial = aviso("El pago inicial debe de estar dentro del rango permitido.")
        hasta(hasta(alCalcular(), calculando(), max = 4).first, inicial).let { e = it.first; a = it.second }
        tocar(a, inicial, "button1")
        a = hasta(e, busqueda()).second
        assertEquals("La PAX no calculó su oferta: dijo «El pago inicial debe de estar dentro del rango permitido».", a.m)
        assertEquals(RecorridoPax.fueraDeRango(RecorridoPax.FUERA_DE_RANGO_PAX), RecorridoPax.fueraDeRango(" "))

        // La oferta vacía en el camino de ida no es la oferta: no se lee ni se da por leída.
        a = hasta(alCalcular(), ofertaVacia()).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertEquals("La PAX quedó en «la oferta sin calcular» en el paso «abrir la oferta».", a.m)
    }

    /**
     * v546 · «No se puedieron consultar los plazos para el plan» al calcular la oferta (grabación del 4-dic: Angel tocó
     * «ACEPTAR» y otra vez «Continuar», y salió la oferta): eso mismo, hasta REINTENTOS_BLOQUEO veces; si sigue, de
     * regreso y se detiene con lo que dijo la PAX.
     */
    @Test fun elAvisoDePlazos() {
        var e = alCalcular()
        var a: Accion
        hasta(e, calculando(), max = 4).let { e = it.first }
        hasta(e, sinPlazos()).let { e = it.first; a = it.second }
        tocar(a, sinPlazos(), "button1")
        assertEquals(RecorridoPax.Paso.ATRASO, e.paso)
        assertEquals(1, e.plazos)
        hasta(e, atraso()).let { e = it.first; a = it.second }
        tocar(a, atraso(), "btnContinuar", leer = true)
        hasta(e, calculando(), max = 4).let { e = it.first }
        hasta(e, oferta()).let { e = it.first; a = it.second }
        assertEquals(Hacer.ATRAS, a.hacer)
        assertTrue(a.leer)
        assertEquals(Fin.OFERTA, e.fin)

        // Siempre el mismo aviso: 4 veces más «Continuar» y, al quinto, de regreso y se detiene en Búsqueda.
        e = alCalcular()
        repeat(RecorridoPax.REINTENTOS_BLOQUEO) {
            e = hasta(e, calculando(), max = 4).first
            hasta(e, sinPlazos()).let { e = it.first; a = it.second }
            tocar(a, sinPlazos(), "button1")
            hasta(e, atraso()).let { e = it.first; a = it.second }
            tocar(a, atraso(), "btnContinuar", leer = true)
        }
        assertEquals(4, e.plazos)
        hasta(e, sinPlazos()).let { e = it.first; a = it.second }
        tocar(a, sinPlazos(), "button1")
        assertEquals(RecorridoPax.Paso.REGRESO, e.paso)
        for (vs in listOf(atraso(), planes("Regularizacion Especial"), otraCantidad(2), sugerido())) {
            hasta(e, vs).let { e = it.first; a = it.second }
            assertEquals(Hacer.ATRAS, a.hacer)
        }
        hasta(e, busqueda(listOf(suCU to "CLIENTE UNO"), digitos)).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.DETENIDO, a.fin)
        assertEquals(
            "La PAX dijo «No se puedieron consultar los plazos para el plan. Valida tu conexion a internet» en el paso «abrir la oferta» " +
                "(lo intenté 5 veces). Toca «Seguir» para intentarlo otra vez.",
            a.m,
        )

        // El aviso no se cerró con «ACEPTAR»: otra vez a los REINTENTO_MS, sin contarlo.
        e = hasta(alCalcular(), calculando(), max = 4).first
        hasta(e, sinPlazos()).let { e = it.first; a = it.second }
        tocar(a, sinPlazos(), "button1")
        val aceptado = t
        hasta(e, sinPlazos()).let { e = it.first; a = it.second }
        tocar(a, sinPlazos(), "button1")
        assertTrue(t - aceptado >= RecorridoPax.REINTENTO_MS)
        assertEquals(1, e.plazos)
        assertEquals(RecorridoPax.Paso.ATRASO, e.paso)
    }

    /** v555 · Abre al cliente hasta tocar «Planes de pago 2 disponibles»: queda esperando lo que salga. */
    private fun alTocarPlanes(): Estado {
        var e = alAbrir()
        var a: Accion
        e = hasta(e, sugerido()).first
        e = hasta(e, requerido()).first
        hasta(e, otraCantidad(2)).let { e = it.first; a = it.second }
        tocar(a, otraCantidad(2), "tvSiguienteOpcion")
        assertFalse(e.ceroPlanes)
        assertEquals(RecorridoPax.Paso.PLANES, e.paso)
        return e
    }

    /**
     * v555 · Angel (9-dic): «Hay más pantallas que no detecta y hace que se detenga, por ejemplo la que dice el cliente tiene
     * diferentes días de pago en sus pedidos». El 7-dic, al tocar «Planes de pago 2 disponibles», la PAX contestó con el
     * diálogo de «no pertenece» y otro mensaje («Durante el día se recibieron abonos del cliente…») y la revisión se quedó
     * ahí más de 3 minutos. Ahora: «Cancelar» (nunca «Reintentar»), de regreso y «sin oferta» con lo que dijo la PAX; la
     * vuelta sigue con el siguiente. El de los días de pago no está en la grabación: si es de ese diálogo, igual.
     */
    @Test fun losAvisosConCancelarNoLaDetienen() {
        val lista = busqueda(listOf(suCU to "CLIENTE UNO"), digitos)
        val abonos = "La PAX no calculó su oferta: dijo «${abonosDelDia.removeSuffix(".")}»."
        val dias = "La PAX no calculó su oferta: dijo «El cliente tiene diferentes días de pago en sus pedidos»."
        var e: Estado
        var a: Accion

        // Como el 7-dic: «Consultando información», el aviso, «Cancelar» y la lista vacía; de regreso hasta Búsqueda.
        e = alTocarPlanes()
        hasta(e, consultando(), max = 6).let { e = it.first; assertEquals(Hacer.ESPERAR, it.second.hacer) }
        hasta(e, abonosHoy()).let { e = it.first; a = it.second }
        tocar(a, abonosHoy(), "btnNegative")
        assertEquals(RecorridoPax.Paso.REGRESO, e.paso)
        assertEquals(Fin.SIN_OFERTA, e.fin)
        for (vs in listOf(planesVacia(), otraCantidad(2), requerido(), sugerido())) {
            hasta(e, vs).let { e = it.first; a = it.second }
            assertEquals(Hacer.ATRAS, a.hacer)
            assertFalse(a.leer)
        }
        hasta(e, lista).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.SIN_OFERTA, a.fin)
        assertEquals(abonos, a.m)

        // Volvió a salir sobre la lista vacía (así el 7-dic): «Cancelar» otra vez, y sigue de regreso con lo mismo.
        e = hasta(alTocarPlanes(), abonosHoy()).let { tocar(it.second, abonosHoy(), "btnNegative"); it.first }
        hasta(e, planesVacia()).let { e = it.first; assertEquals(Hacer.ATRAS, it.second.hacer) }
        hasta(e, abonosHoy()).let { e = it.first; a = it.second }
        tocar(a, abonosHoy(), "btnNegative")
        for (vs in listOf(planesVacia(), otraCantidad(2), requerido(), sugerido())) {
            hasta(e, vs).let { e = it.first; a = it.second }
            assertEquals(Hacer.ATRAS, a.hacer)
        }
        hasta(e, lista).let { a = it.second }
        assertEquals(Fin.SIN_OFERTA, a.fin)
        assertEquals(abonos, a.m)

        // El aviso no se cerró con «Cancelar»: otra vez, pero no antes de REINTENTO_MS.
        e = hasta(alTocarPlanes(), abonosHoy()).let { tocar(it.second, abonosHoy(), "btnNegative"); it.first }
        val cancelado = t
        hasta(e, abonosHoy()).let { e = it.first; a = it.second }
        tocar(a, abonosHoy(), "btnNegative")
        assertTrue(t - cancelado >= RecorridoPax.REINTENTO_MS)
        assertEquals(Fin.SIN_OFERTA, e.fin)

        // El de los días de pago (lo dice el gestor; no está en la grabación), al abrir los planes: igual, con lo que dice.
        e = alTocarPlanes()
        hasta(e, diasDePago()).let { e = it.first; a = it.second }
        tocar(a, diasDePago(), "btnNegative")
        for (vs in listOf(otraCantidad(2), requerido(), sugerido())) {
            hasta(e, vs).let { e = it.first; a = it.second }
            assertEquals(Hacer.ATRAS, a.hacer)
        }
        hasta(e, lista).let { a = it.second }
        assertEquals(Fin.SIN_OFERTA, a.fin)
        assertEquals(dias, a.m)

        // Al abrir al cliente: igual.
        hasta(alAbrir(), diasDePago()).let { e = it.first; a = it.second }
        tocar(a, diasDePago(), "btnNegative")
        assertEquals(Fin.SIN_OFERTA, e.fin)
        hasta(e, lista).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(dias, a.m)

        // Al elegir el plan: igual.
        val pl = planes("Regularizacion Especial", "Liquidacion Especial")
        e = alTocarPlanes()
        hasta(e, pl).let { e = it.first; a = it.second }
        tocar(a, pl, "clOpcionPlan")
        assertEquals(RecorridoPax.Paso.ELEGIR, e.paso)
        hasta(e, diasDePago()).let { e = it.first; a = it.second }
        tocar(a, diasDePago(), "btnNegative")
        assertEquals(Fin.SIN_OFERTA, e.fin)
        hasta(e, pl).let { e = it.first; assertEquals(Hacer.ATRAS, it.second.hacer) }

        // Recién tocado «Planes de pago 0 disponibles» (ya se leyó): «sin campaña», como el aviso de que no tiene planes.
        e = alTocarCero()
        hasta(e, consultando(), max = 6).let { e = it.first }
        hasta(e, diasDePago()).let { e = it.first; a = it.second }
        tocar(a, diasDePago(), "btnNegative")
        assertEquals(Fin.SIN_PLANES, e.fin)
        for (vs in listOf(otraCantidad(0), requerido(), sugerido())) {
            hasta(e, vs).let { e = it.first; a = it.second }
            assertEquals(Hacer.ATRAS, a.hacer)
            assertFalse(a.leer)
        }
        hasta(e, lista).let { a = it.second }
        assertEquals(Fin.SIN_PLANES, a.fin)
        assertEquals(RecorridoPax.textoFin(Fin.SIN_PLANES, false), a.m)

        // Tras el 0 salió la lista (el 0 ya no era cierto) y el aviso llega al elegir el plan: «sin oferta», con lo que dice.
        e = alTocarCero()
        hasta(e, pl).let { e = it.first; a = it.second }
        tocar(a, pl, "clOpcionPlan")
        hasta(e, diasDePago()).let { e = it.first; a = it.second }
        tocar(a, diasDePago(), "btnNegative")
        assertEquals(Fin.SIN_OFERTA, e.fin)
        assertEquals(dias, e.mensaje)

        // Sin mensaje que citar, el de siempre (sin #tvMsg no es este aviso).
        assertEquals(RecorridoPax.textoFin(Fin.SIN_OFERTA, false), RecorridoPax.sinOferta(null))
        assertEquals(RecorridoPax.textoFin(Fin.SIN_OFERTA, false), RecorridoPax.sinOferta("  "))
    }

    /**
     * v555 · «No tienes conexión a internet» al tocar «Planes de pago N disponibles» (grabación del 4 y 7-dic): se quitó sola
     * de 1 a 23 s después, al abrir los planes que descargó. Se espera como «Consultando información» (no cuenta para los
     * 15 s del paso) y no se toca, ni su «Entendido». Sin fin, se detiene a los 45 s con su nombre.
     */
    @Test fun sinInternetSeEspera() {
        var e: Estado
        var a: Accion
        val pl = planes("Regularizacion Especial", "Liquidacion Especial")

        // 23 s con el aviso (más que los 15 s del paso) y abre los planes: sigue como siempre.
        e = alTocarPlanes()
        val llego = t
        while (t - llego < 23_000L) {
            paso(e, sinInternet()).let { e = it.first; assertEquals(Hacer.ESPERAR, it.second.hacer) }
        }
        hasta(e, pl).let { e = it.first; a = it.second }
        tocar(a, pl, "clOpcionPlan")
        assertEquals(RecorridoPax.Paso.ELEGIR, e.paso)

        // Sin fin: se detiene a los CONSULTA_MS, sin tocar nada, con su nombre y el paso.
        e = alTocarPlanes()
        val desde = t
        a = hasta(e, sinInternet(), max = 400).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertTrue(t - desde > RecorridoPax.CONSULTA_MS)
        assertEquals("La PAX se quedó en «el aviso «No tienes conexión a internet»» más de 45 s (paso «abrir los planes»).", a.m)

        // De regreso, también se espera.
        e = hasta(alTocarPlanes(), abonosHoy()).let { tocar(it.second, abonosHoy(), "btnNegative"); it.first }
        hasta(e, sinInternet(), max = 20).let { e = it.first; assertEquals(Hacer.ESPERAR, it.second.hacer) }
        hasta(e, planesVacia()).let { e = it.first; assertEquals(Hacer.ATRAS, it.second.hacer) }
    }

    @Test fun noEncontradoSinTocar() {
        // El aviso de la PAX: ACEPTAR.
        var e = RecorridoPax.empezar(digitos, t)
        var a: Accion
        e = hasta(e, busqueda()).first
        hasta(e, noSeEncontro()).let { e = it.first; a = it.second }
        tocar(a, noSeEncontro(), "button1")
        hasta(e, busqueda()).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.NO_ENCONTRADO, a.fin)

        // Salieron resultados, ninguno con su C.U.: sin tocar.
        e = RecorridoPax.empezar(digitos, t)
        e = hasta(e, busqueda(listOf("CU: 9-9-9999-99999 " to "CLIENTE VIEJO"))).first
        hasta(e, busqueda(listOf("CU: 1-1-8624-84953 " to "CLIENTE DOS"), digitos)).let { a = it.second }
        assertEquals(Hacer.TERMINAR, a.hacer)
        assertEquals(Fin.NO_ENCONTRADO, a.fin)
        assertEquals(RecorridoPax.NO_SALIO, a.m)

        // Dos con su C.U.: ninguno.
        e = RecorridoPax.empezar(digitos, t)
        e = hasta(e, busqueda()).first
        hasta(e, busqueda(listOf(suCU to "CLIENTE UNO", suCU to "CLIENTE UNO"), digitos)).let { a = it.second }
        assertEquals(Fin.NO_ENCONTRADO, a.fin)
        assertEquals(RecorridoPax.VARIOS_RESULTADOS, a.m)

        // La lista no cambió en 15 s: la PAX no buscó; se detiene.
        e = RecorridoPax.empezar(digitos, t)
        e = hasta(e, busqueda()).first
        hasta(e, busqueda(caja = digitos)).let { a = it.second }
        assertEquals(Hacer.DETENER, a.hacer)
        assertEquals(RecorridoPax.NO_BUSCO, a.m)
    }

    @Test fun seDetieneSinTocarNadaMas() {
        // No empieza fuera de «Búsqueda de clientes».
        var a = hasta(RecorridoPax.empezar(digitos, t), sugerido()).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertEquals(RecorridoPax.noEsBusqueda("Pago sugerido"), a.m)

        // La contraseña: en el acto, y nunca la escribe.
        var e = alAbrir()
        a = paso(e, login()).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertEquals(RecorridoPax.CONTRASENA, a.m)

        // El tablero a media vuelta: se detiene cuando se queda (ESTABLE_MS), con la pantalla y el paso.
        e = alAbrir()
        e = hasta(e, sugerido()).first
        val antes = t
        a = hasta(e, tablero()).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertTrue(t - antes >= RecorridoPax.ESTABLE_MS)
        assertEquals("La PAX quedó en «Menú principal» en el paso «abrir Pago requerido».", a.m)

        // v555 · Un aviso que no conoce: se detiene sin tocarlo, con lo que dice (el gestor sabe qué dijo la PAX).
        e = alAbrir()
        e = hasta(e, sugerido()).first
        val version = aviso("Hay una nueva versión disponible\n Versión: 5091")
        a = hasta(e, version).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertEquals("La PAX quedó en «el aviso «Hay una nueva versión disponible Versión: 5091»» en el paso «abrir Pago requerido».", a.m)
        // Y uno del diálogo de «no pertenece» sin «Cancelar».
        e = alAbrir()
        a = hasta(e, abonosHoy().filter { it.id != "btnNegative" }).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertEquals("La PAX quedó en «el aviso «${abonosDelDia.removeSuffix(".")}»» en el paso «abrir al cliente».", a.m)

        // Otra app.
        e = alAbrir()
        a = hasta(e, emptyList(), app = false).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertTrue(a.m.contains("«otra app»"))

        // Tocó y la pantalla no cambió: otra vez a los 6 s, una sola; a los 15 s más, se detiene.
        e = alAbrir()
        e = hasta(e, sugerido()).first
        val tocado = t
        hasta(e, sugerido()).let { e = it.first; a = it.second }
        tocar(a, sugerido(), "tvSiguienteOpcion", leer = true)
        assertTrue(t - tocado >= RecorridoPax.REINTENTO_MS)
        a = hasta(e, sugerido()).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertTrue(a.m, a.m.startsWith("La PAX no pasó de «Pago sugerido» en 15 s"))

        // «Consultando información» sin fin.
        e = alAbrir()
        a = hasta(e, consultando(), max = 400).second
        assertEquals(Hacer.DETENER, a.hacer)
        assertTrue(a.m.contains("más de 45 s"))
    }

    @Test fun elRegresoParaEnBusquedaYNoDaVueltas() {
        // Nunca «atrás» en Búsqueda de clientes: ahí termina.
        var e = alAbrir()
        e = hasta(e, conPlan()).first
        var a = hasta(e, busqueda()).second
        assertEquals(Hacer.TERMINAR, a.hacer)

        // Si no llega a Búsqueda, MAX_ATRAS «atrás» y se detiene.
        e = alAbrir()
        e = hasta(e, conPlan()).first
        var atras = 1
        while (true) {
            val (e2, a2) = hasta(e, if (atras % 2 == 0) sugerido() else requerido())
            e = e2
            a = a2
            if (a.hacer != Hacer.ATRAS) break
            atras++
            assertTrue(atras <= RecorridoPax.MAX_ATRAS)
        }
        assertEquals(RecorridoPax.MAX_ATRAS, atras)
        assertEquals(Hacer.DETENER, a.hacer)
        assertTrue(a.m.contains("después de 8 «atrás»"))

        // Una pantalla que no conoce en el regreso: no se da «atrás» ahí.
        e = alAbrir()
        e = hasta(e, conPlan()).first
        a = hasta(e, tablero()).second
        assertEquals(Hacer.DETENER, a.hacer)
    }

    @Test fun elPedidoYLaRespuesta() {
        val p = RecorridoPax.pedido(mapOf("revisar" to (RecorridoPax.aPedido("a1b2", "-Nx1", digitos) + ("ms" to 5000L))))!!
        assertEquals(RecorridoPax.Pedido("a1b2", "-Nx1", digitos, 5000L), p)
        assertNull(RecorridoPax.pedido(mapOf("revisar" to mapOf("id" to "a", "c" to "-N", "n" to ""))))
        assertNull(RecorridoPax.pedido(mapOf("revisar" to mapOf("id" to "a", "n" to digitos))))
        assertNull(RecorridoPax.pedido(null))

        val r = RecorridoPax.Respuesta("a1b2", Fin.OFERTA, true, "abrir la oferta", "Leí su oferta.")
        assertEquals(r, RecorridoPax.respuesta(mapOf("revisado" to (RecorridoPax.aRespuesta(r) + ("ms" to 6000L)))))
        // v546 · «sin oferta», de ida y vuelta.
        val so = RecorridoPax.Respuesta("c3d4", Fin.SIN_OFERTA, false, "regresar a Búsqueda de clientes",
            RecorridoPax.fueraDeRango(RecorridoPax.FUERA_DE_RANGO_PAX))
        assertEquals(so, RecorridoPax.respuesta(mapOf("revisado" to RecorridoPax.aRespuesta(so))))
        assertEquals("sin_oferta", RecorridoPax.aRespuesta(so)["fin"])
        // v555 · «sin oferta» por un aviso con «Cancelar», con lo que dijo la PAX.
        val av = so.copy(id = "c3d5", m = RecorridoPax.sinOferta(abonosDelDia.removeSuffix(".")))
        assertEquals(av, RecorridoPax.respuesta(mapOf("revisado" to RecorridoPax.aRespuesta(av))))
        // v552 · «al corriente», de ida y vuelta (con «Campaña especial»).
        val ac = RecorridoPax.Respuesta("e5f6", Fin.AL_CORRIENTE, true, "regresar a Búsqueda de clientes", RecorridoPax.textoFin(Fin.AL_CORRIENTE, true))
        assertEquals(ac, RecorridoPax.respuesta(mapOf("revisado" to RecorridoPax.aRespuesta(ac))))
        assertEquals("al_corriente", RecorridoPax.aRespuesta(ac)["fin"])
        val sinTexto = RecorridoPax.respuesta(mapOf("revisado" to mapOf("id" to "x", "fin" to "detenido")))!!
        assertEquals(RecorridoPax.textoFin(Fin.DETENIDO, false), sinTexto.m)
        assertEquals("sin paso", sinTexto.paso)
        assertNull(RecorridoPax.respuesta(mapOf("revisado" to mapOf("id" to "x", "fin" to "otro"))))

        assertTrue(RecorridoPax.vencido(p, 5000L + RecorridoPax.VIGENCIA_MS + 1))
        assertFalse(RecorridoPax.vencido(p, 5000L + RecorridoPax.VIGENCIA_MS))
        assertFalse(RecorridoPax.vencido(p, null))

        fun lector(b: String) = LecturaPax.Lector(1L, "pk", b, 0L, 0L, "", 0, 0, "")
        assertFalse(RecorridoPax.hayLector(lector("v542")))
        // v544: el lector v543 se detenía con todo cliente con planes; el celular pide el APK nuevo.
        assertFalse(RecorridoPax.hayLector(lector("v543")))
        // v545: los reintentos del aviso «no puedes recibir abonos» van en el Bluebird.
        assertFalse(RecorridoPax.hayLector(lector("v544")))
        // v546: el lector v545 se detiene en «Pago Comprometido» y en los avisos de cobertura, de rango y de plazos.
        assertFalse(RecorridoPax.hayLector(lector("v545")))
        // v552: el lector v551 no toca «Planes de pago 0 disponibles» y abre los planes con el atraso en $0.
        assertFalse(RecorridoPax.hayLector(lector("v546")))
        assertFalse(RecorridoPax.hayLector(lector("v551")))
        // v553: el lector v552 se detiene en «Planes de pago» vacía (tras tocar el 0, o al cerrar el aviso con «Cancelar»).
        assertFalse(RecorridoPax.hayLector(lector("v552")))
        // v555: el lector v553 (y el de la v554, que no lo cambió) se detiene en los avisos con «Cancelar» que no conoce y en
        // «No tienes conexión a internet».
        assertFalse(RecorridoPax.hayLector(lector("v553")))
        assertFalse(RecorridoPax.hayLector(lector("v554")))
        assertTrue(RecorridoPax.hayLector(lector("v555")))
        assertEquals("v555", LecturaPax.BUILD_LECTOR)
        assertTrue(RecorridoPax.hayLector(lector(LecturaPax.BUILD_LECTOR)))
        assertFalse(RecorridoPax.hayLector(null))
        assertEquals("revisar", RecorridoPax.PEDIDO)
        assertEquals("revisado", RecorridoPax.RESPUESTA)
    }

    @Test fun ningunTextoVacio() {
        val textos = listOf(
            RecorridoPax.CONTRASENA, RecorridoPax.APAGADA, RecorridoPax.OCUPADO, RecorridoPax.VARIOS_RESULTADOS,
            RecorridoPax.NO_SALIO, RecorridoPax.NO_BUSCO, RecorridoPax.SIN_CUANTOS, RecorridoPax.SIN_BUSCAR,
            RecorridoPax.SIN_PANTALLA, RecorridoPax.CU_INVALIDO, RecorridoPax.SIN_RESULTADO_OTRA_VEZ, RecorridoPax.textoBloqueado(1),
            RecorridoPax.textoBloqueado(5), RecorridoPax.noEscribio(""), RecorridoPax.noEncontre("x", "y"),
            RecorridoPax.noPermitido("x", "y"), RecorridoPax.sinRegreso("y"), RecorridoPax.noEsBusqueda("y"),
            RecorridoPax.SIN_COBERTURA_PAX, RecorridoPax.FUERA_DE_RANGO_PAX, RecorridoPax.SIN_PLAZOS_PAX,
            RecorridoPax.fueraDeRango(""), RecorridoPax.dijo("", RecorridoPax.Paso.ABRIR, 1),
            RecorridoPax.dijo(RecorridoPax.aviso(emptyList(), ""), RecorridoPax.Paso.OFERTA, 5),
            RecorridoPax.aviso(emptyList(), RecorridoPax.SIN_COBERTURA_PAX),
            RecorridoPax.sinOferta(null), RecorridoPax.sinOferta(""), RecorridoPax.sinOferta(" "),
            RecorridoPax.sinOferta(RecorridoPax.mensajeDeAviso(emptyList())), RecorridoPax.nombre(avisoCancelar(" ")),
        ) + Fin.values().flatMap { listOf(RecorridoPax.textoFin(it, false), RecorridoPax.textoFin(it, true)) } +
            RecorridoPax.Paso.values().flatMap { listOf(it.nombre, RecorridoPax.quedoEn("y", it), RecorridoPax.noPaso("y", it), RecorridoPax.consultaLarga("y", it)) } +
            Pantalla.values().map { it.nombre }
        assertTrue(textos.none { it.isBlank() })
    }
}
