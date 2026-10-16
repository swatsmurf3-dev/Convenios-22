#!/usr/bin/env node
/**
 * espejo-cobro-rapido.mjs — el botón «Cobrar» de Hoy resuelto en Kotlin (v418)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * CobroRapido.kt decide, con el cliente crudo de la cartera nativa, lo
 * mismo que `window.cobroRapido(k)` de www/index.html: si no hace nada,
 * si avisa «Ya liquidó todos sus pagos.», si Firebase rechazaría el
 * update («Error al guardar»), o qué escribe y qué aviso sale cuando
 * Firebase confirma («¡$X cobrado a Nombre!» / «¡$X cobrado!»). Kotlin no
 * se puede ejecutar aquí, así que este archivo:
 *
 *   1. TRANSCRIBE CobroRapido.decidir (y lo que usa de Escrituras.kt).
 *   2. EJECUTA el cobroRapido REAL —recortado de index.html, no copiado—
 *      en un `vm` con un Firebase simulado que rechaza lo mismo que el SDK
 *      Web (undefined, NaN, Infinity) y un servidor que confirma o rechaza,
 *      y se queda con lo que syncBadge y _aviso dijeron y con lo escrito.
 *   3. Los compara sobre miles de clientes al azar con las trampas (ruta
 *      sin cuota, cuota como texto, nombre que no es texto o que empieza
 *      con espacio, historial como objeto o con hueco, pagos como texto),
 *      en dos zonas horarias (Monterrey y UTC).
 *   4. Pruebas negativas y el cableado de CobroNativo.kt.
 *
 * v421 · LOS FALLOS DE JS QUE SE CORRIGIERON (y lo que ahora lo exige):
 *   · sin cuotaSemanal: undefined → Firebase rechazaba → «Error al guardar».
 *     Ahora el aviso SIN_CUOTA sin escribir; la negativa `cobraSinCuota`.
 *   · nombre que no es texto: se guardaba y decía «Error al guardar»; nombre
 *     con espacio al principio: «cobrado a !». Ahora se recorta y se usa su
 *     texto; la negativa `avisoComoAntes` y la corrida exige 0 «Error al
 *     guardar» con el cobro guardado.
 *
 * El formato del monto (fmt) ya lo comprueba espejo-hoy.mjs contra la ICU;
 * aquí se usa el fmt real para lo que no es NaN (lo nuevo es `Number(n||0)`).
 *
 * Uso:  node herramientas/espejo-cobro-rapido.mjs
 *       node herramientas/espejo-cobro-rapido.mjs --junit-kotlin   (CobroRapidoTest.kt)
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const ESTE = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(ESTE), '..');
const ARGS = process.argv.slice(2);
const RUTA_TEST = join(RAIZ, 'native-plugins', 'nucleo', 'test', 'mx', 'controla', 'convau', 'CobroRapidoTest.kt');
const ZONAS = ['America/Monterrey', 'UTC'];
if (!ARGS.includes('--zona')) {
  if (ARGS.includes('--junit-kotlin')) {
    const r = spawnSync(process.execPath, [ESTE, '--zona', ...ARGS], { env: { ...process.env, TZ: 'America/Monterrey' }, stdio: 'inherit' });
    process.exit(r.status ?? 1);
  }
  let fallos = 0, total = 0;
  console.log('\n  ── espejo del cobro rápido nativo ──');
  for (const z of ZONAS) {
    const r = spawnSync(process.execPath, [ESTE, '--zona'], { env: { ...process.env, TZ: z }, encoding: 'utf8' });
    let o; try { o = JSON.parse(r.stdout); } catch { o = { hechos: [], fallos: ['no corrió: ' + (r.stderr || r.stdout).slice(0, 800)] }; }
    console.log('\n  ' + z);
    for (const h of o.hechos) console.log('  ✓ ' + h);
    for (const f of o.fallos) console.log('  ✗ ' + f);
    total += o.hechos.length + o.fallos.length; fallos += o.fallos.length;
  }
  console.log('\n════ comprobaciones: ' + total + ' · PROBLEMAS: ' + fallos + ' ════\n');
  process.exit(fallos ? 1 : 0);
}

const html = readFileSync(join(RAIZ, 'www', 'index.html'), 'utf8');
const leerKt = r => readFileSync(join(RAIZ, 'native-plugins', r), 'utf8');
const REAL_DATE = Date;

function recortar(inicio) {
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

// ════════════════════════════════════════════════════════════════════
// LADO KOTLIN — CobroRapido.kt (y Escrituras.cobroRapido), transcritos
// ════════════════════════════════════════════════════════════════════
const MUT = { avisoComoAntes: false, avisoAntesDeCuota: false, cobraSinCuota: false, huecoComoAntes: false };
const k_verdadero = v => v != null && v !== false && v !== 0 && v !== '' && !(typeof v === 'number' && isNaN(v));
function k_textoJs(v) { if (v == null) return 'undefined'; if (Array.isArray(v)) return v.map(x => x == null ? '' : k_textoJs(x)).join(','); if (typeof v === 'object') return '[object Object]'; return String(v); }
const k_primitivo = v => (v != null && typeof v === 'object') ? k_textoJs(v) : v;
function k_aNumero(v) { if (v == null) return NaN; return Number(k_primitivo(v)); }   // Escrituras.aNumero (textoANumero probado en espejo-escrituras)
function k_menorJs(a, b) { const x = k_primitivo(a), y = k_primitivo(b); if (typeof x === 'string' && typeof y === 'string') return x < y; const p = k_aNumero(x), q = k_aNumero(y); if (isNaN(p) || isNaN(q)) return null; return p < q; }
const k_mayorOIgual = (a, b) => k_menorJs(a, b) === false;
function k_suma(a, b) { const x = k_primitivo(a), y = k_primitivo(b); if (typeof x === 'string' || typeof y === 'string') return k_textoJs(x) + k_textoJs(y); return k_aNumero(x) + k_aNumero(y); }
function k_historial(h) {
  // v421: getHist quita los huecos (Escrituras.historial igual). La negativa
  // `huecoComoAntes` los deja, como antes: el cobro copiaba el hueco y
  // Firebase lo rechazaba.
  const sinHuecos = a => MUT.huecoComoAntes ? a : a.filter(x => x != null);
  if (Array.isArray(h)) return sinHuecos([...h].map(x => x === undefined ? null : x));
  if (!k_verdadero(h)) return [];
  if (typeof h === 'object') { const ks = Object.keys(h); return sinHuecos(ks.map(k => h[k])); }   // Object.values: índices primero (V8 ya los ordena)
  if (typeof h === 'string') return h.split('');
  return [];
}
function k_rechazado(v, ruta) {
  if (v == null) return (ruta || '(raíz)') + ' es undefined';
  if (typeof v === 'number' && !isFinite(v)) return ruta + ' es ' + v;
  if (typeof v === 'object') for (const k of Object.keys(v)) { const m = k_rechazado(v[k], ruta ? ruta + '.' + k : k); if (m) return m; }
  return null;
}
const k_fechaLocal = ms => { const d = new REAL_DATE(ms); return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear(); };
let fmtReal = null;
function k_fmtJs(v) { const d = k_aNumero(k_verdadero(v) ? v : 0); if (isNaN(d)) return '$NaN'; return fmtReal(d); }
const k_recortarJs = s => s.replace(/^[\t\n\v\f\r \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+|[\t\n\v\f\r \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+$/g, '');
/** CobroRapido.avisoCobrado (v421). La negativa `avisoComoAntes` planta lo de antes. */
function k_avisoCobrado(monto, nombre) {
  if (MUT.avisoComoAntes) {
    if (typeof nombre !== 'string') return 'Error al guardar';
    return '¡' + k_fmtJs(monto) + ' cobrado a ' + nombre.split(' ')[0] + '!';
  }
  const pila = k_recortarJs(nombre == null ? '' : k_textoJs(nombre)).split(' ')[0];
  return pila === '' ? '¡' + k_fmtJs(monto) + ' cobrado!' : '¡' + k_fmtJs(monto) + ' cobrado a ' + pila + '!';
}
const K_SIN_CUOTA = 'No se registró: no tiene cuota semanal guardada. Registra el cobro desde su ficha, con el monto.';
/** CobroRapido.decidir. */
function k_decidir(k, c, ahora) {
  if (!c) return { tipo: 'NoEsta' };
  const p = k_verdadero(c.pagosRealizados) ? c.pagosRealizados : 0;
  if (!MUT.avisoAntesDeCuota && k_mayorOIgual(p, c.numeroPagos)) return { tipo: 'Aviso', texto: 'Ya liquidó todos sus pagos.' };
  if (!MUT.cobraSinCuota && c.cuotaSemanal == null) return { tipo: 'Aviso', texto: K_SIN_CUOTA };   // v421
  const hist = k_historial(c.historialPagos);
  hist.push({ fecha: k_fechaLocal(ahora), monto: c.cuotaSemanal ?? null, nota: '' });
  const valor = { pagosRealizados: k_suma(p, 1), historialPagos: hist };
  const malo = k_rechazado(valor, '');
  if (malo) return { tipo: 'Rechazada', motivo: malo };
  return { tipo: 'Escribir', ruta: 'clientes/' + k, valor, siConfirma: k_avisoCobrado(c.cuotaSemanal, c.nombre) };
}

// ════════════════════════════════════════════════════════════════════
// LADO JS — window.cobroRapido real, con un Firebase simulado
// ════════════════════════════════════════════════════════════════════
const RELOJ = { ahora: 0 };
class FakeDate extends REAL_DATE { constructor(...a) { if (a.length === 0) super(RELOJ.ahora); else super(...a); } static now() { return RELOJ.ahora; } }
function validar(v, donde) {
  if (v === undefined) throw new Error('contains undefined ' + donde);
  if (typeof v === 'number' && !isFinite(v)) throw new Error('contains ' + v);
  if (v && typeof v === 'object') for (const k in v) if (Object.prototype.hasOwnProperty.call(v, k)) validar(v[k], donde + '/' + k);
}
const e = { log: [], escrito: null, red: 'ok' };
const sb = {
  Date: FakeDate, JSON, Math, Object, Array, String, Number, Promise, Error, isNaN, isFinite, console,
  document: { getElementById: () => null },
  syncBadge: (t, m) => e.log.push(t + ':' + m), _aviso: m => e.log.push('aviso:' + m), renderHoy() {},
  _espejoEscFoto: () => null, db: {}, ref: (db, ruta) => ({ ruta }),
  update: (r, v) => { for (const k in v) validar(v[k], k); e.escrito = { ruta: r.ruta, valor: JSON.parse(JSON.stringify(v)) }; return e.red === 'ok' ? Promise.resolve() : Promise.reject(new Error('PERMISSION_DENIED')); },
  _escribirNativoOWeb: async (op, foto, tipo, ruta, valor, web) => web(),
};
sb.window = sb;
const ctx = vm.createContext(sb);
vm.runInContext(`var DB = {};
${recortar('function fmt(n)')}
${recortar('function getHist(c)')}
${recortar('window.cobroRapido=async function(k)')};
globalThis.__poner = db => { DB = db; }; globalThis.__fmt = fmt;`, ctx);
fmtReal = ctx.__fmt;
async function cobrarJs(db, k, ahora, red) {
  RELOJ.ahora = ahora; e.log = []; e.escrito = null; e.red = red;
  ctx.__poner(structuredClone(db));   // como llega del SDK Web: un arreglo con hueco sigue con hueco
  await sb.cobroRapido(k);
  return { log: e.log, escrito: e.escrito };
}
/** Lo que el gestor ve con Kotlin, en el formato del registro de JS. */
function vistoKotlin(paso, red) {
  if (paso.tipo === 'NoEsta') return { log: [], escrito: null };
  if (paso.tipo === 'Aviso') return { log: ['aviso:' + paso.texto], escrito: null };
  if (paso.tipo === 'Rechazada') return { log: ['sync:Registrando…', 'err:Error al guardar'], escrito: null };
  const fin = red === 'ok' ? (paso.siConfirma === 'Error al guardar' ? 'err:Error al guardar' : 'ok:' + paso.siConfirma) : 'err:Error al guardar';
  return { log: ['sync:Registrando…', fin], escrito: { ruta: paso.ruta, valor: JSON.parse(JSON.stringify(paso.valor)) } };
}

// ════════════════════════════════════════════════════════════════════
// DATOS AL AZAR
// ════════════════════════════════════════════════════════════════════
let semilla = 20260929;
const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; };
const uno = arr => arr[Math.floor(azar() * arr.length)];
const AHORA = new REAL_DATE(2026, 8, 28, 12, 0, 0).getTime();
function clienteAlAzar() {
  const c = {
    nombre: uno(['Ana López', 'YANEZ ESPINOZA JORGE', ' Ana Pérez', 'Ana', '', undefined, 12345, 'josé ángel garcía']),
    tipo: uno(['convenio', 'ruta', '']),
    numeroPagos: uno([30, 12, '30', ' 12 ', undefined, 0]),
    pagosRealizados: uno([0, 3, 11, 12, 29, 30, '9', '3', undefined, '']),
    cuotaSemanal: uno([304, 304.5, 1250, '304', '', 0, undefined, true, 99.995]),
  };
  const h = azar();
  if (h < 0.4) c.historialPagos = [{ fecha: '21/9/2026', monto: 304, nota: '' }];
  else if (h < 0.55) c.historialPagos = { 0: { fecha: '7/9/2026', monto: 304 }, 2: { fecha: '21/9/2026', monto: 304 }, '-Nx': { fecha: '1/9/2026', monto: 1 } };
  else if (h < 0.65) { const a = [{ fecha: '21/9/2026', monto: 304 }]; a[2] = { fecha: '28/9/2026', monto: 304 }; c.historialPagos = a; }   // con hueco
  for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k];
  return c;
}

// ════════════════════════════════════════════════════════════════════
// CobroRapidoTest.kt, GENERADO
// ════════════════════════════════════════════════════════════════════
function ktCadena(s) {
  let o = '"';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 0x22) o += '\\"'; else if (c === 0x5C) o += '\\\\'; else if (c === 0x24) o += '\\$';
    else if (c >= 0x20 && c < 0x7F) o += s[i]; else o += '\\u' + c.toString(16).toUpperCase().padStart(4, '0');
  }
  return o + '"';
}
function kt(v, s) {
  const s1 = s + '    ';
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return ktCadena(v);
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) + 'L' : (String(v).includes('.') || /e/.test(String(v)) ? String(v) : String(v) + '.0');
  if (Array.isArray(v)) return v.length ? 'listOf<Any?>(\n' + v.map(x => s1 + kt(x, s1)).join(',\n') + '\n' + s + ')' : 'emptyList<Any?>()';
  const ks = Object.keys(v);
  return ks.length ? 'mapOf<String, Any?>(\n' + ks.map(k => s1 + ktCadena(k) + ' to ' + kt(v[k], s1)).join(',\n') + '\n' + s + ')' : 'emptyMap<String, Any?>()';
}
const CASOS_FIJOS = [
  ['normal', 'un convenio al corriente', { nombre: 'Ana López', numeroPagos: 30, pagosRealizados: 3, cuotaSemanal: 304, historialPagos: [{ fecha: '21/9/2026', monto: 304, nota: '' }] }],
  ['yaLiquido', 'ya pagó todo: solo el aviso', { nombre: 'Ana', numeroPagos: 12, pagosRealizados: 12, cuotaSemanal: 304 }],
  ['rutaSinCuota', 'ruta sin cuotaSemanal: no se intenta y se dice por qué (v421; antes Firebase rechazaba y decía «Error al guardar»)', { nombre: 'ZUÑIGA LOPEZ MARIA', tipo: 'ruta' }],
  ['cuotaTexto', 'cuota como texto y pagos como texto ("3" + 1 = "31")', { nombre: 'YANEZ ESPINOZA', numeroPagos: '30', pagosRealizados: '3', cuotaSemanal: '304' }],
  ['sinNombre', 'nombre guardado como número: se guarda y lo dice con su texto (v421; antes «Error al guardar»)', { nombre: 12345, numeroPagos: 30, pagosRealizados: 3, cuotaSemanal: 304.5 }],
  ['nombreConEspacio', 'nombre que empieza con espacio: se recorta (v421; antes «cobrado a !»)', { nombre: ' Ana Pérez', numeroPagos: 30, pagosRealizados: 0, cuotaSemanal: 1250 }],
  ['nombreAusente', 'sin nombre: «¡$X cobrado!» (v421)', { numeroPagos: 30, pagosRealizados: 0, cuotaSemanal: 304 }],
  ['historialObjeto', 'historial como objeto: se escribe como arreglo', { nombre: 'Ana', numeroPagos: 30, pagosRealizados: 2, cuotaSemanal: 304, historialPagos: { 0: { fecha: '7/9/2026', monto: 304 }, 2: { fecha: '21/9/2026', monto: 304 } } }],
  ['conHueco', 'historial con hueco: se guarda compactado (v421; antes Firebase lo rechazaba)', { nombre: 'Ana', numeroPagos: 30, pagosRealizados: 2, cuotaSemanal: 304, historialPagos: (() => { const a = [{ fecha: '21/9/2026', monto: 304 }]; a[2] = { fecha: '28/9/2026', monto: 304 }; return a; })() }],
];
/** El cliente como lo da el SDK de Android: sin undefined, un arreglo con hueco lleva null. */
const crudoAndroid = c => JSON.parse(JSON.stringify(c));
function kotlinDeLaPrueba() {
  const L = [];
  const p = x => L.push(x);
  const S = '        ';
  p(`package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * CobroRapidoTest — el botón «Cobrar» de Hoy, igual que JS (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-cobro-rapido.mjs --junit-kotlin \\
 *         > native-plugins/nucleo/test/mx/controla/convau/CobroRapidoTest.kt
 *
 * Los esperados salen de EJECUTAR window.cobroRapido de www/index.html con
 * un Firebase simulado: lo que escribe, y lo que dicen syncBadge y _aviso.
 * La zona horaria va fija (Monterrey) para que la fecha del historial no
 * dependa de la del CI.
 */
class CobroRapidoTest {

    private val zona = TimeZone.getTimeZone("America/Monterrey")
    private val ahora: Long = Calendar.getInstance(zona).apply {
        clear(); set(2026, Calendar.SEPTEMBER, 28, 12, 0, 0)
    }.timeInMillis
`);
  return (async () => {
    for (const [nombre, por, c] of CASOS_FIJOS) {
      const js = await cobrarJs({ '-K1': c }, '-K1', AHORA, 'ok');
      const paso = k_decidir('-K1', crudoAndroid(c), AHORA);
      const visto = vistoKotlin(paso, 'ok');
      if (JSON.stringify(visto) !== JSON.stringify(js)) throw new Error('el port no da lo de JS en «' + nombre + '»: ' + JSON.stringify([visto, js]));
      p('    /** ' + por + '. */');
      p('    @Test');
      p(`    fun cobro_${nombre}() {`);
      p(`${S}val c: Map<String, Any?> = ${kt(crudoAndroid(c), S)}`);
      p(`${S}val paso = CobroRapido.decidir("-K1", c, ahora, zona)`);
      if (paso.tipo === 'Aviso') p(`${S}assertEquals(CobroRapido.Paso.Aviso(${ktCadena(paso.texto)}), paso)`);
      else if (paso.tipo === 'Rechazada') p(`${S}assertTrue(paso.toString(), paso is CobroRapido.Paso.Rechazada)`);
      else {
        p(`${S}assertTrue(paso.toString(), paso is CobroRapido.Paso.Escribir)`);
        p(`${S}paso as CobroRapido.Paso.Escribir`);
        p(`${S}assertEquals(${ktCadena(js.escrito.ruta)}, paso.ruta)`);
        p(`${S}// syncBadge al confirmar: ${js.log[1]}`);
        p(`${S}assertEquals(${ktCadena(paso.siConfirma)}, paso.siConfirma)`);
        p(`${S}assertNull(EspejoArbol.primeraDiferencia(${kt(js.escrito.valor, S)}, paso.valor))`);
      }
      p('    }');
      p('');
    }
    p('    @Test');
    p('    fun elClienteQueNoEstaSeLoPasaAJs() {');
    p(`${S}assertEquals(CobroRapido.Paso.NoEsta, CobroRapido.decidir("-K1", null, ahora, zona))`);
    p('    }');
    p('');
    p('    @Test');
    p('    fun fmtConLoQueHayaGuardado() {');
    for (const v of [304, '304', '', 0, true, 99.995, 'abc', [5], null]) p(`${S}assertEquals(${ktCadena(k_fmtJs(v))}, CobroRapido.fmtJs(${v === null ? 'null' : Array.isArray(v) ? 'listOf(5L)' : typeof v === 'string' ? ktCadena(v) : typeof v === 'number' ? kt(v, '') : String(v)}))`);
    p('    }');
    p('}');
    return L.join('\n') + '\n';
  })();
}

if (ARGS.includes('--junit-kotlin')) {
  process.stdout.write(await kotlinDeLaPrueba());
  // Antes de salir, que llegue todo lo escrito: con la salida a una tubería (spawnSync, el CI), process.exit() corta lo que quedó en cola (v476: banco-angel daba 18 de 175 casos con la máquina cargada).
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// ════════════════════════════════════════════════════════════════════
// LAS COMPROBACIONES
// ════════════════════════════════════════════════════════════════════
const hechos = [], fallos = [];
const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push(que + (!ok && detalle ? '\n      ' + detalle : ''));

async function corrida(n) {
  let malos = 0, ej = '';
  const cuenta = { NoEsta: 0, Aviso: 0, Rechazada: 0, Escribir: 0, errorConGuardado: 0, servidorRechaza: 0, sinCuota: 0, nombreRaro: 0 };
  for (let i = 0; i < n; i++) {
    const ahora = AHORA + Math.floor(azar() * 400) * 3600000;
    const c = azar() < 0.03 ? null : clienteAlAzar();
    const red = azar() < 0.15 ? 'rechaza' : 'ok';
    const db = c ? { '-K1': c } : {};
    const js = await cobrarJs(db, '-K1', ahora, red);
    const paso = k_decidir('-K1', c ? crudoAndroid(c) : null, ahora);
    cuenta[paso.tipo]++;
    if (paso.tipo === 'Escribir' && paso.siConfirma === 'Error al guardar') cuenta.errorConGuardado++;
    if (paso.tipo === 'Aviso' && paso.texto === K_SIN_CUOTA) cuenta.sinCuota++;
    if (paso.tipo === 'Escribir' && c && (typeof c.nombre !== 'string' || /^\s/.test(c.nombre))) cuenta.nombreRaro++;
    if (paso.tipo === 'Escribir' && red !== 'ok') cuenta.servidorRechaza++;
    const visto = vistoKotlin(paso, red);
    if (JSON.stringify(visto) !== JSON.stringify(js)) { malos++; if (!ej) ej = JSON.stringify(c) + ' · port ' + JSON.stringify(visto) + ' · JS ' + JSON.stringify(js); }
  }
  return { malos, ej, cuenta };
}
{
  const { malos, ej, cuenta } = await corrida(6000);
  comprueba(`6,000 cobros al azar: lo que escribe y lo que dice (syncBadge / _aviso) igual que window.cobroRapido · ` +
    `${cuenta.Escribir} escriben (${cuenta.nombreRaro} con un nombre que no es texto, vacío o con espacio al principio; ${cuenta.errorConGuardado} dicen «Error al guardar» con el cobro guardado; ${cuenta.servidorRechaza} con el servidor rechazando), ` +
    `${cuenta.Aviso} avisos (${cuenta.sinCuota} «no tiene cuota semanal»), ${cuenta.Rechazada} que Firebase rechaza, ${cuenta.NoEsta} que no están`,
    malos === 0 && cuenta.Escribir > 1000 && cuenta.Aviso > 300 && cuenta.sinCuota > 200 && cuenta.Rechazada === 0 /* v421: el hueco ya no se rechaza */ && cuenta.nombreRaro > 100 && cuenta.errorConGuardado === 0 && cuenta.NoEsta > 50, ej);
}
for (const [clave, que] of [['avisoComoAntes', 'el aviso de antes de la v421 (nombre que no es texto → «Error al guardar», sin recortar)'], ['avisoAntesDeCuota', 'sin revisar si ya liquidó'],
  ['cobraSinCuota', 'cobrando sin cuota semanal (lo de antes de la v421)'],
  ['huecoComoAntes', 'el hueco del historial copiado al cobro (lo de antes de la v421: Firebase lo rechazaba)']]) {
  MUT[clave] = true;
  const { malos } = await corrida(1500);
  MUT[clave] = false;
  comprueba(`prueba negativa: con ${que}, ${malos} de 1,500 cobros difieren`, malos > 0);
}
{
  const kt2 = await kotlinDeLaPrueba();
  const enRepo = existsSync(RUTA_TEST) ? readFileSync(RUTA_TEST, 'utf8') : '';
  comprueba('CobroRapidoTest.kt es idéntico a lo que genera --junit-kotlin (casos fijos del JS real, uno por trampa)', kt2 === enRepo || process.env.TZ !== 'America/Monterrey',
    enRepo ? 'regenerar con --junit-kotlin' : 'no existe el archivo');
}
{
  const nat = leerKt('hoy/java/mx/controla/convau/CobroNativo.kt');
  const hoySheet = leerKt('hoy/java/mx/controla/convau/HoySheet.kt');
  const enOrden = (txt, trozos) => { let d = 0; for (const x of trozos) { const i = txt.indexOf(x, d); if (i < 0) return false; d = i + x.length; } return true; };
  comprueba('CobroNativo: interruptor, escritura nativa, compuerta de Hoy y espejo de escrituras ANTES de decidir; sin sesión se lo pasa a JS; ya escrito, nunca',
    enOrden(nat.slice(nat.indexOf('private fun motivoCerrada(')), ['!COBRO_NATIVO', '!Escrituras.ESCRIBIR_NATIVO', '!Escrituras.ACTIVO', 'EspejoHoy.compuertaCerrada()', 'e.difieren > 0', 'e.errores > 0']) &&
    enOrden(nat.slice(nat.indexOf('fun cobrar(')), ['motivoCerrada()', 'clientesCrudosParaEspejo()', 'CobroRapido.decidir(', 'FirebaseNativeBridge.escribir("update"', 'if (em.motivo != null) return pasarAJs', 'escrito = true', 'HoySheetPlugin.emitirEvento("cobroNativo"']) &&
    /if \(!escrito\) pasarAJs/.test(nat) && /HoySheetPlugin\.emitirEvento\("cobroNativoFin"/.test(nat) &&
    /CobroNativo\.cobrar\(clienteId\) \{ emitir\("cobrarCliente", clienteId\) \}/.test(hoySheet));
  comprueba('JS: oye «cobroNativo» (pone en su memoria lo que escribió Kotlin, como una escritura nativa de la v417) y «cobroNativoFin» (deshace si Firebase la rechazó)',
    /HS\.addListener\('cobroNativo', d=>\{[\s\S]{0,200}_escAplicarLocal\('update', d\.ruta, JSON\.parse\(d\.valorJson\), null\)/.test(html) &&
    /HS\.addListener\('cobroNativoFin', d=>\{[\s\S]{0,300}if\(deshacer && d\.ok === false\) deshacer\(\);/.test(html));
  comprueba('los textos de Kotlin son los de JS, letra por letra',
    ['Ya liquidó todos sus pagos.', K_SIN_CUOTA, 'Registrando…', 'Error al guardar'].every(t => leerKt('nucleo/java/mx/controla/convau/CobroRapido.kt').includes('"' + t + '"') && html.includes("'" + t + "'")));
}
process.stdout.write(JSON.stringify({ hechos, fallos }));
