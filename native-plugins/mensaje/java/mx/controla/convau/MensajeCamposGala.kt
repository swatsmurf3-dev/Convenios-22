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
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import com.google.android.material.switchmaterial.SwitchMaterial
import org.json.JSONArray
import org.json.JSONObject

/**
 * ═══════════════════════════════════════════════════════════════════
 * LOS CAMPOS DE LA HOJA MENSAJE EN GALA (v438) — hermano de MensajeCampos
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo usa MensajeSheet con Gala.MENSAJE. Entiende los MISMOS tipos de campo
 * que MensajeCampos (chips, switch, numero, texto y grupo), reparte en las
 * MISMAS secciones (seccionDe, ABIERTAS_DE_ENTRADA y traeDato son los de
 * MensajeCampos) y devuelve las mismas secciones vivas con los mismos
 * campos vivos: lo que se genera, se valida y se envía no sabe con cuál de
 * los dos se pintó. Con el interruptor apagado esta clase ni se toca.
 * PLAN-GALA.md §10.
 *
 * QUÉ CAMBIA: el dibujo. Secciones de vidrio con el título en serif, chips
 * que envuelven con la elegida en oro y su palomita (el color nunca va
 * solo), entradas de vidrio con el borde en oro al escribir, y los dos
 * selectores de arriba como controles segmentados.
 *
 * Kotlin presenta (CLAUDE.md §1): ninguna decisión del negocio vive aquí.
 */
object MensajeCamposGala {

    private fun dp(ctx: Context, v: Float): Int = Gala.dp(ctx, v)
    private fun col(ctx: Context, id: Int): Int = ContextCompat.getColor(ctx, id)

    private fun lp(ctx: Context, arriba: Float): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ).also { it.topMargin = dp(ctx, arriba) }

    private fun envolver(): LinearLayout.LayoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.WRAP_CONTENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
    )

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
            Traza.anota("MensajeCamposGala.toque", err)
        }
    }

    // ── Fondos ──────────────────────────────────────────────────────

    /** La sección: vidrio más claro abierta, más quieto plegada. */
    private fun fondoSeccion(ctx: Context, abierta: Boolean): Drawable =
        if (abierta) GalaPiezas.vidrio(ctx, 24f, Gala.tono(ctx, 0x0FFFFFFF), Gala.tono(ctx, 0x1FFFFFFF), conToque = false)
        else GalaPiezas.vidrio(ctx, 24f, Gala.tono(ctx, 0x08FFFFFF), Gala.tono(ctx, 0x14FFFFFF), conToque = false)

    /** La caja de texto: vidrio, y el borde en oro mientras se escribe. */
    fun fondoEntrada(ctx: Context): Drawable {
        fun forma(borde: Int) = GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, 16f)
            setColor(Gala.tono(ctx, 0x0AFFFFFF))
            setStroke(dp(ctx, 1f), borde)
        }
        return StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_focused), forma(Gala.tono(ctx, 0x99D9C08A)))
            addState(intArrayOf(), forma(Gala.tono(ctx, 0x1FFFFFFF)))
        }
    }

    /** Un aviso (la validación junto a su campo, o el de abajo): tarjeta ámbar. */
    fun fondoAviso(ctx: Context): Drawable = GradientDrawable().apply {
        val ambar = col(ctx, R.color.gala_ambar)
        cornerRadius = Gala.dpF(ctx, 16f)
        setColor(Gala.conAlfa(ambar, 0x14))
        setStroke(dp(ctx, 1f), Gala.conAlfa(ambar, 0x4D))
    }

    // ═════════════════════════════════════════════════════════════════
    // SECCIONES
    // ═════════════════════════════════════════════════════════════════

    /**
     * El mismo reparto y el mismo plegado que MensajeCampos.pintarSecciones;
     * la cabecera la pinta [pintarCabecera] (el `pintor` de la sección).
     */
    fun pintarSecciones(
        ctx: Context,
        contenedor: LinearLayout,
        campos: JSONArray,
        abiertoPrevio: Map<String, Boolean>,
        plantillaFija: Boolean,
        alCambiarChip: (String) -> Unit,
        alPedirFoto: (String) -> Unit
    ): List<MensajeCampos.SeccionViva> {
        contenedor.removeAllViews()

        // Reparto en secciones conservando el orden de declaración (como
        // MensajeCampos): un título que reaparece se une a su sección.
        val bloques = LinkedHashMap<String, MutableList<JSONObject>>()
        for (i in 0 until campos.length()) {
            val campo = campos.optJSONObject(i) ?: continue
            if (campo.optString("tipo", "") == "grupo") {
                val titulo = campo.optString("etiqueta", "Ajustes")
                val hijos = campo.optJSONArray("campos") ?: JSONArray()
                val lista = bloques.getOrPut(titulo) { mutableListOf() }
                for (j in 0 until hijos.length()) hijos.optJSONObject(j)?.let { lista.add(it) }
            } else {
                if (campo.optString("clave", "").isBlank()) continue
                bloques.getOrPut(MensajeCampos.seccionDe(campo)) { mutableListOf() }.add(campo)
            }
        }

        val secciones = mutableListOf<MensajeCampos.SeccionViva>()
        for ((titulo, lista) in bloques) {
            if (lista.isEmpty()) continue

            val tarjeta = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(ctx, 18f), dp(ctx, 6f), dp(ctx, 12f), dp(ctx, 6f))
            }
            // La flecha (en el lugar del rombo de la v432): gira al abrir.
            val flechaIcono = ImageView(ctx).apply {
                setImageResource(R.drawable.gala_ic_chevron)
                setColorFilter(col(ctx, R.color.gala_tenue))
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            val tituloTv = tv(ctx, titulo, Gala.serif(ctx), 23f, col(ctx, R.color.gala_tinta)).apply {
                includeFontPadding = false
                maxLines = 1
            }
            val resumenTv = tv(ctx, "", Gala.sans(ctx), 13f, col(ctx, R.color.gala_tenue)).apply {
                gravity = Gravity.END
                maxLines = 2
                ellipsize = TextUtils.TruncateAt.END
                visibility = View.GONE
            }
            val pildora = tv(ctx, "", Gala.sansSemi(ctx), 11.5f, col(ctx, R.color.gala_ambar)).apply {
                background = GradientDrawable().apply {
                    cornerRadius = Gala.dpF(ctx, 12f)
                    val ambar = col(ctx, R.color.gala_ambar)
                    setColor(Gala.conAlfa(ambar, 0x14))
                    setStroke(dp(ctx, 1f), Gala.conAlfa(ambar, 0x59))
                }
                setPadding(dp(ctx, 9f), dp(ctx, 3f), dp(ctx, 9f), dp(ctx, 3f))
                visibility = View.GONE
            }
            // La flecha de texto de la v432 no se usa en Gala: queda oculta
            // (MensajeSheet la sigue tocando al alternar).
            val flechaTexto = TextView(ctx).apply { visibility = View.GONE }

            val cabecera = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                minimumHeight = dp(ctx, 60f)
                isClickable = true
                isFocusable = true
                contentDescription = titulo
            }
            cabecera.addView(tituloTv, envolver())
            cabecera.addView(resumenTv, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).also {
                it.marginStart = dp(ctx, 12f)
            })
            cabecera.addView(pildora, envolver().also { it.marginStart = dp(ctx, 10f) })
            cabecera.addView(flechaTexto, envolver())
            cabecera.addView(flechaIcono, LinearLayout.LayoutParams(dp(ctx, 20f), dp(ctx, 20f)).also {
                it.marginStart = dp(ctx, 10f)
            })

            val cuerpo = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(0, 0, dp(ctx, 6f), dp(ctx, 14f))
            }
            tarjeta.addView(cabecera, lp(ctx, 0f))
            tarjeta.addView(cuerpo, lp(ctx, 0f))
            contenedor.addView(tarjeta, lp(ctx, 12f))

            val resumenes = mutableListOf<() -> String>()
            val eleccion = mutableListOf<() -> String>()
            val vivos = pintarCampos(ctx, cuerpo, lista, titulo, resumenes, eleccion, alCambiarChip, alPedirFoto)

            val cuantos = lista.count { MensajeCampos.traeDato(it) }
            if (cuantos > 0) {
                pildora.visibility = View.VISIBLE
                pildora.text = if (cuantos == 1) "1 dato" else "$cuantos datos"
            }

            // Con plantilla elegida los controles de la IA no se usan: se
            // pliegan y se atenúan, pero siguen tocables (como en la v432).
            val apagada = plantillaFija && titulo != "Qué mandar" && titulo != "A quién le llega"
            val abierta = abiertoPrevio[titulo] ?: (titulo in MensajeCampos.ABIERTAS_DE_ENTRADA || cuantos > 0)
            cuerpo.visibility = if (abierta && !apagada) View.VISIBLE else View.GONE
            tarjeta.alpha = if (apagada) 0.55f else 1f

            val seccion = MensajeCampos.SeccionViva(
                titulo, tarjeta, cabecera, cuerpo, flechaIcono, flechaTexto, resumenTv, pildora, vivos,
                pintor = { s, c -> pintarCabecera(s, c) },
                resumirEleccion = { eleccion.map { it() }.filter { it.isNotBlank() }.joinToString(" · ") }
            ) {
                resumenes.map { it() }.filter { it.isNotBlank() }.joinToString(" · ")
            }
            seccion.repintarCabecera(ctx)
            secciones.add(seccion)
        }
        return secciones
    }

    /** La cabecera de una sección en Gala: la flecha, el fondo y el resumen plegada. */
    fun pintarCabecera(s: MensajeCampos.SeccionViva, ctx: Context) {
        val abierta = s.abierta()
        s.rombo.rotation = if (abierta) 90f else 0f
        s.tarjeta.background = fondoSeccion(ctx, abierta)
        val resumen = s.resumen()
        s.resumenTv.visibility = if (!abierta && resumen.isNotBlank()) View.VISIBLE else View.GONE
        s.resumenTv.text = resumen
    }

    /** Al tocar la cabecera: la flecha y el fondo responden YA (la altura se anima después). */
    fun alAlternar(s: MensajeCampos.SeccionViva, ctx: Context, abrir: Boolean) {
        s.rombo.animate().rotation(if (abrir) 90f else 0f).setDuration(190L)
            .setInterpolator(Gala.curvaToque()).start()
        s.tarjeta.background = fondoSeccion(ctx, abrir)
        if (abrir) s.resumenTv.visibility = View.GONE
    }

    // ═════════════════════════════════════════════════════════════════
    // CAMPOS
    // ═════════════════════════════════════════════════════════════════

    private fun pintarCampos(
        ctx: Context,
        cuerpo: LinearLayout,
        lista: List<JSONObject>,
        seccion: String,
        resumenes: MutableList<() -> String>,
        eleccion: MutableList<() -> String>,
        alCambiarChip: (String) -> Unit,
        alPedirFoto: (String) -> Unit
    ): List<MensajeCampos.CampoVivo> {
        val vivos = mutableListOf<MensajeCampos.CampoVivo>()
        for (campo in lista) {
            val clave = campo.optString("clave", "")
            if (clave.isBlank()) continue
            val tipo = campo.optString("tipo", "")
            if (tipo !in TIPOS_ELECCION && tipo !in TIPOS_CAPTURA) continue
            // v446 · Cada campo en su caja, marcada: la hoja corta esconde las
            // de elección (van al renglón «Así va a salir») y deja las de captura.
            val cont = if (Gala.MENSAJE_CORTO) LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                tag = if (tipo in TIPOS_ELECCION) CAJA_ELECCION else CAJA_CAPTURA
                cuerpo.addView(this, lp(ctx, 0f))
            } else cuerpo
            val antes = resumenes.size
            when (tipo) {
                "chips" -> vivos.add(chips(ctx, cont, campo, clave, seccion, resumenes, alCambiarChip))
                "switch" -> vivos.add(interruptor(ctx, cont, campo, clave, seccion, resumenes))
                "numero" -> vivos.add(entrada(ctx, cont, campo, clave, seccion, resumenes, true, alPedirFoto))
                "texto" -> vivos.add(entrada(ctx, cont, campo, clave, seccion, resumenes, false, alPedirFoto))
            }
            if (tipo in TIPOS_ELECCION) for (i in antes until resumenes.size) eleccion.add(resumenes[i])
        }
        return vivos
    }

    private val TIPOS_ELECCION = setOf("chips", "switch")
    private val TIPOS_CAPTURA = setOf("numero", "texto")

    /** v446 · La marca de la caja de un campo (Gala.MENSAJE_CORTO). */
    const val CAJA_ELECCION = "eleccion"
    const val CAJA_CAPTURA = "captura"

    /** El rótulo espaciado de un campo («SITUACIÓN») y su ayuda. */
    private fun etiqueta(ctx: Context, cont: LinearLayout, texto: String, ayuda: String) {
        if (texto.isNotBlank()) {
            cont.addView(tv(ctx, texto, Gala.sansSemi(ctx), 10.5f, col(ctx, R.color.gala_tenue)).apply {
                isAllCaps = true
                letterSpacing = 0.2f
            }, lp(ctx, 16f))
        }
        if (ayuda.isNotBlank()) {
            cont.addView(tv(ctx, ayuda, Gala.sans(ctx), 12.5f, col(ctx, R.color.gala_apagado)).apply {
                setLineSpacing(0f, 1.3f)
            }, lp(ctx, if (texto.isNotBlank()) 3f else 12f))
        }
    }

    /**
     * Chips que envuelven, la elegida en oro con su palomita: el oro dice
     * cuál está puesta y la palomita lo confirma con forma (el color nunca
     * va solo, CLAUDE.md §12).
     */
    private fun chips(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        clave: String,
        seccion: String,
        resumenes: MutableList<() -> String>,
        alCambiar: (String) -> Unit
    ): MensajeCampos.CampoVivo {
        etiqueta(ctx, cont, campo.optString("etiqueta", ""), campo.optString("ayuda", ""))

        val opciones = campo.optJSONArray("opciones") ?: JSONArray()
        var seleccion = campo.optString("valor", "")
        val fila = FilaEnvolvente(ctx).apply {
            espacioX = dp(ctx, 8f)
            espacioY = dp(ctx, 8f)
        }

        class Chip(val valor: String, val caja: LinearLayout, val marca: ImageView, val texto: TextView)
        val lista = mutableListOf<Chip>()
        val etiquetas = HashMap<String, String>()

        fun repintar(animar: Boolean) {
            for (c in lista) {
                val activo = c.valor == seleccion
                c.caja.background = if (activo) {
                    RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x33FFFFFF)), GalaPiezas.oro(ctx, 22f), null)
                } else {
                    GalaPiezas.vidrio(ctx, 22f, Gala.tono(ctx, 0x0BFFFFFF), Gala.tono(ctx, 0x1FFFFFFF))
                }
                c.texto.setTextColor(col(ctx, if (activo) R.color.gala_sobre_oro else R.color.gala_secundario))
                c.texto.typeface = if (activo) Gala.sansSemi(ctx) else Gala.sansMedia(ctx)
                c.caja.isSelected = activo
                if (activo) {
                    if (c.marca.visibility != View.VISIBLE) {
                        c.marca.visibility = View.VISIBLE
                        if (animar) {
                            c.marca.alpha = 0f
                            c.marca.scaleX = 0.4f
                            c.marca.scaleY = 0.4f
                            c.marca.animate().alpha(1f).scaleX(1f).scaleY(1f)
                                .setInterpolator(Gala.curvaResorte()).setDuration(260L).start()
                        }
                    }
                } else {
                    c.marca.visibility = View.GONE
                }
            }
        }

        for (i in 0 until opciones.length()) {
            val op = opciones.optJSONObject(i) ?: continue
            val valor = op.optString("v", "")
            val texto = MensajeCampos.sinEmoji(op.optString("l", valor))
            etiquetas[valor] = texto
            val marca = ImageView(ctx).apply {
                setImageResource(R.drawable.gala_ic_palomita)
                setColorFilter(col(ctx, R.color.gala_sobre_oro))
                visibility = View.GONE
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            val t = tv(ctx, texto, Gala.sansMedia(ctx), 14.5f, col(ctx, R.color.gala_secundario))
            val caja = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                minimumHeight = dp(ctx, 48f)
                setPadding(dp(ctx, 16f), 0, dp(ctx, 16f), 0)
                contentDescription = texto
                comoBoton(this)
                setOnClickListener {
                    if (seleccion != valor) {
                        seleccion = valor
                        repintar(true)
                        alCambiar(clave)
                    }
                }
            }
            toque(caja)
            caja.addView(marca, LinearLayout.LayoutParams(dp(ctx, 15f), dp(ctx, 15f)).apply { marginEnd = dp(ctx, 7f) })
            caja.addView(t, envolver())
            fila.addView(caja)
            lista.add(Chip(valor, caja, marca, t))
        }
        repintar(false)
        cont.addView(fila, lp(ctx, 9f))

        resumenes.add { etiquetas[seleccion] ?: "" }
        return MensajeCampos.CampoVivo(clave, seccion, fila) { seleccion }
    }

    private fun interruptor(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        clave: String,
        seccion: String,
        resumenes: MutableList<() -> String>
    ): MensajeCampos.CampoVivo {
        val rotulo = MensajeCampos.sinEmoji(campo.optString("etiqueta", ""))
        val estados = arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf())
        val sw = SwitchMaterial(ctx).apply {
            text = rotulo
            typeface = Gala.sansSemi(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15.5f)
            setTextColor(col(ctx, R.color.gala_tinta))
            setUseMaterialThemeColors(false)
            thumbTintList = ColorStateList(estados, intArrayOf(col(ctx, R.color.gala_oro_brillo), col(ctx, R.color.gala_apagado)))
            trackTintList = ColorStateList(estados, intArrayOf(Gala.tono(ctx, 0x99D9C08A), Gala.tono(ctx, 0x26FFFFFF)))
            isChecked = campo.optBoolean("valor", false)
            minHeight = dp(ctx, 52f)
        }
        cont.addView(sw, lp(ctx, 12f))

        val ayuda = campo.optString("ayuda", "")
        if (ayuda.isNotBlank()) {
            cont.addView(tv(ctx, ayuda, Gala.sans(ctx), 12.5f, col(ctx, R.color.gala_apagado)).apply {
                setLineSpacing(0f, 1.3f)
                setPadding(0, 0, dp(ctx, 56f), 0)
            }, lp(ctx, 0f))
        }
        resumenes.add { if (sw.isChecked) rotulo else "" }
        return MensajeCampos.CampoVivo(clave, seccion, sw) { sw.isChecked }
    }

    private fun entrada(
        ctx: Context,
        cont: LinearLayout,
        campo: JSONObject,
        clave: String,
        seccion: String,
        resumenes: MutableList<() -> String>,
        numerico: Boolean,
        alPedirFoto: (String) -> Unit
    ): MensajeCampos.CampoVivo {
        etiqueta(ctx, cont, campo.optString("etiqueta", ""), campo.optString("ayuda", ""))

        val lineas = campo.optInt("lineas", if (numerico) 1 else 3)
        val et = EditText(ctx).apply {
            setText(campo.optString("valor", ""))
            hint = campo.optString("pista", "")
            background = fondoEntrada(ctx)
            setPadding(dp(ctx, 16f), dp(ctx, 14f), dp(ctx, 16f), dp(ctx, 14f))
            setTextColor(col(ctx, R.color.gala_tinta))
            setHintTextColor(col(ctx, R.color.gala_apagado))
            minHeight = dp(ctx, 52f)
            if (numerico) {
                // Entero simple: el teclado numérico no deja colar comas ni
                // signos de peso. El dinero, en serif (la cifra de Gala).
                inputType = InputType.TYPE_CLASS_NUMBER
                maxLines = 1
                typeface = Gala.serif(ctx)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 21f)
            } else {
                inputType = InputType.TYPE_CLASS_TEXT or
                    InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                    InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
                minLines = lineas
                maxLines = lineas + 4
                gravity = Gravity.TOP or Gravity.START
                typeface = Gala.sans(ctx)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
                setLineSpacing(0f, 1.25f)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                try {
                    textCursorDrawable = ContextCompat.getDrawable(ctx, R.drawable.gala_cursor)
                } catch (err: Throwable) {
                    Traza.anota("MensajeCamposGala.cursor", err)
                }
            }
        }
        cont.addView(et, lp(ctx, 8f))

        // ESCANEAR EN VEZ DE TECLEAR: solo el campo con `conFoto` (la
        // oferta de PAX). El estado («leyendo…», «falló») se ve aquí mismo.
        if (campo.optBoolean("conFoto", false)) {
            val fotoTexto = campo.optString("fotoTexto", "")
            val leyendo = fotoTexto.startsWith("🔄")
            val ambar = col(ctx, R.color.gala_ambar)
            val filaFoto = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                minimumHeight = dp(ctx, 48f)
                setPadding(dp(ctx, 4f), 0, dp(ctx, 10f), 0)
                alpha = if (leyendo) 0.6f else 1f
                if (!leyendo) {
                    comoBoton(this)
                    background = RippleDrawable(ColorStateList.valueOf(Gala.conAlfa(ambar, 0x29)), null,
                        GradientDrawable().apply { cornerRadius = Gala.dpF(ctx, 16f); setColor(Gala.tono(ctx, 0xFFFFFFFF)) })
                }
            }
            filaFoto.addView(ImageView(ctx).apply {
                setImageResource(R.drawable.gala_ic_camara)
                setColorFilter(ambar)
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }, LinearLayout.LayoutParams(dp(ctx, 20f), dp(ctx, 20f)).apply { marginEnd = dp(ctx, 10f) })
            filaFoto.addView(tv(ctx, fotoTexto.ifBlank { "Escanear plan de pago (PAX)" }, Gala.sansSemi(ctx), 13.5f, ambar), envolver())
            if (!leyendo) filaFoto.setOnClickListener { alPedirFoto(clave) }
            cont.addView(filaFoto, envolver().also { it.topMargin = dp(ctx, 4f) })
        }

        val esDinero = clave.contains("monto", true)
        resumenes.add {
            val v = et.text?.toString()?.trim() ?: ""
            when {
                v.isBlank() -> ""
                esDinero -> "$" + v
                v.length > 22 -> v.take(22) + "…"
                else -> v
            }
        }
        return MensajeCampos.CampoVivo(clave, seccion, et) { et.text?.toString()?.trim() ?: "" }
    }

    // ═════════════════════════════════════════════════════════════════
    // LOS DOS SELECTORES DE ARRIBA
    // ═════════════════════════════════════════════════════════════════

    /**
     * «A quién» y «Para qué» como controles segmentados del lienzo. El
     * elegido: vidrio claro (`dorado` = false) u oro (`dorado` = true), con
     * su texto en negrita: no solo el color dice cuál es.
     */
    fun pintarSegmentos(
        ctx: Context,
        fila: LinearLayout,
        opciones: JSONArray,
        seleccionado: String,
        dorado: Boolean,
        alElegir: (String) -> Unit
    ) {
        fila.removeAllViews()
        fila.background = GalaPiezas.vidrio(ctx, if (dorado) 28f else 26f, Gala.tono(ctx, 0x0BFFFFFF), Gala.tono(ctx, 0x17FFFFFF), conToque = false)
        for (i in 0 until opciones.length()) {
            val op = opciones.optJSONObject(i) ?: continue
            val valor = op.optString("v", "")
            val activo = valor == seleccionado
            val texto = MensajeCampos.sinEmoji(op.optString("l", valor))
            val seg = tv(ctx, texto,
                if (activo) Gala.sansNegrita(ctx) else Gala.sansSemi(ctx), 14.5f,
                col(ctx, when {
                    activo && dorado -> R.color.gala_sobre_oro
                    activo -> R.color.gala_tinta
                    else -> R.color.gala_tenue
                })).apply {
                gravity = Gravity.CENTER
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                setPadding(dp(ctx, 6f), 0, dp(ctx, 6f), 0)
                contentDescription = texto + if (activo) ", elegido" else ""
                isSelected = activo
                comoBoton(this)
                background = when {
                    activo && dorado -> GalaPiezas.oro(ctx, 22f)
                    activo -> GalaPiezas.vidrio(ctx, 21f, Gala.tono(ctx, 0x1AFFFFFF), Gala.tono(ctx, 0x24FFFFFF), conToque = false)
                    else -> RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x1FFFFFFF)), null,
                        GradientDrawable().apply { cornerRadius = Gala.dpF(ctx, 22f); setColor(Gala.tono(ctx, 0xFFFFFFFF)) })
                }
                if (activo && dorado) {
                    elevation = Gala.dpF(ctx, 4f)
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        outlineSpotShadowColor = col(ctx, R.color.gala_oro)
                        outlineAmbientShadowColor = col(ctx, R.color.gala_oro)
                    }
                }
                setOnClickListener { if (!activo) alElegir(valor) }
            }
            toque(seg)
            fila.addView(seg, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f))
        }
    }
}
