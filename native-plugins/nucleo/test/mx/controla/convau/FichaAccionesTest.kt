package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaAccionesTest — la ficha sin JS, igual que el JS (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA. Los esperados salen de
 * ejecutar las funciones REALES de www/index.html (el oyente
 * 'accionCliente', marcarNoContactable, reactivarContacto,
 * eliminarClienteSinPreguntar, registrarPago, compartirFichaCliente,
 * verEnMapa, _abrirMenuCliente, _fichaPendientes y _fotoFicha) con un
 * Firebase simulado:
 *
 *     node herramientas/espejo-ficha-acciones.mjs --junit=kotlin > native-plugins/nucleo/test/mx/controla/convau/FichaAccionesTest.kt
 *
 * Se generó en Monterrey y en UTC (la fecha D/M/AAAA del cobro y los
 * días de los pendientes cambian con la zona), y la prueba corre en las
 * dos poniendo la zona de la JVM a mano.
 *
 * LA HORA ESTÁ CONGELADA: lunes 28-sep-2026, 12:00 en Monterrey.
 *
 * Cada «plan» de FichaAcciones se compara con el que se reconstruye de
 * lo que hizo JS: la pregunta, el push de la zona, el aviso en curso, la
 * escritura, los borrados de después, el aviso de éxito (con su
 * vibración) y el de fallo. Lo que Kotlin le deja a JS sale como
 * {tipo: js}. Los historiales y los compromisos van en desorden a
 * propósito: el SDK de Android los entrega como HashMap.
 */
class FichaAccionesTest {

    private class Caso(val clave: String, val crudo: Map<String, Any?>, val monterrey: Map<String, Any?>, val utc: Map<String, Any?>)

    private val ahora = 1790618400000L

    private fun enZona(zona: String, bloque: () -> Unit) {
        val antes = TimeZone.getDefault()
        try {
            TimeZone.setDefault(TimeZone.getTimeZone(zona))
            bloque()
        } finally {
            TimeZone.setDefault(antes)
        }
    }

    private fun casos(): List<Caso> = listOf(
        caso01(),
        caso02(),
        caso03(),
        caso04(),
        caso05(),
        caso06(),
        caso07(),
        caso08(),
        caso09(),
        caso10(),
        caso11(),
        caso12(),
        caso13()
    )

    private val zonas: Map<String, Any?> = mapOf(
            "-Z2" to "Obrera",
            "-Z1" to "Centro"
        )
    private val zonasConNc: Map<String, Any?> = mapOf(
            "-Z3" to "Cambio de domicilio",
            "-Z1" to "Centro"
        )
    private val cobros: List<Pair<Double, String>> = listOf(304.0 to "", 150.5 to "abono en tienda", 10000000.0 to "")

    private fun aviso(a: FichaAcciones.Aviso): Map<String, Any?> = linkedMapOf("texto" to a.texto, "vibra" to a.vibra)

    private fun arbol(p: FichaAcciones.Plan): Map<String, Any?> = when (p) {
        is FichaAcciones.Plan.AJs -> linkedMapOf("tipo" to "js")
        is FichaAcciones.Plan.SoloAviso -> linkedMapOf("tipo" to "aviso", "aviso" to aviso(p.aviso))
        is FichaAcciones.Plan.Escritura -> linkedMapOf(
            "tipo" to "escritura", "confirmar" to p.confirmar, "zonaNueva" to p.zonaNueva, "op" to p.tipo, "ruta" to p.ruta,
            "valor" to p.valor, "enCurso" to p.enCurso, "exito" to aviso(p.exito), "fallo" to aviso(p.fallo),
            "despues" to p.despues, "marca" to p.marca,
        )
    }

    private fun mapa(m: FichaAcciones.Mapa): Map<String, Any?> = when (m) {
        is FichaAcciones.Mapa.Abrir -> mapOf("abrir" to m.url)
        is FichaAcciones.Mapa.Aviso -> mapOf("aviso" to m.texto)
        is FichaAcciones.Mapa.Nada -> mapOf("nada" to true)
    }

    /** Todo lo que hace la ficha con un cliente, como el árbol que dio JS. */
    private fun todo(c: Caso): Map<String, Any?> {
        val m = LinkedHashMap<String, Any?>()
        m["llamar"] = FichaAcciones.llamar(c.crudo)
        val s = FichaAcciones.compartir(c.crudo, ahora)
        m["compartir"] = linkedMapOf("texto" to s.texto, "asunto" to s.asunto)
        m["mapa"] = mapa(FichaAcciones.mapa(c.crudo))
        m["noContactable"] = arbol(FichaAcciones.noContactable(c.clave, c.crudo, zonas))
        m["noContactableConZona"] = arbol(FichaAcciones.noContactable(c.clave, c.crudo, zonasConNc))
        m["reactivar"] = arbol(FichaAcciones.reactivar(c.clave, c.crudo))
        m["eliminar"] = arbol(FichaAcciones.eliminar(c.clave, null))
        m["cobros"] = cobros.map { (monto, nota) -> arbol(FichaAcciones.cobro(c.clave, c.crudo, monto.toString(), nota, ahora, TimeZone.getDefault())) }
        val menu = FichaAcciones.menu(c.clave, c.crudo)
        m["menu"] = menu?.map { listOf(it.valor, it.rotulo) }
        m["preguntaMenu"] = if (menu == null) null else (c.crudo["nombre"] as? String)
        return m
    }

    @Test
    fun accionesIgualQueJsEnMonterrey() = enZona("America/Monterrey") {
        for (c in casos()) assertNull(c.clave, EspejoArbol.primeraDiferencia(c.monterrey, todo(c)))
    }

    @Test
    fun accionesIgualQueJsEnUtc() = enZona("UTC") {
        for (c in casos()) assertNull(c.clave, EspejoArbol.primeraDiferencia(c.utc, todo(c)))
    }

    @Test
    fun laPreguntaDelMenuEsLaDeEliminarCliente() {
        assertEquals("¿Eliminar a \"Ana López\"? No se puede deshacer.", FichaAcciones.preguntaEliminarMenu("Ana López"))
    }

    // ── Los pendientes de la ficha ──────────────────────────────────

    private val compromisos: Map<String, Any?> = mapOf(
            "-C02" to mapOf(
                "clienteKey" to "-J01",
                "tipo" to "pago",
                "fecha" to "2026-09-30",
                "estado" to "pendiente",
                "hora" to "10:30",
                "monto" to 304L,
                "nota" to "viene el mi\u00E9rcoles"
            ),
            "-C04" to mapOf(
                "clienteKey" to "-J01",
                "tipo" to "pago",
                "fecha" to "2026-09-30",
                "estado" to "pendiente",
                "hora" to "",
                "monto" to 250.5,
                "nota" to ""
            ),
            "-C06" to mapOf(
                "clienteKey" to "-J01",
                "tipo" to "pago",
                "fecha" to "2026-09-29",
                "estado" to "pendiente",
                "hora" to "1:00",
                "monto" to 0L,
                "nota" to "hora sin cero: \u00AB1:00\u00BB antes que \u00AB10:00\u00BB"
            ),
            "-C08" to mapOf(
                "clienteKey" to "-J01",
                "tipo" to "pago",
                "fecha" to "2026-09-28",
                "estado" to "cumplido",
                "hora" to "07:00",
                "monto" to 304L,
                "nota" to "cerrado"
            ),
            "-C10" to mapOf(
                "clienteKey" to 5L,
                "tipo" to "pago",
                "fecha" to "2026-09-30",
                "estado" to "pendiente",
                "hora" to "08:00",
                "monto" to 304L,
                "nota" to "clave num\u00E9rica: de nadie"
            ),
            "-C01" to mapOf(
                "clienteKey" to "-J01",
                "tipo" to "pago",
                "fecha" to "2026-10-10",
                "estado" to "pendiente",
                "hora" to "08:00",
                "monto" to 1500L,
                "nota" to "promete el sueldo"
            ),
            "-C03" to mapOf(
                "clienteKey" to "-J01",
                "tipo" to "nota",
                "fecha" to "2026-09-30",
                "estado" to "pendiente",
                "hora" to "08:00",
                "nota" to "tocar dos veces"
            ),
            "-C05" to mapOf(
                "clienteKey" to "-J01",
                "tipo" to "pago",
                "fecha" to "pronto",
                "estado" to "pendiente",
                "hora" to "09:00",
                "monto" to "350",
                "nota" to "fecha ilegible: al final"
            ),
            "-C07" to mapOf(
                "clienteKey" to "-J01",
                "tipo" to "pago",
                "fecha" to "2026-09-29",
                "estado" to "pendiente",
                "hora" to "10:00",
                "monto" to 304L,
                "nota" to 42L
            ),
            "-C09" to mapOf(
                "clienteKey" to "-J02",
                "tipo" to "nota",
                "fecha" to "2026-9-30",
                "estado" to "pendiente",
                "nota" to "otro cliente"
            ),
            "-C11" to mapOf(
                "clienteKey" to "-J01",
                "tipo" to "pago",
                "fecha" to "2026-03-08",
                "estado" to "pendiente",
                "hora" to "08:00",
                "monto" to 99.995,
                "nota" to "cambio de horario en Los \u00C1ngeles"
            )
        )

    @Test
    fun pendientesIgualQueJsEnMonterrey() = enZona("America/Monterrey") {
        assertNull("-J01", EspejoArbol.primeraDiferencia(listOf(
            mapOf(
                "fecha" to "8 mar 2026",
                "monto" to "\$99.995",
                "texto" to "cambio de horario en Los \u00C1ngeles"
            ),
            mapOf(
                "fecha" to "29 sep 2026",
                "monto" to "",
                "texto" to "hora sin cero: \u00AB1:00\u00BB antes que \u00AB10:00\u00BB"
            ),
            mapOf(
                "fecha" to "29 sep 2026",
                "monto" to "\$304",
                "texto" to 42L
            ),
            mapOf(
                "fecha" to "30 sep 2026",
                "monto" to "\$250.5",
                "texto" to ""
            ),
            mapOf(
                "fecha" to "30 sep 2026",
                "monto" to "",
                "texto" to "tocar dos veces"
            ),
            mapOf(
                "fecha" to "30 sep 2026",
                "monto" to "\$304",
                "texto" to "viene el mi\u00E9rcoles"
            ),
            mapOf(
                "fecha" to "10 oct 2026",
                "monto" to "\$1,500",
                "texto" to "promete el sueldo"
            ),
            mapOf(
                "fecha" to "pronto",
                "monto" to "\$350",
                "texto" to "fecha ilegible: al final"
            )
        ), FichaPendientes.armar(compromisos, "-J01")))
        assertNull("-J02", EspejoArbol.primeraDiferencia(listOf(
            mapOf(
                "fecha" to "30 sep 2026",
                "monto" to "",
                "texto" to "otro cliente"
            )
        ), FichaPendientes.armar(compromisos, "-J02")))
        assertNull("-J03", EspejoArbol.primeraDiferencia(listOf<Any?>(), FichaPendientes.armar(compromisos, "-J03")))
    }

    @Test
    fun pendientesIgualQueJsEnUtc() = enZona("UTC") {
        assertNull("-J01", EspejoArbol.primeraDiferencia(listOf(
            mapOf(
                "fecha" to "8 mar 2026",
                "monto" to "\$99.995",
                "texto" to "cambio de horario en Los \u00C1ngeles"
            ),
            mapOf(
                "fecha" to "29 sep 2026",
                "monto" to "",
                "texto" to "hora sin cero: \u00AB1:00\u00BB antes que \u00AB10:00\u00BB"
            ),
            mapOf(
                "fecha" to "29 sep 2026",
                "monto" to "\$304",
                "texto" to 42L
            ),
            mapOf(
                "fecha" to "30 sep 2026",
                "monto" to "\$250.5",
                "texto" to ""
            ),
            mapOf(
                "fecha" to "30 sep 2026",
                "monto" to "",
                "texto" to "tocar dos veces"
            ),
            mapOf(
                "fecha" to "30 sep 2026",
                "monto" to "\$304",
                "texto" to "viene el mi\u00E9rcoles"
            ),
            mapOf(
                "fecha" to "10 oct 2026",
                "monto" to "\$1,500",
                "texto" to "promete el sueldo"
            ),
            mapOf(
                "fecha" to "pronto",
                "monto" to "\$350",
                "texto" to "fecha ilegible: al final"
            )
        ), FichaPendientes.armar(compromisos, "-J01")))
        assertNull("-J02", EspejoArbol.primeraDiferencia(listOf(
            mapOf(
                "fecha" to "30 sep 2026",
                "monto" to "",
                "texto" to "otro cliente"
            )
        ), FichaPendientes.armar(compromisos, "-J02")))
        assertNull("-J03", EspejoArbol.primeraDiferencia(listOf<Any?>(), FichaPendientes.armar(compromisos, "-J03")))
    }

    @Test
    fun pendientesSinNodoOVacio() {
        assertEquals(0, FichaPendientes.armar(null, "-J01").size)
        assertEquals(0, FichaPendientes.armar("texto", "-J01").size)
        assertEquals(0, FichaPendientes.armar(mapOf<String, Any?>(), "-J01").size)
    }

    @Test
    fun lasHorasSeOrdenanComoLaIcu() {
        val pares = listOf("1:00" to "10:00", "08:00" to "8:00", "" to "08:00", "-5" to ":", "8.5" to "08:00", "10:30" to "10:30", "24:00" to "23:59", "830" to "8:30", "9" to "10")
        val esperado = listOf(-1, -1, -1, -1, 1, 0, 1, 1, 1)
        for (i in pares.indices) assertEquals(pares[i].toString(), esperado[i], FichaPendientes.compararComoLocale(pares[i].first, pares[i].second))
    }

    @Test
    fun codificarEsEncodeUriComponent() {
        val textos = listOf("C. 5 DE MAYO \"B\" 214", "Col. O'Higgins (norte)", "a+b=c&d/e?f#g", "\u00D1and\u00FA \uD83C\uDFE0", "23.7369164,-99.1386", "~!*()_-.", "Suelto \uD83D fin", "x\uDC00")
        val esperado = listOf<String?>("C.%205%20DE%20MAYO%20%22B%22%20214", "Col.%20O'Higgins%20(norte)", "a%2Bb%3Dc%26d%2Fe%3Ff%23g", "%C3%91and%C3%BA%20%F0%9F%8F%A0", "23.7369164%2C-99.1386", "~!*()_-.", null, null)
        for (i in textos.indices) assertEquals(textos[i], esperado[i], FichaAcciones.codificarComponente(textos[i]))
    }

    // ── La memoria de las fotos (window._fotoFicha) ────────────────

    /**
     * El guion: pedir, llega (con el valor del nodo), falla, avanzar (ms),
     * olvidar. Se reproduce la lógica de FichaCompleta.leerFotos con un
     * reloj a mano: memoria primero; si no, una lectura con reloj de
     * ESPERA_MS; lo que llega tarde se tira.
     */
    @Test
    fun laMemoriaDeLasFotosEsLaDeJs() {
        val ops: List<List<Any?>> = listOf(
            listOf<Any?>("pedir", "A", null),
            listOf<Any?>("llega", "A", mapOf(
                "persona" to "data:A",
                "domicilio" to "data:casaA"
            )),
            listOf<Any?>("pedir", "A", null),
            listOf<Any?>("pedir", "B", null),
            listOf<Any?>("avanzar", 2600L, null),
            listOf<Any?>("llega", "B", mapOf(
                "persona" to "data:B"
            )),
            listOf<Any?>("pedir", "B", null),
            listOf<Any?>("falla", "B", null),
            listOf<Any?>("pedir", "C", null),
            listOf<Any?>("llega", "C", null),
            listOf<Any?>("pedir", "C", null),
            listOf<Any?>("avanzar", 1860000L, null),
            listOf<Any?>("pedir", "A", null),
            listOf<Any?>("llega", "A", mapOf(
                "persona" to "data:A2"
            )),
            listOf<Any?>("olvidar", "C", null),
            listOf<Any?>("pedir", "C", null),
            listOf<Any?>("llega", "C", mapOf(
                "domicilio" to "data:casaC"
            )),
            listOf<Any?>("pedir", "X0", null),
            listOf<Any?>("llega", "X0", mapOf(
                "persona" to "x0"
            )),
            listOf<Any?>("pedir", "X1", null),
            listOf<Any?>("llega", "X1", mapOf(
                "persona" to "x1"
            )),
            listOf<Any?>("pedir", "X2", null),
            listOf<Any?>("llega", "X2", mapOf(
                "persona" to "x2"
            )),
            listOf<Any?>("pedir", "X3", null),
            listOf<Any?>("llega", "X3", mapOf(
                "persona" to "x3"
            )),
            listOf<Any?>("pedir", "X4", null),
            listOf<Any?>("llega", "X4", mapOf(
                "persona" to "x4"
            )),
            listOf<Any?>("pedir", "X5", null),
            listOf<Any?>("llega", "X5", mapOf(
                "persona" to "x5"
            )),
            listOf<Any?>("pedir", "X6", null),
            listOf<Any?>("llega", "X6", mapOf(
                "persona" to "x6"
            )),
            listOf<Any?>("pedir", "X7", null),
            listOf<Any?>("llega", "X7", mapOf(
                "persona" to "x7"
            )),
            listOf<Any?>("pedir", "X8", null),
            listOf<Any?>("llega", "X8", mapOf(
                "persona" to "x8"
            )),
            listOf<Any?>("pedir", "X9", null),
            listOf<Any?>("llega", "X9", mapOf(
                "persona" to "x9"
            )),
            listOf<Any?>("pedir", "X10", null),
            listOf<Any?>("llega", "X10", mapOf(
                "persona" to "x10"
            )),
            listOf<Any?>("pedir", "X11", null),
            listOf<Any?>("llega", "X11", mapOf(
                "persona" to "x11"
            )),
            listOf<Any?>("pedir", "X12", null),
            listOf<Any?>("llega", "X12", mapOf(
                "persona" to "x12"
            )),
            listOf<Any?>("pedir", "X13", null),
            listOf<Any?>("llega", "X13", mapOf(
                "persona" to "x13"
            )),
            listOf<Any?>("pedir", "X14", null),
            listOf<Any?>("llega", "X14", mapOf(
                "persona" to "x14"
            )),
            listOf<Any?>("pedir", "X15", null),
            listOf<Any?>("llega", "X15", mapOf(
                "persona" to "x15"
            )),
            listOf<Any?>("pedir", "X16", null),
            listOf<Any?>("llega", "X16", mapOf(
                "persona" to "x16"
            )),
            listOf<Any?>("pedir", "X17", null),
            listOf<Any?>("llega", "X17", mapOf(
                "persona" to "x17"
            )),
            listOf<Any?>("pedir", "X18", null),
            listOf<Any?>("llega", "X18", mapOf(
                "persona" to "x18"
            )),
            listOf<Any?>("pedir", "X19", null),
            listOf<Any?>("llega", "X19", mapOf(
                "persona" to "x19"
            )),
            listOf<Any?>("pedir", "X20", null),
            listOf<Any?>("llega", "X20", mapOf(
                "persona" to "x20"
            )),
            listOf<Any?>("pedir", "X21", null),
            listOf<Any?>("llega", "X21", mapOf(
                "persona" to "x21"
            )),
            listOf<Any?>("pedir", "X22", null),
            listOf<Any?>("llega", "X22", mapOf(
                "persona" to "x22"
            )),
            listOf<Any?>("pedir", "X23", null),
            listOf<Any?>("llega", "X23", mapOf(
                "persona" to "x23"
            )),
            listOf<Any?>("pedir", "X24", null),
            listOf<Any?>("llega", "X24", mapOf(
                "persona" to "x24"
            )),
            listOf<Any?>("pedir", "X25", null),
            listOf<Any?>("llega", "X25", mapOf(
                "persona" to "x25"
            )),
            listOf<Any?>("pedir", "X26", null),
            listOf<Any?>("llega", "X26", mapOf(
                "persona" to "x26"
            )),
            listOf<Any?>("pedir", "X27", null),
            listOf<Any?>("llega", "X27", mapOf(
                "persona" to "x27"
            )),
            listOf<Any?>("pedir", "X28", null),
            listOf<Any?>("llega", "X28", mapOf(
                "persona" to "x28"
            )),
            listOf<Any?>("pedir", "X29", null),
            listOf<Any?>("llega", "X29", mapOf(
                "persona" to "x29"
            )),
            listOf<Any?>("pedir", "X30", null),
            listOf<Any?>("llega", "X30", mapOf(
                "persona" to "x30"
            )),
            listOf<Any?>("pedir", "X31", null),
            listOf<Any?>("llega", "X31", mapOf(
                "persona" to "x31"
            )),
            listOf<Any?>("pedir", "X32", null),
            listOf<Any?>("llega", "X32", mapOf(
                "persona" to "x32"
            )),
            listOf<Any?>("pedir", "X33", null),
            listOf<Any?>("llega", "X33", mapOf(
                "persona" to "x33"
            )),
            listOf<Any?>("pedir", "X34", null),
            listOf<Any?>("llega", "X34", mapOf(
                "persona" to "x34"
            )),
            listOf<Any?>("pedir", "X35", null),
            listOf<Any?>("llega", "X35", mapOf(
                "persona" to "x35"
            )),
            listOf<Any?>("pedir", "X36", null),
            listOf<Any?>("llega", "X36", mapOf(
                "persona" to "x36"
            )),
            listOf<Any?>("pedir", "X37", null),
            listOf<Any?>("llega", "X37", mapOf(
                "persona" to "x37"
            )),
            listOf<Any?>("pedir", "X38", null),
            listOf<Any?>("llega", "X38", mapOf(
                "persona" to "x38"
            )),
            listOf<Any?>("pedir", "X39", null),
            listOf<Any?>("llega", "X39", mapOf(
                "persona" to "x39"
            )),
            listOf<Any?>("pedir", "X40", null),
            listOf<Any?>("llega", "X40", mapOf(
                "persona" to "x40"
            )),
            listOf<Any?>("pedir", "X41", null),
            listOf<Any?>("llega", "X41", mapOf(
                "persona" to "x41"
            )),
            listOf<Any?>("pedir", "A", null),
            listOf<Any?>("llega", "A", mapOf(
                "persona" to "data:A3"
            ))
        )
        val mem = FichaFotosMemoria()
        var reloj = 1790618400000L
        class Lectura(val i: Int, val hasta: Long) { var hecho = false }
        val lecturas = HashMap<String, ArrayList<Lectura>>()
        val todas = ArrayList<Lectura>()
        val res = ArrayList<List<String>?>()
        fun vencer(hasta: Long) {
            for (x in todas) if (!x.hecho && x.hasta <= hasta) { x.hecho = true; res[x.i] = listOf(FichaFotosMemoria.AGOTADO, "", "") }
        }
        for (op in ops) {
            val que = op[0] as String
            if (que == "avanzar") {
                reloj += op[1] as Long
                vencer(reloj)
            } else if (que == "olvidar") {
                mem.olvidar(op[1] as String)
            } else if (que == "pedir") {
                val c = op[1] as String
                val hit = mem.buscar(c, reloj)
                if (hit != null) {
                    res.add(listOf(FichaFotosMemoria.MEMORIA, FichaFotosMemoria.foto(hit.valor, "persona"), FichaFotosMemoria.foto(hit.valor, "domicilio")))
                } else {
                    res.add(null)
                    val l = Lectura(res.size - 1, reloj + FichaFotosMemoria.ESPERA_MS)
                    todas.add(l)
                    lecturas.getOrPut(c) { ArrayList() }.add(l)
                }
            } else {
                // llega / falla: contesta la lectura más vieja de ese cliente
                val l = lecturas[op[1] as String]
                val x = if (l == null || l.isEmpty()) null else l.removeAt(0)
                if (x != null && !x.hecho) {
                    x.hecho = true
                    if (que == "falla") {
                        res[x.i] = listOf(FichaFotosMemoria.ERROR, "", "")
                    } else {
                        mem.guardar(op[1] as String, op[2], reloj)
                        res[x.i] = listOf(FichaFotosMemoria.RED, FichaFotosMemoria.foto(op[2], "persona"), FichaFotosMemoria.foto(op[2], "domicilio"))
                    }
                }
            }
        }
        vencer(reloj + FichaFotosMemoria.ESPERA_MS + 1)
        val esperado = listOf(
            listOf(
                "red",
                "data:A",
                "data:casaA"
            ),
            listOf(
                "memoria",
                "data:A",
                "data:casaA"
            ),
            listOf(
                "se agot\u00F3",
                "",
                ""
            ),
            listOf(
                "error",
                "",
                ""
            ),
            listOf(
                "red",
                "",
                ""
            ),
            listOf(
                "memoria",
                "",
                ""
            ),
            listOf(
                "red",
                "data:A2",
                ""
            ),
            listOf(
                "red",
                "",
                "data:casaC"
            ),
            listOf(
                "red",
                "x0",
                ""
            ),
            listOf(
                "red",
                "x1",
                ""
            ),
            listOf(
                "red",
                "x2",
                ""
            ),
            listOf(
                "red",
                "x3",
                ""
            ),
            listOf(
                "red",
                "x4",
                ""
            ),
            listOf(
                "red",
                "x5",
                ""
            ),
            listOf(
                "red",
                "x6",
                ""
            ),
            listOf(
                "red",
                "x7",
                ""
            ),
            listOf(
                "red",
                "x8",
                ""
            ),
            listOf(
                "red",
                "x9",
                ""
            ),
            listOf(
                "red",
                "x10",
                ""
            ),
            listOf(
                "red",
                "x11",
                ""
            ),
            listOf(
                "red",
                "x12",
                ""
            ),
            listOf(
                "red",
                "x13",
                ""
            ),
            listOf(
                "red",
                "x14",
                ""
            ),
            listOf(
                "red",
                "x15",
                ""
            ),
            listOf(
                "red",
                "x16",
                ""
            ),
            listOf(
                "red",
                "x17",
                ""
            ),
            listOf(
                "red",
                "x18",
                ""
            ),
            listOf(
                "red",
                "x19",
                ""
            ),
            listOf(
                "red",
                "x20",
                ""
            ),
            listOf(
                "red",
                "x21",
                ""
            ),
            listOf(
                "red",
                "x22",
                ""
            ),
            listOf(
                "red",
                "x23",
                ""
            ),
            listOf(
                "red",
                "x24",
                ""
            ),
            listOf(
                "red",
                "x25",
                ""
            ),
            listOf(
                "red",
                "x26",
                ""
            ),
            listOf(
                "red",
                "x27",
                ""
            ),
            listOf(
                "red",
                "x28",
                ""
            ),
            listOf(
                "red",
                "x29",
                ""
            ),
            listOf(
                "red",
                "x30",
                ""
            ),
            listOf(
                "red",
                "x31",
                ""
            ),
            listOf(
                "red",
                "x32",
                ""
            ),
            listOf(
                "red",
                "x33",
                ""
            ),
            listOf(
                "red",
                "x34",
                ""
            ),
            listOf(
                "red",
                "x35",
                ""
            ),
            listOf(
                "red",
                "x36",
                ""
            ),
            listOf(
                "red",
                "x37",
                ""
            ),
            listOf(
                "red",
                "x38",
                ""
            ),
            listOf(
                "red",
                "x39",
                ""
            ),
            listOf(
                "red",
                "x40",
                ""
            ),
            listOf(
                "red",
                "x41",
                ""
            ),
            listOf(
                "red",
                "data:A3",
                ""
            )
        )
        assertNull(EspejoArbol.primeraDiferencia(esperado, res))
        assertEquals(listOf(
            "X3",
            "X4",
            "X5",
            "X6",
            "X7",
            "X8",
            "X9",
            "X10",
            "X11",
            "X12",
            "X13",
            "X14",
            "X15",
            "X16",
            "X17",
            "X18",
            "X19",
            "X20",
            "X21",
            "X22",
            "X23",
            "X24",
            "X25",
            "X26",
            "X27",
            "X28",
            "X29",
            "X30",
            "X31",
            "X32",
            "X33",
            "X34",
            "X35",
            "X36",
            "X37",
            "X38",
            "X39",
            "X40",
            "X41",
            "A"
        ), mem.claves())
    }

    // ── Cuándo Kotlin pone fotos y pendientes (FichaCompletaReglas) ─

    @Test
    fun laCompuerta() {
        assertTrue(FichaCompletaReglas.compuerta(false, true, 3, 0, 0, "x")!!.contains("interruptor"))
        assertTrue(FichaCompletaReglas.compuerta(true, true, 0, 0, 0, "x")!!.contains("aún no confirma"))
        assertTrue(FichaCompletaReglas.compuerta(true, true, 5, 1, 0, "x")!!.contains("diferencia"))
        assertTrue(FichaCompletaReglas.compuerta(true, true, 5, 0, 1, "x")!!.contains("error"))
        assertNull(FichaCompletaReglas.compuerta(true, true, 1, 0, 0, "x"))
    }

    @Test
    fun loQueSeHaceCuandoLlegaJs() {
        fun d(pend: Boolean, fotos: Boolean, pendIg: Boolean, oK: String?, pK: String, oJ: String, pJ: String) =
            FichaCompletaReglas.decidir(pend, fotos, pendIg, oK, pK, "", oJ, pJ, "")
        val completar = FichaCompletaReglas.Decision.COMPLETAR_JS
        val esperar = FichaCompletaReglas.Decision.ESPERAR_FOTOS
        val soloEspejo = FichaCompletaReglas.Decision.SOLO_ESPEJO
        assertEquals(completar, d(false, true, true, "red", "a", "red", "a"))
        assertEquals(completar, d(true, false, true, "red", "a", "red", "a"))
        assertEquals(completar, d(true, true, false, "red", "a", "red", "a"))
        assertEquals(esperar, d(true, true, true, null, "", "red", "a"))
        assertEquals(soloEspejo, d(true, true, true, "memoria", "a", "red", "a"))
        assertEquals(completar, d(true, true, true, "red", "a", "red", "b"))
        assertEquals(completar, d(true, true, true, "se agotó", "", "red", "a"))
        assertEquals(soloEspejo, d(true, true, true, "se agotó", "", "sin fotos", ""))
        assertEquals(soloEspejo, d(true, true, true, "red", "a", "se agotó", ""))
        assertEquals(soloEspejo, d(true, true, true, "sin fotos", "", "sin fotos", ""))
    }

    @Test
    fun laHuellaDeUnaFoto() {
        assertEquals("", FichaFotosMemoria.huella(""))
        assertEquals(FichaFotosMemoria.huella("data:abc"), FichaFotosMemoria.huella("data:abc"))
        assertTrue(FichaFotosMemoria.huella("data:abc") != FichaFotosMemoria.huella("data:abd"))
    }

    /** -J01 — convenio completo */
    private fun caso01(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "numCliente" to "01-01-09305-1774743",
            "telefono" to "8341600611",
            "domicilio" to "C. 5 DE MAYO \"B\" 214",
            "nombre" to "Kenia Judith Ruvalcaba Hern\u00E1ndez",
            "historialPagos" to listOf(
                mapOf(
                    "fecha" to "7/9/2026",
                    "monto" to 304L,
                    "nota" to ""
                )
            )
        )
        val monterrey: Map<String, Any?> = mapOf(
            "llamar" to "tel:8341600611",
            "compartir" to mapOf(
                "texto" to "\uD83D\uDC64 Kenia Judith Ruvalcaba Hern\u00E1ndez\u000A#01-01-09305-1774743\u000A\uD83D\uDCDE 8341600611\u000A\uD83D\uDCCD C. 5 DE MAYO \"B\" 214\u000AD\u00EDa de pago: Lunes\u000ACuota: \$304 \u00B7 9/30 pagos\u000ASaldo pendiente: \$6,384\u000AEstado: Vencido",
                "asunto" to "Kenia Judith Ruvalcaba Hern\u00E1ndez"
            ),
            "mapa" to mapOf(
                "abrir" to "https://www.google.com/maps/search/?api=1&query=C.%205%20DE%20MAYO%20%22B%22%20214"
            ),
            "noContactable" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a Kenia Judith Ruvalcaba Hern\u00E1ndez como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to "Cambio de domicilio",
                "op" to "update",
                "ruta" to "clientes/-J01",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Kenia \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "noContactableConZona" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a Kenia Judith Ruvalcaba Hern\u00E1ndez como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J01",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Kenia \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "reactivar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J01",
                "valor" to mapOf(
                    "noContactable" to false,
                    "zonaOriginal" to null,
                    "zona" to ""
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Kenia reactivado",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo reactivar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "eliminar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "remove",
                "ruta" to "clientes/-J01",
                "valor" to null,
                "enCurso" to "Eliminando\u2026",
                "exito" to mapOf(
                    "texto" to "Eliminado",
                    "vibra" to null
                ),
                "fallo" to mapOf(
                    "texto" to "Error al eliminar",
                    "vibra" to null
                ),
                "despues" to listOf(
                    "fotosClientes/-J01",
                    "fotosMini/-J01"
                ),
                "marca" to null
            ),
            "cobros" to listOf(
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J01",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "7/9/2026",
                                "monto" to 304L,
                                "nota" to ""
                            ),
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 304L,
                                "nota" to ""
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$304 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J01",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "7/9/2026",
                                "monto" to 304L,
                                "nota" to ""
                            ),
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 150.5,
                                "nota" to "abono en tienda \u00B7 Abono parcial"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$150.5 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J01",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "7/9/2026",
                                "monto" to 304L,
                                "nota" to ""
                            ),
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 10000000L,
                                "nota" to "Pago extra"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$10,000,000 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                )
            ),
            "menu" to listOf(
                listOf(
                    "ficha",
                    "Ver ficha completa"
                ),
                listOf(
                    "editar",
                    "Editar cliente"
                ),
                listOf(
                    "noContactable",
                    "Marcar No contactable"
                ),
                listOf(
                    "eliminar",
                    "Eliminar cliente"
                )
            ),
            "preguntaMenu" to "Kenia Judith Ruvalcaba Hern\u00E1ndez"
        )
        return Caso("-J01", crudo, monterrey, monterrey)
    }

    /** -J02 — historial como OBJETO con claves push: el cobro lo pone en el orden de JS */
    private fun caso02(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "numCliente" to "01-01-09305-1774743",
            "telefono" to "8341600611",
            "domicilio" to "C. 5 DE MAYO \"B\" 214",
            "nombre" to "YANEZ ESPINOZA JORGE",
            "historialPagos" to mapOf(
                "-Nb2" to mapOf(
                    "fecha" to "21/9/2026",
                    "monto" to 304L
                ),
                "-Na9" to mapOf(
                    "fecha" to "14/9/2026",
                    "monto" to 304L,
                    "nota" to "abon\u00F3"
                ),
                "-Nc1" to mapOf(
                    "fecha" to "7/9/2026",
                    "monto" to 304L
                )
            )
        )
        val monterrey: Map<String, Any?> = mapOf(
            "llamar" to "tel:8341600611",
            "compartir" to mapOf(
                "texto" to "\uD83D\uDC64 YANEZ ESPINOZA JORGE\u000A#01-01-09305-1774743\u000A\uD83D\uDCDE 8341600611\u000A\uD83D\uDCCD C. 5 DE MAYO \"B\" 214\u000AD\u00EDa de pago: Lunes\u000ACuota: \$304 \u00B7 9/30 pagos\u000ASaldo pendiente: \$6,384\u000AEstado: Vencido",
                "asunto" to "YANEZ ESPINOZA JORGE"
            ),
            "mapa" to mapOf(
                "abrir" to "https://www.google.com/maps/search/?api=1&query=C.%205%20DE%20MAYO%20%22B%22%20214"
            ),
            "noContactable" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a YANEZ ESPINOZA JORGE como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to "Cambio de domicilio",
                "op" to "update",
                "ruta" to "clientes/-J02",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "YANEZ \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "noContactableConZona" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a YANEZ ESPINOZA JORGE como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J02",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "YANEZ \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "reactivar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J02",
                "valor" to mapOf(
                    "noContactable" to false,
                    "zonaOriginal" to null,
                    "zona" to ""
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "YANEZ reactivado",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo reactivar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "eliminar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "remove",
                "ruta" to "clientes/-J02",
                "valor" to null,
                "enCurso" to "Eliminando\u2026",
                "exito" to mapOf(
                    "texto" to "Eliminado",
                    "vibra" to null
                ),
                "fallo" to mapOf(
                    "texto" to "Error al eliminar",
                    "vibra" to null
                ),
                "despues" to listOf(
                    "fotosClientes/-J02",
                    "fotosMini/-J02"
                ),
                "marca" to null
            ),
            "cobros" to listOf(
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J02",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "14/9/2026",
                                "monto" to 304L,
                                "nota" to "abon\u00F3"
                            ),
                            mapOf(
                                "fecha" to "21/9/2026",
                                "monto" to 304L
                            ),
                            mapOf(
                                "fecha" to "7/9/2026",
                                "monto" to 304L
                            ),
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 304L,
                                "nota" to ""
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$304 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J02",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "14/9/2026",
                                "monto" to 304L,
                                "nota" to "abon\u00F3"
                            ),
                            mapOf(
                                "fecha" to "21/9/2026",
                                "monto" to 304L
                            ),
                            mapOf(
                                "fecha" to "7/9/2026",
                                "monto" to 304L
                            ),
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 150.5,
                                "nota" to "abono en tienda \u00B7 Abono parcial"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$150.5 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J02",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "14/9/2026",
                                "monto" to 304L,
                                "nota" to "abon\u00F3"
                            ),
                            mapOf(
                                "fecha" to "21/9/2026",
                                "monto" to 304L
                            ),
                            mapOf(
                                "fecha" to "7/9/2026",
                                "monto" to 304L
                            ),
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 10000000L,
                                "nota" to "Pago extra"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$10,000,000 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                )
            ),
            "menu" to listOf(
                listOf(
                    "ficha",
                    "Ver ficha completa"
                ),
                listOf(
                    "editar",
                    "Editar cliente"
                ),
                listOf(
                    "noContactable",
                    "Marcar No contactable"
                ),
                listOf(
                    "eliminar",
                    "Eliminar cliente"
                )
            ),
            "preguntaMenu" to "YANEZ ESPINOZA JORGE"
        )
        return Caso("-J02", crudo, monterrey, monterrey)
    }

    /** -J03 — no contactable con zona original */
    private fun caso03(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Cambio de domicilio",
            "numCliente" to "01-01-09305-1774743",
            "telefono" to "8341600611",
            "domicilio" to "C. 5 DE MAYO \"B\" 214",
            "nombre" to "Se Mudo",
            "zonaOriginal" to "Obrera"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "llamar" to "tel:8341600611",
            "compartir" to mapOf(
                "texto" to "\uD83D\uDC64 Se Mudo\u000A#01-01-09305-1774743\u000A\uD83D\uDCDE 8341600611\u000A\uD83D\uDCCD C. 5 DE MAYO \"B\" 214\u000AD\u00EDa de pago: Lunes\u000ACuota: \$304 \u00B7 9/30 pagos\u000ASaldo pendiente: \$6,384\u000AEstado: Vencido",
                "asunto" to "Se Mudo"
            ),
            "mapa" to mapOf(
                "abrir" to "https://www.google.com/maps/search/?api=1&query=C.%205%20DE%20MAYO%20%22B%22%20214"
            ),
            "noContactable" to mapOf(
                "tipo" to "aviso",
                "aviso" to mapOf(
                    "texto" to "Ya estaba en Cambio de domicilio",
                    "vibra" to null
                )
            ),
            "noContactableConZona" to mapOf(
                "tipo" to "aviso",
                "aviso" to mapOf(
                    "texto" to "Ya estaba en Cambio de domicilio",
                    "vibra" to null
                )
            ),
            "reactivar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J03",
                "valor" to mapOf(
                    "noContactable" to false,
                    "zonaOriginal" to null,
                    "zona" to "Obrera"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Se reactivado en Obrera",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo reactivar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "eliminar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "remove",
                "ruta" to "clientes/-J03",
                "valor" to null,
                "enCurso" to "Eliminando\u2026",
                "exito" to mapOf(
                    "texto" to "Eliminado",
                    "vibra" to null
                ),
                "fallo" to mapOf(
                    "texto" to "Error al eliminar",
                    "vibra" to null
                ),
                "despues" to listOf(
                    "fotosClientes/-J03",
                    "fotosMini/-J03"
                ),
                "marca" to null
            ),
            "cobros" to listOf(
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J03",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 304L,
                                "nota" to ""
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$304 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J03",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 150.5,
                                "nota" to "abono en tienda \u00B7 Abono parcial"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$150.5 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J03",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 10000000L,
                                "nota" to "Pago extra"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$10,000,000 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                )
            ),
            "menu" to listOf(
                listOf(
                    "ficha",
                    "Ver ficha completa"
                ),
                listOf(
                    "editar",
                    "Editar cliente"
                ),
                listOf(
                    "reactivar",
                    "Reactivar contacto (volver a Obrera)"
                ),
                listOf(
                    "eliminar",
                    "Eliminar cliente"
                )
            ),
            "preguntaMenu" to "Se Mudo"
        )
        return Caso("-J03", crudo, monterrey, monterrey)
    }

    /** -J04 — nombre guardado como número: el aviso lo dice con su texto (v421; antes JS lanzaba y decía «No se pudo marcar») */
    private fun caso04(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "numCliente" to "01-01-09305-1774743",
            "telefono" to 8341600611L,
            "domicilio" to "C. 5 DE MAYO \"B\" 214",
            "nombre" to 12345L
        )
        val monterrey: Map<String, Any?> = mapOf(
            "llamar" to "tel:8341600611",
            "compartir" to mapOf(
                "texto" to "\uD83D\uDC64 12345\u000A#01-01-09305-1774743\u000A\uD83D\uDCDE 8341600611\u000A\uD83D\uDCCD C. 5 DE MAYO \"B\" 214\u000AD\u00EDa de pago: Lunes\u000ACuota: \$304 \u00B7 9/30 pagos\u000ASaldo pendiente: \$6,384\u000AEstado: Vencido",
                "asunto" to ""
            ),
            "mapa" to mapOf(
                "abrir" to "https://www.google.com/maps/search/?api=1&query=C.%205%20DE%20MAYO%20%22B%22%20214"
            ),
            "noContactable" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a 12345 como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to "Cambio de domicilio",
                "op" to "update",
                "ruta" to "clientes/-J04",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "12345 \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "noContactableConZona" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a 12345 como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J04",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "12345 \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "reactivar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J04",
                "valor" to mapOf(
                    "noContactable" to false,
                    "zonaOriginal" to null,
                    "zona" to ""
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "12345 reactivado",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo reactivar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "eliminar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "remove",
                "ruta" to "clientes/-J04",
                "valor" to null,
                "enCurso" to "Eliminando\u2026",
                "exito" to mapOf(
                    "texto" to "Eliminado",
                    "vibra" to null
                ),
                "fallo" to mapOf(
                    "texto" to "Error al eliminar",
                    "vibra" to null
                ),
                "despues" to listOf(
                    "fotosClientes/-J04",
                    "fotosMini/-J04"
                ),
                "marca" to null
            ),
            "cobros" to listOf(
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J04",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 304L,
                                "nota" to ""
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$304 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J04",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 150.5,
                                "nota" to "abono en tienda \u00B7 Abono parcial"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$150.5 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J04",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 10000000L,
                                "nota" to "Pago extra"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$10,000,000 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                )
            ),
            "menu" to null,
            "preguntaMenu" to null
        )
        return Caso("-J04", crudo, monterrey, monterrey)
    }

    /** -J05 — ruta sin monto ni teléfono, con coordenadas */
    private fun caso05(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "ruta",
            "nombre" to "ZU\u00D1IGA LOPEZ MARIA",
            "zona" to "Obrera",
            "diaPago" to "Lunes",
            "domLat" to 23.7369164,
            "domLng" to -99.1386
        )
        val monterrey: Map<String, Any?> = mapOf(
            "llamar" to null,
            "compartir" to mapOf(
                "texto" to "\uD83D\uDC64 ZU\u00D1IGA LOPEZ MARIA\u000AD\u00EDa de pago: Lunes\u000AEstado: Ruta",
                "asunto" to "ZU\u00D1IGA LOPEZ MARIA"
            ),
            "mapa" to mapOf(
                "abrir" to "https://www.google.com/maps/search/?api=1&query=23.7369164%2C-99.1386"
            ),
            "noContactable" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a ZU\u00D1IGA LOPEZ MARIA como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to "Cambio de domicilio",
                "op" to "update",
                "ruta" to "clientes/-J05",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Obrera",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "ZU\u00D1IGA \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "noContactableConZona" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a ZU\u00D1IGA LOPEZ MARIA como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J05",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Obrera",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "ZU\u00D1IGA \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "reactivar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J05",
                "valor" to mapOf(
                    "noContactable" to false,
                    "zonaOriginal" to null,
                    "zona" to ""
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "ZU\u00D1IGA reactivado",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo reactivar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "eliminar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "remove",
                "ruta" to "clientes/-J05",
                "valor" to null,
                "enCurso" to "Eliminando\u2026",
                "exito" to mapOf(
                    "texto" to "Eliminado",
                    "vibra" to null
                ),
                "fallo" to mapOf(
                    "texto" to "Error al eliminar",
                    "vibra" to null
                ),
                "despues" to listOf(
                    "fotosClientes/-J05",
                    "fotosMini/-J05"
                ),
                "marca" to null
            ),
            "cobros" to listOf(
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J05",
                    "valor" to mapOf(
                        "pagosRealizados" to 1L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 304L,
                                "nota" to "Pago extra"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$304 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J05",
                    "valor" to mapOf(
                        "pagosRealizados" to 1L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 150.5,
                                "nota" to "abono en tienda \u00B7 Pago extra"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$150.5 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J05",
                    "valor" to mapOf(
                        "pagosRealizados" to 1L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 10000000L,
                                "nota" to "Pago extra"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$10,000,000 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                )
            ),
            "menu" to listOf(
                listOf(
                    "ficha",
                    "Ver ficha completa"
                ),
                listOf(
                    "editar",
                    "Editar cliente"
                ),
                listOf(
                    "noContactable",
                    "Marcar No contactable"
                ),
                listOf(
                    "eliminar",
                    "Eliminar cliente"
                )
            ),
            "preguntaMenu" to "ZU\u00D1IGA LOPEZ MARIA"
        )
        return Caso("-J05", crudo, monterrey, monterrey)
    }

    /** -J06 — números como texto: la cuota "304" nunca es === al monto */
    private fun caso06(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to "30",
            "pagosRealizados" to "5",
            "cuotaSemanal" to "304",
            "pagoInicial" to "500",
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "numCliente" to "01-01-09305-1774743",
            "telefono" to "8341600611",
            "domicilio" to "C. 5 DE MAYO \"B\" 214",
            "nombre" to "Numeros Texto"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "llamar" to "tel:8341600611",
            "compartir" to mapOf(
                "texto" to "\uD83D\uDC64 Numeros Texto\u000A#01-01-09305-1774743\u000A\uD83D\uDCDE 8341600611\u000A\uD83D\uDCCD C. 5 DE MAYO \"B\" 214\u000AD\u00EDa de pago: Lunes\u000ACuota: \$304 \u00B7 5/30 pagos\u000ASaldo pendiente: \$7,600\u000AEstado: Liquidado",
                "asunto" to "Numeros Texto"
            ),
            "mapa" to mapOf(
                "abrir" to "https://www.google.com/maps/search/?api=1&query=C.%205%20DE%20MAYO%20%22B%22%20214"
            ),
            "noContactable" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a Numeros Texto como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to "Cambio de domicilio",
                "op" to "update",
                "ruta" to "clientes/-J06",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Numeros \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "noContactableConZona" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a Numeros Texto como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J06",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Numeros \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "reactivar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J06",
                "valor" to mapOf(
                    "noContactable" to false,
                    "zonaOriginal" to null,
                    "zona" to ""
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Numeros reactivado",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo reactivar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "eliminar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "remove",
                "ruta" to "clientes/-J06",
                "valor" to null,
                "enCurso" to "Eliminando\u2026",
                "exito" to mapOf(
                    "texto" to "Eliminado",
                    "vibra" to null
                ),
                "fallo" to mapOf(
                    "texto" to "Error al eliminar",
                    "vibra" to null
                ),
                "despues" to listOf(
                    "fotosClientes/-J06",
                    "fotosMini/-J06"
                ),
                "marca" to null
            ),
            "cobros" to listOf(
                mapOf(
                    "tipo" to "js"
                ),
                mapOf(
                    "tipo" to "js"
                ),
                mapOf(
                    "tipo" to "js"
                )
            ),
            "menu" to listOf(
                listOf(
                    "ficha",
                    "Ver ficha completa"
                ),
                listOf(
                    "editar",
                    "Editar cliente"
                ),
                listOf(
                    "noContactable",
                    "Marcar No contactable"
                ),
                listOf(
                    "eliminar",
                    "Eliminar cliente"
                )
            ),
            "preguntaMenu" to "Numeros Texto"
        )
        return Caso("-J06", crudo, monterrey, monterrey)
    }

    /** -J07 — ya liquidado: el cobro se le deja a JS */
    private fun caso07(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 30L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "numCliente" to "01-01-09305-1774743",
            "telefono" to "8341600611",
            "domicilio" to "C. 5 DE MAYO \"B\" 214",
            "nombre" to "Ya Liquidado"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "llamar" to "tel:8341600611",
            "compartir" to mapOf(
                "texto" to "\uD83D\uDC64 Ya Liquidado\u000A#01-01-09305-1774743\u000A\uD83D\uDCDE 8341600611\u000A\uD83D\uDCCD C. 5 DE MAYO \"B\" 214\u000AD\u00EDa de pago: Lunes\u000ACuota: \$304 \u00B7 30/30 pagos\u000ASaldo pendiente: Liquidado\u000AEstado: Liquidado",
                "asunto" to "Ya Liquidado"
            ),
            "mapa" to mapOf(
                "abrir" to "https://www.google.com/maps/search/?api=1&query=C.%205%20DE%20MAYO%20%22B%22%20214"
            ),
            "noContactable" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a Ya Liquidado como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to "Cambio de domicilio",
                "op" to "update",
                "ruta" to "clientes/-J07",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Ya \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "noContactableConZona" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a Ya Liquidado como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J07",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Ya \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "reactivar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J07",
                "valor" to mapOf(
                    "noContactable" to false,
                    "zonaOriginal" to null,
                    "zona" to ""
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Ya reactivado",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo reactivar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "eliminar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "remove",
                "ruta" to "clientes/-J07",
                "valor" to null,
                "enCurso" to "Eliminando\u2026",
                "exito" to mapOf(
                    "texto" to "Eliminado",
                    "vibra" to null
                ),
                "fallo" to mapOf(
                    "texto" to "Error al eliminar",
                    "vibra" to null
                ),
                "despues" to listOf(
                    "fotosClientes/-J07",
                    "fotosMini/-J07"
                ),
                "marca" to null
            ),
            "cobros" to listOf(
                mapOf(
                    "tipo" to "js"
                ),
                mapOf(
                    "tipo" to "js"
                ),
                mapOf(
                    "tipo" to "js"
                )
            ),
            "menu" to listOf(
                listOf(
                    "ficha",
                    "Ver ficha completa"
                ),
                listOf(
                    "editar",
                    "Editar cliente"
                ),
                listOf(
                    "noContactable",
                    "Marcar No contactable"
                ),
                listOf(
                    "eliminar",
                    "Eliminar cliente"
                )
            ),
            "preguntaMenu" to "Ya Liquidado"
        )
        return Caso("-J07", crudo, monterrey, monterrey)
    }

    /** -J08 — domicilio solo con espacios: «Escribe primero el domicilio.» */
    private fun caso08(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "numCliente" to "01-01-09305-1774743",
            "telefono" to "8341600611",
            "domicilio" to "   ",
            "nombre" to "Sin Domicilio"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "llamar" to "tel:8341600611",
            "compartir" to mapOf(
                "texto" to "\uD83D\uDC64 Sin Domicilio\u000A#01-01-09305-1774743\u000A\uD83D\uDCDE 8341600611\u000A\uD83D\uDCCD    \u000AD\u00EDa de pago: Lunes\u000ACuota: \$304 \u00B7 9/30 pagos\u000ASaldo pendiente: \$6,384\u000AEstado: Vencido",
                "asunto" to "Sin Domicilio"
            ),
            "mapa" to mapOf(
                "aviso" to "Escribe primero el domicilio."
            ),
            "noContactable" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a Sin Domicilio como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to "Cambio de domicilio",
                "op" to "update",
                "ruta" to "clientes/-J08",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Sin \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "noContactableConZona" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a Sin Domicilio como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J08",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Sin \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "reactivar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J08",
                "valor" to mapOf(
                    "noContactable" to false,
                    "zonaOriginal" to null,
                    "zona" to ""
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Sin reactivado",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo reactivar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "eliminar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "remove",
                "ruta" to "clientes/-J08",
                "valor" to null,
                "enCurso" to "Eliminando\u2026",
                "exito" to mapOf(
                    "texto" to "Eliminado",
                    "vibra" to null
                ),
                "fallo" to mapOf(
                    "texto" to "Error al eliminar",
                    "vibra" to null
                ),
                "despues" to listOf(
                    "fotosClientes/-J08",
                    "fotosMini/-J08"
                ),
                "marca" to null
            ),
            "cobros" to listOf(
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J08",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 304L,
                                "nota" to ""
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$304 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J08",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 150.5,
                                "nota" to "abono en tienda \u00B7 Abono parcial"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$150.5 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J08",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 10000000L,
                                "nota" to "Pago extra"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$10,000,000 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                )
            ),
            "menu" to listOf(
                listOf(
                    "ficha",
                    "Ver ficha completa"
                ),
                listOf(
                    "editar",
                    "Editar cliente"
                ),
                listOf(
                    "noContactable",
                    "Marcar No contactable"
                ),
                listOf(
                    "eliminar",
                    "Eliminar cliente"
                )
            ),
            "preguntaMenu" to "Sin Domicilio"
        )
        return Caso("-J08", crudo, monterrey, monterrey)
    }

    /** -J09 — nombre con apóstrofo y bandera no contactable sin zona original */
    private fun caso09(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "numCliente" to "01-01-09305-1774743",
            "telefono" to "8341600611",
            "domicilio" to "C. 5 DE MAYO \"B\" 214",
            "nombre" to "O'Brien P\u00E9rez",
            "noContactable" to true
        )
        val monterrey: Map<String, Any?> = mapOf(
            "llamar" to "tel:8341600611",
            "compartir" to mapOf(
                "texto" to "\uD83D\uDC64 O'Brien P\u00E9rez\u000A#01-01-09305-1774743\u000A\uD83D\uDCDE 8341600611\u000A\uD83D\uDCCD C. 5 DE MAYO \"B\" 214\u000AD\u00EDa de pago: Lunes\u000ACuota: \$304 \u00B7 9/30 pagos\u000ASaldo pendiente: \$6,384\u000AEstado: Vencido",
                "asunto" to "O'Brien P\u00E9rez"
            ),
            "mapa" to mapOf(
                "abrir" to "https://www.google.com/maps/search/?api=1&query=C.%205%20DE%20MAYO%20%22B%22%20214"
            ),
            "noContactable" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a O'Brien P\u00E9rez como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to "Cambio de domicilio",
                "op" to "update",
                "ruta" to "clientes/-J09",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "O'Brien \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "noContactableConZona" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a O'Brien P\u00E9rez como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J09",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "O'Brien \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "reactivar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J09",
                "valor" to mapOf(
                    "noContactable" to false,
                    "zonaOriginal" to null,
                    "zona" to ""
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "O'Brien reactivado",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo reactivar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "eliminar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "remove",
                "ruta" to "clientes/-J09",
                "valor" to null,
                "enCurso" to "Eliminando\u2026",
                "exito" to mapOf(
                    "texto" to "Eliminado",
                    "vibra" to null
                ),
                "fallo" to mapOf(
                    "texto" to "Error al eliminar",
                    "vibra" to null
                ),
                "despues" to listOf(
                    "fotosClientes/-J09",
                    "fotosMini/-J09"
                ),
                "marca" to null
            ),
            "cobros" to listOf(
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J09",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 304L,
                                "nota" to ""
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$304 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J09",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 150.5,
                                "nota" to "abono en tienda \u00B7 Abono parcial"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$150.5 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J09",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 10000000L,
                                "nota" to "Pago extra"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$10,000,000 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                )
            ),
            "menu" to listOf(
                listOf(
                    "ficha",
                    "Ver ficha completa"
                ),
                listOf(
                    "editar",
                    "Editar cliente"
                ),
                listOf(
                    "reactivar",
                    "Reactivar contacto"
                ),
                listOf(
                    "eliminar",
                    "Eliminar cliente"
                )
            ),
            "preguntaMenu" to "O'Brien P\u00E9rez"
        )
        return Caso("-J09", crudo, monterrey, monterrey)
    }

    /** -J10 — nombre con comillas dobles: el menú se le deja a JS */
    private fun caso10(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "numCliente" to "01-01-09305-1774743",
            "telefono" to "8341600611",
            "domicilio" to "C. 5 DE MAYO \"B\" 214",
            "nombre" to "Juan \"El G\u00FCero\" Soto"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "llamar" to "tel:8341600611",
            "compartir" to mapOf(
                "texto" to "\uD83D\uDC64 Juan \"El G\u00FCero\" Soto\u000A#01-01-09305-1774743\u000A\uD83D\uDCDE 8341600611\u000A\uD83D\uDCCD C. 5 DE MAYO \"B\" 214\u000AD\u00EDa de pago: Lunes\u000ACuota: \$304 \u00B7 9/30 pagos\u000ASaldo pendiente: \$6,384\u000AEstado: Vencido",
                "asunto" to "Juan \"El G\u00FCero\" Soto"
            ),
            "mapa" to mapOf(
                "abrir" to "https://www.google.com/maps/search/?api=1&query=C.%205%20DE%20MAYO%20%22B%22%20214"
            ),
            "noContactable" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a Juan \"El G\u00FCero\" Soto como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to "Cambio de domicilio",
                "op" to "update",
                "ruta" to "clientes/-J10",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Juan \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "noContactableConZona" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a Juan \"El G\u00FCero\" Soto como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J10",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Juan \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "reactivar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J10",
                "valor" to mapOf(
                    "noContactable" to false,
                    "zonaOriginal" to null,
                    "zona" to ""
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Juan reactivado",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo reactivar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "eliminar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "remove",
                "ruta" to "clientes/-J10",
                "valor" to null,
                "enCurso" to "Eliminando\u2026",
                "exito" to mapOf(
                    "texto" to "Eliminado",
                    "vibra" to null
                ),
                "fallo" to mapOf(
                    "texto" to "Error al eliminar",
                    "vibra" to null
                ),
                "despues" to listOf(
                    "fotosClientes/-J10",
                    "fotosMini/-J10"
                ),
                "marca" to null
            ),
            "cobros" to listOf(
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J10",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 304L,
                                "nota" to ""
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$304 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J10",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 150.5,
                                "nota" to "abono en tienda \u00B7 Abono parcial"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$150.5 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J10",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 10000000L,
                                "nota" to "Pago extra"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$10,000,000 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                )
            ),
            "menu" to null,
            "preguntaMenu" to null
        )
        return Caso("-J10", crudo, monterrey, monterrey)
    }

    /** -J11 — sin nombre: compartir usa la marca como asunto, sin «undefined» (v421), y el menú de JS no abre */
    private fun caso11(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "numCliente" to "01-01-09305-1774743",
            "telefono" to "8341600611",
            "domicilio" to 834L
        )
        val monterrey: Map<String, Any?> = mapOf(
            "llamar" to "tel:8341600611",
            "compartir" to mapOf(
                "texto" to "#01-01-09305-1774743\u000A\uD83D\uDCDE 8341600611\u000A\uD83D\uDCCD 834\u000AD\u00EDa de pago: Lunes\u000ACuota: \$304 \u00B7 9/30 pagos\u000ASaldo pendiente: \$6,384\u000AEstado: Vencido",
                "asunto" to "Convenios"
            ),
            "mapa" to mapOf(
                "nada" to true
            ),
            "noContactable" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a este cliente como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to "Cambio de domicilio",
                "op" to "update",
                "ruta" to "clientes/-J11",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to " \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "noContactableConZona" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a este cliente como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J11",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to " \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "reactivar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J11",
                "valor" to mapOf(
                    "noContactable" to false,
                    "zonaOriginal" to null,
                    "zona" to ""
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to " reactivado",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo reactivar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "eliminar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "remove",
                "ruta" to "clientes/-J11",
                "valor" to null,
                "enCurso" to "Eliminando\u2026",
                "exito" to mapOf(
                    "texto" to "Eliminado",
                    "vibra" to null
                ),
                "fallo" to mapOf(
                    "texto" to "Error al eliminar",
                    "vibra" to null
                ),
                "despues" to listOf(
                    "fotosClientes/-J11",
                    "fotosMini/-J11"
                ),
                "marca" to null
            ),
            "cobros" to listOf(
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J11",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 304L,
                                "nota" to ""
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$304 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J11",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 150.5,
                                "nota" to "abono en tienda \u00B7 Abono parcial"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$150.5 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J11",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 10000000L,
                                "nota" to "Pago extra"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$10,000,000 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                )
            ),
            "menu" to null,
            "preguntaMenu" to null
        )
        return Caso("-J11", crudo, monterrey, monterrey)
    }

    /** -J13 — sin número de cliente, día de pago, número de pagos ni enganche: compartir omite esas líneas y no dice «Liquidado» (v421) */
    private fun caso12(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "nombre" to " Dora Luz P\u00E9rez",
            "cuotaSemanal" to 304L,
            "pagosRealizados" to 3L,
            "zona" to "Centro",
            "telefono" to "8341600611"
        )
        val monterrey: Map<String, Any?> = mapOf(
            "llamar" to "tel:8341600611",
            "compartir" to mapOf(
                "texto" to "\uD83D\uDC64  Dora Luz P\u00E9rez\u000A\uD83D\uDCDE 8341600611\u000ACuota: \$304\u000AEstado: Activo",
                "asunto" to " Dora Luz P\u00E9rez"
            ),
            "mapa" to mapOf(
                "aviso" to "Escribe primero el domicilio."
            ),
            "noContactable" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a  Dora Luz P\u00E9rez como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to "Cambio de domicilio",
                "op" to "update",
                "ruta" to "clientes/-J13",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Dora \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "noContactableConZona" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a  Dora Luz P\u00E9rez como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J13",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Dora \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "reactivar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J13",
                "valor" to mapOf(
                    "noContactable" to false,
                    "zonaOriginal" to null,
                    "zona" to ""
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Dora reactivado",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo reactivar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "eliminar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "remove",
                "ruta" to "clientes/-J13",
                "valor" to null,
                "enCurso" to "Eliminando\u2026",
                "exito" to mapOf(
                    "texto" to "Eliminado",
                    "vibra" to null
                ),
                "fallo" to mapOf(
                    "texto" to "Error al eliminar",
                    "vibra" to null
                ),
                "despues" to listOf(
                    "fotosClientes/-J13",
                    "fotosMini/-J13"
                ),
                "marca" to null
            ),
            "cobros" to listOf(
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J13",
                    "valor" to mapOf(
                        "pagosRealizados" to 4L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 304L,
                                "nota" to ""
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$304 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J13",
                    "valor" to mapOf(
                        "pagosRealizados" to 4L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 150.5,
                                "nota" to "abono en tienda \u00B7 Abono parcial"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$150.5 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J13",
                    "valor" to mapOf(
                        "pagosRealizados" to 4L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 10000000L,
                                "nota" to "Pago extra"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$10,000,000 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                )
            ),
            "menu" to listOf(
                listOf(
                    "ficha",
                    "Ver ficha completa"
                ),
                listOf(
                    "editar",
                    "Editar cliente"
                ),
                listOf(
                    "noContactable",
                    "Marcar No contactable"
                ),
                listOf(
                    "eliminar",
                    "Eliminar cliente"
                )
            ),
            "preguntaMenu" to " Dora Luz P\u00E9rez"
        )
        return Caso("-J13", crudo, monterrey, monterrey)
    }

    /** -J12 — historial con un hueco: el cobro lo escribe compactado (v421; antes Firebase lo rechazaba y se le dejaba a JS) */
    private fun caso13(): Caso {
        val crudo: Map<String, Any?> = mapOf(
            "tipo" to "convenio",
            "numeroPagos" to 30L,
            "pagosRealizados" to 9L,
            "cuotaSemanal" to 304L,
            "pagoInicial" to 500L,
            "fechaInicio" to "2026-07-20",
            "diaPago" to "Lunes",
            "zona" to "Centro",
            "numCliente" to "01-01-09305-1774743",
            "telefono" to "8341600611",
            "domicilio" to "C. 5 DE MAYO \"B\" 214",
            "nombre" to "Con Hueco",
            "historialPagos" to listOf(
                mapOf(
                    "fecha" to "1/9/2026",
                    "monto" to 304L
                ),
                null,
                mapOf(
                    "fecha" to "15/9/2026",
                    "monto" to 304L
                )
            )
        )
        val monterrey: Map<String, Any?> = mapOf(
            "llamar" to "tel:8341600611",
            "compartir" to mapOf(
                "texto" to "\uD83D\uDC64 Con Hueco\u000A#01-01-09305-1774743\u000A\uD83D\uDCDE 8341600611\u000A\uD83D\uDCCD C. 5 DE MAYO \"B\" 214\u000AD\u00EDa de pago: Lunes\u000ACuota: \$304 \u00B7 9/30 pagos\u000ASaldo pendiente: \$6,384\u000AEstado: Vencido",
                "asunto" to "Con Hueco"
            ),
            "mapa" to mapOf(
                "abrir" to "https://www.google.com/maps/search/?api=1&query=C.%205%20DE%20MAYO%20%22B%22%20214"
            ),
            "noContactable" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a Con Hueco como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to "Cambio de domicilio",
                "op" to "update",
                "ruta" to "clientes/-J12",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Con \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "noContactableConZona" to mapOf(
                "tipo" to "escritura",
                "confirmar" to "\u00BFMarcar a Con Hueco como no contactable?\u000A\u000ASe mover\u00E1 a la zona \"Cambio de domicilio\" y saldr\u00E1 de su ruta normal hasta que lo reactives.",
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J12",
                "valor" to mapOf(
                    "noContactable" to true,
                    "zonaOriginal" to "Centro",
                    "zona" to "Cambio de domicilio"
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Con \u2192 No contactable",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo marcar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "reactivar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "update",
                "ruta" to "clientes/-J12",
                "valor" to mapOf(
                    "noContactable" to false,
                    "zonaOriginal" to null,
                    "zona" to ""
                ),
                "enCurso" to null,
                "exito" to mapOf(
                    "texto" to "Con reactivado",
                    "vibra" to true
                ),
                "fallo" to mapOf(
                    "texto" to "No se pudo reactivar",
                    "vibra" to false
                ),
                "despues" to listOf<Any?>(),
                "marca" to null
            ),
            "eliminar" to mapOf(
                "tipo" to "escritura",
                "confirmar" to null,
                "zonaNueva" to null,
                "op" to "remove",
                "ruta" to "clientes/-J12",
                "valor" to null,
                "enCurso" to "Eliminando\u2026",
                "exito" to mapOf(
                    "texto" to "Eliminado",
                    "vibra" to null
                ),
                "fallo" to mapOf(
                    "texto" to "Error al eliminar",
                    "vibra" to null
                ),
                "despues" to listOf(
                    "fotosClientes/-J12",
                    "fotosMini/-J12"
                ),
                "marca" to null
            ),
            "cobros" to listOf(
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J12",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "1/9/2026",
                                "monto" to 304L
                            ),
                            mapOf(
                                "fecha" to "15/9/2026",
                                "monto" to 304L
                            ),
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 304L,
                                "nota" to ""
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$304 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J12",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "1/9/2026",
                                "monto" to 304L
                            ),
                            mapOf(
                                "fecha" to "15/9/2026",
                                "monto" to 304L
                            ),
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 150.5,
                                "nota" to "abono en tienda \u00B7 Abono parcial"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$150.5 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                ),
                mapOf(
                    "tipo" to "escritura",
                    "confirmar" to null,
                    "zonaNueva" to null,
                    "op" to "update",
                    "ruta" to "clientes/-J12",
                    "valor" to mapOf(
                        "pagosRealizados" to 10L,
                        "historialPagos" to listOf(
                            mapOf(
                                "fecha" to "1/9/2026",
                                "monto" to 304L
                            ),
                            mapOf(
                                "fecha" to "15/9/2026",
                                "monto" to 304L
                            ),
                            mapOf(
                                "fecha" to "28/9/2026",
                                "monto" to 10000000L,
                                "nota" to "Pago extra"
                            )
                        )
                    ),
                    "enCurso" to "Registrando\u2026",
                    "exito" to mapOf(
                        "texto" to "\u00A1Pago de \$10,000,000 registrado!",
                        "vibra" to true
                    ),
                    "fallo" to mapOf(
                        "texto" to "Error",
                        "vibra" to false
                    ),
                    "despues" to listOf<Any?>(),
                    "marca" to "cobrar"
                )
            ),
            "menu" to listOf(
                listOf(
                    "ficha",
                    "Ver ficha completa"
                ),
                listOf(
                    "editar",
                    "Editar cliente"
                ),
                listOf(
                    "noContactable",
                    "Marcar No contactable"
                ),
                listOf(
                    "eliminar",
                    "Eliminar cliente"
                )
            ),
            "preguntaMenu" to "Con Hueco"
        )
        return Caso("-J12", crudo, monterrey, monterrey)
    }

}
