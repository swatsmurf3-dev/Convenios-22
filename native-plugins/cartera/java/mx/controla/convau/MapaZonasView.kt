package mx.controla.convau

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.CornerPathEffect
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Typeface
import android.util.AttributeSet
import android.view.MotionEvent
import android.view.View
import android.view.animation.PathInterpolator
import androidx.core.content.ContextCompat
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * MAPA DE ZONAS — relieve bajo.
 *
 * Cada colonia es una manzana con su propia tinta, calles claras
 * grabadas encima y un canto que le da cuerpo. Se mira casi en
 * planta: el volumen está para que el mapa tenga materia, no para
 * decir un dato.
 *
 * POR QUÉ EL COLOR NO DICE NADA. El mapa anterior teñía las quince
 * celdas según sus vencidos, y con doce coloreadas ninguna destacaba:
 * el conjunto se leía como manchas. Aquí la tinta es CATEGÓRICA
 * —separa una manzana de su vecina, como en un atlas— y se reparte
 * por el orden geográfico en X, así que dos colonias pegadas casi
 * nunca caen en el mismo tono.
 *
 * Los vencidos salieron del mapa por completo: se ven al entrar a la
 * colonia. Lo primero que se hace al abrir Cartera no es cazar
 * urgencias, es ubicar la zona en la que se está gestionando hoy, y
 * para eso el rótulo dice cuántos clientes tiene en total.
 *
 * SE DIBUJA CON CANVAS. La versión con Filament pedía un motor 3D,
 * dos materiales compilados con matc y un entorno .ktx generado con
 * cmgen, todo dentro de un proyecto que el propio workflow escribe:
 * cuatro piezas que solo se podían probar compilando. Esto es el
 * mismo dibujo con la API que Android ya trae, sin dependencias, sin
 * pasos nuevos en el build y sin sumarle quince megas al APK.
 *
 * LA FORMA SALE DE LOS DATOS. No hay un solo polígono dibujado a
 * mano: las manzanas son las celdas que devuelve Voronoi. Crear o
 * borrar una zona rehace el reparto completo sin que nada se solape.
 *
 * QUÉ SIGUE IGUAL: el contrato con JS entero. Zona con los mismos
 * campos, aplicar() con la misma firma, resaltar(), reiniciarZoom(),
 * onZonaTocada, destruir() y problema(). Kotlin no calcula un solo
 * dato de negocio, igual que antes.
 */
class MapaZonasView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    companion object {
        /** Alto de la manzana más poblada, en fracción del lado. */
        private const val RELIEVE = 0.052f

        /** Alto de una zona que el filtro dejó vacía. */
        private const val RELIEVE_APAGADO = 0.010f

        /** Hueco entre manzanas, para que se lean como piezas. */
        private const val HUECO = 0.016

        /** v433 · Gala: un hueco apenas mayor, porque no hay relieve que separe. */
        private const val HUECO_GALA = 0.024

        /** v433 · Gala: tamaño (fracción del mapa) desde el que la manzana lleva su nombre. */
        private const val AREA_NOMBRE_GRANDE = 0.0485f
        private const val AREA_NOMBRE_MEDIO = 0.0234f

        /** Separación entre calles, en fracción del lado. */
        private const val PASO_CALLE = 0.118f

        /** Giro de la trama: ninguna ciudad tiene la retícula al norte. */
        private const val GIRO_CALLES = -7.0

        /**
         * Tintas de atlas: ocho tonos, bien separados por matiz y todos
         * al mismo valor para que ninguno pese más que otro. El naranja
         * de marca no está aquí a propósito — se reserva para el dato, y
         * si tiñera manzanas volveríamos a tener quince compitiendo.
         *
         * LOS COLORES VIVEN EN EL TEMA, no aquí. Escritos como literales
         * en Kotlin quedaban fuera del Modo Sol: los otros 331 puntos de
         * color cambian solos al pasar a values-night y estos ocho no,
         * que es justo el modo donde la tinta tiene que trabajar más
         * porque el plano pasa a ser negro puro.
         */
        private val TINTAS = intArrayOf(
            R.color.cau_mapa_tinta_1, R.color.cau_mapa_tinta_2,
            R.color.cau_mapa_tinta_3, R.color.cau_mapa_tinta_4,
            R.color.cau_mapa_tinta_5, R.color.cau_mapa_tinta_6,
            R.color.cau_mapa_tinta_7, R.color.cau_mapa_tinta_8,
        )
    }

    /**
     * Una zona, ya resuelta por JS. Kotlin no calcula nada de esto: ni
     * cuántos faltan, ni cuánto dinero, ni dónde va la manzana.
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
        /** Color del calor. Ya no se usa: el mapa no habla de vencidos. */
        val color: Int,
        /**
         * ¿Tiene clientes con el filtro puesto? El mapa dibuja SIEMPRE
         * todas las zonas para no cambiar de forma al filtrar. Una zona
         * vacía se queda hundida y apagada: sigue estando y sigue
         * respondiendo al dedo, pero no se puede abrir.
         */
        val activa: Boolean = true,
    )

    /** Una manzana lista para pintar. La celda va en 0..1. */
    private class Manzana(
        val clave: String,
        val nombre: String,
        val total: Int,
        val activa: Boolean,
        val tinta: Int,
        val poli: List<Voronoi.Punto>,
        val cx: Double,
        val cy: Double,
        val ancho: Double,
        val altoCelda: Double,
        val relieve: Float,
    ) {
        val cara = Path()
        val muros = Path()
        val silueta = Path()
        var pxCx = 0f
        var pxCy = 0f
        var pxAncho = 0f
        var apagada = false
        var factor = 1f
    }

    // ── ESTADO ───────────────────────────────────────────────────────
    private var zonas: List<Zona> = emptyList()
    private var manzanas: List<Manzana> = emptyList()
    /**
     * La trama de calles, ya armada en DOS Path — avenidas y calles.
     *
     * Antes eran ~57 segmentos sueltos redibujados dentro del bucle de
     * manzanas: unos 1.200 drawLine por fotograma, y eso corre mientras
     * la entrada, el vuelo y el parpadeo animan. Dos drawPath por
     * manzana hacen el mismo dibujo.
     */
    private val tramaAvenidas = Path()
    private val tramaCalles = Path()
    private var huella = ""
    private var resaltadas: Set<String>? = null

    var onZonaTocada: ((String) -> Unit)? = null

    /**
     * v433 · GALA (Gala.CLIENTES): manzanas PLANAS, cada una con la joya de
     * su zona (GalaJoyas, el mismo color que su avatar en las listas) al
     * 24 % sobre el plano oscuro y su borde; el nombre en Instrument Sans y
     * cuántos clientes tiene en serif de oro; las manzanas chicas, solo su
     * inicial. Sin calles ni relieve. Entran apareciendo una tras otra.
     *
     * Se pone ANTES del primer aplicar(). Con false todo lo de abajo es la
     * v432: mismo Voronoi, mismas posiciones, mismo toque y mismo vuelo.
     */
    var gala = false

    /** 0..1 — el relieve crece desde el plano al entrar. */
    private var entrada = 1f
    private var animEntrada: ValueAnimator? = null

    private var zoom = 1f
    private var panX = 0f
    private var panY = 0f
    private var animVuelo: ValueAnimator? = null
    private val curva = PathInterpolator(0.2f, 0.85f, 0.15f, 1f)
    private var destruido = false

    /**
     * EL PLANO DEL MAPA, no el fondo de la pantalla.
     *
     * Lo pinta `cr_bg_mapa` en el envoltorio `crMapaMarco`, con sus
     * esquinas de 18dp y su borde. Esta vista NO pinta fondo: si lo
     * pintara taparía ese plano y las manzanas volverían a ser manchas
     * sueltas sobre la pantalla, que es exactamente lo que el drawable
     * vino a corregir.
     *
     * El color se lee igual porque hace falta para dos cosas: el halo
     * que despega el nombre de la manzana, y el apagado de las zonas que
     * el filtro dejó vacías. Las dos tienen que fundirse con el PLANO;
     * con `cau_background` se fundían con otra superficie y quedaba un
     * cerco visible alrededor de cada letra.
     */
    private val colPlano = ContextCompat.getColor(context, R.color.cau_surface_container_lowest)
    private val colTexto = ContextCompat.getColor(context, R.color.cau_on_surface)
    private val colPie = ContextCompat.getColor(context, R.color.cau_on_surface_muted)

    /** Las ocho tintas ya resueltas contra la carpeta de recursos activa. */
    private val paleta = IntArray(TINTAS.size) { ContextCompat.getColor(context, TINTAS[it]) }

    private val pRelleno = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val pSombra = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
        color = 0xB8000000.toInt() // sol-gala: v432 (el relieve de antes, sin Gala)
    }
    private val pCanto = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeJoin = Paint.Join.ROUND
    }
    private val pCalle = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val pNombre = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        textAlign = Paint.Align.CENTER
    }
    private val pPie = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = Typeface.MONOSPACE
        textAlign = Paint.Align.CENTER
    }
    private val pHalo = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        textAlign = Paint.Align.CENTER
    }

    private val tmp = Path()
    private val punta = Path()

    /**
     * El mapa se dibuja en un cuadrado centrado.
     *
     * Se quedó con todo el espacio que dejaron las cifras, y en un
     * teléfono eso es un marco mucho más alto que ancho. Estirado
     * deforma las manzanas; recortado, esconde colonias.
     */
    private var lado = 0f
    private var offX = 0f
    private var offY = 0f

    /** No carga nada nativo, así que no puede fallar al arrancar. */
    fun problema(): String? = null

    // ── DATOS ENTRANDO ───────────────────────────────────────────────
    fun aplicar(nuevas: List<Zona>) {
        if (destruido) return
        zonas = nuevas
        val forma = nuevas.joinToString("|") { it.clave + ":" + it.total + ":" + it.activa }
        val claves = nuevas.joinToString("|") { it.clave }
        val nueva = forma + "\u0000" + claves
        if (nueva != huella) {
            val eranOtras = claves != huella.substringAfter("\u0000", "")
            huella = nueva
            reconstruir()
            // La entrada solo se anima cuando cambia el reparto: correrla
            // en cada actualización haría parpadear el mapa entero.
            if (eranOtras) animarEntrada()
        }
        reiniciarZoom()
        invalidate()
    }

    /**
     * Resalta las colonias donde hay coincidencias.
     *
     * El buscador es lo único que quedó encima del mapa, así que tiene
     * que valer su espacio: al escribir, las manzanas sin coincidencia
     * se apagan y bajan. Buscar deja de ser leer una lista y pasa a ser
     * ver una forma.
     *
     * @param claves null para volver al mapa completo.
     */
    fun resaltar(claves: Set<String>?) {
        if (destruido) return
        resaltadas = claves
        for (m in manzanas) {
            val dentro = claves == null || claves.contains(m.clave)
            m.apagada = !dentro || !m.activa
            m.factor = if (dentro) 1f else 0.25f
        }
        rehacer()
        invalidate()
    }

    fun reiniciarZoom() {
        if (destruido) return
        animVuelo?.cancel()
        zoom = 1f
        panX = 0f
        panY = 0f
        invalidate()
    }

    /**
     * Desprenderse no destruye nada, solo para lo que estuviera
     * animando: un ValueAnimator vivo sigue pidiendo fotogramas y
     * llamando a invalidate() sobre una vista que ya no está en la
     * ventana. La vista se puede volver a enganchar entera.
     */
    override fun onDetachedFromWindow() {
        super.onDetachedFromWindow()
        animEntrada?.cancel()
        animVuelo?.cancel()
    }

    /** Se conserva por el contrato. No hay nada nativo que cerrar. */
    fun destruir() {
        destruido = true
        animEntrada?.cancel()
        animVuelo?.cancel()
    }

    // ── GEOMETRÍA ────────────────────────────────────────────────────
    private fun reconstruir() {
        if (zonas.isEmpty()) {
            manzanas = emptyList()
            return
        }
        val celdas = Voronoi.celdas(zonas.map { Voronoi.Sitio(it.clave, it.x, it.y) })
        val porClave = zonas.associateBy { it.clave }
        val techo = max(1, zonas.maxOf { it.total })

        // El tono se reparte por el orden geográfico en X: dos colonias
        // pegadas casi nunca acaban en la misma tinta. No es color por
        // dato, es color por vecindad.
        val tonos = HashMap<String, Int>()
        zonas.sortedBy { it.x }.forEachIndexed { i, z -> tonos[z.clave] = paleta[i % paleta.size] }

        val out = ArrayList<Manzana>(celdas.size)
        for (celda in celdas) {
            val z = porClave[celda.clave] ?: continue
            if (celda.poligono.size < 3) continue

            var cx = 0.0
            var cy = 0.0
            for (p in celda.poligono) { cx += p.x; cy += p.y }
            cx /= celda.poligono.size
            cy /= celda.poligono.size

            // El hueco separa una pieza de la vecina: compartiendo
            // arista el mapa se leería como un diagrama de sectores.
            val hueco = if (gala) HUECO_GALA else HUECO
            val poli = celda.poligono.map {
                Voronoi.Punto(
                    cx + (it.x - cx) * (1.0 - hueco),
                    cy + (it.y - cy) * (1.0 - hueco),
                )
            }
            var minX = Double.MAX_VALUE
            var maxX = -Double.MAX_VALUE
            var minY = Double.MAX_VALUE
            var maxY = -Double.MAX_VALUE
            for (p in poli) {
                if (p.x < minX) minX = p.x
                if (p.x > maxX) maxX = p.x
                if (p.y < minY) minY = p.y
                if (p.y > maxY) maxY = p.y
            }

            // Raíz cuadrada y no proporción directa: con 341 clientes en
            // una colonia y 14 en otra, la directa dejaría a la chica
            // pegada al plano.
            val rel = if (gala) 0f
            else if (!z.activa || z.total <= 0) RELIEVE_APAGADO
            else RELIEVE * sqrt(z.total.toFloat() / techo)

            val m = Manzana(
                clave = z.clave,
                nombre = z.nombre,
                total = z.total,
                activa = z.activa,
                tinta = if (gala) GalaJoyas.color(context, z.nombre) else tonos[z.clave] ?: paleta[0],
                poli = poli,
                cx = cx,
                cy = cy,
                ancho = maxX - minX,
                altoCelda = maxY - minY,
                relieve = rel,
            )
            m.apagada = !z.activa
            out.add(m)
        }
        // De atrás hacia adelante: la manzana de abajo tapa a la de
        // arriba, así que el orden de pintado es el orden en Y.
        manzanas = out.sortedBy { it.cy }
        rehacer()
    }

    /**
     * Trama de calles: avenidas gruesas y calles finas en un marco
     * girado. Una retícula perfectamente recta se lee como papel
     * milimétrico, no como una ciudad.
     */
    private fun construirTrama() {
        if (lado <= 0f) return
        tramaAvenidas.reset()
        tramaCalles.reset()
        val a = Math.toRadians(GIRO_CALLES)
        val cs = cos(a).toFloat()
        val sn = sin(a).toFloat()
        val c = lado / 2f
        val paso = PASO_CALLE * lado
        val largo = lado * 1.9f
        var i = -10
        val n = (lado / paso).toInt() + 10
        while (i <= n) {
            val t = i * paso
            val destino = if (i % 3 == 0) tramaAvenidas else tramaCalles
            // Horizontal y vertical, las dos giradas alrededor del centro.
            gira(destino, -largo, t, largo * 2f, t, cs, sn, c)
            gira(destino, t, -largo, t, largo * 2f, cs, sn, c)
            i++
        }
    }

    private fun gira(
        destino: Path,
        x1: Float, y1: Float, x2: Float, y2: Float,
        cs: Float, sn: Float, c: Float,
    ) {
        fun gx(x: Float, y: Float) = c + (x - c) * cs - (y - c) * sn
        fun gy(x: Float, y: Float) = c + (x - c) * sn + (y - c) * cs
        destino.moveTo(gx(x1, y1), gy(x1, y1))
        destino.lineTo(gx(x2, y2), gy(x2, y2))
    }

    /** Pasa las celdas a píxeles y arma los Path. Se rehace al medir. */
    private fun rehacer() {
        if (lado <= 0f) return
        val subida = { m: Manzana -> m.relieve * lado * entrada * m.factor }
        for (m in manzanas) {
            val dy = subida(m)
            m.cara.reset()
            m.muros.reset()
            m.silueta.reset()

            m.poli.forEachIndexed { i, p ->
                val x = (p.x * lado).toFloat()
                val y = (p.y * lado).toFloat() - dy
                if (i == 0) m.cara.moveTo(x, y) else m.cara.lineTo(x, y)
            }
            m.cara.close()

            // Muros solo en las aristas que miran al frente: son las de
            // ABAJO, y es lo único que hace leer el volumen desde arriba.
            //
            // POR QUÉ x DECRECIENTE Y NO CRECIENTE. Voronoi arranca del
            // marco (0,0)→(1,0)→(1,1)→(0,1) y Sutherland–Hodgman conserva
            // ese sentido, que con la `y` de pantalla creciendo hacia
            // abajo es HORARIO. En un polígono horario la arista inferior
            // va de derecha a izquierda. La condición al revés escogía
            // las de arriba: medido sobre la cartera real, 49 de 53
            // aristas quedaban por encima del centro de su celda. Como la
            // cara se desplaza -dy, esos muros caían DEBAJO de ella y se
            // los comía el drawPath siguiente — no se veía un solo muro,
            // el borde de abajo quedaba con el plano al aire, y la
            // silueta tocable se reducía a la cara.
            for (k in m.poli.indices) {
                val p1 = m.poli[k]
                val p2 = m.poli[(k + 1) % m.poli.size]
                if (p2.x >= p1.x) continue
                val x1 = (p1.x * lado).toFloat()
                val y1 = (p1.y * lado).toFloat()
                val x2 = (p2.x * lado).toFloat()
                val y2 = (p2.y * lado).toFloat()
                m.muros.moveTo(x1, y1 - dy)
                m.muros.lineTo(x2, y2 - dy)
                m.muros.lineTo(x2, y2)
                m.muros.lineTo(x1, y1)
                m.muros.close()
            }

            // La silueta tocable es la cara MÁS los muros: desde arriba
            // las paredes son parte de lo que el dedo ve.
            m.silueta.addPath(m.cara)
            m.silueta.addPath(m.muros)

            m.pxCx = (m.cx * lado).toFloat()
            m.pxCy = (m.cy * lado).toFloat() - dy
            m.pxAncho = (m.ancho * lado).toFloat()
        }
    }

    /**
     * EL MAPA MIDE LO MISMO DE ALTO QUE DE ANCHO, Y LO DECIDE AQUÍ.
     *
     * El marco venía con `height=0dp` y `weight=1`, o sea quedándose
     * todo lo que dejaron las cifras al mudarse a la hoja de Resumen.
     * Pero el dibujo es un CUADRADO —estirarlo deforma las manzanas— así
     * que en un teléfono el marco reservaba 1620px para pintar en 990:
     * 630px de plano vacío, con su borde alrededor prometiendo un
     * espacio que no usa.
     *
     * Estirar hasta llenarlo se descartó con la cuenta delante: el
     * factor sería 1.64x en vertical y no daría UN píxel de ancho, que
     * es lo único que limita al rótulo. Se paga deformación por nada.
     *
     * Así que el alto sale del ancho. El mapa no se hace más chico —se
     * sigue dibujando en los mismos 990px— lo que desaparece es el marco
     * vacío. Va en onMeasure y no en el XML porque el ancho depende de
     * la pantalla y un alto en dp acierta en un equipo y falla en otro.
     *
     * Y se ACOTA al espacio disponible: con el teclado abierto o en una
     * pantalla baja, el cuadrado no cabe. En ese caso la vista recibe
     * menos alto del que pidió y `lado = min(w, h)` dibuja centrado en
     * lo que haya, que es lo que ya hacía.
     */
    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        super.onMeasure(widthMeasureSpec, heightMeasureSpec)
        val w = measuredWidth
        val tope = MeasureSpec.getSize(heightMeasureSpec)
        val alto = when (MeasureSpec.getMode(heightMeasureSpec)) {
            MeasureSpec.EXACTLY -> tope
            MeasureSpec.AT_MOST -> kotlin.math.min(w, tope)
            else -> w
        }
        setMeasuredDimension(w, alto)
    }

    override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) {
        super.onSizeChanged(w, h, ow, oh)
        lado = kotlin.math.min(w, h).toFloat()
        offX = (w - lado) / 2f
        offY = (h - lado) / 2f
        construirTrama()
        rehacer()
    }

    private fun animarEntrada() {
        animEntrada?.cancel()
        if (gala) {
            animarEntradaGala()
            return
        }
        entrada = 0f
        animEntrada = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 460
            interpolator = curva
            addUpdateListener {
                entrada = it.animatedValue as Float
                rehacer()
                invalidate()
            }
            start()
        }
    }

    // ── DIBUJO ───────────────────────────────────────────────────────
    override fun onDraw(canvas: Canvas) {
        // NO se pinta fondo. Lo pone cr_bg_mapa en crMapaMarco, con las
        // esquinas redondeadas y el borde; un drawColor aquí lo taparía
        // entero y el mapa dejaría de ser una pieza. Ahora que esto es
        // un View corriente y no un TextureView, la vista puede quedarse
        // transparente sin más.
        if (manzanas.isEmpty() || lado <= 0f) return

        canvas.save()
        canvas.translate(offX + panX, offY + panY)
        canvas.scale(zoom, zoom, lado / 2f, lado / 2f)

        if (gala) {
            dibujarGala(canvas)
            canvas.restore()
            return
        }

        // Todas las sombras primero, antes de una sola manzana.
        //
        // Con las celdas repartiéndose el plano entero, la sombra de una
        // manzana cae sobre su vecina y la vecina se pinta encima, la
        // dibuje donde la dibuje. Donde SÍ sobrevive es en el hueco
        // entre piezas y en el borde exterior del mapa — que es donde el
        // relieve se lee. No pretende ser más que eso.
        for (m in manzanas) {
            if (m.relieve <= RELIEVE_APAGADO) continue
            tmp.reset()
            tmp.addPath(m.cara, lado * 0.011f, lado * 0.009f)
            canvas.drawPath(tmp, pSombra)
        }

        for (m in manzanas) {
            val tinta = if (m.apagada) mezclar(m.tinta, colPlano, 0.72f) else m.tinta

            pRelleno.color = oscurecer(tinta, 0.55f)
            canvas.drawPath(m.muros, pRelleno)

            pRelleno.color = tinta
            canvas.drawPath(m.cara, pRelleno)

            // Calles grabadas en la cara: se recortan al polígono y
            // suben con él, así que se cortan en el canto. Es lo que
            // convierte una mancha de color en una manzana.
            if (!m.apagada) {
                canvas.save()
                // El clip se fija ANTES de trasladar: `m.cara` ya viene
                // con el relieve descontado, y la trama vive en el plano
                // sin subir. Trasladar el lienzo después la sube con la
                // manzana sin tocar el recorte.
                canvas.clipPath(m.cara)
                canvas.translate(0f, -m.relieve * lado * entrada * m.factor)
                pCalle.color = aclarar(tinta, 0.30f)
                pCalle.strokeWidth = lado * 0.011f
                canvas.drawPath(tramaAvenidas, pCalle)
                pCalle.strokeWidth = lado * 0.0045f
                canvas.drawPath(tramaCalles, pCalle)
                canvas.restore()
            }

            // El canto ACLARA: es el filo que recibe la luz. Oscurecerlo
            // lo haría desaparecer contra el fondo negro.
            pCanto.color = aclarar(tinta, if (m.apagada) 0.18f else 0.42f)
            pCanto.strokeWidth = lado * 0.0035f
            canvas.drawPath(m.cara, pCanto)
        }

        dibujarRotulos(canvas)
        canvas.restore()
    }

    private fun dibujarRotulos(canvas: Canvas) {
        val tamNombre = lado * 0.036f
        val tamPie = lado * 0.028f
        pNombre.textSize = tamNombre
        pPie.textSize = tamPie
        pHalo.strokeWidth = tamNombre * 0.34f
        // El halo tiñe del color del fondo: es lo que despega el nombre
        // de la manzana sin ponerle una caja encima.
        pHalo.color = colPlano

        for (m in manzanas) {
            // Una celda que no da para el nombre se queda sin rótulo:
            // mejor sin nombre que con dos nombres encimados.
            if (m.ancho * lado < tamNombre * 4.2f) continue
            if (m.altoCelda * lado < tamNombre * 2.6f) continue

            val lineas = partir(m.nombre, m.pxAncho * 0.9f, pNombre)
            val pie = if (m.total == 1) "1 cliente" else "${m.total} clientes"
            val filas = lineas.size + 1
            val paso = tamNombre * 1.18f
            var y = m.pxCy - (filas - 1) * paso / 2f + tamNombre * 0.36f

            val alfa = if (m.apagada) 90 else 255
            for (t in lineas) {
                pHalo.textSize = tamNombre
                pHalo.typeface = pNombre.typeface
                pHalo.alpha = alfa
                canvas.drawText(t, m.pxCx, y, pHalo)
                pNombre.color = colTexto
                pNombre.alpha = alfa
                canvas.drawText(t, m.pxCx, y, pNombre)
                y += paso
            }
            pHalo.textSize = tamPie
            pHalo.typeface = pPie.typeface
            pHalo.alpha = alfa
            canvas.drawText(pie, m.pxCx, y, pHalo)
            pPie.color = colPie
            pPie.alpha = alfa
            canvas.drawText(pie, m.pxCx, y, pPie)
        }
    }

    /**
     * Parte el nombre en dos renglones como máximo.
     *
     * LO QUE NO CABE SE RECORTA CON PUNTOS SUSPENSIVOS, NUNCA SE TIRA.
     * La versión anterior cortaba en la segunda palabra y salía del
     * bucle: `Fraccionamiento Los Ebanos Norte` en una celda de 400px
     * quedaba en `Fraccionamiento Los` y las otras dos palabras
     * desaparecían sin que nada lo dijera. Con la cartera de hoy no se
     * disparaba en ninguna de las 21 zonas, y ése es justo el modo de
     * fallo caro: aparece el día que alguien registra una colonia larga.
     *
     * Un nombre recortado se ve recortado. Uno acortado en silencio
     * manda al gestor a la colonia equivocada.
     */
    private fun partir(texto: String, cupo: Float, p: Paint): List<String> {
        if (p.measureText(texto) <= cupo) return listOf(texto)

        val pal = texto.split(" ").filter { it.isNotEmpty() }
        val out = ArrayList<String>(2)
        var linea = ""
        var i = 0
        while (i < pal.size && out.size < 2) {
            val cand = if (linea.isEmpty()) pal[i] else "$linea " + pal[i]
            if (linea.isEmpty() || p.measureText(cand) <= cupo) {
                linea = cand
                i++
            } else {
                out.add(linea)
                linea = ""
            }
        }
        if (out.size < 2 && linea.isNotEmpty()) {
            out.add(linea)
            linea = ""
        }
        val sobra = i < pal.size || linea.isNotEmpty()

        // Dos motivos para recortar, y los dos acaban en lo mismo: el
        // renglón no cabe de ancho (una palabra sola más larga que la
        // celda), o quedó texto fuera y hay que decirlo. Se recorta por
        // caracteres, no por palabras, porque lo que sobra puede ser una
        // sola palabra muy larga.
        for (k in out.indices) {
            val marca = sobra && k == out.size - 1
            var t = out[k]
            if (p.measureText(t) <= cupo && !marca) continue
            while (t.isNotEmpty() && p.measureText("$t…") > cupo) {
                t = t.substring(0, t.length - 1)
            }
            out[k] = "$t…"
        }
        return out
    }

    // ── GALA (v433) ──────────────────────────────────────────────────

    /** Milisegundos desde que empezó la entrada; MAX = todo a la vista. */
    private var tGala = Float.MAX_VALUE

    private val densidad = resources.displayMetrics.density
    private val colPlanoGala by lazy { ContextCompat.getColor(context, R.color.gala_plano) }
    private val pGalaRelleno by lazy {
        Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL; pathEffect = CornerPathEffect(3f * densidad) }
    }
    private val pGalaBorde by lazy {
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeJoin = Paint.Join.ROUND
            strokeWidth = 1.2f * densidad
            pathEffect = CornerPathEffect(3f * densidad)
        }
    }
    private val pGalaSombra by lazy {
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = Gala.tono(context, 0x8C000000)
            pathEffect = CornerPathEffect(3f * densidad)
        }
    }
    /** La opacidad de la sombra de las manzanas (con el Sol, más leve: Gala.tono). */
    private val alfaSombraGala by lazy { (Gala.tono(context, 0x8C000000) ushr 24) and 0xFF }
    private val pGalaNombre by lazy {
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textAlign = Paint.Align.CENTER
            typeface = Gala.sansSemi(context)
            color = ContextCompat.getColor(context, R.color.gala_tinta)
            setShadowLayer(2f * densidad, 0f, 1f * densidad, ContextCompat.getColor(context, R.color.gala_sombra_mapa))
        }
    }
    private val pGalaCuenta by lazy {
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textAlign = Paint.Align.CENTER
            typeface = Gala.serif(context)
            color = ContextCompat.getColor(context, R.color.gala_oro_claro)
            setShadowLayer(2f * densidad, 0f, 1f * densidad, ContextCompat.getColor(context, R.color.gala_sombra_mapa))
        }
    }
    private val pGalaInicial by lazy {
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textAlign = Paint.Align.CENTER
            typeface = Gala.serif(context)
            color = ContextCompat.getColor(context, R.color.gala_tinta)
            setShadowLayer(2f * densidad, 0f, 1f * densidad, ContextCompat.getColor(context, R.color.gala_sombra_mapa))
        }
    }

    /** Las manzanas aparecen una tras otra y luego sus rótulos (el «aparecer» del lienzo). */
    private fun animarEntradaGala() {
        val total = 300f + manzanas.size * 22f + 500f
        tGala = 0f
        animEntrada = ValueAnimator.ofFloat(0f, total).apply {
            duration = total.toLong()
            interpolator = android.view.animation.LinearInterpolator()
            addUpdateListener {
                tGala = it.animatedValue as Float
                invalidate()
            }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(a: android.animation.Animator) {
                    tGala = Float.MAX_VALUE
                    invalidate()
                }
            })
            start()
        }
    }

    /** 0..1 con salida suave, para lo que empieza en `retraso` y dura `dur`. */
    private fun alfaGala(retraso: Float, dur: Float): Float {
        if (tGala == Float.MAX_VALUE) return 1f
        val x = ((tGala - retraso) / dur).coerceIn(0f, 1f)
        return 1f - (1f - x) * (1f - x)
    }

    private fun dibujarGala(canvas: Canvas) {
        // Las sombras primero: sobreviven en el hueco entre manzanas y en
        // el borde de abajo, que es donde despegan la pieza del plano.
        for ((i, m) in manzanas.withIndex()) {
            val a = alfaGala(120f + i * 18f, 520f)
            if (a <= 0f) continue
            tmp.reset()
            tmp.addPath(m.cara, 0f, 1.5f * densidad)
            pGalaSombra.alpha = (alfaSombraGala * a).toInt()
            canvas.drawPath(tmp, pGalaSombra)
        }
        for ((i, m) in manzanas.withIndex()) {
            val a = alfaGala(120f + i * 18f, 520f)
            if (a <= 0f) continue
            pGalaRelleno.color = mezclar(colPlanoGala, m.tinta, if (m.apagada) 0.10f else 0.24f)
            pGalaRelleno.alpha = (255 * a).toInt()
            canvas.drawPath(m.cara, pGalaRelleno)
            val alfaBorde = if (m.apagada) 0x55 else 0xCC
            pGalaBorde.color = m.tinta
            pGalaBorde.alpha = (alfaBorde * a).toInt()
            canvas.drawPath(m.cara, pGalaBorde)
        }
        rotulosGala(canvas)
    }

    /** Área de la manzana en fracción del mapa (fórmula del cordón). */
    private fun areaRelativa(m: Manzana): Float {
        var s = 0.0
        val p = m.poli
        for (k in p.indices) {
            val a = p[k]
            val b = p[(k + 1) % p.size]
            s += a.x * b.y - b.x * a.y
        }
        return (abs(s) / 2.0).toFloat()
    }

    /** coerceIn que no lanza: en un mapa más chico que el rótulo, el centro. */
    private fun entre(v: Float, a: Float, b: Float): Float = if (a > b) (a + b) / 2f else v.coerceIn(a, b)

    private fun rotulosGala(canvas: Canvas) {
        val sp = Gala.sp(context, 1f)
        for ((i, m) in manzanas.withIndex()) {
            val a = alfaGala(300f + i * 22f, 500f)
            if (a <= 0f) continue
            val area = areaRelativa(m)
            val largo = m.nombre.length
            val grande = area > AREA_NOMBRE_GRANDE && largo <= 16
            val media = !grande && area > AREA_NOMBRE_MEDIO && largo <= 22
            val conNombre = grande || media
            val ancho = (if (grande) 78f else if (media) 60f else 30f) * densidad
            val medio = ancho / 2f + 4f * densidad
            val x = entre(m.pxCx, medio, lado - medio)
            val cuenta = m.total.toString()
            val alfa = ((if (m.apagada) 0.45f else 1f) * 255 * a).toInt()

            if (conNombre) {
                pGalaNombre.textSize = (if (grande) 10.5f else 9.5f) * sp
                pGalaCuenta.textSize = (if (grande) 15f else 12.5f) * sp
                val lineas = partir(m.nombre, ancho, pGalaNombre)
                val altoNombre = pGalaNombre.textSize * 1.1f
                val altoCuenta = pGalaCuenta.textSize
                val alto = lineas.size * altoNombre + 1f * densidad + altoCuenta
                val y0 = entre(m.pxCy, 16f * densidad + alto / 2f, lado - 16f * densidad - alto / 2f) - alto / 2f
                var y = y0 + altoNombre * 0.8f
                pGalaNombre.alpha = alfa
                for (t in lineas) {
                    canvas.drawText(t, x, y, pGalaNombre)
                    y += altoNombre
                }
                pGalaCuenta.alpha = alfa
                canvas.drawText(cuenta, x, y - altoNombre * 0.8f + 1f * densidad + altoCuenta * 0.82f, pGalaCuenta)
            } else {
                pGalaInicial.textSize = 15f * sp
                pGalaCuenta.textSize = 11f * sp
                val alto = pGalaInicial.textSize + 1f * densidad + pGalaCuenta.textSize
                val y0 = entre(m.pxCy, 16f * densidad + alto / 2f, lado - 16f * densidad - alto / 2f) - alto / 2f
                pGalaInicial.alpha = alfa
                canvas.drawText(GalaJoyas.inicial(m.nombre), x, y0 + pGalaInicial.textSize * 0.8f, pGalaInicial)
                pGalaCuenta.alpha = alfa
                canvas.drawText(cuenta, x, y0 + pGalaInicial.textSize + 1f * densidad + pGalaCuenta.textSize * 0.82f, pGalaCuenta)
            }
        }
    }

    // ── EL DEDO ──────────────────────────────────────────────────────
    private var abajoX = 0f
    private var abajoY = 0f

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (destruido) return false
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                abajoX = event.x
                abajoY = event.y
                // El mapa cuelga de un CoordinatorLayout cuyo AppBarLayout
                // se colapsa al arrastrar: sin esto el padre se queda el
                // gesto en cuanto el dedo se mueve dos píxeles y el UP
                // nunca llega aquí.
                parent?.requestDisallowInterceptTouchEvent(true)
                return true
            }
            MotionEvent.ACTION_CANCEL -> {
                parent?.requestDisallowInterceptTouchEvent(false)
                return true
            }
            MotionEvent.ACTION_UP -> {
                parent?.requestDisallowInterceptTouchEvent(false)
                // 48px es un dedo que camina. Con 24 el toque se
                // descartaba como arrastre.
                if (abs(event.x - abajoX) > 48f || abs(event.y - abajoY) > 48f) return true
                val m = manzanaEn(event.x, event.y) ?: return true
                if (!m.activa) {
                    // Una zona que el filtro dejó vacía sigue estando y
                    // sigue respondiendo: se enciende un instante, pero
                    // no se abre. Igual que un botón deshabilitado que no
                    // finge no existir.
                    parpadear(m)
                    return true
                }
                performClick()
                volarA(m) { onZonaTocada?.invoke(m.clave) }
                return true
            }
        }
        return super.onTouchEvent(event)
    }

    /**
     * Qué manzana hay bajo el dedo, de adelante hacia atrás: la que
     * tapa a otra es la que se tocó. Se prueba contra la silueta
     * completa —cara y muros—, no solo contra la cara.
     */
    private fun manzanaEn(px: Float, py: Float): Manzana? {
        val x = (px - offX - panX - lado / 2f) / zoom + lado / 2f
        val y = (py - offY - panY - lado / 2f) / zoom + lado / 2f
        for (i in manzanas.indices.reversed()) {
            val m = manzanas[i]
            if (dentro(m.silueta, x, y)) return m
        }
        return null
    }

    private fun dentro(path: Path, x: Float, y: Float): Boolean {
        punta.reset()
        punta.addRect(x - 0.5f, y - 0.5f, x + 0.5f, y + 0.5f, Path.Direction.CW)
        punta.op(path, Path.Op.INTERSECT)
        return !punta.isEmpty
    }

    private fun parpadear(m: Manzana) {
        // Vuelve a su altura al terminar: sin restaurar el factor, una
        // zona vacía que se toca se quedaba hundida para siempre.
        val base = if (resaltadas?.contains(m.clave) == false) 0.25f else 1f
        ValueAnimator.ofFloat(1f, 0f).apply {
            duration = 480
            addUpdateListener {
                val t = it.animatedValue as Float
                m.factor = base + (1.35f - base) * t * 0.4f
                rehacer()
                invalidate()
            }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(a: android.animation.Animator) {
                    m.factor = base
                    rehacer()
                    invalidate()
                }
            })
            start()
        }
    }

    /**
     * Vuela a la zona y entra. 200 ms: este vuelo se ve cuarenta veces
     * al día, y lo que la primera vez se disfruta, la décima estorba.
     */
    private fun volarA(m: Manzana, luego: () -> Unit) {
        animVuelo?.cancel()
        val z0 = zoom
        val x0 = panX
        val y0 = panY
        val destX = lado / 2f - m.pxCx
        val destY = lado / 2f - m.pxCy
        animVuelo = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 200
            interpolator = curva
            addUpdateListener {
                val t = it.animatedValue as Float
                zoom = z0 + (1.9f - z0) * t
                panX = x0 + (destX * 1.9f - x0) * t
                panY = y0 + (destY * 1.9f - y0) * t
                invalidate()
            }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(a: android.animation.Animator) = luego()
            })
            start()
        }
    }

    // ── COLOR ────────────────────────────────────────────────────────
    private fun aclarar(c: Int, k: Float): Int = Color.rgb(
        (Color.red(c) + (255 - Color.red(c)) * k).toInt(),
        (Color.green(c) + (255 - Color.green(c)) * k).toInt(),
        (Color.blue(c) + (255 - Color.blue(c)) * k).toInt(),
    )

    private fun oscurecer(c: Int, k: Float): Int = Color.rgb(
        (Color.red(c) * k).toInt(),
        (Color.green(c) * k).toInt(),
        (Color.blue(c) * k).toInt(),
    )

    private fun mezclar(a: Int, b: Int, k: Float): Int = Color.rgb(
        (Color.red(a) * (1 - k) + Color.red(b) * k).toInt(),
        (Color.green(a) * (1 - k) + Color.green(b) * k).toInt(),
        (Color.blue(a) * (1 - k) + Color.blue(b) * k).toInt(),
    )
}
