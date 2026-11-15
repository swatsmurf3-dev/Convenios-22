package mx.controla.convau

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Handler
import android.os.Looper
import android.util.Base64
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Calendar
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * ═══════════════════════════════════════════════════════════════════
 * EscaneoAltaNativo — Nuevo cliente lee la foto sin JS (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Hasta la v418 el botón «Escanear» de Nuevo cliente le pasaba la foto a
 * window.analizarEscaneoNativo (www/ia-mensajes.js) y sondeaba el resultado
 * por evaluateJavascript. Con el WebView apagado no hay quién la lea.
 *
 * Aquí se hace lo mismo que `_analizarImagenAlta` + `_pedirLecturaAlta`:
 *
 *   1. La foto se reduce como ia-imagen.js (ESCANEO_NORMAL: lado mayor
 *      1400, JPEG al 75 %). El tope de 3,5 MB de base64 es el mismo.
 *   2. El prompt (ALTA_SCAN_PROMPT) lo da armar-prompt
 *      (`{tipo:'escaneo', cual:'alta'}`); si el servidor no contesta, el de
 *      ia-nucleo-escaneo.js que viaja en el APK (WwwDelApk). No hay copia en
 *      Kotlin.
 *   3. gemini-proxy con el modelo de MODELO_IA y la configuración de
 *      extracción (1600 tokens, temperatura 0.1, sin pensar), 45 s.
 *      `res.ok` siempre. Si el servidor se quedó sin tiempo (502/504 o
 *      «timed out»), el SEGUNDO intento es más chico (ESCANEO_DEGRADADO:
 *      1000 px al 65 %), no el mismo (CLAUDE.md §9).
 *   4. La respuesta se lee como JS (partes que no son «thought», sin
 *      ``` de markdown; corte por tokens dicho como tal) y se normaliza con
 *      EscaneoAlta (nucleo/, comprobado contra el JS real).
 *
 * Los errores dicen EN QUÉ PASO se quedó, como `_pasoEscaneo` de JS
 * («[enviando 212KB] …»). Y el mismo tope de 40 s para todo el proceso.
 *
 * Interruptor: ACTIVO. En false, la hoja vuelve a leer la foto por JS.
 */
object EscaneoAltaNativo {

    const val ACTIVO = true

    private val SITIO = ServidorFunciones.SITIO   // v526: Firebase, Netlify de respaldo
    private const val TOPE_TOTAL_MS = 40_000L
    private const val TOPE_GEMINI_MS = 45_000
    private const val TOPE_PROMPT_MS = 8_000
    private const val LADO_NORMAL = 1400
    private const val CALIDAD_NORMAL = 75
    private const val LADO_DEGRADADO = 1000
    private const val CALIDAD_DEGRADADO = 65

    private val hilo = Executors.newSingleThreadExecutor { r -> Thread(r, "EscaneoAlta").apply { isDaemon = true } }
    private val principal = Handler(Looper.getMainLooper())

    /** Lo que recibe la hoja: los campos listos (ya limpios) y el aviso, o el motivo. */
    sealed class Final {
        class Listo(val lim: Map<String, String?>, val avisoCuadre: String) : Final()
        class Fallo(val motivo: String) : Final()
    }

    private class Falla(msg: String) : RuntimeException(msg)
    private class SinTiempo : RuntimeException("sin tiempo")

    @Volatile private var lecturas = 0
    @Volatile private var ultimoFallo = ""

    /**
     * Lee la foto (data URL, como la entrega la cámara de la hoja). `paso`
     * y `fin` llegan en el hilo principal; `fin` exactamente una vez.
     */
    fun leer(ctx: Context, dataUrl: String, paso: (String) -> Unit, fin: (Final) -> Unit) {
        lecturas++
        val app = ctx.applicationContext
        val hecho = AtomicBoolean(false)
        val pasoRef = java.util.concurrent.atomic.AtomicReference("recibiendo foto")
        fun marcar(p: String) {
            pasoRef.set(p)
            principal.post { if (!hecho.get()) paso(p) }
        }
        fun terminar(f: Final) {
            if (!hecho.compareAndSet(false, true)) return
            if (f is Final.Fallo) ultimoFallo = f.motivo
            principal.post { fin(f) }
        }
        // El mismo tope duro de JS: pase lo que pase, a los 40 s se dice dónde se quedó.
        principal.postDelayed({
            val p = pasoRef.get()
            terminar(Final.Fallo("[" + p + "] Se quedó en: " + p + " (40 s sin terminar)"))
        }, TOPE_TOTAL_MS)

        hilo.execute {
            try {
                val bytes = decodificar(dataUrl) ?: throw Falla("No se pudo leer la foto, intenta otra vez.")
                val modelo = WwwDelApk.modelo(app) ?: throw Falla("No se pudo armar la petición: falta el modelo (MODELO_IA) dentro de la app.")
                val prompt = prompt(app) ?: throw Falla("No se pudo armar la petición: falta el prompt del escaneo dentro de la app.")

                marcar("comprimiendo")
                var img = reducir(bytes, LADO_NORMAL, CALIDAD_NORMAL) ?: throw Falla("No se pudo leer la foto, intenta otra vez.")
                MensajeCrudo.problemaDeImagen(img.length)?.let { throw Falla(it) }
                marcar("enviando " + kb(img) + "KB")
                var ex: Map<String, Any?>
                try {
                    ex = pedirLectura(img, modelo, prompt)
                } catch (s: SinTiempo) {
                    Traza.anota("escaneoAlta", "servidor sin tiempo a " + kb(img) + " KB; se reintenta degradado")
                    marcar("comprimiendo (2)")
                    img = reducir(bytes, LADO_DEGRADADO, CALIDAD_DEGRADADO) ?: throw Falla("No se pudo leer la foto, intenta otra vez.")
                    MensajeCrudo.problemaDeImagen(img.length)?.let { throw Falla(it) }
                    marcar("enviando " + kb(img) + "KB (2)")
                    ex = try {
                        pedirLectura(img, modelo, prompt)
                    } catch (s2: SinTiempo) {
                        throw Falla("El servidor se quedó sin tiempo dos veces (corta a los 10 s). No es la foto: es la conexión o el servidor. Vuelve a intentar en un minuto.")
                    }
                }
                marcar("normalizando")
                val r = EscaneoAlta.normalizar(ex, hoy())
                // Lo que hacía `limpiar` antes de cruzar el puente: la hoja
                // se escribió para ese texto.
                val lim = LinkedHashMap<String, String?>()
                for ((k, v) in r.lim) lim[k] = EscaneoAlta.paraLaHoja(v)
                marcar("listo")
                terminar(Final.Listo(lim, EscaneoAlta.paraLaHoja(r.avisoCuadre) ?: ""))
            } catch (e: EscaneoAlta.SinDatos) {
                terminar(Final.Fallo("[" + pasoRef.get() + "] " + (e.message ?: "")))
            } catch (f: Falla) {
                Traza.anota("escaneoAlta", "[" + pasoRef.get() + "] " + (f.message ?: ""))
                terminar(Final.Fallo("[" + pasoRef.get() + "] " + (f.message ?: "")))
            } catch (err: Throwable) {
                Traza.anota("escaneoAlta", err)
                terminar(Final.Fallo("[" + pasoRef.get() + "] " + err.javaClass.simpleName + ": " + (err.message ?: "")))
            }
        }
    }

    /** `new Date().toLocaleDateString('es-MX')`: D/M/AAAA sin ceros. */
    private fun hoy(): String {
        val c = Calendar.getInstance()
        return "${c.get(Calendar.DAY_OF_MONTH)}/${c.get(Calendar.MONTH) + 1}/${c.get(Calendar.YEAR)}"
    }

    private fun kb(b64: String): Long = Math.round(b64.length / 1024.0)

    private fun decodificar(dataUrl: String): ByteArray? = try {
        val coma = dataUrl.indexOf(',')
        Base64.decode(if (coma >= 0) dataUrl.substring(coma + 1) else dataUrl, Base64.DEFAULT)
    } catch (err: Throwable) {
        Traza.anota("escaneoAlta.decodificar", err)
        null
    }

    /** comprimirParaEscaneo: lado mayor `lado`, JPEG a `calidad`, en base64 sin prefijo. */
    private fun reducir(bytes: ByteArray, lado: Int, calidad: Int): String? {
        var bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
        val mayor = maxOf(bmp.width, bmp.height)
        if (mayor > lado) {
            val f = lado.toFloat() / mayor
            val escalado = Bitmap.createScaledBitmap(bmp, maxOf(1, Math.round(bmp.width * f)), maxOf(1, Math.round(bmp.height * f)), true)
            if (escalado !== bmp) { bmp.recycle(); bmp = escalado }
        }
        val salida = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.JPEG, calidad, salida)
        bmp.recycle()
        return Base64.encodeToString(salida.toByteArray(), Base64.NO_WRAP)
    }

    /** El prompt del servidor, o el del APK. */
    private fun prompt(ctx: Context): String? {
        try {
            val r = post("$SITIO/armar-prompt", JsonJs.stringify(linkedMapOf("tipo" to "escaneo", "cual" to "alta", "cliente" to linkedMapOf<String, Any?>())), TOPE_PROMPT_MS)
            val p = (r.json as? Map<*, *>)?.get("prompt")
            if (r.ok && p is String && p.length > 200) return p
            Traza.anota("escaneoAlta.prompt", "el servidor contestó " + r.codigo + (r.errorRed?.let { " · $it" } ?: "") + ": se usa el del APK")
        } catch (err: Throwable) {
            Traza.anota("escaneoAlta.prompt", err)
        }
        return WwwDelApk.promptAlta(ctx)
    }

    /**
     * `_pedirLecturaAlta`: una tanda contra MODELOS_EXTRACCION (hoy uno, el
     * de MODELO_IA). Lanza SinTiempo si el servidor se quedó sin tiempo, o
     * Falla con el motivo nombrado. Devuelve el JSON leído.
     */
    private fun pedirLectura(b64: String, modelo: String, prompt: String): Map<String, Any?> {
        val cuerpo = linkedMapOf<String, Any?>(
            "modelo" to modelo,
            "contents" to listOf(linkedMapOf("parts" to listOf(
                linkedMapOf("inline_data" to linkedMapOf("mime_type" to "image/jpeg", "data" to b64)),
                linkedMapOf("text" to prompt)
            ))),
            "generationConfig" to MensajeCrudo.configEscaneo(modelo, 1600)
        )
        val r = post("$SITIO/gemini-proxy", JsonJs.stringify(cuerpo), TOPE_GEMINI_MS)
        if (r.errorRed != null) throw Falla(r.errorRed)
        val js = r.json as? Map<*, *>
        if (!r.ok || js == null) {
            val pista = r.texto.take(160)
            Traza.anota("escaneoAlta", "HTTP " + r.codigo + " · " + modelo + " · " + kb(b64) + " KB · " + pista)
            if (r.codigo == 504 || r.codigo == 502 || Regex("timed out|task timeout", RegexOption.IGNORE_CASE).containsMatchIn(r.texto)) throw SinTiempo()
            val m = ((js?.get("error") as? Map<*, *>)?.get("message") as? String)
            throw Falla(m ?: ("El servidor respondió " + r.codigo + ". " + pista))
        }
        val error = js["error"] as? Map<*, *>
        if (error != null) {
            val codigo = (error["code"] as? Number)?.toInt()
            Traza.anota("escaneoAlta", modelo + " · " + (codigo ?: "") + " " + (error["message"] ?: ""))
            if (codigo == 504) throw SinTiempo()
            throw Falla((error["message"] as? String) ?: "No se pudo leer la imagen (revisa tu conexión).")
        }
        val cand = ((js["candidates"] as? List<*>)?.firstOrNull() as? Map<*, *>) ?: emptyMap<String, Any?>()
        val partes = ((cand["content"] as? Map<*, *>)?.get("parts") as? List<*>) ?: emptyList<Any?>()
        var texto = partes.mapNotNull { it as? Map<*, *> }
            .filter { it["thought"] != true && it["text"] is String && (it["text"] as String).isNotEmpty() }
            .joinToString("") { it["text"] as String }.trim()
        texto = texto.replace(Regex("^```(?:json)?\\s*|\\s*```$"), "").trim()
        val fin = cand["finishReason"] as? String
        if (fin == "MAX_TOKENS" && !texto.trim().endsWith("}")) {
            throw Falla("La lectura se cortó a la mitad (el documento traía demasiados campos). Vuelve a intentar; si se repite, fotografía solo la parte con los datos del crédito.")
        }
        var ex = JsonJs.parseONulo(texto) as? Map<*, *>
        if (ex == null) {
            Regex("\\{[\\s\\S]*\\}").find(texto)?.let { ex = JsonJs.parseONulo(it.value) as? Map<*, *> }
        }
        val leido = ex
        if (leido == null) {
            if (texto.isEmpty()) throw Falla("El modelo no devolvió nada" + (if (fin != null) " ($fin)" else "") + ". Vuelve a intentar.")
            throw Falla("La respuesta no vino en JSON válido. Toma la foto más de frente y vuelve a intentar.")
        }
        val out = LinkedHashMap<String, Any?>()
        for ((k, v) in leido) out[k.toString()] = v
        return out
    }

    private class Respuesta(val codigo: Int, val texto: String, val json: Any?, val errorRed: String?, val vencio: Boolean = false) {
        val ok: Boolean get() = errorRed == null && codigo in 200..299
    }

    /** v526 · Firebase primero; si Firebase no está, la misma petición a Netlify (ServidorFunciones). */
    private fun post(url: String, cuerpo: String, topeMs: Int): Respuesta {
        val r = postUna(url, cuerpo, topeMs)
        val respaldo = ServidorFunciones.respaldoDe(url) ?: return r
        val pide = ServidorFunciones.pideRespaldo(r.json)
        val pasar = ServidorFunciones.pasarAlRespaldo(r.codigo, r.errorRed != null, r.vencio, r.json != null, pide)
        ServidorFunciones.anotar(r.codigo, r.errorRed != null, pasar, pide)
        return if (pasar) postUna(respaldo, cuerpo, topeMs) else r
    }

    /** POST JSON. Nunca lanza: lo que falle viaja en errorRed. */
    private fun postUna(url: String, cuerpo: String, topeMs: Int): Respuesta {
        var c: HttpURLConnection? = null
        return try {
            c = URL(url).openConnection() as HttpURLConnection
            c.requestMethod = "POST"
            c.connectTimeout = topeMs
            c.readTimeout = topeMs
            c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            val bytes = cuerpo.toByteArray(Charsets.UTF_8)
            c.setFixedLengthStreamingMode(bytes.size)
            c.outputStream.use { it.write(bytes) }
            val codigo = c.responseCode
            val flujo = if (codigo in 200..299) c.inputStream else c.errorStream
            val texto = flujo?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
            Respuesta(codigo, texto, JsonJs.parseONulo(texto), null)
        } catch (err: java.net.SocketTimeoutException) {
            Respuesta(0, "", null, "el servidor no contestó en " + (topeMs / 1000) + " s. Revisa la señal y vuelve a intentar.", vencio = true)
        } catch (err: java.io.IOException) {
            Respuesta(0, "", null, "No se pudo leer la imagen (revisa tu conexión). " + err.javaClass.simpleName + (err.message?.let { ": $it" } ?: ""))
        } catch (err: Throwable) {
            Respuesta(0, "", null, err.javaClass.simpleName + ": " + (err.message ?: ""))
        } finally {
            try { c?.disconnect() } catch (err: Throwable) { Traza.anota("escaneoAlta.post", err) }
        }
    }

    /** Para Ajustes → Permisos. */
    fun resumen(): String = "lecturas: $lecturas" + (if (ultimoFallo.isNotEmpty()) " · último fallo: $ultimoFallo" else "")
}
