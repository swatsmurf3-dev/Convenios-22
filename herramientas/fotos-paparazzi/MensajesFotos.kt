package mx.controla.convau.fotos

import mx.controla.convau.AjustesNativos
import mx.controla.convau.MensajeNativo
import mx.controla.convau.ShellNav
import org.junit.Test

class MensajesFotos : Base() {

    @Test fun pestanaMensajes() {
        foto(Montaje.raiz(abrirDesde { AjustesNativos.abrirLista(it, ShellNav.TAB_MENSAJES) }))
    }

    /** v436: con el Centro de envío a medias hoy (18 en la cola, 6 enviados). */
    @Test fun pestanaMensajesConAvance() {
        val claves = CarteraDePrueba.crudos.filter { it.second["tipo"] == "convenio" }.take(18).map { it.first }
        val json = "{\"orden\":[" + claves.joinToString(",") { "\"$it\"" } + "],\"enviados\":[" +
            claves.take(6).joinToString(",") { "\"$it\"" } + "],\"mensajes\":{}}"
        val clave = mx.controla.convau.CentroEnvio.claveAvance(System.currentTimeMillis())
        mx.controla.convau.PrefsNativas.escribir(clave, json)
        try {
            foto(Montaje.raiz(abrirDesde { AjustesNativos.abrirLista(it, ShellNav.TAB_MENSAJES) }))
        } finally {
            // Que no se cuele en las demás fotos (la de Mensajes sin avance).
            mx.controla.convau.PrefsNativas.escribir(clave, null)
        }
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
