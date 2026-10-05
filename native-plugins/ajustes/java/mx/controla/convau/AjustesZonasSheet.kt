package mx.controla.convau

import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.core.widget.TextViewCompat
import com.google.android.material.bottomsheet.BottomSheetDialogFragment
import org.json.JSONArray

/**
 * HOJA DE ZONAS — el filtro de colonias del Centro de envío.
 *
 * ES UN FILTRO, NO UNA SELECCIÓN DE CLIENTES. Acorta la lista de abajo;
 * no marca ni desmarca a nadie, y no saca a nadie de la cola de envío.
 * Confundir esas dos cosas fue el fallo que costó dos versiones: la
 * vista previa iba filtrada y la cola no, así que cualquier toque con un
 * filtro puesto borraba el avance de las demás zonas.
 *
 * POR QUÉ EL CONTEO POR ZONA: elegir "Framboyanes" sin saber si son 2 o
 * 15 pendientes no es elegir, es adivinar. El número es el dato con el
 * que de verdad se decide.
 *
 * El catálogo viaja como JSON en los argumentos —cadenas cortas—, nunca
 * como objeto grande: el límite real de ~1MB del Binder ya se topó una
 * vez con la cartera entera.
 */
class AjustesZonasSheet : BottomSheetDialogFragment() {

    companion object {
        private const val ARG_ZONAS = "zonasJson"
        private const val ARG_ACTIVAS = "activasJson"

        /**
         * @param zonasJson  [{v,l,n}] — clave, nombre visible y cuántos
         *                   pendientes trae.
         * @param activasJson ["zona", …] — las que ya venían marcadas.
         */
        fun nueva(zonasJson: String, activasJson: String): AjustesZonasSheet {
            val f = AjustesZonasSheet()
            f.arguments = Bundle().apply {
                putString(ARG_ZONAS, zonasJson)
                putString(ARG_ACTIVAS, activasJson)
            }
            return f
        }
    }

    /** Se dispara al aplicar, con la lista de zonas marcadas. */
    var alAplicar: ((List<String>) -> Unit)? = null

    /** clave de zona · casilla · cuántos pendientes trae */
    private class Fila(val v: String, val caja: CheckBox, val n: Int)

    private val cajas = mutableListOf<Fila>()
    private var totalPendientes = 0
    /** TextView y no MaterialButton: en Gala es un TextView (un MaterialButton también lo es). */
    private var btnAplicar: TextView? = null

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View = inflater.inflate(if (Gala.PANELES) R.layout.aj_zonas_gala else R.layout.aj_zonas, container, false)

    /** v437 · En Gala la hoja dibuja su propio vidrio: el contenedor del sistema va transparente. */
    override fun onStart() {
        super.onStart()
        if (!Gala.PANELES) return
        try {
            dialog?.findViewById<View>(com.google.android.material.R.id.design_bottom_sheet)?.background = null
        } catch (err: Throwable) {
            Traza.anota("AjustesZonasSheet.onStart", err)
        }
    }

    /** v437 · El fondo de la hoja, su agarradera y el botón de aplicar en Gala. */
    private fun montarGala(view: View) {
        val ctx = requireContext()
        view.findViewById<View>(R.id.ajZonasRaiz).background = GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(ContextCompat.getColor(ctx, R.color.gala_hoja_arriba), ContextCompat.getColor(ctx, R.color.gala_hoja_abajo))
        ).apply {
            val r = Gala.dpF(ctx, 30f)
            cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f)
            setStroke(Gala.dp(ctx, 1f), Gala.tono(ctx, 0x1FFFFFFF))
        }
        view.findViewById<View>(R.id.ajZonasAgarre).background = GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, 3f)
            setColor(Gala.tono(ctx, 0x2EFFFFFF))
        }
        view.findViewById<View>(R.id.ajZonasAplicar).background =
            RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x33FFFFFF)), GalaPiezas.oro(ctx, 18f), null)
        view.findViewById<View>(R.id.ajZonasLimpiar).background = RippleDrawable(
            ColorStateList.valueOf(Gala.tono(ctx, 0x1FFFFFFF)), null,
            GradientDrawable().apply { cornerRadius = Gala.dpF(ctx, 16f); setColor(Gala.tono(ctx, 0xFFFFFFFF)) }
        )
        try {
            FirebaseNativeBridge.clientesCrudosParaEspejo()?.let { GalaJoyas.registrarCrudos(it) }
        } catch (err: Throwable) {
            Traza.anota("AjustesZonasSheet.joyas", err)
        }
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        val ctx = requireContext()

        val zonas = leerArreglo(arguments?.getString(ARG_ZONAS))
        val activas = mutableSetOf<String>()
        val arrAct = leerArreglo(arguments?.getString(ARG_ACTIVAS))
        for (i in 0 until arrAct.length()) activas.add(arrAct.optString(i, ""))

        val gala = Gala.PANELES
        if (gala) montarGala(view)
        val lista = view.findViewById<LinearLayout>(R.id.ajZonasLista)
        view.findViewById<TextView>(R.id.ajZonasConteo).text =
            "Alfabético · " + zonas.length()

        // En Gala los renglones forman un grupo de vidrio: hace falta saber cuál es el último.
        val ultimaValida = (0 until zonas.length()).lastOrNull {
            zonas.optJSONObject(it)?.optString("v", "")?.isNotBlank() == true
        } ?: -1
        var primeraFila = true

        for (i in 0 until zonas.length()) {
            val z = zonas.optJSONObject(i) ?: continue
            val valor = z.optString("v", "")
            if (valor.isBlank()) continue
            val cuantos = z.optInt("n", 0)
            totalPendientes += cuantos

            val fila = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                if (gala) {
                    background = GalaPiezas.renglon(ctx, primeraFila, i == ultimaValida)
                    setPadding(dp(6f), dp(6f), dp(16f), dp(6f))
                    minimumHeight = dp(60f)
                } else {
                    setBackgroundResource(R.drawable.aj_bg_card)
                    setPadding(dp(10f), dp(10f), dp(14f), dp(10f))
                    minimumHeight = dp(48f)   // se toca de pie, con una mano
                }
            }

            val caja = CheckBox(ctx).apply {
                isChecked = activas.contains(valor)
                buttonTintList = if (gala) {
                    ColorStateList(
                        arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()),
                        intArrayOf(ContextCompat.getColor(ctx, R.color.gala_oro), ContextCompat.getColor(ctx, R.color.gala_apagado))
                    )
                } else {
                    ColorStateList.valueOf(ContextCompat.getColor(ctx, R.color.cau_primary))
                }
            }

            val nombre = TextView(ctx).apply {
                // El nombre completo, en dos renglones si hace falta.
                // `Ampliación Unidad Nacional` no cabe en uno y cortarlo
                // en seco deja dos colonias indistinguibles.
                text = z.optString("l", valor)
                if (gala) {
                    typeface = Gala.sans(ctx)
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 15.5f)
                    setTextColor(ContextCompat.getColor(ctx, R.color.gala_tinta))
                } else {
                    TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_TitleSmall)
                    setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
                }
                maxLines = 2
                ellipsize = android.text.TextUtils.TruncateAt.END
            }

            val num = TextView(ctx).apply {
                text = cuantos.toString()
                if (gala) {
                    typeface = Gala.serif(ctx)
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 21f)
                    includeFontPadding = false
                } else {
                    TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelMedium)
                    setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
                }
                gravity = Gravity.END
            }

            fun pintarEstado() {
                if (gala) {
                    nombre.typeface = if (caja.isChecked) Gala.sansSemi(ctx) else Gala.sans(ctx)
                    num.setTextColor(ContextCompat.getColor(ctx,
                        if (caja.isChecked) R.color.gala_oro_claro else R.color.gala_apagado))
                    return
                }
                nombre.setTypeface(null, if (caja.isChecked) Typeface.BOLD else Typeface.NORMAL)
                num.setTextColor(
                    ContextCompat.getColor(
                        ctx,
                        if (caja.isChecked) R.color.cau_on_surface else R.color.cau_on_surface_muted
                    )
                )
            }
            pintarEstado()
            caja.setOnCheckedChangeListener { _, _ -> pintarEstado(); refrescarBoton() }

            fila.addView(
                caja,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )
            if (gala) {
                // La joya de la colonia, la misma de Clientes.
                fila.addView(TextView(ctx).apply {
                    val nombreZona = z.optString("l", valor)
                    text = GalaJoyas.inicial(nombreZona)
                    typeface = Gala.serif(ctx)
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
                    gravity = Gravity.CENTER
                    includeFontPadding = false
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                    GalaPiezas.joya(this, GalaJoyas.color(context, nombreZona), punteado = GalaJoyas.esSinZona(nombreZona), alfaBorde = 0x99)
                }, LinearLayout.LayoutParams(dp(34f), dp(34f)).also { it.marginStart = dp(2f) })
            }
            fila.addView(
                nombre,
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).also {
                    it.marginStart = dp(if (gala) 12f else 6f)
                }
            )
            fila.addView(
                num,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).also { it.marginStart = dp(8f) }
            )

            // Todo el renglón es tocable, no solo el cuadrito de 18dp.
            fila.isClickable = true
            fila.setOnClickListener { caja.isChecked = !caja.isChecked }

            val p = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            // En Gala, juntos en un grupo de vidrio; en la v432, tarjetas separadas.
            p.bottomMargin = if (gala) 0 else dp(6f)
            lista.addView(fila, p)
            cajas.add(Fila(valor, caja, cuantos))
            primeraFila = false
        }

        btnAplicar = view.findViewById<TextView>(R.id.ajZonasAplicar).apply {
            setOnClickListener {
                alAplicar?.invoke(cajas.filter { it.caja.isChecked }.map { it.v })
                dismiss()
            }
        }

        view.findViewById<View>(R.id.ajZonasLimpiar).setOnClickListener {
            for (f in cajas) f.caja.isChecked = false
        }

        refrescarBoton()
    }

    /**
     * El botón dice a cuántos pendientes vas a ver, no "Aplicar".
     * Sin nada marcado el filtro no filtra, así que son todos.
     */
    private fun refrescarBoton() {
        val marcadas = cajas.filter { it.caja.isChecked }
        val n = if (marcadas.isEmpty()) totalPendientes else marcadas.sumOf { it.n }
        btnAplicar?.text = if (n == 1) "Ver 1 pendiente" else "Ver $n pendientes"
    }

    private fun leerArreglo(txt: String?): JSONArray = try {
        JSONArray(txt ?: "[]")
    } catch (_: Throwable) {
        JSONArray()
    }

    private fun dp(v: Float): Int =
        (v * requireContext().resources.displayMetrics.density).toInt()
}
