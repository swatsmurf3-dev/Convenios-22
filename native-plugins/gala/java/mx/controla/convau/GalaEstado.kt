package mx.controla.convau

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * ESTADO DE PRESENTACIÓN DE GALA (v433) — CLAUDE.md §1, excepción 1.
 *
 * Lo que la pantalla recuerda para que el gestor no tenga que repetirlo, y
 * que no es un dato de la cartera:
 *
 *  · VISTOS HACE POCO: los últimos clientes cuya ficha se abrió (desde Hoy
 *    o desde Clientes: lo anota ShellNav.fichaDirecta). Solo el clienteId,
 *    nunca el nombre: el nombre se busca en la cartera al pintar, así un
 *    cliente borrado simplemente deja de salir.
 *  · La vista de las zonas elegida en Clientes (Mapa o Lista).
 *
 * Va POR GESTOR: al cambiar de cartera, los recientes de la otra no
 * existen aquí (se leen con la clave del gestor activo).
 *
 * Archivo propio y no PrefsNativas: PrefsNativas es la copia de lo que JS
 * guardaba en localStorage y solo acepta sus claves; esto nunca vivió en JS.
 * Nunca lanza: si algo falla, la pantalla sale sin recientes.
 */
object GalaEstado {

    private const val ARCHIVO = "convau_gala"
    const val MAX_RECIENTES = 8

    /**
     * El Context de la aplicación que guardó PrefsNativas al cargar (el
     * mismo en el que viven sus claves); si todavía no hay, el de quien
     * llama. En las fotos de Paparazzi es el almacén en memoria.
     */
    private fun prefs(ctx: Context) =
        (PrefsNativas.contexto() ?: ctx.applicationContext).getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE)

    private fun gestor(): String = try { PrefsNativas.texto("gestorActivo") } catch (_: Throwable) { "" }

    private fun claveRecientes() = "recientes:" + gestor()

    /** Pone al cliente al principio (sin repetirlo) y deja los últimos MAX_RECIENTES. */
    fun anotarReciente(ctx: Context, clienteId: String) {
        if (clienteId.isBlank()) return
        // v445 · Abrir su ficha es también la marca «Vista» de hoy.
        anotarMarca(ctx, clienteId, MarcasHoy.Tipo.VISTA)
        try {
            val lista = ArrayList<String>()
            lista.add(clienteId)
            for (k in recientes(ctx)) if (k != clienteId && lista.size < MAX_RECIENTES) lista.add(k)
            val arr = JSONArray()
            for (k in lista) arr.put(k)
            prefs(ctx).edit().putString(claveRecientes(), arr.toString()).apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.anotarReciente", err)
        }
    }

    /** Los clienteId, el más reciente primero. Vacía si no hay o si algo falla. */
    fun recientes(ctx: Context): List<String> = try {
        val txt = prefs(ctx).getString(claveRecientes(), null)
        if (txt.isNullOrBlank()) emptyList() else {
            val arr = JSONArray(txt)
            (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() }
        }
    } catch (err: Throwable) {
        Traza.anota("GalaEstado.recientes", err)
        emptyList()
    }

    /** "mapa" o "lista". Mapa la primera vez. */
    fun vistaZonas(ctx: Context): String = try {
        if (prefs(ctx).getString("vistaZonas", "mapa") == "lista") "lista" else "mapa"
    } catch (_: Throwable) { "mapa" }

    // ── v558 · OCULTAR DATOS SENSIBLES (Gala.PRIVACIDAD, Privado) ────

    /**
     * ¿Está encendido «Ocultar datos sensibles»? De este teléfono y de todos los
     * gestores que entren en él: es de quién está mirando la pantalla, no de la cartera.
     */
    fun privado(ctx: Context): Boolean = Gala.PRIVACIDAD && try {
        prefs(ctx).getBoolean("privado", false)
    } catch (err: Throwable) {
        // Si no se sabe, no se enseña.
        Traza.anota("GalaEstado.privado", err)
        true
    }

    fun ponerPrivado(ctx: Context, encendido: Boolean) {
        try {
            prefs(ctx).edit().putBoolean("privado", encendido).apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.ponerPrivado", err)
        }
    }

    // ── v445 · LAS MARCAS DE HOY Y DÓNDE IBAS (MarcasHoy) ────────────

    private fun claveMarcas(dia: String) = "marcas:" + gestor() + ":" + dia

    private fun hoy(): String = MarcasHoy.dia(System.currentTimeMillis(), java.util.TimeZone.getDefault())

    /**
     * clienteId → Marca de HOY. Vacío si no hay o si algo falla. v465: con
     * las de hoy que llegaron de los otros teléfonos del gestor
     * (Gala.INTENTOS_COMPARTIDOS): «Escrito 10:42» sale en los dos.
     */
    fun marcasHoy(ctx: Context): Map<String, MarcasHoy.Marca> = try {
        val propias = MarcasHoy.leer(prefs(ctx).getString(claveMarcas(hoy()), null))
        val remotos = IntentosCompartidos.remotos()
        if (remotos.isEmpty()) propias else {
            val ahora = System.currentTimeMillis()
            val zona = java.util.TimeZone.getDefault()
            val out = LinkedHashMap(propias)
            for ((id, l) in remotos) {
                val m = MarcasHoy.deIntentos(l, ahora, zona) ?: continue
                out[id] = MarcasHoy.unir(out[id], m) ?: m
            }
            out
        }
    } catch (err: Throwable) {
        Traza.anota("GalaEstado.marcasHoy", err)
        emptyMap()
    }

    /**
     * Anota una marca de hoy (vista, escrito o WhatsApp) con la hora de
     * ahora, y borra las de otros días de este gestor: solo vale el día.
     * `detalle` va al intento (v498: Contacto.DE_WHATSAPP, el escrito del botón verde).
     */
    fun anotarMarca(ctx: Context, clienteId: String, tipo: MarcasHoy.Tipo, detalle: String = "") {
        // v455 · Cada marca es también un intento de contacto (30 días, Contacto).
        anotarIntento(ctx, clienteId, when (tipo) {
            MarcasHoy.Tipo.VISTA -> Contacto.Tipo.VISTA
            MarcasHoy.Tipo.ESCRITO -> Contacto.Tipo.ESCRITO
            MarcasHoy.Tipo.WHATSAPP -> Contacto.Tipo.WHATSAPP
        }, detalle)
        if (!Gala.MARCAS_HOY || clienteId.isBlank()) return
        try {
            val p = prefs(ctx)
            val clave = claveMarcas(hoy())
            val nuevo = MarcasHoy.anotar(p.getString(clave, null), clienteId, tipo, System.currentTimeMillis())
            val ed = p.edit().putString(clave, nuevo)
            val prefijo = "marcas:" + gestor() + ":"
            for (k in p.all.keys) if (k.startsWith(prefijo) && k != clave) ed.remove(k)
            ed.apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.anotarMarca", err)
        }
    }

    // ── v543 · LA REVISIÓN DE CAMPAÑAS DE HOY (RevisionCampanas) ─────

    private fun claveRevision(dia: String) = "revision:" + gestor() + ":" + dia

    /**
     * clienteId → cómo terminó su revisión HOY (lo que no cabe en el cliente: «No se pudo revisar» y los
     * que cuentan como revisados sin campaña). Vacío si no hay o si algo falla.
     */
    fun revisionHoy(ctx: Context): Map<String, RevisionCampanas.Resultado> = try {
        RevisionCampanas.leer(prefs(ctx).getString(claveRevision(hoy()), null))
    } catch (err: Throwable) {
        Traza.anota("GalaEstado.revisionHoy", err)
        emptyMap()
    }

    /** Anota cómo terminó la revisión de este cliente hoy y borra las de otros días de este gestor. */
    fun anotarRevision(ctx: Context, clienteId: String, r: RevisionCampanas.Resultado) {
        if (clienteId.isBlank()) return
        try {
            val p = prefs(ctx)
            val clave = claveRevision(hoy())
            val ed = p.edit().putString(clave, RevisionCampanas.anotar(p.getString(clave, null), clienteId, r))
            val prefijo = "revision:" + gestor() + ":"
            for (k in p.all.keys) if (k.startsWith(prefijo) && k != clave) ed.remove(k)
            ed.apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.anotarRevision", err)
        }
    }

    // ── v455 · LOS INTENTOS DE CONTACTO, 30 DÍAS (Contacto) ──────────

    private fun claveIntentos() = "intentos:" + gestor()

    /** clienteId → intentos de los últimos 30 días. Vacío si no hay o si algo falla. */
    fun intentos(ctx: Context): Map<String, List<Contacto.Intento>> = try {
        Contacto.leer(prefs(ctx).getString(claveIntentos(), null))
    } catch (err: Throwable) {
        Traza.anota("GalaEstado.intentos", err)
        emptyMap()
    }

    /** Anota un intento (escrito, WhatsApp, vista o recado, con el nombre de la referencia). */
    fun anotarIntento(ctx: Context, clienteId: String, tipo: Contacto.Tipo, detalle: String = "") {
        if (clienteId.isBlank()) return
        try {
            val p = prefs(ctx)
            val ahora = System.currentTimeMillis()
            val d = detalle.trim()
            p.edit().putString(claveIntentos(), Contacto.anotar(p.getString(claveIntentos(), null), clienteId, tipo, ahora, d)).apply()
            // v465 · Y arriba, para los otros teléfonos del gestor (Gala.INTENTOS_COMPARTIDOS).
            IntentosCompartidos.subir(clienteId, Contacto.Intento(tipo, ahora, d))
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.anotarIntento", err)
        }
    }

    private fun claveLugar() = "lugar:" + gestor()

    /** Desde qué lista se abrió la última ficha HOY (o null). */
    fun lugar(ctx: Context): MarcasHoy.Lugar? = try {
        MarcasHoy.leerLugar(prefs(ctx).getString(claveLugar(), null), System.currentTimeMillis(), java.util.TimeZone.getDefault())
    } catch (err: Throwable) {
        Traza.anota("GalaEstado.lugar", err)
        null
    }

    fun guardarLugar(ctx: Context, l: MarcasHoy.Lugar) {
        if (!Gala.MARCAS_HOY) return
        try {
            prefs(ctx).edit().putString(claveLugar(), MarcasHoy.guardarLugar(l)).apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.guardarLugar", err)
        }
    }

    private fun claveOfertas() = "ofertas:" + gestor()

    /** v450 · La oferta de PAX que se le puso a este cliente en los últimos 7 días (o null). */
    fun ofertaRecordada(ctx: Context, clienteId: String): OfertaRapida.Recordada? = try {
        OfertaRapida.vigente(prefs(ctx).getString(claveOfertas(), null), clienteId, System.currentTimeMillis())
    } catch (err: Throwable) {
        Traza.anota("GalaEstado.ofertaRecordada", err)
        null
    }

    /** v450 · Anota la oferta del cliente (monto vacío = ya no tiene). */
    fun anotarOferta(ctx: Context, clienteId: String, monto: String?) {
        if (!Gala.MENSAJE_RAPIDO || clienteId.isBlank()) return
        try {
            val p = prefs(ctx)
            p.edit().putString(claveOfertas(),
                OfertaRapida.anotar(p.getString(claveOfertas(), null), clienteId, monto, System.currentTimeMillis())).apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.anotarOferta", err)
        }
    }

    // ── v537 · LA BATERÍA (Gala.PEDIR_BATERIA) ───────────────────────
    // Del teléfono, no del gestor: la restricción de batería es de la app entera.

    /** ¿Ya se pidió sola una vez (GalaBateria.pedirUnaVez)? Si no se puede leer, sí: no se insiste. */
    fun bateriaPedida(ctx: Context): Boolean = try {
        prefs(ctx).getBoolean("bateriaPedida", false)
    } catch (_: Throwable) { true }

    fun anotarBateriaPedida(ctx: Context) {
        try {
            prefs(ctx).edit().putBoolean("bateriaPedida", true).apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.bateriaPedida", err)
        }
    }

    // ── v538 · LA APP DEL BANCO QUE SE GRABA (Gala.GRABAR_PAX) ───────
    // Del Bluebird, no del gestor: la que el lector reconoció por su barra de pasos.

    /** La app del banco que el lector reconoció alguna vez ("" si nunca): se graba desde que se prende. */
    fun paxPaquete(ctx: Context): String = try {
        prefs(ctx).getString("paxPaquete", "").orEmpty()
    } catch (_: Throwable) { "" }

    fun anotarPaxPaquete(ctx: Context, paquete: String) {
        try {
            prefs(ctx).edit().putString("paxPaquete", paquete).apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.paxPaquete", err)
        }
    }

    // ── v541 · EL LECTOR DE WHATSAPP SE PRENDIÓ (Gala.GRABAR_WHATSAPP) ─
    // Del teléfono, no del gestor. Con él, la fila «Chats grabados de WhatsApp» de Ajustes dice si
    // Android lo apagó (pasa en algunos teléfonos al actualizar la app); sin él, la fila no sale.

    /** ¿«Conv·AU · WhatsApp» se ha prendido alguna vez en este teléfono? Si no se puede leer, no. */
    fun lectorWhatsAppUsado(ctx: Context): Boolean = try {
        prefs(ctx).getBoolean("lectorWhatsAppUsado", false)
    } catch (err: Throwable) {
        Traza.anota("GalaEstado.lectorWhatsAppUsado", err)
        false
    }

    fun anotarLectorWhatsAppUsado(ctx: Context) {
        try {
            if (!prefs(ctx).getBoolean("lectorWhatsAppUsado", false)) prefs(ctx).edit().putBoolean("lectorWhatsAppUsado", true).apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.anotarLectorWhatsAppUsado", err)
        }
    }

    fun ponerVistaZonas(ctx: Context, vista: String) {
        try {
            prefs(ctx).edit().putString("vistaZonas", if (vista == "lista") "lista" else "mapa").apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.vistaZonas", err)
        }
    }

    // ── v470 · EL MAPA DE LA RUTA (Gala.MAPA_RUTA) ───────────────────

    /** "lista" o "mapa" en la ruta del banco. Lista la primera vez. */
    fun vistaRuta(ctx: Context): String = try {
        if (prefs(ctx).getString("vistaRuta", "lista") == "mapa") "mapa" else "lista"
    } catch (_: Throwable) { "lista" }

    fun ponerVistaRuta(ctx: Context, vista: String) {
        try {
            prefs(ctx).edit().putString("vistaRuta", if (vista == "mapa") "mapa" else "lista").apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.vistaRuta", err)
        }
    }

    private fun claveGestionados() = "gestionadosRuta:" + gestor()

    /**
     * Los que el gestor marcó «Ya los gestioné» en «Dónde pararme», solo de
     * hoy: al día siguiente salen vacíos. No son intentos de contacto: no
     * tocan Hoy, la ficha ni la regla de los 3 días.
     */
    fun gestionadosRuta(ctx: Context): Set<String> = try {
        val txt = prefs(ctx).getString(claveGestionados(), null)
        if (txt.isNullOrBlank()) emptySet() else {
            val o = JSONObject(txt)
            if (o.optString("dia") != hoy()) emptySet() else {
                val arr = o.optJSONArray("ids") ?: JSONArray()
                (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() }.toSet()
            }
        }
    } catch (err: Throwable) {
        Traza.anota("GalaEstado.gestionadosRuta", err)
        emptySet()
    }

    fun ponerGestionadosRuta(ctx: Context, ids: Set<String>) {
        try {
            val o = JSONObject().put("dia", hoy()).put("ids", JSONArray(ids.toList()))
            prefs(ctx).edit().putString(claveGestionados(), o.toString()).apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.gestionadosRuta", err)
        }
    }

    private fun claveDejados() = "dejadosRuta:" + gestor()

    /**
     * v482 · Los que el gestor dejó en «Se queda» en «Dónde pararme» (PLAN-GALA
     * §39), solo de hoy: su lugar va al final del plan. Como los gestionados,
     * no son intentos de contacto.
     */
    fun dejadosRuta(ctx: Context): Set<String> = try {
        val txt = prefs(ctx).getString(claveDejados(), null)
        if (txt.isNullOrBlank()) emptySet() else {
            val o = JSONObject(txt)
            if (o.optString("dia") != hoy()) emptySet() else {
                val arr = o.optJSONArray("ids") ?: JSONArray()
                (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() }.toSet()
            }
        }
    } catch (err: Throwable) {
        Traza.anota("GalaEstado.dejadosRuta", err)
        emptySet()
    }

    fun ponerDejadosRuta(ctx: Context, ids: Set<String>) {
        try {
            val o = JSONObject().put("dia", hoy()).put("ids", JSONArray(ids.toList()))
            prefs(ctx).edit().putString(claveDejados(), o.toString()).apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.dejadosRuta", err)
        }
    }

    // ── v490 · LA PAX DE «MANDAR A LA PAX» (Gala.MANDAR_PAX) ─────────
    //
    // La PAX vinculada a ESTE celular: su dirección Bluetooth y su nombre.
    // Sin el gestor en la clave: el vínculo Bluetooth es del teléfono, no de
    // la cartera. En la v489 iba en PrefsNativas, que solo guarda sus claves
    // de JS y descartaba estas sin avisar: la PAX nunca quedaba recordada y
    // el panel volvía a pedir «Hacer visible» (herramientas/claves-prefs.py).

    private const val PAX_DIRECCION = "paxDireccion"
    private const val PAX_NOMBRE = "paxNombre"

    /** La PAX recordada (dirección, nombre); null si no hay o si algo falla. */
    fun pax(ctx: Context): Pair<String, String>? = try {
        val p = prefs(ctx)
        val d = p.getString(PAX_DIRECCION, null)?.trim().orEmpty()
        if (d.isEmpty()) null else Pair(d, p.getString(PAX_NOMBRE, null)?.trim().orEmpty())
    } catch (err: Throwable) {
        Traza.anota("GalaEstado.pax", err)
        null
    }

    /** Guarda la PAX y dice si quedó en el disco (commit): quien llama avisa si no. */
    fun guardarPax(ctx: Context, direccion: String, nombre: String): Boolean = try {
        prefs(ctx).edit().putString(PAX_DIRECCION, direccion).putString(PAX_NOMBRE, nombre).commit()
    } catch (err: Throwable) {
        Traza.anota("GalaEstado.guardarPax", err)
        false
    }

    // ── v520 · LA AGENDA Y WHATSAPP (Gala.AGENDA_WHATSAPP) ───────────
    //
    // Los contactos son del teléfono, no de la cartera: lo que se guardó en
    // la agenda de ESTE teléfono (por cliente: sus números, el contacto, cuándo,
    // la tanda y lo decidido) va aquí, por gestor (AgendaWhatsApp.leer/escribir).
    // Que ya se pidió el permiso de contactos es del teléfono, sin gestor.

    private fun claveAgenda(gestor: String) = "agenda:" + gestor

    private const val AGENDA_PERMISO_PEDIDO = "agendaPermisoPedido"

    /** Lo guardado de la agenda de la cartera `gestor` (o null). */
    fun agenda(ctx: Context, gestor: String): String? = try {
        if (gestor.isBlank()) null else prefs(ctx).getString(claveAgenda(gestor), null)
    } catch (err: Throwable) {
        Traza.anota("GalaEstado.agenda", err)
        null
    }

    /** Guarda lo de la agenda de la cartera `gestor`. Lo escribe el hilo de AgendaContactos. */
    fun ponerAgenda(ctx: Context, gestor: String, texto: String) {
        if (gestor.isBlank()) return
        try {
            prefs(ctx).edit().putString(claveAgenda(gestor), texto).apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.ponerAgenda", err)
        }
    }

    /** ¿Ya se pidió el permiso de contactos en este teléfono? (se pide una vez; después, desde Ajustes). */
    fun agendaPermisoPedido(ctx: Context): Boolean = try {
        prefs(ctx).getBoolean(AGENDA_PERMISO_PEDIDO, false)
    } catch (err: Throwable) {
        Traza.anota("GalaEstado.agendaPermisoPedido", err)
        true
    }

    fun anotarAgendaPermisoPedido(ctx: Context) {
        try {
            prefs(ctx).edit().putBoolean(AGENDA_PERMISO_PEDIDO, true).apply()
        } catch (err: Throwable) {
            Traza.anota("GalaEstado.anotarAgendaPermisoPedido", err)
        }
    }
}
