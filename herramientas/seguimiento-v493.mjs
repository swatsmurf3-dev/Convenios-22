// ─────────────────────────────────────────────────────────────────────
// seguimiento-v493.mjs — v493: el seguimiento de OTRO día. Sin red.
//
// Angel (24-oct): «Los mensajes ya llegan a un punto en el que le mandé 3
// veces a un mismo cliente, ¿tienes alguna idea de hacer mi generador más
// inteligente?». Hasta la v492 el seguimiento solo existía el mismo día (20
// minutos después): cada día salía un primer mensaje desde cero (presentación,
// cuenta, atraso, explicación…). Desde la v493, si ya le escribió por este
// crédito otro día (14 días, sin pagar ni contestar después), es su
// seguimiento: sus seguimientos de ejemplo con el día del anterior, la entrada
// del primer mensaje (se presenta), retoma su mensaje con su día, sin la cuenta
// ni la explicación, lo que pide con su monto y sin decir que no contestó.
// (SEGUIMIENTO_V493 en netlify/lib/prompt-gestor.mjs; decidirTipoV493 en
// netlify/lib/banco-angel.mjs.) Esto comprueba:
//   A · cuándo (decidirTipoV493): sin historial, primer mensaje; el jueves con
//       el lunes, seguimiento de otro día («el lunes»); el domingo con lunes y
//       jueves («el lunes y el jueves»); tres días o más, «estos días»; ayer;
//       de 7 días en adelante, con el número («el lunes 5»); de más de 14, primer
//       mensaje; un pago después (el último abono con importe, o un cobro
//       registrado), primer mensaje (la fecha sola del abono no es pago); otra
//       cuenta u otro mensaje en medio, primer mensaje; el seguimiento del
//       modelo cuenta solo con sus sellos, el del banco con su huella; hoy con
//       esta cuenta manda la regla del mismo día (sin cambios); el de otro día
//       mandado hoy hace una hora, seguimiento del mismo día; el de hace 5
//       minutos (quizá no se mandó) no cuenta
//   B · lo de JS: los días en texto, «del jueves», «hace un momento» → el día
//       en s01, s03 y s16; de sus 30 seguimientos quedan fuera exactamente s09,
//       s11, s25, s28 y s30; el día del último pago
//   C · el prompt, por el servidor (armar-prompt), en una matriz de chips con
//       el historial: seguimiento de otro día, la entrada con su presentación,
//       sin la línea de la cuenta, «Lo que pides lleva su monto», «Ya le
//       escribiste el lunes…», «Lo que le escribiste el lunes», sus ejemplos
//       «(ya se les había escrito otro día)» sin «hace un momento» y sin los
//       cinco; su día de pago si hoy lo es; la revisión (presentación, monto y
//       que retoma, de forma; no la cuenta; que no contestó y «hace un
//       momento», de fondo); el monto en el texto; con la campaña, primer
//       mensaje; el diagnóstico dice «seguimiento de otro día»
//   D · la revisión: el obediente pasa; «no me ha contestado» y «hace un
//       momento le escribí» no pasan, tampoco relajada (de fondo); sin retomar
//       o sin el monto, no pasa y la relajada lo deja (de forma)
//   E · el banco de respaldo: su seguimiento con tu presentación, su nombre, el
//       día del anterior y su monto en lo que pide; la oferta antes de su
//       despedida; pasa su verificación y su huella se reconoce (el siguiente
//       mensaje lo cuenta), en sus 25 seguimientos que sirven
//   F · lo de antes no cambia: sin historial y con el del mismo día, encendido =
//       apagado byte por byte (system, user, revisión y palancas)
//   G · el interruptor: con CONVAU_SEGUIMIENTO=apagado, A a E salen rojo y el
//       jueves vuelve el primer mensaje; con la v477 apagada también se apaga; y
//       con la historia de git (sin --sin-historia), apagado = la versión anterior byte por
//       byte en toda la matriz (con el historial también)
// y negativas que TIENEN que salir rojo.
//
// Uso: node herramientas/seguimiento-v493.mjs [--sin-historia]   (sale con 1 si algo falla)
// ─────────────────────────────────────────────────────────────────────
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';

const AQUI = fileURLToPath(import.meta.url);
// v494 · Lo que pide como petición y las ofertas de la v494 se prueban en sin-plazo-v494.mjs
// (con el seguimiento de otro día incluido): aquí, la v493 como era (CONVAU_PLAZO=apagado,
// también para los procesos que lanza: «apagado = la versión anterior»).
process.env.CONVAU_PLAZO = 'apagado';
const RAIZ = join(dirname(AQUI), '..');
const de = (raiz, r) => pathToFileURL(join(raiz, r)).href;

// ── Los datos ─────────────────────────────────────────────────────────
// Octubre de 2026 en Monterrey (UTC−6). Francisco paga los lunes. El lunes 5 se
// le escribió (primer mensaje); el jueves 8 va el segundo; el domingo 11, el
// tercero; el lunes 12 (su día de pago) el cuarto.
const aLas = (fecha, hora) => Date.parse(fecha + 'T00:00:00-06:00') + Math.round(hora * 3600e3);
const LUN = '2026-10-05', MIE = '2026-10-07', JUE = '2026-10-08', DOM = '2026-10-11', LUN12 = '2026-10-12';
const TEL = '8345550068', CUENTA = '01-01-09300-1774740', CLAVE = '-KV493';
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', presion: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor', cifra: 'requerido',
               escena: 'visita', resultado: 'hoy', contexto: '', oferta: '', telContacto: '', lineas: '', montoManual: '1250', atraso: '', pagoSugerido: '' };
const cliente = (extra = {}) => ({ nombre: 'FRANCISCO JAVIER RAMIREZ LUNA', numCliente: CUENTA, cuotaSemanal: 625, numeroPagos: 52, pagosRealizados: 38, tipo: '',
                                    fechaInicio: '2026-01-05', calidadPagoManual: 'regular', telefono: TEL, diaPago: 'Lunes', ...extra });
// Lo que se le mandó (el turno se guarda al tocar Enviar): el primero con su cuenta; el segundo, el seguimiento del modelo (sin cuenta).
const TXT_LUN = 'Buenos días, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Le doy seguimiento a la cuenta *#01-01-09300-1774740*, que todavía me aparece con un atraso de *$1,250*. Como hoy es su día de pago, quería consultarlo directamente con usted. Si ya realizó su pago, envíeme el comprobante; si todavía no, dígame si hoy puede cubrir su pago de *$1,250*. Si tiene la disponibilidad de dar algún abono, puedo pasar a su domicilio a recibirlo. ¡Que tenga buen día!';
const TXT_JUE = 'Buenos días, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Retomo el mensaje que le mandé el lunes para saber si alcanzó a revisarlo. Si ya realizó su pago, envíeme el comprobante y lo verificamos; si todavía no, dígame si hoy puede cubrir su pago de *$1,250*. Si tiene oportunidad de dar un abono, puedo pasar a su domicilio por él. ¡Que tenga buen día!';
const TXT_OTRA = 'Buenos días, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Le escribo por la cuenta *#01-01-09300-2001234*, que me aparece con *$800* de atraso. ¡Que tenga buen día!';
const sello = t => '@' + Math.floor(t / 60e3).toString(36);
const turno = (texto, t) => ({ quien: 'gestor', texto, fecha: t });
// La memoria de la hoja: el historial de ese teléfono y la palanca de los ejemplos con los sellos de sus generaciones.
const memoriaCon = (turnos, sellos = turnos.map(t => t.fecha - 60e3), ids = 'p10.p19.p04') => ({
  [`iaHistorial:tel:${TEL}`]: JSON.stringify(turnos),
  [`iaPalancas:${CLAVE}`]: JSON.stringify([[`angel-ej:${ids}.${sellos.map(sello).join('.')}`]]),
});
const H_LUN = () => [turno(TXT_LUN, aLas(LUN, 11) + 60e3)];
const H_LUN_JUE = () => [...H_LUN(), turno(TXT_JUE, aLas(JUE, 11) + 60e3)];
const crudoDe = ({ cli = cliente(), hoja = {}, ahora = aLas(JUE, 11), memoria = {} } = {}) =>
  ({ v: 1, tipo: 'cobranza', cliente: cli, clave: CLAVE, hoja: { ...HOJA, ...hoja, ...(hoja.tono ? { presion: hoja.tono } : {}) },
     gestor: { nombre: 'Angel Ubaldo', zona: 'America/Monterrey', ahora }, memoria, compromisos: {}, build: 'seguimiento-v493' });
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
// `hilo`: lo que ya se le mandó ('lunes', 'lunes+jueves', 'hoy' —el mismo día—
// o nada). `otro`: si es seguimiento de otro día (y sus días).
const CAMPANA = 'Campaña de regularización: regulariza hoy con $1,628';
const MATRIZ = [];
for (const tono of ['suave', 'media', 'alta']) for (const etapa of ['visita', 'seguimiento'])
  MATRIZ.push({ id: `${etapa}/${tono}`, hoja: { tono, etapa }, hora: 11, hilo: 'lunes', otro: 'el lunes' });
MATRIZ.push(
  { id: 'tarde', hoja: {}, hora: 16, hilo: 'lunes', otro: 'el lunes' },
  { id: 'noche', hoja: {}, hora: 20, hilo: 'lunes', otro: 'el lunes' },
  { id: 'corto', hoja: { extension: 'corto' }, hora: 11, hilo: 'lunes', otro: 'el lunes' },
  { id: 'detallado', hoja: { extension: 'detallado' }, hora: 11, hilo: 'lunes', otro: 'el lunes' },
  { id: 'sugerido', hoja: { cifra: 'sugerido', pagoSugerido: '600' }, hora: 11, hilo: 'lunes', otro: 'el lunes' },
  { id: 'pax', hoja: { oferta: 'Liquida con $3,500 en una sola exhibición' }, hora: 11, hilo: 'lunes', otro: 'el lunes' },
  { id: 'abono', hoja: { solucion: 'abono' }, hora: 11, hilo: 'lunes', otro: 'el lunes' },
  { id: 'nota-viernes', hoja: { contexto: 'el viernes paso por su casa' }, hora: 11, hilo: 'lunes', otro: 'el lunes' },
  { id: 'nota-no-visita', hoja: { contexto: 'no quiere que pase a su domicilio' }, hora: 11, hilo: 'lunes', otro: 'el lunes' },
  { id: 'promesa', hoja: { contexto: 'quedo de dar abono de 500 el lunes y no cumplio' }, hora: 11, hilo: 'lunes', otro: 'el lunes' },
  { id: 'tercero', hoja: {}, hora: 11, dia: DOM, hilo: 'lunes+jueves', otro: 'el lunes y el jueves' },
  { id: 'dia-de-pago', hoja: {}, hora: 11, dia: LUN12, hilo: 'lunes+jueves', otro: 'el lunes 5 y el jueves' },
  { id: 'campana', hoja: { oferta: CAMPANA }, hora: 11, hilo: 'lunes', otro: null },
  // Lo de antes (F): sin historial y con el del mismo día.
  { id: 'sin-hilo/media', hoja: {}, hora: 11, otro: null },
  { id: 'sin-hilo/alta', hoja: { tono: 'alta' }, hora: 11, otro: null },
  { id: 'sin-hilo/seguimiento', hoja: { etapa: 'seguimiento' }, hora: 16, otro: null },
  { id: 'sin-hilo/sugerido', hoja: { cifra: 'sugerido', pagoSugerido: '600' }, hora: 11, otro: null },
  { id: 'mismo-dia/media', hoja: {}, hora: 11, hilo: 'hoy', otro: null },
  { id: 'mismo-dia/suave', hoja: { tono: 'suave' }, hora: 16, hilo: 'hoy', otro: null },
  { id: 'dialogo', hoja: { etapa: 'dialogo' }, hora: 11, hilo: 'lunes', otro: null },
);
function memoriaDeFila(k) {
  const dia = k.dia || JUE;
  if (k.hilo === 'lunes') return memoriaCon(H_LUN());
  if (k.hilo === 'lunes+jueves') return memoriaCon(H_LUN_JUE());
  if (k.hilo === 'hoy') return memoriaCon([turno(TXT_LUN.replace('Buenos días', k.hora >= 12 ? 'Buenas tardes' : 'Buenos días'), aLas(dia, k.hora) - 90 * 60e3)]);
  return {};
}
const crudoDeFila = k => crudoDe({ hoja: k.hoja, ahora: aLas(k.dia || JUE, k.hora), memoria: memoriaDeFila(k) });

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
const { P, B, X, G, E, AP } = await cargar(RAIZ);
let comprobaciones = 0, problemas = 0;
const bien = m => { comprobaciones++; console.log('  ✓ ' + m); };
const mal = m => { comprobaciones++; problemas++; console.log('  ✗ ' + m); };
const ok = (cond, m, detalle) => cond ? bien(m) : mal(m + (detalle ? ' · ' + detalle : ''));
const negativa = (salioRojo, m, detalle) => ok(salioRojo, 'negativa: ' + m, detalle);
const ON = !!P.SEGUIMIENTO_V493;
const reglas = ON || forzar;
if (!reglas) console.log('· SEGUIMIENTO_V493 está apagado en este proceso (CONVAU_SEGUIMIENTO=apagado o el interruptor en false): solo se prueba el interruptor (G).');
const seccion = (sys, nombre) => { const i = String(sys || '').indexOf('## ' + nombre); if (i < 0) return ''; const j = sys.indexOf('\n## ', i + 3); return sys.slice(i, j < 0 ? undefined : j); };
const criticos = gr => (gr.criticos || []).map(r => r.id + ': ' + String(r.detalle || '').slice(0, 240)).join(' | ');
const opcionesDe = (crudo, gestor) => {
  const { entrada } = E.desdeCrudoIA(crudo);
  const receta = AP.recetaDelTelefono(entrada);
  const extra = Array.isArray(gestor.cifrasExtra) ? gestor.cifrasExtra : [];
  return { ...receta.opciones, gestor, cifrasEsperadas: [...(receta.opciones.cifrasEsperadas || []), ...extra], ...(extra.length ? { permitirCifras: true } : {}),
           lineasEsperadas: 0, situacion: receta.opciones.situacion || (entrada.opciones || {}).etapa };
};
// El tipo que decide v493 (o, apagado, el de siempre: decidirTipoV493 devuelve el de decidirTipo).
const decide = ({ turnos, ahora, pagoDia = '', conSellos = true }) => {
  const sellos = conSellos ? turnos.map(t => t.fecha - 60e3) : [];
  const tambien = t => sellos.some(s => Number(t.fecha) >= s - 15 * 60e3 && Number(t.fecha) <= s + 20 * 60e3);
  return (B.decidirTipoV493 || B.decidirTipo)({ desdeCliente: turnos, cuenta: '#' + CUENTA, fecha: P.ahoraLocal(new Date(ahora)).fecha, ahoraMs: ahora, tambienSeguimiento: tambien, pagoDia });
};
const otroDe = r => (r && r.otroDia) || null;

// ── A · cuándo ────────────────────────────────────────────────────────
if (reglas) {
  console.log('\nA · cuándo es seguimiento de otro día (decidirTipoV493)');
  const t = (fecha, hora = 11) => aLas(fecha, hora);
  const r0 = decide({ turnos: [], ahora: t(JUE) });
  ok(r0.tipo === 'primer' && !otroDe(r0), 'sin historial: primer mensaje', JSON.stringify(r0));
  const r1 = decide({ turnos: H_LUN(), ahora: t(JUE) });
  ok(r1.tipo === 'seguimiento' && !r1.anteriorHoy && otroDe(r1) && r1.otroDia.dias === 'el lunes' && r1.otroDia.ultimo === 'el lunes' && r1.otroDia.n === 1,
    'el jueves, con el mensaje del lunes: seguimiento de otro día («el lunes»)', JSON.stringify(r1));
  const r2 = decide({ turnos: H_LUN_JUE(), ahora: t(DOM) });
  ok(r2.tipo === 'seguimiento' && otroDe(r2) && r2.otroDia.dias === 'el lunes y el jueves' && r2.otroDia.ultimo === 'el jueves' && r2.otroDia.n === 2,
    'el domingo, con el lunes y el seguimiento del jueves (el del modelo, por sus sellos): «el lunes y el jueves», el último «el jueves»', JSON.stringify(r2));
  const r3 = decide({ turnos: [...H_LUN(), turno(TXT_JUE, t(MIE) + 60e3), turno(TXT_JUE, t('2026-10-09') + 60e3)], ahora: t(DOM) });
  ok(otroDe(r3) && r3.otroDia.dias === 'estos días' && r3.otroDia.ultimo === 'el viernes' && r3.otroDia.n === 3, 'tres días o más: «estos días» (el último, «el viernes»)', JSON.stringify(r3));
  const r4 = decide({ turnos: [turno(TXT_LUN, t(MIE) + 60e3)], ahora: t(JUE) });
  ok(otroDe(r4) && r4.otroDia.dias === 'ayer' && r4.otroDia.ultimo === 'ayer', 'el de ayer: «ayer»', JSON.stringify(r4));
  const r5 = decide({ turnos: H_LUN(), ahora: t(LUN12) });
  ok(otroDe(r5) && r5.otroDia.ultimo === 'el lunes 5', 'de 7 días en adelante, con el número: «el lunes 5»', JSON.stringify(r5));
  const r6 = decide({ turnos: H_LUN(), ahora: t('2026-10-20') });
  ok(r6.tipo === 'primer' && !otroDe(r6), 'de más de 14 días: otra vez primer mensaje', JSON.stringify(r6));
  const r7 = decide({ turnos: H_LUN(), ahora: t(JUE), pagoDia: '2026-10-06' });
  ok(r7.tipo === 'primer', 'pagó algo después (el martes): primer mensaje', JSON.stringify(r7));
  const r8 = decide({ turnos: H_LUN(), ahora: t(JUE), pagoDia: '2026-10-02' });
  ok(otroDe(r8), 'el pago fue antes del mensaje: sigue siendo seguimiento');
  const r8b = decide({ turnos: H_LUN(), ahora: t(JUE), pagoDia: LUN });
  ok(r8b.tipo === 'primer', 'el pago es del mismo día que el mensaje (no se sabe qué fue antes): primer mensaje, lo seguro');
  const r9 = decide({ turnos: [...H_LUN(), turno(TXT_OTRA, t(MIE) + 60e3)], ahora: t(JUE) });
  ok(r9.tipo === 'primer', 'después le llegó otra cuenta al mismo teléfono: primer mensaje', JSON.stringify(r9));
  const r10 = decide({ turnos: [...H_LUN(), turno('Buenas tardes. Le comparto el número de la sucursal: 834 160 0611.', t(MIE, 16))], ahora: t(JUE), conSellos: false });
  ok(r10.tipo === 'primer', 'después le llegó otro mensaje que no es de este crédito (sin cuenta, sin sello, sin huella): primer mensaje', JSON.stringify(r10));
  const r11 = decide({ turnos: H_LUN_JUE(), ahora: t(DOM), conSellos: false });
  negativa(r11.tipo === 'primer', 'el seguimiento del modelo sin sus sellos no se reconoce (sin ellos, el domingo saldría primer mensaje)', JSON.stringify(r11));
  const bancoS = B.renderPlantilla(B.PLANTILLAS.find(p => p.id === 's02'), { trato: 'señor', nombre: 'Francisco', yo: 'Angel Ubaldo', yoPila: 'Angel', cuenta: '#' + CUENTA, monto: 1250, franja: 'manana' });
  const r12 = decide({ turnos: [...H_LUN(), turno(bancoS, t(JUE) + 60e3)], ahora: t(DOM), conSellos: false });
  ok(otroDe(r12) && r12.otroDia.ultimo === 'el jueves', 'el seguimiento del banco (su huella) sí se reconoce sin sellos', JSON.stringify(r12));
  // Hoy con esta cuenta: la regla del mismo día, sin cambios.
  const hoyCon = mins => [...H_LUN(), turno(TXT_LUN, t(JUE) - mins * 60e3)];
  const r13 = decide({ turnos: hoyCon(30), ahora: t(JUE) }), r13b = B.decidirTipo({ desdeCliente: hoyCon(30), cuenta: '#' + CUENTA, fecha: JUE, ahoraMs: t(JUE) });
  ok(r13.tipo === 'seguimiento' && r13.anteriorHoy && JSON.stringify(r13) === JSON.stringify(r13b), 'hoy ya le escribió con esta cuenta hace 30 min: el seguimiento del mismo día, como siempre');
  const r14 = decide({ turnos: hoyCon(5), ahora: t(JUE) }), r14b = B.decidirTipo({ desdeCliente: hoyCon(5), cuenta: '#' + CUENTA, fecha: JUE, ahoraMs: t(JUE) });
  ok(r14.tipo === 'primer' && JSON.stringify(r14) === JSON.stringify(r14b), 'hace 5 min (quizá no se mandó): primer mensaje, como siempre');
  // El de otro día mandado hoy: una hora después, el seguimiento del mismo día; a los 5 minutos no cuenta.
  const r15 = decide({ turnos: [...H_LUN(), turno(TXT_JUE, t(JUE, 10))], ahora: t(JUE) });
  ok(r15.tipo === 'seguimiento' && r15.anteriorHoy && Math.round(r15.minutos) === 60 && !otroDe(r15), 'su seguimiento de otro día se mandó hoy hace una hora: seguimiento del mismo día (60 min)', JSON.stringify(r15));
  const r16 = decide({ turnos: [...H_LUN(), turno(TXT_JUE, t(JUE) - 5 * 60e3)], ahora: t(JUE) });
  ok(otroDe(r16) && r16.otroDia.ultimo === 'el lunes', 'el de hace 5 minutos (quizá no se mandó) no cuenta: otra vez el de otro día, con el lunes', JSON.stringify(r16));
  // Por el servidor: si el cliente contestó (lo pegó en Negociar), el hilo empieza después.
  const conRespuesta = memoriaCon([...H_LUN(), { quien: 'cliente', texto: 'Ya le pago el viernes', fecha: aLas(MIE, 12) }]);
  const jR = await soloPrompt(AP, crudoDe({ memoria: conRespuesta }));
  ok(jR.gestor && jR.gestor.tipoAngel === 'primer' && !jR.gestor.otroDiaAngel, 'si el cliente contestó después (lo pegó en Negociar): primer mensaje', jR.gestor && jR.gestor.tipoAngel);
  const pagado = crudoDe({ memoria: memoriaCon(H_LUN()), cli: cliente({ fechaUltAbono: '2026-10-06', importeUltAbono: 500 }) });
  const jP = await soloPrompt(AP, pagado);
  ok(jP.gestor && jP.gestor.tipoAngel === 'primer', 'por el servidor: el último abono del banco (martes 6, $500) es después del mensaje: primer mensaje', jP.gestor && jP.gestor.tipoAngel);
  const sinImporte = await soloPrompt(AP, crudoDe({ memoria: memoriaCon(H_LUN()), cli: cliente({ fechaUltAbono: '2026-10-06', importeUltAbono: 0 }) }));
  ok(sinImporte.gestor && sinImporte.gestor.otroDiaAngel, 'la fecha del abono sin importe no es pago (CLAUDE.md §10): sigue el seguimiento');
  const cobro = await soloPrompt(AP, crudoDe({ memoria: memoriaCon(H_LUN()), cli: cliente({ historialPagos: [{ fecha: '6/10/2026', monto: 625 }] }) }));
  ok(cobro.gestor && cobro.gestor.tipoAngel === 'primer', 'un cobro registrado después (6/10/2026): primer mensaje', cobro.gestor && cobro.gestor.tipoAngel);
}

// ── B · lo de JS ──────────────────────────────────────────────────────
if (reglas) {
  console.log('\nB · los días, los ejemplos que sirven y el último pago');
  ok(P.diaDelMensajeV493('2026-10-07', JUE) === 'ayer' && P.diaDelMensajeV493(LUN, JUE) === 'el lunes' && P.diaDelMensajeV493(LUN, LUN12) === 'el lunes 5'
     && P.diaDelMensajeV493('2026-10-01', JUE) === 'el jueves 1' && P.diaDelMensajeV493('2026-10-03', JUE) === 'el sábado',
    'el día de un mensaje: «ayer», «el lunes» (2 a 6 días), «el lunes 5» (7 o más)');
  ok(P.diasDelHiloV493([LUN], JUE) === 'el lunes' && P.diasDelHiloV493([JUE, LUN, LUN], DOM) === 'el lunes y el jueves' && P.diasDelHiloV493([LUN, MIE, JUE], DOM) === 'estos días'
     && P.diasDelHiloV493([LUN, JUE, DOM], DOM) === 'el lunes y el jueves', 'los días del hilo: uno, dos (en orden, sin repetir ni contar hoy) o «estos días»');
  ok(P.delDiaV493('el jueves') === 'del jueves' && P.delDiaV493('ayer') === 'de ayer' && P.delDiaV493('el lunes 5') === 'del lunes 5', '«del jueves», «de ayer», «del lunes 5»');
  const S = id => B.PLANTILLAS.find(p => p.id === id);
  const conDia = ['s01', 's03', 's16'].map(id => P.conDiaDelHiloV493(S(id).t, 'el jueves'));
  ok(conDia.every(x => /\bel jueves\b/.test(x) && !/hace (?:un momento|rato)/.test(x)), 's01, s03 y s16: «hace un momento / hace rato» → «el jueves»', conDia.map(x => x.slice(0, 120)).join(' ‖ '));
  ok(/porque el jueves le dejé mensaje/.test(conDia[0]) && /lo que le comenté el jueves/.test(conDia[1]) && /lo que le comenté el jueves/.test(conDia[2]), 'y se lee bien («porque el jueves le dejé mensaje», «lo que le comenté el jueves»)');
  const fuera = B.PLANTILLAS.filter(p => p.tipo === 'seguimiento' && B.excluirDeOtroDiaV493(p)).map(p => p.id);
  ok(fuera.join(' ') === 's09 s11 s25 s28 s30', 'de sus 30 seguimientos quedan fuera exactamente s09, s11, s30 (solo el mismo día) y s25, s28 (dan por hecho que no contestó)', fuera.join(' '));
  // r3 · La forma de retomar su mensaje: de sus seguimientos, rotada por JS, sin la de sus dos últimos.
  const dd = { dias: 'el lunes y el jueves', ultimo: 'el jueves', n: 2 };
  const formas = P.RETOMAS_V493.map(x => x.t(dd));
  ok(P.RETOMAS_V493.length === 6 && formas.includes('le escribí el lunes y el jueves') && formas.includes('¿pudo revisar lo que le comenté el jueves?') && formas.includes('retomo el mensaje que le mandé el jueves'),
    'r3 · seis formas de retomar su mensaje (sus palabras), con el día: «le escribí el lunes y el jueves», «¿pudo revisar lo que le comenté el jueves?»…', formas.join(' | '));
  const RX_RET = new RegExp(P.RETOMA_V493_SRC, 'iu');
  ok(formas.every(f => RX_RET.test(f)), 'r3 · la revisión reconoce las seis como «retoma su mensaje»');
  const conTexto = (id, d) => 'Buenos días. ' + P.RETOMAS_V493.find(x => x.id === id).t(d) + '. Si ya pagó, el comprobante.';
  let usadas = [];
  const semana = [];
  for (const f of ['2026-10-08', '2026-10-11', '2026-10-14', '2026-10-17', '2026-10-20']) {
    const r = P.elegirRetomaV493(dd, { semilla: CUENTA, fecha: f, anteriores: usadas });
    semana.push(r.id); usadas = [...usadas, conTexto(r.id, dd)];
  }
  ok(semana.every((id, i) => i < 2 || ![semana[i - 1], semana[i - 2]].includes(id)) && semana.every((id, i) => !i || id !== semana[i - 1]),
    `r3 · cinco seguimientos seguidos al mismo cliente: nunca la forma de sus dos últimos (${semana.join(' ')})`);
  const clientes = Array.from({ length: 30 }, (_, i) => P.elegirRetomaV493(dd, { semilla: '01-01-09300-' + (1774740 + i), fecha: JUE }).id);
  ok(new Set(clientes).size >= 5, `r3 · 30 clientes el mismo día: salen ${new Set(clientes).size} de las 6 formas`, clientes.join(' '));
  ok(B.diaDelUltimoPagoV493({ fechaUltAbono: '2026-10-06', importeUltAbono: 500 }) === '2026-10-06' && B.diaDelUltimoPagoV493({ fechaUltAbono: '2026-10-06', importeUltAbono: 0 }) === ''
     && B.diaDelUltimoPagoV493({ fechaUltAbono: '2026-10-06', importeUltAbono: '$1,200' }) === '2026-10-06'
     && B.diaDelUltimoPagoV493({ historialPagos: { a: { fecha: '1/10/2026' }, b: { fecha: '6/10/2026' } } }) === '2026-10-06'
     && B.diaDelUltimoPagoV493({ fechaUltAbono: '2026-09-30', importeUltAbono: 300, historialPagos: [{ fecha: '2/10/2026' }] }) === '2026-10-02'
     && B.diaDelUltimoPagoV493({}) === '' && B.diaDelUltimoPagoV493(null) === '',
    'el día del último pago: el abono del banco con importe (sin importe, no), el último cobro (lista o mapa, D/M/AAAA); el más reciente');
}

// ── C · el prompt ─────────────────────────────────────────────────────
const filas = [];
if (reglas) {
  console.log('\nC · el prompt, por el servidor, en la matriz de chips con el historial');
  for (const k of MATRIZ) filas.push({ k, j: await soloPrompt(AP, crudoDeFila(k)) });
  const conOtro = filas.filter(f => f.k.otro);
  const malos = { tipo: [], entrada: [], cuenta: [], monto: [], linea: [], anterior: [], ejemplos: [], hace: [], cinco: [], revision: [], montoTxt: [], pres: [], r2: [] };
  for (const { k, j } of conOtro) {
    const sys = String(j.systemPrompt || ''), g = j.gestor || {};
    const cli = seccion(sys, 'El cliente');
    if (g.tipoAngel !== 'seguimiento' || !g.otroDiaAngel || g.otroDiaAngel.dias !== k.otro) malos.tipo.push(`${k.id} (${g.tipoAngel} ${JSON.stringify(g.otroDiaAngel)})`);
    const ent = (cli.match(/Empieza así, tal cual \([^)]*\): «([^»]+)»/) || [])[1] || '';
    if (!/(?:Soy|Le habla|Le escribe|Mi nombre es) Angel Ubaldo,? (?:soy )?gestor de cobranza de Banco Azteca\.$/.test(ent) || !/Francisco/.test(ent)) malos.entrada.push(k.id + ': ' + ent);
    if (/Su cuenta, con # y en negritas|No te presentes otra vez/.test(sys)) malos.cuenta.push(k.id);
    if (!(k.hoja.cifra === 'sugerido' ? /Su pago sugerido es de \*\$600\*/.test(sys) : /Lo que pides lleva su monto, en negritas: \*\$1,250\*\./.test(cli))) malos.monto.push(k.id);
    if (!cli.includes(`Ya le escribiste ${k.otro} por su pago`) || !/No sabes si te contestó: no digas que no te ha contestado/.test(cli)) malos.linea.push(k.id);
    if (!/## Lo que le escribiste (?:el|ayer)/.test(sys) || /## Lo que ya le escribiste hoy/.test(sys)) malos.anterior.push(k.id);
    if (!/seguimientos, con tu nombre, a OTROS clientes \(ya se les había escrito otro día\)/.test(sys)) malos.ejemplos.push(k.id);
    const ejs = (g.textosEjemplo || []).join(' ');
    if (/hace (?:un momento|rato)/.test(ejs)) malos.hace.push(k.id);
    if ((g.ejemplos || []).some(id => ['s09', 's11', 's25', 's28', 's30'].includes(id)) || (g.ejemplos || []).some(id => id[0] !== 's')) malos.cinco.push(k.id + ' ' + (g.ejemplos || []).join('.'));
    const exige = (g.exigir || []).map(x => x.txt), prohibe = (g.prohibir || []).map(x => x.txt);
    const formaDe = rx => ((g.exigir || []).find(x => rx.test(x.txt)) || {}).forma;
    if (!exige.some(x => /^tu presentación/.test(x)) || exige.some(x => /^su cuenta tal cual/.test(x)) || !formaDe(/^que retomas lo que le escribiste/)
        || (k.hoja.cifra !== 'sugerido' && !formaDe(/^su monto tal cual/)) || !prohibe.some(x => /^no sabes si te contestó/.test(x)) || !prohibe.some(x => /^tu mensaje anterior fue/.test(x))
        || (g.prohibir || []).filter(x => /^(?:no sabes si te contestó|tu mensaje anterior fue)/.test(x.txt)).some(x => x.forma)) malos.revision.push(k.id);
    if (Number(g.montoEnTexto) !== (k.hoja.cifra === 'sugerido' ? 600 : 1250)) malos.montoTxt.push(k.id + ' ' + g.montoEnTexto);
    if (!/el saludo y tu presentación/.test(seccion(sys, 'Formato'))) malos.pres.push(k.id);
    // r2 · Encima de su mensaje anterior, ni su cuenta ni su atraso; las negritas, solo en el monto.
    if (!/no repitas sus frases ni le vuelvas a dar su cuenta y su atraso/.test(seccion(sys, 'Lo que le escribiste')) || !/Negritas de WhatsApp \(\*…\*\) solo en el monto\./.test(seccion(sys, 'Formato'))
        || !(g.prohibir || []).some(x => /^no le repitas su cuenta ni su atraso/.test(x.txt) && x.forma)) malos.r2.push(k.id);
  }
  ok(!malos.tipo.length, `los ${conOtro.length} casos con el historial: seguimiento de otro día, con sus días`, malos.tipo.join(' | '));
  ok(!malos.entrada.length, 'la entrada es la del primer mensaje: su nombre y tu presentación', malos.entrada.join(' | '));
  ok(!malos.pres.length, 'el Formato: «Entra con la entrada de arriba (el saludo y tu presentación)»', malos.pres.join(' '));
  ok(!malos.r2.length, 'r2 · encima de su mensaje anterior, «…ni le vuelvas a dar su cuenta y su atraso»; las negritas, solo en el monto; su cuenta otra vez, de forma', malos.r2.join(' '));
  ok(!malos.cuenta.length, 'sin la línea de la cuenta y sin «No te presentes otra vez»', malos.cuenta.join(' '));
  ok(!malos.monto.length, '«Lo que pides lleva su monto, en negritas: *$1,250*.» (con el sugerido, su pago sugerido)', malos.monto.join(' '));
  ok(!malos.linea.length, '«Ya le escribiste el lunes por su pago…» y «No sabes si te contestó…»', malos.linea.join(' '));
  ok(!malos.anterior.length, '«## Lo que le escribiste el lunes» (no «Lo que ya le escribiste hoy»)', malos.anterior.join(' '));
  ok(!malos.ejemplos.length, 'sus ejemplos: seguimientos «(ya se les había escrito otro día)»', malos.ejemplos.join(' '));
  ok(!malos.hace.length, 'ninguno de sus ejemplos dice «hace un momento / hace rato»', malos.hace.join(' '));
  ok(!malos.cinco.length, 'solo seguimientos, y ninguno de los cinco que no sirven (s09 s11 s25 s28 s30)', malos.cinco.join(' | '));
  ok(!malos.revision.length, 'la revisión: la presentación sí; la cuenta no; el monto y que retoma, de forma; que no contestó y «hace un momento», de fondo', malos.revision.join(' '));
  ok(!malos.montoTxt.length, 'el monto que lleva el texto (montoEnTexto): su monto (o el sugerido)', malos.montoTxt.join(' '));
  const ejemplos = conOtro.map(f => (String(f.j.systemPrompt).match(/Retoma tu mensaje una vez y con su día, por ejemplo: «([^»]+)» \(con tus palabras\)/) || [])[1] || '');
  ok(ejemplos.every(e => /^(?:¿)?[A-ZÁÉÍÓÚ]/.test(e) && P.RETOMAS_V493.some(x => x.rx.test(e))),
    'r3 · el prompt da UNA forma de retomarlo, la que escogió JS, con mayúscula', ejemplos.filter(e => !/^(?:¿)?[A-ZÁÉÍÓÚ]/.test(e)).join(' | '));
  const eDom = ejemplos[conOtro.findIndex(f => f.k.id === 'tercero')] || '';
  ok(eDom && !/\bretom/i.test(eDom), `r3 · el domingo, su mensaje del jueves decía «Retomo el mensaje…»: la forma es otra («${eDom}»)`);
  const t3 = filas.find(f => f.k.id === 'tercero').j.systemPrompt;
  ok(/Ya le escribiste el lunes y el jueves por su pago/.test(t3) && /## Lo que le escribiste el jueves/.test(t3) && /ya van en tu mensaje del jueves/.test(t3),
    'el tercero (domingo): «Ya le escribiste el lunes y el jueves…», «Lo que le escribiste el jueves», «ya van en tu mensaje del jueves»');
  const tp = filas.find(f => f.k.id === 'dia-de-pago').j.systemPrompt;
  ok(/- Hoy es su día de pago \(lunes\): dilo una vez, después de retomar tu mensaje/.test(tp), 'si hoy es su día de pago (lunes 12): «Hoy es su día de pago (lunes): dilo una vez, después de retomar tu mensaje…»');
  const tq = filas.find(f => f.k.id === 'visita/media').j.systemPrompt;
  ok(!/Hoy es su día de pago|Su día de pago fue/.test(tq), 'el jueves no es su día de pago: no se dice (ni «fue el lunes»: ya lo dijo el primero)');
  const tn = filas.find(f => f.k.id === 'noche').j.systemPrompt;
  ok(/Buenas noches/.test(tn) && /Ya le escribiste el lunes/.test(tn), 'de noche: con el saludo de la noche, igual seguimiento de otro día');
  const tl = filas.find(f => f.k.id === 'corto'), td = filas.find(f => f.k.id === 'detallado'), tm = filas.find(f => f.k.id === 'visita/media');
  const lg = f => (String(f.j.systemPrompt).match(/Largo: de (\d+) a (\d+) palabras/) || []).slice(1).map(Number);
  ok(lg(tl)[1] < lg(tm)[1] && lg(tm)[1] < lg(td)[1], `el largo sigue la Extensión (Corto ${lg(tl).join('–')}, Normal ${lg(tm).join('–')}, Detallado ${lg(td).join('–')})`);
  // Más corto que el primer mensaje del mismo caso.
  const prim = filas.find(f => f.k.id === 'sin-hilo/media');
  ok(lg(tm)[1] < lg(prim)[1], `más corto que el primer mensaje del mismo caso (${lg(tm).join('–')} contra ${lg(prim).join('–')})`);
  const camp = filas.find(f => f.k.id === 'campana').j;
  ok(camp.gestor && camp.gestor.tipoAngel === 'primer' && !camp.gestor.otroDiaAngel, 'con la campaña: primer mensaje (va en su propio mensaje, v481)', camp.gestor && camp.gestor.tipoAngel);
  const dia = filas.find(f => f.k.id === 'dialogo').j;
  ok(dia.gestor && dia.gestor.forma !== 'angel', '«Saber qué pasó» sigue con su prompt (no lleva los ejemplos)');
  const nv = filas.find(f => f.k.id === 'nota-no-visita').j;
  ok(nv.gestor && nv.gestor.otroDiaAngel && !(nv.gestor.cierreAngel && nv.gestor.cierreAngel.oferta) && !/Al final, antes de la despedida, tal cual/.test(nv.systemPrompt),
    'con «no quiere que pase a su domicilio»: seguimiento de otro día y sin oferta (la nota manda)');
  const sinNombre = await soloPrompt(AP, crudoDe({ cli: cliente({ nombre: 'GARCIA' }), memoria: memoriaCon(H_LUN()) }));
  ok(sinNombre.gestor && sinNombre.gestor.otroDiaAngel && /Empieza así, tal cual \([^)]*\): «(?:Hola, )?[Bb]uen[oa]s? [^,»]+\. (?:Soy|Le habla|Le escribe|Mi nombre es) /.test(sinNombre.systemPrompt),
    'sin nombre seguro: la entrada sin nombre, con tu presentación', (sinNombre.systemPrompt.match(/Empieza así[^\n]*/) || [''])[0]);
  // El diagnóstico (la línea de los ejemplos) dice que es de otro día: por el modo final con Gemini simulado.
  const linea = await (async () => {
    const real = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { role: 'model', parts: [{ text: 'Buenos días, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Retomo el mensaje que le mandé el lunes. Si ya realizó su pago, envíeme el comprobante; si todavía no, dígame si hoy puede realizar su pago de *$1,250*. ¡Que tenga buen día!' }] }, finishReason: 'STOP' }], modelVersion: 'simulado' }), text: async () => '' });
    try {
      const crudo = crudoDe({ memoria: memoriaCon(H_LUN()) });
      const r = await conReloj(crudo.gestor.ahora, () => AP.handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, final: true }) }));
      return String((JSON.parse(r.body) || {}).diagnostico || '');
    } finally { globalThis.fetch = real; }
  })();
  ok(/\(seguimiento de otro día: el lunes\)/.test(linea), 'el diagnóstico dice «(seguimiento de otro día: el lunes)»', (linea.match(/ángulo:[^\n]*/) || [linea.slice(0, 200)])[0]);
}

// ── D · la revisión ───────────────────────────────────────────────────
if (reglas) {
  console.log('\nD · la revisión del seguimiento de otro día');
  const crudo = crudoDe({ memoria: memoriaCon(H_LUN()) });
  const j = await soloPrompt(AP, crudo);
  const g = j.gestor || {}, opc = opcionesDe(crudo, g), rel = { ...opc, gestor: P.relajarGestorAngel(g) };
  const ent = (j.systemPrompt.match(/Empieza así, tal cual \([^)]*\): «([^»]+)»/) || [])[1] || '';
  const desp = (j.systemPrompt.match(/sin nada después: «([^»]+)»/) || [])[1] || '';
  const oferta = (j.systemPrompt.match(/Al final, antes de la despedida, tal cual: «([^»]+)»/) || [])[1] || '';
  const arma = cuerpo => [ent, cuerpo, oferta, desp].filter(Boolean).join(' ');
  const t0 = arma('Retomo el mensaje que le mandé el lunes para saber si alcanzó a revisarlo. Si ya realizó su pago, envíeme el comprobante y lo verificamos; si todavía no, dígame si hoy puede cubrir su pago de *$1,250*. Con eso dejo anotado lo que corresponde en su cuenta.');
  const gr0 = G.validarSalidaIA(t0, opc);
  ok(gr0.ok, 'el obediente (su presentación, retoma con su día, el comprobante, su pago con su monto, la oferta y la despedida) pasa', criticos(gr0) + ' · ' + t0);
  const conCuenta = arma('Le escribí el lunes por su cuenta *#01-01-09300-1774740*. Si ya realizó su pago, envíeme el comprobante; si todavía no, dígame si hoy puede cubrir su pago de *$1,250*. Con eso dejo anotado lo que corresponde en su cuenta.');
  // (r2 · En la prueba real la repetía en 4 de 9, con «…donde todavía me aparece un atraso de…».)
  const grC = G.validarSalidaIA(conCuenta, opc);
  ok(!grC.ok && /no le repitas su cuenta ni su atraso: ya van en tu mensaje del lunes/.test(criticos(grC)) && G.validarSalidaIA(conCuenta, rel).ok,
    'r2 · si repite su cuenta: no pasa («no le repitas su cuenta ni su atraso…») y la relajada lo deja (de forma)', criticos(grC));
  for (const [frase, que] of [['Sé que no me ha contestado, pero', '«no me ha contestado»'], ['Quizá no ha tenido oportunidad de responderme, por eso', '«no ha tenido oportunidad de responderme»'],
                              ['Hace un momento le escribí y', '«hace un momento le escribí»'], ['Hoy temprano le escribí y', '«hoy temprano le escribí»']]) {
    const tx = t0.replace('Retomo el mensaje que le mandé el lunes para saber si alcanzó a revisarlo.', `${frase} retomo el mensaje que le mandé el lunes.`);
    negativa(!G.validarSalidaIA(tx, opc).ok && !G.validarSalidaIA(tx, rel).ok, `${que}: no pasa, tampoco relajada (de fondo)`, criticos(G.validarSalidaIA(tx, rel)));
  }
  const sinRetomar = t0.replace('Retomo el mensaje que le mandé el lunes para saber si alcanzó a revisarlo.', 'Quería saber cómo vamos con su pago.');
  const grR = G.validarSalidaIA(sinRetomar, opc);
  ok(!grR.ok && /que retomas lo que le escribiste el lunes/.test(criticos(grR)) && G.validarSalidaIA(sinRetomar, rel).ok, 'sin retomar su mensaje: no pasa («que retomas lo que le escribiste el lunes») y la relajada lo deja (de forma)', criticos(grR));
  const sinMonto = t0.replace('cubrir su pago de *$1,250*', 'cubrir su pago');
  const grM = G.validarSalidaIA(sinMonto, opc);
  ok(!grM.ok && /su monto tal cual/.test(criticos(grM)) && G.validarSalidaIA(sinMonto, rel).ok, 'sin su monto: no pasa («su monto tal cual») y la relajada lo deja (de forma)', criticos(grM));
  const sinPres = t0.replace(/ (?:Soy|Le habla|Le escribe|Mi nombre es) Angel Ubaldo,? (?:soy )?gestor de cobranza de Banco Azteca\./, '');
  negativa(!G.validarSalidaIA(sinPres, opc).ok && /tu presentación/.test(criticos(G.validarSalidaIA(sinPres, opc))), 'sin su presentación: no pasa (es otro día)', criticos(G.validarSalidaIA(sinPres, opc)));
  const platica = t0.replace('Retomo el mensaje que le mandé el lunes para saber si alcanzó a revisarlo.', 'Como platicamos el lunes, retomo el mensaje.');
  const grPl = G.validarSalidaIA(platica, opc);
  ok(!grPl.ok && /di que le escribiste \(«le escribí el lunes»\)/.test(criticos(grPl)), 'sin plática ni acuerdo: la corrección dice «le escribí el lunes» (no «le comenté hace rato»)', criticos(grPl));
}

// ── E · el banco de respaldo ──────────────────────────────────────────
if (reglas) {
  console.log('\nE · el banco de respaldo');
  const crudo = crudoDe({ memoria: memoriaCon(H_LUN()) });
  const { entrada } = E.desdeCrudoIA(crudo);
  const b = await conReloj(aLas(JUE, 11), () => B.armarBancoAngel(entrada, { crudo, tambienSeguimiento: X.seguimientoDelModelo(entrada), hilo: true }));
  ok(b && b.tipo === 'seguimiento' && b.diag.otroDia === 'el lunes' && b.id[0] === 's', 'el jueves, el banco de respaldo (lo pide armar-prompt con `hilo`) también escribe su seguimiento de otro día', JSON.stringify(b && b.diag));
  const b0 = await conReloj(aLas(JUE, 11), () => B.armarBancoAngel(entrada, { crudo }));
  ok(b0 && b0.tipo === 'primer', 'sin `hilo` (el banco primero, sin los ejemplos: la v459), como antes: primer mensaje', b0 && b0.tipo);
  ok(b && /^(?:Hola, )?(?:¿cómo está\? )?Buen[oa]s [^.]+, señor Francisco\. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca\. /i.test(b.texto), 'con su nombre y tu presentación después del saludo', b && b.texto);
  ok(b && !/hace (?:un momento|rato)/.test(b.texto) && !b.texto.includes(CUENTA), 'sin «hace un momento» y sin su cuenta', b && b.texto);
  ok(b && (/\*\$1,250\*/.test(b.texto) || !/dígame si hoy puede (?:realizar|cubrir) su pago\b/.test(b.texto)), 'su monto en lo que pide, si lo pide así («…cubrir su pago completo de *$1,250*»)', b && b.texto);
  const OF = P.OFERTAS_V477.map(o => o.t);
  ok(b && OF.some(o => new RegExp(o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' Que tenga (?:un|una) (?:excelente|muy buen[oa]?) (?:día|tarde)\\.$').test(b.texto)), 'la oferta, justo antes de su despedida', b && b.texto.slice(-180));
  // Sus 25 seguimientos que sirven, uno por uno: pasan su verificación y su huella se reconoce.
  const d = { trato: 'señor', nombre: 'Francisco', yo: 'Angel Ubaldo', yoPila: 'Angel', cuenta: '#' + CUENTA, monto: 1250, franja: 'tarde', anteriorHoy: true, minutos: 0,
              otroDia: { dias: 'el lunes', ultimo: 'el lunes', n: 1, fechas: [LUN] } };
  const sirven = B.PLANTILLAS.filter(p => p.tipo === 'seguimiento' && !B.excluirDeOtroDiaV493(p));
  const conProblema = [], sinHuella = [], conMonto = [];
  for (const p of sirven) {
    const t = B.seguimientoDeOtroDiaV493(B.renderPlantilla(p, d), d);
    const v = B.verificarTextoBanco(t, d, 'seguimiento');
    if (v.length) conProblema.push(`${p.id}: ${v.join(' · ')}`);
    if (B.idDeTexto(t) !== p.id) sinHuella.push(p.id);
    if (/\*\$1,250\*/.test(t)) conMonto.push(p.id);
  }
  ok(sirven.length === 25 && !conProblema.length, `sus 25 seguimientos que sirven, como de otro día, pasan la verificación del banco`, conProblema.join(' | '));
  ok(!sinHuella.length, 'y su huella se reconoce (el mensaje siguiente lo cuenta como su seguimiento)', sinHuella.join(' '));
  ok(conMonto.length >= 15, `su monto en lo que pide en ${conMonto.length} de 25 (los que dicen «realizar / cubrir su pago»)`, conMonto.join(' '));
  negativa(B.verificarTextoBanco(B.renderPlantilla(sirven[0], d).replace(/^([^.]+\.)/, '$1 Soy Angel Ubaldo, gestor de cobranza de Banco Azteca.'), { ...d, otroDia: null }, 'seguimiento').some(x => /no se presenta/.test(x)),
    'el del mismo día sigue sin presentarse (la verificación lo marca)');
  // Al día siguiente del de otro día del banco, el tercero lo reconoce por su huella.
  const turnosB = [...H_LUN(), turno(b ? b.texto : '', aLas(JUE, 11) + 60e3)];
  const r = decide({ turnos: turnosB, ahora: aLas(DOM, 11), conSellos: false });
  ok(otroDe(r) && r.otroDia.dias === 'el lunes y el jueves', 'el domingo, con el del banco del jueves en el historial: «el lunes y el jueves» (sin sellos, por su huella)', JSON.stringify(r));
}

// ── F · lo de antes no cambia ─────────────────────────────────────────
function enProceso(args, env) {
  const s = spawnSync(process.execPath, ['--no-warnings', AQUI, ...args], { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (s.status !== 0) return { error: (s.stderr || s.stdout || '').slice(0, 600) };
  return { filas: s.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
}
let apa = null, enc = null;
if (!forzar) {
  console.log('\nF · lo de antes no cambia: sin historial y con el del mismo día');
  apa = enProceso(['--matriz', RAIZ], { CONVAU_SEGUIMIENTO: 'apagado' });
  enc = enProceso(['--matriz', RAIZ], { CONVAU_SEGUIMIENTO: '' });
  if (apa.error || enc.error) mal('no se pudo correr la matriz: ' + (apa.error || enc.error));
  else {
    const antes = MATRIZ.filter(k => !k.otro).map(k => k.id);
    const dif = antes.filter(id => JSON.stringify(enc.filas.find(f => f.id === id)) !== JSON.stringify(apa.filas.find(f => f.id === id)));
    ok(enc.filas.length === MATRIZ.length && !dif.length, `en los ${antes.length} casos sin seguimiento de otro día (sin historial, el mismo día, la campaña, «Saber qué pasó»), encendido = apagado byte por byte`, dif.join(' '));
    const cambia = MATRIZ.filter(k => k.otro).map(k => k.id).filter(id => JSON.stringify(enc.filas.find(f => f.id === id)) === JSON.stringify(apa.filas.find(f => f.id === id)));
    negativa(!cambia.length, `y en los ${MATRIZ.filter(k => k.otro).length} con el historial sí cambia (la comparación distingue)`, cambia.join(' '));
  }
}

// ── G · el interruptor y la versión anterior ──────────────────────────────────────
if (!forzar) {
  console.log('\nG · el interruptor (CONVAU_SEGUIMIENTO=apagado) y la versión anterior');
  const r = spawnSync(process.execPath, ['--no-warnings', AQUI, '--forzar-reglas', '--sin-historia'],
                      { env: { ...process.env, CONVAU_SEGUIMIENTO: 'apagado' }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const rojas = String(r.stdout || '').split('\n').filter(l => /^\s+✗/.test(l));
  negativa(r.status === 1 && rojas.length >= 15, `con el interruptor apagado, A a E salen rojo (${rojas.length} rojas)`, rojas.length ? '' : String(r.stderr || r.stdout || '').slice(0, 400));
  if (apa && !apa.error) {
    const jue = apa.filas.filter(f => MATRIZ.find(k => k.id === f.id).otro);
    ok(jue.length && jue.every(f => f.gestor && f.gestor.tipoAngel === 'primer' && !f.gestor.otroDiaAngel), `apagado, el jueves con el historial vuelve el primer mensaje (${jue.length} casos)`,
       jue.filter(f => !(f.gestor && f.gestor.tipoAngel === 'primer')).map(f => f.id).join(' '));
  }
  // Va sobre la v477: con ella apagada, tampoco hay seguimiento de otro día.
  const sinCierre = enProceso(['--matriz', RAIZ], { CONVAU_CIERRE: 'apagado', CONVAU_SEGUIMIENTO: '' });
  if (sinCierre.error) mal('no se pudo correr la matriz con la v477 apagada: ' + sinCierre.error);
  else ok(sinCierre.filas.every(f => !(f.gestor && f.gestor.otroDiaAngel)), 'con la v477 apagada (CONVAU_CIERRE=apagado), tampoco hay seguimiento de otro día: va sobre ella');
  if (sinHistoria) console.log('  · apagado = la versión anterior byte por byte: necesita la historia de git (se corre sin --sin-historia)');
  else if (apa && !apa.error) {
    try {
      // La versión anterior: el padre del commit que agregó el interruptor (antes del commit, HEAD).
      const agrego = execFileSync('git', ['-C', RAIZ, 'log', '--format=%H', '-S', 'CONVAU_SEGUIMIENTO', '--', 'netlify/lib/prompt-gestor.mjs'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).pop();
      const baseGit = agrego ? agrego + '^' : 'HEAD';
      const dir = mkdtempSync(join(tmpdir(), 'antes-'));
      execFileSync('bash', ['-c', `git -C "${RAIZ}" archive "${baseGit}" netlify www | tar -x -C "${dir}"`]);
      const antes = enProceso(['--matriz', dir], {});
      rmSync(dir, { recursive: true, force: true });
      const corto = execFileSync('git', ['-C', RAIZ, 'rev-parse', '--short', baseGit], { encoding: 'utf8' }).trim();
      if (antes.error) mal('no se pudo correr la matriz en la versión anterior: ' + antes.error);
      else {
        const dif = apa.filas.filter((f, i) => JSON.stringify(f) !== JSON.stringify(antes.filas[i])).map(f => f.id);
        ok(!dif.length && antes.filas.length === apa.filas.length, `apagado = la versión anterior (${corto}) byte por byte en los ${apa.filas.length} prompts, también con el historial (system, user, revisión, palancas y respaldo)`, dif.join(' '));
        negativa(antes.filas.filter(f => MATRIZ.find(k => k.id === f.id).otro).every(f => f.gestor && f.gestor.tipoAngel === 'primer'),
                 'la versión anterior escribía un primer mensaje el jueves (C saldría rojo sobre ella)');
      }
    } catch (e) { console.log('  · sin historia de git utilizable (' + String(e.message || e).split('\n')[0] + '): se omite apagado = la versión anterior'); }
  }
}

console.log(`\n${comprobaciones} comprobaciones · ${problemas} problemas`);
process.exit(problemas ? 1 : 0);
