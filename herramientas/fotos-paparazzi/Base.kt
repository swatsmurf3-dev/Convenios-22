package mx.controla.convau.fotos

import app.cash.paparazzi.DeviceConfig
import app.cash.paparazzi.Paparazzi
import com.android.ide.common.rendering.api.SessionParams
import mx.controla.convau.FirebaseNativeBridge
import mx.controla.convau.HoyDirecto
import mx.controla.convau.RutaBanco
import org.junit.Before
import org.junit.Rule
import java.util.TimeZone

/** Teléfono de gama media (1080×2400, 420 dpi) y tema de la app. */
abstract class Base(modoSol: Boolean = false) {
    /** v558 · Con «Ocultar datos sensibles» encendido (PrivadoFotos.kt). */
    open val privado: Boolean get() = false
    /** Fotos que con la opción encendida no existen: a esa pantalla ya no se llega. */
    open val noAplican: Set<String> get() = emptySet()

    @get:Rule
    val prueba = org.junit.rules.TestName()

    /** Modo Sol = el modo noche de Android (values-night, ver colors_convau.xml). */
    @get:Rule
    val paparazzi = Paparazzi(
        deviceConfig = DeviceConfig.PIXEL_5.copy(
            softButtons = false,
            nightMode = if (modoSol) com.android.resources.NightMode.NIGHT else com.android.resources.NightMode.NOTNIGHT
        ),
        theme = "Theme.ConvAU",
        renderingMode = SessionParams.RenderingMode.NORMAL,
        maxPercentDifference = 0.0,
    )

    @Before
    fun cartera() {
        PrefsEnMemoria.limpiar()
        mx.controla.convau.PrefsNativas.iniciar(PrefsEnMemoria.contexto(paparazzi.context))
        mx.controla.convau.PrefsNativas.escribir("gestorActivo", "angel")
        if (privado) {
            org.junit.Assume.assumeFalse("no se llega con «Ocultar datos sensibles»", prueba.methodName in noAplican)
            org.junit.Assume.assumeTrue("Gala.PRIVACIDAD apagado (solo con --app Ubaldo)", mx.controla.convau.Gala.PRIVACIDAD)
            mx.controla.convau.GalaEstado.ponerPrivado(mx.controla.convau.PrefsNativas.contexto()!!, true)
        }
        // Cada prueba empieza sin pantallas "abiertas" de la anterior (en el
        // teléfono las suelta onDestroy, que aquí nunca llega).
        for (n in listOf("HoySheet", "CarteraSheet", "MensajeSheet", "AjustesSheet", "AjustesPanelSheet",
                "PanelPendientesSheet", "PendientesClienteSheet", "LoginSheet")) {
            try {
                Class.forName("mx.controla.convau.$n").getDeclaredField("instanciaAbierta")
                    .apply { isAccessible = true }.set(null, null)
            } catch (_: NoSuchFieldException) {}
        }
        TimeZone.setDefault(CarteraDePrueba.ZONA_HORARIA)
        // v474 · El mapa de las zonas, con el mosaico salvo en la foto que lo pide (zonasEnElMapa).
        mx.controla.convau.ZonasMapaGala.sinMapa = false
        // La cartera "leída" por el puente nativo, como tras la primera lectura.
        Montaje.poner(FirebaseNativeBridge, "clientesHoy", CarteraDePrueba.hoy)
        Montaje.poner(FirebaseNativeBridge, "clientesCrudos", CarteraDePrueba.crudos)
        @Suppress("UNCHECKED_CAST")
        val lecturas = Montaje.leer(FirebaseNativeBridge, "lecturas") as MutableMap<String, FirebaseNativeBridge.Lectura>
        lecturas["zonas"] = FirebaseNativeBridge.Lectura(CarteraDePrueba.zonas, CarteraDePrueba.AHORA, CarteraDePrueba.zonas.size)
        lecturas["compromisos"] = FirebaseNativeBridge.Lectura(CarteraDePrueba.compromisos, CarteraDePrueba.AHORA, CarteraDePrueba.compromisos.size)
        // v465 · Sin intentos de otros teléfonos ni gestor nativo: la prueba que los quiere los pone (intentosDeOtroTelefono).
        lecturas.remove(mx.controla.convau.ContactoCompartido.NODO)
        Montaje.poner(FirebaseNativeBridge, "gestorPreparado", "")
        HoyDirecto.ultimaRutaJson = CarteraDePrueba.aJson(RutaBanco.lista(CarteraDePrueba.crudos)).toString()
    }

    /**
     * v479 · «Escribirle mañana» en la cartera de prueba («ahora»: lunes 5 a las
     * 11:20). De `ids` (al menos 8, sin mensajes en la memoria: esos van con la
     * hora real y saldrían escritos): tres para hoy (apartados anoche), uno de
     * antes (para ayer), uno que todavía descansa (escrito ayer antes de
     * apartarlo), uno ya escrito hoy y dos para mañana. La cartera cruda queda
     * con sus marcas y los intentos, en el almacén de GalaEstado.
     */
    /**
     * v480 · La noche: solo apartados para mañana (el 6/10, apartados hace una hora), sin nada para hoy.
     * Es lo que ve el gestor mientras aparta en su casa.
     */
    fun ponerApartadosDeNoche(ids: List<String>) {
        val a = CarteraDePrueba.AHORA
        val marcas = ids.associateWith { mapOf<String, Any>("el" to "6/10/2026", "ms" to a - 3_600_000L) }
        val lista = CarteraDePrueba.crudos.map { (k, v) ->
            val m = marcas[k]
            if (m == null) k to v else k to (v + (mx.controla.convau.EscribirManana.CAMPO to m))
        }
        Montaje.poner(FirebaseNativeBridge, "clientesCrudos", lista)
    }

    fun ponerApartados(ids: List<String>): Map<String, List<String>> {
        require(ids.size >= 8) { "hacen falta 8 clientes para apartar y llegaron " + ids.size }
        val a = CarteraDePrueba.AHORA
        val h = 3_600_000L
        val papeles = linkedMapOf(
            "hoy" to ids.subList(0, 3), "antes" to listOf(ids[3]), "descansa" to listOf(ids[4]),
            "escrito" to listOf(ids[5]), "manana" to ids.subList(6, 8),
        )
        fun marca(el: String, ms: Long): Map<String, Any> = mapOf("el" to el, "ms" to ms)
        val marcas = HashMap<String, Map<String, Any>>()
        papeles.getValue("hoy").forEach { marcas[it] = marca("5/10/2026", a - 14 * h) }
        marcas[ids[3]] = marca("4/10/2026", a - 39 * h)
        marcas[ids[4]] = marca("5/10/2026", a - 13 * h)
        marcas[ids[5]] = marca("5/10/2026", a - 15 * h)
        papeles.getValue("manana").forEach { marcas[it] = marca("6/10/2026", a - h) }
        val lista = CarteraDePrueba.crudos.map { (k, v) ->
            val m = marcas[k]
            if (m == null) k to v else k to (v + (mx.controla.convau.EscribirManana.CAMPO to m))
        }
        Montaje.poner(FirebaseNativeBridge, "clientesCrudos", lista)
        val ctx = mx.controla.convau.PrefsNativas.contexto() ?: error("sin contexto")
        val prefs = ctx.getSharedPreferences("convau_gala", android.content.Context.MODE_PRIVATE)
        var g: String? = prefs.getString("intentos:angel", null)
        g = mx.controla.convau.Contacto.anotar(g, ids[4], mx.controla.convau.Contacto.Tipo.ESCRITO, a - 23 * h)
        g = mx.controla.convau.Contacto.anotar(g, ids[5], mx.controla.convau.Contacto.Tipo.ESCRITO, a - 2 * h)
        prefs.edit().putString("intentos:angel", g).commit()
        return papeles
    }

    /**
     * v465 · Los intentos que «llegaron de otro teléfono» del gestor: la
     * lectura del nodo intentosContacto, como la da Firebase, del gestor de
     * las fotos (IntentosCompartidos solo la usa si es del gestor activo).
     */
    fun intentosDeOtroTelefono(porCliente: Map<String, List<mx.controla.convau.Contacto.Intento>>) {
        val valor = porCliente.mapValues { (_, l) ->
            l.associate { mx.controla.convau.ContactoCompartido.clave(it) to mx.controla.convau.ContactoCompartido.valor(it) }
        }
        @Suppress("UNCHECKED_CAST")
        val lecturas = Montaje.leer(FirebaseNativeBridge, "lecturas") as MutableMap<String, FirebaseNativeBridge.Lectura>
        lecturas[mx.controla.convau.ContactoCompartido.NODO] = FirebaseNativeBridge.Lectura(valor, CarteraDePrueba.AHORA, valor.size)
        Montaje.poner(FirebaseNativeBridge, "gestorPreparado", "angel")
    }

    /** Con las animaciones de entrada ya terminadas (ver Reloj). */
    /**
     * ShellNav.puedeLanzar() no deja abrir la misma pantalla dos veces en
     * 800 ms; el reloj de layoutlib arranca en 0 en cada prueba, así que
     * se le dice que la última vez fue hace mucho.
     */
    fun permitirLanzar() {
        @Suppress("UNCHECKED_CAST")
        val m = Montaje.leer(mx.controla.convau.ShellNav, "ultimoLanzamiento") as MutableMap<String, Long>
        val claves = m.keys + listOf("HoySheet", "CarteraSheet", "MensajeSheet", "AjustesSheet",
            "AjustesPanelSheet", "PanelPendientesSheet", "PendientesClienteSheet")
        for (k in claves) m[k] = Long.MIN_VALUE / 4
    }

    fun anfitrion(): Anfitrion = Montaje.montar(paparazzi, Anfitrion::class.java)

    /**
     * Corre `accion` sobre una pantalla anfitriona y monta la Activity que
     * la app pidió con startActivity, con el intent tal cual.
     */
    fun abrirDesde(accion: (Anfitrion) -> Unit): android.app.Activity {
        permitirLanzar()
        val a = anfitrion()
        accion(a)
        val intent = a.lanzados.lastOrNull() ?: error("la app no pidió abrir ninguna pantalla")
        @Suppress("UNCHECKED_CAST")
        val clase = Class.forName(intent.component!!.className) as Class<android.app.Activity>
        return Montaje.montar(paparazzi, clase, intent)
    }


    /**
     * Una hoja (DialogFragment) que la app ya mostró sobre `a`: se lleva el
     * FragmentManager hasta que la hoja arma su diálogo, y se fotografía
     * la ventana del diálogo encima de `fondo` (la pantalla de abajo) con
     * el velo oscuro que pone Android.
     */
    /** `antes`: corre con la hoja ya medida (para desplazarla o tocar algo), justo antes de la foto. */
    fun fotoHoja(a: androidx.fragment.app.FragmentActivity, fondo: android.view.View?, nombre: String? = null, antes: ((android.view.View) -> Unit)? = null) {
        a.supportFragmentManager.executePendingTransactions()
        Montaje.arrancar(a)
        a.supportFragmentManager.executePendingTransactions()
        val hoja = a.supportFragmentManager.fragments
            .filterIsInstance<androidx.fragment.app.DialogFragment>().lastOrNull()
            ?: error("la app no mostró ninguna hoja")
        val dialogo = hoja.dialog ?: error("la hoja ${hoja.javaClass.simpleName} no armó su diálogo")
        val ventana = dialogo.window!!.decorView
        (ventana.parent as? android.view.ViewGroup)?.removeView(ventana)
        val marco = android.widget.FrameLayout(paparazzi.context)
        val mp = android.view.ViewGroup.LayoutParams.MATCH_PARENT
        if (fondo != null) {
            (fondo.parent as? android.view.ViewGroup)?.removeView(fondo)
            marco.addView(fondo, mp, mp)
            marco.addView(android.view.View(paparazzi.context).apply { setBackgroundColor(0x99000000.toInt()) }, mp, mp)
        }
        marco.addView(ventana, mp, mp)
        if (antes != null) {
            Reloj.asentar(marco)
            antes(marco)
        }
        foto(marco, nombre)
    }

    /**
     * v448 · Una hoja animada, cuadro por cuadro: una foto en cada tiempo
     * (ms desde que se mostró, en orden). Para el guion de la intro: quien
     * no puede ver la animación la lee en fotos.
     */
    fun fotosHojaEn(a: androidx.fragment.app.FragmentActivity, tiempos: List<Long>, prefijo: String) {
        a.supportFragmentManager.executePendingTransactions()
        Montaje.arrancar(a)
        a.supportFragmentManager.executePendingTransactions()
        val hoja = a.supportFragmentManager.fragments
            .filterIsInstance<androidx.fragment.app.DialogFragment>().lastOrNull()
            ?: error("la app no mostró ninguna hoja")
        val ventana = (hoja.dialog ?: error("sin diálogo")).window!!.decorView
        (ventana.parent as? android.view.ViewGroup)?.removeView(ventana)
        val marco = android.widget.FrameLayout(paparazzi.context)
        val mp = android.view.ViewGroup.LayoutParams.MATCH_PARENT
        marco.addView(ventana, mp, mp)
        var antes = 0L
        for (t in tiempos) {
            Reloj.asentar(marco, maxOf(0L, t - antes))
            antes = t
            paparazzi.snapshot(marco, prefijo + "_" + t + "ms")
        }
    }

    private fun tieneCompose(v: android.view.View): Boolean =
        v is androidx.compose.ui.platform.AbstractComposeView ||
            (v is android.view.ViewGroup && (0 until v.childCount).any { tieneCompose(v.getChildAt(it)) })

    /**
     * Las ventanas que la app abre con Dialog.show() (AlertDialog, hojas
     * sueltas). El WindowManager de layoutlib las cuelga de una «raíz
     * base» si se le da una; aquí se le da un marco encima de `fondo` y se
     * fotografía todo junto, con el velo oscuro de Android.
     */
    fun fotoDialogo(act: android.app.Activity, fondo: android.view.View?, accion: () -> Unit) {
        val wm = act.windowManager
        val marco = android.widget.FrameLayout(paparazzi.context)
        val mp = android.view.ViewGroup.LayoutParams.MATCH_PARENT
        if (fondo != null) {
            (fondo.parent as? android.view.ViewGroup)?.removeView(fondo)
            marco.addView(fondo, mp, mp)
        }
        val ventanas = android.widget.FrameLayout(paparazzi.context)
        marco.addView(ventanas, mp, mp)
        val antes = Montaje.leer(wm, "mBaseRootView")
        Montaje.poner(wm, "mBaseRootView", ventanas)
        Montaje.poner(wm, "mCurrentRootView", null)
        try {
            accion()
        } catch (e: NullPointerException) {
            // layoutlib cuelga la ventana (con su velo, dimAmount) y luego
            // quiere enlazarla a un ViewRootImpl que este marco no tiene.
            // La vista ya quedó colgada: es lo único que hace falta.
            if (e.stackTrace.none { it.className.contains("ViewRootImpl_Accessor") }) throw e
        } finally {
            Montaje.poner(wm, "mBaseRootView", antes)
            Montaje.poner(wm, "mCurrentRootView", null)
        }
        check(ventanas.childCount > 0) { "la app no abrió ninguna ventana" }
        foto(marco)
    }

    fun foto(v: android.view.View, nombre: String? = null) {
        // Las pantallas de Compose se componen al pegarse a la ventana de
        // Paparazzi; medirlas antes, sueltas, revienta.
        if (!tieneCompose(v)) Reloj.asentar(v)
        paparazzi.snapshot(v, nombre)
        // Después de la foto: si algo se ve, la foto enseña dónde.
        if (privado) Sensible.revisar(v)
    }
}
