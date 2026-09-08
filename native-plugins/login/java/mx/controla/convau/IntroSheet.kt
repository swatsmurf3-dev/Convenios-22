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
    private var yaAviso = false

    override fun getTheme(): Int = R.style.Theme_ConvAU

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        val contextoConTema = android.view.ContextThemeWrapper(requireContext(), R.style.Theme_ConvAU)
        val inflaterConTema = inflater.cloneInContext(contextoConTema)
        return inflaterConTema.inflate(R.layout.lg_intro, container, false)
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        val alturaPantalla = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
            requireActivity().windowManager.currentWindowMetrics.bounds.height()
        } else {
            @Suppress("DEPRECATION")
            resources.displayMetrics.heightPixels
        }

        // La raiz de lg_intro.xml es match_parent y BottomSheetBehavior
        // no lo propaga — la misma trampa que dejo el login en negro en
        // su dia. El alto minimo lo resuelve sin tocar el layout.
        view.minimumHeight = alturaPantalla

        dialog?.setOnShowListener { dialogInterface ->
            val sheetDialog = dialogInterface as? com.google.android.material.bottomsheet.BottomSheetDialog
            val bottomSheet = sheetDialog?.findViewById<View>(
                com.google.android.material.R.id.design_bottom_sheet
            )
            bottomSheet?.let {
                it.minimumHeight = alturaPantalla
                com.google.android.material.bottomsheet.BottomSheetBehavior.from(it).apply {
                    state = com.google.android.material.bottomsheet.BottomSheetBehavior.STATE_EXPANDED
                    skipCollapsed = true
                    isDraggable = false
                }
            }
        }

        val anim = LoginAnimador(view)
        animador = anim

        // Tocar la salta. El propio diseno lo pide.
        view.setOnClickListener { cerrar() }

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
        // Si la hoja muere por cualquier via que no paso por cerrar(),
        // el arranque de JS no puede quedarse colgado esperandola.
        if (!yaAviso) { yaAviso = true; onTerminar?.invoke() }
        super.onDestroyView()
    }

    companion object {
        fun nuevaInstancia(): IntroSheet = IntroSheet()
    }
}
