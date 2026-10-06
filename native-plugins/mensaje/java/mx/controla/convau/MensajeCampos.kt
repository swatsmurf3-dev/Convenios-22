package mx.controla.convau

import android.animation.AnimatorInflater
import android.animation.ValueAnimator
import android.content.Context
import android.content.res.ColorStateList
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.ImageView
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
 * ══ QUÉ CAMBIÓ EN EL REDISEÑO ══════════════════════════════════════
 *
 * 1. SECCIONES EN LUGAR DE HOJA. Antes, cada campo traía `principal`:
 *    true se pintaba en la pantalla, false se iba a la hoja de
 *    opciones. En cliente:cobrar solo UN campo era principal, así que
 *    la pantalla mostraba un control y los otros diez vivían detrás de
 *    un botón. `principal` ya no decide dónde vive un campo —todos
 *    viven en la pantalla— y en su lugar los campos se reparten en
 *    SECCIONES PLEGABLES. Ver seccionDe().
 *
 * 2. LOS CHIPS ENVUELVEN. FilaEnvolvente sustituyó al
 *    HorizontalScrollView. Ver el comentario de esa clase.
 *
 * 3. UN ROMBO EN LUGAR DE EMOJIS. Las etiquetas de los pools traen
 *    emoji ("📍 Visita hoy", "⚖️ Media"). Se los quita sinEmoji() y la
 *    señal de "esto quedó puesto" pasa a ser un rombo que aparece en el
 *    chip elegido. Ver pintarChips().
 *
 * Tipos de campo que entiende:
 *   chips  — selección única entre opciones [{v,l}]
 *   switch — encendido/apagado
 *   numero — entrada numérica opcional
 *   texto  — entrada larga (lo que dijo el cliente, el detalle del caso)
 *   grupo  — sección propia, con los campos de dentro
 */
object MensajeCampos {

    /** Un campo ya pintado, con la forma de leer su valor actual. */
    class CampoVivo(
        val clave: String,
        /** Título de la sección donde quedó. Para poder abrirla si el
         *  aviso de validación señala a este campo. */
        val seccion: String,
        /** La vista bajo la cual se cuelga ese aviso. */
        val ancla: View,
        val leer: () -> Any
    )

    /** Una sección pintada, con su cabecera y su cuerpo plegable. */
    class SeccionViva(
        val titulo: String,
        val tarjeta: LinearLayout,
        val cabecera: LinearLayout,
        val cuerpo: LinearLayout,
        val rombo: ImageView,
        val flecha: TextView,
        val resumenTv: TextView,
        val pildora: TextView,
        val vivos: List<CampoVivo>,
        /** v438: quien pinta la cabecera en Gala (MensajeCamposGala). null = la de siempre. */
        private val pintor: ((SeccionViva, Context) -> Unit)? = null,
        /** v446: solo lo elegido con chips e interruptores (Gala.MENSAJE_CORTO). "" = nada. */
        private val resumirEleccion: () -> String = { "" },
        private val resumir: () -> String
    ) {
        /** v446 · Lo elegido de esta sección, para el renglón «Así va a salir». */
        fun resumenEleccion(): String = resumirEleccion()

        fun abierta(): Boolean = cuerpo.visibility == View.VISIBLE

        /** El resumen de lo puesto («Visita hoy · Media»), para la cabecera plegada. */
        fun resumen(): String = resumir()

        /** Refresca cabecera y fondo según esté abierta o plegada. */
        fun repintarCabecera(ctx: Context) {
            pintor?.let { it(this, ctx); return }
            val abierta = abierta()
            flecha.text = if (abierta) "▾" else "▸"
            rombo.setImageResource(
                if (abierta) R.drawable.ms_rombo_marca else R.drawable.ms_rombo_hueco
            )
            tarjeta.setBackgroundResource(
                if (abierta) R.drawable.ms_bg_seccion else R.drawable.ms_bg_seccion_baja
            )
            val resumen = resumir()
            // El resumen solo aparece plegada: abierta ya se ve todo, y
            // repetirlo en la cabecera es ruido.
            resumenTv.visibility = if (!abierta && resumen.isNotBlank()) View.VISIBLE else View.GONE
            resumenTv.text = resumen
        }
    }

    fun dp(ctx: Context, valor: Float): Int =
        (valor * ctx.resources.displayMetrics.density).toInt()

    private fun color(ctx: Context, id: Int): Int = ContextCompat.getColor(ctx, id)

    /**
     * QUITA LOS EMOJIS DE UNA ETIQUETA.
     *
     * Los pools de JS traen la etiqueta con emoji delante: "✂️ Corto",
     * "📍 Visita hoy", "🔥 Alta". No se toca JS —los pools son
     * protegidos y viven en un solo lugar—, así que la limpieza pasa
     * aquí, al pintar.
     *
     * POR QUÉ SE QUITAN: un emoji lo dibuja la fuente del sistema, así
     * que cambia de teléfono a teléfono y no es un color de la paleta
     * ni un peso de la escala tipográfica: es una imagen ajena metida
     * dentro del texto. Con doce chips en pantalla, doce imágenes
     * ajenas compiten con el único acento que sí significa algo, que es
     * el naranja de lo elegido. El rombo hace ese trabajo con la tinta
     * de la marca.
     *
     * Se recorre por CODE POINT, no por Char: casi todos los emojis son
     * pares subrogados y recorrer por Char los partiría a la mitad,
     * dejando basura en la etiqueta.
     */
    fun sinEmoji(texto: String): String {
        if (texto.isEmpty()) return texto
        val sb = StringBuilder(texto.length)
        var i = 0
        while (i < texto.length) {
            val cp = texto.codePointAt(i)
            val ancho = Character.charCount(cp)
            val esEmoji = cp in 0x1F000..0x1FAFF ||   // pictogramas, caras, símbolos
                cp in 0x1F1E6..0x1F1FF ||             // banderas
                cp in 0x2190..0x21FF ||               // flechas
                cp in 0x2300..0x23FF ||               // relojes, controles
                cp in 0x2460..0x27BF ||               // ⚖ ✂ ✅ y compañía
                cp in 0x2900..0x2BFF ||               // flechas y formas
                cp in 0xFE00..0xFE0F ||               // selectores de variación
                cp == 0x20E3
            if (!esEmoji) sb.appendCodePoint(cp)
            i += ancho
        }
        // Al quitar el emoji queda el espacio que lo separaba.
        return sb.toString().replace("  ", " ").trim()
    }

    // ══ REPARTO EN SECCIONES ═══════════════════════════════════════
    //
    // Sin hoja de opciones, `principal` ya no dice dónde vive un campo.
    // Hace falta otra cosa que agrupe once controles, y son cuatro
    // secciones: Qué mandar · Cómo se escribe · Cifras · Afinar.
    //
    // Los grupos que ya manda JS (grupoCifras, grupoAfinar) traen su
    // etiqueta y se vuelven sección tal cual. Los campos sueltos de la
    // raíz —plantilla, situación, objetivo, presión, relación— no traen
    // ninguna pista de agrupación, así que la pone esta tabla.
    //
    // SI ALGÚN DÍA JS MANDA `seccion`, GANA JS: seccionDe() lo lee
    // primero y esta tabla se queda de respaldo. Ese es el cambio de JS
    // apuntado en LEEME.md, y no hace falta tocar Kotlin para que
    // funcione.

    private val SECCION_POR_CLAVE = mapOf(
        "plantilla" to "Qué mandar",
        "nombre" to "A quién le llega",
        "telefono" to "A quién le llega",
        "telefonos" to "A quién le llega"
    )

    private const val SECCION_POR_OMISION = "Cómo se escribe"

    // v438: internal (no private) para que MensajeCamposGala reparta igual.
    internal fun seccionDe(campo: JSONObject): String {
        val dada = campo.optString("seccion", "")
        if (dada.isNotBlank()) return dada
        return SECCION_POR_CLAVE[campo.optString("clave", "")] ?: SECCION_POR_OMISION
    }

    /** Secciones que nacen abiertas cuando nadie dice lo contrario. */
    internal val ABIERTAS_DE_ENTRADA = setOf("A quién le llega", "Qué mandar", "Cómo se escribe")

    /**
     * ¿Este campo trae un dato CAPTURADO?
     *
     * Solo cuentan 'numero' y 'texto'. Los chips y los interruptores
     * SIEMPRE traen valor —una situación, una extensión, un encendido
     * por defecto— así que incluirlos daría "trae datos" en todas las
     * secciones y el plegado no serviría de nada.
     */
    internal fun traeDato(campo: JSONObject): Boolean {
        val tipo = campo.optString("tipo", "")
        if (tipo != "numero" && tipo != "texto") return false
        val v = campo.opt("valor")
        return v != null && v.toString().isNotBlank()
    }

    /**
     * Pinta TODO el esquema como secciones plegables.
     *
     * La cabecera de cada sección se devuelve sin listener: quién decide
     * qué pasa al tocarla es la pantalla, no el pintor. Aquí solo se
     * arma.
     *
     * @param abiertoPrevio estado de plegado que hay que conservar. JS
     *        repinta la pantalla entera cada vez que cambia la
     *        situación, y sin esto las secciones se volverían a cerrar
     *        solas a media captura.
     * @param plantillaFija hay una plantilla elegida, así que los
     *        controles de la IA no se van a usar: se pliegan y se
     *        atenúan en lugar de fingir que hacen algo.
     */
    fun pintarSecciones(
        ctx: Context,
        contenedor: LinearLayout,
        campos: JSONArray,
        abiertoPrevio: Map<String, Boolean>,
        plantillaFija: Boolean,
        alCambiarChip: (String) -> Unit,
        alPedirFoto: (String) -> Unit
    ): List<SeccionViva> {
        contenedor.removeAllViews()

        // Reparto en secciones conservando el orden de declaración. Un
        // título que reaparece más abajo se une a su sección, para que
        // "Cómo se escribe" no salga partida en dos tarjetas.
        val bloques = LinkedHashMap<String, MutableList<JSONObject>>()
        for (i in 0 until campos.length()) {
            val campo = campos.optJSONObject(i) ?: continue
            if (campo.optString("tipo", "") == "grupo") {
                val titulo = campo.optString("etiqueta", "Ajustes")
                val hijos = campo.optJSONArray("campos") ?: JSONArray()
                val lista = bloques.getOrPut(titulo) { mutableListOf() }
                for (j in 0 until hijos.length()) {
                    hijos.optJSONObject(j)?.let { lista.add(it) }
                }
            } else {
                if (campo.optString("clave", "").isBlank()) continue
                bloques.getOrPut(seccionDe(campo)) { mutableListOf() }.add(campo)
            }
        }

        val secciones = mutableListOf<SeccionViva>()

        for ((titulo, lista) in bloques) {
            if (lista.isEmpty()) continue

            val tarjeta = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(ctx, 16f), dp(ctx, 4f), dp(ctx, 16f), dp(ctx, 4f))
            }

            val rombo = ImageView(ctx).apply {
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            val tituloTv = TextView(ctx).apply {
                text = titulo
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_HeadlineSmall)
                setTextColor(color(ctx, R.color.cau_on_surface))
            }
            val resumenTv = TextView(ctx).apply {
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelMedium)
                setTextColor(color(ctx, R.color.cau_on_surface_muted))
                gravity = Gravity.END
                maxLines = 2
                visibility = View.GONE
            }
            val pildora = TextView(ctx).apply {
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelSmall)
                setTextColor(color(ctx, R.color.cau_atencion))
                setBackgroundResource(R.drawable.ms_bg_pildora)
                setPadding(dp(ctx, 8f), dp(ctx, 3f), dp(ctx, 8f), dp(ctx, 3f))
                visibility = View.GONE
            }
            val flecha = TextView(ctx).apply {
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelMedium)
                setTextColor(color(ctx, R.color.cau_on_surface_muted))
            }

            val cabecera = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                minimumHeight = dp(ctx, 48f)
                isClickable = true
                isFocusable = true
                contentDescription = titulo
            }
            cabecera.addView(
                rombo,
                LinearLayout.LayoutParams(dp(ctx, 10f), dp(ctx, 10f))
                    .apply { marginEnd = dp(ctx, 10f) }
            )
            cabecera.addView(
                tituloTv,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )
            cabecera.addView(
                resumenTv,
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                    .apply { marginStart = dp(ctx, 10f) }
            )
            cabecera.addView(
                pildora,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { marginStart = dp(ctx, 10f) }
            )
            cabecera.addView(
                flecha,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { marginStart = dp(ctx, 10f) }
            )

            val cuerpo = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(0, 0, 0, dp(ctx, 12f))
            }

            tarjeta.addView(
                cabecera,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )
            tarjeta.addView(
                cuerpo,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )

            val lpTarjeta = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            lpTarjeta.topMargin = dp(ctx, 12f)
            contenedor.addView(tarjeta, lpTarjeta)

            val resumenes = mutableListOf<() -> String>()
            val vivos = pintarCampos(ctx, cuerpo, lista, titulo, resumenes, alCambiarChip, alPedirFoto)

            val cuantos = lista.count { traeDato(it) }
            if (cuantos > 0) {
                pildora.visibility = View.VISIBLE
                pildora.text = if (cuantos == 1) "1 dato" else "$cuantos datos"
            }

            // Con plantilla elegida, "Generar" solo sustituye los datos
            // del cliente: la situación, la presión y la extensión no se
            // usan. Se pliegan y se atenúan, pero siguen tocables — si
            // la suposición fuera errónea, nadie se queda sin control.
            val apagada = plantillaFija && titulo != "Qué mandar" && titulo != "A quién le llega"
            val abierta = abiertoPrevio[titulo] ?: (titulo in ABIERTAS_DE_ENTRADA || cuantos > 0)
            cuerpo.visibility = if (abierta && !apagada) View.VISIBLE else View.GONE
            tarjeta.alpha = if (apagada) 0.55f else 1f

            val seccion = SeccionViva(
                titulo, tarjeta, cabecera, cuerpo, rombo, flecha, resumenTv, pildora, vivos
            ) {
                resumenes.map { it() }.filter { it.isNotBlank() }.joinToString(" · ")
            }
            seccion.repintarCabecera(ctx)
            secciones.add(seccion)
        }

        return secciones
    }

    /**
     * ALTURA ANIMADA al abrir y cerrar una sección.
     *
     * Sin esto, plegar es un salto: la pantalla se reorganiza de golpe y
     * cuesta saber si lo que desapareció se cerró o se borró. 190 ms es
     * lo que tarda en leerse como un movimiento y no como un parpadeo.
     *
     * Se mide contra el ancho del padre y no contra el de la propia
     * vista: una vista GONE nunca se midió, así que su ancho es 0 y el
     * cálculo daría una altura absurda.
     */
    fun animarAltura(cuerpo: LinearLayout, abrir: Boolean, alTerminar: () -> Unit) {
        val padre = cuerpo.parent as? ViewGroup
        val disponible = (padre?.width ?: 0) - (padre?.paddingLeft ?: 0) - (padre?.paddingRight ?: 0)
        val lp = cuerpo.layoutParams
        if (disponible <= 0) {
            cuerpo.visibility = if (abrir) View.VISIBLE else View.GONE
            alTerminar()
            return
        }

        cuerpo.measure(
            View.MeasureSpec.makeMeasureSpec(disponible, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED)
        )
        val objetivo = cuerpo.measuredHeight
        cuerpo.visibility = View.VISIBLE

        val anim = ValueAnimator.ofInt(if (abrir) 0 else objetivo, if (abrir) objetivo else 0)
        anim.duration = 190L
        anim.addUpdateListener { a ->
            lp.height = a.animatedValue as Int
            cuerpo.layoutParams = lp
            cuerpo.alpha = if (abrir) a.animatedFraction else 1f - a.animatedFraction
        }
        anim.addListener(object : android.animation.AnimatorListenerAdapter() {
            override fun onAnimationEnd(animation: android.animation.Animator) {
                lp.height = LinearLayout.LayoutParams.WRAP_CONTENT
                cuerpo.layoutParams = lp
                cuerpo.alpha = 1f
                if (!abrir) cuerpo.visibility = View.GONE
                alTerminar()
            }
        })
        anim.start()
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

    private fun pintarCampos(
        ctx: Context,
        cuerpo: LinearLayout,
        lista: List<JSONObject>,
        seccion: String,
        resumenes: MutableList<() -> String>,
        alCambiarChip: (String) -> Unit,
        alPedirFoto: (String) -> Unit
    ): List<CampoVivo> {
        val vivos = mutableListOf<CampoVivo>()
        for (campo in lista) {
            val clave = campo.optString("clave", "")
            if (clave.isBlank()) continue
            when (campo.optString("tipo", "")) {
                "chips" -> vivos.add(
                    pintarChips(ctx, cuerpo, campo, clave, seccion, resumenes, alCambiarChip)
                )
                "switch" -> vivos.add(pintarSwitch(ctx, cuerpo, campo, clave, seccion, resumenes))
                "numero" -> vivos.add(
                    pintarEntrada(ctx, cuerpo, campo, clave, seccion, resumenes, true, alPedirFoto)
                )
                "texto" -> vivos.add(
                    pintarEntrada(ctx, cuerpo, campo, clave, seccion, resumenes, false, alPedirFoto)
                )
            }
        }
        return vivos
    }

    private fun etiqueta(ctx: Context, contenedor: LinearLayout, texto: String, ayuda: String) {
        if (texto.isNotBlank()) {
            val tv = TextView(ctx).apply {
                text = texto
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelMedium)
                setTextColor(color(ctx, R.color.cau_on_surface_muted))
            }
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            lp.topMargin = dp(ctx, 16f)
            contenedor.addView(tv, lp)
        }

        if (ayuda.isNotBlank()) {
            val tvAyuda = TextView(ctx).apply {
                text = ayuda
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelSmall)
                setTextColor(color(ctx, R.color.cau_on_surface_muted))
                alpha = 0.75f
            }
            val lpA = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            lpA.topMargin = dp(ctx, 2f)
            contenedor.addView(tvAyuda, lpA)
        }
    }

    /**
     * CHIPS QUE ENVUELVEN, CON UN ROMBO EN EL ELEGIDO.
     *
     * Antes: una fila con scroll horizontal. Lo que se perdía era que
     * las opciones de más allá del borde existieran. Ver FilaEnvolvente.
     *
     * El rombo aparece SOLO en el chip elegido, y es la señal de "esto
     * quedó puesto": el naranja dice cuál está encendido, el rombo lo
     * confirma con forma y no solo con color — que es la regla dura de
     * la app, el color nunca va solo.
     *
     * Aparecer y desaparecer cambia el ancho del chip, y eso reacomoda
     * el renglón. Es a propósito: el movimiento es la confirmación del
     * toque. Por eso el peso del texto NO cambia al elegir — dos cosas
     * moviéndose a la vez ya no se leen como una respuesta.
     */
    private fun pintarChips(
        ctx: Context,
        contenedor: LinearLayout,
        campo: JSONObject,
        clave: String,
        seccion: String,
        resumenes: MutableList<() -> String>,
        alCambiar: (String) -> Unit
    ): CampoVivo {
        etiqueta(ctx, contenedor, campo.optString("etiqueta", ""), campo.optString("ayuda", ""))

        val opciones = campo.optJSONArray("opciones") ?: JSONArray()
        var seleccion = campo.optString("valor", "")

        val fila = FilaEnvolvente(ctx).apply {
            espacioX = dp(ctx, 8f)
            espacioY = dp(ctx, 8f)
        }

        class Chip(
            val valor: String,
            val caja: LinearLayout,
            val rombo: ImageView,
            val tv: TextView
        )

        val chips = mutableListOf<Chip>()
        val etiquetas = HashMap<String, String>()

        fun repintar(animar: Boolean) {
            for (c in chips) {
                val activo = c.valor == seleccion
                c.caja.setBackgroundResource(
                    if (activo) R.drawable.ms_chip_activo else R.drawable.ms_chip_normal
                )
                c.tv.setTextColor(
                    color(ctx, if (activo) R.color.cau_on_primary else R.color.cau_on_surface)
                )
                if (activo) {
                    if (c.rombo.visibility != View.VISIBLE) {
                        c.rombo.visibility = View.VISIBLE
                        if (animar) {
                            c.rombo.alpha = 0f
                            c.rombo.scaleX = 0.4f
                            c.rombo.scaleY = 0.4f
                            c.rombo.animate()
                                .alpha(1f).scaleX(1f).scaleY(1f)
                                .setDuration(170L).start()
                        }
                    }
                } else {
                    c.rombo.visibility = View.GONE
                }
            }
        }

        for (i in 0 until opciones.length()) {
            val op = opciones.optJSONObject(i) ?: continue
            val valor = op.optString("v", "")
            val texto = sinEmoji(op.optString("l", valor))
            etiquetas[valor] = texto

            val rombo = ImageView(ctx).apply {
                setImageResource(R.drawable.ms_rombo_chip)
                visibility = View.GONE
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            val tv = TextView(ctx).apply {
                text = texto
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
            }
            val caja = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                minimumHeight = dp(ctx, 44f)
                setPadding(dp(ctx, 16f), dp(ctx, 11f), dp(ctx, 16f), dp(ctx, 11f))
                isClickable = true
                isFocusable = true
                contentDescription = texto
                stateListAnimator =
                    AnimatorInflater.loadStateListAnimator(ctx, R.animator.ms_hundido)
                setOnClickListener {
                    if (seleccion != valor) {
                        seleccion = valor
                        repintar(true)
                        alCambiar(clave)
                    }
                }
            }
            caja.addView(
                rombo,
                LinearLayout.LayoutParams(dp(ctx, 10f), dp(ctx, 10f))
                    .apply { marginEnd = dp(ctx, 8f) }
            )
            caja.addView(
                tv,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )
            fila.addView(caja)
            chips.add(Chip(valor, caja, rombo, tv))
        }
        repintar(false)

        val lpFila = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        )
        lpFila.topMargin = dp(ctx, 8f)
        contenedor.addView(fila, lpFila)

        resumenes.add { etiquetas[seleccion] ?: "" }
        return CampoVivo(clave, seccion, fila) { seleccion }
    }

    private fun pintarSwitch(
        ctx: Context,
        contenedor: LinearLayout,
        campo: JSONObject,
        clave: String,
        seccion: String,
        resumenes: MutableList<() -> String>
    ): CampoVivo {
        val rotulo = sinEmoji(campo.optString("etiqueta", ""))
        val sw = SwitchMaterial(ctx).apply {
            text = rotulo
            isChecked = campo.optBoolean("valor", false)
            minHeight = dp(ctx, 44f)
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyLarge)
            setTextColor(color(ctx, R.color.cau_on_surface))
            thumbTintList = ColorStateList.valueOf(color(ctx, R.color.cau_primary))
        }
        val lp = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        )
        lp.topMargin = dp(ctx, 16f)
        contenedor.addView(sw, lp)

        val ayuda = campo.optString("ayuda", "")
        if (ayuda.isNotBlank()) {
            val tv = TextView(ctx).apply {
                text = ayuda
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelSmall)
                setTextColor(color(ctx, R.color.cau_on_surface_muted))
            }
            val lpA = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            lpA.topMargin = dp(ctx, 4f)
            contenedor.addView(tv, lpA)
        }

        resumenes.add { if (sw.isChecked) rotulo else "" }
        return CampoVivo(clave, seccion, sw) { sw.isChecked }
    }

    private fun pintarEntrada(
        ctx: Context,
        contenedor: LinearLayout,
        campo: JSONObject,
        clave: String,
        seccion: String,
        resumenes: MutableList<() -> String>,
        numerico: Boolean,
        alPedirFoto: (String) -> Unit
    ): CampoVivo {
        etiqueta(ctx, contenedor, campo.optString("etiqueta", ""), campo.optString("ayuda", ""))

        val lineas = campo.optInt("lineas", if (numerico) 1 else 3)
        val et = EditText(ctx).apply {
            setText(campo.optString("valor", ""))
            hint = campo.optString("pista", "")
            setBackgroundResource(R.drawable.ms_bg_input)
            setPadding(dp(ctx, 14f), dp(ctx, 13f), dp(ctx, 14f), dp(ctx, 13f))
            setTextColor(color(ctx, R.color.cau_on_surface))
            setHintTextColor(color(ctx, R.color.cau_on_surface_muted))
            if (numerico) {
                // Entero simple: el teclado numérico de Android no deja
                // colar comas ni signos de peso, que en el HTML dejaban
                // el campo en blanco sin avisar.
                //
                // Barlow Condensed y no Inter: es dinero, y el dinero de
                // esta app siempre se escribe en la familia condensada.
                inputType = InputType.TYPE_CLASS_NUMBER
                maxLines = 1
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_CifraMedia)
            } else {
                inputType = InputType.TYPE_CLASS_TEXT or
                    InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                    InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
                minLines = lineas
                maxLines = lineas + 4
                gravity = Gravity.TOP or Gravity.START
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
            }
        }
        val lp = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        )
        lp.topMargin = dp(ctx, 8f)
        contenedor.addView(et, lp)

        // ── ESCANEAR EN VEZ DE TECLEAR (v391) ─────────────────────────
        // Solo el campo que trae `conFoto` en su esquema pinta esto —
        // hoy nada más "oferta" (ver MOSTRAR_FOTO_OFERTA en index.html).
        // Lo que suelta la foto es CamaraSheet, la misma cámara propia
        // que ya usa Nuevo cliente: sin intent, sin app ajena, sin
        // resultCode del que fiarse. El texto que vuelve cae en este
        // MISMO EditText como un borrador — se revisa y se corrige aquí
        // antes de tocar Enviar, igual que si se hubiera tecleado.
        if (campo.optBoolean("conFoto", false)) {
            // ── EL ESTADO SE VE EN EL PROPIO RENGLÓN (v391b) ──────────
            // Antes el único aviso de "leyendo" / "falló" vivía en la
            // franja de estado, lejos de donde el gestor está mirando —
            // con la sección scrolleada, se sentía como que no pasó
            // nada. `fotoTexto` trae el paso actual; vacío es el rótulo
            // de siempre.
            val fotoTexto = campo.optString("fotoTexto", "")
            val leyendo = fotoTexto.startsWith("🔄")
            val filaFoto = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                minimumHeight = dp(ctx, 48f)
                isClickable = !leyendo
                isFocusable = !leyendo
                alpha = if (leyendo) 0.6f else 1f
                val fondo = TypedValue()
                ctx.theme.resolveAttribute(android.R.attr.selectableItemBackground, fondo, true)
                setBackgroundResource(fondo.resourceId)
            }
            val iconoFoto = ImageView(ctx).apply {
                setImageResource(R.drawable.ms_ic_camara)
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            val textoFoto = TextView(ctx).apply {
                text = fotoTexto.ifBlank { "Escanear plan de pago (PAX)" }
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_LabelMedium)
                setTextColor(color(ctx, R.color.cau_atencion))
            }
            filaFoto.addView(
                iconoFoto,
                LinearLayout.LayoutParams(dp(ctx, 20f), dp(ctx, 20f)).apply { marginEnd = dp(ctx, 10f) }
            )
            filaFoto.addView(
                textoFoto,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )
            if (!leyendo) filaFoto.setOnClickListener { alPedirFoto(clave) }
            val lpFoto = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            lpFoto.topMargin = dp(ctx, 2f)
            contenedor.addView(filaFoto, lpFoto)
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
        return CampoVivo(clave, seccion, et) { et.text?.toString()?.trim() ?: "" }
    }

    /**
     * Fila de selección grande (¿A quién? / ¿Para qué?) de la ficha.
     * Mismo rombo y mismo hundido que los chips: es el mismo gesto, así
     * que tiene que sentirse igual.
     */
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
            val texto = sinEmoji(op.optString("l", valor))

            val rombo = ImageView(ctx).apply {
                setImageResource(R.drawable.ms_rombo_chip)
                visibility = if (activo) View.VISIBLE else View.GONE
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            val tv = TextView(ctx).apply {
                text = texto
                TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
                setTextColor(
                    color(ctx, if (activo) R.color.cau_on_primary else R.color.cau_on_surface)
                )
            }
            val caja = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER
                minimumHeight = dp(ctx, 44f)
                setPadding(dp(ctx, 10f), dp(ctx, 11f), dp(ctx, 10f), dp(ctx, 11f))
                setBackgroundResource(
                    if (activo) R.drawable.ms_chip_activo else R.drawable.ms_chip_normal
                )
                isClickable = true
                isFocusable = true
                contentDescription = texto
                stateListAnimator =
                    AnimatorInflater.loadStateListAnimator(ctx, R.animator.ms_hundido)
                setOnClickListener { if (!activo) alElegir(valor) }
            }
            caja.addView(
                rombo,
                LinearLayout.LayoutParams(dp(ctx, 8f), dp(ctx, 8f))
                    .apply { marginEnd = dp(ctx, 7f) }
            )
            caja.addView(
                tv,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )

            val lp = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            if (i > 0) lp.marginStart = dp(ctx, 8f)
            fila.addView(caja, lp)
        }
    }
}
