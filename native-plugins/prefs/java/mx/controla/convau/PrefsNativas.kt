package mx.controla.convau

import android.content.Context
import android.content.SharedPreferences

/**
 * PrefsNativas — lo que JS guardaba en localStorage y Kotlin necesita (v419).
 *
 * QUÉ GUARDA: las claves de localStorage que ya no pueden vivir solo
 * dentro del WebView porque una pantalla nativa las lee o las escribe:
 *
 *   nombreGestor · telGestor · telControlaMx   la firma de los mensajes
 *   gestorActivo · ultimoGestor · ajustes:<id>  la cartera y la bolsa de
 *                                              ajustes de cada gestor
 *   aviso:<clave>                              qué avisos están encendidos
 *   smsProgreso_<D/M/AAAA>                     el avance del Centro de envío
 *   modoSol · theme · iaTono · iaPanelV2       preferencias de pantalla
 *   convau_grupos_*                            lo recordado al agrupar zonas
 *
 * Las claves y los valores son EXACTAMENTE los de localStorage —texto—:
 * aquí no se interpreta nada. La memoria de los mensajes NO va aquí: tiene
 * su propio almacén (MemoriaIA), con sus propias reglas de borrado.
 *
 * QUIÉN ES LA VERDAD: este almacén, desde que se copió lo de localStorage
 * (la primera vez que carga www/prefs-nativas.js). JS sigue leyendo de
 * localStorage —ninguna línea de index.html cambia—, pero cada escritura de
 * una de estas claves se copia aquí, y al cargar JS adopta lo de aquí. Así
 * lo que cambie una pantalla nativa con el WebView apagado aparece en JS el
 * día que vuelva a encenderse.
 *
 * Lo que escribe Kotlin (escribir()) avisa a JS con 'prefsCambio' para que
 * ponga el mismo valor en su localStorage sin esperar al siguiente arranque.
 *
 * Solo texto y SharedPreferences (seguro entre hilos): no toca interfaz.
 */
object PrefsNativas {
    const val ARCHIVO = "convau_prefs"
    private const val META = "convau_prefs_meta"
    private const val K_MIGRADO = "migrado"

    /** Las mismas dos listas que www/prefs-nativas.js. Cambiarlas juntas. */
    val EXACTAS: Set<String> = setOf(
        "nombreGestor", "telGestor", "telControlaMx",
        "gestorActivo", "ultimoGestor",
        "modoSol", "theme", "iaTono", "iaPanelV2",
        "convau_grupos_excluidas_v1", "convau_grupos_recibo_v1"
    )
    val PREFIJOS: List<String> = listOf("ajustes:", "aviso:", "smsProgreso_")

    fun esNativa(clave: String): Boolean =
        clave in EXACTAS || PREFIJOS.any { clave.startsWith(it) }

    @Volatile private var ctxApp: Context? = null

    /** La llama el plugin al cargar; con esto las funciones sin Context sirven. */
    fun iniciar(ctx: Context) {
        if (ctxApp == null) ctxApp = ctx.applicationContext
    }

    /** El Context de la aplicación, si ya cargó algún plugin. */
    fun contexto(): Context? = ctxApp

    private fun prefs(ctx: Context): SharedPreferences =
        ctx.applicationContext.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE)
    private fun meta(ctx: Context): SharedPreferences =
        ctx.applicationContext.getSharedPreferences(META, Context.MODE_PRIVATE)

    /** ¿Ya se copió lo que había en localStorage? */
    fun migrado(ctx: Context): Boolean = meta(ctx).getBoolean(K_MIGRADO, false)

    /** Todo, clave → texto. Lo que no sea texto se omite. */
    fun todo(ctx: Context): Map<String, String> {
        val out = LinkedHashMap<String, String>()
        for ((k, v) in prefs(ctx).all) if (v is String) out[k] = v
        return out
    }

    /** Una clave, o null. */
    fun leer(ctx: Context, clave: String): String? =
        try { prefs(ctx).getString(clave, null) } catch (e: Throwable) {
            Traza.anota("PrefsNativas.leer", e); null
        }

    /** Igual que leer(ctx, …) con el Context guardado; null si aún no hay. */
    fun leer(clave: String): String? {
        val c = ctxApp ?: return null
        return leer(c, clave)
    }

    /** Texto recortado, "" si no hay. Para los que solo quieren el valor. */
    fun texto(clave: String): String = (leer(clave) ?: "").trim()

    /**
     * Lo que JS manda (su localStorage cambió). No avisa de vuelta a JS:
     * es de donde viene. null = borrar. Devuelve cuántas tocó.
     */
    fun aplicarDesdeJs(ctx: Context, cambios: Map<String, String?>, migrado: Boolean?): Int {
        var n = 0
        if (cambios.isNotEmpty()) {
            val ed = prefs(ctx).edit()
            for ((k, v) in cambios) {
                if (!esNativa(k)) continue
                if (v == null) ed.remove(k) else ed.putString(k, v)
                n++
            }
            ed.apply()
        }
        if (migrado != null) meta(ctx).edit().putBoolean(K_MIGRADO, migrado).apply()
        return n
    }

    /**
     * Oyente que pone el plugin: avisa a JS de lo que escribió Kotlin.
     * Nunca se llama desde aplicarDesdeJs.
     */
    @Volatile var alEscribirDesdeKotlin: ((String, String?) -> Unit)? = null

    /**
     * Escritura DESDE KOTLIN (una pantalla nativa cambió un ajuste). Guarda
     * y avisa a JS. Una clave que no está en las listas no se guarda: sería
     * una verdad que JS nunca vería.
     */
    fun escribir(ctx: Context, clave: String, valor: String?) {
        if (!esNativa(clave)) {
            Traza.anota("PrefsNativas.escribir", "clave fuera de las listas: $clave")
            return
        }
        try {
            val ed = prefs(ctx).edit()
            if (valor == null) ed.remove(clave) else ed.putString(clave, valor)
            ed.apply()
        } catch (e: Throwable) {
            Traza.anota("PrefsNativas.escribir", e)
            return
        }
        try { alEscribirDesdeKotlin?.invoke(clave, valor) } catch (e: Throwable) {
            Traza.anota("PrefsNativas.avisarJs", e)
        }
    }

    fun escribir(clave: String, valor: String?) {
        val c = ctxApp ?: run { Traza.anota("PrefsNativas.escribir", "sin Context: $clave"); return }
        escribir(c, clave, valor)
    }

    /** Borra todas las que empiecen por el prefijo (desde Kotlin, avisa a JS). */
    fun borrarPrefijo(ctx: Context, prefijo: String) {
        for (k in todo(ctx).keys) if (k.startsWith(prefijo)) escribir(ctx, k, null)
    }

    /** Para Ajustes → Permisos. */
    fun estado(ctx: Context): String {
        val n = try { todo(ctx).size } catch (e: Throwable) { -1 }
        return (if (migrado(ctx)) "copiadas de localStorage" else "sin copiar todavía") + " · " + n + " claves"
    }
}
