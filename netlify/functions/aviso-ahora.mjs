// netlify/functions/aviso-ahora.mjs
//
// ─────────────────────────────────────────────────────────────────
// QUÉ ES ESTO
// ─────────────────────────────────────────────────────────────────
// El timbre. La app lo llama al guardar un compromiso con fecha de hoy,
// para que el aviso llegue en segundos en vez de esperar al siguiente
// pase del reloj.
//
// Hace EXACTAMENTE lo mismo que aviso-pendientes, y a propósito no
// reimplementa nada: los dos llaman a repartirAvisos(). Dos copias de
// "a quién avisar y cuándo" se desincronizarían el día que cambie la
// regla, y esa regla ya vive repartida entre el teléfono y el servidor;
// no hacen falta tres.
//
// ─────────────────────────────────────────────────────────────────
// POR QUÉ NO LLEVA TOKEN, cuando aviso-prueba sí
// ─────────────────────────────────────────────────────────────────
// Porque no hay nada que proteger. Este endpoint no recibe datos, no
// devuelve datos y no acepta parámetros: mira Firebase y manda solo si
// hay algo que todavía no se avisó hoy. Llamarlo mil veces seguidas
// produce, como mucho, un mensaje — el mismo que iba a llegar de todos
// modos quince minutos después.
//
// aviso-prueba sí lleva token porque ese SÍ manda siempre, avisado o
// no: sin token, cualquiera que descubriera la URL podría llenarte el
// WhatsApp.
//
// La otra razón es práctica: un token aquí tendría que viajar dentro
// del APK, que es un .zip que cualquiera abre. Sería la ilusión de un
// secreto, no un secreto — el problema que la key de Gemini todavía
// arrastra y que no vale la pena repetir por algo que no lo necesita.

import { repartirAvisos } from '../lib/repartir.mjs';

export const handler = async (event) => {
  const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
  // El APK sirve su contenido desde https://localhost, un origen
  // distinto del sitio. Sin responder al preflight, el POST real nunca
  // llega a salir — mismo motivo que en gemini-proxy.
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS };

  const r = await repartirAvisos('timbre');

  return {
    statusCode: 200,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(r),
  };
};
