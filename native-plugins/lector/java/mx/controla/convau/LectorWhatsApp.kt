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
 */
class LectorWhatsApp : AccessibilityService() {

    private val manos = Handler(Looper.getMainLooper())
    private val leerLuego = Runnable { leer() }

    /** Desde cuándo hay una lectura pendiente (0 = ninguna). */
    private var pendienteDesde = 0L

    override fun onAccessibilityEvent(e: AccessibilityEvent?) {
        if (!Gala.LECTOR_WHATSAPP || e == null) return
        try {
            val pk = e.packageName?.toString() ?: return
            if (pk !in PAQUETES) return
            if (LectorWhatsAppEstado.vigente(System.currentTimeMillis()) == null) return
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
        super.onDestroy()
    }

    private fun leer() {
        pendienteDesde = 0L
        if (!Gala.LECTOR_WHATSAPP) return
        val ahoraMs = System.currentTimeMillis()
        val esperado = LectorWhatsAppEstado.vigente(ahoraMs) ?: return
        val raiz = try { rootInActiveWindow } catch (err: Throwable) {
            Traza.anota("LectorWhatsApp.raiz", err)
            null
        } ?: return
        try {
            if (raiz.packageName?.toString() !in PAQUETES) return
            val caja = Rect()
            raiz.getBoundsInScreen(caja)
            val ancho = caja.width()
            val alto = caja.height()
            val nodos = nodosDe(raiz)
            val hoy = hoy()
            val lectura = ConversacionWhatsApp.leer(nodos, ancho, alto, hoy)
            // Una pantalla sin título (un menú, la lista de chats) no se guarda: se espera el chat.
            if (lectura.titulo.isBlank()) return
            val visto = LectorWhatsAppEstado.aGuardar(esperado, lectura, nodos, hoy, ahoraMs)
            LectorWhatsAppEstado.guardar(visto)
            // v524 · Paso 2: lo del chat de ese cliente se junta con lo guardado (ConversacionesNube).
            if (visto.coincide) ConversacionesNube.juntarYGuardar(esperado.clave, visto.lectura.mensajes, hoy)
        } catch (err: Throwable) {
            Traza.anota("LectorWhatsApp.leer", err)
        } finally {
            soltar(raiz)
        }
    }

    /** Los nodos de la pantalla con texto o descripción (o el estado de un mensaje), con su caja. */
    private fun nodosDe(raiz: AccessibilityNodeInfo): List<ConversacionWhatsApp.Nodo> {
        val salida = ArrayList<ConversacionWhatsApp.Nodo>()
        val caja = Rect()
        tomar(raiz, caja, salida)
        val pila = ArrayDeque<AccessibilityNodeInfo>()
        for (i in raiz.childCount - 1 downTo 0) raiz.getChild(i)?.let { pila.addLast(it) }
        var vistos = 0
        while (pila.isNotEmpty()) {
            val n = pila.removeLast()
            vistos++
            try {
                if (vistos <= MAX_NODOS && salida.size < MAX_TEXTOS) {
                    tomar(n, caja, salida)
                    for (i in n.childCount - 1 downTo 0) n.getChild(i)?.let { pila.addLast(it) }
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
        val PAQUETES = setOf("com.whatsapp", "com.whatsapp.w4b")
        const val ESPERA_MS = 500L
        const val MAX_ESPERA_MS = 2_000L
        const val MAX_NODOS = 1_500
        const val MAX_TEXTOS = 400
    }
}
