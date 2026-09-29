#!/usr/bin/env node
/**
 * espejo-ruta-banco.mjs — la lista «Ruta de hoy» armada en Kotlin (v419)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * RutaBanco.kt arma del lado nativo la lista de la ruta del banco que
 * `_rutaListaAJson()` de www/index.html le manda a Hoy (rutaJson). Con el
 * WebView apagado no hay JS que la mande: la arma Kotlin. Kotlin no se
 * puede ejecutar aquí, así que este archivo:
 *
 *   1. TRANSCRIBE RutaBanco.kt (k_*), con los helpers de HoyContrato /
 *      CarteraContrato que usa (verdadero, texto, numeroJs, iniciales).
 *   2. EJECUTA `_rutaListaAJson` REAL —recortada de index.html con getList,
 *      fmt, _hoyIniciales y _hoyApellido, no copiadas— en un `vm`, y la pasa
 *      por JSON como el puente de Capacitor.
 *   3. Compara sobre miles de carteras al azar con las trampas: ordenRuta
 *      como texto, repetido, ausente o 0; pagoRequerido ausente, 0, negativo,
 *      texto o decimal; diasAtraso ausente o 0; zona vacía; nombre ausente;
 *      teléfono como número.
 *   4. Pruebas NEGATIVAS (mutaciones del port que tiene que cazar) y que
 *      RutaBancoTest.kt sea lo que genera --junit-kotlin.
 *
 * Uso:  node herramientas/espejo-ruta-banco.mjs
 *       node herramientas/espejo-ruta-banco.mjs --junit-kotlin   (RutaBancoTest.kt)
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const ARGS = process.argv.slice(2);
const RUTA_TEST = join(RAIZ, 'native-plugins', 'nucleo', 'test', 'mx', 'controla', 'convau', 'RutaBancoTest.kt');
const html = readFileSync(join(RAIZ, 'www', 'index.html'), 'utf8');
const kt = readFileSync(join(RAIZ, 'native-plugins', 'nucleo', 'java', 'mx', 'controla', 'convau', 'RutaBanco.kt'), 'utf8');

function recortar(inicio) {
  const i = html.indexOf(inicio);
  if (i < 0) throw new Error('no se encontró en index.html: ' + inicio);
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

// ── LADO JS: las funciones reales ────────────────────────────────────
const codigoJs = [
  'function fmt(', 'function getList(', 'function _hoyIniciales(', 'function _hoyApellido(',
  'function _rutaListaBoletoAJson(', 'function _rutaListaAJson(',
].map(recortar).join('\n');
const ctx = vm.createContext({ DB: {} });
vm.runInContext(codigoJs + '\nthis._lista = _rutaListaAJson;', ctx);
function listaJs(db) {
  ctx.DB = db;
  vm.runInContext('DB = this.DB;', ctx);
  return JSON.parse(JSON.stringify(ctx._lista()));
}

// ── LADO KOTLIN: RutaBanco.kt transcrito ────────────────────────────
const MUT = { ordenSinNumero: false, reqSinCero: false, sinCifraAlReves: false, diasSinGuarda: false };
const k_verdadero = v => v != null && v !== false && v !== 0 && v !== '' && !(typeof v === 'number' && isNaN(v));
function k_texto(v) {
  if (v == null) return 'null';
  if (Array.isArray(v)) return v.map(x => x == null ? '' : k_texto(x)).join(',');
  if (typeof v === 'object') return '[object Object]';
  return String(v);
}
function k_numeroJs(v) {
  if (v == null) return NaN;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return Number(v);
  if (Array.isArray(v)) return Number(k_texto(v));
  return NaN;
}
const k_oJs = (a, b) => k_verdadero(a) ? a : b;
const k_palabras = s => s.trim().split(/\s+/).filter(Boolean);
const k_iniciales = n => { const p = k_palabras(k_verdadero(n) ? k_texto(n) : ''); return p.length ? (p[0].slice(0, 1) + (p[1] ? p[1].slice(0, 1) : '')).toUpperCase() : ''; };
const k_apellido = n => { const p = k_palabras(k_verdadero(n) ? k_texto(n) : ''); return p.length ? p[0] : ''; };
let fmtReal = null;
function k_fmtJs(v) { const d = k_numeroJs(k_oJs(v, 0)); if (isNaN(d)) return '$NaN'; return fmtReal(d); }
function k_comparar(a, b) {
  const x = MUT.ordenSinNumero ? (String(a) < String(b) ? -1 : 1) : k_numeroJs(k_oJs(a, 0)) - k_numeroJs(k_oJs(b, 0));
  return (isNaN(x) || x === 0) ? 0 : (x < 0 ? -1 : 1);
}
function k_boleto(clave, c, orden) {
  const req = c.pagoRequerido;
  const hayReq = MUT.reqSinCero ? req != null : (req != null && k_numeroJs(req) > 0);
  const dias = c.diasAtraso;
  const partes = [k_oJs(c.zona, ''), (dias != null || MUT.diasSinGuarda) ? k_texto(dias) + ' días' : ''].filter(k_verdadero);
  return {
    clienteId: clave, numero: k_texto(orden), iniciales: k_iniciales(c.nombre),
    nombre: k_texto(orden) + ' · ' + k_texto(k_oJs(c.nombre, 'Sin nombre')), apellido: k_apellido(c.nombre),
    estado: 'ruta', estadoTexto: (hayReq !== MUT.sinCifraAlReves) ? '' : 'Sin cifra',
    montoTxt: hayReq ? k_fmtJs(req) : '', montoNum: hayReq ? req : 0,
    domicilio: k_oJs(c.domicilio, ''), telefono: k_oJs(c.telefono, ''),
    meta: partes.map(k_texto).join(' · '), puedeCobrar: false,
  };
}
function k_lista(pares) {
  return pares.filter(([, c]) => c.ordenRuta != null)
    .map((x, i) => [x, i]).sort((a, b) => k_comparar(a[0][1].ordenRuta, b[0][1].ordenRuta) || (a[1] - b[1]))
    .map(([[k, c]]) => k_boleto(k, c, c.ordenRuta));
}
{
  const c2 = vm.createContext({});
  vm.runInContext(recortar('function fmt(') + '\nthis.f = fmt;', c2);
  fmtReal = c2.f;
}

// ── Carteras al azar ─────────────────────────────────────────────────
let semilla = 419;
const azar = () => { semilla = (semilla * 1103515245 + 12345) & 0x7fffffff; return semilla / 0x7fffffff; };
const uno = a => a[Math.floor(azar() * a.length)];
const NOMBRES = ['Kenia Judith Ruvalcaba Hernández', 'RUVALCABA HERNANDEZ KENIA', 'Ana', '  María  López ', 'José Ñúñez', ''];
const ZONAS = ['Centro', 'FRACC LAS FLORES', '', 'Jaumave', 'Sin zona'];
function clienteAlAzar() {
  const c = {};
  if (azar() < 0.9) c.nombre = uno(NOMBRES);
  const r = azar();
  if (r < 0.55) c.ordenRuta = 1 + Math.floor(azar() * 40);
  else if (r < 0.62) c.ordenRuta = String(1 + Math.floor(azar() * 40));
  else if (r < 0.65) c.ordenRuta = 0;
  else if (r < 0.67) c.ordenRuta = '';
  const q = azar();
  if (q < 0.4) c.pagoRequerido = 50 * Math.floor(1 + azar() * 60);
  else if (q < 0.48) c.pagoRequerido = 0;
  else if (q < 0.52) c.pagoRequerido = -300;
  else if (q < 0.58) c.pagoRequerido = String(50 * Math.floor(1 + azar() * 60));
  else if (q < 0.62) c.pagoRequerido = 1234.5;
  else if (q < 0.64) c.pagoRequerido = 'sin dato';
  const d = azar();
  if (d < 0.5) c.diasAtraso = Math.floor(azar() * 120);
  else if (d < 0.55) c.diasAtraso = 0;
  else if (d < 0.58) c.diasAtraso = '15';
  if (azar() < 0.8) c.zona = uno(ZONAS);
  if (azar() < 0.6) c.domicilio = uno(['Calle 5 #12', '', 'Lat 23.73, Lng -99.14']);
  const t = azar();
  if (t < 0.5) c.telefono = '8341234567'; else if (t < 0.6) c.telefono = 8341234567;
  return c;
}
function carteraAlAzar(n) {
  const db = {};
  for (let i = 0; i < n; i++) db['0101' + String(10000 + i) + String(Math.floor(azar() * 1e7)).padStart(7, '0')] = clienteAlAzar();
  return db;
}
// JSON.stringify redondo = lo que entrega el puente; el lado nativo recibe
// del SDK de Android lo mismo (Long/Double/String/Boolean), sin undefined.
const paresDe = db => Object.entries(JSON.parse(JSON.stringify(db)));
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ── JUnit generado ───────────────────────────────────────────────────
function kLit(v, ind) {
  const sp = ' '.repeat(ind);
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return '"' + [...v].map(ch => { const c = ch.codePointAt(0); if (ch === '"' || ch === '\\' || ch === '$') return '\\' + ch; if (c < 32 || c > 126) return '\\u' + c.toString(16).toUpperCase().padStart(4, '0'); return ch; }).join('') + '"';
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return Number.isInteger(v) ? v + 'L' : String(v);
  if (Array.isArray(v)) return v.length ? 'listOf<Any?>(\n' + v.map(x => sp + '    ' + kLit(x, ind + 4)).join(',\n') + '\n' + sp + ')' : 'emptyList<Any?>()';
  const ks = Object.keys(v);
  return ks.length ? 'mapOf<String, Any?>(\n' + ks.map(k => sp + '    ' + kLit(k, 0) + ' to ' + kLit(v[k], ind + 4)).join(',\n') + '\n' + sp + ')' : 'emptyMap<String, Any?>()';
}
function kotlinDeLaPrueba() {
  const casos = [];
  semilla = 7;
  for (let i = 0; i < 6; i++) casos.push(carteraAlAzar(3 + i));
  casos.push({ '-A': { nombre: 'Ana López', ordenRuta: 2, pagoRequerido: 760, diasAtraso: 45, zona: 'Centro', telefono: 8341234567 },
               '-B': { nombre: 'Beto', ordenRuta: 1, zona: '' }, '-C': { nombre: 'Sin orden' } });
  const L = [];
  const p = s => L.push(s);
  p('package mx.controla.convau');
  p('');
  p('import org.junit.Assert.assertNull');
  p('import org.junit.Test');
  p('');
  p('/**');
  p(' * RutaBancoTest — la lista «Ruta de hoy» igual que JS (v419).');
  p(' *');
  p(' * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:');
  p(' *');
  p(' *     node herramientas/espejo-ruta-banco.mjs --junit-kotlin \\');
  p(' *         > native-plugins/nucleo/test/mx/controla/convau/RutaBancoTest.kt');
  p(' *');
  p(' * Los esperados salen de EJECUTAR _rutaListaAJson de www/index.html.');
  p(' */');
  p('class RutaBancoTest {');
  casos.forEach((db, i) => {
    const pares = paresDe(db);
    const esperado = listaJs(JSON.parse(JSON.stringify(db)));
    p('');
    p('    @Test');
    p('    fun caso' + (i + 1) + '() {');
    p('        val cartera: List<Pair<String, Map<String, Any?>>> = listOf(');
    p(pares.map(([k, c]) => '            ' + kLit(k, 0) + ' to ' + kLit(c, 12)).join(',\n'));
    p('        )');
    p('        val esperado: Any? = ' + kLit(esperado, 8));
    p('        assertNull(EspejoArbol.primeraDiferencia(esperado, RutaBanco.lista(cartera)))');
    p('    }');
  });
  p('}');
  return L.join('\n') + '\n';
}
if (ARGS.includes('--junit-kotlin')) { process.stdout.write(kotlinDeLaPrueba()); process.exit(0); }

// ── Las comprobaciones ───────────────────────────────────────────────
const hechos = [], fallos = [];
const comprueba = (que, ok, det) => (ok ? hechos : fallos).push(que + (!ok && det ? '\n      ' + det : ''));
function corrida(n) {
  let malos = 0, ej = '', filas = 0;
  for (let i = 0; i < n; i++) {
    const db = carteraAlAzar(1 + Math.floor(azar() * 25));
    const js = listaJs(JSON.parse(JSON.stringify(db)));
    const k = JSON.parse(JSON.stringify(k_lista(paresDe(db))));
    filas += js.length;
    if (!igual(js, k)) { malos++; if (!ej) ej = 'JS ' + JSON.stringify(js).slice(0, 400) + '\n      port ' + JSON.stringify(k).slice(0, 400); }
  }
  return { malos, ej, filas };
}
{
  semilla = 419;
  const { malos, ej, filas } = corrida(4000);
  comprueba(`4,000 carteras al azar (${filas} renglones de ruta): RutaBanco.lista da lo mismo que _rutaListaAJson`, malos === 0 && filas > 10000, ej);
}
for (const [m, que] of [['ordenSinNumero', 'el orden comparado como texto'], ['reqSinCero', 'pagoRequerido 0 contado como cifra'],
                        ['sinCifraAlReves', '«Sin cifra» al revés'], ['diasSinGuarda', 'días sin revisar ausencia']]) {
  MUT[m] = true; semilla = 11;
  const { malos } = corrida(600);
  MUT[m] = false;
  comprueba(`prueba negativa: con ${que}, ${malos} de 600 carteras difieren`, malos > 0);
}
{
  const gen = kotlinDeLaPrueba();
  const enRepo = existsSync(RUTA_TEST) ? readFileSync(RUTA_TEST, 'utf8') : '';
  comprueba('RutaBancoTest.kt es lo que genera --junit-kotlin', gen === enRepo, enRepo ? 'regenerar con --junit-kotlin' : 'no existe el archivo');
}
comprueba('RutaBanco.kt tiene los textos de JS («Sin cifra», «Sin nombre», « días», « · »)',
  ['"Sin cifra"', '"Sin nombre"', '" días"', '" · "'].every(t => kt.includes(t)) &&
  html.includes("'Sin cifra'") && html.includes("'Sin nombre'"));
console.log('\n  ── espejo de la ruta del banco ──');
for (const h of hechos) console.log('  ✓ ' + h);
for (const f of fallos) console.log('  ✗ ' + f);
console.log('\n════ comprobaciones: ' + (hechos.length + fallos.length) + ' · PROBLEMAS: ' + fallos.length + ' ════\n');
process.exit(fallos.length ? 1 : 0);
