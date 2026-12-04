package mx.controla.convau

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

/**
 * ═══════════════════════════════════════════════════════════════════
 * ActualizarApp — la app se actualiza sola (v535, Gala.ACTUALIZAR)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (4-dic): «que la misma aplicación se actualice cuando haya una nueva
 * versión sin tener que estar descargando y descargando el APK»; «sin que la
 * app mande notificación».
 *
 *   1. revisar   Hoy la llama al abrir y al volver (como mucho cada 30 min,
 *                Actualizacion.tocaRevisar). Pide a app-version de Firebase el
 *                último APK con el token de la sesión nativa del gestor.
 *                v540 · Al abrir la app otra vez (MainActivity nueva: lo avisa
 *                ArranqueNativo.alCrearMain con alAbrirLaApp) pregunta sin
 *                esperar los 30 min, aunque el proceso siguiera vivo
 *                (Gala.REVISAR_AL_ABRIR).
 *   2. bajar     Si es más nuevo que el instalado (versionCode = corrida del CI),
 *                lo baja en su hilo a filesDir/actualizacion, calculando la
 *                huella SHA-256 mientras baja. Si no es la publicada, no se usa.
 *   3. renglón   Hoy enseña Actualizacion.renglon(estado): «Versión nueva v535
 *                lista · Actualizar». Ninguna notificación.
 *   4. instalar  Al tocarlo: si Android todavía no deja instalar a Convenios, abre
 *                «Permitir de esta fuente» y al volver sigue sola. Si ya deja, se
 *                escribe el APK en una sesión de PackageInstaller (volviendo a
 *                comprobar la huella) y Android lo pone encima. En Android 12 o
 *                más (UPDATE_PACKAGES_WITHOUT_USER_ACTION) puede ya no preguntar.
 *
 * Lo que se decide (si es nueva, cuándo preguntar, los textos) está en
 * Actualizacion (nucleo, JUnit). Los permisos los declara build-apk.yml
 * («Declarar el permiso de instalar la versión nueva»). Nunca lanza.
 */
object ActualizarApp {

    private const val ACCION = "mx.controla.convau.ACTUALIZACION_INSTALADOR"
    private const val CARPETA = "actualizacion"
    private const val AVISAR_CADA_MS = 400L
    /** Si el token o la red nunca contestan, a los 60 s se puede volver a preguntar. */
    private const val REVISION_COLGADA_MS = 60_000L
    /** Hoy al frente y el instalador sin contestar: a los 8 s se da por no terminada. */
    private const val SIN_RESPUESTA_MS = 8_000L

    @Volatile var estado: Actualizacion.Estado = Actualizacion.Estado.Nada
        private set

    /** Hoy pone aquí cómo repintar su renglón (y lo quita al irse). Corre en el hilo principal. */
    @Volatile var alCambiar: (() -> Unit)? = null

    @Volatile private var ultimaMs = 0L
    @Volatile private var ultimaFallo = false
    /**
     * v540 · La app se abrió otra vez y todavía no se pregunta (el proceso que nace cuenta como
     * abrirla). Se apaga con una respuesta o con un fallo que cuenta: si la sesión todavía no está
     * lista, sigue prendido para la siguiente vez que se vea Hoy.
     */
    @Volatile private var abrioLaApp = true
    @Volatile private var ultima = ""
    @Volatile private var revisandoDesde = 0L
    /** Cuándo se le pasó el APK al instalador (elapsedRealtime). */
    @Volatile private var instalandoDesde = 0L
    /** Se tocó «reintentar» tras una descarga fallida: la siguiente revisión baja aunque sea la misma. */
    @Volatile private var reintentar = false
    @Volatile private var receptor: BroadcastReceiver? = null

    private val principal = Handler(Looper.getMainLooper())
    private val hilo = Executors.newSingleThreadExecutor()

    private fun poner(e: Actualizacion.Estado) {
        estado = e
        principal.post {
            try { alCambiar?.invoke() } catch (t: Throwable) { Traza.anota("ActualizarApp.alCambiar", t) }
        }
    }

    private fun versionDe(e: Actualizacion.Estado): Actualizacion.Version? = when (e) {
        is Actualizacion.Estado.Nada -> null
        is Actualizacion.Estado.Bajando -> e.v
        is Actualizacion.Estado.Lista -> e.v
        is Actualizacion.Estado.Permiso -> e.v
        is Actualizacion.Estado.Instalando -> e.v
        is Actualizacion.Estado.Fallo -> e.v
    }

    /** El versionCode y el versionName instalados; (0, "") si no se pudieron leer. */
    fun instalado(ctx: Context): Pair<Long, String> = try {
        val pi = ctx.packageManager.getPackageInfo(ctx.packageName, 0)
        val codigo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) pi.longVersionCode
            else @Suppress("DEPRECATION") pi.versionCode.toLong()
        codigo to (pi.versionName ?: "")
    } catch (t: Throwable) {
        Traza.anota("ActualizarApp.instalado", t)
        0L to ""
    }

    /** La línea del diagnóstico (Ajustes → Permisos, junto al arranque). */
    fun lineaDiagnostico(ctx: Context): String {
        if (!Gala.ACTUALIZAR) return "apagada (Gala.ACTUALIZAR)"
        val (codigo, nombre) = instalado(ctx)
        return Actualizacion.lineaDiagnostico(codigo, nombre, ultima, estado)
    }

    private fun hora(ms: Long): String = SimpleDateFormat("HH:mm", Locale.US).format(Date(ms))

    /**
     * v540 · ArranqueNativo, al nacer una MainActivity (abrir la app otra vez; la recreada por
     * configuración no cuenta): la siguiente revisión de Hoy no espera los 30 min.
     */
    fun alAbrirLaApp() {
        abrioLaApp = true
    }

    // ── 1. Revisar ──────────────────────────────────────────────────

    /** Hoy, al abrir y al volver. `forzar` = sin esperar los 30 min (el gestor tocó reintentar). */
    fun revisar(act: Activity, forzar: Boolean = false) {
        if (!Gala.ACTUALIZAR) return
        try {
            val ctx = act.applicationContext
            val e = estado
            // Volvió de «Permitir de esta fuente» con el permiso: la instalación sigue sola.
            if (e is Actualizacion.Estado.Permiso && puedeInstalar(ctx)) {
                instalar(act)
                return
            }
            val ahora = SystemClock.elapsedRealtime()
            // Hoy volvió al frente con «Instalando…». Si se aceptó, Android cierra la app en unos
            // segundos para poner la nueva; si se salió de su pantalla con Inicio, el instalador
            // no contesta. A los 8 s sin respuesta, el renglón vuelve a «Actualizar».
            if (e is Actualizacion.Estado.Instalando && instalandoDesde != 0L && ahora - instalandoDesde > 3_000L) {
                principal.postDelayed({
                    if (estado === e) poner(Actualizacion.Estado.Lista(e.v, "No se terminó la instalación de " + Actualizacion.nombre(e.v)))
                }, SIN_RESPUESTA_MS)
                return
            }
            if (revisandoDesde != 0L && ahora - revisandoDesde < REVISION_COLGADA_MS) return
            val alAbrir = Gala.REVISAR_AL_ABRIR && abrioLaApp
            if (!forzar && !Actualizacion.tocaRevisar(System.currentTimeMillis(), ultimaMs, ultimaFallo, e, alAbrir)) return
            revisandoDesde = ahora
            FirebaseNativeBridge.tokenDeSesion { token, porque ->
                if (token == null) {
                    // Al arrancar, Hoy puede abrir antes que la sesión nativa: no cuenta como revisión
                    // fallida y se vuelve a intentar al volver a Hoy, sin esperar los 5 min.
                    noSePudoRevisar("sin la sesión para preguntar: " + (porque ?: "sin detalle"), contar = false)
                    return@tokenDeSesion
                }
                hilo.execute { preguntar(ctx, token) }
            }
        } catch (t: Throwable) {
            Traza.anota("ActualizarApp.revisar", t)
            noSePudoRevisar(t.javaClass.simpleName + ": " + (t.message ?: ""))
        }
    }

    private fun noSePudoRevisar(porque: String, contar: Boolean = true) {
        val ahora = System.currentTimeMillis()
        if (contar) {
            ultimaMs = ahora
            ultimaFallo = true
            abrioLaApp = false
        }
        revisandoDesde = 0L
        ultima = "revisada " + hora(ahora) + " · no se pudo: " + porque
        // Si el gestor había tocado reintentar, se le dice en el renglón; si no, el
        // renglón se queda como estaba (el diagnóstico lo cuenta).
        val e = estado
        if (reintentar && e is Actualizacion.Estado.Bajando) {
            reintentar = false
            poner(Actualizacion.Estado.Fallo(e.v, "bajar", porque))
        }
    }

    /** En el hilo de trabajo: pregunta a app-version. */
    private fun preguntar(ctx: Context, token: String) {
        val (codigo, nombre) = instalado(ctx)
        if (codigo <= 0L) {
            noSePudoRevisar("no se pudo leer la versión instalada")
            return
        }
        var con: HttpURLConnection? = null
        try {
            con = (URL(ServidorFunciones.SITIO_FIREBASE + "/" + Actualizacion.FUNCION).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 10_000
                readTimeout = 15_000
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Accept", "application/json")
            }
            val http = con.responseCode
            val flujo = if (http in 200..299) con.inputStream else con.errorStream
            val cuerpo = flujo?.use { it.readBytes().toString(Charsets.UTF_8) } ?: ""
            val (v, porque) = Actualizacion.leer(JsonPuro.leerONulo(cuerpo))
            if (v == null) {
                noSePudoRevisar("$porque · HTTP $http")
                return
            }
            alSaber(ctx, v, codigo)
        } catch (t: Throwable) {
            noSePudoRevisar("sin conexión con Firebase (" + t.javaClass.simpleName + ")")
        } finally {
            con?.disconnect()
        }
    }

    /** En el hilo de trabajo: ya se sabe cuál es la última. */
    private fun alSaber(ctx: Context, v: Actualizacion.Version, instalado: Long) {
        val ahora = System.currentTimeMillis()
        ultimaMs = ahora
        ultimaFallo = false
        abrioLaApp = false
        revisandoDesde = 0L
        if (!Actualizacion.hayNueva(instalado, v)) {
            ultima = "revisada " + hora(ahora) + " · al día (la última es " + Actualizacion.nombre(v) + " · APK " + v.build + ")"
            reintentar = false
            limpiar(ctx, null)
            poner(Actualizacion.Estado.Nada)
            return
        }
        ultima = "revisada " + hora(ahora) + " · hay " + Actualizacion.nombre(v) + " (APK " + v.build + ")"
        val actual = estado
        val misma = versionDe(actual)?.build == v.build
        val seguir = misma && !reintentar && when (actual) {
            is Actualizacion.Estado.Nada -> false
            is Actualizacion.Estado.Bajando, is Actualizacion.Estado.Lista,
            is Actualizacion.Estado.Permiso, is Actualizacion.Estado.Instalando -> true
            // Una instalación fallida con el archivo bajado se reintenta al tocar; lo demás se vuelve a bajar.
            is Actualizacion.Estado.Fallo -> actual.accion == "instalar" && archivo(ctx, v).exists()
        }
        if (seguir) return
        reintentar = false
        bajar(ctx, v)
    }

    // ── 2. Bajar ────────────────────────────────────────────────────

    private fun carpeta(ctx: Context): File = File(ctx.filesDir, CARPETA).apply { mkdirs() }

    private fun archivo(ctx: Context, v: Actualizacion.Version): File = File(carpeta(ctx), "Convenios-v" + v.build + ".apk")

    /** Borra lo bajado antes, menos el de `v` (o todo, con null). */
    private fun limpiar(ctx: Context, v: Actualizacion.Version?) {
        try {
            val queda = v?.let { archivo(ctx, it).name }
            carpeta(ctx).listFiles()?.forEach { f -> if (f.name != queda) f.delete() }
        } catch (t: Throwable) {
            Traza.anota("ActualizarApp.limpiar", t)
        }
    }

    private fun hex(b: ByteArray): String = b.joinToString("") { "%02x".format(it) }

    private fun huellaDe(f: File): String = try {
        val md = MessageDigest.getInstance("SHA-256")
        f.inputStream().use { ent ->
            val buf = ByteArray(64 * 1024)
            while (true) {
                val n = ent.read(buf)
                if (n < 0) break
                md.update(buf, 0, n)
            }
        }
        hex(md.digest())
    } catch (t: Throwable) {
        Traza.anota("ActualizarApp.huellaDe", t)
        ""   // sin huella: no coincide con ninguna y se vuelve a bajar
    }

    private fun megas(b: Long): String = String.format(Locale.US, "%.1f", b / 1_048_576.0)

    /** En el hilo de trabajo. */
    private fun bajar(ctx: Context, v: Actualizacion.Version) {
        limpiar(ctx, v)
        val final = archivo(ctx, v)
        // Ya estaba bajado (la app se cerró antes de instalar): si es el publicado, listo.
        if (final.exists() && Actualizacion.mismaHuella(huellaDe(final), v.sha256)) {
            poner(Actualizacion.Estado.Lista(v))
            return
        }
        final.delete()
        val parte = File(carpeta(ctx), final.name + ".parte")
        poner(Actualizacion.Estado.Bajando(v, 0L))
        var con: HttpURLConnection? = null
        var bajado = 0L
        try {
            con = (URL(v.url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 15_000
                readTimeout = 30_000
                instanceFollowRedirects = true
            }
            val http = con.responseCode
            if (http !in 200..299) {
                // El enlace vence en minutos: la siguiente revisión trae uno nuevo.
                ultimaMs = 0L
                poner(Actualizacion.Estado.Fallo(v, "bajar", "HTTP $http"))
                return
            }
            val md = MessageDigest.getInstance("SHA-256")
            var avisado = 0L
            con.inputStream.use { ent ->
                parte.outputStream().use { sal ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val n = ent.read(buf)
                        if (n < 0) break
                        sal.write(buf, 0, n)
                        md.update(buf, 0, n)
                        bajado += n
                        val t = SystemClock.elapsedRealtime()
                        if (t - avisado >= AVISAR_CADA_MS) {
                            avisado = t
                            poner(Actualizacion.Estado.Bajando(v, bajado))
                        }
                    }
                }
            }
            val sha = hex(md.digest())
            if (!Actualizacion.mismaHuella(sha, v.sha256)) {
                parte.delete()
                ultimaMs = 0L
                poner(Actualizacion.Estado.Fallo(v, "bajar", "la huella no coincide: llegó incompleto o dañado, " + megas(bajado) + " MB"))
                return
            }
            if (!parte.renameTo(final)) {
                parte.delete()
                poner(Actualizacion.Estado.Fallo(v, "bajar", "no se pudo guardar el archivo"))
                return
            }
            poner(Actualizacion.Estado.Lista(v))
        } catch (t: Throwable) {
            parte.delete()
            ultimaMs = 0L
            poner(Actualizacion.Estado.Fallo(v, "bajar", "se cortó a los " + megas(bajado) + " MB, " + t.javaClass.simpleName))
        } finally {
            con?.disconnect()
        }
    }

    // ── 3. Tocar el renglón ─────────────────────────────────────────

    fun tocar(act: Activity) {
        if (!Gala.ACTUALIZAR) return
        try {
            when (val e = estado) {
                is Actualizacion.Estado.Nada, is Actualizacion.Estado.Bajando, is Actualizacion.Estado.Instalando -> {}
                is Actualizacion.Estado.Lista -> instalar(act)
                is Actualizacion.Estado.Permiso -> abrirPermiso(act, e.v)
                is Actualizacion.Estado.Fallo ->
                    if (e.accion == "instalar" && archivo(act.applicationContext, e.v).exists()) instalar(act)
                    else reBajar(act, e.v)
            }
        } catch (t: Throwable) {
            Traza.anota("ActualizarApp.tocar", t)
        }
    }

    /** Vuelve a pedir el enlace (vence en minutos) y a bajar. */
    private fun reBajar(act: Activity, v: Actualizacion.Version) {
        reintentar = true
        poner(Actualizacion.Estado.Bajando(v, 0L))
        revisar(act, forzar = true)
    }

    // ── 4. Instalar ─────────────────────────────────────────────────

    private fun puedeInstalar(ctx: Context): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.O || ctx.packageManager.canRequestPackageInstalls()

    private fun abrirPermiso(act: Activity, v: Actualizacion.Version) {
        poner(Actualizacion.Estado.Permiso(v))
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        try {
            act.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.packageName)))
        } catch (t: Throwable) {
            try {
                act.startActivity(Intent(Settings.ACTION_SECURITY_SETTINGS))
            } catch (t2: Throwable) {
                Traza.anota("ActualizarApp.abrirPermiso", t2)
                poner(Actualizacion.Estado.Fallo(v, "instalar", "no se pudo abrir «Permitir de esta fuente»: " + t.javaClass.simpleName))
            }
        }
    }

    private fun instalar(act: Activity) {
        val ctx = act.applicationContext
        val v = versionDe(estado) ?: return
        val apk = archivo(ctx, v)
        if (!apk.exists()) {
            reBajar(act, v)
            return
        }
        if (!puedeInstalar(ctx)) {
            abrirPermiso(act, v)
            return
        }
        instalandoDesde = SystemClock.elapsedRealtime()
        poner(Actualizacion.Estado.Instalando(v))
        if (!escucharInstalador(ctx)) {
            poner(Actualizacion.Estado.Fallo(v, "instalar", "no se pudo escuchar al instalador de Android"))
            return
        }
        hilo.execute {
            try {
                val pi = ctx.packageManager.packageInstaller
                val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
                params.setAppPackageName(ctx.packageName)
                params.setSize(apk.length())
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
                }
                val id = pi.createSession(params)
                pi.openSession(id).use { sesion ->
                    // Se vuelve a comprobar la huella al copiar: lo que se instala es lo publicado.
                    val md = MessageDigest.getInstance("SHA-256")
                    sesion.openWrite("convenios.apk", 0, apk.length()).use { sal ->
                        apk.inputStream().use { ent ->
                            val buf = ByteArray(64 * 1024)
                            while (true) {
                                val n = ent.read(buf)
                                if (n < 0) break
                                sal.write(buf, 0, n)
                                md.update(buf, 0, n)
                            }
                        }
                        sesion.fsync(sal)
                    }
                    if (!Actualizacion.mismaHuella(hex(md.digest()), v.sha256)) {
                        sesion.abandon()
                        apk.delete()
                        poner(Actualizacion.Estado.Fallo(v, "comprobar", "el archivo guardado ya no es el que se bajó"))
                        return@execute
                    }
                    val intent = Intent(ACCION).setPackage(ctx.packageName)
                    val banderas = PendingIntent.FLAG_UPDATE_CURRENT or
                        (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
                    sesion.commit(PendingIntent.getBroadcast(ctx, id, intent, banderas).intentSender)
                }
            } catch (t: Throwable) {
                Traza.anota("ActualizarApp.instalar", t)
                poner(Actualizacion.Estado.Fallo(v, "instalar", t.javaClass.simpleName + (t.message?.let { ": " + it.take(80) } ?: "")))
            }
        }
    }

    /** El receptor de lo que contesta el instalador. No exportado: solo le llega lo de la propia app. */
    private fun escucharInstalador(ctx: Context): Boolean {
        if (receptor != null) return true
        return try {
            val r = object : BroadcastReceiver() {
                override fun onReceive(c: Context, intent: Intent) = alResponder(c, intent)
            }
            val filtro = IntentFilter(ACCION)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                ctx.registerReceiver(r, filtro, Context.RECEIVER_NOT_EXPORTED)
            } else {
                ctx.registerReceiver(r, filtro)
            }
            receptor = r
            true
        } catch (t: Throwable) {
            Traza.anota("ActualizarApp.escucharInstalador", t)
            false
        }
    }

    private fun alResponder(c: Context, intent: Intent) {
        try {
            val v = versionDe(estado) ?: return
            val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, Int.MIN_VALUE)
            val mensaje = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)
            when (status) {
                PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                    val confirmar: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                    } else {
                        @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_INTENT)
                    }
                    if (confirmar == null) {
                        poner(Actualizacion.Estado.Fallo(v, "instalar", "Android pidió confirmar y no dio su pantalla"))
                        return
                    }
                    val act = ShellNav.activityVisible()
                    if (act != null) act.startActivity(confirmar)
                    else c.startActivity(confirmar.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                }
                // Con éxito Android cierra la app para poner la nueva; si no la cerró, ya no hay renglón.
                PackageInstaller.STATUS_SUCCESS -> poner(Actualizacion.Estado.Nada)
                else -> poner(Actualizacion.trasInstalador(v, status, mensaje))
            }
        } catch (t: Throwable) {
            Traza.anota("ActualizarApp.alResponder", t)
            versionDe(estado)?.let { poner(Actualizacion.Estado.Fallo(it, "instalar", "no se pudo abrir la confirmación de Android: " + t.javaClass.simpleName)) }
        }
    }
}
