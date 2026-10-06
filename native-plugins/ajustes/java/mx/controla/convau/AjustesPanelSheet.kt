package mx.controla.convau

import android.app.AlertDialog
import android.content.res.ColorStateList
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.os.Bundle
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject
import com.google.android.material.appbar.MaterialToolbar
import org.json.JSONArray
import org.json.JSONObject

/**
 * PANEL DE AJUSTES — una sola Activity para los seis paneles nativos:
 * zonas, plantillas de WhatsApp, firma y contacto, avisos, permisos,
 * mi cuenta e historial de rutas.
 *
 * POR QUÉ UNA Y NO SEIS: los seis son la misma forma — un título, algo
 * de texto explicativo, unos campos y un botón que guarda. En el HTML
 * eso está escrito seis veces, con seis botones de volver y seis
 * juegos de estilos en línea que ya no coinciden entre sí. Aquí el
 * esquema lo manda JS y Kotlin lo pinta; ver AjustesCampos.kt.
 *
 * EL PANEL NO GUARDA NADA POR SU CUENTA. Al tocar un botón manda a JS
 * la clave de la acción y todo lo capturado; JS hace el trabajo real
 * (Firebase, localStorage, Firebase Auth) y responde con el esquema ya
 * actualizado y el mensaje de resultado. Por eso los paneles pueden
 * navegar entre niveles sin código extra: el historial de rutas cambia
 * de la lista de días al detalle de un día simplemente porque JS manda
 * otro esquema.
 *
 * DIÁLOGOS NATIVOS Y NO confirm(): esta Activity está ENCIMA del
 * WebView. Un confirm() del navegador se dibujaría debajo, invisible,
 * y la pantalla parecería trabada. Mismo motivo por el que la
 * validación de la pantalla Mensaje vive del lado de JS.
 */
class AjustesPanelSheet : AppCompatActivity() {

    companion object {
        const val EXTRA_PANEL = "panel"
        const val EXTRA_TITULO = "titulo"
        const val EXTRA_CAMPOS = "camposJson"
        const val EXTRA_MENSAJE = "mensajeJson"
        const val EXTRA_SUBIR = "subirNivel"

        /**
         * "1" = esta actualización solo trae la franja de resultado; los
         * campos NO se vuelven a pintar.
         *
         * Existe por el Centro de envío: generar los mensajes de una
         * cartera del día es un ciclo de veinte o treinta llamadas a la
         * IA, y avisar del avance ("generando 7 de 24") repintando el
         * panel entero en cada vuelta significaría destruir y recrear
         * veinticuatro cajas de texto por mensaje generado, perdiendo el
         * lugar de la lista y el foco del teclado si el gestor estaba
         * corrigiendo algo. Con esto, el avance cuesta una línea de
         * texto.
         */
        const val EXTRA_SOLO_MENSAJE = "soloMensaje"

        /**
         * v419: quién armó el panel y a quién van sus acciones.
         * "kotlin" = AjustesNativos (o CentroEnvioNativo); "js" o nada =
         * la v418 (evento ajAccion a JS). Así un panel que todavía arma JS
         * (Mi cuenta mientras no llegue LoginNativo) sigue hablando con JS.
         */
        const val EXTRA_DUENO = "dueno"

        private const val PEDIR_PERMISOS = 4190

        @Volatile
        private var instanciaAbierta: AjustesPanelSheet? = null

        fun actualizarSiEstaAbierta(datos: Bundle) {
            val inst = instanciaAbierta ?: return
            inst.runOnUiThread {
                try {
                    inst.pintar(datos)
                    // Marca de que SÍ llegó un repintado. La usa volver()
                    // para saber si el puente contestó o no.
                    inst.ultimoPintado = System.currentTimeMillis()
                } catch (e: Throwable) {
                    // ANTES: catch vacío. Un fallo aquí dejaba la pantalla
                    // igual que estaba y el gestor veía "no pasa nada", sin
                    // una sola pista de qué ocurrió. Un error que no se ve
                    // es un error que no se puede reportar.
                    try {
                        val aviso = JSONObject()
                        aviso.put("texto", "No se pudo actualizar la pantalla: " + (e.message ?: e.javaClass.simpleName))
                        aviso.put("tono", "error")
                        inst.pintarFranja(aviso)
                    } catch (err: Throwable) {
                        Traza.anota("AjustesPanelSheet.actualizarSiEstaAbierta", err)
                    }
                }
            }
        }

        fun yaEstaAbierta(): Boolean = instanciaAbierta?.estaViva() == true

        fun cerrarSiEstaAbierta() {
            instanciaAbierta?.runOnUiThread { instanciaAbierta?.finish() }
        }
    }

    /** La barra de título de la v432. null con Gala.PANELES (ahí van ajPanelAtras/Rotulo/Titulo). */
    private var toolbar: MaterialToolbar? = null
    private lateinit var contenedor: LinearLayout
    private var relevo: LinearLayout? = null
    /** TextView y no MaterialButton: en Gala es un TextView (un MaterialButton también lo es). */
    private var relevoBoton: TextView? = null
    private var relevoClave = ""
    private var relevoDesde = 0
    internal lateinit var mensaje: TextView

    private var panel = ""
    private var dueno = AjustesNativos.DUENO_JS
    private var subirNivel = false
    private var vivos: List<AjustesCampos.CampoVivo> = emptyList()
    /** El último esquema pintado. La hoja de zonas saca de aquí su
     *  catálogo en vez de pedírselo a JS con otro viaje por el puente. */
    private var camposActuales: JSONArray = JSONArray()
    /** v447 · «Faltan N» desplegado (Gala.CENTRO_UNO; estado de presentación). */
    private var faltanAbierto = false
    /** v447 · Lo último que se pintó, para repintar al desplegar «Faltan N». */
    private var datosPintados: Bundle? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        // v437 · Los paneles en Gala (Gala.PANELES): su tema pinta en oro lo que
        // dibuja el sistema (cursor, selección, diálogos). En false, la v432.
        setTheme(if (Gala.PANELES) R.style.Theme_ConvAU_Gala else R.style.Theme_ConvAU)
        super.onCreate(savedInstanceState)
        // v419: restaurada por Android sin la app detrás → se relanza la app (ArranqueNativo).
        if (ArranqueNativo.relanzarSiRestauradaSinApp(this, savedInstanceState)) return
        setContentView(if (Gala.PANELES) R.layout.aj_panel_gala else R.layout.aj_panel)
        instanciaAbierta = this

        contenedor = findViewById(R.id.ajPanelCampos)
        mensaje = findViewById(R.id.ajPanelMensaje)
        if (Gala.PANELES) montarGala() else toolbar = findViewById(R.id.ajPanelToolbar)

        // ── Relevo inferior ──
        // El mismo botón de mandar, repetido donde está el pulgar cuando
        // la tarjeta del cliente en turno ya se fue hacia arriba. Solo
        // existe si el esquema trae un campo `relevo`; en los otros cinco
        // paneles se queda en gone y no estorba.
        relevo = findViewById(R.id.ajPanelRelevo)
        relevoBoton = findViewById<TextView>(R.id.ajPanelRelevoBoton).apply {
            setOnClickListener {
                if (relevoClave.isNotBlank()) confirmarYEmitir(relevoClave, "", "")
            }
        }
        findViewById<View>(R.id.ajPanelRelevoSubir).setOnClickListener {
            findViewById<androidx.core.widget.NestedScrollView>(R.id.ajPanelScroll)
                ?.smoothScrollTo(0, 0)
        }
        // Objeto explícito y no lambda: View y NestedScrollView declaran
        // cada uno su propio setOnScrollChangeListener, y con una lambda
        // Kotlin no siempre resuelve cuál de las dos sobrecargas es.
        // Escribir el tipo quita la ambigüedad de raíz — y esto se
        // compila a ciegas, así que no hay dónde enterarse.
        findViewById<androidx.core.widget.NestedScrollView>(R.id.ajPanelScroll)
            ?.setOnScrollChangeListener(
                androidx.core.widget.NestedScrollView.OnScrollChangeListener {
                    _, _, scrollY, _, _ -> actualizarRelevo(scrollY)
                }
            )

        // VOLVER — la flecha y el botón físico de atrás hacen lo mismo.
        //
        // Por qué NO se pregunta siempre a JS: si el panel es de un solo
        // nivel (zonas, firma, contraseña…), volver es cerrar y punto.
        // Mandar el evento y esperar a que JS conteste `cerrarPanel()`
        // introduce un viaje de ida y vuelta que, si el puente no
        // estuviera escuchando, dejaría al gestor encerrado en el panel
        // sin salida. Con la bandera, ese caso deja de existir: solo se
        // consulta a JS cuando JS mismo dijo que hay un nivel arriba —
        // hoy únicamente el detalle de un día en el historial de rutas.
        toolbar?.setNavigationOnClickListener { volver() }

        pintar(intent.extras ?: Bundle())

        // v419: Android reconstruyó el panel (modo sol, memoria): sus extras
        // son de la primera vez. El de Kotlin se vuelve a pintar con lo de ahora.
        if (savedInstanceState != null && dueno == AjustesNativos.DUENO_KOTLIN) {
            try {
                AjustesNativos.alRecrearPanel(this, panel)
            } catch (err: Throwable) {
                Traza.anota("AjustesPanelSheet.recrear", err)
            }
        }
    }


    /**
     * onBackPressed() y no onBackPressedDispatcher: está deprecado pero
     * es lo que RutaSheet ya usa y lo único que este proyecto tiene
     * comprobado que compila. Estrenar API aquí no aporta nada y cada
     * error de compilación cuesta un ciclo completo de Actions.
     */
    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        volver()
    }

    /** Momento del último repintado recibido desde JS. Ver volver(). */
    internal var ultimoPintado: Long = 0L

    /**
     * VOLVER, CON SALIDA GARANTIZADA.
     *
     * EL PROBLEMA REAL (11-ago-2026, panel Importar): en un panel de dos
     * niveles, volver no cerraba nada — mandaba "ajVolver" a JS y se
     * quedaba esperando a que JS contestara repintando el nivel de
     * arriba. Si esa respuesta no llegaba, el gestor quedaba encerrado en
     * el detalle sin ninguna forma de salir: ni la flecha ni el botón
     * físico hacían nada. Hubo que matar la app desde recientes.
     *
     * El propio archivo ya razonaba esto para los paneles de UN nivel
     * ("si el puente no estuviera escuchando, dejaría al gestor
     * encerrado") y por eso ahí volver cierra directo. El caso de dos
     * niveles se quedó sin esa red.
     *
     * AHORA: se sigue preguntando a JS, porque subir un nivel es lo
     * correcto cuando contesta. Pero se apunta la hora y se revisa medio
     * segundo después: si en ese rato NO llegó ningún repintado, se
     * cierra el panel entero. Se pierde el nivel intermedio, que es un
     * precio ridículo comparado con quedarse atrapado.
     */
    private fun volver() {
        if (!subirNivel) {
            finish()
            return
        }
        val antes = ultimoPintado
        emitir("ajVolver", "", "")
        mensaje.postDelayed({
            if (!isFinishing && !isDestroyed && ultimoPintado == antes) {
                finish()
            }
        }, 600L)
    }

    private fun pintar(datos: Bundle) {
        val m = try {
            JSONObject(datos.getString(EXTRA_MENSAJE) ?: "{}")
        } catch (_: Throwable) {
            JSONObject()
        }

        // Avance sin repintar: ver EXTRA_SOLO_MENSAJE.
        if ((datos.getString(EXTRA_SOLO_MENSAJE) ?: "") == "1") {
            pintarFranja(m)
            return
        }

        panel = datos.getString(EXTRA_PANEL) ?: ""
        dueno = datos.getString(EXTRA_DUENO).takeUnless { it.isNullOrBlank() } ?: AjustesNativos.DUENO_JS
        subirNivel = (datos.getString(EXTRA_SUBIR) ?: "") == "1"
        val titulo = datos.getString(EXTRA_TITULO) ?: ""
        toolbar?.title = titulo
        val primeraVez = panel != panelPintado
        if (Gala.PANELES) pintarCabeceraGala(titulo, primeraVez)
        panelPintado = panel

        if (primeraVez) faltanAbierto = false
        datosPintados = datos
        val campos = try {
            JSONArray(centroUno(datos.getString(EXTRA_CAMPOS) ?: "[]"))
        } catch (_: Throwable) {
            JSONArray()
        }

        // Repintar es destruir y recrear todas las vistas, así que el
        // scroll vuelve solo hasta arriba. En los paneles cortos daba
        // igual; en el Centro de envío, marcar como enviado al cliente
        // número veinte te mandaba de vuelta al principio de la lista en
        // cada toque. Se restaura después del siguiente pase de medida,
        // que es cuando el contenido ya tiene alto real y el scroll
        // puede moverse a donde estaba.
        val scroll = findViewById<androidx.core.widget.NestedScrollView>(R.id.ajPanelScroll)
        val posicion = scroll?.scrollY ?: 0

        camposActuales = campos
        vivos = if (Gala.PANELES) {
            AjustesCamposGala.pintar(this, contenedor, campos, primeraVez) { clave, valor, confirmar ->
                confirmarYEmitir(clave, valor, confirmar)
            }
        } else {
            AjustesCampos.pintar(this, contenedor, campos) { clave, valor, confirmar ->
                confirmarYEmitir(clave, valor, confirmar)
            }
        }

        pintarFranja(m)

        // El relevo se configura desde el esquema, no desde el código:
        // {tipo:'relevo', clave:'smsEnviar', texto:'Mandar a Fulano',
        //  desde: 260} — `desde` es cuánto hay que desplazar para que
        //  aparezca, o sea el alto de la tarjeta en turno.
        var cfg: JSONObject? = null
        for (i in 0 until campos.length()) {
            val c = campos.optJSONObject(i) ?: continue
            if (c.optString("tipo", "") == "relevo") { cfg = c; break }
        }
        relevoClave = cfg?.optString("clave", "") ?: ""
        relevoDesde = cfg?.optInt("desde", 240) ?: 0
        relevoUmbralPx = (relevoDesde * resources.displayMetrics.density).toInt()
        relevoBoton?.text = cfg?.optString("texto", "") ?: ""
        actualizarRelevo(scroll?.scrollY ?: 0)

        if (scroll != null && posicion > 0) {
            scroll.post { scroll.scrollTo(0, posicion); actualizarRelevo(posicion) }
        }
    }

    /**
     * Aparece cuando ya se desplazó más que el alto de la tarjeta en
     * turno. Se compara contra un umbral en dp que manda JS y no contra
     * la posición real de la vista: pedirle coordenadas a una vista
     * recién creada devuelve ceros hasta el siguiente pase de medida, y
     * eso hacía parpadear el botón en cada repintado.
     */
    /** Umbral en pixeles, calculado UNA vez por repintado. Antes se
     *  multiplicaba por la densidad en cada cuadro de desplazamiento. */
    private var relevoUmbralPx = 0

    private fun actualizarRelevo(y: Int) {
        val v = relevo ?: return
        val visible = relevoClave.isNotBlank() && y > relevoUmbralPx
        val quiero = if (visible) View.VISIBLE else View.GONE
        if (v.visibility == quiero) return
        v.visibility = quiero

        // El relevo flota ENCIMA del contenido, así que al aparecer tapa
        // los últimos ~90dp — donde justamente vive "Reiniciar avance de
        // hoy". Se le añade ese hueco al final del scroll mientras está
        // visible, y se le quita al ocultarse. Sin esto hay un botón que
        // existe y no se puede tocar, que es peor que no tenerlo.
        val scroll = findViewById<androidx.core.widget.NestedScrollView>(R.id.ajPanelScroll)
        val base = dp(28f)
        scroll?.setPadding(
            scroll.paddingLeft,
            scroll.paddingTop,
            scroll.paddingRight,
            if (visible) base + dp(90f) else base
        )
    }

    private fun dp(v: Float): Int = (v * resources.displayMetrics.density).toInt()

    /**
     * v447 · El Centro de envío de uno en uno (Gala.CENTRO_UNO): reacomoda
     * el esquema con CentroUno. Cualquier otro panel, o si algo no se puede
     * leer, pasa tal cual.
     */
    private fun centroUno(crudo: String): String {
        if (!Gala.PANELES || !Gala.CENTRO_UNO) return crudo
        return try {
            @Suppress("UNCHECKED_CAST")
            val lista = JsonJs.parseONulo(crudo) as? List<Map<String, Any?>> ?: return crudo
            if (!CentroUno.aplica(lista)) crudo else JsonJs.stringify(CentroUno.ordenar(lista, faltanAbierto))
        } catch (err: Throwable) {
            Traza.anota("AjustesPanelSheet.centroUno", err)
            crudo
        }
    }

    // ── v437 · GALA (Gala.PANELES) ────────────────────────────────────

    /** El panel de la última pintada: al cambiar, la cabecera y los campos entran con movimiento. */
    private var panelPintado: String? = null

    /** La franja de resultado, con el renderizador que toca. */
    internal fun pintarFranja(m: JSONObject) {
        if (Gala.PANELES) AjustesCamposGala.pintarMensaje(this, mensaje, m)
        else AjustesCampos.pintarMensaje(this, mensaje, m)
    }

    /** Fondo, botón de volver y relevo en Gala. Los campos los pinta AjustesCamposGala. */
    private fun montarGala() {
        findViewById<View>(R.id.ajPanelRoot).background = GalaFondo(this)
        findViewById<View>(R.id.ajPanelAtras).apply {
            background = GalaPiezas.vidrio(this@AjustesPanelSheet, 24f)
            setOnClickListener { volver() }
        }
        findViewById<View>(R.id.ajPanelRelevo).background = GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(Gala.tono(this@AjustesPanelSheet, 0x000B0B0D), Gala.tono(this@AjustesPanelSheet, 0xE60B0B0D), Gala.tono(this@AjustesPanelSheet, 0xFF0B0B0D))
        )
        findViewById<View>(R.id.ajPanelRelevoBoton).apply {
            background = RippleDrawable(ColorStateList.valueOf(Gala.tono(this@AjustesPanelSheet, 0x33FFFFFF)), GalaPiezas.oro(this@AjustesPanelSheet, 18f), null)
            elevation = Gala.dpF(this@AjustesPanelSheet, 8f)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val oro = ContextCompat.getColor(this@AjustesPanelSheet, R.color.gala_oro)
                outlineSpotShadowColor = oro
                outlineAmbientShadowColor = oro
            }
        }
        findViewById<View>(R.id.ajPanelRelevoSubir).background = GradientDrawable().apply {
            cornerRadius = Gala.dpF(this@AjustesPanelSheet, 18f)
            setColor(ContextCompat.getColor(this@AjustesPanelSheet, R.color.gala_nav))
            setStroke(Gala.dp(this@AjustesPanelSheet, 1f), Gala.tono(this@AjustesPanelSheet, 0x1FFFFFFF))
        }
    }

    /** El rótulo de la sección y el título con su cola en cursiva (PanelesGala). */
    private fun pintarCabeceraGala(titulo: String, animar: Boolean) {
        val rotulo = findViewById<TextView>(R.id.ajPanelRotulo)
        val vistaTitulo = findViewById<TextView>(R.id.ajPanelTitulo)
        rotulo.text = PanelesGala.rotulo(panel)
        val (recto, cursiva) = PanelesGala.titulo(titulo)
        val sb = SpannableStringBuilder(recto)
        if (cursiva.isNotEmpty()) {
            sb.append(" ")
            val desde = sb.length
            sb.append(cursiva)
            sb.setSpan(FuenteSpanGala(Gala.serifItalica(this), ContextCompat.getColor(this, R.color.gala_oro_claro)),
                desde, sb.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        }
        vistaTitulo.text = sb
        vistaTitulo.contentDescription = (recto + " " + cursiva).trim()
        if (animar) {
            GalaMov.aparecer(rotulo, 60L, 600L)
            GalaMov.subir(vistaTitulo, 120L, duracionMs = 700L)
        }
    }

    /**
     * HOJA DE ZONAS. Se intercepta aquí, como el selector de archivos:
     * este botón no le pide nada a JS, abre la hoja directo. JS se entera
     * del resultado con el evento normal ajAccion + la lista elegida.
     *
     * El catálogo viene en el propio campo del esquema, así que la hoja
     * no consulta nada: JS ya sabe cuántos pendientes trae cada colonia
     * —lo calcula al armar la lista— y mandarlo dos veces sería tener dos
     * cuentas que se desincronizan.
     */
    private fun abrirHojaZonas() {
        var cfg: JSONObject? = null
        for (i in 0 until camposActuales.length()) {
            val c = camposActuales.optJSONObject(i) ?: continue
            if (c.optString("tipo", "") == "zonas") { cfg = c; break }
        }
        val zonas = cfg?.optJSONArray("opciones") ?: JSONArray()
        val activas = cfg?.optJSONArray("valor") ?: JSONArray()
        val hoja = AjustesZonasSheet.nueva(zonas.toString(), activas.toString())
        hoja.alAplicar = { elegidas ->
            val arr = JSONArray()
            for (z in elegidas) arr.put(z)
            val accion = cfg?.optString("accion", "smsZonas") ?: "smsZonas"
            val estado = if (dueno == AjustesNativos.DUENO_KOTLIN) {
                alKotlin(accion, arr.toString())
                AjustesSheetPlugin.ENVIADO
            } else AjustesSheetPlugin.emitirEvento("ajAccion", JSObject().apply {
                put("clave", cfg?.optString("accion", "smsZonas") ?: "smsZonas")
                put("valor", arr.toString())
                put("valoresJson", AjustesCampos.valores(vivos).toString())
            })
            // Igual que emitir(): si no salió, se dice. Aquí duele más
            // que en otros sitios porque la hoja ya se cerró y el filtro
            // parecería no haberse aplicado sin ninguna explicación.
            if (estado != AjustesSheetPlugin.ENVIADO) {
                avisoLocal("La app no recibió el filtro ($estado). Cierra el panel y vuelve a abrirlo.")
            }
        }
        // Se muestra por ShellNav como todas las demás: show() directo
        // revienta con "Fragment already added" si la anterior sigue en
        // cola, y ahí el panel se queda sin poder abrir zonas hasta
        // reiniciar la app. Es el mismo fallo que ya se corrigió para
        // las fichas.
        if (!ShellNav.mostrarUnaSola(supportFragmentManager, "ajZonas", hoja)) {
            avisoLocal("No se pudo abrir el filtro de zonas. Toca otra vez.")
        }
    }

    private fun confirmarYEmitir(clave: String, valor: String, confirmar: String) {
        if (clave.isBlank()) return
        if (clave == CentroUno.CLAVE_FALTAN) {
            // v447 · Desplegar la cola es solo dibujo: no va a quien lleva el panel.
            faltanAbierto = !faltanAbierto
            datosPintados?.let { pintar(it) }
            return
        }
        if (clave == "ajAbrirZonas") { abrirHojaZonas(); return }
        if (confirmar.isBlank()) {
            emitir("ajAccion", clave, valor)
            return
        }
        AlertDialog.Builder(this)
            .setMessage(confirmar)
            .setNegativeButton("Cancelar", null)
            .setPositiveButton("Continuar") { _, _ -> emitir("ajAccion", clave, valor) }
            .show()
    }

    /** Escribe en la franja del panel sin pasar por JS. */
    private fun avisoLocal(texto: String) {
        try {
            val aviso = JSONObject()
            aviso.put("texto", texto)
            aviso.put("tono", "")
            pintarFranja(aviso)
        } catch (err: Throwable) {
            Traza.anota("AjustesPanelSheet.avisoLocal", err)
        }
    }

    /**
     * Todo evento lleva SIEMPRE lo capturado en pantalla. Sin eso, JS
     * tendría que adivinar qué había escrito el gestor al momento de
     * tocar el botón — y en el panel de contraseña eso significa
     * perder los tres campos por no mandarlos junto con la acción.
     */
    private fun emitir(evento: String, clave: String, valor: String) {
        // v419: el panel de Kotlin lo atiende Kotlin, con lo capturado.
        if (dueno == AjustesNativos.DUENO_KOTLIN) {
            alKotlin(clave, valor)
            return
        }
        val datos = JSObject()
        datos.put("panel", panel)
        datos.put("clave", clave)
        datos.put("valor", valor)
        datos.put("valoresJson", AjustesCampos.valores(vivos).toString())
        val estado = AjustesSheetPlugin.emitirEvento(evento, datos)
        // Un botón que no hace NADA es el peor de los errores posibles:
        // no se distingue de un botón que sí funcionó pero no cambió nada
        // visible. Si el aviso no salió, se dice.
        if (estado != AjustesSheetPlugin.ENVIADO) {
            avisoLocal("La app no recibió la acción ($estado). Cierra el panel y vuelve a abrirlo.")
        }
    }

    /**
     * Datos NUEVOS sobre una pantalla que ya existía.
     *
     * Con singleTop + FLAG_ACTIVITY_REORDER_TO_FRONT, tocar la barra
     * REUSA esta Activity en vez de crear otra — que es justo lo que
     * evita que se apilen. Pero al reusarse onCreate NO vuelve a correr,
     * así que sin esto la pantalla se quedaría con los datos de la vez
     * anterior: Mensaje abriría el cliente viejo, Ajustes el panel que
     * no era.
     *
     * setIntent() además actualiza el intent que verá el resto de la
     * clase, no solo esta llamada.
     */
    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        try {
            pintar(intent.extras ?: Bundle())
        } catch (err: Throwable) {
            Traza.anota("AjustesPanelSheet.onNewIntent", err)
        }
    }

    /**
     * La acción, a AjustesNativos, con TODO lo capturado (valoresJson hecho
     * mapa). Si algo revienta se dice en la franja: un botón que no hace
     * nada es el peor de los errores.
     */
    private fun alKotlin(clave: String, valor: String) {
        try {
            @Suppress("UNCHECKED_CAST")
            val valores = (JsonPuro.leerONulo(AjustesCampos.valores(vivos).toString()) as? Map<String, Any?>) ?: emptyMap()
            AjustesNativos.alAccionar(this, panel, clave, valor, valores)
        } catch (err: Throwable) {
            Traza.anota("AjustesPanelSheet.alKotlin", err)
            avisoLocal("No se pudo: " + (err.message ?: err.javaClass.simpleName) + " ($clave)")
        }
    }

    // ── Permisos de Android (v419) ─────────────────────────────────
    // CLAUDE.md §7: el permiso se pide en la pantalla nativa. Cámara y
    // ubicación (Permisos) y notificaciones (Avisos) los pide este panel.
    private var alTerminarPermisos: (() -> Unit)? = null

    /** Pide los permisos y llama `alTerminar` con la respuesta ya en el sistema. */
    fun pedirPermisos(permisos: Array<String>, alTerminar: () -> Unit) {
        alTerminarPermisos = alTerminar
        try {
            androidx.core.app.ActivityCompat.requestPermissions(this, permisos, PEDIR_PERMISOS)
        } catch (err: Throwable) {
            Traza.anota("AjustesPanelSheet.pedirPermisos", err)
            alTerminarPermisos = null
            alTerminar()
        }
    }

    @Suppress("DEPRECATION")
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != PEDIR_PERMISOS) return
        val f = alTerminarPermisos
        alTerminarPermisos = null
        try {
            f?.invoke()
        } catch (err: Throwable) {
            Traza.anota("AjustesPanelSheet.permisos", err)
        }
    }

    override fun onDestroy() {
        if (instanciaAbierta === this) {
            instanciaAbierta = null
            if (dueno == AjustesNativos.DUENO_KOTLIN) {
                AjustesNativos.alCerrarPanel(panel)
            } else {
                val datos = JSObject()
                datos.put("panel", panel)
                AjustesSheetPlugin.emitirEvento("ajPanelCerrado", datos)  // sin vigilar: la pantalla ya se va
                // Un panel que todavía arma JS (Mi cuenta) cuelga de la lista de Kotlin.
                if (AjustesNativos.ACTIVO) AjustesNativos.repintarLista()
            }
        }
        super.onDestroy()
    }

    fun estaViva(): Boolean = !isFinishing && !isDestroyed


}
