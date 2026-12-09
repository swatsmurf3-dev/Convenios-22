// openai.mjs — v511 · OpenAI escribe el cobro del prompt maestro (netlify/lib/openai.mjs).
//
// Angel, 14-nov: «Actualmente pagué una API de OpenAI, estoy haciendo pruebas
// para afinar los mensajes». Solo cambia quién escribe; esto comprueba, con
// OpenAI y Gemini simulados (sin red ni llave):
//
// A · lo que se le manda: la URL, la llave en Authorization, el modelo de
//     CONVAU_OPENAI_MODELO, el prompt maestro como sistema y los DATOS como
//     usuario, sin temperature; reasoning_effort solo si se pidió.
// B · cómo se lee: el texto, «cortado» por largo, la negativa, el error HTTP
//     (también una página HTML) y los tokens.
// C · el recorrido por armar-prompt: el texto de OpenAI pasa la limpieza y la
//     revisión de siempre y la memoria guarda el plan; la corrección también
//     va a OpenAI; si OpenAI falla (429, HTML, tiempo, vacía), escribe Gemini
//     y el diagnóstico lo dice; lo que no es el prompt maestro (el motor de la
//     v509) sigue con Gemini.
// D · el interruptor: sin CONVAU_MODELO=openai, sin la llave o sin el modelo,
//     nada va a OpenAI; con CONVAU_OPENAI_SOLO, solo los gestores de la lista
//     (los demás, Gemini, con su línea en el diagnóstico); netlify.toml incluye el módulo; ninguna llave en el
//     repo.
//
// Uso: node herramientas/openai.mjs   (sale con 1 si algo falla)

import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const de = r => pathToFileURL(join(RAIZ, r)).href;
process.env.GEMINI_API_KEY = 'prueba-sin-red';
delete process.env.CONVAU_PROMPT_V3; delete process.env.CONVAU_MAESTRO;
// v554 · El motor tiene su prueba (motor-casos.mjs): aquí se prueba la v531, viva con el interruptor apagado.
process.env.CONVAU_MOTOR = 'apagado';
const LLAVE = 'prueba-no-es-una-llave';
const prender = (extra = {}) => Object.assign(process.env, { CONVAU_MODELO: 'openai', OPENAI_API_KEY: LLAVE, CONVAU_OPENAI_MODELO: 'modelo-de-prueba' }, extra);
const apagar = () => { for (const k of ['CONVAU_MODELO', 'OPENAI_API_KEY', 'CONVAU_OPENAI_MODELO', 'CONVAU_OPENAI_ESFUERZO', 'CONVAU_OPENAI_SOLO']) delete process.env[k]; };
apagar();

const O = await import(de('netlify/lib/openai.mjs'));
const AP = await import(de('netlify/functions/armar-prompt.mjs'));

let comprobaciones = 0, problemas = 0;
function ok(cond, txt, detalle = '') {
  comprobaciones++;
  if (cond) console.log('  ✓ ' + txt);
  else { problemas++; console.log('  ✗ ' + txt + (detalle ? ' · ' + String(detalle).slice(0, 700) : '')); }
}

// ── Los datos: inventados (CLAUDE.md: nunca datos reales aquí) ─────────
const aLas = (fecha, hora) => Date.parse(fecha + 'T00:00:00-06:00') + Math.round(hora * 3600e3);
const VIE = '2026-11-13';
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor',
  cifra: 'requerido', contexto: '', oferta: '', telContacto: '', lineas: '', montoManual: '1200', atraso: '16', pagoSugerido: '1705',
  refTel: '', refNombre: '', refContexto: '' };
const crudoDe = (hoja = {}, num = 1, nombreGestor = 'Angel Ubaldo') => ({ v: 1, tipo: 'cobranza', clave: '-KOA' + num,
  cliente: { nombre: 'RAMON ALBERTO CRUZ PEÑA', numCliente: '01-01-09001-100' + String(7900 + num), diaPago: 'Jueves', cuotaSemanal: 300, numeroPagos: 52,
    pagosRealizados: 10, tipo: '', fechaInicio: '2026-01-05', calidadPagoManual: 'buena', telefono: '83455' + String(10000 + num), pagoFecha: VIE },
  hoja: { ...HOJA, ...hoja }, gestor: { nombre: nombreGestor, zona: 'America/Monterrey', ahora: aLas(VIE, 10) }, memoria: {}, compromisos: {} });
const BIEN = '👋 Buen día, señor Alberto. Le saluda Angel Ubaldo, gestor de cobranza de Banco Azteca.\n\nLe escribo porque le doy seguimiento a su cuenta.\n\n'
  + '💰 Su pago requerido es de *$1,200*. Con su pago sugerido de *$1,705* dejaría cubierto también su siguiente pago semanal.\n\n'
  + '🏠 Paso yo a su domicilio por el abono. ¿Me confirma si hoy puede tener listo su pago de *$1,200* y a qué hora me puede recibir?\n\n🤝 Estoy para apoyarle en lo que necesite. Que tenga muy buen día.';
// v529 · El defecto que pide la corrección tiene que ser obligatorio (la hora ya no lo es): sin presentarse.
const SIN_HORA = BIEN.replace(' Le saluda Angel Ubaldo, gestor de cobranza de Banco Azteca.', '');
const DE_GEMINI = BIEN.replace('Le escribo porque le doy seguimiento a su cuenta.', 'Estuve revisando su cuenta.');

// ── Los modelos simulados ──────────────────────────────────────────────
const okRes = (j, status = 200) => ({ ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j) });
const deOpenAI = (texto, extra = {}) => ({ id: 'x', model: 'modelo-de-prueba', choices: [{ index: 0, message: { role: 'assistant', content: texto }, finish_reason: 'stop' }],
  usage: { prompt_tokens: 2400, completion_tokens: 180, total_tokens: 2580 }, ...extra });
const deGemini = texto => ({ candidates: [{ content: { parts: [{ text: texto }] }, finishReason: 'STOP' }], modelVersion: 'simulado' });
let pedidos = [];
function simular({ openai = [], gemini = [DE_GEMINI] } = {}) {
  pedidos = [];
  let nO = 0, nG = 0;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const body = JSON.parse(init.body || '{}');
    if (u.startsWith('https://api.openai.com/')) {
      pedidos.push({ a: 'openai', url: u, headers: init.headers || {}, body });
      const r = openai[Math.min(nO++, openai.length - 1)];
      if (typeof r === 'function') return r(init);
      return typeof r === 'string' ? okRes(deOpenAI(r)) : r;
    }
    pedidos.push({ a: 'gemini', url: u, body });
    return okRes(deGemini(gemini[Math.min(nG++, gemini.length - 1)]));
  };
}
const DateReal = Date;
async function final(crudo) {
  const t0 = DateReal.now(), base = crudo.gestor.ahora;
  globalThis.Date = class extends DateReal { constructor(...a) { super(...(a.length ? a : [base + (DateReal.now() - t0)])); } static now() { return base + (DateReal.now() - t0); } };
  try { return JSON.parse((await AP.handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, final: true }) })).body); }
  finally { globalThis.Date = DateReal; }
}
const aOpenAI = () => pedidos.filter(p => p.a === 'openai');
const aGemini = () => pedidos.filter(p => p.a === 'gemini');

// ── A · lo que se le manda ─────────────────────────────────────────────
console.log('\nA · lo que se le manda a OpenAI');
prender();
simular({ openai: [BIEN] });
const r1 = await final(crudoDe());
const p1 = aOpenAI()[0] || { body: {}, headers: {} };
ok(aOpenAI().length === 1 && !aGemini().length && p1.url === 'https://api.openai.com/v1/chat/completions',
   'el cobro del prompt maestro va a OpenAI (chat/completions) y no a Gemini', JSON.stringify(pedidos.map(p => p.a + ' ' + p.url)));
ok(p1.headers.Authorization === 'Bearer ' + LLAVE && p1.body.model === 'modelo-de-prueba', 'con la llave de OPENAI_API_KEY y el modelo de CONVAU_OPENAI_MODELO');
const msgs = p1.body.messages || [];
ok(msgs.length === 2 && msgs[0].role === 'system' && /PIENSA ANTES DE ESCRIBIR/.test(msgs[0].content) && msgs[1].role === 'user' && /^DATOS$/m.test(msgs[1].content) && /^PLAN$/m.test(msgs[1].content),
   'el prompt maestro como sistema, y los DATOS y el PLAN como usuario', JSON.stringify(msgs.map(m => m.role + ': ' + String(m.content).slice(0, 60))));
ok(p1.body.store === false, 'store: false: OpenAI no guarda la conversación (lleva datos de clientes)');
ok(p1.body.max_completion_tokens === O.MAX_TOKENS_OPENAI && !('temperature' in p1.body) && !('top_p' in p1.body) && !('reasoning_effort' in p1.body),
   'sin temperature ni top_p (los modelos que razonan los rechazan); sin reasoning_effort si no se pidió', JSON.stringify(Object.keys(p1.body)));
prender({ CONVAU_OPENAI_ESFUERZO: 'low' });
simular({ openai: [BIEN] });
await final(crudoDe({}, 2));
ok((aOpenAI()[0] || { body: {} }).body.reasoning_effort === 'low', 'con CONVAU_OPENAI_ESFUERZO, va como reasoning_effort');
delete process.env.CONVAU_OPENAI_ESFUERZO;

// ── B · cómo se lee ────────────────────────────────────────────────────
console.log('\nB · cómo se lee la respuesta');
const g1 = O.aFormaGemini(deOpenAI('Hola'), 'm');
ok(O.textoDeRespuesta(g1) === 'Hola' && g1.candidates[0].finishReason === 'STOP' && g1.usageMetadata.promptTokenCount === 2400 && g1.usageMetadata.candidatesTokenCount === 180
   && g1.modelVersion === 'openai:modelo-de-prueba', 'el texto, el fin y los tokens, con la forma de Gemini');
ok(O.aFormaGemini(deOpenAI('Hola', { choices: [{ message: { content: 'Hola' }, finish_reason: 'length' }] }), 'm').candidates[0].finishReason === 'MAX_TOKENS', 'cortado por largo: MAX_TOKENS (el teléfono lo marca como cortado)');
const neg = O.aFormaGemini({ choices: [{ message: { content: null, refusal: 'No puedo.' }, finish_reason: 'stop' }] }, 'm');
ok(O.textoDeRespuesta(neg) === '' && neg.candidates[0].finishReason === 'SAFETY' && O.motivoOpenAI({ json: neg }) === 'se negó a escribirlo', 'la negativa: sin texto y con su motivo');
ok(/^OpenAI: /.test(O.aFormaGemini({ error: { message: 'Incorrect API key', type: 'invalid_request_error' } }, 'm').error.message), 'el error del cuerpo, con «OpenAI:» delante');
ok(O.mensajesOpenAI('S', [{ parts: [{ text: 'a' }] }, { role: 'model', parts: [{ text: 'b' }] }]).map(m => m.role).join(',') === 'system,user,assistant'
   && O.mensajesOpenAI('', [{ parts: [{ text: 'a' }] }]).length === 1, 'los turnos: model → assistant; sin sistema, solo el usuario');

// ── C · el recorrido por armar-prompt ──────────────────────────────────
console.log('\nC · el recorrido por armar-prompt');
const f1 = r1.final || {};
ok(r1.modelo === 'openai:modelo-de-prueba' && f1.revision && f1.revision.ok && !f1.seRepitio && f1.texto && /Le escribo porque le doy seguimiento/.test(f1.texto),
   'el texto de OpenAI pasa la revisión de siempre y se entrega; el modelo dice openai:…', JSON.stringify({ modelo: r1.modelo, ok: f1.revision && f1.revision.ok, crit: f1.revision && f1.revision.criticos }));
const pm = (() => { try { return JSON.parse(r1.memoriaEscrita['iaVar:ficha']).pm; } catch (e) { return null; } })();
ok(Array.isArray(pm) && pm[0] === r1.gestor.plan, 'la memoria de todos guarda el plan, igual que con Gemini');
prender();
simular({ openai: [SIN_HORA, BIEN] });
const r2 = await final(crudoDe({}, 3));
ok(aOpenAI().length === 2 && !aGemini().length && /Tu intento fue este/.test(String((aOpenAI()[1].body.messages || [])[0] && aOpenAI()[1].body.messages[0].content))
   && r2.final && r2.final.revision && r2.final.revision.ok && r2.final.mejoro,
   'sin presentarse: la corrección también va a OpenAI, con su intento, y la segunda pasa', JSON.stringify(pedidos.map(p => p.a)));
for (const [nombre, respuesta, rx] of [
  ['sin saldo (429)', okRes({ error: { message: 'You exceeded your current quota', type: 'insufficient_quota' } }, 429), /HTTP 429: You exceeded your current quota/],
  ['una página HTML (502)', { ok: false, status: 502, json: async () => { throw new Error('no es JSON'); }, text: async () => '<html><body>Bad gateway</body></html>' }, /HTTP 502: Bad gateway/],
  ['vacía', okRes(deOpenAI('')), /contestó sin texto/],
  ['no contestó a tiempo', () => Promise.reject(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })), /no contestó a tiempo/],
]) {
  prender();
  simular({ openai: [respuesta] });
  const r = await final(crudoDe({}, 4));
  ok(aOpenAI().length === 1 && aGemini().length >= 1 && r.final && r.final.texto && /Estuve revisando su cuenta/.test(r.final.texto)
     && new RegExp('OPENAI\\n  .*' + rx.source + '.* · escribió Gemini').test(String(r.diagnostico || '')),
     `OpenAI ${nombre}: escribe Gemini y el diagnóstico dice por qué`, JSON.stringify({ pedidos: pedidos.map(p => p.a), diag: String(r.diagnostico || '').split('OPENAI')[1] }));
}
prender();
simular({ openai: [BIEN] });
await final(crudoDe({ oferta: 'Regularizacion Legendaria · Total $2,400 · Inicial $600 · 3 semanas' }, 5));
ok(!aOpenAI().length && aGemini().length >= 1, 'lo que no es el prompt maestro (aquí, una campaña en semanas: el motor de la v509) sigue con Gemini', JSON.stringify(pedidos.map(p => p.a)));

// ── D · el interruptor ─────────────────────────────────────────────────
console.log('\nD · el interruptor');
for (const [nombre, env, motivo] of [
  ['sin CONVAU_MODELO=openai', { CONVAU_MODELO: '' }, /CONVAU_MODELO no es openai/],
  ['sin la llave', { OPENAI_API_KEY: '' }, /falta OPENAI_API_KEY/],
  ['sin el modelo', { CONVAU_OPENAI_MODELO: '' }, /falta CONVAU_OPENAI_MODELO/],
]) {
  prender(env);
  simular({ openai: [BIEN] });
  const r = await final(crudoDe({}, 6));
  ok(!aOpenAI().length && aGemini().length >= 1 && r.final && r.final.texto && motivo.test(O.configOpenAI().motivo)
     && new RegExp('OPENAI\\n  apagado: ' + motivo.source + '.* · escribió Gemini').test(String(r.diagnostico || '')),
     `${nombre}: nada va a OpenAI; escribe Gemini y el diagnóstico dice qué falta`, JSON.stringify({ motivo: O.configOpenAI().motivo, diag: String(r.diagnostico || '').split('OPENAI')[1] }));
}
// CONVAU_OPENAI_SOLO: producción es una para todos y la llave es de Angel.
const P = (lista, nombre) => O.openaiParaGestor(nombre, { CONVAU_OPENAI_SOLO: lista });
ok(P('', 'Romero') && P('angel', 'Angel Ubaldo') && P('angel', 'ÁNGEL') && P('Angel, garcia', 'Pedro García') && P('angel ubaldo', 'Ubaldo Angel')
   && !P('angel', 'Romero') && !P('angel', 'Angelina Ruiz') && !P('angel', '') && !P('angel ubaldo', 'Angel Ruiz'),
   'CONVAU_OPENAI_SOLO: sin ella todos; con ella, el nombre trae sus palabras (sin acentos ni mayúsculas); sin nombre, no');
prender({ CONVAU_OPENAI_SOLO: 'angel' });
simular({ openai: [BIEN] });
const rA = await final(crudoDe({}, 7));
ok(aOpenAI().length === 1 && !aGemini().length && rA.final && rA.final.texto, 'CONVAU_OPENAI_SOLO=angel: el cobro de Angel va a OpenAI', JSON.stringify(pedidos.map(p => p.a)));
simular({ openai: [BIEN, SIN_HORA] });
const rR = await final(crudoDe({}, 8, 'Juan Romero'));
ok(!aOpenAI().length && aGemini().length >= 1 && rR.final && rR.final.texto && /OPENAI\n  no aplica a «Juan Romero» \(CONVAU_OPENAI_SOLO\) · escribió Gemini/.test(String(rR.diagnostico || '')),
   'CONVAU_OPENAI_SOLO=angel: el de otro gestor lo escribe Gemini y el diagnóstico lo dice', JSON.stringify({ pedidos: pedidos.map(p => p.a), diag: String(rR.diagnostico || '').split('OPENAI')[1] }));
simular({ openai: [BIEN], gemini: [SIN_HORA.replace('Le escribo porque le doy seguimiento a su cuenta.', 'Estuve revisando su cuenta.'), DE_GEMINI] });
await final(crudoDe({}, 9, 'Juan Romero'));
ok(!aOpenAI().length && aGemini().length >= 2, 'CONVAU_OPENAI_SOLO=angel: la corrección del de otro gestor también sigue con Gemini', JSON.stringify(pedidos.map(p => p.a)));
apagar();
simular({ openai: [BIEN] });
const rNada = await final(crudoDe({}, 10));
ok(!/OPENAI/.test(String(rNada.diagnostico || '')), 'sin ninguna variable de OpenAI, el diagnóstico no habla de OpenAI (nadie lo quiso prender)');
ok(O.USAR_OPENAI === true && O.configOpenAI({}).activo === false, 'sin variables, apagado (la v510 idéntica)');
const toml = readFileSync(join(RAIZ, 'netlify.toml'), 'utf8');
ok(/included_files\s*=\s*\[[^\]]*"netlify\/lib\/openai\.mjs"/.test(toml), 'netlify.toml incluye netlify/lib/openai.mjs');
let llaves = '';
try { llaves = execFileSync('git', ['-C', RAIZ, 'grep', '-nE', 'sk-(proj-)?[A-Za-z0-9_-]{20,}', '--', '.', ':!herramientas/openai.mjs'], { encoding: 'utf8' }); } catch (e) { llaves = ''; }
ok(!llaves.trim(), 'ninguna llave de OpenAI escrita en el repo (van en las variables de Netlify)', llaves.slice(0, 300));

console.log(`\n${comprobaciones} comprobaciones · ${problemas ? problemas + ' con problema' : 'todo bien'}`);
process.exit(problemas ? 1 : 0);
