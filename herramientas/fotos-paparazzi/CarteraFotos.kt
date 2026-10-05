package mx.controla.convau.fotos

import mx.controla.convau.CarteraContrato
import mx.controla.convau.CarteraSheet
import mx.controla.convau.ClientesGala
import mx.controla.convau.EspejoCartera
import mx.controla.convau.GalaEstado
import mx.controla.convau.GrupoZona
import mx.controla.convau.MemoriaIA
import mx.controla.convau.MensajeCrudo
import mx.controla.convau.PrefsNativas
import org.junit.Test

class CarteraFotos : CarteraCasos(false)

/**
 * Clientes (v433: en Gala, Gala.CLIENTES). Cada foto llama a los métodos
 * reales de CarteraSheet y CarteraGala; los datos salen del contrato de
 * siempre con la cartera inventada de CarteraDePrueba.
 *
 * En el teléfono, tocar un filtro le pide a CarteraNavegacion una cartera
 * nueva y llega por aplicarActualizacion. Aquí no hay quien la arme, así
 * que la foto se la da con el filtro ya puesto (datos(filtros)).
 */
abstract class CarteraCasos(modoSol: Boolean) : Base(modoSol) {

    private fun datos(f: CarteraContrato.Filtros = CarteraContrato.Filtros()): CarteraSheet.Datos {
        // Lo mismo que CarteraDirecto.datosNativos, con «ahora» fijo.
        val c = CarteraContrato.conMiniaturas(
            CarteraContrato.armar(CarteraDePrueba.crudos, CarteraDePrueba.AHORA, f),
            EspejoCartera.miniaturas
        )
        val j = CarteraDePrueba::aJson
        return CarteraSheet.Datos(
            kpisJson = j(c["kpis"]).toString(),
            gruposUrgenciaJson = j(c["gruposUrgencia"]).toString(),
            gruposZonaJson = j(c["gruposZona"]).toString(),
            zonasDisponiblesJson = j(c["zonasDisponibles"]).toString()
        )
    }

    /**
     * Lo que tendría un gestor a media semana: seis fichas abiertas hace
     * poco y mensajes a un tercio de la cartera, en días al azar de los
     * últimos siete (relativos a la hora real: los puntos dependen de hoy).
     */
    private fun memoria() {
        val ctx = PrefsNativas.contexto() ?: return
        val crudos = CarteraDePrueba.crudos
        for ((k, _) in crudos.filterIndexed { i, _ -> i % 53 == 3 }.take(6).reversed()) GalaEstado.anotarReciente(ctx, k)
        val r = kotlin.random.Random(7)
        val ahora = System.currentTimeMillis()
        val cambios = HashMap<String, String?>()
        for ((k, v) in crudos) {
            if (r.nextInt(3) != 0) continue
            val clave = MensajeCrudo.claveHistorial(v, k)
            val dias = (0..6).filter { r.nextInt(4) == 0 }.ifEmpty { listOf(r.nextInt(7)) }
            val turnos = dias.map { d ->
                "{\"quien\":\"gestor\",\"texto\":\"hola\",\"fecha\":" + (ahora - d * 86_400_000L - 60_000L) + "}"
            }
            cambios["iaHistorial:$clave"] = "[" + turnos.joinToString(",") + "]"
        }
        MemoriaIA.aplicar(ctx, cambios, null, null)
    }

    private fun abrir(): CarteraSheet {
        memoria()
        CarteraSheet.datosPendientes = datos()
        val intent = android.content.Intent().putExtra(CarteraSheet.EXTRA_MODO_INICIAL, "zona")
        return Montaje.montar(paparazzi, CarteraSheet::class.java, intent)
    }

    private fun gala(act: CarteraSheet): Any = Montaje.leer(act, "gala") ?: error("Gala.CLIENTES está apagado")

    /** Lo que haría tocar un filtro: la cartera nueva llega ya filtrada. */
    private fun llega(act: CarteraSheet, f: CarteraContrato.Filtros) {
        val d = datos(f)
        Montaje.llamar(act, "aplicarActualizacion", d.kpisJson, d.gruposUrgenciaJson, d.gruposZonaJson, d.zonasDisponiblesJson)
    }

    private fun abrirLista(g: Any, tipo: ClientesGala.Lista, zonaKey: String? = null, zonaTitulo: String? = null,
                           mensajes: ClientesGala.Mensajes = ClientesGala.Mensajes.TODOS) {
        Montaje.llamar(g, "abrirLista", tipo, zonaKey, zonaTitulo, mensajes, false, true)
    }

    @Test fun inicio() { foto(Montaje.raiz(abrir())) }

    /** El inicio desplazado hasta abajo: «Para atender» y Todos A–Z. */
    @Test fun inicioAbajo() {
        val act = abrir()
        val sv = act.findViewById<androidx.core.widget.NestedScrollView>(mx.controla.convau.R.id.crgInicio)
        // Primero se acomoda (sin ventana, View.post no corre nunca) y luego se desplaza.
        Reloj.asentar(Montaje.raiz(act))
        sv.scrollTo(0, 100_000)
        foto(Montaje.raiz(act))
    }

    /** Todos, a media lista: la cabecera de la letra queda pegada arriba. */
    @Test fun todosDesplazada() {
        val act = abrir()
        abrirLista(gala(act), ClientesGala.Lista.TODOS)
        val rv = act.findViewById<androidx.recyclerview.widget.RecyclerView>(mx.controla.convau.R.id.crgListaRv)
        Reloj.asentar(Montaje.raiz(act))
        rv.scrollBy(0, 2600)
        foto(Montaje.raiz(act))
    }

    @Test fun inicioListaDeZonas() {
        val act = abrir()
        Montaje.llamar(gala(act), "elegirVista", "lista")
        foto(Montaje.raiz(act))
    }

    @Test fun todosAZ() {
        val act = abrir()
        abrirLista(gala(act), ClientesGala.Lista.TODOS)
        foto(Montaje.raiz(act))
    }

    @Test fun vencidosPorZona() {
        val act = abrir()
        val g = gala(act)
        Montaje.poner(g, "estado", "vencido")
        abrirLista(g, ClientesGala.Lista.TODOS)
        llega(act, CarteraContrato.Filtros(estado = "vencido"))
        foto(Montaje.raiz(act))
    }

    @Test fun zonaMasGrande() {
        val act = abrir()
        val g = gala(act)
        @Suppress("UNCHECKED_CAST")
        val zonas = Montaje.leer(g, "zonasCompletas") as List<GrupoZona>
        val z = zonas.filter { it.zonaKey != CarteraContrato.SIN_ZONA }.maxByOrNull { it.clientes.size }!!
        Montaje.llamar(g, "abrirZona", z)
        foto(Montaje.raiz(act))
    }

    @Test fun porCompletar() {
        val act = abrir()
        abrirLista(gala(act), ClientesGala.Lista.COMPLETAR)
        foto(Montaje.raiz(act))
    }

    @Test fun sinMensajeConFiltro() {
        val act = abrir()
        abrirLista(gala(act), ClientesGala.Lista.TODOS, mensajes = ClientesGala.Mensajes.SIN)
        foto(Montaje.raiz(act))
    }

    @Test fun busquedaSinResultados() {
        val act = abrir()
        val g = gala(act)
        Montaje.poner(g, "busqueda", "zzzq")
        Montaje.llamar(g, "ponerTextoBuscador", "zzzq")
        abrirLista(g, ClientesGala.Lista.TODOS)
        llega(act, CarteraContrato.Filtros(busqueda = "zzzq"))
        foto(Montaje.raiz(act))
    }
}
