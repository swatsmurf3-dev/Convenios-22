package mx.controla.convau

import android.content.res.ColorStateList
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.button.MaterialButton
import org.json.JSONArray
import org.json.JSONObject

/**
 * Adaptador único de la lista de Hoy, con 5 tipos de fila.
 *
 * POR QUÉ UN SOLO ADAPTADOR Y NO ConcatAdapter CON RecyclerViews
 * ANIDADOS (que era lo bosquejado en el plan): un RecyclerView dentro
 * de otro RecyclerView pierde el reciclado real de las filas internas
 * y complica el scroll — justo el problema que la migración a nativo
 * viene a resolver. Aquí el acordeón de zona se resuelve aplanando el
 * modelo: si una zona está cerrada, sus boletos sencillamente no se
 * emiten en la lista plana. Mismo comportamiento visual, un solo
 * RecyclerView, reciclado intacto.
 *
 * REGLA DEL PROYECTO — Kotlin es SOLO capa de presentación. Este
 * adaptador no calcula montos, no decide estados, no lee Firebase: JS
 * ya mandó todo resuelto (ver HoySheetPlugin.kt para el contrato) y
 * aquí solo se pinta y se avisa qué se tocó.
 *
 * El color NUNCA va solo: cada estado lleva su chip con texto además
 * del color del talón. Esto se lee bajo el sol, con guantes, a medio
 * día — la regla vale para toda la app.
 */
class HoyAdapter(
    private val onCobrar: (String) -> Unit,
    private val onFicha: (String) -> Unit,
    private val onLlamar: (String) -> Unit,
    private val onVerMas: () -> Unit
) : RecyclerView.Adapter<RecyclerView.ViewHolder>() {

    companion object {
        private const val TIPO_SECCION = 0
        private const val TIPO_ZONA = 1
        private const val TIPO_BOLETO = 2
        private const val TIPO_VACIO = 3
        private const val TIPO_MAS = 4
    }

    // ── Modelo aplanado ───────────────────────────────────────────
    private sealed class Fila {
        data class Seccion(val titulo: String, val conteo: String, val tipo: String) : Fila()
        data class Zona(val clave: String, val nombre: String, val conteo: Int, val abierta: Boolean) : Fila()
        data class Boleto(val datos: JSONObject) : Fila()
        data class Vacio(val icono: String, val titulo: String, val detalle: String) : Fila()
        data class Mas(val texto: String) : Fila()
    }

    private var secciones: JSONArray = JSONArray()
    private var vacio: JSONObject? = null
    private var textoMas: String = ""
    private val filas = mutableListOf<Fila>()

    /**
     * Zonas cerradas por el gestor. Se guarda lo CERRADO y no lo
     * abierto a propósito: así una zona nueva que aparezca tras un
     * cambio de Firebase nace abierta, en vez de quedarse escondida
     * sin que nadie sepa que existe.
     */
    private val zonasCerradas = mutableSetOf<String>()

    fun aplicar(seccionesJson: JSONArray, vacioJson: JSONObject?, mas: String) {
        secciones = seccionesJson
        vacio = vacioJson
        textoMas = mas
        reconstruir()
    }

    private fun reconstruir() {
        filas.clear()

        val v = vacio
        if (v != null) {
            filas.add(
                Fila.Vacio(
                    v.optString("icono", "·"),
                    v.optString("titulo", ""),
                    v.optString("detalle", "")
                )
            )
            notifyDataSetChanged()
            return
        }

        for (i in 0 until secciones.length()) {
            val sec = secciones.optJSONObject(i) ?: continue
            val zonas = sec.optJSONArray("zonas") ?: JSONArray()
            if (zonas.length() == 0) continue

            filas.add(
                Fila.Seccion(
                    sec.optString("titulo", ""),
                    sec.optString("conteo", ""),
                    sec.optString("tipo", "pendiente")
                )
            )

            for (z in 0 until zonas.length()) {
                val zona = zonas.optJSONObject(z) ?: continue
                val clientes = zona.optJSONArray("clientes") ?: JSONArray()
                val clave = sec.optString("tipo", "") + ":" + zona.optString("zonaKey", "")
                val abierta = !zonasCerradas.contains(clave)

                filas.add(Fila.Zona(clave, zona.optString("zona", "Sin zona"), clientes.length(), abierta))

                if (abierta) {
                    for (c in 0 until clientes.length()) {
                        val cli = clientes.optJSONObject(c) ?: continue
                        filas.add(Fila.Boleto(cli))
                    }
                }
            }
        }

        if (textoMas.isNotBlank()) filas.add(Fila.Mas(textoMas))
        notifyDataSetChanged()
    }

    override fun getItemCount(): Int = filas.size

    override fun getItemViewType(position: Int): Int = when (filas[position]) {
        is Fila.Seccion -> TIPO_SECCION
        is Fila.Zona -> TIPO_ZONA
        is Fila.Boleto -> TIPO_BOLETO
        is Fila.Vacio -> TIPO_VACIO
        is Fila.Mas -> TIPO_MAS
    }

    // ── ViewHolders ───────────────────────────────────────────────
    class VhSeccion(v: View) : RecyclerView.ViewHolder(v) {
        val titulo: TextView = v.findViewById(R.id.hySeccionTitulo)
        val conteo: TextView = v.findViewById(R.id.hySeccionConteo)
    }

    class VhZona(v: View) : RecyclerView.ViewHolder(v) {
        val raiz: LinearLayout = v as LinearLayout
        val nombre: TextView = v.findViewById(R.id.hyZonaNombre)
        val conteo: TextView = v.findViewById(R.id.hyZonaConteo)
        val chevron: ImageView = v.findViewById(R.id.hyZonaChevron)
    }

    class VhBoleto(v: View) : RecyclerView.ViewHolder(v) {
        val raiz: LinearLayout = v as LinearLayout
        val talon: LinearLayout = v.findViewById(R.id.hyTalon)
        val talonNumero: TextView = v.findViewById(R.id.hyTalonNumero)
        val talonIniciales: TextView = v.findViewById(R.id.hyTalonIniciales)
        val nombre: TextView = v.findViewById(R.id.hyNombre)
        val estado: TextView = v.findViewById(R.id.hyEstado)
        val monto: TextView = v.findViewById(R.id.hyMonto)
        val domicilio: TextView = v.findViewById(R.id.hyDomicilio)
        val meta: TextView = v.findViewById(R.id.hyMeta)
        val btnLlamar: MaterialButton = v.findViewById(R.id.hyBtnLlamar)
        val btnAccion: MaterialButton = v.findViewById(R.id.hyBtnAccion)
    }

    class VhVacio(v: View) : RecyclerView.ViewHolder(v) {
        val icono: TextView = v.findViewById(R.id.hyVacioIcono)
        val titulo: TextView = v.findViewById(R.id.hyVacioTitulo)
        val detalle: TextView = v.findViewById(R.id.hyVacioDetalle)
    }

    class VhMas(v: View) : RecyclerView.ViewHolder(v) {
        val boton: MaterialButton = v as MaterialButton
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
        val inf = LayoutInflater.from(parent.context)
        return when (viewType) {
            TIPO_SECCION -> VhSeccion(inf.inflate(R.layout.hy_fila_seccion, parent, false))
            TIPO_ZONA -> VhZona(inf.inflate(R.layout.hy_fila_zona, parent, false))
            TIPO_VACIO -> VhVacio(inf.inflate(R.layout.hy_fila_vacio, parent, false))
            TIPO_MAS -> VhMas(inf.inflate(R.layout.hy_fila_mas, parent, false))
            else -> VhBoleto(inf.inflate(R.layout.hy_fila_boleto, parent, false))
        }
    }

    /** Color de cada estado. Acompañado SIEMPRE del chip con texto. */
    private fun colorDeTipo(tipo: String): Int = when (tipo) {
        "cobrado" -> R.color.cau_exito
        "ruta" -> R.color.cau_info
        "vencido" -> R.color.cau_peligro
        else -> R.color.cau_primary
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
        val ctx = holder.itemView.context
        when (val fila = filas[position]) {

            is Fila.Seccion -> {
                val h = holder as VhSeccion
                h.titulo.text = fila.titulo
                h.conteo.text = fila.conteo
                h.conteo.backgroundTintList =
                    ColorStateList.valueOf(ContextCompat.getColor(ctx, colorDeTipo(fila.tipo)))
            }

            is Fila.Zona -> {
                val h = holder as VhZona
                h.nombre.text = fila.nombre
                h.conteo.text = fila.conteo.toString()
                h.chevron.rotation = if (fila.abierta) 0f else -90f
                h.raiz.setOnClickListener {
                    if (zonasCerradas.contains(fila.clave)) zonasCerradas.remove(fila.clave)
                    else zonasCerradas.add(fila.clave)
                    reconstruir()
                }
            }

            is Fila.Boleto -> {
                val h = holder as VhBoleto
                val d = fila.datos
                val clienteId = d.optString("clienteId", "")
                val tipo = d.optString("estado", "pendiente")

                h.talonNumero.text = d.optString("numero", "·")
                h.talonIniciales.text = d.optString("iniciales", "")
                h.talon.backgroundTintList =
                    ColorStateList.valueOf(ContextCompat.getColor(ctx, colorDeTipo(tipo)))

                h.nombre.text = d.optString("nombre", "")

                val etiqueta = d.optString("estadoTexto", "")
                if (etiqueta.isBlank()) {
                    h.estado.visibility = View.GONE
                } else {
                    h.estado.visibility = View.VISIBLE
                    h.estado.text = etiqueta
                    h.estado.backgroundTintList =
                        ColorStateList.valueOf(ContextCompat.getColor(ctx, colorDeTipo(tipo)))
                }

                val montoTxt = d.optString("montoTxt", "")
                h.monto.visibility = if (montoTxt.isBlank()) View.GONE else View.VISIBLE
                h.monto.text = montoTxt

                val dom = d.optString("domicilio", "")
                h.domicilio.visibility = if (dom.isBlank()) View.GONE else View.VISIBLE
                h.domicilio.text = dom

                val meta = d.optString("meta", "")
                h.meta.visibility = if (meta.isBlank()) View.GONE else View.VISIBLE
                h.meta.text = meta

                val tel = d.optString("telefono", "")
                h.btnLlamar.visibility = if (tel.isBlank()) View.GONE else View.VISIBLE
                h.btnLlamar.setOnClickListener { onLlamar(tel) }

                // JS decide si este cliente se puede cobrar de un toque
                // o si solo se abre su ficha — Kotlin no vuelve a
                // evaluar estados ni tipos de cliente.
                if (d.optBoolean("puedeCobrar", false)) {
                    h.btnAccion.text = "Cobrar"
                    h.btnAccion.setIconResource(R.drawable.hy_ic_cobrar)
                    h.btnAccion.setOnClickListener { onCobrar(clienteId) }
                } else {
                    h.btnAccion.text = "Ver ficha"
                    h.btnAccion.icon = null
                    h.btnAccion.setOnClickListener { onFicha(clienteId) }
                }

                h.raiz.setOnClickListener { onFicha(clienteId) }
            }

            is Fila.Vacio -> {
                val h = holder as VhVacio
                h.icono.text = fila.icono
                h.titulo.text = fila.titulo
                h.detalle.text = fila.detalle
            }

            is Fila.Mas -> {
                val h = holder as VhMas
                h.boton.text = fila.texto
                h.boton.setOnClickListener { onVerMas() }
            }
        }
    }
}
