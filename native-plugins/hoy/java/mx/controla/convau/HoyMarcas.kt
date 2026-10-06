package mx.controla.convau

import android.app.Activity
import java.util.TimeZone

/**
 * HoyMarcas — las marcas de hoy para la pantalla Hoy (v454, Gala.MARCAS_EN_HOY).
 *
 * Las mismas que en Clientes (CarteraGala.Semanas): la marca guardada en el
 * teléfono (GalaEstado: vista, escrito, WhatsApp), la hora del último mensaje
 * de hoy en la memoria de mensajes (MemoriaIA, iaHistorial) y lo enviado hoy
 * por el Centro de envío. Qué manda lo decide MarcasHoy.estado (nucleo,
 * JUnit); aquí solo se lee.
 *
 * Se lee todo de una vez en `refrescar()` (al pintar y al volver a Hoy) y
 * cada cliente se resuelve al pintarse. Nunca lanza: si algo falla, el
 * cliente sale sin marca y queda en la traza.
 */
internal class HoyMarcas(private val act: Activity) {

    private val zona: TimeZone get() = TimeZone.getDefault()
    private val ctxDatos: android.content.Context get() = PrefsNativas.contexto() ?: act.applicationContext

    private var marcas: Map<String, MarcasHoy.Marca> = emptyMap()
    private var memoria: Map<String, String> = emptyMap()
    private var centroHoy: Set<String> = emptySet()
    private val porCliente = HashMap<String, MarcasHoy.Estado>()

    fun refrescar() {
        porCliente.clear()
        if (!Gala.MARCAS_HOY || !Gala.MARCAS_EN_HOY) return
        try {
            marcas = GalaEstado.marcasHoy(act)
            memoria = MemoriaIA.todo(ctxDatos)
            val claves = ClientesGala.clavesCentro(System.currentTimeMillis(), zona)
            val semana = ClientesGala.semanaDeCentro(claves.map { PrefsNativas.leer(ctxDatos, it) })
            centroHoy = semana.filterValues { it.getOrNull(6) == true }.keys
        } catch (err: Throwable) {
            Traza.anota("HoyMarcas.refrescar", err)
            marcas = emptyMap()
            memoria = emptyMap()
            centroHoy = emptySet()
        }
    }

    /** La marca de hoy de un cliente (NADA si no tiene o con el interruptor apagado). */
    fun de(clienteId: String, telefono: String): MarcasHoy.Estado {
        if (!Gala.MARCAS_HOY || !Gala.MARCAS_EN_HOY || clienteId.isEmpty()) return MarcasHoy.NADA
        return porCliente.getOrPut(clienteId) {
            try {
                val clave = MensajeCrudo.claveHistorial(mapOf("telefono" to telefono), clienteId)
                val envio = MarcasHoy.ultimoEnvioHoy(memoria[AjustesContrato.PREFIJO_HISTORIAL + clave], System.currentTimeMillis(), zona)
                MarcasHoy.estado(marcas[clienteId], envio, clienteId in centroHoy)
            } catch (err: Throwable) {
                Traza.anota("HoyMarcas.de", err)
                MarcasHoy.NADA
            }
        }
    }

    /** La línea del renglón («Escrito 10:42»); null = sin marca. */
    fun linea(clienteId: String, telefono: String): MarcasHoy.Linea? =
        MarcasHoy.linea(de(clienteId, telefono), System.currentTimeMillis(), zona, conSeguimiento = false)
}
