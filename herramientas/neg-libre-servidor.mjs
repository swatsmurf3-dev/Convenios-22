#!/usr/bin/env node
/**
 * NEGOCIACIÓN Y NÚMERO LIBRE DE LA HOJA, ARMADOS EN EL SERVIDOR (v418)
 * =====================================================================
 *
 * POR QUÉ EXISTE
 * --------------
 * La hoja Mensaje genera con el panel v1 (ver _msgGenerar en index.html).
 * Hasta la v417, con el v1 la negociación (plantilla v1, escrita dentro
 * de ia-negociacion.js) y el número libre (Mensajes Directos) se armaban
 * y revisaban SOLO en el teléfono. Desde la v418, con
 * MENSAJE_CRUDO_SERVIDOR, van al servidor con los datos crudos, y el
 * servidor tiene que armar EL MISMO prompt v1 que armaba el teléfono —sin
 * cambiar una letra de la plantilla— y revisarlo con las mismas opciones.
 * Si no, el mensaje de siempre cambiaría sin que nadie lo notara.
 *
 * CÓMO LO COMPRUEBA — con los generadores DE VERDAD
 * -------------------------------------------------
 * Tres montajes, en procesos aparte, con TZ=America/Monterrey, el azar
 * sembrado y Gemini simulado:
 *   ANTES    www/ de la última versión sin MENSAJE_CRUDO_SERVIDOR (git):
 *            el teléfono arma, llama a gemini-proxy y revisa
 *   APAGADO  www/ de hoy con el interruptor en false
 *   CRUDO    www/ de hoy encendido: manda el `crudo` al handler REAL de
 *            armar-prompt, que arma, llama a Gemini y revisa
 * En CRUDO el azar se vuelve a sembrar justo antes del handler: así el
 * servidor sortea lo mismo que sorteó el teléfono en ANTES, y los
 * prompts se pueden comparar byte por byte.
 *
 *   A · APAGADO = ANTES en todo (llamadas a Gemini, texto, diagnóstico,
 *       avisos, memoria).
 *   B · CRUDO: la primera llamada a Gemini del servidor es la del teléfono
 *       de ANTES —mismo prompt de sistema, mismos turnos, mismos
 *       parámetros, mismo modelo—, y la segunda vuelta también (prompt +
 *       bloque de corrección).
 *   C · CRUDO: el gestor ve el mismo texto, los mismos avisos y el mismo
 *       diagnóstico del guardrail (salvo decir «servidor»); la memoria
 *       queda igual, palancas incluidas (v421: el teléfono las gira una vez,
 *       las del prompt que se usó; hasta la v420 giraba además las de su
 *       respaldo, y en un recado las guardaba con la llave del teléfono); el
 *       teléfono no llamó a gemini-proxy; el cuerpo es solo `crudo` + `final`;
 *       y en «Saber qué pasó» el número libre no manda los días de atraso,
 *       como la ficha (v421).
 *   D · negativos: una letra cambiada en la plantilla v1 TIENE que dar
 *       prompts distintos, y el número libre de la v420 (días en «Saber qué
 *       pasó») TIENE que mandarlos. (El camino 'libre' de armarCobranza se
 *       compara solo para contarlo: desde la v421 coincide con el del
 *       teléfono en lo que se sortea aquí.)
 *
 *     node herramientas/neg-libre-servidor.mjs .
 *     node herramientas/neg-libre-servidor.mjs . --sin-historia   (sin git: A omitida, B contra APAGADO)
 *     node herramientas/neg-libre-servidor.mjs . --casos 150      (por generador; 150 si no se dice)
 */
// v424: el número libre también sale con el prompt del gestor; aquí se compara
// el servidor contra el teléfono, que arma el prompt de siempre. El prompt del
// gestor tiene su propia prueba (prompt-gestor-prueba.mjs).
process.env.CONVAU_PROMPT_V3 = 'apagado';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, cpSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ESTE = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(ESTE), '..');
const MARCA = 'MENSAJE_CRUDO_SERVIDOR';
const DIA = 864e5;

function sembrado(n) {                                     // mulberry32
  let a = n >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Respuestas enlatadas (las de armar-final / final-en-el-telefono) ──
const R = t => ({ candidates: [{ content: { parts: [{ text: t }], role: 'model' }, finishReason: 'STOP' }] });
const FIRMA = '\nControla Mx | Gestor asignado';
const T = {
  negociacion: {
    limpia: 'Entiendo que le pagan hasta el viernes, señora Araceli. Si hoy puede adelantar una parte, yo gestiono que lo demás quede para el viernes. ¿Con qué cantidad podría apoyarse hoy?',
    rechazada: 'Mira Araceli, te entiendo, pero tu saldo es de $2,300. ¿Cuánto puedes dar hoy?' + FIRMA,
    corregida: 'Entiendo que le pagan hasta el viernes, señora Araceli. Con $2,500 de hoy yo gestiono que lo demás quede para el viernes. ¿Con qué cantidad podría apoyarse hoy?',
  },
  libre: {
    limpia: 'Buenas tardes, don Juan. Hoy paso por su domicilio para recibir su abono. ¿A qué hora lo encuentro?',
    rechazada: 'Qué tal Juan, te escribo porque tienes un atraso de $850 en tu cuenta. ¿Me dices cuándo pasas?',
    corregida: 'Buenas tardes, don Juan. Hoy paso por su domicilio para recibir el abono de $850 que tiene pendiente. ¿A qué hora lo encuentro?',
  },
};

function generarCasos(n, semilla, opc) {
  const r = sembrado(semilla);
  const uno = a => a[Math.floor(r() * a.length)];
  const entre = (a, b) => a + Math.floor(r() * (b - a + 1));
  const quiza = p => r() < p;
  const casos = [];
  for (let i = 0; i < n; i++) {
    const gen = i % 2 ? 'libre' : 'negociacion';
    const ahora = Date.UTC(2026, 8, 29, 18, 30) + entre(-40, 40) * DIA + entre(-600, 600) * 60000;
    const clave = '-N' + Math.floor(r() * 36 ** 8).toString(36);
    const tel = uno(['8341600611', '8341234567', '834 160 0611']);
    const esRuta = quiza(0.2);
    const np = esRuta ? undefined : uno([20, 30, 52, '52']);
    const cliente = {
      nombre: uno(['ARACELI MARTINEZ SOLIS', 'JUAN PEREZ LOPEZ', 'MARTINEZ SOLIS ARACELI', 'KENIA']),
      numCliente: uno(['01-01-07604-44859523', '', '0139-02720-4774']),
      telefono: tel, tipo: esRuta ? 'ruta' : '',
      ...(np !== undefined ? { numeroPagos: np, pagosRealizados: entre(0, Number(np)), cuotaSemanal: uno([304, '450', 0]) } : {}),
      diaPago: uno(['Sábado', 'Lunes']), fechaInicio: '2026-0' + entre(1, 8) + '-0' + entre(1, 9),
      historialPagos: [{ fecha: '3/8/2026', monto: 304 }, { fecha: '17/8/2026', monto: 304 }].slice(0, entre(0, 2)),
      ...(quiza(0.1) ? { calidadPagoManual: 'batallozo' } : {}),
    };
    const turnos = () => JSON.stringify([
      { quien: 'cliente', texto: 'le pago el viernes', fecha: ahora - entre(0, 40) * DIA },
      { quien: 'gestor', texto: 'Buenas tardes, paso hoy por su abono de $500.', fecha: ahora - entre(0, 40) * DIA },
    ].slice(0, entre(0, 2)));
    const variedad = () => JSON.stringify({ a: ['Buenas tardes señora NOMBRE (cuenta)'].slice(0, entre(0, 1)), c: ['¿Me confirma a qué hora?'].slice(0, entre(0, 1)) });
    const memoria = {};
    const tel10 = tel.replace(/\D/g, '').slice(-10);
    let hoja;
    if (gen === 'negociacion') {
      hoja = {
        entrada: uno(['me pagan hasta el viernes', 'ya pagué ayer en la tienda', 'no tengo, está muy difícil', '', 'eso es un robo, no debo eso']),
        extension: uno(opc.extNeg), monto: quiza(0.6), montoManual: uno(['', '2500', '1,800', '$900']),
        ofertaPax: uno(['', '', 'Liquida con 1800']),
      };
      if (quiza(0.5)) memoria[`iaPrevMsg:${clave}:negociacion`] = 'Entiendo su situación, le propongo un abono.';
      if (quiza(0.5)) memoria['iaVar:neg'] = variedad();
      if (quiza(0.6)) memoria['iaHistorial:tel:' + tel10] = turnos();
    } else {
      const relacion = quiza(0.2) ? 'referencia' : 'deudor';
      hoja = {
        nombre: uno(['JUAN PEREZ LOPEZ', 'Rosa']), telefono: uno(['8341234567', '834 123 4567']),
        detalle: uno(['', 'no ha contestado los de ayer', 'es su hermana']),
        lineas: uno(['', '', '5', '8']), monto: uno(['', '850', '1,200']), dias: uno(['', '9', '40']),
        cuenta: uno(['', '0139-02720-4774']), oferta: uno(['', 'Liquida con $3,320 hoy']),
        escena: uno(['visita', 'seguimiento', 'notificacion', 'dialogo']), resultado: uno(opc.objetivos),
        presion: uno(['suave', 'media', 'alta']), relacion,
        solucion: uno(opc.soluciones), extension: uno(opc.extensiones),
      };
      const t10 = hoja.telefono.replace(/\D/g, '').slice(-10);
      if (quiza(0.5)) memoria[`iaPrevMsg:dir:${t10}:directo`] = 'Buenas tardes, le escribo por su abono.';
      if (quiza(0.5)) memoria['iaVar:' + (relacion === 'referencia' ? 'recado' : 'dir')] = variedad();
      if (quiza(0.6)) memoria['iaHistorial:tel:' + t10] = turnos();
      if (quiza(0.5)) memoria['iaPalancas:' + (relacion === 'referencia' ? 'recado' : 'tel:' + t10)] = JSON.stringify([['avance']]);
    }
    const guion = uno(['limpia', 'corrige', 'corrige']);
    const textos = T[gen];
    casos.push({ i, gen, ahora, clave, cliente, hoja, memoria, semilla: semilla * 104729 + i,
      pasos: guion === 'limpia' ? [R(textos.limpia), R(textos.corregida)] : [R(textos.rechazada), R(textos.corregida)] });
  }
  return casos;
}

// ═════════════════════════════════════════════════════════════════════
// EL HIJO: un montaje sobre todos los casos
// ═════════════════════════════════════════════════════════════════════
async function hijo(wwwDir, urlHandler, archivoCasos, archivoSalida, resembrar) {
  const casos = JSON.parse(readFileSync(archivoCasos, 'utf8'));
  console.log = () => {}; console.info = () => {}; console.warn = () => {}; console.error = () => {}; console.debug = () => {};
  let FIJO = Date.now();
  const DateReal = Date;
  globalThis.Date = class extends DateReal {
    constructor(...a) { if (a.length) super(...a); else super(FIJO); }
    static now() { return FIJO; }
  };
  const nada = () => trampa;
  const trampa = new Proxy(nada, {
    get(_, k) {
      if (k === Symbol.toPrimitive || k === 'toString' || k === 'valueOf') return () => '';
      if (k === Symbol.iterator) return function* () {};
      if (k === 'then') return undefined;
      if (k === 'length') return 0;
      return trampa;
    },
    set() { return true; }, has() { return true; },
    apply() { return trampa; }, construct() { return trampa; },
  });
  const elementos = new Map();
  const crearElemento = id => {
    const d = { id, value: '', textContent: '', innerHTML: '', disabled: false, checked: false, style: {}, dataset: {} };
    return new Proxy(d, {
      get(t, k) {
        if (k in t) return t[k];
        if (k === 'classList') return { add() {}, remove() {}, toggle() {}, contains() { return false; } };
        if (k === 'then' || typeof k === 'symbol') return undefined;
        return trampa;
      },
      set(t, k, v) { t[k] = v; return true; },
    });
  };
  const el = id => { if (!elementos.has(id)) elementos.set(id, crearElemento(id)); return elementos.get(id); };
  const documento = new Proxy({}, {
    get(_, k) {
      if (k === 'getElementById') return el;
      if (k === 'querySelector') return () => null;
      if (k === 'querySelectorAll') return () => [];
      if (k === 'createElement') return () => crearElemento('__nuevo');
      if (k === 'body' || k === 'documentElement') return el('__' + String(k));
      if (k === 'addEventListener' || k === 'removeEventListener') return () => {};
      if (k === 'then' || typeof k === 'symbol') return undefined;
      return trampa;
    },
    set() { return true; },
  });
  const almacen = new Map();
  const ls = {
    getItem: k => (almacen.has(k) ? almacen.get(k) : null),
    setItem: (k, v) => { almacen.set(k, String(v)); },
    removeItem: k => { almacen.delete(k); },
    clear: () => almacen.clear(),
    key: i => [...almacen.keys()][i] ?? null,
    get length() { return almacen.size; },
  };
  const poner = (n, v) => { try { globalThis[n] = v; } catch { /* de solo lectura */ } };
  globalThis.window = globalThis;
  poner('document', documento);
  poner('localStorage', ls); poner('sessionStorage', ls);
  poner('location', trampa); poner('matchMedia', () => trampa);
  poner('alert', () => {}); poner('requestAnimationFrame', () => 0);
  poner('Capacitor', { Plugins: new Proxy({}, { get: (_, k) => (k === 'MemoriaIA' ? undefined : trampa) }) });
  poner('ref', trampa); poner('db', trampa); poner('push', trampa); poner('onValue', trampa);
  poner('_traza', () => {});
  poner('fmt', n => '$' + n);
  // La calidadPago REAL de index.html: el servidor usa su copia
  // (calidadPagoIA) y el perfil entra al prompt de la negociación.
  const html = readFileSync(join(wwwDir, 'index.html'), 'utf8');
  const i0 = html.indexOf('function estadoCliente(c){');
  const iCal = html.indexOf('function calidadPago(c){');
  const i1 = html.indexOf('\n}\n', iCal);
  if (i0 < 0 || iCal < 0 || i1 < 0) throw new Error('no se encontró calidadPago en index.html');
  poner('calidadPago', new Function(html.slice(i0, i1 + 2) + '\nreturn calidadPago;')());
  poner('abrirWhatsAppTexto', () => {});
  poner('_confirmar', async () => true);

  let esc = null;
  const resp = (status, obj) => ({ ok: status >= 200 && status < 300, status, json: async () => obj });
  const geminiPaso = (via, url, cuerpo) => {
    let b = {};
    try { b = JSON.parse(cuerpo); } catch { /* abajo */ }
    const modelo = via === 'proxy' ? b.modelo : (String(url).match(/models\/([^:]+):/) || [])[1];
    esc.gemini.push({ via, modelo, sistema: b.systemInstruction ? b.systemInstruction.parts[0].text : null,
                      contents: b.contents, generationConfig: b.generationConfig });
    const paso = esc.pasos.shift();
    if (!paso) return resp(500, { error: { code: 500, message: 'llamada de más a Gemini' } });
    return resp(200, paso);
  };
  process.env.GEMINI_API_KEY = 'clave-de-prueba';
  const { handler } = await import(urlHandler);
  globalThis.fetch = async (url, opciones = {}) => {
    const u = String(url);
    const cuerpo = typeof opciones.body === 'string' ? opciones.body : '';
    if (u.endsWith('/armar-prompt')) {
      esc.peticiones.push(cuerpo);
      // El servidor sortea lo que sorteó el teléfono de ANTES.
      if (resembrar) Math.random = sembrado(esc.semilla);
      const r = await handler({ httpMethod: 'POST', body: cuerpo });
      const js = JSON.parse(r.body);
      esc.respuestas.push({ status: r.statusCode, receta: js.final && js.final.receta, palancas: js.palancas || null,
                            error: js.error ? js.error.message : null });
      return resp(r.statusCode, js);
    }
    if (u.endsWith('/gemini-proxy')) return geminiPaso('proxy', u, cuerpo);
    if (u.startsWith('https://generativelanguage.googleapis.com/')) return geminiPaso('servidor', u, cuerpo);
    throw new Error('fetch inesperado: ' + u);
  };

  almacen.set('iaPanelV2', '0');       // la hoja nativa genera con el v1
  globalThis._wk = casos[0].clave;
  globalThis.DB = { [casos[0].clave]: {} };
  const U = f => pathToFileURL(join(wwwDir, f)).href;
  await import(U('ia-nucleo.js'));
  await import(U('ia-shared.js'));
  await import(U('ia-mensajes.js'));
  await import(U('ia-negociacion.js'));
  await import(U('ia-directos.js'));
  await new Promise(r => setTimeout(r, 20));

  const salida = [];
  for (const k of casos) {
    FIJO = k.ahora;
    Math.random = sembrado(k.semilla);
    almacen.clear();
    almacen.set('iaPanelV2', '0');
    for (const [n, v] of [['nombreGestor', 'Angel Ubaldo'], ['telControlaMx', '8341112222'], ['telGestor', '8343334444']]) almacen.set(n, v);
    for (const [n, v] of Object.entries(k.memoria)) almacen.set(n, v);
    elementos.clear();
    globalThis.DB = { [k.clave]: JSON.parse(JSON.stringify(k.cliente)) };
    globalThis._wk = k.clave;
    esc = { peticiones: [], respuestas: [], gemini: [], avisos: [], pasos: JSON.parse(JSON.stringify(k.pasos)), semilla: k.semilla };
    globalThis._iaAvisar = m => esc.avisos.push(String(m));
    let texto = '', debug = '', error = '';
    const h = k.hoja;
    try {
      if (k.gen === 'negociacion') {
        window.v2nSet('ofertaPax', h.ofertaPax);
        window.setExtensionNegIA(h.extension); window.setIncluirMontoNegIA(!!h.monto);
        el('ia-neg-input').value = h.entrada; el('ia-monto-manual').value = h.montoManual;
        await window.generarMensajeNegociacionIA();
        texto = el('ia-neg-preview').value; debug = el('ia-neg-debug-linea').textContent;
      } else {
        for (const [c2, v] of [['escena', h.escena], ['relacion', h.relacion], ['presion', h.presion], ['resultado', h.resultado]]) window.v2dSet(c2, v);
        window.setDirSolucion(h.solucion); window.setDirExtension(h.extension);
        for (const [id, v] of [['dir-nombre', h.nombre], ['dir-telefono', h.telefono], ['dir-detalle', h.detalle],
                               ['dir-lineas-custom', h.lineas], ['dir-monto', h.monto], ['dir-dias', h.dias],
                               ['dir-cuenta', h.cuenta], ['dir-oferta', h.oferta]]) el(id).value = v;
        await window.generarMensajeDirecto();
        texto = el('dir-preview').value; debug = el('dir-debug-linea').textContent;
      }
    } catch (e) { error = String((e && e.message) || e); }
    const lsFoto = Object.fromEntries([...almacen.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
    salida.push({ peticiones: esc.peticiones, respuestas: esc.respuestas, gemini: esc.gemini, texto, debug, avisos: esc.avisos,
                  ls: lsFoto, error, sobrantes: esc.pasos.length });
  }
  writeFileSync(archivoSalida, JSON.stringify(salida));
}

if (process.argv[2] === '--hijo') {
  try { await hijo(process.argv[3], process.argv[4], process.argv[5], process.argv[6], process.argv[7] === '1'); process.exit(0); }
  catch (e) { process.stderr.write(String((e && e.stack) || e)); process.exit(3); }
}

// ═════════════════════════════════════════════════════════════════════
// EL PADRE
// ═════════════════════════════════════════════════════════════════════
const SIN_HISTORIA = process.argv.includes('--sin-historia');
const iN = process.argv.indexOf('--casos');
const N = iN > 0 ? Math.max(2, Number(process.argv[iN + 1]) || 150) : 150;
const t0 = Date.now();
const tmp = mkdtempSync(join(tmpdir(), 'neg-libre-'));
const git = (...a) => execFileSync('git', a, { cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 << 20 });

const NU = await import(pathToFileURL(join(RAIZ, 'www/ia-nucleo.js')).href);
const NN = await import(pathToFileURL(join(RAIZ, 'www/ia-nucleo-neg.js')).href);
const OPC = {
  extNeg: NN.EXTENSIONES_NEGOCIACION_IA.map(o => o.v),
  objetivos: NU.OBJETIVOS_V2.map(o => o.v),
  soluciones: NU.SOLUCIONES_IA.map(o => o.v),
  extensiones: NU.EXTENSIONES_IA.map(o => o.v),
};

function copiaWww(nombre, apagar) {
  const d = join(tmp, nombre);
  cpSync(join(RAIZ, 'www'), d, { recursive: true });
  if (apagar) {
    const f = join(d, 'ia-mensajes.js');
    const s = readFileSync(f, 'utf8');
    const a = 'export const ' + MARCA + ' = true;';
    if (s.split(a).length !== 2) throw new Error('no se encontró una sola vez «' + a + '» en ia-mensajes.js');
    writeFileSync(f, s.replace(a, 'export const ' + MARCA + ' = false;'));
  }
  return d;
}
function refSin(ruta, marca) {
  const refs = git('log', '--format=%H', 'HEAD').toString().split('\n').filter(Boolean);
  for (const ref of refs) {
    let src = '';
    try { src = git('show', ref + ':' + ruta).toString(); } catch { continue; }
    if (!src.includes(marca)) return ref;
  }
  throw new Error('ninguna versión de ' + ruta + ' en git sin «' + marca + '» (¿clon superficial?)');
}

const hNuevo = pathToFileURL(join(RAIZ, 'netlify/functions/armar-prompt.mjs')).href;
const montajes = { APAGADO: [copiaWww('apagado', true), hNuevo, '0'], CRUDO: [copiaWww('crudo', false), hNuevo, '1'] };
let refAntes = '';
if (!SIN_HISTORIA) {
  try {
    const ref = refSin('www/ia-mensajes.js', MARCA);
    refAntes = ref.slice(0, 7);
    const d = join(tmp, 'antes');
    mkdirSync(d);
    execFileSync('tar', ['-x', '-C', d], { input: git('archive', '--format=tar', ref, 'www') });
    montajes.ANTES = [join(d, 'www'), hNuevo, '0'];
  } catch (e) {
    console.log('\n  ✗ no se pudo sacar de git la versión anterior: ' + String((e && e.message) || e) + '\n');
    rmSync(tmp, { recursive: true, force: true });
    process.exit(1);
  }
}
const casos = generarCasos(N * 2, 41850, OPC);
const fc = join(tmp, 'casos.json');
writeFileSync(fc, JSON.stringify(casos));

function correr(args) {
  return new Promise(resuelve => {
    const p = spawn(process.execPath, [ESTE, ...args], { cwd: RAIZ, env: { ...process.env, TZ: 'America/Monterrey' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    p.stderr.setEncoding('utf8'); p.stderr.on('data', d => { err += d; });
    p.stdout.resume();
    p.on('close', code => resuelve({ code, err }));
  });
}
const limpiaErr = s => s.split('\n').filter(l => l && !/MODULE_TYPELESS|Reparsing as ES|To eliminate this|trace-warnings/.test(l)).join('\n');
const M = {};
await Promise.all(Object.entries(montajes).map(async ([nombre, [www, h, re]]) => {
  const fs = join(tmp, 'out-' + nombre + '.json');
  const r = await correr(['--hijo', www, h, fc, fs, re]);
  if (r.code !== 0) { console.log('\n  ✗ el montaje ' + nombre + ' no terminó (código ' + r.code + '):\n' + limpiaErr(r.err).slice(-1500) + '\n'); process.exit(1); }
  // BUILD_IA viaja en la línea de diagnóstico y cambia en CADA entrega: la
  // referencia (un commit anterior) trae la suya. No es parte de lo que se
  // compara, así que se iguala antes.
  M[nombre] = JSON.parse(readFileSync(fs, 'utf8').replace(/build [^·"\\]+ · v\d+ · [^·"\\]*?(?= ·|")/g, 'build BUILD_IA'));
}));

// ── D · los negativos, sobre los prompts del servidor (sin Gemini) ─────
const E = await import(pathToFileURL(join(RAIZ, 'www/ia-entrada.js')).href);
const AP = await import(hNuevo);
const wwwMal = copiaWww('mal', false);
{
  const f = join(wwwMal, 'ia-entrada.js');
  const s = readFileSync(f, 'utf8');
  const a = 'Redacta UN SOLO mensaje de WhatsApp en español';
  if (s.split(a).length !== 2) throw new Error('no se encontró la plantilla v1 en ia-entrada.js');
  writeFileSync(f, s.replace(a, 'Redacta UN solo mensaje de WhatsApp en español'));
}
const EM = await import(pathToFileURL(join(wwwMal, 'ia-entrada.js')).href);
// v421: el número libre de la v420, que mandaba los días en «Saber qué pasó».
const wwwDias = copiaWww('dias-v420', false);
{
  const f = join(wwwDias, 'ia-entrada.js');
  const s = readFileSync(f, 'utf8');
  const a = "const diasEfectivos = (h.escena!=='seguimiento' && !_arbD.sit.sinDias && diasManual>0) ? diasManual : 0;";
  if (s.split(a).length !== 2) throw new Error('no se encontró el cálculo de los días del número libre en ia-entrada.js');
  writeFileSync(f, s.replace(a, "const diasEfectivos = (h.escena!=='seguimiento' && diasManual>0) ? diasManual : 0;"));
}
const EDias = await import(pathToFileURL(join(wwwDias, 'ia-entrada.js')).href);
rmSync(tmp, { recursive: true, force: true });

const hechos = [], fallos = [];
const cuenta = {};
function comprueba(sec, que, ok, detalle) {
  cuenta[sec] = cuenta[sec] || [0, 0]; cuenta[sec][0]++; if (!ok) cuenta[sec][1]++;
  (ok ? hechos : fallos).push({ sec, linea: (ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '\n        ' + detalle : '') });
}
const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x))
  ? Object.fromEntries(Object.keys(x).sort().map(key => [key, x[key]])) : x);
function donde(a, b) {
  const x = canon(a), y = canon(b);
  let j = 0; while (j < x.length && x[j] === y[j]) j++;
  return `carácter ${j}:\n          antes:  …${x.slice(Math.max(0, j - 80), j + 80)}\n          crudo:  …${y.slice(Math.max(0, j - 80), j + 80)}`;
}
const norm = g => ({ modelo: g.modelo, sistema: g.sistema, contents: g.contents, generationConfig: g.generationConfig });
const sinVia = s => String(s || '').replace(/ · (servidor|teléfono)( · revisión en (servidor|teléfono))?/, ' · VÍA');

const REF = SIN_HISTORIA ? 'APAGADO' : 'ANTES';
const porGen = { negociacion: { n: 0, mal: {} }, libre: { n: 0, mal: {} } };
let diasDialogo = 0;
const anota = (gen, que, detalle) => { const m = porGen[gen].mal; if (!m[que]) m[que] = { n: 0, detalle }; m[que].n++; };
let segundas = 0;
for (let j = 0; j < casos.length; j++) {
  const k = casos[j], gen = k.gen;
  porGen[gen].n++;
  const ref = M[REF][j], ap = M.APAGADO[j], cr = M.CRUDO[j];
  if (!ref.texto || ref.error) anota(gen, 'la referencia produjo mensaje', ref.error || JSON.stringify(ref.avisos).slice(0, 160));
  // A · apagado = antes, todo.
  if (!SIN_HISTORIA) {
    const campos = r => ({ gemini: r.gemini, peticiones: r.peticiones, texto: r.texto, debug: r.debug, avisos: r.avisos, ls: r.ls, error: r.error });
    if (JSON.stringify(campos(ap)) !== JSON.stringify(campos(M.ANTES[j]))) anota(gen, 'A · apagado = ' + refAntes, `caso ${j}: ` + donde(campos(M.ANTES[j]), campos(ap)));
  }
  // B · las llamadas a Gemini del servidor = las del teléfono.
  if (cr.gemini.length !== ref.gemini.length) anota(gen, 'B · mismas llamadas a Gemini', `caso ${j}: ${ref.gemini.length} vs ${cr.gemini.length}`);
  else {
    if (ref.gemini[0] && canon(norm(ref.gemini[0])) !== canon(norm(cr.gemini[0]))) anota(gen, 'B · la primera llamada (prompt v1 / del teléfono, turnos, parámetros, modelo) es idéntica', `caso ${j}: ` + donde(norm(ref.gemini[0]), norm(cr.gemini[0])));
    if (ref.gemini[1]) {
      segundas++;
      if (canon(norm(ref.gemini[1])) !== canon(norm(cr.gemini[1]))) anota(gen, 'B · la segunda vuelta (prompt + corrección) es idéntica', `caso ${j}: ` + donde(norm(ref.gemini[1]), norm(cr.gemini[1])));
    }
  }
  // C · lo que ve el gestor y lo que queda en memoria.
  if (cr.texto !== ref.texto) anota(gen, 'C · el gestor recibe el mismo texto', `caso ${j}: ${JSON.stringify(ref.texto).slice(0, 100)} / ${JSON.stringify(cr.texto).slice(0, 100)}`);
  if (JSON.stringify(cr.avisos) !== JSON.stringify(ref.avisos)) anota(gen, 'C · los mismos avisos', `caso ${j}: ${JSON.stringify(ref.avisos)} / ${JSON.stringify(cr.avisos)}`);
  if (sinVia(cr.debug) !== sinVia(ref.debug)) anota(gen, 'C · el mismo diagnóstico del guardrail (salvo quién armó y revisó)', `caso ${j}: ` + donde(sinVia(ref.debug), sinVia(cr.debug)));
  if (!/ · servidor · revisión en servidor/.test(cr.debug)) anota(gen, 'C · la línea dice «servidor · revisión en servidor»', `caso ${j}: ${cr.debug.slice(0, 160)}`);
  if (!cr.gemini.every(g => g.via === 'servidor')) anota(gen, 'C · el teléfono no llamó a gemini-proxy', `caso ${j}`);
  const receta = gen === 'negociacion' ? 'negociacion' : 'libre';
  if (!(cr.respuestas[0] && cr.respuestas[0].status === 200 && cr.respuestas[0].receta === receta)) anota(gen, `C · el servidor contestó 200 y revisó con la receta '${receta}'`, `caso ${j}: ${JSON.stringify(cr.respuestas[0])}`);
  let cuerpo = {}; try { cuerpo = JSON.parse(cr.peticiones[0] || '{}'); } catch { /* vacío */ }
  if (Object.keys(cuerpo).join(',') !== 'crudo,final' || cuerpo.crudo.tipo !== gen || cuerpo.final !== true) anota(gen, 'C · el cuerpo es solo `crudo` y `final`', `caso ${j}: ${Object.keys(cuerpo).join(',')}`);
  // La memoria: igual, palancas incluidas. Hasta la v420 el número libre
  // guardaba además, con la llave del teléfono, la vuelta de palancas que
  // devolvía el servidor (dos vueltas por mensaje; en un recado, en otra
  // llave): aquí había una excepción para eso. La v421 la quitó.
  const lsRef = { ...ref.ls }, lsCr = { ...cr.ls };
  if (canon(lsRef) !== canon(lsCr)) anota(gen, 'C · la misma memoria, palancas incluidas (lo que escribió la primera vuelta)', `caso ${j}: ` + donde(lsRef, lsCr));
  // v421 · «Saber qué pasó» no lleva días de atraso en el número libre, como
  // en la ficha (sinDias, v406): ni lo que manda el teléfono ni lo que arma
  // el servidor.
  if (gen === 'libre' && k.hoja.escena === 'dialogo' && k.hoja.relacion !== 'referencia' && Number(String(k.hoja.dias).replace(/\D/g, '')) > 0) {
    diasDialogo++;
    const conDias = [ref, cr].filter(r => r.gemini[0] && /dias_de_atraso/.test(JSON.stringify(r.gemini[0].contents)));
    if (conDias.length) anota(gen, 'C · en «Saber qué pasó» no van los días de atraso (como la ficha)', `caso ${j}: ${JSON.stringify(k.hoja.dias)} días y el prompt lleva dias_de_atraso`);
  }
  if (cr.sobrantes !== ref.sobrantes) anota(gen, 'C · las mismas respuestas de Gemini consumidas', `caso ${j}: ${ref.sobrantes} vs ${cr.sobrantes}`);
}

// D · negativos: la plantilla con una letra cambiada, y el camino 'libre'
// de armarCobranza (el del panel v2), dan otros prompts.
let negPlantilla = 0, negLibre = 0, nNeg = 0, nLib = 0, negDias = 0;
for (let j = 0; j < casos.length; j++) {
  const k = casos[j];
  let cuerpo = null; try { cuerpo = JSON.parse(M.CRUDO[j].peticiones[0] || 'null'); } catch { cuerpo = null; }
  if (!cuerpo || !cuerpo.crudo) continue;
  if (k.gen === 'negociacion') {
    nNeg++;
    Math.random = sembrado(k.semilla);
    const bien = E.desdeCrudoIA(JSON.parse(JSON.stringify(cuerpo.crudo))).prompts.systemPrompt;
    Math.random = sembrado(k.semilla);
    const mal = EM.desdeCrudoIA(JSON.parse(JSON.stringify(cuerpo.crudo))).prompts.systemPrompt;
    if (bien !== mal) negPlantilla++;
  } else {
    nLib++;
    Math.random = sembrado(k.semilla);
    const d = E.desdeCrudoIA(JSON.parse(JSON.stringify(cuerpo.crudo)));
    Math.random = sembrado(k.semilla);
    const v2 = AP.armarCobranza(d.entrada);
    if (v2.systemPrompt !== d.prompts.systemPrompt || v2.userPrompt !== d.prompts.userPrompt) negLibre++;
    Math.random = sembrado(k.semilla);
    if (/dias_de_atraso/.test(EDias.desdeCrudoIA(JSON.parse(JSON.stringify(cuerpo.crudo))).prompts.userPrompt) &&
        !/dias_de_atraso/.test(d.prompts.userPrompt)) negDias++;
  }
}

for (const gen of ['negociacion', 'libre']) {
  const g = porGen[gen];
  const nombre = gen === 'negociacion' ? 'negociación v1' : 'número libre';
  const todas = ['la referencia produjo mensaje', ...(SIN_HISTORIA ? [] : ['A · apagado = ' + refAntes]), 'B · mismas llamadas a Gemini',
    'B · la primera llamada (prompt v1 / del teléfono, turnos, parámetros, modelo) es idéntica', 'B · la segunda vuelta (prompt + corrección) es idéntica',
    'C · el gestor recibe el mismo texto', 'C · los mismos avisos', 'C · el mismo diagnóstico del guardrail (salvo quién armó y revisó)',
    'C · la línea dice «servidor · revisión en servidor»', 'C · el teléfono no llamó a gemini-proxy',
    `C · el servidor contestó 200 y revisó con la receta '${gen === 'negociacion' ? 'negociacion' : 'libre'}'`, 'C · el cuerpo es solo `crudo` y `final`',
    'C · la misma memoria, palancas incluidas (lo que escribió la primera vuelta)',
    ...(gen === 'libre' ? ['C · en «Saber qué pasó» no van los días de atraso (como la ficha)'] : []),
    'C · las mismas respuestas de Gemini consumidas'];
  for (const que of todas) {
    const m = g.mal[que];
    const sec = que.startsWith('A') ? 'A' : que.startsWith('B') ? 'B' : 'C';
    comprueba(sec, `${nombre}: ${que.replace(/^[ABC] · /, '')} (${g.n} casos)`, !m, m ? `${m.n} caso(s) · primero ${m.detalle}` : '');
  }
}
comprueba('D', `negativo · una letra cambiada en la plantilla v1 cambia el prompt (${negPlantilla}/${nNeg})`, nNeg > 0 && negPlantilla === nNeg);
comprueba('C', `número libre: ${diasDialogo} casos de «Saber qué pasó» con días de atraso capturados, para mirar los días`, diasDialogo > 0, 'el azar no los cubre');
comprueba('D', `negativo · con el número libre de la v420, «Saber qué pasó» manda los días de atraso (${negDias} casos)`, negDias > 0);
// Solo para saberlo (no es comprobación): hasta la v420 el camino 'libre'
// de armarCobranza difería del teléfono justo en esos días.
const infoArmar = `  · el camino 'libre' de armarCobranza (panel v2) difiere del teléfono en ${negLibre}/${nLib} casos (en la v420, 13/150: los días de «Saber qué pasó»)`;

console.log('');
const TIT = {
  A: `A · apagado = ${refAntes || '—'}`,
  B: 'B · el servidor arma el MISMO prompt que el teléfono (plantilla v1 sin cambios)',
  C: 'C · y lo revisa igual: lo que ve el gestor y la memoria',
  D: 'D · negativos: tienen que fallar',
};
if (SIN_HISTORIA) console.log('  · A OMITIDA (--sin-historia): sin git no hay versión anterior. B y C comparan contra el teléfono de hoy apagado.\n');
for (const sec of ['A', 'B', 'C', 'D']) {
  const propios = [...hechos, ...fallos].filter(x => x.sec === sec);
  if (!propios.length) continue;
  console.log('  ── ' + TIT[sec] + ' ──');
  for (const x of propios) console.log(x.linea);
  console.log('');
}
console.log(infoArmar);
console.log(`  casos: ${porGen.negociacion.n} de negociación v1 y ${porGen.libre.n} de número libre · ${segundas} con segunda vuelta · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log('');
const tot = Object.values(cuenta).reduce((a, [n]) => a + n, 0);
console.log('════ ' + Object.entries(cuenta).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, [n, f]]) => `${k}: ${n - f}/${n}`).join(' · ') + ' · comprobaciones: ' + tot + ' · PROBLEMAS: ' + fallos.length + ' ════');
console.log('');
process.exit(fallos.length ? 1 : 0);
