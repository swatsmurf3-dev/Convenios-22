package mx.controla.convau

import java.util.Calendar
import java.util.Locale
import kotlin.math.floor
import kotlin.math.max

/**
 * ═══════════════════════════════════════════════════════════════════
 * Cartera — el núcleo de cálculo, en Kotlin
 * ═══════════════════════════════════════════════════════════════════
 *
 * PRIMERA PIEZA DE LA MIGRACIÓN QUE NO ES PANTALLA
 *
 * Hasta ahora todas las pantallas nativas reciben los datos ya
 * calculados desde el WebView: `JS calcula, Kotlin presenta`. Esa regla
 * sostuvo el proyecto, pero es exactamente lo que impide apagar el
 * WebView — no es una capa de dibujo, es donde vive la app.
 *
 * Aquí empieza el traslado. Y empieza por los cálculos y no por una
 * pantalla por un motivo concreto: esto es lógica pura, sin interfaz,
 * así que el CI puede PROBARLA de verdad antes de que llegue al
 * teléfono. Es el único tipo de Kotlin que se puede verificar sin
 * instalar nada.
 *
 * ─────────────────────────────────────────────────────────────────
 * NADIE LO LLAMA TODAVÍA — Y ES A PROPÓSITO
 * ─────────────────────────────────────────────────────────────────
 * Este archivo se añade sin conectarse a nada. La app sigue calculando
 * en JS exactamente igual que ayer. Si algo aquí estuviera mal, no
 * puede romper nada.
 *
 * El plan es el mismo que ya se usó con el puente de Firebase: primero
 * existe en paralelo, después se compara contra el JS con datos reales,
 * y solo cuando coincidan durante días se autoriza el cambio.
 *
 * ─────────────────────────────────────────────────────────────────
 * PORTADO LÍNEA POR LÍNEA, NO "MEJORADO"
 * ─────────────────────────────────────────────────────────────────
 * Cada función de aquí es la traducción literal de su gemela en
 * index.html, con sus mismos redondeos y sus mismos casos raros. La
 * tentación de arreglar algo de paso es justo lo que haría que el
 * espejo dejara de coincidir sin que se sepa cuál de los dos tiene
 * razón. Si algo hay que corregir, se corrige en los dos a la vez y
 * después del cambio, nunca durante.
 *
 * El origen de cada función está anotado con su archivo y su línea.
 */
object Cartera {

    /** index.html — DIAS_MAP. Aparece tres veces en el JS, siempre igual. */
    val DIAS_SEMANA = mapOf(
        "Domingo" to 0, "Lunes" to 1, "Martes" to 2, "Miércoles" to 3,
        "Jueves" to 4, "Viernes" to 5, "Sábado" to 6,
    )

    /** Umbrales de calidad de pago — index.html, CALIDAD_UMBRAL. */
    const val ATRASO_BATALLOZO = 2
    const val HUECOS_BATALLOZO = 3
    const val HUECOS_BUENA = 1
    const val DIAS_HUECO = 11

    private const val MS_POR_DIA = 86_400_000L
    private const val MS_POR_SEMANA = 7 * MS_POR_DIA

    /**
     * Un cliente, con solo lo que hace falta para calcular.
     *
     * Los campos son los mismos nombres que en Firebase, para que el
     * mapeo sea evidente y no haya que ir a buscar equivalencias.
     */
    data class Cliente(
        val tipo: String? = null,
        val numeroPagos: Int = 0,
        val pagosRealizados: Int = 0,
        val cuotaSemanal: Int = 0,
        /** ISO 'YYYY-MM-DD' o lo que traiga Firebase. */
        val fechaInicio: String? = null,
        val diaPago: String? = null,
        val liquidadoManual: Boolean = false,
        val calidadPagoManual: String? = null,
        /** Fechas de los pagos, en 'D/M/AAAA' como las guarda la app. */
        val historialPagos: List<String> = emptyList(),

        // ── Datos del cliente que no son cálculo ───────────────────
        // Los cuatro llevan valor por defecto, así que ninguna
        // construcción existente cambia y los cálculos de arriba no se
        // enteran de que están aquí.
        //
        // Nacieron para Ruta.kt, que se borró en la v187. Se quedan
        // porque siguen siendo datos reales del cliente y porque
        // domLat/domLng son justo lo que va a guardar el GPS cuando
        // rellene el domicilio desde la puerta. Quitarlos ahora sería
        // volver a ponerlos en la entrega siguiente.

        /** Clave del cliente en Firebase — el `_k` del JS. */
        val clave: String = "",
        /** Vacía o nula significa "Sin zona", que es una zona más. */
        val zona: String? = null,
        val domLat: Double? = null,
        val domLng: Double? = null,
    )

    /**
     * index.html — pagoIdx(c)
     *
     * Cuántos pagos DEBERÍA llevar hechos a día de hoy. El JS hace
     * `Math.floor((hoy-ini)/(7*864e5))+1` acotado a numeroPagos.
     *
     * LA HORA IMPORTA y por eso `ahoraMs` es un parámetro en vez de
     * leerse dentro: con la hora del sistema, una prueba daría un
     * resultado distinto según el día en que se ejecute, y este cálculo
     * decide si un cliente aparece como vencido. Pasándola desde fuera,
     * la prueba es reproducible y el espejo comparable.
     *
     * DEVUELVE null CUANDO EL JS DEVUELVE NaN, y eso NO es un detalle
     * de estilo. En JavaScript, un cliente sin `fechaInicio` produce
     * `new Date('')` → fecha inválida → NaN. Y como TODA comparación
     * con NaN es falsa, ese cliente sale hoy como 'activo' aunque deba
     * dinero, y con calidad 'regular' aunque no haya pagado nunca.
     *
     * Eso es un hueco real del código actual, no una decisión. Pero se
     * reproduce aquí a propósito: si el port lo "arreglara", el espejo
     * dejaría de coincidir y no habría forma de saber si la diferencia
     * viene de una mejora o de un fallo del port. Se corrige después,
     * en los dos lados a la vez, y con la comparación ya en verde.
     */
    fun pagoIdx(c: Cliente, ahoraMs: Long): Int? {
        val ini = fechaAMs(c.fechaInicio) ?: return null
        // SIN atajo para numeroPagos == 0, y esto lo cazó la prueba.
        // Había un `if (numeroPagos <= 0) return null` que el JS no
        // tiene: allá `Math.min(32, 0)` da 0, no NaN. Un cliente de
        // ruta salía null aquí y 0 allá. Era una "mejora" metida
        // durante el port — justo lo que la cabecera de este archivo
        // dice que no se haga.
        val transcurridas = floor((ahoraMs - ini).toDouble() / MS_POR_SEMANA).toInt() + 1
        return minOf(transcurridas, c.numeroPagos)
    }

    /**
     * index.html — estadoCliente(c)
     *
     * Devuelve 'ruta' | 'liquidado' | 'vencido' | 'activo'.
     *
     * El orden de las preguntas NO es intercambiable: un cliente de
     * ruta nunca es "vencido" aunque le falten pagos, porque no tiene
     * estructura de convenio. Y liquidado gana sobre vencido: quien ya
     * terminó no debe nada aunque haya pagado tarde.
     */
    fun estado(c: Cliente, ahoraMs: Long): String {
        if (c.tipo == "ruta") return if (c.liquidadoManual) "liquidado" else "ruta"
        if (c.pagosRealizados >= c.numeroPagos) return "liquidado"
        // `idx == null` reproduce `NaN > n` → false, así que cae a
        // 'activo' igual que el JS. Ver la nota de pagoIdx.
        val idx = pagoIdx(c, ahoraMs)
        if (idx != null && idx > c.pagosRealizados) return "vencido"
        return "activo"
    }

    /**
     * ia-nucleo.js — calcularSaldoConvenioIA(c)
     *
     * Lo que falta por pagar. Redondeado, nunca negativo, y 0 para
     * cualquier dato incompleto: un saldo inventado en un mensaje de
     * cobranza es peor que no decir nada.
     */
    fun saldo(c: Cliente): Int {
        if (c.tipo == "ruta") return 0
        if (c.numeroPagos <= 0 || c.cuotaSemanal <= 0) return 0
        val faltan = max(0, c.numeroPagos - c.pagosRealizados)
        return faltan * c.cuotaSemanal
    }

    /** index.html — semanas de atraso. Nunca negativo. */
    fun atraso(c: Cliente, ahoraMs: Long): Int? {
        val idx = pagoIdx(c, ahoraMs) ?: return null   // NaN en el JS
        return max(0, idx - c.pagosRealizados)
    }

    /**
     * index.html — calidadPagoAuto(c)
     *
     * null para ruta: no tiene estructura de convenio, así que no hay
     * nada que calificar.
     *
     * Un "hueco" es un espacio de más de DIAS_HUECO entre dos pagos
     * consecutivos. Mide constancia, que es distinto de atraso: alguien
     * puede ir al corriente y haber dejado tres huecos por el camino.
     */
    fun calidadAuto(c: Cliente, ahoraMs: Long): String? {
        if (c.tipo == "ruta") return null
        val atrasoAct = atraso(c, ahoraMs)   // null = NaN en el JS
        val fechas = c.historialPagos.mapNotNull { fechaDmyAMs(it) }.sorted()
        var huecos = 0
        for (i in 1 until fechas.size) {
            if ((fechas[i] - fechas[i - 1]).toDouble() / MS_POR_DIA > DIAS_HUECO) huecos++
        }
        // Con atraso NaN, el JS falla las DOS comparaciones y cae a
        // 'regular'. Aquí `atrasoAct == null` hace exactamente lo mismo.
        if ((atrasoAct != null && atrasoAct >= ATRASO_BATALLOZO) || huecos >= HUECOS_BATALLOZO) return "batallozo"
        if (atrasoAct != null && atrasoAct <= 0 && huecos <= HUECOS_BUENA) return "buena"
        return "regular"
    }

    /** index.html — calidadPago(c). El manual gana sobre el automático. */
    fun calidad(c: Cliente, ahoraMs: Long): String? {
        if (c.tipo == "ruta") return null
        return c.calidadPagoManual ?: calidadAuto(c, ahoraMs)
    }

    /**
     * index.html — DIAS_MAP[c.diaPago] === new Date().getDay()
     *
     * Si a este cliente le toca pagar hoy. Excluye liquidados, igual
     * que el JS: quien ya terminó no tiene día de pago.
     */
    fun tocaHoy(c: Cliente, ahoraMs: Long): Boolean {
        if (estado(c, ahoraMs) == "liquidado") return false
        val dia = DIAS_SEMANA[c.diaPago] ?: return false
        val cal = Calendar.getInstance()
        cal.timeInMillis = ahoraMs
        return cal.get(Calendar.DAY_OF_WEEK) - 1 == dia
    }

    // ── Fechas ──────────────────────────────────────────────────────
    // Dos formatos conviven en los datos y no se pueden unificar sin
    // migrar Firebase: fechaInicio viene en ISO y el historial de pagos
    // en 'D/M/AAAA'. Cada uno tiene su lector.

    /** 'YYYY-MM-DD' → milisegundos a medianoche LOCAL. */
    fun fechaAMs(iso: String?): Long? {
        val p = (iso ?: return null).trim().split("-")
        if (p.size != 3) return null
        val a = p[0].toIntOrNull() ?: return null
        val m = p[1].toIntOrNull() ?: return null
        val d = p[2].substringBefore('T').toIntOrNull() ?: return null
        // ═══════════════════════════════════════════════════════════
        // UTC AQUÍ Y LOCAL EN fechaDmyAMs. NO ES UN DESCUIDO.
        // ═══════════════════════════════════════════════════════════
        //
        // El JS lee estas dos fechas con DOS relojes distintos, y hay
        // que copiar los dos:
        //
        //   pagoIdx()        new Date('2026-05-06')      → UTC
        //   _parseFechaDMY() new Date(2026, 4, 6)        → LOCAL
        //
        // No es una elección de nadie: el estándar de JavaScript dice
        // que una cadena ISO SIN hora se interpreta en UTC, y que un
        // constructor con números se interpreta en la zona del
        // dispositivo. Son dos caminos del mismo lenguaje.
        //
        // QUÉ COSTABA ESTO. En Tampico (UTC−6) la medianoche local va
        // seis horas DESPUÉS de la medianoche UTC. Con `aMedianoche`
        // aquí, la fecha de inicio quedaba seis horas por delante de la
        // del JS, y `floor(transcurrido / 7 días)` daba UNA SEMANA
        // MENOS durante la ventana de 18:00 a 24:00 de cada día. El
        // espejo lo cazó: `sumaAtraso: JS 56 vs nativo 55`, leído a las
        // 23:58.
        //
        // Y QUE CONSTE: el que está mal es el JS. `fechaInicio` sale de
        // un <input type="date">, que es una fecha de calendario local;
        // leerla en UTC adelanta el vencimiento seis horas. El propio
        // index.html lo sabe doscientas líneas más abajo, donde escribe
        // `new Date(fechaInicioStr + 'T00:00:00')` justo para forzar la
        // lectura local.
        //
        // Aun así aquí se copia el defecto, porque la regla de la
        // cabecera de este archivo manda: el port reproduce al JS
        // EXACTAMENTE, incluidos sus fallos. Si el port "mejorara",
        // el espejo no volvería a coincidir nunca y no habría forma de
        // distinguir una mejora de un error de traslado.
        //
        // La corrección va después, en los DOS lados a la vez, con la
        // bitácora ya en verde — y entonces el espejo es justo la
        // herramienta que demuestra que el cambio cayó igual en ambos.
        return aMedianocheUtc(a, m, d)
    }

    /** 'D/M/AAAA' → milisegundos. index.html — _parseFechaDMY. */
    fun fechaDmyAMs(dmy: String?): Long? {
        val m = Regex("""^(\d{1,2})/(\d{1,2})/(\d{2,4})$""").find((dmy ?: return null).trim())
            ?: return null
        val d = m.groupValues[1].toInt()
        val mes = m.groupValues[2].toInt()
        var a = m.groupValues[3].toInt()
        // El JS hace `if(y<100) y+=2000`. Se copia igual: un historial
        // con "5/8/26" tiene que leerse como 2026 en los dos lados.
        if (a < 100) a += 2000
        return aMedianoche(a, mes, d)
    }

    /** Medianoche LOCAL — lo que da `new Date(a, m-1, d)` en el JS. */
    private fun aMedianoche(a: Int, m: Int, d: Int): Long? {
        return try {
            val cal = Calendar.getInstance()
            cal.clear()
            cal.set(a, m - 1, d, 0, 0, 0)
            cal.timeInMillis
        } catch (e: Throwable) {
            null
        }
    }

    /** Medianoche UTC — lo que da `new Date('AAAA-MM-DD')` en el JS.
     *  Ver la nota larga de fechaAMs sobre por qué conviven las dos. */
    private fun aMedianocheUtc(a: Int, m: Int, d: Int): Long? {
        return try {
            val cal = Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC"))
            cal.clear()
            cal.set(a, m - 1, d, 0, 0, 0)
            cal.timeInMillis
        } catch (e: Throwable) {
            null
        }
    }

    /** 'YYYY-MM-DD' de una marca de tiempo, en hora local. */
    fun aIso(ms: Long): String {
        val cal = Calendar.getInstance()
        cal.timeInMillis = ms
        return String.format(
            Locale.US, "%04d-%02d-%02d",
            cal.get(Calendar.YEAR), cal.get(Calendar.MONTH) + 1, cal.get(Calendar.DAY_OF_MONTH)
        )
    }
}
