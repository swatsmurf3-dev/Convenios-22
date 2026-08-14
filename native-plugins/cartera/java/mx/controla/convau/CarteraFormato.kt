package mx.controla.convau

/**
 * ═══════════════════════════════════════════════════════════════════
 * Formato de dinero para Cartera
 * ═══════════════════════════════════════════════════════════════════
 *
 * "$1,234" — con separador de miles y sin decimales. El mismo formato
 * que produce fmt() en JavaScript, para que un monto se vea igual venga
 * de donde venga.
 *
 * ─────────────────────────────────────────────────────────────────
 * POR QUÉ ESTÁ AQUÍ Y NO DONDE ESTABA
 * ─────────────────────────────────────────────────────────────────
 * Vivía suelta, a nivel de archivo, dentro de RutaSheet.kt. Al ser una
 * función de paquete cualquiera podía llamarla, y Cartera lo hacía sin
 * que nada lo delatara: ni un import, ni una referencia visible.
 *
 * Al borrar la pantalla de Ruta en la v187 se fue con ella, y Cartera
 * dejó de compilar en dos sitios. Fue la TERCERA cosa que Ruta le
 * prestaba a otras pantallas —antes habían caído dos drawables— y la
 * más difícil de ver: un archivo XML que apunta a un drawable deja
 * rastro; una función de paquete de Kotlin, ninguno.
 *
 * De ahí la regla: cada pieza nativa se lleva lo suyo. Si dos pantallas
 * necesitan lo mismo, se duplica o se sube a `nucleo` — pero no se toma
 * prestado del archivo de al lado.
 *
 * ─────────────────────────────────────────────────────────────────
 * UNA DEUDA QUE SE DECLARA
 * ─────────────────────────────────────────────────────────────────
 * La regla del proyecto es "JS calcula, Kotlin presenta", y formatear
 * dinero en Kotlin la roza: es justo el trabajo que hace fmt() del otro
 * lado del puente. Dos formateadores del mismo peso son dos sitios
 * donde puede aparecer un peso de diferencia.
 *
 * Se conserva tal cual porque es la conducta que Cartera ya tenía y
 * cambiarla hoy sería mover dinero en pantalla sin haberlo pedido. Lo
 * correcto sería que JS mandara el monto ya formateado, como ya hace
 * con montoTxt y montoPendienteTxt en Hoy.
 */

/** "$1,234" — igual que fmt() en JS: separador de miles, sin decimales. */
fun formatearMonto(valor: Double): String {
    val entero = Math.round(valor)
    return "$" + String.format("%,d", entero)
}
