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
 * ALCANCE DE ESTA ENTREGA, A PROPÓSITO ACOTADO: esta pieza SOLO
 * autentica y hace UNA lectura de solo-conteo sobre `clientes/`, para
 * probar el tubo completo (config -> app -> auth -> lectura protegida
 * por las reglas) de punta a punta sin arriesgar nada que ya funciona.
 * NO escribe en Firebase — todo `push`/`update`/`remove` sigue siendo
 * 100% JS. NO reemplaza el listener de JS sobre `clientes/`, que sigue
 * siendo la única fuente real que alimenta `DB`, `renderHoy`,
 * `renderClientes` y todo lo demás. NO toca `_gemRutaSet`,
 * `_gemRutaParadaUpdate` ni `_gemRutaListen`, las tres funciones
 * protegidas que ya envuelven Firebase del lado de rutas. Cortar
 * cualquiera de esos caminos hacia el lado nativo es la parte de
 * verdad riesgosa de esta migración, y queda para cuando este primer
 * tramo esté confirmado en campo — no antes.
 *
 * CÓMO SE VERIFICA SIN COMPUTADORA: el resultado de este puente se lee
 * en Ajustes -> Permisos, en el mismo bloque de diagnóstico que ya
 * existe para cámara y ubicación, con el mismo botón de "Compartir
 * diagnóstico completo" que Angel ya conoce. No hace falta ADB.
 *
 * TRES PROYECTOS, NO UNO: cada gestor tiene su propio proyecto de
 * Firebase (ver GESTORES en index.html). El SDK nativo replica eso con
 * un FirebaseApp CON NOMBRE por gestor ("nativo-angel", "nativo-
 * garcia", "nativo-romero"), construido a mano con FirebaseOptions —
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

    private fun appPara(context: Context, gestorId: String): FirebaseApp? {
        val cfg = CONFIGS[gestorId] ?: return null
        val nombre = "nativo-$gestorId"
        return try {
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
    }

    private fun observarConectividad(database: FirebaseDatabase) {
        try {
            database.getReference(".info/connected")
                .addValueEventListener(object : ValueEventListener {
                    override fun onDataChange(snapshot: DataSnapshot) {
                        conectado = snapshot.getValue(Boolean::class.java) == true
                    }
                    override fun onCancelled(error: DatabaseError) {
                        conectado = false
                    }
                })
        } catch (_: Throwable) {
            // Solo diagnóstico: una falla aquí nunca debe propagarse.
        }
    }

    /**
     * Lectura de solo-conteo sobre `clientes/`, EN PARALELO a la que ya
     * hace JS. A propósito no arma el JSON completo del cliente:
     * probar el tubo (llega o no llega, con cuántos registros) no
     * necesita reconstruir cada campo, y cada campo de más es una
     * oportunidad de diferencia sutil frente a lo que JS ya muestra.
     * Esa reconstrucción completa es trabajo del SIGUIENTE tramo,
     * cuando este ya esté confirmado en campo.
     */
    private fun observarClientes(gestorId: String, appLocal: FirebaseApp) {
        if (listenerClientesInstalado == gestorId) return
        try {
            FirebaseDatabase.getInstance(appLocal).getReference("clientes")
                .addValueEventListener(object : ValueEventListener {
                    override fun onDataChange(snapshot: DataSnapshot) {
                        conteoClientes = snapshot.childrenCount.toInt()
                        ultimaLecturaClientes = System.currentTimeMillis()
                    }
                    override fun onCancelled(error: DatabaseError) {
                        errorAuth = "lectura de clientes: " + error.message
                    }
                })
            listenerClientesInstalado = gestorId
        } catch (t: Throwable) {
            errorAuth = "no se pudo leer clientes: " + (t.message ?: "?")
        }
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

    /** Todo el estado de arriba, listo para mandarlo a JS tal cual. */
    fun diagnostico(): JSObject {
        val o = JSObject()
        o.put("gestor", gestorPreparado)
        o.put("conectado", conectado)
        o.put("autenticado", autenticado)
        o.put("errorAuth", errorAuth)
        o.put("conteoClientes", conteoClientes)
        o.put("ultimaLecturaClientes", ultimaLecturaClientes)
        return o
    }
}
