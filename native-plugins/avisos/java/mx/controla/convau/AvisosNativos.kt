package mx.controla.convau

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/**
 * ═══════════════════════════════════════════════════════════════════
 * AvisosNativos — los avisos 9001 (8:00) y 9002 (20:00), desde Kotlin (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Hasta la v416 los programaba JS (programarResumenManana y
 * programarRecordatorioNoche, con el plugin LocalNotifications) y solo
 * cuando renderHoy pasaba por ahí: al cerrar Hoy nativa, al cambiar un
 * interruptor, tras un cobro. Con Hoy nativa eso pasa poco, así que el
 * aviso de la mañana salía con los números de la última vez que JS
 * pintó, que podía ser de hace días.
 *
 * Ahora los programa Kotlin con la cartera que ya lee el lado nativo
 * (FirebaseNativeBridge). QUÉ se programa lo decide
 * AvisosContrato.decidir() —puro, con pruebas JUnit, el mismo cálculo
 * que compara el espejo—; aquí solo se ejecuta. Se reprograma:
 *
 *   · en CADA lectura nueva de la cartera (FirebaseNativeBridge);
 *   · cuando JS manda los interruptores (AvisosPlugin.configurar);
 *   · al arrancar la app (AvisosPlugin.load).
 *
 * LOS INTERRUPTORES siguen en Ajustes → Avisos, que los guarda en el
 * localStorage del WebView ('aviso:manana', 'aviso:noche'). JS se los
 * pasa a configurar() y aquí se guardan en SharedPreferences con las
 * mismas claves, para poder leerlos sin el WebView (al llegar datos, al
 * reiniciar el teléfono).
 *
 * EL PERMISO lo sigue pidiendo JS (cambiarAviso, al encender). Aquí solo
 * se consulta, y al PUBLICAR, que es cuando importa: sin permiso no se
 * publica y se anota en la Traza.
 *
 * ─────────────────────────────────────────────────────────────────
 * POR QUÉ AlarmManager Y NO WorkManager
 * ─────────────────────────────────────────────────────────────────
 * WorkManager no promete la hora: con el teléfono en reposo (Doze)
 * junta el trabajo en ventanas de mantenimiento que pueden llegar HORAS
 * después. Un aviso de las 8:00 que llega a las 11 no sirve: el gestor
 * ya está en la calle. AlarmManager con …AndAllowWhileIdle sí despierta
 * al teléfono en reposo a su hora.
 *
 * Es el mismo mecanismo que usaba el plugin LocalNotifications de
 * Capacitor para estos avisos (su setExactIfPossible): la alarma EXACTA
 * cuando Android la permite sin pedir nada (antes de Android 12 siempre;
 * desde el 12 solo con el permiso de alarmas exactas, que esta app no
 * declara), y si no, setAndAllowWhileIdle, que Android puede atrasar a
 * lo más una hora. Con una diferencia a favor: LocalNotifications, como
 * JS no le pedía allowWhileIdle, usaba alarmas que NO despiertan al
 * teléfono en reposo; estas sí.
 *
 * ─────────────────────────────────────────────────────────────────
 * TRAS REINICIAR EL TELÉFONO
 * ─────────────────────────────────────────────────────────────────
 * Android borra todas las alarmas al apagarse. Por eso cada aviso
 * programado deja su hora y su texto en SharedPreferences, y
 * AvisosReinicio (BOOT_COMPLETED) vuelve a programar los que sigan en el
 * futuro. Uno cuya hora pasó con el teléfono apagado se descarta: un
 * aviso de las 8:00 a las 11 no sirve. Al sonar, se olvida.
 *
 * ─────────────────────────────────────────────────────────────────
 * INTERRUPTOR
 * ─────────────────────────────────────────────────────────────────
 * ACTIVO en false: configurar() cancela lo que haya programado Kotlin y
 * contesta {activo:false}, y JS vuelve a programar como siempre con
 * LocalNotifications. Una alarma vieja que suene igual no se publica.
 */
object AvisosNativos {

    const val ACTIVO = true

    private const val PREFS = "convau_avisos"
    // Las mismas claves que el localStorage de JS.
    private const val CLAVE_MANANA = "aviso:manana"
    private const val CLAVE_NOCHE = "aviso:noche"

    private const val CANAL = "convau_avisos_del_dia"
    private const val CANAL_NOMBRE = "Avisos del día"
    private const val CANAL_DESCRIPCION = "Resumen de cobros a las 8:00 y clientes sin visitar a las 20:00"
    private const val TITULO = "Convenios"

    // La notificación sale con ETIQUETA además del id. JS sigue llamando
    // a LocalNotifications.cancel(9001/9002) para limpiar lo que dejó
    // programado antes; ese cancel también quita de la barra la
    // notificación VISIBLE con ese id y sin etiqueta. Con la etiqueta, la
    // que publica Kotlin no se la lleva de paso.
    private const val ETIQUETA = "convau_avisos"

    const val ACCION = "mx.controla.convau.AVISO_DEL_DIA"
    const val EXTRA_ID = "id"
    const val EXTRA_BODY = "body"
    const val EXTRA_HORA = "horaMs"

    private val IDS = intArrayOf(AvisosContrato.ID_MANANA, AvisosContrato.ID_NOCHE)

    /** El applicationContext, para reprogramar cuando llega una lectura de Firebase. */
    @Volatile private var contexto: Context? = null

    private fun prefs(ctx: Context): SharedPreferences = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private fun claveHora(id: Int) = "programado.$id.horaMs"
    private fun claveTexto(id: Int) = "programado.$id.body"

    // ── Entradas ────────────────────────────────────────────────────

    /** Al cargar el plugin: guarda el contexto y reprograma con lo que haya. */
    fun iniciar(ctx: Context) {
        val app = ctx.applicationContext
        contexto = app
        reprogramar(app)
    }

    /**
     * Los interruptores de Ajustes, desde JS. Devuelve si Kotlin queda a
     * cargo de los avisos (false con ACTIVO apagado: JS sigue como antes).
     */
    fun configurar(ctx: Context, manana: Boolean, noche: Boolean): Boolean {
        val app = ctx.applicationContext
        contexto = app
        if (!ACTIVO) {
            synchronized(this) { for (id in IDS) cancelar(app, id) }
            return false
        }
        prefs(app).edit().putBoolean(CLAVE_MANANA, manana).putBoolean(CLAVE_NOCHE, noche).apply()
        reprogramar(app)
        return true
    }

    /** Cada lectura nueva de la cartera nativa. Sin contexto (sin plugin cargado) no hace nada. */
    fun alLeerClientes() {
        val app = contexto ?: return
        reprogramar(app)
    }

    // ── Programar y cancelar ────────────────────────────────────────

    /**
     * Vuelve a decidir los dos avisos con la cartera nativa de ESTE
     * momento. Sincronizado: llega del hilo principal (Firebase, las
     * alarmas) y del de Capacitor (configurar).
     */
    @Synchronized
    fun reprogramar(ctx: Context) {
        if (!ACTIVO) return
        val p = prefs(ctx)
        val porEntregar = HashMap<Int, Long>()
        for (id in IDS) {
            val at = p.getLong(claveHora(id), 0L)
            if (at > 0L) porEntregar[id] = at
        }
        val decisiones = AvisosContrato.decidir(
            FirebaseNativeBridge.clientesCrudosParaEspejo(),
            p.getBoolean(CLAVE_MANANA, false), p.getBoolean(CLAVE_NOCHE, false),
            porEntregar, System.currentTimeMillis()
        )
        for (d in decisiones) {
            try {
                when (d.accion) {
                    "programar" -> programar(ctx, d.id, d.horaMs, d.body)
                    "cancelar" -> cancelar(ctx, d.id)
                }
            } catch (t: Throwable) {
                Traza.anota("AvisosNativos." + d.accion + "." + d.id, t)
            }
        }
    }

    private fun intentAlarma(ctx: Context, id: Int): Intent =
        Intent(ctx, AvisoAlarma::class.java).setAction(ACCION).putExtra(EXTRA_ID, id)

    private fun programar(ctx: Context, id: Int, horaMs: Long, body: String) {
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
        if (am == null) {
            Traza.anota("AvisosNativos.programar", "sin AlarmManager")
            return
        }
        // Mismo request code (el id) y mismo Intent: la alarma nueva
        // REEMPLAZA a la anterior de ese aviso, nunca se suman.
        val pi = PendingIntent.getBroadcast(
            ctx, id,
            intentAlarma(ctx, id).putExtra(EXTRA_BODY, body).putExtra(EXTRA_HORA, horaMs),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        prefs(ctx).edit().putLong(claveHora(id), horaMs).putString(claveTexto(id), body).apply()
        val exacta = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
        if (exacta) {
            try {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, horaMs, pi)
                return
            } catch (e: SecurityException) {
                // Android retiró el permiso de alarmas exactas entre la
                // consulta y la llamada: va la inexacta.
                Traza.anota("AvisosNativos.programar", e)
            }
        }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, horaMs, pi)
    }

    private fun cancelar(ctx: Context, id: Int) {
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
        val pi = PendingIntent.getBroadcast(
            ctx, id, intentAlarma(ctx, id),
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (pi != null) {
            am?.cancel(pi)
            pi.cancel()
        }
        prefs(ctx).edit().remove(claveHora(id)).remove(claveTexto(id)).apply()
    }

    // ── Al sonar ────────────────────────────────────────────────────

    /**
     * La alarma sonó (AvisoAlarma). Publica la notificación si se puede
     * y, se publique o no, la olvida: su hora ya pasó y tras un reinicio
     * no hay que volver a programarla.
     */
    @Synchronized
    fun publicar(ctx: Context, id: Int, bodyExtra: String?, horaMs: Long) {
        val app = ctx.applicationContext
        val p = prefs(app)
        val body = bodyExtra ?: p.getString(claveTexto(id), null)
        // Solo si lo guardado es ESTA alarma: si mientras tanto se
        // programó la siguiente, esa se queda.
        if (p.getLong(claveHora(id), 0L) == horaMs) p.edit().remove(claveHora(id)).remove(claveTexto(id)).apply()

        if (!ACTIVO) {
            Traza.anota("AvisosNativos.publicar", "aviso $id sin publicar: AvisosNativos.ACTIVO apagado")
            return
        }
        if (id != AvisosContrato.ID_MANANA && id != AvisosContrato.ID_NOCHE) {
            Traza.anota("AvisosNativos.publicar", "aviso desconocido: $id")
            return
        }
        if (body.isNullOrEmpty()) {
            Traza.anota("AvisosNativos.publicar", "aviso $id sin texto")
            return
        }
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(app, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            Traza.anota("AvisosNativos.publicar", "aviso $id sin publicar: Android no dio el permiso de notificaciones")
            return
        }
        val nm = NotificationManagerCompat.from(app)
        if (!nm.areNotificationsEnabled()) {
            Traza.anota("AvisosNativos.publicar", "aviso $id sin publicar: notificaciones de la app apagadas en Android")
            return
        }
        crearCanal(app)
        // Al tocarla abre la app como el ícono: la Activity de lanzamiento.
        val abrir = app.packageManager.getLaunchIntentForPackage(app.packageName)
        val alTocar = if (abrir != null) PendingIntent.getActivity(
            app, id, abrir, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        ) else null
        val n = NotificationCompat.Builder(app, CANAL)
            // El mismo ícono que ponía LocalNotifications: la app no le
            // configuró uno propio (capacitor.config.json).
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(TITULO)
            .setContentText(body)
            .setAutoCancel(true)
            .setContentIntent(alTocar)
            .build()
        try {
            nm.notify(ETIQUETA, id, n)
        } catch (e: SecurityException) {
            Traza.anota("AvisosNativos.publicar", e)
        }
    }

    private fun crearCanal(ctx: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
        if (nm.getNotificationChannel(CANAL) != null) return
        val canal = NotificationChannel(CANAL, CANAL_NOMBRE, NotificationManager.IMPORTANCE_DEFAULT)
        canal.description = CANAL_DESCRIPCION
        nm.createNotificationChannel(canal)
    }

    // ── Tras reiniciar ──────────────────────────────────────────────

    /**
     * BOOT_COMPLETED (AvisosReinicio). Las alarmas se perdieron al
     * apagar: vuelven las que sigan en el futuro, con la hora y el texto
     * que tenían. Las que pasaron con el teléfono apagado se olvidan. No
     * se recalcula nada: al arrancar, el lado nativo aún no leyó la
     * cartera, y con la próxima lectura se reprograma de todos modos.
     */
    @Synchronized
    fun restaurar(ctx: Context) {
        if (!ACTIVO) return
        val app = ctx.applicationContext
        val p = prefs(app)
        val ahora = System.currentTimeMillis()
        for (id in IDS) {
            val at = p.getLong(claveHora(id), 0L)
            val body = p.getString(claveTexto(id), null)
            try {
                if (at > ahora && !body.isNullOrEmpty()) programar(app, id, at, body)
                else if (at > 0L) p.edit().remove(claveHora(id)).remove(claveTexto(id)).apply()
            } catch (t: Throwable) {
                Traza.anota("AvisosNativos.restaurar.$id", t)
            }
        }
    }
}
