package mx.controla.convau.fotos

import mx.controla.convau.AjustesNativos
import mx.controla.convau.MensajeNativo
import mx.controla.convau.ShellNav
import org.junit.Test

class MensajesFotos : MensajesCasos(false)

abstract class MensajesCasos(modoSol: Boolean) : Base(modoSol) {

    @Test fun pestanaMensajes() {
        foto(Montaje.raiz(abrirDesde { AjustesNativos.abrirLista(it, ShellNav.TAB_MENSAJES) }))
    }

    /** v436: con el Centro de envío a medias hoy (18 en la cola, 6 enviados). */
    @Test fun pestanaMensajesConAvance() {
        val claves = CarteraDePrueba.crudos.filter { it.second["tipo"] == "convenio" }.take(18).map { it.first }
        val json = "{\"orden\":[" + claves.joinToString(",") { "\"$it\"" } + "],\"enviados\":[" +
            claves.take(6).joinToString(",") { "\"$it\"" } + "],\"mensajes\":{}}"
        val clave = mx.controla.convau.CentroEnvio.claveAvance(System.currentTimeMillis())
        mx.controla.convau.PrefsNativas.escribir(clave, json)
        try {
            foto(Montaje.raiz(abrirDesde { AjustesNativos.abrirLista(it, ShellNav.TAB_MENSAJES) }))
        } finally {
            // Que no se cuele en las demás fotos (la de Mensajes sin avance).
            mx.controla.convau.PrefsNativas.escribir(clave, null)
        }
    }

    @Test fun hojaDeClienteVencido() {
        val (clave, _) = CarteraDePrueba.primero {
            it["tipo"] == "convenio" && (it["pagosRealizados"] as Long) < (it["numeroPagos"] as Long) - 6
        }
        foto(Montaje.raiz(abrirDesde { check(MensajeNativo.abrirCliente(it, clave)) { MensajeNativo.ultimoMotivo() } }))
    }

    /** v438: la hoja de un cliente, repintada con otro estado (el mismo camino que usa la app). */
    private fun hojaCon(cambios: (android.os.Bundle) -> Unit): android.app.Activity {
        val (clave, _) = CarteraDePrueba.primero {
            it["tipo"] == "convenio" && (it["pagosRealizados"] as Long) < (it["numeroPagos"] as Long) - 6
        }
        val act = abrirDesde { check(MensajeNativo.abrirCliente(it, clave)) { MensajeNativo.ultimoMotivo() } }
        val datos = android.os.Bundle(act.intent.extras ?: android.os.Bundle())
        cambios(datos)
        Montaje.llamar(act, "pintar", datos)
        return act
    }

    /** v438: el mensaje listo (la tarjeta, Enviar por WhatsApp, Copiar y Guardar). */
    @Test fun hojaConMensaje() {
        val act = hojaCon {
            it.putString(mx.controla.convau.MensajeSheet.EXTRA_TEXTO, "Buenas tardes, le escribe Angel de Controla Mx. " +
                "Hoy paso por su rumbo a recibirle su abono de la semana. ¿A qué hora le queda bien que pase?")
            it.putString(mx.controla.convau.MensajeSheet.EXTRA_ACCIONES, "{\"enviar\":true,\"guardar\":true}")
        }
        val raiz = Montaje.raiz(act)
        Reloj.asentar(raiz, 600)
        // Abajo, donde la app lleva al gestor cuando llega el mensaje.
        val tarjeta = act.findViewById<android.view.View>(mx.controla.convau.R.id.msResultadoCard)
        act.findViewById<androidx.core.widget.NestedScrollView>(mx.controla.convau.R.id.msScroll)
            ?.scrollTo(0, maxOf(0, (tarjeta.parent as android.view.View).top + tarjeta.top - 260))
        foto(raiz)
    }

    /** v438: generando (el botón en oro tenue con la barra dentro). */
    @Test fun hojaGenerando() {
        val act = hojaCon { it.putString(mx.controla.convau.MensajeSheet.EXTRA_ESTADO, "{\"generando\":true}") }
        bajarA(act, act.findViewById(mx.controla.convau.R.id.msBtnGenerar))
    }

    /** v438: un aviso de validación junto a su campo («Detalles a saber»). */
    @Test fun hojaConAviso() {
        val act = hojaCon {
            it.putString(mx.controla.convau.MensajeSheet.EXTRA_ESTADO,
                "{\"aviso\":\"Pega lo que contestó el cliente para escribir la respuesta.\"}")
        }
        bajarA(act, Montaje.leer(act, "avisoEnCampo") as? android.view.View ?: act.findViewById(mx.controla.convau.R.id.msEstado))
    }

    /** Baja la hoja hasta `vista` (como hace la app con smoothScrollTo) y toma la foto. */
    private fun bajarA(act: android.app.Activity, vista: android.view.View) {
        val raiz = Montaje.raiz(act)
        Reloj.asentar(raiz, 300)
        val y = Montaje.llamar(act, "topEn", vista) as Int
        act.findViewById<androidx.core.widget.NestedScrollView>(mx.controla.convau.R.id.msScroll)?.scrollTo(0, maxOf(0, y - 420))
        foto(raiz)
    }

    /** v446: «Cambiar» abierto (Gala.MENSAJE_CORTO): las opciones de antes, con Generar fijo abajo. */
    @Test fun hojaCambiar() {
        org.junit.Assume.assumeTrue("Gala.MENSAJE_CORTO apagado", mx.controla.convau.Gala.MENSAJE_CORTO)
        val act = hojaCon { }
        Montaje.llamar(act, "alternarOpciones")
        val raiz = Montaje.raiz(act)
        Reloj.asentar(raiz, 300)
        val fila = act.findViewById<android.view.View>(mx.controla.convau.R.id.msResumen)
        val y = Montaje.llamar(act, "topEn", fila) as Int
        act.findViewById<androidx.core.widget.NestedScrollView>(mx.controla.convau.R.id.msScroll)?.scrollTo(0, maxOf(0, y - 24))
        foto(raiz)
    }

    /** v450: la hoja rápida con la oferta recordada de hace 1 día (Gala.MENSAJE_RAPIDO). */
    @Test fun hojaRapidaConOferta() {
        org.junit.Assume.assumeTrue("Gala.MENSAJE_RAPIDO apagado", mx.controla.convau.Gala.MENSAJE_RAPIDO)
        val (clave, _) = CarteraDePrueba.primero {
            it["tipo"] == "convenio" && (it["pagosRealizados"] as Long) < (it["numeroPagos"] as Long) - 6
        }
        val ctx = mx.controla.convau.PrefsNativas.contexto() ?: error("sin contexto")
        mx.controla.convau.GalaEstado.anotarOferta(ctx, clave, "980")
        try {
            foto(Montaje.raiz(abrirDesde { check(MensajeNativo.abrirCliente(it, clave)) { MensajeNativo.ultimoMotivo() } }))
        } finally {
            mx.controla.convau.GalaEstado.anotarOferta(ctx, clave, "")
        }
    }

    /**
     * v451: abrir otra vez la hoja (Android reusa la pantalla, onNewIntent)
     * con «Cambiar» abierto la vez anterior: tiene que volver la hoja rápida.
     */
    @Test fun hojaReabierta() {
        org.junit.Assume.assumeTrue("Gala.MENSAJE_RAPIDO apagado", mx.controla.convau.Gala.MENSAJE_RAPIDO)
        val act = hojaCon { }
        Montaje.llamar(act, "alternarOpciones")
        Montaje.llamar(act, "onNewIntent", android.content.Intent(act.intent))
        foto(Montaje.raiz(act))
    }

    /** v453: el paso 2 (Cómo va) del paso a paso. */
    @Test fun pasoDos() {
        org.junit.Assume.assumeTrue("Gala.MENSAJE_PASOS apagado", mx.controla.convau.Gala.MENSAJE_PASOS)
        val act = hojaCon { }
        Montaje.llamar(act, "irAPaso", 2)
        foto(Montaje.raiz(act))
    }

    /** v453: el paso 3 (la oferta con solo el monto, recordada) del paso a paso. */
    @Test fun pasoTresConOferta() {
        org.junit.Assume.assumeTrue("Gala.MENSAJE_PASOS apagado", mx.controla.convau.Gala.MENSAJE_PASOS)
        val (clave, _) = CarteraDePrueba.primero {
            it["tipo"] == "convenio" && (it["pagosRealizados"] as Long) < (it["numeroPagos"] as Long) - 6
        }
        val ctx = mx.controla.convau.PrefsNativas.contexto() ?: error("sin contexto")
        mx.controla.convau.GalaEstado.anotarOferta(ctx, clave, "1955")
        try {
            val act = hojaCon { }
            Montaje.llamar(act, "irAPaso", 3)
            foto(Montaje.raiz(act))
        } finally {
            mx.controla.convau.GalaEstado.anotarOferta(ctx, clave, "")
        }
    }

    @Test fun numeroLibre() {
        foto(Montaje.raiz(abrirDesde { check(MensajeNativo.abrirLibre(it, "cobrar")) { MensajeNativo.ultimoMotivo() } }))
    }

    @Test fun asistenteDeRespuesta() {
        foto(Montaje.raiz(abrirDesde { check(MensajeNativo.abrirLibre(it, "responder")) { MensajeNativo.ultimoMotivo() } }))
    }
}
