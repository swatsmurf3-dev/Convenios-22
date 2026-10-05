package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * PanelesGalaTest — los paneles de Herramientas en Gala (v437): el rótulo
 * de cada panel sale de la sección de su fila (y nunca vacío), y el título
 * se parte en su parte recta y su cola en cursiva.
 */
class PanelesGalaTest {

    @Test fun elRotuloEsLaSeccionDeSuFila() {
        assertEquals("Cartera", PanelesGala.rotulo("zonas"))
        assertEquals("Este teléfono", PanelesGala.rotulo("avisos"))
        assertEquals("Este teléfono", PanelesGala.rotulo("permisos"))
        assertEquals("Tu cuenta", PanelesGala.rotulo("cuenta"))
        assertEquals("La jornada", PanelesGala.rotulo("envio"))
        assertEquals("Cómo se escriben", PanelesGala.rotulo("plantillas"))
        assertEquals("Cómo se escriben", PanelesGala.rotulo("firma"))
    }

    @Test fun unPanelSinFilaNoDejaElRotuloVacio() {
        assertEquals("Herramientas", PanelesGala.rotulo("rutas"))
        assertEquals("Herramientas", PanelesGala.rotulo(""))
        assertEquals("Herramientas", PanelesGala.rotulo(null))
        assertEquals("Cartera", PanelesGala.rotulo(" zonas "))
    }

    @Test fun elTituloSeParteEnRectoYCursiva() {
        assertEquals("Gestionar" to "zonas", PanelesGala.titulo("Gestionar zonas"))
        assertEquals("Plantillas" to "de WhatsApp", PanelesGala.titulo("Plantillas de WhatsApp"))
        assertEquals("Centro" to "de envío", PanelesGala.titulo("Centro de envío"))
        assertEquals("Mi" to "cuenta", PanelesGala.titulo("Mi cuenta"))
        assertEquals("Avisos" to "", PanelesGala.titulo("Avisos"))
        assertEquals("Firma" to "y contacto", PanelesGala.titulo("  Firma   y\tcontacto "))
        assertEquals("Herramientas" to "", PanelesGala.titulo(""))
        assertEquals("Herramientas" to "", PanelesGala.titulo(null))
    }
}
