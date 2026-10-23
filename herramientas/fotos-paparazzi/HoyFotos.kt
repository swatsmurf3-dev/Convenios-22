package mx.controla.convau.fotos

import mx.controla.convau.FirebaseNativeBridge
import mx.controla.convau.Gala
import mx.controla.convau.HoyContrato
import mx.controla.convau.HoyDirecto
import mx.controla.convau.HoyPantallaGala
import mx.controla.convau.HoySheet
import mx.controla.convau.R
import org.junit.Assume
import org.junit.Test

class HoyFotos : HoyCasos(false)

abstract class HoyCasos(modoSol: Boolean) : Base(modoSol) {

    private fun abrir(
        busqueda: String = "",
        clientes: List<HoyContrato.Cliente> = CarteraDePrueba.hoy,
        ruta: String = HoyDirecto.ultimaRutaJson,
        /** v470 · Cómo abre la ruta: «lista» (lo de siempre) o «mapa». */
        vistaRuta: String = "lista",
    ): HoySheet {
        mx.controla.convau.PrefsNativas.contexto()?.let { mx.controla.convau.GalaEstado.ponerVistaRuta(it, vistaRuta) }
        // Lo mismo que HoyDirecto.datosNativos, con «ahora» fijo.
        val c = if (busqueda.isEmpty()) HoyContrato.armar(clientes, CarteraDePrueba.AHORA)
        else HoyContrato.armarEn(clientes, CarteraDePrueba.AHORA,
            HoyContrato.alBuscar(HoyContrato.estadoDeHoy(CarteraDePrueba.AHORA), busqueda))
        val j = CarteraDePrueba::aJson
        HoySheet.datosPendientes = HoySheet.Datos(
            cabeceraJson = j(c["cabecera"]).toString(),
            seccionesJson = j(c["secciones"]).toString(),
            vacioJson = c["vacio"]?.let { j(it).toString() } ?: "",
            textoMas = (c["textoMas"] as? String) ?: "",
            franjaJson = c["franja"]?.let { j(it).toString() } ?: "[]",
            rutaJson = ruta
        )
        // Gala: la hora del saludo y la conexión, fijas como «ahora».
        HoyPantallaGala.relojFijo = CarteraDePrueba.AHORA
        // v462 · Hoy por contacto en el hilo de la pantalla (si no, la foto sale antes del cálculo).
        HoyPantallaGala.sincrono = true
        HoyPantallaGala.ultimoContacto = null
        HoyPantallaGala.topeZona = 40
        Montaje.poner(FirebaseNativeBridge, "conectado", true)
        // La campana con pendientes (en el teléfono la cuenta PendientesNativo).
        Montaje.poner(mx.controla.convau.CampanaNav, "pendientes", 5)
        return Montaje.montar(paparazzi, HoySheet::class.java)
    }

    // ── El tablero de panal de la v432 (Gala.HOY en false) ─────────

    private fun soloSinGala() = Assume.assumeFalse("Hoy está en Gala (Gala.HOY): ver las fotos gala*", Gala.HOY)

    private fun entrarAZona(act: HoySheet, clave: String) {
        val ad = Montaje.leer(act, "adaptador")!!
        Montaje.poner(ad, "zonaAbierta", clave)
        Montaje.llamar(ad, "reconstruir")
    }

    @Test fun tablero() { soloSinGala(); foto(Montaje.raiz(abrir())) }

    @Test fun zonaEchevarria() {
        soloSinGala(); val act = abrir(); entrarAZona(act, "Echeverría"); foto(Montaje.raiz(act))
    }

    @Test fun zonaInfonavit() {
        soloSinGala(); val act = abrir(); entrarAZona(act, "Infonavit Framboyanes"); foto(Montaje.raiz(act))
    }

    @Test fun busquedaMaria() {
        soloSinGala()
        val act = abrir("maría")
        act.findViewById<android.widget.EditText>(R.id.hyBuscar).setText("maría")
        foto(Montaje.raiz(act))
    }

    @Test fun sinConexion() {
        soloSinGala()
        val act = abrir()
        HoySheet.marcarSinConexion(true)
        foto(Montaje.raiz(act))
    }

    @Test fun rutaDelBanco() {
        soloSinGala(); val act = abrir(); entrarAZona(act, "__ruta__"); foto(Montaje.raiz(act))
    }

    // ── Hoy en Gala (v434) ─────────────────────────────────────────

    private fun soloGala() = Assume.assumeTrue("Gala.HOY apagado", Gala.HOY)

    private fun gala(act: HoySheet): Any = Montaje.leer(act, "gala")!!

    /** La zona de hoy con más clientes por visitar (la más larga). */
    private fun zonaMasLarga(act: HoySheet): String {
        val dia = Montaje.leer(gala(act), "dia") as mx.controla.convau.HoyGala.Dia
        return dia.zonas.maxByOrNull { it.faltan }!!.clave
    }

    @Test fun galaTablero() { soloGala(); foto(Montaje.raiz(abrir())) }

    @Test fun galaTableroAbajo() {
        soloGala()
        val act = abrir()
        val raiz = Montaje.raiz(act)
        Reloj.asentar(raiz)
        act.findViewById<androidx.core.widget.NestedScrollView>(R.id.hygTablero)
            .scrollTo(0, act.findViewById<android.view.View>(R.id.hygAtajos).top)
        foto(raiz)
    }

    @Test fun galaZona() {
        soloGala()
        val act = abrir()
        Montaje.llamar(gala(act), "abrirZona", zonaMasLarga(act))
        foto(Montaje.raiz(act))
    }

    @Test fun galaZonaCobrados() {
        soloGala()
        val act = abrir()
        val raiz = Montaje.raiz(act)
        val dia = Montaje.leer(gala(act), "dia") as mx.controla.convau.HoyGala.Dia
        val conCobros = dia.zonas.filter { !it.lista }.maxByOrNull { it.cobrados.size }!!.clave
        Montaje.llamar(gala(act), "abrirZona", conCobros)
        Reloj.asentar(raiz)
        Montaje.llamar(gala(act), "elegirPestana", true)
        foto(raiz)
    }

    @Test fun galaRuta() {
        soloGala()
        val act = abrir()
        Montaje.llamar(gala(act), "abrirRuta")
        foto(Montaje.raiz(act))
    }

    /**
     * v454 · Lo que deja la mañana: un escrito, un WhatsApp y una ficha vista
     * en los primeros de la lista, con su hora (Gala.MARCAS_EN_HOY).
     */
    private fun marcar(ids: List<String>) {
        val ctx = mx.controla.convau.PrefsNativas.contexto() ?: error("sin contexto")
        val tipos = listOf(mx.controla.convau.MarcasHoy.Tipo.ESCRITO, mx.controla.convau.MarcasHoy.Tipo.WHATSAPP,
            mx.controla.convau.MarcasHoy.Tipo.VISTA, mx.controla.convau.MarcasHoy.Tipo.ESCRITO)
        for ((i, k) in ids.take(tipos.size).withIndex()) mx.controla.convau.GalaEstado.anotarMarca(ctx, k, tipos[i])
    }

    @Test fun galaZonaMarcas() {
        soloGala()
        val act = abrir()
        val clave = zonaMasLarga(act)
        val dia = Montaje.leer(gala(act), "dia") as mx.controla.convau.HoyGala.Dia
        marcar(dia.zonas.first { it.clave == clave }.porVisitar.map { it.clienteId })
        Montaje.llamar(gala(act), "abrirZona", clave)
        Montaje.llamar(gala(act), "repintarMarcas")
        foto(Montaje.raiz(act))
    }

    @Test fun galaRutaMarcas() {
        soloGala()
        val act = abrir()
        val dia = Montaje.leer(gala(act), "dia") as mx.controla.convau.HoyGala.Dia
        marcar(dia.paradas.map { it.clienteId })
        Montaje.llamar(gala(act), "abrirRuta")
        Montaje.llamar(gala(act), "repintarMarcas")
        foto(Montaje.raiz(act))
    }

    // ── v455 · Hoy por contacto ─────────────────────────────────────

    /** Escribe intentos con hora fija (la de las fotos) en el almacén de GalaEstado. */
    private fun intentos(lista: List<Triple<String, mx.controla.convau.Contacto.Tipo, Long>>) {
        val ctx = mx.controla.convau.PrefsNativas.contexto() ?: error("sin contexto")
        var g: String? = null
        for ((id, tipo, ms) in lista) g = mx.controla.convau.Contacto.anotar(g, id, tipo, ms)
        ctx.getSharedPreferences("convau_gala", android.content.Context.MODE_PRIVATE).edit().putString("intentos:angel", g).commit()
    }

    /** La mañana: dos paradas revisadas (una con mensaje), y en la zona más larga dos contactados y una ficha vista. */
    private fun mananaDeContacto(act: HoySheet): String {
        val d = Montaje.leer(gala(act), "dia") as mx.controla.convau.HoyGala.Dia
        val E = mx.controla.convau.Contacto.Tipo.ESCRITO
        val W = mx.controla.convau.Contacto.Tipo.WHATSAPP
        val V = mx.controla.convau.Contacto.Tipo.VISTA
        val a = CarteraDePrueba.AHORA
        val min = 60_000L
        val z = d.zonas.filter { it.porContacto }.maxByOrNull { it.faltan }!!
        val l = ArrayList<Triple<String, mx.controla.convau.Contacto.Tipo, Long>>()
        d.paradas.getOrNull(0)?.let { l.add(Triple(it.clienteId, E, a - 50 * min)) }
        d.paradas.getOrNull(1)?.let { l.add(Triple(it.clienteId, W, a - 40 * min)) }
        z.porVisitar.getOrNull(0)?.let { l.add(Triple(it.clienteId, E, a - 30 * min)) }
        z.porVisitar.getOrNull(1)?.let { l.add(Triple(it.clienteId, E, a - 20 * min)) }
        z.porVisitar.getOrNull(2)?.let { l.add(Triple(it.clienteId, V, a - 10 * min)) }
        // Uno de la semana pasada (ya descansó) y uno de ayer (descansa).
        z.porVisitar.getOrNull(3)?.let { l.add(Triple(it.clienteId, E, a - 6 * 24 * 60 * min)) }
        z.porVisitar.getOrNull(4)?.let { l.add(Triple(it.clienteId, E, a - 24 * 60 * min)) }
        intentos(l)
        Montaje.llamar(gala(act), "repintarMarcas")
        return z.clave
    }

    @Test fun galaContactoTablero() {
        soloGala()
        val act = abrir()
        mananaDeContacto(act)
        foto(Montaje.raiz(act))
    }

    /** v479 · El renglón «Para escribir hoy» debajo del anillo: faltan 5 de 6. */
    @Test fun galaContactoEscribir() {
        soloGala()
        Assume.assumeTrue("Gala.ESCRIBIR_MANANA apagado", Gala.ESCRIBIR_MANANA && Gala.FILTROS_CONTACTO)
        val ids = CarteraDePrueba.crudos.filter { (_, v) -> (v["telefono"] as? String).orEmpty().count { it.isDigit() } >= 10 }
            .map { it.first }.filterIndexed { n, _ -> n % 13 == 0 }.take(8)
        ponerApartados(ids)
        val act = abrir()
        mananaDeContacto(act)
        // mananaDeContacto pone los intentos desde cero: vuelven los de los apartados (el escrito de hoy).
        ponerApartados(ids)
        Montaje.llamar(gala(act), "repintarMarcas")
        foto(Montaje.raiz(act))
    }

    /** v480 · En la noche, solo apartados para mañana: el renglón dice «Para mañana», 6. */
    @Test fun galaContactoEscribirNoche() {
        soloGala()
        Assume.assumeTrue("Gala.ESCRIBIR_MANANA apagado", Gala.ESCRIBIR_MANANA && Gala.FILTROS_CONTACTO)
        val ids = CarteraDePrueba.crudos.filter { (_, v) -> (v["telefono"] as? String).orEmpty().count { it.isDigit() } >= 10 }
            .map { it.first }.filterIndexed { n, _ -> n % 13 == 0 }.take(6)
        ponerApartadosDeNoche(ids)
        val act = abrir()
        mananaDeContacto(act)
        foto(Montaje.raiz(act))
    }

    @Test fun galaContactoAbajo() {
        soloGala()
        val act = abrir()
        mananaDeContacto(act)
        val raiz = Montaje.raiz(act)
        Reloj.asentar(raiz)
        act.findViewById<androidx.core.widget.NestedScrollView>(R.id.hygTablero)
            .scrollTo(0, act.findViewById<android.view.View>(R.id.hygAtajos).top)
        foto(raiz)
    }

    @Test fun galaContactoZona() {
        soloGala()
        val act = abrir()
        val clave = mananaDeContacto(act)
        Montaje.llamar(gala(act), "abrirZona", clave)
        foto(Montaje.raiz(act))
    }

    @Test fun galaContactoRevisados() {
        soloGala()
        val act = abrir()
        val clave = mananaDeContacto(act)
        val raiz = Montaje.raiz(act)
        Montaje.llamar(gala(act), "abrirZona", clave)
        Reloj.asentar(raiz)
        Montaje.llamar(gala(act), "elegirPestana", true)
        foto(raiz)
    }

    /** v465 · Lo que se hizo desde el otro teléfono del gestor: una parada y tres de la zona más larga, escritos. */
    private fun desdeOtroTelefono(act: HoySheet): String {
        val d = Montaje.leer(gala(act), "dia") as mx.controla.convau.HoyGala.Dia
        val z = d.zonas.filter { it.porContacto }.maxByOrNull { it.faltan }!!
        val E = mx.controla.convau.Contacto.Tipo.ESCRITO
        val a = CarteraDePrueba.AHORA
        val min = 60_000L
        val l = LinkedHashMap<String, List<mx.controla.convau.Contacto.Intento>>()
        d.paradas.getOrNull(0)?.let { l[it.clienteId] = listOf(mx.controla.convau.Contacto.Intento(E, a - 45 * min)) }
        z.porVisitar.take(3).forEachIndexed { i, c -> l[c.clienteId] = listOf(mx.controla.convau.Contacto.Intento(E, a - (30 - 5 * i) * min)) }
        intentosDeOtroTelefono(l)
        Montaje.llamar(gala(act), "repintarMarcas")
        return z.clave
    }

    @Test fun galaContactoCompartido() {
        soloGala()
        val act = abrir()
        desdeOtroTelefono(act)
        foto(Montaje.raiz(act))
    }

    @Test fun galaContactoCompartidoZona() {
        soloGala()
        val act = abrir()
        val clave = desdeOtroTelefono(act)
        val raiz = Montaje.raiz(act)
        Montaje.llamar(gala(act), "abrirZona", clave)
        Reloj.asentar(raiz)
        Montaje.llamar(gala(act), "elegirPestana", true)
        foto(raiz)
    }

    /** v458 · La ruta con la segunda parada marcada sin deuda. */
    @Test fun galaRutaSinDeuda() {
        soloGala()
        val ids = mx.controla.convau.RutaBanco.lista(CarteraDePrueba.crudos).map { it["clienteId"] as String }
        val hasta = mx.controla.convau.SinDeuda.hasta("Miércoles", CarteraDePrueba.AHORA, java.util.TimeZone.getDefault())
        val lista = CarteraDePrueba.crudos.map { if (it.first == ids[1]) it.first to (it.second + ("sinDeudaHasta" to hasta)) else it }
        Montaje.poner(mx.controla.convau.FirebaseNativeBridge, "clientesCrudos", lista)
        val act = abrir()
        Montaje.llamar(gala(act), "abrirRuta")
        foto(Montaje.raiz(act))
    }

    // ── v470 · La ruta en el mapa y «Dónde pararme» (Gala.MAPA_RUTA) ──

    /**
     * La ruta con la casa (domLat/domLng) inventada alrededor de Ciudad Victoria:
     * las paradas 1 a 5 en una cuadra, la 6 a la 8 en otra, las demás
     * sueltas y las dos últimas sin punto (salen en «sin ubicación»).
     * Paparazzi no dibuja Google Maps: el mapa sale de un solo tono.
     */
    private fun rutaConPuntos(): List<String> {
        val ids = mx.controla.convau.RutaBanco.lista(CarteraDePrueba.crudos).map { it["clienteId"] as String }
        val m = 6371000.0 * Math.PI / 180
        fun punto(i: Int): Pair<Double, Double>? {
            val (este, norte) = when (i) {
                0 -> -60.0 to 20.0; 1 -> 40.0 to 70.0; 2 -> 0.0 to -80.0; 3 -> 70.0 to -30.0; 4 -> -20.0 to 60.0
                5 -> 600.0 to 400.0; 6 -> 690.0 to 450.0; 7 -> 640.0 to 330.0
                else -> if (i >= ids.size - 2) return null else (-500.0 + 230.0 * i) to (-700.0 + 90.0 * (i % 4))
            }
            return (23.7330 + norte / m) to (-99.1640 + este / (m * Math.cos(Math.toRadians(23.7330))))
        }
        val porId = ids.withIndex().associate { (i, id) -> id to punto(i) }
        val lista = CarteraDePrueba.crudos.map { (k, c) ->
            val pt = porId[k]
            if (pt == null) k to c else k to (c + mapOf("domLat" to pt.first, "domLng" to pt.second))
        }
        Montaje.poner(FirebaseNativeBridge, "clientesCrudos", lista)
        mx.controla.convau.HoyRutaMapa.sinMapa = true
        mx.controla.convau.HoyRutaMapa.yoFijo = null
        mx.controla.convau.HoyRutaMapa.precisionFija = null
        mx.controla.convau.HoyRutaMapa.deshacerMs = 0L
        mx.controla.convau.PrefsNativas.contexto()?.let {
            mx.controla.convau.GalaEstado.ponerGestionadosRuta(it, emptySet())
            mx.controla.convau.GalaEstado.ponerDejadosRuta(it, emptySet())
        }
        return ids
    }

    @Test fun galaRutaMapa() {
        soloGala()
        val ids = rutaConPuntos()
        val act = abrir(vistaRuta = "mapa")
        Montaje.llamar(gala(act), "abrirRuta")
        Montaje.llamar(Montaje.leer(gala(act), "mapaRuta")!!, "elegir", ids[2])
        foto(Montaje.raiz(act))
    }

    @Test fun galaRutaDondePararme() {
        soloGala()
        rutaConPuntos()
        val act = abrir(vistaRuta = "mapa")
        Montaje.llamar(gala(act), "abrirRuta")
        Montaje.llamar(Montaje.leer(gala(act), "mapaRuta")!!, "alternarDonde")
        foto(Montaje.raiz(act))
    }

    @Test fun galaRutaDondeSiguiente() {
        soloGala()
        rutaConPuntos()
        val act = abrir(vistaRuta = "mapa")
        Montaje.llamar(gala(act), "abrirRuta")
        val mapa = Montaje.leer(gala(act), "mapaRuta")!!
        Montaje.llamar(mapa, "alternarDonde")
        // «Ya los gestioné»: sale la siguiente área y la barra para deshacer.
        Montaje.llamar(mapa, "yaLosGestione")
        foto(Montaje.raiz(act))
    }

    /**
     * v472 · Con los nombres abiertos (tocar «Ver nombres»). En las tres de
     * «Dónde pararme», la marca «Párate aquí» va en medio de lo que se ve del
     * mapa: si quedara detrás de la tarjeta, la foto lo enseña.
     */
    @Test fun galaRutaDondeNombres() {
        soloGala()
        rutaConPuntos()
        val act = abrir(vistaRuta = "mapa")
        Montaje.llamar(gala(act), "abrirRuta")
        val mapa = Montaje.leer(gala(act), "mapaRuta")!!
        Montaje.llamar(mapa, "alternarDonde")
        Montaje.llamar(mapa, "alternarNombres")
        foto(Montaje.raiz(act))
    }

    /** v482 · Marcar uno por uno: la parada 3 en «Se queda» y el botón «Ya los gestioné (4 de 5)». */
    @Test fun galaRutaDondeSeQueda() {
        soloGala()
        Assume.assumeTrue("Gala.PLAN_PARARME apagado", Gala.PLAN_PARARME)
        val ids = rutaConPuntos()
        val act = abrir(vistaRuta = "mapa")
        Montaje.llamar(gala(act), "abrirRuta")
        val mapa = Montaje.leer(gala(act), "mapaRuta")!!
        Montaje.llamar(mapa, "alternarDonde")
        Montaje.llamar(mapa, "alternarNombres")
        @Suppress("UNCHECKED_CAST")
        (Montaje.leer(mapa, "seQuedan") as MutableSet<String>).add(ids[2])
        Montaje.llamar(mapa, "tarjetaArea", false)
        foto(Montaje.raiz(act))
    }

    /** v482 · Después de «Ya los gestioné (4 de 5)»: «4 gestionados · 1 se queda» y el lugar que sigue. */
    @Test fun galaRutaDondeTrasDejar() {
        soloGala()
        Assume.assumeTrue("Gala.PLAN_PARARME apagado", Gala.PLAN_PARARME)
        val ids = rutaConPuntos()
        val act = abrir(vistaRuta = "mapa")
        Montaje.llamar(gala(act), "abrirRuta")
        val mapa = Montaje.leer(gala(act), "mapaRuta")!!
        Montaje.llamar(mapa, "alternarDonde")
        @Suppress("UNCHECKED_CAST")
        (Montaje.leer(mapa, "seQuedan") as MutableSet<String>).add(ids[2])
        Montaje.llamar(mapa, "yaLosGestione")
        foto(Montaje.raiz(act))
    }

    /**
     * v484 · Después de «Ya los gestioné» en «Dónde pararme», de vuelta en las
     * paradas: los 5 del primer lugar ya no salen y abajo lo dice, junto con
     * las 2 sin ubicación («5 gestionados · 2 sin ubicación»).
     */
    @Test fun galaRutaMapaGestionados() {
        soloGala()
        Assume.assumeTrue("Gala.OCULTAR_GESTIONADOS apagado", Gala.OCULTAR_GESTIONADOS)
        rutaConPuntos()
        val act = abrir(vistaRuta = "mapa")
        Montaje.llamar(gala(act), "abrirRuta")
        val mapa = Montaje.leer(gala(act), "mapaRuta")!!
        Montaje.llamar(mapa, "alternarDonde")
        Montaje.llamar(mapa, "yaLosGestione")
        Montaje.llamar(mapa, "alternarDonde")
        foto(Montaje.raiz(act))
    }

    /** v484 · Todas las que tienen punto, gestionadas: el aviso en medio del mapa y la cuenta abajo. */
    @Test fun galaRutaMapaTodasGestionadas() {
        soloGala()
        Assume.assumeTrue("Gala.OCULTAR_GESTIONADOS apagado", Gala.OCULTAR_GESTIONADOS)
        val ids = rutaConPuntos()
        mx.controla.convau.PrefsNativas.contexto()?.let {
            mx.controla.convau.GalaEstado.ponerGestionadosRuta(it, ids.dropLast(2).toSet())
        }
        val act = abrir(vistaRuta = "mapa")
        Montaje.llamar(gala(act), "abrirRuta")
        foto(Montaje.raiz(act))
    }

    /**
     * v485 · «Ya lo gestioné» en la tarjeta de la parada 3: la tarjeta se
     * cierra, abajo «Parada 3 · gestionado» con «Deshacer» y el botón de abajo
     * «1 gestionado · 2 sin ubicación». La tarjeta con el botón es la de
     * galaRutaMapa.
     */
    @Test fun galaRutaMapaTrasGestionarUno() {
        soloGala()
        Assume.assumeTrue("Gala.GESTIONAR_UNO apagado", Gala.GESTIONAR_UNO)
        val ids = rutaConPuntos()
        val act = abrir(vistaRuta = "mapa")
        Montaje.llamar(gala(act), "abrirRuta")
        val mapa = Montaje.leer(gala(act), "mapaRuta")!!
        Montaje.llamar(mapa, "elegir", ids[2])
        val dia = Montaje.leer(mapa, "dia") as mx.controla.convau.HoyGala.Dia
        Montaje.llamar(mapa, "yaLoGestione", dia.paradas.first { it.clienteId == ids[2] })
        foto(Montaje.raiz(act))
    }

    /**
     * v486 · Con los 150 m: dos casas a 280 m quedan en un solo lugar, cada una
     * a 140 m de «Párate aquí»; en «Ver nombres», «a 140 m» con «orilla»
     * debajo, en ámbar. Los demás de la ruta, ya gestionados.
     */
    @Test fun galaRutaDondeOrilla() {
        soloGala()
        Assume.assumeTrue("Gala.PARARME_150 apagado", Gala.PARARME_150)
        val ids = rutaConPuntos()
        val m = 6371000.0 * Math.PI / 180
        val lat = 23.7330 - 2000 / m
        val k = m * Math.cos(Math.toRadians(lat))
        val nuevos = mapOf(ids[0] to Pair(lat, -99.1640), ids[1] to Pair(lat, -99.1640 + 280 / k))
        @Suppress("UNCHECKED_CAST")
        val crudos = Montaje.leer(FirebaseNativeBridge, "clientesCrudos") as List<Pair<String, Map<String, Any?>>>
        Montaje.poner(FirebaseNativeBridge, "clientesCrudos", crudos.map { (id, c) ->
            val p = nuevos[id]
            if (p == null) id to c else id to (c + mapOf("domLat" to p.first, "domLng" to p.second))
        })
        mx.controla.convau.PrefsNativas.contexto()?.let {
            mx.controla.convau.GalaEstado.ponerGestionadosRuta(it, ids.drop(2).toSet())
        }
        val act = abrir(vistaRuta = "mapa")
        Montaje.llamar(gala(act), "abrirRuta")
        val mapa = Montaje.leer(gala(act), "mapaRuta")!!
        Montaje.llamar(mapa, "alternarDonde")
        Montaje.llamar(mapa, "alternarNombres")
        foto(Montaje.raiz(act))
    }

    /**
     * v488 · Elegir el lugar (Gala.ELEGIR_LUGAR): en «Dónde pararme», tocar el
     * número de la parada 7 (la otra cuadra) vuelve «Párate aquí» a su lugar
     * sin marcar el primero: su tarjeta con «LUGAR 1 DE …» y las paradas 6 · 7 · 8.
     */
    @Test fun galaRutaDondeElegido() {
        soloGala()
        Assume.assumeTrue("Gala.ELEGIR_LUGAR apagado", Gala.ELEGIR_LUGAR && Gala.PLAN_PARARME)
        val ids = rutaConPuntos()
        val act = abrir(vistaRuta = "mapa")
        Montaje.llamar(gala(act), "abrirRuta")
        val mapa = Montaje.leer(gala(act), "mapaRuta")!!
        Montaje.llamar(mapa, "alternarDonde")
        Montaje.llamar(mapa, "tocarLugar", ids[6])
        foto(Montaje.raiz(act))
    }

    // ── v475 · «Desde aquí» (Gala.DESDE_AQUI) ────────────────────────

    /** Un punto a `este` y `norte` metros del centro de las paradas de prueba (el de rutaConPuntos). */
    private fun cercaDelCentro(este: Double, norte: Double): Pair<Double, Double> {
        val m = 6371000.0 * Math.PI / 180
        return (23.7330 + norte / m) to (-99.1640 + este / (m * Math.cos(Math.toRadians(23.7330))))
    }

    /**
     * Parado a 60 m al sur del centro de la primera cuadra: las paradas 1 a 5
     * quedan a 150 m o menos (la 2, a 136 m: «orilla»). Paparazzi no dibuja
     * Google Maps: se ven los botones y la tarjeta.
     */
    @Test fun galaRutaDesdeAqui() {
        soloGala()
        rutaConPuntos()
        mx.controla.convau.HoyRutaMapa.yoFijo = cercaDelCentro(0.0, -60.0)
        val act = abrir(vistaRuta = "mapa")
        Montaje.llamar(gala(act), "abrirRuta")
        Montaje.llamar(Montaje.leer(gala(act), "mapaRuta")!!, "abrirAqui")
        foto(Montaje.raiz(act))
    }

    /** Con los nombres y su distancia (la de 136 m dice «orilla») y una ubicación de ±45 m. */
    @Test fun galaRutaDesdeAquiNombres() {
        soloGala()
        rutaConPuntos()
        mx.controla.convau.HoyRutaMapa.yoFijo = cercaDelCentro(0.0, -60.0)
        mx.controla.convau.HoyRutaMapa.precisionFija = 45.0
        val act = abrir(vistaRuta = "mapa")
        Montaje.llamar(gala(act), "abrirRuta")
        val mapa = Montaje.leer(gala(act), "mapaRuta")!!
        Montaje.llamar(mapa, "abrirAqui")
        Montaje.llamar(mapa, "alternarNombres")
        foto(Montaje.raiz(act))
    }

    /** Lejos de todas: nadie a 150 m, la más cercana y «Cómo llegar». */
    @Test fun galaRutaDesdeAquiNadie() {
        soloGala()
        rutaConPuntos()
        mx.controla.convau.HoyRutaMapa.yoFijo = cercaDelCentro(300.0, -300.0)
        val act = abrir(vistaRuta = "mapa")
        Montaje.llamar(gala(act), "abrirRuta")
        Montaje.llamar(Montaje.leer(gala(act), "mapaRuta")!!, "abrirAqui")
        foto(Montaje.raiz(act))
    }

    // ── v473 · «Cerca de mí» (Gala.CERCA_DE_MI) ──────────────────────

    /**
     * La cartera con la casa inventada alrededor de Ciudad Victoria: los
     * primeros 40 clientes en espiral, de 70 m a unos 2 km de donde está el
     * gestor (`yoFijo`). Paparazzi no dibuja Google Maps: se ve la tarjeta.
     */
    private fun cercaConPuntos(yo: Pair<Double, Double> = Pair(23.7330, -99.1640)): List<String> {
        val m = 6371000.0 * Math.PI / 180
        val conPunto = CarteraDePrueba.crudos.mapIndexed { i, (k, c) ->
            if (i >= 40) k to c else {
                val r = 70.0 + 48.0 * i
                val t = i * 2.39996
                k to (c + mapOf(
                    "domLat" to 23.7330 + r * Math.sin(t) / m,
                    "domLng" to -99.1640 + r * Math.cos(t) / (m * Math.cos(Math.toRadians(23.7330))),
                ))
            }
        }
        Montaje.poner(FirebaseNativeBridge, "clientesCrudos", conPunto)
        mx.controla.convau.HoyRutaMapa.sinMapa = true
        mx.controla.convau.HoyRutaMapa.yoFijo = yo
        mx.controla.convau.HoyRutaMapa.precisionFija = null
        mx.controla.convau.HoyRutaMapa.deshacerMs = 0L
        return conPunto.map { it.first }
    }

    @Test fun galaCerca() {
        soloGala()
        cercaConPuntos()
        val act = abrir()
        Montaje.llamar(gala(act), "abrirCerca")
        foto(Montaje.raiz(act))
    }

    @Test fun galaCercaTodos() {
        soloGala()
        cercaConPuntos()
        val act = abrir()
        Montaje.llamar(gala(act), "abrirCerca")
        Montaje.llamar(Montaje.leer(gala(act), "mapaRuta")!!, "alternarTodosCerca")
        foto(Montaje.raiz(act))
    }

    @Test fun galaCercaCliente() {
        soloGala()
        cercaConPuntos()
        val act = abrir()
        Montaje.llamar(gala(act), "abrirCerca")
        val mapa = Montaje.leer(gala(act), "mapaRuta")!!
        // El más cercano: el primero de la lista.
        val r = Montaje.leer(mapa, "cerca") as mx.controla.convau.Cercanos.Resultado
        Montaje.llamar(mapa, "elegirCerca", r.cerca.first().clienteId)
        foto(Montaje.raiz(act))
    }

    /** Desde Jaumave: nadie de la cartera a 1 km, y el más cercano con su punto. */
    @Test fun galaCercaNadie() {
        soloGala()
        cercaConPuntos(yo = Pair(23.4100, -99.3760))
        val act = abrir()
        Montaje.llamar(gala(act), "abrirCerca")
        foto(Montaje.raiz(act))
    }

    /**
     * v462 · Sin la cartera nativa (García, Honor X8: sin sesión nativa): el
     * día por cobro que sí llega y, debajo de la cifra, en ámbar, por qué y
     * qué hacer. Antes: «Hoy puedes contactar a» solo con las paradas.
     */
    @Test fun galaSinCartera() {
        soloGala()
        Montaje.poner(mx.controla.convau.FirebaseNativeBridge, "clientesCrudos", null)
        foto(Montaje.raiz(abrir()))
    }

    /** v463 · «Entrar con tu contraseña»: la ventana que abre el botón del aviso, encima de Hoy. */
    @Test fun galaSesionDialogo() {
        soloGala()
        Montaje.poner(mx.controla.convau.FirebaseNativeBridge, "clientesCrudos", null)
        val act = abrir()
        val raiz = Montaje.raiz(act)
        check(act.findViewById<android.view.View>(R.id.hygSesion).visibility == android.view.View.VISIBLE) {
            "sin sesión nativa, el aviso de Hoy tenía que traer el botón"
        }
        fotoDialogo(act, raiz) { Montaje.llamar(gala(act), "abrirSesion") }
    }

    /** v462 · Una zona larga enseña `topeZona` y abajo «Ver más» (aquí 8, para que quepa en la foto). */
    @Test fun galaZonaVerMas() {
        soloGala()
        val act = abrir()
        HoyPantallaGala.topeZona = 8
        val raiz = Montaje.raiz(act)
        val clave = zonaMasLarga(act)
        val dia = Montaje.leer(gala(act), "dia") as mx.controla.convau.HoyGala.Dia
        val total = dia.zonas.first { it.clave == clave }.porVisitar.size
        check(total > 16) { "la zona más larga de la cartera de prueba tiene $total: no alcanza para «Ver más» dos veces" }
        Montaje.llamar(gala(act), "abrirZona", clave)
        Reloj.asentar(raiz)
        val lista = act.findViewById<android.widget.LinearLayout>(R.id.hygZonaLista)
        check(lista.childCount == 9) { "esperaba 8 renglones y «Ver más»: ${lista.childCount}" }
        // Un toque: 16 renglones y otra vez «Ver más».
        lista.getChildAt(8).performClick()
        Reloj.asentar(raiz)
        check(lista.childCount == 17) { "después de «Ver más» esperaba 16 renglones y el botón: ${lista.childCount}" }
        act.findViewById<androidx.core.widget.NestedScrollView>(R.id.hygZona).scrollTo(0, lista.bottom)
        Reloj.asentar(raiz)
        foto(raiz)
        HoyPantallaGala.topeZona = 40
    }

    @Test fun galaConveniosDeHoy() {
        soloGala()
        val act = abrir()
        Montaje.llamar(gala(act), "abrirZona", mx.controla.convau.HoyContacto.CLAVE_CONVENIOS)
        foto(Montaje.raiz(act))
    }

    @Test fun galaDiaVacio() {
        soloGala()
        foto(Montaje.raiz(abrir(clientes = emptyList(), ruta = "[]")))
    }

    @Test fun galaSinCobrosConVencidos() {
        soloGala()
        // Nadie con día de pago hoy (lunes), pero con vencidos de otros días.
        val sinHoy = CarteraDePrueba.hoy.filter { it.base.diaPago != "Lunes" }
        foto(Montaje.raiz(abrir(clientes = sinHoy, ruta = "[]")))
    }
}
