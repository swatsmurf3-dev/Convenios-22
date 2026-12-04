package mx.controla.convau

import android.accessibilityservice.AccessibilityService
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import java.util.Calendar
import kotlin.math.max
import kotlin.math.min

/**
 * ═══════════════════════════════════════════════════════════════════
 * LectorWhatsApp — el lector de los chats con tus clientes (v523, Gala.LECTOR_WHATSAPP)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (15-nov), al reabrir lo que §12 tenía descartado: que la app sepa lo que contestó
 * cada cliente. Un servicio de accesibilidad aparte del de la Bluebird (LectorBanco), que
 * se prende en el celular (Ajustes → Accesibilidad → «Conv·AU · WhatsApp»).
 *
 * CUÁNDO LEE: solo WhatsApp y WhatsApp Business (lector_whatsapp.xml), y solo si la app
 * acaba de abrir el chat de un cliente (LectorWhatsAppEstado.vigente: el botón de WhatsApp
 * de GalaWhatsApp lo deja anotado por 10 minutos). Si en la pantalla está otro chat, no se
 * guarda nada de él.
 *
 * SOLO LEE, NUNCA TOCA: no aprieta, no escribe y no desliza. Lee lo que ya está en la
 * pantalla cuando deja de moverse (ESPERA_MS sin avisos, sin pasar de MAX_ESPERA_MS).
 *
 * QUÉ HACE CON LO LEÍDO: en la v523 (paso 1) se quedaba en la memoria del teléfono
 * (LectorWhatsAppEstado) y la ficha lo enseñaba. v524 (paso 2): además se junta con lo
 * guardado en `conversaciones/<cliente>` (ConversacionesNube), sin duplicar. Qué es
 * cada texto lo decide ConversacionWhatsApp (nucleo, JUnit): aquí solo se recorre la pantalla.
 *
 * v541 · GRABA EL CHAT DEL CLIENTE (Gala.GRABAR_WHATSAPP, GrabadoraWhatsAppCelular): como el
 * Bluebird con la app del banco, cada pantalla del chat con sus nodos tal cual, las ventanas y
 * lo que hace el gestor (toques, lo que escribe, lo que elige y lo que desliza), en WhatsApp y
 * en Business (Angel: «uso los dos»). Solo el chat que pasó la misma revisión que lo leído (el
 * que la app abrió con su botón, con el título de ese cliente): lo de otro chat, de la lista de
 * chats o de un menú no llega a la grabadora (GrabadoraWhatsApp.Puerta). Lo que se lee no
 * cambia: el recorrido es el mismo y los avisos que pide la grabadora no mueven la lectura.
 */
class LectorWhatsApp : AccessibilityService() {

    private val manos = Handler(Looper.getMainLooper())
    private val leerLuego = Runnable { leer() }

    /** Desde cuándo hay una lectura pendiente (0 = ninguna). */
    private var pendienteDesde = 0L

    /** v541 · La grabación de los chats (null: Gala.GRABAR_WHATSAPP apagado o no se pudo preparar). */
    private var grabadora: GrabadoraWhatsAppCelular? = null

    /** v541 · Lo que hizo el gestor espera aquí a saber si la pantalla que sigue es el chat del cliente. */
    private val puerta = GrabadoraWhatsApp.Puerta()

    /** v541 · La clase de cada ventana de WhatsApp por su número (va con cada pantalla que se graba). */
    private val ventanas = HashMap<Int, String>()

    /** v541 · Deslizar: el último que se grabó y de qué clase de lista (uno por segundo, sin pedirle nada a Android). */
    private var ultimoDeslizar = 0L
    private var deslizadoDe: String? = null

    override fun onServiceConnected() {
        super.onServiceConnected()
        if (!Gala.LECTOR_WHATSAPP) return
        try {
            // v541 · Se prendió en este teléfono: si Android lo apaga, la fila de Ajustes lo dice.
            GalaEstado.anotarLectorWhatsAppUsado(applicationContext)
            if (Gala.GRABAR_WHATSAPP) prepararGrabar()
        } catch (err: Throwable) {
            Traza.anota("LectorWhatsApp.conectar", err)
        }
    }

    override fun onAccessibilityEvent(e: AccessibilityEvent?) {
        if (!Gala.LECTOR_WHATSAPP || e == null) return
        try {
            val pk = e.packageName?.toString() ?: return
            if (pk !in ConversacionWhatsApp.PAQUETES) return
            if (LectorWhatsAppEstado.vigente(System.currentTimeMillis()) == null) {
                puerta.olvidar()
                return
            }
            if (grabadora != null) grabarAviso(e)
            // v541 · Los toques, lo escrito y lo elegido solo los pide la grabadora: no mueven la lectura.
            if ((e.eventType and EVENTOS_GRABAR) != 0) return
            val ahora = SystemClock.elapsedRealtime()
            if (pendienteDesde == 0L) pendienteDesde = ahora
            val espera = max(0L, min(ESPERA_MS, pendienteDesde + MAX_ESPERA_MS - ahora))
            manos.removeCallbacks(leerLuego)
            manos.postDelayed(leerLuego, espera)
        } catch (err: Throwable) {
            Traza.anota("LectorWhatsApp.evento", err)
        }
    }

    override fun onInterrupt() = Unit

    override fun onDestroy() {
        manos.removeCallbacksAndMessages(null)
        puerta.olvidar()
        grabadora?.let {
            if (GrabadoraWhatsAppCelular.actual === it) GrabadoraWhatsAppCelular.actual = null
            it.soltar()
        }
        grabadora = null
        super.onDestroy()
    }

    private fun leer() {
        pendienteDesde = 0L
        if (!Gala.LECTOR_WHATSAPP) return
        val ahoraMs = System.currentTimeMillis()
        // v541 · Lo que no se puede comprobar que sea el chat del cliente: lo que esperaba la grabadora se olvida.
        val esperado = LectorWhatsAppEstado.vigente(ahoraMs)
        if (esperado == null) {
            puerta.olvidar()
            return
        }
        val raiz = try { rootInActiveWindow } catch (err: Throwable) {
            Traza.anota("LectorWhatsApp.raiz", err)
            null
        }
        if (raiz == null) {
            puerta.olvidar()
            return
        }
        try {
            val pk = raiz.packageName?.toString()
            if (pk == null || pk !in ConversacionWhatsApp.PAQUETES) {
                puerta.olvidar()
                return
            }
            val caja = Rect()
            raiz.getBoundsInScreen(caja)
            val ancho = caja.width()
            val alto = caja.height()
            // v541 · Con la grabadora, el mismo recorrido junta también la pantalla completa.
            val nodosGrabar = if (grabadora != null) ArrayList<GrabadoraPax.Nodo>() else null
            val nodos = nodosDe(raiz, nodosGrabar)
            val hoy = hoy()
            val lectura = ConversacionWhatsApp.leer(nodos, ancho, alto, hoy)
            // Una pantalla sin título (un menú, la lista de chats) no se guarda: se espera el chat.
            if (lectura.titulo.isBlank()) {
                puerta.olvidar()
                return
            }
            val visto = LectorWhatsAppEstado.aGuardar(esperado, lectura, nodos, hoy, ahoraMs)
            LectorWhatsAppEstado.guardar(visto)
            // v524 · Paso 2: lo del chat de ese cliente se junta con lo guardado (ConversacionesNube).
            if (visto.coincide) ConversacionesNube.juntarYGuardar(esperado.clave, visto.lectura.mensajes, hoy)
            // v541 · Solo el chat de ese cliente llega a la grabadora, con lo que hizo el gestor en él.
            if (nodosGrabar != null) grabar(pk, esperado, raiz.windowId, lectura.titulo, visto.coincide, nodosGrabar)
        } catch (err: Throwable) {
            Traza.anota("LectorWhatsApp.leer", err)
        } finally {
            soltar(raiz)
        }
    }

    /**
     * Los nodos de la pantalla con texto o descripción (o el estado de un mensaje), con su caja.
     * v541 · Con `grabar`, el mismo recorrido junta además cada nodo de la pantalla con su
     * profundidad, para la grabadora (hasta GrabadoraPax.MAX_NODOS): lo que se lee no cambia
     * (en cuanto deja de leerse, ya no vuelve a leerse nada; la grabadora sigue bajando).
     */
    private fun nodosDe(raiz: AccessibilityNodeInfo, grabar: MutableList<GrabadoraPax.Nodo>?): List<ConversacionWhatsApp.Nodo> {
        val salida = ArrayList<ConversacionWhatsApp.Nodo>()
        val caja = Rect()
        tomar(raiz, caja, salida)
        if (grabar != null) grabarNodo(raiz, 0, caja, grabar)
        val pila = ArrayDeque<AccessibilityNodeInfo>()
        val profs = ArrayDeque<Int>()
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
                val leerEste = vistos <= MAX_NODOS && salida.size < MAX_TEXTOS
                val grabarEn = grabar?.takeIf { it.size < GrabadoraPax.MAX_NODOS }
                if (leerEste) tomar(n, caja, salida)
                if (grabarEn != null) grabarNodo(n, prof, caja, grabarEn)
                if (leerEste || grabarEn != null) {
                    for (i in n.childCount - 1 downTo 0) n.getChild(i)?.let {
                        pila.addLast(it)
                        profs.addLast(prof + 1)
                    }
                }
            } catch (err: Throwable) {
                Traza.anota("LectorWhatsApp.nodos", err)
            } finally {
                soltar(n)
            }
        }
        return salida
    }

    private fun tomar(n: AccessibilityNodeInfo, caja: Rect, salida: MutableList<ConversacionWhatsApp.Nodo>) {
        if (!n.isVisibleToUser) return
        val texto = n.text?.toString()?.trim().orEmpty()
        val desc = n.contentDescription?.toString()?.trim().orEmpty()
        val id = n.viewIdResourceName.orEmpty()
        if (texto.isEmpty() && desc.isEmpty() && !id.endsWith("/status")) return
        n.getBoundsInScreen(caja)
        salida.add(ConversacionWhatsApp.Nodo(texto, desc, id, caja.left, caja.top, caja.right, caja.bottom))
    }

    // ── v541 · La grabación del chat del cliente (Gala.GRABAR_WHATSAPP) ──

    /**
     * La grabadora y los avisos que necesita: toques, texto y elegir (los de leer, deslizar
     * incluido, siguen como en lector_whatsapp.xml, que ya pide el id de cada vista).
     */
    private fun prepararGrabar() {
        try {
            val g = grabadora ?: GrabadoraWhatsAppCelular(applicationContext).also { grabadora = it }
            GrabadoraWhatsAppCelular.actual = g
            val info = serviceInfo ?: return
            info.eventTypes = info.eventTypes or EVENTOS_GRABAR
            serviceInfo = info
        } catch (err: Throwable) {
            Traza.anota("LectorWhatsApp.prepararGrabar", err)
        }
    }

    /**
     * Un aviso de WhatsApp para la grabadora (lo que hizo el gestor o la ventana que se abrió):
     * espera en la puerta, con el número de su ventana, a saber si la pantalla que sigue es el chat
     * del cliente. Nunca lanza.
     */
    private fun grabarAviso(e: AccessibilityEvent) {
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
        val ventanaId = e.windowId
        if (tipo == GrabadoraPax.Tipo.VENTANA) {
            // Una ventana nueva (no un panel que cambió dentro): sus pantallas llevan su nombre.
            if (e.contentChangeTypes == 0 && clase != null) {
                if (ventanas.size >= MAX_VENTANAS && ventanaId !in ventanas) ventanas.clear()
                ventanas[ventanaId] = clase
            }
            puerta.aviso(GrabadoraWhatsApp.Aviso(ventanaId, GrabadoraPax.Evento(tipo, t, clase, texto = textoDe(e))))
            return
        }
        if (tipo == GrabadoraPax.Tipo.DESLIZA) {
            if (clase == deslizadoDe && t - ultimoDeslizar in 0 until GrabadoraPax.DESLIZAR_MS) return
            deslizadoDe = clase
            ultimoDeslizar = t
        }
        val fuente = try { e.source } catch (err: Throwable) {
            Traza.anota("LectorWhatsApp.fuente", err)
            null
        }
        try {
            val contrasena = e.isPassword || fuente?.isPassword == true
            val caja = Rect()
            fuente?.getBoundsInScreen(caja)
            puerta.aviso(
                GrabadoraWhatsApp.Aviso(
                    ventanaId,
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
                    ),
                ),
            )
        } catch (err: Throwable) {
            Traza.anota("LectorWhatsApp.grabarAviso", err)
        } finally {
            fuente?.let { soltar(it) }
        }
    }

    /** El texto de un aviso (sus partes juntas), o null si no trae. */
    private fun textoDe(e: AccessibilityEvent): String? =
        e.text.orEmpty().joinToString(" ") { it?.toString().orEmpty() }.takeIf { it.isNotBlank() }

    /**
     * La pantalla leída pasa por la puerta: si es el chat del cliente (`coincide`, la misma revisión
     * que lo leído), va a la grabadora con lo que hizo el gestor en esa ventana y, si ahí empieza a
     * grabarse, con quién es. Si no, no se graba y lo que esperaba se olvida.
     */
    private fun grabar(
        pk: String,
        esperado: LectorWhatsAppEstado.Esperado,
        ventanaId: Int,
        titulo: String,
        coincide: Boolean,
        nodos: List<GrabadoraPax.Nodo>,
    ) {
        val g = grabadora ?: return
        val chat = if (coincide) GrabadoraWhatsApp.Chat(esperado.clave, ventanaId, titulo) else null
        val paso = puerta.pantalla(chat) ?: return
        val inicio = if (paso.empieza) GrabadoraWhatsAppCelular.Inicio(esperado.clave, esperado.nombre, titulo) else null
        g.pantalla(pk, inicio, paso.eventos, ventanas[ventanaId], nodos)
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
            Traza.anota("LectorWhatsApp.grabarNodo", err)
        }
    }

    /** La pista de una caja (la letra gris cuando está vacía). */
    private fun pista(n: AccessibilityNodeInfo): String? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) n.hintText?.toString()?.trim()?.takeIf { it.isNotEmpty() } else null

    /** Hoy en AAAA-MM-DD, con la hora del teléfono. */
    private fun hoy(): String {
        val c = Calendar.getInstance()
        return "%04d-%02d-%02d".format(c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
    }

    /** Antes de Android 13 los nodos se devuelven a mano; después ya no hace falta. */
    @Suppress("DEPRECATION")
    private fun soltar(n: AccessibilityNodeInfo) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            try { n.recycle() } catch (err: Throwable) { Traza.anota("LectorWhatsApp.soltar", err) }
        }
    }

    private companion object {
        const val ESPERA_MS = 500L
        const val MAX_ESPERA_MS = 2_000L
        const val MAX_NODOS = 1_500
        const val MAX_TEXTOS = 400

        /** v541 · Los avisos que pide la grabadora (los de leer, deslizar incluido, vienen de lector_whatsapp.xml). */
        const val EVENTOS_GRABAR = AccessibilityEvent.TYPE_VIEW_CLICKED or AccessibilityEvent.TYPE_VIEW_LONG_CLICKED or
            AccessibilityEvent.TYPE_VIEW_SELECTED or AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED

        /** v541 · De cuántas ventanas se recuerda su clase (nunca crece sin fin). */
        const val MAX_VENTANAS = 16
    }
}
