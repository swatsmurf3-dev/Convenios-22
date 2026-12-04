package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * Actualizacion — ¿hay versión nueva y qué dice Hoy? (v535, Gala.ACTUALIZAR)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (4-dic): «que la misma aplicación se actualice cuando haya una nueva
 * versión sin tener que estar descargando y descargando el APK»; «sin que la
 * app mande notificación».
 *
 * La app le pregunta a la función app-version (Firebase, firebase/funciones/
 * actualizacion.mjs) cuál es el último APK. Si es más nuevo que el instalado
 * (el versionCode es la corrida del CI, la misma del tag vN), lo baja sin
 * interrumpir, comprueba su huella SHA-256 y en Hoy sale un renglón:
 * «Versión nueva v535 lista · Actualizar». Al tocarlo, el instalador de
 * Android lo pone encima. Nunca una notificación: solo ese renglón.
 *
 * Aquí, lo que se puede probar sin teléfono (JUnit: ActualizacionTest): leer la
 * respuesta, si es nueva, cuándo volver a preguntar, el texto del renglón en
 * cada estado y qué quiere decir cada respuesta del instalador. La red, la
 * descarga y el instalador están en ActualizarApp (gala).
 */
object Actualizacion {

    /** La función de Firebase (ServidorFunciones.SITIO_FIREBASE + "/" + FUNCION). */
    const val FUNCION = "app-version"

    /**
     * Al volver a Hoy se pregunta como mucho cada 30 min… (v540: al abrir la app otra vez se
     * pregunta en ese momento, sin esperarlos: tocaRevisar con `abrioLaApp`).
     */
    const val REVISAR_CADA_MS = 30 * 60_000L

    /** …y tras una revisión fallida, a los 5 min. */
    const val REINTENTAR_ERROR_MS = 5 * 60_000L

    /** Lo que contesta app-version. */
    data class Version(
        val build: Long,
        val version: String,
        val tamano: Long,
        val sha256: String,
        val url: String,
    )

    /** Lo que se sabe de la versión nueva. Lo enseña el renglón de Hoy. */
    sealed class Estado {
        /** Al día, sin revisar todavía o con el interruptor apagado: no hay renglón. */
        object Nada : Estado()
        data class Bajando(val v: Version, val bajado: Long) : Estado()
        /** Bajada y con su huella: falta tocar. `aviso` = lo que pasó con el intento anterior. */
        data class Lista(val v: Version, val aviso: String? = null) : Estado()
        /** Android pidió «Permitir de esta fuente»: al volver con el permiso, sigue sola. */
        data class Permiso(val v: Version) : Estado()
        data class Instalando(val v: Version) : Estado()
        /** `accion`: «bajar», «comprobar» o «instalar». `dato`: lo que se sabe (CLAUDE.md §8). */
        data class Fallo(val v: Version, val accion: String, val dato: String) : Estado()
    }

    private val HEX64 = Regex("^[0-9a-f]{64}$")

    /** Una huella SHA-256 en hexadecimal, en minúsculas. */
    fun huellaValida(sha: String): Boolean = HEX64.matches(sha)

    /** ¿Lo bajado es lo publicado? (sin importar mayúsculas). */
    fun mismaHuella(a: String, b: String): Boolean = a.isNotEmpty() && a.equals(b, ignoreCase = true)

    /**
     * La respuesta de app-version: la versión, o null y por qué (el mensaje de la
     * función si trae error; nunca vacío).
     */
    fun leer(json: Any?): Pair<Version?, String> {
        val m = json as? Map<*, *> ?: return null to "el servidor no contestó con un JSON"
        (m["error"] as? Map<*, *>)?.let { e ->
            val msj = (e["message"] as? String)?.trim().orEmpty()
            val codigo = (e["code"] as? Number)?.toInt()
            return null to (msj.ifEmpty { "error sin detalle" } + (if (codigo != null && !msj.contains("HTTP")) " (HTTP $codigo)" else ""))
        }
        val build = (m["build"] as? Number)?.toLong() ?: 0L
        if (build <= 0L) return null to "la respuesta no trae el número del APK"
        val sha = ((m["sha256"] as? String) ?: "").trim().lowercase()
        if (!huellaValida(sha)) return null to "la respuesta no trae la huella del APK"
        val url = ((m["url"] as? String) ?: "").trim()
        if (!url.startsWith("https://")) return null to "la respuesta no trae el enlace del APK"
        val version = ((m["version"] as? String) ?: "").trim()
        val tamano = ((m["tamano"] as? Number)?.toLong() ?: 0L).coerceAtLeast(0L)
        return Version(build, version, tamano, sha, url) to "ok"
    }

    /** ¿Es más nueva que la instalada? (versionCode = corrida del CI). */
    fun hayNueva(instalado: Long, v: Version): Boolean = v.build > instalado

    /** Cómo se nombra: «v535», o «APK 243» si el release no trae la versión de la app. */
    fun nombre(v: Version): String = v.version.ifBlank { "APK " + v.build }

    /**
     * ¿Toca preguntar otra vez? Nunca a media descarga o instalación. v540 · `abrioLaApp`: la app se
     * abrió otra vez desde la última revisión (Angel: «que revise cada que reinicio la app»). Entonces
     * toca sin esperar los 30 min, aunque el proceso siguiera vivo: en el Bluebird el lector del banco
     * lo mantiene vivo y cerrar la app no ponía el reloj en cero.
     */
    fun tocaRevisar(ahora: Long, ultima: Long, ultimaFallo: Boolean, estado: Estado, abrioLaApp: Boolean = false): Boolean {
        when (estado) {
            is Estado.Bajando, is Estado.Instalando -> return false
            is Estado.Nada, is Estado.Lista, is Estado.Permiso, is Estado.Fallo -> {}
        }
        if (abrioLaApp) return true
        if (ultima <= 0L || ahora < ultima) return true
        return ahora - ultima >= (if (ultimaFallo) REINTENTAR_ERROR_MS else REVISAR_CADA_MS)
    }

    /** El porcentaje de la descarga, 0 a 99 (el 100 es «lista»). -1 si no se sabe el tamaño. */
    fun porcentaje(bajado: Long, tamano: Long): Int {
        if (tamano <= 0L) return -1
        return (bajado.coerceAtLeast(0L) * 100L / tamano).toInt().coerceIn(0, 99)
    }

    /** El texto del renglón de Hoy, o null si no va. Ninguno vacío (CLAUDE.md §8). */
    fun renglon(e: Estado): String? = when (e) {
        is Estado.Nada -> null
        is Estado.Bajando -> {
            val p = porcentaje(e.bajado, e.v.tamano)
            "Versión nueva " + nombre(e.v) + " · bajando" + (if (p >= 0) " $p%" else " " + megas(e.bajado) + " MB")
        }
        is Estado.Lista -> (e.aviso?.takeIf { it.isNotBlank() } ?: ("Versión nueva " + nombre(e.v) + " lista")) + " · Actualizar"
        is Estado.Permiso -> "Para instalar " + nombre(e.v) + ", activa «Permitir de esta fuente» y regresa"
        is Estado.Instalando -> "Instalando " + nombre(e.v) + "…"
        is Estado.Fallo -> "No se pudo " + e.accion + " " + nombre(e.v) + " (" + e.dato.ifBlank { "sin detalle" } + ") · Tocar para reintentar"
    }

    /** ¿Tocar el renglón hace algo? (bajando o instalando, no). */
    fun tocable(e: Estado): Boolean = when (e) {
        is Estado.Nada, is Estado.Bajando, is Estado.Instalando -> false
        is Estado.Lista, is Estado.Permiso, is Estado.Fallo -> true
    }

    private fun megas(b: Long): String = String.format(java.util.Locale.US, "%.1f", b / 1_048_576.0)

    // ── El instalador de Android (PackageInstaller.STATUS_*) ─────────────
    // Los valores son los de la plataforma; aquí sin importar android para la prueba.
    const val STATUS_PENDIENTE = -1      // STATUS_PENDING_USER_ACTION
    const val STATUS_EXITO = 0           // STATUS_SUCCESS
    const val STATUS_CANCELADO = 3       // STATUS_FAILURE_ABORTED

    /** Qué dijo el instalador cuando no instaló: con el código y su mensaje, para no adivinar. */
    fun motivoInstalador(status: Int, mensaje: String?): String {
        val que = when (status) {
            1 -> "Android no la instaló"
            2 -> "Android o el administrador del equipo la bloqueó"
            STATUS_CANCELADO -> "se canceló"
            4 -> "Android dice que el APK no es válido"
            5 -> if (mensaje?.contains("signature", ignoreCase = true) == true) "la firma no es la de la instalada"
                 else "choca con la instalada"
            6 -> "falta espacio en el teléfono"
            7 -> "no es compatible con este teléfono"
            8 -> "Android tardó demasiado"
            else -> "Android no la instaló"
        }
        val detalle = mensaje?.trim()?.replace(Regex("\\s+"), " ")?.take(90).orEmpty()
        return que + " · código " + status + (if (detalle.isNotEmpty()) " · " + detalle else "")
    }

    /** El estado tras la respuesta del instalador (sin contar PENDIENTE ni EXITO). */
    fun trasInstalador(v: Version, status: Int, mensaje: String?): Estado =
        if (status == STATUS_CANCELADO) Estado.Lista(v, "Se canceló la instalación de " + nombre(v))
        else Estado.Fallo(v, "instalar", motivoInstalador(status, mensaje))

    /** La línea del diagnóstico (Ajustes): qué versión hay y cómo fue la última revisión. */
    fun lineaDiagnostico(instalado: Long, nombreInstalado: String, ultima: String, estado: Estado): String {
        val yo = nombreInstalado.ifBlank { "sin versión" } + " · APK " + instalado
        val ahora = renglon(estado) ?: "sin versión nueva"
        return yo + " · " + ultima.ifBlank { "sin revisar todavía" } + " · " + ahora
    }
}
