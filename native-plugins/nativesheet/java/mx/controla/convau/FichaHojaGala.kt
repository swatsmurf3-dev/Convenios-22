package mx.controla.convau

import android.animation.ValueAnimator
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Outline
import android.graphics.Paint
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.InsetDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.SpannableString
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.util.TypedValue
import android.view.HapticFeedbackConstants
import android.view.LayoutInflater
import android.view.View
import android.view.ViewOutlineProvider
import android.view.animation.LinearInterpolator
import android.view.animation.PathInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.core.graphics.drawable.RoundedBitmapDrawableFactory
import androidx.core.widget.NestedScrollView
import org.json.JSONArray
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * LA FICHA DEL CLIENTE EN GALA (v435) — lo que pinta ClienteSheet con
 * Gala.FICHA
 * ═══════════════════════════════════════════════════════════════════
 *
 * El tablero «App-Ficha» del lienzo, en la MISMA hoja: ClienteSheet sigue
 * siendo la ficha (abrir con mostrarUnaSola, completar en sitio, cerrar,
 * viva(), zombi al recrearse) y le pasa aquí el Bundle de siempre. Con el
 * interruptor apagado esta clase ni se crea. PLAN-GALA.md §7.
 *
 * QUIÉN DECIDE QUÉ:
 *   · Los datos del cliente (estado, cuota, saldo, próximo pago…):
 *     FichaContrato o `datosFicha` de JS, como siempre.
 *   · Qué renglones y chips salen y cómo se leen: FichaGala (puro, JUnit).
 *   · Qué hace cada botón: la acción de siempre por onAccion (AccionesFicha
 *     en Kotlin o JS); el cobro y eliminar, con los diálogos de la hoja.
 *   · Aquí: dibujo, movimiento y a quién se le avisa.
 *
 * COMPLETAR EN SITIO (v417): pintar() se vuelve a llamar con lo que llega
 * después (fotos, pendientes); no se re-anima nada, se queda el scroll y,
 * si el gestor ya abrió «Ver los N pagos», siguen abiertos.
 */
class FichaHojaGala(private val hoja: ClienteSheet, private val raiz: View) {

    private val ctx: Context = raiz.context
    private val inflador = LayoutInflater.from(ctx)
    private fun <T : View> v(id: Int): T = raiz.findViewById(id)

    // ── VISTAS ───────────────────────────────────────────────────────
    private val scroll: NestedScrollView = v(R.id.fgScroll)
    private val cerrar: View = v(R.id.fgCerrar)
    private val editar: TextView = v(R.id.fgEditar)
    private val medallon: View = v(R.id.fgMedallon)
    private val anillo: View = v(R.id.fgAnillo)
    private val iniciales: TextView = v(R.id.fgIniciales)
    private val fotoPersona: ImageView = v(R.id.fgFotoPersona)
    private val nombre: TextView = v(R.id.fgNombre)
    private val chips: GalaFlujo = v(R.id.fgChips)
    private val tarjeta: FrameLayout = v(R.id.fgTarjeta)
    private val guilloche: View = v(R.id.fgGuilloche)
    private val brillo: View = v(R.id.fgBrillo)
    private val copiar: View = v(R.id.fgCopiar)
    private val numero: TextView = v(R.id.fgNumero)
    private val acciones: View = v(R.id.fgAcciones)
    private val llamar: View = v(R.id.fgLlamar)
    private val llamarIcono: ImageView = v(R.id.fgLlamarIcono)
    private val llamarTexto: TextView = v(R.id.fgLlamarTexto)
    private val escribir: View = v(R.id.fgEscribir)
    private val escribirIcono: ImageView = v(R.id.fgEscribirIcono)
    private val escribirTexto: TextView = v(R.id.fgEscribirTexto)
    private val llegar: View = v(R.id.fgLlegar)
    private val llegarIcono: ImageView = v(R.id.fgLlegarIcono)
    private val llegarTexto: TextView = v(R.id.fgLlegarTexto)
    private val cobrar: TextView = v(R.id.fgCobrar)
    private val datos: LinearLayout = v(R.id.fgDatos)
    private val convenioBloque: View = v(R.id.fgConvenioBloque)
    private val plazoTexto: TextView = v(R.id.fgPlazoTexto)
    private val plazoBarra: View = v(R.id.fgPlazoBarra)
    private val plazoPista: View = v(R.id.fgPlazoPista)
    private val plazoAvance: View = v(R.id.fgPlazoAvance)
    private val cifras: LinearLayout = v(R.id.fgCifras)
    private val pagosBloque: View = v(R.id.fgPagosBloque)
    private val abonado: TextView = v(R.id.fgAbonado)
    private val pagos: LinearLayout = v(R.id.fgPagos)
    private val semanaTarjeta: View = v(R.id.fgSemanaTarjeta)
    private val semana: LinearLayout = v(R.id.fgSemana)
    private val semanaTexto: TextView = v(R.id.fgSemanaTexto)
    private val notaTarjeta: View = v(R.id.fgNotaTarjeta)
    private val nota: TextView = v(R.id.fgNota)
    private val pendientesBloque: View = v(R.id.fgPendientesBloque)
    private val pendientesCuenta: TextView = v(R.id.fgPendientesCuenta)
    private val pendientes: LinearLayout = v(R.id.fgPendientes)
    private val fotoA: FrameLayout = v(R.id.fgFotoA)
    private val fotoAImagen: ImageView = v(R.id.fgFotoAImagen)
    private val fotoAVacia: View = v(R.id.fgFotoAVacia)
    private val fotoB: FrameLayout = v(R.id.fgFotoB)
    private val fotoBImagen: ImageView = v(R.id.fgFotoBImagen)
    private val fotoBVacia: View = v(R.id.fgFotoBVacia)
    private val btnPendientes: View = v(R.id.fgBtnPendientes)
    private val btnPendientesTexto: TextView = v(R.id.fgBtnPendientesTexto)
    private val btnPendientesCuenta: TextView = v(R.id.fgBtnPendientesCuenta)
    private val btnCompartir: TextView = v(R.id.fgBtnCompartir)
    private val btnNoContactar: TextView = v(R.id.fgBtnNoContactar)
    private val agregarConvenio: TextView = v(R.id.fgAgregarConvenio)
    private val eliminar: View = v(R.id.fgEliminar)
    private val aviso: View = v(R.id.fgAviso)

    // ── COLORES ──────────────────────────────────────────────────────
    private fun color(id: Int) = ContextCompat.getColor(ctx, id)
    private val cTinta = color(R.color.gala_tinta)
    private val cTenue = color(R.color.gala_tenue)
    private val cApagado = color(R.color.gala_apagado)
    private val cOro = color(R.color.gala_oro)
    private val cOroClaro = color(R.color.gala_oro_claro)
    private val cSobreOro = color(R.color.gala_sobre_oro)
    private val cRosa = color(R.color.gala_rosa)
    private val cSalvia = color(R.color.gala_salvia)
    private val cAmbar = color(R.color.gala_ambar)
    private val cAcero = color(R.color.gala_acero)

    // ── ESTADO ───────────────────────────────────────────────────────
    private var clienteId = ""
    private var historial: List<*> = emptyList<Any>()
    private var historialCompleto = false
    private var animGiro: ValueAnimator? = null
    private var animBrillo: ValueAnimator? = null
    private val quitarAviso = Runnable { ocultarAviso() }
    /** v456 · Las secciones de la ficha para consultar (Gala.FICHA_CONSULTA); null = la ficha de la v455. */
    private var consulta: FichaConsultaVista? = null

    /**
     * v506 · Para repintar «Del banco» cuando cambia este cliente en Firebase (lo que guarda el
     * Bluebird, Gala.GUARDAR_LECTURA): el teléfono con el que se pintó y el cliente tal como se pintó
     * (solo se repinta si cambió el suyo, no por cualquier cliente de la cartera).
     */
    private var telefonoActual = ""
    private var crudoPintado: Map<String, Any?>? = null
    private val manosCartera = Handler(Looper.getMainLooper())

    /** v489 · «Mandar a la PAX» (Gala.MANDAR_PAX): el botón de la tarjeta y su panel. */
    private var pax: FichaPaxGala? = null

    /**
     * v503 · «Leer de la PAX» (Gala.LECTOR_BANCO): lo que el Bluebird lee de la app del banco, debajo de la tarjeta.
     * v504 · Y a su lado «Generar resumen» (Gala.RESUMEN_FICHA).
     */
    private var lectura: FichaLecturaGala? = null
    /** v523 · Lo que leyó en WhatsApp (Gala.LECTOR_WHATSAPP). */
    private var whatsapp: FichaWhatsAppGala? = null

    /** v558 · «Ocultar datos sensibles» (Gala.PRIVACIDAD), como estaba al abrir la ficha. */
    private val privado = GalaEstado.privado(ctx)

    private fun dp(v: Float) = Gala.dp(ctx, v)

    // ═════════════════════════════════════════════════════════════════
    // MONTAJE (una vez)
    // ═════════════════════════════════════════════════════════════════

    fun montar() {
        // La hoja Gala: el fondo con su luz y su grano, esquinas de arriba
        // redondeadas (el contorno baja más allá del borde de abajo, así
        // solo se redondean las de arriba; un rectángulo redondeado
        // siempre es convexo).
        raiz.background = GalaFondo(ctx)
        try {
            val r = Gala.dpF(ctx, 28f)
            raiz.outlineProvider = object : ViewOutlineProvider() {
                override fun getOutline(vista: View, o: Outline) {
                    o.setRoundRect(0, 0, vista.width, vista.height + r.toInt(), r)
                }
            }
            raiz.clipToOutline = true
        } catch (err: Throwable) {
            Traza.anota("FichaHojaGala.contorno", err)
        }

        cerrar.background = GalaPiezas.vidrio(ctx, 24f, Gala.tono(ctx, 0x0DFFFFFF), Gala.tono(ctx, 0x1AFFFFFF))
        cerrar.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            hoja.cerrarGala()
        }
        editar.background = GalaPiezas.vidrio(ctx, 24f, Gala.tono(ctx, 0x0DFFFFFF), Gala.tono(ctx, 0x1AFFFFFF))
        editar.setCompoundDrawablesRelative(icono(R.drawable.gala_ic_completar, cOro, 16f), null, null, null)
        editar.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            hoja.accionGala("editar", clienteId, cerrar = true)
        }

        // El medallón: el anillo de oro (gira con la hoja abierta) y el fondo.
        anillo.background = AnilloMedallonGala(ctx)
        iniciales.background = FondoMedallonGala(ctx)
        medallon.outlineProvider = ViewOutlineProvider.BACKGROUND
        medallon.background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Gala.tono(ctx, 0xFF0E0D0B)) }
        medallon.elevation = Gala.dpF(ctx, 14f)
        sombraDeOro(medallon)

        chips.centrado = true

        // La tarjeta del número: oro oscuro, guilloché, brillo y el botón de copiar.
        tarjeta.background = GradientDrawable(
            GradientDrawable.Orientation.TL_BR,
            intArrayOf(Gala.tono(ctx, 0xFF2E281D), Gala.tono(ctx, 0xFF171510), Gala.tono(ctx, 0xFF0E0D0A))
        ).apply {
            cornerRadius = Gala.dpF(ctx, 26f)
            setStroke(dp(1f), Gala.tono(ctx, 0x52D9C08A))
        }
        tarjeta.clipToOutline = true
        tarjeta.elevation = Gala.dpF(ctx, 10f)
        guilloche.background = GuillocheGala(ctx)
        brillo.background = GradientDrawable(
            GradientDrawable.Orientation.LEFT_RIGHT, intArrayOf(Gala.tono(ctx, 0x00FFFFFF), Gala.tono(ctx, 0x21FFF4D6), Gala.tono(ctx, 0x00FFFFFF))
        )
        brillo.rotation = 20f
        brillo.scaleY = 1.4f
        copiar.background = InsetDrawable(GalaPiezas.oro(ctx, 22f), dp(2f))
        copiar.elevation = Gala.dpF(ctx, 6f)
        sombraDeOro(copiar)
        copiar.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            copiarNumero()
        }

        cobrar.background = GalaPiezas.vidrio(ctx, 18f, Gala.tono(ctx, 0x14D9C08A), Gala.tono(ctx, 0x8CD9C08A))
        semanaTarjeta.background = GalaPiezas.vidrio(ctx, 26f, Gala.tono(ctx, 0x0AFFFFFF), Gala.tono(ctx, 0x14FFFFFF), conToque = false)
        notaTarjeta.background = GradientDrawable(
            GradientDrawable.Orientation.TL_BR, intArrayOf(Gala.tono(ctx, 0x1AD9C08A), Gala.tono(ctx, 0x05D9C08A))
        ).apply {
            cornerRadius = Gala.dpF(ctx, 26f)
            setStroke(dp(1f), Gala.tono(ctx, 0x33D9C08A))
        }
        plazoPista.background = GradientDrawable().apply { cornerRadius = Gala.dpF(ctx, 2f); setColor(Gala.tono(ctx, 0x14FFFFFF)) }
        plazoAvance.background = GradientDrawable(
            GradientDrawable.Orientation.LEFT_RIGHT,
            intArrayOf(color(R.color.gala_oro_boton_abajo), color(R.color.gala_oro_boton_arriba))
        ).apply { cornerRadius = Gala.dpF(ctx, 2f) }
        plazoAvance.pivotX = 0f

        for ((frame, aro) in listOf(fotoA to v<View>(R.id.fgFotoAAro), fotoB to v<View>(R.id.fgFotoBAro))) {
            frame.background = GalaPiezas.vidrio(ctx, 24f, Gala.tono(ctx, 0x08D9C08A), Gala.tono(ctx, 0x66D9C08A), punteado = true)
            frame.clipToOutline = true
            aro.background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setStroke(dp(1f), Gala.tono(ctx, 0x73D9C08A))
            }
        }

        for (b in listOf(btnPendientes, btnCompartir, btnNoContactar)) {
            b.background = GalaPiezas.vidrio(ctx, 18f, Gala.tono(ctx, 0x0AFFFFFF), Gala.tono(ctx, 0x17FFFFFF))
        }
        btnPendientesTexto.setCompoundDrawablesRelative(icono(R.drawable.gala_ic_pendiente, cTinta, 17f), null, null, null)
        btnCompartir.setCompoundDrawablesRelative(icono(R.drawable.gala_ic_compartir, cTinta, 17f), null, null, null)
        btnNoContactar.setCompoundDrawablesRelative(icono(R.drawable.gala_ic_no_contactar, cRosa, 17f), null, null, null)
        btnPendientesCuenta.background = GalaPiezas.oro(ctx, 10f)
        btnPendientes.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            hoja.accionGala("compromiso", clienteId, cerrar = true)
        }
        btnCompartir.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            hoja.accionGala("compartir", clienteId, cerrar = true)
        }
        agregarConvenio.background = GalaPiezas.vidrio(ctx, 18f, Gala.tono(ctx, 0x00000000), Gala.tono(ctx, 0x29FFFFFF), punteado = true)
        agregarConvenio.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            hoja.accionGala("editar", clienteId, cerrar = true)
        }
        eliminar.background = RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x1FF0B8B8)), null, ColorDrawable(Color.WHITE))

        aviso.background = GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, 24f)
            setColor(Gala.tono(ctx, 0xF71C1A16))
            setStroke(dp(1f), Gala.tono(ctx, 0x66D9C08A))
        }
        aviso.elevation = Gala.dpF(ctx, 16f)
        v<View>(R.id.fgAvisoMarca).background = GalaPiezas.oro(ctx, 13f)

        // v558 · Con «Ocultar datos sensibles», ni lo del banco, ni la PAX, ni lo que se leyó en WhatsApp.
        if (privado) return
        if (Gala.FICHA_CONSULTA) montarConsulta()
        if (Gala.MANDAR_PAX) montarPax()
        if (Gala.LECTOR_BANCO || Gala.RESUMEN_FICHA) montarLectura()
        // v536 · La tarjeta «Del banco» va arriba, en la caja de la lectura: abajo ya no sale.
        consulta?.bancoArriba = Gala.TARJETA_DEL_BANCO && lectura != null
        if (Gala.LECTOR_WHATSAPP) montarWhatsApp()
    }

    /** v523 · «Lo que leyó en WhatsApp (prueba)» (FichaWhatsAppGala). */
    private fun montarWhatsApp() {
        try {
            whatsapp = FichaWhatsAppGala(raiz) { texto, error -> mostrarAviso(texto, error) }.also { it.montar() }
        } catch (err: Throwable) {
            Traza.anota("FichaHojaGala.whatsapp", err)
            whatsapp = null
        }
    }

    /** v489 · El botón «Mandar a la PAX» y el panel de la primera vez (FichaPaxGala). */
    private fun montarPax() {
        try {
            pax = FichaPaxGala(hoja, raiz, { texto, error -> mostrarAviso(texto, error) }, { lectura?.empezar() }).also { it.montar() }
        } catch (err: Throwable) {
            Traza.anota("FichaHojaGala.pax", err)
            pax = null
        }
    }

    /** v503 · «Leer de la PAX» y lo que el Bluebird leyó (FichaLecturaGala). */
    private fun montarLectura() {
        try {
            lectura = FichaLecturaGala(raiz) { texto, error -> mostrarAviso(texto, error) }.also { it.montar() }
        } catch (err: Throwable) {
            Traza.anota("FichaHojaGala.lectura", err)
            lectura = null
        }
    }

    // v489 · Lo que Android contestó a la hoja (ClienteSheet) para «Mandar a la PAX».
    fun alPermisosPax() { pax?.alPermisos() }
    fun alPrenderPax(ok: Boolean) { pax?.alPrender(ok) }
    fun alVisiblePax(resultado: Int) { pax?.alVisible(resultado) }

    /**
     * v456 · La ficha para consultar: sus secciones (FichaConsultaVista) y
     * «Compartir» arriba, junto a Editar, donde se ve (abajo seguía, junto a
     * Pendientes y No contactar).
     */
    private fun montarConsulta() {
        try {
            consulta = FichaConsultaVista(hoja, v(R.id.fgColumna)) { mostrarAviso(it) }.also { it.montar(datos, semanaTarjeta, acciones) }
            val fila = editar.parent as LinearLayout
            val compartir = ImageView(ctx).apply {
                setImageDrawable(icono(R.drawable.gala_ic_compartir, cTinta, 18f))
                scaleType = ImageView.ScaleType.CENTER
                background = GalaPiezas.vidrio(ctx, 24f, Gala.tono(ctx, 0x0DFFFFFF), Gala.tono(ctx, 0x1AFFFFFF))
                contentDescription = "Compartir la ficha"
                isClickable = true
                isFocusable = true
                setOnClickListener {
                    it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                    hoja.accionGala("compartir", clienteId, cerrar = true)
                }
            }
            fila.addView(compartir, fila.indexOfChild(editar), LinearLayout.LayoutParams(dp(48f), dp(48f)).apply { marginEnd = dp(8f) })
        } catch (err: Throwable) {
            Traza.anota("FichaHojaGala.consulta", err)
            consulta = null
        }
    }

    private fun icono(id: Int, tinte: Int, ladoDp: Float): Drawable? =
        ContextCompat.getDrawable(ctx, id)?.mutate()?.apply {
            val l = dp(ladoDp)
            setBounds(0, 0, l, l)
            setTint(tinte)
        }

    /** La sombra dorada de lo que es de oro. Desde la API 28. */
    private fun sombraDeOro(vista: View) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            vista.outlineSpotShadowColor = cOro
            vista.outlineAmbientShadowColor = cOro
        }
    }

    // ═════════════════════════════════════════════════════════════════
    // PINTAR (al abrir y al completar en sitio)
    // ═════════════════════════════════════════════════════════════════

    fun pintar(args: Bundle, fotoPersonaB64: String, fotoDomicilioB64: String, primeraVez: Boolean) {
        clienteId = args.getString("clienteId", "")
        val nom = args.getString("nombre", "")
        val telefono = args.getString("telefono", "")
        val domicilio = args.getString("domicilio", "")
        val estado = args.getString("estado", "")
        val cuota = args.getString("cuota", "")
        val diaPago = args.getString("diaPago", "")
        val mostrarWhatsapp = args.getBoolean("mostrarWhatsapp", true)
        val pagosHechos = args.getInt("pagosHechos", 0)
        val pagosTotal = args.getInt("pagosTotal", 0)
        val pagosPct = args.getInt("pagosPct", 0)
        val esNoContactable = args.getBoolean("esNoContactable", false)
        val zonaOriginal = args.getString("zonaOriginal", "")
        val puedeCobrar = args.getBoolean("puedeCobrar", false)
        val historialJson = args.getString("historialJson", "[]")
        val numCliente = args.getString("numCliente", "")
        val zona = args.getString("zona", "")
        val tipo = args.getString("tipo", "convenio")
        val deudaTotal = args.getString("deudaTotal", "")
        val inicial = args.getString("inicial", "")
        val totalAbonado = args.getString("totalAbonado", "")
        val saldo = args.getString("saldo", "")
        val fechaInicio = args.getString("fechaInicio", "")
        val proximoPago = args.getString("proximoPago", "")
        val semanasAtraso = args.getInt("semanasAtraso", 0)
        val montoAtraso = args.getString("montoAtraso", "")
        val notas = args.getString("notas", "")
        val pendientesJson = args.getString("pendientesJson", "[]")
        val esRuta = tipo.equals("ruta", ignoreCase = true) || estado == "ruta"
        val nombreVisible = ClientesGala.nombreVisible(nom)

        // El medallón: la foto si hay; si no, las iniciales.
        val bm = if (privado) null else ClienteSheet.decodificarFoto(fotoPersonaB64)
        if (bm != null) {
            fotoPersona.setImageDrawable(RoundedBitmapDrawableFactory.create(ctx.resources, bm).apply { isCircular = true })
            fotoPersona.visibility = View.VISIBLE
            iniciales.visibility = View.INVISIBLE
        } else {
            fotoPersona.visibility = View.GONE
            iniciales.visibility = View.VISIBLE
            iniciales.text = if (nombreVisible == ClientesGala.SIN_NOMBRE) "?" else HoyContrato.iniciales(nombreVisible).ifEmpty { "?" }
        }
        nombre.text = nombreVisible
        if (privado) {
            pintarPrivado(nombreVisible, numCliente, telefono, domicilio, zona, zonaOriginal)
            if (primeraVez) animarEntrada()
            return
        }
        pintarChips(zona, diaPago, estado, semanasAtraso, esNoContactable)
        pintarNumero(numCliente)
        pax?.let {
            try { it.pintar(numCliente) } catch (err: Throwable) { Traza.anota("FichaHojaGala.paxPintar", err) }
        }
        whatsapp?.let {
            try { it.pintar(clienteId) } catch (err: Throwable) { Traza.anota("FichaHojaGala.whatsappPintar", err) }
        }
        lectura?.let {
            try { it.pintar(clienteId, nombreVisible, TecladoPax.digitos(numCliente).isNotEmpty()) } catch (err: Throwable) {
                Traza.anota("FichaHojaGala.lecturaPintar", err)
            }
        }
        // v520 · Sin WhatsApp (Gala.AGENDA_WHATSAPP, AgendaWhatsApp): el teléfono y «Escribir» en rojo.
        val sinWhatsApp = AgendaContactos.sinWhatsApp(ctx, clienteId, telefono)
        pintarAcciones(nombreVisible, telefono, mostrarWhatsapp, domicilio, sinWhatsApp)

        cobrar.visibility = if (puedeCobrar) View.VISIBLE else View.GONE
        cobrar.text = FichaGala.textoCobro(cuota)
        cobrar.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            hoja.cobroGala(clienteId, cuota)
        }

        pintarDatos(FichaGala.datos(telefono, domicilio, zonaOriginal, esNoContactable, diaPago, proximoPago, fechaInicio, esRuta), sinWhatsApp)

        // Convenio y pagos (no en ruta).
        val plazo = FichaGala.plazo(esRuta, pagosHechos, pagosTotal, pagosPct)
        val cifrasConvenio = FichaGala.cifras(esRuta, cuota, saldo, deudaTotal, inicial, semanasAtraso, montoAtraso)
        convenioBloque.visibility = if (esRuta || (plazo == null && cifrasConvenio.isEmpty())) View.GONE else View.VISIBLE
        plazoTexto.text = plazo ?: ""
        plazoTexto.visibility = if (plazo == null) View.GONE else View.VISIBLE
        plazoBarra.visibility = if (plazo == null) View.GONE else View.VISIBLE
        val frac = FichaGala.fraccionPlazo(pagosHechos, pagosTotal)
        if (primeraVez && plazo != null) {
            plazoAvance.scaleX = 0f
            plazoAvance.animate().scaleX(frac).setStartDelay(400L).setDuration(900L)
                .setInterpolator(PathInterpolator(0.3f, 0.7f, 0.1f, 1f)).start()
        } else {
            plazoAvance.scaleX = frac
        }
        pintarCifras(cifrasConvenio)

        pagosBloque.visibility = if (esRuta) View.GONE else View.VISIBLE
        abonado.text = if (totalAbonado.isBlank()) "" else "Abonado $totalAbonado"
        abonado.visibility = if (totalAbonado.isBlank()) View.GONE else View.VISIBLE
        historial = (try { JsonPuro.leer(historialJson) } catch (_: Throwable) { null }) as? List<*> ?: emptyList<Any>()
        if (primeraVez) historialCompleto = false
        pintarPagos()

        // v456 · Con la ficha para consultar, el historial y lo demás en lugar de la semana.
        val c = consulta
        telefonoActual = telefono
        if (c != null) {
            crudoPintado = crudoDelCliente()
            try { c.pintar(clienteId, telefono) } catch (err: Throwable) {
                Traza.anota("FichaHojaGala.consultaPintar", err)
            }
        } else {
            pintarSemana(telefono)
        }

        notaTarjeta.visibility = if (notas.isBlank()) View.GONE else View.VISIBLE
        nota.text = notas.trim()

        val nPendientes = pintarPendientes(pendientesJson)
        btnPendientesCuenta.visibility = if (nPendientes > 0) View.VISIBLE else View.GONE
        btnPendientesCuenta.text = if (nPendientes > 99) "99+" else nPendientes.toString()
        btnPendientes.contentDescription = if (nPendientes > 0) "Pendientes: $nPendientes" else "Pendientes"

        pintarFoto(fotoAImagen, fotoAVacia, fotoA, fotoPersonaB64)
        pintarFoto(fotoBImagen, fotoBVacia, fotoB, fotoDomicilioB64)

        btnNoContactar.text = FichaGala.textoNoContactar(esNoContactable)
        btnNoContactar.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK)
            hoja.accionGala(if (esNoContactable) "reactivar" else "noContactable", clienteId, cerrar = true)
        }

        agregarConvenio.visibility = if (esRuta) View.VISIBLE else View.GONE
        if (esRuta) {
            // v456 · Con la ficha para consultar, lo del banco ya sale arriba: no dice «sin cifras».
            val t = if (Gala.FICHA_CONSULTA) "Sin convenio · Agregar convenio" else "Sin cifras registradas · Agregar convenio"
            val s = SpannableString(t)
            val i = t.indexOf("Agregar")
            s.setSpan(ForegroundColorSpan(cOroClaro), i, t.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            s.setSpan(FuenteSpanFicha(Gala.sansSemi(ctx)), i, t.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            agregarConvenio.text = s
        }

        eliminar.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            hoja.eliminarGala(nombreVisible, clienteId)
        }

        if (primeraVez) animarEntrada()
    }

    /**
     * v558 · La ficha con «Ocultar datos sensibles»: su nombre, su zona, su número, Llamar, Escribir y Cómo
     * llegar, su teléfono y su domicilio. Lo demás se quita por LISTA DE LO QUE SÍ: una sección nueva de la
     * ficha queda oculta sin que nadie se acuerde de ocultarla. «Escribir» abre su WhatsApp vacío
     * (GalaWhatsApp): la hoja Mensaje enseña lo que debe.
     */
    private fun pintarPrivado(nombreVisible: String, numCliente: String, telefono: String, domicilio: String, zona: String, zonaOriginal: String) {
        val quedan = setOf(editar.parent, medallon, nombre, chips, tarjeta, acciones, datos)
        val columna = v<LinearLayout>(R.id.fgColumna)
        for (i in 0 until columna.childCount) {
            val h = columna.getChildAt(i)
            if (h !in quedan) h.visibility = View.GONE
        }
        chips.removeAllViews()
        val z = Privado.zona(zona, zonaOriginal)
        val sinZona = GalaJoyas.esSinZona(z)
        chips.addView(chip(if (sinZona) ClientesGala.SIN_ZONA_TEXTO else z, GalaJoyas.color(ctx, z), cTinta, Gala.tono(ctx, 0x0DFFFFFF), Gala.tono(ctx, 0x1AFFFFFF)))
        pintarNumero(numCliente)
        pintarAcciones(nombreVisible, telefono, true, domicilio, false)
        pintarDatos(Privado.datos(FichaGala.datos(telefono, domicilio, "", false, "", "", "", false)), false)
    }

    // ── Las piezas ───────────────────────────────────────────────────

    private fun chip(texto: String, punto: Int?, tinta: Int, fondo: Int, borde: Int): View {
        val fila = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = android.view.Gravity.CENTER_VERTICAL
            minimumHeight = dp(32f)
            setPadding(dp(13f), 0, dp(13f), 0)
            background = GradientDrawable().apply {
                cornerRadius = Gala.dpF(ctx, 16f)
                setColor(fondo)
                setStroke(dp(1f), borde)
            }
        }
        if (punto != null) {
            fila.addView(View(ctx).apply {
                background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(punto) }
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }, LinearLayout.LayoutParams(dp(7f), dp(7f)).apply { marginEnd = dp(7f) })
        }
        fila.addView(TextView(ctx).apply {
            text = texto
            typeface = Gala.sansMedia(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            setTextColor(tinta)
            maxLines = 1
        })
        return fila.apply { layoutParams = android.view.ViewGroup.LayoutParams(android.view.ViewGroup.LayoutParams.WRAP_CONTENT, dp(32f)) }
    }

    private fun pintarChips(zona: String, diaPago: String, estado: String, semanasAtraso: Int, esNoContactable: Boolean) {
        chips.removeAllViews()
        val sinZona = GalaJoyas.esSinZona(zona)
        chips.addView(chip(if (sinZona) ClientesGala.SIN_ZONA_TEXTO else zona.trim(), GalaJoyas.color(ctx, zona), cTinta, Gala.tono(ctx, 0x0DFFFFFF), Gala.tono(ctx, 0x1AFFFFFF)))
        chips.addView(chip(FichaGala.pagaLos(diaPago), null, cTinta, Gala.tono(ctx, 0x0DFFFFFF), Gala.tono(ctx, 0x1AFFFFFF)))
        for (c in FichaGala.chips(estado, semanasAtraso, esNoContactable)) {
            val col = when (c.tipo) {
                "vencido" -> cRosa
                "liquidado" -> cSalvia
                "ruta" -> cAcero
                else -> cAmbar
            }
            chips.addView(chip(c.texto, null, col, Gala.conAlfa(col, 0x24), Gala.conAlfa(col, 0x59)))
        }
    }

    private fun pintarNumero(numCliente: String) {
        val visible = FichaGala.numeroVisible(numCliente)
        val hay = visible != FichaGala.SIN_NUMERO
        numero.text = visible
        copiar.visibility = if (hay) View.VISIBLE else View.GONE
        if (hay) {
            numero.typeface = Gala.fuente(ctx, R.font.gala_mono_media, android.graphics.Typeface.MONOSPACE)
            numero.setTextColor(Gala.tono(ctx, 0xFFF6F1E6))
            // 25 sp si cabe; si no, lo que quepa (un número de 20 cifras sin guiones).
            val p = Paint(Paint.ANTI_ALIAS_FLAG)
            p.typeface = numero.typeface
            p.letterSpacing = 0.05f
            val ancho = ctx.resources.displayMetrics.widthPixels - dp(40f) - dp(38f)
            var sp = 25f
            while (sp > 15f) {
                p.textSize = Gala.sp(ctx, sp)
                if (p.measureText(visible) <= ancho) break
                sp -= 1f
            }
            numero.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
            numero.contentDescription = "Número de cliente " + visible
        } else {
            numero.typeface = Gala.sans(ctx)
            numero.setTextColor(cTenue)
            numero.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
            numero.contentDescription = visible
        }
    }

    private fun accion(caja: View, icono: ImageView, texto: TextView, activo: Boolean, primario: Boolean, sinDato: String, alTocar: () -> Unit) {
        when {
            !activo -> {
                caja.background = GalaPiezas.vidrio(ctx, 22f, Gala.tono(ctx, 0x00000000), Gala.tono(ctx, 0x2EFFFFFF), conToque = false, punteado = true)
                icono.setColorFilter(cApagado)
                texto.setTextColor(cApagado)
                caja.elevation = 0f
                caja.isClickable = false
                caja.isFocusable = false
                caja.contentDescription = sinDato
                caja.setOnClickListener(null)
            }
            primario -> {
                caja.background = RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x33FFFFFF)), GalaPiezas.oro(ctx, 22f), null)
                icono.setColorFilter(cSobreOro)
                texto.setTextColor(cSobreOro)
                caja.elevation = Gala.dpF(ctx, 8f)
                sombraDeOro(caja)
            }
            else -> {
                caja.background = GalaPiezas.vidrio(ctx, 22f, Gala.tono(ctx, 0x0DFFFFFF), Gala.tono(ctx, 0x1AFFFFFF))
                icono.setColorFilter(cTinta)
                texto.setTextColor(cTinta)
                caja.elevation = 0f
            }
        }
        if (activo) {
            caja.isClickable = true
            caja.isFocusable = true
            caja.contentDescription = texto.text
            caja.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                alTocar()
            }
        }
    }

    private fun pintarAcciones(nombreVisible: String, telefono: String, mostrarWhatsapp: Boolean, domicilio: String, sinWhatsApp: Boolean) {
        val hayTel = telefono.any { it.isDigit() }
        accion(llamar, llamarIcono, llamarTexto, hayTel, primario = true, sinDato = "Llamar: sin teléfono registrado") {
            hoja.accionGala("llamar", clienteId, cerrar = true)
        }
        if (hayTel) llamar.contentDescription = "Llamar a $nombreVisible"
        accion(escribir, escribirIcono, escribirTexto, mostrarWhatsapp && hayTel, primario = false, sinDato = "Escribir: sin teléfono registrado") {
            if (privado) hoja.activity?.let { GalaWhatsApp.abrir(it, telefono, clienteId) }
            else hoja.accionGala("whatsapp", clienteId, cerrar = true)
        }
        // v520 · No tiene WhatsApp: «Escribir» en rojo (la etiqueta va junto al teléfono). Abre igual.
        if (sinWhatsApp && mostrarWhatsapp && hayTel) {
            val rojo = GalaSinWhatsApp.rojo(ctx)
            escribir.background = GalaPiezas.vidrio(ctx, 22f, Gala.conAlfa(rojo, GalaSinWhatsApp.TINTE), Gala.conAlfa(rojo, 0x8C))
            escribirIcono.setColorFilter(rojo)
            escribirTexto.setTextColor(rojo)
            escribir.contentDescription = escribirTexto.text.toString() + ": " + AgendaWhatsApp.LEER
        }
        accion(llegar, llegarIcono, llegarTexto, domicilio.isNotBlank(), primario = false, sinDato = "Cómo llegar: sin domicilio") {
            hoja.accionGala("verMapa", clienteId, cerrar = false)
        }
    }

    private fun iconoDeDato(tipo: String): Int = when (tipo) {
        "telefono" -> R.drawable.gala_ic_telefono
        "domicilio" -> R.drawable.gala_ic_pin
        "dia" -> R.drawable.gala_ic_hoy
        else -> R.drawable.gala_ic_reloj
    }

    private fun pintarDatos(lista: List<FichaGala.Dato>, sinWhatsApp: Boolean) {
        datos.removeAllViews()
        datos.visibility = if (lista.isEmpty()) View.GONE else View.VISIBLE
        for ((i, d) in lista.withIndex()) {
            val fila = inflador.inflate(R.layout.sheet_gala_dato, datos, false)
            // v520 · Sin WhatsApp: el renglón del teléfono teñido de rojo con su barra, como en Clientes.
            val rojo = sinWhatsApp && d.tipo == "telefono"
            fila.background = if (rojo) GalaGrupo(ctx, i == 0, i == lista.lastIndex, marca = GalaSinWhatsApp.rojo(ctx), alfaTinte = GalaSinWhatsApp.TINTE)
            else GalaGrupo(ctx, i == 0, i == lista.lastIndex)
            fila.findViewById<View>(R.id.fgdAro).background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setStroke(dp(1f), Gala.tono(ctx, 0x59D9C08A))
            }
            fila.findViewById<ImageView>(R.id.fgdIcono).setImageResource(iconoDeDato(d.tipo))
            fila.findViewById<TextView>(R.id.fgdRotulo).text = d.rotulo
            fila.findViewById<TextView>(R.id.fgdValor).text = d.valor
            fila.findViewById<TextView>(R.id.fgdSub).apply {
                text = d.sub
                visibility = if (d.sub.isEmpty()) View.GONE else View.VISIBLE
                // v520 · «SIN WHATSAPP» debajo del número, en su etiqueta roja: el color nunca va solo.
                if (rojo) {
                    (layoutParams as? android.view.ViewGroup.MarginLayoutParams)?.let { it.topMargin = dp(5f); layoutParams = it }
                    GalaSinWhatsApp.etiqueta(this)
                }
            }
            fila.contentDescription = d.rotulo + ": " + d.valor + (if (d.sub.isEmpty()) "" else ". " + d.sub) +
                (if (rojo) ". " + AgendaWhatsApp.LEER else "")
            datos.addView(fila)
        }
    }

    private fun pintarCifras(lista: List<FichaGala.Cifra>) {
        cifras.removeAllViews()
        cifras.visibility = if (lista.isEmpty()) View.GONE else View.VISIBLE
        for ((i, c) in lista.withIndex()) {
            val fila = inflador.inflate(R.layout.sheet_gala_cifra, cifras, false)
            fila.background = GalaGrupo(ctx, i == 0, i == lista.lastIndex)
            fila.findViewById<TextView>(R.id.fgcRotulo).apply {
                text = c.rotulo
                if (c.alerta) setTextColor(cRosa)
            }
            fila.findViewById<TextView>(R.id.fgcValor).apply {
                text = c.valor
                setTextColor(if (c.alerta) cRosa else cTinta)
            }
            fila.contentDescription = c.rotulo + ": " + c.valor
            cifras.addView(fila)
        }
    }

    private fun pintarPagos() {
        pagos.removeAllViews()
        val p = FichaGala.pagos(historial, historialCompleto)
        if (p.total == 0) {
            val vacio = TextView(ctx).apply {
                text = "Sin pagos registrados"
                typeface = Gala.sans(ctx)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
                setTextColor(cTenue)
                gravity = android.view.Gravity.CENTER_VERTICAL
                minimumHeight = dp(52f)
                setPadding(dp(18f), 0, dp(18f), 0)
                background = GalaGrupo(ctx, true, true)
            }
            pagos.addView(vacio)
            return
        }
        val filas = p.visibles.size + (if (p.verTodos != null) 1 else 0)
        for ((i, pago) in p.visibles.withIndex()) {
            val fila = inflador.inflate(R.layout.sheet_gala_pago, pagos, false)
            fila.background = GalaGrupo(ctx, i == 0, i == filas - 1)
            fila.findViewById<TextView>(R.id.fgpFecha).text = pago.fecha
            fila.findViewById<TextView>(R.id.fgpNota).apply {
                text = pago.nota
                visibility = if (pago.nota.isEmpty()) View.GONE else View.VISIBLE
            }
            fila.findViewById<TextView>(R.id.fgpMonto).text = pago.monto
            fila.contentDescription = pago.fecha + ": " + pago.monto + (if (pago.nota.isEmpty()) "" else ". " + pago.nota)
            pagos.addView(fila)
        }
        val ver = p.verTodos ?: return
        pagos.addView(TextView(ctx).apply {
            text = ver
            typeface = Gala.sansSemi(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            setTextColor(cOroClaro)
            gravity = android.view.Gravity.CENTER
            minimumHeight = dp(52f)
            background = RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x24D9C08A)), GalaGrupo(ctx, false, true), GalaGrupo(ctx, false, true, opaco = true))
            isClickable = true
            isFocusable = true
            setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                historialCompleto = true
                pintarPagos()
            }
        })
    }

    /** La semana de mensajes de este cliente: la hoja Mensaje (iaHistorial) y el Centro de envío. */
    private fun pintarSemana(telefono: String) {
        val ahora = System.currentTimeMillis()
        val tz = TimeZone.getDefault()
        val dias = try {
            val ctxDatos = PrefsNativas.contexto() ?: ctx.applicationContext
            val clave = MensajeCrudo.claveHistorial(mapOf("telefono" to telefono), clienteId)
            val hist = MemoriaIA.leer(ctxDatos, AjustesContrato.PREFIJO_HISTORIAL + clave)
            val centro = ClientesGala.semanaDeCentro(ClientesGala.clavesCentro(ahora, tz).map { PrefsNativas.leer(ctxDatos, it) })
            ClientesGala.unir(ClientesGala.semanaDeHistorial(hist, ahora, tz), centro[clienteId])
        } catch (err: Throwable) {
            Traza.anota("FichaHojaGala.semana", err)
            BooleanArray(7)
        }
        val nombres = FichaGala.diasCortos(ahora, tz)
        semana.removeAllViews()
        for (i in 0 until 7) {
            val col = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                gravity = android.view.Gravity.CENTER_HORIZONTAL
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            val escrito = dias[i]
            val circulo = FrameLayout(ctx).apply {
                background = if (escrito) GalaPiezas.oro(ctx, 18f) else GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setStroke(dp(1f), if (i == 6) Gala.tono(ctx, 0x8CD9C08A) else Gala.tono(ctx, 0x1FFFFFFF))
                }
            }
            if (escrito) {
                circulo.addView(ImageView(ctx).apply {
                    setImageResource(R.drawable.gala_ic_palomita)
                    setColorFilter(cSobreOro)
                }, FrameLayout.LayoutParams(dp(15f), dp(15f), android.view.Gravity.CENTER))
            }
            col.addView(circulo, LinearLayout.LayoutParams(dp(36f), dp(36f)))
            col.addView(TextView(ctx).apply {
                text = nombres[i]
                typeface = if (i == 6) Gala.sansSemi(ctx) else Gala.sansMedia(ctx)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f)
                setTextColor(if (i == 6) cTinta else cTenue)
                setPadding(0, dp(7f), 0, 0)
            })
            semana.addView(col, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        }
        val texto = ClientesGala.textoSemana(dias, ahora, tz)
        semanaTexto.text = texto
        semanaTarjeta.contentDescription = "Mensajes de los últimos 7 días. $texto"
    }

    /** Los pendientes de la ficha. Devuelve cuántos hay. */
    private fun pintarPendientes(json: String): Int {
        pendientes.removeAllViews()
        val arr = try { JSONArray(json) } catch (_: Throwable) { JSONArray() }
        val n = arr.length()
        pendientesBloque.visibility = if (n == 0) View.GONE else View.VISIBLE
        pendientesCuenta.text = if (n == 1) "1 pendiente" else "$n pendientes"
        for (i in 0 until n) {
            val o = arr.optJSONObject(i) ?: continue
            val fila = inflador.inflate(R.layout.sheet_gala_pendiente, pendientes, false)
            fila.background = GalaGrupo(ctx, i == 0, i == n - 1)
            val fecha = o.optString("fecha", "").trim()
            val monto = o.optString("monto", "").trim()
            val texto = o.optString("texto", "").trim()
            fila.findViewById<TextView>(R.id.fgnFecha).text = fecha.ifEmpty { "Sin fecha" }
            fila.findViewById<TextView>(R.id.fgnMonto).apply {
                text = monto
                visibility = if (monto.isEmpty()) View.GONE else View.VISIBLE
            }
            fila.findViewById<TextView>(R.id.fgnTexto).text = texto.ifEmpty { "Sin texto" }
            pendientes.addView(fila)
        }
        return n
    }

    private fun pintarFoto(imagen: ImageView, vacia: View, marco: View, b64: String) {
        val bm = ClienteSheet.decodificarFoto(b64)
        if (bm != null) {
            imagen.setImageBitmap(bm)
            imagen.visibility = View.VISIBLE
            vacia.visibility = View.GONE
            marco.background = GradientDrawable().apply { cornerRadius = Gala.dpF(ctx, 24f); setColor(Gala.tono(ctx, 0xFF121214)) }
            marco.isClickable = false
            marco.setOnClickListener(null)
        } else {
            imagen.visibility = View.GONE
            vacia.visibility = View.VISIBLE
            marco.background = GalaPiezas.vidrio(ctx, 24f, Gala.tono(ctx, 0x08D9C08A), Gala.tono(ctx, 0x66D9C08A), punteado = true)
            marco.isClickable = true
            marco.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                hoja.accionGala("editar", clienteId, cerrar = true)
            }
        }
    }

    // ═════════════════════════════════════════════════════════════════
    // COPIAR EL NÚMERO
    // ═════════════════════════════════════════════════════════════════

    private fun copiarNumero() {
        val n = numero.text?.toString().orEmpty()
        if (n.isEmpty() || n == FichaGala.SIN_NUMERO) return
        try {
            val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("Número de cliente", n))
            mostrarAviso("Número copiado")
        } catch (err: Throwable) {
            Traza.anota("FichaHojaGala.copiar", err)
            mostrarAviso("No se pudo copiar el número (" + (err.message ?: err.javaClass.simpleName) + ")")
        }
    }

    /**
     * v489: `error` cambia la palomita por la alerta y lo deja más tiempo (los
     * de la PAX dicen la causa y hay que alcanzar a leerla); uno largo, aunque
     * salga bien, también se queda más.
     */
    private fun mostrarAviso(texto: String, error: Boolean = false) {
        v<TextView>(R.id.fgAvisoTexto).text = texto
        v<ImageView>(R.id.fgAvisoIcono).setImageResource(if (error) R.drawable.gala_ic_alerta else R.drawable.gala_ic_palomita)
        aviso.removeCallbacks(quitarAviso)
        aviso.visibility = View.VISIBLE
        GalaMov.pop(aviso, 0L, 520L)
        aviso.announceForAccessibility(texto)
        aviso.postDelayed(quitarAviso, if (error) 6000L else maxOf(2000L, texto.length * 60L))
    }

    private fun ocultarAviso() {
        aviso.animate().alpha(0f).setDuration(220L).setInterpolator(Gala.curvaSalida())
            .withEndAction { aviso.visibility = View.GONE; aviso.alpha = 1f }.start()
    }

    // ═════════════════════════════════════════════════════════════════
    // MOVIMIENTO
    // ═════════════════════════════════════════════════════════════════

    private fun animarEntrada() {
        medallon.alpha = 0f
        medallon.scaleX = 0.6f
        medallon.scaleY = 0.6f
        medallon.animate().alpha(1f).scaleX(1f).scaleY(1f).setStartDelay(200L).setDuration(800L)
            .setInterpolator(Gala.curvaResorte()).start()
        GalaMov.subir(nombre, 320L, duracionMs = 800L)
        GalaMov.subir(chips, 420L, duracionMs = 800L)
        GalaMov.subir(tarjeta, 520L, duracionMs = 900L)
        GalaMov.subir(numero, 760L, desdeDp = 8f, duracionMs = 600L)
        GalaMov.subir(acciones, 700L, duracionMs = 700L)
        if (cobrar.visibility == View.VISIBLE) GalaMov.subir(cobrar, 780L, duracionMs = 700L)
        for (i in 0 until minOf(datos.childCount, 4)) GalaMov.subir(datos.getChildAt(i), 860L + 60L * i, duracionMs = 700L)
    }

    /** v506 · Este cliente como está ahora en la cartera nativa (null si no está). */
    private fun crudoDelCliente(): Map<String, Any?>? = try {
        FirebaseNativeBridge.clientesCrudosParaEspejo()?.firstOrNull { it.first == clienteId }?.second
    } catch (err: Throwable) {
        Traza.anota("FichaHojaGala.crudo", err)
        null
    }

    /**
     * v506 · Cambió la cartera: si cambió este cliente (lo que guardó el Bluebird), se repinta «Del banco».
     * v536 · Y la tarjeta «Del banco» de arriba (Gala.TARJETA_DEL_BANCO), que enseña lo guardado.
     */
    private fun alCambiarClientes() {
        val tarjeta = if (Gala.TARJETA_DEL_BANCO) lectura else null
        val c = consulta
        if (c == null && tarjeta == null) return
        val ahora = crudoDelCliente()
        if (ahora == null || ahora == crudoPintado) return
        crudoPintado = ahora
        if (c != null) {
            try { c.pintar(clienteId, telefonoActual) } catch (err: Throwable) {
                Traza.anota("FichaHojaGala.consultaRepintar", err)
            }
        }
        if (tarjeta != null) {
            try { tarjeta.repintar() } catch (err: Throwable) {
                Traza.anota("FichaHojaGala.tarjetaRepintar", err)
            }
        }
    }

    /** Con la hoja a la vista: el anillo gira y el brillo cruza la tarjeta. */
    fun alArrancar() {
        pax?.alArrancar()
        lectura?.alArrancar()
        whatsapp?.repintar()
        if (Gala.GUARDAR_LECTURA && (consulta != null || (Gala.TARJETA_DEL_BANCO && lectura != null))) {
            FirebaseNativeBridge.alCambiarNodo("clientes", QUIEN_CLIENTES) { manosCartera.post { alCambiarClientes() } }
        }
        if (animGiro == null) {
            animGiro = ValueAnimator.ofFloat(0f, 360f).apply {
                duration = 14000L
                repeatCount = ValueAnimator.INFINITE
                interpolator = LinearInterpolator()
                addUpdateListener { anillo.rotation = it.animatedValue as Float }
                start()
            }
        }
        if (animBrillo == null) {
            val curva = PathInterpolator(0.4f, 0f, 0.2f, 1f)
            animBrillo = ValueAnimator.ofFloat(0f, 1f).apply {
                startDelay = 1400L
                duration = 8000L
                repeatCount = ValueAnimator.INFINITE
                interpolator = LinearInterpolator()
                addUpdateListener {
                    val f = it.animatedValue as Float
                    val w = brillo.width.toFloat()
                    if (f < 0.26f && w > 0f) {
                        val t = curva.getInterpolation(f / 0.26f)
                        brillo.visibility = View.VISIBLE
                        brillo.translationX = -1.8f * w + (tarjeta.width + 2.4f * w) * t
                    } else {
                        brillo.visibility = View.INVISIBLE
                    }
                }
                start()
            }
        }
    }

    fun alParar() {
        animGiro?.cancel()
        animGiro = null
        animBrillo?.cancel()
        animBrillo = null
        brillo.visibility = View.INVISIBLE
        aviso.removeCallbacks(quitarAviso)
        pax?.alParar()
        lectura?.alParar()
        if (Gala.GUARDAR_LECTURA) {
            FirebaseNativeBridge.alCambiarNodo("clientes", QUIEN_CLIENTES) { }
            manosCartera.removeCallbacksAndMessages(null)
        }
    }

    private companion object {
        /** v506 · Con qué nombre se engancha a los cambios de la cartera (la ficha que se ve). */
        const val QUIEN_CLIENTES = "fichaGala"
    }
}

/** Una fuente dentro de un texto (TypefaceSpan con Typeface pide la API 28). */
class FuenteSpanFicha(private val fuente: android.graphics.Typeface) : android.text.style.MetricAffectingSpan() {
    override fun updateMeasureState(tp: android.text.TextPaint) { tp.typeface = fuente }
    override fun updateDrawState(tp: android.text.TextPaint) { tp.typeface = fuente }
}
