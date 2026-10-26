package mx.controla.convau

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat

/**
 * ═══════════════════════════════════════════════════════════════════
 * PaxBluetooth — lo de alrededor de «Mandar a la PAX» (v489, Gala.MANDAR_PAX)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Si el celular puede hacer de teclado, qué permisos pedir, si el Bluetooth
 * está prendido, el nombre con el que la PAX verá al celular y la PAX
 * recordada (su dirección y su nombre, en GalaEstado: es de este teléfono,
 * no de la cartera; v490: no en PrefsNativas, que descarta lo que no es de
 * JS). La sesión del teclado es TecladoBluetooth. PLAN-GALA.md §45.
 *
 * Nada de esto truena: sin Bluetooth o sin permiso devuelve «no» y la ficha
 * dice por qué (TecladoPax).
 */
object PaxBluetooth {

    /** El perfil de teclado (BluetoothHidDevice) existe desde Android 9. */
    fun puede(): Boolean = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P

    /** Lo que se pide en la hoja: desde Android 12, «Dispositivos cercanos»; antes, nada (van con la instalación). */
    fun permisos(): Array<String> =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            arrayOf(Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_ADVERTISE)
        } else {
            emptyArray()
        }

    fun faltanPermisos(ctx: Context): Boolean =
        permisos().any { ContextCompat.checkSelfPermission(ctx, it) != PackageManager.PERMISSION_GRANTED }

    fun adaptador(ctx: Context): BluetoothAdapter? = try {
        (ctx.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter
    } catch (err: Throwable) {
        Traza.anota("PaxBluetooth.adaptador", err)
        null
    }

    fun prendido(ctx: Context): Boolean = try {
        adaptador(ctx)?.isEnabled == true
    } catch (err: Throwable) {
        Traza.anota("PaxBluetooth.prendido", err)
        false
    }

    /** El nombre Bluetooth del celular: el que sale en la lista de la PAX. */
    @SuppressLint("MissingPermission")
    fun nombreCelular(ctx: Context): String? = try {
        adaptador(ctx)?.name
    } catch (err: Throwable) {
        Traza.anota("PaxBluetooth.nombre", err)
        null
    }

    /** La PAX recordada (dirección, nombre); null si todavía no se vincula ninguna. */
    fun recordada(ctx: Context): Pair<String, String>? = GalaEstado.pax(ctx)

    /** true si quedó guardada; si no, la ficha lo dice (CLAUDE.md §8). */
    fun recordar(ctx: Context, direccion: String, nombre: String): Boolean = GalaEstado.guardarPax(ctx, direccion, nombre)

    /** ¿Sigue vinculada con el celular? Si la desvincularon, el botón vuelve a abrir el panel. */
    @SuppressLint("MissingPermission")
    fun vinculada(ctx: Context, direccion: String): Boolean = try {
        adaptador(ctx)?.bondedDevices?.any { it.address == direccion } == true
    } catch (err: Throwable) {
        Traza.anota("PaxBluetooth.vinculada", err)
        false
    }
}
