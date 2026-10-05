package mx.controla.convau.fotos

import mx.controla.convau.HoyContrato
import mx.controla.convau.HoyDirecto
import mx.controla.convau.HoySheet
import org.junit.Test

class HoyFotos : HoyCasos(false)

abstract class HoyCasos(modoSol: Boolean) : Base(modoSol) {

    private fun abrir(busqueda: String = ""): HoySheet {
        // Lo mismo que HoyDirecto.datosNativos, con «ahora» fijo.
        val c = if (busqueda.isEmpty()) HoyContrato.armar(CarteraDePrueba.hoy, CarteraDePrueba.AHORA)
        else HoyContrato.armarEn(CarteraDePrueba.hoy, CarteraDePrueba.AHORA,
            HoyContrato.alBuscar(HoyContrato.estadoDeHoy(CarteraDePrueba.AHORA), busqueda))
        val j = CarteraDePrueba::aJson
        HoySheet.datosPendientes = HoySheet.Datos(
            cabeceraJson = j(c["cabecera"]).toString(),
            seccionesJson = j(c["secciones"]).toString(),
            vacioJson = c["vacio"]?.let { j(it).toString() } ?: "",
            textoMas = (c["textoMas"] as? String) ?: "",
            franjaJson = c["franja"]?.let { j(it).toString() } ?: "[]",
            rutaJson = HoyDirecto.ultimaRutaJson
        )
        return Montaje.montar(paparazzi, HoySheet::class.java)
    }

    private fun entrarAZona(act: HoySheet, clave: String) {
        val ad = Montaje.leer(act, "adaptador")!!
        Montaje.poner(ad, "zonaAbierta", clave)
        Montaje.llamar(ad, "reconstruir")
    }

    @Test fun tablero() { foto(Montaje.raiz(abrir())) }

    @Test fun zonaEchevarria() {
        val act = abrir(); entrarAZona(act, "Echeverría"); foto(Montaje.raiz(act))
    }

    @Test fun zonaInfonavit() {
        val act = abrir(); entrarAZona(act, "Infonavit Framboyanes"); foto(Montaje.raiz(act))
    }

    @Test fun busquedaMaria() {
        val act = abrir("maría")
        act.findViewById<android.widget.EditText>(mx.controla.convau.R.id.hyBuscar).setText("maría")
        foto(Montaje.raiz(act))
    }

    @Test fun sinConexion() {
        val act = abrir()
        HoySheet.marcarSinConexion(true)
        foto(Montaje.raiz(act))
    }

    @Test fun rutaDelBanco() {
        val act = abrir(); entrarAZona(act, "__ruta__"); foto(Montaje.raiz(act))
    }
}
