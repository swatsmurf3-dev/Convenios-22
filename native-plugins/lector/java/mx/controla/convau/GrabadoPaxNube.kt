package mx.controla.convau

import android.app.Activity
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.SystemClock
import androidx.core.content.FileProvider
import java.io.File
import java.io.OutputStreamWriter
import java.util.TimeZone
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * ═══════════════════════════════════════════════════════════════════
 * GrabadoPaxNube — lo que grabó el Bluebird, del lado del celular (v538, Gala.GRABAR_PAX)
 * ═══════════════════════════════════════════════════════════════════
 *
 * LA FILA «Lo que grabó el Bluebird» de Ajustes (debajo de Permisos): cuántos
 * días, pantallas y megas hay en `registroPax` y lo último que llegó, o qué
 * falta (la regla de Firebase, actualizar el Bluebird). Solo con un Bluebird
 * con el lector (`lecturaPax/lector`): a un gestor sin Bluebird no le sale
 * nada ni se lee nada. Lee `registroPax/info` y `registroPax/dias` (unos
 * cuantos números), nunca las partes, y como mucho cada REVISAR_MS.
 *
 * «COMPARTIR» junta las partes, día por día, en archivos .txt (hasta
 * GrabadoraPax.ARCHIVO_MAX cada uno) y abre el menú de Android para mandarlos.
 * Todo fuera de la pantalla, en su hilo; los archivos quedan en la caché de
 * la app (se borran al juntar otra vez) y salen por el FileProvider de la
 * cámara, probando la carpeta con el propio FileProvider (CLAUDE.md §7).
 * QUÉ dice cada texto lo decide GrabadoraPax (nucleo, JUnit).
 */
object GrabadoPaxNube {

    private const val AUTORIDAD = "mx.controla.convau.camara"

    /** Cada cuánto, como mucho, se vuelve a leer lo que hay (al abrir o repintar Ajustes). */
    private const val REVISAR_MS = 60_000L

    /** Cuánto se espera cada lectura. */
    private const val LEER_MS = 20_000L
    private const val LEER_PARTES_MS = 90_000L

    @Volatile private var info: Any? = null
    @Volatile private var dias: Any? = null
    @Volatile private var errorLectura: String? = null

    /** Hilo principal. */
    private var revisado = 0L
    private var leyendo = false

    private val juntando = AtomicBoolean(false)

    /** La fila de Ajustes (null = no va: sin Bluebird con el lector ni nada grabado). */
    fun fila(): Map<String, Any?>? {
        if (!Gala.GRABAR_PAX) return null
        val lectura = FirebaseNativeBridge.nodo(LecturaPax.NODO)?.valor
        val lector = (lectura as? Map<*, *>)?.get(LecturaPax.LECTOR)
        val i = info
        val d = dias
        if (lector == null && i == null && d == null) return null
        val ahora = System.currentTimeMillis()
        val desfase = TimeZone.getDefault().getOffset(ahora)
        return GrabadoraPax.fila(
            GrabadoraPax.resumen(i, d, GrabadoraPax.diaDe(ahora, desfase)),
            GrabadoraPax.deLatido(lector),
            LecturaPax.lector(lectura)?.build ?: (if (lector != null) "" else null),
            errorLectura,
            ahora,
            desfase,
        )
    }

    /**
     * Vuelve a leer lo que hay, si toca (hilo principal). `alCambiar` corre en el hilo principal
     * cuando lo leído cambió; entonces la fila dice otra cosa.
     */
    fun revisar(alCambiar: () -> Unit) {
        if (!Gala.GRABAR_PAX || leyendo) return
        val lectura = FirebaseNativeBridge.nodo(LecturaPax.NODO)?.valor
        if ((lectura as? Map<*, *>)?.get(LecturaPax.LECTOR) == null) return
        val ahora = SystemClock.elapsedRealtime()
        if (revisado != 0L && ahora - revisado < REVISAR_MS) return
        revisado = ahora
        leyendo = true
        FirebaseNativeBridge.leerDelServidor(GrabadoraPax.NODO + "/" + GrabadoraPax.INFO, LEER_MS) { i, errInfo ->
            FirebaseNativeBridge.leerDelServidor(GrabadoraPax.NODO + "/" + GrabadoraPax.DIAS, LEER_MS) { d, errDias ->
                leyendo = false
                val err = errInfo ?: errDias
                val cambio = err != errorLectura || (err == null && (i != info || d != dias))
                errorLectura = err
                if (err == null) {
                    info = i
                    dias = d
                }
                if (cambio) {
                    try { alCambiar() } catch (e: Throwable) { Traza.anota("GrabadoPaxNube.revisar", e) }
                }
            }
        }
    }

    /**
     * «Compartir»: junta lo grabado en .txt y abre el menú de Android para mandarlo. `avisar` corre
     * en el hilo principal con lo que hay que decir (que se está juntando, o por qué no se pudo).
     */
    fun compartir(act: Activity, avisar: (String) -> Unit) {
        if (!juntando.compareAndSet(false, true)) {
            avisar(GrabadoraPax.AVISO_YA_JUNTANDO)
            return
        }
        avisar(GrabadoraPax.AVISO_JUNTANDO)
        val ctx = act.applicationContext
        try {
            Thread({
                val r = try {
                    juntar(ctx)
                } catch (e: Throwable) {
                    Traza.anota("GrabadoPaxNube.juntar", e)
                    Juntado(emptyList(), GrabadoraPax.avisoNoSeJunto("armar los archivos", e.javaClass.simpleName + ": " + (e.message ?: "")))
                }
                ShellNav.enPrincipal {
                    juntando.set(false)
                    val a = ShellNav.activityVisible() ?: act
                    val aviso = r.aviso ?: mandar(a, r.archivos)
                    if (aviso != null) avisar(aviso)
                }
            }, "GrabadoPaxCompartir").apply {
                isDaemon = true
                priority = Thread.MIN_PRIORITY
            }.start()
        } catch (e: Throwable) {
            juntando.set(false)
            Traza.anota("GrabadoPaxNube.compartir", e)
            avisar(GrabadoraPax.avisoNoSeJunto("empezar", e.javaClass.simpleName + ": " + (e.message ?: "")))
        }
    }

    /** Los archivos listos (con su Uri) o, si no se pudo, el aviso. */
    private class Juntado(val archivos: List<Uri>, val aviso: String?)

    /** Lee y escribe los archivos (en su hilo: espera cada lectura de Firebase, que contesta en el principal). */
    private fun juntar(ctx: Context): Juntado {
        val (valorDias, errDias) = leer(GrabadoraPax.NODO + "/" + GrabadoraPax.DIAS, LEER_MS)
        if (errDias != null) return Juntado(emptyList(), GrabadoraPax.avisoNoSeJunto("leer los días", errDias))
        val lista = (valorDias as? Map<*, *>)?.keys?.map { it.toString() }?.filter { GrabadoraPax.numeroDeDia(it) != null }?.sorted().orEmpty()
        if (lista.isEmpty()) return Juntado(emptyList(), GrabadoraPax.AVISO_NADA)
        val (valorInfo, _) = leer(GrabadoraPax.NODO + "/" + GrabadoraPax.INFO, LEER_MS)
        val carpeta = carpeta(ctx) ?: return Juntado(emptyList(), GrabadoraPax.avisoNoSeJunto("la carpeta", "el FileProvider no tiene dónde dejar el archivo"))
        val generado = System.currentTimeMillis()
        val desfase = TimeZone.getDefault().getOffset(generado)
        val version = try { ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName.orEmpty() } catch (_: Throwable) { "" }
        val gestor = try { PrefsNativas.texto("gestorActivo") } catch (_: Throwable) { "" }
        val archivos = ArrayList<File>()
        var escritor: OutputStreamWriter? = null
        var caracteres = 0L
        var partes = 0

        /** El archivo siguiente, con su encabezado (el anterior se cierra). */
        fun otroArchivo(): OutputStreamWriter {
            escritor?.close()
            val f = File(carpeta, GrabadoraPax.nombreArchivo(generado, desfase, archivos.size + 1))
            archivos.add(f)
            val w = OutputStreamWriter(f.outputStream().buffered(), Charsets.UTF_8)
            escritor = w
            val enc = GrabadoraPax.encabezado(archivos.size, generado, desfase, version, gestor, valorInfo, lista)
            w.write(enc)
            caracteres = enc.length.toLong()
            return w
        }

        try {
            for (dia in lista) {
                val (valor, err) = leer(GrabadoraPax.NODO + "/" + GrabadoraPax.PARTES + "/" + dia, LEER_PARTES_MS)
                if (err != null) return Juntado(emptyList(), GrabadoraPax.avisoNoSeJunto("leer el $dia", err))
                val m = valor as? Map<*, *> ?: continue
                for (clave in m.keys.map { it.toString() }.sorted()) {
                    val renglon = GrabadoraPax.renglonParte(dia, clave, m[clave]) ?: continue
                    val w = escritor?.takeIf { caracteres + renglon.length <= GrabadoraPax.ARCHIVO_MAX } ?: otroArchivo()
                    w.write(renglon)
                    caracteres += renglon.length
                    partes++
                }
            }
        } finally {
            try { escritor?.close() } catch (e: Throwable) { Traza.anota("GrabadoPaxNube.cerrar", e) }
        }
        if (partes == 0) return Juntado(emptyList(), GrabadoraPax.AVISO_NADA)
        val uris = archivos.map { FileProvider.getUriForFile(ctx, AUTORIDAD, it) }
        return Juntado(uris, null)
    }

    /** Una lectura de Firebase esperada desde este hilo: (valor, error). */
    private fun leer(ruta: String, topeMs: Long): Pair<Any?, String?> {
        val listo = CountDownLatch(1)
        var valor: Any? = null
        var error: String? = "sin respuesta"
        FirebaseNativeBridge.leerDelServidor(ruta, topeMs) { v, e ->
            valor = v
            error = e
            listo.countDown()
        }
        if (!listo.await(topeMs + 5_000L, TimeUnit.MILLISECONDS)) return null to "sin respuesta en " + (topeMs / 1000) + " s"
        return valor to error
    }

    /**
     * La carpeta de los archivos: la primera que el FileProvider sabe traducir (la suya, «compartir»,
     * y de respaldo una dentro de la de la cámara). Lo de la vez anterior se borra.
     */
    private fun carpeta(ctx: Context): File? {
        for (c in listOf(File(ctx.cacheDir, "compartir"), File(File(ctx.cacheDir, "camara"), "compartir"))) {
            try {
                c.mkdirs()
                FileProvider.getUriForFile(ctx, AUTORIDAD, File(c, "prueba.txt"))
                c.listFiles()?.forEach { if (it.name.startsWith("registro-app-del-banco-")) it.delete() }
                return c
            } catch (e: Throwable) {
                Traza.anota("GrabadoPaxNube.carpeta", "descartada " + c.absolutePath + ": " + (e.message ?: e.javaClass.simpleName))
            }
        }
        return null
    }

    /** El menú de Android con los archivos. null = se abrió; si no, el aviso con el dato. */
    private fun mandar(act: Activity, uris: List<Uri>): String? = try {
        val envio = if (uris.size == 1) {
            Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_STREAM, uris[0])
        } else {
            Intent(Intent.ACTION_SEND_MULTIPLE).putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(uris))
        }
        envio.type = "text/plain"
        envio.putExtra(Intent.EXTRA_SUBJECT, GrabadoraPax.ASUNTO)
        envio.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        envio.clipData = ClipData.newRawUri(GrabadoraPax.TITULO_FILA, uris[0]).apply {
            for (u in uris.drop(1)) addItem(ClipData.Item(u))
        }
        act.startActivity(Intent.createChooser(envio, GrabadoraPax.BOTON))
        null
    } catch (e: Throwable) {
        Traza.anota("GrabadoPaxNube.mandar", e)
        "No se pudo abrir el menú de compartir: " + (e.message ?: e.javaClass.simpleName)
    }
}
