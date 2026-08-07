package mx.controla.convau

import android.content.Context
import android.content.res.ColorStateList
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.core.widget.TextViewCompat
import com.google.android.material.button.MaterialButton
import com.google.android.material.switchmaterial.SwitchMaterial
import org.json.JSONArray
import org.json.JSONObject

/**
 * RENDERIZADOR DE PANELES DE AJUSTES, DIRIGIDO POR ESQUEMA.
 *
 * POR QUÉ EXISTE: en el HTML hay diez paneles de ajustes y cada uno
 * está escrito a mano, con sus estilos en línea repetidos panel por
 * panel. Cambiar el aspecto de un campo de captura obligaba a buscar y
 * corregir la misma declaración de estilo diez veces, y en la práctica
 * nunca quedaban iguales.
 *
 * Aquí hay UN solo renderizador. Kotlin no sabe qué es una zona, una
 * plantilla ni una contraseña: JS manda qué campos tiene el panel y
 * esto los pinta. Es la misma decisión que MensajeCampos.kt tomó para
 * la pantalla #5, y por la misma razón — la regla del proyecto es que
 * JS calcula y Kotlin presenta.
 *
 * Tipos que entiende:
 *   nota    — párrafo explicativo, sin valor
 *   dato    — línea "etiqueta: valor", informativa
 *   mono    — bloque de diagnóstico monoespaciado
 *   texto   — captura (una o varias líneas), con chips de variable y
 *             botón de acción propio, ambos opcionales
 *   switch  — encendido/apagado, actúa de inmediato
 *   chips   — lista de elementos, con aspa para borrar si aplica
 *   boton   — acción del panel
 *   filas   — lista tocable (historial de rutas)
 */
object AjustesCampos {

    /** Un campo ya pintado y la forma de leer lo que tiene ahora. */
    class CampoVivo(val clave: String, val leer: () -> Any)

    fun dp(ctx: Context, valor: Float): Int =
        (valor * ctx.resources.displayMetrics.density).toInt()

    /**
     * Pinta el esquema completo dentro del contenedor.
     *
     * @param alAccionar clave de la acción, valor extra (zona a borrar,
     *        día tocado, estado del switch) y texto de confirmación.
     *        Quien confirma es la Activity, que es la que tiene ventana.
     */
    fun pintar(
        ctx: Context,
        contenedor: LinearLayout,
        campos: JSONArray,
        alAccionar: (clave: String, valor: String, confirmar: String) -> Unit
    ): List<CampoVivo> {
        contenedor.removeAllViews()
        val vivos = mutableListOf<CampoVivo>()

        for (i in 0 until campos.length()) {
            val campo = campos.optJSONObject(i) ?: continue
            when (campo.optString("tipo", "")) {
                "nota" -> nota(ctx, contenedor, campo)
                "dato" -> dato(ctx, contenedor, campo)
                "mono" -> mono(ctx, contenedor, campo)
                "texto" -> vivos.add(texto(ctx, contenedor, campo, alAccionar))
                "switch" -> vivos.add(interruptor(ctx, contenedor, campo, alAccionar))
                "chips" -> chips(ctx, contenedor, campo, alAccionar)
                "boton" -> boton(ctx, contenedor, campo, alAccionar)
                "filas" -> filas(ctx, contenedor, campo, alAccionar)
            }
        }
        return vivos
    }

    /** Lee todos los campos con valor en un solo objeto listo para JS. */
    fun valores(vivos: List<CampoVivo>): JSONObject {
        val o = JSONObject()
        for (v in vivos) {
            try {
                o.put(v.clave, v.leer())
            } catch (_: Throwable) {
            }
        }
        return o
    }

    private fun lp(ctx: Context, arriba: Float): LinearLayout.LayoutParams {
        val p = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        )
        p.topMargin = dp(ctx, arriba)
        return p
    }

    private fun etiqueta(ctx: Context, cont: LinearLayout, texto: String, ayuda: String) {
        if (texto.isNotBlank()) {
            val tv = TextView(ctx).apply {
                text = texto
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelSmall)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
                isAllCaps = true
                letterSpacing = 0.08f
            }
            cont.addView(tv, lp(ctx, 18f))
        }
        if (ayuda.isNotBlank()) {
            val tv = TextView(ctx).apply {
                text = ayuda
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelMedium)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
                alpha = 0.8f
            }
            cont.addView(tv, lp(ctx, 2f))
        }
    }

    private fun nota(ctx: Context, cont: LinearLayout, campo: JSONObject) {
        val tv = TextView(ctx).apply {
            text = campo.optString("texto", "")
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
            setLineSpacing(dp(ctx, 3f).toFloat(), 1f)
        }
        cont.addView(tv, lp(ctx, 16f))
    }

    private fun dato(ctx: Context, cont: LinearLayout, campo: JSONObject) {
        val fila = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundResource(R.drawable.aj_bg_card)
            setPadding(dp(ctx, 14f), dp(ctx, 12f), dp(ctx, 14f), dp(ctx, 12f))
        }
        val izq = TextView(ctx).apply {
            text = campo.optString("etiqueta", "")
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
        }
        val der = TextView(ctx).apply {
            text = campo.optString("valor", "—")
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_TitleSmall)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
            gravity = Gravity.END
        }
        fila.addView(izq, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        fila.addView(
            der,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )
        cont.addView(fila, lp(ctx, 12f))
    }

    private fun mono(ctx: Context, cont: LinearLayout, campo: JSONObject) {
        val texto = campo.optString("texto", "")
        if (texto.isBlank()) return
        val tv = TextView(ctx).apply {
            text = texto
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelSmall)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
            setBackgroundResource(R.drawable.aj_bg_mono)
            setPadding(dp(ctx, 12f), dp(ctx, 10f), dp(ctx, 12f), dp(ctx, 10f))
            setTextIsSelectable(true)
        }
        cont.addView(tv, lp(ctx, 12f))
    }

    private fun texto(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ): CampoVivo {
        val clave = campo.optString("clave", "")
        val accion = campo.optJSONObject("accion")

        // Etiqueta y, a su derecha, la acción propia del campo
        // (Restaurar en las plantillas). Va pegada a su campo y no al
        // pie del panel: en el HTML los cuatro botones "Restaurar"
        // vivían lejos de su recuadro y era fácil restaurar el que no
        // era.
        if (campo.optString("etiqueta", "").isNotBlank() && accion != null) {
            val fila = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
            val et = TextView(ctx).apply {
                text = campo.optString("etiqueta", "")
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelSmall)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
                isAllCaps = true
                letterSpacing = 0.08f
            }
            // Constructor de UN argumento a propósito. El de tres pide
            // un atributo de tema, y tomarlo prestado de otra librería
            // (borderlessButtonStyle vive en appcompat, no en material)
            // es justo la clase de dependencia cruzada que ya costó dos
            // builds con el tema del calendario. El aspecto plano se
            // consigue aquí, sin depender de nada.
            val btn = MaterialButton(ctx).apply {
                text = accion.optString("texto", "Restaurar")
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelLarge)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_primary))
                backgroundTintList = ColorStateList.valueOf(
                    ContextCompat.getColor(ctx, android.R.color.transparent)
                )
                isAllCaps = false
                minWidth = 0
                minHeight = 0
                insetTop = 0
                insetBottom = 0
                setPadding(dp(ctx, 8f), dp(ctx, 4f), dp(ctx, 8f), dp(ctx, 4f))
                setOnClickListener {
                    alAccionar(
                        accion.optString("clave", ""),
                        clave,
                        accion.optString("confirmar", "")
                    )
                }
            }
            fila.addView(
                et,
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            )
            fila.addView(
                btn,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )
            cont.addView(fila, lp(ctx, 18f))
            val ayuda = campo.optString("ayuda", "")
            if (ayuda.isNotBlank()) etiqueta(ctx, cont, "", ayuda)
        } else {
            etiqueta(ctx, cont, campo.optString("etiqueta", ""), campo.optString("ayuda", ""))
        }

        val lineas = campo.optInt("lineas", 1)
        val et = EditText(ctx).apply {
            setText(campo.optString("valor", ""))
            hint = campo.optString("pista", "")
            setBackgroundResource(R.drawable.aj_bg_input)
            setPadding(dp(ctx, 12f), dp(ctx, 11f), dp(ctx, 12f), dp(ctx, 11f))
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
            setHintTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
            when (campo.optString("teclado", "texto")) {
                "numero" -> {
                    inputType = InputType.TYPE_CLASS_NUMBER
                    maxLines = 1
                }
                "tel" -> {
                    inputType = InputType.TYPE_CLASS_PHONE
                    maxLines = 1
                }
                "clave" -> {
                    // Contraseña real: Android la oculta y NO la ofrece
                    // al autocompletado de texto, que es lo que pasaría
                    // con un campo de texto normal.
                    inputType = InputType.TYPE_CLASS_TEXT or
                        InputType.TYPE_TEXT_VARIATION_PASSWORD
                    maxLines = 1
                }
                else -> {
                    if (lineas > 1) {
                        inputType = InputType.TYPE_CLASS_TEXT or
                            InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                            InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
                        minLines = lineas
                        maxLines = lineas + 6
                        gravity = Gravity.TOP or Gravity.START
                    } else {
                        inputType = InputType.TYPE_CLASS_TEXT or
                            InputType.TYPE_TEXT_FLAG_CAP_WORDS
                        maxLines = 1
                    }
                }
            }
        }
        cont.addView(et, lp(ctx, 6f))

        // Chips de variable: insertan {nombre} donde está el cursor.
        // Mismo comportamiento que window.insertarVariable() del HTML,
        // que es lo que hace útil personalizar una plantilla sin
        // memorizarse los nombres de los campos.
        val variables = campo.optJSONArray("variables")
        if (variables != null && variables.length() > 0) {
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
            for (i in 0 until variables.length()) {
                val v = variables.optJSONObject(i) ?: continue
                val nombre = v.optString("v", "")
                val chip = TextView(ctx).apply {
                    text = v.optString("l", nombre)
                    TextViewCompat.setTextAppearance(
                        this, R.style.TextAppearance_ConvAU_LabelMedium
                    )
                    setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
                    setBackgroundResource(R.drawable.aj_bg_chip)
                    setPadding(dp(ctx, 12f), dp(ctx, 7f), dp(ctx, 12f), dp(ctx, 7f))
                    isClickable = true
                    setOnClickListener {
                        val inicio = et.selectionStart.coerceAtLeast(0)
                        val fin = et.selectionEnd.coerceAtLeast(inicio)
                        val marca = "{$nombre}"
                        et.text.replace(inicio, fin, marca)
                        et.setSelection(inicio + marca.length)
                    }
                }
                val p = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
                p.marginEnd = dp(ctx, 6f)
                fila.addView(chip, p)
            }
            cont.addView(scroll, lp(ctx, 6f))
        }

        return CampoVivo(clave) { et.text?.toString() ?: "" }
    }

    private fun interruptor(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ): CampoVivo {
        val clave = campo.optString("clave", "")
        val caja = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundResource(R.drawable.aj_bg_card)
            setPadding(dp(ctx, 14f), dp(ctx, 12f), dp(ctx, 14f), dp(ctx, 12f))
        }

        val sw = SwitchMaterial(ctx).apply {
            text = campo.optString("etiqueta", "")
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_TitleSmall)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
            thumbTintList = ColorStateList.valueOf(ContextCompat.getColor(ctx, R.color.cau_primary))
            isEnabled = campo.optBoolean("activo", true)
            // El listener se engancha DESPUÉS de fijar el estado: si se
            // hiciera antes, repintar el panel dispararía el listener
            // como si el gestor hubiera tocado el interruptor, y se
            // encendería y apagaría solo en bucle.
            isChecked = campo.optBoolean("valor", false)
        }
        sw.setOnCheckedChangeListener { _, marcado ->
            alAccionar(clave, if (marcado) "true" else "false", "")
        }
        caja.addView(
            sw,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        val ayuda = campo.optString("ayuda", "")
        if (ayuda.isNotBlank()) {
            val tv = TextView(ctx).apply {
                text = ayuda
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelMedium)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
            }
            caja.addView(tv, lp(ctx, 4f))
        }

        cont.addView(caja, lp(ctx, 10f))
        return CampoVivo(clave) { sw.isChecked }
    }

    /**
     * Lista de elementos con aspa para borrar. Se envuelve en filas de
     * ancho completo y no en una tira horizontal: una zona puede
     * llamarse "Fraccionamiento Los Encinos" y en una tira quedaría
     * fuera de pantalla, con su aspa de borrar inalcanzable.
     */
    private fun chips(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ) {
        etiqueta(ctx, cont, campo.optString("etiqueta", ""), campo.optString("ayuda", ""))

        val opciones = campo.optJSONArray("opciones") ?: JSONArray()
        if (opciones.length() == 0) {
            val tv = TextView(ctx).apply {
                text = campo.optString("vacio", "Todavía no hay nada aquí.")
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
            }
            cont.addView(tv, lp(ctx, 8f))
            return
        }

        val borrable = campo.optBoolean("borrable", false)
        val claveBorrar = campo.optString("claveBorrar", "")
        val confirmar = campo.optString("confirmar", "")

        for (i in 0 until opciones.length()) {
            val op = opciones.optJSONObject(i) ?: continue
            val valor = op.optString("v", "")
            val fila = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setBackgroundResource(R.drawable.aj_bg_chip)
                setPadding(dp(ctx, 14f), dp(ctx, 10f), dp(ctx, 8f), dp(ctx, 10f))
            }
            val tv = TextView(ctx).apply {
                text = op.optString("l", valor)
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
            }
            fila.addView(
                tv,
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            )
            if (borrable) {
                val aspa = ImageView(ctx).apply {
                    setImageResource(R.drawable.aj_ic_borrar)
                    imageTintList =
                        ColorStateList.valueOf(ContextCompat.getColor(ctx, R.color.cau_peligro))
                    setPadding(dp(ctx, 6f), dp(ctx, 6f), dp(ctx, 6f), dp(ctx, 6f))
                    isClickable = true
                    contentDescription = "Eliminar"
                    setOnClickListener {
                        alAccionar(claveBorrar, valor, confirmar.replace("{v}", valor))
                    }
                }
                fila.addView(
                    aspa,
                    LinearLayout.LayoutParams(dp(ctx, 32f), dp(ctx, 32f))
                )
            }
            cont.addView(fila, lp(ctx, if (i == 0) 8f else 6f))
        }
    }

    private fun boton(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ) {
        // El color se aplica a mano y no con un @style: los estilos de
        // Widget solo se pueden pasar por el constructor de tres
        // argumentos, que espera un ATRIBUTO de tema, no un estilo
        // suelto. Con tres estados, ramificar aquí es más corto y no
        // agrega ninguna declaración nueva al tema.
        //
        // Verde NUNCA aparece aquí: en esta app el verde significa
        // "cobrado" y nada más. Guardar una plantilla no es un cobro.
        val (fondo, tinta) = when (campo.optString("estilo", "primario")) {
            "peligro" -> R.color.cau_surface_variant to R.color.cau_peligro
            "secundario" -> R.color.cau_surface_variant to R.color.cau_on_surface
            else -> R.color.cau_primary to R.color.cau_on_primary
        }
        val btn = MaterialButton(ctx).apply {
            text = campo.optString("texto", "")
            isAllCaps = false
            cornerRadius = dp(ctx, 10f)
            backgroundTintList = ColorStateList.valueOf(ContextCompat.getColor(ctx, fondo))
            // La tipografía va ANTES del color: un TextAppearance puede
            // traer textColor propio y pisaría lo que se acaba de fijar.
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelLarge)
            setTextColor(ContextCompat.getColor(ctx, tinta))
            setOnClickListener {
                alAccionar(campo.optString("clave", ""), "", campo.optString("confirmar", ""))
            }
        }
        cont.addView(btn, lp(ctx, 16f))
    }

    /**
     * Lista tocable. La usa el historial de rutas, en sus dos niveles:
     * los días guardados y las paradas de un día. El mismo tipo de
     * campo sirve para los dos porque son la misma forma — una fila con
     * título, subtítulo y a veces una línea extra.
     */
    private fun filas(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ) {
        etiqueta(ctx, cont, campo.optString("etiqueta", ""), campo.optString("ayuda", ""))

        val lista = campo.optJSONArray("filas") ?: JSONArray()
        if (lista.length() == 0) {
            val tv = TextView(ctx).apply {
                text = campo.optString("vacio", "No hay nada que mostrar.")
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
                gravity = Gravity.CENTER
                setPadding(0, dp(ctx, 24f), 0, dp(ctx, 24f))
            }
            cont.addView(tv, lp(ctx, 8f))
            return
        }

        val claveFila = campo.optString("claveFila", "")

        for (i in 0 until lista.length()) {
            val f = lista.optJSONObject(i) ?: continue
            val caja = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setBackgroundResource(R.drawable.aj_bg_fila)
                setPadding(dp(ctx, 14f), dp(ctx, 12f), dp(ctx, 14f), dp(ctx, 12f))
            }

            val orden = f.optString("orden", "")
            if (orden.isNotBlank()) {
                val tvNum = TextView(ctx).apply {
                    text = orden
                    TextViewCompat.setTextAppearance(
                        this, R.style.TextAppearance_ConvAU_LabelMedium
                    )
                    setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
                    gravity = Gravity.CENTER
                }
                caja.addView(tvNum, LinearLayout.LayoutParams(dp(ctx, 26f), dp(ctx, 26f)))
            }

            val col = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
            col.addView(TextView(ctx).apply {
                text = f.optString("titulo", "")
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_TitleSmall)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
            })
            val sub = f.optString("sub", "")
            if (sub.isNotBlank()) {
                col.addView(TextView(ctx).apply {
                    text = sub
                    TextViewCompat.setTextAppearance(
                        this, R.style.TextAppearance_ConvAU_LabelMedium
                    )
                    setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
                }, lp(ctx, 2f))
            }
            val extra = f.optString("extra", "")
            if (extra.isNotBlank()) {
                col.addView(TextView(ctx).apply {
                    text = extra
                    TextViewCompat.setTextAppearance(
                        this, R.style.TextAppearance_ConvAU_LabelSmall
                    )
                    setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
                    alpha = 0.85f
                }, lp(ctx, 2f))
            }
            val pCol = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            if (orden.isNotBlank()) pCol.marginStart = dp(ctx, 10f)
            caja.addView(col, pCol)

            val valor = f.optString("clave", "")
            if (f.optBoolean("tocable", false) && claveFila.isNotBlank() && valor.isNotBlank()) {
                caja.addView(ImageView(ctx).apply {
                    setImageResource(R.drawable.aj_ic_chevron)
                    contentDescription = null
                }, LinearLayout.LayoutParams(dp(ctx, 20f), dp(ctx, 20f)))
                caja.isClickable = true
                caja.setOnClickListener { alAccionar(claveFila, valor, "") }
            }

            val p = lp(ctx, if (i == 0) 10f else 0f)
            p.bottomMargin = dp(ctx, 8f)
            cont.addView(caja, p)
        }
    }

    /** Aplica el tono del mensaje de resultado a su franja. */
    fun pintarMensaje(ctx: Context, vista: TextView, mensaje: JSONObject) {
        val texto = mensaje.optString("texto", "")
        if (texto.isBlank()) {
            vista.visibility = View.GONE
            return
        }
        vista.visibility = View.VISIBLE
        vista.text = texto
        val color = when (mensaje.optString("tono", "neutro")) {
            "ok" -> R.color.cau_exito
            "error" -> R.color.cau_peligro
            "aviso" -> R.color.cau_atencion
            else -> R.color.cau_on_surface
        }
        vista.setTextColor(ContextCompat.getColor(ctx, color))
    }
}
