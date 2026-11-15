// www/servidor-funciones.js · v526
//
// ─────────────────────────────────────────────────────────────────
// DÓNDE VIVEN LAS FUNCIONES DEL SERVIDOR
// ─────────────────────────────────────────────────────────────────
// Desde la v526, armar-prompt y gemini-proxy corren en Firebase
// (proyecto convenios-514814, Cloud Functions) y Netlify queda de RESPALDO:
// Netlify cobraba 15 créditos por despliegue y el plan gratis se acababa.
// El código de las funciones es el mismo en los dos (firebase/funciones/
// index.js solo traduce la petición).
//
// INTERRUPTOR DE EMERGENCIA (CLAUDE.md §3): USAR_FIREBASE. En false, todo
// va a Netlify como en la v525, sin intentar Firebase.
//
// EL RESPALDO SE USA SOLO CUANDO FIREBASE NO ESTÁ: la función no existe
// todavía (404: aún no se despliega), no deja entrar (401/403), no hay
// conexión con su dominio, o Google contesta sin que la función corra
// (502/503/504 sin el JSON de error de la función). Un error que SÍ viene
// de la función ({error:{…}}: la cuota de Gemini, una llave que falta) no
// se reintenta en Netlify: es el mismo código y diría lo mismo. Un tope
// vencido (AbortError) tampoco: ya no hay tiempo.
// v527: en Firebase no hay Gemini (Angel: solo OpenAI). Lo que necesita
// Gemini contesta su JSON con respaldo: 'netlify' (HTTP 503) y se repite en
// Netlify: es la función la que pide ir allá.
//
// Kotlin lleva lo mismo en ServidorFunciones.kt (nucleo, con JUnit);
// herramientas/servidor-funciones.mjs comprueba que dicen lo mismo.
//
// Módulo sin dependencias a propósito: lo importan ia-mensajes.js,
// ia-shared.js y centro-envio.js sin atar sus cadenas de carga.

export const USAR_FIREBASE = true;
export const SITIO_FIREBASE = 'https://us-central1-convenios-514814.cloudfunctions.net';
export const SITIO_NETLIFY = 'https://magenta-chaja-f4a2b0.netlify.app/.netlify/functions';
export const SITIO_FUNCIONES = USAR_FIREBASE ? SITIO_FIREBASE : SITIO_NETLIFY;

/** La misma función en Netlify, o null si la URL no es de Firebase (o el interruptor está apagado). */
export function urlDeRespaldo(url) {
  const u = String(url || '');
  if (!USAR_FIREBASE || !u.startsWith(SITIO_FIREBASE + '/')) return null;
  return SITIO_NETLIFY + u.slice(SITIO_FIREBASE.length);
}

/**
 * ¿Firebase no estaba? `status`: el HTTP (0 si no hubo respuesta); `error`: lo que lanzó
 * fetch (o null); `esJsonDeLaFuncion`: el cuerpo trae {error:…} o es JSON de la función.
 */
export function pasarAlRespaldo(status, error, esJsonDeLaFuncion, pideRespaldo) {
  if (error) return !(error && error.name === 'AbortError');
  if (pideRespaldo) return true;   // v527: la función lo pide (Firebase sin Gemini)
  if (status === 404 || status === 401 || status === 403) return true;
  if ((status === 502 || status === 503 || status === 504) && !esJsonDeLaFuncion) return true;
  return false;
}

/** Lo último que pasó, para el diagnóstico (nunca vacío). */
export const estadoServidor = { ultimo: 'sin llamadas todavía' };

/** ¿El cuerpo es JSON de la función, y pide el respaldo (v527)? */
async function leerCuerpo(res) {
  try {
    const t = await res.clone().text();
    const j = JSON.parse(t);
    const esJson = !!(j && typeof j === 'object');
    return { esJson, pide: esJson && j.respaldo === 'netlify' };
  } catch (e) { return { esJson: false, pide: false }; }
}

/**
 * fetch a una función del servidor: Firebase primero y, si Firebase no estaba
 * (pasarAlRespaldo), la misma petición a Netlify. Con cualquier otra URL es fetch tal cual.
 */
export async function fetchFunciones(url, opciones) {
  const respaldo = urlDeRespaldo(url);
  if (!respaldo) return fetch(url, opciones);
  let res = null, error = null;
  try { res = await fetch(url, opciones); } catch (e) { error = e; }
  const cuerpo = res ? await leerCuerpo(res) : { esJson: false, pide: false };
  const pasar = pasarAlRespaldo(res ? res.status : 0, error, cuerpo.esJson, cuerpo.pide);
  if (!pasar) {
    if (error) { estadoServidor.ultimo = 'Firebase · ' + (error.name || 'error'); throw error; }
    estadoServidor.ultimo = 'Firebase · HTTP ' + res.status;
    return res;
  }
  const motivo = error ? (error.name || 'sin conexión') : cuerpo.pide ? 'sin Gemini' : ('HTTP ' + res.status);
  estadoServidor.ultimo = 'Netlify (respaldo: Firebase ' + motivo + ')';
  console.warn('[servidor] Firebase no contestó (' + motivo + '); voy a Netlify:', respaldo);
  return fetch(respaldo, opciones);
}
