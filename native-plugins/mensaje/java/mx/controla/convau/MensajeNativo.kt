package mx.controla.convau

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Base64
import androidx.exifinterface.media.ExifInterface
import com.getcapacitor.JSObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.TimeZone
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/**
 * ═══════════════════════════════════════════════════════════════════
 * MensajeNativo — la hoja Mensaje sin JS (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Hasta la v418 MensajeSheet solo pintaba lo que armaba JS (sección
 * «MENSAJE NATIVA» de index.html) y le devolvía cada toque. Desde la v419,
 * con DESDE_KOTLIN, la hoja es de Kotlin de punta a punta y funciona con el
 * WebView apagado:
 *
 *   QUÉ se pinta y QUÉ se valida      MensajeHoja   (nucleo/, espejo)
 *   QUÉ se manda al servidor y qué
 *   pasa al enviar                    MensajeCrudo  (nucleo/, espejo)
 *   el mensaje                        armar-prompt en el modo crudo con
 *                                     `final`: el servidor arma, genera,
 *                                     revisa y devuelve la memoria que
 *                                     escribiría el teléfono
 *   aquí                              el CÓMO: leer la cartera, las
 *                                     plantillas, la memoria y las prefs;
 *                                     las peticiones; WhatsApp; Firebase;
 *                                     la foto
 *
 * JS YA NO GENERA PARA ESTA HOJA. La hoja de Kotlin no le manda msgGenerar
 * ni ningún otro evento (solo msgCerrada, callado): no hay dos generadores.
 * Si JS pide abrir la hoja (openWaModal, «Mensajes Directos», «Asistente de
 * respuesta»), MensajeSheetPlugin se lo pasa a abrirDesdeJs y la abre Kotlin
 * con su propio esquema; si Kotlin no puede (el cliente no está en la
 * cartera nativa), la abre JS como en la v418.
 *
 * LA MEMORIA: lo que el servidor dice que escribiría el teléfono
 * (memoriaEscrita) y el turno al enviar se guardan en MemoriaIA, y JS se
 * entera con 'memoriaCambio' (www/ia-memoria.js). Las cifras que la ficha
 * guarda en el cliente (clienteEscrito) se escriben con FirebaseNativeBridge.
 *
 * DIFERENCIAS CON LA v418, A PROPÓSITO (el informe de la v419 las cuenta):
 *   · el turno del gestor se guarda y el número libre se limpia solo si
 *     WhatsApp de verdad se abrió (JS lo hacía aunque el horario o un
 *     teléfono corto lo detuvieran; desde la v421 JS tampoco, y la
 *     negociación del número libre vacía lo que contestó la persona en
 *     los dos lados);
 *   · el aviso de «se cortó» del número libre y de la negociación directa,
 *     y el resultado de «Guardar», se ven (en JS iban a un rincón del HTML
 *     viejo que la hoja tapaba);
 *   · si la segunda vuelta de la revisión no llega, no hay mensaje: JS lo
 *     revisaba él mismo, y Kotlin no lleva el motor;
 *   · las cifras del cliente se guardan cuando contesta el servidor (JS las
 *     guardaba al armar la petición).
 *
 * Interruptor: DESDE_KOTLIN. En false todo vuelve a la v418 byte por byte:
 * la hoja pinta lo de JS y le devuelve cada toque.
 */
object MensajeNativo {

    /** v419: en false la hoja Mensaje vuelve a ser la de JS (v418). */
    const val DESDE_KOTLIN = true

    /** v526: Firebase, con Netlify de respaldo (ServidorFunciones; el mismo de www/servidor-funciones.js). */
    private val SITIO = ServidorFunciones.SITIO

    /**
     * armar-prompt: la función se rinde sola a los 8,5 s y contesta un JSON
     * que se sabe leer; 15 s de tope por petición dejan margen a la señal
     * mala sin pasar de los 45 s del guardián de MensajeSheet con dos.
     */
    private const val TOPE_ARMAR_MS = 15_000
    /** v524 · Lo más que se espera a la conversación guardada antes de pedir el mensaje (con caché, al instante). */
    private const val TOPE_CONVERSACION_MS = 2_500L
    /** El prompt de la foto: los 12 s de _promptEscaneo. */
    private const val TOPE_PROMPT_MS = 12_000
    /** gemini-proxy con la foto: los 60 s de escanearOfertaPaxMensaje. */
    private const val TOPE_FOTO_MS = 60_000

    private val principal = Handler(Looper.getMainLooper())
    private val hilo = Executors.newSingleThreadExecutor { r ->
        Thread(r, "MensajeNativo").apply { isDaemon = true }
    }

    // ── El estado (solo se toca en el hilo principal) ─────────────────
    private var estado: MensajeHoja.Estado? = null
    /** De qué gestor es el estado: al cambiar de gestor, hoja nueva. */
    private var estadoDe: String? = null
    /** window._waHorarioVisto: el texto que ya se avisó fuera de horario. */
    private var horarioVisto: String? = null
    /** La generación en curso: una respuesta vieja no pinta encima de otra. */
    private val vuelta = AtomicInteger(0)
    private val vueltaFoto = AtomicInteger(0)

    // ── Para Ajustes → Permisos ──────────────────────────────────────
    @Volatile private var aperturas = 0
    @Volatile private var porJs = 0
    @Volatile private var ultimoMotivo = ""
    @Volatile private var generaciones = 0
    @Volatile private var generadas = 0
    @Volatile private var fallidas = 0
    @Volatile private var ultimoFallo = ""
    @Volatile private var envios = 0
    @Volatile private var fotos = 0
    @Volatile private var memoriaEscrita = 0
    @Volatile private var clienteEscrito = 0
    @Volatile private var ultimoFalloEscritura = ""

    fun ultimoMotivo(): String = ultimoMotivo

    // ══════════════════════════════════════════════════════════════════
    // DE DÓNDE SALE CADA DATO
    // ══════════════════════════════════════════════════════════════════
    private fun estadoActual(): MensajeHoja.Estado {
        val g = PrefsNativas.leer("gestorActivo") ?: ""
        val e = estado
        if (e != null && estadoDe == g) return e
        // Otro gestor (o el primero desde que arrancó la app): hoja nueva,
        // como la de JS después de recargar.
        val nuevo = MensajeHoja.Estado(PrefsNativas.leer("iaTono"))
        estado = nuevo
        estadoDe = g
        horarioVisto = null
        return nuevo
    }

    private fun cliente(clave: String?): Map<String, Any?>? {
        if (clave.isNullOrEmpty()) return null
        return FirebaseNativeBridge.clientesCrudosParaEspejo()?.firstOrNull { it.first == clave }?.second
    }

    private fun plantillas(): Any? = FirebaseNativeBridge.nodo("plantillasMensajes")?.valor

    /** localStorage nombreGestor / telControlaMx / telGestor, tal cual (null si no hay). */
    private fun gestor(): Map<String, String?> = linkedMapOf(
        "nombreGestor" to PrefsNativas.leer("nombreGestor"),
        "telControlaMx" to PrefsNativas.leer("telControlaMx"),
        "telGestor" to PrefsNativas.leer("telGestor")
    )

    /** GESTOR_ACTIVO.nombre de JS. */
    private fun nombreGestorActivo(): String? = LoginSheet.nombreDelGestor(PrefsNativas.leer("gestorActivo") ?: "")

    /** setTonoIA escribía localStorage 'iaTono': aquí PrefsNativas (que avisa a JS). */
    private fun guardarTono(e: MensajeHoja.Estado) {
        val t = e.tonoParaGuardar ?: return
        e.tonoParaGuardar = null
        PrefsNativas.escribir("iaTono", t)
    }

    // ══════════════════════════════════════════════════════════════════
    // ABRIR
    // ══════════════════════════════════════════════════════════════════
    /** ¿Se puede abrir la hoja de Kotlin para este cliente? (antes de cerrar la ficha) */
    fun puedeAbrirCliente(clave: String): Boolean = DESDE_KOTLIN && cliente(clave) != null

    /** El botón WhatsApp de la ficha (AccionesFicha). */
    fun abrirCliente(act: Activity, clave: String): Boolean = abrir(act, "cliente", "cobrar", clave)

    /**
     * v456 · «Recado» en una referencia de la ficha: la hoja de este cliente
     * con «Referencia» y su nombre y teléfono ya puestos. El recado no habla
     * del crédito (el servidor lo cuida, BLOQUE_REFERENCIA_V2).
     */
    fun abrirRecado(act: Activity, clave: String, nombre: String, telefono: String): Boolean =
        abrir(act, "cliente", "cobrar", clave) { e ->
            MensajeHoja.aplicar(e, mapOf("relacion" to "referencia", "refNombre" to nombre, "refTel" to telefono))
        }

    /**
     * «Mensajes Directos» (proposito 'cobrar') y «Asistente de respuesta»
     * ('responder'): un número que no está en la cartera. Para Ajustes.
     */
    fun abrirLibre(act: Activity, proposito: String): Boolean = abrir(act, "libre", proposito, null)

    /** mostrarMensaje de JS (_msgAbrirNativa), con la hoja de Kotlin. */
    fun abrirDesdeJs(act: Activity, destino: String, proposito: String, clave: String?): Boolean =
        abrir(act, destino.ifEmpty { null }, proposito.ifEmpty { null }, clave?.takeIf { it.isNotEmpty() })

    private fun noAbre(motivo: String): Boolean {
        porJs++
        ultimoMotivo = motivo
        Traza.anota("mensajeNativo.abrir", motivo)
        return false
    }

    private fun abrir(act: Activity, destino: String?, proposito: String?, clave: String?,
                      ajuste: ((MensajeHoja.Estado) -> Unit)? = null): Boolean {
        if (!DESDE_KOTLIN) return noAbre("interruptor apagado (DESDE_KOTLIN)")
        return try {
            val e = estadoActual()
            val destinoEf = destino ?: e.destino
            // Como openWaModal: el cliente se fija al abrir desde la ficha.
            val k = if (destinoEf == "cliente") (clave ?: e.clienteClave) else null
            if (destinoEf == "cliente") {
                if (k == null) return noAbre("sin cliente")
                if (cliente(k) == null) {
                    return noAbre(if (FirebaseNativeBridge.clientesCrudosParaEspejo() == null) "sin cartera nativa" else "el cliente no está en la cartera nativa")
                }
            }
            MensajeHoja.abrir(e, destino, proposito, k, cliente(k ?: e.clienteClave), System.currentTimeMillis(), TimeZone.getDefault())
            // v456 · «Detalles a saber» vuelve solo si se escribió en los últimos 7 días (Gala.SABES).
            if (Gala.SABES && destinoEf == "cliente" && MensajeHoja.campo(e, "ia-contexto").isBlank()) {
                FichaConsulta.sabeVigente(cliente(k)?.get("sabes"), System.currentTimeMillis())?.let {
                    MensajeHoja.escribirCampo(e, "ia-contexto", it)
                }
            }
            ajuste?.invoke(e)
            // v524 · La conversación guardada de este cliente (Gala.LECTOR_WHATSAPP): para la IA y «Negociar».
            if (Gala.LECTOR_WHATSAPP && destinoEf == "cliente" && k != null) {
                llenarNegociar(e)
                ConversacionesNube.cargar(k) { _, _ ->
                    try { if (llenarNegociar(estadoActual())) repintar() } catch (err: Throwable) { Traza.anota("mensajeNativo.conversacion", err) }
                }
            }
            guardarTono(e)
            val datos = bundle(e)
            if (MensajeSheet.yaEstaAbierta()) {
                MensajeSheet.actualizarSiEstaAbierta(datos)
            } else if (ShellNav.puedeLanzar("MensajeSheet")) {
                act.startActivity(Intent(act, MensajeSheet::class.java).putExtras(datos).apply {
                    // El mismo par que MensajeSheetPlugin: sin esto se apilan.
                    addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                })
            }
            aperturas++
            Traza.anota("mensajeNativo.abrir", (destino ?: "-") + ":" + (proposito ?: "-") + " cliente=" + (k ?: "-"))
            true
        } catch (err: Throwable) {
            Traza.anota("mensajeNativo.abrir", err)
            noAbre("error: " + err.javaClass.simpleName + ": " + (err.message ?: ""))
        }
    }

    /** Los ocho parámetros de siempre, en JSON, más la marca de que la hoja es de Kotlin. */
    private fun bundle(e: MensajeHoja.Estado): Bundle {
        val c = MensajeHoja.contrato(e, cliente(e.clienteClave), plantillas())
        return Bundle().apply {
            putString(MensajeSheet.EXTRA_DESTINOS, JsonJs.stringify(c["destinos"]))
            putString(MensajeSheet.EXTRA_PROPOSITOS, JsonJs.stringify(c["propositos"]))
            putString(MensajeSheet.EXTRA_SELECCION, JsonJs.stringify(c["seleccion"]))
            putString(MensajeSheet.EXTRA_CONTEXTO, JsonJs.stringify(c["contexto"]))
            putString(MensajeSheet.EXTRA_CAMPOS, JsonJs.stringify(c["campos"]))
            putString(MensajeSheet.EXTRA_TEXTO, c["texto"] as? String ?: "")
            putString(MensajeSheet.EXTRA_ACCIONES, JsonJs.stringify(c["acciones"]))
            putString(MensajeSheet.EXTRA_ESTADO, JsonJs.stringify(c["estado"]))
            putBoolean(MensajeSheet.EXTRA_DE_KOTLIN, true)
            // v450 · Para recordar la oferta de PAX de ESTE cliente (Gala.MENSAJE_RAPIDO).
            putString(MensajeSheet.EXTRA_CLIENTE, if (e.destino == "cliente") e.clienteClave ?: "" else "")
        }
    }

    /** window._msgActualizar: solo sobre una hoja que sea de Kotlin. */
    private fun repintar() {
        if (!MensajeSheet.esDeKotlin()) return
        try {
            MensajeSheet.actualizarSiEstaAbierta(bundle(estadoActual()))
        } catch (err: Throwable) {
            Traza.anota("mensajeNativo.repintar", err)
        }
    }

    // ══════════════════════════════════════════════════════════════════
    // LOS TOQUES DE LA HOJA (hilo principal)
    // ══════════════════════════════════════════════════════════════════
    /** El oyente msgOpciones: un chip que repinta (la situación, ¿quién es?). */
    fun alOpciones(valores: Map<String, Any?>) {
        val e = estadoActual()
        MensajeHoja.aplicar(e, valores)
        guardarTono(e)
        repintar()
    }

    /** El oyente msgCombo. */
    fun alCombo(destino: String, proposito: String, valores: Map<String, Any?>) {
        val e = estadoActual()
        MensajeHoja.cambiarCombo(e, destino, proposito, valores)
        if (Gala.LECTOR_WHATSAPP) llenarNegociar(e)
        guardarTono(e)
        repintar()
    }

    /**
     * v524 · «Negociar» de un cliente con la caja vacía: lo que contestó después de tu último
     * mensaje, de la conversación guardada (ConversacionGuardada.loQueContesto). true = la llenó.
     * Lo que ya escribió el gestor no se toca.
     */
    private fun llenarNegociar(e: MensajeHoja.Estado): Boolean {
        val k = e.clienteClave ?: return false
        if (e.destino != "cliente" || e.proposito != "negociar") return false
        if (MensajeHoja.campo(e, "ia-neg-input").isNotBlank()) return false
        val texto = ConversacionGuardada.loQueContesto(ConversacionesNube.guardada(k) ?: return false)
        if (texto.isBlank()) return false
        MensajeHoja.escribirCampo(e, "ia-neg-input", texto)
        return true
    }

    /** _msgGenerar: hasta la red aquí mismo; la red, en su hilo. */
    fun alGenerar(hoja: Activity, valores: Map<String, Any?>) {
        val e = estadoActual()
        val ctx = hoja.applicationContext
        val paso = MensajeHoja.generar(e, valores, cliente(e.clienteClave), plantillas(),
            PrefsNativas.leer("nombreGestor"), nombreGestorActivo())
        guardarTono(e)
        if (paso !is MensajeHoja.Paso.Generar) {
            repintar()
            return
        }
        val tipo = paso.tipo
        val n = vuelta.incrementAndGet()
        generaciones++
        val clave = e.clienteClave
        val cuerpo = try {
            cuerpoDelCrudo(ctx, e, tipo, valores)
        } catch (err: Throwable) {
            Traza.anota("mensajeNativo.crudo", err)
            terminarConFalla(n, tipo, "no se pudo armar la petición (" + err.javaClass.simpleName + ")")
            return
        }
        repintar()
        Traza.anota("mensajeNativo.generar", "$tipo · ${cuerpo.length} caracteres")
        hilo.execute {
            try {
                pedirMensaje(ctx, n, tipo, cuerpo, clave)
            } catch (err: Throwable) {
                Traza.anota("mensajeNativo.pedir", err)
                terminarConFalla(n, tipo, err.javaClass.simpleName + ": " + (err.message ?: ""))
            }
        }
    }

    /** El `crudo` que armaba cada generador del teléfono, del estado de la hoja. */
    private fun cuerpoDelCrudo(ctx: Context, e: MensajeHoja.Estado, tipo: String, valores: Map<String, Any?>): String {
        val conCliente = tipo == "cobranza" || tipo == "negociacion"
        val cli = if (conCliente) cliente(e.clienteClave) else null
        val clave = if (conCliente) e.clienteClave else null
        val h = MensajeCrudo.hoja(e, tipo)
        val memoria = LinkedHashMap<String, String?>()
        for (k in MensajeCrudo.clavesMemoria(tipo, h, cli, clave)) memoria[k] = MemoriaIA.leer(ctx, k)
        if (!MemoriaIA.migrado(ctx)) Traza.anota("mensajeNativo.memoria", "MemoriaIA sin migrar: JS todavía no copió localStorage")
        val c = MensajeCrudo.cuerpo(tipo, h, cli, clave, gestor(), System.currentTimeMillis(), TimeZone.getDefault().id,
            memoria, FirebaseNativeBridge.nodo("compromisos")?.valor, MensajeHoja.validarEnServidor(e, valores), WwwDelApk.build(ctx))
        return JsonJs.stringify(c)
    }

    /**
     * v524 · El cobro a un cliente lleva su conversación guardada (`crudo.conversacion`, los últimos
     * 20 mensajes: ConversacionGuardada.paraElServidor). En el hilo de la red: espera a Firebase
     * hasta TOPE_CONVERSACION_MS; sin ella, el cuerpo va como antes.
     */
    private fun conConversacion(tipo: String, cuerpo: String, clave: String?): String {
        if (!Gala.LECTOR_WHATSAPP || tipo != "cobranza" || clave.isNullOrBlank()) return cuerpo
        return try {
            val conv = ConversacionGuardada.paraElServidor(ConversacionesNube.esperar(clave, TOPE_CONVERSACION_MS) ?: return cuerpo)
                ?: return cuerpo
            @Suppress("UNCHECKED_CAST")
            val todo = (JsonJs.parse(cuerpo) as? Map<String, Any?>)?.toMutableMap() ?: return cuerpo
            @Suppress("UNCHECKED_CAST")
            val crudo = (todo["crudo"] as? Map<String, Any?>)?.toMutableMap() ?: return cuerpo
            crudo["conversacion"] = conv
            todo["crudo"] = crudo
            JsonJs.stringify(todo)
        } catch (err: Throwable) {
            Traza.anota("mensajeNativo.conConversacion", err)
            cuerpo
        }
    }

    /** El texto de fallo de cada generador del teléfono. */
    private fun textoFalla(tipo: String, motivo: String): String =
        (if (tipo == "negociacionDirecta" || tipo == "legal") "❌ No se pudo generar la respuesta: " else "❌ No se pudo generar el mensaje: ") + motivo

    /** El aviso de «se cortó» de cada generador del teléfono. */
    private fun textoCortado(tipo: String): String = when (tipo) {
        "cobranza", "negociacion" -> "⚠️ El mensaje se cortó por límite de tokens. Revísalo y complétalo antes de enviar, o genera de nuevo con una extensión más corta."
        "legal" -> "⚠️ La respuesta se cortó por límite de tokens. Revísala y complétala antes de usarla, o genera de nuevo."
        else -> "⚠️ El mensaje pudo cortarse. Revísalo o vuelve a generar."
    }

    private fun terminarConFalla(n: Int, tipo: String, motivo: String) {
        fallidas++
        ultimoFallo = "$tipo: $motivo"
        principal.post {
            if (vuelta.get() != n) return@post
            val e = estadoActual()
            e.generando = false
            e.texto = ""
            e.aviso = textoFalla(tipo, motivo)
            repintar()
        }
    }

    /** _finalUsableIA de ia-mensajes.js. */
    private fun finalUsable(f: Map<*, *>?): Boolean {
        if (f == null || f["ok"] != true) return false
        val t = f["texto"] as? String ?: return false
        val p = f["textoPrimero"] as? String ?: return false
        if (Escrituras.recortarJs(t).isEmpty() || Escrituras.recortarJs(p).isEmpty()) return false
        val r = f["revision"] as? Map<*, *> ?: return false
        return r["resumen"] is String && r["criticos"] is List<*>
    }

    /** El motivo que trae un JSON de error ({error:{message}}), o null. */
    private fun mensajeDeError(js: Map<*, *>?): String? {
        val e = js?.get("error") ?: return null
        val m = (e as? Map<*, *>)?.get("message")
        return if (m is String && m.isNotBlank()) m else null
    }

    private fun pedirMensaje(ctx: Context, n: Int, tipo: String, cuerpo0: String, clave: String?) {
        val cuerpo = conConversacion(tipo, cuerpo0, clave)
        val r = post("$SITIO/armar-prompt", cuerpo, TOPE_ARMAR_MS)
        if (r.errorRed != null) { terminarConFalla(n, tipo, r.errorRed); return }
        val js = r.json
        if (!r.ok || js == null) {
            terminarConFalla(n, tipo, mensajeDeError(js) ?: ("el servidor contestó HTTP " + r.codigo + (if (js == null) " sin JSON" else "")))
            return
        }
        // El recado que no debe salir: el servidor lo para antes de Gemini.
        val aviso = js["aviso"]
        if (aviso is String && aviso.isNotEmpty()) {
            principal.post {
                if (vuelta.get() != n) return@post
                val e = estadoActual()
                e.generando = false
                e.aviso = aviso
                repintar()
            }
            return
        }
        // Lo que escribiría el teléfono, aunque no haya texto (la purga, la
        // ficha del número): se guarda siempre, como allá.
        (js["memoriaEscrita"] as? Map<*, *>)?.let { guardarMemoria(ctx, it) }
        (js["clienteEscrito"] as? Map<*, *>)?.let { escribirCliente(clave, it) }
        if (js["memoriaError"] is String) Traza.anota("mensajeNativo.memoria", "el servidor no pudo leer la memoria: " + js["memoriaError"])

        var fin = js["final"] as? Map<*, *>
        var diag = js["diagnostico"] as? String ?: ""
        if (fin != null && fin["pendiente"] == "correccion") {
            // La segunda vuelta no cupo en los 10 s: se pide aparte (finalDelServidorIA).
            val corr = fin["correccion"]
            if (corr == null) { terminarConFalla(n, tipo, "el servidor dejó la revisión pendiente sin el paquete para terminarla"); return }
            val r2 = post("$SITIO/armar-prompt", JsonJs.stringify(linkedMapOf("final" to true, "correccion" to corr)), TOPE_ARMAR_MS)
            val js2 = r2.json
            val f2 = js2?.get("final") as? Map<*, *>
            if (r2.errorRed != null || !r2.ok || !finalUsable(f2) || f2?.get("pendiente") == "correccion") {
                val porque = r2.errorRed ?: mensajeDeError(js2) ?: (if (!r2.ok) "HTTP " + r2.codigo else "llegó sin texto final")
                terminarConFalla(n, tipo, "no se pudo terminar la revisión del mensaje en el servidor ($porque)")
                return
            }
            fin = f2
            (js2?.get("diagnostico") as? String)?.let { diag = it }
        }
        if (!finalUsable(fin)) {
            val motivo = (fin?.get("motivo") as? String)?.takeIf { it.isNotBlank() }
                ?: mensajeDeError(js["gemini"] as? Map<*, *>)
                ?: "el servidor no devolvió el mensaje"
            terminarConFalla(n, tipo, motivo)
            return
        }
        val texto = fin!!["texto"] as String
        val cortado = fin["cortado"] == true
        generadas++
        principal.post {
            if (vuelta.get() != n) return@post
            val e = estadoActual()
            e.generando = false
            e.texto = texto
            e.debug = diag
            e.aviso = if (cortado) textoCortado(tipo) else ""
            repintar()
        }
    }

    /** memoriaEscrita {clave: texto|null} → MemoriaIA, y JS se entera. */
    private fun guardarMemoria(ctx: Context, m: Map<*, *>) {
        val cambios = LinkedHashMap<String, String?>()
        for ((k, v) in m) if (k is String) cambios[k] = v as? String
        if (cambios.isEmpty()) return
        try {
            MemoriaIA.aplicar(ctx, cambios, null, null)
            memoriaEscrita += cambios.size
            principal.post { MemoriaIAPlugin.avisarCambios(cambios) }
        } catch (err: Throwable) {
            Traza.anota("mensajeNativo.memoria", err)
        }
    }

    /** clienteEscrito: las cifras que la ficha guarda en el cliente (update de clientes/{k}). */
    private fun escribirCliente(clave: String?, datos: Map<*, *>) {
        if (clave.isNullOrEmpty() || datos.isEmpty()) return
        val mapa = LinkedHashMap<String, Any?>()
        for ((k, v) in datos) if (k is String) mapa[k] = v
        principal.post {
            val em = FirebaseNativeBridge.escribir("update", "clientes/$clave", mapa) { error ->
                if (error != null) { ultimoFalloEscritura = "cifras: $error"; Traza.anota("mensajeNativo.cifras", error) }
            }
            if (em.motivo != null) { ultimoFalloEscritura = "cifras: " + em.motivo; Traza.anota("mensajeNativo.cifras", em.motivo ?: "") }
            else clienteEscrito++
        }
    }

    /** v456 · Escribe `sabes` del cliente con este texto al principio (si cambió). */
    private fun guardarSabe(clave: String, texto: String) {
        val lista = FichaConsulta.anotarSabe(cliente(clave)?.get("sabes"), texto, System.currentTimeMillis(), TimeZone.getDefault()) ?: return
        principal.post {
            val em = FirebaseNativeBridge.escribir("update", "clientes/$clave", mapOf("sabes" to lista)) { error ->
                if (error != null) { ultimoFalloEscritura = "sabes: $error"; Traza.anota("mensajeNativo.sabes", error) }
            }
            if (em.motivo != null) { ultimoFalloEscritura = "sabes: " + em.motivo; Traza.anota("mensajeNativo.sabes", em.motivo ?: "") }
        }
    }

    // ── ENVIAR ──────────────────────────────────────────────────────
    /** _MSG_SALIDA[combo].enviar y abrirWhatsAppTexto. `texto`: lo de la hoja, ya recortado. */
    fun alEnviar(hoja: Activity, texto0: String) {
        val e = estadoActual()
        e.texto = texto0
        val texto = Escrituras.recortarJs(texto0)
        val cli = cliente(e.clienteClave)
        val env = MensajeCrudo.envio(e, texto, cli)
        if (env.aviso.isNotEmpty()) { e.aviso = env.aviso; repintar(); return }
        if (env.tel == null) {
            // JS aquí no hacía nada, en silencio (sin cliente en la ficha).
            e.aviso = "No hay cliente seleccionado. Abre este mensaje desde la ficha del cliente."
            repintar()
            return
        }
        val puerta = MensajeCrudo.puertaWhatsApp(env.tel, texto, System.currentTimeMillis(), horarioVisto)
        val tel = puerta.telefono
        if (tel == null) {
            if (puerta.esHorario) horarioVisto = texto
            e.aviso = puerta.aviso
            repintar()
            return
        }
        // v444 · Con Gala.ELEGIR_WHATSAPP pregunta si con WhatsApp o WhatsApp Business.
        // v523 · A un cliente (no a una referencia: CLAUDE.md §11), el lector de WhatsApp espera su chat.
        val fallo = GalaWhatsApp.abrirEn(hoja, tel, texto,
            if (e.destino == "cliente" && e.relacion != "referencia") e.clienteClave else null)
        if (fallo != null) {
            Traza.anota("mensajeNativo.whatsapp", fallo)
            e.aviso = fallo
            repintar()
            return
        }
        envios++
        val ctx = hoja.applicationContext
        // v445 · Le escribió desde la hoja: la marca «Escrito» de hoy en Clientes.
        if (e.destino == "cliente" && e.relacion != "referencia") {
            e.clienteClave?.let { GalaEstado.anotarMarca(ctx, it, MarcasHoy.Tipo.ESCRITO) }
        }
        // v456 · Lo que escribió en «Detalles a saber» se guarda en el cliente, con su fecha (Gala.SABES).
        if (Gala.SABES && e.destino == "cliente" && e.relacion != "referencia") {
            e.clienteClave?.let { k -> guardarSabe(k, MensajeHoja.campo(e, "ia-contexto")) }
        }
        // v455 · Un recado a su referencia es un intento de contacto del cliente (no un escrito).
        if (e.destino == "cliente" && e.relacion == "referencia") {
            e.clienteClave?.let { GalaEstado.anotarIntento(ctx, it, Contacto.Tipo.RECADO, MensajeHoja.campo(e, "ia-ref-nombre")) }
        }
        env.claveTurno?.let { k ->
            val cambios = MensajeCrudo.turnoAlEnviar(k, "gestor", texto, MemoriaIA.leer(ctx, "iaHistorial:$k"), System.currentTimeMillis())
            if (cambios.isNotEmpty()) {
                try {
                    MemoriaIA.aplicar(ctx, cambios, null, null)
                    memoriaEscrita += cambios.size
                    MemoriaIAPlugin.avisarCambios(cambios)
                } catch (err: Throwable) {
                    Traza.anota("mensajeNativo.turno", err)
                }
            }
        }
        if (env.limpiarLibre) MensajeCrudo.limpiarFormularioLibre(e)
        // v421: la negociación del número libre deja vacío lo que contestó la
        // persona, para pegar su siguiente respuesta (enviarNegociacionDirecto).
        if (env.limpiarRespuestaNeg) MensajeCrudo.limpiarRespuestaNegociacion(e)
        // Como abrirWhatsAppTexto: Mensaje se cierra al salir a WhatsApp,
        // y al volver se ve la pantalla de abajo.
        try { hoja.finish() } catch (err: Throwable) { Traza.anota("mensajeNativo.cerrar", err) }
    }

    // ── GUARDAR COMO PLANTILLA ──────────────────────────────────────
    /** guardarMensajeIA / guardarMensajeNegociacionIA, con los mismos textos. */
    fun alGuardar(hoja: MensajeSheet, texto0: String) {
        val e = estadoActual()
        val texto = Escrituras.recortarJs(texto0)
        val valor = MensajeCrudo.plantillaAGuardar(e, texto, System.currentTimeMillis()) ?: return
        e.texto = texto0
        if (texto.isEmpty()) { hoja.franja("⚠️ No hay mensaje para guardar."); return }
        val em = FirebaseNativeBridge.escribir("push", "plantillasMensajes/personalizadas", valor) { error ->
            if (error != null) {
                ultimoFalloEscritura = "plantilla: $error"
                principal.post { hoja.franja("❌ Error al guardar. Intenta de nuevo.") }
            }
        }
        if (em.motivo != null) {
            ultimoFalloEscritura = "plantilla: " + em.motivo
            hoja.franja("❌ Error al guardar. Intenta de nuevo. (" + em.motivo + ")")
            return
        }
        // Con la base en disco la escritura ya está (y sube sola al volver la
        // señal): la plantilla aparece en «Qué mandar» en el acto.
        hoja.franja("✅ Plantilla guardada. Ya aparece abajo para reusarla.")
    }

    // ── LA FOTO DE LA OFERTA ────────────────────────────────────────
    private class Falla(msg: String) : RuntimeException(msg)

    /** El oyente msgFoto + escanearOfertaPaxMensaje. `archivo` se borra al terminar. */
    fun alFoto(hoja: Activity, archivo: File) {
        val e = estadoActual()
        MensajeHoja.alEmpezarFoto(e)
        repintar()
        fotos++
        val n = vueltaFoto.incrementAndGet()
        val ctx = hoja.applicationContext
        hilo.execute {
            var texto: String? = null
            var motivo: String? = null
            try {
                texto = leerOferta(ctx, archivo)
            } catch (f: Falla) {
                motivo = f.message
            } catch (err: Throwable) {
                Traza.anota("mensajeNativo.foto", err)
                motivo = err.javaClass.simpleName + ": " + (err.message ?: "")
            } finally {
                try { archivo.delete() } catch (err: Throwable) { Traza.anota("mensajeNativo.foto.borrar", err) }
            }
            val t = texto
            val m = motivo
            principal.post {
                if (vueltaFoto.get() != n) return@post
                val est = estadoActual()
                if (t != null) MensajeHoja.alLeerFoto(est, t) else MensajeHoja.alFallarFoto(est, m)
                guardarTono(est)
                repintar()
            }
        }
    }

    private fun leerOferta(ctx: Context, archivo: File): String {
        val b64 = reducir(archivo) ?: throw Falla("No se pudo leer la foto, intenta otra vez.")
        MensajeCrudo.problemaDeImagen(b64.length)?.let { throw Falla(it) }
        val prompt = promptDeLaFoto(ctx) ?: throw Falla("No se pudo armar la petición: falta el prompt de la foto dentro de la app.")
        val modelo = WwwDelApk.modelo(ctx) ?: throw Falla("No se pudo armar la petición: falta el modelo (MODELO_IA) dentro de la app.")
        val cuerpo = linkedMapOf<String, Any?>(
            "modelo" to modelo,
            "contents" to listOf(linkedMapOf("parts" to listOf(
                linkedMapOf("inline_data" to linkedMapOf("mime_type" to "image/jpeg", "data" to b64)),
                linkedMapOf("text" to prompt)
            ))),
            "generationConfig" to MensajeCrudo.configEscaneo(modelo, 300)
        )
        val r = post("$SITIO/gemini-proxy", JsonJs.stringify(cuerpo), TOPE_FOTO_MS)
        if (r.errorRed != null) throw Falla(r.errorRed)
        // gemini-proxy contesta sus errores con {error:{message}}: ese es el
        // motivo; sin él, el código HTTP. v421: en MensajeCrudo, con espejo
        // contra escanearOfertaPaxMensaje (que desde la v421 hace lo mismo).
        val l = MensajeCrudo.leerOfertaHttp(r.ok, r.codigo, r.json)
        return l.texto ?: throw Falla(l.motivo ?: "No se pudo leer la imagen.")
    }

    /** _promptEscaneo('paxPlan', PAX_PLAN_SCAN_PROMPT): el del servidor, o la copia del APK. */
    private fun promptDeLaFoto(ctx: Context): String? {
        try {
            val r = post("$SITIO/armar-prompt", JsonJs.stringify(linkedMapOf("tipo" to "escaneo", "cual" to "paxPlan", "cliente" to linkedMapOf<String, Any?>())), TOPE_PROMPT_MS)
            val p = r.json?.get("prompt")
            if (r.ok && p is String && p.length > 200) return p
        } catch (err: Throwable) {
            Traza.anota("mensajeNativo.promptFoto", err)
        }
        return WwwDelApk.promptOferta(ctx)
    }

    /**
     * La foto como la deja ia-imagen.js (ESCANEO_NORMAL): lado mayor 1400,
     * JPEG al 75 %, derecha según EXIF. En base64, sin el prefijo data:.
     */
    private fun reducir(archivo: File): String? {
        val medidas = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(archivo.absolutePath, medidas)
        val mayor = maxOf(medidas.outWidth, medidas.outHeight)
        if (mayor <= 0) return null
        var muestra = 1
        while (mayor / muestra > MensajeCrudo.ESCANEO_LADO * 2) muestra *= 2
        var bmp = BitmapFactory.decodeFile(archivo.absolutePath, BitmapFactory.Options().apply { inSampleSize = muestra }) ?: return null
        val lado = maxOf(bmp.width, bmp.height)
        if (lado > MensajeCrudo.ESCANEO_LADO) {
            val f = MensajeCrudo.ESCANEO_LADO.toFloat() / lado
            val w = maxOf(1, Math.round(bmp.width * f))
            val h = maxOf(1, Math.round(bmp.height * f))
            val escalado = Bitmap.createScaledBitmap(bmp, w, h, true)
            if (escalado !== bmp) { bmp.recycle(); bmp = escalado }
        }
        val giro = try {
            when (ExifInterface(archivo.absolutePath).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
        } catch (err: Throwable) { 0f }
        if (giro != 0f) {
            val girado = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, Matrix().apply { postRotate(giro) }, true)
            if (girado !== bmp) { bmp.recycle(); bmp = girado }
        }
        val salida = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.JPEG, MensajeCrudo.ESCANEO_CALIDAD, salida)
        bmp.recycle()
        return Base64.encodeToString(salida.toByteArray(), Base64.NO_WRAP)
    }

    // ══════════════════════════════════════════════════════════════════
    // LA RED
    // ══════════════════════════════════════════════════════════════════
    private class Respuesta(val codigo: Int, val json: Map<*, *>?, val errorRed: String?, val vencio: Boolean = false) {
        val ok: Boolean get() = errorRed == null && codigo in 200..299
    }

    /**
     * v526 · POST a una función: Firebase primero y, si Firebase no está
     * (ServidorFunciones.pasarAlRespaldo), la misma petición a Netlify.
     */
    private fun post(url: String, cuerpo: String, topeMs: Int): Respuesta {
        val r = postUna(url, cuerpo, topeMs)
        val respaldo = ServidorFunciones.respaldoDe(url) ?: return r
        val pide = ServidorFunciones.pideRespaldo(r.json)
        val pasar = ServidorFunciones.pasarAlRespaldo(r.codigo, r.errorRed != null, r.vencio, r.json != null, pide)
        ServidorFunciones.anotar(r.codigo, r.errorRed != null, pasar, pide)
        return if (pasar) postUna(respaldo, cuerpo, topeMs) else r
    }

    /** POST JSON. Nunca lanza: lo que falle viaja en errorRed. res.ok se mira siempre (Respuesta.ok). */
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
            val flujo = if (codigo in 200..299) c.inputStream else (c.errorStream ?: null)
            val texto = flujo?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
            Respuesta(codigo, JsonJs.parseONulo(texto) as? Map<*, *>, null)
        } catch (err: java.net.SocketTimeoutException) {
            Respuesta(0, null, "el servidor no contestó en " + (topeMs / 1000) + " s. Revisa la señal y vuelve a intentar.", vencio = true)
        } catch (err: java.io.IOException) {
            Respuesta(0, null, "sin conexión con el servidor (" + err.javaClass.simpleName + (err.message?.let { ": $it" } ?: "") + ")")
        } catch (err: Throwable) {
            Respuesta(0, null, err.javaClass.simpleName + ": " + (err.message ?: ""))
        } finally {
            try { c?.disconnect() } catch (err: Throwable) { Traza.anota("mensajeNativo.post", err) }
        }
    }

    /** Para Ajustes → Permisos (FirebaseNativeBridge.diagnostico). */
    fun resumen(): JSObject {
        val o = JSObject()
        o.put("activo", DESDE_KOTLIN)
        o.put("aperturas", aperturas)
        o.put("porJs", porJs)
        o.put("ultimoMotivo", ultimoMotivo)
        o.put("generaciones", generaciones)
        o.put("generadas", generadas)
        o.put("fallidas", fallidas)
        o.put("ultimoFallo", ultimoFallo)
        o.put("envios", envios)
        o.put("fotos", fotos)
        o.put("memoriaEscrita", memoriaEscrita)
        o.put("clienteEscrito", clienteEscrito)
        o.put("ultimoFalloEscritura", ultimoFalloEscritura)
        o.put("servidor", ServidorFunciones.ultimo)   // v526: Firebase o Netlify de respaldo
        return o
    }
}
