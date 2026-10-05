package mx.controla.convau.fotos

import android.content.Intent
import android.os.Bundle
import android.widget.FrameLayout
import androidx.appcompat.app.AppCompatActivity
import mx.controla.convau.R

/**
 * La pantalla "de abajo". Las piezas de la app (MensajeNativo,
 * AjustesNativos, FormularioNativo…) arman los datos y llaman a
 * startActivity o muestran un fragmento sobre la Activity que reciben;
 * aquí ese startActivity se guarda en vez de lanzarse, y la prueba monta
 * la pantalla pedida con el MISMO intent que armó la app.
 */
class Anfitrion : AppCompatActivity() {
    val lanzados = mutableListOf<Intent>()

    override fun onCreate(savedInstanceState: Bundle?) {
        setTheme(R.style.Theme_ConvAU)
        super.onCreate(savedInstanceState)
        setContentView(FrameLayout(this).apply { id = android.R.id.custom })
    }

    override fun startActivity(intent: Intent) { lanzados += intent }
    override fun startActivity(intent: Intent, options: Bundle?) { lanzados += intent }
    override fun startActivityForResult(intent: Intent, requestCode: Int, options: Bundle?) { lanzados += intent }
}
