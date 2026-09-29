#!/usr/bin/env node
/**
 * EL RELOJ PROPIO DE armar-prompt.mjs (23-sep-2026, repuesto en la v411)
 * =====================================================================
 * Netlify corta una función sincrónica a los 10 s y, cuando lo hace, no
 * corre ningún catch: al teléfono le llega la página de error de Lambda.
 * Aquí se simula el fetch de Gemini y se comprueba:
 *
 *   1. Gemini no contesta           -> a los ~8,5 s, JSON con 504.
 *   2. Encabezados sí, cuerpo no    -> igual: el reloj cubre el cuerpo.
 *   3. Contesta rápido              -> nada cambia.
 *   4. Falla la red (sin abort)     -> conserva su mensaje, sin 504.
 */
process.env.GEMINI_API_KEY = 'clave-de-prueba';

const { handler } = await import('../netlify/functions/armar-prompt.mjs');

const CLIENTE = {
  nombre: 'ARACELI MARTINEZ SOLIS', numCliente: '01-01-07604-44859523',
  cuotaSemanal: 304, numeroPagos: 52, pagosRealizados: 9,
  fechaInicio: '2026-01-05', tipo: 'convenio', telefono: '8341600611',
  diaPago: 'Sábado', domicilio: 'C. 5 DE MAYO 214', zona: 'Centro',
};
const PETICION = {
  httpMethod: 'POST',
  body: JSON.stringify({
    tipo: 'cobranza', cliente: CLIENTE, memoria: {},
    opciones: { etapa: 'visita', tono: 'media', extension: 'corto',
                variante: 'ficha', nombreGestor: 'Angel Ubaldo', firmaTel: '8341600611' },
  }),
};

const hechos = [];
const fallos = [];
const comprueba = (que, ok, detalle) =>
  (ok ? hechos : fallos).push((ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '  — ' + detalle : ''));

const fetchReal = globalThis.fetch;
const errorDeAborto = () => Object.assign(new Error('This operation was aborted'), { name: 'AbortError' });

function fetchSimulado(cuerpoDe) {
  const llamadas = [];
  const f = (url, opciones) => {
    llamadas.push({ url, opciones });
    return cuerpoDe(opciones && opciones.signal);
  };
  f.llamadas = llamadas;
  return f;
}
const seAborta = (signal, rechaza) => {
  if (!signal) return;
  if (signal.aborted) rechaza(errorDeAborto());
  else signal.addEventListener('abort', () => rechaza(errorDeAborto()));
};

async function invoca(fetchFalso) {
  globalThis.fetch = fetchFalso;
  const t0 = Date.now();
  const r = await handler(PETICION);
  const ms = Date.now() - t0;
  let cuerpo = null;
  try { cuerpo = JSON.parse(r.body); } catch { /* abajo */ }
  return { r, cuerpo, ms };
}

const sinRespuesta = fetchSimulado(signal => new Promise((_, rechaza) => seAborta(signal, rechaza)));
const cuerpoAMedias = fetchSimulado(signal => Promise.resolve({
  status: 200,
  json: () => new Promise((_, rechaza) => seAborta(signal, rechaza)),
}));

const lanzar = (fetchFalso) => {
  globalThis.fetch = fetchFalso;
  const t0 = Date.now();
  return handler(PETICION).then(r => ({ r, ms: Date.now() - t0 }));
};
const [A, B] = await Promise.all([lanzar(sinRespuesta), lanzar(cuerpoAMedias)]);

for (const [nombre, X, sim] of [['sin respuesta', A, sinRespuesta], ['cuerpo a medias', B, cuerpoAMedias]]) {
  let cuerpo = null;
  try { cuerpo = JSON.parse(X.r.body); } catch { /* abajo */ }
  comprueba(`${nombre}: la función se rinde entre 8 y 9,5 s (tardó ${X.ms} ms)`,
    X.ms >= 8000 && X.ms <= 9500, X.ms + ' ms');
  comprueba(`${nombre}: contesta 200 con JSON, no una página de error`,
    X.r.statusCode === 200 && cuerpo !== null);
  comprueba(`${nombre}: gemini.error.code es 504`,
    cuerpo && cuerpo.gemini && cuerpo.gemini.error && cuerpo.gemini.error.code === 504,
    JSON.stringify(cuerpo && cuerpo.gemini));
  comprueba(`${nombre}: el mensaje habla de texto, no de imágenes`,
    cuerpo && /Toca Generar otra vez/.test(cuerpo.gemini.error.message) && !/imagen/i.test(cuerpo.gemini.error.message));
  comprueba(`${nombre}: los prompts viajan de vuelta`,
    cuerpo && typeof cuerpo.systemPrompt === 'string' && cuerpo.systemPrompt.length > 500
      && typeof cuerpo.userPrompt === 'string' && cuerpo.userPrompt.length > 20);
  comprueba(`${nombre}: el fetch recibió el signal del reloj`,
    sim.llamadas.length === 1 && !!(sim.llamadas[0].opciones && sim.llamadas[0].opciones.signal));
}

{
  const ok = { candidates: [{ content: { parts: [{ text: 'Buenas tardes.' }] } }] };
  const { cuerpo, ms, r } = await invoca(fetchSimulado(() => Promise.resolve({ status: 200, json: async () => ok })));
  comprueba(`rápido: contesta enseguida (${ms} ms)`, ms < 1500, ms + ' ms');
  comprueba('rápido: el JSON de Gemini pasa tal cual, sin error',
    r.statusCode === 200 && cuerpo && cuerpo.gemini && !cuerpo.gemini.error
      && cuerpo.gemini.candidates[0].content.parts[0].text === 'Buenas tardes.');
}

{
  const { cuerpo } = await invoca(fetchSimulado(() => Promise.reject(new TypeError('fetch failed'))));
  comprueba('red caída: conserva su mensaje, sin inventar un 504',
    cuerpo && cuerpo.gemini && cuerpo.gemini.error
      && /fetch failed/.test(cuerpo.gemini.error.message) && cuerpo.gemini.error.code === undefined,
    JSON.stringify(cuerpo && cuerpo.gemini));
}

globalThis.fetch = fetchReal;

console.log('');
console.log('  ── el reloj propio de armar-prompt ──');
for (const h of hechos) console.log(h);
for (const f of fallos) console.log(f);
console.log('');
console.log('════ comprobaciones: ' + (hechos.length + fallos.length) + ' · PROBLEMAS: ' + fallos.length + ' ════');
console.log('');
process.exit(fallos.length ? 1 : 0);
