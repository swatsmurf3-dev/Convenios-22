package mx.controla.convau

import mx.controla.convau.RecorridoPax.Fin
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * RevisionCampanas — la vuelta del celular: un cliente a la vez (v543, Gala.REVISAR_CAMPANAS)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (4-dic): «Hazlo automático». Paso 2 de PLAN-GALA.md §67. En la hoja
 * «Campañas» toca «Revisar los 18 que faltan» y el celular (RevisionCampanasCelular)
 * le manda al Bluebird un cliente a la vez por `lecturaPax/revisar`; el Bluebird lo
 * abre en la PAX hasta la oferta y contesta en `lecturaPax/revisado` (RecorridoPax).
 * Aquí se decide todo lo de la vuelta, sin Android:
 *
 *  · QUIÉNES ENTRAN y en qué orden: los de la zona sin revisar hoy, en el orden de la
 *    lista (vencidos primero); los que la PAX no dejaba abrir, al final (CampanasZona).
 *  · CUÁNDO SE MANDA EL SIGUIENTE: en cuanto contesta el anterior, con MIN_POR_CLIENTE_MS
 *    entre uno y otro como mínimo (v545; la v543 iba a 30 s, al paso de una persona).
 *  · QUÉ PASA CON CADA RESPUESTA: un «bloqueado» ya lo reintentó el Bluebird ahí mismo
 *    (v545, RecorridoPax.REINTENTOS_BLOQUEO); si ya lo estaba en otra vuelta de hoy, «La PAX
 *    no deja cobrarle hoy». Con BLOQUEADOS_AL_FINAL (la v543) también se vuelve a mandar al
 *    final de la vuelta, una vez. Un «detenido» detiene la vuelta; sin respuesta en
 *    SIN_RESPUESTA_MS, se detiene.
 *  · LO QUE QUEDA DEL DÍA (GalaEstado, solo ese día): lo que no cabe en el cliente, para
 *    «No se pudo revisar». La oferta y «sin campaña» se guardan en el cliente, como hoy
 *    (GuardarLectura); con_plan, no_portafolio, no_encontrado y (v546) sin_oferta cuentan como
 *    revisados.
 *  · LOS TEXTOS del renglón de la revisión y de la ficha mientras revisa.
 *
 * v552 · LO QUE PIDIÓ ANGEL (9-dic): «si sale un anuncio que diga que el cliente ya no forma parte de mi
 * cartera necesito que lo borre mi app, ya que no sería cliente mío ya» y «si su atraso es 0 que no vaya
 * hasta planes». Con «no pertenece a tu portafolio» el celular lo borra de la cartera, con lo mismo que
 * «Eliminar cliente» (BORRAR_NO_PORTAFOLIO, AccionesFicha.borrarCliente): queda «borrado», o
 * «no_portafolio» con por qué no se pudo. Con «Atraso $0» (Fin.AL_CORRIENTE) se guardan en el cliente las
 * cifras de Pago sugerido, como la oferta; los dos cuentan como revisados.
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba RevisionCampanasTest. Ningún texto sale vacío
 * (CLAUDE.md §8).
 */
object RevisionCampanas {

    /**
     * Entre un cliente y el siguiente, como mínimo (de un pedido al otro). v545 (Angel, 4-dic: «Que sea mucho
     * menos tiempo en la búsqueda entre cliente y cliente»): era 30 s; en la grabación de la v543 el Bluebird
     * acabó uno sin planes en unos 13 s (el que no se encontró, en 2 s) y el resto esperaba en «Búsqueda de
     * clientes». Ahora el siguiente sale en cuanto contesta; los 3 s solo cuentan si contesta en menos.
     */
    const val MIN_POR_CLIENTE_MS = 3_000L

    /**
     * v545 · false: un «bloqueado» no se vuelve a mandar al final de la vuelta; ya lo reintentó el Bluebird ahí
     * mismo (RecorridoPax.REINTENTOS_BLOQUEO, Angel: «que reintente unas 4 veces»). true = la v543: también
     * al final, una vez.
     */
    const val BLOQUEADOS_AL_FINAL = false

    /** Sin respuesta del Bluebird en esto, la vuelta se detiene. */
    const val SIN_RESPUESTA_MS = 120_000L

    /** Lo que se le dice al guardar el resultado de un cliente cuya lectura no se pudo guardar en él. */
    const val NO_GUARDO = "no_guardo"

    /**
     * v552 · Interruptor (Angel, 9-dic: «necesito que lo borre mi app, ya que no sería cliente mío ya»): true = con
     * «no pertenece a tu portafolio» el celular borra al cliente de la cartera, como «Eliminar cliente». false = la
     * v551: queda en «No se pudo revisar» con lo que dijo la PAX.
     */
    const val BORRAR_NO_PORTAFOLIO = true

    /** v552 · El que se borró de la cartera porque la PAX dijo que no pertenece a tu portafolio. */
    const val BORRADO = "borrado"

    /**
     * Los que cuentan como revisados hoy aunque no traigan campaña guardada en el cliente. v546: también «sin
     * oferta» (la PAX no calculó su oferta: en la grabación del 4-dic salió las 4 veces que se le pidió). v552:
     * «al corriente» (no se abrieron sus planes) y el que se borró. v556: «sin oferta» también es el aviso de la PAX
     * que no dejó ver sus planes (RecorridoPax.AVISO_PAX, con 1 o más planes): su línea dice lo que dijo.
     */
    private val CUENTAN = setOf(
        Fin.CON_PLAN.clave, Fin.NO_PORTAFOLIO.clave, Fin.NO_ENCONTRADO.clave, Fin.SIN_OFERTA.clave, Fin.AL_CORRIENTE.clave, BORRADO,
    )

    /** Lo que quedó de un cliente hoy: cómo terminó (Fin.clave o NO_GUARDO), si salió «Campaña especial» y qué se le dice. */
    data class Resultado(val clave: String, val esp: Boolean, val m: String, val ms: Long)

    /** Un cliente de la vuelta: su id, su nombre como se enseña y los 16 dígitos de su número de cliente. */
    data class Item(val clienteId: String, val nombre: String, val digitos: String)

    // ── Lo que queda del día ─────────────────────────────────────────

    /** clienteId → Resultado, del texto guardado (GalaEstado). Un texto roto da un mapa vacío. */
    fun leer(guardado: String?): Map<String, Resultado> {
        val o = JsonJs.parseONulo(guardado) as? Map<*, *> ?: return emptyMap()
        val out = LinkedHashMap<String, Resultado>()
        for ((k, v) in o) {
            val id = (k as? String)?.takeIf { it.isNotBlank() } ?: continue
            val m = v as? Map<*, *> ?: continue
            val clave = (m["f"] as? String)?.takeIf { it == NO_GUARDO || it == BORRADO || RecorridoPax.fin(it) != null } ?: continue
            val texto = (m["m"] as? String)?.trim()?.takeIf { it.isNotEmpty() } ?: continue
            out[id] = Resultado(clave, m["e"] == true, texto, (m["t"] as? Number)?.toLong() ?: 0L)
        }
        return out
    }

    /** El texto nuevo con el resultado de este cliente (el último gana). */
    fun anotar(guardado: String?, clienteId: String, r: Resultado): String {
        val todos = LinkedHashMap(leer(guardado))
        if (clienteId.isNotBlank()) {
            todos.remove(clienteId)
            todos[clienteId] = r
        }
        val o = LinkedHashMap<String, Any?>()
        for ((id, x) in todos) o[id] = linkedMapOf("f" to x.clave, "e" to x.esp, "m" to x.m, "t" to x.ms.toDouble())
        return JsonJs.stringify(o)
    }

    /**
     * ¿Cuenta como revisado hoy sin campaña en el cliente? (ya tiene plan, no es de su portafolio, no lo encontró, sin
     * oferta y, v552, al corriente o borrado).
     */
    fun cuenta(r: Resultado?): Boolean = r != null && r.clave in CUENTAN

    /** v552 · ¿Su renglón abre la ficha? El que se borró de la cartera ya no tiene ficha. */
    fun sePuedeAbrir(r: Resultado?): Boolean = r?.clave != BORRADO

    /** ¿La PAX no dejaba abrirlo? (va al final de la vuelta). */
    fun bloqueado(r: Resultado?): Boolean = r?.clave == Fin.BLOQUEADO.clave

    /** Los 16 dígitos de su número de cliente, o null (no entra a la vuelta). */
    fun numero(cli: ClientesGala.Cli): String? = TecladoPax.digitos(cli.numCliente?.toString()).takeIf { it.length == 16 }

    /** Por qué no entra a la vuelta (sin número o con uno que no es de 16 dígitos), o null si entra. */
    fun sinNumero(cli: ClientesGala.Cli): String? {
        val d = TecladoPax.digitos(cli.numCliente?.toString())
        return when {
            d.isEmpty() -> SIN_NUMERO
            d.length != 16 -> NUMERO_RARO
            else -> null
        }
    }

    /**
     * Lo que queda con la respuesta del Bluebird. `noGuardo`: por qué no se pudo guardar en el cliente
     * lo que leyó (null = se guardó o no hacía falta). Un «bloqueado» que ya lo estaba hoy (otra vuelta o
     * el reintento de esta) dice «La PAX no deja cobrarle hoy». Un «detenido» lleva el paso en que iba.
     */
    fun resultado(r: RecorridoPax.Respuesta, previo: Resultado?, yaReintentado: Boolean, noGuardo: String?, ahoraMs: Long): Resultado {
        if (noGuardo != null) return Resultado(NO_GUARDO, r.esp, noGuardo.trim().ifEmpty { NO_SE_GUARDO }, ahoraMs)
        val m = when {
            r.fin == Fin.BLOQUEADO && (yaReintentado || bloqueado(previo)) -> NO_DEJA_HOY
            r.fin == Fin.DETENIDO -> conPaso(r.m, r.paso)
            else -> r.m
        }
        return Resultado(r.fin.clave, r.esp, m.trim().ifEmpty { RecorridoPax.textoFin(r.fin, r.esp) }, ahoraMs)
    }

    /** ¿Lo que leyó el Bluebird se guarda en el cliente? La oferta, «sin campaña» y (v552) las cifras de «al corriente». */
    fun seGuarda(fin: Fin): Boolean = fin == Fin.OFERTA || fin == Fin.SIN_PLANES || fin == Fin.AL_CORRIENTE

    /**
     * ¿Llegó al celular lo que dice la respuesta? La oferta, con sus planes; «sin campaña», con su
     * pantalla; v552: «al corriente», con Pago sugerido. Firebase entrega en orden lo que escribe el
     * Bluebird: las pantallas llegan antes que la respuesta. Lo demás no trae nada que guardar.
     */
    fun llego(fin: Fin, j: LecturaPax.Juntada?): Boolean = when (fin) {
        Fin.OFERTA -> j != null && j.planes.isNotEmpty()
        Fin.SIN_PLANES -> j != null && LecturaPax.Pantalla.SIN_PLANES in j.pantallas
        Fin.AL_CORRIENTE -> j != null && LecturaPax.Pantalla.SUGERIDO in j.pantallas
        else -> true
    }

    /** v552 · ¿Se borra de la cartera? (la PAX dijo que no pertenece a tu portafolio, con BORRAR_NO_PORTAFOLIO). */
    fun aBorrar(r: Resultado): Boolean = BORRAR_NO_PORTAFOLIO && r.clave == Fin.NO_PORTAFOLIO.clave

    /** v552 · Se borró de la cartera (la escritura salió: con la persistencia en disco llega aunque no haya señal). */
    fun borrado(r: Resultado): Resultado = Resultado(BORRADO, r.esp, LO_BORRE, r.ms)

    /** v552 · No se pudo borrar (no salió la escritura o Firebase la rechazó): sigue «no pertenece», con el motivo. */
    fun noBorrado(r: Resultado, motivo: String?, ahoraMs: Long): Resultado = Resultado(Fin.NO_PORTAFOLIO.clave, r.esp, noLoBorre(motivo), ahoraMs)

    /**
     * Lo juntado sin el nombre que dice cada plan («El mejor plan para …»): de quién es lo dice su C.U.
     * (el Bluebird tocó el resultado con su C.U., RecorridoPax), y el nombre de la oferta no hace falta
     * (PLAN-GALA §67). Así no se pierde un plan porque el banco escribe el nombre distinto.
     */
    fun deSuCU(j: LecturaPax.Juntada): LecturaPax.Juntada = j.copy(planes = j.planes.map { it.copy(para = null) })

    /** El mensaje de un «detenido» con el paso en que iba, si no lo dice ya. */
    fun conPaso(m: String, paso: String): String {
        val base = m.trim().ifEmpty { RecorridoPax.textoFin(Fin.DETENIDO, false) }
        val p = paso.trim()
        if (p.isEmpty() || p == RecorridoPax.SIN_PASO || p == RecorridoPax.ANTES || base.contains("paso «")) return base
        return "$base Iba en el paso «$p»."
    }

    /** La línea de un cliente en «No se pudo revisar» (sin el punto final, como las demás de la hoja). */
    fun detalle(r: Resultado): String {
        val t = when (r.clave) {
            Fin.OFERTA.clave -> LEIDA_SIN_GUARDAR
            Fin.SIN_PLANES.clave -> SIN_PLANES_SIN_GUARDAR
            else -> r.m
        }
        return t.trim().removeSuffix(".").trim().ifEmpty { RecorridoPax.textoFin(Fin.DETENIDO, false).removeSuffix(".") }
    }

    // ── La vuelta ────────────────────────────────────────────────────

    /** Cómo va la vuelta de una zona (en el celular, mientras viva la app). */
    data class Vuelta(
        val zonaKey: String,
        /** Los que faltan por mandar, en orden. */
        val cola: List<Item>,
        /** El que se mandó y todavía no contesta. */
        val actual: Item? = null,
        val pedidoId: String? = null,
        /** Cuándo se mandó el actual y el último (reloj del celular). */
        val mandadoMs: Long = 0L,
        val ultimoMandadoMs: Long = 0L,
        /** Los que ya contestaron. */
        val hechos: Int = 0,
        /** Cuántos entran (crece con cada reintento). */
        val total: Int = cola.size,
        /** Los que ya se mandaron otra vez en esta vuelta. */
        val reintentados: Set<String> = emptySet(),
        /** Por qué se detuvo (null: sigue o terminó). */
        val detenida: String? = null,
        val terminada: Boolean = cola.isEmpty(),
    ) {
        val sigue: Boolean get() = detenida == null && !terminada
    }

    fun empezar(zonaKey: String, items: List<Item>): Vuelta {
        val vistos = HashSet<String>()
        return Vuelta(zonaKey, items.filter { it.digitos.length == 16 && vistos.add(it.clienteId) })
    }

    /** El que sigue, si toca mandar uno (ninguno esperando respuesta y la vuelta sigue). */
    fun siguiente(v: Vuelta): Item? = if (v.sigue && v.actual == null) v.cola.firstOrNull() else null

    /** Desde cuándo se puede mandar el siguiente (MIN_POR_CLIENTE_MS después del último). */
    fun cuandoMandar(v: Vuelta): Long = if (v.ultimoMandadoMs == 0L) 0L else v.ultimoMandadoMs + MIN_POR_CLIENTE_MS

    /** Se mandó el siguiente con este pedido. */
    fun mandado(v: Vuelta, pedidoId: String, ahoraMs: Long): Vuelta {
        val item = siguiente(v) ?: return v
        return v.copy(cola = v.cola.drop(1), actual = item, pedidoId = pedidoId, mandadoMs = ahoraMs, ultimoMandadoMs = ahoraMs)
    }

    /** ¿Se mandó el actual otra vez en esta vuelta? (para resultado()). */
    fun yaReintentado(v: Vuelta): Boolean = v.actual?.clienteId?.let { it in v.reintentados } == true

    /**
     * Contestó el actual con este resultado. Con BLOQUEADOS_AL_FINAL, un «bloqueado» que no lo estaba se vuelve
     * a mandar al final (una vez); un «detenido» detiene la vuelta; sin nadie más, termina.
     */
    fun respondido(v: Vuelta, r: Resultado): Vuelta {
        val item = v.actual ?: return v
        var cola = v.cola
        var total = v.total
        var reintentados = v.reintentados
        if (BLOQUEADOS_AL_FINAL && r.clave == Fin.BLOQUEADO.clave && r.m != NO_DEJA_HOY && item.clienteId !in v.reintentados) {
            cola = cola + item
            total++
            reintentados = reintentados + item.clienteId
        }
        val detenida = if (r.clave == Fin.DETENIDO.clave) r.m else null
        return v.copy(
            cola = cola, actual = null, pedidoId = null, hechos = v.hechos + 1, total = total,
            reintentados = reintentados, detenida = detenida, terminada = detenida == null && cola.isEmpty(),
        )
    }

    /** ¿El actual ya tardó más de SIN_RESPUESTA_MS? */
    fun sinRespuesta(v: Vuelta, ahoraMs: Long): Boolean = v.sigue && v.actual != null && ahoraMs - v.mandadoMs >= SIN_RESPUESTA_MS

    /** Se detiene (el gestor, el celular o sin respuesta): el actual queda sin revisar. */
    fun detener(v: Vuelta, motivo: String): Vuelta =
        v.copy(actual = null, pedidoId = null, detenida = motivo.trim().ifEmpty { DETENIDA_POR_TI })

    // ── Los textos ───────────────────────────────────────────────────

    const val DETENER = "Detener"
    const val SEGUIR = "Seguir"
    const val SIN_NUMERO = "Sin número de cliente"
    const val NUMERO_RARO = "Su número de cliente no tiene 16 dígitos"
    const val NO_DEJA_HOY = "La PAX no deja cobrarle hoy."
    const val NO_SE_GUARDO = "No se pudo guardar en el cliente lo que leyó el Bluebird."
    const val NO_LLEGO = "No llegó al celular lo que leyó el Bluebird de este cliente."
    const val LEIDA_SIN_GUARDAR = "Leí su oferta, pero no quedó guardada en el cliente"
    const val SIN_PLANES_SIN_GUARDAR = "Leí que no tiene planes, pero no quedó guardado en el cliente"
    const val DETENIDA_POR_TI = "Detuviste la revisión."
    const val AYUDA = "Antes de tocar «Revisar», deja abierta «Búsqueda de clientes» en la PAX del Bluebird."

    /** v552 · Su línea en «No se pudo revisar» cuando se borró. */
    const val LO_BORRE = "La PAX dice que no pertenece a tu portafolio: lo borré de tu cartera."

    /** v552 · No se pudo borrar: lo que dijo la PAX y por qué no (sin motivo, solo que no se pudo). */
    fun noLoBorre(motivo: String?): String {
        val m = motivo?.trim()?.removeSuffix(".")?.trim()?.takeIf { it.isNotEmpty() }
        return "La PAX dice que no pertenece a tu portafolio. No lo pude borrar de tu cartera" + (if (m != null) ": $m." else ".")
    }

    /** No se pudo escribir el pedido (sin sesión nativa, Firebase lo rechazó…): dice qué se sabe. */
    fun noSeMando(motivo: String?): String {
        val m = motivo?.trim()?.removeSuffix(".")?.trim()?.takeIf { it.isNotEmpty() } ?: return "No le pude mandar el cliente al Bluebird."
        return "No le pude mandar el cliente al Bluebird: $m."
    }

    /** «Revisar los 18 que faltan». */
    fun boton(faltan: Int): String = if (faltan == 1) "Revisar el que falta" else "Revisar los " + ClientesGala.miles(faltan) + " que faltan"

    /** El número del que va (o del que sigue) en la vuelta, «7». */
    private fun va(v: Vuelta): Int = minOf(v.hechos + 1, maxOf(v.total, 1))

    /** «Revisando 7 de 18 · ANA LOPEZ». */
    fun revisando(v: Vuelta): String {
        val quien = (v.actual ?: v.cola.firstOrNull())?.nombre?.trim()?.takeIf { it.isNotEmpty() }
        val base = "Revisando " + ClientesGala.miles(va(v)) + " de " + ClientesGala.miles(v.total)
        return if (quien == null) base else "$base · $quien"
    }

    /** Lo que dice el renglón cuando se detuvo. */
    fun detenidaTexto(v: Vuelta): String = "La revisión se detuvo. " + (v.detenida?.trim()?.takeIf { it.isNotEmpty() } ?: DETENIDA_POR_TI)

    /**
     * La hoja de otra zona mientras revisa (con «Detener»). v547: si la vuelta es la de todos los clientes, lo
     * dice; desde la hoja de todos, la vuelta de una zona es «una zona».
     */
    fun otraZona(v: Vuelta, desdeTodos: Boolean = false): String {
        val cuenta = " (" + ClientesGala.miles(va(v)) + " de " + ClientesGala.miles(v.total) + ")."
        return when {
            v.zonaKey == CampanasZona.TODOS -> "El Bluebird está revisando a todos los clientes$cuenta"
            desdeTodos -> "El Bluebird está revisando una zona$cuenta"
            else -> "El Bluebird está revisando otra zona$cuenta"
        }
    }

    /** La ficha mientras revisa: «Mandar a la PAX» y «Leer de la PAX» no empiezan otra lectura. */
    fun ocupada(v: Vuelta): String =
        "El Bluebird está revisando campañas (" + ClientesGala.miles(va(v)) + " de " + ClientesGala.miles(v.total) +
            "): detén la revisión en la hoja «Campañas»."

    /** «El Bluebird no contestó en 2 min con ANA LOPEZ (lo último que supe de él: 09:12)». */
    fun noContesto(nombre: String, lectorMs: Long?, zona: TimeZone): String {
        val quien = nombre.trim().ifEmpty { "este cliente" }
        val cuando = lectorMs?.takeIf { it > 0L }?.let { "lo último que supe de él: " + LecturaPax.hora(it, zona) } ?: "no ha dado señales"
        return "El Bluebird no contestó en " + (SIN_RESPUESTA_MS / 60_000L) + " min con $quien ($cuando)."
    }

    /** Con un lector de antes de RecorridoPax.DESDE_VERSION (v544), en lugar del botón. */
    fun lectorViejo(build: String?): String {
        val b = build?.trim()?.takeIf { it.isNotEmpty() }
        return "Para que el Bluebird las revise solo, instálale el APK nuevo (" + (if (b != null) "tiene la $b" else "no dice qué versión tiene") + ")."
    }
}
