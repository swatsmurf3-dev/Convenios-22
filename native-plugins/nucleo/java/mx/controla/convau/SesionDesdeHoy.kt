package mx.controla.convau

/**
 * SesionDesdeHoy — abrir la sesión nativa desde Hoy sin cambiar de gestor (v463).
 *
 * Un teléfono que entró con la contraseña desde el WebView no tiene la sesión
 * nativa (CAMBIOS-v459): la app sigue con el WebView y Hoy no ve la cartera
 * (v462). El único camino era «Cambiar de gestor», y al volver a entrar se
 * borra la memoria de los mensajes de ese teléfono aunque entre el mismo
 * gestor (LoginReglas.PREFIJOS_CARTERA). Esto abre solo la sesión nativa del
 * gestor activo, la misma que el login abre en paralelo: no cambia de gestor
 * ni borra nada.
 *
 * Los textos y las decisiones puras (JUnit); los pinta SesionDialogo.
 */
object SesionDesdeHoy {

    const val BOTON = "Entrar con tu contraseña"
    const val TITULO = "Abrir la sesión de este teléfono"
    const val EXPLICA = "Escribe el correo y la contraseña con que entras a la app. " +
        "Solo se abre la sesión de este teléfono: no cambias de gestor ni se borra nada."
    const val CORREO = "Correo"
    const val CONTRASENA = "Contraseña"
    const val ENTRAR = "Entrar"
    const val ENTRANDO = "Entrando…"
    const val CANCELAR = "Cancelar"
    const val LISTO = "Listo: este teléfono ya tiene su sesión. Cierra la app y ábrela otra vez para que vaya más rápida."

    /** Tope para la respuesta de Firebase: después se dice y se puede volver a tocar Entrar. */
    const val TOPE_MS = 20_000L
    const val TARDO = "Firebase no contestó en 20 segundos. Revisa la señal y vuelve a tocar Entrar."

    /** Lo que falta antes de intentar; null = nada. */
    fun faltaDato(correo: String, contrasena: String): String? = when {
        correo.isBlank() -> "Escribe tu correo."
        !correo.contains('@') -> "Ese correo no tiene un formato válido."
        contrasena.isEmpty() -> "Escribe tu contraseña."
        else -> null
    }

    /**
     * Por qué no se abrió, con el dato para no adivinar (CLAUDE.md §8).
     * `codigo`, como lo nombra el SDK Web (LoginNativo.codigoDe); `detalle`,
     * el mensaje de la excepción para cuando no hay código; `cartera`, el
     * nombre del gestor activo (un correo de otra cartera también falla así).
     */
    fun textoFallo(codigo: String?, detalle: String, cartera: String): String = when (codigo) {
        "auth/invalid-credential", "auth/wrong-password", "auth/user-not-found" ->
            "Correo o contraseña incorrectos" + (if (cartera.isBlank()) "." else " para la cartera de $cartera.")
        "auth/too-many-requests" -> "Demasiados intentos. Espera un momento y vuelve a intentarlo."
        "auth/network-request-failed" -> "Sin conexión: no se pudo abrir la sesión. Vuelve a intentarlo con señal."
        "auth/invalid-email" -> "Ese correo no tiene un formato válido."
        "auth/user-disabled" -> "Esa cuenta está deshabilitada."
        else -> "No se pudo abrir la sesión (" + (codigo ?: detalle.trim().ifEmpty { "sin detalle" }) + ")."
    }
}
