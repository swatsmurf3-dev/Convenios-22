package mx.controla.convau

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo
import mx.controla.convau.RecorridoPax.Fin
import mx.controla.convau.RecorridoPax.Hacer

/**
 * ═══════════════════════════════════════════════════════════════════
 * RecorridoBluebird — el Bluebird abre a un cliente hasta la oferta y regresa (v543, Gala.REVISAR_CAMPANAS)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo llama el lector (LectorBanco) cuando el celular pide revisar a un cliente
 * (`lecturaPax/revisar`). PLAN-GALA.md §67, paso 2. Cada TICK_MS:
 *   1. toma la ventana activa y la aplana (cada nodo con su id, su texto, su padre y
 *      cómo se comporta; nunca el texto de una contraseña);
 *   2. le pregunta a RecorridoPax qué sigue (nucleo, JUnit: qué pantalla es, qué se
 *      toca, cuándo se espera, se regresa o se detiene);
 *   3. lo hace: escribir el número y darle buscar, tocar un nodo, el «atrás» de
 *      Android, o contestar. Antes de tocar se pregunta otra vez si está permitido
 *      (RecorridoPax.permitido): lo que no está en la lista no se toca aunque el
 *      recorrido lo pida. Con `leer`, antes se lee y se sube la pantalla
 *      (LectorBanco.leerAhora, aunque sea igual que la del cliente anterior).
 *
 * LA PANTALLA, PRENDIDA: mientras revisa, una ventana de accesibilidad de 1 px que
 * no se puede tocar, con FLAG_KEEP_SCREEN_ON (TYPE_ACCESSIBILITY_OVERLAY, sin permiso
 * nuevo). Se quita al detenerse, cuando el celular quita el pedido (terminó la vuelta
 * o «Detener») o VENTANA_MS después del último pedido; v545: nunca con un cliente a
 * medias (con el aviso «no puedes recibir abonos» lleva hasta 5 intentos).
 *
 * «Detener» en el celular quita `revisar`: ya no toca nada y deja la PAX donde está,
 * sin contestar. Todo corre en el hilo principal. Nunca lanza.
 */
class RecorridoBluebird(
    private val servicio: AccessibilityService,
    /** La app del banco: la que reconoció el lector o la de siempre (GrabadoraPax.PAQUETE_BANCO). */
    private val paqueteBanco: () -> String,
    /** Lee lo que se ve y lo sube aunque sea igual que lo último (LectorBanco.leerAhora). */
    private val leerAhora: () -> Unit,
) {
    private val manos = Handler(Looper.getMainLooper())
    private val tick = Runnable { paso() }
    /**
     * VENTANA_MS después del último pedido. v545: con un cliente a medias (hasta 5 intentos por el aviso «no puedes
     * recibir abonos» y luego sus planes: cerca del minuto), la pantalla sigue prendida otro tanto.
     */
    private val quitarVentana: Runnable = object : Runnable {
        override fun run() {
            if (pedido != null) manos.postDelayed(this, VENTANA_MS) else soltarVentana()
        }
    }

    private var pedido: RecorridoPax.Pedido? = null
    private var estado: RecorridoPax.Estado? = null

    /** Desde cuándo no hay ventana que leer (0 = sí hay): con la pantalla apagada o bloqueada. */
    private var sinVentanaDesde = 0L

    /** Cuándo llegó el último pedido (0 = la vuelta terminó): para contestar «ocupado» entre cliente y cliente. */
    private var ultimoPedidoMs = 0L

    /** La ventana de 1 px que deja la pantalla prendida (null: no está puesta). */
    private var ventana: View? = null

    /** El pedido que está atendiendo, o null. */
    val pedidoId: String? get() = pedido?.id

    /**
     * ¿Está en una vuelta? Atendiendo a un cliente o esperando al siguiente (VENTANA_MS desde el último
     * pedido): «Mandar a la PAX» y «Pegar en la PAX» contestan RecorridoPax.OCUPADO.
     */
    val revisando: Boolean
        get() = pedido != null || (ultimoPedidoMs != 0L && ahora() - ultimoPedidoMs < VENTANA_MS)

    private fun ahora() = SystemClock.elapsedRealtime()

    /** Un cliente nuevo: el que estaba (si había) se deja sin contestar. */
    fun empezar(p: RecorridoPax.Pedido) {
        manos.removeCallbacks(tick)
        pedido = p
        estado = RecorridoPax.empezar(p.digitos, ahora())
        sinVentanaDesde = 0L
        ultimoPedidoMs = ahora()
        prenderPantalla()
        manos.post(tick)
    }

    /** El celular quitó el pedido (terminó la vuelta o «Detener»): no toca nada más y deja la PAX donde está. */
    fun detenerSinContestar() {
        manos.removeCallbacks(tick)
        pedido = null
        estado = null
        ultimoPedidoMs = 0L
        soltarVentana()
    }

    /** El lector se apaga. */
    fun soltar() {
        detenerSinContestar()
        manos.removeCallbacksAndMessages(null)
    }

    // ── Cada TICK_MS ─────────────────────────────────────────────────

    private fun paso() {
        val p = pedido ?: return
        val e0 = estado ?: return
        val raiz = try { servicio.rootInActiveWindow } catch (err: Throwable) {
            Traza.anota("RecorridoBluebird.raiz", err)
            null
        }
        if (raiz == null) {
            // Sin ventana que leer (apagada o bloqueada): si sigue así, se detiene y lo dice.
            val t = ahora()
            if (sinVentanaDesde == 0L) sinVentanaDesde = t
            if (t - sinVentanaDesde >= RecorridoPax.ESTABLE_MS) contestar(p, e0, Fin.DETENIDO, RecorridoPax.SIN_PANTALLA) else seguir()
            return
        }
        sinVentanaDesde = 0L
        val nodos = ArrayList<AccessibilityNodeInfo>()
        try {
            val pk = raiz.packageName?.toString()
            val deLaApp = pk != null && pk == paqueteBanco()
            val vistas = if (deLaApp) aplanar(raiz, nodos) else emptyList()
            val (e, a) = RecorridoPax.decidir(e0, vistas, ahora(), deLaApp)
            estado = e
            hacer(p, e, a, vistas, nodos)
        } catch (err: Throwable) {
            Traza.anota("RecorridoBluebird.paso", err)
            contestar(p, e0, Fin.DETENIDO, "No pude seguir en el paso «" + e0.paso.nombre + "» (" + err.javaClass.simpleName + ").")
        } finally {
            if (nodos.isEmpty()) soltar(raiz)
            for (n in nodos) soltar(n)
        }
    }

    private fun seguir() {
        manos.removeCallbacks(tick)
        manos.postDelayed(tick, RecorridoPax.TICK_MS)
    }

    /** Lo que dijo RecorridoPax. */
    private fun hacer(p: RecorridoPax.Pedido, e: RecorridoPax.Estado, a: RecorridoPax.Accion, vistas: List<RecorridoPax.Vista>, nodos: List<AccessibilityNodeInfo>) {
        when (a.hacer) {
            Hacer.ESPERAR -> seguir()
            Hacer.ESCRIBIR -> {
                val caja = nodos.getOrNull(a.indice)
                val falla = if (caja == null) PaxBluebird.SIN_CAJA else escribir(caja, p.digitos)
                if (falla != null) contestar(p, e, Fin.DETENIDO, falla) else seguir()
            }
            Hacer.TOCAR -> {
                val nodo = nodos.getOrNull(a.indice)
                // Otra vez la lista: lo que no está en ella no se toca aunque el recorrido lo pida.
                if (nodo == null || !RecorridoPax.permitido(vistas, a.indice, p.digitos)) {
                    // Por su id, nunca por su texto (puede traer un nombre o una cifra).
                    val que = vistas.getOrNull(a.indice)?.id?.takeIf { it.isNotEmpty() }?.let { "#$it" } ?: "un botón sin id"
                    contestar(p, e, Fin.DETENIDO, RecorridoPax.noPermitido(que, RecorridoPax.nombre(vistas)))
                    return
                }
                if (a.leer) leer()
                if (!nodo.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                    contestar(p, e, Fin.DETENIDO, noTomo(RecorridoPax.nombre(vistas), e.paso))
                    return
                }
                seguir()
            }
            Hacer.ATRAS -> {
                if (a.leer) leer()
                if (!servicio.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)) {
                    contestar(p, e, Fin.DETENIDO, "Android no dio el «atrás» en «" + RecorridoPax.nombre(vistas) + "» (paso «" + e.paso.nombre + "»).")
                    return
                }
                seguir()
            }
            Hacer.TERMINAR -> contestar(p, e, a.fin ?: Fin.DETENIDO, a.m)
            Hacer.DETENER -> contestar(p, e, Fin.DETENIDO, a.m)
        }
    }

    private fun leer() {
        try { leerAhora() } catch (err: Throwable) { Traza.anota("RecorridoBluebird.leer", err) }
    }

    private fun noTomo(pantalla: String, paso: RecorridoPax.Paso): String =
        "La PAX no tomó el toque en «$pantalla» (paso «${paso.nombre}»): no toqué nada más."

    /** Le contesta al celular cómo terminó este cliente. Detenido, la pantalla ya no se queda prendida. */
    private fun contestar(p: RecorridoPax.Pedido, e: RecorridoPax.Estado, fin: Fin, m: String) {
        manos.removeCallbacks(tick)
        if (pedido?.id != p.id) return
        pedido = null
        estado = null
        LecturaPaxNube.responderRevision(RecorridoPax.Respuesta(p.id, fin, e.esp, e.paso.nombre, m.ifBlank { RecorridoPax.textoFin(fin, e.esp) }))
        if (fin == Fin.DETENIDO) {
            ultimoPedidoMs = 0L
            soltarVentana()
        }
    }

    /**
     * El número en la caja de «Búsqueda de clientes» y buscar (como «Mandar a la PAX»): CajaPax lo deja
     * entero y con sus guiones (v544: también cuando la caja ya tenía al mismo cliente) y se le da buscar
     * con el teclado. null = listo; si no, por qué no.
     */
    private fun escribir(caja: AccessibilityNodeInfo, digitos: String): String? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return RecorridoPax.SIN_BUSCAR
        CajaPax.poner(caja, digitos)?.let { return RecorridoPax.noEscribio(it) }
        if (!caja.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.id)) return RecorridoPax.SIN_BUSCAR
        return null
    }

    // ── La pantalla, aplanada ────────────────────────────────────────

    /**
     * Los nodos en preorden (el padre antes que sus hijos, cada rama seguida), con su padre. `nodos`
     * queda con los mismos, en el mismo orden (los suelta quien los pidió). Con tope: nunca sin fin.
     */
    private fun aplanar(raiz: AccessibilityNodeInfo, nodos: MutableList<AccessibilityNodeInfo>): List<RecorridoPax.Vista> {
        val vistas = ArrayList<RecorridoPax.Vista>()
        val pila = ArrayDeque<Pair<AccessibilityNodeInfo, Int>>()
        pila.addLast(raiz to -1)
        while (pila.isNotEmpty()) {
            val (n, padre) = pila.removeLast()
            if (vistas.size >= MAX_NODOS) {
                soltar(n)
                continue
            }
            val i = vistas.size
            nodos.add(n)
            vistas.add(vista(n, padre))
            try {
                for (k in n.childCount - 1 downTo 0) n.getChild(k)?.let { pila.addLast(it to i) }
            } catch (err: Throwable) {
                Traza.anota("RecorridoBluebird.aplanar", err)
            }
        }
        return vistas
    }

    /**
     * Un nodo: su id corto, su texto (o su descripción), cómo se comporta y su clase (v544: los botones de la
     * PAX también se dan «editables»; la clase dice si es caja, RecorridoPax.esCaja). De una contraseña, sin texto.
     */
    private fun vista(n: AccessibilityNodeInfo, padre: Int): RecorridoPax.Vista {
        val contrasena = n.isPassword
        val texto = if (contrasena) "" else n.text?.toString()?.trim().orEmpty().ifEmpty { n.contentDescription?.toString()?.trim().orEmpty() }
        return RecorridoPax.Vista(
            RecorridoPax.idCorto(n.viewIdResourceName), texto, padre, n.isClickable, n.isEnabled, n.isEditable, contrasena,
            n.className?.toString().orEmpty(),
        )
    }

    // ── La pantalla, prendida ────────────────────────────────────────

    /** La ventana de 1 px con FLAG_KEEP_SCREEN_ON; se quita VENTANA_MS después del último pedido. */
    private fun prenderPantalla() {
        manos.removeCallbacks(quitarVentana)
        manos.postDelayed(quitarVentana, VENTANA_MS)
        if (ventana != null) return
        try {
            val wm = servicio.getSystemService(Context.WINDOW_SERVICE) as? WindowManager ?: return
            val v = View(servicio)
            val lp = WindowManager.LayoutParams(
                1, 1,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
                PixelFormat.TRANSLUCENT,
            ).apply { gravity = Gravity.TOP or Gravity.START }
            wm.addView(v, lp)
            ventana = v
        } catch (err: Throwable) {
            Traza.anota("RecorridoBluebird.prenderPantalla", err)
        }
    }

    private fun soltarVentana() {
        manos.removeCallbacks(quitarVentana)
        val v = ventana ?: return
        ventana = null
        try {
            (servicio.getSystemService(Context.WINDOW_SERVICE) as? WindowManager)?.removeView(v)
        } catch (err: Throwable) {
            Traza.anota("RecorridoBluebird.soltarVentana", err)
        }
    }

    /** Antes de Android 13 los nodos se devuelven a mano; después ya no hace falta. */
    @Suppress("DEPRECATION")
    private fun soltar(n: AccessibilityNodeInfo) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            try { n.recycle() } catch (err: Throwable) { Traza.anota("RecorridoBluebird.soltar", err) }
        }
    }

    private companion object {
        /**
         * La pantalla se queda prendida hasta tanto después del último pedido (v545: el siguiente llega en cuanto
         * contesta; la v543 lo mandaba a los 30 s). Con un cliente a medias, otro tanto (quitarVentana).
         */
        const val VENTANA_MS = 60_000L

        /** Los nodos que se aplanan de una pantalla, como mucho (la del banco trae unos cientos). */
        const val MAX_NODOS = 1500
    }
}
