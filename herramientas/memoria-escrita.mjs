#!/usr/bin/env node
/**
 * memoria-escrita.mjs — la memoria que devuelve el servidor es la que
 * escribe el teléfono (v419)
 * =====================================================================
 *
 * POR QUÉ EXISTE
 * --------------
 * Desde la v419 la hoja Mensaje de Kotlin (MensajeNativo.DESDE_KOTLIN) pide
 * el mensaje con el `crudo` y NO tiene la memoria de JS: la variedad de
 * aperturas, el último mensaje por situación, el historial, la ficha del
 * número y las palancas los calcula el servidor con las funciones de
 * www/ia-salida.js y los devuelve en `memoriaEscrita` ({clave: texto|null});
 * Kotlin solo los guarda en MemoriaIA. Y las cifras que la ficha guarda en
 * el cliente, en `clienteEscrito`.
 *
 * Si lo que devuelve el servidor se separa de lo que escribía el teléfono,
 * la memoria de la hoja nueva se va desviando sin que nada lo delate: el
 * mensaje repite aperturas, olvida lo que el cliente dijo, o pierde la
 * ficha del número.
 *
 * CÓMO LO COMPRUEBA — con los generadores DE VERDAD
 * -------------------------------------------------
 * En un proceso aparte (TZ=America/Monterrey, azar sembrado, Gemini
 * simulado) corre los cuatro generadores del teléfono tal cual —la ficha
 * (generarMensajeIA), la negociación v1, el número libre y la negociación
 * directa— sobre casos al azar con la memoria que haya (también rota), y
 * contra el handler REAL de armar-prompt:
 *   · ficha, negociación y número libre ya mandan el crudo: se le completa
 *     como lo manda Kotlin (la memoria de ANTES de generar, con las claves
 *     que solo se leen para escribir) y se toma su memoriaEscrita;
 *   · la negociación directa manda la entrada armada: se le pide además al
 *     handler con el crudo que manda Kotlin y las mismas respuestas.
 *
 *   A · lo que escribió el teléfono (localStorage después − antes) = la
 *       memoriaEscrita del servidor, clave por clave, palancas incluidas.
 *       Hasta la v420 las palancas eran la excepción declarada: el teléfono
 *       giraba además las de su prompt local (que no se mandó) —173 de 600
 *       casos— y en el recado del número libre las leía de 'recado' y las
 *       guardaba con la llave del teléfono. La v421 las gira una vez, las que
 *       se usaron, en la llave de la que se leen; y se comprueba además que
 *       las del servidor son las del prompt que usó.
 *   B · las cifras que la ficha escribe en el cliente = clienteEscrito.
 *   E · la negociación directa y la respuesta legal (que el teléfono manda
 *       armadas): con el crudo de Kotlin, la primera llamada a Gemini es la
 *       del teléfono —mismo prompt de sistema, turnos, parámetros y modelo—.
 *   D · el `diagnostico` que devuelve el servidor (con el `build` que manda
 *       Kotlin) = lo que la hoja de JS pinta: el bloque de la ficha o la
 *       línea de las demás, letra por letra.
 *   C · negativos: una escritura quitada en ia-salida.js, la firma de la
 *       respuesta legal armada distinto en ia-entrada.js, o las palancas como
 *       en la v420 (dos vueltas, o la llave del teléfono en el recado del
 *       número libre, en cualquiera de los dos lados), TIENE que verse.
 *
 *     node herramientas/memoria-escrita.mjs .
 *     node herramientas/memoria-escrita.mjs . --casos 200     (por generador; 120 si no se dice)
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ESTE = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(ESTE), '..');
const DIA = 864e5;
const GENS = ['cobranza', 'negociacion', 'libre', 'negociacionDirecta', 'legal'];
/** Los que el teléfono manda armados (no crudo): se piden además con el crudo de Kotlin. */
const SIN_CRUDO = ['negociacionDirecta', 'legal'];
const PREFIJOS = ['iaHistorial:', 'iaVar:', 'iaPrevMsg:', 'iaPalancas:', 'iaContacto:'];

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
function canon(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}

// ── Respuestas enlatadas ──
const R = t => ({ candidates: [{ content: { parts: [{ text: t }], role: 'model' }, finishReason: 'STOP' }] });
const FALLA = { error: { code: 400, message: 'falla simulada de Gemini' } };
const FIRMA = '\nControla Mx | Gestor asignado';
const T = {
  cobranza: {
    limpia: 'Buenas tardes, señora Araceli. Hoy paso por su domicilio para recibir su abono. ¿A qué hora la encuentro?',
    rechazada: 'Qué tal Araceli, tienes un atraso de $2,300 en tu cuenta. Paga hoy.' + FIRMA,
    corregida: 'Buenas tardes, señora Araceli. Hoy paso por su domicilio para recibir su abono pendiente. ¿A qué hora la encuentro?',
  },
  negociacion: {
    limpia: 'Entiendo que le pagan hasta el viernes, señora Araceli. Si hoy puede adelantar una parte, yo gestiono que lo demás quede para el viernes. ¿Con qué cantidad podría apoyarse hoy?',
    rechazada: 'Mira Araceli, te entiendo, pero tu saldo es de $2,300. ¿Cuánto puedes dar hoy?' + FIRMA,
    corregida: 'Entiendo que le pagan hasta el viernes, señora Araceli. Con lo que pueda hoy yo gestiono que lo demás quede para el viernes. ¿Con qué cantidad podría apoyarse hoy?',
  },
  libre: {
    limpia: 'Buenas tardes, don Juan. Hoy paso por su domicilio para recibir su abono. ¿A qué hora lo encuentro?',
    rechazada: 'Qué tal Juan, te escribo porque tienes un atraso de $850 en tu cuenta. ¿Me dices cuándo pasas?',
    corregida: 'Buenas tardes, don Juan. Hoy paso por su domicilio para recibir el abono que tiene pendiente. ¿A qué hora lo encuentro?',
  },
  legal: {
    limpia: 'Entiendo su molestia. Su cuenta tiene un saldo pendiente registrado y con gusto le explico las opciones para regularizarla. ¿Le parece si lo revisamos?',
    rechazada: 'Si no paga lo vamos a demandar y le embargamos.' + FIRMA,
    corregida: 'Entiendo su molestia. Su cuenta tiene un saldo pendiente registrado y con gusto le explico las opciones para ponerla al corriente. ¿Le parece si lo revisamos?',
  },
  negociacionDirecta: {
    limpia: 'Entiendo, don Juan. Si hoy puede adelantar una parte, lo demás lo vemos para la otra semana. ¿Con cuánto se apoya hoy?',
    rechazada: 'Mira Juan, debes $900 y los tienes que pagar ya.' + FIRMA,
    corregida: 'Entiendo, don Juan. Si hoy puede adelantar una parte, lo demás lo vemos para la otra semana. ¿Con qué cantidad se apoya hoy?',
  },
};

function generarCasos(n, semilla) {
  const r = sembrado(semilla);
  const uno = a => a[Math.floor(r() * a.length)];
  const entre = (a, b) => a + Math.floor(r() * (b - a + 1));
  const quiza = p => r() < p;
  const casos = [];
  for (let i = 0; i < n * GENS.length; i++) {
    const gen = GENS[i % GENS.length];
    const ahora = Date.UTC(2026, 8, 29, 18, 30) + entre(-40, 40) * DIA + entre(-600, 600) * 60000;
    const clave = '-M' + i;
    const turnos = () => {
      if (quiza(0.05)) return uno(['{roto', '[]', '"texto"']);
      const t = [];
      for (let k = entre(0, 5); k > 0; k--) {
        t.push(quiza(0.05) ? null : { quien: uno(['cliente', 'gestor']), texto: uno(['le pago el viernes', 'Buenas tardes, paso hoy por su abono de $500.', 'ya pagué']),
          ...(quiza(0.05) ? {} : { fecha: ahora - uno([0, 1, 10, 29, 31, 40]) * DIA }) });
      }
      return JSON.stringify(t);
    };
    const variedad = () => (quiza(0.05) ? '{roto' : JSON.stringify({ a: ['Buenas tardes señora NOMBRE (cuenta)'].slice(0, entre(0, 1)), c: ['¿Me confirma a qué hora?'].slice(0, entre(0, 1)) }));
    const palancas = () => (quiza(0.05) ? '[roto' : JSON.stringify([['avance', 'confianza'], ['cercania']].slice(0, entre(0, 2))));
    const contacto = () => JSON.stringify({ nombre: uno(['Rosa', '']), monto: uno(['850', '']), actualizado: ahora - uno([1, 40]) * DIA });
    const memoria = {};
    const tel = uno(['8341600611', '834 160 0611', '1600611', 8341600611]);
    const cliente = {
      nombre: uno(['ARACELI MARTINEZ SOLIS', 'MARTINEZ SOLIS ARACELI', 'KENIA']), telefono: tel,
      numCliente: uno(['01-01-07604-44859523', '', '0139-02720-4774']), tipo: uno(['', '', 'ruta']),
      numeroPagos: uno([30, 12]), pagosRealizados: entre(0, 12), cuotaSemanal: uno([304, '450']),
      diaPago: uno(['Sábado', 'Lunes', 'Domingo']), fechaInicio: '2026-0' + entre(1, 8) + '-0' + entre(1, 9),
      ...(quiza(0.4) ? { pagoRequerido: uno([760, '1696']), pagoFecha: '2026-09-' + String(entre(10, 28)).padStart(2, '0') } : {}),
    };
    const tel10 = String(tel).replace(/\D/g, '').slice(-10);
    const claveHist = tel10.length === 10 ? 'tel:' + tel10 : clave;
    let hoja;
    if (gen === 'cobranza') {
      const relacion = quiza(0.25) ? 'referencia' : 'deudor';
      hoja = {
        etapa: uno(['visita', 'seguimiento', 'notificacion', 'dialogo']), objetivo: uno(['hoy', 'salida']), tono: uno(['suave', 'media', 'alta']),
        solucion: 'auto', relacion, contexto: uno(['', 'no ha contestado los de ayer']), oferta: '',
        extension: uno(['corto', 'normal', 'detallado']), monto: quiza(0.6), cifra: uno(['requerido', 'requerido', 'sugerido']),
        refTel: relacion === 'referencia' ? uno(['8341234567', '834 123 4567']) : '', refNombre: relacion === 'referencia' ? uno(['', 'Lupita']) : '',
        refContexto: relacion === 'referencia' ? uno(['', 'es su hermana']) : '',
        montoManual: uno(['', '1500', '1,500']), pagoSugerido: uno(['', '1050']), atraso: uno(['', '12', '45']), lineas: uno(['', '', '5']),
        telContacto: uno(['', '8341112233']),
      };
      const ref10 = String(hoja.refTel).replace(/\D/g, '').slice(-10);
      if (quiza(0.5)) memoria[`iaPrevMsg:${clave}:${hoja.etapa}`] = 'Buenas tardes, le recuerdo su abono de hoy.';
      if (quiza(0.6)) memoria['iaVar:ficha'] = variedad();
      if (quiza(0.4)) memoria['iaVar:recado'] = variedad();
      if (quiza(0.6)) memoria['iaHistorial:' + claveHist] = turnos();
      if (ref10.length === 10 && quiza(0.6)) memoria['iaHistorial:tel:' + ref10] = turnos();
      if (quiza(0.5)) memoria['iaPalancas:' + clave] = palancas();
      if (quiza(0.4)) memoria['iaPalancas:recado'] = palancas();
    } else if (gen === 'negociacion') {
      hoja = { entrada: uno(['me pagan hasta el viernes', 'ya pagué ayer en la tienda', '']), extension: uno(['corto', 'normal', 'detallado']),
               monto: quiza(0.6), montoManual: uno(['', '2500', '$900']), ofertaPax: '' };
      if (quiza(0.5)) memoria[`iaPrevMsg:${clave}:negociacion`] = 'Entiendo su situación, le propongo un abono.';
      if (quiza(0.5)) memoria['iaVar:neg'] = variedad();
      if (quiza(0.7)) memoria['iaHistorial:' + claveHist] = turnos();
    } else if (gen === 'libre') {
      const relacion = quiza(0.25) ? 'referencia' : 'deudor';
      hoja = {
        nombre: uno(['JUAN PEREZ LOPEZ', 'Rosa']), telefono: uno(['8341234567', '834 123 4567', '(834) 555-0101']),
        detalle: uno(['', 'no ha contestado los de ayer']), lineas: uno(['', '', '5']), monto: uno(['', '850', '1,200']), dias: uno(['', '9', '40']),
        cuenta: uno(['', '0139-02720-4774']), oferta: '', escena: uno(['visita', 'seguimiento', 'notificacion']), resultado: uno(['hoy', 'salida']),
        presion: uno(['suave', 'media', 'alta']), relacion, solucion: 'auto', extension: uno(['corto', 'normal', 'detallado']),
      };
      const t10 = hoja.telefono.replace(/\D/g, '').slice(-10);
      if (quiza(0.5)) memoria[`iaPrevMsg:dir:${t10}:directo`] = 'Buenas tardes, le escribo por su abono.';
      if (quiza(0.5)) memoria['iaVar:' + (relacion === 'referencia' ? 'recado' : 'dir')] = variedad();
      if (quiza(0.6)) memoria['iaHistorial:tel:' + t10] = turnos();
      if (quiza(0.5)) memoria['iaPalancas:tel:' + t10] = palancas();
      if (quiza(0.4)) memoria['iaPalancas:recado'] = palancas();
      if (quiza(0.5)) memoria['iaContacto:tel:' + t10] = contacto();
    } else if (gen === 'legal') {
      hoja = { entrada: uno(['eso es un robo, no debo eso', 'quién es usted', 'ya pagué y me siguen molestando, los voy a demandar']),
               tono: uno(['formal', 'cercano', 'firme', 'empatico']), extension: uno(['corto', 'normal', 'detallado']), lineas: uno(['', '', '4']) };
    } else {
      hoja = { nombre: uno(['JUAN PEREZ LOPEZ', 'Rosa']), telefono: uno(['8341234567', '834 123 4567']),
               entrada: uno(['ahorita no tengo, le pago la otra semana', 'le pago el viernes', '']),
               extension: uno(['corto', 'normal', 'detallado']), monto: quiza(0.5), montoTexto: uno(['', '900', '1,200']), dias: uno(['', '9']) };
      const t10 = hoja.telefono.replace(/\D/g, '').slice(-10);
      if (quiza(0.7)) memoria['iaHistorial:tel:' + t10] = turnos();
      if (quiza(0.5)) memoria[`iaPrevMsg:dir:${t10}:negociacion`] = 'Entiendo, le propongo un abono.';
      if (quiza(0.5)) memoria['iaVar:neg'] = variedad();
      if (quiza(0.5)) memoria['iaContacto:tel:' + t10] = contacto();
    }
    memoria['iaVar:otra'] = JSON.stringify({ a: ['OTRA PANTALLA'], c: [] });   // no se toca
    const guion = uno(['limpia', 'corrige', 'corrige', 'falla']);
    const t = T[gen];
    const pasos = guion === 'falla' ? [FALLA, FALLA, FALLA, FALLA] : guion === 'limpia' ? [R(t.limpia), R(t.corregida)] : [R(t.rechazada), R(t.corregida)];
    casos.push({ i, gen, ahora, clave, cliente, hoja, memoria, pasos, semilla: semilla * 104729 + i });
  }
  return casos;
}

// ═════════════════════════════════════════════════════════════════════
// EL HIJO
// ═════════════════════════════════════════════════════════════════════
async function hijo(raiz, archivoCasos, archivoSalida) {
  const wwwDir = join(raiz, 'www');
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
    set() { return true; }, has() { return true; }, apply() { return trampa; }, construct() { return trampa; },
  });
  const elementos = new Map();
  const crear = id => {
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
  const el = id => { if (!elementos.has(id)) elementos.set(id, crear(id)); return elementos.get(id); };
  const documento = new Proxy({}, {
    get(_, k) {
      if (k === 'getElementById') return el;
      if (k === 'querySelector') return () => null;
      if (k === 'querySelectorAll') return () => [];
      if (k === 'createElement') return () => crear('__nuevo');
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
  let esc = null;
  poner('ref', (db, ruta) => ({ ruta })); poner('db', {});
  poner('update', (r, datos) => { if (esc) esc.updates.push({ ruta: r && r.ruta, datos: JSON.parse(JSON.stringify(datos)) }); return Promise.resolve(); });
  poner('push', trampa); poner('onValue', trampa);
  poner('_traza', () => {});
  poner('fmt', n => '$' + n);
  poner('abrirWhatsAppTexto', () => {});
  poner('_confirmar', async () => true);
  const html = readFileSync(join(wwwDir, 'index.html'), 'utf8');
  const i0 = html.indexOf('function estadoCliente(c){');
  const iCal = html.indexOf('function calidadPago(c){');
  const i1 = html.indexOf('\n}\n', iCal);
  poner('calidadPago', new Function(html.slice(i0, i1 + 2) + '\nreturn calidadPago;')());

  const resp = (status, obj) => ({ ok: status >= 200 && status < 300, status, json: async () => obj });
  const gemini = (url, cuerpo) => {
    // Lo que recibe Gemini, para comparar el prompt (sección E).
    let b = {};
    try { b = JSON.parse(cuerpo); } catch { /* sin cuerpo */ }
    esc.llamadas.push({ modelo: b.modelo || (String(url).match(/models\/([^:]+):/) || [])[1] || null,
                        sistema: b.systemInstruction || null, contents: b.contents || null, generationConfig: b.generationConfig || null });
    const paso = esc.pasos.shift();
    if (!paso) return resp(500, { error: { code: 500, message: 'llamada de más a Gemini' } });
    return resp(paso.error ? paso.error.code : 200, paso);
  };
  process.env.GEMINI_API_KEY = 'clave-de-prueba';
  // v423: se compara contra la hoja de JS, que arma el prompt de siempre; el
  // prompt del gestor tiene su propia prueba (prompt-gestor-prueba.mjs).
  process.env.CONVAU_PROMPT_V3 = 'apagado';
  const { handler } = await import(pathToFileURL(join(raiz, 'netlify', 'functions', 'armar-prompt.mjs')).href);
  const E = await import(pathToFileURL(join(wwwDir, 'ia-entrada.js')).href);
  const S = await import(pathToFileURL(join(wwwDir, 'ia-salida.js')).href);
  // Kotlin manda el BUILD_IA del APK (WwwDelApk lo lee igual, de public/ia-mensajes.js).
  const BUILD = (readFileSync(join(wwwDir, 'ia-mensajes.js'), 'utf8').match(/const BUILD_IA = '([^']*)'/) || [])[1] || '';

  /**
   * El crudo como lo manda Kotlin: la memoria de ANTES de generar, con las
   * claves que solo se leen para escribir, y el cliente como está en la
   * cartera (el teléfono manda el suyo con las cifras de hoy ya puestas).
   */
  const comoKotlin = (crudo, clavesLeidas) => {
    const desde = ks => { const m = {}; for (const k of ks) m[k] = esc.antes.has(k) ? esc.antes.get(k) : null; return m; };
    const base = { ...crudo, memoria: desde(clavesLeidas), ...(crudo.cliente ? { cliente: JSON.parse(JSON.stringify(esc.cliente)) } : {}) };
    const d = E.desdeCrudoIA(JSON.parse(JSON.stringify(base)));
    return { ...base, build: BUILD, memoria: desde(new Set([...clavesLeidas, ...S.clavesParaEscribirIA(crudo.tipo, d.calc)])) };
  };
  const llamar = async cuerpo => {
    const r = await handler({ httpMethod: 'POST', body: cuerpo });
    return { status: r.statusCode, js: JSON.parse(r.body) };
  };
  globalThis.fetch = async (url, opciones = {}) => {
    const u = String(url);
    const cuerpo = typeof opciones.body === 'string' ? opciones.body : '';
    if (u.endsWith('/armar-prompt')) {
      let b = JSON.parse(cuerpo);
      // Los que el teléfono manda armados: el servidor sortea (el ÁNGULO…)
      // desde la misma semilla que cuando se le pide con el crudo de Kotlin.
      if (SIN_CRUDO.includes(esc.gen) && !b.correccion) Math.random = sembrado(esc.semilla + 1);
      if (b.crudo) { b = { ...b, crudo: comoKotlin(b.crudo, Object.keys(b.crudo.memoria || {})) }; esc.crudos++; }
      const { status, js } = await llamar(JSON.stringify(b));
      if (js && js.diagnostico !== undefined) esc.diag = js.diagnostico;
      if (b.crudo) esc.servidor = { memoriaEscrita: js.memoriaEscrita, clienteEscrito: js.clienteEscrito, palancas: js.palancas, memoriaError: js.memoriaError, geminiOk: !!(js.gemini && !js.gemini.error) };
      return resp(status, js);
    }
    if (u.endsWith('/gemini-proxy') || u.startsWith('https://generativelanguage.googleapis.com/')) return gemini(u, cuerpo);
    throw new Error('fetch inesperado: ' + u);
  };

  almacen.set('iaPanelV2', '0');
  globalThis._wk = casos[0].clave;
  globalThis.DB = { [casos[0].clave]: {} };
  globalThis._COMPROMISOS = {};
  const U = f => pathToFileURL(join(wwwDir, f)).href;
  await import(U('ia-nucleo.js'));
  await import(U('ia-shared.js'));
  await import(U('ia-mensajes.js'));
  await import(U('ia-negociacion.js'));
  await import(U('ia-directos.js'));
  await import(U('ia-legal.js'));
  await import(U('compromisos.js'));
  await new Promise(r => setTimeout(r, 20));
  const campos = o => { for (const [id, v] of Object.entries(o)) { el(id).value = v; if (window.campoEscribir) window.campoEscribir(id, v); } };

  const salida = [];
  for (const k of casos) {
    FIJO = k.ahora;
    Math.random = sembrado(k.semilla);
    almacen.clear();
    almacen.set('iaPanelV2', '0');
    for (const [n, v] of [['nombreGestor', 'Angel Ubaldo'], ['telControlaMx', '8341112222'], ['telGestor', '8343334444']]) almacen.set(n, v);
    for (const [n, v] of Object.entries(k.memoria)) almacen.set(n, v);
    elementos.clear();
    if (window.camposLimpiar) window.camposLimpiar('');
    globalThis.DB = { [k.clave]: JSON.parse(JSON.stringify(k.cliente)) };
    globalThis._wk = k.clave;
    globalThis._ultimoDiagIA = '';
    esc = { antes: new Map(almacen), pasos: JSON.parse(JSON.stringify(k.pasos)), updates: [], servidor: null, crudos: 0, avisos: [], cliente: k.cliente, diag: undefined, llamadas: [], gen: k.gen, semilla: k.semilla };
    globalThis._iaAvisar = m => esc.avisos.push(String(m));
    const h = k.hoja;
    let error = '', texto = '', dbgId = '';
    try {
      if (k.gen === 'cobranza') {
        window.setEtapaIA(h.etapa); window.setObjetivoIA(h.objetivo); window.setTonoIA(h.tono);
        window.setSolucionIA(h.solucion); window.setRelacionIA(h.relacion);
        window.setContextoIA(h.contexto); window.setOfertaIA(h.oferta);
        window.setExtensionIA(h.extension); window.setIncluirMontoIA(!!h.monto); window.setCifraIA(h.cifra);
        campos({ 'ia-ref-tel': h.refTel, 'ia-ref-nombre': h.refNombre, 'ia-ref-contexto': h.refContexto, 'ia-contexto': h.contexto,
                 'ia-oferta': h.oferta, 'ia-monto-manual': h.montoManual, 'ia-pago-sugerido': h.pagoSugerido,
                 'ia-atraso-manual': h.atraso, 'ia-lineas-custom': h.lineas, 'ia-telefono': h.telContacto });
        almacen.delete('iaTono');   // setTonoIA lo escribe: no es memoria de mensajes
        esc.antes = new Map(almacen);
        await window.generarMensajeIA();
        texto = el('ia-preview').value; dbgId = 'ia-debug-linea';
      } else if (k.gen === 'negociacion') {
        window.v2nSet('ofertaPax', h.ofertaPax);
        window.setExtensionNegIA(h.extension); window.setIncluirMontoNegIA(!!h.monto);
        campos({ 'ia-neg-input': h.entrada, 'ia-monto-manual': h.montoManual });
        await window.generarMensajeNegociacionIA();
        texto = el('ia-neg-preview').value; dbgId = 'ia-neg-debug-linea';
      } else if (k.gen === 'libre') {
        for (const [c2, v] of [['escena', h.escena], ['relacion', h.relacion], ['presion', h.presion], ['resultado', h.resultado]]) window.v2dSet(c2, v);
        window.setDirSolucion(h.solucion); window.setDirExtension(h.extension);
        campos({ 'dir-nombre': h.nombre, 'dir-telefono': h.telefono, 'dir-detalle': h.detalle, 'dir-lineas-custom': h.lineas,
                 'dir-monto': h.monto, 'dir-dias': h.dias, 'dir-cuenta': h.cuenta, 'dir-oferta': h.oferta });
        await window.generarMensajeDirecto();
        texto = el('dir-preview').value; dbgId = 'dir-debug-linea';
      } else if (k.gen === 'legal') {
        window.setRespTonoIA(h.tono); window.setRespExtensionIA(h.extension);
        campos({ 'resp-input': h.entrada, 'resp-lineas-custom': h.lineas });
        await window.generarRespuestaLegal();
        texto = el('resp-preview').value;
      } else {
        campos({ 'dir-nombre': h.nombre, 'dir-telefono': h.telefono, 'dir-neg-input': h.entrada, 'dir-monto': h.montoTexto, 'dir-dias': h.dias });
        window.setDirNegIncluirMonto(h.monto); window.setDirNegExtension(h.extension);
        await window.generarNegociacionDirecto();
        texto = el('dir-neg-preview').value; dbgId = 'dir-neg-debug-linea';
      }
    } catch (e) { error = String((e && e.message) || e); }
    // Lo que escribió el teléfono en la memoria de los mensajes.
    const telefono = {};
    const esMemoria = c => PREFIJOS.some(p => c.startsWith(p));
    for (const c of new Set([...esc.antes.keys(), ...almacen.keys()])) {
      if (!esMemoria(c)) continue;
      const a = esc.antes.has(c) ? esc.antes.get(c) : null, d = almacen.has(c) ? almacen.get(c) : null;
      if (a !== d) telefono[c] = d;
    }
    // La negociación directa no manda crudo: se le pide al handler con el de Kotlin.
    const llamadaTel = esc.llamadas[0] || null;
    let llamadaKotlin = null;
    if (SIN_CRUDO.includes(k.gen)) {
      const crudo = k.gen === 'legal'
        ? { v: 1, tipo: 'legal', hoja: { entrada: h.entrada, tono: h.tono, extension: h.extension, lineas: h.lineas },
            gestor: { nombre: almacen.get('nombreGestor'), telControlaMx: almacen.get('telControlaMx'), telGestor: almacen.get('telGestor'), ahora: k.ahora, zona: 'America/Monterrey' },
            memoria: {} }
        : { v: 1, tipo: 'negociacionDirecta',
            hoja: { nombre: h.nombre, telefono: h.telefono, entrada: h.entrada, extension: h.extension, monto: h.monto, montoTexto: h.montoTexto, dias: h.dias },
            gestor: { ahora: k.ahora, zona: 'America/Monterrey' }, memoria: {} };
      const leidas = [];
      try {
        E.desdeCrudoIA({ ...crudo, memoria: new Proxy({}, {
          getOwnPropertyDescriptor: (_, c) => { leidas.push(c); return { value: esc.antes.has(c) ? esc.antes.get(c) : null, configurable: true, enumerable: true, writable: true }; },
          get: (_, c) => (esc.antes.has(c) ? esc.antes.get(c) : null) }) });
        esc.pasos = JSON.parse(JSON.stringify(k.pasos));
        esc.llamadas = [];
        Math.random = sembrado(k.semilla + 1);
        const { js } = await llamar(JSON.stringify({ crudo: comoKotlin(crudo, leidas.filter(c => typeof c === 'string')), final: true }));
        llamadaKotlin = esc.llamadas[0] || null;
        esc.servidor = { memoriaEscrita: js.memoriaEscrita, clienteEscrito: js.clienteEscrito, palancas: js.palancas, memoriaError: js.memoriaError,
                         aviso: js.aviso, error: js.error && js.error.message, geminiOk: !!(js.gemini && !js.gemini.error), texto: js.final && js.final.texto,
                         diagnostico: js.diagnostico };
      } catch (e) { esc.servidor = { lanzo: String((e && e.message) || e) }; }
    }
    const pagos = esc.updates.filter(x => x.ruta === 'clientes/' + k.clave).map(x => x.datos);
    // Lo que la hoja de JS pinta como diagnóstico (_msgGenerar): el bloque de la ficha o la línea.
    const debugHoja = String(globalThis._ultimoDiagIA || '') || (dbgId ? String(el(dbgId).textContent || '') : '');
    const diagServidor = SIN_CRUDO.includes(k.gen) ? (esc.servidor && esc.servidor.diagnostico) : esc.diag;
    salida.push({ i: k.i, gen: k.gen, error, texto, telefono, servidor: esc.servidor, pagos, crudos: esc.crudos, avisos: esc.avisos, debugHoja, diagServidor,
                  llamadaTel, llamadaKotlin,
                  antes: Object.fromEntries([...esc.antes].filter(([c]) => esMemoria(c))) });
  }
  writeFileSync(archivoSalida, JSON.stringify(salida));
}

if (process.argv[2] === '--hijo') {
  try { await hijo(process.argv[3], process.argv[4], process.argv[5]); process.exit(0); }
  catch (e) { process.stderr.write(String((e && e.stack) || e)); process.exit(3); }
}

// ═════════════════════════════════════════════════════════════════════
// EL PADRE
// ═════════════════════════════════════════════════════════════════════
function correr(raiz, casos) {
  const tmp = mkdtempSync(join(tmpdir(), 'memoria-escrita-'));
  const fc = join(tmp, 'casos.json'), fs = join(tmp, 'salida.json');
  writeFileSync(fc, JSON.stringify(casos));
  const r = spawnSync(process.execPath, [ESTE, '--hijo', raiz, fc, fs], { env: { ...process.env, TZ: 'America/Monterrey' }, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) { rmSync(tmp, { recursive: true, force: true }); throw new Error('el teléfono no terminó (' + r.status + '):\n' + String(r.stderr).slice(-2500)); }
  const o = JSON.parse(readFileSync(fs, 'utf8'));
  rmSync(tmp, { recursive: true, force: true });
  return o;
}

/** Compara un caso. Devuelve {ok, motivo, palancas}. */
async function comparar(x, E) {
  const s = x.servidor;
  if (!s) {
    // Memoria rota (un historial que no es lista): el teléfono revienta al
    // leerla antes de pedir nada y no escribe; el servidor, con esa memoria
    // en el crudo, responde 400 con el mismo motivo (desdeCrudoIA lanza).
    // (El número libre alcanza a guardar la ficha del número antes de leer.)
    if (x.error && !x.crudos && Object.keys(x.telefono).every(c => c.startsWith('iaContacto:'))) return { ok: true, rota: true };
    return { ok: false, motivo: 'el servidor no devolvió nada (¿no hubo crudo?) · error del teléfono: ' + x.error };
  }
  if (s.lanzo) {
    // Sin nada que responder: el teléfono tampoco generó, con el mismo aviso
    // (y la hoja de Kotlin ni lo pide: _msgValidar exige lo que contestó).
    // (Al buscar lo último que dijo, el teléfono purga el historial vencido.)
    if (x.avisos.includes(s.lanzo) && Object.keys(x.telefono).every(c => c.startsWith('iaHistorial:'))) return { ok: true, sinGenerar: true };
    // Memoria rota: los dos revientan con el mismo motivo (el teléfono alcanza
    // a guardar la ficha del número).
    if (x.error === s.lanzo && Object.keys(x.telefono).every(c => c.startsWith('iaContacto:') || c.startsWith('iaHistorial:'))) return { ok: true, rota: true };
    return { ok: false, motivo: 'el crudo de Kotlin hizo lanzar a desdeCrudoIA: ' + s.lanzo + ' · avisos del teléfono: ' + x.avisos.join(' | ') };
  }
  if (s.memoriaError) return { ok: false, motivo: 'memoriaError: ' + s.memoriaError };
  const srv = s.memoriaEscrita || {};
  const tel = x.telefono;
  let palancas = 0;
  for (const c of new Set([...Object.keys(srv), ...Object.keys(tel)])) {
    if (c.startsWith('iaPalancas:') && Object.prototype.hasOwnProperty.call(srv, c)) {
      // El servidor gira solo las palancas que usó, desde lo que había antes.
      const esperado = (s.geminiOk && Array.isArray(s.palancas) && s.palancas.length)
        ? JSON.stringify(E.palancasConVueltaIA(x.antes[c] == null ? null : x.antes[c], s.palancas)) : undefined;
      if (srv[c] !== esperado) return { ok: false, motivo: `${c}: el servidor escribió ${srv[c]} y con las palancas que usó tocaba ${esperado}` };
      palancas++;
    }
    // v421: las palancas también, sin excepción (una vuelta, la misma llave).
    const a = Object.prototype.hasOwnProperty.call(tel, c) ? tel[c] : undefined;
    const b = Object.prototype.hasOwnProperty.call(srv, c) ? srv[c] : undefined;
    if (a !== b) return { ok: false, motivo: `${c}: el teléfono escribió ${a === undefined ? '(nada)' : JSON.stringify(a).slice(0, 300)} y el servidor ${b === undefined ? '(nada)' : JSON.stringify(b).slice(0, 300)}` };
  }
  // La negociación directa y la respuesta legal se pidieron dos veces: el
  // prompt (sección E) y el texto tienen que ser los mismos.
  if (SIN_CRUDO.includes(x.gen) && x.llamadaTel && canon(x.llamadaTel) !== canon(x.llamadaKotlin))
    return { ok: false, motivo: 'la primera llamada a Gemini con el crudo de Kotlin no es la del teléfono (ver E)' };
  if (SIN_CRUDO.includes(x.gen) && (x.texto || s.texto) && x.texto !== s.texto)
    return { ok: false, motivo: `el texto: el teléfono «${x.texto}» · con el crudo de Kotlin «${s.texto}»` };
  if (x.gen === 'cobranza') {
    const p = x.pagos.length ? x.pagos[x.pagos.length - 1] : null;
    if (canon(p) !== canon(s.clienteEscrito || null)) return { ok: false, motivo: `cifras del cliente: el teléfono ${canon(p)} · el servidor ${canon(s.clienteEscrito)}` };
  }
  return { ok: true, palancas };
}

/** El diagnóstico como texto ('' si no vino). */
function normalDiag(t) {
  return String(t == null ? '' : t);
}

async function principal() {
  const args = process.argv.slice(2);
  const raiz = args[0] && !args[0].startsWith('--') ? args[0] : RAIZ;
  const iN = args.indexOf('--casos');
  const N = iN >= 0 ? Math.max(4, Number(args[iN + 1]) || 120) : 120;
  const t0 = Date.now();
  const E = await import(pathToFileURL(join(raiz, 'www', 'ia-entrada.js')).href);
  const casos = generarCasos(N, 419419);
  let fallos = 0;
  const mal = s => { fallos++; console.log('  ✗ ' + s); };
  const bien = s => console.log('  ✓ ' + s);

  const res = correr(raiz, casos);
  console.log('A · la memoriaEscrita del servidor es lo que escribe el teléfono');
  const porGen = {};
  let palancas = 0, conEscrituras = 0, fallasGemini = 0, sinGenerar = 0, rotas = 0;
  for (const x of res) {
    const g = porGen[x.gen] || (porGen[x.gen] = { n: 0, ok: 0, primero: null });
    g.n++;
    const c = await comparar(x, E);
    if (c.ok) { g.ok++; if (c.palancas) palancas++; if (c.sinGenerar) sinGenerar++; if (c.rota) rotas++; }
    else if (!g.primero) g.primero = 'caso ' + x.i + ': ' + c.motivo;
    if (Object.keys(x.telefono).length) conEscrituras++;
    if (x.servidor && x.servidor.geminiOk === false) fallasGemini++;
  }
  for (const g of GENS) {
    const p = porGen[g] || { n: 0, ok: 0 };
    if (p.n && p.ok === p.n) bien(`${g}: ${p.ok}/${p.n} iguales`);
    else mal(`${g}: ${p.ok}/${p.n} iguales · ${p.primero || 'sin casos'}`);
  }
  bien(`${conEscrituras} casos con escrituras, ${fallasGemini} con Gemini caído (solo purga y ficha del número), ${sinGenerar} sin nada que responder (ninguno generó), ${rotas} con la memoria rota (el teléfono revienta antes de pedir); en ${palancas} las palancas giraron una vez, las mismas en los dos lados`);
  if (!palancas) mal('ningún caso giró palancas: el azar no las cubre');
  const sinCrudo = res.filter(x => !SIN_CRUDO.includes(x.gen) && !x.crudos && !x.error).length;
  if (sinCrudo) mal(`${sinCrudo} generaciones de ficha, negociación o número libre no mandaron crudo`);

  console.log('B · las cifras que la ficha guarda en el cliente = clienteEscrito');
  const cob = res.filter(x => x.gen === 'cobranza');
  const conPagos = cob.filter(x => x.pagos.length).length;
  (conPagos > 0 ? bien : mal)(`${conPagos} de ${cob.length} fichas guardaron cifras; todas comparadas en A`);

  console.log('D · el diagnóstico que devuelve el servidor es el que pinta la hoja de JS');
  for (const g of GENS) {
    const xs = res.filter(x => x.gen === g && x.texto);
    const dist = xs.filter(x => normalDiag(x.debugHoja) !== normalDiag(x.diagServidor));
    if (!dist.length) bien(`${g}: ${xs.length}/${xs.length} iguales`);
    else {
      const x = dist[0];
      const a = normalDiag(x.debugHoja).split('\n'), b = normalDiag(x.diagServidor).split('\n');
      let j = 0; while (j < a.length && a[j] === b[j]) j++;
      mal(`${g}: ${xs.length - dist.length}/${xs.length} iguales · caso ${x.i}, renglón ${j}: hoja «${a[j]}» · servidor «${b[j]}»`);
    }
  }

  console.log('E · negociación directa y respuesta legal: con el crudo de Kotlin, Gemini recibe EL MISMO prompt que con el teléfono');
  for (const g of SIN_CRUDO) {
    const xs = res.filter(x => x.gen === g && x.llamadaTel);
    const dist = xs.filter(x => canon(x.llamadaTel) !== canon(x.llamadaKotlin));
    if (xs.length && !dist.length) bien(`${g}: ${xs.length}/${xs.length} primeras llamadas iguales (prompt de sistema, turnos, parámetros y modelo)`);
    else if (!xs.length) mal(`${g}: ningún caso llegó a Gemini`);
    else {
      const x = dist[0];
      const a = JSON.stringify(x.llamadaTel), b = JSON.stringify(x.llamadaKotlin);
      let j = 0; while (j < a.length && a[j] === b[j]) j++;
      mal(`${g}: ${xs.length - dist.length}/${xs.length} iguales · caso ${x.i}: teléfono «…${a.slice(Math.max(0, j - 60), j + 80)}» · Kotlin «…${String(b).slice(Math.max(0, j - 60), j + 80)}»`);
    }
  }

  console.log('C · negativos: un cambio plantado en www/ (ia-salida.js, ia-entrada.js, ia-mensajes.js, ia-directos.js) TIENE que verse');
  const NEG = [
    ['ia-salida.js', 'sin la variedad de la negociación', "    if (texto) { guardarPrevIA(m, p.clave, 'negociacion', texto); registrarVariedadIA(m, 'neg', texto); }\n",
      "    if (texto) { guardarPrevIA(m, p.clave, 'negociacion', texto); }\n"],
    ['ia-salida.js', 'sin la ficha del número del número libre', '    guardarContactoDelFormularioIA(m, k._dirTel10, h.nombre, h.monto, h.dias, ahora);\n', ''],
    ['ia-salida.js', 'sin el turno del cliente de la negociación directa', "    agregarTurnoIA(m, clave, 'cliente', k.dijo, ahora);\n", ''],
    ['ia-entrada.js', 'la firma de la respuesta legal del crudo con otro separador',
      "  const firmaTelLinea = [telControlaMx, telGestorFirma].filter(Boolean).join(' - ');\n  return {\n    entrada: { tipo: 'legal'",
      "  const firmaTelLinea = [telControlaMx, telGestorFirma].filter(Boolean).join(' / ');\n  return {\n    entrada: { tipo: 'legal'"],
    // v421: las palancas como en la v420, en cualquiera de los dos lados.
    ['ia-mensajes.js', 'la ficha del teléfono gira también las palancas de su prompt local (v420)',
      "  const _clavePalancas = _esRecado ? _claveVarRecado : window._wk;\n",
      "  const _clavePalancas = _esRecado ? _claveVarRecado : window._wk;\n  guardarPalancasGastadasIA(_clavePalancas, _palancasLocales);\n"],
    ['ia-directos.js', 'el número libre del teléfono guarda las palancas del recado con la llave del teléfono (v420)',
      '            window.guardarPalancasGastadasIA(_claveVarD, js.palancas);', '            window.guardarPalancasGastadasIA(_claveHistDir, js.palancas);'],
    ['ia-salida.js', 'el servidor guarda las palancas del recado libre con la llave del teléfono (v420)',
      '    if (palancasOk) guardarPalancasIA(m, k._claveVarD, p.palancas);\n', '    if (palancasOk) guardarPalancasIA(m, k._claveHistDir, p.palancas);\n'],
  ];
  const chicos = generarCasos(Math.min(N, 60), 419419);
  for (const [archivo, nombre, buscar, poner] of NEG) {
    const tmp = mkdtempSync(join(tmpdir(), 'memoria-escrita-neg-'));
    try {
      cpSync(join(raiz, 'www'), join(tmp, 'www'), { recursive: true, filter: f => !/\.(png|jpe?g|webp|woff2?|ttf|ico)$/i.test(f) });
      cpSync(join(raiz, 'netlify'), join(tmp, 'netlify'), { recursive: true });
      const ruta = join(tmp, 'www', archivo);
      const s = readFileSync(ruta, 'utf8');
      if (s.split(buscar).length !== 2) throw new Error('el ancla del negativo no aparece una sola vez');
      writeFileSync(ruta, s.replace(buscar, () => poner));
      const E2 = await import(pathToFileURL(join(tmp, 'www', 'ia-entrada.js')).href);
      let distintos = 0;
      for (const x of correr(tmp, chicos)) if (!(await comparar(x, E2)).ok) distintos++;
      (distintos > 0 ? bien : mal)(`${nombre}: ${distintos} de ${chicos.length} casos distintos`);
    } catch (e) { mal(nombre + ': ' + String(e.message).split('\n')[0]); }
    finally { rmSync(tmp, { recursive: true, force: true }); }
  }

  console.log(`\n${fallos ? '✗ ' + fallos + ' fallo(s)' : '✓ Todo en verde'} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallos ? 1 : 0);
}

if (process.argv[2] !== '--hijo') await principal();
