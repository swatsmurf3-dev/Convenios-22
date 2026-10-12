package mx.controla.convau

import android.graphics.Bitmap
import android.graphics.Canvas
import com.google.android.gms.maps.model.Tile
import com.google.android.gms.maps.model.TileProvider
import java.io.ByteArrayOutputStream

/**
 * ZonasTeselas — las zonas como capa de teselas del mapa de Google (v474).
 *
 * Google Maps pide cada tesela (x, y, acercamiento) en su propio hilo; aquí
 * se pinta con ZonasDibujo lo que cae en ella. Así las zonas salen nítidas a
 * cualquier acercamiento sin cientos de polígonos ni miles de rayas sueltas
 * en el mapa (PLAN-GALA.md §36).
 *
 * HILO: solo lee `p`, que no cambia (una cartera nueva es un Preparado
 * nuevo y una capa nueva). No toca vistas.
 */
class ZonasTeselas(private val p: ZonasDibujo.Preparado, private val tam: Int, private val trazo: Float) : TileProvider {

    override fun getTile(x: Int, y: Int, zoom: Int): Tile {
        return try {
            val n = Math.pow(2.0, zoom.toDouble())
            val ox = x / n
            val oy = y / n
            if (!p.toca(ox, oy, ox + 1.0 / n, oy + 1.0 / n)) return TileProvider.NO_TILE
            val bmp = Bitmap.createBitmap(tam, tam, Bitmap.Config.ARGB_8888)
            ZonasDibujo.dibujar(Canvas(bmp), p, ox, oy, tam * n, tam, tam, trazo)
            val out = ByteArrayOutputStream()
            bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
            bmp.recycle()
            Tile(tam, tam, out.toByteArray())
        } catch (err: Throwable) {
            Traza.anota("ZonasTeselas", err)
            TileProvider.NO_TILE
        }
    }
}
