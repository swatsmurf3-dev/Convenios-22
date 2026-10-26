// ─────────────────────────────────────────────────────────────────────
// sin-plazo-v494.mjs — v494: lo que pide no deja abierto otro día. Sin red.
//
// Angel (26-oct): «recibí comentarios de compañeros que tal vez en la forma que
// se dicen, les dejo apertura a darles algún plazo o a tener algún acuerdo
// conmigo de pagar otro día». Hasta la v493 lo que pedía era una pregunta
// («dígame si hoy puede realizar su pago de *$1,250*», en sus 60), la
// oferta de pasar se sujetaba a lo que el cliente tuviera o contestara («Si
// requiere o está en su disponibilidad dar algún abono…», «Dependiendo de lo que
// me confirme…») y algunas frases daban por buena cualquier respuesta. Desde la
// v494 (SIN_PLAZO_V494 en netlify/lib/prompt-gestor.mjs) lo que pide es una
// petición para hoy («le pido de favor que hoy realice su pago de *$1,250*»), la
// oferta de pasar se sujeta a lo que le quede más fácil (OFERTAS_V494) y esas
// frases salen. Esto comprueba:
//   A · sus 60 (sinPlazoV494, PLANTILLAS_V494): ninguno con la pregunta ni con lo
//       que abre otro día; uno a uno, una sola petición y el mismo monto; solo
//       cambia lo que pide y las cuatro frases que salen; su huella se reconoce
//       antes y después (lo ya mandado sigue contando); pasan la verificación
//       del banco; pideHoyV494 caso por caso (y no toca lo que no conoce)
//   B · las ofertas: sin «algún abono», sin su disponibilidad ni lo que conteste;
//       rotan sin repetir; con el día de la nota o de noche; se quitan de lo ya
//       mandado
//   C · el prompt, por el servidor (armar-prompt), en una matriz de chips: la
//       petición con su día y su monto (Alta, la suya; el sugerido y lo
//       autorizado, «lo realice»), la regla de forma en la revisión y lo que
//       repara, sus ejemplos sin la pregunta, la oferta nueva; sin nada de esto
//       con el chip «Abono parcial» o la oración propia de la nota; con el
//       seguimiento de otro día (v493), las dos cosas
//   D · la revisión y el arreglo: el obediente pasa; la pregunta no, y el código
//       la cambia por la petición (también «¿me confirma…?» y con el día de la
//       nota); «Cualquiera de esas opciones está bien» y «Dependiendo de lo que
//       me confirme…» salen; «qué día puede» queda de forma; lo que no abre
//       nada no se marca
//   E · el banco de respaldo: sin la pregunta, con la petición y la oferta nueva;
//       en el de otro día, la petición con su monto
//   F · lo de antes: «Saber qué pasó» igual encendido y apagado
//   G · el interruptor: con CONVAU_PLAZO=apagado, A a E salen rojo; con la v477
//       apagada también se apaga; y con la historia de git (sin --sin-historia),
//       apagado = la versión anterior byte por byte en toda la matriz
// y negativas que TIENEN que salir rojo.
//
// Uso: node herramientas/sin-plazo-v494.mjs [--sin-historia]   (sale con 1 si algo falla)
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
// Octubre de 2026 en Monterrey (UTC−6). Francisco paga los lunes; el jueves 8 se
// le escribe (y, con el historial, el lunes 5 ya se le había escrito).
const aLas = (fecha, hora) => Date.parse(fecha + 'T00:00:00-06:00') + Math.round(hora * 3600e3);
const LUN = '2026-10-05', JUE = '2026-10-08';
const TEL = '8345550068', CUENTA = '01-01-09300-1774740', CLAVE = '-KV494';
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', presion: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor', cifra: 'requerido',
               escena: 'visita', resultado: 'hoy', contexto: '', oferta: '', telContacto: '', lineas: '', montoManual: '1250', atraso: '', pagoSugerido: '' };
const cliente = (extra = {}) => ({ nombre: 'FRANCISCO JAVIER RAMIREZ LUNA', numCliente: CUENTA, cuotaSemanal: 625, numeroPagos: 52, pagosRealizados: 38, tipo: '',
                                    fechaInicio: '2026-01-05', calidadPagoManual: 'regular', telefono: TEL, diaPago: 'Lunes', ...extra });
const TXT_LUN = 'Buenos días, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Le doy seguimiento a la cuenta *#01-01-09300-1774740*, que todavía me aparece con un atraso de *$1,250*. Si ya realizó su pago, envíeme el comprobante; si todavía no, dígame si hoy puede cubrir su pago de *$1,250*. Si tiene la disponibilidad de dar algún abono, puedo pasar a su domicilio a recibirlo. ¡Que tenga buen día!';
const sello = t => '@' + Math.floor(t / 60e3).toString(36);
const turno = (texto, t) => ({ quien: 'gestor', texto, fecha: t });
const memoriaCon = (turnos, sellos = turnos.map(t => t.fecha - 60e3), ids = 'p10.p19.p04') => ({
  [`iaHistorial:tel:${TEL}`]: JSON.stringify(turnos),
  [`iaPalancas:${CLAVE}`]: JSON.stringify([[`angel-ej:${ids}.${sellos.map(sello).join('.')}`]]),
});
const H_LUN = () => [turno(TXT_LUN, aLas(LUN, 11) + 60e3)];
const crudoDe = ({ cli = cliente(), hoja = {}, ahora = aLas(JUE, 11), memoria = {} } = {}) =>
  ({ v: 1, tipo: 'cobranza', cliente: cli, clave: CLAVE, hoja: { ...HOJA, ...hoja, ...(hoja.tono ? { presion: hoja.tono } : {}) },
     gestor: { nombre: 'Angel Ubaldo', zona: 'America/Monterrey', ahora }, memoria, compromisos: {}, build: 'sin-plazo-v494' });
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
    X: await import(de(raiz, 'netlify/lib/ejemplos-angel.mjs')),
    G: await import(de(raiz, 'www/ia-guardrail.js')),
    E: await import(de(raiz, 'www/ia-entrada.js')),
    AP: await import(de(raiz, 'netlify/functions/armar-prompt.mjs')),
  };
}
async function soloPrompt(AP, crudo) {
  const r = await conReloj(crudo.gestor.ahora, () => AP.handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, solo_prompt: true }) }));
  return JSON.parse(r.body);
}

// ── La matriz (C, F y G) ──────────────────────────────────────────────
// `pz`: si lleva la petición de la v494 (y con qué); `dia`: el de la petición.
const CAMPANA = 'Campaña de regularización: regulariza hoy con $1,628';
const MATRIZ = [
  { id: 'visita/suave', hoja: { tono: 'suave' }, hora: 11, pz: 'monto', dia: 'hoy' },
  { id: 'visita/media', hoja: {}, hora: 11, pz: 'monto', dia: 'hoy' },
  { id: 'visita/alta', hoja: { tono: 'alta' }, hora: 11, pz: 'alta', dia: 'hoy' },
  { id: 'no-se-si-pago', hoja: { etapa: 'seguimiento' }, hora: 11, pz: 'monto', dia: 'hoy' },
  { id: 'tarde', hoja: {}, hora: 16, pz: 'monto', dia: 'hoy' },
  { id: 'noche', hoja: {}, hora: 20, pz: 'monto', dia: 'mañana' },
  { id: 'corto', hoja: { extension: 'corto' }, hora: 11, pz: 'monto', dia: 'hoy' },
  { id: 'detallado', hoja: { extension: 'detallado' }, hora: 11, pz: 'monto', dia: 'hoy' },
  { id: 'sugerido', hoja: { cifra: 'sugerido', pagoSugerido: '600' }, hora: 11, pz: 'lo', dia: 'hoy' },
  { id: 'pax', hoja: { oferta: 'Liquida con $3,500 en una sola exhibición' }, hora: 11, pz: 'lo', dia: 'hoy' },
  { id: 'campana', hoja: { oferta: CAMPANA }, hora: 11, pz: 'campana', dia: 'hoy' },
  { id: 'nota-viernes', hoja: { contexto: 'el viernes paso por su casa' }, hora: 11, pz: 'monto', dia: 'el viernes' },
  { id: 'otro-dia', hoja: {}, hora: 11, hilo: 'lunes', pz: 'monto', dia: 'hoy' },
  { id: 'mismo-dia', hoja: {}, hora: 11, hilo: 'hoy', pz: 'monto', dia: 'hoy' },
  // Sin la petición de la v494: lo escogió el gestor (su chip) o manda la oración de la nota.
  { id: 'abono-parcial', hoja: { solucion: 'abono' }, hora: 11, pz: null },
  { id: 'nota-oferta', hoja: { contexto: 'pidió que le revisara una oferta' }, hora: 11, pz: null },
  // «Saber qué pasó»: su propio prompt, sin los ejemplos.
  { id: 'dialogo', hoja: { etapa: 'dialogo' }, hora: 11, pz: null },
];
function memoriaDeFila(k) {
  if (k.hilo === 'lunes') return memoriaCon(H_LUN());
  if (k.hilo === 'hoy') return memoriaCon([turno(TXT_LUN, aLas(JUE, k.hora) - 90 * 60e3)]);
  return {};
}
const crudoDeFila = k => crudoDe({ hoja: k.hoja, ahora: aLas(JUE, k.hora), memoria: memoriaDeFila(k) });

if (process.argv[2] === '--matriz') {
  process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'prueba-sin-red';
  const M = await cargar(process.argv[3]);
  for (const k of MATRIZ) {
    const j = await soloPrompt(M.AP, crudoDeFila(k));
    process.stdout.write(JSON.stringify({ id: k.id, sys: j.systemPrompt, user: j.userPrompt, gestor: j.gestor, palancas: j.palancas, respaldo: j.respaldo || null }) + '\n');
  }
  // (Que llegue todo lo escrito antes de salir: con la salida a una tubería, process.exit() corta lo que quedó en cola.)
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// ── Lo común ──────────────────────────────────────────────────────────
const sinHistoria = process.argv.includes('--sin-historia');
// (G: A a E aunque el interruptor esté apagado, para que salgan rojo.)
const forzar = process.argv.includes('--forzar-reglas');
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'prueba-sin-red';
const { P, B, G, E, AP } = await cargar(RAIZ);
let comprobaciones = 0, problemas = 0;
const bien = m => { comprobaciones++; console.log('  ✓ ' + m); };
const mal = m => { comprobaciones++; problemas++; console.log('  ✗ ' + m); };
const ok = (cond, m, detalle) => cond ? bien(m) : mal(m + (detalle ? ' · ' + detalle : ''));
const negativa = (salioRojo, m, detalle) => ok(salioRojo, 'negativa: ' + m, detalle);
const ON = !!P.SIN_PLAZO_V494;
const reglas = ON || forzar;
if (!reglas) console.log('· SIN_PLAZO_V494 está apagado en este proceso (CONVAU_PLAZO=apagado o el interruptor en false): solo se prueba el interruptor (G).');
const RX = new RegExp(P.PLAZO_V494_SRC || '(?!)', 'iu');
const PIDE = P.PIDE_V494 || 'le pido de favor que';
const PREGUNTA = /\b(?:d[ií]game|me\s+confirma)\s+si\s+(?:hoy\s+)?(?:puede|le\s+es\s+posible)/i;
const criticos = gr => (gr.criticos || []).map(r => r.id + ': ' + String(r.detalle || '').slice(0, 260)).join(' | ');
const seccion = (sys, nombre) => { const i = String(sys || '').indexOf('## ' + nombre); if (i < 0) return ''; const j = sys.indexOf('\n## ', i + 3); return sys.slice(i, j < 0 ? undefined : j); };
const oraciones = t => String(t || '').split(/(?<=[.!?…])\s+/).map(x => x.trim()).filter(Boolean);
const opcionesDe = (crudo, gestor) => {
  const { entrada } = E.desdeCrudoIA(crudo);
  const receta = AP.recetaDelTelefono(entrada);
  const extra = Array.isArray(gestor.cifrasExtra) ? gestor.cifrasExtra : [];
  return { ...receta.opciones, gestor, cifrasEsperadas: [...(receta.opciones.cifrasEsperadas || []), ...extra], ...(extra.length ? { permitirCifras: true } : {}),
           lineasEsperadas: 0, situacion: receta.opciones.situacion || (entrada.opciones || {}).etapa };
};

// ── A · sus 60 ────────────────────────────────────────────────────────
if (reglas) {
  console.log('\nA · sus 60 (sinPlazoV494, PLANTILLAS_V494)');
  const V494 = B.PLANTILLAS_V494 || [], V477 = B.PLANTILLAS_V477 || [];
  ok(V494.length === 60 && V494.map(p => p.id).join() === V477.map(p => p.id).join() && (!ON || B.PLANTILLAS === V494),
    'los mismos 60 (id, tipo y cliente de ejemplo), y son los que salen');
  const abiertos = V494.filter(p => RX.test(p.t) || PREGUNTA.test(p.t)).map(p => p.id);
  ok(!abiertos.length, 'ninguno de sus 60 pregunta si puede ni deja abierto otro día', abiertos.join(' '));
  negativa(V477.filter(p => RX.test(p.t)).length >= 50, `en la v477, ${V477.filter(p => RX.test(p.t)).length} de 60 lo dejaban abierto`);
  const sinUna = V494.filter(p => (p.t.match(new RegExp(PIDE, 'g')) || []).length !== 1).map(p => p.id);
  ok(!sinUna.length, `los 60, con una sola petición («${PIDE} hoy…»)`, sinUna.join(' '));
  const montoCambia = V494.filter(p => (p.t.match(/\{monto\}/g) || []).length !== (V477.find(x => x.id === p.id).t.match(/\{monto\}/g) || []).length).map(p => p.id);
  ok(!montoCambia.length, 'el mismo monto que antes en cada uno', montoCambia.join(' '));
  // Lo que cambia: la oración de lo que pide y las cuatro que salen; lo demás, tal cual.
  const SALEN = [/^Cualquiera de esas opciones está bien/, /^No quiero hacerle perder tiempo/, /^Con que me confirme cómo vamos/, /^Dígame si hoy puede realizar su pago/];
  const deMas = [];
  for (const p of V494) {
    const a = oraciones(V477.find(x => x.id === p.id).t), n = oraciones(p.t);
    const quitadas = a.filter(o => !n.includes(o)), puestas = n.filter(o => !a.includes(o));
    // (p19 y s03: la pregunta con otras palabras, «solamente necesito saber…», en la oración del comprobante.)
    const esLaPregunta = o => PREGUNTA.test(o) || /solamente necesito saber/.test(o);
    if (quitadas.some(o => !esLaPregunta(o) && !SALEN.some(rx => rx.test(o)) && !/organizarme/.test(o))) deMas.push(p.id + ' (quita ' + quitadas.filter(o => !esLaPregunta(o)).join(' ‖ ') + ')');
    if (puestas.some(o => !o.includes(PIDE))) deMas.push(p.id + ' (pone ' + puestas.filter(o => !o.includes(PIDE)).join(' ‖ ') + ')');
  }
  ok(!deMas.length, 'solo cambia la oración de lo que pide y salen las cuatro frases; lo demás, tal cual', deMas.join(' | '));
  const T = id => (V494.find(p => p.id === id) || {}).t || '';
  ok(/Si sigue pendiente, le pido de favor que hoy realice su pago de \*\{monto\}\*\./.test(T('p13')) && !/Cualquiera de esas opciones/.test(T('p13'))
     && !/solamente necesito saber/.test(T('p19')) && /si todavía no ha podido, le pido de favor que hoy realice su pago de \*\{monto\}\*\./.test(T('p19'))
     && !/No quiero hacerle perder tiempo/.test(T('s13')) && !/Con que me confirme/.test(T('s27')) && !/organizarme/.test(T('s16')),
    'p13 y p19 piden su pago; s13 y s27 sin la frase del final; s16 sin «para organizarme»');
  // La huella: lo ya mandado con la v477 y lo que manda la v494 se reconocen igual (el seguimiento lo cuenta).
  const d = id => ({ ...B.CLIENTES_DE_EJEMPLO[(V494.find(p => p.id === id) || {}).ej], franja: 'tarde', anteriorHoy: true, minutos: 0, yo: 'Angel Ubaldo', yoPila: 'Angel' });
  const sinHuella = V494.filter(p => B.idDeTexto(B.renderPlantilla(p, d(p.id))) !== p.id || B.idDeTexto(B.renderPlantilla(V477.find(x => x.id === p.id), d(p.id))) !== p.id).map(p => p.id);
  ok(!sinHuella.length, 'su huella se reconoce en la v494 y en lo ya mandado con la v477', sinHuella.join(' '));
  const malV = V494.map(p => [p.id, B.verificarTextoBanco(B.renderPlantilla(p, d(p.id)), d(p.id), p.tipo)]).filter(([, v]) => v.length).map(([id, v]) => id + ': ' + v.join(' · '));
  ok(!malV.length, 'los 60 pasan la verificación del banco', malV.join(' | '));
  const md = (() => { try { return readFileSync(join(RAIZ, 'herramientas/banco-angel-ejemplos-v494.md'), 'utf8'); } catch (e) { return ''; } })();
  const entradas = md.split(/\n## /).slice(1);
  ok(entradas.length === 60 && entradas.every(x => x.includes(PIDE) && !/d[ií]game si hoy|me confirma si hoy/i.test(x)),
    'herramientas/banco-angel-ejemplos-v494.md: sus 60 con la petición (banco-angel.mjs lo compara palabra por palabra)');
  // pideHoyV494, caso por caso.
  const casos = [
    ['si todavía no, dígame si hoy puede realizar su pago de *$1,250*.', 'si todavía no, le pido de favor que hoy realice su pago de *$1,250*.'],
    ['y si todavía no, ¿me confirma si hoy puede realizarlo?', 'y si todavía no, le pido de favor que hoy lo realice.'],
    ['Dígame si hoy le es posible realizar su pago.', 'Le pido de favor que hoy realice su pago.'],
    ['dígame si hoy puede ponerse al corriente con su pago de *$709*.', 'le pido de favor que hoy se ponga al corriente con su pago de *$709*.'],
    ['dígame si hoy puede dejar cubierto su pago de *$514*.', 'le pido de favor que hoy deje cubierto su pago de *$514*.'],
    ['dígame si hoy puede pagar los *$514*.', 'le pido de favor que hoy pague los *$514*.'],
    ['dígame si el viernes puede cubrirlo.', 'le pido de favor que el viernes lo cubra.'],
    ['solamente necesito saber si hoy puede realizarlo.', 'le pido de favor que hoy lo realice.'],
    ['dígame si hoy mismo puede cubrir su pago completo.', 'le pido de favor que hoy cubra su pago completo.'],
  ];
  const malC = casos.filter(([a, b]) => P.pideHoyV494(a) !== b).map(([a, b]) => `«${a}» → «${P.pideHoyV494(a)}» (y no «${b}»)`);
  ok(!malC.length, 'la pregunta → la petición: el verbo en su modo, su «lo» o su «se» delante, sin «mismo», con su día y el «?» en punto', malC.join(' | '));
  ok(P.pideHoyV494('dígame si puede pagar los *$514*.', 'mañana') === 'le pido de favor que mañana pague los *$514*.',
    'sin día en la pregunta, el que se le da («mañana»)');
  const intactos = ['dígame si hoy puede venir a la sucursal.', 'Quería saber si ya pudo realizar su pago.', 'Si ya tuvo oportunidad de realizar el pago, mándeme el comprobante.'];
  ok(intactos.every(t => P.pideHoyV494(t) === t), 'lo que no es la pregunta de su pago, intacto («si ya pudo realizar su pago», un verbo que no conoce)');
}

// ── B · las ofertas ───────────────────────────────────────────────────
if (reglas) {
  console.log('\nB · las ofertas de pasar (OFERTAS_V494)');
  const OF = P.OFERTAS_V494 || [];
  const PARCIAL = new RegExp(P.PARCIAL_V466_SRC, 'i');
  ok(OF.length === 4 && new Set(OF.map(o => o.id)).size === 4 && OF.every(o => /^Si [^,]+, puedo pasar\b/.test(o.t) && /domicilio/.test(o.t)),
    'cuatro, todas con su condición y «puedo pasar» a su domicilio', OF.map(o => o.t).join(' | '));
  ok(OF.every(o => !RX.test(o.t) && !PARCIAL.test(o.t) && !/abono|disponib|confirme|diga|necesita/i.test(o.t)),
    'ninguna con «algún abono», su disponibilidad, lo que confirme o diga, ni «si lo necesita»');
  negativa([...P.OFERTAS_V477, ...P.FIRMES_V477].filter(o => RX.test(o.t) || PARCIAL.test(o.t)).length >= 6,
    'las de la v477 sí lo dejaban abierto (algún abono, disponibilidad, lo que confirme o diga)');
  const ids = new Set(OF.map(o => o.id));
  const el = (firme, extra = {}) => P.elegirCierreV477({ firme, franja: 'manana', semilla: CUENTA, fecha: JUE, tipo: 'primer', ...extra });
  ok(ids.has(el(false).o) && ids.has(el(true).o), 'con o sin Alta (firme), salen de las mismas cuatro');
  let usadas = { o: [], d: '' }; const semana = [];
  for (let k = 0; k < 5; k++) { const c = P.elegirCierreV477({ firme: false, franja: 'manana', semilla: CUENTA, fecha: '2026-10-1' + k, tipo: 'primer', usadas }); semana.push(c.o); usadas = P.leerPalancaCierreV477(c.palanca); }
  ok(semana.every((o, i) => !i || o !== semana[i - 1]) && new Set(semana.slice(0, 4)).size === 4, `cinco días al mismo cliente: no repite la de su último mensaje y usa las cuatro (${semana.join(' ')})`);
  const treinta = Array.from({ length: 30 }, (_, i) => el(false, { semilla: '01-01-09300-' + (1774740 + i) }).o);
  ok(new Set(treinta).size === 4, `30 clientes el mismo día: salen las cuatro (${[...new Set(treinta)].join(' ')})`);
  const conDia = P.ofertaConDiaV477(OF[0].t, 'el viernes'), deNoche = P.ofertaConDiaV477(OF[0].t, 'mañana');
  ok(/, el viernes puedo pasar\b/.test(conDia) && /, mañana puedo pasar\b/.test(deNoche), `con el día de la nota o de noche: «${conDia}»`);
  const conOfertas = 'Buenos días. ' + OF.map(o => o.t).join(' ') + ' ' + P.ofertaConDiaV477(OF[1].t, 'el viernes') + ' ¡Que tenga buen día!';
  ok(!/puedo pasar/.test(P.sinOfertasV477(conOfertas)), 'se quitan de lo ya mandado (también con el día delante de «puedo»)');
}

// ── C · el prompt ─────────────────────────────────────────────────────
const filas = [];
if (reglas) {
  console.log('\nC · el prompt, por el servidor, en la matriz de chips');
  for (const k of MATRIZ) filas.push({ k, j: await soloPrompt(AP, crudoDeFila(k)) });
  const OF = (P.OFERTAS_V494 || []).map(o => o.t);
  const malos = { linea: [], regla: [], repara: [], ejemplos: [], oferta: [], sin: [] };
  for (const { k, j } of filas) {
    const sys = String(j.systemPrompt || ''), g = j.gestor || {}, ad = seccion(sys, 'Además');
    const linea = (ad.match(/^- Lo que pides va como petición, no como pregunta: [^\n]*/m) || [''])[0];
    const regla = (g.prohibir || []).find(x => /^lo que pides va como petición/.test(x.txt));
    if (!k.pz) {
      if (linea || regla || g.plazoV494 || (g.quitarAngel || []).some(q => /cualquier respuesta/.test(q.que))) malos.sin.push(k.id);
      continue;
    }
    const quiere = k.pz === 'alta' ? 'no le preguntas si puede ni qué día.'
      : k.pz === 'lo' ? `«${PIDE} ${k.dia} lo realice»` : k.pz === 'campana' ? `«${PIDE} ${k.dia} realice su pago de la campaña`
      : `«${PIDE} ${k.dia} realice su pago de *$1,250*»`;
    if (!linea.includes(quiere)) malos.linea.push(`${k.id}: ${linea || '(sin la línea)'}`);
    if (!regla || regla.forma !== true || regla.flags !== 'iu' || regla.src !== P.PLAZO_V494_SRC) malos.regla.push(k.id);
    if (!g.plazoV494 || g.plazoV494.dia !== k.dia || !(g.quitarAngel || []).some(q => q.src === P.QUITAR_PLAZO_V494_SRC)) malos.repara.push(k.id + ' ' + JSON.stringify(g.plazoV494));
    const ej = (g.textosEjemplo || []).filter(t => RX.test(t) || PREGUNTA.test(t));
    if (ej.length || !(g.textosEjemplo || []).length) malos.ejemplos.push(k.id);
    const of = (sys.match(/Al final, antes de la despedida, tal cual: «([^»]+)»/) || [])[1] || '';
    if (of && !OF.some(o => P.normCierreV477(of) === P.normCierreV477(k.dia === 'hoy' ? o : P.ofertaConDiaV477(o, k.dia)))) malos.oferta.push(`${k.id}: ${of}`);
  }
  const conPz = MATRIZ.filter(k => k.pz).length;
  ok(!malos.linea.length, `en los ${conPz} casos que piden su pago, «Lo que pides va como petición…» con su día y lo que pide (Alta, la suya; el sugerido y lo autorizado, «lo realice»)`, malos.linea.join(' | '));
  ok(!malos.regla.length, 'la revisión lo pide, de forma', malos.regla.join(' '));
  ok(!malos.repara.length, 'y lo que el código repara: el día de la petición y lo que da por buena cualquier respuesta', malos.repara.join(' | '));
  ok(!malos.ejemplos.length, 'ninguno de sus ejemplos pregunta si puede', malos.ejemplos.join(' '));
  ok(!malos.oferta.length, 'la oferta es de las nuevas (con el día de la nota o de noche)', malos.oferta.join(' | '));
  ok(!malos.sin.length, 'con el chip «Abono parcial», la oración propia de la nota («lo estoy revisando…») o «Saber qué pasó»: nada de esto', malos.sin.join(' '));
  const fOtro = filas.find(f => f.k.id === 'otro-dia').j;
  ok(fOtro.gestor && fOtro.gestor.otroDiaAngel && /Ya le escribiste el lunes por su pago/.test(fOtro.systemPrompt) && /- Lo que pides va como petición/.test(fOtro.systemPrompt),
    'con el seguimiento de otro día (v493): retoma su mensaje y lo pide como petición');
  const fDia = filas.find(f => f.k.id === 'dialogo').j;
  ok(fDia.gestor && fDia.gestor.forma !== 'angel', '«Saber qué pasó» sigue con su prompt (no lleva los ejemplos)');
}

// ── D · la revisión y el arreglo ──────────────────────────────────────
if (reglas) {
  console.log('\nD · la revisión y lo que arregla el código');
  const caso = async (hoja = {}, memoria = {}, hora = 11) => {
    const crudo = crudoDe({ hoja, memoria, ahora: aLas(JUE, hora) });
    const j = await soloPrompt(AP, crudo);
    const g = j.gestor || {}, opc = opcionesDe(crudo, g), rel = { ...opc, gestor: P.relajarGestorAngel(g) };
    const ent = (j.systemPrompt.match(/Empieza así, tal cual \([^)]*\): «([^»]+)»/) || [])[1] || '';
    const desp = (j.systemPrompt.match(/sin nada después: «([^»]+)»/) || [])[1] || '';
    const oferta = (j.systemPrompt.match(/Al final, antes de la despedida, tal cual: «([^»]+)»/) || [])[1] || '';
    const arma = cuerpo => [ent, cuerpo, oferta, desp].filter(Boolean).join(' ');
    return { g, opc, rel, arma };
  };
  const CUERPO = (pide, extra = '') => `Le escribo para darle seguimiento a su cuenta *#${CUENTA}*, que todavía me aparece con *$1,250* de atraso. Si ya realizó su pago, envíeme el comprobante; si todavía no, ${pide}.${extra ? ' ' + extra : ''}`;
  const M = await caso();
  const t0 = M.arma(CUERPO(`${PIDE} hoy cubra su pago de *$1,250*`));
  ok(G.validarSalidaIA(t0, M.opc).ok, 'el obediente (la petición para hoy con su monto, la oferta y la despedida) pasa', criticos(G.validarSalidaIA(t0, M.opc)));
  const tq = M.arma(CUERPO('dígame si hoy puede cubrir su pago de *$1,250*'));
  const grQ = G.validarSalidaIA(tq, M.opc);
  ok(!grQ.ok && /lo que pides va como petición para hoy/.test(criticos(grQ)) && G.validarSalidaIA(tq, M.rel).ok,
    'con la pregunta («dígame si hoy puede…»): no pasa y la relajada lo deja (de forma)', criticos(grQ));
  const rq = P.repararTextoAngel(tq, M.g);
  ok(rq.texto.includes(`${PIDE} hoy cubra su pago de *$1,250*`) && rq.cambios.includes('lo que pide, como petición') && G.validarSalidaIA(rq.texto, M.opc).ok,
    'el código la cambia por la petición y el arreglado pasa', rq.cambios.join(' · ') + ' · ' + rq.texto.slice(0, 260));
  const tc = M.arma(CUERPO('¿me confirma si hoy puede realizarlo?').replace(/\?\./, '?'));
  const rc = P.repararTextoAngel(tc, M.g);
  ok(rc.texto.includes(`${PIDE} hoy lo realice.`) && G.validarSalidaIA(rc.texto, M.opc).ok, '«¿me confirma si hoy puede realizarlo?» → «…que hoy lo realice.» y pasa', rc.texto.slice(0, 260));
  const tcu = M.arma(CUERPO(`${PIDE} hoy cubra su pago de *$1,250*`, 'Cualquiera de esas opciones está bien.'));
  const rcu = P.repararTextoAngel(tcu, M.g);
  ok(!G.validarSalidaIA(tcu, M.opc).ok && !/Cualquiera de esas/.test(rcu.texto) && G.validarSalidaIA(rcu.texto, M.opc).ok,
    '«Cualquiera de esas opciones está bien»: no pasa y el código quita la oración', rcu.cambios.join(' · '));
  const tdep = M.arma(CUERPO(`${PIDE} hoy cubra su pago de *$1,250*`, 'Dependiendo de lo que me confirme, puedo organizarme para pasar a su domicilio.'));
  const rdep = P.repararTextoAngel(tdep, M.g);
  ok(!G.validarSalidaIA(tdep, M.opc).ok && !/Dependiendo de lo que me confirme/.test(rdep.texto) && G.validarSalidaIA(rdep.texto, M.opc).ok,
    '«Dependiendo de lo que me confirme, puedo organizarme para pasar…»: no pasa y sale (la visita va en la oferta)', rdep.cambios.join(' · '));
  const tdia = M.arma(CUERPO('dígame qué día puede realizar su pago de *$1,250*'));
  ok(!G.validarSalidaIA(tdia, M.opc).ok && G.validarSalidaIA(tdia, M.rel).ok, '«dígame qué día puede…»: no pasa (de forma: tras las vueltas, con aviso)');
  for (const [frase, que] of [['Si ya pagó, mándeme el comprobante; en cuanto tenga respuesta le aviso.', '«en cuanto tenga respuesta le aviso» (lo dice el gestor de sí)'],
                              ['Quería saber si ya pudo realizar su pago.', '«quería saber si ya pudo realizar su pago»'],
                              ['Si tiene oportunidad de realizar su pago, mándeme el comprobante.', '«si tiene oportunidad de realizar su pago, mándeme el comprobante»']]) {
    const t = M.arma(CUERPO(`${PIDE} hoy cubra su pago de *$1,250*`, frase));
    ok(!(M.g.prohibir || []).some(x => /^lo que pides va como petición/.test(x.txt) && new RegExp(x.src, x.flags).test(t)), `${que}: no se marca`);
  }
  // «No hay problema» junto a su comprobante (una de sus dos salidas, v483): ni se marca ni se quita. En su
  // propia oración, sí; tras un «;» de la del comprobante, se marca, pero la oración se queda (lleva su comprobante).
  const marca = t => (M.g.prohibir || []).some(x => /^lo que pides va como petición/.test(x.txt) && new RegExp(x.src, x.flags).test(t));
  const CUERPO2 = (comp, extra = '') => `Le escribo para darle seguimiento a su cuenta *#${CUENTA}*, que todavía me aparece con *$1,250* de atraso. ${comp} Si todavía no, ${PIDE} hoy cubra su pago de *$1,250*.${extra ? ' ' + extra : ''}`;
  const COMP = 'Si ya realizó su pago, no hay problema, solo envíeme el comprobante para revisarlo.';
  const tya = M.arma(CUERPO2(COMP));
  const rya = P.repararTextoAngel(tya, M.g);
  ok(!marca(tya) && rya.texto.includes(COMP) && G.validarSalidaIA(tya, M.opc).ok,
    '«Si ya realizó su pago, no hay problema, solo envíeme el comprobante»: ni se marca ni se quita, y pasa', criticos(G.validarSalidaIA(tya, M.opc)));
  negativa(!/comprobante/.test(P.quitarOracionesV481(COMP, { src: '\\bno\\s+hay\\s+problema\\b', flags: 'i' }, M.g)),
    'sin ese resguardo, quitar «no hay problema» se llevaba la oración de su comprobante');
  const tnp = M.arma(CUERPO2('Si ya realizó su pago, envíeme el comprobante.', 'Si hoy no puede, no hay problema.'));
  const rnp = P.repararTextoAngel(tnp, M.g);
  ok(marca(tnp) && !/no hay problema/.test(rnp.texto) && rnp.texto.includes('envíeme el comprobante') && G.validarSalidaIA(rnp.texto, M.opc).ok,
    '«Si hoy no puede, no hay problema.»: se marca y el código quita la oración (la del comprobante se queda)', rnp.cambios.join(' · '));
  const tmx = M.arma(CUERPO2('Si ya realizó su pago, envíeme el comprobante; si hoy no puede, no hay problema.'));
  const rmx = P.repararTextoAngel(tmx, M.g);
  ok(marca(tmx) && rmx.texto.includes('envíeme el comprobante') && !G.validarSalidaIA(rmx.texto, M.opc).ok,
    '«…el comprobante; si hoy no puede, no hay problema.»: se marca y la oración se queda (va a otra vuelta)', rmx.texto.slice(0, 260));
  // Suave: la petición no es la urgencia que su tono prohíbe; Alta, la suya.
  const S = await caso({ tono: 'suave' });
  const ts = S.arma(CUERPO(`${PIDE} hoy realice su pago de *$1,250*`));
  // (Solo lo del tono: el texto de prueba es más corto que el largo de Suave.)
  const grS = G.validarSalidaIA(ts, S.opc);
  ok(!/Presión suave|lo que pides va como petición/.test(criticos(grS)), `Suave: «${PIDE} hoy…» no es la urgencia que Suave no lleva («le pido que») ni la pregunta`, criticos(grS));
  negativa(/Presión suave/.test(criticos(G.validarSalidaIA(ts.replace(PIDE, 'le pido que'), S.opc))), 'Suave: «le pido que hoy…» sí lo es');
  const A = await caso({ tono: 'alta' });
  const tAq = A.arma(CUERPO('dígame si hoy mismo puede cubrir su pago de *$1,250*', 'Es importante que hoy quede cubierto su pago.'));
  const rA = P.repararTextoAngel(tAq, A.g);
  ok(!G.validarSalidaIA(tAq, A.opc).ok && rA.texto.includes(`${PIDE} hoy cubra su pago de *$1,250*`), 'Alta: la pregunta tampoco pasa y el código la cambia');
  // (Con el modelo real, sin la pregunta ya no salía «hoy mismo» y «Es indispensable que…» no contaba.)
  const firme = t => /que se note que tiene que quedar/.test(criticos(G.validarSalidaIA(A.arma(CUERPO(`${PIDE} hoy cubra su pago de *$1,250*`, t)), A.opc)));
  ok(!firme('Es indispensable que hoy quede cubierto su pago.') && !firme('Es necesario que hoy quede cubierto su pago.'), 'Alta: «Es indispensable / necesario que hoy quede…» cuenta como firmeza');
  negativa(firme(''), 'Alta sin nada firme: la regla lo sigue pidiendo («le pido de favor» no es la firmeza de Alta)');
  // La nota que dice cuándo pasas: la petición va con ese día.
  const V = await caso({ contexto: 'el viernes paso por su casa' });
  const tv = V.arma(CUERPO('dígame si el viernes puede cubrirlo'));
  const rv = P.repararTextoAngel(tv, V.g);
  ok(!G.validarSalidaIA(tv, V.opc).ok && rv.texto.includes(`${PIDE} el viernes lo cubra.`), 'con «el viernes paso por su casa»: «dígame si el viernes puede cubrirlo» → «…que el viernes lo cubra.»', rv.texto.slice(0, 260));
  // El chip «Abono parcial»: lo escogió el gestor, sin la regla.
  const AB = await caso({ solucion: 'abono' });
  ok(!(AB.g.prohibir || []).some(x => /^lo que pides va como petición/.test(x.txt)) && !AB.g.plazoV494, 'con el chip «Abono parcial»: sin la regla ni el arreglo de la v494');
  // El seguimiento de otro día (v493): la pregunta se arregla igual.
  const O = await caso({}, memoriaCon(H_LUN()));
  const to = O.arma(`Le escribí el lunes para darle seguimiento a su cuenta. Si ya realizó su pago, envíeme el comprobante; si todavía no, dígame si hoy puede cubrir su pago de *$1,250*.`);
  const ro = P.repararTextoAngel(to, O.g);
  ok(O.g.otroDiaAngel && ro.texto.includes(`${PIDE} hoy cubra su pago de *$1,250*`) && G.validarSalidaIA(ro.texto, O.opc).ok,
    'en el seguimiento de otro día, la pregunta se arregla igual y pasa', criticos(G.validarSalidaIA(ro.texto, O.opc)));
}

// ── E · el banco de respaldo ──────────────────────────────────────────
if (reglas) {
  console.log('\nE · el banco de respaldo');
  const OF = (P.OFERTAS_V494 || []).map(o => o.t);
  const banco = async (hoja = {}, memoria = {}, hilo = false, hora = 11, fecha = JUE) => {
    const crudo = crudoDe({ hoja, memoria, ahora: aLas(fecha, hora) });
    const { entrada } = E.desdeCrudoIA(crudo);
    return conReloj(aLas(fecha, hora), () => B.armarBancoAngel(entrada, { crudo, ...(hilo ? { hilo: true } : {}) }));
  };
  const b1 = await banco(), b2 = await banco({}, memoriaCon([turno(TXT_LUN, aLas(JUE, 11) - 90 * 60e3)])), b3 = await banco({}, memoriaCon(H_LUN()), true);
  const todos = [b1, b2, b3].filter(Boolean);
  ok(todos.length === 3 && b1.tipo === 'primer' && b2.tipo === 'seguimiento' && b3.diag.otroDia === 'el lunes', 'el primer mensaje, el seguimiento del mismo día y el de otro día', [b1, b2, b3].map(b => b && b.tipo).join(' '));
  ok(todos.every(b => !RX.test(b.texto) && !PREGUNTA.test(b.texto) && b.texto.includes(PIDE)), 'ninguno pregunta si puede; los tres piden su pago', todos.map(b => b.texto.slice(-260)).join(' ‖ '));
  ok(todos.every(b => OF.some(o => b.texto.includes(o + ' Que tenga') || b.texto.includes(o + ' ¡Que tenga'))), 'con la oferta nueva justo antes de su despedida', todos.map(b => b.texto.slice(-160)).join(' ‖ '));
  ok(b3 && /le pido de favor que hoy (?:realice|cubra) su pago(?: completo)? de \*\$1,250\*/.test(b3.texto) || (b3 && !/le pido de favor que hoy (?:realice|cubra) su pago\b/.test(b3.texto)),
    'en el de otro día, lo que pide lleva su monto («…que hoy realice su pago de *$1,250*»)', b3 && b3.texto);
  // Cinco días seguidos con el banco: la oferta cambia (su palanca la recuerda).
  const vistas = [];
  let mem = {};
  for (const f of ['2026-10-08', '2026-10-09', '2026-10-10', '2026-10-11', '2026-10-12']) {
    const b = await banco({}, mem, false, 11, f);
    if (!b) break;
    vistas.push(OF.find(o => b.texto.includes(o)) || '?');
    mem = { [`iaPalancas:${CLAVE}`]: JSON.stringify([b.palancas]) };
  }
  ok(vistas.length === 5 && vistas.every((o, i) => !i || o !== vistas[i - 1]), `cinco días seguidos con el banco: la oferta no repite la de su último mensaje (${new Set(vistas).size} distintas)`);
}

// ── F · lo de antes ───────────────────────────────────────────────────
function enProceso(args, env) {
  const s = spawnSync(process.execPath, ['--no-warnings', AQUI, ...args], { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (s.status !== 0) return { error: (s.stderr || s.stdout || '').slice(0, 600) };
  return { filas: s.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
}
let apa = null, enc = null;
if (!forzar) {
  console.log('\nF · lo de antes no cambia');
  apa = enProceso(['--matriz', RAIZ], { CONVAU_PLAZO: 'apagado' });
  enc = enProceso(['--matriz', RAIZ], { CONVAU_PLAZO: '' });
  if (apa.error || enc.error) mal('no se pudo correr la matriz: ' + (apa.error || enc.error));
  else {
    const igual = id => JSON.stringify(enc.filas.find(f => f.id === id)) === JSON.stringify(apa.filas.find(f => f.id === id));
    ok(enc.filas.length === MATRIZ.length && igual('dialogo'), '«Saber qué pasó»: encendido = apagado byte por byte');
    const iguales = MATRIZ.filter(k => k.pz).map(k => k.id).filter(igual);
    negativa(!iguales.length, `y en los ${MATRIZ.filter(k => k.pz).length} que piden su pago sí cambia (la comparación distingue)`, iguales.join(' '));
  }
}

// ── G · el interruptor y la versión anterior ──────────────────────────
if (!forzar) {
  console.log('\nG · el interruptor (CONVAU_PLAZO=apagado) y la versión anterior');
  const r = spawnSync(process.execPath, ['--no-warnings', AQUI, '--forzar-reglas', '--sin-historia'],
                      { env: { ...process.env, CONVAU_PLAZO: 'apagado' }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const rojas = String(r.stdout || '').split('\n').filter(l => /^\s+✗/.test(l));
  negativa(r.status === 1 && rojas.length >= 15, `con el interruptor apagado, A a E salen rojo (${rojas.length} rojas)`, rojas.length ? '' : String(r.stderr || r.stdout || '').slice(0, 400));
  if (apa && !apa.error) {
    const conLinea = apa.filas.filter(f => /- Lo que pides va como petición/.test(f.sys || '') || (f.gestor && f.gestor.plazoV494)).map(f => f.id);
    ok(!conLinea.length, 'apagado, ningún prompt lleva la petición de la v494 ni su arreglo', conLinea.join(' '));
  }
  const sinCierre = enProceso(['--matriz', RAIZ], { CONVAU_CIERRE: 'apagado', CONVAU_PLAZO: '' });
  if (sinCierre.error) mal('no se pudo correr la matriz con la v477 apagada: ' + sinCierre.error);
  else ok(sinCierre.filas.every(f => !/- Lo que pides va como petición/.test(f.sys || '') && !(f.gestor && f.gestor.plazoV494)),
    'con la v477 apagada (CONVAU_CIERRE=apagado), tampoco hay v494: va sobre ella');
  if (sinHistoria) console.log('  · apagado = la versión anterior byte por byte: necesita la historia de git (se corre sin --sin-historia)');
  else if (apa && !apa.error) {
    try {
      // La versión anterior: el padre del commit que agregó el interruptor (antes del commit, HEAD).
      const agrego = execFileSync('git', ['-C', RAIZ, 'log', '--format=%H', '-S', 'CONVAU_PLAZO', '--', 'netlify/lib/prompt-gestor.mjs'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).pop();
      const baseGit = agrego ? agrego + '^' : 'HEAD';
      const dir = mkdtempSync(join(tmpdir(), 'antes-'));
      execFileSync('bash', ['-c', `git -C "${RAIZ}" archive "${baseGit}" netlify www | tar -x -C "${dir}"`]);
      const antes = enProceso(['--matriz', dir], {});
      rmSync(dir, { recursive: true, force: true });
      const corto = execFileSync('git', ['-C', RAIZ, 'rev-parse', '--short', baseGit], { encoding: 'utf8' }).trim();
      if (antes.error) mal('no se pudo correr la matriz en la versión anterior: ' + antes.error);
      else {
        const dif = apa.filas.filter((f, i) => JSON.stringify(f) !== JSON.stringify(antes.filas[i])).map(f => f.id);
        ok(!dif.length && antes.filas.length === apa.filas.length, `apagado = la versión anterior (${corto}) byte por byte en los ${apa.filas.length} prompts (system, user, revisión, palancas y respaldo)`, dif.join(' '));
        negativa(antes.filas.filter(f => MATRIZ.find(k => k.id === f.id).pz).every(f => (f.gestor && (f.gestor.textosEjemplo || []).some(t => PREGUNTA.test(t))) || /disponibilidad|Dependiendo de lo que me confirme|De acuerdo con lo que me diga|Si tiene oportunidad de dar un abono|Si lo necesita/.test(f.sys || '')),
                 'la versión anterior preguntaba si puede (sus ejemplos) o sujetaba la oferta a su disponibilidad (C saldría rojo sobre ella)');
      }
    } catch (e) { console.log('  · sin historia de git utilizable (' + String(e.message || e).split('\n')[0] + '): se omite apagado = la versión anterior'); }
  }
}

console.log(`\n${comprobaciones} comprobaciones · ${problemas} problemas`);
process.exit(problemas ? 1 : 0);
