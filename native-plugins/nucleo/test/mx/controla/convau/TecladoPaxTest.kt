package mx.controla.convau

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * TecladoPaxTest — «Mandar a la PAX» (v489): qué se escribe, las teclas,
 * los reportes del teclado, su descriptor y los textos. PLAN-GALA §45.
 */
class TecladoPaxTest {

    @Test fun soloLosNumeros() {
        assertEquals("0101093641709437", TecladoPax.digitos("01-01-09364-1709437"))
        assertEquals("0101086240084952", TecladoPax.digitos("#01-01-08624-0084952"))
        assertEquals("0101093641709437", TecladoPax.digitos(" 01 01 09364 1709437 "))
        assertEquals("", TecladoPax.digitos(null))
        assertEquals("", TecladoPax.digitos("Sin número"))
    }

    @Test fun lasTeclas() {
        // La fila de números de arriba: 1…9 seguidos y el 0 al final; Enter después de los números.
        assertEquals(listOf(0x1E, 0x1F, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27), TecladoPax.teclas("1234567890", enter = false))
        assertEquals(listOf(0x27, 0x1E, 0x26, TecladoPax.ENTER), TecladoPax.teclas("019"))
        assertEquals(0x28, TecladoPax.ENTER)
        // Ni guiones ni letras: no son teclas que se manden.
        assertNull(TecladoPax.tecla('-'))
        assertNull(TecladoPax.tecla('a'))
        assertEquals(listOf(0x1E, TecladoPax.ENTER), TecladoPax.teclas("1-", enter = true))
    }

    @Test fun losReportes() {
        val r = TecladoPax.reportes(listOf(0x27, TecladoPax.ENTER))
        assertEquals(4, r.size)
        for (x in r) assertEquals(8, x.size)
        // Apretada (sin Shift ni nada) y suelta, una tras otra.
        assertArrayEquals(byteArrayOf(0, 0, 0x27, 0, 0, 0, 0, 0), r[0])
        assertArrayEquals(ByteArray(8), r[1])
        assertArrayEquals(byteArrayOf(0, 0, 0x28, 0, 0, 0, 0, 0), r[2])
        assertArrayEquals(ByteArray(8), r[3])
        // Un número de cliente entero: 16 números y Enter = 17 teclas, 34 reportes.
        assertEquals(34, TecladoPax.reportes(TecladoPax.teclas(TecladoPax.digitos("01-01-09364-1709437"))).size)
    }

    /** v491 · Antes de los números se borra el campo: Ctrl+A, Retroceso, Fin y los retrocesos. */
    @Test fun borraElCampo() {
        val b = TecladoPax.reportesBorrar()
        assertEquals(4 + 2 * (2 + TecladoPax.RETROCESOS), b.size)
        for (x in b) assertEquals(8, x.size)
        // Ctrl apretado, A con Ctrl, se suelta la A, se suelta el Ctrl.
        assertArrayEquals(byteArrayOf(TecladoPax.CTRL.toByte(), 0, 0, 0, 0, 0, 0, 0), b[0])
        assertArrayEquals(byteArrayOf(TecladoPax.CTRL.toByte(), 0, 0x04, 0, 0, 0, 0, 0), b[1])
        assertArrayEquals(byteArrayOf(TecladoPax.CTRL.toByte(), 0, 0, 0, 0, 0, 0, 0), b[2])
        assertArrayEquals(ByteArray(8), b[3])
        // Retroceso (borra lo seleccionado) y Fin, apretados y sueltos.
        assertArrayEquals(byteArrayOf(0, 0, 0x2A, 0, 0, 0, 0, 0), b[4])
        assertArrayEquals(ByteArray(8), b[5])
        assertArrayEquals(byteArrayOf(0, 0, 0x4D, 0, 0, 0, 0, 0), b[6])
        // Y los retrocesos, por si la app no entiende Ctrl+A: más que el número más largo con guiones.
        val retrocesos = b.drop(8).filterIndexed { i, _ -> i % 2 == 0 }
        assertEquals(TecladoPax.RETROCESOS, retrocesos.size)
        for (r in retrocesos) assertEquals(TecladoPax.BORRAR.toByte(), r[2])
        assertTrue(TecladoPax.RETROCESOS > "#01-01-09364-1709437".length)
        // Ninguna tecla de borrar lleva Shift ni nada más que el Ctrl de Ctrl+A.
        assertTrue(b.drop(4).all { it[0] == 0.toByte() })
        // Lo que se manda: primero borrar, luego los números y Enter.
        val m = TecladoPax.reportesMandar("019")
        assertEquals(b.size + 8, m.size)
        for (i in b.indices) assertArrayEquals(b[i], m[i])
        assertArrayEquals(byteArrayOf(0, 0, 0x27, 0, 0, 0, 0, 0), m[b.size])
        assertArrayEquals(byteArrayOf(0, 0, TecladoPax.ENTER.toByte(), 0, 0, 0, 0, 0), m[m.size - 2])
        assertArrayEquals(ByteArray(8), m.last())
        // Las teclas nuevas caben en el descriptor (hasta la 101).
        assertTrue(TecladoPax.FIN <= 0x65 && TecladoPax.BORRAR <= 0x65)
    }

    /** v494 · Antes de borrar, un 0 regresa el foco al campo (la Bluebird lo deja en la lista de resultados). */
    @Test fun traeElFocoAntesDeBorrar() {
        val b = TecladoPax.reportesBorrarConFoco()
        // Primero los 0 (apretado y suelto), cada uno con su pausa de reportes vacíos: un número vuelve al
        // campo, y el segundo cubre que la Bluebird se coma la primera tecla.
        assertEquals(TecladoPax.tecla('0'), TecladoPax.TOMAR_FOCO)
        assertTrue(TecladoPax.CEROS_FOCO >= 2)
        val bloque = 2 + TecladoPax.PAUSA_FOCO_REPORTES
        for (k in 0 until TecladoPax.CEROS_FOCO) {
            assertArrayEquals(byteArrayOf(0, 0, 0x27, 0, 0, 0, 0, 0), b[k * bloque])
            for (i in 1 until bloque) assertArrayEquals(ByteArray(8), b[k * bloque + i])
        }
        // Luego los retrocesos y los supr, apretados y sueltos, sin Ctrl.
        val resto = b.drop(TecladoPax.CEROS_FOCO * bloque)
        assertTrue(b.all { it[0] == 0.toByte() })
        val teclas = resto.filterIndexed { i, _ -> i % 2 == 0 }.map { it[2] }
        assertEquals(TecladoPax.RETROCESOS_FOCO + TecladoPax.SUPR_FOCO, teclas.size)
        assertTrue(teclas.take(TecladoPax.RETROCESOS_FOCO).all { it == TecladoPax.BORRAR.toByte() })
        assertTrue(teclas.drop(TecladoPax.RETROCESOS_FOCO).all { it == TecladoPax.SUPR.toByte() })
        assertTrue(resto.filterIndexed { i, _ -> i % 2 == 1 }.all { it.contentEquals(ByteArray(8)) })
        // Borra la caja entera esté donde esté el cursor: con el cursor al final, los retrocesos se llevan el
        // número viejo con guiones y los 0; con el cursor al principio (v495: así lo deja la Bluebird), los
        // retrocesos se llevan los 0 y los supr el número entero. v497: con un número, ya no con la basura que
        // se pegaba cuando el borrado no llegaba a la caja (33).
        val caja = "01-01-00259-0029558".length
        assertTrue(TecladoPax.RETROCESOS_FOCO >= caja + TecladoPax.CEROS_FOCO)
        assertTrue(TecladoPax.SUPR_FOCO >= caja)
        // Y simulado: una caja con el número viejo, el cursor en cualquier lugar, y las teclas en orden.
        for (cursor in 0..caja) {
            val texto = StringBuilder("x".repeat(caja))
            var c = cursor
            for (r in b) {
                when (r[2].toInt()) {
                    0x27 -> { texto.insert(c, '0'); c++ }
                    TecladoPax.BORRAR -> if (c > 0) { texto.deleteCharAt(c - 1); c-- }
                    TecladoPax.SUPR -> if (c < texto.length) texto.deleteCharAt(c)
                }
            }
            assertEquals("cursor en $cursor", "", texto.toString())
        }
        // Mandar con foco: traer el foco y borrar, una pausa, el primer número, otra pausa (v496: la tecla que
        // le sigue al primero se perdía), los demás números y Enter.
        val m = TecladoPax.reportesMandarConFoco("019")
        val antes = TecladoPax.PAUSA_ANTES_DE_NUMEROS
        val tras = TecladoPax.PAUSA_PRIMER_NUMERO
        assertEquals(b.size + antes + 2 + tras + 6, m.size)
        for (i in b.indices) assertArrayEquals(b[i], m[i])
        for (i in 0 until antes) assertArrayEquals(ByteArray(8), m[b.size + i])
        assertArrayEquals(byteArrayOf(0, 0, 0x27, 0, 0, 0, 0, 0), m[b.size + antes])
        for (i in 1..tras) assertArrayEquals(ByteArray(8), m[b.size + antes + 1 + i])
        assertArrayEquals(byteArrayOf(0, 0, 0x1E, 0, 0, 0, 0, 0), m[b.size + antes + 2 + tras])
        assertArrayEquals(byteArrayOf(0, 0, TecladoPax.ENTER.toByte(), 0, 0, 0, 0, 0), m[m.size - 2])
        assertArrayEquals(ByteArray(8), m.last())
        // La pausa tras el primer número dura más que la tecla que se perdía (dos teclas en la v493).
        assertTrue(tras * TecladoPax.PAUSA_TECLA_LENTA_MS >= 4 * 2 * TecladoPax.PAUSA_TECLA_LENTA_MS)
        // Y los números llegan todos, en orden: solo cambian las pausas.
        val teclasM = m.drop(b.size).filter { it[2] != 0.toByte() }.map { it[2].toInt() }
        assertEquals(TecladoPax.teclas("019"), teclasM)
        // v497 · Las pausas que lo arreglaron duran lo mismo que en la v496 (a 40 ms): la del foco y la de antes
        // de los números, 0.4 s o más; la del primer número, 0.6 s o más.
        assertTrue(TecladoPax.PAUSA_FOCO_REPORTES * TecladoPax.PAUSA_TECLA_LENTA_MS >= 10 * 40L - 15)
        assertTrue(TecladoPax.PAUSA_ANTES_DE_NUMEROS * TecladoPax.PAUSA_TECLA_LENTA_MS >= 10 * 40L - 15)
        assertTrue(TecladoPax.PAUSA_PRIMER_NUMERO * TecladoPax.PAUSA_TECLA_LENTA_MS >= 15 * 40L)
        // Con el paso lento, un número de 16 dígitos ya conectado tarda menos de 7 s (v496: casi 10) y el más
        // largo, recién conectado, menos de 8 s.
        val ms16 = TecladoPax.reportesMandarConFoco("0".repeat(16)).size * TecladoPax.PAUSA_TECLA_LENTA_MS
        assertTrue("tarda $ms16 ms", ms16 < 7_000L)
        val ms = TecladoPax.ANTES_DE_ESCRIBIR_LENTO_MS + TecladoPax.reportesMandarConFoco("0".repeat(20)).size * TecladoPax.PAUSA_TECLA_LENTA_MS
        assertTrue("tarda $ms ms", ms < 8_000L)
    }

    /**
     * v501 · Con la v497, después de varios clientes llegaban números incompletos o solo dos: los reportes se
     * amontonaban en la fila de Bluetooth y Android los tiraba sin avisar. Las pausas ahora son latidos, los
     * números van más despacio y cada envío empieza despertando la conexión.
     */
    @Test fun lasPausasDejanPasar() {
        val vacio = ByteArray(8)
        val num = "0101002590029558"
        val p = TecladoPax.pasosMandar(num)
        for (x in p) assertEquals(8, x.reporte.size)
        // Las teclas son las mismas de la v497, en el mismo orden: solo cambian las esperas.
        val teclas = p.map { it.reporte[2].toInt() }.filter { it != 0 }
        val antes = TecladoPax.reportesMandarConFoco(num).map { it[2].toInt() }.filter { it != 0 }
        assertEquals(antes, teclas)
        assertTrue(p.all { it.reporte[0] == 0.toByte() })
        // Toda tecla se suelta en el reporte siguiente: ninguna espera con una tecla apretada, y dos iguales
        // seguidas (el «00» de este número) llevan su «soltar» en medio.
        for (k in p.indices) if (p[k].reporte[2] != 0.toByte()) assertArrayEquals("tecla en $k", vacio, p[k + 1].reporte)
        // Nunca pasan más de LATIDO_MS sin un reporte: la conexión no se duerme y un «soltar» perdido se corrige
        // antes de que la PAX repita la tecla (500 ms).
        assertTrue(p.all { it.despuesMs in 1L..TecladoPax.LATIDO_MS })
        assertTrue(TecladoPax.LATIDO_MS < 500L)
        // Las pausas van más lentas que las teclas: lo que va en camino alcanza a llegar.
        assertTrue(TecladoPax.LATIDO_MS >= 3 * TecladoPax.PAUSA_TECLA_LENTA_MS)
        // Despertar: lo primero son latidos (solo reportes vacíos), medio segundo o más, también con la PAX
        // ya conectada (hasta la v497 se empezaba en el acto).
        val despertar = p.takeWhile { it.reporte[2] == 0.toByte() }
        assertEquals(TecladoPax.LATIDOS_DESPERTAR, despertar.size)
        assertTrue(TecladoPax.duracionMs(despertar) >= 500L)
        // Los números y el Enter, a PAUSA_NUMERO_MS o más (v496: a 40 ms llegaban; v497: a 30 se perdían).
        assertTrue(TecladoPax.PAUSA_NUMERO_MS > 40L)
        val ultimoSupr = p.indexOfLast { it.reporte[2] == TecladoPax.SUPR.toByte() }
        val numeros = p.drop(ultimoSupr + 2).dropWhile { it.reporte[2] == 0.toByte() }
        assertTrue(numeros.all { it.despuesMs >= TecladoPax.PAUSA_NUMERO_MS })
        assertEquals(TecladoPax.teclas(num), numeros.map { it.reporte[2].toInt() }.filter { it != 0 })
        // Las pausas que lo arreglaron duran lo mismo que en la v497: desde cada 0 del foco hasta la tecla que
        // sigue, 0.4 s o más; del último supr al primer número, 0.4 s o más; del primer número al segundo, 0.6 s.
        fun desde(i: Int): Long {
            val j = (i + 1 until p.size).first { p[it].reporte[2] != 0.toByte() }
            return TecladoPax.duracionMs(p.subList(i, j))
        }
        val ceros = p.indices.filter { p[it].reporte[2] == TecladoPax.TOMAR_FOCO.toByte() }.take(TecladoPax.CEROS_FOCO)
        for (c in ceros) assertTrue("tras el 0 en $c: ${desde(c)} ms", desde(c) >= 390L)
        assertTrue(desde(ultimoSupr) >= 390L)
        val iPrimero = p.indexOf(numeros.first())
        assertTrue(desde(iPrimero) >= 600L)
        // Al final, después del Enter suelto, latidos: si se perdió su «soltar», la PAX no repite el Enter.
        val iEnter = p.indexOfLast { it.reporte[2] == TecladoPax.ENTER.toByte() }
        val tras = p.drop(iEnter + 1)
        assertTrue(tras.all { it.reporte.contentEquals(vacio) })
        assertEquals(1 + TecladoPax.LATIDOS_AL_FINAL, tras.size)
        // La caja queda vacía con estas teclas, esté donde esté el cursor (como en la v495).
        val caja = "01-01-00259-0029558".length
        for (cursor in 0..caja) {
            val texto = StringBuilder("x".repeat(caja))
            var c = cursor
            for (x in p.take(ultimoSupr + 1)) {
                when (x.reporte[2].toInt()) {
                    0x27 -> { texto.insert(c, '0'); c++ }
                    TecladoPax.BORRAR -> if (c > 0) { texto.deleteCharAt(c - 1); c-- }
                    TecladoPax.SUPR -> if (c < texto.length) texto.deleteCharAt(c)
                }
            }
            assertEquals("cursor en $cursor", "", texto.toString())
        }
        // Lo que tarda: un número de 16 dígitos ya conectado, menos de 8.5 s; el más largo, recién conectado,
        // menos de 10 s.
        val ms16 = TecladoPax.duracionMs(p)
        assertTrue("tarda $ms16 ms", ms16 < 8_500L)
        val ms = TecladoPax.ANTES_DE_ESCRIBIR_LENTO_MS + TecladoPax.duracionMs(TecladoPax.pasosMandar("0".repeat(20)))
        assertTrue("tarda $ms ms", ms < 10_000L)
        // Con Gala.PAX_PAUSADO en false, los reportes de la v497, todos a la misma distancia.
        val v497 = TecladoPax.reportesMandarConFoco(num)
        val parejos = TecladoPax.pasosParejos(v497, TecladoPax.PAUSA_TECLA_LENTA_MS)
        assertEquals(v497.size, parejos.size)
        for (i in v497.indices) assertArrayEquals(v497[i], parejos[i].reporte)
        assertEquals(v497.size * TecladoPax.PAUSA_TECLA_LENTA_MS, TecladoPax.duracionMs(parejos))
        // El aviso de fallo cuenta teclas, no reportes: en el despertar va en la 1; al final, en la última.
        val total = TecladoPax.teclasEn(p)
        assertEquals(TecladoPax.CEROS_FOCO + TecladoPax.RETROCESOS_FOCO + TecladoPax.SUPR_FOCO + num.length + 1, total)
        assertEquals(1, TecladoPax.teclaEn(p, 0))
        assertEquals(1, TecladoPax.teclaEn(p, TecladoPax.LATIDOS_DESPERTAR))
        assertEquals(total, TecladoPax.teclaEn(p, p.size - 1))
        assertEquals(1, TecladoPax.teclasEn(emptyList()))
    }

    /**
     * v502 · En el video de Angel el teclado de la PAX aparecía a medio número y se comía los que llegaban:
     * después del primer número se espera a que salga, y antes del Enter a que la caja termine.
     */
    @Test fun esperaAlTecladoDeLaPax() {
        val vacio = ByteArray(8)
        val num = "0101002590029558"
        val p = TecladoPax.pasosMandarConTeclado(num)
        val v501 = TecladoPax.pasosMandar(num)
        fun teclasDe(x: List<TecladoPax.Paso>) = x.map { it.reporte[2].toInt() }.filter { it != 0 }
        // Las mismas teclas de la v501 (y de la v497), en el mismo orden: solo cambian dos esperas.
        assertEquals(teclasDe(v501), teclasDe(p))
        assertEquals(teclasDe(TecladoPax.pasosParejos(TecladoPax.reportesMandarConFoco(num), 30L)), teclasDe(p))
        assertTrue(p.all { it.reporte.size == 8 && it.reporte[0] == 0.toByte() })
        // Lo de la v501 sigue: toda tecla se suelta en el reporte siguiente y nunca pasan más de LATIDO_MS sin reporte.
        for (k in p.indices) if (p[k].reporte[2] != 0.toByte()) assertArrayEquals("tecla en $k", vacio, p[k + 1].reporte)
        assertTrue(p.all { it.despuesMs in 1L..TecladoPax.LATIDO_MS })
        // Hasta el primer número, igual que la v501 (despertar, foco, borrado y la pausa de antes de los números).
        val ultimoSupr = p.indexOfLast { it.reporte[2] == TecladoPax.SUPR.toByte() }
        val iPrimero = (ultimoSupr + 1 until p.size).first { p[it].reporte[2] != 0.toByte() }
        for (k in 0..iPrimero) {
            assertArrayEquals("paso $k", v501[k].reporte, p[k].reporte)
            assertEquals("paso $k", v501[k].despuesMs, p[k].despuesMs)
        }
        // Del primer número al segundo, 2 s o más: el teclado de la PAX sale y la pantalla se acomoda.
        fun hastaLaSiguiente(i: Int): Long {
            val j = (i + 1 until p.size).first { p[it].reporte[2] != 0.toByte() }
            return TecladoPax.duracionMs(p.subList(i, j))
        }
        assertTrue("tras el primero: ${hastaLaSiguiente(iPrimero)} ms", hastaLaSiguiente(iPrimero) >= 2_000L)
        // Más que la pausa de la v501, que no alcanzaba.
        assertTrue(TecladoPax.LATIDOS_TECLADO > TecladoPax.LATIDOS_PRIMER_NUMERO)
        // Los demás números, al paso de la v501 (PAUSA_NUMERO_MS por reporte).
        val iEnter = p.indexOfLast { it.reporte[2] == TecladoPax.ENTER.toByte() }
        val iUltimo = (iEnter - 1 downTo 0).first { p[it].reporte[2] != 0.toByte() }
        val segundo = (iPrimero + 1 until p.size).first { p[it].reporte[2] != 0.toByte() }
        assertTrue(p.subList(segundo, iUltimo + 2).all { it.despuesMs == TecladoPax.PAUSA_NUMERO_MS })
        // Del último número al Enter, medio segundo o más: la caja termina antes de buscar.
        assertTrue("antes del Enter: ${hastaLaSiguiente(iUltimo)} ms", hastaLaSiguiente(iUltimo) >= 500L)
        // Después del Enter suelto, solo latidos (como en la v501).
        val tras = p.drop(iEnter + 1)
        assertTrue(tras.all { it.reporte.contentEquals(vacio) })
        assertEquals(1 + TecladoPax.LATIDOS_AL_FINAL, tras.size)
        // Un número de un dígito: el primero, la espera, y el Enter.
        assertEquals(listOf(TecladoPax.tecla('7')!!, TecladoPax.ENTER), teclasDe(TecladoPax.pasosMandarConTeclado("7")).takeLast(2))
        // Lo que tarda: 16 dígitos ya conectada, menos de 10.5 s; el más largo recién conectada, menos de 12 s.
        val ms16 = TecladoPax.duracionMs(p)
        assertTrue("tarda $ms16 ms", ms16 < 10_500L)
        val ms = TecladoPax.ANTES_DE_ESCRIBIR_LENTO_MS + TecladoPax.duracionMs(TecladoPax.pasosMandarConTeclado("0".repeat(20)))
        assertTrue("tarda $ms ms", ms < 12_000L)
        // El aviso de fallo cuenta las mismas teclas que la v501.
        assertEquals(TecladoPax.teclasEn(v501), TecladoPax.teclasEn(p))
    }

    /** v493 · Para la PAX nueva (Bluebird SP60): borrar a los dos lados, sin Ctrl+A ni Fin, y paso lento. */
    @Test fun borraEnLosDosLados() {
        val b = TecladoPax.reportesBorrarRobusto()
        // Ninguno lleva Ctrl ni es la A (nada de Ctrl+A) ni Fin.
        assertTrue(b.all { it[0] == 0.toByte() })
        val teclas = b.filterIndexed { i, _ -> i % 2 == 0 }.map { it[2] }
        assertTrue(teclas.none { it == TecladoPax.FIN.toByte() })
        // Mitad retrocesos, mitad supr; tantos de cada uno como RETROCESOS.
        val retro = teclas.count { it == TecladoPax.BORRAR.toByte() }
        val supr = teclas.count { it == TecladoPax.SUPR.toByte() }
        assertEquals(TecladoPax.RETROCESOS, retro)
        assertEquals(TecladoPax.RETROCESOS, supr)
        assertEquals(retro + supr, teclas.size)
        // Lo que se manda robusto: primero borrar a los dos lados, luego los números y Enter.
        val m = TecladoPax.reportesMandarRobusto("019")
        assertEquals(b.size + 8, m.size)
        for (i in b.indices) assertArrayEquals(b[i], m[i])
        assertArrayEquals(byteArrayOf(0, 0, TecladoPax.ENTER.toByte(), 0, 0, 0, 0, 0), m[m.size - 2])
        assertArrayEquals(ByteArray(8), m.last())
        // Supr cabe en el descriptor (hasta la 101).
        assertTrue(TecladoPax.SUPR <= 0x65)
        // El paso lento es más lento que el normal, pero no absurdo.
        assertTrue(TecladoPax.PAUSA_TECLA_LENTA_MS > TecladoPax.PAUSA_TECLA_MS)
        assertTrue(TecladoPax.PAUSA_TECLA_LENTA_MS in 25L..120L)
        assertTrue(TecladoPax.ANTES_DE_ESCRIBIR_LENTO_MS >= TecladoPax.ANTES_DE_ESCRIBIR_MS)
        assertTrue(TecladoPax.ANTES_DE_ESCRIBIR_LENTO_MS in 400L..2000L)
    }

    @Test fun esRapido() {
        // El número más largo (20 cifras), con el campo borrado antes y Enter: recién conectada la PAX (y,
        // con Gala.PAX_CONECTADA en false, hasta soltarla), menos de 3.5 s.
        val reportes = TecladoPax.reportesMandar("0".repeat(20)).size
        val escribir = reportes * TecladoPax.PAUSA_TECLA_MS
        val ms = TecladoPax.ANTES_DE_ESCRIBIR_MS + escribir + TecladoPax.SOLTAR_MS
        assertTrue("tarda $ms ms", ms < 3500L)
        // v492 · Con el teclado ya conectado no hay espera antes de la primera tecla ni para soltarla.
        assertTrue("ya conectada tarda $escribir ms", escribir <= 2500L)
        // La espera de la conexión cubre la pausa entre una sesión y otra, con margen para conectarse.
        assertTrue(TecladoPax.ESPERA_CONECTAR_S * 1000L >= TecladoPax.ENTRE_SESIONES_MS + 5000L)
        // v490 · Tras vincular se le da tiempo a la PAX, pero cabe de sobra en los 2 minutos visibles.
        assertTrue(TecladoPax.ESPERA_TRAS_VINCULAR_MS in 1000L..10_000L)
        // v492 · Conectado sin mandar: más que lo que tarda un cliente con la pantalla prendida, no todo el día.
        assertTrue(TecladoPax.INACTIVIDAD_MS in 5 * 60_000L..30 * 60_000L)
    }

    /** v490 · Debajo de la cuenta va lo último que pasó, para saber en qué paso se quedó. */
    @Test fun loUltimoQuePaso() {
        assertEquals("Esperando a la PAX… quedan 1:52", TecladoPax.estadoEspera(112, null))
        assertEquals("Esperando a la PAX… quedan 1:52", TecladoPax.estadoEspera(112, "  "))
        assertEquals(
            "Esperando a la PAX… quedan 1:31\nConectando con «A910-1494029728»…",
            TecladoPax.estadoEspera(91, TecladoPax.conectando("A910-1494029728")),
        )
        assertEquals("«A910-1494029728» se vinculó: conectando el teclado…", TecladoPax.seVinculo("A910-1494029728"))
        assertEquals("«A910-1494029728» no se conectó como teclado.", TecladoPax.noConecto(" A910-1494029728 "))
        assertEquals("«la PAX» no se conectó como teclado.", TecladoPax.noConecto(""))
        // Al acabarse la cuenta: qué hacer y lo último, con minúscula después de los dos puntos.
        assertEquals(TecladoPax.YA_NO_VISIBLE, TecladoPax.finEspera(null))
        assertEquals(
            TecladoPax.YA_NO_VISIBLE + "\nLo último: «A910-1494029728» no se conectó como teclado.",
            TecladoPax.finEspera(TecladoPax.noConecto("A910-1494029728")),
        )
        assertEquals(
            TecladoPax.YA_NO_VISIBLE + "\nLo último: se soltó el teclado al salir de la app.",
            TecladoPax.finEspera(TecladoPax.SOLTADO),
        )
        assertTrue(TecladoPax.NO_SE_GUARDO.contains("paso: guardar"))
        for (t in listOf(TecladoPax.TECLADO_LISTO, TecladoPax.SOLTADO, TecladoPax.NO_SE_GUARDO)) assertTrue(t.isNotBlank())
    }

    @Test fun elDescriptor() {
        val d = TecladoPax.DESCRIPTOR.map { it.toInt() and 0xFF }
        // Escritorio genérico → teclado → colección de aplicación… y su cierre.
        assertEquals(listOf(0x05, 0x01, 0x09, 0x06, 0xA1, 0x01), d.take(6))
        assertEquals(0xC0, d.last())
        // El número de reporte es el que se manda con cada reporte.
        assertEquals(TecladoPax.REPORTE, d[d.indexOf(0x85) + 1])
        // Las teclas llegan hasta la 101 (0x65): alcanza para los números y Enter.
        val desde = d.lastIndexOf(0x19)
        val i = (desde until d.size).first { d[it] == 0x29 }
        assertTrue(d[i + 1] >= TecladoPax.ENTER)
    }

    @Test fun losTextos() {
        assertEquals("Listo: 0101093641709437 en la PAX", TecladoPax.listo("0101093641709437"))
        assertEquals("Esperando a la PAX… quedan 1:52", TecladoPax.esperando(112))
        assertEquals("Esperando a la PAX… quedan 0:05", TecladoPax.esperando(5))
        assertEquals("Esperando a la PAX… quedan 0:00", TecladoPax.esperando(-3))
        assertEquals("2:00", TecladoPax.minutos(TecladoPax.VISIBLE_S))
        assertEquals("No se conectó con la PAX en 8 s. Revisa que tenga el Bluetooth prendido y esté cerca.", TecladoPax.sinConexion())
        assertEquals("No se pudo escribir en la PAX (tecla 5 de 17 · paso: escribir).", TecladoPax.falloAlEscribir(5, 17))
        assertEquals("No se pudo mandar a la PAX (registerApp · paso: registrar).", TecladoPax.fallo("registrar", "registerApp"))
        assertEquals("No se pudo mandar a la PAX (sin detalle · paso: conectar).", TecladoPax.fallo("conectar", " "))
        val pasos = TecladoPax.pasos("Galaxy A15 de Angel")
        assertEquals(3, pasos.size)
        assertTrue(pasos[1].contains("«Galaxy A15 de Angel»"))
        assertTrue(TecladoPax.pasos(null)[1].contains("«tu celular»"))
        assertTrue(TecladoPax.pasos("  ")[1].contains("«tu celular»"))
        assertEquals("La PAX «PAX A920» ya no está vinculada: vincúlala otra vez.", TecladoPax.yaNoVinculada("PAX A920"))
        assertTrue(TecladoPax.yaNoVinculada(null).contains("«de antes»"))
        // La primera vez no se escribe: se avisa que quedó y qué sigue.
        assertEquals(
            "Listo: la PAX quedó vinculada («A920»). Abre el campo en la PAX y toca «Mandar a la PAX».",
            TecladoPax.yaVinculada("A920"),
        )
        assertEquals("Listo: la PAX quedó vinculada. Abre el campo en la PAX y toca «Mandar a la PAX».", TecladoPax.yaVinculada(" "))
        // Si ya se habían vinculado (con la app de teclado que probó Angel), la PAX lo tiene en su lista.
        assertTrue(pasos[1].contains("Si ya sale entre los vinculados, tócalo ahí."))
        assertEquals(
            "No se pudo mandar a la PAX (Android no dejó registrar el teclado; solo una app a la vez puede ser teclado Bluetooth · paso: registrar).",
            TecladoPax.fallo("registrar", TecladoPax.NO_REGISTRA),
        )
        val textos = listOf(
            TecladoPax.BOTON, TecladoPax.LEER_BOTON, TecladoPax.ROTULO, TecladoPax.TITULO, TecladoPax.EXPLICA,
            TecladoPax.VISIBLE, TecladoPax.CANCELAR, TecladoPax.ANTES_DE_VISIBLE, TecladoPax.YA_NO_VISIBLE,
            TecladoPax.NO_VISIBLE, TecladoPax.MANDANDO, TecladoPax.SIN_NUMERO, TecladoPax.SIN_PERMISO,
            TecladoPax.SIN_BLUETOOTH, TecladoPax.SIN_PERFIL, TecladoPax.NO_REGISTRA, TecladoPax.listo(""), TecladoPax.fallo("", null),
            TecladoPax.yaVinculada(null),
        ) + pasos
        for (t in textos) assertTrue("vacío: «$t»", t.isNotBlank())
    }
}
