package mx.controla.convau

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.util.AttributeSet
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.animation.DecelerateInterpolator
import android.view.animation.PathInterpolator
import androidx.core.graphics.ColorUtils

/**
 * ═══════════════════════════════════════════════════════════════════
 * MapaZonasView — el mapa de zonas de Cartera
 * ═══════════════════════════════════════════════════════════════════
 *
 * No es una ilustración: es un CONTROL. Tocar una zona la filtra.
 *
 * El mapa no está dibujado, se calcula. Entra un punto por colonia y
 * Voronoi.kt devuelve los polígonos que reparten el plano, cada uno
 * pegado a sus vecinos. Por eso una zona nueva aparece sola y por eso
 * cada gestor obtiene el suyo del mismo código: García y Romero tienen
 * otras colonias y comparten el APK.
 *
 * ─────────────────────────────────────────────────────────────────
 * PARA QUÉ SIRVE, QUE NO ES LO MISMO QUE EL MOSAICO
 * ─────────────────────────────────────────────────────────────────
 * El mosaico de zonas ya dice cuántos faltan y cuánto se lleva de cada
 * colonia, y lo dice mejor. Lo que NO puede decir, porque las ordena
 * alfabéticamente, es qué zonas quedan cerca unas de otras.
 *
 * Para decidir qué colonias armar en un jueves, eso es justo lo que
 * falta — y es lo único que se perdió al matar la pantalla de Ruta.
 *
 * ─────────────────────────────────────────────────────────────────
 * SIN SDK DE MAPAS
 * ─────────────────────────────────────────────────────────────────
 * Quince polígonos y un Path. MapLibre salió del APK en la v187 y no
 * vuelve: esto funciona sin red, sin señal y sin los 4 MB.
 *
 * ─────────────────────────────────────────────────────────────────
 * UNA VISTA, NO QUINCE HIJAS
 * ─────────────────────────────────────────────────────────────────
 * Quince zonas serían quince vistas más quince rótulos para dibujar
 * polígonos. Aquí es UNA que los pinta en onDraw, igual que el panal
 * de Hoy y que la huella del mosaico.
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
        /** Texto del renglón chico, ya redactado por JS. */
        val pie: String,
        val color: Int,
        /**
         * ¿Tiene clientes con el filtro puesto?
         *
         * El mapa dibuja SIEMPRE todas las zonas para no cambiar de
         * forma al filtrar. Pero una zona que el filtro dejó sin
         * clientes no se puede abrir: llevaría a una pantalla vacía sin
         * explicar por qué. Se dibuja apagada y no responde al toque —
         * que es lo mismo que hace un botón deshabilitado, y se lee
         * igual de rápido.
         */
        val activa: Boolean = true,
    )

    private val relleno = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val borde = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeJoin = Paint.Join.ROUND
    }
    private val tinta = Paint(Paint.ANTI_ALIAS_FLAG)
    private val tintaChica = Paint(Paint.ANTI_ALIAS_FLAG)
    private val camino = Path()
    private val caja = Rect()

    /**
     * ═══════════════════════════════════════════════════════════════
     * LOS EFECTOS
     * ═══════════════════════════════════════════════════════════════
     * El mapa dibujado sin más es un diagrama. Lo que lo vuelve una
     * pantalla son tres cosas, y ninguna es adorno:
     *
     *   ENTRADA — las celdas aparecen escalonadas en vez de todas de
     *   golpe. El ojo sigue el reparto y entiende que son regiones
     *   distintas antes de leer un solo nombre.
     *
     *   ACERCAMIENTO — al tocar una zona, el mapa se acerca a ella
     *   antes de abrirla. Es lo que ata la colonia que tocaste con la
     *   lista que aparece después; sin eso son dos pantallas sin
     *   relación.
     *
     *   CALLES — una trama tenue debajo de las celdas. No representa
     *   calles reales: da textura de plano para que el reparto se lea
     *   como una ciudad y no como un gráfico de sectores.
     */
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

    private var zonas: List<Zona> = emptyList()
    private var celdas: List<Voronoi.Celda> = emptyList()
    private var porClave: Map<String, Zona> = emptyMap()

    /** La celda bajo el dedo ahora mismo. Solo para el realce. */
    private var tocada: String? = null

    var onZonaTocada: ((String) -> Unit)? = null

    private fun dp(v: Float) = v * resources.displayMetrics.density

    init {
        borde.strokeWidth = dp(1.5f)
        tinta.textSize = dp(10f)
        tinta.textAlign = Paint.Align.CENTER
        tintaChica.textSize = dp(8f)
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
        //
        // aplicar() corre en cada actualización de datos —cada cobro,
        // cada cambio de filtro—, y relanzar la entrada ahí haría
        // parpadear el mapa entero cada vez. Parecería que se recarga
        // sola, que es justo lo contrario de lo que una animación de
        // entrada debe transmitir.
        //
        // Se compara la lista de claves: si son las mismas zonas en el
        // mismo orden, solo cambiaron los números y no hay nada que
        // presentar de nuevo.
        val huella = nuevas.joinToString("|") { it.clave }
        if (huella != huellaZonas) {
            huellaZonas = huella
            animarEntrada()
        }
        // Si las zonas no cambiaron, la entrada en curso sigue su camino
        // y las ya presentadas se quedan como estaban.
        invalidate()
    }

    /**
     * Entrada escalonada. Se anima UNA sola vez por tanda de datos: si
     * se relanzara en cada actualización, cobrar un cliente haría
     * parpadear el mapa entero y parecería que se recarga sola.
     */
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
     * zona, no después: así el dedo ve a dónde va.
     */
    private fun acercarA(celda: Voronoi.Celda, alTerminar: () -> Unit) {
        val c = celda.centro
        zoomPivotX = c.x.toFloat()
        zoomPivotY = c.y.toFloat()
        animZoom?.cancel()
        // Se acerca FUERTE y se desvanece al final.
        //
        // Con 1.55x y sin desvanecido, el mapa daba un tironcito y la
        // pantalla saltaba: parecían dos cosas sin relación. Llegando a
        // 3x, la celda tocada llena el hueco justo antes de que aparezca
        // su lista, y el desvanecido cose las dos pantallas — que es lo
        // que hace el diseño acercándose sobre el mismo lienzo.
        //
        // 340ms: por debajo de 300 no se percibe el recorrido, por
        // encima de 400 estorba cuando llevas veinte cobros.
        animZoom = ValueAnimator.ofFloat(1f, 3f).apply {
            duration = 340
            interpolator = curva
            addUpdateListener {
                zoom = it.animatedValue as Float
                // El desvanecido arranca a mitad del acercamiento, no al
                // principio: primero se ve a dónde vas, luego se va.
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
     * Alto proporcional al ancho.
     *
     * ═══ EL MAPA SE AJUSTA AL HUECO, NO AL REVÉS ═══
     * Antes pedía siempre ancho × 1.15. En un teléfono de 850dp, con la
     * cabecera ocupando 456, quedaban 394 para el mapa y él pedía 451:
     * se salía 57dp por abajo y colonias enteras quedaban cortadas.
     *
     * Un mapa que no cabe entero deja de ser un mapa — el punto es ver
     * el reparto completo de un vistazo, no descubrirlo desplazando.
     *
     * Así que si el contenedor le da un alto concreto, lo toma. La
     * proporción solo se usa cuando nadie le impone nada.
     */
    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val ancho = MeasureSpec.getSize(widthMeasureSpec)
        val modo = MeasureSpec.getMode(heightMeasureSpec)
        val altoOfrecido = MeasureSpec.getSize(heightMeasureSpec)
        val alto = when {
            modo == MeasureSpec.EXACTLY -> altoOfrecido
            modo == MeasureSpec.AT_MOST && altoOfrecido > 0 ->
                minOf(altoOfrecido, (ancho * 1.15f).toInt())
            else -> (ancho * 1.15f).toInt()
        }
        setMeasuredDimension(ancho, alto)
    }

    override fun onDraw(canvas: Canvas) {
        if (celdas.isEmpty()) return
        // Las celdas se dibujan con un margen: sin él, el rótulo de una
        // zona pegada al borde se corta a la mitad. En la captura del
        // 14-ago, "Cuentas Pase / 10 de 10" quedaba partido arriba.
        val margen = dp(2f)
        val an = width - margen * 2
        val al = height - margen * 2

        // El acercamiento se aplica al lienzo entero: se escala todo
        // desde el punto de la zona tocada, igual que el diseño.
        val guardado = canvas.save()
        if (zoom != 1f) {
            canvas.scale(zoom, zoom, margen + zoomPivotX * an, margen + zoomPivotY * al)
        }

        dibujarCalles(canvas, margen, an, al)

        for ((indice, celda) in celdas.withIndex()) {
            val z = porClave[celda.clave] ?: continue
            if (celda.poligono.size < 3) continue
            val listo = z.pendientes == 0
            val resaltada = celda.clave == tocada

            camino.reset()
            celda.poligono.forEachIndexed { i, p ->
                val px = margen + (p.x * an).toFloat()
                val py = margen + (p.y * al).toFloat()
                if (i == 0) camino.moveTo(px, py) else camino.lineTo(px, py)
            }
            camino.close()

            // La intensidad crece con lo que falta: una zona con veinte
            // pendientes pesa más en la vista que una con dos. Así el
            // mapa se lee sin leer una sola cifra.
            val carga = if (z.total > 0) z.pendientes.toFloat() / z.total else 0f
            val alfa = when {
                !z.activa -> 10
                listo -> 22
                resaltada -> 150
                else -> (40 + 90 * carga).toInt()
            }
            // ENTRADA ESCALONADA. Cada celda arranca un poco después
            // que la anterior; el tope evita que con veinte colonias la
            // última tarde un segundo en aparecer.
            val arranque = (indice * 0.045f).coerceAtMost(0.55f)
            val avance = ((entrada - arranque) / (1f - arranque)).coerceIn(0f, 1f)
            if (avance <= 0f) continue

            relleno.color = ColorUtils.setAlphaComponent(z.color, (alfa * avance).toInt())
            canvas.drawPath(camino, relleno)

            val alfaBorde = if (!z.activa) 40 else if (listo) 70 else 200
            borde.color = ColorUtils.setAlphaComponent(z.color, (alfaBorde * avance).toInt())
            canvas.drawPath(camino, borde)

            // ── El rótulo ──
            // Va al centro de la CELDA, no al punto de la zona: con una
            // celda alargada el punto queda pegado a un borde y el
            // nombre se saldría de su propia región.
            val c = celda.centro
            val cx = margen + (c.x * an).toFloat()
            val cy = margen + (c.y * al).toFloat()

            // Se recorta el nombre al ancho que de verdad hay. Sin esto,
            // "Norberto Treviño Zapata" se derrama sobre la colonia
            // vecina y el mapa deja de decir la verdad.
            val anchoUtil = anchoDeCelda(celda, an) * 0.9f
            tinta.color = when {
                !z.activa -> ColorUtils.setAlphaComponent(0xFFFFFFFF.toInt(), 60)
                listo -> ColorUtils.setAlphaComponent(0xFFFFFFFF.toInt(), 110)
                else -> 0xFFFFFFFF.toInt()
            }
            // El texto se mantiene dentro del recuadro aunque el centro
            // de la celda quede pegado a un borde.
            val cyLim = cy.coerceIn(dp(12f), height - dp(14f))
            val nombre = recortar(z.nombre, tinta, anchoUtil)
            canvas.drawText(nombre, cx, cyLim, tinta)

            tintaChica.color = ColorUtils.setAlphaComponent(
                z.color, if (!z.activa) 70 else if (listo) 120 else 255
            )
            // El pie viene redactado de JS. Antes se armaba aquí como
            // "27 de 27", que con 318 rutas de 341 clientes decía lo
            // mismo en todas las zonas y no ayudaba a decidir nada.
            val pie = if (!z.activa) "—" else z.pie
            canvas.drawText(recortar(pie, tintaChica, anchoUtil), cx, cyLim + dp(11f), tintaChica)
        }
        canvas.restoreToCount(guardado)
    }

    /**
     * LAS CALLES. Una trama tenue debajo de las celdas.
     *
     * No son calles reales —el mapa es una representación— sino la
     * textura que hace que el reparto se lea como un plano y no como un
     * gráfico de sectores. Van DEBAJO de los rellenos, que son
     * semitransparentes, así que se ven a través.
     *
     * Las posiciones son fijas, no al azar: un trazado que cambia en
     * cada repintado se nota y marea.
     */
    private fun dibujarCalles(canvas: Canvas, margen: Float, an: Float, al: Float) {
        if (entrada <= 0f) return
        pinturaCalle.strokeWidth = dp(1f)
        // Avenidas casi verticales, ligeramente inclinadas: una retícula
        // perfecta parece cuadrícula de hoja, no ciudad.
        val vert = floatArrayOf(0.14f, 0.31f, 0.47f, 0.63f, 0.79f, 0.93f)
        val horz = floatArrayOf(0.18f, 0.38f, 0.56f, 0.74f, 0.89f)
        val alfa = (26 * entrada).toInt()
        pinturaCalle.color = ColorUtils.setAlphaComponent(0xFFFFFFFF.toInt(), alfa)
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
        if (ancho <= 0f || p.measureText(txt) <= ancho) return txt
        var n = txt.length
        while (n > 1 && p.measureText(txt.substring(0, n) + "…") > ancho) n--
        return if (n <= 1) "" else txt.substring(0, n) + "…"
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (celdas.isEmpty()) return false
        val margen = dp(2f)
        val an = width - margen * 2
        val al = height - margen * 2
        // Se deshace el acercamiento antes de preguntar qué celda es:
        // con el lienzo escalado, el dedo cae sobre un punto distinto
        // del que la vista tiene guardado. Sin esto, tocar estando
        // acercado abriría la zona equivocada.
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
                    // SE ACERCA Y LUEGO ABRE. Es lo que ata la colonia
                    // que tocaste con la lista que aparece: sin el
                    // acercamiento son dos pantallas sin relación.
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
