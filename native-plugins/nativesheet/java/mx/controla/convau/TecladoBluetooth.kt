package mx.controla.convau

import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothHidDevice
import android.bluetooth.BluetoothHidDeviceAppSdpSettings
import android.bluetooth.BluetoothProfile
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.annotation.RequiresApi
import androidx.core.content.ContextCompat

/**
 * ═══════════════════════════════════════════════════════════════════
 * TecladoBluetooth — el celular como teclado de la PAX (v489, Gala.MANDAR_PAX)
 * ═══════════════════════════════════════════════════════════════════
 *
 * El perfil de teclado de Android (BluetoothHidDevice, Android 9 o más): se
 * registra el teclado, se conecta a la PAX, se borra el campo (v491) y se
 * escriben los números y Enter. PLAN-GALA.md §45.
 *
 * SE QUEDA CONECTADO (v492): después de escribir, el teclado sigue
 * registrado y conectado (Modo.LISTA) y el siguiente envío a la misma PAX
 * se escribe en el acto, sin esperar la conexión. La PAX de Angel deja su
 * teclado en pantalla con un teclado conectado (lo vio con la app de
 * teclado que probó); hasta la v491 se soltaba en cada envío por si lo
 * escondía. Se suelta: a los TecladoPax.INACTIVIDAD_MS sin mandar, cuando
 * Android quita el registro (la app pasó a segundo plano), al cancelar el
 * panel o con un fallo. Vive en TecladoPaxSesion, no en la ficha.
 * Interruptor: Gala.PAX_CONECTADA en false = se desconecta después de cada
 * envío y de vincular, como en la v491.
 *
 * DOS MODOS DE ARRANQUE:
 *   · mandar(): a la PAX ya vinculada y recordada. Si no contesta en
 *     TecladoPax.ESPERA_CONECTAR_S, se dice y se suelta.
 *   · esperarPax(): la primera vez. El teclado queda registrado mientras
 *     el gestor vincula la PAX desde sus ajustes; la PAX que se conecte es
 *     la que se recuerda (y queda lista). Ahí NO se escribe: la PAX sigue
 *     en sus ajustes de Bluetooth y un Enter tocaría lo que tenga enfocado.
 *
 * EL «CABLE VIRTUAL» (v490): al registrarse, Android dice qué host tiene un
 * cable virtual con el celular (la PAX de antes, quizá de otra app de
 * teclado). Eso NO es una conexión: la v489 lo tomaba como conectado, daba
 * «Listo» sin haberse conectado y, al mandar, la primera tecla fallaba.
 * Ahora a ese host se le pide la conexión, como a cualquiera.
 *
 * CADA SESIÓN TIENE SU NÚMERO (`sesion`): Android avisa tarde (que soltó el
 * registro, que cerró el perfil) y un aviso de la sesión anterior no debe
 * tumbar la nueva. Por lo mismo, entre soltar un teclado y registrar otro
 * pasan TecladoPax.ENTRE_SESIONES_MS.
 *
 * SOLO UNA APP A LA VEZ puede ser teclado Bluetooth en Android: si otra
 * (una app de teclado instalada) sigue registrada, registerApp da false y
 * el aviso lo dice (TecladoPax.NO_REGISTRA).
 *
 * NO HAY ACUSE DE RECIBO (v501): sendReport() da true cuando Android forma el
 * reporte, no cuando le llega a la PAX; si la fila de Bluetooth se llena, los
 * que siguen se tiran sin avisar. Por eso el ritmo lo pone TecladoPax
 * (pasosMandar, con Gala.PAX_PAUSADO) y no hay otra forma de saber si llegó.
 *
 * QUÉ SE ESCRIBE y los textos: TecladoPax (nucleo, JUnit). Aquí solo el
 * Bluetooth. Todo corre en el hilo principal: las llamadas del perfil
 * llegan con el ejecutor principal y las pausas con un Handler.
 */
@RequiresApi(Build.VERSION_CODES.P)
@SuppressLint("MissingPermission")
class TecladoBluetooth(contexto: Context, private val oyente: Oyente) {

    interface Oyente {
        /** Ya se escribió en la PAX (el texto de «listo»). */
        fun alEscribir(texto: String)

        /** No se pudo, con la causa (CLAUDE.md §8). */
        fun alFallar(texto: String)

        /** La primera vez: la PAX que se conectó, para recordarla. */
        fun alVincular(direccion: String, nombre: String)

        /** v490 · La primera vez, lo que va pasando (no es un fallo): para el renglón de estado. */
        fun alPaso(texto: String)
    }

    /** LISTA (v492): registrado y conectado (o reconectable) entre un envío y otro. */
    private enum class Modo { NADA, MANDAR, ESPERAR, LISTA }

    private val ctx: Context = contexto.applicationContext
    private val manos = Handler(Looper.getMainLooper())
    private var hid: BluetoothHidDevice? = null
    private var modo = Modo.NADA
    private var destino: String? = null
    private var digitos = ""
    private var sesion = 0
    private var soltadoEn = 0L

    /** Ya llegó la PAX en esta sesión: lo que sigue (escribir o recordarla) va una sola vez. */
    private var atendida = false
    private var receptor: BroadcastReceiver? = null
    private val sinRespuesta = Runnable {
        if (modo == Modo.MANDAR && !atendida) terminarConFallo(TecladoPax.sinConexion())
    }
    private val porInactividad = Runnable { if (modo == Modo.LISTA) desconectarYSoltar() }

    /** Escribe `digitos` (y Enter) en la PAX de `direccion`, ya vinculada. */
    fun mandar(digitos: String, direccion: String) {
        if (modo == Modo.LISTA && hid != null && direccion == destino) {
            // v492 · El teclado sigue registrado: si la PAX sigue conectada, se escribe en el acto.
            manos.removeCallbacks(porInactividad)
            this.digitos = digitos
            modo = Modo.MANDAR
            atendida = false
            manos.postDelayed(sinRespuesta, TecladoPax.ESPERA_CONECTAR_S * 1000L)
            conectar()
            return
        }
        soltar()
        this.digitos = digitos
        destino = direccion
        modo = Modo.MANDAR
        manos.postDelayed(sinRespuesta, TecladoPax.ESPERA_CONECTAR_S * 1000L)
        abrirCuandoSePueda()
    }

    /** La primera vez: registra el teclado y espera a que la PAX se conecte para recordarla. */
    fun esperarPax() {
        soltar()
        digitos = ""
        destino = null
        modo = Modo.ESPERAR
        escucharVinculos()
        abrirCuandoSePueda()
    }

    /** Suelta todo: deja de ser teclado. Se puede llamar las veces que sea. */
    fun soltar() {
        sesion++
        manos.removeCallbacksAndMessages(null)
        modo = Modo.NADA
        atendida = false
        quitarReceptor()
        val h = hid
        hid = null
        if (h != null) {
            // Aunque el registro no haya contestado todavía: a otra app no la toca (Android revisa quién llama).
            try { h.unregisterApp() } catch (err: Throwable) { Traza.anota("TecladoBluetooth.soltarRegistro", err) }
            cerrarPerfil(h)
            soltadoEn = SystemClock.elapsedRealtime()
        }
    }

    // ── El perfil y el registro del teclado ─────────────────────────

    private fun abrirCuandoSePueda() {
        val espera = TecladoPax.ENTRE_SESIONES_MS - (SystemClock.elapsedRealtime() - soltadoEn)
        if (espera > 0L) manos.postDelayed({ abrir() }, espera) else abrir()
    }

    private fun cerrarPerfil(proxy: BluetoothProfile) {
        try {
            PaxBluetooth.adaptador(ctx)?.closeProfileProxy(BluetoothProfile.HID_DEVICE, proxy)
        } catch (err: Throwable) {
            Traza.anota("TecladoBluetooth.cerrarPerfil", err)
        }
    }

    private fun abrir() {
        if (modo == Modo.NADA) return
        val a = PaxBluetooth.adaptador(ctx)
        if (a == null) {
            terminarConFallo(TecladoPax.SIN_BLUETOOTH)
            return
        }
        val mia = sesion
        val perfil = object : BluetoothProfile.ServiceListener {
            override fun onServiceConnected(p: Int, proxy: BluetoothProfile) {
                if (p != BluetoothProfile.HID_DEVICE) return
                val h = proxy as? BluetoothHidDevice
                if (mia != sesion || modo == Modo.NADA || hid != null || h == null) {
                    // Llegó tarde (la sesión ya se soltó) o no es el perfil de teclado.
                    cerrarPerfil(proxy)
                    if (mia == sesion && modo != Modo.NADA && h == null) terminarConFallo(TecladoPax.SIN_PERFIL)
                    return
                }
                hid = h
                registrar(h, mia)
            }

            override fun onServiceDisconnected(p: Int) {
                if (p != BluetoothProfile.HID_DEVICE || mia != sesion) return
                hid = null
                // En LISTA no hay envío que avisar (se apagó el Bluetooth, por ejemplo).
                if (modo == Modo.LISTA) soltar()
                else if (modo != Modo.NADA && !atendida) terminarConFallo(TecladoPax.fallo("perfil", "Android cerró el perfil de teclado"))
            }
        }
        val ok = try {
            a.getProfileProxy(ctx, perfil, BluetoothProfile.HID_DEVICE)
        } catch (err: SecurityException) {
            terminarConFallo(TecladoPax.SIN_PERMISO)
            return
        } catch (err: Throwable) {
            terminarConFallo(TecladoPax.fallo("perfil", err.message ?: err.javaClass.simpleName))
            return
        }
        if (!ok) terminarConFallo(TecladoPax.SIN_PERFIL)
    }

    private fun registrar(h: BluetoothHidDevice, mia: Int) {
        val llamadas = object : BluetoothHidDevice.Callback() {
            override fun onAppStatusChanged(conectado: BluetoothDevice?, registrada: Boolean) {
                if (mia != sesion || modo == Modo.NADA) return
                if (!registrada) {
                    // Lo soltó Android: otra app se registró o esta dejó de estar al frente. Sin un
                    // envío en curso (LISTA) no es un fallo: el siguiente envío vuelve a registrarse.
                    if (modo == Modo.LISTA) soltar()
                    else if (!atendida) terminarConFallo(TecladoPax.fallo("registrar", "Android soltó el teclado"))
                    return
                }
                // `conectado` es el host con cable virtual, no una conexión (ver arriba).
                when (modo) {
                    Modo.MANDAR -> conectar()
                    Modo.ESPERAR -> {
                        oyente.alPaso(TecladoPax.TECLADO_LISTO)
                        // Si ya hay una PAX con cable virtual, se le pide la conexión desde aquí;
                        // si no, la conexión llega de la PAX al vincularse o al tocar el celular.
                        if (conectado != null) pedirConexion(conectado)
                    }
                    Modo.LISTA, Modo.NADA -> Unit
                }
            }

            override fun onConnectionStateChanged(device: BluetoothDevice, estado: Int) {
                if (mia != sesion) return
                when (estado) {
                    BluetoothProfile.STATE_CONNECTED -> alConectar(device, recien = true)
                    // En LISTA, la PAX se apagó o se alejó: el siguiente envío la vuelve a conectar.
                    BluetoothProfile.STATE_DISCONNECTED ->
                        if (modo == Modo.ESPERAR && !atendida) oyente.alPaso(TecladoPax.noConecto(nombreDe(device)))
                }
            }
        }
        val sdp = BluetoothHidDeviceAppSdpSettings(
            TecladoPax.NOMBRE, TecladoPax.DESCRIPCION, TecladoPax.PROVEEDOR,
            BluetoothHidDevice.SUBCLASS1_KEYBOARD, TecladoPax.DESCRIPTOR,
        )
        val ok = try {
            h.registerApp(sdp, null, null, ContextCompat.getMainExecutor(ctx), llamadas)
        } catch (err: SecurityException) {
            terminarConFallo(TecladoPax.SIN_PERMISO)
            return
        } catch (err: Throwable) {
            terminarConFallo(TecladoPax.fallo("registrar", err.message ?: err.javaClass.simpleName))
            return
        }
        if (!ok) terminarConFallo(TecladoPax.fallo("registrar", TecladoPax.NO_REGISTRA))
    }

    // ── Conectar, escribir y desconectar ─────────────────────────────

    private fun conectar() {
        val h = hid ?: return
        val d = destino ?: return
        try {
            val pax = PaxBluetooth.adaptador(ctx)?.getRemoteDevice(d)
            if (pax == null) {
                terminarConFallo(TecladoPax.fallo("conectar", "sin la PAX $d"))
                return
            }
            if (h.getConnectionState(pax) == BluetoothProfile.STATE_CONNECTED) {
                alConectar(pax, recien = false)
                return
            }
            if (!h.connect(pax)) terminarConFallo(TecladoPax.fallo("conectar", "Android no dejó conectar con la PAX"))
        } catch (err: SecurityException) {
            terminarConFallo(TecladoPax.SIN_PERMISO)
        } catch (err: Throwable) {
            terminarConFallo(TecladoPax.fallo("conectar", err.message ?: err.javaClass.simpleName))
        }
    }

    /** `recien`: la conexión acaba de llegar (la PAX arma su teclado); si ya estaba, se escribe en el acto. */
    private fun alConectar(device: BluetoothDevice, recien: Boolean) {
        if (atendida) return
        when (modo) {
            Modo.NADA, Modo.LISTA -> return
            Modo.MANDAR -> {
                if (device.address != destino) return
                atendida = true
                manos.removeCallbacks(sinRespuesta)
                val mia = sesion
                val antes = if (recien) (if (Gala.PAX_LENTO) TecladoPax.ANTES_DE_ESCRIBIR_LENTO_MS else TecladoPax.ANTES_DE_ESCRIBIR_MS) else 0L
                manos.postDelayed({ if (mia == sesion) escribir(device) }, antes)
            }
            Modo.ESPERAR -> {
                atendida = true
                destino = device.address
                oyente.alVincular(device.address, nombreDe(device))
                // v492 · Se queda conectada: el primer envío ya no espera.
                if (Gala.PAX_CONECTADA) quedarLista() else desconectarYSoltar()
            }
        }
    }

    /** v492 · Después de escribir o de vincular: registrado y conectado, listo para el siguiente envío. */
    private fun quedarLista() {
        quitarReceptor()
        modo = Modo.LISTA
        atendida = false
        manos.removeCallbacks(sinRespuesta)
        manos.removeCallbacks(porInactividad)
        manos.postDelayed(porInactividad, TecladoPax.INACTIVIDAD_MS)
    }

    /** La primera vez: pide desde el celular la conexión del teclado con `d` (una PAX ya vinculada). */
    private fun pedirConexion(d: BluetoothDevice) {
        val h = hid ?: return
        if (modo != Modo.ESPERAR || atendida) return
        try {
            if (h.getConnectionState(d) == BluetoothProfile.STATE_CONNECTED) {
                alConectar(d, recien = false)
                return
            }
            oyente.alPaso(TecladoPax.conectando(nombreDe(d)))
            if (!h.connect(d)) oyente.alPaso(TecladoPax.noConecto(nombreDe(d)))
        } catch (err: Throwable) {
            Traza.anota("TecladoBluetooth.pedirConexion", err)
            oyente.alPaso(TecladoPax.noConecto(nombreDe(d)))
        }
    }

    /** El nombre Bluetooth del equipo; su dirección si no trae nombre o no se puede leer. */
    private fun nombreDe(d: BluetoothDevice): String =
        (try { d.name } catch (err: Throwable) { null })?.takeIf { it.isNotBlank() } ?: d.address

    private fun escribir(device: BluetoothDevice) {
        val h = hid
        if (h == null || modo != Modo.MANDAR) return
        val mia = sesion
        // v491 · Primero se borra lo que tenga el campo (la búsqueda anterior), luego los números y Enter.
        // v493 · Con Gala.PAX_LENTO (una PAX que se come teclas, Bluebird SP60): borrado a los dos lados
        // (sin Ctrl+A ni Fin) y paso lento entre teclas.
        // v494 · Con Gala.PAX_FOCO, antes de borrar se regresa el foco al campo con un 0: la Bluebird lo
        // deja en la lista de resultados y ahí los retrocesos no borraban.
        // v501 · Con Gala.PAX_PAUSADO, cada reporte lleva su propia espera (TecladoPax.pasosMandar): las pausas
        // son latidos que dejan pasar lo que va en camino (Android tira sin avisar los reportes que no caben en
        // su fila), los números van más despacio y cada envío empieza despertando la conexión.
        // v502 · Con Gala.PAX_ESPERA_TECLADO, después del primer número se espera a que salga el teclado de la
        // PAX (al aparecer a medio número se comía los que llegaban) y antes del Enter, a que la caja termine.
        val pasos = if (Gala.PAX_PAUSADO && Gala.PAX_ESPERA_TECLADO) TecladoPax.pasosMandarConTeclado(digitos)
        else if (Gala.PAX_PAUSADO) TecladoPax.pasosMandar(digitos) else {
            val reportes = when {
                Gala.PAX_FOCO -> TecladoPax.reportesMandarConFoco(digitos)
                Gala.PAX_LENTO -> TecladoPax.reportesMandarRobusto(digitos)
                else -> TecladoPax.reportesMandar(digitos)
            }
            val pausa = if (Gala.PAX_LENTO) TecladoPax.PAUSA_TECLA_LENTA_MS else TecladoPax.PAUSA_TECLA_MS
            TecladoPax.pasosParejos(reportes, pausa)
        }
        val paso = object : Runnable {
            var i = 0
            override fun run() {
                if (mia != sesion || modo != Modo.MANDAR) return
                if (i >= pasos.size) {
                    if (Gala.PAX_CONECTADA) {
                        // v492 · Ya no se desconecta: queda lista para el siguiente número.
                        quedarLista()
                        oyente.alEscribir(TecladoPax.listo(digitos))
                    } else {
                        oyente.alEscribir(TecladoPax.listo(digitos))
                        manos.postDelayed({ if (mia == sesion) desconectarYSoltar() }, TecladoPax.SOLTAR_MS)
                    }
                    return
                }
                val p = pasos[i]
                val ok = try {
                    h.sendReport(device, TecladoPax.REPORTE, p.reporte)
                } catch (err: Throwable) {
                    Traza.anota("TecladoBluetooth.reporte", err)
                    false
                }
                if (!ok) {
                    terminarConFallo(TecladoPax.falloAlEscribir(TecladoPax.teclaEn(pasos, i), TecladoPax.teclasEn(pasos)))
                    return
                }
                i++
                manos.postDelayed(this, p.despuesMs)
            }
        }
        manos.post(paso)
    }

    /**
     * A los INACTIVIDAD_MS sin mandar (con Gala.PAX_CONECTADA en false, después
     * de cada envío): se desconecta de la PAX y, un momento después, se suelta todo.
     */
    private fun desconectarYSoltar() {
        // Ya no está lista: un envío que llegue en ese momento empieza de cero (soltar() y registrar).
        modo = Modo.NADA
        val h = hid
        val d = destino
        if (h != null && d != null) {
            try {
                PaxBluetooth.adaptador(ctx)?.getRemoteDevice(d)?.let { h.disconnect(it) }
            } catch (err: Throwable) {
                Traza.anota("TecladoBluetooth.desconectar", err)
            }
        }
        val mia = sesion
        manos.postDelayed({ if (mia == sesion) soltar() }, 300L)
    }

    private fun quitarReceptor() {
        val r = receptor
        receptor = null
        if (r != null) try { ctx.unregisterReceiver(r) } catch (err: Throwable) { Traza.anota("TecladoBluetooth.receptor", err) }
    }

    private fun terminarConFallo(texto: String) {
        val habia = modo != Modo.NADA
        soltar()
        if (habia) oyente.alFallar(texto)
    }

    /**
     * La primera vez: cuando la PAX queda vinculada, se le da
     * TecladoPax.ESPERA_TRAS_VINCULAR_MS para conectar el teclado sola y, si
     * no lo hizo, se pide desde el celular (v490: la v489 lo pedía en el
     * acto y chocaba con la conexión de la PAX). EXPORTED porque el aviso lo
     * manda la app de Bluetooth del sistema, no esta; con NOT_EXPORTED, en
     * Android 12 o menos androidx le pondría un permiso que esa app no tiene.
     */
    private fun escucharVinculos() {
        val r = object : BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) {
                if (modo != Modo.ESPERAR || atendida) return
                if (i.getIntExtra(BluetoothDevice.EXTRA_BOND_STATE, BluetoothDevice.BOND_NONE) != BluetoothDevice.BOND_BONDED) return
                val d: BluetoothDevice = (
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
                    else @Suppress("DEPRECATION") i.getParcelableExtra<BluetoothDevice>(BluetoothDevice.EXTRA_DEVICE)
                    ) ?: return
                if (hid == null) return
                oyente.alPaso(TecladoPax.seVinculo(nombreDe(d)))
                val mia = sesion
                manos.postDelayed({ if (mia == sesion) pedirConexion(d) }, TecladoPax.ESPERA_TRAS_VINCULAR_MS)
            }
        }
        receptor = r
        try {
            ContextCompat.registerReceiver(ctx, r, IntentFilter(BluetoothDevice.ACTION_BOND_STATE_CHANGED), ContextCompat.RECEIVER_EXPORTED)
        } catch (err: Throwable) {
            Traza.anota("TecladoBluetooth.escuchar", err)
            receptor = null
        }
    }
}
