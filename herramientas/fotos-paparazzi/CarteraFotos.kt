package mx.controla.convau.fotos

import mx.controla.convau.CarteraContrato
import mx.controla.convau.CarteraSheet
import mx.controla.convau.ClientesGala
import mx.controla.convau.EspejoCartera
import mx.controla.convau.GalaEstado
import mx.controla.convau.GrupoZona
import mx.controla.convau.MarcasHoy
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
        // v469 · El «ahora» de los filtros por contacto, fijo como el de la cartera de prueba.
        mx.controla.convau.CarteraGala.relojFijo = CarteraDePrueba.AHORA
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
                           mensajes: ClientesGala.Mensajes = ClientesGala.Mensajes.TODOS,
                           filtro: ClientesGala.Filtro = ClientesGala.Filtro.TODOS) {
        Montaje.llamar(g, "abrirLista", tipo, zonaKey, zonaTitulo, mensajes, false, true, ClientesGala.Hoy.TODOS, filtro)
    }

    /** v469 · Los filtros por contacto encendidos (Gala.FILTROS_CONTACTO); las fotos de antes, solo con él apagado. */
    private fun soloFiltrosDeAntes() = org.junit.Assume.assumeFalse("Gala.FILTROS_CONTACTO: ver las fotos filtro*", mx.controla.convau.Gala.FILTROS_CONTACTO)
    private fun soloFiltrosPorContacto() = org.junit.Assume.assumeTrue("Gala.FILTROS_CONTACTO apagado", mx.controla.convau.Gala.FILTROS_CONTACTO)

    /**
     * v469 · Lo que dejó la semana: escritos de hace 4 a 9 días (ya descansaron)
     * a doce clientes de varias zonas, y dos de ayer (descansan todavía).
     */
    private fun semanaDeEscritos(g: Any) {
        val ctx = PrefsNativas.contexto() ?: error("sin contexto")
        @Suppress("UNCHECKED_CAST")
        val completos = Montaje.leer(g, "completos") as List<ClientesGala.Cli>
        // Sin mensajes en la memoria de las fotos: esos van con la hora real y saldrían descansando.
        val memoria = MemoriaIA.todo(ctx)
        val conTel = completos.filter { !ClientesGala.sinTelefono(it) && it.estado != "liquidado" }.distinctBy { it.clienteId }
            .filter { c -> !memoria.containsKey("iaHistorial:" + MensajeCrudo.claveHistorial(mapOf("telefono" to c.telefono), c.clienteId)) }
        val dia = 86_400_000L
        var guardado: String? = null
        for ((i, c) in conTel.filterIndexed { n, _ -> n % 9 == 0 }.take(14).withIndex()) {
            val hace = if (i >= 12) dia else (4 + i % 6) * dia
            guardado = mx.controla.convau.Contacto.anotar(guardado, c.clienteId, mx.controla.convau.Contacto.Tipo.ESCRITO,
                CarteraDePrueba.AHORA - hace - 3_600_000L)
        }
        ctx.getSharedPreferences("convau_gala", android.content.Context.MODE_PRIVATE).edit().putString("intentos:angel", guardado).commit()
        Montaje.llamar(g, "alVolver")
    }

    /**
     * v445 · Lo que deja una mañana de trabajo en Vencidos: escritos y un
     * WhatsApp con su hora, la última ficha vista (sin mensaje) y el lugar
     * desde el que se abrió. Los vencidos, en el orden de la lista.
     */
    private fun manana(g: Any): String {
        val ctx = PrefsNativas.contexto() ?: error("sin contexto")
        @Suppress("UNCHECKED_CAST")
        val completos = Montaje.leer(g, "completos") as List<ClientesGala.Cli>
        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, completos, null, null, "vencido", "",
            ClientesGala.Mensajes.TODOS, { false }, completos.size)
        val vencidos = r.items.filterIsInstance<ClientesGala.Item.Renglon>().map { it.cli.clienteId }.distinct()
        val hoy = System.currentTimeMillis()
        val ids = vencidos.take(12)
        for ((i, k) in ids.withIndex()) {
            when (i % 4) {
                0, 1 -> GalaEstado.anotarMarca(ctx, k, MarcasHoy.Tipo.ESCRITO)
                2 -> GalaEstado.anotarMarca(ctx, k, MarcasHoy.Tipo.WHATSAPP)
            }
        }
        // El 8.º no tiene marca (i % 4 == 3): solo vio su ficha.
        val aqui = ids.getOrElse(7) { vencidos.first() }
        GalaEstado.anotarMarca(ctx, aqui, MarcasHoy.Tipo.VISTA)
        GalaEstado.guardarLugar(ctx, MarcasHoy.Lugar(ClientesGala.Lista.TODOS, null, null, "vencido",
            ClientesGala.Mensajes.TODOS, ClientesGala.Hoy.TODOS, aqui, hoy))
        return aqui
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

    /**
     * v474 · Las zonas en el mapa de Google (Gala.ZONAS_EN_MAPA). Paparazzi no
     * dibuja Google Maps: la foto pinta el tono del mapa, las zonas desde las
     * casas inventadas de sus clientes y las etiquetas que caben
     * (ZonasMapaGala.sinMapa). Un cliente de Centro vive en medio de Mainero
     * (la isla), Jaumave queda a 40 km (fichas: fuera de la ciudad) e Hidalgo
     * Oriente no tiene ningún punto (fichas: sin ubicar).
     */
    @Test fun zonasEnElMapa() {
        org.junit.Assume.assumeTrue("Gala.ZONAS_EN_MAPA apagado", mx.controla.convau.Gala.ZONAS_EN_MAPA)
        mx.controla.convau.ZonasMapaGala.sinMapa = true
        // El centro de cada zona, en metros al este y al norte del centro de Ciudad Victoria.
        val centros = mapOf(
            "Revolución Verde" to (-1800.0 to 2100.0), "Libertad" to (200.0 to 3000.0),
            "Vamos Tamaulipas Poniente" to (1900.0 to 2300.0), "Pedro Sosa" to (-1500.0 to 400.0),
            "Centro" to (100.0 to 1200.0), "Mainero" to (1900.0 to 500.0), "Las Brisas" to (-2000.0 to -1300.0),
            "Echeverría" to (-100.0 to -500.0), "Infonavit Framboyanes" to (1700.0 to -1300.0),
            "Tamatán" to (-1100.0 to -2900.0), "Valle de Aguayo" to (900.0 to -2500.0),
            "Jaumave" to (-21000.0 to -36000.0),
        )
        val m = 6371000.0 * Math.PI / 180
        val lat0 = 23.7330
        val lng0 = -99.1640
        val r = java.util.Random(474)
        var isla = false
        val lista = CarteraDePrueba.crudos.map { (k, c) ->
            // Hidalgo Oriente y «Sin zona», sin punto.
            val centro = centros[c["zona"]?.toString() ?: ""] ?: return@map k to c
            var x = centro.first + r.nextGaussian() * 380
            var y = centro.second + r.nextGaussian() * 380
            if (c["zona"] == "Centro" && !isla) {
                // El de la zona equivocada: dentro de Mainero (no debajo de su etiqueta).
                isla = true
                x = 2150.0
                y = 150.0
            }
            k to (c + mapOf("domLat" to lat0 + y / m, "domLng" to lng0 + x / (m * Math.cos(Math.toRadians(lat0)))))
        }
        Montaje.poner(mx.controla.convau.FirebaseNativeBridge, "clientesCrudos", lista)
        val act = abrir()
        val sv = act.findViewById<androidx.core.widget.NestedScrollView>(mx.controla.convau.R.id.crgInicio)
        Reloj.asentar(Montaje.raiz(act))
        // Hasta «Zonas»: el mapa y las fichas de abajo a la vista.
        var y = 0
        var v: android.view.View = act.findViewById(mx.controla.convau.R.id.crgZonasCabeza)
        while (v !== sv) {
            y += v.top
            v = v.parent as android.view.View
        }
        sv.scrollTo(0, y - (12 * act.resources.displayMetrics.density).toInt())
        foto(Montaje.raiz(act))
        // Y más abajo: las fichas de lo que no se dibuja en la ciudad.
        sv.scrollTo(0, y + (300 * act.resources.displayMetrics.density).toInt())
        foto(Montaje.raiz(act), "fichas")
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
        soloFiltrosDeAntes()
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

    /** v445 · El inicio con «Donde ibas»: la última ficha vista, el siguiente y «Seguir en la lista». */
    @Test fun dondeIbas() {
        val act = abrir()
        manana(gala(act))
        Montaje.llamar(gala(act), "alVolver")
        foto(Montaje.raiz(act))
    }

    /** v445 · «Seguir en la lista»: Vencidos, bajada hasta donde ibas, con el contorno y las marcas. */
    @Test fun seguirEnLaLista() {
        val act = abrir()
        manana(gala(act))
        val g = gala(act)
        Montaje.llamar(g, "alVolver")
        Montaje.llamar(g, "seguirEnLaLista")
        llega(act, CarteraContrato.Filtros(estado = "vencido"))
        // La cabecera pegada se pinta en medio del primer acomodo. El teléfono la
        // vuelve a medir en el mismo cuadro (ViewRootImpl atiende el requestLayout
        // pedido durante el acomodo); esta foto no tiene ViewRootImpl: se le pide.
        Reloj.asentar(Montaje.raiz(act))
        act.findViewById<android.view.View>(mx.controla.convau.R.id.crgPegada).requestLayout()
        Reloj.asentar(Montaje.raiz(act))
        foto(Montaje.raiz(act))
    }

    /**
     * v454 · La pestaña «Escritos hoy» con el seguimiento: mensajes de la hoja
     * con su hora en la memoria, a los primeros vencidos de la lista. A los de
     * hace 45 y 25 minutos ya les toca; a los de hace 5 y 12, todavía no.
     */
    @Test fun escritosHoy() {
        soloFiltrosDeAntes()
        val act = abrir()
        val g = gala(act)
        val ctx = PrefsNativas.contexto() ?: error("sin contexto")
        @Suppress("UNCHECKED_CAST")
        val completos = Montaje.leer(g, "completos") as List<ClientesGala.Cli>
        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, completos, null, null, "vencido", "",
            ClientesGala.Mensajes.TODOS, { false }, completos.size)
        val vencidos = r.items.filterIsInstance<ClientesGala.Item.Renglon>().map { it.cli }.distinctBy { it.clienteId }
        val ahora = System.currentTimeMillis()
        for ((c, hace) in vencidos.zip(listOf(45L, 5L, 25L, 12L))) {
            val clave = MensajeCrudo.claveHistorial(mapOf("telefono" to c.telefono), c.clienteId)
            MemoriaIA.aplicar(ctx, MensajeCrudo.turnoAlEnviar(clave, "gestor", "Buenas tardes", null, ahora - hace * 60_000L), null, null)
        }
        Montaje.llamar(g, "alVolver")
        Montaje.poner(g, "estado", "vencido")
        abrirLista(g, ClientesGala.Lista.TODOS)
        llega(act, CarteraContrato.Filtros(estado = "vencido"))
        Montaje.poner(g, "hoyFiltro", ClientesGala.Hoy.ESCRITOS)
        Montaje.llamar(g, "pintarLista", false)
        foto(Montaje.raiz(act))
    }

    /**
     * v458 · «Sin deuda» en turquesa: tres de los primeros vencidos marcados
     * hasta su próximo día de pago (en la cartera cruda que lee la lista).
     */
    @Test fun sinDeuda() {
        val act = abrir()
        val g = gala(act)
        @Suppress("UNCHECKED_CAST")
        val completos = Montaje.leer(g, "completos") as List<ClientesGala.Cli>
        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, completos, null, null, "vencido", "",
            ClientesGala.Mensajes.TODOS, { false }, completos.size)
        val vencidos = r.items.filterIsInstance<ClientesGala.Item.Renglon>().map { it.cli.clienteId }.distinct()
        val ids = listOf(vencidos[0], vencidos[2], vencidos[3])
        val hasta = mx.controla.convau.SinDeuda.hasta("Miércoles", System.currentTimeMillis(), java.util.TimeZone.getDefault())
        val lista = CarteraDePrueba.crudos.map { if (it.first in ids) it.first to (it.second + ("sinDeudaHasta" to hasta)) else it }
        Montaje.poner(mx.controla.convau.FirebaseNativeBridge, "clientesCrudos", lista)
        Montaje.poner(g, "estado", "vencido")
        abrirLista(g, ClientesGala.Lista.TODOS)
        llega(act, CarteraContrato.Filtros(estado = "vencido"))
        foto(Montaje.raiz(act))
    }

    /**
     * v509 · Los actualizados en oro (Gala.ACTUALIZADOS): en la zona más grande, los primeros
     * renglones con cifras del banco de hoy (uno sin cifras lleva la etiqueta completa; uno escrito
     * hoy lleva su marca y se apaga lo de adentro), uno con cifras de antes de su día de pago (sin
     * oro, «hace 10 d») y dos «Sin deuda»; arriba, el contador.
     */
    @Test fun actualizados() {
        org.junit.Assume.assumeTrue("Gala.ACTUALIZADOS apagado", mx.controla.convau.Gala.ACTUALIZADOS)
        val act = abrir()
        val g = gala(act)
        @Suppress("UNCHECKED_CAST")
        val zonas = Montaje.leer(g, "zonasCompletas") as List<GrupoZona>
        val z = zonas.filter { it.zonaKey != CarteraContrato.SIN_ZONA }.maxByOrNull { it.clientes.size }!!
        Montaje.llamar(g, "abrirZona", z)
        // Los renglones en el orden de la lista.
        val adaptador = Montaje.leer(g, "adaptador") as mx.controla.convau.CarteraGalaAdapter
        val ids = (0 until adaptador.itemCount).mapNotNull { (adaptador.item(it) as? ClientesGala.Item.Renglon)?.cli }
            .filter { it.estado != "liquidado" }.map { it.clienteId }.distinct()
        // Las cifras de hoy (el «ahora» de las fotos es el lunes 5 de octubre) y su día de pago, el miércoles.
        val hoy = "2026-10-05"
        val conCifras = mapOf<String, Any?>("pagoFecha" to hoy, "diaPago" to "Miércoles", "fechaDato" to null,
            "pagoRequerido" to 1250L, "pagoSugerido" to 1618L, "diasAtraso" to 23L)
        val sinCifras = mapOf<String, Any?>("pagoFecha" to hoy, "diaPago" to "Miércoles", "fechaDato" to null,
            "pagoRequerido" to null, "pagoSugerido" to 1618L, "diasAtraso" to null)
        val deAntes = mapOf<String, Any?>("pagoFecha" to "2026-09-25", "diaPago" to "Miércoles", "fechaDato" to null,
            "pagoRequerido" to 880L, "diasAtraso" to 30L)
        // «Sin deuda» se vale con la hora real (CarteraGala.sinDeudaDe), como en la foto sinDeuda.
        val sinDeuda = mapOf<String, Any?>("sinDeudaHasta" to
            mx.controla.convau.SinDeuda.hasta("Miércoles", System.currentTimeMillis(), java.util.TimeZone.getDefault()))
        val cambios = mapOf(ids[0] to conCifras, ids[1] to conCifras, ids[2] to deAntes, ids[3] to sinDeuda,
            ids[4] to sinCifras, ids[5] to conCifras, ids[6] to sinDeuda)
        val lista = CarteraDePrueba.crudos.map { (k, c) -> k to (cambios[k]?.let { c + it } ?: c) }
        Montaje.poner(mx.controla.convau.FirebaseNativeBridge, "clientesCrudos", lista)
        // Uno escrito hoy: su marca va en lugar de la etiqueta y se apaga lo de adentro, con su oro.
        val ctx = PrefsNativas.contexto() ?: error("sin contexto")
        GalaEstado.anotarMarca(ctx, ids[5], MarcasHoy.Tipo.ESCRITO)
        Montaje.llamar(g, "alVolver")
        Montaje.llamar(g, "pintarLista", false)
        foto(Montaje.raiz(act))
    }

    /** v445 · La pestaña «Por escribir»: sin los escritos ni los WhatsApp de hoy. */
    @Test fun porEscribir() {
        soloFiltrosDeAntes()
        val act = abrir()
        manana(gala(act))
        val g = gala(act)
        Montaje.llamar(g, "alVolver")
        Montaje.poner(g, "estado", "vencido")
        abrirLista(g, ClientesGala.Lista.TODOS)
        llega(act, CarteraContrato.Filtros(estado = "vencido"))
        Montaje.poner(g, "hoyFiltro", ClientesGala.Hoy.POR_ESCRIBIR)
        Montaje.llamar(g, "pintarLista", false)
        foto(Montaje.raiz(act))
    }

    // ── v469 · Los filtros por contacto ────────────────────────────

    /** «Para volver a escribir»: por zona, cada uno con su último intento. */
    @Test fun filtroVolver() {
        soloFiltrosPorContacto()
        val act = abrir()
        val g = gala(act)
        semanaDeEscritos(g)
        abrirLista(g, ClientesGala.Lista.TODOS, filtro = ClientesGala.Filtro.VOLVER)
        foto(Montaje.raiz(act))
    }

    // ── v479 · «Escribirle mañana» ─────────────────────────────────

    private fun soloEscribirManana() =
        org.junit.Assume.assumeTrue("Gala.ESCRIBIR_MANANA apagado", mx.controla.convau.Gala.ESCRIBIR_MANANA && mx.controla.convau.Gala.FILTROS_CONTACTO)

    /** Los que se pueden apartar en la foto: con teléfono, sin liquidar y sin mensajes en la memoria (van con la hora real). */
    private fun paraApartar(g: Any): List<String> {
        val ctx = PrefsNativas.contexto() ?: error("sin contexto")
        @Suppress("UNCHECKED_CAST")
        val completos = Montaje.leer(g, "completos") as List<ClientesGala.Cli>
        val memoria = MemoriaIA.todo(ctx)
        return completos.filter { !ClientesGala.sinTelefono(it) && it.estado != "liquidado" && !it.eco }.distinctBy { it.clienteId }
            .filter { c -> !memoria.containsKey("iaHistorial:" + MensajeCrudo.claveHistorial(mapOf("telefono" to c.telefono), c.clienteId)) }
            .filterIndexed { n, _ -> n % 13 == 0 }.map { it.clienteId }.take(8)
    }

    /** «Para atender» con la tarjeta «Para escribir hoy»: faltan 5 de 6 (a uno ya le escribió hoy). */
    @Test fun escribirHoyInicio() {
        soloEscribirManana()
        val act = abrir()
        val g = gala(act)
        ponerApartados(paraApartar(g))
        Montaje.llamar(g, "alVolver")
        Montaje.llamar(g, "pintarAtender")
        val raiz = Montaje.raiz(act)
        Reloj.asentar(raiz)
        act.findViewById<androidx.core.widget.NestedScrollView>(mx.controla.convau.R.id.crgInicio).scrollTo(0, 100_000)
        foto(raiz)
    }

    /** La lista: por zona, con «DE AYER» y «Descansa hasta mañana», cada uno con su WhatsApp. */
    @Test fun filtroEscribirHoy() {
        soloEscribirManana()
        val act = abrir()
        val g = gala(act)
        ponerApartados(paraApartar(g))
        Montaje.llamar(g, "alVolver")
        abrirLista(g, ClientesGala.Lista.TODOS, filtro = ClientesGala.Filtro.ESCRIBIR_HOY)
        foto(Montaje.raiz(act))
    }

    /** Abajo: «Ya le escribiste a 1», «Quitar a todos los de hoy» y «PARA MAÑANA». */
    @Test fun filtroEscribirHoyAbajo() {
        soloEscribirManana()
        val act = abrir()
        val g = gala(act)
        ponerApartados(paraApartar(g))
        Montaje.llamar(g, "alVolver")
        abrirLista(g, ClientesGala.Lista.TODOS, filtro = ClientesGala.Filtro.ESCRIBIR_HOY)
        val rv = act.findViewById<androidx.recyclerview.widget.RecyclerView>(mx.controla.convau.R.id.crgListaRv)
        Reloj.asentar(Montaje.raiz(act))
        rv.scrollBy(0, 100_000)
        foto(Montaje.raiz(act))
    }

    /** v480 · En la noche, solo apartados para mañana: la tarjeta «Para mañana» en «Para atender». */
    @Test fun escribirHoyNocheInicio() {
        soloEscribirManana()
        val act = abrir()
        val g = gala(act)
        ponerApartadosDeNoche(paraApartar(g).take(6))
        Montaje.llamar(g, "alVolver")
        Montaje.llamar(g, "pintarAtender")
        val raiz = Montaje.raiz(act)
        Reloj.asentar(raiz)
        act.findViewById<androidx.core.widget.NestedScrollView>(mx.controla.convau.R.id.crgInicio).scrollTo(0, 100_000)
        foto(raiz)
    }

    /** v480 · La lista en la noche: «Nadie para hoy · 6 para mañana» y el grupo «PARA MAÑANA». */
    @Test fun filtroEscribirHoyNoche() {
        soloEscribirManana()
        val act = abrir()
        val g = gala(act)
        ponerApartadosDeNoche(paraApartar(g).take(6))
        Montaje.llamar(g, "alVolver")
        abrirLista(g, ClientesGala.Lista.TODOS, filtro = ClientesGala.Filtro.ESCRIBIR_HOY)
        foto(Montaje.raiz(act))
    }

    /** «Pagan hoy»: los de día de pago lunes (el de la cartera de prueba), por zona. */
    @Test fun filtroPaganHoy() {
        soloFiltrosPorContacto()
        val act = abrir()
        val g = gala(act)
        abrirLista(g, ClientesGala.Lista.TODOS, filtro = ClientesGala.Filtro.PAGAN_HOY)
        foto(Montaje.raiz(act))
    }

    /** «Convenios»: los vencidos arriba, con su etiqueta. */
    @Test fun filtroConvenios() {
        soloFiltrosPorContacto()
        val act = abrir()
        val g = gala(act)
        abrirLista(g, ClientesGala.Lista.TODOS, filtro = ClientesGala.Filtro.CONVENIOS)
        foto(Montaje.raiz(act))
    }

    /** «Escritos hoy» con su seguimiento, ahora como filtro de la fila. */
    @Test fun filtroEscritosHoy() {
        soloFiltrosPorContacto()
        val act = abrir()
        val g = gala(act)
        val ctx = PrefsNativas.contexto() ?: error("sin contexto")
        @Suppress("UNCHECKED_CAST")
        val completos = Montaje.leer(g, "completos") as List<ClientesGala.Cli>
        val ahora = System.currentTimeMillis()
        for ((c, hace) in completos.distinctBy { it.clienteId }.filter { !ClientesGala.sinTelefono(it) }.take(4).zip(listOf(45L, 5L, 25L, 12L))) {
            val clave = MensajeCrudo.claveHistorial(mapOf("telefono" to c.telefono), c.clienteId)
            MemoriaIA.aplicar(ctx, MensajeCrudo.turnoAlEnviar(clave, "gestor", "Buenas tardes", null, ahora - hace * 60_000L), null, null)
            GalaEstado.anotarMarca(ctx, c.clienteId, MarcasHoy.Tipo.ESCRITO)
        }
        Montaje.llamar(g, "alVolver")
        abrirLista(g, ClientesGala.Lista.TODOS, filtro = ClientesGala.Filtro.ESCRITOS)
        foto(Montaje.raiz(act))
    }

    /** La fila en una zona: los números son de la zona. */
    @Test fun filtroEnZona() {
        soloFiltrosPorContacto()
        val act = abrir()
        val g = gala(act)
        semanaDeEscritos(g)
        @Suppress("UNCHECKED_CAST")
        val zonas = Montaje.leer(g, "zonasCompletas") as List<Any>
        val z = zonas.maxByOrNull { (Montaje.leer(it, "clientes") as List<*>).size }!!
        Montaje.llamar(g, "abrirZona", z)
        Montaje.llamar(g, "elegirFiltro", ClientesGala.Filtro.PAGAN_HOY)
        foto(Montaje.raiz(act))
    }

    /** «Para atender» con sus tarjetas nuevas: Para volver a escribir y Pagan hoy. */
    @Test fun filtroParaAtender() {
        soloFiltrosPorContacto()
        val act = abrir()
        semanaDeEscritos(gala(act))
        val raiz = Montaje.raiz(act)
        Reloj.asentar(raiz)
        act.findViewById<androidx.core.widget.NestedScrollView>(mx.controla.convau.R.id.crgInicio).scrollTo(0, 100_000)
        foto(raiz)
    }

    /**
     * v555 · Quién abona con gestor (Gala.ABONOS_EN_LISTA, PLAN-GALA §68): en la zona más grande, el
     * renglón nuevo (el requerido arriba, los días abajo y a la derecha lo que importa) con las tres
     * insignias, unas cifras de antes, su último abono (de 9 y de 45 días), una marca de hoy, un «Sin
     * deuda» y uno sin nada a la derecha.
     */
    @Test fun abonanEnLaZona() {
        org.junit.Assume.assumeTrue("Gala.ABONOS_EN_LISTA apagado", mx.controla.convau.Gala.ABONOS_EN_LISTA)
        val (act, _) = zonaConAbonos()
        foto(Montaje.raiz(act))
    }

    /** v555 · La misma zona con el filtro «Abonan con gestor»: TE ABONAN y CON OTROS GESTORES. */
    @Test fun abonanFiltro() {
        org.junit.Assume.assumeTrue("Gala.ABONOS_EN_LISTA apagado", mx.controla.convau.Gala.ABONOS_EN_LISTA)
        soloFiltrosPorContacto()
        val (act, g) = zonaConAbonos()
        Montaje.llamar(g, "elegirFiltro", ClientesGala.Filtro.ABONAN)
        foto(Montaje.raiz(act))
    }

    /** La zona más grande con `abonosGestor` y las cifras del banco en sus primeros renglones. */
    private fun zonaConAbonos(): Pair<CarteraSheet, Any> {
        val act = abrir()
        val g = gala(act)
        @Suppress("UNCHECKED_CAST")
        val zonas = Montaje.leer(g, "zonasCompletas") as List<GrupoZona>
        val z = zonas.filter { it.zonaKey != CarteraContrato.SIN_ZONA }.maxByOrNull { it.clientes.size }!!
        Montaje.llamar(g, "abrirZona", z)
        val adaptador = Montaje.leer(g, "adaptador") as mx.controla.convau.CarteraGalaAdapter
        val ids = (0 until adaptador.itemCount).mapNotNull { (adaptador.item(it) as? ClientesGala.Item.Renglon)?.cli }
            .filter { it.estado != "liquidado" }.map { it.clienteId }.distinct()
        // «Hoy» es el lunes 5 de octubre (CarteraDePrueba.AHORA); los días van hacia atrás, como los escribe la carga.
        fun dia(hace: Int): String {
            val c = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC")).apply { clear(); set(2026, 9, 5) }
            c.add(java.util.Calendar.DAY_OF_MONTH, -hace)
            return "%04d-%02d-%02d".format(c.get(java.util.Calendar.YEAR), c.get(java.util.Calendar.MONTH) + 1,
                c.get(java.util.Calendar.DAY_OF_MONTH))
        }
        fun abonos(vararg dias: Pair<Int, Int>) = mapOf<String, Any?>(mx.controla.convau.AbonosGestor.CAMPO to
            mapOf("f" to dia(1), "dias" to dias.associate { (h, v) -> dia(h) to v.toLong() }))
        fun ultimo(hace: Int, importe: Long) = mapOf<String, Any?>("fechaUltAbono" to dia(hace), "importeUltAbono" to importe)
        val cifras = mapOf<String, Any?>("pagoFecha" to dia(0), "diaPago" to "Miércoles", "fechaDato" to null,
            "pagoRequerido" to 1250L, "pagoSugerido" to 1618L, "diasAtraso" to 23L)
        val deAntes = mapOf<String, Any?>("pagoFecha" to "2026-09-25", "diaPago" to "Miércoles", "fechaDato" to null,
            "pagoRequerido" to 880L, "diasAtraso" to 30L)
        // «Sin deuda» se vale con la hora real (CarteraGala.sinDeudaDe), como en la foto sinDeuda.
        val sinDeuda = mapOf<String, Any?>("sinDeudaHasta" to
            mx.controla.convau.SinDeuda.hasta("Miércoles", System.currentTimeMillis(), java.util.TimeZone.getDefault()))
        val cambios = mapOf(
            ids[0] to cifras + abonos(4 to 1, 11 to 1, 25 to 0, 32 to 1, 60 to 0),  // te abona: 3 de 5
            ids[1] to cifras + abonos(6 to 0, 13 to 0, 20 to 0, 41 to 0, 70 to 0),  // seguido con gestor: 5
            ids[2] to deAntes + abonos(9 to 1, 30 to 0),                            // te abonó una vez; mandan las cifras de antes
            ids[3] to cifras + ultimo(9, 300L),                                     // sin nivel: su último abono
            ids[4] to cifras + ultimo(45, 450L),                                    // el último, de hace más de 30 días
            ids[5] to cifras + abonos(15 to 1, 22 to 0, 50 to 0, 64 to 0),          // escrito hoy; te abonó 1 de 4
            ids[6] to sinDeuda + abonos(3 to 0, 10 to 0, 17 to 0),                  // «Sin deuda»: solo la insignia
            ids[7] to cifras,                                                       // nada a la derecha
        )
        val lista = CarteraDePrueba.crudos.map { (k, c) -> k to (cambios[k]?.let { c + it } ?: c) }
        Montaje.poner(mx.controla.convau.FirebaseNativeBridge, "clientesCrudos", lista)
        val ctx = PrefsNativas.contexto() ?: error("sin contexto")
        GalaEstado.anotarMarca(ctx, ids[5], MarcasHoy.Tipo.ESCRITO)
        Montaje.llamar(g, "alVolver")
        Montaje.llamar(g, "pintarLista", false)
        return act to g
    }
}
