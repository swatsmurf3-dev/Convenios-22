package mx.controla.convau

import android.content.Context
import org.json.JSONArray

/**
 * ESTADO DE PRESENTACIÓN DE GALA (v433) — CLAUDE.md §1, excepción 1.
 *
 * Lo que la pantalla recuerda para que el gestor no tenga que repetirlo, y
 * que no es un dato de la cartera:
 *
 *  · VISTOS HACE POCO: los últimos clientes cuya ficha se abrió (desde Hoy
 *    o desde Clientes: lo anota ShellNav.fichaDirecta). Solo el clienteId,
 *    nunca el nombre: el nombre se busca en la cartera al pintar, así un
 *    cliente borrado simplemente deja de salir.
 *  · La vista de las zonas elegida en Clientes (Mapa o Lista).
 *
 * Va POR GESTOR: al cambiar de cartera, los recientes de la otra no
 * existen aquí (se leen con la clave del gestor activo).
 *
 * Archivo propio y no PrefsNativas: PrefsNativas es la copia de lo que JS
 * guardaba en localStorage y solo acepta sus claves; esto nunca vivió en JS.
 * Nunca lanza: si algo falla, la pantalla sale sin recientes.
 */
object GalaEstado {

    private const val ARCHIVO = "convau_gala"
    const val MAX_RECIENTES = 8

    /**
     * El Context de la aplicación que guardó PrefsNativas al cargar (el
     * mismo en el que viven sus claves); si todavía no hay, el de quien
     * llama. En las fotos de Paparazzi es el almacén en memoria.
     */
    private fun prefs(ctx: Context) =
        (PrefsNativas.contexto() ?: ctx.applicationContext).getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE)

    private fun gestor(): String = try { PrefsNativas.texto("gestorActivo") } catch (_: Throwable) { "" }

    private fun claveRecientes() = "recientes:" + gestor()

    /** Pone al cliente al principio (sin repetirlo) y deja los últimos MAX_RECIENTES. */
    fun anotarReciente(ctx: Context, clienteId: String) {
        if (clienteId.isBlank()) return
        try {
            val lista = ArrayList<String>()
            lista.add(clienteId)
            for (k in recientes(ctx)) if (k != clienteId && lista.size < MAX_RECIENTES) lista.add(k)
            val arr = JSONArray()
            for (k in lista) arr.put(k)
            prefs(ctx).edit().putString(claveRecientes(), arr.toString()).apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.anotarReciente", err)
        }
    }

    /** Los clienteId, el más reciente primero. Vacía si no hay o si algo falla. */
    fun recientes(ctx: Context): List<String> = try {
        val txt = prefs(ctx).getString(claveRecientes(), null)
        if (txt.isNullOrBlank()) emptyList() else {
            val arr = JSONArray(txt)
            (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() }
        }
    } catch (err: Throwable) {
        Traza.anota("GalaEstado.recientes", err)
        emptyList()
    }

    /** "mapa" o "lista". Mapa la primera vez. */
    fun vistaZonas(ctx: Context): String = try {
        if (prefs(ctx).getString("vistaZonas", "mapa") == "lista") "lista" else "mapa"
    } catch (_: Throwable) { "mapa" }

    fun ponerVistaZonas(ctx: Context, vista: String) {
        try {
            prefs(ctx).edit().putString("vistaZonas", if (vista == "lista") "lista" else "mapa").apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.vistaZonas", err)
        }
    }
}
