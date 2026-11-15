// ═══════════════════════════════════════════════════════════════════════
// v511 · OPENAI ESCRIBE EL COBRO (Angel, 14-nov: «Actualmente pagué una API de
// OpenAI, estoy haciendo pruebas para afinar los mensajes»)
// ═══════════════════════════════════════════════════════════════════════
//
// Solo cambia QUIÉN escribe: el prompt maestro de la v510 (prompt-maestro.mjs),
// el plan que rota, la limpieza, la revisión, las correcciones y los bancos de
// respaldo siguen igual. armar-prompt.mjs (llamarRedaccion) manda aquí el
// cobro al deudor con el prompt maestro cuando esto está prendido; lo demás
// (recado, comprobante, «Saber qué pasó», la notificación, el motor de la v509)
// sigue con Gemini.
//
// Prendido = las TRES cosas, en las variables de entorno de Netlify:
//   OPENAI_API_KEY         la llave (secreta; nunca en el repo ni en el APK)
//   CONVAU_OPENAI_MODELO   el modelo, tal cual lo da el catálogo de la cuenta
//                          (CLAUDE.md §9: nunca de memoria; por eso no hay uno
//                          por omisión: sin él, Gemini)
//   CONVAU_MODELO=openai   el interruptor: quitarlo = Gemini, sin desplegar
// Opcional: CONVAU_OPENAI_ESFUERZO (reasoning_effort, en los modelos que
// razonan: con el de omisión pueden pasar de los 8.5 s de la función).
// Opcional: CONVAU_OPENAI_SOLO, los gestores que escriben con OpenAI, separados
// por comas («angel» o «angel, garcia»). Producción es una para todos y la
// llave es de Angel: sin esto, todos; con esto, solo los de la lista (el nombre
// del gestor contiene esas palabras, sin acentos ni mayúsculas). Los demás,
// Gemini, como en la v510.
//
// Si OpenAI falla (HTTP, sin saldo, tiempo, vacía), ese mensaje lo escribe
// Gemini con lo que quede del reloj (llamarRedaccion); si tampoco alcanza, el
// banco de respaldo, como siempre. El diagnóstico dice qué pasó.
//
// INTERRUPTOR DE CÓDIGO: USAR_OPENAI en false = la v510 idéntica, aunque las
// variables estén puestas.

export const USAR_OPENAI = true;
/** Lo que lleva el nombre del modelo en las respuestas y en el paquete de corrección. */
export const PREFIJO_OPENAI = 'openai:';
export const URL_OPENAI = 'https://api.openai.com/v1/chat/completions';
/** El mismo tope de salida que el prompt maestro tiene en Gemini (es3: 3000). */
export const MAX_TOKENS_OPENAI = 3000;

/** { activo, llave, modelo, esfuerzo, motivo } desde las variables de entorno. */
export function configOpenAI(env = process.env) {
  const llave = String((env && env.OPENAI_API_KEY) || '').trim();
  const modelo = String((env && env.CONVAU_OPENAI_MODELO) || '').trim();
  const esfuerzo = String((env && env.CONVAU_OPENAI_ESFUERZO) || '').trim();
  const pedido = String((env && env.CONVAU_MODELO) || '').trim().toLowerCase() === 'openai';
  const motivo = !USAR_OPENAI ? 'apagado en el código (USAR_OPENAI)'
    : !pedido ? 'CONVAU_MODELO no es openai'
    : !llave ? 'falta OPENAI_API_KEY en ' + (env && env.K_SERVICE ? 'Firebase (secretos de GitHub)' : 'Netlify')
    : !modelo ? 'falta CONVAU_OPENAI_MODELO en ' + (env && env.K_SERVICE ? 'Firebase (variables de GitHub)' : 'Netlify')
    : '';
  return { activo: !motivo, llave, modelo, esfuerzo, motivo };
}

const sinAcentos = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ\s]/g, ' ').trim();
/**
 * ¿Este gestor escribe con OpenAI? Sin CONVAU_OPENAI_SOLO, sí (todos). Con
 * ella, solo si su nombre trae todas las palabras de alguno de la lista. Sin
 * nombre y con lista, no: ante la duda, Gemini (la llave es de pago).
 */
export function openaiParaGestor(nombre, env = process.env) {
  const lista = String((env && env.CONVAU_OPENAI_SOLO) || '').split(',').map(sinAcentos).filter(Boolean);
  if (!lista.length) return true;
  const palabras = sinAcentos(nombre).split(/\s+/).filter(Boolean);
  return lista.some(x => x.split(/\s+/).every(w => palabras.includes(w)));
}

/**
 * ¿Hay alguna variable de OpenAI puesta en Netlify? Si hay alguna y aun así está
 * apagado, el diagnóstico dice qué falta (§8: sin silencios); si no hay
 * ninguna, nadie la quiso prender y no se dice nada.
 */
export function openaiAMedias(env = process.env) {
  return ['OPENAI_API_KEY', 'CONVAU_OPENAI_MODELO', 'CONVAU_OPENAI_SOLO'].some(k => String((env && env[k]) || '').trim())
    || String((env && env.CONVAU_MODELO) || '').trim() !== '';
}

/** Los contenidos de Gemini ({ role?, parts:[{text}] }) a los mensajes de OpenAI. */
export function mensajesOpenAI(sistema, contenidos) {
  const mensajes = [];
  if (sistema) mensajes.push({ role: 'system', content: String(sistema) });
  for (const c of Array.isArray(contenidos) ? contenidos : []) {
    const texto = ((c && c.parts) || []).map(p => String((p && p.text) || '')).join('\n');
    if (texto) mensajes.push({ role: c.role === 'model' ? 'assistant' : 'user', content: texto });
  }
  return mensajes;
}

const FIN = { stop: 'STOP', length: 'MAX_TOKENS', content_filter: 'SAFETY', tool_calls: 'STOP', function_call: 'STOP' };

/**
 * La respuesta de OpenAI con la forma de la de Gemini, para que todo lo de
 * armar-prompt (leer la vuelta, cortado por largo, la memoria) siga igual.
 */
export function aFormaGemini(j, modelo) {
  if (!j || typeof j !== 'object') return { error: { message: 'OpenAI no devolvió JSON.' } };
  if (j.error) return { error: { code: j.error.code || j.error.type || 0, message: 'OpenAI: ' + String(j.error.message || j.error.type || 'error') } };
  const ch = Array.isArray(j.choices) ? j.choices[0] : null;
  const msg = (ch && ch.message) || {};
  const texto = typeof msg.content === 'string' ? msg.content : '';
  const u = j.usage || {};
  return {
    candidates: [{ content: { role: 'model', parts: texto ? [{ text: texto }] : [] },
      finishReason: msg.refusal ? 'SAFETY' : (FIN[ch && ch.finish_reason] || 'STOP') }],
    usageMetadata: { promptTokenCount: Number(u.prompt_tokens) || 0, candidatesTokenCount: Number(u.completion_tokens) || 0, totalTokenCount: Number(u.total_tokens) || 0 },
    modelVersion: PREFIJO_OPENAI + String(j.model || modelo || ''),
  };
}

/** El texto de una respuesta con forma de Gemini ('' si no trae). */
export const textoDeRespuesta = json => {
  try { return ((json && json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts) || []).map(p => String(p.text || '')).join('').trim(); }
  catch (e) { return ''; }
};

/**
 * Llama a OpenAI una vez, con su propio reloj. Devuelve lo mismo que
 * llamarGemini de armar-prompt.mjs: { json (con forma de Gemini), modelo,
 * status, abortado? }. res.ok antes de leer el cuerpo (CLAUDE.md §9).
 */
export async function llamarOpenAI(sistema, contenidos, { llave, modelo, esfuerzo = '', relojMs = 6000 } = {}) {
  const nombre = PREFIJO_OPENAI + modelo;
  const ctrl = new AbortController();
  const reloj = setTimeout(() => ctrl.abort(), Math.max(1, relojMs));
  try {
    const res = await fetch(URL_OPENAI, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + llave },
      // Sin temperature ni top_p: los modelos que razonan los rechazan.
      // store: false: OpenAI no guarda la conversación (llevan datos de clientes).
      body: JSON.stringify({ model: modelo, messages: mensajesOpenAI(sistema, contenidos), max_completion_tokens: MAX_TOKENS_OPENAI, store: false,
        ...(esfuerzo ? { reasoning_effort: esfuerzo } : {}) }),
      signal: ctrl.signal,
    });
    const status = Number(res && res.status) || 0;
    if (!res || res.ok === false) {
      let cuerpo = '';
      try { cuerpo = typeof res.text === 'function' ? await res.text() : JSON.stringify(await res.json()); } catch (e) { cuerpo = ''; }
      clearTimeout(reloj);
      let j = null;
      try { j = JSON.parse(cuerpo); } catch (e) { j = null; }
      const mensaje = j && j.error && j.error.message ? String(j.error.message)
        : String(cuerpo || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'sin cuerpo';
      return { json: { error: { code: status, message: `OpenAI contestó HTTP ${status}: ${mensaje.slice(0, 160)}` } }, modelo: nombre, status };
    }
    const j = await res.json();
    clearTimeout(reloj);
    return { json: aFormaGemini(j, modelo), modelo: nombre, status };
  } catch (e) {
    clearTimeout(reloj);
    const abortado = !!(e && (e.name === 'AbortError' || /abort/i.test(String(e.message || ''))));
    return abortado
      ? { json: { error: { code: 504, message: `OpenAI tardó más de ${(relojMs / 1000).toFixed(1)} s en contestar.` } }, modelo: nombre, abortado: true }
      : { json: { error: { message: 'OpenAI: ' + String((e && e.message) || e) } }, modelo: nombre };
  }
}

/** Por qué no sirvió la respuesta de OpenAI, en una línea (para el diagnóstico). */
export function motivoOpenAI(r) {
  if (r && r.abortado) return 'no contestó a tiempo';
  const e = r && r.json && r.json.error;
  if (e) return String(e.message || 'error').slice(0, 160);
  const fin = r && r.json && r.json.candidates && r.json.candidates[0] && r.json.candidates[0].finishReason;
  return fin === 'SAFETY' ? 'se negó a escribirlo' : 'contestó sin texto';
}
