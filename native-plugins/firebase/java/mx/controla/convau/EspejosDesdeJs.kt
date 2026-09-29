package mx.controla.convau

import org.json.JSONObject
import org.json.JSONTokener

/**
 * EspejosDesdeJs — el reparto de los espejos que alimenta JS (v417).
 *
 * JS llama a FirebaseNativePlugin.espejo({nombre, entradaJson,
 * resultadoJson}) — desde window._espejoNativo() en index.html — con la
 * entrada con la que calculó algo y lo que le salió. Aquí se busca el
 * espejo por su nombre y se le pasa a Espejos.comparar() con la función
 * Kotlin que calcula lo mismo.
 *
 * Cada espejo nuevo agrega UNA entrada al `when` de abajo. Un nombre que
 * no está en la lista no es un error de la app: se anota en la traza y
 * se cuenta como «sin comparar», para que se vea en Ajustes → Permisos
 * que JS manda algo que este APK aún no sabe comparar.
 */
object EspejosDesdeJs {

    fun recibir(nombre: String, entradaJson: String, resultadoJson: String) {
        if (nombre.isBlank()) return
        val entrada = JSONTokener(entradaJson).nextValue() as? JSONObject ?: JSONObject()
        val deJs = JSONTokener(resultadoJson).nextValue()
        when (nombre) {
            // "ejemplo" -> Espejos.comparar(nombre, "Título en Permisos", deJs, confirmar = false) {
            //     MiCalculo.armar(entrada)
            // }

            // v418 · los avisos de compromisos (PendientesContrato.avisos).
            // JS manda {ahoraMs} y lo que pondría en debenExistir, desde
            // reprogramarAvisos. confirmar = true: los compromisos y la
            // cartera nativos pueden llegar tarde tras un cambio. Solo
            // informa (Permisos): quién programa los avisos lo decide
            // AvisosCompromisos con los datos nativos, como en la v417.
            "avisosCompromisos" -> {
                val ahoraMs = entrada.optLong("ahoraMs", 0L)
                if (!EspejoPendientes.ACTIVO) {
                    Espejos.de(nombre, PendientesContrato.TITULO_AVISOS).activo = false
                } else if (ahoraMs <= 0L) {
                    Espejos.sinComparar(nombre, PendientesContrato.TITULO_AVISOS)
                } else {
                    Espejos.comparar(nombre, PendientesContrato.TITULO_AVISOS, deJs, confirmar = true) {
                        val lectura = FirebaseNativeBridge.nodo("compromisos") ?: return@comparar null
                        val crudos = FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return@comparar null
                        PendientesContrato.avisos(lectura.valor, crudos, ahoraMs).arbol
                    }
                }
            }

            // Los dos avisos locales del día (AvisosContrato.kt). JS manda
            // {cual, ahoraMs} desde programarResumenManana y
            // programarRecordatorioNoche.
            //
            // UN CONTADOR POR AVISO, no uno para los dos: renderHoy llama
            // a los dos seguidos, y Espejos descarta una comparación que
            // ya tiene otra más nueva detrás en el mismo contador. Con uno
            // solo, el de la noche dejaría sin medir al de la mañana (y
            // sin confirmar sus diferencias).
            //
            // confirmar = true aunque el reloj venga de JS: la cartera
            // nativa sí puede llegar tarde tras un cobro.
            "avisos" -> {
                val cual = entrada.optString("cual", "")
                val ahoraMs = entrada.optLong("ahoraMs", 0L)
                val clave = "avisos." + cual
                val titulo = if (cual == "noche") "Avisos del día · 20:00" else "Avisos del día · 8:00"
                if (!AvisosContrato.comparable(cual, ahoraMs)) {
                    Espejos.sinComparar(nombre, "Avisos del día")
                } else if (!AvisosContrato.ACTIVO) {
                    Espejos.de(clave, titulo).activo = false
                } else {
                    Espejos.comparar(clave, titulo, deJs, confirmar = true) {
                        AvisosContrato.armar(FirebaseNativeBridge.clientesCrudosParaEspejo() ?: return@comparar null, cual, ahoraMs)
                    }
                }
            }

            // v417 · lo que JS escribe al cobrar y con los compromisos
            // (Escrituras.kt). Cálculo puro sobre lo que manda JS: la misma
            // entrada da lo mismo, no hace falta la confirmación a los 3 s.
            // Escrituras.ACTIVO en false lo deja «apagado» en Permisos.
            "escrituras" -> {
                Espejos.de(nombre, Escrituras.TITULO).activo = Escrituras.ACTIVO
                Espejos.comparar(nombre, Escrituras.TITULO, deJs, confirmar = false) {
                    Escrituras.calcular(Espejos.aArbol(entrada))
                }
            }
            else -> {
                Traza.anota("EspejosDesdeJs", "espejo desconocido: $nombre")
                Espejos.sinComparar(nombre, nombre)
            }
        }
    }
}
