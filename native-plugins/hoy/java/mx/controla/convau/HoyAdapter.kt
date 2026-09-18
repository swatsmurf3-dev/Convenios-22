package mx.controla.convau

import android.content.res.ColorStateList
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.button.MaterialButton
import org.json.JSONArray
import org.json.JSONObject

/**
 * Adaptador único de la lista de Hoy, con 5 tipos de fila.
 *
 * POR QUÉ UN SOLO ADAPTADOR Y NO ConcatAdapter CON RecyclerViews
 * ANIDADOS (que era lo bosquejado en el plan): un RecyclerView dentro
 * de otro RecyclerView pierde el reciclado real de las filas internas
 * y complica el scroll — justo el problema que la migración a nativo
 * viene a resolver. Aquí el acordeón de zona se resuelve aplanando el
 * modelo: si una zona está cerrada, sus boletos sencillamente no se
 * emiten en la lista plana. Mismo comportamiento visual, un solo
 * RecyclerView, reciclado intacto.
 *
 * REGLA DEL PROYECTO — Kotlin es SOLO capa de presentación. Este
 * adaptador no calcula montos, no decide estados, no lee Firebase: JS
 * ya mandó todo resuelto (ver HoySheetPlugin.kt para el contrato) y
 * aquí solo se pinta y se avisa qué se tocó.
 *
 * El color NUNCA va solo: cada estado lleva su chip con texto además
 * del color del talón. Esto se lee bajo el sol, con guantes, a medio
 * día — la regla vale para toda la app.
 */
class HoyAdapter(
    private val onCobrar: (String) -> Unit,
    private val onFicha: (String) -> Unit,
    private val onLlamar: (String) -> Unit,
    private val onWhatsapp: (String) -> Unit,
    private val onVerMas: () -> Unit
) : RecyclerView.Adapter<RecyclerView.ViewHolder>() {

    companion object {
        private const val TIPO_SECCION = 0
        private const val TIPO_ZONA = 1
        private const val TIPO_BOLETO = 2
        private const val TIPO_VACIO = 3
        private const val TIPO_MAS = 4
        private const val TIPO_TILE = 5
        private const val TIPO_BARRA = 6
        private const val TIPO_CLIENTE = 7
        private const val TIPO_PANAL = 8
        private const val TIPO_PANAL_ZONAS = 9

        /** Columnas del tablero de zonas. Ver spanDe() y HoySheet.kt. */
        const val COLUMNAS = 3

        /**
         * Caracteres que caben en el nombre de una celda del panal.
         * Salen de medir: 62dp de ancho útil a 11sp. Ver nombreCortoDe().
         */
        private const val LARGO_CELDA = 11

        /**
         * Cómo se ve el segundo nivel: en panal de hexágonos, o en
         * renglones densos.
         *
         * El panal enseña el triple de clientes de un vistazo, a cambio
         * de identificarlos por apellido y monto. Los renglones enseñan
         * nombre completo, domicilio y número, pero caben la tercera
         * parte.
         *
         * Los dos caminos están COMPLETOS y vivos: cambiar esta línea y
         * recompilar devuelve el otro. No hay que revertir nada.
         */
        private const val MODO_PANAL = true

        /**
         * PRIMER NIVEL: panal de zonas, o mosaicos a 3 columnas.
         *
         * Mismo criterio que MODO_PANAL, un nivel arriba. Con 21 zonas
         * la rejilla de mosaicos son siete renglones de tarjeta —tres
         * pantallas de desplazamiento para ver el día completo—, y el
         * gestor necesita el día completo de un vistazo para decidir por
         * dónde empieza. La teselación mete las 21 en seis renglones de
         * 442dp y cabe entera.
         *
         * Lo que se pierde al cambiar: los puntos de estado por cliente
         * y el resumen en dinero de cada zona. Lo que se gana: verlas
         * todas sin desplazar, y el tamaño de cada hexágono diciendo
         * cuántos clientes tiene antes de leer una cifra.
         *
         * Los dos caminos siguen COMPLETOS: poner esto en false devuelve
         * los mosaicos con su huella de puntos, sin revertir nada.
         */
        private const val MODO_PANAL_ZONAS = true

        /**
         * INTERRUPTOR DE EMERGENCIA. En true, Hoy abre con el tablero
         * de zonas y renglones densos. En false vuelve exactamente al
         * acordeón con tarjetas boleto de la v176, porque ese camino
         * NO se borró: sigue completo más abajo.
         *
         * Existe porque Kotlin es el único archivo del proyecto que no
         * se puede verificar antes de entregarlo. Si el tablero sale
         * mal en la calle, esto es una línea y una compilación, no un
         * revert de cinco archivos.
         */
        private const val MODO_TABLERO = true

        /**
         * INTERRUPTOR DE EMERGENCIA — lista de ruta del banco (MIC vía
         * AdnPock7, ver 9-la-lista-de-ruta.md). En true, si hay clientes
         * con `ordenRuta` puesto aparece un hexágono más — "Ruta de
         * hoy" — en el mismo panal de zonas, que al tocarlo entra a esos
         * clientes en el orden exacto del banco, renglón denso, sin
         * agrupar por zona.
         *
         * En false: cero cambio de conducta. El hexágono no se agrega y
         * construirZona(CLAVE_RUTA_MIC) nunca se alcanza — una línea y
         * una compilación, no un revert.
         */
        private const val MODO_LISTA_RUTA_MIC = true

        /** Clave sintética de la zona-fantasma de la ruta del banco. No
         *  puede chocar con una zonaKey real: esas las escribe el gestor
         *  a mano en Ajustes y nunca llevan guiones bajos dobles. */
        private const val CLAVE_RUTA_MIC = "__ruta__"
    }

    // ── Modelo aplanado ───────────────────────────────────────────
    private sealed class Fila {
        data class Seccion(val titulo: String, val conteo: String, val tipo: String) : Fila()
        data class Zona(val clave: String, val nombre: String, val conteo: Int, val abierta: Boolean) : Fila()
        data class Boleto(val datos: JSONObject) : Fila()
        data class Vacio(val icono: String, val titulo: String, val detalle: String) : Fila()
        data class Mas(val texto: String) : Fila()

        /**
         * Racimo de zona — primer nivel del tablero.
         *
         * `estados` lleva el estado de CADA cliente en orden, que es lo
         * que dibuja la huella de puntos. Con eso el mosaico deja de ser
         * un número y pasa a tener forma.
         */
        data class Tile(
            val clave: String,
            val nombre: String,
            val pendientes: Int,
            val total: Int,
            val montoTxt: String,
            val resumenTxt: String,
            val estados: List<String>
        ) : Fila()

        /** Barra de regreso — encabezado del segundo nivel. */
        data class Barra(val zona: String, val resumen: String) : Fila()

        /**
         * Renglón denso de cliente — segundo nivel.
         *
         * `whatsapp` distingue el renglón de "Ruta de hoy" (ver
         * construirZona, clave == CLAVE_RUTA_MIC) del renglón de zona
         * normal: mismo layout, mismo ViewHolder, pero el botón de
         * llamar de Ruta abre WhatsApp en vez del marcador. Default
         * false para no tocar el sitio donde ya se crea sin esto.
         */
        data class Cliente(val datos: JSONObject, val whatsapp: Boolean = false) : Fila()

        /** Panal completo de una zona — todas sus celdas en una fila. */
        data class Panal(val clientes: List<JSONObject>) : Fila()

        /**
         * Panal completo de ZONAS — primer nivel, todas en una fila.
         *
         * Viaja como una sola fila igual que el de clientes: con 21
         * celdas el reciclado celda por celda no compra nada, y en
         * cambio permite que PanalLayout tesele el conjunto entero.
         */
        data class PanalZonas(val zonas: List<ZonaPanalBinder.Zona>) : Fila()
    }

    private var secciones: JSONArray = JSONArray()
    private var vacio: JSONObject? = null
    private var textoMas: String = ""
    /** La ruta del banco, ya ordenada por JS. Ver MODO_LISTA_RUTA_MIC. */
    private var rutaLista: JSONArray = JSONArray()
    private val filas = mutableListOf<Fila>()

    /**
     * Zonas cerradas por el gestor. Se guarda lo CERRADO y no lo
     * abierto a propósito: así una zona nueva que aparezca tras un
     * cambio de Firebase nace abierta, en vez de quedarse escondida
     * sin que nadie sepa que existe.
     */
    private val zonasCerradas = mutableSetOf<String>()

    /**
     * Zona abierta en el tablero, o null si se está viendo el tablero.
     *
     * Vive AQUÍ y no en JS a propósito. Es estado de presentación —en
     * qué nivel está parado el gestor—, igual que zonasCerradas, que ya
     * vivía aquí desde siempre. Meterlo en JS obligaría a un viaje de
     * ida y vuelta por el puente cada vez que se toca un mosaico, y el
     * puente es justo lo que la migración viene a quitar.
     *
     * Se guarda la CLAVE de zona, no su posición: si Firebase reordena
     * las zonas mientras el gestor está dentro de una, sigue dentro de
     * la misma y no aparece de golpe en otra.
     */
    private var zonaAbierta: String? = null

    /**
     * Se acaba de tocar una zona en el panal.
     *
     * Dura un solo enlace: la fila del panal de clientes la lee, hace
     * crecer el panal desde dentro —el acercamiento de Material por el
     * eje Z— y la apaga. Sin esto, el segundo nivel aparecería de golpe
     * y se leería como otra pantalla cualquiera en vez de como el
     * interior de la celda que se tocó.
     *
     * No se anima al volver ni en los repintados de Firebase: solo
     * cuando el gestor entró él mismo.
     */
    private var acabaDeEntrar = false

    fun aplicar(seccionesJson: JSONArray, vacioJson: JSONObject?, mas: String, rutaJson: JSONArray) {
        secciones = seccionesJson
        vacio = vacioJson
        textoMas = mas
        rutaLista = rutaJson
        reconstruir()
    }

    /** ¿Está el gestor dentro de una zona? Lo usa HoySheet para el botón atrás. */
    fun hayZonaAbierta(): Boolean = zonaAbierta != null

    /** Volver al tablero. Devuelve false si ya se estaba en el tablero. */
    fun cerrarZona(): Boolean {
        if (zonaAbierta == null) return false
        zonaAbierta = null
        reconstruir()
        return true
    }

    /**
     * Cuántas columnas ocupa la fila de esta posición. El tablero va en
     * rejilla de 3; todo lo demás ocupa el ancho completo. Lo consulta
     * el SpanSizeLookup de HoySheet.
     */
    fun spanDe(position: Int): Int {
        if (position < 0 || position >= filas.size) return COLUMNAS
        return if (filas[position] is Fila.Tile) 1 else COLUMNAS
    }

    private fun reconstruir() {
        filas.clear()

        val v = vacio
        if (v != null) {
            filas.add(
                Fila.Vacio(
                    v.optString("icono", "·"),
                    v.optString("titulo", ""),
                    v.optString("detalle", "")
                )
            )
            notifyDataSetChanged()
            return
        }

        if (MODO_TABLERO) {
            val abierta = zonaAbierta
            if (abierta == null) construirTablero() else construirZona(abierta)
            if (textoMas.isNotBlank()) filas.add(Fila.Mas(textoMas))
            notifyDataSetChanged()
            return
        }

        construirAcordeon()
        if (textoMas.isNotBlank()) filas.add(Fila.Mas(textoMas))
        notifyDataSetChanged()
    }

    /**
     * NIVEL 1 — un mosaico por zona.
     *
     * Las zonas se recorren en el orden en que las mandó JS y se
     * FUSIONAN entre secciones: una misma zona con pendientes y con
     * vencidos es un solo mosaico, no dos. En el tablero la pregunta es
     * "¿a dónde voy?", y a una colonia se va una vez.
     */
    private fun construirTablero() {
        val vistas = LinkedHashMap<String, Fila.Tile>()

        for (i in 0 until secciones.length()) {
            val sec = secciones.optJSONObject(i) ?: continue
            val zonas = sec.optJSONArray("zonas") ?: JSONArray()
            for (z in 0 until zonas.length()) {
                val zona = zonas.optJSONObject(z) ?: continue
                val clave = zona.optString("zonaKey", "")
                val nombre = zona.optString("zona", "Sin zona")
                val pend = zona.optInt("pendientes", 0)
                val tot = zona.optInt(
                    "totalClientes",
                    (zona.optJSONArray("clientes") ?: JSONArray()).length()
                )
                val monto = zona.optString("montoPendienteTxt", "")
                val resumen = zona.optString("resumenTxt", "")

                val arr = zona.optJSONArray("clientes") ?: JSONArray()
                val estados = ArrayList<String>(arr.length())
                for (c in 0 until arr.length()) {
                    estados.add(arr.optJSONObject(c)?.optString("estado", "pendiente") ?: "pendiente")
                }

                val previo = vistas[clave]
                vistas[clave] = if (previo == null) {
                    Fila.Tile(clave, nombre, pend, tot, monto, resumen, estados)
                } else {
                    // Misma zona en otra sección: se suman los conteos.
                    // El monto NO se suma aquí —sería aritmética sobre
                    // texto ya formateado— así que se conserva el
                    // primero que traiga algo.
                    Fila.Tile(
                        clave,
                        previo.nombre,
                        previo.pendientes + pend,
                        previo.total + tot,
                        if (previo.montoTxt.isNotBlank()) previo.montoTxt else monto,
                        if (previo.resumenTxt.isNotBlank()) previo.resumenTxt else resumen,
                        previo.estados + estados
                    )
                }
            }
        }

        // LA RUTA DEL BANCO, PRIMERO. Es un hexágono más, no un mosaico
        // de zona: no sale de `secciones` (esa es la única fuente de
        // `vistas`) sino de `rutaLista`, que JS llena aparte leyendo
        // `ordenRuta`. Por eso se prepende aquí y no se mete en el mapa
        // de arriba — mezclarlo ahí lo dejaría fusionable con una zona
        // real del mismo nombre, y "Ruta de hoy" no es una zona.
        val zonasFinal: Collection<Fila.Tile> =
            if (MODO_LISTA_RUTA_MIC && rutaLista.length() > 0) {
                val n = rutaLista.length()
                val tileRuta = Fila.Tile(
                    CLAVE_RUTA_MIC, "Ruta de hoy", n, n, "",
                    "$n parada${if (n == 1) "" else "s"}",
                    List(n) { "ruta" }
                )
                listOf(tileRuta) + vistas.values
            } else {
                vistas.values
            }

        if (MODO_PANAL_ZONAS && zonasFinal.isNotEmpty()) {
            // La FUSIÓN de zonas entre secciones ya está hecha arriba:
            // el panal se arma sobre el mismo mapa que alimentaba los
            // mosaicos, así que una zona con pendientes y con vencidos
            // sigue siendo UNA celda y no dos.
            filas.add(Fila.PanalZonas(zonasFinal.map { aZonaDePanal(it) }))
        } else {
            filas.addAll(zonasFinal)
        }
    }

    /**
     * Del mosaico al hexágono. Traduce lo que ya venía resuelto de JS a
     * lo que el panal necesita — no calcula nada nuevo, solo elige qué
     * cabe en 84dp.
     */
    private fun aZonaDePanal(t: Fila.Tile): ZonaPanalBinder.Zona =
        ZonaPanalBinder.Zona(
            id = t.clave,
            nombre = t.nombre,
            nombreCorto = nombreCortoDe(t.nombre),
            clientes = if (t.total > 0) t.total else t.estados.size,
            estado = estadoDeZona(t)
        )

    /**
     * EL ESTADO DOMINANTE DE UNA ZONA, en este orden:
     *
     *   1. Nada pendiente        → al día (verde, atenuada)
     *   2. Queda algún vencido   → vencido (rojo)
     *   3. Ya se cobró algo      → pendiente (ámbar: empezada)
     *   4. Nada tocada todavía   → sin visitar (gris)
     *
     * El orden importa y no es arbitrario: una zona donde ya se cobró
     * TODO —vencidos incluidos— es una zona terminada, no una zona
     * roja. Y una zona sin tocar se distingue de una a medias porque a
     * media mañana esa es justo la pregunta: ¿por dónde no he pasado?
     *
     * Kotlin no decide aquí quién está vencido: eso ya viene en el
     * `estado` de cada boleto, calculado en JS. Esto solo resume.
     */
    private fun estadoDeZona(t: Fila.Tile): ZonaPanalBinder.Estado {
        if (t.pendientes <= 0) return ZonaPanalBinder.Estado.AL_DIA

        var vencidos = 0
        var cobrados = 0
        for (e in t.estados) {
            if (e == "vencido") vencidos++
            if (e == "cobrado") cobrados++
        }

        return when {
            vencidos > 0 -> ZonaPanalBinder.Estado.VENCIDO
            cobrados > 0 -> ZonaPanalBinder.Estado.PENDIENTE
            else -> ZonaPanalBinder.Estado.SIN_VER
        }
    }

    /**
     * EL NOMBRE CORTO DE LA ZONA — el pendiente que dejó la entrega.
     *
     * El ancho útil del hexágono son 62dp: a 11sp caben unos diez
     * caracteres, y dejar que el recorte decida convierte "Tierra
     * Blanca" en "Tierra B…", que no identifica nada.
     *
     * Se resuelve aquí y no en los datos a propósito: las zonas las
     * escribe el gestor a mano en Ajustes, y pedirle que además teclee
     * una versión corta de cada una es trabajo que la app puede hacer
     * sola. Si algún día conviene elegirlo a mano, este método es el
     * único sitio que hay que cambiar.
     *
     * Tres pasos, en orden:
     *   1. Fuera el tipo de asentamiento —Col., Fracc., U.H.— que se
     *      repite en media cartera y no distingue una zona de otra.
     *   2. Fuera los enlaces —de, del, la, los— que gastan letras.
     *   3. Si sigue sin caber, las palabras de en medio se quedan en su
     *      inicial: "Tierra Blanca" → "T. Blanca". Se conserva la
     *      ÚLTIMA palabra entera, que es la que nombra el lugar.
     *
     * El nombre completo no se pierde: va en la barra al entrar.
     */
    private fun nombreCortoDe(nombre: String): String {
        val limpio = nombre.trim()
        if (limpio.isEmpty()) return "Sin zona"
        if (limpio.length <= LARGO_CELDA) return limpio

        val tipos = setOf(
            "col", "col.", "colonia", "fracc", "fracc.", "fraccionamiento",
            "u.h.", "uh", "unidad", "habitacional", "res.", "residencial",
            "barrio", "ampl.", "ampliacion", "ampliación", "priv.", "privada"
        )
        val enlaces = setOf("de", "del", "la", "las", "el", "los", "y")

        var palabras = limpio.split(Regex("\\s+"))
            .filter { it.lowercase() !in tipos }
        if (palabras.isEmpty()) palabras = limpio.split(Regex("\\s+"))

        val sinEnlaces = palabras.filter { it.lowercase() !in enlaces }
        if (sinEnlaces.isNotEmpty()) palabras = sinEnlaces

        val unidas = palabras.joinToString(" ")
        if (unidas.length <= LARGO_CELDA) return unidas
        if (palabras.size == 1) return unidas.take(LARGO_CELDA)

        // Iniciales para todas menos la última.
        val abreviado = palabras.dropLast(1)
            .joinToString(" ") { it.take(1).uppercase() + "." } +
            " " + palabras.last()
        return if (abreviado.length <= LARGO_CELDA) abreviado
        else abreviado.take(LARGO_CELDA)
    }

    /** NIVEL 2 — barra de regreso y los clientes de una sola zona. */
    private fun construirZona(clave: String) {
        // LA RUTA DEL BANCO ES UNA ZONA-FANTASMA: no vive en `secciones`
        // (ver construirTablero), así que se resuelve aparte y se sale
        // antes de tocar la búsqueda normal de abajo. SIEMPRE renglón
        // denso, nunca Panal — MODO_PANAL no aplica aquí: en el panal se
        // pierde el número de orden y el orden es justo el dato que esta
        // lista existe para enseñar.
        if (MODO_LISTA_RUTA_MIC && clave == CLAVE_RUTA_MIC) {
            if (rutaLista.length() == 0) {
                // Se vació mientras se estaba dentro. Mismo criterio que
                // una zona real: se sale al tablero, no una lista vacía.
                zonaAbierta = null
                construirTablero()
                return
            }
            val n = rutaLista.length()
            filas.add(Fila.Barra("Ruta de hoy", "$n parada${if (n == 1) "" else "s"}"))
            for (i in 0 until n) {
                rutaLista.optJSONObject(i)?.let { filas.add(Fila.Cliente(it, whatsapp = true)) }
            }
            return
        }

        var nombre = ""
        var pend = 0
        var tot = 0
        var monto = ""
        val clientes = mutableListOf<JSONObject>()

        for (i in 0 until secciones.length()) {
            val sec = secciones.optJSONObject(i) ?: continue
            val zonas = sec.optJSONArray("zonas") ?: JSONArray()
            for (z in 0 until zonas.length()) {
                val zona = zonas.optJSONObject(z) ?: continue
                if (zona.optString("zonaKey", "") != clave) continue
                if (nombre.isEmpty()) nombre = zona.optString("zona", "Sin zona")
                pend += zona.optInt("pendientes", 0)
                val arr = zona.optJSONArray("clientes") ?: JSONArray()
                tot += zona.optInt("totalClientes", arr.length())
                if (monto.isBlank()) monto = zona.optString("montoPendienteTxt", "")
                for (c in 0 until arr.length()) {
                    arr.optJSONObject(c)?.let { clientes.add(it) }
                }
            }
        }

        // La zona se vació mientras se estaba dentro (por ejemplo, se
        // cobró el último). Se sale al tablero en vez de dejar una
        // pantalla en blanco sin salida.
        if (clientes.isEmpty()) {
            zonaAbierta = null
            construirTablero()
            return
        }

        val resumen = if (monto.isBlank()) "$pend de $tot" else "$pend de $tot · $monto"
        filas.add(Fila.Barra(nombre, resumen))
        if (MODO_PANAL) {
            filas.add(Fila.Panal(clientes))
        } else {
            clientes.forEach { filas.add(Fila.Cliente(it)) }
        }
    }

    /** Camino anterior, intacto. Solo corre con MODO_TABLERO en false. */
    private fun construirAcordeon() {
        for (i in 0 until secciones.length()) {
            val sec = secciones.optJSONObject(i) ?: continue
            val zonas = sec.optJSONArray("zonas") ?: JSONArray()
            if (zonas.length() == 0) continue

            filas.add(
                Fila.Seccion(
                    sec.optString("titulo", ""),
                    sec.optString("conteo", ""),
                    sec.optString("tipo", "pendiente")
                )
            )

            for (z in 0 until zonas.length()) {
                val zona = zonas.optJSONObject(z) ?: continue
                val clientes = zona.optJSONArray("clientes") ?: JSONArray()
                val clave = sec.optString("tipo", "") + ":" + zona.optString("zonaKey", "")
                val abierta = !zonasCerradas.contains(clave)

                filas.add(Fila.Zona(clave, zona.optString("zona", "Sin zona"), clientes.length(), abierta))

                if (abierta) {
                    for (c in 0 until clientes.length()) {
                        val cli = clientes.optJSONObject(c) ?: continue
                        filas.add(Fila.Boleto(cli))
                    }
                }
            }
        }
    }

    override fun getItemCount(): Int = filas.size

    override fun getItemViewType(position: Int): Int = when (filas[position]) {
        is Fila.Seccion -> TIPO_SECCION
        is Fila.Zona -> TIPO_ZONA
        is Fila.Boleto -> TIPO_BOLETO
        is Fila.Vacio -> TIPO_VACIO
        is Fila.Mas -> TIPO_MAS
        is Fila.Tile -> TIPO_TILE
        is Fila.Barra -> TIPO_BARRA
        is Fila.Cliente -> TIPO_CLIENTE
        is Fila.Panal -> TIPO_PANAL
        is Fila.PanalZonas -> TIPO_PANAL_ZONAS
    }

    // ── ViewHolders ───────────────────────────────────────────────
    class VhSeccion(v: View) : RecyclerView.ViewHolder(v) {
        val titulo: TextView = v.findViewById(R.id.hySeccionTitulo)
        val conteo: TextView = v.findViewById(R.id.hySeccionConteo)
    }

    class VhZona(v: View) : RecyclerView.ViewHolder(v) {
        val raiz: LinearLayout = v as LinearLayout
        val nombre: TextView = v.findViewById(R.id.hyZonaNombre)
        val conteo: TextView = v.findViewById(R.id.hyZonaConteo)
        val chevron: ImageView = v.findViewById(R.id.hyZonaChevron)
    }

    class VhBoleto(v: View) : RecyclerView.ViewHolder(v) {
        val raiz: LinearLayout = v as LinearLayout
        val talon: LinearLayout = v.findViewById(R.id.hyTalon)
        val talonNumero: TextView = v.findViewById(R.id.hyTalonNumero)
        val talonIniciales: TextView = v.findViewById(R.id.hyTalonIniciales)
        val nombre: TextView = v.findViewById(R.id.hyNombre)
        val estado: TextView = v.findViewById(R.id.hyEstado)
        val monto: TextView = v.findViewById(R.id.hyMonto)
        val domicilio: TextView = v.findViewById(R.id.hyDomicilio)
        val meta: TextView = v.findViewById(R.id.hyMeta)
        val btnLlamar: MaterialButton = v.findViewById(R.id.hyBtnLlamar)
        val btnAccion: MaterialButton = v.findViewById(R.id.hyBtnAccion)
    }

    class VhVacio(v: View) : RecyclerView.ViewHolder(v) {
        val icono: TextView = v.findViewById(R.id.hyVacioIcono)
        val titulo: TextView = v.findViewById(R.id.hyVacioTitulo)
        val detalle: TextView = v.findViewById(R.id.hyVacioDetalle)
    }

    class VhMas(v: View) : RecyclerView.ViewHolder(v) {
        val boton: MaterialButton = v as MaterialButton
    }

    class VhTile(v: View) : RecyclerView.ViewHolder(v) {
        val raiz: LinearLayout = v as LinearLayout
        val nombre: TextView = v.findViewById(R.id.hyTileNombre)
        val pendientes: TextView = v.findViewById(R.id.hyTilePendientes)
        val monto: TextView = v.findViewById(R.id.hyTileMonto)
        val puntos: PuntosZonaView = v.findViewById(R.id.hyTilePuntos)
    }

    class VhBarra(v: View) : RecyclerView.ViewHolder(v) {
        val raiz: LinearLayout = v as LinearLayout
        val zona: TextView = v.findViewById(R.id.hyBarraZona)
        val resumen: TextView = v.findViewById(R.id.hyBarraResumen)
    }

    class VhCliente(v: View) : RecyclerView.ViewHolder(v) {
        val raiz: LinearLayout = v as LinearLayout
        val borde: View = v.findViewById(R.id.hyCliBorde)
        val nombre: TextView = v.findViewById(R.id.hyCliNombre)
        val chip: TextView = v.findViewById(R.id.hyCliChip)
        val chip2: TextView = v.findViewById(R.id.hyCliChip2)
        val monto: TextView = v.findViewById(R.id.hyCliMonto)
        val detalle: LinearLayout = v.findViewById(R.id.hyCliDetalle)
        val numero: TextView = v.findViewById(R.id.hyCliNumero)
        val domicilio: TextView = v.findViewById(R.id.hyCliDomicilio)
        val llamar: MaterialButton = v.findViewById(R.id.hyCliLlamar)
        val cobrar: MaterialButton = v.findViewById(R.id.hyCliCobrar)
    }

    class VhPanal(v: View) : RecyclerView.ViewHolder(v) {
        val panal: PanalLayout = v as PanalLayout
    }

    /** El panal del primer nivel. Mismo PanalLayout, otra celda. */
    class VhPanalZonas(v: View) : RecyclerView.ViewHolder(v) {
        val panal: PanalLayout = v as PanalLayout
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
        val inf = LayoutInflater.from(parent.context)
        return when (viewType) {
            TIPO_SECCION -> VhSeccion(inf.inflate(R.layout.hy_fila_seccion, parent, false))
            TIPO_ZONA -> VhZona(inf.inflate(R.layout.hy_fila_zona, parent, false))
            TIPO_VACIO -> VhVacio(inf.inflate(R.layout.hy_fila_vacio, parent, false))
            TIPO_MAS -> VhMas(inf.inflate(R.layout.hy_fila_mas, parent, false))
            TIPO_TILE -> VhTile(inf.inflate(R.layout.hy_fila_zona_tile, parent, false))
            TIPO_BARRA -> VhBarra(inf.inflate(R.layout.hy_barra_zona, parent, false))
            TIPO_CLIENTE -> VhCliente(inf.inflate(R.layout.hy_fila_cliente, parent, false))
            TIPO_PANAL -> VhPanal(inf.inflate(R.layout.hy_fila_panal, parent, false))
            TIPO_PANAL_ZONAS -> VhPanalZonas(
                inf.inflate(R.layout.hy_fila_panal_zonas, parent, false)
            )
            else -> VhBoleto(inf.inflate(R.layout.hy_fila_boleto, parent, false))
        }
    }

    /** Color de cada estado. Acompañado SIEMPRE del chip con texto. */
    /** Las tres vistas de una celda del panal, guardadas en su tag para
     *  no volver a recorrer el árbol en cada enlace. */
    private class RefsCelda(
        val apellido: TextView,
        val monto: TextView,
        val pie: TextView
    )

    private fun colorDeTipo(tipo: String): Int = when (tipo) {
        "cobrado" -> R.color.cau_exito
        "ruta" -> R.color.cau_info
        "vencido" -> R.color.cau_peligro
        else -> R.color.cau_primary
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
        val ctx = holder.itemView.context
        when (val fila = filas[position]) {

            is Fila.Seccion -> {
                val h = holder as VhSeccion
                h.titulo.text = fila.titulo
                h.conteo.text = fila.conteo
                h.conteo.backgroundTintList =
                    ColorStateList.valueOf(ContextCompat.getColor(ctx, colorDeTipo(fila.tipo)))
            }

            is Fila.Zona -> {
                val h = holder as VhZona
                h.nombre.text = fila.nombre
                h.conteo.text = fila.conteo.toString()
                h.chevron.rotation = if (fila.abierta) 0f else -90f
                h.raiz.setOnClickListener {
                    if (zonasCerradas.contains(fila.clave)) zonasCerradas.remove(fila.clave)
                    else zonasCerradas.add(fila.clave)
                    reconstruir()
                }
            }

            is Fila.Boleto -> {
                val h = holder as VhBoleto
                val d = fila.datos
                val clienteId = d.optString("clienteId", "")
                val tipo = d.optString("estado", "pendiente")

                h.talonNumero.text = d.optString("numero", "·")
                h.talonIniciales.text = d.optString("iniciales", "")
                h.talon.backgroundTintList =
                    ColorStateList.valueOf(ContextCompat.getColor(ctx, colorDeTipo(tipo)))

                h.nombre.text = d.optString("nombre", "")

                val etiqueta = d.optString("estadoTexto", "")
                if (etiqueta.isBlank()) {
                    h.estado.visibility = View.GONE
                } else {
                    h.estado.visibility = View.VISIBLE
                    h.estado.text = etiqueta
                    h.estado.backgroundTintList =
                        ColorStateList.valueOf(ContextCompat.getColor(ctx, colorDeTipo(tipo)))
                }

                val montoTxt = d.optString("montoTxt", "")
                h.monto.visibility = if (montoTxt.isBlank()) View.GONE else View.VISIBLE
                h.monto.text = montoTxt

                val dom = d.optString("domicilio", "")
                h.domicilio.visibility = if (dom.isBlank()) View.GONE else View.VISIBLE
                h.domicilio.text = dom

                val meta = d.optString("meta", "")
                h.meta.visibility = if (meta.isBlank()) View.GONE else View.VISIBLE
                h.meta.text = meta

                val tel = d.optString("telefono", "")
                h.btnLlamar.visibility = if (tel.isBlank()) View.GONE else View.VISIBLE
                h.btnLlamar.setOnClickListener { onLlamar(tel) }

                // JS decide si este cliente se puede cobrar de un toque
                // o si solo se abre su ficha — Kotlin no vuelve a
                // evaluar estados ni tipos de cliente.
                if (d.optBoolean("puedeCobrar", false)) {
                    h.btnAccion.text = "Cobrar"
                    h.btnAccion.setIconResource(R.drawable.hy_ic_cobrar)
                    h.btnAccion.setOnClickListener { onCobrar(clienteId) }
                } else {
                    h.btnAccion.text = "Ver ficha"
                    h.btnAccion.icon = null
                    h.btnAccion.setOnClickListener { onFicha(clienteId) }
                }

                h.raiz.setOnClickListener { onFicha(clienteId) }
            }

            is Fila.Vacio -> {
                val h = holder as VhVacio
                h.icono.text = fila.icono
                h.titulo.text = fila.titulo
                h.detalle.text = fila.detalle
            }

            is Fila.Panal -> {
                val h = holder as VhPanal
                val p = h.panal
                val inf = LayoutInflater.from(ctx)

                // EL ACERCAMIENTO. Las celdas de zona y de cliente miden
                // lo mismo (84x94dp), así que el panal que entra nace un
                // poco chico y crece: se lee como el interior de la
                // celda tocada. Solo en la entrada — ver acabaDeEntrar.
                if (acabaDeEntrar) {
                    acabaDeEntrar = false
                    ZonaPanalBinder.crecerHacia(entra = p)
                }

                // Se reutilizan las celdas que ya estén puestas y solo
                // se crean o quitan las que falten o sobren. Sin esto,
                // cada cobro reconstruiría treinta vistas y la
                // animación de reacomodo se vería como un parpadeo.
                while (p.childCount > fila.clientes.size) {
                    val sobra = p.getChildAt(p.childCount - 1)
                    MovimientoCelda.olvidar(sobra)
                    p.removeViewAt(p.childCount - 1)
                }
                while (p.childCount < fila.clientes.size) {
                    val nueva = inf.inflate(R.layout.hy_celda_panal, p, false)
                    MovimientoCelda.prepararTacto(nueva)
                    p.addView(nueva)
                }

                // EL TAMAÑO DICE EL MONTO.
                //
                // Todas las celdas iguales eran treinta hexágonos
                // idénticos: una retícula perfecta donde un cliente de
                // $640 se ve igual que uno de $290. Escalando por monto,
                // la deuda grande la encuentra el ojo antes de leer una
                // cifra, y el panal deja de parecer papel cuadriculado.
                //
                // Se mide contra el MÁXIMO DE ESTA ZONA, no contra un
                // tope fijo: en una colonia de cuotas chicas el mayor
                // sigue viéndose grande, que es lo que importa cuando
                // estás parado en esa colonia.
                // Se normaliza entre el MENOR y el MAYOR de la zona,
                // no entre cero y el mayor. Midiendo contra cero, unas
                // cuotas de $290 a $640 dan escalas de 0.86 a 1.00: una
                // diferencia de doce píxeles que no ve nadie. Contra el
                // rango real dan de 0.72 a 1.00, y ahí sí se distingue
                // el cliente gordo desde el otro lado de la pantalla.
                var maxMonto = 0
                var minMonto = Int.MAX_VALUE
                for (c in fila.clientes) {
                    val m = c.optInt("montoNum", 0)
                    if (m > 0) {
                        maxMonto = maxOf(maxMonto, m)
                        minMonto = minOf(minMonto, m)
                    }
                }
                if (minMonto == Int.MAX_VALUE) minMonto = 0
                val rango = maxMonto - minMonto

                // ═══ LOS COLORES, UNA VEZ POR FILA ═══
                // Son cuatro estados en toda la app, pero se resolvían
                // POR CELDA: con treinta clientes por zona eran treinta
                // búsquedas de recurso donde bastan cuatro.
                val coloresDelEstado = HashMap<String, Int>(6)

                for (i in fila.clientes.indices) {
                    val d = fila.clientes[i]
                    val celda = p.getChildAt(i)
                    val estado = d.optString("estado", "pendiente")
                    val cobrado = estado == "cobrado"
                    val col = coloresDelEstado.getOrPut(estado) {   // CALIENTE-OK: cuatro estados, cuatro búsquedas por fila
                        ContextCompat.getColor(ctx, colorDeTipo(estado))
                    }

                    // Piso de 0.74: por debajo de eso el nombre deja de
                    // caber entre los cortes diagonales. Sin monto —los
                    // de ruta— se usa un tamaño medio, ni el más grande
                    // ni el más chico: no tienen deuda que comparar.
                    val monto0 = d.optInt("montoNum", 0)
                    val escala = when {
                        // Todos iguales, o zona sin montos: no hay nada
                        // que comparar, así que nada que escalar.
                        maxMonto <= 0 || rango <= 0 -> 1f
                        // Los de ruta no traen deuda que medir: tamaño
                        // intermedio, ni el mayor ni el menor.
                        monto0 <= 0 -> 0.84f
                        else -> 0.72f + 0.28f * ((monto0 - minMonto).toFloat() / rango)
                    }

                    // Fondo hexagonal con degradado y onda recortada a
                    // la silueta, más contorno para que la elevación
                    // proyecte una sombra hexagonal y no la de la caja.
                    celda.background = HexDrawable.fondoDeCelda(ctx, col, cobrado, escala)
                    HexDrawable.aplicarContorno(celda, if (cobrado) 0f else 1f + 2f * escala)

                    // ═══ LAS VISTAS DE LA CELDA, BUSCADAS UNA SOLA VEZ ═══
                    //
                    // findViewById recorre el árbol. Aquí se hacía TRES
                    // veces por celda, y esto corre por cada celda cada
                    // vez que la fila se enlaza — o sea en cada
                    // desplazamiento y en cada refresco de la lista. Con
                    // treinta clientes por zona son noventa recorridos
                    // por fila.
                    //
                    // Es exactamente lo que un ViewHolder viene a evitar,
                    // solo que aquí las celdas del panal se crean a mano
                    // dentro de la fila, así que el sitio para guardarlas
                    // es el tag de la propia celda. Comprobado que nadie
                    // más lo usa.
                    val refs = (celda.tag as? RefsCelda) ?: RefsCelda(   // CALIENTE-OK: esto ES la caché
                        celda.findViewById(R.id.hyHexApellido),         // CALIENTE-OK: una vez por celda, no por enlace
                        celda.findViewById(R.id.hyHexMonto),            // CALIENTE-OK
                        celda.findViewById(R.id.hyHexPie)               // CALIENTE-OK
                    ).also { celda.tag = it }
                    val apellido = refs.apellido
                    val monto = refs.monto
                    val pie = refs.pie

                    apellido.text = d.optString("apellido", d.optString("nombre", ""))

                    // Los clientes de ruta no traen monto. En el panal
                    // el centro de la celda es TODO lo que se lee, así
                    // que ahí va su etiqueta en vez de dejarlo hueco.
                    val montoTxt = d.optString("montoTxt", "")
                    // El tipo crece con la celda. Además de reforzar la
                    // jerarquía, resuelve el ajuste: en una celda al 74%
                    // el ancho útil baja a ~46dp y un $1,250 a 20sp no
                    // cabría entre los cortes diagonales.
                    if (montoTxt.isBlank()) {
                        monto.text = d.optString("estadoTexto", "—")
                        monto.textSize = 12f
                    } else {
                        monto.text = montoTxt
                        monto.textSize = 13f + 8f * escala
                    }
                    apellido.textSize = 9f + 2.5f * escala
                    monto.setTextColor(col)

                    // EL PIE. Antes traía `meta`, que empieza por el
                    // número de cliente: veinte dígitos en un hueco de
                    // ~46dp salían como "#010108624…" — un recorte que
                    // no identifica a nadie y encima ensucia la celda.
                    //
                    // Aquí solo cabe un dato y tiene que ser accionable.
                    // Se queda el atraso —"3 atrás"— que es lo único del
                    // pie que cambia la decisión de a quién ir primero.
                    // El número completo está en la ficha, a un toque.
                    val meta = d.optString("meta", "")
                    val pieTxt = Regex("(\\d+)\\s+cuotas?\\s+atrás").find(meta)
                        ?.let { "${it.groupValues[1]} atrás" } ?: ""
                    pie.text = pieTxt
                    pie.visibility = if (pieTxt.isBlank()) View.GONE else View.VISIBLE

                    val id = d.optString("clienteId", "")
                    celda.setOnClickListener { onFicha(id) }

                    // La opacidad la fija entrar(), no esta línea: la
                    // animación de entrada termina en alpha 1 y borraría
                    // cualquier atenuado puesto antes. Un cliente ya
                    // cobrado quedaría igual de encendido que los que
                    // faltan, que es justo lo contrario de lo que dice.
                    MovimientoCelda.entrar(celda, i, if (cobrado) 0.45f else 1f)
                }
            }

            is Fila.Mas -> {
                val h = holder as VhMas
                h.boton.text = fila.texto
                h.boton.setOnClickListener { onVerMas() }
            }

            is Fila.Tile -> {
                val h = holder as VhTile
                h.nombre.text = fila.nombre
                val listo = fila.pendientes == 0

                // Zona terminada: palomita y color de éxito. NO se
                // oculta — verla apagada confirma que se trabajó; que
                // desapareciera dejaría la duda de si la app la perdió.
                h.pendientes.text = if (listo) "✓" else fila.pendientes.toString()
                h.pendientes.setTextColor(
                    ContextCompat.getColor(ctx, if (listo) R.color.cau_exito else R.color.cau_primary)
                )
                // Nunca vacío: dinero si lo hay, y si no, de qué está
                // hecha la zona. Un mosaico con un hueco abajo parece
                // roto, no vacío.
                h.monto.text = if (listo) "listo" else fila.resumenTxt
                h.raiz.alpha = if (listo) 0.45f else 1f

                // LA HUELLA. Un punto por cliente, del color de su
                // estado, apagado si ya se cobró. Sustituye a la barra
                // de avance: la barra decía "8 de 30" con una línea, y
                // los puntos dicen lo mismo Y de qué está hecha la zona
                // —cuántos vencidos, cuántos de ruta— en el mismo sitio.
                val cols = IntArray(fila.estados.size)
                val ops = IntArray(fila.estados.size)
                // Cuatro estados en toda la app: se resuelven cuatro
                // colores, no uno por punto. Con treinta clientes por
                // zona eran treinta búsquedas de recurso por fila, en
                // cada desplazamiento.
                val colorPorEstado = HashMap<String, Int>(6)
                for (i in fila.estados.indices) {
                    val e = fila.estados[i]
                    cols[i] = colorPorEstado.getOrPut(e) {
                        ContextCompat.getColor(ctx, colorDeTipo(e))
                    }
                    ops[i] = if (e == "cobrado") 70 else 255
                }
                h.puntos.aplicar(cols, ops)

                h.raiz.setOnClickListener {
                    zonaAbierta = fila.clave
                    reconstruir()
                }
            }

            is Fila.PanalZonas -> {
                val h = holder as VhPanalZonas
                ZonaPanalBinder.llenar(h.panal, fila.zonas) { zona ->
                    // Entrar es cambiar de nivel: se guarda la CLAVE de
                    // la zona y se reconstruye la lista plana. La
                    // animación de acercamiento la dispara la fila del
                    // panal de clientes al enlazarse, con la marca de
                    // abajo — aquí no hay dos vistas vivas a la vez que
                    // animar, porque el nivel anterior deja de existir.
                    zonaAbierta = zona.id
                    acabaDeEntrar = true
                    reconstruir()
                }
            }

            is Fila.Barra -> {
                val h = holder as VhBarra
                h.zona.text = fila.zona
                h.resumen.text = fila.resumen
                h.raiz.setOnClickListener { cerrarZona() }
            }

            is Fila.Cliente -> {
                val d = fila.datos
                val h = holder as VhCliente
                val estado = d.optString("estado", "pendiente")
                val id = d.optString("clienteId", "")

                // BORDE DE ESTADO. Alto completo, se lee de reojo
                // bajando la vista por la columna.
                val col = ContextCompat.getColor(ctx, colorDeTipo(estado))
                h.borde.setBackgroundColor(col)

                h.nombre.text = d.optString("nombre", "")

                // EL ANCLA DEL RENGLÓN: monto o chip, nunca los dos ni
                // ninguno. Los clientes de ruta no traen monto, y sin
                // esto su renglón quedaba hueco justo donde la vista
                // busca primero — que era la mitad de por qué se veían
                // genéricos. Ahí va el chip con su estado.
                val montoTxt = d.optString("montoTxt", "")
                val hayMonto = montoTxt.isNotBlank()
                h.monto.text = montoTxt
                h.monto.visibility = if (hayMonto) View.VISIBLE else View.GONE

                // EL CHIP DE ESTADO SIEMPRE APARECE — arriba o abajo,
                // nunca en los dos ni en ninguno.
                //
                // Si no hay monto (ruta), va arriba y hace de ancla del
                // renglón, que si no queda hueco. Si SÍ hay monto
                // (vencido, cobrado), manda el monto arriba y el chip
                // baja al segundo renglón, donde sobra espacio y no le
                // quita ancho al nombre.
                //
                // Con un solo hueco el chip VENCIDO no se veía NUNCA,
                // porque un vencido siempre trae su cuota. Era el
                // estado que más urge ver y era el único invisible.
                val etiqueta = d.optString("estadoTexto", "")
                val hayChip = etiqueta.isNotBlank()
                val tinte = ColorStateList.valueOf(col)

                h.chip.text = etiqueta
                h.chip.visibility = if (hayChip && !hayMonto) View.VISIBLE else View.GONE
                h.chip.backgroundTintList = tinte

                h.chip2.text = etiqueta
                h.chip2.visibility = if (hayChip && hayMonto) View.VISIBLE else View.GONE
                h.chip2.backgroundTintList = tinte

                // Segundo renglón: número de cliente y domicilio. Si no
                // hay ninguno de los dos se oculta ENTERO y la fila baja
                // de ~46dp a ~29dp, sin dejar un hueco vacío.
                val meta = d.optString("meta", "")
                val dom = d.optString("domicilio", "")
                h.numero.text = meta
                h.numero.visibility = if (meta.isBlank()) View.GONE else View.VISIBLE
                h.domicilio.text = dom
                h.domicilio.visibility = if (dom.isBlank()) View.GONE else View.VISIBLE
                h.detalle.visibility =
                    if (meta.isBlank() && dom.isBlank()) View.GONE else View.VISIBLE

                val tel = d.optString("telefono", "")
                h.llamar.visibility = if (tel.isBlank()) View.GONE else View.VISIBLE
                // onLlamar/onWhatsapp esperan el TELÉFONO, no el id del
                // cliente: HoySheet arma con él el Intent directo. Solo
                // "Ruta de hoy" trae whatsapp=true (ver Fila.Cliente).
                h.llamar.setOnClickListener {
                    if (fila.whatsapp) onWhatsapp(tel) else onLlamar(tel)
                }

                h.cobrar.visibility =
                    if (d.optBoolean("puedeCobrar", false)) View.VISIBLE else View.GONE
                h.cobrar.setOnClickListener { onCobrar(id) }

                h.raiz.alpha = if (estado == "cobrado") 0.4f else 1f
                h.raiz.setOnClickListener { onFicha(id) }
            }
        }
    }
}
