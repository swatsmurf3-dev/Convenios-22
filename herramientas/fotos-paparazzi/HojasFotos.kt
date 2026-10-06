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
    private fun ficha(f: (Map<String, Any?>) -> Boolean, antes: ((ClienteSheet, android.view.View) -> Unit)? = null) {
        val crudo = CarteraDePrueba.primero(f)
        escribioleEstaSemana(crudo)
        val json = Montaje.llamar(FichaDirecta, "comoLlegaDeJs", FichaContrato.armar(crudo, CarteraDePrueba.AHORA)) as org.json.JSONObject
        val datos = NativeSheetPlugin.datosDeLaHoja(json)
        val fondo = fondoHoy()
        val a = anfitrion()
        val hoja = ClienteSheet.nuevaInstancia(datos)
        hoja.show(a.supportFragmentManager, "clienteSheet")
        fotoHoja(a, fondo, antes = if (antes == null) null else { marco -> antes(hoja, marco) })
    }

    /** Dos mensajes esta semana (hoy y hace cuatro días), para que se vea la semana de la ficha. */
    private fun escribioleEstaSemana(crudo: Pair<String, Map<String, Any?>>) {
        val ctx = mx.controla.convau.PrefsNativas.contexto() ?: return
        val clave = mx.controla.convau.MensajeCrudo.claveHistorial(crudo.second, crudo.first)
        val ahora = System.currentTimeMillis()
        val turnos = listOf(0, 4).joinToString(",") { d ->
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

    @Test fun fichaGalaNumeroCopiado() {
        soloGala()
        ficha(alCorriente) { hoja, _ ->
            val g = Montaje.leer(hoja, "gala")!!
            Montaje.llamar(g, "mostrarAviso", "Número copiado")
        }
    }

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

    /** v448: «La ronda» cuadro por cuadro, la completa (primera vez del día). */
    @Test fun introRonda() {
        org.junit.Assume.assumeTrue("Gala.INTRO_RONDA apagado", mx.controla.convau.Gala.INTRO_RONDA)
        val a = anfitrion()
        (mx.controla.convau.PrefsNativas.contexto() ?: a).getSharedPreferences("convau_gala", android.content.Context.MODE_PRIVATE)
            .edit().remove("intro:dia").commit()
        mx.controla.convau.IntroSheet().show(a.supportFragmentManager, "intro")
        fotosHojaEn(a, listOf(100L, 600L, 1000L, 1300L, 1550L, 2000L, 2500L), "ronda")
    }

    @Test fun login() {
        val a = anfitrion()
        check(LoginNativo.mostrarLogin(a)) { "LoginNativo no mostró el login" }
        fotoHoja(a, null)
    }
}
