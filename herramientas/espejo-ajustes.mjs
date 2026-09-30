#!/usr/bin/env node
/**
 * espejo-ajustes.mjs — Ajustes y el Centro de envío en Kotlin, contra el JS REAL (v419)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * Tres ports de la v419 (paso 7 de MIGRACION.md):
 *
 *   AgruparZonas.kt     ← www/agrupar-zonas.js            (proponerGrupos, planDeAgrupar, planDeDesagrupar)
 *   CentroEnvio.kt      ← www/centro-envio.js             (la cartera del día, la cola, el esquema del panel,
 *                                                          cada acción, la tanda de generar, el envío y el
 *                                                          avance en `smsProgreso_<D/M/AAAA>`)
 *   AjustesContrato.kt  ← «AJUSTES NATIVA» de index.html  (las dos listas, los paneles de zonas —con agrupar,
 *                         + zonas-grupos.js                 vía el zonas-grupos.js real—, plantillas, firma,
 *                                                          avisos, y las validaciones de agregar zona y de
 *                                                          guardar plantillas)
 *
 * CÓMO: CASOS GENERADOS CON EL JS REAL, NO UNA TRANSCRIPCIÓN
 * -----------------------------------------------------------
 *   1. Corre el JS de producción —centro-envio.js ENTERO, con Firebase,
 *      la IA y WhatsApp simulados; las funciones de index.html recortadas
 *      del archivo, no copiadas— sobre carteras al azar con las trampas de
 *      la cartera real (CLAUDE.md §10): nombres en dos órdenes y con «$&»,
 *      ruta sin monto, números como texto, fechas D/M/AAAA sin ceros,
 *      campos ausentes, historial como objeto, claves que Firebase y V8
 *      ordenan distinto ("7", "12"), teléfonos con guiones o como número,
 *      coordenadas en 0,0 o como texto, avance guardado a medias o roto.
 *   2. Con lo que dio, escribe AgruparZonasTest.kt, CentroEnvioTest.kt y
 *      AjustesContratoTest.kt (--junit-kotlin). Esas pruebas corren el
 *      Kotlin DE VERDAD en el CI y en compilar-local.py.
 *   3. Sin --junit-kotlin comprueba que los tres archivos del repo son
 *      idénticos a lo que genera ahora (si el JS cambió, hay que regenerar
 *      y el Kotlin tiene que seguirlo).
 *   4. PRUEBA NEGATIVA DEL LADO JS: planta una mutación en el JS real (el
 *      orden de la cola al revés, el diámetro sin ×2, un texto de la
 *      lista) y exige que los casos generados CAMBIEN: si no cambiaran, las
 *      pruebas no sabrían ver esa diferencia en el Kotlin.
 *   5. Si hay un compilador de Kotlin en la caché de Gradle (lo deja
 *      preparar-android.sh / compilar-local.py): compila nucleo/ con las
 *      tres pruebas y las corre (tienen que pasar), y luego PLANTA LA MISMA
 *      CLASE DE MUTACIÓN EN EL KOTLIN y exige que fallen. Esa es la prueba
 *      negativa de verdad: el Kotlin roto no pasa.
 *
 * v421 · LOS FALLOS DE JS QUE SE CORRIGIERON (y lo que ahora lo exige):
 *   · historial con huecos (null en el arreglo): JS lanzaba y el panel del
 *     Centro no abría; Kotlin se lo saltaba. Ahora JS también: los casos del
 *     Centro TRAEN huecos, y la negativa (JS) sin `h &&` rompe la generación.
 *   · `zona` numérica: el panel de Zonas de JS lanzaba (`(c.zona||'').trim()`).
 *     Ahora los casos de Ajustes la traen, y la negativa (JS) la rompe.
 *   · si el panel se reabría mientras la IA contestaba, el mensaje se perdía
 *     (JS escribía en el objeto viejo y Kotlin lo reproducía). Ahora llega:
 *     la corrida cuenta los mensajes tras reabrir y exige que estén, la
 *     negativa (JS) planta el `_smsMensajes[k] = await …` de antes y la
 *     (Kotlin) planta la pérdida.
 *
 * DIFERENCIAS CONOCIDAS CON JS (datos rotos; ver las cabeceras de los .kt):
 *   · cuota/pagos que no son número ni texto numérico: el comparador de la
 *     cola da NaN y el orden de V8 no está definido. Los casos no los traen.
 *
 * Uso:  node herramientas/espejo-ajustes.mjs
 *       node herramientas/espejo-ajustes.mjs --junit-kotlin   (reescribe los tres *Test.kt)
 *       node herramientas/espejo-ajustes.mjs --sin-kotlin     (no compila Kotlin aunque se pueda)
 */
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync, mkdirSync, readdirSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import vm from 'node:vm';

const ESTE = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(ESTE), '..');
const ARGS = process.argv.slice(2);
const TZ_JUNIT = 'America/Monterrey';
const DIR_TEST = join(RAIZ, 'native-plugins', 'nucleo', 'test', 'mx', 'controla', 'convau');
const ARCH = { agrupar: 'AgruparZonasTest.kt', centro: 'CentroEnvioTest.kt', ajustes: 'AjustesContratoTest.kt' };

// Todo corre en la zona de Monterrey: la cartera del día y la fecha del
// avance dependen de ella, y las pruebas JUnit fijan la misma.
if (process.env.TZ !== TZ_JUNIT) {
  const r = spawnSync(process.execPath, [ESTE, ...ARGS], { env: { ...process.env, TZ: TZ_JUNIT }, stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

const leer = r => readFileSync(join(RAIZ, r), 'utf8');
const { ETAPAS_IA, TONOS_IA, EXTENSIONES_IA } = await import(join(RAIZ, 'www', 'ia-nucleo.js'));
const { HISTORIAL_IA_MAX_DIAS } = await import(join(RAIZ, 'www', 'ia-entrada.js'));

// ════════════════════════════════════════════════════════════════════
// RECORTAR EL JS REAL
// ════════════════════════════════════════════════════════════════════
/** El bloque que empieza en `inicio`, hasta su `}` (o `]`) de cierre. Salta texto, comentarios y regex. */
function recortar(texto, inicio, abre = '{') {
  const i = texto.indexOf(inicio);
  if (i < 0) throw new Error('no se encontró: ' + inicio);
  const cierra = abre === '{' ? '}' : ']';
  let k = texto.indexOf(abre, i + inicio.length - 1), prof = 0;
  const pila = [];
  let previo = '';
  for (; k < texto.length; k++) {
    const c = texto[k], s = texto[k + 1];
    if (pila.length && pila[pila.length - 1] !== 'C') {
      const q = pila[pila.length - 1];
      if (c === '\\') { k++; continue; }
      if (q === '`' && c === '$' && s === '{') { pila.push('C'); prof++; k++; continue; }
      if (c === q) pila.pop();
      continue;
    }
    if (c === '/' && s === '/') { k = texto.indexOf('\n', k); continue; }
    if (c === '/' && s === '*') { k = texto.indexOf('*/', k) + 1; continue; }
    if (c === '/' && /[(,=:[!&|?{};]/.test(previo)) {
      // Una regex literal: hasta la / que la cierra, sin mirar dentro de [...].
      let j = k + 1, clase = false;
      for (; j < texto.length; j++) {
        const x = texto[j];
        if (x === '\\') { j++; continue; }
        if (x === '[') clase = true; else if (x === ']') clase = false;
        else if (x === '/' && !clase) break;
      }
      k = j; previo = '/'; continue;
    }
    if (c === '"' || c === "'" || c === '`') { pila.push(c); previo = c; continue; }
    if (c === abre || (abre !== '{' && c === '{')) { prof++; pila.push('C'); }
    else if (c === cierra || (abre !== '{' && c === '}')) { prof--; pila.pop(); if (prof === 0) break; }
    if (!/\s/.test(c)) previo = c;
  }
  return texto.slice(i, k + 1);
}

// ════════════════════════════════════════════════════════════════════
// AZAR CON SEMILLA
// ════════════════════════════════════════════════════════════════════
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
let azar = mulberry32(419);
const sembrar = n => { azar = mulberry32(n); };
const uno = xs => xs[Math.floor(azar() * xs.length)];
const entero = (a, b) => a + Math.floor(azar() * (b - a + 1));
const quizas = p => azar() < p;

// ════════════════════════════════════════════════════════════════════
// LA CARTERA AL AZAR
// ════════════════════════════════════════════════════════════════════
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const COLONIAS = ['Framboyanes', 'El Mirador', 'Altavista', 'Álvaro Obregón', 'Pedro Sosa', 'Jaumave', 'Tamatán',
  'Mainero', 'Ñuu Savi', 'Adelitas', 'San Marcos', 'Praderas de la Victoria', 'Villa D\'Este', 'Centro', 'Echeverría'];
const NOMBRES = ['ZUÑIGA LOPEZ MARIA', 'María Zúñiga López', 'YANEZ ESPINOZA JOSE', 'José Yáñez', 'Ana Pérez',
  'PEREZ GARCIA ANA LUISA', 'Óscar Núñez', 'NUÑEZ OSCAR', 'Juan $& Pérez', 'Beto $$ Ruiz', 'LUZ DEL CARMEN RDZ'];
const CENTROS = { 'Framboyanes': [23.7545, -99.1704], 'El Mirador': [23.7529, -99.1752], 'Altavista': [23.7258, -99.1864],
  'Álvaro Obregón': [23.7262, -99.1869], 'Pedro Sosa': [23.7400, -99.1500], 'Jaumave': [23.41, -99.38],
  'Tamatán': [23.7560, -99.1690], 'Mainero': [23.7320, -99.1400], 'Ñuu Savi': [23.7700, -99.1760],
  'Adelitas': [23.7270, -99.1880], 'San Marcos': [23.7610, -99.1550], 'Praderas de la Victoria': [23.7135, -99.1620],
  "Villa D'Este": [23.7140, -99.1630], 'Centro': [23.7369, -99.1411], 'Echeverría': [23.7530, -99.1720] };

const fechaDMY = d => d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear();
const claveFirebase = () => '-N' + Array.from({ length: 8 }, () => uno('abcdefghijkXYZ0123456789_')).join('');

/**
 * Un cliente con las trampas. `hoy` es el Date de la corrida. `conZonaNumero`
 * (Centro y Ajustes) y `conHueco` (Centro, v421) no gastan azar: no mueven
 * los demás casos.
 */
function clienteAlAzar(hoy, { conZonaNumero = false, conCoordenadas = 0.5, conHueco = false, conZonaNumeroTardia = false } = {}) {
  const c = {};
  if (!quizas(0.03)) c.nombre = quizas(0.03) ? 12345 : uno(NOMBRES);
  c.numCliente = '#01-01-08624-' + String(entero(1000000, 9999999));
  const ruta = quizas(0.2);
  if (ruta) {
    c.tipo = 'ruta';
    if (quizas(0.15)) c.liquidadoManual = true;
    if (quizas(0.3)) c.deudaTotal = entero(2000, 30000);
  } else {
    if (quizas(0.8)) c.tipo = '';
    const n = entero(10, 40);
    c.numeroPagos = quizas(0.15) ? String(n) : n;
    const p = entero(0, n + (quizas(0.1) ? 2 : -1));
    if (!quizas(0.1)) c.pagosRealizados = quizas(0.15) ? String(Math.max(0, p)) : Math.max(0, p);
    const q = uno([150, 250, 304, 400, 500, 750, 1250, 304.5, 199.99]);
    if (!quizas(0.05)) c.cuotaSemanal = quizas(0.15) ? String(q) : q;
    if (!quizas(0.05)) {
      const ini = new Date(hoy.getTime() - entero(1, 30) * 7 * 864e5 - entero(0, 6) * 864e5);
      c.fechaInicio = ini.getFullYear() + '-' + String(ini.getMonth() + 1).padStart(2, '0') + '-' + String(ini.getDate()).padStart(2, '0');
    }
  }
  // El día de pago: casi siempre el de hoy, para que haya jornada.
  const r = azar();
  if (r < 0.62) c.diaPago = DIAS[hoy.getDay()];
  else if (r < 0.92) c.diaPago = uno(DIAS);
  else if (r < 0.96) c.diaPago = 'lunes';
  // ausente el resto
  if (quizas(0.7)) {
    const h = [];
    for (let i = entero(0, 4); i > 0; i--) {
      const d = new Date(hoy.getTime() - entero(1, 60) * 864e5);
      h.push({ fecha: fechaDMY(d), monto: uno([304, 500, 250]) });
    }
    if (quizas(0.18)) h.push({ fecha: fechaDMY(hoy), monto: 304 });
    if (quizas(0.05)) h.push({ fecha: fechaDMY(hoy).replace(/^(\d)\//, '0$1/') });   // con cero: NO es hoy
    c.historialPagos = quizas(0.2) ? Object.fromEntries(h.map((x, i) => [String(i * 2), x])) : h;
    // v421: un pago borrado a la mitad (un hueco: null al viajar como JSON), sin gastar azar.
    if (conHueco && Array.isArray(c.historialPagos) && c.historialPagos.length >= 2 && /[37]$/.test(c.numCliente) && c.diaPago === DIAS[hoy.getDay()])
      c.historialPagos = [c.historialPagos[0], null, ...c.historialPagos.slice(1)];
  }
  const z = azar();
  if (z < 0.78) c.zona = uno(COLONIAS);
  else if (z < 0.86) c.zona = '';
  else if (z < 0.9 && conZonaNumero) c.zona = 5;
  else if (z < 0.93) c.zona = ' ' + uno(COLONIAS) + ' ';
  // ausente el resto
  const t = azar();
  if (t < 0.6) c.telefono = '834' + entero(1000000, 9999999);
  else if (t < 0.7) c.telefono = '834-' + entero(100, 999) + '-' + entero(1000, 9999);
  else if (t < 0.76) c.telefono = 8340000000 + entero(1, 999999);
  else if (t < 0.8) c.telefono = '';
  if (quizas(conCoordenadas) && typeof c.zona === 'string' && CENTROS[c.zona.trim()]) {
    const [la, ln] = CENTROS[c.zona.trim()];
    const dLa = (azar() - 0.5) * 0.006, dLn = (azar() - 0.5) * 0.006;
    if (quizas(0.08)) { c.domLat = 0; c.domLng = 0; }
    else if (quizas(0.1)) { c.domLat = String(la + dLa); c.domLng = String(ln + dLn); }
    else { c.domLat = la + dLa; c.domLng = ln + dLn; }
  }
  if (quizas(0.08)) c.diasAtraso = entero(1, 90);
  // v421 (Ajustes): la zona numérica se pone AL FINAL para no mover el azar de las coordenadas.
  if (conZonaNumeroTardia && z >= 0.86 && z < 0.93) c.zona = 5;
  return c;
}

/** nameCompare de firebase-database: enteros de 32 bits primero, por valor; luego el texto. */
function compararFirebase(a, b) {
  const ent = k => (/^-?\d{1,10}$/.test(k) && Number(k) >= -2147483648 && Number(k) <= 2147483647) ? Number(k) : null;
  if (a === b) return 0;
  const x = ent(a), y = ent(b);
  if (x !== null && y !== null) return x === y ? a.length - b.length : x - y;
  if (x !== null) return -1;
  if (y !== null) return 1;
  return a < b ? -1 : 1;
}

/** La cartera como la deja snap.val() del SDK Web: claves en el orden de Firebase. */
function carteraAlAzar(n, hoy, opciones) {
  const pares = [];
  const usadas = new Set();
  for (let i = 0; i < n; i++) {
    let k = quizas(0.08) ? uno(['7', '12', '0', '3', '105']) : claveFirebase();
    while (usadas.has(k)) k = claveFirebase();
    usadas.add(k);
    pares.push([k, clienteAlAzar(hoy, opciones)]);
  }
  return pares.sort((a, b) => compararFirebase(a[0], b[0]));
}

// ════════════════════════════════════════════════════════════════════
// EL CONTEXTO DE JS: un V8 aparte con el reloj congelado
// ════════════════════════════════════════════════════════════════════
const HTML = leer('www/index.html');
const PIEZAS_HTML = [
  'function fmt(n)', 'function estadoCliente(c)', 'function pagoIdx(c)', 'function getHist(c)', 'function getList()',
];
function textoHtml(inicios) { return inicios.map(i => recortar(HTML, i)).join('\n'); }
function constHtml(nombre, abre) { return recortar(HTML, 'const ' + nombre + ' = ' + abre, abre) + ';'; }

function contexto(ahoraMs) {
  const g = vm.createContext({});
  g.window = g;
  g.console = { log() {}, warn() {}, error() {} };
  g.__AHORA = ahoraMs;
  vm.runInContext(`
    const __RealDate = Date;
    class __FakeDate extends __RealDate {
      constructor(...a) { if (a.length === 0) super(__AHORA); else super(...a); }
      static now() { return __AHORA; }
    }
    Date = __FakeDate;
    var __ls = {};
    var localStorage = {
      getItem(k) { return Object.prototype.hasOwnProperty.call(__ls, k) ? __ls[k] : null; },
      setItem(k, v) { __ls[k] = String(v); },
      removeItem(k) { delete __ls[k]; },
      key(i) { return Object.keys(__ls)[i] ?? null; },
      get length() { return Object.keys(__ls).length; },
    };
    window._traza = function(){};
  `, g);
  return g;
}

// ════════════════════════════════════════════════════════════════════
// 1. AGRUPAR ZONAS
// ════════════════════════════════════════════════════════════════════
async function cargarAgrupar(fuente) {
  const url = 'data:text/javascript;base64,' + Buffer.from(fuente).toString('base64');
  return await import(url);
}

async function casosAgrupar(mod, n) {
  sembrar(1001);
  const casos = [];
  const hoy = new Date(2026, 8, 28, 12, 0, 0);
  for (let i = 0; i < n; i++) {
    const cartera = carteraAlAzar(entero(3, 32), hoy, { conCoordenadas: 0.85 });
    const lista = cartera.map(([k, v]) => ({ ...v, _k: k }));
    const zonasVistas = [...new Set(lista.map(c => typeof c.zona === 'string' ? c.zona.trim() : '').filter(Boolean))];
    const excluidas = quizas(0.4) ? zonasVistas.filter(() => quizas(0.2)) : [];
    if (quizas(0.1)) excluidas.push('  ' + uno(COLONIAS).toUpperCase() + ' ');
    const p = mod.proponerGrupos(lista, { excluidas });
    const plan = mod.planDeAgrupar(lista, p.grupos);
    const recibo = { cambios: plan.cambios, zonasAltas: [], zonasBajas: [], fecha: '2026-09-28T18:00:00.000Z', aMedias: false };
    const deshacer = mod.planDeDesagrupar(recibo);
    casos.push({ cartera, excluidas, esperado: JSON.parse(JSON.stringify({ propuesta: p, plan, deshacer })) });
  }
  return casos;
}

// ════════════════════════════════════════════════════════════════════
// 2. CENTRO DE ENVÍO
// ════════════════════════════════════════════════════════════════════
/** centro-envio.js como script: sin imports y con la IA simulada. */
function centroComoScript(fuente) {
  let s = fuente.replace(/^import\s*\{[\s\S]*?\}\s*from\s*'[^']+';\s*$/gm, '');
  const firma = 'async function _smsGenerarUnoIA(c){';
  if (!s.includes(firma)) throw new Error('centro-envio.js ya no tiene ' + firma);
  s = s.replace(firma, firma + ' return window.__generarUno(c);');
  return s;
}

function cargarCentro(g, fuenteCentro) {
  g.__ETAPAS = JSON.parse(JSON.stringify(ETAPAS_IA));
  g.__TONOS = JSON.parse(JSON.stringify(TONOS_IA));
  g.__EXT = JSON.parse(JSON.stringify(EXTENSIONES_IA));
  vm.runInContext(`
    const ETAPAS_IA = __ETAPAS, TONOS_IA = __TONOS, EXTENSIONES_IA = __EXT;
    ${textoHtml(PIEZAS_HTML)}
    ${constHtml('VAR_CHIPS', '[')}
    window.fmt = fmt; window.getHist = getHist; window.getList = getList; window.estadoCliente = estadoCliente;
    window.VAR_CHIPS = VAR_CHIPS;
    var __sueños = [];
    window.setTimeout = function(f, ms){ __sueños.push(ms); f(); return 0; };
    window.clearTimeout = function(){};
  `, g);
  vm.runInContext(centroComoScript(fuenteCentro), g);
}

/** Lo que la pantalla mandaría en valoresJson con el esquema de ahora (y un cambio del gestor). */
function valoresDePantalla(campos, cambio) {
  const v = {};
  for (const c of campos) {
    if (c.tipo === 'casillas') v[c.clave] = c.items.filter(x => x.marcado).map(x => x.v);
    else if (c.tipo === 'opciones' || c.tipo === 'texto') v[c.clave] = c.valor;
    else if (c.tipo === 'mensajes') {
      v[c.clave] = Object.fromEntries(c.items.map(x => [x.v, x.texto]));
      v[c.clave + 'Enviados'] = c.items.filter(x => x.estado === 'enviado').map(x => x.v);
    }
  }
  if (cambio) cambio(v);
  return v;
}

const TEXTOS_IA = ['Buen día, le escribo por su pago de hoy.', '⛔ [REVISAR — cifra-no-autorizada] Le escribo por $1,250.',
  '⚠️ [CORTADO — revisar antes de enviar] Buen día, le', 'Hola, ¿cómo está? Paso hoy por su abono.', '  ⛔[REVISAR — x] texto'];
const MOTIVOS = ['Resource has been exhausted (e.g. check quota). 429', 'servidor: falló la red (network: UnknownHostException)',
  'Respuesta vacía.', 'el servidor contestó 502: Bad Gateway'];

/**
 * Elige qué toca el gestor, con el esquema que tiene delante. Con pesos:
 * mandar y generar son lo que más se hace en la jornada, y es donde están
 * las trampas (sin teléfono, la marca de revisar, WhatsApp que no abre).
 */
function elegirAccion(campos) {
  const opciones = [];
  const poner = (peso, o) => { for (let i = 0; i < peso; i++) opciones.push(o); };
  for (const c of campos) {
    if (c.tipo === 'boton') poner(c.clave === 'smsGenerar' ? 6 : c.clave === 'smsReiniciar' ? 1 : 2, { clave: c.clave, valor: '' });
    if (c.tipo === 'dato' && c.accion) poner(1, { clave: c.accion, valor: '' });
    if (c.tipo === 'opciones') for (const o of c.opciones) poner(1, { clave: c.accion, valor: o.v, cambio: v => { v[c.clave] = o.v; } });
    if (c.tipo === 'zonas') {
      const sub = c.opciones.filter(() => quizas(0.35)).map(o => o.v);
      poner(2, { clave: 'smsZonas', valor: JSON.stringify(sub) });
    }
    if (c.tipo === 'casillas' && c.items.length) {
      poner(1, { clave: 'smsQuien', valor: '', cambio: v => { v.clientes = c.items.filter(() => quizas(0.7)).map(x => x.v); } });
      poner(5, { clave: 'smsGenerar', valor: '', cambio: v => { v.clientes = c.items.filter(() => quizas(0.75)).map(x => x.v); } });
    }
    if (c.tipo === 'texto' && c.clave === 'plantilla') {
      poner(3, { clave: 'smsGenerar', valor: '', cambio: v => { v.plantilla = uno(['Hola {nombre}, tu pago de {cuota} es hoy ({diaPago}). Saldo {saldoPend}, {pagosHechos}/{numeroPagos} {gestor}', '   ', 'Pago $& de {nombre}', '']); } });
    }
    if (c.tipo === 'mensajes') for (const it of c.items) {
      poner(3, { clave: 'smsMarcar', valor: it.v, cambio: v => { v[c.clave + 'Enviados'] = [it.v]; } });
      poner(3, { clave: 'smsGuardar', valor: it.v, cambio: v => {
        v[c.clave][it.v] = uno(['Texto corregido a mano.', '', '⛔ [REVISAR — y] sigue mal', 'Otro texto, ya sin marca.']);
      } });
      for (const a of it.acciones || []) poner(a.clave === 'smsEnviar' ? 10 : 2, { clave: a.clave, valor: it.v });
    }
    if (c.tipo === 'relevo') poner(6, { clave: c.clave, valor: '' });
  }
  poner(1, { clave: 'smsInexistente', valor: '' });
  return uno(opciones);
}

function avanceInicial(cartera, hoy) {
  const r = azar();
  if (r < 0.3) return null;
  if (r < 0.34) return '{roto';
  const claves = cartera.map(([k]) => k).concat(['-Nfantasma1', '99']);
  const sel = claves.filter(() => quizas(0.5));
  const mensajes = {}, estado = {}, horas = {};
  for (const k of sel) {
    if (quizas(0.7)) { mensajes[k] = uno(TEXTOS_IA); estado[k] = 'pendiente'; }
    else if (quizas(0.4)) { mensajes[k] = ''; estado[k] = 'error'; }
  }
  const orden = sel.filter(k => mensajes[k]).sort(() => azar() - 0.5);
  const enviados = orden.filter(() => quizas(0.35));
  for (const k of enviados) horas[k] = String(entero(8, 20)).padStart(2, '0') + ':' + String(entero(0, 59)).padStart(2, '0');
  return JSON.stringify({
    seleccion: sel, mensajes, estado, enviados, orden, abiertoK: quizas(0.3) ? (uno(orden) || null) : null,
    etapa: uno(['visita', 'seguimiento', 'ultima', 'notificacion']), tono: uno(['formal', 'cercano', 'firme', 'empatico']),
    extension: 'normal', fuente: quizas(0.8) ? 'ia' : 'plantilla', horas,
    plantilla: quizas(0.5) ? 'Hola {nombre}, su cuota {cuota}.' : '',
  });
}

/** Un escenario: cartera, avance inicial y unos pasos, corridos en el centro-envio.js REAL. */
/**
 * `opciones.primera(campos)`: el primer toque (si no, al azar); `opciones.planPrimera`:
 * lo que contesta la IA en ese toque. Los usa el escenario fijo de «reabrir» (v421).
 */
async function correrEscenario(fuenteCentro, semilla, opciones = {}) {
  sembrar(semilla);
  const hoy = new Date(2026, 8, entero(27, 30) + 0, entero(8, 20), entero(0, 59), 0);
  const ahora = hoy.getTime();
  const cartera = carteraAlAzar(entero(2, 11), hoy, { conZonaNumero: true, conCoordenadas: 0, conHueco: true });
  const g = contexto(ahora);
  const DB = Object.fromEntries(cartera.map(([k, v]) => [k, JSON.parse(JSON.stringify(v))]));
  g.__DBJSON = JSON.stringify(cartera);
  vm.runInContext('var DB = Object.fromEntries(JSON.parse(__DBJSON)); window.DB = DB;', g);
  cargarCentro(g, fuenteCentro);
  const clave = 'smsProgreso_' + fechaDMY(hoy);
  const disco0 = avanceInicial(cartera, hoy);
  const disco = opciones.sinAvance ? null : disco0;   // v421: el escenario fijo de «reabrir» abre a ELEGIR
  if (disco != null) vm.runInContext(`localStorage.setItem(${JSON.stringify(clave)}, ${JSON.stringify(disco)})`, g);

  let log = [];
  let generaciones = [], wa = null;
  // El sabor del escenario: un día con la cuota de la IA agotada, o con
  // WhatsApp que no abre.
  const sabor = { cuota: quizas(0.25), waFalla: quizas(0.25) };
  g._ajRepintarPanel = (t, tono) => log.push(['repintar', String(t ?? ''), String(tono ?? '')]);
  g._ajAvisoRapido = (t, tono) => log.push(['rapido', String(t ?? ''), String(tono ?? '')]);
  // v421: quién recibió su mensaje DESPUÉS de reabrir el panel (tiene que quedar en el almacén de ahora).
  const reabiertos = [];
  g.__generarUno = async (c) => {
    const o = generaciones.shift() || { t: 'ok', texto: 'sobrante' };
    if (o.t === 'error') throw new Error(o.motivo);
    if (o.t === 'reabrir') { g._smsPrepararNativo(); reabiertos.push(Object.keys(g.DB).find(k => g.DB[k] === c)); }
    return o.texto;
  };
  g.Capacitor = { Plugins: { AjustesSheetPlugin: { abrirWhatsapp: () => wa == null ? Promise.resolve() : Promise.reject(new Error(wa)) } } };

  const vaciar = async () => { for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); };
  const leerCampos = () => JSON.parse(JSON.stringify(vm.runInContext('window._smsCamposNativos()', g)));
  const leerAvance = () => vm.runInContext(`localStorage.getItem(${JSON.stringify(clave)})`, g);

  vm.runInContext('window._smsPrepararNativo()', g);
  const campos0 = leerCampos();
  const pasos = [];
  const reabrir = { total: 0, llegaron: 0 };
  let campos = campos0;
  const nPasos = entero(4, 10);
  for (let i = 0; i < nPasos; i++) {
    const acc = (i === 0 && opciones.primera) ? opciones.primera(campos) : elegirAccion(campos);
    const v = valoresDePantalla(campos, acc.cambio);
    generaciones = [];
    const planGen = [];
    for (let j = entero(1, 12); j > 0; j--) {
      const r = azar();
      const o = r < (sabor.cuota ? 0.4 : 0.62) ? { t: 'ok', texto: uno(TEXTOS_IA) }
        : r < 0.9 ? { t: 'error', motivo: sabor.cuota ? MOTIVOS[0] : uno(MOTIVOS) }
        : r < 0.95 ? { t: 'reabrir', texto: 'Después de reabrir.' } : { t: 'ok', texto: '' };
      planGen.push(o);
    }
    if (i === 0 && opciones.planPrimera) planGen.splice(0, planGen.length, ...opciones.planPrimera);
    generaciones = planGen.slice();
    wa = quizas(sabor.waFalla ? 0.7 : 0.1) ? 'No hay ninguna app para abrir el enlace' : null;
    log = [];
    vm.runInContext('__sueños.length = 0', g);
    g.__accion = acc; g.__valores = JSON.stringify(v);
    vm.runInContext('window._smsAccionNativa(__accion.clave, __accion.valor, JSON.parse(__valores))', g);
    await vaciar();
    const sueños = JSON.parse(JSON.stringify(vm.runInContext('__sueños', g)));
    for (const k of reabiertos.splice(0)) {
      reabrir.total++;
      if (vm.runInContext(`_smsMensajes[${JSON.stringify(k)}]`, g) === 'Después de reabrir.') reabrir.llegaron++;
    }
    campos = leerCampos();
    pasos.push({ clave: acc.clave, valor: acc.valor, v, gen: acc.clave === 'smsGenerar' ? planGen : [], wa: acc.clave === 'smsEnviar' ? wa : null,
      log, avance: leerAvance(), dormidas: sueños, campos });
  }
  return { ahora, cartera, disco, campos0, pasos, reabrir };
}

/** Las opciones de etapa y tono llevan todo ETAPAS_IA en JS; Kotlin manda solo v y l (lo único que se pinta). */
function normalizarCampos(campos) {
  return campos.map(c => c.tipo === 'opciones' ? { ...c, opciones: c.opciones.map(o => ({ v: o.v, l: o.l })) } : c);
}

// ════════════════════════════════════════════════════════════════════
// 3. AJUSTES (index.html + zonas-grupos.js)
// ════════════════════════════════════════════════════════════════════
const PIEZAS_AJUSTES = [
  'function getPlantillasActivas()',
  'function _ajSubGestor()', 'function _ajSubSol()', 'function _ajSubZonas()', 'function _ajSubVersion()',
  'function _ajPermisosResumen()', 'function _ajPermisosDetalle()', 'function _ajSubEnvio()',
  'function _ajElementos()', 'function _msgHubElementos()',
  'function _zonasSinRegistrar()', 'function _zonasDuplicadas()', 'function _ajCamposZonas(v)', 'function _ajCamposGrupos()',
  'function _ajCamposGrupoRecibo(recibo)', 'function _ajCamposPlantillas(v)', 'function _ajCamposFirma(v)', 'function _ajCamposAvisos()',
  'function _ajCamposCuenta(v)',
  'async function _ajZonaAgregar(v)', 'async function _ajPlantillasGuardar(v)',
];
const MENSAJES_JS = leer('www/ia-mensajes.js');
const GESTORES = [...(HTML.match(/const GESTORES = \[([\s\S]*?)\n\];/) || [, ''])[1].matchAll(/id:\s*'([^']+)',\s*nombre:\s*'([^']*)'/g)].map(m => ({ id: m[1], nombre: m[2] }));
const LINEA_ZONAS = (HTML.match(/ZONAS = (Object\.values\(data\)[^;]*);/) || [])[1];
if (!LINEA_ZONAS) throw new Error('index.html ya no arma ZONAS con Object.values(data)…');

function cargarAjustes(g, fuenteHtml, fuenteGrupos, agrupar) {
  const piezas = PIEZAS_AJUSTES.map(i => recortar(fuenteHtml, i)).join('\n');
  const consts = ['DEFAULT_PLANTILLAS', '_AJ_TITULOS'].map(n => recortar(fuenteHtml, 'const ' + n + ' = {') + ';').join('\n') + '\n' +
    ['_AJ_VARIABLES', '_AJ_PLANTILLAS'].map(n => recortar(fuenteHtml, 'const ' + n + ' = [', '[') + ';').join('\n');
  const memoria = recortar(MENSAJES_JS, 'function diagnosticoHistorialIA(){') + '\n' +
    recortar(MENSAJES_JS, 'window.renderDiagnosticoHistorialIA = function(){') + ';';
  // v419: CONTACTO_IA_PREFIJO se mudó a ia-salida.js (ia-mensajes.js lo importa).
  const contactos = (MENSAJES_JS.match(/const CONTACTO_IA_PREFIJO\s*=\s*'[^']*';/) ||
    leer('www/ia-salida.js').match(/const CONTACTO_IA_PREFIJO\s*=\s*'[^']*';/) || [])[0];
  if (!contactos) throw new Error('ni ia-mensajes.js ni ia-salida.js definen CONTACTO_IA_PREFIJO');
  g.proponerGrupos = agrupar.proponerGrupos; g.planDeAgrupar = agrupar.planDeAgrupar; g.planDeDesagrupar = agrupar.planDeDesagrupar;
  g.__MAXD = HISTORIAL_IA_MAX_DIAS;
  vm.runInContext(`
    let ZONAS = [], PLANTILLAS = {}, __textoMemoria = '', __el = {textContent:''}, __build = '';
    var auth = { currentUser: null };
    const HISTORIAL_IA_MAX_DIAS = __MAXD;
    ${contactos}
    var __mem = {};
    const memoriaIA = { claves(){ return Object.keys(__mem); }, leer(k){ return Object.prototype.hasOwnProperty.call(__mem,k) ? __mem[k] : null; } };
    var document = { getElementById(id){ if(id==='ajustes-historial-diag') return __el; if(id==='ar-version-sub') return {textContent: __build}; return null; } };
    ${memoria}
    function _ajSubMemoria(){ window.renderDiagnosticoHistorialIA(); return (__el.textContent||'').trim(); }
    ${textoHtml(PIEZAS_HTML)}
    ${consts}
    ${piezas}
    window.getList = getList;
    var __decir = [];
    function _ajDecir(t, tono){ __decir.push([t||'', tono||'']); }
    function _ajActualizarPanel(){}
    var __escrito = [];
    var ZREF = 'zonas', PLREF = 'plantillasMensajes';
    function push(ref, valor){ __escrito.push(['push', ref, valor]); return Promise.resolve({key:'-Nnueva'}); }
    function update(ref, valor){ __escrito.push(['update', ref, JSON.parse(JSON.stringify(valor))]); return Promise.resolve(); }
  `, g);
  const grupos = fuenteGrupos.replace(/^import\s*\{[^}]*\}\s*from\s*'[^']+';\s*$/m, '');
  vm.runInContext(grupos, g);
}

async function casosAjustes(fuenteHtml, fuenteGrupos, agrupar, n) {
  sembrar(2002);
  const casos = [];
  for (let i = 0; i < n; i++) {
    const hoy = new Date(2026, 8, entero(27, 30), 12, 0, 0);
    const g = contexto(hoy.getTime());
    const cartera = carteraAlAzar(entero(0, 18), hoy, { conCoordenadas: quizas(0.5) ? 0.9 : 0.1, conZonaNumeroTardia: true });
    g.__DBJSON = JSON.stringify(cartera);
    vm.runInContext('var DB = Object.fromEntries(JSON.parse(__DBJSON)); window.DB = DB;', g);
    cargarAjustes(g, fuenteHtml, fuenteGrupos, agrupar);
    // El nodo de zonas como lo da Firebase: claves push, a veces repetidas o vacías.
    const nodo = {};
    const nZ = entero(0, 9);
    for (let j = 0; j < nZ; j++) nodo['-Z' + String(j).padStart(3, '0') + uno('abc')] = quizas(0.08) ? '' : (quizas(0.15) ? 'Centro' : uno(COLONIAS));
    const nodoZonas = quizas(0.1) ? null : nodo;
    const nodoPlantillas = quizas(0.3) ? null : Object.fromEntries(['bienvenida', 'recordatorio', 'vencido', 'gracias']
      .filter(() => quizas(0.5)).map(k => [k, quizas(0.1) ? '' : 'Mi texto de ' + k + ' {nombre}']));
    const prefs = {};
    if (quizas(0.6)) prefs.nombreGestor = uno(['Ángel Ubaldo', 'García', '']);
    if (quizas(0.5)) prefs.telGestor = '8343003381';
    if (quizas(0.4)) prefs.telControlaMx = '8342118881';
    for (const a of ['manana', 'noche', 'compromisos']) if (quizas(0.5)) prefs['aviso:' + a] = uno(['1', '0']);
    if (quizas(0.5)) prefs.modoSol = uno(['1', '0']);
    const excluidas = quizas(0.3) ? JSON.stringify([uno(COLONIAS), 'Otra']) : (quizas(0.1) ? '{roto' : null);
    const recibo = quizas(0.25) ? JSON.stringify({ cambios: [{ clave: 'a', de: 'X', a: 'Y' }, { clave: 'b', de: 'X', a: 'Y' }], aMedias: quizas(0.5) }) : null;
    const memoria = {};
    for (let j = entero(0, 4); j > 0; j--) memoria['iaHistorial:' + j] = uno(['[{"r":"u"},{"r":"m"}]', '[]', 'null', '"abc"', '{"x":1}', 'no-json']);
    for (let j = entero(0, 3); j > 0; j--) memoria['iaContacto:' + j] = '{"n":' + j + '}';
    if (quizas(0.3)) memoria['iaPrevMsg:x'] = 'algo';
    const permisos = { camara: uno(['listo', 'concedido', 'negado', 'plugin-no-cargo', 'no-nativo', 'error']),
      ubicacion: uno(['listo', 'concedido', 'negado', 'plugin-no-cargo', 'no-nativo', 'error']) };
    const gestor = quizas(0.9) ? uno(GESTORES).id : 'desconocido';
    const build = uno(["build 29-sep-G · v419 · ajustes", '', '—', '  build x  ']);
    const avance = quizas(0.5) ? JSON.stringify({ orden: ['a', 'b', 'c'].slice(0, entero(0, 3)), enviados: ['a', 'c'].slice(0, entero(0, 2)) }) : (quizas(0.2) ? '{roto' : null);
    const pasosGrupos = [];
    if (quizas(0.6)) {
      pasosGrupos.push('calcular');
      for (let j = entero(0, 3); j > 0; j--) pasosGrupos.push(uno(['sacar', 'olvidar', 'cerrar', 'calcular']));
    }
    const vZonas = quizas(0.5) ? { nuevaZona: uno(['Nueva', '  centro ', '', 'Framboyanes']) } : null;
    const vPlantillas = quizas(0.5) ? { bienvenida: uno(['Otro {nombre}', '   ']), vencido: 'V' } : null;
    const vFirma = quizas(0.5) ? { nombreGestor: '  Beto  ', telGestor: '8341112233' } : null;
    const correo = uno([null, 'angel@controla.mx', '', 'garcia.cobros@gmail.com']);
    const vCuenta = quizas(0.5) ? { pwdActual: 'vieja1', pwdNueva: uno(['nueva12', '']), pwdRepetir: 'nueva12' } : null;

    g.__entrada = JSON.stringify({ nodoZonas, nodoPlantillas, prefs, excluidas, recibo, memoria, permisos, gestor, build, avance, GESTORES, correo });
    const salida = vm.runInContext(`(async () => {
      const E = JSON.parse(__entrada);
      const data = E.nodoZonas;
      if (data && typeof data === 'object') ZONAS = ${LINEA_ZONAS}; else ZONAS = [];
      PLANTILLAS = (E.nodoPlantillas && typeof E.nodoPlantillas==='object') ? E.nodoPlantillas : {};
      for (const k of Object.keys(E.prefs)) localStorage.setItem(k, E.prefs[k]);
      if (E.excluidas != null) localStorage.setItem('convau_grupos_excluidas_v1', E.excluidas);
      if (E.recibo != null) localStorage.setItem('convau_grupos_recibo_v1', E.recibo);
      if (E.avance != null) localStorage.setItem('smsProgreso_' + new Date().toLocaleDateString('es-MX'), E.avance);
      __mem = E.memoria; __build = E.build;
      window.__PERMISOS_ESTADO = E.permisos;
      window.GESTOR_ACTIVO = E.GESTORES.find(x => x.id === E.gestor) || null;
      window.cambiarAviso = function(){};
      auth.currentUser = E.correo == null ? null : { email: E.correo };
      window.avisoActivo = (k) => localStorage.getItem('aviso:' + k) === '1';
      const out = { elementos: _ajElementos(), hub: _msgHubElementos(), zonas: [] };
      out.zonas.push(_ajCamposZonas(${JSON.stringify(vZonas)}));
      for (const paso of ${JSON.stringify(pasosGrupos)}) {
        if (paso === 'calcular') window._grpCalcular();
        else if (paso === 'olvidar') window._grpOlvidarExclusiones();
        else if (paso === 'cerrar') window._grpCerrar();
        else if (paso === 'sacar') {
          const st = window._grpEstado();
          const abs = st.propuesta ? [].concat(...st.propuesta.grupos.map(x => x.absorbe)) : [];
          window._grpExcluir(abs.length ? abs[0] : '  ');
        }
        out.zonas.push(_ajCamposZonas(null));
      }
      out.plantillas = _ajCamposPlantillas(${JSON.stringify(vPlantillas)});
      out.firma = _ajCamposFirma(${JSON.stringify(vFirma)});
      out.avisos = _ajCamposAvisos();
      out.cuenta = _ajCamposCuenta(${JSON.stringify(vCuenta)});
      __decir.length = 0; __escrito.length = 0;
      await _ajZonaAgregar(${JSON.stringify(vZonas)});
      out.zonaAgregar = { decir: __decir.slice(), escrito: __escrito.slice() };
      __decir.length = 0; __escrito.length = 0;
      await _ajPlantillasGuardar(${JSON.stringify(vPlantillas)});
      out.plantillasGuardar = { decir: __decir.slice(), escrito: __escrito.slice() };
      out.excluidasFinal = localStorage.getItem('convau_grupos_excluidas_v1');
      return JSON.stringify(out);
    })()`, g);
    const esperado = JSON.parse(await salida);
    casos.push({ cartera, nodoZonas, nodoPlantillas, prefs, excluidas, recibo, memoria, permisos, gestor, build, avance,
      pasosGrupos, vZonas, vPlantillas, vFirma, correo, vCuenta, esperado });
  }
  return casos;
}

// ════════════════════════════════════════════════════════════════════
// ESCRIBIR LAS PRUEBAS
// ════════════════════════════════════════════════════════════════════
/**
 * Una cadena de Kotlin. Los caracteres visibles van tal cual (el fuente es
 * UTF-8); se escapan los invisibles o raros: controles, espacios que no se
 * ven, separadores de línea de Unicode y surrogados sueltos.
 */
function ktCadena(s) {
  let o = '"';
  const esc = c => '\\u' + c.toString(16).toUpperCase().padStart(4, '0');
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 0x22) o += '\\"'; else if (c === 0x5C) o += '\\\\'; else if (c === 0x24) o += '\\$';
    else if (c >= 0x20 && c < 0x7F) o += s[i];
    else if (c < 0x20 || (c >= 0x7F && c <= 0xA0) || c === 0xAD || (c >= 0x2000 && c <= 0x200F) || c === 0x2028 || c === 0x2029 ||
             c === 0x202F || c === 0x205F || c === 0x3000 || c === 0xFEFF || c === 0x1680) o += esc(c);
    else if (c >= 0xD800 && c <= 0xDBFF) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xDC00 && d <= 0xDFFF) { o += s[i] + s[i + 1]; i++; } else o += esc(c);
    } else if (c >= 0xDC00 && c <= 0xDFFF) o += esc(c);
    else o += s[i];
  }
  return o + '"';
}
/** Un JSON largo en trozos: ninguna constante pasa de lo que admite la JVM. */
function ktJson(obj, sangria) {
  const t = JSON.stringify(obj);
  const trozos = [];
  for (let i = 0; i < t.length; i += 6000) trozos.push(t.slice(i, i + 6000));
  return 'listOf(\n' + trozos.map(x => sangria + '    ' + ktCadena(x)).join(',\n') + '\n' + sangria + ').joinToString("")';
}

const CABECERA = (nombre, que, como) => `package mx.controla.convau

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * ${nombre} — ${que} (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-ajustes.mjs --junit-kotlin
 *
 * ${como}
 * Los esperados son JSON que salió de EJECUTAR ese JS con datos al azar
 * (semilla fija) con las trampas de la cartera real. La zona horaria va
 * fija en Monterrey, la misma con la que corrió el JS.
 *
 * Si falla, el mensaje dice la ruta de la primera diferencia (EspejoArbol).
 */
`;

const ZONA_FIJA = `    private var zonaAntes: TimeZone? = null

    @Before
    fun fijarZona() {
        zonaAntes = TimeZone.getDefault()
        TimeZone.setDefault(TimeZone.getTimeZone("America/Monterrey"))
    }

    @After
    fun devolverZona() {
        zonaAntes?.let { TimeZone.setDefault(it) }
    }

    @Suppress("UNCHECKED_CAST")
    private fun json(t: String): Map<String, Any?> = JsonPuro.leer(t) as Map<String, Any?>

    @Suppress("UNCHECKED_CAST")
    private fun crudos(x: Any?): List<Pair<String, Map<String, Any?>>> =
        (x as List<Any?>).map { p -> val l = p as List<Any?>; (l[0] as String) to (l[1] as Map<String, Any?>) }

    private fun igual(que: String, esperado: Any?, obtenido: Any?) {
        val d = EspejoArbol.primeraDiferencia(esperado, obtenido)
        assertNull(que + ": " + d, d)
    }
`;

function junitAgrupar(casos) {
  const L = [CABECERA('AgruparZonasTest', 'agrupar colonias, igual que agrupar-zonas.js',
    'Los esperados salen de www/agrupar-zonas.js (proponerGrupos, planDeAgrupar y\n * planDeDesagrupar) importado tal cual.')];
  L.push('class AgruparZonasTest {\n');
  L.push(ZONA_FIJA);
  casos.forEach((c, i) => {
    L.push(`    @Test
    fun caso${String(i).padStart(2, '0')}() {
        val e = json(${ktJson({ cartera: c.cartera, excluidas: c.excluidas, esperado: c.esperado }, '        ')})
        val cartera = CarteraContrato.enOrdenDeJs(crudos(e["cartera"])).map { AgruparZonas.Cli(it.first, it.second) }
        @Suppress("UNCHECKED_CAST") val esperado = e["esperado"] as Map<String, Any?>
        val p = AgruparZonas.proponerGrupos(cartera, e["excluidas"] as List<Any?>)
        igual("propuesta", esperado["propuesta"], AgruparZonas.aArbol(p))
        val plan = AgruparZonas.planDeAgrupar(cartera, p.grupos)
        igual("plan", esperado["plan"], AgruparZonas.aArbol(plan))
        val recibo = mapOf("cambios" to plan.cambios.map { AgruparZonas.aArbol(it) })
        igual("deshacer", esperado["deshacer"], AgruparZonas.aArbol(AgruparZonas.planDeDesagrupar(recibo)))
    }
`);
  });
  L.push(`    @Test
    fun metrosYRedondeoComoV8() {
        assertEquals(0.0, AgruparZonas.metros(23.75, -99.17, 23.75, -99.17), 0.0)
        assertEquals(2L, AgruparZonas.redondearJs(1.5))
        assertEquals(-1L, AgruparZonas.redondearJs(-1.5))
        assertEquals(0L, AgruparZonas.redondearJs(0.49999999999999994))
        assertEquals("alvaro obregon", AgruparZonas.clave("  Álvaro OBREGÓN "))
    }
}
`);
  return L.join('\n');
}

/**
 * v421: lo que guarda centro-envio.js recién cargado (sus variables de módulo
 * sin tocar). Tras «Cambiar de gestor» JS recargaba la página; sin WebView,
 * CentroEnvio.olvidar tiene que dejar el estado así.
 */
function avanceRecienCargado(fuenteCentro) {
  const g = contexto(new Date(2026, 8, 28, 12, 0, 0).getTime());
  vm.runInContext('var DB = {}; window.DB = DB;', g);
  cargarCentro(g, fuenteCentro);
  vm.runInContext('_smsGuardarProgreso()', g);
  return vm.runInContext(`localStorage.getItem('smsProgreso_' + new Date().toLocaleDateString('es-MX'))`, g);
}

function junitCentro(escenarios, recienCargado) {
  const L = [CABECERA('CentroEnvioTest', 'el Centro de envío, igual que centro-envio.js',
    'Los esperados salen de correr www/centro-envio.js ENTERO (sin sus imports: la IA,\n * WhatsApp y el reloj simulados) con las funciones de index.html que usa\n * (estadoCliente, pagoIdx, getHist, getList, fmt, VAR_CHIPS) recortadas del archivo.\n * Cada escenario abre el panel (_smsPrepararNativo) y toca botones al azar;\n * tras cada toque se compara lo que se GUARDÓ en smsProgreso_<fecha> (byte por\n * byte), las franjas que salieron, las esperas por cuota y el esquema del panel.')];
  L.push('class CentroEnvioTest {\n');
  L.push(ZONA_FIJA);
  L.push(`    /** El mundo de mentiras: graba lo que el Centro de envío hace fuera. */
    private class Grabadora(val d: CentroEnvio.Datos, var disco: String?, val ahora: Long) : CentroEnvio.Mundo {
        val log = ArrayList<List<String>>()
        val dormidas = ArrayList<Long>()
        var generaciones: MutableList<Map<String, Any?>> = ArrayList()
        var whatsapp: String? = null
        lateinit var st: CentroEnvio.Estado
        override fun datos() = d
        override fun guardar(st: CentroEnvio.Estado) { disco = CentroEnvio.avanceJson(st) }
        override fun repintar(texto: String, tono: String) { log.add(listOf("repintar", texto, tono)) }
        override fun avisoRapido(texto: String, tono: String) { log.add(listOf("rapido", texto, tono)) }
        override fun lanzarTanda(t: CentroEnvio.Arranque.Tanda) { CentroEnvio.correrTanda(st, t, this) }
        override fun generarIA(k: String, c: Map<String, Any?>): String {
            val o = if (generaciones.isEmpty()) mapOf("t" to "ok", "texto" to "sobrante") else generaciones.removeAt(0)
            return when (o["t"]) {
                "error" -> throw RuntimeException(o["motivo"] as String)
                "reabrir" -> { CentroEnvio.preparar(st, disco); o["texto"] as String }
                else -> o["texto"] as String
            }
        }
        override fun dormir(ms: Long) { dormidas.add(ms) }
        override fun abrirWhatsapp(telefono: String, texto: String): String? = whatsapp
        override fun ahora() = ahora
    }

    @Suppress("UNCHECKED_CAST")
    private fun escenario(t: String) {
        val e = json(t)
        val ahora = (e["ahora"] as Number).toLong()
        val datos = CentroEnvio.Datos(crudos(e["cartera"]), ahora)
        val m = Grabadora(datos, e["disco"] as String?, ahora)
        val st = CentroEnvio.Estado()
        m.st = st
        CentroEnvio.preparar(st, m.disco)
        var esquema: Any? = e["campos0"]
        var guardado: String? = e["disco"] as String?
        igual("al abrir", esquema, CentroEnvio.campos(st, datos))
        for ((i, p0) in (e["pasos"] as List<Any?>).withIndex()) {
            val p = p0 as Map<String, Any?>
            val que = "paso " + i + " (" + p["clave"] + ")"
            m.log.clear(); m.dormidas.clear()
            m.generaciones = (p["gen"] as List<Map<String, Any?>>).toMutableList()
            m.whatsapp = p["wa"] as String?
            synchronized(st) {
                CentroEnvio.ejecutarAccion(st, p["clave"] as String, p["valor"] as String, p["v"] as Map<String, Any?>, m)
            }
            igual("$que · franjas", p["log"], m.log)
            if (p["avance"] != "=") guardado = if (p["avance"] == null) null else JsonPuro.escribir(p["avance"])
            assertEquals("$que · lo guardado", guardado, m.disco)
            igual("$que · esperas por cuota", p["dormidas"], m.dormidas)
            if (p["campos"] != "=") esquema = p["campos"]
            igual("$que · esquema", esquema, CentroEnvio.campos(st, datos))
        }
    }
`);
  escenarios.forEach((esc, i) => {
    L.push(`    @Test
    fun escenario${String(i).padStart(2, '0')}() = escenario(${ktJson(esc, '        ')})
`);
  });
  // Las piezas sueltas, con lo que dice V8 (no escritas a mano).
  const reemplazos = [['a {n} b', '{n}', 'Juan $$& '], ['a {n} b {n}', '{n}', "<$`|$'|$&|$1|$0|$>"], ['x{n}y', '{m}', 'z'],
    ['{nombre}{nombre}', '{nombre}', '$$$'], ['sin', '{n}', '$&']];
  L.push('    @Test\n    fun reemplazosConLosDolaresDeJs() {');
  for (const [t, pat, rep] of reemplazos) {
    const re = new RegExp(pat.replace(/[{}]/g, m => '\\' + m), 'g');
    L.push(`        assertEquals(${ktCadena(t.replace(re, rep))}, CentroEnvio.reemplazarJs(${ktCadena(t)}, ${ktCadena(pat)}, ${ktCadena(rep)}))`);
  }
  L.push('    }\n');
  const MARCA = /^\s*(⛔\s*\[REVISAR|⚠️\s*\[CORTADO)/;
  const textos = ['  ⛔ [REVISAR — x] hola', '⚠️\u00A0[CORTADO — y]', 'Hola ⛔ [REVISAR', '\u2028⛔[REVISAR', '⚠ [CORTADO', '⛔  [revisar', '\uFEFF⚠️ [CORTADO'];
  L.push('    @Test\n    fun marcaDeRevisarComoLaRegexDeJs() {');
  for (const t of textos) L.push(`        assertEquals(${MARCA.test(t)}, CentroEnvio.marcadoParaRevisar(${ktCadena(t)}))`);
  L.push('    }\n');
  L.push(`    /** v421: «Cambiar de gestor» sin WebView: olvidar() deja el estado como centro-envio.js recién cargado (JS recargaba la página). */
    @Test
    fun olvidarEsComoRecargar() {
        val st = CentroEnvio.Estado()
        st.seleccion.add("-Nvieja"); st.mensajes["-Nvieja"] = "Hola"; st.estado["-Nvieja"] = "pendiente"; st.enviados.add("-Nvieja")
        st.orden = mutableListOf("-Nvieja"); st.abiertoK = "-Nvieja"; st.horas["-Nvieja"] = "10:00"; st.plantilla = "Hola {nombre}"
        st.fuente = "plantilla"; st.etapa = "ultima"; st.tono = "firme"; st.extension = "larga"; st.etapaPanel = "mandando"
        st.filtroZonas = listOf("Centro"); st.generando = true; st.quienAbierto = true
        val tanda = st.tandaId
        CentroEnvio.olvidar(st)
        assertEquals(${ktCadena(recienCargado)}, CentroEnvio.avanceJson(st))
        assertTrue(st.tandaId > tanda)
        assertEquals(false, st.generando)
        assertEquals("eligiendo", st.etapaPanel)
        assertTrue(st.filtroZonas.isEmpty() && !st.quienAbierto)
    }
}
`);
  return L.join('\n');
}

function junitAjustes(casos) {
  const L = [CABECERA('AjustesContratoTest', 'la lista de Ajustes y sus paneles, igual que index.html',
    'Los esperados salen de las funciones REALES de «AJUSTES NATIVA» de www/index.html\n * (_ajElementos, _msgHubElementos, _ajCamposZonas, _ajCamposGrupos, _ajCamposPlantillas,\n * _ajCamposFirma, _ajCamposAvisos, _ajZonaAgregar, _ajPlantillasGuardar), recortadas del\n * archivo, con www/zonas-grupos.js entero para agrupar y la memoria de ia-mensajes.js.')];
  L.push('class AjustesContratoTest {\n');
  L.push(ZONA_FIJA);
  L.push(`    @Suppress("UNCHECKED_CAST")
    private fun caso(t: String) {
        val e = json(t)
        val esperado = e["esperado"] as Map<String, Any?>
        val prefs = e["prefs"] as Map<String, Any?>
        val pref = { k: String -> prefs[k] as String? }
        val zonas = AjustesContrato.zonasDelNodo(e["nodoZonas"])
        val permisos = e["permisos"] as Map<String, Any?>
        val cam = permisos["camara"] as String
        val ubi = permisos["ubicacion"] as String
        val memoria = (e["memoria"] as Map<String, Any?>).mapValues { it.value as String }
        igual("lista de Ajustes", esperado["elementos"], AjustesContrato.elementosAjustes(
            AjustesContrato.subZonas(zonas.size), AjustesContrato.permisosResumen(cam, ubi), pref("modoSol") == "1",
            AjustesContrato.subMemoria(AjustesContrato.diagnosticoMemoria(memoria)),
            AjustesContrato.subGestor(AjustesContrato.NOMBRE_GESTOR[e["gestor"] as String]),
            AjustesContrato.subVersion(e["build"] as String?)))
        igual("lista de Mensajes", esperado["hub"],
            AjustesContrato.elementosMensajes(CentroEnvio.subtituloFila(e["avance"] as String?)))

        val cartera = CarteraContrato.enOrdenDeJs(crudos(e["cartera"])).map { AgruparZonas.Cli(it.first, it.second) }
        var excluidas = AjustesContrato.excluidasDe(e["excluidas"] as String?)
        var guardadas = e["excluidas"] as String?
        val recibo = AjustesContrato.reciboDe(e["recibo"] as String?)
        var calc: AjustesContrato.Calculada? = null
        val paneles = esperado["zonas"] as List<Any?>
        igual("zonas", paneles[0], AjustesContrato.camposZonas(zonas, cartera, AjustesContrato.grupos(calc, excluidas, recibo),
            e["vZonas"] as Map<String, Any?>?))
        for ((i, paso) in (e["pasosGrupos"] as List<Any?>).withIndex()) {
            when (paso) {
                "calcular" -> calc = AjustesContrato.calcularGrupos(cartera, excluidas)
                "olvidar" -> {
                    excluidas = emptyList()
                    guardadas = JsonPuro.escribir(excluidas)
                    calc = AjustesContrato.calcularGrupos(cartera, excluidas)
                }
                "cerrar" -> calc = null
                "sacar" -> {
                    val abs = calc?.propuesta?.grupos?.flatMap { it.absorbe } ?: emptyList()
                    val x = AjustesContrato.conExcluida(excluidas, if (abs.isNotEmpty()) abs[0] else "  ")
                    excluidas = x.lista
                    if (x.guardar) guardadas = JsonPuro.escribir(excluidas)
                    if (x.recalcular) calc = AjustesContrato.calcularGrupos(cartera, excluidas)
                }
            }
            igual("zonas tras " + paso + " (" + i + ")", paneles[i + 1],
                AjustesContrato.camposZonas(zonas, cartera, AjustesContrato.grupos(calc, excluidas, recibo), null))
        }
        assertEquals("exclusiones guardadas", esperado["excluidasFinal"], guardadas)

        igual("plantillas", esperado["plantillas"], AjustesContrato.camposPlantillas(e["nodoPlantillas"], e["vPlantillas"] as Map<String, Any?>?))
        igual("firma", esperado["firma"], AjustesContrato.camposFirma(pref, e["vFirma"] as Map<String, Any?>?))
        igual("avisos", esperado["avisos"], AjustesContrato.camposAvisos(true) { pref("aviso:" + it) == "1" })
        igual("mi cuenta", esperado["cuenta"], AjustesContrato.camposCuenta(e["correo"] as String?, e["vCuenta"] as Map<String, Any?>?))

        val za = esperado["zonaAgregar"] as Map<String, Any?>
        val (nombre, aviso) = AjustesContrato.validarZonaNueva(e["vZonas"] as Map<String, Any?>?, zonas)
        val decirZona = if (nombre != null) listOf(listOf(AjustesContrato.avisoZonaAgregada(nombre), "ok")) else listOf(listOf(aviso, "aviso"))
        igual("agregar zona · franja", za["decir"], decirZona)
        igual("agregar zona · escrito", za["escrito"], if (nombre != null) listOf(listOf("push", "zonas", nombre)) else emptyList<Any?>())

        val pg = esperado["plantillasGuardar"] as Map<String, Any?>
        val g = AjustesContrato.plantillasAGuardar(e["vPlantillas"] as Map<String, Any?>?)
        igual("guardar plantillas · franja", pg["decir"],
            listOf(if (g.nuevas != null) listOf(AjustesContrato.PLANTILLAS_GUARDADAS, "ok") else listOf(g.aviso, "aviso")))
        igual("guardar plantillas · escrito", pg["escrito"],
            if (g.nuevas != null) listOf(listOf("update", "plantillasMensajes", g.nuevas)) else emptyList<Any?>())
    }
`);
  casos.forEach((c, i) => {
    const { esperado, ...entrada } = c;
    L.push(`    @Test
    fun caso${String(i).padStart(2, '0')}() = caso(${ktJson({ ...entrada, esperado }, '        ')})
`);
  });
  L.push('}\n');
  return L.join('\n');
}

// ════════════════════════════════════════════════════════════════════
// GENERAR (con el JS de ahora o con uno mutado)
// ════════════════════════════════════════════════════════════════════
// --muchos N: N veces más casos (para buscar diferencias raras; no se guarda así).
const MUCHOS = ARGS.includes('--muchos') ? Number(ARGS[ARGS.indexOf('--muchos') + 1]) || 10 : 1;
const N_AGRUPAR = 12 * MUCHOS, N_CENTRO = 18 * MUCHOS, N_AJUSTES = 14 * MUCHOS;

async function generarTodo({ fuenteAgrupar, fuenteCentro, fuenteHtml, fuenteGrupos }) {
  const agrupar = await cargarAgrupar(fuenteAgrupar);
  const cAgrupar = await casosAgrupar(agrupar, N_AGRUPAR);
  const escenarios = [], reabrirTotal = { total: 0, llegaron: 0 };
  // v421: además de los de azar, uno fijo donde el panel se REABRE mientras la IA contesta el segundo mensaje.
  const REABRIR = {
    primera: campos => { const cas = campos.find(c => c.tipo === 'casillas'); return { clave: 'smsGenerar', valor: '', cambio: v => { v.clientes = cas ? cas.items.map(x => x.v) : []; } }; },
    planPrimera: [{ t: 'ok', texto: TEXTOS_IA[0] }, { t: 'reabrir', texto: 'Después de reabrir.' }, { t: 'ok', texto: TEXTOS_IA[3] }], sinAvance: true,
  };
  for (let i = 0; i <= N_CENTRO; i++) {
    const esc = i < N_CENTRO ? await correrEscenario(fuenteCentro, 5000 + i) : await correrEscenario(fuenteCentro, 7001, REABRIR);
    esc.campos0 = normalizarCampos(esc.campos0);
    // Un esquema igual al del paso anterior viaja como "=": la prueba
    // compara contra el anterior y el archivo no repite lo mismo.
    let previo = JSON.stringify(esc.campos0);
    let avancePrevio = esc.disco;
    for (const p of esc.pasos) {
      p.campos = normalizarCampos(p.campos);
      const t = JSON.stringify(p.campos);
      if (t === previo) p.campos = '=';
      previo = t;
      // Lo guardado viaja como objeto (JsonPuro.escribir lo vuelve a dar
      // byte por byte) o "=" si no cambió; sin guardar todavía, null.
      const a = p.avance;
      p.avance = a === avancePrevio ? '=' : (a == null ? null : JSON.parse(a));
      avancePrevio = a;
    }
    const { reabrir, ...paraKotlin } = esc;
    escenarios.push(paraKotlin);
    reabrirTotal.total += reabrir.total; reabrirTotal.llegaron += reabrir.llegaron;
  }
  const cAjustes = await casosAjustes(fuenteHtml, fuenteGrupos, agrupar, N_AJUSTES);
  return {
    agrupar: junitAgrupar(cAgrupar), centro: junitCentro(escenarios, avanceRecienCargado(fuenteCentro)), ajustes: junitAjustes(cAjustes),
    stats: { cAgrupar, escenarios, cAjustes, reabrir: reabrirTotal },
  };
}

const FUENTES = {
  fuenteAgrupar: leer('www/agrupar-zonas.js'),
  fuenteCentro: leer('www/centro-envio.js'),
  fuenteHtml: HTML,
  fuenteGrupos: leer('www/zonas-grupos.js'),
};

const gen = await generarTodo(FUENTES);

if (ARGS.includes('--junit-kotlin')) {
  for (const [k, f] of Object.entries(ARCH)) writeFileSync(join(DIR_TEST, f), gen[k]);
  console.log('Escritos: ' + Object.values(ARCH).join(', '));
  process.exit(0);
}

// ════════════════════════════════════════════════════════════════════
// LAS COMPROBACIONES
// ════════════════════════════════════════════════════════════════════
const hechos = [], fallos = [];
const comprueba = (que, ok, detalle) => { (ok ? hechos : fallos).push(que + (!ok && detalle ? '\n      ' + detalle : '')); };

// ── Cobertura: que los casos de verdad pasen por las trampas ─────────
{
  const e = gen.stats.escenarios;
  const pasos = e.flatMap(x => x.pasos);
  const claves = new Set(pasos.map(p => p.clave));
  const franjas = pasos.flatMap(p => p.log.map(l => l[1]));
  const cuenta = re => franjas.filter(t => re.test(t)).length;
  const mandando = pasos.filter(p => Array.isArray(p.campos) && p.campos.some(c => c.tipo === 'mensajes')).length;
  const resumen = pasos.filter(p => Array.isArray(p.campos) && p.campos.some(c => c.clave === 'smsCerrarResumen')).length;
  comprueba(`${e.length} escenarios del Centro de envío, ${pasos.length} toques: ${claves.size} acciones distintas, ` +
    `${cuenta(/mensajes listos/)} tandas, ${cuenta(/Generando/)} avisos de avance, ${cuenta(/Se abrió WhatsApp/)} WhatsApp abiertos, ` +
    `${cuenta(/No se pudo abrir WhatsApp/)} que no abrieron, ${cuenta(/no tiene teléfono/)} sin teléfono, ` +
    `${pasos.filter(p => p.dormidas.length).length} con espera por cuota, ${mandando} pasos mandando, ${resumen} en el resumen`,
    claves.size >= 14 && cuenta(/mensajes listos/) >= 8 && cuenta(/Se abrió WhatsApp/) >= 3 && cuenta(/No se pudo abrir WhatsApp/) >= 1 &&
    cuenta(/no tiene teléfono/) >= 1 && mandando >= 20 && pasos.some(p => p.dormidas.length) && resumen >= 1,
    'la cobertura bajó: cambia la semilla o el número de escenarios');
  const a = gen.stats.cAgrupar;
  const fundidos = a.filter(c => c.esperado.propuesta.grupos.some(g => g.absorbe.length)).length;
  comprueba(`${a.length} carteras para agrupar: ${fundidos} con colonias fundidas, ` +
    `${a.filter(c => c.esperado.propuesta.sinCoordenada.length).length} con colonias sin coordenada, ` +
    `${a.filter(c => c.excluidas.length).length} con exclusiones`, fundidos >= a.length / 2);
  const j = gen.stats.cAjustes;
  comprueba(`${j.length} casos de Ajustes: ${j.filter(c => c.esperado.zonas.length > 1).length} con agrupar en el panel, ` +
    `${j.filter(c => JSON.stringify(c.esperado.zonas).includes('zonasRecuperar')).length} con zonas sin registrar, ` +
    `${j.filter(c => JSON.stringify(c.esperado.zonas).includes('zonasDeduplicar')).length} con repetidas`,
    j.filter(c => c.esperado.zonas.length > 1).length >= 6);
  // v421: los datos rotos que hacían lanzar a JS ya van en los casos, y lo que llega tras reabrir el panel se queda.
  const conHueco = e.filter(x => x.cartera.some(([, c]) => Array.isArray(c.historialPagos) && c.historialPagos.includes(null))).length;
  const conZonaNum = j.filter(c => c.cartera.some(([, x]) => typeof x.zona === 'number')).length;
  const r = gen.stats.reabrir;
  comprueba(`v421 · ${conHueco} escenarios del Centro con un historial con huecos y ${conZonaNum} casos de Ajustes con una zona numérica (JS ya no lanza); ` +
    `${r.total} mensajes que llegaron con el panel reabierto: ${r.llegaron} quedaron en el almacén de ahora`,
    conHueco >= 3 && conZonaNum >= 3 && r.total >= 1 && r.llegaron === r.total, JSON.stringify({ conHueco, conZonaNum, r }));
}

// ── Los tres archivos del repo son lo que genera el JS de ahora ──────
for (const [k, f] of Object.entries(ARCH)) {
  const ruta = join(DIR_TEST, f);
  const enRepo = existsSync(ruta) ? readFileSync(ruta, 'utf8') : '';
  comprueba(`${f} es idéntico a lo que genera --junit-kotlin con el JS de ahora`, enRepo === gen[k],
    enRepo ? 'el JS cambió: regenerar con --junit-kotlin (y el Kotlin tiene que seguir pasando)' : 'no existe el archivo');
}

// ── Prueba negativa del lado JS: una mutación cambia los casos ──────
{
  const muta = (texto, de, a) => { if (!texto.includes(de)) throw new Error('la mutación ya no aplica: ' + de); return texto.replace(de, a); };
  const mutaciones = [
    ['el orden de la cola al revés (centro-envio.js)', { ...FUENTES, fuenteCentro: muta(FUENTES.fuenteCentro, 'cuota(b)-cuota(a)', 'cuota(a)-cuota(b)') }, 'centro'],
    ['la ruta sin quitar a los que ya cobraron hoy (centro-envio.js)', { ...FUENTES, fuenteCentro: muta(FUENTES.fuenteCentro, "estadoCliente(c)==='ruta'&&!cobradoHoy(c)", "estadoCliente(c)==='ruta'") }, 'centro'],
    ['el diámetro sin ×2 (agrupar-zonas.js)', { ...FUENTES, fuenteAgrupar: muta(FUENTES.fuenteAgrupar, 'radio * 2 > diametro', 'radio > diametro') }, 'agrupar'],
    ['un texto de la lista de Ajustes (index.html)', { ...FUENTES, fuenteHtml: muta(FUENTES.fuenteHtml, "'Elige qué recordatorios quieres recibir'", "'Elige tus recordatorios'") }, 'ajustes'],
  ];
  // v421: lo de antes de la v421, plantado en el JS real. Lanzar al generar también cuenta: los casos ya no salen.
  mutaciones.push(
    // v421 (integración): getHist de index.html también quita los huecos; la v420 los dejaba.
    // El contexto del Centro toma getHist del index.html real, así que la de la v420 se
    // planta en su única llamada de centro-envio.js.
    ['el historial con huecos sin saltar (lo de antes de la v421, centro-envio.js y getHist)', { ...FUENTES,
      fuenteCentro: muta(muta(FUENTES.fuenteCentro, 'hist.some(h=>h && h.fecha===fechaHoyStr)', 'hist.some(h=>h.fecha===fechaHoyStr)'),
        'window.getHist(c)', '(Array.isArray(c.historialPagos)?[...c.historialPagos]:Object.values(c.historialPagos||{}))') }, 'centro'],
    ['el mensaje escrito en el objeto de antes de reabrir (lo de antes de la v421, centro-envio.js)', { ...FUENTES, fuenteCentro: muta(FUENTES.fuenteCentro,
      "const texto = (_smsFuente === 'ia')\n        ? await _smsGenerarUnoIA(c)\n        : _smsAplicarPlantilla(plantilla, c);\n      _smsMensajes[k] = texto;",
      "_smsMensajes[k] = (_smsFuente === 'ia')\n        ? await _smsGenerarUnoIA(c)\n        : _smsAplicarPlantilla(plantilla, c);") }, 'centro'],
    ['la zona numérica sin String() (lo de antes de la v421, index.html)', { ...FUENTES, fuenteHtml: muta(FUENTES.fuenteHtml, "const z = String(c.zona||'').trim();", "const z = (c.zona||'').trim();") }, 'ajustes'],
  );
  for (const [que, fuentes, cual] of mutaciones) {
    let g2 = null, lanzo = '';
    try { g2 = await generarTodo(fuentes); } catch (e) { lanzo = String(e && e.message || e).slice(0, 120); }
    comprueba(`prueba negativa (JS): con ${que}, los casos generados cambian — el Kotlin de hoy no pasaría${lanzo ? ' (JS lanza: ' + lanzo + ')' : ''}`,
      g2 === null || g2[cual] !== gen[cual] || (cual === 'centro' && g2.stats.reabrir.llegaron !== gen.stats.reabrir.llegaron));
  }
}

// ── Los textos que dice Kotlin son los de JS ─────────────────────────
{
  const kt = ['native-plugins/ajustes/java/mx/controla/convau/AjustesNativos.kt', 'native-plugins/ajustes/java/mx/controla/convau/CentroEnvioNativo.kt',
    'native-plugins/nucleo/java/mx/controla/convau/AjustesContrato.kt', 'native-plugins/nucleo/java/mx/controla/convau/CentroEnvio.kt']
    .map(r => existsSync(join(RAIZ, r)) ? leer(r) : '').join('\n');
  const bloque = HTML.slice(HTML.indexOf('// AJUSTES NATIVA'), HTML.indexOf('// ── CARTERA NATIVA'));
  const literales = new Set();
  for (const m of (bloque + FUENTES.fuenteGrupos).matchAll(/(?:_ajDecir\(|mensaje:)\s*'([^'\\]{6,})'\s*[,)}]/g)) literales.add(m[1]);
  // Los que no aplican en Kotlin, cada uno con su motivo.
  const NO_APLICA = {
    'Contraseña cambiada. Úsala la próxima vez que entres.': 'el texto del resultado lo da LoginNativo.cambiarMiContrasena (AvisoCuenta)',
    'El módulo de agrupar no cargó.': 'en Kotlin agrupar es parte del APK, no un módulo que pueda no cargar',
    'Los avisos solo funcionan dentro del APK.': 'Kotlin siempre corre dentro del APK',
    'No hay conexión con Firebase.': 'en Kotlin el motivo concreto lo da FirebaseNativeBridge.escribir (sin sesión nativa…)',
  };
  const faltan = [...literales].filter(t => !kt.includes(t) && !NO_APLICA[t]);
  comprueba(`los ${literales.size} avisos literales de Ajustes y de agrupar (_ajDecir / mensaje:) están tal cual en el Kotlin ` +
    `(${Object.keys(NO_APLICA).length} no aplican, con motivo)`, faltan.length === 0, 'faltan: ' + faltan.join(' | '));
  const sobran = Object.keys(NO_APLICA).filter(t => !literales.has(t));
  comprueba('la lista de avisos que no aplican no guarda ninguno que JS ya no diga', sobran.length === 0, 'sobran: ' + sobran.join(' | '));
}

// ── El Kotlin de verdad: compilar, correr y plantar mutaciones ──────
function compilador() {
  const G = '/root/.gradle/caches/modules-2/files-2.1';
  const buscar = (grupo, art, version) => {
    const d = join(G, grupo, art, version);
    if (!existsSync(d)) return null;
    for (const h of readdirSync(d)) {
      const f = join(d, h, `${art}-${version}.jar`);
      if (existsSync(f)) return f;
    }
    return null;
  };
  const kc = buscar('org.jetbrains.kotlin', 'kotlin-compiler-embeddable', '2.1.20');
  const std = buscar('org.jetbrains.kotlin', 'kotlin-stdlib', '2.1.20');
  const extra = [buscar('org.jetbrains.kotlin', 'kotlin-script-runtime', '2.1.20'), buscar('org.jetbrains.kotlin', 'kotlin-reflect', '1.9.0'),
    buscar('org.jetbrains.kotlin', 'kotlin-daemon-embeddable', '2.1.20'), buscar('org.jetbrains.kotlinx', 'kotlinx-coroutines-core-jvm', '1.8.0'),
    buscar('org.jetbrains.intellij.deps', 'trove4j', '1.0.20200330'), buscar('org.jetbrains', 'annotations', '13.0')];
  const ju = buscar('junit', 'junit', '4.13.2'), hc = buscar('org.hamcrest', 'hamcrest-core', '1.3');
  const java = ['/usr/lib/jvm/java-17-openjdk-amd64/bin/java'].find(existsSync);
  if (!kc || !std || extra.some(x => !x) || !ju || !hc || !java) return null;
  return { kc, std, extra, ju, hc, java };
}

function correrKotlin(comp, nucleo, pruebas) {
  const out = mkdtempSync(join(tmpdir(), 'espejo-ajustes-'));
  try {
    const fuentes = readdirSync(nucleo).filter(f => f.endsWith('.kt')).map(f => join(nucleo, f));
    const r = spawnSync(comp.java, ['-Xmx2g', '-cp', [comp.kc, comp.std, ...comp.extra].join(':'),
      'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-reflect', '-jvm-target', '17', '-nowarn',
      '-classpath', [comp.std, comp.ju, comp.hc].join(':'), '-d', out, ...fuentes, ...pruebas], { encoding: 'utf8' });
    if (r.status !== 0) return { compila: false, detalle: (r.stderr || r.stdout).split('\n').filter(l => /error/.test(l)).slice(0, 5).join(' | ') };
    const t = spawnSync(comp.java, ['-cp', [out, comp.std, comp.ju, comp.hc].join(':'), 'org.junit.runner.JUnitCore',
      'mx.controla.convau.AgruparZonasTest', 'mx.controla.convau.CentroEnvioTest', 'mx.controla.convau.AjustesContratoTest'], { encoding: 'utf8' });
    const resumen = (t.stdout.match(/OK \(\d+ tests?\)|Tests run: \d+,\s+Failures: \d+/) || ['?'])[0];
    const primera = (t.stdout.match(/\n1\) [^\n]*\n[^\n]*/) || [''])[0].trim().slice(0, 400);
    return { compila: true, pasa: t.status === 0, resumen, primera };
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

if (!ARGS.includes('--sin-kotlin')) {
  const comp = compilador();
  if (!comp) {
    hechos.push('(sin compilador de Kotlin en la caché de Gradle: las pruebas corren en compilar-local.py / el CI)');
  } else {
    const nucleo = join(RAIZ, 'native-plugins', 'nucleo', 'java', 'mx', 'controla', 'convau');
    const pruebas = Object.values(ARCH).map(f => join(DIR_TEST, f));
    const r = correrKotlin(comp, nucleo, pruebas);
    comprueba(`el Kotlin de verdad compila y pasa las tres pruebas generadas: ${r.resumen || ''}`, r.compila && r.pasa,
      r.compila ? r.primera : 'no compila: ' + r.detalle);
    const plantas = [
      ['CentroEnvio.kt: el orden de la cola al revés', 'CentroEnvio.kt', 'val r = cuota(b) - cuota(a)', 'val r = cuota(a) - cuota(b)'],
      ['CentroEnvio.kt: el avance sin el orden de Object.keys', 'CentroEnvio.kt', 'o["mensajes"] = objetoJs(st.mensajes)', 'o["mensajes"] = st.mensajes'],
      ['CentroEnvio.kt: el mensaje que llega con el panel reabierto se pierde (lo de antes de la v421)', 'CentroEnvio.kt', '                        st.mensajes[k] = texto', '                        if (t.tanda == st.tandaId) st.mensajes[k] = texto'],
      ['CentroEnvio.kt: el hueco del historial se toma como cobro (no se salta)', 'CentroEnvio.kt', 'if (e is Map<*, *> && e["fecha"] == fecha) return true', 'if (e == null || (e is Map<*, *> && e["fecha"] == fecha)) return true'],
      ['CentroEnvio.kt: olvidar() sin soltar las horas de la cartera anterior (v421)', 'CentroEnvio.kt', '        st.horas.clear()\n        st.quienAbierto = false', '        st.quienAbierto = false'],
      ['AgruparZonas.kt: el diámetro sin ×2', 'AgruparZonas.kt', 'if (r * 2 > diametro) continue', 'if (r > diametro) continue'],
      ['AjustesContrato.kt: «Sin zonas» con otro texto', 'AjustesContrato.kt', '"Sin zonas configuradas"', '"Sin zonas"'],
    ];
    for (const [que, archivo, de, a] of plantas) {
      const tmp = mkdtempSync(join(tmpdir(), 'espejo-ajustes-mut-'));
      try {
        cpSync(nucleo, tmp, { recursive: true });
        const f = join(tmp, archivo);
        const txt = readFileSync(f, 'utf8');
        if (!txt.includes(de)) { comprueba(`prueba negativa (Kotlin): ${que}`, false, 'la mutación ya no aplica: ' + de); continue; }
        writeFileSync(f, txt.replace(de, a));
        const m = correrKotlin(comp, tmp, pruebas);
        comprueba(`prueba negativa (Kotlin): con ${que}, las pruebas generadas FALLAN (${m.resumen || 'no compila'})`, m.compila && !m.pasa);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    }
  }
}

console.log('\n  ── espejo de Ajustes y del Centro de envío (zona ' + TZ_JUNIT + ') ──\n');
for (const h of hechos) console.log('  ✓ ' + h);
for (const f of fallos) console.log('  ✗ ' + f);
console.log('\n════ comprobaciones: ' + (hechos.length + fallos.length) + ' · PROBLEMAS: ' + fallos.length + ' ════\n');
process.exit(fallos.length ? 1 : 0);
