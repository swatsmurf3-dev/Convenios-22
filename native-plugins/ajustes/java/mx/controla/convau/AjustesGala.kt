package mx.controla.convau

import android.animation.ValueAnimator
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.util.TypedValue
import android.view.HapticFeedbackConstants
import android.view.LayoutInflater
import android.view.View
import android.view.animation.LinearInterpolator
import android.view.animation.PathInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * MENSAJES Y HERRAMIENTAS EN GALA (v436) — lo que pinta AjustesSheet con
 * Gala.MENUS
 * ═══════════════════════════════════════════════════════════════════
 *
 * Los tableros «App-Mensajes» y «App-Herramientas» del lienzo, en la MISMA
 * Activity: AjustesSheet sigue siendo la pantalla (abrir, repintar al
 * cambiar de pestaña, quién atiende los toques, la pregunta antes de una
 * fila que la lleva) y le pasa aquí la lista de siempre. Con el
 * interruptor apagado esta clase ni se crea. PLAN-GALA.md §8.
 *
 * QUIÉN DECIDE QUÉ:
 *   · Qué filas hay, en qué sección, qué botón y qué pregunta llevan:
 *     AjustesContrato (o JS), como siempre. Aquí no se agrega ni se quita
 *     ninguna fila: la del Centro de envío se pinta como tarjeta, nada más.
 *   · El horario, el avance del Centro, las cifras del gestor y sus
 *     textos: MenusGala (puro, JUnit).
 *   · Aquí: dibujo, movimiento y a quién se le avisa (AjustesSheet).
 */
class AjustesGala(private val act: AjustesSheet) {

    private val ctx: Context = act
    private val inflador = LayoutInflater.from(act)
    private fun <T : View> v(id: Int): T = act.findViewById(id)

    // ── VISTAS ───────────────────────────────────────────────────────
    private val raiz: View = v(R.id.agRaiz)
    private val rotulo: TextView = v(R.id.agRotulo)
    private val horario: View = v(R.id.agHorario)
    private val horarioPunto: View = v(R.id.agHorarioPunto)
    private val horarioHalo: View = v(R.id.agHorarioHalo)
    private val horarioTexto: TextView = v(R.id.agHorarioTexto)
    private val titulo: TextView = v(R.id.agTitulo)
    private val envio: FrameLayout = v(R.id.agEnvio)
    private val envioBrillo: View = v(R.id.agEnvioBrillo)
    private val envioIcono: View = v(R.id.agEnvioIcono)
    private val envioSub: TextView = v(R.id.agEnvioSub)
    private val envioCifraFila: View = v(R.id.agEnvioCifraFila)
    private val envioCifra: TextView = v(R.id.agEnvioCifra)
    private val envioUnidad: TextView = v(R.id.agEnvioUnidad)
    private val envioMarcas: LinearLayout = v(R.id.agEnvioMarcas)
    private val envioPie: View = v(R.id.agEnvioPie)
    private val envioEnviados: TextView = v(R.id.agEnvioEnviados)
    private val envioPendientes: TextView = v(R.id.agEnvioPendientes)
    private val envioSigue: View = v(R.id.agEnvioSigue)
    private val envioSigueJoya: TextView = v(R.id.agEnvioSigueJoya)
    private val envioSigueNombre: TextView = v(R.id.agEnvioSigueNombre)
    private val envioSigueZona: TextView = v(R.id.agEnvioSigueZona)
    private val envioBoton: View = v(R.id.agEnvioBoton)
    private val envioBotonTexto: TextView = v(R.id.agEnvioBotonTexto)
    private val envioBotonFlecha: ImageView = v(R.id.agEnvioBotonFlecha)
    private val gestorBloque: View = v(R.id.agGestorBloque)
    private val gestorTarjeta: View = v(R.id.agGestorTarjeta)
    private val gestorInicial: TextView = v(R.id.agGestorInicial)
    private val gestorNombre: TextView = v(R.id.agGestorNombre)
    private val gestorCartera: TextView = v(R.id.agGestorCartera)
    private val gestorPunto: View = v(R.id.agGestorPunto)
    private val gestorConexion: TextView = v(R.id.agGestorConexion)
    private val cifras: LinearLayout = v(R.id.agCifras)
    private val secciones: LinearLayout = v(R.id.agSecciones)

    // ── COLORES ──────────────────────────────────────────────────────
    private fun color(id: Int) = ContextCompat.getColor(ctx, id)
    private val cTinta = color(R.color.gala_tinta)
    private val cTenue = color(R.color.gala_tenue)
    private val cOro = color(R.color.gala_oro)
    private val cOroClaro = color(R.color.gala_oro_claro)
    private val cSalvia = color(R.color.gala_salvia)
    private val cAmbar = color(R.color.gala_ambar)
    private val cRosa = color(R.color.gala_rosa)
    private val cAcero = color(R.color.gala_acero)
    private val cLila = color(R.color.gala_lila)

    // ── ESTADO ───────────────────────────────────────────────────────
    private var tabMensajes = false
    private var primeraPintura = true
    private var tabPintada: String? = null
    private var alFrente = false
    private var animHalo: ValueAnimator? = null
    private var animBrillo: ValueAnimator? = null
    private val oyenteConexion: () -> Unit = { act.runOnUiThread { pintarConexion() } }

    private fun dp(x: Float) = Gala.dp(ctx, x)

    fun montar() {
        try {
            act.window.statusBarColor = color(R.color.gala_fondo)
            act.window.navigationBarColor = color(R.color.gala_fondo)
            Gala.barrasDelSistema(act)
        } catch (err: Throwable) {
            Traza.anota("AjustesGala.barras", err)
        }
        raiz.background = GalaFondo(ctx)

        envio.background = GradientDrawable(
            GradientDrawable.Orientation.TL_BR, intArrayOf(Gala.tono(ctx, 0x29D9C08A), Gala.tono(ctx, 0x09FFFFFF), Gala.tono(ctx, 0x09FFFFFF))
        ).apply {
            cornerRadius = Gala.dpF(ctx, 28f)
            setStroke(dp(1f), Gala.tono(ctx, 0x47D9C08A))
        }
        envio.clipToOutline = true
        envioBrillo.background = GradientDrawable(
            GradientDrawable.Orientation.LEFT_RIGHT, intArrayOf(Gala.tono(ctx, 0x00FFFFFF), Gala.tono(ctx, 0x14FFF0D2), Gala.tono(ctx, 0x00FFFFFF))
        )
        envioBrillo.rotation = 20f
        envioBrillo.scaleY = 150f
        envioIcono.background = GalaPiezas.oro(ctx, 16f)
        envioIcono.elevation = Gala.dpF(ctx, 6f)
        sombraDeOro(envioIcono)
        envioSigue.background = GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, 18f)
            setColor(Gala.tono(ctx, 0x730B0B0D))
            setStroke(dp(1f), Gala.tono(ctx, 0x14FFFFFF))
        }
        envioBoton.background = RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x33FFFFFF)), GalaPiezas.oro(ctx, 19f), null)
        envioBoton.elevation = Gala.dpF(ctx, 8f)
        sombraDeOro(envioBoton)
        envioBotonFlecha.setColorFilter(color(R.color.gala_sobre_oro))

        gestorTarjeta.background = GalaPiezas.vidrio(ctx, 26f, Gala.tono(ctx, 0x0BFFFFFF), Gala.tono(ctx, 0x17FFFFFF), conToque = false)
        gestorInicial.background = GradientDrawable(
            GradientDrawable.Orientation.TL_BR, intArrayOf(Gala.tono(ctx, 0xFF2A251C), Gala.tono(ctx, 0xFF121110))
        ).apply {
            shape = GradientDrawable.OVAL
            setStroke(dp(2f), Gala.tono(ctx, 0x99D9C08A))
        }
        cifras.background = GalaPiezas.vidrio(ctx, 22f, Gala.tono(ctx, 0x0BFFFFFF), Gala.tono(ctx, 0x17FFFFFF), conToque = false)
    }

    private fun sombraDeOro(vista: View) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            vista.outlineSpotShadowColor = cOro
            vista.outlineAmbientShadowColor = cOro
        }
    }

    private fun ovalo(c: Int) = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(c) }

    // ═════════════════════════════════════════════════════════════════
    // PINTAR
    // ═════════════════════════════════════════════════════════════════

    fun pintar(elementos: JSONArray, tab: String) {
        tabMensajes = tab == ShellNav.TAB_MENSAJES
        val animar = primeraPintura || tab != tabPintada
        tabPintada = tab
        val ahora = System.currentTimeMillis()
        val tz = TimeZone.getDefault()

        titulo.text = MenusGala.titulo(tabMensajes)
        if (tabMensajes) {
            rotulo.text = rotuloFecha(ahora, tz)
            horario.visibility = View.VISIBLE
            pintarHorario(ahora, tz)
            gestorBloque.visibility = View.GONE
        } else {
            rotulo.text = "Ajustes"
            horario.visibility = View.GONE
            pararHalo()
            gestorBloque.visibility = View.VISIBLE
            pintarGestor(ahora)
        }

        // La fila del Centro de envío (solo en Mensajes) va como tarjeta.
        var filaEnvio: JSONObject? = null
        if (tabMensajes) {
            for (i in 0 until elementos.length()) {
                val e = elementos.optJSONObject(i) ?: continue
                if (e.optString("tipo") == "fila" && e.optString("clave") == "envio") { filaEnvio = e; break }
            }
        }
        envio.visibility = if (filaEnvio != null) View.VISIBLE else View.GONE
        filaEnvio?.let { pintarEnvio(it, ahora) }

        pintarSecciones(elementos, saltar = filaEnvio)

        if (animar) {
            GalaMov.aparecer(rotulo, 60L, 700L)
            GalaMov.subir(titulo, 120L, duracionMs = 700L)
            if (envio.visibility == View.VISIBLE) GalaMov.subir(envio, 240L, duracionMs = 800L)
            if (gestorBloque.visibility == View.VISIBLE) GalaMov.subir(gestorBloque, 200L, duracionMs = 800L)
            for (i in 0 until secciones.childCount) GalaMov.subir(secciones.getChildAt(i), 320L + 50L * minOf(i, 8), duracionMs = 700L)
        }
        primeraPintura = false
        if (alFrente) {
            if (tabMensajes && MenusGala.horario(ahora, tz).dentro) iniciarHalo() else pararHalo()
            if (envio.visibility == View.VISIBLE) iniciarBrillo() else pararBrillo()
        }
    }

    /** El chip del horario de contacto. Se repinta también al volver a la pantalla. */
    private fun pintarHorario(ahora: Long, tz: TimeZone) {
        val h = MenusGala.horario(ahora, tz)
        horarioTexto.text = h.texto
        horarioTexto.setTextColor(if (h.dentro) Gala.tono(ctx, 0xFFCFE8D8) else Gala.tono(ctx, 0xFFF3DDB0))
        horario.contentDescription = h.descripcion
        val col = if (h.dentro) cSalvia else cAmbar
        horario.background = GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, 16f)
            setColor(Gala.conAlfa(col, 0x14))
            setStroke(dp(1f), Gala.conAlfa(col, 0x4D))
        }
        horarioPunto.background = ovalo(col)
        horarioHalo.background = ovalo(col)
    }

    private fun rotuloFecha(ahora: Long, tz: TimeZone): String {
        val f = HoyContrato.fechaDe(ahora)
        val dow = HoyContrato.diaDeLaSemana(f)
        return HoyGala.rotuloFecha(HoyContrato.DIAS_ES[dow], "" + f.dia + " de " + HoyContrato.MESES_ES[f.mes - 1])
    }

    // ── El Centro de envío ───────────────────────────────────────────

    private fun pintarEnvio(fila: JSONObject, ahora: Long) {
        val clave = fila.optString("clave", "envio")
        val confirmar = fila.optString("confirmar", "")
        envioSub.text = fila.optString("sub", "").ifBlank { "Genera y envía los pendientes de hoy, uno por uno" }
        val av = try {
            MenusGala.avance(PrefsNativas.leer(CentroEnvio.claveAvance(ahora)))
        } catch (err: Throwable) {
            Traza.anota("AjustesGala.avance", err)
            null
        }
        val hay = av != null
        envioCifraFila.visibility = if (hay) View.VISIBLE else View.GONE
        envioMarcas.visibility = if (hay) View.VISIBLE else View.GONE
        envioPie.visibility = if (hay) View.VISIBLE else View.GONE
        envioBotonTexto.text = MenusGala.botonEnvio(av)
        envioBoton.contentDescription = envioBotonTexto.text
        if (av != null) {
            envioCifra.text = ClientesGala.miles(MenusGala.cifraEnvio(av))
            envioUnidad.text = MenusGala.porEnviar(av)
            envioCifraFila.contentDescription = envioCifra.text.toString() + " " + envioUnidad.text
            val (enviados, pendientes) = MenusGala.pieAvance(av)
            envioEnviados.text = enviados
            envioPendientes.text = pendientes
            pintarMarcas(av.marcas)
        }
        val sig = av?.siguiente?.let { fichaDe(it) }
        envioSigue.visibility = if (sig != null) View.VISIBLE else View.GONE
        if (sig != null) {
            envioSigueNombre.text = sig.first
            envioSigueZona.text = sig.second
            envioSigueJoya.text = HoyContrato.iniciales(sig.first).ifEmpty { "?" }
            GalaPiezas.joya(envioSigueJoya, GalaJoyas.color(ctx, sig.second), punteado = GalaJoyas.esSinZona(sig.second), alfaBorde = 0x99)
            envioSigue.contentDescription = "Sigue: " + sig.first + ", " + sig.second
        }
        val tocar = View.OnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            act.tocarFilaGala(clave, confirmar)
        }
        envio.setOnClickListener(tocar)
        envioBoton.setOnClickListener(tocar)
        envio.contentDescription = "Centro de envío. " + envioSub.text
    }

    /** Nombre visible y zona de una clave de la cartera nativa. null si no está. */
    private fun fichaDe(clave: String): Pair<String, String>? {
        val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return null
        val c = crudos.firstOrNull { it.first == clave }?.second ?: return null
        GalaJoyas.registrarCrudos(crudos)
        val zona = (c["zona"] as? String)?.trim().orEmpty()
        return ClientesGala.nombreVisible(c["nombre"]) to (if (GalaJoyas.esSinZona(zona)) ClientesGala.SIN_ZONA_TEXTO else zona)
    }

    private fun pintarMarcas(marcas: List<Boolean>) {
        envioMarcas.removeAllViews()
        // Más de 30 se agrupan: el ancho de la tarjeta no alcanza para una marca legible por cliente.
        val n = marcas.size
        val grupos = if (n <= 30) n else 30
        val porGrupo = if (n <= 30) 1 else (n + 29) / 30
        val siguiente = marcas.indexOfFirst { !it }
        for (g in 0 until grupos) {
            val desde = g * porGrupo
            val hasta = minOf(n, desde + porGrupo)
            if (desde >= hasta) break
            val enviada = (desde until hasta).all { marcas[it] }
            val esSiguiente = siguiente in desde until hasta
            val marca = View(ctx).apply {
                background = GradientDrawable().apply {
                    cornerRadius = Gala.dpF(ctx, 3f)
                    when {
                        enviada -> {
                            colors = intArrayOf(color(R.color.gala_oro_boton_arriba), color(R.color.gala_oro_boton_abajo))
                            orientation = GradientDrawable.Orientation.TOP_BOTTOM
                        }
                        esSiguiente -> setColor(Gala.tono(ctx, 0x80D9C08A))
                        else -> setColor(Gala.tono(ctx, 0x1AFFFFFF))
                    }
                }
            }
            val alto = if (enviada || esSiguiente) dp(26f) else dp(16f)
            envioMarcas.addView(marca, LinearLayout.LayoutParams(0, alto, 1f).apply {
                if (g > 0) marginStart = dp(3f)
            })
        }
    }

    // ── El gestor ────────────────────────────────────────────────────

    private fun idGestor(): String = try {
        FirebaseNativeBridge.gestorActivo().ifEmpty { PrefsNativas.texto("gestorActivo") }
    } catch (_: Throwable) { "" }

    private fun pintarGestor(ahora: Long) {
        val id = idGestor()
        val completo = (AjustesContrato.NOMBRE_GESTOR[id] ?: "").trim()
        val nombre = completo.split(Regex("\\s+")).firstOrNull().orEmpty()
        gestorNombre.text = completo.ifEmpty { "Sin gestor elegido" }
        gestorInicial.text = (nombre.ifEmpty { id }).firstOrNull { it.isLetter() }?.uppercaseChar()?.toString() ?: "?"
        gestorCartera.text = MenusGala.carteraDe(nombre)
        pintarConexion()

        val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo()
        val clientes = crudos?.size ?: 0
        val zonas = try {
            AjustesContrato.zonasDelNodo(FirebaseNativeBridge.nodo("zonas")?.valor).size
        } catch (_: Throwable) { 0 }
        val paraHoy = try {
            val lista = FirebaseNativeBridge.clientesParaEspejo()
            if (lista == null) 0 else {
                val c = HoyContrato.armar(lista, ahora)
                HoyGala.armar(c["cabecera"], c["secciones"], c["vacio"], emptyList<Any?>()) { null }.total
            }
        } catch (err: Throwable) {
            Traza.anota("AjustesGala.paraHoy", err)
            0
        }
        cifras.removeAllViews()
        for ((i, par) in MenusGala.cifrasGestor(clientes, zonas, paraHoy).withIndex()) {
            if (i > 0) {
                cifras.addView(View(ctx).apply { setBackgroundColor(Gala.tono(ctx, 0x12FFFFFF)) },
                    LinearLayout.LayoutParams(dp(1f), LinearLayout.LayoutParams.MATCH_PARENT))
            }
            val celda = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(16f), dp(12f), dp(14f), dp(12f))
                contentDescription = par.first + " " + par.second
            }
            celda.addView(TextView(ctx).apply {
                text = par.first
                typeface = Gala.serif(ctx)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 30f)
                setTextColor(cTinta)
                includeFontPadding = false
                maxLines = 1
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            })
            celda.addView(TextView(ctx).apply {
                text = par.second
                typeface = Gala.sans(ctx)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
                setTextColor(cTenue)
                maxLines = 1
                setPadding(0, dp(3f), 0, 0)
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            })
            cifras.addView(celda, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        }
    }

    private fun pintarConexion() {
        if (tabMensajes) return
        val con = try { FirebaseNativeBridge.estaConectado() } catch (_: Throwable) { false }
        gestorConexion.text = HoyGala.conexion(con)
        gestorPunto.background = ovalo(if (con) cSalvia else cAmbar)
    }

    // ── Las secciones y sus filas ────────────────────────────────────

    /** (fondo del cuadro, tinta del ícono, ícono) de cada fila, por su clave o su ícono. */
    private fun aspecto(clave: String, icono: String): Triple<Int, Int, Int> = when {
        clave == "sol" -> Triple(Gala.conAlfa(cAmbar, 0x1F), cAmbar, R.drawable.gala_ic_sol)
        // v558 · «Ocultar datos sensibles» (Gala.PRIVACIDAD): el ojo tachado.
        icono == Privado.ICONO -> Triple(Gala.conAlfa(cSalvia, 0x1F), cSalvia, R.drawable.gala_ic_ocultar)
        icono == "zonas" -> Triple(Gala.tono(ctx, 0x267FC8B8), Gala.tono(ctx, 0xFF7FC8B8), R.drawable.gala_ic_pin)
        icono == "avisos" -> Triple(Gala.tono(ctx, 0x1AD9C08A), cOro, R.drawable.gala_ic_campana)
        icono == "permisos" -> Triple(Gala.tono(ctx, 0x1AD9C08A), cOro, R.drawable.gala_ic_camara)
        icono == "memoria" -> Triple(Gala.tono(ctx, 0x1AD9C08A), cOro, R.drawable.gala_ic_memoria)
        icono == "cuenta" -> Triple(Gala.tono(ctx, 0x1AD9C08A), cOro, R.drawable.gala_ic_persona)
        icono == "gestor" -> Triple(Gala.tono(ctx, 0x1AD9C08A), cOro, R.drawable.gala_ic_cambiar)
        icono == "directo" -> Triple(Gala.tono(ctx, 0x1AD9C08A), cOro, R.drawable.gala_ic_telefono)
        icono == "responder" -> Triple(Gala.conAlfa(cLila, 0x24), cLila, R.drawable.gala_ic_responder)
        icono == "plantillas" -> Triple(Gala.conAlfa(cAcero, 0x1F), cAcero, R.drawable.gala_ic_plantillas)
        icono == "firma" -> Triple(Gala.conAlfa(cAmbar, 0x1F), cAmbar, R.drawable.gala_ic_firma)
        icono == "envio" -> Triple(Gala.tono(ctx, 0x1AD9C08A), cOro, R.drawable.gala_ic_llegar)
        // v520 · La agenda y WhatsApp: el globo de WhatsApp en el rojo de «Sin WhatsApp».
        icono == "agenda" -> GalaSinWhatsApp.rojo(ctx).let { Triple(Gala.conAlfa(it, 0x1F), it, R.drawable.gala_ic_whatsapp) }
        // v537 · La batería sin restricciones (GalaBateria): el ámbar de lo que conviene revisar.
        icono == BateriaApp.ICONO -> Triple(Gala.conAlfa(cAmbar, 0x1F), cAmbar, R.drawable.gala_ic_bateria)
        // v538 · Lo que grabó el Bluebird (GrabadoPaxNube): el oro de las demás filas de la app.
        icono == GrabadoraPax.ICONO -> Triple(Gala.tono(ctx, 0x1AD9C08A), cOro, R.drawable.gala_ic_grabado)
        // v541 · Los chats grabados de WhatsApp (GrabadoWhatsApp): el globo de WhatsApp en el oro de lo grabado.
        icono == GrabadoraWhatsApp.ICONO -> Triple(Gala.tono(ctx, 0x1AD9C08A), cOro, R.drawable.gala_ic_whatsapp)
        else -> Triple(Gala.tono(ctx, 0x0FFFFFFF), cTenue, R.drawable.gala_ic_info)
    }

    private fun pintarSecciones(elementos: JSONArray, saltar: JSONObject?) {
        secciones.removeAllViews()
        // Las filas que siguen a una sección forman un grupo de vidrio.
        var grupo: MutableList<JSONObject> = ArrayList()
        var tituloGrupo: String? = null
        fun cerrarGrupo() {
            if (grupo.isEmpty()) {
                tituloGrupo = null
                return
            }
            val bloque = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
            tituloGrupo?.let { t ->
                bloque.addView(TextView(ctx).apply {
                    text = t
                    setTextAppearance(R.style.TextAppearance_Gala_Rotulo)
                    letterSpacing = 0.22f
                    setPadding(dp(4f), dp(22f), dp(4f), dp(9f))
                })
            }
            for ((i, f) in grupo.withIndex()) bloque.addView(fila(f, i == 0, i == grupo.lastIndex))
            secciones.addView(bloque)
            grupo = ArrayList()
            tituloGrupo = null
        }
        for (i in 0 until elementos.length()) {
            val e = elementos.optJSONObject(i) ?: continue
            when (e.optString("tipo")) {
                "seccion" -> {
                    cerrarGrupo()
                    tituloGrupo = e.optString("titulo", "")
                }
                "fila" -> if (e !== saltar) grupo.add(e)
            }
        }
        cerrarGrupo()
    }

    private fun fila(e: JSONObject, primera: Boolean, ultima: Boolean): View {
        val v = inflador.inflate(R.layout.aj_gala_fila, secciones, false)
        val clave = e.optString("clave", "")
        val (fondo, tinta, icono) = aspecto(clave, e.optString("icono", ""))
        v.findViewById<View>(R.id.agfCuadro).background = GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, 13f)
            setColor(fondo)
        }
        v.findViewById<ImageView>(R.id.agfIcono).apply {
            setImageResource(icono)
            setColorFilter(tinta)
        }
        val tituloTxt = e.optString("titulo", "").ifBlank { "Sin título" }
        val subTxt = e.optString("sub", "")
        v.findViewById<TextView>(R.id.agfTitulo).text = tituloTxt
        v.findViewById<TextView>(R.id.agfSub).apply {
            text = subTxt
            visibility = if (subTxt.isBlank()) View.GONE else View.VISIBLE
            // La versión instalada se lee mejor en letra de máquina.
            if (clave == "version") typeface = Gala.mono(ctx)
        }
        val boton = e.optJSONObject("boton")
        val flecha = v.findViewById<View>(R.id.agfFlecha)
        val btn = v.findViewById<TextView>(R.id.agfBoton)
        val navega = e.optBoolean("navega", false) && boton == null
        flecha.visibility = if (navega) View.VISIBLE else View.GONE
        if (boton != null) {
            val claveBoton = boton.optString("clave", "")
            val col = when (claveBoton) {
                "memoriaVaciar", AgendaWhatsApp.CLAVE_QUITAR -> cRosa
                "solCambiar", AgendaWhatsApp.CLAVE_PERMITIR, AgendaWhatsApp.CLAVE_VOLVER, BateriaApp.CLAVE_PERMITIR,
                GrabadoraPax.CLAVE_COMPARTIR -> cOroClaro
                else -> cTinta
            }
            btn.visibility = View.VISIBLE
            btn.text = boton.optString("texto", "").ifBlank { "Abrir" }
            btn.setTextColor(col)
            btn.background = RippleDrawable(ColorStateList.valueOf(Gala.conAlfa(col, 0x29)),
                GradientDrawable().apply {
                    cornerRadius = Gala.dpF(ctx, 24f)
                    setColor(Gala.conAlfa(col, 0x0D))
                    setStroke(dp(1f), Gala.conAlfa(col, 0x66))
                }, null)
            btn.contentDescription = btn.text.toString() + ": " + tituloTxt
            val confirmarBoton = boton.optString("confirmar", "")
            btn.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                act.tocarFilaGala(claveBoton, confirmarBoton)
            }
        } else {
            btn.visibility = View.GONE
        }
        val tocable = clave.isNotBlank() && e.optBoolean("tocable", true) && boton == null
        v.background = if (tocable) GalaPiezas.renglon(ctx, primera, ultima) else GalaGrupo(ctx, primera, ultima)
        if (tocable) {
            val confirmar = e.optString("confirmar", "")
            v.isClickable = true
            v.isFocusable = true
            v.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                act.tocarFilaGala(clave, confirmar)
            }
        }
        v.contentDescription = tituloTxt + (if (subTxt.isBlank()) "" else ". $subTxt")
        return v
    }

    // ═════════════════════════════════════════════════════════════════
    // AL FRENTE
    // ═════════════════════════════════════════════════════════════════

    fun alReanudar() {
        alFrente = true
        FirebaseNativeBridge.alCambiarConexion = oyenteConexion
        pintarConexion()
        val ahora = System.currentTimeMillis()
        val tz = TimeZone.getDefault()
        if (tabMensajes && tabPintada != null) {
            // La hora del chip, al volver (no se pinta sola mientras la pantalla está a la vista).
            rotulo.text = rotuloFecha(ahora, tz)
            pintarHorario(ahora, tz)
            if (MenusGala.horario(ahora, tz).dentro) iniciarHalo() else pararHalo()
        }
        if (envio.visibility == View.VISIBLE) iniciarBrillo()
    }

    fun alPausar() {
        alFrente = false
        if (FirebaseNativeBridge.alCambiarConexion === oyenteConexion) FirebaseNativeBridge.alCambiarConexion = null
        pararHalo()
        pararBrillo()
    }

    private fun iniciarHalo() {
        if (animHalo != null) return
        animHalo = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 2400L
            repeatCount = ValueAnimator.INFINITE
            addUpdateListener {
                val f = it.animatedValue as Float
                val e = 1f + 1.6f * f
                horarioHalo.scaleX = e
                horarioHalo.scaleY = e
                horarioHalo.alpha = 0.8f * (1f - f)
            }
            start()
        }
    }

    private fun pararHalo() {
        animHalo?.cancel()
        animHalo = null
        horarioHalo.alpha = 0f
    }

    private fun iniciarBrillo() {
        if (animBrillo != null) return
        val curva = PathInterpolator(0.4f, 0f, 0.2f, 1f)
        animBrillo = ValueAnimator.ofFloat(0f, 1f).apply {
            startDelay = 2200L
            duration = 9000L
            repeatCount = ValueAnimator.INFINITE
            interpolator = LinearInterpolator()
            addUpdateListener {
                val f = it.animatedValue as Float
                val w = envioBrillo.width.toFloat()
                if (f < 0.26f && w > 0f) {
                    val t = curva.getInterpolation(f / 0.26f)
                    envioBrillo.visibility = View.VISIBLE
                    envioBrillo.translationX = -1.8f * w + (envio.width + 2.4f * w) * t
                } else {
                    envioBrillo.visibility = View.INVISIBLE
                }
            }
            start()
        }
    }

    private fun pararBrillo() {
        animBrillo?.cancel()
        animBrillo = null
        envioBrillo.visibility = View.INVISIBLE
    }
}
