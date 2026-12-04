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
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * PegarPaxActivity — «Pegar en la PAX» en el menú del texto seleccionado (v533)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Android la ofrece al seleccionar texto en cualquier app (ACTION_PROCESS_TEXT)
 * y en «Compartir» (ACTION_SEND, texto). Deja el texto en Firebase
 * (LecturaPaxNube.pedirPegado), espera la respuesta del Bluebird y la dice en
 * un aviso pequeño abajo, que no tapa la app de donde vino (la ventana no es
 * modal: los toques de fuera pasan a esa app).
 *
 * v536 · A LA PRIMERA (Gala.PEGAR_RECONECTAR), como «Mandar a la PAX» en la v534
 * (FichaPaxGala): si Firebase está desconectado al tocar, se reconecta ya; si a
 * los PegarPax.CONFIRMAR_MS no confirmó el pedido y dice estar conectado, la
 * conexión se quedó colgada y se reconecta. A los PegarPax.ESPERA_MS sin
 * respuesta el aviso dice «Sigo esperando…» y el pedido se queda hasta
 * PegarPax.ESPERA_TOTAL_MS; al final dice si el texto no salió del celular o si
 * el Bluebird no lo tomó. Sin el interruptor, como en la v535: a los 8 s se rinde.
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
    /** v536 · Firebase ya confirmó el pedido: el texto salió del celular. */
    private var llego = false
    private lateinit var aviso: TextView
    private val sinRespuesta = Runnable { alNoContestar() }
    private val revisarLlegada = Runnable { alRevisarLlegada() }
    private val rendirse = Runnable { alRendirse() }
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
        val recienActivado = FirebaseNativeBridge.gestorActivo() != gestor
        if (recienActivado) FirebaseNativeBridge.activarGestor(applicationContext, gestor)
        if (!FirebaseNativeBridge.haySesionNativa()) {
            decir(PegarPax.SIN_SESION, true, 5000L)
            return
        }
        // v536 · Desconectado (el celular venía dormido): se reconecta ya y el pedido sale al conectar.
        // Con el gestor recién activado su primera conexión ya va empezando: no se le interrumpe.
        if (Gala.PEGAR_RECONECTAR && !recienActivado) {
            reconectarSi(PaxBluebird.reconectarAlEmpezar(conectado()), "pegar en la PAX")
        }
        llego = false
        val (id, motivo) = LecturaPaxNube.pedirPegado(texto) { error -> manos.post { alLlegar(error) } }
        if (id == null) {
            decir(PegarPax.noSePudo(motivo), true, 5000L)
            return
        }
        pedidoId = id
        decir(PegarPax.MANDANDO, false)
        FirebaseNativeBridge.alCambiarNodo(LecturaPax.NODO, QUIEN) { manos.post { revisarRespuesta() } }
        manos.postDelayed(sinRespuesta, PegarPax.ESPERA_MS)
        if (Gala.PEGAR_RECONECTAR) manos.postDelayed(revisarLlegada, PegarPax.CONFIRMAR_MS)
        revisarRespuesta()
    }

    /** v536 · Firebase confirmó el pedido (null) o lo rechazó: rechazado, no hay a quién esperar. */
    private fun alLlegar(error: String?) {
        if (!Gala.PEGAR_RECONECTAR || pedidoId == null || terminado) return
        if (error == null) {
            llego = true
            return
        }
        terminar()
        decir(PegarPax.noSePudo(error), true, 5000L)
    }

    /** v536 · A los CONFIRMAR_MS sin confirmación y «conectado»: la conexión se quedó colgada. */
    private fun alRevisarLlegada() {
        if (pedidoId == null || terminado) return
        reconectarSi(PaxBluebird.reconectarSinConfirmar(llego, conectado()), "pegar en la PAX sin confirmar")
    }

    private fun conectado(): Boolean = try { FirebaseNativeBridge.estaConectado() } catch (err: Throwable) {
        Traza.anota("PegarPaxActivity.conectado", err)
        false
    }

    private fun reconectarSi(si: Boolean, motivo: String) {
        if (!si) return
        FirebaseNativeBridge.reconectar(motivo)?.let { Traza.anota("PegarPaxActivity.reconectar", it) }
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

    /**
     * Pasaron ESPERA_MS sin respuesta del Bluebird. v536: se sigue esperando (el pedido se queda: un
     * Bluebird que acaba de despertar lo toma al reconectar), salvo que su latido diga que su versión
     * no sabe pegar; entonces, como antes, se dice por qué con su latido.
     */
    private fun alNoContestar() {
        if (pedidoId == null || terminado) return
        val lector = LecturaPaxNube.lector()
        when (PegarPax.alVencer(lector, Gala.PEGAR_RECONECTAR)) {
            PegarPax.AlVencer.SEGUIR -> {
                decir(PegarPax.sigoEsperando(llego, lector, TimeZone.getDefault()), false)
                manos.postDelayed(rendirse, PegarPax.ESPERA_TOTAL_MS - PegarPax.ESPERA_MS)
            }
            PegarPax.AlVencer.RENDIRSE -> {
                terminar()
                decir(PegarPax.noContesto(lector), true, 6000L)
            }
        }
    }

    /** v536 · Pasó ESPERA_TOTAL_MS sin respuesta: se dice dónde se quedó el texto. */
    private fun alRendirse() {
        if (pedidoId == null || terminado) return
        val salio = llego
        terminar()
        decir(PegarPax.noLoTomo(salio, LecturaPaxNube.lector(), TimeZone.getDefault()), true, 6000L)
    }

    private fun terminar() {
        terminado = true
        manos.removeCallbacks(sinRespuesta)
        manos.removeCallbacks(revisarLlegada)
        manos.removeCallbacks(rendirse)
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
