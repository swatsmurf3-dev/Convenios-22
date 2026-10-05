package mx.controla.convau

import android.content.res.ColorStateList
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.util.TypedValue
import android.view.HapticFeedbackConstants
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.RecyclerView

/**
 * La lista de Clientes en Gala (v433): cabeceras de grupo y renglones,
 * tal como los arma ClientesGala.armar. Aquí no se ordena, no se filtra ni
 * se decide nada: se pinta cada Item.
 *
 * El vidrio de un grupo lo pone cada renglón con su pedazo (GalaGrupo:
 * esquinas arriba en el primero, abajo en el último) y el hueco entre
 * grupos es el margen de abajo del último renglón.
 *
 * Mil renglones no pesan: RecyclerView recicla, y los siete puntos de la
 * semana son una sola vista (GalaSemana).
 */
class CarteraGalaAdapter(
    private val alTocar: (ClientesGala.Cli) -> Unit,
    private val semana: (ClientesGala.Cli) -> BooleanArray,
    private val textoSemana: (BooleanArray) -> String,
    /** v442 · El día del último mensaje («hoy», «ayer», «jue»; null = ninguno). */
    private val diaDelUltimoMensaje: (BooleanArray) -> String?,
    /** v442 · WhatsApp directo desde el renglón (Gala.WHATSAPP_EN_RENGLON). */
    private val alWhatsApp: (ClientesGala.Cli) -> Unit,
) : RecyclerView.Adapter<RecyclerView.ViewHolder>() {

    private companion object {
        const val TIPO_GRUPO = 0
        const val TIPO_RENGLON = 1
        /** Cuántos renglones entran escalonados al abrir la lista. */
        const val ENTRADA_MAX = 10
    }

    private var items: List<ClientesGala.Item> = emptyList()
    /** Para cada posición: qué número de renglón es (−1 en las cabeceras). */
    private var ordenRenglon = IntArray(0)
    private var guia: List<String> = List(7) { "" }
    private var derechaDp = 20f
    private var entradaPendiente = false
    private val yaEntraron = HashSet<Int>()

    /**
     * Pone una lista nueva. `animar` solo al abrirla: con cada letra de la
     * búsqueda la entrada escalonada haría parpadear la lista.
     */
    fun poner(nuevos: List<ClientesGala.Item>, guiaDias: List<String>, conIndice: Boolean, animar: Boolean) {
        items = nuevos
        guia = guiaDias
        derechaDp = if (conIndice) 36f else 20f
        val orden = IntArray(nuevos.size)
        var n = 0
        for ((i, it) in nuevos.withIndex()) orden[i] = if (it is ClientesGala.Item.Renglon) n++ else -1
        ordenRenglon = orden
        entradaPendiente = animar
        yaEntraron.clear()
        @Suppress("NotifyDataSetChanged")
        notifyDataSetChanged()
    }

    /** Repinta sin animar (llegó un dato nuevo: un cobro, un mensaje). */
    fun repintar() {
        entradaPendiente = false
        @Suppress("NotifyDataSetChanged")
        notifyDataSetChanged()
    }

    fun item(pos: Int): ClientesGala.Item? = items.getOrNull(pos)

    fun derecha(): Float = derechaDp

    fun guia(): List<String> = guia

    /** La posición de la cabecera del grupo al que pertenece `pos` (o −1). */
    fun cabezaDe(pos: Int): Int {
        var i = pos.coerceAtMost(items.size - 1)
        while (i >= 0) {
            if (items[i] is ClientesGala.Item.Grupo) return i
            i--
        }
        return -1
    }

    /** La siguiente cabecera después de `pos` (o −1). */
    fun siguienteCabeza(pos: Int): Int {
        for (i in (pos + 1) until items.size) if (items[i] is ClientesGala.Item.Grupo) return i
        return -1
    }

    override fun getItemCount(): Int = items.size

    override fun getItemViewType(position: Int): Int = when (items[position]) {
        is ClientesGala.Item.Grupo -> TIPO_GRUPO
        is ClientesGala.Item.Renglon -> TIPO_RENGLON
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
        val inf = LayoutInflater.from(parent.context)
        return if (viewType == TIPO_GRUPO) Cabeza(inf.inflate(R.layout.cr_gala_cabeza, parent, false))
        else Fila(inf.inflate(R.layout.cr_gala_fila, parent, false))
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
        when (val it = items[position]) {
            is ClientesGala.Item.Grupo -> {
                pintarCabeza(holder.itemView, it, guia, derechaDp)
                GalaMov.quieta(holder.itemView)
            }
            is ClientesGala.Item.Renglon -> {
                (holder as Fila).pintar(it)
                val n = ordenRenglon.getOrElse(position) { -1 }
                if (entradaPendiente && n in 0 until ENTRADA_MAX && yaEntraron.add(n)) {
                    GalaMov.subir(holder.itemView, 200L + n * 40L, 18f, 560L)
                } else {
                    GalaMov.quieta(holder.itemView)
                }
            }
        }
    }

    inner class Cabeza(v: View) : RecyclerView.ViewHolder(v)

    inner class Fila(v: View) : RecyclerView.ViewHolder(v) {
        private val fila = v
        private val joya = v.findViewById<TextView>(R.id.crgfJoya)
        private val nombre = v.findViewById<TextView>(R.id.crgfNombre)
        private val etiqueta = v.findViewById<TextView>(R.id.crgfEtiqueta)
        private val zona = v.findViewById<TextView>(R.id.crgfZona)
        private val numero = v.findViewById<TextView>(R.id.crgfNumero)
        private val puntos = v.findViewById<GalaSemana>(R.id.crgfSemana)
        private val mensaje = v.findViewById<TextView>(R.id.crgfMensaje)
        private val whats = v.findViewById<View>(R.id.crgfWhats)
        private val whatsIcono = v.findViewById<android.widget.ImageView>(R.id.crgfWhatsIcono)
        private var forma: Pair<Boolean, Boolean>? = null

        fun pintar(r: ClientesGala.Item.Renglon) {
            val ctx = fila.context
            val lp = fila.layoutParams as ViewGroup.MarginLayoutParams
            lp.marginStart = Gala.dp(ctx, 20f)
            lp.marginEnd = Gala.dp(ctx, derechaDp)
            lp.bottomMargin = if (r.ultima) Gala.dp(ctx, 10f) else 0
            fila.layoutParams = lp
            val f = r.primera to r.ultima
            if (forma != f) {
                fila.background = GalaPiezas.renglon(ctx, r.primera, r.ultima)
                forma = f
            }

            val c = r.cli
            // El «eco» de un No contactable: está en su zona original, apagado.
            fila.alpha = if (c.eco) 0.55f else 1f
            joya.text = GalaPiezas.iniciales(r.nombre)
            val sinZona = GalaJoyas.esSinZona(c.zonaKey) || r.zona == ClientesGala.SIN_ZONA_TEXTO
            GalaPiezas.joya(joya, GalaJoyas.color(ctx, if (sinZona) null else r.zona), sinZona)
            nombre.text = r.nombre

            when (r.etiqueta) {
                "VENCIDO" -> etiquetar(ContextCompat.getColor(ctx, R.color.gala_rosa), r.etiqueta)
                "LIQUIDADO" -> etiquetar(ContextCompat.getColor(ctx, R.color.gala_salvia), r.etiqueta)
                else -> etiqueta.visibility = View.GONE
            }
            if (r.verZona) {
                zona.visibility = View.VISIBLE
                zona.text = r.zona
            } else {
                zona.visibility = View.GONE
            }
            numero.text = r.numero
            numero.setTextColor(ContextCompat.getColor(ctx,
                if (r.numero == ClientesGala.SIN_NUMERO) R.color.gala_apagado else R.color.gala_tinta_numero))

            val dias = semana(c)
            val texto = textoSemana(dias)
            if (Gala.MENSAJE_EN_TEXTO) {
                puntos.visibility = View.GONE
                pintarMensaje(dias)
            } else {
                mensaje.visibility = View.GONE
                puntos.visibility = View.VISIBLE
                puntos.ponerDias(dias, texto)
            }

            // TalkBack lee el renglón entero de una vez, con lo que dicen la
            // etiqueta y los puntos (el color nunca va solo).
            fila.contentDescription = listOf(
                r.nombre, "número " + r.numero, r.zona, r.etiqueta.lowercase(), texto
            ).filter { it.isNotBlank() }.joinToString(", ")
            fila.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                alTocar(c)
            }
            pintarWhats(c, r.nombre)
        }

        /**
         * v442 · El botón de WhatsApp: vidrio con el ícono en salvia; sin
         * teléfono de 10 dígitos, punteado y apagado, y tocarlo dice por
         * qué (la puerta). Mismo lugar en todos los renglones.
         */
        private fun pintarWhats(c: ClientesGala.Cli, nombre: String) {
            if (!Gala.WHATSAPP_EN_RENGLON) {
                whats.visibility = View.GONE
                return
            }
            val ctx = whats.context
            whats.visibility = View.VISIBLE
            val conTel = !ClientesGala.sinTelefono(c)
            val salvia = ContextCompat.getColor(ctx, R.color.gala_salvia)
            whatsIcono.background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                if (conTel) {
                    setColor(Gala.conAlfa(salvia, 0x1F))
                    setStroke(Gala.dp(ctx, 1f), Gala.conAlfa(salvia, 0x8C))
                } else {
                    setColor(0)
                    setStroke(Gala.dp(ctx, 1f), ContextCompat.getColor(ctx, R.color.gala_borde_fuerte), Gala.dpF(ctx, 3f), Gala.dpF(ctx, 3f))
                }
            }
            whatsIcono.setColorFilter(if (conTel) salvia else ContextCompat.getColor(ctx, R.color.gala_apagado))
            whats.background = RippleDrawable(
                ColorStateList.valueOf(Gala.conAlfa(salvia, 0x33)), null,
                GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(ContextCompat.getColor(ctx, R.color.gala_tinta)) }
            )
            whats.contentDescription = if (conTel) "WhatsApp a $nombre" else "WhatsApp a $nombre: sin teléfono de 10 dígitos"
            whats.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                alWhatsApp(c)
            }
        }

        /**
         * v442 · El globo en oro y el día del último mensaje («hoy», «ayer»,
         * «jue»): lo que antes decía el punto relleno. Sin mensaje en la
         * semana, nada (la frase va a TalkBack en el renglón).
         */
        private fun pintarMensaje(dias: BooleanArray) {
            val ctx = mensaje.context
            val dia = diaDelUltimoMensaje(dias)
            if (dia == null) {
                mensaje.visibility = View.GONE
                return
            }
            mensaje.visibility = View.VISIBLE
            mensaje.text = dia
            val color = ContextCompat.getColor(ctx, R.color.gala_oro_claro)
            mensaje.setTextColor(color)
            mensaje.typeface = Gala.sansSemi(ctx)
            ContextCompat.getDrawable(ctx, R.drawable.gala_ic_mensaje)?.mutate()?.let {
                val lado = Gala.dp(ctx, 13f)
                it.setBounds(0, 0, lado, lado)
                it.setTint(color)
                mensaje.setCompoundDrawablesRelative(it, null, null, null)
            }
        }

        private fun etiquetar(color: Int, texto: String) {
            val ctx = etiqueta.context
            etiqueta.visibility = View.VISIBLE
            etiqueta.text = texto
            etiqueta.setTextColor(color)
            etiqueta.background = GradientDrawable().apply {
                cornerRadius = Gala.dpF(ctx, 10f)
                setColor(Gala.conAlfa(color, 0x14))
                setStroke(Gala.dp(ctx, 1f), Gala.conAlfa(color, 0x8C))
            }
        }
    }
}

/**
 * Pinta una cabecera de grupo (en la lista y en la que se queda pegada
 * arriba): la letra en serif, la zona con su joya o el rótulo, la cuenta y
 * la guía de los siete días alineada con la columna de puntos.
 */
fun pintarCabeza(v: View, g: ClientesGala.Item.Grupo, guia: List<String>, derechaDp: Float) {
    val ctx = v.context
    val titulo = v.findViewById<TextView>(R.id.crgcTitulo)
    val cuenta = v.findViewById<TextView>(R.id.crgcCuenta)
    val joya = v.findViewById<View>(R.id.crgcJoya)
    val semana = v.findViewById<GalaSemana>(R.id.crgcGuia)
    v.setPaddingRelative(Gala.dp(ctx, 24f), 0, Gala.dp(ctx, derechaDp + 15f), Gala.dp(ctx, 7f))
    titulo.text = g.titulo
    cuenta.text = g.cuenta
    when (g.tipo) {
        ClientesGala.Cabeza.LETRA -> {
            titulo.typeface = Gala.serif(ctx)
            titulo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 27f)
            titulo.letterSpacing = 0f
            titulo.isAllCaps = false
            titulo.setTextColor(ContextCompat.getColor(ctx, R.color.gala_tinta))
            joya.visibility = View.GONE
        }
        ClientesGala.Cabeza.ZONA -> {
            titulo.typeface = Gala.sansSemi(ctx)
            titulo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            titulo.letterSpacing = 0f
            titulo.isAllCaps = false
            titulo.setTextColor(ContextCompat.getColor(ctx, R.color.gala_tinta))
            joya.visibility = View.VISIBLE
            val sin = GalaJoyas.esSinZona(g.zonaKey)
            joya.background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(GalaJoyas.color(ctx, if (sin) null else g.titulo))
            }
        }
        ClientesGala.Cabeza.TEXTO -> {
            titulo.typeface = Gala.sansNegrita(ctx)
            titulo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f)
            titulo.letterSpacing = 0.18f
            titulo.isAllCaps = true
            titulo.setTextColor(ContextCompat.getColor(ctx, R.color.gala_tenue))
            joya.visibility = View.GONE
        }
    }
    // v442 · Sin puntos en los renglones, la guía de los días sobra.
    if (Gala.MENSAJE_EN_TEXTO) {
        semana.visibility = View.GONE
    } else {
        semana.visibility = View.VISIBLE
        semana.ponerGuia(guia)
    }
    v.contentDescription = g.titulo + ", " + g.cuenta
}
