package mx.controla.convau

import android.os.Bundle
import android.view.accessibility.AccessibilityNodeInfo

/**
 * ═══════════════════════════════════════════════════════════════════
 * CajaPax — el número en la caja «Nombre o C.U.» de la PAX (v544)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo usan «Mandar a la PAX» (LectorBanco.escribirNumero) y la revisión de
 * campañas (RecorridoBluebird.escribir); cada uno le da buscar después.
 *
 * Qué se escribe lo decide PaxBluebird.aEscribir (nucleo, JUnit). La PAX le
 * pone los guiones al número que se le escribe, salvo si la caja ya tenía esos
 * mismos dígitos: entonces lo deja sin guiones y al buscar dice «Debes capturar
 * un CU válido» (grabación del 4-dic con el lector v543, al revisar otra vez al
 * mismo cliente). Con el mismo número y sus guiones no se escribe nada; con los
 * mismos dígitos sin guiones, primero se vacía. Al final la caja tiene que tener
 * el número entero y, con 16 dígitos, sus guiones; si la PAX no se los puso, se
 * escribe ya con guiones (PaxBluebird.enLaCaja). Si ni así, no se busca.
 *
 * Nunca lanza: devuelve el motivo (CLAUDE.md §8).
 */
object CajaPax {

    /** Deja el número listo para darle buscar. null = listo; si no, el motivo (PaxBluebird.NO_ACEPTO, NO_QUEDO o SIN_GUIONES). */
    fun poner(caja: AccessibilityNodeInfo, digitos: String): String? {
        if (!caja.isFocused && !caja.performAction(AccessibilityNodeInfo.ACTION_FOCUS)) {
            caja.performAction(AccessibilityNodeInfo.ACTION_CLICK)
        }
        for (t in PaxBluebird.aEscribir(caja.text?.toString(), digitos)) {
            if (!escribir(caja, t)) return PaxBluebird.NO_ACEPTO
        }
        if (!PaxBluebird.quedoEntero(ahora(caja), digitos)) {
            escribir(caja, digitos)
            if (!PaxBluebird.quedoEntero(ahora(caja), digitos)) return PaxBluebird.NO_QUEDO
        }
        val conGuiones = PaxBluebird.enLaCaja(digitos) ?: return null
        if (PaxBluebird.conGuiones(ahora(caja), digitos)) return null
        escribir(caja, conGuiones)
        return if (PaxBluebird.conGuiones(ahora(caja), digitos)) null else PaxBluebird.SIN_GUIONES
    }

    private fun escribir(caja: AccessibilityNodeInfo, texto: String): Boolean {
        val args = Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, texto) }
        return caja.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
    }

    /** Lo que tiene la caja ahora: se le vuelve a pedir a la app (el nodo es de antes de escribir). */
    private fun ahora(caja: AccessibilityNodeInfo): String? {
        caja.refresh()
        return caja.text?.toString()
    }
}
