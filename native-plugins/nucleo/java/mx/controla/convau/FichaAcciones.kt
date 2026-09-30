package mx.controla.convau

import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaAcciones — los botones de la ficha y el menú del cliente,
 * calculados sin JS (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Hasta la v417 cada botón de la ficha viajaba a JS por 'accionCliente'
 * (_prepararListenersHojaNativa en www/index.html) y JS hacía lo suyo.
 * Aquí está, portado de las funciones reales, QUÉ hace cada uno: el
 * número que se marca, el texto que se comparte, la dirección del mapa,
 * la pregunta, lo que se escribe en Firebase y el aviso de éxito o
 * fallo. CÓMO se hace (Intent, diálogo, escritura, franja) es de
 * AccionesFicha.kt, del lado de Android.
 *
 *   llamar           `if(c.telefono) location.href = 'tel:'+c.telefono`
 *   compartir        window.compartirFichaCliente + compartirTexto
 *   verMapa          el argumento del oyente + window.verEnMapa
 *   noContactable    window.marcarNoContactable
 *   reactivar        window.reactivarContacto
 *   eliminar         window.eliminarClienteSinPreguntar (+ fotosBorrarTodas)
 *   registrarCobro   window.registrarPago con el monto y la nota de la hoja
 *   menú de Cartera  window._abrirMenuCliente (+ eliminarCliente)
 *
 * WhatsApp, editar y compromiso siguen yendo a JS: son otras piezas.
 *
 * JS AL PIE DE LA LETRA. Los fallos de JS que se copiaban a propósito
 * (informe de la v418) se corrigieron en la v421, igual en index.html y aquí:
 *  · marcarNoContactable y reactivarContacto armaban el aviso con
 *    `(c.nombre||'').split(' ')`: con un nombre guardado como número eso
 *    LANZABA después de escribir y el gestor veía «No se pudo marcar» con
 *    el cambio hecho. Ahora `String(c.nombre||'').trim().split(' ')[0]`.
 *  · compartirFichaCliente escribía «undefined» cuando faltaba un dato
 *    (nombre, número, día de pago, número de pagos) y «Saldo pendiente:
 *    Liquidado» cuando el saldo no se podía calcular. Ahora esas líneas se
 *    omiten.
 * Y uno que sigue, porque no es un fallo que el gestor vea:
 *  · _abrirMenuCliente hace `c.nombre.replace(…)` para el onclick: sin
 *    nombre de texto el menú de JS no abre. Aquí se deja a JS (que falla
 *    igual). Y como mete la clave y el nombre dentro de un atributo
 *    onclick, una comilla doble, un & o una barra invertida los rompen:
 *    esos casos también se le dejan a JS.
 *
 * Todo lo que no se puede reproducir exacto sale como Plan.AJs: el
 * botón viaja a JS como antes y JS hace lo de siempre.
 *
 * Kotlin puro, sin Android: lo prueba FichaAccionesTest y
 * herramientas/espejo-ficha-acciones.mjs lo compara, sobre miles de
 * clientes al azar, contra las funciones REALES de index.html ejecutadas
 * con un Firebase simulado.
 */
object FichaAcciones {

    const val ZONA_NC = "Cambio de domicilio"

    /** index.html — `const MARCA`: el asunto de compartir cuando el cliente no tiene nombre. */
    const val MARCA = "Convenios"

    /** window.verEnMapa. */
    const val MAPS = "https://www.google.com/maps/search/?api=1&query="

    /** Un aviso de syncBadge: el texto y si vibra (true éxito, false error, null no vibra). */
    data class Aviso(val texto: String, val vibra: Boolean?)

    sealed class Plan {
        /** Solo un aviso, sin escribir nada (`syncBadge('ok', …); return`). */
        data class SoloAviso(val aviso: Aviso) : Plan()

        /**
         * Una escritura, en el orden de JS: la pregunta (si hay), el push de
         * la zona que falta (sus errores se tragan, como en JS), el aviso
         * «en curso», la escritura, y con su confirmación los borrados de
         * `despues` uno tras otro (sus errores también se tragan) y el aviso
         * de éxito. Si la escritura falla, el de fallo.
         */
        data class Escritura(
            val confirmar: String?,
            val zonaNueva: String?,
            val tipo: String,
            val ruta: String,
            val valor: Map<String, Any?>?,
            val enCurso: String?,
            val exito: Aviso,
            val fallo: Aviso,
            val despues: List<String>,
            val marca: String?,
        ) : Plan()

        /** Esto no se reproduce exacto: el botón va a JS como en la v417. */
        data class AJs(val motivo: String) : Plan()
    }

    // ── Llamar ─────────────────────────────────────────────────────

    /** `if(c.telefono) location.href = 'tel:'+c.telefono`. null = no hace nada. */
    fun llamar(c: Map<String, Any?>): String? =
        if (FichaContrato.verdadero(c["telefono"])) "tel:" + FichaContrato.texto(c["telefono"]) else null

    // ── Compartir ──────────────────────────────────────────────────

    /** Lo que recibe el menú Compartir de Android: EXTRA_TEXT y EXTRA_SUBJECT. */
    class Compartir(val texto: String, val asunto: String)

    /**
     * window.compartirFichaCliente(k). El asunto: compartirTexto manda
     * `title: titulo || MARCA` y el plugin Share lo lee con
     * getString("title", ""), que tira lo que no es texto.
     */
    fun compartir(c: Map<String, Any?>, ahoraMs: Long): Compartir {
        val e = FichaContrato.estado(c, ahoraMs.toDouble())
        val p = FichaContrato.o(c["pagosRealizados"], 0L)
        val partes = ArrayList<String>()
        // v421: lo que falta (null = undefined de JS) se omite; antes salía «undefined».
        if (c["nombre"] != null) partes.add("👤 " + FichaContrato.texto(c["nombre"]))
        if (c["numCliente"] != null) partes.add("#" + FichaContrato.texto(c["numCliente"]))
        if (FichaContrato.verdadero(c["telefono"])) partes.add("📞 " + FichaContrato.texto(c["telefono"]))
        if (FichaContrato.verdadero(c["domicilio"])) partes.add("📍 " + FichaContrato.texto(c["domicilio"]))
        if (c["diaPago"] != null) partes.add("Día de pago: " + FichaContrato.texto(c["diaPago"]))
        if (c["tipo"] != "ruta") {
            partes.add("Cuota: " + FichaContrato.fmt(c["cuotaSemanal"]) +
                (if (c["numeroPagos"] != null) " · " + FichaContrato.texto(p) + "/" + FichaContrato.texto(c["numeroPagos"]) + " pagos" else ""))
            // `c.pagoInicial + (…)` SIN `|| 0`, como en openModal: sin enganche es NaN.
            val acordado = FichaContrato.sumar(c["pagoInicial"], FichaContrato.numero(c["numeroPagos"]) * FichaContrato.numero(c["cuotaSemanal"]))
            val cobrado = FichaContrato.sumar(c["pagoInicial"], FichaContrato.numero(p) * FichaContrato.numero(c["cuotaSemanal"]))
            val pend = Math.max(0.0, FichaContrato.numero(acordado) - FichaContrato.numero(cobrado))
            // v421: NaN (no se puede calcular) ya no se comparte como «Liquidado».
            if (!pend.isNaN()) partes.add("Saldo pendiente: " + (if (pend > 0.0) FichaContrato.fmt(pend) else "Liquidado"))
        }
        partes.add("Estado: " + FichaContrato.estadoTexto(e))
        val n = c["nombre"]
        val asunto = if (!FichaContrato.verdadero(n)) MARCA else (n as? String ?: "")
        return Compartir(partes.joinToString("\n"), asunto)
    }

    // ── El mapa ────────────────────────────────────────────────────

    sealed class Mapa {
        data class Abrir(val url: String) : Mapa()
        data class Aviso(val texto: String) : Mapa()
        /** JS lanza y no pasa nada. */
        data class Nada(val motivo: String) : Mapa()
    }

    /**
     * El oyente manda `c.domLat!=null&&c.domLng!=null ? `${lat},${lng}` :
     * (c.domicilio||'')` a verEnMapa, que hace `.trim()`, avisa si queda
     * vacío y abre Google Maps con window.open (que el puente de
     * Capacitor convierte en un Intent ACTION_VIEW).
     *
     * No se reproduce la búsqueda por id de verEnMapa
     * (document.getElementById(texto)): un domicilio que se llame igual
     * que un campo del formulario HTML («f-domicilio») no existe.
     */
    fun mapa(c: Map<String, Any?>): Mapa {
        val lat = c["domLat"]
        val lng = c["domLng"]
        val destino: Any = if (lat != null && lng != null) FichaContrato.texto(lat) + "," + FichaContrato.texto(lng)
                           else FichaContrato.o(c["domicilio"], "")
        // Un domicilio guardado como número no tiene .trim(): JS lanza.
        val s = destino as? String ?: return Mapa.Nada("el domicilio no es texto (JS lanza en .trim())")
        val t = Escrituras.recortarJs(s)
        if (t.isEmpty()) return Mapa.Aviso("Escribe primero el domicilio.")
        val q = codificarComponente(t) ?: return Mapa.Nada("encodeURIComponent lanza con un sustituto suelto")
        return Mapa.Abrir(MAPS + q)
    }

    private const val HEX = "0123456789ABCDEF"
    private const val SIN_CODIFICAR = "-_.!~*'()"

    /** encodeURIComponent: UTF-8 en %XX mayúsculas; null donde JS lanza (un sustituto suelto). */
    fun codificarComponente(s: String): String? {
        val sb = StringBuilder()
        var i = 0
        while (i < s.length) {
            val ch = s[i]
            if (ch in 'A'..'Z' || ch in 'a'..'z' || ch in '0'..'9' || SIN_CODIFICAR.indexOf(ch) >= 0) {
                sb.append(ch)
                i++
                continue
            }
            val cp: Int
            if (Character.isHighSurrogate(ch)) {
                if (i + 1 >= s.length || !Character.isLowSurrogate(s[i + 1])) return null
                cp = Character.toCodePoint(ch, s[i + 1])
                i += 2
            } else if (Character.isLowSurrogate(ch)) {
                return null
            } else {
                cp = ch.code
                i++
            }
            for (b in String(Character.toChars(cp)).toByteArray(Charsets.UTF_8)) {
                val x = b.toInt() and 0xFF
                sb.append('%').append(HEX[x shr 4]).append(HEX[x and 0xF])
            }
        }
        return sb.toString()
    }

    // ── No contactable y reactivar ─────────────────────────────────

    /** v421: `String(c.nombre||'').trim().split(' ')[0]` (antes, sin String(), un nombre que no era texto hacía lanzar). */
    private fun primerNombre(c: Map<String, Any?>): String {
        val n = c["nombre"]
        if (!FichaContrato.verdadero(n)) return ""
        return Escrituras.recortarJs(FichaContrato.texto(n)).substringBefore(' ')
    }

    /** `ZONAS.includes(nombre)`, con ZONAS = Object.values(snap.val()) si es objeto. */
    fun zonasIncluyen(zonas: Any?, nombre: String): Boolean {
        val valores: Collection<Any?> = when (zonas) {
            is Map<*, *> -> zonas.values
            is List<*> -> zonas
            else -> emptyList()
        }
        return valores.any { it == nombre }
    }

    private fun esNoContactable(c: Map<String, Any?>): Boolean =
        FichaContrato.verdadero(c["noContactable"]) || c["zona"] == ZONA_NC

    /** window.marcarNoContactable(k). `zonas` = lo que leyó el SDK nativo de /zonas. */
    fun noContactable(clave: String, c: Map<String, Any?>, zonas: Any?): Plan {
        if (c["zona"] == ZONA_NC) return Plan.SoloAviso(Aviso("Ya estaba en Cambio de domicilio", null))
        val ruta = "clientes/$clave"
        if (!Escrituras.rutaValida(ruta)) return Plan.AJs("ruta que Firebase rechaza")
        val pregunta = "¿Marcar a " + FichaContrato.texto(FichaContrato.o(c["nombre"], "este cliente")) +
            " como no contactable?\n\nSe moverá a la zona \"Cambio de domicilio\" y saldrá de su ruta normal hasta que lo reactives."
        val zonaOrig = FichaContrato.o(c["zonaOriginal"], FichaContrato.o(c["zona"], ""))
        val n = primerNombre(c)
        val fallo = Aviso("No se pudo marcar", false)
        return Plan.Escritura(
            confirmar = pregunta,
            zonaNueva = if (zonasIncluyen(zonas, ZONA_NC)) null else ZONA_NC,
            tipo = "update",
            ruta = ruta,
            valor = linkedMapOf("noContactable" to true, "zonaOriginal" to zonaOrig, "zona" to ZONA_NC),
            enCurso = null,
            exito = Aviso("$n → No contactable", true),
            fallo = fallo,
            despues = emptyList(),
            marca = null,
        )
    }

    /** window.reactivarContacto(k). Sin pregunta, como en JS. */
    fun reactivar(clave: String, c: Map<String, Any?>): Plan {
        val ruta = "clientes/$clave"
        if (!Escrituras.rutaValida(ruta)) return Plan.AJs("ruta que Firebase rechaza")
        val destino = FichaContrato.o(c["zonaOriginal"], "")
        val n = primerNombre(c)
        val fallo = Aviso("No se pudo reactivar", false)
        val exito = Aviso(n + " reactivado" + (if (FichaContrato.verdadero(destino)) " en " + FichaContrato.texto(destino) else ""), true)
        return Plan.Escritura(
            confirmar = null,
            zonaNueva = null,
            tipo = "update",
            ruta = ruta,
            valor = linkedMapOf("noContactable" to false, "zonaOriginal" to null, "zona" to destino),
            enCurso = null,
            exito = exito,
            fallo = fallo,
            despues = emptyList(),
            marca = null,
        )
    }

    // ── Eliminar ───────────────────────────────────────────────────

    /**
     * eliminarClienteSinPreguntar(k): el cliente, y con su confirmación
     * fotosBorrarTodas (las fotos y la miniatura). `confirmar` = la
     * pregunta del menú de Cartera; desde la ficha ya preguntó la hoja.
     */
    fun eliminar(clave: String, confirmar: String?): Plan {
        val ruta = "clientes/$clave"
        if (!Escrituras.rutaValida(ruta)) return Plan.AJs("ruta que Firebase rechaza")
        return Plan.Escritura(
            confirmar = confirmar,
            zonaNueva = null,
            tipo = "remove",
            ruta = ruta,
            valor = null,
            enCurso = "Eliminando…",
            exito = Aviso("Eliminado", null),
            fallo = Aviso("Error al eliminar", null),
            despues = listOf("fotosClientes/$clave", "fotosMini/$clave"),
            marca = null,
        )
    }

    /** eliminarCliente(k, nombre): la pregunta del menú de Cartera. */
    fun preguntaEliminarMenu(nombre: String): String = "¿Eliminar a \"$nombre\"? No se puede deshacer."

    // ── Registrar cobro ────────────────────────────────────────────

    /**
     * window.registrarPago(k, parseFloat(ev.monto), String(ev.nota)) con
     * lo que manda la hoja. El cálculo es el de Escrituras.registrarPago
     * (v417, comprobado contra el JS real); aquí solo se prepara su
     * entrada como la vería JS y se ponen los avisos.
     */
    fun cobro(clave: String, c: Map<String, Any?>, montoTexto: String?, notaTexto: String?, ahoraMs: Long, zona: TimeZone): Plan {
        if (montoTexto == null) return Plan.AJs("la hoja no mandó el monto")
        val monto = Escrituras.parseFloatJs(montoTexto)
        // NaN: JS lee el campo del modal HTML (#pago-monto), que aquí no existe.
        if (monto.isNaN()) return Plan.AJs("monto ilegible: JS lo lee del modal HTML")
        return when (val r = Escrituras.registrarPago(clave, antesComoJs(c), monto, notaTexto, null, null, ahoraMs, zona)) {
            is Escrituras.Resultado.Actualiza -> Plan.Escritura(
                confirmar = null,
                zonaNueva = null,
                tipo = "update",
                ruta = r.ruta,
                valor = r.valor,
                enCurso = "Registrando…",
                // `¡Pago de $${monto.toLocaleString('es-MX')} registrado!`: monto > 0, así que es fmt.
                exito = Aviso("¡Pago de " + FichaContrato.fmt(monto) + " registrado!", true),
                fallo = Aviso("Error", false),
                despues = emptyList(),
                marca = "cobrar",
            )
            is Escrituras.Resultado.Agrega -> Plan.AJs("registrarPago no agrega")
            // Liquidado, monto no positivo o algo que Firebase rechaza: JS
            // da su propio aviso («Ya liquidó…», «Error»), como siempre.
            is Escrituras.Resultado.Nada -> Plan.AJs("JS no escribiría: " + r.motivo)
        }
    }

    /**
     * El cliente como lo ve JS: un historial guardado como OBJETO llega
     * del SDK de Android como HashMap sin orden, y getHist lo recorre en
     * el orden de Object.values (índices primero, luego el de Firebase).
     * Se pasa a lista en ese orden antes de dárselo a Escrituras.
     */
    fun antesComoJs(c: Map<String, Any?>): Map<String, Any?> {
        val h = c["historialPagos"] as? Map<*, *> ?: return c
        val m = LinkedHashMap(c)
        m["historialPagos"] = h.keys.map { it.toString() }.sortedWith(FichaContrato.ORDEN_OBJECT_VALUES).map { h[it] }
        return m
    }

    // ── El menú del cliente de Cartera ─────────────────────────────

    data class Opcion(val valor: String, val rotulo: String)

    /** Las opciones de _abrirMenuCliente, en su orden («Cancelar» va aparte). null = se le deja a JS. */
    fun menu(clave: String, c: Map<String, Any?>): List<Opcion>? {
        val nombre = c["nombre"] as? String ?: return null
        if (!seguroEnOnclick(clave) || clave.indexOf('\'') >= 0) return null
        if (!seguroEnOnclick(nombre)) return null
        val nc = esNoContactable(c)
        val zo = c["zonaOriginal"]
        val rotuloNc = when {
            !nc -> "Marcar No contactable"
            FichaContrato.verdadero(zo) -> {
                val z = FichaContrato.texto(zo)
                // Va dentro de innerHTML: una etiqueta o una entidad se interpretarían.
                if (z.indexOf('<') >= 0 || z.indexOf('&') >= 0) return null
                "Reactivar contacto (volver a $z)"
            }
            else -> "Reactivar contacto"
        }
        return listOf(
            Opcion("ficha", "Ver ficha completa"),
            Opcion("editar", "Editar cliente"),
            Opcion(if (nc) "reactivar" else "noContactable", rotuloNc),
            Opcion("eliminar", "Eliminar cliente"),
        )
    }

    /** Dentro de onclick="…'…'…": ni comilla doble, ni &, ni barra invertida, ni saltos. */
    private fun seguroEnOnclick(s: String): Boolean =
        s.none { it == '"' || it == '&' || it == '\\' || it == '\n' || it == '\r' }
}
