package mx.controla.convau

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.button.MaterialButton
import com.google.android.material.progressindicator.CircularProgressIndicator

/**
 * Adapter de la lista de clientes de Cartera — usado en los dos
 * modos: "Por urgencia" (con onToggleZona no-nulo, encabezados
 * colapsables) y "Por zona" dentro de una zona ya elegida
 * (onToggleZona null, sin encabezados, solo las tarjetas de esa zona).
 *
 * Solo presenta lo que CarteraSheet.aplicarActualizacion() ya recibió
 * y parseó — no calcula orden, membresía, ni estado: eso viene
 * resuelto desde JS en cada snapshot (ver el contrato completo en
 * CarteraSheetPlugin.kt).
 */
class CarteraListaAdapter(
    private val onVerFicha: (ClienteCartera) -> Unit,
    private val onLlamar: (ClienteCartera) -> Unit,
    private val onWhatsapp: (ClienteCartera) -> Unit,
    private val onMenu: (ClienteCartera) -> Unit,
    private val onToggleZona: ((String) -> Unit)?
) : RecyclerView.Adapter<RecyclerView.ViewHolder>() {

    private sealed class Fila {
        data class EncabezadoZona(val grupo: GrupoZona, val abierto: Boolean) : Fila()
        data class Cliente(val c: ClienteCartera) : Fila()
    }

    private companion object {
        const val TIPO_ENCABEZADO = 0
        const val TIPO_CLIENTE = 1
    }

    private var grupos: List<GrupoZona> = emptyList()
    private var zonasAbiertas: Set<String> = emptySet()
    private var filas: List<Fila> = emptyList()

    fun actualizar(nuevosGrupos: List<GrupoZona>, nuevasZonasAbiertas: Set<String>) {
        grupos = nuevosGrupos
        zonasAbiertas = nuevasZonasAbiertas
        reconstruirFilas()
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
                // Modo urgencia: cada zona es un acordeón — mismo
                // criterio que _zonaAcc() en el HTML.
                val abierto = zonasAbiertas.contains(grupo.zonaKey)
                nuevas.add(Fila.EncabezadoZona(grupo, abierto))
                if (abierto) grupo.clientes.forEach { nuevas.add(Fila.Cliente(it)) }
            } else {
                // Modo zona: ya se está dentro de una sola zona elegida
                // desde el mosaico — sin encabezado, solo las tarjetas.
                grupo.clientes.forEach { nuevas.add(Fila.Cliente(it)) }
            }
        }
        filas = nuevas
        // Igual criterio que RutaListaAdapter: el volumen real de una
        // cartera (decenas de clientes, no miles) hace que
        // notifyDataSetChanged() sea instantáneo, y evita el riesgo de
        // un DiffUtil mal calculado sobre un estado que JS ya
        // recalculó por completo en cada snapshot.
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
            is Fila.Cliente -> (holder as ClienteViewHolder).bind(fila.c)
        }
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
            // El chevron ya arranca rotado 90° en el XML (apuntando
            // hacia abajo, "colapsado"); al abrir gira a 0° (apuntando
            // a la derecha visualmente invertido) — en realidad el
            // criterio visual real es más simple: 0° = cerrado (apunta
            // a la derecha), 90° = abierto (apunta hacia abajo), igual
            // que el ::marker nativo de <details> en HTML.
            chevron.rotation = if (abierto) 90f else 0f
            itemView.setOnClickListener { onToggleZona?.invoke(grupo.zonaKey) }
        }
    }

    inner class ClienteViewHolder(v: View) : RecyclerView.ViewHolder(v) {
        private val nombre = v.findViewById<TextView>(R.id.crTarjetaNombre)
        private val badge = v.findViewById<TextView>(R.id.crTarjetaBadge)
        private val domicilio = v.findViewById<TextView>(R.id.crTarjetaDomicilio)
        private val telefono = v.findViewById<TextView>(R.id.crTarjetaTelefono)
        private val btnLlamar = v.findViewById<MaterialButton>(R.id.crTarjetaBtnLlamar)
        private val meta = v.findViewById<TextView>(R.id.crTarjetaMeta)
        private val deuda = v.findViewById<TextView>(R.id.crTarjetaDeuda)
        private val btnWhatsapp = v.findViewById<View>(R.id.crTarjetaBtnWhatsapp)
        private val anillo = v.findViewById<CircularProgressIndicator>(R.id.crTarjetaAnillo)
        private val anilloTexto = v.findViewById<TextView>(R.id.crTarjetaAnilloTexto)
        private val btnMenu = v.findViewById<MaterialButton>(R.id.crTarjetaBtnMenu)
        private val iniciales = v.findViewById<TextView>(R.id.crTarjetaIniciales)
        private val foto = v.findViewById<android.widget.ImageView>(R.id.crTarjetaFoto)

        fun bind(c: ClienteCartera) {
            nombre.text = c.nombre
            nombre.alpha = if (c.esEcoZona) 0.55f else 1f
            itemView.alpha = if (c.esEcoZona) 0.55f else 1f

            aplicarBadge(c)

            domicilio.text = if (c.domicilio.isBlank()) "Sin domicilio" else c.domicilio
            val avisoGps = if (c.sinGps) "  ⚠ sin GPS" else ""
            domicilio.text = "${domicilio.text}$avisoGps"

            val esRuta = c.tipo == "ruta"
            val telVisible = c.telefono.isNotBlank()
            telefono.visibility = if (telVisible) View.VISIBLE else View.GONE
            btnLlamar.visibility = if (telVisible) View.VISIBLE else View.GONE
            telefono.text = c.telefono
            btnLlamar.setOnClickListener { onLlamar(c) }
            btnWhatsapp.setOnClickListener { onWhatsapp(c) }
            btnWhatsapp.visibility = if (telVisible) View.VISIBLE else View.GONE

            val tipoTexto = if (c.tipo == "convenio") "Convenio" else if (esRuta) "Ruta" else ""
            meta.text = listOf(c.numCliente, tipoTexto, c.diaPago)
                .filter { it.isNotBlank() }
                .joinToString(" · ")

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
                anillo.setProgressCompat(pct, false)
                anilloTexto.text = "$pct%"
                val colorAnillo = colorPorPorcentaje(pct)
                anillo.setIndicatorColor(ContextCompat.getColor(itemView.context, colorAnillo))
            }

            aplicarFotoOIniciales(c)

            btnMenu.setOnClickListener { onMenu(c) }
            itemView.setOnClickListener { onVerFicha(c) }
        }

        /**
         * Miniatura ya en memoria del lado JS (window.fotoMini, ver
         * fotos-cliente.js) — llega como dataURL completo
         * ("data:image/jpeg;base64,xxxx"). Se extrae solo la parte
         * base64 antes de decodificar, porque BitmapFactory espera
         * bytes puros, no el prefijo del dataURL. Sin librería externa
         * (Glide/Coil no están declaradas en el proyecto): esto es
         * decodificación directa vía BitmapFactory, la vía estándar de
         * Android para este caso — no hay carga perezosa por red que
         * justifique una librería de imágenes, la miniatura ya viene
         * completa en el JSON de cada cliente.
         */
        private fun aplicarFotoOIniciales(c: ClienteCartera) {
            val dataUrl = c.fotoMiniDataUrl
            if (dataUrl.isBlank()) {
                foto.visibility = View.GONE
                iniciales.visibility = View.VISIBLE
                iniciales.text = inicialesDe(c.nombre)
                iniciales.backgroundTintList = android.content.res.ColorStateList.valueOf(colorDeZona(c.zona))
                return
            }
            try {
                val base64 = dataUrl.substringAfter(",", dataUrl)
                val bytes = android.util.Base64.decode(base64, android.util.Base64.DEFAULT)
                val bitmap = android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                if (bitmap != null) {
                    foto.setImageBitmap(bitmap)
                    foto.visibility = View.VISIBLE
                    iniciales.visibility = View.GONE
                } else {
                    // Decodificación fallida silenciosamente (dataUrl
                    // corrupto o formato inesperado) — se cae a
                    // iniciales en vez de dejar la tarjeta sin avatar.
                    foto.visibility = View.GONE
                    iniciales.visibility = View.VISIBLE
                    iniciales.text = inicialesDe(c.nombre)
                    iniciales.backgroundTintList = android.content.res.ColorStateList.valueOf(colorDeZona(c.zona))
                }
            } catch (_: Exception) {
                foto.visibility = View.GONE
                iniciales.visibility = View.VISIBLE
                iniciales.text = inicialesDe(c.nombre)
                iniciales.backgroundTintList = android.content.res.ColorStateList.valueOf(colorDeZona(c.zona))
            }
        }

        /** Mismo criterio visual que badge(e) ya calcula en JS: color
         *  y texto según el estado del cliente. */
        private fun aplicarBadge(c: ClienteCartera) {
            val (texto, color) = when (c.estado) {
                "vencido" -> "Vencido" to R.color.cau_peligro
                "liquidado" -> "Liquidado" to R.color.cau_exito
                "ruta" -> "Ruta" to R.color.cau_info
                else -> "" to R.color.cau_info
            }
            if (texto.isBlank() && !c.esNoContactable) {
                badge.visibility = View.GONE
                return
            }
            badge.visibility = View.VISIBLE
            badge.text = if (c.esNoContactable) "No contactable" else texto
            badge.backgroundTintList = android.content.res.ColorStateList.valueOf(
                ContextCompat.getColor(
                    itemView.context,
                    if (c.esNoContactable) R.color.cau_atencion else color
                )
            )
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

/** Mismo criterio que _iniciales() ya calcula en JS: hasta 2 letras,
 *  primera de las 2 primeras palabras del nombre. */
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
 *  aleatorio en cada render. */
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
