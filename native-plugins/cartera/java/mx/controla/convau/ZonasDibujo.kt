package mx.controla.convau

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.tan

/**
 * ═══════════════════════════════════════════════════════════════════
 * ZonasDibujo — las zonas en el mapa, pintadas con Canvas (v474)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Gala.ZONAS_EN_MAPA. PLAN-GALA.md §36. Lo que calcula ZonasPrecisas
 * (nucleo) se pinta aquí: el relleno de cada zona y sus rayas. Lo usan las
 * teselas del mapa de Google (ZonasTeselas) y la foto de Paparazzi
 * (ZonasMapaGala.sinMapa): el mismo dibujo en los dos.
 *
 * TODAS LAS CELDAS DE UNA ZONA VAN EN UN SOLO Path: si cada celda se
 * rellenara aparte, entre dos celdas vecinas de la misma zona quedaría una
 * línea clara (el suavizado de las dos orillas). En un solo Path el borde
 * compartido no existe para el relleno.
 *
 * Las coordenadas se pasan una vez a Web Mercator (0..1, la proyección de
 * Google Maps): cada tesela solo escala y corre.
 *
 * Los colores son los de la zona en toda la app (GalaJoyas), a media
 * transparencia, con su raya más oscura. Sin clases de Google: la foto de
 * Paparazzi lo puede pintar.
 */
object ZonasDibujo {

    fun mercX(lng: Double): Double = (lng + 180.0) / 360.0

    fun mercY(lat: Double): Double {
        val r = Math.toRadians(lat)
        return (1.0 - ln(tan(r) + 1.0 / cos(r)) / PI) / 2.0
    }

    /** Las celdas en Web Mercator, agrupadas por zona, con su recuadro: se arma una vez por cartera. */
    class Preparado(val mapa: ZonasPrecisas.Mapa, colores: Map<String, Int>) {
        val claves: List<String> = mapa.zonas.map { it.clave }
        private val indice = claves.withIndex().associate { (i, c) -> c to i }
        val zonaDe = IntArray(mapa.celdas.size) { indice[mapa.celdas[it].zona] ?: 0 }
        val xs = Array(mapa.celdas.size) { i -> mapa.celdas[i].lngs.let { l -> DoubleArray(l.size) { mercX(l[it]) } } }
        val ys = Array(mapa.celdas.size) { i -> mapa.celdas[i].lats.let { l -> DoubleArray(l.size) { mercY(l[it]) } } }
        val bordes = Array(mapa.celdas.size) { mapa.celdas[it].borde }
        val x0 = DoubleArray(xs.size) { xs[it].minOrNull() ?: 0.0 }
        val x1 = DoubleArray(xs.size) { xs[it].maxOrNull() ?: 0.0 }
        val y0 = DoubleArray(ys.size) { ys[it].minOrNull() ?: 0.0 }
        val y1 = DoubleArray(ys.size) { ys[it].maxOrNull() ?: 0.0 }
        private val todoX0 = x0.minOrNull() ?: 0.0
        private val todoX1 = x1.maxOrNull() ?: 0.0
        private val todoY0 = y0.minOrNull() ?: 0.0
        private val todoY1 = y1.maxOrNull() ?: 0.0
        val relleno = IntArray(claves.size) { conAlfa(colores[claves[it]] ?: GRIS, 0x80) }
        val raya = IntArray(claves.size) { conAlfa(oscuro(colores[claves[it]] ?: GRIS, 0.62f), 0xF2) }

        /** ¿Hay algo que pintar en este recuadro (Web Mercator)? */
        fun toca(ax0: Double, ay0: Double, ax1: Double, ay1: Double): Boolean =
            mapa.celdas.isNotEmpty() && ax1 >= todoX0 && ax0 <= todoX1 && ay1 >= todoY0 && ay0 <= todoY1
    }

    private const val GRIS = 0xFF9E9E9E.toInt()

    private fun conAlfa(c: Int, a: Int): Int = (c and 0x00FFFFFF) or (a shl 24)

    private fun oscuro(c: Int, f: Float): Int =
        Color.rgb((Color.red(c) * f).toInt(), (Color.green(c) * f).toInt(), (Color.blue(c) * f).toInt())

    /**
     * Pinta lo que cae en el recuadro que empieza en (ox, oy), Web Mercator,
     * con `escala` pixeles por unidad, en un lienzo de ancho × alto.
     * `trazo`: el grueso de la raya, en pixeles.
     */
    fun dibujar(c: Canvas, p: Preparado, ox: Double, oy: Double, escala: Double, ancho: Int, alto: Int, trazo: Float) {
        val margen = (trazo * 2) / escala
        val vx0 = ox - margen
        val vy0 = oy - margen
        val vx1 = ox + ancho / escala + margen
        val vy1 = oy + alto / escala + margen
        val rellenos = arrayOfNulls<Path>(p.claves.size)
        val rayas = arrayOfNulls<Path>(p.claves.size)
        for (i in p.xs.indices) {
            if (p.x1[i] < vx0 || p.x0[i] > vx1 || p.y1[i] < vy0 || p.y0[i] > vy1) continue
            val z = p.zonaDe[i]
            val xs = p.xs[i]
            val ys = p.ys[i]
            val r = rellenos[z] ?: Path().also { rellenos[z] = it }
            for (n in xs.indices) {
                val x = ((xs[n] - ox) * escala).toFloat()
                val y = ((ys[n] - oy) * escala).toFloat()
                if (n == 0) r.moveTo(x, y) else r.lineTo(x, y)
            }
            r.close()
            val b = p.bordes[i]
            for (n in xs.indices) {
                if (!b[n]) continue
                val m = (n + 1) % xs.size
                val l = rayas[z] ?: Path().also { rayas[z] = it }
                l.moveTo(((xs[n] - ox) * escala).toFloat(), ((ys[n] - oy) * escala).toFloat())
                l.lineTo(((xs[m] - ox) * escala).toFloat(), ((ys[m] - oy) * escala).toFloat())
            }
        }
        val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
        for (z in rellenos.indices) {
            val path = rellenos[z] ?: continue
            fill.color = p.relleno[z]
            c.drawPath(path, fill)
        }
        val linea = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = trazo
            strokeCap = Paint.Cap.ROUND
            strokeJoin = Paint.Join.ROUND
        }
        for (z in rayas.indices) {
            val path = rayas[z] ?: continue
            linea.color = p.raya[z]
            c.drawPath(path, linea)
        }
    }

    /** La etiqueta de una zona: un punto de su color, su nombre y cuántos clientes tiene, en una pastilla blanca. */
    fun etiqueta(ctx: Context, nombre: String, total: Int, tono: Int): Bitmap {
        val letra = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Gala.sansSemi(ctx)
            textSize = Gala.sp(ctx, 12f)
            color = 0xFF1A1813.toInt()
        }
        val cifra = Paint(letra).apply { color = oscuro(tono, 0.55f) }
        val cuenta = " " + ClientesGala.miles(total)
        val sombra = Gala.dpF(ctx, 2f)
        val alto = Gala.dpF(ctx, 24f)
        val punto = Gala.dpF(ctx, 3.5f)
        val lado = Gala.dpF(ctx, 8f)
        val antes = lado + punto * 2 + Gala.dpF(ctx, 6f)
        val ancho = antes + letra.measureText(nombre) + cifra.measureText(cuenta) + lado
        val w = (ancho + sombra * 2).toInt() + 2
        val h = (alto + sombra * 2).toInt() + 2
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val caja = RectF(sombra, sombra, sombra + ancho, sombra + alto)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.color = 0x38000000
        c.drawRoundRect(RectF(caja).apply { offset(0f, sombra * 0.7f) }, alto / 2, alto / 2, p)
        p.color = 0xF7FFFFFF.toInt()
        c.drawRoundRect(caja, alto / 2, alto / 2, p)
        p.color = oscuro(tono, 0.72f)
        c.drawCircle(caja.left + lado + punto, caja.centerY(), punto, p)
        val fm = letra.fontMetrics
        val base = caja.centerY() - (fm.ascent + fm.descent) / 2
        c.drawText(nombre, caja.left + antes, base, letra)
        c.drawText(cuenta, caja.left + antes + letra.measureText(nombre), base, cifra)
        return bmp
    }
}
