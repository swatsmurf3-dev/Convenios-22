// campana-v481.mjs — v481 · La campaña en su propio mensaje (CAMPANA_V481) y
// sin «cómo está» (SIN_COMO_ESTA_V481).
//
// Angel, 18-oct, con el mensaje que la app le hizo a Jorge (Automático,
// Normal, Visita hoy, Suave): «Eso de saludarlo y saber cómo está o similar no
// me gusta», «Es el mismo mensaje» y, del comprobante, «es incoherente ya que
// si ya hizo su pago y le pido su ticket pues yo ya no puedo aplicar la
// campaña». Y de la activación: «el pago puede hacerlo conmigo como gestor de
// cobranza» o similar.
//
// A · lo que escoge JS (elegirCampanaV481): solo con campaña y sin Corto; la
//     comparación contra su sugerido si lo autorizado cubre su próximo pago (el
//     de Jorge: $584 contra $368), si no contra su atraso; sin el porqué si lo
//     autorizado habla de plazos; el porqué y la activación rotan sin repetir
//     el último.
// B · el prompt: «Qué buscas» sin comprobante; la razón es la campaña; el
//     orden, el porqué y la activación tal cual; párrafos; «No sé si ya pagó»
//     sin «puede que ya haya pagado»; Corto sin comprobante y con Alta pide lo
//     de la campaña; sin oferta, como estaba (con su comprobante); Suave sin
//     «Pregúntale cómo se encuentra»; ninguna entrada «¿Cómo está?».
// C · la revisión y el arreglo: el mensaje de Jorge pasa; el comprobante y el
//     «cómo está» salen rojo y el arreglo quita la oración; la cola pegada al
//     porqué se recorta; sin el porqué, el arreglo lo pone; los párrafos se
//     quedan; «se ahorra» sigue rojo.
// D · los interruptores: con CONVAU_CAMPANA481 y CONVAU_COMOESTA apagados, la
//     v480 byte por byte (con la historia de git); encendido cambian los de
//     campaña y los de Suave, no los de Media y Alta sin campaña.
//
// Uso: node herramientas/campana-v481.mjs   (sale con 1 si algo falla)
//      node herramientas/campana-v481.mjs --matriz <raíz>   (una fila JSON por caso)

import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
// v510: el cobro al deudor lo escribe el prompt maestro (netlify/lib/prompt-maestro.mjs,
// con su paso: herramientas/prompt-maestro.mjs). Esto prueba el motor de la v509, que sigue
// escribiendo las demás formas y es el del interruptor apagado (los procesos hijos lo heredan).
process.env.CONVAU_MAESTRO = 'apagado';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ_REPO = join(dirname(AQUI), '..');
const RAIZ = process.argv[2] === '--matriz' && process.argv[3] ? process.argv[3] : RAIZ_REPO;
const de = r => pathToFileURL(join(RAIZ, r)).href;

// ── Los datos: Jorge Guadalupe, #8 de la ruta del 17-oct (su ficha y su campaña) ──
const aLas = (fecha, hora) => Date.parse(fecha + 'T00:00:00-06:00') + Math.round(hora * 3600e3);
const SAB = '2026-10-17';
const CUENTA = '#01-33-09546-2061198';
const OFERTA = 'hoy regulariza con $368 y con eso cubre su atraso al día de hoy y su próximo pago semanal también queda cubierto';
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'suave', presion: 'suave', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor', cifra: 'requerido',
               escena: 'visita', resultado: 'hoy', contexto: '', oferta: OFERTA, telContacto: '', lineas: '', montoManual: '429', atraso: '15', pagoSugerido: '584' };
const cliente = (extra = {}) => ({ nombre: 'JORGE GUADALUPE RUIZ TERAN', numCliente: CUENTA, tipo: 'ruta', telefono: '8110101654', diaPago: 'Viernes',
                                    pagoRequerido: 429, pagoSugerido: 584, pagoFecha: SAB, diasAtraso: 15, ...extra });
const crudoDe = ({ cli = cliente(), hoja = {}, ahora = aLas(SAB, 20.5), memoria = {}, clave = '-KV481' } = {}) =>
  ({ v: 1, tipo: 'cobranza', cliente: cli, clave, hoja: { ...HOJA, ...hoja, ...(hoja.tono ? { presion: hoja.tono } : {}) },
     gestor: { nombre: 'Angel Ubaldo', zona: 'America/Monterrey', ahora }, memoria, compromisos: {}, build: 'campana-v481' });
const DateReal = Date;
async function conReloj(base, fn) {
  const t0 = DateReal.now();
  globalThis.Date = class extends DateReal { constructor(...a) { super(...(a.length ? a : [base + (DateReal.now() - t0)])); } static now() { return base + (DateReal.now() - t0); } };
  try { return await fn(); } finally { globalThis.Date = DateReal; }
}
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'prueba-sin-red';
const AP = await import(de('netlify/functions/armar-prompt.mjs'));
async function soloPrompt(crudo) {
  const r = await conReloj(crudo.gestor.ahora, () => AP.handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, solo_prompt: true }) }));
  return JSON.parse(r.body);
}

// La matriz de D: campaña × extensión × presión, «No sé si ya pagó», de día,
// la oferta que no es campaña y sin oferta.
const MATRIZ = [];
for (const extension of ['corto', 'normal', 'detallado']) for (const tono of ['suave', 'media', 'alta'])
  MATRIZ.push({ id: `campana/${extension}/${tono}`, hoja: { extension, tono } });
MATRIZ.push(
  { id: 'campana/no-se-si-pago/media', hoja: { tono: 'media', etapa: 'seguimiento' } },
  { id: 'campana/tarde/suave', hoja: {}, ahora: aLas(SAB, 16) },
  { id: 'pax-liquida/normal/media', hoja: { tono: 'media', oferta: 'Liquida con $3,500 en una sola exhibición' } },
  { id: 'sin-oferta/normal/suave', hoja: { oferta: '' }, ahora: aLas(SAB, 16) },
  { id: 'sin-oferta/normal/media', hoja: { tono: 'media', oferta: '' }, ahora: aLas(SAB, 16) },
  { id: 'sin-oferta/normal/alta', hoja: { tono: 'alta', oferta: '' }, ahora: aLas(SAB, 16) },
);
if (process.argv[2] === '--matriz') {
  for (const k of MATRIZ) {
    const j = await soloPrompt(crudoDe({ hoja: k.hoja, ...(k.ahora ? { ahora: k.ahora } : {}) }));
    process.stdout.write(JSON.stringify({ id: k.id, sys: j.systemPrompt, user: j.userPrompt, gestor: j.gestor, palancas: j.palancas }) + '\n');
  }
  process.exit(0);
}

const P = await import(de('netlify/lib/prompt-gestor.mjs'));
const G = await import(de('www/ia-guardrail.js'));
const E = await import(de('www/ia-entrada.js'));
const EA = await import(de('netlify/lib/ejemplos-angel.mjs'));

let comprobaciones = 0, problemas = 0;
function ok(cond, txt, detalle = '') {
  comprobaciones++;
  if (cond) console.log('  ✓ ' + txt);
  else { problemas++; console.log('  ✗ ' + txt + (detalle ? ' · ' + String(detalle).slice(0, 600) : '')); }
}
const negativa = (cond, txt, detalle = '') => ok(cond, 'negativa: ' + txt, detalle);
const sec = (sys, t) => (String(sys || '').split('\n## ' + t + '\n')[1] || '').split('\n## ')[0];

if (!P.CAMPANA_V481 || !P.SIN_COMO_ESTA_V481) {
  console.log('Interruptores apagados (CAMPANA_V481 ' + P.CAMPANA_V481 + ', SIN_COMO_ESTA_V481 ' + P.SIN_COMO_ESTA_V481 + '): solo D.');
} else {
  // ── A · lo que escoge JS ─────────────────────────────────────────────
  console.log('\nA · lo que escoge JS (elegirCampanaV481)');
  const base = { oferta: OFERTA, monto: 429, sugerido: 584, dias: 15, semilla: CUENTA, fecha: '2026-10-18' };
  const j = P.elegirCampanaV481(base);
  ok(j && j.v481 && j.comparar && j.comparar.contra === 'sugerido' && j.comparar.cifra === 584 && j.comparar.campana === 368 && j.comparar.cubreProximo,
     'Jorge: lo autorizado cubre su próximo pago → contra su sugerido ($584 y $368)', JSON.stringify(j && j.comparar));
  ok(j && P.PORQUE_V481.some(x => x.id === j.porque.id) && P.ACTIVA_V481.some(x => x.id === j.activa.id) && !j.forma && !j.riesgo,
     'Normal: el porqué y la activación de la v481, sin forma ni los moratorios');
  ok(P.elegirCampanaV481({ ...base, extension: 'corto' }) === null && P.elegirCampanaV481({ ...base, oferta: 'Liquida con $3,500 en una sola exhibición' }) === null,
     'Corto y la oferta que no es campaña: nada (como la v478)');
  const sinProx = P.elegirCampanaV481({ ...base, oferta: 'Campaña: regulariza con $368' });
  ok(sinProx && sinProx.comparar && sinProx.comparar.contra === 'atraso' && sinProx.comparar.cifra === 429, 'sin «próximo pago» en lo autorizado: contra su atraso ($429)', JSON.stringify(sinProx && sinProx.comparar));
  const plazos = P.elegirCampanaV481({ ...base, oferta: 'Campaña de regularización: 4 pagos semanales de $120' });
  ok(plazos && plazos.porque === null, 'lo autorizado habla de plazos: sin el porqué (es en un solo pago)');
  const det = P.elegirCampanaV481({ ...base, extension: 'detallado', dias: 36 });
  ok(det && det.detallado && det.riesgo && !P.elegirCampanaV481({ ...base, extension: 'detallado', dias: 36, conConsecuencia: true }).riesgo,
     'Detallado con 30 días o más: los moratorios (sin la consecuencia de Alta)');
  // Diez mensajes seguidos al mismo cliente: ni el porqué ni la activación repiten el último.
  let usadas = null, repite = 0;
  const pq = new Set(), ac = new Set();
  for (let i = 0; i < 10; i++) {
    const x = P.elegirCampanaV481({ ...base, fecha: '2026-10-' + String(10 + i), usadas });
    if (usadas && (x.porque.id === usadas.f[usadas.f.length - 1] || x.activa.id === usadas.a)) repite++;
    pq.add(x.porque.id); ac.add(x.activa.id);
    usadas = P.leerPalancaCampanaV478(x.palanca);
  }
  ok(!repite && pq.size >= 2 && ac.size >= 2, `en diez mensajes no se repite el último porqué ni la última activación (${pq.size} porqués, ${ac.size} activaciones)`);
  ok(P.ACTIVA_V481.every(x => /puede hacerlo conmigo|lo puede hacer conmigo/.test(x.t) && !/tiene que ser/.test(x.t)),
     'la activación, en suave: «el pago puede hacerlo conmigo» (sin «tiene que ser»)');
  ok(P.PORQUE_V481.every(x => !new RegExp(P.AHORRO_V478_SRC, 'i').test(x.t) && !/\d/.test(x.t)), 'el porqué sin porcentajes, cifras ni «ahorro»');

  // ── B · el prompt ────────────────────────────────────────────────────
  console.log('\nB · el prompt');
  const jN = await soloPrompt(crudoDe());
  const s = jN.systemPrompt || '', g = jN.gestor || {};
  ok(/^Que aproveche la campaña de regularización que tienes autorizada para su cuenta \(abajo\): su pago de la campaña, \*\$368\*/.test(sec(s, 'Qué buscas')) && !/comprobante|cómo está/.test(sec(s, 'Qué buscas')),
     '«Qué buscas»: que aproveche la campaña, sin comprobante ni «cómo está»', sec(s, 'Qué buscas'));
  ok(/Por qué le escribes: la campaña de regularización que el banco autorizó para su cuenta\. Ya es de noche/.test(s), 'la razón de escribir es la campaña (y la noche detrás)');
  ok(g.ordenAngel === 'campana' && /primero por qué le escribes \(la campaña/.test(sec(s, 'El tono de este mensaje (manda sobre los ejemplos)')), 'el orden de la campaña');
  ok(/normalmente serían \*\$584\*; con la campaña, todo eso queda cubierto con \*\$368\* y su cuenta queda al corriente/.test(s), 'las cifras juntas: $584 y $368, sin restar');
  ok(g.campanaAngel && g.campanaAngel.v481 && (g.literales || []).includes(g.campanaAngel.porque) && (g.literales || []).includes(g.campanaAngel.activa)
     && P.ACTIVA_V481.some(x => x.t === g.campanaAngel.activa), 'el porqué y la activación de la v481 van tal cual (en la revisión)');
  ok(/- Sin comprobante: no le pides comprobante/.test(sec(s, 'Además, en este mensaje')) && !/después de lo del comprobante/.test(s), 'en «Además», sin comprobante (y ya no «después de lo del comprobante»)');
  ok(/^En párrafos cortos, separados por una línea en blanco/.test(sec(s, 'Formato')), 'el formato: en párrafos');
  ok(!/Pregúntale cómo se encuentra/.test(s) && /No le preguntes cómo está/.test(s) && !/«[^»]*¿\s*[Cc]ómo está\?[^»]*»/.test(s.split('## Así se les escribe')[0]), 'Suave: sin «pregúntale cómo se encuentra», y la entrada no lo pregunta');
  ok(!/comprobante/i.test(sec(s, 'Así se les escribe a otros clientes')), 'sus ejemplos, sin sus oraciones del comprobante (con la campaña)');
  ok((jN.palancas || []).some(x => /^angel-campana:[a-z.]+\|[a-z]+$/.test(x)) && g.cifrasExtra.includes('584'), 'la palanca de la campaña y la cifra del sugerido para vCifras', JSON.stringify(jN.palancas));
  const nosabe = await soloPrompt(crudoDe({ hoja: { tono: 'media', etapa: 'seguimiento' }, ahora: aLas(SAB, 12) }));
  ok(!/puede que ya (?:lo )?haya|comprobante/i.test(sec(nosabe.systemPrompt, 'Qué buscas') + sec(nosabe.systemPrompt, 'El cliente')) && /Sin comprobante/.test(nosabe.systemPrompt),
     '«No sé si ya pagó» con la campaña: sin «puede que ya haya pagado» ni comprobante');
  const corto = await soloPrompt(crudoDe({ hoja: { extension: 'corto', tono: 'alta' }, ahora: aLas(SAB, 10) }));
  ok(/quede su pago de la campaña, \*\$368\*/.test(corto.systemPrompt) && !/Si ya pagó, que te mande el comprobante/.test(corto.systemPrompt) && /Sin comprobante/.test(corto.systemPrompt),
     'Corto con Alta: pide lo de la campaña y sin comprobante');
  const sinOf = await soloPrompt(crudoDe({ hoja: { oferta: '' }, ahora: aLas(SAB, 16) }));
  ok(/si ya pagó, su comprobante/.test(sec(sinOf.systemPrompt, 'Qué buscas')) && !/Sin comprobante/.test(sinOf.systemPrompt) && /^Un solo párrafo/.test(sec(sinOf.systemPrompt, 'Formato')),
     'sin oferta, como estaba: con su comprobante y en un párrafo');
  ok(!/cómo está ·/.test(sec(sinOf.systemPrompt, 'Qué buscas')) && !/Pregúntale cómo se encuentra/.test(sinOf.systemPrompt), 'sin oferta, Suave tampoco pide «cómo está»');
  // Ninguna entrada «¿Cómo está?» en 60 clientes (primer mensaje y seguimiento).
  let conComo = 0;
  for (let i = 0; i < 60; i++) for (const tipo of ['primer', 'seguimiento']) {
    const e = EA.elegirEntrada({ tipo, franja: 'tarde', tn: 'señor Jorge', yo: 'Angel Ubaldo', semilla: 'c' + i, fecha: '2026-10-' + (10 + (i % 9)) });
    if (/¿\s*c[oó]mo\s+est[aá]/i.test(e.texto)) conComo++;
  }
  ok(!conComo, 'ninguna entrada «¿Cómo está?» en 120 (60 clientes, primer mensaje y seguimiento)');

  // ── C · la revisión y el arreglo ──────────────────────────────────────
  console.log('\nC · la revisión y el arreglo');
  const opcionesDe = (crudo, gestor) => {
    const { entrada } = E.desdeCrudoIA(crudo);
    const receta = AP.recetaDelTelefono(entrada);
    const extra = Array.isArray(gestor.cifrasExtra) ? gestor.cifrasExtra : [];
    return { ...receta.opciones, gestor, cifrasEsperadas: [...(receta.opciones.cifrasEsperadas || []), ...extra], ...(extra.length ? { permitirCifras: true } : {}),
             lineasEsperadas: 0, situacion: receta.opciones.situacion || (entrada.opciones || {}).etapa };
  };
  const criticos = gr => (gr.criticos || []).map(r => r.id + ': ' + String(r.detalle || '').slice(0, 220)).join(' | ');
  const crudo = crudoDe();
  const opc = opcionesDe(crudo, g);
  const ent = (s.match(/Empieza así, tal cual \(es [^)]*\): «([^»]+)»/) || [])[1];
  const PQ = g.campanaAngel.porque, AC = g.campanaAngel.activa, OF = g.cierreAngel.oferta, DS = g.cierreAngel.despedida;
  const jorge = `${ent}\n\nLe escribo por una campaña de regularización que el banco autorizó para su cuenta *${CUENTA}*.\n\n`
    + 'Su cuenta tiene *$429* de atraso. Para ponerse al corriente y dejar cubierto su pago de la próxima semana, normalmente serían *$584*. Con la campaña, todo eso queda cubierto con un solo pago de *$368* y su cuenta queda al corriente.\n\n'
    + `${PQ}\n\n${AC} ${OF}\n\n${DS}`;
  const gr = G.validarSalidaIA(jorge, opc);
  ok(!(gr.criticos || []).length, 'el mensaje de Jorge (en párrafos) pasa la revisión', criticos(gr));
  const nada = P.repararTextoAngel(jorge, g);
  ok(nada.texto === jorge && !nada.cambios.length, 'el arreglo no le toca nada (los párrafos se quedan)', nada.cambios.join(', '));
  const conComp = jorge.replace(PQ, 'Si ya realizó su pago, mándeme su comprobante y lo reviso.\n\n' + PQ);
  const grC = G.validarSalidaIA(conComp, opc);
  negativa((grC.criticos || []).some(r => /comprobante/.test(r.detalle)), 'con la campaña, el comprobante sale rojo', criticos(grC));
  const arC = P.repararTextoAngel(conComp, g);
  ok(!/comprobante/.test(arC.texto) && !(G.validarSalidaIA(arC.texto, opc).criticos || []).length && /\n\n/.test(arC.texto), 'el arreglo quita la oración del comprobante y pasa (con sus párrafos)', arC.cambios.join(', '));
  const conComo2 = jorge.replace(ent, ent + ' ¿Cómo está? Quería saludarlo primero para saber cómo ha estado y cómo le ha ido en estos días.');
  const grS = G.validarSalidaIA(conComo2, opc);
  negativa((grS.criticos || []).some(r => /cómo está/.test(r.detalle)), '«¿Cómo está?» y «saludarlo para saber cómo ha estado» salen rojo', criticos(grS));
  const arS = P.repararTextoAngel(conComo2, g);
  ok(!/c[oó]mo (?:est[aá]\?|ha estado)/i.test(arS.texto) && !(G.validarSalidaIA(arS.texto, opc).criticos || []).length && arS.texto.startsWith(ent), 'el arreglo quita la pregunta y la oración, y la entrada se queda', arS.cambios.join(', '));
  ok(!new RegExp(P.COMO_ESTA_V481_SRC, 'i').test('Preferí saber cómo está la situación, y cómo se encuentra su cuenta.'), '«cómo está la situación» y «cómo se encuentra su cuenta» son suyos: no cuentan');
  const cola = jorge.replace(PQ, PQ.slice(0, -1) + ', logrando que su cuenta quede al corriente.');
  const arCola = P.repararTextoAngel(cola, g);
  negativa((G.validarSalidaIA(cola, opc).criticos || []).length > 0, 'el porqué con una cola pegada no sale tal cual (rojo)');
  ok(arCola.texto.includes(PQ) && !/logrando/.test(arCola.texto) && !(G.validarSalidaIA(arCola.texto, opc).criticos || []).length, 'el arreglo recorta la cola y pasa', arCola.cambios.join(', '));
  const sinPQ = jorge.replace(PQ + '\n\n', '');
  const arPQ = P.repararTextoAngel(sinPQ, g);
  negativa((G.validarSalidaIA(sinPQ, opc).criticos || []).length > 0, 'sin el porqué sale rojo');
  ok(arPQ.texto.indexOf(PQ) > 0 && arPQ.texto.indexOf(PQ) < arPQ.texto.indexOf(AC) && !(G.validarSalidaIA(arPQ.texto, opc).criticos || []).length, 'el arreglo pone el porqué antes de la activación y pasa', arPQ.cambios.join(', '));
  const ahorra = G.validarSalidaIA(jorge.replace('y su cuenta queda al corriente.', 'y se ahorra una buena parte.'), opc);
  negativa((ahorra.criticos || []).length > 0, '«se ahorra» sigue rojo', criticos(ahorra));
}

// ── D · los interruptores ─────────────────────────────────────────────
console.log('\nD · los interruptores (CONVAU_CAMPANA481 y CONVAU_COMOESTA)');
function matriz(raiz, env) {
  const r = spawnSync(process.execPath, ['--no-warnings', AQUI, '--matriz', raiz], { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return { error: (r.stderr || r.stdout || '').slice(0, 600) };
  return { filas: r.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
}
const APAGADO = { CONVAU_CAMPANA481: 'apagado', CONVAU_COMOESTA: 'apagado' };
const apa = matriz(RAIZ_REPO, APAGADO), enc = matriz(RAIZ_REPO, { CONVAU_CAMPANA481: '', CONVAU_COMOESTA: '' });
if (apa.error || enc.error) ok(false, 'no se pudo correr la matriz: ' + (apa.error || enc.error));
else {
  const v481 = apa.filas.filter(f => /Que aproveche la campaña|Sin comprobante|No le preguntes cómo está|En párrafos cortos/.test(f.sys || '') || (f.gestor && f.gestor.quitarAngel)).map(f => f.id);
  ok(apa.filas.length === MATRIZ.length && !v481.length, 'apagados: nada de la v481 en ningún prompt', v481.join(' '));
  const cambia = enc.filas.filter((f, i) => JSON.stringify(f) !== JSON.stringify(apa.filas[i])).map(f => f.id);
  const iguales = ['pax-liquida/normal/media', 'sin-oferta/normal/media', 'sin-oferta/normal/alta'].filter(id => {
    const a = apa.filas.find(f => f.id === id), e = enc.filas.find(f => f.id === id);
    // (La revisión de Media y Alta lleva la regla del «cómo está»: fuera de ella, igual.)
    const sinRegla = f => {
      if (!f.gestor) return JSON.stringify(f);
      const { quitarAngel, ...g } = f.gestor;
      return JSON.stringify({ ...f, gestor: { ...g, prohibir: (g.prohibir || []).filter(x => x.src !== P.COMO_ESTA_V481_SRC) } });
    };
    return a && e && sinRegla(a) === sinRegla(e);
  });
  ok(MATRIZ.filter(k => /^campana\//.test(k.id)).every(k => cambia.includes(k.id)) && cambia.includes('sin-oferta/normal/suave'),
     'encendido cambian los de campaña y el de Suave sin oferta', cambia.join(' '));
  ok(iguales.length === 3, `encendido, Media y Alta sin campaña y la oferta que no es campaña, iguales salvo la regla del «cómo está» (${iguales.length} de 3)`);
  negativa(apa.filas.filter(f => /^campana\/(?:normal|detallado)\//.test(f.id)).every(f => /después de lo del comprobante/.test(f.sys || '') && !/Que aproveche la campaña/.test(f.sys || '')),
           'apagados, la campaña vuelve a ir «después de lo del comprobante» (la v478; B saldría rojo)');
  try {
    // La v480: el padre del commit que agregó el interruptor (antes del commit, HEAD).
    const agrego = execFileSync('git', ['-C', RAIZ_REPO, 'log', '--format=%H', '-S', 'CONVAU_CAMPANA481', '--', 'netlify/lib/prompt-gestor.mjs'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).pop();
    const baseGit = agrego ? agrego + '^' : 'HEAD';
    const dir = mkdtempSync(join(tmpdir(), 'v480-'));
    execFileSync('bash', ['-c', `git -C "${RAIZ_REPO}" archive "${baseGit}" netlify www | tar -x -C "${dir}"`]);
    execFileSync('bash', ['-c', `mkdir -p "${dir}/herramientas" && cp "${AQUI}" "${dir}/herramientas/"`]);
    const v480 = matriz(dir, {});
    rmSync(dir, { recursive: true, force: true });
    const corto = execFileSync('git', ['-C', RAIZ_REPO, 'rev-parse', '--short', baseGit], { encoding: 'utf8' }).trim();
    if (v480.error) ok(false, 'no se pudo correr la matriz en la v480: ' + v480.error);
    else {
      const dif = apa.filas.filter((f, i) => JSON.stringify(f) !== JSON.stringify(v480.filas[i])).map(f => f.id);
      ok(!dif.length && v480.filas.length === apa.filas.length, `apagados = la v480 (${corto}) byte por byte en los ${apa.filas.length} prompts (system, user, revisión y palancas)`, dif.join(' '));
    }
  } catch (e) { console.log('  · sin historia de git utilizable (' + String(e.message || e).split('\n')[0] + '): se omite apagados = v480'); }
}

console.log(`\n${comprobaciones} comprobaciones · ${problemas} problemas`);
process.exit(problemas ? 1 : 0);
