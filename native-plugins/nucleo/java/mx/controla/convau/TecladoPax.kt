package mx.controla.convau

import kotlin.math.max

/**
 * ═══════════════════════════════════════════════════════════════════
 * TecladoPax — «Mandar a la PAX» (v489, Gala.MANDAR_PAX)
 * ═══════════════════════════════════════════════════════════════════
 *
 * El celular hace de teclado Bluetooth de la PAX (el equipo del banco) y
 * le escribe el número de cliente en el campo que tenga abierto. Aquí va
 * lo que se puede probar sin Bluetooth: qué se escribe (solo los números
 * y Enter, lo pidió Angel), las teclas, los reportes del teclado, su
 * descriptor y los textos. El Bluetooth (BluetoothHidDevice) lo maneja
 * TecladoBluetooth, en la ficha. PLAN-GALA.md §45.
 *
 * LAS TECLAS son las de cualquier teclado USB o Bluetooth (HID, la página
 * «Keyboard/Keypad»): la fila de números de arriba y Enter, que salen
 * igual con el teclado que tenga configurado la PAX. El guion no: según
 * el teclado sale «-» o «'». Por eso solo números.
 *
 * EL REPORTE es el de arranque de un teclado: 8 bytes (modificadores,
 * reservado y hasta 6 teclas), con el número de reporte 1 del descriptor.
 * Cada tecla va apretada y luego suelta.
 *
 * ANTES DE LOS NÚMEROS SE BORRA EL CAMPO (v491): en la «Búsqueda de
 * clientes» de la PAX se queda el número de la búsqueda anterior (el video
 * de Angel) y lo nuevo saldría pegado al viejo. Ctrl+A y Retroceso
 * (seleccionar todo y borrar) y, por si la app no entiende Ctrl+A, Fin y
 * RETROCESOS retrocesos. Ver reportesMandar.
 *
 * Kotlin PURO (CLAUDE.md §1). Lo prueba TecladoPaxTest. Ningún texto sale
 * vacío (CLAUDE.md §8).
 */
object TecladoPax {

    /** El número de reporte del teclado en el descriptor. */
    const val REPORTE = 1

    /** Cuánto se espera a que la PAX conteste al conectarse. */
    const val ESPERA_CONECTAR_S = 8

    /** Cuánto se queda visible el celular para que la PAX lo encuentre la primera vez. */
    const val VISIBLE_S = 120

    /** Al conectarse, lo que se espera antes de la primera tecla: la PAX arma su teclado y no se come la primera. */
    const val ANTES_DE_ESCRIBIR_MS = 400L

    /** Entre reporte y reporte: rápido, pero sin que la PAX se coma teclas. */
    const val PAUSA_TECLA_MS = 20L

    /**
     * v493 · El paso lento (Gala.PAX_LENTO), para una PAX que se come teclas al
     * ritmo normal: la Bluebird SP60 (Android 12) mandaba el número a medias y se
     * saltaba el borrado. Entre tecla y tecla, y antes de la primera. v497: 40 → 30
     * ms, porque lo que se perdía era lo que seguía al primer número (v496), no las
     * teclas a media escritura; las pausas largas se cuentan en reportes y se
     * subieron para durar lo mismo que con 40.
     */
    const val PAUSA_TECLA_LENTA_MS = 30L
    const val ANTES_DE_ESCRIBIR_LENTO_MS = 800L

    /**
     * v490 · La primera vez, después de vincularse: lo que se le da a la PAX para
     * que conecte el teclado sola antes de pedirlo desde el celular (si los dos lo
     * piden a la vez, las dos conexiones chocan y no queda ninguna).
     */
    const val ESPERA_TRAS_VINCULAR_MS = 3000L

    /** Con Gala.PAX_CONECTADA en false (como en la v491): después de Enter, cuánto se espera antes de desconectarse. */
    const val SOLTAR_MS = 500L

    /**
     * v492 · El teclado se queda conectado a la PAX entre un envío y otro y el
     * siguiente se escribe en el acto; a los INACTIVIDAD_MS sin mandar, se
     * desconecta y se suelta. Con la pantalla apagada o la app en segundo plano,
     * Android lo suelta antes, solo.
     */
    const val INACTIVIDAD_MS = 10 * 60 * 1000L

    /**
     * Entre soltar el teclado y registrarlo otra vez: Android avisa tarde que
     * soltó el anterior y, si ya hay otro registrado, ese aviso le cae al nuevo.
     */
    const val ENTRE_SESIONES_MS = 800L

    /** Enter (Return) en la página de teclas. */
    const val ENTER = 0x28

    /** v491 · Retroceso (Backspace) y Fin, en la página de teclas. */
    const val BORRAR = 0x2A
    const val FIN = 0x4D

    /** v493 · Suprimir (Delete hacia adelante): borrar sin depender de Ctrl+A ni Fin. */
    const val SUPR = 0x4C

    /** La A, para Ctrl+A (seleccionar todo). */
    private const val TECLA_A = 0x04

    /** El Ctrl izquierdo en el byte de modificadores. */
    const val CTRL = 0x01

    /**
     * Los retrocesos después de Fin, por si la app de la PAX no entiende Ctrl+A:
     * más que el número más largo con guiones y # (20) y que un nombre corto.
     */
    const val RETROCESOS = 25

    /** Cómo se anuncia el teclado (el registro SDP del perfil). */
    const val NOMBRE = "Conv·AU"
    const val DESCRIPCION = "Teclado para la PAX"
    const val PROVEEDOR = "Conv·AU"

    /** El descriptor de un teclado de arranque, con el reporte 1. */
    val DESCRIPTOR: ByteArray = bytes(
        0x05, 0x01, // Página: escritorio genérico
        0x09, 0x06, // Uso: teclado
        0xA1, 0x01, // Colección: aplicación
        0x85, REPORTE, // Número de reporte
        0x05, 0x07, // Página: teclas
        0x19, 0xE0, 0x29, 0xE7, // Los 8 modificadores (Ctrl, Shift, Alt, Win)
        0x15, 0x00, 0x25, 0x01,
        0x75, 0x01, 0x95, 0x08,
        0x81, 0x02, // Entrada: el byte de modificadores
        0x95, 0x01, 0x75, 0x08,
        0x81, 0x01, // Entrada: el byte reservado
        0x95, 0x05, 0x75, 0x01,
        0x05, 0x08, // Página: luces (Bloq Mayús…)
        0x19, 0x01, 0x29, 0x05,
        0x91, 0x02, // Salida: las luces
        0x95, 0x01, 0x75, 0x03,
        0x91, 0x01, // Salida: relleno
        0x95, 0x06, 0x75, 0x08,
        0x15, 0x00, 0x25, 0x65,
        0x05, 0x07, // Página: teclas
        0x19, 0x00, 0x29, 0x65,
        0x81, 0x00, // Entrada: hasta 6 teclas a la vez
        0xC0, // Fin de la colección
    )

    private fun bytes(vararg b: Int): ByteArray = ByteArray(b.size) { b[it].toByte() }

    /** Solo los números del número de cliente: «#01-01-09364-1709437» → «0101093641709437». */
    fun digitos(numero: String?): String = numero.orEmpty().filter { it in '0'..'9' }

    /** La tecla de un número (la fila de arriba); null si no es número. */
    fun tecla(c: Char): Int? = when (c) {
        in '1'..'9' -> 0x1E + (c - '1')
        '0' -> 0x27
        else -> null
    }

    /** Las teclas para escribir los números y, al final, Enter. */
    fun teclas(digitos: String, enter: Boolean = true): List<Int> =
        digitos.mapNotNull { tecla(it) } + if (enter) listOf(ENTER) else emptyList()

    /** El reporte de 8 bytes con una tecla apretada (0 = ninguna: todas sueltas) y sus modificadores (CTRL). */
    fun reporte(tecla: Int, modificadores: Int = 0): ByteArray =
        ByteArray(8).also { it[0] = modificadores.toByte(); it[2] = tecla.toByte() }

    /** Cada tecla, apretada y suelta: dos reportes por tecla, en orden. */
    fun reportes(teclas: List<Int>): List<ByteArray> = teclas.flatMap { listOf(reporte(it), reporte(0)) }

    /**
     * v491 · Borrar lo que tenga el campo: Ctrl apretado, A con Ctrl, se suelta
     * la A y luego el Ctrl; Retroceso (borra lo seleccionado); Fin y
     * RETROCESOS retrocesos (borra hacia atrás desde el final si Ctrl+A no
     * seleccionó nada). En un campo ya vacío, los retrocesos no hacen nada.
     */
    fun reportesBorrar(): List<ByteArray> =
        listOf(reporte(0, CTRL), reporte(TECLA_A, CTRL), reporte(0, CTRL), reporte(0)) +
            reportes(listOf(BORRAR, FIN) + List(RETROCESOS) { BORRAR })

    /** Todo lo que se manda a la PAX: borrar el campo, los números y Enter. */
    fun reportesMandar(digitos: String): List<ByteArray> = reportesBorrar() + reportes(teclas(digitos))

    /**
     * v493 · Borrar sin Ctrl+A ni Fin: una PAX nueva (Bluebird SP60) no los
     * respetaba y el número viejo se quedaba. RETROCESOS retrocesos y RETROCESOS
     * supr borran hacia los dos lados, caiga donde caiga el cursor. En un campo
     * vacío no hacen nada.
     */
    fun reportesBorrarRobusto(): List<ByteArray> =
        reportes(List(RETROCESOS) { BORRAR } + List(RETROCESOS) { SUPR })

    /** v493 · Robusto: borrar a los dos lados, los números y Enter. */
    fun reportesMandarRobusto(digitos: String): List<ByteArray> =
        reportesBorrarRobusto() + reportes(teclas(digitos))

    /**
     * v494 · La tecla que regresa el foco al campo (el 0). Después de buscar, la
     * Bluebird SP60 deja el foco en la lista de resultados: los retrocesos caían ahí
     * y no borraban nada, los números volvían al campo pegados al final del número
     * viejo y el Enter abría el cliente de la lista. Un número sí vuelve al campo
     * (eso era lo que se pegaba), con el cursor al final; después se borra todo.
     */
    const val TOMAR_FOCO = 0x27

    /**
     * v494 · Reportes vacíos (todo suelto) después de cada 0: la pausa para que el
     * campo tome el foco. v497: 13 a 30 ms, unos 0.4 s, lo mismo que 10 a 40 ms.
     */
    const val PAUSA_FOCO_REPORTES = 13

    /**
     * v494 · Cuántos 0 se mandan, cada uno con su pausa: la Bluebird se come las
     * primeras teclas de un envío (en la foto de Angel faltaba el «01» del
     * principio); si se come el primer 0, el segundo trae el foco igual.
     */
    const val CEROS_FOCO = 2

    /**
     * v494 · Retrocesos después de tomar el foco: borran lo que haya antes del
     * cursor (los 0 y, si el cursor quedó al final, todo). v497: 40 → 30, que
     * alcanzan para un número con guiones (19) y los 0 esté donde esté el cursor;
     * los 40 eran para lo que se pegaba cuando el borrado no llegaba a la caja.
     */
    const val RETROCESOS_FOCO = 30

    /**
     * v495 · Supr después de los retrocesos: borran lo que haya después del cursor.
     * La Bluebird deja el cursor al PRINCIPIO de la caja al darle el foco (con la
     * v494: «borra los primeros números y luego escribe de nuevo»): los retrocesos
     * no tenían qué borrar y los 10 supr de antes solo se comían el principio del
     * número viejo. Tantos como los retrocesos, para borrar la caja entera esté
     * donde esté el cursor. v497: 40 → 30, como los retrocesos.
     */
    const val SUPR_FOCO = 30

    /**
     * v494 · Borrar trayendo antes el foco al campo: CEROS_FOCO veces un 0 con su
     * pausa, luego RETROCESOS_FOCO retrocesos y SUPR_FOCO supr. Sin Ctrl+A ni Fin. En
     * un campo que ya tenía el foco, los 0 se agregan y se borran con lo demás.
     */
    fun reportesBorrarConFoco(): List<ByteArray> =
        (1..CEROS_FOCO).flatMap { reportes(listOf(TOMAR_FOCO)) + List(PAUSA_FOCO_REPORTES) { reporte(0) } } +
            reportes(List(RETROCESOS_FOCO) { BORRAR } + List(SUPR_FOCO) { SUPR })

    /**
     * v496 · Reportes vacíos entre el borrado y el primer número: la caja vacía se
     * acomoda. v497: 13 a 30 ms, unos 0.4 s, lo mismo que 10 a 40 ms.
     */
    const val PAUSA_ANTES_DE_NUMEROS = 13

    /**
     * v496 · Reportes vacíos después del PRIMER número. Con la caja vacía, al llegar
     * el primer número la app del banco se pone a trabajar (busca, pone los guiones)
     * y la tecla que llega en ese momento se pierde: en la foto de Angel con la v495
     * faltaba solo el segundo dígito (0101002590029558 → 00-10-02590-029558), y en la
     * de la v493 faltaban los dos que seguían al primero. Una persona tampoco teclea
     * el segundo tan rápido. v497: 20 a 30 ms, unos 0.6 s, lo mismo que 15 a 40 ms.
     */
    const val PAUSA_PRIMER_NUMERO = 20

    private fun pausa(reportesVacios: Int): List<ByteArray> = List(reportesVacios) { reporte(0) }

    /**
     * v494 · Con foco: traer el foco, borrar, los números y Enter. v496: una pausa
     * antes del primer número y otra más larga después de él.
     */
    fun reportesMandarConFoco(digitos: String): List<ByteArray> {
        val t = teclas(digitos)
        return reportesBorrarConFoco() + pausa(PAUSA_ANTES_DE_NUMEROS) +
            reportes(t.take(1)) + pausa(PAUSA_PRIMER_NUMERO) + reportes(t.drop(1))
    }

    // ── Los textos ───────────────────────────────────────────────────

    const val BOTON = "Mandar a la PAX"

    /** Lo que lee TalkBack del botón. */
    const val LEER_BOTON = "Mandar el número de cliente a la PAX, como si lo escribieras en su teclado"

    const val ROTULO = "Solo la primera vez"
    const val TITULO = "Conectar con la PAX"
    const val EXPLICA = "Tu celular va a ser un teclado para la PAX. Se hace una vez y se queda recordado."
    const val VISIBLE = "Hacer visible"
    const val CANCELAR = "Cancelar"

    /**
     * Los tres pasos del panel; `celular` es el nombre Bluetooth del teléfono,
     * como lo verá la PAX. Si ya se vincularon antes (con otra app de teclado),
     * la PAX lo tiene en su lista y basta con tocarlo ahí.
     */
    fun pasos(celular: String?): List<String> {
        val n = celular?.trim()?.takeIf { it.isNotEmpty() } ?: "tu celular"
        return listOf(
            "1  Toca «Hacer visible» y acepta en tu celular.",
            "2  En la PAX: Ajustes → Bluetooth → Vincular dispositivo nuevo → «$n». Si ya sale entre los vinculados, tócalo ahí.",
            "3  Acepta el código en las dos pantallas.",
        )
    }

    /** «1:52». */
    fun minutos(segundos: Int): String {
        val s = max(0, segundos)
        return "${s / 60}:" + (s % 60).toString().padStart(2, '0')
    }

    fun esperando(segundos: Int): String = "Esperando a la PAX… quedan " + minutos(segundos)

    const val ANTES_DE_VISIBLE = "Toca «Hacer visible» para empezar."
    const val YA_NO_VISIBLE = "Ya no está visible: toca «Hacer visible» otra vez."
    const val NO_VISIBLE = "Sin hacerlo visible, la PAX no encuentra tu celular. Toca «Hacer visible» otra vez."

    /**
     * La primera vez, cuando la PAX se conecta. Ahí no se escribe: la PAX sigue
     * en sus ajustes de Bluetooth y un Enter tocaría lo que tenga enfocado.
     */
    fun yaVinculada(nombre: String?): String =
        "Listo: la PAX quedó vinculada" + (nombre?.trim()?.takeIf { it.isNotEmpty() }?.let { " («$it»)" } ?: "") +
            ". Abre el campo en la PAX y toca «Mandar a la PAX»."

    /** La PAX recordada ya no está vinculada (se desvinculó o es otra). */
    fun yaNoVinculada(nombre: String?): String =
        "La PAX «" + (nombre?.trim()?.takeIf { it.isNotEmpty() } ?: "de antes") + "» ya no está vinculada: vincúlala otra vez."

    // ── v490 · Lo último que pasó, debajo de la cuenta del panel ─────
    // Para no adivinar en qué paso se quedó (CLAUDE.md §8): con la v489 solo
    // decía «Ya no está visible» y no se sabía si la PAX llegó a vincularse.

    const val TECLADO_LISTO = "El teclado quedó listo en tu celular."
    const val SOLTADO = "Se soltó el teclado al salir de la app."
    const val NO_SE_GUARDO = "No se pudo guardar la PAX en este celular (paso: guardar)."

    fun conectando(pax: String): String = "Conectando con «" + nombre(pax) + "»…"
    fun seVinculo(pax: String): String = "«" + nombre(pax) + "» se vinculó: conectando el teclado…"
    fun noConecto(pax: String): String = "«" + nombre(pax) + "» no se conectó como teclado."

    private fun nombre(pax: String): String = pax.trim().ifEmpty { "la PAX" }

    /** El renglón de estado mientras espera: la cuenta y, abajo, lo último que pasó. */
    fun estadoEspera(segundos: Int, ultimo: String?): String =
        esperando(segundos) + (ultimo?.trim()?.takeIf { it.isNotEmpty() }?.let { "\n" + it } ?: "")

    /** Cuando se acaba la cuenta (o se soltó el teclado): qué hacer y lo último que pasó. */
    fun finEspera(ultimo: String?): String =
        YA_NO_VISIBLE + (ultimo?.trim()?.takeIf { it.isNotEmpty() }?.let {
            "\nLo último: " + it.replaceFirstChar { c -> if (c.isUpperCase()) c.lowercaseChar() else c }
        } ?: "")

    const val MANDANDO = "Mandando a la PAX…"

    fun listo(digitos: String): String = "Listo: $digitos en la PAX"

    const val SIN_NUMERO = "Este cliente no tiene número para mandar a la PAX."
    const val SIN_PERMISO = "Sin el permiso de «Dispositivos cercanos» no se puede mandar a la PAX."
    const val SIN_BLUETOOTH = "Prende el Bluetooth de tu celular para mandar a la PAX."
    const val SIN_PERFIL = "Tu celular no trae el perfil de teclado Bluetooth: no puede mandar a la PAX."

    /** El detalle cuando Android no deja registrar el teclado (registerApp da false). */
    const val NO_REGISTRA = "Android no dejó registrar el teclado; solo una app a la vez puede ser teclado Bluetooth"

    fun sinConexion(segundos: Int = ESPERA_CONECTAR_S): String =
        "No se conectó con la PAX en $segundos s. Revisa que tenga el Bluetooth prendido y esté cerca."

    /** Se cortó a media escritura: en qué tecla se quedó. */
    fun falloAlEscribir(tecla: Int, de: Int): String = "No se pudo escribir en la PAX (tecla $tecla de $de · paso: escribir)."

    /** Cualquier otro tropiezo, con el paso y lo que dijo Android. */
    fun fallo(paso: String, detalle: String?): String =
        "No se pudo mandar a la PAX (" + (detalle?.trim()?.takeIf { it.isNotEmpty() } ?: "sin detalle") + " · paso: " +
            paso.ifBlank { "sin paso" } + ")."
}
