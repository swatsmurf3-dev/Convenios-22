package mx.controla.convau

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.os.SystemClock
import android.provider.Settings
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStreamWriter
import java.util.TimeZone
import java.util.concurrent.atomic.AtomicBoolean

/**
 * ═══════════════════════════════════════════════════════════════════
 * GrabadoWhatsApp — los chats grabados, en el celular (v541, Gala.GRABAR_WHATSAPP)
 * ═══════════════════════════════════════════════════════════════════
 *
 * LA CARPETA (filesDir/registro-whatsapp, no la caché: Android no la borra sola): por día,
 * `<día>.partes` (un renglón por parte, tal como va en el archivo para compartir: «parte», el
 * día, la clave, cuántos renglones y lo comprimido) y `<día>.cuenta` (JSON: pantallas, eventos,
 * chats, bytes, partes y lo último); `info.json` con la versión de Conv·AU y la de cada
 * WhatsApp. Escribe la grabadora (GrabadoraWhatsAppCelular, en su hilo); leen la fila de Ajustes
 * y «Compartir», cada uno en el suyo: un candado para que no se crucen. Se quedan
 * GrabadoraPax.GUARDAR_DIAS días: lo más viejo se borra al guardar el primer día nuevo.
 *
 * LA FILA «Chats grabados de WhatsApp» de Ajustes (debajo de la del Bluebird): días, chats,
 * pantallas, tamaño y lo último, o si «Conv·AU · WhatsApp» está apagado. Se lee en su hilo
 * (revisar), como mucho cada REVISAR_MS.
 *
 * «COMPARTIR»: lo que la grabadora tenga juntado sale primero a su archivo (vaciar); luego las
 * partes de todos los días van en .txt de hasta GrabadoraPax.ARCHIVO_MAX con el encabezado de
 * GrabadoraWhatsApp, por el mismo camino que lo del Bluebird (GrabadoPaxNube: la copia en
 * Descargas › Convenios, que solo borra la anterior de lo suyo, y el menú de Android).
 *
 * QUÉ dice cada texto lo decide GrabadoraWhatsApp (nucleo, JUnit). Trae datos de clientes:
 * nunca va al servidor de mensajes ni al repo (CLAUDE.md §10).
 */
object GrabadoWhatsApp {

    private val CANDADO = Any()

    /** Cada cuánto, como mucho, se vuelve a leer la carpeta para la fila (al abrir o repintar Ajustes). */
    private const val REVISAR_MS = 5_000L

    /** Cuánto se espera a que la grabadora saque lo que tiene juntado antes de compartir. */
    private const val VACIAR_MS = 5_000L

    /** Lo de estos archivos al compartirlos (GrabadoPaxNube): su prefijo, su asunto y su título. */
    private val ENVIO = GrabadoPaxNube.Envio(GrabadoraWhatsApp.PREFIJO_ARCHIVO, GrabadoraWhatsApp.ASUNTO, GrabadoraWhatsApp.TITULO_FILA)

    /** Lo leído para la fila (null = nada grabado) y el error, si no se pudo leer. */
    @Volatile private var resumen: GrabadoraWhatsApp.Resumen? = null
    @Volatile private var errorLectura: String? = null

    /** Hilo principal. */
    private var revisado = 0L

    private val leyendo = AtomicBoolean(false)
    private val juntando = AtomicBoolean(false)

    /** El día que ya se revisó lo que se borra (hilo de la grabadora). */
    @Volatile private var limpiado = ""

    private fun carpeta(ctx: Context) = File(ctx.filesDir, GrabadoraWhatsApp.CARPETA)

    // ── Guardar (hilo de la grabadora) ───────────────────────────────

    /**
     * Una parte al final del archivo de su día, la cuenta del día y lo último. `apps`: cada
     * WhatsApp que ha visto la grabadora, con su versión. Si falla, lanza: lo anota quien llama.
     */
    fun guardarParte(ctx: Context, p: GrabadoraPax.Parte, z: String, tope: Boolean, build: String, apps: Map<String, String>) {
        val renglon = GrabadoraPax.renglonParte(p.dia, p.clave, mapOf("z" to z, "n" to p.renglones)) ?: return
        val ahora = System.currentTimeMillis()
        synchronized(CANDADO) {
            val dir = carpeta(ctx)
            if (!dir.isDirectory && !dir.mkdirs()) throw IllegalStateException("no se pudo crear la carpeta " + dir.name)
            FileOutputStream(File(dir, p.dia + GrabadoraWhatsApp.EXT_PARTES), true).use { it.write(renglon.toByteArray(Charsets.UTF_8)) }
            val cuenta = File(dir, p.dia + GrabadoraWhatsApp.EXT_CUENTA)
            escribirJson(cuenta, GrabadoraWhatsApp.sumarCuenta(leerJson(cuenta), p, z.length, ahora, tope))
            val info = File(dir, GrabadoraWhatsApp.INFO)
            escribirJson(info, GrabadoraWhatsApp.sumarInfo(leerJson(info), build, apps, ahora))
            limpiarSiToca(dir, p.dia)
        }
    }

    /** Una vez al día: los días de antes de los últimos 30 se borran (sus partes y su cuenta). */
    private fun limpiarSiToca(dir: File, dia: String) {
        if (dia == limpiado) return
        limpiado = dia
        val dias = dir.listFiles()?.mapNotNull {
            GrabadoraWhatsApp.diaDeArchivo(it.name, GrabadoraWhatsApp.EXT_PARTES) ?: GrabadoraWhatsApp.diaDeArchivo(it.name, GrabadoraWhatsApp.EXT_CUENTA)
        }?.distinct().orEmpty()
        for (d in GrabadoraPax.diasABorrar(dias, dia)) {
            for (ext in listOf(GrabadoraWhatsApp.EXT_PARTES, GrabadoraWhatsApp.EXT_CUENTA)) {
                val f = File(dir, d + ext)
                if (f.exists() && !f.delete()) Traza.anota("GrabadoWhatsApp.limpiar", "no se borró " + f.name)
            }
        }
    }

    /** Un JSON de la carpeta, o null si no está o no se puede leer (eso se anota). */
    private fun leerJson(f: File): Any? = try {
        if (f.isFile) JsonPuro.leerONulo(f.readText(Charsets.UTF_8)) else null
    } catch (e: Throwable) {
        Traza.anota("GrabadoWhatsApp.leerJson", f.name + ": " + (e.message ?: e.javaClass.simpleName))
        null
    }

    /** Entero o nada: primero a un temporal y luego se le cambia el nombre. */
    private fun escribirJson(f: File, v: Any?) {
        val tmp = File(f.parentFile, f.name + ".tmp")
        tmp.writeText(JsonPuro.escribir(v), Charsets.UTF_8)
        if (!tmp.renameTo(f)) {
            f.delete()
            if (!tmp.renameTo(f)) throw IllegalStateException("no se pudo guardar " + f.name)
        }
    }

    // ── La fila de Ajustes ───────────────────────────────────────────

    /** La fila «Chats grabados de WhatsApp» (null = no va). Hilo principal; no lee archivos. */
    fun fila(ctx: Context): Map<String, Any?>? {
        if (!Gala.GRABAR_WHATSAPP || !Gala.LECTOR_WHATSAPP) return null
        val ahora = System.currentTimeMillis()
        return GrabadoraWhatsApp.fila(
            resumen, prendido(ctx), GalaEstado.lectorWhatsAppUsado(ctx), errorLectura, ahora, TimeZone.getDefault().getOffset(ahora),
        )
    }

    /**
     * Vuelve a leer la carpeta, en su hilo, como mucho cada REVISAR_MS. `alCambiar` corre en el
     * hilo principal cuando lo leído cambió; entonces la fila dice otra cosa. Hilo principal.
     */
    fun revisar(ctx: Context, alCambiar: () -> Unit) {
        if (!Gala.GRABAR_WHATSAPP || !Gala.LECTOR_WHATSAPP) return
        val ahora = SystemClock.elapsedRealtime()
        if (revisado != 0L && ahora - revisado < REVISAR_MS) return
        if (!leyendo.compareAndSet(false, true)) return
        revisado = ahora
        val app = ctx.applicationContext
        try {
            Thread({
                var r: GrabadoraWhatsApp.Resumen? = null
                var err: String? = null
                try {
                    r = leerResumen(app)
                } catch (e: Throwable) {
                    Traza.anota("GrabadoWhatsApp.revisar", e)
                    err = e.javaClass.simpleName + ": " + (e.message ?: "")
                }
                ShellNav.enPrincipal {
                    leyendo.set(false)
                    val cambio = r != resumen || err != errorLectura
                    resumen = r
                    errorLectura = err
                    if (cambio) {
                        try { alCambiar() } catch (e: Throwable) { Traza.anota("GrabadoWhatsApp.alCambiar", e) }
                    }
                }
            }, "GrabadoWhatsAppLeer").apply {
                isDaemon = true
                priority = Thread.MIN_PRIORITY
            }.start()
        } catch (e: Throwable) {
            leyendo.set(false)
            Traza.anota("GrabadoWhatsApp.revisar", e)
        }
    }

    /** Lo que hay en la carpeta, por las cuentas de cada día (unos cuantos números, nunca las partes). */
    private fun leerResumen(ctx: Context): GrabadoraWhatsApp.Resumen? = synchronized(CANDADO) {
        val cuentas = LinkedHashMap<String, Any?>()
        carpeta(ctx).listFiles()?.forEach { f ->
            GrabadoraWhatsApp.diaDeArchivo(f.name, GrabadoraWhatsApp.EXT_CUENTA)?.let { cuentas[it] = leerJson(f) }
        }
        val ahora = System.currentTimeMillis()
        GrabadoraWhatsApp.resumen(cuentas, GrabadoraPax.diaDe(ahora, TimeZone.getDefault().getOffset(ahora)))
    }

    /** ¿«Conv·AU · WhatsApp» está prendido en Accesibilidad? Si no se puede saber, sí: no se avisa sin saber. */
    fun prendido(ctx: Context): Boolean = try {
        val mio = ComponentName(ctx, LectorWhatsApp::class.java)
        Settings.Secure.getString(ctx.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES).orEmpty()
            .split(':').any { ComponentName.unflattenFromString(it.trim()) == mio }
    } catch (e: Throwable) {
        Traza.anota("GrabadoWhatsApp.prendido", e)
        true
    }

    // ── «Compartir» ──────────────────────────────────────────────────

    /**
     * «Compartir»: junta lo grabado en .txt y abre el menú de Android para mandarlo. `avisar` corre
     * en el hilo principal con lo que hay que decir (que se está juntando, o por qué no se pudo).
     */
    fun compartir(act: Activity, avisar: (String) -> Unit) {
        if (!juntando.compareAndSet(false, true)) {
            avisar(GrabadoraWhatsApp.AVISO_YA_JUNTANDO)
            return
        }
        avisar(GrabadoraWhatsApp.AVISO_JUNTANDO)
        val ctx = act.applicationContext
        try {
            Thread({
                val r = try {
                    // Lo que la grabadora todavía tiene juntado (el último chat) va también.
                    GrabadoraWhatsAppCelular.actual?.vaciar(VACIAR_MS)
                    juntar(ctx)
                } catch (e: Throwable) {
                    Traza.anota("GrabadoWhatsApp.juntar", e)
                    GrabadoPaxNube.Juntado(emptyList(), GrabadoraWhatsApp.avisoNoSeJunto("armar los archivos", e.javaClass.simpleName + ": " + (e.message ?: "")))
                }
                ShellNav.enPrincipal {
                    juntando.set(false)
                    // La fila se vuelve a leer la próxima vez: lo que se acaba de vaciar ya cuenta.
                    revisado = 0L
                    val a = ShellNav.activityVisible() ?: act
                    val aviso = r.aviso ?: GrabadoPaxNube.mandar(a, r.archivos, r.respaldo, ENVIO)
                    if (aviso != null) avisar(aviso) else r.copia?.let { GrabadoPaxNube.flotante(a, it) }
                }
            }, "GrabadoWhatsAppCompartir").apply {
                isDaemon = true
                priority = Thread.MIN_PRIORITY
            }.start()
        } catch (e: Throwable) {
            juntando.set(false)
            Traza.anota("GrabadoWhatsApp.compartir", e)
            avisar(GrabadoraWhatsApp.avisoNoSeJunto("empezar", e.javaClass.simpleName + ": " + (e.message ?: "")))
        }
    }

    /** Las partes de todos los días en los .txt para compartir (en su hilo), con su copia en Descargas. */
    private fun juntar(ctx: Context): GrabadoPaxNube.Juntado {
        val salida = GrabadoPaxNube.carpeta(ctx, GrabadoraWhatsApp.PREFIJO_ARCHIVO)
            ?: return GrabadoPaxNube.Juntado(emptyList(), GrabadoraWhatsApp.avisoNoSeJunto("la carpeta", "el FileProvider no tiene dónde dejar el archivo"))
        val generado = System.currentTimeMillis()
        val desfase = TimeZone.getDefault().getOffset(generado)
        val version = try { ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName.orEmpty() } catch (_: Throwable) { "" }
        val gestor = try { PrefsNativas.texto("gestorActivo") } catch (_: Throwable) { "" }
        val archivos = ArrayList<File>()
        var partes = 0
        synchronized(CANDADO) {
            val dir = carpeta(ctx)
            val dias = dir.listFiles()?.mapNotNull { GrabadoraWhatsApp.diaDeArchivo(it.name, GrabadoraWhatsApp.EXT_PARTES) }?.sorted().orEmpty()
            if (dias.isEmpty()) return GrabadoPaxNube.Juntado(emptyList(), GrabadoraWhatsApp.AVISO_NADA)
            val info = leerJson(File(dir, GrabadoraWhatsApp.INFO))
            var escritor: OutputStreamWriter? = null
            var caracteres = 0L

            /** El archivo siguiente, con su encabezado (el anterior se cierra). */
            fun otroArchivo(): OutputStreamWriter {
                escritor?.close()
                val f = File(salida, GrabadoraWhatsApp.nombreArchivo(generado, desfase, archivos.size + 1))
                archivos.add(f)
                val w = OutputStreamWriter(f.outputStream().buffered(), Charsets.UTF_8)
                escritor = w
                val enc = GrabadoraWhatsApp.encabezado(archivos.size, generado, desfase, version, gestor, info, dias)
                w.write(enc)
                caracteres = enc.length.toLong()
                return w
            }

            try {
                for (dia in dias) {
                    File(dir, dia + GrabadoraWhatsApp.EXT_PARTES).bufferedReader(Charsets.UTF_8).use { lector ->
                        while (true) {
                            val linea = lector.readLine() ?: break
                            if (!linea.startsWith("parte\t")) continue
                            val renglon = linea + "\n"
                            val w = escritor?.takeIf { caracteres + renglon.length <= GrabadoraPax.ARCHIVO_MAX } ?: otroArchivo()
                            w.write(renglon)
                            caracteres += renglon.length
                            partes++
                        }
                    }
                }
            } finally {
                try { escritor?.close() } catch (e: Throwable) { Traza.anota("GrabadoWhatsApp.cerrar", e) }
            }
        }
        if (partes == 0) return GrabadoPaxNube.Juntado(emptyList(), GrabadoraWhatsApp.AVISO_NADA)
        return GrabadoPaxNube.listos(ctx, archivos, GrabadoraWhatsApp.PREFIJO_ARCHIVO)
    }
}
