// motor-casos.mjs — v554 · El motor del cobro (netlify/lib/motor.mjs; PLAN-MOTOR.md, paso 1). v555 · Sin plantilla.
//
// Angel, 9-dic: «debería ser los mensajes como en mis conversaciones que analizaste, bien detallados, explicados las
// campañas, visuales y debía ser un prompt para diferentes mensajes. Pero solo es una plantilla». El motor: JS lee el
// caso y decide qué se pide; un prompt sin ejemplos; la revisión y la limpieza. Y con los mensajes de la v554: «Todos
// los mensajes son iguales, pedí que no quería una plantilla» (v555): sin orden ni emojis fijos, con lo visual de sus
// mensajes como recursos, la memoria de los últimos mensajes (que el modelo no ve: a la vista los copiaba) y la revisión
// de parecido. Esto comprueba, sin red:
//
// A · el detector (detectarCaso): cada fila de PLAN-MOTOR §3 y sus bordes (la sexta parte con 16% y 17%, 1.5 veces su
//     semanal, 7 y 8 días sin su semanal), los chips con campaña, la campaña que no va y la línea gris;
// B · las señales: las cantidades de un texto, la nota, el chat de 14 días, lo menos que acepta la PAX (el 20% hacia
//     arriba, nunca menos de $50), los compromisos y los mensajes seguidos sin respuesta;
// C · el prompt por armar-prompt: los hechos de cada caso y solo los suyos, sin ejemplos ni lo que caza la revisión, sin
//     orden ni emoji fijo (v555), las cifras que se autorizan, «Líneas exactas», «Incluir cifras» apagado, el
//     compromiso, el número libre, sin la PAX, y sus últimos mensajes: no van al modelo, van a la revisión (los del
//     mismo grupo, de la memoria de su pantalla);
// D · la limpieza (limpiarMaestro con el motor): la forma que escribió el modelo se queda (sus emojis de la paleta al
//     principio o al final del renglón, sus listas, la cifra sola) y se quita lo que no va (etiquetas, `**`, emojis de
//     fuera de la paleta, los de en medio y los que sobran, y la ESTRATEGIA aunque traiga algo delante);
// E · la revisión: cada falta del motor sale (negativas) y lo bien hecho pasa; el que repite demasiado de uno de sus
//     últimos mensajes pide otra vuelta citándole sus renglones (de forma), y los hechos que se dicen por fuerza no
//     cuentan; la ESTRATEGIA que se cuela al mensaje es de fondo;
// F · el recorrido por armar-prompt con el modelo simulado: pasa a la primera, el caso sale en la línea gris, la
//     estrategia y el mensaje (sin nombre ni cifras) van a la memoria de su pantalla (la ficha y el número libre), la
//     corrección (también la del parecido) y lo de forma tras las vueltas;
// G · el interruptor: con CONVAU_MOTOR=apagado, el prompt de antes (con la historia de git, byte por byte).
//
// Uso: node herramientas/motor-casos.mjs [--sin-historia]   (sale con 1 si algo falla)
//      node herramientas/motor-casos.mjs --matriz <raíz>    (una fila JSON por caso)
// Los clientes y las cifras son inventados.

import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ_REPO = join(dirname(AQUI), '..');
const MATRIZ_MODO = process.argv[2] === '--matriz';
const RAIZ = MATRIZ_MODO && process.argv[3] ? process.argv[3] : RAIZ_REPO;
const de = r => pathToFileURL(join(RAIZ, r)).href;
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'prueba-sin-red';
delete process.env.CONVAU_PROMPT_V3;
for (const k of ['CONVAU_MODELO', 'OPENAI_API_KEY', 'CONVAU_OPENAI_MODELO', 'CONVAU_OPENAI_ESFUERZO', 'CONVAU_OPENAI_SOLO']) delete process.env[k];
if (!MATRIZ_MODO) for (const k of ['CONVAU_MAESTRO', 'CONVAU_MOTOR', 'CONVAU_NEGOCIADOR', 'CONVAU_CAMPANA_NEGOCIADA']) delete process.env[k];

// ── Los datos: una jornada inventada, el miércoles 9 de diciembre ─────
const aLas = (fecha, hora) => Date.parse(fecha + 'T00:00:00-06:00') + Math.round(hora * 3600e3);
const HOY = '2026-12-09';
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor',
  cifra: 'requerido', contexto: '', oferta: '', telContacto: '', lineas: '', montoManual: '', atraso: '', pagoSugerido: '',
  refTel: '', refNombre: '', refContexto: '' };
const CAMP = total => `Regularizacion Especial · Total $${total.toLocaleString('en-US')} · Inicial $${total.toLocaleString('en-US')} · 0 semanas`;
// Campaña abajo de su requerido ($190 menos); sin campaña, con puerta (debe 2.5 pagos); su pago (1.5 pagos, el borde).
const MARISOL = { nombre: 'MARISOL ELENA VARGAS RUIZ', diaPago: 'Lunes', hoja: { montoManual: '1180', pagoSugerido: '1690', atraso: '19', oferta: CAMP(990) } };
const ERNESTO = { nombre: 'ERNESTO DAVID SALAS LUNA', diaPago: 'Martes', hoja: { montoManual: '1000', pagoSugerido: '1400', atraso: '15' } };
const PAULINA = { nombre: 'PAULINA ROCIO MENDEZ ORTA', diaPago: 'Jueves', hoja: { montoManual: '450', pagoSugerido: '750', atraso: '5' } };
const crudoDe = ({ nombre, diaPago, hoja = {}, hora = 10, memoria = {}, num = 1, fecha = HOY, compromisos = {}, conversacion = null, cliente: extra = {} } = {}) => {
  const ahora = aLas(fecha, hora);
  const cliente = { nombre, numCliente: '01-01-0' + String(9000 + num).padStart(4, '0') + '-' + String(1000000 + num * 7919), diaPago,
    cuotaSemanal: 300, numeroPagos: 52, pagosRealizados: 10, tipo: '', fechaInicio: '2026-01-05', calidadPagoManual: 'buena',
    telefono: '83455' + String(10000 + num).padStart(5, '0'), pagoFecha: fecha, ...extra };
  return { v: 1, tipo: 'cobranza', cliente, clave: '-KM' + num, hoja: { ...HOJA, ...hoja },
    gestor: { nombre: 'Angel Ubaldo', zona: 'America/Monterrey', ahora }, memoria, compromisos,
    ...(conversacion ? { conversacion: { m: conversacion } } : {}), build: 'motor-casos' };
};
const crudoLibre = ({ hoja = {}, hora = 11, memoria = {} } = {}) => ({
  v: 1, tipo: 'libre', gestor: { nombre: 'Angel Ubaldo', zona: 'America/Monterrey', ahora: aLas(HOY, hora) }, memoria,
  hoja: { nombre: 'Rogelio Ibarra Montes', telefono: '8345550001', detalle: '', lineas: '', monto: '600', dias: '20', cuenta: '', oferta: '',
    escena: 'visita', resultado: 'hoy', presion: 'media', relacion: 'deudor', solucion: 'auto', extension: 'normal', ...hoja } });
const CMP = (fecha, monto = 500, x = {}) => ({ c1: { clienteKey: '-KM1', tipo: 'pago', fecha, monto, estado: 'pendiente', ...x } });
const msg = (cliente, t, f, h = '18:20') => ({ c: cliente, t, h, ...(f ? { f } : {}) });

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

// La matriz de G: un caso por fila del detector (lo que el motor cambia; con el interruptor apagado, lo de antes).
const MATRIZ = [
  { id: 'campana-abajo', crudo: () => crudoDe(MARISOL) },
  { id: 'campana-arriba-16', crudo: () => crudoDe({ ...ERNESTO, hoja: { ...ERNESTO.hoja, oferta: CAMP(1160) } }) },
  { id: 'campana-arriba-17', crudo: () => crudoDe({ ...ERNESTO, hoja: { ...ERNESTO.hoja, oferta: CAMP(1170) } }) },
  { id: 'con-puerta', crudo: () => crudoDe(ERNESTO) },
  { id: 'su-pago', crudo: () => crudoDe(PAULINA) },
  { id: 'abono-chip', crudo: () => crudoDe({ ...ERNESTO, hoja: { ...ERNESTO.hoja, solucion: 'abono' } }) },
  { id: 'sugerido-chip', crudo: () => crudoDe({ ...ERNESTO, hoja: { ...ERNESTO.hoja, cifra: 'sugerido' } }) },
  { id: 'abono-nota', crudo: () => crudoDe({ ...MARISOL, hoja: { ...MARISOL.hoja, oferta: '', contexto: 'solo puede dar 150 esta semana' } }) },
  { id: 'abono-chat', crudo: () => crudoDe({ ...ERNESTO, conversacion: [msg(false, 'Buen día, le escribo por su pago.', '2026-12-06', '10:05'), msg(true, 'solo tengo 400 ahorita', '2026-12-06')] }) },
  { id: 'compromiso', crudo: () => crudoDe({ ...ERNESTO, compromisos: CMP('2026-12-12') }) },
  { id: 'sin-cifras', crudo: () => crudoDe({ ...PAULINA, hoja: { ...PAULINA.hoja, monto: false } }) },
  { id: 'lineas-6', crudo: () => crudoDe({ ...ERNESTO, hoja: { ...ERNESTO.hoja, lineas: '6' } }) },
  { id: 'no-se-si-pago/detallado/noche', crudo: () => crudoDe({ ...ERNESTO, hora: 20, hoja: { ...ERNESTO.hoja, etapa: 'seguimiento', extension: 'detallado' } }) },
  { id: 'libre', crudo: () => crudoLibre() },
  { id: 'libre-sin-monto', crudo: () => crudoLibre({ hoja: { monto: '' } }) },
];
if (MATRIZ_MODO) {
  for (const k of MATRIZ) {
    const j = await soloPrompt(k.crudo());
    process.stdout.write(JSON.stringify({ id: k.id, sys: j.systemPrompt, user: j.userPrompt, gestor: j.gestor }) + '\n');
  }
  process.exit(0);
}

const MO = await import(de('netlify/lib/motor.mjs'));
const M = await import(de('netlify/lib/prompt-maestro.mjs'));
const G = await import(de('www/ia-guardrail.js'));

let comprobaciones = 0, problemas = 0;
function ok(cond, txt, detalle = '') {
  comprobaciones++;
  if (cond) console.log('  ✓ ' + txt);
  else { problemas++; console.log('  ✗ ' + txt + (detalle ? ' · ' + String(detalle).slice(0, 900) : '')); }
}
const negativa = (cond, txt, detalle = '') => ok(cond, 'negativa: ' + txt, detalle);
const linea = (user, etiqueta) => (String(user || '').split('\n').find(l => l.startsWith(etiqueta)) || '');
const datosDe = user => String(user || '').split(/\n(?:FRASES YA USADAS|TUS ÚLTIMOS MENSAJES|ESTRATEGIAS QUE YA USASTE|TU MENSAJE ANTERIOR)/)[0];

if (!MO.MOTOR) {
  console.log('MOTOR apagado (CONVAU_MOTOR=apagado): solo G.');
} else {
  // ── A · el detector ─────────────────────────────────────────────────
  console.log('\nA · el detector (PLAN-MOTOR §3): el caso, lo que pide y la línea gris');
  const base = { requerido: 1180, sugerido: 1690, dias: 19, solucion: 'auto', hoyFecha: HOY };
  const caso = (x = {}) => MO.detectarCaso({ ...base, ...x });
  const camp = (total, nombre = 'Regularizacion Especial') => ({ total, nombre });
  {
    const c = caso({ campana: camp(990) });
    ok(c.tipo === 'campana' && c.pide === 990 && c.campana.diferencia === 190 && c.campana.signo === 'menos'
       && c.linea === 'Campaña de $990 (de la caja de la oferta): $190 menos que su requerido · pide $990',
       'campaña abajo de su requerido: va siempre; pide la campaña y la diferencia es «menos»', c.linea);
    const igual = caso({ requerido: 1000, sugerido: 1400, campana: camp(1000) });
    ok(igual.tipo === 'campana' && igual.campana.signo === 'igual' && igual.campana.diferencia === 0
       && igual.linea === 'Campaña de $1,000 (de la caja de la oferta): igual a su requerido · pide $1,000', 'campaña igual a su requerido: va, sin diferencia', igual.linea);
    const c16 = caso({ requerido: 1000, sugerido: 1400, campana: camp(1160) });
    ok(c16.tipo === 'campana' && c16.pide === 1160 && c16.campana.signo === 'mas' && c16.campana.diferencia === 160
       && c16.linea === 'Campaña de $1,160 (de la caja de la oferta): $160 más que su requerido (16%) · pide $1,160',
       'el corte del 4-dic: con 16% más que su requerido, la campaña va (la diferencia es «adicionales»)', c16.linea);
    const sexta = caso({ requerido: 600, sugerido: 900, campana: camp(700) });
    ok(sexta.tipo === 'campana' && / \(16%\) /.test(sexta.linea), 'justo una sexta parte (16.7%): va, y la línea gris dice 16% (no contradice el corte)', sexta.linea);
    const c17 = caso({ requerido: 1000, sugerido: 1400, campana: camp(1170) });
    ok(c17.tipo === 'con-puerta' && c17.pide === 1000 && c17.descartada && c17.descartada.pct === 17 && c17.campana === null
       && c17.linea === 'La campaña de $1,170 pasa de su requerido ($1,000) por 17%: no va · Su pago, con puerta: debe 2.5 pagos · pide $1,000',
       'con 17%, la campaña no va: su pago con la puerta del abono, y la línea gris dice por cuánto pasa', c17.linea);
    const c168 = caso({ requerido: 1000, sugerido: 1400, campana: camp(1168) });
    ok(c168.tipo === 'con-puerta' && /por 17%: no va/.test(c168.linea), '16.8% (más de una sexta parte): no va, y la línea gris dice 17% (hacia arriba)', c168.linea);
    const sinR = caso({ requerido: 0, sugerido: 0, campana: camp(990) });
    ok(sinR.tipo === 'campana' && sinR.pide === 990 && sinR.campana.signo === null
       && sinR.linea === 'Campaña de $990 (de la caja de la oferta): sin su requerido no se compara · pide $990', 'campaña sin su requerido: va, sin comparar', sinR.linea);
    const chipA = caso({ campana: camp(990), solucion: 'abono' });
    ok(chipA.tipo === 'campana' && chipA.pide === 990 && / · el chip «Abono parcial» no aplica con campaña \(es un solo pago\)$/.test(chipA.linea),
       'con campaña, el chip «Abono parcial» no aplica (es un solo pago) y la línea gris lo dice', chipA.linea);
    const chipS = caso({ campana: camp(990), chipSugerido: 1690 });
    ok(chipS.tipo === 'campana' && chipS.pide === 990 && / · con campaña no se pide el sugerido$/.test(chipS.linea), 'con campaña, el chip del sugerido no se pide y la línea gris lo dice', chipS.linea);
    const descA = caso({ requerido: 1000, sugerido: 1400, campana: camp(1170), solucion: 'abono' });
    ok(descA.tipo === 'abono' && descA.pide === 0 && !/no aplica con campaña/.test(descA.linea)
       && descA.linea === 'La campaña de $1,170 pasa de su requerido ($1,000) por 17%: no va · Un abono: lo pediste con «Abono parcial» · sin cifra (le pregunta con cuánto empieza)',
       'la campaña que no va y el chip «Abono parcial»: manda el chip (sin la nota de la campaña)', descA.linea);
  }
  {
    const s15 = caso({ requerido: 450, sugerido: 750 });
    const s15b = caso({ requerido: 451, sugerido: 751 });
    ok(s15.tipo === 'su-pago' && s15.pide === 450 && s15.linea === 'Su pago: debe 1.5 pagos · pide $450'
       && s15b.tipo === 'con-puerta' && s15b.pide === 451 && s15b.linea === 'Su pago, con puerta: debe 1.6 pagos · pide $451',
       'justo 1.5 veces su semanal: su pago; un peso más (pasa de 1.5): con puerta (el decimal no contradice el corte)', s15.linea + ' | ' + s15b.linea);
    const uno = caso({ requerido: 300, sugerido: 600 });
    ok(uno.tipo === 'su-pago' && uno.linea === 'Su pago: debe 1 pago · pide $300', 'un pago: «debe 1 pago» (en singular)', uno.linea);
    const d7 = caso({ sugerido: 0, dias: 7 });
    const d8 = caso({ sugerido: 0, dias: 8 });
    const d1 = caso({ sugerido: 0, dias: 1 });
    ok(d7.tipo === 'su-pago' && d7.linea === 'Su pago: 7 días de atraso, sin su semanal · pide $1,180'
       && d8.tipo === 'con-puerta' && d8.linea === 'Su pago, con puerta: 8 días de atraso, sin su semanal · pide $1,180'
       && d1.linea === 'Su pago: 1 día de atraso, sin su semanal · pide $1,180',
       'sin su semanal: 7 días = su pago; 8 días = con puerta', [d7.linea, d8.linea, d1.linea].join(' | '));
    const sMenor = caso({ sugerido: 1180, dias: 9 });
    ok(sMenor.tipo === 'con-puerta' && sMenor.semanal === 0, 'un sugerido que no pasa de su requerido no es su semanal: cuentan los días', JSON.stringify(sMenor));
    const ab = caso({ solucion: 'abono' });
    ok(ab.tipo === 'abono' && ab.pide === 0 && ab.abono.fuente === 'chip' && ab.linea === 'Un abono: lo pediste con «Abono parcial» · sin cifra (le pregunta con cuánto empieza)',
       'el chip «Abono parcial»: un abono, sin cifra', ab.linea);
    const sg = caso({ chipSugerido: 1690 });
    ok(sg.tipo === 'sugerido' && sg.pide === 1690 && sg.linea === 'Su sugerido: lo escogiste tú · pide $1,690', 'el chip del sugerido: su sugerido', sg.linea);
    const n300 = caso({ nota: 'Solo puede dar 300 el viernes que le pagan' });
    ok(n300.tipo === 'abono' && n300.pide === 300 && n300.abono.fuente === 'nota' && n300.abono.minimo === 0
       && n300.linea === 'Un abono: tu nota dice que solo puede una parte · pide $300', 'la nota con una cantidad: un abono por esa cantidad', n300.linea);
    const n150 = caso({ nota: 'solo tiene 150' });
    ok(n150.tipo === 'abono' && n150.pide === 236 && n150.abono.ofrecio === 150 && n150.abono.minimo === 236
       && n150.linea === 'Un abono: tu nota dice que solo puede una parte · pide $236 · lo menos que acepta la PAX: $236 (calculado)',
       'lo que ofrece es menos de lo que acepta la PAX: pide el mínimo (20% de $1,180 hacia arriba = $236)', n150.linea);
    const suAbono = caso({ nota: 'paso por su abono el viernes en la tarde' });
    ok(suAbono.tipo === 'con-puerta', '«su abono» es su pago (en el habla del gestor): no es la señal de una parte', suAbono.linea);
    const noAlcanza = caso({ nota: 'dice que no le alcanza para todo' });
    ok(noAlcanza.tipo === 'abono' && noAlcanza.pide === 0 && /sin cifra/.test(noAlcanza.linea), '«no le alcanza» sin cantidad: un abono, sin cifra', noAlcanza.linea);
    const conv = (...m) => m.map(([cliente, texto, fecha]) => ({ cliente, texto, fecha, hora: '18:20', tipo: 'texto' }));
    const ch = caso({ conversacion: conv([false, 'Buen día, le escribo por su pago.', '2026-12-06'], [true, 'solo tengo 400 ahorita', '2026-12-06']) });
    ok(ch.tipo === 'abono' && ch.pide === 400 && ch.abono.fuente === 'chat' && ch.abono.fecha === '2026-12-06'
       && ch.linea === 'Un abono: en su chat el 6 de diciembre ofreció $400 · pide $400', 'lo que dijo en su chat (hace 3 días): un abono por lo que ofreció', ch.linea);
    const ch15 = caso({ conversacion: conv([true, 'solo tengo 400 ahorita', '2026-11-24']) });
    const ch14 = caso({ conversacion: conv([true, 'solo tengo 400 ahorita', '2026-11-25']) });
    ok(ch15.tipo === 'con-puerta' && ch14.tipo === 'abono', 'el chat cuenta 14 días: de hace 15, ya no', ch15.linea + ' | ' + ch14.linea);
    const dos = caso({ conversacion: conv([true, 'le puedo dar 300 el sábado', '2026-12-07'], [true, 'mejor le doy 500 el lunes', '2026-12-08']) });
    ok(dos.tipo === 'abono' && dos.pide === 0 && dos.abono.fecha === '2026-12-08' && /ofreció menos que su requerido · sin cifra/.test(dos.linea),
       'dos cantidades distintas en su chat: un abono sin cifra (le pregunta con cuánto empieza)', dos.linea);
    const bajo = caso({ conversacion: conv([true, 'nomas tengo 100', '2026-12-08']) });
    ok(bajo.tipo === 'abono' && bajo.pide === 236 && bajo.abono.ofrecio === 100 && /lo menos que acepta la PAX: \$236 \(calculado\)/.test(bajo.linea),
       'en su chat ofreció menos de lo que acepta la PAX: pide el mínimo', bajo.linea);
    const completo = caso({ conversacion: conv([true, 'el viernes le pago 1180', '2026-12-08']) });
    const tuyo = caso({ conversacion: conv([false, 'si solo tiene 300 dígame', '2026-12-08']) });
    const sinFecha = caso({ conversacion: conv([true, 'solo tengo 300', '']) });
    ok(completo.tipo === 'con-puerta' && tuyo.tipo === 'con-puerta' && sinFecha.tipo === 'con-puerta',
       'no cuentan: su pago completo, lo que escribiste tú, ni un mensaje sin fecha segura', [completo.linea, tuyo.linea, sinFecha.linea].join(' | '));
    const cmp = caso({ compromiso: { fecha: '2026-12-12', fechaTxt: 'sábado 12 de diciembre', monto: 500, hoy: false } });
    ok(cmp.tipo === 'compromiso' && cmp.pide === 500 && cmp.linea === 'Compromiso del sábado 12 de diciembre ($500), pendiente: lo confirma · no pide pago hoy',
       'un compromiso que no ha llegado: lo confirma y no pide el pago hoy', cmp.linea);
    const cmpHoy = caso({ compromiso: { fecha: HOY, fechaTxt: 'miércoles 9 de diciembre', monto: 500, hoy: true }, campana: camp(990) });
    ok(cmpHoy.tipo === 'compromiso' && cmpHoy.linea === 'Compromiso de hoy ($500), pendiente: lo confirma · la campaña de $990 no va: tiene compromiso',
       'el compromiso es hoy: lo confirma para hoy; y con compromiso la campaña no va (la línea gris lo dice)', cmpHoy.linea);
    const sc = caso({ sinCifras: true, avisoSinCifras: true });
    const scCamp = caso({ sinCifras: true, avisoSinCifras: true, campana: camp(990) });
    const scLibre = caso({ sinCifras: true, avisoSinCifras: false, nota: 'solo puede dar 300' });
    ok(sc.tipo === 'con-puerta' && sc.pide === 0 && sc.linea === 'Su pago, con puerta: 19 días de atraso, sin su semanal · pide su pago (sin cifra) · «Incluir cifras» apagado: sin cifras tuyas ni del banco'
       && scCamp.tipo === 'campana' && scCamp.pide === 990 && / · «Incluir cifras» apagado: sin cifras tuyas ni del banco$/.test(scCamp.linea)
       && scLibre.tipo === 'abono' && scLibre.pide === 0 && !/Incluir cifras/.test(scLibre.linea),
       '«Incluir cifras» apagado: ninguna cifra tuya ni del banco (la campaña de la PAX sí) y la línea gris lo dice; en el número libre, sin aviso',
       [sc.linea, scCamp.linea, scLibre.linea].join(' | '));
  }

  // ── B · las señales ─────────────────────────────────────────────────
  console.log('\nB · las señales (lo que lee el detector)');
  ok(MO.minimoPax(1180) === 236 && MO.minimoPax(1000) === 200 && MO.minimoPax(1001) === 201 && MO.minimoPax(251) === 51
     && MO.minimoPax(250) === 50 && MO.minimoPax(200) === 50 && MO.minimoPax(0) === 50,
     'lo menos que acepta la PAX: el 20% hacia arriba, nunca menos de $50', [1180, 1000, 1001, 251, 250, 200, 0].map(MO.minimoPax).join(','));
  ok(JSON.stringify(MO.cantidadesDe('le doy $1,500 el 15/12 a las 5:30, o 800, y 2 semanas, 1.5 o 49')) === JSON.stringify([1500, 800]),
     'las cantidades: sin fechas, horas, decimales ni números chicos', JSON.stringify(MO.cantidadesDe('le doy $1,500 el 15/12 a las 5:30, o 800, y 2 semanas, 1.5 o 49')));
  ok(MO.notaDiceParte('quiere pagar el viernes', 1000) === null && MO.notaDiceParte('Algún abono el viernes', 1000).cantidad === 0
     && MO.notaDiceParte('puede dar un abono de 300 o 400', 1000).cantidad === 0 && MO.notaDiceParte('parcial con 300', 1000).cantidad === 300
     && MO.notaDiceParte('solo puede dar 300, debe 1,000', 1000).cantidad === 300,
     'la nota: «un abono», «algún abono» o «parcial»; con una sola cantidad menor que su requerido, esa');
  {
    const c = [{ cliente: true, texto: 'No tengo el completo', fecha: '2026-12-08', hora: '10:00', tipo: 'texto' }];
    const r = MO.chatDiceParte(c, 1000, HOY);
    const audio = MO.chatDiceParte([{ cliente: true, texto: '', fecha: '2026-12-08', hora: '10:00', tipo: 'audio' }], 1000, HOY);
    const borrado = MO.chatDiceParte([{ cliente: true, texto: 'solo tengo 300', fecha: '2026-12-08', hora: '10:00', tipo: 'texto', borrado: true }], 1000, HOY);
    const manana = MO.chatDiceParte([{ cliente: true, texto: 'solo tengo 300', fecha: '2026-12-10', hora: '10:00', tipo: 'texto' }], 1000, HOY);
    ok(r && r.cantidad === 0 && r.dijo === 'dijo que no tiene el completo' && audio === null && borrado === null && manana === null,
       'el chat: «no tengo el completo» sin cantidad cuenta; un audio, un mensaje borrado o una fecha que no ha llegado, no', JSON.stringify([r, audio, borrado, manana]));
  }
  {
    const lista = { a: { clienteKey: '-KM1', tipo: 'pago', fecha: '2026-12-15', monto: 700, estado: 'pendiente' },
      b: { clienteKey: '-KM1', tipo: 'pago', fecha: '2026-12-12', monto: 500, estado: 'pendiente' },
      c: { clienteKey: '-KM1', tipo: 'pago', fecha: '2026-12-08', monto: 900, estado: 'pendiente' },
      d: { clienteKey: '-KM2', tipo: 'pago', fecha: '2026-12-10', monto: 300, estado: 'pendiente' },
      e: { clienteKey: '-KM1', tipo: 'nota', fecha: '2026-12-10', monto: 0, estado: 'pendiente' },
      f: { clienteKey: '-KM1', tipo: 'pago', fecha: '2026-12-11', monto: 400, estado: 'cumplido' } };
    const p = MO.compromisoPendiente(lista, '-KM1', HOY);
    ok(p && p.fecha === '2026-12-12' && p.fechaTxt === 'sábado 12 de diciembre' && p.monto === 500 && p.hoy === false
       && MO.compromisoPendiente(lista, '-KM3', HOY) === null && MO.compromisoPendiente(null, '-KM1', HOY) === null
       && MO.compromisoPendiente({ x: { ...lista.b, fecha: HOY } }, '-KM1', HOY).hoy === true,
       'el compromiso pendiente: el más próximo de este cliente, de hoy en adelante (los vencidos, cumplidos, notas y de otros, no)', JSON.stringify(p));
  }
  {
    const m = (cliente, fecha) => ({ cliente, texto: 'x', fecha, hora: '10:00', tipo: 'texto' });
    const s = MO.seguidosSinRespuesta([m(true, '2026-12-01'), m(false, '2026-12-02'), m(false, '2026-12-05'), m(false, HOY)], HOY);
    const contesto = MO.seguidosSinRespuesta([m(false, '2026-12-02'), m(true, '2026-12-03')], HOY);
    ok(s && s.n === 3 && s.desde === 'desde el 2 de diciembre' && contesto === null
       && MO.seguidosSinRespuesta([m(false, '2026-12-08')], HOY).desde === 'desde ayer',
       'tus mensajes seguidos sin respuesta: cuántos y desde cuándo; si contestó, nada', JSON.stringify([s, contesto]));
  }

  // ── C · el prompt ───────────────────────────────────────────────────
  console.log('\nC · el prompt (por armar-prompt): los hechos del caso, sin ejemplos');
  const PROHIBIDO_SIEMPRE = /ejemplo|siga\s+disponible|mientras\s+(?:la\s+campa|siga)|moratori|\bintereses\b|tienda|sucursal|dep[oó]sit|transferencia|a\s+qu[eé]\s+hora|\bplantilla/i;
  const marisol = await soloPrompt(crudoDe(MARISOL));
  const gm = marisol.gestor || {}, mm = gm.maestro || {};
  const cliM = linea(marisol.userPrompt, 'Cliente: ').slice('Cliente: '.length);
  ok(gm.forma === 'maestro' && gm.angulo === 'motor campana' && mm.motor === true && mm.tipoCaso === 'campana'
     && mm.caso === 'Campaña de $990 (de la caja de la oferta): $190 menos que su requerido · pide $990',
     'la campaña sale con el motor (forma maestro, ángulo «motor campana») y el caso de la línea gris', JSON.stringify({ forma: gm.forma, angulo: gm.angulo, caso: mm.caso }));
  // v555 · Sin plantilla: lo que tiene que quedar claro, sin orden; lo visual como recursos; la paleta sin lugar fijo; la
  // forma la planea la ESTRATEGIA; lo ya escrito a otros lo compara el código (el modelo no lo ve).
  const PLANTILLA_V554 = /^CÓMO LO ESCRIBES|en este orden|Lo que no cambia es el orden|^\d\. |con ✅ al principio de cada renglón|🤝 al final de la línea|su nombre y 👋 al final|en una oración que empiece con|en una línea que empiece con/m;
  ok(/^LOS HECHOS/m.test(marisol.systemPrompt) && /^LO QUE TIENE QUE QUEDAR CLARO \(no es un orden/m.test(marisol.systemPrompt)
     && /^CÓMO SE VE/m.test(marisol.systemPrompt) && MO.PALETA_MOTOR.every(e => marisol.systemPrompt.includes(e))
     && /^- la comparación en renglones cortos/m.test(marisol.systemPrompt) && /No hay un formato fijo/.test(marisol.systemPrompt)
     && /\| forma: cómo vas a armar este mensaje/.test(marisol.systemPrompt) && /^Cada mensaje se escribe nuevo, para su cliente: el código lo compara/m.test(marisol.systemPrompt)
     && !/TUS ÚLTIMOS MENSAJES|FRASES YA USADAS/.test(marisol.systemPrompt + marisol.userPrompt) && !/\bPAX\b/.test(marisol.systemPrompt + datosDe(marisol.userPrompt))
     && !PLANTILLA_V554.test(marisol.systemPrompt) && /^ESTRATEGIA|«ESTRATEGIA:»/m.test(marisol.systemPrompt),
     'el prompt sin plantilla: lo que tiene que quedar claro (sin orden), lo visual como recursos, la paleta sin lugar fijo y la forma en la ESTRATEGIA (ni pasos numerados ni emoji por paso); sin mensajes anteriores a la vista ni la PAX (el modelo la copiaba al cliente)',
     (marisol.systemPrompt.match(PLANTILLA_V554) || [''])[0]);
  ok(!PROHIBIDO_SIEMPRE.test(marisol.systemPrompt) && !/sugerido|ahorr/i.test(marisol.systemPrompt),
     'sin ejemplos ni lo que caza la revisión (ni «siga disponible», moratorios, tienda o depósito, «a qué hora»); con campaña, ni el sugerido ni el ahorro',
     (marisol.systemPrompt.match(PROHIBIDO_SIEMPRE) || marisol.systemPrompt.match(/sugerido|ahorr/i) || [''])[0]);
  ok(linea(marisol.userPrompt, 'Lo que paga con la campaña') === 'Lo que paga con la campaña, en un solo pago: $990'
     && linea(marisol.userPrompt, 'Su pago requerido: ') === 'Su pago requerido: $1,180'
     && linea(marisol.userPrompt, 'Diferencia: ') === 'Diferencia: $190 menos que su pago requerido'
     && !linea(marisol.userPrompt, 'Lo que consigue: ') && !linea(marisol.userPrompt, 'Cómo se aplica: ')
     && linea(marisol.userPrompt, 'Saludo (va con la hora): ') === 'Saludo (va con la hora): Buen día'
     && linea(marisol.userPrompt, 'Monto a pedir: ') === 'Monto a pedir: $990'
     && linea(marisol.userPrompt, 'Qué pides: ') === 'Qué pides: que aproveche la campaña: $990 en un solo pago'
     && linea(marisol.userPrompt, 'Dónde va con él: ') === 'Dónde va con él: primer contacto: no hay chat ni mensajes tuyos guardados'
     && !/^PLAN$/m.test(marisol.userPrompt) && !/sugerido/i.test(datosDe(marisol.userPrompt)),
     'los DATOS de la campaña: lo que paga, su requerido, la diferencia (calculada por JS) y EL CASO; sin PLAN ni sugerido, y sin repetir como oraciones lo que consigue y cómo se aplica (v555: salían copiadas)', datosDe(marisol.userPrompt));
  ok(['990', '1180', '190'].every(x => (gm.cifrasExtra || []).includes(x)) && !(gm.cifrasExtra || []).includes('1690')
     && JSON.stringify(mm.otras) === JSON.stringify([1180, 1690]) && mm.pedir === 990 && mm.diferencia === 190 && mm.signo === 'menos' && mm.negociada === true,
     'las cifras: la campaña, su requerido y la diferencia (el sugerido no); las que no se piden, su requerido y su sugerido', JSON.stringify({ cifras: gm.cifrasExtra, otras: mm.otras }));
  ok(cliM && cliM.length > 3, 'el cliente con su trato, para el saludo', cliM);

  const ernesto = await soloPrompt(crudoDe(ERNESTO));
  const me = ernesto.gestor.maestro;
  ok(me.tipoCaso === 'con-puerta' && me.caso === 'Su pago, con puerta: debe 2.5 pagos · pide $1,000' && me.pedir === 1000
     && /^- La puerta: /m.test(ernesto.systemPrompt) && linea(ernesto.userPrompt, 'Su pago sugerido: ') === 'Su pago sugerido: $1,400 (no se lo pides ni se lo ofreces)'
     && /^- Su pago sugerido no se pide ni se ofrece, y no hace falta nombrarlo\./m.test(ernesto.systemPrompt)
     && (ernesto.gestor.cifrasExtra || []).includes('1400') && (ernesto.gestor.cifrasExtra || []).includes('1000'),
     'debe más de un pago: su requerido, con la puerta del abono; su sugerido como dato, sin pedirlo ni ofrecerlo (nombrarlo es opcional)', me.caso + ' · ' + datosDe(ernesto.userPrompt));
  // La ronda con el modelo real (9-dic): las cuatro primeras salían copiadas tal cual en casi todos los mensajes, y el
  // «Lo que pides» del paso de la cifra una vez (de tú, como texto del mensaje).
  const COPIABLES = /ayudarle a resolver su cuenta con lo que realmente necesita cubrir|la pregunta de su decisi[oó]n|lo que t[uú] har[ií]as en su lugar|tomarlo como referencia|^2\. Lo que pides/im;
  ok(![marisol, ernesto].some(j => COPIABLES.test(j.systemPrompt)) && /De un cliente a otro cambian: cómo abres/.test(ernesto.systemPrompt) && !PLANTILLA_V554.test(ernesto.systemPrompt)
     && !/^- la comparación en renglones cortos/m.test(ernesto.systemPrompt),
     'ninguna frase para copiar: la razón para escribir (sin campaña), la pregunta del final, la recomendación y lo del sugerido las escribe el modelo',
     ([marisol, ernesto].map(j => (j.systemPrompt.match(COPIABLES) || [''])[0]).join(' ')));
  ok(/no le dices cuántos debe/.test(ernesto.systemPrompt), 'cuántos pagos debe es para su razonamiento: no se le dice al cliente (§11: no se le explica la cuenta)');
  ok(![marisol, ernesto].some(j => /desde tu tel[eé]fono/.test(j.systemPrompt)), 'sin «desde tu teléfono» (v555: lo copiaba, «Le escribo desde mi teléfono», en 10 de 160)');
  ok(!PROHIBIDO_SIEMPRE.test(ernesto.systemPrompt) && !/campa[ñn]a|descuento|ahorr|activ/i.test(ernesto.systemPrompt) && !/campa[ñn]a/i.test(datosDe(ernesto.userPrompt)),
     'sin campaña, el prompt no nombra campaña, descuento, ahorro ni activar (la lección de la v384)',
     (ernesto.systemPrompt.match(/campa[ñn]a|descuento|ahorr|activ/i) || [''])[0]);
  const paulina = await soloPrompt(crudoDe(PAULINA));
  ok(paulina.gestor.maestro.tipoCaso === 'su-pago' && paulina.gestor.maestro.caso === 'Su pago: debe 1.5 pagos · pide $450' && !/^- La puerta: /m.test(paulina.systemPrompt)
     && /Debe un solo pago/.test(paulina.systemPrompt), 'un solo pago: su requerido, sin la puerta', paulina.gestor.maestro.caso);
  const chipAb = await soloPrompt(crudoDe({ ...ERNESTO, hoja: { ...ERNESTO.hoja, solucion: 'abono' } }));
  ok(chipAb.gestor.maestro.tipoCaso === 'abono' && chipAb.gestor.maestro.pedir === 0 && chipAb.gestor.maestro.parcialAutorizado === false
     && linea(chipAb.userPrompt, 'Monto a pedir: ') === 'Monto a pedir: (un abono, sin cifra: que te diga con cuánto puede comenzar)'
     && /no le prometas cuándo ni cómo se cubre lo demás/.test(chipAb.systemPrompt),
     'el chip «Abono parcial»: un abono sin cifra; pedir una parte no aprueba el resto', datosDe(chipAb.userPrompt));
  const chipSg = await soloPrompt(crudoDe({ ...ERNESTO, hoja: { ...ERNESTO.hoja, cifra: 'sugerido' } }));
  ok(chipSg.gestor.maestro.tipoCaso === 'sugerido' && chipSg.gestor.maestro.pedir === 1400
     && linea(chipSg.userPrompt, 'Su pago sugerido (lo escogió el gestor): ') === 'Su pago sugerido (lo escogió el gestor): $1,400'
     && linea(chipSg.userPrompt, 'Su siguiente pago semanal (lo deja cubierto): ') === 'Su siguiente pago semanal (lo deja cubierto): $400',
     'el chip del sugerido: pide su sugerido y lo que consigue (su siguiente pago semanal cubierto)', datosDe(chipSg.userPrompt));
  const notaAb = await soloPrompt(crudoDe({ ...MARISOL, hoja: { ...MARISOL.hoja, oferta: '', contexto: 'solo puede dar 150 esta semana' } }));
  const mn = notaAb.gestor.maestro;
  ok(mn.tipoCaso === 'abono' && mn.pedir === 236 && mn.minimo === 236 && mn.ofrecio === 150
     && linea(notaAb.userPrompt, 'Lo que puede dar, según la nota: ') === 'Lo que puede dar, según la nota: $150'
     && /^Lo menos que puedes registrar: \$236/m.test(notaAb.userPrompt)
     && ['236', '150', '1180'].every(x => notaAb.gestor.cifrasExtra.includes(x)) && !notaAb.gestor.cifrasExtra.includes('1690') && mn.otras.includes(150),
     'la nota con menos de lo que acepta la PAX: pide el mínimo ($236); lo que ofreció va como dato y no se pide', JSON.stringify({ caso: mn.caso, cifras: notaAb.gestor.cifrasExtra, otras: mn.otras }));
  const chatAb = await soloPrompt(MATRIZ.find(k => k.id === 'abono-chat').crudo());
  ok(chatAb.gestor.maestro.tipoCaso === 'abono' && chatAb.gestor.maestro.pedir === 400
     && linea(chatAb.userPrompt, 'Lo que te ofreció en su chat: ') === 'Lo que te ofreció en su chat: $400' && /^LA CONVERSACIÓN$/m.test(chatAb.systemPrompt)
     && /^Dónde va con él: contestó tu último mensaje/m.test(chatAb.userPrompt),
     'lo que dijo en su chat: un abono por lo que ofreció; la conversación va con su sección y dónde va con él', chatAb.gestor.maestro.caso + ' · ' + linea(chatAb.userPrompt, 'Dónde va con él: '));
  const sinResp = await soloPrompt(crudoDe({ ...ERNESTO, conversacion: [msg(true, 'ok', '2026-12-01', '09:00'), msg(false, 'Buen día, le escribo por su pago.', '2026-12-03', '10:00'),
    msg(false, 'Buen día, ¿pudo revisar lo de su pago?', '2026-12-07', '10:00')] }));
  ok(linea(sinResp.userPrompt, 'Dónde va con él: ') === 'Dónde va con él: no ha contestado tus últimos 2 mensajes, desde el 3 de diciembre',
     'dónde va con él: tus mensajes seguidos sin respuesta y desde cuándo (lo calcula JS)', linea(sinResp.userPrompt, 'Dónde va con él: '));
  const cmpP = await soloPrompt(crudoDe({ ...ERNESTO, compromisos: CMP('2026-12-12') }));
  ok(cmpP.gestor.maestro.tipoCaso === 'compromiso' && cmpP.gestor.maestro.caso === 'Compromiso del sábado 12 de diciembre ($500), pendiente: lo confirma · no pide pago hoy'
     && linea(cmpP.userPrompt, 'Su compromiso: ') === 'Su compromiso: quedó de pagar el sábado 12 de diciembre $500 (lo registró el gestor)'
     && /no le pides el pago para hoy/.test(cmpP.systemPrompt) && cmpP.gestor.maestro.hayAcuerdo === true && cmpP.gestor.maestro.comprobante === false,
     'un compromiso pendiente (el teléfono manda los compromisos): el mensaje lo confirma, sin pedir el pago hoy', cmpP.gestor.maestro.caso);
  const vencido = await soloPrompt(crudoDe({ ...ERNESTO, compromisos: CMP('2026-12-05', 500, { estado: 'incumplido' }) }));
  const vencidoSinMarca = await soloPrompt(crudoDe({ ...ERNESTO, compromisos: CMP('2026-12-05') }));
  ok(vencido.gestor.maestro.tipoCaso === 'con-puerta' && /^Un compromiso anterior que no se cumplió: quedó de pagar el sábado 5 de diciembre \$500/m.test(vencido.userPrompt)
     && vencidoSinMarca.gestor.maestro.tipoCaso === 'con-puerta',
     'un compromiso que ya pasó: no es el caso (el incumplido va en el CONTEXTO, sin reproche)', vencido.gestor.maestro.caso + ' · ' + datosDe(vencido.userPrompt).split('CONTEXTO DEL CLIENTE')[1]);
  {
    const hist = { historialPagos: [{ fecha: '2/12/2026', monto: 450 }, { fecha: '25/11/2026', monto: 450 }] };
    const sc = await soloPrompt(crudoDe({ ...PAULINA, cliente: hist, hoja: { ...PAULINA.hoja, monto: false } }));
    const con = await soloPrompt(crudoDe({ ...PAULINA, cliente: hist }));
    const datos = datosDe(sc.userPrompt);
    ok(/ · «Incluir cifras» apagado: sin cifras tuyas ni del banco$/.test(sc.gestor.maestro.caso) && !/\$\s?\d/.test(sc.userPrompt)
       && linea(sc.userPrompt, 'Monto a pedir: ') === 'Monto a pedir: (sin cifra: pide su pago sin decir el monto)'
       && /^Su último abono: el 2 de diciembre/m.test(datos) && !/^(?:Avance de su crédito|Pagos que te ha entregado)/m.test(datos)
       && !(sc.gestor.cifrasExtra || []).length,
       '«Incluir cifras» apagado (la ficha): ni el requerido, ni el sugerido guardado, ni el último abono, ni los pagos o el avance en números; la línea gris lo dice',
       sc.gestor.maestro.caso + ' · ' + datos);
    ok(/^Su último abono: \$450, el 2 de diciembre/m.test(con.userPrompt) && /^Avance de su crédito: lleva 10 de 52 pagos/m.test(con.userPrompt),
       'con cifras, el último abono y el avance sí van (para su estrategia)', datosDe(con.userPrompt));
  }
  const lin = await soloPrompt(crudoDe({ ...ERNESTO, hoja: { ...ERNESTO.hoja, lineas: '6' } }));
  ok(lin.gestor.maestro.lineas === 6 && linea(lin.userPrompt, 'Líneas: ') === 'Líneas: 6 (líneas de texto, sin contar las líneas en blanco)'
     && /^- LÍNEAS: /m.test(lin.systemPrompt) && !/^- LÍNEAS: /m.test(ernesto.systemPrompt) && !linea(ernesto.userPrompt, 'Líneas: '),
     '«Líneas exactas» llega al prompt (hasta la v552 se perdía) y solo cuando se pidió', linea(lin.userPrompt, 'Líneas: '));
  const noche = await soloPrompt(MATRIZ.find(k => k.id === 'no-se-si-pago/detallado/noche').crudo());
  ok(/comprobante/.test(linea(noche.userPrompt, 'Situación: ')) && noche.gestor.maestro.comprobante === true && /^Cuándo: mañana /m.test(noche.userPrompt)
     && /es mañana: hoy queda dicho/.test(noche.systemPrompt) && /unos 900 caracteres/.test(noche.systemPrompt) && /\| forma: /.test(noche.systemPrompt)
     && /^- Si ya realizó su pago, que te mande su comprobante\.$/m.test(noche.systemPrompt),
     '«No sé si ya pagó», de noche y Detallado: el comprobante, mañana y el largo de sus mensajes', linea(noche.userPrompt, 'Situación: '));
  // v555 · Para mañana, ningún «hoy» del pago en el prompt (la ronda real del 9-dic: «Si hoy no le es posible…» y «Monto
  // a pagar hoy» en 6 de 8 de noche; la revisión lo rechaza): la puerta con el día de JS y la campaña sin «autorizada hoy».
  ok(/si mañana no puede el completo/.test(noche.systemPrompt) && /si mañana no puede, que te proponga/.test(noche.systemPrompt) && !/si hoy no puede/.test(noche.systemPrompt)
     && /si hoy no puede el completo/.test(ernesto.systemPrompt) && /si hoy no puede, que te proponga/.test(ernesto.systemPrompt),
     'la puerta con el día del CUÁNDO: «si mañana no puede» de noche, «si hoy no puede» de día', (noche.systemPrompt.match(/si (?:hoy|mañana) no puede[^.]*/g) || []).join(' / '));
  {
    const campNoche = await soloPrompt(crudoDe({ ...MARISOL, hora: 20 }));
    const todo = campNoche.systemPrompt + '\n' + datosDe(campNoche.userPrompt);
    ok(campNoche.gestor.maestro.tipoCaso === 'campana' && /^Cuándo: mañana /m.test(campNoche.userPrompt)
       && !/autorizada hoy|tiene hoy una|hecho de hoy/.test(todo)
       && /^Campaña: [^\n]*, autorizada para su cuenta$/m.test(campNoche.userPrompt) && /^Por qué: su cuenta tiene una campaña de regularización autorizada$/m.test(campNoche.userPrompt)
       && /^- La campaña es un hecho: sin condiciones/m.test(campNoche.systemPrompt),
       'la campaña para mañana: sin «hoy» en sus hechos ni en sus DATOS', (todo.match(/[^\n]*(?:autorizada hoy|tiene hoy una|hecho de hoy)[^\n]*/) || [''])[0]);
    ok(/^Campaña: [^\n]*, autorizada hoy para su cuenta$/m.test(marisol.userPrompt) && /^Por qué: su cuenta tiene hoy una campaña de regularización autorizada$/m.test(marisol.userPrompt)
       && /^- La campaña es un hecho de hoy: /m.test(marisol.systemPrompt),
       'la campaña para hoy, como estaba: «autorizada hoy» y «un hecho de hoy»', linea(marisol.userPrompt, 'Campaña: '));
  }
  // v555 · La presentación: el nombre y el puesto completos (con «con qué palabras, cada vez distinto» el modelo quitaba
  // «de cobranza» en 6 de 48 de la ronda real); la oración que los lleva, distinta.
  ok(/^- Al principio lo saludas con su nombre \(el SALUDO va con la hora\) y te presentas: Angel Ubaldo, gestor de cobranza de Banco Azteca, con esas palabras\. La oración que las lleva/m.test(marisol.systemPrompt)
     && /te presentas: Angel Ubaldo, gestor de cobranza de Banco Azteca, con esas palabras/.test(ernesto.systemPrompt),
     'la presentación con el puesto completo («gestor de cobranza de Banco Azteca»); la oración, distinta', (marisol.systemPrompt.match(/^- Al principio[^\n]*/m) || [''])[0]);
  // v555 · Ningún renglón empieza con «Lo que pides» (el modelo lo copiaba como rótulo, de tú: «lo que pides es: *$1,483*»).
  ok(!/^- Lo que pides/m.test(marisol.systemPrompt + '\n' + ernesto.systemPrompt)
     && /^- En los primeros renglones, la cifra del MONTO A PEDIR en negritas: es lo que le propones\.$/m.test(marisol.systemPrompt),
     'lo que pide, sin «Lo que pides» como rótulo que copiar', (marisol.systemPrompt.match(/^- (?:Lo que pides|En los primeros)[^\n]*/m) || [''])[0]);
  {
    // v555 · Sin visita, LO QUE TIENE QUE QUEDAR CLARO no la nombra (el modelo se lo decía al cliente: «sin necesidad de
    // visitas a su domicilio»); los DATOS y LOS CHIPS sí lo dicen.
    const noVis = await soloPrompt(crudoDe({ ...ERNESTO, hoja: { ...ERNESTO.hoja, contexto: 'no quiere que pase a su casa' } }));
    const claro = (noVis.systemPrompt.split('LO QUE TIENE QUE QUEDAR CLARO')[1] || '').split('\n\n')[0];
    ok(noVis.gestor.maestro.visita === false && claro && !/visita|domicilio|pases/i.test(claro)
       && /^Visita: no: la nota dice que no quiere que pases; ni visita ni domicilio$/m.test(noVis.userPrompt) && /«no» = ni visita ni domicilio/.test(noVis.systemPrompt)
       && /^- Tu visita: le ofreces acudir a su domicilio a recibirlo\.$/m.test(ernesto.systemPrompt),
       'sin visita: nada de ella en LO QUE TIENE QUE QUEDAR CLARO (lo dicen los DATOS y LOS CHIPS); con visita, se la ofrece', claro);
  }
  const lib = await soloPrompt(crudoLibre({ memoria: { 'iaVar:dir': JSON.stringify({ es: ['objeción: le pagan el viernes | razón: su avance'] }),
    'iaVar:ficha': JSON.stringify({ es: ['razón: lo de la ficha'] }) } }));
  ok(lib.gestor && lib.gestor.forma === 'maestro' && lib.gestor.maestro.motor === true && lib.gestor.maestro.claveVariedad === 'iaVar:dir'
     && lib.gestor.maestro.caso === 'Su pago, con puerta: 20 días de atraso, sin su semanal · pide $600'
     && /ESTRATEGIAS QUE YA USASTE[^\n]*\n· objeción: le pagan el viernes/.test(lib.userPrompt) && !/lo de la ficha/.test(lib.userPrompt),
     'el número libre: el motor, y sus estrategias son las suyas (\'iaVar:dir\', no las de la ficha)', JSON.stringify(lib.gestor && lib.gestor.maestro && { caso: lib.gestor.maestro.caso, clave: lib.gestor.maestro.claveVariedad }));
  const libSin = await soloPrompt(crudoLibre({ hoja: { monto: '' } }));
  ok(libSin.gestor.maestro.caso === 'Su pago, con puerta: 20 días de atraso, sin su semanal · pide su pago (sin cifra)' && libSin.gestor.maestro.pedir === 0,
     'el número libre sin el monto escrito: sin cifra y sin el aviso de «Incluir cifras»', libSin.gestor.maestro.caso);
  // v555 · Sus últimos mensajes (la memoria `mt`): no van al modelo (a la vista eran ejemplos y los copiaba), van a la
  // revisión: los del mismo grupo (con campaña o sin ella), de la memoria de su pantalla, hasta 3.
  {
    const mt = [{ g: 's', t: 'Mensaje S1: señor NOMBRE, su pago es *$monto*.' }, { g: 'c', t: 'Mensaje C1: 💰 *$monto* en un solo pago.' },
      { g: 's', t: 'Mensaje S2.' }, { g: 's', t: 'Mensaje S3.' }, { g: 's', t: 'Mensaje S4.' }, { g: 'x', t: 'grupo que no existe' }, 'suelto'];
    const mem = { 'iaVar:ficha': JSON.stringify({ es: [], mt, a: ['una apertura guardada de antes'] }) };
    const sinC = await soloPrompt(crudoDe({ ...ERNESTO, memoria: mem }));
    const conC = await soloPrompt(crudoDe({ ...MARISOL, memoria: mem }));
    const vacio = await soloPrompt(crudoDe({ ...ERNESTO, memoria: { 'iaVar:ficha': JSON.stringify({ es: [] }) } }));
    const nada = p => !/Mensaje [SC]\d|TUS ÚLTIMOS MENSAJES|FRASES YA USADAS|una apertura guardada/.test(p.systemPrompt + p.userPrompt);
    ok(nada(sinC) && nada(conC) && nada(vacio)
       && JSON.stringify(sinC.gestor.maestro.recientes) === JSON.stringify(['Mensaje S1: señor NOMBRE, su pago es *$monto*.', 'Mensaje S2.', 'Mensaje S3.']),
       'sus últimos mensajes no van al modelo (ni sus frases): van a la revisión, los 3 más recientes de su grupo (sin campaña)', JSON.stringify(sinC.gestor.maestro.recientes));
    ok(JSON.stringify(conC.gestor.maestro.recientes) === JSON.stringify(['Mensaje C1: 💰 *$monto* en un solo pago.']) && JSON.stringify(vacio.gestor.maestro.recientes) === '[]',
       'con campaña, solo los de campaña; sin mensajes guardados, ninguno', JSON.stringify([conC.gestor.maestro.recientes, vacio.gestor.maestro.recientes]));
    const libM = await soloPrompt(crudoLibre({ memoria: { 'iaVar:dir': JSON.stringify({ mt: [{ g: 's', t: 'Del número libre.' }] }), 'iaVar:ficha': JSON.stringify({ mt: [{ g: 's', t: 'De la ficha.' }] }) } }));
    ok(JSON.stringify(libM.gestor.maestro.recientes) === JSON.stringify(['Del número libre.']) && nada(libM) && !/De la ficha|Del número libre/.test(libM.userPrompt),
       'el número libre compara con los suyos (\'iaVar:dir\')', JSON.stringify(libM.gestor.maestro.recientes));
  }
  ok(readFileSync(join(RAIZ_REPO, 'netlify.toml'), 'utf8').includes('"netlify/lib/motor.mjs"'), 'netlify.toml incluye netlify/lib/motor.mjs (si falta, Netlify cae al respaldo sin avisar)');
  ok(readFileSync(join(RAIZ_REPO, 'herramientas', 'armar-firebase.mjs'), 'utf8').includes("'CONVAU_MOTOR'")
     && readFileSync(join(RAIZ_REPO, '.github', 'workflows', 'deploy-firebase.yml'), 'utf8').includes('CONVAU_MOTOR: ${{ vars.CONVAU_MOTOR }}'),
     'el interruptor llega a Firebase (la variable de GitHub CONVAU_MOTOR)');

  // ── D · la limpieza ─────────────────────────────────────────────────
  console.log('\nD · la limpieza (la forma que escribió el modelo se queda)');
  const gL = () => ({ v: 4, forma: 'maestro', maestro: { motor: true, conCampana: true } });
  const limpia = (t, g = gL()) => M.limpiarMaestro(t, g);
  {
    const g = gL();
    const t = limpia('ESTRATEGIA: cliente: primer contacto | objeción: ninguna conocida | razón: queda al corriente | respuesta: que la aproveche | párrafos: 1) la cifra / 2) lo que consigue\n\n'
      + 'Buen día, señora Marisol 👋\nSoy Angel Ubaldo, gestor de cobranza de Banco Azteca.\n\n💰 Con la campaña paga, en un solo pago: **$990**\n\n'
      + '- Su cuenta queda al corriente\n- Su siguiente pago semanal queda cubierto\n\n¿Le parece bien aprovecharla, señora Marisol? 🤝', g);
    ok(t.startsWith('Buen día, señora Marisol 👋\n') && /^💰 Con la campaña paga, en un solo pago: \*\$990\*$/m.test(t)
       && /^🔹 Su cuenta queda al corriente\n🔹 Su siguiente pago semanal queda cubierto$/m.test(t) && t.endsWith('¿Le parece bien aprovecharla, señora Marisol? 🤝')
       && /^cliente: primer contacto \| objeción: ninguna conocida/.test(g.maestro.estrategia) && /párrafos: 1\) la cifra/.test(g.maestro.estrategia) && !/ESTRATEGIA|párrafos/.test(t),
       'se quedan 👋 al final del saludo, 🤝 al final de la pregunta y la cifra sola tras «en un solo pago:»; la lista con guiones, con 🔹 (v555: ya no ✅); la ESTRATEGIA no llega', t + ' ¦ ' + g.maestro.estrategia);
  }
  {
    // v555 · La «forma:» (u otra parte) en su propio renglón, debajo de la ESTRATEGIA: tampoco llega al cliente.
    const g = gL();
    const t = limpia('ESTRATEGIA: cliente: x | objeción: y | razón: z | respuesta: w\nforma: abro con la cifra como titular y cierro con la pregunta en negritas\n\n'
      + '💰 *$990 EN UN SOLO PAGO*\nSeñora Marisol, buen día. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca.', g);
    ok(t.startsWith('💰 *$990 EN UN SOLO PAGO*\n') && !/forma:|ESTRATEGIA/.test(t) && /\| forma: abro con la cifra como titular/.test(g.maestro.estrategia),
       'la «forma:» en su propio renglón va a la ESTRATEGIA, no al mensaje', t + ' ¦ ' + g.maestro.estrategia);
  }
  ok(limpia('<text>Buen día</text>, señora 👋\n<badge>💰 *$990*</badge>') === 'Buen día, señora 👋\n💰 *$990*.', 'las etiquetas (como «<text>») se quitan', limpia('<text>Buen día</text>, señora 👋\n<badge>💰 *$990*</badge>'));
  ok(limpia('• Uno de dos\n1. Dos de dos\n* Tres de tres') === '🔹 Uno de dos\n🔹 Dos de dos\n🔹 Tres de tres.', 'las viñetas («•», «1.», «*») se vuelven 🔹: la revisión general las marca como formato de documento (v555; en la v554, ✅)', limpia('• Uno de dos\n1. Dos de dos\n* Tres de tres'));
  {
    // v555 · Los asteriscos sueltos alrededor de la cifra (la ronda real: «le corresponde cubrir * *$557* *.»): fuera; las
    // negritas de verdad se quedan.
    const a = limpia('Para ponernos al corriente hoy, le corresponde cubrir * *$990* *.\n*¿Me confirma si hoy realiza su pago de *$990*?* 🤝');
    ok(a === 'Para ponernos al corriente hoy, le corresponde cubrir *$990*.\n*¿Me confirma si hoy realiza su pago de *$990*?* 🤝',
       'los asteriscos sueltos (entre espacios o antes de un signo) se quitan; las negritas se quedan', a);
  }
  {
    // v555 · La viñeta con la cifra en negritas (la ronda real: tras la corrección salió «… es de * *$1,483* en un solo pago»).
    const v = limpia('Para aprovecharla:\n* *$990* en un solo pago 💰\n- Su pago requerido: $1,180');
    const f = G.validarSalidaIA(v, { permitirCifras: true });
    ok(v === 'Para aprovecharla:\n🔹 *$990* en un solo pago 💰\n🔹 Su pago requerido: $1,180.' && !(f.criticos || []).some(x => x.id === 'formato'),
       'la viñeta con la cifra en negritas se vuelve 🔹 y la revisión general ya no ve formato de documento', v + ' ¦ ' + JSON.stringify((f.criticos || []).map(x => x.detalle)));
  }
  ok(limpia('🌟 Encontré una campaña 😊 para su cuenta 🎉') === 'Encontré una campaña para su cuenta.', 'los emojis que no son de la paleta, y los de en medio, fuera', limpia('🌟 Encontré una campaña 😊 para su cuenta 🎉'));
  {
    const vis = '🌷 ¡Buenas tardes, señora Marisol!\n\n📊 *Mire la diferencia:*\n🔹 Su pago requerido: $1,180\n🟢 Con la campaña: *$990*\n✨ Paga menos y queda al corriente.\n💡 Mi recomendación: aprovecharla hoy. ☀️';
    ok(limpia(vis) === vis, 'los emojis de la paleta (🌷 📊 🔹 🟢 ✨ 💡 ☀️) se quedan al principio o al final de su renglón, con su variante', limpia(vis));
    ok(limpia('*💰 REGULARIZACIÓN ESPECIAL: $990*\n*¿La aprovechamos hoy, señora Marisol? 🤝*') === '💰 *REGULARIZACIÓN ESPECIAL: $990*\n*¿La aprovechamos hoy, señora Marisol?* 🤝',
       'el emoji dentro de las negritas sale afuera (adentro se borraba como si fuera de en medio)', limpia('*💰 REGULARIZACIÓN ESPECIAL: $990*\n*¿La aprovechamos hoy, señora Marisol? 🤝*'));
    ok(limpia('Le parece si lo dejamos listo hoy, *¿señora Marisol?*') === 'Le parece si lo dejamos listo hoy, *¿señora Marisol?*'
       && limpia('*¿Lo dejamos listo hoy, señora Marisol?* 🤝') === '*¿Lo dejamos listo hoy, señora Marisol?* 🤝',
       'una pregunta en negritas al final no lleva punto de más', JSON.stringify([limpia('*¿Lo dejamos listo hoy, señora Marisol?* 🤝')]));
  }
  ok(limpia('¿Le parece bien, señora Marisol?\n🤝') === '¿Le parece bien, señora Marisol? 🤝' && limpia('Buen día, señora Marisol\n👋\nSoy Angel.') === 'Buen día, señora Marisol 👋\n\nSoy Angel.',
     'un 🤝 o un 👋 solo en su renglón se pega al de arriba', JSON.stringify([limpia('¿Le parece bien, señora Marisol?\n🤝'), limpia('Buen día, señora Marisol\n👋\nSoy Angel.')]));
  {
    const muchos = ['💰 a uno', '🔥 b dos', '📌 c tres', '🎯 d cuatro', '🏠 e cinco', '💰 f seis', '🔥 g siete', '📌 h ocho', '🎯 i nueve', '🏠 j diez', '📊 k once', '✅ l doce'].join('\n');
    const t = limpia(muchos);
    const n = [...t.matchAll(/\p{Extended_Pictographic}/gu)].filter(x => x[0] !== '✅').length;
    ok(M.MAX_EMOJIS_MOTOR === 10 && n === M.MAX_EMOJIS_MOTOR && /^🏠 j diez$/m.test(t) && /^k once$/m.test(t) && /^✅ l doce\.$/m.test(t), `hasta ${M.MAX_EMOJIS_MOTOR} emojis (sin contar ✅; los mensajes del 4-dic llevan hasta 9): los que sobran se quitan`, t);
  }
  ok(limpia('Su cuenta queda al corriente con este pago.\nSu cuenta queda al corriente con este pago.\nQuedo a sus órdenes.') === 'Su cuenta queda al corriente con este pago.',
     'los renglones repetidos y «Quedo a sus órdenes» fuera', limpia('Su cuenta queda al corriente con este pago.\nSu cuenta queda al corriente con este pago.\nQuedo a sus órdenes.'));
  ok(limpia('Yo en su lugar la aprovecharía') === 'Yo en su lugar la aprovecharía.', 'sin puntuación al final, el punto (si no, el teléfono avisa «puede estar cortado»)');
  // Lo que salió en la ronda con el modelo real (9-dic).
  ok(limpia('Buenas tardes, señor Miguel 👋 Soy Angel Ubaldo, gestor de cobranza de Banco Azteca.') === 'Buenas tardes, señor Miguel 👋\nSoy Angel Ubaldo, gestor de cobranza de Banco Azteca.',
     'un 👋 a media línea cierra el renglón del saludo (antes se borraba y pegaba el saludo con la presentación)',
     limpia('Buenas tardes, señor Miguel 👋 Soy Angel Ubaldo, gestor de cobranza de Banco Azteca.'));
  ok(limpia('Para dejarlo en orden. 📌 Le conviene hoy. 🏠 Puedo acudir a su domicilio.') === 'Para dejarlo en orden.\n📌 Le conviene hoy.\n🏠 Puedo acudir a su domicilio.'
     && limpia('Con ese pago: ✅ Su cuenta queda al corriente ✅ Su siguiente pago semanal queda cubierto.') === 'Con ese pago:\n✅ Su cuenta queda al corriente\n✅ Su siguiente pago semanal queda cubierto.',
     '📌, 🏠 o ✅ a media línea abren su renglón (tras un punto, dos puntos o antes de una mayúscula)');
  ok(limpia('Puedo acudir a su domicilio a recibirlo. 🏠\nSeguimos.') === 'Puedo acudir a su domicilio a recibirlo. 🏠\nSeguimos.'
     && limpia('Buen día, señora Marisol. ☀️ Le escribe Angel.') === 'Buen día, señora Marisol.\n☀️ Le escribe Angel.',
     'al final de su renglón, el emoji se queda ahí (v555: la paleta va al principio o al final); el que abre, con su variante',
     JSON.stringify([limpia('Puedo acudir a su domicilio a recibirlo. 🏠\nSeguimos.'), limpia('Buen día, señora Marisol. ☀️ Le escribe Angel.')]));
  ok(limpia('¿Lo aprovechamos hoy? 🤝 Quedo atento a su respuesta.') === '¿Lo aprovechamos hoy? Quedo atento a su respuesta.',
     'un 🤝 a media línea ya no parte el renglón (v555): se quita, como cualquier emoji de en medio', limpia('¿Lo aprovechamos hoy? 🤝 Quedo atento a su respuesta.'));
  {
    // v555 · La ronda real del 9-dic: el modelo copió el encabezado de los DATOS delante de su ESTRATEGIA y el renglón
    // entero llegó al mensaje. Lo de delante se quita y la ESTRATEGIA sale como siempre; en medio del mensaje no se toca.
    const g = gL();
    const t = limpia('ESTRATEGIAS QUE YA USASTE: (ninguna) | ESTRATEGIA: cliente: primer contacto | objeción: ninguna conocida | razón: paga menos | respuesta: que la aproveche | forma: 2)\n\n'
      + 'Buen día, señora Marisol 👋\n\nSoy Angel Ubaldo, gestor de cobranza de Banco Azteca.\n\n¿La aprovechamos hoy, señora Marisol? 🤝', g);
    ok(t.startsWith('Buen día, señora Marisol 👋') && !/ESTRATEGIA|USASTE|objeción/.test(t) && /^cliente: primer contacto \| objeción: ninguna conocida/.test(g.maestro.estrategia),
       'la ESTRATEGIA con algo delante en su renglón se quita entera (el cliente la habría leído)', JSON.stringify({ t: t.slice(0, 120), es: g.maestro.estrategia }));
    const enMedio = 'Buen día, señora Marisol 👋\n\nMi estrategia: que quede al corriente hoy.';
    ok(limpia(enMedio).includes('Mi estrategia: que quede al corriente hoy.'), 'una «estrategia:» en medio del mensaje no se quita (solo el primer renglón)', limpia(enMedio));
  }
  ok(limpia('¿Me confirma, señor Jaime 🤝') === '¿Me confirma, señor Jaime? 🤝' && limpia('¿Me confirma, señor Jaime. 🤝') === '¿Me confirma, señor Jaime? 🤝'
     && limpia('Le espero, señora 🤝') === 'Le espero, señora. 🤝' && limpia('¡Que tenga buen día! 🤝') === '¡Que tenga buen día! 🤝',
     'la pregunta del final sin su «?» lo lleva antes del 🤝; sin pregunta, el punto', JSON.stringify([limpia('¿Me confirma, señor Jaime 🤝'), limpia('Le espero, señora 🤝')]));
  {
    const gC = () => ({ v: 4, forma: 'maestro', maestro: { motor: true, conCampana: true, pedir: 1367, requerido: 1693, diferencia: 326 } });
    const p = t => M.limpiarMaestro(t, gC());
    ok(p('Buen día.\n💰 *1367*\nSigue.') === 'Buen día.\n💰 *$1,367*\nSigue.' && p('Buen día.\n🔥 *{1367*\nSigue.') === 'Buen día.\n🔥 *$1,367*\nSigue.'
       && p('Paga *%$1,367* en un solo pago.') === 'Paga *$1,367* en un solo pago.' && p('💰 Con la campaña paga, en un solo pago: 1367\nSigue.') === '💰 Con la campaña paga, en un solo pago: $1,367\nSigue.'
       && p('Paga *$1,367* hoy.') === 'Paga *$1,367* hoy.' && p('Mi teléfono es 834 160 0611 y son 326 menos.') === 'Mi teléfono es 834 160 0611 y son 326 menos.'
       && p('Lo que paga es ${$1,367} y son ${326} menos que ${1,693}.') === 'Lo que paga es $1,367 y son $326 menos que $1,693.'
       && p('El monto es de ?$1,367 en un solo pago.') === 'El monto es de $1,367 en un solo pago.' && p('¿Puede hoy? ¿O mañana?') === '¿Puede hoy? ¿O mañana?',
       'la cifra de su cuenta sin $ o con un signo de más, en negritas o en el renglón de 💰: con $ y comas (un teléfono no se toca)',
       JSON.stringify([p('Buen día.\n💰 *1367*\nSigue.'), p('Paga *%$1,367* en un solo pago.'), p('Mi teléfono es 834 160 0611 y son 326 menos.')]));
  }
  {
    // v555 · La cifra como fórmula o con marcas pegadas al «$» (las rondas reales del 9-dic: 5 de 160 se entregaron así).
    const gK = () => ({ v: 4, forma: 'maestro', maestro: { motor: true, conCampana: true, pedir: 1367, requerido: 1693, diferencia: 326 } });
    const k = t => M.limpiarMaestro(t, gK());
    const formas = [
      ['Tiene pendiente *$\\mathbf{1367}$*.', 'Tiene pendiente *$1,367*.'],
      ['Con la campaña: $_1,367\nSigue.', 'Con la campaña: $1,367\nSigue.'],
      ['Le corresponde cubrir *$_1,693_* hoy.', 'Le corresponde cubrir *$1,693* hoy.'],
      ['Un solo pago de *$,1367* hoy.', 'Un solo pago de *$1,367* hoy.'],
      ['Le corresponde cubrir *${1693* hoy.', 'Le corresponde cubrir *$1,693* hoy.'],
      ['Son $326 menos que $ 1693.', 'Son $326 menos que $1,693.'],
    ];
    const mal = formas.filter(([a, b]) => k(a) !== b);
    ok(!mal.length, 'la cifra de su cuenta como fórmula o con marcas pegadas al $ («$\\mathbf{…}$», «$_…_», «$,…», «${…», «$ …») queda «$1,367»', JSON.stringify(mal.map(([a]) => k(a))));
    const rota = k('Aplique un pago único de *}$,367* hoy.');
    ok(rota === 'Aplique un pago único de *$,367* hoy.', 'la que no es de su cuenta («}$,367» por «$1,367») no se adivina: se queda y la marca la revisión', rota);
  }
  ok(M.limpiarMaestro('Con la campaña paga, en un solo pago: $990', { v: 4, forma: 'maestro', maestro: { conCampana: true } }).includes('en un solo pago, $990'),
     'fuera del motor, la limpieza del maestro sigue igual («en un solo pago:» → «, »)');

  // ── E · la revisión ─────────────────────────────────────────────────
  console.log('\nE · la revisión (lo que caza el motor)');
  const gR = (o = {}) => ({ v: 4, forma: 'maestro', fijas: [], cierre: '', cifrasExtra: [], maestro: { gestor: 'Angel Ubaldo', visita: true, pedir: 990,
    otras: [1180, 1690], conCampana: true, ahorro: 0, extension: 'normal', emojis: null, anteriores: [], negociada: true, motor: true, tipoCaso: 'campana',
    requerido: 1180, sugerido: 1690, diferencia: 190, signo: 'menos', minimo: 0, ofrecio: 0, lineas: 0, estrategia: 'cliente: x | objeción: ninguna conocida | razón: y | respuesta: z | forma: w', ...o } });
  const rev = (t, o) => { const r = G.validarSalidaIA(t, { gestor: gR(o), permitirCifras: true }); return (r.criticos || []).filter(x => x.id === 'gestor').map(x => x.detalle).join(' ') || ''; };
  const revRel = (t, o) => { const g = { ...gR(o), relajado: true }; const r = G.validarSalidaIA(t, { gestor: g, permitirCifras: true }); return (r.criticos || []).filter(x => x.id === 'gestor').map(x => x.detalle).join(' ') || ''; };
  const cal = (t, o) => ((G.validarSalidaIA(t, { gestor: gR(o), permitirCifras: true }).avisos) || []).map(x => x.detalle).join(' ');
  const falta = (t, o, rx) => { const r = rev(t, o); return rx.test(r) ? true : r || '(pasó)'; };
  const neg = (txt, t, o, rx) => { const r = falta(t, o, rx); negativa(r === true, txt, r); };
  const calNeg = (txt, t, o, rx) => ok(rev(t, o) === '' && rx.test(cal(t, o)), 'calidad, aviso y no vuelta: ' + txt, rev(t, o) + ' · ' + cal(t, o));
  const bienCamp = 'Buen día, señora Marisol 👋\nSoy Angel Ubaldo, gestor de cobranza de Banco Azteca, y encontré una campaña de regularización para su cuenta.\n\n'
    + '💰 Con la campaña paga, en un solo pago: *$990*\n\n'
    + 'Son *$190* menos que su pago requerido de *$1,180*, y con ese pago:\n✅ Su cuenta queda al corriente\n✅ Su siguiente pago semanal queda cubierto por adelantado\n\n'
    + '📌 Es la forma más ligera de dejar su cuenta en orden.\n\n'
    + '🏠 Yo selecciono la campaña y registro su pago desde mi dispositivo de cobranza. Puedo acudir a su domicilio a recibirlo.\n\n'
    + 'En su lugar, yo la aprovecharía.\n\n¿Le parece bien aprovecharla, señora Marisol? 🤝';
  ok(rev(bienCamp) === '' && !/falta|pregunta el momento/.test(cal(bienCamp)), 'la campaña en su forma, bien hecha: pasa (y sin notas de calidad del motor)', rev(bienCamp) + ' · ' + cal(bienCamp));
  neg('con campaña, «siempre que la campaña siga disponible»', bienCamp.replace('a recibirlo.', 'a recibirlo, siempre que la campaña siga disponible.'), {}, /hecho de hoy/);
  neg('con campaña, «por tiempo limitado»', bienCamp.replace('Es la forma', 'Es por tiempo limitado y es la forma'), {}, /hecho de hoy/);
  neg('con campaña, explicar por qué sale en menos (moratorios, intereses)', bienCamp.replace('Es la forma más ligera', 'No se le cobran moratorios y se le perdona la mayor parte de los intereses: es la forma más ligera'), {}, /No expliques por qué/);
  neg('con campaña, pagar en tienda o por depósito', bienCamp.replace('Puedo acudir a su domicilio a recibirlo.', 'Puede pagar en tienda o hacer un depósito.'), {}, /lo recibes tú/);
  neg('con campaña, sin decir cómo se aplica', bienCamp.replace('Yo selecciono la campaña y registro su pago desde mi dispositivo de cobranza. ', ''), {}, /Falta cómo se aplica/);
  neg('la campaña abajo de su requerido dicha como «adicionales»', bienCamp.replace('Son *$190* menos que su pago requerido de *$1,180*', 'Son *$190* adicionales a su pago requerido de *$1,180*'), {}, /no de más/);
  neg('la campaña arriba de su requerido dicha como «menos»', bienCamp.replace('*$990*', '*$1,240*').replace('Son *$190* menos que su pago requerido de *$1,180*', 'Son *$60* menos que su pago requerido de *$1,180*'),
    { pedir: 1240, diferencia: 60, signo: 'mas' }, /adicionales, no menos/);
  ok(!/no de más|no menos/.test(rev(bienCamp.replace('*$990*', '*$1,240*').replace('Son *$190* menos que su pago requerido de *$1,180*', 'Son *$60* adicionales a su pago requerido de *$1,180*'), { pedir: 1240, diferencia: 60, signo: 'mas' })),
     'arriba de su requerido, «adicionales» pasa');
  neg('más de 1,200 caracteres', bienCamp.replace('En su lugar, yo la aprovecharía.', 'En su lugar, yo la aprovecharía. ' + 'Le comento que es una propuesta seria para su cuenta. '.repeat(12)), {}, /Mide [\d,]+ caracteres/);
  neg('con etiquetas', bienCamp.replace('Buen día', '<text>Buen día</text>'), {}, /etiquetas/);
  {
    const abajo = 'Buen día, señora Marisol 👋\nSoy Angel Ubaldo, gestor de cobranza de Banco Azteca, y encontré una campaña de regularización para su cuenta. '
      + 'Le cuento con calma de qué se trata, porque creo que le va a servir para dejar su cuenta en orden esta misma semana y sin complicarse. '.repeat(6)
      + '\n💰 Con la campaña paga, en un solo pago: *$990*\n🏠 Yo selecciono la campaña y registro su pago desde mi dispositivo de cobranza.\n¿Le parece bien, señora Marisol? 🤝';
    neg('la cifra que pide después de los primeros 768 caracteres (WhatsApp la esconde tras «Leer más»)', abajo, {}, /después de los primeros 768/);
    ok(!/caracteres|etiquetas|768/.test(revRel(abajo)) && revRel(bienCamp.replace('a recibirlo.', 'a recibirlo, siempre que la campaña siga disponible.')) === '',
       'lo de forma del motor (largo, etiquetas, dónde va la cifra, «siga disponible») no tumba con la revisión relajada (sale con aviso: la v464)', revRel(abajo));
  }
  const gSin = { conCampana: false, tipoCaso: 'con-puerta', pedir: 1000, otras: [1400], requerido: 1000, sugerido: 1400, diferencia: 0, signo: null };
  const bienSin = 'Buen día, señor Ernesto 👋\nSoy Angel Ubaldo, gestor de cobranza de Banco Azteca, y le escribo para ayudarle a resolver su cuenta.\n\n'
    + '💰 Lo que necesita cubrir hoy es su pago requerido: *$1,000*\n\n'
    + '📌 Con él su cuenta queda al corriente. Si hoy no puede completo, propóngame una cantidad y la revisamos.\n\n'
    + '🏠 Registro su pago desde mi dispositivo de cobranza y puedo acudir a su domicilio a recibirlo.\n\n¿Lo resolvemos hoy, señor Ernesto? 🤝';
  ok(rev(bienSin, gSin) === '' && !/falta la puerta|pregunta el momento/.test(cal(bienSin, gSin)), 'su pago con la puerta, bien hecho: pasa', rev(bienSin, gSin) + ' · ' + cal(bienSin, gSin));
  neg('sin campaña, «su siguiente pago queda cubierto»', bienSin.replace('Con él su cuenta queda al corriente.', 'Con él su cuenta queda al corriente y su siguiente pago queda cubierto.'), gSin, /no queda cubierto/);
  ok(rev(bienSin.replace('Con él su cuenta queda al corriente.', 'Con él su cuenta queda al corriente; su siguiente pago no queda cubierto todavía.'), gSin) === '',
     'sin campaña, decir que su siguiente pago NO queda cubierto pasa');
  neg('sin campaña, ofrecer su sugerido', bienSin.replace('¿Lo resolvemos hoy, señor Ernesto?', '¿Puede cubrir su pago sugerido de *$1,400* hoy, señor Ernesto?'), gSin, /sugerido no se ofrece|Pides otra cifra/);
  ok(rev(bienSin.replace('Con él su cuenta queda al corriente.', 'Con él su cuenta queda al corriente; su sugerido de *$1,400* no lo necesita tomar como referencia.'), gSin) === '',
     'sin campaña, su sugerido como dato («no lo necesita tomar como referencia») pasa', rev(bienSin.replace('Con él su cuenta queda al corriente.', 'Con él su cuenta queda al corriente; su sugerido de *$1,400* no lo necesita tomar como referencia.'), gSin));
  ok(!/sugerido no se ofrece|no queda cubierto/.test(rev('Buen día, señor Ernesto 👋\nSoy Angel Ubaldo, gestor de cobranza de Banco Azteca.\n\n💰 Su pago sugerido: *$1,400*\n✅ Con él su siguiente pago semanal queda cubierto.\n\n¿Puede cubrirlo hoy, señor Ernesto? 🤝',
     { ...gSin, tipoCaso: 'sugerido', pedir: 1400, otras: [1000] })), 'con el chip del sugerido, ofrecerlo y que su siguiente pago quede cubierto pasa');
  neg('sin campaña, hablar de campaña', bienSin.replace('Con él su cuenta', 'Con la campaña su cuenta'), gSin, /No hay campaña/);
  {
    // v555 · «¿Qué decisión toma hoy, señor…?» es de usted: en la ronda real del 9-dic salía como tuteo (de fondo).
    const tuteo = t => ((G.validarSalidaIA(t, { gestor: gR(gSin), permitirCifras: true }).criticos) || []).filter(x => x.id === 'tuteo').map(x => x.detalle).join(' ');
    const decide = bienSin.replace('¿Lo resolvemos hoy, señor Ernesto?', '¿Qué decisión toma hoy, señor Ernesto?');
    ok(tuteo(decide) === '' && rev(decide, gSin) === '', '«¿Qué decisión toma hoy, señor…?» es de usted: pasa', tuteo(decide) + ' · ' + rev(decide, gSin));
    const tomaTu = decide.replace('Con él su cuenta queda al corriente.', 'Con él su cuenta queda al corriente; toma en cuenta que es hoy.');
    negativa(/Tuteo detectado: toma/.test(tuteo(tomaTu)), '«toma en cuenta» (de tú) junto a «¿Qué decisión toma?» sigue siendo tuteo', tuteo(tomaTu) || '(pasó)');
    const tomas = bienSin.replace('¿Lo resolvemos hoy, señor Ernesto?', '¿Qué decisión tomas hoy, Ernesto?');
    negativa(/Tuteo detectado: tomas/.test(tuteo(tomas)), '«¿Qué decisión tomas?» sigue siendo tuteo', tuteo(tomas) || '(pasó)');
    // v555 · «estas» antes de un número o de un plural es demostrativo (la ronda real: «estas 10 semanas», «estas facilidades»).
    const estas = bienSin.replace('Con él su cuenta queda al corriente.', 'Con él su cuenta queda al corriente, como en estas 10 semanas; le ofrezco estas facilidades.');
    ok(tuteo(estas) === '', '«estas 10 semanas» y «estas facilidades» son de usted: pasan', tuteo(estas));
    const estasTu = bienSin.replace('Con él su cuenta queda al corriente.', 'Con él su cuenta queda al corriente, si estas de acuerdo.');
    negativa(/Tuteo detectado: estas/.test(tuteo(estasTu)), '«si estas de acuerdo» (estás sin acento) sigue siendo tuteo', tuteo(estasTu) || '(pasó)');
  }
  {
    // v555 · La nota dice que no quiere que pases: «el buen paso que lleva» no es la visita (la ronda real del 9-dic: el
    // mensaje correcto salía marcado de fondo y la corrección no podía arreglarlo).
    const gNo = { ...gSin, visita: false };
    const sinVisita = bienSin.replace(' y puedo acudir a su domicilio a recibirlo', '')
      .replace('Con él su cuenta queda al corriente.', 'Con él su cuenta queda al corriente y sigue con el buen paso que lleva.');
    ok(rev(sinVisita, gNo) === '', 'sin visita, «el buen paso que lleva» no es la visita: pasa', rev(sinVisita, gNo));
    neg('sin visita, «paso a recibirlo» sigue siendo la visita', sinVisita.replace('Registro su pago', 'Paso a recibirlo y registro su pago'), gNo, /no quiere que pases/);
    neg('sin visita, «puedo pasar» sigue siendo la visita', sinVisita.replace('Registro su pago', 'Puedo pasar mañana y registro su pago'), gNo, /no quiere que pases/);
    neg('sin visita, decirle que no irás también la nombra, y la corrección le cita dónde', sinVisita.replace('Registro su pago', 'Sin requerir visitas a su domicilio, registro su pago'), gNo,
      /no quiere que pases: sin visita ni domicilio; quita «[^»]*Sin requerir visitas a su domicilio/);
  }
  calNeg('pregunta la hora (la decisión se pide, el momento se acuerda cuando conteste)', bienCamp.replace('¿Le parece bien aprovecharla, señora Marisol?', '¿A qué hora puedo pasar, señora Marisol?'), {}, /pregunta el momento/);
  calNeg('sin la diferencia con su requerido', bienCamp.replace('Son *$190* menos que su pago requerido de *$1,180*, y con ese pago:', 'Con ese pago:'), {}, /falta la diferencia/);
  calNeg('sin lo que consigue', bienCamp.replace('✅ Su cuenta queda al corriente\n✅ Su siguiente pago semanal queda cubierto por adelantado\n', ''), {}, /falta lo que consigue/);
  calNeg('con puerta y sin la puerta', bienSin.replace(' Si hoy no puede completo, propóngame una cantidad y la revisamos.', ''), gSin, /falta la puerta/);
  calNeg('pidió 4 líneas y salieron otras', bienSin, { ...gSin, lineas: 4 }, /pediste 4 líneas y salieron \d+/);
  ok(!/pediste/.test(cal('Buen día, señor Ernesto 👋\nSoy Angel Ubaldo, gestor de cobranza de Banco Azteca.\n💰 Su pago requerido: *$1,000*; si hoy no puede completo, propóngame una cantidad.\n¿Lo resolvemos hoy, señor Ernesto? 🤝', { ...gSin, lineas: 4 })),
     'las 4 líneas que pidió (sin contar las líneas en blanco): sin nota');
  calNeg('Detallado de menos de 650 caracteres', bienSin, { ...gSin, extension: 'detallado', estrategia: 'cliente: x | objeción: y | razón: z | respuesta: w | párrafos: 1) a / 2) b' }, /la Extensión es Detallado y el mensaje quedó en \d+ caracteres/);
  calNeg('moratorios como razón (sus mensajes no los usan)', bienSin.replace('Con él su cuenta queda al corriente.', 'Con él dejan de sumarse moratorios.'), { ...gSin, enJuego: false }, /los mensajes del gestor no los usan/);
  ok(G.validarSalidaIA(bienCamp, { gestor: gR(), permitirCifras: true }).resultados?.find?.(x => x.id === 'truncado')?.pasa !== false
     && !(G.validarSalidaIA(bienCamp, { gestor: gR(), permitirCifras: true }).avisos || []).some(x => x.id === 'truncado'),
     'un 🤝 al final no es un mensaje cortado');
  ok(G.MOTOR_MAX_CARACTERES === 1200 && G.MOTOR_VISIBLE === 768, 'los topes de WhatsApp en un solo lugar (1,200 y 768)');
  // v555 · El parecido con sus últimos mensajes: de forma (pide otra vuelta; con la revisión relajada no cuenta). Los
  // hechos que LOS HECHOS mandan decir (quién eres, cómo se aplica, lo que consigue) y el saludo de la hora no cuentan:
  // se repiten por fuerza. La corrección cita los renglones del mensaje nuevo que repiten (el modelo no ve el otro).
  const otraCamp = 'Buenas tardes, señora Marisol 🌷\nLe escribe Angel Ubaldo, gestor de cobranza de Banco Azteca: su cuenta tiene una campaña de regularización autorizada.\n\n'
    + '🔥 *$990 EN UN SOLO PAGO*\n\n📊 *La diferencia:*\n🔹 Pago requerido: $1,180\n🟢 Con campaña: *$990*, $190 menos\n\n'
    + 'Con ese pago su cuenta queda al corriente y su siguiente pago semanal queda cubierto por adelantado. Yo selecciono la campaña y registro su pago desde mi dispositivo de cobranza, y puedo acudir a su domicilio a recibirlo.\n\n'
    + '*Señora Marisol, ¿la dejamos aplicada hoy?* 🤝';
  {
    const rec = [M.textoParaMemoriaMotor(bienCamp, 'Marisol')];
    const pIgual = G.parecidoMotor(bienCamp, rec, 'Angel Ubaldo', 'Marisol'), pOtra = G.parecidoMotor(otraCamp, rec, 'Angel Ubaldo', 'Marisol');
    ok(pIgual.valor > 0.9 && pIgual.cual === 0 && pOtra.valor < G.MOTOR_PARECIDO && G.MOTOR_PARECIDO === 0.3,
       'el parecido: el mismo mensaje (sin nombre ni cifras en la memoria) repite casi todo; otro con los mismos hechos, poco', JSON.stringify({ igual: pIgual, otra: pOtra }));
    neg('el mismo mensaje que uno de sus últimos (la corrección le cita sus renglones repetidos)', bienCamp, { recientes: rec },
        /Se parece demasiado a un mensaje que ya escribiste a otro cliente \(repite el \d+% de sus frases\): «[^\n]*forma más ligera de dejar su cuenta en orden/);
    ok(pIgual.renglones.length >= 3 && pIgual.renglones.every(r => !/[\p{Extended_Pictographic}*]/u.test(r)) && pOtra.renglones.length === 0
       && !pIgual.renglones.some(r => /^Buen d[ií]a, se[ñn]ora Marisol$/i.test(r)),
       'los renglones que repite, sin emojis ni negritas; el saludo de la hora no cuenta; el distinto no repite ninguno', JSON.stringify({ igual: pIgual.renglones, otra: pOtra.renglones }));
    ok(rev(otraCamp, { recientes: rec }) === '', 'otra forma con los mismos hechos (quién eres, cómo se aplica, lo que consigue) pasa', rev(otraCamp, { recientes: rec }));
    ok(!/Se parece/.test(revRel(bienCamp, { recientes: rec })) && rev(bienCamp, { recientes: [] }) === '',
       'el parecido es de forma: con la revisión relajada no cuenta, y sin mensajes guardados no se mide', revRel(bienCamp, { recientes: rec }));
  }
  neg('la ESTRATEGIA que se cuela al mensaje (de fondo: sale aun con la revisión relajada)', bienCamp.replace('En su lugar, yo la aprovecharía.', 'ESTRATEGIA: cliente: x | razón: y'), {}, /Se coló la línea ESTRATEGIA/);
  ok(/Se coló la línea ESTRATEGIA/.test(revRel(bienCamp.replace('En su lugar, yo la aprovecharía.', 'razón: y | forma: titular'), {})),
     'una parte suelta de la ESTRATEGIA («| forma: …») también, y con la revisión relajada sigue (es de fondo)', revRel(bienCamp.replace('En su lugar, yo la aprovecharía.', 'razón: y | forma: titular'), {}));
  neg('la PAX al cliente (es tu sistema: no la conoce)', bienCamp.replace('encontré una campaña de regularización para su cuenta', 'encontré una campaña de regularización autorizada hoy en la PAX'), {}, /La PAX es tu sistema/);
  calNeg('la ESTRATEGIA no planeó la forma', bienCamp, { estrategia: 'cliente: x | objeción: ninguna conocida | razón: y | respuesta: z' }, /no planeó la forma del mensaje/);
  {
    // v555 · «Dos emojis juntos» es en el mismo renglón: el que cierra un renglón y el que abre el siguiente no lo son (con
    // la forma del motor la nota salía en 16 a 25 de cada 32 mensajes de la ronda real).
    const entre = bienCamp.replace('y con ese pago:', 'y con ese pago: 📊');
    ok(!/dos emojis juntos/.test(cal(entre)), 'un emoji al final de un renglón y otro al principio del siguiente no son «dos emojis juntos»', cal(entre));
    calNeg('dos emojis juntos en el mismo renglón', bienCamp.replace('💰 Con la campaña paga', '💰🔥 Con la campaña paga'), {}, /dos emojis juntos/);
  }
  {
    // v555 · «Usa el contexto» reconoce su avance y cómo ha pagado como los escribe el motor (con sus palabras).
    const ctx = { contexto: ['Avance de su crédito: lleva 10 de 52 pagos (si lo usas, como avance; nunca cuántos debe)', 'Cómo ha pagado (lo anotó el gestor; dilo con tus palabras, si sirve): ha pagado bien'] };
    const usaAvance = bienSin.replace('Con él su cuenta queda al corriente.', 'Con él su cuenta queda al corriente y cuida sus 10 de 52 pagos.');
    const usaRitmo = bienSin.replace('Con él su cuenta queda al corriente.', 'Ha mantenido un buen ritmo y con él su cuenta queda al corriente.');
    ok(![usaAvance, usaRitmo].some(t => /no usa nada del contexto/.test(cal(t, { ...gSin, ...ctx }))), '«sus 10 de 52 pagos» y «ha mantenido un buen ritmo» usan el contexto',
       [usaAvance, usaRitmo].map(t => cal(t, { ...gSin, ...ctx })).join(' ¦ '));
    calNeg('con contexto y sin usar nada de él', bienSin, { ...gSin, ...ctx }, /no usa nada del contexto/);
  }
  {
    // v555 · Lo que salió limpio en la ronda real del 9-dic y no debía: una nota para el código, la corrección de lo que
    // acababa de escribir, la cifra rota y cuántos pagos debe dicho en palabras. De fondo: siguen con la revisión relajada.
    const en = por => bienSin.replace('Con él su cuenta queda al corriente.', por);
    neg('una nota para el código dentro del mensaje', en('Con él su cuenta queda al corriente. *(Nota: el código exige el formato exacto del monto proporcionado)*'), gSin,
      /Eso no es para el cliente \(«\(Nota: el código exige/);
    neg('la corrección de lo que acaba de escribir («lo escribo de nuevo»)', en('Disculpe, lo escribo de nuevo sin marcas. Con él su cuenta queda al corriente.'), gSin, /Eso no es para el cliente/);
    neg('«… no, es *$1,000*»', en('Son *$100* no, es *$1,000*. Con él su cuenta queda al corriente.'), gSin, /Eso no es para el cliente/);
    neg('un nombre de sección del prompt («LOS HECHOS»)', en('Como dicen LOS HECHOS, con él su cuenta queda al corriente.'), gSin, /Eso no es para el cliente/);
    neg('una letra pegada a la cifra («ó$1,000»)', bienSin.replace('*$1,000*', '*ó$1,000*'), gSin, /Cifra mal escrita \(«ó\$1,000»\)/);
    neg('un $ sin la cifra pegada («$,000»)', bienSin.replace('*$1,000*', '*$,000*'), gSin, /Cifra mal escrita \(«\$,000»\)/);
    neg('cuántos pagos debe, en palabras («un atraso de más de un pago»)', en('Su crédito presenta un atraso de más de un pago. Con él su cuenta queda al corriente.'), gSin,
      /cuántos pagos debe \(«atraso de más de un pago»\)/);
    neg('«debe dos pagos»', en('Como debe dos pagos, con él su cuenta queda al corriente.'), gSin, /cuántos pagos debe/);
    const avance = en('Lleva 10 pagos de su crédito y con él su cuenta queda al corriente; le queda un pago pendiente, en un solo pago.');
    ok(rev(avance, gSin) === '', '«lleva 10 pagos de su crédito» (su avance), «un pago pendiente» y «en un solo pago» no cuentan el atraso: pasan', rev(avance, gSin));
    const todo = en('Su crédito presenta un atraso de más de un pago. *(Nota: el código exige el formato)* Con él su cuenta queda al corriente.').replace('*$1,000*', '*ó$1,000*');
    const r = revRel(todo, gSin);
    ok(/cuántos pagos debe/.test(r) && /no es para el cliente/.test(r) && /Cifra mal escrita/.test(r), 'las tres son de fondo: con la revisión relajada siguen', r);
    // Con el motor, la cifra con $ tiene que ser una de las que dio, completa: la revisión general acepta los pedazos de
    // la oferta («400» de «Total $1,400») y «$400» pasaba.
    const conCifras = t => { const g = { ...gR(gSin), cifrasExtra: ['1000', '1400', '8345510000'] };
      return (G.validarSalidaIA(t, { gestor: g, permitirCifras: true, cifrasEsperadas: ['1000', '1', '400', '1400'] }).criticos || []).map(x => x.id + ': ' + x.detalle).join(' '); };
    ok(conCifras(bienSin) === '', 'con las cifras del motor, las de su cuenta pasan', conCifras(bienSin));
    const pedazo = conCifras(en('Con él su cuenta queda al corriente; son $400 menos que su pago de siempre.'));
    negativa(/Esa cifra no es de su cuenta \(«\$400»\)/.test(pedazo) && !/^cifras:/.test(pedazo), 'una cifra con $ que no dio el motor, aunque la revisión general la acepte (un pedazo de «$1,400»)', pedazo || '(pasó)');
  }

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
  const memDe = (r, k) => { try { return JSON.parse(((r.memoriaEscrita || (r.extras && r.extras.memoriaEscrita) || {})[k]) || '{}'); } catch (e) { return {}; } };
  const diagDe = r => String((r.extras && r.extras.diagnostico) || r.diagnostico || '');
  const esBanco = r => r.modelo === 'banco' || !!(r.final && r.final.banco && r.final.banco.respaldo);
  const estrategiaM = 'ESTRATEGIA: cliente: ha pagado bien y es el primer contacto | objeción: ninguna conocida | razón: con un solo pago queda al corriente y paga menos que su requerido | respuesta: que decida aprovecharla\n\n';
  const textoM = estrategiaM + bienCamp.replace(/señora Marisol/g, cliM);
  const f1 = await final(crudoDe(MARISOL), [textoM]);
  const fin1 = f1.r.final || {};
  ok(f1.pedidos.length === 1 && /^LO QUE TIENE QUE QUEDAR CLARO/m.test(f1.pedidos[0].sys) && /^EL CASO \(lo decidió el código/m.test(f1.pedidos[0].user),
     'al modelo va el prompt del motor (el sistema con el caso; los DATOS y EL CASO en el mensaje)', JSON.stringify(f1.pedidos.map(p => p.sys.slice(0, 100))));
  ok(fin1.revision && fin1.revision.ok && !fin1.seRepitio && !esBanco(f1.r), 'la campaña en su forma: pasa la revisión completa del teléfono a la primera', JSON.stringify(fin1.revision && (fin1.revision.criticos || fin1.revision)));
  ok(fin1.texto && fin1.texto.startsWith('Buen día, ' + cliM + ' 👋\n') && fin1.texto.endsWith('? 🤝') && /^✅ Su cuenta queda al corriente$/m.test(fin1.texto) && !/ESTRATEGIA/.test(fin1.texto),
     'el texto entregado conserva su forma (👋, ✅, 🤝) y sin la ESTRATEGIA', fin1.texto);
  const dg1 = diagDe(f1.r);
  ok(/caso: Campaña de \$990 \(de la caja de la oferta\): \$190 menos que su requerido · pide \$990/.test(dg1) && /ESTRATEGIA {2}\(motor\)/.test(dg1),
     'el caso sale en el diagnóstico (la línea gris del teléfono, sin APK)', dg1.slice(0, 600));
  const es1 = memDe(f1.r, 'iaVar:ficha').es || [];
  ok(es1[0] === M.MARCA_CAMPANA + ' objeción: ninguna conocida | razón: con un solo pago queda al corriente y paga menos que su requerido | respuesta: que decida aprovecharla'
     && !('pm' in memDe(f1.r, 'iaVar:ficha') && (memDe(f1.r, 'iaVar:ficha').pm || []).some(x => x)),
     'la estrategia de campaña va a la memoria de todos (con su marca), sin PLAN de JS', JSON.stringify(memDe(f1.r, 'iaVar:ficha')));
  const ap1 = (memDe(f1.r, 'iaVar:ficha').a || [])[0] || '';
  ok(ap1 === 'y encontré una campaña de regularización para su cuenta.',
     'la apertura que guarda la memoria es la razón para escribir, sin el saludo ni la presentación (son fijos: con ellos no se veía la razón)', ap1);
  const mt1 = (memDe(f1.r, 'iaVar:ficha').mt || [])[0] || {};
  ok(mt1.g === 'c' && /NOMBRE/.test(mt1.t) && /\$monto/.test(mt1.t) && !/Marisol|990|1,180|190/.test(mt1.t) && /^💰 /m.test(mt1.t) && /^✅ /m.test(mt1.t) && /\n\n/.test(mt1.t),
     'el mensaje entregado va a la memoria (`mt`, con su grupo): sin su nombre ni sus cifras, con sus renglones y sus emojis', JSON.stringify(mt1));
  {
    // v555 · Con esa memoria, el mismo mensaje otra vez: la revisión pide otra forma y la segunda, distinta, pasa; si
    // sigue igual tras las vueltas, sale el de la IA con el aviso (es de forma), no el banco.
    const memF = { 'iaVar:ficha': JSON.stringify(memDe(f1.r, 'iaVar:ficha')) };
    const textoOtra = estrategiaM.replace(/\n\n$/, ' | forma: titular con 🔥, comparación en renglones y la pregunta en negritas\n\n') + otraCamp.replace(/señora Marisol/g, cliM).replace(/Señora Marisol/g, cliM.charAt(0).toUpperCase() + cliM.slice(1));
    const f6 = await final(crudoDe({ ...MARISOL, memoria: memF }), [textoM, textoOtra]);
    ok(f6.pedidos.length === 2 && !/forma más ligera|aprovechar[ií]a|TUS ÚLTIMOS|FRASES YA USADAS/.test(f6.pedidos[0].user + f6.pedidos[0].sys)
       && /Se parece demasiado a un mensaje que ya escribiste a otro cliente[^\n]*«[^»]+»/.test(f6.pedidos[1].sys)
       && f6.r.final && f6.r.final.revision && f6.r.final.revision.ok && f6.r.final.texto && f6.r.final.texto.includes('🔥') && !esBanco(f6.r),
       'el mismo mensaje otra vez: el modelo no ve el anterior; la revisión pide otra forma citándole sus renglones y la segunda, distinta, pasa', JSON.stringify({ n: f6.pedidos.length, sys: f6.pedidos[1] && f6.pedidos[1].sys.slice(-400), texto: f6.r.final && f6.r.final.texto }));
    const mt6 = memDe(f6.r, 'iaVar:ficha').mt || [];
    ok(mt6.length === 2 && /🔥/.test(mt6[0].t) && mt6[1].t === mt1.t, 'la memoria guarda el nuevo al frente (el más reciente primero)', JSON.stringify(mt6.map(x => x.t.slice(0, 40))));
    const f7 = await final(crudoDe({ ...MARISOL, memoria: memF }), [textoM]);
    const av7 = ((f7.r.final && f7.r.final.revision && f7.r.final.revision.avisos) || []).find(x => x.id === 'gestor_forma');
    ok(!esBanco(f7.r) && f7.r.final && f7.r.final.revision && f7.r.final.revision.ok && av7 && /Se parece demasiado/.test(av7.detalle),
       'si sigue igual tras las vueltas, sale el de la IA con el aviso (de forma: la v464), no el banco', JSON.stringify({ banco: esBanco(f7.r), aviso: av7 && av7.detalle }));
  }
  const textoL = 'ESTRATEGIA: cliente: número libre, primer contacto | objeción: que hoy no tenga completo | razón: queda al corriente | respuesta: que lo resuelva hoy\n\n'
    + bienSin.replace(/señor Ernesto/g, 'señor Rogelio').replace(/\$1,000/g, '$600');
  const f2 = await final(crudoLibre(), [textoL]);
  const memL = memDe(f2.r, 'iaVar:dir');
  ok(f2.r.final && f2.r.final.revision && f2.r.final.revision.ok && (memL.es || [])[0] === 'objeción: que hoy no tenga completo | razón: queda al corriente | respuesta: que lo resuelva hoy'
     && !(memDe(f2.r, 'iaVar:ficha').es || []).length,
     'el número libre: pasa, y su estrategia queda en su memoria (\'iaVar:dir\'; hasta la v552 no se guardaba)', JSON.stringify({ rev: f2.r.final && f2.r.final.revision && f2.r.final.revision.criticos, mem: f2.r.memoriaEscrita }));
  ok(/ · caso: Su pago, con puerta: 20 días de atraso, sin su semanal · pide \$600/.test(diagDe(f2.r)), 'el número libre: el caso en su línea gris', diagDe(f2.r).slice(0, 400));
  const malo = textoM.replace('a recibirlo.', 'a recibirlo, siempre que la campaña siga disponible.');
  const f3 = await final(crudoDe(MARISOL), [malo, textoM]);
  ok(f3.pedidos.length === 2 && /hecho de hoy/.test(f3.pedidos[1].sys) && f3.r.final && f3.r.final.revision && f3.r.final.revision.ok && f3.r.final.seRepitio,
     'con «siga disponible», la corrección lo marca y la segunda pasa', JSON.stringify({ n: f3.pedidos.length, sys: f3.pedidos[1] && f3.pedidos[1].sys.slice(-500) }));
  const f4 = await final(crudoDe(MARISOL), [malo]);
  const av4 = ((f4.r.final && f4.r.final.revision && f4.r.final.revision.avisos) || []).find(x => x.id === 'gestor_forma');
  ok(!esBanco(f4.r) && f4.r.final && f4.r.final.revision && f4.r.final.revision.ok && av4 && /hecho de hoy/.test(av4.detalle),
     'si «siga disponible» queda tras las vueltas, es de forma: sale el de la IA con el aviso, no el banco (la v464)', JSON.stringify({ banco: esBanco(f4.r), aviso: av4 && av4.detalle }));
  const tienda = textoM.replace('Puedo acudir a su domicilio a recibirlo.', 'También lo puede pagar en tienda.');
  const f5 = await final(crudoDe(MARISOL), [tienda]);
  ok(!(f5.r.final && f5.r.final.revision && f5.r.final.revision.ok && f5.r.final.texto && /tienda/.test(f5.r.final.texto)),
     'con campaña, el pago en tienda es de fondo: no se entrega así', JSON.stringify({ modelo: f5.r.modelo, ok: f5.r.final && f5.r.final.revision && f5.r.final.revision.ok }).slice(0, 300));
}

// ── G · el interruptor ──────────────────────────────────────────────
console.log('\nG · el interruptor (CONVAU_MOTOR=apagado)');
function matriz(raiz, env = {}) {
  const r = spawnSync(process.execPath, ['--no-warnings', join(raiz, 'herramientas', 'motor-casos.mjs'), '--matriz', raiz],
    { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return { error: (r.stderr || r.stdout || '').slice(0, 800) };
  return { filas: r.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
}
const encendido = matriz(RAIZ_REPO);
const apagado = matriz(RAIZ_REPO, { CONVAU_MOTOR: 'apagado' });
ok(encendido.filas && encendido.filas.every(f => f.gestor && f.gestor.forma === 'maestro' && /^motor /.test(f.gestor.angulo || '') && f.gestor.maestro && f.gestor.maestro.motor === true),
   'encendido: todo el cobro de la matriz sale con el motor', encendido.error || JSON.stringify((encendido.filas || []).map(f => f.id + ':' + (f.gestor && f.gestor.angulo))));
ok(apagado.filas && apagado.filas.every(f => !(f.gestor && f.gestor.maestro && f.gestor.maestro.motor) && !/^motor /.test((f.gestor && f.gestor.angulo) || '')),
   'apagado: nada sale con el motor', apagado.error || JSON.stringify((apagado.filas || []).map(f => f.id + ':' + (f.gestor && f.gestor.angulo))));
if (process.argv.includes('--sin-historia')) {
  console.log('  · (--sin-historia: sin la comparación con la versión de antes de git)');
} else {
  let dir = '';
  try {
    // Antes del motor: el commit anterior al que agregó netlify/lib/motor.mjs (sin commit todavía, HEAD).
    const agrego = execFileSync('git', ['-C', RAIZ_REPO, 'log', '--diff-filter=A', '--format=%H', '--', 'netlify/lib/motor.mjs'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).pop();
    const base = agrego ? agrego + '^' : 'HEAD';
    dir = mkdtempSync(join(tmpdir(), 'motor-antes-'));
    execFileSync('bash', ['-c', `git -C "${RAIZ_REPO}" archive "${base}" netlify www netlify.toml package.json | tar -x -C "${dir}"`]);
    execFileSync('bash', ['-c', `mkdir -p "${dir}/herramientas" && cp "${AQUI}" "${dir}/herramientas/"`]);
    if (existsSync(join(dir, 'netlify', 'lib', 'motor.mjs'))) throw new Error('la base ya trae el motor: ' + base);
    const antes = matriz(dir);
    const dif = (antes.filas || []).filter((f, i) => { const a = (apagado.filas || [])[i]; return !a || a.id !== f.id || a.sys !== f.sys || a.user !== f.user || JSON.stringify(a.gestor) !== JSON.stringify(f.gestor); });
    ok(antes.filas && apagado.filas && antes.filas.length === apagado.filas.length && !dif.length,
       `apagado = antes del motor (${agrego ? agrego.slice(0, 12) + '^' : 'HEAD'}), byte por byte: el prompt, los DATOS y lo que revisa, en los ${MATRIZ.length} casos`,
       antes.error || dif.map(f => f.id).join(', '));
  } catch (e) {
    ok(false, 'la comparación con la versión de antes (git)', e.message);
  } finally { if (dir) rmSync(dir, { recursive: true, force: true }); }
}

console.log(`\n${comprobaciones} comprobaciones · ${problemas ? problemas + ' con problemas' : 'todo bien'}`);
process.exit(problemas ? 1 : 0);
