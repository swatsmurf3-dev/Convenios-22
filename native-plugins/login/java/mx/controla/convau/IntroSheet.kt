package mx.controla.convau

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import com.google.android.material.bottomsheet.BottomSheetDialogFragment

/**
 * Intro "Victoria Centro" — 5.85 s al abrir la app.
 *
 * POR QUE VIVE FUERA DEL LOGIN. El diseno la traia como sobrecapa de
 * lg_login.xml, pero esa pantalla casi nunca aparece: Firebase Auth
 * guarda la sesion, asi que el login solo sale en la primera
 * instalacion, tras cerrar sesion, o si la sesion caduca. Puesta ahi,
 * la intro se habria visto una vez por instalacion. Se movio aqui para
 * que salga en cada apertura, que es lo que se pidio.
 *
 * SE PUEDE SALTAR TOCANDO. lgIntroRoot ya viene clickable en el layout;
 * aqui solo se le cuelga el toque. Esto es una app de campo: 5.85 s
 * entre una casa y la siguiente los paga alguien parado en la calle, y
 * tiene que poder no pagarlos.
 *
 * MISMO PATRON QUE LoginSheet, a proposito: BottomSheetDialogFragment
 * con ContextThemeWrapper y expansion forzada. No es la forma mas
 * corta de mostrar una pantalla completa —una Activity lo seria— pero
 * es la unica que este proyecto ya tiene probada en campo, y una
 * Activity nueva costaria ademas su paso de manifest.
 */
class IntroSheet : BottomSheetDialogFragment() {

    /** Se avisa SIEMPRE, termine o la salten: JS espera esta señal. */
    var onTerminar: (() -> Unit)? = null

    private var animador: LoginAnimador? = null
    /** v448 · «La ronda» (Gala.INTRO_RONDA). */
    private var ronda: RondaAnimador? = null
    private var yaAviso = false

    override fun getTheme(): Int = R.style.Theme_ConvAU

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        val contextoConTema = android.view.ContextThemeWrapper(requireContext(), R.style.Theme_ConvAU)
        val inflaterConTema = inflater.cloneInContext(contextoConTema)
        return inflaterConTema.inflate(if (Gala.INTRO_RONDA) R.layout.lg_intro_ronda else R.layout.lg_intro, container, false)
    }

    /**
     * ═══ POR QUE EL TAMANO SE FIJA AQUI Y NO EN EL XML ═══════════════
     *
     * FALLO REAL, dos intentos perdidos: la intro salia arriba a la
     * izquierda y casi no se veia. El primer arreglo cambio la raiz de
     * lg_intro.xml de match_parent a wrap_content — y el sintoma salio
     * IDENTICO, sin mover un pixel.
     *
     * LA RAZON: ese atributo del XML no llega vivo a la pantalla.
     *
     *   1. Un DialogFragment infla con `container == null`.
     *   2. LayoutInflater solo llama a setLayoutParams() cuando hay
     *      root: sin root, la vista sale con layoutParams EN NULL y los
     *      layout_width/layout_height del XML se pierden ahi.
     *   3. BottomSheetDialog.setContentView(view) hace
     *      `bottomSheet.addView(view)`, y ViewGroup.addView con params
     *      nulos usa generateDefaultLayoutParams() — que en FrameLayout
     *      es MATCH_PARENT x MATCH_PARENT.
     *
     * O sea que la raiz acaba en match_parent SIEMPRE, diga lo que diga
     * el XML. Corregir el XML no podia funcionar, y tampoco romperlo.
     *
     * LO QUE SI MANDA es el alto de `design_bottom_sheet`, que nace en
     * wrap_content. Puesto en MATCH_PARENT, su medida pasa a ser EXACTLY
     * contra el CoordinatorLayout, y esa medida exacta si baja a la raiz
     * en la primera pasada. Sin depender de minimos, ni de la rareza de
     * FrameLayout de remedir los hijos match_parent solo cuando hay mas
     * de uno.
     *
     * Va en onStart() y despues de super.onStart(), que es cuando
     * DialogFragment ya llamo a dialog.show() y design_bottom_sheet
     * existe. En onViewCreated todavia no hay hoja que medir.
     */
    override fun onStart() {
        super.onStart()

        val hoja = dialog?.findViewById<View>(
            com.google.android.material.R.id.design_bottom_sheet
        )
        if (hoja == null) {
            Traza.anota("IntroSheet.onStart", "no se encontro design_bottom_sheet")
            return
        }

        // OJO: se MODIFICA el alto de los layoutParams que ya tiene, no
        // se sustituyen. Esos params son los que llevan el
        // layout_behavior; cambiarlos por unos nuevos deja la hoja sin
        // BottomSheetBehavior y sin nada que la expanda.
        val paramsHoja = hoja.layoutParams
        if (paramsHoja != null) {
            paramsHoja.height = ViewGroup.LayoutParams.MATCH_PARENT
            hoja.layoutParams = paramsHoja
        }
        com.google.android.material.bottomsheet.BottomSheetBehavior.from(hoja).apply {
            state = com.google.android.material.bottomsheet.BottomSheetBehavior.STATE_EXPANDED
            skipCollapsed = true
            isDraggable = false
        }

        // Y la raiz, explicita. Sus params venian de
        // generateDefaultLayoutParams(): dejarlos al azar de una version
        // de Material es como se llego hasta aqui.
        view?.let { v ->
            val paramsRaiz = v.layoutParams
            if (paramsRaiz != null) {
                paramsRaiz.width = ViewGroup.LayoutParams.MATCH_PARENT
                paramsRaiz.height = ViewGroup.LayoutParams.MATCH_PARENT
                v.layoutParams = paramsRaiz
            } else {
                v.layoutParams = ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            }
            v.requestLayout()

            // SI VUELVE A SALIR MAL, QUE NO CUESTE OTRO CICLO A CIEGAS.
            //
            // La primera version de esto media la hoja, la raiz y la
            // camara — y con esas tres se llego a la conclusion
            // equivocada de que el problema era el tamano de la hoja.
            // Lo que faltaba era el DONDE del bloque del nombre, que es
            // lo unico que el gestor ve mal.
            //
            // Se anota su posicion EN PANTALLA. Si sale 0,0 el bloque
            // esta en la esquina; si sale cerca de la mitad, esta
            // centrado y el fallo es otro. Un renglon cierra la
            // pregunta.
            v.post {
                val camara = v.findViewById<View>(R.id.lgIntroCamara)
                val nombre = v.findViewById<View>(R.id.lgIntroNombre)
                val punto = IntArray(2)
                nombre?.getLocationOnScreen(punto)
                Traza.anota(
                    "IntroSheet.medidas",
                    "hoja=" + hoja.width + "x" + hoja.height +
                        " raiz=" + v.width + "x" + v.height +
                        " camara=" + (camara?.let { it.width.toString() + "x" + it.height } ?: "no está") +
                        " nombre=" + (nombre?.let {
                            it.width.toString() + "x" + it.height +
                                " en " + punto[0] + "," + punto[1]
                        } ?: "no está")
                )
            }
        }
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        // Tocar la salta. El propio diseno lo pide.
        view.setOnClickListener { cerrar() }

        if (Gala.INTRO_RONDA) {
            // v448 · «La ronda»: completa la primera vez del día, corta después.
            val r = RondaAnimador(view)
            ronda = r
            r.correr(GalaEstado.introDelDia(requireContext())) { cerrar() }
            return
        }

        val anim = LoginAnimador(view)
        animador = anim
        anim.intro { cerrar() }
    }

    /**
     * IDEMPOTENTE A PROPOSITO. Se puede llegar aqui por dos caminos —
     * la animacion termino, o el gestor toco— y los dos pueden
     * dispararse casi a la vez. Avisar dos veces dejaria a JS
     * continuando el arranque dos veces.
     */
    private fun cerrar() {
        if (yaAviso) return
        yaAviso = true
        animador?.cancelar()
        ronda?.cancelar()
        onTerminar?.invoke()
        try { dismissAllowingStateLoss() } catch (e: Throwable) { Traza.anota("IntroSheet.cerrar", e) }
    }

    override fun onCancel(dialog: android.content.DialogInterface) {
        super.onCancel(dialog)
        // Back o toque fuera: JS no puede quedarse esperando.
        if (!yaAviso) { yaAviso = true; onTerminar?.invoke() }
    }

    override fun onDestroyView() {
        animador?.cancelar()
        animador = null
        ronda?.cancelar()
        ronda = null
        // Si la hoja muere por cualquier via que no paso por cerrar(),
        // el arranque de JS no puede quedarse colgado esperandola.
        if (!yaAviso) { yaAviso = true; onTerminar?.invoke() }
        super.onDestroyView()
    }

    companion object {
        fun nuevaInstancia(): IntroSheet = IntroSheet()
    }
}
