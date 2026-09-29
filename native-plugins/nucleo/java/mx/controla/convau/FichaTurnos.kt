package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaTurnos — las reglas de la ficha directa, sin Android (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Con la ficha directa, al tocar un cliente en Hoy o en Cartera Kotlin
 * abre la ficha él mismo (FichaDirecta.kt) y ADEMÁS le avisa a JS, como
 * siempre. JS hace su openModal de siempre y, al terminar —a veces
 * 2,5 s después, esperando las fotos—, llama a mostrarCliente. Esa
 * llamada ya no puede abrir otra ficha encima: tiene que COMPLETAR la
 * que ya está abierta (fotos, pendientes y sus propios datos), o no
 * hacer nada si ya no viene al caso.
 *
 * ═══ EL TURNO: CÓMO SE SABE A QUÉ TOQUE CONTESTA JS ═══
 * Cada ficha que abre Kotlin lleva un número de turno que viaja en el
 * aviso verFichaCliente, entra a openModal y regresa en datosFicha.
 * Sin él habría que adivinar por el cliente y el reloj, y JS se salta
 * pedidos a propósito (el doble toque de 600 ms, el turno de las
 * fotos): un pedido perdido dejaría una «ficha pendiente» que se
 * comería el siguiente pedido legítimo de ese cliente —desde la
 * campana, por ejemplo— y la ficha no abriría.
 *
 * Con el turno la regla es exacta:
 *   · sin turno (0)                  → el camino de siempre (lo abrió
 *                                      otra cosa: la campana, un aviso);
 *   · turno anterior al último        → se ignora: el gestor ya tocó otro;
 *   · el último, con la hoja viva     → se completa en sitio;
 *   · el último, con la hoja cerrada  → se ignora: el gestor ya la vio y
 *                                      la cerró; reabrirla sería una
 *                                      ficha que vuelve sola;
 *   · un turno que Kotlin no dio, u otro cliente con el mismo turno
 *                                    → el camino de siempre (no debería
 *                                      pasar; si pasa, manda JS).
 *
 * Kotlin puro: lo prueba FichaTurnosTest en el CI y lo transcribe
 * herramientas/espejo-ficha.mjs, que lo corre contra el openModal real.
 */
class FichaTurnos {

    enum class AlLlegar { COMPLETAR, IGNORAR_VIEJO, IGNORAR_CERRADA, CAMINO_DE_SIEMPRE }

    /** El turno de la última ficha que abrió Kotlin. 0 = ninguna en este arranque. */
    var turno: Long = 0L
        private set

    /** El cliente de esa ficha. */
    var clave: String = ""
        private set

    private var abiertaMs: Long = Long.MIN_VALUE

    /**
     * El mismo cliente otra vez, con su hoja todavía viva y a menos de
     * DOBLE_TOQUE_MS: es un doble toque. No se abre otra (parpadearía y
     * perdería la pestaña); se repite el turno de la que ya está.
     */
    fun esDobleToque(clave: String, hojaViva: Boolean, ahoraMs: Long): Boolean =
        hojaViva && clave == this.clave && abiertaMs != Long.MIN_VALUE && ahoraMs - abiertaMs < DOBLE_TOQUE_MS

    /** Kotlin acaba de abrir la ficha de `clave`. Devuelve su turno. */
    fun abierta(clave: String, ahoraMs: Long): Long {
        turno += 1
        this.clave = clave
        abiertaMs = ahoraMs
        return turno
    }

    /** Llega el mostrarCliente de JS con su turno (0 si no trae). */
    fun alLlegarDeJs(turnoJs: Long, claveJs: String, hojaViva: Boolean): AlLlegar = when {
        turnoJs <= 0L -> AlLlegar.CAMINO_DE_SIEMPRE
        turnoJs < turno -> AlLlegar.IGNORAR_VIEJO
        turnoJs > turno || claveJs != clave -> AlLlegar.CAMINO_DE_SIEMPRE
        !hojaViva -> AlLlegar.IGNORAR_CERRADA
        else -> AlLlegar.COMPLETAR
    }

    companion object {
        /** El mismo candado que ShellNav.puedeLanzar. */
        const val DOBLE_TOQUE_MS = 800L

        /**
         * La compuerta: null = abierta. Solo con el espejo de la ficha
         * encendido y si en ESTE arranque ya confirmó al menos una
         * comparación idéntica, sin ninguna diferencia confirmada y sin
         * errores. Un "idéntico" de ayer no dice nada de la cartera de
         * hoy; una sola diferencia la cierra hasta reiniciar la app.
         */
        fun compuerta(interruptor: Boolean, espejoActivo: Boolean, identicas: Int, difieren: Int, errores: Int): String? = when {
            !interruptor -> "interruptor apagado (FICHA_DIRECTA)"
            !espejoActivo -> "espejo de la ficha apagado"
            difieren > 0 -> "el espejo encontró una diferencia en esta sesión"
            errores > 0 -> "el espejo tuvo un error en esta sesión"
            identicas == 0 -> "el espejo aún no confirma ninguna ficha en esta sesión"
            else -> null
        }
    }
}
