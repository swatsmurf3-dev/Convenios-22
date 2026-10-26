// ─────────────────────────────────────────────────────────────────────
// cobro-v464.mjs — v464: en el cobro con los ejemplos de Angel, su ejemplo
// del banco ya no sale cuando la IA sí escribió y lo que falló es de forma; y
// su día de pago es la razón para escribirle hoy. Sin red.
//
// Angel (8-oct): «Va» a dos recomendaciones:
//   1 · «Que nunca te llegue tu ejemplo tal cual»: en la v461, con el banco de
//       respaldo, el texto de la IA que no pasaba la revisión tras las vueltas
//       salía como su ejemplo del banco (2 de 64 en la prueba real: por el
//       largo y por «checar», «de inmediato»). Desde la v464 (REPARAR_ANGEL en
//       netlify/lib/prompt-gestor.mjs) el código arregla lo cosmético y, si
//       solo queda lo de forma, entrega el de la IA con un aviso; lo de fondo
//       sigue yendo al banco.
//   2 · «Su día de pago como razón para escribir hoy» (DIA_DE_PAGO_ANGEL).
// Esto comprueba:
//   A · repararTextoAngel: cada cambio seguro («checar» → «revisar»,
//       «indíqueme» → «dígame», «de inmediato» y «ahorita» fuera con la
//       mayúscula de la oración, diminutivos, «, por lo que» → «, así que»,
//       «hrs», «Andando», el saludo y la despedida de otra hora, la despedida
//       pegada, movida o que falta, la puntuación); nada dentro de lo que va
//       tal cual ni del nombre del cliente; un texto limpio queda igual
//   B · lo de forma y lo de fondo: en la revisión del prompt, `forma: true`
//       solo en el largo, el tono, sus palabras y «quedo pendiente»; la
//       revisión relajada deja pasar eso (y lo ya mandado y el calco) y sigue
//       tumbando lo de fondo (la cuenta o el monto de un cliente de los
//       ejemplos, una consecuencia sin autorizar, una palabra que no es del
//       español, lo que va tal cual)
//   C · repararAngelIA: lo arreglable pasa limpio; lo de forma pasa con un
//       aviso que dice qué quedó; lo de fondo no pasa; fuera de la forma de
//       Angel, nada
//   D · el handler (Gemini simulado, con el banco de respaldo): con lo de forma
//       en las tres vueltas sale el de la IA (arreglado o con aviso) y el
//       diagnóstico lo dice; con lo de fondo, el banco; con 429, el banco; sin
//       tiempo para la segunda vuelta, el arreglado
//   E · el día de pago en el prompt: la visita de hoy y «No sé si ya pagó» (hoy
//       o «fue el lunes»), con la revisión que lo exige; nada otro día en la
//       visita, de noche, con tu paso en otro día, sin día de pago ni en el
//       seguimiento; «Ya pasó su día de pago» ya no sale el mismo día
//   F · los interruptores: con CONVAU_REPARAR=apagado y CONVAU_DIAPAGO=apagado,
//       la v461 byte por byte (con la historia de git, sin --sin-historia) en
//       la matriz de prompts; con REPARAR apagado, el handler da el banco como
//       la v461
// y pruebas negativas que TIENEN que salir rojo: la v461 da el banco con lo de
// forma y no tiene el día de pago; sin la revisión relajada, el largo no pasa.
//
// Uso: node herramientas/cobro-v464.mjs [--sin-historia]   (sale con 1 si algo falla)
// ─────────────────────────────────────────────────────────────────────
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(AQUI), '..');
const de = (raiz, r) => pathToFileURL(join(raiz, r)).href;

// ── Los datos ─────────────────────────────────────────────────────────
// Jueves 8 de octubre de 2026 en Monterrey (UTC−6).
const aLas = (fecha, hora) => Date.parse(fecha + 'T00:00:00-06:00') + Math.round(hora * 3600e3);
const JUE = '2026-10-08';
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', presion: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor', cifra: 'requerido',
               escena: 'visita', resultado: 'hoy', contexto: '', oferta: '', telContacto: '', lineas: '', montoManual: '1250', atraso: '', pagoSugerido: '' };
const cliente = (diaPago, extra = {}) => ({ nombre: 'FRANCISCO JAVIER RAMIREZ LUNA', numCliente: '01-01-09300-1774740', cuotaSemanal: 1250, numeroPagos: 52,
                                            pagosRealizados: 9, tipo: '', fechaInicio: '2026-01-05', calidadPagoManual: 'buena', telefono: '8345550001', diaPago, ...extra });
const crudoDe = ({ cli = cliente('Jueves'), hoja = {}, ahora = aLas(JUE, 11), memoria = {} } = {}) =>
  ({ v: 1, tipo: 'cobranza', cliente: cli, clave: '-KV462', hoja: { ...HOJA, ...hoja, ...(hoja.tono ? { presion: hoja.tono } : {}) },
     gestor: { nombre: 'Angel Ubaldo', zona: 'America/Monterrey', ahora }, memoria, compromisos: {}, build: 'cobro-v464' });
// Con el reloj en `base` y corriendo (la franja sale de Date y el modo final
// mide sus 8,5 s con él, como en ejemplos-angel.mjs).
const DateReal = Date;
async function conReloj(base, fn) {
  const t0 = DateReal.now();
  globalThis.Date = class extends DateReal { constructor(...a) { super(...(a.length ? a : [base + (DateReal.now() - t0)])); } static now() { return base + (DateReal.now() - t0); } };
  try { return await fn(); } finally { globalThis.Date = DateReal; }
}

// La matriz de prompts (también en un proceso aparte, para los interruptores).
const MATRIZ = [];
for (const tono of ['suave', 'media', 'alta']) for (const [id, hoja, dia, hora] of [
  ['visita-hoy', {}, 'Jueves', 11], ['visita-otro', {}, 'Lunes', 11], ['nosabe-hoy', { etapa: 'seguimiento' }, 'Jueves', 11],
  ['nosabe-fue', { etapa: 'seguimiento' }, 'Lunes', 16], ['noche', {}, 'Jueves', 20], ['nota-viernes', { contexto: 'Paso el viernes en la tarde' }, 'Jueves', 11],
  ['corto', { extension: 'corto' }, 'Jueves', 16], ['detallado', { extension: 'detallado' }, 'Jueves', 16], ['sugerido', { cifra: 'sugerido', pagoSugerido: '600' }, 'Jueves', 11],
  ['telefono', { telContacto: '834 160 0611' }, 'Jueves', 11], ['sin-dia', {}, '', 11]]) MATRIZ.push({ id: id + '/' + tono, hoja: { ...hoja, tono }, dia, hora });

// v466 · PIDE_REQUERIDO del módulo que se cargó (en la v461 de la historia no
// existe: false). Arriba de --matriz y --handler, que corren antes que el resto.
let PR = false;
// v494 · SIN_PLAZO_V494 del módulo que se cargó: el modelo obediente pide su pago
// como petición («le pido de favor que hoy realice…»), no como pregunta.
let PZ = false;
async function cargar(raiz) {
  const P = await import(de(raiz, 'netlify/lib/prompt-gestor.mjs'));
  PR = !!P.PIDE_REQUERIDO;
  PZ = !!P.SIN_PLAZO_V494;
  return {
    P,
    G: await import(de(raiz, 'www/ia-guardrail.js')),
    AP: await import(de(raiz, 'netlify/functions/armar-prompt.mjs')),
  };
}
async function soloPrompt(AP, crudo) {
  const r = await conReloj(crudo.gestor.ahora, () => AP.handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, solo_prompt: true }) }));
  return JSON.parse(r.body);
}

if (process.argv[2] === '--matriz') {
  const M = await cargar(process.argv[3]);
  for (const k of MATRIZ) {
    const j = await soloPrompt(M.AP, crudoDe({ cli: cliente(k.dia), hoja: k.hoja, ahora: aLas(JUE, k.hora) }));
    process.stdout.write(JSON.stringify({ id: k.id, sys: j.systemPrompt, user: j.userPrompt, gestor: j.gestor }) + '\n');
  }
  // Antes de salir, que llegue todo lo escrito: con la salida a una tubería (spawnSync, el CI), process.exit() corta lo que quedó en cola (v476: banco-angel daba 18 de 175 casos con la máquina cargada).
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// ── El modelo simulado (D) ────────────────────────────────────────────
// Escribe un mensaje que pasa la revisión con los datos del prompt (la
// entrada tal cual, la cuenta, el monto, el largo y la despedida) y le mete el
// defecto de MODO en TODAS las vueltas: 'reparable' («indíqueme… lo checo de
// inmediato»), 'largo' (de más: no se arregla, es de forma), 'fondo' (la
// cuenta de otro cliente), '429', 'lento' (5 s y reparable: no hay tiempo para
// la segunda vuelta) o 'bien' (sin defecto).
let MODO = 'bien', llamadas = 0, vuelta = 0;
// v466 · Con PIDE_REQUERIDO (PR, de cargar) no dice dónde anda ni pide «con qué abono»: es de fondo.
const DP_HOY = () => PR ? 'Hoy es su día de pago y le escribo para darle seguimiento.' : 'Hoy es su día de pago y ando por su zona.';
const PIDE = () => PR ? (PZ ? 'le pido de favor que hoy' : 'dígame si hoy puede') : 'dígame con qué abono';
const conPide = (t, antes) => t.replace(PIDE(), PIDE().replace(/^(dígame|le pido de favor que) /, (m, x) => x + ' ' + antes + ' '));
const RELLENO = ['Con lo que me diga dejo todo en orden.', 'Por aquí mismo me puede contestar cuando lo vea.', 'Así sé cómo organizar el resto del día.',
  'Con su respuesta dejo anotado lo que corresponde.', 'En cuanto me conteste lo reviso con calma.', 'Con eso tengo todo claro.'];
const palabras = x => String(x).split(/\s+/).filter(Boolean).length;
function mensajeDe(sys) {
  const entrada = (sys.match(/Empieza así, tal cual \(es [^)]*\): «([^»]+)»/) || [])[1] || 'Buenos días. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca.';
  const cuenta = (sys.match(/Su cuenta, con # y en negritas: \*([^*]+)\*/) || [])[1] || '';
  const monto = (sys.match(/Su atraso, en negritas: \*([^*]+)\*/) || [])[1] || '';
  const desp0 = (sys.match(/sin nada después: «(Que tenga [^»]+)»/) || [])[1] || 'Que tenga un excelente día.';
  // v477 · Con la oferta de pasar al final (tal cual), lo que pide termina en su pago.
  const oferta = (sys.match(/Al final, antes de la despedida, tal cual: «([^»]+)»/) || [])[1] || '';
  const desp = oferta ? oferta + ' ' + desp0 : desp0;
  const lg = (sys.match(/Largo: de (\d+) a (\d+) palabras/) || []).slice(1).map(Number);
  // (Lo que el caso obliga: su día de pago, si el prompt lo pide.)
  const fue = (sys.match(/\n- Su día de pago fue el (\S+): dilo/) || [])[1];
  const dp = /\n- Hoy es su día de pago \(/.test(sys) ? DP_HOY() : fue ? `Su día de pago fue el ${fue} y no veo su abono.` : '';
  const o = [entrada, ...(dp ? [dp] : []), `Su cuenta *${cuenta}* me aparece con *${monto}* de atraso.`,
             PR ? `Si ya pagó, mándeme su comprobante; si no, ${PIDE()} ${PZ ? 'realice' : 'realizar'} su pago de *${monto}*${oferta ? '' : ' y paso a su domicilio a recibirlo'}.`
                : 'Si ya pagó, mándeme su comprobante; si no, dígame con qué abono puede hoy y paso a su domicilio a recibirlo.'];
  let k = 0;
  while (lg.length === 2 && k < RELLENO.length && palabras(o.join(' ') + ' ' + desp) < lg[0] + 3) o.splice(o.length - 1, 0, RELLENO[k++]);
  return { o, desp, lg };
}
function conDefecto(sys) {
  const { o, desp, lg } = mensajeDe(sys);
  let t = o.join(' ') + ' ' + desp;
  if (MODO === 'reparable' || MODO === 'lento') t = t.replace('mándeme su comprobante', 'indíqueme y lo checo de inmediato');
  if (MODO === 'largo') { const extra = []; let i = 0; while (palabras(t + ' ' + extra.join(' ')) <= Math.round((lg[1] || 90) * 1.3)) extra.push(RELLENO[i++ % RELLENO.length].replace('.', ` (${i}).`)); t = o.join(' ') + ' ' + extra.join(' ') + ' ' + desp; }
  if (MODO === 'fondo' || (MODO === 'forma-luego-fondo' && vuelta > 1)) t = t.replace(/\*#[^*]+\*/, '*#01-01-08624-0071816*');
  if (MODO === 'forma-luego-fondo' && vuelta === 1) t = t.replace(desp, 'Con su respuesta dejo el trámite en orden. ' + desp);
  return t;
}
const respuesta = texto => ({ candidates: [{ content: { parts: [{ text: texto }] }, finishReason: 'STOP' }], modelVersion: 'simulado' });
function modeloSimulado() {
  globalThis.fetch = (url, init) => {
    llamadas++; vuelta++;
    const body = JSON.parse(init.body);
    const sys = ((body.systemInstruction && body.systemInstruction.parts) || []).map(p => p.text).join('\n');
    if (MODO === '429') { const j = { error: { code: 429, message: 'Resource has been exhausted (e.g. check quota).', status: 'RESOURCE_EXHAUSTED' } }; return Promise.resolve({ ok: false, status: 429, json: async () => j, text: async () => JSON.stringify(j) }); }
    const j = respuesta(conDefecto(sys));
    const res = { ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) };
    if (MODO === 'lento') return new Promise(r => setTimeout(() => r(res), 5000));
    return Promise.resolve(res);
  };
}
async function generar(AP, crudo, modo) {
  MODO = modo; llamadas = 0; vuelta = 0;
  const t0 = DateReal.now();
  const r = await conReloj(crudo.gestor.ahora, () => AP.handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, final: true }) }));
  return { js: JSON.parse(r.body), llamadas, ms: DateReal.now() - t0 };
}

if (process.argv[2] === '--handler') {
  // Los casos de D en un proceso aparte (para REPARAR apagado), como JSON por renglón.
  process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'prueba-sin-red';
  modeloSimulado();
  const M = await cargar(process.argv[3]);
  for (const modo of ['reparable', 'largo']) {
    const g = await generar(M.AP, crudoDe({ ahora: aLas(JUE, 11) }), modo);
    process.stdout.write(JSON.stringify({ modo, modelo: g.js.modelo, ok: g.js.final && g.js.final.ok, texto: g.js.final && g.js.final.texto, respaldo: g.js.final && g.js.final.banco && g.js.final.banco.respaldo }) + '\n');
  }
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// ── Lo común ──────────────────────────────────────────────────────────
const sinHistoria = process.argv.includes('--sin-historia');
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'prueba-sin-red';
const M = await cargar(RAIZ);
const { P, G, AP } = M;
let comprobaciones = 0, problemas = 0;
const bien = m => { comprobaciones++; console.log('  ✓ ' + m); };
const mal = m => { comprobaciones++; problemas++; console.log('  ✗ ' + m); };
const ok = (cond, m, detalle) => cond ? bien(m) : mal(m + (detalle ? ' · ' + detalle : ''));
const negativa = (salioRojo, m, detalle) => ok(salioRojo, 'negativa: ' + m, detalle);
const encendido = P.REPARAR_ANGEL && P.DIA_DE_PAGO_ANGEL;
if (!encendido) console.log(`· Interruptores en este proceso: REPARAR_ANGEL=${P.REPARAR_ANGEL}, DIA_DE_PAGO_ANGEL=${P.DIA_DE_PAGO_ANGEL}: se prueba lo que no depende de ellos y el interruptor (F).`);

// La revisión de un caso típico (Media, visita, jueves 11:00, su día de pago).
const base = await soloPrompt(AP, crudoDe({}));
const gBase = base.gestor || {};

// ── A · repararTextoAngel ─────────────────────────────────────────────
if (P.REPARAR_ANGEL) {
  console.log('\nA · lo que el código arregla (repararTextoAngel)');
  const g = { franjaAngel: 'tarde', literales: ['Si gusta, también me puede marcar al 834 160 0611.'], nombresCliente: ['FRANCISCO JAVIER RAMIREZ LUNA'] };
  const R = (t, gg = g) => P.repararTextoAngel(t, gg);
  const casosA = [
    ['«checar» y su familia → «revisar»', 'Buenas tardes. Quería checar su cuenta y checarla bien. Que tenga una excelente tarde.', 'Buenas tardes. Quería revisar su cuenta y revisarla bien. Que tenga una excelente tarde.'],
    ['«indíqueme» → «dígame»; «de inmediato» fuera', 'Buenas tardes. Si ya pagó, indíqueme y lo reviso de inmediato. Que tenga una excelente tarde.', 'Buenas tardes. Si ya pagó, dígame y lo reviso. Que tenga una excelente tarde.'],
    ['«Ahorita» y «De inmediato» al empezar, con la mayúscula de la que sigue', 'Buenas tardes. Ahorita ando por su zona. De inmediato le confirmo. ¿Ahorita puede? Que tenga una excelente tarde.', 'Buenas tardes. Ando por su zona. Le confirmo. ¿Puede? Que tenga una excelente tarde.'],
    ['«por ahorita» → «por ahora»; diminutivos', 'Buenas tardes. Por ahorita con un abonito o un poquito está bien. Que tenga una excelente tarde.', 'Buenas tardes. Por ahora con un abono o un poco está bien. Que tenga una excelente tarde.'],
    // (v466 · Con PIDE_REQUERIDO «por su rumbo» ya no se cambia por «por su zona»: las dos son de fondo.)
    ['«Mire,», «Andando», «por su rumbo», «24 hrs»', 'Buenas tardes. Mire, le escribo. Andando por su rumbo le aviso en 24 hrs. Que tenga una excelente tarde.', `Buenas tardes. Le escribo. Ando por su ${PR ? 'rumbo' : 'zona'} le aviso en 24 horas. Que tenga una excelente tarde.`],
    ['«, por lo que» → «, así que»; «hoy andaré» → «hoy ando»', 'Buenas tardes. No veo su abono, por lo que hoy andaré por su zona. Que tenga una excelente tarde.', 'Buenas tardes. No veo su abono, así que hoy ando por su zona. Que tenga una excelente tarde.'],
    ['el saludo y la despedida de otra hora → los de la tarde', 'Buenos días, señor Francisco. Le escribo por su cuenta. Que tenga una excelente noche.', 'Buenas tardes, señor Francisco. Le escribo por su cuenta. Que tenga una excelente tarde.'],
    ['la despedida pegada (sin punto o tras coma) en su propia oración', 'Buenas tardes. Si gusta paso hoy Que tenga una excelente tarde.', 'Buenas tardes. Si gusta paso hoy. Que tenga una excelente tarde.'],
    ['la despedida tras coma', 'Buenas tardes. Hoy ando por su zona, que tenga una excelente tarde.', 'Buenas tardes. Hoy ando por su zona. Que tenga una excelente tarde.'],
    ['la despedida que no va al final se mueve (el teléfono queda antes)', 'Buenas tardes. Le escribo. Que tenga una excelente tarde. Si gusta, también me puede marcar al 834 160 0611.', 'Buenas tardes. Le escribo. Si gusta, también me puede marcar al 834 160 0611. Que tenga una excelente tarde.'],
    ['la despedida que falta, la de la hora', 'Buenas tardes. Le escribo por su cuenta', 'Buenas tardes. Le escribo por su cuenta. Que tenga una excelente tarde.'],
    ['la puntuación («., », «, ,», la coma antes del punto, el punto doble, los espacios)', 'Buenas tardes. Su abono., si gusta paso , , hoy ,. Lo reviso..  Que tenga una excelente tarde.', 'Buenas tardes. Su abono. Si gusta paso, hoy. Lo reviso. Que tenga una excelente tarde.'],
  ];
  const fallanA = casosA.filter(([, t, esperado]) => R(t).texto !== esperado).map(([n, t, e]) => `${n}: «${R(t).texto}» ≠ «${e}»`);
  ok(!fallanA.length, `${casosA.length} casos: cada cambio deja el texto esperado`, fallanA.slice(0, 2).join(' | '));
  const limpio = 'Buenas tardes, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Su cuenta *#01-01-09300-1774740* me aparece con *$1,250* de atraso. Que tenga una excelente tarde.';
  ok(R(limpio).texto === limpio && R(limpio).cambios.length === 0, 'un texto limpio queda igual y sin cambios');
  const conLit = R('Buenas tardes. El 3/10 quedamos en que pagaba ahorita. Ahorita ando por su zona. Que tenga una excelente tarde.', { ...g, literales: ['El 3/10 quedamos en que pagaba ahorita.'] });
  ok(/quedamos en que pagaba ahorita\./.test(conLit.texto) && !conLit.cambios.some(x => /ahorita/.test(x)), 'con «ahorita» en lo que va tal cual (la promesa), esa regla no se aplica en ningún lado', conLit.texto);
  const conNombre = R('Buenas tardes, señor Checa. Quería checar su cuenta. Que tenga una excelente tarde.', { ...g, nombresCliente: ['JUAN PEREZ CHECA'] });
  ok(/señor Checa/.test(conNombre.texto) && /checar/.test(conNombre.texto), 'el nombre del cliente («Checa») no se toca: la regla de «checar» se salta', conNombre.texto);
  const etiquetas = R('Buenas tardes. Ahorita indíqueme. Que tenga una excelente tarde.').cambios;
  ok(etiquetas.includes('«ahorita» fuera') && etiquetas.includes('«indíqueme» → «dígame»'), 'el diagnóstico dice cada cambio («ahorita» fuera, «indíqueme» → «dígame»)', JSON.stringify(etiquetas));
  // La consecuencia tras «que» (P12 de la prueba real), con REPARAR (literalTrasQue).
  const CONSEC = 'Mientras no se ponga al corriente, se siguen generando intereses moratorios.';
  const conQue = 'Si todavía no, le recuerdo que mientras no se ponga al corriente, se siguen generando intereses moratorios. Que tenga una excelente tarde.';
  ok(G.literalPresenteIA(conQue, CONSEC, { flexible: true, trasQue: true }) && gBase.literalTrasQue === true, 'lo que va tal cual también vale tras «que» («le recuerdo que mientras no se ponga al corriente…»), y la revisión del prompt lo pide');
  negativa(!G.literalPresenteIA(conQue, CONSEC, { flexible: true }), 'sin `trasQue` (la v461), esa consecuencia completa no contaba y el mensaje salía marcado');
  ok(!G.literalPresenteIA('Le digo Mientras no se ponga al corriente, se siguen generando intereses moratorios', CONSEC, { flexible: true, trasQue: true }), 'a media oración con mayúscula sigue sin valer');
  // Lo que arregla deja de tumbarse: la regla de sus palabras ya no casa.
  const regla = (gBase.prohibir || []).find(x => /chec\[ao\]/.test(x.src));
  const arreglado = R('Buenas tardes. Lo checo de inmediato si me indíqueme. Que tenga una excelente tarde.').texto;
  ok(regla && !new RegExp(regla.src, regla.flags).test(arreglado), 'lo arreglado ya no casa con «palabras que él no usa» de la revisión', arreglado);
}

// ── B · lo de forma y lo de fondo ─────────────────────────────────────
if (P.REPARAR_ANGEL) {
  console.log('\nB · lo de forma y lo de fondo (forma: true, relajarGestorAngel, vGestorAngel relajado)');
  const conForma = r => [...(gBase.prohibir || []), ...(gBase.exigir || [])].filter(x => x.forma === true).map(x => String(x.txt));
  const formas = conForma();
  // (v477 · y la visita fuera de la oferta: el código la quita.)
  // (v494 · y lo que pide como pregunta: el código la cambia por la petición.)
  ok(formas.length >= 4 && formas.every(t => /^palabras que él no usa|quedo pendiente|^Presión (suave|media|alta)|^Largo: pasa de|^el largo: de|día de pago|^la visita va una sola vez|^no le preguntes cómo está|^lo que pides va como petición/.test(t)),
    `en la revisión (Media), «forma» solo en sus palabras, «quedo pendiente», el tono, el largo y su día de pago${P.CIERRE_V477 ? ' (y la visita fuera de la oferta)' : ''}${P.SIN_PLAZO_V494 ? ' (y lo que pide como pregunta)' : ''} (${formas.length})`, formas.join(' / '));
  const alta = await soloPrompt(AP, crudoDe({ hoja: { tono: 'alta' } }));
  const formasAlta = [...(alta.gestor.prohibir || []), ...(alta.gestor.exigir || [])].filter(x => x.forma).map(x => x.txt);
  ok(formasAlta.some(t => /^Presión alta: que se note/.test(t)) && formasAlta.some(t => /^Presión alta: no le preguntas/.test(t)), 'con Alta, la firmeza y la salida también son de forma');
  const fondoMarcado = [...(gBase.prohibir || []), ...(gBase.exigir || [])].filter(x => x.forma && /cuenta|monto|presentación|saludo|despedida|ejemplos|domicilio|días/.test(String(x.txt)) && !/^palabras que él no usa|quedo pendiente|^la visita va una sola vez/.test(String(x.txt)));
  ok(!fondoMarcado.length, 'nada de fondo lleva «forma» (la cuenta, el monto, la presentación, el saludo, la despedida, los ejemplos, el domicilio, los días)', fondoMarcado.map(x => x.txt).join(' / '));
  ok(G.DICHAS_DE_FONDO_IA.every(n => G.NO_DECIR_ANGEL_IA.some(f => f.nombre === n)), `lo de fondo de la lista («${G.DICHAS_DE_FONDO_IA.join('», «')}») sigue en NO_DECIR_ANGEL_IA con ese nombre`);
  const opc = { contexto: 'mensajes', permitirCifras: true, cifrasEsperadas: [1250, ...(gBase.cifrasExtra || [])], gestor: gBase };
  const { o, desp } = mensajeDe(base.systemPrompt);
  const bueno = o.join(' ') + ' ' + desp;
  const grBueno = G.validarSalidaIA(bueno, opc);
  ok(grBueno.ok, 'el mensaje del simulador (con su día de pago) pasa la revisión del caso', grBueno.resumen);
  const largo = bueno.replace(desp, RELLENO.concat(RELLENO).join(' ') + ' ' + desp);
  const rel = { ...opc, gestor: P.relajarGestorAngel(gBase) };
  ok(!G.validarSalidaIA(largo, opc).ok && G.validarSalidaIA(largo, rel).ok, 'de más largo: no pasa la revisión y sí la relajada (es de forma)');
  const tramite = conPide(bueno, 'qué trámite o');
  ok(!G.validarSalidaIA(tramite, opc).ok && G.validarSalidaIA(tramite, rel).ok, '«trámite» (sin cambio seguro): no pasa y sí la relajada');
  const gracias = bueno.replace(desp, 'Muchas gracias. ' + desp);
  ok(!G.validarSalidaIA(gracias, opc).ok && G.validarSalidaIA(gracias, rel).ok, '«gracias» (lo que no dice él): no pasa y sí la relajada');
  const otraCuenta = bueno.replace(/\*#[^*]+\*/, '*#01-01-08624-0071816*');
  negativa(!G.validarSalidaIA(otraCuenta, rel).ok, 'la cuenta de un cliente de los ejemplos tampoco pasa la relajada (es de fondo)', G.validarSalidaIA(otraCuenta, rel).resumen);
  // (v466 · Con PIDE_REQUERIDO el monto también va en lo que pide: «su pago de *$1,250*».)
  const sinMonto = bueno.replace(/ me aparece con \*\$1,250\* de atraso/, ' me aparece pendiente').replace(' de *$1,250*', '');
  negativa(!G.validarSalidaIA(sinMonto, rel).ok, 'sin su monto tampoco pasa la relajada');
  const intereses = bueno.replace(desp, 'Si no paga, le generan intereses. ' + desp);
  negativa(!G.validarSalidaIA(intereses, rel).ok, 'una consecuencia sin autorizar («intereses») tampoco pasa la relajada');
  const portugues = conPide(bueno, 'se seja');
  negativa(!G.validarSalidaIA(portugues, rel).ok, 'una palabra que no es del español («seja») tampoco pasa la relajada');
  const sinDia = bueno.replace(DP_HOY() + ' ', '');
  ok(!G.validarSalidaIA(sinDia, opc).ok && G.validarSalidaIA(sinDia, rel).ok, 'sin su día de pago: no pasa la revisión y sí la relajada (es de forma: el mensaje no queda mal)');
}

// ── C · repararAngelIA ────────────────────────────────────────────────
if (P.REPARAR_ANGEL) {
  console.log('\nC · repararAngelIA (lo arreglable, lo de forma, lo de fondo)');
  const opc = { contexto: 'mensajes', permitirCifras: true, cifrasEsperadas: [1250, ...(gBase.cifrasExtra || [])], gestor: gBase };
  const { o, desp } = mensajeDe(base.systemPrompt);
  const bueno = o.join(' ') + ' ' + desp;
  const malo = bueno.replace('mándeme su comprobante', 'indíqueme y lo checo de inmediato');
  const gr0 = G.validarSalidaIA(malo, opc);
  const r1 = P.repararAngelIA(malo, opc, gr0);
  ok(!gr0.ok && r1 && r1.gr.ok && !r1.reparo.relajado && r1.reparo.cambios.length >= 2 && /dígame y lo reviso/.test(r1.texto), 'lo arreglable sale limpio, con los cambios', r1 && JSON.stringify(r1.reparo));
  const largo = bueno.replace(desp, RELLENO.concat(RELLENO).join(' ') + ' ' + desp);
  const r2 = P.repararAngelIA(largo, opc, G.validarSalidaIA(largo, opc));
  ok(r2 && r2.gr.ok && /Largo: pasa de/.test(r2.reparo.relajado) && r2.gr.avisos.some(a => a.id === 'gestor_forma') && /^⚠️ /.test(r2.gr.resumen) && /Se entrega el de la IA con esto de forma/.test(r2.gr.resumen),
    'de más largo sale con un aviso que dice qué quedó (⚠️ «Se entrega el de la IA con esto de forma: Largo…»)', r2 && r2.gr.resumen);
  const otra = bueno.replace(/\*#[^*]+\*/, '*#01-01-08624-0071816*');
  const r3 = P.repararAngelIA(otra, opc, G.validarSalidaIA(otra, opc));
  ok(!r3 || !r3.gr.ok, 'lo de fondo (la cuenta de otro cliente) no pasa', r3 && r3.gr.resumen);
  ok(P.repararAngelIA(malo, { ...opc, gestor: { ...gBase, forma: 'recado' } }, gr0) === null && P.repararAngelIA(bueno, opc, G.validarSalidaIA(bueno, opc)) === null,
    'fuera de la forma de Angel (el recado) o con la revisión que pasó, nada');
  // Todas las vueltas: la 1ª solo de forma gana a la última de fondo.
  const vs = [{ texto: largo, gr: G.validarSalidaIA(largo, opc) }, { texto: otra, gr: G.validarSalidaIA(otra, opc) }];
  const r4 = P.repararAngelIA(otra, opc, vs[1].gr, vs);
  ok(r4 && r4.gr.ok && r4.texto === largo && r4.reparo.vuelta === 1 && r4.reparo.de === 2, 'con las vueltas: la 1ª (solo el largo) gana a la última (la cuenta de otro cliente)', r4 && JSON.stringify(r4.reparo));
  negativa(!P.repararAngelIA(otra, opc, vs[1].gr) || !P.repararAngelIA(otra, opc, vs[1].gr).gr.ok, 'sin las vueltas (solo la última), lo de fondo no pasa: el banco (o la marca)');
  // El arreglo en lugar de la 2ª vuelta: solo si deja el texto limpio.
  const a1 = P.arregloPrimeroAngel(malo, opc);
  ok(a1 && a1.gr.ok && a1.reparo.primera && /dígame y lo reviso/.test(a1.texto), 'arregloPrimeroAngel: lo arreglable sale limpio, sin la 2ª vuelta');
  ok(P.arregloPrimeroAngel(largo, opc) === null && P.arregloPrimeroAngel(conPide(bueno, 'qué trámite o'), opc) === null,
    'arregloPrimeroAngel: lo que no se arregla (el largo, «trámite») va a la 2ª vuelta, como siempre');
}

// ── D · el handler, con el banco de respaldo ──────────────────────────
console.log('\nD · el handler con el banco de respaldo (Gemini simulado; tarda unos 10 s de verdad)');
modeloSimulado();
{
  const crudo = crudoDe({ ahora: aLas(JUE, 11) });
  const sp = await soloPrompt(AP, crudo);
  ok(sp.respaldo && /^p\d\d$/.test(sp.respaldo.id), 'el caso tiene banco de respaldo (Media, visita, Normal, con monto, sin nota, a las 11:00)', JSON.stringify(sp.respaldo));
  const b = await generar(AP, crudo, 'bien');
  ok(b.js.modelo !== 'banco' && b.js.final.ok && b.js.final.revision.ok && b.llamadas === 1, 'sin defecto: el modelo, a la primera', `${b.js.modelo} · ${b.llamadas} · ${b.js.final.revision && b.js.final.revision.resumen}`);
  if (P.REPARAR_ANGEL) {
    const r = await generar(AP, crudo, 'reparable');
    const f = r.js.final;
    ok(r.js.modelo !== 'banco' && f.ok && f.revision.ok && f.reparo && f.reparo.primera && f.reparo.cambios.length && /dígame y lo reviso/.test(f.texto) && r.llamadas === 1,
      'con «indíqueme… lo checo de inmediato»: el código lo arregla en lugar de la 2ª vuelta (1 llamada), no el banco', `${r.js.modelo} · ${r.llamadas} ll. · ${f.reparo && JSON.stringify(f.reparo)}`);
    ok(/ARREGLOS DEL CÓDIGO \(en lugar de la 2ª vuelta del modelo\)\n  cambió:   .*«indíqueme» → «dígame»/.test(r.js.diagnostico || ''), 'el diagnóstico dice lo que arregló el código', (r.js.diagnostico || '').slice(-200));
    ok(Object.values(r.js.memoriaEscrita || {}).some(v => typeof v === 'string' && /dígame y lo reviso/.test(v)), 'la memoria guarda el texto que se entrega (el arreglado), no el borrador');
    const l = await generar(AP, crudo, 'largo');
    ok(l.js.modelo !== 'banco' && l.js.final.ok && l.js.final.revision.ok && /Largo: pasa de/.test((l.js.final.reparo || {}).relajado || '') && /quedó, de forma/.test(l.js.diagnostico || ''),
      'de más largo en las tres vueltas: sale el de la IA con el aviso, no el banco', `${l.js.modelo} · ${l.js.final.revision && l.js.final.revision.resumen}`);
    const ff = await generar(AP, crudo, 'forma-luego-fondo');
    ok(ff.js.modelo !== 'banco' && ff.js.final.ok && ff.js.final.revision.ok && ff.llamadas === 3 && (ff.js.final.reparo || {}).vuelta === 1 && /trámite/.test(ff.js.final.texto)
       && /se entrega la vuelta 1 de 3/.test(ff.js.diagnostico || ''),
      'la 1ª solo de forma («trámite») y la 2ª y la 3ª de fondo (la cuenta de otro cliente): sale la 1ª con el aviso, no el banco (P12 de la prueba real)', `${ff.js.modelo} · ${JSON.stringify(ff.js.final.reparo)}`);
    const lt = await generar(AP, crudo, 'lento');
    ok(lt.js.modelo !== 'banco' && lt.js.final.ok && lt.js.final.revision.ok && lt.js.final.reparo && lt.llamadas === 1,
      'sin tiempo para la segunda vuelta (5 s): el arreglado, sin aplazar ni el banco', `${lt.js.modelo} · ${lt.llamadas} ll. · ${(lt.ms / 1000).toFixed(1)} s`);
  }
  const fo = await generar(AP, crudo, 'fondo');
  ok(fo.js.modelo === 'banco' && fo.js.final.banco && /la revisión no pasó/.test(fo.js.final.banco.respaldo || ''), 'con la cuenta de otro cliente en las tres vueltas: el banco, con el motivo (es de fondo)', fo.js.final.banco && fo.js.final.banco.respaldo);
  const q = await generar(AP, crudo, '429');
  ok(q.js.modelo === 'banco' && q.js.final.ok && /429/.test((q.js.final.banco || {}).respaldo || ''), 'con 429: el banco, con el motivo');
}

// ── E · el día de pago en el prompt ───────────────────────────────────
if (P.DIA_DE_PAGO_ANGEL) {
  console.log('\nE · el día de pago en el prompt y la revisión');
  const sp = async (k) => soloPrompt(AP, crudoDe({ cli: cliente(k.dia), hoja: k.hoja || {}, ahora: aLas(k.fecha || JUE, k.hora || 11), memoria: k.memoria || {} }));
  const exige = j => (j.gestor.exigir || []).find(x => /de\\s\+pago/.test(x.src));
  const v = await sp({ dia: 'Jueves' });
  ok(/\n- Hoy es su día de pago \(jueves\)\.\n/.test(v.systemPrompt) && /## Además, en este mensaje\n- Hoy es su día de pago \(jueves\): es tu razón para escribirle hoy/.test(v.systemPrompt) && exige(v),
    'la visita, el jueves que es su día: en «El cliente», primero en «Además» y la revisión lo exige');
  const acentos = await sp({ dia: 'Miércoles', fecha: '2026-10-07', hora: 16 });
  ok(/Hoy es su día de pago \(miércoles\)/.test(acentos.systemPrompt), 'con acento («Miércoles») y en la tarde, también');
  const otro = await sp({ dia: 'Lunes' });
  ok(!/día de pago/.test(otro.systemPrompt) && !exige(otro), 'la visita, otro día: nada del día de pago (como la v461)');
  const ns = await sp({ dia: 'Jueves', hoja: { etapa: 'seguimiento' } });
  ok(/Hoy es su día de pago \(jueves\) y todavía no ves su abono/.test(ns.systemPrompt) && !/Ya pasó su día de pago/.test(ns.systemPrompt) && exige(ns),
    '«No sé si ya pagó» el mismo día: «Hoy es su día de pago…», ya no «Ya pasó su día de pago»');
  const nf = await sp({ dia: 'Lunes', hoja: { etapa: 'seguimiento' }, hora: 16 });
  ok(/- Su día de pago fue el lunes: dilo una vez/.test(nf.systemPrompt) && /Ya pasó su día de pago \(lunes\)/.test(nf.systemPrompt) && exige(nf) && /fue el lunes/.test(exige(nf).txt),
    '«No sé si ya pagó» con otro día: «su día de pago fue el lunes», y la revisión lo exige');
  const noche = await sp({ dia: 'Jueves', hora: 20 });
  ok(!/Hoy es su día de pago/.test(noche.systemPrompt) && !exige(noche), 'de noche: nada (ahí «hoy» lo prohíbe otra regla)');
  const nota = await sp({ dia: 'Jueves', hoja: { contexto: 'Paso el viernes en la tarde' } });
  ok(!/Hoy es su día de pago/.test(nota.systemPrompt) && !exige(nota), 'con tu paso en otro día (la nota): nada');
  const sin = await sp({ dia: '' });
  ok(!/día de pago/.test(sin.systemPrompt), 'sin día de pago en la ficha: nada');
  // El seguimiento del mismo día (ya le escribiste y no contestó): no lo repite.
  // Como en la app: el primero por el handler, su memoria y el turno mandado.
  modeloSimulado();
  const CLAVES = ['iaPrevMsg:-KV462:visita', 'iaHistorial:tel:8345550001', 'iaPalancas:-KV462', 'iaVar:ficha'];
  const store = {};
  const memDe = () => Object.fromEntries(CLAVES.map(k => [k, store[k] ?? null]));
  const g1 = await generar(AP, crudoDe({ cli: cliente('Jueves'), ahora: aLas(JUE, 11), memoria: memDe() }), 'bien');
  for (const [k, x] of Object.entries(g1.js.memoriaEscrita || {})) { if (x == null) delete store[k]; else store[k] = String(x); }
  const hist = store['iaHistorial:tel:8345550001'] ? JSON.parse(store['iaHistorial:tel:8345550001']) : [];
  hist.push({ quien: 'gestor', texto: String(g1.js.final && g1.js.final.texto || '').slice(0, 600), fecha: aLas(JUE, 11) });
  store['iaHistorial:tel:8345550001'] = JSON.stringify(hist);
  const seg = await sp({ dia: 'Jueves', hora: 11.5, memoria: memDe() });
  // (Su mensaje anterior, que va en «Lo que ya le escribiste hoy», sí lo trae.)
  ok(seg.gestor.tipoAngel === 'seguimiento' && !/\n- (?:Hoy es su día de pago \(|Su día de pago fue el )/.test(seg.systemPrompt) && !exige(seg), 'el seguimiento del mismo día no lo repite', seg.gestor.tipoAngel);
  // El largo cuenta las palabras del día de pago.
  const lg = j => (String(j.systemPrompt).match(/Largo: de (\d+) a (\d+) palabras/) || []).slice(1).map(Number);
  ok(lg(v)[0] > lg(otro)[0], `el largo le suma lo del día de pago (${lg(otro).join('–')} → ${lg(v).join('–')})`);
  // La revisión: con su día de pago pasa, sin él no.
  const opc = { contexto: 'mensajes', permitirCifras: true, cifrasEsperadas: [1250, ...(v.gestor.cifrasExtra || [])], gestor: v.gestor };
  const { o, desp } = mensajeDe(v.systemPrompt);
  const con = o.join(' ') + ' ' + desp;
  const sinD = con.replace(DP_HOY() + ' ', '');
  const toca = con.replace('Hoy es su día de pago', 'Hoy le toca su pago');
  ok(G.validarSalidaIA(con, opc).ok && G.validarSalidaIA(toca, opc).ok && !G.validarSalidaIA(sinD, opc).ok, 'la revisión: «hoy es su día de pago» o «le toca su pago» pasan; sin él, no', G.validarSalidaIA(sinD, opc).resumen);
  // (T12 de la prueba real: «el lunes pasado le tocaba realizar su abono»; y «su fecha de pago».)
  const tocaba = con.replace('Hoy es su día de pago', 'Hoy le tocaba realizar su abono'), fecha = con.replace('Hoy es su día de pago', 'Hoy es su fecha de pago');
  ok(G.validarSalidaIA(tocaba, opc).ok && G.validarSalidaIA(fecha, opc).ok, 'también «le tocaba realizar su abono» y «su fecha de pago»');
}

// ── F · los interruptores y la v461 ───────────────────────────────────
console.log('\nF · los interruptores (CONVAU_REPARAR, CONVAU_DIAPAGO) y la v461');
function enProceso(args, env) {
  const r = spawnSync(process.execPath, ['--no-warnings', AQUI, ...args], { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return { error: (r.stderr || r.stdout || '').slice(0, 600) };
  return { filas: r.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
}
const APAGADOS = { CONVAU_REPARAR: 'apagado', CONVAU_DIAPAGO: 'apagado', CONVAU_REQUERIDO: 'apagado' };
{
  const apa = enProceso(['--matriz', RAIZ], APAGADOS);
  if (apa.error) mal('no se pudo correr la matriz apagada: ' + apa.error);
  else {
    ok(apa.filas.length === MATRIZ.length && apa.filas.every(f => f.sys && !/Hoy es su día de pago \(|Su día de pago fue el/.test(f.sys) && !/"forma":true|franjaAngel/.test(JSON.stringify(f.gestor))),
      `apagados: ni el día de pago ni las marcas de forma (${apa.filas.length} prompts)`);
    if (sinHistoria) console.log('  · apagados = v461 byte por byte: necesita la historia de git (se corre sin --sin-historia)');
    else {
      try {
        const agrego = execFileSync('git', ['-C', RAIZ, 'log', '--format=%H', '-S', 'DIA_DE_PAGO_ANGEL', '--', 'netlify/lib/prompt-gestor.mjs'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).pop();
        const baseGit = agrego ? agrego + '^' : 'HEAD';
        const dir = mkdtempSync(join(tmpdir(), 'v461-'));
        execFileSync('bash', ['-c', `git -C "${RAIZ}" archive "${baseGit}" netlify www | tar -x -C "${dir}"`]);
        const v461 = enProceso(['--matriz', dir], {});
        const h461 = enProceso(['--handler', dir], {});
        rmSync(dir, { recursive: true, force: true });
        const corto = execFileSync('git', ['-C', RAIZ, 'rev-parse', '--short', baseGit], { encoding: 'utf8' }).trim();
        if (v461.error) mal('no se pudo correr la matriz en la v461: ' + v461.error);
        else {
          const dif = apa.filas.filter((f, i) => JSON.stringify(f) !== JSON.stringify(v461.filas[i])).map(f => f.id);
          ok(dif.length === 0 && v461.filas.length === apa.filas.length, `apagados = la v461 (${corto}) byte por byte en los ${apa.filas.length} prompts (system, user y revisión)`, dif.join(' '));
          negativa(v461.filas.every(f => !/Hoy es su día de pago \(/.test(f.sys)), 'la v461 no tiene el día de pago (E saldría rojo sobre ella)');
        }
        if (h461.error) mal('no se pudo correr el handler en la v461: ' + h461.error);
        else negativa(h461.filas.every(f => f.modelo === 'banco' && f.respaldo), 'en la v461, con lo de forma en las tres vueltas salía su ejemplo del banco (D saldría rojo sobre ella)', JSON.stringify(h461.filas.map(f => f.modelo)));
      } catch (e) { console.log('  · sin historia de git utilizable (' + String(e.message || e).split('\n')[0] + '): se omite apagados = v461'); }
    }
  }
  const hApa = enProceso(['--handler', RAIZ], { CONVAU_REPARAR: 'apagado' });
  if (hApa.error) mal('no se pudo correr el handler con REPARAR apagado: ' + hApa.error);
  else ok(hApa.filas.length === 2 && hApa.filas.every(f => f.modelo === 'banco' && f.respaldo), 'con CONVAU_REPARAR=apagado, lo de forma en las tres vueltas da el banco, como la v461', JSON.stringify(hApa.filas.map(f => f.modelo)));
}

console.log(`\n${comprobaciones} comprobaciones · ${problemas} problemas`);
process.exit(problemas ? 1 : 0);
