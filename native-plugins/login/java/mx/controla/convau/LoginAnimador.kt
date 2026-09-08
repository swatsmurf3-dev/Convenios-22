package mx.controla.convau

import android.animation.Animator
import android.animation.AnimatorSet
import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.graphics.Typeface
import android.os.Build
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.animation.AccelerateDecelerateInterpolator
import android.view.animation.DecelerateInterpolator
import android.view.animation.LinearInterpolator
import android.view.animation.PathInterpolator
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.res.ResourcesCompat
import androidx.core.view.isVisible

/**
 * Coreografía de las dos animaciones del login.
 *
 *   intro()            → "Victoria Centro" al arrancar la app (5.85 s)
 *   revelar(nombre)    → nombre del gestor tras validar (4.45 s)
 *
 * Ninguna de las dos toca la lógica de sesión: reciben un callback
 * `alTerminar` y el fragmento decide qué sigue.
 *
 * Todo se anima con ObjectAnimator sobre propiedades que la GPU
 * puede componer (alpha, scale, translation) — nada de animar
 * layout params, que en gama baja tira frames.
 */
class LoginAnimador(private val raiz: View) {

    private val ctx = raiz.context
    private val res = ctx.resources

    /** cubic-bezier(.16,.9,.2,1) — la curva "premium" del diseño. */
    private val salida: android.view.animation.Interpolator =
        if (Build.VERSION.SDK_INT >= 21) PathInterpolator(0.16f, 0.9f, 0.2f, 1f)
        else DecelerateInterpolator(1.8f)

    /** cubic-bezier(.2,.7,.3,1) — entradas de bloques. */
    private val entrada: android.view.animation.Interpolator =
        if (Build.VERSION.SDK_INT >= 21) PathInterpolator(0.2f, 0.7f, 0.3f, 1f)
        else DecelerateInterpolator()

    private val archivo: Typeface? by lazy {
        ResourcesCompat.getFont(ctx, R.font.archivo)
    }

    private var enCurso: AnimatorSet? = null

    /** Vistas a las que se les puso capa de hardware para la animacion. */
    private val conCapa = mutableListOf<View>()

    private fun dp(v: Float) = v * res.displayMetrics.density

    /**
     * CAPA DE HARDWARE MIENTRAS DURA LA ANIMACION.
     *
     * Animar alpha sobre un ViewGroup sin capa obliga a Android a
     * recomponer sus hijos uno a uno en cada fotograma para que las
     * transparencias no se sumen entre si. Con la capa, el grupo se
     * dibuja UNA vez en una textura y despues solo se le cambia la
     * opacidad a esa textura.
     *
     * Se QUITA al terminar, sin excepcion: una capa de hardware
     * permanente es memoria de video retenida por una pantalla que ya
     * nadie mira.
     */
    private fun conCapaDurante(vararg vistas: View) {
        vistas.forEach { v ->
            if (v.layerType != View.LAYER_TYPE_HARDWARE) {
                v.setLayerType(View.LAYER_TYPE_HARDWARE, null)
                conCapa += v
            }
        }
    }

    private fun soltarCapas() {
        conCapa.forEach { it.setLayerType(View.LAYER_TYPE_NONE, null) }
        conCapa.clear()
    }

    fun cancelar() {
        enCurso?.cancel()
        enCurso = null
        soltarCapas()
    }

    // ─────────────────────────────────────────────────────────────
    //  ENTRADA DEL LOGIN — la coreografía en reposo
    // ─────────────────────────────────────────────────────────────

    /**
     * Anima la pantalla de login al aparecer: marca, regla, titular
     * y credenciales en cascada, más las barras del horizonte.
     * Se llama una vez, después de que la intro se retira.
     */
    fun entradaLogin() {
        val marca = raiz.findViewById<View>(R.id.lgBarraMarca)
        val regla = raiz.findViewById<View>(R.id.lgReglaMarca)
        val rotulo = raiz.findViewById<View>(R.id.lgRotulo)
        val titular = raiz.findViewById<View>(R.id.lgTitular)
        val reglaHero = raiz.findViewById<View>(R.id.lgReglaHero)
        val campos = raiz.findViewById<ViewGroup>(R.id.lgCredenciales)
        val pie = raiz.findViewById<View>(R.id.lgPie)
        val skyline = raiz.findViewById<ViewGroup>(R.id.lgSkyline)

        val animaciones = mutableListOf<Animator>()

        // Los grupos que animan opacidad van con capa mientras dura la
        // coreografia: sin ella Android recompone sus hijos en cada
        // fotograma para que las transparencias no se sumen.
        conCapaDurante(campos, skyline, pie, titular)

        // Barras del horizonte: crecen desde abajo, escalonadas
        for (i in 0 until skyline.childCount) {
            val barra = skyline.getChildAt(i)
            barra.pivotY = barra.layoutParams.height.toFloat()
            barra.scaleY = 0f
            animaciones += ObjectAnimator.ofFloat(barra, View.SCALE_Y, 0f, 1f).apply {
                duration = 1100
                startDelay = 200L + i * 70L
                interpolator = entrada
            }
        }

        animaciones += subir(marca, 12f, 700, 100)
        animaciones += crecerAncho(regla, 800, 300)
        animaciones += subir(rotulo, 12f, 700, 450)
        animaciones += aparecerDesenfocado(titular, 600, 500)
        animaciones += crecerAncho(reglaHero, 800, 680)

        // Credenciales: cada hijo entra 100 ms después del anterior
        for (i in 0 until campos.childCount) {
            val hijo = campos.getChildAt(i)
            if (hijo.id == R.id.lgError) continue
            animaciones += bajar(hijo, 8f, 500, 900L + i * 100L)
        }

        animaciones += subir(pie, 10f, 500, 1250)

        enCurso = AnimatorSet().apply {
            playTogether(animaciones)
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: Animator) { soltarCapas() }
            })
            start()
        }

        // Destello del botón, en bucle mientras la pantalla está en reposo
        brilloBoton()
    }

    /** Destello especular que recorre el botón Entrar cada 4.6 s. */
    private fun brilloBoton() {
        val boton = raiz.findViewById<View>(R.id.lgEntrar)
        val brillo = raiz.findViewById<View>(R.id.lgBrilloBoton) ?: return
        boton.post {
            val ancho = boton.width.toFloat()
            if (ancho <= 0f) return@post
            ObjectAnimator.ofFloat(brillo, View.TRANSLATION_X, -dp(64f), ancho).apply {
                duration = 1300
                startDelay = 1800
                repeatCount = ValueAnimator.INFINITE
                repeatMode = ValueAnimator.RESTART
                interpolator = DecelerateInterpolator()
                start()
            }
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  INTRO · "VICTORIA CENTRO"
    // ─────────────────────────────────────────────────────────────

    /**
     * Cinco actos, 5.85 s:
     *   0.10  destello blanco + chispa que abre el horizonte
     *   0.55  barras de luz suben escalonadas
     *   1.70  VICTORIA letra por letra; 2.15  CENTRO
     *   3.35  marco de troquel se dibuja
     *   4.60  cortina naranja entrega el login
     *
     * @param alTerminar se llama al ocultarse la sobrecapa.
     */
    fun intro(alTerminar: () -> Unit) {
        // ═══ LA SOBRECAPA PUEDE NO ESTAR ═══════════════════════════
        //
        // Un android:id en un <include> PISA el id de la raíz incluida,
        // y entonces esta búsqueda devuelve null. Pasó de verdad con el
        // revelado: el NullPointerException caía en un catch del sondeo
        // y se perdía entero — ni animación, ni error, ni cierre.
        //
        // Aquí no se deja morir en silencio: se anota y se avisa a quien
        // esperaba, porque el arranque de JS depende de ese aviso.
        val capa: View? = raiz.findViewById(R.id.lgIntroRoot)
        if (capa == null) {
            Traza.anota("LoginAnimador.intro", "lgIntroRoot no está en el layout inflado")
            alTerminar()
            return
        }
        val camara = raiz.findViewById<View>(R.id.lgIntroCamara)
        val halo = raiz.findViewById<View>(R.id.lgIntroHalo)
        val barras = raiz.findViewById<ViewGroup>(R.id.lgIntroBarras)
        val chispa = raiz.findViewById<View>(R.id.lgIntroChispa)
        val victoria = raiz.findViewById<LinearLayout>(R.id.lgIntroVictoria)
        val centro = raiz.findViewById<LinearLayout>(R.id.lgIntroCentro)
        val pie = raiz.findViewById<View>(R.id.lgIntroPie)
        val puntos = raiz.findViewById<LinearLayout>(R.id.lgIntroPuntos)
        val flash = raiz.findViewById<View>(R.id.lgIntroFlash)
        val cortina = raiz.findViewById<View>(R.id.lgIntroCortina)

        capa.isVisible = true
        capa.alpha = 1f

        val letrasV = sembrarLetras(victoria, "VICTORIA", 47f, R.color.lg_tinta_fuerte)
        val letrasC = sembrarLetras(centro, "CENTRO", 47f, R.color.lg_naranja)
        sembrarPuntos(puntos, 14)

        val a = mutableListOf<Animator>()

        // Empuje de cámara continuo: .94 → 1.16
        a += ObjectAnimator.ofFloat(camara, View.SCALE_X, 0.94f, 1.16f).apply {
            duration = 5850; interpolator = AccelerateDecelerateInterpolator()
        }
        a += ObjectAnimator.ofFloat(camara, View.SCALE_Y, 0.94f, 1.16f).apply {
            duration = 5850; interpolator = AccelerateDecelerateInterpolator()
        }

        // Destello blanco de apertura
        a += ObjectAnimator.ofFloat(flash, View.ALPHA, 0f, 0.95f, 0f).apply {
            duration = 500; startDelay = 100
        }

        // Chispa: línea que se abre desde el centro
        chispa.scaleX = 0f
        a += ObjectAnimator.ofFloat(chispa, View.SCALE_X, 0f, 1f).apply {
            duration = 1500; startDelay = 100; interpolator = salida
        }
        a += ObjectAnimator.ofFloat(chispa, View.ALPHA, 0f, 1f, 0.5f).apply {
            duration = 1500; startDelay = 100
        }

        // Halo naranja
        a += ObjectAnimator.ofFloat(halo, View.ALPHA, 0f, 1f, 0.5f).apply {
            duration = 4400; startDelay = 350
        }
        a += ObjectAnimator.ofFloat(halo, View.SCALE_X, 0.55f, 1f, 1.22f).apply {
            duration = 4400; startDelay = 350; interpolator = entrada
        }
        a += ObjectAnimator.ofFloat(halo, View.SCALE_Y, 0.55f, 1f, 1.22f).apply {
            duration = 4400; startDelay = 350; interpolator = entrada
        }

        // Barras de luz
        for (i in 0 until barras.childCount) {
            val barra = barras.getChildAt(i)
            barra.pivotY = barra.layoutParams.height.toFloat()
            barra.scaleY = 0f
            a += ObjectAnimator.ofFloat(barra, View.SCALE_Y, 0f, 1f).apply {
                duration = 900; startDelay = 550L + i * 70L; interpolator = entrada
            }
        }

        // Nombre, letra por letra
        a += letrasEscalonadas(letrasV, 1700L, 60L)
        a += letrasEscalonadas(letrasC, 2150L, 60L)

        // Interletrado que se cierra: .46em → .04em
        a += apretarLetras(letrasV, 47f, 1700, 2400)
        a += apretarLetras(letrasC, 47f, 2150, 2400)

        // Marco de troquel
a += troquel(
            raiz.findViewById(R.id.lgIntroTroquelArriba),
            raiz.findViewById(R.id.lgIntroTroquelAbajo),
            raiz.findViewById(R.id.lgIntroTroquelIzq),
            raiz.findViewById(R.id.lgIntroTroquelDer),
            3350L
        )

        a += subir(pie, 12f, 900, 4050)
        a += subir(puntos, 12f, 900, 4300)

        // Cortina naranja de salida
        a += cortinaSalida(cortina, 4600)

        // La capa se desvanece al final
        a += ObjectAnimator.ofFloat(capa, View.ALPHA, 1f, 0f).apply {
            duration = 700; startDelay = 5150; interpolator = LinearInterpolator()
        }

        // La sobrecapa entera se desvanece al final: con capa de
        // hardware eso es una textura cambiando de opacidad, sin ella es
        // recomponer todos sus hijos en cada fotograma.
        conCapaDurante(capa)

        enCurso = AnimatorSet().apply {
            playTogether(a)
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: Animator) {
                    soltarCapas()
                    capa.isVisible = false
                    alTerminar()
                }
            })
            start()
        }

        // Tocar la pantalla salta la intro
        capa.setOnClickListener {
            cancelar()
            capa.isVisible = false
            alTerminar()
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  REVELADO DEL GESTOR
    // ─────────────────────────────────────────────────────────────

    /**
     * Cuatro actos, 4.45 s:
     *   0.05  chispa + escáner que barre
     *   0.10  dos anillos concéntricos se expanden
     *   0.15  nombre del gestor letra por letra
     *   2.10  marco de troquel
     *   2.75  "Tu cartera · Abriendo tu ruta"
     *   3.35  cortina naranja entrega la app
     *
     * @param nombre nombre del gestor tal como debe verse.
     * @param alTerminar se llama al acabar; ahí se navega a la cartera.
     */
    fun revelar(nombre: String, alTerminar: () -> Unit) {
        // ═══ AQUÍ SE PERDÍA EL REVELADO ════════════════════════════
        //
        // `<include android:id="@+id/lgRevelado">` en lg_login.xml
        // renombraba esta raíz, así que esto era null y la línea
        // siguiente lanzaba NullPointerException. El catch del sondeo
        // se lo tragaba: la hoja no cerraba, la animación no corría, y
        // el gestor entraba 7 s después por el tope de JS sin ver nada.
        //
        // El id ya se quitó del <include>. La guardia se queda porque
        // el fallo fue mudo, y un fallo mudo cuesta la tarde.
        val capa: View? = raiz.findViewById(R.id.lgRevReveladoRoot)
        if (capa == null) {
            Traza.anota("LoginAnimador.revelar", "lgRevReveladoRoot no está en el layout inflado")
            alTerminar()
            return
        }
        val halo = raiz.findViewById<View>(R.id.lgRevHalo)
        val anillo1 = raiz.findViewById<View>(R.id.lgRevAnillo1)
        val anillo2 = raiz.findViewById<View>(R.id.lgRevAnillo2)
        val escaner = raiz.findViewById<View>(R.id.lgRevEscaner)
        val chispa = raiz.findViewById<View>(R.id.lgRevChispa)
        val verificada = raiz.findViewById<View>(R.id.lgRevVerificada)
        val contNombre = raiz.findViewById<LinearLayout>(R.id.lgRevNombre)
        val rotulo = raiz.findViewById<View>(R.id.lgRevRotulo)
        val abriendo = raiz.findViewById<View>(R.id.lgRevAbriendo)
        val cortina = raiz.findViewById<View>(R.id.lgRevCortina)

        capa.isVisible = true
        capa.alpha = 0f

        // Cuerpo según lo largo del nombre, para que quepa en una línea
        val cuerpo = when {
            nombre.length <= 9 -> 40f
            nombre.length <= 13 -> 34f
            nombre.length <= 17 -> 28f
            else -> 23f
        }
        val letras = sembrarLetras(
            contNombre, nombre.uppercase(), cuerpo, R.color.lg_tinta_fuerte
        )

        val a = mutableListOf<Animator>()

        a += ObjectAnimator.ofFloat(capa, View.ALPHA, 0f, 1f).apply { duration = 300 }

        a += ObjectAnimator.ofFloat(halo, View.ALPHA, 0f, 1f, 0.6f).apply {
            duration = 2400; startDelay = 150
        }
        a += ObjectAnimator.ofFloat(halo, View.SCALE_X, 0.6f, 1.15f).apply {
            duration = 2400; startDelay = 150; interpolator = entrada
        }
        a += ObjectAnimator.ofFloat(halo, View.SCALE_Y, 0.6f, 1.15f).apply {
            duration = 2400; startDelay = 150; interpolator = entrada
        }

        chispa.scaleX = 0f
        a += ObjectAnimator.ofFloat(chispa, View.SCALE_X, 0f, 1f).apply {
            duration = 1400; startDelay = 50; interpolator = salida
        }
        a += ObjectAnimator.ofFloat(chispa, View.ALPHA, 0f, 1f, 0.4f).apply {
            duration = 1400; startDelay = 50
        }

        a += anillo(anillo1, 100)
        a += anillo(anillo2, 350)

        // Escáner: barre de arriba a abajo una vez
        capa.post {
            val alto = capa.height.toFloat()
            escaner.translationY = -alto * 0.2f
            ObjectAnimator.ofFloat(escaner, View.TRANSLATION_Y, -dp(130f), alto).apply {
                duration = 1500; startDelay = 100
                interpolator = AccelerateDecelerateInterpolator()
                start()
            }
            ObjectAnimator.ofFloat(escaner, View.ALPHA, 0f, 1f, 0f).apply {
                duration = 1500; startDelay = 100; start()
            }
        }

        a += subir(verificada, 18f, 600, 950)
        a += letrasEscalonadas(letras, 150L, 55L)

        a += troquel(
            raiz.findViewById(R.id.lgRevTroquelArriba),
            raiz.findViewById(R.id.lgRevTroquelAbajo),
            raiz.findViewById(R.id.lgRevTroquelIzq),
            raiz.findViewById(R.id.lgRevTroquelDer),
            2100L
        )

        a += subir(rotulo, 18f, 700, 2750)
        a += subir(abriendo, 18f, 700, 2900)
        a += cortinaSalida(cortina, 3350)

        conCapaDurante(capa, contNombre)

        enCurso = AnimatorSet().apply {
            playTogether(a)
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: Animator) {
                    soltarCapas()
                    alTerminar()
                }
            })
            start()
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  PIEZAS REUTILIZABLES
    // ─────────────────────────────────────────────────────────────

    /** Infla una TextView por letra para poder escalonar la entrada. */
    private fun sembrarLetras(
        contenedor: LinearLayout,
        texto: String,
        cuerpoSp: Float,
        colorRes: Int
    ): List<TextView> {
        contenedor.removeAllViews()
        contenedor.contentDescription = texto
        return texto.map { c ->
            TextView(ctx).apply {
                text = if (c == ' ') "\u00A0" else c.toString()
                typeface = archivo
                setTypeface(archivo, Typeface.BOLD)
                textSize = cuerpoSp
                setTextColor(res.getColor(colorRes, null))
                includeFontPadding = false
                gravity = Gravity.CENTER
                alpha = 0f
                // Cada letra la anima letrasEscalonadas()
                contenedor.addView(this)
            }
        }
    }

    private fun sembrarPuntos(contenedor: LinearLayout, cuantos: Int) {
        contenedor.removeAllViews()
        val lado = dp(5f).toInt()
        val hueco = dp(3f).toInt()
        repeat(cuantos) {
            val punto = View(ctx)
            val lp = LinearLayout.LayoutParams(lado, lado)
            lp.setMargins(hueco, 0, hueco, 0)
            punto.layoutParams = lp
            punto.setBackgroundResource(R.drawable.lg_punto_gris)
            contenedor.addView(punto)
        }
    }

    /**
     * Entrada de las letras: suben desde abajo, escalando y saliendo
     * del desenfoque. El blur real solo existe en API 31+, así que en
     * versiones anteriores se compensa con escala y opacidad.
     */
    private fun letrasEscalonadas(
        letras: List<TextView>,
        retardoBase: Long,
        paso: Long
    ): Animator {
        val set = AnimatorSet()
        val partes = mutableListOf<Animator>()
        letras.forEachIndexed { i, letra ->
            val retardo = retardoBase + i * paso
            letra.translationY = dp(46f)
            letra.scaleX = 1.35f
            letra.scaleY = 1.35f
            partes += ObjectAnimator.ofFloat(letra, View.ALPHA, 0f, 1f).apply {
                duration = 850; startDelay = retardo
            }
            partes += ObjectAnimator.ofFloat(letra, View.TRANSLATION_Y, dp(46f), 0f).apply {
                duration = 850; startDelay = retardo; interpolator = salida
            }
            partes += ObjectAnimator.ofFloat(letra, View.SCALE_X, 1.35f, 1f).apply {
                duration = 850; startDelay = retardo; interpolator = salida
            }
            partes += ObjectAnimator.ofFloat(letra, View.SCALE_Y, 1.35f, 1f).apply {
                duration = 850; startDelay = retardo; interpolator = salida
            }
        }
        set.playTogether(partes)
        return set
    }

    /**
     * Cierra el interletrado de .46em a .04em animando el margen
     * lateral de cada letra. Es la firma visual de la intro.
     */
    private fun apretarLetras(
        letras: List<TextView>,
        cuerpoSp: Float,
        retardo: Long,
        duracion: Long
    ): Animator {
        val cuerpoPx = cuerpoSp * res.displayMetrics.scaledDensity
        val desde = cuerpoPx * 0.46f / 2f
        val hasta = cuerpoPx * 0.04f / 2f

        // ═══ AQUI ESTABAN LOS TIRONES ═══
        //
        // Esto movia los MARGENES de cada letra en cada fotograma:
        //
        //     lp.setMargins(m, 0, m, 0)
        //     letra.layoutParams = lp        // <-- requestLayout()
        //
        // Asignar layoutParams dispara requestLayout(), y eso obliga a
        // MEDIR Y COLOCAR el arbol de vistas entero. Con catorce letras,
        // las doce barras del horizonte, los puntos y las capas de
        // degradado encima, eran sesenta pasadas de layout por segundo
        // sobre toda la pantalla. En CSS letter-spacing es barato porque
        // el navegador solo reordena un renglon de texto; en Android no
        // existe ese atajo.
        //
        // translationX da el MISMO movimiento y no toca el layout: es
        // propiedad de dibujo, se resuelve en el hilo de render. La
        // letra i se corre por el hueco acumulado de las i anteriores,
        // menos la mitad del total para que el conjunto siga centrado.
        val centro = (letras.size - 1) / 2f
        return ValueAnimator.ofFloat(desde, hasta).apply {
            this.duration = duracion
            this.startDelay = retardo
            interpolator = entrada
            addUpdateListener { anim ->
                val hueco = (anim.animatedValue as Float) * 2f
                letras.forEachIndexed { i, letra ->
                    letra.translationX = (i - centro) * hueco
                }
            }
        }
    }

    /** Marco de troquel: horizontales primero, verticales después. */
    private fun troquel(
        arriba: View, abajo: View, izq: View, der: View, retardo: Long
    ): Animator {
        // ═══ LOS PIVOTES SE LEEN DESPUES DEL LAYOUT ════════════════
        //
        // Esto era `abajo.pivotX = abajo.width.toFloat()` a secas, y
        // aqui `width` todavia vale CERO: el animador se construye antes
        // de que la vista se haya medido. O sea que las dos lineas que
        // el diseno abre desde la derecha y desde abajo se abrian desde
        // la izquierda y desde arriba, como las otras dos.
        //
        // No se veia porque el marco nunca llego a dibujarse donde
        // debia. Con el bloque del nombre ya bien medido, si se ve.
        arriba.pivotX = 0f
        izq.pivotY = 0f
        abajo.post { abajo.pivotX = abajo.width.toFloat() }
        der.post { der.pivotY = der.height.toFloat() }

        val partes = mutableListOf<Animator>()
        listOf(arriba, abajo).forEach { v ->
            v.scaleX = 0f
            partes += ObjectAnimator.ofFloat(v, View.SCALE_X, 0f, 1f).apply {
                duration = 700; startDelay = retardo; interpolator = entrada
            }
            partes += ObjectAnimator.ofFloat(v, View.ALPHA, 0f, 0.6f).apply {
                duration = 300; startDelay = retardo
            }
        }
        listOf(izq, der).forEach { v ->
            v.scaleY = 0f
            partes += ObjectAnimator.ofFloat(v, View.SCALE_Y, 0f, 1f).apply {
                duration = 550; startDelay = retardo + 350; interpolator = entrada
            }
            partes += ObjectAnimator.ofFloat(v, View.ALPHA, 0f, 0.6f).apply {
                duration = 300; startDelay = retardo + 350
            }
        }
        return AnimatorSet().apply { playTogether(partes) }
    }

    /** Anillo que se expande y se disuelve. */
    private fun anillo(v: View, retardo: Long): Animator {
        v.scaleX = 0.35f
        v.scaleY = 0.35f
        val partes = listOf(
            ObjectAnimator.ofFloat(v, View.SCALE_X, 0.35f, 2.6f),
            ObjectAnimator.ofFloat(v, View.SCALE_Y, 0.35f, 2.6f),
            ObjectAnimator.ofFloat(v, View.ALPHA, 0f, 0.9f, 0f)
        )
        partes.forEach {
            it.duration = 1500
            it.startDelay = retardo
            it.interpolator = entrada
        }
        return AnimatorSet().apply { playTogether(partes) }
    }

    /** Cortina naranja que barre de arriba a abajo y entrega la pantalla. */
    private fun cortinaSalida(v: View, retardo: Long): Animator {
        val alto = res.displayMetrics.heightPixels.toFloat()
        v.translationY = -alto
        val partes = listOf<Animator>(
            ObjectAnimator.ofFloat(v, View.TRANSLATION_Y, -alto, 0f, alto).apply {
                duration = 1150
            },
            ObjectAnimator.ofFloat(v, View.ALPHA, 1f, 1f).apply { duration = 1150 }
        )
        partes.forEach { it.startDelay = retardo; it.interpolator = entrada }
        return AnimatorSet().apply { playTogether(partes) }
    }

    private fun subir(v: View, desdeDp: Float, dur: Long, retardo: Long): Animator {
        v.translationY = dp(desdeDp)
        v.alpha = 0f
        return AnimatorSet().apply {
            playTogether(
                ObjectAnimator.ofFloat(v, View.ALPHA, 0f, 1f).apply { duration = dur },
                ObjectAnimator.ofFloat(v, View.TRANSLATION_Y, dp(desdeDp), 0f).apply {
                    duration = dur; interpolator = entrada
                }
            )
            startDelay = retardo
        }
    }

    private fun bajar(v: View, desdeDp: Float, dur: Long, retardo: Long): Animator {
        v.translationY = -dp(desdeDp)
        v.alpha = 0f
        return AnimatorSet().apply {
            playTogether(
                ObjectAnimator.ofFloat(v, View.ALPHA, 0f, 1f).apply { duration = dur },
                ObjectAnimator.ofFloat(v, View.TRANSLATION_Y, -dp(desdeDp), 0f).apply {
                    duration = dur; interpolator = entrada
                }
            )
            startDelay = retardo
        }
    }

    private fun aparecerDesenfocado(v: View, dur: Long, retardo: Long): Animator {
        v.translationY = dp(20f)
        v.alpha = 0f
        v.scaleX = 1.06f
        v.scaleY = 1.06f
        return AnimatorSet().apply {
            playTogether(
                ObjectAnimator.ofFloat(v, View.ALPHA, 0f, 1f).apply { duration = dur },
                ObjectAnimator.ofFloat(v, View.TRANSLATION_Y, dp(20f), 0f).apply {
                    duration = dur; interpolator = salida
                },
                ObjectAnimator.ofFloat(v, View.SCALE_X, 1.06f, 1f).apply {
                    duration = dur; interpolator = salida
                },
                ObjectAnimator.ofFloat(v, View.SCALE_Y, 1.06f, 1f).apply {
                    duration = dur; interpolator = salida
                }
            )
            startDelay = retardo
        }
    }

    private fun crecerAncho(v: View, dur: Long, retardo: Long): Animator {
        v.pivotX = 0f
        v.scaleX = 0f
        return ObjectAnimator.ofFloat(v, View.SCALE_X, 0f, 1f).apply {
            duration = dur; startDelay = retardo; interpolator = salida
        }
    }
}
