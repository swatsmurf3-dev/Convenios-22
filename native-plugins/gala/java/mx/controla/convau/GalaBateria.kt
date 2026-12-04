package mx.controla.convau

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings

/**
 * ═══════════════════════════════════════════════════════════════════
 * GalaBateria — la batería sin restricciones, la parte de Android (v537)
 * ═══════════════════════════════════════════════════════════════════
 *
 * La regla y los textos están en BateriaApp (puro, con JUnit). Aquí:
 *  · si Android la tiene restringida (PowerManager);
 *  · pedirla una vez, sola, al abrir Hoy (HoyPantallaGala), con el diálogo
 *    de Android: lo que se recuerda es que ya se pidió (GalaEstado), no la
 *    respuesta, que se le pregunta a Android cada vez;
 *  · el botón de la fila de Ajustes: el diálogo; si el teléfono no lo trae,
 *    la lista de optimización de batería; si tampoco, la ficha de la app.
 *
 * El diálogo necesita REQUEST_IGNORE_BATTERY_OPTIMIZATIONS en el manifest
 * (paso «Declarar el permiso de batería en el manifest» del CI). Es un
 * permiso normal: no se concede aparte ni sale en la lista de permisos.
 *
 * Interruptor: Gala.PEDIR_BATERIA. En false, ni la petición sola ni la fila.
 * Nunca lanza.
 */
object GalaBateria {

    /** true sin restricciones, false restringida, null si no se pudo saber. */
    fun sinRestricciones(ctx: Context): Boolean? = try {
        val pm = ctx.getSystemService(Context.POWER_SERVICE) as? PowerManager
        pm?.isIgnoringBatteryOptimizations(ctx.packageName)
    } catch (err: Throwable) {
        Traza.anota("GalaBateria.sinRestricciones", err)
        null
    }

    /** La fila de Ajustes (debajo de Permisos). */
    fun fila(ctx: Context): Map<String, Any?> = BateriaApp.fila(sinRestricciones(ctx), Build.MANUFACTURER ?: "")

    /**
     * Al abrir Hoy: si está restringida y nunca se pidió sola, el diálogo de
     * Android, una vez. Se anota como pedida aunque el diálogo no se pueda
     * abrir: no se reintenta en cada arranque (queda la fila de Ajustes).
     */
    fun pedirUnaVez(act: Activity) {
        if (!Gala.PEDIR_BATERIA) return
        try {
            if (act.isFinishing || act.isDestroyed) return
            if (!BateriaApp.pedirSola(sinRestricciones(act), GalaEstado.bateriaPedida(act))) return
            GalaEstado.anotarBateriaPedida(act)
            val abrio = abrirDialogo(act)
            Traza.anota("bateria.pedirSola", if (abrio == null) "diálogo de Android abierto" else "no se abrió: $abrio")
        } catch (err: Throwable) {
            Traza.anota("GalaBateria.pedirUnaVez", err)
        }
    }

    /**
     * El botón «Quitar restricción» de la fila: lo que se pudo abrir, en ese
     * orden. Devuelve el aviso para el gestor (BateriaApp.avisoAlPedir).
     */
    fun pedir(act: Activity): String {
        val error = abrirDialogo(act) ?: return BateriaApp.avisoAlPedir(BateriaApp.Apertura.DIALOGO, "")
        val error2 = abrir(act, Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            ?: return BateriaApp.avisoAlPedir(BateriaApp.Apertura.LISTA, "")
        val error3 = abrir(act, Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + act.packageName)))
            ?: return BateriaApp.avisoAlPedir(BateriaApp.Apertura.FICHA_DE_LA_APP, "")
        Traza.anota("GalaBateria.pedir", "diálogo: $error · lista: $error2 · ficha: $error3")
        return BateriaApp.avisoAlPedir(BateriaApp.Apertura.NINGUNA, error3)
    }

    /** El diálogo «¿Permitir que se ejecute siempre en segundo plano?». null = se abrió. */
    private fun abrirDialogo(act: Activity): String? =
        abrir(act, Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + act.packageName)))

    /** null = se abrió; si no, el error con su dato. */
    private fun abrir(act: Activity, i: Intent): String? = try {
        act.startActivity(i)
        null
    } catch (err: Throwable) {
        err.javaClass.simpleName + (err.message?.let { ": $it" } ?: "")
    }
}
