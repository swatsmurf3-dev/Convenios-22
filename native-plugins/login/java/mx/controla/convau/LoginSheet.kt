package mx.controla.convau

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.text.method.PasswordTransformationMethod
import android.webkit.ValueCallback
import android.webkit.WebView
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.TextView
import com.google.android.material.bottomsheet.BottomSheetDialogFragment
import com.google.android.material.button.MaterialButton
import com.google.android.material.textfield.TextInputEditText
import com.google.android.material.textfield.TextInputLayout
import org.json.JSONObject

/**
 * Pantalla de Login — "Boleto Nocturno". REESCRITA tras un crash de
 * arranque en el primer intento.
 *
 * CAUSA REAL DEL CRASH (primer intento): LoginFragment era un Fragment
 * normal, inyectado a mano en MainActivity con
 * `root.addView(contenedor)` + `fragmentTransaction.replace(idGenerado)`
 * sobre android.R.id.content — manipulación directa del árbol de vistas
 * que Capacitor ya construyó, disparada por Kotlin desde
 * onPageLoaded() sin que JS lo pidiera. Compilaba limpio (no era un
 * error de sintaxis) pero rompía en tiempo de ejecución.
 *
 * CORRECCIÓN: se sigue el MISMO patrón que ya llevan 4 pantallas en
 * producción sin un solo crash — ClienteSheet, EditarClienteSheet,
 * NuevoClienteSheet, y el diálogo de duplicados, todos en
 * NativeSheetPlugin.kt:
 *   1) Un DialogFragment (no un Fragment inyectado a mano).
 *   2) Mostrado con `.show(fragmentManager, tag)` — Android maneja el
 *      árbol de vistas internamente, sin tocar android.R.id.content.
 *   3) Invocado como @PluginMethod de un @CapacitorPlugin, llamado
 *      desde JS — el mismo ciclo de vida que Capacitor ya espera,
 *      nunca una decisión unilateral de Kotlin.
 *
 * PATRÓN — igual que antes, sigue sin reimplementar autenticación:
 * escribe en los campos ocultos #login-email / #login-pass del HTML de
 * siempre y llama a window.doLogin(), que ya existe, ya maneja los
 * códigos de error de Firebase y ya está probado en producción.
 *
 * Contrato de eventos (mismo patrón que NativeSheetPlugin.kt):
 *   JS -> Kotlin  : Capacitor.Plugins.LoginSheetPlugin.mostrarLogin()
 *                   abre esta hoja. JS decide CUÁNDO mostrarla — Kotlin
 *                   nunca se auto-invoca.
 *   Kotlin -> JS  : evaluateJavascript(...) para escribir campos y
 *                   disparar doLogin() / recuperarContrasena() /
 *                   cambiarDeGestor(), funciones window.* existentes.
 *   Kotlin -> JS (evento) : notifyListeners("loginExitoso", ...) cuando
 *                   el sondeo confirma sesión iniciada — ver
 *                   LoginSheetPlugin.kt.
 *
 * Bandera de reversión (§7): JS solo llama a mostrarLogin() si
 * convau_nativo.login == true en localStorage. Si el interruptor de
 * Ajustes lo apaga, JS nunca invoca el plugin y el HTML de login de
 * siempre sigue siendo lo único que se ve — el control de la bandera
 * vive del lado de JS, no de Kotlin, a propósito: es JS quien decide
 * si pedir la hoja nativa o no.
 */
class LoginSheet : BottomSheetDialogFragment() {

    /**
     * ═══ INTERRUPTOR DE REVERSIÓN ═══
     *
     * true  -> pantalla nueva (lg_login.xml, con intro y revelado)
     * false -> boleto de siempre (lg_login_boleto.xml)
     *
     * El camino viejo NO se borró: vive entero en cablearBoleto() y en
     * su layout. Volver es cambiar esta línea y compilar, en vez de
     * revertir cinco archivos desde la calle. Es la regla del proyecto
     * para cambios grandes de pantalla y aquí pesa el doble: son cinco
     * archivos nativos que se compilan a ciegas.
     */
    private val usarLoginNuevo = true

    var onExito: (() -> Unit)? = null
    var onCancelar: (() -> Unit)? = null

    /** El propio WebView de Capacitor, recibido desde el plugin — ver companion. */
    private var webView: WebView? = null

    // Qué gestor tiene la sesión que se está por abrir. Solo sirve
    // para la sesión nativa de Firebase en paralelo (ver el gancho
    // en btnEntrar más abajo) — el login real que el gestor ve nunca
    // depende de este valor.
    private var gestorId: String = ""

    private var sondeoActivo = false
    private val manejador = android.os.Handler(android.os.Looper.getMainLooper())

    // ── Estado de la pantalla nueva ──
    // Vive en el fragmento y no en cablearNuevo() porque tiene que
    // sobrevivir entre toques: una variable local dentro de la funcion
    // de cableado se pierde en cuanto la funcion termina.
    private var animador: LoginAnimador? = null
    private var passVisible = false
    private var recordar = false
    private var enviando = false
    /** Como quiere verse el gestor en el revelado. Se lee de JS al abrir. */
    private var nombreGestor = ""

    companion object {
        /** v421 · «¿Olvidaste tu contraseña?» por JS: cuántas lecturas de #login-error (de 300 ms) antes de rendirse. */
        const val RECUPERAR_VUELTAS = 40
        const val RECUPERAR_SIN_RESPUESTA =
            "Se pidió el correo de recuperación, pero la app no supo la respuesta en 12 s."
        const val RECUPERAR_SIN_PAGINA =
            "No se pudo pedir el correo de recuperación: la página de la app no está lista."

        /**
         * A diferencia de ClienteSheet.nuevaInstancia(), que recibe datos
         * por Bundle, esta recibe el WebView directamente como propiedad
         * — igual trato que las fotos en ClienteSheet: un WebView no es
         * serializable en un Bundle, así que viaja como referencia directa
         * al objeto, asignada antes de mostrar la hoja.
         */
        // Mismos valores que GESTORES en www/index.html. Viven aquí
        // duplicados por el mismo motivo que la config de Firebase en
        // FirebaseNativeBridge: no hay forma de leer JS antes de que el
        // WebView exista, y el boleto se pinta antes que eso.
        /** Solo se usa si no se pudo leer qué gestor está activo. */
        private const val MARCA_APP = "Convenios"

        private val NUMERO_GESTOR = mapOf(
            "angel" to "01",
            "garcia" to "02",
            "romero" to "03",
            "camacho" to "04",
            "josue" to "05",
            "angeldos" to "06"
        )
        // La llave "josue" es el id interno del talón 05 y NO se renombra:
        // está atada al proyecto de Firebase `josue-garza` y a las variables
        // de entorno CMB_JOSUE_* / FB_JOSUE_* de Netlify. El gestor se llama
        // Guillermo Garza y eso es lo único que se pinta. Ver el comentario
        // largo en GESTORES de www/index.html.
        // El talón 06 es la cartera de PRUEBAS de Angel: mismo nombre que
        // el 01 porque es la misma persona, otra base. Lo que las
        // distingue en pantalla es el talón y el apellido de abajo.
        private val NOMBRE_GESTOR = mapOf(
            "angel" to "Angel Ubaldo",
            "garcia" to "García",
            "romero" to "Romero",
            "camacho" to "Carlos Camacho",
            "josue" to "Guillermo Garza",
            "angeldos" to "Angel Ubaldo"
        )

        /**
         * v419: GESTOR_ACTIVO.nombre de JS, para la hoja Mensaje de Kotlin
         * (el {gestor} de las plantillas cuando no hay nombreGestor
         * guardado). null si el id no es de un gestor conocido.
         */
        fun nombreDelGestor(id: String): String? = NOMBRE_GESTOR[id]

        /** Lo que va en el logotipo del login: "Cobranza Ubaldo".
         *
         *  EL 06 DICE "Pruebas" Y NO "Ubaldo". Es la cartera de ensayo de
         *  Angel, sobre otra base. Esta pantalla es la única que se ve
         *  antes de tener sesión, o sea la única donde todavía cabe
         *  equivocarse de cartera; con las dos diciendo "Cobranza Ubaldo"
         *  no habría forma de notarlo hasta estar dentro. */
        private val APELLIDO_GESTOR = mapOf(
            "angel" to "Ubaldo",
            "garcia" to "García",
            "romero" to "Romero",
            "camacho" to "Camacho",
            "josue" to "Garza",
            "angeldos" to "Pruebas"
        )

        fun nuevaInstancia(webView: WebView?, gestorId: String): LoginSheet {
            val hoja = LoginSheet()
            hoja.webView = webView
            hoja.gestorId = gestorId
            return hoja
        }

        // ── v419 · LOGIN NATIVO PURO ─────────────────────────────────
        // Las tablas de arriba son también las de LoginNativo (el nombre
        // de la semilla de la firma, el talón del desempate): no se abre
        // una séptima copia de los gestores.

        fun nombreDe(id: String): String = NOMBRE_GESTOR[id] ?: ""

        fun numeroDe(id: String): String = NUMERO_GESTOR[id] ?: ""

        /**
         * La hoja viva. La abren JS (LoginSheetPlugin) y Kotlin
         * (LoginNativo): quien quiera abrirla pregunta aquí primero.
         */
        @Volatile private var instanciaAbierta: LoginSheet? = null

        fun yaEstaAbierta(): Boolean {
            val h = instanciaAbierta ?: return false
            return h.isAdded && h.dialog?.isShowing == true && !h.restaurada
        }

        /** Vuelve a leer de quién es la cartera (tras «Cambiar de gestor»). */
        fun repintarSiEstaAbierta() {
            val h = instanciaAbierta ?: return
            try { h.pintarGestor?.invoke() } catch (t: Throwable) { Traza.anota("LoginSheet.repintar", t) }
        }
    }

    /** Pinta el rótulo/talón con el gestor fijo; lo pone cada pantalla al cablearse. */
    private var pintarGestor: (() -> Unit)? = null

    /**
     * La recreó Android sola (volvió el proceso con la hoja en su
     * FragmentManager): sin WebView ni oyentes, así que se ve pero no
     * entrega nada. No cuenta como abierta: quien abra la hoja pone una
     * nueva, que la sustituye (misma etiqueta).
     */
    var restaurada = false
        private set

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        restaurada = savedInstanceState != null
        instanciaAbierta = this
    }

    override fun onDestroy() {
        if (instanciaAbierta === this) instanciaAbierta = null
        super.onDestroy()
    }

    /**
     * CAUSA REAL DEL SEGUNDO CRASH (confirmada por CrashReporter, con
     * stack trace completo): TextInputLayout de Material Components
     * exige que el tema bajo el que se infla sea Theme.MaterialComponents
     * o descendiente ("IllegalArgumentException: The style on this
     * component requires your app theme to be Theme.MaterialComponents").
     * MainActivity usa AppTheme (Theme.AppCompat.DayNight.NoActionBar,
     * el que Capacitor genera por defecto) — NO es descendiente de
     * MaterialComponents, y BottomSheetDialogFragment por defecto hereda
     * el tema de la Activity que lo aloja, no uno propio.
     *
     * CORRECCIÓN: se sigue el patrón oficial de DialogFragment para
     * forzar un tema propio en ESTE diálogo específico — override
     * getTheme(), documentado en el propio repositorio de
     * material-components-android (issue #99) como la solución
     * correcta. Theme.ConvAU (definido en theme_convau.xml, ya
     * confirmado como recurso válido en un build anterior) hereda de
     * Theme.MaterialComponents.DayNight.NoActionBar, así que satisface
     * el requisito sin tocar MainActivity ni el WebView de Capacitor.
     */
    override fun getTheme(): Int = R.style.Theme_ConvAU

    /**
     * CAUSA REAL DE LA "PANTALLA NEGRA" (segunda corrección — la primera,
     * minimumHeight + WindowMetrics, no resolvió el problema, lo que
     * confirma que la causa nunca fue la altura del sheet).
     *
     * getTheme() cambia el tema del Dialog contenedor, pero NO cambia el
     * Context que LayoutInflater usa dentro de onCreateView() — ese
     * Context sigue siendo el original de MainActivity (con AppTheme,
     * NO descendiente de MaterialComponents). Confirmado en 3 fuentes
     * independientes reportando exactamente este bug de
     * BottomSheetDialogFragment (issues #99 y #2283 de
     * material-components-android, y un artículo de Lightrun que cita
     * ambos): "el inflater proporcionado por onCreateView usa el
     * contexto de la aplicación, que no tiene el tema de la app
     * aplicado".
     *
     * Esto explica el síntoma exacto reportado: TextInputLayout ya no
     * crashea (se construye leyendo el tema completo del Dialog), pero
     * los estilos @style/Widget.ConvAU.* del layout (botones, colores)
     * pueden no resolver contra Theme.ConvAU durante el inflado en sí —
     * de ahí que todo se vea del color de fondo oscuro sin contraste
     * visible, sin que nada llegue a crashear.
     *
     * CORRECCIÓN documentada y verificada en las mismas 3 fuentes:
     * envolver el contexto del inflater con ContextThemeWrapper ANTES
     * de inflar, con inflater.cloneInContext(...).
     */
    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        // v440 · El acceso en Gala (Gala.ACCESO): su tema (cursor y selección en oro) y su layout.
        val tema = if (usarLoginNuevo && Gala.ACCESO) R.style.Theme_ConvAU_Gala else R.style.Theme_ConvAU
        val contextoConTema = android.view.ContextThemeWrapper(requireContext(), tema)
        val inflaterConTema = inflater.cloneInContext(contextoConTema)
        val cual = if (usarLoginNuevo) (if (Gala.ACCESO) R.layout.lg_login_gala else R.layout.lg_login) else R.layout.lg_login_boleto
        return inflaterConTema.inflate(cual, container, false)
    }

    /**
     * ═══ EL TAMANO DE LA HOJA SE FIJA AQUI ═══════════════════════════
     *
     * Mismo trato que IntroSheet, y por la misma razon larga que esta
     * anotada alli: los layout_width/layout_height de la RAIZ del XML no
     * llegan vivos a la pantalla. Un DialogFragment infla con
     * `container == null`, LayoutInflater no le pone layoutParams, y
     * BottomSheetDialog acaba dandole los de
     * FrameLayout.generateDefaultLayoutParams() — match_parent en los
     * dos ejes, diga lo que diga el XML.
     *
     * Lo que si manda es el alto de design_bottom_sheet, que nace en
     * wrap_content. En MATCH_PARENT su medida es EXACTLY contra el
     * CoordinatorLayout y esa medida baja entera a lgRoot.
     *
     * AQUI NO ES COSMETICA. El revelado del gestor es una sobrecapa
     * match_parent DENTRO de lgRoot: cubre exactamente lo que mida
     * lgRoot y ni un pixel mas. Con la hoja medida por su contenido, la
     * animacion se dibujaba dentro de una caja mas corta que la
     * pantalla.
     *
     * El minimumHeight de cablearNuevo() se retiro: con una medida
     * EXACTLY encima no hace nada, y un parametro que parece trabajar y
     * no trabaja es como se perdieron los dos ciclos de la intro.
     */
    override fun onStart() {
        super.onStart()

        val hoja = dialog?.findViewById<View>(
            com.google.android.material.R.id.design_bottom_sheet
        )
        if (hoja == null) {
            Traza.anota("LoginSheet.onStart", "no se encontro design_bottom_sheet")
            return
        }

        // Se MODIFICA el alto de los params que ya tiene, no se
        // sustituyen: son los que llevan el layout_behavior.
        val paramsHoja = hoja.layoutParams
        if (paramsHoja != null) {
            paramsHoja.height = ViewGroup.LayoutParams.MATCH_PARENT
            hoja.layoutParams = paramsHoja
        }
        com.google.android.material.bottomsheet.BottomSheetBehavior.from(hoja).apply {
            state = com.google.android.material.bottomsheet.BottomSheetBehavior.STATE_EXPANDED
            skipCollapsed = true
        }

        view?.let { v ->
            val paramsRaiz = v.layoutParams
            if (paramsRaiz != null) {
                paramsRaiz.width = ViewGroup.LayoutParams.MATCH_PARENT
                paramsRaiz.height = ViewGroup.LayoutParams.MATCH_PARENT
                v.layoutParams = paramsRaiz
            } else {
                v.layoutParams = ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            }
            v.requestLayout()
        }
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        if (usarLoginNuevo) cablearNuevo(view) else cablearBoleto(view)
    }

    /**
     * PANTALLA NUEVA — el diseno con revelado del gestor.
     *
     * No reimplementa autenticacion: escribe en los campos de siempre
     * y llama a window.doLogin(), igual que el boleto. Lo unico que
     * cambia es lo que se ve y que el exito pasa por revelar().
     *
     * La INTRO no vive aqui: se movio al arranque de la app
     * (IntroSheet + IntroPlugin), porque esta pantalla solo aparece
     * cuando no hay sesion y Firebase la guarda. El <include> de
     * lg_intro sigue en el layout, apagado (lgIntroRoot nace en gone),
     * por si algun dia vuelve a querer verse aqui.
     */
    private fun cablearNuevo(view: View) {
        // El tamano de la hoja lo fija onStart() con los layoutParams de
        // design_bottom_sheet. Aqui habia un minimumHeight que dejo de
        // hacer falta: bajo una medida EXACTLY no participa.

        val anim = LoginAnimador(view)
        animador = anim
        if (Gala.ACCESO) vestirGala(view)

        val usuario = view.findViewById<EditText>(R.id.lgUsuario)
        val pass = view.findViewById<EditText>(R.id.lgPass)
        val ojo = view.findViewById<ImageButton>(R.id.lgOjo)
        val entrar = view.findViewById<FrameLayout>(R.id.lgEntrar)
        val entrarTexto = view.findViewById<TextView>(R.id.lgEntrarTexto)
        val error = view.findViewById<TextView>(R.id.lgError)
        val recordarFila = view.findViewById<LinearLayout>(R.id.lgRecordarFila)
        val recordarCaja = view.findViewById<View>(R.id.lgRecordarCaja)
        val olvide = view.findViewById<TextView>(R.id.lgOlvide)
        val rotulo = view.findViewById<TextView>(R.id.lgRotulo)
        val version = view.findViewById<TextView>(R.id.lgVersion)
        val sinConexion = view.findViewById<View>(R.id.lgSinConexion)

        // v419: `ok` pinta en verde (el correo de recuperación salió, como
        // el var(--green) de JS); todo lo demás, en el rojo de siempre.
        fun mostrarError(msg: String?, ok: Boolean = false) {
            if (msg.isNullOrBlank()) {
                error.visibility = View.GONE
            } else {
                error.setTextColor(androidx.core.content.ContextCompat.getColor(
                    requireContext(),
                    if (Gala.ACCESO) (if (ok) R.color.gala_salvia else R.color.gala_rosa)
                    else (if (ok) R.color.lg_verde else R.color.lg_error)))
                error.text = msg
                error.visibility = View.VISIBLE
            }
        }

        // v419 · LOGIN NATIVO PURO: Kotlin hace el login (LoginNativo).
        val nativo = LoginNativo.usarNativo()

        // El error se borra en cuanto el gestor corrige.
        val limpiaError = object : android.text.TextWatcher {
            override fun afterTextChanged(s: android.text.Editable?) {
                if (error.visibility == View.VISIBLE) error.visibility = View.GONE
            }
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
        }
        usuario.addTextChangedListener(limpiaError)
        pass.addTextChangedListener(limpiaError)

        fun pintarRecordar() {
            recordarCaja.setBackgroundResource(
                if (Gala.ACCESO) (if (recordar) R.drawable.gala_check_on else R.drawable.gala_check_off)
                else (if (recordar) R.drawable.lg_check_on else R.drawable.lg_check_off)
            )
        }
        pintarRecordar()
        recordarFila.setOnClickListener { recordar = !recordar; pintarRecordar() }

        ojo.setOnClickListener {
            passVisible = !passVisible
            pass.transformationMethod =
                if (passVisible) null else PasswordTransformationMethod.getInstance()
            pass.setSelection(pass.text?.length ?: 0)
            ojo.setColorFilter(
                androidx.core.content.ContextCompat.getColor(
                    requireContext(),
                    if (Gala.ACCESO) (if (passVisible) R.color.gala_oro else R.color.gala_tenue)
                    else (if (passVisible) R.color.lg_naranja else R.color.lg_marcador)
                )
            )
        }

        // QUIEN ES EL GESTOR YA SE SABE ANTES DE ENTRAR.
        //
        // El selector lo eligio y su Firebase es el que esta cargado, asi
        // que el nombre del revelado no necesita venir de ningun backend:
        // sale de las mismas tablas que ya alimentan el boleto.
        fun pintarConGestor(id: String) {
            val nombre = NOMBRE_GESTOR[id] ?: ""
            val num = NUMERO_GESTOR[id] ?: ""
            nombreGestor = if (nombre.isNotBlank()) nombre else MARCA_APP
            if (nombre.isNotBlank()) rotulo.text = "Cartera de $nombre"
            // v448 · «Convenios» en Gala: Conv·AU eran las iniciales de un gestor.
            if (num.isNotBlank()) version.text = (if (Gala.ACCESO) "Convenios" else "Conv\u00b7AU") + " \u00b7 tal\u00f3n $num"
        }
        if (nativo) {
            // Lo mismo que leía de localStorage, del almacén nativo. Al
            // repintar sin gestor (tras «Cambiar de gestor») vuelven los
            // textos del diseño.
            val rotuloDiseno = rotulo.text
            val versionDiseno = version.text
            pintarGestor = {
                val id = PrefsNativas.leer(requireContext(), "gestorActivo") ?: ""
                if (NOMBRE_GESTOR[id].isNullOrBlank()) { rotulo.text = rotuloDiseno; version.text = versionDiseno }
                pintarConGestor(id)
            }
            pintarGestor?.invoke()
        } else {
            leerGestorActivoDeJs { id -> pintarConGestor(id) }
        }

        // CAMBIAR DE GESTOR NO TIENE BOTON EN ESTE DISENO.
        //
        // Va sobre el rotulo, que es justo el renglon que dice de quien
        // es la cartera. No cambia un pixel: solo lo hace tocable. Sin
        // esto, la unica salida es cerrar la hoja y caer al login HTML.
        rotulo.setOnClickListener {
            if (nativo) {
                LoginNativo.alTocarRotulo(requireActivity()) { m -> if (isAdded) mostrarError(m) }
                return@setOnClickListener
            }
            ejecutarEnJs(webView, "window.cambiarDeGestor();", null)
        }

        olvide.setOnClickListener {
            if (nativo) {
                // El texto sale AQUÍ. Con JS se escribía en el #login-error
                // del HTML, que la hoja solo lee mientras entra: el correo se
                // mandaba y el gestor no veía nada.
                LoginNativo.recuperarContrasena(requireContext(), usuario.text?.toString().orEmpty()) { a ->
                    if (isAdded) mostrarError(a.texto, a.ok)
                }
                return@setOnClickListener
            }
            val correoVal = usuario.text?.toString()?.trim().orEmpty()
            // v421: el resultado de JS se lee y se enseña aquí (antes era mudo).
            recuperarPorJs(webView, correoVal) { t, ok -> if (isAdded) mostrarError(t, ok) }
        }

        /** El camino de la v418: JS entra y la hoja lo sondea. */
        fun entrarPorJs(correoVal: String, passVal: String) {
            // Sesion nativa de Firebase en paralelo — puro diagnostico,
            // no decide nada de esta pantalla. Igual que en el boleto.
            try {
                FirebaseNativeBridge.iniciarSesionSilenciosa(
                    requireContext().applicationContext, gestorId, correoVal, passVal
                )
            } catch (err: Throwable) {
                Traza.anota("LoginSheet.cablearNuevo", err)
            }

            val js = """
                (function(){
                    document.getElementById('login-error').textContent = '';
                    document.getElementById('login-email').value = ${JSONObject.quote(correoVal)};
                    document.getElementById('login-pass').value = ${JSONObject.quote(passVal)};
                    window.doLogin();
                })();
            """.trimIndent()
            ejecutarEnJs(webView, js, null)

            iniciarSondeoDeResultado(
                onExito = { idGestor -> revelarYSalir(idGestor) },
                onError = { msg ->
                    enviando = false
                    entrar.isEnabled = true
                    entrarTexto.text = "Entrar"
                    mostrarError(msg)
                },
                onSinConexion = {
                    enviando = false
                    entrar.isEnabled = true
                    entrarTexto.text = "Entrar"
                    sinConexion.visibility = View.VISIBLE
                }
            )
        }

        fun intentarEntrar() {
            if (enviando) return
            val correoVal = usuario.text?.toString()?.trim().orEmpty()
            val passVal = pass.text?.toString().orEmpty()

            if (correoVal.isEmpty() || passVal.isEmpty()) {
                mostrarError("Escribe tu correo y contrase\u00f1a.")
                return
            }

            enviando = true
            mostrarError(null)
            entrar.isEnabled = false
            entrarTexto.text = "Verificando"

            if (nativo) {
                entrarNativo(correoVal, passVal, Salidas(
                    fallar = { msg ->
                        enviando = false
                        entrar.isEnabled = true
                        entrarTexto.text = "Entrar"
                        if (msg != null) mostrarError(msg)
                    },
                    listo = { id -> revelarYSalir(id) },
                    sinConexion = {
                        enviando = false
                        entrar.isEnabled = true
                        entrarTexto.text = "Entrar"
                        sinConexion.visibility = View.VISIBLE
                    },
                    porJs = { entrarPorJs(correoVal, passVal) }
                ))
                return
            }
            entrarPorJs(correoVal, passVal)
        }

        entrar.setOnClickListener { intentarEntrar() }
        pass.setOnEditorActionListener { _, accion, _ ->
            if (accion == android.view.inputmethod.EditorInfo.IME_ACTION_DONE) {
                intentarEntrar(); true
            } else false
        }

        anim.entradaLogin()
    }

    /**
     * v440 · El acceso en Gala: el fondo con su luz y el título con la cola en
     * cursiva («Inicia tu *jornada*»). Lo demás ya viene en lg_login_gala.xml.
     */
    private fun vestirGala(view: View) {
        try {
            view.findViewById<View>(R.id.lgRoot)?.background = GalaFondo(requireContext())
            view.findViewById<TextView>(R.id.lgTitular)?.let { t ->
                val sb = android.text.SpannableStringBuilder("Inicia tu ")
                val desde = sb.length
                sb.append("jornada")
                sb.setSpan(FuenteSpanGala(Gala.serifItalica(requireContext()),
                    androidx.core.content.ContextCompat.getColor(requireContext(), R.color.gala_oro_claro)),
                    desde, sb.length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                t.text = sb
                t.contentDescription = "Inicia tu jornada"
            }
        } catch (err: Throwable) {
            Traza.anota("LoginSheet.vestirGala", err)
        }
    }

    /**
     * El revelado del gestor que entró y el cierre de la hoja. Es el
     * `onExito` de la v418 tal cual: ahora lo usan los dos caminos (JS
     * entra, o entra Kotlin). Lo único nuevo es la rama sin animador.
     */
    private fun revelarYSalir(idGestor: String) {
        val anim = animador ?: run {
            // La vista ya no está: sin revelado, pero la sesión SÍ se entrega.
            Traza.anota("LoginSheet.revelarYSalir", "sin animador: se entra sin revelado")
            enviando = false
            onExito?.invoke()
            try { dismissAllowingStateLoss() } catch (err: Throwable) { Traza.anota("LoginSheet.revelado", err) }
            return
        }
        // El nombre que se revela es el del gestor que ACABA
        // de entrar, leido en el mismo sondeo que confirmo la
        // sesion. Ver la nota larga en iniciarSondeoDeResultado.
        val nombreEntrante = NOMBRE_GESTOR[idGestor] ?: ""
        if (nombreEntrante.isNotBlank()) nombreGestor = nombreEntrante
        if (nombreGestor.isBlank()) nombreGestor = MARCA_APP

        // La hoja NO se cierra aqui: se cierra cuando el
        // revelado termina. Cerrarla antes dejaria la
        // animacion a medias sobre una pantalla que ya no
        // existe, que es como se tira la app.
        anim.revelar(nombreGestor) {
            enviando = false
            onExito?.invoke()
            // ═══ AQUI SE TIRABA LA APP ═══════════════════
            //
            // dismiss() a secas, 4,45 s despues de que
            // empezara la animacion. En ese rato Hoy ya se
            // habia puesto delante, MainActivity habia
            // guardado su estado, y commit() sobre un
            // FragmentManager en ese punto lanza
            // IllegalStateException: "Can not perform this
            // action after onSaveInstanceState".
            //
            // dismissAllowingStateLoss() esta hecha
            // exactamente para esto y es lo que usa el resto
            // del proyecto (ver la nota en ShellNav.kt). Lo
            // que se pierde es el estado de una hoja que se
            // esta cerrando: nada.
            //
            // REGLA. Un dismiss() que sale de una animacion,
            // de un post o de un sondeo NUNCA es dismiss():
            // entre que se programo y que corre, la pantalla
            // de debajo pudo cambiar.
            try { dismissAllowingStateLoss() }
            catch (err: Throwable) { Traza.anota("LoginSheet.revelado", err) }
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // v419 · LOGIN NATIVO PURO — Entrar lo resuelve Kotlin (LoginNativo)
    // ═══════════════════════════════════════════════════════════════

    /** Cómo se ve cada salida de Entrar en la pantalla que lo pidió. */
    private class Salidas(
        /** No se entró; null = sin texto (el gestor cerró la pregunta del empate). */
        val fallar: (String?) -> Unit,
        /** Sesión lista: el revelado y el cierre. */
        val listo: (String) -> Unit,
        /** El sondeo de JS no pudo leer el puente (solo con JS). */
        val sinConexion: () -> Unit,
        /** El login lo hace JS, como en la v418. */
        val porJs: () -> Unit,
    )

    /**
     * Entrar con LoginNativo. Sin JS: la sesión nativa abierta ES la
     * entrada, y se revela. Con JS: se le entrega a JS ('sesionNativa') y
     * se espera a que su SDK Web confirme, igual que en la v418 —JS es
     * quien abre Hoy—; si JS no escucha, entra JS como antes.
     */
    private fun entrarNativo(correo: String, pass: String, salidas: Salidas) {
        val ctx = context?.applicationContext
        if (ctx == null) { salidas.fallar(LoginReglas.NO_SE_PUDO_VERIFICAR); return }
        LoginNativo.entrar(ctx, correo, pass,
            elegir = { opciones, alElegir -> preguntarCartera(opciones, alElegir) },
            alTerminar = { r -> if (isAdded) alTerminarEntrar(r, salidas) }
        )
    }

    private fun alTerminarEntrar(r: LoginNativo.Resultado, salidas: Salidas) {
        when (r) {
            is LoginNativo.Resultado.Falla -> salidas.fallar(r.texto)
            is LoginNativo.Resultado.Cancelado -> salidas.fallar(null)
            is LoginNativo.Resultado.AJs -> {
                Traza.anota("LoginSheet.porJs", r.motivo)
                salidas.porJs()
            }
            is LoginNativo.Resultado.Listo -> {
                if (!LoginNativo.hayJs() || webView == null) {
                    salidas.listo(r.gestorId)
                    return
                }
                val estado = LoginNativo.entregarAJs(r, "login")
                if (estado != Traza.ENVIADO) {
                    // La sesión nativa ya está; JS no se enteró. Entra JS
                    // como en la v418 (vuelve a sondear, pero entra).
                    Traza.anota("LoginSheet.sesionNativa", estado)
                    salidas.porJs()
                    return
                }
                iniciarSondeoDeResultado(
                    onExito = { _ -> salidas.listo(r.gestorId) },
                    onError = { msg -> salidas.fallar(msg) },
                    onSinConexion = { salidas.sinConexion() }
                )
            }
        }
    }

    /**
     * EL DESEMPATE: la cuenta existe en más de una cartera. En JS era el
     * selector del HTML, pintado DEBAJO de la hoja (había que cerrarla
     * antes). Aquí es un diálogo encima de la hoja: misma pregunta, mismas
     * carteras, en el orden de GESTORES. Cerrarlo = null.
     */
    private fun preguntarCartera(opciones: List<LoginReglas.Gestor>, alElegir: (String?) -> Unit) {
        var contestado = false
        fun contestar(id: String?) {
            if (contestado) return
            contestado = true
            alElegir(id)
        }
        val act = activity
        if (act == null || opciones.isEmpty()) {
            Traza.avisa("LoginSheet.preguntarCartera",
                "Esa cuenta existe en varias carteras y no se pudo preguntar cuál (pantalla " +
                (if (act == null) "no" else "sí") + " · " + opciones.size + " opciones). Toca Entrar otra vez.")
            contestar(null)
            return
        }
        try {
            android.app.AlertDialog.Builder(act)
                .setTitle(LoginReglas.EMPATE)
                .setItems(opciones.map { LoginReglas.rotuloEmpate(it) }.toTypedArray()) { _, i ->
                    contestar(opciones.getOrNull(i)?.id)
                }
                .setOnCancelListener { contestar(null) }
                .show()
        } catch (e: Throwable) {
            Traza.avisa("LoginSheet.preguntarCartera",
                "Esa cuenta existe en varias carteras y no se pudo preguntar cuál (" +
                e.javaClass.simpleName + "). Toca Entrar otra vez.")
            contestar(null)
        }
    }

    /**
     * CAMINO ANTERIOR — el boleto nocturno, entero y vivo.
     *
     * No es código muerto: es a donde vuelve usarLoginNuevo = false.
     * Sus ids viven en lg_login_boleto.xml. Nada de aquí se tocó al
     * entrar la pantalla nueva, a propósito: un camino de vuelta que
     * se retoca deja de ser un camino de vuelta.
     */
    private fun cablearBoleto(view: View) {
        // A diferencia del intento anterior, aquí NO se busca el WebView
        // por (activity as? MainActivity)?.getBridge()?.getWebView() —
        // ya llega como propiedad puesta por LoginSheetPlugin, que es
        // quien lo obtuvo dentro del propio ciclo de vida de Plugin
        // (bridge.webView, dentro de un @PluginMethod), el mismo lugar
        // desde donde el resto de plugins de este proyecto ya lo hacen.

        val correoWrap = view.findViewById<TextInputLayout>(R.id.lgCorreoWrap)
        val passWrap = view.findViewById<TextInputLayout>(R.id.lgPassWrap)
        val correo = view.findViewById<TextInputEditText>(R.id.lgCorreo)
        val pass = view.findViewById<TextInputEditText>(R.id.lgPass)
        val btnEntrar = view.findViewById<MaterialButton>(R.id.lgBtnEntrar)
        val progreso = view.findViewById<View>(R.id.lgProgreso)
        val error = view.findViewById<android.widget.TextView>(R.id.lgError)
        val btnRecuperar = view.findViewById<MaterialButton>(R.id.lgBtnRecuperar)
        val btnCambiarGestor = view.findViewById<MaterialButton>(R.id.lgBtnCambiarGestor)
        val talonNum = view.findViewById<android.widget.TextView>(R.id.lgTalonNum)
        val marca = view.findViewById<android.widget.TextView>(R.id.lgMarca)
        val gestorLbl = view.findViewById<android.widget.TextView>(R.id.lgGestor)
        val sinConexion = view.findViewById<View>(R.id.lgSinConexion)
        val perforacion = view.findViewById<android.widget.LinearLayout>(R.id.lgPerforacion)

        // La línea perforada es un LinearLayout con weightSum="20" en el
        // XML (ver lg_login.xml) porque un layout estático no puede
        // repetir un drawable N veces por sí solo.
        //
        // AHORA ES VERTICAL: el talón dejó de ser una banda arriba y pasó
        // a ser la franja del costado, como en un boleto real. Por eso el
        // peso va en el ALTO y el ancho es el del contenedor, al revés de
        // como estaba.
        repeat(20) {
            val punto = View(requireContext()).apply {
                setBackgroundResource(R.drawable.lg_perforacion_punto)
                layoutParams = android.widget.LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f
                )
            }
            perforacion.addView(punto)
        }

        // EL TALÓN LLEVA EL NÚMERO DEL GESTOR, no un número inventado.
        //
        // Antes decía "#" + un aleatorio entre 100 y 999: un adorno con
        // forma de dato. Cambiaba en cada apertura, así que no podía
        // significar nada, y ocupaba justo el lugar donde el boleto
        // promete llevar información — el talón.
        //
        // Ahora lleva el número que ya tenía cada gestor en GESTORES
        // (01 Angel, 02 García, 03 Romero) y que hasta hoy solo se usaba
        // del lado del HTML. Es el mismo número que aparece en el
        // logotipo: la app se llama igual para los tres, y lo que
        // distingue la de cada quien es su talón.
        leerGestorActivoDeJs { id ->
            val num = NUMERO_GESTOR[id] ?: ""
            val nombre = NOMBRE_GESTOR[id] ?: ""
            val apellido = APELLIDO_GESTOR[id] ?: ""
            talonNum.text = if (num.isNotBlank()) num else "—"

            // EL LOGOTIPO DEL LOGIN DICE DE QUIÉN ES LA COBRANZA.
            //
            // Antes decía "Vuelta · 02": el nombre del producto y un
            // número. Pero esta es la única pantalla que se ve ANTES de
            // tener sesión — la única donde todavía cabe la duda de a qué
            // cuenta se está entrando. Con todo el equipo compartiendo un
            // mismo APK, equivocarse de cartera es un error caro, y el
            // número del talón por sí solo no lo evita: hay que leerlo y
            // saber cuál te tocó. Un apellido no hay que traducirlo.
            //
            // Dentro de la app el logotipo sigue siendo el del producto.
            // Aquí manda la persona.
            //
            // El apellido va en color de marca — es el mismo acento que
            // antes llevaba el punto medio, solo que ahora sobre lo que de
            // verdad distingue una pantalla de otra.
            marca.text = if (apellido.isBlank()) MARCA_APP else {
                val completo = "Cobranza $apellido"
                android.text.SpannableString(completo).apply {
                    setSpan(
                        android.text.style.ForegroundColorSpan(
                            androidx.core.content.ContextCompat.getColor(
                                requireContext(), R.color.cau_primary
                            )
                        ),
                        completo.length - apellido.length, completo.length,
                        android.text.Spannable.SPAN_EXCLUSIVE_EXCLUSIVE
                    )
                }
            }
            gestorLbl.text = if (nombre.isNotBlank()) "Cartera de $nombre" else "Acceso privado"
        }

        fun ponerCargando(cargando: Boolean) {
            btnEntrar.isEnabled = !cargando
            btnEntrar.text = if (cargando) "Entrando…" else "Entrar"
            progreso.visibility = if (cargando) View.VISIBLE else View.GONE
        }

        fun mostrarError(msg: String?) {
            if (msg.isNullOrBlank()) {
                error.visibility = View.GONE
            } else {
                error.text = msg
                error.visibility = View.VISIBLE
            }
        }

        btnEntrar.setOnClickListener {
            val emailVal = correo.text?.toString()?.trim().orEmpty()
            val passVal = pass.text?.toString().orEmpty()

            if (emailVal.isEmpty() || passVal.isEmpty()) {
                mostrarError("Completa correo y contraseña.")
                return@setOnClickListener
            }

            mostrarError(null)
            ponerCargando(true)

            // Sesión nativa de Firebase, EN PARALELO — primer tramo de la
            // migración al SDK nativo (ver FirebaseNativeBridge.kt). Con
            // las MISMAS credenciales que se están por mandar a JS, pero
            // sin tocar ni un control de esta pantalla: ni ponerCargando,
            // ni mostrarError, ni el sondeo de abajo dependen de esto.
            // Se llama al objeto Kotlin directo, no al plugin — el plugin
            // (FirebaseNativePlugin) es solo la cara hacia JS; entre dos
            // piezas nativas no hace falta pasar por Capacitor.
            try {
                FirebaseNativeBridge.iniciarSesionSilenciosa(
                    requireContext().applicationContext, gestorId, emailVal, passVal
                )
            } catch (err: Throwable) {
                Traza.anota("LoginSheet.mostrarError", err)
            }

            // No se reimplementa Firebase Auth aquí. Se escribe en los
            // campos de siempre y se llama a la función que ya existe.
            // Se limpia #login-error ANTES de llamar a doLogin(): sin
            // esto, un error de un intento previo se leería como si
            // fuera de este intento, porque doLogin() solo escribe en
            // login-error cuando falla, nunca lo vacía en éxito.
            val js = """
                (function(){
                    document.getElementById('login-error').textContent = '';
                    document.getElementById('login-email').value = ${JSONObject.quote(emailVal)};
                    document.getElementById('login-pass').value = ${JSONObject.quote(passVal)};
                    window.doLogin();
                })();
            """.trimIndent()
            ejecutarEnJs(webView, js, null)

            iniciarSondeoDeResultado(
                // El boleto no revela nombre, así que ignora el gestor
                // que ahora trae el sondeo. Explícito y no `it` a secas:
                // un parámetro invisible en un camino de reversión es
                // justo lo que se lee mal cuando hay que volver a él.
                onExito = { _ ->
                    ponerCargando(false)
                    onExito?.invoke()
                    // Mismo motivo que en cablearNuevo(): esto sale de un
                    // sondeo diferido, no de un toque. Ver la nota larga
                    // de alla.
                    try { dismissAllowingStateLoss() }
                    catch (err: Throwable) { Traza.anota("LoginSheet.boleto", err) }
                },
                onError = { msg ->
                    ponerCargando(false)
                    mostrarError(msg)
                },
                onSinConexion = {
                    sinConexion.visibility = View.VISIBLE
                }
            )
        }

        btnRecuperar.setOnClickListener {
            val emailVal = correo.text?.toString()?.trim().orEmpty()
            // v421: el resultado de JS se lee y se enseña aquí (antes era mudo).
            recuperarPorJs(webView, emailVal) { t, _ -> if (isAdded) mostrarError(t) }
        }

        btnCambiarGestor.setOnClickListener {
            ejecutarEnJs(webView, "window.cambiarDeGestor();", null)
        }

        correoWrap.setOnClickListener { }
        passWrap.setOnClickListener { }
    }

    private fun iniciarSondeoDeResultado(
        onExito: (String) -> Unit,
        onError: (String) -> Unit,
        onSinConexion: () -> Unit
    ) {
        sondeoActivo = true
        var intentos = 0
        val runnable = object : Runnable {
            override fun run() {
                if (!sondeoActivo || !isAdded) return
                intentos++
                // FALSO POSITIVO CORREGIDO — bug real: antes esto
                // preguntaba si #login-screen tenía la clase 'hidden'
                // para dar por buena la sesión. Ese criterio era válido
                // cuando el HTML de login se mostraba mientras la hoja
                // nativa estaba encima, pero dejó de serlo en cuanto el
                // HTML pasó a estar SIEMPRE oculto con el login nativo
                // activo: el primer sondeo, 400 ms después de tocar
                // Entrar, leía 'hidden' y cerraba la hoja al instante —
                // antes de que Firebase respondiera, y también cuando
                // respondía con credenciales incorrectas (dejando la
                // app en negro, sin hoja y sin login HTML).
                //
                // Ahora la señal es window.__convauSesion, que solo
                // escribe el propio onAuthStateChanged de Firebase (ver
                // index.html): true = sesión confirmada de verdad.
                val js = """
                    (function(){
                        var err = document.getElementById('login-error');
                        var g = ''; try { g = localStorage.getItem('gestorActivo')||''; } catch(e){ g = ''; }
                        return JSON.stringify({oculto: window.__convauSesion === true, error: err ? err.textContent : '', gestor: g});
                    })();
                """.trimIndent()
                ejecutarEnJs(webView, js, ValueCallback { resultado ->
                    if (!isAdded) return@ValueCallback
                    try {
                        val limpio = resultado?.trim('"')?.replace("\\\"", "\"") ?: "{}"
                        val json = JSONObject(limpio)
                        val oculto = json.optBoolean("oculto", false)
                        val err = json.optString("error", "")
                        // QUIEN ENTRO SE SABE AQUI, NO ANTES.
                        //
                        // El nombre del revelado se leia al CREAR la hoja,
                        // o sea antes de teclear una sola letra: en una
                        // instalacion nueva 'gestorActivo' todavia esta
                        // vacio y la animacion revelaba la marca en vez del
                        // gestor. Y si en el mismo telefono entra otro, el
                        // nombre revelado era el del anterior.
                        //
                        // Viaja en ESTE json y no en una lectura aparte a
                        // proposito: el sondeo ya cruza el puente cada 400
                        // ms, asi que el dato llega sin una sola llamada
                        // nueva y sin una forma nueva de fallar. El diseno
                        // pide justo esto — "el gestor se identifica con
                        // sus credenciales y su nombre aparece en la
                        // animacion posterior".
                        val gestor = json.optString("gestor", "")
                        when {
                            oculto -> { sondeoActivo = false; onExito(gestor) }
                            err.isNotBlank() -> { sondeoActivo = false; onError(err) }
                            intentos >= 37 -> { sondeoActivo = false; onError("Tardó demasiado. Intenta de nuevo.") }
                            else -> manejador.postDelayed(this, 400)
                        }
                    } catch (e: Exception) {
                        // ═══ ESTE CATCH SE TRAGO EL REVELADO ═══════════
                        //
                        // Esta puesto para los JSON malformados que a
                        // veces vuelven del puente, y para eso reintentar
                        // es correcto. Pero onExito() se llama DENTRO, asi
                        // que durante meses tambien se comio el
                        // NullPointerException de revelar() —la raiz
                        // renombrada por el <include>— sin dejar rastro:
                        // ni animacion, ni error, ni cierre de la hoja.
                        //
                        // Sigue reintentando igual, pero ahora deja el
                        // motivo escrito. Es la regla del proyecto: un
                        // silencio cuesta la tarde.
                        Traza.anota("LoginSheet.sondeo", e)
                        if (intentos >= 37) { sondeoActivo = false; onSinConexion() }
                        else manejador.postDelayed(this, 400)
                    }
                })
            }
        }
        manejador.postDelayed(runnable, 400)
    }

    /**
     * v421 · «¿Olvidaste tu contraseña?» por el camino de JS (LoginNativo.PURO
     * apagado). recuperarContrasena() escribe su resultado en el #login-error
     * del HTML, que la hoja solo leía mientras entraba: el correo se mandaba
     * y el gestor no veía nada. Ahora se limpia, se llama y se lee
     * #login-error cada 300 ms hasta que diga algo (verde = salió el correo).
     */
    private fun recuperarPorJs(wv: android.webkit.WebView?, correo: String, mostrar: (String, Boolean) -> Unit) {
        if (wv == null) {
            mostrar(RECUPERAR_SIN_PAGINA, false)
            return
        }
        val js = """
            (function(){
                var e = document.getElementById('login-error');
                if (e) { e.textContent = ''; e.style.color = ''; }
                document.getElementById('login-email').value = ${JSONObject.quote(correo)};
                window.recuperarContrasena();
            })();
        """.trimIndent()
        ejecutarEnJs(wv, js, null)
        leerRecuperacion(wv, 0, mostrar)
    }

    private fun leerRecuperacion(wv: android.webkit.WebView, intentos: Int, mostrar: (String, Boolean) -> Unit) {
        if (!isAdded) return
        val js = "(function(){ var e = document.getElementById('login-error'); " +
            "return JSON.stringify({t: e ? e.textContent : '', v: e ? String(e.style.color) : ''}); })();"
        ejecutarEnJs(wv, js, ValueCallback { crudo ->
            if (!isAdded) return@ValueCallback
            var texto = ""
            var verde = false
            try {
                val o = JSONObject(org.json.JSONTokener(crudo ?: "\"{}\"").nextValue() as? String ?: "{}")
                texto = o.optString("t", "")
                verde = o.optString("v", "").contains("green")
            } catch (e: Exception) {
                Traza.anota("LoginSheet.recuperar", e)
            }
            when {
                texto.isNotBlank() -> mostrar(texto, verde)
                intentos >= RECUPERAR_VUELTAS -> mostrar(RECUPERAR_SIN_RESPUESTA, false)
                else -> manejador.postDelayed({ leerRecuperacion(wv, intentos + 1, mostrar) }, 300)
            }
        })
    }

    private fun leerGestorActivoDeJs(cb: (String) -> Unit) {
        ejecutarEnJs(webView, 
            "(function(){ try { return localStorage.getItem('gestorActivo')||''; } catch(e){ return ''; } })();"
        ) { r -> cb(r?.trim('"').orEmpty()) }
    }

    override fun onCancel(dialog: android.content.DialogInterface) {
        super.onCancel(dialog)
        onCancelar?.invoke()
    }

    override fun onDestroyView() {
        sondeoActivo = false
        // Un AnimatorSet vivo sobre vistas que ya no existen es la forma
        // barata de tirar la app al girar el telefono a media intro.
        animador?.cancelar()
        animador = null
        super.onDestroyView()
    }

    /**
     * Despierta el WebView antes de ejecutar JS.
     *
     * Con una Activity nativa encima —Cartera, Hoy, o esta misma
     * pantalla—, Capacitor llama a webView.onPause() y eso SUSPENDE la
     * ejecución de JavaScript. evaluateJavascript no falla: se encola y
     * no corre nunca. Silencio total, que es lo peor que puede pasar.
     *
     * Llamar de más a onResume/resumeTimers no cuesta: si ya estaba
     * despierto, no hacen nada.
     */
    private fun ejecutarEnJs(wv: android.webkit.WebView?, js: String,
                             alVolver: android.webkit.ValueCallback<String>? = null) {
        if (wv == null) return
        try { wv.onResume(); wv.resumeTimers() } catch (e: Throwable) { Traza.anota("ejecutarEnJs.despertar", e) }
        try { wv.evaluateJavascript(js, alVolver) } catch (e: Throwable) { Traza.anota("ejecutarEnJs", e) }
    }

}
