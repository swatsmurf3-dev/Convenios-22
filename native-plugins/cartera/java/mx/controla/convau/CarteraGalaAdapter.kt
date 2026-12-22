package mx.controla.convau

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.InsetDrawable
import android.graphics.drawable.LayerDrawable
import android.graphics.drawable.RippleDrawable
import android.text.SpannableString
import android.text.Spanned
import android.text.TextPaint
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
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
    /** v445 · La marca de hoy del cliente (Gala.MARCAS_HOY): vista, escrito o WhatsApp. */
    private val marca: (ClientesGala.Cli) -> MarcasHoy.Estado = { MarcasHoy.NADA },
    /** v454 · true en la pestaña «Escritos hoy»: cada Escrito dice cuándo toca el seguimiento. */
    private val conSeguimiento: () -> Boolean = { false },
    /** v458 · «SIN DEUDA · hasta mié 14» si está marcado sin deuda (Gala.SIN_DEUDA); null si no. */
    private val sinDeuda: (ClientesGala.Cli) -> String? = { null },
    /** v469 · Una línea propia del filtro («Hace 4 días»), después de la marca de hoy; null = ninguna. */
    private val nota: (ClientesGala.Cli) -> MarcasHoy.Linea? = { null },
    /** v479 · El botón «Quitar a todos los de hoy» del pie de «Escribir hoy» (Gala.ESCRIBIR_MANANA). */
    private val alQuitarTodos: () -> Unit = {},
    /** v499 · Lo del banco en la tercera línea (Gala.CIFRAS_EN_RENGLON); null = sin cifras. */
    private val cifras: (ClientesGala.Cli) -> FichaConsulta.Renglon? = { null },
    /** v509 · Sus cifras siguen al día (Gala.ACTUALIZADOS, Actualizado); null = no. */
    private val actualizado: (ClientesGala.Cli) -> Actualizado.Marca? = { null },
    /** v520 · No tiene WhatsApp (Gala.AGENDA_WHATSAPP, AgendaWhatsApp): el renglón en rojo con «SIN WHATSAPP». */
    private val sinWhatsApp: (ClientesGala.Cli) -> Boolean = { false },
    /**
     * v551 · El % de su campaña, en su línea (Gala.CAMPANA_EN_LISTA, CampanasZona.enLista); null = sin línea.
     * En qué lista va lo decide CarteraGala (solo en la de una zona).
     */
    private val campana: (ClientesGala.Cli) -> CampanasZona.EnLista? = { null },
    /** v555 · Su nivel de abonos con gestor (Gala.ABONOS_EN_LISTA, AbonosGestor.de); null = ninguno. */
    private val abono: (ClientesGala.Cli) -> AbonosGestor.Abonos? = { null },
    /** v555 · Su último abono del banco (AbonosGestor.ultimoAbono), para el renglón nuevo; null = ninguno. */
    private val ultimoAbono: (ClientesGala.Cli) -> AbonosGestor.Ultimo? = { null },
    /** v558 · «Ocultar datos sensibles» encendida (Gala.PRIVACIDAD): ni la semana de mensajes. */
    private val privado: () -> Boolean = { false },
) : RecyclerView.Adapter<RecyclerView.ViewHolder>() {

    private companion object {
        const val TIPO_GRUPO = 0
        const val TIPO_RENGLON = 1
        const val TIPO_PIE = 2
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
    /** v445 · Posición de cada cabecera → «4 de 15 escritos» (solo las que tienen alguno). */
    private var cuentas: Map<Int, String> = emptyMap()
    /** v445 · El cliente de «Aquí ibas» (la lista se reabrió desde «Donde ibas»). */
    var marcado: String? = null
        set(v) { field = v; repintar() }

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
        contar()
        @Suppress("NotifyDataSetChanged")
        notifyDataSetChanged()
    }

    /** Repinta sin animar (llegó un dato nuevo: un cobro, un mensaje). */
    fun repintar() {
        entradaPendiente = false
        contar()
        @Suppress("NotifyDataSetChanged")
        notifyDataSetChanged()
    }

    private fun contar() {
        if (!Gala.MARCAS_HOY) { cuentas = emptyMap(); return }
        val out = HashMap<Int, String>()
        for ((pos, hn) in MarcasHoy.hechosPorGrupo(items) { marca(it).hecho }) {
            MarcasHoy.cuentaGrupo(hn.first, hn.second)?.let { out[pos] = it }
        }
        cuentas = out
    }

    /** v445 · «4 de 15 escritos» de la cabecera en `pos` (o null). */
    fun cuentaDe(pos: Int): String? = cuentas[pos]

    fun item(pos: Int): ClientesGala.Item? = items.getOrNull(pos)

    fun derecha(): Float = derechaDp

    fun guia(): List<String> = guia

    /**
     * La posición de la cabecera del grupo al que pertenece `pos` (o −1).
     * v479 · Un pie («Quitar a todos los de hoy») cierra el grupo de arriba:
     * sobre él no se queda pegada la cabecera de la última zona.
     */
    fun cabezaDe(pos: Int): Int {
        var i = pos.coerceAtMost(items.size - 1)
        while (i >= 0) {
            when (items[i]) {
                is ClientesGala.Item.Grupo -> return i
                is ClientesGala.Item.Pie -> return -1
                is ClientesGala.Item.Renglon -> i--
            }
        }
        return -1
    }

    /** La siguiente cabecera (o pie, que también cierra el grupo) después de `pos` (o −1). */
    fun siguienteCabeza(pos: Int): Int {
        for (i in (pos + 1) until items.size) if (items[i] !is ClientesGala.Item.Renglon) return i
        return -1
    }

    override fun getItemCount(): Int = items.size

    override fun getItemViewType(position: Int): Int = when (items[position]) {
        is ClientesGala.Item.Grupo -> TIPO_GRUPO
        is ClientesGala.Item.Renglon -> TIPO_RENGLON
        is ClientesGala.Item.Pie -> TIPO_PIE
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
        val inf = LayoutInflater.from(parent.context)
        return when (viewType) {
            TIPO_GRUPO -> Cabeza(inf.inflate(R.layout.cr_gala_cabeza, parent, false))
            TIPO_PIE -> PieVista(TextView(parent.context).apply {
                layoutParams = RecyclerView.LayoutParams(RecyclerView.LayoutParams.MATCH_PARENT, RecyclerView.LayoutParams.WRAP_CONTENT)
            })
            else -> Fila(inf.inflate(R.layout.cr_gala_fila, parent, false))
        }
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
        when (val it = items[position]) {
            is ClientesGala.Item.Grupo -> {
                pintarCabeza(holder.itemView, it, guia, derechaDp, cuentas[position])
                GalaMov.quieta(holder.itemView)
            }
            is ClientesGala.Item.Pie -> {
                (holder as PieVista).pintar(it)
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

    /**
     * v555 · El color del renglón ya resuelto, como lo pinta GalaGrupo: el vidrio sobre el fondo de la
     * pantalla y encima el tinte de su marca (`tinte`, con su alfa; null sin marca). Es el del aro de la
     * insignia. En Modo Sol, los recursos ya traen los suyos.
     */
    private fun fondoDelRenglon(ctx: Context, tinte: Int?): Int {
        val base = encima(ContextCompat.getColor(ctx, R.color.gala_vidrio), ContextCompat.getColor(ctx, R.color.gala_fondo))
        return if (tinte == null) base else encima(tinte, base)
    }

    /** `arriba` (con su alfa) sobre `abajo` (opaco). */
    private fun encima(arriba: Int, abajo: Int): Int {
        val a = Color.alpha(arriba) / 255f
        fun canal(x: Int, y: Int): Int = Math.round(x * a + y * (1f - a))
        return Color.rgb(canal(Color.red(arriba), Color.red(abajo)), canal(Color.green(arriba), Color.green(abajo)),
            canal(Color.blue(arriba), Color.blue(abajo)))
    }

    /**
     * v479 · El pie de «Escribir hoy»: la línea de los ya escritos (la
     * palomita, tenue) o el botón «Quitar a todos los de hoy» (borde rosa,
     * 52 dp, el bote). Lo que dicen, ClientesGala.armar.
     */
    inner class PieVista(private val tv: TextView) : RecyclerView.ViewHolder(tv) {
        fun pintar(p: ClientesGala.Item.Pie) {
            val ctx = tv.context
            val lp = tv.layoutParams as? RecyclerView.LayoutParams
                ?: RecyclerView.LayoutParams(RecyclerView.LayoutParams.MATCH_PARENT, RecyclerView.LayoutParams.WRAP_CONTENT)
            lp.marginStart = Gala.dp(ctx, 20f)
            lp.marginEnd = Gala.dp(ctx, derechaDp)
            lp.topMargin = Gala.dp(ctx, if (p.boton) 10f else 4f)
            lp.bottomMargin = Gala.dp(ctx, if (p.boton) 22f else 8f)
            tv.layoutParams = lp
            tv.contentDescription = p.leer
            if (p.boton) {
                val rosa = ContextCompat.getColor(ctx, R.color.gala_rosa)
                tv.setTextAppearance(R.style.TextAppearance_Gala_Texto)
                tv.typeface = Gala.sansSemi(ctx)
                tv.setTextColor(rosa)
                tv.text = GalaEscribir.conIcono(ctx, p.texto, R.drawable.gala_ic_basura, rosa)
                tv.gravity = Gravity.CENTER
                tv.minHeight = Gala.dp(ctx, 52f)
                tv.setPadding(Gala.dp(ctx, 16f), Gala.dp(ctx, 10f), Gala.dp(ctx, 16f), Gala.dp(ctx, 10f))
                tv.background = RippleDrawable(ColorStateList.valueOf(Gala.conAlfa(rosa, 0x33)), GradientDrawable().apply {
                    cornerRadius = Gala.dpF(ctx, 26f)
                    setStroke(Gala.dp(ctx, 1.5f), Gala.conAlfa(rosa, 0x99))
                }, null)
                tv.isClickable = true
                tv.isFocusable = true
                tv.setOnClickListener {
                    it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                    alQuitarTodos()
                }
            } else {
                val salvia = ContextCompat.getColor(ctx, R.color.gala_salvia)
                tv.setTextAppearance(R.style.TextAppearance_Gala_Nota)
                tv.text = GalaEscribir.conIcono(ctx, p.texto, R.drawable.gala_ic_palomita, salvia, 15f)
                tv.gravity = Gravity.CENTER_VERTICAL or Gravity.START
                tv.minHeight = 0
                tv.setPadding(Gala.dp(ctx, 4f), Gala.dp(ctx, 4f), 0, Gala.dp(ctx, 4f))
                tv.background = null
                tv.setOnClickListener(null)
                tv.isClickable = false
                tv.isFocusable = false
            }
        }
    }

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
        /** El vidrio puesto: primera, última y el color de su marca (v509; null = sin marca). */
        private var forma: Triple<Boolean, Boolean, Int?>? = null
        /** v499 · La tercera línea: la marca a la izquierda y lo del banco a la derecha. */
        private val tercera = v.findViewById<View>(R.id.crgfTercera)
        private val cifrasVista = v.findViewById<TextView>(R.id.crgfCifras)
        /** v551 · El % de su campaña, debajo de todo (Gala.CAMPANA_EN_LISTA). */
        private val campanaVista = v.findViewById<TextView>(R.id.crgfCampana)
        /** v555 · La insignia «$», el requerido y los días (Gala.ABONOS_EN_LISTA), y las dos líneas de arriba. */
        private val insignia = v.findViewById<TextView>(R.id.crgfInsignia)
        private val joyaCaja = v.findViewById<View>(R.id.crgfJoyaCaja)
        private val requerido = v.findViewById<TextView>(R.id.crgfRequerido)
        private val diasVista = v.findViewById<TextView>(R.id.crgfDias)
        private val linea1 = nombre.parent as LinearLayout
        private val linea2 = numero.parent as LinearLayout

        init {
            // v499 · La marca baja a la tercera línea y el número queda solo, completo
            // (Gala.CIFRAS_EN_RENGLON). En su caja, la marca se recorta si no cabe; lo
            // del banco, a su derecha, no.
            if (Gala.CIFRAS_EN_RENGLON) {
                (mensaje.parent as? ViewGroup)?.removeView(mensaje)
                v.findViewById<android.widget.FrameLayout>(R.id.crgfNotaCaja).addView(mensaje,
                    android.widget.FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.START or Gravity.CENTER_VERTICAL))
                mensaje.ellipsize = android.text.TextUtils.TruncateAt.END
                val alto = Gala.dp(v.context, 9f)
                v.setPaddingRelative(v.paddingStart, alto, v.paddingEnd, alto)
                cifrasVista.typeface = Gala.sansSemi(v.context)
            }
            // v555 · Sus letras no cambian de un renglón a otro.
            requerido.typeface = Gala.serif(v.context)
            diasVista.typeface = Gala.sansSemi(v.context)
            insignia.typeface = Gala.sansNegrita(v.context)
            insignia.text = "$"
        }

        fun pintar(r: ClientesGala.Item.Renglon) {
            val ctx = fila.context
            val lp = fila.layoutParams as ViewGroup.MarginLayoutParams
            lp.marginStart = Gala.dp(ctx, 20f)
            lp.marginEnd = Gala.dp(ctx, derechaDp)
            lp.bottomMargin = if (r.ultima) Gala.dp(ctx, 10f) else 0
            fila.layoutParams = lp

            val c = r.cli
            // v458 · Sin deuda. v509 · Actualizado: sus cifras siguen al día (Gala.ACTUALIZADOS);
            // «Sin deuda» manda, y un liquidado no se marca (sus cifras no se enseñan).
            val sd = if (Gala.SIN_DEUDA) sinDeuda(c) else null
            val act = if (Gala.ACTUALIZADOS && sd == null && c.estado != "liquidado") actualizado(c) else null
            // v520 · Sin WhatsApp (Gala.AGENDA_WHATSAPP): el rojo gana sobre el oro y el turquesa.
            val sw = Gala.AGENDA_WHATSAPP && sinWhatsApp(c)
            val tono = when {
                sw -> GalaSinWhatsApp.rojo(ctx)
                !Gala.ACTUALIZADOS -> null
                sd != null -> GalaSinDeuda.turquesa(ctx)
                act != null -> GalaActualizado.oro(ctx)
                else -> null
            }
            val tinte = when {
                sw -> GalaSinWhatsApp.TINTE
                sd != null -> GalaActualizado.TINTE_TURQUESA
                else -> GalaActualizado.TINTE_ORO
            }
            val f = Triple(r.primera, r.ultima, tono)
            if (forma != f) {
                // v509 · Marcado: el vidrio teñido con la barra a la izquierda, de la misma forma.
                fila.background = if (tono == null) GalaPiezas.renglon(ctx, r.primera, r.ultima)
                else GalaPiezas.renglon(ctx, r.primera, r.ultima, tono, tinte)
                forma = f
            }
            // v555 · La insignia «$» de quién abona con gestor (Gala.ABONOS_EN_LISTA), en todas las listas; un
            // liquidado no. El aro, del color del renglón (con el tinte de su marca, si lleva).
            val ab = if (Gala.ABONOS_EN_LISTA && c.estado != "liquidado") abono(c) else null
            pintarInsignia(ab, tono?.let { Gala.conAlfa(it, tinte) })
            // v555 · El renglón nuevo: en la lista de una zona y en las que van por zona (las que no llevan la
            // zona en la primera línea), el requerido arriba, los días debajo y, a la derecha de la tercera
            // línea, quién abona con gestor. En las demás, el de la v554 con la insignia.
            val nueva = Gala.ABONOS_EN_LISTA && Gala.CIFRAS_EN_RENGLON && !r.verZona

            // El «eco» de un No contactable: está en su zona original, apagado.
            // v445 · Se apaga lo de adentro, no el renglón: la entrada y GalaMov.quieta
            // le regresan el alfa 1 a la vista entera (el eco nunca se veía apagado).
            var alfa = if (c.eco) 0.55f else 1f
            if (tono != null && !sw) {
                // v509 · La palomita en lugar de las iniciales: oro (actualizado) o turquesa (sin deuda).
                // v520 · Sin WhatsApp no lleva palomita: las iniciales de siempre.
                GalaActualizado.joya(joya, tono, if (sd != null) GalaSinDeuda.letra(ctx) else GalaActualizado.sobreOro(ctx))
            } else {
                joya.text = GalaPiezas.iniciales(r.nombre)
                val sinZona = GalaJoyas.esSinZona(c.zonaKey) || r.zona == ClientesGala.SIN_ZONA_TEXTO
                GalaPiezas.joya(joya, GalaJoyas.color(ctx, if (sinZona) null else r.zona), sinZona)
            }
            nombre.text = r.nombre

            when {
                r.etiqueta == "VENCIDO" -> etiquetar(ContextCompat.getColor(ctx, R.color.gala_rosa), r.etiqueta)
                r.etiqueta == "LIQUIDADO" -> etiquetar(ContextCompat.getColor(ctx, R.color.gala_salvia), r.etiqueta)
                // v479 · Los de antes en «Escribir hoy»: «DE AYER», «DEL LUN 13» (EscribirManana.etiqueta), en fucsia.
                r.etiqueta == "DE AYER" || r.etiqueta.startsWith("DEL ") -> etiquetar(GalaEscribir.fucsia(ctx), r.etiqueta)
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
            val hoy = if (Gala.MARCAS_HOY) marca(c) else MarcasHoy.NADA
            val tz = java.util.TimeZone.getDefault()
            // v458 · Sin deuda: la etiqueta turquesa manda sobre la marca y el renglón no se apaga.
            GalaSinDeuda.limpiar(mensaje)
            // v454 · Con su seguimiento en «Escritos hoy» (Gala.TOCA_SEGUIMIENTO).
            val linea = MarcasHoy.linea(hoy, System.currentTimeMillis(), tz, Gala.TOCA_SEGUIMIENTO && conSeguimiento())
            val textoHoy = linea?.leer ?: MarcasHoy.texto(hoy, tz)
            val notaDe = nota(c)
            // v499 · Lo del banco a la derecha de la tercera línea. Con «Sin deuda» vigente
            // o liquidado no: lo del banco ya no es lo que debe.
            val cf = if (Gala.CIFRAS_EN_RENGLON && sd == null && c.estado != "liquidado") cifras(c) else null
            // v551 · El % de su campaña (Gala.CAMPANA_EN_LISTA). Como lo del banco: con «Sin deuda» vigente o
            // liquidado, no.
            val cz = if (Gala.CAMPANA_EN_LISTA && sd == null && c.estado != "liquidado") campana(c) else null
            // v555 · Lo de la derecha del renglón nuevo (AbonosGestor.derecha): las cifras viejas, su nivel o su
            // último abono. Como lo del banco: con «Sin deuda» vigente o liquidado, nada.
            val vivo = sd == null && c.estado != "liquidado"
            val ult = if (nueva && vivo && cf?.aviso == null && ab == null) ultimoAbono(c) else null
            val der = if (nueva && vivo) AbonosGestor.derecha(cf, ab, ult) else null
            pintarArriba(cf, nueva)
            if (!nueva) {
                // v555 · Lo del banco con su letra y su color de siempre antes de medirlo (pintarActualizado):
                // el renglón reciclado pudo venir del nuevo (pintarDerecha).
                cifrasVista.typeface = Gala.sansSemi(ctx)
                cifrasVista.setTextColor(ContextCompat.getColor(ctx, R.color.gala_tinta))
            }
            var deActualizado = false
            val oculto = privado()
            if (oculto) {
                puntos.visibility = View.GONE
                mensaje.visibility = View.GONE
            } else if (sw) {
                // v520 · «SIN WHATSAPP» manda sobre todo lo de la tercera línea: el rojo nunca va solo.
                puntos.visibility = View.GONE
                GalaSinWhatsApp.etiqueta(mensaje)
            } else if (sd != null) {
                puntos.visibility = View.GONE
                GalaSinDeuda.etiqueta(mensaje, sd)
            } else if (Gala.MARCAS_HOY && textoHoy != null) {
                // v445 · La marca de hoy manda sobre el día del último mensaje.
                puntos.visibility = View.GONE
                if (linea != null) GalaMarca.pintar(mensaje, linea) else pintarMarca(hoy.tipo, textoHoy)
                // Escrito: el renglón se apaga (como las zonas terminadas en Hoy).
                // v454 · Menos cuando toca el seguimiento: falta hacer algo.
                if (hoy.hecho && !c.eco && linea?.toca != true) alfa = 0.5f
            } else if (notaDe != null) {
                // v469 · «Para volver a escribir»: cuándo fue su último intento.
                puntos.visibility = View.GONE
                GalaMarca.pintar(mensaje, notaDe)
            } else if (act != null) {
                // v509 · «ACTUALIZADO · hasta mié 18» (sin el día si no cabe junto a lo del banco).
                // v555 · En el renglón nuevo la forma se decide con lo de la derecha, abajo.
                puntos.visibility = View.GONE
                deActualizado = true
                if (nueva) GalaActualizado.etiqueta(mensaje, act.etiqueta) else pintarActualizado(act, cf)
            } else if (Gala.MENSAJE_EN_TEXTO) {
                puntos.visibility = View.GONE
                pintarMensaje(dias)
            } else {
                mensaje.visibility = View.GONE
                puntos.visibility = View.VISIBLE
                puntos.ponerDias(dias, texto)
            }

            // TalkBack lee el renglón entero de una vez, con lo que dicen la
            // etiqueta y los puntos (el color nunca va solo).
            val aqui = Gala.MARCAS_HOY && marcado != null && marcado == c.clienteId
            // v445 · «Aquí ibas»: el contorno de oro del renglón al que se volvió.
            // v509 · Con Gala.ACTUALIZADOS el turquesa de «Sin deuda» ya va en el vidrio (con su barra).
            fila.foreground = if (aqui) GradientDrawable().apply {
                cornerRadius = Gala.dpF(ctx, 16f)
                setStroke(Gala.dp(ctx, 2f), ContextCompat.getColor(ctx, R.color.gala_oro))
            } else if (sd != null && !Gala.ACTUALIZADOS && !sw) GalaSinDeuda.tinte(ctx, 16f) else null
            if (nueva) {
                // v555 · Lo de la derecha nunca se recorta: va largo si cabe junto a lo de la izquierda en su forma
                // más corta («ACTUALIZADO» sin su día); luego «ACTUALIZADO · hasta mié 18» si aún cabe.
                val cabe = anchoTercera().toFloat()
                val sep = Gala.dpF(ctx, 8f)
                val izq = when {
                    mensaje.visibility != View.VISIBLE -> 0f
                    deActualizado -> GalaActualizado.ancho(mensaje, Actualizado.CORTA)
                    else -> GalaActualizado.ancho(mensaje, mensaje.text.toString())
                }
                val derAncho = pintarDerecha(der, izq, sep, cabe)
                if (deActualizado && act != null &&
                    GalaActualizado.ancho(mensaje, act.etiqueta) + (if (der == null) 0f else derAncho + sep) > cabe) {
                    mensaje.text = Actualizado.CORTA
                }
            } else {
                pintarCifras(cf)
            }
            if (Gala.CIFRAS_EN_RENGLON) {
                tercera.visibility = if (mensaje.visibility == View.VISIBLE || cifrasVista.visibility == View.VISIBLE)
                    View.VISIBLE else View.GONE
            }
            // v555 · El número y los días en su línea base (los puntos de la semana no tienen).
            linea2.gravity = if (nueva && puntos.visibility != View.VISIBLE) Gravity.TOP else Gravity.CENTER_VERTICAL
            pintarCampana(cz)
            // v509 · «actualizado hasta el miércoles 18» aunque la etiqueta no salga (va la marca de hoy).
            // v551 · Y el % de su campaña, después de lo del banco.
            fila.contentDescription = listOf(
                if (aqui) "Aquí ibas" else "", r.nombre, "número " + r.numero, r.zona, r.etiqueta.lowercase(),
                if (sw) AgendaWhatsApp.LEER else "",
                sd?.lowercase() ?: textoHoy ?: notaDe?.leer ?: "", act?.leer ?: "", cf?.leer ?: "",
                // v555 · Su nivel (la insignia) y, si es lo que se ve, su último abono.
                ab?.let { AbonosGestor.texto(it).leer } ?: "", if (der != null) ult?.leer ?: "" else "",
                cz?.leer ?: "", if (oculto) "" else texto
            ).filter { it.isNotBlank() }.joinToString(", ")
            fila.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                alTocar(c)
            }
            pintarWhats(c, r.nombre, sw)
            val g = fila as ViewGroup
            for (i in 0 until g.childCount) {
                val h = g.getChildAt(i)
                if (h === joyaCaja) {
                    // v555 · La caja de la joya no se apaga entera: con alfa, Android la dibuja en una capa
                    // recortada a sus 38 dp y la insignia, que sale de la caja, se cortaba. Se apagan sus hijas.
                    h.alpha = 1f
                    joya.alpha = alfa
                    insignia.alpha = alfa
                } else h.alpha = alfa
            }
        }

        /**
         * v509 · «ACTUALIZADO · hasta mié 18» en oro (GalaActualizado). Si no cabe junto a lo del
         * banco, «ACTUALIZADO»: así no se recorta ni la etiqueta ni las cifras.
         */
        private fun pintarActualizado(a: Actualizado.Marca, cf: FichaConsulta.Renglon?) {
            GalaActualizado.etiqueta(mensaje, a.etiqueta)
            // Sin la tercera línea la etiqueta comparte renglón con el número: la corta.
            if (!Gala.CIFRAS_EN_RENGLON) {
                mensaje.text = Actualizado.CORTA
                return
            }
            val ctx = fila.context
            val cifrasAncho = if (cf == null) 0f
            else cifrasVista.paint.measureText(cf.cifras + (cf.aviso?.let { " · $it" } ?: "")) + Gala.dp(ctx, 8f)
            if (GalaActualizado.ancho(mensaje, a.etiqueta) + cifrasAncho > anchoTercera()) mensaje.text = Actualizado.CORTA
        }

        /**
         * v509 · Lo ancho de la tercera línea (px): la lista menos los márgenes del renglón, su
         * relleno, la joya y el botón de WhatsApp (los de cr_gala_fila.xml). Antes de ponerse en
         * la lista, del ancho de la pantalla (la lista va de orilla a orilla).
         */
        private fun anchoTercera(): Int {
            val ctx = fila.context
            val padre = fila.parent as? View
            val lista = if (padre != null && padre.width > 0) padre.width - padre.paddingLeft - padre.paddingRight
            else ctx.resources.displayMetrics.widthPixels
            val whatsAncho = if (Gala.WHATSAPP_EN_RENGLON) Gala.dp(ctx, 48f + 4f) else 0
            return lista - Gala.dp(ctx, 20f) - Gala.dp(ctx, derechaDp) - fila.paddingStart - fila.paddingEnd -
                Gala.dp(ctx, 38f + 12f) - whatsAncho
        }

        /** v499 · «$1,250 · 23 días» en tinta y, si no son recientes, « · hace 9 d» en ámbar (el texto lo dice). */
        private fun pintarCifras(cf: FichaConsulta.Renglon?) {
            if (cf == null) {
                cifrasVista.visibility = View.GONE
                return
            }
            cifrasVista.visibility = View.VISIBLE
            val aviso = cf.aviso
            if (aviso == null) {
                cifrasVista.text = cf.cifras
                return
            }
            val s = android.text.SpannableString(cf.cifras + " · " + aviso)
            s.setSpan(android.text.style.ForegroundColorSpan(ContextCompat.getColor(cifrasVista.context, R.color.gala_ambar)),
                cf.cifras.length, s.length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            cifrasVista.text = s
        }

        /**
         * v555 · El requerido junto al nombre y los días junto al número, en el renglón nuevo; en los demás,
         * nada. La primera línea va por su línea base (el requerido en serif junto al nombre).
         */
        private fun pintarArriba(cf: FichaConsulta.Renglon?, nueva: Boolean) {
            val req = if (nueva) cf?.requerido else null
            val dias = if (nueva) cf?.dias else null
            requerido.text = req ?: ""
            requerido.visibility = if (req != null) View.VISIBLE else View.GONE
            diasVista.text = dias ?: ""
            diasVista.visibility = if (dias != null) View.VISIBLE else View.GONE
            linea1.gravity = if (nueva) Gravity.TOP else Gravity.CENTER_VERTICAL
        }

        /**
         * v555 · Lo de la derecha de la tercera línea en el renglón nuevo (AbonosGestor.derecha), en la forma
         * que cabe junto a lo de la izquierda (`izq`, ya en su forma más corta; 0 sin nada). Nunca se recorta.
         * «Te abonó…» en salvia; «Abonó 5 veces» en tinta y « con gestor» en secundario; su último abono en
         * tenue (en rosa si es viejo); las cifras viejas en ámbar. Devuelve lo que mide (px).
         */
        private fun pintarDerecha(d: AbonosGestor.Derecha?, izq: Float, sep: Float, cabe: Float): Float {
            if (d == null) {
                cifrasVista.visibility = View.GONE
                return 0f
            }
            val ctx = cifrasVista.context
            val sans = Gala.sans(ctx)
            val semi = Gala.sansSemi(ctx)
            val p = TextPaint(cifrasVista.paint)
            fun mide(tf: Typeface, s: String): Float {
                p.typeface = tf
                return p.measureText(s)
            }
            fun medir(s: String): Float = when (d.tono) {
                AbonosGestor.Tono.GESTOR ->
                    if (s.startsWith(d.corto)) mide(semi, d.corto) + mide(sans, s.substring(d.corto.length)) else mide(semi, s)
                AbonosGestor.Tono.TUYO -> mide(semi, s)
                AbonosGestor.Tono.AVISO, AbonosGestor.Tono.RECIENTE, AbonosGestor.Tono.VIEJO -> mide(sans, s)
            }
            val t = AbonosGestor.forma(d, izq, sep, cabe) { medir(it) }
            fun color(id: Int) = ContextCompat.getColor(ctx, id)
            cifrasVista.visibility = View.VISIBLE
            when (d.tono) {
                AbonosGestor.Tono.GESTOR -> {
                    cifrasVista.typeface = sans
                    cifrasVista.setTextColor(color(R.color.gala_secundario))
                    val s = SpannableString(t)
                    s.setSpan(FuenteSpanGala(semi, color(R.color.gala_tinta)), 0, minOf(d.corto.length, t.length),
                        Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                    cifrasVista.text = s
                }
                AbonosGestor.Tono.TUYO -> pintarDerechaCon(t, semi, color(R.color.gala_salvia))
                AbonosGestor.Tono.RECIENTE -> pintarDerechaCon(t, sans, color(R.color.gala_tenue))
                AbonosGestor.Tono.VIEJO -> pintarDerechaCon(t, sans, color(R.color.gala_rosa))
                AbonosGestor.Tono.AVISO -> pintarDerechaCon(t, sans, color(R.color.gala_ambar))
            }
            return medir(t)
        }

        private fun pintarDerechaCon(t: String, letra: Typeface, color: Int) {
            cifrasVista.typeface = letra
            cifrasVista.setTextColor(color)
            cifrasVista.text = t
        }

        /**
         * v555 · La insignia «$» (Gala.ABONOS_EN_LISTA): salvia sólida (te abona seguido), aro salvia (te abonó
         * una vez) o secundario sólida (seguido con otros gestores). Por fuera, un aro de 2 dp del color del
         * renglón (`tinte`: el de su marca, si lleva) la separa de la joya.
         */
        private fun pintarInsignia(a: AbonosGestor.Abonos?, tinte: Int?) {
            if (a == null) {
                insignia.visibility = View.GONE
                return
            }
            val ctx = insignia.context
            val fondoFila = fondoDelRenglon(ctx, tinte)
            val salvia = ContextCompat.getColor(ctx, R.color.gala_salvia)
            val oscura = ContextCompat.getColor(ctx, R.color.gala_fondo)
            val circulo = GradientDrawable().apply { shape = GradientDrawable.OVAL }
            val letra = when (a.nivel) {
                AbonosGestor.Nivel.TE_ABONA -> {
                    circulo.setColor(salvia)
                    oscura
                }
                AbonosGestor.Nivel.TE_ABONO_UNA_VEZ -> {
                    circulo.setColor(fondoFila)
                    circulo.setStroke(Gala.dp(ctx, 1.5f), salvia)
                    salvia
                }
                AbonosGestor.Nivel.CON_GESTOR -> {
                    circulo.setColor(ContextCompat.getColor(ctx, R.color.gala_secundario))
                    oscura
                }
            }
            val aro = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(fondoFila)
            }
            insignia.background = LayerDrawable(arrayOf(aro, InsetDrawable(circulo, Gala.dp(ctx, 2f))))
            insignia.setTextColor(letra)
            insignia.visibility = View.VISIBLE
        }

        /**
         * v551 · «Campaña: 57 % abajo de su sugerido» en oro, debajo de todo. Si no cabe (un teléfono angosto o la
         * letra grande), «Campaña: 57 % abajo», como «ACTUALIZADO» sin su día: así el % nunca se recorta.
         */
        private fun pintarCampana(e: CampanasZona.EnLista?) {
            if (e == null) {
                campanaVista.visibility = View.GONE
                return
            }
            campanaVista.visibility = View.VISIBLE
            campanaVista.text = if (campanaVista.paint.measureText(e.texto) <= anchoTercera()) e.texto else e.corto
        }

        /** v442 · El botón de WhatsApp (GalaWhatsApp), en el mismo lugar en todos los renglones. */
        private fun pintarWhats(c: ClientesGala.Cli, nombre: String, sinWhatsApp: Boolean) {
            if (!Gala.WHATSAPP_EN_RENGLON) {
                whats.visibility = View.GONE
                return
            }
            whats.visibility = View.VISIBLE
            // v520 · En rojo si no tiene WhatsApp (la etiqueta va en el mismo renglón).
            GalaWhatsApp.vestir(whats, whatsIcono, !ClientesGala.sinTelefono(c), nombre, sinWhatsApp) { alWhatsApp(c) }
        }

        /**
         * v445 · La marca de hoy con su hora: Escrito (palomita, oro),
         * WhatsApp (su ícono, salvia) o Vista (el ojo, tenue).
         */
        private fun pintarMarca(tipo: MarcasHoy.Tipo?, texto: String) {
            val ctx = mensaje.context
            mensaje.visibility = View.VISIBLE
            mensaje.text = texto
            val (color, icono) = when (tipo) {
                MarcasHoy.Tipo.ESCRITO -> R.color.gala_oro_claro to R.drawable.gala_ic_palomita
                // v452 · En gris, como la vista: abrirlo no es mandarle.
                MarcasHoy.Tipo.WHATSAPP -> R.color.gala_tenue to R.drawable.gala_ic_whatsapp
                else -> R.color.gala_tenue to R.drawable.gala_ic_ojo
            }
            val c = ContextCompat.getColor(ctx, color)
            mensaje.setTextColor(c)
            mensaje.typeface = Gala.sansSemi(ctx)
            ContextCompat.getDrawable(ctx, icono)?.mutate()?.let {
                val lado = Gala.dp(ctx, 13f)
                it.setBounds(0, 0, lado, lado)
                it.setTint(c)
                mensaje.setCompoundDrawablesRelative(it, null, null, null)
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
fun pintarCabeza(v: View, g: ClientesGala.Item.Grupo, guia: List<String>, derechaDp: Float, escritos: String? = null) {
    val ctx = v.context
    val titulo = v.findViewById<TextView>(R.id.crgcTitulo)
    val cuenta = v.findViewById<TextView>(R.id.crgcCuenta)
    val joya = v.findViewById<View>(R.id.crgcJoya)
    val semana = v.findViewById<GalaSemana>(R.id.crgcGuia)
    v.setPaddingRelative(Gala.dp(ctx, 24f), 0, Gala.dp(ctx, derechaDp + 15f), Gala.dp(ctx, 7f))
    titulo.text = g.titulo
    // v445 · «15 clientes · 4 de 15 escritos»: en el mismo renglón, sin gastar alto.
    cuenta.text = if (escritos == null) g.cuenta else g.cuenta + " · " + escritos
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
