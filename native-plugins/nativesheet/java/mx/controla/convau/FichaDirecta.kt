package mx.controla.convau

import android.app.Activity
import android.os.SystemClock
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import com.getcapacitor.PluginCall
import org.json.JSONArray
import org.json.JSONObject
import java.lang.ref.WeakReference

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaDirecta — la ficha del cliente se abre desde Kotlin (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Mismo método que HoyDirecto. Antes, al tocar un cliente en Hoy o en
 * Cartera, Kotlin avisaba a JS (verFichaCliente), JS armaba datosFicha
 * —esperando las fotos hasta 2,5 s— y le pedía a Kotlin que abriera la
 * hoja. La ficha no existía hasta que terminaba ese viaje.
 *
 * AHORA, con la compuerta abierta, Kotlin abre la ficha EN EL MISMO
 * TOQUE con FichaContrato y la cartera cruda, sin fotos ni pendientes
 * (esos no salen del registro del cliente). El aviso a JS sale IGUAL,
 * con el turno de esta ficha; JS hace su openModal de siempre y su
 * mostrarCliente ya no abre otra: COMPLETA ésta en sitio (fotos,
 * pendientes y sus datos). Ver FichaTurnos.kt para las reglas y
 * ClienteSheet.completar para el repintado.
 *
 * DESDE LA v418 fotos y pendientes los pone Kotlin (FichaCompleta.kt)
 * en cuanto sus dos espejos confirmaron en este arranque; entonces el
 * mostrarCliente de JS ya no repinta: solo se compara.
 *
 * ═══ LA COMPUERTA ═══
 * Abierta solo si en ESTE arranque el espejo de la ficha ya confirmó al
 * menos una comparación idéntica, sin ninguna diferencia confirmada ni
 * errores (FichaTurnos.compuerta). La primera ficha de cada arranque va
 * siempre por JS: es la que alimenta al espejo. Y el espejo sigue
 * comparando en CADA ficha que completa JS, así que una diferencia la
 * cierra para las siguientes.
 *
 * Si algo falla —sin cartera nativa, el cliente no está, la pantalla
 * guardó su estado—, no se abre nada desde aquí y el aviso a JS sale
 * sin turno: el camino de la v416, entero.
 *
 * Todo corre en el hilo principal: el toque llega ahí, y
 * mostrarClienteEnPrincipal también. Los contadores son @Volatile solo
 * para leerlos desde el diagnóstico.
 *
 * Interruptor: FICHA_DIRECTA. En false, todo como en la v416.
 */
object FichaDirecta {

    private const val FICHA_DIRECTA = true

    private val turnos = FichaTurnos()
    private var hoja: WeakReference<ClienteSheet>? = null

    @Volatile private var directas = 0
    @Volatile private var porJs = 0
    @Volatile private var completadas = 0
    @Volatile private var ignoradas = 0
    @Volatile private var ultimoMotivo = ""
    @Volatile private var msArmado = -1L

    /** null = abierta. El motivo, si no, para el diagnóstico. */
    fun compuertaCerrada(): String? {
        // v419: sin WebView la ficha solo la puede abrir Kotlin (ArranqueNativo).
        if (ArranqueNativo.sinJs()) return null
        val c = Espejos.de("ficha", "Ficha del cliente")
        return FichaTurnos.compuerta(FICHA_DIRECTA, EspejoFicha.ACTIVO && c.activo, c.identicas, c.difieren, c.errores)
    }

    /**
     * Hoy y Cartera, al tocar un cliente (por ShellNav.fichaDirecta),
     * ANTES de avisar a JS. Devuelve el turno de la ficha que se abrió
     * desde aquí, que viaja en el aviso; null = se deja todo a JS.
     * Nunca lanza.
     */
    fun alTocar(act: Activity, clave: String): Long? {
        try {
            compuertaCerrada()?.let { return dejarAJs(it) }
            val fa = act as? FragmentActivity ?: return dejarAJs("la pantalla no admite hojas")
            if (fa.isFinishing || fa.isDestroyed) return dejarAJs("la pantalla se está cerrando")
            val viva = hoja?.get()?.viva() == true
            // El mismo cliente otra vez, recién abierto: no se abre otra
            // encima; el aviso lleva el mismo turno y JS la completa.
            if (turnos.esDobleToque(clave, viva, SystemClock.elapsedRealtime())) return turnos.turno
            val plugin = NativeSheetPlugin.instancia ?: return dejarAJs("el plugin de la ficha no ha cargado")
            val cartera = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return dejarAJs("sin cartera nativa")
            val crudo = cartera.firstOrNull { it.first == clave } ?: return dejarAJs("el cliente no está en la cartera nativa")

            val t0 = System.nanoTime()
            val json = comoLlegaDeJs(FichaContrato.armar(crudo, System.currentTimeMillis()))
            // v418: los pendientes los pone Kotlin si su espejo ya confirmó
            // en este arranque (FichaCompleta); si no, llegan con JS.
            val pendientes = FichaCompleta.pendientesAlAbrir(clave)
            if (pendientes != null) json.put("pendientesJson", FichaCompleta.pendientesJson(pendientes))
            val datos = NativeSheetPlugin.datosDeLaHoja(json)
            msArmado = (System.nanoTime() - t0) / 1_000_000L

            val nueva = plugin.abrirDesdeKotlin(fa, datos) ?: return dejarAJs("la hoja no se pudo mostrar")
            hoja = WeakReference(nueva)
            directas++
            val t = turnos.abierta(clave, SystemClock.elapsedRealtime())
            Traza.anota("ficha.directa", "$clave · turno $t · armada en $msArmado ms")
            // v418: y sus fotos (y, con la compuerta abierta, las pinta).
            FichaCompleta.abierta(t, clave, nueva, datos, crudo.second, pendientes)
            return t
        } catch (err: Throwable) {
            // El aviso a JS sale igual, sin turno: su camino la abre.
            Traza.anota("ficha.directa", err)
            return dejarAJs("error: " + err.javaClass.simpleName)
        }
    }

    /**
     * El mostrarCliente de JS (hilo principal). Si contesta a una ficha
     * que abrió Kotlin, la completa en sitio o no hace nada, y devuelve
     * qué pasó para contestarle a JS. null = el camino de siempre.
     */
    fun alLlegarDeJs(call: PluginCall): String? {
        val turnoJs = (call.data.opt("fichaDirecta") as? Number)?.toLong() ?: 0L
        if (turnoJs <= 0L) return null
        try {
            val clave = call.getString("clienteId") ?: ""
            val h = hoja?.get()
            val viva = h != null && h.viva() && h.clave() == clave
            return when (turnos.alLlegarDeJs(turnoJs, clave, viva)) {
                FichaTurnos.AlLlegar.COMPLETAR -> {
                    // v418: si fotos y pendientes los puso Kotlin, lo de JS
                    // solo se compara (FichaCompleta); si difiere, o si aún
                    // no los pone Kotlin, JS la completa como en la v417.
                    if (h != null && FichaCompleta.alLlegarDeJs(turnoJs, h, call)) {
                        h.activity?.let { ShellNav.avisarEnUso(it) }
                        return "comparada sin repintar"
                    }
                    val lista = h != null && h.completar(
                        NativeSheetPlugin.datosDeLaHoja(call.data),
                        call.getString("fotoPersona") ?: "",
                        call.getString("fotoDomicilio") ?: ""
                    )
                    if (lista) {
                        completadas++
                        h?.activity?.let { ShellNav.avisarEnUso(it) }
                        "completada en sitio"
                    } else {
                        // No se pudo repintar: la de JS la reemplaza, como siempre.
                        Traza.anota("ficha.directa.completar", "no se pudo; la abre JS")
                        null
                    }
                }
                FichaTurnos.AlLlegar.IGNORAR_VIEJO -> {
                    ignoradas++
                    Traza.anota("ficha.directa.jsViejo", "$clave · turno $turnoJs de ${turnos.turno}")
                    "sin abrir: el gestor ya tocó a otro cliente"
                }
                FichaTurnos.AlLlegar.IGNORAR_CERRADA -> {
                    ignoradas++
                    Traza.anota("ficha.directa.yaCerrada", "$clave · turno $turnoJs")
                    "sin abrir: el gestor ya la había cerrado"
                }
                FichaTurnos.AlLlegar.CAMINO_DE_SIEMPRE -> null
            }
        } catch (err: Throwable) {
            Traza.anota("ficha.directa.completar", err)
            return null
        }
    }

    private fun dejarAJs(motivo: String): Long? {
        porJs++
        ultimoMotivo = motivo
        return null
    }

    /**
     * El árbol de FichaContrato con la forma en que datosFicha llega de
     * JS por el puente: los números como los deja JSON.parse de org.json
     * (Integer si caben, si no Long o Double; NaN como null), el
     * historial como TEXTO JSON, y pendientes vacíos. Así la hoja recibe
     * exactamente el mismo Bundle que si lo hubiera mandado JS.
     */
    private fun comoLlegaDeJs(ficha: Map<String, Any?>): JSONObject {
        val o = JSONObject()
        for ((k, v) in ficha) {
            if (k == "historialJson") o.put(k, aJson(v).toString()) else o.put(k, aJson(v))
        }
        o.put("pendientesJson", "[]")
        return o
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
        is Number -> numeroComoJson(v)
        else -> v
    }

    private fun numeroComoJson(n: Number): Any {
        val d = n.toDouble()
        if (d.isNaN() || d.isInfinite()) return JSONObject.NULL
        if (d == Math.floor(d) && Math.abs(d) < 1e21) {
            if (d >= Int.MIN_VALUE.toDouble() && d <= Int.MAX_VALUE.toDouble()) return d.toInt()
            if (Math.abs(d) < 9.0e18) return d.toLong()
        }
        return d
    }

    /** Para Ajustes → Permisos. */
    fun resumen(): JSObject {
        val o = JSObject()
        o.put("activo", FICHA_DIRECTA)
        o.put("directas", directas)
        o.put("porJs", porJs)
        o.put("completadas", completadas)
        o.put("ignoradas", ignoradas)
        o.put("ultimoMotivo", ultimoMotivo)
        o.put("msArmado", msArmado)
        o.put("compuerta", compuertaCerrada() ?: "")
        return o
    }
}
