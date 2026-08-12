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
//   https://jade-toffee-d2238c.netlify.app/.netlify/functions/aviso-prueba?token=EL_TOKEN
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

import { avisarATodos, destinosConfigurados, hoyMexico } from '../lib/callmebot.mjs';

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
      error: 'No hay destinos configurados. Falta CMB_ANGEL_PHONE y CMB_ANGEL_KEY (y los de García y Romero si aplica).',
    });
  }

  // Texto de prueba deliberadamente reconocible: si algún día llega uno
  // de estos sin que nadie lo haya pedido, se sabe de inmediato que
  // alguien tiene el token.
  const texto = `Convenios · prueba de aviso (${hoyMexico()}). `
    + 'Si lees esto, la cadena Netlify → CallMeBot → WhatsApp funciona.';

  const r = await avisarATodos(texto);

  return json(r.enviados === r.total ? 200 : 502, {
    ok: r.enviados === r.total,
    enviados: r.enviados,
    total: r.total,
    destinos: destinos.map(d => d.nombre),
    resultados: r.resultados,
  });
};
