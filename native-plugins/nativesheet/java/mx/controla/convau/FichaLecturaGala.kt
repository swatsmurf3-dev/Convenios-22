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
 *
 * v504 · «GENERAR RESUMEN» (Gala.RESUMEN_FICHA), a su lado: copia al
 * portapapeles el nombre, el número de cliente, los días de atraso, el
 * sugerido, el requerido y la campaña si la hay. Lo de este cliente que acaba
 * de leer el Bluebird manda; si no, lo del cliente. El texto: ResumenCliente
 * (nucleo, JUnit). PLAN-GALA.md §51.
 *
 * v506 · LO LEÍDO SE GUARDA EN EL CLIENTE (Gala.GUARDAR_LECTURA): con el
 * requerido y el sugerido de esta sesión, cada vez que se pinta la caja se
 * escribe en `clientes/<k>` lo que cambió (LecturaPax.aGuardar: el requerido, el
 * sugerido, `pagoFecha` = hoy y los días de atraso según el Atraso leído). El
 * estado dice «Guardado en el cliente.», qué falta o por qué no se pudo. Lo
 * escribe el celular, nunca el Bluebird. PLAN-GALA.md §53.
 *
 * v507 · Con atraso, los días se calculan (Gala.DIAS_CALCULADOS) y, con
 * requerido y atraso en $0, queda «Sin deuda» (Gala.SIN_DEUDA_SOLO); el estado
 * lo dice (LecturaPax.textoGuardado). PLAN-GALA.md §54.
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
    private val resumen: TextView = v(R.id.fgResumen)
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

    /** v506 · La última escritura en el cliente falló (el estado va en ámbar). */
    private var guardadoFallo = false
    /** v514 · La última campaña que se anotó en la oferta recordada («cliente:monto»). */
    private var campanaAnotada = ""

    /** El fondo de los dos botones: borde de oro con su toque. */
    private fun fondoBoton(): RippleDrawable {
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
        return RippleDrawable(ColorStateList.valueOf(ContextCompat.getColor(ctx, R.color.gala_toque_oro)), borde, mascara)
    }

    fun montar() {
        resumen.background = fondoBoton()
        resumen.text = ResumenCliente.BOTON
        resumen.contentDescription = ResumenCliente.LEER_BOTON
        resumen.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            generarResumen()
        }
        boton.background = fondoBoton()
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
            val leer = Gala.LECTOR_BANCO && mostrar && clienteId.isNotBlank()
            val conResumen = Gala.RESUMEN_FICHA && clienteId.isNotBlank()
            zona.visibility = if (leer || conResumen) View.VISIBLE else View.GONE
            boton.visibility = if (leer) View.VISIBLE else View.GONE
            resumen.visibility = if (conResumen) View.VISIBLE else View.GONE
            // Solo, el resumen va a lo ancho; junto a «Leer de la PAX», con su espacio.
            (resumen.layoutParams as? android.view.ViewGroup.MarginLayoutParams)?.let {
                val m = if (leer) dp(10f) else 0
                if (it.marginStart != m) {
                    it.marginStart = m
                    resumen.layoutParams = it
                }
            }
            if (!leer) {
                caja.visibility = View.GONE
                crudo = ""
                return
            }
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
            // v506 · Lo leído, al cliente; el estado lo dice.
            val guardado = guardar(j)
            // v514 · El total de la campaña, a la caja de oferta de la hoja Mensaje.
            anotarCampana(j)
            // v505 · Mientras no llega nada, el estado dice por qué (y en ámbar si hay algo que hacer).
            estado.text = LecturaPax.estado(j, sinRegla, TimeZone.getDefault(), guardado)
            val enAmbar = LecturaPax.estadoEsAviso(j, sinRegla) || (guardado != null && guardadoFallo)
            estado.setTextColor(ContextCompat.getColor(ctx, if (enAmbar) R.color.gala_ambar else R.color.gala_tenue))
            crudo = j.crudo
            copiar.visibility = if (crudo.isBlank()) View.GONE else View.VISIBLE
        } catch (err: Throwable) {
            Traza.anota("FichaLecturaGala.pintar", err)
        }
    }

    /**
     * v506 · Escribe en el cliente lo leído en esta sesión (solo lo que cambió). Devuelve el texto
     * del estado: guardado, qué falta o por qué no se pudo; null con el interruptor apagado o si
     * todavía no llegó nada (el estado de la v505 lo dice).
     */
    private fun guardar(j: LecturaPax.Juntada): String? {
        guardadoFallo = false
        if (!Gala.GUARDAR_LECTURA || j.pantallas.isEmpty()) return null
        LecturaPax.faltaParaGuardar(j)?.let { return it }
        return try {
            val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo()
            val c = crudos?.firstOrNull { it.first == clienteId }?.second
            if (c == null) {
                guardadoFallo = true
                return LecturaPax.noGuardo(if (crudos == null) "sin cartera nativa" else "el cliente no está en la cartera nativa")
            }
            val ahora = System.currentTimeMillis()
            val zonaHoy = TimeZone.getDefault()
            // v507 · Con los días calculados y «Sin deuda» solo (sus interruptores).
            val cambios = LecturaPax.aGuardar(c, j, ahora, zonaHoy, Gala.DIAS_CALCULADOS, Gala.SIN_DEUDA_SOLO)
                ?: return LecturaPax.textoGuardado(c, null, j, ahora, zonaHoy)
            val id = clienteId
            val e = FirebaseNativeBridge.escribir("update", "clientes/$id", cambios) { error ->
                if (error != null) {
                    Traza.anota("FichaLecturaGala.guardar", error)
                    manos.post { avisar(LecturaPax.noGuardo(error), true) }
                }
            }
            if (e.motivo != null) {
                guardadoFallo = true
                LecturaPax.noGuardo(e.motivo)
            } else {
                LecturaPax.textoGuardado(c, cambios, j, ahora, zonaHoy)
            }
        } catch (err: Throwable) {
            Traza.anota("FichaLecturaGala.guardar", err)
            guardadoFallo = true
            LecturaPax.noGuardo(err.javaClass.simpleName + ": " + (err.message ?: ""))
        }
    }

    /**
     * v514 · La campaña de un solo pago que leyó el Bluebird, a la oferta recordada de este cliente
     * (la que llena la caja de la hoja Mensaje). Solo cuando cambia lo leído: si después el gestor
     * escribe otra en la hoja, un repintado no se la pisa.
     */
    private fun anotarCampana(j: LecturaPax.Juntada) {
        if (!Gala.OFERTA_DE_LECTURA || clienteId.isBlank()) return
        try {
            val monto = LecturaPax.ofertaDeLaCampana(j, nombre) ?: return
            val clave = clienteId + ":" + monto
            if (clave == campanaAnotada) return
            campanaAnotada = clave
            GalaEstado.anotarOferta(ctx, clienteId, monto)
        } catch (err: Throwable) {
            Traza.anota("FichaLecturaGala.anotarCampana", err)
        }
    }

    /** Cada plan en su bloque; el «Ojo: …» (otro nombre) en ámbar. v506: sin planes, lo dice. */
    private fun pintarCampana(j: LecturaPax.Juntada) {
        if (j.planes.isEmpty()) {
            if (LecturaPax.Pantalla.SIN_PLANES in j.pantallas) {
                campana.text = LecturaPax.SIN_CAMPANA
                campana.visibility = View.VISIBLE
            } else {
                campana.visibility = View.GONE
            }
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

    /** v504 · El resumen de este cliente, al portapapeles. */
    private fun generarResumen() {
        if (!Gala.RESUMEN_FICHA || clienteId.isBlank()) return
        try {
            val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo()
            val c = crudos?.firstOrNull { it.first == clienteId }?.second
            if (c == null) {
                avisar(ResumenCliente.noSalio(if (crudos == null) "sin cartera nativa" else "el cliente no está en la cartera nativa"), true)
                return
            }
            val lectura = if (Gala.LECTOR_BANCO) LecturaPaxNube.juntada(clienteId) else null
            val oferta = GalaEstado.ofertaRecordada(ctx, clienteId)
            val texto = ResumenCliente.texto(c, lectura, oferta, System.currentTimeMillis(), TimeZone.getDefault())
            val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
            if (cm == null) {
                avisar(ResumenCliente.noSalio("sin portapapeles"), true)
                return
            }
            cm.setPrimaryClip(ClipData.newPlainText(ResumenCliente.BOTON, texto))
            avisar(ResumenCliente.COPIADO, false)
        } catch (err: Throwable) {
            Traza.anota("FichaLecturaGala.resumen", err)
            avisar(ResumenCliente.noSalio(err.message ?: err.javaClass.simpleName), true)
        }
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
