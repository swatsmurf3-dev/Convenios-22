package mx.controla.convau

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat

/**
 * ═══════════════════════════════════════════════════════════════════
 * DiagnosticoNativo — Ajustes → Permisos sin JS (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * El panel de Permisos era, más que permisos, EL diagnóstico de la app:
 * cámara y ubicación, el puente de Capacitor, Firebase nativo contra JS,
 * los avisos, el arranque del login y las dos trazas. Parte de eso solo
 * lo sabe JS (la comparación de huellas, el login HTML, su traza). Así
 * que el panel se arma con dos fuentes:
 *
 *   · Lo NATIVO lo calcula Kotlin siempre: cámara y ubicación
 *     (checkSelfPermission), Firebase nativo (su propio diagnóstico), los
 *     avisos del día y la traza de Kotlin.
 *   · Lo de JS se le PIDE a JS con el evento `ajPideDiagnosticoJs`, y JS
 *     contesta con AjustesSheetPlugin.entregarDiagnosticoJs los MISMOS
 *     textos de siempre (_ajFirebaseDetalle, _ajAvisosTexto…). Mientras no
 *     contesta, dice «leyendo…»; sin JS (ArranqueNativo.sinJs o nadie
 *     escuchando) dice que no aplica, con el motivo.
 *
 * Los permisos de cámara y ubicación se leen del sistema, no de lo que
 * pasó en esta sesión: JS decía «no pedido aún» hasta que se tocaba
 * «Solicitar permisos» aunque ya estuvieran concedidos. Los textos son
 * los mismos; lo que cambia es que ya no se equivocan.
 */
object DiagnosticoNativo {

    const val MARCA = "Convenios"

    /** Negados al pedirlos EN ESTA SESIÓN (lo que JS llamaba 'negado'). */
    @Volatile var camaraNegada = false
    @Volatile var ubicacionNegada = false

    private fun concedido(ctx: Context, p: String): Boolean =
        try { ContextCompat.checkSelfPermission(ctx, p) == PackageManager.PERMISSION_GRANTED } catch (_: Throwable) { false }

    /** El estado con los nombres de window.__PERMISOS_ESTADO. */
    fun estadoCamara(ctx: Context): String = when {
        concedido(ctx, Manifest.permission.CAMERA) -> "concedido"
        camaraNegada -> "negado"
        else -> "listo"
    }

    fun estadoUbicacion(ctx: Context): String = when {
        concedido(ctx, Manifest.permission.ACCESS_FINE_LOCATION) ||
            concedido(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) -> "concedido"
        ubicacionNegada -> "negado"
        else -> "listo"
    }

    val PERMISOS_CAMARA_Y_UBICACION = arrayOf(
        Manifest.permission.CAMERA,
        Manifest.permission.ACCESS_FINE_LOCATION,
        Manifest.permission.ACCESS_COARSE_LOCATION,
    )

    /** Tras pedirlos: lo que no quedó concedido cuenta como negado en esta sesión. */
    fun anotarRespuesta(ctx: Context) {
        camaraNegada = !concedido(ctx, Manifest.permission.CAMERA)
        ubicacionNegada = !(concedido(ctx, Manifest.permission.ACCESS_FINE_LOCATION) ||
            concedido(ctx, Manifest.permission.ACCESS_COARSE_LOCATION))
    }

    // ── Lo que dice JS ──────────────────────────────────────────────

    /**
     * Los textos que mandó JS (null = todavía no contesta). Claves:
     * puente, firebase, avisos, login, trazaJs, sinUbicacion, diag.
     */
    @Volatile var deJs: Map<String, Any?>? = null

    /** true mientras se espera la respuesta de JS a `ajPideDiagnosticoJs`. */
    @Volatile var esperandoJs = false

    /** Por qué no hay textos de JS (vacío si se esperan). */
    @Volatile var motivoSinJs = ""

    private fun js(clave: String): String? = (deJs?.get(clave) as? String)

    private fun faltaDeJs(que: String): String =
        if (esperandoJs) "$que: leyendo…" else "$que: no aplica sin JS ($motivoSinJs)."

    // ── Lo nativo ───────────────────────────────────────────────────

    private fun m(x: Any?): Map<*, *> = x as? Map<*, *> ?: emptyMap<Any?, Any?>()
    private fun n(x: Any?): Long = (x as? Number)?.toLong() ?: 0L
    private fun b(x: Any?): Boolean = x == true
    private fun t(x: Any?): String = x as? String ?: ""

    private fun hora(ms: Long): String {
        if (ms <= 0L) return "—"
        val c = java.util.Calendar.getInstance()
        c.timeInMillis = ms
        return String.format(java.util.Locale.ROOT, "%02d:%02d", c.get(java.util.Calendar.HOUR_OF_DAY), c.get(java.util.Calendar.MINUTE))
    }

    /** El diagnóstico de FirebaseNativeBridge como árbol (mapas y listas). */
    private fun diagnosticoFirebase(): Map<*, *>? = try {
        Espejos.aArbol(FirebaseNativeBridge.diagnostico()) as? Map<*, *>
    } catch (e: Throwable) {
        Traza.anota("DiagnosticoNativo.firebase", e)
        null
    }

    /**
     * Firebase nativo, lo que sabe Kotlin: el encabezado de
     * _ajFirebaseDetalle (sin la comparación contra JS), los demás nodos y
     * los espejos, con los mismos rótulos.
     */
    fun firebaseNativo(): String {
        val d = diagnosticoFirebase() ?: return "Firebase nativo: error al leer el diagnóstico — ver la traza."
        val conteo = n(d["conteoClientes"])
        val sb = StringBuilder()
        sb.append("Firebase nativo (").append(t(d["gestor"]).ifEmpty { "—" }).append(")")
        sb.append("\nConexión: ").append(if (b(d["conectado"])) "conectado" else "sin conexión")
        sb.append("\nSesión nativa: ").append(if (b(d["autenticado"])) "iniciada"
            else "no iniciada" + (t(d["errorAuth"]).let { if (it.isNotEmpty()) " — $it" else "" }))
        sb.append("\nCaché en disco: ").append(t(d["persistencia"]).ifEmpty { "—" })
        sb.append("\nClientes leídos: ").append(if (d["conteoClientes"] != null && conteo >= 0) conteo.toString() else "—")
        sb.append(lecturaClientes(m(d["lecturaClientes"])))
        val nodos = m(d["nodos"])
        val nombres = linkedMapOf("compromisos" to "compromisos", "plantillasMensajes" to "plantillas", "zonas" to "zonas", "fotosMini" to "miniaturas",
            ContactoCompartido.NODO to "intentos compartidos")
        val partes = nombres.keys.filter { nodos[it] != null }.map { k ->
            val x = m(nodos[k])
            when {
                // v465 · Sin la regla del nodo nuevo: qué falta y dónde está.
                k == ContactoCompartido.NODO && t(x["error"]).contains("ermission") ->
                    nombres[k] + " ⚠️ " + t(x["error"]) + " — falta la regla " + ContactoCompartido.NODO + " en Firebase (REGLAS-FIREBASE.txt)"
                t(x["error"]).isNotEmpty() -> nombres[k] + " ⚠️ " + t(x["error"])
                !b(x["leido"]) -> nombres[k] + " —"
                else -> nombres[k] + " " + (if (n(x["hijos"]) >= 0) n(x["hijos"]) else 0)
            }
        }
        if (partes.isNotEmpty()) sb.append("\nOtros nodos leídos: ").append(partes.joinToString(" · "))
        sb.append(espejos(m(d["espejos"])))
        sb.append("\n\nCompuertas y espejos contra JS (ficha, cartera, pendientes): ")
            .append(if (ArranqueNativo.sinJs()) "no aplican sin JS." else "los compara JS; su parte sale arriba cuando contesta.")
        return sb.toString()
    }

    /**
     * v536 · Dónde se arma la cartera con cada cambio de `clientes/` y cuánto tarda
     * (FirebaseNativeBridge, Gala.CARTERA_EN_FONDO): lo que tarda fuera de la pantalla y lo
     * que todavía pasa en ella (la entrega y los repintados de Hoy, Cartera y los avisos).
     */
    private fun lecturaClientes(l: Map<*, *>): String {
        if (l.isEmpty()) return "\nLectura de clientes: sin dato"
        // v537 · Debajo, lo demás de cada cambio (Gala.CAMBIOS_EN_FONDO): los avisos y Clientes.
        return lecturaArmado(l) + avisosConCadaLectura(m(l["avisos"])) + clientesConCadaCambio(m(l["clientes"]))
    }

    /** v536 · El armado de la cartera: fuera de la pantalla y la entrega en ella. */
    private fun lecturaArmado(l: Map<*, *>): String {
        if (!b(l["enFondo"])) return "\nLectura de clientes: en el hilo de la pantalla (como en la v535)"
        val armadas = n(l["armadas"])
        if (armadas <= 0L) return "\nLectura de clientes: fuera de la pantalla · todavía no llega ninguna"
        val saltadas = n(l["saltadas"])
        return "\nLectura de clientes: fuera de la pantalla " + n(l["msArmado"]) + " ms (máx. " + n(l["msArmadoMax"]) + ")" +
            " · en la pantalla " + n(l["msEntrega"]) + " ms (máx. " + n(l["msEntregaMax"]) + ")" +
            " · " + armadas + " lectura" + (if (armadas == 1L) "" else "s") +
            (if (saltadas > 0L) ", " + saltadas + " saltada" + (if (saltadas == 1L) "" else "s") + " por llegar otra más nueva" else "")
    }

    /** v537 · Los avisos de las 8:00 y las 20:00 con cada lectura: en su hilo o en el de la pantalla. */
    private fun avisosConCadaLectura(a: Map<*, *>): String {
        if (a.isEmpty()) return "\nAvisos con cada lectura: sin dato"
        val veces = n(a["lecturas"])
        val donde = if (b(a["enFondo"])) "en su hilo" else "en el hilo de la pantalla (como en la v536)"
        if (veces <= 0L) return "\nAvisos con cada lectura: $donde · todavía ninguna"
        val juntadas = n(a["saltadas"])
        return "\nAvisos con cada lectura: $donde, " + n(a["ms"]) + " ms (máx. " + n(a["msMax"]) + ")" +
            " · " + veces + " ve" + (if (veces == 1L) "z" else "ces") +
            (if (juntadas > 0L) ", " + juntadas + " juntada" + (if (juntadas == 1L) "" else "s") + " con la siguiente" else "")
    }

    /** v537 · Clientes con cada cambio: leer sus grupos (fuera de la pantalla) y aplicarlos (en ella). */
    private fun clientesConCadaCambio(c: Map<*, *>): String {
        if (c.isEmpty()) return "\nClientes con cada cambio: sin dato"
        val veces = n(c["aplicados"])
        if (veces <= 0L) return "\nClientes con cada cambio: todavía no se ha pintado en esta sesión"
        val enHilo = n(c["enHilo"])
        val leer = if (b(c["enFondo"]) && enHilo > 0L)
            "leer " + n(c["msLeer"]) + " ms fuera de la pantalla (máx. " + n(c["msLeerMax"]) + ") · "
        else if (b(c["enFondo"])) "leer fuera de la pantalla: todavía ningún cambio · "
        else "leer en la pantalla (como en la v536) · "
        return "\nClientes con cada cambio: " + leer + "en la pantalla " + n(c["ms"]) + " ms (máx. " + n(c["msMax"]) + ")" +
            " · " + veces + " ve" + (if (veces == 1L) "z" else "ces")
    }

    /** _ajFbEspejosTexto(). */
    private fun espejos(todos: Map<*, *>): String {
        if (todos.isEmpty()) return "\nEspejos de la migración: ninguno ha comparado todavía"
        val nombres = todos.keys.map { it.toString() }
        val listas = nombres.filter { val e = m(todos[it]); n(e["identicas"]) > 0 && n(e["difieren"]) == 0L && n(e["errores"]) == 0L }
        val sb = StringBuilder("\n\nEspejos de la migración: ${listas.size} de ${nombres.size} idénticos a JS")
        for (nombre in nombres) {
            val e = m(todos[nombre])
            val identicas = n(e["identicas"])
            val difieren = n(e["difieren"])
            val total = identicas + difieren
            sb.append("\n").append(t(e["titulo"]).ifEmpty { nombre }).append(": ")
            when {
                !b(e["activo"]) -> sb.append("apagado")
                total == 0L -> sb.append(if (n(e["sinDatos"]) > 0) "esperando la cartera nativa (" + n(e["sinDatos"]) + ")" else "todavía sin comparar")
                difieren == 0L -> sb.append("✓ idéntico en $identicas de $total (último ${hora(n(e["ultimaIdenticaMs"]))})")
                else -> sb.append("⚠️ difiere en $difieren de $total\n  última (${hora(n(e["ultimaDiferenciaMs"]))}): ${t(e["ultimaDiferencia"])}")
            }
            val pasajeras = n(e["pasajeras"])
            if (pasajeras > 0) sb.append("\n  ").append(pasajeras).append(" pasajera").append(if (pasajeras == 1L) "" else "s").append(" (se igualaron a los 3 s)")
            if (n(e["sinComparar"]) > 0) sb.append("\n  ").append(n(e["sinComparar"])).append(" sin comparar")
            val errores = n(e["errores"])
            if (errores > 0) sb.append("\n  ⚠️ ").append(errores).append(" error").append(if (errores == 1L) "" else "es").append(": ").append(t(e["ultimoError"]))
        }
        return sb.toString()
    }

    /** _ajAvisosTexto(), la parte de Kotlin (AvisosNativos.resumen). */
    fun avisosNativos(): String {
        val a = try { Espejos.aArbol(AvisosNativos.resumen()) as? Map<*, *> } catch (e: Throwable) { Traza.anota("DiagnosticoNativo.avisos", e); null }
            ?: return "Avisos del día: no se pudo leer su estado."
        val lista = a["avisos"] as? List<*> ?: emptyList<Any?>()
        if (b(a["aCargo"])) {
            val sb = StringBuilder("Avisos del día: los programa Kotlin (AlarmManager)")
            for (x0 in lista) {
                val x = m(x0)
                sb.append("\n").append(t(x["nombre"])).append(": ")
                when {
                    x["encendido"] == false -> sb.append("apagado en Ajustes → Avisos")
                    t(x["hora"]).isNotEmpty() -> sb.append("programado para ").append(t(x["hora"]))
                    else -> sb.append("sin programar").append(
                        if (t(x["ultimoMotivo"]).isNotEmpty() && t(x["ultimaAccion"]) != "programar") " — " + t(x["ultimoMotivo"])
                        else " — ya sonó o no le toca; se recalcula con la próxima lectura")
                }
            }
            return sb.toString()
        }
        val sb = StringBuilder("Avisos del día: " + (if (ArranqueNativo.sinJs()) "sin programar" else "los programa JS (LocalNotifications)") +
            " — " + t(a["motivo"]).ifEmpty { "Kotlin no los tomó" })
        val viejos = lista.map { m(it) }.filter { t(it["hora"]).isNotEmpty() }
        if (viejos.isNotEmpty()) sb.append("\n  Kotlin conserva de antes: ")
            .append(viejos.joinToString(" · ") { t(it["nombre"]) + " → " + t(it["hora"]) })
        return sb.toString()
    }

    /** La traza de Kotlin, con la de JS si llegó. */
    fun traza(): String {
        val kt = try { Traza.leer() } catch (e: Throwable) { "No se pudo leer: " + e.javaClass.simpleName }
        return "Traza nativa (Kotlin)\n" + kt + "\n\n" + (js("trazaJs") ?: faltaDeJs("Traza JS"))
    }

    /** Las secciones del panel, con lo de JS cuando lo hay. */
    fun secciones(ctx: Context): AjustesContrato.Diagnostico {
        val cam = estadoCamara(ctx)
        val ubi = estadoUbicacion(ctx)
        return AjustesContrato.Diagnostico(
            detallePermisos = AjustesContrato.permisosDetalle(cam, ubi),
            puente = js("puente") ?: faltaDeJs("Puente de JS (Capacitor)"),
            firebase = js("firebase") ?: firebaseNativo(),
            avisos = js("avisos") ?: avisosNativos(),
            // v419: primero si la app arrancó sin WebView y, si no, por qué.
            // v535: después, la versión instalada y la última revisión de la versión nueva (ActualizarApp).
            login = "Arranque de la app: " + ArranqueNativo.lineaDiagnostico() + "\n" +
                "Actualización de la app: " + ActualizarApp.lineaDiagnostico(ctx) + "\n\n" +
                (js("login") ?: faltaDeJs("Arranque del login")),
            traza = traza(),
        )
    }

    /** Clientes sin ubicación: _sinUbicacionTexto() con la cartera nativa. */
    private fun sinUbicacion(): String {
        js("sinUbicacion")?.let { return it }
        val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return "Clientes sin ubicación: todavía no se lee la cartera nativa"
        return try {
            val ahora = System.currentTimeMillis()
            val sin = CarteraContrato.enOrdenDeJs(crudos).filter { (_, c) ->
                CarteraContrato.estadoJs(c, ahora) != "liquidado" &&
                    !(HoyContrato.verdadero(CarteraContrato.numeroJs(c["domLat"])) && HoyContrato.verdadero(CarteraContrato.numeroJs(c["domLng"])))
            }
            if (sin.isEmpty()) return "Clientes sin ubicación: ninguno ✓"
            val nombres = sin.take(15).joinToString("\n") { (_, c) ->
                "  · " + Escrituras.textoJs(CarteraContrato.oJs(c["nombre"], "(sin nombre)")) + " — " +
                    Escrituras.textoJs(CarteraContrato.oJs(c["numCliente"], "sin número"))
            }
            "Clientes sin ubicación: " + sin.size + " (no salen en ninguna ruta)\n" + nombres +
                (if (sin.size > 15) "\n  · … y " + (sin.size - 15) + " más" else "")
        } catch (e: Throwable) {
            "Clientes sin ubicación: no se pudo calcular"
        }
    }

    /** El texto de «Compartir diagnóstico completo» (copiarDiagnosticoPermisos). */
    fun textoCompleto(ctx: Context): String {
        val s = secciones(ctx)
        val diag = deJs?.get("diag") as? Map<*, *>
        fun deDiag(clave: String, lista: Boolean): String {
            if (diag == null) return if (esperandoJs) "leyendo…" else "no aplica sin JS"
            val x = diag[clave]
            if (lista) return ((x as? List<*>)?.joinToString(", ") { it.toString() }).takeUnless { it.isNullOrEmpty() } ?: "ninguno"
            return x?.toString() ?: "—"
        }
        return "$MARCA — diagnóstico de permisos\n" +
            "Capacitor existe: " + deDiag("capacitorExiste", false) + "\n" +
            "Plataforma: " + (if (diag != null) deDiag("plataforma", false) else "android") + "\n" +
            "Es nativo: " + (if (diag != null) deDiag("esNativo", false) else "true") + "\n" +
            "Scripts vendor fallidos (404): " + deDiag("scriptsFallidos", true) + "\n" +
            "Plugins registrados: " + deDiag("pluginsRegistrados", true) + "\n" +
            "Estado cámara: " + estadoCamara(ctx) + "\n" +
            "Estado ubicación: " + estadoUbicacion(ctx) + "\n" +
            sinUbicacion() + "\n" +
            s.firebase + "\n\n" + s.avisos + "\n\n" + s.login + "\n\n" + s.traza
    }

    /** Compartir por el menú de Android (window.compartirTexto usaba el plugin Share). */
    fun compartir(act: Activity, texto: String): String? = try {
        val envio = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, texto)
            putExtra(Intent.EXTRA_SUBJECT, "Diagnóstico $MARCA")
        }
        act.startActivity(Intent.createChooser(envio, "Compartir"))
        null
    } catch (e: Throwable) {
        Traza.anota("DiagnosticoNativo.compartir", e)
        "No se pudo abrir el menú de compartir: " + (e.message ?: e.javaClass.simpleName)
    }
}
