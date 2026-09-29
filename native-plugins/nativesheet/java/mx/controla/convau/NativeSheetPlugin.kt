package mx.controla.convau

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.view.LayoutInflater
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.os.bundleOf
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONArray

/**
 * Primer piloto de migración a nativo (Kotlin) — ficha del cliente.
 *
 * A propósito NO toca Firebase, Gemini, ni ninguna lógica de negocio: solo
 * recibe los datos que el JS ya tiene cargados, los muestra en una hoja
 * inferior (bottom sheet) nativa de verdad (arrastre real, elevación real),
 * y avisa a JS qué botón se tocó. Todo lo demás (llamar, WhatsApp, guardar
 * en Firebase, generar mensajes) lo sigue haciendo el JS de siempre — este
 * plugin es solo una capa de presentación.
 *
 * mostrarCliente(...) — abre la hoja con los datos del cliente.
 *
 * CAMPOS NUEVOS (agosto 2026) — la hoja pasó a tres pestañas porque solo
 * mostraba nueve de los veinte datos que el cliente ya tiene guardados. Los
 * trece de abajo son los que hacían falta; TODOS son opcionales, así que una
 * llamada vieja de JS sigue funcionando y solo deja de pintar esas filas:
 *   numCliente, zona, tipo ("convenio"|"ruta"), deudaTotal, inicial,
 *   totalAbonado, saldo, fechaInicio, proximoPago, semanasAtraso (Int),
 *   montoAtraso, notas, pendientesJson.
 *
 * Las cifras viajan YA FORMATEADAS como cadena ("$4,550", "lun 17 ago"),
 * igual que cuota y saldoTexto desde el primer día: el formato de moneda y
 * de fecha lo resuelve el mismo código JS que ya lo hace para el resto de
 * la app, y Kotlin no lo reinventa. semanasAtraso es la única excepción
 * numérica, porque de ella depende una decisión de presentación (fusionar
 * el badge de estado con el aviso de atraso: "Vencido · 3 semanas").
 *
 * pendientesJson: array de {fecha, monto, texto} — monto en blanco cuando
 *   el pendiente es una nota y no un compromiso de pago.
 * historialJson: array de {fecha, monto, nota} — sin cambios; la hoja ahora
 *   pinta los últimos diez y ofrece "ver todos".
 * Evento "accionCliente" — se dispara cuando el usuario toca un botón
 *   dentro de la hoja: { accion: "llamar"|"whatsapp"|"compartir"|"editar",
 *   clienteId: "..." }
 * Evento "cerradoCliente" — se dispara cuando la hoja se cierra, para que
 *   JS pueda limpiar su propio estado (equivalente a closeModal()).
 *
 * CONFIRMADO como causa real de un bug reportado en campo, con capturas
 * y confirmación explícita ("no pasa nada al presionar alguna ficha,
 * solo el ícono de WhatsApp funciona"): cada método de aquí abajo usaba
 * `activity` (la propiedad que Capacitor le da a todo plugin) para
 * decidir dónde adjuntar su hoja — y esa propiedad SIEMPRE apunta a
 * MainActivity, sin importar qué pantalla nativa (Hoy, Cartera, Agenda,
 * Ajustes) esté encima en ese momento. Adjuntar una hoja a una Activity
 * oculta no truena: Android la "muestra" sin ningún error, con su
 * ventana simplemente detrás de la que sí se ve. WhatsApp sí funcionaba
 * porque abre un Intent externo, ajeno a cuál Activity lo disparó — ver
 * el comentario completo en ShellNav.kt, que es donde vive la
 * corrección real (rastrear cuál Activity está de verdad visible).
 * Aquí solo se usa: `actividadDestino()` en vez de `activity` a secas.
 */
@CapacitorPlugin(name = "NativeSheet")
class NativeSheetPlugin : Plugin() {

    companion object {
        /**
         * El plugin que cargó Capacitor. FichaDirecta (v417) lo usa para
         * abrir la ficha desde Kotlin con LOS MISMOS enlaces a JS
         * (accionCliente, cerradoCliente) que la que abre JS.
         */
        @Volatile var instancia: NativeSheetPlugin? = null

        /**
         * datosFicha → el Bundle de ClienteSheet. Lo usan las dos puertas:
         * lo que llega de JS (call.data) y lo que arma FichaDirecta con la
         * misma forma. Mismas reglas que PluginCall.getString/getBoolean/
         * getInt: un valor que no es del tipo esperado vale lo de omisión.
         *
         * SALVO EL TELÉFONO (v417). Guardado como número en Firebase, JS lo
         * manda como número (`c.telefono || ''`) y getString lo tiraba: la
         * ficha salía sin la fila del teléfono aunque el botón de WhatsApp
         * sí aparecía. Ahora un número se escribe como lo escribe JS.
         * Llamar y WhatsApp no cambian: esos los resuelve JS con su dato.
         */
        fun datosDeLaHoja(d: org.json.JSONObject): android.os.Bundle {
            fun txt(k: String, def: String = ""): String = (d.opt(k) as? String) ?: def
            fun sino(k: String, def: Boolean): Boolean = (d.opt(k) as? Boolean) ?: def
            fun ent(k: String): Int = (d.opt(k) as? Int) ?: 0
            val tel = d.opt("telefono")
            return bundleOf(
                "clienteId" to txt("clienteId"),
                "nombre" to txt("nombre"),
                "telefono" to (if (tel is Number) FichaContrato.texto(tel) else txt("telefono")),
                "domicilio" to txt("domicilio"),
                "estado" to txt("estado"),
                "estadoTexto" to txt("estadoTexto"),
                "cuota" to txt("cuota"),
                "diaPago" to txt("diaPago"),
                "saldoTexto" to txt("saldoTexto"),
                "mostrarWhatsapp" to sino("mostrarWhatsapp", true),
                "mostrarSaldo" to sino("mostrarSaldo", true),
                "mostrarProgreso" to sino("mostrarProgreso", true),
                "pagosHechos" to ent("pagosHechos"),
                "pagosTotal" to ent("pagosTotal"),
                "pagosPct" to ent("pagosPct"),
                "esNoContactable" to sino("esNoContactable", false),
                "zonaOriginal" to txt("zonaOriginal"),
                "puedeCobrar" to sino("puedeCobrar", false),
                "historialJson" to txt("historialJson", "[]"),
                // Campos nuevos de la ficha de tres pestañas — ver el comentario
                // de la clase. Sin valor: su fila no se pinta.
                "numCliente" to txt("numCliente"),
                "zona" to txt("zona"),
                "tipo" to txt("tipo", "convenio"),
                "deudaTotal" to txt("deudaTotal"),
                "inicial" to txt("inicial"),
                "totalAbonado" to txt("totalAbonado"),
                "saldo" to txt("saldo"),
                "fechaInicio" to txt("fechaInicio"),
                "proximoPago" to txt("proximoPago"),
                "semanasAtraso" to ent("semanasAtraso"),
                "montoAtraso" to txt("montoAtraso"),
                "notas" to txt("notas"),
                "pendientesJson" to txt("pendientesJson", "[]"),
            )
        }
    }

    override fun load() {
        super.load()
        instancia = this
        // La ficha directa (v417): Hoy y Cartera la piden por ShellNav al
        // tocar un cliente, para no depender de esta carpeta.
        ShellNav.abrirFichaDirecta = { act, clave -> FichaDirecta.alTocar(act, clave) }
        // v418: el menú del cliente de Cartera, nativo (AccionesFicha).
        ShellNav.abrirMenuCliente = { act, clave, verFicha -> AccionesFicha.menuCliente(act, clave, verFicha) }
        // v419: el atajo convau://nuevo de la app sin WebView (ArranqueNativo).
        ArranqueNativo.abrirNuevoCliente = { act -> FormularioNativo.abrirNuevo(act) }
    }

    /**
     * La Activity donde debe abrirse cualquier hoja nueva. Ver el
     * comentario largo de la clase y el de ShellNav.kt para el porqué.
     */
    /**
     * A qué pantalla se le cuelga una hoja.
     *
     * ═══ EL RESPALDO ERA EL PROBLEMA ═══
     * `?: activity` cae al MainActivity que aloja el puente, y ése está
     * DEBAJO de todas las pantallas nativas y nunca se cierra. Una hoja
     * mostrada ahí queda invisible y permanente.
     *
     * Pasaba en la ventana entre que una Activity se destruye y la
     * siguiente se reanuda: activityVisible() devuelve null un instante,
     * y justo ahí caía al respaldo.
     *
     * Ahora ese respaldo solo se usa si el MainActivity es de verdad lo
     * que se está viendo. Si hay una pantalla nativa encima pero todavía
     * no se ha marcado como visible, se devuelve null y la llamada se
     * rechaza con un mensaje: el gestor vuelve a tocar y ya funciona.
     * Mejor pedir un segundo toque que dejar una ficha fantasma.
     */
    private fun actividadDestino(): Activity? {
        val visible = ShellNav.activityVisible()
        if (visible != null) return visible
        val base = activity ?: return null
        // ¿El MainActivity está de verdad al frente? Si no lo está, no se
        // le cuelga nada.
        return if (!base.isFinishing && !base.isDestroyed && ShellNav.esLaDeArriba(base)) base
               else null
    }


    @PluginMethod
    fun mostrarCliente(call: PluginCall) {
        // El espejo va PRIMERO y aquí, en el hilo de Capacitor: así lee
        // call.data antes de que el principal la use y no le quita nada
        // al hilo que pinta la hoja. Ver EspejoFicha.kt.
        compararFichaEnEspejo(call)
        ShellNav.enPrincipal { mostrarClienteEnPrincipal(call) }
    }

    /**
     * El espejo de la ficha (v417): FichaContrato arma lo mismo que
     * `datosFicha` desde la cartera nativa y se compara SIN USARLO. Nunca
     * lanza: un fallo del espejo se anota y la hoja se abre igual.
     *
     * La hora se toma al llegar la llamada, que es lo más cerca del
     * `new Date()` con el que JS calculó el atraso; la confirmación de
     * los 3 s vuelve a armar con esa misma hora y los datos nuevos.
     */
    private fun compararFichaEnEspejo(call: PluginCall) {
        if (!EspejoFicha.ACTIVO) return
        try {
            val clave = call.getString("clienteId") ?: ""
            val arbolDeJs = EspejoFicha.arbolDeJs(call.data)
            val ahora = System.currentTimeMillis()
            Espejos.comparar("ficha", "Ficha del cliente", arbolDeJs, confirmar = true) {
                EspejoFicha.armarNativo(clave, ahora)
            }
        } catch (t: Throwable) {
            Traza.anota("NativeSheetPlugin.espejoFicha", t)
        }
        // v418: y los pendientes de la ficha, en su propio espejo (FichaCompleta).
        FichaCompleta.compararPendientes(call)
    }

    private fun mostrarClienteEnPrincipal(call: PluginCall) {
        // ═══ LA FICHA DIRECTA (v417): SI YA LA ABRIÓ KOTLIN, SE COMPLETA ═══
        // Si esta llamada contesta a un toque con el que Kotlin ya abrió la
        // ficha, no se abre otra: se completa la que está (o no se hace
        // nada si el gestor ya la cerró o ya tocó a otro). Todo lo demás
        // —sin turno, o si completar no se pudo— sigue el camino de
        // siempre, sin un solo cambio. Ver FichaDirecta.kt y FichaTurnos.kt.
        val directa = FichaDirecta.alLlegarDeJs(call)
        if (directa != null) {
            call.resolve(JSObject().apply { put("fichaDirecta", directa) })
            return
        }

        val act = actividadDestino()
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir la hoja nativa: actividad no compatible.")
            return
        }

        // LA CARRERA CONTRA EL RELOJ DE 1200 MS — ver
        // huboCierreForzadoReciente() en ShellNav.kt. Si lo que se acaba
        // de resolver es el contenedor del WebView Y algo nuestro se
        // cerró hacía apenas un instante, esto casi seguro es ese hueco
        // y no una sesión que de verdad nace en el WebView: mejor
        // rechazar con un mensaje claro que colgar la ficha donde nadie
        // la ve. Toca el cliente otra vez y, para entonces, el hueco ya
        // pasó.
        if (ShellPlugin.esElContenedorDelWebView(act) && ShellNav.huboCierreForzadoReciente()) {
            Traza.anota("ficha.mostrar.rechazada", "MainActivity justo tras un cierre forzado")
            call.reject("La pantalla se cerró justo en ese momento. Toca el cliente otra vez.")
            return
        }

        // CORRECCIÓN de un crash real confirmado en campo (OPPO
        // CPH2791, Android 16): IllegalStateException "Can not
        // perform this action after onSaveInstanceState". Ocurre
        // cuando Android ya guardó el estado de la Activity (por
        // ejemplo, el sistema puso la app en segundo plano) en el
        // instante entre que el gestor tocó el cliente y que esta
        // llamada async del plugin se resolvió — mostrar un
        // BottomSheetDialogFragment en ese momento no es seguro.
        //
        // La solución NO es commitAllowingStateLoss(): confirmado en
        // múltiples fuentes (incluida documentación de Android
        // Developers citada en varios hilos de la comunidad) como
        // mala práctica — oculta el problema en vez de resolverlo,
        // arriesgando pérdida silenciosa de estado. En su lugar, se
        // verifica isStateSaved() ANTES de intentar mostrar nada: si
        // la Activity no está en condiciones seguras, se rechaza la
        // llamada con un mensaje claro y no se muestra la hoja — el
        // gestor puede volver a tocar el cliente, sin que la app se
        // caiga.
        // REINTENTO, como ya hacía mostrarNuevoCliente. `isStateSaved`
        // se pone a true cada vez que la app pasa a segundo plano, o sea
        // CADA VEZ QUE SE VUELVE DE WHATSAPP — que en esta app es todo
        // el rato. Rendirse a la primera convertía eso en "toco el
        // cliente y no abre"; se limpia solo en el siguiente onResume,
        // así que basta con esperar unos milisegundos.
        mostrarClienteIntento(act, call, 0)
    }

    private fun mostrarClienteIntento(act: FragmentActivity, call: PluginCall, intentos: Int) {
        if (act.supportFragmentManager.isStateSaved) {
            if (intentos >= 8) {
                call.reject("No se pudo abrir la ficha: la app estaba guardando su estado en ese instante. Intenta de nuevo.")
                return
            }
            // 60ms y no 200: isStateSaved se limpia en el siguiente
            // onResume, que llega en un cuadro o dos. Doscientos
            // milisegundos por reintento SE NOTAN al abrir una ficha
            // justo al volver de WhatsApp, que es lo más frecuente que
            // hace esta app. Con 60 y hasta 8 intentos el techo total
            // sigue siendo medio segundo, pero el caso normal abre casi
            // al instante.
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
                mostrarClienteIntento(act, call, intentos + 1)
            }, 60)
            return
        }

        val hoja = crearHoja(act, datosDeLaHoja(call.data), call.getString("fotoPersona") ?: "", call.getString("fotoDomicilio") ?: "")

        // SIEMPRE, no solo en el reject de abajo — para saber en QUÉ
        // Activity y QUÉ FragmentManager quedó colgada esta ficha, y
        // poder comparar ese número más tarde contra el que use
        // cerrarCliente() para buscarla.
        Traza.anota(
            "ficha.mostrar",
            "act=${System.identityHashCode(act)}(${act.javaClass.simpleName}) fm=${System.identityHashCode(act.supportFragmentManager)}"
        )
        if (!ShellNav.mostrarUnaSola(act.supportFragmentManager, "clienteSheet", hoja)) {
            call.reject("La ficha no se pudo mostrar. Toca el cliente otra vez.")
            return
        }
        // Prueba directa de que act sigue en uso — ver SALIDA 6 en
        // ShellNav.kt. Sin esto, un cierre diferido armado por la
        // barra de menú (una pestaña tocada sin que su destino llegara
        // a confirmarlo) puede arrancarle la pantalla a esta ficha
        // recién abierta a los 1200 ms.
        ShellNav.avisarEnUso(act)
        call.resolve()
    }

    /**
     * La ficha con sus enlaces a JS. La usan las dos puertas: la de JS
     * (mostrarClienteIntento) y la de Kotlin (abrirDesdeKotlin).
     */
    private fun crearHoja(act: FragmentActivity, datos: android.os.Bundle, fotoPersona: String, fotoDomicilio: String): ClienteSheet {
        val hoja = ClienteSheet.nuevaInstancia(datos)

        // Las fotos NO van en el Bundle de argumentos a propósito: pueden
        // pesar varios cientos de KB en base64, y los argumentos de un
        // Fragment pueden viajar por Binder (con un límite real de ~1MB
        // por transacción) si el sistema llega a recrear la actividad. Se
        // pasan como propiedad directa del objeto, igual que los callbacks
        // de abajo — el mismo trato que ya se le da a onAccion/onCerrar.
        hoja.fotoPersonaBase64 = fotoPersona
        hoja.fotoDomicilioBase64 = fotoDomicilio

        hoja.onAccion = { accion, clienteId, extra ->
            // SIEMPRE se anota, no solo si falla — para poder ver, sin
            // adivinar, si el toque de verdad llegó hasta aquí.
            Traza.anota("ficha.onAccion", "$accion clienteId=$clienteId act=${System.identityHashCode(act)}")
            // v418: llamar, compartir, mapa, no contactable, reactivar,
            // eliminar y cobrar los hace Kotlin si puede (AccionesFicha);
            // si no, el botón viaja a JS como siempre.
            if (!AccionesFicha.intentar(act, accion, clienteId, extra)) emitirAccionCliente(accion, clienteId, extra)
        }
        hoja.onCerrar = {
            // Se anota pero no se molesta al gestor: es un cierre.
            Traza.emitir("cerradoCliente", instanciaViva(), tieneOyentes("cerradoCliente")) {
                notifyListeners("cerradoCliente", JSObject())
            }
        }
        return hoja
    }

    /**
     * La ficha abierta DESDE KOTLIN al tocar un cliente (v417), con los
     * mismos enlaces y el mismo mostrarUnaSola que la de JS: misma
     * etiqueta, así cerrarCliente y descartarHoja la encuentran igual
     * (los arreglos de la v388 y la v393b siguen valiendo tal cual).
     *
     * Se llama en el hilo principal, desde la pantalla que el gestor
     * acaba de tocar. null = no se pudo; FichaDirecta lo deja entonces a
     * JS, que ya recibió el aviso.
     */
    fun abrirDesdeKotlin(act: FragmentActivity, datos: android.os.Bundle): ClienteSheet? {
        if (act.isFinishing || act.isDestroyed || act.supportFragmentManager.isStateSaved) return null
        val hoja = crearHoja(act, datos, "", "")
        Traza.anota(
            "ficha.directa.mostrar",
            "act=${System.identityHashCode(act)}(${act.javaClass.simpleName}) fm=${System.identityHashCode(act.supportFragmentManager)}"
        )
        if (!ShellNav.mostrarUnaSola(act.supportFragmentManager, "clienteSheet", hoja)) return null
        ShellNav.avisarEnUso(act)
        return hoja
    }

    /**
     * TRAER EL WEBVIEW AL FRENTE.
     *
     * POR QUÉ EXISTE — fallo real en campo (v143): el botón "Pendientes"
     * de la ficha emitía su acción, el JS abría su modal, y el gestor
     * solo veía cerrarse la ficha. El modal SÍ se pintaba; lo que pasa es
     * que vive en el WebView de MainActivity, y encima de MainActivity
     * está la Activity nativa desde la que se abrió la ficha (Hoy o
     * Cartera). El modal quedaba tapado, no ausente.
     *
     * Todas las demás acciones de la ficha se salvaban de esto sin que se
     * notara: o abren otra pantalla nativa (editar, WhatsApp), o disparan
     * un intent del sistema (llamar, mapa), o no tienen interfaz
     * (marcar no contactable). "Pendientes" es la primera que necesita
     * que el WebView se vea.
     *
     * FLAG_ACTIVITY_REORDER_TO_FRONT y no un startActivity normal: mueve
     * la instancia que YA existe al frente sin recrearla — el WebView no
     * se recarga y el modal recién pintado sigue ahí. Y no destruye la
     * Activity nativa de abajo, así que el botón atrás devuelve al gestor
     * exactamente a donde estaba, que es lo que espera después de anotar
     * un pendiente y seguir cobrando.
     */
    @PluginMethod
    fun traerAlFrente(call: PluginCall) {
        ShellNav.enPrincipal { traerAlFrenteEnPrincipal(call) }
    }

    private fun traerAlFrenteEnPrincipal(call: PluginCall) {
        val act = activity
        if (act == null) {
            call.reject("No hay Activity para traer al frente.")
            return
        }
        try {
            val intent = Intent(act, act.javaClass)
            intent.addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            act.startActivity(intent)
            call.resolve()
        } catch (e: Throwable) {
            call.reject("No se pudo traer el WebView al frente: ${e.message}")
        }
    }

    @PluginMethod
    fun cerrarCliente(call: PluginCall) {
        ShellNav.enPrincipal { cerrarClienteEnPrincipal(call) }
    }

    private fun cerrarClienteEnPrincipal(call: PluginCall) {
        // Se busca DONDE SEA, no solo en la actividad de destino. La
        // ficha se abre desde Hoy, desde Cartera y desde el buscador, y
        // buscarla en una sola dejaba abiertas las demás.
        val act = actividadDestino()
        val fm = (act as? FragmentActivity)?.supportFragmentManager
        // SIEMPRE, para poder comparar estos números contra los que
        // dejó anotados ficha.mostrar — si no coinciden, ya no hay que
        // adivinar POR QUÉ no la encontró.
        Traza.anota(
            "ficha.cerrar.buscando",
            "act=${act?.let{System.identityHashCode(it)}}(${act?.javaClass?.simpleName}) fm=${fm?.let{System.identityHashCode(it)}}"
        )
        val cerrada = ShellNav.descartarHoja("clienteSheet", fm)
        Traza.anota("ficha.cerrar.resultado", "cerrada=$cerrada")
        // SE CONTESTA LA VERDAD, no un resolve() ciego. Antes esto
        // resolvía siempre, aunque descartarHoja no hubiera encontrado
        // nada — así que si por lo que sea no la encontraba, JS se
        // enteraba igual de "listo" y seguía adelante a abrir la
        // siguiente pantalla ENCIMA de la ficha que seguía viva. Con
        // "cerrada" JS puede decidir no seguir en vez de apilar sobre
        // un cierre que nunca pasó.
        call.resolve(JSObject().apply { put("cerrada", cerrada) })
    }

    /**
     * Segunda pieza del piloto: formulario de "Nuevo cliente" (solo la
     * parte de datos/condiciones/zona/notas — ver el comentario en
     * NuevoClienteSheet.kt sobre por qué ubicación/fotos/escaneo se quedan
     * en el HTML de siempre).
     *
     * Evento "continuarNuevoCliente" — { num, nombre, telefono, tipo,
     *   deuda, inicial, npagos, cuota, fecha, diaPago, zona, notas }
     * Evento "cancelarNuevoCliente" — la hoja se cerró sin continuar.
     */
    @PluginMethod
    fun mostrarNuevoCliente(call: PluginCall) {
        ShellNav.enPrincipal { mostrarNuevoClienteEnPrincipal(call) }
    }

    private fun mostrarNuevoClienteEnPrincipal(call: PluginCall) {
        val act = actividadDestino()
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir el formulario nativo: actividad no compatible.")
            return
        }

        // MISMO GUARDIA QUE mostrarCliente() — ver huboCierreForzadoReciente()
        // en ShellNav.kt. Se le había puesto solo a la ficha; "Nuevo
        // cliente" pasa por la misma carrera contra el reloj de 1200ms
        // y se le había quedado sin esto (reportado en campo 18-sep-2026:
        // "mismo problema, en todas las ventanas al abrir clientes").
        if (ShellPlugin.esElContenedorDelWebView(act) && ShellNav.huboCierreForzadoReciente()) {
            Traza.anota("nuevoCliente.mostrar.rechazada", "MainActivity justo tras un cierre forzado")
            call.reject("La pantalla se cerró justo en ese momento. Toca Nuevo otra vez.")
            return
        }

        mostrarNuevoClienteIntento(act, call, 0)
    }

    // CONFIRMADO como causa real de un bug reportado en campo, con
    // capturas de pantalla: tocar "Nuevo" desde Cartera o Ajustes a
    // veces no abría nada — dejaba ver lo que hubiera debajo en el
    // WebView (en un caso real, un dashboard viejo atorado en
    // "Cargando"). Causa: ShellNav.kt cierra la Activity actual
    // (activity.finish()) en el MISMO toque que le pide a JS abrir
    // esta hoja. Ese cierre dispara una transición de Android real —
    // la que revela el WebView de vuelta — y el supportFragmentManager
    // del contenedor puede quedar en isStateSaved=true un instante
    // mientras esa transición termina. Si mostrarNuevoCliente() llegaba
    // justo en ese instante (lo normal: JS recibe el evento y llama de
    // inmediato), el guard de abajo rechazaba la apertura — y
    // window.abrirNuevoCliente() nunca revisaba ese rechazo, así que no
    // pasaba nada visible. Tocar "Nuevo" una segunda vez funcionaba
    // porque para entonces la transición ya había terminado.
    //
    // El guard en sí SIGUE SIENDO CORRECTO — mismo crash real que ya se
    // documentó en mostrarCliente() si se ignora isStateSaved por
    // completo. La corrección no es quitarlo, es no rendirse en el
    // primer intento: isStateSaved es TRANSITORIO por su propia
    // naturaleza (se resuelve solo en cuanto la transición termina),
    // así que un reintento breve es la solución correcta y no una
    // apuesta — a diferencia de adivinar un retraso fijo ANTES de
    // intentar, que fallaría igual en un dispositivo más lento y sería
    // trabajo de más en uno rápido.
    //
    // TOPE DE 5 INTENTOS (~1 s en total): sin tope, un isStateSaved que
    // por cualquier otro motivo nunca se resuelve dejaría esto
    // reintentando en silencio para siempre. Con tope, se rinde y
    // rechaza con un mensaje real — igual que antes de esta
    // corrección — en vez de encadenarse indefinidamente.
    private fun mostrarNuevoClienteIntento(act: FragmentActivity, call: PluginCall, intentos: Int) {
        if (act.supportFragmentManager.isStateSaved) {
            if (intentos >= 8) {
                call.reject("No se pudo abrir el formulario: la app estaba guardando su estado en ese instante. Intenta de nuevo.")
                return
            }
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
                mostrarNuevoClienteIntento(act, call, intentos + 1)
            }, 60)
            return
        }

        val hoja = NuevoClienteSheet()
        hoja.zonasJson = call.getString("zonasJson") ?: "[]"
        // Sin esto, TODA la lógica de GPS/fotos/escaneo de NuevoClienteSheet
        // quedaría inútil en silencio: evaluateJavascript sobre un webView
        // null no truena, simplemente no hace nada. Mismo patrón exacto que
        // LoginSheetPlugin ya usa para pasar el WebView de la app.
        hoja.webView = bridge?.getWebView()

        hoja.onContinuar = { datos ->
            val data = JSObject()
            for ((llave, valor) in datos) data.put(llave, valor)
            // Antes esto emitía a ciegas: si JS no escuchaba ese evento,
            // el botón simplemente no hacía nada y nadie se enteraba.
            val estado3 = Traza.emitir("continuarNuevoCliente", instanciaViva(), tieneOyentes("continuarNuevoCliente")) {
                notifyListeners("continuarNuevoCliente", data)
            }
            if (estado3 != Traza.ENVIADO) {
                Traza.avisa("continuarNuevoCliente", "Los datos del cliente nuevo no llegaron. " + Traza.explicar(estado3))
            }
        }
        hoja.onCancelar = {
            // Se anota pero no se molesta al gestor: es un cierre.
            Traza.emitir("cancelarNuevoCliente", instanciaViva(), tieneOyentes("cancelarNuevoCliente")) {
                notifyListeners("cancelarNuevoCliente", JSObject())
            }
        }

        if (!ShellNav.mostrarUnaSola(act.supportFragmentManager, "nuevoClienteSheet", hoja)) {
            call.reject("El formulario no se pudo mostrar. Inténtalo otra vez.")
            return
        }
        // Prueba directa de que act sigue en uso — ver SALIDA 6 en
        // ShellNav.kt y el mismo llamado en mostrarCliente(). Sin esto
        // un cierre diferido armado por la barra de menú puede
        // arrancarle la pantalla a este formulario recién abierto.
        ShellNav.avisarEnUso(act)
        call.resolve()
    }

    /**
     * Tercera pieza del piloto: formulario de "Editar cliente" (datos,
     * condiciones, zona, domicilio como texto y notas — ver el comentario
     * en EditarClienteSheet.kt sobre por qué mapa/GPS y fotos se resuelven
     * destapando el formulario HTML ya precargado en vez de duplicarlos).
     *
     * Evento "guardarEdicionCliente" — { clienteId, nombre, telefono, tipo,
     *   deuda, inicial, npagos, cuota, fecha, diaPago, zona, domicilio, notas }
     * Evento "masOpcionesEdicion" — { clienteId } — el gestor quiere tocar
     *   ubicación en mapa o fotos.
     * Evento "cancelarEdicionCliente" — la hoja se cerró sin guardar.
     */
    @PluginMethod
    fun mostrarEditarCliente(call: PluginCall) {
        ShellNav.enPrincipal { mostrarEditarClienteEnPrincipal(call) }
    }

    private fun mostrarEditarClienteEnPrincipal(call: PluginCall) {
        val act = actividadDestino()
        if (act !is FragmentActivity) {
            call.reject("No se pudo abrir el editor nativo: actividad no compatible.")
            return
        }

        // Misma corrección que mostrarCliente() — ver el comentario
        // completo ahí sobre el crash real confirmado en campo.
        if (act.supportFragmentManager.isStateSaved) {
            call.reject("No se pudo abrir el editor: la app estaba guardando su estado en ese instante. Intenta de nuevo.")
            return
        }

        // MISMO GUARDIA QUE mostrarCliente() — ver huboCierreForzadoReciente()
        // en ShellNav.kt. Editar pasaba por la misma carrera contra el
        // reloj de 1200ms sin este aviso.
        if (ShellPlugin.esElContenedorDelWebView(act) && ShellNav.huboCierreForzadoReciente()) {
            Traza.anota("editarCliente.mostrar.rechazada", "MainActivity justo tras un cierre forzado")
            call.reject("La pantalla se cerró justo en ese momento. Toca Editar otra vez.")
            return
        }

        val datos = bundleOf(
            "clienteId" to (call.getString("clienteId") ?: ""),
            "nombre" to (call.getString("nombre") ?: ""),
            "telefono" to (call.getString("telefono") ?: ""),
            "tipo" to (call.getString("tipo") ?: "convenio"),
            "deuda" to (call.getString("deuda") ?: ""),
            "inicial" to (call.getString("inicial") ?: "0"),
            "npagos" to (call.getString("npagos") ?: ""),
            "cuota" to (call.getString("cuota") ?: ""),
            "fecha" to (call.getString("fecha") ?: ""),
            "diaPago" to (call.getString("diaPago") ?: "Lunes"),
            "zona" to (call.getString("zona") ?: ""),
            "domicilio" to (call.getString("domicilio") ?: ""),
            "notas" to (call.getString("notas") ?: ""),
            "zonasJson" to (call.getString("zonasJson") ?: "[]"),
        )

        val hoja = EditarClienteSheet.nuevaInstancia(datos)

        hoja.onGuardar = { campos ->
            val data = JSObject()
            for ((llave, valor) in campos) data.put(llave, valor)
            // Antes esto emitía a ciegas: si JS no escuchaba ese evento,
            // el botón simplemente no hacía nada y nadie se enteraba.
            val estado5 = Traza.emitir("guardarEdicionCliente", instanciaViva(), tieneOyentes("guardarEdicionCliente")) {
                notifyListeners("guardarEdicionCliente", data)
            }
            if (estado5 != Traza.ENVIADO) {
                Traza.avisa("guardarEdicionCliente", "Los cambios no llegaron. " + Traza.explicar(estado5))
            }
        }
        hoja.onMasOpciones = { clienteId ->
            val data = JSObject()
            data.put("clienteId", clienteId)
            // Antes esto emitía a ciegas: si JS no escuchaba ese evento,
            // el botón simplemente no hacía nada y nadie se enteraba.
            val estado6 = Traza.emitir("masOpcionesEdicion", instanciaViva(), tieneOyentes("masOpcionesEdicion")) {
                notifyListeners("masOpcionesEdicion", data)
            }
            if (estado6 != Traza.ENVIADO) {
                Traza.avisa("masOpcionesEdicion", "Esa opción no llegó. " + Traza.explicar(estado6))
            }
        }
        hoja.onCancelar = {
            // Se anota pero no se molesta al gestor: es un cierre.
            Traza.emitir("cancelarEdicionCliente", instanciaViva(), tieneOyentes("cancelarEdicionCliente")) {
                notifyListeners("cancelarEdicionCliente", JSObject())
            }
        }

        if (!ShellNav.mostrarUnaSola(act.supportFragmentManager, "editarClienteSheet", hoja)) {
            call.reject("La pantalla de edición no se pudo mostrar. Inténtalo otra vez.")
            return
        }
        // Prueba directa de que act sigue en uso — ver SALIDA 6 en
        // ShellNav.kt y el mismo llamado en mostrarCliente().
        ShellNav.avisarEnUso(act)
        call.resolve()
    }

    /**
     * Cuarta pieza del piloto: confirmación de "posible duplicado" al
     * guardar un cliente nuevo — antes vivía en el modal HTML #dup-body.
     * Es un diálogo de sistema (AlertDialog), no una hoja inferior: es una
     * decisión puntual de sí/no, no un formulario, así que no necesita su
     * propio Fragment ni layout de hoja completa.
     *
     * Evento "confirmarDuplicado" — el gestor eligió "Registrar de todas
     *   formas". Si cancela, el diálogo simplemente se cierra: no hace
     *   falta avisarle a JS (igual que el modal HTML de siempre).
     */
    @PluginMethod
    fun mostrarDuplicados(call: PluginCall) {
        ShellNav.enPrincipal { mostrarDuplicadosEnPrincipal(call) }
    }

    private fun mostrarDuplicadosEnPrincipal(call: PluginCall) {
        val act = actividadDestino()
        if (act !is FragmentActivity) {
            call.reject("No se pudo mostrar el aviso de duplicados: actividad no compatible.")
            return
        }

        val dups = try { JSONArray(call.getString("dupsJson") ?: "[]") } catch (e: Exception) { JSONArray() }

        val vista = LayoutInflater.from(act).inflate(R.layout.dialogo_duplicados, null)
        val tvDescripcion = vista.findViewById<TextView>(R.id.dupDescripcion)
        val lista = vista.findViewById<LinearLayout>(R.id.dupLista)

        val n = dups.length()
        tvDescripcion.text = if (n > 1) "Ya existen $n clientes parecidos:" else "Ya existe $n cliente parecido:"

        val density = act.resources.displayMetrics.density
        for (i in 0 until n) {
            val o = dups.optJSONObject(i) ?: continue
            lista.addView(filaDuplicado(
                act,
                o.optString("nombre", ""),
                o.optString("telefono", ""),
                o.optString("zona", ""),
                o.optString("numCliente", ""),
                density
            ))
        }

        AlertDialog.Builder(act)
            .setView(vista)
            .setPositiveButton("Registrar de todas formas") { _, _ ->
                // Antes esto emitía a ciegas: si JS no escuchaba ese evento,
                // el botón simplemente no hacía nada y nadie se enteraba.
                val estado8 = Traza.emitir("confirmarDuplicado", instanciaViva(), tieneOyentes("confirmarDuplicado")) {
                    notifyListeners("confirmarDuplicado", JSObject())
                }
                if (estado8 != Traza.ENVIADO) {
                    Traza.avisa("confirmarDuplicado", "La confirmación no llegó. " + Traza.explicar(estado8))
                }
            }
            .setNegativeButton("Cancelar", null)
            .show()
        call.resolve()
    }

    /** Una tarjeta por cliente parecido — mismo fondo ns_bg_info que ya usan las hojas. */
    private fun filaDuplicado(act: FragmentActivity, nombre: String, telefono: String, zona: String, numCliente: String, density: Float): LinearLayout {
        val cont = LinearLayout(act)
        cont.orientation = LinearLayout.VERTICAL
        cont.setBackgroundResource(R.drawable.ns_bg_info)
        val pad = (12 * density).toInt()
        cont.setPadding(pad, pad, pad, pad)
        val lp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        lp.bottomMargin = (8 * density).toInt()
        cont.layoutParams = lp

        val tvNombre = TextView(act)
        tvNombre.text = nombre
        tvNombre.setTextColor(Color.parseColor("#F5F3EF"))
        tvNombre.setTypeface(null, Typeface.BOLD)
        tvNombre.textSize = 14f

        val tvSub = TextView(act)
        tvSub.text = "📞 ${telefono.ifBlank { "—" }} · ${zona.ifBlank { "Sin zona" }} · #$numCliente"
        tvSub.setTextColor(Color.parseColor("#8A93A0"))
        tvSub.textSize = 12f
        val lpSub = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        lpSub.topMargin = (2 * density).toInt()
        tvSub.layoutParams = lpSub

        cont.addView(tvNombre)
        cont.addView(tvSub)
        return cont
    }

    /**
     * 'accionCliente' a JS: el botón que Kotlin no hace (y, desde la
     * v418, las opciones del menú de Cartera que siguen en JS).
     */
    fun emitirAccionCliente(accion: String, clienteId: String, extra: Map<String, String>) {
        val data = JSObject()
        data.put("accion", accion)
        data.put("clienteId", clienteId)
        for ((llave, valor) in extra) data.put(llave, valor)
        // Antes esto emitía a ciegas: si JS no escuchaba ese evento,
        // el botón simplemente no hacía nada y nadie se enteraba.
        val estado1 = Traza.emitir("accionCliente", instanciaViva(), tieneOyentes("accionCliente")) {
            notifyListeners("accionCliente", data)
        }
        if (estado1 != Traza.ENVIADO) {
            Traza.avisa("accionCliente", "La acción del cliente no llegó. " + Traza.explicar(estado1))
        }
    }

    /**
     * v419: el mismo 'accionCliente' pero CALLADO — para lo que Kotlin ya
     * hizo y JS solo tiene que saber (hoy: «Pendientes», que abre
     * PendientesDirectos). Sin JS no se avisa al gestor: no le falta nada.
     */
    fun avisarJsCallado(accion: String, clienteId: String) {
        val data = JSObject()
        data.put("accion", accion)
        data.put("clienteId", clienteId)
        data.put("yaAbierto", true)
        Traza.emitir("accionCliente", instanciaViva(), tieneOyentes("accionCliente")) {
            notifyListeners("accionCliente", data)
        }
    }

    // ═══ v418 · LA FICHA SIN JS (bloque propio) ═══

    /**
     * 'escrituraFicha' a JS: una escritura que hizo Kotlin sin pasar por
     * JS (AccionesFicha), para que JS la aplique en su memoria. Callado a
     * propósito: si JS aún no escucha, se entera por el eco del servidor.
     */
    fun emitirEscrituraFicha(datos: JSObject) {
        Traza.emitir("escrituraFicha", instanciaViva(), tieneOyentes("escrituraFicha")) {
            notifyListeners("escrituraFicha", datos)
        }
    }

    /**
     * olvidarFotoFicha({clienteId}) — JS acaba de guardar o borrar las
     * fotos de ese cliente (window._fotoFichaOlvidar): la memoria de
     * fotos de Kotlin se olvida de él, como la de JS.
     */
    @PluginMethod
    fun olvidarFotoFicha(call: PluginCall) {
        val clave = call.getString("clienteId") ?: ""
        ShellNav.enPrincipal {
            if (clave.isNotBlank()) FichaCompleta.olvidarFoto(clave)
            call.resolve()
        }
    }
    // ═══ fin del bloque v418 ═══

    /**
     * v419: el WebView del puente, para la hoja de Nuevo cliente que abre
     * Kotlin (FormularioNativo): el escaneo todavía lee la foto con el
     * análisis de JS. bridge es protegido; esto lo deja usable desde fuera.
     */
    fun webViewDelPuente(): android.webkit.WebView? = bridge?.webView

    /** hasListeners() es protegido: esto lo deja usable desde Traza. */
    fun tieneOyentes(evento: String): Boolean = hasListeners(evento)

    /** Si el puente sigue vivo. */
    private fun instanciaViva(): Boolean = bridge != null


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
