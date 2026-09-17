package mx.controla.convau

import android.app.Dialog
import android.os.Bundle
import android.view.LayoutInflater
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.widget.ImageView
import android.widget.TextView
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.fragment.app.DialogFragment
import java.io.File
import java.util.concurrent.TimeUnit

/**
 * La cámara de la app, porque la del teléfono no coopera.
 *
 * ═══ POR QUÉ EXISTE ═══════════════════════════════════════════════════
 *
 * NuevoClienteSheet pedía la foto con ACTION_IMAGE_CAPTURE, es decir
 * delegándola en la app de cámara del teléfono. En el equipo de Angel
 * esa app **devuelve RESULT_CANCELED sin escribir un solo byte**, y lo
 * hace con las tres clases de destino que existen:
 *
 *   · caché interna (FileProvider)      → código 0, 0 bytes
 *   · almacenamiento externo de la app  → código 0, 0 bytes
 *   · MediaStore, su propia casa        → código 0, 0 bytes
 *
 * Con el permiso de cámara concedido, medido y confirmado en pantalla
 * las tres veces. No es una teoría: es lo que dice el teléfono.
 *
 * Qué hace cada app de cámara con EXTRA_OUTPUT no lo comprueba ninguna
 * suite de Android y cada fabricante decide, así que esto no se corrige
 * desde aquí. La única salida es dejar de pedírselo a nadie.
 *
 * CameraX abre la cámara DENTRO de la app: no hay intent, no hay otra
 * app, no hay permisos de URI que conceder y no hay resultCode ajeno del
 * que fiarse. Se escribe en un File nuestro y se sabe con certeza si
 * está escrito.
 *
 * ═══ LO QUE NO HACE ═══════════════════════════════════════════════════
 *
 * No hay zoom, ni flash, ni cambio de cámara, ni cuadrícula. Esto se usa
 * de pie, con una mano, apuntando a la pantalla de un PAX. Un ajuste más
 * es un toque más que fallar caminando.
 *
 * Devuelve un File por callback y NO lo borra: de eso se encarga quien
 * lo pidió, que es el que sabe cuándo terminó de leerlo.
 */
class CamaraSheet : DialogFragment() {

    /** Se invoca con el archivo escrito, o con null y un motivo. */
    var alTomar: ((archivo: File?, error: String?) -> Unit)? = null

    /** Carpeta de destino. La pone quien abre, para no duplicar criterio. */
    var carpetaDestino: File? = null

    private var imageCapture: ImageCapture? = null
    private var proveedor: ProcessCameraProvider? = null
    // Referencia a la cámara YA ENLAZADA — sin esto no hay dónde pedir
    // enfoque. bindToLifecycle() la devuelve y antes se tiraba.
    private var camara: Camera? = null
    private var yaEntregado = false

    override fun onCreateDialog(savedInstanceState: Bundle?): Dialog {
        // Pantalla completa y sin título: el encuadre es todo.
        val d = super.onCreateDialog(savedInstanceState)
        d.requestWindowFeature(Window.FEATURE_NO_TITLE)
        return d
    }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        return inflater.inflate(R.layout.sheet_camara, container, false)
    }

    override fun onStart() {
        super.onStart()
        dialog?.window?.setLayout(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        )
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        val vistaPrevia = view.findViewById<PreviewView>(R.id.vistaPrevia)
        val estado = view.findViewById<TextView>(R.id.estadoCamara)
        val disparador = view.findViewById<ImageView>(R.id.btnDisparar)
        val cerrar = view.findViewById<android.widget.Button>(R.id.btnCerrarCamara)

        cerrar.setOnClickListener { entregar(null, "cancelado") }

        // Hasta que la cámara no esté enlazada, disparar no haría nada y
        // parecería un botón muerto — que es justo el fallo del que sale
        // toda esta pantalla. Se apaga y se enciende al estar lista.
        disparador.isEnabled = false
        disparador.alpha = 0.4f

        val futuro = ProcessCameraProvider.getInstance(requireContext())
        futuro.addListener({
            if (!isAdded) return@addListener
            try {
                val p = futuro.get()
                proveedor = p
                val previa = Preview.Builder().build().also {
                    it.setSurfaceProvider(vistaPrevia.surfaceProvider)
                }
                // MINIMIZE_LATENCY y no MAXIMIZE_QUALITY: lo que se
                // fotografía es una pantalla con texto, no un retrato, y
                // la calidad extra se pierde igual al reducir a 1400px
                // antes de mandarla a leer. Lo que sí se nota es el
                // tiempo de pie en la puerta.
                val captura = ImageCapture.Builder()
                    .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
                    .build()
                imageCapture = captura
                p.unbindAll()
                camara = p.bindToLifecycle(
                    viewLifecycleOwner,
                    CameraSelector.DEFAULT_BACK_CAMERA,
                    previa,
                    captura
                )
                disparador.isEnabled = true
                disparador.alpha = 1f
                estado.text = "Encuadra la pantalla completa y toca el círculo."

                // ── ENFOQUE, NO ADIVINADO ─────────────────────────────
                // Sin esto la app nunca pidió enfoque a propósito: vivía
                // de lo que el enfoque continuo de fábrica decidiera solo,
                // y en pantallas de teléfono muy de cerca —que es
                // exactamente para lo que existe esta cámara— eso sale
                // borroso con cualquier lente. Se enfoca al centro en
                // cuanto enlaza, y cada toque en la vista previa vuelve a
                // enfocar ahí — así el gestor corrige sin adivinar qué
                // lente está usando el teléfono.
                fun enfocarEn(x: Float, y: Float, decirlo: Boolean) {
                    val cam = camara ?: return
                    val punto = vistaPrevia.meteringPointFactory.createPoint(x, y)
                    val accion = FocusMeteringAction.Builder(punto)
                        .setAutoCancelDuration(3, TimeUnit.SECONDS)
                        .build()
                    if (decirlo) estado.text = "Enfocando…"
                    try {
                        val futuroEnfoque = cam.cameraControl.startFocusAndMetering(accion)
                        if (decirlo) {
                            futuroEnfoque.addListener({
                                if (isAdded) estado.text = "Encuadra la pantalla completa y toca el círculo."
                            }, ContextCompat.getMainExecutor(requireContext()))
                        }
                    } catch (e: Throwable) {
                        Traza.anota("CamaraSheet.enfocar", e)
                    }
                }

                // Al centro del recuadro, sin que nadie toque nada —el
                // punto de partida ya enfocado, no solo lo que se corrige.
                enfocarEn(vistaPrevia.width / 2f, vistaPrevia.height / 2f, decirlo = false)

                vistaPrevia.setOnTouchListener { v, ev ->
                    if (ev.action == MotionEvent.ACTION_UP) {
                        enfocarEn(ev.x, ev.y, decirlo = true)
                        v.performClick()
                    }
                    true
                }
            } catch (e: Throwable) {
                Traza.anota("CamaraSheet.enlazar", e)
                entregar(null, "camarax: " + (e.message ?: "no se pudo abrir la cámara"))
            }
        }, ContextCompat.getMainExecutor(requireContext()))

        disparador.setOnClickListener {
            val captura = imageCapture
            if (captura == null) {
                estado.text = "La cámara todavía no está lista."
                return@setOnClickListener
            }
            // Doble toque = dos capturas encima de la misma pantalla. Se
            // apaga en cuanto se dispara.
            disparador.isEnabled = false
            disparador.alpha = 0.4f
            estado.text = "Guardando…"

            val carpeta = (carpetaDestino ?: File(requireContext().cacheDir, "camara"))
                .apply { mkdirs() }
            val archivo = File(carpeta, "cx_${System.currentTimeMillis()}.jpg")
            val opciones = ImageCapture.OutputFileOptions.Builder(archivo).build()

            captura.takePicture(
                opciones,
                ContextCompat.getMainExecutor(requireContext()),
                object : ImageCapture.OnImageSavedCallback {
                    override fun onImageSaved(salida: ImageCapture.OutputFileResults) {
                        // Aquí SÍ se puede confiar: si la librería dice
                        // que guardó, el archivo es nuestro y está en
                        // disco. Se comprueba igual el tamaño, que es
                        // gratis y ya nos costó una semana.
                        if (archivo.exists() && archivo.length() > 0L) {
                            entregar(archivo, null)
                        } else {
                            entregar(null, "camarax: el archivo salió vacío")
                        }
                    }

                    override fun onError(e: ImageCaptureException) {
                        Traza.anota("CamaraSheet.takePicture", e)
                        if (isAdded) {
                            disparador.isEnabled = true
                            disparador.alpha = 1f
                            estado.text = "No se pudo tomar la foto. Intenta otra vez."
                        }
                    }
                }
            )
        }
    }

    /**
     * Entrega UNA sola vez y cierra.
     *
     * Sin la guarda, cerrar después de haber entregado volvería a
     * invocar el callback con "cancelado" y borraría de la pantalla una
     * lectura que ya estaba hecha. Es el mismo tipo de fallo que el de
     * las pantallas apiladas: dos caminos escribiendo sobre el mismo
     * estado.
     */
    private fun entregar(archivo: File?, error: String?) {
        if (yaEntregado) return
        yaEntregado = true
        val cb = alTomar
        alTomar = null
        try { cb?.invoke(archivo, error) }
        catch (e: Throwable) { Traza.anota("CamaraSheet.entregar", e) }
        try { dismissAllowingStateLoss() }
        catch (e: Throwable) { Traza.anota("CamaraSheet.cerrar", e) }
    }

    override fun onDismiss(dialog: android.content.DialogInterface) {
        // Cerrar con Atrás también tiene que contestar: un cierre en
        // silencio deja al que esperaba la foto esperando para siempre.
        if (!yaEntregado) {
            yaEntregado = true
            val cb = alTomar
            alTomar = null
            try { cb?.invoke(null, "cancelado") }
            catch (e: Throwable) { Traza.anota("CamaraSheet.onDismiss", e) }
        }
        super.onDismiss(dialog)
    }

    override fun onDestroyView() {
        try { proveedor?.unbindAll() }
        catch (e: Throwable) { Traza.anota("CamaraSheet.unbind", e) }
        proveedor = null
        imageCapture = null
        super.onDestroyView()
    }
}
