package mx.controla.convau

import android.app.Activity
import android.graphics.Color
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView

/**
 * ═══════════════════════════════════════════════════════════════════
 * CampanaNav — la campana de pendientes, flotando sobre TODAS las
 * pantallas
 * ═══════════════════════════════════════════════════════════════════
 *
 * QUÉ RESUELVE
 * Los pendientes (compromisos de pago y notas con fecha) caen en un día
 * concreto. El gestor puede estar en Cartera, en Mensajes o en Ruta
 * cuando eso importa. Una entrada que viviera solo en Hoy obligaría a
 * navegar para enterarse — y lo que no se ve, no se atiende.
 *
 * POR QUÉ ES UNA VISTA FLOTANTE Y NO UNA PESTAÑA MÁS
 * La barra inferior tiene cuatro destinos. Una quinta pestaña sería
 * espacio permanente para algo que se vacía cada noche y que muchos días
 * está en cero. La campana, en cambio, NO EXISTE cuando no hay nada:
 * ese es el punto — así no estorba la mayor parte del tiempo, sin
 * depender de acertar la posición perfecta.
 *
 * POR QUÉ SE ENGANCHA DESDE ShellNav Y NO PANTALLA POR PANTALLA
 * ShellNav.instalar() ya lo llama cada Activity que forma parte del
 * shell (Hoy, Cartera, Agenda, Ajustes) y también el WebView. Colgarse
 * de ahí es UNA edición en vez de seis, y garantiza que ninguna pantalla
 * nueva se olvide de la campana: si tiene menú, tiene campana.
 *
 * DE DÓNDE SALE EL NÚMERO
 * De JS. El espejo de /compromisos vive en el WebView, así que el conteo
 * llega por CampanaPlugin.setPendientes() y se guarda aquí, estático.
 * Las Activities nativas no consultan Firebase por su cuenta: mismo
 * criterio de `JS calcula, Kotlin presenta` que rige el resto del
 * proyecto.
 *
 * SOBRE EL ESTADO ESTÁTICO
 * `pendientes` es del objeto, no de la Activity, porque la campana tiene
 * que mostrar lo mismo en las seis pantallas y sobrevivir a que Android
 * destruya y recree cualquiera de ellas. Al instalarse, cada pantalla
 * lee el valor vigente en vez de esperar a que JS se lo vuelva a mandar.
 */
object CampanaNav {

    private const val TAG_VISTA = "convau_campana"

    /**
     * v433 · Una pantalla que enseña el conteo de pendientes ella misma
     * (Clientes en Gala: la tarjeta «Con pendiente»). Con campanaPropia()
     * en true no se le cuelga la campana flotante y cada conteo nuevo le
     * llega a pendientesCambiaron(), en el hilo principal.
     */
    interface Propia {
        fun campanaPropia(): Boolean
        fun pendientesCambiaron(n: Int)
    }

    /** El conteo vigente (el mismo de la campana). */
    fun conteo(): Int = pendientes

    /** Lo mismo que tocar la campana: abre el panel de pendientes. */
    fun tocar(activity: Activity) {
        try {
            onTocada?.invoke(activity)
        } catch (e: Throwable) {
            Traza.anota("CampanaNav.tocar", e)
        }
    }

    /** Conteo vigente. Lo escribe JS vía CampanaPlugin.setPendientes(). */
    private var pendientes = 0

    /**
     * Todas las pantallas que tienen campana colgada.
     *
     * FALLO REAL EN CAMPO (v147): al marcar un pendiente como cumplido
     * desde el panel, el número del globo NO bajaba. Solo cambiaba al
     * navegar a otra pantalla.
     *
     * La causa: cada Activity tiene SU PROPIA copia de la campana en su
     * árbol de vistas, y actualizar() repintaba una sola — la que
     * ShellNav.activityVisible() creía al frente. Pero el panel se abre
     * trayendo el WebView adelante, así que se repintaba la campana de
     * Hoy, que estaba debajo. Al cambiar de pantalla, instalar() volvía
     * a correr y ahí sí se refrescaba: de ahí el síntoma.
     *
     * Con referencias débiles para no impedir que Android libere una
     * Activity destruida — una lista de referencias fuertes a Activities
     * es una fuga de memoria de manual.
     */
    private val pantallas = mutableListOf<java.lang.ref.WeakReference<Activity>>()

    private fun registrar(activity: Activity) {
        // De paso se limpian las muertas y la propia, para no acumular
        // duplicados: instalar() se llama muchas veces sobre la misma.
        pantallas.removeAll { val a = it.get(); a == null || a === activity }
        pantallas.add(java.lang.ref.WeakReference(activity))
    }

    /**
     * Qué hacer al tocarla. Lo pone CampanaPlugin al registrarse.
     *
     * Recibe la Activity donde ocurrió el toque porque el panel de
     * pendientes (paso 4) se abre ENCIMA de la pantalla actual con un
     * startActivity — y para eso hace falta saber cuál es. Antes era
     * () -> Unit y solo avisaba a JS; ahora quien decide qué abrir
     * necesita el contexto real del toque.
     */
    var onTocada: ((Activity) -> Unit)? = null

    private fun dp(v: View, valor: Float): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, valor, v.resources.displayMetrics).toInt()

    /**
     * Cuelga la campana del contenedor raíz de la Activity.
     *
     * Se usa android.R.id.content y no el layout propio de cada pantalla
     * porque es el único contenedor que existe igual en las seis, y
     * porque así la campana queda POR ENCIMA de todo lo que la pantalla
     * dibuje, sin tener que tocar seis XML distintos.
     *
     * Idempotente: si ya está colgada, solo se refresca. instalar() se
     * llama muchas veces sobre la misma Activity (cada showView del HTML
     * reinstala el menú), y colgar una segunda campana encima de la
     * primera dejaría dos contadores desincronizados.
     */
    fun instalar(activity: Activity) {
        val raiz = activity.findViewById<ViewGroup>(android.R.id.content) ?: return
        registrar(activity)
        // v433 · Una pantalla Gala que enseña el conteo ella misma no lleva
        // la campana flotante (en Clientes taparía «Nuevo cliente»).
        if (activity is Propia && activity.campanaPropia()) {
            raiz.findViewWithTag<View>(TAG_VISTA)?.let { raiz.removeView(it) }
            try { activity.pendientesCambiaron(pendientes) } catch (e: Throwable) { Traza.anota("CampanaNav.propia", e) }
            return
        }
        val yaEsta = raiz.findViewWithTag<View>(TAG_VISTA)
        if (yaEsta != null) { pintar(yaEsta); return }

        val contenedor = FrameLayout(activity).apply {
            tag = TAG_VISTA
            isClickable = true
            setOnClickListener { onTocada?.invoke(activity) }
        }

        val boton = ImageView(activity).apply {
            setImageResource(R.drawable.cp_ic_campana)
            setBackgroundResource(R.drawable.cp_bg_campana)
            val p = dp(this, 10f)
            setPadding(p, p, p, p)
            // El icono se tiñe con el color de texto normal, no con el de
            // marca: el naranja es para acciones, y la campana en sí no
            // es una alerta — la alerta es el número rojo de encima.
            setColorFilter(Color.parseColor("#F5F3EF"))
        }
        val ladoBoton = FrameLayout.LayoutParams(dp(boton, 44f), dp(boton, 44f))
        contenedor.addView(boton, ladoBoton)

        val contador = TextView(activity).apply {
            tag = "$TAG_VISTA/n"
            setBackgroundResource(R.drawable.cp_bg_contador)
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            includeFontPadding = false
        }
        val lpContador = FrameLayout.LayoutParams(dp(contador, 19f), dp(contador, 19f)).apply {
            gravity = Gravity.TOP or Gravity.END
        }
        contenedor.addView(contador, lpContador)

        // Arriba a la derecha. El margen superior sale del inset real de
        // la barra de estado y no de un número fijo: en pantallas con
        // muesca o con barra alta, un valor clavado dejaba la campana
        // medio tapada.
        val insetArriba = try {
            val id = activity.resources.getIdentifier("status_bar_height", "dimen", "android")
            if (id > 0) activity.resources.getDimensionPixelSize(id) else dp(contenedor, 24f)
        } catch (e: Throwable) { dp(contenedor, 24f) }

        val lp = FrameLayout.LayoutParams(dp(contenedor, 52f), dp(contenedor, 52f)).apply {
            gravity = Gravity.TOP or Gravity.END
            topMargin = insetArriba + dp(contenedor, 6f)
            marginEnd = dp(contenedor, 10f)
        }
        raiz.addView(contenedor, lp)
        contenedor.elevation = dp(contenedor, 8f).toFloat()

        pintar(contenedor)
    }

    /**
     * Escribe el conteo nuevo y refresca TODAS las campanas colgadas, no
     * solo la de la pantalla que parece estar al frente.
     *
     * Repintar solo una las desincroniza: el gestor resuelve un
     * pendiente en una pantalla y al volver a otra sigue viendo el
     * número viejo, que es peor que no tener contador — un aviso que
     * miente deja de mirarse.
     */
    fun actualizar(n: Int) {
        pendientes = if (n < 0) 0 else n
        val it = pantallas.iterator()
        while (it.hasNext()) {
            val act = it.next().get()
            if (act == null || act.isFinishing || act.isDestroyed) { it.remove(); continue }
            act.runOnUiThread {
                if (act is Propia && act.campanaPropia()) {
                    try { act.pendientesCambiaron(pendientes) } catch (e: Throwable) { Traza.anota("CampanaNav.propia", e) }
                    return@runOnUiThread
                }
                val raiz = act.findViewById<ViewGroup>(android.R.id.content)
                    ?: return@runOnUiThread
                val vista = raiz.findViewWithTag<View>(TAG_VISTA)
                if (vista != null) pintar(vista) else instalar(act)
            }
        }
    }

    /**
     * Muestra u oculta según el conteo.
     *
     * GONE y no INVISIBLE: con INVISIBLE la vista sigue interceptando
     * toques en esa esquina, y el gestor tocaría una campana que no ve.
     */
    private fun pintar(vista: View) {
        // v558 · Con «Ocultar datos sensibles» no hay campana: los pendientes son promesas de pago.
        val hay = pendientes > 0 && !GalaEstado.privado(vista.context)
        vista.visibility = if (hay) View.VISIBLE else View.GONE
        if (!hay) return
        val raiz = vista as? ViewGroup ?: return
        val contador = raiz.findViewWithTag<TextView>("$TAG_VISTA/n") ?: return
        contador.text = if (pendientes > 99) "99" else pendientes.toString()
    }
}
