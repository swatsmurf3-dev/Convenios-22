package mx.controla.convau

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * AvisoAlarma — sonó la alarma de un aviso del día (v417).
 *
 * La programa AvisosNativos con AlarmManager; aquí solo se publica la
 * notificación (AvisosNativos.publicar, que revisa el permiso). Puede
 * llegar con la app cerrada: Android levanta el proceso solo para esto.
 *
 * Se declara en el manifest en el paso «Declarar el receptor de los
 * avisos en el manifest» de build-apk.yml, sin exportar: solo la dispara
 * el PendingIntent de esta misma app.
 */
class AvisoAlarma : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        try {
            if (intent.action != AvisosNativos.ACCION) return
            AvisosNativos.publicar(
                context,
                intent.getIntExtra(AvisosNativos.EXTRA_ID, 0),
                intent.getStringExtra(AvisosNativos.EXTRA_BODY),
                intent.getLongExtra(AvisosNativos.EXTRA_HORA, 0L)
            )
        } catch (t: Throwable) {
            Traza.anota("AvisoAlarma", t)
        }
    }
}
