// netlify/functions/aviso-prueba.mjs
//
// ─────────────────────────────────────────────────────────────────
// QUÉ ES ESTO
// ─────────────────────────────────────────────────────────────────
// El botón de "probar" del aviso por WhatsApp. Se abre desde el
// navegador del teléfono y manda el aviso al instante, sin esperar al
// cron de mañana.
//
// POR QUÉ EXISTE COMO FUNCIÓN APARTE
// Las funciones programadas de Netlify NO se pueden invocar por URL:
// solo corren en su horario, o a mano desde el panel de Netlify. Sin
// este endpoint, comprobar un cambio significaría esperar a la mañana
// siguiente — y si falla, otra mañana más.
//
// Además queda como diagnóstico permanente: el día que el aviso no
// llegue, esto separa en un toque las dos causas posibles. Si la
// prueba llega, el problema es el cron; si no llega, es CallMeBot o
// las variables de entorno.
//
// ─────────────────────────────────────────────────────────────────
// CÓMO USARLO
// ─────────────────────────────────────────────────────────────────
//   https://magenta-chaja-f4a2b0.netlify.app/.netlify/functions/aviso-prueba?token=EL_TOKEN
//
// Guárdalo como marcador en el teléfono.
//
// ─────────────────────────────────────────────────────────────────
// POR QUÉ LLEVA TOKEN
// ─────────────────────────────────────────────────────────────────
// Una URL pública que manda WhatsApps a tu teléfono es una URL con la
// que cualquiera que la descubra puede llenarte el chat — y CallMeBot
// no distingue quién la llamó. El token no protege ningún dato (el
// aviso no lleva ninguno): protege tu tranquilidad y tu cuota.
//
// Variable de entorno en Netlify:
//   AVISO_TOKEN   (invéntalo largo, tipo contraseña; no lo reutilices)
//
// Si AVISO_TOKEN no está configurado, la función se NIEGA a mandar
// nada. Fallar cerrado y no abierto: un despiste de configuración no
// debe dejar el endpoint abierto al mundo.

import { destinosConfigurados, enviarUno, hoyMexico } from '../lib/callmebot.mjs';
import { pendientesDeHoyDe, conveniosDeHoyDe, diagnosticoConvenios } from '../lib/firebase-lectura.mjs';
import { componer } from '../lib/texto-aviso.mjs';

export const handler = async (event) => {
  const json = (status, cuerpo) => ({
    statusCode: status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(cuerpo, null, 2),
  });

  const esperado = String(process.env.AVISO_TOKEN || '').trim();
  if (!esperado) {
    return json(500, {
      ok: false,
      error: 'Falta AVISO_TOKEN en las variables de entorno de Netlify. Sin eso no se manda nada.',
    });
  }

  const recibido = String((event.queryStringParameters || {}).token || '').trim();
  if (recibido !== esperado) {
    return json(401, { ok: false, error: 'Token incorrecto.' });
  }

  const destinos = destinosConfigurados();
  if (!destinos.length) {
    return json(500, {
      ok: false,
      error: 'No hay destinos configurados. Hace falta al menos un par CMB_<GESTOR>_PHONE + CMB_<GESTOR>_KEY en las variables de entorno de Netlify (la lista de gestores está en netlify/lib/callmebot.mjs).',
    });
  }

  // Manda EXACTAMENTE el mismo contenido que el aviso de la mañana,
  // solo marcado como prueba. Un ensayo con texto falso no probaría lo
  // que de verdad puede fallar: la lectura de Firebase, el cruce con la
  // ficha del cliente y el largo del mensaje en un día cargado.
  const hoy = hoyMexico();
  const resultados = [];
  for (const d of destinos) {
    const pendientes = await pendientesDeHoyDe(d.nombre, hoy);
    const convenios = await conveniosDeHoyDe(d.nombre, hoy);
    // La prueba manda TODOS los de hoy, avisados o no: sirve para ver
    // el mensaje completo cuando quieras, no para simular el cron.
    const msg = componer({ pendientes, convenios, hoy, gestor: d.nombre, prefijo: ' (prueba)' });
    const texto = msg.texto;
    const r = await enviarUno(d, texto);
    resultados.push({
      ...r,
      leidos: pendientes === null ? 'no se pudo leer Firebase' : pendientes.length,
      conveniosHoy: convenios === null ? 'no se pudo leer' : convenios.length,
      conveniosEnMensaje: msg.conveniosIncluidos.length,
      // Solo cuando sale vacío: si hay convenios, el detalle sobra y
      // alarga la respuesta sin aportar nada.
      diagnostico: (convenios && convenios.length) ? undefined
        : await diagnosticoConvenios(d.nombre, hoy),
      // Cuántos mandaría el aviso automático AHORA MISMO. Si sale 0 es
      // que ya se avisaron todos hoy, no que algo esté roto.
      pendientesDeAvisar: pendientes === null ? null
        : pendientes.filter(c => String(c.avisadoWa || '') !== hoy).length,
      largoTexto: texto.length,
    });
  }

  // La prueba NO marca nada como avisado. Si marcara, probar el mensaje
  // suprimiría el aviso automático de ese día — y descubrirías el
  // efecto justo el día que dependieras de él.

  const enviados = resultados.filter(r => r.ok).length;
  return json(enviados === resultados.length ? 200 : 502, {
    ok: enviados === resultados.length,
    enviados,
    total: resultados.length,
    hoy,
    resultados,
  });
};
