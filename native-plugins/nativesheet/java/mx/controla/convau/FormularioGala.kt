package mx.controla.convau

import android.content.Context
import android.graphics.Color
import androidx.core.content.ContextCompat

/**
 * ═══════════════════════════════════════════════════════════════════
 * EL FORMULARIO DE CLIENTE EN GALA (v439) — lo que el código pinta en
 * tiempo de ejecución
 * ═══════════════════════════════════════════════════════════════════
 *
 * NuevoClienteSheet pinta en caliente algunas piezas: el tipo Convenio /
 * Ruta, la revisión del escaneo, la galería de respaldo, el texto del botón
 * de escanear. Antes cada una traía su fondo y su color escritos a mano;
 * ahora los pide aquí. Con Gala.FORMULARIO en false esto devuelve
 * EXACTAMENTE lo de la v432 (los mismos recursos y los mismos colores), así
 * que el camino de antes no cambia ni un pixel. PLAN-GALA.md §11.
 *
 * Solo elige recursos: ninguna decisión del formulario vive aquí.
 */
object FormularioGala {

    private val gala: Boolean get() = Gala.FORMULARIO

    /** El renglón de los desplegables (día de pago, zona). */
    fun itemSpinner(): Int = if (gala) R.layout.gala_item_spinner else R.layout.ns_item_spinner

    /** El botón principal (Convenio/Ruta elegido, Aplicar). */
    fun fondoPrimario(): Int = if (gala) R.drawable.gala_bg_btn_oro else R.drawable.ns_bg_btn_primario

    /** El botón secundario (el tipo no elegido, Descartar, la galería). */
    fun fondoSecundario(): Int = if (gala) R.drawable.gala_bg_btn_vidrio else R.drawable.ns_bg_btn_secundario

    /** La letra sobre el botón principal. */
    fun sobrePrimario(ctx: Context): Int =
        if (gala) ContextCompat.getColor(ctx, R.color.gala_sobre_oro) else Color.parseColor("#0C0E0D")

    /** La letra de siempre (un valor, un botón secundario). */
    fun tinta(ctx: Context): Int =
        if (gala) ContextCompat.getColor(ctx, R.color.gala_tinta) else Color.parseColor("#F5F3EF")

    /** La letra tenue (lo que ayuda, lo que ya tiene valor). */
    fun tenue(ctx: Context): Int =
        if (gala) ContextCompat.getColor(ctx, R.color.gala_tenue) else Color.parseColor("#8A93A0")

    /** El aviso de cuadre del escaneo: letra y fondo. */
    fun avisoTinta(ctx: Context): Int =
        if (gala) ContextCompat.getColor(ctx, R.color.gala_ambar) else Color.parseColor("#FF7845")

    fun avisoFondo(ctx: Context): Int =
        if (gala) Gala.conAlfa(ContextCompat.getColor(ctx, R.color.gala_ambar), 0x24) else Color.parseColor("#332A1F")

    /** El botón de escanear: sin emoji en Gala (el ícono va en el botón). */
    fun textoEscanear(): String =
        if (gala) "Escanear convenio, PAX o Sistema Regional" else "📷 Escanear convenio, PAX o Sistema Regional"

    /** El botón de la galería de respaldo. */
    fun textoGaleria(): String = if (gala) "Elegir foto del teléfono" else "🖼️ Elegir foto del teléfono"

    /** Los botones de la revisión del escaneo. */
    fun textoAplicar(): String = if (gala) "Aplicar" else "✅ Aplicar"

    fun textoDescartar(): String = if (gala) "Descartar" else "✖ Descartar"
}
