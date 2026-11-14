// ─────────────────────────────────────────────────────────────────────
// cierre-v477.mjs — v477: el cierre OFRECE pasar a su domicilio, no lo
// anuncia. Sin red.
//
// Angel (11-oct): «lo único que no quiero es que siempre diga "paso
// personalmente a su domicilio", prefiero cierres como, si requiere o está en
// su disponibilidad dar algún abono puedo pasar a su domicilio si lo
// necesita, que tenga buen día!». En la v466, al quitar la zona de sus 60, la
// visita quedó pegada a lo que pide («…su pago de *$1,250* y paso
// personalmente a su domicilio a recibirlo») y el prompt la pedía en «Qué
// buscas» y, en Alta, con «Hoy paso a su domicilio a recibir su pago».
// (CIERRE_V477 en netlify/lib/prompt-gestor.mjs.) Esto comprueba:
//   A · el cierre que escoge JS (elegirCierreV477): sus ofertas (con «algún
//       abono») y, con Alta, el sugerido, lo autorizado o una alternativa, las
//       firmes (sin él); cinco días seguidos al mismo cliente, cinco ofertas
//       distintas; ni la oferta de sus últimos cuatro mensajes ni la despedida
//       de su último; la palanca y los textos (los de antes de la v477)
//   B · cuándo va (cierreDelCasoV477): sin oferta si su oración o lo que
//       busca la nota habla de tu paso, o si niega tu visita, también como
//       orden («no lo visites», «ya no pasar»; «no pases hoy» es cuándo); con
//       la frase de siempre de los lectores («le ofreces pasar a su
//       domicilio») o si la nota dice su horario o que cobra otro día (que te
//       diga qué día o a qué hora le queda mejor), sí; r2: si la nota dice
//       cuándo pasas, también, con ese día; r3: la nota que dice que no
//       quiere que pases manda también con Alta, «Abono parcial» o lo
//       autorizado (sin oferta y sin la visita en lo que pide)
//   C · el prompt, por el servidor (armar-prompt), en una matriz de chips: sin
//       la visita en «Qué buscas», en Alta, en Suave ni en Detallado; la oferta
//       tal cual al final («Además») y en lo que va tal cual; la despedida que
//       escogió JS en el Formato; sus ejemplos sin la visita; el orden no
//       empieza por tu paso; la palanca 'angel-cierre:', que se arrastra en
//       los mensajes sin oferta (la bolsa guarda dos rondas); r2: el día de
//       tu paso en la oferta (la nota, o mañana de noche), la despedida de JS
//       también sin oferta y, con el largo en palabras, sin el conteo de
//       oraciones; r3: con Alta, «Abono parcial» o lo autorizado y la nota
//       «no quiere que pases», nada de la visita, «no le ofreces pasar ni le
//       dices que tendrías que ir» en «Además» y la revisión no la deja (de
//       fondo); con esa nota, con chip o sin él, nada le pide la visita (ni
//       de noche, ni en Detallado, ni con el sugerido)
//   D · la revisión: el obediente pasa; la visita en otra parte es de forma
//       (la relajada la deja); sin la oferta, no pasa; «algún abono» en la
//       oferta no es el parcial, fuera de ella sí; r3: con Alta y la nota «no
//       quiere que pases», ofrecer pasar es de fondo, también dicho de otro
//       modo («ir a su casa», «visitarlo»), y «que no deje que pase más
//       tiempo» no lo es
//   E · el arreglo (repararTextoAngel): con tres mensajes reales de la v467,
//       quita la visita de lo que pide y pone la oferta antes de la despedida
//   F · el banco de respaldo: su texto lleva la oferta antes de su despedida y
//       la rota; sus 60 sin la visita (PLANTILLAS_V477): solo se quitó la
//       visita
//   G · lo ya mandado (anterioresDesdeIA): sin la oferta («Ya se lo dijiste
//       igual» no la puede cambiar)
//   H · el interruptor: con CONVAU_CIERRE=apagado, A a G salen rojo; donde no
//       aplica (la nota dice cuándo pasas, el diálogo, la notificación) el
//       prompt es el mismo; el lector apagado no reconocía las órdenes; con
//       la v466 apagada (CONVAU_REQUERIDO=apagado), tampoco hay oferta (va
//       sobre ella); y con la historia de git (sin --sin-historia), apagado =
//       la v467 byte por byte
// y negativas que TIENEN que salir rojo.
//
// Uso: node herramientas/cierre-v477.mjs [--sin-historia]   (sale con 1 si algo falla)
// ─────────────────────────────────────────────────────────────────────
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';
// v510: el cobro al deudor lo escribe el prompt maestro (netlify/lib/prompt-maestro.mjs,
// con su paso: herramientas/prompt-maestro.mjs). Esto prueba el motor de la v509, que sigue
// escribiendo las demás formas y es el del interruptor apagado (los procesos hijos lo heredan).
process.env.CONVAU_MAESTRO = 'apagado';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(AQUI), '..');
const de = (raiz, r) => pathToFileURL(join(raiz, r)).href;

// ── Los datos ─────────────────────────────────────────────────────────
// Lunes 5 a viernes 9 de octubre de 2026 en Monterrey (UTC−6). Francisco paga
// los lunes; el jueves 8 a las 11:00 es lo de siempre.
const aLas = (fecha, hora) => Date.parse(fecha + 'T00:00:00-06:00') + Math.round(hora * 3600e3);
const DIAS = ['2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09'];
const JUE = '2026-10-08';
const TEL = '8345550068', CUENTA = '01-01-09300-1774740';
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', presion: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor', cifra: 'requerido',
               escena: 'visita', resultado: 'hoy', contexto: '', oferta: '', telContacto: '', lineas: '', montoManual: '1250', atraso: '', pagoSugerido: '' };
const cliente = (extra = {}) => ({ nombre: 'FRANCISCO JAVIER RAMIREZ LUNA', numCliente: CUENTA, cuotaSemanal: 625, numeroPagos: 52, pagosRealizados: 38, tipo: '',
                                    fechaInicio: '2026-01-05', calidadPagoManual: 'regular', telefono: TEL, diaPago: 'Lunes', ...extra });
const crudoDe = ({ cli = cliente(), hoja = {}, ahora = aLas(JUE, 11), memoria = {}, clave = '-KV477' } = {}) =>
  ({ v: 1, tipo: 'cobranza', cliente: cli, clave, hoja: { ...HOJA, ...hoja, ...(hoja.tono ? { presion: hoja.tono } : {}) },
     gestor: { nombre: 'Angel Ubaldo', zona: 'America/Monterrey', ahora }, memoria, compromisos: {}, build: 'cierre-v477' });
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
    E: await import(de(raiz, 'www/ia-entrada.js')),
    AP: await import(de(raiz, 'netlify/functions/armar-prompt.mjs')),
  };
}
async function soloPrompt(AP, crudo) {
  const r = await conReloj(crudo.gestor.ahora, () => AP.handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, solo_prompt: true }) }));
  return JSON.parse(r.body);
}

// ── La matriz (C y H): chips × situación × hora, y lo que la nota trae ──
// `oferta`: si lleva la oferta de pasar ('normal' con «algún abono», 'firme'
// sin él, null si no aplica).
const MATRIZ = [];
for (const tono of ['suave', 'media', 'alta']) for (const etapa of ['visita', 'seguimiento']) for (const hora of [11, 16, 20])
  MATRIZ.push({ id: `${etapa}/${tono}/${hora}`, hoja: { tono, etapa }, hora, oferta: tono === 'alta' ? 'firme' : 'normal', dia: hora === 20 ? 'mañana' : '' });
for (const ext of ['corto', 'detallado']) for (const tono of ['suave', 'media', 'alta'])
  MATRIZ.push({ id: `visita/${tono}/${ext}`, hoja: { tono, extension: ext }, hora: 11, oferta: tono === 'alta' ? 'firme' : 'normal' });
MATRIZ.push(
  { id: 'sugerido', hoja: { cifra: 'sugerido', pagoSugerido: '600' }, hora: 11, oferta: 'firme' },
  { id: 'pax', hoja: { oferta: 'Liquida con $3,500 en una sola exhibición' }, hora: 11, oferta: 'firme' },
  { id: 'plan', hoja: { solucion: 'plan' }, hora: 11, oferta: 'firme' },
  { id: 'abono', hoja: { solucion: 'abono' }, hora: 11, oferta: 'normal' },
  { id: 'telefono', hoja: { telContacto: '834 160 0611' }, hora: 11, oferta: 'normal' },
  { id: 'molesto', hoja: { contexto: 'se molesta cuando le escribo' }, hora: 11, oferta: 'normal' },
  { id: 'buen-cliente', hoja: { contexto: 'siempre cumple, es buen cliente' }, hora: 11, oferta: 'normal' },
  { id: 'promesa', hoja: { contexto: 'quedo de dar abono de 500 el lunes y no cumplio' }, hora: 11, oferta: 'normal' },
  { id: 'nota-viernes', hoja: { contexto: 'el viernes paso por su casa' }, hora: 11, oferta: 'normal', dia: 'el viernes' },
  { id: 'nota-tarde', hoja: { contexto: 'solo esta en la tarde' }, hora: 11, oferta: 'normal', dia: 'en la tarde' },
  { id: 'nota-horario', hoja: { contexto: 'trabaja de noche' }, hora: 11, oferta: 'normal' },
  { id: 'nota-cobra', hoja: { contexto: 'cobra los viernes, trabaja en el mercado' }, hora: 11, oferta: 'normal' },
  { id: 'nota-no-visita', hoja: { contexto: 'no quiere que pase a su domicilio' }, hora: 11, oferta: null },
  { id: 'nota-no-lo-visites', hoja: { contexto: 'no lo visites' }, hora: 11, oferta: null },
  { id: 'nota-no-visita-alta', hoja: { contexto: 'no quiere que pase a su domicilio', tono: 'alta' }, hora: 11, oferta: null },
  { id: 'nota-no-visita-abono', hoja: { contexto: 'no lo visites', solucion: 'abono' }, hora: 11, oferta: null },
  { id: 'nota-no-visita-pax', hoja: { contexto: 'no quiere que pase a su domicilio', oferta: 'Liquida con $3,500 en una sola exhibición' }, hora: 11, oferta: null },
  { id: 'nota-no-visita-noche', hoja: { contexto: 'no quiere que pase a su domicilio' }, hora: 20, oferta: null },
  { id: 'nota-no-visita-detallado', hoja: { contexto: 'no quiere que pase a su domicilio', extension: 'detallado' }, hora: 11, oferta: null },
  { id: 'nota-no-visita-sugerido', hoja: { contexto: 'no quiere que pase a su domicilio', cifra: 'sugerido', pagoSugerido: '600' }, hora: 11, oferta: null },
  { id: 'dialogo', hoja: { etapa: 'dialogo' }, hora: 11, oferta: null },
  { id: 'notificacion', hoja: { etapa: 'notificacion', atraso: '35' }, hora: 11, oferta: null },
);
const NO_APLICA = /^(?:dialogo|notificacion)$/;
// «No quiere que pase a su domicilio»: hasta la v467 todos sus ejemplos ofrecían
// pasar, ninguno quedaba y salía la v459; sin la visita en sus 60, salen sus
// ejemplos, sin oferta (la nota la prohíbe).

if (process.argv[2] === '--matriz') {
  process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'prueba-sin-red';
  const M = await cargar(process.argv[3]);
  for (const k of MATRIZ) {
    const j = await soloPrompt(M.AP, crudoDe({ hoja: k.hoja, ahora: aLas(JUE, k.hora) }));
    process.stdout.write(JSON.stringify({ id: k.id, sys: j.systemPrompt, user: j.userPrompt, gestor: j.gestor, palancas: j.palancas }) + '\n');
  }
  // Antes de salir, que llegue todo lo escrito: con la salida a una tubería (spawnSync, el CI), process.exit() corta lo que quedó en cola (como en las demás desde la v476).
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// La nota que niega tu visita dicha como orden, y las que se le parecen y no lo son.
const ORDENES_NO = ['no lo visites', 'no vayas a su casa', 'no pases a cobrarle', 'ya no pasar', 'no lo busques, el te marca'];
const PARECIDAS_NO = ['no pases hoy', 'no pasar de 300 el abono', 'no ir a juridico'];
if (process.argv[2] === '--lector') {
  // (H) Lo que lee el lector de la nota en este proceso: «no quiere que pases» o no.
  const P0 = await import(de(process.argv[3], 'netlify/lib/prompt-gestor.mjs'));
  for (const n of [...ORDENES_NO, ...PARECIDAS_NO]) process.stdout.write(JSON.stringify({ n, noVisita: P0.leerNotaGestor(n, { dia: 'jueves', hora: 11 }).cats.includes('noVisita') }) + '\n');
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// ── Lo común ──────────────────────────────────────────────────────────
const sinHistoria = process.argv.includes('--sin-historia');
// (H: A a G aunque el interruptor esté apagado, para que salgan rojo.)
const forzar = process.argv.includes('--forzar-reglas');
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'prueba-sin-red';
const { P, B, G, E, AP } = await cargar(RAIZ);
let comprobaciones = 0, problemas = 0;
const bien = m => { comprobaciones++; console.log('  ✓ ' + m); };
const mal = m => { comprobaciones++; problemas++; console.log('  ✗ ' + m); };
const ok = (cond, m, detalle) => cond ? bien(m) : mal(m + (detalle ? ' · ' + detalle : ''));
const negativa = (salioRojo, m, detalle) => ok(salioRojo, 'negativa: ' + m, detalle);
const ON = !!P.CIERRE_V477;
const reglas = ON || forzar;
if (!reglas) console.log('· CIERRE_V477 está apagado en este proceso (CONVAU_CIERRE=apagado o el interruptor en false): solo se prueba el interruptor (H).');

const OFERTAS = (P.OFERTAS_V477 || []).map(o => o.t), FIRMES = (P.FIRMES_V477 || []).map(o => o.t);
const DESPEDIDAS = Object.values(P.DESPEDIDAS_V477 || {}).flat().map(d => d.t);
const sinAc = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const seccion = (sys, nombre) => { const i = sys.indexOf('## ' + nombre); if (i < 0) return ''; const j = sys.indexOf('\n## ', i + 3); return sys.slice(i, j < 0 ? undefined : j); };
// La visita en un texto, fuera de lo que va tal cual (como la revisión).
const VISITA = /\bdomicilio\b|\b(?:paso|pasar[eé]?|acudir|acercarme)\s+personalmente\b|\b(?:paso|pasar[eé]?)\s+(?:hoy\s+|con\s+usted\s+|ma[ñn]ana\s+)?(?:a|por)\s+recibir/i;
const fuera = (t, ...lit) => lit.filter(Boolean).reduce((x, l) => x.split(l).join(' '), String(t || ''));
const palabras = x => String(x || '').split(/\s+/).filter(Boolean).length;

// Un mensaje que obedece el prompt: la entrada, su día de pago si lo pide, la
// cuenta y el monto, lo que pide (su pago, sin la visita), la firmeza de Alta,
// la oferta tal cual y la despedida; con oraciones neutras hasta el largo.
const RELLENO = ['Por aquí mismo me puede contestar cuando lo vea.', 'Con su respuesta dejo anotado lo que corresponde.', 'En cuanto me conteste lo reviso con calma.',
  'Así sé cómo organizar el resto de mi día.', 'Con eso su cuenta queda bien registrada.', 'Con eso tengo todo claro.'];
function obediente(sys, { conVisita = false, sinOferta = false } = {}) {
  const ent = (sys.match(/Empieza así, tal cual \(es [^)]*\): «([^»]+)»/) || [])[1] || 'Buenos días. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca.';
  const cuenta = (sys.match(/Su cuenta, con # y en negritas: \*([^*]+)\*/) || [])[1] || '';
  const monto = (sys.match(/Su atraso, en negritas: \*([^*]+)\*/) || [])[1] || '';
  const desp = (sys.match(/sin nada después: «([^»]+)»/) || [])[1] || 'Que tenga un excelente día.';
  const oferta = (sys.match(/Al final, antes de la despedida, tal cual: «([^»]+)»/) || [])[1] || '';
  const firme = (sys.match(/Que se note que tiene que quedar: «([^»]+)»/) || [])[1] || '';
  const consec = (sys.match(/La consecuencia real, en su propia oración y tal cual: «([^»]+)»/) || [])[1] || '';
  const fue = (sys.match(/\n- Su día de pago fue el (\S+): dilo/) || [])[1];
  const dp = /\n- Hoy es su día de pago \(/.test(sys) ? 'Hoy es su día de pago.' : fue ? `Su día de pago fue el ${fue}.` : '';
  const lg = (sys.match(/Largo: de (\d+) a (\d+) palabras/) || []).slice(1).map(Number);
  const o = [ent, dp, cuenta && monto ? `Su cuenta *${cuenta}* me aparece con *${monto}* de atraso.` : '',
             firme ? firme + '.' : '', consec,
             `Si ya pagó, mándeme su comprobante; si no, dígame si hoy puede realizar su pago${monto ? ` de *${monto}*` : ''}${conVisita ? ' y paso personalmente a su domicilio a recibirlo' : ''}.`].filter(Boolean);
  const fin = [sinOferta ? '' : oferta, desp].filter(Boolean).join(' ');
  let k = 0;
  while (lg.length === 2 && k < RELLENO.length && palabras(o.join(' ') + ' ' + fin) < lg[0] + 3) o.splice(o.length - 1, 0, RELLENO[k++]);
  return o.join(' ') + ' ' + fin;
}
const opcionesDe = (crudo, gestor) => {
  const { entrada } = E.desdeCrudoIA(crudo);
  const receta = AP.recetaDelTelefono(entrada);
  const extra = Array.isArray(gestor.cifrasExtra) ? gestor.cifrasExtra : [];
  return { ...receta.opciones, gestor, cifrasEsperadas: [...(receta.opciones.cifrasEsperadas || []), ...extra], ...(extra.length ? { permitirCifras: true } : {}),
           lineasEsperadas: 0, situacion: receta.opciones.situacion || (entrada.opciones || {}).etapa };
};
const criticos = gr => (gr.criticos || []).map(r => r.id + ': ' + String(r.detalle || '').slice(0, 220)).join(' | ');

// ── A · el cierre que escoge JS ───────────────────────────────────────
if (reglas) {
  console.log('\nA · el cierre que escoge JS (elegirCierreV477)');
  ok(OFERTAS.length === 5 && OFERTAS[0] === 'Si requiere o está en su disponibilidad dar algún abono, puedo pasar a su domicilio si lo necesita.'
     && OFERTAS.every(t => /algún abono|un abono/.test(t)) && FIRMES.length === 3 && FIRMES.every(t => !/abono/.test(t)),
    'sus cinco ofertas (la primera, la suya del 11-oct, tal cual) llevan el abono; las tres firmes, no', OFERTAS.concat(FIRMES).join(' | '));
  ok([...OFERTAS, ...FIRMES].every(t => /^(?:Si |Dependiendo |De acuerdo )/.test(t) && /\bpuedo\b/.test(t) && !/personalmente|\bhoy\b/.test(t)),
    'todas ofrecen con condición («Si…», «Dependiendo de…», «De acuerdo con…» y «puedo»), sin «personalmente» ni «hoy»');
  // Cinco días seguidos al mismo cliente, con la palanca que deja cada uno.
  let usadas = null;
  const cinco = DIAS.map(fecha => { const c = P.elegirCierreV477({ franja: 'manana', semilla: CUENTA, fecha, tipo: 'primer', usadas }); usadas = P.leerPalancaCierreV477(c.palanca); return c; });
  ok(new Set(cinco.map(c => c.o)).size === 5, `cinco días seguidos al mismo cliente: cinco ofertas distintas (${cinco.map(c => c.o).join(' ')})`);
  ok(cinco.every((c, i) => !i || c.d !== cinco[i - 1].d), `la despedida no repite la del mensaje anterior (${cinco.map(c => c.d).join(' ')})`);
  const sexto = P.elegirCierreV477({ franja: 'manana', semilla: CUENTA, fecha: '2026-10-12', tipo: 'primer', usadas });
  ok(!usadas.o.slice(-4).includes(sexto.o) && sexto.o === cinco[0].o, `el sexto: la que no sale en los últimos cuatro (${sexto.o})`, usadas.o.join('.'));
  // Sin palanca (los de antes de la v477, o el banco), por el texto de sus últimos mensajes.
  const previo = `Buenas tardes. Le escribo por su cuenta. ${OFERTAS[1]} Que tenga una excelente tarde.`;
  const conTexto = Array.from({ length: 6 }, (_, i) => P.elegirCierreV477({ franja: 'tarde', semilla: 'cli' + i, fecha: JUE, tipo: 'primer', anteriores: [previo] }));
  ok(conTexto.every(c => c.oferta !== OFERTAS[1] && c.despedida !== 'Que tenga una excelente tarde.'), 'sin palanca, no repite la oferta ni la despedida del texto de su último mensaje (6 clientes)');
  const firmes = Array.from({ length: 6 }, (_, i) => P.elegirCierreV477({ firme: true, franja: 'noche', semilla: 'f' + i, fecha: JUE }));
  ok(firmes.every(c => FIRMES.includes(c.oferta) && /noche/.test(c.despedida)), 'firme: de las tres sin «algún abono»; de noche, la despedida de la noche');
  const otraVez = P.elegirCierreV477({ franja: 'manana', semilla: CUENTA, fecha: DIAS[0], tipo: 'primer' });
  ok(otraVez.oferta === cinco[0].oferta && otraVez.despedida === cinco[0].despedida, 'los mismos datos dan el mismo cierre (determinista)');
  // r2 · Sin oferta, la despedida igual rota y las ofertas que ya salieron siguen en la palanca.
  const so = P.elegirCierreV477({ franja: 'manana', semilla: 'x', fecha: '8/10/2026', tipo: 'primer', usadas: { o: ['disp', 'tiene'], d: 'buen' }, sinOferta: true });
  ok(so.oferta === '' && so.despedida && so.d !== 'buen' && so.palanca === 'disp.tiene|' + so.d, 'sin oferta: la despedida rota (no la de su último) y las ofertas que ya salieron siguen en la palanca', JSON.stringify(so));
  const od = P.ofertaConDiaV477(OFERTAS[0], 'el viernes');
  ok(od === 'Si requiere o está en su disponibilidad dar algún abono, el viernes puedo pasar a su domicilio si lo necesita.' && P.ofertaConDiaV477(OFERTAS[0], '') === OFERTAS[0],
    'el día de tu paso va delante de «puedo» («…, el viernes puedo pasar a su domicilio si lo necesita.»); sin día, tal cual', od);
  const clientes = Array.from({ length: 30 }, (_, i) => P.elegirCierreV477({ franja: 'manana', semilla: '01-01-09300-' + (1774740 + i), fecha: JUE, tipo: 'primer' }).o);
  ok(new Set(clientes).size === 5 && Math.max(...[...new Set(clientes)].map(o => clientes.filter(x => x === o).length)) <= 12,
    `30 clientes el mismo día: salen las cinco, ninguna en más de 12 (${[...new Set(clientes)].map(o => o + '×' + clientes.filter(x => x === o).length).join(' ')})`);
  const recDesp = P.elegirCierreV477({ franja: 'manana', semilla: 'x', fecha: JUE, recientes: ['que tenga buen dia'] });
  ok(P.normCierreV477(recDesp.despedida) !== 'que tenga buen dia', 'la despedida tampoco repite la del último mensaje a cualquier cliente (la memoria de variedad)', recDesp.despedida);
}

// ── B · cuándo va ─────────────────────────────────────────────────────
if (reglas) {
  console.log('\nB · cuándo va la oferta (cierreDelCasoV477)');
  // El caso como le llega al selector de ejemplos (con la lectura de la nota y el chip).
  const caso = hoja => {
    const crudo = crudoDe({ hoja }), { entrada } = E.desdeCrudoIA(crudo);
    let cc = null;
    P.armarGestorIA(entrada, { ahora: new Date(aLas(JUE, 11)), presionChip: crudo.hoja.tono, ejemplos: c => { cc = c; return null; } });
    return cc;
  };
  const c0 = caso({}), cA = caso({ tono: 'alta' }), cS = caso({ cifra: 'sugerido', pagoSugerido: '600' }), cNA = caso({ tono: 'alta', etapa: 'seguimiento' });
  ok(P.cierreDelCasoV477(c0).aplica && !P.cierreDelCasoV477(c0).firme, 'lo de siempre (Media, sin nota): con oferta, de las que llevan el abono');
  ok(P.cierreDelCasoV477(cA).firme && P.cierreDelCasoV477(cS).firme, 'Alta y el pago sugerido: firme');
  ok(cNA && cNA.presion !== 'alta' && P.cierreDelCasoV477(cNA).firme, 'Alta en «No sé si ya pagó» (la situación la encaja a Media; manda el chip que tocó): firme');
  const conNota = n => P.cierreDelCasoV477(caso({ contexto: n }));
  for (const [n, dia] of [['el viernes paso por su casa', 'el viernes'], ['solo esta en la tarde', 'en la tarde']])
    ok(conNota(n).aplica && conNota(n).dia === dia, `r2 · la nota dice cuándo pasas («${n}»): con oferta, con ese día («${dia}»)`, JSON.stringify(conNota(n)));
  for (const n of ['siempre cumple, es buen cliente', 'quedo de dar abono de 500 el lunes y no cumplio', 'trabaja de noche', 'cobra los viernes, trabaja en el mercado'])
    ok(conNota(n).aplica, `«${n}» (su lector agrega «que te diga a qué hora…»): con oferta`, conNota(n).porque);
  ok(P.BUSCA_OFRECE_V477.test('Que hoy dé su abono. Sin presionar y sin preguntarle directo: le ofreces pasar a su domicilio.') && !P.BUSCA_OFRECE_V477.test('Que te diga qué día pasas a su domicilio por su abono.'),
    'la frase de siempre de los lectores se reconoce; «qué día pasas a su domicilio» (tu paso es lo que busca), no');
  // La nota que niega tu visita también como orden: sin oferta (la oferta va en
  // cada mensaje y el código la pone si falta; la nota manda).
  const conOrden = ORDENES_NO.filter(n => conNota(n).aplica || !(caso({ contexto: n }).lectura.cats || []).includes('noVisita'));
  ok(!conOrden.length, `la nota que niega tu visita como orden (${ORDENES_NO.map(n => '«' + n + '»').join(', ')}): «no quiere que pases», sin oferta`, conOrden.join(' · '));
  // r3 · Con Alta, «Abono parcial» o lo autorizado, la nota que dice que no quiere que pases también manda.
  const chipsQueMandaban = [{ tono: 'alta' }, { solucion: 'abono' }, { oferta: 'Liquida con $3,500 en una sola exhibición' }];
  const conChip = chipsQueMandaban.filter(h => P.cierreDelCasoV477(caso({ contexto: 'no quiere que pase a su domicilio', ...h })).aplica);
  ok(!conChip.length, 'r3 · «no quiere que pase a su domicilio» con Alta, «Abono parcial» o lo autorizado: sin oferta (la nota manda, ya no el chip)', JSON.stringify(conChip));
  const parecidas = PARECIDAS_NO.filter(n => (caso({ contexto: n }).lectura.cats || []).includes('noVisita'));
  ok(!parecidas.length, '«no pases hoy» (es cuándo), «no pasar de 300 el abono» y «no ir a jurídico»: no son eso', parecidas.join(' · '));
}

// ── C · el prompt ─────────────────────────────────────────────────────
const filas = [];
if (reglas) {
  console.log('\nC · el prompt, por el servidor, en la matriz de chips');
  for (const k of MATRIZ) filas.push({ k, j: await soloPrompt(AP, crudoDe({ hoja: k.hoja, ahora: aLas(JUE, k.hora) })) });
  const con = filas.filter(f => f.k.oferta), sin = filas.filter(f => !f.k.oferta);
  const lleva = f => !!(f.j.gestor && f.j.gestor.cierreAngel && f.j.gestor.cierreAngel.oferta);
  ok(con.every(lleva) && sin.every(f => !lleva(f)), `la oferta va en los ${con.length} casos que la llevan y en ninguno de los ${sin.length} que no (la nota dice que no quiere que pases; el diálogo; la notificación)`,
     [...con.filter(f => !lleva(f)), ...sin.filter(lleva)].map(f => f.k.id).join(' '));
  const malos = { busca: [], alta: [], tal: [], formato: [], ej: [], orden: [], palanca: [], conjunto: [], literal: [] };
  for (const { k, j } of con.filter(lleva)) {
    const sys = j.systemPrompt, ci = j.gestor.cierreAngel;
    if (/domicilio/.test(seccion(sys, 'Qué buscas'))) malos.busca.push(k.id);
    if (/(?:Hoy|Mañana) paso a su domicilio|y tú pasas a recibirlo|a qué hora (?:\(o qué día\) )?le encuentras|le ofreces pasar a su domicilio/.test(sys)) malos.alta.push(k.id);
    if (!sys.includes(`Al final, antes de la despedida, tal cual: «${ci.oferta}»`) || !seccion(sys, 'Además, en este mensaje').includes(ci.oferta)) malos.tal.push(k.id);
    if (!sys.includes(`sin nada después: «${ci.despedida}»`)) malos.formato.push(k.id);
    if ((j.gestor.textosEjemplo || []).some(t => VISITA.test(fuera(t)))) malos.ej.push(k.id);
    if (j.gestor.ordenAngel === 'paso') malos.orden.push(k.id);
    if (!(j.palancas || []).some(p => p.startsWith(P.PALANCA_CIERRE_V477))) malos.palanca.push(k.id);
    if ((k.oferta === 'firme' ? FIRMES : OFERTAS).map(t => P.ofertaConDiaV477(t, k.dia || '')).indexOf(ci.oferta) < 0) malos.conjunto.push(k.id + ' (' + ci.oferta.slice(0, 40) + ')');
    if (!(j.gestor.literales || []).includes(ci.oferta)) malos.literal.push(k.id);
  }
  ok(!malos.busca.length, '«Qué buscas» ya no pide pasar a su domicilio', malos.busca.join(' '));
  ok(!malos.alta.length, 'ni «Hoy paso a su domicilio» (Alta), ni «y tú pasas a recibirlo» (Suave), ni «a qué hora le encuentras» (Detallado), ni «le ofreces pasar»', malos.alta.join(' '));
  ok(!malos.tal.length, 'la oferta va tal cual en «Además» («Al final, antes de la despedida, tal cual: «…»»)', malos.tal.join(' '));
  ok(!malos.literal.length, 'y en lo que va tal cual (la revisión la exige)', malos.literal.join(' '));
  ok(!malos.formato.length, 'el Formato da la despedida que escogió JS', malos.formato.join(' '));
  ok(!malos.ej.length, 'sus ejemplos que ve el modelo no traen la visita', malos.ej.join(' '));
  ok(!malos.orden.length, 'el orden nunca empieza por tu paso («paso»)', malos.orden.join(' '));
  ok(!malos.palanca.length, `la palanca '${P.PALANCA_CIERRE_V477}' viaja con las de los ejemplos`, malos.palanca.join(' '));
  ok(!malos.conjunto.length, 'Alta, el sugerido, lo autorizado y la alternativa: firmes; lo demás, con el abono', malos.conjunto.join(' '));
  const cfg = filas.find(f => f.k.id === 'visita/alta/11').j.systemPrompt;
  ok(/Presión alta: lo que pides es que hoy quede su pago de \*\$1,250\*\. Si ya pagó/.test(cfg), 'Alta: «lo que pides es que hoy quede su pago de *$1,250*.», sin la visita');
  const hc = filas.find(f => f.k.id === 'nota-cobra').j.systemPrompt;
  ok(/Que te diga qué día o a qué hora le queda mejor\./.test(hc) && !/le encuentras/.test(hc),
    '«cobra los viernes»: se queda «que te diga qué día o a qué hora le queda mejor», sin la visita (va en la oferta)');
  // r2 · La nota que dice cuándo pasas y la noche: la oferta con ese día; lo que pide, sin la visita.
  const conDia = ['nota-viernes', 'nota-tarde', 'visita/media/20', 'seguimiento/alta/20'].map(id => filas.find(f => f.k.id === id));
  ok(conDia.every(f => f.j.gestor.cierreAngel && f.j.gestor.cierreAngel.oferta.includes(f.k.dia + ' puedo pasar a su domicilio') && !/domicilio/.test(seccion(f.j.systemPrompt, 'Qué buscas'))),
    'r2 · la nota que dice cuándo pasas y la noche: la oferta con ese día («…, el viernes / en la tarde / mañana puedo pasar a su domicilio…») y lo que pide sin la visita',
    conDia.map(f => f.k.id + ': ' + (f.j.gestor.cierreAngel || {}).oferta).join(' | '));
  // r2 · Sin oferta, la despedida de JS también (el Formato y la revisión).
  const sinOf = ['nota-no-visita', 'nota-no-lo-visites'].map(id => filas.find(f => f.k.id === id).j);
  ok(sinOf.every(j => j.gestor.cierreAngel && !j.gestor.cierreAngel.oferta && DESPEDIDAS.includes(j.gestor.cierreAngel.despedida)
                      && j.systemPrompt.includes(`sin nada después: «${j.gestor.cierreAngel.despedida}»`) && (j.palancas || []).some(x => x.startsWith(P.PALANCA_CIERRE_V477))),
    'r2 · sin oferta («no quiere que pases»), la despedida de JS también: en el Formato, en la revisión y en la palanca', sinOf.map(j => JSON.stringify(j.gestor.cierreAngel)).join(' | '));
  // r3 · La nota que dice que no quiere que pases, con el chip que antes mandaba: sin oferta, sin la
  // visita en lo que pides (ni en Alta) y la revisión no deja ofrecer pasar (de fondo).
  const sinPasar = ['nota-no-visita-alta', 'nota-no-visita-abono', 'nota-no-visita-pax'].map(id => filas.find(f => f.k.id === id));
  // En lugar de la oferta va LINEA_NO_PASAR (con lo autorizado, sin ella, el modelo la usaba para presionar).
  // Fuera de eso, de sus ejemplos y de la nota misma («no quiere que pase a su domicilio», citada tal cual), nada de la visita.
  // (De la sección de sus ejemplos se quitan solo ellos: lo que sigue, «Escribe uno NUEVO…», se queda.)
  const LINEA_NO_PASAR = 'Tu nota dice que no quiere que pases a su domicilio: no le ofreces pasar ni le dices que tendrías que ir.';
  const fueraEj = sys => sys.replace(/## Así se les escribe a otros clientes[\s\S]*?(?=\nEscribe uno NUEVO|\n## )/, '').replace(/<NOTA_DEL_GESTOR>[\s\S]*?<\/NOTA_DEL_GESTOR>/g, '').split(LINEA_NO_PASAR).join('');
  const malPasar = sinPasar.filter(f => (f.j.gestor.cierreAngel && f.j.gestor.cierreAngel.oferta) || /domicilio|pasas a recibirlo|paso a su/i.test(fueraEj(f.j.systemPrompt))
    || !seccion(f.j.systemPrompt, 'Además, en este mensaje').includes(LINEA_NO_PASAR)
    || !(f.j.gestor.prohibir || []).some(x => /no quiere que pases/.test(x.txt || '') && !x.forma)).map(f => f.k.id);
  ok(!malPasar.length, 'r3 · con Alta, «Abono parcial» o lo autorizado y la nota «no quiere que pases»: sin oferta, sin la visita en el prompt, «no le ofreces pasar ni le dices que tendrías que ir» y la revisión no la deja (de fondo)', malPasar.join(' '));
  const dobles = ['nota-no-visita', 'nota-no-lo-visites'].filter(id => filas.find(f => f.k.id === id).j.systemPrompt.includes(LINEA_NO_PASAR));
  ok(!dobles.length, 'r3 · sin chip, esa línea no va: ya va la del lector («No le pones hora ni le ofreces pasar a su domicilio»)', dobles.join(' '));
  // Con la nota, con chip o sin él, nada en el prompt le pide la visita. En la r2 quedaban tres:
  // de noche («si le dices que pasas a su domicilio, que sea mañana»), Detallado («a qué hora le
  // encuentras») y el sugerido («Qué buscas»: «· pasar a su domicilio a recibirlo»).
  const PIDE_PASAR = /pasas a su domicilio|paso a su domicilio|pasar a su domicilio a recibirlo|pasas a recibirlo|le encuentras/i;
  const conNotaNo = filas.filter(f => /^nota-no-/.test(f.k.id));
  const pidePasar = conNotaNo.filter(f => PIDE_PASAR.test(fueraEj(f.j.systemPrompt))).map(f => `${f.k.id}: «${fueraEj(f.j.systemPrompt).match(PIDE_PASAR)[0]}»`);
  ok(!pidePasar.length, `r3 · con «no quiere que pases», nada del prompt le pide la visita (${conNotaNo.length} casos: sin chip y con chip, de noche, en Detallado y con el sugerido)`, pidePasar.join(' · '));
  // r2 · Con el largo en palabras (el tono), sin el conteo de oraciones: contaba la entrada y la oferta.
  const conLibres = filas.filter(f => f.j.gestor && f.j.gestor.forma === 'angel' && f.j.gestor.libres).map(f => f.k.id);
  ok(!conLibres.length, 'r2 · con el largo en palabras, la revisión ya no cuenta oraciones (en Corto avisaba siempre: la entrada son dos)', conLibres.join(' '));
  const nv = filas.find(f => f.k.id === 'nota-no-visita').j;
  ok(nv.gestor && nv.gestor.forma === 'angel' && !(nv.gestor.cierreAngel && nv.gestor.cierreAngel.oferta) && !/Al final, antes de la despedida/.test(nv.systemPrompt) && (nv.gestor.textosEjemplo || []).every(t => !/domicilio/.test(t)),
    '«no quiere que pase a su domicilio»: ahora con sus ejemplos (ya no traen la visita), sin oferta; en la v467 era la v459', nv.gestor && nv.gestor.forma);
  const nl = filas.find(f => f.k.id === 'nota-no-lo-visites').j;
  ok(nl.gestor && !(nl.gestor.cierreAngel && nl.gestor.cierreAngel.oferta) && !/Al final, antes de la despedida/.test(nl.systemPrompt) && (nl.gestor.prohibir || []).some(x => /no quiere que pases a su domicilio/.test(x.txt || '')),
    '«no lo visites»: sin oferta, y la revisión no deja ofrecer pasar');
  // La marca de las ofertas que ya salieron se arrastra en los mensajes sin
  // oferta (la bolsa de palancas guarda dos rondas); con oferta, sigue la cadena.
  const memCi = { 'iaPalancas:-KV477': JSON.stringify([['angel-ej:p24.p19.p04.@hrykc', P.PALANCA_CIERRE_V477 + 'disp.tiene|buen']]) };
  const ciDe = j => (j.palancas || []).filter(x => typeof x === 'string' && x.startsWith(P.PALANCA_CIERRE_V477));
  const sinOfM = await soloPrompt(AP, crudoDe({ hoja: { contexto: 'no lo visites' }, memoria: memCi, ahora: aLas(JUE, 11) }));
  const sigueSin = P.leerPalancaCierreV477((ciDe(sinOfM)[0] || '').slice(P.PALANCA_CIERRE_V477.length));
  ok(ciDe(sinOfM).length === 1 && sigueSin.o.join('.') === 'disp.tiene' && sigueSin.d && sigueSin.d !== 'buen',
    'sin oferta («no lo visites»), las ofertas que ya salieron siguen en la marca, con la despedida nueva', JSON.stringify(sinOfM.palancas));
  const otraForma = await soloPrompt(AP, crudoDe({ hoja: { etapa: 'notificacion', atraso: '35' }, memoria: memCi, ahora: aLas(JUE, 11) }));
  ok(ciDe(otraForma).join() === P.PALANCA_CIERRE_V477 + 'disp.tiene|buen', 'en otra forma (la notificación), la marca de las que ya salieron se arrastra', JSON.stringify(otraForma.palancas));
  const conOf = await soloPrompt(AP, crudoDe({ memoria: memCi, ahora: aLas(JUE, 11) }));
  const sigue = P.leerPalancaCierreV477((ciDe(conOf)[0] || '').slice(P.PALANCA_CIERRE_V477.length));
  ok(ciDe(conOf).length === 1 && sigue.o.length === 3 && sigue.o[0] === 'disp' && sigue.o[1] === 'tiene' && !['disp', 'tiene'].includes(sigue.o[2]) && sigue.d !== 'buen',
    'con oferta, la marca sigue la cadena: ni las dos que ya salieron ni la misma despedida', JSON.stringify(conOf.palancas));
}

// ── D · la revisión ───────────────────────────────────────────────────
if (reglas) {
  console.log('\nD · la revisión');
  const crudo = crudoDe({});
  const j = await soloPrompt(AP, crudo);
  const g = j.gestor || {}, opc = opcionesDe(crudo, g), rel = { ...opc, gestor: P.relajarGestorAngel(g) };
  const t0 = obediente(j.systemPrompt);
  const gr0 = G.validarSalidaIA(t0, opc);
  ok(gr0.ok, 'el obediente (lo que pide termina en su pago, la oferta tal cual y la despedida) pasa', criticos(gr0) + ' · ' + t0);
  const tV = obediente(j.systemPrompt, { conVisita: true });
  const grV = G.validarSalidaIA(tV, opc);
  ok(!grV.ok && /la visita va una sola vez/.test(criticos(grV)) && G.validarSalidaIA(tV, rel).ok,
    '«y paso personalmente a su domicilio a recibirlo» además de la oferta: no pasa («la visita va una sola vez…») y es de forma (la relajada lo deja)', criticos(grV));
  const tS = obediente(j.systemPrompt, { sinOferta: true });
  const grS = G.validarSalidaIA(tS, opc);
  ok(!grS.ok && /Esto va tal cual/.test(criticos(grS)), 'sin la oferta: no pasa («Esto va tal cual…»)', criticos(grS));
  ok(g.cierreAngel && /algún abono/.test(g.cierreAngel.oferta) ? !/su pago completo/.test(criticos(gr0)) : true, '«algún abono» dentro de la oferta no es el parcial');
  const tP = t0.replace(/(Si ya pagó)/, 'Si no, con algún abono me ayuda. $1');
  const grP = G.validarSalidaIA(tP, opc);
  negativa(!grP.ok && /su pago completo/.test(criticos(grP)) && !G.validarSalidaIA(tP, rel).ok, '«con algún abono me ayuda» fuera de la oferta sigue siendo el parcial (de fondo)', criticos(grP));
  // Alta, con su firmeza y la oferta firme.
  const crA = crudoDe({ hoja: { tono: 'alta' } }), jA = await soloPrompt(AP, crA);
  const grA = G.validarSalidaIA(obediente(jA.systemPrompt), opcionesDe(crA, jA.gestor));
  ok(grA.ok, 'Alta: el obediente (con «Necesito que…» y la oferta firme) pasa', criticos(grA));
  // De noche: la oferta no dice «hoy»; «hoy» en lo tuyo, sí se marca.
  const crN = crudoDe({ ahora: aLas(JUE, 20) }), jN = await soloPrompt(AP, crN);
  const tN = obediente(jN.systemPrompt).replace(/dígame si hoy puede/, 'dígame si puede');
  ok(G.validarSalidaIA(tN, opcionesDe(crN, jN.gestor)).ok, 'de noche, el obediente (sin «hoy») con la oferta pasa', criticos(G.validarSalidaIA(tN, opcionesDe(crN, jN.gestor))));
  // r3 · Alta con «no quiere que pase a su domicilio»: el obediente (sin oferta) pasa; con la visita, no, y es de fondo.
  const crAN = crudoDe({ hoja: { tono: 'alta', contexto: 'no quiere que pase a su domicilio' } }), jAN = await soloPrompt(AP, crAN);
  const opcAN = opcionesDe(crAN, jAN.gestor), tAN = obediente(jAN.systemPrompt);
  const grAN = G.validarSalidaIA(tAN, opcAN), tANv = obediente(jAN.systemPrompt, { conVisita: true });
  ok(grAN.ok && !/domicilio/.test(tAN), 'r3 · Alta con «no quiere que pase a su domicilio»: el obediente, sin oferta, pasa', criticos(grAN) + ' · ' + tAN);
  ok(!G.validarSalidaIA(tANv, opcAN).ok && !G.validarSalidaIA(tANv, { ...opcAN, gestor: P.relajarGestorAngel(jAN.gestor) }).ok,
    'r3 · y con «paso personalmente a su domicilio» no pasa, tampoco relajada (es de fondo)', criticos(G.validarSalidaIA(tANv, opcAN)));
  // Ni dicha de otro modo (lo que el lector atrapa sin chip); «que no deje que pase más tiempo» no es tu paso.
  const despAN = jAN.gestor.cierreAngel.despedida, conFr = fr => tAN.replace(despAN, fr + ' ' + despAN), relAN = { ...opcAN, gestor: P.relajarGestorAngel(jAN.gestor) };
  const otrasV = ['Dígame hoy mismo, para que no tenga que ir a su casa.', 'Así ya no tengo que visitarlo.'].filter(fr => G.validarSalidaIA(conFr(fr), relAN).ok);
  ok(!otrasV.length, 'r3 · ni dicho de otro modo («…que no tenga que ir a su casa», «…no tengo que visitarlo»): de fondo', otrasV.join(' · '));
  const paseAN = G.validarSalidaIA(conFr('Le pido que no deje que pase más tiempo.'), relAN);
  ok(paseAN.ok, 'r3 · «que no deje que pase más tiempo» sí pasa (no es tu paso)', criticos(paseAN));
  // r2 · La nota que dice cuándo pasas: el obediente (su pago el viernes y la oferta con el viernes) pasa.
  const crV = crudoDe({ hoja: { contexto: 'el viernes paso por su casa' } }), jV = await soloPrompt(AP, crV);
  const tVi = obediente(jV.systemPrompt).replace(/dígame si hoy puede/, 'dígame si el viernes puede');
  const grVi = G.validarSalidaIA(tVi, opcionesDe(crV, jV.gestor));
  ok(grVi.ok, 'r2 · con «el viernes paso por su casa», el obediente (su pago el viernes y la oferta con el viernes) pasa', criticos(grVi) + ' · ' + tVi);
}

// ── E · el arreglo ────────────────────────────────────────────────────
if (reglas) {
  console.log('\nE · el arreglo (repararTextoAngel)');
  // Tres mensajes reales de la v467 (la ronda 1, 11-oct, Media, Alta y Suave).
  const REALES = [
    'Buenos días, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Le escribo porque hoy es su día de pago de la cuenta *#01-01-09300-1774740*, donde todavía me aparece un atraso de *$1,250*. Si ya realizó su pago, envíeme el comprobante; si todavía no, dígame si hoy puede quedar al corriente con su pago de *$1,250* para pasar a su domicilio a recibirlo. Que tenga un excelente día.',
    'Buenos días, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Como hoy es su día de pago, me estoy comunicando para darle seguimiento a la cuenta *#01-01-09300-1774740*, en la que en este momento me aparece un atraso de *$1,250*. Necesito que hoy quede cubierto su pago. Si ya realizó su movimiento, envíeme el comprobante para revisarlo; si todavía no, dígame y hoy paso directamente a su domicilio a recibirlo. Que tenga un excelente día.',
    'Buenos días, señor Francisco. Mi nombre es Angel Ubaldo, soy gestor de cobranza de Banco Azteca. ¿Cómo ha amanecido? Me puse a revisar la cuenta *#01-01-09300-1774740* y noté que su día de pago fue el lunes, pero todavía me aparece pendiente. Si ya hizo su abono, compártame la captura del comprobante para verificarlo; y si todavía no le ha sido posible, coménteme si hoy puede efectuar su pago para acudir personalmente a su domicilio a recibirlo y dejar el caso al corriente. Que tenga un excelente día.',
  ];
  const ci = { oferta: OFERTAS[0], despedida: '¡Que tenga buen día!' };
  const g = { franjaAngel: 'manana', literales: [ci.oferta], nombresCliente: ['Francisco'], cierreAngel: ci };
  const rs = REALES.map(t => P.repararTextoAngel(t, g));
  ok(rs.every(r => r.texto.split(ci.oferta).length === 2 && !VISITA.test(fuera(r.texto, ci.oferta))),
    'los tres mensajes reales de la v467: la oferta una vez y la visita fuera de lo que pide', rs.map(r => r.texto).join(' ‖ '));
  ok(rs.every(r => new RegExp(ci.oferta.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' Que tenga un excelente día\\.$').test(r.texto)),
    'la oferta, justo antes de su despedida (la del modelo se queda)');
  ok(rs.every(r => r.cambios.some(c => /la visita fuera/.test(c)) && r.cambios.some(c => /la oferta de pasar/.test(c))), 'y el diagnóstico dice qué se cambió');
  const sinDesp = P.repararTextoAngel('Buenos días, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Si no, dígame si hoy puede realizar su pago de *$1,250*.', g);
  ok(sinDesp.texto.endsWith(ci.oferta + ' ' + ci.despedida), 'sin despedida: la oferta y la despedida que escogió JS («¡Que tenga buen día!»)', sinDesp.texto);
  const noToca = P.repararTextoAngel(`Buenos días. Si no, dígame si hoy puede realizar su pago de *$1,250*. ${ci.oferta} Que tenga un excelente día.`, g);
  ok(!noToca.cambios.length, 'el que ya viene bien, no se toca', noToca.cambios.join(' · '));
  // La oferta dicha con otras palabras: la oración entera sale y queda la tal cual (una sola).
  const parecidas = ['Si tiene la disponibilidad de dar algún abono, con gusto paso a su domicilio a recibirlo.', 'Dependiendo de lo que me diga, paso a su domicilio a recibirlo.', 'Con gusto paso a recibirlo.'];
  const rp = parecidas.map(o => P.repararTextoAngel(`Buenos días, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Si no, dígame si hoy puede realizar su pago de *$1,250*. ${o} Que tenga un excelente día.`, g).texto);
  ok(rp.every(t => t.split(ci.oferta).length === 2 && !VISITA.test(fuera(t, ci.oferta)) && !/abono\.\s/.test(fuera(t, ci.oferta))),
    'la oferta dicha con otras palabras («…, con gusto paso a su domicilio…»): sale entera y queda la tal cual, una sola, sin pedazos sueltos', rp.join(' ‖ '));
  negativa(P.sinVisitaV477(`Si no, dígame si hoy puede realizar su pago. ${parecidas[0]}`).includes('Si tiene la disponibilidad de dar algún abono.'),
    'cortándole solo la cola (sinVisitaV477, la de sus 60), quedaba «Si tiene la disponibilidad de dar algún abono.» suelto');
  // r2 · Sin oferta: la despedida de JS (si falta o es de otra hora) y ninguna oferta.
  const gS = { franjaAngel: 'manana', literales: [], nombresCliente: ['Francisco'], cierreAngel: { oferta: '', despedida: '¡Que tenga buen día!' } };
  const rS = ['Buenos días. Si no, dígame si hoy puede realizar su pago de *$1,250*.', 'Buenos días. Si no, dígame si hoy puede realizar su pago de *$1,250*. Que tenga una excelente tarde.']
    .map(t => P.repararTextoAngel(t, gS).texto);
  ok(rS.every(t => t.endsWith('*$1,250*. ¡Que tenga buen día!') && !OFERTAS.concat(FIRMES).some(o => t.includes(o))),
    'r2 · sin oferta: la despedida que escogió JS (si falta o es de otra hora) y ninguna oferta', rS.join(' ‖ '));
  const conDato = 'Buenos días. Si no, confírmeme si hoy me recibe para pasar a su domicilio a recibir su pago de *$1,250*. Que tenga un excelente día.';
  ok(P.repararTextoAngel(conDato, g).texto.includes('*$1,250*'), 'la visita que trae el monto no se corta (el monto es de fondo: mejor otra vuelta que perderlo)');
}

// ── F · el banco de respaldo y sus 60 ─────────────────────────────────
if (reglas) {
  console.log('\nF · el banco de respaldo y sus 60 sin la visita');
  const V466 = B.PLANTILLAS_V466 || [], V477 = B.PLANTILLAS_V477 || [];
  ok(V477.length === 60 && V477.every((p, i) => p.id === V466[i].id && p.tipo === V466[i].tipo && p.ej === V466[i].ej) && B.PLANTILLAS === V477,
    'PLANTILLAS_V477: los mismos 60 (id, tipo y cliente de ejemplo), y son los que salen');
  const conVisita = V477.filter(p => VISITA.test(p.t) || /\b(?:paso|pasar)\s+(?:con\s+usted\s+)?a\s+recibir/.test(p.t));
  ok(!conVisita.length, 'ninguno de los 60 trae la visita', conVisita.map(p => p.id).join(' '));
  // Solo se quitó: lo que sobra de la v466 son palabras de la visita (y las
  // cuatro que preguntaban a qué hora pasa o si pasa, reescritas).
  const VISITA_PAL = new Set('y para porque con gusto paso pasar personalmente a su el domicilio recibirlo recibirlos recibir por pago puedo podria organizarme dependiendo de lo que me confirme saber si que yo pueda asi se usted veo hora todavia alcanzo el atiendo pendiente directamente atenderlo dejar atendido dejamos eso esa manera necesito debo como'.split(' '));
  const REESCRITAS = new Set(['p10', 'p13', 'p24', 's10', 's17']);
  const raros = [];
  for (let i = 0; i < 60; i++) {
    const limpio = w => sinAc(w).replace(/[^a-zñ]/g, '');
    const a = V466[i].t.split(/\s+/).map(limpio).filter(Boolean), b = V477[i].t.split(/\s+/).map(limpio).filter(Boolean);
    const cuenta = l => l.reduce((m, w) => m.set(w, (m.get(w) || 0) + 1), new Map());
    const ca = cuenta(a), cb = cuenta(b);
    const sobra = [], falta = [];
    for (const [w, n] of ca) { const d = n - (cb.get(w) || 0); if (d > 0) sobra.push(w); }
    for (const [w, n] of cb) if (n > (ca.get(w) || 0)) falta.push(w);
    const ajenas = sobra.filter(w => !VISITA_PAL.has(w));
    if ((ajenas.length || falta.length) && !REESCRITAS.has(V466[i].id)) raros.push(`${V466[i].id}: −${ajenas.join(',')} +${falta.join(',')}`);
  }
  ok(!raros.length, 'en cada uno solo se quitó la visita (las cinco que preguntaban por tu paso, reescritas para pedir su pago)', raros.join(' | '));
  // El texto del banco, con la oferta antes de su despedida, cinco días seguidos.
  const memoria = {};
  const textos = [];
  for (const fecha of DIAS) {
    const crudo = crudoDe({ ahora: aLas(fecha, 11), memoria: { ...memoria } });
    const { entrada } = E.desdeCrudoIA(crudo);
    const b = B.armarBancoAngel(entrada, { ahora: new Date(aLas(fecha, 11)), crudo });
    if (!b) { textos.push(null); continue; }
    textos.push(b);
    const pals = (b.palancas || []).filter(p => typeof p === 'string');
    memoria['iaPalancas:-KV477'] = JSON.stringify([pals]);
  }
  const of = b => (b && OFERTAS.find(o => b.texto.includes(o))) || '';
  ok(textos.every(b => b && of(b) && new RegExp(of(b).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' Que tenga (?:un|una) (?:excelente|muy buen[oa]?) (?:día|tarde|noche)\\.$').test(b.texto)),
    'el banco: la oferta justo antes de su despedida', textos.map(b => b ? b.texto.slice(-170) : 'sin banco').join(' ‖ '));
  // (Su texto ya pasó verificarTextoBanco: si no, armarBancoAngel lanza.)
  ok(textos.every(b => b && (b.palancas || []).some(p => p.startsWith(P.PALANCA_CIERRE_V477))), 'y deja su palanca (su texto pasó la verificación del banco: si no, lanza)');
  ok(new Set(textos.map(of)).size >= 4, `cinco días seguidos con el banco: la oferta cambia (${new Set(textos.map(of)).size} distintas)`);
}

// ── G · lo ya mandado ─────────────────────────────────────────────────
if (reglas) {
  console.log('\nG · lo ya mandado (anterioresDesdeIA)');
  const previo = `Buenos días, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Le escribo por su cuenta *#01-01-09300-1774740*. Si ya pagó, mándeme su comprobante; si no, dígame si hoy puede realizar su pago de *$1,250* y paso personalmente a su domicilio a recibirlo. Por aquí mismo me puede contestar cuando lo vea, así sé cómo organizar el resto de mi día. ${OFERTAS[3]} Que tenga un excelente día.`;
  const ant = P.anterioresDesdeIA('[MENSAJES QUE ESTA MISMA PERSONA YA TE LEYÓ]\n· "' + previo + '"', '', { angel: true });
  ok(ant.length === 1 && !ant[0].includes(OFERTAS[3]) && !/domicilio/.test(ant[0]) && /organizar el resto de mi día/.test(ant[0]),
    'sin la oferta ni la visita; lo demás se queda (la copia de lo demás se sigue viendo)', JSON.stringify(ant));
  const previoDia = previo.replace(OFERTAS[3], P.ofertaConDiaV477(OFERTAS[0], 'el viernes'));
  const antD = P.anterioresDesdeIA('[MENSAJES QUE ESTA MISMA PERSONA YA TE LEYÓ]\n· "' + previoDia + '"', '', { angel: true });
  ok(antD.length === 1 && !/domicilio|disponibilidad/.test(antD[0]) && /organizar el resto de mi día/.test(antD[0]), 'r2 · y la oferta con su día («…, el viernes puedo pasar…»)', JSON.stringify(antD));
}

// ── H · el interruptor y la v467 ──────────────────────────────────────
if (!forzar) {
  console.log('\nH · el interruptor (CONVAU_CIERRE=apagado) y la v467');
  const r = spawnSync(process.execPath, ['--no-warnings', AQUI, '--forzar-reglas', '--sin-historia'],
                      { env: { ...process.env, CONVAU_CIERRE: 'apagado' }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const rojas = String(r.stdout || '').split('\n').filter(l => /^\s+✗/.test(l));
  negativa(r.status === 1 && rojas.length >= 15, `con el interruptor apagado, A a G salen rojo (${rojas.length} rojas)`, rojas.length ? '' : String(r.stderr || r.stdout || '').slice(0, 400));
  function enProceso(args, env) {
    const s = spawnSync(process.execPath, ['--no-warnings', AQUI, ...args], { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    if (s.status !== 0) return { error: (s.stderr || s.stdout || '').slice(0, 600) };
    return { filas: s.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
  }
  const apa = enProceso(['--matriz', RAIZ], { CONVAU_CIERRE: 'apagado' });
  const enc = enProceso(['--matriz', RAIZ], { CONVAU_CIERRE: '' });
  if (apa.error || enc.error) mal('no se pudo correr la matriz: ' + (apa.error || enc.error));
  else {
    const viejo = apa.filas.filter(f => /\/(?:11|16|20)$/.test(f.id) && /^visita\//.test(f.id) && /domicilio/.test((f.sys.match(/## Qué buscas\n[^\n]*/) || [''])[0])).length;
    ok(apa.filas.length === MATRIZ.length && viejo === 9, `apagado: «Qué buscas» vuelve a pedir pasar a su domicilio (${viejo} de 9 de Visita)`);
    const cambia = enc.filas.filter((f, i) => JSON.stringify(f) !== JSON.stringify(apa.filas[i])).map(f => f.id);
    // Donde no aplica, solo cambian sus ejemplos (sus 60 sin la visita): lo demás, igual.
    const sinEj = f => JSON.stringify({ ...f, sys: String(f.sys || '').replace(/## Así se les escribe a otros clientes[\s\S]*?(?=\n## )/, ''), gestor: f.gestor ? { ...f.gestor, textosEjemplo: null } : f.gestor });
    const sobran = enc.filas.filter((f, i) => NO_APLICA.test(f.id) && sinEj(f) !== sinEj(apa.filas[i])).map(f => f.id);
    const faltan = MATRIZ.filter(k => k.oferta && !cambia.includes(k.id)).map(k => k.id);
    ok(enc.filas.length === MATRIZ.length && !sobran.length, `encendido, donde no aplica solo cambian sus ejemplos (${MATRIZ.filter(k => NO_APLICA.test(k.id)).length} prompts; el diálogo y la notificación, iguales: ${['dialogo', 'notificacion'].every(id => !cambia.includes(id)) ? 'sí' : 'no'})`, sobran.join(' '));
    negativa(!faltan.length, `encendido, cambia en los ${MATRIZ.filter(k => k.oferta).length} que llevan la oferta (la comparación distingue)`, faltan.join(' '));
    negativa(apa.filas.filter(f => f.gestor && f.gestor.forma === 'angel').every(f => Array.isArray(f.gestor.libres)), 'apagado, la revisión vuelve a contar oraciones (la r2 es la que lo quita)');
    const altaNoV = apa.filas.find(f => f.id === 'nota-no-visita-alta');
    negativa(altaNoV && /paso a su domicilio/.test(altaNoV.sys || ''), 'apagado, Alta con «no quiere que pase a su domicilio» vuelve a pedir «hoy paso a su domicilio» (la v467: mandaba el chip)');
    const nvA = apa.filas.find(f => f.id === 'nota-no-visita'), nvE = enc.filas.find(f => f.id === 'nota-no-visita');
    ok(nvA && nvE && nvA.gestor.forma !== 'angel' && nvE.gestor.forma === 'angel', '«no quiere que pase a su domicilio»: apagado, la v459; encendido, sus ejemplos', `${nvA && nvA.gestor.forma} → ${nvE && nvE.gestor.forma}`);
    // Las órdenes («no lo visites»): con el interruptor apagado, el lector de la
    // v467 no las reconocía (y la oferta las habría pisado); las parecidas, igual.
    const lec = enProceso(['--lector', RAIZ], { CONVAU_CIERRE: 'apagado' });
    if (lec.error) mal('no se pudo correr el lector apagado: ' + lec.error);
    else negativa(lec.filas.filter(f => ORDENES_NO.includes(f.n)).every(f => !f.noVisita) && lec.filas.filter(f => PARECIDAS_NO.includes(f.n)).every(f => !f.noVisita),
      'con el interruptor apagado, el lector de la v467 no reconocía las órdenes («no lo visites»…): es la v477 la que las lee', JSON.stringify(lec.filas));
    // Va sobre la v466 (sus 60 nuevos, lo que pide su pago): con ella apagada,
    // tampoco hay oferta, y apagar la v466 sigue siendo la v465 (requerido-v466).
    const sinReq = enProceso(['--matriz', RAIZ], { CONVAU_REQUERIDO: 'apagado', CONVAU_CIERRE: '' });
    if (sinReq.error) mal('no se pudo correr la matriz con la v466 apagada: ' + sinReq.error);
    else {
      const conCierre = sinReq.filas.filter(f => /Al final, antes de la despedida, tal cual/.test(f.sys || '') || (f.palancas || []).some(x => String(x).startsWith('angel-cierre:'))
        || !!(f.gestor && f.gestor.cierreAngel)).map(f => f.id);
      ok(sinReq.filas.length === MATRIZ.length && !conCierre.length, 'con la v466 apagada (CONVAU_REQUERIDO=apagado), tampoco va la oferta: la v477 va sobre ella', conCierre.join(' '));
    }
    if (sinHistoria) console.log('  · apagado = v467 byte por byte: necesita la historia de git (se corre sin --sin-historia)');
    else {
      try {
        // La v467: el padre del commit que agregó el interruptor (antes del commit, HEAD). Por
        // CONVAU_CIERRE y no por CIERRE_V477: se trabajó como CIERRE_V468 y el renombre a la v477
        // movería la base al commit del renombre.
        const agrego = execFileSync('git', ['-C', RAIZ, 'log', '--format=%H', '-S', 'CONVAU_CIERRE', '--', 'netlify/lib/prompt-gestor.mjs'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).pop();
        const baseGit = agrego ? agrego + '^' : 'HEAD';
        const dir = mkdtempSync(join(tmpdir(), 'v467-'));
        execFileSync('bash', ['-c', `git -C "${RAIZ}" archive "${baseGit}" netlify www | tar -x -C "${dir}"`]);
        const v467 = enProceso(['--matriz', dir], {});
        rmSync(dir, { recursive: true, force: true });
        const corto = execFileSync('git', ['-C', RAIZ, 'rev-parse', '--short', baseGit], { encoding: 'utf8' }).trim();
        if (v467.error) mal('no se pudo correr la matriz en la v467: ' + v467.error);
        else {
          const dif = apa.filas.filter((f, i) => JSON.stringify(f) !== JSON.stringify(v467.filas[i])).map(f => f.id);
          ok(!dif.length && v467.filas.length === apa.filas.length, `apagado = la v467 (${corto}) byte por byte en los ${apa.filas.length} prompts (system, user, revisión y palancas)`, dif.join(' '));
          negativa(v467.filas.filter(f => /^visita\//.test(f.id) && /domicilio/.test((f.sys.match(/## Qué buscas\n[^\n]*/) || [''])[0])).length >= 9,
                   'la v467 sí pedía pasar a su domicilio en «Qué buscas» (C saldría rojo sobre ella)');
        }
      } catch (e) { console.log('  · sin historia de git utilizable (' + String(e.message || e).split('\n')[0] + '): se omite apagado = v467'); }
    }
  }
}

console.log(`\n${comprobaciones} comprobaciones · ${problemas} problemas`);
process.exit(problemas ? 1 : 0);
