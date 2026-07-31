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
            // RIESGO REAL de RecyclerView, corregido: itemView.post()
            // difiere la ejecución hasta después del siguiente layout
            // pass. Si esta misma vista física se recicla para mostrar
            // OTRO grupo antes de que el post se dispare, el closure
            // seguiría teniendo capturado el grupo ORIGINAL (el de
            // este bind()), no el que ahora se ve en pantalla — se
            // aplicaría la altura calculada de la zona equivocada. Se
            // guarda zonaKey del grupo que disparó este post y se
            // verifica contra la etiqueta actual del itemView (fijada
            // al final de este mismo bind()) antes de tocar nada; si
            // ya no coincide, el ViewHolder fue reciclado para otro
            // dato y este cálculo ya no aplica, se descarta en
            // silencio sin corromper nada.
            val zonaKeyDeEstaLlamada = grupo.zonaKey
            itemView.post {
                if (itemView.tag != zonaKeyDeEstaLlamada) return@post
                val alturaTotal = itemView.height
                if (alturaTotal > 0) {
                    val pct = grupo.pct.coerceIn(0.0, 100.0)
                    val nuevaAltura = (alturaTotal * (pct / 100.0)).toInt()
                    val params = barraSalud.layoutParams as? ConstraintLayout.LayoutParams
                    if (params != null && params.height != nuevaAltura) {
                        params.height = nuevaAltura
                        barraSalud.layoutParams = params
                    }
                }
            }
            itemView.tag = zonaKeyDeEstaLlamada

            itemView.setOnClickListener { onAbrirZona(grupo) }
        }
    }
}
