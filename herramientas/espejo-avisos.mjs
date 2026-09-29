#!/usr/bin/env node
/**
 * espejo-avisos.mjs — los dos avisos locales del día, sin compilar (v417)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * AvisosContrato.kt calcula del lado nativo lo mismo que deciden, en JS,
 * los dos avisos locales del día: el de las 8:00 (9001,
 * programarResumenManana) y el de las 20:00 (9002,
 * programarRecordatorioNoche). Los números los cuenta renderHoy()
 * (protegida); la hora y el texto, el primer <script> clásico. Kotlin no
 * se puede ejecutar aquí, así que este archivo:
 *
 *   1. TRANSCRIBE AvisosContrato.kt (y lo que usa de Cartera.kt y
 *      EspejoArbol.kt) a JS, línea por línea: funciones k_*.
 *   2. EJECUTA el código REAL de www/index.html —recortado del archivo, no
 *      copiado— en un `vm` con el reloj fijo: renderHoy() entera con un
 *      DOM mínimo simulado, los dos avisos del script clásico con
 *      LocalNotifications simulado, y window._espejoNativo con el plugin
 *      simulado. Lo que se compara es EXACTAMENTE lo que le llegaría a
 *      Kotlin por FirebaseNativePlugin.espejo().
 *   3. Compara con el comparador transcrito sobre miles de carteras al
 *      azar y en tres zonas horarias: Monterrey (la de campo), UTC (la
 *      del CI) y Matamoros (frontera de Tamaulipas, con horario de
 *      verano: el día del cambio es donde un calendario y otro podrían
 *      no estar de acuerdo).
 *
 * Y además, que el espejo no cambia la conducta:
 *
 *   · lo que el espejo dice que se programaría es lo que de verdad se
 *     programa (mismo texto, mismo instante), con el aviso encendido y
 *     con permiso;
 *   · con el aviso apagado o sin permiso no se programa nada, pero el
 *     espejo sí se manda;
 *   · quitando del código los bloques del espejo (van entre dos rótulos),
 *     las llamadas a LocalNotifications son idénticas, incluso si
 *     _espejoNativo no existe o revienta.
 *
 * Y que el caso fijo de AvisosContratoTest.kt es el que imprime --junit:
 * si alguien cambia el texto de un aviso en JS, esto lo dice aquí antes
 * de que lo diga el CI o el teléfono.
 *
 * LO QUE NO VE
 * ------------
 * El Kotlin en sí (tipos, API de Calendar): eso lo prueba
 * AvisosContratoTest en el CI con los esperados que salen de aquí, en las
 * tres zonas y en los instantes que muerden (8:00:00.000 en punto,
 * 20:00:00.000, 23:59:59.999, cambio de año y los dos cambios de
 * horario). Y los datos: lo que ve cada SDK de Firebase solo lo dice el
 * espejo del teléfono.
 *
 * Se dejan FUERA a propósito los casos en que Cartera.estado() ya difiere
 * del JS y está anotado en Cartera.kt y en espejo-hoy.mjs (numeroPagos
 * ausente en un convenio, fechaInicio sin ceros, números como texto,
 * liquidadoManual que no es booleano). No son de este port.
 *
 * Uso:  node herramientas/espejo-avisos.mjs            (3 zonas × 2,000 carteras)
 *       node herramientas/espejo-avisos.mjs --junit    (imprime el caso fijo de AvisosContratoTest)
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(AQUI), '..');
const ZONAS = ['America/Monterrey', 'UTC', 'America/Matamoros'];
const leer = (...r) => readFileSync(join(RAIZ, ...r), 'utf8');
const html = leer('www', 'index.html');
const KT_DIR = ['native-plugins', 'nucleo', 'java', 'mx', 'controla', 'convau'];
const TEST = ['native-plugins', 'nucleo', 'test', 'mx', 'controla', 'convau', 'AvisosContratoTest.kt'];

const REAL_DATE = Date;
const MS_DIA = 86400000, MS_SEMANA = 7 * MS_DIA;

// ════════════════════════════════════════════════════════════════════
// LADO KOTLIN — transcripción
// ════════════════════════════════════════════════════════════════════
// Aquí la zona es la del proceso (TZ=…): cada zona corre en su propio
// proceso hijo, y lo que en Kotlin es GregorianCalendar(zona) aquí es
// un Date en hora local.

const DIAS_SEMANA = { Domingo: 0, Lunes: 1, Martes: 2, 'Miércoles': 3, Jueves: 4, Viernes: 5, 'Sábado': 6 };

// Cartera.kt (lo que usa el estado)
function k_fechaAMs(iso) {
  if (iso == null) return null;
  const p = String(iso).trim().split('-');
  if (p.length !== 3) return null;
  const toInt = s => /^[+-]?\d+$/.test(s) ? parseInt(s, 10) : null;
  const a = toInt(p[0]), m = toInt(p[1]), d = toInt(p[2].split('T')[0]);
  if (a == null || m == null || d == null) return null;
  return Date.UTC(a, m - 1, d);
}
function k_pagoIdx(c, ahora) {
  const ini = k_fechaAMs(c.fechaInicio); if (ini == null) return null;
  return Math.min(Math.floor((ahora - ini) / MS_SEMANA) + 1, c.numeroPagos);
}
function k_estado(c, ahora) {
  if (c.tipo === 'ruta') return c.liquidadoManual ? 'liquidado' : 'ruta';
  if (c.pagosRealizados >= c.numeroPagos) return 'liquidado';
  const idx = k_pagoIdx(c, ahora);
  if (idx != null && idx > c.pagosRealizados) return 'vencido';
  return 'activo';
}

// Lo que hace Kotlin con los valores crudos de Firebase (String, Long,
// Double, Boolean, List, Map).
function k_toString(v) {
  if (v == null) return 'null';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return '[' + v.map(k_toString).join(', ') + ']';
  return '{' + Object.entries(v).map(([k, x]) => k + '=' + (x == null ? 'null' : k_toString(x))).join(', ') + '}';
}
function k_toDoubleOrNull(s) {
  const t = s.replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, '');
  return /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[fFdD]?$/.test(t) ? parseFloat(t) : null;
}
function k_toInt(d) {
  if (isNaN(d)) return 0;
  return Math.max(-2147483648, Math.min(2147483647, Math.trunc(d)));
}

// AvisosContrato.kt
const k_comparable = (cual, ahoraMs) => (cual === 'manana' || cual === 'noche') && ahoraMs > 0;

function k_desdeCrudo(clave, v) {
  const txt = k => v[k] == null ? null : k_toString(v[k]);
  const num = k => {
    const x = v[k]; if (x == null) return 0;
    if (typeof x === 'number') return k_toInt(x);
    const d = k_toDoubleOrNull(k_toString(x)); return d == null ? 0 : k_toInt(d);
  };
  const h = v.historialPagos;
  const pagos = Array.isArray(h) ? h : (h != null && typeof h === 'object') ? Object.values(h) : [];
  const fechas = [];
  for (const p of pagos) {
    const f = (p != null && typeof p === 'object' && !Array.isArray(p)) ? p.fecha : undefined;
    if (typeof f === 'string') fechas.push(f);
  }
  const base = { tipo: txt('tipo'), numeroPagos: num('numeroPagos'), pagosRealizados: num('pagosRealizados'),
    fechaInicio: txt('fechaInicio'), diaPago: txt('diaPago'), liquidadoManual: v.liquidadoManual === true, clave };
  return { base, fechasPago: fechas };
}
const k_calendario = ms => new REAL_DATE(ms);
function k_fechaDelHistorial(ahora) {
  const c = k_calendario(ahora);
  return c.getDate() + '/' + (c.getMonth() + 1) + '/' + c.getFullYear();
}
function k_horaATexto(c) {
  const min = c.getMinutes();
  return c.getDate() + '/' + (c.getMonth() + 1) + '/' + c.getFullYear() + ' ' + c.getHours() + ':' + (min < 10 ? '0' : '') + min;
}
function k_aLas(ahora, hora) { const c = k_calendario(ahora); c.setHours(hora); c.setMinutes(0); c.setSeconds(0); c.setMilliseconds(0); return c; }
function k_conteos(clientes, ahora) {
  const dowHoy = k_calendario(ahora).getDay();
  const dowManana = (dowHoy + 1) % 7;
  const fechaHoy = k_fechaDelHistorial(ahora);
  let pendientesHoy = 0, pendientesManana = 0, vencidosTotal = 0;
  for (const c of clientes) {
    const e = k_estado(c.base, ahora);
    const dia = Object.prototype.hasOwnProperty.call(DIAS_SEMANA, c.base.diaPago) ? DIAS_SEMANA[c.base.diaPago] : null;
    const cobradoHoy = c.fechasPago.some(f => f === fechaHoy);
    if (e !== 'liquidado' && dia === dowHoy && !cobradoHoy && e !== 'ruta') pendientesHoy++;
    if (e !== 'liquidado' && e !== 'ruta' && dia === dowManana) pendientesManana++;
    if (e === 'vencido') vencidosTotal++;
  }
  return { pendientesHoy, pendientesManana, vencidosTotal };
}
function k_manana(pendientesManana, vencidosTotal, ahora) {
  const proxima = k_aLas(ahora, 8);
  if (proxima.getTime() <= ahora) proxima.setDate(proxima.getDate() + 1);   // add(DAY_OF_MONTH, 1)
  const partes = [];
  if (pendientesManana > 0) partes.push(pendientesManana + ' cobro' + (pendientesManana === 1 ? '' : 's') + ' programado' + (pendientesManana === 1 ? '' : 's'));
  if (vencidosTotal > 0) partes.push(vencidosTotal + ' vencido' + (vencidosTotal === 1 ? '' : 's') + ' en cartera');
  const body = partes.length ? 'Mañana: ' + partes.join(' · ') + '.' : 'Mañana no tienes cobros programados.';
  return { pendientesManana, vencidosTotal, hora: k_horaATexto(proxima), horaMs: proxima.getTime(), body };
}
function k_noche(pendientesHoy, ahora) {
  const hoyA20 = k_aLas(ahora, 20);
  return { pendientesHoy, seProgramaria: pendientesHoy > 0 && hoyA20.getTime() > ahora, hora: k_horaATexto(hoyA20),
    horaMs: hoyA20.getTime(), body: 'Aún tienes ' + pendientesHoy + ' cliente' + (pendientesHoy === 1 ? '' : 's') + ' de hoy sin marcar como visitado.' };
}
function k_armar(crudos, cual, ahora) {
  const clientes = crudos.map(([k, v]) => k_desdeCrudo(k, v));
  const n = k_conteos(clientes, ahora);
  if (cual === 'manana') return k_manana(n.pendientesManana, n.vencidosTotal, ahora);
  if (cual === 'noche') return k_noche(n.pendientesHoy, ahora);
  throw new Error('aviso desconocido: ' + cual);
}

// EspejoArbol.kt
function k_muestra(v) {
  if (v == null) return 'nada';
  if (typeof v === 'string') return '«' + (v.length > 60 ? v.slice(0, 60) + '…' : v) + '»';
  if (Array.isArray(v)) return '[' + v.length + ']';
  if (typeof v === 'object') return '{' + Object.keys(v).length + ' campos}';
  return String(v);
}
function k_diferencia(a, b, ruta) {
  const esMapa = x => x != null && typeof x === 'object' && !Array.isArray(x);
  const unir = (r, k) => r ? r + '.' + k : k;
  const nombre = r => r || '(raíz)';
  if (esMapa(a) && esMapa(b)) {
    const aqui = a.clienteId != null ? ruta + '{' + a.clienteId + '}' : ruta;
    for (const k of Object.keys(a)) {
      const sub = unir(aqui, k);
      if (!(k in b)) return sub + ': falta del lado nativo';
      const d = k_diferencia(a[k], b[k], sub); if (d) return d;
    }
    for (const k of Object.keys(b)) if (!(k in a)) return unir(aqui, k) + ': sobra del lado nativo';
    return null;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) { const d = k_diferencia(a[i], b[i], `${ruta}[${i}]`); if (d) return d; }
    if (a.length !== b.length) return nombre(ruta) + ': JS trae ' + a.length + ' · nativo ' + b.length;
    return null;
  }
  if (typeof a === 'number' && typeof b === 'number') {
    if (a === b || (isNaN(a) && isNaN(b))) return null;
    return nombre(ruta) + ': JS ' + k_muestra(a) + ' · nativo ' + k_muestra(b);
  }
  if (a === b) return null;
  return nombre(ruta) + ': JS ' + k_muestra(a) + ' · nativo ' + k_muestra(b);
}
const k_primeraDiferencia = (js, nat) => k_diferencia(js, nat, '');

/** EspejosDesdeJs.recibir(), rama "avisos", con la cartera nativa `crudos`. */
function k_recibir(llamada, crudos) {
  const entrada = JSON.parse(llamada.entradaJson);
  const deJs = JSON.parse(llamada.resultadoJson);
  const cual = typeof entrada.cual === 'string' ? entrada.cual : '';
  const ahoraMs = typeof entrada.ahoraMs === 'number' ? Math.trunc(entrada.ahoraMs) : 0;
  if (!k_comparable(cual, ahoraMs)) return { clave: 'avisos', sinComparar: true };
  const nat = k_armar(crudos, cual, ahoraMs);
  return { clave: 'avisos.' + cual, deJs, nat, dif: k_primeraDiferencia(deJs, nat) };
}

// ════════════════════════════════════════════════════════════════════
// LADO JS — el código de producción, recortado de index.html
// ════════════════════════════════════════════════════════════════════
/** Recorta desde `inicio` hasta la llave que cierra, respetando cadenas,
 *  plantillas y comentarios (el mismo de espejo-hoy.mjs). */
function recortar(fuente, inicio) {
  const i = fuente.indexOf(inicio);
  if (i < 0) throw new Error('no se encontró: ' + inicio);
  let j = fuente.indexOf('{', i), prof = 0, k = j;
  const pila = [];
  for (; k < fuente.length; k++) {
    const c = fuente[k], s = fuente[k + 1];
    if (pila.length && pila[pila.length - 1] !== '{') {
      const q = pila[pila.length - 1];
      if (c === '\\') { k++; continue; }
      if (q === '`' && c === '$' && s === '{') { pila.push('{'); prof++; k++; continue; }
      if (c === q) pila.pop();
      continue;
    }
    if (c === '/' && s === '/') { k = fuente.indexOf('\n', k); continue; }
    if (c === '/' && s === '*') { k = fuente.indexOf('*/', k) + 1; continue; }
    if (c === '"' || c === "'" || c === '`') { pila.push(c); continue; }
    if (c === '{') { prof++; pila.push('{'); }
    else if (c === '}') { prof--; pila.pop(); if (prof === 0) break; }
  }
  return fuente.slice(i, k + 1);
}
const linea = (re) => { const m = html.match(re); if (!m) throw new Error('no se encontró ' + re); return m[0]; };

/** El bloque de las notificaciones locales del primer <script> clásico. */
const BLOQUE_AVISOS = (() => {
  const i = html.indexOf('  const LocalNotifications = P.LocalNotifications;');
  const j = html.indexOf('\n})();\n</script>', i);
  if (i < 0 || j < 0) throw new Error('no se encontró el bloque de LocalNotifications');
  return html.slice(i, j);
})();
const INICIO_ESPEJO = '// ── Espejo nativo de este aviso (v417)';
const FIN_ESPEJO = '// ── fin del espejo ──';
/** El mismo bloque sin el espejo: lo que había antes de la v417. */
function sinEspejo(bloque) {
  let s = bloque, n = 0;
  for (;;) {
    const i = s.indexOf(INICIO_ESPEJO); if (i < 0) break;
    const j = s.indexOf(FIN_ESPEJO, i); if (j < 0) throw new Error('espejo sin rótulo de cierre');
    const ini = s.lastIndexOf('\n', i) + 1;
    const fin = s.indexOf('\n', j) + 1;
    s = s.slice(0, ini) + s.slice(fin); n++;
  }
  return { s, n };
}

const CODIGO_MODULO = [
  recortar(html, 'function fmt(n)'), recortar(html, 'function estadoCliente(c)'), recortar(html, 'function pagoIdx(c)'),
  recortar(html, 'function getHist(c)'), recortar(html, 'function getList()'),
  linea(/const DIAS_ES=\[[^\]]*\];/), linea(/const MESES_ES=\[[^\]]*\];/),
  recortar(html, 'function renderHoy()'),
  recortar(html, 'window._espejoNativo = function(nombre, entrada, resultado)') + ';',
].join('\n');

/**
 * Un teléfono simulado: el WebView con renderHoy y los avisos reales, y
 * los dos plugins de Capacitor que tocan (LocalNotifications y
 * FirebaseNativePlugin). `bloque` es el script de los avisos, con o sin
 * espejo.
 */
function telefono(bloque) {
  const t = { ahora: 0, permiso: true, avisos: {}, espejos: [], log: [], modoEspejo: 'normal' };
  class FakeDate extends REAL_DATE {
    constructor(...a) { if (a.length === 0) super(t.ahora); else super(...a); }
    static now() { return t.ahora; }
  }
  const elemento = () => ({ textContent: '', innerHTML: '', style: {}, classList: { add() {}, remove() {}, toggle() {} } });
  const ctx = vm.createContext({
    Date: FakeDate, Number, Object, Array, Math, String, JSON, isFinite, isNaN,
    console: { warn() {}, log() {} },
    document: { getElementById: elemento },
    localStorage: { getItem: k => (k in t.avisos ? t.avisos[k] : null), setItem() {} },
    alert() {},
  });
  ctx.Capacitor = { Plugins: {
    LocalNotifications: {
      cancel: async o => { t.log.push('cancel ' + o.notifications.map(n => n.id).join(',')); },
      schedule: async o => {
        for (const n of o.notifications) t.log.push({ id: n.id, title: n.title, body: n.body, at: n.schedule.at.getTime() });
      },
      checkPermissions: async () => ({ display: t.permiso ? 'granted' : 'denied' }),
      requestPermissions: async () => ({ display: 'denied' }),
    },
    FirebaseNativePlugin: {
      espejo: o => { t.espejos.push(o); return Promise.resolve(); },
    },
  } };
  vm.runInContext(`
    var window = globalThis; var MARCA = 'Convenios';
    var DB = {}; var hoyBusqueda = ''; var ICONS = {};
    function animarNumero(){}
    ${CODIGO_MODULO}
    (function () {
      const P = window.Capacitor.Plugins || {};
    ${bloque}
    })();
    var __espejoReal = window._espejoNativo;
    var __promesas = [];
    for (const f of ['programarResumenManana', 'programarRecordatorioNoche']) {
      const orig = window[f];
      window[f] = function () { const p = orig.apply(this, arguments); __promesas.push(p); return p; };
    }
  `, ctx);

  /** Un renderHoy completo: devuelve lo que se mandó al espejo y lo que se programó. */
  t.render = async (db, ahora, { manana = true, noche = true, permiso = true, modoEspejo = 'normal' } = {}) => {
    t.ahora = ahora; t.permiso = permiso; t.espejos = []; t.log = [];
    t.avisos = { 'aviso:manana': manana ? '1' : '0', 'aviso:noche': noche ? '1' : '0' };
    ctx.DB = db; ctx.__promesas = [];
    ctx._espejoNativo = modoEspejo === 'normal' ? ctx.__espejoReal
      : modoEspejo === 'revienta' ? () => { throw new Error('espejo roto'); } : undefined;
    let error = null;
    // renderHoy sigue pintando después de programar los avisos, y aquí no
    // están las funciones de dibujo: lo que truene DESPUÉS no importa.
    try { ctx.renderHoy(); } catch (e) { error = e; }
    if (ctx.__promesas.length !== 2) throw new Error('renderHoy no llegó a los avisos: ' + (error && error.message));
    await Promise.all(ctx.__promesas);
    return { espejos: t.espejos.slice(), log: t.log.slice() };
  };
  return t;
}

// ════════════════════════════════════════════════════════════════════
// DATOS AL AZAR — con la forma y las trampas de la cartera real
// ════════════════════════════════════════════════════════════════════
let semilla = 20260929;
const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; };
const uno = arr => arr[Math.floor(azar() * arr.length)];
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo', 'Miercoles', 'Sabado', 'lunes', '', undefined];
const iso = ms => { const d = new REAL_DATE(ms); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); };
const dmy = ms => { const d = new REAL_DATE(ms); return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear(); };
const dmyCeros = ms => { const d = new REAL_DATE(ms); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(); };

function pago(ahora) {
  const r = azar();
  const cuando = azar() < 0.5 ? ahora : ahora + (Math.floor(azar() * 9) - 7) * MS_DIA;
  if (r < 0.05) return dmy(cuando);                              // texto suelto (formato viejo)
  const h = { monto: uno([304, 420, 150, 304.5, 0]), nota: '' };
  if (r < 0.75) h.fecha = dmy(cuando);
  else if (r < 0.85) h.fecha = dmyCeros(cuando);                 // con ceros: NO es de hoy
  else if (r < 0.9) h.fecha = 2892026;                           // fecha como número
  else if (r < 0.95) h.fecha = dmy(cuando + MS_DIA / 2);         // medio día después: cruza medianoche a veces
  return h;                                                      // sin fecha
}
function cliente(ahora) {
  const esRuta = azar() < 0.3;
  const c = { nombre: 'Cliente', diaPago: uno(DIAS), zona: uno(['Centro', 'Obrera', '']) };
  if (esRuta) {
    c.tipo = 'ruta';
    const l = azar(); if (l < 0.15) c.liquidadoManual = true; else if (l < 0.3) c.liquidadoManual = false;
    if (azar() < 0.3) c.numeroPagos = 0;
  } else {
    c.tipo = uno(['convenio', 'convenio', 'convenio', '', undefined]);
    c.numeroPagos = 4 + Math.floor(azar() * 50);
    if (azar() < 0.93) c.pagosRealizados = Math.floor(azar() * (c.numeroPagos + 3));
    if (azar() < 0.9) c.fechaInicio = iso(ahora - Math.floor(azar() * 70 * 7 + 1 - 14) * MS_DIA);
    if (azar() < 0.05) c.liquidadoManual = true;                 // en un convenio no pinta nada
    c.cuotaSemanal = uno([304, 420, 304.5]);
  }
  const nh = Math.floor(azar() * 5);
  if (nh) {
    const hist = Array.from({ length: nh }, () => pago(ahora));
    if (azar() < 0.2) {                                          // historial con claves de push
      c.historialPagos = {};
      hist.forEach((h, i) => { c.historialPagos['-Nq' + i.toString(36) + Math.floor(azar() * 1e6).toString(36)] = h; });
    } else c.historialPagos = hist;
  }
  for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k];
  return c;
}
function cartera(ahora, n) {
  const db = {};
  for (let i = 0; i < n; i++) db['-N' + (1000000 + Math.floor(azar() * 8999999)).toString(36) + i.toString(36)] = cliente(ahora);
  return db;
}
/** La cartera como la entrega Firebase Android: la misma, en listas y mapas. */
const crudos = db => Object.entries(JSON.parse(JSON.stringify(db)));

/** Un instante al azar, con peso en los bordes que muerden. */
function instante() {
  const y = uno([2026, 2026, 2026, 2027]), m = Math.floor(azar() * 12), d = 1 + Math.floor(azar() * 28);
  const bordes = [[7, 59, 59, 999], [8, 0, 0, 0], [8, 0, 0, 1], [19, 59, 59, 999], [20, 0, 0, 0], [23, 59, 59, 999], [0, 0, 0, 0]];
  if (azar() < 0.4) { const b = uno(bordes); return new REAL_DATE(y, m, d, ...b).getTime(); }
  return new REAL_DATE(y, m, d, Math.floor(azar() * 24), Math.floor(azar() * 60), Math.floor(azar() * 60), Math.floor(azar() * 1000)).getTime();
}
/** Los días de cambio de horario de Matamoros (y el de antes), en cualquier zona. */
const CAMBIOS_DE_HORARIO = [
  [2026, 2, 7, 22, 0], [2026, 2, 8, 1, 30], [2026, 2, 8, 12, 0], [2026, 2, 8, 21, 0],
  [2026, 9, 31, 22, 0], [2026, 10, 1, 1, 30], [2026, 10, 1, 12, 0], [2026, 10, 1, 20, 30],
];

// ════════════════════════════════════════════════════════════════════
// EL CASO FIJO DE AvisosContratoTest
// ════════════════════════════════════════════════════════════════════
// Una cartera con una trampa por renglón, y once momentos que muerden en
// cada zona. Lunes 28-sep-2026 es el día base.
const CARTERA_FIJA = {
  '-A01': { tipo: 'convenio', nombre: 'Al Corriente Lunes', diaPago: 'Lunes', numeroPagos: 30, pagosRealizados: 11, fechaInicio: '2026-07-20', cuotaSemanal: 304 },
  '-A02': { tipo: 'convenio', nombre: 'Cobrado Hoy', diaPago: 'Lunes', numeroPagos: 30, pagosRealizados: 11, fechaInicio: '2026-07-20',
    historialPagos: [{ fecha: '21/9/2026', monto: 304 }, { fecha: '28/9/2026', monto: 304, nota: '' }] },
  '-A03': { tipo: 'convenio', nombre: 'Fecha Con Ceros', diaPago: 'Lunes', numeroPagos: 30, pagosRealizados: 11, fechaInicio: '2026-07-20',
    historialPagos: [{ fecha: '28/09/2026', monto: 304 }] },
  '-A04': { tipo: 'convenio', nombre: 'Historial Con Claves', diaPago: 'Lunes', numeroPagos: 30, pagosRealizados: 11, fechaInicio: '2026-07-20',
    historialPagos: { '-Nq1': { fecha: '28/9/2026', monto: 420 } } },
  '-A05': { tipo: 'convenio', nombre: 'Pago Como Texto', diaPago: 'Lunes', numeroPagos: 30, pagosRealizados: 11, fechaInicio: '2026-07-20',
    historialPagos: ['28/9/2026'] },
  '-A06': { tipo: 'convenio', nombre: 'Fecha Como Numero', diaPago: 'Lunes', numeroPagos: 30, pagosRealizados: 11, fechaInicio: '2026-07-20',
    historialPagos: [{ fecha: 2892026, monto: 304 }] },
  '-A07': { tipo: 'ruta', nombre: 'Ruta Lunes', diaPago: 'Lunes' },
  '-A08': { tipo: 'ruta', nombre: 'Ruta Cerrada', diaPago: 'Martes', liquidadoManual: true },
  '-A09': { tipo: 'convenio', nombre: 'Ya Liquidado', diaPago: 'Martes', numeroPagos: 12, pagosRealizados: 12, fechaInicio: '2026-01-05' },
  '-A10': { tipo: 'convenio', nombre: 'Vencido De Lunes', diaPago: 'Lunes', numeroPagos: 30, pagosRealizados: 5, fechaInicio: '2026-05-11' },
  '-A11': { tipo: 'convenio', nombre: 'Vencido De Jueves', diaPago: 'Jueves', numeroPagos: 30, pagosRealizados: 5, fechaInicio: '2026-05-11' },
  '-A12': { tipo: 'convenio', nombre: 'Martes Al Corriente', diaPago: 'Martes', numeroPagos: 40, pagosRealizados: 11, fechaInicio: '2026-07-21' },
  '-A13': { nombre: 'Sin Tipo Martes', diaPago: 'Martes', numeroPagos: 30, pagosRealizados: 12, fechaInicio: '2026-07-20' },
  '-A14': { tipo: '', nombre: 'Miercoles Sin Acento', diaPago: 'Miercoles', numeroPagos: 30, pagosRealizados: 2, fechaInicio: '2026-07-20' },
  '-A15': { tipo: 'convenio', nombre: 'Sin Fecha De Inicio', diaPago: 'Martes', numeroPagos: 30, pagosRealizados: 0 },
  '-A16': { tipo: 'convenio', nombre: 'Sin Dia De Pago', numeroPagos: 30, pagosRealizados: 1, fechaInicio: '2026-09-01' },
  '-A17': { tipo: 'convenio', nombre: 'Domingo', diaPago: 'Domingo', numeroPagos: 30, pagosRealizados: 12, fechaInicio: '2026-07-19' },
  '-A18': { tipo: 'convenio', nombre: 'Viernes', diaPago: 'Viernes', numeroPagos: 52, pagosRealizados: 30, fechaInicio: '2026-06-05' },
  '-A19': { tipo: 'ruta', nombre: 'Ruta Domingo', diaPago: 'Domingo', liquidadoManual: false },
  '-A20': { tipo: 'convenio', nombre: 'Sabado Con Pagos', diaPago: 'Sábado', numeroPagos: 30, pagosRealizados: 11, fechaInicio: '2026-07-18',
    historialPagos: [{ fecha: '3/10/2026', monto: 300 }, { fecha: '7/3/2026' }] },
  '-A21': { tipo: 'convenio', nombre: 'Sin Pagos Realizados', diaPago: 'Lunes', numeroPagos: 30, fechaInicio: '2026-09-21' },
  '-A22': { tipo: 'convenio', nombre: 'Cuota Con Decimales', diaPago: 'Jueves', numeroPagos: 20, pagosRealizados: 3, fechaInicio: '2026-08-10', cuotaSemanal: 304.5 },
  '-A23': { tipo: 'ruta', nombre: 'Ruta Sabado', diaPago: 'Sábado', numeroPagos: 0 },
};
/** [año, mes (0-11), día, h, min, s, ms], en la hora local de cada zona. */
const MOMENTOS_FIJOS = [
  [2026, 8, 28, 12, 0, 0, 0],       // lunes a mediodía
  [2026, 8, 28, 7, 59, 59, 999],    // antes de las 8: el de la mañana es HOY
  [2026, 8, 28, 8, 0, 0, 0],        // las 8 en punto: ya es mañana (el <= de JS)
  [2026, 8, 28, 19, 59, 59, 999],   // antes de las 20: el de la noche se programa
  [2026, 8, 28, 20, 0, 0, 0],       // las 20 en punto: ya no
  [2026, 8, 28, 23, 59, 59, 999],   // último instante del lunes
  [2026, 8, 29, 0, 0, 0, 0],        // primer instante del martes: el cobro del 28 ya no es de hoy
  [2026, 9, 3, 18, 30, 0, 0],       // sábado: mañana es domingo (6 -> 0)
  [2026, 11, 31, 21, 0, 0, 0],      // fin de año: el de la mañana cae en 2027
  [2026, 2, 7, 22, 0, 0, 0],        // Matamoros adelanta la hora esa madrugada
  [2026, 9, 31, 22, 0, 0, 0],       // Matamoros la atrasa esa madrugada
];
const DOS = n => String(n).padStart(2, '0');
const cuandoTxt = (y, mo, d, h, mi, s, ms) => `${d}/${mo + 1}/${y} ${h}:${DOS(mi)}:${DOS(s)}.${String(ms).padStart(3, '0')}`;

/** Lo que dice el JS de producción para el caso fijo, en la zona de este proceso. */
async function casosFijos(tel) {
  const out = [];
  for (const m of MOMENTOS_FIJOS) {
    const ahora = new REAL_DATE(...m).getTime();
    const r = await tel.render(JSON.parse(JSON.stringify(CARTERA_FIJA)), ahora);
    for (const e of r.espejos) {
      const entrada = JSON.parse(e.entradaJson);
      out.push({ zona: process.env.TZ, cuando: cuandoTxt(...m), ahoraMs: entrada.ahoraMs, cual: entrada.cual,
        esperado: JSON.parse(e.resultadoJson), dif: k_recibir(e, crudos(CARTERA_FIJA)).dif });
    }
  }
  return out;
}

// ── Kotlin, escrito desde aquí ───────────────────────────────────────
function ktTexto(s) {
  let o = '"';
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (ch === '"' || ch === '\\' || ch === '$') o += '\\' + ch;
    else if (c < 0x20 || c > 0x7e) o += '\\u' + c.toString(16).toUpperCase().padStart(4, '0');
    else o += ch;
  }
  return o + '"';
}
/** Un valor crudo de Firebase Android como literal de Kotlin: los enteros son Long. */
function ktCrudo(v) {
  if (v === null) return 'null';
  if (typeof v === 'string') return ktTexto(v);
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return Number.isInteger(v) ? v + 'L' : String(v);
  if (Array.isArray(v)) return 'listOf(' + v.map(ktCrudo).join(', ') + ')';
  return 'mapOf(' + Object.entries(v).map(([k, x]) => ktTexto(k) + ' to ' + ktCrudo(x)).join(', ') + ')';
}
/** Lo que manda JS, como lo deja aArbol(): enteros chicos Int, horaMs Long. */
function ktEsperado(o) {
  return 'mapOf(' + Object.entries(o).map(([k, v]) => ktTexto(k) + ' to ' +
    (typeof v === 'number' ? (Math.abs(v) > 2147483647 ? v + 'L' : String(v)) : typeof v === 'string' ? ktTexto(v) : String(v))).join(', ') + ')';
}
const R_INI = '    // ── CASO FIJO · generado con `node herramientas/espejo-avisos.mjs --junit` ──';
const R_FIN = '    // ── fin del caso fijo ──';
function bloqueKotlin(casos) {
  const l = [R_INI, '', '    private val cartera: List<Pair<String, Map<String, Any?>>> = listOf('];
  const cl = Object.entries(CARTERA_FIJA);
  cl.forEach(([k, v], i) => l.push('        ' + ktTexto(k) + ' to ' + ktCrudo(v) + (i < cl.length - 1 ? ',' : '')));
  l.push('    )', '', '    private val casos: List<Caso> = listOf(');
  casos.forEach((c, i) => l.push('        Caso(' + ktTexto(c.zona) + ', ' + ktTexto(c.cuando) + ', ' + c.ahoraMs + 'L, ' + ktTexto(c.cual) + ',',
    '            ' + ktEsperado(c.esperado) + ')' + (i < casos.length - 1 ? ',' : '')));
  l.push('    )', '', R_FIN);
  return l.join('\n');
}

// ════════════════════════════════════════════════════════════════════
// UNA ZONA (proceso hijo)
// ════════════════════════════════════════════════════════════════════
async function unaZona() {
  const zona = process.env.TZ;
  const hechos = [], fallos = [];
  const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push((ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '\n      ' + detalle : ''));
  const tel = telefono(BLOQUE_AVISOS);
  const { s: bloqueViejo, n: quitados } = sinEspejo(BLOQUE_AVISOS);
  const telViejo = telefono(bloqueViejo);

  // 1 · miles de carteras: el espejo de JS contra el port
  let n = 0, malos = 0, primera = '', sinComparar = 0;
  const vistos = { hoyUno: 0, hoyVarios: 0, hoyCero: 0, mananaVacio: 0, mananaDos: 0, vencUno: 0, noche: 0, nocheNo: 0, hoyA8: 0, manA8: 0, cobradosHoy: 0 };
  const conducta = { casos: 0, malos: 0, primera: '' };
  const fijo = { casos: 0, malos: 0, primera: '' };
  const tam = [0, 1, 3, 12, 40, 120, 300];
  const momentos = [];
  for (let i = 0; i < 2000; i++) momentos.push(instante());
  for (const m of CAMBIOS_DE_HORARIO) momentos.push(new REAL_DATE(...m).getTime());
  for (let i = 0; i < momentos.length; i++) {
    const ahora = momentos[i];
    const db = cartera(ahora, uno(tam));
    const opciones = { manana: azar() < 0.7, noche: azar() < 0.7, permiso: azar() < 0.8 };
    const r = await tel.render(db, ahora, opciones);
    const lista = crudos(db);
    for (const c of lista) if (k_desdeCrudo(c[0], c[1]).fechasPago.includes(dmy(ahora))) vistos.cobradosHoy++;
    // Siempre dos espejos, aunque los avisos estén apagados o sin permiso.
    if (r.espejos.length !== 2) { malos++; if (!primera) primera = 'se mandaron ' + r.espejos.length + ' espejos'; continue; }
    const porCual = {};
    for (const e of r.espejos) {
      n++;
      if (e.nombre !== 'avisos') { malos++; if (!primera) primera = 'nombre ' + e.nombre; continue; }
      const k = k_recibir(e, lista);
      if (k.sinComparar) { sinComparar++; continue; }
      porCual[JSON.parse(e.entradaJson).cual] = k.deJs;
      if (k.dif) { malos++; if (!primera) primera = `${new REAL_DATE(ahora).toString().slice(0, 33)} · ${k.clave} · ${k.dif}`; }
    }
    const man = porCual.manana, noc = porCual.noche;
    if (!man || !noc) { malos++; if (!primera) primera = 'falta un aviso: ' + Object.keys(porCual); continue; }
    if (noc.pendientesHoy === 1) vistos.hoyUno++; else if (noc.pendientesHoy > 1) vistos.hoyVarios++; else vistos.hoyCero++;
    if (man.pendientesManana === 0 && man.vencidosTotal === 0) vistos.mananaVacio++;
    if (man.pendientesManana > 0 && man.vencidosTotal > 0) vistos.mananaDos++;
    if (man.vencidosTotal === 1) vistos.vencUno++;
    if (noc.seProgramaria) vistos.noche++; else if (noc.pendientesHoy > 0) vistos.nocheNo++;
    if (man.horaMs - ahora < MS_DIA / 3 && new REAL_DATE(man.horaMs).getDate() === new REAL_DATE(ahora).getDate()) vistos.hoyA8++; else vistos.manA8++;

    // 2 · lo que se programa de verdad es lo que dice el espejo
    conducta.casos++;
    const esperado = ['cancel 9001', 'cancel 9002'];
    if (opciones.manana && opciones.permiso) esperado.push({ id: 9001, title: 'Convenios', body: man.body, at: man.horaMs });
    if (opciones.noche && opciones.permiso && noc.seProgramaria) esperado.push({ id: 9002, title: 'Convenios', body: noc.body, at: noc.horaMs });
    const orden = x => x.map(v => JSON.stringify(v)).sort().join(' | ');
    if (orden(r.log) !== orden(esperado)) {
      conducta.malos++;
      if (!conducta.primera) conducta.primera = 'programado ' + orden(r.log) + '\n      espejo     ' + orden(esperado);
    }

    // 3 · sin los bloques del espejo, la conducta es la misma (y si el
    //     espejo falta o revienta, también)
    if (i % 4 === 0) {
      const modo = uno(['normal', 'revienta', 'ausente']);
      const antes = await telViejo.render(JSON.parse(JSON.stringify(db)), ahora, opciones);
      const ahoraSi = modo === 'normal' ? r : await tel.render(JSON.parse(JSON.stringify(db)), ahora, { ...opciones, modoEspejo: modo });
      fijo.casos++;
      if (JSON.stringify(antes.log) !== JSON.stringify(ahoraSi.log)) {
        fijo.malos++;
        if (!fijo.primera) fijo.primera = modo + ': sin espejo ' + JSON.stringify(antes.log) + '\n      con espejo ' + JSON.stringify(ahoraSi.log);
      }
    }
  }
  comprueba(`${n} avisos de ${momentos.length} carteras al azar: el port da lo mismo que JS`, malos === 0 && sinComparar === 0 && n === momentos.length * 2,
    primera || `sinComparar ${sinComparar}, n ${n}`);
  comprueba(`…y ejerce los caminos (1 pendiente ${vistos.hoyUno}, varios ${vistos.hoyVarios}, ninguno ${vistos.hoyCero}, ` +
    `mañana vacía ${vistos.mananaVacio}, con las dos partes ${vistos.mananaDos}, 1 vencido ${vistos.vencUno}, ` +
    `noche sí ${vistos.noche} / no ${vistos.nocheNo}, 8:00 de hoy ${vistos.hoyA8} / de mañana ${vistos.manA8}, cobros de hoy ${vistos.cobradosHoy})`,
    Object.values(vistos).every(v => v >= 20), JSON.stringify(vistos));
  comprueba(`${conducta.casos} renderHoy: lo que se programa (o no) es lo que dice el espejo, encendido o apagado, con permiso o sin él`,
    conducta.malos === 0, conducta.primera);
  comprueba(`sin los ${quitados} bloques del espejo, las llamadas a LocalNotifications son idénticas (${fijo.casos} casos, con el espejo sano, reventado o ausente)`,
    quitados === 2 && fijo.malos === 0, fijo.primera || 'bloques quitados: ' + quitados);

  // 4 · el caso fijo, idéntico
  {
    const casos = await casosFijos(tel);
    const d = casos.find(c => c.dif);
    comprueba(`caso fijo de AvisosContratoTest (${casos.length} avisos): idéntico`, !d && casos.length === MOMENTOS_FIJOS.length * 2,
      d ? `${d.cuando} ${d.cual}: ${d.dif}` : 'casos ' + casos.length);
  }

  // 5 · el comparador sí ve una diferencia plantada, con el nombre del campo
  {
    const ahora = new REAL_DATE(2026, 8, 28, 12).getTime();
    const db = cartera(ahora, 40);
    const r = await tel.render(db, ahora);
    const e = r.espejos.find(x => JSON.parse(x.entradaJson).cual === 'manana');
    const js = JSON.parse(e.resultadoJson);
    const otro = { ...e, resultadoJson: JSON.stringify({ ...js, pendientesManana: js.pendientesManana + 1 }) };
    const d = k_recibir(otro, crudos(db)).dif;
    comprueba('una diferencia plantada se dice con el campo y los dos valores',
      d === `pendientesManana: JS ${js.pendientesManana + 1} · nativo ${js.pendientesManana}`, d);
    const sinReloj = { ...e, entradaJson: JSON.stringify({ cual: 'manana' }) };
    comprueba('sin ahoraMs no se compara (sin comparar, no «difiere»)', k_recibir(sinReloj, crudos(db)).sinComparar === true);
  }

  console.log(`\n  ── espejo de los avisos del día · ${zona} ──`);
  for (const h of hechos) console.log(h);
  for (const f of fallos) console.log(f);
  return fallos.length;
}

// ════════════════════════════════════════════════════════════════════
// LO QUE NO DEPENDE DE LA ZONA (proceso padre)
// ════════════════════════════════════════════════════════════════════
function estaticas() {
  const hechos = [], fallos = [];
  const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push((ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '\n      ' + detalle : ''));
  const kt = leer(...KT_DIR, 'AvisosContrato.kt');
  const puerta = leer('native-plugins', 'firebase', 'java', 'mx', 'controla', 'convau', 'EspejosDesdeJs.kt');
  const espejos = leer('native-plugins', 'firebase', 'java', 'mx', 'controla', 'convau', 'Espejos.kt');

  // Los dos avisos llaman al espejo AL PRINCIPIO: antes del primer await.
  for (const [f, cual] of [['window.programarResumenManana = async function', 'manana'], ['window.programarRecordatorioNoche = async function', 'noche']]) {
    const cuerpo = recortar(html, f);
    const iEsp = cuerpo.indexOf(`window._espejoNativo('avisos', { cual: '${cual}'`);
    const iAwait = cuerpo.indexOf('await LocalNotifications.cancel');
    comprueba(`${f.split(' ')[0]}: manda el espejo «${cual}» antes del primer await`, iEsp > 0 && iEsp < iAwait, `espejo@${iEsp} await@${iAwait}`);
  }
  comprueba('renderHoy (protegida) no nombra al espejo', !recortar(html, 'function renderHoy()').includes('_espejoNativo'));
  comprueba('EspejosDesdeJs: rama "avisos" con la cartera cruda, confirmación y un contador por aviso',
    /"avisos" -> \{/.test(puerta) && /AvisosContrato\.armar\(FirebaseNativeBridge\.clientesCrudosParaEspejo\(\) \?: return@comparar null, cual, ahoraMs\)/.test(puerta) &&
    /Espejos\.comparar\(clave, titulo, deJs, confirmar = true\)/.test(puerta) && /val clave = "avisos\." \+ cual/.test(puerta));
  comprueba('…y lo que lee de la entrada son los nombres que manda JS (cual, ahoraMs)',
    /entrada\.optString\("cual"/.test(puerta) && /entrada\.optLong\("ahoraMs"/.test(puerta) &&
    /\{ cual: 'manana', ahoraMs: ahoraE\.getTime\(\) \}/.test(html) && /\{ cual: 'noche', ahoraMs: ahoraE\.getTime\(\) \}/.test(html));
  comprueba('interruptor ACTIVO en AvisosContrato.kt, encendido, y la puerta lo respeta',
    /const val ACTIVO = true/.test(kt) && /!AvisosContrato\.ACTIVO/.test(puerta));
  comprueba('Espejos descarta la comparación vieja del MISMO contador (por eso hay uno por aviso)',
    /if \(gen != c\.generacion\.get\(\)\) return/.test(espejos));
  comprueba('AvisosContrato.kt es Kotlin puro: sin Android, sin Capacitor, sin org.json',
    !/^import (android|com\.getcapacitor|org\.json)/m.test(kt));
  comprueba('las horas del Kotlin son las del script (8 y 20)',
    /const val HORA_MANANA = 8/.test(kt) && /const val HORA_NOCHE = 20/.test(kt) &&
    /proxima\.setHours\(8, 0, 0, 0\)/.test(BLOQUE_AVISOS) && /hoyA20\.setHours\(20, 0, 0, 0\)/.test(BLOQUE_AVISOS));
  return { hechos, fallos };
}

function hijo(zona, flag) {
  const r = spawnSync(process.execPath, [AQUI, flag], { env: { ...process.env, TZ: zona }, encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.error) throw r.error;
  return r;
}

// ════════════════════════════════════════════════════════════════════
if (process.argv.includes('--zona-hija')) {
  process.exit(await unaZona() ? 1 : 0);
} else if (process.argv.includes('--junit-hija')) {
  console.log(JSON.stringify(await casosFijos(telefono(BLOQUE_AVISOS))));
  process.exit(0);
} else {
  // El caso fijo en las tres zonas, con los esperados del JS de producción.
  const casos = [];
  for (const z of ZONAS) {
    const r = hijo(z, '--junit-hija');
    if (r.status !== 0) { console.error(r.stdout + r.stderr); process.exit(1); }
    casos.push(...JSON.parse(r.stdout));
  }
  const bloque = bloqueKotlin(casos);
  if (process.argv.includes('--junit')) {
    // Se imprime lo que devuelve el JS de PRODUCCIÓN: el esperado de
    // AvisosContratoTest no lo escribe nadie a mano. Se pega entre los
    // dos rótulos del archivo de prueba.
    console.log(bloque);
    const d = casos.find(c => c.dif);
    if (d) console.error(`\n  ✗ OJO: el port difiere en ${d.zona} ${d.cuando} ${d.cual}: ${d.dif}`);
    process.exit(0);
  }
  let problemas = 0, total = 0;
  for (const z of ZONAS) {
    const r = hijo(z, '--zona-hija');
    process.stdout.write(r.stdout);
    if (r.stderr) process.stdout.write(r.stderr);
    total += (r.stdout.match(/^ {2}[✓✗] /gm) || []).length;
    problemas += (r.stdout.match(/^ {2}✗ /gm) || []).length + (r.status !== 0 && !/✗/.test(r.stdout) ? 1 : 0);
  }
  const { hechos, fallos } = estaticas();
  let prueba = '';
  try { prueba = leer(...TEST); } catch (e) { prueba = ''; }
  const i = prueba.indexOf(R_INI), j = prueba.indexOf(R_FIN);
  const actual = i >= 0 && j > i ? prueba.slice(i, j + R_FIN.length) : '';
  (actual === bloque ? hechos : fallos).push((actual === bloque ? '  ✓ ' : '  ✗ ') +
    `AvisosContratoTest.kt trae el caso fijo que da hoy el JS (${casos.length} avisos en ${ZONAS.length} zonas)` +
    (actual === bloque ? '' : '\n      regenerarlo: node herramientas/espejo-avisos.mjs --junit'));
  console.log('\n  ── piezas conectadas ──');
  for (const h of hechos) console.log(h);
  for (const f of fallos) console.log(f);
  total += hechos.length + fallos.length;
  problemas += fallos.length;
  console.log('');
  console.log('════ comprobaciones: ' + total + ' · PROBLEMAS: ' + problemas + ' ════');
  console.log('');
  process.exit(problemas ? 1 : 0);
}
