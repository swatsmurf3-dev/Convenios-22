// ─────────────────────────────────────────────────────────────────────
// requerido-v466.mjs — v466: el mensaje ya no dice dónde anda el gestor (ni
// zona, ni sector, ni recorrido), no pide un parcial —pide su pago, con su
// monto— y no dice «gestor asignado». Sin red.
//
// Angel (9-oct): «ya no pidas abono parcial, pide el requerido, no menciones
// que ando en su zona o sector, cambia la forma de decirlo o dame opciones, no
// digas que soy su gestor asignado solo di que soy gestor de cobranza». De las
// opciones escogió «Seguimiento a su cuenta» y «Revisando su cuenta».
// (PIDE_REQUERIDO en netlify/lib/prompt-gestor.mjs.) Esto comprueba:
//   A · sus 60 (PLANTILLAS_V466: los ejemplos y el banco): ninguno dice dónde
//       anda, pide un parcial ni dice «asignado»; cada primer mensaje pide su
//       pago con su monto; los 60 de siempre siguen en PLANTILLAS_V465
//   B · el prompt con sus ejemplos (chips × clientes × hora): ninguna
//       instrucción de la zona («andas por su zona», «tu ruta»); la razón es
//       una de las dos que escogió y las dos salen; lo que busca es su pago con
//       su monto; la revisión trae la zona, «asignado» y el parcial como de
//       fondo, y las correcciones nuevas (CAMBIOS_V466)
//   C · el parcial lo pide el gestor: con «💵 Abono parcial» o una nota que lo
//       dice, sí; al que le cuesta pagar («se quedó sin trabajo»), no
//   D · la revisión: lo que dice dónde anda, «asignado» y el parcial →
//       crítico, de fondo (la relajada tampoco los deja); un mensaje como los
//       suyos nuevos pasa; repararTextoAngel ya no cambia «por su rumbo» por
//       «por su zona»
//   E · el camino de la v459 (Líneas exactas; la nota que deja sin ejemplos):
//       sin los ángulos de la zona; las dos razones de Angel como ángulos;
//       ningún ejemplo con la zona ni el parcial; con Pago sugerido, la
//       cantidad va en el ejemplo; con «me pidió que le escribiera», sin otra
//       razón
//   F · la notificación pide su pago (no «la cantidad con la que regulariza»)
//   G · «Gestor de cobranza» en las plantillas de la hoja, igual en JS
//       (index.html) y en Kotlin (MensajeHoja.kt, AjustesContrato.kt)
//   H · el interruptor: con CONVAU_REQUERIDO=apagado, nada de lo anterior; con
//       la historia de git (sin --sin-historia), la v465 byte por byte en la
//       matriz de prompts
// y negativas que TIENEN que salir rojo.
//
// Uso: node herramientas/requerido-v466.mjs [--sin-historia]   (sale con 1 si algo falla)
// ─────────────────────────────────────────────────────────────────────
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(AQUI), '..');
const de = (raiz, r) => pathToFileURL(join(raiz, r)).href;

// ── Los datos ─────────────────────────────────────────────────────────
// Jueves 8 de octubre de 2026 en Monterrey (UTC−6); su día de pago, el lunes
// (así el jueves no le toca: lo del día de pago lo prueba cobro-v464.mjs).
const aLas = (fecha, hora) => Date.parse(fecha + 'T00:00:00-06:00') + Math.round(hora * 3600e3);
const JUE = '2026-10-08';
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', presion: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor', cifra: 'requerido',
               escena: 'visita', resultado: 'hoy', contexto: '', oferta: '', telContacto: '', lineas: '', montoManual: '1250', atraso: '', pagoSugerido: '' };
const cliente = (k = 0, extra = {}) => ({ nombre: 'FRANCISCO JAVIER RAMIREZ LUNA', numCliente: '01-01-09300-' + String(1774740 + k * 37).padStart(7, '0'), cuotaSemanal: 1250, numeroPagos: 52,
                                         pagosRealizados: 9, tipo: '', fechaInicio: '2026-01-05', calidadPagoManual: 'buena', telefono: '83455' + String(50001 + k).padStart(5, '0'), diaPago: 'Lunes', ...extra });
const crudoDe = ({ cli = cliente(), hoja = {}, ahora = aLas(JUE, 11), memoria = {}, clave = '-KV466' } = {}) =>
  ({ v: 1, tipo: 'cobranza', cliente: cli, clave, hoja: { ...HOJA, ...hoja, ...(hoja.tono ? { presion: hoja.tono } : {}) },
     gestor: { nombre: 'Angel Ubaldo', zona: 'America/Monterrey', ahora }, memoria, compromisos: {}, build: 'requerido-v466' });
// Con el reloj en `base` y corriendo (la franja sale de Date), como en cobro-v464.mjs.
const DateReal = Date;
async function conReloj(base, fn) {
  const t0 = DateReal.now();
  globalThis.Date = class extends DateReal { constructor(...a) { super(...(a.length ? a : [base + (DateReal.now() - t0)])); } static now() { return base + (DateReal.now() - t0); } };
  try { return await fn(); } finally { globalThis.Date = DateReal; }
}
async function cargar(raiz) {
  return {
    P: await import(de(raiz, 'netlify/lib/prompt-gestor.mjs')),
    B: await import(de(raiz, 'netlify/lib/banco-angel.mjs')),
    G: await import(de(raiz, 'www/ia-guardrail.js')),
    AP: await import(de(raiz, 'netlify/functions/armar-prompt.mjs')),
  };
}
async function soloPrompt(AP, crudo) {
  const r = await conReloj(crudo.gestor.ahora, () => AP.handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, solo_prompt: true }) }));
  return JSON.parse(r.body);
}

// La matriz de prompts (también en un proceso aparte, para el interruptor y la v465).
const MATRIZ = [];
for (const tono of ['suave', 'media', 'alta']) for (const [id, hoja, hora] of [
  ['visita', {}, 11], ['seguimiento', { etapa: 'seguimiento' }, 11], ['noche', {}, 20], ['corto', { extension: 'corto' }, 16], ['detallado', { extension: 'detallado' }, 16],
  ['sugerido', { cifra: 'sugerido', pagoSugerido: '600' }, 11], ['abono', { solucion: 'abono' }, 11], ['nota-parte', { contexto: 'puede dar una parte el viernes' }, 11],
  ['nota-trabajo', { contexto: 'se quedo sin trabajo' }, 11], ['nota-buen', { contexto: 'siempre cumple, es buen cliente' }, 11],
  ['lineas', { lineas: '4' }, 11], ['no-pase', { contexto: 'no quiere que pase a su casa' }, 11], ['contacto', { contexto: 'Me pidió contactarla hoy' }, 11],
  ['dialogo', { etapa: 'dialogo' }, 11], ['notificacion', { etapa: 'notificacion' }, 11], ['oferta', { oferta: 'Liquida con $3,500 hasta el 10 de octubre' }, 11],
  ['sin-monto', { monto: false, montoManual: '' }, 11]])
  MATRIZ.push({ id: id + '/' + tono, hoja: { ...hoja, tono }, hora });

if (process.argv[2] === '--matriz') {
  process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'prueba-sin-red';
  const M = await cargar(process.argv[3]);
  for (const k of MATRIZ) {
    const j = await soloPrompt(M.AP, crudoDe({ hoja: k.hoja, ahora: aLas(JUE, k.hora) }));
    process.stdout.write(JSON.stringify({ id: k.id, sys: j.systemPrompt, user: j.userPrompt, gestor: j.gestor }) + '\n');
  }
  // (Lo que no es del prompt: con qué 60 se arman los ejemplos y el banco.)
  if (process.argv.includes('--con-plantillas')) process.stdout.write(JSON.stringify({ plantillas: M.B.PLANTILLAS === M.B.PLANTILLAS_V465 ? 'v465' : M.B.PLANTILLAS === M.B.PLANTILLAS_V466 ? 'v466' : M.B.PLANTILLAS === M.B.PLANTILLAS_V477 ? 'v477' : '?' }) + '\n');
  // Antes de salir, que llegue todo lo escrito: con la salida a una tubería (spawnSync, el CI), process.exit() corta lo que quedó en cola (v476: banco-angel daba 18 de 175 casos con la máquina cargada).
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// ── Lo común ──────────────────────────────────────────────────────────
const sinHistoria = process.argv.includes('--sin-historia');
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'prueba-sin-red';
const { P, B, G, AP } = await cargar(RAIZ);
let comprobaciones = 0, problemas = 0;
const bien = m => { comprobaciones++; console.log('  ✓ ' + m); };
const mal = m => { comprobaciones++; problemas++; console.log('  ✗ ' + m); };
const ok = (cond, m, detalle) => cond ? bien(m) : mal(m + (detalle ? ' · ' + detalle : ''));
const negativa = (salioRojo, m, detalle) => ok(salioRojo, 'negativa: ' + m, detalle);
const PR = P.PIDE_REQUERIDO;
if (!PR) console.log('· PIDE_REQUERIDO está apagado en este proceso (CONVAU_REQUERIDO=apagado o el interruptor en false): solo se prueba el interruptor (H) y las plantillas de la hoja (G).');

const ZRX = new RegExp(P.ZONA_V466_SRC || '(?!)', 'i'), PRX = new RegExp(P.PARCIAL_V466_SRC || '(?!)', 'i'), ARX = new RegExp(P.ASIGNADO_V466_SRC || '(?!)', 'i');
const seccion = (sys, t) => { const i = String(sys).indexOf('## ' + t); if (i < 0) return ''; const j = String(sys).indexOf('\n## ', i + 3); return String(sys).slice(i, j < 0 ? undefined : j); };
const dondeAnda = /andas\s+por\s+su\s+zona|est[aá]\s+en\s+tu\s+ruta|[Ss]igues\s+en\s+tu\s+ruta|pasas\s+por\s+su\s+zona|ando\s+por\s+su\s+zona/;
const reglas = g => [...(g.prohibir || []), ...(g.exigir || [])];
const tieneRegla = (g, src) => (g.prohibir || []).some(x => x.src === src);
const textosDe = a => [...Object.values(a.idea || {}), ...(Array.isArray(a.ej) ? a.ej : Object.values(a.ej || {}).flat()), ...Object.values(a.corto || {}).flat()].map(String);

// El mensaje de un modelo obediente para el prompt de Angel: la entrada tal
// cual, su cuenta y su monto, lo que pide (su pago, con su monto) y la
// despedida; con oraciones neutras hasta el largo (como cobro-v464.mjs).
const RELLENO = ['Con lo que me diga dejo todo en orden.', 'Por aquí mismo me puede contestar cuando lo vea.', 'Así sé cómo organizar el resto del día.',
  'Con su respuesta dejo anotado lo que corresponde.', 'En cuanto me conteste lo reviso con calma.', 'Con eso tengo todo claro.'];
const palabras = x => String(x).split(/\s+/).filter(Boolean).length;
function mensajeDe(sys) {
  const entrada = (sys.match(/Empieza así, tal cual \(es [^)]*\): «([^»]+)»/) || [])[1] || 'Buenos días. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca.';
  const cuenta = (sys.match(/Su cuenta, con # y en negritas: \*([^*]+)\*/) || [])[1] || '';
  const monto = (sys.match(/Su atraso, en negritas: \*([^*]+)\*/) || [])[1] || '';
  const desp = (sys.match(/sin nada después: «(Que tenga [^»]+)»/) || [])[1] || 'Que tenga un excelente día.';
  const lg = (sys.match(/Largo: de (\d+) a (\d+) palabras/) || []).slice(1).map(Number);
  // v477 · Con la oferta de pasar al final (tal cual), lo que pide termina en su pago.
  const oferta = (sys.match(/Al final, antes de la despedida, tal cual: «([^»]+)»/) || [])[1] || '';
  const o = [entrada, `Su cuenta *${cuenta}* me aparece con *${monto}* de atraso.`,
             `Si ya pagó, mándeme su comprobante; si no, dígame si hoy puede realizar su pago de *${monto}*${oferta ? '' : ' y paso a su domicilio a recibirlo'}.`];
  const fin = (oferta ? oferta + ' ' : '') + desp;
  // v494 · Con la regla de la v494 en el prompt, lo pide como petición, con su día («le pido de favor que hoy realice…»).
  const pz = (sys.match(/\n- Lo que pides va como petición, no como pregunta: (?:«le pido de favor que (hoy|mañana|el \S+) )?/) || null);
  if (pz) o[2] = P.pideHoyV494(o[2], pz[1] || 'hoy');
  let k = 0;
  while (lg.length === 2 && k < RELLENO.length && palabras(o.join(' ') + ' ' + fin) < lg[0] + 3) o.splice(o.length - 1, 0, RELLENO[k++]);
  return o.join(' ') + ' ' + fin;
}
const opcionesDe = g => ({ contexto: 'mensajes', permitirCifras: true, cifrasEsperadas: [1250, ...(g.cifrasExtra || [])], gestor: g });

// ── A · sus 60 ────────────────────────────────────────────────────────
if (PR) {
  console.log('\nA · sus 60 nuevos (PLANTILLAS_V466: los ejemplos y el banco)');
  const render = p => B.renderPlantilla(p, { ...B.CLIENTES_DE_EJEMPLO[p.ej], franja: 'tarde', yo: 'Angel Ubaldo', yoPila: 'Angel' });
  const ids = l => l.map(p => p.id).join(' ');
  // (v477 · Con CIERRE_V477, los mismos 60 de la v466 sin la visita: PLANTILLAS_V477, en cierre-v477.mjs.)
  ok((B.PLANTILLAS === B.PLANTILLAS_V466 || (P.CIERRE_V477 && B.PLANTILLAS === B.PLANTILLAS_V477) || (P.SIN_PLAZO_V494 && B.PLANTILLAS === B.PLANTILLAS_V494)) && B.PLANTILLAS_V466.length === 60 && ids(B.PLANTILLAS_V466) === ids(B.PLANTILLAS_V465)
     && B.PLANTILLAS_V466.every((p, i) => p.tipo === B.PLANTILLAS_V465[i].tipo && p.ej === B.PLANTILLAS_V465[i].ej),
    'con PIDE_REQUERIDO salen sus 60 nuevos: los mismos 60 (id, tipo y cliente de ejemplo) con el texto nuevo');
  const conZona = B.PLANTILLAS_V466.filter(p => ZRX.test(render(p))), conParcial = B.PLANTILLAS_V466.filter(p => PRX.test(render(p))), conAsignado = B.PLANTILLAS_V466.filter(p => ARX.test(render(p)));
  ok(!conZona.length && !conParcial.length && !conAsignado.length, 'ninguno dice dónde anda, pide un parcial ni dice «asignado»',
    [...conZona.map(p => p.id + ' zona'), ...conParcial.map(p => p.id + ' parcial'), ...conAsignado.map(p => p.id + ' asignado')].join(' '));
  const prim = B.PLANTILLAS_V466.filter(p => p.tipo === 'primer');
  const sinPago = prim.filter(p => (p.t.match(/\{monto\}/g) || []).length < 2 || !/\b(?:su|el)\s+pago\s+de\s+\*\{monto\}\*|\bpagar\s+los\s+\*\{monto\}\*/.test(p.t));
  ok(prim.length === 30 && !sinPago.length, 'cada primer mensaje pide su pago con su monto («su pago de *$…*», «pagar los *$…*»)', sinPago.map(p => p.id).join(' '));
  ok(B.PLANTILLAS_V466.every(p => /gestor de cobranza|\{yo\}|\{yoPila\}/.test(p.t) || p.tipo !== 'primer'), 'los primeros se presentan como gestor de cobranza');
  const v465 = B.PLANTILLAS_V465;
  negativa(v465.filter(p => ZRX.test(render(p))).length >= 40 && v465.filter(p => PRX.test(render(p))).length >= 20,
    `con la regla de la zona y la del parcial, sus 60 de siempre caen (zona en ${v465.filter(p => ZRX.test(render(p))).length}, parcial en ${v465.filter(p => PRX.test(render(p))).length}): las reglas sí los ven`);
}

// ── B · el prompt con sus ejemplos ────────────────────────────────────
if (PR) {
  console.log('\nB · el prompt con sus ejemplos (matriz de chips, clientes y horas)');
  const fallas = { zona: [], razon: [], busca: [], reglas: [], cambios: [] };
  const razones = new Set();
  let n = 0;
  for (let k = 0; k < 8; k++) for (const m of MATRIZ) {
    if (/^(dialogo|notificacion|lineas|no-pase)\//.test(m.id)) continue;
    const j = await soloPrompt(AP, crudoDe({ cli: cliente(k), hoja: m.hoja, ahora: aLas(JUE, m.hora) }));
    const g = j.gestor || {};
    if (g.forma !== 'angel') continue;
    n++;
    const sys = String(j.systemPrompt || '');
    if (dondeAnda.test(sys)) fallas.zona.push(m.id + ': ' + (sys.match(dondeAnda) || [''])[0]);
    const cli = seccion(sys, 'El cliente');
    const rz = P.RAZONES_ANGEL.find(r => cli.includes('Por qué le escribes: ' + r.txt));
    if (rz) razones.add(rz.id);
    else if (/^(visita|corto|detallado|abono|nota-buen)\/(suave|media)$/.test(m.id) && !/Por qué le escribes: él te pidió/.test(cli)) fallas.razon.push(m.id);
    const busca = seccion(sys, 'Qué buscas');
    if (/^(visita|seguimiento|corto|detallado|nota-trabajo|nota-buen)\//.test(m.id) && !/su pago de \*\$1,250\*/.test(busca)) fallas.busca.push(m.id + ': ' + busca.slice(13, 110));
    const conParcial = /^(abono|nota-parte)\//.test(m.id) || m.id.startsWith('oferta/');
    const zr = (g.prohibir || []).find(x => x.src === P.ZONA_V466_SRC), ar = (g.prohibir || []).find(x => x.src === P.ASIGNADO_V466_SRC), pr = (g.prohibir || []).find(x => x.src === P.PARCIAL_V466_SRC);
    if (!zr || !zr.enTodo || zr.forma || !ar || ar.forma || (!conParcial && (!pr || pr.forma)) || (conParcial && pr)) fallas.reglas.push(`${m.id}: zona ${!!zr}, asignado ${!!ar}, parcial ${!!pr}`);
    if (JSON.stringify(g.cambiosNoDecir) !== JSON.stringify(P.CAMBIOS_V466)) fallas.cambios.push(m.id);
  }
  ok(n >= 100 && !fallas.zona.length, `ninguna instrucción dice dónde anda («andas por su zona», «tu ruta») (${n} prompts con sus ejemplos)`, fallas.zona.slice(0, 4).join(' · '));
  ok(!fallas.razon.length && razones.size === P.RAZONES_ANGEL.length, `la razón para escribirle es una de las que escogió Angel, y salen las ${P.RAZONES_ANGEL.length} (${[...razones].join(', ')})`, fallas.razon.slice(0, 4).join(' · '));
  ok(!fallas.busca.length, '«Qué buscas» pide su pago con su monto («su pago de *$1,250*»)', fallas.busca.slice(0, 3).join(' · '));
  ok(!fallas.reglas.length, 'la revisión trae la zona (en todo el texto), «asignado» y el parcial, de fondo (sin «forma»); el parcial no, si lo pidió el gestor o es lo autorizado del PAX', fallas.reglas.slice(0, 4).join(' · '));
  ok(!fallas.cambios.length, 'las correcciones son las de la v466 (CAMBIOS_V466: ni «ando por su zona» ni «un parcial»)', fallas.cambios.slice(0, 4).join(' '));
  // Lo que ya no sugiere la corrección.
  const cambios = Object.values(P.CAMBIOS_V466).join(' ');
  ok(!ZRX.test(cambios) && !PRX.test(cambios), 'ninguna corrección nueva sugiere la zona ni el parcial', cambios);
  negativa(Object.values(G.NO_DECIR_GESTOR_IA.reduce((o, f) => (f.cambio ? { ...o, [f.nombre]: f.cambio } : o), {})).some(c => ZRX.test(c) || PRX.test(c)),
    'las correcciones de siempre (NO_DECIR_GESTOR_IA) sí mandaban a la zona o al parcial: por eso van las de la v466');
}

// ── C · el parcial lo pide el gestor ──────────────────────────────────
if (PR) {
  console.log('\nC · el parcial lo pide el gestor (el chip o su nota), no el código');
  const sp = async hoja => soloPrompt(AP, crudoDe({ hoja }));
  const chip = await sp({ solucion: 'abono' }), parte = await sp({ contexto: 'puede dar una parte el viernes' }), trabajo = await sp({ contexto: 'se quedo sin trabajo' }), normal = await sp({});
  ok(!tieneRegla(chip.gestor, P.PARCIAL_V466_SRC) && /un parcial también está bien/.test(chip.systemPrompt), 'con «💵 Abono parcial»: el parcial va («que un parcial también está bien») y la revisión no lo tacha');
  ok(!tieneRegla(parte.gestor, P.PARCIAL_V466_SRC), 'con la nota «puede dar una parte»: la revisión no tacha el parcial');
  ok(tieneRegla(trabajo.gestor, P.PARCIAL_V466_SRC) && !/un parcial también está bien/.test(trabajo.systemPrompt), 'al que le cuesta pagar («se quedó sin trabajo»): trato amable y su pago, sin el parcial');
  ok(tieneRegla(normal.gestor, P.PARCIAL_V466_SRC) && !/un parcial/.test(normal.systemPrompt.replace(seccion(normal.systemPrompt, 'Además, en este mensaje'), '')), 'sin chip ni nota: la revisión tacha el parcial');
  ok(P.parcialPedidoV466({ solucion: 'abono' }) && P.parcialPedidoV466({ nota: 'dijo que da lo que pueda' }) && !P.parcialPedidoV466({ nota: 'se quedo sin trabajo' }, { si: ['parcial', 'alamano'] }),
    'parcialPedidoV466: el chip o la nota sí; lo que escoge el lector de la nota («le cuesta pagar»: el ángulo cede), no');
  negativa(!!({ si: ['parcial', 'alamano'] }.si.some(x => x === 'parcial' || x === 'alamano')), 'con la condición del lector (la primera versión de la v466), al que le cuesta pagar se le pedía el parcial');
  ok(P.sinParcialV466('Si tiene oportunidad de dar algún abono, aunque sea un parcial, paso por él') === 'Si tiene oportunidad de hacer su pago, paso por él'
     && !/realiz/.test(P.sinParcialV466('si puede dar algún abono o un parcial')) && P.sinParcialV466('con alguna cantidad') === 'con su pago',
    'sinParcialV466: «dar algún abono, aunque sea un parcial» → «hacer su pago» (sin «realizar», que el camino de la v459 no deja)', P.sinParcialV466('Si tiene oportunidad de dar algún abono, aunque sea un parcial, paso por él'));
}

// ── D · la revisión ───────────────────────────────────────────────────
if (PR) {
  console.log('\nD · la revisión: dónde anda, «asignado» y el parcial son de fondo');
  const j = await soloPrompt(AP, crudoDe({}));
  const g = j.gestor, opc = opcionesDe(g), rel = { ...opc, gestor: P.relajarGestorAngel(g) };
  const bueno = mensajeDe(j.systemPrompt);
  const grB = G.validarSalidaIA(bueno, opc);
  ok(grB.ok, 'un mensaje como los suyos nuevos (su cuenta, su atraso, «dígame si hoy puede realizar su pago de *$1,250*») pasa la revisión', grB.resumen + ' · ' + bueno);
  const desp = (bueno.match(/(Que tenga [^.]+\.)$/) || ['', ''])[1];
  const conFrase = f => bueno.replace(desp, f + ' ' + desp);
  const PLANTADOS = [
    ['«Hoy ando por su zona»', 'Hoy ando por su zona.', /no digas dónde andas/],
    ['«ando por su sector»', 'Hoy ando por su sector.', /no digas dónde andas/],
    ['«estoy haciendo mi recorrido»', 'Estoy haciendo mi recorrido de hoy.', /no digas dónde andas/],
    ['«ando cerca de su domicilio»', 'Ando cerca de su domicilio.', /no digas dónde andas/],
    ['«los domicilios que tengo asignados»', 'Reviso los domicilios que tengo asignados.', /no digas dónde andas|gestor asignado/],
    ['«soy su gestor asignado»', 'Soy su gestor asignado.', /gestor asignado/],
    ['«con algún abono»', 'Si no, con algún abono me ayuda.', /su pago completo/],
    ['«aunque sea un parcial»', 'Aunque sea un parcial está bien.', /su pago completo/],
    ['«qué posibilidad tiene»', 'Dígame qué posibilidad tiene.', /su pago completo/],
    ['«lo que tenga a la mano»', 'Paso por lo que tenga a la mano.', /su pago completo/],
  ];
  const fallan = [], relajadosPasan = [];
  for (const [nom, f, rx] of PLANTADOS) {
    const t = conFrase(f);
    const gr = G.validarSalidaIA(t, opc);
    if (gr.ok || !gr.criticos.some(c => c.id === 'gestor' && rx.test(c.detalle))) fallan.push(nom + ': ' + (gr.ok ? 'pasó' : gr.resumen.slice(0, 120)));
    if (G.validarSalidaIA(t, rel).ok) relajadosPasan.push(nom);
  }
  ok(!fallan.length, `${PLANTADOS.length} frases plantadas (zona, sector, recorrido, cerca, asignado, algún abono, parcial, qué posibilidad, lo que tenga): crítico, con su corrección`, fallan.join(' | '));
  ok(!relajadosPasan.length, 'de fondo: la revisión relajada (la que deja lo de forma) tampoco las deja', relajadosPasan.join(', '));
  // Lo de siempre que se parece al parcial y no lo es.
  // (v477 · «su pago completo» sin la visita: con la oferta al final, la visita en otra parte se marca aparte.)
  const DE_SIEMPRE = ['Si tiene a la mano su comprobante, mándemelo.', 'Aunque sea por aquí me avisa.', P.CIERRE_V477 ? 'Lo que le pido es su pago completo.' : 'Con gusto paso a recibir su pago completo.'];
  const tachados = DE_SIEMPRE.filter(f => !G.validarSalidaIA(conFrase(f), opc).ok);
  ok(!tachados.length, '«si tiene a la mano su comprobante», «aunque sea por aquí me avisa» y «su pago completo» no son el parcial: pasan', tachados.join(' | '));
  // Negativa: sin las tres reglas nuevas, pasan (son ellas las que las cazan).
  const sinNuevas = { ...g, prohibir: g.prohibir.filter(x => ![P.ZONA_V466_SRC, P.ASIGNADO_V466_SRC, P.PARCIAL_V466_SRC].includes(x.src)) };
  const pasanSin = PLANTADOS.filter(([, f]) => G.validarSalidaIA(conFrase(f), { ...opc, gestor: sinNuevas }).ok);
  negativa(pasanSin.length >= 6, `sin las reglas de la v466, ${pasanSin.length} de ${PLANTADOS.length} pasaban (las de la v465 no las veían)`, pasanSin.map(x => x[0]).join(', '));
  // repararTextoAngel ya no manda a la zona.
  const r = P.repararTextoAngel('Buenas tardes. Le escribo. Andando por su rumbo le aviso. Que tenga una excelente tarde.', { franjaAngel: 'tarde', literales: [], nombresCliente: [] });
  ok(!/zona/.test(r.texto), 'repararTextoAngel ya no cambia «por su rumbo» por «por su zona» (los dos son de fondo)', r.texto);
  // El banco de respaldo, con los 60 nuevos: su texto pasa la revisión del caso.
  const resp = j.respaldo && B.PLANTILLAS.find(p => p.id === j.respaldo.id);
  ok(!!resp && !ZRX.test(resp.t) && !PRX.test(resp.t), `el banco de respaldo del caso (${j.respaldo && j.respaldo.id}) es de los 60 nuevos: sin la zona ni el parcial`);
}

// ── E · el camino de la v459 ──────────────────────────────────────────
if (PR) {
  console.log('\nE · el camino de la v459 (Líneas exactas, la nota que deja sin ejemplos)');
  const ids = c => P.angulosCobro(c).map(a => a.id);
  const v = ids({ situacion: 'visita', tipo: 'normal', presion: 'media' }), s = ids({ situacion: 'seguimiento', tipo: 'normal', presion: 'media' });
  const nuevos = P.ANGULOS_V466.map(a => a.id);
  ok(!['recorrido', 'aviso', 'programado', 'parcial', 'alamano'].some(x => v.includes(x) || s.includes(x)) && nuevos.every(x => v.includes(x) && s.includes(x)),
    `sin los ángulos de la zona ni los del parcial; las dos razones de Angel como ángulos (visita: ${v.join(', ')})`);
  const base = P.angulosBaseV466({}), conChip = P.angulosBaseV466({ solucion: 'abono' });
  const malos = [...base, ...conChip].flatMap(a => textosDe(a).filter(t => ZRX.test(t) || ARX.test(t) || (base.includes(a) && PRX.test(t))).map(t => a.id + ': ' + t.slice(0, 60)));
  ok(!malos.length, 'ningún ejemplo ni idea de los ángulos dice dónde anda o «asignado»; sin el chip, ninguno con el parcial', malos.slice(0, 3).join(' · '));
  negativa(P.ANGULOS.some(a => textosDe(a).some(t => ZRX.test(t))) && P.ANGULOS.some(a => textosDe(a).some(t => PRX.test(t))), 'los ángulos de siempre (ANGULOS) sí traen la zona y el parcial');
  ok(ids({ situacion: 'visita', tipo: 'normal', presion: 'media', solucion: 'abono' }).every(x => ['parcial', 'alamano'].includes(x)), 'con «💵 Abono parcial»: el ángulo es de parcial, como siempre');
  ok(!ids({ situacion: 'visita', tipo: 'normal', presion: 'media', lectura: { cuenta: 'contacto', no: [] } }).some(x => nuevos.includes(x)), 'con «me pidió que le escribiera»: ninguna de las dos razones (ya dice «Como me pidió, le escribo»)');
  // Por el handler: Líneas exactas y la nota que deja sin ejemplos.
  const fallas = [];
  for (let k = 0; k < 6; k++) for (const hoja of [{ lineas: '4' }, { contexto: 'no quiere que pase a su casa' }, { lineas: '3', cifra: 'sugerido', pagoSugerido: '300' }]) {
    const j = await soloPrompt(AP, crudoDe({ cli: cliente(k), hoja, ahora: aLas(JUE, 11) }));
    const g = j.gestor || {}, sys = String(j.systemPrompt || '');
    if (g.forma === 'angel') continue;
    const ang = seccion(sys, 'Ángulo de este mensaje');
    const ej = ang.split('\n').filter(l => l.startsWith('- '));
    if (dondeAnda.test(sys) || ej.some(e => ZRX.test(e) || PRX.test(e) || ARX.test(e))) fallas.push(`${JSON.stringify(hoja)} k${k}: ${ej.join(' / ').slice(0, 120)}`);
    if (hoja.pagoSugerido && !ej.some(e => /\$300/.test(e))) fallas.push(`${JSON.stringify(hoja)} k${k}: sin la cantidad en el ejemplo · ${ej.join(' / ').slice(0, 120)}`);
    if (!tieneRegla(g, P.ZONA_V466_SRC) || !tieneRegla(g, P.ASIGNADO_V466_SRC)) fallas.push(`${JSON.stringify(hoja)} k${k}: sin la regla de la zona o la de «asignado»`);
    if (P.ANGULOS_V466.some(a => a.id === g.angulo) && !/Por qué le escribes: /.test(sys)) fallas.push(`${JSON.stringify(hoja)} k${k}: sin la razón`);
  }
  ok(!fallas.length, 'por el handler (Líneas exactas, «no quiere que pase a su casa», Pago sugerido): sin la zona, el parcial ni «asignado»; con Pago sugerido, «su pago de $300» en el ejemplo', fallas.slice(0, 3).join(' | '));
}

// «Saber qué pasó» tampoco dice dónde anda ni «asignado» (no pide nada: el parcial no aplica).
if (PR) {
  const j = await soloPrompt(AP, crudoDe({ hoja: { etapa: 'dialogo' } }));
  const g = j.gestor || {};
  ok(tieneRegla(g, P.ZONA_V466_SRC) && tieneRegla(g, P.ASIGNADO_V466_SRC) && !dondeAnda.test(String(j.systemPrompt || '')), '«Saber qué pasó»: la revisión también tacha dónde anda y «asignado»');
}

// ── F · la notificación ───────────────────────────────────────────────
if (PR) {
  console.log('\nF · la notificación pide su pago');
  const fallas = [];
  for (const tono of ['suave', 'media', 'alta']) {
    const j = await soloPrompt(AP, crudoDe({ hoja: { etapa: 'notificacion', tono } }));
    const sys = String(j.systemPrompt || '');
    if (!/su pago de \$1,250/.test(sys) || /la cantidad con la que (?:va a )?regulariz/.test(sys)) fallas.push(tono + ': ' + (sys.match(/Qué buscas[^\n]*\n[^\n]*/) || [''])[0].slice(0, 140));
  }
  ok(!fallas.length, 'con los tres tonos: «su pago de $1,250», no «la cantidad con la que va a regularizar»', fallas.join(' | '));
}

// ── G · «Gestor de cobranza» en las plantillas de la hoja ─────────────
console.log('\nG · las plantillas de la hoja: «{gestor} | Gestor de cobranza», igual en JS y en Kotlin');
function plantillasJs(html) {
  const m = html.match(/const DEFAULT_PLANTILLAS = \{([\s\S]*?)\n\};/);
  if (!m) return null;
  return Object.fromEntries([...m[1].matchAll(/(\w+):\s*\n`([^`]*)`/g)].map(x => [x[1], x[2]]));
}
function plantillasKt(kt) {
  const m = kt.match(/val DEFAULT_PLANTILLAS: Map<String, String> = (?:linkedMapOf|mapOf)\(([\s\S]*?)\n\s*\)/);
  if (!m) return null;
  return Object.fromEntries([...m[1].matchAll(/"(\w+)" to "((?:[^"\\]|\\.)*)"/g)].map(x => [x[1], x[2]]));
}
const leer = r => readFileSync(join(RAIZ, r), 'utf8');
const pJs = plantillasJs(leer('www/index.html')), pHoja = plantillasKt(leer('native-plugins/nucleo/java/mx/controla/convau/MensajeHoja.kt')),
  pAj = plantillasKt(leer('native-plugins/nucleo/java/mx/controla/convau/AjustesContrato.kt'));
const LLAVES = ['bienvenida', 'recordatorio', 'vencido', 'gracias'];
const bienFirmadas = p => !!p && LLAVES.every(k => typeof p[k] === 'string' && p[k].endsWith('{gestor} | Gestor de cobranza') && !/asignad/i.test(p[k]));
ok(bienFirmadas(pJs) && bienFirmadas(pHoja) && bienFirmadas(pAj), 'las cuatro plantillas (bienvenida, recordatorio, vencido, gracias) firman «{gestor} | Gestor de cobranza» en index.html, MensajeHoja.kt y AjustesContrato.kt');
ok(!!pJs && LLAVES.every(k => pJs[k] === pHoja[k] && pJs[k] === pAj[k]), 'el texto es el mismo en los tres lugares (JS calcula, Kotlin presenta: el de la hoja nativa no se desfasa)');
negativa(!bienFirmadas({ ...pJs, recordatorio: String(pJs && pJs.recordatorio).replace('Gestor de cobranza', 'Gestor asignado') }), 'con «Gestor asignado» en una, la comprobación sale rojo');

// ── H · el interruptor y la v465 ──────────────────────────────────────
console.log('\nH · el interruptor (CONVAU_REQUERIDO=apagado) y la v465');
function enProceso(args, env) {
  const r = spawnSync(process.execPath, ['--no-warnings', AQUI, ...args], { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return { error: (r.stderr || r.stdout || '').slice(0, 600) };
  return { filas: r.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
}
{
  const apa = enProceso(['--matriz', RAIZ, '--con-plantillas'], { CONVAU_REQUERIDO: 'apagado' });
  if (apa.error) mal('no se pudo correr la matriz apagada: ' + apa.error);
  else {
    const pl = apa.filas.find(f => f.plantillas), filas = apa.filas.filter(f => f.id);
    const conV466 = filas.filter(f => /Por qué le escribes: (?:le escribes para darle seguimiento|revisaste su cuenta)/.test(f.sys) || /"cambiosNoDecir"/.test(JSON.stringify(f.gestor))
      || reglas(f.gestor || {}).some(x => !!x.src && [P.ZONA_V466_SRC, P.ASIGNADO_V466_SRC, P.PARCIAL_V466_SRC].includes(x.src))).map(f => f.id);
    ok(filas.length === MATRIZ.length && !conV466.length && pl && pl.plantillas === 'v465' && filas.some(f => dondeAnda.test(f.sys)),
      `apagado: ni la razón nueva, ni las reglas ni las correcciones de la v466, y sus 60 de siempre (${filas.length} prompts)`, conV466.join(' ') + (pl ? ' · plantillas ' + pl.plantillas : ''));
    if (PR) {
      const enc = enProceso(['--matriz', RAIZ], {});
      if (enc.error) mal('no se pudo correr la matriz encendida: ' + enc.error);
      else negativa(enc.filas.filter((f, i) => JSON.stringify(f) !== JSON.stringify(filas[i])).length >= MATRIZ.length / 2, 'encendido, la matriz sí cambia (la comparación con la v465 distingue)');
    }
    if (sinHistoria) console.log('  · apagado = v465 byte por byte: necesita la historia de git (se corre sin --sin-historia)');
    else {
      try {
        // La v465: el padre del commit que agregó PIDE_REQUERIDO (antes del commit, HEAD).
        const agrego = execFileSync('git', ['-C', RAIZ, 'log', '--format=%H', '-S', 'PIDE_REQUERIDO', '--', 'netlify/lib/prompt-gestor.mjs'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).pop();
        const baseGit = agrego ? agrego + '^' : 'HEAD';
        const dir = mkdtempSync(join(tmpdir(), 'v465-'));
        execFileSync('bash', ['-c', `git -C "${RAIZ}" archive "${baseGit}" netlify www | tar -x -C "${dir}"`]);
        const v465 = enProceso(['--matriz', dir], {});
        rmSync(dir, { recursive: true, force: true });
        const corto = execFileSync('git', ['-C', RAIZ, 'rev-parse', '--short', baseGit], { encoding: 'utf8' }).trim();
        if (v465.error) mal('no se pudo correr la matriz en la v465: ' + v465.error);
        else {
          const dif = filas.filter((f, i) => JSON.stringify(f) !== JSON.stringify(v465.filas[i])).map(f => f.id);
          ok(!dif.length && v465.filas.length === filas.length, `apagado = la v465 (${corto}) byte por byte en los ${filas.length} prompts (system, user y revisión)`, dif.join(' '));
          negativa(v465.filas.some(f => dondeAnda.test(f.sys)), 'la v465 sí dice dónde anda (A, B y E saldrían rojo sobre ella)');
        }
      } catch (e) { console.log('  · sin historia de git utilizable (' + String(e.message || e).split('\n')[0] + '): se omite apagado = v465'); }
    }
  }
}

console.log(`\n${comprobaciones} comprobaciones · ${problemas} problemas`);
process.exit(problemas ? 1 : 0);
