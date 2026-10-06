package mx.controla.convau

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.graphics.drawable.StateListDrawable
import android.os.Build
import android.text.InputType
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.CheckBox
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import com.google.android.material.switchmaterial.SwitchMaterial
import org.json.JSONArray
import org.json.JSONObject

/**
 * ═══════════════════════════════════════════════════════════════════
 * LOS CAMPOS DE UN PANEL EN GALA (v437) — el hermano de AjustesCampos
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo usa AjustesPanelSheet con Gala.PANELES. Entiende EXACTAMENTE los
 * mismos tipos de campo que AjustesCampos (nota, dato, mono, texto,
 * switch, chips, boton, filas, zonas, relevo, opciones, casillas,
 * mensajes) y devuelve los mismos campos vivos con las mismas claves: lo
 * capturado viaja igual a AjustesNativos o a JS, y el esquema no sabe con
 * cuál de los dos se pintó. Con el interruptor apagado esta clase ni se
 * toca y AjustesCampos de la v432 pinta como siempre. PLAN-GALA.md §9.
 *
 * QUÉ CAMBIA: solo el dibujo. Vidrio en vez de tarjetas grises, oro en
 * vez de naranja, la letra Gala, los renglones de una lista juntos en un
 * grupo de vidrio (como en Clientes) y la joya de cada zona. QUÉ NO: qué
 * campos hay, en qué orden, qué avisa cada toque, qué pregunta se hace
 * antes (la hace la Activity) y cómo se lee cada valor.
 *
 * Kotlin presenta (CLAUDE.md §1): ninguna decisión del negocio vive aquí.
 */
object AjustesCamposGala {

    private fun dp(ctx: Context, v: Float): Int = Gala.dp(ctx, v)
    private fun col(ctx: Context, id: Int): Int = ContextCompat.getColor(ctx, id)

    /**
     * Pinta el esquema completo dentro del contenedor. `animar`: la primera
     * vez que se abre el panel los campos suben en cascada; los repintados
     * (cada toque del Centro de envío repinta todo) no se mueven.
     */
    fun pintar(
        ctx: Context,
        contenedor: LinearLayout,
        campos: JSONArray,
        animar: Boolean,
        alAccionar: (clave: String, valor: String, confirmar: String) -> Unit
    ): List<AjustesCampos.CampoVivo> {
        contenedor.removeAllViews()
        val vivos = mutableListOf<AjustesCampos.CampoVivo>()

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
                // "relevo" no pinta nada aquí: lo lee AjustesPanelSheet.
                "relevo" -> Unit
                "opciones" -> vivos.add(opciones(ctx, contenedor, campo, alAccionar))
                "casillas" -> vivos.add(casillas(ctx, contenedor, campo))
                "mensajes" -> vivos.addAll(mensajes(ctx, contenedor, campo, alAccionar))
                CentroUno.TIPO_FALTAN -> faltan(ctx, contenedor, campo, alAccionar)
            }
        }

        if (animar) {
            for (i in 0 until contenedor.childCount) {
                GalaMov.subir(contenedor.getChildAt(i), 200L + 40L * minOf(i, 10), duracionMs = 650L)
            }
        }
        return vivos
    }

    // ═════════════════════════════════════════════════════════════════
    // PIEZAS
    // ═════════════════════════════════════════════════════════════════

    private fun lp(ctx: Context, arriba: Float): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ).also { it.topMargin = dp(ctx, arriba) }

    private fun envolver(): LinearLayout.LayoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.WRAP_CONTENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
    )

    /** Un texto con la letra, el tamaño y el color de Gala. */
    private fun tv(ctx: Context, t: String, letra: Typeface, sp: Float, color: Int): TextView =
        TextView(ctx).apply {
            text = t
            typeface = letra
            setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
            setTextColor(color)
        }

    /** Lo que se toca y no es un Button se anuncia como botón (TalkBack). */
    private fun comoBoton(v: View) {
        v.isClickable = true
        v.isFocusable = true
        v.accessibilityDelegate = object : View.AccessibilityDelegate() {
            override fun onInitializeAccessibilityNodeInfo(host: View, info: AccessibilityNodeInfo) {
                super.onInitializeAccessibilityNodeInfo(host, info)
                info.className = android.widget.Button::class.java.name
            }
        }
    }

    private fun toque(v: View) {
        try {
            v.stateListAnimator = android.animation.AnimatorInflater.loadStateListAnimator(v.context, R.animator.gala_toque)
        } catch (err: Throwable) {
            Traza.anota("AjustesCamposGala.toque", err)
        }
    }

    /** JS (o AjustesContrato) manda para qué sirve el color; aquí, con qué se pinta. */
    private fun colorDeTono(ctx: Context, tono: String): Int = col(
        ctx,
        when (tono) {
            "exito" -> R.color.gala_salvia
            "peligro" -> R.color.gala_rosa
            "atencion" -> R.color.gala_ambar
            "info" -> R.color.gala_acero
            "primario" -> R.color.gala_oro_claro
            "apagado" -> R.color.gala_tenue
            else -> R.color.gala_tinta
        }
    )

    private fun tarjeta(ctx: Context, radio: Float = 20f, tocable: Boolean = false): Drawable =
        GalaPiezas.vidrio(ctx, radio, conToque = tocable)

    /** La caja de texto: vidrio, y el borde en oro mientras se escribe. */
    private fun fondoEntrada(ctx: Context): Drawable {
        fun forma(borde: Int) = GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, 16f)
            setColor(Gala.tono(ctx, 0x0AFFFFFF))
            setStroke(dp(ctx, 1f), borde)
        }
        return StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_focused), forma(Gala.tono(ctx, 0x99D9C08A)))
            addState(intArrayOf(), forma(Gala.tono(ctx, 0x1AFFFFFF)))
        }
    }

    private fun entrada(ctx: Context): EditText = EditText(ctx).apply {
        background = fondoEntrada(ctx)
        typeface = Gala.sans(ctx)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 15.5f)
        setTextColor(col(ctx, R.color.gala_tinta))
        setHintTextColor(col(ctx, R.color.gala_apagado))
        minHeight = dp(ctx, 52f)
        setPadding(dp(ctx, 16f), dp(ctx, 14f), dp(ctx, 16f), dp(ctx, 14f))
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                textCursorDrawable = ContextCompat.getDrawable(ctx, R.drawable.gala_cursor)
            } catch (err: Throwable) {
                Traza.anota("AjustesCamposGala.cursor", err)
            }
        }
    }

    /** Casilla: oro marcada, tenue sin marcar (o el tono que se pida). */
    private fun casilla(ctx: Context, marcada: Int = col(ctx, R.color.gala_oro)): CheckBox = CheckBox(ctx).apply {
        buttonTintList = ColorStateList(
            arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()),
            intArrayOf(marcada, col(ctx, R.color.gala_apagado))
        )
        minimumWidth = dp(ctx, 48f)
        minimumHeight = dp(ctx, 48f)
    }

    /** El rótulo espaciado de un campo («NUEVA ZONA») y su ayuda. */
    private fun etiqueta(ctx: Context, cont: LinearLayout, texto: String, ayuda: String) {
        if (texto.isNotBlank()) cont.addView(rotulo(ctx, texto), lp(ctx, 22f))
        if (ayuda.isNotBlank()) {
            cont.addView(tv(ctx, ayuda, Gala.sans(ctx), 13f, col(ctx, R.color.gala_tenue)).apply {
                setLineSpacing(0f, 1.3f)
            }, lp(ctx, if (texto.isNotBlank()) 4f else 12f))
        }
    }

    private fun rotulo(ctx: Context, texto: String): TextView =
        tv(ctx, texto, Gala.sansSemi(ctx), 10.5f, col(ctx, R.color.gala_tenue)).apply {
            isAllCaps = true
            letterSpacing = 0.2f
        }

    /** Un botón de texto en oro claro (Restaurar, Todos, Ver…), con su área de 48dp. */
    private fun botonTexto(ctx: Context, texto: String): TextView =
        tv(ctx, texto, Gala.sansSemi(ctx), 14f, col(ctx, R.color.gala_oro_claro)).apply {
            gravity = Gravity.CENTER
            minHeight = dp(ctx, 48f)
            setPadding(dp(ctx, 10f), 0, dp(ctx, 10f), 0)
            background = RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x24D9C08A)), null,
                GradientDrawable().apply { cornerRadius = Gala.dpF(ctx, 24f); setColor(Gala.tono(ctx, 0xFFFFFFFF)) })
            comoBoton(this)
        }

    /**
     * Un botón Gala. `primario`: oro. `secundario`: vidrio. `peligro`: borde
     * y texto rosa. Verde NUNCA (en esta app el verde es «cobrado»).
     */
    private fun botonGala(ctx: Context, texto: String, estilo: String, alto: Float): TextView {
        val b = tv(ctx, texto, Gala.sansSemi(ctx), 15.5f, col(ctx, R.color.gala_tinta)).apply {
            gravity = Gravity.CENTER
            minHeight = dp(ctx, alto)
            maxLines = 2
            ellipsize = TextUtils.TruncateAt.END
            setPadding(dp(ctx, 18f), dp(ctx, 12f), dp(ctx, 18f), dp(ctx, 12f))
            comoBoton(this)
        }
        when (estilo) {
            "peligro" -> {
                val rosa = col(ctx, R.color.gala_rosa)
                b.setTextColor(rosa)
                b.background = RippleDrawable(ColorStateList.valueOf(Gala.conAlfa(rosa, 0x29)),
                    GradientDrawable().apply {
                        cornerRadius = Gala.dpF(ctx, 18f)
                        setColor(Gala.conAlfa(rosa, 0x0D))
                        setStroke(dp(ctx, 1f), Gala.conAlfa(rosa, 0x66))
                    }, null)
            }
            "secundario" -> {
                b.setTextColor(col(ctx, R.color.gala_secundario))
                b.background = tarjeta(ctx, 18f, tocable = true)
            }
            else -> {
                b.typeface = Gala.sansNegrita(ctx)
                b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
                b.setTextColor(col(ctx, R.color.gala_sobre_oro))
                b.background = RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x33FFFFFF)), GalaPiezas.oro(ctx, 18f), null)
                b.elevation = Gala.dpF(ctx, 6f)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    b.outlineSpotShadowColor = col(ctx, R.color.gala_oro)
                    b.outlineAmbientShadowColor = col(ctx, R.color.gala_oro)
                }
            }
        }
        toque(b)
        return b
    }

    private fun chevron(ctx: Context): ImageView = ImageView(ctx).apply {
        setImageResource(R.drawable.gala_ic_chevron)
        setColorFilter(col(ctx, R.color.gala_apagado))
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }

    /**
     * v447 · «Faltan N» del Centro de envío (CentroUno): un renglón con los
     * primeros nombres; tocarlo despliega la cola debajo (la flecha gira).
     */
    private fun faltan(ctx: Context, cont: LinearLayout, campo: JSONObject, alAccionar: (String, String, String) -> Unit) {
        val abierto = campo.optBoolean("abierto", false)
        val rotulo = campo.optString("etiqueta", "Faltan")
        val linea = campo.optString("texto", "")
        val caja = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            minimumHeight = dp(ctx, 64f)
            setPadding(dp(ctx, 18f), dp(ctx, 12f), dp(ctx, 14f), dp(ctx, 12f))
            background = GalaPiezas.vidrio(ctx, 22f)
            contentDescription = "$rotulo: $linea. " + if (abierto) "Toca para plegar." else "Toca para ver la cola."
            comoBoton(this)
            setOnClickListener { alAccionar(campo.optString("clave", CentroUno.CLAVE_FALTAN), "", "") }
        }
        toque(caja)
        val columna = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
        columna.addView(tv(ctx, rotulo, Gala.sansSemi(ctx), 10.5f, col(ctx, R.color.gala_oro)).apply {
            isAllCaps = true
            letterSpacing = 0.2f
        })
        columna.addView(tv(ctx, linea, Gala.sansMedia(ctx), 14.5f, col(ctx, R.color.gala_tinta)).apply {
            maxLines = 2
            ellipsize = android.text.TextUtils.TruncateAt.END
        }, lp(ctx, 4f))
        caja.addView(columna, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        caja.addView(chevron(ctx).apply { rotation = if (abierto) 90f else 0f },
            LinearLayout.LayoutParams(dp(ctx, 18f), dp(ctx, 18f)).also { it.marginStart = dp(ctx, 10f) })
        cont.addView(caja, lp(ctx, 16f))
    }

    /** El dinero, en serif, alineado a la derecha. */
    private fun dinero(ctx: Context, texto: String, color: Int): TextView =
        tv(ctx, texto, Gala.serif(ctx), 21f, color).apply {
            gravity = Gravity.END
            maxLines = 1
            includeFontPadding = false
        }

    /** La joya de una zona: su inicial en el color de la zona (el mismo de Clientes). */
    private fun joya(ctx: Context, zona: String, lado: Float): TextView {
        val j = tv(ctx, GalaJoyas.inicial(zona), Gala.serif(ctx), lado * 0.5f, col(ctx, R.color.gala_tinta)).apply {
            gravity = Gravity.CENTER
            includeFontPadding = false
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        GalaPiezas.joya(j, GalaJoyas.color(ctx, zona), punteado = GalaJoyas.esSinZona(zona), alfaBorde = 0x99)
        return j
    }

    /** Registra las zonas de la cartera para que cada joya salga del tono de Clientes. */
    private fun registrarJoyas() {
        try {
            FirebaseNativeBridge.clientesCrudosParaEspejo()?.let { GalaJoyas.registrarCrudos(it) }
        } catch (err: Throwable) {
            Traza.anota("AjustesCamposGala.joyas", err)
        }
    }

    private fun vacio(ctx: Context, cont: LinearLayout, texto: String) {
        cont.addView(tv(ctx, texto, Gala.sans(ctx), 14f, col(ctx, R.color.gala_tenue)).apply {
            gravity = Gravity.CENTER
            setPadding(dp(ctx, 16f), dp(ctx, 22f), dp(ctx, 16f), dp(ctx, 22f))
            background = tarjeta(ctx, 20f)
        }, lp(ctx, 10f))
    }

    // ═════════════════════════════════════════════════════════════════
    // LOS CAMPOS
    // ═════════════════════════════════════════════════════════════════

    private fun nota(ctx: Context, cont: LinearLayout, campo: JSONObject) {
        cont.addView(tv(ctx, campo.optString("texto", ""), Gala.sans(ctx), 14f, col(ctx, R.color.gala_tenue)).apply {
            setLineSpacing(0f, 1.4f)
        }, lp(ctx, 14f))
    }

    /** La cifra de cabecera del Centro de envío: «12 /43 ELEGIDOS» y su barra. */
    private fun datoGrande(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ) {
        val caja = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            background = GradientDrawable(
                GradientDrawable.Orientation.TL_BR, intArrayOf(Gala.tono(ctx, 0x1FD9C08A), Gala.tono(ctx, 0x09FFFFFF), Gala.tono(ctx, 0x09FFFFFF))
            ).apply {
                cornerRadius = Gala.dpF(ctx, 24f)
                setStroke(dp(ctx, 1f), Gala.tono(ctx, 0x38D9C08A))
            }
            setPadding(dp(ctx, 18f), dp(ctx, 14f), dp(ctx, 14f), dp(ctx, 16f))
        }

        val linea = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.BOTTOM
        }
        val cifra = tv(ctx, campo.optString("valor", "0"), Gala.serif(ctx), 54f, col(ctx, R.color.gala_tinta)).apply {
            includeFontPadding = false
            maxLines = 1
        }
        linea.addView(cifra, envolver())

        val total = campo.optString("total", "")
        if (total.isNotBlank()) {
            linea.addView(tv(ctx, total, Gala.serifItalica(ctx), 26f, col(ctx, R.color.gala_tenue)).apply {
                includeFontPadding = false
                maxLines = 1
            }, envolver().also {
                it.marginStart = dp(ctx, 6f)
                it.bottomMargin = dp(ctx, 4f)
            })
        }

        linea.addView(rotulo(ctx, campo.optString("rotulo", campo.optString("etiqueta", ""))),
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).also {
                it.marginStart = dp(ctx, 10f)
                it.bottomMargin = dp(ctx, 8f)
            })

        val accionTexto = campo.optString("accionTexto", "")
        val accionClave = campo.optString("accion", "")
        if (accionTexto.isNotBlank() && accionClave.isNotBlank()) {
            linea.addView(botonTexto(ctx, accionTexto).apply {
                setOnClickListener { alAccionar(accionClave, "", "") }
            }, envolver())
        }
        caja.addView(linea, lp(ctx, 0f))

        // La barra de avance: dos pesos en un contenedor HORIZONTAL (en uno
        // vertical el peso reparte alto y la barra sale con ancho cero).
        val avance = campo.optDouble("progreso", -1.0)
        if (avance >= 0.0) {
            val pista = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                background = GradientDrawable().apply {
                    cornerRadius = Gala.dpF(ctx, 2f)
                    setColor(Gala.tono(ctx, 0x1AFFFFFF))
                }
                clipToOutline = true
            }
            val hecho = avance.coerceIn(0.0, 1.0).toFloat()
            val tono = campo.optString("progresoTono", "primario")
            pista.addView(View(ctx).apply {
                background = if (tono == "primario") {
                    GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, intArrayOf(
                        col(ctx, R.color.gala_oro_boton_arriba), col(ctx, R.color.gala_oro_boton_abajo)
                    )).apply { cornerRadius = Gala.dpF(ctx, 2f) }
                } else {
                    GradientDrawable().apply { cornerRadius = Gala.dpF(ctx, 2f); setColor(colorDeTono(ctx, tono)) }
                }
            }, LinearLayout.LayoutParams(0, dp(ctx, 4f), hecho))
            if (hecho < 1f) pista.addView(View(ctx), LinearLayout.LayoutParams(0, dp(ctx, 4f), 1f - hecho))
            caja.addView(pista, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(ctx, 4f)).also {
                it.topMargin = dp(ctx, 14f)
            })
        }
        cont.addView(caja, lp(ctx, 14f))
    }

    private fun dato(ctx: Context, cont: LinearLayout, campo: JSONObject) {
        val fila = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = tarjeta(ctx, 18f)
            minimumHeight = dp(ctx, 52f)
            setPadding(dp(ctx, 16f), dp(ctx, 12f), dp(ctx, 16f), dp(ctx, 12f))
        }
        fila.addView(tv(ctx, campo.optString("etiqueta", ""), Gala.sans(ctx), 14.5f, col(ctx, R.color.gala_tenue)),
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        fila.addView(tv(ctx, campo.optString("valor", "—"), Gala.sansSemi(ctx), 15f, col(ctx, R.color.gala_tinta)).apply {
            gravity = Gravity.END
        }, envolver().also { it.marginStart = dp(ctx, 10f) })
        cont.addView(fila, lp(ctx, 10f))
    }

    private fun mono(ctx: Context, cont: LinearLayout, campo: JSONObject) {
        val texto = campo.optString("texto", "")
        if (texto.isBlank()) return
        cont.addView(tv(ctx, texto, Gala.mono(ctx), 11.5f, col(ctx, R.color.gala_secundario)).apply {
            background = GradientDrawable().apply {
                cornerRadius = Gala.dpF(ctx, 16f)
                setColor(Gala.tono(ctx, 0x730B0B0D))
                setStroke(dp(ctx, 1f), Gala.tono(ctx, 0x14FFFFFF))
            }
            setLineSpacing(0f, 1.25f)
            setPadding(dp(ctx, 14f), dp(ctx, 12f), dp(ctx, 14f), dp(ctx, 12f))
            setTextIsSelectable(true)
        }, lp(ctx, 10f))
    }

    private fun texto(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ): AjustesCampos.CampoVivo {
        val clave = campo.optString("clave", "")
        val accion = campo.optJSONObject("accion")

        // La acción propia del campo (Restaurar en las plantillas), pegada a
        // su rótulo y no al pie: lejos de su caja era fácil restaurar la que no era.
        if (campo.optString("etiqueta", "").isNotBlank() && accion != null) {
            val fila = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
            fila.addView(rotulo(ctx, campo.optString("etiqueta", "")),
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
            fila.addView(botonTexto(ctx, accion.optString("texto", "Restaurar")).apply {
                setOnClickListener {
                    alAccionar(accion.optString("clave", ""), clave, accion.optString("confirmar", ""))
                }
            }, envolver())
            cont.addView(fila, lp(ctx, 14f))
            val ayuda = campo.optString("ayuda", "")
            if (ayuda.isNotBlank()) etiqueta(ctx, cont, "", ayuda)
        } else {
            etiqueta(ctx, cont, campo.optString("etiqueta", ""), campo.optString("ayuda", ""))
        }

        val lineas = campo.optInt("lineas", 1)
        val et = entrada(ctx).apply {
            setText(campo.optString("valor", ""))
            hint = campo.optString("pista", "")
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
                    // Contraseña real: oculta y fuera del autocompletado.
                    inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
                    typeface = Gala.sans(ctx)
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
                        setLineSpacing(0f, 1.25f)
                    } else {
                        inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS
                        maxLines = 1
                    }
                }
            }
        }
        cont.addView(et, lp(ctx, 8f))

        // Chips de variable: insertan {nombre} donde está el cursor.
        val variables = campo.optJSONArray("variables")
        if (variables != null && variables.length() > 0) {
            val fila = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
            val scroll = HorizontalScrollView(ctx).apply {
                isHorizontalScrollBarEnabled = false
                clipToPadding = false
                addView(fila, envolver())
            }
            for (i in 0 until variables.length()) {
                val v = variables.optJSONObject(i) ?: continue
                val nombre = v.optString("v", "")
                val chip = tv(ctx, v.optString("l", nombre), Gala.sansMedia(ctx), 13.5f, col(ctx, R.color.gala_secundario)).apply {
                    gravity = Gravity.CENTER
                    minHeight = dp(ctx, 48f)
                    setPadding(dp(ctx, 14f), 0, dp(ctx, 14f), 0)
                    background = tarjeta(ctx, 24f, tocable = true)
                    contentDescription = "Insertar " + text
                    comoBoton(this)
                    setOnClickListener {
                        val inicio = et.selectionStart.coerceAtLeast(0)
                        val fin = et.selectionEnd.coerceAtLeast(inicio)
                        val marca = "{$nombre}"
                        et.text.replace(inicio, fin, marca)
                        et.setSelection(inicio + marca.length)
                    }
                }
                fila.addView(chip, envolver().also { it.marginEnd = dp(ctx, 8f) })
            }
            cont.addView(scroll, lp(ctx, 8f))
        }

        return AjustesCampos.CampoVivo(clave) { et.text?.toString() ?: "" }
    }

    private fun interruptor(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ): AjustesCampos.CampoVivo {
        val clave = campo.optString("clave", "")
        val caja = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            background = tarjeta(ctx, 20f)
            setPadding(dp(ctx, 16f), dp(ctx, 10f), dp(ctx, 12f), dp(ctx, 12f))
        }
        val estados = arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf())
        val sw = SwitchMaterial(ctx).apply {
            text = campo.optString("etiqueta", "")
            typeface = Gala.sansSemi(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15.5f)
            setTextColor(col(ctx, R.color.gala_tinta))
            setUseMaterialThemeColors(false)
            thumbTintList = ColorStateList(estados, intArrayOf(col(ctx, R.color.gala_oro_brillo), col(ctx, R.color.gala_apagado)))
            trackTintList = ColorStateList(estados, intArrayOf(Gala.tono(ctx, 0x99D9C08A), Gala.tono(ctx, 0x26FFFFFF)))
            minHeight = dp(ctx, 48f)
            isEnabled = campo.optBoolean("activo", true)
            // El oyente va DESPUÉS de fijar el estado: si no, repintar el panel
            // lo dispararía como si el gestor lo hubiera tocado.
            isChecked = campo.optBoolean("valor", false)
        }
        sw.setOnCheckedChangeListener { _, marcado ->
            alAccionar(clave, if (marcado) "true" else "false", "")
        }
        caja.addView(sw, lp(ctx, 0f))

        val ayuda = campo.optString("ayuda", "")
        if (ayuda.isNotBlank()) {
            caja.addView(tv(ctx, ayuda, Gala.sans(ctx), 13f, col(ctx, R.color.gala_tenue)).apply {
                setLineSpacing(0f, 1.3f)
                setPadding(0, 0, dp(ctx, 56f), 0)
            }, lp(ctx, 0f))
        }
        cont.addView(caja, lp(ctx, 10f))
        return AjustesCampos.CampoVivo(clave) { sw.isChecked }
    }

    /**
     * La lista de cosas guardadas con su bote para borrar (las zonas, y las
     * que absorbe un agrupamiento). Un grupo de vidrio, cada una con su
     * joya. Renglones de ancho completo: una zona puede llamarse
     * «Fraccionamiento Los Encinos» y su bote tiene que quedar a la mano.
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
            vacio(ctx, cont, campo.optString("vacio", "Todavía no hay nada aquí."))
            return
        }
        registrarJoyas()

        val borrable = campo.optBoolean("borrable", false)
        val claveBorrar = campo.optString("claveBorrar", "")
        val confirmar = campo.optString("confirmar", "")
        val ultima = opciones.length() - 1

        for (i in 0 until opciones.length()) {
            val op = opciones.optJSONObject(i) ?: continue
            val valor = op.optString("v", "")
            val nombre = op.optString("l", valor)
            val fila = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                background = GalaGrupo(ctx, i == 0, i == ultima)
                minimumHeight = dp(ctx, 64f)
                setPadding(dp(ctx, 14f), dp(ctx, 8f), dp(ctx, 6f), dp(ctx, 8f))
            }
            fila.addView(joya(ctx, nombre, 40f), LinearLayout.LayoutParams(dp(ctx, 40f), dp(ctx, 40f)))
            fila.addView(tv(ctx, nombre, Gala.sansSemi(ctx), 15.5f, col(ctx, R.color.gala_tinta)).apply {
                maxLines = 2
                ellipsize = TextUtils.TruncateAt.END
            }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).also {
                it.marginStart = dp(ctx, 14f)
            })
            if (borrable) {
                fila.addView(ImageView(ctx).apply {
                    setImageResource(R.drawable.gala_ic_basura)
                    setColorFilter(col(ctx, R.color.gala_apagado))
                    scaleType = ImageView.ScaleType.CENTER_INSIDE
                    setPadding(dp(ctx, 13f), dp(ctx, 13f), dp(ctx, 13f), dp(ctx, 13f))
                    background = RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x29F0B8B8)), null,
                        GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Gala.tono(ctx, 0xFFFFFFFF)) })
                    contentDescription = "Eliminar $nombre"
                    comoBoton(this)
                    setOnClickListener {
                        alAccionar(claveBorrar, valor, confirmar.replace("{v}", valor))
                    }
                }, LinearLayout.LayoutParams(dp(ctx, 48f), dp(ctx, 48f)))
            }
            fila.contentDescription = nombre
            cont.addView(fila, lp(ctx, if (i == 0) 10f else 0f))
        }
    }

    private fun boton(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ) {
        val estilo = campo.optString("estilo", "primario")
        val b = botonGala(ctx, campo.optString("texto", "").ifBlank { "Continuar" }, estilo,
            if (estilo == "primario" || estilo.isBlank()) 56f else 52f)
        b.setOnClickListener {
            alAccionar(campo.optString("clave", ""), "", campo.optString("confirmar", ""))
        }
        cont.addView(b, lp(ctx, 14f))
    }

    /**
     * Lista tocable (lo enviado hoy, la cola, el resumen del día): un grupo
     * de vidrio con título, subtítulo, a veces una línea extra y el dinero a
     * la derecha.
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
            vacio(ctx, cont, campo.optString("vacio", "No hay nada que mostrar."))
            return
        }
        val claveFila = campo.optString("claveFila", "")
        val ultima = lista.length() - 1

        for (i in 0 until lista.length()) {
            val f = lista.optJSONObject(i) ?: continue
            val valor = f.optString("clave", "")
            val tocable = f.optBoolean("tocable", false) && claveFila.isNotBlank() && valor.isNotBlank()
            val caja = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                background = if (tocable) GalaPiezas.renglon(ctx, i == 0, i == ultima) else GalaGrupo(ctx, i == 0, i == ultima)
                minimumHeight = dp(ctx, 56f)
                setPadding(dp(ctx, 16f), dp(ctx, 12f), dp(ctx, 14f), dp(ctx, 12f))
            }

            val orden = f.optString("orden", "")
            if (orden.isNotBlank()) {
                caja.addView(tv(ctx, orden, Gala.mono(ctx), 12f, col(ctx, R.color.gala_tenue)).apply {
                    gravity = Gravity.CENTER
                    background = GradientDrawable().apply {
                        shape = GradientDrawable.OVAL
                        setStroke(dp(ctx, 1f), Gala.tono(ctx, 0x24FFFFFF))
                    }
                }, LinearLayout.LayoutParams(dp(ctx, 28f), dp(ctx, 28f)))
            }

            val columna = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
            columna.addView(tv(ctx, f.optString("titulo", ""), Gala.sansSemi(ctx), 15f, col(ctx, R.color.gala_tinta)))
            val sub = f.optString("sub", "")
            if (sub.isNotBlank()) {
                columna.addView(tv(ctx, sub, Gala.sans(ctx), 13f, col(ctx, R.color.gala_tenue)), lp(ctx, 2f))
            }
            val extra = f.optString("extra", "")
            if (extra.isNotBlank()) {
                columna.addView(tv(ctx, extra, Gala.mono(ctx), 11f, col(ctx, R.color.gala_apagado)), lp(ctx, 3f))
            }
            caja.addView(columna, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).also {
                if (orden.isNotBlank()) it.marginStart = dp(ctx, 12f)
            })

            // El dinero de la cola: se añade aunque venga vacío (la ruta no
            // trae monto) para que la columna de cifras no se rompa.
            if (campo.optBoolean("conDerecha", false)) {
                val tono = f.optString("derechaTono", "")
                caja.addView(dinero(ctx, f.optString("derecha", ""),
                    if (tono.isBlank()) col(ctx, R.color.gala_tinta_numero) else colorDeTono(ctx, tono)),
                    envolver().also { it.marginStart = dp(ctx, 10f) })
            }

            if (tocable) {
                caja.addView(chevron(ctx), LinearLayout.LayoutParams(dp(ctx, 18f), dp(ctx, 18f)).also {
                    it.marginStart = dp(ctx, 6f)
                })
                caja.isClickable = true
                caja.isFocusable = true
                caja.setOnClickListener { alAccionar(claveFila, valor, "") }
            }
            cont.addView(caja, lp(ctx, if (i == 0) 10f else 0f))
        }
    }

    /**
     * OPCIONES — píldoras de una sola elección (etapa, tono, de dónde sale
     * el mensaje). Con `accion` se avisa al momento, porque el resto del
     * panel depende de la elección; sin ella, viaja con el siguiente evento.
     */
    private fun opciones(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ): AjustesCampos.CampoVivo {
        etiqueta(ctx, cont, campo.optString("etiqueta", ""), campo.optString("ayuda", ""))

        val clave = campo.optString("clave", "")
        val accion = campo.optString("accion", "")
        val lista = campo.optJSONArray("opciones") ?: JSONArray()
        var elegido = campo.optString("valor", "")

        val fila = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
        val scroll = HorizontalScrollView(ctx).apply {
            isHorizontalScrollBarEnabled = false
            clipToPadding = false
            addView(fila, envolver())
        }
        val chips = mutableListOf<Pair<String, TextView>>()

        fun repintar() {
            for ((valor, chip) in chips) {
                val activo = valor == elegido
                chip.background = if (activo) {
                    RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x33FFFFFF)), GalaPiezas.oro(ctx, 24f), null)
                } else {
                    tarjeta(ctx, 24f, tocable = true)
                }
                chip.typeface = if (activo) Gala.sansSemi(ctx) else Gala.sansMedia(ctx)
                chip.setTextColor(col(ctx, if (activo) R.color.gala_sobre_oro else R.color.gala_secundario))
                chip.isSelected = activo
            }
        }

        for (i in 0 until lista.length()) {
            val op = lista.optJSONObject(i) ?: continue
            val valor = op.optString("v", "")
            val chip = tv(ctx, op.optString("l", valor), Gala.sansMedia(ctx), 14f, col(ctx, R.color.gala_secundario)).apply {
                gravity = Gravity.CENTER
                minHeight = dp(ctx, 48f)
                setPadding(dp(ctx, 18f), 0, dp(ctx, 18f), 0)
                comoBoton(this)
                setOnClickListener {
                    if (valor != elegido) {
                        elegido = valor
                        repintar()
                        if (accion.isNotBlank()) alAccionar(accion, valor, "")
                    }
                }
            }
            toque(chip)
            fila.addView(chip, envolver().also { it.marginEnd = dp(ctx, 8f) })
            chips.add(valor to chip)
        }
        repintar()
        cont.addView(scroll, lp(ctx, 8f))
        return AjustesCampos.CampoVivo(clave) { elegido }
    }

    /** ZONAS — la puerta al filtro de colonias del Centro: «Zonas · Todas ›». */
    private fun zonas(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ) {
        val caja = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = tarjeta(ctx, 20f, tocable = true)
            minimumHeight = dp(ctx, 56f)
            setPadding(dp(ctx, 16f), dp(ctx, 12f), dp(ctx, 14f), dp(ctx, 12f))
            comoBoton(this)
            setOnClickListener { alAccionar("ajAbrirZonas", "", "") }
        }
        val etiquetaTxt = campo.optString("etiqueta", "Zonas")
        caja.addView(ImageView(ctx).apply {
            setImageResource(R.drawable.gala_ic_pin)
            setColorFilter(col(ctx, R.color.gala_oro))
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }, LinearLayout.LayoutParams(dp(ctx, 18f), dp(ctx, 18f)))
        caja.addView(tv(ctx, etiquetaTxt, Gala.sans(ctx), 15f, col(ctx, R.color.gala_tenue)),
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).also { it.marginStart = dp(ctx, 10f) })

        val activas = campo.optJSONArray("valor")?.length() ?: 0
        val resumen = campo.optString("resumen", if (activas == 0) "Todas" else "$activas zonas")
        caja.addView(tv(ctx, resumen, Gala.sansSemi(ctx), 15f,
            col(ctx, if (activas > 0) R.color.gala_oro_claro else R.color.gala_secundario)).apply {
            gravity = Gravity.END
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }, envolver())
        caja.addView(chevron(ctx), LinearLayout.LayoutParams(dp(ctx, 18f), dp(ctx, 18f)).also { it.marginStart = dp(ctx, 6f) })
        caja.contentDescription = "$etiquetaTxt: $resumen"
        toque(caja)
        cont.addView(caja, lp(ctx, 12f))
    }

    /**
     * CASILLAS — selección múltiple con conteo vivo. Marcar no le avisa a
     * nadie (repintar treinta veces perdería el lugar de la lista): lo
     * marcado viaja con el siguiente evento. El conteo y «Todos» se
     * resuelven aquí: son presentación.
     */
    private fun casillas(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject
    ): AjustesCampos.CampoVivo {
        val clave = campo.optString("clave", "")
        val items = campo.optJSONArray("items") ?: JSONArray()
        val etiquetaTexto = campo.optString("etiqueta", "")
        val cajas = mutableListOf<Pair<String, CheckBox>>()

        val cabecera = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val titulo = rotulo(ctx, "")
        val btnTodos = botonTexto(ctx, "Todos")

        fun marcadas(): Int = cajas.count { it.second.isChecked }

        fun refrescar() {
            val n = marcadas()
            titulo.text = if (etiquetaTexto.isBlank()) "$n seleccionados" else "$etiquetaTexto · $n de ${cajas.size}"
            btnTodos.text = if (n == cajas.size && cajas.isNotEmpty()) "Ninguno" else "Todos"
        }

        btnTodos.setOnClickListener {
            val marcarTodos = marcadas() < cajas.size
            for ((_, caja) in cajas) caja.isChecked = marcarTodos
            refrescar()
        }
        cabecera.addView(titulo, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        cabecera.addView(btnTodos, envolver())
        cont.addView(cabecera, lp(ctx, 16f))

        val vacioTxt = campo.optString("vacio", "")
        if (items.length() == 0 && vacioTxt.isNotBlank()) vacio(ctx, cont, vacioTxt)

        // Los válidos primero, para saber cuál es el último del grupo.
        val validos = (0 until items.length()).mapNotNull { items.optJSONObject(it) }
            .filter { it.optString("v", "").isNotBlank() }
        for ((i, it0) in validos.withIndex()) {
            val valor = it0.optString("v", "")
            val filaItem = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                background = GalaPiezas.renglon(ctx, i == 0, i == validos.lastIndex)
                minimumHeight = dp(ctx, 60f)
                setPadding(dp(ctx, 6f), dp(ctx, 6f), dp(ctx, 16f), dp(ctx, 6f))
            }
            val caja = casilla(ctx).apply {
                isChecked = it0.optBoolean("marcado", false)
                setOnCheckedChangeListener { _, _ -> refrescar() }
            }
            val columna = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
            columna.addView(tv(ctx, it0.optString("l", valor), Gala.sansSemi(ctx), 15f, col(ctx, R.color.gala_tinta)).apply {
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
            })
            val sub = it0.optString("sub", "")
            if (sub.isNotBlank()) {
                columna.addView(tv(ctx, sub, Gala.sans(ctx), 12.5f, colorDeTono(ctx, it0.optString("subTono", "apagado"))).apply {
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                }, lp(ctx, 2f))
            }
            filaItem.addView(caja, envolver())
            filaItem.addView(columna, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).also {
                it.marginStart = dp(ctx, 2f)
            })
            // El dinero a la derecha, y siempre reservando su sitio (la ruta
            // no trae monto: sin la vista, la columna de cifras bailaría).
            filaItem.addView(dinero(ctx, it0.optString("monto", ""), col(ctx, R.color.gala_tinta_numero)),
                envolver().also { it.marginStart = dp(ctx, 10f) })

            // Tocar el renglón entero marca: a un cuadro de 18dp no se le atina caminando.
            filaItem.isClickable = true
            filaItem.setOnClickListener { caja.isChecked = !caja.isChecked }
            cont.addView(filaItem, lp(ctx, if (i == 0) 10f else 0f))
            cajas.add(valor to caja)
        }
        refrescar()

        return AjustesCampos.CampoVivo(clave) {
            val arr = JSONArray()
            for ((valor, caja) in cajas) if (caja.isChecked) arr.put(valor)
            arr
        }
    }

    /**
     * MENSAJES — una tarjeta por cliente: nombre, estado, el texto generado
     * (editable), sus botones y la casilla de «ya lo mandé». Devuelve DOS
     * campos vivos, como AjustesCampos: los textos (clave) y los enviados
     * (clave + "Enviados"), para que cada evento se lleve lo corregido a mano.
     */
    private fun mensajes(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        alAccionar: (String, String, String) -> Unit
    ): List<AjustesCampos.CampoVivo> {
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

            val tarjetaV = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                background = if (estado == "actual") {
                    GalaPiezas.vidrio(ctx, 22f, Gala.tono(ctx, 0x0FD9C08A), Gala.tono(ctx, 0x59D9C08A), conToque = false)
                } else {
                    tarjeta(ctx, 22f)
                }
                setPadding(dp(ctx, 8f), dp(ctx, 6f), dp(ctx, 14f), dp(ctx, 14f))
                alpha = if (yaEnviado) 0.6f else 1f
            }

            val cabecera = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
            val marca = casilla(ctx, col(ctx, R.color.gala_salvia)).apply {
                isChecked = yaEnviado
                contentDescription = "Ya lo mandé"
                setOnClickListener {
                    if (accionMarcar.isNotBlank()) alAccionar(accionMarcar, valor, "")
                }
            }
            val columna = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
            columna.addView(tv(ctx, it0.optString("l", valor), Gala.sansSemi(ctx), 15f, col(ctx, R.color.gala_tinta)).apply {
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
            })
            val sub = it0.optString("sub", "")
            if (sub.isNotBlank()) {
                columna.addView(tv(ctx, sub, Gala.sans(ctx), 12.5f, col(ctx, R.color.gala_tenue)).apply {
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                }, lp(ctx, 2f))
            }
            val insignia = tv(ctx, it0.optString("insignia", ""), Gala.mono(ctx), 10.5f, col(
                ctx,
                when (estado) {
                    "enviado" -> R.color.gala_salvia
                    "error" -> R.color.gala_rosa
                    "actual" -> R.color.gala_oro
                    else -> R.color.gala_tenue
                }
            )).apply {
                isAllCaps = true
                letterSpacing = 0.1f
                gravity = Gravity.END
            }

            cabecera.addView(marca, envolver())
            cabecera.addView(columna, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).also {
                it.marginStart = dp(ctx, 2f)
            })
            cabecera.addView(insignia, envolver().also { it.marginStart = dp(ctx, 8f) })
            val montoTxt = it0.optString("monto", "")
            if (montoTxt.isNotBlank()) {
                cabecera.addView(dinero(ctx, montoTxt, colorDeTono(ctx, it0.optString("montoTono", "primario"))),
                    envolver().also { it.marginStart = dp(ctx, 10f) })
            }
            tarjetaV.addView(cabecera, lp(ctx, 0f))

            val cuerpo = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(ctx, 6f), 0, 0, 0)
            }
            val entradaV = entrada(ctx).apply {
                setText(it0.optString("texto", ""))
                hint = "Sin mensaje generado — puedes escribirlo aquí"
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f)
                setLineSpacing(0f, 1.25f)
                inputType = InputType.TYPE_CLASS_TEXT or
                    InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                    InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
                minLines = 3
                maxLines = 12
                gravity = Gravity.TOP or Gravity.START
            }
            cuerpo.addView(entradaV, lp(ctx, 6f))

            // Los botones DENTRO de la tarjeta: el texto que se manda es el de
            // ESTA caja. El evento lleva la clave del cliente como valor.
            val acciones = it0.optJSONArray("acciones")
            if (acciones != null && acciones.length() > 0) {
                val barra = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                }
                var primero = true
                for (j in 0 until acciones.length()) {
                    val acc = acciones.optJSONObject(j) ?: continue
                    val claveAcc = acc.optString("clave", "")
                    if (claveAcc.isBlank()) continue
                    val primario = acc.optString("estilo", "secundario") == "primario"
                    val btn = botonGala(ctx, acc.optString("texto", "").ifBlank { "Continuar" },
                        if (primario) "primario" else "secundario", 48f).apply {
                        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f)
                        maxLines = 1
                        setPadding(dp(ctx, 10f), dp(ctx, 8f), dp(ctx, 10f), dp(ctx, 8f))
                        setOnClickListener { alAccionar(claveAcc, valor, "") }
                    }
                    barra.addView(btn, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).also {
                        if (!primero) it.marginStart = dp(ctx, 8f)
                    })
                    primero = false
                }
                cuerpo.addView(barra, lp(ctx, 10f))
            }

            val pie = it0.optString("pie", "")
            if (pie.isNotBlank()) cuerpo.addView(rotulo(ctx, pie), lp(ctx, 10f))

            tarjetaV.addView(cuerpo, lp(ctx, 0f))
            cont.addView(tarjetaV, lp(ctx, 10f))

            textos.add(valor to entradaV)
            enviados.add(valor to marca)
        }

        val vivoTextos = AjustesCampos.CampoVivo(clave) {
            val o = JSONObject()
            for ((valor, e) in textos) o.put(valor, e.text.toString())
            o
        }
        val vivoEnviados = AjustesCampos.CampoVivo(clave + "Enviados") {
            val arr = JSONArray()
            for ((valor, m) in enviados) if (m.isChecked) arr.put(valor)
            arr
        }
        return listOf(vivoTextos, vivoEnviados)
    }

    /** La franja de resultado: vidrio del tono del mensaje (listo, error, aviso). */
    fun pintarMensaje(ctx: Context, vista: TextView, mensaje: JSONObject) {
        val texto = mensaje.optString("texto", "")
        if (texto.isBlank()) {
            vista.visibility = View.GONE
            return
        }
        vista.visibility = View.VISIBLE
        vista.text = texto
        val tono = when (mensaje.optString("tono", "neutro")) {
            "ok" -> col(ctx, R.color.gala_salvia)
            "error" -> col(ctx, R.color.gala_rosa)
            "aviso" -> col(ctx, R.color.gala_ambar)
            else -> 0
        }
        vista.setTextColor(if (tono == 0) col(ctx, R.color.gala_tinta) else tono)
        vista.background = if (tono == 0) {
            tarjeta(ctx, 18f)
        } else {
            GradientDrawable().apply {
                cornerRadius = Gala.dpF(ctx, 18f)
                setColor(Gala.conAlfa(tono, 0x14))
                setStroke(dp(ctx, 1f), Gala.conAlfa(tono, 0x4D))
            }
        }
    }
}
