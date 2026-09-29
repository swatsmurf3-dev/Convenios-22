package mx.controla.convau

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * AvisosReinicio — el teléfono se reinició (v417).
 *
 * Android borra las alarmas al apagarse. Esto vuelve a programar los
 * avisos del día que sigan en el futuro (AvisosNativos.restaurar) y,
 * desde la v418, los de compromisos (AvisosCompromisos.restaurar).
 *
 * Se declara en el manifest en el paso «Declarar el receptor de los
 * avisos en el manifest» de build-apk.yml, con BOOT_COMPLETED y SIN
 * exportar: el sistema entrega BOOT_COMPLETED igual a un receptor no
 * exportado (así lo declara también el LocalNotificationRestoreReceiver
 * de Capacitor), y ninguna otra app puede dispararlo. El permiso
 * RECEIVE_BOOT_COMPLETED ya lo declara el paso de WorkManager.
 */
class AvisosReinicio : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        try {
            if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
            AvisosNativos.restaurar(context)
        } catch (t: Throwable) {
            Traza.anota("AvisosReinicio", t)
        }
        // Y los avisos de compromisos (v418), en su propio try.
        try {
            if (intent.action == Intent.ACTION_BOOT_COMPLETED) AvisosCompromisos.restaurar(context)
        } catch (t: Throwable) {
            Traza.anota("AvisosReinicio.compromisos", t)
        }
    }
}
