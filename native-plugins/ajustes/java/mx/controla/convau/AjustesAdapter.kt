package mx.controla.convau

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.button.MaterialButton
import org.json.JSONArray
import org.json.JSONObject

/**
 * Lista de la pantalla Ajustes.
 *
 * Recibe un arreglo PLANO ya ordenado por JS, con dos clases de
 * elemento: encabezado de sección y fila. Plano y no anidado a
 * propósito: un RecyclerView con secciones anidadas exige llevar la
 * cuenta de índices en dos niveles, y aquí no aporta nada — JS ya sabe
 * el orden final y mandarlo así elimina toda esa aritmética.
 *
 * Kotlin no decide qué filas existen ni en qué grupo va cada una. Solo
 * traduce el nombre del icono a un drawable y pinta. Quitar una fila
 * (por ejemplo el día que el Centro de envío se vuelva nativo) es un
 * cambio de una línea en JS, sin tocar este archivo.
 *
 * Forma de cada elemento:
 *   { tipo:"seccion", titulo:"Cartera" }
 *   { tipo:"fila", clave:"zonas", icono:"zonas",
 *     titulo:"Gestionar zonas", sub:"4 zonas activas",
 *     navega:true,                 // pinta el chevron
 *     confirmar:"¿Seguro?",        // opcional: diálogo antes de emitir
 *     boton:{ texto:"Vaciar", clave:"vaciarMemoria",
 *             confirmar:"…" } }    // opcional: acción al margen
 */
class AjustesAdapter(
    private val alTocarFila: (clave: String, confirmar: String) -> Unit,
    private val alTocarBoton: (clave: String, confirmar: String) -> Unit
) : RecyclerView.Adapter<RecyclerView.ViewHolder>() {

    companion object {
        private const val TIPO_SECCION = 0
        private const val TIPO_FILA = 1

        /**
         * Nombre lógico -> drawable. El nombre viaja como texto y no
         * como número para que JS no tenga que conocer los ids de
         * recursos de Android, que además cambian en cada compilación.
         */
        fun iconoDe(nombre: String): Int = when (nombre) {
            "gestor" -> R.drawable.aj_ic_gestor
            "reportes" -> R.drawable.aj_ic_reportes
            "rutas" -> R.drawable.aj_ic_rutas
            "zonas" -> R.drawable.aj_ic_zonas
            "directo" -> R.drawable.aj_ic_directo
            "responder" -> R.drawable.aj_ic_responder
            "envio" -> R.drawable.aj_ic_envio
            "plantillas" -> R.drawable.aj_ic_plantillas
            "firma" -> R.drawable.aj_ic_firma
            "avisos" -> R.drawable.aj_ic_avisos
            "permisos" -> R.drawable.aj_ic_permisos
            "memoria" -> R.drawable.aj_ic_memoria
            "cuenta" -> R.drawable.aj_ic_cuenta
            else -> R.drawable.aj_ic_version
        }
    }

    private var elementos = JSONArray()

    fun actualizar(nuevos: JSONArray) {
        elementos = nuevos
        notifyDataSetChanged()
    }

    override fun getItemCount(): Int = elementos.length()

    override fun getItemViewType(position: Int): Int =
        if (elementos.optJSONObject(position)?.optString("tipo", "") == "seccion")
            TIPO_SECCION else TIPO_FILA

    class VHSeccion(v: View) : RecyclerView.ViewHolder(v) {
        val titulo: TextView = v.findViewById(R.id.ajSeccionTitulo)
    }

    class VHFila(v: View) : RecyclerView.ViewHolder(v) {
        val raiz: View = v.findViewById(R.id.ajFilaRaiz)
        val icono: ImageView = v.findViewById(R.id.ajFilaIcono)
        val titulo: TextView = v.findViewById(R.id.ajFilaTitulo)
        val sub: TextView = v.findViewById(R.id.ajFilaSub)
        val boton: MaterialButton = v.findViewById(R.id.ajFilaBoton)
        val chevron: ImageView = v.findViewById(R.id.ajFilaChevron)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
        val inf = LayoutInflater.from(parent.context)
        return if (viewType == TIPO_SECCION)
            VHSeccion(inf.inflate(R.layout.aj_fila_seccion, parent, false))
        else
            VHFila(inf.inflate(R.layout.aj_fila, parent, false))
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
        val item = elementos.optJSONObject(position) ?: JSONObject()

        if (holder is VHSeccion) {
            holder.titulo.text = item.optString("titulo", "")
            return
        }

        val vh = holder as? VHFila ?: return
        val clave = item.optString("clave", "")

        vh.icono.setImageResource(iconoDe(item.optString("icono", "")))
        vh.titulo.text = item.optString("titulo", "")

        val sub = item.optString("sub", "")
        vh.sub.visibility = if (sub.isBlank()) View.GONE else View.VISIBLE
        vh.sub.text = sub

        val boton = item.optJSONObject("boton")
        if (boton != null) {
            vh.boton.visibility = View.VISIBLE
            vh.boton.text = boton.optString("texto", "")
            val claveBoton = boton.optString("clave", "")
            val confirmarBoton = boton.optString("confirmar", "")
            vh.boton.setOnClickListener { alTocarBoton(claveBoton, confirmarBoton) }
        } else {
            vh.boton.visibility = View.GONE
            vh.boton.setOnClickListener(null)
        }

        // Botón y chevron nunca coexisten: una fila con botón resuelve
        // ahí mismo, una con chevron lleva a otro lado.
        val navega = item.optBoolean("navega", false) && boton == null
        vh.chevron.visibility = if (navega) View.VISIBLE else View.GONE

        // Tocable solo si de verdad hace algo. Una fila puramente
        // informativa (la versión instalada) no debe reaccionar al
        // toque: un destello sin consecuencia se lee como error.
        val tocable = clave.isNotBlank() && item.optBoolean("tocable", true) && boton == null
        val confirmar = item.optString("confirmar", "")
        if (tocable) {
            vh.raiz.isClickable = true
            vh.raiz.setOnClickListener { alTocarFila(clave, confirmar) }
        } else {
            vh.raiz.isClickable = false
            vh.raiz.setOnClickListener(null)
        }
    }
}
