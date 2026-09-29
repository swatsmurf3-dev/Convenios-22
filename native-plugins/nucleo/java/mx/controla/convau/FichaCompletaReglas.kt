package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaCompletaReglas — cuándo Kotlin pone fotos y pendientes (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Las reglas de FichaCompleta.kt sin Android, para probarlas en el CI.
 *
 * Desde la v417 Kotlin abre la ficha al tocar el cliente y JS la
 * completa en sitio con fotos y pendientes. Desde la v418 Kotlin los
 * pone él mismo, y lo que JS habría puesto pasa a ser el ESPEJO: se
 * compara y no se repinta. Con dos compuertas, una por pieza:
 *
 *   · pendientes: su espejo ("fichaPendientes") ya confirmó al menos una
 *     ficha idéntica en ESTE arranque, sin diferencias ni errores;
 *   · fotos: lo mismo con el suyo ("fichaFotos").
 *
 * CUANDO LLEGA JS a una ficha que abrió Kotlin (decidir):
 *   · si Kotlin no puso las dos cosas → COMPLETAR_JS: como en la v417,
 *     JS repinta la hoja con lo suyo;
 *   · si los pendientes difieren → COMPLETAR_JS: la hoja se corrige ya
 *     con lo de JS (y el espejo cierra la compuerta para las siguientes);
 *   · si las fotos de Kotlin siguen en camino → ESPERAR_FOTOS: se decide
 *     cuando lleguen;
 *   · si Kotlin se quedó sin fotos (reloj o error) y JS sí trae →
 *     COMPLETAR_JS: mejor la foto de JS que ninguna;
 *   · si las dos se leyeron y difieren → COMPLETAR_JS;
 *   · todo lo demás → SOLO_ESPEJO: la hoja se queda como la dejó Kotlin.
 */
object FichaCompletaReglas {

    enum class Decision { SOLO_ESPEJO, COMPLETAR_JS, ESPERAR_FOTOS }

    /** null = abierta. El motivo, si no, para Ajustes → Permisos. */
    fun compuerta(interruptor: Boolean, espejoActivo: Boolean, identicas: Int, difieren: Int, errores: Int, que: String): String? = when {
        !interruptor -> "interruptor apagado (FOTOS_Y_PENDIENTES_DIRECTOS)"
        !espejoActivo -> "espejo de $que apagado"
        difieren > 0 -> "el espejo de $que encontró una diferencia en esta sesión"
        errores > 0 -> "el espejo de $que tuvo un error en esta sesión"
        identicas == 0 -> "el espejo de $que aún no confirma ninguna ficha en esta sesión"
        else -> null
    }

    /**
     * Las fotos de los dos lados, ya leídas: iguales, distintas o
     * imposibles de comparar (null: alguno agotó su reloj o falló).
     */
    fun fotosIguales(origenJs: String, personaJs: String, domicilioJs: String,
                     origenK: String, personaK: String, domicilioK: String): Boolean? {
        if (!FichaFotosMemoria.comparable(origenJs) || !FichaFotosMemoria.comparable(origenK)) return null
        return personaJs == personaK && domicilioJs == domicilioK
    }

    /** `origenK` null = las fotos de Kotlin todavía no llegan. Ver la cabecera. */
    fun decidir(
        pendientesPuestos: Boolean, fotosDirectas: Boolean, pendientesIguales: Boolean,
        origenK: String?, personaK: String, domicilioK: String,
        origenJs: String, personaJs: String, domicilioJs: String,
    ): Decision {
        if (!pendientesPuestos || !fotosDirectas) return Decision.COMPLETAR_JS
        if (!pendientesIguales) return Decision.COMPLETAR_JS
        if (origenK == null) return Decision.ESPERAR_FOTOS
        val iguales = fotosIguales(origenJs, personaJs, domicilioJs, origenK, personaK, domicilioK)
        return when {
            iguales == true -> Decision.SOLO_ESPEJO
            iguales == false -> Decision.COMPLETAR_JS
            // Sin comparar: si Kotlin se quedó sin fotos y JS las trae, las de JS.
            !FichaFotosMemoria.comparable(origenK) && (personaJs.isNotEmpty() || domicilioJs.isNotEmpty()) -> Decision.COMPLETAR_JS
            else -> Decision.SOLO_ESPEJO
        }
    }
}
