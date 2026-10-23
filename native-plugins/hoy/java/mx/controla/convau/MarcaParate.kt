package mx.controla.convau

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader

/**
 * ═══════════════════════════════════════════════════════════════════
 * MarcaParate — la marca «Párate aquí» del mapa de la ruta (v472)
 * ═══════════════════════════════════════════════════════════════════
 *
 * En «Dónde pararme», el punto donde pararse. En la v470 era un círculo
 * dorado con el número de clientes, igual a los de las paradas: un área de
 * 9 clientes y la parada 9 se veían idénticas. Ahora es una etiqueta con
 * texto sobre un palito que termina en el punto exacto (el color nunca va
 * solo, CLAUDE.md §12). PLAN-GALA.md §34.
 *
 * Solo dibujo (CLAUDE.md §1, excepción 2): el Bitmap y a qué altura de él
 * cae el punto (el ancla del marcador). Sin clases de Google, para que la
 * foto de Paparazzi lo pueda dibujar.
 *
 * Los colores son fijos a propósito, como los de las paradas: van sobre el
 * mapa claro de Google, que no cambia con el Modo Sol.
 *
 * v482 · `tenue`: la de los demás lugares del plan («Lugar 2»): más chica,
 * oscura y con borde dorado, para que «Párate aquí» siga mandando.
 * v488 · Se toca para elegir el lugar: llega a 48 dp de alto con aire
 * transparente arriba (Gala.ELEGIR_LUGAR).
 */
object MarcaParate {

    /** El dibujo y la altura del punto dentro de él (0 = arriba, 1 = abajo). */
    class Dibujo(val bmp: Bitmap, val anclaY: Float)

    fun dibujar(ctx: Context, texto: String = MapaRuta.parateAqui(), tenue: Boolean = false): Dibujo {
        val sombra = Gala.dpF(ctx, 3f)
        val alto = Gala.dpF(ctx, if (tenue) 28f else 36f)
        val lado = Gala.dpF(ctx, if (tenue) 11f else 15f)
        val palo = Gala.dpF(ctx, if (tenue) 8f else 12f)
        val punto = Gala.dpF(ctx, if (tenue) 4.5f else 6f)
        val letra = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Gala.sansSemi(ctx)
            textSize = Gala.sp(ctx, if (tenue) 12.5f else 15f)
            textAlign = Paint.Align.CENTER
            color = if (tenue) 0xFFF1E2B8.toInt() else 0xFF1A1407.toInt()
        }
        val ancho = letra.measureText(texto) + lado * 2
        // v488 · La tenue se toca para elegir el lugar (Gala.ELEGIR_LUGAR): al menos 48 dp de alto, con aire
        // transparente arriba (CLAUDE.md §7). Se ve igual; el punto sigue abajo.
        val arriba = if (tenue && Gala.ELEGIR_LUGAR) maxOf(0f, Gala.dpF(ctx, 48f) - (sombra + alto + palo + punto + sombra)) else 0f
        val w = (ancho + sombra * 2).toInt() + 2
        val h = (arriba + sombra + alto + palo + punto + sombra).toInt() + 2
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val cx = w / 2f
        val caja = RectF(cx - ancho / 2, arriba + sombra, cx + ancho / 2, arriba + sombra + alto)
        val radio = alto / 2
        val puntaY = caja.bottom + palo
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        // La sombra de la etiqueta.
        p.color = 0x47000000
        c.drawRoundRect(RectF(caja).apply { offset(0f, sombra * 0.8f) }, radio, radio, p)
        // El palito, del borde de la etiqueta al punto.
        p.color = 0xFF1C1A16.toInt()
        c.drawRect(cx - Gala.dpF(ctx, 1.25f), caja.bottom - 1f, cx + Gala.dpF(ctx, 1.25f), puntaY, p)
        // La etiqueta: el dorado de la parada elegida, con borde oscuro para el mapa claro
        // (la tenue, al revés: oscura con borde dorado).
        if (tenue) {
            p.color = 0xF21C1A16.toInt()
        } else {
            p.shader = LinearGradient(0f, caja.top, 0f, caja.bottom, 0xFFF1E2B8.toInt(), 0xFFC7A96C.toInt(), Shader.TileMode.CLAMP)
        }
        c.drawRoundRect(caja, radio, radio, p)
        p.shader = null
        p.style = Paint.Style.STROKE
        p.strokeWidth = Gala.dpF(ctx, 1.5f)
        p.color = if (tenue) 0xFFD9C08A.toInt() else 0xFF6B5222.toInt()
        val mitad = p.strokeWidth / 2
        c.drawRoundRect(RectF(caja).apply { inset(mitad, mitad) }, radio - mitad, radio - mitad, p)
        // El punto exacto: oscuro con aro dorado.
        p.style = Paint.Style.FILL
        p.color = 0xFF1C1A16.toInt()
        c.drawCircle(cx, puntaY, punto, p)
        p.style = Paint.Style.STROKE
        p.strokeWidth = Gala.dpF(ctx, 2f)
        p.color = 0xFFF1E2B8.toInt()
        c.drawCircle(cx, puntaY, punto - p.strokeWidth / 2, p)
        // El texto.
        val fm = letra.fontMetrics
        c.drawText(texto, cx, caja.centerY() - (fm.ascent + fm.descent) / 2, letra)
        return Dibujo(bmp, puntaY / h)
    }
}
