package mx.controla.convau

import mx.controla.convau.RecorridoPax.Fin
import mx.controla.convau.RevisionCampanas.Item
import mx.controla.convau.RevisionCampanas.Resultado
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/**
 * v543 · La vuelta del celular (RevisionCampanas, PLAN-GALA.md §67 paso 2): lo que queda del día, el
 * orden, el ritmo, los reintentos y los textos. v545: el ritmo y los «bloqueado». Los nombres y los
 * números son inventados.
 */
class RevisionCampanasTest {

    private val utc = TimeZone.getTimeZone("UTC")

    private fun item(n: Int, nombre: String = "CLIENTE $n") = Item("c$n", nombre, "01010862400" + n.toString().padStart(5, '0'))

    private fun resp(fin: Fin, m: String = RecorridoPax.textoFin(fin, false), esp: Boolean = false, paso: String = "abrir al cliente") =
        RecorridoPax.Respuesta("p1", fin, esp, paso, m)

    @Test fun loQueQuedaDelDia() {
        val r1 = Resultado(Fin.CON_PLAN.clave, false, "Ya tiene un plan de pago.", 1000L)
        val r2 = Resultado(RevisionCampanas.NO_GUARDO, true, "No se pudo guardar.", 2000L)
        var g = RevisionCampanas.anotar(null, "c1", r1)
        g = RevisionCampanas.anotar(g, "c2", r2)
        assertEquals(mapOf("c1" to r1, "c2" to r2), RevisionCampanas.leer(g))
        // El último gana.
        val r3 = Resultado(Fin.OFERTA.clave, false, "Leí su oferta.", 3000L)
        assertEquals(r3, RevisionCampanas.leer(RevisionCampanas.anotar(g, "c1", r3))["c1"])
        // Texto roto, claves raras o sin texto: fuera.
        assertTrue(RevisionCampanas.leer("{roto").isEmpty())
        assertTrue(RevisionCampanas.leer(null).isEmpty())
        assertTrue(RevisionCampanas.leer("{\"c1\":{\"f\":\"otro\",\"m\":\"x\"},\"c2\":{\"f\":\"oferta\",\"m\":\"\"}}").isEmpty())

        assertTrue(RevisionCampanas.cuenta(r1))
        assertTrue(RevisionCampanas.cuenta(r1.copy(clave = Fin.NO_PORTAFOLIO.clave)))
        assertTrue(RevisionCampanas.cuenta(r1.copy(clave = Fin.NO_ENCONTRADO.clave)))
        // v552 · Al corriente (no se abrieron sus planes) y el que se borró de la cartera.
        assertTrue(RevisionCampanas.cuenta(r1.copy(clave = Fin.AL_CORRIENTE.clave)))
        assertTrue(RevisionCampanas.cuenta(r1.copy(clave = RevisionCampanas.BORRADO)))
        // v546 · La PAX no calculó su oferta (el aviso de rango salió las 4 veces que se le pidió): no se vuelve a mandar hoy.
        assertTrue(RevisionCampanas.cuenta(r1.copy(clave = Fin.SIN_OFERTA.clave)))
        val so = Resultado(Fin.SIN_OFERTA.clave, false, RecorridoPax.fueraDeRango(RecorridoPax.FUERA_DE_RANGO_PAX), 4000L)
        assertEquals(so, RevisionCampanas.leer(RevisionCampanas.anotar(g, "c3", so))["c3"])
        for (k in listOf(Fin.BLOQUEADO.clave, Fin.DETENIDO.clave, RevisionCampanas.NO_GUARDO, Fin.OFERTA.clave, Fin.SIN_PLANES.clave)) {
            assertFalse(k, RevisionCampanas.cuenta(r1.copy(clave = k)))
        }
        assertFalse(RevisionCampanas.cuenta(null))
    }

    @Test fun elResultadoDeCadaRespuesta() {
        // Lo que dice el Bluebird, tal cual.
        assertEquals(Resultado("oferta", true, "Leí su oferta. Tenía «Campaña especial»: revísala a mano.", 5L),
            RevisionCampanas.resultado(resp(Fin.OFERTA, RecorridoPax.textoFin(Fin.OFERTA, true), esp = true), null, false, null, 5L))
        // No se pudo guardar: con su motivo, y la «Campaña especial» se recuerda.
        val ng = RevisionCampanas.resultado(resp(Fin.OFERTA, esp = true), null, false, "Firebase: sin permiso.", 5L)
        assertEquals(RevisionCampanas.NO_GUARDO, ng.clave)
        assertEquals("Firebase: sin permiso.", ng.m)
        assertTrue(ng.esp)
        assertEquals(RevisionCampanas.NO_SE_GUARDO, RevisionCampanas.resultado(resp(Fin.OFERTA), null, false, " ", 5L).m)
        // Bloqueado: la primera vez lo de la PAX; la segunda (aquí o en otra vuelta de hoy), «no deja cobrarle hoy».
        val b1 = RevisionCampanas.resultado(resp(Fin.BLOQUEADO), null, false, null, 5L)
        assertEquals(RecorridoPax.textoFin(Fin.BLOQUEADO, false), b1.m)
        assertEquals(RevisionCampanas.NO_DEJA_HOY, RevisionCampanas.resultado(resp(Fin.BLOQUEADO), null, true, null, 5L).m)
        assertEquals(RevisionCampanas.NO_DEJA_HOY, RevisionCampanas.resultado(resp(Fin.BLOQUEADO), b1, false, null, 5L).m)
        // Detenido: con el paso, si no lo dice ya.
        assertEquals(RecorridoPax.CONTRASENA + " Iba en el paso «abrir Pago requerido».",
            RevisionCampanas.resultado(resp(Fin.DETENIDO, RecorridoPax.CONTRASENA, paso = "abrir Pago requerido"), null, false, null, 5L).m)
        val quedo = RecorridoPax.quedoEn("Menú principal", RecorridoPax.Paso.REQUERIDO)
        assertEquals(quedo, RevisionCampanas.resultado(resp(Fin.DETENIDO, quedo, paso = "abrir Pago requerido"), null, false, null, 5L).m)
        assertEquals(RecorridoPax.APAGADA, RevisionCampanas.conPaso(RecorridoPax.APAGADA, RecorridoPax.ANTES))
        assertEquals(RecorridoPax.APAGADA, RevisionCampanas.conPaso(RecorridoPax.APAGADA, RecorridoPax.SIN_PASO))
        assertEquals(RecorridoPax.textoFin(Fin.DETENIDO, false), RevisionCampanas.conPaso(" ", ""))
        // v546 · Sin oferta: lo que dijo la PAX, tal cual; y no detiene la vuelta.
        val rango = RecorridoPax.fueraDeRango(RecorridoPax.FUERA_DE_RANGO_PAX)
        val so = RevisionCampanas.resultado(resp(Fin.SIN_OFERTA, rango, paso = "regresar a Búsqueda de clientes"), null, false, null, 5L)
        assertEquals(Resultado("sin_oferta", false, rango, 5L), so)
        val v = RevisionCampanas.mandado(RevisionCampanas.empezar("z", listOf(RevisionCampanas.Item("c1", "ANA", "0101086240084952"),
            RevisionCampanas.Item("c2", "BETO", "0101086240084953"))), "p1", 1L)
        val v2 = RevisionCampanas.respondido(v, so)
        assertNull(v2.detenida)
        assertTrue(v2.sigue)
        assertEquals("c2", RevisionCampanas.siguiente(v2)?.clienteId)
        // v556 · Un aviso de la PAX: con planes, «sin oferta» con lo que dijo (cuenta como revisado y la vuelta sigue); tras el
        // 0, «sin campaña» (se guarda en el cliente, como el de que no tiene planes).
        val saldos = "Lo sentimos! El cliente tiene saldos inconsistentes, favor de levantar una aclaración"
        val dejo = RecorridoPax.noMeDejo(saldos, RecorridoPax.Paso.PLANES)
        val av = RevisionCampanas.resultado(resp(Fin.SIN_OFERTA, dejo, paso = "regresar a Búsqueda de clientes"), null, false, null, 5L)
        assertEquals(Resultado("sin_oferta", false, dejo, 5L), av)
        assertTrue(RevisionCampanas.cuenta(av))
        assertFalse(RevisionCampanas.aBorrar(av))
        RevisionCampanas.respondido(v, av).let { assertNull(it.detenida); assertEquals("c2", RevisionCampanas.siguiente(it)?.clienteId) }
        assertTrue(RevisionCampanas.seGuarda(Fin.SIN_PLANES))
        assertFalse(RevisionCampanas.seGuarda(Fin.SIN_OFERTA))
        val sp = RevisionCampanas.resultado(resp(Fin.SIN_PLANES, RecorridoPax.sinPlanesDijo(saldos)), null, false, null, 5L)
        RevisionCampanas.respondido(v, sp).let { assertNull(it.detenida); assertTrue(it.sigue) }
    }

    @Test fun loQueLlegoYDeQuienEs() {
        val plan = LecturaPax.Plan("Regularizacion Especial", 700L, 0L, 700L, "0 semanas", "OTRO NOMBRE DISTINTO")
        val j = LecturaPax.Juntada(1L, mapOf(LecturaPax.REQUERIDO to 900L), listOf(plan), listOf(LecturaPax.Pantalla.PLAN), 2L, "")
        assertTrue(RevisionCampanas.llego(Fin.OFERTA, j))
        assertFalse(RevisionCampanas.llego(Fin.OFERTA, j.copy(planes = emptyList())))
        assertFalse(RevisionCampanas.llego(Fin.OFERTA, null))
        assertFalse(RevisionCampanas.llego(Fin.SIN_PLANES, j))
        assertTrue(RevisionCampanas.llego(Fin.SIN_PLANES, j.copy(planes = emptyList(), pantallas = listOf(LecturaPax.Pantalla.SIN_PLANES))))
        assertTrue(RevisionCampanas.llego(Fin.CON_PLAN, null))
        // Sin el nombre del plan, el plan se guarda aunque el banco escriba el nombre distinto (lo dice su C.U.).
        val c = RevisionCampanas.deSuCU(j)
        assertNull(c.planes[0].para)
        assertEquals(1, LecturaPax.planesGuardados(LecturaPax.campanaPax(c, "ANA LOPEZ", "2026-12-04")).size)
        assertNull(LecturaPax.campanaPax(j, "ANA LOPEZ", "2026-12-04"))
        assertEquals("700", LecturaPax.ofertaDeLaCampana(c, "ANA LOPEZ"))
    }

    /**
     * v552 · Angel (9-dic): «si sale un anuncio que diga que el cliente ya no forma parte de mi cartera necesito que lo
     * borre mi app» y «si su atraso es 0 que no vaya hasta planes». «No pertenece»: se borra, o queda con por qué no; «al
     * corriente»: sus cifras de Pago sugerido se guardan en el cliente y cuenta como revisado.
     */
    @Test fun alCorrienteYNoPertenece() {
        // Al corriente: lo que dice el Bluebird, tal cual; se guarda como la oferta y cuenta como revisado.
        val ac = RevisionCampanas.resultado(resp(Fin.AL_CORRIENTE), null, false, null, 5L)
        assertEquals(Resultado("al_corriente", false, "Su atraso está en $0: no abrí sus planes.", 5L), ac)
        assertTrue(RevisionCampanas.cuenta(ac))
        assertTrue(RevisionCampanas.sePuedeAbrir(ac))
        assertEquals(ac, RevisionCampanas.leer(RevisionCampanas.anotar(null, "c1", ac))["c1"])
        for (f in listOf(Fin.OFERTA, Fin.SIN_PLANES, Fin.AL_CORRIENTE)) assertTrue(f.clave, RevisionCampanas.seGuarda(f))
        for (f in listOf(Fin.CON_PLAN, Fin.BLOQUEADO, Fin.NO_PORTAFOLIO, Fin.NO_ENCONTRADO, Fin.SIN_OFERTA, Fin.DETENIDO)) {
            assertFalse(f.clave, RevisionCampanas.seGuarda(f))
        }
        // Sin poder guardarlas, como la oferta: «No se pudo revisar» y entra a la siguiente vuelta.
        val ng = RevisionCampanas.resultado(resp(Fin.AL_CORRIENTE), null, false, RevisionCampanas.NO_LLEGO, 5L)
        assertEquals(RevisionCampanas.NO_GUARDO, ng.clave)
        assertFalse(RevisionCampanas.cuenta(ng))
        // Llegó: con Pago sugerido.
        val j = LecturaPax.Juntada(1L, mapOf(LecturaPax.REQUERIDO to 0L, LecturaPax.ATRASO to 0L), emptyList(),
            listOf(LecturaPax.Pantalla.SUGERIDO), 2L, "")
        assertTrue(RevisionCampanas.llego(Fin.AL_CORRIENTE, j))
        assertFalse(RevisionCampanas.llego(Fin.AL_CORRIENTE, j.copy(pantallas = listOf(LecturaPax.Pantalla.REQUERIDO))))
        assertFalse(RevisionCampanas.llego(Fin.AL_CORRIENTE, null))

        // No pertenece a tu portafolio: se borra (con el interruptor); nada más se borra.
        assertTrue(RevisionCampanas.BORRAR_NO_PORTAFOLIO)
        val np = RevisionCampanas.resultado(resp(Fin.NO_PORTAFOLIO, esp = true), null, false, null, 7L)
        assertTrue(RevisionCampanas.aBorrar(np))
        for (k in listOf(Fin.OFERTA.clave, Fin.SIN_PLANES.clave, Fin.CON_PLAN.clave, Fin.BLOQUEADO.clave, Fin.NO_ENCONTRADO.clave,
            Fin.SIN_OFERTA.clave, Fin.AL_CORRIENTE.clave, Fin.DETENIDO.clave, RevisionCampanas.NO_GUARDO, RevisionCampanas.BORRADO)) {
            assertFalse(k, RevisionCampanas.aBorrar(np.copy(clave = k)))
        }
        val b = RevisionCampanas.borrado(np)
        assertEquals(Resultado(RevisionCampanas.BORRADO, true, RevisionCampanas.LO_BORRE, 7L), b)
        assertTrue(RevisionCampanas.cuenta(b))
        assertFalse("ya no tiene ficha", RevisionCampanas.sePuedeAbrir(b))
        assertEquals("La PAX dice que no pertenece a tu portafolio: lo borré de tu cartera", RevisionCampanas.detalle(b))
        // Se queda del día, y la vuelta sigue con el siguiente.
        assertEquals(b, RevisionCampanas.leer(RevisionCampanas.anotar(null, "c1", b))["c1"])
        val v = RevisionCampanas.mandado(RevisionCampanas.empezar("z", listOf(item(1), item(2))), "p1", 1L)
        val v2 = RevisionCampanas.respondido(v, b)
        assertTrue(v2.sigue)
        assertEquals("c2", RevisionCampanas.siguiente(v2)?.clienteId)
        // No se pudo borrar: sigue «no pertenece», con por qué no; sigue en la cartera y su renglón abre la ficha.
        val nb = RevisionCampanas.noBorrado(np, "sin sesión nativa", 9L)
        assertEquals(Resultado(Fin.NO_PORTAFOLIO.clave, true,
            "La PAX dice que no pertenece a tu portafolio. No lo pude borrar de tu cartera: sin sesión nativa.", 9L), nb)
        assertTrue(RevisionCampanas.cuenta(nb))
        assertTrue(RevisionCampanas.sePuedeAbrir(nb))
        assertTrue(RevisionCampanas.sePuedeAbrir(null))
        assertEquals("La PAX dice que no pertenece a tu portafolio. No lo pude borrar de tu cartera: Firebase: Permission denied (-3).",
            RevisionCampanas.noLoBorre(" Firebase: Permission denied (-3). "))
        assertEquals("La PAX dice que no pertenece a tu portafolio. No lo pude borrar de tu cartera.", RevisionCampanas.noLoBorre(" . "))
        assertEquals("La PAX dice que no pertenece a tu portafolio. No lo pude borrar de tu cartera.", RevisionCampanas.noLoBorre(null))
    }

    @Test fun laLineaDeNoSePudo() {
        fun d(clave: String, m: String) = RevisionCampanas.detalle(Resultado(clave, false, m, 0L))
        assertEquals("Ya tiene un plan de pago", d(Fin.CON_PLAN.clave, "Ya tiene un plan de pago."))
        assertEquals(RevisionCampanas.NO_DEJA_HOY.removeSuffix("."), d(Fin.BLOQUEADO.clave, RevisionCampanas.NO_DEJA_HOY))
        // Leyó y no quedó en el cliente: lo dice.
        assertEquals(RevisionCampanas.LEIDA_SIN_GUARDAR, d(Fin.OFERTA.clave, "Leí su oferta."))
        assertEquals("La PAX no calculó su oferta: dijo «El pago semanal debe de estar dentro del rango permitido»",
            d(Fin.SIN_OFERTA.clave, RecorridoPax.fueraDeRango(RecorridoPax.FUERA_DE_RANGO_PAX)))
        // v556 · Un aviso de la PAX que no dejó ver sus planes: el paso y lo que dijo.
        assertEquals("La PAX no me dejó abrir los planes: dijo «Lo sentimos! El cliente esta anclado con plan activo»",
            d(Fin.SIN_OFERTA.clave, RecorridoPax.noMeDejo("Lo sentimos! El cliente esta anclado con plan activo", RecorridoPax.Paso.PLANES)))
        assertEquals(RevisionCampanas.SIN_PLANES_SIN_GUARDAR, d(Fin.SIN_PLANES.clave, "El banco no tiene planes para él."))
        // Dos oraciones: solo se quita el último punto.
        assertEquals("La PAX pidió la contraseña. Escríbela, deja abierta «Búsqueda de clientes» y toca «Seguir»",
            d(Fin.DETENIDO.clave, RecorridoPax.CONTRASENA))
        assertTrue(d(Fin.DETENIDO.clave, ".").isNotBlank())
    }

    @Test fun elNumeroDeCliente() {
        fun cli(n: Any?) = ClientesGala.Cli("c1", "ANA", n, null, "centro", "Centro", "vencido")
        assertEquals("0101086240084952", RevisionCampanas.numero(cli("#01-01-08624-0084952")))
        assertNull(RevisionCampanas.sinNumero(cli("#01-01-08624-0084952")))
        assertNull(RevisionCampanas.numero(cli(null)))
        assertEquals(RevisionCampanas.SIN_NUMERO, RevisionCampanas.sinNumero(cli(null)))
        assertEquals(RevisionCampanas.SIN_NUMERO, RevisionCampanas.sinNumero(cli("")))
        assertEquals(RevisionCampanas.NUMERO_RARO, RevisionCampanas.sinNumero(cli("01-01-08624-001")))
        assertNull(RevisionCampanas.numero(cli("01-01-08624-001")))
    }

    /**
     * La vuelta de tres. v545 (Angel, 4-dic): el siguiente sale en cuanto contesta el anterior (la v543 esperaba 30 s
     * entre uno y otro) y un «bloqueado» ya no se vuelve a mandar al final: el Bluebird lo reintentó ahí mismo
     * (RecorridoPax.REINTENTOS_BLOQUEO).
     */
    @Test fun laVuelta() {
        var v = RevisionCampanas.empezar("centro", listOf(item(1), item(2), item(2), item(3), Item("x", "SIN NUMERO", "123")))
        assertEquals(3, v.total)
        assertTrue(v.sigue)
        assertEquals(0L, RevisionCampanas.cuandoMandar(v))
        assertEquals("Revisando 1 de 3 · CLIENTE 1", RevisionCampanas.revisando(v))

        v = RevisionCampanas.mandado(v, "a", 1_000L)
        assertEquals("c1", v.actual?.clienteId)
        assertNull("con uno esperando no se manda otro", RevisionCampanas.siguiente(v))
        assertFalse(RevisionCampanas.sinRespuesta(v, 1_000L + RevisionCampanas.SIN_RESPUESTA_MS - 1))
        assertTrue(RevisionCampanas.sinRespuesta(v, 1_000L + RevisionCampanas.SIN_RESPUESTA_MS))
        assertEquals("El Bluebird está revisando campañas (1 de 3): detén la revisión en la hoja «Campañas».", RevisionCampanas.ocupada(v))

        // Bloqueado (el Bluebird ya lo intentó 5 veces): queda así y no se vuelve a mandar.
        assertFalse(RevisionCampanas.BLOQUEADOS_AL_FINAL)
        val b = RevisionCampanas.resultado(
            resp(Fin.BLOQUEADO, RecorridoPax.textoBloqueado(5)), null, RevisionCampanas.yaReintentado(v), null, 13_000L,
        )
        assertEquals(RecorridoPax.textoBloqueado(5), b.m)
        v = RevisionCampanas.respondido(v, b)
        assertEquals(listOf("c2", "c3"), v.cola.map { it.clienteId })
        assertEquals(3, v.total)
        assertEquals(1, v.hechos)
        // El Bluebird tardó 12 s con él: el siguiente sale ya (la v543 esperaba hasta los 31 s).
        assertTrue(RevisionCampanas.cuandoMandar(v) <= 13_000L)
        assertEquals("c2", RevisionCampanas.siguiente(v)?.clienteId)
        assertEquals("Revisando 2 de 3 · CLIENTE 2", RevisionCampanas.revisando(v))

        v = RevisionCampanas.mandado(v, "b", 13_000L)
        // Si contesta casi al instante (un aviso de la PAX), el siguiente espera MIN_POR_CLIENTE_MS desde el anterior.
        v = RevisionCampanas.respondido(v, Resultado(Fin.NO_ENCONTRADO.clave, false, "x", 14_000L))
        assertEquals(13_000L + RevisionCampanas.MIN_POR_CLIENTE_MS, RevisionCampanas.cuandoMandar(v))
        assertTrue(RevisionCampanas.cuandoMandar(v) > 14_000L)
        v = RevisionCampanas.mandado(v, "c", 16_000L)
        assertFalse(RevisionCampanas.yaReintentado(v))
        v = RevisionCampanas.respondido(v, Resultado(Fin.SIN_PLANES.clave, false, "x", 28_000L))
        assertTrue(v.terminada)
        assertFalse(v.sigue)
        assertEquals(3, v.hechos)
        assertNull(RevisionCampanas.siguiente(v))
    }

    @Test fun seDetiene() {
        var v = RevisionCampanas.mandado(RevisionCampanas.empezar("centro", listOf(item(1), item(2))), "a", 1_000L)
        // El Bluebird se detuvo: la vuelta también, con su motivo.
        v = RevisionCampanas.respondido(v, Resultado(Fin.DETENIDO.clave, false, RecorridoPax.CONTRASENA, 5_000L))
        assertFalse(v.sigue)
        assertFalse(v.terminada)
        assertEquals("La revisión se detuvo. " + RecorridoPax.CONTRASENA, RevisionCampanas.detenidaTexto(v))
        assertNull(RevisionCampanas.siguiente(v))

        // Sin respuesta, o «Detener»: el actual queda sin revisar.
        var w = RevisionCampanas.mandado(RevisionCampanas.empezar("centro", listOf(item(1))), "a", 1_000L)
        w = RevisionCampanas.detener(w, "")
        assertNull(w.actual)
        assertEquals("La revisión se detuvo. " + RevisionCampanas.DETENIDA_POR_TI, RevisionCampanas.detenidaTexto(w))
        assertFalse(RevisionCampanas.sinRespuesta(w, 999_999L))
        // Una respuesta que llega después de detenerse no mueve nada.
        assertEquals(w, RevisionCampanas.respondido(w, Resultado(Fin.OFERTA.clave, false, "x", 2L)))
        // Nadie que revisar: terminada desde el principio.
        assertTrue(RevisionCampanas.empezar("centro", emptyList()).terminada)
    }

    @Test fun losTextos() {
        assertEquals("Revisar los 18 que faltan", RevisionCampanas.boton(18))
        assertEquals("Revisar el que falta", RevisionCampanas.boton(1))
        assertEquals("Revisar los 1,200 que faltan", RevisionCampanas.boton(1200))
        // 9:12 en UTC.
        val ms = 1_796_385_600_000L - 3 * 3_600_000L + 12 * 60_000L
        assertEquals("El Bluebird no contestó en 2 min con ANA LOPEZ (lo último que supe de él: 09:12).",
            RevisionCampanas.noContesto("ANA LOPEZ", ms, utc))
        assertEquals("El Bluebird no contestó en 2 min con este cliente (no ha dado señales).", RevisionCampanas.noContesto(" ", null, utc))
        assertEquals("Para que el Bluebird las revise solo, instálale el APK nuevo (tiene la v542).", RevisionCampanas.lectorViejo("v542"))
        assertEquals("Para que el Bluebird las revise solo, instálale el APK nuevo (no dice qué versión tiene).", RevisionCampanas.lectorViejo(null))
        val v = RevisionCampanas.empezar("centro", listOf(item(1, " ")))
        assertEquals("Revisando 1 de 1", RevisionCampanas.revisando(v))
        assertEquals("El Bluebird está revisando otra zona (1 de 1).", RevisionCampanas.otraZona(v))
        // v547 · La vuelta de todos los clientes, vista desde una zona; y la de una zona, desde la hoja de todos.
        val todos = RevisionCampanas.empezar(CampanasZona.TODOS, listOf(item(1, "ANA LOPEZ"), item(2, "BETO")))
        assertEquals("El Bluebird está revisando a todos los clientes (1 de 2).", RevisionCampanas.otraZona(todos))
        assertEquals("El Bluebird está revisando a todos los clientes (1 de 2).", RevisionCampanas.otraZona(todos, desdeTodos = true))
        assertEquals("El Bluebird está revisando una zona (1 de 1).", RevisionCampanas.otraZona(v, desdeTodos = true))
        assertEquals("Revisando 1 de 2 · ANA LOPEZ", RevisionCampanas.revisando(todos))
        assertEquals("No le pude mandar el cliente al Bluebird: sin sesión nativa.", RevisionCampanas.noSeMando("sin sesión nativa"))
        assertEquals("No le pude mandar el cliente al Bluebird: Firebase: Permission denied (-3).",
            RevisionCampanas.noSeMando(" Firebase: Permission denied (-3). "))
        assertEquals("No le pude mandar el cliente al Bluebird.", RevisionCampanas.noSeMando(null))
        assertEquals("No le pude mandar el cliente al Bluebird.", RevisionCampanas.noSeMando(" . "))
        for (t in listOf(RevisionCampanas.DETENER, RevisionCampanas.SEGUIR, RevisionCampanas.SIN_NUMERO, RevisionCampanas.NUMERO_RARO,
            RevisionCampanas.NO_DEJA_HOY, RevisionCampanas.NO_SE_GUARDO, RevisionCampanas.NO_LLEGO, RevisionCampanas.LEIDA_SIN_GUARDAR,
            RevisionCampanas.SIN_PLANES_SIN_GUARDAR, RevisionCampanas.DETENIDA_POR_TI, RevisionCampanas.AYUDA,
            RevisionCampanas.detenidaTexto(v), RevisionCampanas.ocupada(v), RevisionCampanas.LO_BORRE,
            RevisionCampanas.noLoBorre(null), RevisionCampanas.noLoBorre("x"))) {
            assertTrue(t.isNotBlank())
        }
    }
}
