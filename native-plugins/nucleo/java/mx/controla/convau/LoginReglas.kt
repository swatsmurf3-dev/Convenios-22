package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * LoginReglas — lo que decide el login, sin Android (v419, login nativo)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Port de la lógica de www/index.html que decide quién entra y qué se
 * mueve al entrar. Lo usa LoginNativo (login/), que pone la red, el SDK
 * nativo de Firebase y la pantalla. Aquí solo hay cálculo:
 *
 *   · EL SONDEO (`_sondearGestores` y el doLogin de `_entrarSinSelector`):
 *     a quién se pregunta (primero `ultimoGestor`, luego el abanico),
 *     con qué URL y qué cuerpo, cómo se juntan las respuestas y qué se
 *     decide: «Correo o contrasena incorrectos.», «Sin conexion…», una
 *     cartera, o empate entre varias. Mismos topes (8 s por petición, 12 s
 *     el paso de preguntar, 8 s el de abrir la sesión) y mismos textos,
 *     letra por letra, sin acentos donde JS no los lleva.
 *   · FIJAR EL GESTOR (`_fijarGestor` + lo que doLogin hace después):
 *     la bolsa `ajustes:<previo>`, qué se borra, `gestorActivo`, la bolsa
 *     del que entra, `ultimoGestor` y la semilla de la firma
 *     (`nombreGestor` vacío → el nombre del gestor).
 *   · EL LOGIN CON GESTOR YA FIJO (el doLogin de abajo del await): los
 *     textos de error de Firebase.
 *   · RECUPERAR Y CAMBIAR LA CONTRASEÑA: validación y textos.
 *
 * FALLOS DE JS QUE SE REPRODUCÍAN TAL CUAL: corregidos en la v421, igual
 * en _fijarGestor (index.html) y aquí.
 *  · «Cambiar de gestor» borra `gestorActivo` ANTES del login siguiente,
 *    así que `_fijarGestor` nunca veía al gestor anterior: la firma no se
 *    guardaba en su bolsa ni se borraba (el que entraba sin bolsa la
 *    heredaba) y la memoria de los mensajes no se limpiaba, aunque el
 *    diálogo lo promete. Ahora, sin `gestorActivo`, el anterior es
 *    `ultimoGestor`, y cuenta como cambio aunque vuelva a entrar el mismo
 *    (se limpia lo que prometió el diálogo; su firma vuelve de su bolsa).
 *  · «el avance de envío» tampoco se limpiaba: `_fijarGestor` borraba
 *    `sms:`, y el avance vive en `smsProgreso_<fecha>`. Ahora se borra
 *    también (está en PREFIJOS_CARTERA).
 *
 * Kotlin puro: lo prueban LoginReglasTest y herramientas/espejo-login.mjs,
 * que corre el doLogin, _fijarGestor, recuperarContrasena y
 * _ajPasswordCambiar REALES de index.html contra esta transcripción.
 */
object LoginReglas {

    // ── Topes: los de _sondearGestores y _vigilarPaso ────────────────
    /** `setTimeout(() => freno.abort(), 8000)` por petición. */
    const val TOPE_PETICION_MS = 8000L
    /** `_vigilarPaso('preguntando a las carteras', 12000)`. */
    const val VIGILA_SONDEO_MS = 12000L
    /** `_vigilarPaso('abriendo la sesion de Firebase', 8000)`. */
    const val VIGILA_SESION_MS = 8000L
    /**
     * Con el gestor ya fijo JS no vigila pasos: lo que el gestor veía era
     * el tope del sondeo de la hoja, 37 vueltas de 400 ms («Tardó
     * demasiado. Intenta de nuevo.»). Sin JS no hay sondeo: es este tope.
     */
    const val TOPE_CON_GESTOR_MS = 37L * 400L
    const val TARDO_DEMASIADO = "Tardó demasiado. Intenta de nuevo."

    // ── Textos del sondeo, letra por letra los de index.html ─────────
    const val CREDENCIAL = "Correo o contrasena incorrectos."
    const val SIN_RED = "Sin conexion. No se pudo verificar la cuenta."
    const val NO_CONFIGURADA = "Esa cartera no esta configurada."
    const val NO_SE_PUDO_VERIFICAR = "No se pudo verificar la cuenta. Intenta de nuevo."
    const val SESION_NO_ABRIO = "La cuenta es correcta pero no se pudo abrir la sesion. Revisa la conexion."
    const val PASO_SONDEO = "preguntando a las carteras"
    const val PASO_SESION = "abriendo la sesion de Firebase"
    /** El `.sg-sub` del selector cuando empatan dos carteras. */
    const val EMPATE = "Esa cuenta existe en mas de una cartera. ¿A cual entras?"
    /** El pie de cada boleto del selector (`sgb-pie`). */
    const val EMPATE_PIE = "Cartera configurada"
    /** El `cambiarDeGestor` del <head>: el rótulo sin gestor fijo. */
    const val SIN_GESTOR_QUE_CAMBIAR =
        "Ya no hace falta elegir cartera: escribe tu correo y contraseña y la app reconoce sola cuál es la tuya."

    // ── Diálogos (los de cambiarDeGestor y doLogout) ─────────────────
    const val CAMBIAR_TITULO = "¿Cambiar de gestor?"
    const val CAMBIAR_MENSAJE =
        "Se cierra la sesión actual y se limpia el historial de conversaciones y el avance de envío de esta cartera. Los clientes no se tocan."
    const val SALIR_MENSAJE = "¿Cerrar sesión?"
    /** Los botones de ShellPlugin.confirmar, que es donde JS pregunta. */
    const val BOTON_SI = "Continuar"
    const val BOTON_NO = "Cancelar"

    /** `'Se quedo en: ' + paso + '. Sin respuesta en ' + Math.round(ms/1000) + ' s.'`. */
    fun sinRespuesta(paso: String, ms: Long): String =
        "Se quedo en: " + paso + ". Sin respuesta en " + Math.round(ms / 1000.0) + " s."

    // ═══════════════════════════════════════════════════════════════
    // LOS GESTORES Y EL SONDEO
    // ═══════════════════════════════════════════════════════════════

    /**
     * Un renglón de GESTORES. El orden de la lista ES el de GESTORES:
     * decide el orden de `aceptaron` y el de las opciones del empate.
     */
    class Gestor(val id: String, val apiKey: String, val nombre: String, val num: String)

    /** Una respuesta del sondeo: `{ id, acepto: r.ok, hubloRed }`. */
    class Parte(val id: String, val acepto: Boolean, val hubloRed: Boolean)

    /** `{ aceptaron, hubloRed }`. */
    class Ronda(val aceptaron: List<String>, val hubloRed: Boolean)

    /** `let res = { aceptaron: [], hubloRed: true }` — antes de preguntar a nadie. */
    val SIN_PREGUNTAR = Ronda(emptyList(), true)

    sealed class Decision {
        class Falla(val texto: String) : Decision()
        class Entra(val id: String) : Decision()
        class Empate(val ids: List<String>) : Decision()
    }

    /** `GESTORES.filter(g => ids.includes(g.id) && g.config && g.config.apiKey)`. */
    fun candidatos(ids: List<String>, gestores: List<Gestor>): List<Gestor> =
        gestores.filter { it.id in ids && it.apiKey.isNotEmpty() }

    /**
     * `if(ultimo && GESTORES.some(g => g.id === ultimo))` → `[ultimo]`.
     * null = no hay primera ronda: se va directo al abanico.
     */
    fun primeraRonda(ultimo: String?, gestores: List<Gestor>): List<String>? =
        if (!ultimo.isNullOrEmpty() && gestores.any { it.id == ultimo }) listOf(ultimo) else null

    /** `GESTORES.map(g => g.id)`. */
    fun todos(gestores: List<Gestor>): List<String> = gestores.map { it.id }

    /** Lo que devuelve _sondearGestores con las partes ya contestadas. */
    fun ronda(partes: List<Parte>): Ronda =
        Ronda(partes.filter { it.acepto }.map { it.id }, partes.any { it.hubloRed })

    /** Lo que hace doLogin con la ronda final. */
    fun decidir(r: Ronda): Decision = when {
        r.aceptaron.isEmpty() -> Decision.Falla(if (r.hubloRed) CREDENCIAL else SIN_RED)
        r.aceptaron.size == 1 -> Decision.Entra(r.aceptaron[0])
        else -> Decision.Empate(r.aceptaron)
    }

    /** `GESTORES.filter(g => ids.includes(g.id))`: las opciones del empate, en el orden de GESTORES. */
    fun opcionesEmpate(ids: List<String>, gestores: List<Gestor>): List<Gestor> =
        gestores.filter { it.id in ids }

    /** Lo que dice cada boleto del selector: talón, nombre y pie. */
    fun rotuloEmpate(g: Gestor): String = g.num + " · " + g.nombre + "\n" + EMPATE_PIE

    /** La URL del sondeo, igual que el fetch de _sondearGestores. */
    fun urlSondeo(apiKey: String): String =
        "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + apiKey

    /** `JSON.stringify({ email: correo, password: pass, returnSecureToken: true })`. */
    fun cuerpoSondeo(correo: String, pass: String): String =
        "{\"email\":" + jsonTexto(correo) + ",\"password\":" + jsonTexto(pass) + ",\"returnSecureToken\":true}"

    /**
     * El correo como lo lee JS: la hoja recorta con trim() de Kotlin y
     * JS vuelve a recortar con el suyo (`.value.trim()`), que no quita los
     * mismos espacios.
     */
    fun correoDeCampo(texto: String): String = Escrituras.recortarJs(texto.trim())

    // ═══════════════════════════════════════════════════════════════
    // FIJAR EL GESTOR — _fijarGestor(id) y lo que doLogin hace después
    // ═══════════════════════════════════════════════════════════════

    /** `const AJUSTES_POR_GESTOR`. */
    val AJUSTES_POR_GESTOR = listOf("nombreGestor", "telGestor", "telControlaMx")

    /**
     * Lo que _fijarGestor borra de localStorage (claves que empiezan así).
     * v421: con `smsProgreso_`, el avance del Centro de envío (vive en
     * PrefsNativas: LoginNativo.aplicarFijado lo borra ahí).
     */
    val PREFIJOS_CARTERA = listOf("iaHistorial:", "iaPrevMsg:", "iaVar:", "sms:", "smsProgreso_", "contacto")

    /** Lo que _fijarGestor pide borrar a la memoria nativa (`_memoriaIABorrarPrefijos`). */
    val PREFIJOS_MEMORIA = listOf("iaHistorial:", "iaPrevMsg:", "iaVar:")

    /**
     * Lo que queda al fijar el gestor.
     *
     * `escrituras`: en orden, clave → texto (null = removeItem). Son TODAS
     * las que haría localStorage, incluidas las que no son de PrefsNativas
     * (una bolsa rara puede traer claves "0", "1"…): quien guarda filtra.
     * `cambio`: había otro gestor antes (`previo && previo !== id`) o se
     * cambió de gestor (sin `gestorActivo`, `previo` es `ultimoGestor`,
     * v421); solo entonces se borran PREFIJOS_CARTERA y PREFIJOS_MEMORIA.
     */
    class Fijado(
        val ok: Boolean,
        val previo: String?,
        val cambio: Boolean,
        val escrituras: List<Pair<String, String?>>,
    )

    /**
     * `_fijarGestor(id)`, `localStorage.setItem('ultimoGestor', id)` y la
     * semilla de la firma de después del await. `leer` es
     * localStorage.getItem: null si la clave no está.
     */
    fun fijarGestor(id: String, gestores: List<Gestor>, leer: (String) -> String?): Fijado {
        // `if(!g || !g.config) return false;` — el Gestor sin apiKey es el sin config.
        val g = gestores.firstOrNull { it.id == id && it.apiKey.isNotEmpty() }
            ?: return Fijado(false, null, false, emptyList())
        val vista = HashMap<String, String?>()
        fun ver(k: String): String? = if (vista.containsKey(k)) vista[k] else leer(k)
        val escr = ArrayList<Pair<String, String?>>()
        fun poner(k: String, v: String?) { vista[k] = v; escr.add(k to v) }

        // v421: `activo || ultimoGestor`. «Cambiar de gestor» borra
        // gestorActivo antes de este login: el que salió es ultimoGestor, y
        // es cambio aunque vuelva a entrar él mismo (el diálogo lo prometió).
        val activo = ver("gestorActivo")
        val previo = if (!activo.isNullOrEmpty()) activo else ver("ultimoGestor")
        val cambio = !previo.isNullOrEmpty() && (previo != id || activo.isNullOrEmpty())
        if (cambio) {
            // Guardar los ajustes del gestor que sale.
            val bolsa = ArrayList<Pair<String, String>>()
            for (k in AJUSTES_POR_GESTOR) { val v = ver(k); if (v != null) bolsa.add(k to v) }
            poner("ajustes:" + previo, jsonObjetoDeTextos(bolsa))
            // (los PREFIJOS_CARTERA y la memoria los borra quien aplica: ver Fijado)
            for (k in AJUSTES_POR_GESTOR) poner(k, null)
        }
        poner("gestorActivo", id)
        // Restaurar los ajustes del gestor que entra. JSON.parse que lanza o
        // Object.entries(null) caen en el catch: no se restaura nada.
        val entradas = entradasBolsa(ver("ajustes:" + id))
        if (entradas != null) for ((k, v) in entradas) poner(k, v)
        poner("ultimoGestor", id)
        semillaFirma(ver("nombreGestor"), g.nombre)?.let { poner("nombreGestor", it) }
        return Fijado(true, previo, cambio, escr)
    }

    /**
     * `if(!(localStorage.getItem('nombreGestor')||'').trim())
     *    localStorage.setItem('nombreGestor', _gsel.nombre);` — corre en
     * cada arranque con gestor. null = la firma ya tiene algo y no se toca.
     */
    fun semillaFirma(actual: String?, nombreDelGestor: String): String? =
        if (Escrituras.recortarJs(actual ?: "").isEmpty()) nombreDelGestor else null

    // ── La bolsa: JSON.stringify / JSON.parse / Object.entries / String() ──

    /** `JSON.stringify(bolsa)` de un objeto plano de textos, en el orden dado. */
    fun jsonObjetoDeTextos(pares: List<Pair<String, String>>): String {
        val sb = StringBuilder("{")
        for ((i, par) in pares.withIndex()) {
            if (i > 0) sb.append(',')
            sb.append(jsonTexto(par.first)).append(':').append(jsonTexto(par.second))
        }
        return sb.append('}').toString()
    }

    /**
     * JSON.stringify de un texto: comillas, barra invertida, los cinco
     * escapes cortos, el resto de los de control como \u00xx (minúsculas)
     * y los sustitutos sueltos como \udxxx. La barra `/` NO se escapa (el
     * org.json de Android sí la escapa: por eso no se usa aquí).
     */
    fun jsonTexto(s: String): String {
        val sb = StringBuilder(s.length + 2)
        sb.append('"')
        var i = 0
        while (i < s.length) {
            val c = s[i]
            when {
                c == '"' -> sb.append("\\\"")
                c == '\\' -> sb.append("\\\\")
                c == '\b' -> sb.append("\\b")
                c == '\u000C' -> sb.append("\\f")
                c == '\n' -> sb.append("\\n")
                c == '\r' -> sb.append("\\r")
                c == '\t' -> sb.append("\\t")
                c < ' ' -> sb.append("\\u").append(hex4(c.code))
                c.isHighSurrogate() && i + 1 < s.length && s[i + 1].isLowSurrogate() -> {
                    sb.append(c).append(s[i + 1]); i++
                }
                c.isSurrogate() -> sb.append("\\u").append(hex4(c.code))
                else -> sb.append(c)
            }
            i++
        }
        return sb.append('"').toString()
    }

    private fun hex4(n: Int): String = n.toString(16).padStart(4, '0')

    /**
     * `Object.entries(JSON.parse(texto || '{}'))` con cada valor pasado por
     * String() (es lo que hace localStorage.setItem). null = JS lanzaría
     * (JSON mal formado o `null`) y el catch no restaura nada.
     */
    fun entradasBolsa(texto: String?): List<Pair<String, String>>? {
        val v = try {
            jsonLeer(if (texto.isNullOrEmpty()) "{}" else texto)
        } catch (e: IllegalArgumentException) {
            return null
        }
        return when (v) {
            null -> null
            is Map<*, *> -> {
                // Orden de propiedades de JS: los índices de arreglo primero,
                // de menor a mayor; luego el resto en orden de inserción.
                val claves = v.keys.map { it as String }
                val indices = claves.filter { esIndice(it) }.sortedBy { it.toLong() }
                val resto = claves.filter { !esIndice(it) }
                (indices + resto).map { it to textoDeValor(v[it]) }
            }
            is List<*> -> v.mapIndexed { i, x -> i.toString() to textoDeValor(x) }
            is String -> v.mapIndexed { i, ch -> i.toString() to ch.toString() }
            else -> emptyList()   // un número o un booleano no tienen propiedades propias
        }
    }

    private fun esIndice(k: String): Boolean {
        if (k.isEmpty() || k.length > 10) return false
        if (k != "0" && (k[0] !in '1'..'9')) return false
        if (!k.all { it in '0'..'9' }) return false
        return k.toLong() <= 4294967294L
    }

    /** String(v) de un valor de JSON.parse (null es `null`, no undefined). */
    fun textoDeValor(v: Any?): String = if (v == null) "null" else Escrituras.textoJs(v)

    /**
     * JSON.parse estricto: lanza IllegalArgumentException donde JSON.parse
     * lanza SyntaxError. Objetos → LinkedHashMap (una clave repetida se
     * queda donde apareció primero con el último valor, como en JS),
     * arreglos → List, números → Double, true/false, null.
     */
    fun jsonLeer(s: String): Any? {
        val l = Lector(s)
        l.espacio()
        val v = l.valor()
        l.espacio()
        if (l.i != s.length) l.fallar("sobra texto")
        return v
    }

    private class Lector(val s: String) {
        var i = 0

        fun fallar(que: String): Nothing = throw IllegalArgumentException("JSON: $que en $i")

        fun espacio() {
            while (i < s.length && (s[i] == ' ' || s[i] == '\t' || s[i] == '\n' || s[i] == '\r')) i++
        }

        fun valor(): Any? {
            if (i >= s.length) fallar("se acabó")
            return when (s[i]) {
                '{' -> objeto()
                '[' -> arreglo()
                '"' -> texto()
                't' -> literal("true", true)
                'f' -> literal("false", false)
                'n' -> literal("null", null)
                else -> numero()
            }
        }

        fun literal(lit: String, v: Any?): Any? {
            if (!s.startsWith(lit, i)) fallar("literal")
            i += lit.length
            return v
        }

        fun objeto(): Map<String, Any?> {
            i++
            val m = LinkedHashMap<String, Any?>()
            espacio()
            if (i < s.length && s[i] == '}') { i++; return m }
            while (true) {
                espacio()
                if (i >= s.length || s[i] != '"') fallar("clave")
                val k = texto()
                espacio()
                if (i >= s.length || s[i] != ':') fallar("dos puntos")
                i++
                espacio()
                m[k] = valor()
                espacio()
                if (i >= s.length) fallar("objeto sin cerrar")
                if (s[i] == ',') { i++; continue }
                if (s[i] == '}') { i++; return m }
                fallar("objeto")
            }
        }

        fun arreglo(): List<Any?> {
            i++
            val a = ArrayList<Any?>()
            espacio()
            if (i < s.length && s[i] == ']') { i++; return a }
            while (true) {
                espacio()
                a.add(valor())
                espacio()
                if (i >= s.length) fallar("arreglo sin cerrar")
                if (s[i] == ',') { i++; continue }
                if (s[i] == ']') { i++; return a }
                fallar("arreglo")
            }
        }

        fun texto(): String {
            i++
            val sb = StringBuilder()
            while (true) {
                if (i >= s.length) fallar("texto sin cerrar")
                val c = s[i]
                when {
                    c == '"' -> { i++; return sb.toString() }
                    c == '\\' -> {
                        if (i + 1 >= s.length) fallar("escape")
                        when (val e = s[i + 1]) {
                            '"', '\\', '/' -> { sb.append(e); i += 2 }
                            'b' -> { sb.append('\b'); i += 2 }
                            'f' -> { sb.append('\u000C'); i += 2 }
                            'n' -> { sb.append('\n'); i += 2 }
                            'r' -> { sb.append('\r'); i += 2 }
                            't' -> { sb.append('\t'); i += 2 }
                            'u' -> {
                                if (i + 6 > s.length) fallar("\\u corto")
                                val h = s.substring(i + 2, i + 6)
                                if (!h.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }) fallar("\\u")
                                sb.append(h.toInt(16).toChar())
                                i += 6
                            }
                            else -> fallar("escape")
                        }
                    }
                    c < ' ' -> fallar("control dentro de un texto")
                    else -> { sb.append(c); i++ }
                }
            }
        }

        fun numero(): Double {
            val m = NUMERO.matchAt(s, i) ?: fallar("número")
            i += m.value.length
            return m.value.toDouble()
        }
    }

    private val NUMERO = Regex("-?(0|[1-9][0-9]*)(\\.[0-9]+)?([eE][+-]?[0-9]+)?")

    // ═══════════════════════════════════════════════════════════════
    // CON EL GESTOR YA FIJO — el doLogin de abajo del await
    // ═══════════════════════════════════════════════════════════════

    /** El `msgs` de doLogin; lo demás, 'Error al iniciar sesión.'. */
    fun textoErrorEntrar(codigo: String?): String = when (codigo) {
        "auth/invalid-credential" -> "Correo o contraseña incorrectos."
        "auth/user-not-found" -> "Usuario no encontrado."
        "auth/wrong-password" -> "Contraseña incorrecta."
        "auth/too-many-requests" -> "Demasiados intentos. Espera un momento."
        else -> "Error al iniciar sesión."
    }

    /**
     * El código de error de Firebase Android (`FirebaseAuthException.errorCode`,
     * "ERROR_INVALID_CREDENTIAL") como lo nombra el SDK Web
     * ("auth/invalid-credential"). null si no hay código. Algunas versiones
     * de firebase-auth con la protección contra enumeración de correos
     * devuelven la credencial mala como ERROR_INTERNAL_ERROR con
     * "INVALID_LOGIN_CREDENTIALS" en el mensaje: es la misma credencial mala.
     */
    fun codigoWeb(codigoAndroid: String?, mensaje: String? = null): String? {
        if (mensaje != null && mensaje.contains("INVALID_LOGIN_CREDENTIALS")) return "auth/invalid-credential"
        if (codigoAndroid.isNullOrBlank()) return null
        return "auth/" + codigoAndroid.removePrefix("ERROR_").lowercase().replace('_', '-')
    }

    // ═══════════════════════════════════════════════════════════════
    // RECUPERAR LA CONTRASEÑA — recuperarContrasena
    // ═══════════════════════════════════════════════════════════════

    const val RECUPERAR_SIN_CORREO =
        "Escribe tu correo arriba y vuelve a tocar \"¿Olvidaste tu contraseña?\"."

    fun urlRecuperar(apiKey: String): String =
        "https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=" + apiKey

    /** El cuerpo que manda sendPasswordResetEmail del SDK Web. */
    fun cuerpoRecuperar(correo: String): String =
        "{\"requestType\":\"PASSWORD_RESET\",\"email\":" + jsonTexto(correo) + "}"

    /**
     * El mensaje de error del servidor (`error.message`: "EMAIL_NOT_FOUND",
     * "TOO_MANY_ATTEMPTS_TRY_LATER : …") como lo traduce el SDK Web a
     * `e.code`. Sin respuesta del servidor: 'auth/network-request-failed'.
     */
    fun codigoRecuperar(hubloRed: Boolean, mensajeServidor: String?): String {
        if (!hubloRed) return "auth/network-request-failed"
        return when ((mensajeServidor ?: "").substringBefore(" : ").trim()) {
            "EMAIL_NOT_FOUND" -> "auth/user-not-found"
            "INVALID_EMAIL" -> "auth/invalid-email"
            "TOO_MANY_ATTEMPTS_TRY_LATER", "RESET_PASSWORD_EXCEED_LIMIT" -> "auth/too-many-requests"
            "MISSING_EMAIL" -> "auth/missing-email"
            else -> "auth/internal-error"
        }
    }

    /** Lo que dice recuperarContrasena: el texto y si va en verde. */
    class Aviso(val texto: String, val ok: Boolean)

    fun recuperacionEnviada(email: String): Aviso =
        Aviso("Te mandamos un correo a $email para restablecer tu contraseña. Revisa también la carpeta de spam.", true)

    /** El `msgs` de recuperarContrasena; lo demás, 'No se pudo enviar el correo de recuperación.'. */
    fun textoErrorRecuperar(codigo: String?): String = when (codigo) {
        "auth/invalid-email" -> "Ese correo no tiene un formato válido."
        "auth/user-not-found" -> "No hay ninguna cuenta con ese correo."
        "auth/too-many-requests" -> "Demasiados intentos. Espera unos minutos."
        else -> "No se pudo enviar el correo de recuperación."
    }

    /**
     * Con varias carteras preguntadas a la vez (sin gestor fijo): basta una
     * que mande el correo. Si ninguna, el error que sirve al gestor: formato
     * del correo, demasiados intentos, «no hay cuenta» solo si TODAS lo
     * dicen; lo demás, el genérico. Con una sola cartera es el de JS.
     * `codigos` null = una envió el correo.
     */
    fun resultadoRecuperar(email: String, codigos: List<String?>): Aviso {
        if (codigos.any { it == null }) return recuperacionEnviada(email)
        val c = when {
            codigos.isEmpty() -> "auth/internal-error"
            codigos.any { it == "auth/invalid-email" } -> "auth/invalid-email"
            codigos.any { it == "auth/too-many-requests" } -> "auth/too-many-requests"
            codigos.all { it == "auth/user-not-found" } -> "auth/user-not-found"
            codigos.size == 1 -> codigos[0]
            else -> "auth/internal-error"
        }
        return Aviso(textoErrorRecuperar(c), false)
    }

    // ═══════════════════════════════════════════════════════════════
    // CAMBIAR MI CONTRASEÑA — _ajPasswordCambiar (panel Cuenta de Ajustes)
    // ═══════════════════════════════════════════════════════════════

    const val CAMBIANDO = "Cambiando…"
    const val CAMBIADA = "Contraseña cambiada. Úsala la próxima vez que entres."

    /** El primer tropiezo de las validaciones, en el orden de JS; null = se puede intentar. */
    fun validarCambio(haySesion: Boolean, actual: String, nueva: String, repetir: String): String? = when {
        !haySesion -> "Primero inicia sesión."
        actual.isEmpty() || nueva.isEmpty() || repetir.isEmpty() -> "Llena los tres campos."
        nueva != repetir -> "La contraseña nueva y su repetición no coinciden."
        nueva.length < 6 -> "La contraseña nueva debe tener al menos 6 caracteres."
        nueva == actual -> "La contraseña nueva es igual a la actual."
        else -> null
    }

    /** El `msgs` de _ajPasswordCambiar; lo demás, 'No se pudo cambiar la contraseña.'. */
    fun textoErrorCambio(codigo: String?): String = when (codigo) {
        "auth/invalid-credential", "auth/wrong-password" -> "La contraseña actual no es correcta."
        "auth/weak-password" -> "La contraseña nueva es demasiado débil."
        "auth/too-many-requests" -> "Demasiados intentos. Espera unos minutos."
        else -> "No se pudo cambiar la contraseña."
    }
}
