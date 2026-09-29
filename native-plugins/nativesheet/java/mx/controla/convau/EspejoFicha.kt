package mx.controla.convau

import org.json.JSONObject
import org.json.JSONTokener

/**
 * ═══════════════════════════════════════════════════════════════════
 * EspejoFicha — la ficha del cliente, comparada en el teléfono (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Cada vez que JS abre una ficha (NativeSheetPlugin.mostrarCliente con
 * `datosFicha`), el plugin le pasa a Espejos.comparar lo que llegó y una
 * función que arma lo mismo con FichaContrato desde la cartera que ve
 * FirebaseNativeBridge. El resultado sale en Ajustes → Permisos, en la
 * línea «Ficha del cliente».
 *
 * NO TOCA LA HOJA. La ficha se sigue pintando con lo de JS, sin un solo
 * cambio: aquí solo se LEE lo que llegó. Y no toca el hilo principal:
 * el plugin llama antes de pasarle la hoja al principal, desde el hilo
 * de Capacitor, y la comparación corre en el hilo de los espejos.
 *
 * SE COMPARA SOLO LO PORTADO (FichaContrato.CAMPOS). Las fotos y los
 * compromisos no salen del registro del cliente y se dejan fuera (ver
 * FichaContrato.EXCLUIDOS); tampoco se copian aquí, así que las fotos
 * en base64 no viajan al hilo del espejo.
 *
 * EL CLIENTE se busca por `clienteId`, que es la clave de Firebase
 * (`k` en openModal). Si la cartera nativa todavía no llegó, cuenta como
 * «sin datos». Si llegó y ese cliente no está —un cliente recién creado
 * que el SDK nativo aún no recibe—, cuenta como diferencia; la
 * confirmación a los 3 s la vuelve pasajera si solo era retraso.
 *
 * Interruptor: ACTIVO. En false no se compara nada y la hoja no se entera.
 */
object EspejoFicha {

    const val ACTIVO = true

    /**
     * Lo que llegó de JS, reducido a los campos portados. `historialJson`
     * viaja como TEXTO JSON y se compara leído: es lo que la hoja ve al
     * leerlo con JSONArray. Si no se deja leer, se queda como texto y el
     * espejo lo dirá.
     */
    fun arbolDeJs(datos: JSONObject): Map<String, Any?> {
        val m = LinkedHashMap<String, Any?>()
        for (k in FichaContrato.CAMPOS) {
            if (!datos.has(k)) continue
            val v = datos.opt(k)
            m[k] = if (k == "historialJson" && v is String) {
                try {
                    Espejos.aArbol(JSONTokener(v).nextValue())
                } catch (t: Throwable) {
                    Traza.anota("EspejoFicha.historialJson", t)
                    v
                }
            } else {
                Espejos.aArbol(v)
            }
        }
        return m
    }

    /**
     * La ficha de ese cliente armada del lado nativo, o null si la
     * cartera nativa aún no llegó. Corre en el hilo de los espejos, y en
     * la confirmación de los 3 s vuelve a buscar el cliente con los datos
     * de ESE momento.
     */
    fun armarNativo(clave: String, ahoraMs: Long): Any? {
        val cartera = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return null
        val crudo = cartera.firstOrNull { it.first == clave }
            ?: return linkedMapOf<String, Any?>("clienteId" to "(no está en la cartera nativa)")
        return FichaContrato.armar(crudo, ahoraMs)
    }
}
