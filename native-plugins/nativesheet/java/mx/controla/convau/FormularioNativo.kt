package mx.controla.convau

import android.app.Activity
import android.app.AlertDialog
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.view.LayoutInflater
import android.widget.LinearLayout
import android.widget.TextView
import androidx.fragment.app.Fragment
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.atomic.AtomicLong

/**
 * ═══════════════════════════════════════════════════════════════════
 * FormularioNativo — nuevo y editar cliente desde Kotlin, sin JS (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Hasta la v418 la hoja (NuevoClienteSheet / EditarClienteSheet) solo
 * pintaba: el GPS, las fotos y el guardado los hacía JS
 * (obtenerUbicacionActualDirecta, fotosSetDesdeNativo, guardarCliente 🔒,
 * guardarEdicion) por evaluateJavascript o por eventos. Ahora:
 *
 *   QUIÉN ABRE   abrirNuevo(act) — el FAB de Hoy, el de Cartera y su menú
 *                abrirEditar(act, clave) — «Editar» de la ficha y del menú
 *                de Cartera. Los dos abren NuevoClienteSheet en modo nativo
 *                (argumentos), que en modo editar se titula «Editar
 *                cliente» y no enseña el número ni el escaneo.
 *   QUÉ SE GUARDA  lo decide FormularioCliente (nucleo/, comprobado contra
 *                el JS real por herramientas/espejo-formularios.mjs):
 *                validación, duplicados, el registro, la regla de «Cambio
 *                de domicilio», las fotos y sus banderas.
 *   CÓMO         FirebaseNativeBridge.escribir, con la cola en disco del
 *                SDK nativo: sin señal se guarda en el teléfono y sube sola.
 *                Mismo orden que JS: (zona nueva), push del cliente, fotos,
 *                miniatura, banderas; al editar, fotos y luego el update.
 *   FOTOS        la reducción de fotos-cliente.js (640/900 px, JPEG 62,
 *                400 KB de tope; miniatura de 96 px a 55) con Bitmap.
 *   JS           se entera CALLADO con 'escrituraFicha' (el patrón de
 *                AccionesFicha): 'emitida' lo pone en su memoria,
 *                'rechazada' lo deshace, 'confirmada' marca la operación
 *                («Crear o editar un cliente»), y `fotoDe` le dice que
 *                olvide las fotos de ese cliente. Sin JS nadie oye y no
 *                falta nada.
 *
 * LA COMPUERTA: cartera nativa leída (duplicados y «ese número ya
 * existe»), sesión nativa y /zonas leído (la zona nueva al catálogo). Si
 * falta algo: con JS, el botón va a JS como en la v418; sin JS, se dice
 * por qué no abrió.
 *
 * Interruptor: ACTIVO. En false todo es la v418: la hoja se abre desde JS
 * y guarda por el WebView.
 */
object FormularioNativo {

    const val ACTIVO = true

    // ── La sesión de la hoja (viaja en sus argumentos: sobrevive a que Android la recree) ──

    /** clave == null: alta. `alAbrir`: lo que la hoja muestra al abrir (solo editar). */
    class Sesion(val clave: String?, val alAbrir: FormularioCliente.Campos?) {
        val esEdicion: Boolean get() = clave != null
    }

    private val CAMPOS = listOf("num", "nombre", "telefono", "tipo", "deuda", "inicial", "npagos", "cuota", "fecha", "diaPago", "zona", "notas", "domicilio", "domLat", "domLng")

    fun argumentos(s: Sesion): Bundle {
        val b = Bundle()
        b.putBoolean("formularioNativo", true)
        b.putString("clave", s.clave)
        val c = s.alAbrir
        if (c != null) {
            val v = listOf(c.num, c.nombre, c.telefono, c.tipo, c.deuda, c.inicial, c.npagos, c.cuota, c.fecha, c.diaPago, c.zona, c.notas, c.domicilio, c.domLat, c.domLng)
            for (i in CAMPOS.indices) b.putString("ab_" + CAMPOS[i], v[i])
        }
        return b
    }

    fun sesionDe(b: Bundle?): Sesion? {
        if (b == null || !b.getBoolean("formularioNativo", false)) return null
        val clave = b.getString("clave")
        val campos = if (b.containsKey("ab_nombre")) {
            fun t(k: String) = b.getString("ab_$k") ?: ""
            FormularioCliente.Campos(t("num"), t("nombre"), t("telefono"), t("tipo"), t("deuda"), t("inicial"), t("npagos"), t("cuota"),
                t("fecha"), t("diaPago"), t("zona"), t("notas"), t("domicilio"), t("domLat"), t("domLng"))
        } else null
        return Sesion(clave, campos)
    }

    // ── Diagnóstico (Traza) ──
    @Volatile private var ultimoMotivo = ""
    private val ids = AtomicLong(0)

    /** null = abierta. */
    fun compuerta(): String? = when {
        !ACTIVO -> "interruptor apagado (FormularioNativo.ACTIVO)"
        FirebaseNativeBridge.clientesCrudosParaEspejo() == null -> "sin cartera nativa"
        !FirebaseNativeBridge.haySesionNativa() -> "sin sesión nativa"
        FirebaseNativeBridge.nodo("zonas") == null -> "sin /zonas nativo"
        else -> null
    }

    private fun cliente(clave: String): Map<String, Any?>? =
        FirebaseNativeBridge.clientesCrudosParaEspejo()?.firstOrNull { it.first == clave }?.second

    /**
     * Kotlin no lo abre. Con JS: false, y quien llamó avisa a JS como
     * siempre. Sin JS: se dice por qué y true (ya no hay nadie más).
     */
    private fun noAbre(que: String, motivo: String): Boolean {
        ultimoMotivo = "$que: $motivo"
        Traza.anota("formulario.$que.aJs", motivo)
        if (!ArranqueNativo.sinJs()) return false
        Traza.avisa("formulario.$que", "No se pudo abrir el formulario: $motivo.")
        return true
    }

    // ═══ QUIÉN ABRE ═══════════════════════════════════════════════════

    /**
     * El formulario de Nuevo cliente. true = lo abrió Kotlin (o, sin JS,
     * dijo por qué no); false = que lo abra JS como en la v418. Hilo
     * principal. Nunca lanza.
     */
    fun abrirNuevo(act: Activity): Boolean {
        return try {
            compuerta()?.let { return noAbre("nuevo", it) }
            val destino = (ShellNav.activityVisible() ?: act) as? FragmentActivity ?: return noAbre("nuevo", "la pantalla no admite hojas")
            val hoja = NuevoClienteSheet()
            hoja.arguments = argumentos(Sesion(null, null))
            hoja.zonasJson = zonasJson(null)
            hoja.webView = NativeSheetPlugin.instancia?.webViewDelPuente()
            mostrar(destino, hoja, "nuevoClienteSheet", "Toca Nuevo otra vez.", 0)
            true
        } catch (err: Throwable) {
            Traza.anota("formulario.nuevo", err)
            noAbre("nuevo", "error: " + err.javaClass.simpleName)
        }
    }

    /** El formulario de Editar cliente, con lo que el cliente tiene hoy en la cartera nativa. */
    fun abrirEditar(act: Activity, clave: String): Boolean {
        return try {
            compuerta()?.let { return noAbre("editar", it) }
            val c = cliente(clave) ?: return noAbre("editar", "el cliente no está en la cartera nativa")
            val destino = (ShellNav.activityVisible() ?: act) as? FragmentActivity ?: return noAbre("editar", "la pantalla no admite hojas")
            val alAbrir = FormularioCliente.alAbrirEdicion(c)
            val hoja = NuevoClienteSheet()
            hoja.arguments = argumentos(Sesion(clave, alAbrir))
            hoja.zonasJson = zonasJson(alAbrir.zona)
            mostrar(destino, hoja, "editarClienteSheet", "Toca Editar otra vez.", 0)
            true
        } catch (err: Throwable) {
            Traza.anota("formulario.editar", err)
            noAbre("editar", "error: " + err.javaClass.simpleName)
        }
    }

    /**
     * Las sugerencias del campo Zona: el catálogo de /zonas en el orden de
     * JS (ZONAS). Al editar, más la zona que el cliente ya tiene si no
     * está en el catálogo: el Spinner de la v418 la perdía al guardar.
     */
    fun zonasJson(actual: String?): String {
        val lista = FormularioCliente.sugerenciasDeZona(FirebaseNativeBridge.nodo("zonas")?.valor).toMutableList()
        if (!actual.isNullOrBlank() && !lista.contains(actual)) lista.add(0, actual)
        return JSONArray(lista).toString()
    }

    /**
     * mostrarUnaSola con el mismo reintento que mostrarNuevoClienteIntento:
     * isStateSaved es pasajero (se limpia en el siguiente onResume).
     */
    private fun mostrar(act: FragmentActivity, hoja: NuevoClienteSheet, etiqueta: String, otraVez: String, intentos: Int) {
        if (act.isFinishing || act.isDestroyed) {
            Traza.avisa("formulario.mostrar", "La pantalla se cerró justo en ese momento. $otraVez")
            return
        }
        if (ShellPlugin.esElContenedorDelWebView(act) && ShellNav.huboCierreForzadoReciente()) {
            Traza.avisa("formulario.mostrar", "La pantalla se cerró justo en ese momento. $otraVez")
            return
        }
        if (act.supportFragmentManager.isStateSaved) {
            if (intentos >= 8) {
                Traza.avisa("formulario.mostrar", "No se pudo abrir el formulario: la app estaba guardando su estado en ese instante. Intenta de nuevo.")
                return
            }
            Handler(Looper.getMainLooper()).postDelayed({ mostrar(act, hoja, etiqueta, otraVez, intentos + 1) }, 60)
            return
        }
        if (!ShellNav.mostrarUnaSola(act.supportFragmentManager, etiqueta, hoja)) {
            Traza.avisa("formulario.mostrar", "El formulario no se pudo mostrar. Inténtalo otra vez.")
            return
        }
        ShellNav.avisarEnUso(act)
        Traza.anota("formulario.abierto", "$etiqueta act=${act.javaClass.simpleName}")
    }

    // ═══ GUARDAR ══════════════════════════════════════════════════════

    /**
     * Una foto de la hoja al guardar. `conocida` = se sabe qué hay
     * (alta, o edición con las fotos ya leídas, o tomada/quitada aquí);
     * `nueva` = la tomó el gestor en esta hoja (hay que reducirla).
     */
    class FotoHoja(val conocida: Boolean, val dataUrl: String?, val nueva: Boolean)

    /** Lo que ya se preparó en segundo plano: las fotos listas para el plan y la miniatura. */
    private class Preparado(val persona: FormularioCliente.Foto, val domicilio: FormularioCliente.Foto, val mini: String?)

    /**
     * «Guardar» de la hoja en modo nativo. `alListo`: se guardó (la hoja
     * se cierra). `alFallar(texto)`: se queda abierta con ese aviso.
     * `alCancelar`: el gestor no quiso registrar el posible duplicado.
     */
    fun guardar(hoja: Fragment, s: Sesion, campos: FormularioCliente.Campos, persona: FotoHoja, domicilio: FotoHoja,
                alListo: () -> Unit, alFallar: (String) -> Unit, alCancelar: () -> Unit) {
        val principal = Handler(Looper.getMainLooper())
        Thread {
            val prep: Any = try {
                preparar(persona, domicilio)
            } catch (err: Throwable) {
                Traza.anota("formulario.fotos", err)
                "No se pudo procesar la foto: " + (err.message ?: err.javaClass.simpleName)
            }
            principal.post {
                if (!hoja.isAdded) return@post
                when (prep) {
                    is String -> alFallar(prep)
                    is Preparado -> decidir(hoja, s, campos, prep, false, alListo, alFallar, alCancelar)
                }
            }
        }.start()
    }

    /**
     * fotosSetDesdeNativo para cada foto nueva (persona primero; la
     * primera que falla detiene todo, con su texto), y la miniatura de la
     * persona como _subirMini. Devuelve Preparado o el texto del error.
     */
    private fun preparar(persona: FotoHoja, domicilio: FotoHoja): Any {
        val fotos = ArrayList<FormularioCliente.Foto>()
        for ((tipo, f) in listOf("persona" to persona, "domicilio" to domicilio)) {
            if (!f.conocida) { fotos.add(FormularioCliente.Foto.Desconocida); continue }
            val d = f.dataUrl
            if (d.isNullOrEmpty()) { fotos.add(FormularioCliente.Foto.Conocida(null)); continue }
            if (!f.nueva) { fotos.add(FormularioCliente.Foto.Conocida(d)); continue }
            val reducida = reducir(d, FormularioCliente.maxLado(tipo), FormularioCliente.CALIDAD)
                ?: return "El archivo no es una imagen válida."
            val kb = FormularioCliente.pesoKB(reducida.substringAfter(',', "").length)
            if (kb > FormularioCliente.LIMITE_KB) return FormularioCliente.demasiadoPesada(tipo, kb)
            fotos.add(FormularioCliente.Foto.Conocida(reducida))
        }
        val p = (fotos[0] as? FormularioCliente.Foto.Conocida)?.dataUrl
        // Si la miniatura no sale, no se escribe nada de ella (el catch de _subirMini).
        val mini = if (p != null) reducir(p, FormularioCliente.MINI_LADO, FormularioCliente.MINI_CALIDAD) else null
        return Preparado(fotos[0], fotos[1], mini)
    }

    /**
     * `_reducir(dataUrl, maxLado, calidad)`: la foto a lo más de maxLado
     * por su lado mayor (Math.round), otra vez en JPEG. null si no se pudo
     * leer (lo que en JS era «El archivo no es una imagen válida.»).
     */
    fun reducir(dataUrl: String, maxLado: Int, calidad: Int): String? {
        val bytes = try { Base64.decode(dataUrl.substringAfter(',', dataUrl), Base64.DEFAULT) } catch (_: Throwable) { return null }
        val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
        val m = FormularioCliente.medidas(bmp.width, bmp.height, maxLado)
        val lienzo = if (m[0] == bmp.width && m[1] == bmp.height) bmp
                     else Bitmap.createScaledBitmap(bmp, Math.max(1, m[0]), Math.max(1, m[1]), true)
        val salida = ByteArrayOutputStream()
        lienzo.compress(Bitmap.CompressFormat.JPEG, calidad, salida)
        if (lienzo !== bmp) lienzo.recycle()
        bmp.recycle()
        return "data:image/jpeg;base64," + Base64.encodeToString(salida.toByteArray(), Base64.NO_WRAP)
    }

    private fun decidir(hoja: Fragment, s: Sesion, campos: FormularioCliente.Campos, prep: Preparado, forzar: Boolean,
                        alListo: () -> Unit, alFallar: (String) -> Unit, alCancelar: () -> Unit) {
        val cartera = FirebaseNativeBridge.clientesCrudosParaEspejo()
        if (cartera == null) { alFallar("No se pudo guardar: sin cartera nativa."); return }
        val ahora = System.currentTimeMillis()
        val plan = FormularioCliente.planFotos(prep.persona, prep.domicilio, ahora)
        val clave = s.clave
        val paso = if (clave == null) FormularioCliente.nuevo(campos, cartera, FirebaseNativeBridge.nodo("zonas")?.valor, forzar, ahora)
                   else FormularioCliente.edicion(campos, cartera.firstOrNull { it.first == clave }?.second, plan.banderas)
        when (paso) {
            is FormularioCliente.Paso.Aviso -> alFallar(paso.texto)
            is FormularioCliente.Paso.Rechazada -> {
                Traza.anota("formulario.rechazada", paso.motivo)
                alFallar(paso.texto + " (" + paso.motivo + ")")
            }
            is FormularioCliente.Paso.Duplicados -> {
                val act = hoja.activity
                if (act == null || !hoja.isAdded) { alCancelar(); return }
                mostrarDuplicados(act, paso.lista, {
                    if (hoja.isAdded) decidir(hoja, s, campos, prep, true, alListo, alFallar, alCancelar) else alCancelar()
                }, alCancelar)
            }
            is FormularioCliente.Paso.Escribir -> {
                val error = if (clave == null) escribirNuevo(paso, plan, prep.mini) else escribirEdicion(clave, paso, plan, prep.mini)
                if (error != null) alFallar(error) else alListo()
            }
        }
    }

    /**
     * El diálogo de «posible duplicado», el mismo de mostrarDuplicados
     * (dialogo_duplicados, «Registrar de todas formas» / «Cancelar»).
     */
    private fun mostrarDuplicados(act: Activity, dups: List<Map<String, String>>, alConfirmar: () -> Unit, alCancelar: () -> Unit) {
        val vista = LayoutInflater.from(act).inflate(R.layout.dialogo_duplicados, null)
        val n = dups.size
        vista.findViewById<TextView>(R.id.dupDescripcion).text = if (n > 1) "Ya existen $n clientes parecidos:" else "Ya existe $n cliente parecido:"
        val lista = vista.findViewById<LinearLayout>(R.id.dupLista)
        val densidad = act.resources.displayMetrics.density
        for (d in dups) lista.addView(filaDuplicado(act, d, densidad))
        var confirmado = false
        AlertDialog.Builder(act)
            .setView(vista)
            .setPositiveButton("Registrar de todas formas") { _, _ ->
                confirmado = true
                try { alConfirmar() } catch (err: Throwable) { Traza.anota("formulario.duplicados", err) }
            }
            .setNegativeButton("Cancelar", null)
            .setOnDismissListener { if (!confirmado) alCancelar() }
            .show()
    }

    private fun filaDuplicado(act: Activity, d: Map<String, String>, densidad: Float): LinearLayout {
        val cont = LinearLayout(act)
        cont.orientation = LinearLayout.VERTICAL
        cont.setBackgroundResource(R.drawable.ns_bg_info)
        val pad = (12 * densidad).toInt()
        cont.setPadding(pad, pad, pad, pad)
        val lp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        lp.bottomMargin = (8 * densidad).toInt()
        cont.layoutParams = lp
        val nombre = TextView(act)
        nombre.text = d["nombre"] ?: ""
        nombre.setTextColor(Color.parseColor("#F5F3EF"))
        nombre.setTypeface(null, Typeface.BOLD)
        nombre.textSize = 14f
        val sub = TextView(act)
        sub.text = "📞 ${(d["telefono"] ?: "").ifBlank { "—" }} · ${(d["zona"] ?: "").ifBlank { "Sin zona" }} · #${d["numCliente"] ?: ""}"
        sub.setTextColor(Color.parseColor("#8A93A0"))
        sub.textSize = 12f
        val lpSub = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        lpSub.topMargin = (2 * densidad).toInt()
        sub.layoutParams = lpSub
        cont.addView(nombre)
        cont.addView(sub)
        return cont
    }

    // ── Las escrituras ─────────────────────────────────────────────

    /**
     * guardarCliente: (zona nueva al catálogo), push del cliente y luego
     * lo de fotosGuardarPara y las banderas. null = emitido (la hoja se
     * cierra); si no, el texto del error y NO se escribió nada.
     */
    private fun escribirNuevo(paso: FormularioCliente.Paso.Escribir, plan: FormularioCliente.PlanFotos, mini: String?): String? {
        val zona = paso.zonaNueva
        if (zona != null) {
            // `try{ push(ZREF, zonaNueva) }catch{}`: pase lo que pase, sigue.
            val em = FirebaseNativeBridge.escribir("push", "zonas", zona) { e -> if (e != null) Traza.anota("formulario.zonaNueva", e) }
            val m = em.motivo
            if (m != null) Traza.anota("formulario.zonaNueva", m)
        }
        val id = "f" + ids.incrementAndGet()
        val em = FirebaseNativeBridge.escribir("push", "clientes", paso.valor) { error ->
            if (error != null) {
                avisarJs(id, "rechazada", null, null, null, null)
                avisar(FormularioCliente.BADGE_ERROR_NUEVO + " (" + error + ")", false)
            } else {
                avisarJs(id, "confirmada", null, null, null, null)
                avisar(paso.badge, true)
            }
        }
        val clave = em.clave
        val motivo = em.motivo
        if (motivo != null || clave == null) {
            val dato = motivo ?: "sin clave"
            Traza.anota("formulario.nuevo.push", dato)
            return FormularioCliente.ERROR_CONEXION + " (" + dato + ")"
        }
        avisarJs(id, "emitida", "update", "clientes", mapOf(clave to paso.valor), clave)
        escribirFotos(clave, plan, mini)
        if (plan.banderas.isNotEmpty()) {
            val idB = "f" + ids.incrementAndGet()
            val emB = FirebaseNativeBridge.escribir("update", "clientes/$clave", plan.banderas) { error ->
                avisarJs(idB, if (error != null) "rechazada" else "confirmada", null, null, null, null)
                if (error != null) Traza.anota("formulario.banderas", error)
            }
            val mB = emB.motivo
            if (mB == null) avisarJs(idB, "emitida", "update", "clientes/$clave", plan.banderas, null)
            else Traza.anota("formulario.banderas", mB)
        }
        avisar(FormularioCliente.GUARDANDO, null)
        Traza.anota("formulario.nuevo", "emitido $clave")
        return null
    }

    /** guardarEdicion: fotosGuardarPara y luego el update de clientes/{k} (con las banderas). */
    private fun escribirEdicion(clave: String, paso: FormularioCliente.Paso.Escribir, plan: FormularioCliente.PlanFotos, mini: String?): String? {
        escribirFotos(clave, plan, mini)
        val id = "f" + ids.incrementAndGet()
        val em = FirebaseNativeBridge.escribir("update", "clientes/$clave", paso.valor) { error ->
            if (error != null) {
                avisarJs(id, "rechazada", null, null, null, null)
                avisar(FormularioCliente.BADGE_ERROR_EDICION + " (" + error + ")", false)
            } else {
                avisarJs(id, "confirmada", null, null, null, null)
                avisar(paso.badge, true)
            }
        }
        val motivo = em.motivo
        if (motivo != null) {
            Traza.anota("formulario.editar.update", motivo)
            return FormularioCliente.ERROR_EDICION + " (" + motivo + ")"
        }
        avisarJs(id, "emitida", "update", "clientes/$clave", paso.valor, clave)
        avisar(FormularioCliente.GUARDANDO, null)
        Traza.anota("formulario.editar", "emitido $clave")
        return null
    }

    /** fotosGuardarPara: el nodo de fotos y la miniatura (sus errores no tumban el guardado). */
    private fun escribirFotos(clave: String, plan: FormularioCliente.PlanFotos, mini: String?) {
        val nodo = plan.nodo ?: return
        FichaCompleta.olvidarFoto(clave)
        val em = FirebaseNativeBridge.escribir("update", "fotosClientes/$clave", nodo) { e ->
            if (e != null) avisar("El cliente se guardó, pero las fotos no subieron. Reintenta desde Editar.", false)
        }
        val m = em.motivo
        if (m != null) Traza.anota("formulario.fotos", m)
        if (!plan.tocarMini) return
        val emMini = when {
            plan.mini == null -> FirebaseNativeBridge.escribir("remove", "fotosMini/$clave", null) { e -> if (e != null) Traza.anota("formulario.mini", e) }
            mini != null -> FirebaseNativeBridge.escribir("update", "fotosMini", mapOf(clave to mini)) { e -> if (e != null) Traza.anota("formulario.mini", e) }
            else -> null
        }
        val mMini = emMini?.motivo
        if (mMini != null) Traza.anota("formulario.mini", mMini)
    }

    /**
     * 'escrituraFicha' a JS, callado: {fase, id, tipo, ruta, valorJson,
     * fotoDe, marca}. JS lo aplica con _escAplicarLocal (como las de
     * AccionesFicha) y olvida las fotos de `fotoDe`.
     */
    private fun avisarJs(id: String, fase: String, tipo: String?, ruta: String?, valor: Any?, fotoDe: String?) {
        try {
            val d = JSObject()
            d.put("fase", fase)
            d.put("id", id)
            if (tipo != null) d.put("tipo", tipo)
            if (ruta != null) d.put("ruta", ruta)
            if (fase == "emitida") d.put("valorJson", aJson(valor).toString())
            if (fotoDe != null) d.put("fotoDe", fotoDe)
            if (fase == "confirmada") d.put("marca", "editar")
            NativeSheetPlugin.instancia?.emitirEscrituraFicha(d)
        } catch (err: Throwable) {
            Traza.anota("formulario.avisarJs", err)
        }
    }

    /**
     * syncBadge como franja sobre la pantalla que se ve (en el teléfono la
     * insignia del HTML quedaba debajo). `exito`: vibra como
     * vibrarExito/vibrarError; null no vibra.
     */
    private fun avisar(texto: String, exito: Boolean?) {
        val act = ShellNav.activityVisible() ?: return
        try {
            act.runOnUiThread {
                try {
                    val raiz = act.findViewById<android.view.View>(android.R.id.content) ?: return@runOnUiThread
                    com.google.android.material.snackbar.Snackbar.make(raiz, texto, com.google.android.material.snackbar.Snackbar.LENGTH_LONG).show()
                } catch (err: Throwable) {
                    Traza.anota("formulario.avisar", err)
                }
            }
        } catch (err: Throwable) {
            Traza.anota("formulario.avisar", err)
        }
        if (exito != null) vibrar(act, exito)
    }

    /** Los patrones de HapticsNotificationType (SUCCESS / ERROR), como AccionesFicha. */
    private fun vibrar(act: Activity, exito: Boolean) {
        try {
            val v = act.applicationContext.getSystemService(android.content.Context.VIBRATOR_SERVICE) as? android.os.Vibrator ?: return
            val tiempos = if (exito) longArrayOf(0, 35, 65, 21) else longArrayOf(0, 27, 45, 50)
            val fuerzas = if (exito) intArrayOf(0, 250, 0, 180) else intArrayOf(0, 120, 0, 250)
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                v.vibrate(android.os.VibrationEffect.createWaveform(tiempos, fuerzas, -1))
            } else {
                @Suppress("DEPRECATION")
                v.vibrate(tiempos, -1)
            }
        } catch (err: Throwable) {
            Traza.anota("formulario.vibrar", err)
        }
    }

    private fun aJson(v: Any?): Any = when (v) {
        null -> JSONObject.NULL
        is Map<*, *> -> {
            val o = JSONObject()
            for ((k, x) in v) o.put(k.toString(), aJson(x))
            o
        }
        is List<*> -> {
            val a = JSONArray()
            for (x in v) a.put(aJson(x))
            a
        }
        else -> v
    }
}
