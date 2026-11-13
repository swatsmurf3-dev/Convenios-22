package mx.controla.convau

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Handler
import android.os.Looper
import android.text.SpannableStringBuilder
import android.text.style.ForegroundColorSpan
import android.view.HapticFeedbackConstants
import android.view.View
import android.widget.TextView
import androidx.core.content.ContextCompat
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * «LEER DE LA PAX» EN LA FICHA (v503, Gala.LECTOR_BANCO)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Debajo de la tarjeta del número: el botón «Leer de la PAX» y, cuando hay una
 * lectura de este cliente, lo que el lector del Bluebird (LectorBanco) leyó de
 * la app del banco, juntado entre pantallas: las cifras (tres por renglón), la
 * campaña si la hay, qué pantallas llegaron y «Copiar lo leído» (el texto tal
 * cual, para revisar en la prueba). PLAN-GALA.md §50.
 *
 * DE QUIÉN SON LAS CIFRAS: tocar «Leer de la PAX» (o «Mandar a la PAX», que lo
 * hace solo: FichaHojaGala) en la ficha de este cliente escribe la sesión
 * (LecturaPaxNube.empezar); lo que el Bluebird lea desde ese momento es de él.
 * Abrir otro cliente y tocar ahí cambia la sesión: aquí ya no sale nada.
 *
 * En la v503 solo se ve: no se guarda en el cliente (LecturaPax.PRUEBA).
 * Se repinta con cada cambio del nodo mientras la ficha se ve (alArrancar /
 * alParar). Qué se dice: LecturaPax (nucleo, JUnit).
 */
class FichaLecturaGala(
    private val raiz: View,
    private val avisar: (texto: String, error: Boolean) -> Unit,
) {
    private val ctx: Context = raiz.context
    private fun <T : View> v(id: Int): T = raiz.findViewById(id)
    private fun dp(x: Float) = Gala.dp(ctx, x)

    private val zona: View = v(R.id.fgLectura)
    private val boton: TextView = v(R.id.fgLeerPax)
    private val caja: View = v(R.id.fgLecturaCaja)
    private val rotulo: TextView = v(R.id.fgLecturaRotulo)
    private val cifras: TextView = v(R.id.fgLecturaCifras)
    private val campana: TextView = v(R.id.fgLecturaCampana)
    private val estado: TextView = v(R.id.fgLecturaEstado)
    private val copiar: TextView = v(R.id.fgLecturaCopiar)

    private val manos = Handler(Looper.getMainLooper())
    private val repintar = Runnable { pintarLectura() }

    private var clienteId = ""
    private var nombre = ""
    private var mostrar = false
    private var crudo = ""

    fun montar() {
        val radio = dp(24f).toFloat()
        val borde = GradientDrawable().apply {
            cornerRadius = radio
            setColor(ContextCompat.getColor(ctx, R.color.gala_oro_velo_suave))
            setStroke(dp(1f), ContextCompat.getColor(ctx, R.color.gala_oro_borde))
        }
        val mascara = GradientDrawable().apply {
            cornerRadius = radio
            setColor(ContextCompat.getColor(ctx, R.color.gala_tinta))
        }
        boton.background = RippleDrawable(ColorStateList.valueOf(ContextCompat.getColor(ctx, R.color.gala_toque_oro)), borde, mascara)
        boton.text = LecturaPax.BOTON
        boton.contentDescription = LecturaPax.LEER_BOTON
        boton.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            empezar()
        }
        caja.background = GradientDrawable().apply {
            cornerRadius = dp(18f).toFloat()
            setColor(ContextCompat.getColor(ctx, R.color.gala_vidrio))
            setStroke(dp(1f), ContextCompat.getColor(ctx, R.color.gala_borde))
        }
        copiar.text = LecturaPax.COPIAR
        copiar.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            copiarLoLeido()
        }
    }

    /** Al pintar la ficha. `mostrar`: el cliente tiene número (si no, el banco no lo tiene). */
    fun pintar(clienteId: String, nombre: String, mostrar: Boolean) {
        this.clienteId = clienteId
        this.nombre = nombre
        this.mostrar = mostrar
        pintarLectura()
    }

    /** «Leer de la PAX» en este cliente; también lo llama «Mandar a la PAX». */
    fun empezar() {
        if (!Gala.LECTOR_BANCO || clienteId.isBlank()) return
        if (LecturaPaxNube.sinRegla()) {
            avisar(LecturaPax.SIN_REGLA, true)
            pintarLectura()
            return
        }
        val motivo = LecturaPaxNube.empezar(clienteId)
        if (motivo != null) avisar(LecturaPax.noEmpezo(motivo), true)
        pintarLectura()
    }

    /** Con la ficha a la vista: se repinta con cada cambio de `lecturaPax`. */
    fun alArrancar() {
        if (!Gala.LECTOR_BANCO) return
        FirebaseNativeBridge.alCambiarNodo(LecturaPax.NODO, QUIEN) { manos.post(repintar) }
        pintarLectura()
    }

    /** La ficha dejó de verse: ya no se repinta (se cambia por uno vacío para no quedarse con la ficha). */
    fun alParar() {
        FirebaseNativeBridge.alCambiarNodo(LecturaPax.NODO, QUIEN) { }
        manos.removeCallbacksAndMessages(null)
    }

    private fun pintarLectura() {
        try {
            if (!Gala.LECTOR_BANCO || !mostrar || clienteId.isBlank()) {
                zona.visibility = View.GONE
                return
            }
            zona.visibility = View.VISIBLE
            val j = LecturaPaxNube.juntada(clienteId)
            if (j == null) {
                caja.visibility = View.GONE
                crudo = ""
                return
            }
            caja.visibility = View.VISIBLE
            rotulo.text = LecturaPax.rotulo(j, TimeZone.getDefault())
            val renglones = LecturaPax.renglones(j)
            cifras.text = renglones.joinToString("\n")
            cifras.visibility = if (renglones.isEmpty()) View.GONE else View.VISIBLE
            pintarCampana(j)
            val sinRegla = LecturaPaxNube.sinRegla()
            estado.text = LecturaPax.estado(j, sinRegla, LecturaPaxNube.lectorMs())
            estado.setTextColor(ContextCompat.getColor(ctx, if (sinRegla) R.color.gala_ambar else R.color.gala_tenue))
            crudo = j.crudo
            copiar.visibility = if (crudo.isBlank()) View.GONE else View.VISIBLE
        } catch (err: Throwable) {
            Traza.anota("FichaLecturaGala.pintar", err)
        }
    }

    /** Cada plan en su bloque; el «Ojo: …» (otro nombre) en ámbar. */
    private fun pintarCampana(j: LecturaPax.Juntada) {
        if (j.planes.isEmpty()) {
            campana.visibility = View.GONE
            return
        }
        val ambar = ContextCompat.getColor(ctx, R.color.gala_ambar)
        val texto = SpannableStringBuilder()
        j.planes.forEachIndexed { i, p ->
            if (i > 0) texto.append("\n\n")
            LecturaPax.campana(p, nombre).forEachIndexed { k, r ->
                if (k > 0) texto.append("\n")
                val desde = texto.length
                texto.append(r)
                if (r.startsWith("Ojo:")) texto.setSpan(ForegroundColorSpan(ambar), desde, texto.length, 0)
            }
        }
        campana.text = texto
        campana.visibility = View.VISIBLE
    }

    private fun copiarLoLeido() {
        if (crudo.isBlank()) return
        try {
            val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
            cm.setPrimaryClip(ClipData.newPlainText(LecturaPax.COPIAR, crudo))
            avisar(LecturaPax.COPIADO, false)
        } catch (err: Throwable) {
            Traza.anota("FichaLecturaGala.copiar", err)
            avisar(LecturaPax.noCopio(err.message ?: err.javaClass.simpleName), true)
        }
    }

    private companion object {
        /** Con qué nombre se engancha a los cambios del nodo (uno solo: la ficha que se ve). */
        const val QUIEN = "fichaLectura"
    }
}
