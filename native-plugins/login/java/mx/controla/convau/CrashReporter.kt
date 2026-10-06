package mx.controla.convau

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.io.File
import java.io.PrintWriter
import java.io.StringWriter

/**
 * Capturador de crashes de arranque, para diagnosticar en campo sin ADB
 * ni computadora — Angel solo tiene celular, así que la app tiene que
 * poder decirse a sí misma qué pasó y ofrecer compartirlo por WhatsApp.
 *
 * CÓMO FUNCIONA (2 arranques, porque Android mata el proceso al crashear
 * y no hay forma de mostrar nada en el instante mismo del crash):
 *
 *   Arranque 1 (el que truena):
 *     - install() se registra en el primerísimo momento de
 *       MainActivity.onCreate(), antes de cualquier otra cosa.
 *     - Si algo revienta en cualquier hilo, el handler escribe el stack
 *       trace completo a un archivo en almacenamiento interno de la app
 *       y DESPUÉS deja que el manejador anterior del sistema actúe (para
 *       no alterar el comportamiento normal de "la app se cierra").
 *
 *   Arranque 2 (el siguiente que el usuario abre):
 *     - hayCrashPendiente() encuentra el archivo del arranque anterior.
 *     - MainActivity, en vez de continuar con su flujo normal, muestra
 *       CrashReportActivity: una pantalla de Android puro (sin Material,
 *       sin WebView, sin nada que dependa de que el resto de la app
 *       funcione) con el texto completo del error y un botón para
 *       compartirlo por WhatsApp usando el plugin Share que el proyecto
 *       ya tiene instalado.
 *     - Al tocar "Ya lo compartí" o "Descartar", se borra el archivo y
 *       la app sigue su arranque normal.
 *
 * Este archivo es deliberadamente el código MÁS simple y con MENOS
 * dependencias de todo el proyecto Kotlin: si algo en el sistema de
 * diseño, el tema, o cualquier otra pieza nueva es la causa del crash,
 * este capturador tiene que poder mostrarse de todos modos.
 */
object CrashReporter {

    private const val NOMBRE_ARCHIVO = "convau_ultimo_crash.txt"

    /**
     * Se llama UNA vez, en la primerísima línea de MainActivity.onCreate(),
     * antes de registerPlugin() y antes de super.onCreate(). Envolver el
     * handler anterior (en vez de reemplazarlo sin más) es a propósito:
     * así Android sigue haciendo lo que ya hacía (matar el proceso), y
     * lo único que se agrega es la escritura del archivo antes de eso.
     */
    fun install(activity: Activity) {
        // Este try/catch envuelve el REGISTRO del handler, no solo lo que
        // pasa dentro de él: si Thread.setDefaultUncaughtExceptionHandler
        // en sí lanzara algo (no debería, pero es la primera línea de
        // toda la app y no hay margen de error), esa excepción ocurriría
        // ANTES de que el handler nuevo exista — sería un segundo crash
        // silencioso sin capturar, exactamente lo que este archivo existe
        // para evitar.
        try {
            val manejadorPrevio = Thread.getDefaultUncaughtExceptionHandler()
            Thread.setDefaultUncaughtExceptionHandler { hilo, error ->
                try {
                    val sw = StringWriter()
                    error.printStackTrace(PrintWriter(sw))
                    val contenido = buildString {
                        append("Convenios — crash capturado\n")
                        append("Hilo: ${hilo.name}\n")
                        append("Momento: ${java.util.Date()}\n")
                        append("Android: ${android.os.Build.VERSION.RELEASE} (API ${android.os.Build.VERSION.SDK_INT})\n")
                        append("Modelo: ${android.os.Build.MANUFACTURER} ${android.os.Build.MODEL}\n")
                        // ═══ LA CAUSA RAÍZ VA PRIMERO ═══
                        //
                        // printStackTrace escribe la cadena completa y
                        // pone los "Caused by" AL FINAL. Un volcado que
                        // se corta al copiarlo pierde justo lo único
                        // que importa: se leía
                        // "Caused by: InvocationTargetException" y ahí
                        // se acababa, sin llegar a la excepción que de
                        // verdad falló. Media tarde adivinando.
                        //
                        // Puesta arriba, la respuesta sobrevive a
                        // cualquier recorte.
                        var raiz: Throwable = error
                        val cadena = StringBuilder(raiz.javaClass.simpleName)
                        var vueltas = 0
                        while (raiz.cause != null && raiz.cause !== raiz && vueltas < 12) {
                            raiz = raiz.cause!!
                            cadena.append(" -> ").append(raiz.javaClass.simpleName)
                            vueltas++
                        }
                        append("\n--- Causa raíz ---\n")
                        append(raiz.javaClass.name)
                        raiz.message?.let { append(": ").append(it) }
                        append("\n")
                        raiz.stackTrace.firstOrNull()?.let { append("  en $it\n") }
                        append("  cadena: ").append(cadena).append("\n")

                        append("\n--- Stack trace ---\n")
                        append(sw.toString())
                    }
                    File(activity.filesDir, NOMBRE_ARCHIVO).writeText(contenido)
                } catch (_: Throwable) {
                    // Si ni siquiera esto se puede escribir, no hay nada más
                    // que hacer — se deja pasar al manejador previo igual.
                }
                manejadorPrevio?.uncaughtException(hilo, error)
            }
        } catch (_: Throwable) {
            // Registrar el propio capturador de crashes no puede, en sí
            // mismo, causar un crash sin diagnóstico.
        }
    }

    /** true si el arranque anterior terminó en un crash no reportado todavía. */
    fun hayCrashPendiente(activity: Activity): Boolean =
        File(activity.filesDir, NOMBRE_ARCHIVO).exists()

    fun leerCrash(activity: Activity): String =
        try {
            File(activity.filesDir, NOMBRE_ARCHIVO).readText()
        } catch (_: Exception) {
            "(no se pudo leer el archivo del crash anterior)"
        }

    fun borrarCrash(activity: Activity) {
        File(activity.filesDir, NOMBRE_ARCHIVO).delete()
    }
}

/**
 * Pantalla mínima de Android puro (Views clásicas, sin Material, sin
 * ConstraintLayout, sin tema personalizado) para mostrar un crash del
 * arranque anterior. Deliberadamente construida por código en vez de un
 * layout XML: si el problema resultara ser algo en la compilación de
 * recursos (aapt2), un layout XML nuevo también fallaría — esta pantalla
 * no depende de ningún recurso además del ícono del sistema.
 */
class CrashReportActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val texto = CrashReporter.leerCrash(this)

        val raiz = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(32, 64, 32, 32)
        }

        val titulo = TextView(this).apply {
            text = "Convenios se cerró la última vez"
            textSize = 20f
            setPadding(0, 0, 0, 16)
        }

        val subtitulo = TextView(this).apply {
            text = "Esto es lo que pasó. Compártelo por WhatsApp para que se pueda corregir."
            textSize = 14f
            setPadding(0, 0, 0, 24)
        }

        val scroll = ScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f
            )
        }
        val cuerpo = TextView(this).apply {
            text = texto
            textSize = 12f
            setTextIsSelectable(true)
        }
        scroll.addView(cuerpo)

        val btnCompartir = Button(this).apply {
            text = "Compartir por WhatsApp"
            setOnClickListener {
                val intent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, texto)
                    setPackage("com.whatsapp")
                }
                try {
                    startActivity(intent)
                } catch (_: Exception) {
                    // WhatsApp no instalado o falló — se ofrece el
                    // selector genérico de Android como respaldo.
                    val generico = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, texto)
                    }
                    startActivity(Intent.createChooser(generico, "Compartir crash"))
                }
            }
        }

        val btnDescartar = Button(this).apply {
            text = "Ya lo compartí, continuar"
            setOnClickListener {
                CrashReporter.borrarCrash(this@CrashReportActivity)
                val siguiente = Intent(this@CrashReportActivity, MainActivity::class.java)
                startActivity(siguiente)
                finish()
            }
        }

        raiz.addView(titulo)
        raiz.addView(subtitulo)
        raiz.addView(scroll)
        raiz.addView(btnCompartir)
        raiz.addView(btnDescartar)
        setContentView(raiz)
    }
}
