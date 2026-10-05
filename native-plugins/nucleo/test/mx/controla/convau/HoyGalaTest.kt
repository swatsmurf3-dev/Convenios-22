package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar

/**
 * HoyGalaTest — lo que enseña Hoy en Gala (v434).
 *
 * Se arma con el contrato de Hoy de producción (HoyContrato.armar) sobre
 * una cartera chica y se revisa lo que decide HoyGala: la cifra grande,
 * la tarjeta, qué zonas salen y en qué orden, quién va en cada pestaña,
 * las paradas de la ruta y que ningún texto quede vacío.
 *
 * «Ahora»: lunes 5-oct-2026 a las 11:20 (hora del equipo, como
 * HoyContratoTest: el contrato mide el día con la zona del teléfono).
 */
class HoyGalaTest {

    private val ahora: Long = Calendar.getInstance().apply {
        clear(); set(2026, Calendar.OCTOBER, 5, 11, 20, 0)
    }.timeInMillis

    private val HOY = "5/10/2026"

    /** Un convenio. `dia` = día de pago; con `realizados` bajo y otro día, vencido. */
    private fun conv(
        clave: String, nombre: Any?, zona: Any?, dia: String = "Lunes", realizados: Int = 9,
        pagos: List<HoyContrato.Pago> = emptyList(), tel: Any? = "8341234567", dom: Any? = "C. Hidalgo 12",
    ) = HoyContrato.Cliente(
        base = Cartera.Cliente(tipo = "convenio", numeroPagos = 30, pagosRealizados = realizados, cuotaSemanal = 300,
            fechaInicio = if (dia == "Martes") "2026-08-04" else "2026-08-03", diaPago = dia, clave = clave),
        nombre = nombre, numCliente = null, domicilio = dom, telefono = tel, zona = zona,
        cuotaSemanal = 300.0, pagos = pagos,
    )

    private fun ruta(clave: String, nombre: Any?, zona: Any?, dia: String = "Lunes", tel: Any? = null) = HoyContrato.Cliente(
        base = Cartera.Cliente(tipo = "ruta", diaPago = dia, clave = clave),
        nombre = nombre, domicilio = null, telefono = tel, zona = zona,
    )

    private fun cobrado(monto: Double? = null) = listOf(HoyContrato.Pago(HOY, monto))

    /**
     * La cartera de casi todas las pruebas:
     *  · por cobrar: Zúñiga (Mainero), Ana y Carlos (Centro), Pérez (sin zona), Olga (Álamos)
     *  · cobrados: Diana (Centro, $420), Luis (Libertad, pago sin monto → la cuota)
     *  · de ruta hoy: Beto (Mainero, sin teléfono)
     *  · vencidos de otros días: Rosa (Centro) y Tomás (Tamatán)
     *  · fuera: un liquidado de hoy y un martes al corriente
     */
    private val cartera = listOf(
        conv("-A1", "Zúñiga Rangel Ana", "Mainero"),
        conv("-A2", "Ana Laura Ibarra", "Centro"),
        conv("-A3", "Carlos Peña", "Centro", dom = null),
        conv("-A4", "Pérez Lara Juan", ""),
        conv("-A5", "Olga Treviño", "Álamos"),
        conv("-C1", "Diana Guevara", "Centro", pagos = cobrado(420.0)),
        conv("-C2", "Luis Medina", "Libertad", pagos = cobrado(null)),
        ruta("-R1", "Beto Ruiz", "Mainero"),
        conv("-V1", "Rosa Castillo", "Centro", dia = "Martes", realizados = 3),
        conv("-V2", "Tomás Báez", "Tamatán", dia = "Martes", realizados = 3),
        conv("-L1", "Liquidado Hoy", "Centro", realizados = 30),
        conv("-M1", "Martes Al Día", "Centro", dia = "Martes", realizados = 9),
    )

    private fun dia(
        cs: List<HoyContrato.Cliente> = cartera,
        ruta: List<Map<String, Any?>> = emptyList(),
        fichas: Map<String, HoyGala.Ficha> = emptyMap(),
    ): HoyGala.Dia {
        val c = HoyContrato.armar(cs, ahora)
        return HoyGala.armar(c["cabecera"], c["secciones"], c["vacio"], ruta) { fichas[it] }
    }

    private fun zona(d: HoyGala.Dia, nombre: String) = d.zonas.first { it.nombre == nombre }

    // ── La cifra grande y la tarjeta ───────────────────────────────

    @Test fun lasCifrasDelDia() {
        val d = dia()
        assertEquals(2, d.cobrados)
        assertEquals(5, d.porCobrar)
        assertEquals(1, d.deRuta)
        assertEquals(2, d.vencidos)
        assertEquals(8, d.total)
        assertEquals("clientes", d.unidad)
        assertEquals("DE 8", d.anillo)
        assertEquals("Hoy te esperan", d.titulo)
        assertNull(d.detalle)
        assertTrue(d.conCifra)
        assertFalse(d.vacio)
        assertEquals("Lunes · 5 de octubre", d.rotuloFecha)
        assertEquals("Lunes", d.diaNombre)
    }

    @Test fun losRenglonesDeLaTarjeta() {
        val r = dia().renglones
        assertEquals(listOf(HoyGala.Tipo.COBRADOS, HoyGala.Tipo.POR_COBRAR, HoyGala.Tipo.RUTA, HoyGala.Tipo.VENCIDOS), r.map { it.tipo })
        assertEquals(listOf("Cobrados", "Por cobrar", "De ruta", "Vencidos de otros días"), r.map { it.rotulo })
        assertEquals(listOf(2, 5, 1, 2), r.map { it.valor })
        // Solo el de vencidos lleva a otra parte (Clientes → Vencidos).
        assertEquals(listOf(false, false, false, true), r.map { it.tocable })
    }

    @Test fun sinRutaNiVencidosSoloDosRenglones() {
        val d = dia(cartera.filter { it.base.clave.startsWith("-A") || it.base.clave.startsWith("-C") })
        assertEquals(listOf(HoyGala.Tipo.COBRADOS, HoyGala.Tipo.POR_COBRAR), d.renglones.map { it.tipo })
        assertEquals(7, d.total)
        assertEquals(0, d.vencidos)
    }

    @Test fun unSoloClienteEnSingular() {
        val d = dia(listOf(conv("-A1", "Ana", "Centro")))
        assertEquals(1, d.total)
        assertEquals("cliente", d.unidad)
        assertEquals("DE 1", d.anillo)
        assertEquals("1 zona", d.zonasTexto)
    }

    // ── Las zonas ──────────────────────────────────────────────────

    @Test fun lasZonasSoloLlevanLosDeHoyEnSuOrden() {
        val d = dia()
        // Primero las que faltan, A–Z con «Sin zona» al final; luego las
        // listas. Tamatán solo tenía un vencido de otro día: no sale.
        assertEquals(listOf("Álamos", "Centro", "Mainero", "Sin zona", "Libertad"), d.zonas.map { it.nombre })
        assertEquals("5 zonas", d.zonasTexto)
        assertTrue(d.zonas.none { it.nombre == "Tamatán" })
        // Rosa (vencida de otro día) no entra en Centro.
        val centro = zona(d, "Centro")
        assertTrue((centro.porVisitar + centro.cobrados).none { it.nombre == "Rosa Castillo" })
        assertEquals(3, centro.total)
        assertEquals(2, centro.faltan)
        assertEquals(1, centro.cobrados.size)
        assertTrue(zona(d, "Sin zona").sinZona)
        assertFalse(centro.sinZona)
    }

    @Test fun losTextosDeUnaZona() {
        val d = dia()
        val centro = zona(d, "Centro")
        val libertad = zona(d, "Libertad")
        assertEquals("2", HoyGala.faltanTexto(centro))
        assertEquals("POR VER", HoyGala.faltanRotulo(centro))
        assertTrue(libertad.lista)
        assertEquals("✓", HoyGala.faltanTexto(libertad))
        assertEquals("LISTA", HoyGala.faltanRotulo(libertad))
        assertEquals("Por visitar · 2", HoyGala.pestanaPorVisitar(centro))
        assertEquals("Cobrados · 1", HoyGala.pestanaCobrados(centro))
        assertEquals("Zona terminada" to "Ya cobraste a todos los de hoy en Libertad.", HoyGala.vacioPorVisitar(libertad))
        assertEquals("Nadie cobrado todavía" to "Aquí salen los pagos de hoy en Mainero.", HoyGala.vacioCobrados(zona(d, "Mainero")))
        assertEquals("Lunes · día de pago", HoyGala.chipDia(d.diaNombre))
    }

    @Test fun laZonaPorDentro() {
        val d = dia(fichas = mapOf("-A1" to HoyGala.Ficha("Zúñiga Rangel Ana", "01-01-09305-1774743")))
        val mainero = zona(d, "Mainero")
        // A–Z, la ruta mezclada con su etiqueta.
        assertEquals(listOf("Beto Ruiz", "Zúñiga Rangel Ana"), mainero.porVisitar.map { it.nombre })
        val beto = mainero.porVisitar[0]
        assertTrue(beto.ruta)
        assertEquals(listOf("RUTA", "SIN TEL."), beto.etiquetas.map { it.texto })
        assertEquals(listOf("ruta", "sinTel"), beto.etiquetas.map { it.tipo })
        assertEquals("", beto.telefono)
        assertEquals(HoyGala.SIN_DOMICILIO, beto.domicilio)
        assertFalse(beto.hayDomicilio)
        assertEquals(ClientesGala.SIN_NUMERO, beto.numero)
        assertEquals("BR", beto.iniciales)
        val ana = mainero.porVisitar[1]
        assertEquals("01-01-09305-1774743", ana.numero)
        assertEquals("8341234567", ana.telefono)
        assertTrue(ana.etiquetas.isEmpty())
        assertEquals("C. Hidalgo 12", ana.domicilio)
        assertEquals("", ana.detalleCobro)
    }

    @Test fun losCobradosConSuMonto() {
        val d = dia()
        val diana = zona(d, "Centro").cobrados.single()
        assertTrue(diana.cobrado)
        assertEquals("Cobrado hoy · \$420", diana.detalleCobro)
        // Un pago de hoy sin monto cae a la cuota, como en el contrato.
        assertEquals("Cobrado hoy · \$300", zona(d, "Libertad").cobrados.single().detalleCobro)
    }

    @Test fun elNombreYElNumeroSalenDeLaCartera() {
        val d = dia(fichas = mapOf("-A2" to HoyGala.Ficha("  Ana   Laura Ibarra Peña ", 1774743L)))
        val ana = zona(d, "Centro").porVisitar.first { it.clienteId == "-A2" }
        assertEquals("Ana Laura Ibarra Peña", ana.nombre)
        assertEquals("1774743", ana.numero)
        assertEquals("AL", ana.iniciales)
    }

    // ── La ruta del banco ──────────────────────────────────────────

    private val crudosRuta = listOf(
        "-B" to mapOf<String, Any?>("nombre" to "Beto Ruiz", "ordenRuta" to 1L, "zona" to ""),
        "-A" to mapOf<String, Any?>("nombre" to "Ana López", "ordenRuta" to 2L, "pagoRequerido" to 760L,
            "diasAtraso" to 45L, "zona" to "Centro", "telefono" to 8341234567L),
        "-C" to mapOf<String, Any?>("nombre" to "Sin orden"),
    )

    @Test fun lasParadasDeLaRuta() {
        val fichas = mapOf(
            "-A" to HoyGala.Ficha("Ana López", "01-01-09322-1793920"),
            "-B" to HoyGala.Ficha("Beto Ruiz", null),
        )
        val p = dia(ruta = RutaBanco.lista(crudosRuta), fichas = fichas).paradas
        assertEquals(listOf("1", "2"), p.map { it.orden })
        // El nombre sin el «1 · » del boleto.
        assertEquals(listOf("Beto Ruiz", "Ana López"), p.map { it.nombre })
        val (beto, ana) = p
        assertFalse(beto.conCifra)
        assertEquals(HoyGala.SIN_CIFRA, beto.monto)
        assertEquals("el banco no la mandó", beto.rotuloMonto)
        assertEquals(ClientesGala.SIN_ZONA_TEXTO, beto.meta)
        assertEquals(ClientesGala.SIN_NUMERO, beto.numero)
        assertTrue(ana.conCifra)
        assertEquals("\$760", ana.monto)
        assertEquals("pago requerido", ana.rotuloMonto)
        assertEquals("Centro · 45 días", ana.meta)
        assertEquals("01-01-09322-1793920", ana.numero)
        // v443 · El teléfono viaja a la parada para WhatsApp; sin teléfono, vacío.
        assertEquals("8341234567", ana.telefono)
        assertEquals("", beto.telefono)
        assertEquals(listOf("2" to "paradas", "1" to "con cifra", "1" to "sin cifra"), HoyGala.cifrasRuta(p))
    }

    @Test fun unaParadaSinFichaConservaElNombreDelBoleto() {
        val p = dia(ruta = RutaBanco.lista(crudosRuta)).paradas
        assertEquals("1 · Beto Ruiz", p[0].nombre)
    }

    @Test fun elTituloDeLaRuta() {
        assertEquals("14 paradas," to "en orden", HoyGala.tituloRuta(14))
        assertEquals("1 parada" to "", HoyGala.tituloRuta(1))
        assertEquals("1,200 paradas," to "en orden", HoyGala.tituloRuta(1200))
    }

    // ── Días sin cifra ─────────────────────────────────────────────

    @Test fun elDiaVacio() {
        val d = dia(listOf(conv("-M1", "Martes Al Día", "Centro", dia = "Martes")))
        assertTrue(d.vacio)
        assertFalse(d.conCifra)
        assertEquals("Nada programado para hoy", d.titulo)
        assertEquals("No hay cobros para Lunes.", d.detalle)
        assertTrue(d.renglones.isEmpty())
        assertTrue(d.zonas.isEmpty())
        assertEquals("0 zonas", d.zonasTexto)
    }

    @Test fun sinCobrosDelDiaPeroConVencidos() {
        val d = dia(listOf(conv("-V1", "Rosa Castillo", "Centro", dia = "Martes", realizados = 3)))
        assertFalse(d.vacio)
        assertFalse(d.conCifra)
        assertEquals(0, d.total)
        assertEquals("Hoy no hay cobros del día", d.titulo)
        assertEquals("Nadie tiene hoy su día de pago. Quedan los vencidos de otros días.", d.detalle)
        assertEquals(listOf(HoyGala.Tipo.VENCIDOS), d.renglones.map { it.tipo })
        assertTrue(d.zonas.isEmpty())
    }

    // ── Textos sueltos ─────────────────────────────────────────────

    @Test fun elSaludoPorHora() {
        assertEquals("Buenas noches, Angel", HoyGala.saludo(4, "Angel"))
        assertEquals("Buenos días, Angel", HoyGala.saludo(5, "Angel"))
        assertEquals("Buenos días, Angel", HoyGala.saludo(11, "Angel"))
        assertEquals("Buenas tardes, Angel", HoyGala.saludo(12, "Angel"))
        assertEquals("Buenas tardes, Angel", HoyGala.saludo(18, "Angel"))
        assertEquals("Buenas noches, Angel", HoyGala.saludo(19, "Angel"))
        assertEquals("Buenas noches, Angel", HoyGala.saludo(0, "Angel"))
        assertEquals("Buenos días", HoyGala.saludo(9, "  "))
    }

    @Test fun laFechaSinElAnio() {
        assertEquals("Lunes · 5 de octubre", HoyGala.rotuloFecha("Lunes", "5 de octubre de 2026"))
        assertEquals("Martes · 13 de octubre", HoyGala.rotuloFecha("Martes", "13 de octubre de 2026 "))
        assertEquals("Lunes", HoyGala.rotuloFecha("Lunes", ""))
        assertEquals("Hoy", HoyGala.rotuloFecha("", ""))
    }

    @Test fun laConexion() {
        assertEquals("Conectado", HoyGala.conexion(true))
        assertEquals("Sin conexión · ves lo guardado en el teléfono", HoyGala.conexion(false))
    }

    @Test fun desdeElJsonComoLlegaALaPantalla() {
        // La pantalla lee el contrato como texto (JsonPuro): enteros como
        // Long. Tiene que dar lo mismo que el árbol de HoyContrato.
        val c = HoyContrato.armar(cartera, ahora)
        val rutaArbol = RutaBanco.lista(crudosRuta)
        val vuelta = { v: Any? -> JsonPuro.leer(JsonPuro.escribir(v)) }
        val directo = HoyGala.armar(c["cabecera"], c["secciones"], c["vacio"], rutaArbol) { null }
        val porJson = HoyGala.armar(vuelta(c["cabecera"]), vuelta(c["secciones"]), c["vacio"]?.let(vuelta), vuelta(rutaArbol)) { null }
        assertEquals(directo, porJson)
    }

    @Test fun ningunTextoVacio() {
        val fichas = mapOf("-A" to HoyGala.Ficha("Ana López", "01-01-09322-1793920"))
        for (d in listOf(
            dia(ruta = RutaBanco.lista(crudosRuta), fichas = fichas),
            dia(listOf(conv("-M1", "X", "Centro", dia = "Martes"))),
            dia(listOf(conv("-V1", "Rosa", "Centro", dia = "Martes", realizados = 3))),
            dia(listOf(conv("-A1", null, null, tel = null, dom = null))),
        )) {
            val textos = mutableListOf(d.rotuloFecha, d.diaNombre, d.titulo, d.unidad, d.anillo, d.zonasTexto)
            d.detalle?.let { textos.add(it) }
            d.renglones.forEach { textos.add(it.rotulo) }
            for (z in d.zonas) {
                textos += listOf(z.nombre, HoyGala.faltanTexto(z), HoyGala.faltanRotulo(z), HoyGala.pestanaPorVisitar(z),
                    HoyGala.pestanaCobrados(z), HoyGala.vacioPorVisitar(z).first, HoyGala.vacioPorVisitar(z).second,
                    HoyGala.vacioCobrados(z).first, HoyGala.vacioCobrados(z).second)
                for (c in z.porVisitar + z.cobrados) {
                    textos += listOf(c.nombre, c.iniciales, c.numero, c.domicilio)
                    c.etiquetas.forEach { textos.add(it.texto) }
                    if (c.cobrado) textos.add(c.detalleCobro)
                }
            }
            for (p in d.paradas) textos += listOf(p.orden, p.nombre, p.numero, p.meta, p.monto, p.rotuloMonto)
            HoyGala.cifrasRuta(d.paradas).forEach { textos += listOf(it.first, it.second) }
            for (t in textos) assertTrue("texto vacío en $d", t.isNotBlank())
        }
        // Un cliente sin nombre: «Sin nombre» y «?» en la joya.
        val sinNombre = dia(listOf(conv("-A1", null, null))).zonas.single().porVisitar.single()
        assertEquals(ClientesGala.SIN_NOMBRE, sinNombre.nombre)
        assertEquals("?", sinNombre.iniciales)
    }
}
