package mx.controla.convau

import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * TarjetaBanco — la tarjeta «Del banco» de la ficha (v536, Gala.TARJETA_DEL_BANCO)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Angel (4-dic, con la foto de la caja «Del Bluebird»): «esa información no sé
 * si se guarde ya que no hay un apartado en la ficha donde muestre esa
 * información, si tiene campaña etc.» y «si le añado más apartados a la ficha
 * del cliente se va a saturar».
 *
 * UNA TARJETA EN LUGAR DE DOS. La caja del Bluebird (debajo de la tarjeta del
 * número) salía solo los 15 minutos de la lectura y lo leído no se volvía a ver;
 * «Del banco» salía mucho más abajo, sin la campaña ni las demás cifras. Ahora
 * es una sola, donde salía la caja, y siempre:
 *   · Durante la lectura de este cliente, la caja del Bluebird como estaba
 *     (FichaLecturaGala), con el último abono abajo si lo hay.
 *   · Fuera de ella, lo GUARDADO en el cliente (de() aquí): el requerido, el
 *     sugerido y los días en columnas (lo que era «Del banco», que ya no sale
 *     abajo), las demás cifras que leyó el Bluebird (`cifrasPax`, solo si son de
 *     esas mismas cifras: misma fecha y mismo requerido), la campaña
 *     (`campanaPax`) con su fecha si no es la de las cifras, de cuándo son los
 *     días, el último abono y el aviso de cifras viejas.
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba TarjetaBancoTest. Ningún texto sale
 * vacío (CLAUDE.md §8): lo que no hay va en null y la vista lo oculta.
 */
object TarjetaBanco {

    const val TITULO = "Del banco"

    /** En ámbar, con campaña de una semana o más (y cifras recientes, o sin cifras). */
    const val CAMPANA_VIEJA = "La campaña ya tiene una semana o más: revísala en la PAX."

    data class Tarjeta(
        /** «Del banco · 4 dic · hoy» (el rótulo va en mayúsculas por su estilo). */
        val rotulo: String,
        /** (valor, rótulo) en columnas, como en «Del banco»: requerido, sugerido y días. */
        val cifras: List<Pair<String, String>>,
        /** «Atraso $948 · Moratorios $23», «Liquidar $12,461 · Pago semanal $368»: tres datos por renglón como mucho. */
        val renglones: List<String>,
        /** Los renglones de cada plan guardado, o uno solo con «Sin campaña…»; vacía sin campaña guardada. */
        val campana: List<List<String>>,
        /** «Campaña leída el 3 dic · hace 9 días» cuando su fecha no es la del rótulo. */
        val campanaFecha: String?,
        /** De cuándo son los días o que se calcularon (FichaConsulta.Banco.notaDias). */
        val nota: String?,
        /** El último abono o FichaConsulta.SIN_ABONO; null sin Gala.ULTIMO_ABONO. */
        val abono: String?,
        /** En ámbar: cifras o campaña de una semana o más. */
        val aviso: String?,
    )

    /** Como FichaConsulta: Firebase da Long, Double o texto («1250», «$1,250»). */
    private fun numero(v: Any?): Long? = when (v) {
        is Number -> v.toDouble().takeIf { !it.isNaN() && !it.isInfinite() }?.let { Math.round(it) }
        is String -> v.replace(Regex("[^0-9.]"), "").toDoubleOrNull()?.let { Math.round(it) }
        else -> null
    }

    /** «2026-11-13», a mano (CLAUDE.md §7), de una fecha (día, mes 0-11, año). */
    private fun iso(f: Triple<Int, Int, Int>): String =
        f.third.toString() + "-" + (f.second + 1).toString().padStart(2, '0') + "-" + f.first.toString().padStart(2, '0')

    /**
     * Lo guardado en el cliente para la tarjeta, o null si no tiene nada del banco: ni cifras, ni
     * abono (con `conAbono`), ni campaña guardada. `conAbono`: Gala.ULTIMO_ABONO; `conEdad`:
     * Gala.CIFRAS_EN_RENGLON (de hace cuántos días y el aviso en ámbar), como en «Del banco».
     */
    fun de(c: Map<String, Any?>, ahoraMs: Long, zona: TimeZone, conAbono: Boolean, conEdad: Boolean): Tarjeta? {
        val b = FichaConsulta.banco(c, if (conAbono) ahoraMs else null, zona)
        val cp = c[LecturaPax.CAMPANA_PAX]
        val planes = LecturaPax.planesGuardados(cp)
        val campana: List<List<String>> = when {
            planes.isNotEmpty() -> planes.map { LecturaPax.campana(it, null) }
            LecturaPax.sinCampanaGuardada(cp) -> listOf(listOf(LecturaPax.SIN_CAMPANA))
            else -> emptyList()
        }
        if (b == null && campana.isEmpty()) return null

        val conCifras = b != null && b.cifras.isNotEmpty()
        val fCifras = FichaConsulta.fechaCifras(c)
        val fCampana = if (campana.isEmpty()) null else FichaConsulta.fechaValida((cp as? Map<*, *>)?.get("f"))
        // El rótulo lleva la fecha de las cifras; sin cifras, la de la campaña.
        val fRotulo = if (conCifras || campana.isEmpty()) fCifras else fCampana
        fun conEdadDe(f: Triple<Int, Int, Int>) =
            FichaConsulta.fechaConEdad(FichaConsulta.fechaCorta(f), if (conEdad) FichaConsulta.edadDe(f, ahoraMs, zona) else null)
        val rotulo = TITULO + " · " + (fRotulo?.let { conEdadDe(it) } ?: "sin fecha")
        val campanaFecha = if (fCampana == null || fCampana == fRotulo) null else
            (if (planes.isNotEmpty()) "Campaña leída el " else "Leído el ") + conEdadDe(fCampana)

        val aviso = if (!conEdad) null else {
            val deCifras = if (b != null) FichaConsulta.avisoCifras(fCifras?.let { FichaConsulta.edadDe(it, ahoraMs, zona) }) else null
            deCifras ?: if (fCampana != null && FichaConsulta.edadDe(fCampana, ahoraMs, zona) >= FichaConsulta.CIFRAS_VIEJAS_DIAS) CAMPANA_VIEJA else null
        }
        return Tarjeta(
            rotulo = rotulo,
            cifras = b?.cifras ?: emptyList(),
            renglones = if (conCifras) renglones(c, fCifras) else emptyList(),
            campana = campana,
            campanaFecha = campanaFecha,
            nota = b?.notaDias,
            abono = if (conAbono) b?.abono ?: FichaConsulta.SIN_ABONO else null,
            aviso = aviso,
        )
    }

    /**
     * Las demás cifras que leyó el Bluebird (`cifrasPax`), si son de las cifras que tiene el cliente:
     * leídas con la misma fecha y el mismo requerido. Si después llegaron otras (la carga del banco,
     * la hoja Mensaje u otra lectura sin estas), no se enseñan: serían de otro día.
     */
    fun renglones(c: Map<String, Any?>, fCifras: Triple<Int, Int, Int>?): List<String> {
        val m = c[LecturaPax.CIFRAS_PAX] as? Map<*, *> ?: return emptyList()
        if (fCifras == null || LecturaPax.iso(m["f"]) != iso(fCifras)) return emptyList()
        val r = numero(m["r"]) ?: return emptyList()
        if (r != numero(c["pagoRequerido"])) return emptyList()
        val cifras = LinkedHashMap<String, Long>()
        for (k in LecturaPax.EXTRAS) numero(m[k])?.let { cifras[k] = it }
        return LecturaPax.renglones(LecturaPax.Juntada(0L, cifras, emptyList(), emptyList(), null, ""))
    }

    /** El último abono para debajo de la caja del Bluebird, solo si lo hay (durante la lectura). */
    fun abonoEnLectura(c: Map<String, Any?>, ahoraMs: Long, zona: TimeZone, conAbono: Boolean): String? =
        if (conAbono) FichaConsulta.ultimoAbono(c, ahoraMs, zona) else null
}
