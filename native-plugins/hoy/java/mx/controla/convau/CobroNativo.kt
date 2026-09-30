package mx.controla.convau

import com.getcapacitor.JSObject
import com.google.android.material.snackbar.Snackbar
import org.json.JSONArray
import org.json.JSONObject
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * CobroNativo — el botón «Cobrar» de Hoy, sin pasar por JS (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Hasta la v417 el botón mandaba 'cobrarCliente' a JS, JS calculaba el
 * cobro, se lo pasaba a Kotlin para escribirlo (si daba idéntico) y
 * esperaba la confirmación: tres viajes por el puente. Ahora, con la
 * compuerta abierta, Kotlin hace TODO cobroRapido(k):
 *
 *   1. Toma el cliente de la cartera nativa (FirebaseNativeBridge).
 *   2. CobroRapido.decidir: lo mismo que JS, rama por rama (ver ahí).
 *   3. Escribe con FirebaseNativeBridge.escribir (el SDK nativo aplica el
 *      cobro en su caché al instante y Hoy se repinta sola desde lo
 *      nativo; sin señal queda en la cola en disco).
 *   4. Avisa a JS lo que escribió ('cobroNativo'), para que su memoria lo
 *      tenga ya, como con las escrituras nativas de la v417; y cuando
 *      Firebase contesta, 'cobroNativoFin' (si la rechazó, JS lo deshace).
 *   5. Enseña los MISMOS textos que syncBadge: «Registrando…»,
 *      «¡$X cobrado a Nombre!», «Error al guardar», y «Ya liquidó todos
 *      sus pagos.» como _aviso. En la pantalla nativa syncBadge no se veía.
 *
 * LA COMPUERTA: el interruptor, la escritura nativa encendida
 * (Escrituras.ESCRIBIR_NATIVO), la compuerta de Hoy abierta (su espejo ya
 * confirmó en este arranque que la cartera nativa da lo mismo que la de
 * JS), el espejo de escrituras encendido y sin diferencias ni errores en
 * esta sesión, la cartera nativa leída y sesión nativa. Si algo falta, o
 * el cliente no está en la cartera nativa, sale 'cobrarCliente' a JS
 * como siempre.
 *
 * Interruptor: COBRO_NATIVO. En false, el botón vuelve a mandar
 * 'cobrarCliente' a JS en todos los casos: la v417.
 */
object CobroNativo {

    const val COBRO_NATIVO = true

    /** El espejo que cuenta las escrituras (EscrituraNativa y EspejosDesdeJs). */
    private const val ESPEJO_ESCRITURAS = "escrituras"

    /** Lo que dura un aviso que no es «Registrando…»: el setTimeout de syncBadge. */
    private const val DURA_MS = 3000

    // Para Ajustes → Permisos (dentro de «Hoy directo»).
    @Volatile private var nativos = 0
    @Volatile private var porJs = 0
    @Volatile private var ultimoMotivo = ""
    @Volatile private var avisos = 0
    @Volatile private var errores = 0
    @Volatile private var ultimoError = ""

    private var secuencia = 0L
    /** La barra que se ve ahora: syncBadge es UNA insignia que se reemplaza. */
    private var barra: Snackbar? = null

    /** ¿Puede Kotlin cobrar él solo? null = sí; si no, el motivo. */
    private fun motivoCerrada(): String? {
        // v419: sin WebView solo cobra Kotlin; lo único que lo detiene es no
        // poder escribir (ArranqueNativo).
        if (ArranqueNativo.sinJs()) return if (!Escrituras.ESCRIBIR_NATIVO) "escritura nativa apagada (Escrituras.ESCRIBIR_NATIVO)" else null
        if (!COBRO_NATIVO) return "interruptor apagado"
        if (!Escrituras.ESCRIBIR_NATIVO) return "escritura nativa apagada (Escrituras.ESCRIBIR_NATIVO)"
        if (!Escrituras.ACTIVO) return "espejo de escrituras apagado"
        val hoy = EspejoHoy.compuertaCerrada()
        if (hoy != null) return "Hoy: $hoy"
        // Se consulta al final: Espejos.de() crea su línea en Permisos, y
        // aquí ya se está cobrando (JS la crearía igual).
        val e = Espejos.de(ESPEJO_ESCRITURAS, Escrituras.TITULO)
        if (e.difieren > 0) return "el espejo de escrituras encontró una diferencia en esta sesión"
        if (e.errores > 0) return "el espejo de escrituras tuvo un error en esta sesión"
        return null
    }

    /**
     * El toque en «Cobrar» (hilo principal). `aJs` manda 'cobrarCliente'
     * a JS: se llama, una sola vez, cuando Kotlin no cobra. Nunca lanza.
     */
    fun cobrar(clienteId: String, aJs: () -> Unit) {
        var escrito = false
        try {
            val cerrada = motivoCerrada()
            if (cerrada != null) return pasarAJs(cerrada, aJs)
            val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return pasarAJs("sin cartera nativa", aJs)
            val antes = crudos.firstOrNull { it.first == clienteId }?.second
            when (val paso = CobroRapido.decidir(clienteId, antes, System.currentTimeMillis(), TimeZone.getDefault())) {
                is CobroRapido.Paso.NoEsta -> pasarAJs("el cliente no está en la cartera nativa", aJs)
                is CobroRapido.Paso.Aviso -> {
                    avisos++
                    // v421: «No se registró: no tiene cuota…» es largo; se deja leer.
                    mostrar(paso.texto, if (paso.texto == CobroRapido.SIN_CUOTA) Snackbar.LENGTH_LONG else Snackbar.LENGTH_SHORT)
                }
                is CobroRapido.Paso.Rechazada -> {
                    // JS: syncBadge('sync', 'Registrando…') y el update lanza en el acto.
                    errores++
                    ultimoError = paso.motivo
                    mostrar(CobroRapido.ERROR_AL_GUARDAR, DURA_MS)
                }
                is CobroRapido.Paso.Escribir -> {
                    val id = "cn" + (++secuencia) + "-" + System.currentTimeMillis()
                    val em = FirebaseNativeBridge.escribir("update", paso.ruta, paso.valor) { error -> terminar(id, paso, error) }
                    if (em.motivo != null) return pasarAJs(em.motivo, aJs)
                    escrito = true
                    nativos++
                    // En syncBadge «Registrando…» se queda hasta que Firebase
                    // contesta. Aquí dura lo de una barra larga: sin señal la
                    // confirmación puede tardar horas, y una barra fija taparía
                    // el menú de abajo todo ese tiempo.
                    mostrar(CobroRapido.REGISTRANDO, Snackbar.LENGTH_LONG)
                    val datos = JSObject()
                    datos.put("id", id)
                    datos.put("ruta", paso.ruta)
                    datos.put("valorJson", aJson(paso.valor).toString())
                    HoySheetPlugin.emitirEvento("cobroNativo", datos)
                    Traza.anota("hoy.cobro", "nativo " + paso.ruta)
                }
            }
        } catch (err: Throwable) {
            Traza.anota("hoy.cobro", err)
            // Ya escrito, NO se le pasa a JS: cobraría otra vez.
            if (!escrito) pasarAJs("error: " + err.javaClass.simpleName, aJs)
        }
    }

    /** El CompletionListener de Firebase (hilo principal). */
    private fun terminar(id: String, paso: CobroRapido.Paso.Escribir, error: String?) {
        try {
            if (error == null) {
                // v421: ya no hay «Error al guardar» con el cobro hecho (el nombre que no es texto se usa por su texto).
                mostrar(paso.siConfirma, DURA_MS)
            } else {
                errores++
                ultimoError = error
                mostrar(CobroRapido.ERROR_AL_GUARDAR, DURA_MS)
            }
            val datos = JSObject()
            datos.put("id", id)
            datos.put("ok", error == null)
            HoySheetPlugin.emitirEvento("cobroNativoFin", datos)
        } catch (err: Throwable) {
            Traza.anota("hoy.cobro.fin", err)
        }
    }

    private fun pasarAJs(motivo: String, aJs: () -> Unit) {
        porJs++
        ultimoMotivo = motivo
        aJs()
    }

    /**
     * La insignia de syncBadge, sobre la pantalla que se ve: una sola, que
     * la siguiente reemplaza. `dura`: Snackbar.LENGTH_SHORT/LONG o
     * milisegundos (mayor que 0).
     */
    private fun mostrar(texto: String, dura: Int) {
        try {
            val act = ShellNav.activityVisible() ?: return
            val raiz = act.findViewById<android.view.View>(android.R.id.content) ?: return
            try { barra?.dismiss() } catch (err: Throwable) { Traza.anota("hoy.cobro.aviso", err) }
            val b = Snackbar.make(raiz, texto, if (dura > 0) Snackbar.LENGTH_LONG else dura)
            if (dura > 0) b.duration = dura
            barra = b
            b.show()
        } catch (err: Throwable) {
            // Un aviso que no se puede pintar no tumba el cobro, que ya se hizo.
            Traza.anota("hoy.cobro.aviso", err)
        }
    }

    /** Mapas y listas de Kotlin a org.json. Nunca null: put(k, null) BORRA la clave. */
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

    /** Para Ajustes → Permisos, dentro de HoyDirecto.resumen(). */
    fun resumen(): JSObject {
        val o = JSObject()
        o.put("activo", COBRO_NATIVO)
        o.put("nativos", nativos)
        o.put("porJs", porJs)
        o.put("ultimoMotivo", ultimoMotivo)
        o.put("avisos", avisos)
        o.put("errores", errores)
        o.put("ultimoError", ultimoError)
        return o
    }
}
