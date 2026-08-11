package mx.controla.convau

import android.content.Intent
import android.content.res.ColorStateList
import android.net.Uri
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.widget.GridLayout
import android.widget.ImageButton
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.getcapacitor.JSObject
import com.google.android.material.appbar.MaterialToolbar
import com.google.android.material.button.MaterialButton
import org.json.JSONArray
import org.json.JSONObject

/**
 * AGENDA — pantalla #4 de la migración nativa.
 *
 * NO es un calco de la vista Calendario del HTML. Conserva las tres
 * decisiones de diseño que ya habían funcionado ahí y descarta lo
 * demás:
 *
 *   1) La FRANJA de 14 días es la navegación primaria, no la rejilla
 *      del mes. En campo se planea "esta semana y la que viene", no
 *      "el 23 de octubre".
 *   2) La rejilla del mes queda SECUNDARIA y plegada: sirve para
 *      planear, y por eso nunca lleva nombres en las celdas — solo el
 *      conteo. Meter nombres en celdas de ese tamaño fue el problema
 *      original.
 *   3) La lista del día usa EL MISMO boleto que Hoy. No es ahorro de
 *      trabajo: es que un cliente debe verse idéntico en toda la app,
 *      así que se reutiliza HoyAdapter tal cual en vez de escribir un
 *      segundo adaptador que se le parezca.
 *
 * REGLA DEL PROYECTO — Kotlin es solo capa de presentación. Esta
 * pantalla NO tiene calendario propio: no sabe qué día está
 * seleccionado hasta que JS se lo dice, no calcula el mes siguiente y
 * no decide quién cae en qué día. Emite el evento y repinta lo que
 * llega de vuelta. Ver AgendaSheetPlugin.kt para el contrato completo.
 *
 * La rejilla del mes se arma con GridLayout y no con un RecyclerView
 * anidado a propósito: son 42 celdas fijas dentro de una zona que ya
 * hace scroll, y anidar scroll vertical dentro de scroll vertical es
 * justo el tipo de problema que la migración a nativo viene a quitar.
 */
class AgendaSheet : AppCompatActivity() {

    // En el cuerpo de la Activity, no en el companion: si no, sería
    // AgendaSheet.Companion.Datos y el plugin la usa como AgendaSheet.Datos.
    data class Datos(val cabeceraJson: String, val franjaJson: String, val seccionesJson: String, val vacioJson: String, val mesJson: String)

    companion object {
        /**
         * BUZÓN DE DATOS — no van por putExtra a propósito. El Binder de
         * Android tiene ~1MB por proceso; un JSON que crece con el tamaño
         * de la cartera puede pasarse y entonces Android mata la app sin
         * error visible. Pasó de verdad en Cartera (10-ago-2026, 781
         * clientes) — ver CarteraSheet.datosPendientes. Aquí los payloads
         * son más chicos, pero crecen igual con la cartera, así que usan el
         * mismo mecanismo por prevención. Un campo estático no se serializa
         * ni cruza el Binder: no tiene ese límite.
         */
        @JvmStatic var datosPendientes: Datos? = null

        private var instanciaAbierta: AgendaSheet? = null

        fun actualizarSiEstaAbierta(
            cabeceraJson: String,
            franjaJson: String,
            seccionesJson: String,
            vacioJson: String,
            mesJson: String
        ) {
            val inst = instanciaAbierta ?: return
            inst.runOnUiThread {
                try {
                    inst.pintar(cabeceraJson, franjaJson, seccionesJson, vacioJson, mesJson)
                } catch (_: Throwable) {
                    // Un JSON mal formado nunca debe tumbar la pantalla
                    // que el gestor tiene abierta a media calle.
                }
            }
        }

        fun yaEstaAbierta(): Boolean = instanciaAbierta?.estaViva() == true

        fun cerrarSiEstaAbierta() {
            instanciaAbierta?.runOnUiThread { instanciaAbierta?.finish() }
        }
    }

    private lateinit var tituloFranja: TextView
    private lateinit var franja: RecyclerView
    private lateinit var franjaAdapter: AgendaFranjaAdapter

    private lateinit var btnMes: MaterialButton
    private lateinit var tarjetaMes: View
    private lateinit var tituloMes: TextView
    private lateinit var rejillaMes: GridLayout

    private lateinit var lista: RecyclerView
    private lateinit var adaptador: HoyAdapter

    /** Solo estado de presentación: si la rejilla del mes está
     *  desplegada. Ningún dato de negocio vive de este lado. */
    private var mesVisible = false

    override fun onCreate(savedInstanceState: Bundle?) {
        // setTheme() ANTES de super.onCreate(), o la Activity se infla
        // con el tema por defecto de Capacitor — mismo orden ya
        // verificado en Ruta, Cartera y Hoy.
        setTheme(R.style.Theme_ConvAU)
        super.onCreate(savedInstanceState)
        setContentView(R.layout.ag_agenda)
        // Bordes del sistema — ver Bordes.kt. Misma estructura que Hoy:
        // el AppBarLayout resuelve arriba, aquí van solo las de abajo.
        Bordes.aplicar(
            this,
            abajo = listOf(findViewById<View>(R.id.shellNav)),
            conTeclado = listOf(findViewById<View>(R.id.agLista))
        )
        instanciaAbierta = this

        tituloFranja = findViewById(R.id.agTituloFranja)
        btnMes = findViewById(R.id.agBtnMes)
        tarjetaMes = findViewById(R.id.agMesCard)
        tituloMes = findViewById(R.id.agMesTitulo)
        rejillaMes = findViewById(R.id.agMesRejilla)

        findViewById<MaterialToolbar>(R.id.agToolbar).setNavigationOnClickListener { finish() }

        // El menú nativo. Antes vivía en el HTML y cualquier pantalla
        // nativa lo tapaba — ver el comentario largo en ShellNav.kt.
        findViewById<com.google.android.material.appbar.MaterialToolbar>(R.id.agToolbar)
            .setOnMenuItemClickListener { item ->
                if (item.itemId == R.id.agAccHistorial) {
                    AgendaSheetPlugin.emitirEvento("accionAgenda", JSObject().apply {
                        put("clave", "rutas")
                    })
                    true
                } else {
                    false
                }
            }

        ShellNav.instalar(this, ShellNav.TAB_AGENDA, true)

        franjaAdapter = AgendaFranjaAdapter { fechaKey -> emitirFecha("agendaDia", fechaKey) }
        franja = findViewById(R.id.agFranja)
        franja.layoutManager = LinearLayoutManager(this, RecyclerView.HORIZONTAL, false)
        franja.adapter = franjaAdapter

        findViewById<ImageButton>(R.id.agBtnSemanaAtras).setOnClickListener { emitirSemana(-7) }
        findViewById<ImageButton>(R.id.agBtnSemanaAdelante).setOnClickListener { emitirSemana(7) }
        findViewById<MaterialButton>(R.id.agBtnHoy).setOnClickListener {
            AgendaSheetPlugin.emitirEvento("agendaHoy", JSObject())
        }

        findViewById<ImageButton>(R.id.agBtnMesAtras).setOnClickListener { emitirMes(-1) }
        findViewById<ImageButton>(R.id.agBtnMesAdelante).setOnClickListener { emitirMes(1) }
        btnMes.setOnClickListener { mostrarMes(!mesVisible) }

        // La lista del día es el mismo componente de Hoy. onVerMas no
        // aplica aquí: la agenda de un día nunca se recorta.
        adaptador = HoyAdapter(
            onCobrar = { id -> emitirCliente("cobrarCliente", id) },
            onFicha = { id -> emitirCliente("verFichaCliente", id) },
            onLlamar = { tel -> llamar(tel) },
            onVerMas = { }
        )
        lista = findViewById(R.id.agLista)
        lista.layoutManager = LinearLayoutManager(this)
        lista.adapter = adaptador

        pintar(
            // Del buzón estático, no del Intent (ver datosPendientes arriba).
            datosPendientes?.cabeceraJson ?: "{}",
            datosPendientes?.franjaJson ?: "[]",
            datosPendientes?.seccionesJson ?: "[]",
            datosPendientes?.vacioJson ?: "",
            (datosPendientes?.mesJson ?: "[]").also { datosPendientes = null }
        )
    }

    private fun pintar(
        cabeceraJson: String,
        franjaJson: String,
        seccionesJson: String,
        vacioJson: String,
        mesJson: String
    ) {
        val cab = try { JSONObject(cabeceraJson) } catch (_: Throwable) { JSONObject() }
        tituloFranja.text = cab.optString("tituloFranja", "—")
        tituloMes.text = cab.optString("mesTitulo", "—")

        val dias = try { JSONArray(franjaJson) } catch (_: Throwable) { JSONArray() }
        franjaAdapter.aplicar(dias)
        // Centrar el día seleccionado: al mover semana o saltar de mes,
        // el día elegido puede quedar fuera de pantalla.
        franja.post {
            try {
                (franja.layoutManager as? LinearLayoutManager)
                    ?.scrollToPositionWithOffset(franjaAdapter.posicionSeleccionada(), 0)
            } catch (_: Throwable) {
            }
        }

        val secciones = try { JSONArray(seccionesJson) } catch (_: Throwable) { JSONArray() }
        val vacio = if (vacioJson.isBlank()) null else try {
            JSONObject(vacioJson)
        } catch (_: Throwable) { null }
        adaptador.aplicar(secciones, vacio, "")

        val mes = try { JSONArray(mesJson) } catch (_: Throwable) { JSONArray() }
        pintarMes(mes)
    }

    /** 42 celdas: conteo, nunca nombres. Ver el comentario de la clase. */
    private fun pintarMes(mes: JSONArray) {
        rejillaMes.removeAllViews()
        val inf = LayoutInflater.from(this)

        for (i in 0 until mes.length()) {
            val c = mes.optJSONObject(i) ?: continue
            val celda = inf.inflate(R.layout.ag_celda_mes, rejillaMes, false)

            val num = celda.findViewById<TextView>(R.id.agCeldaNum)
            val badge = celda.findViewById<TextView>(R.id.agCeldaBadge)
            val otroMes = c.optBoolean("otroMes", false)

            num.text = c.optString("num", "")
            num.setTextColor(
                ContextCompat.getColor(
                    this,
                    if (otroMes) R.color.cau_outline_variant else R.color.cau_on_surface
                )
            )

            val conteo = c.optInt("conteo", 0)
            if (otroMes || conteo <= 0) {
                badge.visibility = View.INVISIBLE
            } else {
                badge.visibility = View.VISIBLE
                badge.text = conteo.toString()
                badge.backgroundTintList = ColorStateList.valueOf(
                    ContextCompat.getColor(
                        this,
                        if (c.optBoolean("vencido", false)) R.color.cau_peligro else R.color.cau_info
                    )
                )
            }

            if (c.optBoolean("esHoy", false)) {
                celda.setBackgroundResource(R.drawable.ag_bg_dia_hoy)
            } else {
                celda.setBackgroundResource(0)
            }

            val fechaKey = c.optString("fechaKey", "")
            if (fechaKey.isNotBlank()) {
                celda.setOnClickListener {
                    emitirFecha("agendaSaltarDia", fechaKey)
                    // Al elegir un día en la rejilla, la rejilla ya
                    // cumplió su trabajo: se pliega para dejar la
                    // pantalla a la agenda de ese día.
                    mostrarMes(false)
                }
            }

            val lp = GridLayout.LayoutParams(
                GridLayout.spec(i / 7),
                GridLayout.spec(i % 7, 1f)
            )
            lp.width = 0
            lp.height = GridLayout.LayoutParams.WRAP_CONTENT
            lp.setMargins(2, 3, 2, 3)
            celda.layoutParams = lp

            rejillaMes.addView(celda)
        }
    }

    private fun mostrarMes(visible: Boolean) {
        mesVisible = visible
        tarjetaMes.visibility = if (visible) View.VISIBLE else View.GONE
        btnMes.text = if (visible) "Ocultar el mes" else "Ver mes completo"
    }

    /**
     * Llamar es una acción de sistema operativo pura, sin lógica de
     * negocio en medio — mismo criterio ya aplicado en Hoy y Cartera.
     */
    private fun llamar(telefono: String) {
        if (telefono.isBlank()) return
        try {
            startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$telefono")))
        } catch (_: Throwable) {
        }
    }

    private fun emitirFecha(evento: String, fechaKey: String) {
        val datos = JSObject()
        datos.put("fechaKey", fechaKey)
        AgendaSheetPlugin.emitirEvento(evento, datos)
    }

    private fun emitirSemana(dias: Int) {
        val datos = JSObject()
        datos.put("dias", dias)
        AgendaSheetPlugin.emitirEvento("agendaSemana", datos)
    }

    private fun emitirMes(delta: Int) {
        val datos = JSObject()
        datos.put("delta", delta)
        AgendaSheetPlugin.emitirEvento("agendaMes", datos)
    }

    private fun emitirCliente(evento: String, clienteId: String) {
        if (clienteId.isBlank()) return
        val datos = JSObject()
        datos.put("clienteId", clienteId)
        AgendaSheetPlugin.emitirEvento(evento, datos)
    }

    override fun onDestroy() {
        if (instanciaAbierta === this) {
            instanciaAbierta = null
            // Sin este aviso, JS seguiría creyendo que la pantalla está
            // abierta y volver a tocar "Agenda" no la reabriría —
            // mismo caso ya corregido en Hoy.
            AgendaSheetPlugin.emitirEvento("agendaCerrada", JSObject())
        }
        super.onDestroy()
    }

    fun estaViva(): Boolean = !isFinishing && !isDestroyed
}
