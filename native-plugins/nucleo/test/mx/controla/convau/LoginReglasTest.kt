package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * ═══════════════════════════════════════════════════════════════════
 * LoginReglasTest — el login de Kotlin, igual que el de JS (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-login.mjs --junit-kotlin \
 *         > native-plugins/nucleo/test/mx/controla/convau/LoginReglasTest.kt
 *
 * Los esperados salen de EJECUTAR lo real de www/index.html: el doLogin de
 * _entrarSinSelector con una red simulada, _fijarGestor + ultimoGestor + la
 * semilla de la firma sobre un localStorage simulado, JSON.stringify /
 * JSON.parse / Object.entries / String(), y los textos de doLogin,
 * recuperarContrasena y _ajPasswordCambiar. Lo único escrito a mano es lo
 * que JS no tiene (varias carteras a la vez al recuperar la contraseña).
 */
class LoginReglasTest {

    private val gestores = listOf(
        LoginReglas.Gestor("angel", "AIzaSyCO2_1dcB5qkg0u6LiD9nPR7NA5C4XdS1A", "Angel Ubaldo", "01"),
        LoginReglas.Gestor("garcia", "AIzaSyBQ6QVma5mkPG8dPs40-DSdZbpl1_irIKI", "Garc\u00EDa", "02"),
        LoginReglas.Gestor("romero", "AIzaSyC_hswlJboeitnCbv8i4c7HPlg3u1FZarI", "Romero", "03"),
        LoginReglas.Gestor("camacho", "AIzaSyBx2yFF6it0Ph862rWdRws0h7tE6Th3BYU", "Carlos Camacho", "04"),
        LoginReglas.Gestor("josue", "AIzaSyA7ep6GaIs0p17MpUdAwUwL6bdlRwg9MyU", "Guillermo Garza", "05"),
        LoginReglas.Gestor("angeldos", "AIzaSyCnuCHt9ALE-pbbes1qiz4XZFyfW2DeMho", "Angel Ubaldo", "06")
    )

    /** LoginNativo.entrar sin gestor fijo, con la red de mentira: la decisión y a quién se preguntó. */
    private fun simular(ultimo: String?, red: Map<String, String>): Pair<LoginReglas.Decision, List<String>> {
        val preguntados = ArrayList<String>()
        fun sondear(lista: List<LoginReglas.Gestor>): LoginReglas.Ronda {
            preguntados.addAll(lista.map { it.id })
            return LoginReglas.ronda(lista.map { g ->
                when (red[g.id] ?: "rechaza") {
                    "acepta" -> LoginReglas.Parte(g.id, true, true)
                    "rechaza" -> LoginReglas.Parte(g.id, false, true)
                    else -> LoginReglas.Parte(g.id, false, false)
                }
            })
        }
        var res = LoginReglas.SIN_PREGUNTAR
        val primera = LoginReglas.primeraRonda(ultimo, gestores)
        if (primera != null) res = sondear(LoginReglas.candidatos(primera, gestores))
        if (res.aceptaron.isEmpty()) res = sondear(LoginReglas.candidatos(LoginReglas.todos(gestores), gestores))
        return LoginReglas.decidir(res) to preguntados
    }

    /** Lo que queda en localStorage: las escrituras en orden y, si cambió de gestor, el borrado de la cartera. */
    private fun aplicar(ini: Map<String, String>, f: LoginReglas.Fijado): Map<String, String> {
        val ls = LinkedHashMap(ini)
        if (f.cambio) ls.keys.removeAll { k -> LoginReglas.PREFIJOS_CARTERA.any { k.startsWith(it) } }
        for ((k, v) in f.escrituras) if (v == null) ls.remove(k) else ls[k] = v
        return ls.toSortedMap()
    }

    /** contraseña mala en las seis: «Correo o contrasena incorrectos.» */
    @Test
    fun sondeo_credencial() {
        val (d, preguntados) = simular(null, mapOf())
        assertEquals(listOf("angel", "garcia", "romero", "camacho", "josue", "angeldos"), preguntados)
        assertTrue(d.toString(), d is LoginReglas.Decision.Falla)
        assertEquals("Correo o contrasena incorrectos.", (d as LoginReglas.Decision.Falla).texto)
    }

    /** ninguna contesta: «Sin conexion…», no que la contraseña esté mal. */
    @Test
    fun sondeo_sinRed() {
        val (d, preguntados) = simular(null, mapOf("angel" to "muda", "garcia" to "muda", "romero" to "muda", "camacho" to "muda", "josue" to "muda", "angeldos" to "muda"))
        assertEquals(listOf("angel", "garcia", "romero", "camacho", "josue", "angeldos"), preguntados)
        assertTrue(d.toString(), d is LoginReglas.Decision.Falla)
        assertEquals("Sin conexion. No se pudo verificar la cuenta.", (d as LoginReglas.Decision.Falla).texto)
    }

    /** todas revientan: sin red. */
    @Test
    fun sondeo_revientanTodas() {
        val (d, preguntados) = simular(null, mapOf("angel" to "revienta", "garcia" to "revienta", "romero" to "revienta", "camacho" to "revienta", "josue" to "revienta", "angeldos" to "revienta"))
        assertEquals(listOf("angel", "garcia", "romero", "camacho", "josue", "angeldos"), preguntados)
        assertTrue(d.toString(), d is LoginReglas.Decision.Falla)
        assertEquals("Sin conexion. No se pudo verificar la cuenta.", (d as LoginReglas.Decision.Falla).texto)
    }

    /** sin memoria: abanico de seis, entra la única que acepta. */
    @Test
    fun sondeo_unaAcepta() {
        val (d, preguntados) = simular(null, mapOf("josue" to "acepta"))
        assertEquals(listOf("angel", "garcia", "romero", "camacho", "josue", "angeldos"), preguntados)
        assertTrue(d.toString(), d is LoginReglas.Decision.Entra)
        assertEquals("josue", (d as LoginReglas.Decision.Entra).id)
    }

    /** la recordada acepta: UNA sola petición. */
    @Test
    fun sondeo_recordada() {
        val (d, preguntados) = simular("josue", mapOf("josue" to "acepta"))
        assertEquals(listOf("josue"), preguntados)
        assertTrue(d.toString(), d is LoginReglas.Decision.Entra)
        assertEquals("josue", (d as LoginReglas.Decision.Entra).id)
    }

    /** la recordada no acepta: una fallida y el abanico. */
    @Test
    fun sondeo_recordadaMala() {
        val (d, preguntados) = simular("josue", mapOf("romero" to "acepta"))
        assertEquals(listOf("josue", "angel", "garcia", "romero", "camacho", "josue", "angeldos"), preguntados)
        assertTrue(d.toString(), d is LoginReglas.Decision.Entra)
        assertEquals("romero", (d as LoginReglas.Decision.Entra).id)
    }

    /** ultimoGestor de un gestor que ya no existe: directo al abanico. */
    @Test
    fun sondeo_recordadaVieja() {
        val (d, preguntados) = simular("viejo", mapOf("garcia" to "acepta"))
        assertEquals(listOf("angel", "garcia", "romero", "camacho", "josue", "angeldos"), preguntados)
        assertTrue(d.toString(), d is LoginReglas.Decision.Entra)
        assertEquals("garcia", (d as LoginReglas.Decision.Entra).id)
    }

    /** la misma cuenta en dos carteras: empate, en el orden de GESTORES. */
    @Test
    fun sondeo_empate() {
        val (d, preguntados) = simular(null, mapOf("garcia" to "acepta", "angel" to "acepta"))
        assertEquals(listOf("angel", "garcia", "romero", "camacho", "josue", "angeldos"), preguntados)
        assertTrue(d.toString(), d is LoginReglas.Decision.Empate)
        assertEquals(listOf("angel", "garcia"), LoginReglas.opcionesEmpate((d as LoginReglas.Decision.Empate).ids, gestores).map { it.id })
    }

    /** la recordada no acepta y empatan otras dos. */
    @Test
    fun sondeo_empateConRecordadaMala() {
        val (d, preguntados) = simular("camacho", mapOf("angeldos" to "acepta", "romero" to "acepta"))
        assertEquals(listOf("camacho", "angel", "garcia", "romero", "camacho", "josue", "angeldos"), preguntados)
        assertTrue(d.toString(), d is LoginReglas.Decision.Empate)
        assertEquals(listOf("romero", "angeldos"), LoginReglas.opcionesEmpate((d as LoginReglas.Decision.Empate).ids, gestores).map { it.id })
    }

    /** una no contesta, otra acepta: entra la que acepta. */
    @Test
    fun sondeo_unaMudaOtraAcepta() {
        val (d, preguntados) = simular(null, mapOf("romero" to "muda", "camacho" to "acepta"))
        assertEquals(listOf("angel", "garcia", "romero", "camacho", "josue", "angeldos"), preguntados)
        assertTrue(d.toString(), d is LoginReglas.Decision.Entra)
        assertEquals("camacho", (d as LoginReglas.Decision.Entra).id)
    }

    /** unas mudas y las demás rechazan: hubo red, la contraseña está mal. */
    @Test
    fun sondeo_mudasYRechazos() {
        val (d, preguntados) = simular(null, mapOf("angel" to "muda", "garcia" to "muda"))
        assertEquals(listOf("angel", "garcia", "romero", "camacho", "josue", "angeldos"), preguntados)
        assertTrue(d.toString(), d is LoginReglas.Decision.Falla)
        assertEquals("Correo o contrasena incorrectos.", (d as LoginReglas.Decision.Falla).texto)
    }

    /** La URL y el cuerpo de cada pregunta, byte por byte los del fetch de JS (correo recortado por la hoja y por JS). */
    @Test
    fun sondeo_urlYCuerpo() {
        val correo = LoginReglas.correoDeCampo("\uFEFFa\"b\\c/d@x.mx")
        assertEquals("{\"email\":\"a\\\"b\\\\c/d@x.mx\",\"password\":\"p\\\"a\\\\s/s\\n\uD83D\uDE00\",\"returnSecureToken\":true}", LoginReglas.cuerpoSondeo(correo, "p\"a\\s/s\u000A\uD83D\uDE00"))
        assertEquals("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=AIzaSyCO2_1dcB5qkg0u6LiD9nPR7NA5C4XdS1A", LoginReglas.urlSondeo("AIzaSyCO2_1dcB5qkg0u6LiD9nPR7NA5C4XdS1A"))
    }

    /** El vigilante de pasos: el texto que escribe _vigilarPaso y sus topes. */
    @Test
    fun vigilante() {
        assertEquals("Se quedo en: preguntando a las carteras. Sin respuesta en 12 s.", LoginReglas.sinRespuesta(LoginReglas.PASO_SONDEO, LoginReglas.VIGILA_SONDEO_MS))
        assertEquals("Se quedo en: abriendo la sesion de Firebase. Sin respuesta en 8 s.", LoginReglas.sinRespuesta(LoginReglas.PASO_SESION, LoginReglas.VIGILA_SESION_MS))
        assertEquals(8000L, LoginReglas.TOPE_PETICION_MS)
    }

    /** sin gestor antes y sin bolsa: gestorActivo, ultimoGestor y la semilla. */
    @Test
    fun fijar_primeraVez() {
        val ini: Map<String, String> = emptyMap<String, String>()
        val f = LoginReglas.fijarGestor("angel", gestores) { ini[it] }
        assertTrue(f.ok)
        assertEquals(false, f.cambio)
        assertEquals(mapOf(
            "gestorActivo" to "angel",
            "nombreGestor" to "Angel Ubaldo",
            "ultimoGestor" to "angel"
        ).toSortedMap(), aplicar(ini, f))
    }

    /** la firma ya tiene algo: no se siembra. */
    @Test
    fun fijar_traeFirma() {
        val ini: Map<String, String> = mapOf(
            "nombreGestor" to "Mi firma",
            "telGestor" to "834/1"
        )
        val f = LoginReglas.fijarGestor("garcia", gestores) { ini[it] }
        assertTrue(f.ok)
        assertEquals(false, f.cambio)
        assertEquals(mapOf(
            "gestorActivo" to "garcia",
            "nombreGestor" to "Mi firma",
            "telGestor" to "834/1",
            "ultimoGestor" to "garcia"
        ).toSortedMap(), aplicar(ini, f))
    }

    /** firma con NBSP y BOM: trim() de JS la da por vacía y se siembra. */
    @Test
    fun fijar_firmaEnBlanco() {
        val ini: Map<String, String> = mapOf(
            "nombreGestor" to "\u00A0\uFEFF "
        )
        val f = LoginReglas.fijarGestor("romero", gestores) { ini[it] }
        assertTrue(f.ok)
        assertEquals(false, f.cambio)
        assertEquals(mapOf(
            "gestorActivo" to "romero",
            "nombreGestor" to "Romero",
            "ultimoGestor" to "romero"
        ).toSortedMap(), aplicar(ini, f))
    }

    /** la bolsa del que entra pisa la firma que había. */
    @Test
    fun fijar_restauraBolsa() {
        val ini: Map<String, String> = mapOf(
            "nombreGestor" to "De otro",
            "ajustes:camacho" to "{\"nombreGestor\":\"Carlos \\\"C\\\"\",\"telGestor\":\"834/9\",\"telControlaMx\":\"</x>\"}"
        )
        val f = LoginReglas.fijarGestor("camacho", gestores) { ini[it] }
        assertTrue(f.ok)
        assertEquals(false, f.cambio)
        assertEquals(mapOf(
            "ajustes:camacho" to "{\"nombreGestor\":\"Carlos \\\"C\\\"\",\"telGestor\":\"834/9\",\"telControlaMx\":\"</x>\"}",
            "gestorActivo" to "camacho",
            "nombreGestor" to "Carlos \"C\"",
            "telControlaMx" to "</x>",
            "telGestor" to "834/9",
            "ultimoGestor" to "camacho"
        ).toSortedMap(), aplicar(ini, f))
    }

    /** gestorActivo de un gestor que ya no existe: se guarda su bolsa, se borra y se limpia la memoria y el avance de envío (v421). */
    @Test
    fun fijar_gestorViejo() {
        val ini: Map<String, String> = mapOf(
            "gestorActivo" to "viejo",
            "nombreGestor" to "a\u000Ab\u0001\"\\/\uD83D\uDE00",
            "telGestor" to "",
            "iaHistorial:1" to "x",
            "sms:1" to "2",
            "contactoZ" to "3",
            "smsProgreso_1/1/2026" to "se borra (v421)"
        )
        val f = LoginReglas.fijarGestor("josue", gestores) { ini[it] }
        assertTrue(f.ok)
        assertEquals(true, f.cambio)
        assertEquals(mapOf(
            "ajustes:viejo" to "{\"nombreGestor\":\"a\\nb\\u0001\\\"\\\\/\uD83D\uDE00\",\"telGestor\":\"\"}",
            "gestorActivo" to "josue",
            "nombreGestor" to "Guillermo Garza",
            "ultimoGestor" to "josue"
        ).toSortedMap(), aplicar(ini, f))
    }

    /** tras «Cambiar de gestor» (sin gestorActivo) entra otro: la firma va a la bolsa del que salió (ultimoGestor), el que entra no la hereda y se limpian memoria y avance (v421). */
    @Test
    fun fijar_trasCambiarDeGestor() {
        val ini: Map<String, String> = mapOf(
            "ultimoGestor" to "angel",
            "nombreGestor" to "Angel Ubaldo \u00B7 834 300 3381",
            "telGestor" to "8343003381",
            "iaHistorial:8341234567" to "[1]",
            "iaVar:ficha" to "[\"a\"]",
            "smsProgreso_28/9/2026" to "{\"orden\":[\"-K1\"]}",
            "theme" to "dark"
        )
        val f = LoginReglas.fijarGestor("garcia", gestores) { ini[it] }
        assertTrue(f.ok)
        assertEquals(true, f.cambio)
        assertEquals(mapOf(
            "ajustes:angel" to "{\"nombreGestor\":\"Angel Ubaldo \u00B7 834 300 3381\",\"telGestor\":\"8343003381\"}",
            "gestorActivo" to "garcia",
            "nombreGestor" to "Garc\u00EDa",
            "theme" to "dark",
            "ultimoGestor" to "garcia"
        ).toSortedMap(), aplicar(ini, f))
    }

    /** tras «Cambiar de gestor» vuelve a entrar el MISMO: se limpia lo que prometió el diálogo y su firma vuelve de su bolsa (v421). */
    @Test
    fun fijar_mismoTrasCambiar() {
        val ini: Map<String, String> = mapOf(
            "ultimoGestor" to "angel",
            "nombreGestor" to "Mi firma",
            "telGestor" to "834/1",
            "iaPrevMsg:-K1:vencido" to "hola",
            "smsProgreso_28/9/2026" to "{}"
        )
        val f = LoginReglas.fijarGestor("angel", gestores) { ini[it] }
        assertTrue(f.ok)
        assertEquals(true, f.cambio)
        assertEquals(mapOf(
            "ajustes:angel" to "{\"nombreGestor\":\"Mi firma\",\"telGestor\":\"834/1\"}",
            "gestorActivo" to "angel",
            "nombreGestor" to "Mi firma",
            "telGestor" to "834/1",
            "ultimoGestor" to "angel"
        ).toSortedMap(), aplicar(ini, f))
    }

    /** bolsa que JSON.parse no lee: no se restaura nada. */
    @Test
    fun fijar_bolsaRota() {
        val ini: Map<String, String> = mapOf(
            "ajustes:angeldos" to "{\"nombreGestor\":"
        )
        val f = LoginReglas.fijarGestor("angeldos", gestores) { ini[it] }
        assertTrue(f.ok)
        assertEquals(false, f.cambio)
        assertEquals(mapOf(
            "ajustes:angeldos" to "{\"nombreGestor\":",
            "gestorActivo" to "angeldos",
            "nombreGestor" to "Angel Ubaldo",
            "ultimoGestor" to "angeldos"
        ).toSortedMap(), aplicar(ini, f))
    }

    /** bolsa "null": Object.entries lanza y no se restaura nada. */
    @Test
    fun fijar_bolsaNull() {
        val ini: Map<String, String> = mapOf(
            "ajustes:angel" to "null"
        )
        val f = LoginReglas.fijarGestor("angel", gestores) { ini[it] }
        assertTrue(f.ok)
        assertEquals(false, f.cambio)
        assertEquals(mapOf(
            "ajustes:angel" to "null",
            "gestorActivo" to "angel",
            "nombreGestor" to "Angel Ubaldo",
            "ultimoGestor" to "angel"
        ).toSortedMap(), aplicar(ini, f))
    }

    /** bolsa con números, arreglos, objetos y claves que pisan gestorActivo. */
    @Test
    fun fijar_bolsaRara() {
        val ini: Map<String, String> = mapOf(
            "ajustes:garcia" to "{\"telGestor\":5,\"telControlaMx\":1.5,\"nombreGestor\":true,\"gestorActivo\":\"romero\",\"2\":\"dos\",\"1\":\"uno\",\"arr\":[1,null,[2,3]],\"obj\":{\"a\":1},\"big\":1e21}"
        )
        val f = LoginReglas.fijarGestor("garcia", gestores) { ini[it] }
        assertTrue(f.ok)
        assertEquals(false, f.cambio)
        assertEquals(mapOf(
            "1" to "uno",
            "2" to "dos",
            "ajustes:garcia" to "{\"telGestor\":5,\"telControlaMx\":1.5,\"nombreGestor\":true,\"gestorActivo\":\"romero\",\"2\":\"dos\",\"1\":\"uno\",\"arr\":[1,null,[2,3]],\"obj\":{\"a\":1},\"big\":1e21}",
            "arr" to "1,,2,3",
            "big" to "1e+21",
            "gestorActivo" to "romero",
            "nombreGestor" to "true",
            "obj" to "[object Object]",
            "telControlaMx" to "1.5",
            "telGestor" to "5",
            "ultimoGestor" to "garcia"
        ).toSortedMap(), aplicar(ini, f))
    }

    /** bolsa que es un texto: se restaura letra por letra en "0", "1"… */
    @Test
    fun fijar_bolsaTexto() {
        val ini: Map<String, String> = mapOf(
            "ajustes:romero" to "\"ab\""
        )
        val f = LoginReglas.fijarGestor("romero", gestores) { ini[it] }
        assertTrue(f.ok)
        assertEquals(false, f.cambio)
        assertEquals(mapOf(
            "0" to "a",
            "1" to "b",
            "ajustes:romero" to "\"ab\"",
            "gestorActivo" to "romero",
            "nombreGestor" to "Romero",
            "ultimoGestor" to "romero"
        ).toSortedMap(), aplicar(ini, f))
    }

    /** un id que no está en GESTORES: no se toca nada. */
    @Test
    fun fijar_noConfigurada() {
        val ini: Map<String, String> = mapOf(
            "nombreGestor" to "x"
        )
        val f = LoginReglas.fijarGestor("nadie", gestores) { ini[it] }
        assertFalse(f.ok)
        assertTrue(f.escrituras.isEmpty())
    }

    /** JSON.stringify de textos con comillas, barras, controles y sustitutos sueltos. */
    @Test
    fun jsonTexto() {
        assertEquals("\"\"", LoginReglas.jsonTexto(""))
        assertEquals("\"abc\"", LoginReglas.jsonTexto("abc"))
        assertEquals("\"a\\\"b\"", LoginReglas.jsonTexto("a\"b"))
        assertEquals("\"a\\\\b\"", LoginReglas.jsonTexto("a\\b"))
        assertEquals("\"x/y\"", LoginReglas.jsonTexto("x/y"))
        assertEquals("\"</script>\"", LoginReglas.jsonTexto("</script>"))
        assertEquals("\"l1\\nl2\\r\\t\\b\\f\"", LoginReglas.jsonTexto("l1\u000Al2\u000D\u0009\u0008\u000C"))
        assertEquals("\"\\u0000\\u0001\\u001f\"", LoginReglas.jsonTexto("\u0000\u0001\u001F"))
        assertEquals("\"\u007F\u2028\u2029\"", LoginReglas.jsonTexto("\u007F\u2028\u2029"))
        assertEquals("\"\u00F1\uD83D\uDE00\"", LoginReglas.jsonTexto("\u00F1\uD83D\uDE00"))
        assertEquals("\"\\ud800\"", LoginReglas.jsonTexto("\uD800"))
        assertEquals("\"a\\udc00b\"", LoginReglas.jsonTexto("a\uDC00b"))
        assertEquals("\"\uD83D\uDE00\\ud83d\"", LoginReglas.jsonTexto("\uD83D\uDE00\uD83D"))
        assertEquals("{\"nombreGestor\":\"a\\\"b\",\"telGestor\":\"8/3\"}", LoginReglas.jsonObjetoDeTextos(listOf("nombreGestor" to "a\"b", "telGestor" to "8/3")))
    }

    /** La bolsa como la lee _fijarGestor: JSON.parse, Object.entries y String() de cada valor (null = JS lanza). */
    @Test
    fun entradasBolsa() {
        assertEquals(listOf<Pair<String, String>>(), LoginReglas.entradasBolsa("{}"))
        assertEquals(listOf<Pair<String, String>>(), LoginReglas.entradasBolsa(""))
        assertEquals(listOf<Pair<String, String>>("a" to "b"), LoginReglas.entradasBolsa(" {\"a\":\"b\"} "))
        assertEquals(listOf<Pair<String, String>>("a" to "y"), LoginReglas.entradasBolsa("{\"a\":\"x\",\"a\":\"y\"}"))
        assertEquals(listOf<Pair<String, String>>("1" to "uno", "2" to "dos", "b" to "1", "a" to "3"), LoginReglas.entradasBolsa("{\"b\":\"1\",\"2\":\"dos\",\"a\":\"3\",\"1\":\"uno\"}"))
        assertEquals(listOf<Pair<String, String>>("n" to "5", "f" to "1.5", "t" to "true", "z" to "null", "arr" to "1,,2,3", "o" to "[object Object]", "e" to "1e+21", "m" to "0", "d" to "0.1", "c" to "100"), LoginReglas.entradasBolsa("{\"n\":5,\"f\":1.5,\"t\":true,\"z\":null,\"arr\":[1,null,[2,3]],\"o\":{\"a\":1},\"e\":1e21,\"m\":-0,\"d\":0.1,\"c\":1E+2}"))
        assertEquals(listOf<Pair<String, String>>("0" to "uno", "1" to "[object Object]", "2" to "null"), LoginReglas.entradasBolsa("[\"uno\",{\"a\":1},null]"))
        assertEquals(listOf<Pair<String, String>>("0" to "h", "1" to "o", "2" to "l", "3" to "a"), LoginReglas.entradasBolsa("\"hola\""))
        assertEquals(listOf<Pair<String, String>>(), LoginReglas.entradasBolsa("5"))
        assertEquals(listOf<Pair<String, String>>(), LoginReglas.entradasBolsa("true"))
        assertEquals(null, LoginReglas.entradasBolsa("null"))
        assertEquals(null, LoginReglas.entradasBolsa("{"))
        assertEquals(null, LoginReglas.entradasBolsa("{\"a\":1,}"))
        assertEquals(null, LoginReglas.entradasBolsa("{'a':1}"))
        assertEquals(null, LoginReglas.entradasBolsa("{\"a\":\"\u0001\"}"))
        assertEquals(null, LoginReglas.entradasBolsa("NaN"))
        assertEquals(null, LoginReglas.entradasBolsa("   "))
        assertEquals(null, LoginReglas.entradasBolsa("{\"a\":01}"))
        assertEquals(null, LoginReglas.entradasBolsa("{\"a\":1.}"))
        assertEquals(null, LoginReglas.entradasBolsa("{\"a\":.5}"))
        assertEquals(null, LoginReglas.entradasBolsa("\u00A0{}"))
        assertEquals(listOf<Pair<String, String>>("a" to "/\u00E9\uD83D\uDE00\uD800"), LoginReglas.entradasBolsa("{\"a\":\"\\/\\u00e9\\uD83D\\uDE00\\uD800\"}"))
        assertEquals(null, LoginReglas.entradasBolsa("{\"a\":\"\\x41\"}"))
        assertEquals(listOf<Pair<String, String>>("4294967294" to "i", "4294967295" to "no", "01" to "no", "-1" to "no"), LoginReglas.entradasBolsa("{\"4294967294\":\"i\",\"4294967295\":\"no\",\"01\":\"no\",\"-1\":\"no\"}"))
        assertEquals(listOf<Pair<String, String>>(), LoginReglas.entradasBolsa("[]"))
        assertEquals(listOf<Pair<String, String>>("a" to ""), LoginReglas.entradasBolsa("{\"a\":[]}"))
        assertEquals(listOf<Pair<String, String>>("a" to "[object Object]"), LoginReglas.entradasBolsa("{\"a\":{}}"))
        assertEquals(emptyList<Pair<String, String>>(), LoginReglas.entradasBolsa(null))
    }

    /** Con gestor fijo: el texto de doLogin para cada código de Firebase (y el de Android traducido). */
    @Test
    fun textosConGestor() {
        assertEquals("Correo o contrase\u00F1a incorrectos.", LoginReglas.textoErrorEntrar("auth/invalid-credential"))
        assertEquals("Usuario no encontrado.", LoginReglas.textoErrorEntrar("auth/user-not-found"))
        assertEquals("Contrase\u00F1a incorrecta.", LoginReglas.textoErrorEntrar("auth/wrong-password"))
        assertEquals("Demasiados intentos. Espera un momento.", LoginReglas.textoErrorEntrar("auth/too-many-requests"))
        assertEquals("Error al iniciar sesi\u00F3n.", LoginReglas.textoErrorEntrar("auth/network-request-failed"))
        assertEquals("Error al iniciar sesi\u00F3n.", LoginReglas.textoErrorEntrar("auth/user-disabled"))
        assertEquals("Error al iniciar sesi\u00F3n.", LoginReglas.textoErrorEntrar("auth/internal-error"))
        assertEquals("Error al iniciar sesi\u00F3n.", LoginReglas.textoErrorEntrar(null))
        assertEquals("auth/invalid-credential", LoginReglas.codigoWeb("ERROR_INVALID_CREDENTIAL", null))
        assertEquals("auth/wrong-password", LoginReglas.codigoWeb("ERROR_WRONG_PASSWORD", null))
        assertEquals("auth/user-not-found", LoginReglas.codigoWeb("ERROR_USER_NOT_FOUND", null))
        assertEquals("auth/weak-password", LoginReglas.codigoWeb("ERROR_WEAK_PASSWORD", null))
        assertEquals("auth/invalid-credential", LoginReglas.codigoWeb("ERROR_INTERNAL_ERROR", "An internal error has occurred. [ INVALID_LOGIN_CREDENTIALS ]"))
        assertEquals(null, LoginReglas.codigoWeb("", null))
        assertEquals(null, LoginReglas.codigoWeb(null, null))
    }

    /** recuperarContrasena: el texto y si va en verde, para cada salida de Firebase. */
    @Test
    fun recuperar() {
        assertEquals("Escribe tu correo arriba y vuelve a tocar \"\u00BFOlvidaste tu contrase\u00F1a?\".", LoginReglas.RECUPERAR_SIN_CORREO)
        LoginReglas.resultadoRecuperar("a@x.mx", listOf(null)).let { assertEquals("Te mandamos un correo a a@x.mx para restablecer tu contrase\u00F1a. Revisa tambi\u00E9n la carpeta de spam.", it.texto); assertEquals(true, it.ok) }
        LoginReglas.resultadoRecuperar("x", listOf("auth/invalid-email")).let { assertEquals("Ese correo no tiene un formato v\u00E1lido.", it.texto); assertEquals(false, it.ok) }
        LoginReglas.resultadoRecuperar("b@x.mx", listOf("auth/user-not-found")).let { assertEquals("No hay ninguna cuenta con ese correo.", it.texto); assertEquals(false, it.ok) }
        LoginReglas.resultadoRecuperar("c@x.mx", listOf("auth/too-many-requests")).let { assertEquals("Demasiados intentos. Espera unos minutos.", it.texto); assertEquals(false, it.ok) }
        LoginReglas.resultadoRecuperar("d@x.mx", listOf("auth/network-request-failed")).let { assertEquals("No se pudo enviar el correo de recuperaci\u00F3n.", it.texto); assertEquals(false, it.ok) }
        LoginReglas.resultadoRecuperar("e@x.mx", listOf("auth/missing-email")).let { assertEquals("No se pudo enviar el correo de recuperaci\u00F3n.", it.texto); assertEquals(false, it.ok) }
        assertEquals("auth/user-not-found", LoginReglas.codigoRecuperar(true, "EMAIL_NOT_FOUND"))
        assertEquals("auth/invalid-email", LoginReglas.codigoRecuperar(true, "INVALID_EMAIL"))
        assertEquals("auth/too-many-requests", LoginReglas.codigoRecuperar(true, "TOO_MANY_ATTEMPTS_TRY_LATER : Too many unsuccessful login attempts."))
        assertEquals("auth/too-many-requests", LoginReglas.codigoRecuperar(true, "RESET_PASSWORD_EXCEED_LIMIT"))
        assertEquals("auth/missing-email", LoginReglas.codigoRecuperar(true, "MISSING_EMAIL"))
        assertEquals("auth/internal-error", LoginReglas.codigoRecuperar(true, "OTRA_COSA"))
        assertEquals("auth/internal-error", LoginReglas.codigoRecuperar(true, null))
        assertEquals("auth/network-request-failed", LoginReglas.codigoRecuperar(false, null))
    }

    /** Sin gestor fijo se pregunta a varias carteras: basta una; «no hay cuenta» solo si todas lo dicen. (Solo Kotlin.) */
    @Test
    fun recuperarEnVarias() {
        LoginReglas.resultadoRecuperar("a@x.mx", listOf<String?>(null, "auth/user-not-found")).let { assertEquals("Te mandamos un correo a a@x.mx para restablecer tu contrase\u00F1a. Revisa tambi\u00E9n la carpeta de spam.", it.texto); assertEquals(true, it.ok) }
        LoginReglas.resultadoRecuperar("a@x.mx", listOf<String?>("auth/user-not-found", "auth/user-not-found")).let { assertEquals("No hay ninguna cuenta con ese correo.", it.texto); assertEquals(false, it.ok) }
        LoginReglas.resultadoRecuperar("a@x.mx", listOf<String?>("auth/user-not-found", "auth/network-request-failed")).let { assertEquals("No se pudo enviar el correo de recuperaci\u00F3n.", it.texto); assertEquals(false, it.ok) }
        LoginReglas.resultadoRecuperar("a@x.mx", listOf<String?>("auth/invalid-email", "auth/too-many-requests")).let { assertEquals("Ese correo no tiene un formato v\u00E1lido.", it.texto); assertEquals(false, it.ok) }
        LoginReglas.resultadoRecuperar("a@x.mx", listOf<String?>("auth/too-many-requests", "auth/user-not-found")).let { assertEquals("Demasiados intentos. Espera unos minutos.", it.texto); assertEquals(false, it.ok) }
        LoginReglas.resultadoRecuperar("a@x.mx", listOf<String?>()).let { assertEquals("No se pudo enviar el correo de recuperaci\u00F3n.", it.texto); assertEquals(false, it.ok) }
    }

    /** _ajPasswordCambiar: validaciones en su orden y textos de Firebase. */
    @Test
    fun cambiarContrasena() {
        assertEquals("Primero inicia sesi\u00F3n.", LoginReglas.validarCambio(false, "x", "y", "z"))
        assertEquals("Llena los tres campos.", LoginReglas.validarCambio(true, "", "abcdef", "abcdef"))
        assertEquals("La contrase\u00F1a nueva y su repetici\u00F3n no coinciden.", LoginReglas.validarCambio(true, "vieja1", "abcdef", "abcdeg"))
        assertEquals("La contrase\u00F1a nueva debe tener al menos 6 caracteres.", LoginReglas.validarCambio(true, "vieja1", "abcde", "abcde"))
        assertNull(LoginReglas.validarCambio(true, "vieja1", "\uD83D\uDE00\uD83D\uDE00\uD83D\uDE00", "\uD83D\uDE00\uD83D\uDE00\uD83D\uDE00"))
        assertEquals("La contrase\u00F1a nueva es igual a la actual.", LoginReglas.validarCambio(true, "abcdef", "abcdef", "abcdef"))
        assertNull(LoginReglas.validarCambio(true, "vieja1", "nueva1", "nueva1"))
        assertEquals("Cambiando\u2026", LoginReglas.CAMBIANDO)
        assertEquals("Contrase\u00F1a cambiada. \u00DAsala la pr\u00F3xima vez que entres.", LoginReglas.CAMBIADA)
        assertEquals("La contrase\u00F1a actual no es correcta.", LoginReglas.textoErrorCambio("auth/invalid-credential"))
        assertEquals("La contrase\u00F1a actual no es correcta.", LoginReglas.textoErrorCambio("auth/wrong-password"))
        assertEquals("La contrase\u00F1a nueva es demasiado d\u00E9bil.", LoginReglas.textoErrorCambio("auth/weak-password"))
        assertEquals("Demasiados intentos. Espera unos minutos.", LoginReglas.textoErrorCambio("auth/too-many-requests"))
        assertEquals("No se pudo cambiar la contrase\u00F1a.", LoginReglas.textoErrorCambio("auth/requires-recent-login"))
        assertEquals("No se pudo cambiar la contrase\u00F1a.", LoginReglas.textoErrorCambio("auth/network-request-failed"))
        assertEquals("No se pudo cambiar la contrase\u00F1a.", LoginReglas.textoErrorCambio(null))
    }
}
