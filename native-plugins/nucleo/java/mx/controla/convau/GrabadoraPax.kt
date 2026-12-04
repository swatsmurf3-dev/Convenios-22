package mx.controla.convau

import java.io.ByteArrayOutputStream
import java.util.zip.GZIPOutputStream

/**
 * ═══════════════════════════════════════════════════════════════════
 * GrabadoraPax — lo que el Bluebird graba de la app del banco (v538)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (4-dic): «que analice en qué ventana estoy, qué información hay…
 * todo lo que hago en la aplicación del banco», y también los datos de los
 * clientes: «es como los archivos que te mando… lo ideal es que analice a
 * detalle lo más posible para que sepas qué hay, cómo se usa y dónde está».
 * Es para entender la app del banco y proponer mejoras después. No cambia
 * nada de lo que hace el lector: solo lee, nunca toca.
 *
 * QUÉ SE GRABA, solo de la app del banco (la que el lector reconoció):
 *  · cada pantalla, cada vez que cambia: todos sus nodos con su clase, su id,
 *    su texto, su descripción, su pista, su caja en pantalla y cómo se
 *    comporta (se toca, se escribe, se desliza, está marcado…);
 *  · las ventanas que se abren, con el nombre que Android les da;
 *  · lo que hace el gestor, con la hora: toques, lo que escribe, lo que elige
 *    y cuándo desliza.
 * LO ÚNICO QUE NO: lo que se escribe en cajas de contraseña o NIP (ni el
 * texto ni qué se tocó mientras esa caja o un teclado de números está en
 * pantalla) y, de un número de tarjeta, todo menos los últimos 4.
 *
 * CÓMO SE GUARDA. Cada forma de pantalla (su ESQUELETO: los nodos sin sus
 * textos) va una vez al día; cada pantalla después lleva solo lo que cambia
 * (textos, estados y las cajas que se movieron). Los registros son renglones
 * JSON, juntos en PARTES comprimidas (gzip en Base64) en
 * `registroPax/partes/<día>/<clave>`, con la cuenta del día en
 * `registroPax/dias/<día>` y lo último en `registroPax/info`. Se queda
 * GUARDAR_DIAS días; lo más viejo lo borra el mismo Bluebird.
 *
 * EL ARCHIVO PARA COMPARTIR (la fila «Lo que grabó el Bluebird» de Ajustes en
 * el celular): un .txt con un encabezado que dice cómo se lee y un renglón
 * por parte. `herramientas/registro-pax.py` lo abre.
 *
 * Kotlin puro (CLAUDE.md §1): GrabadoraBluebird (lector) toma los nodos y los
 * eventos y sube; GrabadoPaxNube (lector) lee y comparte en el celular;
 * AjustesNativos pinta la fila. Lo prueba GrabadoraPaxTest. Ningún texto
 * sale vacío (CLAUDE.md §8).
 */
object GrabadoraPax {

    // ── Dónde vive ───────────────────────────────────────────────────

    const val NODO = "registroPax"
    const val INFO = "info"
    const val DIAS = "dias"
    const val PARTES = "partes"

    /** En el latido del lector (`lecturaPax/lector`): cómo va la grabación. */
    const val LATIDO = "gr"

    /** La versión del formato de los renglones: va en cada parte y en el archivo. */
    const val FORMATO = 1

    // ── La app que se graba ──────────────────────────────────────────

    /**
     * v539 · La app del banco. Es la misma del paso «Declarar la app del banco para leer su versión
     * (v538)» de build-apk.yml: si cambia, se cambian los dos. Con ella se graba desde la primera
     * pantalla. En la v538 la grabación esperaba a que el lector reconociera la app en una pantalla
     * de pago (Pago sugerido, Pago requerido…); después de instalarla, no grababa nada hasta abrir una.
     */
    const val PAQUETE_BANCO = "com.bancoazteca.cobranzamovil"

    /**
     * v539 · La app que se graba al prender el lector: la que el lector ya reconoció y quedó
     * recordada (GalaEstado.paxPaquete) o, si todavía ninguna, la del banco. Si el banco cambiara
     * de app, el lector la reconoce en su primera pantalla de pago y desde ahí se graba esa.
     */
    fun paqueteInicial(recordado: String?): String = recordado?.trim()?.takeIf { it.isNotEmpty() } ?: PAQUETE_BANCO

    // ── Topes ────────────────────────────────────────────────────────

    /** Días que se quedan en Firebase (hoy y los 29 anteriores). */
    const val GUARDAR_DIAS = 30

    /** Un día normal son ~1,000 pantallas: el tope es por si una pantalla no deja de cambiar. */
    const val MAX_PANTALLAS_DIA = 10_000

    /** De lo comprimido, al día. */
    const val MAX_BYTES_DIA = 15_000_000L

    /** Una parte se sube al juntar estos caracteres (antes de comprimir)… */
    const val PARTE_CARACTERES = 200_000

    /** …o a este tiempo de su primer renglón. */
    const val PARTE_MS = 60_000L

    const val MAX_NODOS = 3000
    const val MAX_TEXTO = 2000

    /** Deslizar la misma lista: un registro por segundo como mucho (la pantalla que queda se graba sola). */
    const val DESLIZAR_MS = 1000L

    /**
     * Lo que hace el gestor espera a la pantalla que sigue para saber si era de NIP (un toque
     * puede llegar antes de que se lea la pantalla del teclado). Sin pantalla nueva, sale a los
     * PENDIENTE_MS con lo último que se supo, o al juntar MAX_PENDIENTES.
     */
    const val PENDIENTE_MS = 5_000L
    const val MAX_PENDIENTES = 500

    /** Cada archivo para compartir, como mucho (caracteres): el chat recibe archivos de hasta ~30 MB. */
    const val ARCHIVO_MAX = 20_000_000

    // ── La fila de Ajustes (celular) ─────────────────────────────────

    const val CLAVE_FILA = "grabadoPax"
    const val CLAVE_COMPARTIR = "grabadoPaxCompartir"
    const val TITULO_FILA = "Lo que grabó el Bluebird"
    const val ICONO = "grabado"
    const val BOTON = "Compartir"
    const val ASUNTO = "Lo que grabó el Bluebird de la app del banco"

    const val AVISO_JUNTANDO = "Juntando lo grabado del Bluebird… en un momento se abre el menú para mandarlo."
    const val AVISO_YA_JUNTANDO = "Ya lo estoy juntando: en un momento se abre el menú para mandarlo."
    const val AVISO_NADA = "Todavía no hay nada grabado en Firebase: el Bluebird no ha subido ninguna parte."
    const val REGLA_FALTA_GUARDAR =
        "Falta la regla «registroPax» en Firebase (Realtime Database → Reglas): sin ella el Bluebird no puede guardar lo que graba."
    const val REGLA_FALTA_LEER =
        "Falta la regla «registroPax» en Firebase (Realtime Database → Reglas): sin ella no se puede leer lo grabado."

    // ═════════════════════════════════════════════════════════════════
    // LO QUE LLEGA DE ANDROID
    // ═════════════════════════════════════════════════════════════════

    /** Un nodo de la pantalla tal como lo da Android (lo arma LectorBanco). `prof` = 0 en la raíz. */
    data class Nodo(
        val prof: Int,
        val clase: String?,
        val id: String?,
        val texto: String?,
        val desc: String?,
        val pista: String? = null,
        val estado: String? = null,
        val panel: String? = null,
        val l: Int = 0,
        val t: Int = 0,
        val r: Int = 0,
        val b: Int = 0,
        val tocable: Boolean = false,
        val largo: Boolean = false,
        val editable: Boolean = false,
        val desliza: Boolean = false,
        val marcable: Boolean = false,
        val marcado: Boolean = false,
        val elegido: Boolean = false,
        val activo: Boolean = true,
        val foco: Boolean = false,
        val contrasena: Boolean = false,
        val visible: Boolean = true,
        val encabezado: Boolean = false,
        val hijos: Int = 0,
        val filas: Int = -1,
        val columnas: Int = -1,
        val fila: Int = -1,
        val columna: Int = -1,
    )

    /** Qué hizo el gestor (o qué ventana se abrió). `k` es como va en el renglón. */
    enum class Tipo(val k: String) { VENTANA("v"), TOQUE("t"), LARGO("t"), TEXTO("x"), DESLIZA("d"), ELIGE("s") }

    /** Un evento de la app del banco (lo arma LectorBanco). `tt` = arriba de su caja. */
    class Evento(
        val tipo: Tipo,
        val t: Long,
        val clase: String? = null,
        val id: String? = null,
        val texto: String? = null,
        val desc: String? = null,
        val l: Int = 0,
        val tt: Int = 0,
        val r: Int = 0,
        val b: Int = 0,
        val conCaja: Boolean = false,
        val contrasena: Boolean = false,
        val agregados: Int = -1,
        val quitados: Int = -1,
        val desde: Int = -1,
        val hasta: Int = -1,
        val total: Int = -1,
        val y: Int = -1,
    )

    // ═════════════════════════════════════════════════════════════════
    // LA GRABACIÓN (una por lector; la usa un solo hilo)
    // ═════════════════════════════════════════════════════════════════

    /** Una parte lista para subir: sus renglones juntos y cuánto trae. */
    class Parte(
        val dia: String,
        val clave: String,
        val texto: String,
        val pantallas: Int,
        val eventos: Int,
        val renglones: Int,
    )

    /**
     * Lo que va juntando la grabadora del Bluebird. Cada método devuelve la
     * parte que se cerró (para subirla) o null. Se llama primero `alDia` con
     * el día de la hora del registro: sin día no graba.
     */
    class Grabacion(private val build: String) {
        var dia: String = ""
            private set
        var paquete: String = ""
        var versionApp: String = ""
        var pantallasDia = 0
            private set
        var bytesDia = 0L
            private set
        var tope = false
            private set

        /** ¿La última pantalla trae una caja de contraseña o un teclado de NIP? */
        var sensible = false
            private set

        /** Los esqueletos que ya van hoy, con sus cajas (4 por nodo) para saber cuáles se movieron. */
        private val esqueletos = HashMap<String, IntArray>()
        private var ultimaHuella: String? = null
        private val renglones = ArrayList<String>()
        private val pendientes = ArrayList<Evento>()
        private var caracteres = 0
        private var desde = 0L
        private var pantallasParte = 0
        private var eventosParte = 0
        private var secuencia = 0
        private val deslizado = HashMap<String, Long>()

        /** Cambió el día: lo pendiente sale como parte del día anterior y el nuevo empieza de cero. */
        fun alDia(nuevo: String): Parte? {
            if (nuevo == dia) return null
            val p = cerrar()
            dia = nuevo
            esqueletos.clear()
            ultimaHuella = null
            pantallasDia = 0
            bytesDia = 0L
            tope = false
            deslizado.clear()
            return p
        }

        /**
         * Una pantalla de la app del banco. Primero sale lo que hizo el gestor antes de ella: si
         * esta pantalla o la anterior era de contraseña o NIP, sin detalle. Igual a la anterior,
         * la pantalla no se graba otra vez.
         */
        fun pantalla(t: Long, actividad: String?, nodos: List<Nodo>): Parte? {
            if (dia.isEmpty() || tope || nodos.isEmpty()) return null
            val a = armarPantalla(t, paquete, actividad, nodos, esqueletos)
            soltarPendientes(sensible || a.sensible)
            sensible = a.sensible
            if (a.huella != ultimaHuella) {
                ultimaHuella = a.huella
                if (a.esqueleto != null) {
                    esqueletos[a.firma] = a.cajas
                    poner(t, a.esqueleto)
                }
                poner(t, a.renglon)
                pantallasParte++
                pantallasDia++
                if (pantallasDia >= MAX_PANTALLAS_DIA) tope = true
            }
            return porTamano()
        }

        /** Un toque, lo escrito, lo elegido, lo deslizado o una ventana: espera a la pantalla que sigue. */
        fun evento(e: Evento): Parte? {
            if (dia.isEmpty() || tope) return null
            if (e.tipo == Tipo.DESLIZA) {
                val k = e.id ?: e.clase ?: ""
                val antes = deslizado[k]
                if (antes != null && e.t - antes in 0 until DESLIZAR_MS) return null
                deslizado[k] = e.t
            }
            pendientes.add(e)
            if (pendientes.size < MAX_PENDIENTES) return null
            soltarPendientes(sensible)
            return porTamano()
        }

        /**
         * Cada tanto: lo que hizo el gestor sin pantalla nueva sale a los PENDIENTE_MS (con lo
         * último que se supo) y lo juntado sale como parte a los PARTE_MS, aunque no llegue al tamaño.
         */
        fun vence(t: Long): Parte? {
            if (pendientes.isNotEmpty() && t - pendientes[0].t >= PENDIENTE_MS) soltarPendientes(sensible)
            return if (renglones.isNotEmpty() && t - desde >= PARTE_MS) cerrarParte() else null
        }

        /** Sale todo lo que haya (al apagarse el lector o al cambiar de día). */
        fun cerrar(): Parte? {
            soltarPendientes(sensible)
            return cerrarParte()
        }

        /**
         * v541 · Un renglón propio de quien graba (el inicio del chat de un cliente, GrabadoraWhatsApp).
         * Antes sale lo que hizo el gestor que esperaba. No cuenta como pantalla ni como evento.
         */
        fun marca(t: Long, renglon: String): Parte? {
            if (dia.isEmpty() || tope || renglon.isBlank()) return null
            soltarPendientes(sensible)
            poner(t, renglon)
            return porTamano()
        }

        /** Lo que pesó comprimida una parte de hoy: al pasar MAX_BYTES_DIA, hoy ya no se graba más. */
        fun subio(bytes: Int) {
            bytesDia += bytes
            if (bytesDia >= MAX_BYTES_DIA) tope = true
        }

        private fun soltarPendientes(oculto: Boolean) {
            for (e in pendientes) {
                poner(e.t, renglonEvento(e, oculto))
                eventosParte++
            }
            pendientes.clear()
        }

        private fun cerrarParte(): Parte? {
            if (renglones.isEmpty()) return null
            val p = Parte(dia, clave(desde, ++secuencia), renglones.joinToString("\n"), pantallasParte, eventosParte, renglones.size)
            renglones.clear()
            caracteres = 0
            pantallasParte = 0
            eventosParte = 0
            return p
        }

        private fun poner(t: Long, renglon: String) {
            if (renglones.isEmpty()) {
                desde = t
                val ini = JsonPuro.escribir(
                    linkedMapOf("k" to "i", "t" to t, "v" to FORMATO, "b" to build, "pk" to paquete, "vapp" to versionApp, "dia" to dia)
                )
                renglones.add(ini)
                caracteres += ini.length + 1
            }
            renglones.add(renglon)
            caracteres += renglon.length + 1
        }

        private fun porTamano(): Parte? = if (caracteres >= PARTE_CARACTERES) cerrarParte() else null
    }

    /** La clave de una parte: la hora de su primer renglón y su número (en orden al ordenar). */
    fun clave(desde: Long, secuencia: Int): String = desde.toString() + "-" + secuencia.toString().padStart(4, '0')

    // ═════════════════════════════════════════════════════════════════
    // LOS RENGLONES
    // ═════════════════════════════════════════════════════════════════

    /** Una pantalla armada: su esqueleto si es nuevo hoy, su renglón y su huella (para no repetirla). */
    class Armada(
        val firma: String,
        val esqueleto: String?,
        val renglon: String,
        val huella: String,
        val sensible: Boolean,
        val cajas: IntArray,
    )

    /**
     * El renglón de una pantalla. Con un esqueleto de hoy con la misma firma,
     * solo lleva las cajas que se movieron; si no, va también el esqueleto.
     *  · e = {k, t, f (firma), pk, n: [[prof, clase, id, banderas fijas, l, t, r, b, hijos, colección], …]}
     *  · p = {k, t, f, a (ventana), x: [[nodo, texto, descripción, pista, estado, panel], …],
     *         d: [[nodo, banderas que cambian], …], b: [[nodo, l, t, r, b], …]}
     */
    fun armarPantalla(t: Long, paquete: String, actividad: String?, nodos: List<Nodo>, esqueletos: Map<String, IntArray>): Armada {
        val lista = if (nodos.size > MAX_NODOS) nodos.subList(0, MAX_NODOS) else nodos
        val firma = firma(lista)
        val cajas = IntArray(lista.size * 4)
        lista.forEachIndexed { i, n ->
            cajas[4 * i] = n.l
            cajas[4 * i + 1] = n.t
            cajas[4 * i + 2] = n.r
            cajas[4 * i + 3] = n.b
        }
        val previas = esqueletos[firma]?.takeIf { it.size == cajas.size }
        val base = previas ?: cajas
        val teclas = teclado(lista)
        val sensible = teclas != null || lista.any { it.contrasena }
        val x = ArrayList<Any?>()
        val d = ArrayList<Any?>()
        val movidas = ArrayList<Any?>()
        lista.forEachIndexed { i, n ->
            val tecla = teclas != null && i in teclas
            val textos = listOf(textoDe(n, sensible && !tecla), limpio(n.desc), limpio(n.pista), limpio(n.estado), limpio(n.panel))
            if (textos.any { it != null }) {
                val hasta = textos.indexOfLast { it != null }
                x.add(listOf<Any?>(i) + textos.subList(0, hasta + 1))
            }
            // De las teclas de un NIP no se graba lo que cambia (el foco, la marca o una tecla que se
            // encoge al tocarla dirían cuál fue).
            val c = if (tecla) "" else cambiantes(n)
            if (c.isNotEmpty()) d.add(listOf(i, c))
            if (!tecla && (base[4 * i] != n.l || base[4 * i + 1] != n.t || base[4 * i + 2] != n.r || base[4 * i + 3] != n.b)) {
                movidas.add(listOf(i, n.l, n.t, n.r, n.b))
            }
        }
        val cuerpo = linkedMapOf<String, Any?>("f" to firma)
        if (!actividad.isNullOrBlank()) cuerpo["a"] = actividad
        if (x.isNotEmpty()) cuerpo["x"] = x
        if (d.isNotEmpty()) cuerpo["d"] = d
        if (movidas.isNotEmpty()) cuerpo["b"] = movidas
        val huella = huella64(JsonPuro.escribir(cuerpo))
        val renglon = JsonPuro.escribir(linkedMapOf<String, Any?>("k" to "p", "t" to t).apply { putAll(cuerpo) })
        val esqueleto = if (previas == null) {
            JsonPuro.escribir(
                linkedMapOf(
                    "k" to "e", "t" to t, "f" to firma, "pk" to paquete,
                    "n" to lista.map { n -> listOf(n.prof, n.clase, n.id, fijos(n), n.l, n.t, n.r, n.b, n.hijos, coleccion(n)) },
                )
            )
        } else null
        return Armada(firma, esqueleto, renglon, huella, sensible, previas ?: cajas)
    }

    /** El renglón de un evento. En pantalla de contraseña o NIP (o en la caja de una contraseña), solo que pasó. */
    fun renglonEvento(e: Evento, sensible: Boolean): String {
        val m = linkedMapOf<String, Any?>("k" to e.tipo.k, "t" to e.t)
        val delGestor = e.tipo == Tipo.TOQUE || e.tipo == Tipo.LARGO || e.tipo == Tipo.TEXTO || e.tipo == Tipo.ELIGE
        if (delGestor && (sensible || e.contrasena)) {
            m["o"] = 1
            if (e.tipo == Tipo.LARGO) m["l"] = 1
            return JsonPuro.escribir(m)
        }
        if (e.tipo == Tipo.VENTANA) {
            if (!e.clase.isNullOrBlank()) m["a"] = e.clase
            limpio(e.texto)?.let { m["x"] = it }
            return JsonPuro.escribir(m)
        }
        if (!e.clase.isNullOrBlank()) m["c"] = e.clase
        if (!e.id.isNullOrBlank()) m["id"] = e.id
        limpio(e.texto)?.let { m["x"] = it }
        limpio(e.desc)?.let { m["s"] = it }
        when (e.tipo) {
            Tipo.TOQUE, Tipo.LARGO, Tipo.ELIGE -> {
                if (e.conCaja) m["b"] = listOf(e.l, e.tt, e.r, e.b)
                if (e.tipo == Tipo.LARGO) m["l"] = 1
            }
            Tipo.TEXTO -> {
                m["n"] = e.texto?.length ?: 0
                if (e.agregados >= 0) m["a"] = e.agregados
                if (e.quitados >= 0) m["q"] = e.quitados
            }
            Tipo.DESLIZA -> {
                if (e.desde >= 0) m["de"] = e.desde
                if (e.hasta >= 0) m["ha"] = e.hasta
                if (e.total >= 0) m["n"] = e.total
                if (e.y >= 0) m["y"] = e.y
            }
            Tipo.VENTANA -> Unit
        }
        return JsonPuro.escribir(m)
    }

    /** La forma de la pantalla: los nodos sin sus textos ni sus cajas. */
    fun firma(nodos: List<Nodo>): String {
        val sb = StringBuilder(nodos.size * 24)
        for (n in nodos) {
            sb.append(n.prof).append('|').append(n.clase.orEmpty()).append('|').append(n.id.orEmpty()).append('|')
                .append(fijos(n)).append('|').append(n.hijos).append('|').append(coleccion(n).orEmpty()).append('\n')
        }
        return huella64(sb.toString())
    }

    /** Lo que el nodo es: c se toca, L toque largo, e se escribe, s se desliza, k marcable, p contraseña, h encabezado. */
    fun fijos(n: Nodo): String = buildString {
        if (n.tocable) append('c')
        if (n.largo) append('L')
        if (n.editable) append('e')
        if (n.desliza) append('s')
        if (n.marcable) append('k')
        if (n.contrasena) append('p')
        if (n.encabezado) append('h')
    }

    /** Lo que cambia: K marcado, S elegido, F con el foco, D desactivado, i no se ve. */
    fun cambiantes(n: Nodo): String = buildString {
        if (n.marcado) append('K')
        if (n.elegido) append('S')
        if (n.foco) append('F')
        if (!n.activo) append('D')
        if (!n.visible) append('i')
    }

    private fun coleccion(n: Nodo): String? = when {
        n.filas >= 0 || n.columnas >= 0 -> n.filas.toString() + "x" + n.columnas
        n.fila >= 0 || n.columna >= 0 -> n.fila.toString() + "," + n.columna
        else -> null
    }

    /** ¿Caja de contraseña, o un teclado de NIP? */
    fun esSensible(nodos: List<Nodo>): Boolean = nodos.any { it.contrasena } || teclado(nodos) != null

    private val TECLA = Regex("""^(\d)(?:\s+[A-Za-z+]{1,4})?$""")

    /**
     * Las teclas de un teclado de NIP (sus nodos y el padre que se toca), o null si no hay. Un
     * teclado: los diez dígitos, cada uno solo en un nodo que se toca (o cuyo padre se toca), en
     * una sola fila o en tres columnas o más. Una lista con un número por renglón no lo es: sus
     * números quedan en una columna (alineados a la izquierda, al centro o a la derecha).
     */
    fun teclado(nodos: List<Nodo>): Set<Int>? {
        val ultimoEn = ArrayList<Int>()
        val teclas = ArrayList<Int>()
        val padres = HashSet<Int>()
        val digitos = HashSet<Char>()
        nodos.forEachIndexed { i, n ->
            val p = n.prof.coerceAtLeast(0)
            while (ultimoEn.size > p) ultimoEn.removeAt(ultimoEn.size - 1)
            val padre = if (p > 0 && ultimoEn.size == p) ultimoEn[p - 1] else -1
            while (ultimoEn.size < p) ultimoEn.add(-1)
            ultimoEn.add(i)
            val d = TECLA.find((n.texto ?: n.desc)?.trim().orEmpty())?.groupValues?.get(1)?.get(0) ?: return@forEachIndexed
            val padreToca = padre >= 0 && nodos[padre].tocable
            if (!n.tocable && !padreToca) return@forEachIndexed
            teclas.add(i)
            if (!n.tocable) padres.add(padre)
            digitos.add(d)
        }
        if (digitos.size < 10) return null
        fun cuantas(f: (Nodo) -> Int): Int = teclas.map { f(nodos[it]) / 8 }.toSet().size
        val unaFila = cuantas { it.t } == 1
        val columnas = minOf(cuantas { it.l }, cuantas { (it.l + it.r) / 2 }, cuantas { it.r })
        if (!unaFila && columnas < 3) return null
        return teclas.toHashSet() + padres
    }

    /**
     * El texto de un nodo: nunca el de una contraseña. En pantalla de contraseña o NIP, lo corto
     * que solo trae dígitos o puntos (lo tecleado, en una caja o en un letrero) va como #; las
     * etiquetas de las teclas se quedan.
     */
    private fun textoDe(n: Nodo, ocultarCifras: Boolean): String? {
        if (n.contrasena) return null
        val t = limpio(n.texto) ?: return null
        if (ocultarCifras && t.length <= 8 && t.all { it in '0'..'9' || it == '•' || it == '*' || it == '●' }) {
            return "#".repeat(t.length)
        }
        return t
    }

    /** Tal cual, salvo: vacío = null, la tarjeta enmascarada y el tope de largo. */
    private fun limpio(s: String?): String? {
        if (s.isNullOrBlank()) return null
        val m = enmascarar(s)
        return if (m.length > MAX_TEXTO) m.take(MAX_TEXTO) + "…(+" + (m.length - MAX_TEXTO) + ")" else m
    }

    // ── Tarjetas ─────────────────────────────────────────────────────

    private val POSIBLE_TARJETA = Regex("""(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)""")

    /**
     * Un número de tarjeta (13 a 19 dígitos que empiezan en 2–6, en un bloque o
     * en grupos de 4 —o 4-6-5—, y que pasan la prueba de Luhn) queda con sus
     * últimos 4. El número de cliente (empieza en 0), la cuenta CLABE (127…) o
     * un teléfono no son tarjeta.
     */
    fun enmascarar(s: String): String = POSIBLE_TARJETA.replace(s) { m ->
        val v = m.value
        val digitos = v.filter { it in '0'..'9' }
        if (!esTarjeta(v, digitos)) return@replace v
        var tapar = digitos.length - 4
        buildString {
            for (ch in v) {
                if (ch in '0'..'9' && tapar > 0) {
                    append('•')
                    tapar--
                } else {
                    append(ch)
                }
            }
        }
    }

    private fun esTarjeta(v: String, digitos: String): Boolean {
        if (digitos.length !in 13..19 || digitos[0] !in '2'..'6' || !luhn(digitos)) return false
        val grupos = v.split(' ', '-')
        if (grupos.size == 1) return true
        val largos = grupos.map { it.length }
        if (largos == listOf(4, 6, 5)) return true
        return largos.dropLast(1).all { it == 4 } && largos.last() in 1..4
    }

    fun luhn(d: String): Boolean {
        var suma = 0
        var doble = false
        for (i in d.indices.reversed()) {
            var x = d[i] - '0'
            if (doble) {
                x *= 2
                if (x > 9) x -= 9
            }
            suma += x
            doble = !doble
        }
        return suma % 10 == 0
    }

    // ── Huellas ──────────────────────────────────────────────────────

    private val FNV_INICIO = java.lang.Long.parseUnsignedLong("cbf29ce484222325", 16)
    private const val FNV_PRIMO = 0x100000001b3L

    /** FNV-1a de 64 bits sobre los dos bytes de cada carácter, en 16 hexadecimales. */
    fun huella64(s: String): String {
        var h = FNV_INICIO
        for (ch in s) {
            h = (h xor (ch.code.toLong() and 0xff)) * FNV_PRIMO
            h = (h xor ((ch.code.toLong() shr 8) and 0xff)) * FNV_PRIMO
        }
        return java.lang.Long.toHexString(h).padStart(16, '0')
    }

    // ═════════════════════════════════════════════════════════════════
    // LA PARTE: COMPRIMIR Y SUBIR
    // ═════════════════════════════════════════════════════════════════

    /** Los renglones de una parte, en gzip y Base64 (texto para Firebase). */
    fun comprimir(texto: String): String {
        val bos = ByteArrayOutputStream()
        GZIPOutputStream(bos).use { it.write(texto.toByteArray(Charsets.UTF_8)) }
        return base64(bos.toByteArray())
    }

    private const val B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

    /** Base64 estándar con relleno (java.util.Base64 no existe antes de Android 8). */
    fun base64(b: ByteArray): String {
        val sb = StringBuilder((b.size + 2) / 3 * 4)
        var i = 0
        while (i + 2 < b.size) {
            val n = ((b[i].toInt() and 0xff) shl 16) or ((b[i + 1].toInt() and 0xff) shl 8) or (b[i + 2].toInt() and 0xff)
            sb.append(B64[(n shr 18) and 63]).append(B64[(n shr 12) and 63]).append(B64[(n shr 6) and 63]).append(B64[n and 63])
            i += 3
        }
        when (b.size - i) {
            1 -> {
                val n = (b[i].toInt() and 0xff) shl 16
                sb.append(B64[(n shr 18) and 63]).append(B64[(n shr 12) and 63]).append("==")
            }
            2 -> {
                val n = ((b[i].toInt() and 0xff) shl 16) or ((b[i + 1].toInt() and 0xff) shl 8)
                sb.append(B64[(n shr 18) and 63]).append(B64[(n shr 12) and 63]).append(B64[(n shr 6) and 63]).append('=')
            }
        }
        return sb.toString()
    }

    /** La hora del servidor (GrabadoraBluebird la cambia por ServerValue.TIMESTAMP). */
    object HoraServidor

    /** Sumar a lo que ya hay (GrabadoraBluebird la cambia por ServerValue.increment). */
    class Suma(val n: Long)

    /**
     * La escritura de una parte, en un solo update sobre `registroPax`: la parte,
     * la cuenta del día y lo último. Juntas, la cuenta nunca dice algo que no está.
     */
    fun subida(p: Parte, z: String, build: String, paquete: String, versionApp: String, tope: Boolean): Map<String, Any?> {
        val m = linkedMapOf<String, Any?>(
            "$PARTES/${p.dia}/${p.clave}" to linkedMapOf<String, Any?>(
                "z" to z, "n" to p.renglones, "p" to p.pantallas, "e" to p.eventos, "v" to FORMATO, "b" to build, "ms" to HoraServidor,
            ),
            "$DIAS/${p.dia}/pantallas" to Suma(p.pantallas.toLong()),
            "$DIAS/${p.dia}/eventos" to Suma(p.eventos.toLong()),
            "$DIAS/${p.dia}/bytes" to Suma(z.length.toLong()),
            "$DIAS/${p.dia}/partes" to Suma(1L),
            "$INFO/ultimo" to HoraServidor,
            "$INFO/b" to build,
            "$INFO/pk" to paquete,
            "$INFO/vapp" to versionApp,
            "$INFO/v" to FORMATO,
        )
        if (tope) m["$DIAS/${p.dia}/tope"] = true
        return m
    }

    // ── Los días ─────────────────────────────────────────────────────

    /** El día local («AAAA-MM-DD») de una hora; `desfaseMs` = TimeZone.getOffset de esa hora. */
    fun diaDe(ms: Long, desfaseMs: Int): String {
        val (a, m, d) = civil(pisoDiv(ms + desfaseMs, DIA_MS))
        return a.toString().padStart(4, '0') + "-" + m.toString().padStart(2, '0') + "-" + d.toString().padStart(2, '0')
    }

    /** «HH:mm» local de una hora. */
    fun horaDe(ms: Long, desfaseMs: Int): String {
        val min = pisoMod(ms + desfaseMs, DIA_MS) / 60_000L
        return (min / 60).toString().padStart(2, '0') + ":" + (min % 60).toString().padStart(2, '0')
    }

    /** Los días que ya no se guardan: todos los de antes de los últimos `guardar` (hoy cuenta). */
    fun diasABorrar(dias: Collection<String>, hoy: String, guardar: Int = GUARDAR_DIAS): List<String> {
        val h = numeroDeDia(hoy) ?: return emptyList()
        return dias.filter { d -> numeroDeDia(d)?.let { it <= h - guardar } == true }.sorted()
    }

    /** Borrar esos días: su parte y su cuenta (null = borrar, en el update). */
    fun borrado(dias: List<String>): Map<String, Any?> {
        val m = linkedMapOf<String, Any?>()
        for (d in dias) {
            m["$PARTES/$d"] = null
            m["$DIAS/$d"] = null
        }
        return m
    }

    /** El número de día desde 1970-01-01 de «AAAA-MM-DD» (null si no es una fecha). */
    fun numeroDeDia(s: String): Long? {
        val p = s.split('-')
        if (p.size != 3 || p[0].length != 4 || p[1].length != 2 || p[2].length != 2) return null
        val a = p[0].toIntOrNull() ?: return null
        val m = p[1].toIntOrNull() ?: return null
        val d = p[2].toIntOrNull() ?: return null
        if (m !in 1..12 || d !in 1..31) return null
        val n = diasDesde1970(a, m, d)
        return if (civil(n) == Triple(a, m, d)) n else null
    }

    private const val DIA_MS = 86_400_000L

    private fun pisoDiv(a: Long, b: Long): Long {
        val q = a / b
        return if (a % b != 0L && (a xor b) < 0) q - 1 else q
    }

    private fun pisoMod(a: Long, b: Long): Long = a - pisoDiv(a, b) * b

    /** Año, mes y día del número de día desde 1970-01-01 (civil_from_days de Howard Hinnant). */
    private fun civil(z0: Long): Triple<Int, Int, Int> {
        val z = z0 + 719_468
        val era = pisoDiv(z, 146_097)
        val doe = z - era * 146_097
        val yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365
        val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
        val mp = (5 * doy + 2) / 153
        val d = doy - (153 * mp + 2) / 5 + 1
        val m = if (mp < 10) mp + 3 else mp - 9
        val y = yoe + era * 400 + (if (m <= 2) 1 else 0)
        return Triple(y.toInt(), m.toInt(), d.toInt())
    }

    /** El número de día desde 1970-01-01 (days_from_civil). */
    private fun diasDesde1970(a: Int, m: Int, d: Int): Long {
        val y = (if (m <= 2) a - 1 else a).toLong()
        val era = pisoDiv(y, 400)
        val yoe = y - era * 400
        val mp = ((m + 9) % 12).toLong()
        val doy = (153 * mp + 2) / 5 + d - 1
        val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146_097 + doe - 719_468
    }

    // ═════════════════════════════════════════════════════════════════
    // EL LATIDO Y LA FILA DE AJUSTES
    // ═════════════════════════════════════════════════════════════════

    /** Lo que el lector cuenta de la grabación en su latido. */
    fun aLatido(dia: String, pantallasHoy: Int, tope: Boolean, error: String?): Map<String, Any?> {
        val m = linkedMapOf<String, Any?>("d" to dia, "p" to pantallasHoy, "t" to tope)
        if (!error.isNullOrBlank()) m["e"] = error.take(160)
        return m
    }

    class EstadoBluebird(val dia: String, val pantallasHoy: Long, val tope: Boolean, val error: String?)

    /** La grabación según el latido del lector (null: ese Bluebird no graba, p. ej. tiene una versión anterior). */
    fun deLatido(lector: Any?): EstadoBluebird? {
        val g = (lector as? Map<*, *>)?.get(LATIDO) as? Map<*, *> ?: return null
        return EstadoBluebird(g["d"]?.toString().orEmpty(), num(g["p"]), g["t"] == true, (g["e"] as? String)?.takeIf { it.isNotBlank() })
    }

    /** Lo que hay en Firebase: los días con su cuenta y lo último. */
    class Resumen(val dias: Int, val pantallas: Long, val eventos: Long, val bytes: Long, val ultimoMs: Long?, val topeHoy: Boolean)

    fun resumen(info: Any?, dias: Any?, hoy: String): Resumen? {
        val d = dias as? Map<*, *>
        val i = info as? Map<*, *>
        if (d.isNullOrEmpty() && i == null) return null
        var n = 0
        var pantallas = 0L
        var eventos = 0L
        var bytes = 0L
        var topeHoy = false
        d?.forEach { (k, v) ->
            val m = v as? Map<*, *> ?: return@forEach
            n++
            pantallas += num(m["pantallas"])
            eventos += num(m["eventos"])
            bytes += num(m["bytes"])
            if (k == hoy && m["tope"] == true) topeHoy = true
        }
        return Resumen(n, pantallas, eventos, bytes, (i?.get("ultimo") as? Number)?.toLong(), topeHoy)
    }

    /**
     * La fila «Lo que grabó el Bluebird» (debajo de Permisos), con la forma de
     * las demás. null = no va (no hay un Bluebird con el lector ni nada
     * grabado). «Compartir» solo cuando hay algo que mandar.
     *  · `bluebird`: la grabación según el latido (null si su Conv·AU no graba).
     *  · `buildLector`: la versión del lector del Bluebird (null si no hay lector).
     */
    fun fila(
        r: Resumen?,
        bluebird: EstadoBluebird?,
        buildLector: String?,
        errorLectura: String?,
        ahoraMs: Long,
        desfaseMs: Int,
    ): Map<String, Any?>? {
        val sub = subtitulo(r, bluebird, buildLector, errorLectura, ahoraMs, desfaseMs) ?: return null
        val m = linkedMapOf<String, Any?>(
            "tipo" to "fila", "navega" to false, "tocable" to false,
            "clave" to CLAVE_FILA, "icono" to ICONO, "titulo" to TITULO_FILA, "sub" to sub,
        )
        if (r != null && r.bytes > 0) m["boton"] = linkedMapOf("texto" to BOTON, "clave" to CLAVE_COMPARTIR)
        return m
    }

    private fun subtitulo(
        r: Resumen?,
        bluebird: EstadoBluebird?,
        buildLector: String?,
        errorLectura: String?,
        ahoraMs: Long,
        desfaseMs: Int,
    ): String? {
        if (r != null && r.bytes > 0) {
            val partes = mutableListOf(
                r.dias.toString() + (if (r.dias == 1) " día" else " días"),
                miles(r.pantallas) + (if (r.pantallas == 1L) " pantalla" else " pantallas"),
                tamano(r.bytes),
            )
            r.ultimoMs?.let { partes.add("lo último: " + cuando(it, ahoraMs, desfaseMs)) }
            var s = partes.joinToString(" · ")
            if (r.topeHoy) s += ". Hoy llegó a su tope: lo demás de hoy ya no se grabó"
            bluebird?.error?.let { s += ". " + errorDelBluebird(it).removeSuffix(".") }
            return "$s."
        }
        bluebird?.error?.let { return errorDelBluebird(it) }
        if (errorLectura != null) {
            return if (sinRegla(errorLectura)) REGLA_FALTA_LEER else "No se pudo leer lo grabado: " + errorLectura.ifBlank { "sin detalle" } + "."
        }
        if (bluebird != null) {
            val hoy = diaDe(ahoraMs, desfaseMs)
            return if (bluebird.dia == hoy && bluebird.pantallasHoy > 0) {
                "El Bluebird lleva " + miles(bluebird.pantallasHoy) +
                    (if (bluebird.pantallasHoy == 1L) " pantalla" else " pantallas") + " hoy; todavía no llega nada a Firebase."
            } else {
                "El Bluebird está listo para grabar: se ve aquí en cuanto uses la app del banco."
            }
        }
        if (buildLector != null) return noGraba(buildLector)
        return null
    }

    /**
     * El lector del Bluebird es de antes de la v538: no graba. Cómo actualizarlo, como en
     * LecturaPax.otraVersion: desde la v535 basta con «Actualizar» en Hoy; antes, el APK a mano.
     */
    fun noGraba(build: String): String {
        val b = build.trim()
        val numero = Regex("^v(\\d+)$").find(b)?.groupValues?.get(1)?.toIntOrNull() ?: 0
        val como = if (numero >= 535) "abre Convenios en el Bluebird y toca «Actualizar» en Hoy" else "instálale el APK nuevo"
        return "En el Bluebird está " + (if (b.isEmpty()) "una versión anterior" else "la $b") +
            " de Conv·AU, que no graba la app del banco: " + como + "."
    }

    /** Lo que dice la fila cuando el Bluebird no pudo guardar: con la regla, qué hacer; si no, el dato. */
    fun errorDelBluebird(error: String): String =
        if (sinRegla(error)) REGLA_FALTA_GUARDAR else "El Bluebird no pudo guardar lo grabado: " + error.ifBlank { "sin detalle" } + "."

    fun sinRegla(error: String): Boolean = error.contains("ermission", ignoreCase = true)

    /** «hoy 18:42», «ayer 18:42» o «5 dic 18:42». */
    fun cuando(ms: Long, ahoraMs: Long, desfaseMs: Int): String {
        val dia = numeroDeDia(diaDe(ms, desfaseMs)) ?: 0L
        val hoy = numeroDeDia(diaDe(ahoraMs, desfaseMs)) ?: 0L
        val hora = horaDe(ms, desfaseMs)
        return when (hoy - dia) {
            0L -> "hoy $hora"
            1L -> "ayer $hora"
            else -> {
                val (_, m, d) = civil(dia)
                d.toString() + " " + MESES[m - 1] + " " + hora
            }
        }
    }

    private val MESES = listOf("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")

    fun miles(n: Long): String {
        val s = kotlin.math.abs(n).toString()
        val sb = StringBuilder()
        for ((i, ch) in s.withIndex()) {
            if (i > 0 && (s.length - i) % 3 == 0) sb.append(',')
            sb.append(ch)
        }
        return (if (n < 0) "-" else "") + sb
    }

    /** «640 KB» o «2.3 MB». */
    fun tamano(bytes: Long): String {
        if (bytes < 1_000_000L) return maxOf(1L, (bytes + 500) / 1000).toString() + " KB"
        val decimas = (bytes + 50_000) / 100_000
        return (decimas / 10).toString() + "." + (decimas % 10) + " MB"
    }

    private fun num(v: Any?): Long = (v as? Number)?.toLong() ?: 0L

    // ═════════════════════════════════════════════════════════════════
    // EL ARCHIVO PARA COMPARTIR
    // ═════════════════════════════════════════════════════════════════

    /** El aviso cuando no se pudo juntar lo grabado: con la regla, qué hacer; si no, en qué paso y el dato. */
    fun avisoNoSeJunto(paso: String, error: String): String =
        if (sinRegla(error)) REGLA_FALTA_LEER else "No se pudo juntar lo grabado ($paso): " + error.ifBlank { "sin detalle" } + "."

    /** Con lo que empieza el nombre de cada archivo (así se reconocen los de la vez anterior para borrarlos). */
    const val PREFIJO_ARCHIVO = "registro-app-del-banco-"

    /** El nombre de cada archivo: «registro-app-del-banco-2026-12-18-1.txt». */
    fun nombreArchivo(generadoMs: Long, desfaseMs: Int, numero: Int): String =
        PREFIJO_ARCHIVO + diaDe(generadoMs, desfaseMs) + "-" + numero + ".txt"

    /**
     * v540 · La carpeta dentro de Descargas donde queda la copia para mandarla (Android 10 en
     * adelante). Cada «Compartir» deja solo la suya: la de la vez anterior se borra.
     */
    const val CARPETA_DESCARGAS = "Convenios"

    /** v540 · Cómo se anuncia el archivo al compartirlo (y su copia en Descargas). */
    const val TIPO_ARCHIVO = "text/plain"

    /**
     * v540 · El aviso sobre el menú de compartir cuando quedó la copia en Descargas (si una app no
     * abre el archivo desde el menú, se adjunta desde esa carpeta). Corto a propósito: desde
     * Android 12 un aviso flotante solo enseña dos renglones.
     */
    fun avisoCopia(archivos: Int): String {
        val n = maxOf(1, archivos)
        return "Quedó una copia en Descargas › " + CARPETA_DESCARGAS + " (" + n + (if (n == 1) " archivo)." else " archivos).")
    }

    /** v540 · El aviso sobre el menú cuando no quedó la copia (se comparte desde la app): en qué paso y el dato. */
    fun avisoSinCopia(paso: String, error: String): String =
        "No quedó copia en Descargas (" + paso.ifBlank { "sin paso" } + "): " + error.ifBlank { "sin detalle" } + "."

    /** v540 · En Android 9 o antes la copia en Descargas pide un permiso que la app no pide: se comparte desde la app. */
    const val AVISO_SIN_COPIA_ANDROID = "No quedó copia en Descargas: en Android 9 o anterior pide un permiso."

    /** El encabezado de cada archivo: de qué es y cómo se lee. */
    fun encabezado(numero: Int, generadoMs: Long, desfaseMs: Int, appVersion: String, gestor: String, info: Any?, dias: List<String>): String {
        val i = info as? Map<*, *>
        val banco = i?.get("pk")?.toString()?.takeIf { it.isNotBlank() } ?: "sin dato"
        val vapp = i?.get("vapp")?.toString()?.takeIf { it.isNotBlank() } ?: "sin dato"
        val lector = i?.get("b")?.toString()?.takeIf { it.isNotBlank() } ?: "sin dato"
        val rango = if (dias.isEmpty()) "ninguno" else dias.first() + " a " + dias.last() + " (" + dias.size + ")"
        return listOf(
            "CONVAU · LO QUE GRABÓ EL BLUEBIRD DE LA APP DEL BANCO · formato $FORMATO · archivo $numero",
            "Generado: " + diaDe(generadoMs, desfaseMs) + " " + horaDe(generadoMs, desfaseMs) +
                " · Conv·AU " + appVersion.ifBlank { "sin dato" } + " · gestor " + gestor.ifBlank { "sin dato" },
            "App del banco: $banco · versión $vapp · lector $lector",
            "Días grabados: $rango",
            COMO_SE_LEE,
            "Renglones: $RENGLONES",
            BANDERAS,
            "No se graba lo escrito en contraseñas o NIP; de una tarjeta, solo los últimos 4.",
            "---",
        ).joinToString("\n") + "\n"
    }

    // v541 · Lo que dicen igual el archivo del Bluebird y el de los chats de WhatsApp (GrabadoraWhatsApp).

    const val COMO_SE_LEE = "Cómo se lee: cada renglón «parte» lleva, separados por tabulador, el día, la clave, cuántos renglones trae y " +
        "esos renglones (un JSON por renglón) comprimidos con gzip en Base64. herramientas/registro-pax.py los abre."

    const val RENGLONES = "i = inicio de parte · e = esqueleto de una pantalla, una vez al día (n: [prof, clase, id, banderas, " +
        "l, t, r, b, hijos, colección]) · p = pantalla (f: su esqueleto, a: ventana, x: [nodo, texto, descripción, " +
        "pista, estado, panel], d: [nodo, banderas que cambian], b: [nodo, l, t, r, b] de los que se movieron) · " +
        "v = ventana que se abrió · t = toque (l: largo; o: en pantalla de contraseña o NIP, sin detalle) · " +
        "x = texto escrito · d = deslizar · s = elegir."

    const val BANDERAS = "Banderas: c se toca · L toque largo · e se escribe · s se desliza · k marcable · p contraseña · h encabezado · " +
        "K marcado · S elegido · F con el foco · D desactivado · i no se ve."

    /** El renglón de una parte en el archivo (null si la parte no trae sus renglones). */
    fun renglonParte(dia: String, clave: String, parte: Any?): String? {
        val m = parte as? Map<*, *> ?: return null
        val z = m["z"] as? String ?: return null
        if (z.isBlank()) return null
        return "parte\t" + dia + "\t" + clave + "\t" + num(m["n"]) + "\t" + z + "\n"
    }
}
