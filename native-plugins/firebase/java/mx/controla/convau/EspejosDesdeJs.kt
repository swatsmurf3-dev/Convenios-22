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
