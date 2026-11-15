package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** v526 · ServidorFuncionesTest — Firebase primero, Netlify solo cuando Firebase no está. */
class ServidorFuncionesTest {

    @Test fun laDireccionDeRespaldoEsLaMismaFuncionEnNetlify() {
        assertEquals(ServidorFunciones.SITIO_NETLIFY + "/armar-prompt",
            ServidorFunciones.respaldoDe(ServidorFunciones.SITIO_FIREBASE + "/armar-prompt"))
        assertEquals(ServidorFunciones.SITIO_NETLIFY + "/gemini-proxy",
            ServidorFunciones.respaldoDe(ServidorFunciones.SITIO_FIREBASE + "/gemini-proxy"))
        assertNull(ServidorFunciones.respaldoDe(ServidorFunciones.SITIO_NETLIFY + "/armar-prompt"))
        assertNull(ServidorFunciones.respaldoDe("https://otro.sitio/armar-prompt"))
        // Con el interruptor apagado no hay respaldo: todo va directo a Netlify.
        assertNull(ServidorFunciones.respaldoDe(ServidorFunciones.SITIO_FIREBASE + "/armar-prompt", usarFirebase = false))
    }

    @Test fun firebaseNoEstaSePasaANetlify() {
        assertTrue(ServidorFunciones.pasarAlRespaldo(404, false, false, false))   // aún no se despliega
        assertTrue(ServidorFunciones.pasarAlRespaldo(403, false, false, true))
        assertTrue(ServidorFunciones.pasarAlRespaldo(401, false, false, false))
        assertTrue(ServidorFunciones.pasarAlRespaldo(0, true, false, false))      // sin conexión con su dominio
        assertTrue(ServidorFunciones.pasarAlRespaldo(503, false, false, false))   // Google, no la función
    }

    @Test fun loQueContestaLaFuncionNoSeRepite() {
        assertFalse(ServidorFunciones.pasarAlRespaldo(200, false, false, true))
        assertFalse(ServidorFunciones.pasarAlRespaldo(429, false, false, true))   // la cuota: Netlify diría lo mismo
        assertFalse(ServidorFunciones.pasarAlRespaldo(500, false, false, true))   // su JSON de error
        assertFalse(ServidorFunciones.pasarAlRespaldo(502, false, false, true))   // gemini-proxy devuelve el HTTP de Gemini
        assertFalse(ServidorFunciones.pasarAlRespaldo(0, true, true, false))      // el tope venció: ya no hay tiempo
    }

    @Test fun firebaseSinGeminiPideNetlify() {
        // v527: la función contesta su JSON con respaldo "netlify" (503): se repite en Netlify.
        assertTrue(ServidorFunciones.pasarAlRespaldo(503, false, false, true, true))
        assertTrue(ServidorFunciones.pideRespaldo(mapOf("respaldo" to "netlify", "error" to mapOf("code" to 503))))
        assertFalse(ServidorFunciones.pideRespaldo(mapOf("error" to mapOf("code" to 429))))
        assertFalse(ServidorFunciones.pideRespaldo(null))
        assertFalse(ServidorFunciones.pasarAlRespaldo(0, true, true, false, true))      // el tope manda: ya no hay tiempo
        ServidorFunciones.anotar(503, false, true, true)
        assertEquals("Netlify (respaldo: Firebase sin Gemini)", ServidorFunciones.ultimo)
    }

    @Test fun loQueQuedaAnotadoNuncaEsVacio() {
        ServidorFunciones.anotar(200, false, false)
        assertEquals("Firebase · HTTP 200", ServidorFunciones.ultimo)
        ServidorFunciones.anotar(404, false, true)
        assertEquals("Netlify (respaldo: Firebase HTTP 404)", ServidorFunciones.ultimo)
        ServidorFunciones.anotar(0, true, true)
        assertEquals("Netlify (respaldo: Firebase sin conexión)", ServidorFunciones.ultimo)
    }
}
