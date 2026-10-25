package mx.controla.convau.fotos

import mx.controla.convau.ClienteSheet
import mx.controla.convau.FichaContrato
import mx.controla.convau.FichaDirecta
import mx.controla.convau.FormularioNativo
import mx.controla.convau.HoyContrato
import mx.controla.convau.HoyDirecto
import mx.controla.convau.HoySheet
import mx.controla.convau.LoginNativo
import mx.controla.convau.NativeSheetPlugin
import org.junit.Test

class HojasFotos : HojasCasos(false)

abstract class HojasCasos(modoSol: Boolean) : Base(modoSol) {

    private fun fondoHoy(): android.view.View {
        val c = HoyContrato.armar(CarteraDePrueba.hoy, CarteraDePrueba.AHORA)
        val j = CarteraDePrueba::aJson
        HoySheet.datosPendientes = HoySheet.Datos(j(c["cabecera"]).toString(), j(c["secciones"]).toString(),
            c["vacio"]?.let { j(it).toString() } ?: "", (c["textoMas"] as? String) ?: "", "[]", HoyDirecto.ultimaRutaJson)
        return Montaje.raiz(Montaje.montar(paparazzi, HoySheet::class.java))
    }

    /** Lo mismo que FichaDirecta.alTocar, con «ahora» fijo. `antes` corre con la hoja ya medida. */
    private fun ficha(f: (Map<String, Any?>) -> Boolean, memoriaHoy: Boolean = true, antes: ((ClienteSheet, android.view.View) -> Unit)? = null) {
        val crudo = CarteraDePrueba.primero(f)
        escribioleEstaSemana(crudo, if (memoriaHoy) listOf(0, 4) else listOf(4))
        val json = Montaje.llamar(FichaDirecta, "comoLlegaDeJs", FichaContrato.armar(crudo, CarteraDePrueba.AHORA)) as org.json.JSONObject
        val datos = NativeSheetPlugin.datosDeLaHoja(json)
        val fondo = fondoHoy()
        val a = anfitrion()
        val hoja = ClienteSheet.nuevaInstancia(datos)
        hoja.show(a.supportFragmentManager, "clienteSheet")
        fotoHoja(a, fondo, antes = if (antes == null) null else { marco -> antes(hoja, marco) })
    }

    /** Dos mensajes esta semana (hoy y hace cuatro días), para que se vea la semana de la ficha. */
    private fun escribioleEstaSemana(crudo: Pair<String, Map<String, Any?>>, dias: List<Int> = listOf(0, 4)) {
        val ctx = mx.controla.convau.PrefsNativas.contexto() ?: return
        val clave = mx.controla.convau.MensajeCrudo.claveHistorial(crudo.second, crudo.first)
        val ahora = System.currentTimeMillis()
        val turnos = dias.joinToString(",") { d ->
            "{\"quien\":\"gestor\",\"texto\":\"hola\",\"fecha\":" + (ahora - d * 86_400_000L - 60_000L) + "}"
        }
        mx.controla.convau.MemoriaIA.aplicar(ctx, mapOf("iaHistorial:$clave" to "[$turnos]"), null, null)
    }

    /** Baja la ficha Gala hasta `dp` (o hasta el final con -1). */
    private fun bajar(hoja: ClienteSheet, dp: Int) {
        val sv = hoja.requireView().findViewById<androidx.core.widget.NestedScrollView>(mx.controla.convau.R.id.fgScroll)
        val y = if (dp < 0) sv.getChildAt(0).height else (dp * hoja.resources.displayMetrics.density).toInt()
        sv.scrollTo(0, y)
    }

    private fun estado(m: Map<String, Any?>): String =
        mx.controla.convau.Cartera.estado(CarteraDePrueba.aCartera("", m), CarteraDePrueba.AHORA)

    @Test fun fichaVencida() = ficha({
        estado(it) == "vencido" && (it["nombre"] as String).length > 30 && (it["notas"] as String).isNotEmpty()
    })

    @Test fun fichaAlCorriente() = ficha(alCorriente)

    @Test fun dialogoRegistrarCobro() {
        val crudo = CarteraDePrueba.primero { estado(it) == "activo" }
        val json = Montaje.llamar(FichaDirecta, "comoLlegaDeJs", FichaContrato.armar(crudo, CarteraDePrueba.AHORA)) as org.json.JSONObject
        val a = anfitrion()
        val hoja = ClienteSheet.nuevaInstancia(NativeSheetPlugin.datosDeLaHoja(json))
        hoja.show(a.supportFragmentManager, "clienteSheet")
        a.supportFragmentManager.executePendingTransactions()
        Montaje.arrancar(a)
        fotoDialogo(a, fondoHoy()) { Montaje.llamar(hoja, "mostrarDialogoCobro", crudo.first, "$" + crudo.second["cuotaSemanal"]) }
    }

    @Test fun dialogoPosibleDuplicado() {
        val a = anfitrion()
        val dups = CarteraDePrueba.crudos.take(2).map { (_, m) ->
            mapOf("nombre" to m["nombre"] as String, "numCliente" to m["numCliente"] as String,
                "telefono" to m["telefono"] as String, "zona" to m["zona"] as String, "motivo" to "Mismo nombre")
        }
        fotoDialogo(a, fondoHoy()) { Montaje.llamar(FormularioNativo, "mostrarDuplicados", a, dups, {}, {}) }
    }

    @Test fun fichaRuta() = ficha({ it["tipo"] == "ruta" && it["pagoRequerido"] != null })

    // ── v435 · La ficha en Gala, más abajo ─────────────────────────

    private fun soloGala() = org.junit.Assume.assumeTrue("Gala.FICHA apagado", mx.controla.convau.Gala.FICHA)

    private val alCorriente: (Map<String, Any?>) -> Boolean = {
        estado(it) == "activo" && (it["historialPagos"] as List<*>).size in 6..12 && (it["notas"] as String).isNotEmpty()
    }

    @Test fun fichaGalaConvenio() { soloGala(); ficha(alCorriente) { hoja, _ -> bajar(hoja, 560) } }

    @Test fun fichaGalaSemanaYNota() { soloGala(); ficha(alCorriente) { hoja, _ -> bajar(hoja, 1180) } }

    @Test fun fichaGalaFinal() { soloGala(); ficha(alCorriente) { hoja, _ -> bajar(hoja, -1) } }

    @Test fun fichaGalaRutaFinal() { soloGala(); ficha({ it["tipo"] == "ruta" && it["pagoRequerido"] != null }) { hoja, _ -> bajar(hoja, -1) } }

    // ── v456 · La ficha para consultar ──────────────────────────────

    /**
     * Un cliente de ruta con lo del banco, lo que se sabe y dos referencias
     * (en la cartera cruda que lee la ficha), y su historial de contacto.
     */
    private fun conConsulta(): (Map<String, Any?>) -> Boolean {
        val original = CarteraDePrueba.primero { it["tipo"] == "ruta" && it["pagoRequerido"] != null }
        val ahora = System.currentTimeMillis()
        val dia = 86_400_000L
        // v487 · El último abono, hace 3 días del reloj de verdad (la ficha cuenta «hace N días» con él).
        val abono = java.util.Calendar.getInstance().apply { timeInMillis = ahora - 3 * dia }
        val fechaAbono = String.format(java.util.Locale.ROOT, "%04d-%02d-%02d",
            abono.get(java.util.Calendar.YEAR), abono.get(java.util.Calendar.MONTH) + 1, abono.get(java.util.Calendar.DAY_OF_MONTH))
        val rico = original.second + mapOf(
            "pagoSugerido" to 650L, "pagoFecha" to "2026-10-03",
            "fechaUltAbono" to fechaAbono, "importeUltAbono" to 500L,
            "sabes" to listOf(
                mapOf("texto" to "dice que paga el sábado", "fecha" to "5/10/2026", "ms" to (ahora - 60_000L).toDouble()),
                mapOf("texto" to "llevar recibo", "fecha" to "1/10/2026", "ms" to (ahora - 4 * dia).toDouble()),
            ),
            "referencias" to listOf(
                mapOf("nombre" to "Juana Pérez Zúñiga", "telefono" to "8342051187"),
                mapOf("nombre" to "Arturo Medina Salas", "telefono" to "834 310 4402"),
                mapOf("nombre" to "Lucía Treviño", "telefono" to ""),
            ),
        )
        val lista = CarteraDePrueba.crudos.map { if (it.first == original.first) it.first to rico else it }
        Montaje.poner(mx.controla.convau.FirebaseNativeBridge, "clientesCrudos", lista)
        val ctx = mx.controla.convau.PrefsNativas.contexto() ?: error("sin contexto")
        var g: String? = null
        for ((tipo, hace, det) in listOf(
            Triple(mx.controla.convau.Contacto.Tipo.VISTA, 12 * dia, ""),
            Triple(mx.controla.convau.Contacto.Tipo.WHATSAPP, 4 * dia, ""),
            Triple(mx.controla.convau.Contacto.Tipo.RECADO, 3 * dia, "Juana Pérez Zúñiga"),
        )) {
            g = mx.controla.convau.Contacto.anotar(g, original.first, tipo, ahora - hace, det)
        }
        ctx.getSharedPreferences("convau_gala", android.content.Context.MODE_PRIVATE).edit().putString("intentos:angel", g).commit()
        return { it === original.second }
    }

    @Test fun fichaGalaConsulta() { soloGala(); ficha(conConsulta()) { hoja, _ -> bajar(hoja, 520) } }

    @Test fun fichaGalaConsultaHistorial() { soloGala(); ficha(conConsulta()) { hoja, _ -> bajar(hoja, 1050) } }

    @Test fun fichaGalaConsultaArriba() { soloGala(); ficha(conConsulta()) }

    /** v458 · El botón «Sin deuda» marcado (turquesa sólido, con su fecha). */
    @Test fun fichaGalaSinDeuda() {
        soloGala()
        val original = CarteraDePrueba.primero { it["tipo"] == "ruta" && it["pagoRequerido"] != null }
        val hasta = mx.controla.convau.SinDeuda.hasta(original.second["diaPago"], System.currentTimeMillis(), java.util.TimeZone.getDefault())
        val lista = CarteraDePrueba.crudos.map { if (it.first == original.first) it.first to (it.second + ("sinDeudaHasta" to hasta)) else it }
        Montaje.poner(mx.controla.convau.FirebaseNativeBridge, "clientesCrudos", lista)
        ficha({ it === original.second }) { hoja, _ -> bajar(hoja, 300) }
    }

    /**
     * v465 · El último mensaje salió del otro teléfono del gestor (ayer): la
     * ficha dice su hora y que el texto no está aquí, y cuándo puedes volver
     * a escribirle cuenta desde ese.
     */
    @Test fun fichaGalaEscritoDeOtroTelefono() {
        soloGala()
        val f = conConsulta()
        val id = CarteraDePrueba.primero(f).first
        val ayer = System.currentTimeMillis() - 86_400_000L + 3_600_000L
        intentosDeOtroTelefono(mapOf(id to listOf(mx.controla.convau.Contacto.Intento(mx.controla.convau.Contacto.Tipo.ESCRITO, ayer))))
        ficha(f, memoriaHoy = false) { hoja, _ -> bajar(hoja, 520) }
    }

    @Test fun fichaGalaSinDeudaSinMarcar() { soloGala(); ficha(conConsulta()) { hoja, _ -> bajar(hoja, 300) } }

    /** v479 · «Escribirle mañana» apartado: fucsia sólido con su día, debajo de «Sin deuda». */
    @Test fun fichaGalaEscribirManana() {
        soloGala()
        org.junit.Assume.assumeTrue("Gala.ESCRIBIR_MANANA apagado", mx.controla.convau.Gala.ESCRIBIR_MANANA)
        val original = CarteraDePrueba.primero { it["tipo"] == "ruta" && it["pagoRequerido"] != null }
        val marca = mx.controla.convau.EscribirManana.marcar(System.currentTimeMillis(), java.util.TimeZone.getDefault())
        val lista = CarteraDePrueba.crudos.map {
            if (it.first == original.first) it.first to (it.second + (mx.controla.convau.EscribirManana.CAMPO to marca)) else it
        }
        Montaje.poner(mx.controla.convau.FirebaseNativeBridge, "clientesCrudos", lista)
        ficha({ it === original.second }) { hoja, _ -> bajar(hoja, 300) }
    }

    @Test fun fichaGalaNumeroCopiado() {
        soloGala()
        ficha(alCorriente) { hoja, _ ->
            val g = Montaje.leer(hoja, "gala")!!
            Montaje.llamar(g, "mostrarAviso", "Número copiado", false)
        }
    }

    // ── v489 · «Mandar a la PAX» ────────────────────────────────────

    private fun soloPax() {
        soloGala()
        org.junit.Assume.assumeTrue("Gala.MANDAR_PAX apagado", mx.controla.convau.Gala.MANDAR_PAX)
    }

    /** Un aviso de la ficha, como lo deja FichaPaxGala (`error` = con la alerta). */
    private fun avisoPax(texto: String, error: Boolean) {
        soloPax()
        ficha(alCorriente) { hoja, _ -> Montaje.llamar(Montaje.leer(hoja, "gala")!!, "mostrarAviso", texto, error) }
    }

    /**
     * El panel de la primera vez, como queda al aceptar «Hacer visible» (sin
     * Bluetooth aquí: se pinta el estado a mano, con el nombre de un celular).
     */
    private fun panelPax(estado: String, error: Boolean, esperando: Boolean) {
        soloPax()
        ficha(alCorriente) { hoja, _ ->
            val pax = Montaje.leer(Montaje.leer(hoja, "gala")!!, "pax")!!
            Montaje.llamar(pax, "abrirPanel", mx.controla.convau.TecladoPax.ANTES_DE_VISIBLE, false)
            val pasos = mx.controla.convau.TecladoPax.pasos("Galaxy A15 de Angel")
            val v = hoja.requireView()
            v.findViewById<android.widget.TextView>(mx.controla.convau.R.id.fgPaxPaso1).text = pasos[0]
            v.findViewById<android.widget.TextView>(mx.controla.convau.R.id.fgPaxPaso2).text = pasos[1]
            v.findViewById<android.widget.TextView>(mx.controla.convau.R.id.fgPaxPaso3).text = pasos[2]
            Montaje.llamar(pax, "pintarEstado", estado, error, false)
            Montaje.llamar(pax, "pintarVisible", !esperando)
        }
    }

    /** El botón en la tarjeta del número. */
    @Test fun fichaGalaPax() { soloPax(); ficha(alCorriente) }

    @Test fun fichaGalaPaxConectar() = panelPax(mx.controla.convau.TecladoPax.esperando(112), error = false, esperando = true)

    /** v490 · Esperando, con lo último que pasó debajo de la cuenta (dos renglones). */
    @Test fun fichaGalaPaxConectarPaso() = panelPax(
        mx.controla.convau.TecladoPax.estadoEspera(91, mx.controla.convau.TecladoPax.noConecto("A910-1494029728")),
        error = false, esperando = true,
    )

    /** La PAX recordada ya no está vinculada: el panel lo dice con la alerta. */
    @Test fun fichaGalaPaxYaNoVinculada() = panelPax(mx.controla.convau.TecladoPax.yaNoVinculada("A920Pro"), error = true, esperando = false)

    @Test fun fichaGalaPaxListo() = avisoPax(mx.controla.convau.TecladoPax.listo("0101093641709437"), false)

    /**
     * v490 · El camino que falló en la v489: la PAX se conecta la primera vez
     * (alVincular), la ficha la guarda y el siguiente toque la encuentra. En
     * la v489 PrefsNativas descartaba la clave y aquí salía null.
     */
    @Test fun fichaGalaPaxRecordada() {
        soloPax()
        ficha(alCorriente) { hoja, _ ->
            val pax = Montaje.leer(Montaje.leer(hoja, "gala")!!, "pax")!!
            Montaje.llamar(pax, "alVincular", "00:11:22:33:44:55", "A910-1494029728")
            org.junit.Assert.assertEquals(
                Pair("00:11:22:33:44:55", "A910-1494029728"),
                mx.controla.convau.PaxBluetooth.recordada(hoja.requireContext()),
            )
        }
    }

    @Test fun fichaGalaPaxVinculada() = avisoPax(mx.controla.convau.TecladoPax.yaVinculada("A920Pro"), false)

    @Test fun fichaGalaPaxNoConecto() = avisoPax(mx.controla.convau.TecladoPax.sinConexion(), true)

    @Test fun nuevoCliente() {
        val fondo = fondoHoy()
        val a = anfitrion()
        // Lo mismo que FormularioNativo.abrirNuevo, sin su compuerta de
        // sesión de Firebase (aquí no hay Firebase de verdad).
        val hoja = mx.controla.convau.NuevoClienteSheet()
        hoja.arguments = FormularioNativo.argumentos(FormularioNativo.Sesion(null, null))
        hoja.zonasJson = FormularioNativo.zonasJson(null)
        hoja.show(a.supportFragmentManager, "nuevoClienteSheet")
        fotoHoja(a, fondo)
    }

    /** v439: el final del alta (ubicación, fotos, escaneo y Guardar). */
    @Test fun nuevoClienteAbajo() {
        val fondo = fondoHoy()
        val a = anfitrion()
        val hoja = mx.controla.convau.NuevoClienteSheet()
        hoja.arguments = FormularioNativo.argumentos(FormularioNativo.Sesion(null, null))
        hoja.zonasJson = FormularioNativo.zonasJson(null)
        hoja.show(a.supportFragmentManager, "nuevoClienteSheet")
        fotoHoja(a, fondo) { _ ->
            val sv = hoja.requireView() as androidx.core.widget.NestedScrollView
            sv.scrollTo(0, sv.getChildAt(0).height)
        }
    }

    @Test fun editarCliente() {
        val (clave, _) = CarteraDePrueba.primero { it["tipo"] == "convenio" && (it["telefono"] as String).isNotEmpty() }
        val fondo = fondoHoy()
        val a = anfitrion()
        // Lo mismo que FormularioNativo.abrirEditar, sin su compuerta de sesión.
        val alAbrir = mx.controla.convau.FormularioCliente.alAbrirEdicion(CarteraDePrueba.crudos.first { it.first == clave }.second)
        val hoja = mx.controla.convau.NuevoClienteSheet()
        hoja.arguments = FormularioNativo.argumentos(FormularioNativo.Sesion(clave, alAbrir))
        hoja.zonasJson = FormularioNativo.zonasJson(alAbrir.zona)
        hoja.show(a.supportFragmentManager, "editarClienteSheet")
        fotoHoja(a, fondo)
    }

    @Test fun intro() {
        val a = anfitrion()
        mx.controla.convau.IntroSheet().show(a.supportFragmentManager, "intro")
        fotoHoja(a, null)
    }

    /** v448/v449: «La ronda» cuadro por cuadro (4.6 s, la de cada arranque). */
    @Test fun introRonda() {
        org.junit.Assume.assumeTrue("Gala.INTRO_RONDA apagado", mx.controla.convau.Gala.INTRO_RONDA)
        val a = anfitrion()
        mx.controla.convau.IntroSheet().show(a.supportFragmentManager, "intro")
        fotosHojaEn(a, listOf(250L, 560L, 1250L, 1700L, 2080L, 2600L, 3150L, 3700L, 4250L), "ronda")
    }

    @Test fun login() {
        val a = anfitrion()
        check(LoginNativo.mostrarLogin(a)) { "LoginNativo no mostró el login" }
        fotoHoja(a, null)
    }
}
