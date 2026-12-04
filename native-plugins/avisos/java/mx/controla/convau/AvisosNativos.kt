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
import com.getcapacitor.JSObject
import org.json.JSONArray
import java.util.GregorianCalendar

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
 * QUIÉN LOS TIENE: KOTLIN SOLO CON CARTERA
 * ─────────────────────────────────────────────────────────────────
 * Kotlin toma los avisos solo cuando ya leyó la cartera de ESTE gestor
 * en este arranque (AvisosContrato.motivoSinKotlin). Mientras no, JS
 * los sigue programando con LocalNotifications como siempre: si la
 * conexión nativa no llegara a leer, con JS a un lado no sonaría nada.
 *
 *   · configurar() y estado() contestan {activo, motivo}. JS pregunta
 *     estado() cada vez que va a programar, no se fía de lo de al cargar.
 *   · En la PRIMERA lectura con la que Kotlin los toma, se emite
 *     "avisosTomados" y JS cancela en ese momento sus 9001 y 9002: no
 *     quedan dos alarmas vivas para la misma hora. Si JS no escucha
 *     (SIN_OYENTE, a la Traza) no es grave: su siguiente programar*
 *     pregunta estado() y cancela.
 *   · Sin cartera, Kotlin no crea alarmas nuevas (decidir: "dejar"). Las
 *     que quedaran de un arranque anterior siguen vivas: si la cartera no
 *     llega, pueden sonar junto con las de JS. Mejor duplicado que mudo.
 *   · resumen() dice en Ajustes → Permisos quién los tiene y a qué hora.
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

    /** Lo último que supo JS: si Kotlin tiene los avisos. Para avisar el traspaso una sola vez. */
    @Volatile private var ultimoACargo = false

    /** Lo último que decidió reprogramar(), por aviso. Para Permisos. */
    @Volatile private var ultimas: Map<Int, AvisosContrato.Decision> = emptyMap()
    @Volatile private var ultimaVezMs = 0L

    /** Lo que contestan configurar() y estado(). */
    class Estado(val aCargo: Boolean, val motivo: String)

    private fun calcularEstado(): Estado {
        val m = AvisosContrato.motivoSinKotlin(ACTIVO, FirebaseNativeBridge.clientesCrudosParaEspejo() != null)
        return Estado(m == null, m ?: "")
    }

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
     * Los interruptores de Ajustes, desde JS. Contesta si Kotlin tiene
     * los avisos AHORA (y si no, por qué: JS los sigue programando).
     * Con ACTIVO apagado cancela lo que hubiera programado Kotlin.
     */
    fun configurar(ctx: Context, manana: Boolean, noche: Boolean): Estado {
        val app = ctx.applicationContext
        contexto = app
        if (!ACTIVO) {
            synchronized(this) { for (id in IDS) cancelar(app, id) }
            return estado()
        }
        prefs(app).edit().putBoolean(CLAVE_MANANA, manana).putBoolean(CLAVE_NOCHE, noche).apply()
        reprogramar(app)
        return estado()
    }

    /** ¿Tiene Kotlin los avisos ahora? Barato: no reprograma nada. */
    @Synchronized
    fun estado(): Estado {
        val e = calcularEstado()
        ultimoACargo = e.aCargo
        return e
    }

    /**
     * Cada lectura nueva de la cartera nativa. Sin contexto (sin plugin
     * cargado) no hace nada. Si con esta lectura Kotlin TOMA los avisos
     * (antes JS no lo sabía), se lo dice a JS para que cancele los suyos.
     */
    fun alLeerClientes() {
        // v537 · Gala.CAMBIOS_EN_FONDO: llega en la entrega de la cartera, en el hilo de la
        // pantalla, y decidir recorre la cartera entera. Se decide en el hilo de los avisos; si
        // llegan varias lecturas mientras espera, corre una sola vez y con la más nueva (la que
        // está en FirebaseNativeBridge cuando le toca).
        if (Gala.CAMBIOS_EN_FONDO && contexto != null) {
            if (!enCola.compareAndSet(false, true)) {
                saltadas++
                return
            }
            try {
                hilo.execute {
                    enCola.set(false)
                    leerClientes(enFondo = true)
                }
                return
            } catch (t: Throwable) {
                // Sin hilo (no debería): como en la v536, aquí mismo.
                enCola.set(false)
                Traza.anota("AvisosNativos.enFondo", t)
            }
        }
        leerClientes(enFondo = false)
    }

    /** Lo de siempre (la v536 entera): reprograma con la cartera de ahora y avisa el traspaso. */
    private fun leerClientes(enFondo: Boolean) {
        val app = contexto ?: return
        val t0 = System.nanoTime()
        var traspaso = false
        synchronized(this) {
            reprogramar(app)
            val e = calcularEstado()
            traspaso = e.aCargo && !ultimoACargo
            ultimoACargo = e.aCargo
        }
        val ms = (System.nanoTime() - t0) / 1_000_000L
        msLectura = ms
        if (ms > msLecturaMax) msLecturaMax = ms
        lecturas++
        if (enFondo) lecturasEnFondo++
        // Fuera del candado: emitir despierta al WebView. Desde el hilo de los avisos, en el
        // principal, como hasta la v536.
        if (traspaso) {
            fun avisar() {
                val r = AvisosPlugin.emitirTomados()
                if (r != Traza.ENVIADO) Traza.anota("AvisosNativos.traspaso", "avisosTomados: $r (JS cancelará en su próximo programar)")
            }
            if (enFondo) android.os.Handler(android.os.Looper.getMainLooper()).post { avisar() } else avisar()
        }
    }

    // v537 · El hilo de los avisos (Gala.CAMBIOS_EN_FONDO) y su medición (Ajustes → Permisos).
    private val hilo = java.util.concurrent.Executors.newSingleThreadExecutor(java.util.concurrent.ThreadFactory { r ->
        Thread(r, "AvisosNativos").apply { isDaemon = true; priority = Thread.MIN_PRIORITY }
    })
    private val enCola = java.util.concurrent.atomic.AtomicBoolean(false)
    @Volatile private var lecturas = 0
    @Volatile private var lecturasEnFondo = 0
    @Volatile private var saltadas = 0
    @Volatile private var msLectura = 0L
    @Volatile private var msLecturaMax = 0L

    /** v537 · Para «Lectura de clientes» en Permisos: cuánto tardan los avisos con cada lectura y dónde. */
    fun resumenLectura(): JSObject = JSObject().apply {
        put("enFondo", Gala.CAMBIOS_EN_FONDO)
        put("lecturas", lecturas)
        put("enHilo", lecturasEnFondo)
        put("saltadas", saltadas)
        put("ms", msLectura)
        put("msMax", msLecturaMax)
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
        ultimas = decisiones.associateBy { it.id }
        ultimaVezMs = System.currentTimeMillis()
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

    // ── Para Ajustes → Permisos ─────────────────────────────────────

    /**
     * Quién tiene los avisos y, por aviso, si está encendido, a qué hora
     * lo tiene programado Kotlin (si lo tiene) y lo último que decidió.
     * Lo pinta _ajAvisosTexto() en index.html; viaja en el diagnóstico de
     * FirebaseNativeBridge.
     */
    fun resumen(): JSObject {
        val o = JSObject()
        val e = calcularEstado()
        o.put("activo", ACTIVO)
        o.put("aCargo", e.aCargo)
        o.put("motivo", e.motivo)
        o.put("ultimaVezMs", ultimaVezMs)
        val ctx = contexto
        val lista = JSONArray()
        for (id in IDS) {
            val a = JSObject()
            a.put("id", id)
            a.put("nombre", if (id == AvisosContrato.ID_MANANA) "8:00" else "20:00")
            val d = ultimas[id]
            a.put("ultimaAccion", d?.accion ?: "")
            a.put("ultimoMotivo", d?.motivo ?: "")
            if (ctx != null) {
                val p = prefs(ctx)
                a.put("encendido", p.getBoolean(if (id == AvisosContrato.ID_MANANA) CLAVE_MANANA else CLAVE_NOCHE, false))
                val at = p.getLong(claveHora(id), 0L)
                a.put("horaMs", at)
                a.put("hora", if (at > 0L) AvisosContrato.horaATexto(GregorianCalendar().apply { timeInMillis = at }) else "")
            }
            lista.put(a)
        }
        o.put("avisos", lista)
        return o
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
