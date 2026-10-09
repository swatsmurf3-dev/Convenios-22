package mx.controla.convau

import android.content.Context
import java.util.TimeZone

/**
 * ContactoLector — los intentos de contacto de cada cliente, de todas sus
 * fuentes (v455). Lo usan Hoy (por contacto) y la ficha (contacto e historial).
 *
 *  · Lo guardado desde la v455 (GalaEstado.intentos: escrito, WhatsApp,
 *    vista, recado), 30 días.
 *  · Los mensajes que ya guardaba la memoria de mensajes (MemoriaIA,
 *    `iaHistorial`): así se saben los escritos de antes de la v455.
 *  · Los días en que el Centro de envío le mandó mensaje (sin hora).
 *  · v465 · Los de los otros teléfonos del gestor, que llegan de Firebase
 *    (IntentosCompartidos, Gala.INTENTOS_COMPARTIDOS).
 *
 * Se lee todo una vez al crear la instantánea; cada cliente se resuelve
 * después (Contacto, nucleo, JUnit, decide). Nunca lanza: si algo falla,
 * el cliente sale sin intentos y queda en la traza.
 */
class ContactoLector(ctx: Context) {

    private val zona: TimeZone = TimeZone.getDefault()
    private var guardados: Map<String, List<Contacto.Intento>> = emptyMap()
    private var remotos: Map<String, List<Contacto.Intento>> = emptyMap()
    private var memoria: Map<String, String> = emptyMap()
    /** clienteId → inicios de los días con envío del Centro (de hace 6 días a hoy). */
    private var centro: Map<String, List<Long>> = emptyMap()
    private val porCliente = HashMap<String, List<Contacto.Intento>>()

    init {
        try {
            val datos = PrefsNativas.contexto() ?: ctx.applicationContext
            guardados = GalaEstado.intentos(ctx)
            remotos = IntentosCompartidos.remotos()
            memoria = MemoriaIA.todo(datos)
            val ahora = System.currentTimeMillis()
            val semana = ClientesGala.semanaDeCentro(ClientesGala.clavesCentro(ahora, zona).map { PrefsNativas.leer(datos, it) })
            val hoy0 = Contacto.inicioDelDia(ahora, zona)
            val c = HashMap<String, List<Long>>()
            for ((id, dias) in semana) {
                val l = ArrayList<Long>()
                for (i in 0 until minOf(7, dias.size)) {
                    if (dias[i]) l.add(Contacto.inicioDelDia(hoy0 - (6 - i) * 24L * 60 * 60 * 1000 + 12L * 60 * 60 * 1000, zona))
                }
                if (l.isNotEmpty()) c[id] = l
            }
            centro = c
        } catch (err: Throwable) {
            Traza.anota("ContactoLector", err)
        }
    }

    /** Los intentos de un cliente, del más viejo al más nuevo. */
    fun de(clienteId: String, telefono: Any?): List<Contacto.Intento> {
        if (clienteId.isEmpty()) return emptyList()
        return porCliente.getOrPut(clienteId) {
            try {
                val clave = MensajeCrudo.claveHistorial(mapOf("telefono" to telefono), clienteId)
                val mem = Contacto.escritosDeMemoria(memoria[AjustesContrato.PREFIJO_HISTORIAL + clave])
                val propios = ContactoCompartido.unir(guardados[clienteId] ?: emptyList(), remotos[clienteId] ?: emptyList())
                val unidos = Contacto.unir(propios, mem)
                Contacto.unirCentro(unidos, centro[clienteId] ?: emptyList(), zona)
            } catch (err: Throwable) {
                Traza.anota("ContactoLector.de", err)
                emptyList()
            }
        }
    }
}
