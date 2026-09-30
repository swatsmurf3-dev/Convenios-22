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
 *   · sin cuotaSemanal → _aviso(…)         → Aviso SIN_CUOTA (v421), sin escribir
 *   · update() lanza (NaN, un hueco…)      → «Error al guardar»
 *   · update() cumple                       → «¡$X cobrado a Nombre!» (o «¡$X cobrado!» sin nombre)
 *
 * Los textos son los de syncBadge, letra por letra. En la pantalla nativa
 * syncBadge no se ve (es una insignia del HTML, debajo de Hoy): con el
 * cobro de JS el gestor no veía ni el «¡cobrado!» ni el «Error al
 * guardar». Kotlin los enseña en una barra sobre la pantalla visible.
 *
 * FALLOS DE JS QUE SE REPRODUCÍAN TAL CUAL: corregidos en la v421, igual
 * en cobroRapido (index.html) y aquí.
 *  · Sin cuotaSemanal el monto era undefined, Firebase rechazaba el update
 *    y salía «Error al guardar» (CAMBIOS-v417). Ahora no se intenta y se
 *    dice la causa (SIN_CUOTA). Desde Hoy casi no se llega: la ruta no
 *    trae botón de cobrar.
 *  · Un cliente sin nombre de texto: el cobro SÍ se guardaba y el aviso
 *    decía «Error al guardar» (el catch atrapaba el TypeError de split).
 *    Ahora se usa su texto.
 *  · Un nombre que empieza con espacio daba «¡$304 cobrado a !»: se recorta.
 *
 * Kotlin puro: lo prueban CobroRapidoTest y herramientas/espejo-cobro-rapido.mjs,
 * que lo compara contra el cobroRapido REAL de index.html con un Firebase simulado.
 */
object CobroRapido {

    const val YA_LIQUIDO = "Ya liquidó todos sus pagos."
    /** v421: el _aviso de cobroRapido para un cliente sin cuotaSemanal. */
    const val SIN_CUOTA = "No se registró: no tiene cuota semanal guardada. Registra el cobro desde su ficha, con el monto."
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
        // v421: `c.cuotaSemanal==null` (en el mapa de Android, la clave falta).
        if (c["cuotaSemanal"] == null) return Paso.Aviso(SIN_CUOTA)
        return when (val r = Escrituras.cobroRapido(k, c, ahoraMs, zona)) {
            is Escrituras.Resultado.Actualiza -> Paso.Escribir(r.ruta, r.valor, avisoCobrado(c["cuotaSemanal"], c["nombre"]))
            is Escrituras.Resultado.Nada -> Paso.Rechazada(r.motivo)
            // cobroRapido no agrega hijos; si algún día lo hiciera, que decida JS.
            is Escrituras.Resultado.Agrega -> Paso.NoEsta
        }
    }

    /**
     * v421: `String(c.nombre??'').trim().split(' ')[0]` y
     * `` `¡${fmt(monto)} cobrado a ${pila}!` ``, o `` `¡${fmt(monto)} cobrado!` ``
     * si no queda nombre. Antes un nombre que no era texto hacía lanzar a
     * split (y el catch decía «Error al guardar» con el cobro hecho) y uno
     * con espacio al principio daba «cobrado a !».
     */
    fun avisoCobrado(monto: Any?, nombre: Any?): String {
        val pila = Escrituras.recortarJs(if (nombre == null) "" else Escrituras.textoJs(nombre)).substringBefore(' ')
        return if (pila.isEmpty()) "¡" + fmtJs(monto) + " cobrado!" else "¡" + fmtJs(monto) + " cobrado a " + pila + "!"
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
