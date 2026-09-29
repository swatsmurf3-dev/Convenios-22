package mx.controla.convau

import android.content.Context
import android.content.SharedPreferences

/**
 * MemoriaIA — la memoria de los mensajes, en SharedPreferences (v418).
 *
 * QUÉ GUARDA: lo mismo que JS guardaba en localStorage para que los
 * mensajes no salgan calcados (iaPrevMsg:, iaVar:, iaHistorial:,
 * iaContacto:, iaPalancas:). Las claves y los valores son EXACTAMENTE
 * los de JS —texto, casi siempre JSON—: aquí no se interpreta nada. Qué
 * significan y cómo se arman los bloques del prompt lo decide JS
 * (www/ia-entrada.js), que es también lo que corre el servidor.
 *
 * POR QUÉ AQUÍ: localStorage vive dentro del WebView y Kotlin no lo
 * puede leer. Cuando la hoja Mensaje pida el texto al servidor sin pasar
 * por JS (paso 5 de MIGRACION.md), leerá de aquí lo que tiene que mandar
 * en el modo `crudo`.
 *
 * Un solo archivo para el teléfono, no uno por gestor: igual que
 * localStorage. Al cambiar de gestor JS pide borrar lo mismo que borra
 * de localStorage, y anota aquí de qué gestor es la memoria (META).
 *
 * Solo lectura y escritura de texto: no toca interfaz y SharedPreferences
 * es seguro entre hilos, así que no hace falta volver al principal.
 */
object MemoriaIA {
    const val ARCHIVO = "convau_memoria_ia"
    // Aparte, para que leerTodo no las mezcle con la memoria.
    private const val META = "convau_memoria_ia_meta"
    private const val K_MIGRADO = "migrado"
    private const val K_GESTOR = "gestor"

    private fun prefs(ctx: Context): SharedPreferences = ctx.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE)
    private fun meta(ctx: Context): SharedPreferences = ctx.getSharedPreferences(META, Context.MODE_PRIVATE)

    /** Toda la memoria, clave → texto. Lo que no sea texto se omite. */
    fun todo(ctx: Context): Map<String, String> {
        val out = LinkedHashMap<String, String>()
        for ((k, v) in prefs(ctx).all) {
            if (v is String) out[k] = v
        }
        return out
    }

    /** Una clave, o null. Para el Kotlin que lea la memoria sin JS. */
    fun leer(ctx: Context, clave: String): String? = prefs(ctx).getString(clave, null)

    /** ¿Ya se copió lo que había en localStorage? */
    fun migrado(ctx: Context): Boolean = meta(ctx).getBoolean(K_MIGRADO, false)

    /** El gestor al que pertenece la memoria ('' si no se ha anotado). */
    fun gestor(ctx: Context): String = meta(ctx).getString(K_GESTOR, "") ?: ""

    /**
     * Aplica los cambios en una sola edición: valor null = borrar la
     * clave. `migrado` y `gestor` solo se escriben si vienen.
     * Devuelve cuántas claves tocó.
     */
    fun aplicar(ctx: Context, cambios: Map<String, String?>, migrado: Boolean?, gestor: String?): Int {
        if (cambios.isNotEmpty()) {
            val ed = prefs(ctx).edit()
            for ((k, v) in cambios) {
                if (v == null) ed.remove(k) else ed.putString(k, v)
            }
            ed.apply()
        }
        if (migrado != null || gestor != null) {
            val em = meta(ctx).edit()
            if (migrado != null) em.putBoolean(K_MIGRADO, migrado)
            if (gestor != null) em.putString(K_GESTOR, gestor)
            em.apply()
        }
        return cambios.size
    }

    /**
     * Borra todo lo que empiece por alguno de los prefijos y anota de qué
     * gestor es ahora la memoria: lo mismo que `borrarPrefijos` de
     * www/ia-memoria.js, para cuando el gestor lo fija Kotlin (v419, login
     * nativo) y no _fijarGestor. Devuelve cuántas borró.
     */
    fun borrarPrefijos(ctx: Context, prefijos: List<String>, gestor: String?): Int {
        val borrar = LinkedHashMap<String, String?>()
        for (k in todo(ctx).keys) if (prefijos.any { k.startsWith(it) }) borrar[k] = null
        return aplicar(ctx, borrar, null, gestor)
    }
}
