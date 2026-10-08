package mx.controla.convau

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.util.TypedValue
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat

/**
 * SesionDialogo — «Abrir la sesión de este teléfono» (v463, Gala.SESION_DESDE_HOY).
 *
 * Lo abre el botón del aviso de Hoy cuando el teléfono no tiene la sesión
 * nativa. Pide correo y contraseña y abre SOLO la sesión nativa del gestor
 * activo (FirebaseNativeBridge.iniciarSesion), la misma que el login abre en
 * paralelo: no toca gestorActivo, ni la memoria de los mensajes, ni JS. Al
 * abrirse empiezan las escuchas nativas y llega la cartera; el siguiente
 * arranque ya es sin WebView. La contraseña solo vive en esta llamada: no
 * se guarda ni va a la traza.
 *
 * Los textos y por qué falló: SesionDesdeHoy (nucleo, JUnit).
 */
object SesionDialogo {

    /** Las piezas de la ventana. Las fotos de Paparazzi pintan `raiz` sola. */
    class Vistas(val raiz: LinearLayout, val correo: EditText, val contrasena: EditText, val error: TextView)

    private fun dp(ctx: Context, v: Float): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, ctx.resources.displayMetrics).toInt()

    fun vistas(ctx: Context): Vistas {
        val raiz = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(ctx, 24f), dp(ctx, 8f), dp(ctx, 24f), 0)
        }
        raiz.addView(TextView(ctx).apply {
            text = SesionDesdeHoy.EXPLICA
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
        })
        val correo = EditText(ctx).apply {
            hint = SesionDesdeHoy.CORREO
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
            maxLines = 1
            minHeight = dp(ctx, 48f)
            imeOptions = EditorInfo.IME_ACTION_NEXT
            if (Build.VERSION.SDK_INT >= 26) setAutofillHints(View.AUTOFILL_HINT_EMAIL_ADDRESS)
        }
        val contrasena = EditText(ctx).apply {
            hint = SesionDesdeHoy.CONTRASENA
            // Sin setSingleLine(): pondría su transformación encima de la de la
            // contraseña y se vería escrita. El tipo de texto ya es de un renglón.
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            transformationMethod = android.text.method.PasswordTransformationMethod.getInstance()
            // El tipo contraseña cambia la letra a la de máquina: la misma que el correo.
            typeface = android.graphics.Typeface.DEFAULT
            maxLines = 1
            minHeight = dp(ctx, 48f)
            imeOptions = EditorInfo.IME_ACTION_DONE
            if (Build.VERSION.SDK_INT >= 26) setAutofillHints(View.AUTOFILL_HINT_PASSWORD)
        }
        val error = TextView(ctx).apply {
            visibility = View.GONE
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            setPadding(0, dp(ctx, 8f), 0, 0)
            // El rosa de Gala: claro sobre la ventana oscura, oscuro en el Modo Sol.
            setTextColor(ContextCompat.getColor(ctx, R.color.gala_rosa))
        }
        fun margen(v: View, arriba: Float) {
            raiz.addView(v, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = dp(ctx, arriba) })
        }
        margen(correo, 12f)
        margen(contrasena, 4f)
        margen(error, 0f)
        return Vistas(raiz, correo, contrasena, error)
    }

    /**
     * Abre la ventana. `alAbrir` se llama una vez, en el principal, cuando la
     * sesión quedó abierta (Hoy se rearma con él). Nunca en silencio: lo que
     * no se pudo se dice en la ventana o en un aviso (CLAUDE.md §8).
     */
    fun abrir(act: Activity, gestorId: String, cartera: String, alAbrir: () -> Unit) {
        if (gestorId.isBlank()) {
            Traza.avisa("hoy.sesion", "No hay gestor activo en este teléfono: no se puede abrir la sesión desde aquí.")
            return
        }
        // El tema de la ventana (Theme.GalaDialogo): oscura con el oro, como Hoy;
        // clara en el Modo Sol. Con el de la Activity salía blanca con el oro claro encima.
        val b = try { AlertDialog.Builder(act, R.style.Theme_GalaDialogo) } catch (err: Throwable) {
            Traza.avisa("hoy.sesion", "No se pudo abrir la ventana para entrar (" + (err.message ?: err.javaClass.simpleName) + ").")
            return
        }
        // Las cajas, con el tema de la ventana (el contexto del Builder).
        val v = vistas(b.context)
        val dialogo = try {
            b.setTitle(SesionDesdeHoy.TITULO)
                .setView(v.raiz)
                .setPositiveButton(SesionDesdeHoy.ENTRAR, null)
                .setNegativeButton(SesionDesdeHoy.CANCELAR, null)
                .create()
        } catch (err: Throwable) {
            Traza.avisa("hoy.sesion", "No se pudo abrir la ventana para entrar (" + (err.message ?: err.javaClass.simpleName) + ").")
            return
        }
        val principal = Handler(Looper.getMainLooper())
        var intento = 0

        fun decir(texto: String) {
            v.error.text = texto
            v.error.visibility = View.VISIBLE
        }

        fun ocupado(si: Boolean) {
            dialogo.getButton(AlertDialog.BUTTON_POSITIVE)?.apply {
                isEnabled = !si
                text = if (si) SesionDesdeHoy.ENTRANDO else SesionDesdeHoy.ENTRAR
            }
            v.correo.isEnabled = !si
            v.contrasena.isEnabled = !si
        }

        fun entrar() {
            val correo = LoginReglas.correoDeCampo(v.correo.text?.toString().orEmpty())
            val contrasena = v.contrasena.text?.toString().orEmpty()
            SesionDesdeHoy.faltaDato(correo, contrasena)?.let { decir(it); return }
            v.error.visibility = View.GONE
            ocupado(true)
            val mio = ++intento
            // El tope de ESTE intento: la respuesta de uno anterior no lo quita.
            val r = Runnable {
                if (mio != intento || !dialogo.isShowing) return@Runnable
                Traza.anota("hoy.sesion", "sin respuesta de Firebase en " + SesionDesdeHoy.TOPE_MS + " ms")
                ocupado(false)
                decir(SesionDesdeHoy.TARDO)
            }
            principal.postDelayed(r, SesionDesdeHoy.TOPE_MS)
            try {
                // Lo mismo que el login con gestor fijo (LoginNativo.entrar).
                if (FirebaseNativeBridge.gestorActivo().let { it.isNotBlank() && it != gestorId }) FirebaseNativeBridge.soltarEscuchas()
                FirebaseNativeBridge.iniciarSesion(act.applicationContext, gestorId, correo, contrasena) { err ->
                    principal.removeCallbacks(r)
                    if (err == null) {
                        // Abierta, aunque el tope ya hubiera hablado: una sesión abierta vale.
                        Traza.anota("hoy.sesion", "sesión nativa abierta desde Hoy")
                        try { dialogo.dismiss() } catch (t: Throwable) { Traza.anota("hoy.sesion.cerrar", t) }
                        Traza.avisa("hoy.sesion", SesionDesdeHoy.LISTO)
                        try { alAbrir() } catch (t: Throwable) { Traza.anota("hoy.sesion.alAbrir", t) }
                        return@iniciarSesion
                    }
                    Traza.anota("hoy.sesion", err.javaClass.simpleName + ": " + (err.message ?: ""))
                    if (mio != intento || !dialogo.isShowing) return@iniciarSesion
                    ocupado(false)
                    decir(SesionDesdeHoy.textoFallo(LoginNativo.codigoDe(err), err.message ?: err.javaClass.simpleName, cartera))
                }
            } catch (err: Throwable) {
                principal.removeCallbacks(r)
                Traza.anota("hoy.sesion", err)
                ocupado(false)
                decir(SesionDesdeHoy.textoFallo(null, err.message ?: err.javaClass.simpleName, cartera))
            }
        }

        dialogo.setOnShowListener {
            // El botón no cierra la ventana: si falla, el porqué se queda a la vista.
            dialogo.getButton(AlertDialog.BUTTON_POSITIVE)?.setOnClickListener { entrar() }
            v.correo.requestFocus()
        }
        v.contrasena.setOnEditorActionListener { _, accion, _ ->
            if (accion != EditorInfo.IME_ACTION_DONE) return@setOnEditorActionListener false
            if (dialogo.getButton(AlertDialog.BUTTON_POSITIVE)?.isEnabled == true) entrar()
            true
        }
        try {
            dialogo.window?.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE)
            dialogo.show()
        } catch (err: Throwable) {
            Traza.avisa("hoy.sesion", "No se pudo abrir la ventana para entrar (" + (err.message ?: err.javaClass.simpleName) + ").")
        }
    }
}
