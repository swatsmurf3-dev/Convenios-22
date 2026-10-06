package mx.controla.convau

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.Drawable
import android.graphics.drawable.RippleDrawable
import android.text.TextUtils
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import java.util.TimeZone

/**
 * FichaConsultaVista — las secciones de la ficha para consultar (v456,
 * Gala.FICHA_CONSULTA). Las mete en la columna de la ficha Gala
 * (FichaHojaGala) sin mover lo que ya estaba:
 *
 *  · Después de los datos: «Contacto» (el último mensaje con su texto,
 *    cuántos este mes y cuándo puedes volver a escribirle), «Del banco» con
 *    la fecha de los datos y «Lo que sabes».
 *  · En lugar de «Mensajes recientes» (los siete días): «Historial de
 *    contacto», 30 días.
 *  · Después: «Referencias», para localizarlo, con copiar y «Recado».
 *
 * Qué dice cada cosa lo deciden FichaConsulta y Contacto (nucleo, JUnit);
 * los intentos los junta ContactoLector. Aquí solo se dibuja. Ninguna rama
 * deja un texto vacío (CLAUDE.md §8).
 */
internal class FichaConsultaVista(
    private val hoja: ClienteSheet,
    private val columna: LinearLayout,
    private val avisar: (String) -> Unit,
) {
    private val ctx: Context = columna.context
    private val arriba = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
    private val historial = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
    private val referencias = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }

    private fun color(id: Int) = ContextCompat.getColor(ctx, id)
    private val cTinta = color(R.color.gala_tinta)
    private val cTenue = color(R.color.gala_tenue)
    private val cOroClaro = color(R.color.gala_oro_claro)
    private fun dp(v: Float) = Gala.dp(ctx, v)

    /** Mete los tres bloques: `arriba` después de `datos`; historial y referencias en lugar de la semana. */
    fun montar(datos: View, semanaTarjeta: View) {
        val iDatos = columna.indexOfChild(datos)
        columna.addView(arriba, iDatos + 1, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        val iSemana = columna.indexOfChild(semanaTarjeta)
        // La cabecera «Mensajes recientes» es la vista de antes de su tarjeta.
        if (iSemana > 0) columna.getChildAt(iSemana - 1).visibility = View.GONE
        semanaTarjeta.visibility = View.GONE
        val lp = { LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT) }
        columna.addView(historial, iSemana + 1, lp())
        columna.addView(referencias, iSemana + 2, lp())
    }

    fun pintar(clienteId: String, telefono: String) {
        val ahora = System.currentTimeMillis()
        val zona = TimeZone.getDefault()
        val crudo = try {
            FirebaseNativeBridge.clientesCrudosParaEspejo()?.firstOrNull { it.first == clienteId }?.second
        } catch (err: Throwable) {
            Traza.anota("FichaConsultaVista.crudo", err)
            null
        } ?: emptyMap()
        val intentos = try { ContactoLector(ctx).de(clienteId, telefono) } catch (err: Throwable) {
            Traza.anota("FichaConsultaVista.intentos", err)
            emptyList()
        }
        val ultimo = try {
            val datos = PrefsNativas.contexto() ?: ctx.applicationContext
            val clave = MensajeCrudo.claveHistorial(mapOf("telefono" to telefono), clienteId)
            FichaConsulta.ultimoMensaje(MemoriaIA.leer(datos, AjustesContrato.PREFIJO_HISTORIAL + clave))
        } catch (err: Throwable) {
            Traza.anota("FichaConsultaVista.ultimo", err)
            null
        }
        pintarArriba(crudo, intentos, ultimo, ahora, zona)
        pintarHistorial(intentos, zona)
        pintarReferencias(clienteId, FichaConsulta.referencias(crudo["referencias"]))
    }

    // ── Piezas ───────────────────────────────────────────────────────

    private fun encabezado(titulo: String, derecha: String?): View = LinearLayout(ctx).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.BOTTOM
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            topMargin = dp(26f)
        }
        addView(TextView(ctx).apply {
            setTextAppearance(R.style.TextAppearance_Gala_Seccion)
            text = titulo
        }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        if (derecha != null) addView(TextView(ctx).apply {
            setTextAppearance(R.style.TextAppearance_Gala_Nota)
            text = derecha
        })
    }

    private fun tarjeta(): LinearLayout = LinearLayout(ctx).apply {
        orientation = LinearLayout.VERTICAL
        background = GalaPiezas.vidrio(ctx, 26f, Gala.tono(ctx, 0x0AFFFFFF), Gala.tono(ctx, 0x14FFFFFF), conToque = false)
        setPadding(dp(16f), dp(14f), dp(16f), dp(16f))
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            topMargin = dp(12f)
        }
    }

    private fun texto(estilo: Int, t: String, tinta: Int? = null, arriba: Float = 0f): TextView = TextView(ctx).apply {
        setTextAppearance(estilo)
        text = t
        if (tinta != null) setTextColor(tinta)
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            topMargin = dp(arriba)
        }
    }

    private fun icono(id: Int, tinte: Int, ladoDp: Float): Drawable? =
        ContextCompat.getDrawable(ctx, id)?.mutate()?.apply {
            val l = dp(ladoDp)
            setBounds(0, 0, l, l)
            setTint(tinte)
        }

    // ── Contacto, del banco, lo que sabes ────────────────────────────

    private fun pintarArriba(crudo: Map<String, Any?>, intentos: List<Contacto.Intento>, ultimo: Pair<Long, String>?, ahora: Long, zona: TimeZone) {
        arriba.removeAllViews()

        arriba.addView(encabezado("Contacto", null))
        val c = tarjeta()
        if (ultimo != null) {
            c.addView(texto(R.style.TextAppearance_Gala_Texto, FichaConsulta.tituloUltimo(ultimo.first, ahora, zona), cTinta).apply {
                typeface = Gala.sansSemi(ctx)
            })
            c.addView(texto(R.style.TextAppearance_Gala_Nota, ultimo.second.replace(Regex("\\s+"), " "), arriba = 4f).apply {
                maxLines = 2
                ellipsize = TextUtils.TruncateAt.END
            })
        } else {
            c.addView(texto(R.style.TextAppearance_Gala_Texto, "Sin mensajes en los últimos 30 días", cTenue))
        }
        Contacto.esteMes(intentos, ahora, zona)?.let { c.addView(texto(R.style.TextAppearance_Gala_Texto, it, arriba = 10f)) }
        c.addView(texto(R.style.TextAppearance_Gala_Texto, Contacto.cuandoEscribir(intentos, ahora, zona), cOroClaro, arriba = 10f).apply {
            typeface = Gala.sansSemi(ctx)
            compoundDrawablePadding = dp(8f)
            setCompoundDrawablesRelative(icono(R.drawable.gala_ic_reloj, cOroClaro, 15f), null, null, null)
        })
        arriba.addView(c)

        FichaConsulta.banco(crudo)?.let { b ->
            arriba.addView(encabezado("Del banco", b.fecha))
            val t = tarjeta()
            val fila = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
            for ((valor, rotulo) in b.cifras) {
                fila.addView(LinearLayout(ctx).apply {
                    orientation = LinearLayout.VERTICAL
                    contentDescription = "$rotulo: $valor"
                    addView(TextView(ctx).apply {
                        setTextAppearance(R.style.TextAppearance_Gala_CifraChica)
                        text = valor
                        maxLines = 1
                        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                    })
                    addView(TextView(ctx).apply {
                        setTextAppearance(R.style.TextAppearance_Gala_Nota)
                        text = rotulo
                        maxLines = 1
                        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                    })
                }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
            }
            t.addView(fila)
            arriba.addView(t)
        }

        val sabes = FichaConsulta.sabes(crudo["sabes"]).take(5)
        if (sabes.isNotEmpty()) {
            arriba.addView(encabezado("Lo que sabes", "de «Detalles a saber»"))
            val t = tarjeta()
            for ((i, s) in sabes.withIndex()) {
                t.addView(texto(R.style.TextAppearance_Gala_Texto, FichaConsulta.diaCorto(s.fecha) + " · " + s.texto, arriba = if (i == 0) 0f else 8f))
            }
            arriba.addView(t)
        }
    }

    // ── El historial ─────────────────────────────────────────────────

    private fun pintarHistorial(intentos: List<Contacto.Intento>, zona: TimeZone) {
        historial.removeAllViews()
        historial.addView(encabezado("Historial de contacto", "30 días"))
        val t = tarjeta()
        val renglones = Contacto.historial(intentos, zona)
        if (renglones.isEmpty()) {
            t.addView(texto(R.style.TextAppearance_Gala_Texto, "Sin intentos en los últimos 30 días", cTenue))
        }
        for ((i, r) in renglones.take(12).withIndex()) {
            val oro = r.tipo == Contacto.Tipo.ESCRITO || r.tipo == Contacto.Tipo.RECADO
            val tinta = if (oro) cOroClaro else cTenue
            val ic = when (r.tipo) {
                Contacto.Tipo.ESCRITO -> R.drawable.gala_ic_palomita
                Contacto.Tipo.RECADO -> R.drawable.gala_ic_mensaje
                Contacto.Tipo.WHATSAPP -> R.drawable.gala_ic_whatsapp
                Contacto.Tipo.VISTA -> R.drawable.gala_ic_ojo
            }
            t.addView(LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                contentDescription = r.dia + ": " + r.texto
                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                    topMargin = if (i == 0) 0 else dp(10f)
                }
                addView(TextView(ctx).apply {
                    setTextAppearance(R.style.TextAppearance_Gala_Nota)
                    text = r.dia
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                }, LinearLayout.LayoutParams(dp(58f), LinearLayout.LayoutParams.WRAP_CONTENT))
                addView(TextView(ctx).apply {
                    setTextAppearance(R.style.TextAppearance_Gala_Texto)
                    text = r.texto
                    setTextColor(tinta)
                    if (oro) typeface = Gala.sansSemi(ctx)
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                    compoundDrawablePadding = dp(8f)
                    setCompoundDrawablesRelative(icono(ic, tinta, 14f), null, null, null)
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
            })
        }
        historial.addView(t)
    }

    // ── Las referencias ──────────────────────────────────────────────

    private fun pintarReferencias(clienteId: String, refs: List<FichaConsulta.Referencia>) {
        referencias.removeAllViews()
        if (refs.isEmpty()) {
            referencias.visibility = View.GONE
            return
        }
        referencias.visibility = View.VISIBLE
        referencias.addView(encabezado("Referencias", "para localizarlo"))
        val t = tarjeta()
        t.setPadding(dp(16f), dp(12f), dp(8f), dp(8f))
        t.addView(texto(R.style.TextAppearance_Gala_Nota, "El recado solo pide que te busque: no habla del crédito."))
        for (r in refs) {
            t.addView(LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                minimumHeight = dp(56f)
                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                    topMargin = dp(6f)
                }
                addView(LinearLayout(ctx).apply {
                    orientation = LinearLayout.VERTICAL
                    addView(TextView(ctx).apply {
                        setTextAppearance(R.style.TextAppearance_Gala_Texto)
                        text = r.nombre
                        setTextColor(cTinta)
                        typeface = Gala.sansSemi(ctx)
                        maxLines = 1
                        ellipsize = TextUtils.TruncateAt.END
                    })
                    addView(TextView(ctx).apply {
                        setTextAppearance(R.style.TextAppearance_Gala_Numero)
                        text = FichaConsulta.telefonoVisible(r.telefono)
                        if (r.tel10.isEmpty()) setTextColor(color(R.color.gala_apagado))
                    })
                }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
                if (r.tel10.isNotEmpty()) {
                    addView(ImageView(ctx).apply {
                        setImageDrawable(icono(R.drawable.gala_ic_copiar, cOroClaro, 17f))
                        scaleType = ImageView.ScaleType.CENTER
                        contentDescription = "Copiar el teléfono de " + r.nombre
                        background = RippleDrawable(ColorStateList.valueOf(Gala.tono(ctx, 0x24D9C08A)), null, ColorDrawable(Color.WHITE))
                        isClickable = true
                        isFocusable = true
                        setOnClickListener {
                            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                            copiar(r.tel10)
                        }
                    }, LinearLayout.LayoutParams(dp(48f), dp(48f)))
                    addView(TextView(ctx).apply {
                        text = "Recado"
                        setTextAppearance(R.style.TextAppearance_Gala_Texto)
                        setTextColor(cOroClaro)
                        typeface = Gala.sansSemi(ctx)
                        gravity = Gravity.CENTER
                        setPadding(dp(14f), 0, dp(14f), 0)
                        background = GalaPiezas.vidrio(ctx, 22f, Gala.tono(ctx, 0x1AD9C08A), Gala.tono(ctx, 0x80D9C08A))
                        contentDescription = "Mandar recado a " + r.nombre
                        isClickable = true
                        isFocusable = true
                        setOnClickListener {
                            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                            recado(clienteId, r)
                        }
                    }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(48f)).apply { marginStart = dp(4f) })
                }
            })
        }
        referencias.addView(t)
    }

    private fun copiar(tel: String) {
        try {
            val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("Teléfono", tel))
            avisar("Teléfono copiado")
        } catch (err: Throwable) {
            Traza.anota("FichaConsultaVista.copiar", err)
            avisar("No se pudo copiar el teléfono (" + (err.message ?: err.javaClass.simpleName) + ")")
        }
    }

    /** Cierra la ficha y abre la hoja Mensaje como recado a esta referencia (como el WhatsApp de la ficha). */
    private fun recado(clienteId: String, r: FichaConsulta.Referencia) {
        val act = hoja.activity ?: return
        if (!MensajeNativo.puedeAbrirCliente(clienteId)) {
            avisar("No se pudo abrir Mensaje: el cliente no está en la cartera del teléfono.")
            return
        }
        val destino = ShellNav.activityVisible() ?: act
        val fm = (destino as? androidx.fragment.app.FragmentActivity)?.supportFragmentManager
        if (!ShellNav.descartarHoja("clienteSheet", fm)) {
            avisar("No se pudo cerrar la ficha. Tócalo otra vez.")
            return
        }
        if (!MensajeNativo.abrirRecado(ShellNav.activityVisible() ?: destino, clienteId, r.nombre, r.tel10)) {
            Traza.anota("FichaConsultaVista.recado", MensajeNativo.ultimoMotivo())
        }
    }
}
