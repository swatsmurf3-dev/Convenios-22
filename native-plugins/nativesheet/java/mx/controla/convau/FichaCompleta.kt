package mx.controla.convau

import android.os.Bundle
import android.os.Handler
import android.os.Looper
import com.getcapacitor.JSObject
import com.getcapacitor.PluginCall
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.lang.ref.WeakReference
import java.util.concurrent.atomic.AtomicBoolean

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaCompleta — las fotos y los pendientes de la ficha, sin JS (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * En la v417 Kotlin abría la ficha al tocar el cliente (FichaDirecta) y
 * JS la COMPLETABA en sitio con las fotos (fotosClientes/{clave}, hasta
 * 2,5 s de espera) y los pendientes (/compromisos). Ahora Kotlin los
 * pone él mismo:
 *
 *   · PENDIENTES: FichaPendientes (el port de _fichaPendientes) sobre
 *     FirebaseNativeBridge.nodo("compromisos"), en el mismo toque.
 *   · FOTOS: si el cliente trae las banderas, se buscan en la memoria
 *     (FichaFotosMemoria, la misma de _fotoFicha: 40 fichas, media
 *     hora) y si no, se piden a Firebase con el mismo reloj de 2,5 s.
 *     Se pintan en la hoja en cuanto llegan.
 *
 * JS SIGUE CORRIENDO DEBAJO, Y AHORA ES EL ESPEJO. Su openModal arma lo
 * de siempre y llega a mostrarCliente con el turno de la ficha; en vez
 * de repintar, se compara (FichaCompletaReglas.decidir). Si difiere, la
 * hoja se corrige ahí mismo con lo de JS y el espejo cierra la
 * compuerta para las siguientes fichas.
 *
 * ═══ LAS COMPUERTAS ═══
 * Una por pieza, sobre su espejo (Ajustes → Permisos):
 *   · «Pendientes de la ficha» — compara lo de JS contra FichaPendientes
 *     en CADA ficha que llega de JS (la abra quien la abra), con la
 *     confirmación de los 3 s (el SDK nativo ve un compromiso nuevo un
 *     poco después que JS).
 *   · «Fotos de la ficha» — compara las fotos de JS contra las que leyó
 *     Kotlin en cada ficha que abrió Kotlin. Mientras su compuerta esté
 *     cerrada Kotlin las lee IGUAL (sin pintarlas), para poder
 *     compararlas. Un reloj agotado o un error de cualquiera de los dos
 *     lados es «sin datos», no diferencia.
 * Mientras cualquiera de las dos no haya confirmado en este arranque, JS
 * completa la hoja como en la v417.
 *
 * LAS FOTOS SE PIDEN AL SERVIDOR (FirebaseNativeBridge.leerDelServidor,
 * el get() del SDK), no con una lectura del caché: con el caché en disco
 * del SDK nativo, una foto que JS cambió se habría seguido viendo vieja.
 * Y la memoria se olvida de un cliente cuando JS guarda o borra sus
 * fotos (NativeSheetPlugin.olvidarFotoFicha, desde _fotoFichaOlvidar).
 *
 * Todo en el hilo principal salvo compararPendientes (hilo de Capacitor,
 * como EspejoFicha). Nada de aquí lanza: un fallo se anota y la ficha
 * sigue por el camino de la v417.
 *
 * Interruptor: FOTOS_Y_PENDIENTES_DIRECTOS. En false, todo como en la
 * v417 (ni se leen fotos ni se compara nada).
 */
object FichaCompleta {

    private const val FOTOS_Y_PENDIENTES_DIRECTOS = true

    const val ESPEJO_PENDIENTES = "fichaPendientes"
    const val TITULO_PENDIENTES = "Pendientes de la ficha"
    const val ESPEJO_FOTOS = "fichaFotos"
    const val TITULO_FOTOS = "Fotos de la ficha"

    private val memoria = FichaFotosMemoria()

    /** Las fotos de un lado, con su origen ('memoria', 'red', 'se agotó'…). */
    private class Fotos(val persona: String, val domicilio: String, val origen: String)

    /** La ficha que abrió Kotlin (la última). Solo el hilo principal la toca. */
    private class Abierta(
        val turno: Long,
        val clave: String,
        val hoja: WeakReference<ClienteSheet>,
        val datos: Bundle,
        /** Los pendientes que puso Kotlin; null = los pone JS. */
        val pendientes: List<Map<String, Any?>>?,
        /** La compuerta de las fotos estaba abierta al abrir. */
        val fotosDirectas: Boolean,
    ) {
        var fotos: Fotos? = null
        var fotosJs: Fotos? = null
        /** JS llegó antes que las fotos de Kotlin: lo suyo, por si hay que repintar con ello. */
        var esperaJs: Bundle? = null
        /** JS ya repintó la hoja: lo de Kotlin que llegue tarde no la pisa. */
        var jsManda = false
        var fotosComparadas = false
    }

    private var actual: Abierta? = null

    @Volatile private var pendientesPuestos = 0
    @Volatile private var fotosPuestas = 0
    @Volatile private var soloEspejo = 0
    @Volatile private var corregidas = 0
    @Volatile private var completadasPorJs = 0
    @Volatile private var ultimoMotivo = ""
    private val origenes = java.util.concurrent.ConcurrentHashMap<String, Int>()

    fun compuertaPendientes(): String? {
        // v419: sin WebView no llegan los de JS: los pone Kotlin (ArranqueNativo).
        if (ArranqueNativo.sinJs()) return null
        val c = Espejos.de(ESPEJO_PENDIENTES, TITULO_PENDIENTES)
        return FichaCompletaReglas.compuerta(FOTOS_Y_PENDIENTES_DIRECTOS, c.activo, c.identicas, c.difieren, c.errores, "los pendientes")
    }

    fun compuertaFotos(): String? {
        if (ArranqueNativo.sinJs()) return null
        val c = Espejos.de(ESPEJO_FOTOS, TITULO_FOTOS)
        return FichaCompletaReglas.compuerta(FOTOS_Y_PENDIENTES_DIRECTOS, c.activo, c.identicas, c.difieren, c.errores, "las fotos")
    }

    // ── Al abrir (FichaDirecta.alTocar) ────────────────────────────

    /** Los pendientes que pone Kotlin en la hoja que va a abrir; null = los pone JS. Nunca lanza. */
    fun pendientesAlAbrir(clave: String): List<Map<String, Any?>>? {
        return try {
            if (compuertaPendientes() != null) null
            else FirebaseNativeBridge.nodo("compromisos")?.let { FichaPendientes.armar(it.valor, clave) }
        } catch (err: Throwable) {
            Traza.anota("FichaCompleta.pendientes", err)
            null
        }
    }

    /** `JSON.stringify(_fichaPendientes(k))`, para el Bundle de la hoja. */
    fun pendientesJson(lista: List<Map<String, Any?>>): String = aJson(lista).toString()

    /** La hoja ya está abierta con su turno: se buscan sus fotos (siempre, para el espejo). */
    fun abierta(turno: Long, clave: String, hoja: ClienteSheet, datos: Bundle, crudo: Map<String, Any?>, pendientes: List<Map<String, Any?>>?) {
        if (!FOTOS_Y_PENDIENTES_DIRECTOS) return
        try {
            if (pendientes != null) pendientesPuestos++
            val a = Abierta(turno, clave, WeakReference(hoja), datos, pendientes, compuertaFotos() == null)
            actual = a
            if (!FichaFotosMemoria.banderas(crudo)) {
                alLlegarFotos(a, Fotos("", "", FichaFotosMemoria.SIN_FOTOS))
                return
            }
            leerFotos(clave) { f -> alLlegarFotos(a, f) }
        } catch (err: Throwable) {
            Traza.anota("FichaCompleta.abierta", err)
        }
    }

    /**
     * window._fotoFicha(k, 2500): memoria, o Firebase con reloj. Lo que
     * llega después del reloj se tira, como el Promise.race de JS.
     */
    private fun leerFotos(clave: String, listo: (Fotos) -> Unit) {
        memoria.buscar(clave, System.currentTimeMillis())?.let {
            listo(fotosDe(it.valor, FichaFotosMemoria.MEMORIA))
            return
        }
        val hecho = AtomicBoolean(false)
        Handler(Looper.getMainLooper()).postDelayed({
            if (hecho.compareAndSet(false, true)) listo(Fotos("", "", FichaFotosMemoria.AGOTADO))
        }, FichaFotosMemoria.ESPERA_MS)
        // Tope propio más largo: el que manda es el reloj de arriba.
        FirebaseNativeBridge.leerDelServidor("fotosClientes/$clave", FichaFotosMemoria.ESPERA_MS + 1000L) { valor, error ->
            if (hecho.compareAndSet(false, true)) {
                if (error != null) {
                    Traza.anota("FichaCompleta.fotos", error)
                    listo(Fotos("", "", FichaFotosMemoria.ERROR))
                } else {
                    memoria.guardar(clave, valor, System.currentTimeMillis())
                    listo(fotosDe(valor, FichaFotosMemoria.RED))
                }
            }
        }
    }

    private fun fotosDe(valor: Any?, origen: String): Fotos =
        Fotos(FichaFotosMemoria.foto(valor, "persona"), FichaFotosMemoria.foto(valor, "domicilio"), origen)

    private fun alLlegarFotos(a: Abierta, f: Fotos) {
        try {
            a.fotos = f
            origenes[f.origen] = (origenes[f.origen] ?: 0) + 1
            val js = a.fotosJs
            if (js != null) contarFotos(a, js, f)
            if (actual !== a || a.jsManda) return
            val h = a.hoja.get() ?: return
            if (!h.viva() || h.clave() != a.clave) return
            val espera = a.esperaJs
            if (espera != null && js != null) {
                a.esperaJs = null
                val d = FichaCompletaReglas.decidir(true, true, true, f.origen, f.persona, f.domicilio, js.origen, js.persona, js.domicilio)
                if (d != FichaCompletaReglas.Decision.SOLO_ESPEJO) {
                    a.jsManda = true
                    corregidas++
                    ultimoMotivo = "fotos distintas de las de JS (o Kotlin sin fotos): se pusieron las de JS"
                    if (!h.completar(espera, js.persona, js.domicilio)) Traza.anota("FichaCompleta.corregir", "no se pudo repintar")
                    return
                }
                soloEspejo++
            }
            if (!a.fotosDirectas) return
            if (f.persona.isEmpty() && f.domicilio.isEmpty()) return
            if (h.completar(a.datos, f.persona, f.domicilio)) fotosPuestas++
        } catch (err: Throwable) {
            Traza.anota("FichaCompleta.fotos", err)
        }
    }

    // ── Cuando llega JS (FichaDirecta.alLlegarDeJs, COMPLETAR) ─────

    /**
     * true = la hoja se queda como la dejó Kotlin (lo de JS solo se
     * comparó, o se decidirá al llegar las fotos). false = que JS la
     * complete como en la v417. Hilo principal. Nunca lanza.
     */
    fun alLlegarDeJs(turnoJs: Long, h: ClienteSheet, call: PluginCall): Boolean {
        if (!FOTOS_Y_PENDIENTES_DIRECTOS) return false
        try {
            val a = actual ?: return false
            if (a.turno != turnoJs || a.clave != h.clave()) return false
            val d = call.data
            val js = Fotos(d.opt("fotoPersona") as? String ?: "", d.opt("fotoDomicilio") as? String ?: "",
                           d.opt("fotosOrigen") as? String ?: "?")
            a.fotosJs = js
            a.fotos?.let { contarFotos(a, js, it) }
            val pendIguales = a.pendientes != null && EspejoArbol.primeraDiferencia(pendientesDeJs(d), a.pendientes) == null
            val k = a.fotos
            val dec = FichaCompletaReglas.decidir(
                a.pendientes != null, a.fotosDirectas, pendIguales,
                k?.origen, k?.persona ?: "", k?.domicilio ?: "", js.origen, js.persona, js.domicilio
            )
            return when (dec) {
                FichaCompletaReglas.Decision.SOLO_ESPEJO -> {
                    soloEspejo++
                    true
                }
                FichaCompletaReglas.Decision.ESPERAR_FOTOS -> {
                    a.esperaJs = NativeSheetPlugin.datosDeLaHoja(d)
                    true
                }
                FichaCompletaReglas.Decision.COMPLETAR_JS -> {
                    a.jsManda = true
                    if (a.pendientes != null && a.fotosDirectas) {
                        corregidas++
                        ultimoMotivo = if (!pendIguales) "pendientes distintos de los de JS" else "fotos distintas de las de JS (o Kotlin sin fotos)"
                    } else {
                        completadasPorJs++
                        ultimoMotivo = compuertaPendientes() ?: compuertaFotos() ?: "la compuerta se abrió después de abrir esta ficha"
                    }
                    false
                }
            }
        } catch (err: Throwable) {
            Traza.anota("FichaCompleta.alLlegarDeJs", err)
            return false
        }
    }

    /** El espejo de las fotos: una vez por ficha, cuando ya están las de los dos lados. */
    private fun contarFotos(a: Abierta, js: Fotos, k: Fotos) {
        if (a.fotosComparadas) return
        a.fotosComparadas = true
        try {
            val deJs = FichaFotosMemoria.arbol(js.persona, js.domicilio)
            val nativo: Any? = if (FichaFotosMemoria.comparable(js.origen) && FichaFotosMemoria.comparable(k.origen))
                FichaFotosMemoria.arbol(k.persona, k.domicilio) else null
            Espejos.comparar(ESPEJO_FOTOS, TITULO_FOTOS, deJs, confirmar = false) { nativo }
        } catch (err: Throwable) {
            Traza.anota("FichaCompleta.espejoFotos", err)
        }
    }

    /**
     * El espejo de los pendientes, en CADA ficha que manda JS (hilo de
     * Capacitor, desde NativeSheetPlugin.mostrarCliente). Nunca lanza.
     */
    fun compararPendientes(call: PluginCall) {
        if (!FOTOS_Y_PENDIENTES_DIRECTOS) return
        try {
            val clave = call.getString("clienteId") ?: ""
            val deJs = pendientesDeJs(call.data)
            Espejos.comparar(ESPEJO_PENDIENTES, TITULO_PENDIENTES, deJs, confirmar = true) {
                val l = FirebaseNativeBridge.nodo("compromisos") ?: return@comparar null
                FichaPendientes.armar(l.valor, clave)
            }
        } catch (err: Throwable) {
            Traza.anota("FichaCompleta.espejoPendientes", err)
        }
    }

    /** `pendientesJson` leído como lo lee la hoja; si no se deja leer, el texto (y el espejo lo dirá). */
    private fun pendientesDeJs(d: JSONObject): Any? {
        val v = d.opt("pendientesJson")
        if (v !is String) return Espejos.aArbol(v)
        return try {
            Espejos.aArbol(JSONTokener(v).nextValue())
        } catch (err: Throwable) {
            v
        }
    }

    /** JS guardó o borró las fotos de este cliente (o Kotlin lo eliminó): la memoria lo olvida. */
    fun olvidarFoto(clave: String) {
        try { memoria.olvidar(clave) } catch (err: Throwable) { Traza.anota("FichaCompleta.olvidar", err) }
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
        is Double -> if (v.isNaN() || v.isInfinite()) JSONObject.NULL else v
        else -> v
    }

    /** Para Ajustes → Permisos. */
    fun resumen(): JSObject {
        val o = JSObject()
        o.put("activo", FOTOS_Y_PENDIENTES_DIRECTOS)
        o.put("pendientesPuestos", pendientesPuestos)
        o.put("fotosPuestas", fotosPuestas)
        o.put("soloEspejo", soloEspejo)
        o.put("corregidas", corregidas)
        o.put("completadasPorJs", completadasPorJs)
        o.put("ultimoMotivo", ultimoMotivo)
        o.put("compuertaPendientes", compuertaPendientes() ?: "")
        o.put("compuertaFotos", compuertaFotos() ?: "")
        val orig = JSObject()
        for ((k, n) in origenes) orig.put(k, n)
        o.put("origenes", orig)
        return o
    }
}
