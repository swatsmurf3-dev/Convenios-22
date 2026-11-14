// ─────────────────────────────────────────────────────────────────────
// maestro-real.mjs — el prompt maestro del cobro (v510) con el modelo REAL.
//
// Pasa una jornada de clientes inventados, uno tras otro, por el handler de
// armar-prompt.mjs en modo final (el mismo código de producción: arma, genera,
// revisa y corrige) y manda las llamadas a Gemini por el gemini-proxy de
// producción (no hay llave aquí). La memoria que escribe cada respuesta pasa al
// siguiente cliente, como en la app: así se mide la VARIEDAD ENTRE CLIENTES
// (los planes y las primeras frases) además de lo que pide el prompt.
//
// FUERA DEL CI a propósito: necesita red y gasta cuota (~1–3 llamadas por caso).
//
// Uso: node herramientas/maestro-real.mjs [salida.json] [--solo <texto>] [--vueltas <n>] [--openai <modelo>]
//      --vueltas 2          la jornada dos veces seguidas (32 mensajes): más planes
//      --openai <modelo>    v511: escribe OpenAI con ese modelo (el nombre, de
//                           herramientas/openai-modelos.mjs); Gemini de respaldo.
//                           La llave: OPENAI_API_KEY, o la que guarda el entorno
//                           para api.openai.com (nunca escrita aquí).
// Los clientes y las cifras son inventados (CLAUDE.md: nunca datos reales aquí).
// ─────────────────────────────────────────────────────────────────────
import { writeFileSync } from 'node:fs';

process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'por-el-proxy';
const iOpenAI = process.argv.indexOf('--openai');
if (iOpenAI > 0) {
  Object.assign(process.env, { CONVAU_MODELO: 'openai', CONVAU_OPENAI_MODELO: process.argv[iOpenAI + 1] || '' });
  process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY || 'la-pone-el-entorno';
}
delete process.env.CONVAU_MAESTRO;
delete process.env.CONVAU_PROMPT_V3;
const { handler } = await import('../netlify/functions/armar-prompt.mjs');

const PROXY = 'https://magenta-chaja-f4a2b0.netlify.app/.netlify/functions/gemini-proxy';
const fetchReal = globalThis.fetch;
// Lo que marcó la revisión en cada vuelta de corrección (sale en el pedido al modelo).
let rondas = [];
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (!u.startsWith('https://generativelanguage.googleapis.com/')) return fetchReal(url, init);
  const modelo = decodeURIComponent((u.match(/models\/([^:]+):/) || [])[1] || '');
  const cuerpo = { modelo, ...JSON.parse(init.body) };
  try {
    // (En la ficha la corrección va al final del prompt de sistema.)
    const si = cuerpo.systemInstruction || cuerpo.system_instruction || {};
    const partes = [...(cuerpo.contents || []), si].flatMap(c => (c.parts || []).map(p => String(p.text || '')));
    const ult = partes.find(x => /Tu intento (?:fue este|anterior volvió a fallar)/.test(x)) || '';
    const i = ult.search(/Tu intento (?:fue este|anterior volvió a fallar)/);
    if (i > 0) rondas.push(ult.slice(Math.max(0, i - 420), i).replace(/\s+/g, ' ').trim());
  } catch (e) { /* solo diagnóstico */ }
  return fetchReal(PROXY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal: init.signal });
};

const GESTOR = { nombre: 'Angel Ubaldo', telControlaMx: '834 123 4567', telGestor: '834 160 0611', zona: 'America/Monterrey' };
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor',
  cifra: 'requerido', contexto: '', oferta: '', telContacto: '', lineas: '', montoManual: '', atraso: '', pagoSugerido: '',
  refTel: '', refNombre: '', refContexto: '' };
const CAMP = total => `Regularizacion Legendaria · Total $${total.toLocaleString('en-US')} · Inicial $${total.toLocaleString('en-US')} · 0 semanas`;

// [nombre del caso, cliente inventado, día de pago, hoja (lo que cambia), hora en Monterrey]
const JORNADA = [
  ['campaña · menos que el requerido', 'LAURA BEATRIZ GOMEZ SALINAS', 'Miércoles', { montoManual: '1622', pagoSugerido: '1976', atraso: '20', oferta: CAMP(1390) }, 10],
  ['sin campaña · requerido', 'RAMON ALBERTO CRUZ PEÑA', 'Jueves', { montoManual: '1200', pagoSugerido: '1705', atraso: '16' }, 10],
  ['campaña · poquito más', 'KARLA IVONNE RIOS TAPIA', 'Viernes', { montoManual: '382', pagoSugerido: '557', atraso: '18', oferta: CAMP(399) }, 11],
  ['no sé si ya pagó', 'NORMA ALICIA VEGA RUIZ', 'Sábado', { etapa: 'seguimiento', montoManual: '687', pagoSugerido: '998' }, 11],
  ['campaña · alta · detallado', 'EFRAIN SOLIS MORENO', 'Lunes', { montoManual: '1693', pagoSugerido: '2033', atraso: '35', oferta: CAMP(1367), tono: 'alta', extension: 'detallado' }, 12],
  ['sin campaña · suave · corto', 'GILBERTO ZAMORA LEAL', 'Martes', { montoManual: '617', pagoSugerido: '755', atraso: '9', tono: 'suave', extension: 'corto' }, 12],
  ['sugerido (chip)', 'YOLANDA PATRICIA OLVERA', 'Miércoles', { cifra: 'sugerido', montoManual: '1304', pagoSugerido: '1903', atraso: '19' }, 13],
  ['campaña · sin sugerido', 'HECTOR MANUEL IBARRA', 'Jueves', { montoManual: '966', atraso: '24', oferta: CAMP(790) }, 13],
  ['abono parcial', 'DULCE MARIA CANTU REYES', 'Viernes', { montoManual: '2404', pagoSugerido: '3459', atraso: '40', solucion: 'abono' }, 16],
  ['no quiere visitas', 'FERNANDO JOSE SALAZAR', 'Sábado', { montoManual: '1083', pagoSugerido: '1593', atraso: '21', contexto: 'no quiere que pase a su casa' }, 16],
  ['campaña · noche', 'ANA ROSA MEDINA PEREZ', 'Lunes', { montoManual: '1304', pagoSugerido: '1903', atraso: '19', oferta: CAMP(1483) }, 20],
  ['sin campaña · noche · detallado', 'CARLOS TOMAS REYNA', 'Martes', { montoManual: '1693', pagoSugerido: '2033', atraso: '35', extension: 'detallado' }, 20],
  ['nota · cuándo pasa', 'BEATRIZ ADRIANA GALVAN', 'Miércoles', { montoManual: '557', pagoSugerido: '732', atraso: '14', contexto: 'el viernes ando por su colonia' }, 15],
  ['campaña · suave', 'MIGUEL ALFONSO ROJAS', 'Jueves', { montoManual: '3041', pagoSugerido: '3911', atraso: '27', oferta: CAMP(2662), tono: 'suave' }, 15],
  ['no sé si ya pagó · alta', 'VIOLETA YASMIN CORONA', 'Viernes', { etapa: 'seguimiento', montoManual: '1150', pagoSugerido: '1346', tono: 'alta' }, 17],
  ['sin campaña · media', 'JAIME GABRIEL ALFARO', 'Sábado', { montoManual: '687', pagoSugerido: '998', atraso: '20' }, 17],
];

const iSolo = process.argv.indexOf('--solo');
const SOLO = iSolo > 0 ? process.argv[iSolo + 1] : '';
const iV = process.argv.indexOf('--vueltas');
const VUELTAS = iV > 0 ? Math.max(1, Number(process.argv[iV + 1]) || 1) : 1;
const hoyBase = Date.parse('2026-11-13T06:00:00Z');   // viernes 13 de noviembre, 00:00 en Monterrey (UTC−6)

function crudoDe(i, caso, memoria) {
  const [, nombre, diaPago, hoja, hora] = caso;
  const ahora = hoyBase + hora * 3600e3 + (i % 50) * 60e3;
  const fecha = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Monterrey' }).format(new Date(ahora));
  const cliente = { nombre, numCliente: '01-01-0' + String(9000 + i).padStart(4, '0') + '-' + String(1000000 + i * 7919), diaPago,
    cuotaSemanal: 300, numeroPagos: 52, pagosRealizados: 10, tipo: '', fechaInicio: '2026-01-05', calidadPagoManual: 'buena',
    telefono: '83455' + String(10000 + i).padStart(5, '0'), pagoFecha: fecha };
  return { v: 1, tipo: 'cobranza', cliente, clave: 'k' + i, hoja: { ...HOJA, ...hoja }, gestor: { ...GESTOR, ahora }, memoria, compromisos: {} };
}

async function correr(i, caso, memoria) {
  rondas = [];
  const crudo = crudoDe(i, caso, memoria);
  const realDate = Date;
  const t0 = realDate.now();
  const fijo = crudo.gestor.ahora;
  globalThis.Date = class extends realDate { constructor(...a) { super(...(a.length ? a : [fijo + (realDate.now() - t0)])); } static now() { return fijo + (realDate.now() - t0); } };
  let r;
  try {
    r = JSON.parse((await handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, final: true }) })).body);
  } finally { globalThis.Date = realDate; }
  const f = r.final || {};
  return {
    caso: caso[0], forma: r.gestor && r.gestor.forma, plan: r.gestor && r.gestor.plan, modelo: r.modelo,
    texto: f.texto || r.texto || '', primero: f.textoPrimero || '', ok: !!(f.revision && f.revision.ok),
    criticos: f.revision ? f.revision.criticos.map(x => x.id + ': ' + x.detalle) : [r.error && r.error.message || r.aviso || 'sin revisión'],
    avisos: f.revision ? f.revision.avisos.map(x => x.id + ': ' + x.detalle) : [],
    vueltas: f.seRepitio ? (f.mejoro ? 'corregido' : 'marcado') : 'limpio', ms: f.tiempos ? f.tiempos.totalMs : 0,
    banco: r.modelo === 'banco' || /banco/.test(String(r.modelo || '')), maestroAviso: r.maestroAviso || '',
    rondas: [...rondas],
    memoriaEscrita: r.memoriaEscrita || {},
    tokens: (r.gemini && r.gemini.usageMetadata) || null, openaiFallo: /\nOPENAI\n  ([^\n]+)/.exec('\n' + String(r.diagnostico || ''))?.[1] || '',
  };
}

const casos = JORNADA.filter(c => !SOLO || c[0].includes(SOLO));
const memoria = {};
const res = [];
for (let v = 0; v < VUELTAS; v++) {
  for (const [j, caso] of casos.entries()) {
    const i = v * casos.length + j;
    let x;
    for (let intento = 0; intento < 2; intento++) {
      try { x = await correr(i, caso, { ...memoria }); if (x.texto) break; } catch (e) { x = { caso: caso[0], error: String(e && e.message || e) }; }
    }
    res.push(x);
    for (const [k, val] of Object.entries((x && x.memoriaEscrita) || {})) { if (val == null) delete memoria[k]; else memoria[k] = val; }
    const plano = String(x && x.texto || '').replace(/\*/g, '');
    console.log(`\n── ${i + 1}. ${caso[0]} · ${x.forma || '?'} ${x.plan || ''} · ${x.vueltas || ''} · ${x.ms || 0} ms · ${x.modelo || ''}${x.banco ? ' · BANCO' : ''}${x.maestroAviso ? ' · ' + x.maestroAviso : ''}${x.openaiFallo ? ' · OPENAI: ' + x.openaiFallo : ''}`);
    console.log(plano || x.error || '(sin texto)');
    if (x.criticos && !x.ok) console.log('  ⛔ ' + x.criticos.join(' | '));
    if (x.avisos && x.avisos.length) console.log('  ⚠️ ' + x.avisos.join(' | '));
    for (const r of x.rondas || []) console.log('  ↺ ' + r.slice(-300));
  }
}

const maestros = res.filter(x => x && x.forma === 'maestro');
const planes = new Set(maestros.map(x => x.plan));
const primeras = maestros.map(x => String(x.texto).replace(/\*/g, '').split('\n').map(l => l.trim()).find(Boolean) || '');
const aperturas = new Set(primeras.map(p => p.replace(/[\p{Extended_Pictographic}️]/gu, '').replace(/señor[a]?\w*\s+\S+(\s+\S+)?/gi, 'NOMBRE').slice(0, 40).trim()));
const ms = res.map(x => (x && x.ms) || 0).sort((a, b) => a - b);
for (const x of res) delete x.memoriaEscrita;
const salida = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'maestro-real.json';
writeFileSync(salida, JSON.stringify({ generado: new Date().toISOString(), casos: res }, null, 2));
const conTokens = res.filter(x => x && x.tokens && x.tokens.promptTokenCount);
if (iOpenAI > 0) console.log(`\n════ escribió OpenAI ${res.filter(x => x && /^openai:/.test(String(x.modelo || ''))).length} · Gemini de respaldo ${res.filter(x => x && x.openaiFallo).length}`
  + (conTokens.length ? ` · tokens de la 1ª vuelta, promedio: ${Math.round(conTokens.reduce((a, x) => a + x.tokens.promptTokenCount, 0) / conTokens.length)} de entrada y ${Math.round(conTokens.reduce((a, x) => a + (x.tokens.candidatesTokenCount || 0), 0) / conTokens.length)} de salida` : ''));
console.log(`\n════ ${res.length} mensajes · con el maestro ${maestros.length} · limpios ${maestros.filter(x => x.vueltas === 'limpio' && x.ok).length} · corregidos ${maestros.filter(x => x.vueltas === 'corregido').length} · marcados ${maestros.filter(x => !x.ok).length} · banco ${res.filter(x => x && x.banco).length}`);
console.log(`════ planes distintos ${planes.size} de ${maestros.length} · aperturas distintas ${aperturas.size} de ${maestros.length} · mediana ${ms[Math.floor(ms.length / 2)]} ms · máx ${ms[ms.length - 1]} ms ════`);
