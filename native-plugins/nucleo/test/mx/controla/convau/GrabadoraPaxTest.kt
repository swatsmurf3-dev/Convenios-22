package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.time.Instant
import java.time.ZoneOffset
import java.util.zip.GZIPInputStream

/** v538 · Lo que el Bluebird graba de la app del banco (GrabadoraPax). */
class GrabadoraPaxTest {

    private val dia = "2026-12-04"
    private val seisHoras = -6 * 3_600_000

    private fun n(
        prof: Int,
        clase: String,
        texto: String? = null,
        id: String? = null,
        l: Int = 0,
        t: Int = 0,
        r: Int = 100,
        b: Int = 50,
        tocable: Boolean = false,
        contrasena: Boolean = false,
        hijos: Int = 0,
        desc: String? = null,
        foco: Boolean = false,
    ) = GrabadoraPax.Nodo(
        prof = prof, clase = clase, id = id, texto = texto, desc = desc, l = l, t = t, r = r, b = b,
        tocable = tocable, contrasena = contrasena, hijos = hijos, foco = foco,
    )

    private fun ficha(nombre: String, arriba: Int = 200) = listOf(
        n(0, "android.widget.FrameLayout", hijos = 3, r = 1080, b = 2000),
        n(1, "android.widget.TextView", "Cliente", id = "com.banco:id/titulo", t = 100, b = 150),
        n(1, "android.widget.TextView", nombre, id = "com.banco:id/nombre", t = arriba, b = arriba + 50),
        n(1, "android.widget.Button", "Siguiente", id = "com.banco:id/sig", t = 900, b = 1000, tocable = true),
    )

    /** Un teclado de NIP: 1–9 en tres columnas y el 0 abajo al centro, con la caja de lo tecleado. */
    private fun teclado(tecleado: String) = buildList {
        add(n(0, "android.widget.FrameLayout", hijos = 12, r = 1080, b = 2000))
        add(n(1, "android.widget.TextView", "Ingresa tu NIP", t = 100, b = 150))
        add(n(1, "android.widget.TextView", tecleado, id = "com.banco:id/nip", t = 300, b = 350))
        for (d in 1..9) {
            val c = (d - 1) % 3
            val f = (d - 1) / 3
            add(n(1, "android.widget.Button", d.toString(), l = 100 + c * 300, r = 350 + c * 300, t = 800 + f * 200, b = 950 + f * 200, tocable = true))
        }
        add(n(1, "android.widget.Button", "0", l = 400, r = 650, t = 1400, b = 1550, tocable = true))
    }

    private fun renglones(p: GrabadoraPax.Parte?): List<Map<*, *>> {
        assertNotNull(p)
        return p!!.texto.split("\n").map { JsonPuro.leer(it) as Map<*, *> }
    }

    private fun grabacion(): GrabadoraPax.Grabacion {
        val g = GrabadoraPax.Grabacion("v538")
        g.paquete = "com.banco"
        g.versionApp = "7.1.0"
        assertNull(g.alDia(dia))
        return g
    }

    @Test fun cadaPantallaConSuEsqueletoUnaVezAlDia() {
        val g = grabacion()
        assertNull(g.pantalla(1_000L, "com.banco.Ficha", ficha("JUAN PEREZ")))
        // La misma pantalla otra vez no se graba.
        assertNull(g.pantalla(2_000L, "com.banco.Ficha", ficha("JUAN PEREZ")))
        val r1 = renglones(g.cerrar())
        assertEquals(listOf("i", "e", "p"), r1.map { it["k"] })
        assertEquals(mapOf("k" to "i", "t" to 1_000L, "v" to 1L, "b" to "v538", "pk" to "com.banco", "vapp" to "7.1.0", "dia" to dia), r1[0])
        val e = r1[1]
        assertEquals("com.banco", e["pk"])
        val nodos = e["n"] as List<*>
        assertEquals(4, nodos.size)
        assertEquals(listOf(1L, "android.widget.TextView", "com.banco:id/nombre", "", 0L, 200L, 100L, 250L, 0L, null), nodos[2])
        assertEquals(listOf(1L, "android.widget.Button", "com.banco:id/sig", "c", 0L, 900L, 100L, 1000L, 0L, null), nodos[3])
        val p = r1[2]
        assertEquals(e["f"], p["f"])
        assertEquals("com.banco.Ficha", p["a"])
        assertEquals(
            listOf(listOf(1L, "Cliente"), listOf(2L, "JUAN PEREZ"), listOf(3L, "Siguiente")),
            p["x"]
        )
        assertNull(p["b"])

        // La misma forma con otro cliente: solo la pantalla, sin otro esqueleto.
        assertNull(g.pantalla(3_000L, "com.banco.Ficha", ficha("MARIA LOPEZ")))
        // Y si una caja se movió, solo esa caja.
        assertNull(g.pantalla(4_000L, "com.banco.Ficha", ficha("MARIA LOPEZ", arriba = 260)))
        val r2 = renglones(g.cerrar())
        assertEquals(listOf("i", "p", "p"), r2.map { it["k"] })
        assertEquals(listOf(listOf(1L, "Cliente"), listOf(2L, "MARIA LOPEZ"), listOf(3L, "Siguiente")), r2[1]["x"])
        assertNull(r2[1]["b"])
        assertEquals(listOf(listOf(2L, 0L, 260L, 100L, 310L)), r2[2]["b"])

        // Otro día: el esqueleto va otra vez.
        assertNull(g.alDia("2026-12-05"))
        assertNull(g.pantalla(90_000_000L, "com.banco.Ficha", ficha("MARIA LOPEZ")))
        assertEquals(listOf("i", "e", "p"), renglones(g.cerrar()).map { it["k"] })
        assertEquals(1, g.pantallasDia)
    }

    @Test fun sinDiaNoGraba() {
        val g = GrabadoraPax.Grabacion("v538")
        assertNull(g.pantalla(1_000L, null, ficha("JUAN PEREZ")))
        assertNull(g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.TOQUE, 1_000L, texto = "Siguiente")))
        assertNull(g.cerrar())
    }

    @Test fun loQueHaceElGestorConSuHora() {
        val g = grabacion()
        g.pantalla(1_000L, "com.banco.Ficha", ficha("JUAN PEREZ"))
        g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.TOQUE, 1_500L, "android.widget.Button", "com.banco:id/sig", "Siguiente", l = 0, tt = 900, r = 100, b = 1000, conCaja = true))
        g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.LARGO, 1_600L, "android.widget.TextView", texto = "JUAN PEREZ"))
        g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.TEXTO, 1_700L, "android.widget.EditText", "com.banco:id/monto", "1250", agregados = 1, quitados = 0))
        g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.ELIGE, 1_800L, "android.widget.Spinner", texto = "Semanal"))
        g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.DESLIZA, 1_900L, "androidx.recyclerview.widget.RecyclerView", "com.banco:id/lista", desde = 0, hasta = 7, total = 30, y = 120))
        g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.VENTANA, 2_000L, "com.banco.Pagos", texto = "Pagos"))
        val r = renglones(g.cerrar())
        assertEquals(listOf("i", "e", "p", "t", "t", "x", "s", "d", "v"), r.map { it["k"] })
        assertEquals(
            mapOf("k" to "t", "t" to 1_500L, "c" to "android.widget.Button", "id" to "com.banco:id/sig", "x" to "Siguiente", "b" to listOf(0L, 900L, 100L, 1000L)),
            r[3]
        )
        assertEquals(1L, r[4]["l"])
        assertEquals(mapOf("k" to "x", "t" to 1_700L, "c" to "android.widget.EditText", "id" to "com.banco:id/monto", "x" to "1250", "n" to 4L, "a" to 1L, "q" to 0L), r[5])
        assertEquals("Semanal", r[6]["x"])
        assertEquals(mapOf("k" to "d", "t" to 1_900L, "c" to "androidx.recyclerview.widget.RecyclerView", "id" to "com.banco:id/lista", "de" to 0L, "ha" to 7L, "n" to 30L, "y" to 120L), r[7])
        assertEquals(mapOf("k" to "v", "t" to 2_000L, "a" to "com.banco.Pagos", "x" to "Pagos"), r[8])
    }

    @Test fun lasContrasenasNoSeGraban() {
        val g = grabacion()
        val acceso = listOf(
            n(0, "android.widget.LinearLayout", hijos = 3, r = 1080, b = 2000),
            n(1, "android.widget.EditText", "12345678", id = "com.banco:id/usuario", tocable = true),
            n(1, "android.widget.EditText", "secreto123", id = "com.banco:id/clave", tocable = true, contrasena = true, foco = true),
            n(1, "android.widget.Button", "Entrar", tocable = true),
        )
        g.pantalla(1_000L, "com.banco.Acceso", acceso)
        assertTrue(g.sensible)
        g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.TEXTO, 1_500L, "android.widget.EditText", "com.banco:id/clave", "secreto1234", contrasena = true))
        g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.TOQUE, 1_600L, "android.widget.Button", texto = "Entrar"))
        g.pantalla(2_000L, "com.banco.Inicio", ficha("JUAN PEREZ"))
        assertFalse(g.sensible)
        val p = g.cerrar()!!
        assertFalse(p.texto.contains("secreto"))
        assertFalse(p.texto.contains("12345678"))
        val r = renglones(p)
        // La caja de la contraseña va en el esqueleto (con su bandera p), sin su texto.
        val e = r.first { it["k"] == "e" }
        assertEquals("cp", ((e["n"] as List<*>)[2] as List<*>)[3])
        val pantalla = r.first { it["k"] == "p" }
        assertEquals(listOf(listOf(1L, "########"), listOf(3L, "Entrar")), pantalla["x"])
        assertEquals(listOf(listOf(2L, "F")), pantalla["d"])
        // Lo escrito y lo tocado en esa pantalla: solo que pasó.
        assertEquals(mapOf("k" to "x", "t" to 1_500L, "o" to 1L), r.first { it["k"] == "x" })
        assertEquals(mapOf("k" to "t", "t" to 1_600L, "o" to 1L), r.first { it["k"] == "t" })
    }

    @Test fun elTecladoDeNipNoDejaRastro() {
        val g = grabacion()
        g.pantalla(1_000L, "com.banco.Ficha", ficha("JUAN PEREZ"))
        // El primer toque llega antes de que se lea la pantalla del teclado: también se oculta.
        g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.TOQUE, 1_200L, "android.widget.Button", texto = "7"))
        g.pantalla(1_600L, "com.banco.Nip", teclado("•"))
        assertTrue(g.sensible)
        g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.TOQUE, 1_800L, "android.widget.Button", texto = "3"))
        // El último toque cambia de pantalla: la anterior era el teclado, se oculta.
        g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.TOQUE, 2_000L, "android.widget.Button", texto = "9"))
        g.pantalla(2_500L, "com.banco.Ficha", ficha("JUAN PEREZ"))
        // Ya fuera del teclado, los toques llevan su detalle.
        g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.TOQUE, 3_000L, "android.widget.Button", texto = "Siguiente"))
        g.pantalla(3_500L, "com.banco.Ficha", ficha("MARIA LOPEZ"))
        val r = renglones(g.cerrar())
        val toques = r.filter { it["k"] == "t" }
        assertEquals(4, toques.size)
        for (t in toques.take(3)) assertEquals(1L, t["o"])
        for (t in toques.take(3)) assertNull(t["x"])
        assertEquals("Siguiente", toques[3]["x"])
        // Lo tecleado va como #; las teclas, con su número.
        val nip = r.filter { it["k"] == "p" }[1]
        val x = (nip["x"] as List<*>).map { it as List<*> }
        assertEquals(listOf(2L, "#"), x[1])
        assertEquals((1..9).map { it.toString() } + "0", x.drop(2).map { it[1] })
    }

    @Test fun unTecladoDeDosNivelesTambienEsDeNip() {
        // Cada tecla es un marco que se toca con su número adentro (un letrero que no se toca).
        val nodos = buildList {
            add(n(0, "android.widget.FrameLayout", hijos = 10, r = 1080, b = 2000))
            for (d in 0..9) {
                val c = d % 3
                val f = d / 3
                add(n(1, "android.widget.FrameLayout", l = 100 + c * 300, r = 350 + c * 300, t = 800 + f * 200, b = 950 + f * 200, tocable = true, hijos = 1))
                add(n(2, "android.widget.TextView", d.toString(), l = 200 + c * 300, r = 250 + c * 300, t = 850 + f * 200, b = 900 + f * 200))
            }
        }
        val teclas = GrabadoraPax.teclado(nodos)
        assertNotNull(teclas)
        assertEquals(20, teclas!!.size)
        assertTrue(GrabadoraPax.esSensible(nodos))
        // Las etiquetas de las teclas se quedan aunque no se toquen.
        val a = GrabadoraPax.armarPantalla(1L, "com.banco", null, nodos, emptyMap())
        assertTrue(a.renglon.contains("[2,\"0\"]"))
    }

    @Test fun unaListaConUnNumeroPorRenglonNoEsTeclado() {
        // Diez renglones que se tocan, cada uno con un nombre y sus semanas de atraso (0 a 9) en una columna.
        val nodos = buildList {
            add(n(0, "androidx.recyclerview.widget.RecyclerView", hijos = 10, r = 1080, b = 2000))
            for (d in 0..9) {
                add(n(1, "android.widget.LinearLayout", l = 0, r = 1080, t = 100 * d, b = 100 * d + 90, tocable = true, hijos = 2))
                add(n(2, "android.widget.TextView", "CLIENTE $d", l = 20, r = 800, t = 100 * d, b = 100 * d + 90))
                // Alineado a la derecha: el 1 es más angosto que el 8.
                add(n(2, "android.widget.TextView", d.toString(), l = if (d == 1) 1040 else 1030, r = 1060, t = 100 * d, b = 100 * d + 90))
            }
        }
        assertNull(GrabadoraPax.teclado(nodos))
        assertFalse(GrabadoraPax.esSensible(nodos))
        val a = GrabadoraPax.armarPantalla(1L, "com.banco", null, nodos, emptyMap())
        assertFalse(a.sensible)
        assertTrue(a.renglon.contains("[3,\"0\"]"))
        // Nueve dígitos no hacen un teclado.
        assertNull(GrabadoraPax.teclado(teclado("").filter { it.texto != "0" }))
    }

    @Test fun deUnaTarjetaSoloLosUltimosCuatro() {
        assertEquals("Tarjeta •••• •••• •••• 1111", GrabadoraPax.enmascarar("Tarjeta 4111 1111 1111 1111"))
        assertEquals("••••••••••••1111", GrabadoraPax.enmascarar("4111111111111111"))
        assertEquals("•••• •••••• •0005", GrabadoraPax.enmascarar("3782 822463 10005"))
        assertEquals("Cobro con ••••-••••-••••-4444.", GrabadoraPax.enmascarar("Cobro con 5555-5555-5555-4444."))
        // El número de cliente, la CLABE, un teléfono y un número que no pasa Luhn quedan tal cual.
        for (s in listOf("#01-01-08624-0084952", "0101086240084952", "127180001234567891", "834 123 4567", "4111 1111 1111 1112", "4111-111111-111111")) {
            assertEquals(s, GrabadoraPax.enmascarar(s))
        }
        assertTrue(GrabadoraPax.luhn("4111111111111111"))
        assertFalse(GrabadoraPax.luhn("4111111111111112"))
        // En una pantalla también.
        val a = GrabadoraPax.armarPantalla(1L, "com.banco", null, listOf(n(0, "android.widget.TextView", "4111 1111 1111 1111")), emptyMap())
        assertEquals(listOf(listOf(0L, "•••• •••• •••• 1111")), (JsonPuro.leer(a.renglon) as Map<*, *>)["x"])
        val ev = GrabadoraPax.renglonEvento(GrabadoraPax.Evento(GrabadoraPax.Tipo.TEXTO, 1L, texto = "4111111111111111"), false)
        assertFalse(ev.contains("4111"))
    }

    @Test fun losTextosLargosLlevanSuTope() {
        val largo = "A".repeat(GrabadoraPax.MAX_TEXTO + 500)
        val a = GrabadoraPax.armarPantalla(1L, "com.banco", null, listOf(n(0, "android.widget.TextView", largo)), emptyMap())
        assertTrue(a.renglon.contains("A".repeat(GrabadoraPax.MAX_TEXTO) + "…(+500)"))
        assertFalse(a.renglon.contains("A".repeat(GrabadoraPax.MAX_TEXTO + 1)))
        // Vacío no va.
        val vacio = GrabadoraPax.armarPantalla(1L, "com.banco", null, listOf(n(0, "android.widget.TextView", "   ")), emptyMap())
        assertFalse(vacio.renglon.contains("\"x\""))
    }

    @Test fun lasPartesVanComprimidasYSeLeenIgual() {
        for (texto in listOf("", "hola", "ñandú · $1,250 · 💰", "x".repeat(100_000))) {
            val z = GrabadoraPax.comprimir(texto)
            val bytes = java.util.Base64.getDecoder().decode(z)
            val leido = GZIPInputStream(ByteArrayInputStream(bytes)).readBytes().toString(Charsets.UTF_8)
            assertEquals(texto, leido)
        }
        val azar = java.util.Random(538)
        for (largo in 0..40) {
            val b = ByteArray(largo).also { azar.nextBytes(it) }
            assertEquals(java.util.Base64.getEncoder().encodeToString(b), GrabadoraPax.base64(b))
        }
    }

    @Test fun unaParteSaleAlJuntarSuTamanoOSuTiempo() {
        val g = grabacion()
        // Por tamaño: una pantalla con 120 textos de 2,000 caracteres.
        val grande = listOf(n(0, "android.widget.ScrollView", hijos = 120)) +
            (1..120).map { i -> n(1, "android.widget.TextView", i.toString().padStart(4, '0') + "B".repeat(1996)) }
        val p = g.pantalla(1_000L, null, grande)
        assertNotNull(p)
        assertEquals(1, p!!.pantallas)
        assertEquals(3, p.renglones)
        assertEquals("1000-0001", p.clave)
        assertEquals(dia, p.dia)
        // Por tiempo: PARTE_MS después de su primer renglón.
        g.pantalla(10_000L, null, ficha("JUAN PEREZ"))
        assertNull(g.vence(10_000L + GrabadoraPax.PARTE_MS - 1))
        val q = g.vence(10_000L + GrabadoraPax.PARTE_MS)
        assertNotNull(q)
        assertEquals("10000-0002", q!!.clave)
        assertNull(g.vence(10_000L + 2 * GrabadoraPax.PARTE_MS))
    }

    @Test fun loQueHizoSinPantallaNuevaSaleASuTiempo() {
        val g = grabacion()
        g.pantalla(1_000L, null, ficha("JUAN PEREZ"))
        g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.TOQUE, 2_000L, texto = "Cliente"))
        assertNull(g.vence(2_000L + GrabadoraPax.PENDIENTE_MS - 1))
        assertNull(g.vence(2_000L + GrabadoraPax.PENDIENTE_MS))
        val r = renglones(g.cerrar())
        assertEquals(listOf("i", "e", "p", "t"), r.map { it["k"] })
        assertEquals("Cliente", r[3]["x"])
    }

    @Test fun conSuTopeHoyYaNoGraba() {
        val g = grabacion()
        g.pantalla(1_000L, null, ficha("JUAN PEREZ"))
        g.subio(GrabadoraPax.MAX_BYTES_DIA.toInt())
        assertTrue(g.tope)
        assertNull(g.pantalla(2_000L, null, ficha("MARIA LOPEZ")))
        assertNull(g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.TOQUE, 2_000L, texto = "Siguiente")))
        assertEquals(listOf("i", "e", "p"), renglones(g.cerrar()).map { it["k"] })
        // Al otro día, otra vez.
        g.alDia("2026-12-05")
        assertFalse(g.tope)
    }

    @Test fun deslizarLaMismaListaUnaVezPorSegundo() {
        val g = grabacion()
        fun desliza(t: Long) = g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.DESLIZA, t, "RecyclerView", "com.banco:id/lista", y = t.toInt()))
        desliza(1_000L)
        desliza(1_500L)
        desliza(1_999L)
        desliza(2_000L)
        g.evento(GrabadoraPax.Evento(GrabadoraPax.Tipo.DESLIZA, 1_600L, "ScrollView", "com.banco:id/otra"))
        val r = renglones(g.cerrar())
        assertEquals(listOf(1_000L, 2_000L, 1_600L), r.filter { it["k"] == "d" }.map { it["t"] })
    }

    @Test fun lasFechasSeArmanAMano() {
        assertEquals("2026-12-04", GrabadoraPax.diaDe(1_796_430_600_000L, seisHoras))
        assertEquals("2026-12-05", GrabadoraPax.diaDe(1_796_430_600_000L, 0))
        assertEquals("2026-12-04", GrabadoraPax.diaDe(1_796_428_799_000L, 0))
        assertEquals("2024-02-29", GrabadoraPax.diaDe(1_709_208_000_000L, 0))
        assertEquals("18:30", GrabadoraPax.horaDe(1_796_430_600_000L, seisHoras))
        val azar = java.util.Random(4)
        for (i in 0 until 2000) {
            val ms = (azar.nextDouble() * 4_102_444_800_000.0).toLong() - 100_000_000L
            for (desfase in listOf(seisHoras, -5 * 3_600_000, 0, 19_800_000)) {
                val esperado = Instant.ofEpochMilli(ms + desfase).atZone(ZoneOffset.UTC)
                assertEquals(esperado.toLocalDate().toString(), GrabadoraPax.diaDe(ms, desfase))
                assertEquals(
                    esperado.hour.toString().padStart(2, '0') + ":" + esperado.minute.toString().padStart(2, '0'),
                    GrabadoraPax.horaDe(ms, desfase)
                )
            }
        }
        assertEquals(20791L, GrabadoraPax.numeroDeDia("2026-12-04"))
        assertEquals(0L, GrabadoraPax.numeroDeDia("1970-01-01"))
        for (malo in listOf("2026-02-30", "2026-13-01", "2026-1-01", "hoy", "")) assertNull(GrabadoraPax.numeroDeDia(malo))
    }

    @Test fun seQuedanTreintaDias() {
        val dias = listOf("2026-11-04", "2026-11-05", "2026-12-04", "basura", "2026-10-01")
        assertEquals(listOf("2026-10-01", "2026-11-04"), GrabadoraPax.diasABorrar(dias, "2026-12-04"))
        assertEquals(emptyList<String>(), GrabadoraPax.diasABorrar(dias, "no es fecha"))
        assertEquals(
            mapOf("partes/2026-11-04" to null, "dias/2026-11-04" to null),
            GrabadoraPax.borrado(listOf("2026-11-04"))
        )
    }

    @Test fun laSubidaJuntaLaParteYSuCuenta() {
        val p = GrabadoraPax.Parte(dia, "1000-0001", "a\nb\nc", pantallas = 2, eventos = 5, renglones = 3)
        val m = GrabadoraPax.subida(p, "ZZZZ", "v538", "com.banco", "7.1.0", tope = false)
        val parte = m["partes/$dia/1000-0001"] as Map<*, *>
        assertEquals("ZZZZ", parte["z"])
        assertEquals(3, parte["n"])
        assertEquals(2, parte["p"])
        assertEquals(5, parte["e"])
        assertSame(GrabadoraPax.HoraServidor, parte["ms"])
        assertEquals(2L, (m["dias/$dia/pantallas"] as GrabadoraPax.Suma).n)
        assertEquals(5L, (m["dias/$dia/eventos"] as GrabadoraPax.Suma).n)
        assertEquals(4L, (m["dias/$dia/bytes"] as GrabadoraPax.Suma).n)
        assertEquals(1L, (m["dias/$dia/partes"] as GrabadoraPax.Suma).n)
        assertSame(GrabadoraPax.HoraServidor, m["info/ultimo"])
        assertEquals("com.banco", m["info/pk"])
        assertEquals("7.1.0", m["info/vapp"])
        assertFalse(m.containsKey("dias/$dia/tope"))
        assertEquals(true, GrabadoraPax.subida(p, "ZZZZ", "v538", "com.banco", "7.1.0", tope = true)["dias/$dia/tope"])
    }

    @Test fun elLatidoCuentaComoVa() {
        val l = GrabadoraPax.aLatido(dia, 12, false, "x".repeat(300))
        assertEquals(160, (l["e"] as String).length)
        val e = GrabadoraPax.deLatido(mapOf("pk" to "com.banco", GrabadoraPax.LATIDO to l))
        assertNotNull(e)
        assertEquals(dia, e!!.dia)
        assertEquals(12L, e.pantallasHoy)
        assertFalse(e.tope)
        assertNull(GrabadoraPax.deLatido(mapOf("pk" to "com.banco")))
        assertNull(GrabadoraPax.deLatido(null))
        assertNull(GrabadoraPax.aLatido(dia, 0, false, " ")["e"])
    }

    @Test fun laFilaDiceQueHayYQueFalta() {
        val ahora = 1_796_430_600_000L // 4 dic 18:30 en Victoria
        val ultimo = ahora - 60_000L
        val dias = mapOf(
            "2026-12-03" to mapOf("pantallas" to 1000L, "eventos" to 3000L, "bytes" to 1_300_000L, "partes" to 20L),
            dia to mapOf("pantallas" to 234L, "eventos" to 700L, "bytes" to 1_045_678L, "partes" to 5L),
        )
        val r = GrabadoraPax.resumen(mapOf("ultimo" to ultimo, "pk" to "com.banco"), dias, dia)
        assertNotNull(r)
        val f = GrabadoraPax.fila(r, null, "v538", null, ahora, seisHoras)!!
        assertEquals(GrabadoraPax.CLAVE_FILA, f["clave"])
        assertEquals(GrabadoraPax.TITULO_FILA, f["titulo"])
        assertEquals("fila", f["tipo"])
        assertEquals("2 días · 1,234 pantallas · 2.3 MB · lo último: hoy 18:29.", f["sub"])
        assertEquals(mapOf("texto" to GrabadoraPax.BOTON, "clave" to GrabadoraPax.CLAVE_COMPARTIR), f["boton"])

        val conTope = GrabadoraPax.resumen(null, dias + (dia to mapOf("pantallas" to 1L, "bytes" to 10L, "tope" to true)), dia)
        assertTrue((GrabadoraPax.fila(conTope, null, "v538", null, ahora, seisHoras)!!["sub"] as String).contains("Hoy llegó a su tope"))

        val sinRegla = GrabadoraPax.EstadoBluebird(dia, 12, false, "Firebase Database error: Permission denied")
        assertEquals(GrabadoraPax.REGLA_FALTA_GUARDAR, GrabadoraPax.fila(null, sinRegla, "v538", null, ahora, seisHoras)!!["sub"])
        assertNull(GrabadoraPax.fila(null, sinRegla, "v538", null, ahora, seisHoras)!!["boton"])
        assertTrue((GrabadoraPax.fila(r, sinRegla, "v538", null, ahora, seisHoras)!!["sub"] as String).endsWith(GrabadoraPax.REGLA_FALTA_GUARDAR))
        assertEquals(GrabadoraPax.REGLA_FALTA_LEER, GrabadoraPax.fila(null, null, "v538", "Permission denied", ahora, seisHoras)!!["sub"])
        assertEquals("No se pudo leer lo grabado: sin conexión.", GrabadoraPax.fila(null, null, "v538", "sin conexión", ahora, seisHoras)!!["sub"])

        val graba = GrabadoraPax.EstadoBluebird(dia, 12, false, null)
        assertEquals("El Bluebird lleva 12 pantallas hoy; todavía no llega nada a Firebase.", GrabadoraPax.fila(null, graba, "v538", null, ahora, seisHoras)!!["sub"])
        val ayer = GrabadoraPax.EstadoBluebird("2026-12-03", 12, false, null)
        assertEquals("El Bluebird está listo para grabar: se ve aquí en cuanto uses la app del banco.", GrabadoraPax.fila(null, ayer, "v538", null, ahora, seisHoras)!!["sub"])

        assertEquals(
            "En el Bluebird está la v534 de Conv·AU, que no graba la app del banco: instálale el APK nuevo.",
            GrabadoraPax.fila(null, null, "v534", null, ahora, seisHoras)!!["sub"]
        )
        assertEquals(
            "En el Bluebird está la v536 de Conv·AU, que no graba la app del banco: abre Convenios en el Bluebird y toca «Actualizar» en Hoy.",
            GrabadoraPax.noGraba("v536")
        )
        // Sin Bluebird ni nada grabado: no hay fila.
        assertNull(GrabadoraPax.fila(null, null, null, null, ahora, seisHoras))
    }

    @Test fun sinAppRecordadaGrabaLaDelBancoDesdeElPrincipio() {
        // v539: sin app recordada, la del banco. La v538 esperaba a reconocerla en una pantalla de
        // pago y, recién instalada, no grababa nada hasta que se abría una.
        assertEquals("com.bancoazteca.cobranzamovil", GrabadoraPax.PAQUETE_BANCO)
        for (nada in listOf(null, "", "   ")) assertEquals(GrabadoraPax.PAQUETE_BANCO, GrabadoraPax.paqueteInicial(nada))
        assertEquals("com.otro.banco", GrabadoraPax.paqueteInicial("com.otro.banco"))
        assertEquals("com.otro.banco", GrabadoraPax.paqueteInicial(" com.otro.banco "))

        // Con esa app, la primera pantalla ya se graba (sin reconocer nada antes).
        val g = GrabadoraPax.Grabacion("v539")
        g.paquete = GrabadoraPax.paqueteInicial(null)
        assertNull(g.alDia(dia))
        assertNull(g.pantalla(1_000L, "com.bancoazteca.Inicio", ficha("JUAN PEREZ")))
        val p = g.cerrar()
        val r = renglones(p)
        assertEquals(1, p!!.pantallas)
        assertEquals("i", r[0]["k"])
        assertEquals(GrabadoraPax.PAQUETE_BANCO, r[0]["pk"])
        assertEquals(listOf("i", "e", "p"), r.map { it["k"] })

        // El latido de recién prendido (GrabadoraBluebird.estado al crearse): la fila dice que está
        // listo para grabar, no que esa versión no graba.
        val ahora = 1_796_430_600_000L
        val recien = GrabadoraPax.deLatido(mapOf(GrabadoraPax.LATIDO to GrabadoraPax.aLatido("", 0, false, null)))
        assertNotNull(recien)
        assertEquals(
            "El Bluebird está listo para grabar: se ve aquí en cuanto uses la app del banco.",
            GrabadoraPax.fila(null, recien, LecturaPax.BUILD_LECTOR, null, ahora, seisHoras)!!["sub"]
        )
    }

    @Test fun ningunTextoSaleVacio() {
        val ahora = 1_796_430_600_000L
        val resumenes = listOf(null, GrabadoraPax.Resumen(1, 0, 0, 0, null, false), GrabadoraPax.Resumen(1, 1, 1, 1, ahora, true))
        val bluebirds = listOf(null, GrabadoraPax.EstadoBluebird("", 0, false, null), GrabadoraPax.EstadoBluebird(dia, 1, true, "x"))
        for (r in resumenes) for (b in bluebirds) for (lector in listOf(null, "", "v538")) for (err in listOf(null, "", "Permission denied")) {
            val f = GrabadoraPax.fila(r, b, lector, err, ahora, seisHoras) ?: continue
            assertTrue((f["sub"] as String).isNotBlank())
        }
        for (s in listOf(GrabadoraPax.noGraba(""), GrabadoraPax.errorDelBluebird(""), GrabadoraPax.avisoNoSeJunto("leer", ""))) {
            assertTrue(s.isNotBlank())
        }
        assertEquals("hoy 18:30", GrabadoraPax.cuando(ahora, ahora, seisHoras))
        assertEquals("ayer 18:30", GrabadoraPax.cuando(ahora - 86_400_000L, ahora, seisHoras))
        assertEquals("2 dic 18:30", GrabadoraPax.cuando(ahora - 2 * 86_400_000L, ahora, seisHoras))
        assertEquals("1,234,567", GrabadoraPax.miles(1_234_567))
        assertEquals("12", GrabadoraPax.miles(12))
        assertEquals("640 KB", GrabadoraPax.tamano(640_000))
        assertEquals("2.3 MB", GrabadoraPax.tamano(2_345_678))
        assertEquals("1 KB", GrabadoraPax.tamano(10))
    }

    @Test fun elArchivoDiceComoSeLee() {
        val enc = GrabadoraPax.encabezado(1, 1_796_430_600_000L, seisHoras, "v538", "angel", mapOf("pk" to "com.banco", "vapp" to "7.1.0", "b" to "v538"), listOf("2026-12-03", dia))
        assertTrue(enc.startsWith("CONVAU · LO QUE GRABÓ EL BLUEBIRD DE LA APP DEL BANCO · formato 1 · archivo 1\n"))
        assertTrue(enc.contains("Generado: 2026-12-04 18:30 · Conv·AU v538 · gestor angel"))
        assertTrue(enc.contains("App del banco: com.banco · versión 7.1.0 · lector v538"))
        assertTrue(enc.contains("Días grabados: 2026-12-03 a 2026-12-04 (2)"))
        assertTrue(enc.endsWith("---\n"))
        assertTrue(GrabadoraPax.encabezado(2, 0L, 0, "", "", null, emptyList()).contains("App del banco: sin dato · versión sin dato · lector sin dato"))
        assertEquals("parte\t$dia\t1000-0001\t3\tZZZZ\n", GrabadoraPax.renglonParte(dia, "1000-0001", mapOf("z" to "ZZZZ", "n" to 3L)))
        assertNull(GrabadoraPax.renglonParte(dia, "1000-0001", mapOf("n" to 3L)))
        assertNull(GrabadoraPax.renglonParte(dia, "1000-0001", "nada"))
        assertEquals("registro-app-del-banco-2026-12-04-2.txt", GrabadoraPax.nombreArchivo(1_796_430_600_000L, seisHoras, 2))
        assertEquals(GrabadoraPax.REGLA_FALTA_LEER, GrabadoraPax.avisoNoSeJunto("leer los días", "Permission denied"))
        assertEquals("No se pudo juntar lo grabado (leer los días): sin conexión.", GrabadoraPax.avisoNoSeJunto("leer los días", "sin conexión"))
    }

    /** v540 · La copia en Descargas › Convenios: su aviso, y que su nombre y su tipo casen (si no, Android le cambia el nombre). */
    @Test fun laCopiaEnDescargasDiceDondeQuedo() {
        assertEquals("Quedó una copia en Descargas › Convenios (1 archivo).", GrabadoraPax.avisoCopia(1))
        assertEquals("Quedó una copia en Descargas › Convenios (3 archivos).", GrabadoraPax.avisoCopia(3))
        assertEquals(GrabadoraPax.avisoCopia(1), GrabadoraPax.avisoCopia(0))
        // Desde Android 12 un aviso flotante enseña dos renglones: el de la copia cabe.
        assertTrue(GrabadoraPax.avisoCopia(12).length <= 60)
        assertEquals(
            "No quedó copia en Descargas (escribir el 2): sin espacio.",
            GrabadoraPax.avisoSinCopia("escribir el 2", "sin espacio")
        )
        assertEquals("No quedó copia en Descargas (sin paso): sin detalle.", GrabadoraPax.avisoSinCopia("", " "))
        assertTrue(GrabadoraPax.AVISO_SIN_COPIA_ANDROID.isNotBlank())
        val nombre = GrabadoraPax.nombreArchivo(1_796_430_600_000L, seisHoras, 1)
        assertTrue(nombre.startsWith(GrabadoraPax.PREFIJO_ARCHIVO))
        assertEquals("text/plain", GrabadoraPax.TIPO_ARCHIVO)
        assertTrue(nombre.endsWith(".txt"))
        // Es una sola carpeta dentro de Descargas, y el prefijo no trae comodines del LIKE con que se borra la anterior.
        assertFalse(GrabadoraPax.CARPETA_DESCARGAS.contains('/'))
        assertTrue(GrabadoraPax.CARPETA_DESCARGAS.isNotBlank())
        assertFalse(GrabadoraPax.PREFIJO_ARCHIVO.contains('%') || GrabadoraPax.PREFIJO_ARCHIVO.contains('_'))
    }

    @Test fun laFirmaEsLaFormaNoLosTextos() {
        assertEquals(GrabadoraPax.firma(ficha("JUAN PEREZ")), GrabadoraPax.firma(ficha("MARIA LOPEZ", arriba = 400)))
        val otra = ficha("JUAN PEREZ").toMutableList().also { it[3] = it[3].copy(tocable = false) }
        assertFalse(GrabadoraPax.firma(ficha("JUAN PEREZ")) == GrabadoraPax.firma(otra))
        assertEquals("cbf29ce484222325", GrabadoraPax.huella64(""))
        assertEquals(16, GrabadoraPax.huella64("ñ").length)
        assertFalse(GrabadoraPax.huella64("ab") == GrabadoraPax.huella64("ba"))
    }
}
