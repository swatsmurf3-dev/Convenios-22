package mx.controla.convau

import android.app.Activity
import android.graphics.Color
import android.graphics.Rect
import android.os.Build
import android.view.View
import android.view.ViewGroup
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

/**
 * BORDES DEL SISTEMA — una sola implementación para todas las pantallas
 * nativas.
 *
 * QUÉ PROBLEMA RESUELVE. Hasta v131 ninguna pantalla sabía dónde están
 * la barra de estado ni la barra de gestos: el sistema encogía la
 * ventana por su cuenta y todo caía dentro. Eso deja de pasar solo con
 * targetSdk 35 — Android deja de encoger la ventana, la dibuja de
 * borde a borde y le entrega los márgenes a la app para que los
 * aplique ella. Las pantallas que no los aplican no fallan: quedan con
 * el título debajo del reloj y la última fila de la lista debajo de la
 * barra de gestos, sin ningún aviso.
 *
 * DECISIÓN: no esperar a ese cambio. Aquí se activa el borde a borde a
 * propósito y cada pantalla dice qué vista recibe qué margen. El
 * resultado en pantalla es el mismo de hoy, pero por una razón
 * explícita y verificable en vez de por un comportamiento del sistema
 * que ya tiene fecha de caducidad.
 *
 * POR QUÉ CADA PANTALLA LO DECLARA Y NO SE HACE AUTOMÁTICO. Las siete
 * pantallas no se parecen: en Hoy y Agenda el margen de arriba lo
 * resuelve solo el AppBarLayout (lleva fitsSystemWindows y sabe
 * hacerlo), en Cartera y Ruta la barra superior es una MaterialToolbar
 * suelta que no sabe nada, el FAB necesita margen y no relleno, y el
 * menú inferior necesita el margen de abajo pero NO el del teclado —
 * si se lo diera, el menú saltaría por encima del teclado cada vez que
 * escribes una búsqueda. Adivinar eso desde aquí sería inventar; que
 * cada pantalla lo diga es una línea por pantalla y se lee.
 *
 * MainActivity (el WebView) queda fuera a propósito: el HTML ya
 * resuelve sus márgenes con env(safe-area-inset-*) y viewport-fit=cover
 * en native.css. Dos mecanismos sobre la misma ventana se sumarían.
 *
 * REGLA AL USARLO: una vista va en UNA sola lista. Cada lista instala
 * un escucha sobre la vista, y el segundo reemplazaría al primero.
 */
object Bordes {

    /** Barras de estado y de gestos/botones. */
    private val BARRAS = WindowInsetsCompat.Type.systemBars()

    /**
     * Arriba se suma el recorte de pantalla (muesca): en horizontal la
     * muesca puede quedar de lado y no la cubre systemBars.
     */
    private val SUPERIOR =
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()

    private val TECLADO = WindowInsetsCompat.Type.ime()

    /**
     * @param actividad la pantalla completa; se le activa el borde a borde.
     * @param arriba vistas fijas de arriba que deben bajar lo que mida
     *        la barra de estado (una MaterialToolbar suelta, típicamente).
     * @param abajo vistas fijas de abajo que deben subir lo que mida la
     *        barra de gestos SIN reaccionar al teclado (el menú inferior).
     * @param conTeclado contenido que se desplaza: sube por la barra de
     *        gestos y, cuando el teclado está abierto, por lo que mida
     *        el teclado — lo que sea más alto de los dos, nunca ambos.
     * @param margenAbajo vistas que flotan y no se pueden rellenar por
     *        dentro sin deformarse (el FAB): se les mueve el margen.
     */
    fun aplicar(
        actividad: Activity,
        arriba: List<View?> = emptyList(),
        abajo: List<View?> = emptyList(),
        conTeclado: List<View?> = emptyList(),
        margenAbajo: List<View?> = emptyList()
    ) {
        val ventana = actividad.window

        WindowCompat.setDecorFitsSystemWindows(ventana, false)

        // Las barras se pintan transparentes para que se vea debajo el
        // fondo de la pantalla. En esta app siempre es oscuro —
        // cau_background es #0C0E0D y en Modo Sol es negro — así que
        // los iconos del sistema van claros en los dos casos y no hay
        // nada que decidir en tiempo de ejecución.
        ventana.statusBarColor = Color.TRANSPARENT
        ventana.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ventana.isNavigationBarContrastEnforced = false
        }
        WindowCompat.getInsetsController(ventana, ventana.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        for (v in arriba) if (v != null) rellenoArriba(v)
        for (v in abajo) if (v != null) rellenoAbajo(v, false, actividad)
        for (v in conTeclado) if (v != null) rellenoAbajo(v, true, actividad)
        for (v in margenAbajo) if (v != null) margenInferior(v)

        // El primer reparto de márgenes puede haber ocurrido antes de
        // que se instalaran los escuchas de aquí arriba. Se pide otro.
        ViewCompat.requestApplyInsets(ventana.decorView)
    }

    private fun rellenoArriba(v: View) {
        val base = Rect(v.paddingLeft, v.paddingTop, v.paddingRight, v.paddingBottom)
        ViewCompat.setOnApplyWindowInsetsListener(v) { vista, margenes ->
            val m = margenes.getInsets(SUPERIOR)
            vista.setPadding(base.left, base.top + m.top, base.right, base.bottom)
            // Se devuelven sin consumir: en Android 10 y anteriores,
            // consumirlos aquí dejaría sin márgenes a las vistas
            // hermanas que vienen después en el layout.
            margenes
        }
    }

    private fun rellenoAbajo(v: View, teclado: Boolean, actividad: Activity) {
        val base = Rect(v.paddingLeft, v.paddingTop, v.paddingRight, v.paddingBottom)
        ViewCompat.setOnApplyWindowInsetsListener(v) { vista, margenes ->
            val barras = margenes.getInsets(BARRAS).bottom
            val tecla = if (teclado) margenes.getInsets(TECLADO).bottom else 0
            val extra = if (tecla > barras) tecla else barras
            vista.setPadding(base.left, base.top, base.right, base.bottom + extra)
            if (teclado && tecla > 0) acercarAlFoco(actividad)
            margenes
        }
    }

    private fun margenInferior(v: View) {
        val inicial = v.layoutParams as? ViewGroup.MarginLayoutParams ?: return
        val base = inicial.bottomMargin
        ViewCompat.setOnApplyWindowInsetsListener(v) { vista, margenes ->
            val destino = base + margenes.getInsets(BARRAS).bottom
            val lp = vista.layoutParams as? ViewGroup.MarginLayoutParams
            // La comparación no es un adorno: asignar layoutParams pide
            // otra medición, que dispara otro reparto de márgenes. Sin
            // esta guarda serían infinitos.
            if (lp != null && lp.bottomMargin != destino) {
                lp.bottomMargin = destino
                vista.layoutParams = lp
            }
            margenes
        }
    }

    /**
     * Con borde a borde activo, en Android 11 en adelante la ventana ya
     * NO se encoge cuando sale el teclado — por eso el relleno de
     * arriba. Pero eso también significa que el sistema deja de
     * desplazar solo el campo enfocado hasta dejarlo visible, que es lo
     * que hacía windowSoftInputMode="adjustResize" en Mensaje y en el
     * panel de Ajustes. Aquí se hace a mano.
     *
     * En Android 10 y anteriores la ventana sí sigue encogiéndose y el
     * sistema sigue desplazando por su cuenta; esta llamada es entonces
     * redundante, no dañina.
     */
    private fun acercarAlFoco(actividad: Activity) {
        val foco = actividad.currentFocus ?: return
        foco.post {
            if (foco.isAttachedToWindow) {
                foco.requestRectangleOnScreen(Rect(0, 0, foco.width, foco.height), false)
            }
        }
    }
}
