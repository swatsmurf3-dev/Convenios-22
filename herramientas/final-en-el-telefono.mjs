#!/usr/bin/env node
/**
 * EL TELÉFONO USA EL TEXTO FINAL DEL SERVIDOR (v417)
 * =====================================================================
 *
 * POR QUÉ EXISTE
 * --------------
 * Desde la v417 los generadores del teléfono que ya pasaban por
 * armar-prompt piden `final: true` y, si el servidor lo trae completo,
 * usan SU texto revisado en vez de correr ia-guardrail.js aquí. El
 * interruptor es MENSAJE_FINAL_SERVIDOR, en ia-mensajes.js.
 *
 * Eso toca seis generadores de cinco archivos, y cada uno lee la
 * respuesta a su manera. Lo que puede salir mal no se ve en pantalla,
 * porque todas las variantes producen un mensaje plausible:
 *   · que con el servidor el gestor reciba OTRO texto que el que habría
 *     salido revisando aquí (otras cifras autorizadas, otra forma de la
 *     segunda vuelta, la marca ⛔ puesta dos veces…);
 *   · que la memoria de variedad guarde el corregido y no el crudo;
 *   · que un servidor viejo —sin `final`— o el interruptor apagado ya no
 *     dejen el camino de antes intacto;
 *   · que la línea de diagnóstico diga «servidor» cuando revisó el
 *     teléfono, o al revés.
 *
 * CÓMO LO COMPRUEBA — con los generadores DE VERDAD
 * -------------------------------------------------
 * Se importan los módulos reales de www/ en un proceso aparte, con un
 * DOM y un localStorage de mentira, y se llama a window.generarMensajeIA,
 * generarMensajeNegociacionIA, generarMensajeDirecto,
 * generarNegociacionDirecto y generarRespuestaLegal tal cual. La tanda
 * (_smsGenerarUnoIA, que no está en window) se recorta de centro-envio.js
 * y se corre con `vm` sobre los mismos módulos. Las llamadas a
 * armar-prompt van al handler REAL de netlify/functions; Gemini está
 * simulado con respuestas enlatadas y un reloj virtual (el "tarda 4 s"
 * adelanta el reloj en vez de esperar). El azar va sembrado.
 *
 * Cada escenario se corre en cuatro montajes:
 *   ON     www/ de hoy, interruptor encendido, servidor de hoy
 *   OFF    www/ de hoy con el interruptor en false, servidor de hoy
 *   HEAD   www/ de la última versión SIN el interruptor (sacada de git)
 *   VIEJO  www/ de hoy encendido, contra el armar-prompt anterior al
 *          modo final (un despliegue viejo de Netlify: no trae `final`)
 *
 * y se exige:
 *   A · OFF = HEAD, byte por byte: todo lo que se manda (URL y cuerpo),
 *       el texto que llega al gestor, la línea de diagnóstico, el bloque
 *       de diagnóstico, los avisos y el localStorage.
 *   B · VIEJO = HEAD: lo mismo, salvo `final`/`revision` en el cuerpo y
 *       la etiqueta «revisión en teléfono», que tiene que decir eso.
 *   C · ON = OFF en lo que ve el gestor: mismo texto, mismos avisos,
 *       misma memoria, mismo diagnóstico del guardrail; y la segunda
 *       vuelta que pidió el servidor es la que habría pedido el teléfono.
 *       La etiqueta dice «servidor» cuando revisó el servidor y
 *       «teléfono» en los respaldos (corrección aparte que falla,
 *       servidor caído, Gemini del servidor con error).
 *
 *     node herramientas/final-en-el-telefono.mjs .
 */
// v423: compara el servidor contra el teléfono, que arma el prompt de
// siempre; los hijos heredan esto. El prompt del gestor tiene su propia
// prueba (prompt-gestor-prueba.mjs).
process.env.CONVAU_PROMPT_V3 = 'apagado';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, cpSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';

const ESTE = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(ESTE), '..');

// ═════════════════════════════════════════════════════════════════════
// LOS ESCENARIOS (los comparten el padre y los hijos)
// ═════════════════════════════════════════════════════════════════════

const CLIENTE = {
  nombre: 'ARACELI MARTINEZ SOLIS', numCliente: '01-01-07604-44859523',
  cuotaSemanal: 304, numeroPagos: 52, pagosRealizados: 9,
  fechaInicio: '2026-01-05', tipo: 'convenio', telefono: '8341600611',
  diaPago: 'Sábado', domicilio: 'C. 5 DE MAYO 214', zona: 'Centro',
};

const R = t => ({ candidates: [{ content: { parts: [{ text: t }], role: 'model' }, finishReason: 'STOP' }] });
const conPensamiento = t => ({ candidates: [{ content: { parts: [
  { thought: true, text: 'Reviso el registro de usted…' }, { text: '"' + t + '"' },
], role: 'model' }, finishReason: 'STOP' }] });
const porTokens = t => ({ candidates: [{ content: { parts: [{ text: t }], role: 'model' }, finishReason: 'MAX_TOKENS' }] });
const ERROR_429 = { error: { code: 429, message: 'Resource has been exhausted (e.g. check quota).', status: 'RESOURCE_EXHAUSTED' } };

const FIRMA = '\nControla Mx | Gestor asignado';
const T = {
  ficha: {
    limpia: 'Buenas tardes, señora Araceli. Hoy paso por su domicilio para recibir su abono; el pago requerido es de $1,500. ¿A qué hora le queda mejor que pase?',
    rechazada: 'Hola Araceli, ¿puedes tener listo tu abono de $1,500 hoy? Paso por tu casa en la tarde.' + FIRMA,
    corregida: 'Buenas tardes, señora Araceli. Hoy paso por su domicilio para recibir su abono de $1,500. ¿Me confirma a qué hora la encuentro?',
    peor: 'Espero que se encuentre bien, Araceli. ¿Puedes tener listo tu abono hoy?',
  },
  recado: {
    rechazada: 'Buenas tardes, Lupita. Le escribo porque la señora Araceli tiene un pago atrasado con nosotros. ¿Le puede pedir que me marque al 8343334444?',
    corregida: 'Buenas tardes, Lupita. Le escribe Angel Ubaldo; busco a la señora Araceli Martínez por un asunto personal de ella. ¿Me haría favor de decirle que me marque al 8343334444?',
  },
  negociacion: {
    rechazada: 'Mira Araceli, te entiendo, pero tu saldo es de $2,300. ¿Cuánto puedes dar hoy?' + FIRMA,
    corregida: 'Entiendo que le pagan hasta el viernes, señora Araceli. Con $2,500 de hoy yo gestiono que lo demás quede para el viernes. ¿Con qué cantidad podría apoyarse hoy?',
  },
  libre: {
    rechazada: 'Qué tal Juan, te escribo porque tienes un atraso de $850 en tu cuenta. ¿Me dices cuándo pasas?',
    corregida: 'Buenas tardes, don Juan. Hoy paso por su domicilio para recibir el abono de $850 que tiene pendiente. ¿A qué hora lo encuentro?',
  },
  negDirecta: {
    rechazada: 'Oye Juan, entiendo, pero necesitas pagar los $900 hoy. ¿Qué dices?',
    corregida: 'Entiendo que esta semana está difícil, don Juan. Si hoy puede adelantar una parte de los $900, yo lo gestiono para que el resto quede la otra semana. ¿Con cuánto podría apoyarse hoy?',
  },
  legal: {
    rechazada: 'Si no pagas te vamos a embargar la casa, así que tú decides. ¿Quedó claro?',
    corregida: 'Entiendo su molestia. Su contrato establece el pago semanal pactado y el saldo se calcula conforme a lo firmado. Si considera que hay un error, puede presentar su aclaración por escrito en la sucursal. ¿Desea que le indique el procedimiento?',
  },
  sms: {
    limpia: 'Buenas tardes, señora Araceli. Hoy paso a recibir su abono semanal de $304. ¿A qué hora le queda mejor?',
    rechazada: 'Hola Araceli, ¿puedes tener tu abono de $304 hoy?' + FIRMA,
    corregida: 'Buenas tardes, señora Araceli. Hoy paso a recibir su abono semanal de $304. ¿Me confirma a qué hora la encuentro?',
    peor: 'Espero que se encuentre bien, Araceli. ¿Puedes tener tu abono de $304 hoy?',
    cortado: 'Buenas tardes, señora Araceli. Hoy paso a recibir su abono semanal de $304 y quería',
  },
};

// `espera`: quién tiene que haber revisado en el montaje ON.
const ESCENARIOS = [
  { nombre: 'ficha · limpia', gen: 'ficha', pasos: [{ json: conPensamiento(T.ficha.limpia) }], espera: 'servidor' },
  { nombre: 'ficha · tuteo y firma → corregida', gen: 'ficha', pasos: [{ json: R(T.ficha.rechazada) }, { json: R(T.ficha.corregida) }], espera: 'servidor' },
  { nombre: 'ficha · la segunda sale peor', gen: 'ficha', pasos: [{ json: R(T.ficha.rechazada) }, { json: R(T.ficha.peor) }], espera: 'servidor' },
  { nombre: 'ficha · la segunda da 429', gen: 'ficha', pasos: [{ json: R(T.ficha.rechazada) }, { json: ERROR_429 }], espera: 'servidor' },
  { nombre: 'ficha · primera lenta (4 s): corrección aparte', gen: 'ficha',
    pasos: [{ demoraMs: 4000, json: R(T.ficha.rechazada) }, { json: R(T.ficha.corregida) }], espera: 'servidor', correcciones: 1 },
  { nombre: 'ficha · primera lenta y la corrección aparte falla → teléfono', gen: 'ficha', correccionFalla: true,
    pasos: [{ demoraMs: 4000, json: R(T.ficha.rechazada) }, { json: R(T.ficha.corregida) }], espera: 'teléfono', correcciones: 1 },
  { nombre: 'ficha · servidor caído → teléfono', gen: 'ficha', servidorCaido: true,
    pasos: [{ json: R(T.ficha.rechazada) }, { json: R(T.ficha.corregida) }], espera: 'teléfono' },
  { nombre: 'ficha · Gemini del servidor da 429 → teléfono', gen: 'ficha',
    pasos: [{ json: ERROR_429 }, { json: R(T.ficha.rechazada) }, { json: R(T.ficha.corregida) }], espera: 'teléfono' },
  { nombre: 'ficha · recado que revela el asunto → corregido', gen: 'ficha', recado: true,
    pasos: [{ json: R(T.recado.rechazada) }, { json: R(T.recado.corregida) }], espera: 'servidor' },
  { nombre: 'negociación · tuteo → corregida con la cifra de la ficha', gen: 'negociacion',
    pasos: [{ json: R(T.negociacion.rechazada) }, { json: R(T.negociacion.corregida) }], espera: 'servidor' },
  { nombre: 'número libre · tuteo → corregida', gen: 'libre',
    pasos: [{ json: R(T.libre.rechazada) }, { json: R(T.libre.corregida) }], espera: 'servidor' },
  { nombre: 'negociación directa · tuteo → corregida', gen: 'negDirecta',
    pasos: [{ json: R(T.negDirecta.rechazada) }, { json: R(T.negDirecta.corregida) }], espera: 'servidor' },
  { nombre: 'respuesta legal · tuteo y amenaza → corregida', gen: 'legal',
    pasos: [{ json: R(T.legal.rechazada) }, { json: R(T.legal.corregida) }], espera: 'servidor' },
  { nombre: 'tanda · limpia', gen: 'sms', pasos: [{ json: R(T.sms.limpia) }], espera: 'servidor' },
  { nombre: 'tanda · la segunda sale peor (marca ⛔ una sola vez)', gen: 'sms',
    pasos: [{ json: R(T.sms.rechazada) }, { json: R(T.sms.peor) }], espera: 'servidor' },
  { nombre: 'tanda · cortada por tokens (marca ⚠️)', gen: 'sms', pasos: [{ json: porTokens(T.sms.cortado) }], espera: 'servidor' },
  { nombre: 'tanda · primera lenta (4 s): corrección aparte', gen: 'sms',
    pasos: [{ demoraMs: 4000, json: R(T.sms.rechazada) }, { json: R(T.sms.corregida) }], espera: 'servidor', correcciones: 1 },
];

// ═════════════════════════════════════════════════════════════════════
// EL HIJO: un montaje (un www/ y un handler) sobre todos los escenarios
// ═════════════════════════════════════════════════════════════════════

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

async function hijo(wwwDir, urlHandler) {
  // La salida del hijo es el JSON de stdout: nada más puede escribir ahí.
  const consola = [];
  const anota = (...a) => { const s = a.map(String).join(' '); if (s.startsWith('[ConvAU IA/sms]')) consola.push(s); };
  console.log = anota; console.info = anota; console.warn = () => {}; console.error = () => {}; console.debug = () => {};

  // ── Reloj virtual: congelado, y solo avanza cuando Gemini "tarda" ──
  const FIJO = Date.UTC(2026, 8, 29, 18, 30, 0);
  let virtual = 0;
  const DateReal = Date;
  globalThis.Date = class extends DateReal {
    constructor(...a) { if (a.length) super(...a); else super(FIJO + virtual); }
    static now() { return FIJO + virtual; }
  };

  // ── El navegador de mentira ────────────────────────────────────────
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
  poner('Capacitor', trampa);
  // Firebase: PERSREF se arma al cargar ia-mensajes.js. `update` se deja
  // sin definir a propósito: guardarPagosDelClienteIA se sale si no está.
  poner('ref', trampa); poner('db', trampa); poner('push', trampa); poner('onValue', trampa);
  poner('_traza', () => {});
  poner('fmt', n => '$' + n);
  poner('calidadPago', () => 'regular');
  poner('acuerdoIncumplidoIA', () => null);
  poner('abrirWhatsAppTexto', () => {});
  poner('_confirmar', async () => true);

  // ── fetch: armar-prompt al handler real, Gemini enlatado ───────────
  let esc = null;
  const resp = (status, obj) => ({ ok: status >= 200 && status < 300, status, json: async () => obj });
  const geminiPaso = (via, url, cuerpo) => {
    let b = {};
    try { b = JSON.parse(cuerpo); } catch { /* abajo */ }
    const modelo = via === 'proxy' ? b.modelo : (String(url).match(/models\/([^:]+):/) || [])[1];
    esc.gemini.push({ via, modelo, sistema: b.systemInstruction ? b.systemInstruction.parts[0].text : null,
                      contents: b.contents, generationConfig: b.generationConfig });
    const paso = esc.pasos.shift();
    if (!paso) { esc.demas++; return resp(500, { error: { code: 500, message: 'llamada de más a Gemini' } }); }
    virtual += paso.demoraMs || 0;
    return resp(paso.json.error ? 429 : 200, paso.json);
  };
  const { handler } = await import(urlHandler);
  globalThis.fetch = async (url, opciones = {}) => {
    const u = String(url);
    const cuerpo = typeof opciones.body === 'string' ? opciones.body : '';
    if (u.endsWith('/armar-prompt')) {
      esc.peticiones.push({ url: u, cuerpo });
      if (esc.def.servidorCaido) throw new TypeError('Failed to fetch');
      if (esc.def.correccionFalla && cuerpo.includes('"correccion"')) return resp(500, { error: { message: 'falla simulada' } });
      const r = await handler({ httpMethod: 'POST', body: cuerpo });
      return resp(r.statusCode, JSON.parse(r.body));
    }
    if (u.endsWith('/gemini-proxy')) { esc.peticiones.push({ url: u, cuerpo }); return geminiPaso('proxy', u, cuerpo); }
    if (u.startsWith('https://generativelanguage.googleapis.com/')) return geminiPaso('servidor', u, cuerpo);
    throw new Error('fetch inesperado: ' + u);
  };

  // ── Los módulos reales ─────────────────────────────────────────────
  process.env.GEMINI_API_KEY = 'clave-de-prueba';   // sin llave el handler contesta 500 y todo cae al respaldo
  almacen.set('iaPanelV2', '1');   // negociación y número libre van al servidor solo con el panel v2
  // El cliente abierto ANTES de cargar: ia-campos.js borra los campos ia-*
  // cuando cambia de cliente, y el primer escenario los perdía.
  globalThis._wk = 'cli1';
  globalThis.DB = { cli1: JSON.parse(JSON.stringify(CLIENTE)) };
  const U = f => pathToFileURL(join(wwwDir, f)).href;
  const NS = {
    nucleo: await import(U('ia-nucleo.js')),
    guardrail: await import(U('ia-guardrail.js')),
    shared: await import(U('ia-shared.js')),
    mensajes: await import(U('ia-mensajes.js')),
  };
  await import(U('ia-negociacion.js'));
  await import(U('ia-directos.js'));
  await import(U('ia-legal.js'));
  await new Promise(r => setTimeout(r, 20));   // los setTimeout(0) de arranque

  // La tanda: _smsGenerarUnoIA no sale a window. Se recorta y se corre
  // sobre los mismos módulos, con las variables de su panel.
  const srcSms = readFileSync(join(wwwDir, 'centro-envio.js'), 'utf8');
  const i0 = srcSms.indexOf('async function _smsGenerarUnoIA(c){');
  const i1 = srcSms.indexOf('\nwindow.smsGenerarSeleccionados');
  if (i0 < 0 || i1 < i0) throw new Error('no se pudo recortar _smsGenerarUnoIA de centro-envio.js');
  const ctx = vm.createContext({
    ...NS.nucleo, ...NS.guardrail, ...NS.shared, ...NS.mensajes,
    _smsEtapa: 'visita', _smsTono: 'formal', _smsExtension: 'corto',
    window: globalThis, localStorage: ls, console,
    fetch: (...a) => globalThis.fetch(...a), AbortController, setTimeout, clearTimeout,
    Math, Date: globalThis.Date, JSON,
  });
  const smsGenerar = vm.runInContext('(' + srcSms.slice(i0, i1) + ')', ctx);

  const campos = o => { for (const [k, v] of Object.entries(o)) el(k).value = v; };
  const GESTOR = { nombreGestor: 'Angel Ubaldo', telControlaMx: '8341112222', telGestor: '8343334444' };

  const salida = [];
  let n = 0;
  for (const def of ESCENARIOS) {
    n++;
    virtual = 0;
    Math.random = sembrado(4170 + n);
    almacen.clear();
    for (const [k, v] of Object.entries(GESTOR)) almacen.set(k, v);
    elementos.clear();
    consola.length = 0;
    globalThis.DB = { cli1: JSON.parse(JSON.stringify(CLIENTE)) };
    globalThis._wk = 'cli1';
    globalThis._ultimoDiagIA = '';
    esc = { def, peticiones: [], gemini: [], avisos: [], pasos: def.pasos.slice(), demas: 0 };
    globalThis._iaAvisar = m => esc.avisos.push(String(m));
    let texto = '', debug = '', diag = '', error = '';
    try {
      if (def.gen === 'ficha') {
        window.setEtapaIA('visita'); window.setTonoIA('media'); window.setObjetivoIA('hoy');
        window.setExtensionIA('corto'); window.setSolucionIA('auto'); window.setIncluirMontoIA(true);
        window.setCifraIA('requerido'); window.setOfertaIA(''); window.setContextoIA('');
        window.setRelacionIA(def.recado ? 'referencia' : 'deudor');
        campos({ 'ia-telefono': '8341600611', 'ia-monto-manual': '1500', 'ia-atraso-manual': '12' });
        if (def.recado) campos({ 'ia-ref-tel': '8341234567', 'ia-ref-nombre': 'Lupita', 'ia-ref-contexto': 'es su hermana, vive en la misma calle' });
        await window.generarMensajeIA();
        texto = el('ia-preview').value; debug = el('ia-debug-linea').textContent; diag = String(globalThis._ultimoDiagIA || '');
      } else if (def.gen === 'negociacion') {
        campos({ 'ia-monto-manual': '2500', 'ia-neg-input': 'me pagan hasta el viernes' });
        for (const [k, v] of [['respuesta', 'nodinero'], ['detalle', 'me pagan hasta el viernes'], ['margen', 'pax'],
                              ['ofertaPax', '1800'], ['extension', 'normal'], ['fuente', 'pax'], ['monto', '2300']]) window.v2nSet(k, v);
        await window.generarMensajeNegociacionIA();
        texto = el('ia-neg-preview').value; debug = el('ia-neg-debug-linea').textContent;
      } else if (def.gen === 'libre') {
        campos({ 'dir-nombre': 'JUAN PEREZ LOPEZ', 'dir-telefono': '8341234567', 'dir-cuenta': '0139-02720-4774',
                 'dir-monto': '850', 'dir-dias': '9' });
        for (const [k, v] of [['escena', 'visita'], ['relacion', 'deudor'], ['presion', 'media'], ['resultado', 'hoy']]) window.v2dSet(k, v);
        await window.generarMensajeDirecto();
        texto = el('dir-preview').value; debug = el('dir-debug-linea').textContent;
      } else if (def.gen === 'negDirecta') {
        campos({ 'dir-nombre': 'JUAN PEREZ LOPEZ', 'dir-telefono': '8341234567', 'dir-monto': '900',
                 'dir-neg-input': 'ahorita no tengo, le pago la otra semana' });
        window.setDirNegIncluirMonto(true); window.setDirNegExtension('corto');
        await window.generarNegociacionDirecto();
        texto = el('dir-neg-preview').value; debug = el('dir-neg-debug-linea').textContent;
      } else if (def.gen === 'legal') {
        campos({ 'resp-input': 'Ya les dije que no voy a pagar, eso es un robo y los voy a demandar.' });
        window.setRespTonoIA('formal'); window.setRespExtensionIA('normal');
        await window.generarRespuestaLegal();
        texto = el('resp-preview').value; debug = el('resp-copiar-msg').textContent;
      } else if (def.gen === 'sms') {
        texto = await smsGenerar(globalThis.DB.cli1);
        debug = consola.join('\n');
      }
    } catch (e) {
      error = String((e && e.message) || e);
    }
    const lsFoto = Object.fromEntries([...almacen.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
    salida.push({ nombre: def.nombre, peticiones: esc.peticiones, gemini: esc.gemini, texto, debug, diag,
                  avisos: esc.avisos, ls: lsFoto, error, sobrantes: esc.pasos.length, demas: esc.demas });
  }
  await new Promise(listo => process.stdout.write(JSON.stringify(salida), listo));
}

if (process.argv[2] === '--hijo') {
  try { await hijo(process.argv[3], process.argv[4]); process.exit(0); }
  catch (e) { process.stderr.write(String((e && e.stack) || e)); process.exit(3); }
}

// ═════════════════════════════════════════════════════════════════════
// EL PADRE: arma los cuatro montajes y compara
// ═════════════════════════════════════════════════════════════════════

const git = (...a) => execFileSync('git', a, { cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 << 20 });
const tmp = mkdtempSync(join(tmpdir(), 'final-telefono-'));
const hechos = [], fallos = [];
const cuenta = { A: [0, 0], B: [0, 0], C: [0, 0] };
function comprueba(sec, que, ok, detalle) {
  cuenta[sec][0]++; if (!ok) cuenta[sec][1]++;
  (ok ? hechos : fallos).push({ sec, linea: (ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '\n        ' + detalle : '') });
}
const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x))
  ? Object.fromEntries(Object.keys(x).sort().map(key => [key, x[key]])) : x);

// www/ de hoy, copiado (así el handler, que importa el www/ del repo, no
// comparte instancias de módulo con el teléfono en ningún montaje).
function copiaWww(nombre, cambio) {
  const d = join(tmp, nombre);
  cpSync(join(RAIZ, 'www'), d, { recursive: true });
  const f = join(d, 'ia-mensajes.js');
  let s = readFileSync(f, 'utf8');
  if (cambio) {
    const a = 'export const MENSAJE_FINAL_SERVIDOR = true;';
    if (s.split(a).length !== 2) throw new Error('no se encontró una sola vez «' + a + '» en ia-mensajes.js');
    s = s.replace(a, 'export const MENSAJE_FINAL_SERVIDOR = false;');
  }
  // v418: el modo crudo (MENSAJE_CRUDO_SERVIDOR) se apaga en TODOS los
  // montajes. Esta herramienta prueba el modo final contra el teléfono de
  // antes y contra un servidor de antes, y ninguno de los dos conoce el
  // crudo. El crudo tiene las suyas: entrada-cruda.mjs y
  // neg-libre-servidor.mjs.
  const c = 'export const MENSAJE_CRUDO_SERVIDOR = true;';
  if (s.includes(c)) s = s.replace(c, 'export const MENSAJE_CRUDO_SERVIDOR = false;');
  writeFileSync(f, s);
  return d;
}
// La última versión de www/ sin el interruptor, y el armar-prompt
// anterior al modo final: HEAD mientras no se haya hecho el commit, y la
// versión previa después.
function refSin(ruta, marca) {
  // Todos los commits, no solo los que tocaron `ruta`: la referencia tiene
  // que ser el árbol de www/ JUSTO antes del cambio, y el último commit que
  // tocó este archivo puede ser más viejo que otros cambios de www/.
  const refs = git('log', '--format=%H', 'HEAD').toString().split('\n').filter(Boolean);
  for (const ref of refs) {
    let src = '';
    try { src = git('show', ref + ':' + ruta).toString(); } catch { continue; }
    if (!src.includes(marca)) return { ref, src };
  }
  throw new Error('ninguna versión de ' + ruta + ' en git sin «' + marca + '» (¿clon superficial?)');
}

let montajes;
let refHead = '', refViejo = '';
try {
  const www = refSin('www/ia-mensajes.js', 'MENSAJE_FINAL_SERVIDOR');
  refHead = www.ref === 'HEAD' ? 'HEAD' : www.ref.slice(0, 7);
  const dHead = join(tmp, 'head');
  mkdirSync(dHead);
  execFileSync('tar', ['-x', '-C', dHead], { input: git('archive', '--format=tar', www.ref, 'www') });
  const viejo = refSin('netlify/functions/armar-prompt.mjs', 'responderFinal(');
  refViejo = viejo.ref === 'HEAD' ? 'HEAD' : viejo.ref.slice(0, 7);
  const base = pathToFileURL(RAIZ).href.replace(/\/?$/, '/');
  const copiaViejo = viejo.src.replace(/from\s+'\.\.\/\.\.\//g, "from '" + base);
  const fViejo = join(tmp, 'armar-prompt-viejo.mjs');
  writeFileSync(fViejo, copiaViejo);
  const hNuevo = pathToFileURL(join(RAIZ, 'netlify/functions/armar-prompt.mjs')).href;
  montajes = {
    ON: [copiaWww('on', false), hNuevo],
    OFF: [copiaWww('off', true), hNuevo],
    HEAD: [join(dHead, 'www'), hNuevo],
    VIEJO: [copiaWww('viejo', false), pathToFileURL(fViejo).href],
  };
} catch (e) {
  console.log('\n  ✗ no se pudieron armar los montajes: ' + String((e && e.message) || e) + '\n');
  rmSync(tmp, { recursive: true, force: true });
  process.exit(1);
}

function correrHijo([www, handler]) {
  return new Promise(resuelve => {
    const p = spawn(process.execPath, [ESTE, '--hijo', www, handler], { cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    // Texto decodificado por el flujo, no trozo por trozo: una «é» partida
    // entre dos trozos salía como «��» y la comparación fallaba en falso.
    p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8');
    p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err += d; });
    p.on('close', code => resuelve({ code, out, err }));
  });
}
const nombres = Object.keys(montajes);
const crudos = await Promise.all(nombres.map(k => correrHijo(montajes[k])));
rmSync(tmp, { recursive: true, force: true });
const M = {};
for (let i = 0; i < nombres.length; i++) {
  const h = crudos[i];
  const errs = h.err.split('\n').filter(l => l && !/MODULE_TYPELESS|Reparsing as ES|To eliminate this|trace-warnings/.test(l)).join('\n');
  try { M[nombres[i]] = JSON.parse(h.out); }
  catch { console.log('\n  ✗ el montaje ' + nombres[i] + ' no terminó (código ' + h.code + '):\n' + errs.slice(-1500) + '\n'); process.exit(1); }
}

const quitaEtiqueta = s => String(s || '').replace(/ · revisión en (servidor|teléfono)/g, '').replace(/ {2}· {2}revisión: (servidor|teléfono)/g, '');
const sinFinal = p => {
  if (!p.url.endsWith('/armar-prompt')) return p.url + ' ' + p.cuerpo;
  try { const o = JSON.parse(p.cuerpo); delete o.final; delete o.revision; return p.url + ' ' + JSON.stringify(o); }
  catch { return p.url + ' ' + p.cuerpo; }
};
const aPrompt = r => r.peticiones.filter(p => p.url.endsWith('/armar-prompt'));
// Dónde empieza la diferencia entre dos listas, para no adivinar.
function primeraDiferencia(a, b, rotulo) {
  if (a.length !== b.length) return `${rotulo}: ${a.length} vs ${b.length}`;
  for (let k = 0; k < a.length; k++) {
    const x = typeof a[k] === 'string' ? a[k] : canon(a[k]), y = typeof b[k] === 'string' ? b[k] : canon(b[k]);
    if (x === y) continue;
    let j = 0; while (j < x.length && x[j] === y[j]) j++;
    return `${rotulo} #${k + 1}, carácter ${j}:\n        uno:  …${x.slice(Math.max(0, j - 70), j + 90)}\n        otro: …${y.slice(Math.max(0, j - 70), j + 90)}`;
  }
  return '';
}

for (let i = 0; i < ESCENARIOS.length; i++) {
  const def = ESCENARIOS[i];
  const on = M.ON[i], off = M.OFF[i], head = M.HEAD[i], viejo = M.VIEJO[i];
  const n = def.nombre;

  // Que cada montaje de verdad produjo un mensaje y consumió el guion
  // (cada uno cuenta en la sección que lo usa).
  for (const [k, r, sec] of [['ON', on, 'C'], ['OFF', off, 'A'], ['HEAD', head, 'A'], ['VIEJO', viejo, 'B']]) {
    comprueba(sec, `${n} · ${k}: llegó un mensaje al gestor, sin error`, !!r.texto && !r.error, r.error || JSON.stringify(r.avisos).slice(0, 200));
    comprueba(sec, `${n} · ${k}: usó todas las respuestas de Gemini y ninguna de más`, r.sobrantes === 0 && r.demas === 0,
      `sobrantes ${r.sobrantes} · de más ${r.demas}`);
  }

  // A · OFF = HEAD, todo.
  const campos = r => ({ peticiones: r.peticiones, gemini: r.gemini, texto: r.texto, debug: r.debug, diag: r.diag, avisos: r.avisos, ls: r.ls, error: r.error });
  comprueba('A', `${n}: apagado, idéntico a ${refHead} (lo que se manda, texto, diagnóstico, avisos, memoria)`,
    JSON.stringify(campos(off)) === JSON.stringify(campos(head)),
    ['peticiones', 'gemini', 'texto', 'debug', 'diag', 'avisos', 'ls'].filter(k => JSON.stringify(off[k]) !== JSON.stringify(head[k])).join(', ') + ' difiere');
  comprueba('A', `${n}: apagado, ningún cuerpo lleva final ni revision`, aPrompt(off).every(p => !/"final"|"revision"/.test(p.cuerpo)));

  // B · VIEJO (servidor sin `final`) = HEAD salvo lo que se agregó.
  comprueba('B', `${n}: servidor viejo, se manda lo mismo que en ${refHead} más final/revision`,
    JSON.stringify(viejo.peticiones.map(sinFinal)) === JSON.stringify(head.peticiones.map(sinFinal))
      && JSON.stringify(viejo.gemini) === JSON.stringify(head.gemini),
    primeraDiferencia(viejo.peticiones.map(sinFinal), head.peticiones.map(sinFinal), 'petición')
      || primeraDiferencia(viejo.gemini, head.gemini, 'llamada a Gemini'));
  comprueba('B', `${n}: servidor viejo, mismo texto, avisos y memoria que ${refHead}`,
    viejo.texto === head.texto && JSON.stringify(viejo.avisos) === JSON.stringify(head.avisos) && canon(viejo.ls) === canon(head.ls),
    'texto: ' + JSON.stringify(viejo.texto).slice(0, 120) + '\n        antes: ' + JSON.stringify(head.texto).slice(0, 120));
  comprueba('B', `${n}: servidor viejo, el diagnóstico es el de antes y dice «revisión en teléfono»`,
    quitaEtiqueta(viejo.debug) === head.debug && quitaEtiqueta(viejo.diag) === head.diag
      && /revisión en teléfono/.test(viejo.debug) && !/revisión en servidor/.test(viejo.debug + viejo.diag),
    viejo.debug.slice(0, 200));

  // C · ON = OFF en lo que ve el gestor.
  comprueba('C', `${n}: encendido, el gestor recibe el mismo texto que con la revisión local`, on.texto === off.texto,
    'servidor: ' + JSON.stringify(on.texto) + '\n        teléfono: ' + JSON.stringify(off.texto));
  comprueba('C', `${n}: encendido, mismos avisos y la misma memoria (se guarda la primera vuelta)`,
    JSON.stringify(on.avisos) === JSON.stringify(off.avisos) && canon(on.ls) === canon(off.ls),
    JSON.stringify(on.avisos) + ' / ' + JSON.stringify(off.avisos));
  comprueba('C', `${n}: encendido, el mismo diagnóstico del guardrail (salvo quién revisó)`,
    quitaEtiqueta(on.debug) === off.debug && quitaEtiqueta(on.diag) === off.diag,
    'servidor: ' + on.debug.slice(0, 160) + '\n        teléfono: ' + off.debug.slice(0, 160));
  const dice = (/revisión en servidor/.test(on.debug) ? 'servidor' : /revisión en teléfono/.test(on.debug) ? 'teléfono' : '?');
  comprueba('C', `${n}: encendido, la línea dice «revisión en ${def.espera}»`, dice === def.espera
      && (def.gen !== 'ficha' || on.diag.includes('revisión: ' + def.espera)), 'dice: ' + dice);
  let primerCuerpo = {};
  try { primerCuerpo = JSON.parse((aPrompt(on)[0] || {}).cuerpo || '{}'); } catch { /* queda vacío */ }
  comprueba('C', `${n}: encendido, el cuerpo pide final` + (def.gen === 'negociacion' ? ' y manda el monto manual de la ficha' : ''),
    primerCuerpo.final === true
      && (def.gen !== 'negociacion' || (primerCuerpo.revision && primerCuerpo.revision.montoManualFicha) === 2500),
    JSON.stringify({ final: primerCuerpo.final, revision: primerCuerpo.revision }));
  const correcciones = aPrompt(on).filter(p => p.cuerpo.includes('"correccion"')).length;
  comprueba('C', `${n}: encendido, ${def.correcciones || 0} petición(es) de corrección aparte`, correcciones === (def.correcciones || 0), correcciones + '');
  // Las llamadas a Gemini: las mismas, y la segunda vuelta igual venga de
  // donde venga. En negociación directa el teléfono corrige con SU prompt
  // de sistema (otro sorteo) y el servidor con el que escribió el texto:
  // ahí no se compara el sistema.
  const norm = g => ({ modelo: g.modelo, sistema: def.gen === 'negDirecta' ? null : g.sistema, contents: g.contents, generationConfig: g.generationConfig });
  comprueba('C', `${n}: encendido, las mismas llamadas a Gemini (la 2ª vuelta, idéntica a la del teléfono)`,
    on.gemini.length === off.gemini.length && on.gemini.every((g, k) => canon(norm(g)) === canon(norm(off.gemini[k]))),
    primeraDiferencia(on.gemini.map(norm), off.gemini.map(norm), 'llamada a Gemini'));
  if (def.espera === 'servidor') {
    comprueba('C', `${n}: encendido, el teléfono no revisó (ninguna llamada suya a gemini-proxy)`, on.gemini.every(g => g.via === 'servidor'));
  }
}

console.log('');
const TITULOS = {
  A: `A · interruptor apagado = ${refHead}, byte por byte`,
  B: `B · servidor viejo (${refViejo}, sin final) = ${refHead}`,
  C: 'C · encendido: el texto del servidor es el de la revisión local',
};
for (const sec of ['A', 'B', 'C']) {
  const propios = [...hechos, ...fallos].filter(x => x.sec === sec);
  console.log('  ── ' + TITULOS[sec] + ' ──');
  console.log(`  ✓ ${propios.filter(x => x.linea.startsWith('  ✓')).length} comprobaciones sobre ${ESCENARIOS.length} escenarios`);
  for (const x of propios.filter(x => x.linea.startsWith('  ✗'))) console.log(x.linea);
  console.log('');
}
const porGen = {};
for (const e of ESCENARIOS) porGen[e.gen] = (porGen[e.gen] || 0) + 1;
console.log('  escenarios por generador: ' + Object.entries(porGen).map(([k, v]) => k + ' ' + v).join(' · '));
console.log('');
console.log('════ A: ' + (cuenta.A[0] - cuenta.A[1]) + '/' + cuenta.A[0] +
            ' · B: ' + (cuenta.B[0] - cuenta.B[1]) + '/' + cuenta.B[0] +
            ' · C: ' + (cuenta.C[0] - cuenta.C[1]) + '/' + cuenta.C[0] +
            ' · comprobaciones: ' + (hechos.length + fallos.length) + ' · PROBLEMAS: ' + fallos.length + ' ════');
console.log('');
process.exit(fallos.length ? 1 : 0);
