package mx.controla.convau

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.TextView

/**
 * ═══════════════════════════════════════════════════════════════════
 * PegarPaxActivity — «Pegar en la PAX» en el menú del texto seleccionado (v533)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Android la ofrece al seleccionar texto en cualquier app (ACTION_PROCESS_TEXT)
 * y en «Compartir» (ACTION_SEND, texto). Deja el texto en Firebase
 * (LecturaPaxNube.pedirPegado), espera la respuesta del Bluebird hasta
 * PegarPax.ESPERA_MS y la dice en un aviso pequeño abajo, que no tapa la app
 * de donde vino (la ventana no es modal: los toques de fuera pasan a esa app).
 * Se cierra sola. Nunca devuelve texto a la app de origen: el texto
 * seleccionado no cambia.
 *
 * La sesión es la del gestor que entró en Conv·AU (PrefsNativas «gestorActivo»
 * y la sesión nativa de Firebase, que Auth guarda en el teléfono), igual que
 * el lector del Bluebird: no hace falta abrir la app. Qué se dice lo decide
 * PegarPax (nucleo, JUnit). La declara build-apk.yml («Declarar
 * PegarPaxActivity en el manifest»).
 */
class PegarPaxActivity : Activity() {

    private val manos = Handler(Looper.getMainLooper())
    private var pedidoId: String? = null
    private var terminado = false
    private lateinit var aviso: TextView
    private val sinRespuesta = Runnable { alNoContestar() }
    private val cerrar = Runnable { if (!isFinishing) finish() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        try {
            armarVentana()
            empezar(textoDe(intent))
        } catch (err: Throwable) {
            Traza.anota("PegarPaxActivity.onCreate", err)
            if (::aviso.isInitialized) decir(PegarPax.noSePudo(err.javaClass.simpleName + ": " + (err.message ?: "")), true, 4000L)
            else finish()
        }
    }

    override fun onDestroy() {
        manos.removeCallbacksAndMessages(null)
        if (pedidoId != null && !terminado) soltarEscucha()
        super.onDestroy()
    }

    // ── La ventana: un aviso abajo, sin tapar la app de origen ───────

    private fun dp(v: Int): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun armarVentana() {
        window.addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL)
        window.setGravity(Gravity.BOTTOM)
        window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        aviso = TextView(this).apply {
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            minHeight = dp(48)
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(18), dp(12), dp(18), dp(12))
            background = GradientDrawable().apply {
                cornerRadius = dp(16).toFloat()
                setColor(Color.parseColor("#EE1F2230"))
            }
            text = PegarPax.MANDANDO
            contentDescription = PegarPax.NOMBRE
            // Tocar el aviso lo cierra (lo pedido sigue su camino).
            setOnClickListener { finish() }
        }
        val marco = FrameLayout(this).apply {
            setPadding(dp(16), dp(8), dp(16), dp(24))
            addView(aviso, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        }
        setContentView(marco)
    }

    /** Lo que dice el aviso; con error, en el rojo de «VENCIDO» (el color nunca va solo: el texto lo dice). */
    private fun decir(texto: String, error: Boolean, cerrarEnMs: Long? = null) {
        aviso.text = texto.ifBlank { PegarPax.noSePudo(null) }
        (aviso.background as? GradientDrawable)?.setColor(Color.parseColor(if (error) "#EEB3261E" else "#EE1F2230"))
        aviso.announceForAccessibility(aviso.text)
        if (cerrarEnMs != null) {
            manos.removeCallbacks(cerrar)
            manos.postDelayed(cerrar, cerrarEnMs)
        }
    }

    // ── El pedido ────────────────────────────────────────────────────

    /** El texto que mandó Android: el seleccionado (PROCESS_TEXT) o el compartido (SEND). */
    private fun textoDe(i: Intent?): CharSequence? = when (i?.action) {
        Intent.ACTION_PROCESS_TEXT -> i.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)
        Intent.ACTION_SEND -> i.getCharSequenceExtra(Intent.EXTRA_TEXT)
        else -> null
    }

    private fun empezar(crudo: CharSequence?) {
        if (!Gala.PEGAR_EN_PAX) {
            decir(PegarPax.APAGADO, true, 4000L)
            return
        }
        val limpio = PegarPax.limpiar(crudo)
        val texto = limpio.texto
        if (texto == null) {
            decir(limpio.error ?: PegarPax.VACIO, true, 4000L)
            return
        }
        // La sesión del gestor que entró en Conv·AU (como LecturaPaxNube.prepararLector en el Bluebird).
        PrefsNativas.iniciar(applicationContext)
        val gestor = PrefsNativas.texto("gestorActivo")
        if (gestor.isBlank()) {
            decir(PegarPax.SIN_GESTOR, true, 5000L)
            return
        }
        if (FirebaseNativeBridge.gestorActivo() != gestor) FirebaseNativeBridge.activarGestor(applicationContext, gestor)
        if (!FirebaseNativeBridge.haySesionNativa()) {
            decir(PegarPax.SIN_SESION, true, 5000L)
            return
        }
        val (id, motivo) = LecturaPaxNube.pedirPegado(texto)
        if (id == null) {
            decir(PegarPax.noSePudo(motivo), true, 5000L)
            return
        }
        pedidoId = id
        decir(PegarPax.MANDANDO, false)
        FirebaseNativeBridge.alCambiarNodo(LecturaPax.NODO, QUIEN) { manos.post { revisarRespuesta() } }
        manos.postDelayed(sinRespuesta, PegarPax.ESPERA_MS)
        revisarRespuesta()
    }

    /** Cambió `lecturaPax`: ¿ya contestó el Bluebird este pedido? */
    private fun revisarRespuesta() {
        val id = pedidoId ?: return
        if (terminado) return
        val r = LecturaPaxNube.respuestaPegado(id) ?: return
        terminar()
        if (r.ok) aviso.performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK)
        decir(r.motivo, !r.ok, if (r.ok) 2500L else 5000L)
    }

    /** El Bluebird no contestó a tiempo: con su latido se dice por qué, si se sabe (otra versión, sin lector). */
    private fun alNoContestar() {
        if (pedidoId == null || terminado) return
        terminar()
        decir(PegarPax.noContesto(LecturaPaxNube.lector()), true, 6000L)
    }

    private fun terminar() {
        terminado = true
        manos.removeCallbacks(sinRespuesta)
        soltarEscucha()
        LecturaPaxNube.quitarPegado()
    }

    /** No hay cómo quitar una escucha: se cambia por una que no hace nada (como LectorBanco). */
    private fun soltarEscucha() {
        try { FirebaseNativeBridge.alCambiarNodo(LecturaPax.NODO, QUIEN) { } } catch (err: Throwable) {
            Traza.anota("PegarPaxActivity.soltarEscucha", err)
        }
    }

    companion object {
        private const val QUIEN = "pegarPax"
    }
}
