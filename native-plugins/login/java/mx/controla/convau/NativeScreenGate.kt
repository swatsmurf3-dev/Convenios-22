/**
 * NOTA IMPORTANTE, descubierta al intentar migrar la bandera de login:
 * este archivo NO se copia al proyecto Android en el diseño final de
 * Login (LoginSheet.kt + LoginSheetPlugin.kt). Pertenece al primer
 * diseño (LoginFragment inyectado a mano) que se abandonó por el crash
 * de arranque documentado en LoginSheet.kt.
 *
 * La bandera convau_nativo.login se lee directamente desde JavaScript
 * con la función _loginEsNativo() en www/index.html — nunca pasa por
 * Kotlin, nunca llama a esNativaJava() ni a sembrarDefaultsSiFalta().
 * La migración de login:false a login:true (necesaria porque un botón
 * de prueba temporal ya había guardado login:false en localStorage
 * antes de que el valor por defecto cambiara) se hizo directamente en
 * index.html, no aquí — ver el comentario junto a _loginEsNativo() en
 * ese archivo para el detalle real.
 *
 * Este archivo se conserva sin borrar por si una futura pantalla
 * (Hoy, Ruta, Cartera...) sí necesita compuerta nativa real en vez de
 * lectura directa desde JS — pero para Login, tal como quedó
 * construido, es código muerto: no se compila, no se ejecuta, no
 * tiene efecto en el APK.
 */
package mx.controla.convau

import android.webkit.ValueCallback
import android.webkit.WebView
import org.json.JSONObject

/**
 * Puente para llamar desde MainActivity.java sin depender de cómo Kotlin
 * compile un `(Boolean) -> Unit`. Java implementa esta interfaz con una
 * lambda normal (`activa -> { ... }`, sin `return Unit.INSTANCE`) y listo
 * — evita el punto frágil de interoperabilidad Java/Kotlin que un
 * Function1 expuesto directamente habría causado en el parche de CI.
 */
fun interface CallbackNativa {
    fun onResultado(activa: Boolean)
}

/**
 * Plan de reversión — propuesta-migracion-convau.md §7.
 *
 * ÚNICO punto de la app que decide "¿esta pantalla corre nativa o HTML?".
 * Ninguna pantalla nueva vuelve a implementar su propio if/else de
 * bandera: consulta aquí.
 *
 * La bandera vive en localStorage del WebView (no en SharedPreferences de
 * Android) a propósito: así el mismo interruptor que ve el JS en la fila
 * "Pantallas nativas" de Ajustes es el que consulta Kotlin — un solo
 * lugar de verdad, no dos copias que se puedan desincronizar.
 *
 * Formato en localStorage, clave "convau_nativo":
 *   {"login":true,"hoy":false,"ruta":false,"cartera":false,
 *    "agenda":false,"mensaje":false,"ajustes":false}
 *
 * Regla de borrado (§7): el HTML de una pantalla no se quita del
 * proyecto hasta que su versión nativa sobreviva una semana completa
 * de campo. Por eso todas las banderas nuevas nacen en `false` salvo
 * "login", que es la única aprobada en esta entrega.
 */
object NativeScreenGate {

    private const val CLAVE = "convau_nativo"

    /**
     * Valor por defecto si la clave nunca se escribió (primera instalación
     * de esta build).
     *
     * "login" en `true`: la hoja nativa (LoginSheet + LoginSheetPlugin)
     * ya está diagnosticada, corregida y confirmada visualmente en campo
     * — boleto completo, tema y colores correctos, 1080x1773px reales.
     *
     * Historial de lo que se corrigió para llegar aquí, por si algo de
     * esto se rompe en el futuro con un cambio de Material Components o
     * de Capacitor:
     *   1) Primer intento (Fragment inyectado a mano en MainActivity con
     *      root.addView() + fragmentTransaction.replace() sobre
     *      android.R.id.content) crasheaba al abrir sin mensaje visible.
     *      Se reescribió como BottomSheetDialogFragment + @CapacitorPlugin
     *      — el mismo patrón que ClienteSheet/EditarClienteSheet/
     *      NuevoClienteSheet ya usaban sin un solo crash.
     *   2) TextInputLayout exigía Theme.MaterialComponents; se corrigió
     *      con getTheme() + ContextThemeWrapper en onCreateView() (ver
     *      LoginSheet.kt para el detalle completo).
     *   3) El contenido medía 0px de alto porque BottomSheetBehavior
     *      sobrescribe onMeasureChild() y no resuelve match_parent como
     *      un ViewGroup estándar; se corrigió cambiando la raíz del
     *      layout y el NestedScrollView interno a wrap_content.
     *
     * El resto de pantallas ("hoy", "ruta", "cartera", "agenda",
     * "mensaje", "ajustes") siguen en `false` — se activan una por una
     * conforme se migren y se confirmen en campo, nunca todas de golpe.
     */
    private val DEFAULTS = mapOf(
        "login" to true,
        "hoy" to false,
        "ruta" to false,
        "cartera" to false,
        "agenda" to false,
        "mensaje" to false,
        "ajustes" to false
    )

    /**
     * Sobrecarga Java-friendly. MainActivity.java llama a ESTA, no a la
     * versión con lambda de Kotlin de abajo — así se evita cualquier
     * ambigüedad de cómo Java debe cerrar un Function1<Boolean, Unit>.
     */
    @JvmStatic
    fun esNativaJava(webView: WebView?, pantalla: String, cb: CallbackNativa) {
        esNativa(webView, pantalla) { activa -> cb.onResultado(activa) }
    }

    /**
     * Consulta si [pantalla] debe abrirse nativa. Llama siempre al
     * WebView (fuente de verdad) — no cachea en memoria de Android,
     * porque el usuario puede apagar el interruptor en Ajustes con la
     * app ya abierta y el próximo `showView()` debe respetarlo al toque.
     */
    fun esNativa(webView: WebView?, pantalla: String, cb: (Boolean) -> Unit) {
        if (webView == null) { cb(DEFAULTS[pantalla] ?: false); return }
        val js = """
            (function(){
                try {
                    var raw = localStorage.getItem('$CLAVE');
                    if (!raw) return null;
                    var obj = JSON.parse(raw);
                    return JSON.stringify(obj);
                } catch(e) { return null; }
            })();
        """.trimIndent()
        ejecutarEnJs(webView, js, ValueCallback { resultado ->
            val activa = try {
                if (resultado == null || resultado == "null") {
                    DEFAULTS[pantalla] ?: false
                } else {
                    val limpio = resultado.trim('"').replace("\\\"", "\"")
                    JSONObject(limpio).optBoolean(pantalla, DEFAULTS[pantalla] ?: false)
                }
            } catch (_: Exception) {
                DEFAULTS[pantalla] ?: false
            }
            cb(activa)
        })
    }

    /**
     * Escribe el valor por defecto en localStorage SI Y SOLO SI la clave
     * no existe todavía. Se llama una vez al arrancar MainActivity. Nunca
     * sobreescribe una preferencia que el gestor ya haya tocado a mano
     * desde Ajustes.
     */
    fun sembrarDefaultsSiFalta(webView: WebView?) {
        if (webView == null) return
        // Se construye a mano con put() en vez de JSONObject(Map<*,*>):
        // ese constructor depende de una sobrecarga que no está garantizada
        // igual en todas las versiones de la implementación de org.json en
        // Android (a diferencia del JDK de escritorio). put() es la API
        // mínima común, soportada desde API 1, y es el mismo patrón que ya
        // usa esNativa() más arriba.
        val defaultsJson = JSONObject().apply {
            DEFAULTS.forEach { (clave, valor) -> put(clave, valor) }
        }.toString()
        val js = """
            (function(){
                try {
                    if (!localStorage.getItem('$CLAVE')) {
                        localStorage.setItem('$CLAVE', ${JSONObject.quote(defaultsJson)});
                    }
                } catch(e){ console.warn('[ConvAU/compuerta]', e); }   // SILENCIOS-OK: corre antes de que exista _traza
            })();
        """.trimIndent()
        ejecutarEnJs(webView, js, null)
        migrarLoginActivado(webView)
    }

    /**
     * Migración puntual, de una sola vez, y NO un patrón general para
     * ignorar preferencias guardadas.
     *
     * Durante el diagnóstico del segundo crash, un botón temporal de
     * prueba (🧪 Login nativo, ya quitado del HTML) escribió
     * convau_nativo.login en el localStorage de quien haya probado esa
     * build. En ese momento el valor por defecto de DEFAULTS era
     * `false`, así que sembrarDefaultsSiFalta() nunca lo tocó — y como
     * la clave ya existía (aunque fuera por el botón de prueba, no por
     * el gestor desde Ajustes), tampoco lo tocaría ahora que DEFAULTS
     * cambió a `true`, dejando login invisible otra vez sin que nada
     * esté roto.
     *
     * La clave "convau_login_migrado_v1" marca que esta migración de
     * una sola vez ya corrió, para no repetirla en cada arranque ni
     * pisar una futura decisión real del gestor de apagar login desde
     * Ajustes.
     */
    private fun migrarLoginActivado(webView: WebView) {
        val js = """
            (function(){
                try {
                    if (localStorage.getItem('convau_login_migrado_v1')) return;
                    var raw = localStorage.getItem('$CLAVE');
                    if (raw) {
                        var obj = JSON.parse(raw);
                        obj.login = true;
                        localStorage.setItem('$CLAVE', JSON.stringify(obj));
                    }
                    localStorage.setItem('convau_login_migrado_v1', '1');
                } catch(e){ console.warn('[ConvAU/compuerta]', e); }   // SILENCIOS-OK: corre antes de que exista _traza
            })();
        """.trimIndent()
        ejecutarEnJs(webView, js, null)
    }

    /**
     * Despierta el WebView antes de ejecutar JS. Con una Activity nativa
     * encima, Capacitor lo pausa y evaluateJavascript se encola sin
     * correr nunca: silencio total.
     */
    private fun ejecutarEnJs(wv: android.webkit.WebView?, js: String,
                             alVolver: android.webkit.ValueCallback<String>? = null) {
        if (wv == null) return
        try { wv.onResume(); wv.resumeTimers() } catch (e: Throwable) { Traza.anota("ejecutarEnJs.despertar", e) }
        try { wv.evaluateJavascript(js, alVolver) } catch (e: Throwable) { Traza.anota("ejecutarEnJs", e) }
    }

}
