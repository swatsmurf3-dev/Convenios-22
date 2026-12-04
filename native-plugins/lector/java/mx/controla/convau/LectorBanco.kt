package mx.controla.convau

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import kotlin.math.max
import kotlin.math.min

/**
 * ═══════════════════════════════════════════════════════════════════
 * LectorBanco — el lector de la app del banco en el Bluebird (v503, Gala.LECTOR_BANCO)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Un servicio de accesibilidad de Conv·AU. Se prende una vez en el Bluebird
 * (Ajustes → Accesibilidad → Conv·AU) y se queda leyendo solo, aunque la app
 * no esté abierta y aunque se reinicie el equipo. En el celular de Angel
 * también viene en el APK, pero apagado: ahí no hace nada. PLAN-GALA.md §50.
 *
 * QUÉ LEE: pantallas de la app del banco que sean Pago sugerido, Pago
 * requerido o las de campaña (LecturaPax.pantalla). Mientras no sabe cuál es
 * la app del banco mira las pantallas de las apps que se abren (nunca las de
 * mensajería: LecturaPax.NO_SE_LEEN) y las suelta en el acto si no son del
 * banco; la primera vez que la reconoce por su barra de pasos se queda con esa
 * app (packageNames) y de ahí en adelante Android ya no le avisa de ninguna otra.
 * v505: hasta que el lector se apague; al prenderse la vuelve a buscar (no se
 * queda amarrado a una app que cambió de nombre).
 *
 * SOLO LEE, NUNCA TOCA: no aprieta nada ni escribe en la app del banco.
 * v508 · Con una sola excepción (Gala.PAX_POR_BLUEBIRD): cuando el gestor toca
 * «Mandar a la PAX» en su celular, escribe ese número en la caja «Nombre o
 * C.U.» de «Búsqueda de clientes» y le da buscar (PaxBluebird), lo mismo que
 * hacía el teclado Bluetooth. Solo en esa pantalla, que el gestor tiene
 * abierta: no navega ni toca nada más.
 *
 * QUÉ HACE CON LO LEÍDO: lo sube a `lecturaPax/pantallas/<clave>` con la hora
 * del servidor (LecturaPaxNube.subir). El celular lo junta para el cliente
 * cuya ficha tocó «Leer de la PAX» o «Mandar a la PAX».
 *
 * v505 · Con la v503 la ficha se quedaba en «Esperando» y no se sabía por qué:
 *   · LEE CUANDO LA PANTALLA TERMINA DE ARMARSE: ESPERA_LEER_MS sin avisos, sin
 *     esperar más de MAX_ESPERA_MS desde el primero. La v503 tiraba los avisos que
 *     llegaban seguidos mientras no conocía la app y podía quedarse con la
 *     pantalla a medio cargar.
 *   · LEE LA VENTANA DE UNA APP QUE AVISÓ: la activa, o si la activa es otra (un
 *     diálogo del sistema, la cortina), la ventana de app que sí avisó. Un aviso
 *     de la barra del sistema (el reloj) ya no hace leer la barra en lugar del banco.
 *   · SUBE CUANDO CAMBIA LO QUE SE VE O SE VUELVE A ABRIR LA PANTALLA, nunca por
 *     tiempo: si la pantalla del cliente anterior sigue a la vista cuando se
 *     empieza a leer otro, no se le atribuye al nuevo. Lo de antes de empezar se
 *     vuelve a subir saliendo de la pantalla y entrando otra vez.
 *   · CUENTA LO QUE VE en su latido (`lecturaPax/lector`, cada LATIDO_MS como
 *     mucho): cuántos avisos y lecturas lleva y, de la última pantalla, la app,
 *     cuántos textos, cuántos pasos de la barra y si la reconoció. Sin texto.
 *   · UNA PANTALLA CON CIFRAS QUE NO RECONOCE la sube tal cual a `lecturaPax/visto`,
 *     para revisarla desde «Copiar lo leído» en el celular. Solo las que traen
 *     etiquetas de cifras (LecturaPax.pareceDelBanco): las del domicilio o los
 *     teléfonos no salen del Bluebird.
 *
 * QUÉ SE LEE DE CADA PANTALLA lo decide LecturaPax (nucleo, JUnit). Aquí
 * solo se recorre la pantalla y se toman los textos con su caja.
 *
 * v534 · AL DESPERTAR (Gala.PAX_RECONECTAR): con la pantalla apagada Firebase
 * acumula reintentos fallidos y, al prenderla, el siguiente podía tardar hasta
 * 30 s; el pedido de «Mandar a la PAX» llegaba cuando el celular ya se había
 * rendido. Al prenderse la pantalla o desbloquearse, si Firebase está
 * desconectado se reconecta ya; se manda el latido y, si Firebase no lo confirma
 * en PaxBluebird.CONFIRMAR_MS diciendo estar conectado, esa conexión se quedó
 * colgada y también se reconecta. Con la pantalla en uso, un aviso de pantalla
 * revisa lo mismo cada REVISAR_CONEXION_MS (se fue la red y volvió).
 *
 * v538 · GRABA LA APP DEL BANCO (Gala.GRABAR_PAX, GrabadoraBluebird): de la app
 * del banco, cada pantalla completa (todos sus nodos, con su texto, su caja y
 * cómo se comportan; textosGrabando junta los mismos textos de siempre y,
 * aparte, los nodos) y lo que hace el gestor (toques, lo que escribe, lo que
 * elige, lo que desliza y las ventanas: avisos que se piden aquí, al prender,
 * y que van solo a la grabadora, sin tocar lo de leer). Nunca lo escrito en
 * contraseñas: su texto ni sale de aquí. Solo lee, como siempre.
 *
 * v539 · DESDE LA PRIMERA PANTALLA: la grabadora ya sabe cuál es la app del
 * banco (GrabadoraPax.PAQUETE_BANCO) y no espera a que el lector la reconozca
 * en una pantalla de pago.
 *
 * v543 · REVISA LAS CAMPAÑAS SOLO (Gala.REVISAR_CAMPANAS, RecorridoBluebird): la
 * segunda excepción a «solo lee». Cuando el celular pide revisar a un cliente
 * (`lecturaPax/revisar`), lo busca por su número en «Búsqueda de clientes», toca
 * el resultado con su C.U. y abre sus pantallas hasta la oferta; lee cada una
 * (leerAhora) y regresa con el «atrás» de Android. Qué se toca lo decide
 * RecorridoPax (nucleo, JUnit) con una lista cerrada: nunca cobra, formaliza ni
 * escribe cantidades o la contraseña. Mientras revisa, «Mandar a la PAX» y «Pegar
 * en la PAX» contestan que está ocupado. Con el interruptor apagado contesta «La
 * revisión está apagada en este APK» y no toca nada.
 */
class LectorBanco : AccessibilityService() {

    private val manos = Handler(Looper.getMainLooper())
    private val leerLuego = Runnable { leer() }

    /** La app del banco, cuando ya se reconoció (hasta que el lector se apague). */
    private var paqueteBanco: String? = null

    /** Las apps que avisaron desde la última lectura: la ventana que se lee es de una de ellas. */
    private val avisaron = LinkedHashSet<String>()

    /**
     * Las que abrieron una pantalla (no solo cambió algo dentro): lo de esa app se sube aunque sea
     * igual que lo último. Por app: una notificación del sistema no vuelve a subir lo del banco.
     */
    private val abrieron = HashSet<String>()

    /** Desde cuándo hay una lectura pendiente (0 = ninguna): para no esperar más de MAX_ESPERA_MS. */
    private var pendienteDesde = 0L

    /** La huella de lo último que se vio y de qué app (null: algo que no se reconoce). Se sube cuando cambia. */
    private var ultimaVista: String? = null
    private var ultimaVistaDe: String? = null

    /** Lo último que se subió como «visto sin reconocer» (para no subirlo dos veces). */
    private var vistoSubido = 0

    /** v508 · El último pedido de «Mandar a la PAX» que se atendió (cada uno se escribe una sola vez). */
    private var pedidoAtendido: String? = null
    private var pegadoAtendido: String? = null

    /** v543 · La revisión de campañas: el recorrido (null con el interruptor apagado) y el último pedido atendido. */
    private var recorrido: RecorridoBluebird? = null
    private var revisionAtendida: String? = null

    /** v534 · Quien oye que la pantalla se prende o se desbloquea (null: no se pudo poner). */
    private var alDespertar: BroadcastReceiver? = null

    /** v534 · El latido del último despertar: su turno y si Firebase ya lo confirmó. */
    private var turnoDespertar = 0
    private var latidoLlego = false
    private val revisarDespertar = Runnable { revisarLatido() }

    /** v534 · Cuándo un aviso de pantalla revisó la conexión por última vez. */
    private var conexionRevisada = 0L

    /** v538 · La grabación de la app del banco (null: Gala.GRABAR_PAX apagado o no se pudo preparar). */
    private var grabadora: GrabadoraBluebird? = null

    /** v538 · La clase de la última ventana de la app del banco (va con cada pantalla que se graba). */
    private var ventanaBanco: String? = null

    /** v538 · Deslizar: el último que se grabó y de qué clase de lista (uno por segundo, sin pedirle nada a Android). */
    private var ultimoDeslizar = 0L
    private var deslizadoDe: String? = null

    // Lo que cuenta el latido.
    private var avisos = 0L
    private var lecturas = 0L
    private var ultimoLatido = 0L
    private var ultApp: String? = null
    private var ultTextos = 0
    private var ultPasos = 0
    private var ultPantalla: String? = null

    override fun onServiceConnected() {
        super.onServiceConnected()
        if (!Gala.LECTOR_BANCO) return
        try {
            LecturaPaxNube.prepararLector(applicationContext)
            if (Gala.GRABAR_PAX) prepararGrabar()
            if (Gala.REVISAR_CAMPANAS) prepararRecorrido()
            latido(forzar = true)
            // v508 · Los pedidos de «Mandar a la PAX» llegan por el mismo nodo; v533, también los de «Pegar en la PAX»;
            // v543, los de revisar campañas (con el interruptor apagado también se escucha: se contesta que está apagada).
            FirebaseNativeBridge.alCambiarNodo(LecturaPax.NODO, QUIEN_PEDIDO) {
                manos.post {
                    atenderRevision()
                    atenderPedido()
                    atenderPegado()
                }
            }
            if (Gala.PAX_RECONECTAR) escucharDespertar()
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.conectar", err)
        }
    }

    override fun onAccessibilityEvent(e: AccessibilityEvent?) {
        if (!Gala.LECTOR_BANCO || e == null) return
        try {
            // v538 · Los avisos de toques, texto, elegir y deslizar solo los pide la grabadora: ahí se quedan.
            if ((e.eventType and EVENTOS_GRABAR) != 0) {
                grabarEvento(e)
                return
            }
            avisos++
            if (Gala.PAX_RECONECTAR) revisarConexion()
            val pk = e.packageName?.toString() ?: return
            if (pk == packageName || pk in LecturaPax.NO_SE_LEEN) return
            val conocido = paqueteBanco
            if (conocido != null && pk != conocido) return
            if (avisaron.size < MAX_APPS) avisaron.add(pk)
            if (e.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
                abrieron.add(pk)
                grabarEvento(e)
            }
            // Se lee cuando la pantalla deja de cambiar, sin esperar más de MAX_ESPERA_MS desde el
            // primer aviso: también se lee una pantalla que no deja de moverse.
            val ahora = SystemClock.elapsedRealtime()
            if (pendienteDesde == 0L) pendienteDesde = ahora
            val espera = max(0L, min(LecturaPax.ESPERA_LEER_MS, pendienteDesde + LecturaPax.MAX_ESPERA_MS - ahora))
            manos.removeCallbacks(leerLuego)
            manos.postDelayed(leerLuego, espera)
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.evento", err)
        }
    }

    override fun onInterrupt() = Unit

    override fun onDestroy() {
        try { FirebaseNativeBridge.alCambiarNodo(LecturaPax.NODO, QUIEN_PEDIDO) { } } catch (err: Throwable) {
            Traza.anota("LectorBanco.soltarPedidos", err)
        }
        alDespertar?.let { r ->
            try { unregisterReceiver(r) } catch (err: Throwable) { Traza.anota("LectorBanco.soltarDespertar", err) }
        }
        alDespertar = null
        grabadora?.soltar()
        grabadora = null
        recorrido?.soltar()
        recorrido = null
        manos.removeCallbacksAndMessages(null)
        super.onDestroy()
    }

    // ── v534 · Firebase listo al despertar ───────────────────────────

    /** Oye cuando la pantalla se prende y cuando se desbloquea (avisos del sistema). */
    private fun escucharDespertar() {
        if (alDespertar != null) return
        try {
            val r = object : BroadcastReceiver() {
                override fun onReceive(c: Context?, i: Intent?) {
                    despertar(i?.action?.substringAfterLast('.') ?: "pantalla")
                }
            }
            val filtro = IntentFilter().apply {
                addAction(Intent.ACTION_SCREEN_ON)
                addAction(Intent.ACTION_USER_PRESENT)
            }
            // Son avisos del sistema: llegan aunque el receptor no sea exportado.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(r, filtro, Context.RECEIVER_NOT_EXPORTED)
            } else {
                registerReceiver(r, filtro)
            }
            alDespertar = r
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.escucharDespertar", err)
        }
    }

    /**
     * El Bluebird despertó: desconectado, se reconecta ya; luego el latido, que dice que el lector
     * sigue ahí y prueba que la conexión entrega (revisarLatido).
     */
    private fun despertar(motivo: String) {
        try {
            if (PaxBluebird.reconectarAlEmpezar(FirebaseNativeBridge.estaConectado())) {
                FirebaseNativeBridge.reconectar("lector: $motivo")
            }
            val turno = ++turnoDespertar
            latidoLlego = false
            ultimoLatido = SystemClock.elapsedRealtime()
            LecturaPaxNube.latido(latidoMapa()) { error ->
                manos.post { if (turno == turnoDespertar && error == null) latidoLlego = true }
            }
            manos.removeCallbacks(revisarDespertar)
            manos.postDelayed(revisarDespertar, PaxBluebird.CONFIRMAR_MS)
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.despertar", err)
        }
    }

    /** A los CONFIRMAR_MS del despertar: latido sin confirmar con Firebase «conectado» = conexión colgada. */
    private fun revisarLatido() {
        try {
            if (PaxBluebird.reconectarSinConfirmar(latidoLlego, FirebaseNativeBridge.estaConectado())) {
                FirebaseNativeBridge.reconectar("lector: latido sin confirmar")
            }
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.revisarLatido", err)
        }
    }

    /** Con la pantalla en uso: desconectado (se fue la red y volvió), se reconecta ya. Cada REVISAR_CONEXION_MS como mucho. */
    private fun revisarConexion() {
        val ahora = SystemClock.elapsedRealtime()
        if (conexionRevisada != 0L && ahora - conexionRevisada < REVISAR_CONEXION_MS) return
        conexionRevisada = ahora
        if (PaxBluebird.reconectarAlEmpezar(FirebaseNativeBridge.estaConectado())) {
            FirebaseNativeBridge.reconectar("lector: aviso de pantalla")
        }
    }

    // ── v508 · «Mandar a la PAX» por el Bluebird ─────────────────────

    /** Un pedido del celular: si es nuevo y de ahora, se escribe el número (PaxBluebird). */
    private fun atenderPedido() {
        if (!Gala.PAX_POR_BLUEBIRD) return
        try {
            val valor = FirebaseNativeBridge.nodo(LecturaPax.NODO)?.valor
            val p = PaxBluebird.pedido(valor) ?: return
            if (p.id == pedidoAtendido) return
            pedidoAtendido = p.id
            if (PaxBluebird.vencido(p, LecturaPax.lectorMs(valor))) return
            // v543 · A media revisión de campañas no se escribe nada en la PAX (ni con el teclado).
            if (recorrido?.revisando == true) {
                LecturaPaxNube.responder(PaxBluebird.Respuesta(p.id, false, false, false, RecorridoPax.OCUPADO))
                return
            }
            escribirNumero(p)
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.pedido", err)
        }
    }

    /**
     * El número en la caja «Nombre o C.U.» de «Búsqueda de clientes», completo y de una vez; se revisa
     * que quedó entero y se le da buscar. Solo ahí: en otra pantalla no se escribe nada y se dice.
     */
    private fun escribirNumero(p: PaxBluebird.Pedido) {
        fun contestar(ok: Boolean, motivo: String, conTeclado: Boolean = false) =
            LecturaPaxNube.responder(PaxBluebird.Respuesta(p.id, ok, false, conTeclado, motivo))
        val raiz = try { rootInActiveWindow } catch (err: Throwable) {
            Traza.anota("LectorBanco.raizPedido", err)
            null
        }
        if (raiz == null) {
            contestar(false, PaxBluebird.SIN_PANTALLA, conTeclado = true)
            return
        }
        val cajas = ArrayList<AccessibilityNodeInfo>()
        try {
            val pk = raiz.packageName?.toString()
            if (pk == null || pk == packageName || pk in LecturaPax.NO_SE_LEEN) {
                contestar(false, PaxBluebird.OTRA_APP)
                return
            }
            if (!PaxBluebird.esBusqueda(textosYCajas(raiz, cajas))) {
                contestar(false, PaxBluebird.NO_ES_BUSQUEDA)
                return
            }
            val i = PaxBluebird.elegirCaja(cajas.map { PaxBluebird.Caja(it.text?.toString(), pista(it), it.isFocused) })
            if (i == null) {
                contestar(false, PaxBluebird.SIN_CAJA, conTeclado = true)
                return
            }
            val caja = cajas[i]
            if (!caja.isFocused && !caja.performAction(AccessibilityNodeInfo.ACTION_FOCUS)) {
                caja.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            }
            val args = Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, p.digitos) }
            if (!caja.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) {
                contestar(false, PaxBluebird.NO_ACEPTO, conTeclado = true)
                return
            }
            if (!entero(caja, p.digitos)) {
                caja.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
                if (!entero(caja, p.digitos)) {
                    contestar(false, PaxBluebird.NO_QUEDO, conTeclado = true)
                    return
                }
            }
            val antes = textosDe(raiz)
            val pidio = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
                caja.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.id)
            if (!pidio) {
                contestar(true, PaxBluebird.ESCRITO_SIN_BUSCAR)
                return
            }
            manos.postDelayed({ comprobarBusqueda(p, antes) }, PaxBluebird.VER_BUSQUEDA_MS)
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.escribirNumero", err)
            contestar(false, PaxBluebird.noSePudo(err.javaClass.simpleName + ": " + (err.message ?: "")), conTeclado = true)
        } finally {
            for (c in cajas) soltar(c)
            soltar(raiz)
        }
    }

    // ── v543 · La revisión de campañas (RecorridoBluebird) ───────────

    /**
     * Un pedido de revisar a un cliente: si es nuevo y de ahora, el recorrido. Sin pedido (el celular
     * lo quitó: terminó la vuelta o «Detener»), ya no toca nada. Con el interruptor apagado, lo dice.
     */
    private fun atenderRevision() {
        try {
            val valor = FirebaseNativeBridge.nodo(LecturaPax.NODO)?.valor
            val p = RecorridoPax.pedido(valor)
            val r = recorrido
            if (p == null) {
                if (r != null && r.revisando) r.detenerSinContestar()
                return
            }
            if (p.id == revisionAtendida) return
            revisionAtendida = p.id
            if (RecorridoPax.vencido(p, LecturaPax.lectorMs(valor))) return
            if (!Gala.REVISAR_CAMPANAS || r == null) {
                LecturaPaxNube.responderRevision(RecorridoPax.Respuesta(p.id, RecorridoPax.Fin.DETENIDO, false, RecorridoPax.ANTES, RecorridoPax.APAGADA))
                return
            }
            r.empezar(p)
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.revision", err)
        }
    }

    /** v543 · El recorrido y los ids de cada vista (sin ellos no reconoce las pantallas), aunque la grabadora esté apagada. */
    private fun prepararRecorrido() {
        try {
            if (recorrido == null) {
                recorrido = RecorridoBluebird(this, { paqueteBanco ?: GrabadoraPax.PAQUETE_BANCO }, { leerAhora() })
            }
            val info = serviceInfo ?: return
            info.flags = info.flags or AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS
            serviceInfo = info
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.prepararRecorrido", err)
        }
    }

    // ── v533 · «Pegar en la PAX» ─────────────────────────────────────

    /** Un pedido de pegar del celular: si es nuevo y de ahora, se pega en la caja con el cursor (PegarPax). */
    private fun atenderPegado() {
        if (!Gala.PEGAR_EN_PAX) return
        try {
            val valor = FirebaseNativeBridge.nodo(LecturaPax.NODO)?.valor
            val p = PegarPax.pedido(valor) ?: return
            if (p.id == pegadoAtendido) return
            pegadoAtendido = p.id
            if (PegarPax.vencido(p, LecturaPax.lectorMs(valor))) return
            // v543 · A media revisión de campañas no se pega nada en la PAX.
            if (recorrido?.revisando == true) {
                LecturaPaxNube.responderPegado(PegarPax.Respuesta(p.id, false, RecorridoPax.OCUPADO))
                return
            }
            pegarTexto(p)
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.pegado", err)
        }
    }

    /**
     * El texto en la caja que YA tiene el cursor: reemplaza lo seleccionado o lo inserta en el cursor
     * (PegarPax.combinar), deja el cursor al final de lo pegado y revisa que quedó. No busca la caja,
     * no navega ni toca ningún botón: sin una caja con el cursor, no escribe y lo dice.
     */
    private fun pegarTexto(p: PegarPax.Pedido) {
        fun contestar(ok: Boolean, motivo: String) = LecturaPaxNube.responderPegado(PegarPax.Respuesta(p.id, ok, motivo))
        val raiz = try { rootInActiveWindow } catch (err: Throwable) {
            Traza.anota("LectorBanco.raizPegado", err)
            null
        }
        if (raiz == null) {
            contestar(false, PegarPax.SIN_PANTALLA)
            return
        }
        var caja: AccessibilityNodeInfo? = null
        try {
            val pk = raiz.packageName?.toString()
            if (pk == null || pk == packageName || pk in LecturaPax.NO_SE_LEEN) {
                contestar(false, PegarPax.OTRA_APP)
                return
            }
            caja = raiz.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
            if (caja == null) {
                contestar(false, PegarPax.SIN_CURSOR)
                return
            }
            if (!caja.isEditable) {
                contestar(false, PegarPax.NO_ES_CAJA)
                return
            }
            val conPista = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && caja.isShowingHintText
            val c = PegarPax.combinar(caja.text?.toString(), conPista, caja.textSelectionStart, caja.textSelectionEnd, p.texto)
            val args = Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, c.texto) }
            if (!caja.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) {
                contestar(false, PegarPax.NO_ACEPTO)
                return
            }
            val sel = Bundle().apply {
                putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_START_INT, c.cursor)
                putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_END_INT, c.cursor)
            }
            caja.performAction(AccessibilityNodeInfo.ACTION_SET_SELECTION, sel)
            caja.refresh()
            val quedo = caja.text?.toString()
            if (!PegarPax.quedo(quedo, c.texto)) {
                contestar(false, PegarPax.noQuedo(quedo?.length ?: 0, c.texto.length))
                return
            }
            contestar(true, PegarPax.PEGADO)
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.pegarTexto", err)
            contestar(false, PegarPax.noSePudo(err.javaClass.simpleName + ": " + (err.message ?: "")))
        } finally {
            caja?.let { soltar(it) }
            soltar(raiz)
        }
    }

    /** Tras darle buscar: si la pantalla cambió, ya buscó; si no, que el gestor toque buscar en el Bluebird. */
    private fun comprobarBusqueda(p: PaxBluebird.Pedido, antes: List<String>) {
        val raiz = try { rootInActiveWindow } catch (err: Throwable) {
            Traza.anota("LectorBanco.verBusqueda", err)
            null
        }
        try {
            val busco = PaxBluebird.yaBusco(antes, if (raiz == null) emptyList() else textosDe(raiz))
            LecturaPaxNube.responder(
                PaxBluebird.Respuesta(p.id, true, busco, false, if (busco) PaxBluebird.ESCRITO else PaxBluebird.ESCRITO_SIN_BUSCAR)
            )
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.verBusqueda", err)
            LecturaPaxNube.responder(PaxBluebird.Respuesta(p.id, true, false, false, PaxBluebird.ESCRITO_SIN_BUSCAR))
        } finally {
            raiz?.let { soltar(it) }
        }
    }

    /** Los textos de la pantalla (texto, pista o descripción de cada nodo) y las cajas donde se escribe (las suelta quien las pidió). */
    private fun textosYCajas(raiz: AccessibilityNodeInfo, cajas: MutableList<AccessibilityNodeInfo>): List<String> {
        val textos = ArrayList<String>()
        anotar(raiz, textos)
        val pila = ArrayDeque<AccessibilityNodeInfo>()
        for (i in raiz.childCount - 1 downTo 0) raiz.getChild(i)?.let { pila.addLast(it) }
        var vistos = 0
        while (pila.isNotEmpty()) {
            val n = pila.removeLast()
            vistos++
            var guardada = false
            try {
                if (vistos <= LecturaPax.MAX_NODOS) {
                    anotar(n, textos)
                    if (n.isEditable) {
                        cajas.add(n)
                        guardada = true
                    }
                    for (i in n.childCount - 1 downTo 0) n.getChild(i)?.let { pila.addLast(it) }
                }
            } catch (err: Throwable) {
                Traza.anota("LectorBanco.cajas", err)
            } finally {
                if (!guardada) soltar(n)
            }
        }
        return textos
    }

    /** Solo los textos de la pantalla, pedidos de nuevo a la app. */
    private fun textosDe(raiz: AccessibilityNodeInfo): List<String> {
        raiz.refresh()
        val cajas = ArrayList<AccessibilityNodeInfo>()
        return try {
            textosYCajas(raiz, cajas)
        } finally {
            for (c in cajas) soltar(c)
        }
    }

    /** El texto del nodo, su pista (la letra gris de una caja vacía) y su descripción. */
    private fun anotar(n: AccessibilityNodeInfo, textos: MutableList<String>) {
        n.text?.toString()?.trim()?.takeIf { it.isNotEmpty() }?.let { textos.add(it) }
        pista(n)?.let { textos.add(it) }
        n.contentDescription?.toString()?.trim()?.takeIf { it.isNotEmpty() }?.let { textos.add(it) }
    }

    private fun pista(n: AccessibilityNodeInfo): String? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) n.hintText?.toString()?.trim()?.takeIf { it.isNotEmpty() } else null

    /** ¿La caja tiene el número entero? (se le vuelve a pedir su contenido a la app). */
    private fun entero(caja: AccessibilityNodeInfo, digitos: String): Boolean {
        caja.refresh()
        return PaxBluebird.quedoEntero(caja.text?.toString(), digitos)
    }

    private fun leer() {
        pendienteDesde = 0L
        val deQuien = avisaron.toSet()
        val abiertas = abrieron.toSet()
        avisaron.clear()
        abrieron.clear()
        val raiz = raizDe(deQuien)
        if (raiz == null) {
            latido(forzar = false)
            return
        }
        leerDe(raiz, abiertas, forzar = false)
    }

    /**
     * v543 · Lo que se ve, leído y subido ya, aunque sea igual que lo último (sin esperar los 400 ms):
     * el recorrido lo pide antes de tocar la pantalla que sigue. Dos clientes con las mismas cifras no se
     * quedan sin subir. No va a la grabadora (la lectura de siempre ya la graba).
     */
    private fun leerAhora() {
        val raiz = raizDe(emptySet()) ?: return
        leerDe(raiz, emptySet(), forzar = true)
    }

    /** Lee esta ventana y sube lo que cambió (con `forzar`, aunque no haya cambiado). Suelta la raíz. */
    private fun leerDe(raiz: AccessibilityNodeInfo, abiertas: Set<String>, forzar: Boolean) {
        try {
            val pk = raiz.packageName?.toString()
            if (pk == null || !sirve(pk)) return
            lecturas++
            // v538 · De la app del banco, además, la pantalla completa para la grabadora.
            val grabar = if (forzar) null else grabadora?.takeIf { it.graba(pk) }
            val nodos = if (grabar != null) ArrayList<GrabadoraPax.Nodo>() else null
            val todos = if (nodos == null) textos(raiz) else textosGrabando(raiz, nodos)
            if (grabar != null && nodos != null) grabar.pantalla(pk, ventanaBanco, nodos)
            val crudos = todos.map { it.first.t }
            val pasos = LecturaPax.pasosEn(crudos)
            // Primero lo que se ve; si así no se reconoce, con todo lo de la pantalla. v542: con
            // Gala.LISTA_CAMPANAS, «Planes de pago 0 disponibles» es «sin campaña».
            val otraCantidad = Gala.LISTA_CAMPANAS
            val lectura = LecturaPax.leer(todos.filter { it.second }.map { it.first }, otraCantidad)
                ?: LecturaPax.leer(todos.map { it.first }, otraCantidad)
            ultApp = pk
            ultTextos = crudos.size
            ultPasos = pasos
            ultPantalla = lectura?.pantalla?.clave
            if (lectura == null) {
                // Salió de la pantalla en esa misma app: al volver se sube otra vez. Otra app (la
                // cortina del sistema, mientras no se sabe cuál es la del banco) no cuenta.
                if (pk == ultimaVistaDe) ultimaVista = null
                if (LecturaPax.pareceDelBanco(crudos)) subirVisto(pk, crudos, pasos) else latido(forzar = false)
                return
            }
            if (paqueteBanco == null && LecturaPax.esLaAppDelBanco(crudos)) {
                paqueteBanco = pk
                limitarA(pk)
                grabadora?.reconocida(pk)
            }
            val huella = LecturaPax.huella(lectura)
            val cambio = huella != ultimaVista || pk != ultimaVistaDe
            ultimaVista = huella
            ultimaVistaDe = pk
            if (!forzar && !cambio && pk !in abiertas) {
                latido(forzar = false)
                return
            }
            LecturaPaxNube.subir(lectura, latidoMapa())
            ultimoLatido = SystemClock.elapsedRealtime()
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.leer", err)
        } finally {
            soltar(raiz)
        }
    }

    /** ¿Se puede leer esta app? Nunca Conv·AU ni los chats; ya conocida la del banco, solo esa. */
    private fun sirve(pk: String?): Boolean =
        pk != null && pk != packageName && pk !in LecturaPax.NO_SE_LEEN && (paqueteBanco == null || pk == paqueteBanco)

    /**
     * La ventana que se lee: la activa si es de una app que avisó; si no, la ventana de app (no la
     * del sistema ni el teclado) de una que avisó; si ninguna, la activa si se puede leer.
     */
    private fun raizDe(deQuien: Set<String>): AccessibilityNodeInfo? {
        val activa = try { rootInActiveWindow } catch (err: Throwable) {
            Traza.anota("LectorBanco.activa", err)
            null
        }
        val pkActiva = activa?.packageName?.toString()
        if (activa != null && sirve(pkActiva) && pkActiva in deQuien) return activa
        val ventanas = try { windows } catch (err: Throwable) {
            Traza.anota("LectorBanco.ventanas", err)
            null
        }
        for (w in ventanas.orEmpty()) {
            if (w.type != AccessibilityWindowInfo.TYPE_APPLICATION) continue
            val r = try { w.root } catch (err: Throwable) {
                Traza.anota("LectorBanco.ventana", err)
                null
            } ?: continue
            val pk = r.packageName?.toString()
            if (sirve(pk) && pk in deQuien) {
                activa?.let { soltar(it) }
                return r
            }
            soltar(r)
        }
        if (activa != null && sirve(pkActiva)) return activa
        activa?.let { soltar(it) }
        return null
    }

    /**
     * Los textos de la pantalla, en orden, con su caja y si se ven. Con topes: nunca recorre sin
     * fin. La raíz la suelta quien la pidió (leer); aquí solo las hijas.
     */
    private fun textos(raiz: AccessibilityNodeInfo): List<Pair<LecturaPax.Texto, Boolean>> {
        val salida = ArrayList<Pair<LecturaPax.Texto, Boolean>>()
        val pila = ArrayDeque<AccessibilityNodeInfo>()
        val caja = Rect()
        tomar(raiz, caja, salida)
        for (i in raiz.childCount - 1 downTo 0) raiz.getChild(i)?.let { pila.addLast(it) }
        var vistos = 0
        while (pila.isNotEmpty()) {
            val n = pila.removeLast()
            vistos++
            try {
                if (vistos <= LecturaPax.MAX_NODOS && salida.size < LecturaPax.MAX_TEXTOS) {
                    tomar(n, caja, salida)
                    for (i in n.childCount - 1 downTo 0) n.getChild(i)?.let { pila.addLast(it) }
                }
            } catch (err: Throwable) {
                Traza.anota("LectorBanco.textos", err)
            } finally {
                soltar(n)
            }
        }
        return salida
    }

    /** El texto de un nodo (o su descripción, si no trae texto), con su caja y si se ve. */
    private fun tomar(n: AccessibilityNodeInfo, caja: Rect, salida: MutableList<Pair<LecturaPax.Texto, Boolean>>) {
        val t = n.text?.toString()?.trim().orEmpty().ifEmpty { n.contentDescription?.toString()?.trim().orEmpty() }
        if (t.isEmpty()) return
        n.getBoundsInScreen(caja)
        salida.add(LecturaPax.Texto(t, caja.left, caja.top, caja.right, caja.bottom) to n.isVisibleToUser)
    }

    /** Una pantalla que parece del banco y no se reconoció: tal cual, para revisarla (una vez cada una). */
    private fun subirVisto(pk: String, crudos: List<String>, pasos: Int) {
        val h = (pk + "\n" + crudos.joinToString("\n")).hashCode()
        if (h == vistoSubido) {
            latido(forzar = false)
            return
        }
        vistoSubido = h
        LecturaPaxNube.visto(LecturaPax.aVisto(pk, crudos, pasos), latidoMapa())
        ultimoLatido = SystemClock.elapsedRealtime()
    }

    /** Lo que cuenta el lector, cada LATIDO_MS como mucho (o ya, con `forzar`). */
    private fun latido(forzar: Boolean) {
        val ahora = SystemClock.elapsedRealtime()
        if (!forzar && ahora - ultimoLatido < LecturaPax.LATIDO_MS) return
        ultimoLatido = ahora
        LecturaPaxNube.latido(latidoMapa())
    }

    /** El latido; v538: con cómo va la grabación (`gr`), si graba. */
    private fun latidoMapa(): Map<String, Any?> {
        val m = LecturaPax.latido(paqueteBanco, avisos, lecturas, ultApp, ultTextos, ultPasos, ultPantalla)
        val gr = grabadora?.estado ?: return m
        return LinkedHashMap(m).apply { put(GrabadoraPax.LATIDO, gr) }
    }

    // ── v538 · La grabación de la app del banco (Gala.GRABAR_PAX) ────

    /**
     * La grabadora y los avisos que necesita: toques, texto, elegir y deslizar (los de leer siguen
     * igual), con el id de cada vista. v539: graba la app del banco desde su primera pantalla, sin
     * esperar a reconocerla (GrabadoraPax.paqueteInicial).
     */
    private fun prepararGrabar() {
        try {
            if (grabadora == null) grabadora = GrabadoraBluebird(applicationContext)
            val info = serviceInfo ?: return
            info.eventTypes = info.eventTypes or EVENTOS_GRABAR
            info.flags = info.flags or AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS
            serviceInfo = info
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.prepararGrabar", err)
        }
    }

    /** Un aviso de la app del banco que va a la grabadora: lo que hizo el gestor o la ventana que se abrió. */
    private fun grabarEvento(e: AccessibilityEvent) {
        val g = grabadora ?: return
        val pk = e.packageName?.toString() ?: return
        if (!g.graba(pk)) return
        val tipo = when (e.eventType) {
            AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED -> GrabadoraPax.Tipo.VENTANA
            AccessibilityEvent.TYPE_VIEW_CLICKED -> GrabadoraPax.Tipo.TOQUE
            AccessibilityEvent.TYPE_VIEW_LONG_CLICKED -> GrabadoraPax.Tipo.LARGO
            AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED -> GrabadoraPax.Tipo.TEXTO
            AccessibilityEvent.TYPE_VIEW_SCROLLED -> GrabadoraPax.Tipo.DESLIZA
            AccessibilityEvent.TYPE_VIEW_SELECTED -> GrabadoraPax.Tipo.ELIGE
            else -> return
        }
        val t = System.currentTimeMillis()
        val clase = e.className?.toString()
        if (tipo == GrabadoraPax.Tipo.VENTANA) {
            // Una ventana nueva (no un panel que cambió dentro): sus pantallas llevan su nombre.
            if (e.contentChangeTypes == 0) ventanaBanco = clase
            g.evento(pk, GrabadoraPax.Evento(tipo, t, clase, texto = textoDe(e)))
            return
        }
        if (tipo == GrabadoraPax.Tipo.DESLIZA) {
            if (clase == deslizadoDe && t - ultimoDeslizar in 0 until GrabadoraPax.DESLIZAR_MS) return
            deslizadoDe = clase
            ultimoDeslizar = t
        }
        val fuente = try { e.source } catch (err: Throwable) {
            Traza.anota("LectorBanco.fuente", err)
            null
        }
        try {
            val contrasena = e.isPassword || fuente?.isPassword == true
            val caja = Rect()
            fuente?.getBoundsInScreen(caja)
            g.evento(
                pk,
                GrabadoraPax.Evento(
                    tipo, t, clase,
                    id = fuente?.viewIdResourceName,
                    // De una contraseña, ni el texto sale de aquí.
                    texto = if (contrasena) null else textoDe(e),
                    desc = if (contrasena) null else e.contentDescription?.toString(),
                    l = caja.left, tt = caja.top, r = caja.right, b = caja.bottom,
                    conCaja = fuente != null,
                    contrasena = contrasena,
                    agregados = if (tipo == GrabadoraPax.Tipo.TEXTO) e.addedCount else -1,
                    quitados = if (tipo == GrabadoraPax.Tipo.TEXTO) e.removedCount else -1,
                    desde = if (tipo == GrabadoraPax.Tipo.DESLIZA) e.fromIndex else -1,
                    hasta = if (tipo == GrabadoraPax.Tipo.DESLIZA) e.toIndex else -1,
                    total = if (tipo == GrabadoraPax.Tipo.DESLIZA) e.itemCount else -1,
                    y = if (tipo == GrabadoraPax.Tipo.DESLIZA) e.scrollY else -1,
                )
            )
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.grabarEvento", err)
        } finally {
            fuente?.let { soltar(it) }
        }
    }

    /** El texto de un aviso (sus partes juntas), o null si no trae. */
    private fun textoDe(e: AccessibilityEvent): String? =
        e.text.orEmpty().joinToString(" ") { it?.toString().orEmpty() }.takeIf { it.isNotBlank() }

    /**
     * Como textos(), con los mismos textos en el mismo orden (lo que se lee no cambia), y además
     * cada nodo de la pantalla, con su profundidad, para la grabadora: hasta GrabadoraPax.MAX_NODOS,
     * aunque ya no quepan más textos. La raíz la suelta quien la pidió (leer); aquí solo las hijas.
     */
    private fun textosGrabando(raiz: AccessibilityNodeInfo, nodos: MutableList<GrabadoraPax.Nodo>): List<Pair<LecturaPax.Texto, Boolean>> {
        val salida = ArrayList<Pair<LecturaPax.Texto, Boolean>>()
        val pila = ArrayDeque<AccessibilityNodeInfo>()
        val profs = ArrayDeque<Int>()
        val caja = Rect()
        tomar(raiz, caja, salida)
        grabarNodo(raiz, 0, caja, nodos)
        for (i in raiz.childCount - 1 downTo 0) raiz.getChild(i)?.let {
            pila.addLast(it)
            profs.addLast(1)
        }
        var vistos = 0
        while (pila.isNotEmpty()) {
            val n = pila.removeLast()
            val prof = profs.removeLast()
            vistos++
            try {
                if (vistos <= LecturaPax.MAX_NODOS) {
                    if (salida.size < LecturaPax.MAX_TEXTOS) tomar(n, caja, salida)
                    if (nodos.size < GrabadoraPax.MAX_NODOS) grabarNodo(n, prof, caja, nodos)
                    for (i in n.childCount - 1 downTo 0) n.getChild(i)?.let {
                        pila.addLast(it)
                        profs.addLast(prof + 1)
                    }
                }
            } catch (err: Throwable) {
                Traza.anota("LectorBanco.textosGrabando", err)
            } finally {
                soltar(n)
            }
        }
        return salida
    }

    /** Un nodo tal como lo da Android, para la grabadora. De una contraseña, sin su texto. Nunca lanza. */
    private fun grabarNodo(n: AccessibilityNodeInfo, prof: Int, caja: Rect, nodos: MutableList<GrabadoraPax.Nodo>) {
        try {
            n.getBoundsInScreen(caja)
            val contrasena = n.isPassword
            val coleccion = n.collectionInfo
            val elemento = n.collectionItemInfo
            nodos.add(
                GrabadoraPax.Nodo(
                    prof = prof,
                    clase = n.className?.toString(),
                    id = n.viewIdResourceName,
                    texto = if (contrasena) null else n.text?.toString(),
                    desc = n.contentDescription?.toString(),
                    pista = pista(n),
                    estado = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) n.stateDescription?.toString() else null,
                    panel = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) n.paneTitle?.toString() else null,
                    l = caja.left,
                    t = caja.top,
                    r = caja.right,
                    b = caja.bottom,
                    tocable = n.isClickable,
                    largo = n.isLongClickable,
                    editable = n.isEditable,
                    desliza = n.isScrollable,
                    marcable = n.isCheckable,
                    marcado = n.isChecked,
                    elegido = n.isSelected,
                    activo = n.isEnabled,
                    foco = n.isFocused,
                    contrasena = contrasena,
                    visible = n.isVisibleToUser,
                    encabezado = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && n.isHeading,
                    hijos = n.childCount,
                    filas = coleccion?.rowCount ?: -1,
                    columnas = coleccion?.columnCount ?: -1,
                    fila = elemento?.rowIndex ?: -1,
                    columna = elemento?.columnIndex ?: -1,
                )
            )
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.grabarNodo", err)
        }
    }

    /** Antes de Android 13 los nodos se devuelven a mano; después ya no hace falta. */
    @Suppress("DEPRECATION")
    private fun soltar(n: AccessibilityNodeInfo) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            try { n.recycle() } catch (err: Throwable) { Traza.anota("LectorBanco.soltar", err) }
        }
    }

    /** De aquí en adelante Android solo avisa de la app del banco. */
    private fun limitarA(pk: String) {
        try {
            val info = serviceInfo ?: return
            info.packageNames = arrayOf(pk)
            serviceInfo = info
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.limitar", err)
        }
    }

    private companion object {
        /** Cuántas apps distintas se recuerdan entre lectura y lectura (nunca crece sin fin). */
        const val MAX_APPS = 16

        /** v508 · Con qué nombre se engancha a los pedidos de «Mandar a la PAX». */
        const val QUIEN_PEDIDO = "lectorPedido"

        /** v534 · Cada cuánto, como mucho, un aviso de pantalla revisa la conexión con Firebase. */
        const val REVISAR_CONEXION_MS = 10_000L

        /** v538 · Los avisos que pide la grabadora (los de leer vienen del XML del servicio). */
        const val EVENTOS_GRABAR = AccessibilityEvent.TYPE_VIEW_CLICKED or AccessibilityEvent.TYPE_VIEW_LONG_CLICKED or
            AccessibilityEvent.TYPE_VIEW_SELECTED or AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED or
            AccessibilityEvent.TYPE_VIEW_SCROLLED
    }
}
