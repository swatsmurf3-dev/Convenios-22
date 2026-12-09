package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * RecorridoPax — el Bluebird revisa las campañas solo (v543, Gala.REVISAR_CAMPANAS)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (4-dic): «Hazlo automático». Paso 2 de PLAN-GALA.md §67. El celular
 * manda un cliente a la vez (RevisionCampanas) y el lector del Bluebird
 * (RecorridoBluebird, en LectorBanco) lo abre en la app del banco hasta la
 * oferta, lee cada pantalla y regresa a «Búsqueda de clientes». Aquí se decide
 * TODO lo del recorrido: qué pantalla es, qué se toca, cuándo se espera, cuándo
 * se regresa y cuándo se detiene. Allá solo se aplana la pantalla (Vista) y se
 * hace lo que dice decidir().
 *
 *   lecturaPax/revisar    {id, c (el cliente), n (los dígitos), ms}: lo escribe el
 *                         celular, en la misma escritura que la sesión de lectura.
 *   lecturaPax/revisado   {id, fin, esp, paso, m, ms}: lo escribe el Bluebird al
 *                         terminar con ese cliente.
 *
 * LAS PANTALLAS (grabación del 4-dic, app del banco 5088) se reconocen por el id
 * de sus vistas y por su texto, nunca por su posición: Búsqueda de clientes
 * (#tvBusqueda, resultados #cvInfoCliente con #tvCU «CU: 1-1-8624-84952 », sin
 * ceros), «Consultando información» y «Calculando la oferta» (se espera), los
 * avisos de bloqueo y de «No se encontro información» (#button1 «ACEPTAR»), «no
 * pertenece a tu portafolio» (#btnNegative «Cancelar»), «Campaña especial»
 * (#btnCancelar «Ir a pago sugerido»), «Plan de pago» (ya tiene un plan), Pago
 * sugerido y Pago requerido (#tvSiguienteOpcion), Pago de otra cantidad («Planes
 * de pago N disponibles»), la lista de planes (#clOpcionPlan, #btnContinuar), la
 * explicación del atraso y la oferta (#tvInicialValor).
 *
 * LO ÚNICO QUE SE TOCA (permitido(): la pantalla, el id y el texto, los tres):
 * el resultado con su C.U., #tvSiguienteOpcion en Pago sugerido, Pago requerido y
 * Pago de otra cantidad (con 1 o más planes; v552: también con 0), #clOpcionPlan,
 * «Continuar» en la lista y en el atraso, «ACEPTAR» de los dos avisos, «Cancelar» de
 * «no pertenece» (v552: y del aviso de que no tiene planes) e «Ir a pago sugerido».
 * Y el «atrás» de Android, solo en las pantallas del recorrido y nunca en
 * «Búsqueda de clientes». Nada que diga cobrar, formalizar,
 * calcular, liquidar, «Siguiente opción», «Conocer el descuento» ni «Reintentar»
 * (PROHIBIDAS), aunque el id coincida. Nunca una caja de texto ni la contraseña
 * (esCaja: v544, los botones de la PAX también se anuncian «editables»).
 *
 * SE DETIENE SIN TOCAR NADA MÁS si sale una pantalla que no es la que sigue (por
 * ESTABLE_MS), si una no llega en PANTALLA_MS (tras tocar, se toca otra vez una
 * sola vez a los REINTENTO_MS), si pide la contraseña (nunca la escribe) o si no
 * puede regresar en MAX_ATRAS «atrás». Cada mensaje dice el paso y la pantalla.
 *
 * v544 · LO QUE FALLABA (Angel, 4-dic: «Falla a veces», con la grabación del lector
 * v543): Android da «editables» los botones de la PAX (#btnContinuar, #btnCancelar,
 * #btnNegative…, con la clase Button), y la v543 no tocaba nada editable: se
 * detenía en «Planes de pago» con todo cliente que tenía planes. Ahora lo que no
 * se toca es la caja de texto de verdad (esCaja: editable y sin clase de botón).
 * Y el aviso «Debes capturar un CU válido» (salió al buscar otra vez al mismo
 * cliente: PaxBluebird.aEscribir) tiene nombre y su mensaje (CU_INVALIDO).
 *
 * v545 · EL AVISO «NO PUEDES RECIBIR ABONOS» SE REINTENTA AHÍ MISMO (Angel, 4-dic: «si
 * aparece el anuncio… que reintente unas 4 veces»): como él, «ACEPTAR», una pausa de
 * PAUSA_OTRA_VEZ_MS en «Búsqueda de clientes» y otra vez su resultado (paso OTRA_VEZ),
 * hasta REINTENTOS_BLOQUEO veces; si sigue, «bloqueado» con cuántas veces lo intentó.
 * Si en un reintento sale «no pertenece a tu portafolio», es eso. REINTENTOS_BLOQUEO = 0
 * es el camino de la v544 (bloqueado al primer aviso).
 *
 * v546 · LO QUE LA DETENÍA CON EL LECTOR v545 (grabación del 4-dic, app del banco 5090): cuatro
 * pantallas que no conocía.
 *  · «Pago Comprometido» (#tvMainTitle; el cliente tiene un compromiso de pago): sale en lugar de
 *    Pago sugerido. Como Angel, se toca «Pago sugerido Cobra $…» (#tvPagoSugerido) y sigue como
 *    siempre; nunca «Cobrar» ni «Pago para liquidar». De regreso, «atrás» también ahí.
 *  · El aviso «No se cuenta con cobertura para realizar la operación» al abrirlo: como el de abonos,
 *    «ACEPTAR» y otra vez su resultado, con los mismos REINTENTOS_BLOQUEO. Si sigue, regresa a
 *    «Búsqueda de clientes» y se detiene con lo que dijo la PAX (sin cobertura, el que sigue tampoco
 *    abriría).
 *  · El aviso «El pago semanal debe de estar dentro del rango permitido» al calcular la oferta (las 4
 *    veces que se le pidió a un cliente): «ACEPTAR», de regreso (por la oferta vacía: OFERTA_VACIA) y
 *    termina «sin oferta» (Fin.SIN_OFERTA) con lo que dijo la PAX; la vuelta sigue con el siguiente.
 *  · El aviso «No se puedieron consultar los plazos para el plan» al calcular la oferta: como Angel,
 *    «ACEPTAR» y otra vez «Continuar» en la explicación del atraso, hasta REINTENTOS_BLOQUEO veces; si
 *    sigue, regresa y se detiene con lo que dijo la PAX.
 * Lo que se toca sigue siendo una lista cerrada: #tvPagoSugerido en «Pago Comprometido» y «ACEPTAR»
 * de esos tres avisos.
 *
 * v552 · LO QUE PIDIÓ ANGEL (9-dic): «si dice 0 campañas necesito que aún así presione el botón, si sale un
 * anuncio que diga que el cliente ya no forma parte de mi cartera necesito que lo borre mi app… y si su
 * atraso es 0 que no vaya hasta planes, que siga con el próximo cliente».
 *  · «Planes de pago 0 disponibles» también se toca (TOCAR_CERO_PLANES), después de leer la pantalla
 *    (con 0, ya es «sin campaña»). Lo que salga: «no pertenece a tu portafolio» (así salió el 4-dic la vez
 *    que Angel lo tocó): «Cancelar» y «no pertenece», y el celular lo borra de la cartera
 *    (RevisionCampanas.BORRAR_NO_PORTAFOLIO); el aviso «no tiene planes de pago disponibles»
 *    (SIN_PLANES_AVISO, el mismo diálogo): «Cancelar» y «sin campaña»; la lista de planes: sigue como
 *    siempre; o nada (tocó dos veces y la PAX siguió igual): «sin campaña», de regreso.
 *  · En Pago sugerido, con «Atraso $0» (#tvAtraso) no se abren sus planes (AL_CORRIENTE_SIN_PLANES): se
 *    lee la pantalla (sus cifras se guardan en el cliente) y de regreso, con Fin.AL_CORRIENTE.
 * Lo que se toca sigue siendo una lista cerrada: #tvSiguienteOpcion con 0 planes y «Cancelar» del aviso de
 * «no tiene planes». «Reintentar», nunca.
 *
 * v553 · LO QUE LA TRABABA CON EL LECTOR v552 (Angel, 9-dic: «No funciona, se traba», con la grabación del 8-dic, app
 * del banco 5090): «Planes de pago» con la lista vacía (#rvOpcionesPlanes sin ningún #clOpcionPlan y «Continuar»
 * apagado) era una pantalla que no conocía, y se detenía en ella. La PAX la abre de dos formas: tras tocar «Planes de
 * pago 0 disponibles» sin ningún aviso (1 de 15 veces en la grabación; se quedó así 20 s), y al cerrar con «Cancelar»
 * cualquiera de los dos avisos (6 de las 14 veces con aviso). Ahora tiene nombre (PLANES_VACIA, RECONOCER_PLANES_VACIA):
 * tras tocar el 0, si se queda ESTABLE_MS (la lista o un aviso pueden llegar tarde), es «sin campaña» y de regreso; de
 * regreso, «atrás» también ahí. Con 1 o más planes y la lista vacía se sigue deteniendo (la PAX dijo que tenía): ahora
 * con su nombre. En ella no se toca nada.
 *
 * v555 · LO QUE LA DETENÍA (Angel, 9-dic: «Hay más pantallas que no detecta y hace que se detenga, por ejemplo la que dice
 * el cliente tiene diferentes días de pago en sus pedidos», con la grabación del 4 al 8-dic, app del banco 5090). Al tocar
 * «Planes de pago N disponibles», la PAX contesta con el diálogo de «no pertenece» (#tvTitle «Atención», #tvMsg, «Cancelar»
 * y «Reintentar») y otros mensajes: el 7-dic, «Durante el día se recibieron abonos del cliente…» la detuvo más de 3 minutos.
 * El de los días de pago no está en la grabación (el archivo llega al 8-dic); por su texto, es otro aviso de ese diálogo.
 *  · Un aviso de ese diálogo sin nombre propio (AVISO, CERRAR_AVISOS), en cualquier paso: «Cancelar», de regreso y termina
 *    «sin oferta» con lo que dijo la PAX; la vuelta sigue con el siguiente. Recién tocado «Planes de pago 0 disponibles», es
 *    «sin campaña» (como el aviso de que no tiene planes y la lista vacía). «Reintentar», nunca.
 *  · «No tienes conexión a internet» (#tvTitle y solo «Entendido»): se quita sola cuando la PAX abre los planes que descargó
 *    (de 1 a 23 s en la grabación; nadie la tocó). Se espera como «Consultando información» (ESPERAR_SIN_INTERNET). No se toca.
 *  · Una pantalla que no conoce, si trae el mensaje de un aviso, se nombra con él (nombre(): «el aviso «…»»): así el gestor
 *    sabe qué dijo la PAX sin ir al Bluebird.
 * Lo que se toca sigue siendo una lista cerrada: «Cancelar» de esos avisos, como el de «no pertenece».
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba RecorridoPaxTest con los ids y textos
 * de la grabación escritos a mano, sin datos de clientes. Ningún texto sale
 * vacío (CLAUDE.md §8).
 */
object RecorridoPax {

    const val PEDIDO = "revisar"
    const val RESPUESTA = "revisado"

    /**
     * Desde qué versión el lector del Bluebird sabe hacer el recorrido (LecturaPax.BUILD_LECTOR). v544: con
     * un lector v543 la revisión se detenía con todo cliente con planes; el celular pide el APK nuevo. v545:
     * los reintentos del aviso «no puedes recibir abonos» van en el Bluebird (el celular ya no lo deja para el
     * final de la vuelta): con un lector v544 no se reintentaría. v546: un lector v545 se detiene en «Pago
     * Comprometido» y en los avisos de cobertura, de rango y de plazos. v552: un lector v551 no toca
     * «Planes de pago 0 disponibles» y abre los planes de los que tienen el atraso en $0. v553: un lector v552 se
     * detiene en «Planes de pago» vacía (tras tocar el 0, o al cerrar el aviso con «Cancelar»). v555: un lector v553
     * se detiene en los avisos con «Cancelar» que no conoce (abonos del día…) y en «No tienes conexión a internet».
     */
    const val DESDE_VERSION = 555

    /**
     * v552 · Interruptor (Angel, 9-dic: «si dice 0 campañas necesito que aún así presione el botón»): true = con
     * «Planes de pago 0 disponibles» se lee la pantalla y se toca el renglón; lo que sale lo dice (actuar). false =
     * la v546: con 0 se lee y se regresa sin tocar.
     */
    const val TOCAR_CERO_PLANES = true

    /**
     * v552 · Interruptor (Angel, 9-dic: «si su atraso es 0 que no vaya hasta planes, que siga con el próximo
     * cliente»): true = en Pago sugerido, con «Atraso $0» se lee y se regresa (Fin.AL_CORRIENTE). false = la v546:
     * sigue hasta los planes como todos.
     */
    const val AL_CORRIENTE_SIN_PLANES = true

    /**
     * v553 · Interruptor (Angel, 9-dic: «No funciona, se traba»): true = «Planes de pago» con la lista vacía se reconoce
     * (PLANES_VACIA): tras tocar «Planes de pago 0 disponibles» es «sin campaña» y de regreso se le da «atrás». false = la
     * v552: es una pantalla que no conoce y ahí se detiene.
     */
    const val RECONOCER_PLANES_VACIA = true

    /**
     * v555 · Interruptor (Angel, 9-dic: «Hay más pantallas que no detecta y hace que se detenga»): true = un aviso del diálogo
     * de «no pertenece» (#tvMsg y «Cancelar») con otro mensaje se cierra con «Cancelar» y termina «sin oferta» con lo que
     * dijo la PAX (AVISO; tras tocar el 0, «sin campaña»); la vuelta sigue. false = la v553: es una pantalla que no conoce y
     * ahí se detiene.
     */
    const val CERRAR_AVISOS = true

    /**
     * v555 · Interruptor: true = «No tienes conexión a internet» se espera como «Consultando información» (se quita sola al
     * abrir los planes descargados). false = la v553: es una pantalla que no conoce y ahí se detiene.
     */
    const val ESPERAR_SIN_INTERNET = true

    /** Un pedido más viejo que esto contra el último latido del lector ya no se atiende (como PaxBluebird). */
    const val VIGENCIA_MS = 60_000L

    /** Lo más que se espera a que llegue la pantalla que sigue (sin contar «Consultando información»). */
    const val PANTALLA_MS = 15_000L

    /** Si tras tocar la pantalla no cambia, se toca otra vez a los tantos (una sola vez). */
    const val REINTENTO_MS = 6_000L

    /** Lo más que se espera en «Consultando información» o «Calculando la oferta». */
    const val CONSULTA_MS = 45_000L

    /** Una pantalla que no es la que sigue tiene que quedarse esto antes de detenerse (puede ir de paso). */
    const val ESTABLE_MS = 1_500L

    /** Lo que tiene que quedarse quieta una pantalla para tocarla (la que se está armando, no). */
    const val QUIETA_MS = 400L

    /** Tras darle buscar, lo que se espera antes de mirar los resultados si la lista no cambió. */
    const val VER_BUSQUEDA_MS = 1_800L

    /** Entre elegir el plan y tocar «Continuar». */
    const val PAUSA_PLAN_MS = 700L

    /**
     * v545 · Con el aviso «no puedes recibir abonos», cuántas veces más se abre al cliente (Angel, 4-dic: «que
     * reintente unas 4 veces»). 0 = la v544: bloqueado al primer aviso. v546: el aviso de cobertura cuenta en
     * los mismos (son intentos de abrirlo), y el de plazos se reintenta otras tantas veces, aparte.
     */
    const val REINTENTOS_BLOQUEO = 4

    /** v545 · Tras «ACEPTAR» de ese aviso, lo que se espera en «Búsqueda de clientes» antes de tocar su resultado otra vez (Angel lo tocaba 1 o 2 s después). */
    const val PAUSA_OTRA_VEZ_MS = 1_000L

    /** La oferta se da por leída cuando trae su «Inicial» o pasado esto. */
    const val OFERTA_MS = 4_000L

    /** Los «atrás» de Android para volver a «Búsqueda de clientes», como mucho. */
    const val MAX_ATRAS = 8

    /** Cada cuánto se mira la pantalla mientras dura el recorrido. */
    const val TICK_MS = 300L

    /** Lo que nunca se toca aunque el id coincida (con el texto normalizado del nodo y sus hijos). */
    val PROHIBIDAS = listOf(
        "cobrar", "formalizar", "calcular", "liquidar", "siguiente opcion", "conocer el descuento", "reintentar",
    )

    // ── La pantalla, aplanada ────────────────────────────────────────

    /**
     * Un nodo de la pantalla, en preorden (el padre antes que sus hijos; `padre` = -1 en la raíz):
     * su id corto (lo de después de «:id/»), su texto (o su descripción si no trae), cómo se comporta
     * y (v544) su clase, como la da Android («android.widget.Button», «android.widget.EditText»…).
     */
    data class Vista(
        val id: String,
        val texto: String,
        val padre: Int,
        val tocable: Boolean = false,
        val activo: Boolean = true,
        val editable: Boolean = false,
        val contrasena: Boolean = false,
        val clase: String = "",
    )

    /**
     * ¿Es una caja de texto? v544: Android da «editables» los botones de la PAX (#btnContinuar, #btnCancelar,
     * #btnNegative…: clase Button), así que editable no basta. Caja es lo editable que no es un botón; sin
     * clase no se sabe qué es, y se toma por caja.
     */
    fun esCaja(v: Vista): Boolean = v.editable && !v.clase.endsWith("Button")

    /** «com.bancoazteca.cobranzamovil:id/tvCU» → «tvCU». */
    fun idCorto(id: String?): String = id.orEmpty().substringAfterLast('/')

    enum class Pantalla(val nombre: String) {
        BUSQUEDA("Búsqueda de clientes"),
        CONSULTANDO("Consultando información"),
        CALCULANDO("Calculando la oferta"),
        /**
         * v555 · «No tienes conexión a internet» (#tvTitle, solo «Entendido»; grabación del 4 y 7-dic): se quita sola cuando
         * la PAX abre los planes que descargó. Se espera, como «Consultando información».
         */
        SIN_INTERNET("el aviso «No tienes conexión a internet»"),
        BLOQUEO("el aviso «no puedes recibir abonos de este cliente»"),
        NO_ENCONTRADO("el aviso «No se encontró información»"),
        CU_INVALIDO("el aviso «Debes capturar un CU válido»"),
        /** v546 · Al abrirlo (grabación del 4-dic, lector v545). */
        SIN_COBERTURA("el aviso «No se cuenta con cobertura para realizar la operación»"),
        /** v546 · Al calcular la oferta, tras «Continuar» en la explicación del atraso. */
        FUERA_DE_RANGO("el aviso «El pago semanal debe de estar dentro del rango permitido»"),
        SIN_PLAZOS("el aviso «No se puedieron consultar los plazos para el plan»"),
        NO_PORTAFOLIO("el aviso «no pertenece a tu portafolio»"),
        /** v552 · El mismo diálogo que «no pertenece», tras tocar «Planes de pago 0 disponibles»: sin campaña. */
        SIN_PLANES_AVISO("el aviso «no tiene planes de pago disponibles»"),
        /**
         * v555 · El mismo diálogo, con otro mensaje: «Durante el día se recibieron abonos del cliente…» (grabación del 7-dic,
         * al tocar «Planes de pago 2 disponibles») o el que salga. nombre() lo dice con su mensaje.
         */
        AVISO("un aviso de la PAX con «Cancelar»"),
        CAMPANA_ESPECIAL("Campaña especial"),
        /** v546 · Tiene un compromiso de pago: sale en lugar de Pago sugerido. */
        COMPROMETIDO("Pago Comprometido"),
        CON_PLAN("Plan de pago"),
        SUGERIDO("Pago sugerido"),
        REQUERIDO("Pago requerido"),
        OTRA_CANTIDAD("Pago de otra cantidad"),
        PLANES("Planes de pago"),
        /**
         * v553 · «Planes de pago» con la lista vacía (#rvOpcionesPlanes sin ningún #clOpcionPlan, «Continuar» apagado): tras
         * tocar «Planes de pago 0 disponibles» sin ningún aviso, o al cerrar el aviso con «Cancelar» (grabación del 8-dic).
         */
        PLANES_VACIA("Planes de pago sin ningún plan"),
        ATRASO("Explica el problema del atraso"),
        OFERTA("la oferta"),
        /** v546 · «Planes de pago» con la calculadora y sin ningún plan (tras el aviso de rango). */
        OFERTA_VACIA("la oferta sin calcular"),
        CONTRASENA("la contraseña"),
        TABLERO("Menú principal"),
        OTRA("una pantalla que no conozco"),
    }

    /** Cuando la ventana a la vista no es de la app del banco. */
    const val OTRA_APP = "otra app"

    private fun n(s: String?): String = LecturaPax.normal(s)

    private fun textoDeId(vs: List<Vista>, id: String): String =
        vs.firstOrNull { it.id == id && it.texto.isNotBlank() }?.texto.orEmpty()

    private fun hay(vs: List<Vista>, id: String): Boolean = vs.any { it.id == id }

    /** Qué pantalla es, por sus ids y sus textos. */
    fun pantalla(vs: List<Vista>): Pantalla {
        if (vs.any { it.contrasena } || hay(vs, "etContrasena")) return Pantalla.CONTRASENA
        val mensaje = n(textoDeId(vs, "message"))
        val aceptar = n(textoDeId(vs, "button1")) == "aceptar"
        if (mensaje.startsWith("consultando informacion")) return Pantalla.CONSULTANDO
        if (aceptar && mensaje.contains("no puedes recibir abonos")) return Pantalla.BLOQUEO
        if (aceptar && mensaje.startsWith("no se encontro informacion")) return Pantalla.NO_ENCONTRADO
        if (aceptar && mensaje.startsWith("debes capturar un cu valido")) return Pantalla.CU_INVALIDO
        // v546 · «puedieron», así lo escribe la PAX; también se acepta bien escrito.
        if (aceptar && mensaje.startsWith("no se cuenta con cobertura")) return Pantalla.SIN_COBERTURA
        if (aceptar && mensaje.contains("debe de estar dentro del rango permitido")) return Pantalla.FUERA_DE_RANGO
        if (aceptar && mensaje.contains("consultar los plazos para el plan")) return Pantalla.SIN_PLAZOS
        val titulo = n(textoDeId(vs, "tvTitle"))
        if (titulo == "calculando la oferta") return Pantalla.CALCULANDO
        // v555 · Se quita sola cuando la PAX abre los planes que descargó (de 1 a 23 s en la grabación; nadie la tocó).
        if (ESPERAR_SIN_INTERNET && titulo.startsWith("no tienes conexion a internet")) return Pantalla.SIN_INTERNET
        val dialogo = n(textoDeId(vs, "tvMsg"))
        val cancelar = n(textoDeId(vs, "btnNegative")) == "cancelar"
        if (cancelar && dialogo.contains("no pertenece a tu portafolio")) return Pantalla.NO_PORTAFOLIO
        // v552 · «Lo sentimos! El cliente no tiene planes de pago disponibles»: los mismos textos que vio el lector el 13-nov
        // («Atención», el mensaje, «Cancelar» y «Reintentar»), como «no pertenece». v553: sus ids, confirmados con la grabación
        // del 8-dic (app del banco 5090): el mismo diálogo, #tvMsg y #btnNegative.
        if (cancelar && dialogo.contains("no tiene planes de pago")) return Pantalla.SIN_PLANES_AVISO
        // v555 · El mismo diálogo con otro mensaje (los abonos del día, el 7-dic, o el que salga): se cierra con «Cancelar».
        if (CERRAR_AVISOS && cancelar && dialogo.isNotEmpty()) return Pantalla.AVISO
        return when (n(textoDeId(vs, "tvMainTitle"))) {
            "busqueda de clientes" -> if (vs.any { it.id == "tvBusqueda" && it.editable }) Pantalla.BUSQUEDA else Pantalla.OTRA
            "campana especial" -> Pantalla.CAMPANA_ESPECIAL
            "pago comprometido" -> if (hay(vs, "tvPagoSugerido")) Pantalla.COMPROMETIDO else Pantalla.OTRA
            "plan de pago" -> Pantalla.CON_PLAN
            "pago sugerido" -> if (hay(vs, "tvSiguienteOpcion")) Pantalla.SUGERIDO else Pantalla.OTRA
            "pago requerido" -> if (hay(vs, "tvSiguienteOpcion")) Pantalla.REQUERIDO else Pantalla.OTRA
            "pago de otra cantidad" -> if (hay(vs, "tvSiguienteOpcion")) Pantalla.OTRA_CANTIDAD else Pantalla.OTRA
            "planes de pago" -> when {
                hay(vs, "tvExplicaProblema") -> Pantalla.ATRASO
                hay(vs, "clOpcionPlan") -> Pantalla.PLANES
                hay(vs, "tvInicialValor") || hay(vs, "btnFormalizar") -> Pantalla.OFERTA
                hay(vs, "rvPlazos") || hay(vs, "clCalculadora") -> Pantalla.OFERTA_VACIA
                // v553 · La lista, sin ningún plan (el #clOpcionPlan ya se buscó arriba).
                RECONOCER_PLANES_VACIA && hay(vs, "rvOpcionesPlanes") -> Pantalla.PLANES_VACIA
                else -> Pantalla.OTRA
            }
            else -> if (titulo == "menu principal") Pantalla.TABLERO else Pantalla.OTRA
        }
    }

    /** Títulos de la app del banco que se pueden nombrar (nunca el texto de un título cualquiera: puede ser un nombre). */
    private val CONOCIDAS = listOf(
        "Búsqueda de clientes", "Pago sugerido", "Pago requerido", "Pago de otra cantidad", "Planes de pago",
        "Clientes de cobranza", "Resumen de operaciones", "Resumen del cliente", "Menú principal", "Pago Comprometido",
    )

    /**
     * Cómo se le dice al gestor la pantalla en un mensaje. v555: un aviso sin nombre propio (AVISO, o uno que no conoce), con
     * el mensaje que trae: «el aviso «…»».
     */
    fun nombre(vs: List<Vista>, p: Pantalla = pantalla(vs)): String {
        if (p == Pantalla.AVISO || p == Pantalla.OTRA) mensajeDeAviso(vs)?.let { return "el aviso «$it»" }
        if (p != Pantalla.OTRA) return p.nombre
        val titulos = listOf("tvMainTitle", "tvTitle").map { n(textoDeId(vs, it)) }
        return CONOCIDAS.firstOrNull { c -> titulos.any { it == n(c) } } ?: p.nombre
    }

    // ── El árbol ─────────────────────────────────────────────────────

    /** ¿j cuelga de `de`? (por sus padres, con tope: nunca da vueltas sin fin). */
    private fun cuelga(vs: List<Vista>, j: Int, de: Int): Boolean {
        var k = vs[j].padre
        var vueltas = 0
        while (k in vs.indices && vueltas++ < 64) {
            if (k == de) return true
            k = vs[k].padre
        }
        return false
    }

    /** Los que cuelgan de i (en preorden van seguidos después de él). */
    private fun hijos(vs: List<Vista>, i: Int): List<Int> {
        val out = ArrayList<Int>()
        var j = i + 1
        while (j < vs.size && cuelga(vs, j, i)) out.add(j++)
        return out
    }

    /** El texto del nodo y el de sus hijos, juntos (un renglón de la lista trae el suyo en sus hijos). */
    fun textoDe(vs: List<Vista>, i: Int): String =
        (listOf(i) + hijos(vs, i)).map { vs[it].texto.trim() }.filter { it.isNotEmpty() }.joinToString(" ")

    // ── El C.U. ──────────────────────────────────────────────────────

    /** Los 16 dígitos del número de cliente en sus cuatro partes (2-2-5-7) sin ceros; null si no son 16. */
    fun partes(digitos: String): List<Long>? {
        val d = digitos.filter { it in '0'..'9' }
        if (d.length != 16) return null
        return listOf(d.substring(0, 2), d.substring(2, 4), d.substring(4, 9), d.substring(9, 16)).map { it.toLong() }
    }

    /** Las cuatro partes de un «CU: 1-1-8624-84952 » (con o sin ceros); null si no son cuatro números. */
    fun partesDe(texto: String): List<Long>? {
        val g = Regex("\\d+").findAll(texto).map { it.value }.toList()
        if (g.size != 4 || g.any { it.length > 9 }) return null
        return g.map { it.toLong() }
    }

    /** ¿Ese «CU: …» es el de este número? (cada parte por su valor: «01» y «1» son la misma). */
    fun esSuCU(texto: String, digitos: String): Boolean {
        val p = partes(digitos) ?: return false
        return partesDe(texto) == p
    }

    /** Como lo escribe la PAX: «1-1-8624-84952»; null si el número no trae 16 dígitos. */
    fun comoEnLaPax(digitos: String): String? = partes(digitos)?.joinToString("-")

    /** El renglón de resultados (#cvInfoCliente) del que cuelga i, o -1. */
    private fun tarjetaDe(vs: List<Vista>, i: Int): Int {
        var k = i
        var vueltas = 0
        while (k in vs.indices && vueltas++ < 64) {
            if (vs[k].id == "cvInfoCliente") return k
            k = vs[k].padre
        }
        return -1
    }

    private fun cuDe(vs: List<Vista>, tarjeta: Int): String? =
        vs.indices.firstOrNull { vs[it].id == "tvCU" && tarjetaDe(vs, it) == tarjeta }?.let { vs[it].texto }

    /** Los renglones de resultados cuyo C.U. es el de este número. */
    fun suyas(vs: List<Vista>, digitos: String): List<Int> =
        vs.indices.filter { i -> vs[i].id == "cvInfoCliente" && cuDe(vs, i)?.let { esSuCU(it, digitos) } == true }

    /** Los C.U. de la lista de resultados, para saber si cambió después de buscar. */
    fun cusEnLista(vs: List<Vista>): Set<String> = vs.filter { it.id == "tvCU" }.map { it.texto.trim() }.toSet()

    // ── Los planes ───────────────────────────────────────────────────

    private fun nombrePlan(vs: List<Vista>, p: Int): String =
        n(hijos(vs, p).firstOrNull { vs[it].id == "tvNombrePlan" }?.let { vs[it].texto })

    /** El plan que se toca: el primero «Regularizacion …»; si no hay, el primero. -1 si no hay planes. */
    fun planAElegir(vs: List<Vista>): Int {
        val planes = vs.indices.filter { vs[it].id == "clOpcionPlan" }
        if (planes.isEmpty()) return -1
        return planes.firstOrNull { nombrePlan(vs, it).startsWith("regularizacion") } ?: planes.first()
    }

    /** Cuántos planes dice «Pago de otra cantidad» (LecturaPax, lo mismo que guarda «sin campaña»). */
    fun planesDisponibles(vs: List<Vista>): Int? = LecturaPax.planesDisponibles(vs.map { it.texto }.filter { it.isNotBlank() })

    /** ¿La oferta ya trae su «Inicial»? (#tvInicialValor con una cifra). */
    fun ofertaCompleta(vs: List<Vista>): Boolean = vs.any { it.id == "tvInicialValor" && it.texto.any { c -> c in '0'..'9' } }

    /**
     * v552 · ¿Pago sugerido dice «Atraso $0»? (#tvAtraso: una cifra en pesos con puros ceros, «$0» o «$0.00»). Sin
     * cifra que leer no se sabe, y sigue hasta los planes como siempre; «$0.40» no es cero.
     */
    fun sinAtraso(vs: List<Vista>): Boolean {
        val t = textoDeId(vs, "tvAtraso")
        return LecturaPax.dinero(t) == 0L && t.none { it in '1'..'9' }
    }

    // ── Lo único que se toca ─────────────────────────────────────────

    /**
     * ¿Se puede tocar el nodo i en esta pantalla? Una lista cerrada: la pantalla, el id y el texto
     * tienen que ser los de la lista, y nada que diga una palabra de PROHIBIDAS. Lo que no está aquí no
     * se toca aunque el recorrido lo pida.
     */
    fun permitido(vs: List<Vista>, i: Int, digitos: String): Boolean {
        val v = vs.getOrNull(i) ?: return false
        if (v.contrasena || esCaja(v)) return false
        val t = n(textoDe(vs, i))
        if (PROHIBIDAS.any { t.contains(it) }) return false
        val propio = n(v.texto)
        return when (pantalla(vs)) {
            Pantalla.BUSQUEDA -> v.id == "cvInfoCliente" && suyas(vs, digitos) == listOf(i)
            Pantalla.SUGERIDO -> v.id == "tvSiguienteOpcion" && propio.startsWith("pago requerido")
            Pantalla.REQUERIDO -> v.id == "tvSiguienteOpcion" && propio == "ir a pago de otra cantidad"
            // v552 · Con TOCAR_CERO_PLANES, también con 0 planes; sin poder leer cuántos, nunca.
            Pantalla.OTRA_CANTIDAD -> v.id == "tvSiguienteOpcion" && propio.startsWith("planes de pago") &&
                (planesDisponibles(listOf(Vista("tvMainTitle", "Pago de otra cantidad", -1), v)) ?: -1) >= (if (TOCAR_CERO_PLANES) 0 else 1)
            Pantalla.PLANES -> v.id == "clOpcionPlan" || (v.id == "btnContinuar" && propio == "continuar")
            Pantalla.ATRASO -> v.id == "btnContinuar" && propio == "continuar"
            Pantalla.BLOQUEO, Pantalla.NO_ENCONTRADO, Pantalla.SIN_COBERTURA, Pantalla.FUERA_DE_RANGO, Pantalla.SIN_PLAZOS ->
                v.id == "button1" && propio == "aceptar"
            // v555 · Y el de un aviso del mismo diálogo sin nombre propio (AVISO): su «Cancelar»; «Reintentar», nunca.
            Pantalla.NO_PORTAFOLIO, Pantalla.SIN_PLANES_AVISO, Pantalla.AVISO -> v.id == "btnNegative" && propio == "cancelar"
            Pantalla.CAMPANA_ESPECIAL -> v.id == "btnCancelar" && propio == "ir a pago sugerido"
            // v546 · Como Angel: «Pago sugerido Cobra $…»; nunca «Cobrar» (#buttonPagar) ni «Pago para liquidar».
            Pantalla.COMPROMETIDO -> v.id == "tvPagoSugerido" && propio.startsWith("pago sugerido")
            // v553 · En «Planes de pago» vacía no se toca nada (su «Continuar» viene apagado): de regreso, «atrás».
            // v555 · «No tienes conexión a internet» tampoco (ni «Entendido»): se quita sola.
            Pantalla.CONSULTANDO, Pantalla.CALCULANDO, Pantalla.SIN_INTERNET, Pantalla.CON_PLAN, Pantalla.OFERTA,
            Pantalla.OFERTA_VACIA, Pantalla.PLANES_VACIA, Pantalla.CONTRASENA, Pantalla.CU_INVALIDO, Pantalla.TABLERO,
            Pantalla.OTRA -> false
        }
    }

    /**
     * En qué pantallas se puede dar «atrás» para regresar (nunca en Búsqueda de clientes ni en una que no conoce). v553:
     * también en «Planes de pago» vacía (sale al cerrar el aviso con «Cancelar»; Angel le daba «atrás»).
     */
    val SE_REGRESA = setOf(
        Pantalla.SUGERIDO, Pantalla.REQUERIDO, Pantalla.OTRA_CANTIDAD, Pantalla.PLANES, Pantalla.ATRASO,
        Pantalla.OFERTA, Pantalla.CON_PLAN, Pantalla.CAMPANA_ESPECIAL, Pantalla.COMPROMETIDO, Pantalla.OFERTA_VACIA,
        Pantalla.PLANES_VACIA,
    )

    // ── El recorrido ─────────────────────────────────────────────────

    enum class Paso(val nombre: String) {
        BUSCAR("buscar su número"),
        RESULTADOS("buscar su número"),
        ABRIR("abrir al cliente"),
        OTRA_VEZ("abrir otra vez al cliente"),
        REQUERIDO("abrir Pago requerido"),
        OTRA_CANTIDAD("abrir Pago de otra cantidad"),
        PLANES("abrir los planes"),
        ELEGIR("elegir el plan"),
        ATRASO("abrir la explicación del atraso"),
        OFERTA("abrir la oferta"),
        REGRESO("regresar a Búsqueda de clientes"),
    }

    enum class Fin(val clave: String) {
        OFERTA("oferta"),
        SIN_PLANES("sin_planes"),
        CON_PLAN("con_plan"),
        BLOQUEADO("bloqueado"),
        NO_PORTAFOLIO("no_portafolio"),
        NO_ENCONTRADO("no_encontrado"),
        /** v546 · Tiene planes y la PAX no calculó su oferta (el aviso de rango); el mensaje dice lo que dijo. */
        SIN_OFERTA("sin_oferta"),
        /** v552 · Pago sugerido decía «Atraso $0»: no se abrieron sus planes (AL_CORRIENTE_SIN_PLANES). */
        AL_CORRIENTE("al_corriente"),
        DETENIDO("detenido"),
    }

    fun fin(clave: String?): Fin? = Fin.values().firstOrNull { it.clave == clave }

    /** Cómo va el recorrido de un cliente. */
    data class Estado(
        val digitos: String,
        val paso: Paso,
        /** Desde cuándo se espera la pantalla del paso (sin contar «Consultando información»). */
        val pasoDesdeMs: Long,
        val ultimoMs: Long,
        /** La pantalla a la vista y desde cuándo. */
        val vista: Pantalla? = null,
        val vistaDesdeMs: Long = 0L,
        /** Lo que se ve (para saber si ya se quedó quieta) y desde cuándo. */
        val firma: Int = 0,
        val firmaDesdeMs: Long = 0L,
        /** Lo último que se tocó: cuándo y en qué pantalla (si sigue ahí, no tomó el toque). */
        val tocadoMs: Long = 0L,
        val tocadoEn: Pantalla? = null,
        val reintentos: Int = 0,
        /**
         * v545 · Cuántas veces salió el aviso «no puedes recibir abonos» con este cliente. v546: también el de
         * cobertura (cada uno es un intento de abrirlo que la PAX no dejó).
         */
        val bloqueos: Int = 0,
        /** v546 · Cuántas veces salió el aviso de plazos al calcular la oferta. */
        val plazos: Int = 0,
        /** v546 · Lo que se contesta al llegar a «Búsqueda de clientes» (vacío: textoFin). */
        val mensaje: String = "",
        /** Salió «Campaña especial». */
        val esp: Boolean = false,
        /** Cómo terminó (ya va de regreso). */
        val fin: Fin? = null,
        val atras: Int = 0,
        /** Los C.U. de la lista antes de buscar y si ya se vio que buscó. */
        val antes: Set<String> = emptySet(),
        val vioCambio: Boolean = false,
        /** v552 · Se tocó «Planes de pago 0 disponibles» (si la PAX no hace nada, es «sin campaña»). */
        val ceroPlanes: Boolean = false,
    )

    fun empezar(digitos: String, ahoraMs: Long): Estado = Estado(digitos, Paso.BUSCAR, ahoraMs, ahoraMs)

    enum class Hacer { ESPERAR, ESCRIBIR, TOCAR, ATRAS, TERMINAR, DETENER }

    /**
     * Lo que sigue. ESCRIBIR: el número en la caja `indice` y darle buscar. TOCAR: el nodo `indice`.
     * ATRAS: el «atrás» de Android. Con `leer`, antes se lee la pantalla (y se sube). TERMINAR y
     * DETENER llevan cómo terminó y el mensaje.
     */
    data class Accion(val hacer: Hacer, val indice: Int = -1, val leer: Boolean = false, val fin: Fin? = null, val m: String = "")

    private val ESPERAR = Accion(Hacer.ESPERAR)

    private fun firmaDe(p: Pantalla, vs: List<Vista>): Int = (p.name + "|" + vs.joinToString("\u0001") { it.id + "=" + it.texto }).hashCode()

    /**
     * El corazón: con la pantalla a la vista (`deLaApp` = la ventana es de la app del banco), cómo va
     * y qué sigue.
     */
    fun decidir(e0: Estado, vs: List<Vista>, ahoraMs: Long, deLaApp: Boolean): Pair<Estado, Accion> {
        val p = if (deLaApp) pantalla(vs) else Pantalla.OTRA
        val nombreP = if (deLaApp) nombre(vs, p) else OTRA_APP
        val f = firmaDe(p, vs)
        var e = e0
        if (e.vista != p) e = e.copy(vista = p, vistaDesdeMs = ahoraMs)
        if (e.firma != f || e.firmaDesdeMs == 0L) e = e.copy(firma = f, firmaDesdeMs = ahoraMs)
        val delta = (ahoraMs - e0.ultimoMs).coerceAtLeast(0L)
        if (p == Pantalla.CONSULTANDO || p == Pantalla.CALCULANDO || p == Pantalla.SIN_INTERNET) {
            // La espera de la app del banco no cuenta para los 15 s del paso, hasta CONSULTA_MS. v555: también «No tienes
            // conexión a internet», que se quita sola cuando abre los planes que descargó.
            e = e.copy(pasoDesdeMs = e.pasoDesdeMs + delta, ultimoMs = ahoraMs, vioCambio = e.vioCambio || e.paso == Paso.RESULTADOS)
            if (ahoraMs - e.vistaDesdeMs > CONSULTA_MS) return detener(e, consultaLarga(nombreP, e.paso))
            return e to ESPERAR
        }
        e = e.copy(ultimoMs = ahoraMs)
        if (p == Pantalla.CONTRASENA) return detener(e, CONTRASENA)
        val quieta = ahoraMs - e.firmaDesdeMs >= QUIETA_MS
        val vencido = ahoraMs - e.pasoDesdeMs > PANTALLA_MS
        return when (e.paso) {
            Paso.BUSCAR -> buscar(e, vs, p, nombreP, ahoraMs, quieta)
            Paso.RESULTADOS -> resultados(e, vs, p, nombreP, ahoraMs, quieta, vencido)
            Paso.ELEGIR -> elegir(e, vs, p, nombreP, ahoraMs, quieta, vencido)
            Paso.REGRESO -> regreso(e, vs, p, nombreP, ahoraMs, quieta)
            Paso.OTRA_VEZ -> otraVez(e, vs, p, nombreP, ahoraMs, quieta, vencido)
            Paso.ABRIR, Paso.REQUERIDO, Paso.OTRA_CANTIDAD, Paso.PLANES, Paso.ATRASO, Paso.OFERTA ->
                adelante(e, vs, p, nombreP, ahoraMs, quieta, vencido)
        }
    }

    private fun detener(e: Estado, m: String): Pair<Estado, Accion> = e to Accion(Hacer.DETENER, fin = Fin.DETENIDO, m = m)

    private fun terminar(e: Estado, fin: Fin, m: String): Pair<Estado, Accion> = e to Accion(Hacer.TERMINAR, fin = fin, m = m)

    /** Una pantalla que no es la que sigue: si se queda, se detiene sin tocar nada. */
    private fun rara(e: Estado, nombreP: String, ahoraMs: Long): Pair<Estado, Accion> =
        if (ahoraMs - e.vistaDesdeMs >= ESTABLE_MS) detener(e, quedoEn(nombreP, e.paso)) else e to ESPERAR

    /** Tocar `i` si está permitido; si no, se detiene y lo dice. */
    private fun tocar(e: Estado, vs: List<Vista>, i: Int, leer: Boolean, nombreP: String, que: String): Pair<Estado, Accion> {
        if (i < 0) return detener(e, noEncontre(que, nombreP))
        if (!permitido(vs, i, e.digitos)) return detener(e, noPermitido(que, nombreP))
        return e to Accion(Hacer.TOCAR, i, leer)
    }

    private fun indiceDe(vs: List<Vista>, id: String): Int = vs.indexOfFirst { it.id == id }

    /** Paso 1: en «Búsqueda de clientes», el número y buscar. */
    private fun buscar(e: Estado, vs: List<Vista>, p: Pantalla, nombreP: String, ahoraMs: Long, quieta: Boolean): Pair<Estado, Accion> {
        if (p != Pantalla.BUSQUEDA) {
            return if (ahoraMs - e.vistaDesdeMs >= ESTABLE_MS) detener(e, noEsBusqueda(nombreP)) else e to ESPERAR
        }
        if (!quieta) return e to ESPERAR
        val caja = vs.indexOfFirst { it.id == "tvBusqueda" && it.editable }
        if (caja < 0) return detener(e, PaxBluebird.SIN_CAJA)
        val e2 = e.copy(paso = Paso.RESULTADOS, pasoDesdeMs = ahoraMs, tocadoMs = ahoraMs, tocadoEn = p, antes = cusEnLista(vs), vioCambio = false)
        return e2 to Accion(Hacer.ESCRIBIR, caja)
    }

    /** Los resultados: el único con su C.U.; ninguno o más de uno, «no encontrado» sin tocar. */
    private fun resultados(
        e: Estado, vs: List<Vista>, p: Pantalla, nombreP: String, ahoraMs: Long, quieta: Boolean, vencido: Boolean,
    ): Pair<Estado, Accion> {
        if (p == Pantalla.NO_ENCONTRADO) {
            if (!quieta) return e to ESPERAR
            return tocar(e.copy(paso = Paso.REGRESO, fin = Fin.NO_ENCONTRADO, tocadoMs = ahoraMs, tocadoEn = p), vs, indiceDe(vs, "button1"), false, nombreP, "ACEPTAR")
        }
        // v544 · La PAX no tomó el número (sin guiones): se detiene y lo dice; su ACEPTAR no se toca.
        if (p == Pantalla.CU_INVALIDO) return detener(e, CU_INVALIDO)
        if (p != Pantalla.BUSQUEDA) return rara(e, nombreP, ahoraMs)
        val cambio = e.vioCambio || cusEnLista(vs) != e.antes
        if (!cambio && ahoraMs - e.pasoDesdeMs < VER_BUSQUEDA_MS) return e to ESPERAR
        if (!quieta) return e to ESPERAR
        val suyas = suyas(vs, e.digitos)
        if (suyas.size == 1) {
            val e2 = e.copy(paso = Paso.ABRIR, pasoDesdeMs = ahoraMs, tocadoMs = ahoraMs, tocadoEn = p, reintentos = 0)
            return tocar(e2, vs, suyas[0], false, nombreP, "su resultado")
        }
        if (suyas.size > 1) return terminar(e, Fin.NO_ENCONTRADO, VARIOS_RESULTADOS)
        if (cambio) return terminar(e, Fin.NO_ENCONTRADO, NO_SALIO)
        return if (vencido) detener(e, NO_BUSCO) else e to ESPERAR
    }

    /**
     * Lo que se espera en cada paso hacia adelante (además de «no pertenece», que puede salir en cualquiera; v555: y un aviso
     * del mismo diálogo sin nombre propio, AVISO).
     */
    private fun aceptables(paso: Paso): Set<Pantalla> {
        val base = when (paso) {
            Paso.ABRIR -> setOf(
                Pantalla.SUGERIDO, Pantalla.CAMPANA_ESPECIAL, Pantalla.CON_PLAN, Pantalla.BLOQUEO, Pantalla.NO_ENCONTRADO,
                Pantalla.COMPROMETIDO, Pantalla.SIN_COBERTURA,
            )
            Paso.REQUERIDO -> setOf(Pantalla.REQUERIDO)
            Paso.OTRA_CANTIDAD -> setOf(Pantalla.OTRA_CANTIDAD)
            // v552 · Tras tocar el renglón de los planes (con 0, o con unos que ya no están), el aviso de que no tiene.
            // v553 · Y la lista vacía (actuar: con 0, «sin campaña»; con planes, se detiene).
            Paso.PLANES -> setOf(Pantalla.PLANES, Pantalla.SIN_PLANES_AVISO, Pantalla.PLANES_VACIA)
            Paso.ATRASO -> setOf(Pantalla.ATRASO)
            Paso.OFERTA -> setOf(Pantalla.OFERTA, Pantalla.FUERA_DE_RANGO, Pantalla.SIN_PLAZOS)
            Paso.BUSCAR, Paso.RESULTADOS, Paso.ELEGIR, Paso.REGRESO, Paso.OTRA_VEZ -> emptySet()
        }
        return base + Pantalla.NO_PORTAFOLIO + Pantalla.AVISO
    }

    /** Hacia adelante: si llegó la que sigue, se actúa; si sigue la que se tocó, se espera (o se toca otra vez). */
    private fun adelante(
        e: Estado, vs: List<Vista>, p: Pantalla, nombreP: String, ahoraMs: Long, quieta: Boolean, vencido: Boolean,
    ): Pair<Estado, Accion> {
        if (p == e.tocadoEn) {
            if (quieta && e.reintentos == 0 && ahoraMs - e.tocadoMs >= REINTENTO_MS) return actuar(e, vs, p, nombreP, ahoraMs, reintento = true)
            // v552 · Tocó «Planes de pago 0 disponibles» (otra vez a los REINTENTO_MS) y la PAX siguió igual: el 0 se queda,
            // «sin campaña» y de regreso (ya se leyó antes de tocar).
            if (vencido && e.ceroPlanes && p == Pantalla.OTRA_CANTIDAD) {
                return e.copy(paso = Paso.REGRESO, fin = Fin.SIN_PLANES, pasoDesdeMs = ahoraMs, tocadoMs = ahoraMs, tocadoEn = p, atras = 1) to
                    Accion(Hacer.ATRAS, leer = true)
            }
            return if (vencido) detener(e, noPaso(nombreP, e.paso)) else e to ESPERAR
        }
        if (p !in aceptables(e.paso)) return rara(e, nombreP, ahoraMs)
        if (!quieta) return if (vencido) detener(e, noPaso(nombreP, e.paso)) else e to ESPERAR
        return actuar(e, vs, p, nombreP, ahoraMs, reintento = false)
    }

    /** Lo que se hace en cada pantalla del recorrido. */
    private fun actuar(e: Estado, vs: List<Vista>, p: Pantalla, nombreP: String, ahoraMs: Long, reintento: Boolean): Pair<Estado, Accion> {
        val r = if (reintento) 1 else 0
        fun hacia(paso: Paso, extra: Estado.() -> Estado = { this }): Estado =
            e.copy(paso = paso, pasoDesdeMs = ahoraMs, tocadoMs = ahoraMs, tocadoEn = p, reintentos = r).extra()
        fun deRegreso(fin: Fin, mensaje: String = ""): Estado =
            e.copy(paso = Paso.REGRESO, fin = fin, pasoDesdeMs = ahoraMs, tocadoMs = ahoraMs, tocadoEn = p, mensaje = mensaje)
        val aceptar = indiceDe(vs, "button1")
        return when (p) {
            Pantalla.SUGERIDO ->
                // v552 · «Atraso $0»: sus planes no se abren (Angel, 9-dic). Se lee (sus cifras van al cliente) y de regreso.
                if (AL_CORRIENTE_SIN_PLANES && sinAtraso(vs)) deRegreso(Fin.AL_CORRIENTE).copy(atras = 1) to Accion(Hacer.ATRAS, leer = true)
                else tocar(hacia(Paso.REQUERIDO), vs, indiceDe(vs, "tvSiguienteOpcion"), true, nombreP, "Pago requerido")
            Pantalla.REQUERIDO -> tocar(hacia(Paso.OTRA_CANTIDAD), vs, indiceDe(vs, "tvSiguienteOpcion"), true, nombreP, "Ir a Pago de otra cantidad")
            Pantalla.OTRA_CANTIDAD -> {
                val planes = planesDisponibles(vs)
                when {
                    planes == null -> if (ahoraMs - e.pasoDesdeMs > PANTALLA_MS) detener(e, SIN_CUANTOS) else e to ESPERAR
                    // v552 · 0 planes: se lee (es «sin campaña») y se toca de todos modos (Angel, 9-dic). Lo que salga: «no
                    // pertenece», el aviso de que no tiene planes, la lista o nada (adelante: «sin campaña»).
                    planes == 0 && TOCAR_CERO_PLANES ->
                        tocar(hacia(Paso.PLANES) { copy(ceroPlanes = true) }, vs, indiceDe(vs, "tvSiguienteOpcion"), true, nombreP, "Planes de pago")
                    // 0 planes, la v546: se lee (es «sin campaña») y de regreso.
                    planes == 0 -> deRegreso(Fin.SIN_PLANES).copy(atras = 1) to Accion(Hacer.ATRAS, leer = true)
                    else -> tocar(hacia(Paso.PLANES), vs, indiceDe(vs, "tvSiguienteOpcion"), false, nombreP, "Planes de pago")
                }
            }
            // v552 · El banco dice que no tiene planes de pago: se lee (es «sin campaña»), «Cancelar» y de regreso.
            Pantalla.SIN_PLANES_AVISO -> tocar(deRegreso(Fin.SIN_PLANES), vs, indiceDe(vs, "btnNegative"), true, nombreP, "Cancelar")
            // v555 · Otro aviso del mismo diálogo (los abonos del día, o el que salga): «Cancelar», de regreso y «sin oferta» con
            // lo que dijo la PAX; la vuelta sigue con el siguiente. Recién tocado «Planes de pago 0 disponibles» (ya se leyó), es
            // «sin campaña», como el aviso de que no tiene planes y la lista vacía. No se lee.
            Pantalla.AVISO -> {
                val regreso = if (e.ceroPlanes && e.paso == Paso.PLANES) deRegreso(Fin.SIN_PLANES)
                else deRegreso(Fin.SIN_OFERTA, sinOferta(mensajeDeAviso(vs)))
                tocar(regreso, vs, indiceDe(vs, "btnNegative"), false, nombreP, "Cancelar")
            }
            Pantalla.PLANES -> tocar(hacia(Paso.ELEGIR), vs, planAElegir(vs), false, nombreP, "un plan")
            // v553 · La lista vacía tras tocar «Planes de pago 0 disponibles» (ya se leyó): si se queda ESTABLE_MS (la lista o
            // un aviso pueden llegar tarde), «sin campaña» y de regreso, sin tocar nada. Con planes, la PAX dijo que tenía y no
            // hay ninguno: se detiene y lo dice, como con cualquier pantalla que no es la que sigue.
            Pantalla.PLANES_VACIA -> when {
                !e.ceroPlanes -> rara(e, nombreP, ahoraMs)
                ahoraMs - e.vistaDesdeMs < ESTABLE_MS -> e to ESPERAR
                else -> deRegreso(Fin.SIN_PLANES).copy(atras = 1) to Accion(Hacer.ATRAS)
            }
            Pantalla.ATRASO -> tocar(hacia(Paso.OFERTA), vs, indiceDe(vs, "btnContinuar"), true, nombreP, "Continuar")
            Pantalla.OFERTA -> {
                val lista = ofertaCompleta(vs) || ahoraMs - e.vistaDesdeMs >= OFERTA_MS
                if (lista) deRegreso(Fin.OFERTA).copy(atras = 1) to Accion(Hacer.ATRAS, leer = true) else e to ESPERAR
            }
            Pantalla.CAMPANA_ESPECIAL ->
                // «Ir a pago sugerido», como Angel; queda marcada para que la vea a mano. Nunca «Conocer el descuento».
                tocar(hacia(Paso.ABRIR) { copy(esp = true) }, vs, indiceDe(vs, "btnCancelar"), false, nombreP, "Ir a pago sugerido")
            Pantalla.CON_PLAN -> deRegreso(Fin.CON_PLAN).copy(atras = 1) to Accion(Hacer.ATRAS)
            // v546 · Como Angel: «Pago sugerido Cobra $…» y sigue como siempre (en Pago sugerido).
            Pantalla.COMPROMETIDO -> tocar(hacia(Paso.ABRIR), vs, indiceDe(vs, "tvPagoSugerido"), false, nombreP, "Pago sugerido")
            Pantalla.BLOQUEO, Pantalla.SIN_COBERTURA -> {
                // v545 · «ACEPTAR» y, si quedan reintentos, otra vez su resultado (otraVez); si no, bloqueado.
                // v546 · El de cobertura igual; si es el último, se regresa y se detiene con lo que dijo la PAX.
                val veces = e.bloqueos + 1
                when {
                    e.bloqueos < REINTENTOS_BLOQUEO -> {
                        val e2 = e.copy(
                            paso = Paso.OTRA_VEZ, pasoDesdeMs = ahoraMs, tocadoMs = ahoraMs, tocadoEn = p, reintentos = 0,
                            bloqueos = veces,
                        )
                        tocar(e2, vs, aceptar, false, nombreP, "ACEPTAR")
                    }
                    p == Pantalla.BLOQUEO ->
                        tocar(deRegreso(Fin.BLOQUEADO, textoBloqueado(veces)).copy(bloqueos = veces), vs, aceptar, false, nombreP, "ACEPTAR")
                    else -> {
                        val m = dijo(aviso(vs, SIN_COBERTURA_PAX), e.paso, veces)
                        tocar(deRegreso(Fin.DETENIDO, m).copy(bloqueos = veces), vs, aceptar, false, nombreP, "ACEPTAR")
                    }
                }
            }
            // v546 · El aviso de rango: la PAX no calcula su oferta (las 4 veces que se le pidió a un cliente). Sin oferta y sigue.
            Pantalla.FUERA_DE_RANGO -> tocar(deRegreso(Fin.SIN_OFERTA, fueraDeRango(aviso(vs, FUERA_DE_RANGO_PAX))), vs, aceptar, false, nombreP, "ACEPTAR")
            Pantalla.SIN_PLAZOS -> when {
                // El mismo aviso, que no se cerró con «ACEPTAR»: otra vez, sin contarlo.
                reintento -> tocar(e.copy(tocadoMs = ahoraMs, reintentos = 1), vs, aceptar, false, nombreP, "ACEPTAR")
                // v546 · Como Angel: «ACEPTAR» y otra vez «Continuar» en la explicación del atraso.
                e.plazos < REINTENTOS_BLOQUEO -> tocar(hacia(Paso.ATRASO) { copy(plazos = plazos + 1) }, vs, aceptar, false, nombreP, "ACEPTAR")
                else -> {
                    val m = dijo(aviso(vs, SIN_PLAZOS_PAX), e.paso, e.plazos + 1)
                    tocar(deRegreso(Fin.DETENIDO, m).copy(plazos = e.plazos + 1), vs, aceptar, false, nombreP, "ACEPTAR")
                }
            }
            Pantalla.NO_ENCONTRADO -> tocar(deRegreso(Fin.NO_ENCONTRADO), vs, aceptar, false, nombreP, "ACEPTAR")
            Pantalla.NO_PORTAFOLIO -> tocar(deRegreso(Fin.NO_PORTAFOLIO), vs, indiceDe(vs, "btnNegative"), false, nombreP, "Cancelar")
            Pantalla.BUSQUEDA -> {
                // Tocar otra vez su resultado (el primer toque no lo abrió).
                val suyas = suyas(vs, e.digitos)
                if (suyas.size == 1) tocar(hacia(Paso.ABRIR), vs, suyas[0], false, nombreP, "su resultado") else detener(e, noPaso(nombreP, e.paso))
            }
            Pantalla.CONSULTANDO, Pantalla.CALCULANDO, Pantalla.SIN_INTERNET -> e to ESPERAR
            Pantalla.CONTRASENA -> detener(e, CONTRASENA)
            Pantalla.CU_INVALIDO, Pantalla.TABLERO, Pantalla.OFERTA_VACIA, Pantalla.OTRA -> rara(e, nombreP, ahoraMs)
        }
    }

    /**
     * v545 · Después de «ACEPTAR» en el aviso «no puedes recibir abonos» (v546: o en el de cobertura): en
     * «Búsqueda de clientes», una pausa de PAUSA_OTRA_VEZ_MS y otra vez su resultado (el único con su C.U.). Si
     * el aviso sigue (no tomó el toque), «ACEPTAR» otra vez a los REINTENTO_MS. Lo demás, como cualquier
     * pantalla que no es la que sigue.
     */
    private fun otraVez(
        e: Estado, vs: List<Vista>, p: Pantalla, nombreP: String, ahoraMs: Long, quieta: Boolean, vencido: Boolean,
    ): Pair<Estado, Accion> = when (p) {
        Pantalla.BLOQUEO, Pantalla.SIN_COBERTURA -> when {
            quieta && ahoraMs - e.tocadoMs >= REINTENTO_MS ->
                tocar(e.copy(tocadoMs = ahoraMs, tocadoEn = p), vs, indiceDe(vs, "button1"), false, nombreP, "ACEPTAR")
            vencido -> detener(e, noPaso(nombreP, e.paso))
            else -> e to ESPERAR
        }
        Pantalla.BUSQUEDA -> when {
            !quieta || ahoraMs - e.tocadoMs < PAUSA_OTRA_VEZ_MS -> if (vencido) detener(e, noPaso(nombreP, e.paso)) else e to ESPERAR
            else -> {
                val suyas = suyas(vs, e.digitos)
                if (suyas.size != 1) {
                    detener(e, SIN_RESULTADO_OTRA_VEZ)
                } else {
                    val e2 = e.copy(paso = Paso.ABRIR, pasoDesdeMs = ahoraMs, tocadoMs = ahoraMs, tocadoEn = p, reintentos = 0)
                    tocar(e2, vs, suyas[0], false, nombreP, "su resultado")
                }
            }
        }
        else -> rara(e, nombreP, ahoraMs)
    }

    /** Ya tocó el plan: una pausa y «Continuar». */
    private fun elegir(
        e: Estado, vs: List<Vista>, p: Pantalla, nombreP: String, ahoraMs: Long, quieta: Boolean, vencido: Boolean,
    ): Pair<Estado, Accion> {
        // v555 · Un aviso con «Cancelar» sin nombre propio, también al elegir el plan.
        if (p == Pantalla.NO_PORTAFOLIO || p == Pantalla.AVISO) {
            return if (quieta) actuar(e, vs, p, nombreP, ahoraMs, reintento = false) else e to ESPERAR
        }
        if (p != Pantalla.PLANES) return rara(e, nombreP, ahoraMs)
        if (ahoraMs - e.tocadoMs < PAUSA_PLAN_MS) return e to ESPERAR
        val i = vs.indexOfFirst { it.id == "btnContinuar" }
        if (i >= 0 && !vs[i].activo) return if (vencido) detener(e, noPaso(nombreP, e.paso)) else e to ESPERAR
        val e2 = e.copy(paso = Paso.ATRASO, pasoDesdeMs = ahoraMs, tocadoMs = ahoraMs, tocadoEn = p)
        return tocar(e2, vs, i, false, nombreP, "Continuar")
    }

    /** De regreso: «atrás» una vez por pantalla, esperando a que cambie, hasta «Búsqueda de clientes». */
    private fun regreso(e: Estado, vs: List<Vista>, p: Pantalla, nombreP: String, ahoraMs: Long, quieta: Boolean): Pair<Estado, Accion> {
        val fin = e.fin ?: Fin.DETENIDO
        // Se actúa en una pantalla nueva; en la misma que se tocó, solo si no tomó el toque (REINTENTO_MS).
        val toca = quieta && (p != e.tocadoEn || ahoraMs - e.tocadoMs >= REINTENTO_MS)
        return when (p) {
            // v546 · Lo que se contesta lo dejó dicho actuar() (bloqueado, sin oferta, lo que dijo la PAX); si no, el de siempre.
            Pantalla.BUSQUEDA ->
                if (!quieta) e to ESPERAR
                else terminar(e, fin, e.mensaje.ifBlank { textoFin(fin, e.esp) })
            Pantalla.BLOQUEO, Pantalla.NO_ENCONTRADO, Pantalla.SIN_COBERTURA, Pantalla.FUERA_DE_RANGO, Pantalla.SIN_PLAZOS ->
                if (toca) tocar(e.copy(tocadoMs = ahoraMs, tocadoEn = p), vs, indiceDe(vs, "button1"), false, nombreP, "ACEPTAR") else e to ESPERAR
            // v555 · Y un aviso del mismo diálogo sin nombre propio (el de los abonos del día volvió a salir sobre la lista vacía).
            Pantalla.NO_PORTAFOLIO, Pantalla.SIN_PLANES_AVISO, Pantalla.AVISO ->
                if (toca) tocar(e.copy(tocadoMs = ahoraMs, tocadoEn = p), vs, indiceDe(vs, "btnNegative"), false, nombreP, "Cancelar") else e to ESPERAR
            in SE_REGRESA -> {
                if (!quieta) return e to ESPERAR
                if (!toca && e.atras > 0) return e to ESPERAR
                if (e.atras >= MAX_ATRAS) return detener(e, sinRegreso(nombreP))
                e.copy(atras = e.atras + 1, tocadoMs = ahoraMs, tocadoEn = p) to Accion(Hacer.ATRAS)
            }
            else -> rara(e, nombreP, ahoraMs)
        }
    }

    // ── El pedido y la respuesta (Firebase) ──────────────────────────

    /** El paso de una respuesta que no lo trae, y el de una que se contesta antes de empezar (apagada u ocupado). */
    const val SIN_PASO = "sin paso"
    const val ANTES = "antes de empezar"

    data class Pedido(val id: String, val cliente: String, val digitos: String, val ms: Long?)

    data class Respuesta(val id: String, val fin: Fin, val esp: Boolean, val paso: String, val m: String)

    private fun numero(v: Any?): Long? = when (v) {
        is Number -> v.toLong()
        is String -> v.trim().toLongOrNull()
        else -> null
    }

    private fun mapa(v: Any?): Map<*, *>? = v as? Map<*, *>

    /** Lo que escribe el celular en `revisar` (sin la hora: la pone el servidor). */
    fun aPedido(id: String, cliente: String, digitos: String): Map<String, Any?> =
        linkedMapOf("id" to id, "c" to cliente, "n" to digitos)

    /** El pedido que está en `lecturaPax` (todo el nodo), o null. */
    fun pedido(valor: Any?): Pedido? {
        val m = mapa(mapa(valor)?.get(PEDIDO)) ?: return null
        val id = (m["id"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val c = (m["c"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val n = TecladoPax.digitos(m["n"]?.toString()).takeIf { it.isNotEmpty() } ?: return null
        return Pedido(id, c, n, numero(m["ms"]))
    }

    /** Lo que escribe el Bluebird en `revisado` (sin la hora). Ningún texto vacío. */
    fun aRespuesta(r: Respuesta): Map<String, Any?> = linkedMapOf(
        "id" to r.id, "fin" to r.fin.clave, "esp" to r.esp,
        "paso" to r.paso.ifBlank { SIN_PASO }, "m" to r.m.ifBlank { textoFin(r.fin, r.esp) },
    )

    fun respuesta(valor: Any?): Respuesta? {
        val m = mapa(mapa(valor)?.get(RESPUESTA)) ?: return null
        val id = (m["id"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val fin = fin(m["fin"] as? String) ?: return null
        val esp = m["esp"] == true
        val paso = (m["paso"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: SIN_PASO
        val texto = (m["m"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: textoFin(fin, esp)
        return Respuesta(id, fin, esp, paso, texto)
    }

    /** ¿El pedido es de antes del último latido del lector por más de VIGENCIA_MS? */
    fun vencido(p: Pedido, lectorMs: Long?): Boolean = p.ms != null && lectorMs != null && p.ms + VIGENCIA_MS < lectorMs

    /** ¿El lector del Bluebird sabe hacer el recorrido? (su latido dice DESDE_VERSION o más). */
    fun hayLector(l: LecturaPax.Lector?): Boolean = (PaxBluebird.version(l?.build) ?: 0) >= DESDE_VERSION

    // ── Los textos ───────────────────────────────────────────────────

    const val CONTRASENA = "La PAX pidió la contraseña. Escríbela, deja abierta «Búsqueda de clientes» y toca «Seguir»."
    const val APAGADA = "La revisión está apagada en este APK."
    const val OCUPADO = "El Bluebird está revisando campañas: detén la revisión en la hoja «Campañas»."
    const val VARIOS_RESULTADOS = "Salió más de un resultado con su C.U.: no toqué ninguno."
    const val NO_SALIO = "Su C.U. no salió en los resultados de la PAX."
    const val NO_BUSCO = "La PAX no buscó el número en 15 s. Revisa el Bluebird y toca «Seguir»."
    const val SIN_CUANTOS = "No pude leer cuántos planes tiene en «Pago de otra cantidad»."
    const val SIN_BUSCAR = "No pude darle buscar en la PAX: el Bluebird necesita Android 11 o más."
    const val SIN_PANTALLA = "El Bluebird no deja ver su pantalla: revisa que esté prendido y desbloqueado."
    const val CU_INVALIDO =
        "La PAX dijo «Debes capturar un CU válido»: el número quedó sin guiones. Toca «ACEPTAR» en el Bluebird y luego «Seguir»."
    const val SIN_RESULTADO_OTRA_VEZ =
        "Iba a abrirlo otra vez por el aviso «no puedes recibir abonos» y no encontré su resultado (uno solo, con su C.U.) en «Búsqueda de clientes»: no toqué nada."

    /** v546 · Lo que dicen los avisos (grabación del 4-dic, tal cual, con el «puedieron» de la PAX), si el suyo no trae texto. */
    const val SIN_COBERTURA_PAX = "No se cuenta con cobertura para realizar la operación"
    const val FUERA_DE_RANGO_PAX = "El pago semanal debe de estar dentro del rango permitido"
    const val SIN_PLAZOS_PAX = "No se puedieron consultar los plazos para el plan. Valida tu conexion a internet"

    fun textoFin(fin: Fin, esp: Boolean): String = when (fin) {
        Fin.OFERTA -> if (esp) "Leí su oferta. Tenía «Campaña especial»: revísala a mano." else "Leí su oferta."
        Fin.SIN_PLANES -> "El banco no tiene planes para él."
        Fin.CON_PLAN -> "Ya tiene un plan de pago."
        Fin.BLOQUEADO -> "La PAX no deja recibirle abonos por el momento."
        Fin.NO_PORTAFOLIO -> "La PAX dice que no pertenece a tu portafolio."
        Fin.NO_ENCONTRADO -> "La PAX no lo encontró por su número."
        Fin.SIN_OFERTA -> "La PAX no calculó su oferta."
        Fin.AL_CORRIENTE ->
            if (esp) "Su atraso está en $0: no abrí sus planes. Tenía «Campaña especial»: revísala a mano."
            else "Su atraso está en $0: no abrí sus planes."
        Fin.DETENIDO -> "La revisión se detuvo."
    }

    /**
     * v546 · El texto del aviso (#message) para citarlo: en un renglón, sin el punto final y con tope; si no trae,
     * `siNo`. Los avisos de la PAX no traen datos del cliente (son los de la grabación, siempre iguales).
     */
    fun aviso(vs: List<Vista>, siNo: String): String =
        textoDeId(vs, "message").replace(Regex("\\s+"), " ").trim().removeSuffix(".").trim().take(160).ifEmpty { siNo }

    /**
     * v555 · El mensaje del aviso a la vista para citarlo: el #tvMsg de los diálogos con «Cancelar» (los de «no pertenece»)
     * o el #message de los de «ACEPTAR», en un renglón, sin el punto final y con tope; null si no trae. Un aviso que no
     * conoce puede traer su nombre («Se enviará una notificación a…»): va a la base del gestor y a la hoja de su celular
     * (GalaEstado), como el resto de la revisión; nunca al servidor de mensajes.
     */
    fun mensajeDeAviso(vs: List<Vista>): String? =
        listOf("tvMsg", "message").map { textoDeId(vs, it) }.firstOrNull { it.isNotBlank() }
            ?.replace(Regex("\\s+"), " ")?.trim()?.removeSuffix(".")?.trim()?.take(160)?.takeIf { it.isNotEmpty() }

    /** v555 · Sin oferta por un aviso: «La PAX no calculó su oferta: dijo «…».»; sin texto, «La PAX no calculó su oferta.». */
    fun sinOferta(aviso: String?): String {
        val a = aviso?.trim().orEmpty()
        val base = textoFin(Fin.SIN_OFERTA, false)
        return if (a.isEmpty()) base else base.removeSuffix(".") + ": dijo «" + a + "»."
    }

    /** v546 · Sin oferta: «La PAX no calculó su oferta: dijo «El pago semanal…».». */
    fun fueraDeRango(aviso: String): String = sinOferta(aviso.trim().ifEmpty { FUERA_DE_RANGO_PAX })

    /**
     * v546 · Se detiene por un aviso que siguió después de los reintentos, con el paso en que salió (en el mensaje: al
     * contestar, el paso ya es el del regreso) y cuántas veces lo intentó.
     */
    fun dijo(aviso: String, paso: Paso, veces: Int): String {
        val cuantas = if (veces > 1) " (lo intenté $veces veces)" else ""
        return "La PAX dijo «" + aviso.trim().ifEmpty { "un aviso sin texto" } + "» en el paso «${paso.nombre}»$cuantas. Toca «Seguir» para intentarlo otra vez."
    }

    /** v545 · Bloqueado, con cuántas veces salió el aviso (con 1, el de siempre). */
    fun textoBloqueado(veces: Int): String =
        if (veces <= 1) textoFin(Fin.BLOQUEADO, false)
        else "La PAX no deja recibirle abonos por el momento: lo intenté $veces veces."

    fun quedoEn(pantalla: String, paso: Paso): String = "La PAX quedó en «$pantalla» en el paso «${paso.nombre}»."

    fun noPaso(pantalla: String, paso: Paso): String =
        "La PAX no pasó de «$pantalla» en " + (PANTALLA_MS / 1000) + " s (paso «${paso.nombre}»)."

    fun consultaLarga(pantalla: String, paso: Paso): String =
        "La PAX se quedó en «$pantalla» más de " + (CONSULTA_MS / 1000) + " s (paso «${paso.nombre}»)."

    fun noEsBusqueda(pantalla: String): String =
        "Para empezar, la PAX tiene que estar en «Búsqueda de clientes» (está en «$pantalla»). Déjala ahí y toca «Seguir»."

    fun sinRegreso(pantalla: String): String =
        "No pude regresar a «Búsqueda de clientes»: quedó en «$pantalla» después de $MAX_ATRAS «atrás»."

    fun noEncontre(que: String, pantalla: String): String = "No encontré «$que» en «$pantalla»: no toqué nada."

    fun noPermitido(que: String, pantalla: String): String =
        "Iba a tocar «$que» en «$pantalla» y no está en la lista de lo que se puede tocar: no lo toqué."

    fun noEscribio(motivo: String): String = motivo.trim().ifEmpty { "No pude escribir el número en la PAX." }
}
