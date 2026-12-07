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
import android.widget.LinearLayout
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
 * (nucleo, JUnit). PLAN-GALA.md §51. v549 (Gala.RESUMEN_CON_PROMPT): en las
 * cuentas de Angel, arriba va su prompt para ChatGPT y luego «Ficha del
 * cliente:» con el resumen (ResumenCliente.aCopiar).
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
 *
 * v536 · LO GUARDADO SE VE, Y SE GUARDA SIN LA FICHA:
 *  · La escritura en el cliente y la oferta recordada pasan a GuardarLectura, que
 *    también guarda sin la ficha a la vista (Gala.GUARDAR_EN_FONDO): «Leer de la
 *    PAX» o «Mandar a la PAX» le dicen qué sesión escuchar (vigilar) y abrir la
 *    ficha de otro cliente lo detiene (otraFicha).
 *  · LA TARJETA «DEL BANCO» (Gala.TARJETA_DEL_BANCO, TarjetaBanco): fuera de la
 *    lectura, esta misma caja enseña lo guardado en el cliente (cifras en
 *    columnas, las demás cifras, la campaña con su fecha, de cuándo son los días,
 *    el último abono y el aviso de cifras viejas), y «Del banco» ya no sale más
 *    abajo (FichaConsultaVista.bancoArriba): una tarjeta en lugar de dos. Durante
 *    la lectura, la caja como estaba, con el último abono abajo si lo hay.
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
    /** v536 · Lo de la tarjeta «Del banco»: las cifras en columnas, el último abono y el aviso en ámbar. */
    private val fila: LinearLayout = v(R.id.fgBancoFila)
    private val abono: TextView = v(R.id.fgBancoAbono)
    private val aviso: TextView = v(R.id.fgBancoAviso)

    private val manos = Handler(Looper.getMainLooper())
    private val repintar = Runnable { pintarLectura() }

    private var clienteId = ""
    private var nombre = ""
    private var mostrar = false
    private var crudo = ""

    /** v506 · La última escritura en el cliente falló (el estado va en ámbar). */
    private var guardadoFallo = false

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
        resumen.contentDescription = ResumenCliente.leerBoton(conPrompt())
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
        // v536 · Abrir la ficha de otro cliente: lo que se escuchaba sin la ficha ya no se guarda.
        GuardarLectura.otraFicha(clienteId)
        pintarLectura()
    }

    /** v536 · Cambió el cliente en la cartera (lo que se acaba de guardar): la tarjeta lo enseña. */
    fun repintar() = pintarLectura()

    /** «Leer de la PAX» en este cliente; también lo llama «Mandar a la PAX». */
    fun empezar() {
        if (!Gala.LECTOR_BANCO || clienteId.isBlank()) return
        // v543 · Mientras el Bluebird revisa campañas, la sesión de este cliente se llevaría lo que lee del que está revisando.
        RevisionCampanasCelular.ocupada()?.let {
            avisar(it, true)
            pintarLectura()
            return
        }
        if (LecturaPaxNube.sinRegla()) {
            avisar(LecturaPax.SIN_REGLA, true)
            pintarLectura()
            return
        }
        val motivo = LecturaPaxNube.empezar(clienteId)
        if (motivo != null) avisar(LecturaPax.noEmpezo(motivo), true)
        // v536 · Lo que lea el Bluebird se guarda aunque esta ficha se cierre.
        else GuardarLectura.vigilar(ctx, clienteId, nombre)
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
            val j = if (leer) LecturaPaxNube.juntada(clienteId) else null
            val ahora = System.currentTimeMillis()
            val tz = TimeZone.getDefault()
            // v536 · El cliente como está guardado: fuera de la lectura, la tarjeta «Del banco».
            val c = if (Gala.TARJETA_DEL_BANCO && clienteId.isNotBlank()) crudoDelCliente() else null
            val tarjeta = if (j == null && c != null) TarjetaBanco.de(c, ahora, tz, Gala.ULTIMO_ABONO, Gala.CIFRAS_EN_RENGLON) else null
            zona.visibility = if (leer || conResumen || tarjeta != null) View.VISIBLE else View.GONE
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
            if (j == null) {
                crudo = ""
                if (tarjeta == null) caja.visibility = View.GONE else pintarGuardado(tarjeta)
                return
            }
            caja.visibility = View.VISIBLE
            rotulo.text = LecturaPax.rotulo(j, tz)
            fila.visibility = View.GONE
            aviso.visibility = View.GONE
            val renglones = LecturaPax.renglones(j)
            cifras.text = renglones.joinToString("\n")
            cifras.visibility = if (renglones.isEmpty()) View.GONE else View.VISIBLE
            pintarCampana(j)
            val sinRegla = LecturaPaxNube.sinRegla()
            // v506 · Lo leído, al cliente; el estado lo dice. v536: lo escribe GuardarLectura.
            val guardado = guardar(j)
            // v514 · El total de la campaña, a la caja de oferta de la hoja Mensaje.
            GuardarLectura.anotarCampana(ctx, clienteId, nombre, j)
            // v505 · Mientras no llega nada, el estado dice por qué (y en ámbar si hay algo que hacer).
            estado.text = LecturaPax.estado(j, sinRegla, tz, guardado)
            estado.visibility = View.VISIBLE
            val enAmbar = LecturaPax.estadoEsAviso(j, sinRegla) || (guardado != null && guardadoFallo)
            estado.setTextColor(ContextCompat.getColor(ctx, if (enAmbar) R.color.gala_ambar else R.color.gala_tenue))
            // v536 · El último abono (de los archivos del banco: el Bluebird no lo lee), si lo hay.
            val abonoTxt = if (c != null) TarjetaBanco.abonoEnLectura(c, ahora, tz, Gala.ULTIMO_ABONO) else null
            if (abonoTxt != null) {
                abono.text = abonoTxt
                abono.setTextColor(ContextCompat.getColor(ctx, R.color.gala_tinta))
                abono.visibility = View.VISIBLE
            } else {
                abono.visibility = View.GONE
            }
            crudo = j.crudo
            copiar.visibility = if (crudo.isBlank()) View.GONE else View.VISIBLE
            ajustarFondo()
        } catch (err: Throwable) {
            Traza.anota("FichaLecturaGala.pintar", err)
        }
    }

    /** v536 · El cliente como está ahora en la cartera nativa (null si no está). */
    private fun crudoDelCliente(): Map<String, Any?>? = try {
        FirebaseNativeBridge.clientesCrudosParaEspejo()?.firstOrNull { it.first == clienteId }?.second
    } catch (err: Throwable) {
        Traza.anota("FichaLecturaGala.crudo", err)
        null
    }

    /**
     * v536 · La tarjeta «Del banco» con lo guardado en el cliente (TarjetaBanco): el rótulo con su
     * fecha, las cifras en columnas como en «Del banco», las demás cifras, la campaña (su fecha en
     * tenue si no es la del rótulo), de cuándo son los días, el último abono y el aviso en ámbar.
     */
    private fun pintarGuardado(t: TarjetaBanco.Tarjeta) {
        caja.visibility = View.VISIBLE
        rotulo.text = t.rotulo
        pintarFila(t.cifras)
        cifras.text = t.renglones.joinToString("\n")
        cifras.visibility = if (t.renglones.isEmpty()) View.GONE else View.VISIBLE
        if (t.campana.isEmpty()) {
            campana.visibility = View.GONE
        } else {
            val texto = SpannableStringBuilder(t.campana.joinToString("\n\n") { it.joinToString("\n") })
            t.campanaFecha?.let { f ->
                texto.append("\n")
                val desde = texto.length
                texto.append(f)
                texto.setSpan(ForegroundColorSpan(ContextCompat.getColor(ctx, R.color.gala_tenue)), desde, texto.length, 0)
            }
            campana.text = texto
            campana.visibility = View.VISIBLE
        }
        val nota = t.nota
        if (nota != null) {
            estado.text = nota
            estado.setTextColor(ContextCompat.getColor(ctx, R.color.gala_tenue))
            estado.visibility = View.VISIBLE
        } else {
            estado.visibility = View.GONE
        }
        val abonoTxt = t.abono
        if (abonoTxt != null) {
            abono.text = abonoTxt
            abono.setTextColor(ContextCompat.getColor(ctx, if (abonoTxt == FichaConsulta.SIN_ABONO) R.color.gala_tenue else R.color.gala_tinta))
            abono.visibility = View.VISIBLE
        } else {
            abono.visibility = View.GONE
        }
        val avisoTxt = t.aviso
        if (avisoTxt != null) {
            aviso.text = avisoTxt
            aviso.visibility = View.VISIBLE
        } else {
            aviso.visibility = View.GONE
        }
        copiar.visibility = View.GONE
        ajustarFondo()
    }

    /** v536 · Las cifras en columnas, como en «Del banco»: el valor grande y su rótulo debajo. */
    private fun pintarFila(lista: List<Pair<String, String>>) {
        fila.removeAllViews()
        if (lista.isEmpty()) {
            fila.visibility = View.GONE
            return
        }
        for ((valor, nombreCifra) in lista) {
            fila.addView(LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                contentDescription = "$nombreCifra: $valor"
                addView(TextView(ctx).apply {
                    setTextAppearance(R.style.TextAppearance_Gala_CifraChica)
                    text = valor
                    maxLines = 1
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                })
                addView(TextView(ctx).apply {
                    setTextAppearance(R.style.TextAppearance_Gala_Nota)
                    text = nombreCifra
                    maxLines = 1
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                })
            }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        }
        fila.visibility = View.VISIBLE
    }

    /** v536 · Sin «Copiar lo leído» (48 dp, con su propio aire) al final, la caja necesita más fondo. */
    private fun ajustarFondo() {
        if (!Gala.TARJETA_DEL_BANCO) return
        val abajo = if (copiar.visibility == View.VISIBLE) dp(6f) else dp(16f)
        if (caja.paddingBottom != abajo) caja.setPadding(caja.paddingLeft, caja.paddingTop, caja.paddingRight, abajo)
    }

    /**
     * v506 · Escribe en el cliente lo leído en esta sesión (solo lo que cambió). Devuelve el texto
     * del estado: guardado, qué falta o por qué no se pudo; null con el interruptor apagado o si
     * todavía no llegó nada (el estado de la v505 lo dice). v536: lo escribe GuardarLectura, el
     * mismo que guarda sin la ficha a la vista.
     */
    private fun guardar(j: LecturaPax.Juntada): String? {
        val r = GuardarLectura.guardar(clienteId, nombre, j) { motivo -> manos.post { avisar(motivo, true) } }
        guardadoFallo = r.fallo
        return r.estado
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

    /** v549 · ¿El resumen lleva el prompt de Angel para ChatGPT? Solo en sus cuentas (ResumenCliente). */
    private fun conPrompt(): Boolean =
        Gala.RESUMEN_CON_PROMPT && ResumenCliente.conPrompt(FirebaseNativeBridge.gestorActivo())

    /** v504 · El resumen de este cliente, al portapapeles (v549: con el prompt, en las cuentas de Angel). */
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
            val conPrompt = conPrompt()
            val texto = ResumenCliente.aCopiar(
                ResumenCliente.texto(c, lectura, oferta, System.currentTimeMillis(), TimeZone.getDefault()),
                conPrompt,
            )
            val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
            if (cm == null) {
                avisar(ResumenCliente.noSalio("sin portapapeles"), true)
                return
            }
            cm.setPrimaryClip(ClipData.newPlainText(ResumenCliente.BOTON, texto))
            avisar(ResumenCliente.copiado(conPrompt), false)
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
