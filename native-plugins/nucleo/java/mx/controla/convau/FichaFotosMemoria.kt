package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaFotosMemoria — las fotos de la ficha, en memoria (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Port de la memoria de `window._fotoFicha` (www/index.html, v414): las
 * últimas 40 fichas, media hora. La lee FichaCompleta antes de pedir
 * fotosClientes/{clave} a Firebase, igual que JS antes de su _fotoGet.
 *
 * LAS MISMAS REGLAS QUE EL Map DE JS:
 *  · un acierto fresco se mueve al final (delete + set);
 *  · uno vencido se borra y se vuelve a pedir;
 *  · se guarda lo que LLEGÓ, aunque sea null (el cliente no tiene nodo
 *    de fotos): la siguiente apertura no vuelve a esperar;
 *  · un reloj agotado o un error NO se guardan: la siguiente apertura
 *    vuelve a intentar;
 *  · guardar sobre una clave que ya está conserva su lugar (Map.set y
 *    LinkedHashMap.put hacen lo mismo); luego se tiran las más viejas
 *    mientras pasen de 40.
 *
 * Y se olvida una clave cuando JS guarda o borra sus fotos
 * (window._fotoFichaOlvidar → NativeSheetPlugin.olvidarFotoFicha) y al
 * eliminar el cliente desde Kotlin.
 *
 * Las demás reglas de la foto de openModal también viven aquí, puras:
 * cuándo se piden (las banderas del cliente), qué se saca del nodo
 * (`r.fotos.persona || ''`, y lo que no es texto se pierde en getString
 * del puente) y qué orígenes se pueden comparar.
 *
 * Kotlin puro: lo prueba FichaFotosMemoriaTest y
 * herramientas/espejo-ficha-acciones.mjs lo compara contra el
 * _fotoFicha real con un reloj simulado.
 */
class FichaFotosMemoria(private val max: Int = MAX, private val ttlMs: Long = TTL_MS) {

    /** Un acierto: lo que se guardó (puede ser null: el cliente no tiene fotos en el nodo). */
    class Acierto(val valor: Any?)

    private class Entrada(val valor: Any?, val t: Long)

    private val mapa = LinkedHashMap<String, Entrada>()

    /** El principio de _fotoFicha: acierto fresco (y pasa al final) o null (el vencido se borra). */
    @Synchronized
    fun buscar(cid: String, ahoraMs: Long): Acierto? {
        val e = mapa[cid]
        if (e != null && (ahoraMs - e.t) < ttlMs) {
            mapa.remove(cid)
            mapa[cid] = e
            return Acierto(e.valor)
        }
        if (e != null) mapa.remove(cid)
        return null
    }

    /** Lo que llegó de Firebase dentro del reloj. */
    @Synchronized
    fun guardar(cid: String, valor: Any?, ahoraMs: Long) {
        mapa[cid] = Entrada(valor, ahoraMs)
        // max(1, …) no hace falta: cada vuelta quita una y el tamaño baja.
        while (mapa.size > max) {
            val vieja = mapa.keys.firstOrNull() ?: break
            mapa.remove(vieja)
        }
    }

    @Synchronized
    fun olvidar(cid: String) {
        mapa.remove(cid)
    }

    /** Para las pruebas: las claves en su orden (la más vieja primero). */
    @Synchronized
    fun claves(): List<String> = ArrayList(mapa.keys)

    companion object {
        const val MAX = 40
        const val TTL_MS = 30L * 60L * 1000L

        /** El reloj de openModal: `window._fotoFicha(k, 2500)`. */
        const val ESPERA_MS = 2500L

        const val SIN_FOTOS = "sin fotos"
        const val MEMORIA = "memoria"
        const val RED = "red"
        const val AGOTADO = "se agotó"
        const val ERROR = "error"

        /** `(c.fotoPersona || c.fotoDomicilio)`: solo entonces se piden. */
        fun banderas(c: Map<String, Any?>): Boolean =
            FichaContrato.verdadero(c["fotoPersona"]) || FichaContrato.verdadero(c["fotoDomicilio"])

        /**
         * `r.fotos.persona || ''` → NS.mostrarCliente → getString: lo que
         * no es texto se queda en "". Igual para domicilio.
         */
        fun foto(valor: Any?, cual: String): String = ((valor as? Map<*, *>)?.get(cual) as? String) ?: ""

        /** Solo se comparan fotos que de verdad se leyeron (o que no había que leer). */
        fun comparable(origen: String): Boolean = origen == SIN_FOTOS || origen == MEMORIA || origen == RED

        /**
         * Una foto para el espejo: su largo y un FNV-1a. Así el espejo no
         * arrastra 90 KB de base64 a su hilo ni al diagnóstico, y una
         * diferencia se ve igual («persona: JS «41230:9a0c…» · nativo …»).
         */
        fun huella(s: String): String {
            if (s.isEmpty()) return ""
            var h = 0x811c9dc5.toInt()
            for (ch in s) {
                h = h xor ch.code
                h *= 16777619
            }
            return s.length.toString() + ":" + java.lang.Long.toHexString(h.toLong() and 0xFFFFFFFFL).padStart(8, '0')
        }

        /** Lo que compara el espejo de las fotos. */
        fun arbol(persona: String, domicilio: String): Map<String, Any?> =
            linkedMapOf("persona" to huella(persona), "domicilio" to huella(domicilio))
    }
}
