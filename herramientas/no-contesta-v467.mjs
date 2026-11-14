// ─────────────────────────────────────────────────────────────────────
// no-contesta-v467.mjs — v467: «no contesta» sale solo de la nota del gestor;
// contar sus mensajes en la memoria ya no lo hace. Sin red.
//
// Angel (9-oct), al ver cómo registra la app los intentos: la app casi nunca
// sabe si el cliente contestó (solo con Negociar, cuando pega lo que le dijo).
// Hasta la v466, dos mensajes suyos seguidos en la memoria de ese número (30
// días) ya eran «no contesta»: al modelo se le decía «No contestó tus últimos
// mensajes» aunque el cliente le contestara por WhatsApp, y se perdían el buen
// trato de la nota y «él te pidió que le escribieras». «Sí, mételo en la v467».
// (NO_CONTESTA_DE_LA_NOTA en netlify/lib/prompt-gestor.mjs.) Esto comprueba:
//   A · la regla (casoGestorIA): con 2, 3 o 12 mensajes «sin respuesta» en la
//       memoria, en la ficha y en el número libre, el cliente es 'normal'; con
//       la nota que lo dice («no contestó los de ayer», «lleva 3 sin abrir»),
//       'noContesta'; «se molesta» y el que batalla para pagar ya no los tapa
//       la memoria
//   B · el prompt con sus ejemplos: por el servidor (armar-prompt), con sus
//       mensajes de la semana en la memoria y sin nota, nada de «No
//       contestó…»; y el prompt, el user y la revisión son los MISMOS, byte por
//       byte, que sin el conteo de la memoria
//   C · con la nota de silencio, «no contesta» sí sale, y con su fecha si la
//       nota la trae («Le escribiste ayer…»)
//   D · lo que la memoria tapaba: con 2 en la memoria, el buen trato de la nota
//       («Lo que sabes de él») y «Como me pidió, le escribo…» se quedan
//   E · el segundo mensaje del día no cambia: con el primero de hace 30 min,
//       segundo mensaje; con el de hace 10, primero
//   F · el interruptor: con CONVAU_NOCONTESTA=apagado, A, B y D salen rojo (la
//       memoria vuelve a hacer «no contesta»); encendido, la matriz cambia solo
//       donde la memoria contaba 2 o más; y con la historia de git (sin
//       --sin-historia), apagado = la v466 byte por byte
// y negativas que TIENEN que salir rojo.
//
// Uso: node herramientas/no-contesta-v467.mjs [--sin-historia]   (sale con 1 si algo falla)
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
// Jueves 8 de octubre de 2026 en Monterrey (UTC−6). Lo que la memoria de ese
// teléfono tiene de él: sus mensajes de la semana, sin respuesta (si el cliente
// le contestó por WhatsApp, la memoria no lo sabe).
const aLas = (fecha, hora) => Date.parse(fecha + 'T00:00:00-06:00') + Math.round(hora * 3600e3);
const LUN = '2026-10-05', MAR = '2026-10-06', MIE = '2026-10-07', JUE = '2026-10-08';
const TEL = '8345550001', CUENTA = '01-01-09300-1774740';
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', presion: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor', cifra: 'requerido',
               escena: 'visita', resultado: 'hoy', contexto: '', oferta: '', telContacto: '', lineas: '', montoManual: '1250', atraso: '', pagoSugerido: '' };
const cliente = (extra = {}) => ({ nombre: 'FRANCISCO JAVIER RAMIREZ LUNA', numCliente: CUENTA, cuotaSemanal: 1250, numeroPagos: 52, pagosRealizados: 9, tipo: '',
                                    fechaInicio: '2026-01-05', calidadPagoManual: 'buena', telefono: TEL, diaPago: 'Lunes', ...extra });
const SUYO = `Hola, buenas tardes, señor Francisco. Soy Angel Ubaldo, de Banco Azteca. Le escribo para darle seguimiento a su cuenta #${CUENTA}, que todavía me aparece con $1,250 pendientes. Si ya realizó su pago, mándeme el comprobante; si no, dígame si hoy puede realizar su pago de $1,250 y paso a su domicilio a recibirlo. Que tenga una excelente tarde.`;
const g = ms => ({ quien: 'gestor', texto: SUYO, fecha: ms });
const MEM = {
  nada: [],
  dos: [g(aLas(LUN, 10)), g(aLas(MAR, 10.5))],
  tres: [g(aLas(LUN, 10)), g(aLas(MAR, 10.5)), g(aLas(MIE, 12))],
  // Uno cada dos días, 24 días hacia atrás (la memoria guarda 30).
  doce: Array.from({ length: 12 }, (_, i) => g(aLas(JUE, 10) - (12 - i) * 2 * 24 * 3600e3)),
  // Contestó (lo pegó en Negociar) entre los dos: uno sin respuesta.
  contesto: [g(aLas(LUN, 10)), { quien: 'cliente', texto: 'Sí, el viernes le pago', fecha: aLas(LUN, 11) }, g(aLas(MAR, 10.5))],
  // Hoy, con las 11:00 de ahora: el primero hace 30 y hace 10 minutos.
  hoy30: [g(aLas(JUE, 10.5))],
  hoy10: [g(aLas(JUE, 10 + 50 / 60))],
};
const K_HIST = 'iaHistorial:tel:' + TEL;
const memoriaDe = turnos => ({ [K_HIST]: turnos.length ? JSON.stringify(turnos) : null });
const crudoDe = ({ cli = cliente(), hoja = {}, ahora = aLas(JUE, 11), turnos = [], clave = '-KV467' } = {}) =>
  ({ v: 1, tipo: 'cobranza', cliente: cli, clave, hoja: { ...HOJA, ...hoja, ...(hoja.tono ? { presion: hoja.tono } : {}) },
     gestor: { nombre: 'Angel Ubaldo', zona: 'America/Monterrey', ahora }, memoria: memoriaDe(turnos), compromisos: {}, build: 'no-contesta-v467' });
// «Un número libre» (su nota es `detalle`), al mismo teléfono.
const crudoLibre = ({ detalle = '', turnos = [], ahora = aLas(JUE, 11) } = {}) =>
  ({ v: 1, tipo: 'libre', gestor: { nombre: 'Angel Ubaldo', ahora }, memoria: memoriaDe(turnos),
     hoja: { nombre: 'Juan Carlos Mendoza', telefono: TEL, detalle, lineas: '', monto: '600', dias: '', cuenta: '', oferta: '',
             escena: 'visita', resultado: 'hoy', presion: 'media', relacion: 'deudor', solucion: 'auto', extension: 'normal' } });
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
    E: await import(de(raiz, 'www/ia-entrada.js')),
    EJ: await import(de(raiz, 'netlify/lib/ejemplos-angel.mjs')),
    AP: await import(de(raiz, 'netlify/functions/armar-prompt.mjs')),
  };
}
async function soloPrompt(AP, crudo) {
  const r = await conReloj(crudo.gestor.ahora, () => AP.handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, solo_prompt: true }) }));
  return JSON.parse(r.body);
}

// ── La matriz (F): chips × lo que tiene la memoria ───────────────────
const MATRIZ = [];
for (const tono of ['suave', 'media', 'alta']) for (const [id, hoja, turnos, hora] of [
  ['sin-memoria', {}, MEM.nada, 11], ['dos', {}, MEM.dos, 11], ['tres', {}, MEM.tres, 11], ['doce', {}, MEM.doce, 11],
  ['contesto', {}, MEM.contesto, 11], ['dos-nosabe', { etapa: 'seguimiento' }, MEM.dos, 11], ['dos-noche', {}, MEM.dos, 20],
  ['dos-buen', { contexto: 'siempre cumple, es buen cliente' }, MEM.dos, 11], ['dos-pidio', { contexto: 'Me pidió contactarla hoy' }, MEM.dos, 11],
  ['dos-silencio', { contexto: 'no contesto los de ayer' }, MEM.dos, 11], ['hoy30', {}, MEM.hoy30, 11], ['hoy10', {}, MEM.hoy10, 11],
  ['dos-dialogo', { etapa: 'dialogo' }, MEM.dos, 11], ['dos-notificacion', { etapa: 'notificacion' }, MEM.dos, 11]])
  MATRIZ.push({ id: id + '/' + tono, hoja: { ...hoja, tono }, turnos, hora });
// Lo que la v467 tiene que dejar igual: la memoria no cuenta 2 o más, o la nota
// ya dice que no contesta. Y lo que tiene que cambiar: la memoria contaba 2 o
// más en el cobro (el diálogo y la notificación se enseñan, no se exigen).
const IGUALES = /^(?:sin-memoria|contesto|dos-silencio|hoy30|hoy10)\//;
const CAMBIAN = /^(?:dos|tres|doce|dos-nosabe|dos-noche|dos-buen|dos-pidio)\//;

if (process.argv[2] === '--matriz') {
  process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'prueba-sin-red';
  const M = await cargar(process.argv[3]);
  for (const k of MATRIZ) {
    const j = await soloPrompt(M.AP, crudoDe({ hoja: k.hoja, turnos: k.turnos, ahora: aLas(JUE, k.hora) }));
    process.stdout.write(JSON.stringify({ id: k.id, sys: j.systemPrompt, user: j.userPrompt, gestor: j.gestor }) + '\n');
  }
  // Antes de salir, que llegue todo lo escrito: con la salida a una tubería (spawnSync, el CI), process.exit() corta lo que quedó en cola (v476: banco-angel daba 18 de 175 casos con la máquina cargada).
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// ── Lo común ──────────────────────────────────────────────────────────
const sinHistoria = process.argv.includes('--sin-historia');
// (F: A, B y D aunque el interruptor esté apagado, para que salgan rojo.)
const forzar = process.argv.includes('--forzar-reglas');
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'prueba-sin-red';
const { P, E, EJ, AP } = await cargar(RAIZ);
let comprobaciones = 0, problemas = 0;
const bien = m => { comprobaciones++; console.log('  ✓ ' + m); };
const mal = m => { comprobaciones++; problemas++; console.log('  ✗ ' + m); };
const ok = (cond, m, detalle) => cond ? bien(m) : mal(m + (detalle ? ' · ' + detalle : ''));
const negativa = (salioRojo, m, detalle) => ok(salioRojo, 'negativa: ' + m, detalle);
const NC = P.NO_CONTESTA_DE_LA_NOTA;
const reglas = NC || forzar;
if (!reglas) console.log('· NO_CONTESTA_DE_LA_NOTA está apagado en este proceso (CONVAU_NOCONTESTA=apagado o el interruptor en false): solo se prueba lo que no cambia (C, E) y el interruptor (F).');

const tipoDe = crudo => {
  const { entrada } = E.desdeCrudoIA(crudo);
  const c = P.casoGestorIA(entrada, { ahora: new DateReal(crudo.gestor.ahora) });
  return { tipo: c ? c.tipo : '(sin caso)', sr: Number((entrada.memoria || {}).sinRespuesta || 0) };
};
const NO_CONTESTO = /No contestó tus? últimos? mensajes?|que sea fácil contestarte/;

// ── A · la regla ──────────────────────────────────────────────────────
console.log('\nA · la regla: la memoria ya no hace «no contesta»; la nota, sí');
if (reglas) {
  for (const n of ['dos', 'tres', 'doce']) {
    const r = tipoDe(crudoDe({ turnos: MEM[n] }));
    ok(r.sr === MEM[n].length && r.tipo === 'normal', `ficha · ${MEM[n].length} mensajes «sin respuesta» en la memoria: normal, no «no contesta»`, `${r.sr} · ${r.tipo}`);
  }
  const rl = tipoDe(crudoLibre({ turnos: MEM.dos }));
  ok(rl.sr === 2 && rl.tipo === 'normal', 'número libre · 2 «sin respuesta» en la memoria: normal', `${rl.sr} · ${rl.tipo}`);
  const bat = tipoDe(crudoDe({ cli: cliente({ calidadPagoManual: 'batallozo' }), turnos: MEM.dos }));
  ok(bat.tipo === 'noPuede', 'al que batalla para pagar, con 2 en la memoria: «le cuesta pagar» (la v466 lo tapaba con «no contesta»)', bat.tipo);
}
{
  const mol = tipoDe(crudoDe({ hoja: { contexto: 'se molesta cuando le escribo' }, turnos: MEM.dos }));
  ok(mol.tipo === 'molesto', '«se molesta cuando le escribo», con 2 en la memoria: le molesta', mol.tipo);
  for (const [nota, m] of [['no contesto los de ayer', MEM.nada], ['lleva 3 sin abrir', MEM.dos], ['No me contestó la última vez', MEM.tres]]) {
    const r = tipoDe(crudoDe({ hoja: { contexto: nota }, turnos: m }));
    ok(r.tipo === 'noContesta', `la nota «${nota}»${m.length ? ` (con ${m.length} en la memoria)` : ' (sin memoria)'}: no contesta`, r.tipo);
  }
  const rln = tipoDe(crudoLibre({ detalle: 'no contesto los de ayer' }));
  ok(rln.tipo === 'noContesta', 'número libre · la nota «no contestó los de ayer»: no contesta', rln.tipo);
}

// ── B · el prompt ─────────────────────────────────────────────────────
console.log('\nB · el prompt con sus ejemplos: sin «No contestó…», y el mismo que sin el conteo');
async function armarDirecto(crudo, sinConteo) {
  const { entrada } = E.desdeCrudoIA(crudo);
  const e = sinConteo ? { ...entrada, memoria: Object.fromEntries(Object.entries(entrada.memoria || {}).filter(([k]) => k !== 'sinRespuesta')) } : entrada;
  const r = await conReloj(crudo.gestor.ahora, () => EJ.armarGestorConEjemplos(e, { ahora: new DateReal(crudo.gestor.ahora), crudo }));
  return r ? JSON.stringify({ sys: r.systemPrompt, user: r.userPrompt, gestor: r.gestor }) : '(sin prompt)';
}
if (reglas) {
  const casos = [];
  for (const tono of ['suave', 'media', 'alta']) for (const etapa of ['visita', 'seguimiento']) for (const n of ['dos', 'tres', 'doce']) casos.push({ tono, etapa, n, id: `${n}/${etapa}/${tono}` });
  const conAviso = [], distintos = [], vacios = [];
  for (const k of casos) {
    const crudo = crudoDe({ hoja: { tono: k.tono, etapa: k.etapa }, turnos: MEM[k.n] });
    const j = await soloPrompt(AP, crudo);
    if (!j.systemPrompt || !j.gestor) vacios.push(k.id);
    else if (NO_CONTESTO.test(j.systemPrompt)) conAviso.push(k.id);
    const con = await armarDirecto(crudo, false), sin = await armarDirecto(crudo, true);
    if (con === '(sin prompt)' || con !== sin) distintos.push(k.id);
  }
  ok(!vacios.length, `por el servidor (armar-prompt): los ${casos.length} salen con el prompt del gestor`, vacios.join(' '));
  ok(!conAviso.length, `con 2, 3 o 12 de sus mensajes en la memoria y sin nota: ningún «No contestó…» ni «que sea fácil contestarte» (${casos.length} prompts)`, conAviso.join(' '));
  ok(!distintos.length, `el conteo de la memoria ya no mueve nada: prompt, user y revisión iguales byte por byte que sin él (${casos.length} casos)`, distintos.join(' '));
  const crudo0 = crudoDe({ turnos: MEM.dos });
  ok(await armarDirecto(crudo0, false) === await armarDirecto(crudo0, false), 'la comparación vale: el mismo caso dos veces da lo mismo (sin azar)');
}

// ── C · la nota sí lo dice ────────────────────────────────────────────
console.log('\nC · la nota sí hace «no contesta», con su fecha si la trae');
{
  const j1 = await soloPrompt(AP, crudoDe({ hoja: { contexto: 'no contesto los de ayer' }, turnos: MEM.dos }));
  ok(/Le escribiste ayer: puedes decirlo una vez/.test(j1.systemPrompt || ''), 'la nota «no contestó los de ayer» (con 2 en la memoria): «Le escribiste ayer: puedes decirlo una vez…»');
  const j2 = await soloPrompt(AP, crudoDe({ hoja: { contexto: 'No me contestó la última vez' } }));
  ok(/No contestó tus últimos mensajes/.test(j2.systemPrompt || ''), 'la nota «No me contestó la última vez» (sin memoria): «No contestó tus últimos mensajes…»');
  const j3 = await soloPrompt(AP, crudoDe());
  negativa(!NO_CONTESTO.test(j3.systemPrompt || '') && NO_CONTESTO.test(j2.systemPrompt || ''), 'el detector distingue: sin nota y sin memoria no sale, con la nota sí');
}

// ── D · lo que la memoria tapaba ──────────────────────────────────────
console.log('\nD · con 2 en la memoria, el buen trato y «Como me pidió» se quedan');
if (reglas) {
  const jb = await soloPrompt(AP, crudoDe({ hoja: { contexto: 'siempre cumple, es buen cliente' }, turnos: MEM.dos }));
  ok(/Lo que sabes de él, para decírselo una vez/.test(jb.systemPrompt || ''), 'la nota «siempre cumple, es buen cliente»: «Lo que sabes de él…» se queda');
  const jp = await soloPrompt(AP, crudoDe({ hoja: { contexto: 'Me pidió contactarla hoy' }, turnos: MEM.dos }));
  ok(/Como me pidió, le escribo/.test(jp.systemPrompt || ''), 'la nota «Me pidió contactarla hoy»: «Él te pidió que le escribieras… (Como me pidió, le escribo…)» se queda');
}

// ── E · el segundo mensaje del día ────────────────────────────────────
console.log('\nE · el segundo mensaje del día no cambia');
{
  const SEG = P.PIDE_REQUERIDO ? /Le sigues dando seguimiento a su cuenta/ : /Sigues en tu ruta por su zona/;
  const j30 = await soloPrompt(AP, crudoDe({ turnos: MEM.hoy30 }));
  const j10 = await soloPrompt(AP, crudoDe({ turnos: MEM.hoy10 }));
  ok(SEG.test(j30.systemPrompt || ''), 'hoy ya le mandó el primero hace 30 min: segundo mensaje');
  ok(!!j10.systemPrompt && !SEG.test(j10.systemPrompt), 'hace 10 min: primer mensaje (quizá no se envió)');
  ok(!NO_CONTESTO.test(j30.systemPrompt || ''), 'el segundo mensaje tampoco lleva «No contestó…» (uno solo en la memoria)');
}

// ── F · el interruptor y la v466 ──────────────────────────────────────
if (!forzar) {
  console.log('\nF · el interruptor (CONVAU_NOCONTESTA=apagado) y la v466');
  const r = spawnSync(process.execPath, ['--no-warnings', AQUI, '--forzar-reglas', '--sin-historia'],
                      { env: { ...process.env, CONVAU_NOCONTESTA: 'apagado' }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const rojas = String(r.stdout || '').split('\n').filter(l => /^\s+✗/.test(l));
  negativa(r.status === 1 && rojas.length >= 9, `con el interruptor apagado, A, B y D salen rojo (${rojas.length} rojas: la memoria vuelve a hacer «no contesta»)`,
           rojas.length ? '' : String(r.stderr || r.stdout || '').slice(0, 400));
  function enProceso(args, env) {
    const s = spawnSync(process.execPath, ['--no-warnings', AQUI, ...args], { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    if (s.status !== 0) return { error: (s.stderr || s.stdout || '').slice(0, 600) };
    return { filas: s.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
  }
  const apa = enProceso(['--matriz', RAIZ], { CONVAU_NOCONTESTA: 'apagado' });
  const enc = enProceso(['--matriz', RAIZ], { CONVAU_NOCONTESTA: '' });
  if (apa.error || enc.error) mal('no se pudo correr la matriz: ' + (apa.error || enc.error));
  else {
    const n = MATRIZ.filter(k => /^(?:dos|tres|doce)\//.test(k.id)).length;
    const viejo = apa.filas.filter(f => /^(?:dos|tres|doce)\//.test(f.id) && /No contestó tus últimos mensajes/.test(f.sys || '')).length;
    ok(apa.filas.length === MATRIZ.length && viejo === n, `apagado: con 2, 3 o 12 en la memoria vuelve «No contestó tus últimos mensajes» (${viejo} de ${n})`);
    const cambia = enc.filas.filter((f, i) => JSON.stringify(f) !== JSON.stringify(apa.filas[i])).map(f => f.id);
    const sobran = cambia.filter(id => IGUALES.test(id));
    const faltan = MATRIZ.filter(k => CAMBIAN.test(k.id) && !cambia.includes(k.id)).map(k => k.id);
    ok(enc.filas.length === MATRIZ.length && !sobran.length,
       `encendido, nada cambia donde la memoria no cuenta 2 o más o la nota ya lo dice (${MATRIZ.filter(k => IGUALES.test(k.id)).length} prompts iguales a los de apagado)`, sobran.join(' '));
    negativa(!faltan.length, `encendido, cambia justo donde la memoria hacía «no contesta» (${MATRIZ.filter(k => CAMBIAN.test(k.id)).length} prompts: la comparación con la v466 distingue)`, faltan.join(' '));
    const otros = cambia.filter(id => !IGUALES.test(id) && !CAMBIAN.test(id));
    console.log(`  · diálogo y notificación con 2 en la memoria: ${otros.length ? 'cambian ' + otros.join(' ') : 'iguales (ahí «no contesta» no movía nada)'}`);
    if (sinHistoria) console.log('  · apagado = v466 byte por byte: necesita la historia de git (se corre sin --sin-historia)');
    else {
      try {
        // La v466: el padre del commit que agregó NO_CONTESTA_DE_LA_NOTA (antes del commit, HEAD).
        const agrego = execFileSync('git', ['-C', RAIZ, 'log', '--format=%H', '-S', 'NO_CONTESTA_DE_LA_NOTA', '--', 'netlify/lib/prompt-gestor.mjs'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).pop();
        const baseGit = agrego ? agrego + '^' : 'HEAD';
        const dir = mkdtempSync(join(tmpdir(), 'v466-'));
        execFileSync('bash', ['-c', `git -C "${RAIZ}" archive "${baseGit}" netlify www | tar -x -C "${dir}"`]);
        const v466 = enProceso(['--matriz', dir], {});
        rmSync(dir, { recursive: true, force: true });
        // (v477 · Contra la v466, con el cierre que ofrece pasar también apagado: CONVAU_CIERRE.)
        const apaH = enProceso(['--matriz', RAIZ], { CONVAU_NOCONTESTA: 'apagado', CONVAU_CIERRE: 'apagado' });
        const corto = execFileSync('git', ['-C', RAIZ, 'rev-parse', '--short', baseGit], { encoding: 'utf8' }).trim();
        if (v466.error) mal('no se pudo correr la matriz en la v466: ' + v466.error);
        else if (apaH.error) mal('no se pudo correr la matriz apagada con el cierre apagado: ' + apaH.error);
        else {
          const dif = apaH.filas.filter((f, i) => JSON.stringify(f) !== JSON.stringify(v466.filas[i])).map(f => f.id);
          ok(!dif.length && v466.filas.length === apaH.filas.length, `apagado = la v466 (${corto}) byte por byte en los ${apaH.filas.length} prompts (system, user y revisión)`, dif.join(' '));
          negativa(v466.filas.filter(f => /^(?:dos|tres|doce)\//.test(f.id) && /No contestó tus últimos mensajes/.test(f.sys || '')).length === n,
                   'la v466 sí decía «No contestó…» por la memoria (A, B y D saldrían rojo sobre ella)');
        }
      } catch (e) { console.log('  · sin historia de git utilizable (' + String(e.message || e).split('\n')[0] + '): se omite apagado = v466'); }
    }
  }
}

console.log(`\n${comprobaciones} comprobaciones · ${problemas} problemas`);
process.exit(problemas ? 1 : 0);
