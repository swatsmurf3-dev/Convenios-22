package mx.controla.convau

import android.content.Context
import java.util.concurrent.ConcurrentHashMap

/**
 * ═══════════════════════════════════════════════════════════════════
 * WwwDelApk — tres datos que la hoja Mensaje de Kotlin lee del JS que
 * viaja dentro del APK (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * El JS de la app va en assets/public/ (la copia de www/ que hace
 * Capacitor). La hoja de Kotlin necesita tres cosas que viven ahí:
 *
 *   BUILD_IA             (ia-mensajes.js)        el renglón del diagnóstico
 *   MODELO_IA            (ia-nucleo.js)          el modelo de la foto de la oferta
 *   PAX_PLAN_SCAN_PROMPT (ia-nucleo-escaneo.js)  el prompt de la foto si el
 *                                                servidor no contesta
 *   ALTA_SCAN_PROMPT     (ia-nucleo-escaneo.js)  lo mismo para el escaneo del
 *                                                alta (EscaneoAltaNativo, v419)
 *
 * SE LEEN, NO SE COPIAN. CLAUDE.md §9 pide el nombre del modelo en UNA sola
 * línea (MODELO_IA), y BUILD_IA sube en cada entrega: una copia en Kotlin se
 * quedaría atrás sin que nadie lo notara. Las expresiones de abajo las
 * prueba herramientas/espejo-mensaje.mjs (sección E) contra los archivos de
 * verdad: si la línea cambia de forma, falla allí y no en la calle.
 *
 * Si el archivo no está o la línea no casa, devuelve null y quien lo usa lo
 * dice (no se inventa un modelo ni un prompt).
 */
object WwwDelApk {

    // ESPEJO-INICIO (espejo-mensaje.mjs las aplica a www/)
    const val RE_BUILD = "const BUILD_IA = '([^'\\\\\\n]*)'"
    const val RE_MODELO = "export const MODELO_IA = '([\\w.-]+)'"
    const val RE_PROMPT_OFERTA = "export const PAX_PLAN_SCAN_PROMPT = `([^`\\\\]*)`"
    const val RE_PROMPT_ALTA = "export const ALTA_SCAN_PROMPT = `([^`\\\\]*)`"
    // ESPEJO-FIN

    private val guardado = ConcurrentHashMap<String, String>()

    private fun archivo(ctx: Context, nombre: String): String? = try {
        ctx.assets.open("public/$nombre").bufferedReader(Charsets.UTF_8).use { it.readText() }
    } catch (err: Throwable) {
        Traza.anota("WwwDelApk", nombre + ": " + err.javaClass.simpleName + ": " + (err.message ?: ""))
        null
    }

    private fun buscar(ctx: Context, nombre: String, expresion: String): String? {
        val clave = "$nombre|$expresion"
        guardado[clave]?.let { return it }
        val texto = archivo(ctx, nombre) ?: return null
        val m = Regex(expresion).find(texto)
        if (m == null) {
            Traza.anota("WwwDelApk", "$nombre: la línea no casa con $expresion")
            return null
        }
        val v = m.groupValues[1]
        guardado[clave] = v
        return v
    }

    fun build(ctx: Context): String? = buscar(ctx, "ia-mensajes.js", RE_BUILD)
    fun modelo(ctx: Context): String? = buscar(ctx, "ia-nucleo.js", RE_MODELO)
    fun promptOferta(ctx: Context): String? = buscar(ctx, "ia-nucleo-escaneo.js", RE_PROMPT_OFERTA)
    /** v419: el del escaneo del alta (Nuevo cliente), si el servidor no contesta. */
    fun promptAlta(ctx: Context): String? = buscar(ctx, "ia-nucleo-escaneo.js", RE_PROMPT_ALTA)
}
