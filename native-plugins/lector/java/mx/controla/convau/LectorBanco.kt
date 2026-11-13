package mx.controla.convau

import android.accessibilityservice.AccessibilityService
import android.graphics.Rect
import android.os.Build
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
            latido(forzar = true)
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.conectar", err)
        }
    }

    override fun onAccessibilityEvent(e: AccessibilityEvent?) {
        if (!Gala.LECTOR_BANCO || e == null) return
        try {
            avisos++
            val pk = e.packageName?.toString() ?: return
            if (pk == packageName || pk in LecturaPax.NO_SE_LEEN) return
            val conocido = paqueteBanco
            if (conocido != null && pk != conocido) return
            if (avisaron.size < MAX_APPS) avisaron.add(pk)
            if (e.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) abrieron.add(pk)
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
        manos.removeCallbacksAndMessages(null)
        super.onDestroy()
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
        try {
            val pk = raiz.packageName?.toString()
            if (pk == null || !sirve(pk)) return
            lecturas++
            val todos = textos(raiz)
            val crudos = todos.map { it.first.t }
            val pasos = LecturaPax.pasosEn(crudos)
            // Primero lo que se ve; si así no se reconoce, con todo lo de la pantalla.
            val lectura = LecturaPax.leer(todos.filter { it.second }.map { it.first }) ?: LecturaPax.leer(todos.map { it.first })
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
            }
            val huella = LecturaPax.huella(lectura)
            val cambio = huella != ultimaVista || pk != ultimaVistaDe
            ultimaVista = huella
            ultimaVistaDe = pk
            if (!cambio && pk !in abiertas) {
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

    private fun latidoMapa(): Map<String, Any?> =
        LecturaPax.latido(paqueteBanco, avisos, lecturas, ultApp, ultTextos, ultPasos, ultPantalla)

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
    }
}
