package mx.controla.convau

import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * CobroRapido — el botón «Cobrar» de Hoy, resuelto en Kotlin (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Port de `window.cobroRapido(k)` (www/index.html) COMPLETO: no solo lo
 * que escribe (eso ya lo hace Escrituras.cobroRapido desde la v417) sino
 * lo que el gestor ve en cada rama:
 *
 *   · `if(!c) return;`                    → NoEsta (Kotlin se lo deja a JS)
 *   · `p>=c.numeroPagos` → _aviso(…)       → Aviso «Ya liquidó todos sus pagos.»
 *   · update() lanza (undefined, NaN…)     → «Error al guardar»
 *   · update() cumple                       → «¡$X cobrado a Nombre!»
 *   · update() cumple y `c.nombre.split` lanza (nombre que no es texto)
 *                                           → «Error al guardar», CON el cobro guardado
 *
 * Los textos son los de syncBadge, letra por letra. En la pantalla nativa
 * syncBadge no se ve (es una insignia del HTML, debajo de Hoy): con el
 * cobro de JS el gestor no veía ni el «¡cobrado!» ni el «Error al
 * guardar». Kotlin los enseña en una barra sobre la pantalla visible.
 *
 * FALLOS DE JS QUE SE REPRODUCEN TAL CUAL (anotados, sin corregir):
 *  · Un cliente de ruta sin cuotaSemanal (o cualquiera sin cuota): el
 *    monto es undefined, Firebase rechaza el update y sale «Error al
 *    guardar» (CAMBIOS-v417). Desde Hoy no se llega: la ruta no trae
 *    botón de cobrar.
 *  · Un cliente sin nombre de texto: el cobro SÍ se guarda y el aviso
 *    dice «Error al guardar» (el catch atrapa el TypeError de split).
 *  · Un nombre que empieza con espacio: «¡$304 cobrado a !».
 *
 * Kotlin puro: lo prueban CobroRapidoTest y herramientas/espejo-cobro-rapido.mjs,
 * que lo compara contra el cobroRapido REAL de index.html con un Firebase simulado.
 */
object CobroRapido {

    const val YA_LIQUIDO = "Ya liquidó todos sus pagos."
    const val REGISTRANDO = "Registrando…"
    const val ERROR_AL_GUARDAR = "Error al guardar"

    sealed class Paso {
        /** `DB[k]` no existe: JS no hace nada. Kotlin no lo decide: se lo pasa a JS. */
        object NoEsta : Paso()

        /** `_aviso('Ya liquidó todos sus pagos.')`, sin escribir. */
        data class Aviso(val texto: String) : Paso()

        /** Firebase rechazaría el update antes de tocar la red: «Error al guardar». */
        data class Rechazada(val motivo: String) : Paso()

        /**
         * Se escribe `valor` en `ruta` (update). Si Firebase confirma, el
         * aviso es `siConfirma`; si rechaza, «Error al guardar».
         */
        data class Escribir(val ruta: String, val valor: Map<String, Any?>, val siConfirma: String) : Paso()
    }

    /**
     * Lo que hace cobroRapido(k) con el cliente `antes` (el mapa crudo de
     * Firebase, o null si no está), a la hora `ahoraMs` en la zona `zona`.
     */
    fun decidir(k: String, antes: Map<*, *>?, ahoraMs: Long, zona: TimeZone): Paso {
        val c = antes ?: return Paso.NoEsta
        val p = if (HoyContrato.verdadero(c["pagosRealizados"])) c["pagosRealizados"] else 0L
        if (Escrituras.mayorOIgual(p, c["numeroPagos"])) return Paso.Aviso(YA_LIQUIDO)
        return when (val r = Escrituras.cobroRapido(k, c, ahoraMs, zona)) {
            is Escrituras.Resultado.Actualiza -> Paso.Escribir(r.ruta, r.valor, avisoCobrado(c["cuotaSemanal"], c["nombre"]))
            is Escrituras.Resultado.Nada -> Paso.Rechazada(r.motivo)
            // cobroRapido no agrega hijos; si algún día lo hiciera, que decida JS.
            is Escrituras.Resultado.Agrega -> Paso.NoEsta
        }
    }

    /**
     * `` `¡${fmt(monto)} cobrado a ${c.nombre.split(' ')[0]}!` ``. Un nombre
     * que no es texto hace lanzar a split: el catch dice «Error al guardar».
     */
    fun avisoCobrado(monto: Any?, nombre: Any?): String {
        if (nombre !is String) return ERROR_AL_GUARDAR
        return "¡" + fmtJs(monto) + " cobrado a " + nombre.substringBefore(' ') + "!"
    }

    /**
     * `fmt(n)` con lo que haya guardado: `Number(n||0)` y luego el formato
     * de HoyContrato.fmt. Lo que Number() no entiende es «$NaN», como en JS.
     */
    fun fmtJs(v: Any?): String {
        val d = CarteraContrato.numeroJs(CarteraContrato.oJs(v, 0L))
        if (d.isNaN()) return "\$NaN"
        return HoyContrato.fmt(d)
    }
}
