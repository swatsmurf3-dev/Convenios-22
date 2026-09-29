package mx.controla.convau

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean

/**
 * ═══════════════════════════════════════════════════════════════════
 * UbicacionNativa — el GPS y la dirección del formulario, sin WebView (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo que hacían `navigator.geolocation.getCurrentPosition(…,
 * GEO_OPTS_PRECISO)` y el fetch a Nominatim de obtenerUbicacionActualDirecta
 * y mpReverseGeocode (www/index.html), con el LocationManager de Android
 * (sin Play Services: no es una librería nueva) y HttpURLConnection.
 *
 * LA LECTURA (leer):
 *   · fresca, como maximumAge:0: no se usa la última conocida, que puede
 *     ser de la casa anterior de la ruta;
 *   · GPS y red a la vez; la primera lectura del GPS gana. Una de red
 *     también gana si ya es buena (±30 m); si no, se guarda por si el GPS
 *     no llega;
 *   · 20 s de tope, como timeout:20000 («un fix de GPS en frío tarda más
 *     que la red»). Al tope, la mejor que haya llegado; si ninguna, error.
 *
 * EL PERMISO lo pide la hoja nativa (CLAUDE.md §7), no este archivo: aquí
 * solo se pregunta si está y, sin él, se contesta el error «permiso».
 *
 * LA DIRECCIÓN (direccion): la misma petición a Nominatim que JS
 * (reverse, zoom 18, addressdetails=1). Coordenadas → texto: un borrador
 * que el gestor corrige (CLAUDE.md §10). Nominatim pide un User-Agent que
 * diga quién llama; el del WebView lo ponía solo.
 *
 * Todas las respuestas llegan una sola vez y en el hilo principal.
 */
object UbicacionNativa {

    const val TOPE_MS = 20_000L
    const val BUENA_M = 30f

    const val ERROR_PERMISO = "permiso"
    const val ERROR_APAGADO = "apagado"
    const val ERROR_TOPE = "tope"

    private val principal = Handler(Looper.getMainLooper())

    fun permisoConcedido(ctx: Context): Boolean =
        ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    /** Los dos permisos que pide la hoja (los declara el CI desde siempre). */
    val PERMISOS = arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)

    /**
     * Una lectura fresca. `alTerminar(ubicacion, error)`: la ubicación, o
     * null y ERROR_PERMISO / ERROR_APAGADO / ERROR_TOPE / el mensaje del
     * sistema. Devuelve con qué cancelarla (al cerrar la hoja).
     */
    fun leer(ctx: Context, alTerminar: (Location?, String?) -> Unit): () -> Unit {
        val hecho = AtomicBoolean(false)
        val lm = ctx.applicationContext.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        if (lm == null) {
            principal.post { alTerminar(null, "sin servicio de ubicación") }
            return {}
        }
        if (!permisoConcedido(ctx)) {
            principal.post { alTerminar(null, ERROR_PERMISO) }
            return {}
        }
        val proveedores = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER).filter {
            try { lm.isProviderEnabled(it) } catch (_: Throwable) { false }
        }
        if (proveedores.isEmpty()) {
            principal.post { alTerminar(null, ERROR_APAGADO) }
            return {}
        }
        var mejor: Location? = null
        // Las cuatro, no solo onLocationChanged: antes de Android 10 la
        // interfaz no trae métodos por omisión y faltar uno es un
        // AbstractMethodError en cuanto el sistema lo llama.
        val oyente = object : LocationListener {
            override fun onLocationChanged(l: Location) {
                if (hecho.get()) return
                val esGps = l.provider == LocationManager.GPS_PROVIDER
                if (esGps || (l.hasAccuracy() && l.accuracy <= BUENA_M)) {
                    terminar(lm, this, hecho, l, null, alTerminar)
                    return
                }
                val m = mejor
                if (m == null || (l.hasAccuracy() && (!m.hasAccuracy() || l.accuracy < m.accuracy))) mejor = l
            }
            @Deprecated("Solo para Android 9 o menos")
            override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
            override fun onProviderEnabled(provider: String) {}
            override fun onProviderDisabled(provider: String) {}
        }
        try {
            for (p in proveedores) lm.requestLocationUpdates(p, 0L, 0f, oyente, Looper.getMainLooper())
        } catch (e: SecurityException) {
            terminar(lm, oyente, hecho, null, ERROR_PERMISO, alTerminar)
            return {}
        } catch (e: Throwable) {
            Traza.anota("UbicacionNativa.leer", e)
            terminar(lm, oyente, hecho, null, e.javaClass.simpleName + ": " + (e.message ?: ""), alTerminar)
            return {}
        }
        principal.postDelayed({
            val m = mejor
            terminar(lm, oyente, hecho, m, if (m == null) ERROR_TOPE else null, alTerminar)
        }, TOPE_MS)
        return {
            if (hecho.compareAndSet(false, true)) {
                try { lm.removeUpdates(oyente) } catch (e: Throwable) { Traza.anota("UbicacionNativa.cancelar", e) }
            }
        }
    }

    private fun terminar(lm: LocationManager, oyente: LocationListener, hecho: AtomicBoolean, l: Location?, error: String?, alTerminar: (Location?, String?) -> Unit) {
        if (!hecho.compareAndSet(false, true)) return
        try { lm.removeUpdates(oyente) } catch (e: Throwable) { Traza.anota("UbicacionNativa.soltar", e) }
        try { alTerminar(l, error) } catch (e: Throwable) { Traza.anota("UbicacionNativa.alTerminar", e) }
    }

    /**
     * Nominatim reverse, como el fetch de JS. `alTerminar(respuesta, fallo)`:
     * la respuesta como mapas/listas de Kotlin (lo que lee UbicacionReglas),
     * o fallo = true sin red, con un código distinto de 200 o sin JSON
     * (JS caía al catch en los tres casos: `r.json()` lanza con una página
     * de error).
     */
    fun direccion(lat: Double, lng: Double, alTerminar: (Any?, Boolean) -> Unit) {
        Thread {
            var respuesta: Any? = null
            var fallo = true
            try {
                val url = URL("https://nominatim.openstreetmap.org/reverse?format=json&lat=" + Escrituras.numeroJs(lat) +
                    "&lon=" + Escrituras.numeroJs(lng) + "&zoom=18&addressdetails=1")
                val con = url.openConnection() as HttpURLConnection
                con.connectTimeout = 8000
                con.readTimeout = 8000
                con.setRequestProperty("User-Agent", "Convenios/1.0 (mx.controla.convau; Android)")
                con.setRequestProperty("Accept-Language", "es-MX,es")
                try {
                    if (con.responseCode == 200) {
                        val texto = con.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                        // nextValue y no JSONObject: una respuesta que es un arreglo
                        // ([] sin resultados) también es JSON, como para r.json().
                        val valor = org.json.JSONTokener(texto).nextValue()
                        if (valor is JSONObject || valor is JSONArray) {
                            respuesta = aKotlin(valor)
                            fallo = false
                        } else {
                            Traza.anota("UbicacionNativa.direccion", "Nominatim no mandó JSON")
                        }
                    } else {
                        Traza.anota("UbicacionNativa.direccion", "Nominatim contestó " + con.responseCode)
                    }
                } finally {
                    con.disconnect()
                }
            } catch (e: Throwable) {
                Traza.anota("UbicacionNativa.direccion", e)
            }
            val r = respuesta
            val f = fallo
            principal.post {
                try { alTerminar(r, f) } catch (e: Throwable) { Traza.anota("UbicacionNativa.direccion.alTerminar", e) }
            }
        }.start()
    }

    /** JSON de org.json a Map/List de Kotlin (null de JSON = null). */
    private fun aKotlin(v: Any?): Any? = when (v) {
        null, JSONObject.NULL -> null
        is JSONObject -> {
            val m = LinkedHashMap<String, Any?>()
            val it = v.keys()
            while (it.hasNext()) {
                val k = it.next()
                m[k] = aKotlin(v.opt(k))
            }
            m
        }
        is JSONArray -> (0 until v.length()).map { aKotlin(v.opt(it)) }
        is Int -> v.toLong()
        else -> v
    }
}
