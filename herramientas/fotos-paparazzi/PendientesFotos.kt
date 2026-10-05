package mx.controla.convau.fotos

import mx.controla.convau.PanelPendientesSheet
import mx.controla.convau.PendientesClienteSheet
import mx.controla.convau.PendientesContrato
import org.junit.Test

class PendientesFotos : PendientesCasos(false)

abstract class PendientesCasos(modoSol: Boolean) : Base(modoSol) {

    @Test fun panelDelDia() {
        // Lo que hace PendientesDirectos.antesDeAbrirPanel, con «ahora» fijo.
        val r = PendientesContrato.campana(CarteraDePrueba.compromisos, CarteraDePrueba.crudos, CarteraDePrueba.AHORA)
        val panel = (r.arbol as Map<*, *>)["panel"]
        PanelPendientesSheet.recibirDatos(CarteraDePrueba.aJson(panel).toString())
        foto(Montaje.raiz(Montaje.montar(paparazzi, PanelPendientesSheet::class.java)))
    }

    @Test fun pendientesDeUnCliente() {
        val r = PendientesContrato.cliente(CarteraDePrueba.compromisos, CarteraDePrueba.crudos,
            CarteraDePrueba.clienteConCompromisos, CarteraDePrueba.AHORA)!!
        val act = abrirDesde { PendientesClienteSheet.abrir(it, CarteraDePrueba.aJson(r.arbol).toString()) }
        foto(Montaje.raiz(act))
    }
}
