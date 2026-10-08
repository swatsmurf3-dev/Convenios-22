package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * SesionDesdeHoyTest — abrir la sesión nativa desde Hoy (v463): qué falta
 * antes de intentar, por qué falló y el aviso de Hoy con y sin el botón.
 */
class SesionDesdeHoyTest {

    @Test fun faltaDato() {
        assertEquals("Escribe tu correo.", SesionDesdeHoy.faltaDato("  ", "x"))
        assertEquals("Ese correo no tiene un formato válido.", SesionDesdeHoy.faltaDato("garcia", "x"))
        assertEquals("Escribe tu contraseña.", SesionDesdeHoy.faltaDato("garcia@correo.mx", ""))
        assertNull(SesionDesdeHoy.faltaDato("garcia@correo.mx", " clave con espacios "))
    }

    @Test fun textoFallo() {
        // La credencial mala dice de qué cartera (un correo de otra cartera también cae aquí).
        assertEquals("Correo o contraseña incorrectos para la cartera de García.",
            SesionDesdeHoy.textoFallo("auth/invalid-credential", "", "García"))
        assertEquals("Correo o contraseña incorrectos.", SesionDesdeHoy.textoFallo("auth/wrong-password", "", ""))
        assertTrue(SesionDesdeHoy.textoFallo("auth/network-request-failed", "", "García").startsWith("Sin conexión"))
        assertTrue(SesionDesdeHoy.textoFallo("auth/too-many-requests", "", "García").startsWith("Demasiados intentos"))
        // Sin causa conocida: el código o, sin código, el mensaje; nunca vacío (CLAUDE.md §8).
        assertEquals("No se pudo abrir la sesión (auth/internal-error).", SesionDesdeHoy.textoFallo("auth/internal-error", "x", "García"))
        assertEquals("No se pudo abrir la sesión (sin app nativa para garcia).", SesionDesdeHoy.textoFallo(null, " sin app nativa para garcia ", "García"))
        assertEquals("No se pudo abrir la sesión (sin detalle).", SesionDesdeHoy.textoFallo(null, "  ", "García"))
    }

    @Test fun avisoDeHoyConBoton() {
        // Con el botón no manda a «Cambiar de gestor»: dice que no se borra nada.
        val con = HoyContacto.avisoSinCartera(sesionNativa = false, conBoton = true)
        assertTrue(con.contains("sesión nativa"))
        assertTrue(con.contains("no se borra nada"))
        assertFalse(con.contains("Cambiar de gestor"))
        // Sin el botón (interruptor apagado), el de la v462 con su costo.
        assertTrue(HoyContacto.avisoSinCartera(sesionNativa = false).contains("Cambiar de gestor"))
        // Con sesión, el botón no cambia nada: la cartera está llegando.
        assertEquals(HoyContacto.avisoSinCartera(sesionNativa = true), HoyContacto.avisoSinCartera(sesionNativa = true, conBoton = true))
    }
}
