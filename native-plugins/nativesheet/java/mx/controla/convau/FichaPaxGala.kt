package mx.controla.convau

import android.app.Activity
import android.bluetooth.BluetoothAdapter
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.drawable.Drawable
import android.graphics.drawable.InsetDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.os.SystemClock
import android.view.HapticFeedbackConstants
import android.view.KeyEvent
import android.view.View
import android.widget.TextView
import androidx.core.content.ContextCompat

/**
 * ═══════════════════════════════════════════════════════════════════
 * «MANDAR A LA PAX» EN LA FICHA (v489, Gala.MANDAR_PAX)
 * ═══════════════════════════════════════════════════════════════════
 *
 * El botón dorado de la tarjeta del número y el panel «Conectar con la PAX»
 * de la primera vez. El teclado (TecladoBluetooth) es uno para toda la app
 * desde la v492 (TecladoPaxSesion): sigue conectado a la PAX de una ficha
 * a otra. Lo crea FichaHojaGala; el permiso y los pedidos de Bluetooth
 * pasan por la hoja (ClienteSheet), que es la que recibe la respuesta de
 * Android. PLAN-GALA.md §45.
 *
 * AL TOCAR, en orden: el permiso «Dispositivos cercanos» (Android 12 o
 * más) → el Bluetooth prendido → si la PAX recordada sigue vinculada, se
 * manda; si no, sube el panel. Cada pedido a Android sigue aquí cuando
 * contesta (alPermisos, alPrender, alVisible).
 *
 * EL PANEL: «Hacer visible» → Android pregunta → se registra el teclado y
 * corre la cuenta de «quedan». El teclado sigue registrado mientras el
 * panel esté abierto (una PAX ya vinculada puede conectarse aunque se acabe
 * la cuenta). La PAX que se conecte se recuerda (GalaEstado), el panel se
 * cierra y el teclado se queda conectado (v492). v490: debajo de la cuenta
 * va lo último que pasó (alPaso), y si la PAX no se pudo guardar, se dice.
 *
 * QUÉ SE ESCRIBE y todos los textos: TecladoPax (nucleo, JUnit).
 */
class FichaPaxGala(
    private val hoja: ClienteSheet,
    private val raiz: View,
    private val avisar: (texto: String, error: Boolean) -> Unit,
    /** v503 · Al empezar un envío a la PAX: la ficha empieza también la lectura de este cliente (FichaLecturaGala). */
    private val alMandar: () -> Unit = {},
) : TecladoBluetooth.Oyente {

    private val ctx: Context = raiz.context
    private fun <T : View> v(id: Int): T = raiz.findViewById(id)
    private fun dp(x: Float) = Gala.dp(ctx, x)

    private val tarjeta: View = v(R.id.fgTarjeta)
    private val boton: TextView = v(R.id.fgPax)
    private val panel: View = v(R.id.fgPaxPanel)
    private val hojaPanel: View = v(R.id.fgPaxHoja)
    private val estado: TextView = v(R.id.fgPaxEstado)
    private val cancelar: TextView = v(R.id.fgPaxCancelar)
    private val visible: TextView = v(R.id.fgPaxVisible)

    private var digitos = ""
    private var mandando = false
    private var esperando = false
    private var visibleHasta = 0L
    private var ultimoPaso: String? = null
    private val cuenta = Runnable { pintarCuenta() }

    // ═════════════════════════════════════════════════════════════════
    // MONTAJE Y PINTADO
    // ═════════════════════════════════════════════════════════════════

    fun montar() {
        val sobreOro = ContextCompat.getColor(ctx, R.color.gala_sobre_oro)
        boton.background = RippleDrawable(
            ColorStateList.valueOf(Gala.tono(ctx, 0x33FFFFFF)), InsetDrawable(GalaPiezas.oro(ctx, 22f), dp(2f)), null
        )
        // El InsetDrawable trae su propio relleno y pisa el de la vista: se pone otra vez.
        boton.setPaddingRelative(dp(18f), 0, dp(22f), 0)
        boton.setCompoundDrawablesRelative(icono(R.drawable.gala_ic_teclado, sobreOro, 18f), null, null, null)
        boton.elevation = Gala.dpF(ctx, 6f)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val oro = ContextCompat.getColor(ctx, R.color.gala_oro)
            boton.outlineSpotShadowColor = oro
            boton.outlineAmbientShadowColor = oro
        }
        boton.text = TecladoPax.BOTON
        boton.contentDescription = TecladoPax.LEER_BOTON
        boton.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            tocar()
        }

        panel.setBackgroundColor(Gala.tono(ctx, 0xB3000000))
        v<TextView>(R.id.fgPaxRotulo).text = TecladoPax.ROTULO
        v<TextView>(R.id.fgPaxTitulo).text = TecladoPax.TITULO
        v<TextView>(R.id.fgPaxExplica).text = TecladoPax.EXPLICA
        cancelar.text = TecladoPax.CANCELAR
        visible.text = TecladoPax.VISIBLE
        cancelar.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            cerrarPanel(soltarTeclado = true)
        }
        visible.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            pedirVisible()
        }

        // Atrás con el panel abierto: lo cierra, como «Cancelar»; la ficha se queda.
        hoja.dialog?.setOnKeyListener { _, codigo, e ->
            if (codigo == KeyEvent.KEYCODE_BACK && panel.visibility == View.VISIBLE) {
                if (e.action == KeyEvent.ACTION_UP) cerrarPanel(soltarTeclado = true)
                true
            } else {
                false
            }
        }
        TecladoPaxSesion.atender(this)
    }

    /** Al pintar la ficha: el botón sale si hay número y el celular puede ser teclado (Android 9 o más). */
    fun pintar(numCliente: String) {
        digitos = TecladoPax.digitos(numCliente)
        val hay = PaxBluetooth.puede() && digitos.isNotEmpty()
        boton.visibility = if (hay) View.VISIBLE else View.GONE
        tarjeta.layoutParams = tarjeta.layoutParams.apply { height = dp(if (hay) 240f else 182f) }
    }

    private fun icono(id: Int, tinte: Int, ladoDp: Float): Drawable? =
        ContextCompat.getDrawable(ctx, id)?.mutate()?.apply {
            val l = dp(ladoDp)
            setBounds(0, 0, l, l)
            setTint(tinte)
        }

    private fun pintarBoton() {
        boton.text = if (mandando) TecladoPax.MANDANDO else TecladoPax.BOTON
        boton.alpha = if (mandando) 0.7f else 1f
    }

    // ═════════════════════════════════════════════════════════════════
    // AL TOCAR: permiso → Bluetooth → mandar o el panel
    // ═════════════════════════════════════════════════════════════════

    private fun tocar() {
        if (mandando) return
        if (digitos.isEmpty()) {
            avisar(TecladoPax.SIN_NUMERO, true)
            return
        }
        if (!PaxBluetooth.puede()) {
            avisar(TecladoPax.SIN_PERFIL, true)
            return
        }
        seguir()
    }

    /** Lo que falta, en orden. Lo que se le pide a Android vuelve aquí cuando contesta. */
    private fun seguir() {
        if (PaxBluetooth.faltanPermisos(ctx)) {
            val falla = hoja.pedirPermisosPax(PaxBluetooth.permisos())
            if (falla != null) avisar(TecladoPax.fallo("permiso", falla), true)
            return
        }
        if (!PaxBluetooth.prendido(ctx)) {
            val falla = hoja.pedirBluetoothPax(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), ClienteSheet.PAX_PRENDER)
            if (falla != null) avisar(TecladoPax.fallo("prender", falla), true)
            return
        }
        val pax = PaxBluetooth.recordada(ctx)
        if (pax != null && PaxBluetooth.vinculada(ctx, pax.first)) {
            mandar(pax.first)
            return
        }
        abrirPanel(if (pax != null) TecladoPax.yaNoVinculada(pax.second) else TecladoPax.ANTES_DE_VISIBLE, aviso = pax != null)
    }

    /** La hoja: contestó el permiso «Dispositivos cercanos». */
    fun alPermisos() {
        if (PaxBluetooth.faltanPermisos(ctx)) {
            avisar(TecladoPax.SIN_PERMISO, true)
            return
        }
        seguir()
    }

    /** La hoja: contestó «prender el Bluetooth» (`ok` = dijo que sí). */
    fun alPrender(ok: Boolean) {
        if (PaxBluetooth.prendido(ctx)) {
            seguir()
            return
        }
        if (!ok) {
            avisar(TecladoPax.SIN_BLUETOOTH, true)
            return
        }
        // Dijo que sí y el Bluetooth todavía está prendiendo: un momento más.
        raiz.postDelayed({
            if (!hoja.viva()) return@postDelayed
            if (PaxBluetooth.prendido(ctx)) seguir() else avisar(TecladoPax.SIN_BLUETOOTH, true)
        }, 1200L)
    }

    private fun mandar(direccion: String) {
        val t = TecladoPaxSesion.teclado(ctx)
        if (t == null) {
            avisar(TecladoPax.SIN_PERFIL, true)
            return
        }
        mandando = true
        pintarBoton()
        try { alMandar() } catch (err: Throwable) { Traza.anota("FichaPaxGala.alMandar", err) }
        t.mandar(digitos, direccion)
    }

    // ═════════════════════════════════════════════════════════════════
    // EL PANEL DE LA PRIMERA VEZ
    // ═════════════════════════════════════════════════════════════════

    private fun abrirPanel(texto: String, aviso: Boolean) {
        val pasos = TecladoPax.pasos(PaxBluetooth.nombreCelular(ctx))
        v<TextView>(R.id.fgPaxPaso1).text = pasos[0]
        v<TextView>(R.id.fgPaxPaso2).text = pasos[1]
        v<TextView>(R.id.fgPaxPaso3).text = pasos[2]
        esperando = false
        ultimoPaso = null
        pintarEstado(texto, error = aviso, anunciar = false)
        pintarVisible(true)
        panel.visibility = View.VISIBLE
        raiz.keepScreenOn = true
        GalaMov.aparecer(panel, duracionMs = 220L)
        GalaMov.subir(hojaPanel, desdeDp = 48f, duracionMs = 420L)
        panel.announceForAccessibility(TecladoPax.TITULO + ". " + texto)
    }

    /** `soltarTeclado` en false cuando la PAX ya se conectó: v492 · el teclado se queda conectado. */
    private fun cerrarPanel(soltarTeclado: Boolean) {
        raiz.removeCallbacks(cuenta)
        esperando = false
        if (soltarTeclado) TecladoPaxSesion.soltar()
        raiz.keepScreenOn = false
        if (panel.visibility != View.VISIBLE) return
        panel.animate().cancel()
        panel.animate().alpha(0f).setDuration(200L).setInterpolator(Gala.curvaSalida())
            .withEndAction { panel.visibility = View.GONE; panel.alpha = 1f }.start()
    }

    private fun pedirVisible() {
        val i = Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE)
            .putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, TecladoPax.VISIBLE_S)
        val falla = hoja.pedirBluetoothPax(i, ClienteSheet.PAX_VISIBLE)
        if (falla != null) pintarEstado(TecladoPax.fallo("visible", falla), error = true)
    }

    /**
     * La hoja: contestó «hacer visible». Android da los segundos que quedará
     * visible como resultado (algunos equipos, solo «sí»); no = cancelado.
     */
    fun alVisible(resultado: Int) {
        if (panel.visibility != View.VISIBLE) return
        val segundos = when {
            resultado == Activity.RESULT_OK -> TecladoPax.VISIBLE_S
            resultado > 0 -> resultado
            else -> 0
        }
        if (segundos <= 0) {
            pintarEstado(TecladoPax.NO_VISIBLE, error = true)
            return
        }
        val t = TecladoPaxSesion.teclado(ctx)
        if (t == null) {
            pintarEstado(TecladoPax.SIN_PERFIL, error = true)
            return
        }
        visibleHasta = SystemClock.elapsedRealtime() + segundos * 1000L
        esperando = true
        ultimoPaso = null
        pintarVisible(false)
        t.esperarPax()
        pintarCuenta(anunciar = true)
    }

    /** «Esperando a la PAX… quedan 1:52», cada segundo. TalkBack la lee al empezar, no cada segundo. */
    private fun pintarCuenta(anunciar: Boolean = false) {
        raiz.removeCallbacks(cuenta)
        if (!esperando || panel.visibility != View.VISIBLE) return
        val quedan = ((visibleHasta - SystemClock.elapsedRealtime() + 999L) / 1000L).toInt()
        if (quedan <= 0) {
            // Ya no está visible; el teclado sigue esperando por si la PAX ya lo tenía vinculado.
            pintarEstado(TecladoPax.finEspera(ultimoPaso), error = false)
            pintarVisible(true)
            return
        }
        pintarEstado(TecladoPax.estadoEspera(quedan, ultimoPaso), error = false, anunciar = anunciar)
        raiz.postDelayed(cuenta, 1000L)
    }

    private fun pintarEstado(texto: String, error: Boolean, anunciar: Boolean = true) {
        estado.text = texto
        val tinta = ContextCompat.getColor(ctx, if (error) R.color.gala_rosa else R.color.gala_oro)
        estado.setTextColor(tinta)
        // El color nunca va solo: lo que no se pudo lleva la alerta.
        estado.setCompoundDrawablesRelative(if (error) icono(R.drawable.gala_ic_alerta, tinta, 16f) else null, null, null, null)
        estado.compoundDrawablePadding = dp(8f)
        if (anunciar) estado.announceForAccessibility(texto)
    }

    private fun pintarVisible(activo: Boolean) {
        visible.isEnabled = activo
        visible.alpha = if (activo) 1f else 0.45f
    }

    // ═════════════════════════════════════════════════════════════════
    // LO QUE CUENTA EL TECLADO (TecladoBluetooth.Oyente)
    // ═════════════════════════════════════════════════════════════════

    override fun alEscribir(texto: String) {
        mandando = false
        pintarBoton()
        boton.performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK)
        avisar(texto, false)
    }

    override fun alFallar(texto: String) {
        mandando = false
        pintarBoton()
        if (panel.visibility == View.VISIBLE) {
            raiz.removeCallbacks(cuenta)
            esperando = false
            pintarEstado(texto, error = true)
            pintarVisible(true)
        } else {
            avisar(texto, true)
        }
    }

    override fun alVincular(direccion: String, nombre: String) {
        if (!PaxBluetooth.recordar(ctx, direccion, nombre)) {
            // Sin guardarla, el siguiente toque volvería a pedir «Hacer visible» sin decir por qué.
            alFallar(TecladoPax.NO_SE_GUARDO)
            return
        }
        cerrarPanel(soltarTeclado = false)
        avisar(TecladoPax.yaVinculada(nombre), false)
    }

    override fun alPaso(texto: String) {
        ultimoPaso = texto
        if (esperando && panel.visibility == View.VISIBLE) pintarCuenta()
    }

    // ═════════════════════════════════════════════════════════════════
    // CICLO DE VIDA
    // ═════════════════════════════════════════════════════════════════

    /** v492 · La ficha volvió a verse (la app regresó al frente): lo que cuente el teclado le llega a ella. */
    fun alArrancar() {
        TecladoPaxSesion.atender(this)
    }

    /**
     * La ficha dejó de verse (se cerró o la app pasó a segundo plano).
     * v492 · El teclado se queda conectado para la siguiente ficha; solo se
     * suelta si el panel de la primera vez estaba abierto o con
     * Gala.PAX_CONECTADA en false (Android también lo suelta solo cuando la
     * app no está al frente). El panel se queda; al volver dice que hay que
     * hacerlo visible otra vez.
     */
    fun alParar() {
        raiz.removeCallbacks(cuenta)
        if (!Gala.PAX_CONECTADA || panel.visibility == View.VISIBLE) TecladoPaxSesion.soltar()
        TecladoPaxSesion.dejar(this)
        if (mandando) {
            mandando = false
            pintarBoton()
        }
        if (esperando && panel.visibility == View.VISIBLE) {
            esperando = false
            ultimoPaso = TecladoPax.SOLTADO
            pintarEstado(TecladoPax.finEspera(ultimoPaso), error = false, anunciar = false)
            pintarVisible(true)
        }
    }
}
