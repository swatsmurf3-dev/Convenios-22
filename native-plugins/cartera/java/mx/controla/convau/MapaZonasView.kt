package mx.controla.convau

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.util.AttributeSet
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.animation.DecelerateInterpolator
import android.view.animation.PathInterpolator
import androidx.core.content.ContextCompat
import androidx.core.graphics.ColorUtils

/**
 * ═══════════════════════════════════════════════════════════════════
 * MapaZonasView — el mapa de zonas de Cartera
 * ═══════════════════════════════════════════════════════════════════
 *
 * No es una ilustración: es un CONTROL. Tocar una zona la abre.
 *
 * El mapa no está dibujado, se calcula. Entra un punto por colonia y
 * Voronoi.kt devuelve los polígonos que reparten el plano. Por eso una
 * zona nueva aparece sola y cada gestor obtiene el suyo del mismo
 * código. Sin SDK de mapas: quince polígonos y un Path.
 *
 * ─────────────────────────────────────────────────────────────────
 * UN SOLO COLOR, Y QUE LA INTENSIDAD HABLE
 * ─────────────────────────────────────────────────────────────────
 * Antes el color decía el NIVEL (verde/ámbar/rojo) y la transparencia
 * decía la CARGA. Son el mismo dato codificado dos veces, y el
 * resultado se leía como manchas: tres tonos peleando en un plano de
 * quince piezas.
 *
 * Ahora todo el calor es rojo y lo único que varía es cuánto: una
 * colonia con veinte vencidos pesa más que una con dos, y eso se ve
 * sin leer una cifra. La que está al día pierde el relleno y se queda
 * en contorno — desaparece del calor, que es justo lo que significa.
 *
 * ─────────────────────────────────────────────────────────────────
 * HUECO ENTRE CELDAS
 * ─────────────────────────────────────────────────────────────────
 * Los polígonos compartían arista, así que el reparto se leía como un
 * diagrama de sectores. Separadas ~2dp se leen como PIEZAS, que es lo
 * que son: cada una se puede tocar.
 *
 * ─────────────────────────────────────────────────────────────────
 * EL RÓTULO SIEMPRE LEGIBLE
 * ─────────────────────────────────────────────────────────────────
 * El nombre iba directo sobre el relleno: en una celda cargada, texto
 * claro sobre rojo intenso. Ahora lleva detrás una cápsula del color
 * del fondo, que es lo que garantiza el contraste sin bajarle el color
 * a la celda.
 */
class MapaZonasView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    /**
     * Una zona, ya resuelta por JS. Kotlin no calcula nada de esto:
     * ni cuántos faltan, ni cuánto dinero, ni dónde va el punto.
     */
    data class Zona(
        val clave: String,
        val nombre: String,
        /** Posición en el plano, 0..1. La colocó el gestor. */
        val x: Double,
        val y: Double,
        val pendientes: Int,
        val total: Int,
        /**
         * Nivel de urgencia, ya decidido por JS: "bad", "warn" u "ok".
         *
         * Antes la vista lo deducía de pendientes/total, y desde que
         * `pendientes` pasó a significar VENCIDOS esa cuenta dejó de
         * tener sentido: con 318 clientes de ruta sobre 341, un vencido
         * entre veintitrés daba una carga de 0.04 y la zona salía casi
         * transparente. El denominador bueno son los COBRABLES, y ése
         * solo lo conoce JS.
         */
        val nivel: String,
        /** Texto del renglón chico, ya redactado por JS. */
        val pie: String,
        /**
         * El color del calor. Hoy CarteraSheet manda el mismo para
         * todas (rojo de peligro) y la intensidad hace el resto; el
         * campo se queda porque es el punto donde se decide, y ahí
         * tiene que seguir si algún día vuelve a haber más de uno.
         */
        val color: Int,
        /**
         * ¿Tiene clientes con el filtro puesto? El mapa dibuja SIEMPRE
         * todas las zonas para no cambiar de forma al filtrar, pero una
         * zona vacía no se puede abrir: se dibuja apagada y no responde
         * al toque, igual que un botón deshabilitado.
         */
        val activa: Boolean = true,
    )

    private val relleno = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val borde = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeJoin = Paint.Join.ROUND
    }
    private val capsula = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val tinta = Paint(Paint.ANTI_ALIAS_FLAG)
    private val tintaChica = Paint(Paint.ANTI_ALIAS_FLAG)
    private val camino = Path()

    /** 0..1 — avance de la entrada. Cada celda arranca escalonada. */
    private var entrada = 0f
    private var animEntrada: ValueAnimator? = null

    /** Acercamiento al tocar: escala y punto sobre el que se acerca. */
    private var zoom = 1f
    private var zoomPivotX = 0.5f
    private var zoomPivotY = 0.5f
    private var animZoom: ValueAnimator? = null

    private val curva = PathInterpolator(0.2f, 0.85f, 0.15f, 1f)
    private val pinturaCalle = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }

    /** Qué zonas se dibujaron la última vez. Ver aplicar(). */
    private var huellaZonas: String = ""

    /**
     * Los tres colores del tema, resueltos UNA vez.
     *
     * Venían clavados en hexadecimal (0xFF0C0E0D y compañía), y con eso
     * el Modo Sol —que sube el contraste para leer bajo el sol de
     * mediodía— no podía tocarlos: justo el momento en que el mapa más
     * necesita leerse.
     *
     * Se leen aquí y no en onDraw porque onDraw corre sesenta veces por
     * segundo durante las animaciones, y buscar un color en el tema es
     * trabajo que no cambia entre fotogramas.
     */
    private val colFondo = ContextCompat.getColor(context, R.color.cau_background)
    private val colTexto = ContextCompat.getColor(context, R.color.cau_on_surface)
    private val colApagado = ContextCompat.getColor(context, R.color.cau_on_surface_muted)

    private var zonas: List<Zona> = emptyList()
    private var celdas: List<Voronoi.Celda> = emptyList()
    private var porClave: Map<String, Zona> = emptyMap()

    /** La celda bajo el dedo ahora mismo. Solo para el realce. */
    private var tocada: String? = null

    var onZonaTocada: ((String) -> Unit)? = null

    private fun dp(v: Float) = v * resources.displayMetrics.density

    init {
        borde.strokeWidth = dp(1.5f)
        tinta.textSize = dp(10.5f)
        tinta.textAlign = Paint.Align.CENTER
        tinta.isFakeBoldText = true
        tintaChica.textSize = dp(8.5f)
        tintaChica.textAlign = Paint.Align.CENTER
    }

    fun aplicar(nuevas: List<Zona>) {
        zonas = nuevas
        porClave = nuevas.associateBy { it.clave }
        celdas = if (nuevas.isEmpty()) {
            emptyList()
        } else {
            Voronoi.celdas(nuevas.map { Voronoi.Sitio(it.clave, it.x, it.y) })
        }
        reiniciarZoom()

        // La entrada SOLO se anima cuando cambia el reparto de zonas.
        // aplicar() corre en cada actualización de datos —cada cobro,
        // cada cambio de filtro—, y relanzarla ahí haría parpadear el
        // mapa entero: parecería que se recarga solo.
        val huella = nuevas.joinToString("|") { it.clave }
        if (huella != huellaZonas) {
            huellaZonas = huella
            animarEntrada()
        }
        invalidate()
    }

    private fun animarEntrada() {
        animEntrada?.cancel()
        entrada = 0f
        animEntrada = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 620
            interpolator = DecelerateInterpolator()
            addUpdateListener { entrada = it.animatedValue as Float; invalidate() }
            start()
        }
    }

    /** Vuelve el mapa a su escala normal. Lo llama CarteraSheet al volver. */
    fun reiniciarZoom() {
        animZoom?.cancel()
        zoom = 1f
        // La opacidad también: si no, al volver de una zona el mapa
        // seguiría casi transparente del acercamiento anterior.
        alpha = 1f
        invalidate()
    }

    /**
     * Se acerca a una celda. El acercamiento ocurre ANTES de abrir la
     * zona, no después: así el dedo ve a dónde va, y el desvanecido
     * cose las dos pantallas.
     */
    private fun acercarA(celda: Voronoi.Celda, alTerminar: () -> Unit) {
        val c = celda.centro
        zoomPivotX = c.x.toFloat()
        zoomPivotY = c.y.toFloat()
        animZoom?.cancel()
        animZoom = ValueAnimator.ofFloat(1f, 3f).apply {
            duration = 340
            interpolator = curva
            addUpdateListener {
                zoom = it.animatedValue as Float
                // El desvanecido arranca a mitad del acercamiento:
                // primero se ve a dónde vas, luego se va.
                val t = ((zoom - 1f) / 2f).coerceIn(0f, 1f)
                alpha = 1f - (t - 0.45f).coerceAtLeast(0f) / 0.55f * 0.85f
                invalidate()
            }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(a: android.animation.Animator) { alTerminar() }
            })
            start()
        }
    }

    // Las animaciones se sueltan al salir de pantalla: un ValueAnimator
    // vivo sobre una vista desprendida sigue pidiendo repintados que ya
    // no se ven.
    override fun onDetachedFromWindow() {
        animEntrada?.cancel()
        animZoom?.cancel()
        super.onDetachedFromWindow()
    }

    /**
     * Alto proporcional al ancho, PERO si el contenedor le da un alto
     * concreto, lo toma. Un mapa que no cabe entero deja de ser un
     * mapa: el punto es ver el reparto completo de un vistazo.
     */
    /**
     * ═══ EL MAPA NUNCA PIDE MÁS DE LO QUE CABE EN PANTALLA ═══
     *
     * Iba con layout_height="0dp" y peso, o sea que tomaba EXACTAMENTE
     * lo que el contenedor le diera. Y dentro de un CoordinatorLayout
     * con appbar_scrolling_view_behavior, ese contenedor puede medir más
     * que la pantalla: el mapa heredaba el exceso y se salía por abajo,
     * cortando colonias enteras bajo el menú.
     *
     * Ahora se mide él, y con dos topes:
     *
     *   · la proporción 1.15, para que no se estire en pantallas largas;
     *   · y el alto REAL de la ventana menos donde empieza el mapa, que
     *     es la única medida que no miente sin importar qué haga el
     *     layout por encima.
     *
     * El segundo tope es el que arregla el desbordamiento: aunque le
     * ofrezcan mil píxeles, no toma más de los que quedan hasta el borde
     * de la pantalla, menos el hueco del menú.
     */
    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val ancho = MeasureSpec.getSize(widthMeasureSpec)
        val porProporcion = (ancho * 1.15f).toInt()

        // Cuánto queda de verdad desde donde arranca el mapa hasta abajo.
        val sitio = IntArray(2)
        getLocationInWindow(sitio)
        val altoVentana = resources.displayMetrics.heightPixels
        val huecoMenu = (86 * resources.displayMetrics.density).toInt()
        val disponible = altoVentana - sitio[1] - huecoMenu

        val modo = MeasureSpec.getMode(heightMeasureSpec)
        val ofrecido = MeasureSpec.getSize(heightMeasureSpec)

        var alto = porProporcion
        if (modo != MeasureSpec.UNSPECIFIED && ofrecido > 0) {
            alto = minOf(alto, ofrecido)
        }
        // sitio[1] vale 0 en la primera medición, antes de que la vista
        // tenga posición: en ese caso no se aplica este tope o daría el
        // alto de la pantalla entera.
        if (sitio[1] > 0 && disponible > 0) {
            alto = minOf(alto, disponible)
        }
        setMeasuredDimension(ancho, maxOf(alto, (120 * resources.displayMetrics.density).toInt()))
    }

    override fun onDraw(canvas: Canvas) {
        if (celdas.isEmpty()) return
        // Margen interior: sin él, el rótulo de una zona pegada al
        // borde se corta a la mitad contra el marco redondeado.
        val margen = dp(8f)
        val an = width - margen * 2
        val al = height - margen * 2
        val hueco = dp(1.2f)

        // El acercamiento se aplica al lienzo entero, desde el punto de
        // la zona tocada. El recorte redondeado lo pone el layout
        // (clipToOutline sobre cr_bg_mapa).
        val guardado = canvas.save()
        if (zoom != 1f) {
            canvas.scale(zoom, zoom, margen + zoomPivotX * an, margen + zoomPivotY * al)
        }

        dibujarCalles(canvas, margen, an, al)

        for ((indice, celda) in celdas.withIndex()) {
            val z = porClave[celda.clave] ?: continue
            if (celda.poligono.size < 3) continue
            // Sin vencidos: el rótulo baja de intensidad, pero la celda
            // se sigue viendo. Ver una zona en verde es información.
            val listo = z.pendientes == 0
            val resaltada = celda.clave == tocada

            // ENTRADA ESCALONADA. Cada celda arranca un poco después que
            // la anterior; el tope evita que con veinte colonias la
            // última tarde un segundo en aparecer.
            val arranque = (indice * 0.045f).coerceAtMost(0.55f)
            val avance = ((entrada - arranque) / (1f - arranque)).coerceIn(0f, 1f)
            if (avance <= 0f) continue

            // El polígono se encoge hacia su centro para dejar hueco con
            // los vecinos: dos aristas compartidas se leen como una
            // línea de diagrama, dos aristas separadas como dos piezas.
            val c = celda.centro
            val cx = margen + (c.x * an).toFloat()
            val cy = margen + (c.y * al).toFloat()
            camino.reset()
            celda.poligono.forEachIndexed { i, p ->
                val px = margen + (p.x * an).toFloat()
                val py = margen + (p.y * al).toFloat()
                val dx = px - cx
                val dy = py - cy
                val d = kotlin.math.hypot(dx, dy)
                val f = if (d > hueco) (d - hueco) / d else 0f
                val qx = cx + dx * f
                val qy = cy + dy * f
                if (i == 0) camino.moveTo(qx, qy) else camino.lineTo(qx, qy)
            }
            camino.close()

            // LA INTENSIDAD ES EL DATO. Sube con la proporción de
            // vencidos, no con un nivel de tres escalones: así una
            // colonia con 9 de 18 se distingue de una con 3 de 18.
            // UNA ZONA SANA SE VE. Antes se dibujaba con opacidad CERO y
            // el mapa parecía tener solo vencidos: doce colonias
            // desaparecían de la vista por el mérito de estar al día.
            //
            // Un mapa donde solo aparece lo malo no es un mapa, es una
            // alarma — y encima deja sin tocar las zonas que sí están
            // bien, porque el dedo no ve dónde caer.
            // ═══ EL VERDE TIENE QUE LEERSE COMO VERDE ═══
            //
            // Con alfa 58 sobre el fondo casi negro, el verde salía
            // #133924: un gris verdoso. Al lado de un rojo a 165 (#A73535)
            // el ojo lo leía como "apagado", no como "sano" — y el mapa
            // seguía pareciendo que solo tenía vencidos.
            //
            // Los tres niveles se acercan en intensidad. Lo que distingue
            // una zona de otra pasa a ser el TONO, que es lo que se
            // pretendía; la intensidad solo separa lo urgente de lo que
            // no lo es.
            val alfa = when {
                !z.activa -> 8
                resaltada -> 215
                z.nivel == "bad" -> 175
                z.nivel == "warn" -> 150
                else -> 120
            }
            relleno.color = ColorUtils.setAlphaComponent(z.color, (alfa * avance).toInt())
            canvas.drawPath(camino, relleno)

            val alfaBorde = when {
                !z.activa -> 38
                resaltada -> 255
                z.nivel == "bad" -> 230
                z.nivel == "warn" -> 190
                else -> 150
            }
            borde.color = ColorUtils.setAlphaComponent(z.color, (alfaBorde * avance).toInt())
            canvas.drawPath(camino, borde)

            // ── El rótulo ──
            // Va al centro de la CELDA, no al punto de la zona: con una
            // celda alargada el punto queda pegado a un borde y el
            // nombre se saldría de su propia región.
            val anchoUtil = anchoDeCelda(celda, an) * 0.86f - hueco * 2
            val nombre = recortar(z.nombre, tinta, anchoUtil)
            if (nombre.isEmpty()) continue
            val pie = if (!z.activa) "—" else recortar(z.pie, tintaChica, anchoUtil)
            val cyLim = cy.coerceIn(margen + dp(12f), height - margen - dp(14f))

            // Cápsula del color del fondo detrás del texto: es lo que
            // mantiene legible el nombre sobre una celda cargada sin
            // tener que apagarle el color a la celda.
            val anchoTexto = maxOf(tinta.measureText(nombre), tintaChica.measureText(pie))
            val alfaCapsula = (if (z.activa) 200 else 120) * avance
            capsula.color = ColorUtils.setAlphaComponent(colFondo, alfaCapsula.toInt())
            canvas.drawRoundRect(
                cx - anchoTexto / 2 - dp(5f), cyLim - dp(10f),
                cx + anchoTexto / 2 + dp(5f), cyLim + dp(15f),
                dp(6f), dp(6f), capsula
            )

            val alfaTexto = (if (!z.activa) 90 else if (listo) 150 else 255) * avance
            tinta.color = ColorUtils.setAlphaComponent(colTexto, alfaTexto.toInt())
            canvas.drawText(nombre, cx, cyLim, tinta)

            tintaChica.color = ColorUtils.setAlphaComponent(
                if (listo || !z.activa) colApagado else z.color,
                alfaTexto.toInt()
            )
            canvas.drawText(pie, cx, cyLim + dp(11f), tintaChica)
        }
        canvas.restoreToCount(guardado)
    }

    /**
     * LAS CALLES. Una trama tenue debajo de las celdas: no son calles
     * reales, son la textura que hace que el reparto se lea como un
     * plano y no como un gráfico de sectores. Posiciones fijas, no al
     * azar: un trazado que cambia en cada repintado se nota y marea.
     */
    private fun dibujarCalles(canvas: Canvas, margen: Float, an: Float, al: Float) {
        if (entrada <= 0f) return
        pinturaCalle.strokeWidth = dp(1f)
        val vert = floatArrayOf(0.14f, 0.31f, 0.47f, 0.63f, 0.79f, 0.93f)
        val horz = floatArrayOf(0.18f, 0.38f, 0.56f, 0.74f, 0.89f)
        val alfa = (24 * entrada).toInt()
        pinturaCalle.color = ColorUtils.setAlphaComponent(colTexto, alfa)
        for ((i, f) in vert.withIndex()) {
            val desvio = if (i % 2 == 0) dp(9f) else -dp(7f)
            canvas.drawLine(
                margen + f * an, margen,
                margen + f * an + desvio, margen + al, pinturaCalle,
            )
        }
        for ((i, f) in horz.withIndex()) {
            val desvio = if (i % 2 == 0) -dp(6f) else dp(8f)
            canvas.drawLine(
                margen, margen + f * al,
                margen + an, margen + f * al + desvio, pinturaCalle,
            )
        }
    }

    /** Ancho aproximado de la celda a la altura de su centro. */
    private fun anchoDeCelda(celda: Voronoi.Celda, an: Float): Float {
        var min = Double.MAX_VALUE
        var max = -Double.MAX_VALUE
        for (p in celda.poligono) {
            if (p.x < min) min = p.x
            if (p.x > max) max = p.x
        }
        return ((max - min) * an).toFloat()
    }

    private fun recortar(txt: String, p: Paint, ancho: Float): String {
        if (ancho <= 0f) return ""
        if (p.measureText(txt) <= ancho) return txt
        var n = txt.length
        while (n > 1 && p.measureText(txt.substring(0, n) + "…") > ancho) n--
        return if (n <= 1) "" else txt.substring(0, n) + "…"
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (celdas.isEmpty()) return false
        val margen = dp(8f)
        val an = width - margen * 2
        val al = height - margen * 2
        // Se deshace el acercamiento antes de preguntar qué celda es:
        // con el lienzo escalado, el dedo cae sobre un punto distinto
        // del que la vista tiene guardado.
        val px = ((event.x - margen) / an - zoomPivotX) / zoom + zoomPivotX
        val py = ((event.y - margen) / al - zoomPivotY) / zoom + zoomPivotY
        val p = Voronoi.Punto(px.toDouble(), py.toDouble())
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                val bajo = Voronoi.celdaEn(p, celdas)?.clave
                // Una zona que el filtro dejó vacía no se resalta ni se
                // abre: tocarla no lleva a ningún sitio útil.
                tocada = if (porClave[bajo]?.activa == true) bajo else null
                invalidate()
                // true SIEMPRE en el DOWN, o no llegan el resto de los
                // eventos y el mapa se queda sin poder responder.
                return true
            }
            MotionEvent.ACTION_MOVE -> {
                // El dedo se salió de la celda que empezó: se cancela,
                // como haría cualquier botón.
                val ahora = Voronoi.celdaEn(p, celdas)?.clave
                if (ahora != tocada) { tocada = null; invalidate() }
                return true
            }
            MotionEvent.ACTION_UP -> {
                val clave = tocada
                tocada = null
                invalidate()
                if (clave != null) {
                    performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                    // performClick() para no romper TalkBack: sin él, la
                    // vista sería intocable con lector de pantalla.
                    performClick()
                    val celda = celdas.firstOrNull { it.clave == clave }
                    if (celda != null) {
                        acercarA(celda) { onZonaTocada?.invoke(clave) }
                    } else {
                        onZonaTocada?.invoke(clave)
                    }
                }
                return true
            }
            MotionEvent.ACTION_CANCEL -> {
                tocada = null
                invalidate()
                return true
            }
        }
        return super.onTouchEvent(event)
    }

    override fun performClick(): Boolean {
        super.performClick()
        return true
    }
}
