package mx.controla.convau.fotos

import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.TextView
import org.junit.Test

/**
 * v558 · Las mismas pantallas con «Ocultar datos sensibles» encendido
 * (Gala.PRIVACIDAD: solo salen con --app Ubaldo). Heredan TODAS las fotos
 * de cada pantalla, y Base.foto() revisa en cada una que no quede a la
 * vista, ni para TalkBack, una cifra, un estado ni unos días de atraso
 * (Sensible.revisar). Una pantalla nueva entra sola con su foto.
 */
class HoyPrivadoFotos : HoyCasos(false) { override val privado get() = true }
class HoyPrivadoSolFotos : HoyCasos(true) { override val privado get() = true }

class CarteraPrivadoFotos : CarteraCasos(false) {
    override val privado get() = true
    // Sin filtros, sin «Vencidos» y sin «Donde ibas»: esas fotos abren la lista ya filtrada.
    override val noAplican get() = setOf("vencidosPorZona", "seguirEnLaLista", "dondeIbas", "sinDeuda", "filtroEnZona", "abonanFiltro")
}

class HojasPrivadoFotos : HojasCasos(false) {
    override val privado get() = true
    // El alta de un cliente se llena completa; la ficha no lleva «Mandar a la PAX» ni registrar cobros.
    override val noAplican get() = setOf("nuevoCliente", "nuevoClienteAbajo", "dialogoRegistrarCobro",
        "fichaGalaPaxConectar", "fichaGalaPaxConectarPaso", "fichaGalaPaxYaNoVinculada", "fichaGalaPaxRecordada",
        "intro", "introRonda", "login")
}
class AjustesPrivadoFotos : AjustesPrivadoCasos(false)
class AjustesPrivadoSolFotos : AjustesPrivadoCasos(true)

/** De Ajustes y Mensajes, solo las listas: los paneles hablan de la app, no de un cliente. */
abstract class AjustesPrivadoCasos(modoSol: Boolean) : Base(modoSol) {
    override val privado get() = true
    private fun lista(tab: String) = foto(Montaje.raiz(abrirDesde { mx.controla.convau.AjustesNativos.abrirLista(it, tab) }))
    @Test fun ajustes() = lista(mx.controla.convau.ShellNav.TAB_AJUSTES)
    @Test fun mensajes() = lista(mx.controla.convau.ShellNav.TAB_MENSAJES)
}

object Sensible {
    private val PROHIBIDO = Regex(
        "\\$|\\d+ d[ií]as?\\b|vencid|liquidad|convenio|cobrad|por cobrar|requerid|sugerid|sin deuda|abon[oóa]|" +
            "\\bpag[oóa]|cifra|escrit|campaña|saldo|cuota|promet|atras|último intento|sin whatsapp|\\bvista\\b", RegexOption.IGNORE_CASE)

    /** Lo que dice la app de sí misma, no de un cliente. */
    private val DE_LA_APP = listOf(
        mx.controla.convau.Privado.TITULO,
        "Encendido: de cada cliente solo se ve nombre, teléfono, número y dirección",
        "Bienvenida, recordatorio, vencido, gracias",
        "se borran solas a los 30 días",
        "o con 4 cifras del número",
    )

    /** Los textos a la vista (y lo que leería TalkBack) que dicen algo sensible. */
    fun hallazgos(v: View, en: String = ""): List<String> {
        if (v.visibility != View.VISIBLE) return emptyList()
        val out = ArrayList<String>()
        val donde = try { v.resources.getResourceEntryName(v.id) } catch (_: Throwable) { en }
        val textos = listOfNotNull((v as? TextView)?.takeIf { it !is EditText }?.text, v.contentDescription).map { it.toString() }
        // «build 22-dic · v558 · …» es la versión instalada.
        for (t in textos.filterNot { "build " in it }) if (PROHIBIDO.containsMatchIn(DE_LA_APP.fold(t) { r, x -> r.replace(x, "") })) out.add("$donde: «${t.replace('\n', ' ')}»")
        if (v is ViewGroup) for (i in 0 until v.childCount) out.addAll(hallazgos(v.getChildAt(i), donde))
        return out
    }

    fun revisar(v: View) {
        val h = hallazgos(v).distinct()
        check(h.isEmpty()) { "con «Ocultar datos sensibles» se ve:\n  " + h.joinToString("\n  ") }
    }
}
