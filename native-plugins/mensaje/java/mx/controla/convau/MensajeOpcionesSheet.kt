package mx.controla.convau

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import com.google.android.material.bottomsheet.BottomSheetDialogFragment
import com.google.android.material.button.MaterialButton
import org.json.JSONArray
import org.json.JSONObject

/**
 * OPCIONES DE GENERACIÓN — la hoja que sale al tocar "Opciones".
 *
 * No sabe nada de tonos, etapas ni extensiones: recibe el esquema que
 * armó JS para la combinación activa y lo pinta con MensajeCampos.
 * Ver el comentario largo de MensajeCampos.kt.
 *
 * El esquema viaja en el Bundle de argumentos porque son cadenas
 * cortas de texto. Nada de imágenes aquí — esas van como propiedad
 * directa del Fragment, por el límite real de ~1MB de Binder (lección
 * ya aplicada en ClienteSheet).
 */
class MensajeOpcionesSheet : BottomSheetDialogFragment() {

    companion object {
        private const val ARG_CAMPOS = "camposJson"

        fun nueva(camposJson: String): MensajeOpcionesSheet {
            val f = MensajeOpcionesSheet()
            f.arguments = Bundle().apply { putString(ARG_CAMPOS, camposJson) }
            return f
        }
    }

    /** Se dispara al tocar "Aplicar", con los valores ya leídos. */
    var alAplicar: ((JSONObject) -> Unit)? = null

    private var vivos: List<MensajeCampos.CampoVivo> = emptyList()

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View = inflater.inflate(R.layout.ms_opciones, container, false)

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        val contenedor = view.findViewById<LinearLayout>(R.id.msOpcionesCampos)
        val campos = try {
            JSONArray(arguments?.getString(ARG_CAMPOS) ?: "[]")
        } catch (_: Throwable) {
            JSONArray()
        }

        vivos = MensajeCampos.pintar(requireContext(), contenedor, campos, principales = false)

        view.findViewById<MaterialButton>(R.id.msOpcionesAplicar).setOnClickListener {
            alAplicar?.invoke(MensajeCampos.valores(vivos))
            dismiss()
        }
        view.findViewById<MaterialButton>(R.id.msOpcionesCerrar).setOnClickListener { dismiss() }
    }
}
