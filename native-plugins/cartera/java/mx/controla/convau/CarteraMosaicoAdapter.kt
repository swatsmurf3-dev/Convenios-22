package mx.controla.convau

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.constraintlayout.widget.ConstraintLayout
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.RecyclerView

/**
 * Adapter del mosaico de zonas — nivel 1 del modo "Por zona" de
 * Cartera. Cada tile replica .cli2-tile del HTML: nombre de zona,
 * conteo de clientes, una barra de color que sube desde abajo según
 * el nivel de salud de la zona (mismo criterio que _cli2Nivel(pct) ya
 * calcula en JS: ok/warn/bad), y un ícono de advertencia si el nivel
 * es malo.
 *
 * Solo presenta lo que CarteraSheet.aplicarActualizacion() ya recibió
 * y parseó — el porcentaje y el nivel vienen ya calculados desde JS
 * (_cli2ZonaStats), este Adapter nunca los recalcula.
 */
class CarteraMosaicoAdapter(
    private val onAbrirZona: (GrupoZona) -> Unit
) : RecyclerView.Adapter<CarteraMosaicoAdapter.TileViewHolder>() {

    private var grupos: List<GrupoZona> = emptyList()

    fun actualizar(nuevosGrupos: List<GrupoZona>) {
        grupos = nuevosGrupos
        // Mismo criterio que los otros 2 adapters de Cartera/Ruta: el
        // volumen real de zonas (decenas, no miles) hace que
        // notifyDataSetChanged() sea instantáneo.
        @Suppress("NotifyDataSetChanged")
        notifyDataSetChanged()
    }

    override fun getItemCount(): Int = grupos.size

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): TileViewHolder {
        val v = LayoutInflater.from(parent.context).inflate(R.layout.cr_tile_zona, parent, false)
        return TileViewHolder(v)
    }

    override fun onBindViewHolder(holder: TileViewHolder, position: Int) {
        holder.bind(grupos[position], onAbrirZona)
    }

    class TileViewHolder(v: View) : RecyclerView.ViewHolder(v) {
        private val nombre = v.findViewById<TextView>(R.id.crTileNombre)
        private val conteo = v.findViewById<TextView>(R.id.crTileConteo)
        private val barraSalud = v.findViewById<View>(R.id.crTileBarraSalud)
        private val badgeAdvertencia = v.findViewById<TextView>(R.id.crTileBadgeAdvertencia)

        /** Referencia al listener de la LLAMADA ANTERIOR de bind() sobre
         *  esta misma vista reciclada — ver el comentario largo en
         *  bind() sobre el bug real que esto corrige: acumulación de
         *  listeners vivos que nunca se removían al inicio de un
         *  nuevo bind(), solo al dispararse ellos mismos con éxito. */
        private var listenerActivo: android.view.ViewTreeObserver.OnGlobalLayoutListener? = null

        fun bind(grupo: GrupoZona, onAbrirZona: (GrupoZona) -> Unit) {
            nombre.text = grupo.zonaTitulo
            val vencidosTexto = if (grupo.hasVencidos) " · venc." else ""
            conteo.text = "${grupo.total} cliente${if (grupo.total != 1) "s" else ""}$vencidosTexto"

            val colorNivel = when (grupo.nivel) {
                "bad" -> R.color.cau_peligro
                "warn" -> R.color.cau_atencion
                else -> R.color.cau_exito
            }
            barraSalud.setBackgroundColor(ContextCompat.getColor(itemView.context, colorNivel))
            badgeAdvertencia.visibility = if (grupo.nivel == "bad") View.VISIBLE else View.GONE

            // Altura real de la barra fijada por código, no en XML —
            // ver el comentario largo en cr_tile_zona.xml sobre por
            // qué el View necesita AMBOS constraints verticales (top y
            // bottom) con bias=1 para que esta altura calculada crezca
            // desde abajo hacia arriba, replicando .cli2-tile-bar del
            // HTML (position:absolute, bottom:0).
            //
            // BUG REAL CONFIRMADO EN CAMPO Y CORREGIDO: la versión
            // anterior usaba un solo itemView.post{}, apostando a que
            // itemView.height ya estuviera resuelto en el siguiente
            // frame. En un GridLayoutManager renderizando muchas tiles
            // a la vez (primera carga de Cartera, decenas de zonas),
            // esto no está garantizado — si el post{} se ejecutaba con
            // height aún en 0, el bloque completo se saltaba en
            // silencio y la barra se quedaba en su comportamiento por
            // defecto de XML: 0dp con 2 constraints verticales
            // significa "llenar TODO el espacio disponible", no "cero
            // altura" — exactamente lo que se veía: todas las tiles
            // cubiertas al 100% por igual, sin importar el pct real de
            // cada zona.
            //
            // Corrección: ViewTreeObserver.OnGlobalLayoutListener que
            // NO se remueve hasta confirmar height > 0 de verdad —
            // reintenta en cada pase de layout del árbol completo en
            // vez de apostar a uno solo. Confirmado como el patrón
            // correcto contra una cita directa de un ingeniero de
            // Android (Chris Banes): ni siquiera este listener
            // garantiza la condición en su primera invocación, así que
            // remover tras el primer disparo sin verificar sería el
            // mismo error con otro nombre.
            //
            // SEGUNDO BUG REAL, CONFIRMADO EN CAMPO Y CORREGIDO: el
            // listener anterior de esta MISMA vista reciclada nunca se
            // removía AL INICIO de un nuevo bind() — solo se removía
            // a sí mismo cuando llegaba a dispararse con éxito. Si
            // bind() se llamaba varias veces sobre la misma vista
            // antes de que el primer listener alcanzara a dispararse
            // (renderizado masivo del mosaico con decenas de tiles a
            // la vez, o una actualización de Firebase llegando antes
            // de que el layout anterior terminara de asentarse), se
            // acumulaban VARIOS listeners vivos sobre la misma vista.
            // Al asentarse el layout, todos disparaban en cascada,
            // cada uno midiendo itemView.height (que podía haber
            // cambiado por el efecto de los anteriores) y aplicando su
            // propio cálculo — el resultado observado en campo era
            // consistente con este crecimiento acumulado: todas las
            // barras terminaban llenas al 100%, sin importar el pct
            // real de cada zona (confirmado comparando contra la
            // pantalla normal de Clientes, donde las mismas zonas
            // apenas muestran barra — zonas sanas, pct real bajo).
            val vto = itemView.viewTreeObserver
            listenerActivo?.let { if (vto.isAlive) vto.removeOnGlobalLayoutListener(it) }
            val zonaKeyDeEstaLlamada = grupo.zonaKey
            val listener = object : android.view.ViewTreeObserver.OnGlobalLayoutListener {
                override fun onGlobalLayout() {
                    // El ViewHolder pudo reciclarse para otro grupo
                    // entre pases de layout — misma verificación de
                    // identidad ya usada, ahora dentro del listener en
                    // vez de una sola vez. Con la remoción explícita
                    // de arriba, esto ya es una segunda capa de
                    // seguridad, no la única defensa.
                    if (itemView.tag != zonaKeyDeEstaLlamada) {
                        if (vto.isAlive) vto.removeOnGlobalLayoutListener(this)
                        return
                    }
                    val alturaTotal = itemView.height
                    if (alturaTotal <= 0) return // seguir escuchando, no remover todavía
                    val pct = grupo.pct.coerceIn(0.0, 100.0)
                    val nuevaAltura = (alturaTotal * (pct / 100.0)).toInt()
                    val params = barraSalud.layoutParams as? ConstraintLayout.LayoutParams
                    if (params != null && params.height != nuevaAltura) {
                        params.height = nuevaAltura
                        barraSalud.layoutParams = params
                    }
                    if (vto.isAlive) vto.removeOnGlobalLayoutListener(this)
                }
            }
            listenerActivo = listener
            vto.addOnGlobalLayoutListener(listener)
            itemView.tag = zonaKeyDeEstaLlamada

            itemView.setOnClickListener { onAbrirZona(grupo) }
        }
    }
}
