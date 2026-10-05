package mx.controla.convau.fotos

import mx.controla.convau.AjustesNativos
import mx.controla.convau.MensajeNativo
import mx.controla.convau.ShellNav
import org.junit.Test

class MensajesFotos : Base() {

    @Test fun pestanaMensajes() {
        foto(Montaje.raiz(abrirDesde { AjustesNativos.abrirLista(it, ShellNav.TAB_MENSAJES) }))
    }

    @Test fun hojaDeClienteVencido() {
        val (clave, _) = CarteraDePrueba.primero {
            it["tipo"] == "convenio" && (it["pagosRealizados"] as Long) < (it["numeroPagos"] as Long) - 6
        }
        foto(Montaje.raiz(abrirDesde { check(MensajeNativo.abrirCliente(it, clave)) { MensajeNativo.ultimoMotivo() } }))
    }

    @Test fun numeroLibre() {
        foto(Montaje.raiz(abrirDesde { check(MensajeNativo.abrirLibre(it, "cobrar")) { MensajeNativo.ultimoMotivo() } }))
    }

    @Test fun asistenteDeRespuesta() {
        foto(Montaje.raiz(abrirDesde { check(MensajeNativo.abrirLibre(it, "responder")) { MensajeNativo.ultimoMotivo() } }))
    }
}
