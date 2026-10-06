package mx.controla.convau

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.view.View
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.widget.NestedScrollView
import androidx.core.widget.TextViewCompat
import androidx.exifinterface.media.ExifInterface
import com.getcapacitor.JSObject
import com.google.android.material.appbar.MaterialToolbar
import com.google.android.material.snackbar.Snackbar
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.max

/**
 * MENSAJE — pantalla #5 de la migración nativa, y la fusión más grande
 * del rediseño.
 *
 * QUÉ REEMPLAZA: los cuatro lugares donde hoy se redacta un mensaje —
 * el modal de WhatsApp (que solo, adentro, tiene 8 caminos), el Centro
 * de envío, Mensajes Directos y el Asistente de respuesta. Los cuatro
 * hacen lo mismo (producir un texto para mandar por WhatsApp) y cada
 * uno reimplementó los mismos controles: 6 versiones del selector de
 * extensión y 4 del de tono, repartidas en 18 funciones de chips.
 *
 * CÓMO QUEDA: dos selectores arriba —¿A quién? y ¿Para qué?— y un solo
 * generador abajo. Las combinaciones cubren los caminos actuales.
 *
 * ══ EL REDISEÑO: UNA SOLA VISTA ════════════════════════════════════
 *
 * SE FUE LA HOJA DE OPCIONES. En cliente:cobrar, de once controles solo
 * uno venía con principal:true, así que la pantalla mostraba UN control
 * —"Qué mandar"— y los otros diez vivían detrás del botón "Opciones de
 * generación". Consecuencias que se veían en la calle:
 *
 *   · había que abrir la hoja para todo, incluso para lo de siempre;
 *   · al cerrarla no quedaba ninguna señal de qué se dejó puesto;
 *   · "Aplicar" escribía en la copia local del esquema y JS no se
 *     enteraba, así que los chips volvían solos a lo de antes en el
 *     siguiente repintado. Eso ya se había parcheado dos veces.
 *
 * Ahora todos los campos viven en esta pantalla, repartidos en
 * secciones plegables que arma MensajeCampos.kt desde el mismo esquema.
 * Al desaparecer la hoja desaparece la clase entera de fallos de
 * sincronización: hay un solo sitio donde se leen los valores
 * —MensajeCampos.valores(vivos)— y se manda completo en cada evento.
 *
 * MensajeOpcionesSheet.kt y ms_opciones.xml se borran del repo.
 *
 * EL MENSAJE LARGO YA SE PUEDE LEER. Ver la cabecera de ms_mensaje.xml:
 * msPreview perdió maxLines, e isScrollContainer=false le devuelve el
 * gesto del dedo a la pantalla. Y no nace editable — el lápiz lo
 * habilita — porque un EditText enfocable se traga el desliz.
 *
 * LO QUE NO CAMBIA, Y ES DELIBERADO: los motores de prompt siguen
 * siendo motores separados por debajo, con sus pools, sus few-shots,
 * sus ramas y su ia-guardrail.js. Cada uno de esos prompts carga
 * riesgo legal real porque el texto sale a un deudor real a nombre de
 * Banco Azteca. Se unifica la interfaz, NO los prompts. Kotlin ni
 * siquiera sabe qué motores existen: manda la combinación elegida y
 * los valores, y JS decide qué motor corre.
 *
 * VALIDACIÓN, Y POR QUÉ VIVE DE ESTE LADO: los generadores avisan de
 * un dato faltante con alert() del navegador. Con una Activity nativa
 * encima, ese alert nace en el WebView que quedó debajo y el gestor no
 * lo ve nunca — se quedaría mirando una pantalla que no responde. Por
 * eso el adaptador de JS revisa las precondiciones ANTES de llamar al
 * motor y devuelve el aviso como estado, que sí se pinta aquí. Y ahora
 * se pinta JUNTO AL CAMPO que falta, no al final de la pantalla.
 *
 * SIN MENÚ INFERIOR, a propósito: es una pantalla de tarea. Estás
 * redactando algo concreto y salir de ahí a media captura sería un
 * error, no una comodidad. Mismo criterio que Ruta y Nuevo cliente.
 *
 * v419 · LA HOJA DE KOTLIN: con MensajeNativo.DESDE_KOTLIN la abre y la
 * lleva MensajeNativo (esquema, validación, petición al servidor, envío)
 * y marca cada repintado con EXTRA_DE_KOTLIN. Con esa marca los toques
 * van a MensajeNativo y no a JS; sin ella (interruptor apagado, o una hoja
 * que abrió JS) todo sigue como en la v418. Lo que se pinta no cambia.
 */
class MensajeSheet : AppCompatActivity() {

    companion object {
        const val EXTRA_DESTINOS = "destinosJson"
        const val EXTRA_PROPOSITOS = "propositosJson"
        const val EXTRA_SELECCION = "seleccionJson"
        const val EXTRA_CONTEXTO = "contextoJson"
        const val EXTRA_CAMPOS = "camposJson"
        const val EXTRA_TEXTO = "texto"
        const val EXTRA_ACCIONES = "accionesJson"
        const val EXTRA_ESTADO = "estadoJson"
        /**
         * v419: la hoja la lleva Kotlin (MensajeNativo). Cada toque va a
         * MensajeNativo y no a JS. Viaja en cada repintado: una hoja que
         * abrió JS (DESDE_KOTLIN en false, o un cliente que no está en la
         * cartera nativa) sigue hablando con JS como en la v418.
         */
        const val EXTRA_DE_KOTLIN = "deKotlin"

        /** v450: la clave del cliente (vacía con un número libre), para su oferta recordada. */
        const val EXTRA_CLIENTE = "clienteClave"

        /**
         * Valores de "Qué mandar" que NO son una plantilla, sino
         * "escríbelo con la IA". Con cualquier otro, los controles del
         * modelo no se usan y las secciones se atenúan.
         *
         * Si JS llegara a nombrar la opción de otra forma, lo único que
         * pasa es que las secciones no se atenúan: siguen abiertas y
         * tocables. Suposición barata de equivocarse.
         */
        /**
         * EL VALOR REAL ES "__ia__". Sale de MSG_PLANTILLA_IA en
         * index.html y es el que trae el chip por omisión, así que sin
         * él en esta lista hayPlantilla() daba true SIEMPRE: los
         * controles de la IA nacían plegados y al 55 % en cada apertura,
         * exactamente al revés de lo que se quería.
         *
         * Los demás se quedan de respaldo por si el valor cambia de
         * nombre: cuestan una comparación de cadena.
         */
        private val PLANTILLA_ES_IA =
            setOf("", "__ia__", "ia", "auto", "libre", "ninguna", "escribir")

        @Volatile
        private var instanciaAbierta: MensajeSheet? = null

        /** @return si de verdad había una pantalla que repintar. JS usa
         *  esta respuesta para corregir su propia bandera. */
        fun actualizarSiEstaAbierta(datos: Bundle): Boolean {
            val inst = instanciaAbierta ?: return false
            inst.runOnUiThread {
                try {
                    inst.pintar(datos)
                } catch (e: Throwable) {
                    // Un JSON mal formado nunca debe tumbar la pantalla
                    // con el mensaje a medio redactar. Pero tampoco puede
                    // quedarse callado: antes, un fallo aquí dejaba todo
                    // igual que estaba y el gestor veía "no pasa nada",
                    // sin una sola pista. Misma corrección que ya llevaba
                    // AjustesPanelSheet.
                    inst.avisoLocal(
                        "No se pudo actualizar la pantalla: " +
                            (e.message ?: e.javaClass.simpleName)
                    )
                }
            }
            return true
        }

        fun yaEstaAbierta(): Boolean = instanciaAbierta?.estaViva() == true

        /** v419: ¿la hoja abierta es la de Kotlin? (MensajeSheetPlugin no la repinta con lo de JS) */
        fun esDeKotlin(): Boolean = instanciaAbierta?.let { it.estaViva() && it.deKotlin } == true

        fun cerrarSiEstaAbierta() {
            instanciaAbierta?.runOnUiThread { instanciaAbierta?.finish() }
        }
    }

    /** La barra de título de la v432. null con Gala.MENSAJE (ahí van msAtras, msHorario, msRotulo y msTitulo). */
    private var toolbar: MaterialToolbar? = null
    private lateinit var scroll: NestedScrollView
    private lateinit var filaDestinos: LinearLayout
    private lateinit var filaPropositos: LinearLayout
    private lateinit var contextoTitulo: TextView
    private lateinit var contextoDetalle: TextView
    private lateinit var contenedorSecciones: LinearLayout
    // v438: TextView y no MaterialButton (en Gala son TextView; un MaterialButton también lo es).
    private lateinit var btnGenerar: TextView
    private lateinit var progreso: ProgressBar
    private lateinit var estado: TextView
    private lateinit var tarjetaResultado: View
    private lateinit var preview: EditText
    private lateinit var previewAyuda: TextView
    private lateinit var btnLapiz: ImageButton
    private lateinit var btnEnviar: TextView
    private lateinit var btnGuardar: TextView
    private lateinit var btnCopiar: TextView
    private lateinit var debug: TextView

    // ── v446 · LA HOJA CORTA (Gala.MENSAJE_CORTO) ─────────────────────
    /** Lo de chips e interruptores abierto con «Cambiar» (estado de presentación). */
    private var opcionesAbiertas = false
    /** JS dice que el mensaje se puede enviar (EXTRA_ACCIONES.enviar). */
    private var enviarPermitido = false
    /** El teclado está arriba para un campo de captura: lo fijo de abajo se esconde. */
    private var tecladoArriba = false

    private fun corto(): Boolean = Gala.MENSAJE && Gala.MENSAJE_CORTO

    // ── v450 · LA HOJA RÁPIDA (Gala.MENSAJE_RAPIDO) ───────────────────
    /** El cliente de esta hoja (EXTRA_CLIENTE; vacío con un número libre). */
    private var clienteActual = ""
    /** De quién es el monto que está en la caja (al cambiar de cliente se vuelve a llenar). */
    private var ofertaDe: String? = null
    private var escribiendoOferta = false

    // ── v453 · EL PASO A PASO (Gala.MENSAJE_PASOS) ───────────────────
    /** 1 Para qué · 2 Cómo va · 3 La oferta y los detalles · 4 Listo. */
    private var paso = 1

    private fun pasos(): Boolean = corto() && Gala.MENSAJE_PASOS

    /** Cobrar a un cliente con la hoja corta: una pantalla, la oferta y «Escribir mensaje». */
    private fun rapido(): Boolean = corto() && Gala.MENSAJE_RAPIDO && destinoSel == "cliente" &&
        propositoSel == "cobrar" && vivos.any { it.clave == "oferta" }

    private var destinos = JSONArray()
    private var propositos = JSONArray()
    private var destinoSel = ""
    private var propositoSel = ""
    private var campos = JSONArray()

    private var secciones: List<MensajeCampos.SeccionViva> = emptyList()
    private var vivos: List<MensajeCampos.CampoVivo> = emptyList()

    /**
     * Qué secciones están abiertas, por título.
     *
     * JS repinta la pantalla ENTERA cada vez que cambia la situación, y
     * pintar() reconstruye las secciones desde cero. Sin esto, todo se
     * volvería a plegar a media captura y el gestor perdería de vista lo
     * que estaba tocando.
     */
    private val abiertoPorSeccion = HashMap<String, Boolean>()

    /** El aviso de validación colgado junto a un campo, si lo hay. */
    private var avisoEnCampo: TextView? = null

    /** Para no volver a plegar los ajustes con cada repintado: solo
     *  cuando el texto que llega es de verdad uno nuevo. */
    private var ultimoTexto = ""

    /** true mientras JS está hablando con el modelo. */
    private var generando = false

    /** v419: la hoja la lleva Kotlin (EXTRA_DE_KOTLIN): los toques van a MensajeNativo. */
    private var deKotlin = false

    /** El guardián que suelta el botón si JS no contesta. Se cancela al
     *  llegar la respuesta y al morir la pantalla. */
    private var guardianGenerar: Runnable? = null

    // ── CÁMARA PROPIA PARA EL CAMPO CON conFoto (v391) ────────────────
    // Mismo criterio que NuevoClienteSheet: CameraX dentro de la app,
    // sin intent ni resultCode ajeno del que fiarse. El lanzador se
    // registra en onCreate y nunca después — registrarlo más tarde
    // lanza IllegalStateException.
    private lateinit var lanzadorPermisoCamara: ActivityResultLauncher<String>

    /** Qué campo pidió la foto, mientras se espera la respuesta del
     *  diálogo de permiso del sistema. Null = nadie está esperando. */
    private var claveFotoPendiente: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        // Esta pantalla no pasa por ShellNav.instalar(), así que
        // engancha aquí el seguimiento de actividades. Sin saber qué
        // pantalla está encima, las hojas se muestran detrás de ella.
        ShellNav.seguirActividades(this)

        // setTheme() ANTES de super.onCreate() — mismo orden ya
        // verificado en las cinco pantallas anteriores.
        // v438 · La hoja Mensaje en Gala (Gala.MENSAJE): su tema y su layout.
        setTheme(if (Gala.MENSAJE) R.style.Theme_ConvAU_Gala else R.style.Theme_ConvAU)
        super.onCreate(savedInstanceState)
        // v419: restaurada por Android sin la app detrás → se relanza la app (ArranqueNativo).
        if (ArranqueNativo.relanzarSiRestauradaSinApp(this, savedInstanceState)) return
        setContentView(if (Gala.MENSAJE) R.layout.ms_mensaje_gala else R.layout.ms_mensaje)
        instanciaAbierta = this
        Traza.anota("mensaje.onCreate", "act=${System.identityHashCode(this)}")

        lanzadorPermisoCamara = registerForActivityResult(
            ActivityResultContracts.RequestPermission()
        ) { concedido ->
            val clave = claveFotoPendiente
            claveFotoPendiente = null
            if (clave == null) return@registerForActivityResult
            if (concedido) abrirCamaraPara(clave)
            else avisoLocal("Sin permiso de cámara no se puede escanear.")
        }

        if (!Gala.MENSAJE) toolbar = findViewById(R.id.msToolbar)
        scroll = findViewById(R.id.msScroll)
        filaDestinos = findViewById(R.id.msDestinos)
        filaPropositos = findViewById(R.id.msPropositos)
        contextoTitulo = findViewById(R.id.msContextoTitulo)
        contextoDetalle = findViewById(R.id.msContextoDetalle)
        contenedorSecciones = findViewById(R.id.msSecciones)
        btnGenerar = findViewById(R.id.msBtnGenerar)
        progreso = findViewById(R.id.msProgreso)
        estado = findViewById(R.id.msEstado)
        tarjetaResultado = findViewById(R.id.msResultadoCard)
        preview = findViewById(R.id.msPreview)
        previewAyuda = findViewById(R.id.msPreviewAyuda)
        btnLapiz = findViewById(R.id.msBtnLapiz)
        btnEnviar = findViewById(R.id.msBtnEnviar)
        btnGuardar = findViewById(R.id.msBtnGuardar)
        btnCopiar = findViewById(R.id.msBtnCopiar)
        debug = findViewById(R.id.msDebug)

        toolbar?.setNavigationOnClickListener { finish() }
        if (Gala.MENSAJE) montarGala()
        if (corto()) montarCorto()
        if (corto() && Gala.MENSAJE_RAPIDO) montarRapido()

        // v453 · En el paso a paso, antes del paso 3 el botón de abajo es «Siguiente».
        btnGenerar.setOnClickListener { if (pasos() && paso < 3) irAPaso(paso + 1) else generar() }
        btnLapiz.setOnClickListener { activarEdicion() }
        btnEnviar.setOnClickListener { emitirTexto("msgEnviar") }
        btnGuardar.setOnClickListener { emitirTexto("msgGuardar") }
        btnCopiar.setOnClickListener { copiar() }

        pintar(intent.extras ?: Bundle())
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
        // v451 · Abrir otra vez (la misma pantalla, reusada) es empezar de nuevo:
        // «Cambiar» cerrado, la oferta se vuelve a llenar y la hoja arriba. Antes
        // se quedaba abierto lo de la vez anterior y la hoja rápida no se veía.
        val nueva = abiertaDeNuevo()
        try {
            pintar(intent.extras ?: Bundle())
            if (nueva) scroll.post { if (estaViva()) scroll.scrollTo(0, 0) }
        } catch (err: Throwable) {
            Traza.anota("MensajeSheet.onNewIntent", err)
        }
    }

    /** v453 · Atrás del sistema en el paso a paso: un paso atrás (del 1, cierra). */
    @Deprecated("onBackPressedDispatcher en otra versión; aquí basta y es lo que usa la app")
    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        if (pasos() && paso > 1) {
            irAPaso(paso - 1)
            return
        }
        super.onBackPressed()
    }

    /** v451 · Lo de presentación que no debe pasar de una apertura a la siguiente. true si había algo. */
    private fun abiertaDeNuevo(): Boolean {
        val habia = opcionesAbiertas || ofertaDe != null || paso != 1
        opcionesAbiertas = false
        ofertaDe = null
        paso = 1
        return habia || corto()
    }

    private fun pintar(datos: Bundle) {
        deKotlin = datos.getBoolean(EXTRA_DE_KOTLIN, false)
        clienteActual = datos.getString(EXTRA_CLIENTE) ?: ""
        destinos = leerArray(datos.getString(EXTRA_DESTINOS))
        propositos = leerArray(datos.getString(EXTRA_PROPOSITOS))
        campos = leerArray(datos.getString(EXTRA_CAMPOS))

        val sel = leerObjeto(datos.getString(EXTRA_SELECCION))
        destinoSel = sel.optString("destino", "")
        propositoSel = sel.optString("proposito", "")

        // Se guarda el desliz: repintar reconstruye las secciones y sin
        // esto la pantalla saltaría al principio cada vez que JS
        // contesta a un cambio de situación.
        val deslizPrevio = scroll.scrollY

        if (Gala.MENSAJE) {
            MensajeCamposGala.pintarSegmentos(this, filaDestinos, destinos, destinoSel, dorado = false) { v ->
                emitirCombo(v, propositoSel)
            }
            MensajeCamposGala.pintarSegmentos(this, filaPropositos, propositos, propositoSel, dorado = true) { v ->
                // v453 · Elegir para qué ya avanza al paso 2.
                if (pasos() && paso == 1) paso = 2
                emitirCombo(destinoSel, v)
            }
        } else {
            MensajeCampos.pintarSelector(this, filaDestinos, destinos, destinoSel) { v ->
                emitirCombo(v, propositoSel)
            }
            MensajeCampos.pintarSelector(this, filaPropositos, propositos, propositoSel) { v ->
                emitirCombo(destinoSel, v)
            }
        }

        val ctx = leerObjeto(datos.getString(EXTRA_CONTEXTO))
        val titulo = ctx.optString("titulo", "—")
        contextoTitulo.text = titulo
        val detalle = ctx.optString("detalle", "")
        contextoDetalle.visibility = if (detalle.isBlank()) View.GONE else View.VISIBLE
        contextoDetalle.text = detalle
        // El cliente, de subtítulo: la ficha se va de la vista al bajar y
        // sin esto se pierde de quién se habla justo al tocar Enviar.
        toolbar?.subtitle = if (titulo == "—") "" else titulo
        if (Gala.MENSAJE) pintarCabeceraGala(titulo)

        secciones = if (Gala.MENSAJE) {
            MensajeCamposGala.pintarSecciones(
                this, contenedorSecciones, campos, abiertoPorSeccion, plantillaFija(), ::alCambiarChip, ::alPedirFoto
            )
        } else {
            MensajeCampos.pintarSecciones(
                this,
                contenedorSecciones,
                campos,
                abiertoPorSeccion,
                plantillaFija(),
                ::alCambiarChip,
                ::alPedirFoto
            )
        }
        vivos = secciones.flatMap { it.vivos }
        for (s in secciones) {
            abiertoPorSeccion[s.titulo] = s.abierta()
            s.cabecera.setOnClickListener { alternar(s) }
        }
        if (corto()) aplicarCorto()

        val est = leerObjeto(datos.getString(EXTRA_ESTADO))
        generando = est.optBoolean("generando", false)
        // JS contestó: el guardián ya no hace falta y se retira.
        if (!generando) guardianGenerar?.let { btnGenerar.removeCallbacks(it) }
        pintarGenerando()
        mostrarAviso(est)

        val linea = est.optString("debug", "")
        debug.visibility = if (linea.isBlank()) View.GONE else View.VISIBLE
        debug.text = linea

        val texto = datos.getString(EXTRA_TEXTO) ?: ""
        // No se pisa lo que el gestor está escribiendo: solo se
        // sobrescribe cuando el texto que llega es realmente otro.
        if (texto.isNotBlank() && texto != preview.text?.toString()) preview.setText(texto)
        tarjetaResultado.visibility = if (texto.isBlank()) View.GONE else View.VISIBLE
        if (texto.isBlank()) ultimoTexto = ""

        val acc = leerObjeto(datos.getString(EXTRA_ACCIONES))
        enviarPermitido = acc.optBoolean("enviar", false)
        btnEnviar.visibility = if (enviarPermitido) View.VISIBLE else View.GONE
        btnGuardar.visibility = if (acc.optBoolean("guardar", false)) View.VISIBLE else View.GONE
        // Copiar siempre está: aunque el envío no aplique, el texto
        // tiene que poder salir de aquí.
        btnCopiar.visibility = View.VISIBLE

        if (texto.isNotBlank() && texto != ultimoTexto) {
            ultimoTexto = texto
            llegoElMensaje()
        } else {
            scroll.post { scroll.scrollTo(0, deslizPrevio) }
        }
        if (pasos()) aplicarPasos()
        pintarBarra()
    }

    // ══ SECCIONES ══════════════════════════════════════════════════

    /**
     * ¿Hay una plantilla elegida en "Qué mandar"?
     *
     * Con plantilla, "Generar" solo sustituye los datos del cliente: la
     * situación, la presión, la extensión y el resto de controles del
     * modelo no se usan. Se pliegan y se atenúan en lugar de fingir que
     * hacen algo. Siguen tocables, por si la suposición falla.
     */
    private fun plantillaFija(): Boolean {
        val v = valorEnEsquema(campos, "plantilla") ?: return false
        val s = v.toString().trim().lowercase()
        return s.isNotEmpty() && s !in PLANTILLA_ES_IA
    }

    private fun valorEnEsquema(lista: JSONArray, clave: String): Any? {
        for (i in 0 until lista.length()) {
            val campo = lista.optJSONObject(i) ?: continue
            if (campo.optString("tipo", "") == "grupo") {
                val hijos = campo.optJSONArray("campos")
                if (hijos != null) {
                    val v = valorEnEsquema(hijos, clave)
                    if (v != null) return v
                }
                continue
            }
            if (campo.optString("clave", "") == clave) return campo.opt("valor")
        }
        return null
    }

    /**
     * UN CHIP CAMBIÓ.
     *
     * SOLO LA SITUACIÓN AVISA A JS AL INSTANTE, y es por una razón
     * concreta: es la única que VETA opciones de otro campo. Con "No sé
     * si ya pagó", el objetivo "Que pague hoy" no aplica —JS lo filtra
     * con objetivosOff— y antes ese filtrado ocurría al tocar "Aplicar"
     * en la hoja. Sin hoja no hay Aplicar, así que si nadie avisa, la
     * pantalla se queda ofreciendo un objetivo imposible hasta que el
     * gestor toca Generar y recibe un aviso que no entiende.
     *
     * Los demás chips NO avisan: sus valores se leen enteros al generar.
     * Avisar por cada toque sería un repintado completo de la pantalla
     * por cada chip, con su parpadeo y su viaje al WebView, para nada.
     *
     * LA CLAVE ES "etapa", NO "situacion". La etiqueta que ve el gestor
     * dice Situación, pero _msgCampos() la manda con clave 'etapa' —y
     * también en la rama libre:cobrar, que lleva su propia etapa. Con
     * "situacion" escrito aquí esto no se disparaba nunca: el veto de
     * objetivo no llegaba a ocurrir en ningún caso y la pantalla se
     * quedaba ofreciendo "Que pague hoy" con "No sé si ya pagó" puesto,
     * que es justo el fallo que este método existe para evitar.
     *
     * JS ya marca 'etapa' con repinta:true, así que el respaldo de abajo
     * sobra mientras los dos lados viajen juntos. Se deja porque cuestan
     * lo mismo y el APK y el servidor no siempre van a la par.
     */
    private fun alCambiarChip(clave: String) {
        if (clave != "etapa" && !marcadoParaRepintar(clave)) return
        if (deKotlin) {
            MensajeNativo.alOpciones(mapaDe(MensajeCampos.valores(vivos)))
            return
        }
        val datos = JSObject()
        datos.put("valoresJson", MensajeCampos.valores(vivos).toString())
        val envio = MensajeSheetPlugin.emitirEvento("msgOpciones", datos)
        if (envio != MensajeSheetPlugin.ENVIADO) {
            avisoLocal("La app no recibió el cambio ($envio). Toca Generar para reintentar.")
        }
    }

    private fun marcadoParaRepintar(clave: String): Boolean {
        for (i in 0 until campos.length()) {
            val campo = campos.optJSONObject(i) ?: continue
            if (campo.optString("clave", "") == clave) return campo.optBoolean("repinta", false)
        }
        return false
    }

    // ══ FOTO DE UN CAMPO (v391) ═══════════════════════════════════════
    //
    // Se tocó el renglón de cámara de un campo con `conFoto`. Kotlin no
    // sabe qué es una oferta ni qué hacer con la foto —eso lo decide
    // JS, que es quien la manda a leer con Gemini—; aquí solo se
    // consigue el permiso, se toma la foto con la cámara propia y se
    // entrega como data URL por el mismo evento que ya usa el resto de
    // la pantalla.

    private fun alPedirFoto(clave: String) {
        val permiso = ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
        if (permiso != PackageManager.PERMISSION_GRANTED) {
            claveFotoPendiente = clave
            lanzadorPermisoCamara.launch(Manifest.permission.CAMERA)
            return
        }
        abrirCamaraPara(clave)
    }

    private fun abrirCamaraPara(clave: String) {
        try {
            val hoja = CamaraSheet()
            hoja.carpetaDestino = File(cacheDir, "camara")
            hoja.alTomar = { archivo, error ->
                if (archivo == null) {
                    // "cancelado" es el gestor cerrando la cámara a
                    // propósito: no hace falta gritarlo en la franja.
                    if (error != "cancelado") {
                        avisoLocal("No se pudo tomar la foto" + (error?.let { " ($it)" } ?: "") + ".")
                    }
                } else if (deKotlin) {
                    // v419: la lee Kotlin (y la borra al terminar).
                    MensajeNativo.alFoto(this, archivo)
                } else {
                    try {
                        val dataUrl = leerComoDataUrl(Uri.fromFile(archivo))
                        if (dataUrl == null) {
                            avisoLocal("No se pudo leer la foto, intenta otra vez.")
                        } else {
                            val datos = JSObject()
                            datos.put("clave", clave)
                            datos.put("dataUrl", dataUrl)
                            val envio = MensajeSheetPlugin.emitirEvento("msgFoto", datos)
                            if (envio != MensajeSheetPlugin.ENVIADO) {
                                avisoLocal("La app no recibió la foto ($envio). Vuelve a intentar.")
                            }
                        }
                    } catch (e: Throwable) {
                        Traza.anota("MensajeSheet.procesarFoto", e)
                        avisoLocal("Error al procesar la foto.")
                    } finally {
                        try { archivo.delete() } catch (e2: Throwable) { Traza.anota("MensajeSheet.borrarCx", e2) }
                    }
                }
            }
            if (!ShellNav.mostrarUnaSola(supportFragmentManager, "camaraSheet", hoja)) {
                hoja.alTomar = null
                avisoLocal("No se pudo abrir la cámara.")
            }
        } catch (e: Throwable) {
            Traza.anota("MensajeSheet.abrirCamaraPara", e)
            avisoLocal("No se pudo abrir la cámara.")
        }
    }

    /**
     * Lee la foto, la reduce a 1600px de lado mayor y la devuelve como
     * data URL. Copia deliberada de la de NuevoClienteSheet —no una
     * extracción a utilidad compartida— para no tocar esa pantalla al
     * construir ésta. Mismo umbral, misma razón: por debajo, el OCR del
     * ticket de PAX empieza a perder dígitos; por encima, el base64
     * tarda más en cruzar el puente que lo que tardó la foto.
     */
    private fun leerComoDataUrl(uri: Uri): String? {
        val cr = contentResolver

        val medidas = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        cr.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, medidas) }
        val mayor = maxOf(medidas.outWidth, medidas.outHeight)
        if (mayor <= 0) return null

        var muestra = 1
        while (mayor / muestra > 1600 * 2) muestra *= 2

        val opciones = BitmapFactory.Options().apply { inSampleSize = muestra }
        var bmp = cr.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, opciones)
        } ?: return null

        val lado = maxOf(bmp.width, bmp.height)
        if (lado > 1600) {
            val f = 1600f / lado
            val escalado = Bitmap.createScaledBitmap(
                bmp, (bmp.width * f).toInt(), (bmp.height * f).toInt(), true
            )
            if (escalado !== bmp) { bmp.recycle(); bmp = escalado }
        }

        // La orientación vive en los metadatos EXIF, no en los píxeles:
        // sin esto, una foto tomada en vertical llega acostada y el OCR
        // no reconoce una sola línea.
        val giro = try {
            cr.openInputStream(uri)?.use { entrada ->
                when (ExifInterface(entrada).getAttributeInt(
                    ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL
                )) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                    ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                    ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                    else -> 0f
                }
            } ?: 0f
        } catch (_: Throwable) { 0f }

        if (giro != 0f) {
            val m = Matrix().apply { postRotate(giro) }
            val girado = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
            if (girado !== bmp) { bmp.recycle(); bmp = girado }
        }

        val salida = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.JPEG, 80, salida)
        bmp.recycle()
        return "data:image/jpeg;base64," +
            Base64.encodeToString(salida.toByteArray(), Base64.NO_WRAP)
    }

    private fun alternar(s: MensajeCampos.SeccionViva) {
        val abrir = !s.abierta()
        abiertoPorSeccion[s.titulo] = abrir
        // La flecha y el tono responden ANTES de que acabe la animación:
        // el toque tiene que acusarse en el momento, no en 190 ms.
        if (Gala.MENSAJE) {
            MensajeCamposGala.alAlternar(s, this, abrir)
            MensajeCampos.animarAltura(s.cuerpo, abrir) { s.repintarCabecera(this) }
            return
        }
        s.flecha.text = if (abrir) "▾" else "▸"
        s.rombo.setImageResource(
            if (abrir) R.drawable.ms_rombo_marca else R.drawable.ms_rombo_hueco
        )
        s.tarjeta.setBackgroundResource(
            if (abrir) R.drawable.ms_bg_seccion else R.drawable.ms_bg_seccion_baja
        )
        if (abrir) s.resumenTv.visibility = View.GONE
        MensajeCampos.animarAltura(s.cuerpo, abrir) { s.repintarCabecera(this) }
    }

    /**
     * LLEGÓ EL MENSAJE: los ajustes se pliegan solos.
     *
     * A partir de aquí la pantalla ya no es de captura, es de lectura:
     * lo que importa es el texto que se va a mandar a un cliente real.
     * Plegados, los cuatro encabezados siguen diciendo qué quedó puesto
     * —cada uno con su resumen— y el mensaje se queda con la pantalla.
     *
     * Sin esto, el mensaje nacía debajo de once controles abiertos y
     * había que deslizar a ciegas para encontrarlo.
     */
    private fun llegoElMensaje() {
        desactivarEdicion()
        for (s in secciones) if (s.abierta()) alternar(s)
        if (pasos()) {
            // v453 · Con el mensaje, el paso 4 (Listo).
            paso = 4
            aplicarPasos()
            pintarBarra()
        } else if (corto()) {
            // v446 · Con el mensaje, lo elegido vuelve a su renglón.
            opcionesAbiertas = false
            aplicarCorto()
            pintarBarra()
        }

        tarjetaResultado.alpha = 0f
        tarjetaResultado.animate().alpha(1f).setDuration(260L).start()

        // Se salta al mensaje después de que las secciones acaben de
        // plegarse: si se salta antes, el destino se mueve mientras el
        // desliz va en camino y termina en otro sitio.
        scroll.postDelayed({
            if (estaViva()) {
                scroll.smoothScrollTo(0, max(0, topEn(tarjetaResultado) - MensajeCampos.dp(this, 12f)))
            }
        }, 230L)
    }

    // ══ EDICIÓN DEL MENSAJE ════════════════════════════════════════

    /**
     * El lápiz es lo que enciende el teclado.
     *
     * POR QUÉ NO NACE EDITABLE: un EditText enfocable se queda el gesto
     * del dedo. Con el mensaje a su alto completo —que es justo lo que
     * hacía falta para poder leerlo—, el dedo cae SIEMPRE encima del
     * texto, así que deslizar para leer levantaba el teclado y movía el
     * cursor en lugar de bajar la pantalla. Ese era el problema.
     */
    private fun activarEdicion() {
        preview.isFocusableInTouchMode = true
        preview.isFocusable = true
        preview.isCursorVisible = true
        preview.setTextIsSelectable(true)
        preview.requestFocus()
        preview.setSelection(preview.text?.length ?: 0)
        try {
            val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
            imm?.showSoftInput(preview, 0)
        } catch (err: Throwable) {
            Traza.anota("MensajeSheet.activarEdicion", err)
        }
        previewAyuda.text = "Editando. Toca Enviar o Copiar cuando esté listo."
    }

    private fun desactivarEdicion() {
        preview.clearFocus()
        preview.setTextIsSelectable(false)
        preview.isFocusable = false
        preview.isFocusableInTouchMode = false
        preview.isCursorVisible = false
        previewAyuda.text = "Toca el lápiz para corregirlo antes de enviar"
    }

    // ══ AVISO DE VALIDACIÓN ════════════════════════════════════════

    /**
     * Cuelga el aviso JUNTO AL CAMPO que falta y abre su sección.
     *
     * Antes el aviso salía al final de la pantalla, debajo de Generar:
     * decía "Pega lo que contestó el cliente" a treinta centímetros del
     * campo donde se pega, y con el campo dentro de una sección que
     * podía estar plegada. Con once controles, leer el aviso no bastaba
     * para saber a dónde ir.
     *
     * Si el aviso no señala a ningún campo —el puente cayó, no hubo
     * respuesta— se queda donde estaba, que para esos casos es su sitio.
     */
    private fun mostrarAviso(est: JSONObject) {
        quitarAvisoDeCampo()

        val aviso = est.optString("aviso", "")
        if (aviso.isBlank()) {
            estado.visibility = View.GONE
            estado.text = ""
            return
        }

        val vivo = campoDelAviso(est, aviso)
        val padre = vivo?.ancla?.parent as? LinearLayout
        if (vivo == null || padre == null) {
            estado.visibility = View.VISIBLE
            estado.text = aviso
            return
        }

        estado.visibility = View.GONE
        // v453 · En el paso a paso, se va al paso donde está ese campo.
        if (pasos()) {
            val p = pasoDe(vivo.clave)
            if (p != paso) {
                paso = p
                aplicarPasos()
                pintarGenerando()
                pintarBarra()
            }
        }
        // v446 · Si el campo estaba escondido detrás de «Cambiar», se abre.
        if (corto() && !pasos() && !opcionesAbiertas) {
            val caja = vivo.ancla.parent as? View
            val tarjeta = secciones.firstOrNull { it.titulo == vivo.seccion }?.tarjeta
            if (caja?.visibility != View.VISIBLE || tarjeta?.visibility != View.VISIBLE) {
                opcionesAbiertas = true
                aplicarCorto()
                pintarBarra()
            }
        }
        secciones.firstOrNull { it.titulo == vivo.seccion }?.let { if (!it.abierta()) alternar(it) }

        val tv = TextView(this).apply {
            text = aviso
            setBackgroundResource(R.drawable.ms_bg_aviso)
            setPadding(
                MensajeCampos.dp(this@MensajeSheet, 14f),
                MensajeCampos.dp(this@MensajeSheet, 12f),
                MensajeCampos.dp(this@MensajeSheet, 14f),
                MensajeCampos.dp(this@MensajeSheet, 12f)
            )
            TextViewCompat.setTextAppearance(this, R.style.TextAppearance_ConvAU_BodyMedium)
            setTextColor(ContextCompat.getColor(this@MensajeSheet, R.color.cau_on_surface))
            if (Gala.MENSAJE) {
                // v438: la tarjeta ámbar de Gala.
                background = MensajeCamposGala.fondoAviso(this@MensajeSheet)
                typeface = Gala.sansMedia(this@MensajeSheet)
                setTextSize(android.util.TypedValue.COMPLEX_UNIT_SP, 14f)
                setTextColor(ContextCompat.getColor(this@MensajeSheet, R.color.gala_ambar))
                setLineSpacing(0f, 1.25f)
            }
        }
        val lp = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        )
        lp.topMargin = MensajeCampos.dp(this, 8f)
        padre.addView(tv, padre.indexOfChild(vivo.ancla) + 1, lp)
        avisoEnCampo = tv

        scroll.postDelayed({
            if (estaViva()) {
                scroll.smoothScrollTo(0, max(0, topEn(tv) - MensajeCampos.dp(this, 100f)))
            }
        }, 240L)
    }

    private fun quitarAvisoDeCampo() {
        val tv = avisoEnCampo ?: return
        (tv.parent as? LinearLayout)?.removeView(tv)
        avisoEnCampo = null
    }

    /**
     * A qué campo señala un aviso.
     *
     * Primero se mira `campo` en el estado: si JS lo manda, manda JS y
     * no hay que adivinar nada (ver LEEME.md). Como hoy no lo manda, se
     * infiere por palabras del propio aviso — una tabla corta y
     * deliberada, porque son los avisos que de verdad existen. Si no
     * casa ninguna, se devuelve null y el aviso se queda donde estaba:
     * equivocarse aquí no puede costar el aviso.
     */
    private fun campoDelAviso(est: JSONObject, aviso: String): MensajeCampos.CampoVivo? {
        val dada = est.optString("campo", "")
        if (dada.isNotBlank()) return vivos.firstOrNull { it.clave == dada }

        val t = aviso.lowercase()

        // EL ORDEN DE LOS TROZOS MANDA. Antes el bucle exterior era el de
        // los campos, así que ganaba el primero pintado sin importar cuál
        // se hubiera puesto primero en la llamada: el aviso "sin monto
        // autorizado" señalaba al interruptor 'monto' y no al campo
        // 'montoManual', que es donde de verdad hay que teclear.
        fun porClave(vararg trozos: String): MensajeCampos.CampoVivo? {
            for (trozo in trozos) {
                val v = vivos.firstOrNull { it.clave.contains(trozo, true) }
                if (v != null) return v
            }
            return null
        }

        return when {
            t.contains("contest") || t.contains("dijo") || t.contains("pega") ->
                porClave("contexto", "entradaResp", "entrada", "dijo", "respuesta")
            t.contains("teléfono") || t.contains("telefono") || t.contains("dígitos") ->
                porClave("telefono")
            t.contains("monto") || t.contains("cantidad") || t.contains("autorizad") ->
                porClave("montoManual", "monto")
            t.contains("nombre") -> porClave("nombre")
            t.contains("semanas") || t.contains("atraso") -> porClave("atraso", "semanas")
            else -> null
        }
    }

    /** Altura de una vista dentro del desliz, sumando la de sus padres. */
    private fun topEn(vista: View): Int {
        var y = 0
        var v: View? = vista
        while (v != null && v !== scroll) {
            y += v.top
            v = v.parent as? View
        }
        return y
    }

    // ══ GENERAR ════════════════════════════════════════════════════

    /**
     * LA ESPERA SE VE EN EL PROPIO BOTÓN.
     *
     * Puede tardar 40 s. Antes el único cambio era el texto —"Generando…"—
     * y con el botón desactivado, translúcido, la pantalla parecía
     * congelada: el gestor volvía a tocar, o se iba atrás y perdía la
     * captura. Ahora el botón pasa a tonal, mantiene su tinta legible y
     * lleva una barra indeterminada pegada a su borde inferior.
     */
    private fun pintarGenerando() {
        btnGenerar.isEnabled = !generando
        btnGenerar.text = when {
            generando -> "Generando…"
            pasos() && paso < 3 -> "Siguiente"
            rapido() || pasos() -> "Escribir mensaje"
            else -> "Generar mensaje"
        }
        progreso.visibility = if (generando) View.VISIBLE else View.GONE
        if (Gala.MENSAJE) {
            // v438: en oro; generando, oro tenue con la barra dentro.
            btnGenerar.background = if (generando) {
                android.graphics.drawable.GradientDrawable().apply {
                    cornerRadius = Gala.dpF(this@MensajeSheet, 18f)
                    setColor(Gala.tono(this@MensajeSheet, 0x2ED9C08A))
                    setStroke(Gala.dp(this@MensajeSheet, 1f), Gala.tono(this@MensajeSheet, 0x66D9C08A))
                }
            } else {
                android.graphics.drawable.RippleDrawable(ColorStateList.valueOf(Gala.tono(this@MensajeSheet, 0x33FFFFFF)), GalaPiezas.oro(this, 18f), null)
            }
            btnGenerar.setTextColor(ContextCompat.getColor(this, if (generando) R.color.gala_oro_claro else R.color.gala_sobre_oro))
            progreso.indeterminateTintList = ColorStateList.valueOf(ContextCompat.getColor(this, R.color.gala_oro))
            btnGenerar.alpha = 1f
            // v446 · Generando se ve abajo aunque el mensaje ya estuviera (Otra versión).
            pintarBarra()
            return
        }
        val fondo = if (generando) R.color.cau_primary_container else R.color.cau_primary
        val tinta = if (generando) R.color.cau_on_primary_container else R.color.cau_on_primary
        btnGenerar.backgroundTintList =
            ColorStateList.valueOf(ContextCompat.getColor(this, fondo))
        btnGenerar.setTextColor(ContextCompat.getColor(this, tinta))
        // isEnabled=false apaga el botón hasta la mitad de opacidad, y con
        // la barra dentro se leía apagado y en marcha a la vez.
        btnGenerar.alpha = 1f
    }

    private fun generar() {
        if (generando) return
        // TODOS los valores salen del mismo sitio: los campos vivos de
        // la pantalla. Antes había dos caminos —los principales por un
        // lado y los del esquema por otro, recorriendo grupos a mano— y
        // los dos tuvieron el mismo fallo por separado: el bucle era
        // plano, no entraba en los grupos, y la extensión o el monto
        // nunca llegaban a JS aunque la pantalla los mostrara puestos.
        // Sin hoja, ese segundo camino ya no existe.
        // v450 · La oferta del cliente se recuerda 7 días (vacía = ya no tiene).
        if (rapido() && clienteActual.isNotEmpty()) {
            GalaEstado.anotarOferta(this, clienteActual, findViewById<EditText>(R.id.msOfertaMonto).text?.toString())
        }
        val valores = MensajeCampos.valores(vivos)

        // ═══ SIN ESTO, GENERAR NO GENERA ═══
        // Toda la redacción vive en JS. Con esta Activity al frente,
        // Capacitor durmió el WebView y el evento msgGenerar se encola
        // sin ejecutarse: la pantalla se queda en "Generando…" hasta que
        // el gestor va atrás, cierra ventanas y vuelve — y ahí funciona,
        // porque al volver el WebView despierta y suelta lo encolado.
        //
        // ShellNav ya lo despierta en cada cambio de pantalla; esto es la
        // segunda red, por si se durmió entre medias.
        ShellNav.despertarWebView()

        generando = true
        pintarGenerando()

        // ── GUARDIÁN: el botón se suelta solo ─────────────────────────
        // Todo el desbloqueo dependía de que JS contestara con
        // generando:false. Si esa respuesta no llega —el puente cayó, la
        // app venía de segundo plano, el WebView se recicló—, el botón
        // se queda muerto y la única salida es cerrar la pantalla y
        // volver a entrar, perdiendo el mensaje a medio hacer.
        //
        // 45 s: más que el tope de JS (40 s), para que gane el aviso
        // bueno cuando sí llega y este solo actúe si de verdad no hubo
        // ninguno.
        // Se guarda para poder CANCELARLO. Sin esto, el Runnable seguía
        // en la cola aunque la pantalla ya se hubiera cerrado, sujetando
        // vistas muertas y disparando sobre una Activity destruida.
        guardianGenerar?.let { btnGenerar.removeCallbacks(it) }
        guardianGenerar = Runnable {
            if (generando && estaViva()) {
                generando = false
                pintarGenerando()
                avisoLocal("No hubo respuesta. Revisa la señal y toca Generar otra vez.")
            }
        }
        btnGenerar.postDelayed(guardianGenerar, 45000L)
        quitarAvisoDeCampo()
        estado.visibility = View.GONE

        if (deKotlin) {
            MensajeNativo.alGenerar(this, mapaDe(valores))
            return
        }

        val datos = JSObject()
        datos.put("destino", destinoSel)
        datos.put("proposito", propositoSel)
        datos.put("valoresJson", valores.toString())

        // Si el evento no sale, hay que DESHACER el bloqueo aquí mismo:
        // JS nunca va a contestar con generando:false, y la pantalla se
        // quedaría en "Generando…" con el botón muerto y sin salida.
        val envio = MensajeSheetPlugin.emitirEvento("msgGenerar", datos)
        if (envio != MensajeSheetPlugin.ENVIADO) {
            generando = false
            pintarGenerando()
            avisoLocal("La app no recibió la acción ($envio). Cierra la pantalla y vuelve a abrirla.")
        }
    }

    // ══ v438 · GALA (Gala.MENSAJE) ═══════════════════════════════════

    /** Fondo, volver, título, tarjetas y botones en Gala. Los campos los pinta MensajeCamposGala. */
    private fun montarGala() {
        findViewById<View>(R.id.msRoot).background = GalaFondo(this)
        findViewById<View>(R.id.msAtras).apply {
            background = GalaPiezas.vidrio(this@MensajeSheet, 24f)
            // v453 · En el paso a paso, Atrás regresa un paso (del 1, cierra).
            setOnClickListener { if (pasos() && paso > 1) irAPaso(paso - 1) else finish() }
        }
        findViewById<TextView>(R.id.msTitulo).apply {
            val sb = android.text.SpannableStringBuilder("Escribir ")
            val desde = sb.length
            sb.append("un mensaje")
            sb.setSpan(FuenteSpanGala(Gala.serifItalica(this@MensajeSheet), ContextCompat.getColor(this@MensajeSheet, R.color.gala_oro_claro)),
                desde, sb.length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            text = sb
            contentDescription = "Escribir un mensaje"
        }
        findViewById<View>(R.id.msTarjetaCliente).background =
            GalaPiezas.vidrio(this, 24f, Gala.tono(this@MensajeSheet, 0x0BFFFFFF), Gala.tono(this@MensajeSheet, 0x17FFFFFF), conToque = false)
        tarjetaResultado.background = android.graphics.drawable.GradientDrawable(
            android.graphics.drawable.GradientDrawable.Orientation.TL_BR, intArrayOf(Gala.tono(this@MensajeSheet, 0x12FFFFFF), Gala.tono(this@MensajeSheet, 0x08FFFFFF))
        ).apply {
            cornerRadius = Gala.dpF(this@MensajeSheet, 26f)
            setStroke(Gala.dp(this@MensajeSheet, 1f), Gala.tono(this@MensajeSheet, 0x1AFFFFFF))
        }
        btnLapiz.background = GalaPiezas.vidrio(this, 24f)
        btnLapiz.setColorFilter(ContextCompat.getColor(this, R.color.gala_oro_claro))
        btnEnviar.background = android.graphics.drawable.RippleDrawable(ColorStateList.valueOf(Gala.tono(this@MensajeSheet, 0x33FFFFFF)), GalaPiezas.oro(this, 20f), null)
        btnEnviar.elevation = Gala.dpF(this, 8f)
        btnCopiar.background = GalaPiezas.vidrio(this, 18f)
        btnGuardar.background = android.graphics.drawable.RippleDrawable(ColorStateList.valueOf(Gala.tono(this@MensajeSheet, 0x24D9C08A)), null,
            android.graphics.drawable.GradientDrawable().apply {
                cornerRadius = Gala.dpF(this@MensajeSheet, 16f); setColor(Gala.tono(this@MensajeSheet, 0xFFFFFFFF))
            })
        estado.background = MensajeCamposGala.fondoAviso(this)
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
            val oro = ContextCompat.getColor(this, R.color.gala_oro)
            for (b in listOf(btnEnviar, btnGenerar)) {
                b.outlineSpotShadowColor = oro
                b.outlineAmbientShadowColor = oro
            }
        }
        btnGenerar.elevation = Gala.dpF(this, 6f)
        GalaMov.aparecer(findViewById(R.id.msRotulo), 60L, 600L)
        GalaMov.subir(findViewById(R.id.msTitulo), 120L, duracionMs = 700L)
    }

    // ══ v446 · LA HOJA CORTA (Gala.MENSAJE_CORTO) ═══════════════════

    /**
     * Lo fijo abajo y el renglón «Así va a salir». Generar y Enviar no se
     * duplican: se MUEVEN a msBarra con sus ids, así el resto de la clase
     * los sigue tocando igual. Copiar pasa junto a «Otra versión».
     */
    private fun montarCorto() {
        val barra = findViewById<LinearLayout>(R.id.msBarra)
        val marco = findViewById<View>(R.id.msGenerarMarco)
        val fondo = ContextCompat.getColor(this, R.color.gala_fondo)
        barra.background = android.graphics.drawable.GradientDrawable(
            android.graphics.drawable.GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(Gala.conAlfa(fondo, 0x00), Gala.conAlfa(fondo, 0xE6), fondo)
        )
        (marco.parent as? android.view.ViewGroup)?.removeView(marco)
        barra.addView(marco, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        (btnEnviar.parent as? android.view.ViewGroup)?.removeView(btnEnviar)
        barra.addView(btnEnviar, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, Gala.dp(this, 58f)))
        barra.visibility = View.VISIBLE

        val fila = findViewById<LinearLayout>(R.id.msFilaOtra)
        (btnCopiar.parent as? android.view.ViewGroup)?.removeView(btnCopiar)
        fila.addView(btnCopiar, LinearLayout.LayoutParams(0, Gala.dp(this, 52f), 1f))
        fila.visibility = View.VISIBLE
        findViewById<TextView>(R.id.msBtnOtra).apply {
            background = GalaPiezas.vidrio(this@MensajeSheet, 18f)
            contentDescription = "Otra versión del mensaje"
            setOnClickListener { generar() }
        }

        findViewById<View>(R.id.msResumen).background =
            GalaPiezas.vidrio(this, 22f, Gala.tono(this, 0x0BFFFFFF), Gala.tono(this, 0x17FFFFFF), conToque = false)
        findViewById<View>(R.id.msResumenCambiar).setOnClickListener { alternarOpciones() }

        // Lo de abajo tapa lo último del desliz: se le da su alto de aire.
        scroll.setPadding(scroll.paddingLeft, scroll.paddingTop, scroll.paddingRight, Gala.dp(this, 120f))

        // Con el teclado arriba para un campo, lo fijo de abajo se va (le
        // quitaría la mitad del espacio). Editando el mensaje se queda: ahí
        // se toca Enviar.
        val raiz = findViewById<View>(R.id.msRoot)
        raiz.viewTreeObserver.addOnGlobalLayoutListener {
            try {
                val ime = androidx.core.view.ViewCompat.getRootWindowInsets(raiz)
                    ?.isVisible(androidx.core.view.WindowInsetsCompat.Type.ime()) == true
                val arriba = ime && currentFocus !== preview
                if (arriba != tecladoArriba) {
                    tecladoArriba = arriba
                    pintarBarra()
                }
            } catch (err: Throwable) {
                Traza.anota("MensajeSheet.teclado", err)
            }
        }
    }

    /**
     * Esconde las cajas de elección (chips e interruptores) detrás del
     * renglón «Así va a salir» y deja a la vista las de captura. Una
     * sección sin nada que capturar no se ve; con plantilla elegida, las
     * que la plantilla no usa tampoco. Abiertas o plegadas, como siempre:
     * «Cifras del mensaje» nace plegada y así se queda.
     */
    private fun aplicarCorto() {
        if (pasos()) {
            aplicarRapido()
            aplicarPasos()
            return
        }
        val plantilla = plantillaFija()
        val partes = ArrayList<String>()
        for (s in secciones) {
            s.resumenEleccion().takeIf { it.isNotBlank() }?.let { partes.add(it) }
            var captura = false
            for (i in 0 until s.cuerpo.childCount) {
                val caja = s.cuerpo.getChildAt(i)
                when (caja.tag) {
                    MensajeCamposGala.CAJA_ELECCION -> caja.visibility = if (opcionesAbiertas) View.VISIBLE else View.GONE
                    MensajeCamposGala.CAJA_CAPTURA -> captura = true
                }
            }
            val apagada = plantilla && s.titulo != "Qué mandar" && s.titulo != "A quién le llega"
            // v450 · En la hoja rápida, con «Cambiar» cerrado, no se ve ninguna sección.
            val ver = opcionesAbiertas || (captura && !apagada && !rapido())
            s.tarjeta.visibility = if (ver) View.VISIBLE else View.GONE
        }
        val fila = findViewById<View>(R.id.msResumen)
        val hayEleccion = secciones.any { s ->
            (0 until s.cuerpo.childCount).any { s.cuerpo.getChildAt(it).tag == MensajeCamposGala.CAJA_ELECCION }
        }
        fila.visibility = if (hayEleccion) View.VISIBLE else View.GONE
        val texto = partes.joinToString(" · ").ifBlank { "Como viene puesto" }
        findViewById<TextView>(R.id.msResumenTexto).text = texto
        findViewById<TextView>(R.id.msResumenCambiar).apply {
            text = if (opcionesAbiertas) "Listo" else "Cambiar"
            contentDescription = if (opcionesAbiertas) "Listo, esconder las opciones" else "Cambiar cómo va a salir: $texto"
        }
        aplicarRapido()
    }

    // ══ v450 · LA HOJA RÁPIDA (Gala.MENSAJE_RAPIDO) ══════════════════

    // ══ v453 · EL PASO A PASO (Gala.MENSAJE_PASOS) ═══════════════════

    /** En qué paso va cada campo: el 2 es «cómo va» (y a quién, si es un número libre); lo demás, el 3. */
    private fun pasoDe(clave: String): Int = if (clave in CLAVES_PASO_2) 2 else 3

    private val CLAVES_PASO_2 = setOf(
        "plantilla", "etapa", "tono", "relacion", "refTel", "refNombre", "refContexto",
        "nombre", "telefono", "entrada", "entradaResp", "tonoResp",
    )

    private fun irAPaso(n: Int) {
        paso = n.coerceIn(1, 4)
        if (paso == 4 && tarjetaResultado.visibility != View.VISIBLE && (preview.text?.isBlank() != false)) paso = 3
        quitarAvisoDeCampo()
        aplicarPasos()
        pintarGenerando()
        pintarBarra()
        scroll.post { if (estaViva()) scroll.scrollTo(0, 0) }
    }

    /**
     * Lo que se ve en cada paso. Las secciones y sus campos son los mismos
     * de siempre: aquí solo se decide cuáles se ven (cada campo vive en su
     * caja, v446). Lo que se genera, se valida y se envía no cambia.
     */
    private fun aplicarPasos() {
        if (!pasos()) return
        val r = rapido()
        val vivoDeCaja = HashMap<View, MensajeCampos.CampoVivo>()
        for (v in vivos) (v.ancla.parent as? View)?.let { vivoDeCaja[it] = v }
        for (s in secciones) {
            var alguna = false
            for (i in 0 until s.cuerpo.childCount) {
                val caja = s.cuerpo.getChildAt(i)
                val v = vivoDeCaja[caja]
                val ver = v != null && paso in 2..3 && pasoDe(v.clave) == paso &&
                    !(r && v.clave == "oferta")
                caja.visibility = if (ver || (v == null && caja.tag == null)) View.VISIBLE else View.GONE
                if (ver) alguna = true
            }
            s.tarjeta.visibility = if (alguna) View.VISIBLE else View.GONE
            // «Cómo se escribe» y «Qué mandar» abiertas; Cifras y Afinar, como estén.
            if (alguna && !s.abierta() && (s.titulo in MensajeCampos.ABIERTAS_DE_ENTRADA)) {
                s.cuerpo.visibility = View.VISIBLE
                abiertoPorSeccion[s.titulo] = true
                s.repintarCabecera(this)
            }
        }
        for (id in intArrayOf(R.id.msDestinos, R.id.msRotuloPara, R.id.msPropositos)) {
            findViewById<View>(id)?.visibility = if (paso == 1) View.VISIBLE else View.GONE
        }
        findViewById<View>(R.id.msResumen)?.visibility = View.GONE
        findViewById<View>(R.id.msOferta)?.visibility = if (r && paso == 3) View.VISIBLE else View.GONE
        val hayTexto = preview.text?.isNotBlank() == true && ultimoTexto.isNotEmpty()
        tarjetaResultado.visibility = if (paso == 4 && hayTexto) View.VISIBLE else View.GONE

        // La barra de pasos y el título del paso.
        val barra = findViewById<LinearLayout>(R.id.msPasos)
        barra.visibility = View.VISIBLE
        val oro = ContextCompat.getColor(this, R.color.gala_oro)
        val apagado = Gala.tono(this, 0x1AFFFFFF)
        for (i in 0 until barra.childCount) {
            barra.getChildAt(i).background = android.graphics.drawable.GradientDrawable().apply {
                cornerRadius = Gala.dpF(this@MensajeSheet, 3f)
                setColor(if (i < paso) oro else apagado)
            }
        }
        findViewById<TextView>(R.id.msRotulo).text = "Paso $paso de 4"
        val (antes, cursiva, despues) = when (paso) {
            1 -> Triple("¿Para ", "qué", "?")
            2 -> Triple("¿Cómo ", "va", "?")
            3 -> if (r) Triple("¿Tiene ", "oferta", "?") else Triple("Los ", "detalles", "")
            else -> Triple("", "Listo", " para enviar")
        }
        findViewById<TextView>(R.id.msTitulo).apply {
            val sb = android.text.SpannableStringBuilder(antes)
            val desde = sb.length
            sb.append(cursiva)
            sb.setSpan(FuenteSpanGala(Gala.serifItalica(this@MensajeSheet), ContextCompat.getColor(this@MensajeSheet, R.color.gala_oro_claro)),
                desde, sb.length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            sb.append(despues)
            text = sb
            contentDescription = "Paso $paso de 4: $antes$cursiva$despues"
        }
    }

    /** La caja del monto: su vidrio y lo que pasa al teclear. Una vez, en onCreate. */
    private fun montarRapido() {
        findViewById<View>(R.id.msOfertaCaja).background = MensajeCamposGala.fondoEntrada(this)
        findViewById<EditText>(R.id.msOfertaMonto).addTextChangedListener(object : android.text.TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: android.text.Editable?) {
                if (escribiendoOferta) return
                ponerOferta(s?.toString(), null)
            }
        })
    }

    /**
     * Lo que se ve con la hoja rápida: con «Cambiar» cerrado, solo el
     * cliente, la oferta y «Así va a salir»; con «Cambiar» abierto, todo lo
     * de la v446 (a quién, para qué y las secciones). Fuera de Cobrar a un
     * cliente, la hoja corta de siempre.
     */
    private fun aplicarRapido() {
        if (!corto() || !Gala.MENSAJE_RAPIDO) return
        val r = rapido()
        if (!pasos()) {
            val bloque = findViewById<View>(R.id.msOferta)
            bloque.visibility = if (r) View.VISIBLE else View.GONE
            val escondido = r && !opcionesAbiertas
            for (id in intArrayOf(R.id.msDestinos, R.id.msRotuloPara, R.id.msPropositos)) {
                findViewById<View>(id)?.visibility = if (escondido) View.GONE else View.VISIBLE
            }
            if (!generando) btnGenerar.text = if (r) "Escribir mensaje" else "Generar mensaje"
        }
        if (!r) return

        // Otro cliente: la caja se llena con lo que ya tenía (la oferta escrita,
        // o la recordada de los últimos 7 días, con su fecha).
        if (ofertaDe != clienteActual) {
            // v451 · Otro cliente: «Cambiar» vuelve a cerrarse (aplicarCorto vuelve
            // a entrar aquí, ya cerrado, y llena la caja).
            if (ofertaDe != null && opcionesAbiertas) {
                opcionesAbiertas = false
                aplicarCorto()
                pintarBarra()
                return
            }
            ofertaDe = clienteActual
            val campo = (vivos.firstOrNull { it.clave == "oferta" }?.ancla as? EditText)?.text?.toString()
            val escrita = OfertaRapida.montoDe(campo)
            val recordada = if (escrita == null && campo.isNullOrBlank() && clienteActual.isNotEmpty())
                GalaEstado.ofertaRecordada(this, clienteActual) else null
            ponerOferta(escrita ?: recordada?.monto ?: "", recordada, enCaja = true)
        } else {
            // Un repintado rehízo las secciones: la oferta vuelve a su campo.
            ponerOferta(findViewById<EditText>(R.id.msOfertaMonto).text?.toString(), null)
        }
    }

    /**
     * El monto de la caja → la frase en el campo «Oferta autorizada en PAX»
     * (lo que viaja al generar). Vacío = sin oferta: se borra la frase, pero
     * una oferta escrita a mano en «Cambiar» no se toca.
     */
    private fun ponerOferta(monto: String?, recordada: OfertaRapida.Recordada?, enCaja: Boolean = false) {
        val caja = findViewById<EditText>(R.id.msOfertaMonto)
        if (enCaja) {
            escribiendoOferta = true
            try { caja.setText(OfertaRapida.digitos(monto)) } finally { escribiendoOferta = false }
        }
        val frase = OfertaRapida.frase(monto)
        val campo = vivos.firstOrNull { it.clave == "oferta" }?.ancla as? EditText
        if (campo != null) {
            val actual = campo.text?.toString() ?: ""
            when {
                frase != null && actual != frase -> campo.setText(frase)
                frase == null && OfertaRapida.montoDe(actual) != null -> campo.setText("")
            }
        }
        val fraseTv = findViewById<TextView>(R.id.msOfertaFrase)
        fraseTv.visibility = if (frase != null) View.VISIBLE else View.GONE
        fraseTv.text = frase ?: ""
        val pista = findViewById<TextView>(R.id.msOfertaPista)
        val oro = frase != null
        findViewById<TextView>(R.id.msOfertaPeso).setTextColor(ContextCompat.getColor(this, if (oro) R.color.gala_oro_claro else R.color.gala_apagado))
        when {
            recordada != null -> pista.text = OfertaRapida.etiqueta(recordada.ms, System.currentTimeMillis(), java.util.TimeZone.getDefault())
            frase == null -> pista.text = "vacío = sin oferta"
            enCaja -> pista.text = "la que ya tenía"
            else -> pista.text = "va en el mensaje"
        }
        caja.contentDescription = if (frase == null) "Oferta de PAX, sin oferta. Escribe solo el monto." else "Oferta de PAX: " + (OfertaRapida.monto(monto) ?: "")
    }

    private fun alternarOpciones() {
        opcionesAbiertas = !opcionesAbiertas
        aplicarCorto()
        pintarBarra()
        if (opcionesAbiertas) {
            val fila = findViewById<View>(R.id.msResumen)
            scroll.post { if (estaViva()) scroll.smoothScrollTo(0, max(0, topEn(fila) - MensajeCampos.dp(this, 12f))) }
        }
    }

    /**
     * Qué va fijo abajo: Generar mientras no hay mensaje, mientras se
     * cambian las opciones o mientras se genera (también «Otra versión»);
     * con el mensaje listo, «Enviar por WhatsApp» si JS deja enviar.
     */
    private fun pintarBarra() {
        if (!corto() || !::btnEnviar.isInitialized) return
        val barra = findViewById<View>(R.id.msBarra) ?: return
        val hayMensaje = tarjetaResultado.visibility == View.VISIBLE
        val conGenerar = if (pasos()) paso < 4 || generando else !hayMensaje || opcionesAbiertas || generando
        findViewById<View>(R.id.msGenerarMarco)?.visibility = if (conGenerar) View.VISIBLE else View.GONE
        btnEnviar.visibility = if (!conGenerar && enviarPermitido) View.VISIBLE else View.GONE
        findViewById<View>(R.id.msBtnOtra)?.isEnabled = !generando
        barra.visibility = if (!tecladoArriba && (conGenerar || enviarPermitido)) View.VISIBLE else View.GONE
    }

    /** El chip del horario y la tarjeta del cliente (su joya), en cada pintada. */
    private fun pintarCabeceraGala(titulo: String) {
        val h = MenusGala.horario(System.currentTimeMillis(), java.util.TimeZone.getDefault())
        val col = ContextCompat.getColor(this, if (h.dentro) R.color.gala_salvia else R.color.gala_ambar)
        findViewById<View>(R.id.msHorario).apply {
            background = android.graphics.drawable.GradientDrawable().apply {
                cornerRadius = Gala.dpF(this@MensajeSheet, 16f)
                setColor(Gala.conAlfa(col, 0x14))
                setStroke(Gala.dp(this@MensajeSheet, 1f), Gala.conAlfa(col, 0x4D))
            }
            contentDescription = h.descripcion
        }
        findViewById<View>(R.id.msHorarioPunto).background =
            android.graphics.drawable.GradientDrawable().apply { shape = android.graphics.drawable.GradientDrawable.OVAL; setColor(col) }
        findViewById<TextView>(R.id.msHorarioTexto).apply {
            text = h.texto
            setTextColor(if (h.dentro) Gala.tono(this@MensajeSheet, 0xFFCFE8D8) else Gala.tono(this@MensajeSheet, 0xFFF3DDB0))
        }
        // La joya: las iniciales del cliente (solo cuando es un cliente de la cartera).
        val joya = findViewById<TextView>(R.id.msJoya)
        val iniciales = if (destinoSel == "cliente") HoyContrato.iniciales(titulo) else ""
        joya.visibility = if (iniciales.isEmpty()) View.GONE else View.VISIBLE
        if (iniciales.isNotEmpty()) {
            joya.text = iniciales
            GalaPiezas.joya(joya, ContextCompat.getColor(this, R.color.gala_oro), alfaBorde = 0x99)
        }
    }

    /**
     * Escribe en la franja de estado sin pasar por JS. Es el único aviso
     * que no depende del puente — que es justo lo que hace falta cuando
     * el puente es el que falló.
     */
    internal fun avisoLocal(texto: String) {
        try {
            quitarAvisoDeCampo()
            estado.visibility = View.VISIBLE
            estado.text = texto
        } catch (err: Throwable) {
            Traza.anota("MensajeSheet.avisoLocal", err)
        }
    }

    private fun emitirCombo(destino: String, proposito: String) {
        if (deKotlin) {
            MensajeNativo.alCombo(destino, proposito, mapaDe(MensajeCampos.valores(vivos)))
            return
        }
        val datos = JSObject()
        datos.put("destino", destino)
        datos.put("proposito", proposito)
        // Se manda también lo escrito en los campos de la pantalla: al
        // cambiar de propósito, lo que el cliente contestó sigue siendo
        // lo mismo y volver a teclearlo sería absurdo.
        datos.put("valoresJson", MensajeCampos.valores(vivos).toString())
        val envio = MensajeSheetPlugin.emitirEvento("msgCombo", datos)
        if (envio != MensajeSheetPlugin.ENVIADO) {
            avisoLocal("La app no recibió el cambio ($envio). Cierra la pantalla y vuelve a abrirla.")
        }
    }

    private fun emitirTexto(evento: String) {
        val texto = preview.text?.toString()?.trim().orEmpty()
        if (texto.isBlank()) {
            Snackbar.make(preview, "No hay mensaje todavía.", Snackbar.LENGTH_SHORT).show()
            return
        }
        if (deKotlin) {
            if (evento == "msgEnviar") MensajeNativo.alEnviar(this, texto) else MensajeNativo.alGuardar(this, texto)
            return
        }
        val datos = JSObject()
        datos.put("texto", texto)
        datos.put("destino", destinoSel)
        datos.put("proposito", propositoSel)
        val envio = MensajeSheetPlugin.emitirEvento(evento, datos)
        if (envio != MensajeSheetPlugin.ENVIADO) {
            avisoLocal("La app no recibió la acción ($envio). El mensaje NO salió. Cópialo antes de cerrar.")
        }
    }

    /**
     * Copiar es una acción de sistema operativo pura, sin lógica de
     * negocio en medio — mismo criterio ya aplicado con Llamar en Hoy
     * y Cartera.
     */
    private fun copiar() {
        val texto = preview.text?.toString()?.trim().orEmpty()
        if (texto.isBlank()) return
        try {
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("Mensaje Convenios", texto))
            Snackbar.make(preview, "Mensaje copiado", Snackbar.LENGTH_SHORT).show()
        } catch (err: Throwable) {
            Traza.anota("MensajeSheet.copiar", err)
        }
    }

    /** v419: un aviso corto sobre la hoja (el resultado de Guardar). */
    internal fun franja(texto: String) {
        try {
            Snackbar.make(preview, texto, Snackbar.LENGTH_LONG).show()
        } catch (err: Throwable) {
            Traza.anota("MensajeSheet.franja", err)
            avisoLocal(texto)
        }
    }

    /** Los valores de la hoja como los lee MensajeNativo (JSON.parse de JS). */
    private fun mapaDe(o: JSONObject): Map<String, Any?> {
        @Suppress("UNCHECKED_CAST")
        return (JsonJs.parseONulo(o.toString()) as? Map<String, Any?>) ?: emptyMap()
    }

    private fun leerArray(s: String?): JSONArray =
        try { JSONArray(s ?: "[]") } catch (_: Throwable) { JSONArray() }

    private fun leerObjeto(s: String?): JSONObject =
        try { JSONObject(s ?: "{}") } catch (_: Throwable) { JSONObject() }

    override fun onDestroy() {
        Traza.anota("mensaje.onDestroy", "act=${System.identityHashCode(this)} eraLaAbierta=${instanciaAbierta === this}")
        // btnGenerar es lateinit: si Android mata la pantalla mientras
        // todavía arranca, onDestroy puede correr ANTES de que se le
        // asigne, y tocarlo aquí lanzaría UninitializedPropertyAccess.
        // Raro, pero es justo el caso en que la app ya va mal y un cierre
        // limpio importa más.
        if (::btnGenerar.isInitialized) {
            guardianGenerar?.let { btnGenerar.removeCallbacks(it) }
        }
        guardianGenerar = null
        if (instanciaAbierta === this) {
            instanciaAbierta = null
            // Sin vigilar el resultado: la pantalla ya se va.
            MensajeSheetPlugin.emitirEvento("msgCerrada", JSObject())
        }
        super.onDestroy()
    }

    fun estaViva(): Boolean = !isFinishing && !isDestroyed
}
