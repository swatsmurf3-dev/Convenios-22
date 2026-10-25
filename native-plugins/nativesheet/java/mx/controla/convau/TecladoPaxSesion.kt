package mx.controla.convau

import android.content.Context
import android.os.Build

/**
 * ═══════════════════════════════════════════════════════════════════
 * TecladoPaxSesion — el teclado de la PAX vive con la app (v492)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Un solo TecladoBluetooth para toda la app, para que siga conectado a la
 * PAX de una ficha a otra (TecladoBluetooth, Modo.LISTA). Hasta la v491
 * cada ficha tenía el suyo y lo soltaba al cerrarse.
 *
 * La ficha que se ve se apunta (atender, al montarse y al volver a verse)
 * y se quita al dejar de verse (dejar); lo que cuente el teclado le llega
 * a ella. Sin ficha a la vista no hay a quién decirle: un envío que
 * termine con la ficha ya cerrada no avisa. PLAN-GALA.md §45.
 */
object TecladoPaxSesion : TecladoBluetooth.Oyente {

    private var teclado: TecladoBluetooth? = null
    private var ficha: TecladoBluetooth.Oyente? = null

    /** El teclado de la app; null antes de Android 9 (no existe el perfil de teclado). */
    fun teclado(ctx: Context): TecladoBluetooth? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return null
        return teclado ?: TecladoBluetooth(ctx, this).also { teclado = it }
    }

    /** La ficha que se ve: lo que cuente el teclado le llega a ella. */
    fun atender(oyente: TecladoBluetooth.Oyente) {
        ficha = oyente
    }

    /** La ficha dejó de verse. Si otra ya se apuntó (se abrió antes de que esta se cerrara), se queda la otra. */
    fun dejar(oyente: TecladoBluetooth.Oyente) {
        if (ficha === oyente) ficha = null
    }

    /** Deja de ser teclado: «Cancelar» en el panel, o la ficha se fue con el panel abierto. */
    fun soltar() {
        teclado?.soltar()
    }

    override fun alEscribir(texto: String) {
        ficha?.alEscribir(texto)
    }

    override fun alFallar(texto: String) {
        ficha?.alFallar(texto)
    }

    override fun alVincular(direccion: String, nombre: String) {
        ficha?.alVincular(direccion, nombre)
    }

    override fun alPaso(texto: String) {
        ficha?.alPaso(texto)
    }
}
