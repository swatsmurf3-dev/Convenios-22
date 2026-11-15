package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * ServidorFunciones — dónde viven armar-prompt y gemini-proxy (v526)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Desde la v526 las funciones corren en Firebase (proyecto convenios-514814) y
 * Netlify queda de RESPALDO. Es lo mismo que www/servidor-funciones.js
 * (herramientas/servidor-funciones.mjs comprueba que las direcciones y la
 * regla del respaldo dicen lo mismo; aquí, JUnit: ServidorFuncionesTest).
 *
 * Interruptor de emergencia: USAR_FIREBASE. En false todo va a Netlify
 * como en la v525.
 *
 * El respaldo se usa SOLO cuando Firebase no está: 404 (aún no se
 * despliega), 401/403 (no deja entrar), sin conexión con su dominio, o
 * 502/503/504 sin el JSON de la función (lo contestó Google, no la
 * función). Un error que SÍ viene de la función (su JSON con error) no se
 * repite en Netlify: es el mismo código. Un tope vencido tampoco.
 * v527: en Firebase no hay Gemini (Angel: solo OpenAI); lo que necesita Gemini
 * contesta su JSON con `respaldo: "netlify"` (HTTP 503) y se repite en Netlify.
 */
object ServidorFunciones {

    const val USAR_FIREBASE = true
    const val SITIO_FIREBASE = "https://us-central1-convenios-514814.cloudfunctions.net"
    const val SITIO_NETLIFY = "https://magenta-chaja-f4a2b0.netlify.app/.netlify/functions"
    val SITIO: String = if (USAR_FIREBASE) SITIO_FIREBASE else SITIO_NETLIFY

    /** Lo último que pasó, para Ajustes → Permisos (nunca vacío). */
    @Volatile var ultimo: String = "sin llamadas todavía"

    /** La misma función en Netlify, o null si la URL no es de Firebase (o el interruptor está apagado). */
    fun respaldoDe(url: String, usarFirebase: Boolean = USAR_FIREBASE): String? {
        if (!usarFirebase || !url.startsWith("$SITIO_FIREBASE/")) return null
        return SITIO_NETLIFY + url.substring(SITIO_FIREBASE.length)
    }

    /**
     * ¿Firebase no estaba? `codigo`: el HTTP (0 sin respuesta); `falloRed`: no hubo
     * respuesta; `vencio`: se acabó el tope; `esJsonDeLaFuncion`: el cuerpo es JSON.
     */
    fun pasarAlRespaldo(codigo: Int, falloRed: Boolean, vencio: Boolean, esJsonDeLaFuncion: Boolean, pideRespaldo: Boolean = false): Boolean {
        if (vencio) return false
        if (falloRed) return true
        if (pideRespaldo) return true   // v527: la función lo pide (Firebase sin Gemini)
        if (codigo == 404 || codigo == 401 || codigo == 403) return true
        if ((codigo == 502 || codigo == 503 || codigo == 504) && !esJsonDeLaFuncion) return true
        return false
    }

    /** ¿El JSON de la función pide el respaldo (v527)? */
    fun pideRespaldo(json: Any?): Boolean = (json as? Map<*, *>)?.get("respaldo") == "netlify"

    /** Anota en `ultimo` qué pasó con la llamada a Firebase y si se fue al respaldo. */
    fun anotar(codigo: Int, falloRed: Boolean, alRespaldo: Boolean, pidio: Boolean = false) {
        val motivo = if (falloRed) "sin conexión" else if (pidio) "sin Gemini" else "HTTP $codigo"
        ultimo = if (alRespaldo) "Netlify (respaldo: Firebase $motivo)" else "Firebase · $motivo"
    }
}
