#!/usr/bin/env node
/**
 * espejo-mensaje.mjs — la hoja Mensaje de Kotlin contra la de JS (v419)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * Desde la v419 la hoja Mensaje la lleva Kotlin (MensajeNativo.DESDE_KOTLIN):
 * el esquema de las seis combinaciones, el estado, las reglas de
 * _msgAplicar, la validación, el contexto, las cifras guardadas, las
 * plantillas, el cuerpo `crudo` que se manda a armar-prompt y lo que pasa al
 * enviar. Todo eso vive en native-plugins/nucleo/java/…/MensajeHoja.kt y
 * MensajeCrudo.kt. Esta herramienta:
 *
 *   1. CORRE LA HOJA DE JS DE VERDAD: las funciones de la sección «MENSAJE
 *      NATIVA» de www/index.html (recortadas, no copiadas) con los módulos
 *      REALES (ia-mensajes.js con su _iaOpcionesCobrar, ia-negociacion.js,
 *      ia-legal.js, ia-directos.js, compromisos.js), un DOM de mentira que
 *      entiende los chips que pintan los módulos, y localStorage de mentira.
 *   2. Le aplica miles de operaciones al azar —abrir, tocar chips (msgOpciones),
 *      cambiar de combinación (msgCombo), leer la foto de la oferta, generar,
 *      enviar, guardar— con las trampas de la cartera real (nombres en dos
 *      órdenes, ruta sin monto, teléfonos cortos o como número, cifras como
 *      texto, cifras guardadas vencidas, plantillas vacías, memoria rota).
 *   3. Después de cada operación toma una FOTO canónica: el contrato que se
 *      le pinta a la hoja (el mismo que _msgContrato), y lo que salió: el
 *      crudo que se manda a armar-prompt, el teléfono al que se abre
 *      WhatsApp, el turno que se guarda, la plantilla que se empuja.
 *   4. MensajeHojaTest.kt (lo GENERA esta herramienta con --junit-kotlin)
 *      trae el MISMO generador de operaciones, corre MensajeHoja/MensajeCrudo
 *      y compara su foto con la huella (FNV-1a) de la de JS, caso por caso.
 *      Si difieren, la prueba enseña la foto de Kotlin y
 *          node herramientas/espejo-mensaje.mjs --caso N
 *      la de JS.
 *
 * LO QUE LA HOJA DE KOTLIN HACE DISTINTO A PROPÓSITO (y aquí se cuenta):
 *   · Las dos preguntas del recado que solo sabe el motor (el nombre de la
 *     referencia que le contaría el asunto; la nota que dice que no se le
 *     escriba) las contesta el servidor en el mismo viaje (crudo.validar →
 *     precondicionCrudoIA). Aquí se comprueba que el servidor da EL MISMO
 *     texto que _msgValidar en cada caso.
 *   · Los campos `ia-` se guardan por cliente, como dice ia-campos.js: la
 *     hoja de JS corre aquí sin los <input> de la ficha vieja para esos
 *     campos (el almacén manda, como en Kotlin), y la sección D comprueba
 *     que con ellos da exactamente lo mismo.
 *
 * LO QUE HASTA LA v420 SE COPIABA DE JS A PROPÓSITO Y LA v421 CORRIGIÓ EN
 * LOS DOS LADOS (sección H, cada uno con su negativo): con los <input> viejos
 * la hoja enseñaba lo tecleado para el cliente anterior (_msgVal); «Responder»
 * con el teléfono como número reventaba; leer la foto de la oferta apagaba
 * «Incluir cifras»; la oferta y los detalles pasaban de un cliente al
 * siguiente; el turno se guardaba y el número libre se limpiaba aunque
 * WhatsApp no se abriera, y la negociación libre no vaciaba de verdad lo que
 * contestó la persona; los interruptores de cifras de la negociación se
 * pintaban de una casilla que no se repintaba; la foto con un HTTP de error
 * o con el nombre del plan como número daba un error críptico de JS.
 *
 * Lo que cuenta al correr:
 *   A · MensajeHojaTest.kt trae las huellas de la hoja de JS de HOY (si JS
 *       cambió y nadie regeneró la prueba, falla aquí);
 *   B · qué cubrió el azar (crudos de cada tipo, WhatsApp, turnos…), y que
 *       ningún Enviar hizo reventar a JS;
 *   C · los avisos del recado que ahora da el servidor, iguales;
 *   D · con los <input> de la ficha vieja la hoja de JS da EXACTAMENTE lo
 *       mismo (v421: hasta la v420, 30 de 2 500 casos enseñaban lo de otro
 *       cliente);
 *   E · las tablas de MensajeHoja.kt son las del motor (ia-nucleo.js);
 *   F · el crudo que Kotlin manda para la negociación directa y la respuesta
 *       legal arma en el servidor la MISMA entrada que el teléfono;
 *   G · negativos: con una línea de _msgAplicar cambiada de orden, con un
 *       texto de _msgValidar cambiado, con una clave de memoria de menos o
 *       con un interruptor que no se repinta, las huellas TIENEN que cambiar;
 *   H · los fallos de la v421, uno por uno, en la hoja de JS de verdad; y con
 *       el código de la v420 plantado, cada comprobación TIENE que fallar.
 *
 * Uso:  node herramientas/espejo-mensaje.mjs              (compara con MensajeHojaTest.kt)
 *       node herramientas/espejo-mensaje.mjs --junit-kotlin > native-plugins/nucleo/test/mx/controla/convau/MensajeHojaTest.kt
 *       node herramientas/espejo-mensaje.mjs --caso 17     (la foto de JS de ese caso)
 */
import { readFileSync, writeFileSync, mkdtempSync, rmSync, cpSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const ESTE = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(ESTE), '..');
const ARGS = process.argv.slice(2);
const RUTA_TEST = join(RAIZ, 'native-plugins', 'nucleo', 'test', 'mx', 'controla', 'convau', 'MensajeHojaTest.kt');
const RUTA_HOJA = join(RAIZ, 'native-plugins', 'nucleo', 'java', 'mx', 'controla', 'convau', 'MensajeHoja.kt');
const N_CASOS = 2500;

// ═════════════════════════════════════════════════════════════════════
// LO QUE COMPARTEN ESTE ARCHIVO Y MensajeHojaTest.kt (se emite tal cual)
// ═════════════════════════════════════════════════════════════════════
const SEMILLA = 419001;
const DIA = 864e5;
const BASE = Date.UTC(2026, 8, 29, 18, 0);
const U = undefined;

const TURNOS1 = JSON.stringify([
  { quien: 'gestor', texto: 'Buenas tardes, paso hoy por su abono de $500.', fecha: BASE - 40 * DIA },
  { quien: 'cliente', texto: 'le pago el viernes', fecha: BASE - DIA }]);
const TURNOS2 = JSON.stringify([
  { quien: 'gestor', texto: 'Buenas tardes, paso hoy.', fecha: BASE - DIA }, null, 'texto suelto', { quien: 'gestor', texto: 'sin fecha' }]);
const MEM = [
  ['iaHistorial:', [null, null, '{roto', '[]', TURNOS1, TURNOS2]],
  ['iaVar:', [null, '{"a":["Hola NOMBRE"],"c":[]}', '{roto']],
  ['iaPrevMsg:', [null, 'Buenas tardes, le recuerdo su abono de hoy.']],
  ['iaPalancas:', [null, '[["avance","confianza"]]', '[roto']],
  ['iaContacto:', [null, JSON.stringify({ nombre: 'Rosa', monto: '850', actualizado: BASE })]],
];

const P = {
  nombreGestor: ['Angel Ubaldo', '  Angel Ubaldo  ', '', null],
  telControlaMx: ['8341112222', '', null],
  telGestor: ['8343334444', '', null],
  gestorActivo: ['Angel Ubaldo', 'García', null],
  plantillas: [
    {},
    { bienvenida: 'Hola {nombre}, su cuota es {cuota} ({diaPago}) — {gestor} {nada}' },
    { personalizadas: { '-P1': { texto: 'Buenas tardes, le recuerdo su pago', fecha: 1000 },
                        '-P2': { texto: '  Texto   con\nespacios  y más de veintiocho caracteres aquí', fecha: 3000 },
                        '-P3': { texto: '', fecha: 2000 } } },
    { recordatorio: '', vencido: 'Saldo {saldoPend} de {numeroPagos} · {pagosHechos}', personalizadas: { '-Q': { texto: 'Solo' } } },
  ],
  destinoAbrir: ['cliente', 'cliente', 'libre'],
  propositoAbrir: ['cobrar', 'cobrar', 'negociar', 'responder'],
  opIntermedia: ['opciones', 'opciones', 'combo', 'foto', 'fotoMal'],
  opFinal: ['generar', 'generar', 'generar', 'enviar', 'guardar', 'nada'],
  destinoCombo: ['cliente', 'libre'],
  propositoCombo: ['cobrar', 'negociar', 'responder', 'inventado'],
  fotoTextos: ['Regularización: inicial $500, $120 semanales por 10 semanas, total a pagar $1700', 'total a pagar $900'],
  fotoMotivos: ['No se leyó ningún dato del plan, intenta con otra foto.', ''],
  textosEnvio: ['Buenas tardes, paso hoy.', 'Mensaje de prueba para el cliente'],
  compTipo: ['pago', 'nota'],
  compEstado: ['incumplido', 'pendiente'],
  compMonto: [500, '750', 0],
  // valores de la hoja, por clave
  plantilla: ['__ia__', '__ia__', '__ia__', 'bienvenida', 'recordatorio', 'vencido', 'gracias', 'pers:-P1', 'pers:-P2', 'pers:-P3', 'pers:-Q', 'pers:nada', ''],
  etapa: ['visita', 'visita', 'seguimiento', 'notificacion', 'dialogo', 'inventada'],
  tono: ['suave', 'media', 'alta', 'firme'],
  monto: [true, false],
  cifra: ['requerido', 'sugerido', 'x'],
  montoManual: ['', '1500', '1,500', '$800', '0', 'abc', ' 760 '],
  pagoSugerido: ['', '1050', '$2,000', 'x'],
  atraso: ['', '12', '45', '0'],
  oferta: ['', '', 'Liquida con $3,320 en lugar de $5,100, solo hoy', '  '],
  relacion: ['deudor', 'deudor', 'referencia'],
  refTel: ['', '8341234567', '834 123 4567', '12345'],
  refNombre: ['', 'Lupita', 'la del crédito de Jorge'],
  refContexto: ['', 'es su hermana', 'pidió que no le escriba'],
  contexto: ['', 'no ha contestado los de ayer', '   '],
  solucion: ['auto', 'auto', 'abono', 'plan', 'liquidacion', 'reestructura'],
  extension: ['corto', 'normal', 'detallado', 'largo'],
  lineas: ['', '', '3', '7', 'x'],
  telContacto: ['', '8341112233'],
  objetivo: ['hoy', 'salida'],
  entrada: ['', 'me pagan hasta el viernes', 'ya pagué ayer'],
  extensionNeg: ['corto', 'normal', 'detallado'],
  montoNeg: [true, false],
  entradaResp: ['', 'eso es un robo, no debo eso', 'quién es usted'],
  tonoResp: ['formal', 'cercano', 'firme', 'empatico'],
  extensionResp: ['corto', 'normal', 'detallado'],
  lineasResp: ['', '4', 'x'],
  nombre: ['', 'JUAN PEREZ', '  Rosa  ', 'María de la Luz'],
  telefono: ['', '8341234567', '834 123 4567', '12345', '(834) 555-0101'],
  cuenta: ['', '0139-02720-4774'],
  entradaDirNeg: ['', 'le pago el viernes', 'ya no tengo trabajo, deme chance'],
  extensionDirNeg: ['corto', 'normal', 'detallado'],
  montoDirNeg: [true, false],
  montoDir: ['', '850', '1,200'],
};
const LLAVES = {
  'cliente:cobrar': ['plantilla', 'etapa', 'tono', 'monto', 'cifra', 'montoManual', 'pagoSugerido', 'atraso', 'oferta', 'relacion',
                     'refTel', 'refNombre', 'refContexto', 'contexto', 'solucion', 'extension', 'lineas', 'telContacto', 'objetivo'],
  'cliente:negociar': ['entrada', 'extensionNeg', 'montoNeg', 'montoManual'],
  'cliente:responder': ['entradaResp', 'tonoResp', 'extensionResp', 'lineasResp'],
  'libre:responder': ['nombre', 'telefono', 'entradaResp', 'tonoResp', 'extensionResp', 'lineasResp'],
  'libre:cobrar': ['nombre', 'telefono', 'etapa', 'tono', 'relacion', 'montoManual', 'atraso', 'cuenta', 'oferta', 'contexto', 'solucion', 'extension', 'objetivo'],
  'libre:negociar': ['nombre', 'telefono', 'entradaDirNeg', 'extensionDirNeg', 'montoDirNeg', 'montoDir'],
};
// Los campos del cliente, en orden. {iso: n} = la fecha de hoy + n días (hora de México).
const CLIENTE = [
  ['nombre', ['ARACELI MARTINEZ SOLIS', 'MARTINEZ SOLIS ARACELI', 'KENIA', '', 12345, U]],
  ['telefono', ['8341600611', '834 160 0611', '1600611', '', 8341600611, '+52 834 160 0611', U]],
  ['numCliente', ['01-01-07604-44859523', '', ' 0139-02720-4774 ', U]],
  ['tipo', ['', 'ruta', 'convenio', U]],
  ['numeroPagos', [30, 12, '30', 0, U]],
  ['pagosRealizados', [0, 3, 12, '9', U]],
  ['cuotaSemanal', [304, 304.5, '450', 0, U]],
  ['diaPago', ['Lunes', 'Sábado', 'Domingo', '  Martes ', 'Mañana', U]],
  ['pagoRequerido', [U, U, 760, '1696', 0]],
  ['pagoSugerido', [U, 1050, 0]],
  ['diasAtraso', [U, 12, '45', 0]],
  ['pagoFecha', [U, { iso: 0 }, { iso: -2 }, { iso: -9 }, '2026-09', '', 20260901]],
  ['historialPagos', [U, [{ fecha: '3/8/2026', monto: 304 }]]],
  ['fechaInicio', ['2026-06-01', U]],
];

// ═════════════════════════════════════════════════════════════════════
// EL GENERADOR (su gemelo en Kotlin está en kotlinDeLaPrueba, abajo)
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
function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
const p2 = n => String(n).padStart(2, '0');
function isoMx(ms) { const d = new Date(ms - 6 * 3600e3); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; }
function memValor(k, i) {
  for (const [pre, pool] of MEM) if (k.startsWith(pre)) return pool[parseInt(fnv(k + '#' + i), 16) % pool.length];
  return null;
}
/** La foto canónica: claves ordenadas, sin undefined, números como JS. */
function canon(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'null';
  if (typeof v === 'string') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  const ks = Object.keys(v).filter(k => v[k] !== undefined).sort();
  return '{' + ks.map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}

class Caso {
  constructor(i) {
    this.i = i;
    const r = sembrado(SEMILLA + i * 7919);
    this.r = r;
    this.ahora = BASE + this.entre(-10, 10) * DIA + this.entre(0, 23) * 3600000 + this.entre(0, 59) * 60000;
    this.gestor = { nombreGestor: this.uno(P.nombreGestor), telControlaMx: this.uno(P.telControlaMx), telGestor: this.uno(P.telGestor) };
    this.gestorActivo = this.uno(P.gestorActivo);
    this.plantillas = JSON.parse(JSON.stringify(this.uno(P.plantillas)));
    this.kA = '-C' + i + 'a'; this.kB = '-C' + i + 'b';
    this.clientes = { [this.kA]: this.cliente(), [this.kB]: this.cliente() };
    this.compromisos = {};
    for (const [ck, m] of [['-M1', this.kA], ['-M2', '-otro'], ['-M3', this.kB]]) {
      if (this.quiza(0.5)) {
        this.compromisos[ck] = { clienteKey: m, tipo: this.uno(P.compTipo), estado: this.uno(P.compEstado),
                                 fecha: isoMx(this.ahora - this.entre(0, 40) * DIA), monto: this.uno(P.compMonto) };
      }
    }
    this.nIntermedias = this.entre(0, 4);
  }
  uno(a) { return a[Math.floor(this.r() * a.length)]; }
  entre(a, b) { return a + Math.floor(this.r() * (b - a + 1)); }
  quiza(p) { return this.r() < p; }
  cliente() {
    const c = {};
    for (const [k, pool] of CLIENTE) {
      let x = this.uno(pool);
      if (x === undefined) continue;
      if (x && typeof x === 'object' && !Array.isArray(x) && 'iso' in x) x = isoMx(this.ahora + x.iso * DIA);
      c[k] = JSON.parse(JSON.stringify(x));
    }
    return c;
  }
  valores(combo) {
    const o = {};
    for (const k of LLAVES[combo] || []) {
      if (this.quiza(k === 'objetivo' ? 0.85 : 0.12)) continue;
      o[k] = this.uno(P[k]);
    }
    return o;
  }
  abrir() { return { op: 'abrir', destino: this.uno(P.destinoAbrir), proposito: this.uno(P.propositoAbrir), clave: this.uno([this.kA, this.kB]) }; }
  intermedia(combo) {
    const op = this.uno(P.opIntermedia);
    if (op === 'opciones') return { op, valores: this.valores(combo) };
    if (op === 'combo') return { op, destino: this.uno(P.destinoCombo), proposito: this.uno(P.propositoCombo), valores: this.valores(combo) };
    if (op === 'foto') return { op, texto: this.uno(P.fotoTextos) };
    return { op, motivo: this.uno(P.fotoMotivos) };
  }
  final(combo) {
    const op = this.uno(P.opFinal);
    if (op === 'generar') return { op, valores: this.valores(combo) };
    if (op === 'enviar' || op === 'guardar') return { op, texto: this.uno(P.textosEnvio) };
    return { op };
  }
  /** Lo que se generó, para saber si la diferencia es del generador o del port. */
  datos() { return { ahora: this.ahora, gestor: this.gestor, gestorActivo: this.gestorActivo, plantillas: this.plantillas, clientes: this.clientes, compromisos: this.compromisos }; }
}

// ═════════════════════════════════════════════════════════════════════
// EL HIJO: la hoja de JS de verdad (TZ=America/Monterrey)
// ═════════════════════════════════════════════════════════════════════
function recortarDe(html, inicio, fin) {
  const i = html.indexOf(inicio);
  if (i < 0) throw new Error('no se encontró: ' + inicio.slice(0, 60));
  const j = html.indexOf(fin, i);
  if (j < 0) throw new Error('no se encontró el final de: ' + inicio.slice(0, 60));
  return html.slice(i, j);
}
/** Una función entera por llaves (como en los demás espejos). */
function recortarFuncion(html, inicio) {
  const i = html.indexOf(inicio);
  if (i < 0) throw new Error('no se encontró: ' + inicio);
  let k = html.indexOf('{', i), prof = 0;
  const pila = [];
  for (; k < html.length; k++) {
    const c = html[k], s = html[k + 1];
    if (pila.length && pila[pila.length - 1] !== '{') {
      const q = pila[pila.length - 1];
      if (c === '\\') { k++; continue; }
      if (q === '`' && c === '$' && s === '{') { pila.push('{'); prof++; k++; continue; }
      if (c === q) pila.pop();
      continue;
    }
    if (c === '/' && s === '/') { k = html.indexOf('\n', k); continue; }
    if (c === '/' && s === '*') { k = html.indexOf('*/', k) + 1; continue; }
    if (c === '"' || c === "'" || c === '`') { pila.push(c); continue; }
    if (c === '{') { prof++; pila.push('{'); }
    else if (c === '}') { prof--; pila.pop(); if (prof === 0) break; }
  }
  return html.slice(i, k + 1);
}

async function hijo(htmlPath, wwwDir, salida, nCasos, modo) {
  console.log = () => {}; console.info = () => {}; console.warn = () => {}; console.error = () => {}; console.debug = () => {};
  const html = readFileSync(htmlPath, 'utf8');
  let FIJO = BASE;
  const DateReal = Date;
  globalThis.Date = class extends DateReal {
    constructor(...a) { if (a.length) super(...a); else super(FIJO); }
    static now() { return FIJO; }
  };
  const toReal = setTimeout;
  globalThis.setTimeout = (fn, ms, ...a) => ((ms || 0) >= 1000 ? 0 : toReal(fn, ms, ...a));

  // ── DOM de mentira ──
  const nada = () => trampa;
  const trampa = new Proxy(nada, {
    get(_, k) {
      if (k === Symbol.toPrimitive || k === 'toString' || k === 'valueOf') return () => '';
      if (k === Symbol.iterator) return function* () {};
      if (k === 'then') return undefined;
      if (k === 'length') return 0;
      return trampa;
    },
    set() { return true; }, has() { return true }, apply() { return trampa; }, construct() { return trampa; },
  });
  // v421: 'ia-contexto' e 'ia-oferta' también son del almacén (por cliente).
  const VIGILADOS_IA = new Set(['ia-monto-manual', 'ia-atraso-manual', 'ia-lineas-custom', 'ia-telefono', 'ia-neg-input',
    'ia-pago-sugerido', 'ia-ref-tel', 'ia-ref-nombre', 'ia-ref-contexto', 'ia-contexto', 'ia-oferta']);
  const conInputIa = modo.includes('conInput');   // sección D: con los <input> de la ficha vieja
  const botones = h => [...String(h || '').matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(m => {
    const attrs = m[1];
    const oc = (attrs.match(/onclick="([^"]*)"/) || [])[1] || '';
    const cl = (attrs.match(/class="([^"]*)"/) || [])[1] || '';
    return { getAttribute: n => (n === 'onclick' ? oc : null), textContent: m[2],
             classList: { contains: c => cl.split(/\s+/).includes(c) } };
  });
  const elementos = new Map();
  const crear = id => {
    const d = { id, value: '', textContent: '', innerHTML: '', disabled: false, checked: false, style: {}, dataset: {} };
    return new Proxy(d, {
      get(t, k) {
        if (k === 'querySelectorAll') return sel => (sel === 'button' ? botones(t.innerHTML) : []);
        if (k === 'querySelector') return () => null;
        if (k === 'classList') return { add() {}, remove() {}, toggle() {}, contains() { return false; } };
        if (k in t) return t[k];
        if (k === 'then' || typeof k === 'symbol') return undefined;
        return trampa;
      },
      set(t, k, v) { t[k] = v; return true; },
    });
  };
  const el = id => {
    if (!conInputIa && VIGILADOS_IA.has(id)) return null;
    if (!elementos.has(id)) elementos.set(id, crear(id));
    return elementos.get(id);
  };
  const documento = new Proxy({}, {
    get(_, k) {
      if (k === 'getElementById') return el;
      if (k === 'querySelector') return sel => {
        const m = String(sel).match(/^#([\w-]+) input\[type=checkbox\]$/);
        if (!m) return null;
        const e = el(m[1]); if (!e) return null;
        const inp = String(e.innerHTML).match(/<input\b[^>]*type="checkbox"[^>]*>/);
        return inp ? { checked: /\schecked[\s>]/.test(inp[0]) } : null;
      };
      if (k === 'querySelectorAll') return () => [];
      if (k === 'createElement') return () => crear('__nuevo');
      if (k === 'body' || k === 'documentElement') return el('__' + String(k));
      if (k === 'addEventListener' || k === 'removeEventListener') return () => {};
      if (k === 'then' || typeof k === 'symbol') return undefined;
      return trampa;
    },
    set() { return true; },
  });

  // ── localStorage de mentira: la memoria del caso sale de memValor ──
  let caso = null;
  let escrito = new Map();
  const esMemoria = k => MEM.some(([p]) => String(k).startsWith(p));
  const fijas = new Map([['iaPanelV2', '0'], ['iaTono', 'cercano']]);
  const ls = {
    getItem: k => {
      k = String(k);
      if (escrito.has(k)) return escrito.get(k);
      if (esMemoria(k)) return caso ? memValor(k, caso.i) : null;
      if (caso && (k === 'nombreGestor' || k === 'telControlaMx' || k === 'telGestor')) return caso.gestor[k];
      return fijas.has(k) ? fijas.get(k) : null;
    },
    setItem: (k, v) => { escrito.set(String(k), String(v)); },
    removeItem: k => { escrito.set(String(k), null); },
    clear: () => escrito.clear(),
    key: () => null,
    get length() { return 0; },
  };
  const poner = (n, v) => { try { globalThis[n] = v; } catch { /* de solo lectura */ } };
  globalThis.window = globalThis;
  poner('document', documento);
  poner('localStorage', ls); poner('sessionStorage', ls);
  poner('location', trampa); poner('matchMedia', () => trampa);
  poner('alert', () => {}); poner('requestAnimationFrame', () => 0);
  const oyentes = {};
  const R = { contratos: 0, wa: null, push: null, cuerpo: null, contratoEnRed: null };
  const MS = {
    addListener: (ev, fn) => { oyentes[ev] = fn; return Promise.resolve({ remove() {} }); },
    // v421: se guarda lo que se le pinta al abrir (H3 mira ESA hoja).
    mostrarMensaje: c => { R.contratos++; R.mostrado = c; return Promise.resolve(); },
    actualizarMensaje: () => { R.contratos++; return Promise.resolve({ abierta: true }); },
    cerrarMensaje: () => Promise.resolve(),
  };
  poner('Capacitor', { Plugins: new Proxy({
    MensajeSheetPlugin: MS,
    AjustesSheetPlugin: { abrirWhatsapp: o => { R.wa = { telefono: o.telefono, texto: o.texto }; return Promise.resolve(); } },
  }, { get: (t, k) => (k in t ? t[k] : (k === 'MemoriaIA' ? undefined : trampa)) }) });
  poner('ref', (db, ruta) => ({ ruta })); poner('db', {});
  poner('push', (r, valor) => { R.push = { ruta: r && r.ruta, valor: JSON.parse(JSON.stringify(valor)) }; return Promise.resolve(); });
  poner('update', () => Promise.resolve());
  poner('onValue', trampa);
  poner('_traza', () => {});
  poner('subirTelon', () => {}); poner('bajarTelon', () => {});
  poner('_confirmar', async () => true);

  const i0 = html.indexOf('function estadoCliente(c){');
  const iCal = html.indexOf('function calidadPago(c){');
  const i1 = html.indexOf('\n}\n', iCal);
  poner('calidadPago', new Function(html.slice(i0, i1 + 2) + '\nreturn calidadPago;')());

  globalThis.fetch = async (url, opciones = {}) => {
    const u = String(url);
    if (u.endsWith('/armar-prompt')) {
      if (R.cuerpo === null) { R.cuerpo = String(opciones.body); R.contratoEnRed = globalThis.__msg.contrato(); }
      throw new TypeError('corte simulado');
    }
    throw new TypeError('sin red');
  };

  globalThis._wk = null;
  globalThis.DB = {};
  globalThis._COMPROMISOS = {};
  const Uw = f => pathToFileURL(join(wwwDir, f)).href;
  await import(Uw('ia-nucleo.js'));
  await import(Uw('ia-shared.js'));
  await import(Uw('ia-mensajes.js'));
  await import(Uw('ia-negociacion.js'));
  await import(Uw('ia-legal.js'));
  await import(Uw('ia-directos.js'));
  await import(Uw('compromisos.js'));
  const NU = await import(Uw('ia-nucleo.js'));
  const E = await import(Uw('ia-entrada.js'));
  const S = await import(Uw('ia-salida.js'));
  const CAMPOS_JS = await import(Uw('ia-campos.js'));
  await new Promise(r => toReal(r, 30));

  // ── LOS DOS INTERRUPTORES QUE NO SE REPINTABAN (corregido en la v421) ──
  // «Incluir cifras» de la negociación y «Incluir el monto capturado» del
  // número libre: la hoja los pinta leyendo la casilla del DOM viejo. Hasta
  // la v420 setIncluirMontoNegIA / setDirNegIncluirMonto cambiaban la
  // variable SIN repintar la casilla, y aquí se repintaba a mano para
  // comparar lo demás. Desde la v421 se repintan solos: ya no se toca nada
  // (el negativo de G quita ese repintado y las huellas tienen que cambiar).

  // ── La sección MENSAJE NATIVA y lo que usa de index.html ──
  const codigo = ["'use strict';",
    'let PLANTILLAS = {};',
    recortarDe(html, 'const DEFAULT_PLANTILLAS = {', '\n\n// ── HELPERS'),
    recortarFuncion(html, 'function fmt(n)'),
    recortarFuncion(html, 'function _siNoAbre(promesa, queEs)'),
    recortarDe(html, "window.abrirWhatsAppTexto = function(telefono, texto){", '\n// ═══════════════════════════════════════════════════════════════════\n// PERMISOS NATIVOS'),
    recortarDe(html, 'function _msgEsNativa(){', '// ══════════════════════════════════════════════════════════════════\n// AJUSTES NATIVA'),
    `globalThis.__msg = {
      contrato: () => _msgContrato(),
      generar: v => _msgGenerar(v),
      abrir: (d, p) => _msgAbrirNativa(d, p),
      estado: () => ({ destino: _msgDestino, proposito: _msgProposito }),
      limpiar: () => { _msgTexto = ''; _msgAviso = ''; _msgDebug = ''; _msgGenerando = false; },
      forzarGenerando: () => { _msgGenerando = true; _msgAviso = ''; },
      plantillas: p => { PLANTILLAS = p; },
      validar: v => _msgValidar(v),
      textoPlantilla: k => _msgTextoPlantilla(k),
      reponer: () => _msgReponerPagos(),
    };`].join('\n');
  (0, eval)(codigo);

  const SALIDA = { 'cliente:cobrar': 'generarMensajeIA', 'cliente:negociar': 'generarMensajeNegociacionIA',
    'cliente:responder': 'generarRespuestaLegal', 'libre:responder': 'generarRespuestaLegal',
    'libre:cobrar': 'generarMensajeDirecto', 'libre:negociar': 'generarNegociacionDirecto' };
  const TIPO = { 'cliente:cobrar': 'cobranza', 'cliente:negociar': 'negociacion', 'cliente:responder': 'legal',
    'libre:responder': 'legal', 'libre:cobrar': 'libre', 'libre:negociar': 'negociacionDirecta' };
  const flush = async () => { for (let k = 0; k < 4; k++) await new Promise(r => toReal(r, 0)); };
  const contratoArbol = c => ({
    destinos: JSON.parse(c.destinosJson), propositos: JSON.parse(c.propositosJson), seleccion: JSON.parse(c.seleccionJson),
    contexto: JSON.parse(c.contextoJson), campos: JSON.parse(c.camposJson), texto: c.texto,
    acciones: JSON.parse(c.accionesJson), estado: JSON.parse(c.estadoJson),
  });
  const chipActivo = id => { const e = el(id); const b = e ? botones(e.innerHTML).find(x => x.classList.contains('active')) : null; return b ? (b.getAttribute('onclick').match(/\(\s*'([^']*)'\s*\)/) || [])[1] : null; };
  const casilla = id => { const q = documento.querySelector('#' + id + ' input[type=checkbox]'); return q ? q.checked : null; };
  const campoTexto = window.campoTexto;
  const combo = () => { const s = globalThis.__msg.estado(); return s.destino + ':' + s.proposito; };

  /** El crudo que Kotlin tiene que mandar, visto desde JS. */
  function crudoEsperado(tipo, cuerpoTel, v) {
    const ksLeidas = [];
    let hoja, cliente = null, clave = null, gestor, compromisos;
    const cli = caso.clientes[window._wk];
    if (tipo === 'cobranza' || tipo === 'negociacion' || tipo === 'libre') {
      const cr = JSON.parse(cuerpoTel).crudo;
      hoja = cr.hoja; gestor = cr.gestor; compromisos = cr.compromisos;
      if (tipo !== 'libre') { cliente = JSON.parse(JSON.stringify(cli)); clave = cr.clave; }
      ksLeidas.push(...Object.keys(cr.memoria || {}));
    } else if (tipo === 'negociacionDirecta') {
      hoja = { nombre: campoTexto('dir-nombre'), telefono: campoTexto('dir-telefono'), entrada: campoTexto('dir-neg-input'),
               extension: chipActivo('dir-neg-extension-chips'), monto: casilla('dir-neg-monto-check'),
               montoTexto: campoTexto('dir-monto'), dias: campoTexto('dir-dias') };
      gestor = { ahora: caso.ahora, zona: Intl.DateTimeFormat().resolvedOptions().timeZone };
    } else {
      hoja = { entrada: campoTexto('resp-input'), tono: chipActivo('resp-tono-chips'), extension: chipActivo('resp-extension-chips'),
               lineas: campoTexto('resp-lineas-custom') };
      gestor = { nombre: caso.gestor.nombreGestor, telControlaMx: caso.gestor.telControlaMx, telGestor: caso.gestor.telGestor,
                 ahora: caso.ahora, zona: Intl.DateTimeFormat().resolvedOptions().timeZone };
    }
    const crudo = { v: 1, tipo, ...(cliente ? { cliente, clave } : {}), hoja, gestor, memoria: {} };
    // Las claves: las que leyó la entrada (el lector del teléfono, o la del
    // servidor para los dos tipos nuevos) y las que se leen para escribir.
    let calc = null;
    const leidas = new Set(ksLeidas);
    try {
      const rec = [];
      // desdeCrudoIA pregunta con hasOwnProperty y luego lee: se apunta
      // cada clave que pregunta y se contesta con la memoria del caso.
      const d = E.desdeCrudoIA({ ...JSON.parse(JSON.stringify(crudo)), memoria: new Proxy({}, {
        getOwnPropertyDescriptor: (_, k) => { rec.push(k); return { value: memValor(String(k), caso.i), configurable: true, enumerable: true, writable: true }; },
        get: (_, k) => memValor(String(k), caso.i) }) });
      calc = d.calc;
      if (tipo === 'negociacionDirecta' || tipo === 'legal') for (const k of rec) if (typeof k === 'string') leidas.add(k);
    } catch (e) { calc = null; }
    for (const k of S.clavesParaEscribirIA(tipo, calc)) leidas.add(k);
    for (const k of leidas) crudo.memoria[k] = memValor(k, caso.i);
    if (tipo === 'cobranza') crudo.compromisos = compromisos;
    if (tipo === 'cobranza' && v.relacion === 'referencia') crudo.validar = { refNombre: v.refNombre || '', refContexto: v.refContexto || '' };
    return crudo;
  }

  if (modo === 'fijos') { writeFileSync(salida, JSON.stringify(await fijos({ E, S, NU, el, ls, escritoRef: () => escrito, ponerEscrito: m => { escrito = m; }, R, oyentes, html, wwwDir, setFijo: t => { FIJO = t; }, ponerCaso: c => { caso = c; } }))); return; }
  if (modo.startsWith('v421')) {
    writeFileSync(salida, JSON.stringify(await v421({ R, oyentes, contratoArbol, flush, escritoRef: () => escrito, ponerEscrito: m => { escrito = m; },
      setFijo: t => { FIJO = t; }, ponerCaso: c => { caso = c; } })));
    return;
  }

  const out = [];
  const cuentas = { avisoRecadoServidor: 0, avisoRecadoIgual: 0, crudos: {}, enviosWa: 0, turnos: 0, plantillas: 0, fotos: 0,
                    negDirLegal: 0, negDirLegalIgual: 0, fallosF: [], lanzos: [], nLanzos: 0, avisos: 0 };
  for (let i = 0; i < nCasos; i++) {
    caso = new Caso(i);
    FIJO = caso.ahora;
    escrito = new Map();
    globalThis.DB = JSON.parse(JSON.stringify(caso.clientes));
    globalThis._COMPROMISOS = JSON.parse(JSON.stringify(caso.compromisos));
    globalThis.GESTOR_ACTIVO = caso.gestorActivo == null ? undefined : { nombre: caso.gestorActivo };
    globalThis.__msg.plantillas(JSON.parse(JSON.stringify(caso.plantillas)));
    const fotos = [];
    const ops = [];
    // Sección D: ¿la hoja enseña en un campo `ia-` algo que no es lo del
    // cliente abierto? (el <input> viejo trae lo tecleado para otro)
    let fugaCaso = null;
    const mirarFuga = () => {
      if (!conInputIa || fugaCaso) return;
      const alm = CAMPOS_JS.camposVolcado();
      const amb = 'cliente:' + (globalThis._wk ? String(globalThis._wk) : 'sin-cliente') + '::';
      for (const id of VIGILADOS_IA) {
        const d = elementos.has(id) ? String(elementos.get(id).value || '') : '';
        if (d.trim() !== '' && d !== (alm[amb + id] || '')) { fugaCaso = { id, enPantalla: d, delCliente: alm[amb + id] || '' }; return; }
      }
    };
    const correr = async (op) => {
      R.wa = null; R.push = null; R.cuerpo = null; R.contratoEnRed = null;
      let extra = null;
      if (op.op === 'abrir') {
        if (op.destino === 'cliente') { globalThis._wk = op.clave; }
        globalThis.__msg.abrir(op.destino, op.proposito);
      } else if (op.op === 'opciones') {
        oyentes.msgOpciones({ valoresJson: JSON.stringify(op.valores) });
      } else if (op.op === 'combo') {
        oyentes.msgCombo({ destino: op.destino, proposito: op.proposito, valoresJson: JSON.stringify(op.valores) });
      } else if (op.op === 'foto' || op.op === 'fotoMal') {
        window.escanearOfertaPaxMensaje = async () => { if (op.op === 'foto') return op.texto; throw new Error(op.motivo); };
        await oyentes.msgFoto({ clave: 'oferta', dataUrl: 'data:image/jpeg;base64,AAAA' });
        cuentas.fotos++;
      } else if (op.op === 'generar') {
        const c0 = combo();
        await globalThis.__msg.generar(op.valores);
        await flush();
        let cuerpo = R.cuerpo, contrato = R.contratoEnRed;
        const tipo = TIPO[c0];
        const estadoAhora = globalThis.__msg.contrato();
        const avisoAhora = JSON.parse(estadoAhora.estadoJson).aviso;
        const v = op.valores;
        // Las dos preguntas del recado las contesta el servidor: Kotlin manda el
        // crudo con `validar`. Se comprueba aquí que el servidor diría lo mismo.
        if (!contrato && c0 === 'cliente:cobrar' && v.relacion === 'referencia' && avisoAhora) {
          const srv = E.precondicionCrudoIA({ refNombre: v.refNombre || '', refContexto: v.refContexto || '' });
          if (srv && srv === avisoAhora) {
            cuentas.avisoRecadoServidor++; cuentas.avisoRecadoIgual++;
            globalThis.__msg.forzarGenerando();
            contrato = globalThis.__msg.contrato();
            await window[SALIDA[c0]]();
            await flush();
            cuerpo = R.cuerpo;
          } else if (srv) { cuentas.avisoRecadoServidor++; }
        }
        if (contrato && (tipo === 'negociacionDirecta' || tipo === 'legal' || cuerpo)) {
          cuentas.crudos[tipo] = (cuentas.crudos[tipo] || 0) + 1;
          extra = { crudo: crudoEsperado(tipo, cuerpo, v) };
          if (tipo === 'negociacionDirecta' || tipo === 'legal') {
            // F: la entrada del servidor desde el crudo de Kotlin = lo que manda el teléfono.
            cuentas.negDirLegal++;
            const tel = cuerpo ? JSON.parse(cuerpo) : null;
            try {
              const d = E.desdeCrudoIA(JSON.parse(JSON.stringify(extra.crudo)));
              const a = { opciones: d.entrada.opciones, memoria: d.entrada.memoria || null };
              const b = tel ? { opciones: tel.opciones, memoria: tel.memoria || null } : null;
              if (b && canon(a) === canon(b)) cuentas.negDirLegalIgual++;
              else if (cuentas.fallosF.length < 3) cuentas.fallosF.push('caso ' + i + ' ' + tipo + ': servidor ' + canon(a).slice(0, 300) + ' · teléfono ' + (b ? canon(b).slice(0, 300) : 'sin cuerpo'));
            } catch (e) { if (cuentas.fallosF.length < 3) cuentas.fallosF.push('caso ' + i + ' ' + tipo + ': desdeCrudoIA lanzó ' + e.message); }
          }
          mirarFuga();
          ops.push({ op: op.op, contrato: contratoArbol(contrato), extra });
          globalThis.__msg.limpiar();
          return;
        }
      } else if (op.op === 'enviar') {
        const antes = new Map(escrito);
        // Hasta la v420, en «Responder» de la ficha un teléfono guardado como
        // NÚMERO hacía reventar a _msgEnviarRespuesta y Enviar no hacía nada.
        // Corregido en la v421: si algún Enviar vuelve a reventar, B lo dice
        // (y la foto ya no sería la de Kotlin).
        let lanzo = false;
        try { oyentes.msgEnviar({ texto: op.texto }); }
        catch (e) { lanzo = true; if (cuentas.lanzos.length < 3) cuentas.lanzos.push('caso ' + i + ': ' + e.message); cuentas.nLanzos++; }
        await flush();
        const cambios = {};
        for (const [k, x] of escrito) if (k.startsWith('iaHistorial:') && (!antes.has(k) || antes.get(k) !== x)) cambios[k] = x;
        if (R.wa) cuentas.enviosWa++;
        if (Object.keys(cambios).length) cuentas.turnos++;
        extra = lanzo ? { lanzo: true } : { wa: R.wa, cambios };
      } else if (op.op === 'guardar') {
        oyentes.msgGuardar({ texto: op.texto });
        await flush();
        if (R.push) cuentas.plantillas++;
        extra = { push: R.push };
      }
      mirarFuga();
      ops.push({ op: op.op, contrato: contratoArbol(globalThis.__msg.contrato()), extra });
    };
    await correr(caso.abrir());
    for (let j = 0; j < caso.nIntermedias; j++) await correr(caso.intermedia(combo()));
    await correr(caso.final(combo()));
    const fotoCaso = canon({ datos: caso.datos(), ops });
    for (const o of ops) if (o.contrato && o.contrato.estado && o.contrato.estado.aviso) cuentas.avisos++;
    out.push({ datos: fnv(canon(caso.datos())), resultado: fnv(fotoCaso), ops: ops.map(o => fnv(canon(o))), fuga: fugaCaso || undefined,
               foto: modo.startsWith('foto') ? fotoCaso : undefined });
  }
  writeFileSync(salida, JSON.stringify({ casos: out, cuentas }));
}

if (ARGS[0] === '--hijo') {
  try { await hijo(ARGS[1], ARGS[2], ARGS[3], Number(ARGS[4]), ARGS[5] || ''); await new Promise(r => process.stdout.write('', r)); process.exit(0); }
  catch (e) { process.stderr.write(String((e && e.stack) || e)); process.exit(3); }
}

// ═════════════════════════════════════════════════════════════════════
// EL PADRE
// ═════════════════════════════════════════════════════════════════════
function correrHijo(htmlPath, wwwDir, n, modo) {
  const tmp = mkdtempSync(join(tmpdir(), 'espejo-mensaje-'));
  const f = join(tmp, 'salida.json');
  const r = spawnSync(process.execPath, [ESTE, '--hijo', htmlPath, wwwDir, f, String(n), modo || ''],
    { cwd: RAIZ, env: { ...process.env, TZ: 'America/Monterrey' }, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) {
    const err = String(r.stderr || '').split('\n').filter(l => l && !/MODULE_TYPELESS|Reparsing as ES|To eliminate this|trace-warnings/.test(l)).join('\n');
    rmSync(tmp, { recursive: true, force: true });
    throw new Error('la hoja de JS no terminó (código ' + r.status + '):\n' + err.slice(-2500));
  }
  const o = JSON.parse(readFileSync(f, 'utf8'));
  rmSync(tmp, { recursive: true, force: true });
  return o;
}

// ═════════════════════════════════════════════════════════════════════
// LOS CASOS FIJOS: lo que el azar no alcanza (corren en el hijo)
// ═════════════════════════════════════════════════════════════════════
// Son funciones y no constantes: el hijo corre ANTES de que se lean las
// constantes de más abajo.
function casosFijos() {
  const resp = (...partes) => ({ candidates: [{ content: { parts: partes.map(t => (typeof t === 'string' ? { text: t } : t)) } }] });
  // Lo que puede contestar gemini-proxy a la foto de la oferta.
  const ofertas = [
    resp('{"nombrePlan":"Regularización","inicial":500,"semanal":"120","promocion":null,"plazo":10,"total":"$1,700"}'),
    resp({ thought: true, text: 'pensando en voz alta {"total": 1}' }, '```json\n{"total": 900}\n```'),
    resp('Aquí está: {"inicial": "1.5", "semanal": 0, "plazo": 4} y ya.'),
    resp('no se ve nada'),
    resp('null'),
    resp('{"nombrePlan":"  ","inicial":null}'),
    { error: { message: 'Cuota agotada' } },
    { error: { code: 500 } },
    {},
    { candidates: [] },
    resp('[1,2]'),
    resp('x {"a": {"b": 1} y'),
    resp('{"semanal":"2.5","plazo":"3.7","total":"12.49"}'),
    resp('{"total"', ': 450}'),
    resp('```\n{"inicial":"$ 300.00","promocion":"250"}\n```'),
    resp('{"total": -50}'),
    resp('{"total": "1.2.3"}'),
    resp('{"total": true, "plazo": 3, "semanal": 100}'),
    resp('{"total": 1e3}'),
    resp('  {"nombrePlan": "Liquidación", "promocion": "3,320"}  '),
    resp('{"nombrePlan": "Plan", "total": 0}'),
    resp({ text: '' }, { text: '{"total": 5}' }),
    resp('{"semanal": 100}'),
    resp('```json {"total": 77} ```'),
    resp('{"inicial": {"x": 5}, "total": [1, 2]}'),
  ];
  const T0 = BASE;
  const turno = (quien, texto, dias) => ({ quien, texto, fecha: T0 - dias * DIA });
  const muchos = JSON.stringify(Array.from({ length: 22 }, (_, n) => turno(n % 2 ? 'cliente' : 'gestor', 'turno ' + n, 25 - n)));
  const t = o => ({ clave: 'tel:8341600611', quien: 'gestor', texto: 'Hola', guardado: null, ahora: T0, ...o });
  const turnos = [
    t({}), t({ guardado: '' }), t({ guardado: '{roto' }), t({ guardado: '[]' }), t({ guardado: 'null' }),
    t({ guardado: '0' }), t({ guardado: '"texto"' }), t({ guardado: '{"a":1}' }),
    t({ guardado: TURNOS1, texto: '  Buenas tardes  ' }), t({ guardado: TURNOS2 }),
    t({ guardado: JSON.stringify([turno('gestor', 'Hola', 1)]) }),
    t({ guardado: JSON.stringify([turno('gestor', 'Hola', 40)]) }),
    t({ guardado: JSON.stringify([turno('cliente', 'Hola', 1)]) }),
    t({ guardado: muchos, texto: 'el 23' }),
    t({ guardado: JSON.stringify([turno('gestor', 'viejo', 31)]), texto: '   ' }),
    t({ texto: 'x'.repeat(700) }),
    t({ guardado: JSON.stringify([{ quien: 'gestor', texto: 'a', fecha: String(T0) }, { quien: 'gestor', texto: 'b', fecha: true }, { quien: 'gestor', texto: 'c', fecha: 0 }]), texto: 'd' }),
    t({ guardado: JSON.stringify([{ quien: 'gestor', texto: 'emoji \u{1F600} \u0001', fecha: T0 - DIA, extra: { z: 1, a: [1.5] } }]), texto: 'e' }),
    t({ guardado: JSON.stringify([turno('gestor', 'solo vencido', 45)]), texto: 'nuevo' }),
    t({ guardado: JSON.stringify([turno('gestor', 'solo vencido', 45)]), texto: '' }),
    t({ clave: 'recado', quien: 'cliente', guardado: TURNOS1, texto: 'le pago el viernes' }),
  ];
  const json = {
    validos: ['{"a":1,"b":[true,false,null],"c":"x"}', ' [1, 2.5, -0, 1e21, 5e-7, 0.1, 123456789012, 1E5, -0.5e-3] ',
      '"\\u00e9\\n\\t\\u0001\\ud83d\\ude00 \\udc00 \\/"', '{"a":1,"a":2}', '{"2":"x","1":"y","b":"z","10":"w","01":"v"}',
      '{"":{"":[]}}', '"\\u2028\\u2029"', '3', 'null', '"comillas \\" y barra \\\\"', TURNOS1, TURNOS2],
    invalidos: ['{roto', '[1,]', '01', '1.', '"\t"', "{'a':1}", 'NaN', '', ' ', '[1] x', '"\\x"', '{"a" 1}', '[', '-',
      '1e', '.5', '+1', 'tru', '"\\u12G4"', '{"a":1,}'],
  };
  const cfg = [['gemini-3.5-flash-lite', 300], ['gemini-2.5-flash', 300], ['', 100], ['gemini-3', 50]];
  const tonos = [null, '', 'formal', 'cercano', 'firme', 'empatico', 'suave', 'media', 'alta', 'x', 'Formal'];
  // v421 · el nombre del plan que no es texto: hacía reventar `.trim()` con
  // un TypeError críptico; ahora se dice, igual que en Kotlin.
  ofertas.push(resp('{"nombrePlan": 12, "total": 900}'), resp('{"nombrePlan": true, "inicial": 300}'),
               resp('{"nombrePlan": {"a": 1}, "total": 5}'), resp('{"nombrePlan": 0, "total": 450}'));
  // v421 · el código HTTP de gemini-proxy (res.ok, CLAUDE.md §9). `crudo` es
  // el cuerpo tal cual (puede no ser JSON); si no, `respuesta` es el JSON.
  const ofertasHttp = [
    { status: 500, crudo: '<html><body>Internal Server Error</body></html>' },
    { status: 502, crudo: '' },
    { status: 500, respuesta: { error: { code: 500 } } },
    { status: 503, respuesta: { error: { code: 503, message: '   ' } } },
    { status: 429, respuesta: { error: { code: 429, message: 'Cuota agotada' } } },
    { status: 400, respuesta: resp('{"total": 900}') },
    { status: 200, crudo: 'no es json' },
    { status: 200, crudo: '"texto"' },
    { status: 200, respuesta: resp('{"total": 900}') },
    { status: 200, respuesta: { error: { message: 'Clave inválida' } } },
  ];
  return { ofertas, ofertasHttp, turnos, json, cfg, tonos };
}

async function fijos({ S, html, wwwDir }) {
  const F = casosFijos();
  const out = { ofertas: [], ofertasHttp: [], turnos: [], cfg: [], tonos: [], json: { validos: [], invalidos: [] } };
  // La foto de la oferta: escanearOfertaPaxMensaje DE VERDAD, con la red de
  // mentira (sin canvas, ia-imagen.js deja la imagen como llegó).
  const escanear = window.escanearOfertaPaxMensaje;
  for (const respuesta of F.ofertas) {
    globalThis.fetch = async (url) => {
      if (String(url).endsWith('/armar-prompt')) return { ok: true, status: 200, json: async () => ({ prompt: 'PROMPT' }) };
      return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(respuesta)) };
    };
    try { out.ofertas.push({ respuesta, texto: await escanear('data:image/jpeg;base64,AAAA') }); }
    catch (e) { out.ofertas.push({ respuesta, motivo: String(e && e.message) }); }
  }
  // v421: con el código HTTP (res.json() de un cuerpo que no es JSON lanza,
  // como el de verdad).
  for (const c of F.ofertasHttp) {
    globalThis.fetch = async (url) => {
      if (String(url).endsWith('/armar-prompt')) return { ok: true, status: 200, json: async () => ({ prompt: 'PROMPT' }) };
      return { ok: c.status >= 200 && c.status < 300, status: c.status,
               json: async () => ('crudo' in c ? JSON.parse(c.crudo) : JSON.parse(JSON.stringify(c.respuesta))) };
    };
    try { out.ofertasHttp.push({ ...c, texto: await escanear('data:image/jpeg;base64,AAAA') }); }
    catch (e) { out.ofertasHttp.push({ ...c, motivo: String(e && e.message) }); }
  }
  // El turno al enviar: agregarTurnoIA de ia-salida.js (el de ia-mensajes.js
  // es él mismo con la memoria del teléfono).
  for (const c of F.turnos) {
    const mapa = new Map();
    const k0 = 'iaHistorial:' + c.clave;
    if (c.guardado !== null) mapa.set(k0, c.guardado);
    const cambios = {};
    const m = { leer: k => (mapa.has(k) ? mapa.get(k) : null),
                escribir: (k, x) => { mapa.set(k, String(x)); cambios[k] = String(x); },
                borrar: k => { mapa.delete(k); cambios[k] = null; } };
    let lanzo = false;
    try { S.agregarTurnoIA(m, c.clave, c.quien, c.texto, () => c.ahora, () => {}); } catch (e) { lanzo = true; }
    out.turnos.push({ ...c, cambios, lanzo });
  }
  const dir = readFileSync(join(wwwDir, 'ia-directos.js'), 'utf8');
  const cfgEscaneo = new Function(recortarFuncion(dir, 'function _cfgEscaneo(modelo, tokens)') + '\nreturn _cfgEscaneo;')();
  for (const [modelo, tokens] of F.cfg) out.cfg.push({ modelo, tokens, cfg: cfgEscaneo(modelo, tokens) });
  const men = readFileSync(join(wwwDir, 'ia-mensajes.js'), 'utf8');
  const tono = new Function('localStorage', 'window', recortarDe(men, 'const _TONO_A_PRESION', 'let _iaObjetivo') + '\nreturn _iaTono;');
  for (const g of F.tonos) out.tonos.push({ guardado: g, tono: tono({ getItem: () => g }, {}) });
  for (const s of F.json.validos) out.json.validos.push({ texto: s, sale: JSON.stringify(JSON.parse(s)) });
  for (const s of F.json.invalidos) { let ok = false; try { JSON.parse(s); ok = true; } catch (e) { /* lanza, como debe */ } if (!ok) out.json.invalidos.push(s); }
  void html;
  return out;
}

// ═════════════════════════════════════════════════════════════════════
// H · LOS FALLOS DE LA v421, UNO POR UNO (corren en el hijo, CON los <input>)
// ═════════════════════════════════════════════════════════════════════
// Hasta la v420 Kotlin copiaba estos fallos de JS para que el espejo diera
// idéntico; la v421 los corrigió en los dos lados. Aquí cada uno se pisa a
// propósito en la hoja de JS de verdad (las funciones de index.html con los
// módulos IA) y se mira el resultado. Corre con los <input> de la ficha vieja
// (modo 'v421-conInput'), que es donde vivía el de _msgVal. El padre planta
// el código de la v420 en una copia y exige que cada comprobación falle.
// Devuelve {clave: true | 'qué salió'}.
async function v421(x) {
  const { R, oyentes, contratoArbol, flush, escritoRef, ponerEscrito, setFijo, ponerCaso } = x;
  const M = globalThis.__msg;
  const out = {};
  const anota = (k, ok, detalle) => { out[k] = ok ? true : String(detalle); };
  const intenta = async (k, fn) => { try { await fn(); } catch (e) { anota(k, false, 'lanzó: ' + ((e && e.message) || e)); } };
  /** El valor del campo `clave` en el contrato de ahora, o en `c` (entrando a los grupos). */
  const campo = (clave, c) => {
    const plano = [];
    for (const f of contratoArbol(c || M.contrato()).campos) { if (f.tipo === 'grupo') plano.push(...f.campos); else plano.push(f); }
    const f = plano.find(y => y.clave === clave);
    return f ? f.valor : '(no está)';
  };
  const opciones = v => oyentes.msgOpciones({ valoresJson: JSON.stringify(v) });
  const MEDIODIA = Date.UTC(2026, 8, 29, 18, 0);   // 12:00 en Monterrey
  const NOCHE = Date.UTC(2026, 8, 30, 4, 0);       // 22:00 en Monterrey: fuera de horario
  const nuevo = (ahora, clientes) => {
    setFijo(ahora); ponerCaso(null); ponerEscrito(new Map());
    globalThis._waHorarioVisto = undefined;
    globalThis.DB = JSON.parse(JSON.stringify(clientes || {}));
    globalThis._COMPROMISOS = {};
    M.plantillas({}); M.limpiar();
    R.wa = null; R.cuerpo = null;
  };
  const turno = k => escritoRef().has('iaHistorial:' + k);

  // 3 · con los <input> viejos, abrir la hoja del siguiente cliente enseñaba
  // lo tecleado para el anterior (_msgVal leía el DOM antes de cambiar de
  // cajón). Se mira la hoja que se PINTA al abrir (mostrarMensaje): el
  // primer campo leído era el que se colaba, y luego otro campo vacío hacía
  // cambiar de cajón y vaciaba el <input>.
  await intenta('h3', async () => {
    nuevo(MEDIODIA, { '-H3A': { nombre: 'ANA LOPEZ', telefono: '8341600611' }, '-H3B': { nombre: 'BETO RUIZ', telefono: '8341600622' } });
    globalThis._wk = '-H3A'; M.abrir('cliente', 'cobrar');
    opciones({ montoManual: '800' });
    globalThis._wk = '-H3B'; M.abrir('cliente', 'cobrar');
    const enB = campo('montoManual', R.mostrado);
    globalThis._wk = '-H3A'; M.abrir('cliente', 'cobrar');
    const enA = campo('montoManual', R.mostrado);
    anota('h3', enB === '' && enA === '800', `la hoja que se abre para el cliente B enseña «${enB}» (tocaba «»); la de A, al volver, «${enA}» (tocaba «800»)`);
  });

  // 4 · «Responder» desde la ficha con el teléfono guardado como número.
  await intenta('h4', async () => {
    nuevo(MEDIODIA, { '-H4': { nombre: 'NUMERO', telefono: 8341600633 } });
    globalThis._wk = '-H4'; M.abrir('cliente', 'responder');
    let lanzo = '';
    try { oyentes.msgEnviar({ texto: 'Buenas tardes, con gusto le explico su cuenta.' }); } catch (e) { lanzo = String((e && e.message) || e); }
    await flush();
    anota('h4', !lanzo && R.wa && R.wa.telefono === '528341600633', lanzo ? 'Enviar reventó: ' + lanzo : 'WhatsApp: ' + JSON.stringify(R.wa));
  });

  // 5 · leer bien la foto de la oferta no apaga «Incluir cifras».
  await intenta('h5', async () => {
    nuevo(MEDIODIA, { '-H5': { nombre: 'ANA LOPEZ', telefono: '8341600611' } });
    globalThis._wk = '-H5'; M.abrir('cliente', 'cobrar');
    opciones({ etapa: 'visita', monto: true });
    const antes = campo('monto');
    window.escanearOfertaPaxMensaje = async () => 'total a pagar $900';
    await oyentes.msgFoto({ clave: 'oferta', dataUrl: 'data:image/jpeg;base64,AAAA' });
    const despues = campo('monto'), oferta = campo('oferta');
    anota('h5', antes === true && despues === true && oferta === 'total a pagar $900',
      `«Incluir cifras» antes ${antes}, después de la foto ${despues}; oferta «${oferta}»`);
  });

  // 6 · la oferta y los detalles son del cliente, no pasan al siguiente.
  await intenta('h6', async () => {
    nuevo(MEDIODIA, { '-H6A': { nombre: 'ANA LOPEZ', telefono: '8341600611' }, '-H6B': { nombre: 'BETO RUIZ', telefono: '8341600622' } });
    globalThis._wk = '-H6A'; M.abrir('cliente', 'cobrar');
    opciones({ oferta: 'Liquida con $3,320 en lugar de $5,100', contexto: 'no contestó los de ayer' });
    globalThis._wk = '-H6B'; M.abrir('cliente', 'cobrar');
    const ofB = campo('oferta', R.mostrado), ctxB = campo('contexto', R.mostrado);
    // Un evento que no trae ni la oferta ni los detalles: el generador lee los de B.
    await M.generar({});
    await flush();
    const hoja = R.cuerpo ? (JSON.parse(R.cuerpo).crudo || {}).hoja : null;
    M.limpiar();
    globalThis._wk = '-H6A'; M.abrir('cliente', 'cobrar');
    const ofA = campo('oferta', R.mostrado);
    anota('h6', ofB === '' && ctxB === '' && hoja && hoja.oferta === '' && hoja.contexto === '' && ofA === 'Liquida con $3,320 en lugar de $5,100',
      `B enseña oferta «${ofB}» y detalles «${ctxB}»; el crudo de B lleva ${hoja ? `oferta «${hoja.oferta}» y detalles «${hoja.contexto}»` : '(no se pidió)'}; A al volver «${ofA}»`);
  });

  // 8 · el turno y la limpieza del número libre, solo si WhatsApp se abrió;
  // y la negociación libre vacía de verdad lo que contestó la persona.
  await intenta('h8ficha', async () => {
    nuevo(NOCHE, { '-H8': { nombre: 'ANA LOPEZ', telefono: '8341600644' } });
    globalThis._wk = '-H8'; M.abrir('cliente', 'cobrar');
    oyentes.msgEnviar({ texto: 'Buenas noches, le escribo por su abono de hoy.' });
    await flush();
    anota('h8ficha', R.wa === null && !turno('tel:8341600644'),
      `fuera de horario: WhatsApp ${JSON.stringify(R.wa)} · turno guardado: ${turno('tel:8341600644')}`);
  });
  await intenta('h8libre', async () => {
    nuevo(NOCHE, {});
    M.abrir('libre', 'cobrar');
    opciones({ nombre: 'Rosa', telefono: '8341234567' });
    oyentes.msgEnviar({ texto: 'Buenas noches, Rosa, le escribo por su abono.' });
    await flush();
    const tel = campo('telefono');
    anota('h8libre', R.wa === null && tel === '8341234567' && !turno('tel:8341234567'),
      `fuera de horario: WhatsApp ${JSON.stringify(R.wa)} · teléfono en la hoja «${tel}» (tocaba el mismo) · turno guardado: ${turno('tel:8341234567')}`);
  });
  await intenta('h8abre', async () => {
    nuevo(MEDIODIA, {});
    M.abrir('libre', 'cobrar');
    opciones({ nombre: 'Rosa', telefono: '8341234569' });
    oyentes.msgEnviar({ texto: 'Buenas tardes, Rosa, le escribo por su abono.' });
    await flush();
    const tel = campo('telefono');
    anota('h8abre', R.wa && tel === '' && turno('tel:8341234569'),
      `en horario: WhatsApp ${JSON.stringify(R.wa)} · teléfono en la hoja «${tel}» (tocaba vacío) · turno guardado: ${turno('tel:8341234569')}`);
  });
  await intenta('h8neg', async () => {
    nuevo(MEDIODIA, {});
    M.abrir('libre', 'negociar');
    opciones({ nombre: 'Rosa', telefono: '8341234568', entradaDirNeg: 'le pago el viernes' });
    oyentes.msgEnviar({ texto: 'Entiendo, Rosa. ¿Con cuánto se apoya hoy?' });
    await flush();
    const entrada = campo('entradaDirNeg');
    anota('h8neg', R.wa && entrada === '' && turno('tel:8341234568'),
      `WhatsApp ${JSON.stringify(R.wa)} · lo que contestó, en la hoja: «${entrada}» (tocaba vacío) · turno guardado: ${turno('tel:8341234568')}`);
  });

  // 9 · los interruptores de cifras de las dos negociaciones enseñan el que se usa.
  await intenta('h9', async () => {
    nuevo(MEDIODIA, { '-H9': { nombre: 'ANA LOPEZ', telefono: '8341600611' } });
    globalThis._wk = '-H9'; M.abrir('cliente', 'negociar');
    opciones({ montoNeg: false });
    const neg = campo('montoNeg');
    M.abrir('libre', 'negociar');
    opciones({ montoDirNeg: true });
    const dir = campo('montoDirNeg');
    anota('h9', neg === false && dir === true, `«Incluir cifras» enseña ${neg} (se puso false); «Incluir el monto capturado» enseña ${dir} (se puso true)`);
  });
  return out;
}

/** H7 · la foto de la oferta: nunca un error de JS, y el código HTTP cuando falla sin mensaje. */
function revisarFoto(fij) {
  const malos = [];
  const deJs = /TypeError|SyntaxError|ReferenceError|is not a function|Unexpected (token|end)|in JSON at position/;
  for (const o of [...(fij.ofertas || []), ...(fij.ofertasHttp || [])]) {
    if (o.motivo && deJs.test(o.motivo)) malos.push(`un error de JS en vez de un motivo: «${o.motivo}» (${canon(o.respuesta || o.crudo).slice(0, 80)})`);
  }
  for (const o of fij.ofertasHttp || []) {
    const e = o.respuesta && o.respuesta.error;
    const conMensaje = e && typeof e.message === 'string' && e.message.trim();
    if (o.status >= 300 && !conMensaje && o.motivo !== 'El servidor contestó HTTP ' + o.status + '.')
      malos.push(`HTTP ${o.status} sin mensaje: dice «${o.motivo || o.texto}» y no el código`);
  }
  return malos;
}

// ═════════════════════════════════════════════════════════════════════
// EL EMISOR DE MensajeHojaTest.kt
// ═════════════════════════════════════════════════════════════════════
const MARCA_U = '\u0000U';

/** Un literal de cadena de Kotlin: ASCII visible tal cual; lo demás, \uXXXX. */
function ktCadena(s) {
  let o = '"';
  for (let k = 0; k < s.length; k++) {
    const ch = s[k], c = s.charCodeAt(k);
    if (c >= 0x20 && c < 0x7f && ch !== '"' && ch !== '\\' && ch !== '$') o += ch;
    else o += '\\u' + c.toString(16).toUpperCase().padStart(4, '0');
  }
  return o + '"';
}
/** Una cadena larga en trozos que se unen al correr (una constante no pasa de 64 KB). */
function trozos(s, n = 8000) {
  const t = [];
  for (let k = 0; k < s.length; k += n) t.push('        ' + ktCadena(s.slice(k, k + n)));
  return 'listOf(\n' + (t.length ? t.join(',\n') : '        ""') + '\n    ).joinToString("")';
}
function datosDelGenerador() {
  return {
    MEM: JSON.stringify(MEM),
    P: JSON.stringify(P),
    LLAVES: JSON.stringify(LLAVES),
    CLIENTE: JSON.stringify(CLIENTE.map(([k, pool]) => [k, pool.map(x => (x === undefined ? MARCA_U : x))])),
  };
}
function huellaDe(casos, fij) {
  return fnv(canon({ casos: casos.map(c => [c.datos, c.resultado, c.ops.join('.')]), fij }));
}

function kotlinDeLaPrueba(casos, fij) {
  const g = datosDelGenerador();
  const esperados = casos.map(c => c.datos + ':' + c.resultado + ':' + c.ops.join('.')).join(';');
  const huella = huellaDe(casos, fij);
  return `package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * MensajeHojaTest — la hoja Mensaje de Kotlin contra la de JS (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * GENERADO por herramientas/espejo-mensaje.mjs. NO SE EDITA A MANO:
 *     node herramientas/espejo-mensaje.mjs --junit-kotlin > native-plugins/nucleo/test/mx/controla/convau/MensajeHojaTest.kt
 *
 * HUELLA-JS: ${huella} · ${casos.length} casos
 *
 * casosAlAzarComoJs: el MISMO generador que espejo-mensaje.mjs (mulberry32,
 * semilla ${SEMILLA}) arma ${casos.length} casos —cliente con las trampas de la cartera,
 * gestor, plantillas, memoria, compromisos— y a cada uno le hace de 2 a 6
 * operaciones: abrir, tocar opciones, cambiar de combinación, leer la foto,
 * generar, enviar, guardar. Los corre EN ORDEN y sobre UNA sola hoja (la de
 * JS vive toda la sesión y arrastra lo de un cliente al siguiente) contra
 * MensajeHoja y MensajeCrudo, y después de cada operación compara la foto
 * —el contrato que se le pinta a MensajeSheet y lo que salió: el crudo para
 * armar-prompt, el WhatsApp que se abre, el turno que se guarda, la
 * plantilla que se empuja— con la huella de la hoja de JS de verdad
 * (las funciones de index.html con los módulos IA reales).
 *
 * Si difiere, la prueba enseña la foto de Kotlin; la de JS sale con
 *     node herramientas/espejo-mensaje.mjs --caso N
 *
 * Las demás pruebas son casos fijos que el azar no alcanza, con lo que dio
 * el JS real: la foto de la oferta (escanearOfertaPaxMensaje, también con el
 * código HTTP), el turno al enviar (agregarTurnoIA), la configuración del
 * escaneo, el tono guardado y JSON.parse/JSON.stringify. Y las de la v421:
 * los fallos que hasta la v420 se copiaban de JS a propósito y se
 * corrigieron en los dos lados (espejo-mensaje.mjs, sección H, los pisa en
 * la hoja de JS; aquí, en MensajeHoja y MensajeCrudo).
 */
@Suppress("UNCHECKED_CAST")
class MensajeHojaTest {

    // ── Lo que comparte con espejo-mensaje.mjs ──────────────────────────
    private val SEMILLA = ${SEMILLA}
    private val DIA = 86400000L
    private val BASE = ${BASE}L
    private val MARCA_U = "\\u0000U"
    private val ZONA = TimeZone.getTimeZone("America/Monterrey")

    private val MEM: List<Pair<String, List<Any?>>> by lazy {
        (JsonJs.parse(${trozos(g.MEM)}) as List<*>).map { val p = it as List<*>; (p[0] as String) to (p[1] as List<Any?>) }
    }
    private val P: Map<String, Any?> by lazy { JsonJs.parse(${trozos(g.P)}) as Map<String, Any?> }
    private val LLAVES: Map<String, Any?> by lazy { JsonJs.parse(${trozos(g.LLAVES)}) as Map<String, Any?> }
    private val CLIENTE: List<Pair<String, List<Any?>>> by lazy {
        (JsonJs.parse(${trozos(g.CLIENTE)}) as List<*>).map { val p = it as List<*>; (p[0] as String) to (p[1] as List<Any?>) }
    }

    /** datos:resultado:op0.op1… por caso, con lo que dio la hoja de JS. */
    private val ESPERADOS: String by lazy { ${trozos(esperados, 12000)} }

    /** Los casos fijos, con lo que dio el JS real. */
    private val FIJOS: Map<String, Any?> by lazy { JsonJs.parse(${trozos(JSON.stringify(fij))}) as Map<String, Any?> }

    // ── El generador (gemelo de Caso en espejo-mensaje.mjs) ─────────────
    /** mulberry32, como en JS: la aritmética de Int de Kotlin da vuelta igual que Math.imul. */
    private class Azar(semilla: Int) {
        private var a = semilla
        fun sig(): Double {
            a += 0x6D2B79F5
            var t = a
            t = (t xor (t ushr 15)) * (t or 1)
            t = t xor (t + (t xor (t ushr 7)) * (t or 61))
            return ((t xor (t ushr 14)).toLong() and 0xFFFFFFFFL) / 4294967296.0
        }
    }

    private fun fnv(s: String): String {
        var h = 0x811c9dc5L.toInt()
        for (ch in s) { h = h xor ch.code; h *= 16777619 }
        return (h.toLong() and 0xFFFFFFFFL).toString(16).padStart(8, '0')
    }

    private fun isoMx(ms: Long): String {
        val c = Calendar.getInstance(TimeZone.getTimeZone("UTC"))
        c.timeInMillis = ms - 6 * 3600000L
        fun p2(n: Int) = n.toString().padStart(2, '0')
        return c.get(Calendar.YEAR).toString() + "-" + p2(c.get(Calendar.MONTH) + 1) + "-" + p2(c.get(Calendar.DAY_OF_MONTH))
    }

    private fun memValor(k: String, i: Int): String? {
        for ((pre, pool) in MEM) if (k.startsWith(pre)) return pool[(fnv(k + "#" + i).toLong(16) % pool.size).toInt()] as String?
        return null
    }

    /** La foto canónica: claves ordenadas, números como JS. */
    private fun canon(v: Any?): String { val sb = StringBuilder(); canonEn(v, sb); return sb.toString() }
    private fun canonEn(v: Any?, sb: StringBuilder) {
        when (v) {
            null -> sb.append("null")
            is Boolean -> sb.append(v.toString())
            is Double -> sb.append(if (v.isNaN() || v.isInfinite()) "null" else Escrituras.numeroJs(v))
            is Float -> canonEn(v.toDouble(), sb)
            is Number -> sb.append(v.toLong().toString())
            is String -> JsonJs.cadena(v, sb)
            is List<*> -> {
                sb.append('[')
                v.forEachIndexed { n, x -> if (n > 0) sb.append(','); canonEn(x, sb) }
                sb.append(']')
            }
            is Map<*, *> -> {
                sb.append('{')
                var n = 0
                for (k in v.keys.map { it.toString() }.sorted()) {
                    if (n++ > 0) sb.append(',')
                    JsonJs.cadena(k, sb); sb.append(':'); canonEn(v[k], sb)
                }
                sb.append('}')
            }
            else -> JsonJs.cadena(v.toString(), sb)
        }
    }

    private inner class Caso(val i: Int) {
        private val r = Azar(SEMILLA + i * 7919)
        fun uno(a: List<*>): Any? = a[Math.floor(r.sig() * a.size).toInt()]
        fun entre(a: Int, b: Int): Int = a + Math.floor(r.sig() * (b - a + 1)).toInt()
        fun quiza(p: Double): Boolean = r.sig() < p
        fun pool(k: String): List<*> = P[k] as List<*>

        val ahora: Long
        val gestor: Map<String, String?>
        val gestorActivo: String?
        val plantillas: Any?
        val kA: String
        val kB: String
        val clientes = LinkedHashMap<String, Any?>()
        val compromisos = LinkedHashMap<String, Any?>()
        val nIntermedias: Int

        init {
            val d = entre(-10, 10); val h = entre(0, 23); val m = entre(0, 59)
            ahora = BASE + d * DIA + h * 3600000L + m * 60000L
            val ng = uno(pool("nombreGestor")) as String?
            val tc = uno(pool("telControlaMx")) as String?
            val tg = uno(pool("telGestor")) as String?
            gestor = linkedMapOf("nombreGestor" to ng, "telControlaMx" to tc, "telGestor" to tg)
            gestorActivo = uno(pool("gestorActivo")) as String?
            plantillas = uno(pool("plantillas"))
            kA = "-C" + i + "a"; kB = "-C" + i + "b"
            clientes[kA] = cliente()
            clientes[kB] = cliente()
            for ((ck, dueno) in listOf("-M1" to kA, "-M2" to "-otro", "-M3" to kB)) {
                if (quiza(0.5)) {
                    val tipo = uno(pool("compTipo")); val estado = uno(pool("compEstado"))
                    val fecha = isoMx(ahora - entre(0, 40) * DIA); val monto = uno(pool("compMonto"))
                    compromisos[ck] = linkedMapOf("clienteKey" to dueno, "tipo" to tipo, "estado" to estado, "fecha" to fecha, "monto" to monto)
                }
            }
            nIntermedias = entre(0, 4)
        }

        private fun cliente(): Map<String, Any?> {
            val c = LinkedHashMap<String, Any?>()
            for ((k, pool) in CLIENTE) {
                var x = uno(pool)
                if (x == MARCA_U) continue
                if (x is Map<*, *> && x.containsKey("iso")) x = isoMx(ahora + (x["iso"] as Double).toLong() * DIA)
                c[k] = x
            }
            return c
        }
        fun valores(combo: String): Map<String, Any?> {
            val o = LinkedHashMap<String, Any?>()
            for (k0 in (LLAVES[combo] as List<*>? ?: emptyList<Any?>())) {
                val k = k0 as String
                if (quiza(if (k == "objetivo") 0.85 else 0.12)) continue
                o[k] = uno(pool(k))
            }
            return o
        }
        fun abrir(): Map<String, Any?> {
            val d = uno(pool("destinoAbrir")); val p = uno(pool("propositoAbrir")); val k = uno(listOf(kA, kB))
            return linkedMapOf("op" to "abrir", "destino" to d, "proposito" to p, "clave" to k)
        }
        fun intermedia(combo: String): Map<String, Any?> {
            val op = uno(pool("opIntermedia")) as String
            return when (op) {
                "opciones" -> linkedMapOf("op" to op, "valores" to valores(combo))
                "combo" -> {
                    val d = uno(pool("destinoCombo")); val p = uno(pool("propositoCombo"))
                    linkedMapOf("op" to op, "destino" to d, "proposito" to p, "valores" to valores(combo))
                }
                "foto" -> linkedMapOf("op" to op, "texto" to uno(pool("fotoTextos")))
                else -> linkedMapOf("op" to op, "motivo" to uno(pool("fotoMotivos")))
            }
        }
        fun final(combo: String): Map<String, Any?> {
            val op = uno(pool("opFinal")) as String
            return when (op) {
                "generar" -> linkedMapOf("op" to op, "valores" to valores(combo))
                "enviar", "guardar" -> linkedMapOf("op" to op, "texto" to uno(pool("textosEnvio")))
                else -> linkedMapOf("op" to op)
            }
        }
        fun datos(): Map<String, Any?> = linkedMapOf("ahora" to ahora, "gestor" to gestor, "gestorActivo" to gestorActivo,
            "plantillas" to plantillas, "clientes" to clientes, "compromisos" to compromisos)
    }

    // ══════════════════════════════════════════════════════════════════
    // LOS CASOS AL AZAR
    // ══════════════════════════════════════════════════════════════════
    @Test
    fun casosAlAzarComoJs() {
        val esperados = ESPERADOS.split(';')
        // Una sola hoja para todos, como la de JS: 'cercano' es el tono que
        // el espejo deja guardado (iaTono) antes de cargar ia-mensajes.js.
        val e = MensajeHoja.Estado("cercano")
        var horarioVisto: String? = null
        for (i in esperados.indices) {
            val caso = Caso(i)
            val partes = esperados[i].split(':')
            val datosK = fnv(canon(caso.datos()))
            if (datosK != partes[0])
                fail("caso " + i + ": el generador de Kotlin no armó lo mismo que el de JS (" + datosK + " ≠ " + partes[0] + "). " +
                     "Revisa Caso en espejo-mensaje.mjs y su gemelo aquí.\\nKotlin: " + canon(caso.datos()).take(3000))
            val escrito = HashMap<String, String?>()
            fun mem(k: String): String? = if (escrito.containsKey(k)) escrito[k] else memValor(k, i)
            fun cliente(): Map<String, Any?>? = e.clienteClave?.let { caso.clientes[it] } as Map<String, Any?>?
            fun contrato(): Map<String, Any?> = MensajeHoja.contrato(e, cliente(), caso.plantillas)
            val ops = ArrayList<Any?>()
            fun foto(op: Map<String, Any?>, contrato: Any?, extra: Any?) {
                ops.add(linkedMapOf("op" to op["op"], "contrato" to contrato, "extra" to extra))
            }
            /** El crudo que MensajeNativo manda a armar-prompt (sin «build»: el espejo no lo lleva). */
            fun crudoDe(tipo: String, valores: Map<String, Any?>): Any? {
                val conCliente = tipo == "cobranza" || tipo == "negociacion"
                val cli = if (conCliente) cliente() else null
                val clave = if (conCliente) e.clienteClave else null
                val h = MensajeCrudo.hoja(e, tipo)
                val memoria = LinkedHashMap<String, String?>()
                for (k in MensajeCrudo.clavesMemoria(tipo, h, cli, clave)) memoria[k] = mem(k)
                return MensajeCrudo.cuerpo(tipo, h, cli, clave, caso.gestor, caso.ahora, "America/Monterrey", memoria,
                    caso.compromisos, MensajeHoja.validarEnServidor(e, valores), null)["crudo"]
            }
            fun correr(op: Map<String, Any?>) {
                val cual = op["op"] as String
                val valores = (op["valores"] as Map<String, Any?>?) ?: emptyMap()
                when (cual) {
                    "abrir" -> {
                        val destino = op["destino"] as String
                        val clave = if (destino == "cliente") op["clave"] as String else null
                        val k = clave ?: e.clienteClave
                        MensajeHoja.abrir(e, destino, op["proposito"] as String, clave,
                            k?.let { caso.clientes[it] } as Map<String, Any?>?, caso.ahora, ZONA)
                    }
                    "opciones" -> MensajeHoja.aplicar(e, valores)
                    "combo" -> MensajeHoja.cambiarCombo(e, op["destino"] as String, op["proposito"] as String, valores)
                    "foto" -> { MensajeHoja.alEmpezarFoto(e); MensajeHoja.alLeerFoto(e, op["texto"] as String) }
                    "fotoMal" -> { MensajeHoja.alEmpezarFoto(e); MensajeHoja.alFallarFoto(e, op["motivo"] as String) }
                    "generar" -> {
                        val paso = MensajeHoja.generar(e, valores, cliente(), caso.plantillas, caso.gestor["nombreGestor"], caso.gestorActivo)
                        if (paso is MensajeHoja.Paso.Generar) {
                            val enRed = contrato()
                            foto(op, enRed, linkedMapOf("crudo" to crudoDe(paso.tipo, valores)))
                            // Lo que deja MensajeNativo si la red falla: nada a medias.
                            e.texto = ""; e.aviso = ""; e.debug = ""; e.generando = false
                            return
                        }
                    }
                    "enviar" -> {
                        val texto = op["texto"] as String
                        e.texto = texto
                        val t = Escrituras.recortarJs(texto)
                        val cli = cliente()
                        val env = MensajeCrudo.envio(e, t, cli)
                        var wa: Any? = null
                        val cambios = LinkedHashMap<String, String?>()
                        if (env.aviso.isNotEmpty()) e.aviso = env.aviso
                        else if (env.tel != null) {
                            val pu = MensajeCrudo.puertaWhatsApp(env.tel, t, caso.ahora, horarioVisto)
                            if (pu.telefono == null) { e.aviso = pu.aviso; if (pu.esHorario) horarioVisto = t }
                            else wa = linkedMapOf("telefono" to pu.telefono, "texto" to t)
                        }
                        // Como MensajeNativo (y JS desde la v421): el turno, la limpieza
                        // del número libre y el vaciado de lo que contestó la persona,
                        // SOLO si WhatsApp se abrió.
                        if (wa != null) {
                            env.claveTurno?.let { k ->
                                val c = MensajeCrudo.turnoAlEnviar(k, "gestor", t, mem("iaHistorial:" + k), caso.ahora)
                                for ((kk, x) in c) { escrito[kk] = x; cambios[kk] = x }
                            }
                            if (env.limpiarLibre) MensajeCrudo.limpiarFormularioLibre(e)
                            if (env.limpiarRespuestaNeg) MensajeCrudo.limpiarRespuestaNegociacion(e)
                        }
                        foto(op, contrato(), linkedMapOf("wa" to wa, "cambios" to cambios))
                        return
                    }
                    "guardar" -> {
                        val texto = op["texto"] as String
                        var push: Any? = null
                        val pl = MensajeCrudo.plantillaAGuardar(e, Escrituras.recortarJs(texto), caso.ahora)
                        if (pl != null) {
                            e.texto = texto
                            push = linkedMapOf("ruta" to "plantillasMensajes/personalizadas", "valor" to pl)
                        }
                        foto(op, contrato(), linkedMapOf("push" to push))
                        return
                    }
                }
                foto(op, contrato(), null)
            }
            correr(caso.abrir())
            repeat(caso.nIntermedias) { correr(caso.intermedia(MensajeHoja.combo(e))) }
            correr(caso.final(MensajeHoja.combo(e)))
            val resK = fnv(canon(linkedMapOf("datos" to caso.datos(), "ops" to ops)))
            if (resK != partes[1]) {
                val opsJs = partes[2].split('.')
                for ((j, o) in ops.withIndex()) {
                    if (fnv(canon(o)) != opsJs.getOrNull(j))
                        fail("caso " + i + ", operación " + j + " (" + (o as Map<*, *>)["op"] + "): Kotlin no da lo que da la hoja de JS.\\n" +
                             "Kotlin: " + canon(o) + "\\nLa de JS: node herramientas/espejo-mensaje.mjs --caso " + i)
                }
                fail("caso " + i + ": Kotlin hizo " + ops.size + " operaciones y JS " + opsJs.size)
            }
        }
    }

    // ══════════════════════════════════════════════════════════════════
    // LOS CASOS FIJOS
    // ══════════════════════════════════════════════════════════════════
    @Test
    fun ofertaLeidaComoJs() {
        for ((n, c0) in (FIJOS["ofertas"] as List<*>).withIndex()) {
            val c = c0 as Map<*, *>
            val r = MensajeCrudo.leerOferta(c["respuesta"])
            assertEquals("oferta " + n + " (" + canon(c["respuesta"]) + "): el texto", c["texto"] as String?, r.texto)
            assertEquals("oferta " + n + " (" + canon(c["respuesta"]) + "): el motivo", c["motivo"] as String?, r.motivo)
        }
    }

    /** v421: con el código HTTP de gemini-proxy delante (res.ok), como escanearOfertaPaxMensaje. */
    @Test
    fun ofertaConCodigoHttpComoJs() {
        for ((n, c0) in (FIJOS["ofertasHttp"] as List<*>).withIndex()) {
            val c = c0 as Map<*, *>
            val status = (c["status"] as Double).toInt()
            // Lo que MensajeNativo.post deja en json: el objeto JSON del cuerpo, o null.
            val cuerpo: Any? = if (c.containsKey("crudo")) (JsonJs.parseONulo(c["crudo"] as String) as? Map<*, *>) else (c["respuesta"] as? Map<*, *>)
            val r = MensajeCrudo.leerOfertaHttp(status in 200..299, status, cuerpo)
            assertEquals("oferta HTTP " + n + " (" + status + "): el texto", c["texto"] as String?, r.texto)
            assertEquals("oferta HTTP " + n + " (" + status + "): el motivo", c["motivo"] as String?, r.motivo)
        }
    }

    @Test
    fun turnoAlEnviarComoJs() {
        for ((n, c0) in (FIJOS["turnos"] as List<*>).withIndex()) {
            val c = c0 as Map<*, *>
            val cambios = MensajeCrudo.turnoAlEnviar(c["clave"] as String, c["quien"] as String, c["texto"] as String,
                c["guardado"] as String?, (c["ahora"] as Double).toLong())
            assertEquals("turno " + n + " (guardado " + c["guardado"] + ")", canon(c["cambios"]), canon(cambios))
        }
    }

    @Test
    fun configuracionDelEscaneoComoJs() {
        for (c0 in FIJOS["cfg"] as List<*>) {
            val c = c0 as Map<*, *>
            assertEquals("escaneo con " + c["modelo"], canon(c["cfg"]),
                canon(MensajeCrudo.configEscaneo(c["modelo"] as String, (c["tokens"] as Double).toInt())))
        }
    }

    @Test
    fun tonoInicialComoJs() {
        for (c0 in FIJOS["tonos"] as List<*>) {
            val c = c0 as Map<*, *>
            assertEquals("iaTono = " + c["guardado"], c["tono"], MensajeHoja.tonoInicial(c["guardado"] as String?))
        }
    }

    @Test
    fun jsonComoJs() {
        val j = FIJOS["json"] as Map<*, *>
        for (c0 in j["validos"] as List<*>) {
            val c = c0 as Map<*, *>
            assertEquals("JSON.stringify(JSON.parse(" + c["texto"] + "))", c["sale"], JsonJs.stringify(JsonJs.parse(c["texto"] as String)))
        }
        for (s in j["invalidos"] as List<*>) {
            var lanzo = false
            try { JsonJs.parse(s as String) } catch (x: JsonJs.Error) { lanzo = true }
            assertTrue("JSON.parse lanza con " + canon(s) + " y JsonJs no", lanzo)
        }
    }

    // ══════════════════════════════════════════════════════════════════
    // LA v421: lo que hasta la v420 se copiaba de JS y se corrigió en los dos
    // lados (la sección H de espejo-mensaje.mjs lo pisa en la hoja de JS).
    // ══════════════════════════════════════════════════════════════════
    private fun valorDe(e: MensajeHoja.Estado, clave: String): Any? {
        for (f in MensajeHoja.esquema(e, null)) {
            if (f["tipo"] == "grupo") { for (h in f["campos"] as List<*>) { val m = h as Map<*, *>; if (m["clave"] == clave) return m["valor"] } }
            else if (f["clave"] == clave) return f["valor"]
        }
        return "(no está)"
    }

    /** «Responder» desde la ficha con el teléfono guardado como número: se manda (JS reventaba hasta la v420). */
    @Test
    fun responderConTelefonoNumerico() {
        val e = MensajeHoja.Estado("cercano")
        val c = mapOf<String, Any?>("nombre" to "ANA", "telefono" to 8341600611.0)
        MensajeHoja.abrir(e, "cliente", "responder", "-A", c, BASE, ZONA)
        val env = MensajeCrudo.envio(e, "Buenas tardes", c)
        assertEquals("", env.aviso)
        assertEquals("8341600611", env.tel)
    }

    /** Lo tecleado, la oferta y los detalles son del cliente abierto: no pasan al siguiente y vuelven con él. */
    @Test
    fun v421NadaPasaDeUnClienteAlSiguiente() {
        val e = MensajeHoja.Estado("cercano")
        val a = mapOf<String, Any?>("nombre" to "ANA LOPEZ", "telefono" to "8341600611")
        val b = mapOf<String, Any?>("nombre" to "BETO RUIZ", "telefono" to "8341600622")
        MensajeHoja.abrir(e, "cliente", "cobrar", "-A", a, BASE, ZONA)
        MensajeHoja.aplicar(e, mapOf("montoManual" to "800", "oferta" to "Liquida con 3320", "contexto" to "no contestó ayer"))
        MensajeHoja.abrir(e, "cliente", "cobrar", "-B", b, BASE, ZONA)
        assertEquals("el monto de A en la hoja de B", "", valorDe(e, "montoManual"))
        assertEquals("la oferta de A en la hoja de B", "", valorDe(e, "oferta"))
        assertEquals("los detalles de A en la hoja de B", "", valorDe(e, "contexto"))
        val h = MensajeCrudo.hoja(e, "cobranza")
        assertEquals("la oferta de A en el crudo de B", "", h["oferta"])
        assertEquals("los detalles de A en el crudo de B", "", h["contexto"])
        MensajeHoja.abrir(e, "cliente", "cobrar", "-A", a, BASE, ZONA)
        assertEquals("la oferta de A al volver a A", "Liquida con 3320", valorDe(e, "oferta"))
        assertEquals("el monto de A al volver a A", "800", valorDe(e, "montoManual"))
    }

    /** Leer bien la foto de la oferta no apaga «Incluir cifras»; un evento sin el interruptor no lo toca. */
    @Test
    fun v421LaFotoNoApagaLasCifras() {
        val e = MensajeHoja.Estado("cercano")
        val a = mapOf<String, Any?>("nombre" to "ANA LOPEZ", "telefono" to "8341600611")
        MensajeHoja.abrir(e, "cliente", "cobrar", "-A", a, BASE, ZONA)
        MensajeHoja.aplicar(e, mapOf("etapa" to "visita", "monto" to true))
        MensajeHoja.alEmpezarFoto(e)
        MensajeHoja.alLeerFoto(e, "total a pagar 900")
        assertEquals(true, e.incluirMonto)
        assertEquals("total a pagar 900", valorDe(e, "oferta"))
        MensajeHoja.aplicar(e, mapOf("monto" to false))
        assertEquals(false, e.incluirMonto)
    }

    /** Los interruptores de las dos negociaciones: el que se pone es el que se enseña y el que viaja. */
    @Test
    fun v421InterruptoresDeLaNegociacion() {
        val e = MensajeHoja.Estado("cercano")
        val a = mapOf<String, Any?>("nombre" to "ANA LOPEZ", "telefono" to "8341600611")
        MensajeHoja.abrir(e, "cliente", "negociar", "-A", a, BASE, ZONA)
        MensajeHoja.aplicar(e, mapOf("montoNeg" to false))
        assertEquals(false, valorDe(e, "montoNeg"))
        assertEquals(false, MensajeCrudo.hoja(e, "negociacion")["monto"])
        MensajeHoja.aplicar(e, mapOf("entrada" to "le pago el viernes"))
        assertEquals("un evento sin el interruptor no lo toca", false, e.negMonto)
        MensajeHoja.abrir(e, "libre", "negociar", null, null, BASE, ZONA)
        MensajeHoja.aplicar(e, mapOf("montoDirNeg" to true))
        assertEquals(true, valorDe(e, "montoDirNeg"))
        assertEquals(true, MensajeCrudo.hoja(e, "negociacionDirecta")["monto"])
    }

    /** La negociación del número libre vacía lo que contestó la persona al mandar; el número libre de cobro limpia el formulario. */
    @Test
    fun v421AlMandarPorElNumeroLibre() {
        val e = MensajeHoja.Estado("cercano")
        MensajeHoja.abrir(e, "libre", "negociar", null, null, BASE, ZONA)
        MensajeHoja.aplicar(e, mapOf("nombre" to "Rosa", "telefono" to "8341234568", "entradaDirNeg" to "le pago el viernes"))
        val env = MensajeCrudo.envio(e, "Entiendo, Rosa.", null)
        assertTrue(env.limpiarRespuestaNeg)
        assertTrue(!env.limpiarLibre)
        MensajeCrudo.limpiarRespuestaNegociacion(e)
        assertEquals("", valorDe(e, "entradaDirNeg"))
        assertEquals("el teléfono se queda: es un ida y vuelta", "8341234568", valorDe(e, "telefono"))
        MensajeHoja.cambiarCombo(e, "libre", "cobrar", emptyMap())
        val env2 = MensajeCrudo.envio(e, "Buenas tardes, Rosa.", null)
        assertTrue(env2.limpiarLibre)
        assertTrue(!env2.limpiarRespuestaNeg)
    }

    /** El recado del número libre lee y escribe las palancas en la bolsa 'recado': no viaja la llave del teléfono. */
    @Test
    fun v421PalancasDelRecadoLibre() {
        val e = MensajeHoja.Estado("cercano")
        MensajeHoja.abrir(e, "libre", "cobrar", null, null, BASE, ZONA)
        MensajeHoja.aplicar(e, mapOf("nombre" to "Rosa", "telefono" to "8341234567", "relacion" to "referencia"))
        val h = MensajeCrudo.hoja(e, "libre")
        val ks = MensajeCrudo.clavesMemoria("libre", h, null, null)
        assertTrue(ks.toString(), ks.contains("iaPalancas:recado"))
        assertTrue(ks.toString(), !ks.contains("iaPalancas:tel:8341234567"))
    }
}
`;
}

// ═════════════════════════════════════════════════════════════════════
// E · LAS TABLAS DE MensajeHoja.kt SON LAS DEL MOTOR
// ═════════════════════════════════════════════════════════════════════
async function tablasEsperadas(wwwDir) {
  const N = await import(pathToFileURL(join(wwwDir, 'ia-nucleo.js')).href);
  const NN = await import(pathToFileURL(join(wwwDir, 'ia-nucleo-neg.js')).href);
  const ops = t => t.map(o => [o.v, o.l]);
  return {
    SITUACIONES: N.SITUACIONES_UNIFICADAS_V2.map(o => [o.v, o.l, o.objetivosOff || []]),
    OBJETIVOS: N.OBJETIVOS_V2.map(o => o.v),
    PRESIONES: ops(N.PRESIONES_V2), SOLUCIONES: ops(N.SOLUCIONES_IA), EXTENSIONES: ops(N.EXTENSIONES_IA),
    RELACIONES: ops(N.RELACIONES_V2), MONTO_POR_ETAPA: N.ETAPAS_IA.map(e => [e.v, e.montoDefault]),
    TONOS_LEGAL: ops(N.TONOS_IA), EXTENSIONES_NEG: ops(NN.EXTENSIONES_NEGOCIACION_IA),
  };
}
function tablasDeKotlin(src) {
  const i = src.indexOf('// TABLAS-INICIO'), j = src.indexOf('// TABLAS-FIN');
  if (i < 0 || j < 0) throw new Error('MensajeHoja.kt no trae las marcas TABLAS-INICIO / TABLAS-FIN');
  const b = src.slice(i, j);
  const des = s => s.replace(/\\u([0-9a-fA-F]{4})|\\(.)/g, (m, h, c) => (h ? String.fromCharCode(parseInt(h, 16)) : ({ n: '\n', t: '\t', r: '\r' }[c] || c)));
  const S = '"((?:[^"\\\\]|\\\\.)*)"';
  const bloque = n => { const k = b.indexOf('val ' + n + ':'); if (k < 0) return ''; const f = b.indexOf('\n    val ', k + 1); return b.slice(k, f < 0 ? b.length : f); };
  const todos = (txt, re) => [...txt.matchAll(new RegExp(re, 'g'))];
  const ops = n => todos(bloque(n), 'Op\\(' + S + ', ' + S + '\\)').map(m => [des(m[1]), des(m[2])]);
  return {
    SITUACIONES: todos(bloque('SITUACIONES'), 'Situacion\\(' + S + ', ' + S + ', listOf\\(([^)]*)\\)\\)').map(m => [des(m[1]), des(m[2]), todos(m[3], S).map(x => des(x[1]))]),
    OBJETIVOS: todos(bloque('OBJETIVOS').replace(/^[^=]*=/, ''), S).map(m => des(m[1])),
    PRESIONES: ops('PRESIONES'), SOLUCIONES: ops('SOLUCIONES'), EXTENSIONES: ops('EXTENSIONES'),
    RELACIONES: ops('RELACIONES'),
    MONTO_POR_ETAPA: todos(bloque('MONTO_POR_ETAPA'), S + ' to (true|false)').map(m => [des(m[1]), m[2] === 'true']),
    TONOS_LEGAL: ops('TONOS_LEGAL'), EXTENSIONES_NEG: ops('EXTENSIONES_NEG'),
  };
}

// ═════════════════════════════════════════════════════════════════════
// G · LOS NEGATIVOS: una copia de www/ con un cambio plantado
// ═════════════════════════════════════════════════════════════════════
function copiaConCambio(archivo, cambios) {
  const tmp = mkdtempSync(join(tmpdir(), 'espejo-mensaje-neg-'));
  const www = join(tmp, 'www');
  cpSync(join(RAIZ, 'www'), www, { recursive: true, filter: f => !/\.(png|jpe?g|webp|woff2?|ttf|ico)$/i.test(f) });
  if (archivo) {
    const ruta = join(www, archivo);
    let s = readFileSync(ruta, 'utf8');
    for (const [buscar, poner] of cambios) {
      const n = s.split(buscar).length - 1;
      if (n !== 1) { rmSync(tmp, { recursive: true, force: true }); throw new Error(`negativo: «${buscar.trim().slice(0, 60)}» aparece ${n} veces en ${archivo} (tiene que ser 1)`); }
      s = s.replace(buscar, () => poner);
    }
    writeFileSync(ruta, s);
  }
  return { html: join(www, 'index.html'), www, limpiar: () => rmSync(tmp, { recursive: true, force: true }) };
}

async function principal(args) {
  const html = join(RAIZ, 'www', 'index.html'), www = join(RAIZ, 'www');
  if (args[0] === '--caso') {
    const n = Number(args[1]);
    if (!Number.isInteger(n) || n < 0) throw new Error('uso: --caso N');
    const o = correrHijo(html, www, n + 1, args.includes('--con-input') ? 'foto-conInput' : 'foto');
    const f = JSON.parse(o.casos[n].foto);
    console.log('caso ' + n + ' · datos ' + fnv(canon(f.datos)) + '\n' + canon(f.datos));
    f.ops.forEach((op, j) => console.log('\noperación ' + j + ' (' + op.op + ') ' + fnv(canon(op)) + '\n' + canon(op)));
    return;
  }
  const t0 = Date.now();
  const r = correrHijo(html, www, N_CASOS, '');
  const fij = correrHijo(html, www, 0, 'fijos');
  if (args[0] === '--junit-kotlin') { process.stdout.write(kotlinDeLaPrueba(r.casos, fij)); return; }

  let fallos = 0;
  const mal = s => { fallos++; console.log('  ✗ ' + s); };
  const bien = s => console.log('  ✓ ' + s);
  const c = r.cuentas;

  console.log('A · MensajeHojaTest.kt trae las huellas de la hoja de JS de hoy');
  const huella = huellaDe(r.casos, fij);
  const test = existsSync(RUTA_TEST) ? readFileSync(RUTA_TEST, 'utf8') : '';
  const m = test.match(/HUELLA-JS: (\w+) · (\d+) casos/);
  if (!m) mal('no hay MensajeHojaTest.kt (o no trae la huella). Genéralo:\n      node herramientas/espejo-mensaje.mjs --junit-kotlin > ' + RUTA_TEST.slice(RAIZ.length + 1));
  else if (m[1] !== huella || Number(m[2]) !== N_CASOS)
    mal(`la hoja de JS ya no da lo que dice el test (huella ${huella}, el test trae ${m[1]}). Regenera MensajeHojaTest.kt y córrelo: si MensajeHoja/MensajeCrudo no siguen a JS, la prueba lo enseña.`);
  else bien(`${N_CASOS} casos al azar (${r.casos.reduce((a, x) => a + x.ops.length, 0)} operaciones) y los fijos: la huella de JS es la del test (${huella})`);

  console.log('B · lo que cubrieron los casos al azar');
  const tipos = ['cobranza', 'negociacion', 'libre', 'negociacionDirecta', 'legal'];
  const pocos = tipos.filter(t => (c.crudos[t] || 0) < 15);
  const linea = tipos.map(t => t + ' ' + (c.crudos[t] || 0)).join(' · ');
  if (pocos.length) mal('crudos por tipo: ' + linea + ' (pocos de: ' + pocos.join(', ') + ')'); else bien('crudos para armar-prompt: ' + linea);
  const minimos = [['enviosWa', 'WhatsApp abiertos', 20], ['turnos', 'turnos guardados al enviar', 20], ['plantillas', 'plantillas guardadas', 10], ['fotos', 'fotos de la oferta', 50], ['avisos', 'avisos pintados', 100]];
  for (const [k, n, min] of minimos) (c[k] >= min ? bien : mal)(`${n}: ${c[k]}`);
  // v421: hasta la v420, «Responder» con el teléfono como número hacía
  // reventar a _msgEnviarRespuesta (10 de 2 500 casos). Ya no puede pasar.
  if (c.nLanzos) mal(`Enviar hizo reventar a la hoja de JS ${c.nLanzos} veces (${c.lanzos[0]}): Kotlin sí manda`);
  else bien('ningún Enviar hizo reventar a la hoja de JS (hasta la v420, «Responder» con el teléfono como número)');

  console.log('C · las dos preguntas del recado las contesta el servidor con el mismo texto');
  if (c.avisoRecadoIgual > 0) bien(`${c.avisoRecadoIgual} avisos del motor en _msgValidar: precondicionCrudoIA da el mismo texto en todos`);
  else mal('ningún caso llegó al aviso del motor del recado: el azar no lo cubre');

  console.log('D · con los <input> de la ficha vieja, la hoja de JS da exactamente lo mismo');
  // El espejo corre sin esos <input>: el almacén de ia-campos.js manda, como
  // en Kotlin. Con ellos, hasta la v420 _msgVal leía el <input> antes de que
  // campoTexto cambiara de cajón, y la hoja enseñaba (y al generar, mandaba
  // de vuelta) lo del cliente anterior: 30 de 2 500 casos. v421: _msgVal pasa
  // primero por campoTexto, y con o sin <input> tiene que dar lo mismo.
  const conInput = correrHijo(html, www, N_CASOS, 'conInput');
  const distintosD = conInput.casos.map((x, k) => (x.resultado !== r.casos[k].resultado ? k : -1)).filter(k => k >= 0);
  const conFuga = conInput.casos.map((x, k) => (x.fuga ? k : -1)).filter(k => k >= 0);
  if (conFuga.length) {
    const f0 = conInput.casos[conFuga[0]].fuga;
    mal(`en ${conFuga.length} de ${N_CASOS} casos la hoja enseña lo tecleado para otro cliente (caso ${conFuga[0]}: ${f0.id} «${f0.enPantalla}», del cliente abierto «${f0.delCliente}»)`);
  }
  if (distintosD.length) mal(`${distintosD.length} casos cambian con los <input> (el primero: ${distintosD[0]}): el espejo sin <input> ya no representa a la app`);
  if (!conFuga.length && !distintosD.length) bien(`${N_CASOS} casos iguales con y sin los <input>, sin lo de un cliente en la hoja de otro`);

  console.log('E · las tablas de MensajeHoja.kt son las del motor');
  const tk = tablasDeKotlin(readFileSync(RUTA_HOJA, 'utf8')), tj = await tablasEsperadas(www);
  const distintas = Object.keys(tj).filter(k => canon(tj[k]) !== canon(tk[k]));
  if (distintas.length) for (const k of distintas) mal(`${k}: JS ${canon(tj[k])} · Kotlin ${canon(tk[k])}`);
  else bien(Object.keys(tj).length + ' tablas iguales (' + Object.keys(tj).join(', ') + ')');
  // Lo que WwwDelApk lee del JS del APK, con SUS expresiones, contra el valor de verdad.
  try {
    const kt = readFileSync(join(RAIZ, 'native-plugins', 'mensaje', 'java', 'mx', 'controla', 'convau', 'WwwDelApk.kt'), 'utf8');
    const bloque = kt.slice(kt.indexOf('// ESPEJO-INICIO'), kt.indexOf('// ESPEJO-FIN'));
    const re = n => {
      const m = bloque.match(new RegExp('const val ' + n + ' = "((?:[^"\\\\]|\\\\.)*)"'));
      if (!m) throw new Error('WwwDelApk.kt no trae ' + n);
      return new RegExp(m[1].replace(/\\u([0-9a-fA-F]{4})|\\(.)/g, (x, h, c) => (h ? String.fromCharCode(parseInt(h, 16)) : ({ n: '\n', t: '\t', r: '\r' }[c] || c))));
    };
    const NU = await import(pathToFileURL(join(www, 'ia-nucleo.js')).href);
    const ES = await import(pathToFileURL(join(www, 'ia-nucleo-escaneo.js')).href);
    const men = readFileSync(join(www, 'ia-mensajes.js'), 'utf8');
    const lineaBuild = men.match(/const BUILD_IA = ([^\n]*);/);
    const buildDeVerdad = lineaBuild ? new Function('return ' + lineaBuild[1])() : null;
    const casos = [
      ['BUILD_IA', (men.match(re('RE_BUILD')) || [])[1], buildDeVerdad],
      ['MODELO_IA', (readFileSync(join(www, 'ia-nucleo.js'), 'utf8').match(re('RE_MODELO')) || [])[1], NU.MODELO_IA],
      ['PAX_PLAN_SCAN_PROMPT', (readFileSync(join(www, 'ia-nucleo-escaneo.js'), 'utf8').match(re('RE_PROMPT_OFERTA')) || [])[1], ES.PAX_PLAN_SCAN_PROMPT],
      ['ALTA_SCAN_PROMPT', (readFileSync(join(www, 'ia-nucleo-escaneo.js'), 'utf8').match(re('RE_PROMPT_ALTA')) || [])[1], ES.ALTA_SCAN_PROMPT],
    ];
    const malos = casos.filter(([, a, b]) => !a || a !== b);
    if (malos.length) for (const [n, a, b] of malos) mal(`WwwDelApk.${n}: la expresión da ${JSON.stringify(a).slice(0, 80)} y el valor es ${JSON.stringify(b).slice(0, 80)}`);
    else bien('WwwDelApk encuentra BUILD_IA, MODELO_IA, PAX_PLAN_SCAN_PROMPT y ALTA_SCAN_PROMPT tal cual en el JS del APK');
  } catch (e) { mal('WwwDelApk: ' + e.message); }

  console.log('F · negociación directa y respuesta legal: el crudo de Kotlin arma en el servidor la entrada del teléfono');
  if (c.negDirLegal > 0 && c.negDirLegalIgual === c.negDirLegal) bien(`${c.negDirLegalIgual}/${c.negDirLegal} iguales (opciones y memoria)`);
  else { mal(`${c.negDirLegalIgual}/${c.negDirLegal} iguales`); for (const f of c.fallosF) console.log('      ' + f); }

  console.log('G · negativos: con un cambio plantado en JS las huellas TIENEN que cambiar');
  const nNeg = 300;
  const base = r.casos.slice(0, nNeg);
  const difieren = casos => casos.filter((x, k) => x.resultado !== base[k].resultado).length;
  const negativos = [
    ['control: copia sin cambios', null, [], true],
    ['_msgAplicar: el interruptor de cifras antes que la situación', 'index.html', [
      ['      if(v.etapa) window.setEtapaIA(v.etapa);\n', '      if(v.monto != null) window.setIncluirMontoIA(!!v.monto);\n      if(v.etapa) window.setEtapaIA(v.etapa);\n'],
      ['      if(v.monto != null) window.setIncluirMontoIA(!!v.monto);\n      if(v.montoManual != null)', '      if(v.montoManual != null)']], false],
    ['_msgValidar: un texto cambiado', 'index.html', [["return 'Escribe el nombre de la persona.';", "return 'Escribe el nombre.';"]], false],
    ['ia-salida.js: la ficha del número (iaContacto) fuera de las claves que viajan', 'ia-salida.js', [
      ["    return (k._dirTel10 && k._dirTel10.length === 10) ? [CONTACTO_IA_PREFIJO + 'tel:' + k._dirTel10] : [];\n", '    return [];\n']], false],
    // v421: el repintado de la casilla es lo que hace que la hoja de JS enseñe
    // el interruptor que usa el generador, como Kotlin. Sin él, otra huella.
    ['ia-negociacion.js: «Incluir cifras» de la negociación sin repintar su casilla (v420)', 'ia-negociacion.js', [
      ['_iaNegIncluirMonto = checked; renderMontoCheckNeg(); };', '_iaNegIncluirMonto = checked; };']], false],
  ];
  for (const [nombre, archivo, cambios, igual] of negativos) {
    let copia = null;
    try {
      copia = copiaConCambio(archivo, cambios);
      const n = difieren(correrHijo(copia.html, copia.www, nNeg, '').casos);
      if (igual) (n === 0 ? bien : mal)(`${nombre}: ${n} de ${nNeg} casos distintos (tiene que ser 0)`);
      else (n > 0 ? bien : mal)(`${nombre}: ${n} de ${nNeg} casos distintos`);
    } catch (e) { mal(nombre + ': ' + e.message.split('\n')[0]); }
    finally { if (copia) copia.limpiar(); }
  }

  console.log('H · los fallos de la v421, uno por uno, en la hoja de JS (y con el código de la v420 plantado, cada uno TIENE que fallar)');
  const H = [
    ['h3', '3 · con los <input> viejos, la hoja del cliente siguiente no enseña lo tecleado para el anterior'],
    ['h4', '4 · «Responder» desde la ficha con el teléfono guardado como número abre WhatsApp'],
    ['h5', '5 · leer bien la foto de la oferta no apaga «Incluir cifras»'],
    ['h6', '6 · la oferta y los detalles son del cliente: no pasan al siguiente (ni a su crudo) y vuelven con él'],
    ['h8ficha', '8 · ficha fuera de horario: no se guarda el turno'],
    ['h8libre', '8 · número libre fuera de horario: no se guarda el turno ni se limpia el formulario'],
    ['h8abre', '8 · número libre en horario: turno guardado y formulario limpio, como siempre'],
    ['h8neg', '8 · negociación del número libre: lo que contestó la persona queda vacío de verdad'],
    ['h9', '9 · los interruptores de cifras de las dos negociaciones enseñan el que se usa'],
  ];
  const hoy = correrHijo(html, www, 0, 'v421-conInput');
  for (const [k, nombre] of H) (hoy[k] === true ? bien : mal)(nombre + (hoy[k] === true ? '' : ' — ' + (hoy[k] || 'no corrió')));
  const foto = revisarFoto(fij);
  if (foto.length) for (const f of foto) mal('7 · la foto de la oferta: ' + f);
  else bien(`7 · la foto de la oferta: ${fij.ofertas.length + fij.ofertasHttp.length} respuestas (${fij.ofertasHttp.length} con código HTTP) sin un solo error de JS; sin mensaje, se dice el código`);
  // Los negativos: el código de la v420, tal cual, en una copia de www/.
  const DIR = "  if(!window.abrirWhatsAppTexto(tel, texto)) return;\n  // El turno se registra ANTES de limpiar";
  const NEG_H = [
    ['h3', 'index.html', [["function _msgVal(id){\n  if(typeof window.campoTexto==='function') return window.campoTexto(id)||'';\n  const e=document.getElementById(id); return e ? (e.value||'') : '';\n}",
      "function _msgVal(id){\n  const e=document.getElementById(id); const v = e ? (e.value||'') : '';\n  if(v.trim()!=='') return v;\n  return (typeof window.campoTexto==='function') ? (window.campoTexto(id)||'') : v;\n}"]]],
    ['h4', 'index.html', [['  tel=String(tel).replace(/\\D/g,\'\').slice(-10);', "  tel=tel.replace(/\\D/g,'').slice(-10);"]]],
    ['h5', 'index.html', [['      if(v.monto != null) window.setIncluirMontoIA(!!v.monto);\n', '      window.setIncluirMontoIA(!!v.monto);\n']]],
    ['h6', 'ia-campos.js', [["  'ia-contexto', 'ia-oferta',\n", '']]],
    ['h8ficha', 'ia-mensajes.js', [['  if(!window.abrirWhatsAppTexto(destino, texto)) return;\n', '  window.abrirWhatsAppTexto(destino, texto);\n']]],
    ['h8libre', 'ia-directos.js', [[DIR, DIR.replace('  if(!window.abrirWhatsAppTexto(tel, texto)) return;', '  window.abrirWhatsAppTexto(tel, texto);')]]],
    ['h8neg', 'ia-directos.js', [["  campoEscribir('dir-neg-input','');\n", "  const inp=document.getElementById('dir-neg-input'); if(inp) inp.value='';\n"]]],
    ['h9', 'ia-negociacion.js', [['_iaNegIncluirMonto = checked; renderMontoCheckNeg(); };', '_iaNegIncluirMonto = checked; };']]],
    ['h9', 'ia-directos.js', [['_dirNegIncluirMonto=!!v; renderDirNegMontoCheck(); };', '_dirNegIncluirMonto=!!v; };']]],
    ['h7', 'ia-directos.js', [["  if(ex.nombrePlan && typeof ex.nombrePlan!=='string')\n    throw new Error('La respuesta trae el nombre del plan en un formato raro, intenta con otra foto.');\n", '']], 'el nombre del plan como número'],
    ['h7', 'ia-directos.js', [["      let json=null;\n      try{ json=await res.json(); }catch(e){ json=null; }\n      const _msgErr = (json && json.error && typeof json.error.message==='string' && json.error.message.trim()) ? json.error.message : '';\n      if(!res.ok && !_msgErr){ lastErr={message:'El servidor contestó HTTP '+res.status+'.'}; continue; }\n      json = json || {};\n",
      '      const json=await res.json();\n']], 'sin mirar res.ok'],
  ];
  for (const [k, archivo, cambios, detalle] of NEG_H) {
    let copia = null;
    const nombre = `con el código de la v420 (${archivo}${detalle ? ', ' + detalle : ''}), ${k === 'h7' ? '7' : k.replace(/^h(\d+).*$/, '$1')} tiene que fallar`;
    try {
      copia = copiaConCambio(archivo, cambios);
      if (k === 'h7') {
        const n = revisarFoto(correrHijo(copia.html, copia.www, 0, 'fijos')).length;
        (n > 0 ? bien : mal)(`${nombre}: ${n} respuesta(s) mal`);
      } else {
        const o = correrHijo(copia.html, copia.www, 0, 'v421-conInput');
        (o[k] !== true ? bien : mal)(`${nombre}: ${o[k] === true ? 'pasó igual' : o[k]}`);
      }
    } catch (e) { mal(nombre + ': ' + e.message.split('\n')[0]); }
    finally { if (copia) copia.limpiar(); }
  }

  console.log(`\n${fallos ? '✗ ' + fallos + ' fallo(s)' : '✓ Todo en verde'} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallos ? 1 : 0);
}

if (ARGS[0] !== '--hijo') await principal(ARGS);
