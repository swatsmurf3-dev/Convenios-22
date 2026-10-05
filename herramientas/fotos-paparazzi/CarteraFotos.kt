package mx.controla.convau.fotos

import mx.controla.convau.CarteraContrato
import mx.controla.convau.CarteraSheet
import mx.controla.convau.EspejoCartera
import org.junit.Test

class CarteraFotos : CarteraCasos(false)

abstract class CarteraCasos(modoSol: Boolean) : Base(modoSol) {

    private fun abrir(): CarteraSheet {
        // Lo mismo que CarteraDirecto.datosNativos, con «ahora» fijo.
        val c = CarteraContrato.conMiniaturas(
            CarteraContrato.armar(CarteraDePrueba.crudos, CarteraDePrueba.AHORA, CarteraContrato.Filtros()),
            EspejoCartera.miniaturas
        )
        val j = CarteraDePrueba::aJson
        CarteraSheet.datosPendientes = CarteraSheet.Datos(
            kpisJson = j(c["kpis"]).toString(),
            gruposUrgenciaJson = j(c["gruposUrgencia"]).toString(),
            gruposZonaJson = j(c["gruposZona"]).toString(),
            zonasDisponiblesJson = j(c["zonasDisponibles"]).toString()
        )
        val intent = android.content.Intent().putExtra(CarteraSheet.EXTRA_MODO_INICIAL, "urgencia")
        return Montaje.montar(paparazzi, CarteraSheet::class.java, intent)
    }

    @Test fun mapa() { foto(Montaje.raiz(abrir())) }

    @Test fun zonaMasGrande() {
        val act = abrir()
        val grupos = Montaje.leer(act, "gruposZonaActuales") as List<*>
        val g = grupos.maxByOrNull { (Montaje.leer(it!!, "clientes") as List<*>).size }
        Montaje.llamar(act, "abrirZona", g)
        foto(Montaje.raiz(act))
    }

    @Test fun resumen() {
        val act = abrir()
        fotoDialogo(act, Montaje.raiz(act)) { Montaje.llamar(act, "abrirResumen") }
    }

    @Test fun todosAZ() {
        val act = abrir()
        Montaje.llamar(act, "abrirTodos")
        foto(Montaje.raiz(act))
    }
}
