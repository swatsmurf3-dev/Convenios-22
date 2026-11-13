package mx.controla.convau

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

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
 * QUÉ LEE: solo pantallas con la barra de pasos de la app del banco
 * (LecturaPax.PASOS) y que sean Pago sugerido, Pago requerido o las de
 * campaña. Mientras no sabe cuál es la app del banco, mira solo los cambios
 * de pantalla de cualquier app y los suelta en el acto si no tienen la barra;
 * la primera vez que la reconoce, se queda con esa app (packageNames) y de
 * ahí en adelante Android ya no le avisa de ninguna otra.
 *
 * SOLO LEE, NUNCA TOCA: no aprieta nada ni escribe en la app del banco.
 *
 * QUÉ HACE CON LO LEÍDO: lo sube a `lecturaPax/pantallas/<clave>` con la hora
 * del servidor (LecturaPaxNube.subir). El celular lo junta para el cliente
 * cuya ficha tocó «Leer de la PAX» o «Mandar a la PAX». La misma pantalla con
 * lo mismo no se vuelve a subir antes de LecturaPax.REPETIR_MS, salvo que se
 * vuelva a abrir (así, si el celular empezó la lectura después, basta con
 * abrirla otra vez en el Bluebird).
 *
 * QUÉ SE LEE DE CADA PANTALLA lo decide LecturaPax (nucleo, JUnit). Aquí
 * solo se recorre la pantalla y se toman los textos visibles con su caja.
 */
class LectorBanco : AccessibilityService() {

    private val manos = Handler(Looper.getMainLooper())
    private val leerLuego = Runnable { leer() }

    /** Se abrió una pantalla (no solo cambió algo dentro): lo de esa pantalla se sube aunque sea igual. */
    private var seAbrio = false

    /** La app del banco, cuando ya se reconoció (se recuerda entre arranques). */
    private var paqueteBanco: String? = null

    /** Lo último que se subió de cada pantalla: su huella y cuándo. */
    private val subidas = HashMap<String, Pair<String, Long>>()

    /** Mientras no se sabe cuál es la app del banco: cuándo se miró por última vez un cambio dentro de una pantalla. */
    private var ultimaBusqueda = 0L

    override fun onServiceConnected() {
        super.onServiceConnected()
        if (!Gala.LECTOR_BANCO) return
        try {
            paqueteBanco = prefs().getString(CLAVE_PAQUETE, null)?.takeIf { it.isNotBlank() }
            paqueteBanco?.let { limitarA(it) }
            LecturaPaxNube.prepararLector(applicationContext, paqueteBanco)
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.conectar", err)
        }
    }

    override fun onAccessibilityEvent(e: AccessibilityEvent?) {
        if (!Gala.LECTOR_BANCO || e == null) return
        try {
            val pk = e.packageName?.toString() ?: return
            if (pk == packageName) return
            val conocido = paqueteBanco
            val esPantalla = e.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
            if (conocido != null && pk != conocido) return
            // Sin saber cuál es la app del banco: los cambios de pantalla y, a lo más cada
            // BUSCAR_MS, los cambios dentro de una (hay apps que pasan de pantalla sin avisar
            // que cambió la ventana).
            if (conocido == null && !esPantalla) {
                val ahora = SystemClock.elapsedRealtime()
                if (ahora - ultimaBusqueda < BUSCAR_MS) return
                ultimaBusqueda = ahora
            }
            if (esPantalla) seAbrio = true
            manos.removeCallbacks(leerLuego)
            manos.postDelayed(leerLuego, LecturaPax.ESPERA_LEER_MS)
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
        val raiz = try { rootInActiveWindow } catch (err: Throwable) { null } ?: return
        try {
            val pk = raiz.packageName?.toString()
            if (pk == null || pk == packageName) return
            if (paqueteBanco != null && pk != paqueteBanco) return
            val lectura = LecturaPax.leer(textos(raiz)) ?: return
            if (paqueteBanco == null) {
                paqueteBanco = pk
                prefs().edit().putString(CLAVE_PAQUETE, pk).apply()
                limitarA(pk)
            }
            val clave = LecturaPax.clave(lectura)
            val huella = LecturaPax.huella(lectura)
            val ahora = SystemClock.elapsedRealtime()
            val antes = subidas[clave]
            val repetida = antes != null && antes.first == huella && ahora - antes.second < LecturaPax.REPETIR_MS
            if (repetida && !seAbrio) return
            subidas[clave] = huella to ahora
            LecturaPaxNube.subir(lectura, pk)
        } catch (err: Throwable) {
            Traza.anota("LectorBanco.leer", err)
        } finally {
            seAbrio = false
            soltar(raiz)
        }
    }

    /** Los textos visibles de la pantalla, en orden, con su caja. Con topes: nunca recorre sin fin. */
    private fun textos(raiz: AccessibilityNodeInfo): List<LecturaPax.Texto> {
        val salida = ArrayList<LecturaPax.Texto>()
        val pila = ArrayDeque<AccessibilityNodeInfo>()
        val caja = Rect()
        // La raíz la suelta quien la pidió (leer); aquí solo las hijas.
        for (i in raiz.childCount - 1 downTo 0) raiz.getChild(i)?.let { pila.addLast(it) }
        var vistos = 0
        while (pila.isNotEmpty()) {
            val n = pila.removeLast()
            vistos++
            try {
                if (vistos <= LecturaPax.MAX_NODOS && salida.size < LecturaPax.MAX_TEXTOS && n.isVisibleToUser) {
                    val t = n.text?.toString()?.trim().orEmpty().ifEmpty { n.contentDescription?.toString()?.trim().orEmpty() }
                    if (t.isNotEmpty()) {
                        n.getBoundsInScreen(caja)
                        salida.add(LecturaPax.Texto(t, caja.left, caja.top, caja.right, caja.bottom))
                    }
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

    private fun prefs() = applicationContext.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE)

    private companion object {
        /** Aparte de PrefsNativas: es del lector y no viaja a JS. */
        const val ARCHIVO = "convau_lector_banco"
        const val CLAVE_PAQUETE = "paqueteBanco"

        /** Sin saber cuál es la app del banco, cada cuánto se mira un cambio dentro de una pantalla. */
        const val BUSCAR_MS = 1500L
    }
}
