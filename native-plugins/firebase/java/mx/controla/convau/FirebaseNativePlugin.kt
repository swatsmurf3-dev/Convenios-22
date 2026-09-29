package mx.controla.convau

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Plugin de la migración de Firebase al SDK nativo — primer tramo.
 *
 * Ver el comentario largo en FirebaseNativeBridge.kt para el alcance
 * completo. En resumen: activa una segunda conexión nativa a Firebase,
 * EN PARALELO a la que ya usa el WebView, y hace una lectura de
 * solo-conteo sobre `clientes/` para probar que el tubo completo llega
 * de punta a punta. No escribe nada (salvo, desde la v417, escribir()
 * y confirmacion() al final: cobros y compromisos). No reemplaza ningún listener de
 * JS. No decide nada de negocio — JS sigue siendo la única fuente que
 * alimenta la pantalla.
 *
 * activarGestor({ gestorId })
 *   Se llama UNA vez al arrancar, en cuanto JS sabe qué gestor está
 *   activo (mismo momento en que hoy se llama initializeApp() del lado
 *   del SDK Web). Si Firebase Auth ya tenía una sesión nativa
 *   guardada de una vez anterior, la retoma sola. Nunca rechaza la
 *   promesa por un fallo de Firebase: un problema aquí es un dato de
 *   diagnóstico, no algo que deba interrumpir el arranque de la app.
 *
 * iniciarSesion({ gestorId, email, password })
 *   Se llama al lograr un login exitoso — ver el enganche en
 *   LoginSheet.kt, justo donde ya se capturan esas dos cadenas para
 *   escribirlas en el HTML. Autentica el lado nativo con las MISMAS
 *   credenciales. Nunca rechaza la promesa: el resultado se lee
 *   después con diagnostico(), nunca bloqueando el login real de JS.
 *
 * diagnostico()
 *   Devuelve el estado actual: { gestor, conectado, autenticado,
 *   errorAuth, conteoClientes, ultimaLecturaClientes }. Lo consume el
 *   panel Permisos de Ajustes, junto al diagnóstico de cámara y
 *   ubicación que ya existe — mismo botón "Compartir diagnóstico",
 *   para poder revisarlo sin computadora ni ADB.
 */
@CapacitorPlugin(name = "FirebaseNativePlugin")
class FirebaseNativePlugin : Plugin() {

    @PluginMethod
    fun activarGestor(call: PluginCall) {
        val gestorId = call.getString("gestorId") ?: ""
        if (gestorId.isBlank()) {
            call.resolve()
            return
        }
        try {
            FirebaseNativeBridge.activarGestor(context.applicationContext, gestorId)
        } catch (err: Throwable) {
            // Solo diagnóstico — nunca interrumpe el arranque de la app.
            Traza.anota("FirebaseNativePlugin.activarGestor", err)
        }
        call.resolve()
    }

    @PluginMethod
    fun iniciarSesion(call: PluginCall) {
        val gestorId = call.getString("gestorId") ?: ""
        val email = call.getString("email") ?: ""
        val password = call.getString("password") ?: ""
        try {
            if (gestorId.isNotBlank()) {
                FirebaseNativeBridge.iniciarSesionSilenciosa(
                    context.applicationContext, gestorId, email, password
                )
            }
        } catch (err: Throwable) {
            // Diagnóstico únicamente — el login real lo resuelve JS.
            Traza.anota("FirebaseNativePlugin.iniciarSesion", err)
        }
        call.resolve()
    }

    @PluginMethod
    fun diagnostico(call: PluginCall) {
        try {
            call.resolve(FirebaseNativeBridge.diagnostico())
        } catch (t: Throwable) {
            val o = JSObject()
            o.put("error", t.message ?: "no se pudo leer el diagnóstico")
            call.resolve(o)
        }
    }

    /**
     * claves() — la lista de claves de cliente que ve el lado nativo.
     * La usa JS para comparar conjuntos contra su propio `DB` y decir
     * cuáles faltan o sobran de cada lado.
     */
    @PluginMethod
    fun claves(call: PluginCall) {
        try {
            call.resolve(FirebaseNativeBridge.claves())
        } catch (t: Throwable) {
            val o = JSObject()
            o.put("error", t.message ?: "no se pudieron leer las claves")
            call.resolve(o)
        }
    }

    /**
     * huellas({ clavesJson }) — el paso de detalle de la comparación.
     * Recibe una tanda de claves y devuelve la huella nativa de cada
     * una. JS pide por tandas para no arrastrar la cartera completa por
     * el puente cuando casi siempre coincide todo.
     */
    @PluginMethod
    fun huellas(call: PluginCall) {
        try {
            val crudo = call.getString("clavesJson") ?: "[]"
            val arr = org.json.JSONArray(crudo)
            val lista = mutableListOf<String>()
            for (i in 0 until arr.length()) {
                val clave = arr.optString(i, "")
                if (clave.isNotBlank()) lista.add(clave)
            }
            call.resolve(FirebaseNativeBridge.huellasDe(lista))
        } catch (t: Throwable) {
            val o = JSObject()
            o.put("error", t.message ?: "no se pudieron leer las huellas")
            call.resolve(o)
        }
    }

    /**
     * espejo({ nombre, entradaJson, resultadoJson }) — la puerta de los
     * espejos que no pasan por ninguna pantalla (v417): una escritura,
     * un aviso. JS manda la entrada con la que calculó y lo que le salió;
     * EspejosDesdeJs lo vuelve a calcular en Kotlin y lo compara. Ver
     * Espejos.kt.
     *
     * Resuelve siempre y enseguida: la comparación corre en el hilo de
     * los espejos, y JS no espera nada de aquí.
     */
    @PluginMethod
    fun espejo(call: PluginCall) {
        try {
            EspejosDesdeJs.recibir(
                call.getString("nombre") ?: "",
                call.getString("entradaJson") ?: "{}",
                call.getString("resultadoJson") ?: "null"
            )
        } catch (t: Throwable) {
            Traza.anota("FirebaseNativePlugin.espejo", t)
        }
        call.resolve()
    }

    // ═══ v417 · KOTLIN ESCRIBE LOS COBROS Y LOS COMPROMISOS (bloque propio) ═══

    /**
     * escribir({ entradaJson, jsJson }) — ver EscrituraNativa.kt. Resuelve
     * en cuanto la escritura quedó emitida con el SDK nativo
     * ({emitida:true, id, clave?}) o se decidió no hacerla ({ok:false, …}).
     * Nunca rechaza: un fallo aquí dentro sale como {ok:false,
     * errorPuente} y JS escribe con el Web SDK como siempre.
     */
    @PluginMethod
    fun escribir(call: PluginCall) {
        val respuesta = try {
            val entrada = Espejos.aArbol(org.json.JSONTokener(call.getString("entradaJson") ?: "{}").nextValue())
            val deJs = Espejos.aArbol(org.json.JSONTokener(call.getString("jsJson") ?: "null").nextValue())
            EscrituraNativa.escribir(entrada, deJs)
        } catch (t: Throwable) {
            Traza.anota("FirebaseNativePlugin.escribir", t)
            val o = JSObject()
            o.put("ok", false)
            o.put("errorPuente", t.javaClass.simpleName + ": " + (t.message ?: ""))
            o
        }
        call.resolve(respuesta)
    }

    /**
     * confirmacion({ id }) — el `await` de una escritura emitida: resuelve
     * {ok:true, via:'nativo', clave?} cuando Firebase la confirma, o
     * {ok:false, error} si la rechaza. Sin señal no resuelve hasta que
     * vuelve la red, igual que la promesa del Web SDK.
     */
    @PluginMethod
    fun confirmacion(call: PluginCall) {
        try {
            EscrituraNativa.confirmacion(call.getString("id") ?: "", call)
        } catch (t: Throwable) {
            Traza.anota("FirebaseNativePlugin.confirmacion", t)
            val o = JSObject()
            o.put("ok", false)
            o.put("error", "confirmación: " + t.javaClass.simpleName + ": " + (t.message ?: ""))
            call.resolve(o)
        }
    }
    // ═══ fin del bloque v417 ═══
}
