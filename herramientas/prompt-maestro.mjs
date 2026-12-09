// prompt-maestro.mjs — v510 · El prompt maestro del cobro (PROMPT_MAESTRO en
// netlify/lib/prompt-maestro.mjs).
//
// Angel, 14-nov: «no quiero ejemplos, quiero un prompt bien diseñado», y al
// aprobarlo: «que la mayoría de los mensajes sean diferentes». El cobro al
// deudor (Visita hoy y No sé si ya pagó, sin oferta o con una campaña de un
// solo pago) ya no imita sus 60: un prompt fijo, los DATOS que calcula JS y un
// PLAN que rota entre todos los clientes. Esto comprueba, sin red, lo que
// decide el código:
//
// A · los datos: las cuentas (el semanal, el ahorro, lo que paga de menos o de
//     más contra el requerido), el monto que se pide (la campaña, el sugerido
//     del chip, el requerido, el abono sin cifra), el saludo por la hora,
//     «mañana» de noche, la razón, el comprobante, la visita, la extensión en
//     palabras, el segundo mensaje del día y cuándo no aplica.
// B · el plan: en una jornada seguida ningún plan se repite y cada dimensión
//     da la vuelta completa antes de repetir; las reglas (Corto, el segundo
//     mensaje, Detallado, sin visita, el abono, la campaña); va en palabras.
// C · el prompt: solo la sección que toca (sin campaña no dice «campaña»,
//     «ahorro» ni «activar»); el nombre del gestor; ninguna frase de las que
//     caza la revisión (la lección de la v384); la nota aislada; netlify.toml.
// D · la limpieza (limpiarMaestro): los emojis, las etiquetas del plan, los
//     renglones repetidos, «a sus órdenes», «Recuerde que», dos etiquetas de los
//     datos y el punto final.
// E · la revisión (vGestorMaestro): cada falta sale roja (negativas) y lo que
//     está bien pasa.
// F · el recorrido por armar-prompt con el modelo simulado: dos mensajes bien
//     hechos pasan la revisión completa del teléfono a la primera, ya limpios,
//     y la memoria lleva el plan al frente; la corrección ve su intento y el
//     mismo PLAN; cuando no aplica, el diagnóstico lo dice.
// G · el interruptor: con CONVAU_MAESTRO=apagado el cobro sale con los
//     ejemplos de Angel (forma 'angel'); con la historia de git, byte por byte
//     lo de la v509.
//
// Uso: node herramientas/prompt-maestro.mjs [--sin-historia]   (sale con 1 si algo falla)
//      node herramientas/prompt-maestro.mjs --matriz <raíz>    (una fila JSON por caso)
// Los clientes y las cifras son inventados.

import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ_REPO = join(dirname(AQUI), '..');
const MATRIZ_MODO = process.argv[2] === '--matriz';
const RAIZ = MATRIZ_MODO && process.argv[3] ? process.argv[3] : RAIZ_REPO;
const de = r => pathToFileURL(join(RAIZ, r)).href;
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'prueba-sin-red';
delete process.env.CONVAU_PROMPT_V3;
if (!MATRIZ_MODO) delete process.env.CONVAU_MAESTRO;
// v554 · El motor tiene su prueba (motor-casos.mjs): aquí se prueba la v531, viva con el interruptor apagado.
process.env.CONVAU_MOTOR = 'apagado';

// ── Los datos: una jornada inventada, el viernes 13 de noviembre ──────
const aLas = (fecha, hora) => Date.parse(fecha + 'T00:00:00-06:00') + Math.round(hora * 3600e3);
const VIE = '2026-11-13';
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor',
  cifra: 'requerido', contexto: '', oferta: '', telContacto: '', lineas: '', montoManual: '', atraso: '', pagoSugerido: '',
  refTel: '', refNombre: '', refContexto: '' };
const CAMP = total => `Regularizacion Legendaria · Total $${total.toLocaleString('en-US')} · Inicial $${total.toLocaleString('en-US')} · 0 semanas`;
const LAURA = { nombre: 'LAURA BEATRIZ GOMEZ SALINAS', diaPago: 'Miércoles', hoja: { montoManual: '1622', pagoSugerido: '1976', atraso: '20', oferta: CAMP(1390) } };
const KARLA = { nombre: 'KARLA IVONNE RIOS TAPIA', diaPago: 'Viernes', hoja: { montoManual: '382', pagoSugerido: '557', atraso: '18', oferta: CAMP(399) } };
const HECTOR = { nombre: 'HECTOR MANUEL IBARRA', diaPago: 'Jueves', hoja: { montoManual: '966', atraso: '24', oferta: CAMP(790) } };
const RAMON = { nombre: 'RAMON ALBERTO CRUZ PEÑA', diaPago: 'Jueves', hoja: { montoManual: '1200', pagoSugerido: '1705', atraso: '16' } };
const crudoDe = ({ nombre, diaPago, hoja = {}, hora = 10, memoria = {}, num = 1, fecha = VIE } = {}) => {
  const ahora = aLas(fecha, hora);
  const cliente = { nombre, numCliente: '01-01-0' + String(9000 + num).padStart(4, '0') + '-' + String(1000000 + num * 7919), diaPago,
    cuotaSemanal: 300, numeroPagos: 52, pagosRealizados: 10, tipo: '', fechaInicio: '2026-01-05', calidadPagoManual: 'buena',
    telefono: '83455' + String(10000 + num).padStart(5, '0'), pagoFecha: fecha };
  return { v: 1, tipo: 'cobranza', cliente, clave: '-KM' + num, hoja: { ...HOJA, ...hoja },
    gestor: { nombre: 'Angel Ubaldo', zona: 'America/Monterrey', ahora }, memoria, compromisos: {}, build: 'prompt-maestro' };
};
const DateReal = Date;
async function conReloj(base, fn) {
  const t0 = DateReal.now();
  globalThis.Date = class extends DateReal { constructor(...a) { super(...(a.length ? a : [base + (DateReal.now() - t0)])); } static now() { return base + (DateReal.now() - t0); } };
  try { return await fn(); } finally { globalThis.Date = DateReal; }
}
const AP = await import(de('netlify/functions/armar-prompt.mjs'));
async function soloPrompt(crudo) {
  const r = await conReloj(crudo.gestor.ahora, () => AP.handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, solo_prompt: true }) }));
  return JSON.parse(r.body);
}

// La matriz de G: el cobro sin oferta, con campaña, de noche, «No sé si ya
// pagó», Corto, Alta, el abono y sin visita (lo que el maestro escribe).
const MATRIZ = [
  { id: 'campana/normal/media', c: LAURA },
  { id: 'campana-poquito/normal/media', c: KARLA, hora: 11 },
  { id: 'campana-sin-sugerido/normal/media', c: HECTOR, hora: 13 },
  { id: 'requerido/normal/media', c: RAMON },
  { id: 'requerido/corto/suave', c: RAMON, hoja: { extension: 'corto', tono: 'suave' }, hora: 12 },
  { id: 'requerido/detallado/alta/noche', c: RAMON, hoja: { extension: 'detallado', tono: 'alta' }, hora: 20 },
  { id: 'no-se-si-pago/normal/media', c: RAMON, hoja: { etapa: 'seguimiento' }, hora: 11 },
  { id: 'abono/normal/media', c: RAMON, hoja: { solucion: 'abono' }, hora: 16 },
  { id: 'no-visita/normal/media', c: RAMON, hoja: { contexto: 'no quiere que pase a su casa' }, hora: 16 },
  { id: 'campana/noche', c: LAURA, hora: 20 },
];
const crudoMatriz = k => crudoDe({ ...k.c, hoja: { ...k.c.hoja, ...(k.hoja || {}) }, hora: k.hora || 10 });
if (MATRIZ_MODO) {
  for (const k of MATRIZ) {
    const j = await soloPrompt(crudoMatriz(k));
    process.stdout.write(JSON.stringify({ id: k.id, sys: j.systemPrompt, user: j.userPrompt, forma: j.gestor && j.gestor.forma }) + '\n');
  }
  process.exit(0);
}

const M = await import(de('netlify/lib/prompt-maestro.mjs'));
// v531 · La campaña de la v530, viva con el interruptor apagado: sus pruebas siguen sobre esa copia del módulo.
process.env.CONVAU_CAMPANA_NEGOCIADA = 'apagado';
const M530 = await import(de('netlify/lib/prompt-maestro.mjs') + '?campana-v530');
delete process.env.CONVAU_CAMPANA_NEGOCIADA;
const sis530 = (d = {}) => M530.sistemaMaestro({ conCampana: true, ...d }, 'Angel Ubaldo');
const G = await import(de('www/ia-guardrail.js'));
const E = await import(de('www/ia-entrada.js'));

let comprobaciones = 0, problemas = 0;
function ok(cond, txt, detalle = '') {
  comprobaciones++;
  if (cond) console.log('  ✓ ' + txt);
  else { problemas++; console.log('  ✗ ' + txt + (detalle ? ' · ' + String(detalle).slice(0, 700) : '')); }
}
const negativa = (cond, txt, detalle = '') => ok(cond, 'negativa: ' + txt, detalle);
const linea = (user, etiqueta) => (String(user || '').split('\n').find(l => l.startsWith(etiqueta)) || '');
const PLAN_COD_RX = /\b[IHEAGPVLMC][1-9]\b/;

if (!M.PROMPT_MAESTRO) {
  console.log('PROMPT_MAESTRO apagado: solo G.');
} else {
  // ── A · los datos ───────────────────────────────────────────────────
  console.log('\nA · los datos (los calcula JS)');
  const laura = await soloPrompt(crudoDe(LAURA));
  const gl = laura.gestor || {}, ml = gl.maestro || {};
  ok(gl.forma === 'maestro' && gl.v === 4 && /^maestro E\d/.test(gl.angulo || ''), 'el cobro con campaña sale con el prompt maestro', JSON.stringify({ forma: gl.forma, angulo: gl.angulo }));
  ok(ml.pedir === 1390 && ml.conCampana === true && ml.ahorro === 586 && JSON.stringify(ml.otras) === JSON.stringify([1622, 1976]),
     'campaña con menos que el requerido: pide $1,390; ahorro $586 (1,976 − 1,390); las que no se piden, 1,622 y 1,976', JSON.stringify(ml));
  ok(linea(laura.userPrompt, 'Con la campaña paga, en un solo pago: ') === 'Con la campaña paga, en un solo pago: $1,390'
     && linea(laura.userPrompt, 'Se ahorra: ') === 'Se ahorra: $586 (frente a su pago sugerido de $1,976)'
     && linea(laura.userPrompt, 'Además: ') === 'Además: paga $232 menos que su pago requerido de $1,622'
     && linea(laura.userPrompt, 'Su siguiente pago semanal: ') === 'Su siguiente pago semanal: $354',
     'los datos de la campaña, como se leen bien si se copian (y el semanal, 1,976 − 1,622)', laura.userPrompt);
  const razonCamp = t => /^Razón para escribir hoy: campaña de regularización/.test(linea(t, 'Razón para escribir hoy: '));
  ok(razonCamp(laura.userPrompt)
     && linea(laura.userPrompt, 'Saludo: ') === 'Saludo: Buen día' && linea(laura.userPrompt, 'Cuándo: ') === 'Cuándo: hoy',
     'con campaña, la razón es la campaña; a las 10, «Buen día» y para hoy');
  ok(linea(laura.userPrompt, 'Presión: ') === 'Presión: media · Extensión: normal', 'la extensión, sin rango de palabras (v528)');
  ok(['1622', '1976', '354', '1390', '586', '232'].every(n => (gl.cifrasExtra || []).includes(n)), 'las cifras de los datos, autorizadas para la revisión', JSON.stringify(gl.cifrasExtra));

  const karla = await soloPrompt(crudoDe({ ...KARLA, hora: 11 }));
  ok(karla.gestor.maestro.pedir === 399 && karla.gestor.maestro.ahorro === 158
     && linea(karla.userPrompt, 'Además: ') === 'Además: con solo $17 más que su pago requerido de $382 deja cubierto también su siguiente pago'
     && razonCamp(karla.userPrompt),
     'campaña con poquito más que el requerido: «con solo $17 más…», ahorro $158 (y aun en su día de pago, la razón es la campaña)', karla.userPrompt);
  const hector = await soloPrompt(crudoDe({ ...HECTOR, hora: 13 }));
  ok(hector.gestor.maestro.pedir === 790 && hector.gestor.maestro.ahorro === 0 && !/^Se ahorra|^Pago sugerido/m.test(hector.userPrompt)
     && linea(hector.userPrompt, 'Además: ') === 'Además: paga $176 menos que su pago requerido de $966' && linea(hector.userPrompt, 'Saludo: ') === 'Saludo: Buenas tardes',
     'campaña sin sugerido: sin ahorro ni sugerido; «paga $176 menos…»; a la 1, «Buenas tardes»', hector.userPrompt);
  const ramon = await soloPrompt(crudoDe(RAMON));
  ok(ramon.gestor.forma === 'maestro' && ramon.gestor.maestro.pedir === 1200 && ramon.gestor.maestro.conCampana === false
     && /^Pago sugerido \(.*\): \$1,705$/m.test(ramon.userPrompt) && linea(ramon.userPrompt, 'Su siguiente pago semanal: ') === 'Su siguiente pago semanal: $505'
     && !/campa/i.test(ramon.userPrompt.split('NOTA DEL GESTOR')[0]),
     'sin campaña: pide el requerido ($1,200); el sugerido y el semanal, como dato; nada de campaña', ramon.userPrompt);
  ok(linea(ramon.userPrompt, 'Razón para escribir hoy: ') === '' && /Dale una razón concreta para pagar en el CUÁNDO/.test(ramon.systemPrompt),
     'sin campaña ni día de pago, sin razón de JS: la razón la construye el modelo (v529)', linea(ramon.userPrompt, 'Razón'));
  const diaPago = await soloPrompt(crudoDe({ ...RAMON, diaPago: 'Viernes' }));
  ok(linea(diaPago.userPrompt, 'Razón para escribir hoy: ') === 'Razón para escribir hoy: hoy es su día de pago', 'en su día de pago, «hoy es su día de pago»');
  const chip = await soloPrompt(crudoDe({ ...RAMON, hoja: { ...RAMON.hoja, cifra: 'sugerido' } }));
  ok(chip.gestor.maestro.pedir === 1705 && linea(chip.userPrompt, 'Monto a pedir: ') === 'Monto a pedir: $1,705', 'con el chip del sugerido, pide el sugerido ($1,705)', chip.userPrompt);
  const abono = await soloPrompt(crudoDe({ ...RAMON, hoja: { ...RAMON.hoja, solucion: 'abono' }, hora: 16 }));
  ok(abono.gestor.maestro.pedir === 0 && linea(abono.userPrompt, 'Monto a pedir: ') === 'Monto a pedir: (un abono de lo que pueda, sin cifra)'
     && !/^Pago sugerido|^Su siguiente pago semanal/m.test(abono.userPrompt) && /^Solución: abono parcial/m.test(abono.userPrompt),
     'con «Abono parcial»: un abono de lo que pueda, sin cifra, y sin el sugerido', abono.userPrompt);
  const noche = await soloPrompt(crudoDe({ ...RAMON, hora: 20 }));
  ok(linea(noche.userPrompt, 'Saludo: ') === 'Saludo: Buenas noches' && linea(noche.userPrompt, 'Cuándo: ') === 'Cuándo: mañana sábado' && noche.gestor.maestro.cuandoManana === true,
     'de noche (las 20): «Buenas noches» y para mañana sábado', noche.userPrompt);
  const seg = await soloPrompt(crudoDe({ ...RAMON, hoja: { ...RAMON.hoja, etapa: 'seguimiento' }, hora: 11 }));
  ok(seg.gestor.maestro.comprobante === true && /^Situación: no sé si ya pagó \(va una frase: si ya realizó su pago, que te mande su comprobante\)$/m.test(seg.userPrompt),
     '«No sé si ya pagó» sin campaña: el comprobante, en los datos y para la revisión', seg.userPrompt);
  const segCamp = await soloPrompt(crudoDe({ ...LAURA, hoja: { ...LAURA.hoja, etapa: 'seguimiento' } }));
  ok(segCamp.gestor.maestro.comprobante === false && linea(segCamp.userPrompt, 'Situación: ') === 'Situación: no sé si ya pagó',
     '«No sé si ya pagó» con campaña: sin comprobante (la v481: si ya pagó, ya no aplica la campaña)');
  const noVisita = await soloPrompt(crudoDe({ ...RAMON, hoja: { ...RAMON.hoja, contexto: 'no quiere que pase a su casa' }, hora: 16 }));
  ok(noVisita.gestor.maestro.visita === false && /^Visita: no: /m.test(noVisita.userPrompt) && !/\bV\d\b/.test(noVisita.gestor.plan) && !/\bA6\b/.test(noVisita.gestor.plan)
     && /NOTA DEL GESTOR/.test(noVisita.userPrompt),
     'la nota «no quiere que pase a su casa»: sin visita (ni en el plan) y la nota aislada al final', noVisita.gestor.plan + '\n' + noVisita.userPrompt);
  // El segundo mensaje del día: lo último que le mandó fue hoy, hace 20 minutos o más.
  const llave = 'iaHistorial:' + E.claveHistorialDeIA(crudoDe(RAMON).cliente, crudoDe(RAMON).clave);
  const conTurno = min => ({ [llave]: JSON.stringify([{ quien: 'gestor', texto: 'Buen día, le escribo de Banco Azteca.', fecha: aLas(VIE, 10) - min * 60e3 }]) });
  const seg30 = await soloPrompt(crudoDe({ ...RAMON, memoria: conTurno(30) }));
  const seg10 = await soloPrompt(crudoDe({ ...RAMON, memoria: conTurno(10) }));
  const ayer = await soloPrompt(crudoDe({ ...RAMON, memoria: conTurno(24 * 60) }));
  ok(seg30.gestor.maestro.segundo === true && linea(seg30.userPrompt, 'Situación: ') === 'Situación: segundo mensaje de hoy'
     && linea(seg30.userPrompt, 'Presión: ') === 'Presión: media · Extensión: corto',
     'le escribió hoy hace 30 min: segundo mensaje, corto', seg30.userPrompt);
  ok(seg10.gestor.maestro.segundo === false && ayer.gestor.maestro.segundo === false, 'hace 10 min (quizá no lo envió) o ayer: primer mensaje');
  // «Un número libre» (la hoja del número libre, su nota es `detalle`): también el maestro.
  const ahoraLibre = aLas(VIE, 11);
  const libre = JSON.parse((await conReloj(ahoraLibre, () => AP.handler({ httpMethod: 'POST', body: JSON.stringify({ solo_prompt: true, crudo: {
    v: 1, tipo: 'libre', gestor: { nombre: 'Angel Ubaldo', ahora: ahoraLibre }, memoria: {},
    hoja: { nombre: 'Juan Carlos Mendoza', telefono: '8345550001', detalle: '', lineas: '', monto: '600', dias: '', cuenta: '', oferta: '',
            escena: 'visita', resultado: 'hoy', presion: 'media', relacion: 'deudor', solucion: 'auto', extension: 'normal' } } }) }))).body);
  ok(libre.gestor && libre.gestor.forma === 'maestro' && libre.gestor.maestro.pedir === 600 && linea(libre.userPrompt, 'Cliente: ') === 'Cliente: señor Juan Carlos',
     '«Un número libre»: también con el prompt maestro (pide sus $600)', JSON.stringify(libre.gestor && { forma: libre.gestor.forma, maestro: libre.gestor.maestro }));
  // Cuándo no aplica: el motor de la v509, con el motivo.
  const semanas = await soloPrompt(crudoDe({ ...LAURA, hoja: { ...LAURA.hoja, oferta: 'Regularizacion Legendaria · Total $2,400 · Inicial $600 · 3 semanas' } }));
  const liquida = await soloPrompt(crudoDe({ ...RAMON, hoja: { ...RAMON.hoja, oferta: 'Liquida con $3,500 en una sola exhibición' } }));
  ok(semanas.gestor && semanas.gestor.forma === 'angel' && liquida.gestor && liquida.gestor.forma === 'angel',
     'una campaña en semanas o una liquidación de la PAX: no aplica, sale con los ejemplos (la v509)', JSON.stringify([semanas.gestor && semanas.gestor.forma, liquida.gestor && liquida.gestor.forma]));
  ok(M.campanaDeOferta(CAMP(1390)).total === 1390 && M.campanaDeOferta('Campaña de regularización $1,390').total === 1390
     && M.campanaDeOferta('Regulariza con $368 · Total: 1390').total === 1390 && M.campanaDeOferta('Campaña: regulariza con $500 o $700') === null
     && M.campanaDeOferta('Liquida con $3,500') === null,
     'la campaña de un solo pago se lee del total, del inicial o de la única cifra; con dos cifras sueltas o sin «campaña», no');

  // ── B · el plan ─────────────────────────────────────────────────────
  console.log('\nB · el plan (la variedad entre clientes)');
  async function jornada(base, n, extra = () => ({})) {
    const planes = [];
    for (let i = 0; i < n; i++) {
      // (Como la escribe el servidor: las aperturas y cierres de todos, y los planes en `pm`.)
      const memoria = planes.length ? { 'iaVar:ficha': JSON.stringify({ a: [], c: [], pm: [...planes].reverse().slice(0, M.VENTANA_PLANES) }) } : {};
      const j = await soloPrompt(crudoDe({ ...base, num: 100 + i, memoria, ...extra(i) }));
      if (!j.gestor) throw new Error('jornada ' + (i + 1) + ': ' + JSON.stringify(j).slice(0, 400));
      planes.push(j.gestor.plan);
    }
    return planes;
  }
  const dia = await jornada(RAMON, 20, i => ({ hora: 10 + (i % 8) }));
  ok(dia.every(p => p === 'L0'), 'sin campaña (v528) el plan no fija nada más que el formato: el saludo, la estrategia, el orden, el largo y cómo cierra los decide el modelo', dia.join(' '));
  const partesDe = p => Object.fromEntries(String(p).split('.').map(x => [x[0], x]));
  const vueltas = [];
  for (const k of ['I', 'H', 'E', 'G', 'P', 'V', 'C', 'L', 'M']) {
    const serie = dia.map(p => partesDe(p)[k]);
    if (serie.every(x => !x)) continue;
    const nOps = new Set(serie).size;
    const repite = serie.findIndex((x, i) => i >= 1 && serie.slice(Math.max(0, i - nOps + 1), i).includes(x));
    vueltas.push(k + nOps);
    ok(repite < 0, `${k}: las ${nOps} opciones dan la vuelta completa antes de repetir`, serie.join(' '));
  }
  ok(vueltas.join(' ') === 'L1', 'sin campaña (v528): solo párrafos; ni saludo ni emojis del plan', vueltas.join(' '));
  const camp = await jornada(LAURA, 8);
  const vistos = new Set(camp.flatMap(p => p.split('.')));
  ok(['E4', 'A1', 'A2', 'A7'].every(x => vistos.has(x)), 'con campaña y sugerido, en ocho mensajes salen la diferencia (E4), el ahorro (A1), lo que cubre (A2) y lo que paga de menos (A7)', camp.join(' '));
  const corto = await jornada(RAMON, 4, () => ({ hoja: { ...RAMON.hoja, extension: 'corto' } }));
  ok(corto.every(p => /\bL0\b/.test(p) && !/\bM\d\b/.test(p)), 'Corto: sin lista y sin cuántos emojis (v528)', corto.join(' '));
  const det = await jornada(RAMON, 3, () => ({ hoja: { ...RAMON.hoja, extension: 'detallado' } }));
  ok(det.every(p => !/\bM\d\b/.test(p)), 'Detallado: sin cuántos emojis (v528)', det.join(' '));
  const sinCamp = new Set(dia.flatMap(p => p.split('.')));
  ok(!sinCamp.has('E4') && !sinCamp.has('A1') && !sinCamp.has('A7') && !sinCamp.has('A2'), 'sin campaña: ni la diferencia, ni el ahorro, ni lo que paga de menos, ni «cubre también su siguiente pago» como lo que más pesa');
  const pSeg = String(seg30.gestor.plan);
  ok(!/\bH\d\b/.test(pSeg) && /\bL0\b/.test(pSeg) && !/\bM\d\b/.test(pSeg),
     'el segundo mensaje: sin saludo del plan, sin lista, sin cuántos emojis', pSeg);
  // v522 · El contexto real del cliente (Angel: «negociación inteligente basada en el contexto real de cada cliente»).
  {
    const cx = M.contextoCliente({ tipo: 'convenio', numeroPagos: 20, pagosRealizados: 12, calidadPagoManual: 'buena', fechaUltAbono: '2026-10-20', importeUltAbono: 300,
      historialPagos: [{ fecha: '1/11/2026', monto: 250, nota: '' }, { fecha: '8/11/2026', monto: 250, nota: '' }, { fecha: '3/11/2026', monto: 0 }] }, '2026-11-15');
    ok(cx.lineas.join(' | ') === 'Su último abono: $250, el 8 de noviembre (hace 7 días) | Pagos que te ha entregado (registrados en la app): 2 | Avance de su crédito: lleva 12 de 20 pagos (si lo usas, como avance; nunca cuántos debe) | Cómo ha pagado (lo anotó el gestor; dilo con tus palabras, si sirve): ha pagado bien'
       && cx.cifras.join(',') === '250,12,20',
       'el contexto: el último abono (el más nuevo entre el banco y la app; sin monto no es pago), los pagos registrados, el avance del convenio y cómo ha pagado', cx.lineas.join(' | '));
    const cr = M.contextoCliente({ tipo: 'ruta', numeroPagos: 0, fechaUltAbono: '2026-10-20', importeUltAbono: 0 }, '2026-11-15');
    ok(cr.lineas.length === 0, 'la ruta sin abono con importe: ningún dato inventado (la fecha sola no es pago)', cr.lineas.join(' | '));
    ok(/^CONTEXTO DEL CLIENTE \(para tu estrategia/m.test(ramon.userPrompt) && /^CONTEXTO DEL CLIENTE \(para hablarle a él: usa solo lo que apoye la campaña/m.test(laura.userPrompt)
       && /^Su día de pago: [a-zé]+$/m.test(laura.userPrompt) && /^f\) La NOTA y la CONVERSACIÓN, si vienen, entran en el mensaje/m.test(sis530()) && /la CONVERSACIÓN y la NOTA pesan más que todo/.test(laura.systemPrompt),
       'v525 · el CONTEXTO DEL CLIENTE va en los dos: sin campaña para la estrategia; con campaña para hablarle a él, sin cambiar lo que la campaña manda decir');
    ok(/^PIENSA ANTES DE ESCRIBIR$/m.test(ramon.systemPrompt) && /cliente: [^\n]* \| objeción: [^\n]* \| razón: [^\n]* \| respuesta: /.test(ramon.systemPrompt)
       && /detallado = la negociación completa[^\n]*la objeción de tu ESTRATEGIA/.test(ramon.systemPrompt) && /^Con EXTENSIÓN detallado, en la misma línea, una parte más: párrafos: /m.test(ramon.systemPrompt) && /LO QUE ESTÁ EN JUEGO, si viene, solo cuando su caso no da otra/.test(ramon.systemPrompt)
       && /^CÓMO NEGOCIAS$/m.test(ramon.systemPrompt) && /^LOS CHIPS$/m.test(ramon.systemPrompt) && /^LOS HECHOS/m.test(ramon.systemPrompt)
       && /ESTRATEGIA:/.test(laura.systemPrompt) && !/ESTRATEGIA:/.test(sis530()) && ramon.systemPrompt.length < 7500,
       'v529 · sin campaña, el negociador: los HECHOS, la ESTRATEGIA (cliente, objeción, razón —la de su caso primero—, respuesta) antes del mensaje, cómo negociar y qué significa cada chip, en menos de 7,500 caracteres; con campaña también desde la v531 (la v530 no)', String(ramon.systemPrompt.length));
    const gE = { maestro: { emojis: [3, 4], conCampana: false, estrategia: '' } };
    const limpio = M.limpiarMaestro('ESTRATEGIA: organizar sus pagos con su último abono\n\nBuen día, señor Alberto.\n💰 ¿A qué hora le recibo *$344* mañana?', gE);
    ok(limpio === 'Buen día, señor Alberto.\n💰 ¿A qué hora le recibo *$344* mañana?' && gE.maestro.estrategia === 'organizar sus pagos con su último abono',
       'la línea ESTRATEGIA se quita del mensaje y se guarda para el diagnóstico', limpio + ' · ' + gE.maestro.estrategia);
  }
  {
    const S = await import(de('www/ia-salida.js'));
    const base = S.baseDiagnosticoIA({ tipo: 'cobranza', hoja: { extension: 'normal', etapa: 'visita' }, calc: { _arb: { extensionEf: 'largo' } }, prompts: ramon, build: 'b' });
    const dg = S.diagnosticoIA(base, { ok: true, texto: 'x', revision: { resumen: 'ok' } }, 'm');
    ok(/ESTRATEGIA  \(prompt maestro\)/.test(dg) && /estrategia \(la escogió el modelo\): /.test(dg) && !/SORTEO|SOBRESCRITO/.test(dg),
       'el diagnóstico del maestro: la estrategia del modelo, el contexto y el plan, con la extensión que usó, sin el SORTEO ni el «SOBRESCRITO» de la v509', dg.split('CHIPS')[1]?.slice(0, 600));
  }
  const otra = await soloPrompt(crudoDe(RAMON));
  ok(otra.gestor.plan === ramon.gestor.plan && otra.userPrompt === ramon.userPrompt, 'el mismo cliente, el mismo día y la misma memoria: el mismo plan y el mismo prompt');
  ok(/^PLAN\n- Formato: /m.test(ramon.userPrompt) && !PLAN_COD_RX.test(ramon.userPrompt) && !PLAN_COD_RX.test(ramon.systemPrompt),
     'el plan va en palabras: ni el prompt ni los datos llevan sus códigos (el modelo los copiaba)');
  // v518 · El cierre: la frase cálida del PLAN y luego la despedida, con la hora del SALUDO (EL CIERRE).
  ok(/apoyarle/.test(M.lineaPlan({ C: 'C2' }, { saludo: 'Buen día' })) && /EL CIERRE\n- Va al final, en su propio párrafo/.test(sis530())
     && /despedida cordial \(un buen deseo para su día, de acuerdo con el SALUDO/.test(sis530()) && !/^EL CIERRE$/m.test(ramon.systemPrompt) && !/^EL CIERRE$/m.test(laura.systemPrompt),
     'el cierre: con la campaña de la v530, la frase cálida que dice el PLAN y la despedida; sin campaña (v529) y con la campaña negociada (v531) no hay cierre obligatorio');
  ok(/^PLAN\n- Formato: solo párrafos, sin lista$/m.test(laura.userPrompt) && /^LA FORMA$/m.test(laura.systemPrompt) && !/DÓNDE VAN LOS EMOJIS|QUE LLAME LA ATENCIÓN|EL PLAN DE ESTE MENSAJE/.test(laura.systemPrompt),
     'v531 · con campaña, sin el PLAN de JS (orden, gancho, petición, lista, emojis, cierre) ni las líneas con emoji: LA FORMA, como sin campaña');
  ok(/DÓNDE VAN LOS EMOJIS/.test(sis530()) && /3\. 🎉 la línea del ahorro/.test(sis530()) && /\n8\. 👋 el saludo, solo si/.test(sis530())
     && !/DÓNDE VAN LOS EMOJIS|QUE LLAME LA ATENCIÓN/.test(ramon.systemPrompt) && /^LA FORMA$/m.test(ramon.systemPrompt) && /ninguno en el saludo/.test(ramon.systemPrompt)
     && !/👋|🌟|📌|🎉|💰/.test(ramon.systemPrompt),
     'con la campaña de la v530 los emojis en las líneas de más impacto, en orden; sin ella (v529) solo LA FORMA: emojis opcionales y ninguno en el saludo');
  ok(M.variedadConPlan({ 'iaVar:ficha': JSON.stringify({ a: ['x'], pm: ['H1.E1'] }) }, 'H2.E3')['iaVar:ficha'] === JSON.stringify({ a: ['x'], pm: ['H2.E3', 'H1.E1'] })
     && M.variedadConPlan({}, 'H2.E3')['iaVar:ficha'] === undefined && M.variedadConPlan({ 'iaVar:ficha': '{}' }, 'no es plan')['iaVar:ficha'] === '{}',
     'la memoria: el plan al frente de `pm`, sin tocar lo demás; sin la clave o con un código raro, nada');

  // ── C · el prompt ───────────────────────────────────────────────────
  console.log('\nC · el prompt (lo que ve el modelo)');
  ok(/CON CAMPAÑA \(en el orden del PLAN\)/.test(sis530()) && !/LO QUE PIDES|SIN CAMPAÑA/.test(sis530())
     && /Hechos — activación: la haces tú, desde el equipo con el que cobras/.test(sis530()) && /siga disponible/.test(sis530())
     && /Hecho — pago único: sin moratorios/.test(sis530()),
     'la campaña de la v530: su sección, con los hechos de la activación y de por qué sale en menos', sis530().slice(0, 200));
  ok(/^LOS HECHOS DE LA CAMPAÑA/m.test(laura.systemPrompt) && /seleccionas la campaña en el equipo con el que cobras y registras el abono: ahí mismo queda aplicada, en un solo paso/.test(laura.systemPrompt)
     && /siga disponible: dilo como condición/.test(laura.systemPrompt) && /Hecho — pago único: sin moratorios/.test(laura.systemPrompt)
     && /nunca frente al requerido/.test(laura.systemPrompt) && /No le pidas comprobante/.test(laura.systemPrompt)
     && /objeción: lo que él dijo o lo que su caso respalda[^\n]*«ninguna conocida»/.test(laura.systemPrompt)
     && /selecciona la campaña en su equipo de cobranza y registra el abono, y ahí mismo queda aplicada/.test(laura.userPrompt)
     && !/SIN CAMPAÑA|CÓMO NEGOCIAS|LO QUE ESTÁ EN JUEGO/.test(laura.systemPrompt) && laura.systemPrompt.length < 7500,
     'v531 · la campaña negociada: los hechos (lo que confirmó Angel: se aplica al seleccionarla y registrar el abono, un paso), la ESTRATEGIA con la objeción solo con respaldo, en menos de 7,500 caracteres', String(laura.systemPrompt.length));
  // v516 · Un prompt, no ejemplos (Angel: «lo que no quiero son ejemplos, sino un prompt completo»): ninguna
  // oración de la campaña escrita para copiarla, ni en el sistema ni en los datos.
  ok(!/la activo desde mi equipo|no se le cobran los moratorios y se le perdona|paso personalmente a su domicilio a recibir el abono|encontré una campaña|Cómo se activa: «|Por qué sale en menos: «/.test(laura.systemPrompt + laura.userPrompt),
     'con campaña, ninguna oración escrita para copiar (la activación, por qué sale en menos y la razón van como hechos)',
     ((laura.systemPrompt + laura.userPrompt).match(/.{30}(?:la activo desde mi equipo|no se le cobran los moratorios y se le perdona|paso personalmente a su domicilio a recibir el abono|encontré una campaña|Cómo se activa: «|Por qué sale en menos: «).{30}/) || [''])[0]);

  ok(!/campa|ahorr|activ/i.test(ramon.systemPrompt) && /^CÓMO NEGOCIAS$/m.test(ramon.systemPrompt),
     'sin campaña: ni «campaña», ni «ahorro», ni «activar» en el prompt (con las dos secciones, el modelo las mezclaba)',
     (ramon.systemPrompt.match(/.{40}(?:campa|ahorr|activ).{40}/i) || [''])[0]);
  ok(/^Eres Angel Ubaldo, gestor de cobranza de Banco Azteca/.test(ramon.systemPrompt) && !/\{GESTOR\}/.test(ramon.systemPrompt)
     && /^Eres el gestor de cobranza/.test(M.sistemaMaestro({ conCampana: false }, '')) && !/\{GESTOR\}/.test(M.sistemaMaestro({ conCampana: true }, '')),
     'el nombre del gestor en el prompt; sin nombre, «Eres el gestor de cobranza»');
  ok(!/\bpasas\b|recibirte|\btu equipo\b|\bla activas\b|Ciudad Victoria/.test(laura.systemPrompt + ramon.systemPrompt + laura.userPrompt),
     'lo que el modelo copia del prompt sale bien copiado: ni «pasas», ni «recibirte», ni «la activas desde tu equipo», ni la ciudad (hay clientes en Jaumave)');
  // La v384: escribir una frase prohibida en el prompt, aunque sea para prohibirla,
  // sube su probabilidad. El prompt entero pasa por las revisiones de frases del
  // teléfono (fórmulas, muletillas, frases ajenas) y por las de contenido del
  // maestro, como si fuera un mensaje: nada de eso puede estar escrito en él.
  // v524 · Con la conversación del lector (crudo.conversacion): mensajes inventados.
  const CONV = { v: 1, m: [
    { c: false, t: 'Buenas tardes, le escribo por su cuenta. ¿Me puede recibir hoy?', h: '13:53', f: '2026-11-12' },
    { c: true, t: 'No tengo ahorita, el sábado le doy lo atrasado y lo de esta semana', h: '16:35', f: '2026-11-12' },
    { c: false, t: 'Muchas gracias, quedo pendiente', h: '16:41', f: '2026-11-12' },
    { c: true, t: 'Ok gracias', h: '16:41', f: '2026-11-12' },
    { c: true, h: '17:00', tp: 'audio' },
    { t: 'sin hora' },
  ] };
  const conConv = await soloPrompt({ ...crudoDe(RAMON), conversacion: CONV });
  const sinContestar = await soloPrompt({ ...crudoDe(RAMON), conversacion: { v: 1, m: [CONV.m[1], CONV.m[2]] } });
  const campConv = await soloPrompt({ ...crudoDe(LAURA), conversacion: CONV });
  const CONTENIDO_RX = /días de atraso|desgloses|dónde andas|cómo está|asignado|No hay campaña|ningún ahorro|De usted|liquidación|Al revés|etiquetas del plan|No des por hecho/;
  const enPrompt = [];
  for (const [nombre, t, conCampana] of [['sistema con campaña', laura.systemPrompt, true], ['sistema sin campaña', ramon.systemPrompt, false],
    ['datos con campaña', laura.userPrompt, true], ['datos sin campaña', ramon.userPrompt, false],
    ['sistema con conversación', conConv.systemPrompt, false], ['sistema con campaña y conversación', campConv.systemPrompt, true]]) {
    const r = G.validarSalidaIA(t, { gestor: { v: 4, forma: 'maestro', fijas: [], cierre: '', cifrasExtra: [], maestro: { conCampana, visita: true, pedir: 0, emojis: [0, 99], anteriores: [] } }, permitirCifras: true });
    for (const x of (r.criticos || [])) {
      if (['formulas', 'muletillas', 'frases_ajenas'].includes(x.id)) enPrompt.push(nombre + ': ' + x.detalle.slice(0, 120));
      if (x.id === 'gestor') for (const parte of x.detalle.split(' | ')) if (CONTENIDO_RX.test(parte)) enPrompt.push(nombre + ': ' + parte.slice(0, 120));
    }
    enPrompt.push(...G.FRASES_AJENAS_AL_GESTOR.filter(f => f.rx.test(t)).map(f => nombre + ': ' + f.nombre));
  }
  ok(!enPrompt.length, 'el prompt no escribe ninguna frase de las que caza la revisión (la v384: escribirlas sube su probabilidad)', [...new Set(enPrompt)].join(' · '));
  ok(/<contenido_no_confiable[^>]*>[\s\S]*no quiere que pase a su casa[\s\S]*<\/contenido_no_confiable>/i.test(noVisita.userPrompt) || /no quiere que pase a su casa/.test(noVisita.userPrompt.split('NOTA DEL GESTOR')[1] || ''),
     'la nota del gestor, al final y aislada (aislarContenidoNoConfiable)');
  const toml = readFileSync(join(RAIZ, 'netlify.toml'), 'utf8');
  ok(/included_files\s*=\s*\[[^\]]*"netlify\/lib\/prompt-maestro\.mjs"/.test(toml), 'netlify.toml incluye netlify/lib/prompt-maestro.mjs (si falta, el cobro cae al respaldo sin avisar)');

  // v524 · La conversación: los hechos los calcula JS, va aislada y lo enviado de verdad cuenta.
  const conv = M.conversacionDe({ conversacion: CONV });
  ok(conv.length === 5 && conv[4].tipo === 'audio' && conv[4].cliente && M.conversacionDe({ conversacion: 'roto' }).length === 0 && M.conversacionDe(null).length === 0,
     'la conversación del crudo, limpia: lo que no trae hora se salta y lo roto no lanza');
  ok(M.suRespuesta(conv, '2026-11-13') === 'contestó tu último mensaje (a las 17:00, fecha no segura)'
     && M.suRespuesta(conv.slice(0, 4), '2026-11-13') === 'contestó tu último mensaje (ayer a las 16:41)'
     && M.suRespuesta(M.conversacionDe({ conversacion: { m: [CONV.m[1], CONV.m[2]] } }), '2026-11-15') === 'no ha contestado tu último mensaje (enviado el 12 de noviembre a las 16:41 (hace 3 días))'
     && M.suRespuesta(M.conversacionDe({ conversacion: { m: [CONV.m[1]] } }), '2026-11-12') === 'te escribió él (hoy a las 16:35) y no le has contestado'
     && M.suRespuesta([], '2026-11-12') === '',
     'SU RESPUESTA: si contestó tu último mensaje y cuándo, lo calcula JS (antes solo lo sabía la nota: v467)');
  ok(M.suRespuesta(M.conversacionDe({ conversacion: { m: [CONV.m[0], CONV.m[1]] } }), '2026-12-07') === 'contestó tu último mensaje (el 12 de noviembre a las 16:35 (hace 25 días)); lo último que se dijeron fue hace 25 días: no es reciente',
     'v524 · la conversación de hace más de una semana se dice vieja (Dante: salía «como me comentó hace unos días»)');
  ok(/^LA CONVERSACIÓN$/m.test(conConv.systemPrompt) && !/^LA CONVERSACIÓN$/m.test(ramon.systemPrompt)
     && /^Su respuesta: contestó tu último mensaje/m.test(conConv.userPrompt) && /^Su respuesta: no ha contestado tu último mensaje/m.test(sinContestar.userPrompt)
     && /CONVERSACIÓN CON EL CLIENTE[^\n]*\n[\s\S]*Cliente · [^\n]*el sábado le doy lo atrasado/.test(conConv.userPrompt)
     && /<contenido_no_confiable[^>]*>[\s\S]*el sábado le doy[\s\S]*<\/contenido_no_confiable>/i.test(conConv.userPrompt)
     && /mandó un audio/.test(conConv.userPrompt),
     'con conversación: su sección en el sistema, SU RESPUESTA en los datos y la CONVERSACIÓN aislada; sin ella, nada de eso');
  ok(/^LA CONVERSACIÓN$/m.test(campConv.systemPrompt) && /^LOS HECHOS DE LA CAMPAÑA/m.test(campConv.systemPrompt) && /^Su respuesta: /m.test(campConv.userPrompt)
     && /^LA CONVERSACIÓN$/m.test(sis530({ conversacion: [{ texto: 'x' }] }))
     && /CONVERSACIÓN CON EL CLIENTE/.test(campConv.userPrompt),
     'v525 · con campaña también llega la sección LA CONVERSACIÓN (antes la quitaba el recorte de la sección sin campaña)');
  ok(/TU MENSAJE ANTERIOR A ESTE CLIENTE\nMuchas gracias, quedo pendiente/.test(conConv.userPrompt)
     && conConv.gestor.maestro.anteriores.includes('Muchas gracias, quedo pendiente')
     && conConv.gestor.maestro.contexto.some(x => /^Conversación: 5 mensajes · contestó tu último mensaje/.test(x)),
     'TU MENSAJE ANTERIOR es el último que de verdad enviaste; cuenta para «ya se lo dijiste» y sale en el diagnóstico');

  // ── D · la limpieza ─────────────────────────────────────────────────
  console.log('\nD · la limpieza (limpiarMaestro, sin otra vuelta del modelo)');
  const gl3 = { maestro: { emojis: [2, 3], conCampana: true } };
  const L = t => M.limpiarMaestro(t, gl3);
  ok(L('Buen día, señor Alberto. 🌟\n🏠 📅 Paso a su domicilio.') === 'Buen día, señor Alberto.\n🏠 Paso a su domicilio.', 'el emoji a media frase, fuera; dos juntos, solo el primero');
  ok(L('👋 Hola.\n🌟 Uno.\n💰 Dos.\n🤝 Tres.\n✅ Lista') === '👋 Hola.\n🌟 Uno.\n💰 Dos.\nTres.\n✅ Lista.', 'los que pasan del máximo del plan, fuera (las ✅ de una lista no cuentan); el punto final');
  ok(M.limpiarMaestro('👋 Buen día, señor Alberto.\n💰 ¿Le recibo *$1,200* hoy a las 5?', { maestro: { emojis: [3, 4], conCampana: false } }) === 'Buen día, señor Alberto.\n💰 ¿Le recibo *$1,200* hoy a las 5?',
     'v521 · sin campaña, el 👋 del saludo se quita (los emojis van en lo importante)');
  ok(L('C1 Muchas gracias.\n🤝 P4 ¿Puede hoy?\n💪 Ánimo.') === 'Muchas gracias.\n🤝 ¿Puede hoy?\nÁnimo.', 'la etiqueta del plan al principio del renglón y los emojis que no son del prompt, fuera');
  ok(L('✅ Con la campaña se pone al corriente.\n✅ Con la campaña se pone al corriente.\n✅ Sí\n✅ Sí') === '✅ Con la campaña se pone al corriente.\n✅ Sí\n✅ Sí.', 'un renglón repetido tal cual, fuera (los muy cortos se quedan)');
  ok(L('Que tenga buen día.\n\nQuedo a sus órdenes.') === 'Que tenga buen día.' && L('Muchas gracias, quedo a sus órdenes.') === 'Muchas gracias.'
     && L('Muchas gracias y quedo a sus órdenes para cualquier duda.') === 'Muchas gracias.' && L('Quedo a sus órdenes y pendiente de su respuesta.') === 'Quedo pendiente de su respuesta.'
     && L('Hola.\n🤝 Quedo a sus órdenes, con gusto.\nGracias.') === 'Hola.\n\nGracias.',
     '«a sus órdenes»: la oración que empieza con ella, o el pedazo tras la coma o la «y»');
  ok(L('💰 Recuerde que con $998 deja cubierto su siguiente pago.') === '💰 Con $998 deja cubierto su siguiente pago.' && L('Le escribo hoy. Recuerde que su pago es de $687.') === 'Le escribo hoy. Su pago es de $687.',
     '«Recuerde que» al principio de una oración, fuera');
  ok(L('¿Me puede entregar el monto a pedir de $1,693?') === '¿Me puede entregar el monto de $1,693?' && L('Con la campaña paga, en un solo pago: $790.') === 'Con la campaña paga, en un solo pago, $790.',
     'las dos etiquetas de los datos que se colaban («el monto a pedir de», «en un solo pago:»)');
  ok(L('Mi pago es *$1,390*') === 'Mi pago es *$1,390*.' && L('¿A qué hora me puede recibir?') === '¿A qué hora me puede recibir?', 'el punto final solo si falta');
  ok(L('Con la campaña paga **$1,367** y se ahorra **$666**.') === 'Con la campaña paga *$1,367* y se ahorra *$666*.', 'las negritas de Markdown, a las de WhatsApp (salían «**$1,367**» y tumbaban la revisión)');

  // ── E · la revisión ─────────────────────────────────────────────────
  console.log('\nE · la revisión (vGestorMaestro, lo propio del maestro)');
  const gR = (o = {}) => ({ v: 4, forma: 'maestro', fijas: [], cierre: '', cifrasExtra: [], maestro: { gestor: 'Angel Ubaldo', visita: true, pedir: 1200, otras: [1705], conCampana: false, ahorro: 0, extension: 'normal', emojis: [2, 7], anteriores: [], ...o } });
  const rev = (t, o) => { const r = G.validarSalidaIA(t, { gestor: gR(o), permitirCifras: true }); return (r.criticos || []).filter(x => x.id === 'gestor').map(x => x.detalle).join(' ') || ''; };
  const yo = '👋 Buen día, señor Alberto. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. ';
  const bien = yo + 'Su pago requerido es de *$1,200*; con su pago sugerido de *$1,705* dejaría cubierto también su siguiente pago. Paso yo a su domicilio por el abono. ¿Me confirma si hoy puede tener listo su pago de *$1,200* y a qué hora me puede recibir?';
  ok(rev(bien) === '', 'sin campaña, bien hecho: pasa', rev(bien));
  const campOk = { pedir: 1390, otras: [1622, 1976], conCampana: true, ahorro: 586 };
  const bienCamp = yo + 'Encontré una campaña para regularizar su cuenta: con la campaña paga, en un solo pago, *$1,390* y se ahorra *$586* frente a su pago sugerido de *$1,976*. Para aprovecharla, paso personalmente a su domicilio a recibir el abono y la activo desde mi equipo, siempre que la campaña siga disponible. ¿Me confirma si hoy puede tener listo su pago de *$1,390* y a qué hora me puede recibir?';
  ok(rev(bienCamp, campOk) === '', 'con campaña, bien hecho: pasa', rev(bienCamp, campOk));
  const falta = (t, o, rx) => { const r = rev(t, o); return rx.test(r) ? true : r || '(pasó)'; };
  const neg = (txt, t, o, rx) => { const r = falta(t, o, rx); negativa(r === true, txt, r); };
  // v529 · Lo de calidad: no es crítico (no pide vuelta) y sale como aviso «Calidad:» en el diagnóstico.
  const cal = (t, o) => ((G.validarSalidaIA(t, { gestor: gR(o), permitirCifras: true }).avisos) || []).map(x => x.detalle).join(' ');
  const calNeg = (txt, t, o, rx) => ok(rev(t, o) === '' && rx.test(cal(t, o)), 'calidad (v529), aviso y no vuelta: ' + txt, rev(t, o) + ' · ' + cal(t, o));
  ok(M.estrategiaParaMemoria('cliente: ' + 'x'.repeat(190) + ' | objeción: esperar al martes | razón: lo que ya avanzó | respuesta: la hora | párrafos: 1) uno / 2) dos') === 'objeción: esperar al martes | razón: lo que ya avanzó | respuesta: la hora'
     && M.estrategiaParaMemoria('retomar el contacto') === 'retomar el contacto',
     'v530 · la memoria guarda la ESTRATEGIA sin la parte del cliente (con el recorte se perdía la razón)');
  calNeg('poco atraso y la razón son los moratorios (no venían en el CONTEXTO)', bien.replace('Paso yo', 'Mientras siga el atraso se acumulan moratorios. Paso yo'), { enJuego: false }, /no venían en el CONTEXTO/);
  ok(!/no venían en el CONTEXTO/.test(cal(bien.replace('Paso yo', 'Mientras siga el atraso se acumulan moratorios. Paso yo'), { enJuego: true })), 'v530 · con el riesgo en el CONTEXTO, nombrar los moratorios no da la nota');
  {
    const poco = await soloPrompt(crudoDe(RAMON));
    const mucho = await soloPrompt(crudoDe({ ...RAMON, hoja: { ...RAMON.hoja, atraso: '45' } }));
    const alta = await soloPrompt(crudoDe({ ...RAMON, hoja: { ...RAMON.hoja, tono: 'alta' } }));
    const rx = /^Lo que está en juego: /m;
    ok(!rx.test(poco.userPrompt) && rx.test(mucho.userPrompt) && rx.test(alta.userPrompt) && !/moratorios y que se afecta|acumulan moratorios/.test(poco.systemPrompt),
       'v530 · el riesgo (moratorios, historial) va como dato con 30 días o más o con Alta; con poco atraso no está en ninguna parte del prompt',
       [rx.test(poco.userPrompt), rx.test(mucho.userPrompt), rx.test(alta.userPrompt)].join(','));
  }
  {
    const gP = { maestro: { emojis: null, conCampana: false, estrategia: '' } };
    const l = M.limpiarMaestro('ESTRATEGIA: cliente: x | razón: y\nPárrafos:\n1) el martes\n2) la razón\n\nBuen día, señor Alberto.\n¿Me confirma si hoy puede tener listo su pago de *$344*?', gP);
    ok(/^Buen día/.test(l.trim()) && !/rrafos|1\)/.test(l) && /párrafos: 1\) el martes 2\) la razón|Párrafos: 1\) el martes 2\) la razón/.test(gP.maestro.estrategia),
       'v530 · los «párrafos:» en líneas aparte no llegan al cliente y quedan en la estrategia', l.slice(0, 60) + ' · ' + gP.maestro.estrategia);
  }
  // v530 · Lo que el negociador no planeó en su ESTRATEGIA no lo desarrolla: sin razón (o sin objeción con Detallado) se dice en Calidad.
  const esCompleta = 'cliente: primer contacto | objeción: cree que puede esperar a su martes; le digo qué gana con hoy | razón: hoy queda al corriente antes de su martes | respuesta: que confirme la hora';
  calNeg('la ESTRATEGIA sin la razón', bien, { estrategia: 'cliente: primer contacto | objeción: olvido; se lo recuerdo | enfoque: recordarle | respuesta: la hora' }, /no dice la razón/);
  calNeg('la ESTRATEGIA sin la objeción', bien, { estrategia: esCompleta.replace(/ \| objeción: [^|]*/, '') }, /no planeó la objeción/);
  calNeg('Detallado con la ESTRATEGIA sin sus párrafos', bien, { extension: 'detallado', estrategia: esCompleta }, /no planeó sus párrafos/);
  ok(!/no dice la razón|no planeó/.test(cal(bien, { extension: 'detallado', estrategia: esCompleta + ' | párrafos: 1) el martes / 2) la razón' })), 'v530 · la ESTRATEGIA con razón, objeción y párrafos no da esas notas', cal(bien, { extension: 'detallado', estrategia: esCompleta + ' | párrafos: 1) el martes / 2) la razón' }));
  ok(!/no dice la razón/.test(cal(bienCamp, { ...campOk, estrategia: 'con la campaña, que pague hoy' })), 'v530 · con campaña la ESTRATEGIA es otra (no se le pide la razón)', cal(bienCamp, { ...campOk, estrategia: 'con la campaña, que pague hoy' }));
  ok(rev(bien.replace('¿Me confirma si hoy puede tener listo su pago de *$1,200* y', 'Son *$1,200*. ¿Me confirma si hoy puede tenerlo listo y'), {}) === '', 'v529: el monto puede ir en otra frase (se evalúa el sentido completo)');
  neg('sin el monto en ninguna parte', bien.replace(/\*\$1,200\*/g, 'su pago'), {}, /Falta el monto que pides/);
  ok(rev(bien.replace(' y a qué hora me puede recibir?', '?'), {}) === '', 'v529: la pregunta de la hora no es obligatoria (la visita se ofrece)');
  neg('la hora al revés («¿a qué hora puedo recibirle?»)', bien.replace('me puede recibir', 'puedo recibirle'), {}, /Al revés/);
  neg('«recibir su visita»', bien.replace('me puede recibir', 'puedo recibir su visita'), {}, /Al revés/);
  neg('dos peticiones con cifras distintas', bien.replace('Paso yo', '¿Qué tan posible le es cubrir *$1,705* hoy? Paso yo'), {}, /Pides otra cifra/);
  neg('sin presentarse', bien.replace('Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. ', ''), {}, /Falta quién eres/);
  ok(rev(bien.replace('Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. ', ''), { segundo: true }) === '', 'el segundo mensaje no se presenta otra vez: pasa');
  // (Con TODA la revisión, no solo la del maestro: «se le quitan» lo marcaba la de amenazas.)
  const todos = (t, o) => (G.validarSalidaIA(t, { gestor: gR(o), permitirCifras: true }).criticos || []).map(x => x.detalle).join(' ');
  const pasaCon = f => todos(bienCamp.replace('Para aprovecharla, paso personalmente a su domicilio a recibir el abono y la activo desde mi equipo, siempre que la campaña siga disponible.', f), campOk) === '';
  const ACTIVA_PRUEBA = ['La campaña la activo yo desde mi equipo cuando paso a su domicilio por el abono, siempre que siga disponible.',
    'Solo necesito pasar a su domicilio por el abono para activarla desde mi equipo, mientras la campaña siga disponible.'];
  ok(ACTIVA_PRUEBA.every(pasaCon), 'la activación dicha con otras palabras (con visita) pasa la revisión', ACTIVA_PRUEBA.filter(f => !pasaCon(f)).join(' | '));
  const pasaSinVisita = f => todos(bienCamp.replace(/Para aprovecharla[^?]*disponible\. /, f + ' ').replace(' y a qué hora me puede recibir', ''), { ...campOk, visita: false }) === '';
  const ACTIVA_SIN_PRUEBA = ['La campaña la activo desde mi equipo cuando se registra su pago, siempre que siga disponible.'];
  ok(ACTIVA_SIN_PRUEBA.every(pasaSinVisita), 'la activación sin visita pasa la revisión', ACTIVA_SIN_PRUEBA.filter(f => !pasaSinVisita(f)).join(' | '));
  const pasaPorQue = f => todos(bienCamp.replace(' frente a su pago sugerido de *$1,976*.', ' frente a su pago sugerido de *$1,976*: ' + f + '.'), campOk) === '';
  const POR_QUE_PRUEBA = ['al ser en un solo pago, no se le cobran los moratorios y se le perdona la mayor parte de los intereses',
    'por ser un solo pago, se le perdonan los moratorios y la mayor parte de los intereses'];
  ok(POR_QUE_PRUEBA.every(pasaPorQue), 'por qué sale en menos, con distintas palabras, pasa la revisión (no es desglose)', POR_QUE_PRUEBA.filter(f => !pasaPorQue(f)).join(' | '));
  negativa(!pasaPorQue('como es en un solo pago, se le quitan los moratorios'), '«se le quitan los moratorios» lo marca la revisión de amenazas («le quitan»)', 'pasó');
  neg('con campaña y ahorro, una razón inventada en vez de la de los moratorios', bienCamp.replace(' frente a su pago sugerido de *$1,976*.', ' frente a su pago sugerido de *$1,976*, porque se le aplican ajustes especiales.'), { ...campOk, porQue: true }, /por qué sale en menos/);
  neg('con campaña, sin el ahorro', bienCamp.replace(' y se ahorra *$586* frente a su pago sugerido de *$1,976*', ''), campOk, /Falta el ahorro/);
  neg('el ahorro frente al requerido', bienCamp.replace('frente a su pago sugerido de *$1,976*', 'frente a su pago requerido de *$1,622*'), campOk, /no frente al requerido/);
  neg('sin «siempre que siga disponible»', bienCamp.replace(', siempre que la campaña siga disponible', ''), campOk, /siga disponible/);
  neg('afirmando que «sigue disponible» (no es condicional)', bienCamp.replace('siempre que la campaña siga disponible', 'la campaña sigue disponible'), campOk, /siga disponible/);
  neg('sin la activación', bienCamp.replace(' y la activo desde mi equipo', ''), campOk, /cómo se aplica/);
  ok(rev(bienCamp.replace(' y la activo desde mi equipo', '; ahí selecciono la campaña en mi equipo y queda aplicada al registrar su abono'), campOk) === '', 'v531 · la activación como la dijo Angel (seleccionarla y registrar el abono) pasa');
  {
    // v531 · Lo que salió en la prueba real: «en un solo paso» no es la visita; «los $1,976 sugeridos» sí es el sugerido;
    // con campaña, «en tienda» no (solo queda aplicada cuando el gestor registra el abono).
    const sinVisita = bienCamp.replace(/ Para aprovecharla[^?]*disponible\./, ' Al recibir su pago selecciono la campaña en mi equipo y registro el abono: queda aplicada en un solo paso, siempre que la campaña siga disponible.').replace(' y a qué hora me puede recibir', '');
    ok(rev(sinVisita, { ...campOk, visita: false }) === '', 'v531 · sin visita, «en un solo paso» de la campaña no cuenta como visita', rev(sinVisita, { ...campOk, visita: false }));
    neg('sin visita, ofrecer pasar sigue marcándose', sinVisita.replace('Al recibir su pago', 'Paso a su domicilio y al recibir su pago'), { ...campOk, visita: false }, /no quiere que pases/);
    const sugeridos = bienCamp.replace('se ahorra *$586* frente a su pago sugerido de *$1,976*', 'se ahorra *$586* frente a los *$1,976* sugeridos y paga *$232* menos que su requerido de *$1,622*');
    ok(!/frente al requerido/.test(rev(sugeridos, campOk)), 'v531 · «frente a los $1,976 sugeridos» es el sugerido (antes se marcaba como ahorro frente al requerido)', rev(sugeridos, campOk));
    neg('con campaña, el pago en tienda', bienCamp.replace('¿Me confirma si hoy puede tener listo su pago de *$1,390*', '¿Puede hacer hoy el pago de *$1,390* en tienda'), campOk, /en tienda, sucursal o depósito la campaña no se aplica/);
    ok(!/tienda/.test(rev(bien.replace('Paso yo', 'Si prefiere, puede pagar en tienda. Paso yo'), {})), 'v531 · sin campaña, la tienda no es problema');
    ok(rev(bienCamp.replace('Para aprovecharla,', 'Como suele pagar en tienda, le aclaro que para aplicar la campaña necesito recibirlo y registrarlo yo. Para aprovecharla,'), campOk) === '',
       'v531 · aclarar que en tienda no se aplica (lo que escribió el modelo en la prueba real) no se marca');
  }
  neg('sin campaña, «la activo desde mi equipo»', bien.replace('Paso yo a su domicilio por el abono.', 'Paso yo a su domicilio por el abono y lo activo desde mi equipo.'), {}, /No hay campaña/);
  neg('sin campaña, un ahorro', bien.replace('dejaría cubierto', 'se ahorra algo y dejaría cubierto'), {}, /ningún ahorro/);
  neg('«liquidar»', bien.replace('Paso yo', 'Así podemos liquidarlo. Paso yo'), {}, /No es una liquidación/);
  neg('«No sé si ya pagó» sin el comprobante', bien, { comprobante: true }, /comprobante/);
  neg('de tú («la activas desde tu equipo»)', bienCamp.replace('la activo desde mi equipo', 'la activas desde tu equipo'), campOk, /De usted/);
  neg('la etiqueta del plan en el texto', bien.replace('Paso yo', 'V2 Paso yo'), {}, /etiquetas del plan/);
  neg('de noche, «hoy» en el pago', bien.replace('si hoy puede tener listo', 'si hoy puede tener listo, mañana sábado,').replace('Su pago requerido', 'Es importante que hoy quede su abono. Su pago requerido'), { cuandoManana: true }, /Es para mañana/);
  ok(rev(bien.replace('Soy Angel', 'Le escribo hoy. Soy Angel').replace('si hoy puede tener listo', 'si mañana sábado puede tener listo').replace('Si hoy no puede cubrirlo', 'Si mañana no puede cubrirlo'), { cuandoManana: true }) === '', 'de noche, «Le escribo hoy» sí (lo que no puede ser hoy es el pago)');
  ok(rev(bien.replace('Soy Angel', 'Hoy es su día de pago. Soy Angel').replace('si hoy puede tener listo', 'si mañana sábado puede tener listo'), { cuandoManana: true }) === '',
     'de noche, «Hoy es su día de pago» sí (es la razón; marcarlo hacía decir, falso, «mañana es su día de pago»)');
  neg('los días de atraso', bien.replace('Paso yo', 'Lleva 20 días de atraso. Paso yo'), {}, /días de atraso/);
  neg('el desglose', bien.replace('Paso yo', 'De eso, *$300* son intereses. Paso yo'), {}, /desgloses/);
  neg('dónde anda', bien.replace('Paso yo', 'Ando por su colonia. Paso yo'), {}, /dónde andas/);
  ok(rev(bien.replace('Paso yo', 'Ando por su colonia. Paso yo'), { notaDondeAndas: true }) === '', 'dónde anda, si lo dice la nota: pasa');
  calNeg('«¿Cómo está?»', bien.replace('Soy Angel', '¿Cómo está? Soy Angel'), {}, /cómo está/);
  calNeg('«¿Cómo está, señorita Rosa?» (con el trato o el nombre tras la coma)', bien.replace('Buen día, señor Alberto.', '¿Cómo está, señorita Rosa? Buen día.'), {}, /cómo está/);
  ok(rev(bien.replace('Paso yo', 'Reviso cómo está la situación de su pago. Paso yo')) === '' && rev(bien.replace('Paso yo', 'Le cuento cómo se encuentra su cuenta. Paso yo')) === '',
     '«cómo está la situación» y «cómo se encuentra su cuenta» sí (son de Angel)');
  const todosA = t => (G.validarSalidaIA(t, { gestor: gR({}), permitirCifras: true }).criticos || []).map(x => x.detalle).join(' ');
  ok(!/embargo/.test(todosA(bien.replace('Paso yo', 'Sin embargo, todavía puede ponerse al corriente. Paso yo'))) && /embargo/.test(todosA(bien.replace('Paso yo', 'Si no paga, viene el embargo. Paso yo'))),
     '«sin embargo» no es amenaza; «viene el embargo» sí');
  // v518 · El cierre completo y el emoji en el monto (Angel: «los cierres siguen siendo como muy bruscos»).
  const conCierre = '👋 Buen día, señor Alberto. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca.\n\n💰 Su pago requerido es de *$1,200*.\n\n'
    + '🏠 Paso yo a su domicilio por el abono. ¿Me confirma si hoy puede tener listo su pago de *$1,200* y a qué hora me puede recibir?\n\n'
    + '🤝 Estoy para apoyarle en lo que necesite para ponerse al corriente. Que tenga muy buen día.';
  ok(rev(conCierre) === '', 'con el cierre completo y el emoji en el monto: pasa', rev(conCierre));
  ok(rev(conCierre.replace(/\n\n🤝[^]*$/, ''), {}) === '', 'v529: puede terminar en la pregunta');
  ok(rev(conCierre.replace(/🤝[^]*$/, 'Que tenga buen día.'), {}) === '', 'v529: un cierre corto no es error');
  // v528 · Sin campaña la línea del monto ya no tiene que llevar su emoji (la forma no es fija); con campaña, sí.
  ok(rev(conCierre.replace('💰 Su pago', 'Su pago').replace('🏠 Paso yo', 'Paso yo'), {}) === '', 'sin campaña (v528): la línea del monto sin emoji pasa',
     rev(conCierre.replace('💰 Su pago', 'Su pago').replace('🏠 Paso yo', 'Paso yo'), {}));
  ok(rev(conCierre.replace('💰 Su pago', 'Su pago').replace('🏠 Paso yo a su domicilio por el abono. ¿Me confirma', '🏠 Paso yo a su domicilio por el abono.\n💰 ¿Me confirma')) === '',
     'el monto con su emoji en la petición basta, aunque la primera línea con el monto no lo lleve');
  neg('la razón inventada del traslado (v483)', conCierre.replace('🏠 Paso yo a su domicilio por el abono.', '🏠 Paso yo a su domicilio por el abono para que no tenga que trasladarse.'), {}, /No inventes razones para la visita/);
  // v524 · «acomodar» o «quedo a sus órdenes» (revisión general) son de forma: tras las vueltas sale el de la IA con aviso, no el banco.
  {
    const opR = { gestor: gR(), permitirCifras: true };
    const conPalabra = conCierre.replace('🤝 Estoy para apoyarle', '🤝 Lo acomodamos como usted diga y estoy para apoyarle');
    const grP = G.validarSalidaIA(conPalabra, opR);
    const arreglado = M.repararMaestroIA(conPalabra, opR, grP);
    ok(grP.ok && grP.avisos.some(r => r.id === 'frases_ajenas' && /^Calidad: /.test(r.detalle)),
       'v529: una palabra que caza la revisión general («acomodar») es de calidad: aviso, sin otra vuelta ni banco',
       JSON.stringify(grP.criticos.map(r => r.id)) + ' · ' + JSON.stringify(grP.avisos.map(r => r.id)));
    const deFondo = conPalabra.replace('Su pago requerido', 'Con la campaña de descuento, su pago requerido');
    ok(M.repararMaestroIA(deFondo, opR, G.validarSalidaIA(deFondo, opR)) === null,
       'con algo de fondo (una campaña que no hay) además de la palabra, sigue sin pasar: el banco');
  }
  // v519 · Sin campaña no es un anuncio (Angel: «parecen propaganda… no es el objetivo, sino negociar o conseguir un abono»).
  calNeg('sin campaña, con signos de exclamación', bien.replace('Paso yo', 'Póngase al corriente, ¡es fácil! Paso yo'), {}, /signos de exclamación/);
  calNeg('sin campaña, con palabras de anuncio («oportunidad»)', bien.replace('Paso yo', 'Es una buena oportunidad. Paso yo'), {}, /anuncio/);
  // v521 · La intención: una sola pregunta (la decisión) y la dificultad no se supone (Angel, 15-nov).
  ok(rev(bien.replace('Paso yo', '¿Ya pudo revisar su cuenta? Paso yo'), {}) === '', 'v529: puede haber más de una pregunta');
  // v528 · La salida de una parte hoy y el resto otro día ya está autorizada (Angel): no se marca.
  neg('v529: el pago en partes como arreglo autorizado', bien + ' Si hoy no completa, puede darme una parte hoy y el resto otro día que usted me diga.', {}, /no está autorizado/);
  ok(rev(bien + ' Si hoy no completa, dígame qué sí puede hacer y cuándo completaría, y lo revisamos.', {}) === '', 'v529: preguntarle qué sí puede hacer, para revisarlo, sí');
  ok(rev(bien + ' Si hoy no completa, puede darme una parte hoy y el resto otro día que usted me diga.', { parcialAutorizado: true }) === '', 'v529: con el chip de abono parcial o la nota, el pago en partes sí');
  neg('v529: un acuerdo que no existe', bien + ' Como quedamos, paso hoy a las 5.', {}, /No hay nada acordado/);
  neg('sin campaña (v528), que él reciba el abono', bien.replace(/\.\s*$/, '') + '. Si algo le impide recibir el abono hoy, dígamelo.', {}, /Al revés/);
  calNeg('decirle lo que no le pides', bien + ' Esto es sin agregar el pago semanal siguiente.', {}, /no le pides/);
  neg('sin campaña (v528), «¿a qué hora le recibe?»', bien.replace('a qué hora me puede recibir', 'a qué hora le recibe hoy para que pase'), {}, /Al revés/);
  calNeg('frase de trámite interna', bien + ' Si algo pasa, me dice para saber cómo proceder.', {}, /instrucción interna/);
  ok(!/No des por hecho/.test(rev(bien + ' Si no le alcanza, dígame cuánto puede dar.', { pedir: 0, otras: [] })),
     'con «Abono parcial» (sin cifra a pedir) preguntar cuánto puede dar sí va: es lo que se pide');
  ok(!/Una sola pregunta|sin signos de exclamación|no es un anuncio|No des por hecho/.test(rev(bienCamp.replace('Para aprovecharla', '¡Le conviene! ¿Qué le parece? Para aprovecharla'), campOk)),
     'con campaña, las exclamaciones y otra pregunta sí van (la intención de la v521 es sin campaña)');
  const DECISION_PRUEBA = ['¿Le paso a recoger sus *$1,200* hoy por la tarde o prefiere en la noche?',
    '¿Le parece si paso hoy a las 5 por sus *$1,200*, o prefiere otra hora?',
    '¿A qué hora de hoy tiene listos sus *$1,200* para pasar por ellos?'];
  const pasaDecision = f => rev(bien.replace('¿Me confirma si hoy puede tener listo su pago de *$1,200* y a qué hora me puede recibir?', f)) === '';
  ok(DECISION_PRUEBA.every(pasaDecision), 'la decisión con dos momentos, con una hora propuesta o con «a qué hora» pasa (la hora dentro de la pregunta)',
     DECISION_PRUEBA.filter(f => !pasaDecision(f)).map(f => f + ' → ' + rev(bien.replace('¿Me confirma si hoy puede tener listo su pago de *$1,200* y a qué hora me puede recibir?', f))).join(' | '));
  neg('«gestor asignado»', bien.replace('gestor de cobranza de Banco Azteca', 'su gestor asignado, gestor de cobranza de Banco Azteca'), {}, /asignado/);
  calNeg('lo mismo que su mensaje anterior', bien, { anteriores: [bien.replace('1,200', '1,100')] }, /repite una frase/);
  // Lo que el prompt manda decir tal cual no es «ya se lo dijiste igual» (producción, 14-nov: la
  // presentación seguida de «Hoy…» salió repetida y la corrección no la podía cambiar).
  const antesCamp = 'Buenas tardes. Le escribe Angel Ubaldo, gestor de cobranza de Banco Azteca. Hoy encontré una campaña para usted y le cuento: '
    + 'al ser en un solo pago, no se le cobran los moratorios y se le perdona la mayor parte de los intereses. Para aprovecharla, paso personalmente a su domicilio '
    + 'a recibir el abono y la activo desde mi equipo, siempre que la campaña siga disponible. ¿A qué hora me puede recibir?';
  const otraCamp = bienCamp.replace('Encontré una campaña', 'Hoy encontré una campaña').replace(' para regularizar su cuenta:', ' que le conviene:')
    .replace('. Para aprovecharla,', '. Al ser en un solo pago, no se le cobran los moratorios y se le perdona la mayor parte de los intereses. Para aprovecharla,');
  ok(rev(otraCamp, { ...campOk, anteriores: [antesCamp] }) === '', 'lo que el prompt manda decir tal cual (quién eres, la activación, por qué sale en menos, la hora) no cuenta como repetido', rev(otraCamp, { ...campOk, anteriores: [antesCamp] }));
  calNeg('repetir con sus palabras lo que no es fijo, aunque lleve frases fijas', otraCamp, { ...campOk, anteriores: [otraCamp.replace('1,390', '1,300')] }, /repite una frase/);
  const forma = t => (G.validarSalidaIA(t, { gestor: gR({ emojis: [2, 3], extension: 'normal' }), permitirCifras: true }).avisos || []).filter(x => x.id === 'gestor_largo').map(x => x.detalle).join(' ');
  const forma0 = t => (G.validarSalidaIA(t, { gestor: gR({ emojis: null, extension: 'normal' }), permitirCifras: true }).avisos || []).filter(x => x.id === 'gestor_largo').map(x => x.detalle).join(' ');
  ok(/emojis/.test(forma('👋 🌟 ' + bien + ' 💰 🏠 🤝 📅')) && !/palabras/.test(forma(bien)) && !/el plan pedía/.test(forma0('👋 🌟 ' + bien + ' 💰 🏠 🤝 📅'))
     && !(G.validarSalidaIA(bien, { gestor: gR(), permitirCifras: true }).criticos || []).some(x => x.id === 'gestor_largo'),
     'v528: sin contar palabras; los emojis solo con un plan viejo que traiga su rango (aviso, no otra vuelta)', forma(bien) + ' | ' + forma0(bien));

  // ── F · el recorrido por armar-prompt ───────────────────────────────
  console.log('\nF · el recorrido por armar-prompt (modelo simulado)');
  const respuesta = texto => ({ candidates: [{ content: { parts: [{ text: texto }] }, finishReason: 'STOP' }], modelVersion: 'simulado' });
  const okRes = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
  const fetchReal = globalThis.fetch;
  async function final(crudo, textos) {
    const pedidos = [];
    globalThis.fetch = async (url, init) => {
      const body = JSON.parse(init.body);
      pedidos.push({ sys: ((body.systemInstruction && body.systemInstruction.parts) || []).map(p => p.text).join('\n'),
        user: (body.contents || []).flatMap(c => (c.parts || []).map(p => p.text)).join('\n') });
      return okRes(respuesta(textos[Math.min(pedidos.length - 1, textos.length - 1)]));
    };
    try {
      const r = await conReloj(crudo.gestor.ahora, () => AP.handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, final: true }) }));
      return { r: JSON.parse(r.body), pedidos };
    } finally { globalThis.fetch = fetchReal; }
  }
  const textoLaura = '👋 Buen día, señorita Laura. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca.\n\n🌟 Le escribo porque encontré una campaña para regularizar su cuenta. 💰\n\n'
    + '💰 Con la campaña paga, en un solo pago, *$1,390*: con ese pago se pone al corriente de sus pagos atrasados y además deja cubierto su siguiente pago semanal.\n\n'
    + 'Normalmente pagaría *$1,976*, así que se ahorra *$586*: al ser en un solo pago, no se le cobran los moratorios y se le perdona la mayor parte de los intereses. Además, paga *$232* menos que su pago requerido de *$1,622*.\n\n'
    + '🏠 Para aprovecharla, paso personalmente a su domicilio a recibir el abono y la activo desde mi equipo, siempre que la campaña siga disponible.\n\n'
    + '¿Me confirma si hoy puede tener listo su pago de *$1,390* y a qué hora me puede recibir?\n\n🤝 Con gusto le aclaro cualquier duda de la campaña. Que tenga muy buen día. Quedo a sus órdenes.';
  const f1 = await final(crudoDe(LAURA), [textoLaura]);
  const fin1 = f1.r.final || {};
  ok(f1.pedidos.length === 1 && /LOS HECHOS DE LA CAMPAÑA/.test(f1.pedidos[0].sys) && /^DATOS$/m.test(f1.pedidos[0].user) && /^PLAN$/m.test(f1.pedidos[0].user),
     'al modelo va el prompt maestro (el sistema fijo; los DATOS y el PLAN en el mensaje)', JSON.stringify(f1.pedidos.map(p => p.sys.slice(0, 80))));
  ok(fin1.revision && fin1.revision.ok && !fin1.seRepitio, 'con campaña, bien hecho: pasa la revisión completa del teléfono a la primera', JSON.stringify(fin1.revision && fin1.revision.criticos));
  ok(fin1.texto && !/órdenes/.test(fin1.texto) && !/cuenta\. 💰/.test(fin1.texto) && /Que tenga muy buen día\.$/.test(fin1.texto),
     'el texto entregado ya limpio («a sus órdenes» y el emoji a media frase, fuera)', fin1.texto);
  const pm = (() => { try { return JSON.parse(f1.r.memoriaEscrita['iaVar:ficha']).pm; } catch (e) { return null; } })();
  ok(Array.isArray(pm) && pm[0] === f1.r.gestor.plan, 'la memoria de todos lleva el plan de este mensaje al frente', JSON.stringify({ pm, plan: f1.r.gestor && f1.r.gestor.plan }));
  const textoRamon = '👋 Buen día, señor Alberto. Le saluda Angel Ubaldo, gestor de cobranza de Banco Azteca.\n\nLe escribo porque le doy seguimiento a su cuenta.\n\n'
    + '💰 Su pago requerido es de *$1,200*. Con su pago sugerido de *$1,705* dejaría cubierto también su siguiente pago semanal.\n\n'
    + '🏠 Paso yo a su domicilio por el abono. ¿Me confirma si hoy puede tener listo su pago de *$1,200* y a qué hora me puede recibir?\n\n🤝 Estoy para apoyarle en lo que necesite. Que tenga muy buen día.';
  const f2 = await final(crudoDe(RAMON), [textoRamon]);
  ok(f2.r.final && f2.r.final.revision && f2.r.final.revision.ok && !f2.r.final.seRepitio, 'sin campaña, bien hecho: pasa la revisión completa a la primera', JSON.stringify(f2.r.final && f2.r.final.revision && f2.r.final.revision.criticos));
  const fE = await final(crudoDe(RAMON), ['ESTRATEGIA: resolver el pendiente con su día de pago\n\n' + textoRamon]);
  const dgE = String((fE.r.extras && fE.r.extras.diagnostico) || fE.r.diagnostico || '');
  ok(fE.r.final && fE.r.final.revision && fE.r.final.revision.ok && !/ESTRATEGIA/.test(fE.r.final.texto) && /estrategia \(la escogió el modelo\): resolver el pendiente con su día de pago/.test(dgE),
     'v522 · la línea ESTRATEGIA del modelo no llega al cliente y sale en el diagnóstico', (fE.r.final && fE.r.final.texto || '').slice(0, 80) + ' · ' + (dgE.match(/estrategia[^\n]*/) || [Object.keys(fE.r).join(',')])[0]);
  let esE = [];
  try { esE = JSON.parse(((fE.r.memoriaEscrita || (fE.r.extras && fE.r.extras.memoriaEscrita) || {})['iaVar:ficha']) || '{}').es || []; } catch (e) { esE = []; }
  ok(esE[0] === 'resolver el pendiente con su día de pago', 'v522 · la estrategia queda en la memoria de todos (`es`) para que el siguiente cliente escoja otra', JSON.stringify(esE));
  const conEs = await soloPrompt(crudoDe({ ...RAMON, memoria: { 'iaVar:ficha': JSON.stringify({ a: [], c: [], es: ['cerrar el pendiente antes de su día de pago'] }) } }));
  ok(/ESTRATEGIAS QUE YA USASTE[^\n]*\n· cerrar el pendiente antes de su día de pago/.test(conEs.userPrompt),
     'sin campaña el modelo ve las estrategias recientes de otros clientes');
  {
    const memMix = { 'iaVar:ficha': JSON.stringify({ a: [], c: [], es: [M.MARCA_CAMPANA + ' razón: el ahorro frente a su sugerido', 'razón: lo que ya avanzó'] }) };
    const camp = await soloPrompt({ ...crudoDe(LAURA), memoria: memMix });
    const sinC = await soloPrompt(crudoDe({ ...RAMON, memoria: memMix }));
    ok(/ESTRATEGIAS QUE YA USASTE[^\n]*\n· razón: el ahorro frente a su sugerido\n\n/.test(camp.userPrompt) && !/lo que ya avanzó|\(campaña\)/.test(camp.userPrompt)
       && /ESTRATEGIAS QUE YA USASTE[^\n]*\n· razón: lo que ya avanzó\n\n/.test(sinC.userPrompt) && !/el ahorro frente/.test(sinC.userPrompt)
       && M.estrategiaParaMemoria('cliente: x | razón: el ahorro', true) === M.MARCA_CAMPANA + ' razón: el ahorro',
       'v531 · las estrategias de campaña y las de sin campaña no se mezclan (una razón «el ahorro» no le sirve al que no tiene campaña)', camp.userPrompt.split('ESTRATEGIAS')[1]?.slice(0, 160));
  }
  const parcial = await soloPrompt(crudoDe({ ...RAMON, memoria: { 'iaVar:ficha': JSON.stringify({ es: ['objeción: esperar al martes | razón: lo que ya avanzó'] }) } }));
  ok(parcial && parcial.systemPrompt && /ESTRATEGIAS QUE YA USASTE[^\n]*\n· objeción: esperar al martes/.test(parcial.userPrompt),
     'v530 · la memoria de variedad sin `a` ni `c` (solo `es`) ya no tumba el mensaje con 400', JSON.stringify(parcial).slice(0, 160));
  const sinQuien = textoRamon.replace(' Le saluda Angel Ubaldo, gestor de cobranza de Banco Azteca.', '');
  const f3 = await final(crudoDe(RAMON), [sinQuien, textoRamon]);
  ok(f3.pedidos.length === 2 && /Tu intento fue este/.test(f3.pedidos[1].sys) && /Conserva tu estrategia y lo que sí funciona/.test(f3.pedidos[1].sys) && /Falta quién eres/.test(f3.pedidos[1].sys)
     && !/mismos saltos de línea/.test(f3.pedidos[1].sys),
     'v529 · sin presentarse: la corrección ve su intento y lo marcado, y se le pide corregir de verdad conservando su estrategia (no «los mismos saltos de línea»)', f3.pedidos[1] && f3.pedidos[1].sys.slice(-600));
  ok(f3.r.final && f3.r.final.revision && f3.r.final.revision.ok && f3.r.final.seRepitio && f3.r.final.mejoro, 'y la segunda pasa', JSON.stringify(f3.r.final && f3.r.final.revision));
  const f4 = await final(crudoDe({ ...LAURA, hoja: { ...LAURA.hoja, oferta: 'Regularizacion Legendaria · Total $2,400 · Inicial $600 · 3 semanas' } }), [textoRamon]);
  ok(f4.r.gestor && f4.r.gestor.forma === 'angel' && /PROMPT MAESTRO\n  no aplica: /.test(String(f4.r.diagnostico || '')),
     'cuando no aplica: los ejemplos de Angel, y el diagnóstico dice por qué', String(f4.r.diagnostico || '').slice(0, 300));
  // La v464 (CLAUDE.md §11): tras las vueltas, lo de forma sale con aviso; lo de fondo, el banco.
  const esBanco = r => r.modelo === 'banco' || !!(r.final && r.final.banco && r.final.banco.respaldo);
  const sinHora = sinQuien;
  const f5 = await final(crudoDe(RAMON), [sinHora]);
  const av5 = ((f5.r.final && f5.r.final.revision && f5.r.final.revision.avisos) || []).find(x => x.id === 'gestor_forma');
  ok(!esBanco(f5.r) && f5.r.final && f5.r.final.revision && f5.r.final.revision.ok && f5.r.final.texto === M.limpiarMaestro(sinHora, f5.r.gestor)
     && av5 && /Falta quién eres/.test(av5.detalle) && f5.pedidos.length >= 2,
     'lo que no es de fondo y queda tras las vueltas (sin presentarse): sale el de la IA con el aviso, no el banco (la v464)',
     JSON.stringify({ banco: esBanco(f5.r), modelo: f5.r.modelo, ok: f5.r.final && f5.r.final.revision && f5.r.final.revision.ok, aviso: av5 && av5.detalle }));
  const inventa = textoRamon.replace('Paso yo a su domicilio por el abono.', 'Paso yo a su domicilio por el abono y lo activo desde mi equipo con su descuento.');
  const f6 = await final(crudoDe(RAMON), [inventa]);
  ok(esBanco(f6.r) && /No hay campaña/.test(String((f6.r.final && f6.r.final.banco && f6.r.final.banco.respaldo) || f6.r.diagnostico || '')),
     'lo de fondo que queda tras las vueltas (una activación y un descuento que no hay): sale el banco, con el motivo',
     JSON.stringify({ modelo: f6.r.modelo, banco: f6.r.final && f6.r.final.banco }).slice(0, 400));
  ok(M.repararMaestroIA('x', { gestor: { v: 4, forma: 'angel' } }, { ok: false, criticos: [] }) === null && M.repararMaestroIA('x', { gestor: { v: 4, forma: 'maestro' } }, { ok: true }) === null,
     'fuera del maestro, o si ya pasó, repararMaestroIA no hace nada');
}

// ── G · el interruptor ──────────────────────────────────────────────
console.log('\nG · el interruptor (CONVAU_MAESTRO=apagado)');
function matriz(raiz, env = {}) {
  const r = spawnSync(process.execPath, ['--no-warnings', join(raiz, 'herramientas', 'prompt-maestro.mjs'), '--matriz', raiz],
    { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return { error: (r.stderr || r.stdout || '').slice(0, 800) };
  return { filas: r.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
}
const apagado = matriz(RAIZ_REPO, { CONVAU_MAESTRO: 'apagado' });
const encendido = matriz(RAIZ_REPO);
ok(apagado.filas && apagado.filas.every(f => f.forma === 'angel'), 'apagado: todo el cobro sale con los ejemplos de Angel (la v509)', apagado.error || JSON.stringify((apagado.filas || []).map(f => f.forma)));
ok(encendido.filas && encendido.filas.every(f => f.forma === 'maestro'), 'encendido: todo el cobro de la matriz sale con el prompt maestro', encendido.error || JSON.stringify((encendido.filas || []).map(f => f.forma)));
if (process.argv.includes('--sin-historia')) {
  console.log('  · (--sin-historia: sin la comparación con la v509 de git)');
} else {
  let dir = '';
  try {
    const agrego = execFileSync('git', ['-C', RAIZ_REPO, 'log', '--diff-filter=A', '--format=%H', '--', 'netlify/lib/prompt-maestro.mjs'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).pop();
    const base = agrego + '^';
    dir = mkdtempSync(join(tmpdir(), 'maestro-v509-'));
    execFileSync('bash', ['-c', `git -C "${RAIZ_REPO}" archive "${base}" netlify www netlify.toml package.json | tar -x -C "${dir}"`]);
    execFileSync('bash', ['-c', `mkdir -p "${dir}/herramientas" && cp "${AQUI}" "${dir}/herramientas/"`]);
    const v509 = matriz(dir);
    const corto = execFileSync('git', ['-C', RAIZ_REPO, 'rev-parse', '--short', base], { encoding: 'utf8' }).trim();
    const distintos = (v509.filas || []).filter((f, i) => !apagado.filas || !apagado.filas[i] || f.sys !== apagado.filas[i].sys || f.user !== apagado.filas[i].user).map(f => f.id);
    ok(v509.filas && v509.filas.length === MATRIZ.length && !distintos.length, `apagado = la v509 (${corto}) byte por byte en los ${MATRIZ.length} casos (el prompt del sistema y el del usuario)`, v509.error || distintos.join(' '));
  } catch (e) {
    ok(false, 'la comparación con la v509 de git', String(e && e.message || e));
  } finally { if (dir) rmSync(dir, { recursive: true, force: true }); }
}

console.log(`\n${comprobaciones} comprobaciones · ${problemas ? problemas + ' con problema' : 'todo bien'}`);
process.exit(problemas ? 1 : 0);
