package mx.controla.convau

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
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
import org.json.JSONObject
import java.util.GregorianCalendar
import java.util.concurrent.Executors

/**
 * ═══════════════════════════════════════════════════════════════════
 * AvisosCompromisos — el aviso de cada compromiso, desde Kotlin (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Hasta la v417 los programaba compromisos.js (reprogramarAvisos, con
 * LocalNotifications) en cada cambio de /compromisos que veía el
 * WebView. Ahora los programa Kotlin con AlarmManager —el mismo
 * mecanismo que AvisosNativos para los de las 8:00 y las 20:00— con los
 * compromisos y la cartera que lee el lado nativo, en cada lectura
 * nueva de cualquiera de los dos.
 *
 * QUÉ SE PROGRAMA lo decide PendientesContrato.avisos(), el port de
 * reprogramarAvisos comprobado contra el JS real
 * (espejo-pendientes.mjs y, en el teléfono, el espejo «Avisos de
 * compromisos»). Lo mismo que JS: el mismo id (_idAviso, desde 10000),
 * la misma hora (sin hora, a las 8:00; lo que ya pasó no se programa),
 * el mismo título y texto, el mismo grupo ('convau-pendientes'), el
 * mismo canal (el «default» de LocalNotifications, donde caían los de
 * JS), el mismo ícono y, al tocarlo, el mismo destino: el panel del día
 * en el detalle de ese pendiente (PendientesDirectos.alTocarAviso, por el
 * Intent del MainActivity, con las banderas de LocalNotifications).
 * La alarma la recibe AvisoAlarma (con otra acción que la de los
 * avisos del día): no hace falta otro receptor en el manifest.
 *
 * ─────────────────────────────────────────────────────────────────
 * UN SOLO DUEÑO A LA VEZ: NI DOBLE NI MUDO
 * ─────────────────────────────────────────────────────────────────
 * JS pregunta ANTES de programar (Campana.configurarAvisos, que de paso
 * le pasa el interruptor de Ajustes → Avisos):
 *
 *   · Kotlin los tiene (leyó compromisos y cartera en este arranque y
 *     ya conoce el interruptor): contesta {activo:true} y JS solo
 *     cancela los suyos.
 *   · No los tiene: contesta {activo:false} y CANCELA LOS SUYOS en ese
 *     momento, porque JS va a programar. Así no quedan alarmas de un
 *     arranque anterior sonando junto con las de JS.
 *   · Cuando Kotlin los TOMA (sus primeros datos después de haber dicho
 *     que no), programa los suyos y emite 'avisosCompromisosTomados':
 *     JS cancela los suyos. Si JS no oye (SIN_OYENTE, a la Traza), su
 *     siguiente reprogramarAvisos pregunta y cancela.
 *
 * El traspaso deja dos huecos de milisegundos y ninguno de horas: de JS a
 * Kotlin, las dos alarmas conviven lo que tarda el evento; de Kotlin a
 * JS, un aviso cuya hora cayera justo entre la respuesta y el schedule
 * de JS no sonaría. Si JS nunca pregunta (un JS viejo), Kotlin nunca los
 * toma: no sabe el interruptor.
 *
 * Interruptor de Ajustes en «no», o sin permiso de notificaciones: se
 * cancela todo lo de Kotlin (silencio de verdad, como en JS). Tras
 * reiniciar el teléfono, AvisosReinicio vuelve a programar los que sigan
 * en el futuro (restaurar).
 *
 * Interruptor: ACTIVO. En false Kotlin no los toma nunca, cancela lo
 * suyo en cuanto JS pregunta y JS programa como en la v417.
 */
object AvisosCompromisos {

    const val ACTIVO = true

    const val ACCION = "mx.controla.convau.AVISO_COMPROMISO"
    const val EXTRA_ID = "id"
    const val EXTRA_HORA = "horaMs"
    const val EXTRA_TITULO = "titulo"
    const val EXTRA_TEXTO = "texto"
    const val EXTRA_CLAVE = "cmpKey"

    /** Lo que lleva el Intent del MainActivity al tocar el aviso (PendientesDirectos.alTocarAviso). */
    const val EXTRA_TOQUE = "convau.cmpKey"

    private const val PREFS = "convau_avisos_compromisos"
    /** La misma clave que el localStorage de JS (Ajustes → Avisos). */
    private const val CLAVE_ENCENDIDO = "aviso:compromisos"
    private const val CLAVE_PROGRAMADOS = "programados"

    /** compromisos.js — AVISO_GRUPO. */
    private const val GRUPO = "convau-pendientes"

    /** El canal de LocalNotifications de Capacitor (DEFAULT_NOTIFICATION_CHANNEL_ID). */
    private const val CANAL = "default"
    private const val CANAL_NOMBRE = "Default"

    /**
     * La notificación sale con ETIQUETA además del id: el cancel(id) de
     * LocalNotifications (JS limpiando lo suyo) quita de la barra la
     * notificación con ese id y SIN etiqueta. Con ella, la de Kotlin no
     * se va de paso.
     */
    private const val ETIQUETA = "convau_pendientes"

    @Volatile private var contexto: Context? = null
    /** Lo último que supo JS: si Kotlin los tiene. Para avisar el traspaso una vez. */
    @Volatile private var ultimoACargo = false

    private val hilo = Executors.newSingleThreadExecutor(java.util.concurrent.ThreadFactory { r ->
        Thread(r, "AvisosCompromisos").apply { isDaemon = true; priority = Thread.MIN_PRIORITY }
    })

    // Para Ajustes → Permisos.
    @Volatile private var ultimaVezMs = 0L
    @Volatile private var ultimaDecision = ""
    @Volatile private var publicados = 0
    @Volatile private var sinPublicar = 0
    @Volatile private var ultimoSinPublicar = ""

    /** Un aviso programado: lo que hace falta para publicarlo y para restaurarlo tras un reinicio. */
    private data class Prog(val horaMs: Long, val titulo: String, val texto: String, val clave: String)

    class Estado(val aCargo: Boolean, val motivo: String)

    private fun prefs(ctx: Context): SharedPreferences = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun hayDatos(): Boolean =
        FirebaseNativeBridge.nodo("compromisos") != null && FirebaseNativeBridge.clientesCrudosParaEspejo() != null

    fun estado(ctx: Context): Estado {
        val m = PendientesContrato.motivoAvisosSinKotlin(ACTIVO, prefs(ctx).contains(CLAVE_ENCENDIDO), hayDatos())
        return Estado(m == null, m ?: "")
    }

    // ── Entradas ────────────────────────────────────────────────────

    /** CampanaPlugin.load (por PendientesDirectos.iniciar). */
    fun iniciar(ctx: Context) {
        contexto = ctx.applicationContext
        FirebaseNativeBridge.alCambiarNodo("compromisos", "avisosCompromisos") { reprogramarLuego() }
        FirebaseNativeBridge.alCambiarNodo("clientes", "avisosCompromisos") { reprogramarLuego() }
        reprogramarLuego()
    }

    /**
     * Campana.configurarAvisos({encendido}): JS pregunta ANTES de
     * programar. Guarda el interruptor y contesta si Kotlin los tiene.
     * Si no los tiene, cancela lo suyo: los va a programar JS.
     */
    fun configurar(ctx: Context, encendido: Boolean): Estado {
        val app = ctx.applicationContext
        contexto = app
        if (ACTIVO) prefs(app).edit().putBoolean(CLAVE_ENCENDIDO, encendido).commit()
        val e = estado(app)
        ultimoACargo = e.aCargo
        hilo.execute {
            try {
                if (e.aCargo) reprogramar(app)
                else cancelarTodos(app, "los programa JS: " + e.motivo)
            } catch (err: Throwable) {
                Traza.anota("AvisosCompromisos.configurar", err)
            }
        }
        return e
    }

    private fun reprogramarLuego() {
        val app = contexto ?: return
        hilo.execute {
            try {
                reprogramar(app)
            } catch (err: Throwable) {
                Traza.anota("AvisosCompromisos.reprogramar", err)
            }
            // El traspaso: si ahora los tiene y JS creía que no, que cancele los suyos.
            val e = estado(app)
            val traspaso = e.aCargo && !ultimoACargo
            ultimoACargo = e.aCargo
            if (traspaso) {
                ShellNav.enPrincipal {
                    val r = CampanaPlugin.emitirEvento("avisosCompromisosTomados", JSObject())
                    if (r != Traza.ENVIADO) Traza.anota("AvisosCompromisos.traspaso", "avisosCompromisosTomados: $r (JS cancelará al volver a preguntar)")
                }
            }
        }
    }

    // ── Programar y cancelar ────────────────────────────────────────

    /**
     * Vuelve a decidir todos los avisos con los datos nativos de AHORA:
     * cancela los que sobran y programa los nuevos o cambiados (mismo id =
     * la misma alarma, se reemplaza). Sin los datos o sin el interruptor
     * no toca nada: eso lo decide la pregunta de JS.
     */
    @Synchronized
    fun reprogramar(ctx: Context) {
        if (!ACTIVO) return
        ultimaVezMs = System.currentTimeMillis()
        val e = estado(ctx)
        if (!e.aCargo) {
            ultimaDecision = "sin tocar: " + e.motivo
            return
        }
        val p = prefs(ctx)
        if (!p.getBoolean(CLAVE_ENCENDIDO, false)) {
            cancelarTodos(ctx, "apagado en Ajustes → Avisos")
            return
        }
        if (!permiso(ctx)) {
            cancelarTodos(ctx, "sin permiso de notificaciones")
            return
        }
        val lectura = FirebaseNativeBridge.nodo("compromisos") ?: return
        val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return
        val ahora = System.currentTimeMillis()
        val r = PendientesContrato.avisos(lectura.valor, crudos, ahora)
        val arbol = r.arbol as? Map<*, *>
        if (arbol == null) {
            ultimaDecision = "sin tocar: " + (r.incierto ?: "no se pudo armar")
            return
        }
        val deben = LinkedHashMap<Int, Prog>()
        for ((_, v) in arbol) {
            val a = v as? Map<*, *> ?: continue
            val id = (a["id"] as? Number)?.toInt() ?: continue
            // Fecha inválida (at null): LocalNotifications tampoco la programaba.
            val at = (a["at"] as? Number)?.toLong() ?: continue
            if (at <= ahora) continue
            deben[id] = Prog(at, FichaContrato.texto(a["title"]), FichaContrato.texto(a["body"]), FichaContrato.texto(a["cmpKey"]))
        }
        val antes = leerProgramados(p)
        for (id in antes.keys) if (!deben.containsKey(id)) cancelar(ctx, id)
        for ((id, x) in deben) {
            if (antes[id] == x) continue
            try {
                programar(ctx, id, x)
            } catch (err: Throwable) {
                Traza.anota("AvisosCompromisos.programar.$id", err)
            }
        }
        guardarProgramados(p, deben)
        ultimaDecision = "programados " + deben.size
    }

    private fun permiso(ctx: Context): Boolean {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return false
        return NotificationManagerCompat.from(ctx).areNotificationsEnabled()
    }

    private fun intentAlarma(ctx: Context, id: Int): Intent =
        Intent(ctx, AvisoAlarma::class.java).setAction(ACCION).putExtra(EXTRA_ID, id)

    private fun programar(ctx: Context, id: Int, x: Prog) {
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
        if (am == null) {
            Traza.anota("AvisosCompromisos.programar", "sin AlarmManager")
            return
        }
        val pi = PendingIntent.getBroadcast(
            ctx, id,
            intentAlarma(ctx, id)
                .putExtra(EXTRA_HORA, x.horaMs).putExtra(EXTRA_TITULO, x.titulo)
                .putExtra(EXTRA_TEXTO, x.texto).putExtra(EXTRA_CLAVE, x.clave),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        // setExactIfPossible de LocalNotifications con allowWhileIdle.
        val exacta = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
        if (exacta) {
            try {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, x.horaMs, pi)
                return
            } catch (e: SecurityException) {
                Traza.anota("AvisosCompromisos.programar", e)
            }
        }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, x.horaMs, pi)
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
    }

    @Synchronized
    private fun cancelarTodos(ctx: Context, motivo: String) {
        val p = prefs(ctx)
        val antes = leerProgramados(p)
        for (id in antes.keys) {
            try { cancelar(ctx, id) } catch (err: Throwable) { Traza.anota("AvisosCompromisos.cancelar.$id", err) }
        }
        guardarProgramados(p, emptyMap())
        ultimaDecision = "cancelados: $motivo"
    }

    private fun leerProgramados(p: SharedPreferences): Map<Int, Prog> {
        val out = LinkedHashMap<Int, Prog>()
        try {
            val o = JSONObject(p.getString(CLAVE_PROGRAMADOS, null) ?: return out)
            val it = o.keys()
            while (it.hasNext()) {
                val k = it.next()
                val x = o.optJSONObject(k) ?: continue
                val id = k.toIntOrNull() ?: continue
                out[id] = Prog(x.optLong("horaMs"), x.optString("titulo"), x.optString("texto"), x.optString("clave"))
            }
        } catch (err: Throwable) {
            Traza.anota("AvisosCompromisos.leer", err)
        }
        return out
    }

    private fun guardarProgramados(p: SharedPreferences, m: Map<Int, Prog>) {
        val o = JSONObject()
        for ((id, x) in m) {
            val j = JSONObject()
            j.put("horaMs", x.horaMs)
            j.put("titulo", x.titulo)
            j.put("texto", x.texto)
            j.put("clave", x.clave)
            o.put(id.toString(), j)
        }
        p.edit().putString(CLAVE_PROGRAMADOS, o.toString()).apply()
    }

    // ── Al sonar ────────────────────────────────────────────────────

    /**
     * La alarma sonó (AvisoAlarma). Se olvida (ya pasó) y se publica si
     * el interruptor sigue encendido y hay permiso. Puede llegar con la
     * app cerrada: todo sale del Intent.
     */
    @Synchronized
    fun publicar(ctx: Context, intent: Intent) {
        val app = ctx.applicationContext
        val id = intent.getIntExtra(EXTRA_ID, 0)
        val horaMs = intent.getLongExtra(EXTRA_HORA, 0L)
        val p = prefs(app)
        val programados = leerProgramados(p)
        if (programados[id]?.horaMs == horaMs) guardarProgramados(p, programados.filterKeys { it != id })

        fun noSale(por: String) {
            sinPublicar++
            ultimoSinPublicar = "aviso $id: $por"
            Traza.anota("AvisosCompromisos.publicar", "aviso $id sin publicar: $por")
        }
        if (!ACTIVO) return noSale("AvisosCompromisos.ACTIVO apagado")
        if (id < 10000) return noSale("id fuera de los de compromisos")
        if (!p.getBoolean(CLAVE_ENCENDIDO, false)) return noSale("apagado en Ajustes → Avisos")
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(app, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return noSale("Android no dio el permiso de notificaciones")
        val nm = NotificationManagerCompat.from(app)
        if (!nm.areNotificationsEnabled()) return noSale("notificaciones de la app apagadas en Android")
        // v558 · Con «Ocultar datos sensibles», sin el cliente ni su dinero: también sale en la pantalla bloqueada.
        val oculto = GalaEstado.privado(app)
        val titulo = if (oculto) Privado.AVISO_TITULO else intent.getStringExtra(EXTRA_TITULO) ?: "Cliente"
        val texto = if (oculto) Privado.AVISO_TEXTO else intent.getStringExtra(EXTRA_TEXTO) ?: ""
        val clave = intent.getStringExtra(EXTRA_CLAVE) ?: ""
        crearCanal(app)
        // Al tocarla: el MainActivity con las banderas de LocalNotifications
        // (SINGLE_TOP | CLEAR_TOP) y la clave del pendiente; CampanaPlugin
        // la recoge y abre el panel en su detalle.
        val base = app.packageManager.getLaunchIntentForPackage(app.packageName)
        val alTocar = base?.component?.let { comp ->
            val abrir = Intent().setComponent(comp)
                .setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
                .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                .putExtra(EXTRA_TOQUE, clave)
            PendingIntent.getActivity(app, id, abrir, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }
        // Como buildNotification de LocalNotifications: mismo ícono (la app
        // no le configuró uno), prioridad, grupo, visibilidad y sonido.
        val n = NotificationCompat.Builder(app, CANAL)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(titulo)
            .setContentText(texto)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setGroup(GRUPO)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setOnlyAlertOnce(true)
            .setDefaults(Notification.DEFAULT_ALL)
            .setContentIntent(alTocar)
            .build()
        try {
            nm.notify(ETIQUETA, id, n)
            publicados++
        } catch (e: SecurityException) {
            noSale("SecurityException: " + (e.message ?: ""))
        }
    }

    /** El canal «default» como lo crea LocalNotifications, si todavía no existe. */
    private fun crearCanal(ctx: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
        if (nm.getNotificationChannel(CANAL) != null) return
        val canal = NotificationChannel(CANAL, CANAL_NOMBRE, NotificationManager.IMPORTANCE_DEFAULT)
        canal.description = CANAL_NOMBRE
        nm.createNotificationChannel(canal)
    }

    // ── Tras reiniciar ──────────────────────────────────────────────

    /**
     * BOOT_COMPLETED (AvisosReinicio). Vuelven los que sigan en el futuro,
     * con su hora y su texto; los que pasaron con el teléfono apagado se
     * olvidan. Con la próxima lectura de Firebase se recalcula todo.
     */
    @Synchronized
    fun restaurar(ctx: Context) {
        if (!ACTIVO) return
        val app = ctx.applicationContext
        val p = prefs(app)
        if (!p.getBoolean(CLAVE_ENCENDIDO, false)) return
        val ahora = System.currentTimeMillis()
        val quedan = LinkedHashMap<Int, Prog>()
        for ((id, x) in leerProgramados(p)) {
            if (x.horaMs <= ahora) continue
            try {
                programar(app, id, x)
                quedan[id] = x
            } catch (err: Throwable) {
                Traza.anota("AvisosCompromisos.restaurar.$id", err)
            }
        }
        guardarProgramados(p, quedan)
    }

    // ── Para Ajustes → Permisos ─────────────────────────────────────

    fun resumen(): JSObject {
        val o = JSObject()
        o.put("activo", ACTIVO)
        val ctx = contexto
        if (ctx == null) {
            o.put("aCargo", false)
            o.put("motivo", "el plugin aún no carga")
            return o
        }
        val e = estado(ctx)
        o.put("aCargo", e.aCargo)
        o.put("motivo", e.motivo)
        val p = prefs(ctx)
        if (p.contains(CLAVE_ENCENDIDO)) o.put("encendido", p.getBoolean(CLAVE_ENCENDIDO, false))
        val programados = leerProgramados(p)
        o.put("programados", programados.size)
        val proximo = programados.values.minByOrNull { it.horaMs }
        o.put("proximo", if (proximo != null) AvisosContrato.horaATexto(GregorianCalendar().apply { timeInMillis = proximo.horaMs }) else "")
        o.put("ultimaVezMs", ultimaVezMs)
        o.put("ultimaDecision", ultimaDecision)
        o.put("publicados", publicados)
        o.put("sinPublicar", sinPublicar)
        o.put("ultimoSinPublicar", ultimoSinPublicar)
        return o
    }
}
