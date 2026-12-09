package mx.controla.convau

import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.bottomsheet.BottomSheetDialogFragment
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * CAMPAÑAS DE LA ZONA (v542, Gala.LISTA_CAMPANAS) · PLAN-GALA.md §67
 * ═══════════════════════════════════════════════════════════════════
 *
 * La hoja que abre el botón «Campañas» de la lista de una zona (CarteraGala).
 * Angel revisaba en la PAX, cliente por cliente, si tenía una campaña que le
 * convenía para conseguir un abono: aquí ve de una vez lo que el Bluebird leyó
 * hoy al abrir sus planes con «Mandar a la PAX», en grupos (abajo de su
 * requerido, con campaña, sin campaña y sin revisar hoy).
 *
 * SOLO DIBUJA (CLAUDE.md §1): qué grupo, qué monto y qué línea lleva cada
 * cliente lo decide CampanasZona (nucleo, CampanasZonaTest). Lo leído sale de la
 * cartera cruda (FirebaseNativeBridge), la misma que enseña la ficha: al llegar
 * una cartera nueva (el Bluebird leyó a otro cliente) CarteraGala la repinta
 * (repintarSiEstaAbierta), y también al volver a la app.
 *
 * Tocar un renglón abre la ficha del cliente encima de la hoja; al cerrarla,
 * vuelve la hoja (se muestra en el mismo gestor de fragmentos de Clientes, con
 * otra etiqueta: ShellNav.mostrarUnaSola no la descarta).
 *
 * La lista de clientes y el toque viajan como propiedades de la hoja, no en el
 * Bundle (CLAUDE.md §7). Si Android la recrea sin ellas, se cierra: el botón la
 * vuelve a abrir.
 *
 * v543 · LA REVISIÓN (Gala.REVISAR_CAMPANAS, PLAN-GALA §67 paso 2): con un lector
 * del Bluebird que la sabe hacer, «Revisar los 18 que faltan» le manda al Bluebird
 * uno por uno a los de la zona sin revisar hoy (RevisionCampanasCelular); mientras,
 * «Revisando 7 de 18 · …» con «Detener», y los renglones se acomodan conforme llegan.
 * Detenida, su motivo con «Seguir». Con un lector de antes, lo dice en lugar del
 * botón; sin lector (otro gestor, sin Bluebird), la hoja queda como la del paso 1.
 *
 * v547 · TODOS LOS CLIENTES (Gala.CAMPANAS_TODOS): desde «Todos los clientes» la misma hoja llega
 * con la clave CampanasZona.TODOS y los de toda la cartera; la vuelta lleva esa clave. Con cientos
 * de renglones, la lista solo se rehace si la hoja cambió (hojaDibujada).
 */
class CampanasGala : BottomSheetDialogFragment() {

    companion object {
        const val ETIQUETA = "crCampanas"

        @Volatile
        private var instanciaAbierta: CampanasGala? = null

        /** CLAUDE.md §7: preguntar antes de abrir; si ya está, se repinta. */
        fun yaEstaAbierta(): Boolean {
            val i = instanciaAbierta ?: return false
            return i.isAdded && !i.cerrada
        }

        /** Llegó una cartera nueva: la hoja abierta se repinta con lo leído. Nunca lanza. */
        fun repintarSiEstaAbierta() {
            val i = instanciaAbierta ?: return
            if (i.isAdded && !i.cerrada) i.pintar()
        }

        /**
         * @param clientes los de la zona, como los tiene la lista de Clientes
         *                 (CampanasZona.deLaZona quita liquidados y repetidos).
         * @param alTocar  abre la ficha del cliente.
         */
        fun nueva(
            zonaKey: String,
            zonaTitulo: String,
            clientes: List<ClientesGala.Cli>,
            alTocar: (String) -> Unit,
        ): CampanasGala = CampanasGala().also {
            it.zonaKey = zonaKey
            it.zonaTitulo = zonaTitulo
            it.clientes = clientes
            it.alTocar = alTocar
        }
    }

    private var zonaKey = ""
    private var zonaTitulo = ""
    private var clientes: List<ClientesGala.Cli>? = null
    private var alTocar: ((String) -> Unit)? = null
    private var cerrada = false
    private var raiz: View? = null

    /** v543 · Lo último que se pintó: a quiénes manda «Revisar» (los de ese momento). */
    private var ultimaHoja: CampanasZona.Hoja? = null

    /**
     * v547 · La hoja cuyos renglones están en la lista ahora. Si la nueva es igual, no se rehacen
     * (con todos los clientes son cientos, y la cartera llega muchas veces durante la vuelta).
     */
    private var hojaDibujada: CampanasZona.Hoja? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Recreada por Android sin sus clientes (viajan como propiedades): se cierra en onStart.
        if (clientes == null) cerrada = true
    }

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View =
        inflater.inflate(R.layout.cr_campanas_gala, container, false)

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        raiz = view
        if (!cerrada) instanciaAbierta = this
        val ctx = requireContext()
        view.findViewById<View>(R.id.crcRaiz).background = GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(ContextCompat.getColor(ctx, R.color.gala_hoja_arriba), ContextCompat.getColor(ctx, R.color.gala_hoja_abajo))
        ).apply {
            val r = Gala.dpF(ctx, 30f)
            cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f)
            setStroke(Gala.dp(ctx, 1f), Gala.tono(ctx, 0x1FFFFFFF))
        }
        view.findViewById<View>(R.id.crcAgarre).background = GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, 3f)
            setColor(Gala.tono(ctx, 0x2EFFFFFF))
        }
        ViewCompat.setAccessibilityHeading(view.findViewById(R.id.crcTitulo), true)
        pintar()
    }

    /** En Gala la hoja dibuja su propio vidrio; abre entera (la lista de la zona es larga). */
    override fun onStart() {
        super.onStart()
        if (clientes == null) {
            // CLAUDE.md §7: dismiss diferido → dismissAllowingStateLoss() en try/catch.
            try { dismissAllowingStateLoss() } catch (err: Throwable) { Traza.anota("CampanasGala.recreada", err) }
            return
        }
        try {
            val d = dialog as? BottomSheetDialog ?: return
            val caja = d.findViewById<View>(com.google.android.material.R.id.design_bottom_sheet) ?: return
            caja.background = null
            val behavior = BottomSheetBehavior.from(caja)
            behavior.state = BottomSheetBehavior.STATE_EXPANDED
            behavior.skipCollapsed = true
        } catch (err: Throwable) {
            Traza.anota("CampanasGala.onStart", err)
        }
    }

    /** Al volver a la app (de la PAX, de WhatsApp) lo leído puede ser otro. */
    override fun onResume() {
        super.onResume()
        if (!cerrada) pintar()
    }

    override fun onDestroyView() {
        raiz = null
        hojaDibujada = null
        super.onDestroyView()
    }

    override fun onDestroy() {
        cerrada = true
        if (instanciaAbierta === this) instanciaAbierta = null
        super.onDestroy()
    }

    override fun onDismiss(dialog: android.content.DialogInterface) {
        cerrada = true
        if (instanciaAbierta === this) instanciaAbierta = null
        super.onDismiss(dialog)
    }

    // ═════════════════════════════════════════════════════════════════
    // EL DIBUJO
    // ═════════════════════════════════════════════════════════════════

    private fun pintar() {
        val view = raiz ?: return
        val cs = clientes ?: return
        try {
            val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo()?.toMap() ?: emptyMap()
            // v543 · Lo que contestó hoy el Bluebird y si la revisión se puede (el lector la sabe hacer).
            val lector = if (Gala.REVISAR_CAMPANAS) LecturaPaxNube.lector() else null
            val conRevision = Gala.REVISAR_CAMPANAS && RecorridoPax.hayLector(lector)
            val resultados = if (Gala.REVISAR_CAMPANAS) GalaEstado.revisionHoy(requireContext()) else emptyMap()
            val hoja = CampanasZona.hoja(zonaKey, zonaTitulo, cs, { crudos[it] }, System.currentTimeMillis(), TimeZone.getDefault(),
                resultados, conRevision)
            ultimaHoja = hoja
            if (hoja != hojaDibujada) {
                dibujar(view, hoja)
                hojaDibujada = hoja
            }
            dibujarRevision(view, hoja, lector, conRevision)
        } catch (err: Throwable) {
            Traza.anota("CampanasGala.pintar", err)
            hojaDibujada = null
            // CLAUDE.md §8: un silencio cuesta la tarde. Se dice qué pasó.
            view.findViewById<LinearLayout>(R.id.crcLista).removeAllViews()
            view.findViewById<TextView>(R.id.crcVacio).apply {
                visibility = View.VISIBLE
                text = "No se pudo armar la lista (" + err.javaClass.simpleName + "). Cierra la hoja y vuelve a tocar «Campañas»."
            }
        }
    }

    private fun dibujar(view: View, hoja: CampanasZona.Hoja) {
        val ctx = requireContext()
        view.findViewById<TextView>(R.id.crcTitulo).text = hoja.titulo
        view.findViewById<TextView>(R.id.crcResumen).text = hoja.resumen
        view.findViewById<TextView>(R.id.crcAyuda).apply {
            visibility = if (hoja.ayuda != null) View.VISIBLE else View.GONE
            text = hoja.ayuda ?: ""
        }
        view.findViewById<TextView>(R.id.crcVacio).apply {
            visibility = if (hoja.vacio != null) View.VISIBLE else View.GONE
            text = hoja.vacio ?: ""
        }
        val lista = view.findViewById<LinearLayout>(R.id.crcLista)
        lista.removeAllViews()
        for (s in hoja.secciones) {
            lista.addView(cabeza(s), LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, Gala.dp(ctx, 44f)))
            s.filas.forEachIndexed { i, f ->
                lista.addView(renglon(f, i == 0, i == s.filas.lastIndex),
                    LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
            }
        }
    }

    /**
     * v543 · El renglón de la revisión. Qué dice lo decide RevisionCampanas; aquí solo cuál toca:
     * revisando (esta zona u otra) con «Detener», el lector viejo, detenida con «Seguir» o el botón.
     */
    private fun dibujarRevision(view: View, hoja: CampanasZona.Hoja, lector: LecturaPax.Lector?, conRevision: Boolean) {
        val ctx = requireContext()
        val caja = view.findViewById<View>(R.id.crcRevision)
        val texto = view.findViewById<TextView>(R.id.crcRevisionTexto)
        val boton = view.findViewById<TextView>(R.id.crcRevisionBoton)
        val ayuda = view.findViewById<TextView>(R.id.crcAyuda)
        val v = RevisionCampanasCelular.vuelta()
        val n = hoja.porRevisar.size

        fun poner(t: String?, aviso: Boolean, b: String?, accion: (() -> Unit)?) {
            caja.visibility = if (t != null || b != null) View.VISIBLE else View.GONE
            texto.visibility = if (t != null) View.VISIBLE else View.GONE
            texto.text = t ?: ""
            texto.setTextColor(ContextCompat.getColor(ctx, if (aviso) R.color.gala_ambar else R.color.gala_secundario))
            boton.visibility = if (b != null) View.VISIBLE else View.GONE
            boton.text = b ?: ""
            boton.setOnClickListener(if (accion == null) null else View.OnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                try { accion() } catch (err: Throwable) { Traza.anota("CampanasGala.revision", err) }
            })
        }

        boton.background = GalaPiezas.vidrio(ctx, 24f, ContextCompat.getColor(ctx, R.color.gala_oro_velo_suave),
            ContextCompat.getColor(ctx, R.color.gala_oro_borde))
        val revisando = v != null && v.sigue
        // Mientras revisa, la ayuda de antes de empezar sobra. v547: se decide en cada pintada (la lista
        // puede no rehacerse y la ayuda tiene que volver al detenerse).
        ayuda.visibility = if (hoja.ayuda != null && !revisando) View.VISIBLE else View.GONE
        when {
            !Gala.REVISAR_CAMPANAS -> poner(null, false, null, null)
            v != null && v.sigue && v.zonaKey == zonaKey ->
                poner(RevisionCampanas.revisando(v), false, RevisionCampanas.DETENER) { detenerRevision() }
            v != null && v.sigue ->
                poner(RevisionCampanas.otraZona(v, zonaKey == CampanasZona.TODOS), false, RevisionCampanas.DETENER) { detenerRevision() }
            // Sin lector (otro gestor, sin Bluebird): como la hoja del paso 1.
            lector == null -> poner(null, false, null, null)
            !conRevision -> poner(RevisionCampanas.lectorViejo(lector.build), true, null, null)
            v != null && v.detenida != null && v.zonaKey == zonaKey ->
                poner(RevisionCampanas.detenidaTexto(v), true, if (n > 0) RevisionCampanas.SEGUIR else null) { empezarRevision() }
            n > 0 -> poner(null, false, RevisionCampanas.boton(n)) { empezarRevision() }
            else -> poner(null, false, null, null)
        }
    }

    /** «Revisar los 18 que faltan» o «Seguir»: con los que faltan ahora. Si no empezó, se dice por qué. */
    private fun empezarRevision() {
        val ctx = context ?: return
        val hoja = ultimaHoja ?: return
        val motivo = RevisionCampanasCelular.empezar(ctx, zonaKey, hoja.porRevisar)
        pintar()
        if (motivo != null) {
            raiz?.findViewById<TextView>(R.id.crcRevisionTexto)?.apply {
                visibility = View.VISIBLE
                text = motivo
                setTextColor(ContextCompat.getColor(ctx, R.color.gala_ambar))
            }
            raiz?.findViewById<View>(R.id.crcRevision)?.visibility = View.VISIBLE
        }
    }

    private fun detenerRevision() {
        RevisionCampanasCelular.detener()
        pintar()
    }

    /** El rótulo del grupo y cuántos trae, como las cabeceras de Clientes (cr_gala_cabeza.xml). */
    private fun cabeza(s: CampanasZona.Seccion): View {
        val ctx = requireContext()
        val fila = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.BOTTOM
            setPadding(Gala.dp(ctx, 4f), 0, Gala.dp(ctx, 4f), Gala.dp(ctx, 7f))
        }
        val rotulo = TextView(ctx).apply {
            text = s.grupo.rotulo
            setTextAppearance(R.style.TextAppearance_Gala_Rotulo)
            setTextColor(ContextCompat.getColor(ctx,
                if (s.grupo == CampanasZona.Grupo.ABAJO) R.color.gala_oro else R.color.gala_tenue))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            includeFontPadding = false
        }
        val cuenta = TextView(ctx).apply {
            text = s.cuenta
            setTextAppearance(R.style.TextAppearance_Gala_Nota)
            setTextColor(ContextCompat.getColor(ctx, R.color.gala_apagado))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        fila.addView(rotulo, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        fila.addView(cuenta, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).also {
            it.marginStart = Gala.dp(ctx, 9f)
        })
        ViewCompat.setAccessibilityHeading(fila, true)
        fila.contentDescription = s.grupo.rotulo + ", " + s.cuenta
        return fila
    }

    /**
     * Un cliente: el nombre y, debajo, su línea; a la derecha lo que pagaría con la campaña
     * (serif, la columna del dinero). Tres datos como máximo (CLAUDE.md §12).
     */
    private fun renglon(f: CampanasZona.Fila, primera: Boolean, ultima: Boolean): View {
        val ctx = requireContext()
        val fila = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = GalaPiezas.renglon(ctx, primera, ultima)
            setPadding(Gala.dp(ctx, 16f), Gala.dp(ctx, 10f), Gala.dp(ctx, 16f), Gala.dp(ctx, 10f))
            minimumHeight = Gala.dp(ctx, 60f)
            // v552 · El que se borró de la cartera ya no abre ficha (TalkBack lo sigue leyendo).
            isClickable = f.tocable
            isFocusable = true
            contentDescription = f.leer
        }
        val textos = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        }
        textos.addView(TextView(ctx).apply {
            text = f.nombre
            typeface = Gala.sansSemi(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            setTextColor(ContextCompat.getColor(ctx, R.color.gala_tinta))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        })
        textos.addView(TextView(ctx).apply {
            text = f.detalle
            typeface = Gala.sans(ctx)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
            setTextColor(ContextCompat.getColor(ctx,
                if (f.grupo == CampanasZona.Grupo.ABAJO) R.color.gala_oro_claro else R.color.gala_tenue))
            maxLines = 2
            ellipsize = TextUtils.TruncateAt.END
        }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).also {
            it.topMargin = Gala.dp(ctx, 3f)
        })
        fila.addView(textos, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        if (f.monto != null) {
            fila.addView(TextView(ctx).apply {
                text = f.monto
                typeface = Gala.serif(ctx)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
                setTextColor(ContextCompat.getColor(ctx, R.color.gala_oro_claro))
                includeFontPadding = false
                maxLines = 1
                gravity = Gravity.END
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).also {
                it.marginStart = Gala.dp(ctx, 12f)
            })
        }
        if (f.tocable) {
            val id = f.clienteId
            fila.setOnClickListener {
                try {
                    alTocar?.invoke(id)
                } catch (err: Throwable) {
                    Traza.anota("CampanasGala.alTocar", err)
                }
            }
        }
        return fila
    }
}
