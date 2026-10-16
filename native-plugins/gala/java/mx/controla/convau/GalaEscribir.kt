package mx.controla.convau

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.DynamicDrawableSpan
import android.text.style.ImageSpan
import androidx.core.content.ContextCompat

/**
 * GalaEscribir — el fucsia de «Escribirle mañana» (v479, Gala.ESCRIBIR_MANANA).
 *
 * Ningún otro estado usa ese tono (convenio naranja, vencido rojo, ruta
 * azul, cobrado verde, sin deuda turquesa, pendientes lila). Siempre va
 * con su texto: «Escribirle mañana», «DE AYER», «Para escribir hoy»
 * (CLAUDE.md §12). En Modo Sol, Gala.tono lo oscurece hasta que se lea.
 */
object GalaEscribir {

    /** El fucsia sólido. */
    fun fucsia(ctx: Context): Int = Gala.tono(ctx, 0xFFEC7FE6)

    /** La letra sobre el fucsia: casi negra (en Sol, clara). */
    fun letra(ctx: Context): Int = Gala.tono(ctx, 0xFF2A0A27)

    /** El velo de fondo de lo que no es sólido (el renglón de Hoy, la tarjeta de Clientes). */
    fun velo(ctx: Context): Int = Gala.tono(ctx, 0x1FEC7FE6)

    /** El borde de lo que no es sólido. */
    fun borde(ctx: Context): Int = Gala.tono(ctx, 0x8CEC7FE6)

    /** Sin apartar: el borde fucsia y el velo, con su toque. */
    fun fondoBorde(ctx: Context, radioDp: Float): Drawable = RippleDrawable(
        ColorStateList.valueOf(Gala.tono(ctx, 0x33EC7FE6)),
        GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, radioDp)
            setColor(Gala.tono(ctx, 0x14EC7FE6))
            setStroke(Gala.dp(ctx, 1.5f), fucsia(ctx))
        }, null,
    )

    /** Apartado: fucsia sólido, con su toque. */
    fun fondoLleno(ctx: Context, radioDp: Float): Drawable = RippleDrawable(
        ColorStateList.valueOf(Gala.tono(ctx, 0x33FFFFFF)),
        GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, radioDp)
            setColor(fucsia(ctx))
        }, null,
    )

    /** La tarjeta y el renglón: el velo con el borde. */
    fun fondoVelo(ctx: Context, radioDp: Float): Drawable = RippleDrawable(
        ColorStateList.valueOf(Gala.tono(ctx, 0x29EC7FE6)),
        GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, radioDp)
            setColor(velo(ctx))
            setStroke(Gala.dp(ctx, 1f), borde(ctx))
        }, null,
    )

    /**
     * El texto con su ícono pegado delante (un ImageSpan): en un botón a lo
     * ancho con el texto al centro, un compound drawable se iría a la orilla.
     */
    fun conIcono(ctx: Context, texto: CharSequence, icono: Int, color: Int, ladoDp: Float = 18f): CharSequence {
        val d = ContextCompat.getDrawable(ctx, icono)?.mutate() ?: return texto
        val lado = Gala.dp(ctx, ladoDp)
        d.setBounds(0, 0, lado, lado)
        d.setTint(color)
        return SpannableStringBuilder("  ").append(texto).apply {
            setSpan(ImageSpan(d, DynamicDrawableSpan.ALIGN_BOTTOM), 0, 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        }
    }
}
