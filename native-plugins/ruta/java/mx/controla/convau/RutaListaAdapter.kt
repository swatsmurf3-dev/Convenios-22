package mx.controla.convau

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.button.MaterialButton

/**
 * Adapter de la lista de paradas restantes de Ruta — solo presenta lo
 * que RutaSheet.aplicarActualizacion() ya recibió y parseó. No calcula
 * nada: ni orden, ni membresía, ni estado — eso viene resuelto desde
 * JS en cada snapshot.
 *
 * Dos tipos de fila (sealed class Fila): parada normal, y encabezado de
 * la sección "Sin ubicación guardada" — mismo patrón visual que
 * _renderRutaLista() en el HTML, donde esa sección aparece después de
 * la lista principal con su propio conteo.
 */
class RutaListaAdapter(
    private val onCobrar: (ParadaRuta) -> Unit,
    private val onIr: (ParadaRuta) -> Unit,
    private val onVerFicha: (ParadaRuta) -> Unit
) : RecyclerView.Adapter<RecyclerView.ViewHolder>() {

    private sealed class Fila {
        data class Parada(val p: ParadaRuta, val numero: Int) : Fila()
        data class SinUbicacionEncabezado(val cantidad: Int) : Fila()
        data class SinUbicacionParada(val p: ParadaRuta) : Fila()
    }

    private companion object {
        const val TIPO_PARADA = 0
        const val TIPO_ENCABEZADO_SIN_UBICACION = 1
        const val TIPO_SIN_UBICACION = 2
    }

    private var filas: List<Fila> = emptyList()

    fun actualizar(paradas: List<ParadaRuta>, sinUbicacion: List<ParadaRuta>) {
        val nuevas = mutableListOf<Fila>()
        paradas.forEachIndexed { i, p -> nuevas.add(Fila.Parada(p, i + 1)) }
        if (sinUbicacion.isNotEmpty()) {
            nuevas.add(Fila.SinUbicacionEncabezado(sinUbicacion.size))
            sinUbicacion.forEach { nuevas.add(Fila.SinUbicacionParada(it)) }
        }
        filas = nuevas
        // Regenerar la lista completa es aceptable aquí: el volumen real
        // de una ruta diaria (decenas de paradas, no miles) hace que
        // notifyDataSetChanged() sea instantáneo, y evita el riesgo de
        // un DiffUtil mal calculado sobre un estado que JS ya recalculó
        // por completo en cada snapshot.
        @Suppress("NotifyDataSetChanged")
        notifyDataSetChanged()
    }

    override fun getItemCount(): Int = filas.size

    override fun getItemViewType(position: Int): Int = when (filas[position]) {
        is Fila.Parada -> TIPO_PARADA
        is Fila.SinUbicacionEncabezado -> TIPO_ENCABEZADO_SIN_UBICACION
        is Fila.SinUbicacionParada -> TIPO_SIN_UBICACION
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
        val inflater = LayoutInflater.from(parent.context)
        return when (viewType) {
            TIPO_ENCABEZADO_SIN_UBICACION ->
                EncabezadoViewHolder(inflater.inflate(R.layout.rt_fila_encabezado, parent, false))
            TIPO_SIN_UBICACION ->
                SinUbicacionViewHolder(inflater.inflate(R.layout.rt_fila_sin_ubicacion, parent, false))
            else ->
                ParadaViewHolder(inflater.inflate(R.layout.rt_fila_parada, parent, false))
        }
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
        when (val fila = filas[position]) {
            is Fila.Parada -> (holder as ParadaViewHolder).bind(fila.p, fila.numero)
            is Fila.SinUbicacionEncabezado -> (holder as EncabezadoViewHolder).bind(fila.cantidad)
            is Fila.SinUbicacionParada -> (holder as SinUbicacionViewHolder).bind(fila.p)
        }
    }

    inner class ParadaViewHolder(v: View) : RecyclerView.ViewHolder(v) {
        private val numero = v.findViewById<TextView>(R.id.filaNumero)
        private val nombre = v.findViewById<TextView>(R.id.filaNombre)
        private val meta = v.findViewById<TextView>(R.id.filaMeta)
        private val monto = v.findViewById<TextView>(R.id.filaMonto)
        private val btnCobrar = v.findViewById<MaterialButton>(R.id.filaBtnCobrar)
        private val btnIr = v.findViewById<MaterialButton>(R.id.filaBtnIr)

        fun bind(p: ParadaRuta, num: Int) {
            val estadoTexto = when {
                p.visitado -> "✓"
                p.excluido -> "—"
                else -> num.toString()
            }
            numero.text = estadoTexto
            nombre.text = p.nombre
            nombre.paintFlags = if (p.visitado) {
                nombre.paintFlags or android.graphics.Paint.STRIKE_THRU_TEXT_FLAG
            } else {
                nombre.paintFlags and android.graphics.Paint.STRIKE_THRU_TEXT_FLAG.inv()
            }

            val tipoTexto = if (p.tipo == "convenio") "Convenio" else if (p.tipo == "ruta") "Ruta" else ""
            meta.text = listOf(formatearDistancia(p.dist), tipoTexto)
                .filter { it.isNotBlank() }
                .joinToString(" · ")
            monto.text = formatearMonto(p.cuotaSemanal)

            val puedeAccionar = !p.visitado && !p.excluido
            btnCobrar.visibility = if (puedeAccionar) View.VISIBLE else View.GONE
            btnIr.visibility = if (puedeAccionar && p.domLat != null) View.VISIBLE else View.GONE

            btnCobrar.setOnClickListener { onCobrar(p) }
            btnIr.setOnClickListener { onIr(p) }
            itemView.setOnClickListener { onVerFicha(p) }
        }
    }

    inner class EncabezadoViewHolder(v: View) : RecyclerView.ViewHolder(v) {
        private val texto = v.findViewById<TextView>(R.id.filaEncabezadoTexto)
        fun bind(cantidad: Int) {
            texto.text = "Sin ubicación guardada ($cantidad)"
        }
    }

    inner class SinUbicacionViewHolder(v: View) : RecyclerView.ViewHolder(v) {
        private val nombre = v.findViewById<TextView>(R.id.filaSuNombre)
        private val meta = v.findViewById<TextView>(R.id.filaSuMeta)

        fun bind(p: ParadaRuta) {
            nombre.text = p.nombre
            val partes = listOfNotNull(
                p.numCliente.ifBlank { null },
                p.zona.ifBlank { null }
            )
            meta.text = partes.joinToString(" · ")
            itemView.setOnClickListener { onVerFicha(p) }
        }
    }
}
