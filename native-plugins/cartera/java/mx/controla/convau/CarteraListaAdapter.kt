package mx.controla.convau

import android.view.HapticFeedbackConstants
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.animation.DecelerateInterpolator
import android.widget.ImageView
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.RecyclerView
import androidx.transition.AutoTransition
import androidx.transition.TransitionManager
import com.google.android.material.button.MaterialButton
import com.google.android.material.progressindicator.CircularProgressIndicator

/**
 * Adapter de la lista de clientes de Cartera — usado en los dos
 * modos: "Por urgencia" (con onToggleZona no-nulo, encabezados
 * colapsables) y "Por zona" dentro de una zona ya elegida
 * (onToggleZona null, sin encabezados).
 *
 * Solo presenta lo que CarteraSheet.aplicarActualizacion() ya recibió
 * y parseó — no calcula orden, membresía, ni estado: eso viene
 * resuelto desde JS en cada snapshot (ver el contrato completo en
 * CarteraSheetPlugin.kt).
 *
 * ═══════════════════════════════════════════════════════════════════
 * LA FILA SE ABRE, Y SOLO UNA
 * ═══════════════════════════════════════════════════════════════════
 * La tarjeta rica enseñaba deuda, avance y cuatro acciones de TODOS,
 * y medía 190dp: tres clientes por pantalla. Ahora la fila colapsada
 * mide 48dp y enseña lo que sirve para elegir a quién; lo que sirve
 * para actuar aparece al tocarla.
 *
 * Solo una abierta a la vez. Con varias, la lista se convierte en un
 * acordeón donde perdiste el sitio: abres la cuarta y la primera
 * sigue empujando desde arriba.
 *
 * El cambio de alto lo anima TransitionManager sobre el RecyclerView
 * —no un ObjectAnimator sobre la vista— porque lo que se mueve no es
 * una vista: son todas las de abajo.
 */
class CarteraListaAdapter(
    private val onVerFicha: (ClienteCartera) -> Unit,
    private val onLlamar: (ClienteCartera) -> Unit,
    private val onWhatsapp: (ClienteCartera) -> Unit,
    private val onMenu: (ClienteCartera) -> Unit,
    private val onToggleZona: ((String) -> Unit)?,
    /**
     * v428: lo llama el toque en un renglón ANTES de abrirlo. Solo lo pasa
     * «Todos los clientes · A–Z», para cerrar el teclado: abierto, tapaba
     * Llamar y WhatsApp. Las colonias no lo pasan y quedan como estaban.
     */
    private val alTocarFila: (() -> Unit)? = null
) : RecyclerView.Adapter<RecyclerView.ViewHolder>() {

    private sealed class Fila {
        data class EncabezadoZona(val grupo: GrupoZona, val abierto: Boolean) : Fila()
        /**
         * v428: `renglon` trae el nombre y el «zona · número» YA resueltos
         * por CarteraTodos (lista A–Z). Null = el renglón de siempre de la
         * colonia. No es un subtipo nuevo: los `when` siguen exhaustivos.
         */
        data class Cliente(val c: ClienteCartera, val renglon: CarteraTodos.Renglon? = null) : Fila()
    }

    private companion object {
        const val TIPO_ENCABEZADO = 0
        const val TIPO_CLIENTE = 1

        /** Movimiento "notorio": se ve el recorrido sin estorbar. */
        const val MS_EXPANSION = 300L
        const val MS_ENTRADA = 260L
        const val MS_ESCALON = 35L
        const val ESCALONES_MAX = 8
    }

    private var grupos: List<GrupoZona> = emptyList()
    private var zonasAbiertas: Set<String> = emptySet()
    private var filas: List<Fila> = emptyList()
    private var lista: RecyclerView? = null

    /** Qué cliente tiene el panel abierto. Null = ninguno. */
    private var expandidoId: String? = null

    /**
     * Entrada escalonada. Se arma en cada tanda de datos —entrar a una
     * colonia, cambiar un filtro, teclear en la búsqueda— y se apaga
     * fila por fila: solo se anima la primera vez que cada posición
     * aparece, o al desplazar volvería a entrar lo ya visto.
     */
    private var entradaPendiente = false
    private var ultimaAnimada = -1

    override fun onAttachedToRecyclerView(recyclerView: RecyclerView) {
        super.onAttachedToRecyclerView(recyclerView)
        lista = recyclerView
    }

    override fun onDetachedFromRecyclerView(recyclerView: RecyclerView) {
        lista = null
        super.onDetachedFromRecyclerView(recyclerView)
    }

    fun actualizar(nuevosGrupos: List<GrupoZona>, nuevasZonasAbiertas: Set<String>) {
        grupos = nuevosGrupos
        zonasAbiertas = nuevasZonasAbiertas
        entradaPendiente = true
        ultimaAnimada = -1
        reconstruirFilas()
    }

    /**
     * v428 · «Todos los clientes · A–Z»: los renglones llegan ya ordenados
     * por CarteraTodos.ordenar, cada uno con su cliente. Aquí no se ordena
     * ni se filtra nada. `animar` solo al abrir la lista: con cada letra
     * de la búsqueda la entrada escalonada haría parpadear la lista.
     */
    fun actualizarTodos(items: List<Pair<ClienteCartera, CarteraTodos.Renglon>>, animar: Boolean) {
        grupos = emptyList()
        if (animar) {
            entradaPendiente = true
            ultimaAnimada = -1
        } else {
            entradaPendiente = false
        }
        filas = items.map { Fila.Cliente(it.first, it.second) }
        @Suppress("NotifyDataSetChanged")
        notifyDataSetChanged()
    }

    /** Solo cambia qué zonas están abiertas, sin esperar un nuevo
     *  snapshot de JS — el propio toque en el encabezado ya sabe qué
     *  cambió, no hace falta pedirle nada a nadie más. */
    fun actualizarZonasAbiertas(nuevasZonasAbiertas: Set<String>) {
        zonasAbiertas = nuevasZonasAbiertas
        reconstruirFilas()
    }

    private fun reconstruirFilas() {
        val nuevas = mutableListOf<Fila>()
        grupos.forEach { grupo ->
            if (onToggleZona != null) {
                val abierto = zonasAbiertas.contains(grupo.zonaKey)
                nuevas.add(Fila.EncabezadoZona(grupo, abierto))
                if (abierto) grupo.clientes.forEach { nuevas.add(Fila.Cliente(it)) }
            } else {
                grupo.clientes.forEach { nuevas.add(Fila.Cliente(it)) }
            }
        }
        filas = nuevas
        // Igual criterio que antes: el volumen real de una cartera
        // (decenas de clientes, no miles) hace que notifyDataSetChanged()
        // sea instantáneo, y evita un DiffUtil mal calculado sobre un
        // estado que JS ya recalculó por completo en cada snapshot.
        @Suppress("NotifyDataSetChanged")
        notifyDataSetChanged()
    }

    override fun getItemCount(): Int = filas.size

    override fun getItemViewType(position: Int): Int = when (filas[position]) {
        is Fila.EncabezadoZona -> TIPO_ENCABEZADO
        is Fila.Cliente -> TIPO_CLIENTE
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
        val inflater = LayoutInflater.from(parent.context)
        return if (viewType == TIPO_ENCABEZADO) {
            EncabezadoViewHolder(inflater.inflate(R.layout.cr_fila_zona_acordeon, parent, false))
        } else {
            ClienteViewHolder(inflater.inflate(R.layout.cr_fila_cliente, parent, false))
        }
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
        when (val fila = filas[position]) {
            is Fila.EncabezadoZona -> (holder as EncabezadoViewHolder).bind(fila.grupo, fila.abierto)
            is Fila.Cliente -> {
                (holder as ClienteViewHolder).bind(fila.c, fila.renglon)
                animarEntradaSiToca(holder.itemView, position)
            }
        }
    }

    private fun animarEntradaSiToca(v: View, position: Int) {
        if (!entradaPendiente || position > 11 || position <= ultimaAnimada) return
        ultimaAnimada = position
        val d = v.resources.displayMetrics.density
        v.alpha = 0f
        v.translationY = 18f * d
        v.animate()
            .alpha(1f).translationY(0f)
            .setStartDelay(minOf(position, ESCALONES_MAX) * MS_ESCALON)
            .setDuration(MS_ENTRADA)
            .setInterpolator(DecelerateInterpolator())
            .start()
    }

    /** Abre una fila y cierra la que estuviera abierta. */
    private fun alternar(clienteId: String) {
        val anterior = expandidoId
        expandidoId = if (anterior == clienteId) null else clienteId
        lista?.let {
            TransitionManager.beginDelayedTransition(
                it, AutoTransition().setDuration(MS_EXPANSION)
            )
        }
        posicionDe(anterior)?.let { notifyItemChanged(it) }
        posicionDe(expandidoId)?.let { notifyItemChanged(it) }
    }

    private fun posicionDe(clienteId: String?): Int? {
        if (clienteId == null) return null
        val i = filas.indexOfFirst { it is Fila.Cliente && it.c.clienteId == clienteId }
        return if (i >= 0) i else null
    }

    inner class EncabezadoViewHolder(v: View) : RecyclerView.ViewHolder(v) {
        private val titulo = v.findViewById<TextView>(R.id.filaZonaTitulo)
        private val conteo = v.findViewById<TextView>(R.id.filaZonaConteo)
        private val chevron = v.findViewById<ImageView>(R.id.filaZonaChevron)

        fun bind(grupo: GrupoZona, abierto: Boolean) {
            titulo.text = grupo.zonaTitulo
            conteo.text = grupo.total.toString()
            conteo.backgroundTintList = android.content.res.ColorStateList.valueOf(
                ContextCompat.getColor(
                    itemView.context,
                    if (grupo.hasVencidos) R.color.cau_peligro else R.color.cau_info
                )
            )
            chevron.rotation = if (abierto) 90f else 0f
            itemView.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                onToggleZona?.invoke(grupo.zonaKey)
            }
        }
    }

    inner class ClienteViewHolder(v: View) : RecyclerView.ViewHolder(v) {
        private val cabecera = v.findViewById<View>(R.id.crFilaCabecera)
        private val foto = v.findViewById<ImageView>(R.id.crFilaFoto)
        private val nombre = v.findViewById<TextView>(R.id.crFilaNombre)
        private val meta = v.findViewById<TextView>(R.id.crFilaMeta)
        private val chevron = v.findViewById<ImageView>(R.id.crFilaChevron)
        private val panel = v.findViewById<View>(R.id.crFilaPanel)
        private val fotoPanel = v.findViewById<ImageView>(R.id.crFilaFotoPanel)
        private val deuda = v.findViewById<TextView>(R.id.crFilaDeuda)
        private val badge = v.findViewById<TextView>(R.id.crFilaBadge)
        private val anillo = v.findViewById<CircularProgressIndicator>(R.id.crFilaAnillo)
        private val anilloTexto = v.findViewById<TextView>(R.id.crFilaAnilloTexto)
        private val telefono = v.findViewById<TextView>(R.id.crFilaTelefono)
        private val btnLlamar = v.findViewById<MaterialButton>(R.id.crFilaBtnLlamar)
        private val btnWhatsapp = v.findViewById<MaterialButton>(R.id.crFilaBtnWhatsapp)
        private val btnMenu = v.findViewById<MaterialButton>(R.id.crFilaBtnMenu)
        private val btnFicha = v.findViewById<MaterialButton>(R.id.crFilaBtnFicha)

        fun bind(c: ClienteCartera, renglon: CarteraTodos.Renglon? = null) {
            val abierta = expandidoId == c.clienteId
            itemView.alpha = if (c.esEcoZona) 0.55f else 1f

            nombre.text = renglon?.nombre ?: c.nombre
            nombre.setTextColor(ContextCompat.getColor(itemView.context, colorDeNombre(c)))

            if (renglon != null) {
                // v428 · Todos A–Z: fuera de su colonia lo indispensable es
                // la zona; el número confirma una búsqueda por número. Ya
                // viene resuelto («Sin zona» incluido) y nunca vacío.
                meta.text = renglon.meta
            } else {
                // El renglón de abajo dice lo que sirve para ELEGIR: quién
                // es, cuándo le toca y dónde vive. El aviso de GPS va
                // delante porque al final se lo come el recorte.
                val aviso = if (c.sinGps) "⚠ " else ""
                val domicilio = if (c.domicilio.isBlank()) "Sin domicilio" else c.domicilio
                meta.text = aviso + listOf(c.numCliente, c.diaPago, domicilio)
                    .filter { it.isNotBlank() }
                    .joinToString(" · ")
            }

            chevron.rotation = if (abierta) 90f else 0f
            panel.visibility = if (abierta) View.VISIBLE else View.GONE

            aplicarFoto(c)
            if (abierta) llenarPanel(c)

            cabecera.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                alTocarFila?.invoke()
                alternar(c.clienteId)
            }
        }

        /** Mismo criterio que badge(e) en JS, pero en el nombre: sin
         *  píldora en la fila colapsada, el color del nombre es la
         *  única señal — y nunca va solo, siempre lleva el nombre. */
        private fun colorDeNombre(c: ClienteCartera): Int = when {
            c.estado == "vencido" -> R.color.cau_peligro
            c.estado == "liquidado" -> R.color.cau_exito
            else -> R.color.cau_on_surface
        }

        private fun llenarPanel(c: ClienteCartera) {
            val esRuta = c.tipo == "ruta"
            if (esRuta) {
                deuda.text = "—"
                anillo.visibility = View.INVISIBLE
                anilloTexto.visibility = View.INVISIBLE
            } else {
                deuda.text = formatearMonto(c.deudaTotal)
                anillo.visibility = View.VISIBLE
                anilloTexto.visibility = View.VISIBLE
                val pct = if (c.numeroPagos > 0) {
                    (c.pagosRealizados * 100 / c.numeroPagos).coerceIn(0, 100)
                } else 0
                anillo.setProgressCompat(pct, true)
                anilloTexto.text = "$pct%"
                anillo.setIndicatorColor(
                    ContextCompat.getColor(itemView.context, colorPorPorcentaje(pct))
                )
            }

            aplicarBadge(c)

            val hayTelefono = c.telefono.isNotBlank()
            telefono.visibility = if (hayTelefono) View.VISIBLE else View.GONE
            telefono.text = c.telefono
            btnLlamar.isEnabled = hayTelefono
            btnWhatsapp.isEnabled = hayTelefono
            btnLlamar.alpha = if (hayTelefono) 1f else 0.4f
            btnWhatsapp.alpha = if (hayTelefono) 1f else 0.4f

            btnLlamar.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                onLlamar(c)
            }
            btnWhatsapp.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                onWhatsapp(c)
            }
            btnMenu.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                onMenu(c)
            }
            btnFicha.setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                onVerFicha(c)
            }
        }

        /**
         * Badge TONAL: fondo apagado y tinta clara del mismo tono, con
         * los pares container/onContainer que la paleta ya define.
         *
         * Antes era texto blanco sobre el color pleno: sobre el rojo
         * daba 3.1:1, por debajo del 4.5:1 que el propio tema exige —
         * es el mismo problema que ya se corrigió en cau_on_peligro.
         */
        private fun aplicarBadge(c: ClienteCartera) {
            val (texto, fondo, tinta) = when {
                c.esNoContactable ->
                    Triple("No contactable", R.color.cau_primary_container, R.color.cau_on_primary_container)
                c.estado == "vencido" ->
                    Triple("Vencido", R.color.cau_error_container, R.color.cau_on_error_container)
                c.estado == "liquidado" ->
                    Triple("Liquidado", R.color.cau_tertiary_container, R.color.cau_on_tertiary_container)
                c.estado == "ruta" ->
                    Triple("Ruta", R.color.cau_secondary_container, R.color.cau_on_secondary_container)
                else -> Triple("", 0, 0)
            }
            if (texto.isBlank()) {
                badge.visibility = View.GONE
                return
            }
            badge.visibility = View.VISIBLE
            badge.text = texto
            badge.backgroundTintList = android.content.res.ColorStateList.valueOf(
                ContextCompat.getColor(itemView.context, fondo)
            )
            badge.setTextColor(ContextCompat.getColor(itemView.context, tinta))
        }

        /**
         * Miniatura ya en memoria del lado JS (window.fotoMini, ver
         * fotos-cliente.js) — llega como dataURL completo. Se extrae
         * solo la parte base64 antes de decodificar, porque
         * BitmapFactory espera bytes puros.
         *
         * Si no hay foto no se dibuja nada, tampoco iniciales: un
         * avatar inventado ocupaba sitio sin decir nada que el nombre
         * no dijera ya. Sin hueco reservado, el nombre pega a la
         * izquierda.
         */
        private fun aplicarFoto(c: ClienteCartera) {
            val dataUrl = c.fotoMiniDataUrl
            if (dataUrl.isBlank()) {
                foto.visibility = View.GONE
                fotoPanel.visibility = View.GONE
                return
            }
            val bitmap = try {
                val base64 = dataUrl.substringAfter(",", dataUrl)
                val bytes = android.util.Base64.decode(base64, android.util.Base64.DEFAULT)
                android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            } catch (_: Exception) {
                null
            }
            if (bitmap == null) {
                // Decodificación fallida en silencio (dataUrl corrupto o
                // formato inesperado): se cae a fila sin foto.
                foto.visibility = View.GONE
                fotoPanel.visibility = View.GONE
                return
            }
            foto.setImageBitmap(bitmap)
            foto.visibility = View.VISIBLE
            fotoPanel.setImageBitmap(bitmap)
            fotoPanel.visibility = View.VISIBLE
        }
    }
}

/** Mismo criterio que pcolor(pct) ya calcula en JS: rojo bajo,
 *  ámbar medio, verde alto — los 3 niveles de salud de pago. */
fun colorPorPorcentaje(pct: Int): Int = when {
    pct < 34 -> R.color.cau_peligro
    pct < 67 -> R.color.cau_atencion
    else -> R.color.cau_exito
}

/**
 * Mismo criterio que _iniciales() ya calcula en JS: hasta 2 letras.
 *
 * La fila de cliente ya no las pinta —sin foto real no se dibuja
 * nada—, pero la función se queda: es de paquete, cualquier pantalla
 * puede estar llamándola sin dejar rastro visible, y borrarla es
 * exactamente lo que rompió la compilación con formatearMonto en la
 * v187 (ver CarteraFormato.kt).
 */
fun inicialesDe(nombre: String): String {
    val palabras = nombre.trim().split(Regex("\\s+")).filter { it.isNotBlank() }
    return when {
        palabras.isEmpty() -> "?"
        palabras.size == 1 -> palabras[0].take(1).uppercase()
        else -> (palabras[0].take(1) + palabras[1].take(1)).uppercase()
    }
}

/** Paleta fija y determinista por nombre de zona — mismo criterio que
 *  _colorZona(z) ya calcula en JS: un color estable por zona, no
 *  aleatorio en cada render. Se conserva por la misma razón que
 *  inicialesDe(). */
fun colorDeZona(zona: String): Int {
    val paleta = listOf(
        0xFFFF7845.toInt(), 0xFF3B82F6.toInt(), 0xFF10B981.toInt(),
        0xFFF59E0B.toInt(), 0xFF8B5CF6.toInt(), 0xFFEC4899.toInt(),
        0xFF14B8A6.toInt(), 0xFFEF4444.toInt()
    )
    if (zona.isBlank()) return 0xFF8A93A0.toInt()
    val indice = zona.sumOf { it.code }.mod(paleta.size)
    return paleta[indice]
}
