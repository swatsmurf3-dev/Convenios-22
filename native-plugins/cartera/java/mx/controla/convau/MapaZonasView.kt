package mx.controla.convau

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.util.AttributeSet
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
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
        invalidate()
    }

    /**
     * Alto proporcional al ancho.
     *
     * 0.62 y no 0.75: con tres cuartos el mapa se comía 276dp de los
     * ~494 que tiene el nivel de zonas, y del mosaico se veía una sola
     * fila. Un mapa cuadrado desperdicia alto; uno muy plano deja las
     * celdas como tiras donde no cabe el nombre. Aquí está el punto
     * donde las celdas siguen siendo legibles y todavía asoman
     * mosaicos debajo, que es lo que invita a seguir bajando.
     */
    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val ancho = MeasureSpec.getSize(widthMeasureSpec)
        setMeasuredDimension(ancho, resolveSize((ancho * 0.62f).toInt(), heightMeasureSpec))
    }

    override fun onDraw(canvas: Canvas) {
        if (celdas.isEmpty()) return
        val an = width.toFloat()
        val al = height.toFloat()

        for (celda in celdas) {
            val z = porClave[celda.clave] ?: continue
            if (celda.poligono.size < 3) continue
            val listo = z.pendientes == 0
            val resaltada = celda.clave == tocada

            camino.reset()
            celda.poligono.forEachIndexed { i, p ->
                val px = (p.x * an).toFloat()
                val py = (p.y * al).toFloat()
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
            relleno.color = ColorUtils.setAlphaComponent(z.color, alfa)
            canvas.drawPath(camino, relleno)

            borde.color = ColorUtils.setAlphaComponent(
                z.color, if (!z.activa) 40 else if (listo) 70 else 200
            )
            canvas.drawPath(camino, borde)

            // ── El rótulo ──
            // Va al centro de la CELDA, no al punto de la zona: con una
            // celda alargada el punto queda pegado a un borde y el
            // nombre se saldría de su propia región.
            val c = celda.centro
            val cx = (c.x * an).toFloat()
            val cy = (c.y * al).toFloat()

            // Se recorta el nombre al ancho que de verdad hay. Sin esto,
            // "Norberto Treviño Zapata" se derrama sobre la colonia
            // vecina y el mapa deja de decir la verdad.
            val anchoUtil = anchoDeCelda(celda, an) * 0.9f
            tinta.color = when {
                !z.activa -> ColorUtils.setAlphaComponent(0xFFFFFFFF.toInt(), 60)
                listo -> ColorUtils.setAlphaComponent(0xFFFFFFFF.toInt(), 110)
                else -> 0xFFFFFFFF.toInt()
            }
            val nombre = recortar(z.nombre, tinta, anchoUtil)
            canvas.drawText(nombre, cx, cy, tinta)

            tintaChica.color = ColorUtils.setAlphaComponent(
                z.color, if (!z.activa) 70 else if (listo) 120 else 255
            )
            val pie = when {
                !z.activa -> "—"
                listo -> "listo"
                else -> "${z.pendientes} de ${z.total}"
            }
            canvas.drawText(recortar(pie, tintaChica, anchoUtil), cx, cy + dp(11f), tintaChica)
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
        val p = Voronoi.Punto(
            (event.x / width.toFloat()).toDouble(),
            (event.y / height.toFloat()).toDouble(),
        )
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
                    onZonaTocada?.invoke(clave)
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
