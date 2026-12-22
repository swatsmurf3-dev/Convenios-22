package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * OCULTAR DATOS SENSIBLES (v558, Gala.PRIVACIDAD)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Con «Ocultar datos sensibles» encendido en Ajustes, de cada cliente solo
 * quedan su NOMBRE, su TELÉFONO, su NÚMERO DE CLIENTE y su DIRECCIÓN (con
 * su zona, que es la colonia). Lo demás —requerido, sugerido, campaña,
 * abonos, días de atraso, convenio, estado, notas, mensajes, pendientes—
 * no sale: no se tapa con puntitos, se quita.
 *
 * Es solo PRESENTACIÓN (CLAUDE.md §1, excepción 1): lo que se guarda en
 * Firebase, los filtros y las cuentas siguen con todo. Por eso esto recibe
 * lo que la pantalla iba a pintar y devuelve lo mismo sin lo sensible;
 * nadie lo usa para escribir ni para calcular.
 *
 * Puro y con JUnit (PrivadoTest): ahí se comprueba que no se escape una
 * cifra, un estado ni unos días de atraso. Si está encendida lo dice
 * GalaEstado.privado(ctx).
 */
object Privado {

    // ── La fila de Ajustes ──────────────────────────────────────────

    const val CLAVE = "privacidad"
    const val CLAVE_CAMBIAR = "privacidadCambiar"
    const val ICONO = "privacidad"
    const val TITULO = "Ocultar datos sensibles"

    fun fila(encendido: Boolean): Map<String, Any?> = linkedMapOf(
        "tipo" to "fila", "clave" to CLAVE, "icono" to ICONO, "titulo" to TITULO,
        "sub" to (if (encendido) "Encendido: de cada cliente solo se ve nombre, teléfono, número y dirección"
            else "Apagado: se ve todo lo de cada cliente"),
        "navega" to false, "tocable" to false,
        "boton" to linkedMapOf("texto" to (if (encendido) "Apagar" else "Encender"), "clave" to CLAVE_CAMBIAR),
    )

    /**
     * La pestaña Mensajes sin el Centro de envío: ahí cada cliente va con su
     * cifra y su mensaje escrito. Se quita también su rótulo si queda solo.
     */
    fun mensajes(filas: List<Map<String, Any?>>): List<Map<String, Any?>> {
        val sin = filas.filterNot { it["tipo"] == "fila" && it["clave"] == "envio" }
        return sin.filterIndexed { i, f -> f["tipo"] != "seccion" || sin.getOrNull(i + 1)?.get("tipo") == "fila" }
    }

    // ── La zona ─────────────────────────────────────────────────────

    /**
     * La zona que se puede enseñar. «Cambio de domicilio» no es un lugar, es
     * un estado (No contactar): sale la zona original, o «Sin zona».
     */
    fun zona(zona: String, original: String = ""): String {
        val z = zona.trim()
        if (z != FichaAcciones.ZONA_NC) return z
        return original.trim().takeIf { it != FichaAcciones.ZONA_NC } ?: ""
    }

    /** «Mainero · 138 días» → «Mainero». Sin nada que dejar, «Sin zona». */
    fun lugar(meta: String): String = meta.split(SEPARADOR).map { it.trim() }
        .filter { it.isNotEmpty() && !DIAS.containsMatchIn(it) && it != FichaAcciones.ZONA_NC }
        .joinToString(SEPARADOR).ifEmpty { ClientesGala.SIN_ZONA_TEXTO }

    // ── Hoy ─────────────────────────────────────────────────────────

    /** Los convenios del día van en su propia zona: con la opción encendida no dice que lo son. */
    const val ZONA_DE_HOY = "También hoy"

    fun cliente(c: HoyGala.Cliente): HoyGala.Cliente = c.copy(
        // «SIN TEL.» habla del teléfono y se queda; «RUTA» es su estado.
        etiquetas = c.etiquetas.filter { it.tipo == "sinTel" },
        ruta = false, detalleCobro = "", nota = "", notaOro = false,
    )

    fun parada(p: HoyGala.Parada): HoyGala.Parada =
        p.copy(meta = lugar(p.meta), monto = "", conCifra = false, rotuloMonto = "", sinDeuda = "")

    fun dia(d: HoyGala.Dia): HoyGala.Dia {
        val zonas = d.zonas.map { z ->
            val nombre = when (z.clave) {
                HoyContacto.CLAVE_CONVENIOS -> ZONA_DE_HOY
                FichaAcciones.ZONA_NC -> ClientesGala.SIN_ZONA_TEXTO
                else -> z.nombre
            }
            val sinZona = z.sinZona || z.clave == FichaAcciones.ZONA_NC
            val por = z.porVisitar.map { cliente(it) }
            val otros = z.cobrados.map { cliente(it) }
            // Por contacto, la segunda pestaña son los que ya revisó hoy el gestor. Por cobro
            // (y en los convenios del día) son los que ya pagaron: van con los demás.
            if (z.porContacto) z.copy(nombre = nombre, sinZona = sinZona, porVisitar = por, cobrados = otros)
            else z.copy(nombre = nombre, sinZona = sinZona, porVisitar = por + otros, cobrados = emptyList())
        }
        return d.copy(
            // Por cobro, el texto del día habla de pagos y de vencidos.
            detalle = if (d.contacto || d.detalle == null) d.detalle else "Hoy no tienes clientes en la lista.",
            vencidos = 0,
            renglones = if (d.contacto) d.renglones.filter { it.tipo in DE_CONTACTO } else emptyList(),
            zonas = zonas,
            paradas = d.paradas.map { parada(it) },
            escribir = null,
        )
    }

    /** Lo que lleva hecho el gestor (a cuántos escribió), no lo que debe nadie. */
    private val DE_CONTACTO = setOf(HoyGala.Tipo.CONTACTADOS, HoyGala.Tipo.TE_FALTAN, HoyGala.Tipo.REVISADOS)

    /** «Cerca de mí»: todos del mismo color (el del aro dice si está vencido) y sin letrero. */
    fun cerca(c: Cercanos.Cerca): Cercanos.Cerca = Cercanos.Cerca(
        clienteId = c.clienteId, orden = c.orden, nombre = c.nombre, numero = c.numero, metros = c.metros,
        monto = "", etiqueta = "", tono = Cercanos.Tono.BANCO, meta = lugar(c.meta),
        telefono = c.telefono, lat = c.lat, lng = c.lng,
    )

    fun cerca(r: Cercanos.Resultado): Cercanos.Resultado =
        Cercanos.Resultado(r.cerca.map { cerca(it) }, r.dentro, r.masCercano?.let { cerca(it) }, r.conPunto)

    // ── La ficha ────────────────────────────────────────────────────

    /** De los datos de la ficha, el teléfono y el domicilio (sin «Zona original»). */
    fun datos(lista: List<FichaGala.Dato>): List<FichaGala.Dato> =
        lista.filter { it.tipo == "telefono" || it.tipo == "domicilio" }.map { it.copy(sub = "") }
            .filterNot { it.tipo == "domicilio" && it.valor == SIN_DOMICILIO }

    // ── Los avisos del teléfono ─────────────────────────────────────

    /** El aviso de un compromiso, sin el nombre junto a su dinero ni el monto (sale en la pantalla bloqueada). */
    const val AVISO_TITULO = "Tienes un pendiente"
    const val AVISO_TEXTO = "El detalle está oculto (Ajustes → Ocultar datos sensibles)."

    /** Al tocar ese aviso: el panel no se abre y se dice por qué (CLAUDE.md §8). */
    const val PENDIENTES_OCULTOS = "Los pendientes están ocultos. Para verlos, apaga «Ocultar datos sensibles» en Ajustes."

    /** Al guardar «Editar cliente» si al convenio le faltan datos que ahora no se ven. */
    const val CONVENIO_INCOMPLETO =
        "No se guardó: a su convenio le faltan datos que están ocultos. Apaga «Ocultar datos sensibles» en Ajustes y complétalos."

    private const val SEPARADOR = " · "
    private const val SIN_DOMICILIO = "Sin domicilio"
    /** «138 días», «1 día». */
    private val DIAS = Regex("(^|\\s)días?$")
}
