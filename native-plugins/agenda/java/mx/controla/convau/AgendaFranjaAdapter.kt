package mx.controla.convau

import android.content.res.ColorStateList
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.RecyclerView
import org.json.JSONArray

/**
 * Franja horizontal de 14 días — la navegación primaria de Agenda.
 *
 * REGLA DURA DE LA APP que aquí se respeta: el color nunca va solo. El
 * punto de cada día siempre lleva su CONTEO al lado; el punto por sí
 * mismo solo refuerza lo que el número ya dice. Un punto rojo sin
 * número no se distingue de un punto naranja bajo el sol.
 *
 * Este adaptador no sabe qué día es hoy ni cuál está seleccionado: lo
 * recibe ya resuelto en el JSON (esHoy / esSeleccionado). El calendario
 * vive completo del lado de JS — ver AgendaSheetPlugin.kt.
 */
class AgendaFranjaAdapter(
    private val onDia: (String) -> Unit
) : RecyclerView.Adapter<AgendaFranjaAdapter.Vh>() {

    private var dias: JSONArray = JSONArray()

    fun aplicar(nuevos: JSONArray) {
        dias = nuevos
        notifyDataSetChanged()
    }

    /** Para centrar la franja en el día seleccionado tras repintar. */
    fun posicionSeleccionada(): Int {
        for (i in 0 until dias.length()) {
            if (dias.optJSONObject(i)?.optBoolean("esSeleccionado", false) == true) return i
        }
        return 0
    }

    class Vh(v: View) : RecyclerView.ViewHolder(v) {
        val dow: TextView = v.findViewById(R.id.agDiaDow)
        val num: TextView = v.findViewById(R.id.agDiaNum)
        val conteo: TextView = v.findViewById(R.id.agDiaConteo)
        val punto: View = v.findViewById(R.id.agDiaPunto)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): Vh =
        Vh(LayoutInflater.from(parent.context).inflate(R.layout.ag_fila_dia, parent, false))

    override fun getItemCount(): Int = dias.length()

    override fun onBindViewHolder(holder: Vh, position: Int) {
        val ctx = holder.itemView.context
        val d = dias.optJSONObject(position) ?: return

        val seleccionado = d.optBoolean("esSeleccionado", false)
        val esHoy = d.optBoolean("esHoy", false)

        holder.dow.text = d.optString("dow", "")
        holder.num.text = d.optString("num", "")

        holder.itemView.setBackgroundResource(
            when {
                seleccionado -> R.drawable.ag_bg_dia_sel
                esHoy -> R.drawable.ag_bg_dia_hoy
                else -> R.drawable.ag_bg_dia_normal
            }
        )

        val colorTexto = if (seleccionado) R.color.cau_on_primary else R.color.cau_on_surface
        val colorTenue = if (seleccionado) R.color.cau_on_primary else R.color.cau_on_surface_muted
        holder.num.setTextColor(ContextCompat.getColor(ctx, colorTexto))
        holder.dow.setTextColor(ContextCompat.getColor(ctx, colorTenue))

        val conteo = d.optInt("conteo", 0)
        if (conteo <= 0) {
            holder.conteo.visibility = View.INVISIBLE
            holder.punto.visibility = View.INVISIBLE
        } else {
            holder.conteo.visibility = View.VISIBLE
            holder.punto.visibility = View.VISIBLE
            holder.conteo.text = conteo.toString()
            holder.conteo.setTextColor(ContextCompat.getColor(ctx, colorTenue))
            val colorPunto = when {
                seleccionado -> R.color.cau_on_primary
                d.optBoolean("vencido", false) -> R.color.cau_peligro
                else -> R.color.cau_info
            }
            holder.punto.backgroundTintList =
                ColorStateList.valueOf(ContextCompat.getColor(ctx, colorPunto))
        }

        val fechaKey = d.optString("fechaKey", "")
        holder.itemView.setOnClickListener { if (fechaKey.isNotBlank()) onDia(fechaKey) }
    }
}
