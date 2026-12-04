package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** v535 · La app se actualiza sola (Actualizacion): lo que se decide sin teléfono. */
class ActualizacionTest {

    private val sha = "ab".repeat(32)
    private val v535 = Actualizacion.Version(243, "v535", 22_535_630, sha, "https://objetos.example/apk?firma=1")

    @Test fun leeLaRespuestaDeLaFuncion() {
        val (v, porque) = Actualizacion.leer(mapOf(
            "build" to 243, "version" to "v535", "tamano" to 22_535_630.0,
            "sha256" to sha.uppercase(), "url" to "https://objetos.example/apk?firma=1", "ms" to 1L,
        ))
        assertEquals(v535, v)
        assertEquals("ok", porque)

        // Un error de la función llega tal cual, con el código si el mensaje no lo trae.
        val (sinLlave, msj) = Actualizacion.leer(mapOf("error" to mapOf("code" to 503, "message" to "app-version: falta CONVAU_GITHUB_LECTURA")))
        assertNull(sinLlave)
        assertEquals("app-version: falta CONVAU_GITHUB_LECTURA (HTTP 503)", msj)
        assertEquals("error sin detalle (HTTP 500)", Actualizacion.leer(mapOf("error" to mapOf("code" to 500))).second)

        // Sin build, sin huella o sin enlace https: no hay versión, y dice cuál falta.
        assertTrue(Actualizacion.leer(mapOf("sha256" to sha, "url" to "https://x")).second.contains("número"))
        assertTrue(Actualizacion.leer(mapOf("build" to 5, "sha256" to "corta", "url" to "https://x")).second.contains("huella"))
        assertTrue(Actualizacion.leer(mapOf("build" to 5, "sha256" to sha, "url" to "http://x")).second.contains("enlace"))
        assertTrue(Actualizacion.leer("<html>").second.contains("JSON"))
        // Sin la versión de la app, se nombra por el APK.
        assertEquals("APK 9", Actualizacion.nombre(Actualizacion.leer(mapOf("build" to 9, "sha256" to sha, "url" to "https://x")).first!!))
    }

    @Test fun nuevaSoloSiElApkEsMayor() {
        assertTrue(Actualizacion.hayNueva(1, v535))     // los APK de antes de la v535 salían con versionCode 1
        assertTrue(Actualizacion.hayNueva(242, v535))
        assertFalse(Actualizacion.hayNueva(243, v535))
        assertFalse(Actualizacion.hayNueva(250, v535))
    }

    @Test fun cuandoVuelveAPreguntar() {
        val n = Actualizacion.Estado.Nada
        val t0 = 1_000_000_000L
        assertTrue(Actualizacion.tocaRevisar(t0, 0L, false, n))                                   // nunca se ha preguntado
        assertFalse(Actualizacion.tocaRevisar(t0 + 29 * 60_000L, t0, false, n))
        assertTrue(Actualizacion.tocaRevisar(t0 + 30 * 60_000L, t0, false, n))
        assertFalse(Actualizacion.tocaRevisar(t0 + 4 * 60_000L, t0, true, n))                     // tras un fallo, a los 5 min
        assertTrue(Actualizacion.tocaRevisar(t0 + 5 * 60_000L, t0, true, n))
        assertTrue(Actualizacion.tocaRevisar(t0 - 1, t0, false, n))                               // el reloj se fue para atrás
        // A media descarga o instalación, nunca.
        assertFalse(Actualizacion.tocaRevisar(t0 + 99 * 60_000L, t0, false, Actualizacion.Estado.Bajando(v535, 10)))
        assertFalse(Actualizacion.tocaRevisar(t0 + 99 * 60_000L, t0, false, Actualizacion.Estado.Instalando(v535)))
        assertTrue(Actualizacion.tocaRevisar(t0 + 99 * 60_000L, t0, false, Actualizacion.Estado.Lista(v535)))
    }

    /** v540 · Angel: «que revise cada que reinicio la app». Abrirla otra vez no espera los 30 min. */
    @Test fun alAbrirLaAppOtraVezPreguntaEnEseMomento() {
        val n = Actualizacion.Estado.Nada
        val t0 = 1_000_000_000L
        // Revisada hace un minuto (el proceso siguió vivo): al volver del fondo espera, al abrir la app no.
        assertFalse(Actualizacion.tocaRevisar(t0 + 60_000L, t0, false, n))
        assertTrue(Actualizacion.tocaRevisar(t0 + 60_000L, t0, false, n, abrioLaApp = true))
        assertTrue(Actualizacion.tocaRevisar(t0 + 60_000L, t0, true, n, abrioLaApp = true))           // tampoco los 5 min del fallo
        assertTrue(Actualizacion.tocaRevisar(t0, t0, false, Actualizacion.Estado.Lista(v535), abrioLaApp = true))
        assertTrue(Actualizacion.tocaRevisar(t0, t0, false, Actualizacion.Estado.Fallo(v535, "bajar", "HTTP 403"), abrioLaApp = true))
        // A media descarga o instalación, tampoco al abrir.
        assertFalse(Actualizacion.tocaRevisar(t0 + 60_000L, t0, false, Actualizacion.Estado.Bajando(v535, 10), abrioLaApp = true))
        assertFalse(Actualizacion.tocaRevisar(t0 + 60_000L, t0, false, Actualizacion.Estado.Instalando(v535), abrioLaApp = true))
    }

    @Test fun elRenglonDeHoy() {
        assertNull(Actualizacion.renglon(Actualizacion.Estado.Nada))
        assertEquals("Versión nueva v535 · bajando 0%", Actualizacion.renglon(Actualizacion.Estado.Bajando(v535, 0)))
        assertEquals("Versión nueva v535 · bajando 50%", Actualizacion.renglon(Actualizacion.Estado.Bajando(v535, 11_267_815)))
        // Completo pero sin comprobar todavía: 99, no 100.
        assertEquals("Versión nueva v535 · bajando 99%", Actualizacion.renglon(Actualizacion.Estado.Bajando(v535, 22_535_630)))
        assertEquals("Versión nueva APK 9 · bajando 2.0 MB",
            Actualizacion.renglon(Actualizacion.Estado.Bajando(v535.copy(build = 9, version = "", tamano = 0), 2_097_152)))
        assertEquals("Versión nueva v535 lista · Actualizar", Actualizacion.renglon(Actualizacion.Estado.Lista(v535)))
        assertEquals("Para instalar v535, activa «Permitir de esta fuente» y regresa", Actualizacion.renglon(Actualizacion.Estado.Permiso(v535)))
        assertEquals("Instalando v535…", Actualizacion.renglon(Actualizacion.Estado.Instalando(v535)))
        assertEquals("No se pudo bajar v535 (HTTP 403) · Tocar para reintentar",
            Actualizacion.renglon(Actualizacion.Estado.Fallo(v535, "bajar", "HTTP 403")))
        assertEquals("No se pudo bajar v535 (sin detalle) · Tocar para reintentar",
            Actualizacion.renglon(Actualizacion.Estado.Fallo(v535, "bajar", " ")))

        // Bajando o instalando no se toca; lo demás sí.
        assertFalse(Actualizacion.tocable(Actualizacion.Estado.Bajando(v535, 1)))
        assertFalse(Actualizacion.tocable(Actualizacion.Estado.Instalando(v535)))
        assertTrue(Actualizacion.tocable(Actualizacion.Estado.Lista(v535)))
        assertTrue(Actualizacion.tocable(Actualizacion.Estado.Permiso(v535)))
        assertTrue(Actualizacion.tocable(Actualizacion.Estado.Fallo(v535, "instalar", "x")))
    }

    @Test fun loQueDiceElInstalador() {
        // Cancelar no es un fallo: vuelve a «Actualizar» con el aviso.
        val cancelado = Actualizacion.trasInstalador(v535, Actualizacion.STATUS_CANCELADO, null)
        assertEquals("Se canceló la instalación de v535 · Actualizar", Actualizacion.renglon(cancelado))
        // Los fallos llevan el código y el mensaje de Android.
        assertEquals("No se pudo instalar v535 (falta espacio en el teléfono · código 6) · Tocar para reintentar",
            Actualizacion.renglon(Actualizacion.trasInstalador(v535, 6, "")))
        assertEquals("la firma no es la de la instalada · código 5 · INSTALL_FAILED_UPDATE_INCOMPATIBLE: signatures do not match",
            Actualizacion.motivoInstalador(5, "INSTALL_FAILED_UPDATE_INCOMPATIBLE:   signatures do not match"))
        assertEquals("choca con la instalada · código 5", Actualizacion.motivoInstalador(5, null))
        assertTrue(Actualizacion.motivoInstalador(99, "x").startsWith("Android no la instaló · código 99"))
        // Ninguno vacío.
        for (s in -1..9) assertTrue(Actualizacion.motivoInstalador(s, null).isNotBlank())
    }

    @Test fun laHuella() {
        assertTrue(Actualizacion.huellaValida(sha))
        assertFalse(Actualizacion.huellaValida(sha.uppercase()))   // se guarda en minúsculas
        assertFalse(Actualizacion.huellaValida(sha.drop(1)))
        assertTrue(Actualizacion.mismaHuella(sha, sha.uppercase()))
        assertFalse(Actualizacion.mismaHuella("", ""))
        assertFalse(Actualizacion.mismaHuella(sha, "cd".repeat(32)))
    }

    @Test fun elDiagnostico() {
        val l = Actualizacion.lineaDiagnostico(243, "v535", "revisada 10:42 · al día", Actualizacion.Estado.Nada)
        assertEquals("v535 · APK 243 · revisada 10:42 · al día · sin versión nueva", l)
        assertNotNull(Actualizacion.lineaDiagnostico(1, "", "", Actualizacion.Estado.Lista(v535)).takeIf { it.contains("sin revisar todavía") && it.contains("lista") })
    }
}
