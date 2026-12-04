package mx.controla.convau

import android.content.Context
import com.getcapacitor.JSObject
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.database.DataSnapshot
import com.google.firebase.database.DatabaseError
import com.google.firebase.database.FirebaseDatabase
import com.google.firebase.database.ValueEventListener

/**
 * PUENTE NATIVO A FIREBASE — primera pieza de la migración del SDK.
 *
 * PARA QUÉ SIRVE ESTO, EN UNA LÍNEA: hoy el único que habla con
 * Firebase es el WebView, vía el SDK Web dentro de `index.html`. Esta
 * pieza abre una SEGUNDA conexión, nativa, en paralelo — misma base de
 * datos, mismas reglas, mismas credenciales — para que el sistema
 * operativo, y no el WebView, sea quien mantenga viva la sesión y
 * cachee los datos con mala señal. Es el trabajo de fondo que hace
 * posible apagar el WebView el día que ya no haga falta para nada más.
 *
 * ALCANCE DE ESTE SEGUNDO TRAMO, TAMBIÉN ACOTADO A PROPÓSITO: se
 * enciende la persistencia en disco (lo único que el SDK Web no puede
 * hacer y la razón de fondo de toda la migración) y se reconstruye
 * `clientes/` COMPLETO — pero en modo SOMBRA: el resultado no se le
 * entrega a nadie, se reduce a huellas y solo sirve para compararlo
 * contra lo que JS ya tiene. NO escribe en Firebase — todo
 * `push`/`update`/`remove` sigue siendo 100% JS (salvo, desde la v417,
 * los cobros y los compromisos: ver ESCRITURAS NATIVAS al final). NO reemplaza el
 * listener de JS sobre `clientes/`, que sigue siendo la única fuente
 * real que alimenta `DB`, `renderHoy`, `renderClientes` y todo lo
 * demás. NO toca `_gemRutaSet`, `_gemRutaParadaUpdate` ni
 * `_gemRutaListen`.
 *
 * POR QUÉ COMPARAR ANTES DE CAMBIAR LA FUENTE: `DB` alimenta todas las
 * pantallas y el cálculo de saldos. Si la reconstrucción nativa
 * difiriera del `snap.val()` del SDK Web aunque fuera en cómo queda un
 * número, no fallaría una pantalla: fallarían todas a la vez y sin
 * señal de qué pasó. El tramo que corte el listener de JS hacia el
 * lado nativo es el de verdad riesgoso, y solo tiene sentido darlo
 * cuando el espejo lleve tiempo saliendo idéntico en campo.
 *
 * CÓMO SE VERIFICA SIN COMPUTADORA: el resultado de este puente se lee
 * en Ajustes -> Permisos, en el mismo bloque de diagnóstico que ya
 * existe para cámara y ubicación, con el mismo botón de "Compartir
 * diagnóstico completo" que Angel ya conoce. No hace falta ADB.
 *
 * UN PROYECTO POR GESTOR, NO UNO SOLO: cada gestor tiene el suyo (ver
 * GESTORES en index.html). El SDK nativo replica eso con un FirebaseApp
 * CON NOMBRE por gestor ("nativo-" + el id del gestor; la lista buena
 * es CONFIGS, aquí abajo, y NO se repite en esta nota: la que estaba
 * escrita a mano se quedó corta al llegar el quinto), construido a mano
 * con FirebaseOptions —
 * NO con google-services.json ni el plugin de Gradle asociado, que
 * asumen un solo proyecto por app y que Angel no podría generar ni
 * subir sin computadora. Los valores de cada proyecto son los MISMOS
 * que ya viajan en `GESTORES` dentro de `index.html`: duplicarlos aquí
 * no amplía la exposición del APK, porque ya viajaban completos antes
 * de esta pieza. La protección real son las reglas de Firebase
 * (`auth != null`), no que el valor esté oculto.
 */
object FirebaseNativeBridge {

    private data class ConfigGestor(
        val apiKey: String,
        val appId: String,
        val databaseUrl: String,
        val projectId: String,
        val storageBucket: String,
        val messagingSenderId: String
    )

    // Mismos valores que GESTORES en www/index.html. Si esos valores
    // cambian alguna vez (rotación de llave, proyecto nuevo), este
    // mapa se actualiza a mano junto con ellos — no hay forma de leer
    // la config de JS desde Kotlin antes de que el WebView exista.
    private val CONFIGS = mapOf(
        "angel" to ConfigGestor(
            apiKey = "AIzaSyCO2_1dcB5qkg0u6LiD9nPR7NA5C4XdS1A",
            appId = "1:480665523847:web:df3145324a22de97d70a22",
            databaseUrl = "https://ruta-angel-default-rtdb.firebaseio.com",
            projectId = "ruta-angel",
            storageBucket = "ruta-angel.firebasestorage.app",
            messagingSenderId = "480665523847"
        ),
        "garcia" to ConfigGestor(
            apiKey = "AIzaSyBQ6QVma5mkPG8dPs40-DSdZbpl1_irIKI",
            appId = "1:758236144221:web:f82461bcc4f4932deb63b4",
            databaseUrl = "https://cobrador-5be5f-default-rtdb.firebaseio.com",
            projectId = "cobrador-5be5f",
            storageBucket = "cobrador-5be5f.firebasestorage.app",
            messagingSenderId = "758236144221"
        ),
        "romero" to ConfigGestor(
            apiKey = "AIzaSyC_hswlJboeitnCbv8i4c7HPlg3u1FZarI",
            appId = "1:261777075334:web:579d3b2dbbde57ec567507",
            databaseUrl = "https://cobrador-2-90e02-default-rtdb.firebaseio.com",
            projectId = "cobrador-2-90e02",
            storageBucket = "cobrador-2-90e02.firebasestorage.app",
            messagingSenderId = "261777075334"
        ),
        "camacho" to ConfigGestor(
            apiKey = "AIzaSyBx2yFF6it0Ph862rWdRws0h7tE6Th3BYU",
            appId = "1:448841820205:web:b6b5e4566623de4d1070a4",
            databaseUrl = "https://camacho-6356f-default-rtdb.firebaseio.com",
            projectId = "camacho-6356f",
            storageBucket = "camacho-6356f.firebasestorage.app",
            messagingSenderId = "448841820205"
        ),
        "josue" to ConfigGestor(
            apiKey = "AIzaSyA7ep6GaIs0p17MpUdAwUwL6bdlRwg9MyU",
            appId = "1:804914133909:web:b3cb83098c0fbe9792149c",
            databaseUrl = "https://josue-garza-default-rtdb.firebaseio.com",
            projectId = "josue-garza",
            storageBucket = "josue-garza.firebasestorage.app",
            messagingSenderId = "804914133909"
        ),
        "angeldos" to ConfigGestor(
            apiKey = "AIzaSyBGeE1yaRXnrpI42eHi4cvub6XL1oHv3no",
            appId = "1:654394548879:web:e136005a3314c9779906fa",
            databaseUrl = "https://xddd-b9f40-default-rtdb.firebaseio.com",
            projectId = "xddd-b9f40",
            storageBucket = "xddd-b9f40.firebasestorage.app",
            messagingSenderId = "654394548879"
        )
    )

    // ── Estado de diagnóstico. @Volatile porque los listeners de
    //    Firebase pueden avisar desde un hilo distinto al que lee
    //    diagnostico() — más barato que dudarlo que confirmarlo. ──
    @Volatile private var gestorPreparado: String = ""
    @Volatile private var conectado: Boolean = false
    @Volatile private var autenticado: Boolean = false
    @Volatile private var errorAuth: String = ""
    @Volatile private var conteoClientes: Int = -1
    @Volatile private var ultimaLecturaClientes: Long = 0L
    @Volatile private var listenerClientesInstalado: String = ""

    /**
     * La escucha viva sobre /clientes y la referencia donde está puesta.
     *
     * ═══ SIN ESTO, CAMBIAR DE GESTOR DEJABA DOS CORRIENDO ═══
     * observarClientes() se protegía con listenerClientesInstalado, pero
     * esa guardia solo evitaba instalar DOS VECES la del MISMO gestor.
     * Al cambiar de gestor —que recarga el WebView con location.reload()
     * pero NO reinicia el proceso de Android, así que este objeto
     * sobrevive— se instalaba la del gestor nuevo sin quitar la del
     * anterior.
     *
     * Quedaban dos ValueEventListener vivos sobre dos bases distintas,
     * los dos escribiendo conteoClientes y las huellas: el diagnóstico
     * bailaba entre dos carteras. Y peor, el keepSynced del gestor viejo
     * seguía encendido, sincronizando en segundo plano una cartera que
     * ya nadie mira — datos y batería, todo el día.
     */
    @Volatile private var refClientes: com.google.firebase.database.DatabaseReference? = null
    @Volatile private var escuchaClientes: ValueEventListener? = null

    // ── Segundo tramo: espejo de `clientes/` y persistencia ──
    @Volatile private var persistencia: String = "sin activar"
    @Volatile private var huellaGlobal: String = ""

    // ── SEGUNDO ESPEJO: LOS CÁLCULOS, NO SOLO LOS DATOS ─────────────
    //
    // El espejo de huellas responde "¿el lado nativo lee los mismos
    // bytes?". Es necesario y no es suficiente: lo que rompería la app
    // al cortar el listener no es que un byte difiera, es que un saldo
    // salga distinto o que un cliente pase de vencido a activo.
    //
    // Este segundo espejo corre Cartera.kt —el núcleo portado desde el
    // JS— sobre los datos nativos, y publica un resumen que JS puede
    // comparar contra el suyo: cuántos vencidos, cuántos activos,
    // cuántos liquidados, la suma de saldos y la de atrasos.
    //
    // POR QUÉ AGREGADOS Y NO CLIENTE POR CLIENTE: un resumen de seis
    // números viaja barato y basta para detectar cualquier divergencia
    // real — si un solo cliente cambia de estado, el conteo cambia; si
    // un saldo se calcula mal, la suma cambia. Mandar 400 fichas por el
    // puente para comparar sería caro y no diría más.
    //
    // SIGUE SIN ENTREGARSE A NADIE. Estos números no alimentan ninguna
    // pantalla: solo se leen desde Ajustes → Permisos para decidir si
    // el corte es seguro.
    @Volatile private var resumenCalculo: JSObject? = null

    // ── TERCER ESPEJO: EL CONTRATO DE HOY (v412) ────────────────────
    //
    // La cartera nativa en la forma que usa HoyContrato. La lee
    // EspejoHoy para armar Hoy del lado nativo y compararlo contra lo
    // que manda JS. Lista inmutable que se REEMPLAZA entera en cada
    // lectura: el hilo del espejo la lee sin candados y nunca ve una a
    // medio llenar. null = todavía no hay lectura de ESTE gestor.
    @Volatile private var clientesHoy: List<HoyContrato.Cliente>? = null

    /** Para EspejoHoy. null si el lado nativo todavía no leyó nada. */
    fun clientesParaEspejo(): List<HoyContrato.Cliente>? = clientesHoy

    // ── LA CARTERA CRUDA, PARA LOS DEMÁS ESPEJOS (v417) ─────────────
    //
    // Cada cliente tal como lo guarda Firebase (clave + el mapa que da
    // DataSnapshot.value: String, Long, Double, Boolean, List, Map), en
    // el orden de las claves. Cada espejo arma su propio modelo desde
    // aquí en vez de pedirle a este archivo uno a medida: así un espejo
    // nuevo no toca el puente. Misma disciplina que clientesHoy: lista
    // inmutable que se reemplaza entera; null = aún no hay lectura de
    // ESTE gestor.
    @Volatile private var clientesCrudos: List<Pair<String, Map<String, Any?>>>? = null

    /** Para Espejos. null si el lado nativo todavía no leyó nada. */
    fun clientesCrudosParaEspejo(): List<Pair<String, Map<String, Any?>>>? = clientesCrudos
    // Huella por cliente. Se guarda para poder señalar CUÁL difiere
    // cuando la huella global no coincide: sin esto, un "no coincide"
    // no se puede investigar sin computadora, que es justo lo que este
    // proyecto no tiene.
    private val huellas = java.util.concurrent.ConcurrentHashMap<String, String>()
    private val basesPreparadas = java.util.Collections.synchronizedSet(mutableSetOf<String>())

    /**
     * PERSISTENCIA EN DISCO — la razón de fondo de toda esta migración.
     *
     * El SDK Web que usa el WebView NO puede hacer esto: no existe
     * persistencia en disco para Realtime Database en navegador. Por eso
     * la app carga hoy un caché a mano en localStorage
     * (_guardarCacheCartera/_leerCacheCartera) para no dejar la pantalla
     * vacía con mala señal. El SDK nativo sí la trae, mantenida por el
     * sistema operativo, y sobrevive a que Android mate el proceso.
     *
     * setPersistenceEnabled() REVIENTA si se llama después de haber
     * usado esa instancia de FirebaseDatabase, así que va aquí, pegado a
     * la creación de la app y antes de cualquier getReference(), y una
     * sola vez por gestor. El conjunto de nombres ya preparados existe
     * porque appPara() se llama varias veces (arranque y login) y la
     * segunda vez la base ya está en uso.
     */
    private fun prepararBase(appLocal: FirebaseApp, gestorId: String) {
        if (!basesPreparadas.add(gestorId)) return
        try {
            FirebaseDatabase.getInstance(appLocal).setPersistenceEnabled(true)
            persistencia = "activa"
        } catch (t: Throwable) {
            // Ya estaba en uso, o ya estaba activada por otra vía. No es
            // motivo para tumbar nada: la app funciona igual sin caché.
            persistencia = "no se pudo activar: " + (t.message ?: "?")
        }
    }

    private fun appPara(context: Context, gestorId: String): FirebaseApp? {
        val cfg = CONFIGS[gestorId] ?: return null
        val nombre = "nativo-$gestorId"
        val appLocal = try {
            FirebaseApp.getInstance(nombre)
        } catch (_: IllegalStateException) {
            try {
                val opciones = FirebaseOptions.Builder()
                    .setApiKey(cfg.apiKey)
                    .setApplicationId(cfg.appId)
                    .setDatabaseUrl(cfg.databaseUrl)
                    .setProjectId(cfg.projectId)
                    .setStorageBucket(cfg.storageBucket)
                    .setGcmSenderId(cfg.messagingSenderId)
                    .build()
                FirebaseApp.initializeApp(context.applicationContext, opciones, nombre)
            } catch (t: Throwable) {
                errorAuth = "no se pudo inicializar FirebaseApp: " + (t.message ?: "?")
                null
            }
        }
        if (appLocal != null) prepararBase(appLocal, gestorId)
        return appLocal
    }

    private fun observarConectividad(database: FirebaseDatabase) {
        try {
            val ref = database.getReference(".info/connected")
            val escucha = object : ValueEventListener {
                    override fun onDataChange(snapshot: DataSnapshot) {
                        conectado = snapshot.getValue(Boolean::class.java) == true
                        avisarConexion()
                    }
                    override fun onCancelled(error: DatabaseError) {
                        conectado = false
                        avisarConexion()
                    }
                }
            ref.addValueEventListener(escucha)
            // v419: se anota para poder soltarla al cerrar sesión (soltarEscuchas).
            escuchasConexion.add(ref to escucha)
        } catch (err: Throwable) {
            // Solo diagnóstico: una falla aquí nunca debe propagarse.
            Traza.anota("FirebaseNativeBridge.onCancelled", err)
        }
    }

    /**
     * ESPEJO DE `clientes/` EN MODO SOMBRA — segundo tramo.
     *
     * El primer tramo solo contaba registros. Este los reconstruye
     * COMPLETOS, campo por campo, pero NO se los entrega a nadie: el
     * resultado se reduce a una huella por cliente y una huella global,
     * y lo único que sale de aquí son esas huellas. La pantalla la sigue
     * alimentando el listener de JS sobre `clientes/`, sin un solo
     * cambio.
     *
     * POR QUÉ ASÍ Y NO CAMBIANDO YA LA FUENTE: `DB` alimenta renderHoy,
     * renderClientes, Cartera, Ruta, Agenda, el motor de mensajes y el
     * cálculo de saldos. Si la reconstrucción nativa difiere del
     * `snap.val()` del SDK Web aunque sea en cómo queda un número, no
     * falla una pantalla: fallan todas a la vez y sin señal de qué pasó.
     * Comparar primero cuesta una entrega y convierte ese riesgo en un
     * dato que se lee en Ajustes -> Permisos.
     *
     * REGLAS DE NORMALIZACIÓN — tienen que ser IDÉNTICAS a las de
     * _fbHuellaCliente() en index.html, o la comparación acusaría
     * diferencias que no existen:
     *   · campo ausente o nulo -> se omite por completo
     *   · booleano             -> "true" / "false"
     *   · número entero        -> dígitos, sin punto decimal
     *   · número con decimales -> seis decimales, punto como separador
     *   · texto                -> tal cual
     *   · objeto o lista       -> "obj:" + cuántos hijos tiene
     * Lo último es a propósito: el historial de pagos de un cliente
     * puede traer decenas de entradas y no aporta nada arrastrarlas
     * completas — lo que importa es detectar si el lado nativo ve el
     * mismo número de entradas, no repetir su contenido.
     */
    private fun normalizar(valor: Any?): String? {
        return when (valor) {
            null -> null
            is Boolean -> valor.toString()
            is Long -> valor.toString()
            is Int -> valor.toString()
            is Double -> {
                if (valor.isNaN() || valor.isInfinite()) "0"
                // El tope de 9e15 no es decorativo: pasado ese punto JS
                // ya no puede representar el entero exacto, así que las
                // dos huellas dejarían de coincidir por un redondeo del
                // que ninguno de los dos lados tiene la culpa.
                else if (valor == Math.floor(valor) && Math.abs(valor) < 9.0E15) {
                    valor.toLong().toString()
                } else {
                    // SEIS decimales y no dos: domLat/domLng son
                    // coordenadas, y con dos decimales (~1.1 km) la
                    // huella daría por iguales dos ubicaciones que no
                    // lo son. Con seis, la comparación distingue metros.
                    String.format(java.util.Locale.US, "%.6f", valor)
                }
            }
            is Map<*, *> -> "obj:" + valor.size
            is List<*> -> "obj:" + valor.size
            else -> valor.toString()
        }
    }

    private fun huellaDe(clienteSnap: DataSnapshot): String {
        val campos = sortedMapOf<String, String>()
        for (campo in clienteSnap.children) {
            val nombre = campo.key ?: continue
            val texto = normalizar(campo.value) ?: continue
            campos[nombre] = texto
        }
        val sb = StringBuilder()
        for ((nombre, texto) in campos) {
            if (sb.isNotEmpty()) sb.append(';')
            sb.append(nombre).append('=').append(texto)
        }
        return sb.toString()
    }

    /**
     * FNV-1a de 32 bits. Se eligió por ser corto de escribir dos veces
     * (aquí y en JS) sin margen de que las dos versiones se separen —
     * cualquier hash de librería habría sido imposible de reproducir
     * igual del lado del WebView. No es criptográfico y no necesita
     * serlo: solo tiene que cambiar cuando cambien los datos.
     */
    private fun fnv1a(texto: String): String {
        // .toInt() y no un literal negativo escrito a mano: el patrón de
        // bits queda idéntico a 0x811c9dc5 sin que nadie tenga que
        // convertirlo mentalmente a complemento a dos y equivocarse.
        var h = 0x811c9dc5.toInt()
        for (i in texto.indices) {
            h = h xor texto[i].code
            h *= 16777619
        }
        return java.lang.Long.toHexString(h.toLong() and 0xFFFFFFFFL).padStart(8, '0')
    }

    /**
     * Corre Cartera.kt sobre lo que ve el lado nativo.
     *
     * LA HORA SE FIJA UNA VEZ para todo el lote. Si cada cliente leyera
     * el reloj por su cuenta, un lote que tarde en procesarse podría
     * cruzar la medianoche a la mitad y dar dos resultados distintos en
     * la misma pasada — y esa diferencia se leería como una divergencia
     * del port cuando en realidad sería del reloj.
     */
    private fun calcularResumen(snapshot: DataSnapshot): JSObject {
        val ahora = System.currentTimeMillis()
        var vencidos = 0; var activos = 0; var liquidados = 0; var rutas = 0
        var sumaSaldo = 0L; var sumaAtraso = 0L; var sinFecha = 0
        for (nodo in snapshot.children) {
            val c = aCliente(nodo)
            when (Cartera.estado(c, ahora)) {
                "vencido" -> vencidos++
                "activo" -> activos++
                "liquidado" -> liquidados++
                else -> rutas++
            }
            sumaSaldo += Cartera.saldo(c).toLong()
            val at = Cartera.atraso(c, ahora)
            if (at == null) sinFecha++ else sumaAtraso += at.toLong()
        }
        return JSObject().apply {
            put("vencidos", vencidos)
            put("activos", activos)
            put("liquidados", liquidados)
            put("rutas", rutas)
            put("sumaSaldo", sumaSaldo)
            put("sumaAtraso", sumaAtraso)
            // Los que el JS reporta con NaN. Se cuentan aparte porque
            // son el hueco conocido del código actual, no una anomalía
            // del espejo: verlos separados evita confundir las dos cosas.
            put("sinFechaInicio", sinFecha)
        }
    }

    /**
     * Un nodo de Firebase a Cartera.Cliente.
     *
     * Lee los campos con el mismo criterio permisivo que JS: lo que
     * falta vale 0 o null, nunca revienta. Un tipo inesperado en un
     * cliente no puede tumbar el resumen de los otros 400.
     */
    private fun aCliente(nodo: DataSnapshot): Cartera.Cliente {
        fun txt(k: String): String? = nodo.child(k).value?.toString()
        fun num(k: String): Int {
            val v = nodo.child(k).value ?: return 0
            return when (v) {
                is Long -> v.toInt()
                is Double -> v.toInt()
                is Int -> v
                else -> v.toString().toDoubleOrNull()?.toInt() ?: 0
            }
        }
        val hist = ArrayList<String>()
        try {
            for (h in nodo.child("historialPagos").children) {
                val f = h.child("fecha").value?.toString() ?: h.value?.toString()
                if (f != null) hist.add(f)
            }
        } catch (err: Throwable) { Traza.anota("FirebaseNativeBridge.num", err) }
        // Coordenadas: Firebase devuelve Double o Long según cómo se
        // guardaron, y un cliente sin ubicación no trae el campo. Un 0.0
        // por defecto sería PEOR que null — pondría a medio Tamaulipas
        // frente a la costa de África, y la ruta lo ordenaría tan feliz.
        fun coord(k: String): Double? {
            val v = nodo.child(k).value ?: return null
            return when (v) {
                is Double -> v
                is Long -> v.toDouble()
                is Int -> v.toDouble()
                else -> v.toString().toDoubleOrNull()
            }
        }
        return Cartera.Cliente(
            tipo = txt("tipo"),
            numeroPagos = num("numeroPagos"),
            pagosRealizados = num("pagosRealizados"),
            cuotaSemanal = num("cuotaSemanal"),
            fechaInicio = txt("fechaInicio"),
            diaPago = txt("diaPago"),
            liquidadoManual = nodo.child("liquidadoManual").value == true,
            calidadPagoManual = txt("calidadPagoManual"),
            historialPagos = hist,
            clave = nodo.key ?: "",
            zona = txt("zona"),
            domLat = coord("domLat"),
            domLng = coord("domLng"),
        )
    }

    /**
     * Un nodo de Firebase a HoyContrato.Cliente.
     *
     * Los campos de texto van CRUDOS: `c.telefono||''` en JS deja pasar
     * un número como número, y convertirlo aquí a texto haría que el
     * espejo acusara una diferencia que la pantalla no tiene.
     *
     * La cuota y los montos, como Double y sin truncar: Cartera.Cliente
     * guarda la cuota como Int (le basta para saldos), pero Hoy la
     * enseña, y "$304.5" no es "$304".
     */
    private fun aClienteHoy(nodo: DataSnapshot, base: Cartera.Cliente): HoyContrato.Cliente {
        fun numero(v: Any?): Double? = when (v) {
            is Double -> v
            is Long -> v.toDouble()
            is Int -> v.toDouble()
            is Float -> v.toDouble()
            is String -> v.trim().toDoubleOrNull()
            else -> null
        }
        val pagos = ArrayList<HoyContrato.Pago>()
        for (h in nodo.child("historialPagos").children) {
            // Un pago que no es objeto (un texto suelto de un formato
            // viejo) no tiene .fecha en JS: nunca cuenta como cobro de hoy.
            pagos.add(HoyContrato.Pago(h.child("fecha").value as? String, numero(h.child("monto").value)))
        }
        return HoyContrato.Cliente(
            base = base,
            nombre = nodo.child("nombre").value,
            numCliente = nodo.child("numCliente").value,
            domicilio = nodo.child("domicilio").value,
            telefono = nodo.child("telefono").value,
            zona = nodo.child("zona").value,
            cuotaSemanal = numero(nodo.child("cuotaSemanal").value),
            pagos = pagos,
        )
    }

    private fun observarClientes(gestorId: String, appLocal: FirebaseApp) {
        if (listenerClientesInstalado == gestorId) return

        // Se suelta la del gestor anterior ANTES de poner la nueva.
        // keepSynced(false) también: si no, la base vieja se sigue
        // sincronizando sola aunque ya nadie la escuche.
        val refVieja = refClientes
        val escuchaVieja = escuchaClientes
        if (refVieja != null && escuchaVieja != null) {
            try { refVieja.removeEventListener(escuchaVieja) } catch (err: Throwable) { Traza.anota("FirebaseNativeBridge.observarClientes", err) }
            try { refVieja.keepSynced(false) } catch (err: Throwable) { Traza.anota("FirebaseNativeBridge.observarClientes", err) }
        }
        refClientes = null
        escuchaClientes = null
        // La cartera del gestor anterior no puede compararse contra la
        // del nuevo: se suelta hasta que llegue la primera lectura.
        clientesHoy = null
        clientesCrudos = null
        // v536: y la foto de la que salen sus huellas, y la que esperaba su hilo.
        ultimaFoto = null
        fotoPendiente.set(null)

        try {
            val ref = FirebaseDatabase.getInstance(appLocal).getReference("clientes")
            // keepSynced mantiene el nodo en el caché de disco aunque no
            // haya ningún listener activo. Es lo que hace que la cartera
            // esté disponible al abrir la app sin señal, en vez de tener
            // que esperar a que responda la red.
            try { ref.keepSynced(true) } catch (err: Throwable) { Traza.anota("FirebaseNativeBridge.observarClientes", err) }
            val escucha = object : ValueEventListener {
                    override fun onDataChange(snapshot: DataSnapshot) {
                        conteoClientes = snapshot.childrenCount.toInt()
                        ultimaLecturaClientes = System.currentTimeMillis()
                        // v536 (Gala.CARTERA_EN_FONDO): se arma en el hilo de la cartera y se
                        // entrega aquí después (armarEnFondo). Lo de abajo, la v535 entera.
                        if (Gala.CARTERA_EN_FONDO && armarEnFondo(this, snapshot)) return
                        try {
                            val nuevas = sortedMapOf<String, String>()
                            for (cliente in snapshot.children) {
                                val clave = cliente.key ?: continue
                                nuevas[clave] = huellaDe(cliente)
                            }
                            val sb = StringBuilder()
                            for ((clave, huella) in nuevas) {
                                sb.append(clave).append('{').append(huella).append('}')
                            }
                            huellas.clear()
                            huellas.putAll(nuevas)
                            huellaGlobal = fnv1a(sb.toString())
                            resumenCalculo = calcularResumen(snapshot)
                        } catch (t: Throwable) {
                            errorAuth = "no se pudo armar el espejo: " + (t.message ?: "?")
                        }
                        // Tercer espejo, en su propio try: si falla, los
                        // dos de arriba siguen valiendo.
                        try {
                            val lista = ArrayList<HoyContrato.Cliente>(snapshot.childrenCount.toInt())
                            for (nodo in snapshot.children) lista.add(aClienteHoy(nodo, aCliente(nodo)))
                            clientesHoy = lista
                        } catch (t: Throwable) {
                            Traza.anota("FirebaseNativeBridge.clientesHoy", t)
                        }
                        // La cartera cruda, para los espejos de la v417.
                        try {
                            val crudos = ArrayList<Pair<String, Map<String, Any?>>>(snapshot.childrenCount.toInt())
                            for (nodo in snapshot.children) {
                                val clave = nodo.key ?: continue
                                @Suppress("UNCHECKED_CAST")
                                val valor = (nodo.value as? Map<String, Any?>) ?: emptyMap()
                                crudos.add(clave to valor)
                            }
                            clientesCrudos = crudos
                        } catch (t: Throwable) {
                            Traza.anota("FirebaseNativeBridge.clientesCrudos", t)
                        }
                        // Hoy se repinta desde aquí si su compuerta está
                        // abierta (v417, ver HoyDirecto.REPINTAR_NATIVO).
                        try { HoyDirecto.alCambiarLaCarteraNativa() } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.hoy", t) }
                        // Los avisos de las 8:00 y las 20:00 los programa
                        // Kotlin desde la v417 (AvisosNativos): cada
                        // lectura nueva los recalcula con la cartera de
                        // ahora. En su propio try: un fallo de los avisos
                        // no puede tocar la lectura.
                        try {
                            AvisosNativos.alLeerClientes()
                        } catch (t: Throwable) {
                            Traza.anota("FirebaseNativeBridge.avisos", t)
                        }
                        // Y Cartera, con la suya (v417, ver CarteraDirecto.REPINTAR_NATIVO).
                        try { CarteraDirecto.alCambiarLaCarteraNativa() } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.cartera", t) }
                        // Y quien se haya enganchado con alCambiarNodo("clientes", …) (v418).
                        avisarCambio("clientes")
                    }
                    override fun onCancelled(error: DatabaseError) {
                        errorAuth = "lectura de clientes: " + error.message
                    }
                }
            ref.addValueEventListener(escucha)
            refClientes = ref
            escuchaClientes = escucha
            listenerClientesInstalado = gestorId
        } catch (t: Throwable) {
            errorAuth = "no se pudo leer clientes: " + (t.message ?: "?")
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // v536 · LA CARTERA SE ARMA FUERA DEL HILO DE LA PANTALLA
    //        (Gala.CARTERA_EN_FONDO)
    // ═══════════════════════════════════════════════════════════════
    //
    // Firebase avisa en el hilo principal, el mismo que dibuja. Hasta la
    // v535 cada aviso de `clientes/` armaba ahí mismo los 300+ clientes tres
    // veces (clientesHoy, clientesCrudos y el resumen del segundo espejo)
    // más sus huellas: con cada cobro, cada mensaje enviado, cada cifra que
    // guarda el Bluebird, la pantalla se detenía lo que tardara eso.
    //
    // AHORA onDataChange solo deja la foto (DataSnapshot es inmutable: se
    // lee desde otro hilo sin candados) y el hilo de la cartera arma
    // clientesHoy y clientesCrudos. Si mientras tanto llegan otras, se queda
    // la más nueva: las de en medio nadie las iba a ver. La entrega vuelve
    // al hilo principal, donde Hoy, Cartera, los avisos y los oyentes de
    // alCambiarNodo("clientes") la esperaban: para ellos nada cambia, salvo
    // que llega unos milisegundos después.
    //
    // Una foto del gestor anterior que termina de armarse después del
    // cambio no se entrega: la entrega comprueba que la escucha sea la de
    // ahora (observarClientes y soltarEscuchas la cambian).
    //
    // Las huellas y el resumen solo los leen el diagnóstico y JS (con
    // WebView, para comparar): se calculan de la última foto al pedirlos
    // (huellasAlDia), una vez por foto.

    /** Uno solo, para que las fotos se armen en orden. Nunca se apaga (vive lo que el proceso). */
    private val hiloCartera: java.util.concurrent.ExecutorService by lazy {
        java.util.concurrent.Executors.newSingleThreadExecutor { r -> Thread(r, "convau-cartera").apply { isDaemon = true } }
    }
    private val principal by lazy { android.os.Handler(android.os.Looper.getMainLooper()) }

    /** La foto más nueva que el hilo todavía no toma, con la escucha que la trajo. */
    private val fotoPendiente = java.util.concurrent.atomic.AtomicReference<Pair<ValueEventListener, DataSnapshot>?>(null)

    /** La última foto entregada: de ella salen las huellas y el resumen cuando se piden. */
    @Volatile private var ultimaFoto: DataSnapshot? = null
    /** De qué foto son las huellas y el resumen ya calculados (para no repetirlos). */
    private var fotoDeLasHuellas: DataSnapshot? = null
    private val candadoHuellas = Any()

    // La medición, para Ajustes → Permisos (DiagnosticoNativo).
    @Volatile private var armadas = 0
    @Volatile private var saltadas = 0
    @Volatile private var msArmado = -1L
    @Volatile private var msArmadoMax = 0L
    @Volatile private var msEntrega = -1L
    @Volatile private var msEntregaMax = 0L

    /** onDataChange: deja la foto para el hilo de la cartera. false = no se pudo y se arma ahí, como en la v535. */
    private fun armarEnFondo(escucha: ValueEventListener, foto: DataSnapshot): Boolean {
        return try {
            if (fotoPendiente.getAndSet(escucha to foto) != null) saltadas++
            hiloCartera.execute { armarLaPendiente() }
            true
        } catch (t: Throwable) {
            fotoPendiente.set(null)
            Traza.anota("FirebaseNativeBridge.carteraEnFondo", t)
            false
        }
    }

    /** En el hilo de la cartera. Nunca lanza: un fallo aquí tumbaría la app entera. */
    private fun armarLaPendiente() {
        try {
            val (escucha, foto) = fotoPendiente.getAndSet(null) ?: return
            val t0 = System.nanoTime()
            // Cada una en su try, como en onDataChange: si una falla, la otra sigue valiendo.
            val hoy = try { armarClientesHoy(foto) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.clientesHoy", t); null }
            val crudos = try { armarCrudos(foto) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.clientesCrudos", t); null }
            val ms = (System.nanoTime() - t0) / 1_000_000L
            principal.post { entregar(escucha, foto, hoy, crudos, ms) }
        } catch (t: Throwable) {
            Traza.anota("FirebaseNativeBridge.carteraEnFondo", t)
        }
    }

    /** En el hilo principal: lo mismo que hacía onDataChange con lo armado. */
    private fun entregar(
        escucha: ValueEventListener,
        foto: DataSnapshot,
        hoy: List<HoyContrato.Cliente>?,
        crudos: List<Pair<String, Map<String, Any?>>>?,
        ms: Long,
    ) {
        try {
            // Del gestor anterior (la escucha ya se cambió o se soltó): no se entrega.
            if (escuchaClientes !== escucha) return
            val t0 = System.nanoTime()
            ultimaFoto = foto
            if (hoy != null) clientesHoy = hoy
            if (crudos != null) clientesCrudos = crudos
            try { HoyDirecto.alCambiarLaCarteraNativa() } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.hoy", t) }
            try { AvisosNativos.alLeerClientes() } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.avisos", t) }
            try { CarteraDirecto.alCambiarLaCarteraNativa() } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.cartera", t) }
            avisarCambio("clientes")
            val enPantalla = (System.nanoTime() - t0) / 1_000_000L
            msArmado = ms
            if (ms > msArmadoMax) msArmadoMax = ms
            msEntrega = enPantalla
            if (enPantalla > msEntregaMax) msEntregaMax = enPantalla
            armadas++
        } catch (t: Throwable) {
            Traza.anota("FirebaseNativeBridge.entregar", t)
        }
    }

    private fun armarClientesHoy(foto: DataSnapshot): List<HoyContrato.Cliente> {
        val lista = ArrayList<HoyContrato.Cliente>(foto.childrenCount.toInt())
        for (nodo in foto.children) lista.add(aClienteHoy(nodo, aCliente(nodo)))
        return lista
    }

    private fun armarCrudos(foto: DataSnapshot): List<Pair<String, Map<String, Any?>>> {
        val crudos = ArrayList<Pair<String, Map<String, Any?>>>(foto.childrenCount.toInt())
        for (nodo in foto.children) {
            val clave = nodo.key ?: continue
            @Suppress("UNCHECKED_CAST")
            val valor = (nodo.value as? Map<String, Any?>) ?: emptyMap()
            crudos.add(clave to valor)
        }
        return crudos
    }

    /**
     * Las huellas y el resumen del segundo espejo, de la última foto
     * entregada. Con Gala.CARTERA_EN_FONDO se calculan aquí, al pedirlos
     * (el diagnóstico, JS), una vez por foto; sin él ya los dejó
     * onDataChange. Puede correr en cualquier hilo.
     */
    private fun huellasAlDia() {
        if (!Gala.CARTERA_EN_FONDO) return
        val foto = ultimaFoto ?: return
        synchronized(candadoHuellas) {
            if (fotoDeLasHuellas === foto) return
            try {
                val nuevas = sortedMapOf<String, String>()
                for (cliente in foto.children) {
                    val clave = cliente.key ?: continue
                    nuevas[clave] = huellaDe(cliente)
                }
                val sb = StringBuilder()
                for ((clave, huella) in nuevas) {
                    sb.append(clave).append('{').append(huella).append('}')
                }
                huellas.clear()
                huellas.putAll(nuevas)
                huellaGlobal = fnv1a(sb.toString())
                resumenCalculo = calcularResumen(foto)
            } catch (t: Throwable) {
                Traza.anota("FirebaseNativeBridge.huellas", t)
            }
            fotoDeLasHuellas = foto
        }
    }

    /** v536 · Cuánto tarda la lectura de clientes, para Ajustes → Permisos. */
    private fun resumenLectura(): JSObject = JSObject().apply {
        put("enFondo", Gala.CARTERA_EN_FONDO)
        put("armadas", armadas)
        put("saltadas", saltadas)
        put("msArmado", msArmado)
        put("msArmadoMax", msArmadoMax)
        put("msEntrega", msEntrega)
        put("msEntregaMax", msEntregaMax)
        // v537 · Lo demás de cada cambio (Gala.CAMBIOS_EN_FONDO): los avisos y Clientes.
        try { put("avisos", AvisosNativos.resumenLectura()) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.resumenLectura", t) }
        try { put("clientes", CarteraSheet.resumenLectura()) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.resumenLectura", t) }
    }

    /**
     * Se llama UNA vez, al arrancar, en cuanto JS sabe qué gestor está
     * activo — no solo al iniciar sesión. Es lo que permite que la
     * sesión nativa (que Firebase Auth persiste sola en el
     * dispositivo, igual que ya hace el SDK Web) se reconecte sin
     * pedir credenciales de nuevo en cada apertura de la app.
     */
    fun activarGestor(context: Context, gestorId: String) {
        val appLocal = appPara(context, gestorId) ?: return
        gestorPreparado = gestorId
        val database = FirebaseDatabase.getInstance(appLocal)
        observarConectividad(database)
        val auth = FirebaseAuth.getInstance(appLocal)
        if (auth.currentUser != null) {
            autenticado = true
            observarClientes(gestorId, appLocal)
            observarNodos(gestorId, appLocal)
        }
    }

    /**
     * Sesión nativa, con las MISMAS credenciales que el gestor acaba
     * de escribir en el boleto de login — ver el enganche en
     * LoginSheet.kt. Deliberadamente silenciosa: nunca toca ningún
     * control de la hoja de login, nunca sustituye ni retrasa
     * doLogin() (que sigue siendo la única autenticación que el
     * gestor ve y de la que depende para entrar), y cualquier fallo
     * queda solo en el diagnóstico — jamás como un error visible en
     * pantalla. Con dos gestores casi nunca escribiendo mal su propia
     * contraseña, y con el inicio de sesión de JS como el que de
     * verdad decide si se entra o no, ese silencio es correcto.
     */
    fun iniciarSesionSilenciosa(context: Context, gestorId: String, email: String, password: String) {
        if (email.isBlank() || password.isBlank()) return
        val appLocal = appPara(context, gestorId) ?: return
        gestorPreparado = gestorId
        try {
            val auth = FirebaseAuth.getInstance(appLocal)
            observarConectividad(FirebaseDatabase.getInstance(appLocal))
            auth.signInWithEmailAndPassword(email, password)
                .addOnCompleteListener { tarea ->
                    if (tarea.isSuccessful) {
                        autenticado = true
                        errorAuth = ""
                        observarClientes(gestorId, appLocal)
                        observarNodos(gestorId, appLocal)
                    } else {
                        autenticado = false
                        errorAuth = tarea.exception?.message ?: "fallo desconocido al autenticar"
                    }
                }
        } catch (t: Throwable) {
            autenticado = false
            errorAuth = t.message ?: "excepción al iniciar sesión nativa"
        }
    }

    /** v434 · ¿Hay conexión con Firebase ahora? (`.info/connected`). Lo enseña Hoy en Gala. */
    fun estaConectado(): Boolean = conectado

    // ═══════════════════════════════════════════════════════════════
    // v534 · RECONECTAR YA (Gala.PAX_RECONECTAR)
    // ═══════════════════════════════════════════════════════════════
    //
    // El SDK reconecta solo, pero espera su turno: 1 s tras la primera
    // falla y 1.3 veces más cada vez, hasta 30 s, con un azar de 0.7
    // (RetryHelper de firebase-database 22.0.1, el del BOM 34.9.0; no
    // vigila la red). Un equipo dormido —el celular en la bolsa, el
    // Bluebird con la pantalla apagada— acumula fallas, y al despertar el
    // siguiente intento podía tardar entre 9 y 30 s. «Mandar a la PAX»
    // esperaba 8: por eso a la segunda sí salía.
    //
    // goOffline() cierra la conexión (también una que se quedó colgada) y
    // deja el reintento en cero (PersistentConnectionImpl.interrupt llama
    // a signalSuccess); goOnline() reconecta en el acto. Lo escrito
    // mientras tanto sigue en la cola del disco y sale al reconectar, y
    // las escuchas se quedan puestas.

    /**
     * Entre dos reconexiones, al menos esto: nunca en cadena, y nunca se corta un
     * intento recién empezado (con poca señal, el saludo seguro tarda segundos).
     * Entre una y otra el SDK reintenta solo y seguido: la reconexión dejó su
     * espera en cero (1 s, 1.3 s, 1.7 s…).
     */
    private const val RECONECTAR_CADA_MS = 10_000L

    @Volatile private var ultimaReconexion = 0L
    @Volatile private var reconexiones = 0
    @Volatile private var motivoReconexion = ""

    /**
     * Reconecta Firebase ya, sin esperar el turno del SDK. null = se pidió;
     * si no, por qué no (sin gestor, sin app nativa o hace un momento).
     * Nunca lanza.
     */
    fun reconectar(motivo: String): String? {
        val gestor = gestorPreparado
        if (gestor.isBlank()) return "sin gestor activo del lado nativo"
        val ahora = android.os.SystemClock.elapsedRealtime()
        if (ultimaReconexion != 0L && ahora - ultimaReconexion < RECONECTAR_CADA_MS) {
            return "se reconectó hace " + (ahora - ultimaReconexion) + " ms"
        }
        val appLocal = try {
            FirebaseApp.getInstance("nativo-$gestor")
        } catch (_: IllegalStateException) {
            null
        } ?: return "sin app nativa del gestor $gestor"
        return try {
            val database = FirebaseDatabase.getInstance(appLocal)
            database.goOffline()
            database.goOnline()
            ultimaReconexion = ahora
            reconexiones++
            motivoReconexion = motivo
            null
        } catch (t: Throwable) {
            Traza.anota("FirebaseNativeBridge.reconectar", t)
            t.javaClass.simpleName + ": " + (t.message ?: "")
        }
    }

    /**
     * v434 · Quien enseña la conexión (Hoy en Gala, solo mientras se ve: lo
     * pone en onResume y lo quita en onPause). Un solo lugar a propósito: no
     * hay lista que se quede con pantallas muertas. Se llama en el hilo
     * principal.
     */
    @Volatile var alCambiarConexion: (() -> Unit)? = null

    private fun avisarConexion() {
        val f = alCambiarConexion ?: return
        try {
            android.os.Handler(android.os.Looper.getMainLooper()).post {
                try { f() } catch (err: Throwable) { Traza.anota("FirebaseNativeBridge.alCambiarConexion", err) }
            }
        } catch (err: Throwable) {
            Traza.anota("FirebaseNativeBridge.avisarConexion", err)
        }
    }

    /** Todo el estado de arriba, listo para mandarlo a JS tal cual. */
    fun diagnostico(): JSObject {
        // v536: las huellas y el resumen se calculan al pedirlos (Gala.CARTERA_EN_FONDO).
        huellasAlDia()
        val o = JSObject()
        o.put("gestor", gestorPreparado)
        o.put("conectado", conectado)
        // v534: cuántas veces se reconectó a la fuerza y por qué la última.
        o.put("reconexiones", reconexiones)
        o.put("motivoReconexion", motivoReconexion)
        o.put("autenticado", autenticado)
        o.put("errorAuth", errorAuth)
        o.put("conteoClientes", conteoClientes)
        o.put("ultimaLecturaClientes", ultimaLecturaClientes)
        // v536: dónde se arma la cartera y cuánto tarda.
        try { o.put("lecturaClientes", resumenLectura()) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.diagnostico", t) }
        o.put("persistencia", persistencia)
        o.put("huella", huellaGlobal)
        // El segundo espejo. null mientras no se haya leído nada: es
        // distinto de "salió cero", y confundirlos haría creer que la
        // cartera está vacía cuando en realidad no ha cargado.
        o.put("calculo", resumenCalculo)
        // El tercero: el contrato de Hoy armado sin JS. Ver EspejoHoy.
        try { o.put("espejoHoy", EspejoHoy.resumen()) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.diagnostico", t) }
        // Y lo que se hizo con él: cuántas veces la barra abrió Hoy sin JS.
        try { o.put("hoyDirecto", HoyDirecto.resumen()) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.diagnostico", t) }
        // v419: si este arranque fue sin WebView, y si no, por qué.
        try { o.put("arranque", ArranqueNativo.resumen()) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.diagnostico", t) }
        // Y la ficha abierta desde Kotlin (v417).
        try { o.put("fichaDirecta", FichaDirecta.resumen()) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.diagnostico", t) }
        // Lo mismo para Cartera (v417): aperturas y repintados desde Kotlin.
        try { o.put("carteraDirecto", CarteraDirecto.resumen()) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.diagnostico", t) }
        // Los espejos de la v417 en adelante, todos con el mismo resumen.
        try { o.put("espejos", Espejos.resumen()) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.diagnostico", t) }
        // Quién programa hoy los avisos de las 8:00 y las 20:00 (v417).
        try { o.put("avisos", AvisosNativos.resumen()) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.diagnostico", t) }
        // Los demás nodos que lee el lado nativo (v418).
        try { o.put("nodos", resumenNodos()) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.diagnostico", t) }
        // La ficha sin JS (v418): fotos, pendientes, botones y menú del cliente.
        try { o.put("fichaNativa", JSObject().apply { put("completa", FichaCompleta.resumen()); put("acciones", AccionesFicha.resumen()) }) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.diagnostico", t) }
        // La hoja Mensaje sin JS (v419): aperturas, generaciones, envíos.
        try { o.put("mensajeNativo", MensajeNativo.resumen()) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.diagnostico", t) }
        // La campana, los paneles y los avisos de compromisos desde Kotlin (v418).
        try { o.put("pendientes", PendientesDirectos.resumen()) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.diagnostico", t) }
        return o
    }

    /**
     * Las claves que ve el lado nativo, para que JS pueda comparar
     * conjuntos y decir cuáles sobran o faltan de cada lado.
     *
     * Sale como lista y no como el espejo completo a propósito: son
     * unos pocos kilobytes aunque la cartera tenga cientos de clientes,
     * mientras que mandar las huellas enteras sería arrastrar el
     * contenido de toda la cartera por el puente en cada consulta.
     */
    fun claves(): JSObject {
        huellasAlDia()
        val arr = org.json.JSONArray()
        for (clave in huellas.keys.sorted()) arr.put(clave)
        val o = JSObject()
        o.put("claves", arr)
        return o
    }

    /**
     * Huella de un puñado de clientes concretos. Es el paso de detalle:
     * cuando la huella global no coincide pero los conjuntos de claves
     * sí, JS pide por tandas hasta dar con el cliente que difiere y
     * enseña las dos huellas lado a lado. Sin esto, un "no coincide"
     * quedaría en un callejón sin salida — y aquí no hay computadora
     * con la que salir de él.
     */
    fun huellasDe(claves: List<String>): JSObject {
        huellasAlDia()
        val datos = JSObject()
        for (clave in claves) {
            datos.put(clave, huellas[clave] ?: "")
        }
        val o = JSObject()
        o.put("huellas", datos)
        return o
    }

    // ═══════════════════════════════════════════════════════════════
    // LOS DEMÁS NODOS (v418) — bloque propio
    // ═══════════════════════════════════════════════════════════════
    //
    // Hasta la v417 el lado nativo solo leía `clientes/`. Para que la
    // ficha, los pendientes, la campana y la hoja Mensaje dejen de
    // esperar a JS hacen falta los otros nodos que JS ya escucha:
    //
    //   compromisos         promesas y notas con fecha (compromisos.js)
    //   plantillasMensajes  plantillas de WhatsApp (+ /personalizadas)
    //   zonas               nombres de zona (selectores, No contactable)
    //   fotosMini           miniaturas de las fotos (unos KB por cliente)
    //
    // Mismo trato que `clientes/`: keepSynced (quedan en el caché de
    // disco y se leen sin señal), una sola escucha por gestor, y se
    // sueltan todas al cambiar de gestor. Cada lectura REEMPLAZA entera
    // la anterior (el valor tal cual lo da DataSnapshot.value: Map,
    // List, String, Long, Double, Boolean), así que quien la lee desde
    // otro hilo nunca ve una a medio llenar.
    //
    // Las fotos grandes (`fotosClientes/{id}`, 30–90 KB cada una) NO se
    // escuchan: se piden una a una con leerUnaVez(), como hace JS.
    //
    // QUIÉN SE ENTERA DE UN CAMBIO: alCambiarNodo(nodo, quien, fn). El
    // registro es por nombre ("clientes" incluido) para que una pieza
    // nueva se enganche sin tocar este archivo. `fn` corre en el hilo
    // principal (ahí avisa Firebase): tiene que ser corta o saltar a su
    // propio hilo. Cada una en su try: un fallo no toca a las demás.

    //   intentosContacto    v465 · los intentos de contacto de todos los
    //                       teléfonos del gestor (ContactoCompartido). Este no
    //                       lo escucha JS. Necesita su regla en Firebase.
    //   lecturaPax          v503 · lo que el lector del Bluebird leyó de la app
    //                       del banco y la sesión de lectura de la ficha
    //                       (LecturaPax, LecturaPaxNube). Tampoco lo escucha JS.
    //                       Necesita su regla en Firebase.
    private val NODOS_OBSERVADOS = listOf("compromisos", "plantillasMensajes", "zonas", "fotosMini") +
        (if (Gala.INTENTOS_COMPARTIDOS) listOf(ContactoCompartido.NODO) else emptyList()) +
        (if (Gala.LECTOR_BANCO) listOf(LecturaPax.NODO) else emptyList())

    /** Una lectura de un nodo: el valor crudo (null = el nodo no existe) y cuándo llegó. */
    class Lectura(val valor: Any?, val ms: Long, val hijos: Int)

    private val lecturas = java.util.concurrent.ConcurrentHashMap<String, Lectura>()
    private val erroresNodo = java.util.concurrent.ConcurrentHashMap<String, String>()
    private val escuchasNodo = java.util.concurrent.ConcurrentHashMap<String, Pair<com.google.firebase.database.DatabaseReference, ValueEventListener>>()
    @Volatile private var nodosInstalados: String = ""
    private val oyentes = java.util.concurrent.ConcurrentHashMap<String, java.util.concurrent.ConcurrentHashMap<String, () -> Unit>>()

    /**
     * La última lectura de ese nodo para el gestor activo, o null si
     * todavía no llegó ninguna (distinto de «llegó y está vacío»:
     * entonces es una Lectura con valor null).
     */
    fun nodo(nombre: String): Lectura? = lecturas[nombre]

    /** v465 · Por qué no se pudo leer ese nodo (p. ej. «Permission denied»), o null si se leyó bien. */
    fun errorDeNodo(nombre: String): String? = erroresNodo[nombre]

    /**
     * Engancha `fn` a los cambios de un nodo ("clientes" o uno de
     * NODOS_OBSERVADOS). `quien` evita duplicados: volver a registrar con
     * el mismo nombre reemplaza la anterior.
     */
    fun alCambiarNodo(nodo: String, quien: String, fn: () -> Unit) {
        oyentes.getOrPut(nodo) { java.util.concurrent.ConcurrentHashMap() }[quien] = fn
    }

    private fun avisarCambio(nodo: String) {
        val mapa = oyentes[nodo] ?: return
        for ((quien, fn) in mapa) {
            try { fn() } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.alCambiar.$nodo.$quien", t) }
        }
    }

    private fun observarNodos(gestorId: String, appLocal: FirebaseApp) {
        if (nodosInstalados == gestorId) return
        // Las del gestor anterior se sueltan ANTES de poner las nuevas
        // (misma razón que en observarClientes).
        for ((_, par) in escuchasNodo) {
            try { par.first.removeEventListener(par.second) } catch (err: Throwable) { Traza.anota("FirebaseNativeBridge.observarNodos", err) }
            try { par.first.keepSynced(false) } catch (err: Throwable) { Traza.anota("FirebaseNativeBridge.observarNodos", err) }
        }
        escuchasNodo.clear()
        lecturas.clear()
        erroresNodo.clear()
        nodosInstalados = gestorId
        for (nombre in NODOS_OBSERVADOS) {
            try {
                val ref = FirebaseDatabase.getInstance(appLocal).getReference(nombre)
                try { ref.keepSynced(true) } catch (err: Throwable) { Traza.anota("FirebaseNativeBridge.observarNodos", err) }
                val escucha = object : ValueEventListener {
                    override fun onDataChange(snapshot: DataSnapshot) {
                        // Un aviso rezagado del gestor anterior no pisa al nuevo.
                        if (nodosInstalados != gestorId) return
                        try {
                            lecturas[nombre] = Lectura(snapshot.value, System.currentTimeMillis(), snapshot.childrenCount.toInt())
                            erroresNodo.remove(nombre)
                        } catch (t: Throwable) {
                            erroresNodo[nombre] = t.javaClass.simpleName + ": " + (t.message ?: "")
                            Traza.anota("FirebaseNativeBridge.nodo.$nombre", t)
                            return
                        }
                        avisarCambio(nombre)
                    }
                    override fun onCancelled(error: DatabaseError) {
                        erroresNodo[nombre] = error.message
                    }
                }
                ref.addValueEventListener(escucha)
                escuchasNodo[nombre] = ref to escucha
            } catch (t: Throwable) {
                erroresNodo[nombre] = t.javaClass.simpleName + ": " + (t.message ?: "")
                Traza.anota("FirebaseNativeBridge.observarNodos", t)
            }
        }
    }

    /**
     * Lee UNA vez una ruta (p. ej. "fotosClientes/<id>"). `alTerminar`
     * se llama exactamente una vez, en el hilo principal: con el valor
     * (null si no existe) y error null, o con el error. Con el caché de
     * disco contesta al instante si ya lo tiene; si no, espera a la red
     * hasta `topeMs` y entonces contesta con error «sin respuesta».
     */
    fun leerUnaVez(ruta: String, topeMs: Long = 8000L, alTerminar: (Any?, String?) -> Unit) {
        val hecho = java.util.concurrent.atomic.AtomicBoolean(false)
        fun responder(valor: Any?, error: String?) {
            if (!hecho.compareAndSet(false, true)) return
            try { alTerminar(valor, error) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.leerUnaVez", t) }
        }
        val gestor = gestorPreparado
        if (gestor.isBlank()) { responder(null, "sin gestor activo del lado nativo"); return }
        val appLocal = try { FirebaseApp.getInstance("nativo-$gestor") } catch (_: IllegalStateException) { null }
        if (appLocal == null) { responder(null, "sin app nativa del gestor $gestor"); return }
        val usuario = try { FirebaseAuth.getInstance(appLocal).currentUser } catch (_: Throwable) { null }
        if (usuario == null) { responder(null, "sin sesión nativa"); return }
        try {
            val ref = FirebaseDatabase.getInstance(appLocal).getReference(ruta)
            ref.addListenerForSingleValueEvent(object : ValueEventListener {
                override fun onDataChange(snapshot: DataSnapshot) { responder(snapshot.value, null) }
                override fun onCancelled(error: DatabaseError) { responder(null, "Firebase: " + error.message) }
            })
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
                responder(null, "sin respuesta en " + (topeMs / 1000) + " s")
            }, topeMs)
        } catch (t: Throwable) {
            responder(null, t.javaClass.simpleName + ": " + (t.message ?: ""))
        }
    }

    /**
     * El gestor activo del lado nativo ("" si ninguno). Lo usa
     * EspejoPendientes (v418) para no abrir una compuerta con una
     * comparación hecha con otro gestor en el mismo proceso.
     */
    fun gestorActivo(): String = gestorPreparado

    /** Para el diagnóstico: qué nodos leyó el lado nativo y cuándo. */
    private fun resumenNodos(): JSObject {
        val o = JSObject()
        for (nombre in NODOS_OBSERVADOS) {
            val n = JSObject()
            val l = lecturas[nombre]
            n.put("leido", l != null)
            n.put("ms", l?.ms ?: 0L)
            n.put("hijos", l?.hijos ?: -1)
            n.put("error", erroresNodo[nombre] ?: "")
            o.put(nombre, n)
        }
        return o
    }
    // ═══ fin de LOS DEMÁS NODOS ═══

    // ═══════════════════════════════════════════════════════════════
    // ESCRITURAS NATIVAS (v417, segundo tramo) — bloque propio
    // ═══════════════════════════════════════════════════════════════
    //
    // La primera vez que el lado nativo ESCRIBE en la base del gestor.
    // Solo lo llama EscrituraNativa, y solo con lo que Escrituras.kt
    // calculó y dio idéntico a lo que JS iba a escribir. Nada aquí decide
    // QUÉ se escribe: esto solo sabe CÓMO, con el SDK nativo.
    //
    // SIN SEÑAL ES DISTINTO QUE EN EL WEB SDK, Y MEJOR. Con la
    // persistencia en disco (prepararBase) la escritura se aplica al
    // caché local en el acto, queda en una cola EN DISCO y se manda sola
    // al volver la red, aunque Android mate el proceso entretanto. El
    // CompletionListener solo avisa cuando el servidor la confirma — o
    // nunca, si la app se cerró antes: la escritura igual llega. El Web
    // SDK, sin disco, perdía la cola al recargar.

    /**
     * Lo que pasó al pedir una escritura. `motivo` != null: NO se
     * escribió nada (y `sinSesion` dice si fue por falta de sesión
     * nativa). `clave`: la del hijo nuevo de un push.
     */
    class Emision(val motivo: String?, val sinSesion: Boolean, val clave: String?)

    /**
     * Escribe con el SDK nativo del gestor activo:
     *   "update" → ref(ruta).updateChildren(valor)   (como update() del Web SDK; valor es un Map)
     *   "push"   → ref(ruta).push().setValue(valor)  (como push() del Web SDK)
     *   "set"    → ref(ruta).setValue(valor)         (como set(); v418)
     *   "remove" → ref(ruta).removeValue()           (como remove(); valor se ignora; v418)
     * `alTerminar(error)` corre cuando Firebase confirma (error null) o
     * rechaza (el mensaje de Firebase). Si no hay gestor activo, app
     * nativa o sesión nativa, devuelve el motivo SIN escribir y
     * alTerminar no se llama nunca.
     */
    fun escribir(tipo: String, ruta: String, valor: Any?, alTerminar: (String?) -> Unit): Emision {
        val gestor = gestorPreparado
        if (gestor.isBlank()) return Emision("sin gestor activo del lado nativo", true, null)
        val appLocal = try {
            FirebaseApp.getInstance("nativo-$gestor")
        } catch (_: IllegalStateException) {
            null
        } ?: return Emision("sin app nativa del gestor $gestor", true, null)
        val usuario = try { FirebaseAuth.getInstance(appLocal).currentUser } catch (_: Throwable) { null }
        if (usuario == null) return Emision("sin sesión nativa", true, null)
        return try {
            val ref = FirebaseDatabase.getInstance(appLocal).getReference(ruta)
            val listo = com.google.firebase.database.DatabaseReference.CompletionListener { error, _ ->
                try {
                    alTerminar(if (error == null) null else "Firebase: " + error.message + " (" + error.code + ")")
                } catch (t: Throwable) {
                    Traza.anota("FirebaseNativeBridge.escribir", t)
                }
            }
            when (tipo) {
                "update" -> {
                    @Suppress("UNCHECKED_CAST")
                    val mapa = valor as? Map<String, Any?>
                        ?: return Emision("update necesita un mapa y llegó " + (valor?.javaClass?.simpleName ?: "null"), false, null)
                    ref.updateChildren(mapa, listo)
                    Emision(null, false, null)
                }
                "set" -> {
                    ref.setValue(valor, listo)
                    Emision(null, false, null)
                }
                "remove" -> {
                    ref.removeValue(listo)
                    Emision(null, false, null)
                }
                "push" -> {
                    val nuevo = ref.push()
                    nuevo.setValue(valor, listo)
                    Emision(null, false, nuevo.key)
                }
                else -> Emision("tipo de escritura desconocido: $tipo", false, null)
            }
        } catch (t: Throwable) {
            // El SDK valida antes de encolar: si lanza, no se escribió nada.
            Traza.anota("FirebaseNativeBridge.escribir", t)
            Emision("el SDK nativo no la aceptó: " + t.javaClass.simpleName + ": " + (t.message ?: ""), false, null)
        }
    }
    // ═══ fin de ESCRITURAS NATIVAS ═══

    // ═══════════════════════════════════════════════════════════════
    // LA FICHA SIN JS (v418, ficha) — bloque propio
    // ═══════════════════════════════════════════════════════════════

    /**
     * ¿Hay sesión nativa del gestor activo? La compuerta de lo que Kotlin
     * escribe sin JS (AccionesFicha): sin ella el botón va a JS.
     */
    fun haySesionNativa(): Boolean {
        val gestor = gestorPreparado
        if (gestor.isBlank()) return false
        val appLocal = try { FirebaseApp.getInstance("nativo-$gestor") } catch (_: IllegalStateException) { null } ?: return false
        return try { FirebaseAuth.getInstance(appLocal).currentUser != null } catch (_: Throwable) { false }
    }

    /**
     * Como leerUnaVez, pero preguntando AL SERVIDOR: get() del SDK.
     *
     * POR QUÉ NO leerUnaVez PARA LAS FOTOS. Con el caché en disco
     * encendido, una lectura de una sola vez contesta con lo que ya
     * tenía el disco y no espera al servidor. Las fotos las cambia JS
     * (con el SDK Web, que este caché no ve): la ficha habría enseñado
     * la foto vieja, y el espejo lo habría contado como diferencia en
     * cada arranque. get() pide al servidor y solo cae al disco si el
     * servidor no contesta; es lo mismo que hace el _fotoGet de JS.
     *
     * `alTerminar` se llama exactamente una vez, en el hilo principal.
     */
    fun leerDelServidor(ruta: String, topeMs: Long, alTerminar: (Any?, String?) -> Unit) {
        val hecho = java.util.concurrent.atomic.AtomicBoolean(false)
        fun responder(valor: Any?, error: String?) {
            if (!hecho.compareAndSet(false, true)) return
            try { alTerminar(valor, error) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.leerDelServidor", t) }
        }
        val gestor = gestorPreparado
        if (gestor.isBlank()) { responder(null, "sin gestor activo del lado nativo"); return }
        val appLocal = try { FirebaseApp.getInstance("nativo-$gestor") } catch (_: IllegalStateException) { null }
        if (appLocal == null) { responder(null, "sin app nativa del gestor $gestor"); return }
        val usuario = try { FirebaseAuth.getInstance(appLocal).currentUser } catch (_: Throwable) { null }
        if (usuario == null) { responder(null, "sin sesión nativa"); return }
        try {
            FirebaseDatabase.getInstance(appLocal).getReference(ruta).get().addOnCompleteListener { tarea ->
                if (tarea.isSuccessful) responder(tarea.result?.value, null)
                else responder(null, "Firebase: " + (tarea.exception?.message ?: "sin detalle"))
            }
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
                responder(null, "sin respuesta en " + (topeMs / 1000) + " s")
            }, topeMs)
        } catch (t: Throwable) {
            responder(null, t.javaClass.simpleName + ": " + (t.message ?: ""))
        }
    }
    // ═══ fin de LA FICHA SIN JS ═══

    // ═══════════════════════════════════════════════════════════════
    // LOGIN NATIVO (v419, login) — bloque propio
    // ═══════════════════════════════════════════════════════════════
    //
    // Con LoginNativo.PURO la sesión nativa deja de ser «silenciosa»: ES la
    // sesión. LoginNativo decide (sondeo, desempate, gestor); esto solo
    // sabe hablar con el SDK nativo: entrar contestando, saber si hay
    // sesión guardada, cerrarla soltando todo lo que escucha, vigilarla y
    // cambiar la contraseña. Nada de aquí lo usa el camino de la v418.

    /** Las escuchas de .info/connected (observarConectividad pone una por llamada). */
    private val escuchasConexion = java.util.Collections.synchronizedList(
        mutableListOf<Pair<com.google.firebase.database.DatabaseReference, ValueEventListener>>()
    )

    /** La vigilancia de la sesión nativa (sin JS): el FirebaseAuth y su oyente. */
    @Volatile private var vigilancia: Pair<FirebaseAuth, FirebaseAuth.AuthStateListener>? = null

    /** Los gestores de CONFIGS, en su orden —el de GESTORES—: id → apiKey. */
    fun gestoresConfigurados(): List<Pair<String, String>> = CONFIGS.map { (id, c) -> id to c.apiKey }

    /**
     * ¿El FirebaseAuth nativo de ese gestor tiene usuario? En Android la
     * sesión persistida se carga al crear la instancia: no hay que esperar
     * a un aviso como en el SDK Web.
     */
    fun tieneSesion(context: Context, gestorId: String): Boolean {
        val appLocal = appPara(context, gestorId) ?: return false
        return try {
            FirebaseAuth.getInstance(appLocal).currentUser != null
        } catch (t: Throwable) {
            Traza.anota("FirebaseNativeBridge.tieneSesion", t)
            false
        }
    }

    /**
     * Como iniciarSesionSilenciosa, pero CONTESTA: `alTerminar(null)` con la
     * sesión abierta (y las escuchas puestas), o la excepción del SDK. Se
     * llama exactamente una vez, en el hilo principal.
     */
    fun iniciarSesion(context: Context, gestorId: String, email: String, password: String, alTerminar: (Throwable?) -> Unit) {
        val hecho = java.util.concurrent.atomic.AtomicBoolean(false)
        fun responder(e: Throwable?) {
            if (!hecho.compareAndSet(false, true)) return
            try { alTerminar(e) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.iniciarSesion", t) }
        }
        val appLocal = appPara(context, gestorId)
        if (appLocal == null) {
            responder(IllegalStateException("sin app nativa para $gestorId ($errorAuth)"))
            return
        }
        gestorPreparado = gestorId
        try {
            val auth = FirebaseAuth.getInstance(appLocal)
            observarConectividad(FirebaseDatabase.getInstance(appLocal))
            auth.signInWithEmailAndPassword(email, password)
                .addOnCompleteListener { tarea ->
                    if (tarea.isSuccessful) {
                        autenticado = true
                        errorAuth = ""
                        observarClientes(gestorId, appLocal)
                        observarNodos(gestorId, appLocal)
                        responder(null)
                    } else {
                        autenticado = false
                        errorAuth = tarea.exception?.message ?: "fallo desconocido al autenticar"
                        responder(tarea.exception ?: IllegalStateException(errorAuth))
                    }
                }
        } catch (t: Throwable) {
            autenticado = false
            errorAuth = t.message ?: "excepción al iniciar sesión nativa"
            responder(t)
        }
    }

    /**
     * Suelta TODO lo que escucha el lado nativo y olvida lo leído
     * (CLAUDE.md §7: al cambiar de gestor el proceso sigue vivo). Después
     * de esto, observarClientes/observarNodos vuelven a instalarse aunque
     * sea el mismo gestor.
     */
    fun soltarEscuchas() {
        val refVieja = refClientes
        val escuchaVieja = escuchaClientes
        if (refVieja != null && escuchaVieja != null) {
            try { refVieja.removeEventListener(escuchaVieja) } catch (err: Throwable) { Traza.anota("FirebaseNativeBridge.soltarEscuchas", err) }
            try { refVieja.keepSynced(false) } catch (err: Throwable) { Traza.anota("FirebaseNativeBridge.soltarEscuchas", err) }
        }
        refClientes = null
        escuchaClientes = null
        listenerClientesInstalado = ""
        clientesHoy = null
        clientesCrudos = null
        // v536: la foto de la que salen las huellas y la que esperaba su hilo.
        ultimaFoto = null
        fotoPendiente.set(null)
        synchronized(candadoHuellas) {
            fotoDeLasHuellas = null
            huellas.clear()
            huellaGlobal = ""
            resumenCalculo = null
        }
        conteoClientes = -1
        ultimaLecturaClientes = 0L
        for ((_, par) in escuchasNodo) {
            try { par.first.removeEventListener(par.second) } catch (err: Throwable) { Traza.anota("FirebaseNativeBridge.soltarEscuchas", err) }
            try { par.first.keepSynced(false) } catch (err: Throwable) { Traza.anota("FirebaseNativeBridge.soltarEscuchas", err) }
        }
        escuchasNodo.clear()
        lecturas.clear()
        erroresNodo.clear()
        nodosInstalados = ""
        val conexiones = synchronized(escuchasConexion) { ArrayList(escuchasConexion).also { escuchasConexion.clear() } }
        for ((ref, escucha) in conexiones) {
            try { ref.removeEventListener(escucha) } catch (err: Throwable) { Traza.anota("FirebaseNativeBridge.soltarEscuchas", err) }
        }
        conectado = false
    }

    /** Cierra la sesión nativa del gestor activo, suelta sus escuchas y lo olvida. */
    fun cerrarSesion() {
        val gestor = gestorPreparado
        soltarVigilancia()
        soltarEscuchas()
        if (gestor.isNotBlank()) {
            try {
                FirebaseAuth.getInstance(FirebaseApp.getInstance("nativo-$gestor")).signOut()
            } catch (t: Throwable) {
                Traza.anota("FirebaseNativeBridge.cerrarSesion", t)
            }
        }
        autenticado = false
        gestorPreparado = ""
    }

    /**
     * Avisa si la sesión nativa de ese gestor se pierde (el SDK la cierra
     * cuando el servidor revoca el token: contraseña cambiada en otro
     * lado, usuario deshabilitado). El oyente de Firebase avisa también al
     * ponerse y puede avisar «sin sesión» más de una vez: quien reciba
     * `alPerder` tiene que ser idempotente.
     */
    fun vigilarSesion(context: Context, gestorId: String, alPerder: () -> Unit) {
        soltarVigilancia()
        val appLocal = appPara(context, gestorId) ?: return
        try {
            val auth = FirebaseAuth.getInstance(appLocal)
            val oyente = FirebaseAuth.AuthStateListener { a ->
                if (a.currentUser == null) {
                    try { alPerder() } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.vigilarSesion", t) }
                }
            }
            auth.addAuthStateListener(oyente)
            vigilancia = auth to oyente
        } catch (t: Throwable) {
            Traza.anota("FirebaseNativeBridge.vigilarSesion", t)
        }
    }

    fun soltarVigilancia() {
        val v = vigilancia ?: return
        vigilancia = null
        try { v.first.removeAuthStateListener(v.second) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.soltarVigilancia", t) }
    }

    private fun usuarioActivo(): com.google.firebase.auth.FirebaseUser? {
        val gestor = gestorPreparado
        if (gestor.isBlank()) return null
        return try {
            FirebaseAuth.getInstance(FirebaseApp.getInstance("nativo-$gestor")).currentUser
        } catch (_: Throwable) {
            null
        }
    }

    /**
     * v535 · El token de la sesión nativa del gestor activo, para que el servidor sepa
     * que pregunta un equipo con sesión (app-version, ActualizarApp). `alTener(token, null)`
     * o `alTener(null, por qué)`, una vez y en el hilo principal. Nunca lanza.
     */
    fun tokenDeSesion(alTener: (String?, String?) -> Unit) {
        val usuario = usuarioActivo()
        if (usuario == null) {
            val porque = if (gestorPreparado.isBlank()) "sin gestor activo del lado nativo" else "sin sesión nativa de $gestorPreparado"
            ShellNav.enPrincipal { alTener(null, porque) }
            return
        }
        try {
            usuario.getIdToken(false).addOnCompleteListener { t ->
                val token = if (t.isSuccessful) t.result?.token else null
                val porque = if (token.isNullOrBlank()) {
                    val e = t.exception
                    "no se obtuvo el token de la sesión (" + (e?.javaClass?.simpleName ?: "sin token") + (e?.message?.let { ": " + it.take(80) } ?: "") + ")"
                } else null
                ShellNav.enPrincipal { alTener(token?.takeIf { it.isNotBlank() }, porque) }
            }
        } catch (t: Throwable) {
            Traza.anota("FirebaseNativeBridge.tokenDeSesion", t)
            ShellNav.enPrincipal { alTener(null, t.javaClass.simpleName + ": " + (t.message ?: "")) }
        }
    }

    /** El correo de la sesión nativa ("" si no hay): el «Sesión iniciada como» de Ajustes. */
    fun correoDeLaSesion(): String = usuarioActivo()?.email ?: ""

    /**
     * Reautentica con la contraseña actual y pone la nueva, como
     * _ajPasswordCambiar. `alTerminar(null)` si quedó, o la excepción del
     * SDK (la primera que falle). Una vez, en el hilo principal.
     */
    fun cambiarContrasena(actual: String, nueva: String, alTerminar: (Throwable?) -> Unit) {
        val hecho = java.util.concurrent.atomic.AtomicBoolean(false)
        fun responder(e: Throwable?) {
            if (!hecho.compareAndSet(false, true)) return
            try { alTerminar(e) } catch (t: Throwable) { Traza.anota("FirebaseNativeBridge.cambiarContrasena", t) }
        }
        val usuario = usuarioActivo()
        if (usuario == null) { responder(IllegalStateException("sin sesión nativa")); return }
        val correo = usuario.email
        if (correo.isNullOrBlank()) { responder(IllegalStateException("la sesión nativa no trae correo")); return }
        try {
            usuario.reauthenticate(com.google.firebase.auth.EmailAuthProvider.getCredential(correo, actual))
                .addOnCompleteListener { t1 ->
                    if (!t1.isSuccessful) {
                        responder(t1.exception ?: IllegalStateException("no se pudo reautenticar"))
                        return@addOnCompleteListener
                    }
                    try {
                        usuario.updatePassword(nueva).addOnCompleteListener { t2 ->
                            responder(if (t2.isSuccessful) null else (t2.exception ?: IllegalStateException("no se pudo cambiar")))
                        }
                    } catch (t: Throwable) {
                        responder(t)
                    }
                }
        } catch (t: Throwable) {
            responder(t)
        }
    }
    // ═══ fin de LOGIN NATIVO ═══
}
