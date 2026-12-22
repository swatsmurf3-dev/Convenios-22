package mx.controla.convau

import android.app.Activity
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.content.Intent
import android.os.Bundle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.appcompat.app.AppCompatActivity
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.colorResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.getcapacitor.JSObject
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

/**
 * ═══════════════════════════════════════════════════════════════════
 * PendientesClienteSheet — los pendientes de UN cliente, en Compose
 * ═══════════════════════════════════════════════════════════════════
 *
 * QUÉ ES
 * Lo que se abre con el botón "Pendientes" de la ficha: lo que ese
 * cliente prometió, lo que ya se resolvió, y el formulario para anotar
 * algo nuevo.
 *
 * Sustituye al modal HTML que hacía esto desde el paso 2. Se migró
 * después del panel del día y no antes porque el panel era la piloto:
 * una lista con detalle y acciones es la mitad de superficie que una
 * pantalla con formulario, selector de fecha, selector de hora y
 * validación. Con Compose ya probado en campo, esto deja de ser una
 * apuesta.
 *
 * ─────────────────────────────────────────────────────────────────
 * LA LISTA VA PRIMERO, EL FORMULARIO SE DESPLIEGA
 * ─────────────────────────────────────────────────────────────────
 * En el modal HTML el formulario ocupaba la mitad de la pantalla
 * siempre, incluso cuando lo único que querías era cerrar un pendiente
 * o ver qué prometió el cliente. Y eso es lo más frecuente: se consulta
 * muchas más veces de las que se crea.
 *
 * Aquí el formulario vive detrás de un botón. Crear cuesta un toque
 * más; consultar y cerrar cuestan cero.
 *
 * ─────────────────────────────────────────────────────────────────
 * SELECTORES DEL SISTEMA, NO DE MATERIAL
 * ─────────────────────────────────────────────────────────────────
 * Se usan DatePickerDialog y TimePickerDialog del framework de Android,
 * no MaterialDatePicker. La razón es un crash real capturado en campo
 * (OPPO, Android 16): MaterialDatePicker exige el atributo
 * materialCalendarTheme y lanza excepción en vez de degradar cuando no
 * lo encuentra — por eso existe ThemeOverlay.ConvAU.Calendario.
 *
 * Los del framework no dependen de ningún tema de Material, no
 * necesitan FragmentManager y llevan en Android desde el principio. En
 * un archivo que no se puede compilar antes de entregar, eso vale más
 * que el acabado visual.
 *
 * Y casi nunca se abren: los atajos Hoy y Mañana cubren la mayoría de
 * los casos con un solo toque.
 *
 * ─────────────────────────────────────────────────────────────────
 * EL MONTO SE MUESTRA FORMATEADO, PERO NO SE REESCRIBE MIENTRAS ESCRIBES
 * ─────────────────────────────────────────────────────────────────
 * El campo guarda dígitos pelados y el importe con comas aparece al
 * lado de la etiqueta, en vivo. La alternativa —reformatear el texto
 * dentro del campo— exige recolocar el cursor a mano, y equivocarse en
 * esa cuenta no es un defecto visual: tira la pantalla con un
 * IndexOutOfBounds. No es un riesgo que valga la pena en un archivo que
 * no se puede probar antes de entregar.
 *
 * Además el teclado es numérico, así que el problema que obligó al
 * campo de texto en HTML —Android devuelve cadena vacía en type=number
 * con formato— aquí no existe: el valor nunca lleva formato.
 *
 * ─────────────────────────────────────────────────────────────────
 * QUÉ DECIDE Y QUÉ NO — `JS calcula, Kotlin presenta`
 * ─────────────────────────────────────────────────────────────────
 * La lista llega ya calculada y ya formateada desde compromisos.js.
 * Aquí no se consulta Firebase, no se formatea dinero de la lista, no
 * se decide qué es un vencido. Las cuatro acciones (guardar, cerrar,
 * reabrir, borrar) se emiten a JS como evento "fichaAccion" y JS hace
 * el trabajo real y devuelve la lista nueva.
 *
 * DESDE LA v418, con la compuerta de PendientesDirectos abierta, la lista
 * la arma Kotlin (PendientesContrato, comparada contra la de JS) y las
 * cuatro acciones las escribe Kotlin: emitir() se las pasa primero a
 * PendientesDirectos.accionCliente. La pantalla no cambia.
 *
 * La única cuenta que sí se hace aquí es la fecha del formulario, y
 * porque no hay alternativa: el selector devuelve año, mes y día, y hay
 * que armar 'YYYY-MM-DD' con ellos.
 */
class PendientesClienteSheet : AppCompatActivity() {

    companion object {
        /** El contenido vigente, tal como lo mandó JS. Vive en el objeto
         *  y no en la Activity por la misma razón que HoySheet: el
         *  payload no viaja en el Intent y tiene que sobrevivir a que
         *  Android destruya y recree la pantalla. */
        @Volatile private var datosJson: String = ""

        @Volatile
        private var instanciaAbierta: PendientesClienteSheet? = null

        fun yaEstaAbierta(): Boolean {
            val i = instanciaAbierta ?: return false
            return !i.isFinishing && !i.isDestroyed
        }

        /** JS mandó contenido nuevo: se guarda y, si está abierta, se
         *  repinta. En Compose cambiar el estado ES repintar. */
        fun recibirDatos(json: String) {
            datosJson = json
            val i = instanciaAbierta ?: return
            i.runOnUiThread { i.estadoJson.value = json }
        }

        fun abrir(desde: Activity, json: String) {
            datosJson = json
            if (yaEstaAbierta()) {
                instanciaAbierta?.runOnUiThread { instanciaAbierta?.estadoJson?.value = json }
                return
            }
            if (!ShellNav.puedeLanzar("PendientesClienteSheet")) return
            desde.startActivity(Intent(desde, PendientesClienteSheet::class.java))
        }

        /** Cierra desde fuera; evita una Activity huérfana si algo la
         *  cierra del lado HTML. Mismo caso que cerrarHoy(). */
        fun cerrarSiEstaAbierta() {
            instanciaAbierta?.runOnUiThread { instanciaAbierta?.finish() }
        }
    }

    internal val estadoJson = mutableStateOf("")

    override fun onCreate(savedInstanceState: Bundle?) {
        // Esta pantalla no pasa por ShellNav.instalar(), así que
        // engancha aquí el seguimiento de actividades. Sin saber qué
        // pantalla está encima, las hojas se muestran detrás de ella.
        ShellNav.seguirActividades(this)

        // setTheme ANTES de super.onCreate, igual que todas las
        // pantallas nativas: sin esto AppCompat truena al inflar.
        setTheme(if (Gala.PENDIENTES) R.style.Theme_ConvAU_Gala else R.style.Theme_ConvAU)  // v440
        super.onCreate(savedInstanceState)
        // v419: restaurada por Android sin la app detrás → se relanza la app (ArranqueNativo).
        if (ArranqueNativo.relanzarSiRestauradaSinApp(this, savedInstanceState)) return
        instanciaAbierta = this
        estadoJson.value = datosJson
        try {
            setContent { Pantalla() }
        } catch (e: Throwable) {
            // El respaldo: si Compose no levanta, se avisa a JS y el
            // modal HTML de siempre toma el relevo.
            CampanaPlugin.emitirEvento("fichaPendientesFallo", JSObject())
            finish()
        }
    }

    override fun onDestroy() {
        if (instanciaAbierta === this) instanciaAbierta = null
        super.onDestroy()
    }

    // ── Modelo ──────────────────────────────────────────────────────

    private data class Item(
        val key: String,
        val tipo: String,
        val tipoTxt: String,
        val cuandoTxt: String,
        val montoTxt: String,
        val nota: String,
        val estadoTxt: String,
        val abierto: Boolean,
        val vencido: Boolean,
        val estadoCierre: String,
    )

    private data class Modelo(
        val clienteKey: String,
        val nombre: String,
        val abiertos: List<Item>,
        val cerrados: List<Item>,
    )

    private fun parsearItem(o: JSONObject) = Item(
        key = o.optString("key"),
        tipo = o.optString("tipo", "pago"),
        tipoTxt = o.optString("tipoTxt"),
        cuandoTxt = o.optString("cuandoTxt"),
        montoTxt = o.optString("montoTxt"),
        nota = o.optString("nota"),
        estadoTxt = o.optString("estadoTxt"),
        abierto = o.optBoolean("abierto", true),
        vencido = o.optBoolean("vencido", false),
        estadoCierre = o.optString("estadoCierre", "incumplido"),
    )

    private fun parsear(json: String): Modelo {
        if (json.isBlank()) return Modelo("", "", emptyList(), emptyList())
        return try {
            val raiz = JSONObject(json)
            fun lista(n: String): List<Item> {
                val arr = raiz.optJSONArray(n) ?: JSONArray()
                val out = ArrayList<Item>(arr.length())
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val it = parsearItem(o)
                    if (it.key.isNotBlank()) out.add(it)
                }
                return out
            }
            Modelo(
                clienteKey = raiz.optString("clienteKey"),
                nombre = raiz.optString("nombre", "Cliente"),
                abiertos = lista("abiertos"),
                cerrados = lista("cerrados"),
            )
        } catch (e: Throwable) {
            // Un payload malformado pinta la pantalla vacía, no la tira.
            Modelo("", "Cliente", emptyList(), emptyList())
        }
    }

    // ── Fechas ──────────────────────────────────────────────────────
    // Todo en hora local del teléfono y en texto 'YYYY-MM-DD'. Es el
    // mismo formato y la misma disciplina que compromisos.js: nada de
    // convertir a UTC, que en México manda al día anterior todo lo que
    // se capture antes de las 6 de la mañana.

    private fun aStr(a: Int, m: Int, d: Int) =
        String.format(Locale.US, "%04d-%02d-%02d", a, m, d)

    private fun hoyStr(): String {
        val c = Calendar.getInstance()
        return aStr(c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
    }

    private fun sumarDias(n: Int): String {
        val c = Calendar.getInstance()
        c.add(Calendar.DAY_OF_MONTH, n)
        return aStr(c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
    }

    /** 'YYYY-MM-DD' → 'Hoy', 'Mañana' o 'Jueves 13 ago'. Las mismas
     *  palabras que usa compromisos.js, para que la pantalla y el aviso
     *  no se contradigan. */
    private fun fechaLegible(f: String): String {
        val p = f.split("-")
        if (p.size != 3) return f
        val a = p[0].toIntOrNull() ?: return f
        val m = p[1].toIntOrNull() ?: return f
        val d = p[2].toIntOrNull() ?: return f
        if (f == hoyStr()) return "Hoy"
        if (f == sumarDias(1)) return "Mañana"
        val c = Calendar.getInstance()
        c.set(a, m - 1, d)
        val dias = arrayOf("Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado")
        val meses = arrayOf("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")
        return "${dias[c.get(Calendar.DAY_OF_WEEK) - 1]} $d ${meses[m - 1]}"
    }

    /** 2500 → "2,500". Solo para la vista previa del formulario; los
     *  montos de la lista llegan ya formateados desde JS. */
    private fun conComas(digitos: String): String {
        val s = digitos.trimStart('0').ifEmpty { return "" }
        val sb = StringBuilder()
        for ((i, ch) in s.reversed().withIndex()) {
            if (i > 0 && i % 3 == 0) sb.append(',')
            sb.append(ch)
        }
        return sb.reverse().toString()
    }

    // ── Salida hacia JS ─────────────────────────────────────────────

    /**
     * Diálogo de confirmación antes de borrar.
     *
     * AlertDialog de AppCompat y no uno de Material: esta Activity se
     * infla con Theme.ConvAU, que hereda de MaterialComponents, así que
     * el de AppCompat toma los colores del tema sin pedir nada más. El
     * de Material exigiría atributos propios y ya hubo un crash en campo
     * por exactamente eso con el selector de fecha.
     */
    private fun confirmarBorrado(item: Item) {
        try {
            androidx.appcompat.app.AlertDialog.Builder(this)
                .setTitle("¿Borrar este pendiente?")
                .setMessage("No se puede deshacer.")
                .setNegativeButton("Cancelar", null)
                .setPositiveButton("Borrar") { _, _ ->
                    emitir("borrar", mapOf("key" to item.key))
                }
                .show()
        } catch (err: Throwable) {
            // Si el diálogo no puede mostrarse, NO se borra. Fallar
            // cerrado: perder un pendiente por un fallo de interfaz es
            // peor que no poder borrarlo.
            Traza.anota("PendientesClienteSheet.confirmarBorrado", err)
        }
    }

    private fun emitir(accion: String, extras: Map<String, String>) {
        // v418: con la compuerta abierta, guardar, cerrar, reabrir y
        // borrar los escribe Kotlin (PendientesDirectos) y JS no se entera.
        if (PendientesDirectos.accionCliente(accion, extras)) return
        CampanaPlugin.emitirEvento("fichaAccion", JSObject().apply {
            put("accion", accion)
            for ((k, v) in extras) put(k, v)
        })
    }

    // ── Pantalla ────────────────────────────────────────────────────

    @Composable
    private fun Pantalla() {
        val fondo = colorResource(if (Gala.PENDIENTES) R.color.gala_fondo else R.color.cau_background)
        val superficie = colorResource(if (Gala.PENDIENTES) R.color.gala_plano else R.color.cau_surface)
        val tinta = colorResource(if (Gala.PENDIENTES) R.color.gala_tinta else R.color.cau_on_surface)
        val tintaSuave = colorResource(if (Gala.PENDIENTES) R.color.gala_tenue else R.color.cau_on_surface_muted)
        val borde = colorResource(if (Gala.PENDIENTES) R.color.gala_borde else R.color.cau_outline)
        val bordeFuerte = colorResource(if (Gala.PENDIENTES) R.color.gala_borde_fuerte else R.color.cau_outline_variant)
        val marca = colorResource(if (Gala.PENDIENTES) R.color.gala_oro else R.color.cau_primary)
        val sobreMarca = colorResource(if (Gala.PENDIENTES) R.color.gala_sobre_claro else R.color.cau_on_primary)
        val exito = colorResource(if (Gala.PENDIENTES) R.color.gala_salvia else R.color.cau_exito)
        val sobreExito = colorResource(if (Gala.PENDIENTES) R.color.gala_fondo else R.color.cau_on_exito)
        val peligro = colorResource(if (Gala.PENDIENTES) R.color.gala_rosa else R.color.cau_peligro)

        val fTitulo = FontFamily(Font(if (Gala.PENDIENTES) R.font.gala_serif else R.font.barlow_condensed_semibold))
        val fCuerpo = FontFamily(Font(if (Gala.PENDIENTES) R.font.gala_sans else R.font.inter_regular))
        val fFuerte = FontFamily(Font(if (Gala.PENDIENTES) R.font.gala_sans_semi else R.font.inter_semibold))
        val fMono = FontFamily(Font(if (Gala.PENDIENTES) R.font.gala_mono else R.font.dm_mono_regular))

        val json by estadoJson
        val modelo = remember(json) { parsear(json) }

        var abierto by remember { mutableStateOf(false) }
        var tipo by remember { mutableStateOf("pago") }
        var fecha by remember { mutableStateOf(hoyStr()) }
        var hora by remember { mutableStateOf("") }
        var monto by remember { mutableStateOf("") }
        var nota by remember { mutableStateOf("") }
        var guardando by remember { mutableStateOf(false) }

        fun limpiar() {
            tipo = "pago"; fecha = hoyStr(); hora = ""; monto = ""; nota = ""
            guardando = false; abierto = false
        }

        // Atrás cierra el formulario primero, y solo después la
        // pantalla. Sin esto, un toque de atrás para "cancelar" cerraría
        // toda la ficha y perderías lo tecleado sin querer.
        BackHandler(enabled = abierto) { abierto = false }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(fondo)
                .verticalScroll(rememberScrollState())
        ) {
            Box(
                modifier = Modifier.fillMaxWidth().padding(top = 10.dp),
                contentAlignment = Alignment.Center
            ) {
                Box(
                    modifier = Modifier.width(38.dp).height(4.dp)
                        .clip(RoundedCornerShape(2.dp)).background(bordeFuerte)
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth()
                    .padding(start = 18.dp, end = 6.dp, top = 8.dp, bottom = 10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Pendientes", color = tinta,
                        fontFamily = fTitulo, fontSize = 24.sp
                    )
                    Text(
                        text = modelo.nombre, color = tintaSuave,
                        fontFamily = fCuerpo, fontSize = 12.5.sp,
                        maxLines = 2, overflow = TextOverflow.Ellipsis
                    )
                }
                Text(
                    text = "✕", color = tintaSuave, fontSize = 18.sp,
                    modifier = Modifier.clip(RoundedCornerShape(8.dp))
                        .clickable { finish() }
                        .padding(horizontal = 14.dp, vertical = 10.dp)
                )
            }

            Column(modifier = Modifier.padding(horizontal = 16.dp)) {

                if (!abierto) {
                    Boton(
                        texto = "+  Nuevo pendiente",
                        fondoBoton = marca, tintaBoton = sobreMarca, bordeBoton = marca,
                        fuente = fFuerte, alTocar = { abierto = true }
                    )
                } else {
                    Formulario(
                        tipo = tipo, alCambiarTipo = { tipo = it },
                        fecha = fecha, alCambiarFecha = { fecha = it },
                        hora = hora, alCambiarHora = { hora = it },
                        monto = monto, alCambiarMonto = { monto = it },
                        nota = nota, alCambiarNota = { nota = it },
                        guardando = guardando,
                        tinta = tinta, tintaSuave = tintaSuave, superficie = superficie,
                        borde = borde, bordeFuerte = bordeFuerte, marca = marca,
                        sobreMarca = sobreMarca,
                        fCuerpo = fCuerpo, fFuerte = fFuerte, fMono = fMono,
                        alCancelar = { limpiar() },
                        alGuardar = {
                            guardando = true
                            emitir("guardar", mapOf(
                                "clienteKey" to modelo.clienteKey,
                                "tipo" to tipo,
                                "fecha" to fecha,
                                "hora" to hora,
                                "monto" to monto,
                                "nota" to nota,
                            ))
                            // Se limpia sin esperar respuesta: JS
                            // devolverá la lista nueva por recibirDatos.
                            // Si el guardado falla, JS avisa con un
                            // Toast — no se puede usar alert() porque
                            // esta Activity tapa el WebView.
                            limpiar()
                        },
                    )
                }

                Spacer(Modifier.height(20.dp))

                Text(
                    text = if (modelo.abiertos.isEmpty()) "Abiertos"
                    else "Abiertos (${modelo.abiertos.size})",
                    color = tintaSuave, fontFamily = fFuerte, fontSize = 12.sp,
                    modifier = Modifier.padding(bottom = 8.dp)
                )
                if (modelo.abiertos.isEmpty()) {
                    Text(
                        text = "Ninguno.", color = tintaSuave,
                        fontFamily = fCuerpo, fontSize = 12.5.sp,
                        modifier = Modifier.padding(bottom = 6.dp)
                    )
                } else {
                    for (it in modelo.abiertos) {
                        Fila(
                            item = it, atenuado = false,
                            tinta = tinta, tintaSuave = tintaSuave, superficie = superficie,
                            borde = borde, marca = marca, exito = exito,
                            sobreExito = sobreExito, peligro = peligro, bordeFuerte = bordeFuerte,
                            fCuerpo = fCuerpo, fFuerte = fFuerte, fMono = fMono,
                        )
                    }
                }

                if (modelo.cerrados.isNotEmpty()) {
                    Spacer(Modifier.height(14.dp))
                    Text(
                        text = "Cerrados", color = tintaSuave,
                        fontFamily = fFuerte, fontSize = 12.sp,
                        modifier = Modifier.padding(bottom = 8.dp)
                    )
                    for (it in modelo.cerrados) {
                        Fila(
                            item = it, atenuado = true,
                            tinta = tinta, tintaSuave = tintaSuave, superficie = superficie,
                            borde = borde, marca = marca, exito = exito,
                            sobreExito = sobreExito, peligro = peligro, bordeFuerte = bordeFuerte,
                            fCuerpo = fCuerpo, fFuerte = fFuerte, fMono = fMono,
                        )
                    }
                }

                Spacer(Modifier.height(28.dp))
            }
        }
    }

    // ── Formulario ──────────────────────────────────────────────────

    @Composable
    private fun Formulario(
        tipo: String, alCambiarTipo: (String) -> Unit,
        fecha: String, alCambiarFecha: (String) -> Unit,
        hora: String, alCambiarHora: (String) -> Unit,
        monto: String, alCambiarMonto: (String) -> Unit,
        nota: String, alCambiarNota: (String) -> Unit,
        guardando: Boolean,
        tinta: Color, tintaSuave: Color, superficie: Color, borde: Color,
        bordeFuerte: Color, marca: Color, sobreMarca: Color,
        fCuerpo: FontFamily, fFuerte: FontFamily, fMono: FontFamily,
        alCancelar: () -> Unit,
        alGuardar: () -> Unit,
    ) {
        Column(
            modifier = Modifier.fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(superficie)
                .border(BorderStroke(1.dp, borde), RoundedCornerShape(12.dp))
                .padding(14.dp)
        ) {
            // Tipo
            Row(modifier = Modifier.fillMaxWidth()) {
                Box(modifier = Modifier.weight(1f)) {
                    Chip("Compromiso de pago", tipo == "pago", marca, tinta, tintaSuave,
                        bordeFuerte, fFuerte) { alCambiarTipo("pago") }
                }
                Spacer(Modifier.width(8.dp))
                Box(modifier = Modifier.weight(1f)) {
                    Chip("Nota con fecha", tipo == "nota", marca, tinta, tintaSuave,
                        bordeFuerte, fFuerte) { alCambiarTipo("nota") }
                }
            }
            Text(
                text = if (tipo == "pago") "El cliente prometió pagar. Lleva monto."
                else "Recordatorio tuyo: volver, buscar a alguien, un pendiente.",
                color = tintaSuave, fontFamily = fCuerpo, fontSize = 11.5.sp,
                modifier = Modifier.padding(top = 8.dp, bottom = 14.dp)
            )

            // Fecha — atajos primero, calendario como excepción
            Etiqueta("CUÁNDO", tintaSuave, fFuerte)
            Row(modifier = Modifier.fillMaxWidth().padding(top = 6.dp)) {
                Box(modifier = Modifier.weight(1f)) {
                    Chip("Hoy", fecha == hoyStr(), marca, tinta, tintaSuave, bordeFuerte, fFuerte) {
                        alCambiarFecha(hoyStr())
                    }
                }
                Spacer(Modifier.width(8.dp))
                Box(modifier = Modifier.weight(1f)) {
                    Chip("Mañana", fecha == sumarDias(1), marca, tinta, tintaSuave, bordeFuerte, fFuerte) {
                        alCambiarFecha(sumarDias(1))
                    }
                }
                Spacer(Modifier.width(8.dp))
                Box(modifier = Modifier.weight(1f)) {
                    val otra = fecha != hoyStr() && fecha != sumarDias(1)
                    Chip(if (otra) fechaLegible(fecha) else "Otro día", otra, marca, tinta,
                        tintaSuave, bordeFuerte, fFuerte) {
                        val p = fecha.split("-")
                        val c = Calendar.getInstance()
                        if (p.size == 3) {
                            c.set(p[0].toIntOrNull() ?: c.get(Calendar.YEAR),
                                (p[1].toIntOrNull() ?: 1) - 1,
                                p[2].toIntOrNull() ?: 1)
                        }
                        DatePickerDialog(
                            this@PendientesClienteSheet,
                            { _, a, m, d -> alCambiarFecha(aStr(a, m + 1, d)) },
                            c.get(Calendar.YEAR), c.get(Calendar.MONTH), c.get(Calendar.DAY_OF_MONTH)
                        ).show()
                    }
                }
            }

            // Hora
            Spacer(Modifier.height(14.dp))
            Etiqueta("HORA (OPCIONAL)", tintaSuave, fFuerte)
            Row(modifier = Modifier.fillMaxWidth().padding(top = 6.dp)) {
                Box(modifier = Modifier.weight(1f)) {
                    Chip(if (hora.isBlank()) "Sin hora" else hora, hora.isNotBlank(), marca,
                        tinta, tintaSuave, bordeFuerte, fFuerte) {
                        val c = Calendar.getInstance()
                        val p = hora.split(":")
                        TimePickerDialog(
                            this@PendientesClienteSheet,
                            { _, h, m -> alCambiarHora(String.format(Locale.US, "%02d:%02d", h, m)) },
                            p.getOrNull(0)?.toIntOrNull() ?: c.get(Calendar.HOUR_OF_DAY),
                            p.getOrNull(1)?.toIntOrNull() ?: 0,
                            true
                        ).show()
                    }
                }
                if (hora.isNotBlank()) {
                    Spacer(Modifier.width(8.dp))
                    Box(modifier = Modifier.weight(1f)) {
                        Chip("Quitar hora", false, marca, tinta, tintaSuave, bordeFuerte, fFuerte) {
                            alCambiarHora("")
                        }
                    }
                }
            }

            // Monto — solo para compromisos de pago
            if (tipo == "pago") {
                Spacer(Modifier.height(14.dp))
                Row(verticalAlignment = Alignment.Bottom) {
                    Etiqueta("MONTO QUE PROMETIÓ", tintaSuave, fFuerte)
                    Spacer(Modifier.weight(1f))
                    // La vista previa formateada. Va aquí y no dentro del
                    // campo para no tener que recolocar el cursor a mano.
                    if (monto.isNotBlank()) {
                        Text(
                            text = "$" + conComas(monto), color = tinta,
                            fontFamily = fMono, fontSize = 15.sp
                        )
                    }
                }
                Campo(
                    valor = monto, alCambiar = { alCambiarMonto(it.filter { ch -> ch.isDigit() }.take(9)) },
                    marcador = "Ej. 500", numerico = true, lineas = 1,
                    tinta = tinta, tintaSuave = tintaSuave, borde = bordeFuerte, marca = marca,
                    fuente = fMono,
                )
            }

            // Nota
            Spacer(Modifier.height(14.dp))
            Etiqueta("NOTA (OPCIONAL)", tintaSuave, fFuerte)
            Campo(
                valor = nota, alCambiar = alCambiarNota,
                marcador = "Lo que haga falta recordar…", numerico = false, lineas = 3,
                tinta = tinta, tintaSuave = tintaSuave, borde = bordeFuerte, marca = marca,
                fuente = fCuerpo,
            )

            Spacer(Modifier.height(16.dp))
            Boton(
                texto = if (guardando) "Guardando…" else "Guardar pendiente",
                fondoBoton = marca, tintaBoton = sobreMarca, bordeBoton = marca,
                fuente = fFuerte, alTocar = { if (!guardando) alGuardar() }
            )
            Spacer(Modifier.height(8.dp))
            Boton(
                texto = "Cancelar",
                fondoBoton = Color.Transparent, tintaBoton = tintaSuave,
                bordeBoton = Color.Transparent, fuente = fFuerte, alTocar = alCancelar
            )
        }
    }

    // ── Piezas ──────────────────────────────────────────────────────

    @Composable
    private fun Etiqueta(texto: String, color: Color, fuente: FontFamily) {
        Text(text = texto, color = color, fontFamily = fuente, fontSize = 10.5.sp)
    }

    /**
     * Campo de texto propio sobre BasicTextField, no OutlinedTextField.
     *
     * Mismo motivo que el botón del panel del día: los componentes de
     * material3 traen su propio esquema de color, y el tema de esta app
     * vive en XML heredando de MaterialComponents. Conciliar los dos es
     * trabajo del rediseño grande, no de una pantalla que solo necesita
     * un recuadro con texto dentro.
     */
    @Composable
    private fun Campo(
        valor: String, alCambiar: (String) -> Unit,
        marcador: String, numerico: Boolean, lineas: Int,
        tinta: Color, tintaSuave: Color, borde: Color, marca: Color,
        fuente: FontFamily,
    ) {
        Box(
            modifier = Modifier.fillMaxWidth().padding(top = 6.dp)
                .clip(RoundedCornerShape(10.dp))
                .border(BorderStroke(1.dp, borde), RoundedCornerShape(10.dp))
                .padding(horizontal = 12.dp, vertical = 10.dp)
                .heightIn(min = if (lineas > 1) 62.dp else 22.dp)
        ) {
            if (valor.isEmpty()) {
                Text(text = marcador, color = tintaSuave, fontFamily = fuente, fontSize = 14.sp)
            }
            BasicTextField(
                value = valor,
                onValueChange = alCambiar,
                textStyle = TextStyle(color = tinta, fontFamily = fuente, fontSize = 14.sp),
                cursorBrush = SolidColor(marca),
                singleLine = lineas == 1,
                maxLines = lineas,
                keyboardOptions = KeyboardOptions(
                    keyboardType = if (numerico) KeyboardType.Number else KeyboardType.Text
                ),
                modifier = Modifier.fillMaxWidth()
            )
        }
    }

    @Composable
    private fun Chip(
        texto: String, activo: Boolean,
        marca: Color, tinta: Color, tintaSuave: Color, borde: Color,
        fuente: FontFamily, alTocar: () -> Unit,
    ) {
        Box(
            modifier = Modifier.fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .border(BorderStroke(if (activo) 2.dp else 1.dp, if (activo) marca else borde),
                    RoundedCornerShape(10.dp))
                .clickable { alTocar() }
                .padding(vertical = 11.dp, horizontal = 6.dp),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = texto, color = if (activo) marca else tinta,
                fontFamily = fuente, fontSize = 12.5.sp,
                maxLines = 1, overflow = TextOverflow.Ellipsis
            )
        }
    }

    @Composable
    private fun Boton(
        texto: String, fondoBoton: Color, tintaBoton: Color, bordeBoton: Color,
        fuente: FontFamily, alTocar: () -> Unit,
    ) {
        Box(
            modifier = Modifier.fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(fondoBoton)
                .border(BorderStroke(1.dp, bordeBoton), RoundedCornerShape(10.dp))
                .clickable { alTocar() }
                .padding(vertical = 13.dp),
            contentAlignment = Alignment.Center
        ) {
            Text(text = texto, color = tintaBoton, fontFamily = fuente, fontSize = 14.sp)
        }
    }

    @Composable
    private fun Fila(
        item: Item, atenuado: Boolean,
        tinta: Color, tintaSuave: Color, superficie: Color, borde: Color,
        marca: Color, exito: Color, sobreExito: Color, peligro: Color, bordeFuerte: Color,
        fCuerpo: FontFamily, fFuerte: FontFamily, fMono: FontFamily,
    ) {
        val alerta = item.vencido && item.abierto
        Column(
            modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp)
                .alpha(if (atenuado) 0.55f else 1f)
                .clip(RoundedCornerShape(10.dp))
                .background(superficie)
                .border(BorderStroke(1.dp, if (alerta) peligro else borde), RoundedCornerShape(10.dp))
                .padding(horizontal = 12.dp, vertical = 11.dp)
        ) {
            Row(verticalAlignment = Alignment.Bottom) {
                Text(
                    text = item.tipoTxt,
                    color = if (item.tipo == "pago") marca else tintaSuave,
                    fontFamily = fFuerte, fontSize = 12.sp
                )
                if (item.montoTxt.isNotBlank()) {
                    Spacer(Modifier.width(8.dp))
                    Text(text = item.montoTxt, color = tinta, fontFamily = fMono, fontSize = 14.sp)
                }
                Spacer(Modifier.weight(1f))
                if (item.estadoTxt.isNotBlank()) {
                    Text(
                        text = item.estadoTxt,
                        color = if (item.estadoTxt == "Cumplió") exito else peligro,
                        fontFamily = fFuerte, fontSize = 11.5.sp
                    )
                }
            }
            Text(
                text = item.cuandoTxt,
                color = if (alerta) peligro else tintaSuave,
                fontFamily = fCuerpo, fontSize = 12.5.sp,
                modifier = Modifier.padding(top = 3.dp)
            )
            if (item.nota.isNotBlank()) {
                Text(
                    text = item.nota, color = tintaSuave,
                    fontFamily = fCuerpo, fontSize = 12.sp,
                    modifier = Modifier.padding(top = 5.dp)
                )
            }

            Spacer(Modifier.height(10.dp))
            if (item.abierto) {
                Row(modifier = Modifier.fillMaxWidth()) {
                    Box(modifier = Modifier.weight(1f)) {
                        Boton("Cumplió", exito, sobreExito, exito, fFuerte) {
                            emitir("cerrar", mapOf("key" to item.key, "estado" to "cumplido"))
                        }
                    }
                    Spacer(Modifier.width(8.dp))
                    Box(modifier = Modifier.weight(1f)) {
                        Boton("No cumplió", Color.Transparent, tinta, bordeFuerte, fFuerte) {
                            emitir("cerrar", mapOf("key" to item.key, "estado" to item.estadoCierre))
                        }
                    }
                }
            } else {
                Boton("Reabrir", Color.Transparent, tinta, bordeFuerte, fFuerte) {
                    emitir("reabrir", mapOf("key" to item.key))
                }
            }
            Spacer(Modifier.height(6.dp))
            // Borrar existe también en los cerrados: una prueba hecha
            // sobre un cliente real dejaba un incumplimiento falso pegado
            // para siempre, y de ahí a los mensajes que genera la IA.
            //
            // LA CONFIRMACIÓN SE PIDE AQUÍ, en Kotlin, y no en JS. El
            // modal HTML usaba confirm() del navegador, pero con esta
            // pantalla encima el WebView queda debajo: ese diálogo sería
            // invisible y el pendiente se borraría de un solo toque sin
            // que nadie preguntara nada. Es el mismo motivo por el que
            // los avisos de error van por Toast nativo.
            Boton("Borrar", Color.Transparent, peligro, Color.Transparent, fFuerte) {
                confirmarBorrado(item)
            }
        }
    }
}
