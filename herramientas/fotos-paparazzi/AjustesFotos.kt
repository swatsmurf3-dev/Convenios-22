package mx.controla.convau.fotos

import mx.controla.convau.AjustesNativos
import mx.controla.convau.ShellNav
import org.junit.Test

class AjustesFotos : AjustesCasos(false)

abstract class AjustesCasos(modoSol: Boolean) : Base(modoSol) {
    companion object {
        /** filtroDeZonas, una vez por proceso (ver la prueba). */
        @JvmStatic var filtroTomado = false
    }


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
    private fun abrirCentro(): android.app.Activity = abrirDesde { a ->
        AjustesNativos.abrirPanel(a, "envio")
        val hilo = Montaje.leer(mx.controla.convau.CentroEnvioNativo, "hilo") as java.util.concurrent.ExecutorService
        hilo.submit {}.get()
        Reloj.asentar(Montaje.raiz(a), 100)
    }

    @Test fun centroDeEnvio() {
        foto(Montaje.raiz(abrirCentro()))
    }

    /**
     * v437: el Centro mandando — la tarjeta del cliente en turno con su
     * mensaje y sus botones. Se siembra el avance de hoy (6 elegidos, 4 con
     * mensaje) y al final se borra, del disco y de la memoria del Centro,
     * para que no se cuele en las demás fotos.
     */
    private fun conCentroMandando(foto: (android.app.Activity) -> Unit) {
        val ahora = System.currentTimeMillis()
        val claves = mx.controla.convau.CentroEnvio.Datos(CarteraDePrueba.crudos, ahora).pendientesHoy()
            .filter { it.v["tipo"] == "convenio" }.take(6).map { it.k }
        val texto = "Buenas tardes, le escribe Angel de Controla Mx. Hoy paso por su rumbo a recibirle su abono " +
            "de la semana; si gusta, me confirma a qué hora le queda bien."
        val json = "{\"seleccion\":[" + claves.joinToString(",") { "\"$it\"" } + "],\"mensajes\":{" +
            claves.take(4).joinToString(",") { "\"$it\":\"$texto\"" } + "},\"orden\":[" +
            claves.take(4).joinToString(",") { "\"$it\"" } + "],\"enviados\":[]}"
        val clave = mx.controla.convau.CentroEnvio.claveAvance(ahora)
        mx.controla.convau.PrefsNativas.escribir(clave, json)
        try {
            foto(abrirCentro())
        } finally {
            mx.controla.convau.PrefsNativas.escribir(clave, null)
            mx.controla.convau.CentroEnvioNativo.olvidarCartera()
        }
    }

    @Test fun centroMandando() = conCentroMandando { act -> foto(Montaje.raiz(act)) }

    /** Abajo en la lista: el botón de mandar aparece en el relevo, donde está el pulgar. */
    @Test fun centroMandandoAbajo() = conCentroMandando { act ->
        val raiz = Montaje.raiz(act)
        Reloj.asentar(raiz, 100)
        act.findViewById<androidx.core.widget.NestedScrollView>(mx.controla.convau.R.id.ajPanelScroll)?.scrollTo(0, 900)
        foto(raiz)
    }

    /** v447: «Faltan N» desplegado (Gala.CENTRO_UNO): la cola debajo del renglón. */
    @Test fun centroFaltanAbierto() = conCentroMandando { act ->
        org.junit.Assume.assumeTrue("Gala.CENTRO_UNO apagado", mx.controla.convau.Gala.CENTRO_UNO)
        Montaje.llamar(act, "confirmarYEmitir", mx.controla.convau.CentroUno.CLAVE_FALTAN, "", "")
        val raiz = Montaje.raiz(act)
        Reloj.asentar(raiz, 100)
        act.findViewById<androidx.core.widget.NestedScrollView>(mx.controla.convau.R.id.ajPanelScroll)?.scrollTo(0, 500)
        foto(raiz)
    }

    /** v437: el filtro de zonas del Centro (la hoja), encima del panel. */
    @Test fun filtroDeZonas() {
        // La segunda vez en el mismo proceso (con y sin Sol) layoutlib corre
        // la transacción de la hoja desde otro hilo y Paparazzi la tumba
        // («Must be called from main thread of fragment host»): se toma una
        // sola vez por corrida. La otra: `--solo AjustesModoSolFotos` (o
        // `--solo AjustesFotos`).
        org.junit.Assume.assumeFalse("filtroDeZonas ya se fotografió en este proceso", filtroTomado)
        filtroTomado = true
        val act = abrirCentro() as androidx.fragment.app.FragmentActivity
        val fondo = Montaje.raiz(act)
        Montaje.llamar(act, "confirmarYEmitir", "ajAbrirZonas", "", "")
        fotoHoja(act, fondo)
    }

    /** v437: la pregunta antes de borrar una zona, con el tema del panel. */
    @Test fun panelZonasPreguntaBorrar() {
        val act = abrirDesde { AjustesNativos.abrirPanel(it, "zonas") }
        fotoDialogo(act, Montaje.raiz(act)) {
            Montaje.llamar(act, "confirmarYEmitir", "zonaBorrar", "Centro",
                "¿Eliminar la zona \"Centro\"? Los clientes asignados a ella conservarán su zona guardada.")
        }
    }
}
