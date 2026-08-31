package mx.controla.convau

import android.content.Context
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat

/**
 * ═══════════════════════════════════════════════════════════════════
 * ZonaPanalBinder — el panal, un nivel arriba
 * ═══════════════════════════════════════════════════════════════════
 *
 * Llena un PanalLayout con las zonas del día. No inventa nada nuevo:
 * reutiliza HexDrawable.fondoDeCelda() y PanalLayout tal como ya
 * estaban para los clientes. La celda de zona mide igual que la de
 * cliente (84x94dp), de modo que al entrar a una zona el panal no salta
 * de tamaño: se acerca.
 *
 * ─────────────────────────────────────────────────────────────────
 * POR QUÉ EL PANAL Y NO UNA LISTA
 * ─────────────────────────────────────────────────────────────────
 * Con 21 zonas, una lista vertical de tarjetas obliga a desplazar tres
 * pantallas para ver el día completo, y el cobrador que va en la calle
 * necesita el día completo de un vistazo para decidir su ruta. La
 * teselación mete las 21 en seis renglones de 442dp — cabe entera.
 *
 * ─────────────────────────────────────────────────────────────────
 * LA ESCALA POR TAMAÑO DE ZONA
 * ─────────────────────────────────────────────────────────────────
 * HexDrawable.escala ya existía para que la deuda grande ocupara más
 * sitio entre los clientes. Aquí se usa igual con el número de
 * clientes: una zona de 11 llena su recuadro, una de 3 se queda en
 * 0.72. Los huecos que aparecen alrededor de las chicas son los que le
 * dan al panal su aire de cosa crecida y no dibujada, y de paso el ojo
 * encuentra las zonas pesadas antes de leer una sola cifra.
 */
object ZonaPanalBinder {

    /** Estado dominante de una zona. Determina el color de la celda. */
    enum class Estado { AL_DIA, PENDIENTE, VENCIDO, SIN_VER }

    /**
     * Una zona, tal como la necesita el panal.
     *
     * `nombreCorto` existe porque el ancho útil del hexágono son 62dp:
     * a 11sp caben unos diez caracteres. Dejar que el recorte con puntos
     * suspensivos decida convierte "Tierra Blanca" en "Tierra B…", así
     * que el nombre corto se elige en los datos y no en el layout. El
     * nombre completo va en la barra superior al entrar.
     */
    data class Zona(
        val id: String,
        val nombre: String,
        val nombreCorto: String,
        val clientes: Int,
        val estado: Estado,
    )

    private fun colorDe(ctx: Context, estado: Estado): Int {
        val res = when (estado) {
            Estado.AL_DIA -> R.color.cau_exito
            Estado.PENDIENTE -> R.color.cau_atencion
            Estado.VENCIDO -> R.color.cau_peligro
            Estado.SIN_VER -> R.color.cau_on_surface_muted
        }
        return ContextCompat.getColor(ctx, res)
    }

    private fun etiquetaDe(estado: Estado): Int = when (estado) {
        Estado.AL_DIA -> R.string.hy_zona_estado_al_dia
        Estado.PENDIENTE -> R.string.hy_zona_estado_pendiente
        Estado.VENCIDO -> R.string.hy_zona_estado_vencido
        Estado.SIN_VER -> R.string.hy_zona_estado_sin_ver
    }

    /**
     * Escala de la celda según cuántos clientes tiene la zona, acotada
     * para que la más chica siga siendo cómoda de tocar: 0.72 de 84dp
     * son 60dp, todavía por encima del mínimo de 48dp.
     */
    private fun escalaPara(clientes: Int, maximo: Int): Float {
        if (maximo <= 1) return 1f
        val t = clientes.coerceAtLeast(1).toFloat() / maximo.toFloat()
        return (0.72f + 0.28f * t).coerceIn(0.72f, 1f)
    }

    /**
     * Vacía el panal y lo vuelve a llenar con `zonas`.
     *
     * @param alEntrar se llama con la zona tocada. Ahí va el cambio al
     *   panal de clientes (ver crecerHacia() más abajo).
     */
    fun llenar(
        panal: PanalLayout,
        zonas: List<Zona>,
        alEntrar: (Zona) -> Unit,
    ) {
        val ctx = panal.context
        val inflador = LayoutInflater.from(ctx)

        // ═══ SE REUTILIZAN LAS CELDAS PUESTAS ═══
        // Antes esto era un removeAllViews() y a volver a inflar las 21.
        // El panal de clientes ya había aprendido por qué no: esta fila
        // se enlaza otra vez CADA vez que Firebase cambia algo —o sea en
        // cada cobro— y reconstruir el árbol entero se ve como un
        // parpadeo del tablero completo, además de borrar la marca de
        // entrada y hacer que las 21 celdas vuelvan a brincar.
        //
        // Mismo criterio que HoyAdapter usa en la fila del panal de
        // clientes: solo se crean o se quitan las que falten o sobren.
        while (panal.childCount > zonas.size) {
            val sobra = panal.getChildAt(panal.childCount - 1)
            MovimientoCelda.olvidar(sobra)
            panal.removeViewAt(panal.childCount - 1)
        }
        while (panal.childCount < zonas.size) {
            val nueva = inflador.inflate(
                R.layout.hy_celda_zona_panal, panal, false,
            )
            MovimientoCelda.prepararTacto(nueva)
            panal.addView(nueva)
        }

        val maximo = zonas.maxOfOrNull { it.clientes } ?: 1

        for (i in zonas.indices) {
            val z = zonas[i]
            val celda = panal.getChildAt(i) as LinearLayout

            val escala = escalaPara(z.clientes, maximo)
            val color = colorDe(ctx, z.estado)

            // El mismo fondo que las celdas de cliente: muro con
            // degradado, hueco oscuro y onda recortada a la silueta.
            // "cobrado" apaga el relleno, así que una zona al día se
            // lee más tenue sin dejar de tener su color.
            celda.background = HexDrawable.fondoDeCelda(
                ctx, color, cobrado = z.estado == Estado.AL_DIA, escalaCelda = escala,
            )
            HexDrawable.aplicarContorno(celda, elevacionDp = 2f)

            celda.findViewById<TextView>(R.id.hyZonaHexNombre).text = z.nombreCorto
            celda.findViewById<TextView>(R.id.hyZonaHexCuenta).apply {
                text = z.clientes.toString()
                setTextColor(color)
            }
            celda.findViewById<TextView>(R.id.hyZonaHexPie)
                .setText(R.string.hy_clientes)

            celda.contentDescription = ctx.getString(
                R.string.hy_zona_a11y,
                z.nombre, z.clientes, ctx.getString(etiquetaDe(z.estado)),
            )
            celda.setOnClickListener { alEntrar(z) }

            // Entrada escalonada, la misma del panal de clientes. La
            // marca interna de MovimientoCelda hace que cada celda entre
            // UNA vez: tras un cobro solo se reajusta la opacidad, el
            // tablero no vuelve a brincar entero.
            //
            // Una zona terminada se atenúa pero NO se esconde: verla
            // apagada confirma que se trabajó; que desapareciera dejaría
            // la duda de si la app la perdió.
            MovimientoCelda.entrar(
                celda, i, if (z.estado == Estado.AL_DIA) 0.55f else 1f,
            )
        }
    }

    /**
     * El acercamiento de un nivel al otro.
     *
     * El panal de zonas y el de clientes usan la misma celda de 84x94dp,
     * así que la transición no necesita medir nada: basta con que el que
     * entra nazca un poco chico y crezca. Es el eje Z de Material — se
     * entra "hacia dentro" de la zona — y es lo que hace que el panal de
     * clientes se lea como el interior de la celda que se tocó y no como
     * otra pantalla cualquiera.
     *
     * Sin librería de transiciones: dos animaciones de vista, que es
     * todo lo que hace falta y no arrastra dependencias.
     */
    fun crecerHacia(entra: View, sale: View? = null) {
        sale?.animate()?.alpha(0f)?.scaleX(1.08f)?.scaleY(1.08f)
            ?.setDuration(140L)
            ?.withEndAction { sale.visibility = View.GONE }
            ?.start()

        entra.visibility = View.VISIBLE
        entra.alpha = 0f
        entra.scaleX = 0.82f
        entra.scaleY = 0.82f
        entra.animate()
            .alpha(1f).scaleX(1f).scaleY(1f)
            .setDuration(300L)
            .start()
    }
}
