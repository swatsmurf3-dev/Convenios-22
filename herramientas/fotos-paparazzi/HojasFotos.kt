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

    /** Lo mismo que FichaDirecta.alTocar, con «ahora» fijo. */
    private fun ficha(f: (Map<String, Any?>) -> Boolean) {
        val crudo = CarteraDePrueba.primero(f)
        val json = Montaje.llamar(FichaDirecta, "comoLlegaDeJs", FichaContrato.armar(crudo, CarteraDePrueba.AHORA)) as org.json.JSONObject
        val datos = NativeSheetPlugin.datosDeLaHoja(json)
        val fondo = fondoHoy()
        val a = anfitrion()
        ClienteSheet.nuevaInstancia(datos).show(a.supportFragmentManager, "clienteSheet")
        fotoHoja(a, fondo)
    }

    private fun estado(m: Map<String, Any?>): String =
        mx.controla.convau.Cartera.estado(CarteraDePrueba.aCartera("", m), CarteraDePrueba.AHORA)

    @Test fun fichaVencida() = ficha {
        estado(it) == "vencido" && (it["nombre"] as String).length > 30 && (it["notas"] as String).isNotEmpty()
    }

    @Test fun fichaAlCorriente() = ficha {
        estado(it) == "activo" && (it["historialPagos"] as List<*>).size in 6..12 && (it["notas"] as String).isNotEmpty()
    }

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

    @Test fun fichaRuta() = ficha { it["tipo"] == "ruta" && it["pagoRequerido"] != null }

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

    @Test fun login() {
        val a = anfitrion()
        check(LoginNativo.mostrarLogin(a)) { "LoginNativo no mostró el login" }
        fotoHoja(a, null)
    }
}
