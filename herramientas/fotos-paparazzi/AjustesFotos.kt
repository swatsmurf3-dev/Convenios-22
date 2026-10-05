package mx.controla.convau.fotos

import mx.controla.convau.AjustesNativos
import mx.controla.convau.ShellNav
import org.junit.Test

class AjustesFotos : Base() {

    @Test fun lista() {
        foto(Montaje.raiz(abrirDesde { AjustesNativos.abrirLista(it, ShellNav.TAB_AJUSTES) }))
    }

    private fun panel(p: String) = foto(Montaje.raiz(abrirDesde { AjustesNativos.abrirPanel(it, p) }))

    @Test fun panelZonas() = panel("zonas")
    @Test fun panelPlantillas() = panel("plantillas")
    @Test fun panelFirma() = panel("firma")
    @Test fun panelAvisos() = panel("avisos")
    @Test fun panelCuenta() = panel("cuenta")
    @Test fun panelPermisos() = panel("permisos")
    /** El Centro de envío se arma en su hilo y se pinta de vuelta en el principal. */
    @Test fun centroDeEnvio() {
        val act = abrirDesde { a ->
            AjustesNativos.abrirPanel(a, "envio")
            val hilo = Montaje.leer(mx.controla.convau.CentroEnvioNativo, "hilo") as java.util.concurrent.ExecutorService
            hilo.submit {}.get()
            Reloj.asentar(Montaje.raiz(a), 100)
        }
        foto(Montaje.raiz(act))
    }
}
