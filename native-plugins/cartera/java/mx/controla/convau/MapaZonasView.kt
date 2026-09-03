package mx.controla.convau

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.util.AttributeSet
import android.view.Choreographer
import android.view.MotionEvent
import android.view.TextureView
import android.view.animation.PathInterpolator
import androidx.core.content.ContextCompat
import com.google.android.filament.Box
import com.google.android.filament.Camera
import com.google.android.filament.Engine
import com.google.android.filament.EntityManager
import com.google.android.filament.Filament
import com.google.android.filament.IndexBuffer
import com.google.android.filament.IndirectLight
import com.google.android.filament.LightManager
import com.google.android.filament.Material
import com.google.android.filament.MaterialInstance
import com.google.android.filament.MathUtils
import com.google.android.filament.RenderableManager
import com.google.android.filament.Renderer
import com.google.android.filament.Scene
import com.google.android.filament.SwapChain
import com.google.android.filament.Texture
import com.google.android.filament.TextureSampler
import com.google.android.filament.VertexBuffer
import com.google.android.filament.View as FilamentView
import com.google.android.filament.Viewport
import com.google.android.filament.android.TextureHelper
import com.google.android.filament.android.UiHelper
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs
import kotlin.math.sqrt

/**
 * MAPA DE ZONAS — maqueta en tres dimensiones.
 *
 * Cada colonia es un bloque biselado apoyado en un piso. Lo que se ve
 * es un volumen, no un color: la ALTURA dice cuántos clientes tiene la
 * zona, y un bloque más alto que otro se compara de un vistazo aunque
 * el teléfono esté al sol.
 *
 * POR QUÉ LA ALTURA Y NO EL COLOR. El mapa plano codificaba los
 * vencidos como intensidad de rojo, y quince manchas rojas de distinta
 * fuerza no se comparan: se confunden. Los vencidos salieron del mapa
 * a propósito —se ven al entrar a la colonia—, porque lo primero que
 * se hace al abrir Cartera no es cazar urgencias, es ubicar la zona en
 * la que se está gestionando hoy.
 *
 * LA GEOMETRÍA SE GENERA, NO SE MODELA. No hay un solo archivo 3D en
 * el proyecto: los bloques se extruyen de los polígonos que devuelve
 * Voronoi. Crear o borrar una zona rehace el reparto completo sin que
 * nada se solape, porque la forma del mapa es una consecuencia de los
 * datos y no un modelo dibujado a mano que habría que mantener.
 *
 * LA CÁMARA NO SE TOCA. Isométrica fija. Se usa caminando y con una
 * mano: un mapa que gira es un mapa donde hay que recolocarse cada
 * vez. Solo se mueve para volar a la zona tocada, y en 200 ms, porque
 * ese vuelo se ve cuarenta veces al día.
 *
 * QUÉ SIGUE IGUAL: el contrato con JS entero. Zona con los mismos
 * campos, aplicar() con la misma firma, onZonaTocada, reiniciarZoom().
 * Kotlin no calcula un solo dato de negocio, igual que antes.
 */
class MapaZonasView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : TextureView(context, attrs) {

    companion object {
        /**
         * ¿Cargó la librería nativa de Filament?
         *
         * Filament.init() hace System.loadLibrary, y eso lanza
         * UnsatisfiedLinkError —un Error, no una Exception— cuando la
         * .so no está en el APK para el ABI del equipo. Al estar en el
         * init del companion, ese fallo ocurre al INICIALIZAR LA CLASE:
         * sale como ExceptionInInitializerError desde el constructor,
         * el inflador lo envuelve en InflateException y se lleva la
         * Activity entera por delante. Una pantalla de cobro muerta por
         * una librería de dibujo.
         *
         * Así que se pregunta en vez de suponer, y el motivo se guarda
         * para poder decirlo.
         */
        private var libFallo: String? = null
        private var libOk = false

        init {
            try {
                Filament.init()
                libOk = true
            } catch (t: Throwable) {
                libOk = false
                libFallo = t.javaClass.simpleName + (t.message?.let { ": $it" } ?: "")
            }
        }

        /** Lado del plano en unidades de escena. El resto se mide contra esto. */
        private const val LADO = 10f

        /** Alto del bloque más poblado y del más flaco, en las mismas unidades. */
        private const val ALTO_MAX = 2.6f
        private const val ALTO_MIN = 0.34f

        /** Bloque de una zona sin clientes con el filtro puesto. */
        private const val ALTO_APAGADO = 0.12f

        /** Cuánto se mete la cara superior respecto a la base: el chaflán. */
        private const val BISEL = 0.055f
        private const val BISEL_ALTO = 0.10f

        /** Hueco entre bloques, para que se lean como piezas y no como sectores. */
        private const val HUECO = 0.035f
    }

    /**
     * Una zona, ya resuelta por JS. Kotlin no calcula nada de esto: ni
     * cuántos faltan, ni cuánto dinero, ni dónde va el bloque.
     */
    data class Zona(
        val clave: String,
        val nombre: String,
        /** Posición en el plano, 0..1. La colocó el gestor. */
        val x: Double,
        val y: Double,
        val pendientes: Int,
        val total: Int,
        /** Nivel de urgencia ya decidido por JS: "bad", "warn" u "ok". */
        val nivel: String,
        /** Texto del renglón chico, ya redactado por JS. */
        val pie: String,
        /** Color del calor. Lo manda CarteraSheet; el bloque es neutro. */
        val color: Int,
        /**
         * ¿Tiene clientes con el filtro puesto? El mapa dibuja SIEMPRE
         * todas las zonas para no cambiar de forma al filtrar. Una zona
         * vacía se queda como bloque bajo y apagado: sigue estando y
         * sigue respondiendo al dedo, pero no se puede abrir.
         */
        val activa: Boolean = true,
    )

    // ── MOTOR ────────────────────────────────────────────────────────
    /**
     * TODO LO DE FILAMENT QUE SE CREA DE GOLPE, EN UN SOLO SITIO.
     *
     * Antes eran seis propiedades sueltas con `Engine.create()` en la
     * primera. Un inicializador de propiedad que lanza hace que lance
     * el CONSTRUCTOR, y el constructor de una vista lo llama el
     * inflador: eso sale como `InflateException` en `setContentView` y
     * mata la Activity. Cartera entera no abría por el mapa.
     *
     * Metidas aquí, las seis se crean dentro de un try/catch y lo peor
     * que puede pasar es que el mapa no salga.
     */
    private class Nucleo {
        val engine: Engine = Engine.create()
        val renderer: Renderer = engine.createRenderer()
        val escena: Scene = engine.createScene()
        val vista: FilamentView = engine.createView()
        val camaraEntidad: Int = EntityManager.get().create()
        val camara: Camera = engine.createCamera(camaraEntidad)
        val solEntidad: Int = EntityManager.get().create()
        val rellenoEntidad: Int = EntityManager.get().create()
    }

    /**
     * Qué salió mal al arrancar el motor, con el PASO dentro.
     *
     * Se declara ANTES que `nucleo` a propósito: en Kotlin las
     * propiedades se inicializan en orden de declaración, y ponerla
     * debajo la dejaría en null justo después de que el catch la
     * escribiera.
     */
    private var fallo: String? = null

    private val nucleo: Nucleo? = when {
        !libOk -> {
            fallo = "cargar la librería nativa · " + (libFallo ?: "sin motivo")
            null
        }
        else -> try {
            Nucleo()
        } catch (t: Throwable) {
            fallo = "crear el motor · " + t.javaClass.simpleName +
                (t.message?.let { ": $it" } ?: "")
            null
        }
    }

    // Los cincuenta usos de `engine` repartidos por el archivo siguen
    // escritos igual: lo que cambia es de dónde sale. Si `nucleo` fuera
    // null, `destruido` ya está puesto y ninguna de estas líneas llega
    // a ejecutarse.
    private val engine: Engine get() = nucleo!!.engine
    private val renderer: Renderer get() = nucleo!!.renderer
    private val escena: Scene get() = nucleo!!.escena
    private val vista: FilamentView get() = nucleo!!.vista
    private val camaraEntidad: Int get() = nucleo!!.camaraEntidad
    private val camara: Camera get() = nucleo!!.camara
    private val solEntidad: Int get() = nucleo!!.solEntidad
    private val rellenoEntidad: Int get() = nucleo!!.rellenoEntidad

    private var swapChain: SwapChain? = null
    private val uiHelper = UiHelper(UiHelper.ContextErrorPolicy.DONT_CHECK)
    private val choreographer = Choreographer.getInstance()

    private var matBloque: Material? = null
    private var matRotulo: Material? = null
    private var luzIndirecta: IndirectLight? = null

    /**
     * Lo que hay que enseñarle al gestor si el mapa no pudo arrancar.
     * null = arrancó bien. Lo lee CarteraSheet.
     */
    fun problema(): String? = fallo

    /**
     * El engine está destruido y esta vista ya no dibuja nunca más.
     *
     * Existe porque destruir el Engine y volver a postear el fotograma
     * son dos caminos distintos que se cruzan: onDetachedFromWindow
     * suelta la superficie, onAttachedToWindow vuelve a pedir
     * fotogramas, y un beginFrame sobre un engine muerto NO lanza una
     * excepción de Kotlin — cierra el proceso desde la capa nativa, sin
     * traza que leer. Así que el engine ya no se destruye al
     * desprenderse: lo destruye destruir(), que llama CarteraSheet en
     * su onDestroy, y esta bandera cierra la puerta para siempre.
     */
    private var destruido = false

    /** Todo lo que hay que destruir cuando el mapa se va de pantalla. */
    private val entidades = ArrayList<Int>()
    private val buffersVertices = ArrayList<VertexBuffer>()
    private val buffersIndices = ArrayList<IndexBuffer>()
    private val instancias = ArrayList<MaterialInstance>()
    private val texturas = ArrayList<Texture>()

    // ── DATOS ────────────────────────────────────────────────────────
    private var zonas: List<Zona> = emptyList()
    private var celdas: List<Voronoi.Celda> = emptyList()
    private var huellaZonas: String = ""
    private var huellaClaves: String = ""

    /** Alto final de cada bloque y su silueta en pantalla, para el dedo. */
    private val altos = HashMap<String, Float>()
    private val siluetaEnPantalla = HashMap<String, List<Voronoi.Punto>>()
    private val instanciaPorClave = HashMap<String, MaterialInstance>()

    /** Claves que coinciden con la búsqueda; null = sin búsqueda activa. */
    private var resaltadas: Set<String>? = null

    var onZonaTocada: ((String) -> Unit)? = null

    // ── CÁMARA ───────────────────────────────────────────────────────
    // Isométrica de manual: 45° en planta y 35.264° de altura, que es
    // el ángulo con el que las tres aristas de un cubo miden igual.
    private val dirOjo = floatArrayOf(0.7071f, 0.8165f, 0.7071f)
    private var centroX = 0f
    private var centroZ = 0f
    /** Mitad del ancho que abarca la cámara ortográfica. El zoom es esto. */
    private var medioAncho = LADO * 0.62f
    private var animCamara: ValueAnimator? = null
    private val curva = PathInterpolator(0.2f, 0.85f, 0.15f, 1f)

    /** 0..1 — avance de la entrada. Los bloques crecen desde el piso. */
    private var entrada = 1f
    private var animEntrada: ValueAnimator? = null

    private val colFondo = ContextCompat.getColor(context, R.color.cau_background)
    private val colTexto = ContextCompat.getColor(context, R.color.cau_on_surface)
    private val colApagado = ContextCompat.getColor(context, R.color.cau_on_surface_muted)
    private val colBloque = ContextCompat.getColor(context, R.color.cau_surface_container_high)
    private val colRealce = ContextCompat.getColor(context, R.color.cau_primary)

    private val fotograma = object : Choreographer.FrameCallback {
        override fun doFrame(frameTimeNanos: Long) {
            if (destruido) return
            choreographer.postFrameCallback(this)
            val sc = swapChain ?: return
            if (!uiHelper.isReadyToRender) return
            if (renderer.beginFrame(sc, frameTimeNanos)) {
                renderer.render(vista)
                renderer.endFrame()
            }
        }
    }

    init {
        isOpaque = false
        if (nucleo == null) {
            // Sin motor no hay nada que arrancar. `destruido` cierra de
            // una vez todas las puertas de entrada: aplicar, resaltar,
            // el fotograma, el dedo. La vista se queda transparente y el
            // fondo del layout es lo que se ve. Cartera abre igual.
            destruido = true
        } else {
        vista.camera = camara
        vista.scene = escena
        vista.blendMode = FilamentView.BlendMode.TRANSLUCENT
        // El fondo lo pinta el drawable del layout (cr_bg_mapa), que es
        // quien redondea las esquinas. Aquí se limpia a transparente.
        //
        // clearColor es un double[], no un float[]: lo dijo el
        // compilador, no la documentación. Es de las pocas cosas de esta
        // API que no siguen el patrón del resto.
        renderer.clearOptions = renderer.clearOptions.apply {
            clear = true
            clearColor = doubleArrayOf(0.0, 0.0, 0.0, 0.0)
        }

        // LAS SOMBRAS NO SE ENCIENDEN A MANO. Aquí había un
        // `vista.isShadowingEnabled = true` y no compila: en 1.71.6 el
        // setter es de paquete, no público. Da igual — vienen
        // encendidas de fábrica, así que la línea solo declaraba una
        // intención que ya estaba cumplida. La maqueta sigue con su
        // sombra; si algún día dejaran de verse, se mira aquí primero.

        uiHelper.renderCallback = object : UiHelper.RendererCallback {
            override fun onNativeWindowChanged(surface: android.view.Surface) {
                swapChain?.let { engine.destroySwapChain(it) }
                swapChain = engine.createSwapChain(surface)
            }

            override fun onDetachedFromSurface() {
                swapChain?.let {
                    engine.destroySwapChain(it)
                    engine.flushAndWait()
                    swapChain = null
                }
            }

            override fun onResized(width: Int, height: Int) {
                vista.viewport = Viewport(0, 0, width, height)
                encuadrar(width, height)
            }
        }
        uiHelper.attachTo(this)

        // Cargar materiales y montar la escena también va dentro del
        // try: un .filamat de otra version, un asset que no viajo en el
        // APK o una malla mal armada NO pueden costar la pantalla.
        try {
            cargarMateriales()
            encenderLuces()
            construirPiso()
            if (matBloque == null) {
                fallo = "leer los materiales · no cargo cr_maqueta.filamat"
            }
        } catch (t: Throwable) {
            fallo = "montar la escena · " + t.javaClass.simpleName +
                (t.message?.let { ": $it" } ?: "")
            destruido = true
        }
        }
    }

    /**
     * Los materiales llegan compilados como .filamat desde assets. Se
     * compilan en el workflow con matc, contra la misma versión de
     * Filament que el AAR: un .filamat de otra versión no carga.
     */
    private fun cargarMateriales() {
        matBloque = leerMaterial("cr_maqueta.filamat")
        matRotulo = leerMaterial("cr_rotulo.filamat")
        luzIndirecta = luzDeEstudio()
        luzIndirecta?.let { escena.indirectLight = it }
    }

    private fun leerMaterial(nombre: String): Material? = try {
        val bytes = context.assets.open(nombre).use { it.readBytes() }
        val buf = ByteBuffer.allocateDirect(bytes.size).order(ByteOrder.nativeOrder())
        buf.put(bytes).flip()
        Material.Builder().payload(buf, buf.remaining()).build(engine)
    } catch (e: Exception) {
        null
    }

    /**
     * La luz de ambiente, escrita a mano en vez de sacada de una HDR.
     *
     * El paquete original la generaba con cmgen a partir de una imagen
     * HDR descargada en el CI, y la cargaba con KTX1Loader. Eso metía
     * tres cosas que se pueden romper solas: una descarga que puede
     * caerse, un nombre de archivo que elige cmgen y nadie controla, y
     * la dependencia filament-utils entera —que arrastra gltfio— para
     * usar un solo cargador.
     *
     * Un cielo de estudio no necesita nada de eso: es gris, claro
     * arriba y oscuro abajo. Eso son DOS términos de armónicos
     * esféricos, y se escriben aquí. Banda 2 = 4 coeficientes por 3
     * canales: el constante y el de la vertical; los otros dos, en
     * cero, que es lo que hace que la luz no venga de ningún lado en
     * particular.
     *
     * Si el engine lo rechazara, devuelve null y la escena se queda
     * con el sol y el relleno: más contrastada, nunca negra.
     */
    private fun luzDeEstudio(): IndirectLight? = try {
        IndirectLight.Builder()
            .irradiance(
                2,
                floatArrayOf(
                    // L00 — el gris de fondo, igual en los tres canales.
                    0.62f, 0.62f, 0.64f,
                    // L1-1 — la vertical. Positivo = más luz desde arriba.
                    0.34f, 0.34f, 0.36f,
                    // L10 y L11 — sin dirección horizontal preferida.
                    0f, 0f, 0f,
                    0f, 0f, 0f,
                ),
            )
            .intensity(26_000f)
            .build(engine)
    } catch (e: Exception) {
        null
    }

    /**
     * Una sola luz direccional, blanca y dura, tirando sombra. Es lo
     * que hace que un bloque alto se distinga de uno bajo: sin sombra
     * propia, la maqueta se aplana y volvemos al mapa de antes.
     */
    private fun encenderLuces() {
        LightManager.Builder(LightManager.Type.SUN)
            .color(1f, 1f, 1f)
            .intensity(90_000f)
            .direction(-0.5f, -1f, -0.4f)
            .castShadows(true)
            .sunAngularRadius(0.6f)
            .build(engine, solEntidad)
        escena.addEntity(solEntidad)

        // RELLENO desde el lado contrario, sin sombra y a un quinto de
        // fuerza. Existe porque el ambiente ya no viene de una imagen:
        // si los armónicos de luzDeEstudio() fallaran, la cara que
        // queda de espaldas al sol se iría a negro y el bloque se
        // leería como un agujero. Con esto, lo peor que pasa es que la
        // maqueta salga más contrastada de la cuenta.
        LightManager.Builder(LightManager.Type.DIRECTIONAL)
            .color(1f, 1f, 1f)
            .intensity(18_000f)
            .direction(0.6f, -0.45f, 0.55f)
            .castShadows(false)
            .build(engine, rellenoEntidad)
        escena.addEntity(rellenoEntidad)
    }

    // ── MALLAS ───────────────────────────────────────────────────────
    /**
     * Acumula triángulos con normal por cara. Sin compartir vértices a
     * propósito: el bisel solo se ve si cada cara tiene su propia
     * normal, y compartirlas redondearía justo el canto que atrapa la
     * luz.
     */
    private class Malla {
        val pos = ArrayList<Float>()
        val tan = ArrayList<Float>()
        val idx = ArrayList<Int>()
        private val q = FloatArray(4)

        fun triangulo(a: FloatArray, b: FloatArray, c: FloatArray) {
            var nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])
            var ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
            var nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            val n = sqrt(nx * nx + ny * ny + nz * nz)
            if (n < 1e-8f) return
            nx /= n; ny /= n; nz /= n

            // Una tangente cualquiera perpendicular a la normal: el
            // material no usa mapas, solo necesita el marco completo.
            var tx = -nz; var ty = 0f; var tz = nx
            val t = sqrt(tx * tx + ty * ty + tz * tz)
            if (t < 1e-6f) { tx = 1f; ty = 0f; tz = 0f } else { tx /= t; tz /= t }
            val bx = ny * tz - nz * ty
            val by = nz * tx - nx * tz
            val bz = nx * ty - ny * tx
            MathUtils.packTangentFrame(tx, ty, tz, bx, by, bz, nx, ny, nz, q)

            val base = pos.size / 3
            for (p in arrayOf(a, b, c)) {
                pos.add(p[0]); pos.add(p[1]); pos.add(p[2])
                tan.add(q[0]); tan.add(q[1]); tan.add(q[2]); tan.add(q[3])
            }
            idx.add(base); idx.add(base + 1); idx.add(base + 2)
        }
    }

    private fun subirMalla(m: Malla, color: Int, rugosidad: Float, sombra: Boolean): Int {
        val mat = matBloque ?: return 0
        val n = m.pos.size / 3
        val vtx = ByteBuffer.allocateDirect(n * 28).order(ByteOrder.nativeOrder())
        for (i in 0 until n) {
            vtx.putFloat(m.pos[i * 3]); vtx.putFloat(m.pos[i * 3 + 1]); vtx.putFloat(m.pos[i * 3 + 2])
            vtx.putFloat(m.tan[i * 4]); vtx.putFloat(m.tan[i * 4 + 1])
            vtx.putFloat(m.tan[i * 4 + 2]); vtx.putFloat(m.tan[i * 4 + 3])
        }
        vtx.flip()
        val ind = ByteBuffer.allocateDirect(m.idx.size * 4).order(ByteOrder.nativeOrder())
        for (v in m.idx) ind.putInt(v)
        ind.flip()

        val vb = VertexBuffer.Builder()
            .bufferCount(1)
            .vertexCount(n)
            .attribute(VertexBuffer.VertexAttribute.POSITION, 0, VertexBuffer.AttributeType.FLOAT3, 0, 28)
            .attribute(VertexBuffer.VertexAttribute.TANGENTS, 0, VertexBuffer.AttributeType.FLOAT4, 12, 28)
            .build(engine)
        vb.setBufferAt(engine, 0, vtx)
        val ib = IndexBuffer.Builder()
            .indexCount(m.idx.size)
            .bufferType(IndexBuffer.Builder.IndexType.UINT)
            .build(engine)
        ib.setBuffer(engine, ind)

        val mi = mat.createInstance()
        val lin = FloatArray(3)
        aLineal(color, lin)
        mi.setParameter("baseColor", lin[0], lin[1], lin[2])
        mi.setParameter("roughness", rugosidad)
        mi.setParameter("metallic", 0f)
        mi.setParameter("emisivo", 0f)

        val ent = EntityManager.get().create()
        // Componente de transformación explícito: sin él no se puede
        // animar la altura del bloque, y RenderableManager no lo crea.
        engine.transformManager.create(ent)
        RenderableManager.Builder(1)
            .boundingBox(Box(0f, ALTO_MAX * 0.5f, 0f, LADO, ALTO_MAX, LADO))
            .geometry(0, RenderableManager.PrimitiveType.TRIANGLES, vb, ib, 0, m.idx.size)
            .material(0, mi)
            .castShadows(sombra)
            .receiveShadows(true)
            .build(engine, ent)

        escena.addEntity(ent)
        entidades.add(ent)
        buffersVertices.add(vb)
        buffersIndices.add(ib)
        instancias.add(mi)
        return ent
    }

    /** sRGB de los recursos a lineal, que es lo que el shader espera. */
    private fun aLineal(c: Int, salida: FloatArray) {
        val canal = intArrayOf(Color.red(c), Color.green(c), Color.blue(c))
        for (i in 0..2) {
            val v = canal[i] / 255f
            salida[i] = if (v <= 0.04045f) {
                v / 12.92f
            } else {
                Math.pow(((v + 0.055f) / 1.055f).toDouble(), 2.4).toFloat()
            }
        }
    }

    /**
     * El piso. Recibe la sombra de los bloques y no la proyecta: es lo
     * que da el asiento, sin lo cual los bloques flotan.
     */
    private fun construirPiso() {
        val m = Malla()
        val h = LADO / 2f
        val a = floatArrayOf(-h, 0f, -h)
        val b = floatArrayOf(-h, 0f, h)
        val c = floatArrayOf(h, 0f, h)
        val d = floatArrayOf(h, 0f, -h)
        m.triangulo(a, b, c)
        m.triangulo(a, c, d)
        subirMalla(m, colFondo, 0.95f, sombra = false)
    }

    /**
     * Un bloque: paredes rectas desde el piso, chaflán arriba y cara
     * superior plana. El chaflán es lo que separa una cara de otra
     * cuando la luz les llega casi igual.
     */
    private fun extruir(m: Malla, poli: List<Voronoi.Punto>, alto: Float) {
        if (poli.size < 3) return
        var cx = 0.0; var cz = 0.0
        for (p in poli) { cx += p.x; cz += p.y }
        cx /= poli.size; cz /= poli.size

        val altoPared = (alto - BISEL_ALTO).coerceAtLeast(alto * 0.35f)
        val n = poli.size
        val bajo = Array(n) { floatArrayOf(poli[it].x.toFloat(), 0f, poli[it].y.toFloat()) }
        val medio = Array(n) { floatArrayOf(poli[it].x.toFloat(), altoPared, poli[it].y.toFloat()) }
        val arriba = Array(n) {
            floatArrayOf(
                (cx + (poli[it].x - cx) * (1.0 - BISEL)).toFloat(),
                alto,
                (cz + (poli[it].y - cz) * (1.0 - BISEL)).toFloat(),
            )
        }

        for (i in 0 until n) {
            val j = (i + 1) % n
            m.triangulo(bajo[i], medio[i], medio[j])
            m.triangulo(bajo[i], medio[j], bajo[j])
            m.triangulo(medio[i], arriba[i], arriba[j])
            m.triangulo(medio[i], arriba[j], medio[j])
        }
        val centro = floatArrayOf(cx.toFloat(), alto, cz.toFloat())
        for (i in 0 until n) {
            m.triangulo(centro, arriba[i], arriba[(i + 1) % n])
        }
    }

    private val bloqueEntidad = HashMap<String, Int>()
    private val rotuloEntidad = HashMap<String, Int>()
    private val rotuloInstancia = HashMap<String, MaterialInstance>()
    private val topPorClave = HashMap<String, List<FloatArray>>()

    private val tintaRotulo = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = 64f
        typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        color = Color.WHITE
    }

    /**
     * El renglón chico. Blanco al 62%: se dibuja en el canal alfa de la
     * misma textura, así que la diferencia con el nombre tiene que
     * venir de aquí — el material solo tiene una tinta.
     */
    private val tintaPie = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = 44f
        typeface = Typeface.create("sans-serif", Typeface.NORMAL)
        color = Color.argb(158, 255, 255, 255)
    }

    /**
     * El nombre de la colonia, grabado en la cara superior.
     *
     * Va acostado en el plano y sin iluminar: un rótulo que se apaga
     * cuando el bloque queda de espaldas a la luz es un rótulo que no
     * se lee, y el nombre es lo único que este mapa dice siempre.
     */
    private fun rotular(
        clave: String,
        nombre: String,
        pie: String,
        cx: Float,
        cz: Float,
        alto: Float,
        cupo: Float,
    ) {
        val mat = matRotulo ?: return
        val ancho = tintaRotulo.measureText(nombre)
        if (ancho <= 0f) return
        val fm = tintaRotulo.fontMetrics
        val altoTexto = fm.descent - fm.ascent

        // EL PIE VUELVE AL RÓTULO. Lo manda JS ya redactado: "3
        // vencidos", o el total de clientes cuando no hay ninguno. Va
        // aquí y no en otro sitio por la regla de la app: el color
        // nunca va solo. Si el bloque se tiñe de rojo, tiene que haber
        // una letra al lado que diga cuántos son — bajo el sol de
        // mediodía, y para quien no distingue rojo de naranja.
        val hayPie = pie.isNotBlank()
        val fmPie = tintaPie.fontMetrics
        val altoPie = if (hayPie) fmPie.descent - fmPie.ascent else 0f
        val anchoPie = if (hayPie) tintaPie.measureText(pie) else 0f

        val bmp = Bitmap.createBitmap(
            (maxOf(ancho, anchoPie) + 16f).toInt().coerceAtLeast(2),
            (altoTexto + altoPie + 10f).toInt().coerceAtLeast(2),
            Bitmap.Config.ARGB_8888,
        )
        val lienzo = Canvas(bmp)
        lienzo.drawText(nombre, 8f, -fm.ascent + 4f, tintaRotulo)
        if (hayPie) {
            lienzo.drawText(pie, 8f, altoTexto - fmPie.ascent + 4f, tintaPie)
        }

        val tex = Texture.Builder()
            .width(bmp.width).height(bmp.height).levels(1)
            .sampler(Texture.Sampler.SAMPLER_2D)
            .format(Texture.InternalFormat.RGBA8)
            .build(engine)
        TextureHelper.setBitmap(engine, tex, 0, bmp)
        texturas.add(tex)

        // Se mide contra el hueco de la celda: en una colonia estrecha
        // el rótulo se encoge en vez de desbordarse a la vecina.
        // La altura del cartel se mide contra UN renglón, no contra el
        // bitmap entero: si no, añadir el pie repartía los mismos 0.62
        // entre dos líneas y el nombre de la colonia salía un 40% más
        // chico. El pie hace crecer el cartel hacia abajo; el nombre
        // mide siempre lo mismo, lleve pie o no.
        val altoUnRenglon = altoTexto + 8f
        var h = 0.62f * bmp.height / altoUnRenglon
        var w = h * bmp.width / bmp.height
        if (w > cupo) { val k = cupo / w; w *= k; h *= k }

        val rx = 0.7071f; val rz = -0.7071f
        val sx = -0.7071f; val sz = -0.7071f
        val y = alto + 0.012f
        val esq = arrayOf(
            floatArrayOf(cx - rx * w / 2 - sx * h / 2, y, cz - rz * w / 2 - sz * h / 2, 0f, 0f),
            floatArrayOf(cx + rx * w / 2 - sx * h / 2, y, cz + rz * w / 2 - sz * h / 2, 1f, 0f),
            floatArrayOf(cx + rx * w / 2 + sx * h / 2, y, cz + rz * w / 2 + sz * h / 2, 1f, 1f),
            floatArrayOf(cx - rx * w / 2 + sx * h / 2, y, cz - rz * w / 2 + sz * h / 2, 0f, 1f),
        )

        val vtx = ByteBuffer.allocateDirect(4 * 20).order(ByteOrder.nativeOrder())
        for (e in esq) {
            vtx.putFloat(e[0]); vtx.putFloat(e[1]); vtx.putFloat(e[2])
            vtx.putFloat(e[3]); vtx.putFloat(e[4])
        }
        vtx.flip()
        val ind = ByteBuffer.allocateDirect(6 * 4).order(ByteOrder.nativeOrder())
        for (v in intArrayOf(0, 2, 1, 0, 3, 2)) ind.putInt(v)
        ind.flip()

        val vb = VertexBuffer.Builder()
            .bufferCount(1).vertexCount(4)
            .attribute(VertexBuffer.VertexAttribute.POSITION, 0, VertexBuffer.AttributeType.FLOAT3, 0, 20)
            .attribute(VertexBuffer.VertexAttribute.UV0, 0, VertexBuffer.AttributeType.FLOAT2, 12, 20)
            .build(engine)
        vb.setBufferAt(engine, 0, vtx)
        val ib = IndexBuffer.Builder().indexCount(6)
            .bufferType(IndexBuffer.Builder.IndexType.UINT).build(engine)
        ib.setBuffer(engine, ind)

        val mi = mat.createInstance()
        val lin = FloatArray(3)
        aLineal(colTexto, lin)
        mi.setParameter("tinta", lin[0], lin[1], lin[2])
        mi.setParameter("opacidad", 1f)
        mi.setParameter(
            "rotulo", tex,
            TextureSampler(
                TextureSampler.MinFilter.LINEAR,
                TextureSampler.MagFilter.LINEAR,
                TextureSampler.WrapMode.CLAMP_TO_EDGE,
            ),
        )

        val ent = EntityManager.get().create()
        engine.transformManager.create(ent)
        RenderableManager.Builder(1)
            .boundingBox(Box(cx, y, cz, w, 0.05f, h))
            .geometry(0, RenderableManager.PrimitiveType.TRIANGLES, vb, ib, 0, 6)
            .material(0, mi)
            .castShadows(false)
            .receiveShadows(false)
            .priority(6)
            .build(engine, ent)

        escena.addEntity(ent)
        entidades.add(ent)
        buffersVertices.add(vb)
        buffersIndices.add(ib)
        instancias.add(mi)
        rotuloEntidad[clave] = ent
        rotuloInstancia[clave] = mi
    }

    // ── DATOS ENTRANDO ───────────────────────────────────────────────
    fun aplicar(nuevas: List<Zona>) {
        if (destruido) return
        zonas = nuevas
        celdas = if (nuevas.isEmpty()) emptyList()
        else Voronoi.celdas(nuevas.map { Voronoi.Sitio(it.clave, it.x, it.y) })
        reiniciarZoom()

        // Se rehace la maqueta cuando cambia algo que tiene forma: qué
        // zonas hay, cuántos clientes tienen —que es la altura— o si el
        // filtro las dejó vacías. Un cobro que no mueve ninguna de las
        // tres no reconstruye nada.
        val forma = nuevas.joinToString("|") { it.clave + ":" + it.total + ":" + it.activa }
        val soloClaves = nuevas.joinToString("|") { it.clave }
        if (forma != huellaZonas) {
            val eranOtras = soloClaves != huellaClaves
            huellaZonas = forma
            huellaClaves = soloClaves
            reconstruir()
            // La entrada solo se anima cuando cambia el reparto. Correrla
            // en cada actualización haría parpadear el mapa entero:
            // parecería que se recarga solo.
            if (eranOtras) animarEntrada()
        }
    }

    private fun reconstruir() {
        limpiarEscena()
        construirPiso()
        bloqueEntidad.clear(); rotuloEntidad.clear()
        rotuloInstancia.clear(); instanciaPorClave.clear()
        altos.clear(); topPorClave.clear()
        if (celdas.isEmpty()) return

        val porClave = zonas.associateBy { it.clave }
        val techo = zonas.maxOfOrNull { it.total } ?: 1

        for (celda in celdas) {
            val z = porClave[celda.clave] ?: continue
            if (celda.poligono.size < 3) continue

            var cx = 0.0; var cz = 0.0
            for (p in celda.poligono) { cx += p.x; cz += p.y }
            cx /= celda.poligono.size; cz /= celda.poligono.size

            // A unidades de escena, con el hueco que separa una pieza de
            // la vecina: compartiendo arista se leería como un diagrama
            // de sectores y no como quince piezas que se pueden tocar.
            val poli = celda.poligono.map {
                Voronoi.Punto(
                    ((cx + (it.x - cx) * (1.0 - HUECO)) - 0.5) * LADO,
                    ((cz + (it.y - cz) * (1.0 - HUECO)) - 0.5) * LADO,
                )
            }

            // Raíz cuadrada y no proporción directa: con 341 clientes en
            // una colonia y 14 en otra, la proporción directa dejaría a
            // la chica pegada al piso y sin nombre legible.
            val alto = if (!z.activa || z.total <= 0) ALTO_APAGADO
            else ALTO_MIN + (ALTO_MAX - ALTO_MIN) * sqrt(z.total.toFloat() / techo)
            altos[z.clave] = alto

            val m = Malla()
            extruir(m, poli, alto)
            val ent = subirBloque(m, colorDeBloque(z), z.clave)
            bloqueEntidad[z.clave] = ent

            val wcx = poli.sumOf { it.x }.toFloat() / poli.size
            val wcz = poli.sumOf { it.y }.toFloat() / poli.size
            topPorClave[z.clave] = poli.map {
                floatArrayOf(it.x.toFloat(), alto, it.y.toFloat())
            }

            // Cupo del rótulo: lo que mide la celda en la dirección en
            // que el texto corre en pantalla.
            var min = Float.MAX_VALUE; var max = -Float.MAX_VALUE
            for (p in poli) {
                val proy = (p.x * 0.7071 - p.y * 0.7071).toFloat()
                if (proy < min) min = proy
                if (proy > max) max = proy
            }
            if (z.activa) rotular(z.clave, z.nombre, z.pie, wcx, wcz, alto, (max - min) * 0.82f)
        }
        proyectarSiluetas()

        // EL RESALTE SE REPONE AQUÍ. reconstruir() acaba de recrear
        // todas las MaterialInstance con su color de origen y todas las
        // transformaciones en identidad, así que sin esta línea el
        // resalte se perdía en CADA tecla: buscar cambia `activa`,
        // `activa` entra en la huella, la huella dispara reconstruir, y
        // el hundido de las colonias sin coincidencia desaparecía justo
        // después de aparecer.
        if (resaltadas != null) resaltar(resaltadas) else aplicarAlturas()
    }

    /**
     * DE QUÉ COLOR VA UN BLOQUE.
     *
     * El paquete original los dejaba todos neutros y sacaba los
     * vencidos del mapa, con este argumento: quince manchas rojas de
     * distinta fuerza no se comparan, se confunden. El argumento es
     * bueno y va contra una RAMPA continua — pero `nivel` no es una
     * rampa: son tres cubetas que decide JS (bad ≥35% de cobrables
     * vencidos, warn ≥15%, ok el resto). Tres colores discretos sí se
     * comparan.
     *
     * Y hacía falta devolverlos, porque la altura dice `total`, que es
     * un dato FIJO de la colonia: no se mueve al cobrar, no se mueve
     * en toda la semana. Sin color, el mapa se vería igual el lunes a
     * las ocho que el viernes a las siete.
     *
     * El tinte va MEZCLADO sobre el gris del bloque, no puesto encima:
     * un bloque de rojo pleno bajo luz de estudio deja de leerse como
     * maqueta. Y `ok` no se tiñe nada — así lo que resalta es el
     * trabajo pendiente, no el mapa entero.
     */
    private fun colorDeBloque(z: Zona): Int {
        if (!z.activa) return colApagado
        val fuerza = when (z.nivel) {
            "bad" -> 0.55f
            "warn" -> 0.38f
            else -> 0f
        }
        return mezclar(colBloque, z.color, fuerza)
    }

    private fun mezclar(base: Int, tinte: Int, k: Float): Int {
        if (k <= 0f) return base
        val j = 1f - k
        return Color.rgb(
            (Color.red(base) * j + Color.red(tinte) * k).toInt().coerceIn(0, 255),
            (Color.green(base) * j + Color.green(tinte) * k).toInt().coerceIn(0, 255),
            (Color.blue(base) * j + Color.blue(tinte) * k).toInt().coerceIn(0, 255),
        )
    }

    private fun subirBloque(m: Malla, color: Int, clave: String): Int {
        val antes = instancias.size
        val ent = subirMalla(m, color, 0.62f, sombra = true)
        if (instancias.size > antes) instanciaPorClave[clave] = instancias.last()
        return ent
    }

    private fun animarEntrada() {
        animEntrada?.cancel()
        entrada = 0f
        animEntrada = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 520
            interpolator = curva
            addUpdateListener {
                entrada = it.animatedValue as Float
                aplicarAlturas()
            }
            start()
        }
    }

    /**
     * Los bloques crecen desde el piso escalando su transformación, no
     * regenerando la malla: rehacer quince geometrías por fotograma
     * costaría más que todo lo que dibuja esta vista junta.
     */
    private fun aplicarAlturas() {
        val tm = engine.transformManager
        for ((clave, ent) in bloqueEntidad) {
            val objetivo = factorDe(clave)
            val s = (entrada * objetivo).coerceAtLeast(0.001f)
            val ti = tm.getInstance(ent)
            if (ti != 0) tm.setTransform(ti, escalaY(s))
        }
        for ((clave, ent) in rotuloEntidad) {
            val alto = altos[clave] ?: continue
            val s = (entrada * factorDe(clave)).coerceAtLeast(0.001f)
            val ti = tm.getInstance(ent)
            if (ti != 0) tm.setTransform(ti, subirY(-(1f - s) * alto))
        }
    }

    /** 1 si la zona cuenta ahora mismo; hundida si la búsqueda la excluye. */
    private fun factorDe(clave: String): Float {
        val r = resaltadas ?: return 1f
        return if (r.contains(clave)) 1f else 0.22f
    }

    private fun escalaY(s: Float) = floatArrayOf(
        1f, 0f, 0f, 0f,
        0f, s, 0f, 0f,
        0f, 0f, 1f, 0f,
        0f, 0f, 0f, 1f,
    )

    private fun subirY(dy: Float) = floatArrayOf(
        1f, 0f, 0f, 0f,
        0f, 1f, 0f, 0f,
        0f, 0f, 1f, 0f,
        0f, dy, 0f, 1f,
    )

    // ── BÚSQUEDA ─────────────────────────────────────────────────────
    /**
     * Resalta las colonias donde hay coincidencias.
     *
     * El buscador es lo único que quedó encima del mapa, así que tiene
     * que valer su espacio: al escribir, las zonas sin coincidencia se
     * hunden y se apagan, y las que sí quedan altas y encendidas. Lo
     * que se busca deja de ser una lista que hay que leer y pasa a ser
     * una forma que se ve.
     *
     * @param claves null para volver al mapa completo.
     */
    fun resaltar(claves: Set<String>?) {
        if (destruido) return
        resaltadas = claves
        val lin = FloatArray(3)
        for ((clave, mi) in instanciaPorClave) {
            val dentro = claves == null || claves.contains(clave)
            val z = zonas.firstOrNull { it.clave == clave }
            // El color de coincidencia se MEZCLA con el del nivel, no lo
            // sustituye: si al buscar una colonia perdiera su rojo, el
            // buscador estaría escondiendo justo el dato por el que se
            // busca esa colonia.
            val base = when {
                !dentro -> colApagado
                z == null -> if (claves != null) colRealce else colBloque
                claves != null -> mezclar(colorDeBloque(z), colRealce, 0.35f)
                else -> colorDeBloque(z)
            }
            aLineal(base, lin)
            mi.setParameter("baseColor", lin[0], lin[1], lin[2])
            mi.setParameter("emisivo", if (dentro && claves != null) 0.35f else 0f)
        }
        for ((clave, mi) in rotuloInstancia) {
            val dentro = claves == null || claves.contains(clave)
            mi.setParameter("opacidad", if (dentro) 1f else 0.18f)
        }
        aplicarAlturas()
    }

    // ── CÁMARA ───────────────────────────────────────────────────────
    private fun encuadrar(ancho: Int, altoPx: Int) {
        if (ancho <= 0 || altoPx <= 0) return
        val aspecto = ancho.toDouble() / altoPx.toDouble()
        camara.setProjection(
            Camera.Projection.ORTHO,
            -medioAncho.toDouble(), medioAncho.toDouble(),
            -(medioAncho / aspecto), (medioAncho / aspecto),
            0.5, 60.0,
        )
        colocarCamara()
    }

    private fun colocarCamara() {
        val d = 18f
        camara.lookAt(
            (centroX + dirOjo[0] * d).toDouble(),
            (dirOjo[1] * d).toDouble(),
            (centroZ + dirOjo[2] * d).toDouble(),
            centroX.toDouble(), 0.0, centroZ.toDouble(),
            0.0, 1.0, 0.0,
        )
        proyectarSiluetas()
    }

    /**
     * Dónde cae cada cara superior en la pantalla.
     *
     * El dedo se prueba contra la cara de ARRIBA y no contra la huella
     * en el piso: con bloques de alturas distintas, el píxel que se
     * toca de un bloque alto está por encima de su propia huella, y
     * probar contra el piso abriría la colonia de atrás.
     */
    private fun proyectarSiluetas() {
        siluetaEnPantalla.clear()
        val w = width; val h = height
        if (w <= 0 || h <= 0) return
        val aspecto = w.toDouble() / h.toDouble()
        val mAncho = medioAncho
        val mAlto = (medioAncho / aspecto).toFloat()

        // Base de la cámara: la misma que arma lookAt con up mundial.
        val n = sqrt(dirOjo[0] * dirOjo[0] + dirOjo[1] * dirOjo[1] + dirOjo[2] * dirOjo[2])
        val fx = -dirOjo[0] / n; val fy = -dirOjo[1] / n; val fz = -dirOjo[2] / n
        var rx = fz; val ry = 0f; var rz = -fx
        val rn = sqrt(rx * rx + rz * rz)
        rx /= rn; rz /= rn
        // u = r × f, que es la vertical de la pantalla en el mundo.
        val ux = ry * fz - rz * fy
        val uy = rz * fx - rx * fz
        val uz = rx * fy - ry * fx

        for ((clave, poli) in topPorClave) {
            val s = ArrayList<Voronoi.Punto>(poli.size)
            val k = factorDe(clave) * entrada
            for (p in poli) {
                val px = p[0] - centroX
                val py = p[1] * k
                val pz = p[2] - centroZ
                val vx = px * rx + py * ry + pz * rz
                val vy = px * ux + py * uy + pz * uz
                s.add(
                    Voronoi.Punto(
                        ((vx / mAncho) * 0.5 + 0.5) * w,
                        (0.5 - (vy / mAlto) * 0.5) * h,
                    )
                )
            }
            siluetaEnPantalla[clave] = s
        }
    }

    /** Vuelve el mapa a su encuadre normal. Lo llama CarteraSheet al volver. */
    fun reiniciarZoom() {
        if (destruido) return
        animCamara?.cancel()
        centroX = 0f
        centroZ = 0f
        medioAncho = LADO * 0.62f
        alpha = 1f
        encuadrar(width, height)
    }

    /**
     * Vuela a la zona y entra. 200 ms: este vuelo se ve cuarenta veces
     * al día, y lo que la primera vez se disfruta, la décima estorba.
     */
    private fun volarA(clave: String, luego: () -> Unit) {
        val poli = topPorClave[clave]
        if (poli == null) { luego(); return }
        var dx = 0f; var dz = 0f
        for (p in poli) { dx += p[0]; dz += p[2] }
        dx /= poli.size; dz /= poli.size

        val x0 = centroX; val z0 = centroZ; val m0 = medioAncho
        animCamara?.cancel()
        animCamara = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 200
            interpolator = curva
            addUpdateListener {
                val t = it.animatedValue as Float
                centroX = x0 + (dx - x0) * t
                centroZ = z0 + (dz - z0) * t
                medioAncho = m0 + (LADO * 0.30f - m0) * t
                encuadrar(width, height)
                alpha = 1f - 0.35f * t
            }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(a: android.animation.Animator) = luego()
            })
            start()
        }
    }

    // ── EL DEDO ──────────────────────────────────────────────────────
    private var abajoX = 0f
    private var abajoY = 0f

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (destruido) return false
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                abajoX = event.x; abajoY = event.y
                return true
            }
            MotionEvent.ACTION_UP -> {
                if (abs(event.x - abajoX) > 24f || abs(event.y - abajoY) > 24f) return true
                val clave = zonaEn(event.x, event.y) ?: return true
                val z = zonas.firstOrNull { it.clave == clave } ?: return true
                if (!z.activa) {
                    // Una zona que el filtro dejó vacía sigue estando y
                    // sigue respondiendo: se enciende y dice su nombre,
                    // pero no se puede abrir. Igual que un botón
                    // deshabilitado que no finge no existir.
                    parpadear(clave)
                    return true
                }
                volarA(clave) { onZonaTocada?.invoke(clave) }
                return true
            }
        }
        return super.onTouchEvent(event)
    }

    /**
     * Qué zona hay bajo el dedo. De adelante hacia atrás: en isométrica
     * el bloque que tapa a otro es el que está más cerca de la cámara,
     * y ése es el que se tocó.
     */
    private fun zonaEn(px: Float, py: Float): String? {
        proyectarSiluetas()
        val p = Voronoi.Punto(px.toDouble(), py.toDouble())
        return siluetaEnPantalla.entries
            .sortedByDescending { e ->
                val poli = topPorClave[e.key] ?: return@sortedByDescending -1.0
                poli.sumOf { (it[0] + it[2]).toDouble() } / poli.size
            }
            .firstOrNull { Voronoi.dentro(p, it.value) }
            ?.key
    }

    private fun parpadear(clave: String) {
        val mi = instanciaPorClave[clave] ?: return
        ValueAnimator.ofFloat(0.45f, 0f).apply {
            duration = 520
            addUpdateListener { mi.setParameter("emisivo", it.animatedValue as Float) }
            start()
        }
    }

    // ── CICLO DE VIDA ────────────────────────────────────────────────
    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        if (destruido) return
        choreographer.postFrameCallback(fotograma)
    }

    /**
     * Desprenderse NO destruye nada.
     *
     * Se suelta el fotograma y la superficie, que es lo único que deja
     * de tener sentido fuera de la ventana, y se para lo que estuviera
     * animando. Todo lo demás —engine, escena, mallas, texturas— sigue
     * en pie, porque una vista se puede desprender y volver a
     * engancharse, y la versión anterior destruía el engine al salir y
     * volvía a pedir fotogramas al entrar. Eso no da un error: cierra
     * la app desde la capa nativa.
     */
    override fun onDetachedFromWindow() {
        super.onDetachedFromWindow()
        choreographer.removeFrameCallback(fotograma)
        animEntrada?.cancel()
        animCamara?.cancel()
        if (!destruido) uiHelper.detach()
    }

    /**
     * Aquí sí se destruye todo. Lo llama CarteraSheet en su onDestroy,
     * que es el único momento en que se sabe que esta vista no vuelve.
     *
     * Es idempotente a propósito: onDestroy de una Activity puede
     * llegar más de una vez en el camino de recreación, y destruir el
     * mismo engine dos veces es otro cierre nativo.
     */
    fun destruir() {
        val n = nucleo
        if (n == null) { destruido = true; return }
        if (destruido) return
        destruido = true
        choreographer.removeFrameCallback(fotograma)
        animEntrada?.cancel()
        animCamara?.cancel()
        uiHelper.detach()
        limpiarEscena()
        matBloque?.let { engine.destroyMaterial(it) }
        matRotulo?.let { engine.destroyMaterial(it) }
        luzIndirecta?.let { engine.destroyIndirectLight(it) }
        escena.removeEntity(solEntidad)
        engine.lightManager.destroy(solEntidad)
        EntityManager.get().destroy(solEntidad)
        escena.removeEntity(rellenoEntidad)
        engine.lightManager.destroy(rellenoEntidad)
        EntityManager.get().destroy(rellenoEntidad)
        engine.destroyCameraComponent(camaraEntidad)
        EntityManager.get().destroy(camaraEntidad)
        engine.destroyView(vista)
        engine.destroyScene(escena)
        engine.destroyRenderer(renderer)
        engine.destroy()
    }

    private fun limpiarEscena() {
        for (e in entidades) {
            escena.removeEntity(e)
            engine.renderableManager.destroy(e)
            EntityManager.get().destroy(e)
        }
        entidades.clear()
        for (v in buffersVertices) engine.destroyVertexBuffer(v)
        buffersVertices.clear()
        for (i in buffersIndices) engine.destroyIndexBuffer(i)
        buffersIndices.clear()
        for (m in instancias) engine.destroyMaterialInstance(m)
        instancias.clear()
        for (t in texturas) engine.destroyTexture(t)
        texturas.clear()
    }
}
