package mx.controla.convau

import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.animation.DecelerateInterpolator
import android.view.animation.OvershootInterpolator

/**
 * ═══════════════════════════════════════════════════════════════════
 * MovimientoCelda — lo que hace que se sienta una app y no una página
 * ═══════════════════════════════════════════════════════════════════
 *
 * Tres gestos que el navegador imita mal o no imita:
 *
 *   PULSACIÓN — la celda se hunde a 0.94 mientras el dedo está encima
 *   y regresa con un rebote corto al soltar. En CSS esto se hace con
 *   :active y siempre llega tarde, porque el navegador espera a
 *   descartar que sea un desplazamiento. Aquí responde en el ACTION_DOWN,
 *   antes de saber si es toque o arrastre, y se cancela solo si el dedo
 *   se va. Esos 100 ms de diferencia son la mitad de la sensación.
 *
 *   VIBRACIÓN — un toque seco del motor háptico al levantar el dedo.
 *   Se usa la constante del sistema, no una duración a mano, para que
 *   respete la configuración del teléfono y el modo silencio.
 *
 *   ENTRADA — las celdas aparecen escalonadas, no todas de golpe. El
 *   retraso se acumula por posición, con tope: con 30 celdas a 18 ms
 *   la última entraría a los 540 ms, y el gestor ya estaría tocando la
 *   primera. Se corta a 260 ms.
 */
object MovimientoCelda {

    /** Escala mientras el dedo está encima. */
    private const val HUNDIDA = 0.94f

    /** Retraso entre celdas al entrar, en milisegundos. */
    private const val ESCALON = 18L

    /** Tope del escalonado: nadie espera medio segundo por una lista. */
    private const val ESCALON_MAX = 260L

    /**
     * Deja la celda lista para responder al tacto.
     *
     * Devuelve el OnTouchListener ya instalado. El click se registra
     * aparte con setOnClickListener: aquí solo se anima, para no
     * quedarse con la accesibilidad ni con el manejo de la pulsación
     * larga, que el sistema hace mejor.
     */
    fun prepararTacto(vista: View) {
        vista.setOnTouchListener { v, ev ->
            when (ev.actionMasked) {
                MotionEvent.ACTION_DOWN -> hundir(v)
                MotionEvent.ACTION_UP -> {
                    soltar(v)
                    v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                }
                MotionEvent.ACTION_CANCEL -> soltar(v)
            }
            // false SIEMPRE: el toque sigue su camino hasta el
            // OnClickListener y hasta el TalkBack. Devolver true aquí
            // dejaría la celda bonita y muerta.
            false
        }
    }

    private fun hundir(v: View) {
        v.animate().cancel()
        v.animate()
            .scaleX(HUNDIDA).scaleY(HUNDIDA)
            .setDuration(90)
            .setInterpolator(DecelerateInterpolator())
            .start()
    }

    private fun soltar(v: View) {
        v.animate().cancel()
        v.animate()
            .scaleX(1f).scaleY(1f)
            .setDuration(190)
            .setInterpolator(OvershootInterpolator(2.4f))
            .start()
    }

    /**
     * Entrada escalonada. `indice` es la posición en el panal.
     *
     * Se marca la vista con un tag para no reanimar lo ya animado: sin
     * eso, cada cobro haría brincar las treinta celdas de nuevo y la
     * lista parecería nerviosa en vez de viva.
     */
    fun entrar(vista: View, indice: Int, alphaFinal: Float = 1f) {
        if (vista.getTag(R.id.hyHexAnimada) == true) {
            // Ya entró: solo se respeta la opacidad que toque ahora,
            // que pudo cambiar si el cliente se acaba de cobrar.
            vista.alpha = alphaFinal
            return
        }
        vista.setTag(R.id.hyHexAnimada, true)

        vista.alpha = 0f
        vista.scaleX = 0.82f
        vista.scaleY = 0.82f
        vista.animate()
            .alpha(alphaFinal).scaleX(1f).scaleY(1f)
            .setStartDelay(minOf(indice * ESCALON, ESCALON_MAX))
            .setDuration(280)
            .setInterpolator(OvershootInterpolator(1.6f))
            .start()
    }

    /** Al reciclar la celda hay que borrar la marca, o no vuelve a entrar. */
    fun olvidar(vista: View) {
        vista.setTag(R.id.hyHexAnimada, null)
    }
}
