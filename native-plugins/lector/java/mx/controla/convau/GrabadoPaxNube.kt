package mx.controla.convau

import android.app.Activity
import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.SystemClock
import android.provider.MediaStore
import android.widget.Toast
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
 *
 * v540 (Gala.COPIA_DESCARGAS) · Con la v538, MT Manager no podía «localizar su
 * ubicación» (la caché de la app es privada), WhatsApp se quedaba cargando y
 * «Compartir con Claude» daba error. Ahora los archivos se copian también a
 * Descargas › Convenios (MediaStore, Android 10 en adelante, sin permiso) y el
 * menú comparte esa copia; si con ella el menú no abre, va la de la caché. Un
 * aviso flotante sobre el menú dice dónde quedó (o por qué no quedó), para
 * adjuntarla desde la carpeta si una app no la abre desde el menú. Y el menú
 * anuncia cada archivo como texto: el ClipData decía «text/uri-list» (una
 * lista de direcciones) y el intent «text/plain».
 */
object GrabadoPaxNube {

    private const val AUTORIDAD = "mx.controla.convau.camara"

    /**
     * v541 · Lo que cambia entre los archivos del Bluebird y los de los chats de WhatsApp
     * (GrabadoWhatsApp) al compartirlos: con qué empieza su nombre (así se borra solo la copia
     * anterior de lo suyo), el asunto y el título del menú. Lo demás es lo mismo.
     */
    internal class Envio(val prefijo: String, val asunto: String, val titulo: String)

    private val BANCO = Envio(GrabadoraPax.PREFIJO_ARCHIVO, GrabadoraPax.ASUNTO, GrabadoraPax.TITULO_FILA)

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
                    val aviso = r.aviso ?: mandar(a, r.archivos, r.respaldo, BANCO)
                    if (aviso != null) avisar(aviso) else r.copia?.let { flotante(a, it) }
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

    /**
     * Los archivos listos o, si no se pudo, el aviso. `archivos` son los que se comparten (la copia
     * en Descargas o, sin ella, los de la caché); `respaldo`, los de la caché, por si el menú no
     * abre con la copia; `copia`, el aviso flotante de la copia (null = Gala.COPIA_DESCARGAS apagado).
     */
    internal class Juntado(
        val archivos: List<Uri>,
        val aviso: String?,
        val respaldo: List<Uri> = emptyList(),
        val copia: String? = null,
    )

    /** v540 · La copia en Descargas: sus Uri (null = no quedó) y el aviso para el gestor, que siempre dice algo. */
    internal class Copia(val uris: List<Uri>?, val aviso: String)

    /** Lee y escribe los archivos (en su hilo: espera cada lectura de Firebase, que contesta en el principal). */
    private fun juntar(ctx: Context): Juntado {
        val (valorDias, errDias) = leer(GrabadoraPax.NODO + "/" + GrabadoraPax.DIAS, LEER_MS)
        if (errDias != null) return Juntado(emptyList(), GrabadoraPax.avisoNoSeJunto("leer los días", errDias))
        val lista = (valorDias as? Map<*, *>)?.keys?.map { it.toString() }?.filter { GrabadoraPax.numeroDeDia(it) != null }?.sorted().orEmpty()
        if (lista.isEmpty()) return Juntado(emptyList(), GrabadoraPax.AVISO_NADA)
        val (valorInfo, _) = leer(GrabadoraPax.NODO + "/" + GrabadoraPax.INFO, LEER_MS)
        val carpeta = carpeta(ctx, BANCO.prefijo) ?: return Juntado(emptyList(), GrabadoraPax.avisoNoSeJunto("la carpeta", "el FileProvider no tiene dónde dejar el archivo"))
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
        return listos(ctx, archivos, BANCO.prefijo)
    }

    /**
     * Los archivos ya escritos, listos para el menú: sus Uri de la caché (por el FileProvider) y, con
     * Gala.COPIA_DESCARGAS, su copia en Descargas › Convenios, que es la que se comparte. v541: también
     * para los chats de WhatsApp (GrabadoWhatsApp), con su prefijo.
     */
    internal fun listos(ctx: Context, archivos: List<File>, prefijo: String): Juntado {
        val enCache = archivos.map { FileProvider.getUriForFile(ctx, AUTORIDAD, it) }
        if (!Gala.COPIA_DESCARGAS) return Juntado(enCache, null)
        val copia = aDescargas(ctx, archivos, prefijo)
        val enDescargas = copia.uris ?: return Juntado(enCache, null, emptyList(), copia.aviso)
        return Juntado(enDescargas, null, enCache, copia.aviso)
    }

    /**
     * v540 · Copia los archivos a Descargas › Convenios y da sus Uri de MediaStore: cualquier app
     * las abre y un explorador de archivos encuentra dónde quedaron. Desde Android 10 la app escribe
     * ahí lo suyo sin pedir permiso. Antes borra la copia anterior (Android solo le deja borrar las
     * suyas). Si algo falla, borra lo que alcanzó a crear y se comparte desde la caché.
     */
    private fun aDescargas(ctx: Context, archivos: List<File>, prefijo: String): Copia {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return Copia(null, GrabadoraPax.AVISO_SIN_COPIA_ANDROID)
        val cr = ctx.contentResolver
        val coleccion = MediaStore.Downloads.EXTERNAL_CONTENT_URI
        val ruta = Environment.DIRECTORY_DOWNLOADS + "/" + GrabadoraPax.CARPETA_DESCARGAS + "/"
        try {
            cr.delete(
                coleccion,
                MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + " LIKE ?",
                arrayOf(ruta, prefijo + "%"),
            )
        } catch (e: Throwable) {
            Traza.anota("GrabadoPaxNube.aDescargas", "no se borró la copia anterior: " + (e.message ?: e.javaClass.simpleName))
        }
        val hechas = ArrayList<Uri>()
        var paso = "empezar"
        try {
            for ((i, f) in archivos.withIndex()) {
                val n = i + 1
                paso = "crear el $n"
                val valores = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, f.name)
                    put(MediaStore.MediaColumns.MIME_TYPE, GrabadoraPax.TIPO_ARCHIVO)
                    put(MediaStore.MediaColumns.RELATIVE_PATH, ruta)
                    put(MediaStore.MediaColumns.IS_PENDING, 1)
                }
                val uri = cr.insert(coleccion, valores) ?: throw IllegalStateException("Android no dio dónde guardarlo")
                hechas.add(uri)
                paso = "escribir el $n"
                val salida = cr.openOutputStream(uri) ?: throw IllegalStateException("Android no lo dejó abrir")
                salida.use { s -> f.inputStream().use { it.copyTo(s) } }
                paso = "terminar el $n"
                // Pendiente, ninguna otra app la ve: si no se suelta, no se comparte.
                val listos = cr.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
                if (listos < 1) throw IllegalStateException("Android no la dejó lista")
            }
            return Copia(hechas, GrabadoraPax.avisoCopia(hechas.size))
        } catch (e: Throwable) {
            Traza.anota("GrabadoPaxNube.aDescargas", "(" + paso + ") " + e.javaClass.simpleName + ": " + (e.message ?: ""))
            for (u in hechas) {
                try {
                    cr.delete(u, null, null)
                } catch (x: Throwable) {
                    Traza.anota("GrabadoPaxNube.aDescargas", "no se borró " + u + ": " + (x.message ?: x.javaClass.simpleName))
                }
            }
            return Copia(null, GrabadoraPax.avisoSinCopia(paso, e.message ?: e.javaClass.simpleName))
        }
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
    internal fun carpeta(ctx: Context, prefijo: String): File? {
        for (c in listOf(File(ctx.cacheDir, "compartir"), File(File(ctx.cacheDir, "camara"), "compartir"))) {
            try {
                c.mkdirs()
                FileProvider.getUriForFile(ctx, AUTORIDAD, File(c, "prueba.txt"))
                c.listFiles()?.forEach { if (it.name.startsWith(prefijo)) it.delete() }
                return c
            } catch (e: Throwable) {
                Traza.anota("GrabadoPaxNube.carpeta", "descartada " + c.absolutePath + ": " + (e.message ?: e.javaClass.simpleName))
            }
        }
        return null
    }

    /**
     * El menú de Android con los archivos. v540 · Si no abre con la copia en Descargas, prueba con
     * los de la caché (`respaldo`). null = se abrió; si no, el aviso con el dato.
     */
    internal fun mandar(act: Activity, uris: List<Uri>, respaldo: List<Uri>, envio: Envio): String? {
        val error = abrirMenu(act, uris, envio) ?: return null
        if (respaldo.isEmpty()) return "No se pudo abrir el menú de compartir: $error"
        Traza.anota("GrabadoPaxNube.mandar", "con la copia en Descargas no abrió ($error): va desde la caché")
        val otro = abrirMenu(act, respaldo, envio) ?: return null
        return "No se pudo abrir el menú de compartir: $otro"
    }

    /** Abre el menú de compartir con estos archivos. null = se abrió; si no, el dato del error. */
    private fun abrirMenu(act: Activity, uris: List<Uri>, envio: Envio): String? = try {
        val intento = if (uris.size == 1) {
            Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_STREAM, uris[0])
        } else {
            Intent(Intent.ACTION_SEND_MULTIPLE).putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(uris))
        }
        intento.type = GrabadoraPax.TIPO_ARCHIVO
        intento.putExtra(Intent.EXTRA_SUBJECT, envio.asunto)
        intento.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        // v540 · El ClipData lleva el mismo tipo que el intent. ClipData.newRawUri lo anunciaba
        // como «text/uri-list» (una lista de direcciones, no un archivo de texto).
        intento.clipData = ClipData(envio.titulo, arrayOf(GrabadoraPax.TIPO_ARCHIVO), ClipData.Item(uris[0])).apply {
            for (u in uris.drop(1)) addItem(ClipData.Item(u))
        }
        act.startActivity(Intent.createChooser(intento, GrabadoraPax.BOTON))
        null
    } catch (e: Throwable) {
        Traza.anota("GrabadoPaxNube.mandar", e)
        e.message ?: e.javaClass.simpleName
    }

    /** v540 · El aviso que sale encima del menú de compartir (la barra de Ajustes queda detrás de él). */
    internal fun flotante(act: Activity, texto: String) {
        try {
            Toast.makeText(act.applicationContext, texto, Toast.LENGTH_LONG).show()
        } catch (e: Throwable) {
            Traza.anota("GrabadoPaxNube.flotante", e)
        }
    }
}
