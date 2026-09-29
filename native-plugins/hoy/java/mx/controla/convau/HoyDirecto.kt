package mx.controla.convau

import android.app.Activity
import android.content.Intent
import com.getcapacitor.JSObject
import org.json.JSONArray
import org.json.JSONObject

/**
 * ═══════════════════════════════════════════════════════════════════
 * HoyDirecto — la barra abre Hoy sin esperar a JS (v413)
 * ═══════════════════════════════════════════════════════════════════
 *
 * LA RAÍZ DE LAS VENTANAS MUERTAS. Cada toque en la barra viajaba
 * Kotlin → JS → Kotlin antes de que apareciera la pantalla: el menú
 * avisaba a JS, JS armaba el contrato y le pedía a Kotlin que abriera.
 * Si ese viaje pasaba de 1,2 s —WebView dormido, JS ocupado— el reloj
 * de cierre vencía sin que hubiera llegado nadie.
 *
 * AHORA, para Hoy: al tocarla, Kotlin arma el contrato con HoyContrato
 * y abre la pantalla EN ESE MISMO TOQUE. El aviso a JS sale igual que
 * siempre, y cuando JS termina su parte repinta Hoy encima con su
 * propio contrato (salida 5 de ShellNav: la pantalla ya está viva). El
 * viaje sigue existiendo, pero la pantalla ya no lo espera.
 *
 * ═══ LA COMPUERTA: SOLO SI EL ESPEJO YA LO COMPROBÓ, EN ESTA SESIÓN ═══
 * No basta con que el espejo haya dicho "idéntico" ayer. Se abre directo
 * solo si en ESTE arranque de la app EspejoHoy ya confirmó al menos una
 * comparación idéntica y ninguna diferencia, y si la última vista de
 * Hoy que mandó JS era la de hoy sin búsqueda. Con una sola diferencia
 * confirmada la compuerta se cierra hasta reiniciar la app, y Hoy
 * vuelve a abrirse por JS como siempre. Ver EspejoHoy.compuertaCerrada.
 *
 * Por eso la primera apertura de cada arranque va siempre por JS: es la
 * que alimenta al espejo. De la segunda en adelante, directo.
 *
 * LA LISTA DE RUTA DEL BANCO no la arma Kotlin todavía. Se usa la
 * última que mandó JS (ultimaRutaJson), que cambia solo al importar
 * una ruta, y JS la repone con su repintado de todas formas.
 *
 * Interruptor: ABRIR_DIRECTO. En false, Hoy vuelve a abrirse solo por
 * JS, exactamente como en la v412.
 */
object HoyDirecto {

    private const val ABRIR_DIRECTO = true

    /** La última lista de ruta que mandó JS. La pone HoySheetPlugin. */
    @Volatile var ultimaRutaJson: String = "[]"

    // Solo los escribe el hilo principal (el toque en la barra).
    @Volatile private var directas = 0
    @Volatile private var porJs = 0
    @Volatile private var ultimoMotivo = ""
    @Volatile private var msArmado = -1L

    /**
     * Lo llama ShellNav al tocar la pestaña de Hoy, DESPUÉS de avisar a
     * JS y de armar el cierre diferido. true = ya se abrió (o se repintó)
     * desde aquí. false = se deja todo al camino de JS, que ya salió.
     * Nunca lanza.
     */
    fun intentar(saliente: Activity): Boolean {
        try {
            if (!ABRIR_DIRECTO) return dejarAJs("interruptor apagado")
            val cerrada = EspejoHoy.compuertaCerrada()
            if (cerrada != null) return dejarAJs(cerrada)
            val clientes = FirebaseNativeBridge.clientesParaEspejo() ?: return dejarAJs("sin cartera nativa")

            val t0 = System.nanoTime()
            val contrato = HoyContrato.armar(clientes, System.currentTimeMillis())
            val vacio = contrato["vacio"]
            val datos = HoySheet.Datos(
                cabeceraJson = aJson(contrato["cabecera"]).toString(),
                seccionesJson = aJson(contrato["secciones"]).toString(),
                vacioJson = if (vacio == null) "" else aJson(vacio).toString(),
                textoMas = (contrato["textoMas"] as? String) ?: "",
                franjaJson = "[]",
                rutaJson = ultimaRutaJson
            )
            msArmado = (System.nanoTime() - t0) / 1_000_000L

            // Hoy ya vive (quedó debajo de otra pantalla): se repinta y se
            // cierra la de encima, igual que cuando JS la encuentra viva.
            if (HoySheet.yaEstaAbierta()) {
                HoySheet.actualizarSiEstaAbierta(
                    datos.cabeceraJson, datos.seccionesJson, datos.vacioJson,
                    datos.textoMas, datos.franjaJson, datos.rutaJson
                )
                ShellNav.destinoRepintadoEnSitio()
                directas++
                Traza.anota("hoy.directo", "repintada en sitio · armado " + msArmado + " ms")
                return true
            }

            // El mismo candado de doble toque que usa el plugin: si JS
            // llega a pedirla dentro de los 800 ms, su pedido deja sus
            // datos en el buzón y no lanza otra.
            if (!ShellNav.puedeLanzar("HoySheet")) return dejarAJs("doble toque")

            HoySheet.datosPendientes = datos
            val intent = Intent(saliente, HoySheet::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            saliente.startActivity(intent)
            directas++
            Traza.anota("hoy.directo", "abierta desde Kotlin · armado " + msArmado + " ms")
            return true
        } catch (err: Throwable) {
            // Cualquier fallo aquí se resuelve solo: el aviso a JS ya
            // salió y su camino abre Hoy como siempre.
            Traza.anota("hoy.directo", err)
            return dejarAJs("error: " + err.javaClass.simpleName)
        }
    }

    private fun dejarAJs(motivo: String): Boolean {
        porJs++
        ultimoMotivo = motivo
        return false
    }

    /** Mapas y listas de Kotlin a org.json, para el buzón de HoySheet. */
    private fun aJson(v: Any?): Any = when (v) {
        null -> JSONObject.NULL
        is Map<*, *> -> {
            val o = JSONObject()
            for ((k, x) in v) o.put(k.toString(), aJson(x))
            o
        }
        is List<*> -> {
            val a = JSONArray()
            for (x in v) a.put(aJson(x))
            a
        }
        // Nunca null: JSONObject.put(k, null) BORRA la clave en Android.
        else -> v ?: JSONObject.NULL
    }

    /** Para Ajustes → Permisos. */
    fun resumen(): JSObject {
        val o = JSObject()
        o.put("activo", ABRIR_DIRECTO)
        o.put("directas", directas)
        o.put("porJs", porJs)
        o.put("ultimoMotivo", ultimoMotivo)
        o.put("msArmado", msArmado)
        return o
    }
}
