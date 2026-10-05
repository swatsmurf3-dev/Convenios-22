package mx.controla.convau

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.appcompat.app.AppCompatActivity
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.colorResource
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.getcapacitor.JSObject
import org.json.JSONArray
import org.json.JSONObject

/**
 * ═══════════════════════════════════════════════════════════════════
 * PanelPendientesSheet — la lista del día, y la PANTALLA PILOTO DE
 * JETPACK COMPOSE del proyecto (paso 4 del plan de compromisos)
 * ═══════════════════════════════════════════════════════════════════
 *
 * QUÉ ES
 * Lo que hay que atender hoy: compromisos de pago y notas con fecha,
 * incluidos los que se pasaron de día. Se abre tocando la campana
 * desde cualquier pantalla y se dibuja encima de ella.
 *
 * POR QUÉ ESTA ES LA PILOTO
 * Es la pantalla más chica que tiene lista + detalle + acciones. Si el
 * andamiaje de Compose que habilitó el paso 1 falla, falla aquí, donde
 * revertir cuesta un archivo — y no en Cartera con 400 clientes. El
 * resto del proyecto sigue en vistas XML y nada más migra hasta que
 * esto pruebe en campo que compila, abre y responde.
 *
 * QUÉ DECIDE Y QUÉ NO — `JS calcula, Kotlin presenta`
 * Todo el contenido llega ya calculado y ya formateado desde
 * compromisos.js vía CampanaPlugin.setPendientes (el contrato completo
 * está en la cabecera de ese archivo). Aquí no se consulta Firebase,
 * no se formatea dinero, no se arma una fecha legible y no se decide
 * qué cuenta como "de hoy". Las cuatro acciones que cambian datos o
 * abren otra pantalla se emiten a JS como evento "panelAccion".
 *
 * DESDE LA v418, con la compuerta de PendientesDirectos abierta, el
 * contenido lo arma Kotlin (PendientesContrato, comparado contra el de
 * JS) y Cumplió / No cumplió / Reabrir los escribe Kotlin: emitir() se
 * los pasa primero a PendientesDirectos.accionPanel. Esta pantalla no
 * cambia: recibe el mismo JSON por recibirDatos, venga de quien venga.
 *
 * La ÚNICA que no pasa por JS es Llamar: es un Intent de marcado puro,
 * sin lógica de negocio en medio — el mismo criterio que ya siguen Hoy
 * y Cartera. Y es ACTION_DIAL, no ACTION_CALL: el marcador prellenado
 * no exige el permiso peligroso CALL_PHONE, y los permisos peligrosos
 * no se fusionan solos en el manifest de este proyecto. El toque final
 * de la llamada lo da el gestor.
 *
 * EL DETALLE NO ES OTRA PANTALLA
 * Tocar un renglón reemplaza el contenido por el detalle, con flecha
 * para volver. No se apila una Activity sobre otra: en Android eso se
 * ve mal y enreda el botón de atrás. El BackHandler hace que atrás
 * regrese primero a la lista y solo después cierre el panel.
 *
 * EL CIERRE ES OPTIMISTA, CON UNA SOLA FUENTE DE VERDAD
 * Al tocar "Cumplió" el renglón se mueve a resueltos al instante
 * (cierresLocales) y el evento viaja a JS. Cuando llega el siguiente
 * payload, los ajustes locales SE DESCARTAN enteros: lo que manda JS
 * es siempre la verdad completa, nunca se fusiona. Si el guardado
 * falló, JS reenvía el payload sin el cambio y avisa con un Toast
 * (CampanaPlugin.avisar) — el renglón regresa solo a su lugar. Así no
 * existen dos estados de la misma lista esperando a desincronizarse,
 * que es el problema que ya costó una corrección en la campana.
 *
 * SI ESTO NO ABRE
 * CampanaPlugin captura el fallo de abrir() y emite "campanaTocada":
 * el modal HTML del WebView toma el relevo. La piloto puede fallar sin
 * dejar al gestor sin panel.
 *
 * NOTA SOBRE LA TIPOGRAFÍA
 * En el CI, inter_semibold.ttf es una copia de inter_regular (ver el
 * paso de fuentes del workflow). Por eso la jerarquía visual de esta
 * pantalla se apoya en TAMAÑO y COLOR, no en el peso: si algún día se
 * incorpora la negrita real, todo se ve mejor sin tocar una línea.
 */
class PanelPendientesSheet : AppCompatActivity() {

    companion object {

        /**
         * El contenido vigente, tal como lo mandó JS. Vive en el objeto
         * y no en la Activity por la misma razón que
         * HoySheet.datosPendientes: el payload no viaja en el Intent
         * (límite del Binder) y tiene que sobrevivir a que Android
         * destruya y recree la pantalla.
         */
        @Volatile private var datosJson: String = ""

        @Volatile
        private var instanciaAbierta: PanelPendientesSheet? = null

        fun yaEstaAbierta(): Boolean {
            val inst = instanciaAbierta ?: return false
            return !inst.isFinishing && !inst.isDestroyed
        }

        /**
         * JS mandó contenido nuevo: se guarda y, si el panel está
         * abierto, se repinta. En Compose no hay que avisarle a ningún
         * adapter: cambiar el estado ES repintar.
         */
        fun recibirDatos(json: String) {
            datosJson = json
            val inst = instanciaAbierta ?: return
            inst.runOnUiThread { inst.estadoJson.value = json }
        }

        /**
         * El pendiente que hay que mostrar EN DETALLE al abrir, en vez
         * de la lista. Lo pide JS cuando el gestor toca una
         * notificación: el destino tiene que ser el mismo que tocar ese
         * renglón en la lista, no la lista entera.
         *
         * Se limpia en cuanto se consume (ver PantallaPanel) para que
         * un cierre y reapertura posterior no vuelva a saltar solo al
         * detalle de un pendiente viejo.
         */
        internal val pedidoDetalle = mutableStateOf("")

        @Volatile private var keyPendienteDeAbrir: String = ""

        fun abrir(desde: Activity, key: String = "") {
            // v418: con la compuerta abierta, el contenido lo arma Kotlin
            // en este momento (PendientesDirectos), no el último de JS.
            PendientesDirectos.antesDeAbrirPanel()
            if (yaEstaAbierta()) {
                // Ya abierto: no se lanza otra Activity, solo se mueve
                // la selección a donde pidió JS.
                if (key.isNotBlank()) {
                    instanciaAbierta?.runOnUiThread { pedidoDetalle.value = key }
                }
                return
            }
            keyPendienteDeAbrir = key
            // Doble toque: la campana es un botón flotante y se toca
            // dos veces con facilidad caminando.
            if (!ShellNav.puedeLanzar("PanelPendientesSheet")) return
            desde.startActivity(Intent(desde, PanelPendientesSheet::class.java))
        }

        /**
         * Cierra desde fuera. Evita una Activity huérfana si algo la
         * cierra del lado HTML — cerrar sesión, sobre todo. Mismo caso
         * que cerrarHoy() y cerrarCartera().
         */
        fun cerrarSiEstaAbierta() {
            instanciaAbierta?.runOnUiThread { instanciaAbierta?.finish() }
        }
    }

    /** Estado observable que alimenta la composición. */
    internal val estadoJson = mutableStateOf("")

    override fun onCreate(savedInstanceState: Bundle?) {
        // Esta pantalla no pasa por ShellNav.instalar(), así que
        // engancha aquí el seguimiento de actividades. Sin saber qué
        // pantalla está encima, las hojas se muestran detrás de ella.
        ShellNav.seguirActividades(this)

        // setTheme ANTES de super.onCreate, igual que todas las
        // pantallas nativas: sin esto la Activity se infla con el tema
        // genérico y AppCompat truena.
        setTheme(if (Gala.PENDIENTES) R.style.Theme_ConvAU_Gala else R.style.Theme_ConvAU)  // v440
        super.onCreate(savedInstanceState)
        // v419: restaurada por Android sin la app detrás → se relanza la app (ArranqueNativo).
        if (ArranqueNativo.relanzarSiRestauradaSinApp(this, savedInstanceState)) return
        instanciaAbierta = this
        estadoJson.value = datosJson
        // Se traslada aquí y se vacía la variable de arranque: si
        // Android destruye y recrea la pantalla, no debe volver a
        // saltar sola al detalle.
        pedidoDetalle.value = keyPendienteDeAbrir
        keyPendienteDeAbrir = ""
        try {
            setContent { PantallaPanel() }
        } catch (e: Throwable) {
            // El respaldo de los respaldos: si el runtime de Compose no
            // levanta ni para componer, se cede el turno al modal HTML
            // y esta pantalla se retira sin ruido.
            CampanaPlugin.emitirEvento("campanaTocada", JSObject())
            finish()
        }
    }

    override fun onDestroy() {
        if (instanciaAbierta === this) instanciaAbierta = null
        super.onDestroy()
    }

    // ── Modelo ──────────────────────────────────────────────────────
    // Espejo exacto del ItemJson del contrato. data class y no
    // JSONObject suelto porque el copy() de abajo es lo que permite
    // mover un renglón de lista sin tocar el original.

    private data class Item(
        val key: String,
        val clienteKey: String,
        val tipo: String,
        val nombre: String,
        val tipoTxt: String,
        val cuandoTxt: String,
        val montoTxt: String,
        val nota: String,
        val telefono: String,
        val diaPagoTxt: String,
        val vencido: Boolean,
        val abierto: Boolean,
        val estadoTxt: String,
        val estadoCierre: String,
    )

    private data class Modelo(val abiertos: List<Item>, val resueltos: List<Item>)

    private fun parsearItem(o: JSONObject) = Item(
        key = o.optString("key"),
        clienteKey = o.optString("clienteKey"),
        tipo = o.optString("tipo", "pago"),
        nombre = o.optString("nombre", "Cliente"),
        tipoTxt = o.optString("tipoTxt"),
        cuandoTxt = o.optString("cuandoTxt"),
        montoTxt = o.optString("montoTxt"),
        nota = o.optString("nota"),
        telefono = o.optString("telefono"),
        diaPagoTxt = o.optString("diaPagoTxt"),
        vencido = o.optBoolean("vencido", false),
        abierto = o.optBoolean("abierto", true),
        estadoTxt = o.optString("estadoTxt"),
        estadoCierre = o.optString("estadoCierre", "incumplido"),
    )

    private fun parsear(json: String): Modelo {
        if (json.isBlank()) return Modelo(emptyList(), emptyList())
        return try {
            val raiz = JSONObject(json)
            fun lista(nombre: String): List<Item> {
                val arr = raiz.optJSONArray(nombre) ?: JSONArray()
                val salida = ArrayList<Item>(arr.length())
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val it = parsearItem(o)
                    // Sin key no hay forma de cerrarlo ni de darle
                    // identidad estable a LazyColumn: se descarta.
                    if (it.key.isNotBlank()) salida.add(it)
                }
                return salida
            }
            Modelo(lista("abiertos"), lista("resueltos"))
        } catch (e: Throwable) {
            // Un payload malformado pinta el panel vacío, no tira la
            // pantalla: "Nada pendiente hoy" es recuperable; un crash
            // en la pantalla piloto de Compose no lo es.
            Modelo(emptyList(), emptyList())
        }
    }

    /**
     * Etiqueta del estado optimista, con LAS MISMAS palabras que usa
     * compromisos.js. Solo se ve el instante entre el toque y el eco de
     * Firebase; en cuanto llega el payload real, manda el suyo.
     */
    private fun etiquetaLocal(estado: String) = when (estado) {
        "cumplido" -> "Cumplió"
        "incumplido" -> "No cumplió"
        "vencido" -> "Venció"
        else -> ""
    }

    // ── Salida hacia JS ─────────────────────────────────────────────

    private fun emitir(accion: String, item: Item, estado: String = "") {
        // v418: con la compuerta abierta, Cumplió / No cumplió / Reabrir
        // los escribe Kotlin (PendientesDirectos) y JS no se entera.
        if (PendientesDirectos.accionPanel(accion, item.key, estado)) return
        CampanaPlugin.emitirEvento("panelAccion", JSObject().apply {
            put("accion", accion)
            put("key", item.key)
            put("clienteKey", item.clienteKey)
            put("estado", estado)
        })
    }

    private fun marcar(telefono: String) {
        if (telefono.isBlank()) return
        try {
            startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$telefono")))
        } catch (err: Throwable) {
            // Un teléfono sin app de marcado es raro pero posible en
            // tablets. No hay nada que hacer y no vale un crash.
            Traza.anota("PanelPendientesSheet.marcar", err)
        }
    }

    // ── Pantalla ────────────────────────────────────────────────────

    @Composable
    private fun PantallaPanel() {
        // Paleta SIEMPRE desde colors_convau.xml, nunca un hex suelto.
        // Es la única fuente de color de toda pantalla nativa, y esta,
        // por ser la piloto, no va a ser la que rompa la regla.
        val fondo = colorResource(if (Gala.PENDIENTES) R.color.gala_fondo else R.color.cau_background)
        val superficie = colorResource(if (Gala.PENDIENTES) R.color.gala_plano else R.color.cau_surface)
        val tinta = colorResource(if (Gala.PENDIENTES) R.color.gala_tinta else R.color.cau_on_surface)
        val tintaSuave = colorResource(if (Gala.PENDIENTES) R.color.gala_tenue else R.color.cau_on_surface_muted)
        val borde = colorResource(if (Gala.PENDIENTES) R.color.gala_borde else R.color.cau_outline)
        val bordeFuerte = colorResource(if (Gala.PENDIENTES) R.color.gala_borde_fuerte else R.color.cau_outline_variant)
        val marca = colorResource(if (Gala.PENDIENTES) R.color.gala_oro else R.color.cau_primary)
        val exito = colorResource(if (Gala.PENDIENTES) R.color.gala_salvia else R.color.cau_exito)
        val sobreExito = colorResource(if (Gala.PENDIENTES) R.color.gala_fondo else R.color.cau_on_exito)
        val peligro = colorResource(if (Gala.PENDIENTES) R.color.gala_rosa else R.color.cau_peligro)

        val fuenteTitulo = FontFamily(Font(if (Gala.PENDIENTES) R.font.gala_serif else R.font.barlow_condensed_semibold))
        val fuenteCuerpo = FontFamily(Font(if (Gala.PENDIENTES) R.font.gala_sans else R.font.inter_regular))
        val fuenteFuerte = FontFamily(Font(if (Gala.PENDIENTES) R.font.gala_sans_semi else R.font.inter_semibold))
        val fuenteMono = FontFamily(Font(if (Gala.PENDIENTES) R.font.gala_mono else R.font.dm_mono_regular))

        val json by estadoJson
        val modelo = remember(json) { parsear(json) }

        // Cierres y reaperturas hechos aquí que Firebase todavía no
        // confirma. key -> estado nuevo ('cumplido', 'incumplido',
        // 'vencido', o 'pendiente' si fue reabrir).
        val cierresLocales = remember { mutableStateMapOf<String, String>() }

        var seleccionKey by remember { mutableStateOf<String?>(null) }

        // Cada payload nuevo ES la verdad completa: los ajustes locales
        // se descartan. Si el cambio se guardó, el payload ya lo trae;
        // si falló, así es como el renglón vuelve solo a su lugar.
        LaunchedEffect(json) { cierresLocales.clear() }

        val abiertos = modelo.abiertos.filter { cierresLocales[it.key] == null } +
            modelo.resueltos
                .filter { cierresLocales[it.key] == "pendiente" }
                .map { it.copy(abierto = true, estadoTxt = if (it.vencido) "Se pasó" else "") }

        val resueltos = modelo.resueltos.filter { cierresLocales[it.key] != "pendiente" } +
            modelo.abiertos
                .filter { cierresLocales[it.key] != null && cierresLocales[it.key] != "pendiente" }
                .map { it.copy(abierto = false, estadoTxt = etiquetaLocal(cierresLocales[it.key] ?: "")) }

        val seleccion = (abiertos + resueltos).firstOrNull { it.key == seleccionKey }

        // Si el pendiente abierto en detalle desaparece del payload
        // —lo borraron desde la ficha o desde otro teléfono— la llave
        // se suelta. Sin esto quedaría guardada y, si el registro
        // volviera a aparecer, la pantalla saltaría sola al detalle.
        LaunchedEffect(seleccion, seleccionKey) {
            if (seleccionKey != null && seleccion == null) seleccionKey = null
        }

        // Una notificación tocada pide un detalle concreto. Se aplica
        // y se vacía en el acto: dejarlo puesto haría que cualquier
        // recomposición posterior volviera a forzar esa selección y el
        // gestor no podría regresar a la lista.
        val pedido by pedidoDetalle
        LaunchedEffect(pedido) {
            if (pedido.isNotBlank()) {
                seleccionKey = pedido
                pedidoDetalle.value = ""
            }
        }

        // Atrás regresa del detalle a la lista; solo desde la lista
        // cierra el panel. Sin esto, atrás en el detalle mataría la
        // pantalla entera — el enredo que el diseño de "detalle que
        // reemplaza, no que se apila" vino justamente a evitar.
        BackHandler(enabled = seleccion != null) { seleccionKey = null }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(fondo)
        ) {
            // Tirador, como el modal-drag-handle del HTML: la seña de
            // que esto está ENCIMA de algo, no que es un lugar nuevo.
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 10.dp),
                contentAlignment = Alignment.Center
            ) {
                Box(
                    modifier = Modifier
                        .width(38.dp)
                        .height(4.dp)
                        .clip(RoundedCornerShape(2.dp))
                        .background(bordeFuerte)
                )
            }

            Encabezado(
                seleccion = seleccion,
                cuantosAbiertos = abiertos.size,
                tinta = tinta, tintaSuave = tintaSuave,
                fuenteTitulo = fuenteTitulo, fuenteCuerpo = fuenteCuerpo,
                alVolver = { seleccionKey = null },
                alCerrarPanel = { finish() },
            )

            if (seleccion != null) {
                Detalle(
                    item = seleccion,
                    tinta = tinta, tintaSuave = tintaSuave, superficie = superficie,
                    borde = borde, bordeFuerte = bordeFuerte, marca = marca,
                    exito = exito, sobreExito = sobreExito, peligro = peligro,
                    fuenteCuerpo = fuenteCuerpo, fuenteFuerte = fuenteFuerte,
                    fuenteMono = fuenteMono,
                    alCerrar = { estado ->
                        cierresLocales[seleccion.key] = estado
                        seleccionKey = null
                        emitir("cerrar", seleccion, estado)
                    },
                    alReabrir = {
                        cierresLocales[seleccion.key] = "pendiente"
                        seleccionKey = null
                        emitir("reabrir", seleccion)
                    },
                    // Escribirle y Ver ficha abren otra pantalla: el
                    // panel se retira para no quedar encima de ella.
                    alEscribir = { emitir("escribir", seleccion); finish() },
                    alLlamar = { marcar(seleccion.telefono) },
                    alFicha = { emitir("ficha", seleccion); finish() },
                )
            } else {
                Lista(
                    abiertos = abiertos, resueltos = resueltos,
                    tinta = tinta, tintaSuave = tintaSuave, superficie = superficie,
                    borde = borde, marca = marca, exito = exito, peligro = peligro,
                    fuenteCuerpo = fuenteCuerpo, fuenteFuerte = fuenteFuerte,
                    fuenteMono = fuenteMono,
                    alTocar = { seleccionKey = it.key },
                )
            }
        }
    }

    @Composable
    private fun Encabezado(
        seleccion: Item?,
        cuantosAbiertos: Int,
        tinta: Color, tintaSuave: Color,
        fuenteTitulo: FontFamily, fuenteCuerpo: FontFamily,
        alVolver: () -> Unit,
        alCerrarPanel: () -> Unit,
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 16.dp, end = 6.dp, top = 8.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (seleccion != null) {
                Text(
                    text = "←",
                    color = tinta,
                    fontSize = 22.sp,
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .clickable { alVolver() }
                        // Área de toque cómoda con una mano en la
                        // calle: el padding va DESPUÉS del clickable
                        // para que forme parte de lo tocable.
                        .padding(horizontal = 10.dp, vertical = 6.dp)
                )
                Spacer(Modifier.width(6.dp))
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = seleccion?.nombre ?: "Pendientes de hoy",
                    color = tinta,
                    fontFamily = fuenteTitulo,
                    fontSize = 24.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                if (seleccion == null) {
                    Text(
                        text = if (cuantosAbiertos == 1) "1 sin resolver"
                        else "$cuantosAbiertos sin resolver",
                        color = tintaSuave,
                        fontFamily = fuenteCuerpo,
                        fontSize = 12.5.sp
                    )
                }
            }
            Text(
                text = "✕",
                color = tintaSuave,
                fontSize = 18.sp,
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .clickable { alCerrarPanel() }
                    .padding(horizontal = 14.dp, vertical = 10.dp)
            )
        }
    }

    @Composable
    private fun Lista(
        abiertos: List<Item>, resueltos: List<Item>,
        tinta: Color, tintaSuave: Color, superficie: Color, borde: Color,
        marca: Color, exito: Color, peligro: Color,
        fuenteCuerpo: FontFamily, fuenteFuerte: FontFamily, fuenteMono: FontFamily,
        alTocar: (Item) -> Unit,
    ) {
        if (abiertos.isEmpty() && resueltos.isEmpty()) {
            Vacio("Nada pendiente hoy.", tintaSuave, fuenteCuerpo)
            return
        }
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 14.dp, end = 14.dp, top = 6.dp, bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (abiertos.isEmpty()) {
                // Distinto de "nada pendiente": aquí SÍ hubo trabajo y
                // ya está hecho. Vale la pena que se note.
                item(key = "todo-resuelto") {
                    Text(
                        text = "Todo resuelto por hoy.",
                        color = exito,
                        fontFamily = fuenteFuerte,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(vertical = 14.dp)
                    )
                }
            }
            items(abiertos, key = { it.key }) { item ->
                Renglon(
                    item = item, atenuado = false,
                    tinta = tinta, tintaSuave = tintaSuave, superficie = superficie,
                    borde = borde, marca = marca, exito = exito, peligro = peligro,
                    fuenteCuerpo = fuenteCuerpo, fuenteFuerte = fuenteFuerte,
                    fuenteMono = fuenteMono, alTocar = alTocar,
                )
            }
            if (resueltos.isNotEmpty()) {
                item(key = "titulo-resueltos") {
                    Text(
                        text = "Resueltos hoy",
                        color = tintaSuave,
                        fontFamily = fuenteFuerte,
                        fontSize = 12.sp,
                        modifier = Modifier.padding(top = 12.dp, bottom = 2.dp)
                    )
                }
                items(resueltos, key = { it.key }) { item ->
                    Renglon(
                        item = item, atenuado = true,
                        tinta = tinta, tintaSuave = tintaSuave, superficie = superficie,
                        borde = borde, marca = marca, exito = exito, peligro = peligro,
                        fuenteCuerpo = fuenteCuerpo, fuenteFuerte = fuenteFuerte,
                        fuenteMono = fuenteMono, alTocar = alTocar,
                    )
                }
            }
        }
    }

    @Composable
    private fun Vacio(texto: String, tintaSuave: Color, fuenteCuerpo: FontFamily) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text(text = texto, color = tintaSuave, fontFamily = fuenteCuerpo, fontSize = 13.sp)
        }
    }

    @Composable
    private fun Renglon(
        item: Item, atenuado: Boolean,
        tinta: Color, tintaSuave: Color, superficie: Color, borde: Color,
        marca: Color, exito: Color, peligro: Color,
        fuenteCuerpo: FontFamily, fuenteFuerte: FontFamily, fuenteMono: FontFamily,
        alTocar: (Item) -> Unit,
    ) {
        // Borde rojo SOLO si está vencido Y sigue abierto: un "Se pasó"
        // ya resuelto dejó de ser una alerta. Y el color nunca va solo,
        // lo acompaña el texto del estado — regla dura de toda la app.
        val alerta = item.vencido && item.abierto
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .alpha(if (atenuado) 0.55f else 1f)
                .clip(RoundedCornerShape(10.dp))
                .background(superficie)
                .border(BorderStroke(1.dp, if (alerta) peligro else borde), RoundedCornerShape(10.dp))
                .clickable { alTocar(item) }
                .padding(horizontal = 12.dp, vertical = 11.dp)
        ) {
            // El nombre va SOLO en su renglón. Con el tipo y el monto en
            // la misma línea, un nombre de cuatro palabras —los hay—
            // empujaba la etiqueta a un renglón huérfano alineado a la
            // derecha, que se leía como si fuera otra cosa. Es la
            // lección del panel HTML y aquí se respeta desde el inicio.
            Text(
                text = item.nombre,
                color = tinta,
                fontFamily = fuenteFuerte,
                fontSize = 14.sp,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 3.dp),
                verticalAlignment = Alignment.Bottom
            ) {
                Text(
                    text = item.tipoTxt,
                    color = if (item.tipo == "pago") marca else tintaSuave,
                    fontFamily = fuenteCuerpo,
                    fontSize = 11.sp
                )
                if (item.montoTxt.isNotBlank()) {
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = item.montoTxt,
                        color = tinta,
                        fontFamily = fuenteMono,
                        fontSize = 13.sp
                    )
                }
                Spacer(Modifier.weight(1f))
                if (item.estadoTxt.isNotBlank()) {
                    Text(
                        text = item.estadoTxt,
                        color = if (item.estadoTxt == "Cumplió") exito else peligro,
                        fontFamily = fuenteFuerte,
                        fontSize = 11.5.sp
                    )
                }
            }
            Text(
                text = item.cuandoTxt,
                color = if (alerta) peligro else tintaSuave,
                fontFamily = fuenteCuerpo,
                fontSize = 12.sp,
                modifier = Modifier.padding(top = 3.dp)
            )
        }
    }

    @Composable
    private fun Detalle(
        item: Item,
        tinta: Color, tintaSuave: Color, superficie: Color, borde: Color,
        bordeFuerte: Color, marca: Color, exito: Color, sobreExito: Color, peligro: Color,
        fuenteCuerpo: FontFamily, fuenteFuerte: FontFamily, fuenteMono: FontFamily,
        alCerrar: (String) -> Unit,
        alReabrir: () -> Unit,
        alEscribir: () -> Unit,
        alLlamar: () -> Unit,
        alFicha: () -> Unit,
    ) {
        val alerta = item.vencido && item.abierto
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 30.dp)
        ) {
            item(key = "datos") {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(superficie)
                        .border(
                            BorderStroke(1.dp, if (alerta) peligro else borde),
                            RoundedCornerShape(10.dp)
                        )
                        .padding(14.dp)
                ) {
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text(
                            text = item.tipoTxt,
                            color = if (item.tipo == "pago") marca else tintaSuave,
                            fontFamily = fuenteFuerte,
                            fontSize = 12.sp
                        )
                        Spacer(Modifier.weight(1f))
                        if (item.estadoTxt.isNotBlank()) {
                            Text(
                                text = item.estadoTxt,
                                color = if (item.estadoTxt == "Cumplió") exito else peligro,
                                fontFamily = fuenteFuerte,
                                fontSize = 12.sp
                            )
                        }
                    }
                    if (item.montoTxt.isNotBlank()) {
                        // El monto en grande y en mono: es la cifra que
                        // el gestor va a cotejar contra lo que entró.
                        Text(
                            text = item.montoTxt,
                            color = tinta,
                            fontFamily = fuenteMono,
                            fontSize = 26.sp,
                            modifier = Modifier.padding(top = 8.dp)
                        )
                    }
                    Text(
                        text = item.cuandoTxt,
                        color = if (alerta) peligro else tinta,
                        fontFamily = fuenteCuerpo,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(top = 6.dp)
                    )
                    if (item.diaPagoTxt.isNotBlank()) {
                        // El dato que cambia cómo lo abordas: si además
                        // le toca cobro esta semana, una sola visita
                        // resuelve las dos cosas.
                        Text(
                            text = item.diaPagoTxt,
                            color = tintaSuave,
                            fontFamily = fuenteCuerpo,
                            fontSize = 12.5.sp,
                            modifier = Modifier.padding(top = 4.dp)
                        )
                    }
                    if (item.nota.isNotBlank()) {
                        Text(
                            text = item.nota,
                            color = tintaSuave,
                            fontFamily = fuenteCuerpo,
                            fontSize = 12.5.sp,
                            modifier = Modifier.padding(top = 10.dp)
                        )
                    }
                }
            }

            item(key = "acciones") {
                Column(modifier = Modifier.padding(top = 14.dp)) {
                    if (item.abierto) {
                        // Jerarquía §5: "Cumplió" es la acción que
                        // avanza el trabajo y la única en verde —
                        // verde = cobrado/cumplido, aquí y en toda la
                        // app. "No cumplió" es Outlined: misma
                        // importancia de uso, distinta consecuencia.
                        BotonPanel("Cumplió", exito, sobreExito, exito, fuenteFuerte) {
                            alCerrar("cumplido")
                        }
                        Spacer(Modifier.height(8.dp))
                        // El estado que manda "No cumplió" lo decidió
                        // JS (estadoCierre): 'incumplido' para un pago,
                        // 'vencido' para una nota, porque la nota no
                        // reprocha nada. Kotlin solo lo devuelve.
                        BotonPanel("No cumplió", Color.Transparent, tinta, bordeFuerte, fuenteFuerte) {
                            alCerrar(item.estadoCierre)
                        }
                    } else {
                        // Reabrir existe porque "Cumplió" y "No cumplió"
                        // se tocan con una mano en la calle y
                        // equivocarse es cuestión de un dedo. Y aquí
                        // equivocarse no es cosmético: un 'incumplido'
                        // falso entra al prompt del paso 6 y hace que el
                        // mensaje le eche en cara al cliente un acuerdo
                        // que sí cumplió.
                        BotonPanel("Reabrir", Color.Transparent, tinta, bordeFuerte, fuenteFuerte) {
                            alReabrir()
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(modifier = Modifier.fillMaxWidth()) {
                        Box(modifier = Modifier.weight(1f)) {
                            BotonPanel("Escribirle", Color.Transparent, tinta, bordeFuerte, fuenteFuerte) {
                                alEscribir()
                            }
                        }
                        // Sin teléfono no hay botón, en vez de un botón
                        // que no hace nada: el gestor no descubre el
                        // dato faltante a base de tocar.
                        if (item.telefono.isNotBlank()) {
                            Spacer(Modifier.width(8.dp))
                            Box(modifier = Modifier.weight(1f)) {
                                BotonPanel("Llamar", Color.Transparent, tinta, bordeFuerte, fuenteFuerte) {
                                    alLlamar()
                                }
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    // Terciaria, sin consecuencia: estilo Texto.
                    BotonPanel("Ver ficha", Color.Transparent, tintaSuave, Color.Transparent, fuenteFuerte) {
                        alFicha()
                    }
                }
            }
        }
    }

    /**
     * Botón propio en vez del Button de material3.
     *
     * Los cuatro estilos del sistema de diseño (Filled / Tonal /
     * Outlined / Texto) se expresan con fondo + tinta + borde, y así
     * esta pantalla no depende de que el tema Material del XML y el
     * MaterialTheme de Compose digan lo mismo. No lo dicen — el XML
     * hereda de MaterialComponents y Compose traería su propio esquema
     * — y conciliarlos es trabajo del rediseño grande, no de la piloto.
     */
    @Composable
    private fun BotonPanel(
        texto: String,
        fondo: Color, tinta: Color, borde: Color,
        fuente: FontFamily,
        alTocar: () -> Unit,
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(fondo)
                .border(BorderStroke(1.dp, borde), RoundedCornerShape(10.dp))
                .clickable { alTocar() }
                .padding(vertical = 13.dp),
            contentAlignment = Alignment.Center
        ) {
            Text(text = texto, color = tinta, fontFamily = fuente, fontSize = 14.sp)
        }
    }
}
