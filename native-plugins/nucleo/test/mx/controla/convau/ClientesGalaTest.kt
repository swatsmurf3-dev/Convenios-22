package mx.controla.convau

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * ClientesGalaTest — las listas de Clientes en Gala (v433).
 *
 * Lo que aquí falla, falla el build: un grupo en otro orden, un cliente
 * que se sale de su lista, un punto de la semana en el día equivocado o un
 * texto que se queda vacío no llegan al teléfono.
 *
 * «Ahora» está fijo en el lunes 5-oct-2026 a las 11:20 de Ciudad Victoria
 * (America/Monterrey), el mismo de las fotos de Paparazzi.
 */
class ClientesGalaTest {

    private val zona: TimeZone = TimeZone.getTimeZone("America/Monterrey")

    private fun ms(a: Int, m: Int, d: Int, h: Int, min: Int = 0): Long = Calendar.getInstance(zona).apply {
        clear(); set(a, m - 1, d, h, min, 0)
    }.timeInMillis

    private val ahora = ms(2026, 10, 5, 11, 20)

    private val SZ = CarteraContrato.SIN_ZONA

    private fun cli(
        id: String, nombre: Any?, zona: String = "Centro", estado: String = "activo",
        tel: Any? = "8341234567", num: Any? = "01-01-0930-$id", eco: Boolean = false,
    ) = ClientesGala.Cli(id, nombre, num, tel, if (zona.isEmpty()) SZ else zona, if (zona.isEmpty()) "Sin zona" else zona, estado, eco)

    private val nadie: (ClientesGala.Cli) -> Boolean = { false }

    private fun renglones(r: ClientesGala.Resultado) = r.items.filterIsInstance<ClientesGala.Item.Renglon>()
    private fun grupos(r: ClientesGala.Resultado) = r.items.filterIsInstance<ClientesGala.Item.Grupo>()

    // ── Texto ──────────────────────────────────────────────────────

    @Test fun laLetraDelIndice() {
        assertEquals("A", ClientesGala.letra("Ana"))
        assertEquals("A", ClientesGala.letra("álvaro"))
        assertEquals("A", ClientesGala.letra("Ángel"))
        assertEquals("Ñ", ClientesGala.letra("Ñoño"))
        assertEquals("Ñ", ClientesGala.letra("ñandú"))
        assertEquals("N", ClientesGala.letra("Núñez"))
        assertEquals("U", ClientesGala.letra("Úrsula"))
        assertEquals("U", ClientesGala.letra("Üli"))
        assertEquals("Z", ClientesGala.letra("zeta"))
        assertEquals("#", ClientesGala.letra("123 Pérez"))
        assertEquals("#", ClientesGala.letra("(Ana)"))
        assertEquals("#", ClientesGala.letra(""))
        assertEquals(27, ClientesGala.INDICE.size)
        assertEquals("Ñ", ClientesGala.INDICE[14])
    }

    @Test fun milesComoEsMx() {
        assertEquals("0", ClientesGala.miles(0))
        assertEquals("999", ClientesGala.miles(999))
        assertEquals("1,000", ClientesGala.miles(1000))
        assertEquals("1,248", ClientesGala.miles(1248))
        assertEquals("1,234,567", ClientesGala.miles(1234567))
        assertEquals("-1,000", ClientesGala.miles(-1000))
        assertEquals("1 cliente", ClientesGala.clientes(1))
        assertEquals("620 clientes", ClientesGala.clientes(620))
        assertEquals("Buscar entre 1,248 clientes", ClientesGala.buscadorInicio(1248))
    }

    @Test fun nadaSaleVacio() {
        assertEquals("Sin nombre", ClientesGala.nombreVisible(null))
        assertEquals("Sin nombre", ClientesGala.nombreVisible("   "))
        assertEquals("ANA LOPEZ", ClientesGala.nombreVisible("  ANA   LOPEZ "))
        assertEquals("Sin número de cliente", ClientesGala.numeroVisible(""))
        assertEquals("Sin número de cliente", ClientesGala.numeroVisible(null))
        assertEquals("1600611", ClientesGala.numeroVisible(1600611L))
        assertEquals("Sin zona", ClientesGala.zonaVisible(SZ, "Centro"))
        assertEquals("Sin zona", ClientesGala.zonaVisible("x", "  "))
        assertEquals("Centro", ClientesGala.zonaVisible("Centro", " Centro "))
    }

    // ── Lo que falta ───────────────────────────────────────────────

    @Test fun porCompletarEsSinTelefonoDeDiezOSinZona() {
        assertFalse(ClientesGala.porCompletar(cli("1", "A", tel = "834 123 4567")))
        assertTrue(ClientesGala.sinTelefono(cli("2", "B", tel = "")))
        assertTrue(ClientesGala.sinTelefono(cli("3", "C", tel = null)))
        assertTrue(ClientesGala.sinTelefono(cli("4", "D", tel = "834123")))
        assertFalse(ClientesGala.sinTelefono(cli("5", "E", tel = 8341234567L)))
        assertTrue(ClientesGala.sinZona(cli("6", "F", zona = "")))
        assertTrue(ClientesGala.porCompletar(cli("6", "F", zona = "")))
    }

    @Test fun paraAtenderCuentaUnaVezACadaCliente() {
        val todos = listOf(
            cli("1", "Ana", tel = ""),
            cli("2", "Beto", zona = ""),
            cli("3", "Caro"),
            cli("3", "Caro"),                       // repetido
            cli("4", "Dalia", tel = "", eco = true), // el eco no cuenta
        )
        val conMensaje: (ClientesGala.Cli) -> Boolean = { it.clienteId == "3" }
        val a = ClientesGala.atender(todos, 7, conMensaje)
        assertEquals(7, a.vencidos)
        assertEquals(2, a.sinMensaje)
        assertEquals(2, a.porCompletar)
    }

    // ── Todos, por letra ───────────────────────────────────────────

    private val cartera = listOf(
        cli("10", "Zulema Treviño"), cli("11", "ana laura ibarra"), cli("12", "Álvaro Peña"),
        cli("13", "Beatriz Garza", estado = "vencido"), cli("14", "Ñeli Castro"), cli("15", "Nora Ruiz"),
        cli("16", "Carlos Rocha", zona = ""), cli("17", null), cli("18", "Daniel Báez", estado = "ruta"),
        cli("19", "Elena Salazar"), cli("20", "Fernando Olvera", estado = "liquidado"),
    )

    @Test fun todosPorLetraEnOrdenDelEspanol() {
        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, cartera, null, null, "", "", ClientesGala.Mensajes.TODOS, nadie, 11)
        assertEquals(ClientesGala.Cabeza.LETRA, r.tipoCabeza)
        assertEquals(listOf("A", "B", "C", "D", "E", "F", "N", "Ñ", "Z", "Sin nombre"), grupos(r).map { it.titulo })
        assertEquals(
            listOf("Álvaro Peña", "ana laura ibarra", "Beatriz Garza", "Carlos Rocha", "Daniel Báez",
                "Elena Salazar", "Fernando Olvera", "Nora Ruiz", "Ñeli Castro", "Zulema Treviño", "Sin nombre"),
            renglones(r).map { it.nombre }
        )
        // La cabecera de cada letra, donde está.
        assertEquals(0, r.letras["A"])
        assertTrue(r.items[r.letras.getValue("Ñ")] is ClientesGala.Item.Grupo)
        assertFalse(r.letras.containsKey("Sin nombre"))
        // Más de cinco letras y sin búsqueda: con índice.
        assertTrue(r.conIndice)
        assertEquals("Todos", r.titulo)
        assertEquals("11 clientes · de la A a la Z", r.subtitulo)
        assertEquals("Nombre, número o teléfono", r.buscador)
        // En Todos la zona va a la derecha y no hay etiquetas.
        assertTrue(renglones(r).all { it.verZona && it.etiqueta.isEmpty() })
        assertEquals("Sin zona", renglones(r).first { it.nombre == "Carlos Rocha" }.zona)
    }

    @Test fun primeraYUltimaDeCadaGrupo() {
        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, cartera, null, null, "", "", ClientesGala.Mensajes.TODOS, nadie, 11)
        val a = renglones(r).filter { ClientesGala.letra(it.nombre) == "A" }
        assertEquals(listOf(true, false), a.map { it.primera })
        assertEquals(listOf(false, true), a.map { it.ultima })
        val z = renglones(r).single { it.nombre == "Zulema Treviño" }
        assertTrue(z.primera && z.ultima)
    }

    @Test fun conBusquedaNoHayIndiceYSeDiceCuantosCoinciden() {
        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, cartera.take(3), null, null, "", "ana", ClientesGala.Mensajes.TODOS, nadie, 620)
        assertFalse(r.conIndice)
        assertEquals("Resultados", r.titulo)
        assertEquals("3 de 620 coinciden", r.subtitulo)
    }

    @Test fun pocasLetrasSinIndice() {
        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, cartera.take(3), null, null, "", "", ClientesGala.Mensajes.TODOS, nadie, 3)
        assertFalse(r.conIndice)
        assertEquals("3 clientes", r.subtitulo)
    }

    // ── Vencidos por zona ──────────────────────────────────────────

    @Test fun vencidosSinBusquedaVanPorZona() {
        val v = listOf(
            cli("1", "Rosa", zona = "Tamatán", estado = "vencido"),
            cli("2", "Ana", zona = "", estado = "vencido"),
            cli("3", "Luis", zona = "Centro", estado = "vencido"),
            cli("4", "Bea", zona = "Centro", estado = "vencido"),
            cli("5", "Juan", zona = "Ávila", estado = "vencido"),
        )
        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, v, null, null, "vencido", "", ClientesGala.Mensajes.TODOS, nadie, 620)
        assertEquals(ClientesGala.Cabeza.ZONA, r.tipoCabeza)
        assertEquals(listOf("Ávila", "Centro", "Tamatán", "Sin zona"), grupos(r).map { it.titulo })
        assertEquals(SZ, grupos(r).last().zonaKey)
        assertEquals(listOf("Juan", "Bea", "Luis", "Rosa", "Ana"), renglones(r).map { it.nombre })
        assertTrue(renglones(r).all { !it.verZona && it.etiqueta == "VENCIDO" })
        assertEquals("Vencidos", r.titulo)
        assertEquals("5 de 620 · por zona", r.subtitulo)
        assertFalse(r.conIndice)
        assertTrue(r.letras.isEmpty())
    }

    @Test fun elEstadoSeAplicaAunqueLleguenSinFiltrar() {
        // Recién tocado «Vencidos»: los datos todavía son la cartera completa.
        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, cartera, null, null, "vencido", "", ClientesGala.Mensajes.TODOS, nadie, 11)
        assertEquals(listOf("Beatriz Garza"), renglones(r).map { it.nombre })
        assertEquals("1 de 11 · por zona", r.subtitulo)
    }

    @Test fun vencidosConBusquedaVuelvenALetras() {
        val v = listOf(cli("1", "Rosa", estado = "vencido"), cli("2", "Ana", estado = "vencido"))
        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, v, null, null, "vencido", "a", ClientesGala.Mensajes.TODOS, nadie, 620)
        assertEquals(ClientesGala.Cabeza.LETRA, r.tipoCabeza)
        assertEquals("Resultados", r.titulo)
    }

    // ── Una zona ───────────────────────────────────────────────────

    @Test fun unaZonaPoneLosVencidosPrimero() {
        val z = listOf(
            cli("1", "Rosa", estado = "vencido"), cli("2", "Ana"), cli("3", "Luis", estado = "liquidado"),
            cli("4", "Bea", estado = "vencido"), cli("5", "Mario", estado = "ruta", eco = true),
        )
        val r = ClientesGala.armar(ClientesGala.Lista.ZONA, z, "Centro", "Centro", "", "", ClientesGala.Mensajes.TODOS, nadie, 5)
        assertEquals(listOf("VENCIDOS", "LOS DEMÁS · A–Z"), grupos(r).map { it.titulo })
        assertEquals(listOf("Bea", "Rosa", "Ana", "Luis", "Mario"), renglones(r).map { it.nombre })
        assertEquals(listOf("VENCIDO", "VENCIDO", "", "LIQUIDADO", ""), renglones(r).map { it.etiqueta })
        assertTrue(renglones(r).none { it.verZona })
        assertTrue(renglones(r).last().cli.eco)
        assertEquals("Centro", r.titulo)
        assertEquals("5 clientes", r.subtitulo)
        assertEquals("Buscar en Centro", r.buscador)
    }

    @Test fun unaZonaSinVencidosEsDeLaAALaZ() {
        val r = ClientesGala.armar(ClientesGala.Lista.ZONA, listOf(cli("1", "Ana")), SZ, "Sin zona", "", "", ClientesGala.Mensajes.TODOS, nadie, 1)
        assertEquals(listOf("DE LA A A LA Z"), grupos(r).map { it.titulo })
        assertEquals("Sin zona", r.titulo)
        assertEquals("Buscar en Sin zona", r.buscador)
    }

    // ── Por completar ──────────────────────────────────────────────

    @Test fun porCompletarJuntaSinTelefonoYSinZona() {
        val cs = listOf(
            cli("1", "Ana", tel = ""), cli("2", "Beto", zona = ""), cli("3", "Caro", tel = "", zona = ""),
            cli("4", "Dalia"),
        )
        val r = ClientesGala.armar(ClientesGala.Lista.COMPLETAR, cs, null, null, "", "", ClientesGala.Mensajes.TODOS, nadie, 3)
        assertEquals(listOf("SIN TELÉFONO", "SIN ZONA"), grupos(r).map { it.titulo })
        assertEquals(listOf("Ana", "Caro", "Beto", "Caro"), renglones(r).map { it.nombre })
        assertEquals(3, r.filtrados)
        assertEquals("Por completar", r.titulo)
        assertEquals("3 clientes", r.subtitulo)
        assertEquals("Buscar entre estos 3", r.buscador)
    }

    @Test fun porCompletarVaciaDiceQueNoFaltaNada() {
        val r = ClientesGala.armar(ClientesGala.Lista.COMPLETAR, listOf(cli("1", "Ana")), null, null, "", "", ClientesGala.Mensajes.TODOS, nadie, 0)
        assertTrue(r.items.isEmpty())
        assertEquals("No falta nada", r.vacioTitulo)
        assertEquals("Todos los clientes tienen un teléfono de 10 dígitos y su zona.", r.vacioTexto)
    }

    // ── Mensajes ───────────────────────────────────────────────────

    @Test fun elFiltroDeMensajes() {
        val cs = listOf(cli("1", "Ana"), cli("2", "Beto"), cli("3", "Caro"))
        val conMensaje: (ClientesGala.Cli) -> Boolean = { it.clienteId == "2" }
        val sin = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "", ClientesGala.Mensajes.SIN, conMensaje, 3)
        assertEquals(listOf("Ana", "Caro"), renglones(sin).map { it.nombre })
        assertEquals("Sin mensaje", sin.titulo)
        assertEquals("2 de 3", sin.subtitulo)
        val con = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "", ClientesGala.Mensajes.CON, conMensaje, 3)
        assertEquals(listOf("Beto"), renglones(con).map { it.nombre })
        assertEquals("Con mensaje", con.titulo)
    }

    // ── La lista vacía ─────────────────────────────────────────────

    @Test fun laListaVaciaDicePorQue() {
        val buscando = ClientesGala.armar(ClientesGala.Lista.TODOS, emptyList(), null, null, "", "zzz", ClientesGala.Mensajes.TODOS, nadie, 620)
        assertEquals("Nadie con «zzz»", buscando.vacioTitulo)
        assertEquals("Nadie coincide entre los 620 clientes. Prueba con un apellido o con 4 cifras del número.", buscando.vacioTexto)

        val conFiltro = ClientesGala.armar(ClientesGala.Lista.TODOS, emptyList(), null, null, "liquidado", "", ClientesGala.Mensajes.SIN, nadie, 620)
        assertEquals("Nadie con esos filtros", conFiltro.vacioTitulo)
        assertEquals("Ningún cliente con el filtro Liquidados · Sin mensaje. Quita los filtros con la ✕.", conFiltro.vacioTexto)

        val ambos = ClientesGala.armar(ClientesGala.Lista.TODOS, emptyList(), null, null, "ruta", "pedro", ClientesGala.Mensajes.TODOS, nadie, 620)
        assertEquals("Nadie coincide con «pedro» con el filtro Ruta. Quita los filtros con la ✕.", ambos.vacioTexto)

        val largo = ClientesGala.armar(ClientesGala.Lista.TODOS, emptyList(), null, null, "", "a".repeat(40), ClientesGala.Mensajes.TODOS, nadie, 1)
        assertEquals("Nadie con «" + "a".repeat(30) + "…»", largo.vacioTitulo)
        assertTrue(largo.vacioTexto.contains("el único cliente"))

        val zonaVacia = ClientesGala.armar(ClientesGala.Lista.ZONA, emptyList(), "Modelo", "Modelo", "", "", ClientesGala.Mensajes.TODOS, nadie, 0)
        assertEquals("Zona sin clientes", zonaVacia.vacioTitulo)
        assertEquals("Modelo no tiene clientes en la cartera.", zonaVacia.vacioTexto)

        val todoVacio = ClientesGala.armar(ClientesGala.Lista.TODOS, emptyList(), null, null, "", "", ClientesGala.Mensajes.TODOS, nadie, 0)
        assertEquals("Sin clientes", todoVacio.vacioTitulo)
        assertEquals("La lista llegó vacía (0 clientes en la cartera).", todoVacio.vacioTexto)
    }

    @Test fun ningunTextoQuedaVacio() {
        for (lista in ClientesGala.Lista.values()) for (m in ClientesGala.Mensajes.values())
            for (estado in listOf("", "vencido", "activo", "liquidado", "ruta")) for (b in listOf("", "x")) {
                for (cs in listOf(emptyList(), cartera)) {
                    val r = ClientesGala.armar(lista, cs, "Centro", "Centro", estado, b, m, nadie, 11)
                    for (t in listOf(r.titulo, r.subtitulo, r.buscador, r.vacioTitulo, r.vacioTexto))
                        assertTrue("vacío en $lista/$m/$estado/$b", t.isNotBlank())
                    for (it in renglones(r)) assertTrue(it.nombre.isNotBlank() && it.numero.isNotBlank() && it.zona.isNotBlank())
                }
            }
    }

    // ── La semana de mensajes ──────────────────────────────────────

    private fun turno(quien: String, fecha: Long) = "{\"quien\":\"$quien\",\"texto\":\"hola\",\"fecha\":$fecha}"

    @Test fun laSemanaDesdeElHistorial() {
        val json = "[" + listOf(
            turno("gestor", ms(2026, 10, 5, 9, 0)),    // hoy
            turno("gestor", ms(2026, 10, 4, 23, 50)),  // ayer, casi a medianoche
            turno("cliente", ms(2026, 10, 3, 10, 0)),  // lo que contestó el cliente no cuenta
            turno("gestor", ms(2026, 9, 29, 0, 5)),    // hace seis días, recién pasada la medianoche
            turno("gestor", ms(2026, 9, 28, 23, 59)),  // hace siete: fuera
        ).joinToString(",") + "]"
        val d = ClientesGala.semanaDeHistorial(json, ahora, zona)
        assertArrayEquals(booleanArrayOf(true, false, false, false, false, true, true), d)
    }

    @Test fun laSemanaDeLosEscritosEnWhatsApp() {
        // v498 · Solo los escritos del botón verde: los demás ya salen de la memoria o no son mensaje.
        val E = Contacto.Tipo.ESCRITO
        val intentos = listOf(
            Contacto.Intento(E, ms(2026, 10, 5, 9, 0), Contacto.DE_WHATSAPP),     // hoy
            Contacto.Intento(E, ms(2026, 10, 3, 10, 0)),                           // escrito de la hoja: no
            Contacto.Intento(Contacto.Tipo.WHATSAPP, ms(2026, 10, 2, 10, 0)),      // la marca gris de antes: no
            Contacto.Intento(Contacto.Tipo.VISTA, ms(2026, 10, 1, 10, 0)),         // vista: no
            Contacto.Intento(E, ms(2026, 9, 29, 0, 5), Contacto.DE_WHATSAPP),     // hace seis días
            Contacto.Intento(E, ms(2026, 9, 28, 23, 59), Contacto.DE_WHATSAPP),   // hace siete: fuera
        )
        assertArrayEquals(booleanArrayOf(true, false, false, false, false, false, true),
            ClientesGala.semanaDeWhatsApp(intentos, ahora, zona))
        assertArrayEquals(BooleanArray(7), ClientesGala.semanaDeWhatsApp(emptyList(), ahora, zona))
        // Con el globo: el último día con mensaje sale aunque no haya texto en la memoria.
        val ayer = listOf(Contacto.Intento(E, ms(2026, 10, 4, 18, 0), Contacto.DE_WHATSAPP))
        assertEquals("ayer", ClientesGala.diaDelUltimoMensaje(ClientesGala.semanaDeWhatsApp(ayer, ahora, zona), ahora, zona))
    }

    @Test fun unHistorialRotoNoMarcaNada() {
        for (s in listOf(null, "", "no es json", "{}", "[1,2]", "[{\"quien\":\"gestor\"}]", "[{\"quien\":\"gestor\",\"fecha\":\"ayer\"}]"))
            assertArrayEquals(BooleanArray(7), ClientesGala.semanaDeHistorial(s, ahora, zona))
    }

    @Test fun lasClavesDelCentroSonLosSieteDias() {
        assertEquals(
            listOf("smsProgreso_29/9/2026", "smsProgreso_30/9/2026", "smsProgreso_1/10/2026", "smsProgreso_2/10/2026",
                "smsProgreso_3/10/2026", "smsProgreso_4/10/2026", "smsProgreso_5/10/2026"),
            ClientesGala.clavesCentro(ahora, zona)
        )
    }

    @Test fun laSemanaDesdeElCentroDeEnvio() {
        val avances = listOf(
            "{\"enviados\":[\"a\",\"b\"]}", null, "roto", "{\"enviados\":[42]}", "{\"otro\":1}", null, "{\"enviados\":[\"a\"]}",
        )
        val m = ClientesGala.semanaDeCentro(avances)
        assertArrayEquals(booleanArrayOf(true, false, false, false, false, false, true), m.getValue("a"))
        assertArrayEquals(booleanArrayOf(true, false, false, false, false, false, false), m.getValue("b"))
        assertArrayEquals(booleanArrayOf(false, false, false, true, false, false, false), m.getValue("42"))
        assertEquals(3, m.size)
    }

    @Test fun unirLasDosFuentes() {
        val a = booleanArrayOf(true, false, false, false, false, false, false)
        val b = booleanArrayOf(false, false, false, false, false, false, true)
        assertArrayEquals(booleanArrayOf(true, false, false, false, false, false, true), ClientesGala.unir(a, b))
        assertArrayEquals(a, ClientesGala.unir(a, null))
        assertArrayEquals(BooleanArray(7), ClientesGala.unir(null, null))
    }

    @Test fun laGuiaYElTextoDeLaSemana() {
        assertEquals(listOf("M", "M", "J", "V", "S", "D", "L"), ClientesGala.guia(ahora, zona))
        assertEquals("Sin mensajes en 7 días", ClientesGala.textoSemana(BooleanArray(7), ahora, zona))
        assertEquals("Le escribiste: hoy", ClientesGala.textoSemana(booleanArrayOf(false, false, false, false, false, false, true), ahora, zona))
        assertEquals(
            "Le escribiste: jueves, ayer y hoy",
            ClientesGala.textoSemana(booleanArrayOf(false, false, true, false, false, true, true), ahora, zona)
        )
        assertEquals(
            "Le escribiste: martes y sábado",
            ClientesGala.textoSemana(booleanArrayOf(true, false, false, false, true, false, false), ahora, zona)
        )
    }

    @Test fun elDiaDelUltimoMensaje() {
        // «ahora» es el lunes 5-oct-2026: el índice 2 es el jueves 1-oct.
        assertEquals(null, ClientesGala.diaDelUltimoMensaje(BooleanArray(7), ahora, zona))
        assertEquals("hoy", ClientesGala.diaDelUltimoMensaje(booleanArrayOf(true, false, false, false, false, false, true), ahora, zona))
        assertEquals("ayer", ClientesGala.diaDelUltimoMensaje(booleanArrayOf(false, false, true, false, false, true, false), ahora, zona))
        assertEquals("jue", ClientesGala.diaDelUltimoMensaje(booleanArrayOf(false, false, true, false, false, false, false), ahora, zona))
        assertEquals("mar", ClientesGala.diaDelUltimoMensaje(booleanArrayOf(true, false, false, false, false, false, false), ahora, zona))
        assertEquals("sáb", ClientesGala.diaDelUltimoMensaje(booleanArrayOf(true, false, false, false, true, false, false), ahora, zona))
        // Un arreglo corto (dato roto) no truena.
        assertEquals(null, ClientesGala.diaDelUltimoMensaje(BooleanArray(3), ahora, zona))
    }

    @Test fun whatsAppDirectoPasaPorLaPuerta() {
        fun cli(tel: Any?) = ClientesGala.Cli(
            clienteId = "c1", nombre = "Ana", numCliente = "1", telefono = tel,
            zonaKey = "centro", zonaTitulo = "Centro", estado = "activo",
        )
        val manana = ms(2026, 10, 5, 11, 20)
        val noche = ms(2026, 10, 5, 22, 10)
        // En horario, con 10 dígitos: abre con lada de México.
        assertEquals("528341234567", ClientesGala.puertaWhatsApp(cli("834 123 4567"), manana, null).telefono)
        // Sin teléfono completo: no abre y lo dice.
        val sin = ClientesGala.puertaWhatsApp(cli("12345"), manana, null)
        assertEquals(null, sin.telefono)
        assertTrue(sin.aviso.contains("10 dígitos"))
        // Fuera de horario: avisa nombrando el botón; al volver a tocar el mismo cliente, abre.
        val fuera = ClientesGala.puertaWhatsApp(cli("8341234567"), noche, null)
        assertEquals(null, fuera.telefono)
        assertTrue(fuera.esHorario)
        assertTrue(fuera.aviso.contains("Toca WhatsApp otra vez"))
        assertEquals("528341234567", ClientesGala.puertaWhatsApp(cli("8341234567"), noche, "c1").telefono)
        // El aviso de otro cliente no vale para este.
        assertEquals(null, ClientesGala.puertaWhatsApp(cli("8341234567"), noche, "c2").telefono)
    }

    @Test fun elDiaDeUnMomento() {
        assertEquals(6, ClientesGala.indiceDelDia(ms(2026, 10, 5, 0, 0), ahora, zona))
        assertEquals(5, ClientesGala.indiceDelDia(ms(2026, 10, 4, 23, 59), ahora, zona))
        assertEquals(0, ClientesGala.indiceDelDia(ms(2026, 9, 29, 12, 0), ahora, zona))
        assertEquals(null, ClientesGala.indiceDelDia(ms(2026, 9, 28, 12, 0), ahora, zona))
        assertEquals(null, ClientesGala.indiceDelDia(ms(2026, 10, 6, 8, 0), ahora, zona))
        // Cambio de año.
        val anioNuevo = ms(2027, 1, 2, 10, 0)
        assertEquals(4, ClientesGala.indiceDelDia(ms(2026, 12, 31, 22, 0), anioNuevo, zona))
    }

    // ── v469 · Los filtros por contacto ────────────────────────────

    /** Criterios de prueba: cada filtro deja a los que se le digan por id. */
    private fun criterios(volver: Set<String> = emptySet(), paganHoy: Set<String> = emptySet(), escrito: Set<String> = emptySet(),
                          sinDeuda: Set<String> = emptySet(), convenio: Set<String> = emptySet(),
                          cifrasNuevas: Set<String> = emptySet(),
                          abono: Map<String, AbonosGestor.Abonos> = emptyMap()) = ClientesGala.Criterios(
        volver = { it.clienteId in volver }, paganHoy = { it.clienteId in paganHoy }, escrito = { it.clienteId in escrito },
        sinDeuda = { it.clienteId in sinDeuda }, convenio = { it.clienteId in convenio },
        cifrasNuevas = { it.clienteId in cifrasNuevas }, abono = { abono[it.clienteId] },
    )

    /** v555 · «Abonan con gestor»: junto a «Todos», sin liquidados; en una zona, los que te abonan y los de otros gestores. */
    @Test fun abonanConGestor() {
        fun ab(n: AbonosGestor.Nivel, tuyos: Int, total: Int) = AbonosGestor.Abonos(n, tuyos, total, 3)
        val niveles = mapOf(
            "a" to ab(AbonosGestor.Nivel.CON_GESTOR, 0, 5),
            "b" to ab(AbonosGestor.Nivel.TE_ABONA, 2, 4),
            "c" to ab(AbonosGestor.Nivel.TE_ABONO_UNA_VEZ, 1, 1),
            "d" to ab(AbonosGestor.Nivel.TE_ABONA, 4, 4),
            "e" to ab(AbonosGestor.Nivel.TE_ABONA, 3, 3),     // liquidado: no sale
            "g" to ab(AbonosGestor.Nivel.CON_GESTOR, 0, 3),
            "h" to ab(AbonosGestor.Nivel.TE_ABONA, 2, 6),
        )
        val cs = listOf(
            cli("a", "Ana Ruiz", estado = "ruta"),
            cli("b", "Beto Salas", estado = "vencido"),
            cli("c", "Caro Lima", estado = "ruta"),
            cli("d", "Dora Paz", zona = "Mainero", estado = "ruta"),
            cli("e", "Eva Mar", estado = "liquidado"),
            cli("f", "Fito Gil", estado = "ruta"),            // sin nivel
            cli("g", "Gael Rey", estado = "ruta"),
            cli("h", "Hugo Lara", zona = "", estado = "activo"),
        )
        val k = criterios(abono = niveles)
        assertEquals(ClientesGala.Filtro.ABONAN, ClientesGala.Filtro.values()[1])
        assertEquals("Abonan con gestor", ClientesGala.nombreFiltro(ClientesGala.Filtro.ABONAN))
        assertEquals(6, ClientesGala.cuentaFiltros(ClientesGala.Lista.TODOS, cs, k)[ClientesGala.Filtro.ABONAN])
        assertFalse(ClientesGala.deja(ClientesGala.Filtro.ABONAN, cs[4], k))
        assertFalse(ClientesGala.deja(ClientesGala.Filtro.ABONAN, cs[5], k))
        // Sin el dato de la carga, nadie.
        assertEquals(0, ClientesGala.cuentaFiltros(ClientesGala.Lista.TODOS, cs, criterios())[ClientesGala.Filtro.ABONAN])

        // En una zona: los que te abonan (más días contigo primero) y luego los de otros gestores, con su etiqueta.
        val z = ClientesGala.armar(ClientesGala.Lista.ZONA, cs.filter { it.zonaKey == "Centro" }, "Centro", "Centro", "", "",
            ClientesGala.Mensajes.TODOS, nadie, 6, filtro = ClientesGala.Filtro.ABONAN, criterios = k)
        assertEquals("Centro", z.titulo)
        assertTrue(z.subtitulo.endsWith("Abonan con gestor"))
        assertEquals(listOf(ClientesGala.GRUPO_TE_ABONAN, ClientesGala.GRUPO_OTROS_GESTORES), grupos(z).map { it.titulo })
        assertEquals(listOf("2 clientes · en 12 semanas", "2 clientes · en 12 semanas"), grupos(z).map { it.cuenta })
        assertEquals(listOf("b", "c", "a", "g"), renglones(z).map { it.cli.clienteId })
        assertEquals("VENCIDO", renglones(z).first().etiqueta)
        assertTrue(renglones(z).none { it.verZona })
        // Solo con otros gestores: un grupo.
        val solo = ClientesGala.armar(ClientesGala.Lista.ZONA, listOf(cs[0], cs[6]), "Centro", "Centro", "", "",
            ClientesGala.Mensajes.TODOS, nadie, 2, filtro = ClientesGala.Filtro.ABONAN, criterios = k)
        assertEquals(listOf(ClientesGala.GRUPO_OTROS_GESTORES), grupos(solo).map { it.titulo })
        assertEquals(listOf("a", "g"), renglones(solo).map { it.cli.clienteId })

        // En «Todos», por zona («Sin zona» al final) y por nivel dentro de cada una.
        val t = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "", ClientesGala.Mensajes.TODOS, nadie, cs.size,
            filtro = ClientesGala.Filtro.ABONAN, criterios = k)
        assertEquals("Abonan con gestor", t.titulo)
        assertEquals(ClientesGala.Cabeza.ZONA, t.tipoCabeza)
        assertEquals(listOf("Centro", "Mainero", "Sin zona"), grupos(t).map { it.titulo })
        assertEquals(listOf("b", "c", "a", "g", "d", "h"), renglones(t).map { it.cli.clienteId })
        assertEquals("6 de 8 · por zona", t.subtitulo)

        // Buscando, todos juntos como los demás filtros, y vacía dice de dónde sale.
        val b = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "a", ClientesGala.Mensajes.TODOS, nadie, cs.size,
            filtro = ClientesGala.Filtro.ABONAN, criterios = k)
        assertTrue(grupos(b).all { it.tipo == ClientesGala.Cabeza.LETRA })
        assertEquals(listOf("a", "b", "c", "d", "g", "h"), renglones(b).map { it.cli.clienteId })
        val bz = ClientesGala.armar(ClientesGala.Lista.ZONA, cs.filter { it.zonaKey == "Centro" }, "Centro", "Centro", "", "a",
            ClientesGala.Mensajes.TODOS, nadie, 6, filtro = ClientesGala.Filtro.ABONAN, criterios = k)
        assertEquals(listOf("VENCIDOS", "LOS DEMÁS · A–Z"), grupos(bz).map { it.titulo })
        assertEquals(listOf("b", "a", "c", "g"), renglones(bz).map { it.cli.clienteId })
        val v = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "", ClientesGala.Mensajes.TODOS, nadie, cs.size,
            filtro = ClientesGala.Filtro.ABONAN, criterios = criterios())
        assertEquals("Nadie abona con gestor", v.vacioTitulo)
        assertEquals(ClientesGala.VACIO_ABONAN, v.vacioTexto)
    }

    /** v500 · «Cifras nuevas»: al final de la fila, con su número, y la lista por zona. */
    @Test fun cifrasNuevas() {
        val cs = listOf(
            cli("a", "Ana Ruiz", zona = "Mainero", estado = "ruta"),
            cli("b", "Beto Salas", zona = "Centro", estado = "ruta"),
            cli("c", "Caro Lima", zona = "Centro", estado = "vencido"),
            cli("d", "Dora Paz", zona = "", estado = "ruta"),
            cli("e", "Eva Mar", zona = "Centro", estado = "ruta"),
        )
        val k = criterios(cifrasNuevas = setOf("a", "b", "c", "d"))
        assertEquals(ClientesGala.Filtro.CIFRAS_NUEVAS, ClientesGala.Filtro.values().last())
        assertEquals("Cifras nuevas", ClientesGala.nombreFiltro(ClientesGala.Filtro.CIFRAS_NUEVAS))
        assertEquals(4, ClientesGala.cuentaFiltros(ClientesGala.Lista.TODOS, cs, k)[ClientesGala.Filtro.CIFRAS_NUEVAS])
        assertFalse(ClientesGala.deja(ClientesGala.Filtro.CIFRAS_NUEVAS, cs[4], k))
        // Sin criterio (el interruptor apagado deja el de fábrica), nadie.
        assertEquals(0, ClientesGala.cuentaFiltros(ClientesGala.Lista.TODOS, cs, criterios())[ClientesGala.Filtro.CIFRAS_NUEVAS])

        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "", ClientesGala.Mensajes.TODOS, nadie, cs.size,
            filtro = ClientesGala.Filtro.CIFRAS_NUEVAS, criterios = k)
        assertEquals("Cifras nuevas", r.titulo)
        // Por zona, A–Z, «Sin zona» al final; cada grupo con su número.
        assertEquals(listOf("Centro", "Mainero", "Sin zona"), grupos(r).map { it.titulo })
        assertTrue(grupos(r).all { it.tipo == ClientesGala.Cabeza.ZONA })
        assertEquals("2 clientes", grupos(r)[0].cuenta)
        assertEquals(listOf("b", "c", "a", "d"), renglones(r).map { it.cli.clienteId })

        // Buscando (lo que coincide lo filtra quien llama), todos juntos y sin cabeceras de zona, como los demás filtros.
        val b = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "a", ClientesGala.Mensajes.TODOS, nadie, cs.size,
            filtro = ClientesGala.Filtro.CIFRAS_NUEVAS, criterios = k)
        assertTrue(grupos(b).none { it.tipo == ClientesGala.Cabeza.ZONA })
        assertEquals(setOf("a", "b", "c", "d"), renglones(b).map { it.cli.clienteId }.toSet())

        // Vacía: lo que dice.
        val v = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "", ClientesGala.Mensajes.TODOS, nadie, cs.size,
            filtro = ClientesGala.Filtro.CIFRAS_NUEVAS, criterios = criterios())
        assertEquals("Nadie con cifras nuevas", v.vacioTitulo)
        assertTrue(v.vacioTexto.contains("hoy, ayer o anteayer"))
    }

    // ── v479 · «Escribir hoy» ──────────────────────────────────────

    /** La v479 (hastaQuitarlo en false): al otro día, con «DE AYER», la línea de los escritos y «PARA MAÑANA». */
    @Test fun escribirHoy() {
        // Lunes 5: Ana para hoy, Beto de antes (vencido), Caro para mañana, Dani ya escrita hoy, Eva sin apartar.
        val estados = mapOf(
            "a" to EscribirManana.Estado(EscribirManana.Cuando.HOY, false, "", "5/10/2026"),
            "b" to EscribirManana.Estado(EscribirManana.Cuando.ANTES, false, "DE AYER", "4/10/2026"),
            "c" to EscribirManana.Estado(EscribirManana.Cuando.MANANA, false, "", "6/10/2026"),
            "d" to EscribirManana.Estado(null, true, "", "5/10/2026"),
        )
        val k = ClientesGala.Criterios(volver = nadie, paganHoy = nadie, escrito = nadie, sinDeuda = nadie, convenio = nadie,
            apartado = { estados[it.clienteId] }, hastaQuitarlo = false)
        val cs = listOf(cli("a", "Ana", zona = "Mainero"), cli("b", "Beto", estado = "vencido"), cli("c", "Caro"),
            cli("d", "Dani"), cli("e", "Eva"))
        assertEquals("Escribir hoy", ClientesGala.nombreFiltro(ClientesGala.Filtro.ESCRIBIR_HOY))
        // El número: los de hoy y los de antes.
        assertEquals(2, ClientesGala.cuentaFiltros(ClientesGala.Lista.TODOS, cs, k)[ClientesGala.Filtro.ESCRIBIR_HOY])
        assertTrue(ClientesGala.deja(ClientesGala.Filtro.ESCRIBIR_HOY, cs[1], k))
        assertFalse(ClientesGala.deja(ClientesGala.Filtro.ESCRIBIR_HOY, cs[2], k))
        assertFalse(ClientesGala.deja(ClientesGala.Filtro.ESCRIBIR_HOY, cs[4], k))

        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "", ClientesGala.Mensajes.TODOS, nadie, cs.size,
            filtro = ClientesGala.Filtro.ESCRIBIR_HOY, criterios = k, zonaHoraria = zona)
        assertEquals("Para escribir hoy", r.titulo)
        assertEquals("Te faltan 2 de 3 · por zona", r.subtitulo)
        // Por zona; después, los ya escritos, el botón y el grupo de mañana.
        val forma = r.items.map {
            when (it) {
                is ClientesGala.Item.Grupo -> "G:" + it.titulo
                is ClientesGala.Item.Renglon -> "R:" + it.cli.clienteId
                is ClientesGala.Item.Pie -> if (it.boton) "P:botón" else "P:línea"
            }
        }
        assertEquals(listOf("G:Centro", "R:b", "G:Mainero", "R:a", "P:línea", "P:botón", "G:PARA MAÑANA · MARTES 6", "R:c"), forma)
        // La etiqueta de los de antes manda sobre VENCIDO.
        assertEquals("DE AYER", renglones(r).first { it.cli.clienteId == "b" }.etiqueta)
        val pies = r.items.filterIsInstance<ClientesGala.Item.Pie>()
        assertEquals("Ya le escribiste a 1 · está en «Escritos hoy»", pies[0].texto)
        assertEquals("Quitar a todos los de hoy", pies[1].texto)
        assertEquals("Quitar a todos los de hoy: ¿Quitar a los 2 de hoy de la lista?", pies[1].leer)
        // Un pie cierra el grupo de arriba: las cuentas por grupo no se mezclan con los de mañana.
        assertEquals(setOf(0, 2, 6), MarcasHoy.hechosPorGrupo(r.items) { false }.keys)

        // Buscando: todos los apartados (también los de mañana), A–Z, sin pies.
        val b = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "a", ClientesGala.Mensajes.TODOS, nadie, cs.size,
            filtro = ClientesGala.Filtro.ESCRIBIR_HOY, criterios = k, zonaHoraria = zona)
        assertEquals(setOf("a", "b", "c"), renglones(b).map { it.cli.clienteId }.toSet())
        assertTrue(b.items.none { it is ClientesGala.Item.Pie })

        // Nadie apartado.
        val vacia = ClientesGala.armar(ClientesGala.Lista.TODOS, listOf(cli("e", "Eva")), null, null, "", "",
            ClientesGala.Mensajes.TODOS, nadie, 1, filtro = ClientesGala.Filtro.ESCRIBIR_HOY, criterios = k, zonaHoraria = zona)
        assertTrue(vacia.items.isEmpty())
        assertEquals("Nadie apartado", vacia.vacioTitulo)
        assertEquals("Aquí salen los que apartas con «Escribirle mañana» en su ficha.", vacia.vacioTexto)
        assertEquals("Nadie para hoy", vacia.subtitulo)
    }

    /** v480 · Hasta quitarlos: todos los apartados en la lista, también los ya escritos; el botón quita a todos. */
    @Test fun escribirHoyHastaQuitarlo() {
        // Lunes 5: Ana y Caro sin mensaje (la de Caro, apartada para mañana), Dani ya escrita, Eva sin apartar.
        val estados = mapOf(
            "a" to EscribirManana.Estado(EscribirManana.Cuando.HOY, false, "", "5/10/2026", enLista = true),
            "c" to EscribirManana.Estado(EscribirManana.Cuando.HOY, false, "", "6/10/2026", enLista = true),
            "d" to EscribirManana.Estado(null, true, "", "5/10/2026", enLista = true),
        )
        val k = ClientesGala.Criterios(volver = nadie, paganHoy = nadie, escrito = nadie, sinDeuda = nadie, convenio = nadie,
            apartado = { estados[it.clienteId] })
        assertTrue(k.hastaQuitarlo)
        val cs = listOf(cli("a", "Ana", zona = "Mainero"), cli("c", "Caro"), cli("d", "Dani"), cli("e", "Eva"))
        // El número: los tres apartados (los escritos siguen en la lista hasta quitarlos).
        assertEquals(3, ClientesGala.cuentaFiltros(ClientesGala.Lista.TODOS, cs, k)[ClientesGala.Filtro.ESCRIBIR_HOY])
        assertTrue(ClientesGala.deja(ClientesGala.Filtro.ESCRIBIR_HOY, cs[2], k))
        assertFalse(ClientesGala.deja(ClientesGala.Filtro.ESCRIBIR_HOY, cs[3], k))

        val r = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "", ClientesGala.Mensajes.TODOS, nadie, cs.size,
            filtro = ClientesGala.Filtro.ESCRIBIR_HOY, criterios = k, zonaHoraria = zona)
        assertEquals("Para escribir hoy", r.titulo)
        assertEquals("Te faltan 2 de 3 · por zona", r.subtitulo)
        val forma = r.items.map {
            when (it) {
                is ClientesGala.Item.Grupo -> "G:" + it.titulo
                is ClientesGala.Item.Renglon -> "R:" + it.cli.clienteId
                is ClientesGala.Item.Pie -> if (it.boton) "P:botón" else "P:línea"
            }
        }
        // Por zona, sin la línea de los escritos ni «PARA MAÑANA»; al final, el botón.
        assertEquals(listOf("G:Centro", "R:c", "R:d", "G:Mainero", "R:a", "P:botón"), forma)
        assertTrue(renglones(r).all { it.etiqueta.isEmpty() })
        val pie = r.items.filterIsInstance<ClientesGala.Item.Pie>().single()
        assertEquals("Quitar a todos", pie.texto)
        assertEquals("Quitar a todos: ¿Quitar a los 3 de la lista?", pie.leer)
    }

    @Test fun quienEsParaVolverAEscribir() {
        val E = Contacto.Tipo.ESCRITO
        // Hoy lunes 5. Escrito el jueves 1: ya descansó. Escrito el sábado 3: descansa hasta el martes 6.
        assertTrue(ClientesGala.paraVolver(listOf(Contacto.Intento(E, ms(2026, 10, 1, 10))), ahora, zona))
        assertFalse(ClientesGala.paraVolver(listOf(Contacto.Intento(E, ms(2026, 10, 3, 10))), ahora, zona))
        // Un WhatsApp o un recado también cuentan; la vista sola no (y sin intentos tampoco: esos van en Hoy).
        assertTrue(ClientesGala.paraVolver(listOf(Contacto.Intento(Contacto.Tipo.RECADO, ms(2026, 9, 28, 10), "Ana")), ahora, zona))
        assertFalse(ClientesGala.paraVolver(listOf(Contacto.Intento(Contacto.Tipo.VISTA, ms(2026, 9, 28, 10))), ahora, zona))
        assertFalse(ClientesGala.paraVolver(emptyList(), ahora, zona))
        // La línea del renglón: corta (va junto al número) y la larga para TalkBack.
        val nota = ClientesGala.notaVolver(listOf(Contacto.Intento(E, ms(2026, 10, 1, 10))), ahora, zona)!!
        assertEquals("Hace 4 días", nota.first)
        assertEquals("Último intento: jueves 1 (hace 4 días)", nota.second)
        assertEquals(null, ClientesGala.notaVolver(emptyList(), ahora, zona))
        // Lo demás que pide: teléfono, sin «Sin deuda», sin «No contactar», sin liquidar.
        assertTrue(ClientesGala.contactable(cli("a", "Ana"), sinDeuda = false, noContactable = false))
        assertFalse(ClientesGala.contactable(cli("a", "Ana", tel = ""), false, false))
        assertFalse(ClientesGala.contactable(cli("a", "Ana"), sinDeuda = true, noContactable = false))
        assertFalse(ClientesGala.contactable(cli("a", "Ana"), sinDeuda = false, noContactable = true))
        assertFalse(ClientesGala.contactable(cli("a", "Ana", estado = "liquidado"), false, false))
    }

    @Test fun quienPagaHoyYQuienEsConvenio() {
        // Lunes 5 de octubre.
        assertTrue(ClientesGala.pagaHoy("Lunes", "ruta", ahora, zona))
        assertTrue(ClientesGala.pagaHoy(" Lunes ", "activo", ahora, zona))
        assertFalse(ClientesGala.pagaHoy("Martes", "ruta", ahora, zona))
        assertFalse(ClientesGala.pagaHoy("Lunes", "liquidado", ahora, zona))
        assertFalse(ClientesGala.pagaHoy(null, "ruta", ahora, zona))
        assertFalse(ClientesGala.pagaHoy("lunes?", "ruta", ahora, zona))
        assertTrue(ClientesGala.esConvenio(""))
        assertTrue(ClientesGala.esConvenio(null))
        assertFalse(ClientesGala.esConvenio("ruta"))
        assertFalse(ClientesGala.esConvenio(" ruta "))
    }

    @Test fun losNumerosDeLaFila() {
        val cs = listOf(cli("a", "Ana"), cli("b", "Beto"), cli("b", "Beto", zona = "Mainero", eco = true), cli("c", "Caro", tel = ""))
        val n = ClientesGala.cuentaFiltros(ClientesGala.Lista.TODOS, cs,
            criterios(volver = setOf("a", "b"), paganHoy = setOf("c"), convenio = setOf("a")))
        // Cada cliente una vez (Beto con su eco cuenta uno).
        assertEquals(3, n[ClientesGala.Filtro.TODOS])
        assertEquals(2, n[ClientesGala.Filtro.VOLVER])
        assertEquals(1, n[ClientesGala.Filtro.PAGAN_HOY])
        assertEquals(0, n[ClientesGala.Filtro.ESCRITOS])
        assertEquals(1, n[ClientesGala.Filtro.CONVENIOS])
        // En «Por completar» solo cuentan los que les falta algo.
        assertEquals(1, ClientesGala.cuentaFiltros(ClientesGala.Lista.COMPLETAR, cs, criterios())[ClientesGala.Filtro.TODOS])
    }

    @Test fun laListaConFiltro() {
        val cs = listOf(
            cli("a", "Ana Ruiz", zona = "Mainero", estado = "ruta"),
            cli("b", "Beto Salas", zona = "Centro", estado = "ruta"),
            cli("c", "Caro Lima", zona = "Centro", estado = "vencido"),
            cli("d", "Dora Paz", zona = "Centro", estado = "activo"),
        )
        val k = criterios(volver = setOf("a", "b"), convenio = setOf("c", "d"))
        fun armar(f: ClientesGala.Filtro, busqueda: String = "", lista: ClientesGala.Lista = ClientesGala.Lista.TODOS) =
            ClientesGala.armar(lista, cs, if (lista == ClientesGala.Lista.ZONA) "Centro" else null,
                if (lista == ClientesGala.Lista.ZONA) "Centro" else null, "", busqueda, ClientesGala.Mensajes.TODOS, nadie, cs.size,
                filtro = f, criterios = k)

        // Para volver a escribir: por zona, con su título.
        val v = armar(ClientesGala.Filtro.VOLVER)
        assertEquals("Para volver a escribir", v.titulo)
        assertEquals(ClientesGala.Cabeza.ZONA, v.tipoCabeza)
        assertEquals(listOf("Centro", "Mainero"), grupos(v).map { it.titulo })
        assertEquals(listOf("b", "a"), renglones(v).map { it.cli.clienteId })
        assertEquals("2 de 4 · por zona", v.subtitulo)

        // Convenios: los vencidos arriba, con su etiqueta.
        val c = armar(ClientesGala.Filtro.CONVENIOS)
        assertEquals(listOf("VENCIDOS", "LOS DEMÁS · A–Z"), grupos(c).map { it.titulo })
        assertEquals("VENCIDO", renglones(c).first().etiqueta)

        // En una zona el título es la zona y el filtro va en el subtítulo.
        val z = armar(ClientesGala.Filtro.VOLVER, lista = ClientesGala.Lista.ZONA)
        assertEquals("Centro", z.titulo)
        assertTrue(z.subtitulo.endsWith("Para volver a escribir"))

        // Vacía: dice qué saldría ahí; buscando, cómo buscar en todos.
        val p = armar(ClientesGala.Filtro.PAGAN_HOY)
        assertTrue(p.items.isEmpty())
        assertEquals("Nadie paga hoy", p.vacioTitulo)
        assertTrue(p.vacioTexto.isNotBlank())
        val b = armar(ClientesGala.Filtro.SIN_DEUDA, busqueda = "zz")
        assertEquals("Nadie con «zz»", b.vacioTitulo)
        assertTrue(b.vacioTexto.contains("Toca «Todos»"))

        // Sin criterios (interruptor apagado): como antes, todos.
        val antes = ClientesGala.armar(ClientesGala.Lista.TODOS, cs, null, null, "", "", ClientesGala.Mensajes.TODOS, nadie, cs.size,
            filtro = ClientesGala.Filtro.VOLVER, criterios = null)
        assertEquals(4, renglones(antes).size)
        assertEquals("Todos", antes.titulo)
        for (f in ClientesGala.Filtro.values()) assertTrue(ClientesGala.nombreFiltro(f).isNotBlank())
    }
}
