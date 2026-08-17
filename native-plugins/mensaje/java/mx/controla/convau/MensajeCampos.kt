package mx.controla.convau

import android.content.Context
import android.content.res.ColorStateList
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.core.widget.TextViewCompat
import com.google.android.material.switchmaterial.SwitchMaterial
import org.json.JSONArray
import org.json.JSONObject

/**
 * RENDERIZADOR DE CAMPOS DIRIGIDO POR ESQUEMA.
 *
 * POR QUÉ EXISTE: la pantalla Mensaje cubre seis motores de prompt
 * distintos (cobranza, negociación, respuesta legal, y sus versiones
 * para números libres), y cada uno tiene sus propios controles: tono,
 * extensión, etapa, alternativa, monto manual, semanas de atraso,
 * líneas exactas, motivo… En el HTML eso se resolvió escribiendo los
 * controles seis veces — de ahí las 6 versiones del selector de
 * extensión y las 4 del de tono que el inventario encontró.
 *
 * Aquí NO se vuelven a escribir. Kotlin no sabe qué es un tono ni qué
 * extensiones existen: JS manda un ESQUEMA (qué campos aplican a la
 * combinación elegida, con sus opciones y su valor actual) y esto lo
 * pinta. Agregar una opción nueva a un pool en JS aparece sola en la
 * pantalla, sin tocar Kotlin.
 *
 * Esto es la regla del proyecto llevada a su conclusión: los pools
 * (TONOS_IA, EXTENSIONES_IA, SOLUCIONES_IA, ETAPAS_IA…) son protegidos
 * y siguen viviendo en un solo lugar.
 *
 * Tipos de campo que entiende:
 *   chips  — selección única entre opciones [{v,l}]
 *   switch — encendido/apagado
 *   numero — entrada numérica opcional
 *   texto  — entrada larga (lo que dijo el cliente, el detalle del caso)
 *
 * Cada campo trae `principal`: true lo pinta en la pantalla misma
 * (porque sin él no se puede generar), false lo manda a la hoja de
 * opciones.
 */
object MensajeCampos {

    /** Un campo ya pintado, con la forma de leer su valor actual. */
    class CampoVivo(val clave: String, val leer: () -> Any)

    fun dp(ctx: Context, valor: Float): Int =
        (valor * ctx.resources.displayMetrics.density).toInt()

    /**
     * Pinta los campos del esquema dentro del contenedor.
     *
     * @param principales true = solo los que van en la pantalla;
     *        false = solo los que van en la hoja de opciones.
     */
    fun pintar(
        ctx: Context,
        contenedor: LinearLayout,
        campos: JSONArray,
        principales: Boolean
    ): List<CampoVivo> {
        contenedor.removeAllViews()
        val vivos = mutableListOf<CampoVivo>()

        for (i in 0 until campos.length()) {
            val campo = campos.optJSONObject(i) ?: continue
            if (campo.optBoolean("principal", false) != principales) continue

            val clave = campo.optString("clave", "")
            if (clave.isBlank()) continue

            when (campo.optString("tipo", "")) {
                "chips" -> vivos.add(pintarChips(ctx, contenedor, campo, clave))
                "switch" -> vivos.add(pintarSwitch(ctx, contenedor, campo, clave))
                "numero" -> vivos.add(pintarEntrada(ctx, contenedor, campo, clave, true))
                "texto" -> vivos.add(pintarEntrada(ctx, contenedor, campo, clave, false))
                "grupo" -> vivos.addAll(pintarGrupo(ctx, contenedor, campo, principales))
            }
        }
        return vivos
    }

    /**
     * GRUPO PLEGABLE — un encabezado tocable que esconde otros campos.
     *
     * POR QUÉ HACE FALTA: la pantalla de cobranza llegó a once controles
     * seguidos. Todos importan, pero no todos importan cada vez: la
     * situación, el objetivo y la presión se tocan siempre; el monto
     * autorizado o las líneas exactas, casi nunca. Once controles
     * planos obligan a leerlos todos para encontrar los tres de
     * siempre.
     *
     * El grupo no oculta funciones: las ordena por frecuencia de uso.
     * Un grupo con algo capturado adentro se abre solo, para que nadie
     * mande un mensaje sin darse cuenta de que dejó un monto puesto.
     *
     * Los campos de adentro son campos normales: el mismo pintor, los
     * mismos CampoVivo, y JS los recibe en el mismo valoresJson plano.
     * Kotlin no sabe que estaban agrupados y JS tampoco necesita saberlo.
     */
    private fun pintarGrupo(
        ctx: Context,
        contenedor: LinearLayout,
        campo: JSONObject,
        principales: Boolean
    ): List<CampoVivo> {
        val hijos = campo.optJSONArray("campos") ?: JSONArray()
        if (hijos.length() == 0) return emptyList()

        val caja = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
        }

        // Se abre solo si algo de adentro trae un dato CAPTURADO: un
        // grupo cerrado que esconde un monto puesto es justo el error
        // que no se puede permitir aquí.
        //
        // Solo cuentan 'numero' y 'texto'. Los chips y los interruptores
        // SIEMPRE traen valor — una situación, una extensión, un
        // encendido por defecto — así que incluirlos abriría los dos
        // grupos siempre y el plegado no serviría de nada.
        var traeValor = false
        for (i in 0 until hijos.length()) {
            val h = hijos.optJSONObject(i) ?: continue
            val tipo = h.optString("tipo", "")
            if (tipo != "numero" && tipo != "texto") continue
            val v = h.opt("valor")
            if (v != null && v.toString().isNotBlank()) traeValor = true
        }

        val flecha = TextView(ctx).apply {
            text = if (traeValor) "▾" else "▸"
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelMedium)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
        }
        val titulo = TextView(ctx).apply {
            text = campo.optString("etiqueta", "")
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelSmall)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
            isAllCaps = true
            letterSpacing = 0.08f
        }
        val cabecera = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            isClickable = true
            isFocusable = true
            minimumHeight = dp(ctx, 48f)
            setOnClickListener {
                val abierto = caja.visibility == View.VISIBLE
                caja.visibility = if (abierto) View.GONE else View.VISIBLE
                flecha.text = if (abierto) "▸" else "▾"
            }
        }
        cabecera.addView(
            flecha,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { marginEnd = dp(ctx, 8f) }
        )
        cabecera.addView(
            titulo,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        )

        val lpCab = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        )
        lpCab.topMargin = dp(ctx, 18f)
        contenedor.addView(cabecera, lpCab)
        contenedor.addView(
            caja,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )
        if (traeValor) caja.visibility = View.VISIBLE

        return pintar(ctx, caja, hijos, principales)
    }

    /** Lee todos los campos vivos en un solo objeto listo para JS. */
    fun valores(vivos: List<CampoVivo>): JSONObject {
        val o = JSONObject()
        for (v in vivos) {
            try {
                o.put(v.clave, v.leer())
            } catch (err: Throwable) {
                Traza.anota("MensajeCampos.valores", err)
            }
        }
        return o
    }

    private fun etiqueta(ctx: Context, contenedor: LinearLayout, texto: String, ayuda: String) {
        if (texto.isBlank()) return
        val tv = TextView(ctx).apply {
            text = texto
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelMedium)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
        }
        val lp = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        )
        lp.topMargin = dp(ctx, 14f)
        contenedor.addView(tv, lp)

        if (ayuda.isNotBlank()) {
            val tvAyuda = TextView(ctx).apply {
                text = ayuda
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelSmall)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
                alpha = 0.75f
            }
            val lpA = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            lpA.topMargin = dp(ctx, 1f)
            contenedor.addView(tvAyuda, lpA)
        }
    }

    /**
     * Chips en una fila con scroll horizontal, no en rejilla que se
     * envuelve: envolver exige FlexboxLayout, que es una dependencia
     * más, y en un teléfono una fila que se desliza se recorre igual de
     * bien con el pulgar.
     */
    private fun pintarChips(
        ctx: Context,
        contenedor: LinearLayout,
        campo: JSONObject,
        clave: String
    ): CampoVivo {
        etiqueta(ctx, contenedor, campo.optString("etiqueta", ""), campo.optString("ayuda", ""))

        val opciones = campo.optJSONArray("opciones") ?: JSONArray()
        var seleccion = campo.optString("valor", "")

        val fila = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
        val scroll = HorizontalScrollView(ctx).apply {
            isHorizontalScrollBarEnabled = false
            addView(
                fila,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )
        }

        val chips = mutableListOf<Pair<String, TextView>>()

        fun repintar() {
            for ((valor, chip) in chips) {
                val activo = valor == seleccion
                chip.setBackgroundResource(
                    if (activo) R.drawable.ms_chip_activo else R.drawable.ms_chip_normal
                )
                chip.setTextColor(
                    ContextCompat.getColor(
                        ctx,
                        if (activo) R.color.cau_on_primary else R.color.cau_on_surface
                    )
                )
            }
        }

        for (i in 0 until opciones.length()) {
            val op = opciones.optJSONObject(i) ?: continue
            val valor = op.optString("v", "")
            val chip = TextView(ctx).apply {
                text = op.optString("l", valor)
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelMedium)
                gravity = Gravity.CENTER
                setPadding(dp(ctx, 14f), dp(ctx, 9f), dp(ctx, 14f), dp(ctx, 9f))
                isClickable = true
                isFocusable = true
                setOnClickListener {
                    seleccion = valor
                    repintar()
                }
            }
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            lp.marginEnd = dp(ctx, 6f)
            fila.addView(chip, lp)
            chips.add(valor to chip)
        }
        repintar()

        val lpScroll = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        )
        lpScroll.topMargin = dp(ctx, 6f)
        contenedor.addView(scroll, lpScroll)

        return CampoVivo(clave) { seleccion }
    }

    private fun pintarSwitch(
        ctx: Context,
        contenedor: LinearLayout,
        campo: JSONObject,
        clave: String
    ): CampoVivo {
        val sw = SwitchMaterial(ctx).apply {
            text = campo.optString("etiqueta", "")
            isChecked = campo.optBoolean("valor", false)
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
            thumbTintList = ColorStateList.valueOf(ContextCompat.getColor(ctx, R.color.cau_primary))
        }
        val lp = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        )
        lp.topMargin = dp(ctx, 14f)
        contenedor.addView(sw, lp)

        val ayuda = campo.optString("ayuda", "")
        if (ayuda.isNotBlank()) {
            val tv = TextView(ctx).apply {
                text = ayuda
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelSmall)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
            }
            val lpA = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            lpA.topMargin = dp(ctx, 1f)
            contenedor.addView(tv, lpA)
        }

        return CampoVivo(clave) { sw.isChecked }
    }

    private fun pintarEntrada(
        ctx: Context,
        contenedor: LinearLayout,
        campo: JSONObject,
        clave: String,
        numerico: Boolean
    ): CampoVivo {
        etiqueta(ctx, contenedor, campo.optString("etiqueta", ""), campo.optString("ayuda", ""))

        val lineas = campo.optInt("lineas", if (numerico) 1 else 3)
        val et = EditText(ctx).apply {
            setText(campo.optString("valor", ""))
            hint = campo.optString("pista", "")
            setBackgroundResource(R.drawable.ms_bg_input)
            setPadding(dp(ctx, 12f), dp(ctx, 11f), dp(ctx, 12f), dp(ctx, 11f))
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
            setHintTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
            if (numerico) {
                // Entero simple: el teclado numérico de Android no deja
                // colar comas ni signos de peso, que en el HTML dejaban
                // el campo en blanco sin avisar.
                inputType = InputType.TYPE_CLASS_NUMBER
                maxLines = 1
            } else {
                inputType = InputType.TYPE_CLASS_TEXT or
                    InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                    InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
                minLines = lineas
                maxLines = lineas + 4
                gravity = Gravity.TOP or Gravity.START
            }
        }
        val lp = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        )
        lp.topMargin = dp(ctx, 6f)
        contenedor.addView(et, lp)

        return CampoVivo(clave) { et.text?.toString()?.trim() ?: "" }
    }

    /** Fila de selección grande (¿A quién? / ¿Para qué?) de la pantalla. */
    fun pintarSelector(
        ctx: Context,
        fila: LinearLayout,
        opciones: JSONArray,
        seleccionado: String,
        alElegir: (String) -> Unit
    ) {
        fila.removeAllViews()
        for (i in 0 until opciones.length()) {
            val op = opciones.optJSONObject(i) ?: continue
            val valor = op.optString("v", "")
            val activo = valor == seleccionado
            val chip = TextView(ctx).apply {
                text = op.optString("l", valor)
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelMedium)
                gravity = Gravity.CENTER
                setPadding(dp(ctx, 12f), dp(ctx, 10f), dp(ctx, 12f), dp(ctx, 10f))
                setBackgroundResource(
                    if (activo) R.drawable.ms_chip_activo else R.drawable.ms_chip_normal
                )
                setTextColor(
                    ContextCompat.getColor(
                        ctx,
                        if (activo) R.color.cau_on_primary else R.color.cau_on_surface
                    )
                )
                isClickable = true
                isFocusable = true
                setOnClickListener { if (!activo) alElegir(valor) }
            }
            val lp = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            if (i > 0) lp.marginStart = dp(ctx, 6f)
            fila.addView(chip, lp)
        }
    }
}
