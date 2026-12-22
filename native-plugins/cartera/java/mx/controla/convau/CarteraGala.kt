package mx.controla.convau

import android.annotation.SuppressLint
import android.graphics.drawable.GradientDrawable
import android.text.Editable
import android.text.TextWatcher
import android.view.HapticFeedbackConstants
import android.view.LayoutInflater
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.core.widget.NestedScrollView
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.getcapacitor.JSObject
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * CLIENTES EN GALA (v433) — lo que pinta CarteraSheet con Gala.CLIENTES
 * ═══════════════════════════════════════════════════════════════════
 *
 * El tablero «App-Clientes» del lienzo, en la MISMA Activity: CarteraSheet
 * sigue siendo la pantalla (abrir, repintar, buzón de datos, yaEstaAbierta,
 * cierre) y le pasa aquí lo que llega. Con el interruptor apagado esta
 * clase ni se crea. Ver PLAN-GALA.md §5.2–5.4.
 *
 * DOS MODOS (estado de presentación, CLAUDE.md §1):
 *   · INICIO — recientes, zonas (mapa o lista), «Para atender» y la
 *     entrada a Todos A–Z. Siempre SIN filtros: al volver se quitan.
 *   · LISTA — Todos, una zona o «Por completar», con sus dos filtros que
 *     ciclan, la cabecera de grupo pegada y el índice de letras.
 *
 * QUIÉN DECIDE QUÉ:
 *   · Estado y búsqueda: CarteraContrato, pedidos con
 *     CarteraNavegacion.cambioFiltro (el camino de siempre).
 *   · Grupos, orden, letras, textos, mensajes, «Por completar» y las
 *     cifras de «Para atender»: ClientesGala (puro, con JUnit).
 *   · Aquí: qué vista se ve, dibujo, movimiento y a quién se le avisa.
 *
 * LA CARTERA COMPLETA. El inicio cuenta sobre todos los clientes; las
 * listas, sobre lo filtrado. Cada vez que llega una cartera sin filtros
 * (los clientes distintos de gruposUrgencia suman kpis.total) se guarda:
 * de ahí salen el inicio, los recientes y el «de N» de los subtítulos.
 */
class CarteraGala(private val act: CarteraSheet) {

    companion object {
        /**
         * v434 · El atajo «Buscar» de Hoy: Clientes abre con el buscador
         * listo para escribir. Lo pone Hoy antes de cambiar de pestaña y se
         * apaga al usarlo (alVolver).
         */
        @Volatile @JvmStatic var buscarAlAbrir = false

        /**
         * v479 · El renglón «Para escribir hoy» de Hoy: Clientes abre con ese
         * filtro puesto. Lo pone Hoy antes de cambiar de pestaña y se apaga al
         * usarlo (alVolver).
         */
        @Volatile @JvmStatic var filtroAlAbrir: ClientesGala.Filtro? = null

        /** v469 · Solo las fotos de Paparazzi lo fijan: el «ahora» de los filtros por contacto. */
        @Volatile @JvmStatic var relojFijo: Long? = null

        /** v520 · Con este nombre se entera Clientes de lo que decide la agenda (AgendaContactos). */
        private const val QUIEN_AGENDA = "carteraGala"
    }

    private enum class Modo { INICIO, LISTA }

    private val ctx = act
    private val zonaHoraria: TimeZone = TimeZone.getDefault()

    /** Donde viven la memoria de mensajes y las PrefsNativas (el Context de la app). */
    private val ctxDatos: android.content.Context get() = PrefsNativas.contexto() ?: act.applicationContext

    // ── VISTAS ───────────────────────────────────────────────────────
    private val raiz = act.findViewById<FrameLayout>(R.id.crgRaiz)
    private val inicio = act.findViewById<NestedScrollView>(R.id.crgInicio)
    private val columna = act.findViewById<LinearLayout>(R.id.crgInicioColumna)
    private val lista = act.findViewById<FrameLayout>(R.id.crgLista)
    private val rv = act.findViewById<RecyclerView>(R.id.crgListaRv)
    private val pegada = act.findViewById<View>(R.id.crgPegada)
    private val vacio = act.findViewById<View>(R.id.crgVacio)
    private val indice = act.findViewById<LinearLayout>(R.id.crgIndice)
    private val burbuja = act.findViewById<TextView>(R.id.crgBurbuja)
    private val tituloInicio = act.findViewById<View>(R.id.crgTituloInicio)
    private val tituloLista = act.findViewById<View>(R.id.crgTituloLista)
    private val carteraTexto = act.findViewById<TextView>(R.id.crgCarteraTexto)
    private val gestorPunto = act.findViewById<View>(R.id.crgGestorPunto)
    private val listaJoya = act.findViewById<TextView>(R.id.crgListaJoya)
    private val listaTitulo = act.findViewById<TextView>(R.id.crgListaTitulo)
    private val listaSub = act.findViewById<TextView>(R.id.crgListaSub)
    /** v509 · «12 de 30 actualizados», a la derecha de la cuenta (Gala.ACTUALIZADOS). */
    private val listaActualizados = act.findViewById<TextView>(R.id.crgListaActualizados)
    /**
     * v542 · «Campañas» en la lista de una zona (Gala.LISTA_CAMPANAS): la hoja CampanasGala.
     * v547 · Y en «Todos los clientes» (Gala.CAMPANAS_TODOS), con los de toda la cartera.
     */
    private val campanas = act.findViewById<TextView>(R.id.crgCampanas)
    private val buscar = act.findViewById<EditText>(R.id.crgBuscar)
    private val borrar = act.findViewById<ImageButton>(R.id.crgBorrar)
    private val filtros = act.findViewById<View>(R.id.crgFiltros)
    private val filtroEstado = act.findViewById<View>(R.id.crgFiltroEstado)
    private val filtroEstadoValor = act.findViewById<TextView>(R.id.crgFiltroEstadoValor)
    private val filtroEstadoIcono = act.findViewById<ImageView>(R.id.crgFiltroEstadoIcono)
    private val filtroMensajes = act.findViewById<View>(R.id.crgFiltroMensajes)
    private val filtroMensajesValor = act.findViewById<TextView>(R.id.crgFiltroMensajesValor)
    private val filtroMensajesIcono = act.findViewById<ImageView>(R.id.crgFiltroMensajesIcono)
    private val filtroQuitar = act.findViewById<ImageButton>(R.id.crgFiltroQuitar)
    private val recientesBloque = act.findViewById<View>(R.id.crgRecientesBloque)
    private val recientes = act.findViewById<LinearLayout>(R.id.crgRecientes)
    private val zonasCuenta = act.findViewById<TextView>(R.id.crgZonasCuenta)
    private val vistaFondo = act.findViewById<View>(R.id.crgVistaFondo)
    private val vistaIndicador = act.findViewById<View>(R.id.crgVistaIndicador)
    private val vistaMapa = act.findViewById<TextView>(R.id.crgVistaMapa)
    private val vistaLista = act.findViewById<TextView>(R.id.crgVistaLista)
    private val mapaBloque = act.findViewById<View>(R.id.crgMapaBloque)
    private val mapaMarco = act.findViewById<FrameLayout>(R.id.crgMapaMarco)
    private val mapa = act.findViewById<MapaZonasView>(R.id.crgMapa)
    private val sinUbicarRotulo = act.findViewById<TextView>(R.id.crgSinUbicarRotulo)
    /** v474 · El marco del mapa de Google con las zonas (Gala.ZONAS_EN_MAPA); el mapa lo pone ZonasMapaGala. */
    private val mapaGoogle = act.findViewById<ZonasMapaMarco>(R.id.crgMapaGoogle)
    private val sinUbicar = act.findViewById<GalaFlujo>(R.id.crgSinUbicar)
    private val rejilla = act.findViewById<LinearLayout>(R.id.crgZonasRejilla)
    private val todos = act.findViewById<View>(R.id.crgTodos)
    private val todosSub = act.findViewById<TextView>(R.id.crgTodosSub)
    private val atVencidos = act.findViewById<View>(R.id.crgAtVencidos)
    private val atSinMensaje = act.findViewById<View>(R.id.crgAtSinMensaje)
    private val atPendiente = act.findViewById<View>(R.id.crgAtPendiente)
    private val atCompletar = act.findViewById<View>(R.id.crgAtCompletar)
    // v479 · «Para escribir hoy» (Gala.ESCRIBIR_MANANA).
    private val atEscribir = act.findViewById<View>(R.id.crgAtEscribir)
    private val ateCifra = act.findViewById<TextView>(R.id.crgAteCifra)
    private val ateDe = act.findViewById<TextView>(R.id.crgAteDe)
    private val ateTitulo = act.findViewById<TextView>(R.id.crgAteTitulo)
    private val ateSub = act.findViewById<TextView>(R.id.crgAteSub)
    private val ateIcono = act.findViewById<ImageView>(R.id.crgAteIcono)
    // v445 · Las pestañas de hoy y «Donde ibas» (Gala.MARCAS_HOY).
    private val pestanas = act.findViewById<View>(R.id.crgPestanas)
    /** v469 · La fila de filtros por contacto (Gala.FILTROS_CONTACTO); los botones los arma montarChips. */
    private val chips = act.findViewById<android.widget.HorizontalScrollView>(R.id.crgChips)
    private val chipsFila = act.findViewById<LinearLayout>(R.id.crgChipsFila)
    private val botonesFiltro = LinkedHashMap<ClientesGala.Filtro, TextView>()
    private val pestanaTodos = act.findViewById<TextView>(R.id.crgPestanaTodos)
    private val pestanaPor = act.findViewById<TextView>(R.id.crgPestanaPor)
    private val pestanaEscritos = act.findViewById<TextView>(R.id.crgPestanaEscritos)
    private val donde = act.findViewById<View>(R.id.crgDonde)
    private val dondeLista = act.findViewById<TextView>(R.id.crgDondeLista)
    private val dondeCliente = act.findViewById<View>(R.id.crgDondeCliente)
    private val dondeJoya = act.findViewById<TextView>(R.id.crgDondeJoya)
    private val dondeNombre = act.findViewById<TextView>(R.id.crgDondeNombre)
    private val dondeFrase = act.findViewById<TextView>(R.id.crgDondeFrase)
    private val dondeSigue = act.findViewById<View>(R.id.crgDondeSigue)
    private val dondeSigueJoya = act.findViewById<TextView>(R.id.crgDondeSigueJoya)
    private val dondeSigueNombre = act.findViewById<TextView>(R.id.crgDondeSigueNombre)
    private val dondeSigueDetalle = act.findViewById<TextView>(R.id.crgDondeSigueDetalle)
    private val dondeNadie = act.findViewById<View>(R.id.crgDondeNadie)
    private val dondeSeguir = act.findViewById<TextView>(R.id.crgDondeSeguir)

    // ── ESTADO DE PRESENTACIÓN ───────────────────────────────────────
    private var modo = Modo.INICIO
    private var tipoLista = ClientesGala.Lista.TODOS
    private var zonaKey: String? = null
    private var zonaTitulo: String? = null
    private var mensajes = ClientesGala.Mensajes.TODOS
    /** Espejo de lo que se le pidió a CarteraNavegacion. */
    private var estado = ""
    private var busqueda = ""
    private var busquedaPintada: String? = null
    private var vistaZonas = GalaEstado.vistaZonas(act)
    private var escribiendoPorCodigo = false
    private var inicioAnimado = false
    private var huellaRejilla = ""
    /** Ya se pidió una cartera sin filtros (para no pedirla en cada vuelta). */
    private var pidioCompleta = false
    /** v445 · La pestaña de hoy: Todos · Por escribir · Escritos hoy. */
    private var hoyFiltro = ClientesGala.Hoy.TODOS
    /** v445 · Al reabrir desde «Donde ibas»: bajar la lista hasta este cliente (una vez). */
    private var bajarA: String? = null
    /** v469 · El filtro de la fila (Gala.FILTROS_CONTACTO). */
    private var filtro = ClientesGala.Filtro.TODOS
    /** v474 · Las zonas en el mapa de Google (se crea la primera vez que se ve el «Mapa»). */
    private var zonasMapa: ZonasMapaGala? = null
    /** v474 · Cómo va la pantalla, para ponerle al día al mapa que se crea tarde. */
    private var actIniciada = false
    private var actReanudada = false

    // ── DATOS ────────────────────────────────────────────────────────
    private var kpiTotal = 0
    private var kpiVencidos = 0
    private var urg: List<GrupoZona> = emptyList()
    private var zonas: List<GrupoZona> = emptyList()
    /** De la última cartera completa (sin filtros). */
    private var completos: List<ClientesGala.Cli> = emptyList()
    private var zonasCompletas: List<GrupoZona> = emptyList()
    private var porId: Map<String, ClientesGala.Cli> = emptyMap()
    private var baseCompletar = 0
    private var pendientes = CampanaNav.conteo()

    /**
     * v558 · «Ocultar datos sensibles» (Gala.PRIVACIDAD, Privado), como se pintó la pantalla. Encendida,
     * de cada cliente solo salen su nombre, número y zona (y su WhatsApp): cli() quita el estado y las
     * listas van A–Z; sin filtros, «Campañas», «actualizados», «Donde ibas» ni «Para atender».
     */
    private var privado = GalaEstado.privado(act)

    private val semanas = Semanas()
    private val adaptador = CarteraGalaAdapter(
        alTocar = { c -> ocultarTeclado(); guardarLugar(c); act.verFichaGala(c.clienteId) },
        semana = { c -> semanas.de(c) },
        textoSemana = { d -> ClientesGala.textoSemana(d, System.currentTimeMillis(), zonaHoraria) },
        diaDelUltimoMensaje = { d -> ClientesGala.diaDelUltimoMensaje(d, System.currentTimeMillis(), zonaHoraria) },
        alWhatsApp = { c -> ocultarTeclado(); guardarLugar(c); abrirWhatsApp(c) },
        marca = { c -> if (privado) MarcasHoy.NADA else semanas.marca(c) },
        conSeguimiento = { hoyFiltro == ClientesGala.Hoy.ESCRITOS || filtro == ClientesGala.Filtro.ESCRITOS },
        sinDeuda = { c -> if (privado) null else sinDeudaDe(c) },
        nota = { c -> if (privado) null else notaDe(c) },
        alQuitarTodos = { pedirQuitarTodos() },
        cifras = { c -> if (privado) null else cifrasDe(c) },
        actualizado = { c -> if (privado) null else actualizadoDe(c) },
        sinWhatsApp = { c -> !privado && AgendaContactos.sinWhatsApp(ctx, c.clienteId, c.telefono) },
        campana = { c -> if (privado) null else campanaDe(c) },
        abono = { c -> if (privado) null else abonoDe(c) },
        ultimoAbono = { c -> if (privado) null else ultimoAbonoDe(c) },
        privado = { privado },
    )

    /** v520 · La pregunta de Android del permiso de contactos (Gala.AGENDA_WHATSAPP); se registra al montar. */
    private var lanzadorContactos: androidx.activity.result.ActivityResultLauncher<Array<String>>? = null

    /** v520 · Lo que decide la agenda (una marca nueva o que se va) se ve sin salir de la lista. */
    private val oyenteAgenda: (Boolean) -> Unit = { cambioMarcas -> if (cambioMarcas) adaptador.repintar() }

    // ── v499 · Lo del banco en el renglón (Gala.CIFRAS_EN_RENGLON) ───
    //
    // De la cartera cruda, la misma que lee la ficha (FichaConsulta.banco):
    // el mapa por cliente se arma una vez por cada cartera nueva; la cuenta
    // (FichaConsulta.renglon) es de unas cuantas llaves y se hace al pintar.

    private var crudosCifras: Any? = null
    private var crudoPorId: Map<String, Map<String, Any?>> = emptyMap()

    private fun cifrasDe(c: ClientesGala.Cli): FichaConsulta.Renglon? {
        if (!Gala.CIFRAS_EN_RENGLON) return null
        return try {
            val crudo = crudoDe(c) ?: return null
            FichaConsulta.renglon(crudo, relojFijo ?: System.currentTimeMillis(), zonaHoraria)
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.cifras", err)
            null
        }
    }

    /**
     * v551 · El % de su campaña en el renglón (Gala.CAMPANA_EN_LISTA): solo en la lista de una zona
     * (CampanasZona.conPorcentaje) y con la misma cuenta que la hoja «Campañas» (CampanasZona.enLista),
     * de la misma cartera cruda que lo del banco.
     */
    private fun campanaDe(c: ClientesGala.Cli): CampanasZona.EnLista? {
        if (!Gala.CAMPANA_EN_LISTA || !CampanasZona.conPorcentaje(tipoLista)) return null
        return try {
            val crudo = crudoDe(c) ?: return null
            CampanasZona.enLista(crudo, LecturaPax.hoyISO(relojFijo ?: System.currentTimeMillis(), zonaHoraria))
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.campana", err)
            null
        }
    }

    // ── v555 · Quién abona con gestor (Gala.ABONOS_EN_LISTA) ─────────
    //
    // Del campo `abonosGestor` que escribe la carga del banco (AbonosGestor):
    // los niveles se cuentan una vez por cartera nueva y por día, como «Sin
    // deuda»; el último abono del banco, al pintar (unas cuantas llaves).

    private var crudosAbonos: Any? = null
    private var diaAbonos = ""
    private var abonos: Map<String, AbonosGestor.Abonos> = emptyMap()

    /** v555 · Su nivel de abonos con gestor (insignia, renglón y filtro); null sin nivel o liquidado. */
    private fun abonoDe(c: ClientesGala.Cli): AbonosGestor.Abonos? {
        if (!Gala.ABONOS_EN_LISTA || c.estado == "liquidado") return null
        return try {
            val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return null
            val hoy = LecturaPax.hoyISO(relojFijo ?: System.currentTimeMillis(), zonaHoraria)
            if (crudos !== crudosAbonos || hoy != diaAbonos) {
                val m = HashMap<String, AbonosGestor.Abonos>()
                for ((k, v) in crudos) AbonosGestor.de(v, hoy)?.let { m[k] = it }
                abonos = m
                crudosAbonos = crudos
                diaAbonos = hoy
            }
            abonos[c.clienteId]
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.abono", err)
            null
        }
    }

    /** v555 · Su último abono del banco (`fechaUltAbono` con `importeUltAbono`), para el renglón nuevo. */
    private fun ultimoAbonoDe(c: ClientesGala.Cli): AbonosGestor.Ultimo? {
        if (!Gala.ABONOS_EN_LISTA) return null
        return try {
            val crudo = crudoDe(c) ?: return null
            AbonosGestor.ultimoAbono(crudo, LecturaPax.hoyISO(relojFijo ?: System.currentTimeMillis(), zonaHoraria))
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.ultimoAbono", err)
            null
        }
    }

    /** v555 · Un filtro guardado que este APK no enseña (su interruptor apagado) abre «Todos». */
    private fun vigente(f: ClientesGala.Filtro): ClientesGala.Filtro =
        if (f == ClientesGala.Filtro.ABONAN && !Gala.ABONOS_EN_LISTA) ClientesGala.Filtro.TODOS else f

    /** El cliente de la cartera cruda (el mapa se arma una vez por cartera nueva). */
    private fun crudoDe(c: ClientesGala.Cli): Map<String, Any?>? {
        val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return null
        if (crudos !== crudosCifras) {
            crudoPorId = crudos.toMap()
            crudosCifras = crudos
        }
        return crudoPorId[c.clienteId]
    }

    /**
     * v500 · ¿Va en «Cifras nuevas»? (Gala.CIFRAS_NUEVAS). Como el renglón,
     * sin «Sin deuda» vigente ni liquidado: ahí lo del banco ya no es lo que debe.
     */
    private fun cifrasNuevasDe(c: ClientesGala.Cli, ahora: Long): Boolean {
        if (!Gala.CIFRAS_NUEVAS || c.estado == "liquidado") return false
        return try {
            val crudo = crudoDe(c) ?: return false
            FichaConsulta.cifrasNuevas(crudo, ahora, zonaHoraria) && sinDeudaDe(c) == null
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.cifrasNuevas", err)
            false
        }
    }

    // ── v469 · Lo que piden los filtros por contacto ─────────────────
    //
    // Los intentos de 1000+ clientes (ContactoLector: los de este teléfono,
    // los de los otros, la memoria y el Centro) se leen una vez por refresco
    // de datos (refrescarContactos, junto con semanas.refrescar), no con cada
    // toque ni con cada letra del buscador. Las reglas: ClientesGala.

    private var lector: ContactoLector? = null
    private val volverCache = HashMap<String, Boolean>()
    private class DatoFiltro(val diaPago: Any?, val tipo: Any?, val noContactable: Boolean)
    /** De la cartera cruda (por identidad): día de pago, tipo y «No contactar». */
    private var crudosFiltros: Any? = null
    private var datosFiltros: Map<String, DatoFiltro> = emptyMap()

    private fun refrescarContactos() {
        lector = null
        volverCache.clear()
    }

    private fun datoFiltro(c: ClientesGala.Cli): DatoFiltro? = try {
        val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo()
        if (crudos == null) null else {
            if (crudos !== crudosFiltros) {
                val m = HashMap<String, DatoFiltro>(crudos.size)
                for ((k, v) in crudos) m[k] = DatoFiltro(v["diaPago"], v["tipo"], v["noContactable"] == true)
                datosFiltros = m
                crudosFiltros = crudos
            }
            datosFiltros[c.clienteId]
        }
    } catch (err: Throwable) {
        Traza.anota("CarteraGala.datoFiltro", err)
        null
    }

    private fun intentosDe(c: ClientesGala.Cli): List<Contacto.Intento> = try {
        (lector ?: ContactoLector(act).also { lector = it }).de(c.clienteId, c.telefono)
    } catch (err: Throwable) {
        Traza.anota("CarteraGala.intentos", err)
        emptyList()
    }

    private fun criterios(): ClientesGala.Criterios {
        val ahora = relojFijo ?: System.currentTimeMillis()
        return ClientesGala.Criterios(
            volver = { c ->
                volverCache.getOrPut(c.clienteId) {
                    ClientesGala.contactable(c, sinDeudaDe(c) != null, datoFiltro(c)?.noContactable == true) &&
                        ClientesGala.paraVolver(intentosDe(c), ahora, zonaHoraria)
                }
            },
            paganHoy = { c -> ClientesGala.pagaHoy(datoFiltro(c)?.diaPago, c.estado, ahora, zonaHoraria) },
            escrito = { c -> semanas.marca(c).hecho },
            sinDeuda = { c -> sinDeudaDe(c) != null },
            convenio = { c -> ClientesGala.esConvenio(datoFiltro(c)?.tipo) },
            apartado = { c -> apartadoDe(c, ahora) },
            cifrasNuevas = { c -> cifrasNuevasDe(c, ahora) },
            abono = { c -> abonoDe(c) },
        )
    }

    // ── v479 · «Escribirle mañana» (Gala.ESCRIBIR_MANANA) ───────────

    /** De la cartera cruda (por identidad): la marca `escribirManana` de cada apartado. */
    private var crudosEscribir: Any? = null
    private var marcas: Map<String, EscribirManana.Marca> = emptyMap()

    /** La marca del cliente (EscribirManana.leer); null si no está apartado o sin el interruptor. */
    private fun marcaDe(c: ClientesGala.Cli): EscribirManana.Marca? {
        if (!Gala.ESCRIBIR_MANANA) return null
        return try {
            val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return null
            if (crudos !== crudosEscribir) {
                val m = HashMap<String, EscribirManana.Marca>()
                for ((k, v) in crudos) EscribirManana.leer(v[EscribirManana.CAMPO])?.let { m[k] = it }
                marcas = m
                crudosEscribir = crudos
            }
            marcas[c.clienteId]
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.marca", err)
            null
        }
    }

    /** Dónde va el cliente apartado (EscribirManana.estado): con sus intentos, que dicen si ya le escribió. */
    private fun apartadoDe(c: ClientesGala.Cli, ahora: Long): EscribirManana.Estado? {
        val m = marcaDe(c) ?: return null
        return EscribirManana.estado(m, intentosDe(c), ahora, zonaHoraria)
    }

    /** Las cuentas de la tarjeta de «Para atender»: cada cliente de la cartera una vez. */
    private fun resumenEscribir(): EscribirManana.Resumen {
        val ahora = relojFijo ?: System.currentTimeMillis()
        val vistos = HashSet<String>()
        val estados = ArrayList<EscribirManana.Estado>()
        for (c in completos) {
            if (c.eco || !vistos.add(c.clienteId)) continue
            apartadoDe(c, ahora)?.let { estados.add(it) }
        }
        return EscribirManana.resumenDe(estados, zonaHoraria)
    }

    /**
     * «Quitar a todos» (v479: «… los de hoy»): pregunta antes (en la ventana de Gala) y quita la marca de
     * los de la lista. Solo los de la lista abierta: dentro de una zona, los de esa zona (los mismos que
     * cuenta el botón).
     */
    private fun pedirQuitarTodos() {
        val ahora = relojFijo ?: System.currentTimeMillis()
        val ids = LinkedHashSet<String>()
        for (c in completosDeLaLista()) {
            // v480 · Los de la lista: con HASTA_QUITARLO, también a los que ya les escribió.
            if (apartadoDe(c, ahora)?.enLista == true) ids.add(c.clienteId)
        }
        if (ids.isEmpty()) {
            avisar(if (EscribirManana.HASTA_QUITARLO) "Ya no hay nadie en la lista" else "Ya no falta nadie de hoy en la lista")
            return
        }
        try {
            android.app.AlertDialog.Builder(act, R.style.Theme_GalaDialogo)
                .setTitle(EscribirManana.confirmarTitulo(ids.size))
                .setMessage(EscribirManana.CONFIRMAR_TEXTO)
                .setNegativeButton("Cancelar", null)
                .setPositiveButton("Quitar") { _, _ -> quitarTodos(ids.toList()) }
                .show()
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.quitarTodos", err)
            avisar("No se pudo abrir la pregunta (" + (err.message ?: err.javaClass.simpleName) + ").")
        }
    }

    /** Una sola escritura a `clientes`: la marca de cada uno, en null (se borra). */
    private fun quitarTodos(ids: List<String>) {
        val rutas = LinkedHashMap<String, Any?>()
        for (id in ids) rutas[id + "/" + EscribirManana.CAMPO] = null
        val em = FirebaseNativeBridge.escribir("update", "clientes", rutas) { error ->
            if (error != null) {
                Traza.anota("CarteraGala.quitarTodos", error)
                act.runOnUiThread { avisar("No se pudieron quitar: $error") }
            }
        }
        if (em.motivo != null) {
            Traza.anota("CarteraGala.quitarTodos", em.motivo ?: "")
            avisar("No se pudieron quitar: " + em.motivo)
            return
        }
        avisar(EscribirManana.avisoQuitados(ids.size))
    }

    /** Un aviso abajo, sobre Clientes. */
    private fun avisar(texto: String) {
        try {
            com.google.android.material.snackbar.Snackbar.make(raiz, texto, com.google.android.material.snackbar.Snackbar.LENGTH_LONG).show()
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.avisar", err)
        }
    }

    /** v469 · En «Para volver a escribir», cada renglón dice cuándo fue su último intento. */
    private fun notaDe(c: ClientesGala.Cli): MarcasHoy.Linea? {
        if (Gala.FILTROS_CONTACTO && filtro == ClientesGala.Filtro.ESCRIBIR_HOY && modo == Modo.LISTA) return notaEscribir(c)
        if (Gala.FILTROS_CONTACTO && filtro == ClientesGala.Filtro.CIFRAS_NUEVAS && modo == Modo.LISTA) return notaCifras(c)
        if (!Gala.FILTROS_CONTACTO || filtro != ClientesGala.Filtro.VOLVER || modo != Modo.LISTA) return null
        val (corto, leer) = ClientesGala.notaVolver(intentosDe(c), relojFijo ?: System.currentTimeMillis(), zonaHoraria) ?: return null
        return MarcasHoy.Linea(corto, MarcasHoy.Icono.RELOJ, false, leer)
    }

    /** v500 · En «Cifras nuevas», cada renglón dice de cuándo son: «Datos del 8 nov · ayer». */
    private fun notaCifras(c: ClientesGala.Cli): MarcasHoy.Linea? = try {
        val crudo = crudoDe(c)
        val t = if (crudo == null) null else FichaConsulta.notaCifrasNuevas(crudo, relojFijo ?: System.currentTimeMillis(), zonaHoraria)
        if (t == null) null else MarcasHoy.Linea(t, MarcasHoy.Icono.RELOJ, false, "Cifras del banco: " + t.lowercase())
    } catch (err: Throwable) {
        Traza.anota("CarteraGala.notaCifras", err)
        null
    }

    /**
     * v479 · En «Escribir hoy»: «Apartado anoche» con el separador o, si todavía
     * descansa (la regla de los 3 días), «Descansa hasta el miércoles 14» en ámbar.
     */
    private fun notaEscribir(c: ClientesGala.Cli): MarcasHoy.Linea? {
        val m = marcaDe(c) ?: return null
        val ahora = relojFijo ?: System.currentTimeMillis()
        val intentos = intentosDe(c)
        EscribirManana.descansa(intentos, ahora, zonaHoraria)?.let {
            return MarcasHoy.Linea(it, MarcasHoy.Icono.RELOJ, false, it, ambar = true)
        }
        val t = EscribirManana.nota(m, ahora, zonaHoraria)
        return MarcasHoy.Linea(t, MarcasHoy.Icono.SEPARADOR, false, t)
    }

    /** v469 · Los clientes de la lista abierta SIN búsqueda ni filtros: los números de la fila. */
    private fun completosDeLaLista(): List<ClientesGala.Cli> = when (tipoLista) {
        ClientesGala.Lista.ZONA -> {
            val g = zonasCompletas.firstOrNull { it.zonaKey == zonaKey }
            if (g == null) clientesDeLaLista() else g.clientes.map { cli(it, g) }
        }
        else -> completos
    }

    /** v458 · La cartera cruda vista por última vez (por identidad) y sus «Sin deuda» vigentes. */
    private var crudosSinDeuda: Any? = null
    private var diaSinDeuda = ""
    private var sinDeudas: Map<String, String> = emptyMap()

    /** v458 · «SIN DEUDA · hasta mié 14» si el cliente está marcado sin deuda hoy (SinDeuda); null si no. */
    private fun sinDeudaDe(c: ClientesGala.Cli): String? {
        if (!Gala.SIN_DEUDA) return null
        return try {
            val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return null
            val ahora = System.currentTimeMillis()
            val hoy = MarcasHoy.dia(ahora, zonaHoraria)
            if (crudos !== crudosSinDeuda || hoy != diaSinDeuda) {
                val m = HashMap<String, String>()
                for ((k, v) in crudos) {
                    val h = v["sinDeudaHasta"] ?: continue
                    if (SinDeuda.vigente(h, ahora, zonaHoraria)) m[k] = SinDeuda.etiqueta(h, zonaHoraria)
                }
                sinDeudas = m
                crudosSinDeuda = crudos
                diaSinDeuda = hoy
            }
            sinDeudas[c.clienteId]
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.sinDeuda", err)
            null
        }
    }

    /** v509 · La cartera cruda vista por última vez (por identidad), el día y sus «Actualizado» vigentes. */
    private var crudosActualizados: Any? = null
    private var diaActualizados = ""
    private var actualizados: Map<String, Actualizado.Marca> = emptyMap()

    /**
     * v509 · La marca si las cifras del cliente siguen al día (Actualizado, Gala.ACTUALIZADOS); null
     * si no o si está liquidado. El mapa se arma una vez por cartera nueva y por día, como «Sin deuda».
     */
    private fun actualizadoDe(c: ClientesGala.Cli): Actualizado.Marca? {
        if (!Gala.ACTUALIZADOS || c.estado == "liquidado") return null
        return try {
            val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return null
            val ahora = relojFijo ?: System.currentTimeMillis()
            val hoy = MarcasHoy.dia(ahora, zonaHoraria)
            if (crudos !== crudosActualizados || hoy != diaActualizados) {
                val m = HashMap<String, Actualizado.Marca>()
                for ((k, v) in crudos) Actualizado.marca(v, ahora, zonaHoraria)?.let { m[k] = it }
                actualizados = m
                crudosActualizados = crudos
                diaActualizados = hoy
            }
            actualizados[c.clienteId]
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.actualizado", err)
            null
        }
    }

    /**
     * v509 · «12 de 30 actualizados» a la derecha de la cuenta (Gala.ACTUALIZADOS): los de la
     * lista con las cifras al día o «Sin deuda», sin los liquidados (Actualizado.contar). Buscando
     * o sin ninguno, no sale. Va la forma más completa que quepa sin recortar la cuenta.
     */
    private fun pintarActualizados(r: ClientesGala.Resultado) {
        if (!Gala.ACTUALIZADOS || privado || busqueda.isNotBlank()) {
            listaActualizados.visibility = View.GONE
            return
        }
        try {
            val (listos, total) = Actualizado.contar(r.items) { c -> sinDeudaDe(c) != null || actualizadoDe(c) != null }
            val cabe = anchoCuenta() - listaSub.paint.measureText(listaSub.text.toString()).toInt() - Gala.dp(ctx, 8f)
            GalaActualizado.cuenta(listaActualizados, Actualizado.cuentas(listos, total), Actualizado.cuentaLeer(listos, total), cabe)
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.actualizados", err)
            listaActualizados.visibility = View.GONE
        }
    }

    /**
     * v509 · Lo ancho del renglón de la cuenta (px): la pantalla menos el relleno de la cabecera
     * (20 + 20), volver (48), el margen del título (12) y la joya de la zona si va (36 + 12), los
     * de cr_cartera_gala.xml. v542 · Y el botón «Campañas» si va (su ancho y su margen de 8).
     */
    private fun anchoCuenta(): Int {
        val pantalla = listaSub.rootView.width.takeIf { it > 0 } ?: ctx.resources.displayMetrics.widthPixels
        val joya = if (listaJoya.visibility == View.VISIBLE) Gala.dp(ctx, 36f + 12f) else 0
        return pantalla - Gala.dp(ctx, 20f + 20f + 48f + 12f) - joya - anchoCampanas()
    }

    /** v542 · Lo que ocupa «Campañas» en la cabecera (px), o 0 si no va. */
    private fun anchoCampanas(): Int {
        if (campanas.visibility != View.VISIBLE) return 0
        val ancho = campanas.width.takeIf { it > 0 } ?: run {
            val libre = View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED)
            campanas.measure(libre, libre)
            campanas.measuredWidth
        }
        return ancho + Gala.dp(ctx, 8f)
    }

    /**
     * v542 · «Campañas» (Gala.LISTA_CAMPANAS) solo en la lista de una zona, sin buscar y con el lector
     * del Bluebird (PaxBluebird.hayLector, como «Mandar a la PAX» de la ficha): sin Bluebird la hoja
     * nunca se llenaría. v547 · También en «Todos los clientes» (Gala.CAMPANAS_TODOS); nunca en
     * «Por completar» (es una lista de tarea).
     */
    private fun pintarCampanas() {
        val va = try {
            Gala.LISTA_CAMPANAS && !privado && listaConCampanas() && busqueda.isBlank() &&
                Gala.LECTOR_BANCO && PaxBluebird.hayLector(LecturaPaxNube.lector())
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.campanas", err)
            false
        }
        campanas.visibility = if (va) View.VISIBLE else View.GONE
        // TalkBack dice de quiénes es la hoja que abre.
        campanas.contentDescription =
            if (tipoLista == ClientesGala.Lista.TODOS) CampanasZona.BOTON_LEER_TODOS else CampanasZona.BOTON_LEER
    }

    /**
     * v547 · Las listas con «Campañas»: la de una zona y, con Gala.CAMPANAS_TODOS, la de todos, ya con la
     * cartera completa (sin ella, la hoja diría que nadie debe).
     */
    private fun listaConCampanas(): Boolean = when (tipoLista) {
        ClientesGala.Lista.ZONA -> true
        ClientesGala.Lista.TODOS -> Gala.CAMPANAS_TODOS && completos.isNotEmpty()
        ClientesGala.Lista.COMPLETAR -> false
    }

    /**
     * v542 · La hoja de campañas de la zona abierta (CampanasGala); si ya está, se repinta (CLAUDE.md §7).
     * v547 · Desde «Todos los clientes», la de toda la cartera (CampanasZona.TODOS): sin búsqueda ni filtros.
     */
    private fun abrirCampanas() {
        if (CampanasGala.yaEstaAbierta()) {
            CampanasGala.repintarSiEstaAbierta()
            return
        }
        if (!listaConCampanas()) return
        val zKey = if (tipoLista == ClientesGala.Lista.TODOS) CampanasZona.TODOS else zonaKey ?: return
        val zTitulo = if (tipoLista == ClientesGala.Lista.TODOS) CampanasZona.TITULO_TODOS else zonaTitulo ?: ""
        ocultarTeclado()
        val hoja = CampanasGala.nueva(zKey, zTitulo, completosDeLaLista()) { id -> act.verFichaGala(id) }
        val abrio = try {
            ShellNav.mostrarUnaSola(act.supportFragmentManager, CampanasGala.ETIQUETA, hoja)
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.abrirCampanas", err)
            false
        }
        if (!abrio) avisar("No se pudo abrir «Campañas». Toca otra vez.")
    }

    /** v445 · Desde qué lista se abrió esta ficha (o este WhatsApp): lo que lee «Donde ibas». */
    private fun guardarLugar(c: ClientesGala.Cli) {
        if (!Gala.MARCAS_HOY || modo != Modo.LISTA) return
        GalaEstado.guardarLugar(ctx, MarcasHoy.Lugar(tipoLista, zonaKey, zonaTitulo, estado, mensajes, hoyFiltro,
            c.clienteId, System.currentTimeMillis(), filtro))
    }

    /** v442 · WhatsApp directo desde el renglón, sin abrir la ficha (GalaWhatsApp decide con la puerta). */
    private fun abrirWhatsApp(c: ClientesGala.Cli) = GalaWhatsApp.abrir(act, ClientesGala.telefonoDe(c), c.clienteId)

    private val gestorLm = LinearLayoutManager(act)

    private val ESTADOS = listOf("" to "Todos", "vencido" to "Vencidos", "activo" to "Activos",
        "liquidado" to "Liquidados", "ruta" to "Ruta")
    private val MENSAJES = listOf(ClientesGala.Mensajes.TODOS to "Todos",
        ClientesGala.Mensajes.SIN to "Sin mensaje", ClientesGala.Mensajes.CON to "Con mensaje")

    // ═════════════════════════════════════════════════════════════════
    // MONTAJE
    // ═════════════════════════════════════════════════════════════════

    fun montar() {
        // v520 · Antes de que la Activity arranque: después ya no se puede registrar (como HoyRutaMapa).
        if (Gala.AGENDA_WHATSAPP) {
            try {
                lanzadorContactos = act.registerForActivityResult(
                    androidx.activity.result.contract.ActivityResultContracts.RequestMultiplePermissions()
                ) { AgendaContactos.trasPedirPermiso(ctx) }
                AgendaContactos.alCambiar(QUIEN_AGENDA, oyenteAgenda)
            } catch (err: Throwable) {
                Traza.anota("CarteraGala.agenda", err)
            }
        }
        try {
            act.window.statusBarColor = ContextCompat.getColor(ctx, R.color.gala_fondo)
            act.window.navigationBarColor = ContextCompat.getColor(ctx, R.color.gala_fondo)
            Gala.barrasDelSistema(act)
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.barras", err)
        }
        // El fondo con su luz y su grano. La cabecera va encima, sin fondo
        // propio: lo que corre está debajo de ella en la columna y se
        // desvanece al llegarle (requiresFadingEdge en el XML).
        raiz.background = GalaFondo(ctx)

        gestorPunto.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Gala.colorGestor(ctx, gestor()))
        }
        act.findViewById<View>(R.id.crgNuevo).apply {
            background = GalaPiezas.vidrio(ctx, 24f, ContextCompat.getColor(ctx, R.color.gala_oro_velo_suave),
                ContextCompat.getColor(ctx, R.color.gala_oro_borde))
            setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                act.nuevoClienteGala()
            }
        }
        act.findViewById<View>(R.id.crgVolver).apply {
            background = GalaPiezas.vidrio(ctx, 24f, Gala.tono(ctx, 0x0DFFFFFF), ContextCompat.getColor(ctx, R.color.gala_borde_fuerte))
            setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                volver()
            }
        }
        // v542 · La pastilla en oro, como la de «Nuevo cliente».
        campanas.text = CampanasZona.BOTON
        campanas.contentDescription = CampanasZona.BOTON_LEER
        campanas.background = GalaPiezas.vidrio(ctx, 24f, ContextCompat.getColor(ctx, R.color.gala_oro_velo_suave),
            ContextCompat.getColor(ctx, R.color.gala_oro_borde))
        campanas.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            abrirCampanas()
        }

        montarBuscador()
        montarFiltros()
        montarPestanas()
        montarChips()
        montarDonde()
        montarZonas()
        montarAtender()
        acomodarPrivado()
        montarLista()

        todos.background = GradientDrawable(
            GradientDrawable.Orientation.TL_BR, intArrayOf(Gala.tono(ctx, 0x24D9C08A), Gala.tono(ctx, 0x08FFFFFF))
        ).apply {
            cornerRadius = Gala.dpF(ctx, 24f)
            setStroke(Gala.dp(ctx, 1f), ContextCompat.getColor(ctx, R.color.gala_oro_borde_suave))
        }
        act.findViewById<View>(R.id.crgTodosAz).background = GalaPiezas.oro(ctx, 16f)
        todos.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            abrirLista(ClientesGala.Lista.TODOS)
        }
    }

    private fun gestor(): String = try { PrefsNativas.texto("gestorActivo") } catch (_: Throwable) { "" }

    /** «Angel», «García»: el primer nombre del gestor, o "" si no se sabe. */
    private fun nombreGestor(): String =
        (AjustesContrato.NOMBRE_GESTOR[gestor()] ?: "").trim().split(Regex("\\s+")).firstOrNull() ?: ""

    // ═════════════════════════════════════════════════════════════════
    // LO QUE LLEGA
    // ═════════════════════════════════════════════════════════════════

    /**
     * El punto único de entrada, al abrir y en cada actualización. Lo
     * llama CarteraSheet.aplicarActualizacion con los grupos ya leídos.
     */
    fun aplicar(total: Int, vencidos: Int, gruposUrgencia: List<GrupoZona>, gruposZona: List<GrupoZona>) {
        // v542 · Lo que leyó el Bluebird llega con la cartera: la hoja «Campañas» abierta se repinta.
        if (Gala.LISTA_CAMPANAS) {
            try { CampanasGala.repintarSiEstaAbierta() } catch (err: Throwable) { Traza.anota("CarteraGala.repintarCampanas", err) }
        }
        kpiTotal = total
        kpiVencidos = vencidos
        urg = gruposUrgencia
        zonas = gruposZona

        val todosAhora = clientesDe(gruposUrgencia)
        val distintos = todosAhora.mapTo(HashSet()) { it.clienteId }.size
        val completa = distintos == total
        if (completa) {
            completos = todosAhora
            zonasCompletas = gruposZona.filter { it.clientes.isNotEmpty() }
            // Un tono distinto para cada zona de la cartera (ver GalaJoyas).
            // v434: de la cartera nativa cruda, la misma lista que registra
            // Hoy, para que una zona salga del mismo tono en las dos.
            val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo()
            if (crudos != null) GalaJoyas.registrarCrudos(crudos)
            else GalaJoyas.registrar(zonasCompletas.map { it.zonaTitulo })
            porId = todosAhora.associateBy { it.clienteId }
            baseCompletar = todosAhora.count { ClientesGala.porCompletar(it) }
            pidioCompleta = false
        } else if (modo == Modo.INICIO) {
            // El inicio es sin filtros: si quedaron puestos (de otra visita),
            // se quitan y se pide la cartera completa UNA vez. Al abrir, el
            // aviso de cambioFiltro no repinta (Cartera todavía no cuenta
            // como abierta) y sin esto el inicio se quedaba vacío.
            quitarFiltrosDelContrato()
            if (!pidioCompleta) {
                pidioCompleta = true
                act.pedirDatosGala()
            }
        }
        semanas.refrescar()
        refrescarContactos()

        if (modo == Modo.INICIO) {
            pintarInicio(animar = !inicioAnimado)
            inicioAnimado = true
        } else {
            pintarLista(animar = false)
        }
    }

    /** «Ver los vencidos» desde Hoy con Clientes vivo debajo. */
    fun ponerFiltros(f: CarteraContrato.Filtros) {
        if (privado) return
        if (f.estado == "vencido" && f.busqueda.isEmpty()) {
            estado = "vencido"
            busqueda = ""
            ponerTextoBuscador("")
            abrirLista(ClientesGala.Lista.TODOS, pedirFiltros = false)
        }
    }

    /** Al crearse: si viene con «vencidos» (desde Hoy), abre esa lista. */
    fun arrancarCon(f: CarteraContrato.Filtros?) {
        if (!privado && f != null && f.estado == "vencido" && f.busqueda.isEmpty() && f.tipo.isEmpty()) {
            estado = "vencido"
            abrirLista(ClientesGala.Lista.TODOS, pedirFiltros = false, animar = false)
        } else if (f != null && !f.vacios()) {
            quitarFiltrosDelContrato()
        }
    }

    fun pendientes(n: Int) {
        pendientes = n
        pintarAtender()
    }

    /** onResume: pudo cambiar la memoria de mensajes (se mandó uno) o los recientes. */
    fun alVolver() {
        revisarPrivado()
        // v469 · Pudo haber intentos nuevos (un mensaje, un WhatsApp, los de otro teléfono).
        refrescarContactos()
        if (semanas.refrescar() || Gala.FILTROS_CONTACTO) {
            // v445 · Con las pestañas, una marca nueva cambia qué renglones van: se rearma.
            if (modo == Modo.LISTA) {
                if (Gala.MARCAS_HOY) pintarLista(animar = false) else adaptador.repintar()
            } else pintarAtender()
        } else if (Gala.TOCA_SEGUIMIENTO && modo == Modo.LISTA &&
            (hoyFiltro == ClientesGala.Hoy.ESCRITOS || filtro == ClientesGala.Filtro.ESCRITOS)) {
            // v454 · Sin marcas nuevas, la hora sí avanzó: «seguimiento 11:02» pasa a «toca seguimiento».
            adaptador.repintar()
        }
        if (modo == Modo.INICIO) {
            pintarRecientes(animar = false)
            pintarDonde()
        }
        if (buscarAlAbrir) {
            buscarAlAbrir = false
            enfocarBuscador()
        }
        // v479 · El renglón «Para escribir hoy» de Hoy.
        filtroAlAbrir?.let { f ->
            filtroAlAbrir = null
            if (Gala.FILTROS_CONTACTO && !privado) abrirLista(ClientesGala.Lista.TODOS, filtroInicial = f)
        }
        // v520 · La agenda: la primera vez en este teléfono se pide el permiso de contactos;
        // con él, una revisión (la regla de los 15 minutos avanza sola).
        AgendaContactos.alVolverAClientes(ctx) {
            try {
                lanzadorContactos?.launch(AgendaContactos.PERMISOS)
            } catch (err: Throwable) {
                Traza.anota("CarteraGala.pedirContactos", err)
            }
        }
    }

    /** v434 · El atajo «Buscar» de Hoy: el cursor en el buscador y el teclado arriba. */
    private fun enfocarBuscador() {
        try {
            buscar.requestFocus()
            // La ventana todavía no tiene el foco en onResume: el teclado se pide un momento después.
            buscar.postDelayed({
                try {
                    buscar.requestFocus()
                    (act.getSystemService(android.content.Context.INPUT_METHOD_SERVICE) as? InputMethodManager)
                        ?.showSoftInput(buscar, InputMethodManager.SHOW_IMPLICIT)
                } catch (err: Throwable) {
                    Traza.anota("CarteraGala.teclado", err)
                }
            }, 250L)
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.enfocarBuscador", err)
        }
    }

    /** Atrás del sistema: en una lista vuelve al inicio. true = lo atendió. */
    fun atras(): Boolean {
        if (modo == Modo.LISTA) {
            volver()
            return true
        }
        return false
    }

    fun destruir() {
        // v520 · Suelta el aviso de la agenda: no retiene esta pantalla.
        AgendaContactos.soltar(QUIEN_AGENDA, oyenteAgenda)
        try { mapa.destruir() } catch (err: Throwable) { Traza.anota("CarteraGala.destruir", err) }
        try { zonasMapa?.destruir() } catch (err: Throwable) { Traza.anota("CarteraGala.destruirZonas", err) }
        zonasMapa = null
    }

    // v474 · El ciclo de vida del mapa de Google (lo manda CarteraSheet).
    fun alIniciar() {
        actIniciada = true
        zonasMapa?.alIniciar()
    }

    fun alReanudar() {
        actReanudada = true
        zonasMapa?.alReanudar()
    }

    fun alPausar() {
        actReanudada = false
        zonasMapa?.alPausar()
    }

    fun alDetener() {
        actIniciada = false
        zonasMapa?.alDetener()
    }

    fun pocaMemoria() {
        zonasMapa?.pocaMemoria()
    }

    private fun clientesDe(grupos: List<GrupoZona>): List<ClientesGala.Cli> {
        val out = ArrayList<ClientesGala.Cli>()
        for (g in grupos) for (c in g.clientes) out.add(cli(c, g))
        return out
    }

    private fun cli(c: ClienteCartera, g: GrupoZona): ClientesGala.Cli {
        if (privado) return cliPrivado(c, g)
        return ClientesGala.Cli(
            clienteId = c.clienteId, nombre = c.nombre, numCliente = c.numCliente, telefono = c.telefono,
            zonaKey = g.zonaKey, zonaTitulo = g.zonaTitulo, estado = c.estado, eco = c.esEcoZona,
        )
    }

    /**
     * v558 · Sin su estado (ni «VENCIDO», ni el grupo de los vencidos arriba, ni el eco apagado) y, si está
     * en «Cambio de domicilio», en su zona original: esa zona es un estado, no una dirección (Privado.zona).
     */
    private fun cliPrivado(c: ClienteCartera, g: GrupoZona): ClientesGala.Cli {
        var clave = g.zonaKey
        var titulo = g.zonaTitulo
        if (clave == FichaAcciones.ZONA_NC) {
            val original = FirebaseNativeBridge.clientesCrudosParaEspejo()?.let { crudos ->
                if (crudos !== crudosCifras) {
                    crudoPorId = crudos.toMap()
                    crudosCifras = crudos
                }
                crudoPorId[c.clienteId]?.get("zonaOriginal") as? String
            }
            titulo = Privado.zona(clave, original.orEmpty())
            clave = titulo.ifEmpty { CarteraContrato.SIN_ZONA }
        }
        return ClientesGala.Cli(
            clienteId = c.clienteId, nombre = c.nombre, numCliente = c.numCliente, telefono = c.telefono,
            zonaKey = clave, zonaTitulo = titulo, estado = "", eco = false,
        )
    }

    /** v558 · ¿Cambió «Ocultar datos sensibles» desde la última vez? Se rehace todo, desde el inicio. */
    private fun revisarPrivado() {
        val ahora = GalaEstado.privado(ctx)
        if (ahora == privado) return
        privado = ahora
        if (modo == Modo.LISTA) volver()
        huellaRejilla = ""
        acomodarPrivado()
        aplicar(kpiTotal, kpiVencidos, urg, zonas)
    }

    /** v558 · «Para atender» (vencidos, pagan hoy, pendientes…), con su rótulo, y «Donde ibas». */
    private fun acomodarPrivado() {
        val v = if (privado) View.GONE else View.VISIBLE
        for (id in intArrayOf(R.id.crgAtenderRotulo, R.id.crgAtenderFila1, R.id.crgAtenderFila2)) act.findViewById<View>(id).visibility = v
        if (privado) {
            atEscribir.visibility = View.GONE
            donde.visibility = View.GONE
        } else if (Gala.ESCRIBIR_MANANA && Gala.FILTROS_CONTACTO) atEscribir.visibility = View.VISIBLE
    }

    // ═════════════════════════════════════════════════════════════════
    // EL BUSCADOR
    // ═════════════════════════════════════════════════════════════════

    private fun montarBuscador() {
        buscar.background = GalaPiezas.vidrio(ctx, 26f, ContextCompat.getColor(ctx, R.color.gala_campo),
            ContextCompat.getColor(ctx, R.color.gala_borde_fuerte), conToque = false)
        buscar.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun afterTextChanged(s: Editable?) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                val texto = s?.toString() ?: ""
                borrar.visibility = if (texto.isEmpty()) View.GONE else View.VISIBLE
                if (escribiendoPorCodigo) return
                busqueda = texto
                // Escribir en el inicio abre Todos ya filtrada (como la v428).
                if (modo == Modo.INICIO && count > 0 && texto.isNotBlank()) {
                    abrirLista(ClientesGala.Lista.TODOS, pedirFiltros = false)
                }
                pedirFiltros()
            }
        })
        borrar.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            buscar.setText("")
        }
    }

    private fun ponerTextoBuscador(t: String) {
        escribiendoPorCodigo = true
        try { buscar.setText(t) } finally { escribiendoPorCodigo = false }
        borrar.visibility = if (t.isEmpty()) View.GONE else View.VISIBLE
    }

    private fun ocultarTeclado() {
        try {
            (act.getSystemService(android.content.Context.INPUT_METHOD_SERVICE) as? InputMethodManager)
                ?.hideSoftInputFromWindow(buscar.windowToken, 0)
            buscar.clearFocus()
        } catch (err: Throwable) {
            Traza.anota("CarteraGala.teclado", err)
        }
    }

    /** Le pide al contrato el estado y la búsqueda de ahora (el tipo, siempre vacío). */
    private fun pedirFiltros() {
        val d = JSObject()
        d.put("estado", estado)
        d.put("tipo", "")
        d.put("busqueda", busqueda)
        CarteraNavegacion.cambioFiltro(d)
    }

    private fun quitarFiltrosDelContrato() {
        val f = CarteraNavegacion.filtrosParaMostrar()
        if (f == null || f.vacios()) return
        estado = ""
        busqueda = ""
        val d = JSObject()
        d.put("estado", "")
        d.put("tipo", "")
        d.put("busqueda", "")
        CarteraNavegacion.cambioFiltro(d)
    }

    // ═════════════════════════════════════════════════════════════════
    // INICIO
    // ═════════════════════════════════════════════════════════════════

    private fun pintarInicio(animar: Boolean) {
        val total = kpiTotal
        val nombre = nombreGestor()
        carteraTexto.text = (if (nombre.isEmpty()) "Tu cartera" else "Cartera de $nombre") + " · " + ClientesGala.clientes(total)
        if (modo == Modo.INICIO) buscar.hint = ClientesGala.buscadorInicio(total)
        todosSub.text = ClientesGala.clientes(total) + " · con índice de letras"
        pintarDonde()
        pintarRecientes(animar)
        pintarZonas(animar)
        pintarAtender()
        if (animar) {
            val bloques = listOf(recientesBloque, act.findViewById<View>(R.id.crgZonasCabeza), mapaBloque, rejilla, donde)
            GalaMov.aparecer(bloques[0], 200L, 500L)
            GalaMov.subir(bloques[1], 260L, 18f, 600L)
            for (b in bloques.drop(2)) GalaMov.subir(b, 320L, 18f, 600L)
            for (i in 0 until columna.childCount) {
                val h = columna.getChildAt(i)
                if (h !in bloques) GalaMov.subir(h, 380L + i * 20L, 18f, 600L)
            }
        }
    }

    // ── Vistos hace poco ─────────────────────────────────────────────

    private fun pintarRecientes(animar: Boolean) {
        val gente = GalaEstado.recientes(ctx).mapNotNull { porId[it] }
        recientes.removeAllViews()
        if (gente.isEmpty()) {
            recientesBloque.visibility = View.GONE
            return
        }
        recientesBloque.visibility = View.VISIBLE
        val inf = LayoutInflater.from(ctx)
        for ((i, c) in gente.withIndex()) {
            val v = inf.inflate(R.layout.cr_gala_reciente, recientes, false)
            v.background = GalaPiezas.vidrio(ctx, 20f)
            val nombre = ClientesGala.nombreVisible(c.nombre)
            val zona = ClientesGala.zonaVisible(c.zonaKey, c.zonaTitulo)
            val joya = v.findViewById<TextView>(R.id.crgrJoya)
            joya.text = GalaPiezas.iniciales(nombre)
            val sin = GalaJoyas.esSinZona(c.zonaKey)
            GalaPiezas.joya(joya, GalaJoyas.color(ctx, if (sin) null else zona), sin)
            v.findViewById<TextView>(R.id.crgrNombre).text = nombre.split(" ").take(2).joinToString(" ")
            v.findViewById<TextView>(R.id.crgrZona).text = zona
            v.contentDescription = "$nombre, $zona. Abrir su ficha."
            v.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                act.verFichaGala(c.clienteId)
            }
            recientes.addView(v)
            if (animar) GalaMov.pop(v, 220L + i * 50L, 520L)
        }
    }

    // ── Donde ibas (v445) ────────────────────────────────────────────

    private fun montarDonde() {
        donde.background = GalaPiezas.vidrio(ctx, 26f, Gala.tono(ctx, 0x14D9C08A),
            ContextCompat.getColor(ctx, R.color.gala_oro_borde_suave), conToque = false)
        dondeSeguir.background = GalaPiezas.oro(ctx, 26f)
        ContextCompat.getDrawable(ctx, R.drawable.gala_ic_chevron)?.mutate()?.let {
            val lado = Gala.dp(ctx, 16f)
            it.setBounds(0, 0, lado, lado)
            it.setTint(ContextCompat.getColor(ctx, R.color.gala_sobre_oro))
            dondeSeguir.setCompoundDrawablesRelative(null, null, it, null)
        }
        dondeSeguir.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            seguirEnLaLista()
        }
    }

    /**
     * La tarjeta «Donde ibas»: la última ficha que se abrió HOY desde una
     * lista (MarcasHoy.Lugar), su marca con la hora y el siguiente sin
     * ninguna marca en esa misma lista. Sin lugar de hoy, no se ve.
     */
    private fun pintarDonde() {
        val l = if (Gala.MARCAS_HOY && !privado) GalaEstado.lugar(ctx) else null
        val c = l?.let { porId[it.clienteId] }
        if (l == null || c == null) {
            donde.visibility = View.GONE
            return
        }
        donde.visibility = View.VISIBLE
        val conMensaje = { x: ClientesGala.Cli -> semanas.de(x).any { d -> d } }
        val base = if (l.lista == ClientesGala.Lista.ZONA) completos.filter { it.zonaKey == l.zonaKey } else completos
        // El siguiente se busca sin la pestaña: el orden es el mismo y se salta a todos los marcados.
        // v469 · Con su filtro de la fila (Gala.FILTROS_CONTACTO).
        val k = if (Gala.FILTROS_CONTACTO) criterios() else null
        val lf = vigente(l.filtro)
        val r = ClientesGala.armar(l.lista, base, l.zonaKey, l.zonaTitulo, l.estadoFiltro, "", l.mensajes,
            conMensaje, base.size, filtro = if (k != null) lf else ClientesGala.Filtro.TODOS, criterios = k)
        dondeLista.text = when {
            k != null -> if (l.lista == ClientesGala.Lista.ZONA && lf != ClientesGala.Filtro.TODOS)
                r.titulo + " · " + ClientesGala.nombreFiltro(lf).lowercase() else r.titulo
            l.hoy == ClientesGala.Hoy.POR_ESCRIBIR -> r.titulo + " · por escribir"
            l.hoy == ClientesGala.Hoy.ESCRITOS -> r.titulo + " · escritos hoy"
            else -> r.titulo
        }

        val nombre = ClientesGala.nombreVisible(c.nombre)
        joyaDe(dondeJoya, c, nombre)
        dondeNombre.text = nombre
        val e = semanas.marca(c)
        val frase = MarcasHoy.fraseDondeIbas(e, zonaHoraria)
        dondeFrase.text = frase
        val (color, icono) = when (e.tipo) {
            MarcasHoy.Tipo.ESCRITO -> R.color.gala_oro_claro to R.drawable.gala_ic_palomita
            MarcasHoy.Tipo.WHATSAPP -> R.color.gala_tenue to R.drawable.gala_ic_whatsapp
            else -> R.color.gala_oro_claro to R.drawable.gala_ic_ojo
        }
        val tinta = ContextCompat.getColor(ctx, color)
        dondeFrase.setTextColor(tinta)
        ContextCompat.getDrawable(ctx, icono)?.mutate()?.let {
            val lado = Gala.dp(ctx, 14f)
            it.setBounds(0, 0, lado, lado)
            it.setTint(tinta)
            dondeFrase.setCompoundDrawablesRelative(it, null, null, null)
        }
        dondeCliente.contentDescription = "Donde ibas: $nombre. $frase. Abrir su ficha."
        dondeCliente.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            act.verFichaGala(c.clienteId)
        }

        val sig = MarcasHoy.siguiente(r.items, c.clienteId) { semanas.marca(it) }
        if (sig == null) {
            dondeSigue.visibility = View.GONE
            dondeNadie.visibility = View.VISIBLE
        } else {
            dondeSigue.visibility = View.VISIBLE
            dondeNadie.visibility = View.GONE
            val n = ClientesGala.nombreVisible(sig.nombre)
            joyaDe(dondeSigueJoya, sig, n)
            dondeSigueNombre.text = n
            val detalle = listOf("Sin ver hoy", ClientesGala.zonaVisible(sig.zonaKey, sig.zonaTitulo), sig.estado)
                .filter { it.isNotBlank() }.joinToString(" · ")
            dondeSigueDetalle.text = detalle
            dondeSigue.contentDescription = "Sigue: $n. $detalle. Abrir su ficha."
            dondeSigue.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                // Abrir al siguiente también es seguir en esa lista: el lugar pasa a él.
                GalaEstado.guardarLugar(ctx, l.copy(clienteId = sig.clienteId, ms = System.currentTimeMillis()))
                act.verFichaGala(sig.clienteId)
            }
        }
        dondeSeguir.contentDescription = "Seguir en la lista " + dondeLista.text + ", donde ibas."
    }

    private fun joyaDe(t: TextView, c: ClientesGala.Cli, nombre: String) {
        val zona = ClientesGala.zonaVisible(c.zonaKey, c.zonaTitulo)
        val sin = GalaJoyas.esSinZona(c.zonaKey)
        t.text = GalaPiezas.iniciales(nombre)
        GalaPiezas.joya(t, GalaJoyas.color(ctx, if (sin) null else zona), sin)
    }

    /** «Seguir en la lista»: la misma lista con sus filtros, bajada hasta el cliente y con «Aquí ibas». */
    private fun seguirEnLaLista() {
        val l = GalaEstado.lugar(ctx) ?: return
        ocultarTeclado()
        estado = l.estadoFiltro
        busqueda = ""
        ponerTextoBuscador("")
        bajarA = l.clienteId
        adaptador.marcado = l.clienteId
        abrirLista(l.lista, l.zonaKey, l.zonaTitulo, l.mensajes, pedirFiltros = true, hoy = l.hoy, filtroInicial = vigente(l.filtro))
    }

    // ── Zonas: mapa o lista ──────────────────────────────────────────

    private fun montarZonas() {
        vistaFondo.background = GalaPiezas.vidrio(ctx, 19f, conToque = false)
        vistaIndicador.background = GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, 16f)
            setColor(Gala.tono(ctx, 0x2ED9C08A))
            setStroke(Gala.dp(ctx, 1f), Gala.tono(ctx, 0x73D9C08A))
        }
        vistaMapa.setOnClickListener { elegirVista("mapa") }
        vistaLista.setOnClickListener { elegirVista("lista") }

        mapaMarco.background = GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, 24f)
            setColor(ContextCompat.getColor(ctx, R.color.gala_plano))
            setStroke(Gala.dp(ctx, 1f), ContextCompat.getColor(ctx, R.color.gala_borde))
        }
        mapaMarco.clipToOutline = true
        mapaMarco.elevation = Gala.dpF(ctx, 10f)
        mapa.gala = true
        mapa.onZonaTocada = { clave ->
            if (modo == Modo.INICIO) {
                zonasCompletas.firstOrNull { it.zonaKey == clave }?.let { abrirZona(it) }
            }
        }
        pintarSelector(animar = false)
    }

    private fun elegirVista(v: String) {
        if (v == vistaZonas) return
        vistaZonas = v
        GalaEstado.ponerVistaZonas(ctx, v)
        pintarSelector(animar = true)
        pintarZonas(animar = false)
        GalaMov.subir(if (v == "mapa") mapaBloque else rejilla, 0L, 12f, 450L)
    }

    private fun pintarSelector(animar: Boolean) {
        val enLista = vistaZonas == "lista"
        val destino = if (enLista) Gala.dpF(ctx, 72f) else 0f
        if (animar) {
            vistaIndicador.animate().translationX(destino).setDuration(500L).setInterpolator(Gala.curvaEntrada()).start()
        } else {
            vistaIndicador.translationX = destino
        }
        val activo = ContextCompat.getColor(ctx, R.color.gala_oro_brillo)
        val inactivo = ContextCompat.getColor(ctx, R.color.gala_tenue)
        vistaMapa.setTextColor(if (enLista) inactivo else activo)
        vistaLista.setTextColor(if (enLista) activo else inactivo)
        vistaMapa.isSelected = !enLista
        vistaLista.isSelected = enLista
        vistaMapa.contentDescription = "Ver las zonas en el mapa" + if (!enLista) ", elegido" else ""
        vistaLista.contentDescription = "Ver las zonas en lista" + if (enLista) ", elegido" else ""
    }

    /** Las zonas reales (sin «Sin zona»), de la cartera completa, en orden del español. */
    private fun zonasReales(): List<GrupoZona> =
        zonasCompletas.filter { it.zonaKey != CarteraContrato.SIN_ZONA && !(privado && it.zonaKey == FichaAcciones.ZONA_NC) }
            .sortedWith(Comparator { a, b -> HoyContrato.compararEs(a.zonaTitulo, b.zonaTitulo) })

    private fun sinZona(): GrupoZona? = zonasCompletas.firstOrNull { it.zonaKey == CarteraContrato.SIN_ZONA }

    private fun enMapa(g: GrupoZona): Boolean {
        val x = g.mapaX
        val y = g.mapaY
        return x != null && y != null && x in 0.0..1.0 && y in 0.0..1.0
    }

    private fun pintarZonas(animar: Boolean) {
        val reales = zonasReales()
        zonasCuenta.text = if (reales.size == 1) "1 zona" else ClientesGala.miles(reales.size) + " zonas"
        val enLista = vistaZonas == "lista"
        mapaBloque.visibility = if (enLista) View.GONE else View.VISIBLE
        rejilla.visibility = if (enLista) View.VISIBLE else View.GONE

        // v474 · Con el mapa de Google, cada zona desde las casas de sus clientes (null = el mosaico).
        val precisas = if (enLista) null else zonasPrecisas(reales)
        mapaGoogle.visibility = if (precisas != null) View.VISIBLE else View.GONE
        mapa.visibility = if (precisas != null) View.GONE else View.VISIBLE
        val fuera: List<GrupoZona>
        if (precisas != null) {
            // Abajo: las lejanas (siguen en el mapa, fuera del encuadre de la ciudad), las que no
            // tienen ningún cliente con punto y «Sin zona» al final (no es un lugar).
            val porClave = precisas.zonas.associateBy { it.clave }
            val lejos = reales.filter { porClave[it.zonaKey]?.enCiudad == false }
            val sinPunto = reales.filter { it.zonaKey !in porClave }
            val sin = sinZona()
            fuera = lejos + sinPunto + listOfNotNull(sin)
            sinUbicarRotulo.text = ZonasPrecisas.rotuloFichas(lejos.size, sinPunto.size + (if (sin != null) 1 else 0))
            mapaMarco.visibility = View.VISIBLE
        } else {
            // El mapa: las zonas con posición. «Sin zona» no es un lugar.
            val ubicadas = reales.filter { enMapa(it) }.map { g ->
                MapaZonasView.Zona(
                    clave = g.zonaKey, nombre = g.zonaTitulo, x = g.mapaX!!, y = g.mapaY!!,
                    pendientes = g.pendientes, total = g.total, nivel = g.nivel, pie = g.mapaPie,
                    color = GalaJoyas.color(ctx, g.zonaTitulo), activa = true,
                )
            }
            mapaMarco.visibility = if (ubicadas.isEmpty()) View.GONE else View.VISIBLE
            mapa.aplicar(ubicadas)

            // Las que no están en el mapa, y «Sin zona» al final.
            fuera = reales.filter { !enMapa(it) } + listOfNotNull(sinZona())
            sinUbicarRotulo.text = ZonasPrecisas.rotuloFichas(0, fuera.size)
        }
        sinUbicar.removeAllViews()
        val inf = LayoutInflater.from(ctx)
        for (g in fuera) {
            val v = inf.inflate(R.layout.cr_gala_sin_ubicar, sinUbicar, false)
            val sin = g.zonaKey == CarteraContrato.SIN_ZONA
            val color = GalaJoyas.color(ctx, if (sin) null else g.zonaTitulo)
            v.background = GalaPiezas.vidrio(ctx, 22f, Gala.tono(ctx, 0x0AFFFFFF),
                if (sin) Gala.conAlfa(color, 0x66) else Gala.tono(ctx, 0x1AFFFFFF), punteado = sin)
            val joya = v.findViewById<TextView>(R.id.crgsJoya)
            joya.text = GalaJoyas.inicial(if (sin) null else g.zonaTitulo)
            GalaPiezas.joya(joya, color, sin, 0x99)
            val nombre = if (sin) ClientesGala.SIN_ZONA_TEXTO else g.zonaTitulo
            val texto = android.text.SpannableStringBuilder(nombre)
            val nota = " · " + ClientesGala.miles(g.total)
            texto.append(nota)
            texto.setSpan(
                android.text.style.ForegroundColorSpan(if (sin) color else ContextCompat.getColor(ctx, R.color.gala_tenue)),
                nombre.length, texto.length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
            )
            v.findViewById<TextView>(R.id.crgsTexto).text = texto
            v.contentDescription = nombre + ", " + ClientesGala.clientes(g.total) + ". Abrir la zona."
            v.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                abrirZona(g)
            }
            sinUbicar.addView(v)
        }
        val hayFuera = fuera.isNotEmpty()
        sinUbicarRotulo.visibility = if (hayFuera) View.VISIBLE else View.GONE
        sinUbicar.visibility = if (hayFuera) View.VISIBLE else View.GONE

        // La rejilla de «Lista»: solo se rehace si cambió algo.
        val todas = reales + listOfNotNull(sinZona())
        val huella = todas.joinToString("|") { it.zonaKey + ":" + it.total }
        if (huella != huellaRejilla) {
            huellaRejilla = huella
            rejilla.removeAllViews()
            var renglon: LinearLayout? = null
            for ((i, g) in todas.withIndex()) {
                if (i % 2 == 0) {
                    renglon = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
                    val lp = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                    if (i > 0) lp.topMargin = Gala.dp(ctx, 8f)
                    rejilla.addView(renglon, lp)
                }
                val v = inf.inflate(R.layout.cr_gala_zona, renglon, false)
                val sin = g.zonaKey == CarteraContrato.SIN_ZONA
                val color = GalaJoyas.color(ctx, if (sin) null else g.zonaTitulo)
                v.background = GalaPiezas.vidrio(ctx, 18f, Gala.tono(ctx, 0x0AFFFFFF),
                    if (sin) Gala.conAlfa(color, 0x59) else ContextCompat.getColor(ctx, R.color.gala_borde), punteado = sin)
                val joya = v.findViewById<TextView>(R.id.crgzJoya)
                joya.text = GalaJoyas.inicial(if (sin) null else g.zonaTitulo)
                GalaPiezas.joya(joya, color, sin, 0x99)
                val nombre = if (sin) ClientesGala.SIN_ZONA_TEXTO else g.zonaTitulo
                v.findViewById<TextView>(R.id.crgzNombre).text = nombre
                v.findViewById<TextView>(R.id.crgzCuenta).text = ClientesGala.miles(g.total)
                v.contentDescription = nombre + ", " + ClientesGala.clientes(g.total) + ". Abrir la zona."
                v.setOnClickListener {
                    it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                    abrirZona(g)
                }
                val lp = v.layoutParams as LinearLayout.LayoutParams
                if (i % 2 == 1) lp.marginStart = Gala.dp(ctx, 8f)
                renglon?.addView(v, lp)
            }
            // Con un número impar de zonas, la última no se estira a todo lo ancho.
            if (todas.size % 2 == 1) {
                renglon?.addView(View(ctx), LinearLayout.LayoutParams(0, 1, 1f).apply { marginStart = Gala.dp(ctx, 8f) })
            }
        }
    }

    private fun abrirZona(g: GrupoZona) {
        abrirLista(ClientesGala.Lista.ZONA, g.zonaKey, g.zonaTitulo)
    }

    /**
     * v474 · Las zonas en el mapa de Google (Gala.ZONAS_EN_MAPA, PLAN-GALA §36):
     * el resumen que dibuja ZonasMapaGala, o null si va el mosaico (otro
     * gestor, sin la cartera nativa, sin llave o sin servicios de Google,
     * ningún cliente con punto, o algo falló).
     */
    private fun zonasPrecisas(reales: List<GrupoZona>): ZonasPrecisas.Resumen? {
        if (!Gala.ZONAS_EN_MAPA || !MapaRuta.permitido(gestor())) return null
        if (zonasMapa?.fallo == true) return null
        val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return null
        if (!ZonasMapaGala.disponible(ctx)) return null
        val zm = zonasMapa ?: ZonasMapaGala(
            ctx, mapaGoogle,
            alTocarZona = { clave ->
                if (modo == Modo.INICIO) zonasCompletas.firstOrNull { it.zonaKey == clave }?.let { abrirZona(it) }
            },
            // Si el mapa falla después (al cargar o al calcular las celdas), el mosaico.
            alFallar = { if (modo == Modo.INICIO) pintarZonas(animar = false) },
        ).also {
            zonasMapa = it
            if (actIniciada) it.alIniciar()
            if (actReanudada) it.alReanudar()
        }
        return zm.mostrar(
            crudos,
            nombres = reales.associate { it.zonaKey to it.zonaTitulo },
            totales = reales.associate { it.zonaKey to it.total },
        ) { clave -> GalaJoyas.color(ctx, clave) }
    }

    // ── Para atender ─────────────────────────────────────────────────

    private fun tarjeta(v: View, color: Int, icono: Int, rotulo: String, sub: String, accion: () -> Unit) {
        v.background = GalaPiezas.vidrio(ctx, 22f)
        v.findViewById<TextView>(R.id.crgaNumero).setTextColor(color)
        v.findViewById<ImageView>(R.id.crgaIcono).apply {
            setImageResource(icono)
            setColorFilter(color)
        }
        v.findViewById<TextView>(R.id.crgaRotulo).text = rotulo
        v.findViewById<TextView>(R.id.crgaSub).text = sub
        v.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            accion()
        }
    }

    private fun montarAtender() {
        if (Gala.FILTROS_CONTACTO) {
            // v469 · Lo que hoy le toca: volver a escribir a los que ya descansaron, y los que pagan hoy.
            tarjeta(atVencidos, ContextCompat.getColor(ctx, R.color.gala_oro_claro), R.drawable.gala_ic_reloj,
                "Para volver a escribir", "ya pasaron sus 3 días") {
                abrirLista(ClientesGala.Lista.TODOS, filtroInicial = ClientesGala.Filtro.VOLVER)
            }
            tarjeta(atSinMensaje, ContextCompat.getColor(ctx, R.color.gala_salvia), R.drawable.gala_ic_hoy,
                "Pagan hoy", "es su día de pago") {
                abrirLista(ClientesGala.Lista.TODOS, filtroInicial = ClientesGala.Filtro.PAGAN_HOY)
            }
        } else {
            tarjeta(atVencidos, ContextCompat.getColor(ctx, R.color.gala_rosa), R.drawable.gala_ic_alerta,
                "Vencidos", "agrupados por zona") {
                estado = "vencido"
                abrirLista(ClientesGala.Lista.TODOS)
            }
            tarjeta(atSinMensaje, ContextCompat.getColor(ctx, R.color.gala_oro_claro), R.drawable.gala_ic_mensaje,
                "Sin mensaje", "en los últimos 7 días") {
                abrirLista(ClientesGala.Lista.TODOS, mensajesIniciales = ClientesGala.Mensajes.SIN)
            }
        }
        tarjeta(atPendiente, ContextCompat.getColor(ctx, R.color.gala_lila), R.drawable.gala_ic_pendiente,
            "Pendientes", "de hoy y atrasados") {
            CampanaNav.tocar(act)
        }
        tarjeta(atCompletar, ContextCompat.getColor(ctx, R.color.gala_ambar), R.drawable.gala_ic_completar,
            "Por completar", "sin teléfono o sin zona") {
            abrirLista(ClientesGala.Lista.COMPLETAR)
        }
        // v479 · «Para escribir hoy»: a lo ancho, en fucsia; abre la lista con su filtro.
        if (Gala.ESCRIBIR_MANANA && Gala.FILTROS_CONTACTO) {
            atEscribir.visibility = View.VISIBLE
            atEscribir.background = GalaEscribir.fondoVelo(ctx, 22f)
            ateCifra.setTextColor(GalaEscribir.fucsia(ctx))
            ateIcono.setColorFilter(GalaEscribir.fucsia(ctx))
            atEscribir.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                abrirLista(ClientesGala.Lista.TODOS, filtroInicial = ClientesGala.Filtro.ESCRIBIR_HOY)
            }
        } else {
            atEscribir.visibility = View.GONE
        }
    }

    private fun pintarAtender() {
        val a = ClientesGala.atender(completos, kpiVencidos) { semanas.de(it).any { d -> d } }
        fun poner(v: View, n: Int, que: String) {
            v.findViewById<TextView>(R.id.crgaNumero).text = ClientesGala.miles(n)
            v.contentDescription = ClientesGala.miles(n) + " " + que
        }
        if (Gala.FILTROS_CONTACTO) {
            val n = ClientesGala.cuentaFiltros(ClientesGala.Lista.TODOS, completos, criterios())
            poner(atVencidos, n[ClientesGala.Filtro.VOLVER] ?: 0, "para volver a escribir: ya pasaron sus 3 días")
            poner(atSinMensaje, n[ClientesGala.Filtro.PAGAN_HOY] ?: 0, "pagan hoy: es su día de pago")
        } else {
            poner(atVencidos, a.vencidos, "vencidos, agrupados por zona")
            poner(atSinMensaje, a.sinMensaje, "sin mensaje en los últimos 7 días")
        }
        poner(atPendiente, pendientes, "pendientes de hoy y atrasados")
        poner(atCompletar, a.porCompletar, "por completar: sin teléfono o sin zona")
        if (Gala.ESCRIBIR_MANANA && Gala.FILTROS_CONTACTO) {
            val t = EscribirManana.tarjeta(resumenEscribir(), zonaHoraria)
            ateCifra.text = t.cifra
            ateDe.text = t.de
            ateDe.visibility = if (t.de.isEmpty()) View.GONE else View.VISIBLE
            ateTitulo.text = t.titulo
            ateSub.text = t.sub
            atEscribir.contentDescription = t.leer
        }
    }

    // ═════════════════════════════════════════════════════════════════
    // LAS LISTAS
    // ═════════════════════════════════════════════════════════════════

    private fun montarFiltros() {
        // «MENSAJES · 7 DÍAS» no cabe entero cuando aparece la ✕ (o en un
        // teléfono angosto): el rótulo se achica hasta 7 sp antes que cortarse.
        for (id in intArrayOf(R.id.crgFiltroEstadoRotulo, R.id.crgFiltroMensajesRotulo)) {
            act.findViewById<TextView>(id)?.let {
                androidx.core.widget.TextViewCompat.setAutoSizeTextTypeUniformWithConfiguration(
                    it, Gala.sp(ctx, 7f).toInt(), Gala.sp(ctx, 9.5f).toInt(), 1, android.util.TypedValue.COMPLEX_UNIT_PX
                )
            }
        }
        filtroEstado.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            val i = ESTADOS.indexOfFirst { o -> o.first == estado }
            estado = ESTADOS[(i + 1) % ESTADOS.size].first
            pedirFiltros()
            pintarLista(animar = false)
            rv.scrollToPosition(0)
        }
        filtroMensajes.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            val i = MENSAJES.indexOfFirst { o -> o.first == mensajes }
            mensajes = MENSAJES[(i + 1) % MENSAJES.size].first
            pintarLista(animar = false)
            rv.scrollToPosition(0)
        }
        filtroQuitar.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            val habiaEstado = estado.isNotEmpty()
            estado = ""
            mensajes = ClientesGala.Mensajes.TODOS
            hoyFiltro = ClientesGala.Hoy.TODOS
            if (habiaEstado) pedirFiltros()
            pintarLista(animar = false)
            rv.scrollToPosition(0)
        }
    }

    private fun pintarFiltros() {
        fun uno(caja: View, valor: TextView, icono: ImageView, texto: String, activo: Boolean, rotulo: String) {
            valor.text = texto
            valor.setTextColor(ContextCompat.getColor(ctx, if (activo) R.color.gala_oro_brillo else R.color.gala_tinta))
            icono.setColorFilter(ContextCompat.getColor(ctx, if (activo) R.color.gala_oro_claro else R.color.gala_apagado))
            caja.background = GalaPiezas.vidrio(ctx, 16f,
                if (activo) Gala.tono(ctx, 0x1FD9C08A) else Gala.tono(ctx, 0x0AFFFFFF),
                if (activo) ContextCompat.getColor(ctx, R.color.gala_oro_borde_fuerte) else ContextCompat.getColor(ctx, R.color.gala_borde_fuerte))
            caja.contentDescription = "$rotulo: $texto. Toca para cambiar."
        }
        val e = ESTADOS.firstOrNull { it.first == estado }?.second ?: "Todos"
        val m = MENSAJES.firstOrNull { it.first == mensajes }?.second ?: "Todos"
        uno(filtroEstado, filtroEstadoValor, filtroEstadoIcono, e, estado.isNotEmpty(), "Estado")
        uno(filtroMensajes, filtroMensajesValor, filtroMensajesIcono, m, mensajes != ClientesGala.Mensajes.TODOS, "Mensajes en 7 días")
        // v445 · Con las pestañas de hoy, «Mensajes · 7 días» solo se ve si quedó puesto
        // (la tarjeta «Sin mensaje» de Para atender), para poder verlo y quitarlo.
        filtroMensajes.visibility =
            if (!Gala.MARCAS_HOY || mensajes != ClientesGala.Mensajes.TODOS) View.VISIBLE else View.GONE
        val hay = estado.isNotEmpty() || mensajes != ClientesGala.Mensajes.TODOS || hoyFiltro != ClientesGala.Hoy.TODOS
        if (hay && filtroQuitar.visibility != View.VISIBLE) {
            filtroQuitar.background = GalaPiezas.vidrio(ctx, 16f, Gala.tono(ctx, 0x0AFFFFFF), ContextCompat.getColor(ctx, R.color.gala_borde_fuerte))
            filtroQuitar.visibility = View.VISIBLE
            GalaMov.pop(filtroQuitar, 0L, 400L)
        } else if (!hay) {
            filtroQuitar.visibility = View.GONE
        }
    }

    // ── Las pestañas de hoy (v445) ───────────────────────────────────

    private fun montarPestanas() {
        pestanas.background = GalaPiezas.vidrio(ctx, 25f, Gala.tono(ctx, 0x0DFFFFFF),
            ContextCompat.getColor(ctx, R.color.gala_borde), conToque = false)
        for ((v, h) in listOf(pestanaTodos to ClientesGala.Hoy.TODOS, pestanaPor to ClientesGala.Hoy.POR_ESCRIBIR,
            pestanaEscritos to ClientesGala.Hoy.ESCRITOS)) {
            v.setOnClickListener {
                if (hoyFiltro == h) return@setOnClickListener
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                hoyFiltro = h
                pintarLista(animar = false)
                rv.scrollToPosition(0)
            }
        }
    }

    private fun pintarPestanas(n: ClientesGala.CuentaHoy) {
        fun una(v: TextView, h: ClientesGala.Hoy, nombre: String, cuenta: Int, colorCuenta: Int) {
            val activa = hoyFiltro == h
            val num = ClientesGala.miles(cuenta)
            val t = android.text.SpannableStringBuilder(nombre).append("\n")
            val desde = t.length
            t.append(num)
            t.setSpan(android.text.style.ForegroundColorSpan(ContextCompat.getColor(ctx, colorCuenta)),
                desde, t.length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            t.setSpan(android.text.style.RelativeSizeSpan(0.9f), desde, t.length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            v.text = t
            v.setTextColor(ContextCompat.getColor(ctx, if (activa) R.color.gala_tinta else R.color.gala_secundario))
            v.background = if (activa) GradientDrawable().apply {
                cornerRadius = Gala.dpF(ctx, 22f)
                setColor(Gala.tono(ctx, 0x33D9C08A))
            } else null
            v.isSelected = activa
            v.contentDescription = "$nombre, $num" + if (activa) ", elegida" else ". Toca para ver."
        }
        una(pestanaTodos, ClientesGala.Hoy.TODOS, "Todos", n.todos, R.color.gala_oro_claro)
        una(pestanaPor, ClientesGala.Hoy.POR_ESCRIBIR, "Por escribir", n.porEscribir, R.color.gala_tenue)
        una(pestanaEscritos, ClientesGala.Hoy.ESCRITOS, "Escritos hoy", n.escritos, R.color.gala_salvia)
    }

    // ── v469 · La fila de filtros por contacto (Gala.FILTROS_CONTACTO) ─

    private fun montarChips() {
        if (!Gala.FILTROS_CONTACTO) return
        for (f in ClientesGala.Filtro.values()) {
            if (f == ClientesGala.Filtro.ESCRIBIR_HOY && !Gala.ESCRIBIR_MANANA) continue
            if (f == ClientesGala.Filtro.CIFRAS_NUEVAS && !Gala.CIFRAS_NUEVAS) continue
            if (f == ClientesGala.Filtro.ABONAN && !Gala.ABONOS_EN_LISTA) continue
            val v = TextView(ctx).apply {
                setTextAppearance(R.style.TextAppearance_Gala_NombreChico)
                textSize = 13f
                gravity = android.view.Gravity.CENTER
                maxLines = 1
                includeFontPadding = false
                setPadding(Gala.dp(ctx, 16f), 0, Gala.dp(ctx, 16f), 0)
                stateListAnimator = android.animation.AnimatorInflater.loadStateListAnimator(ctx, R.animator.gala_toque)
                isClickable = true
                isFocusable = true
                setOnClickListener {
                    // Con un estado puesto (los «Vencidos» que llegan de Hoy), «Todos» sí hace algo: lo quita.
                    if (filtro == f && estado.isEmpty()) return@setOnClickListener
                    it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                    elegirFiltro(f)
                }
            }
            chipsFila.addView(v, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, Gala.dp(ctx, 48f)).apply {
                marginEnd = Gala.dp(ctx, 8f)
            })
            botonesFiltro[f] = v
        }
    }

    private fun elegirFiltro(f: ClientesGala.Filtro) {
        filtro = f
        // Un estado que quedó puesto (el «Vencidos» que llega desde Hoy) se quita con la fila.
        if (estado.isNotEmpty()) {
            estado = ""
            pedirFiltros()
        }
        pintarLista(animar = false)
        rv.scrollToPosition(0)
    }

    /** Cada botón con su nombre y su número; el elegido en oro y a la vista. */
    private fun pintarChips(n: Map<ClientesGala.Filtro, Int>) {
        var elegido: View? = null
        for ((f, v) in botonesFiltro) {
            // Con un estado puesto la lista no es «Todos»: no se marca ninguno (lo dice el título).
            val activo = filtro == f && (estado.isEmpty() || f != ClientesGala.Filtro.TODOS)
            val nombre = ClientesGala.nombreFiltro(f)
            val num = ClientesGala.miles(n[f] ?: 0)
            val t = android.text.SpannableStringBuilder(nombre).append("  ")
            val desde = t.length
            t.append(num)
            t.setSpan(android.text.style.ForegroundColorSpan(ContextCompat.getColor(ctx,
                if (activo) R.color.gala_oro_brillo else R.color.gala_oro_claro)),
                desde, t.length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            v.text = t
            v.setTextColor(ContextCompat.getColor(ctx, if (activo) R.color.gala_tinta else R.color.gala_secundario))
            v.background = GalaPiezas.vidrio(ctx, 24f,
                if (activo) Gala.tono(ctx, 0x33D9C08A) else Gala.tono(ctx, 0x0AFFFFFF),
                ContextCompat.getColor(ctx, if (activo) R.color.gala_oro_borde_fuerte else R.color.gala_borde))
            v.isSelected = activo
            v.contentDescription = "$nombre, $num" + if (activo) ", elegido" else ". Toca para filtrar."
            if (activo) elegido = v
        }
        // Abierta con un filtro que quedó fuera de la pantalla (desde «Para atender»): se desliza hasta él.
        elegido?.let { e ->
            chips.post {
                val margen = Gala.dp(ctx, 16f)
                if (e.right > chips.scrollX + chips.width || e.left < chips.scrollX) chips.smoothScrollTo(maxOf(0, e.left - margen), 0)
            }
        }
    }

    private fun abrirLista(
        tipo: ClientesGala.Lista,
        zKey: String? = null,
        zTitulo: String? = null,
        mensajesIniciales: ClientesGala.Mensajes = ClientesGala.Mensajes.TODOS,
        pedirFiltros: Boolean = true,
        animar: Boolean = true,
        hoy: ClientesGala.Hoy = ClientesGala.Hoy.TODOS,
        /** v469 · El filtro de la fila con que abre (Gala.FILTROS_CONTACTO). */
        filtroInicial: ClientesGala.Filtro = ClientesGala.Filtro.TODOS,
    ) {
        val desdeInicio = modo == Modo.INICIO
        modo = Modo.LISTA
        tipoLista = tipo
        zonaKey = zKey
        zonaTitulo = zTitulo
        // v469 · Con la fila, «Mensajes» y las pestañas ya no se ven: no se dejan puestos a escondidas
        // (un «Donde ibas» guardado con la v467 los traía).
        mensajes = if (Gala.FILTROS_CONTACTO) ClientesGala.Mensajes.TODOS else mensajesIniciales
        hoyFiltro = if (Gala.FILTROS_CONTACTO) ClientesGala.Hoy.TODOS else hoy
        // v558 · Con «Ocultar datos sensibles» no hay filtros: todos dicen algo del cliente.
        filtro = if (privado) ClientesGala.Filtro.TODOS else filtroInicial
        busquedaPintada = null
        if (pedirFiltros) pedirFiltros()

        tituloInicio.visibility = View.GONE
        tituloLista.visibility = View.VISIBLE
        // v469 · Con los filtros por contacto, su fila (no en «Por completar»: es una lista de tarea).
        val conFila = Gala.FILTROS_CONTACTO
        filtros.visibility = if (conFila || privado) View.GONE else View.VISIBLE
        pestanas.visibility = if (!conFila && !privado && Gala.MARCAS_HOY) View.VISIBLE else View.GONE
        chips.visibility = if (conFila && !privado && tipo != ClientesGala.Lista.COMPLETAR) View.VISIBLE else View.GONE
        if (conFila) chips.scrollTo(0, 0)
        inicio.visibility = View.GONE
        lista.visibility = View.VISIBLE
        if (animar && desdeInicio) {
            GalaMov.entrarDeLado(tituloLista, 0L, 40f, 380L)
            if (filtros.visibility == View.VISIBLE) GalaMov.aparecer(filtros, 0L, 350L)
            if (pestanas.visibility == View.VISIBLE) GalaMov.aparecer(pestanas, 0L, 350L)
            if (chips.visibility == View.VISIBLE) GalaMov.aparecer(chips, 0L, 350L)
            GalaMov.entrarDeLado(rv, 0L, 40f, 480L)
        }
        // v445 · Desde «Donde ibas» la baja pintarLista hasta el cliente; si no, arriba.
        if (bajarA == null) gestorLm.scrollToPositionWithOffset(0, 0)
        pintarLista(animar = animar)
    }

    private fun volver() {
        ocultarTeclado()
        modo = Modo.INICIO
        mensajes = ClientesGala.Mensajes.TODOS
        hoyFiltro = ClientesGala.Hoy.TODOS
        filtro = ClientesGala.Filtro.TODOS
        bajarA = null
        adaptador.marcado = null
        zonaKey = null
        zonaTitulo = null
        ponerTextoBuscador("")
        val habia = estado.isNotEmpty() || busqueda.isNotEmpty()
        estado = ""
        busqueda = ""
        if (habia) pedirFiltros() else quitarFiltrosDelContrato()

        tituloLista.visibility = View.GONE
        tituloInicio.visibility = View.VISIBLE
        filtros.visibility = View.GONE
        pestanas.visibility = View.GONE
        chips.visibility = View.GONE
        lista.visibility = View.GONE
        inicio.visibility = View.VISIBLE
        burbuja.visibility = View.GONE
        GalaMov.aparecer(tituloInicio, 0L, 400L)
        GalaMov.subir(inicio, 0L, 12f, 450L)
        mapa.reiniciarZoom()
        pintarInicio(animar = false)
    }

    /** Los clientes de la lista abierta, como los dejó el contrato. */
    private fun clientesDeLaLista(): List<ClientesGala.Cli> = when (tipoLista) {
        ClientesGala.Lista.ZONA -> {
            val g = zonas.firstOrNull { it.zonaKey == zonaKey }
            if (g == null) emptyList() else g.clientes.map { cli(it, g) }
        }
        else -> clientesDe(urg)
    }

    /** El «de N» de la lista: sin filtros ni búsqueda. */
    private fun baseDeLaLista(): Int = when (tipoLista) {
        ClientesGala.Lista.TODOS -> kpiTotal
        ClientesGala.Lista.ZONA -> zonasCompletas.firstOrNull { it.zonaKey == zonaKey }?.total
            ?: zonas.firstOrNull { it.zonaKey == zonaKey }?.total ?: 0
        ClientesGala.Lista.COMPLETAR -> baseCompletar
    }

    private fun pintarLista(animar: Boolean) {
        if (modo != Modo.LISTA) return
        val clientes = clientesDeLaLista()
        val conMensaje = { c: ClientesGala.Cli -> semanas.de(c).any { d -> d } }
        val hecho = { c: ClientesGala.Cli -> semanas.marca(c).hecho }
        val hoy = if (Gala.MARCAS_HOY) hoyFiltro else ClientesGala.Hoy.TODOS
        // v458 · Los «Sin deuda» vigentes no van en «Por escribir».
        val fuera = { c: ClientesGala.Cli -> sinDeudaDe(c) != null }
        // v469 · Los filtros por contacto (Gala.FILTROS_CONTACTO): la fila y sus criterios.
        val k = if (Gala.FILTROS_CONTACTO) criterios() else null
        val r = ClientesGala.armar(
            tipoLista, clientes, zonaKey, zonaTitulo, estado, busqueda, mensajes,
            conMensaje, baseDeLaLista(), hoy, hecho, fuera,
            filtro = if (k != null) filtro else ClientesGala.Filtro.TODOS, criterios = k,
        )
        if (k != null) {
            if (tipoLista != ClientesGala.Lista.COMPLETAR) pintarChips(ClientesGala.cuentaFiltros(tipoLista, completosDeLaLista(), k))
        } else if (Gala.MARCAS_HOY) {
            pintarPestanas(ClientesGala.cuentaHoy(tipoLista, clientes, estado, mensajes, conMensaje, hecho, fuera))
        }
        listaTitulo.text = r.titulo
        listaSub.text = r.subtitulo
        buscar.hint = r.buscador
        if (tipoLista == ClientesGala.Lista.ZONA) {
            val sin = GalaJoyas.esSinZona(zonaKey)
            listaJoya.visibility = View.VISIBLE
            listaJoya.text = GalaJoyas.inicial(if (sin) null else zonaTitulo)
            GalaPiezas.joya(listaJoya, GalaJoyas.color(ctx, if (sin) null else zonaTitulo), sin, 0x99)
        } else {
            listaJoya.visibility = View.GONE
        }
        // v542 · «Campañas» antes de «actualizados»: su ancho también cuenta.
        pintarCampanas()
        // v509 · Después de la joya: su ancho cuenta para lo que cabe.
        pintarActualizados(r)
        pintarFiltros()

        val guia = ClientesGala.guia(System.currentTimeMillis(), zonaHoraria)
        adaptador.poner(r.items, guia, r.conIndice, animar)
        pintarIndice(r)

        if (r.items.isEmpty()) {
            act.findViewById<TextView>(R.id.crgVacioTitulo).text = r.vacioTitulo
            act.findViewById<TextView>(R.id.crgVacioTexto).text = r.vacioTexto
            if (vacio.visibility != View.VISIBLE) {
                vacio.visibility = View.VISIBLE
                GalaMov.subir(vacio, 0L, 18f, 500L)
            }
        } else {
            vacio.visibility = View.GONE
        }

        // Cambió lo buscado: vuelve arriba. Un repintado sin cambio (un
        // cobro, un mensaje) no mueve la lista.
        if (busquedaPintada != null && busquedaPintada != busqueda) gestorLm.scrollToPositionWithOffset(0, 0)
        busquedaPintada = busqueda
        // v445 · Reabierta desde «Donde ibas»: baja hasta ese cliente, con aire arriba.
        bajarA?.let { id ->
            bajarA = null
            val pos = MarcasHoy.posicion(r.items, id)
            if (pos >= 0) gestorLm.scrollToPositionWithOffset(pos, Gala.dp(ctx, 96f))
            else gestorLm.scrollToPositionWithOffset(0, 0)
        }
        rv.post { actualizarPegada() }
    }

    // ── La lista, la cabecera pegada y el índice ─────────────────────

    @SuppressLint("ClickableViewAccessibility")
    private fun montarLista() {
        rv.layoutManager = gestorLm
        rv.adapter = adaptador
        rv.itemAnimator = null
        rv.addOnScrollListener(object : RecyclerView.OnScrollListener() {
            override fun onScrolled(recyclerView: RecyclerView, dx: Int, dy: Int) = actualizarPegada()
            override fun onScrollStateChanged(recyclerView: RecyclerView, newState: Int) {
                if (newState == RecyclerView.SCROLL_STATE_DRAGGING) ocultarTeclado()
            }
        })
        burbuja.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(ContextCompat.getColor(ctx, R.color.gala_burbuja))
            setStroke(Gala.dp(ctx, 1f), Gala.tono(ctx, 0x73D9C08A))
        }
        burbuja.elevation = Gala.dpF(ctx, 16f)
        // Opaca y con el mismo grano del fondo: en el lienzo la tapaba un
        // desenfoque (backdrop-filter) que Android no da antes de la API 31;
        // semitransparente, el renglón de abajo se leía a través.
        pegada.background = GalaFondo(ctx, conGrano = true, conLuz = false)
        vacio.background = GalaPiezas.vidrio(ctx, 22f, Gala.tono(ctx, 0x00000000), Gala.tono(ctx, 0x24FFFFFF), conToque = false, punteado = true)

        // El índice: se toca o se arrastra el dedo por las letras.
        indice.setOnTouchListener { v, e ->
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE -> {
                    v.parent?.requestDisallowInterceptTouchEvent(true)
                    val hijos = indice.childCount
                    if (hijos > 0) {
                        val alto = indice.height.toFloat() / hijos
                        val i = (e.y / alto).toInt().coerceIn(0, hijos - 1)
                        (indice.getChildAt(i).tag as? String)?.let { saltarA(it, e.actionMasked == MotionEvent.ACTION_DOWN) }
                    }
                    true
                }
                else -> {
                    v.parent?.requestDisallowInterceptTouchEvent(false)
                    true
                }
            }
        }
    }

    private var letras: Map<String, Int> = emptyMap()
    private var ultimaLetra: String? = null

    private fun pintarIndice(r: ClientesGala.Resultado) {
        letras = r.letras
        val ver = r.conIndice
        indice.visibility = if (ver) View.VISIBLE else View.GONE
        if (!ver) return
        if (indice.childCount != ClientesGala.INDICE.size) {
            indice.removeAllViews()
            for (l in ClientesGala.INDICE) {
                val t = TextView(ctx).apply {
                    text = l
                    tag = l
                    gravity = android.view.Gravity.CENTER
                    includeFontPadding = false
                    setTextAppearance(R.style.TextAppearance_Gala_Indice)
                    setOnClickListener { saltarA(l, true) }
                }
                indice.addView(t, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Gala.dp(ctx, 15f)))
            }
        }
        // En una pantalla baja las letras se apretan para que quepan las 27.
        indice.post {
            val disponible = lista.height - indice.top - Gala.dpF(ctx, 110f)
            val alto = (disponible / ClientesGala.INDICE.size).coerceAtMost(Gala.dpF(ctx, 15f)).toInt().coerceAtLeast(Gala.dp(ctx, 9f))
            for (i in 0 until indice.childCount) {
                val h = indice.getChildAt(i)
                if (h.layoutParams.height != alto) {
                    h.layoutParams = h.layoutParams.apply { height = alto }
                }
            }
        }
        for (i in 0 until indice.childCount) {
            val t = indice.getChildAt(i) as TextView
            val l = t.tag as String
            val hay = letras.containsKey(l)
            t.setTextColor(ContextCompat.getColor(ctx, if (hay) R.color.gala_oro_claro else R.color.gala_inactivo))
            t.isEnabled = hay
            t.contentDescription = if (hay) "Ir a la $l" else "Nadie con $l"
        }
    }

    private fun saltarA(letra: String, siempre: Boolean) {
        val pos = letras[letra] ?: return
        if (!siempre && letra == ultimaLetra) return
        ultimaLetra = letra
        gestorLm.scrollToPositionWithOffset(pos, 0)
        indice.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
        mostrarBurbuja(letra)
    }

    private fun mostrarBurbuja(letra: String) {
        burbuja.text = letra
        burbuja.animate().cancel()
        burbuja.visibility = View.VISIBLE
        burbuja.alpha = 0f
        burbuja.scaleX = 0.5f
        burbuja.scaleY = 0.5f
        burbuja.animate().alpha(1f).scaleX(1f).scaleY(1f).setStartDelay(0L).setDuration(190L)
            .setInterpolator(Gala.curvaResorte())
            .withEndAction {
                burbuja.animate().alpha(0f).scaleX(0.9f).scaleY(0.9f).setStartDelay(380L).setDuration(180L)
                    .setInterpolator(Gala.curvaSalida())
                    .withEndAction { burbuja.visibility = View.GONE }
                    .start()
            }
            .start()
    }

    /** La cabecera del grupo que se está viendo, pegada arriba; la siguiente la empuja. */
    private fun actualizarPegada() {
        if (modo != Modo.LISTA || rv.childCount == 0) {
            pegada.visibility = View.INVISIBLE
            return
        }
        val tope = rv.paddingTop
        var primera = RecyclerView.NO_POSITION
        for (i in 0 until rv.childCount) {
            val h = rv.getChildAt(i)
            if (h.bottom > tope) {
                primera = rv.getChildAdapterPosition(h)
                break
            }
        }
        // Arriba del todo la cabecera de verdad está a la vista: no se duplica.
        val alto = pegada.height.takeIf { it > 0 } ?: Gala.dp(ctx, 44f)
        val cab = adaptador.cabezaDe(primera)
        val vistaCab = if (cab >= 0) rv.findViewHolderForAdapterPosition(cab)?.itemView else null
        if (primera == RecyclerView.NO_POSITION || cab < 0 || (vistaCab != null && vistaCab.top >= tope)) {
            pegada.visibility = View.INVISIBLE
            return
        }
        val g = adaptador.item(cab) as? ClientesGala.Item.Grupo ?: return
        pintarCabeza(pegada, g, adaptador.guia(), adaptador.derecha(), adaptador.cuentaDe(cab))
        pegada.visibility = View.VISIBLE
        // La siguiente cabecera empuja a la pegada hacia arriba.
        var empuje = 0f
        val sig = adaptador.siguienteCabeza(cab)
        if (sig >= 0) {
            rv.findViewHolderForAdapterPosition(sig)?.itemView?.let { v ->
                val distancia = v.top - tope
                if (distancia < alto) empuje = (distancia - alto).toFloat()
            }
        }
        pegada.translationY = empuje
    }

    // ═════════════════════════════════════════════════════════════════
    // LA SEMANA DE MENSAJES (las dos fuentes, con caché)
    // ═════════════════════════════════════════════════════════════════

    /**
     * Lee la memoria de mensajes y los avances del Centro de envío y los
     * deja listos por cliente. Solo vuelve a calcular lo que cambió: un
     * historial se reparsea si su texto cambió o si cambió el día.
     */
    private inner class Semanas {
        private var dia = ""
        private val porClave = HashMap<String, Pair<String, BooleanArray>>()
        private var centroCrudo: List<String?> = emptyList()
        private var centro: Map<String, BooleanArray> = emptyMap()
        private val porCliente = HashMap<String, BooleanArray>()
        /** v445 · Hora del último mensaje de HOY por historial (o null). */
        private val ultimoHoy = HashMap<String, Long?>()
        /** v445 · Las marcas de hoy guardadas en el teléfono (GalaEstado). */
        private var marcas: Map<String, MarcasHoy.Marca> = emptyMap()
        private val porMarca = HashMap<String, MarcasHoy.Estado>()

        /** true = algo cambió. Nunca lanza. */
        fun refrescar(): Boolean {
            return try {
                val ahora = System.currentTimeMillis()
                val claves = ClientesGala.clavesCentro(ahora, zonaHoraria)
                val hoy = claves.last()
                val otroDia = hoy != dia
                dia = hoy
                var cambio = otroDia
                val memoria = MemoriaIA.todo(ctxDatos)
                val vistas = HashSet<String>()
                for ((k, v) in memoria) {
                    if (!k.startsWith(AjustesContrato.PREFIJO_HISTORIAL)) continue
                    vistas.add(k)
                    val antes = porClave[k]
                    if (antes == null || otroDia || antes.first != v) {
                        porClave[k] = v to ClientesGala.semanaDeHistorial(v, ahora, zonaHoraria)
                        ultimoHoy[k] = MarcasHoy.ultimoEnvioHoy(v, ahora, zonaHoraria)
                        cambio = true
                    }
                }
                if (porClave.keys.retainAll(vistas)) cambio = true
                ultimoHoy.keys.retainAll(vistas)
                if (Gala.MARCAS_HOY) {
                    val m = GalaEstado.marcasHoy(act)
                    if (m != marcas) {
                        marcas = m
                        cambio = true
                    }
                }
                val crudos = claves.map { PrefsNativas.leer(ctxDatos, it) }
                if (otroDia || crudos != centroCrudo) {
                    centroCrudo = crudos
                    centro = ClientesGala.semanaDeCentro(crudos)
                    cambio = true
                }
                if (cambio) {
                    porCliente.clear()
                    porMarca.clear()
                }
                cambio
            } catch (err: Throwable) {
                Traza.anota("CarteraGala.semanas", err)
                false
            }
        }

        fun de(c: ClientesGala.Cli): BooleanArray = porCliente.getOrPut(c.clienteId) {
            val clave = MensajeCrudo.claveHistorial(mapOf("telefono" to c.telefono), c.clienteId)
            val semana = ClientesGala.unir(porClave[AjustesContrato.PREFIJO_HISTORIAL + clave]?.second, centro[c.clienteId])
            // v498 · Los escritos del botón verde no dejan texto en la memoria: salen de los intentos.
            if (!Gala.WHATSAPP_ES_ESCRITO) semana
            else ClientesGala.unir(semana, ClientesGala.semanaDeWhatsApp(intentosDe(c), System.currentTimeMillis(), zonaHoraria))
        }

        /** v445 · La marca de hoy del cliente: la guardada, la memoria de mensajes y el Centro de envío. */
        fun marca(c: ClientesGala.Cli): MarcasHoy.Estado {
            if (!Gala.MARCAS_HOY) return MarcasHoy.NADA
            return porMarca.getOrPut(c.clienteId) {
                val clave = MensajeCrudo.claveHistorial(mapOf("telefono" to c.telefono), c.clienteId)
                val envio = ultimoHoy[AjustesContrato.PREFIJO_HISTORIAL + clave]
                val centroHoy = centro[c.clienteId]?.getOrNull(6) == true
                MarcasHoy.estado(marcas[c.clienteId], envio, centroHoy)
            }
        }
    }
}
