package mx.controla.convau

import mx.controla.convau.AgendaWhatsApp.Accion
import mx.controla.convau.AgendaWhatsApp.Agenda
import mx.controla.convau.AgendaWhatsApp.Cliente
import mx.controla.convau.AgendaWhatsApp.Estado
import mx.controla.convau.AgendaWhatsApp.Fila
import mx.controla.convau.AgendaWhatsApp.Guardado
import mx.controla.convau.AgendaWhatsApp.Nuestro
import mx.controla.convau.AgendaWhatsApp.Recuerdo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * v520 · AgendaWhatsAppTest — quién no tiene WhatsApp, por la agenda (AgendaWhatsApp).
 * Nombres y números inventados.
 */
class AgendaWhatsAppTest {

    private val MIN = 60_000L
    private val T0 = 1_763_200_000_000L // un sábado de noviembre de 2026

    private val A = "8340000001"
    private val B = "8340000002"
    private val C = "8340000003"
    private val D = "8340000004"
    private val E = "8340000005"

    private fun cli(id: String, vararg n: String) = Cliente(id, "Cliente $id (Conv·AU)", n.toList())

    private fun g(tel: List<String>, raw: Long, ms: Long, tanda: String, estado: Estado = Estado.PENDIENTE, enContacto: List<String> = tel) =
        Guardado(tel, enContacto, raw, ms, tanda, estado)

    private fun agenda(whatsapp: Set<String> = emptySet(), propios: Set<String> = emptySet(), nuestros: List<Nuestro> = emptyList()) =
        Agenda(whatsapp, propios, nuestros)

    // ── Los números ─────────────────────────────────────────────────

    @Test fun losUltimosDiezDigitos() {
        // El JID de WhatsApp, con el 1 de los celulares de antes y sin él.
        assertEquals(A, AgendaWhatsApp.numeroDeWhatsApp("521${A}@s.whatsapp.net"))
        assertEquals(A, AgendaWhatsApp.numeroDeWhatsApp("52${A}@s.whatsapp.net"))
        assertEquals(A, AgendaWhatsApp.numeroDeWhatsApp("52${A}@c.us"))
        // Un teléfono escrito: +52, espacios, guiones, paréntesis.
        assertEquals(A, AgendaWhatsApp.numeroDeWhatsApp("+52 834 000 0001"))
        assertEquals(A, AgendaWhatsApp.numeroDeWhatsApp("+52 1 (834) 000-0001"))
        assertEquals(A, AgendaWhatsApp.numeroDeWhatsApp("834-000-0001"))
        // Lo que no es un teléfono no cuenta.
        assertNull(AgendaWhatsApp.numeroDeWhatsApp("123456789012345@lid"))
        assertNull(AgendaWhatsApp.numeroDeWhatsApp("1203630000000000@g.us"))
        assertNull(AgendaWhatsApp.numeroDeWhatsApp("Mensaje a +52 834 000 0001"))
        assertNull(AgendaWhatsApp.numeroDeWhatsApp("834 000 00"))
        assertNull(AgendaWhatsApp.numeroDeWhatsApp(""))
        assertNull(AgendaWhatsApp.numeroDeWhatsApp(null))
        assertNull(AgendaWhatsApp.numeroDeWhatsApp("1234567890123456"))
        // diez: con +52, 044 o 521 da los mismos 10.
        assertEquals(A, AgendaWhatsApp.diez("+52 834 000 0001"))
        assertEquals(A, AgendaWhatsApp.diez("044 834 000 0001"))
        assertEquals(A, AgendaWhatsApp.diez("5218340000001"))
        assertNull(AgendaWhatsApp.diez("834 000"))
        assertEquals("+52$A", AgendaWhatsApp.paraAgenda(A))
    }

    @Test fun losNumerosDelCliente() {
        assertEquals(listOf(A), AgendaWhatsApp.numeros("834 000 0001"))
        assertEquals(listOf(A), AgendaWhatsApp.numeros("(834) 000-0001"))
        assertEquals(listOf(A), AgendaWhatsApp.numeros("+52 834 000 0001"))
        assertEquals(listOf(A), AgendaWhatsApp.numeros(8340000001L))
        assertEquals(listOf(A), AgendaWhatsApp.numeros(8340000001.0))
        // Dos teléfonos en el mismo campo.
        assertEquals(listOf(A, B), AgendaWhatsApp.numeros("834 000 0001 / 834 000 0002"))
        assertEquals(listOf(A, B), AgendaWhatsApp.numeros("8340000001, 8340000002"))
        assertEquals(listOf(A, B), AgendaWhatsApp.numeros("8340000001 y 8340000002"))
        assertEquals(listOf(A, B), AgendaWhatsApp.numeros("83400000018340000002"))
        // Sin repetir; lo que no llega a 10 no cuenta.
        assertEquals(listOf(A), AgendaWhatsApp.numeros("8340000001 / 834 000 0001"))
        assertEquals(listOf(A), AgendaWhatsApp.numeros("8340000001 / 12345"))
        assertTrue(AgendaWhatsApp.numeros("12345").isEmpty())
        assertTrue(AgendaWhatsApp.numeros("").isEmpty())
        assertTrue(AgendaWhatsApp.numeros(null).isEmpty())
        // El nombre en la agenda.
        assertEquals("Juana Inventada Pérez (Conv·AU)", AgendaWhatsApp.nombreEnAgenda("  Juana   Inventada Pérez "))
        assertEquals("Sin nombre (Conv·AU)", AgendaWhatsApp.nombreEnAgenda(null))
    }

    // ── Lo que hay en la agenda ─────────────────────────────────────

    @Test fun leerLaAgenda() {
        val tel = AgendaWhatsApp.MIME_TELEFONO
        val marca = AgendaWhatsApp.MIME_MARCA
        val filas = listOf(
            // 10 y 11: contactos de WhatsApp (por su cuenta), con el JID y con un teléfono.
            Fila(10, "vnd.android.cursor.item/vnd.com.whatsapp.profile", "521${A}@s.whatsapp.net", "WhatsApp"),
            Fila(11, tel, "+52 834 000 0002", null),
            // 12: un renglón de WhatsApp Business aunque su cuenta no se leyó.
            Fila(12, "vnd.android.cursor.item/vnd.com.whatsapp.w4b.profile", "52${E}@s.whatsapp.net", null),
            // 20: un contacto del gestor.
            Fila(20, tel, "834 000 0003", null),
            // 30: de la app, de esta cartera; 31: de la app, de otra cartera.
            Fila(30, marca, "cli1", "angel"),
            Fila(30, tel, "+52$D", null),
            Fila(31, marca, "cliX", "garcia"),
            Fila(31, tel, "+528349999999", null),
            // 32: una marca sin cliente no es de nadie: su teléfono es del gestor.
            Fila(32, marca, " ", "angel"),
            Fila(32, tel, "8348888888", null),
        )
        val a = AgendaWhatsApp.leerAgenda(filas, setOf(10L, 11L), listOf("52${C}@s.whatsapp.net", null, "nada"), "angel")
        assertEquals(setOf(A, B, C, E), a.whatsapp)
        assertEquals(setOf("8340000003", "8349999999", "8348888888"), a.propios)
        assertEquals(listOf(Nuestro(30, "cli1", "angel", listOf(D)), Nuestro(31, "cliX", "garcia", listOf("8349999999"))), a.nuestros)
    }

    @Test fun quitarSoloBorraLosMarcadosDeEstaCartera() {
        val nuestros = listOf(
            Nuestro(30, "cli1", "angel", listOf(A)),
            Nuestro(31, "cli2", "", listOf(B)),
            Nuestro(32, "cliX", "garcia", listOf(C)),
            Nuestro(30, "cli1", "angel", listOf(A)),
            Nuestro(0, "cli3", "angel", listOf(D)),
        )
        assertEquals(listOf(30L, 31L), AgendaWhatsApp.aBorrar(nuestros, "angel"))
        assertEquals(listOf(31L, 32L), AgendaWhatsApp.aBorrar(nuestros, "garcia"))
        // Un contacto del gestor (sin la marca) nunca llega aquí: leerAgenda solo arma «nuestros» con la marca.
        val a = AgendaWhatsApp.leerAgenda(listOf(Fila(40, AgendaWhatsApp.MIME_TELEFONO, A, null)), emptySet(), emptyList(), "angel")
        assertTrue(AgendaWhatsApp.aBorrar(a.nuestros, "angel").isEmpty())
        // Quitar deja las marcas y suelta los contactos.
        val r = Recuerdo(mapOf("cli1" to g(listOf(A), 30, T0, "t", Estado.SIN)))
        val q = AgendaWhatsApp.quitar(r, T0 + MIN)
        assertTrue(q.quitada)
        assertEquals(Estado.SIN, q.clientes["cli1"]!!.estado)
        assertEquals(0L, q.clientes["cli1"]!!.raw)
        assertFalse(AgendaWhatsApp.volver(q).quitada)
    }

    // ── Qué escribir ────────────────────────────────────────────────

    @Test fun planearLoNuevo() {
        val clientes = listOf(cli("c1", A), cli("c2", B, C), cli("c3"), cli("c4", D))
        // B ya está en la agenda del gestor: el contacto de c2 solo lleva C. D también: c4 no lleva contacto.
        val p = AgendaWhatsApp.planear(clientes, AgendaWhatsApp.VACIO, agenda(propios = setOf(B, D)), "angel", T0)
        assertEquals(listOf(
            Accion.Crear("c1", listOf(A), "Cliente c1 (Conv·AU)", listOf(A)),
            Accion.Crear("c2", listOf(B, C), "Cliente c2 (Conv·AU)", listOf(C)),
        ), p.acciones)
        assertEquals(Guardado(listOf(D), emptyList(), 0L, 0L, "", Estado.PENDIENTE), p.recuerdo.clientes["c4"])
        assertNull(p.recuerdo.clientes["c3"])
        // Después de la tanda: cada uno con su contacto, su hora y su tanda.
        val r = AgendaWhatsApp.trasTanda(p.recuerdo, p.acciones, mapOf("c1" to 101L, "c2" to 102L), T0, "t1")
        assertEquals(g(listOf(A), 101, T0, "t1"), r.clientes["c1"])
        assertEquals(Guardado(listOf(B, C), listOf(C), 102L, T0, "t1", Estado.PENDIENTE), r.clientes["c2"])
        // Uno que no volvió del applyBatch no se recuerda: se intenta otra vez.
        val r2 = AgendaWhatsApp.trasTanda(p.recuerdo, p.acciones, mapOf("c1" to 101L), T0, "t1")
        assertNull(r2.clientes["c2"])
        // Ya guardados y sin cambios: nada que escribir.
        val ag = agenda(propios = setOf(B, D), nuestros = listOf(Nuestro(101, "c1", "angel", listOf(A)), Nuestro(102, "c2", "angel", listOf(C))))
        assertTrue(AgendaWhatsApp.planear(clientes, r, ag, "angel", T0 + MIN).acciones.isEmpty())
        // Con la cartera quitada, nada.
        assertTrue(AgendaWhatsApp.planear(clientes, AgendaWhatsApp.quitar(r, T0), agenda(), "angel", T0).acciones.isEmpty())
    }

    @Test fun planearUnNumeroQueCambia() {
        val r = Recuerdo(mapOf(
            "c1" to g(listOf(A), 101, T0, "t1", Estado.SIN),
            "c2" to g(listOf(B), 102, T0, "t1", Estado.SIN),
            "c3" to g(listOf(C), 103, T0, "t1", Estado.CON),
        ))
        val ag = agenda(whatsapp = setOf(C), propios = setOf(E), nuestros = listOf(
            Nuestro(101, "c1", "angel", listOf(A)), Nuestro(102, "c2", "angel", listOf(B)), Nuestro(103, "c3", "angel", listOf(C)),
        ))
        // c1 cambió a D; c2 cambió a E, que ya está en la agenda del gestor; a c3 le quitaron el teléfono.
        val clientes = listOf(cli("c1", D), cli("c2", E), cli("c3"))
        val p = AgendaWhatsApp.planear(clientes, r, ag, "angel", T0 + 60 * MIN)
        assertEquals(listOf(
            Accion.Cambiar("c1", listOf(D), 101, listOf(D)),
            Accion.Borrar("c2", listOf(E), 102),
            Accion.Borrar("c3", emptyList(), 103),
        ), p.acciones)
        val t = T0 + 60 * MIN
        val r2 = AgendaWhatsApp.trasTanda(p.recuerdo, p.acciones, emptyMap(), t, "t2")
        // Vuelve a pendiente, con la tanda nueva.
        assertEquals(g(listOf(D), 101, t, "t2"), r2.clientes["c1"])
        assertEquals(Guardado(listOf(E), emptyList(), 0L, 0L, "", Estado.PENDIENTE), r2.clientes["c2"])
        assertNull(r2.clientes["c3"])
    }

    @Test fun planearLoQueYaEstabaEnLaAgenda() {
        val clientes = listOf(cli("c1", A), cli("c2", B), cli("c3", C))
        // El teléfono olvidó lo suyo (datos borrados) pero los contactos siguen: se adoptan sin escribir.
        // c2 tiene dos contactos de la app (se quedó a medias): se borra el repetido.
        // c3: su contacto de la app trae un número que ya no es suyo: se cambia.
        val ag = agenda(nuestros = listOf(
            Nuestro(101, "c1", "angel", listOf(A)),
            Nuestro(102, "c2", "angel", listOf(B)), Nuestro(105, "c2", "angel", listOf(B)),
            Nuestro(103, "c3", "angel", listOf(E)),
            Nuestro(200, "c1", "garcia", listOf(A)),
        ))
        val p = AgendaWhatsApp.planear(clientes, AgendaWhatsApp.VACIO, ag, "angel", T0)
        assertEquals(listOf(Accion.Borrar("c2", listOf(B), 102), Accion.Cambiar("c3", listOf(C), 103, listOf(C))), p.acciones)
        assertEquals(g(listOf(A), 101, T0, AgendaWhatsApp.tandaAdoptada(T0)), p.recuerdo.clientes["c1"])
        assertEquals(g(listOf(B), 105, T0, AgendaWhatsApp.tandaAdoptada(T0)), p.recuerdo.clientes["c2"])
        // Borrar el repetido no toca lo recordado.
        val r = AgendaWhatsApp.trasTanda(p.recuerdo, p.acciones, emptyMap(), T0, "t1")
        assertEquals(105L, r.clientes["c2"]!!.raw)
        // El gestor borró a mano el contacto de c1: se vuelve a crear.
        val sinC1 = agenda(nuestros = listOf(Nuestro(105, "c2", "angel", listOf(B)), Nuestro(103, "c3", "angel", listOf(C))))
        assertEquals(listOf(Accion.Crear("c1", listOf(A), "Cliente c1 (Conv·AU)", listOf(A))),
            AgendaWhatsApp.planear(clientes, r, sinC1, "angel", T0 + MIN).acciones)
    }

    // ── Quién tiene WhatsApp ────────────────────────────────────────

    @Test fun conSinYPendiente() {
        // Una tanda de tres a las T0: c1 ya tiene WhatsApp, c2 y c3 no.
        val r = Recuerdo(mapOf(
            "c1" to g(listOf(A), 101, T0, "t1"),
            "c2" to g(listOf(B), 102, T0, "t1"),
            "c3" to g(listOf(C), 103, T0, "t1"),
        ))
        val clientes = listOf(cli("c1", A), cli("c2", B), cli("c3", C))
        val ag = agenda(whatsapp = setOf(A, "8347777777"))
        // A los 14 minutos: c1 con, los demás pendientes (la regla de los 15 minutos).
        val antes = AgendaWhatsApp.decidir(r, clientes, ag, T0 + 14 * MIN)
        assertEquals(Estado.CON, antes.clientes["c1"]!!.estado)
        assertEquals(Estado.PENDIENTE, antes.clientes["c2"]!!.estado)
        // A los 15: WhatsApp ya revisó su tanda (c1 tiene su contacto): sin WhatsApp.
        val despues = AgendaWhatsApp.decidir(r, clientes, ag, T0 + 15 * MIN)
        assertEquals(Estado.CON, despues.clientes["c1"]!!.estado)
        assertEquals(Estado.SIN, despues.clientes["c2"]!!.estado)
        assertEquals(Estado.SIN, despues.clientes["c3"]!!.estado)
        // Si después le llega su contacto de WhatsApp, deja de estar marcado.
        val luego = AgendaWhatsApp.decidir(despues, clientes, agenda(whatsapp = setOf(A, B)), T0 + 30 * MIN)
        assertEquals(Estado.CON, luego.clientes["c2"]!!.estado)
        assertTrue(AgendaWhatsApp.marcado(despues.clientes["c3"], C))
        assertFalse(AgendaWhatsApp.marcado(luego.clientes["c2"], B))
        assertFalse(AgendaWhatsApp.marcado(null, B))
    }

    @Test fun laSenalDeLaTanda() {
        val clientes = listOf(cli("c1", A), cli("c2", B), cli("c3", C), cli("c4", D))
        // t1 a las T0 (c1, c2); t2 a las T0+20 (c3, c4). Solo c3 tiene WhatsApp.
        val r = Recuerdo(mapOf(
            "c1" to g(listOf(A), 101, T0, "t1"),
            "c2" to g(listOf(B), 102, T0, "t1"),
            "c3" to g(listOf(C), 103, T0 + 20 * MIN, "t2"),
            "c4" to g(listOf(D), 104, T0 + 20 * MIN, "t2"),
        ))
        val ahora = T0 + 40 * MIN
        val d = AgendaWhatsApp.decidir(r, clientes, agenda(whatsapp = setOf(C)), ahora)
        // c4: otro de su tanda (c3) ya tiene WhatsApp. c1 y c2: WhatsApp revisó una tanda de después, así que la suya también.
        assertEquals(Estado.SIN, d.clientes["c4"]!!.estado)
        assertEquals(Estado.SIN, d.clientes["c1"]!!.estado)
        assertEquals(Estado.SIN, d.clientes["c2"]!!.estado)
        // Si solo tuviera WhatsApp uno de t1, la tanda t2 (de después) sigue pendiente.
        val d2 = AgendaWhatsApp.decidir(r, clientes, agenda(whatsapp = setOf(A)), ahora)
        assertEquals(Estado.SIN, d2.clientes["c2"]!!.estado)
        assertEquals(Estado.PENDIENTE, d2.clientes["c3"]!!.estado)
        assertEquals(Estado.PENDIENTE, d2.clientes["c4"]!!.estado)
        // Solo en su tanda: él mismo no cuenta como señal.
        val solo = Recuerdo(mapOf("c1" to g(listOf(A), 101, T0, "t1")))
        val d3 = AgendaWhatsApp.decidir(solo, listOf(cli("c1", A)), agenda(whatsapp = setOf("8347777777")), ahora)
        assertEquals(Estado.PENDIENTE, d3.clientes["c1"]!!.estado)
        // Un número de WhatsApp que no es de un contacto de la app (otro de la agenda) no es señal de la tanda.
        val d4 = AgendaWhatsApp.decidir(r, clientes, agenda(whatsapp = setOf("8347777777")), ahora)
        assertEquals(Estado.PENDIENTE, d4.clientes["c2"]!!.estado)
    }

    @Test fun sinNingunContactoDeWhatsAppNoSeMarcaANadie() {
        val r = Recuerdo(mapOf(
            "c1" to g(listOf(A), 101, T0, "t1"),
            "c2" to Guardado(listOf(B), emptyList(), 0L, 0L, "", Estado.PENDIENTE),
        ))
        val clientes = listOf(cli("c1", A), cli("c2", B))
        // Ni el contacto de la app (aunque pasó un día) ni el número que ya estaba en la agenda del gestor.
        val d = AgendaWhatsApp.decidir(r, clientes, agenda(propios = setOf(B)), T0 + 24 * 60 * MIN)
        assertEquals(Estado.PENDIENTE, d.clientes["c1"]!!.estado)
        assertEquals(Estado.PENDIENTE, d.clientes["c2"]!!.estado)
        // Con contactos de WhatsApp, el número que ya estaba en la agenda cuenta como revisado.
        val d2 = AgendaWhatsApp.decidir(r, clientes, agenda(whatsapp = setOf("8347777777"), propios = setOf(B)), T0 + MIN)
        assertEquals(Estado.SIN, d2.clientes["c2"]!!.estado)
        assertEquals(Estado.PENDIENTE, d2.clientes["c1"]!!.estado)
        val res = AgendaWhatsApp.resumen(d, clientes, agenda(propios = setOf(B)), "angel")
        assertFalse(res.hayWhatsApp)
        assertEquals("En la agenda: 2 · WhatsApp no ha revisado tu agenda: ábrelo una vez",
            AgendaWhatsApp.estadoFila(true, res, null, null))
    }

    @Test fun dosTelefonos() {
        val clientes = listOf(cli("c1", A, B), cli("c2", C), cli("c3", D, E))
        val r = Recuerdo(mapOf(
            "c1" to g(listOf(A, B), 101, T0, "t1"),
            "c2" to g(listOf(C), 102, T0, "t1"),
            // c3: D en el contacto de la app, E ya estaba en la agenda del gestor.
            "c3" to Guardado(listOf(D, E), listOf(D), 103, T0 + 30 * MIN, "t2", Estado.PENDIENTE),
        ))
        val ahora = T0 + 40 * MIN
        // Uno de los dos con WhatsApp: con WhatsApp.
        val d = AgendaWhatsApp.decidir(r, clientes, agenda(whatsapp = setOf(B), propios = setOf(E)), ahora)
        assertEquals(Estado.CON, d.clientes["c1"]!!.estado)
        assertEquals(Estado.SIN, d.clientes["c2"]!!.estado)
        // c3: E ya está revisado, pero D todavía no cumple sus 15 minutos: pendiente.
        assertEquals(Estado.PENDIENTE, d.clientes["c3"]!!.estado)
        // Ninguno de los dos: sin WhatsApp (c2 con WhatsApp es la señal de la tanda de c1).
        val d2 = AgendaWhatsApp.decidir(r, clientes, agenda(whatsapp = setOf(C), propios = setOf(E)), T0 + 60 * MIN)
        assertEquals(Estado.SIN, d2.clientes["c1"]!!.estado)
        assertEquals(Estado.CON, d2.clientes["c2"]!!.estado)
        // c3: la tanda t2 no tiene señal (c2 es de antes): pendiente aunque E esté revisado.
        assertEquals(Estado.PENDIENTE, d2.clientes["c3"]!!.estado)
    }

    @Test fun elNumeroQueCambiaVuelveAPendiente() {
        val r = Recuerdo(mapOf(
            "c1" to g(listOf(A), 101, T0, "t1", Estado.SIN),
            "c2" to g(listOf(B), 102, T0, "t1", Estado.CON),
        ))
        // c1 cambió de número: mientras no se revisa, su marca no sale (es del número de antes).
        assertFalse(AgendaWhatsApp.marcado(r.clientes["c1"], D))
        assertTrue(AgendaWhatsApp.marcado(r.clientes["c1"], "834 000 0001"))
        val ag = agenda(whatsapp = setOf(B), nuestros = listOf(Nuestro(101, "c1", "angel", listOf(A)), Nuestro(102, "c2", "angel", listOf(B))))
        val t = T0 + 120 * MIN
        val clientes = listOf(cli("c1", D), cli("c2", B))
        val p = AgendaWhatsApp.planear(clientes, r, ag, "angel", t)
        val r2 = AgendaWhatsApp.trasTanda(p.recuerdo, p.acciones, emptyMap(), t, "t2")
        // Recién cambiado: pendiente con su tanda nueva, aunque antes estuviera marcado.
        val d = AgendaWhatsApp.decidir(r2, clientes, ag, t + 20 * MIN)
        assertEquals(Estado.PENDIENTE, d.clientes["c1"]!!.estado)
        assertEquals(t, d.clientes["c1"]!!.ms)
        // Con la marca, aparece o se va por el número nuevo: WhatsApp le encontró el nuevo.
        val d2 = AgendaWhatsApp.decidir(r2, clientes, agenda(whatsapp = setOf(B, D)), t + 20 * MIN)
        assertEquals(Estado.CON, d2.clientes["c1"]!!.estado)
        // Con la cartera quitada las marcas se quedan, salvo la del que cambió de número.
        val q = AgendaWhatsApp.quitar(r, t)
        val cong = AgendaWhatsApp.decidir(q, listOf(cli("c1", A), cli("c2", C)), agenda(), t)
        assertEquals(Estado.SIN, cong.clientes["c1"]!!.estado)
        assertEquals(Estado.PENDIENTE, cong.clientes["c2"]!!.estado)
    }

    @Test fun vuelveARevisarSolaALos15Minutos() {
        val r = Recuerdo(mapOf(
            "c1" to g(listOf(A), 101, T0, "t1"),
            "c2" to g(listOf(B), 102, T0 + 5 * MIN, "t2"),
            "c3" to g(listOf(C), 103, T0 - 60 * MIN, "t0", Estado.SIN),
            "c4" to Guardado(listOf(D), emptyList(), 0L, 0L, "", Estado.PENDIENTE),
        ))
        // El primero que cumple sus 15 minutos: c1, en 11 minutos.
        assertEquals(11 * MIN, AgendaWhatsApp.proximaRevision(r, T0 + 4 * MIN))
        // Ya cumplieron todos (o no tienen contacto de la app): nada que esperar.
        assertNull(AgendaWhatsApp.proximaRevision(r, T0 + 20 * MIN))
        assertNull(AgendaWhatsApp.proximaRevision(AgendaWhatsApp.quitar(r, T0), T0 + 4 * MIN))
    }

    // ── Lo guardado y lo que dice Ajustes ───────────────────────────

    @Test fun loGuardadoSeLeeIgual() {
        val r = Recuerdo(linkedMapOf(
            "c1" to g(listOf(A, B), 101, T0, "$T0-0", Estado.SIN, enContacto = listOf(B)),
            "c2" to Guardado(listOf(C), emptyList(), 0L, 0L, "", Estado.CON),
        ), T0 + 5)
        assertEquals(r, AgendaWhatsApp.leer(AgendaWhatsApp.escribir(r)))
        assertEquals(AgendaWhatsApp.VACIO, AgendaWhatsApp.leer(null))
        assertEquals(AgendaWhatsApp.VACIO, AgendaWhatsApp.leer("{roto"))
        assertEquals(AgendaWhatsApp.VACIO, AgendaWhatsApp.leer("[1,2]"))
    }

    @Test fun loQueDiceAjustes() {
        val clientes = listOf(cli("c1", A), cli("c2", B), cli("c3", C), cli("c4"))
        val r = Recuerdo(mapOf(
            "c1" to g(listOf(A), 101, T0, "t1", Estado.CON),
            "c2" to g(listOf(B), 102, T0, "t1", Estado.SIN),
            "c3" to Guardado(listOf(C), emptyList(), 0L, 0L, "", Estado.PENDIENTE),
        ))
        val ag = agenda(whatsapp = setOf(A), nuestros = listOf(Nuestro(101, "c1", "angel", listOf(A)), Nuestro(102, "c2", "angel", listOf(B))))
        val res = AgendaWhatsApp.resumen(r, clientes, ag, "angel")
        assertEquals(3, res.conTelefono)
        assertEquals(2, res.enAgenda)
        assertEquals(1, res.sin)
        assertEquals(1, res.porRevisar)
        assertEquals(2, res.nuestros)
        assertEquals("En la agenda: 2 · Sin WhatsApp: 1 · Por revisar: 1 (abre WhatsApp una vez)",
            AgendaWhatsApp.estadoFila(true, res, null, null))
        assertEquals("En la agenda: 2 · Sin WhatsApp: 1", AgendaWhatsApp.estadoFila(true, res.copy(porRevisar = 0), null, null))
        // Ninguna rama sin texto (CLAUDE.md §8).
        val casos = listOf(
            AgendaWhatsApp.estadoFila(false, res, null, null),
            AgendaWhatsApp.estadoFila(true, null, null, null),
            AgendaWhatsApp.estadoFila(true, null, AgendaWhatsApp.pasoTanda(1, 12), null),
            AgendaWhatsApp.estadoFila(true, res, null, "SecurityException"),
            AgendaWhatsApp.estadoFila(true, res.copy(conTelefono = 0), null, null),
            AgendaWhatsApp.estadoFila(true, res.copy(quitada = true), null, null),
            AgendaWhatsApp.confirmarQuitar(1), AgendaWhatsApp.confirmarQuitar(312),
            AgendaWhatsApp.avisoQuitado(0, null), AgendaWhatsApp.avisoQuitado(1, null), AgendaWhatsApp.avisoQuitado(5, "falló"),
        )
        for (t in casos) assertTrue("vacío: $casos", t.isNotBlank())
        assertEquals("Guardando en la agenda: tanda 2 de 12…", AgendaWhatsApp.pasoTanda(1, 12))
        assertTrue(AgendaWhatsApp.estadoFila(true, res, null, "SecurityException").startsWith("No se pudo guardar en la agenda: SecurityException. "))
        assertTrue(AgendaWhatsApp.confirmarQuitar(312).contains("los 312 contactos"))
        // La fila: el botón según el caso.
        assertEquals(AgendaWhatsApp.CLAVE_PERMITIR, (AgendaWhatsApp.fila(false, res, null, null)["boton"] as Map<*, *>)["clave"])
        val quitar = AgendaWhatsApp.fila(true, res, null, null)["boton"] as Map<*, *>
        assertEquals(AgendaWhatsApp.CLAVE_QUITAR, quitar["clave"])
        assertEquals(AgendaWhatsApp.confirmarQuitar(2), quitar["confirmar"])
        assertEquals(AgendaWhatsApp.CLAVE_VOLVER,
            (AgendaWhatsApp.fila(true, res.copy(quitada = true, nuestros = 0), null, null)["boton"] as Map<*, *>)["clave"])
        // Si al quitar quedaron algunos, otra vez «Quitar».
        assertEquals(AgendaWhatsApp.CLAVE_QUITAR,
            (AgendaWhatsApp.fila(true, res.copy(quitada = true, nuestros = 3), null, null)["boton"] as Map<*, *>)["clave"])
        assertNull(AgendaWhatsApp.fila(true, res.copy(nuestros = 0), null, null)["boton"])
        assertEquals(AgendaWhatsApp.TITULO_FILA, AgendaWhatsApp.fila(true, null, null, null)["titulo"])
    }
}
