package mx.controla.convau

import android.content.res.ColorStateList
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.InsetDrawable
import android.graphics.drawable.StateListDrawable
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.coordinatorlayout.widget.CoordinatorLayout
import androidx.core.content.ContextCompat
import com.google.android.material.bottomnavigation.BottomNavigationView

/**
 * ═══════════════════════════════════════════════════════════════════
 * LA BARRA DE ABAJO EN GALA (v433, interruptor Gala.BARRA)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Es LA MISMA BottomNavigationView de sh_nav.xml —mismos ids, mismo menú,
 * mismo ShellNav.instalar con su lógica de pestañas, cierres y atajos—,
 * vestida por código cuando se instala. Así el interruptor apaga solo la
 * ropa: con Gala.BARRA en false, ShellNav no llama a vestir() y la barra
 * es la de la v432 sin tocar un XML.
 *
 * Lo del lienzo: una píldora flotante de 66 dp, 16 dp a los lados y 18 dp
 * abajo, vidrio oscuro con borde, la pestaña actual con fondo de oro al
 * 14 % y letra de oro, íconos de línea de 1.5 y Instrument Sans 11.5. Sin
 * animación de entrada: la barra es lo único que no cambia entre pantallas
 * y verla subir en cada cambio de pestaña sería ruido.
 *
 * Debajo de la píldora va un VELO (de transparente al fondo) para que la
 * lista que corre por detrás se apague antes de llegar a ella, como en el
 * lienzo. No intercepta toques.
 *
 * Idempotente: instalar() corre muchas veces sobre la misma pantalla.
 */
object GalaBarra {

    private const val MARCA = "gala_barra_vestida"
    private const val MARCA_VELO = "gala_barra_velo"

    /** El rótulo de cada pestaña, el mismo que dice cada pantalla. */
    fun rotuloCartera(): String = if (Gala.CLIENTES) "Clientes" else "Cartera"

    /** v436: la pestaña de Ajustes se llama «Herramientas» con su pantalla en Gala. */
    fun rotuloAjustes(): String = if (Gala.MENUS) "Herramientas" else "Ajustes"

    fun vestir(nav: BottomNavigationView) {
        try {
            if (nav.getTag(R.id.shellNav) == MARCA) return
            val ctx = nav.context
            fun dp(v: Float) = Gala.dp(ctx, v)

            // La píldora.
            nav.background = GradientDrawable().apply {
                cornerRadius = Gala.dpF(ctx, 26f)
                setColor(ContextCompat.getColor(ctx, R.color.gala_nav))
                setStroke(dp(1f), ContextCompat.getColor(ctx, R.color.gala_borde))
            }
            nav.elevation = Gala.dpF(ctx, 14f)
            // La barra de Material pone su propio relleno con los insets del
            // sistema y, al volver a aplicarlos (pantallas con
            // fitsSystemWindows: Mensajes y Ajustes), BORRABA el de la
            // píldora: la pestaña encendida llenaba todo el alto. La píldora
            // flota sobre el contenido y no necesita esos insets.
            androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(nav) { _, insets -> insets }
            nav.setPadding(dp(6f), dp(6f), dp(6f), dp(6f))
            (nav.layoutParams as? ViewGroup.MarginLayoutParams)?.let { lp ->
                lp.height = dp(66f)
                lp.leftMargin = dp(16f)
                lp.rightMargin = dp(16f)
                lp.bottomMargin = dp(18f)
                nav.layoutParams = lp
            }

            // La pestaña actual: el cuadro de oro tenue detrás de ícono y
            // texto (no el óvalo de M3, que solo abraza al ícono).
            nav.isItemActiveIndicatorEnabled = false
            nav.itemBackground = fondoDePestana(ctx)
            nav.itemRippleColor = ColorStateList.valueOf(ContextCompat.getColor(ctx, R.color.gala_oro_velo))
            val tinta = ColorStateList(
                arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()),
                intArrayOf(
                    ContextCompat.getColor(ctx, R.color.gala_oro_claro),
                    ContextCompat.getColor(ctx, R.color.gala_tenue)
                )
            )
            nav.itemIconTintList = tinta
            nav.itemTextColor = tinta
            nav.itemIconSize = dp(21f)
            nav.setItemTextAppearanceInactive(R.style.TextAppearance_Gala_Nav)
            nav.setItemTextAppearanceActive(R.style.TextAppearance_Gala_NavActiva)
            nav.itemPaddingTop = dp(7f)
            nav.itemPaddingBottom = dp(7f)

            // Íconos de línea y rótulos.
            val menu = nav.menu
            menu.findItem(R.id.shTabHoy)?.apply { setIcon(R.drawable.gala_ic_hoy); title = "Hoy" }
            menu.findItem(R.id.shTabCartera)?.apply { setIcon(R.drawable.gala_ic_clientes); title = rotuloCartera() }
            menu.findItem(R.id.shTabMensajes)?.apply { setIcon(R.drawable.gala_ic_mensajes); title = "Mensajes" }
            menu.findItem(R.id.shTabAjustes)?.apply { setIcon(R.drawable.gala_ic_herramientas); title = rotuloAjustes() }

            ponerVelo(nav)
            nav.setTag(R.id.shellNav, MARCA)
        } catch (err: Throwable) {
            // Una barra a medio vestir sigue funcionando: los toques y las
            // pestañas no dependen de nada de esto.
            Traza.anota("GalaBarra.vestir", err)
        }
    }

    private fun fondoDePestana(ctx: android.content.Context): Drawable {
        val activa = GradientDrawable().apply {
            cornerRadius = Gala.dpF(ctx, 20f)
            setColor(ContextCompat.getColor(ctx, R.color.gala_oro_velo))
        }
        val estados = StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_checked), activa)
            addState(intArrayOf(), GradientDrawable().apply { setColor(0) })
        }
        // 2 dp a cada lado: entre pestaña y pestaña quedan los 4 dp del lienzo.
        return InsetDrawable(estados, Gala.dp(ctx, 2f), 0, Gala.dp(ctx, 2f), 0)
    }

    /** El velo bajo la píldora, en el mismo padre y justo detrás de ella. */
    private fun ponerVelo(nav: View) {
        val padre = nav.parent as? ViewGroup ?: return
        if (padre.findViewWithTag<View>(MARCA_VELO) != null) return
        val ctx = nav.context
        val velo = View(ctx).apply {
            tag = MARCA_VELO
            isClickable = false
            isFocusable = false
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            val fondo = ContextCompat.getColor(ctx, R.color.gala_fondo)
            background = GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                intArrayOf(fondo and 0x00FFFFFF, Gala.conAlfa(fondo, 0xE6), fondo)
            )
        }
        val alto = Gala.dp(ctx, 120f)
        val lp: ViewGroup.LayoutParams = when (padre) {
            is CoordinatorLayout -> CoordinatorLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, alto)
                .apply { gravity = Gravity.BOTTOM }
            is FrameLayout -> FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, alto, Gravity.BOTTOM)
            else -> return
        }
        padre.addView(velo, padre.indexOfChild(nav), lp)
    }
}
