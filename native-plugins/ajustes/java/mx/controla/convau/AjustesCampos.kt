package mx.controla.convau

import android.content.Context
import android.content.res.ColorStateList
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.CheckBox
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
 *
 * Tres más, agregados para el Centro de envío (la última pantalla que
 * seguía siendo HTML). No son exclusivos suyos: cualquier panel futuro
 * puede usarlos, que es justo el motivo de ponerlos aquí en vez de
 * escribir una Activity aparte para una sola pantalla.
 *   opciones — chips de una sola elección; avisa a JS al elegir cuando
 *              el resto del panel depende de esa elección
 *   casillas — selección múltiple; el conteo se actualiza solo, sin ir
 *              y volver a JS en cada toque
 *   mensajes — una tarjeta por destinatario, con su texto editable, su
 *              estado y su casilla de "ya enviado"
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
                "dato" ->
                    if (campo.optBoolean("grande", false)) {
                        datoGrande(ctx, contenedor, campo, alAccionar)
                    } else {
                        dato(ctx, contenedor, campo)
                    }
                "mono" -> mono(ctx, contenedor, campo)
                "texto" -> vivos.add(texto(ctx, contenedor, campo, alAccionar))
                "switch" -> vivos.add(interruptor(ctx, contenedor, campo, alAccionar))
                "chips" -> chips(ctx, contenedor, campo, alAccionar)
                "boton" -> boton(ctx, contenedor, campo, alAccionar)
                "filas" -> filas(ctx, contenedor, campo, alAccionar)
                "zonas" -> zonas(ctx, contenedor, campo, alAccionar)
                // "relevo" no pinta nada aquí: lo lee AjustesPanelSheet
                // para configurar el botón anclado abajo, que vive fuera
                // del NestedScrollView.
                "relevo" -> Unit
                "opciones" -> vivos.add(opciones(ctx, contenedor, campo, alAccionar))
                "casillas" -> vivos.add(casillas(ctx, contenedor, campo))
                "mensajes" -> vivos.addAll(mensajes(ctx, contenedor, campo, alAccionar))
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
            } catch (err: Throwable) {
                Traza.anota("AjustesCampos.valores", err)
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

    /**
     * Traduce un nombre de tono del esquema a un color del tema. JS
     * nunca manda un color: manda para qué sirve, y aquí se decide con
     * qué se pinta. Así el rediseño de un color se hace en un XML y no
     * en seis sitios de JavaScript.
     */
    private fun colorDeTono(ctx: Context, tono: String): Int = ContextCompat.getColor(
        ctx,
        when (tono) {
            "exito" -> R.color.cau_exito
            "peligro" -> R.color.cau_peligro
            "atencion" -> R.color.cau_atencion
            "info" -> R.color.cau_info
            "primario" -> R.color.cau_primary
            "apagado" -> R.color.cau_on_surface_muted
            else -> R.color.cau_on_surface
        }
    )

    /**
     * DATO GRANDE — la cifra de cabecera del Centro de envío.
     *
     *   12 /43   ELEGIDOS                    Ver ▾
     *   ▇▇▇▇▇▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁
     *
     * Es el mismo tipo "dato" con `grande:true`, no uno nuevo: el
     * renglón etiqueta ↔ valor y esto contestan la misma pregunta —
     * cuánto llevas— y separarlos sería tener dos cosas que mantener
     * sincronizadas.
     *
     * La cifra va en Barlow Condensed porque es la familia del dinero y
     * de los números grandes; el rótulo en el estilo monoespaciado, que
     * es lo que alinea columnas de dígitos.
     */
    private fun datoGrande(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ) {
        val caja = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundResource(R.drawable.aj_bg_card)
            setPadding(dp(ctx, 14f), dp(ctx, 12f), dp(ctx, 14f), dp(ctx, 12f))
        }

        val linea = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.BOTTOM
        }

        val cifra = TextView(ctx).apply {
            text = campo.optString("valor", "0")
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_CifraGrande)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
            includeFontPadding = false
        }
        linea.addView(
            cifra,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        val total = campo.optString("total", "")
        if (total.isNotBlank()) {
            linea.addView(TextView(ctx).apply {
                text = total
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_CifraMedia)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
                includeFontPadding = false
            }, LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).also { it.marginStart = dp(ctx, 5f) })
        }

        val rotulo = TextView(ctx).apply {
            text = campo.optString("rotulo", campo.optString("etiqueta", ""))
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelSmall)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
            isAllCaps = true
            letterSpacing = 0.08f
        }
        linea.addView(
            rotulo,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).also {
                it.marginStart = dp(ctx, 8f)
                it.bottomMargin = dp(ctx, 2f)
            }
        )

        val accionTexto = campo.optString("accionTexto", "")
        val accionClave = campo.optString("accion", "")
        if (accionTexto.isNotBlank() && accionClave.isNotBlank()) {
            linea.addView(MaterialButton(ctx).apply {
                text = accionTexto
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelLarge)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_primary))
                backgroundTintList = ColorStateList.valueOf(
                    ContextCompat.getColor(ctx, android.R.color.transparent)
                )
                isAllCaps = false
                minWidth = 0
                minHeight = dp(ctx, 48f)   // área tocable: se usa de pie
                insetTop = 0
                insetBottom = 0
                setPadding(dp(ctx, 8f), 0, 0, 0)
                setOnClickListener { alAccionar(accionClave, "", "") }
            }, LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ))
        }

        caja.addView(
            linea,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        // Barra de avance. El ancho se reparte con dos pesos dentro de un
        // contenedor HORIZONTAL: en uno vertical, layout_weight reparte
        // ALTO y la barra saldría con ancho cero — invisible y encima
        // estirando el contenedor. Ya pasó una vez.
        val avance = campo.optDouble("progreso", -1.0)
        if (avance >= 0.0) {
            val pista = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                setBackgroundResource(R.drawable.aj_bg_barra)
            }
            val hecho = (avance.coerceIn(0.0, 1.0)).toFloat()
            val vHecho = View(ctx).apply {
                setBackgroundColor(colorDeTono(ctx, campo.optString("progresoTono", "primario")))
            }
            pista.addView(vHecho, LinearLayout.LayoutParams(0, dp(ctx, 3f), hecho))
            if (hecho < 1f) {
                pista.addView(View(ctx), LinearLayout.LayoutParams(0, dp(ctx, 3f), 1f - hecho))
            }
            caja.addView(pista, LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(ctx, 3f)
            ).also { it.topMargin = dp(ctx, 10f) })
        }

        cont.addView(caja, lp(ctx, 12f))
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

            // Columna derecha: el dinero de la cola. Mismo criterio que
            // en casillas — se añade aunque venga vacía, para que los
            // renglones de ruta no rompan la columna.
            val derecha = f.optString("derecha", "")
            if (campo.optBoolean("conDerecha", false)) {
                caja.addView(TextView(ctx).apply {
                    text = derecha
                    TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_Dinero)
                    setTextColor(colorDeTono(ctx, f.optString("derechaTono", "")))
                    gravity = Gravity.END
                    maxLines = 1
                }, LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).also { it.marginStart = dp(ctx, 8f) })
            }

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

    // ─────────────────────────────────────────────────────────────
    // Tipos del Centro de envío
    // ─────────────────────────────────────────────────────────────

    /**
     * OPCIONES — chips de una sola elección, en fila desplazable.
     *
     * Distinto de "chips", que es una lista de cosas guardadas con aspa
     * para borrarlas (las zonas). Esto es elegir uno entre varios: la
     * etapa, el tono, la zona por la que filtrar.
     *
     * "accion" es opcional y marca la diferencia entre las dos formas de
     * usarlo. Sin accion, la elección solo se guarda y viaja con el
     * siguiente evento — es lo correcto para tono y extensión, que no
     * cambian nada más de la pantalla. Con accion, se le avisa a JS al
     * momento, porque el resto del panel depende de eso: cambiar de zona
     * cambia la lista de clientes, y cambiar de origen (IA o plantilla)
     * cambia qué controles tienen sentido debajo.
     */
    private fun opciones(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ): CampoVivo {
        etiqueta(ctx, cont, campo.optString("etiqueta", ""), campo.optString("ayuda", ""))

        val clave = campo.optString("clave", "")
        val accion = campo.optString("accion", "")
        val lista = campo.optJSONArray("opciones") ?: JSONArray()
        var elegido = campo.optString("valor", "")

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
                val activo = valor == elegido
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

        for (i in 0 until lista.length()) {
            val op = lista.optJSONObject(i) ?: continue
            val valor = op.optString("v", "")
            val chip = TextView(ctx).apply {
                text = op.optString("l", valor)
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelMedium)
                gravity = Gravity.CENTER
                setPadding(dp(ctx, 14f), dp(ctx, 9f), dp(ctx, 14f), dp(ctx, 9f))
                isClickable = true
                isFocusable = true
                setOnClickListener {
                    if (valor != elegido) {
                        elegido = valor
                        repintar()
                        if (accion.isNotBlank()) alAccionar(accion, valor, "")
                    }
                }
            }
            val p = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            p.marginEnd = dp(ctx, 6f)
            fila.addView(chip, p)
            chips.add(valor to chip)
        }
        repintar()

        val lpScroll = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        )
        lpScroll.topMargin = dp(ctx, 6f)
        cont.addView(scroll, lpScroll)

        return CampoVivo(clave) { elegido }
    }

    /**
     * ZONAS — el renglón que abre la hoja del filtro de colonias.
     *
     * Aquí solo se dibuja la puerta: nombre, resumen de lo elegido y
     * chevrón. La hoja la abre AjustesPanelSheet al recibir la clave
     * `ajAbrirZonas`, igual que hace con el selector de archivos.
     *
     * POR QUÉ NO ES UNA FILA DE CHIPS. Con 12 o más colonias y nombres
     * de hasta 26 caracteres, una fila desplazable esconde medio catálogo
     * detrás de un gesto que nadie hace. Lo escaso en esta pantalla es el
     * ALTO: una puerta de 48dp cuesta un renglón; la parrilla completa,
     * cuatro clientes que dejas de ver.
     */
    private fun zonas(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ) {
        val caja = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundResource(R.drawable.aj_bg_card)
            setPadding(dp(ctx, 14f), dp(ctx, 12f), dp(ctx, 14f), dp(ctx, 12f))
            minimumHeight = dp(ctx, 48f)
            isClickable = true
            setOnClickListener { alAccionar("ajAbrirZonas", "", "") }
        }
        caja.addView(TextView(ctx).apply {
            text = campo.optString("etiqueta", "Zonas")
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
        }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))

        val activas = campo.optJSONArray("valor")?.length() ?: 0
        caja.addView(TextView(ctx).apply {
            text = campo.optString("resumen", if (activas == 0) "Todas" else "$activas zonas")
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_TitleSmall)
            setTextColor(
                ContextCompat.getColor(
                    ctx,
                    if (activas > 0) R.color.cau_primary else R.color.cau_on_surface_muted
                )
            )
            gravity = Gravity.END
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
        }, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ))
        caja.addView(ImageView(ctx).apply {
            setImageResource(R.drawable.aj_ic_chevron)
            contentDescription = null
        }, LinearLayout.LayoutParams(dp(ctx, 20f), dp(ctx, 20f)).also {
            it.marginStart = dp(ctx, 4f)
        })

        cont.addView(caja, lp(ctx, 12f))
    }

    /**
     * CASILLAS — selección múltiple con conteo vivo.
     *
     * Marcar y desmarcar NO le avisa a JS. Es a propósito: en una lista
     * de treinta pendientes, avisar en cada toque significaría repintar
     * el panel entero treinta veces y perder el punto de la lista donde
     * iba el gestor. Lo marcado viaja solo cuando de verdad hace falta —
     * dentro de valoresJson del siguiente evento, que es lo que ya hace
     * todo panel de esta pantalla.
     *
     * Por lo mismo el conteo y el botón de "marcar todos" se resuelven
     * aquí y no en JS: son presentación, no decisión.
     */
    private fun casillas(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject
    ): CampoVivo {
        val clave = campo.optString("clave", "")
        val items = campo.optJSONArray("items") ?: JSONArray()
        val etiquetaTexto = campo.optString("etiqueta", "")
        val cajas = mutableListOf<Pair<String, CheckBox>>()

        val cabecera = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val titulo = TextView(ctx).apply {
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelSmall)
            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
            isAllCaps = true
            letterSpacing = 0.08f
        }
        val btnTodos = MaterialButton(ctx).apply {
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
        }

        fun marcadas(): Int = cajas.count { it.second.isChecked }

        fun refrescar() {
            val n = marcadas()
            val rotulo = if (etiquetaTexto.isBlank()) {
                "$n seleccionados"
            } else {
                "$etiquetaTexto · $n de ${cajas.size}"
            }
            titulo.text = rotulo
            btnTodos.text = if (n == cajas.size && cajas.isNotEmpty()) "Ninguno" else "Todos"
        }

        btnTodos.setOnClickListener {
            val marcarTodos = marcadas() < cajas.size
            for ((_, caja) in cajas) caja.isChecked = marcarTodos
            refrescar()
        }

        cabecera.addView(
            titulo,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        )
        cabecera.addView(
            btnTodos,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )
        cont.addView(cabecera, lp(ctx, 18f))

        val vacio = campo.optString("vacio", "")
        if (items.length() == 0 && vacio.isNotBlank()) {
            cont.addView(TextView(ctx).apply {
                text = vacio
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
                gravity = Gravity.CENTER
                setPadding(dp(ctx, 12f), dp(ctx, 18f), dp(ctx, 12f), dp(ctx, 18f))
            }, lp(ctx, 8f))
        }

        for (i in 0 until items.length()) {
            val it0 = items.optJSONObject(i) ?: continue
            val valor = it0.optString("v", "")
            if (valor.isBlank()) continue

            val filaItem = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setBackgroundResource(R.drawable.aj_bg_card)
                setPadding(dp(ctx, 10f), dp(ctx, 8f), dp(ctx, 12f), dp(ctx, 8f))
            }
            val caja = CheckBox(ctx).apply {
                isChecked = it0.optBoolean("marcado", false)
                buttonTintList = ColorStateList.valueOf(
                    ContextCompat.getColor(ctx, R.color.cau_primary)
                )
                setOnCheckedChangeListener { _, _ -> refrescar() }
            }
            val col = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
            col.addView(TextView(ctx).apply {
                text = it0.optString("l", valor)
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_TitleSmall)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
                maxLines = 1
            })
            val sub = it0.optString("sub", "")
            if (sub.isNotBlank()) {
                col.addView(TextView(ctx).apply {
                    text = sub
                    TextViewCompat.setTextAppearance(
                        this, R.style.TextAppearance_ConvAU_LabelMedium
                    )
                    setTextColor(colorDeTono(ctx, it0.optString("subTono", "apagado")))
                    maxLines = 1
                })
            }

            filaItem.addView(
                caja,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )
            val pCol = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            pCol.marginStart = dp(ctx, 6f)
            filaItem.addView(col, pCol)

            // EL DINERO A LA DERECHA, y siempre reservando el sitio.
            //
            // Un cliente de RUTA no trae monto: manda cadena vacía. Si la
            // vista no se añadiera, su renglón quedaría hueco y la
            // columna de cifras se rompería justo donde el ojo la sigue
            // hacia abajo. Se añade igual, invisible, para que el ancho
            // no baile.
            val montoTxt = it0.optString("monto", "")
            filaItem.addView(TextView(ctx).apply {
                text = montoTxt
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_Dinero)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
                gravity = Gravity.END
                maxLines = 1
            }, LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).also { it.marginStart = dp(ctx, 8f) })

            // Tocar el renglón entero marca, no solo el cuadrito: en
            // campo se toca con el pulgar y a un cuadro de 18dp no le
            // atinas caminando.
            filaItem.isClickable = true
            filaItem.setOnClickListener { caja.isChecked = !caja.isChecked }

            val p = lp(ctx, 6f)
            cont.addView(filaItem, p)
            cajas.add(valor to caja)
        }
        refrescar()

        return CampoVivo(clave) {
            val arr = JSONArray()
            for ((valor, caja) in cajas) if (caja.isChecked) arr.put(valor)
            arr
        }
    }

    /**
     * MENSAJES — una tarjeta por destinatario: nombre, estado, el texto
     * ya generado (editable) y la casilla de "ya lo mandé".
     *
     * Devuelve DOS campos vivos y no uno: los textos van en un objeto
     * clave->texto y los ya enviados en un arreglo aparte, bajo
     * clave + "Enviados". Así JS recibe las dos cosas que necesita sin
     * tener que desarmar una estructura mezclada, y — lo que de verdad
     * importa — cada evento se lleva lo que el gestor acaba de escribir:
     * el panel se repinta completo en cada acción, y sin esto una
     * corrección hecha a mano se perdería al tocar "Enviar".
     */
    private fun mensajes(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ): List<CampoVivo> {
        val clave = campo.optString("clave", "")
        val accionMarcar = campo.optString("accionMarcar", "")
        val items = campo.optJSONArray("items") ?: JSONArray()

        etiqueta(ctx, cont, campo.optString("etiqueta", ""), campo.optString("ayuda", ""))

        val textos = mutableListOf<Pair<String, EditText>>()
        val enviados = mutableListOf<Pair<String, CheckBox>>()

        for (i in 0 until items.length()) {
            val it0 = items.optJSONObject(i) ?: continue
            val valor = it0.optString("v", "")
            if (valor.isBlank()) continue

            val estado = it0.optString("estado", "pendiente")
            val yaEnviado = estado == "enviado"

            val tarjeta = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                setBackgroundResource(R.drawable.aj_bg_card)
                setPadding(dp(ctx, 12f), dp(ctx, 10f), dp(ctx, 12f), dp(ctx, 12f))
                alpha = if (yaEnviado) 0.6f else 1f
            }

            val cabecera = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
            val marca = CheckBox(ctx).apply {
                isChecked = yaEnviado
                buttonTintList = ColorStateList.valueOf(
                    ContextCompat.getColor(ctx, R.color.cau_exito)
                )
                setOnClickListener {
                    if (accionMarcar.isNotBlank()) alAccionar(accionMarcar, valor, "")
                }
            }
            val col = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
            col.addView(TextView(ctx).apply {
                text = it0.optString("l", valor)
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_TitleSmall)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
                maxLines = 1
            })
            val sub = it0.optString("sub", "")
            if (sub.isNotBlank()) {
                col.addView(TextView(ctx).apply {
                    text = sub
                    TextViewCompat.setTextAppearance(
                        this, R.style.TextAppearance_ConvAU_LabelMedium
                    )
                    setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
                    maxLines = 1
                })
            }
            val insignia = TextView(ctx).apply {
                text = it0.optString("insignia", "")
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelSmall)
                setTextColor(
                    ContextCompat.getColor(
                        ctx,
                        when (estado) {
                            "enviado" -> R.color.cau_exito
                            "error" -> R.color.cau_peligro
                            "actual" -> R.color.cau_primary
                            else -> R.color.cau_on_surface_muted
                        }
                    )
                )
                gravity = Gravity.END
            }

            cabecera.addView(
                marca,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )
            val pCol = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            pCol.marginStart = dp(ctx, 4f)
            cabecera.addView(col, pCol)
            cabecera.addView(
                insignia,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )
            val montoTxt = it0.optString("monto", "")
            if (montoTxt.isNotBlank()) {
                cabecera.addView(TextView(ctx).apply {
                    text = montoTxt
                    TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_Dinero)
                    setTextColor(colorDeTono(ctx, it0.optString("montoTono", "primario")))
                    gravity = Gravity.END
                    maxLines = 1
                }, LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).also { it.marginStart = dp(ctx, 8f) })
            }
            tarjeta.addView(
                cabecera,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )

            val entrada = EditText(ctx).apply {
                setText(it0.optString("texto", ""))
                hint = "Sin mensaje generado — puedes escribirlo aquí"
                setBackgroundResource(R.drawable.aj_bg_input)
                setPadding(dp(ctx, 10f), dp(ctx, 9f), dp(ctx, 10f), dp(ctx, 9f))
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
                setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
                setHintTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
                inputType = InputType.TYPE_CLASS_TEXT or
                    InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                    InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
                minLines = 3
                maxLines = 12
                gravity = Gravity.TOP or Gravity.START
            }
            tarjeta.addView(entrada, lp(ctx, 8f))

            // BOTONES DENTRO DE LA TARJETA — "Guardar" y "Mandar", o
            // "Corregir" en la que está marcada.
            //
            // Van aquí y no como botones sueltos abajo porque el texto
            // que se manda es el de ESTA caja: un botón lejos del texto
            // que modifica es un botón que se toca creyendo que hace
            // otra cosa. El evento lleva la clave del cliente como valor,
            // así que JS sabe de quién habla sin buscar nada.
            val acciones = it0.optJSONArray("acciones")
            if (acciones != null && acciones.length() > 0) {
                val barra = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                }
                for (j in 0 until acciones.length()) {
                    val acc = acciones.optJSONObject(j) ?: continue
                    val claveAcc = acc.optString("clave", "")
                    if (claveAcc.isBlank()) continue
                    val primario = acc.optString("estilo", "secundario") == "primario"
                    val btn = MaterialButton(ctx).apply {
                        text = acc.optString("texto", "")
                        TextViewCompat.setTextAppearance(
                            this, R.style.TextAppearance_ConvAU_LabelLarge
                        )
                        isAllCaps = false
                        minHeight = dp(ctx, 48f)
                        insetTop = 0
                        insetBottom = 0
                        cornerRadius = dp(ctx, 10f)
                        if (primario) {
                            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_primary))
                            backgroundTintList = ColorStateList.valueOf(
                                ContextCompat.getColor(ctx, R.color.cau_primary)
                            )
                        } else {
                            setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface))
                            backgroundTintList = ColorStateList.valueOf(
                                ContextCompat.getColor(ctx, R.color.cau_surface_variant)
                            )
                        }
                        setOnClickListener { alAccionar(claveAcc, valor, "") }
                    }
                    val pBtn = LinearLayout.LayoutParams(
                        0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f
                    )
                    if (j > 0) pBtn.marginStart = dp(ctx, 8f)
                    barra.addView(btn, pBtn)
                }
                tarjeta.addView(barra, lp(ctx, 8f))
            }

            val pie = it0.optString("pie", "")
            if (pie.isNotBlank()) {
                tarjeta.addView(TextView(ctx).apply {
                    text = pie
                    TextViewCompat.setTextAppearance(
                        this, R.style.TextAppearance_ConvAU_LabelSmall
                    )
                    setTextColor(ContextCompat.getColor(ctx, R.color.cau_on_surface_muted))
                    isAllCaps = true
                    letterSpacing = 0.08f
                }, lp(ctx, 8f))
            }

            val p = lp(ctx, 8f)
            cont.addView(tarjeta, p)

            textos.add(valor to entrada)
            enviados.add(valor to marca)
        }

        val vivoTextos = CampoVivo(clave) {
            val o = JSONObject()
            for ((valor, entrada) in textos) o.put(valor, entrada.text.toString())
            o
        }
        val vivoEnviados = CampoVivo(clave + "Enviados") {
            val arr = JSONArray()
            for ((valor, marca) in enviados) if (marca.isChecked) arr.put(valor)
            arr
        }
        return listOf(vivoTextos, vivoEnviados)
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
