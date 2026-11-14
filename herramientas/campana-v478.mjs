// campana-v478.mjs — v478 · La campaña explicada (CAMPANA_V478).
//
// Angel, 16-oct: «Explicas bien esos mensajes de oferta, lo haces mejor que
// mi generador», «no quisiera que todas las ofertas salieran ahora igual a
// ese mensaje» y «Solo en campañas, y sí, así por extensión».
//
// A · lo que escoge JS (elegirCampanaV478): solo con campaña y sin Corto;
//     Normal sin forma ni comparación; Detallado con la forma (sin repetir
//     las de sus dos últimos), la activación (sin repetir la última), las
//     cifras juntas (no contra su atraso si la campaña es casi igual: el
//     caso de Margarita, $1,384 contra $1,385) y lo que gana según su atraso.
// B · el prompt: Corto y la oferta que no es campaña, como la v477; Normal y
//     Detallado con lo suyo, la palanca 'angel-campana:' y la cifra del
//     sugerido para vCifras; la cadena de la palanca y su arrastre.
// C · la revisión: el mensaje que obedece pasa; negativas: «se ahorra»,
//     «la mitad», la resta escrita, sin la activación (y el arreglo la pone).
// D · el interruptor (CONVAU_CAMPANA=apagado): la v477 en todos los prompts
//     de la matriz, también los de campaña.
//
// Uso: node herramientas/campana-v478.mjs   (sale con 1 si algo falla)

import { fileURLToPath, pathToFileURL } from 'node:url';
// v481 · Esta prueba es de la v478: con la v481 apagada (y su «cómo está»), que
// campana-v481.mjs prueba aparte. La matriz de D hereda el entorno.
process.env.CONVAU_CAMPANA481 = process.env.CONVAU_CAMPANA481 || 'apagado';
process.env.CONVAU_COMOESTA = process.env.CONVAU_COMOESTA || 'apagado';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
// v510: el cobro al deudor lo escribe el prompt maestro (netlify/lib/prompt-maestro.mjs,
// con su paso: herramientas/prompt-maestro.mjs). Esto prueba el motor de la v509, que sigue
// escribiendo las demás formas y es el del interruptor apagado (los procesos hijos lo heredan).
process.env.CONVAU_MAESTRO = 'apagado';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(AQUI), '..');
const de = r => pathToFileURL(join(RAIZ, r)).href;

// ── Los datos ─────────────────────────────────────────────────────────
// Viernes 16 de octubre de 2026 en Monterrey (UTC−6). Susana Nohemí: 36 días,
// $6,229 de atraso y $7,134 de sugerido (la carga del banco del 15-oct).
const aLas = (fecha, hora) => Date.parse(fecha + 'T00:00:00-06:00') + Math.round(hora * 3600e3);
const VIE = '2026-10-16';
const CUENTA = '01-01-08624-0075912';
const CAMPANA = 'Campaña de regularización: regulariza con $2,943 y cubre su atraso y su próximo pago semanal';
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', presion: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor', cifra: 'requerido',
               escena: 'visita', resultado: 'hoy', contexto: '', oferta: CAMPANA, telContacto: '', lineas: '', montoManual: '6229', atraso: '36', pagoSugerido: '7134' };
const cliente = (extra = {}) => ({ nombre: 'SUSANA NOHEMI TIRADO RODRIGUEZ', numCliente: CUENTA, tipo: 'ruta', telefono: '8342703000', diaPago: 'Domingo',
                                    pagoRequerido: 6229, pagoSugerido: 7134, pagoFecha: '2026-10-15', ...extra });
const crudoDe = ({ cli = cliente(), hoja = {}, ahora = aLas(VIE, 11), memoria = {}, clave = '-KV478' } = {}) =>
  ({ v: 1, tipo: 'cobranza', cliente: cli, clave, hoja: { ...HOJA, ...hoja, ...(hoja.tono ? { presion: hoja.tono } : {}) },
     gestor: { nombre: 'Angel Ubaldo', zona: 'America/Monterrey', ahora }, memoria, compromisos: {}, build: 'campana-v478' });
const DateReal = Date;
async function conReloj(base, fn) {
  const t0 = DateReal.now();
  globalThis.Date = class extends DateReal { constructor(...a) { super(...(a.length ? a : [base + (DateReal.now() - t0)])); } static now() { return base + (DateReal.now() - t0); } };
  try { return await fn(); } finally { globalThis.Date = DateReal; }
}
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'prueba-sin-red';
const P = await import(de('netlify/lib/prompt-gestor.mjs'));
const G = await import(de('www/ia-guardrail.js'));
const E = await import(de('www/ia-entrada.js'));
const AP = await import(de('netlify/functions/armar-prompt.mjs'));
async function soloPrompt(crudo) {
  const r = await conReloj(crudo.gestor.ahora, () => AP.handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, solo_prompt: true }) }));
  return JSON.parse(r.body);
}

// La matriz de D (y de B): campaña × extensión × presión, la oferta que no es
// campaña, el sugerido, sin monto y sin oferta.
const MATRIZ = [];
for (const extension of ['corto', 'normal', 'detallado']) for (const tono of ['suave', 'media', 'alta'])
  MATRIZ.push({ id: `campana/${extension}/${tono}`, hoja: { extension, tono } });
MATRIZ.push(
  { id: 'pax-liquida/detallado', hoja: { extension: 'detallado', oferta: 'Liquida con $3,500 en una sola exhibición' } },
  { id: 'pax-liquida/normal', hoja: { oferta: 'Liquida con $3,500 en una sola exhibición' } },
  { id: 'campana/sin-monto/detallado', hoja: { extension: 'detallado', monto: false, montoManual: '' } },
  { id: 'campana/no-se-si-pago/detallado', hoja: { extension: 'detallado', etapa: 'seguimiento' } },
  { id: 'campana/poco-atraso/detallado', hoja: { extension: 'detallado', atraso: '12', montoManual: '1385', pagoSugerido: '1720', oferta: 'Campaña: regulariza con $1,384, cubre su atraso y su próximo pago' },
    cli: { pagoSugerido: 1720 } },
  { id: 'sin-oferta/detallado', hoja: { extension: 'detallado', oferta: '' } },
);
if (process.argv[2] === '--matriz') {
  for (const k of MATRIZ) {
    const j = await soloPrompt(crudoDe({ hoja: k.hoja, cli: cliente(k.cli || {}) }));
    process.stdout.write(JSON.stringify({ id: k.id, sys: j.systemPrompt, user: j.userPrompt, gestor: j.gestor, palancas: j.palancas }) + '\n');
  }
  process.exit(0);
}

let comprobaciones = 0, problemas = 0;
const ok = (cond, m, detalle) => { comprobaciones++; if (cond) console.log('  ✓ ' + m); else { problemas++; console.log('  ✗ ' + m + (detalle ? ' · ' + detalle : '')); } };
const negativa = (salioRojo, m, detalle) => ok(salioRojo, 'negativa: ' + m, detalle);
const ON = !!P.CAMPANA_V478;
const ACTIVAS = (P.ACTIVA_V478 || []).map(a => a.t);
const campanaDe = j => (j.palancas || []).filter(x => typeof x === 'string' && x.startsWith(P.PALANCA_CAMPANA_V478 || '\u0000'));

if (ON) {
  // ── A · lo que escoge JS ──────────────────────────────────────────────
  console.log('A · lo que escoge JS (elegirCampanaV478)');
  const base = { oferta: CAMPANA, monto: 6229, sugerido: 7134, dias: 36, semilla: CUENTA, fecha: VIE };
  ok(P.elegirCampanaV478({ ...base, oferta: 'Liquida con $3,500 en una sola exhibición' }) === null, 'la oferta que no es campaña: null (la v477)');
  ok(P.elegirCampanaV478({ ...base, extension: 'corto' }) === null, 'Corto: null (la v477)');
  ok(['Campaña de regularización', 'campana: paga $900', 'Regulariza con $900', 'regularización de su cuenta'].every(o => P.esCampanaV478(o))
     && !['Liquida con $3,500', 'Pago sugerido $900', 'Compromiso de pago'].some(o => P.esCampanaV478(o)), 'campaña: «campaña» o «regulariza», con o sin acento');
  const n = P.elegirCampanaV478({ ...base, extension: 'normal' });
  ok(n && !n.detallado && !n.forma && !n.comparar && !n.riesgo && ACTIVAS.includes(n.activa.t), 'Normal: la activación tal cual, sin forma ni comparación', JSON.stringify(n));
  const d = P.elegirCampanaV478({ ...base, extension: 'detallado' });
  ok(d && d.detallado && d.forma && d.comparar && d.comparar.contra === 'atraso' && d.comparar.cifra === 6229 && d.comparar.campana === 2943,
     'Detallado: la forma y las cifras juntas (su atraso, $6,229, y la campaña, $2,943)', JSON.stringify(d));
  ok(d.riesgo && !d.alCorriente, 'Detallado con 36 días: los moratorios tal cual');
  const poco = P.elegirCampanaV478({ ...base, extension: 'detallado', dias: 12 });
  ok(!poco.riesgo && poco.alCorriente, 'con 12 días: que queda al corriente, sin los moratorios');
  ok(!P.elegirCampanaV478({ ...base, extension: 'detallado', conConsecuencia: true }).riesgo, 'Alta que ya dice una consecuencia (moratorios o buró): no se suma otra (con el modelo real salían las dos)');
  const marga = P.elegirCampanaV478({ ...base, oferta: 'Campaña: regulariza con $1,384', monto: 1385, sugerido: 1720, dias: 27, extension: 'detallado' });
  ok(marga.comparar && marga.comparar.contra === 'sugerido' && marga.comparar.cifra === 1720, 'Margarita ($1,384 contra $1,385): no contra su atraso, contra su sugerido ($1,720)', JSON.stringify(marga.comparar));
  ok(P.elegirCampanaV478({ ...base, oferta: 'Campaña: regulariza con $1,384', monto: 1385, sugerido: 0, extension: 'detallado' }).comparar === null, 'sin sugerido y casi igual a su atraso: no compara');
  ok(P.elegirCampanaV478({ ...base, oferta: 'Campaña de regularización', extension: 'detallado' }).comparar === null, 'sin cifra en la campaña: no compara');
  // La cadena: diez días seguidos al mismo cliente, con la palanca que deja cada uno.
  let usadas = null;
  const diez = Array.from({ length: 10 }, (_, i) => { const x = P.elegirCampanaV478({ ...base, extension: 'detallado', fecha: `2026-10-${String(16 + i).padStart(2, '0')}`, usadas }); usadas = P.leerPalancaCampanaV478(x.palanca); return x; });
  const repiteForma = diez.some((x, i) => i > 0 && (x.forma.id === diez[i - 1].forma.id || (i > 1 && x.forma.id === diez[i - 2].forma.id)));
  const repiteActiva = diez.some((x, i) => i > 0 && x.activa.id === diez[i - 1].activa.id);
  ok(!repiteForma && !repiteActiva, `diez mensajes seguidos: ni la forma de sus dos últimos ni la activación del último (${diez.map(x => x.forma.id[0] + x.activa.id[0]).join(' ')})`);
  ok(new Set(diez.map(x => x.forma.id)).size >= 3, 'las formas se reparten (3 o más en diez)');
  ok(diez.every(x => x.forma.id !== 'diapago'), 'sin «hoy es su día de pago», la forma que abre con él no sale');
  ok(Array.from({ length: 8 }, (_, i) => P.elegirCampanaV478({ ...base, extension: 'detallado', diaPagoHoy: true, semilla: 'c' + i })).some(x => x.forma.id === 'diapago'), 'con su día de pago hoy, la que abre con él sí puede salir');

  // ── B · el prompt ─────────────────────────────────────────────────────
  console.log('\nB · el prompt');
  const filas = [];
  for (const k of MATRIZ) filas.push({ k, j: await soloPrompt(crudoDe({ hoja: k.hoja, cli: cliente(k.cli || {}) })) });
  const fila = id => filas.find(f => f.k.id === id).j;
  const ademas = j => { const s = j.systemPrompt || ''; const i = s.indexOf('## Además'); return i < 0 ? '' : s.slice(i, s.indexOf('\n## ', i + 3) < 0 ? undefined : s.indexOf('\n## ', i + 3)); };
  const V477 = /le dices lo que tienes autorizado para su cuenta \(abajo\), en su propia oración/;
  for (const id of ['campana/corto/media', 'pax-liquida/detallado', 'pax-liquida/normal']) {
    const j = fila(id);
    ok(V477.test(ademas(j)) && !campanaDe(j).length && !(j.gestor || {}).campanaAngel && !ACTIVAS.some(a => (j.systemPrompt || '').includes(a)), `${id}: lo autorizado en una oración, como la v477`);
  }
  for (const id of ['campana/normal/suave', 'campana/normal/media', 'campana/normal/alta']) {
    const j = fila(id), a = ademas(j), g = j.gestor || {};
    ok(!V477.test(a) && /le explicas la campaña de regularización/.test(a) && /dos o tres oraciones/.test(a) && !/Cómo va este mensaje/.test(a) && !/una cifra junto a la otra/.test(a)
       && g.campanaAngel && ACTIVAS.includes(g.campanaAngel.activa) && a.includes(`tal cual: «${g.campanaAngel.activa}»`) && (g.literales || []).includes(g.campanaAngel.activa),
       `${id}: la campaña en dos o tres oraciones y la activación tal cual (en la revisión, lo que va tal cual)`);
  }
  for (const id of ['campana/detallado/suave', 'campana/detallado/media', 'campana/detallado/alta']) {
    const j = fila(id), a = ademas(j), g = j.gestor || {};
    const forma = (P.FORMAS_V478 || []).find(f => f.id === (g.campanaAngel || {}).forma);
    ok(forma && a.includes(`Cómo va este mensaje: ${forma.txt}`) && a.includes('su atraso, *$6,229*, y con la campaña, *$2,943*') && campanaDe(j).length === 1,
       `${id}: la forma (${forma && forma.id}), las cifras juntas y la palanca`, campanaDe(j).join());
    const conAlta = id.endsWith('/alta') && (g.literales || []).some(l => /moratorios|bur[oó]/.test(l) && l !== P.RIESGO_V478);
    ok(conAlta ? !(g.literales || []).includes(P.RIESGO_V478) : ((g.literales || []).includes(P.RIESGO_V478) && a.includes(P.RIESGO_V478)),
       `${id}: con 36 días, los moratorios tal cual (con Alta y su consecuencia, solo la de Alta)`);
    ok((g.prohibir || []).some(x => x.src === P.AHORRO_V478_SRC && !x.forma), `${id}: la revisión prohíbe calcular el ahorro (de fondo)`);
  }
  ok(['campana/normal/alta', 'campana/detallado/alta'].every(id => /quede su pago de la campaña, \*\$2,943\*/.test(fila(id).systemPrompt || '') && !/quede su pago de \*\$6,229\*/.test(fila(id).systemPrompt || ''))
     && /quede su pago de \*\$6,229\*/.test(fila('campana/corto/alta').systemPrompt || ''),
     'Alta con la campaña pide lo de la campaña ($2,943), no su atraso (con el modelo real pedía los $6,229); en Corto, como la v477');
  const lg = id => (fila(id).gestor || {}).largoAngel || [0, 0];
  ok(lg('campana/detallado/media')[0] > lg('campana/normal/media')[0] && lg('campana/normal/media')[0] > lg('campana/corto/media')[0], `el largo crece con la Extensión (${['corto', 'normal', 'detallado'].map(e => lg('campana/' + e + '/media').join('–')).join(' · ')})`);
  const pocoJ = fila('campana/poco-atraso/detallado'), pg = pocoJ.gestor || {};
  ok(/con la campaña su cuenta queda al corriente|su cuenta queda al corriente \(dilo/.test(ademas(pocoJ)) && !(pg.literales || []).includes(P.RIESGO_V478)
     && ademas(pocoJ).includes('su pago sugerido, *$1,720*, y con la campaña, *$1,384*') && (pg.cifrasExtra || []).includes('1720'),
     'con 12 días y la campaña casi igual a su atraso: contra su sugerido ($1,720, que vCifras deja pasar) y que queda al corriente', JSON.stringify(pg.cifrasExtra));
  const sinM = fila('campana/sin-monto/detallado');
  ok(!/una cifra junto a la otra, sin restarlas ni decir cuánto se ahorra: su atraso/.test(ademas(sinM)), 'sin el monto (la casilla apagada), no compara contra su atraso');
  ok(/le explicas la campaña/.test(ademas(fila('campana/no-se-si-pago/detallado'))), '«No sé si ya pagó» con Detallado: también la campaña explicada');
  ok(!campanaDe(fila('sin-oferta/detallado')).length && !/campaña/i.test(ademas(fila('sin-oferta/detallado'))), 'sin oferta: nada de la campaña');
  // La cadena y el arrastre de la palanca.
  const memDe = val => ({ 'iaPalancas:-KV478': JSON.stringify([['angel-ej:p24.p19.p04.@hrykc', P.PALANCA_CAMPANA_V478 + val]]) });
  const sigue = await soloPrompt(crudoDe({ hoja: { extension: 'detallado' }, memoria: memDe('abre.corrido|sola') }));
  const u = P.leerPalancaCampanaV478((campanaDe(sigue)[0] || '').slice(P.PALANCA_CAMPANA_V478.length));
  ok(u.f.slice(0, 2).join('.') === 'abre.corrido' && !['abre', 'corrido'].includes(u.f[2]) && u.a && u.a !== 'sola', 'con la palanca de sus últimos (abre, corrido · sola): otra forma y otra activación', JSON.stringify(sigue.palancas));
  const arrastra = await soloPrompt(crudoDe({ hoja: { oferta: '' }, memoria: memDe('abre.corrido|sola') }));
  ok(campanaDe(arrastra).join() === P.PALANCA_CAMPANA_V478 + 'abre.corrido|sola', 'sin campaña, la palanca de la campaña se arrastra', JSON.stringify(arrastra.palancas));

  // ── C · la revisión ───────────────────────────────────────────────────
  console.log('\nC · la revisión');
  const opcionesDe = (crudo, gestor) => {
    const { entrada } = E.desdeCrudoIA(crudo);
    const receta = AP.recetaDelTelefono(entrada);
    const extra = Array.isArray(gestor.cifrasExtra) ? gestor.cifrasExtra : [];
    return { ...receta.opciones, gestor, cifrasEsperadas: [...(receta.opciones.cifrasEsperadas || []), ...extra], ...(extra.length ? { permitirCifras: true } : {}),
             lineasEsperadas: 0, situacion: receta.opciones.situacion || (entrada.opciones || {}).etapa };
  };
  const criticos = gr => (gr.criticos || []).map(r => r.id + ': ' + String(r.detalle || '').slice(0, 260)).join(' | ');
  const crudoD = crudoDe({ hoja: { extension: 'detallado' } });
  const jD = await soloPrompt(crudoD), gD = jD.gestor, sys = jD.systemPrompt || '';
  const ent = (sys.match(/Empieza así, tal cual \(es [^)]*\): «([^»]+)»/) || [])[1] || 'Buenos días. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca.';
  const oferta = (gD.cierreAngel || {}).oferta || '';
  const desp = (gD.cierreAngel || {}).despedida || 'Que tenga un excelente día.';
  const lit = (gD.literales || []).filter(l => l !== oferta);
  const RELLENO = ['Por aquí mismo me puede contestar cuando lo vea.', 'En cuanto me conteste lo reviso con calma.', 'Con su respuesta dejo anotado lo que corresponde.',
    'Así sé cómo organizar el resto de mi día.', 'Con eso tengo todo claro.', 'Con eso su cuenta queda bien registrada.'];
  const palabras = x => String(x || '').split(/\s+/).filter(Boolean).length;
  const armar = (medio, { sinActiva = false } = {}) => {
    const o = [ent, `Su cuenta *#${CUENTA}* todavía me aparece con *$6,229* de atraso.`, 'Si ya pagó, mándeme su comprobante para revisarlo.',
      'Para su cuenta le tengo autorizada una campaña de regularización: con *$2,943* queda cubierto todo lo atrasado y también el pago de la siguiente semana.', ...medio,
      ...lit.filter(l => !(sinActiva && ACTIVAS.includes(l)))];
    const fin = [oferta, desp].filter(Boolean).join(' ');
    let k = 0;
    while (gD.largoAngel && k < RELLENO.length && palabras(o.join(' ') + ' ' + fin) < gD.largoAngel[0] + 3) o.splice(3, 0, RELLENO[k++]);
    return o.join(' ') + ' ' + fin;
  };
  const opc = opcionesDe(crudoD, gD);
  const bueno = armar(['Su atraso es de *$6,229*, y con la campaña son *$2,943*.']);
  const gr = G.validarSalidaIA(bueno, opc);
  ok(!(gr.criticos || []).length, 'el mensaje que obedece (las cifras juntas, los moratorios y la activación tal cual) pasa la revisión', criticos(gr) + ' · ' + bueno);
  const ahorra = G.validarSalidaIA(armar(['Su atraso es de *$6,229*, y con la campaña son *$2,943*: se ahorra una buena parte.']), opc);
  negativa((ahorra.criticos || []).length > 0, '«se ahorra» sale rojo', criticos(ahorra));
  const mitad = G.validarSalidaIA(armar(['Con la campaña paga menos de la mitad de lo que debe.']), opc);
  negativa((mitad.criticos || []).length > 0, '«la mitad» sale rojo', criticos(mitad));
  const resta = G.validarSalidaIA(armar(['Con la campaña son *$3,286* menos que su atraso.']), opc);
  negativa((resta.criticos || []).length > 0, 'la resta escrita ($3,286) sale rojo', criticos(resta));
  const sinA = armar(['Su atraso es de *$6,229*, y con la campaña son *$2,943*.'], { sinActiva: true });
  const grSin = G.validarSalidaIA(sinA, opc);
  negativa((grSin.criticos || []).length > 0, 'sin la activación sale rojo', criticos(grSin));
  const arr = P.repararTextoAngel(sinA, gD);
  const grArr = G.validarSalidaIA(arr.texto, opc);
  ok(arr.cambios.some(x => /activación de la campaña/.test(x)) && !(grArr.criticos || []).length && arr.texto.indexOf(gD.campanaAngel.activa) < arr.texto.indexOf(oferta),
     'el arreglo pone la activación antes de la oferta de pasar y el mensaje pasa', criticos(grArr) + ' · ' + arr.cambios.join(', '));
}

// ── D · el interruptor ────────────────────────────────────────────────
console.log('\nD · el interruptor (CONVAU_CAMPANA=apagado)');
function matriz(env) {
  const s = spawnSync(process.execPath, ['--no-warnings', AQUI, '--matriz'], { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (s.status !== 0) return { error: (s.stderr || s.stdout || '').slice(0, 600) };
  return { filas: s.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
}
const apa = matriz({ CONVAU_CAMPANA: 'apagado' }), enc = matriz({ CONVAU_CAMPANA: '' });
if (apa.error || enc.error) ok(false, 'no se pudo correr la matriz: ' + (apa.error || enc.error));
else {
  const conCampana = apa.filas.filter(f => /le explicas la campaña/.test(f.sys || '') || (f.palancas || []).some(x => String(x).startsWith('angel-campana:')) || (f.gestor && f.gestor.campanaAngel)).map(f => f.id);
  ok(apa.filas.length === MATRIZ.length && !conCampana.length, 'apagado: nada de la campaña en ningún prompt (la v477)', conCampana.join(' '));
  const cambia = enc.filas.filter((f, i) => JSON.stringify(f) !== JSON.stringify(apa.filas[i])).map(f => f.id);
  const deben = MATRIZ.filter(k => /^campana\/(?:normal|detallado|sin-monto|no-se-si-pago|poco-atraso)/.test(k.id)).map(k => k.id);
  ok(deben.every(id => cambia.includes(id)) && cambia.every(id => deben.includes(id)),
     `encendido, cambian solo los ${deben.length} de campaña en Normal y Detallado (Corto, la oferta que no es campaña y sin oferta, iguales byte por byte)`, cambia.join(' '));
  // La v477 de verdad: el prompt apagado lleva la oración de lo autorizado.
  negativa(apa.filas.filter(f => /^campana\/(?:normal|detallado)\//.test(f.id)).every(f => /le dices lo que tienes autorizado para su cuenta \(abajo\), en su propia oración/.test(f.sys || '')),
           'apagado, la campaña vuelve a ir en una oración (B saldría rojo)');
}

console.log(`\n${comprobaciones} comprobaciones · ${problemas} problemas`);
process.exit(problemas ? 1 : 0);
