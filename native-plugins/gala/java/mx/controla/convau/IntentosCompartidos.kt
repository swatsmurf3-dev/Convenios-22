package mx.controla.convau

import android.content.Context

/**
 * IntentosCompartidos — los intentos de contacto en Firebase (v465,
 * Gala.INTENTOS_COMPARTIDOS). PLAN-GALA.md §32.
 *
 * Cada teléfono sigue guardando los suyos (GalaEstado) y además:
 *  · al anotar uno, lo sube (subir);
 *  · con cada lectura del nodo, sube lo que tiene de los últimos 30 días y
 *    no está arriba, y borra lo viejo (reconciliar). El primer arranque con
 *    la v465 sube lo que cada teléfono ya tenía;
 *  · lo que llega de los otros teléfonos lo junta quien lee (remotos):
 *    ContactoLector (Hoy y la ficha) y GalaEstado.marcasHoy (las marcas).
 *
 * Qué se escribe y cómo se junta lo decide ContactoCompartido (nucleo,
 * JUnit); aquí solo se lee el nodo, se escribe con el SDK nativo y se
 * cuida el hilo. Sin sesión nativa no se escribe nada (lo sube la próxima
 * reconciliación con sesión). Sin la regla de Firebase el nodo no se lee y
 * no se intenta escribir: el diagnóstico lo dice (DiagnosticoNativo).
 * Nunca lanza.
 */
object IntentosCompartidos {

    /** Un hilo para reconciliar: una a la vez, fuera del principal (Firebase avisa ahí). */
    private val hilo = java.util.concurrent.Executors.newSingleThreadExecutor { r ->
        Thread(r, "intentos-compartidos").apply { isDaemon = true }
    }
    private val pendiente = java.util.concurrent.atomic.AtomicBoolean(false)

    /** La última lectura ya convertida (por identidad del valor: cada lectura lo reemplaza entero). */
    @Volatile private var leido: Any? = null
    @Volatile private var cache: Map<String, List<Contacto.Intento>> = emptyMap()

    @Volatile private var ctxApp: Context? = null

    /** El último que se subió: el mismo al minuto siguiente (dos toques) no se vuelve a escribir. */
    @Volatile private var ultimo: Pair<String, Contacto.Intento>? = null

    /**
     * Engancha la reconciliación a las lecturas del nodo. Una vez por
     * proceso basta (volver a llamarla reemplaza la anterior): la llama
     * AjustesNativos.instalar al cargar los plugins, con WebView o sin él.
     */
    fun instalar(ctx: Context) {
        if (!Gala.INTENTOS_COMPARTIDOS) return
        ctxApp = ctx.applicationContext
        FirebaseNativeBridge.alCambiarNodo(ContactoCompartido.NODO, "intentosCompartidos") { reconciliarLuego() }
    }

    /** ¿La lectura del nodo es del gestor activo de la pantalla? Al cambiar de gestor se espera a la nueva. */
    private fun mismoGestor(): Boolean {
        val g = try { PrefsNativas.texto("gestorActivo") } catch (_: Throwable) { "" }
        return g.isNotBlank() && g == FirebaseNativeBridge.gestorActivo()
    }

    /** El nodo negó el permiso (falta la regla): no vale la pena escribir. */
    private fun sinPermiso(): Boolean =
        FirebaseNativeBridge.errorDeNodo(ContactoCompartido.NODO)?.contains("ermission") == true

    /**
     * Los intentos de arriba (de todos los teléfonos del gestor), por
     * cliente. Vacío con el interruptor apagado, sin lectura todavía o si la
     * lectura es de otro gestor.
     */
    fun remotos(): Map<String, List<Contacto.Intento>> {
        if (!Gala.INTENTOS_COMPARTIDOS) return emptyMap()
        return try {
            if (!mismoGestor()) return emptyMap()
            val l = FirebaseNativeBridge.nodo(ContactoCompartido.NODO) ?: return emptyMap()
            synchronized(this) {
                if (l.valor !== leido) {
                    cache = ContactoCompartido.leer(l.valor)
                    leido = l.valor
                }
                cache
            }
        } catch (err: Throwable) {
            Traza.anota("IntentosCompartidos.remotos", err)
            emptyMap()
        }
    }

    /** Sube un intento recién anotado en este teléfono (GalaEstado.anotarIntento). */
    fun subir(clienteId: String, intento: Contacto.Intento) {
        if (!Gala.INTENTOS_COMPARTIDOS || clienteId.isBlank()) return
        try {
            if (!mismoGestor() || sinPermiso()) return
            val u = ultimo
            if (u != null && u.first == clienteId && u.second.tipo == intento.tipo && u.second.detalle == intento.detalle &&
                Math.abs(u.second.ms - intento.ms) < 60_000L) return
            ultimo = clienteId to intento
            val cambios = ContactoCompartido.cambios(
                mapOf(clienteId to listOf(intento)),
                mapOf(clienteId to (remotos()[clienteId] ?: emptyList())),
                System.currentTimeMillis(),
            )
            escribir(cambios, "subir")
        } catch (err: Throwable) {
            Traza.anota("IntentosCompartidos.subir", err)
        }
    }

    /** Pide una reconciliación; si ya hay una esperando, esa basta. */
    private fun reconciliarLuego() {
        if (!pendiente.compareAndSet(false, true)) return
        try {
            hilo.execute {
                pendiente.set(false)
                reconciliar()
            }
        } catch (err: Throwable) {
            pendiente.set(false)
            Traza.anota("IntentosCompartidos.reconciliarLuego", err)
        }
    }

    /** Sube lo de este teléfono que falta arriba y borra lo viejo de arriba. */
    private fun reconciliar() {
        try {
            val ctx = ctxApp ?: return
            if (!Gala.INTENTOS_COMPARTIDOS || !mismoGestor() || sinPermiso()) return
            if (FirebaseNativeBridge.nodo(ContactoCompartido.NODO) == null) return
            val cambios = ContactoCompartido.cambios(GalaEstado.intentos(ctx), remotos(), System.currentTimeMillis())
            escribir(cambios, "reconciliar")
        } catch (err: Throwable) {
            Traza.anota("IntentosCompartidos.reconciliar", err)
        }
    }

    private fun escribir(cambios: Map<String, Any?>, paso: String) {
        if (cambios.isEmpty()) return
        val e = FirebaseNativeBridge.escribir("update", ContactoCompartido.NODO, cambios) { error ->
            if (error != null) Traza.anota("IntentosCompartidos.$paso", error + " (" + cambios.size + " cambios)")
        }
        // Sin sesión nativa no se escribe y no es un fallo: lo sube la próxima reconciliación con sesión.
        if (e.motivo != null && !e.sinSesion) Traza.anota("IntentosCompartidos.$paso", e.motivo)
    }
}
