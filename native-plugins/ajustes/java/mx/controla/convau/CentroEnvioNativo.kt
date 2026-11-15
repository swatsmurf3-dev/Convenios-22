package mx.controla.convau

import android.app.Activity
import android.content.Intent
import android.net.Uri
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * ═══════════════════════════════════════════════════════════════════
 * CentroEnvioNativo — el Centro de envío de WhatsApp sin JS (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo que www/centro-envio.js hacía con el mundo, hecho desde Kotlin. La
 * lógica —quién es la jornada, la cola, el esquema, cada acción, la
 * tanda y el envío— es CentroEnvio.kt (JUnit contra el JS real); aquí
 * solo está su `Mundo`:
 *
 *   · El avance: PrefsNativas, con la MISMA clave y el MISMO JSON que
 *     localStorage (`smsProgreso_<D/M/AAAA>`). PrefsNativas se lo pasa a
 *     JS, y lo que JS dejó hoy se lee tal cual: no se pierde el avance.
 *   · El panel: AjustesPanelSheet por AjustesNativos (repintar completo o
 *     solo la franja, como _ajRepintarPanel y _ajAvisoRapido).
 *   · Cada mensaje con IA: armar-prompt (tipo 'sms', modo `final`, el
 *     mismo cuerpo que mandaba _smsGenerarUnoIA), con tope de 12 s por
 *     mensaje, `res.ok` comprobado y, si la revisión no cupo en los 10 s
 *     del servidor, la segunda petición con el paquete de `correccion`
 *     (distinta de la primera, como en ia-mensajes.js). El servidor no
 *     soporta `crudo` para 'sms': se manda como hoy.
 *   · WhatsApp: el mismo Intent que AjustesSheetPlugin.abrirWhatsapp.
 *
 * LO QUE SE PIERDE A PROPÓSITO (MIGRACION.md, decisión del 29-sep): el
 * «respaldo del teléfono». Si armar-prompt no contesta, JS armaba el
 * prompt él mismo y lo mandaba a gemini-proxy; el motor se queda en el
 * servidor y Kotlin no lo lleva. Ese mensaje sale como fallido, con el
 * motivo, y el gestor lo escribe a mano o vuelve a generar — igual que
 * cuando fallaba también el respaldo. Y si la corrección aplazada no
 * contesta, se usa el texto que el servidor ya revisó y marcó (lo que
 * el teléfono entregaba cuando su segunda vuelta fallaba).
 *
 * EXPORTAR ENLACES (Excel) NO SE PORTÓ: esa acción solo existía en la
 * versión HTML del Centro (smsExportarCSV, visible en el navegador); el
 * panel nativo de la v418 no tenía botón de exportar. Agregarlo sería una
 * función nueva que nadie pidió (CLAUDE.md §3).
 *
 * HILOS: las acciones corren en un hilo propio (`hilo`) con el candado
 * del estado; la tanda de generar corre en OTRO (`hiloTanda`) y suelta el
 * candado mientras espera a la red — justo donde JS soltaba el hilo con
 * sus `await` —, así que se puede tocar Guardar o Mandar mientras genera.
 */
object CentroEnvioNativo {

    /** Interruptor. false = el Centro de envío lo arma JS (v418) aunque Ajustes sea de Kotlin. */
    const val ACTIVO = true

    /** v526: Firebase, con Netlify de respaldo (ServidorFunciones; el mismo de www/servidor-funciones.js). */
    private val ARMAR_PROMPT_URL = ServidorFunciones.SITIO + "/armar-prompt"
    private const val TOPE_MS = 12_000

    /** Las variables del módulo de JS: viven mientras viva el proceso. */
    private val st = CentroEnvio.Estado()
    private val hilo = Executors.newSingleThreadExecutor { r -> Thread(r, "CentroEnvio").apply { isDaemon = true } }
    private val hiloTanda = Executors.newSingleThreadExecutor { r -> Thread(r, "CentroEnvio.tanda").apply { isDaemon = true } }
    private val vigia = Executors.newSingleThreadScheduledExecutor { r -> Thread(r, "CentroEnvio.reloj").apply { isDaemon = true } }

    /**
     * v421: lo llama LoginNativo al fijar OTRO gestor (o el mismo tras
     * «Cambiar de gestor»): sin WebView el proceso sigue vivo, y lo de la
     * cartera anterior no puede volver a guardarse en la nueva.
     */
    fun olvidarCartera() {
        synchronized(st) { CentroEnvio.olvidar(st) }
    }

    /** El panel se abrió sin la cartera nativa: se repinta en cuanto llegue. */
    @Volatile private var esperandoCartera = false

    private fun ahora(): Long = System.currentTimeMillis()

    /** La jornada con la cartera nativa de AHORA. null = todavía no se lee. */
    private fun datosONulo(): CentroEnvio.Datos? =
        FirebaseNativeBridge.clientesCrudosParaEspejo()?.let { CentroEnvio.Datos(it, ahora()) }

    private val mundo = object : CentroEnvio.Mundo {
        override fun datos(): CentroEnvio.Datos = datosONulo() ?: CentroEnvio.Datos(emptyList(), ahora())

        override fun guardar(st: CentroEnvio.Estado) {
            try {
                PrefsNativas.escribir(CentroEnvio.claveAvance(ahora()), CentroEnvio.avanceJson(st))
            } catch (e: Throwable) {
                Traza.anota("CentroEnvioNativo.guardar", e)
            }
        }

        override fun repintar(texto: String, tono: String) {
            pintar(texto, tono, soloMensaje = false)
        }

        override fun avisoRapido(texto: String, tono: String) {
            pintar(texto, tono, soloMensaje = true)
        }

        override fun lanzarTanda(t: CentroEnvio.Arranque.Tanda) {
            hiloTanda.execute {
                try {
                    CentroEnvio.correrTanda(st, t, this)
                } catch (e: Throwable) {
                    Traza.anota("CentroEnvioNativo.tanda", e)
                    synchronized(st) { st.generando = false }
                    pintar("La tanda se detuvo: " + (e.message ?: e.javaClass.simpleName), "error", soloMensaje = false)
                }
            }
        }

        override fun generarIA(k: String, c: Map<String, Any?>): String = pedirMensaje(c)

        override fun dormir(ms: Long) {
            try { Thread.sleep(ms) } catch (e: InterruptedException) { Traza.anota("CentroEnvioNativo.dormir", e) }
        }

        override fun abrirWhatsapp(telefono: String, texto: String): String? = abrirWa(telefono, texto)

        override fun alEnviado(k: String) {
            ShellNav.activityVisible()?.let { GalaEstado.anotarMarca(it, k, MarcasHoy.Tipo.ESCRITO) }
        }

        override fun ahora(): Long = System.currentTimeMillis()
    }

    /** Pinta el panel (con el candado del estado tomado: `campos` lee el estado). */
    private fun pintar(texto: String, tono: String, soloMensaje: Boolean) {
        val json = if (soloMensaje) null else synchronized(st) { camposJson() }
        AjustesNativos.mostrarPanelCentro(null, json ?: "[]", texto, tono, soloMensaje)
    }

    private fun camposJson(): String {
        val d = datosONulo()
        if (d == null) {
            esperandoCartera = true
            return JsonPuro.escribir(listOf(linkedMapOf("tipo" to "nota", "texto" to
                "La cartera todavía no se lee en este teléfono. En cuanto llegue, el Centro de envío se pinta solo.")))
        }
        esperandoCartera = false
        return JsonPuro.escribir(CentroEnvio.campos(st, d))
    }

    /** _smsPrepararNativo() + abrir el panel. */
    fun abrir(act: Activity) {
        hilo.execute {
            val json = try {
                synchronized(st) {
                    limpiarOtrosDias()
                    CentroEnvio.preparar(st, PrefsNativas.leer(CentroEnvio.claveAvance(ahora())))
                    camposJson()
                }
            } catch (e: Throwable) {
                Traza.anota("CentroEnvioNativo.abrir", e)
                JsonPuro.escribir(listOf(linkedMapOf("tipo" to "nota", "texto" to
                    "No se pudo armar el Centro de envío: " + (e.message ?: e.javaClass.simpleName))))
            }
            AjustesNativos.mostrarPanelCentro(act, json, "", "", soloMensaje = false)
        }
    }

    /** La Activity se reconstruyó: se repinta con el estado de ahora (sin volver a preparar). */
    fun repintarDesdeCero() {
        hilo.execute { pintar("", "", soloMensaje = false) }
    }

    /** _smsAccionNativa(clave, valor, v). */
    fun accion(clave: String, valor: String, valores: Map<String, Any?>) {
        hilo.execute {
            try {
                synchronized(st) { CentroEnvio.ejecutarAccion(st, clave, valor, valores, mundo) }
            } catch (e: Throwable) {
                Traza.anota("CentroEnvioNativo.accion", e)
                pintar("No se pudo: " + (e.message ?: e.javaClass.simpleName) + " ($clave)", "error", soloMensaje = false)
            }
        }
    }

    /** Llegó la cartera nativa: si el panel la estaba esperando, se pinta. */
    fun alCambiarLaCartera() {
        if (!esperandoCartera || AjustesNativos.panelActivo != "envio") return
        hilo.execute { pintar("", "", soloMensaje = false) }
    }

    /** _smsCargarProgreso(): se borran los avances de días anteriores. */
    private fun limpiarOtrosDias() {
        val ctx = PrefsNativas.contexto() ?: return
        val hoy = CentroEnvio.claveAvance(ahora())
        for (k in PrefsNativas.todo(ctx).keys) {
            if (k.startsWith(CentroEnvio.PREFIJO_AVANCE) && k != hoy) PrefsNativas.escribir(ctx, k, null)
        }
    }

    // ── armar-prompt ────────────────────────────────────────────────

    private class Respuesta(val codigo: Int, val cuerpo: String)

    /**
     * v526 · Firebase primero; si Firebase no está (ServidorFunciones.pasarAlRespaldo), la
     * misma petición a Netlify. Un tope vencido no se repite (postUna lanza «timeout»).
     */
    private fun post(cuerpo: String, topeMs: Int): Respuesta {
        val respaldo = ServidorFunciones.respaldoDe(ARMAR_PROMPT_URL) ?: return postUna(ARMAR_PROMPT_URL, cuerpo, topeMs)
        val r = try { postUna(ARMAR_PROMPT_URL, cuerpo, topeMs) } catch (e: RuntimeException) {
            if (e.message?.contains("(timeout)") == true) throw e
            ServidorFunciones.anotar(0, true, true)
            return postUna(respaldo, cuerpo, topeMs)
        }
        val js = JsonPuro.leerONulo(r.cuerpo)
        val pide = ServidorFunciones.pideRespaldo(js)
        val pasar = ServidorFunciones.pasarAlRespaldo(r.codigo, false, false, js != null, pide)
        ServidorFunciones.anotar(r.codigo, false, pasar, pide)
        return if (pasar) postUna(respaldo, cuerpo, topeMs) else r
    }

    /** POST con tope de `topeMs` en TOTAL (conectar + leer), como el AbortController de JS. */
    private fun postUna(url: String, cuerpo: String, topeMs: Int): Respuesta {
        val c = URL(url).openConnection() as HttpURLConnection
        val alarma = vigia.schedule({
            try { c.disconnect() } catch (e: Throwable) { Traza.anota("CentroEnvioNativo.reloj", e) }
        }, topeMs.toLong(), TimeUnit.MILLISECONDS)
        try {
            c.requestMethod = "POST"
            c.connectTimeout = topeMs
            c.readTimeout = topeMs
            c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(cuerpo.toByteArray(Charsets.UTF_8)) }
            val codigo = c.responseCode
            val flujo = if (codigo in 200..299) c.inputStream else c.errorStream
            val texto = flujo?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
            return Respuesta(codigo, texto)
        } catch (e: SocketTimeoutException) {
            throw RuntimeException("servidor: sin respuesta en ${topeMs / 1000} s (timeout)")
        } catch (e: java.io.IOException) {
            if (alarma.isDone) throw RuntimeException("servidor: sin respuesta en ${topeMs / 1000} s (timeout)")
            throw RuntimeException("servidor: falló la red (network: " + e.javaClass.simpleName + (e.message?.let { ": $it" } ?: "") + ")")
        } finally {
            alarma.cancel(false)
            try { c.disconnect() } catch (e: Throwable) { Traza.anota("CentroEnvioNativo.desconectar", e) }
        }
    }

    private fun mapa(x: Any?): Map<*, *>? = x as? Map<*, *>

    /** _finalUsableIA(f): trae todo lo que el generador lee. */
    private fun usable(f: Map<*, *>?): Boolean {
        if (f == null || f["ok"] != true) return false
        val texto = f["texto"] as? String
        val primero = f["textoPrimero"] as? String
        val rev = mapa(f["revision"])
        return texto != null && Escrituras.recortarJs(texto).isNotEmpty() &&
            primero != null && Escrituras.recortarJs(primero).isNotEmpty() &&
            rev != null && rev["resumen"] is String && rev["criticos"] is List<*>
    }

    /** El motivo de un error del servidor, para el aviso. */
    private fun motivoDe(r: Respuesta): String {
        val js = mapa(JsonPuro.leerONulo(r.cuerpo))
        val m = mapa(js?.get("error"))?.get("message") as? String
            ?: mapa(mapa(js?.get("gemini"))?.get("error"))?.get("message") as? String
        return "el servidor contestó " + r.codigo + (if (!m.isNullOrEmpty()) ": $m" else "")
    }

    /**
     * Un mensaje para `c`: lo que devolvía _smsGenerarUnoIA cuando contestaba
     * el servidor (`_srvFinal.texto`). Lanza con el motivo si no hay.
     */
    private fun pedirMensaje(c: Map<String, Any?>): String {
        val opciones = synchronized(st) {
            linkedMapOf<String, Any?>("etapa" to st.etapa, "tono" to st.tono, "extension" to st.extension)
        }
        opciones["nombreGestor"] = PrefsNativas.texto("nombreGestor")
        opciones["firmaTel"] = listOf(PrefsNativas.texto("telControlaMx"), PrefsNativas.texto("telGestor"))
            .filter { it.isNotEmpty() }.joinToString(" - ")
        val cuerpo = linkedMapOf<String, Any?>("tipo" to "sms", "cliente" to c, "opciones" to opciones, "final" to true)

        val r = post(JsonPuro.escribir(cuerpo), TOPE_MS)
        if (r.codigo !in 200..299) throw RuntimeException(motivoDe(r))
        val js = mapa(JsonPuro.leerONulo(r.cuerpo)) ?: throw RuntimeException("el servidor contestó algo que no es JSON")
        val gemini = mapa(js["gemini"])
        if (gemini != null && gemini["error"] == null) {
            val f = mapa(js["final"])
            if (usable(f) && f != null) {
                val texto = f["texto"] as String
                if (f["pendiente"] != "correccion") return texto
                // La segunda vuelta no cupo en los 10 s del servidor: se pide
                // aparte con su paquete. Si tampoco llega, el texto de la
                // primera ya viene revisado y marcado.
                val paquete = f["correccion"] ?: return texto
                return try {
                    val r2 = post(JsonPuro.escribir(linkedMapOf("final" to true, "correccion" to paquete)), TOPE_MS)
                    if (r2.codigo !in 200..299) {
                        Traza.anota("CentroEnvioNativo.correccion", motivoDe(r2))
                        texto
                    } else {
                        val g = mapa(mapa(JsonPuro.leerONulo(r2.cuerpo))?.get("final"))
                        if (usable(g) && g != null && g["pendiente"] != "correccion") g["texto"] as String else texto
                    }
                } catch (e: Throwable) {
                    Traza.anota("CentroEnvioNativo.correccion", e)
                    texto
                }
            }
            if (f != null && f["ok"] == false) {
                throw RuntimeException((f["motivo"] as? String)?.takeIf { it.isNotEmpty() } ?: "Respuesta vacía.")
            }
            throw RuntimeException("el servidor no devolvió el texto revisado")
        }
        val err = mapa(gemini?.get("error")) ?: mapa(js["error"])
        throw RuntimeException((err?.get("message") as? String)?.takeIf { it.isNotEmpty() } ?: "Error de la API.")
    }

    // ── WhatsApp ────────────────────────────────────────────────────

    /** AjustesSheetPlugin.abrirWhatsapp desde la pantalla de arriba. null = abrió. */
    private fun abrirWa(telefono: String, texto: String): String? {
        val listo = CountDownLatch(1)
        var error: String? = null
        ShellNav.enPrincipal {
            try {
                val act = ShellNav.activityVisible() ?: throw IllegalStateException("no hay pantalla activa")
                // v444 · Con Gala.ELEGIR_WHATSAPP pregunta si con WhatsApp o WhatsApp Business.
                error = GalaWhatsApp.abrirEn(act, telefono, texto)
            } catch (e: Throwable) {
                error = "No se pudo abrir WhatsApp: " + (e.message ?: e.javaClass.simpleName)
            }
            listo.countDown()
        }
        if (!listo.await(5, TimeUnit.SECONDS)) return "No se pudo abrir WhatsApp: la pantalla no contestó en 5 s"
        return error
    }
}
