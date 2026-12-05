package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/**
 * v542 · La hoja «Campañas» de una zona (CampanasZona, PLAN-GALA.md §67). Los nombres y las
 * cifras son inventados; los nombres de los planes, los de la app del banco (sin acentos).
 */
class CampanasZonaTest {

    private val hoy = "2026-12-04"
    private val utc = TimeZone.getTimeZone("UTC")

    /** 4-dic-2026 a mediodía, en UTC. */
    private val ahora = 1_796_385_600_000L

    private fun cli(id: String, nombre: String, estado: String = "vencido", eco: Boolean = false) =
        ClientesGala.Cli(id, nombre, "01-01-08624-00$id", "8341234567", "centro", "Centro", estado, eco)

    private fun plan(nombre: String, inicial: Long, semanal: Long = 0L, plazo: String = "0 semanas") =
        mapOf("n" to nombre, "t" to inicial, "i" to inicial, "s" to semanal, "p" to plazo)

    /** Un cliente con lo que guardó GuardarLectura: cifras del Bluebird (con su cifrasPax) y su campaña. */
    private fun crudo(
        requerido: Long? = 1200L,
        sugerido: Long? = 2000L,
        planes: List<Map<String, Any?>>? = null,
        sin: Boolean = false,
        fCampana: String = hoy,
        fCifras: String = hoy,
        rLeido: Long? = requerido,
    ): Map<String, Any?> {
        val m = LinkedHashMap<String, Any?>()
        if (requerido != null) {
            m["pagoRequerido"] = requerido
            m["pagoSugerido"] = sugerido
            m["pagoFecha"] = fCifras
            m[LecturaPax.CIFRAS_PAX] = mapOf("f" to fCifras, "r" to rLeido, "atraso" to 900L)
        }
        if (planes != null) m[LecturaPax.CAMPANA_PAX] = mapOf("f" to fCampana, "planes" to planes)
        if (sin) m[LecturaPax.CAMPANA_PAX] = mapOf("f" to fCampana, "sin" to true)
        return m
    }

    private val regEsp = "Regularizacion Especial"
    private val liqEsp = "Liquidacion Especial"

    @Test fun elCriterio() {
        val c = cli("1", "ANA LOPEZ")
        // Abajo de su requerido: lo que paga con la campaña y cuánto menos que su requerido.
        val abajo = CampanasZona.fila(c, crudo(planes = listOf(plan(regEsp, 850L), plan(liqEsp, 5000L))), hoy)
        assertEquals(CampanasZona.Grupo.ABAJO, abajo.grupo)
        assertEquals("$850", abajo.monto)
        assertEquals("$350 abajo de su requerido", abajo.detalle)
        assertEquals(350L, abajo.orden)
        assertEquals("ANA LOPEZ. Campaña de $850. $350 abajo de su requerido.", abajo.leer)
        // Igual al requerido: con campaña, no buena; lo que ahorra, contra su sugerido.
        val igual = CampanasZona.fila(c, crudo(planes = listOf(plan(regEsp, 1200L))), hoy)
        assertEquals(CampanasZona.Grupo.CON, igual.grupo)
        assertEquals("Ahorra $800 de su sugerido", igual.detalle)
        assertEquals(800L, igual.orden)
        // Arriba del requerido y sin ahorro contra el sugerido.
        val arriba = CampanasZona.fila(c, crudo(sugerido = 1250L, planes = listOf(plan(regEsp, 1300L))), hoy)
        assertEquals(CampanasZona.Grupo.CON, arriba.grupo)
        assertEquals(CampanasZona.TEXTO_ARRIBA, arriba.detalle)
        assertNull(arriba.orden)
        // «Legendaria» también es regularización.
        assertEquals(CampanasZona.Grupo.ABAJO,
            CampanasZona.fila(c, crudo(planes = listOf(plan("Regularizacion Legendaria", 700L))), hoy).grupo)
        // Las campañas se comparan con el requerido; el ahorro nunca se cuenta contra él.
        assertFalse(abajo.detalle.contains("Ahorra"))
    }

    @Test fun laLiquidacionYLasSemanasNoCuentan() {
        val c = cli("1", "ANA LOPEZ")
        // Solo liquidación, aunque sea menos que el requerido: fuera del criterio.
        val liq = CampanasZona.fila(c, crudo(planes = listOf(plan(liqEsp, 900L))), hoy)
        assertEquals(CampanasZona.Grupo.CON, liq.grupo)
        assertEquals("$900", liq.monto)
        assertEquals(CampanasZona.TEXTO_SOLO_LIQUIDACION, liq.detalle)
        // La regularización en semanas (la segunda página) no es la de un solo pago.
        val semanas = CampanasZona.fila(c, crudo(planes = listOf(plan(regEsp, 300L, semanal = 250L, plazo = "12 semanas"))), hoy)
        assertEquals(CampanasZona.Grupo.CON, semanas.grupo)
        assertNull(semanas.monto)
        assertEquals(CampanasZona.TEXTO_EN_SEMANAS, semanas.detalle)
        // Con las dos páginas, cuenta la de un solo pago.
        val dos = CampanasZona.fila(c, crudo(planes = listOf(plan(regEsp, 300L, semanal = 250L, plazo = "12 semanas"), plan(regEsp, 850L))), hoy)
        assertEquals("$850", dos.monto)
        assertEquals(CampanasZona.Grupo.ABAJO, dos.grupo)
        // Un plan con otro nombre.
        val otro = CampanasZona.fila(c, crudo(planes = listOf(plan("Plan Diferido", 1000L))), hoy)
        assertEquals(CampanasZona.TEXTO_SIN_REGULARIZACION, otro.detalle)
        assertEquals("$1,000", otro.monto)
        assertTrue(CampanasZona.unSoloPago(LecturaPax.Plan("x", 1L, null, null, null, null)))
        assertFalse(CampanasZona.unSoloPago(LecturaPax.Plan("x", 1L, 0L, null, "4 semanas", null)))
    }

    @Test fun soloLoDeHoy() {
        val c = cli("1", "ANA LOPEZ")
        // La campaña de otro día: sin revisar hoy.
        val ayer = CampanasZona.fila(c, crudo(planes = listOf(plan(regEsp, 850L)), fCampana = "2026-12-03"), hoy)
        assertEquals(CampanasZona.Grupo.FALTA, ayer.grupo)
        assertEquals(CampanasZona.TEXTO_FALTA, ayer.detalle)
        assertNull(ayer.monto)
        // Sin nada guardado.
        assertEquals(CampanasZona.Grupo.FALTA, CampanasZona.fila(c, null, hoy).grupo)
        assertEquals(CampanasZona.Grupo.FALTA, CampanasZona.fila(c, emptyMap(), hoy).grupo)
        // «Sin campaña» de hoy.
        val sin = CampanasZona.fila(c, crudo(sin = true), hoy)
        assertEquals(CampanasZona.Grupo.SIN, sin.grupo)
        assertEquals(CampanasZona.TEXTO_SIN, sin.detalle)
        // La campaña de hoy con cifras de otro día: no se compara con un requerido viejo.
        val viejas = CampanasZona.fila(c, crudo(planes = listOf(plan(regEsp, 850L)), fCifras = "2026-12-01"), hoy)
        assertEquals(CampanasZona.Grupo.CON, viejas.grupo)
        assertEquals(CampanasZona.TEXTO_SIN_REQUERIDO, viejas.detalle)
        assertEquals("$850", viejas.monto)
        // El gestor cambió el requerido después de leer (cifrasPax dice otro): no es del Bluebird.
        val aMano = CampanasZona.fila(c, crudo(planes = listOf(plan(regEsp, 850L)), rLeido = 1500L), hoy)
        assertEquals(CampanasZona.TEXTO_SIN_REQUERIDO, aMano.detalle)
        // Sin cifras del Bluebird.
        assertNull(CampanasZona.vigentes(mapOf("pagoRequerido" to 1200L, "pagoFecha" to hoy), hoy))
        // Firebase puede dar las cifras como texto o Double.
        val texto = mapOf("pagoRequerido" to "1200", "pagoSugerido" to 2000.0, "pagoFecha" to "4/12/2026",
            LecturaPax.CIFRAS_PAX to mapOf("f" to hoy, "r" to 1200.0))
        assertEquals(1200L to 2000L, CampanasZona.vigentes(texto, hoy))
    }

    @Test fun laHojaYSuOrden() {
        val clientes = listOf(
            cli("1", "ZOILA PEREZ", estado = "activo"),
            cli("2", "BERTA RUIZ"),
            cli("3", "CARLOS DIAZ", estado = "ruta"),
            cli("4", "DORA GIL"),
            cli("5", "ELSA MORA", estado = "liquidado"),
            cli("2", "BERTA RUIZ", eco = true),
            cli("6", "ALMA SOTO", estado = "activo"),
            cli("7", "FIDEL ROJAS"),
            cli("8", "GABY NUÑEZ", estado = "activo"),
        )
        val crudos = mapOf(
            "1" to crudo(planes = listOf(plan(regEsp, 1100L))), // abajo por 100
            "2" to crudo(planes = listOf(plan(regEsp, 700L))), // abajo por 500
            "3" to crudo(planes = listOf(plan(regEsp, 1500L))), // ahorra 500
            "4" to crudo(planes = listOf(plan(regEsp, 1300L)), sugerido = 3000L), // ahorra 1,700
            "6" to crudo(sin = true),
            "7" to crudo(planes = listOf(plan(liqEsp, 9000L))), // solo liquidación
        )
        val h = CampanasZona.hoja("centro", "Centro", clientes, { crudos[it] }, ahora, utc)
        assertEquals("Campañas · Centro", h.titulo)
        // Sin liquidados ni el «eco»: 7 clientes, 6 revisados, 2 abajo.
        assertEquals("6 de 7 revisados hoy · 2 abajo de su requerido", h.resumen)
        assertEquals(CampanasZona.AYUDA, h.ayuda)
        assertNull(h.vacio)
        assertEquals(listOf(CampanasZona.Grupo.ABAJO, CampanasZona.Grupo.CON, CampanasZona.Grupo.SIN, CampanasZona.Grupo.FALTA),
            h.secciones.map { it.grupo })
        fun ids(g: CampanasZona.Grupo) = h.secciones.first { it.grupo == g }.filas.map { it.clienteId }
        // De la diferencia más grande a la más chica.
        assertEquals(listOf("2", "1"), ids(CampanasZona.Grupo.ABAJO))
        // Lo que ahorra, de más a menos; lo que no se puede saber, al final.
        assertEquals(listOf("4", "3", "7"), ids(CampanasZona.Grupo.CON))
        assertEquals(listOf("6"), ids(CampanasZona.Grupo.SIN))
        assertEquals(listOf("8"), ids(CampanasZona.Grupo.FALTA))
        assertEquals("2 clientes", h.secciones[0].cuenta)
        assertEquals("1 cliente", h.secciones[2].cuenta)
        // Los de ruta (sin monto en Conv·AU) llevan las cifras de la PAX.
        assertEquals("$1,500", h.secciones[1].filas.first { it.clienteId == "3" }.monto)
        // Ningún texto vacío y una sola cosa en la línea de abajo.
        for (s in h.secciones) for (f in s.filas) {
            assertTrue(f.nombre.isNotBlank() && f.detalle.isNotBlank() && f.leer.isNotBlank())
            assertFalse(f.detalle.contains(" · "))
            assertTrue(f.monto == null || f.monto!!.startsWith("$"))
        }
    }

    @Test fun elOrdenDeLaZona() {
        // Vencidos primero y de la A a la Z, como la lista de la zona.
        val cs = listOf(cli("1", "ZOILA PEREZ", "activo"), cli("2", "BERTA RUIZ", "activo"), cli("3", "CARLOS DIAZ"), cli("4", "ANA LOPEZ"))
        assertEquals(listOf("4", "3", "2", "1"), CampanasZona.deLaZona(cs).map { it.clienteId })
    }

    /** v543 · Con la revisión del Bluebird: «No se pudo revisar», «Campaña especial» y a quiénes manda la vuelta. */
    @Test fun conLaRevision() {
        fun c(id: String, nombre: String, num: Any?, estado: String = "vencido") =
            ClientesGala.Cli(id, nombre, num, "8341234567", "centro", "Centro", estado)
        fun num(k: Int) = "#01-01-08624-00" + k.toString().padStart(5, '0')
        val clientes = listOf(
            c("1", "ANA LOPEZ", num(1)),
            c("2", "BERTA RUIZ", num(2)),
            c("3", "CARLOS DIAZ", num(3)),
            c("4", "DORA GIL", null),
            c("5", "ELSA MORA", num(5)),
            c("6", "FIDEL ROJAS", num(6), "activo"),
            c("7", "GABY NUÑEZ", num(7), "activo"),
            c("8", "HUGO PAZ", num(8), "activo"),
        )
        val crudos = mapOf(
            "1" to crudo(planes = listOf(plan(regEsp, 850L))),
            "8" to crudo(sin = true),
        )
        val detenido = RecorridoPax.quedoEn("Menú principal", RecorridoPax.Paso.REQUERIDO)
        fun r(fin: RecorridoPax.Fin, m: String = RecorridoPax.textoFin(fin, false), esp: Boolean = false) =
            RevisionCampanas.Resultado(fin.clave, esp, m, 1L)
        val resultados = mapOf(
            "1" to r(RecorridoPax.Fin.OFERTA, esp = true),
            "2" to r(RecorridoPax.Fin.CON_PLAN),
            "3" to r(RecorridoPax.Fin.BLOQUEADO),
            "6" to r(RecorridoPax.Fin.OFERTA),
            "7" to r(RecorridoPax.Fin.DETENIDO, detenido),
            // Lo guardado en el cliente manda: lo leyó después a mano.
            "8" to r(RecorridoPax.Fin.DETENIDO, detenido),
        )
        val h = CampanasZona.hoja("centro", "Centro", clientes, { crudos[it] }, ahora, utc, resultados, conRevision = true)
        assertEquals(listOf(CampanasZona.Grupo.ABAJO, CampanasZona.Grupo.SIN, CampanasZona.Grupo.NO_SE_PUDO, CampanasZona.Grupo.FALTA),
            h.secciones.map { it.grupo })
        fun fila(id: String) = h.secciones.flatMap { it.filas }.first { it.clienteId == id }
        // «Campaña especial»: su línea lo dice; el monto, el grupo y TalkBack siguen con la campaña.
        assertEquals(CampanasZona.TEXTO_ESP, fila("1").detalle)
        assertEquals("$850", fila("1").monto)
        assertEquals("ANA LOPEZ. Campaña de $850. $350 abajo de su requerido. " + CampanasZona.TEXTO_ESP + ".", fila("1").leer)
        // No se pudo revisar, en el orden de la zona y con su motivo.
        assertEquals(listOf("2", "3", "4", "6", "7"), h.secciones.first { it.grupo == CampanasZona.Grupo.NO_SE_PUDO }.filas.map { it.clienteId })
        assertEquals("Ya tiene un plan de pago", fila("2").detalle)
        assertTrue(fila("2").revisado)
        assertEquals("La PAX no deja recibirle abonos por el momento", fila("3").detalle)
        assertFalse(fila("3").revisado)
        assertEquals(RevisionCampanas.SIN_NUMERO, fila("4").detalle)
        assertEquals(RevisionCampanas.LEIDA_SIN_GUARDAR, fila("6").detalle)
        assertEquals(detenido.removeSuffix("."), fila("7").detalle)
        assertEquals(CampanasZona.Grupo.SIN, fila("8").grupo)
        assertNull(fila("2").monto)
        // Revisados: la oferta guardada, «sin campaña» y «ya tiene plan».
        assertEquals("3 de 8 revisados hoy · 1 abajo de su requerido", h.resumen)
        // La vuelta: los que faltan y tienen número, en el orden de la zona; el bloqueado al final; sin el que no tiene número.
        assertEquals(listOf("5", "6", "7", "3"), h.porRevisar.map { it.clienteId })
        assertEquals("ELSA MORA", h.porRevisar[0].nombre)
        assertEquals("0101086240000005", h.porRevisar[0].digitos)
        assertEquals(RevisionCampanas.AYUDA, h.ayuda)

        // Sin la revisión: el que no tiene número sigue «sin revisar hoy» y nadie entra a la vuelta.
        val sin = CampanasZona.hoja("centro", "Centro", clientes, { crudos[it] }, ahora, utc, resultados, conRevision = false)
        assertEquals(CampanasZona.Grupo.FALTA, sin.secciones.flatMap { it.filas }.first { it.clienteId == "4" }.grupo)
        assertTrue(sin.porRevisar.isEmpty())
        assertEquals(CampanasZona.AYUDA, sin.ayuda)
        // Faltan solo los que no tienen número: la ayuda de siempre, sin botón.
        val soloSinNumero = CampanasZona.hoja("centro", "Centro", listOf(c("4", "DORA GIL", null)), { null }, ahora, utc, emptyMap(), true)
        assertTrue(soloSinNumero.porRevisar.isEmpty())
        assertEquals(CampanasZona.AYUDA, soloSinNumero.ayuda)
        for (s in h.secciones) for (f in s.filas) assertTrue(f.detalle.isNotBlank() && f.leer.isNotBlank())
    }

    /**
     * v547 · La hoja de todos los clientes (CampanasZona.TODOS): los que deben de todas las zonas, una vez cada uno,
     * con el mismo criterio; la vuelta, vencidos primero y de la A a la Z sin importar la zona, y lo que la PAX no
     * dejaba abrir al final. Lo que contestó el Bluebird es por cliente: vale igual que en la hoja de su zona.
     */
    @Test fun todosLosClientes() {
        fun c(id: String, nombre: String, zona: String, estado: String = "vencido", eco: Boolean = false) =
            ClientesGala.Cli(id, nombre, "#01-01-08624-00" + id.padStart(5, '0'), "8341234567",
                if (zona.isEmpty()) CarteraContrato.SIN_ZONA else zona.lowercase(), zona, estado, eco)
        val clientes = listOf(
            c("1", "ZOILA PEREZ", "Centro", "activo"),
            c("2", "BERTA RUIZ", "Jaumave"),
            c("3", "CARLOS DIAZ", "Centro"),
            c("4", "ANA LOPEZ", ""),
            c("5", "ELSA MORA", "Jaumave", "liquidado"),
            // El «eco» de un No contactable en su zona original no se repite.
            c("3", "CARLOS DIAZ", "Jaumave", eco = true),
            c("6", "DORA GIL", "Jaumave", "activo"),
            c("7", "FIDEL ROJAS", "Centro", "activo"),
        )
        val crudos = mapOf("2" to crudo(planes = listOf(plan(regEsp, 850L))))
        val resultados = mapOf(
            "6" to RevisionCampanas.Resultado(RecorridoPax.Fin.BLOQUEADO.clave, false, RecorridoPax.textoBloqueado(5), 1L),
            "7" to RevisionCampanas.Resultado(RecorridoPax.Fin.CON_PLAN.clave, false, RecorridoPax.textoFin(RecorridoPax.Fin.CON_PLAN, false), 1L),
        )
        val h = CampanasZona.hoja(CampanasZona.TODOS, CampanasZona.TITULO_TODOS, clientes, { crudos[it] }, ahora, utc, resultados, conRevision = true)
        assertEquals("Campañas · Todos los clientes", h.titulo)
        // Seis que deben, de tres zonas (con «Sin zona»), sin el liquidado ni el eco: revisados, la campaña y el que ya tiene plan.
        assertEquals("2 de 6 revisados hoy · 1 abajo de su requerido", h.resumen)
        assertEquals(listOf(CampanasZona.Grupo.ABAJO, CampanasZona.Grupo.NO_SE_PUDO, CampanasZona.Grupo.FALTA), h.secciones.map { it.grupo })
        assertEquals(listOf("2"), h.secciones[0].filas.map { it.clienteId })
        assertEquals("$850", h.secciones[0].filas[0].monto)
        // Vencidos primero y de la A a la Z, ya sin zonas.
        assertEquals(listOf("4", "3", "1"), h.secciones[2].filas.map { it.clienteId })
        // La vuelta: los que faltan, en ese orden; el que la PAX no dejaba abrir, al final; el que ya tiene plan, no.
        assertEquals(listOf("4", "3", "1", "6"), h.porRevisar.map { it.clienteId })
        assertEquals(RevisionCampanas.AYUDA, h.ayuda)
        // Lo mismo, visto desde la hoja de su zona: el mismo renglón.
        val centro = CampanasZona.hoja("centro", "Centro", clientes.filter { it.zonaKey == "centro" }, { crudos[it] }, ahora, utc,
            resultados, conRevision = true)
        fun fila(hh: CampanasZona.Hoja, id: String) = hh.secciones.flatMap { it.filas }.first { it.clienteId == id }
        assertEquals(fila(centro, "7"), fila(h, "7"))
        assertEquals(listOf("3", "1"), centro.porRevisar.map { it.clienteId })
        // Nadie que deba. El título de todos lo pone la hoja, llegue el que llegue (no «Sin zona»).
        val vacia = CampanasZona.hoja(CampanasZona.TODOS, "", listOf(c("5", "ELSA MORA", "Jaumave", "liquidado")),
            { null }, ahora, utc)
        assertEquals(CampanasZona.VACIO_TODOS, vacia.vacio)
        assertEquals("Campañas · Todos los clientes", vacia.titulo)
        // La clave de todos no es la de ninguna zona, ni la de «Sin zona».
        assertFalse(CampanasZona.TODOS == CarteraContrato.SIN_ZONA)
    }

    @Test fun losTextos() {
        assertEquals("0 de 3 revisados hoy", CampanasZona.resumen(0, 3, 0))
        assertEquals("1 de 1 revisado hoy · ninguno abajo de su requerido", CampanasZona.resumen(1, 1, 0))
        assertEquals("12 de 30 revisados hoy · 4 abajo de su requerido", CampanasZona.resumen(12, 30, 4))
        assertEquals("1,000 de 1,200 revisados hoy · 10 abajo de su requerido", CampanasZona.resumen(1000, 1200, 10))
        // Zona sin nadie que deba.
        val h = CampanasZona.hoja("centro", "Centro", listOf(cli("5", "ELSA MORA", "liquidado")), { null }, ahora, utc)
        assertEquals(CampanasZona.VACIO, h.vacio)
        assertTrue(h.secciones.isEmpty())
        assertNull(h.ayuda)
        assertEquals("0 de 0 revisados hoy", h.resumen)
        // Todos revisados: sin la ayuda.
        val todos = CampanasZona.hoja("centro", "Centro", listOf(cli("6", "ALMA SOTO")), { crudo(sin = true) }, ahora, utc)
        assertNull(todos.ayuda)
        // Sin zona.
        assertEquals("Campañas · " + ClientesGala.SIN_ZONA_TEXTO,
            CampanasZona.hoja(CarteraContrato.SIN_ZONA, "", emptyList(), { null }, ahora, utc).titulo)
        for (t in listOf(CampanasZona.BOTON, CampanasZona.BOTON_LEER, CampanasZona.TEXTO_SIN, CampanasZona.TEXTO_FALTA,
            CampanasZona.TEXTO_ARRIBA, CampanasZona.TEXTO_SIN_REQUERIDO, CampanasZona.TEXTO_SOLO_LIQUIDACION, CampanasZona.TEXTO_EN_SEMANAS,
            CampanasZona.TEXTO_SIN_REGULARIZACION, CampanasZona.AYUDA, CampanasZona.VACIO, CampanasZona.TEXTO_ESP,
            CampanasZona.TITULO_TODOS, CampanasZona.BOTON_LEER_TODOS, CampanasZona.VACIO_TODOS) + CampanasZona.Grupo.values().map { it.rotulo }) {
            assertTrue(t.isNotBlank())
        }
    }
}
