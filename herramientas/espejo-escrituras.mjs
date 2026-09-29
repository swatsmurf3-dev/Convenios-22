#!/usr/bin/env node
/**
 * espejo-escrituras.mjs — lo que JS escribe al cobrar y con los
 * compromisos, sin compilar (v417)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * Escrituras.kt calcula del lado nativo lo que escriben en Firebase
 * window.cobroRapido, window.togglePago y window.registrarPago
 * (www/index.html) y crearCompromiso, cerrarCompromiso y
 * reabrirCompromiso (www/compromisos.js). Kotlin no se puede ejecutar
 * aquí, así que este archivo:
 *
 *   1. TRANSCRIBE Escrituras.kt y EspejoArbol.kt a JS, línea por línea
 *      (funciones k_*).
 *   2. EJECUTA las seis funciones REALES —recortadas de los archivos,
 *      no copiadas— en un `vm` con el reloj fijo y un Firebase simulado
 *      que rechaza lo mismo que el SDK Web (undefined, NaN, Infinity,
 *      rutas con . # $ [ ]) y anota lo que se escribiría.
 *   3. Compara, sobre miles de casos al azar y en DOS zonas horarias
 *      (Monterrey y UTC, cada una en su propio proceso):
 *        · CONDUCTA: las mismas escrituras, avisos, botones y valores
 *          de regreso CON el enganche del espejo, SIN él (el código tal
 *          como era antes de la v417, reconstruido quitando las líneas
 *          del espejo) y con un plugin que falla. El espejo no puede
 *          cambiar un cobro.
 *        · ESPEJO: lo que JS le manda a Kotlin es exactamente lo que
 *          escribió, y el Kotlin transcrito, con la entrada que de
 *          verdad cruza el puente (JSON), da lo mismo según EspejoArbol.
 *          Cuando JS no escribe, Kotlin dice «nada».
 *        · PIEZAS: cada verdad de JS del port (String(n), parseFloat,
 *          Number, trim, <, <=, >=, ===, +, slice, Object.values, las
 *          dos fechas) contra el operador real.
 *   4. Revisa el cableado: un enganche por función, justo después del
 *      `await` de la escritura y sin await propio; la rama "escrituras"
 *      de EspejosDesdeJs; ESTADOS igual en los dos lados; y que
 *      EscriturasTest.kt esté al día.
 *
 * Si esto pasa, EscriturasTest va a pasar en el CI y el espejo del
 * teléfono solo debería encontrar lo que ningún banco de pruebas ve: la
 * tabla de zonas horarias de ESE teléfono frente a la del WebView.
 *
 * LO QUE SE DEJA FUERA A PROPÓSITO (y por qué el teléfono no lo ve)
 * ----------------------------------------------------------------
 *  · montoParam ±Infinity: JSON lo vuelve null. Tampoco hay escritura
 *    que comparar: Firebase rechaza Infinity.
 *  · Una clave de compromiso null: los que llaman mandan texto.
 *  · Un null DE VERDAD dentro del historial (solo existe si la cartera
 *    se leyó del caché local y trae un hueco): Kotlin lo toma como
 *    undefined, que es lo que el cliente trae cuando llega de Firebase.
 *
 * Uso:  node herramientas/espejo-escrituras.mjs           (10,000 casos por zona)
 *       node herramientas/espejo-escrituras.mjs --junit   (imprime EscriturasTest.kt)
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (...r) => readFileSync(join(RAIZ, ...r), 'utf8');
const html = leer('www', 'index.html');
const cmpJs = leer('www', 'compromisos.js');
const RUTA_KT = ['native-plugins', 'nucleo', 'java', 'mx', 'controla', 'convau', 'Escrituras.kt'];
const RUTA_TEST = ['native-plugins', 'nucleo', 'test', 'mx', 'controla', 'convau', 'EscriturasTest.kt'];
const KT = leer(...RUTA_KT);
const ZONAS = ['America/Monterrey', 'UTC'];
const HIJA = process.env.ESPEJO_ESCRITURAS_ZONA || '';
const JUNIT = process.argv.includes('--junit');
const REAL_DATE = Date;
const DIA = 86400000;

// ════════════════════════════════════════════════════════════════════
// LADO KOTLIN — transcripción de Escrituras.kt
// ════════════════════════════════════════════════════════════════════
// Un Map de Kotlin es aquí un objeto simple; una List, un arreglo; null
// es null (el JSON ya volvió ausencia todo undefined). Los números de
// Kotlin (Long o Double) son números de JS: solo cambia cómo se
// escriben como texto, y eso lo cubre k_textoJs.

// ESTADOS se lee del Kotlin: si alguien lo toca allá, esto prueba lo nuevo.
const K_ESTADOS = (() => {
  const m = KT.match(/val ESTADOS = listOf\(([^)]*)\)/);
  if (!m) throw new Error('no se encontró ESTADOS en Escrituras.kt');
  return [...m[1].matchAll(/"([^"]*)"/g)].map(x => x[1]);
})();

const esMapa = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const g = (m, k) => (m != null && Object.prototype.hasOwnProperty.call(m, k)) ? m[k] : null;
const nada = motivo => ({ que: 'Nada', motivo });

// HoyContrato.kt (lo que reutiliza Escrituras)
const k_verdadero = v => v != null && v !== false && v !== 0 && v !== '' && !(typeof v === 'number' && isNaN(v));
const ESP = new Set(['\u0009', '\u000A', '\u000B', '\u000C', '\u000D', ' ', ' ', ' ', ' ', ' ', ' ', ' ', '　', '﻿']);
const k_esEspacioJs = c => ESP.has(c) || (c >= ' ' && c <= ' ');

function k_calcular(entrada, off) { return k_aArbol(k_resolver(entrada, off)); }
function k_resolver(entrada, off) {
  const e = esMapa(entrada) ? entrada : null;
  if (e == null) return nada('JS no mandó la entrada');
  const p = esMapa(g(e, 'params')) ? g(e, 'params') : {};
  const antes = esMapa(g(e, 'antes')) ? g(e, 'antes') : null;
  const op = g(e, 'op');
  if (op === 'reabrirCompromiso') return k_reabrirCompromiso(g(p, 'key'));
  const n = g(e, 'ahoraMs');
  const ahora = typeof n === 'number' ? Math.trunc(n) : null;
  if (ahora == null) return nada('JS no mandó el instante');
  switch (op) {
    case 'cobroRapido': return k_cobroRapido(g(p, 'k'), antes, ahora, off);
    case 'togglePago': return k_togglePago(g(p, 'k'), g(p, 'num'), antes, ahora, off);
    case 'registrarPago': return k_registrarPago(g(p, 'k'), antes, g(p, 'montoParam'), g(p, 'notaParam'), g(p, 'montoCampo'), g(p, 'notaCampo'), ahora, off);
    case 'crearCompromiso': return k_crearCompromiso(p, ahora);
    case 'cerrarCompromiso': return k_cerrarCompromiso(g(p, 'key'), g(p, 'estado'), ahora);
    default: return nada('operación desconocida: ' + k_textoJs(op));
  }
}
function k_aArbol(r) {
  if (r.que === 'Actualiza') return { tipo: 'update', ruta: r.ruta, valor: r.valor };
  if (r.que === 'Agrega') return { tipo: 'push', ruta: r.ruta, valor: r.valor };
  return { tipo: 'nada: ' + r.motivo };
}

function k_cobroRapido(k, antes, ahora, off) {
  const c = antes; if (c == null) return nada('el cliente no está en la cartera');
  const p = k_o(g(c, 'pagosRealizados'), 0);
  if (k_mayorOIgual(p, g(c, 'numeroPagos'))) return nada('ya liquidó todos sus pagos');
  const hist = k_historial(g(c, 'historialPagos'));
  const monto = g(c, 'cuotaSemanal');
  hist.push(k_pago(k_fechaLocal(ahora, off), monto, ''));
  return k_escribirCliente(k, { pagosRealizados: k_suma(p, 1), historialPagos: hist });
}
function k_togglePago(k, num, antes, ahora, off) {
  const c = antes; if (c == null) return nada('el cliente no está en la cartera');
  const p = k_o(g(c, 'pagosRealizados'), 0);
  const hist = k_historial(g(c, 'historialPagos'));
  let np, nh;
  if (k_menorOIgual(num, p)) {
    np = k_resta(num, 1);
    nh = k_rebanada(hist, k_resta(num, 1));
  } else if (k_estrictoIgual(num, k_suma(p, 1))) {
    np = num;
    nh = hist.slice();
    nh.push(k_pago(k_fechaLocal(ahora, off), g(c, 'cuotaSemanal'), ''));
  } else {
    return nada('pagos fuera de orden (Registra los pagos en orden)');
  }
  return k_escribirCliente(k, { pagosRealizados: np, historialPagos: nh });
}
function k_registrarPago(k, antes, montoParam, notaParam, montoCampo, notaCampo, ahora, off) {
  const c = antes; if (c == null) return nada('el cliente no está en la cartera');
  const p = k_o(g(c, 'pagosRealizados'), 0);
  if (k_mayorOIgual(p, g(c, 'numeroPagos'))) return nada('ya liquidó todos sus pagos');
  const cuota = g(c, 'cuotaSemanal');
  const monto = (montoParam != null && !isNaN(k_aNumero(montoParam))) ? montoParam
    : k_o(k_numero(k_parseFloatJs(montoCampo)), cuota);
  if (k_menorOIgual(monto, 0)) return nada('el monto no es mayor a $0');
  const nota = notaParam != null ? notaParam : k_o(notaCampo, '');
  const hist = k_historial(g(c, 'historialPagos'));
  const esDiferente = !k_estrictoIgual(monto, cuota);
  const cola = (esDiferente && k_verdadero(nota)) ? ' · '
    : esDiferente ? (k_menor(monto, cuota) ? 'Abono parcial' : 'Pago extra') : '';
  hist.push(k_pago(k_fechaLocal(ahora, off), monto, k_suma(nota, cola)));
  return k_escribirCliente(k, { pagosRealizados: k_suma(p, 1), historialPagos: hist });
}
const k_pago = (fecha, monto, nota) => ({ fecha, monto, nota });
function k_escribirCliente(k, valor) {
  const ruta = 'clientes/' + k_textoJs(k);
  if (!k_rutaValida(ruta)) return nada('Firebase rechaza la ruta «' + ruta + '»');
  const malo = k_valorRechazado(valor, '');
  if (malo != null) return nada('Firebase rechaza el valor: ' + malo);
  return { que: 'Actualiza', ruta, valor };
}
function k_valorRechazado(v, ruta) {
  if (v == null) return (ruta === '' ? '(raíz)' : ruta) + ' es undefined';
  if (typeof v === 'number') { if (isNaN(v) || !isFinite(v)) return ruta + ' es ' + k_numeroJs(v); }
  else if (esMapa(v)) { for (const [k, x] of Object.entries(v)) { const m = k_valorRechazado(x, ruta === '' ? k : ruta + '.' + k); if (m != null) return m; } }
  else if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const m = k_valorRechazado(v[i], ruta + '[' + i + ']'); if (m != null) return m; } }
  return null;
}
function k_historial(h) {
  const out = [];
  if (Array.isArray(h)) out.push(...h);
  else if (!k_verdadero(h)) { /* nada */ }
  else if (esMapa(h)) out.push(...k_valoresEnOrdenJs(h));
  else if (typeof h === 'string') for (const ch of h.split('')) out.push(ch);
  return out;
}
function k_valoresEnOrdenJs(m) {
  const indices = [], resto = [];
  for (const [clave, v] of Object.entries(m)) { if (k_esIndiceJs(clave)) indices.push([Number(clave), v]); else resto.push(v); }
  indices.sort((a, b) => a[0] - b[0]);
  return [...indices.map(x => x[1]), ...resto];
}
function k_esIndiceJs(k) {
  if (!k.length || k.length > 10) return false;
  for (const ch of k) if (ch < '0' || ch > '9') return false;
  if (k.length > 1 && k[0] === '0') return false;
  return Number(k) <= 4294967294;
}
function k_crearCompromiso(datos, ahora) {
  const clienteKey = k_recortarJs(k_textoO(g(datos, 'clienteKey')));
  const tipo = g(datos, 'tipo') === 'nota' ? 'nota' : 'pago';
  const fecha = k_recortarJs(k_textoO(g(datos, 'fecha')));
  if (!clienteKey.length || !fecha.length) return nada('faltan cliente o fecha');
  let monto = null;
  if (tipo === 'pago') {
    const crudo = g(datos, 'monto');
    const limpio = (crudo == null ? '' : k_textoJs(crudo)).split('').filter(ch => (ch >= '0' && ch <= '9') || ch === '.').join('');
    const n = k_parseFloatJs(limpio);
    if (!isNaN(n) && isFinite(n) && n > 0) monto = k_redondearJs(n);
  }
  const hora = k_recortarJs(k_textoO(g(datos, 'hora')));
  const registro = {
    clienteKey, tipo, fecha, hora: hora === '' ? null : hora, monto,
    nota: k_recortarJs(k_textoO(g(datos, 'nota'))), estado: 'pendiente', creadoEn: k_isoUtc(ahora), cerradoEn: null,
  };
  return { que: 'Agrega', ruta: 'compromisos', valor: registro };
}
function k_cerrarCompromiso(key, estado, ahora) {
  if (typeof estado !== 'string' || !K_ESTADOS.includes(estado)) return nada('estado no válido: ' + k_textoJs(estado));
  const ruta = 'compromisos/' + k_textoJs(key);
  if (!k_rutaValida(ruta)) return nada('Firebase rechaza la ruta «' + ruta + '»');
  return { que: 'Actualiza', ruta, valor: { estado, cerradoEn: k_isoUtc(ahora) } };
}
function k_reabrirCompromiso(key) {
  const ruta = 'compromisos/' + k_textoJs(key);
  if (!k_rutaValida(ruta)) return nada('Firebase rechaza la ruta «' + ruta + '»');
  return { que: 'Actualiza', ruta, valor: { estado: 'pendiente', cerradoEn: null } };
}
function k_rutaValida(ruta) {
  if (!ruta.length) return false;
  for (const ch of ruta.split('')) {
    if (ch === '.' || ch === '#' || ch === '$' || ch === '[' || ch === ']') return false;
    if (ch <= '\u001F' || ch === '\u007F') return false;
  }
  return true;
}

// Fechas. `off(ms)` es TimeZone.getOffset(ms): aquí, la del proceso.
function k_fechaLocal(ms, off) { const f = k_civil(k_dividirPiso(ms + off(ms), DIA)); return f[2] + '/' + f[1] + '/' + f[0]; }
function k_isoUtc(ms) {
  const dias = k_dividirPiso(ms, DIA), resto = ms - dias * DIA, f = k_civil(dias), a = f[0];
  const anio = (a >= 0 && a <= 9999) ? k_ceros(a, 4) : (a < 0 ? '-' : '+') + k_ceros(Math.abs(a), 6);
  return anio + '-' + k_ceros(f[1], 2) + '-' + k_ceros(f[2], 2) + 'T' + k_ceros(Math.trunc(resto / 3600000), 2) + ':' +
    k_ceros(Math.trunc(resto / 60000) % 60, 2) + ':' + k_ceros(Math.trunc(resto / 1000) % 60, 2) + '.' + k_ceros(resto % 1000, 3) + 'Z';
}
const k_ceros = (n, ancho) => { const s = String(n); return s.length >= ancho ? s : '0'.repeat(ancho - s.length) + s; };
function k_dividirPiso(a, b) { const q = Math.trunc(a / b); return (a % b !== 0 && (a < 0) !== (b < 0)) ? q - 1 : q; }
function k_civil(dias) {
  const z = dias + 719468;
  const era = Math.trunc((z >= 0 ? z : z - 146096) / 146097);
  const doe = z - era * 146097;
  const yoe = Math.trunc((doe - Math.trunc(doe / 1460) + Math.trunc(doe / 36524) - Math.trunc(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.trunc(yoe / 4) - Math.trunc(yoe / 100));
  const mp = Math.trunc((5 * doy + 2) / 153);
  const d = doy - Math.trunc((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return [yoe + era * 400 + (m <= 2 ? 1 : 0), m, d];
}

// Verdades de JS
const k_o = (a, b) => k_verdadero(a) ? a : b;
const k_textoO = v => k_verdadero(v) ? k_textoJs(v) : '';
function k_textoJs(v) {
  if (v == null) return 'undefined';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return k_numeroJs(v);
  if (Array.isArray(v)) return v.map(x => x == null ? '' : k_textoJs(x)).join(',');
  return '[object Object]';
}
/** BigDecimal.valueOf(d).stripTrailingZeros(): los dígitos más cortos (toExponential) y la escala. */
function k_numeroJs(d) {
  if (isNaN(d)) return 'NaN';
  if (d === 0) return '0';
  if (!isFinite(d)) return d > 0 ? 'Infinity' : '-Infinity';
  if (d < 0) return '-' + k_numeroJs(-d);
  const [mant, ex] = d.toExponential().split('e');
  const s = mant.replace('.', '').replace(/0+$/, '') || '0';
  const k = s.length, n = parseInt(ex, 10) + 1;
  if (n >= k && n <= 21) return s + '0'.repeat(n - k);
  if (n >= 1 && n <= 21) return s.slice(0, n) + '.' + s.slice(n);
  if (n >= -5 && n <= 0) return '0.' + '0'.repeat(-n) + s;
  const e = n - 1, exp = (e >= 0 ? '+' : '-') + Math.abs(e);
  return k === 1 ? s + 'e' + exp : s.slice(0, 1) + '.' + s.slice(1) + 'e' + exp;
}
function k_recortarJs(s) {
  let i = 0, j = s.length;
  while (i < j && k_esEspacioJs(s[i])) i++;
  while (j > i && k_esEspacioJs(s[j - 1])) j--;
  return s.slice(i, j);
}
const k_primitivo = v => (esMapa(v) || Array.isArray(v)) ? k_textoJs(v) : v;
function k_aNumero(v) {
  if (v == null) return NaN;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return k_textoANumero(v);
  return k_textoANumero(k_textoJs(v));
}
const K_DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
const K_PREFIJO = /^[+-]?(Infinity|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)/;
function k_textoANumero(s) {
  const t = k_recortarJs(s);
  if (!t.length) return 0;
  if (t === 'Infinity' || t === '+Infinity') return Infinity;
  if (t === '-Infinity') return -Infinity;
  if (t.length > 2 && t[0] === '0') {
    const base = (t[1] === 'x' || t[1] === 'X') ? 16 : (t[1] === 'o' || t[1] === 'O') ? 8 : (t[1] === 'b' || t[1] === 'B') ? 2 : 0;
    if (base) {
      const cifras = t.slice(2);
      for (const ch of cifras) { const dgt = k_digitoAscii(ch); if (dgt < 0 || dgt >= base) return NaN; }
      return Number(BigInt((base === 16 ? '0x' : base === 8 ? '0o' : '0b') + cifras));
    }
  }
  return K_DECIMAL.test(t) ? Number(t) : NaN;
}
function k_digitoAscii(ch) {
  if (ch >= '0' && ch <= '9') return ch.charCodeAt(0) - 48;
  if (ch >= 'a' && ch <= 'z') return ch.charCodeAt(0) - 97 + 10;
  if (ch >= 'A' && ch <= 'Z') return ch.charCodeAt(0) - 65 + 10;
  return -1;
}
function k_parseFloatJs(v) {
  if (v == null) return NaN;
  const s = k_textoJs(v);
  let i = 0; while (i < s.length && k_esEspacioJs(s[i])) i++;
  const m = s.slice(i).match(K_PREFIJO);
  if (!m) return NaN;
  const t = m[0];
  if (t === 'Infinity' || t === '+Infinity') return Infinity;
  if (t === '-Infinity') return -Infinity;
  return Number(t);
}
const k_numero = d => (isFinite(d) && d === Math.floor(d) && Math.abs(d) < 9007199254740992) ? d + 0 : d;
const k_redondearJs = n => n >= 4503599627370496 ? k_numero(n) : Math.round(n);   // Math.round de Java: igual para n > 0
function k_suma(a, b) {
  const pa = k_primitivo(a), pb = k_primitivo(b);
  if (typeof pa === 'string' || typeof pb === 'string') return k_textoJs(pa) + k_textoJs(pb);
  return k_numero(k_aNumero(pa) + k_aNumero(pb));
}
const k_resta = (a, b) => k_numero(k_aNumero(a) - k_aNumero(b));
function k_menorJs(a, b) {
  const pa = k_primitivo(a), pb = k_primitivo(b);
  if (typeof pa === 'string' && typeof pb === 'string') return pa < pb;
  const x = k_aNumero(pa), y = k_aNumero(pb);
  if (isNaN(x) || isNaN(y)) return null;
  return x < y;
}
const k_menor = (a, b) => k_menorJs(a, b) === true;
const k_menorOIgual = (a, b) => k_menorJs(b, a) === false;
const k_mayorOIgual = (a, b) => k_menorJs(a, b) === false;
function k_estrictoIgual(a, b) {
  if (a == null || b == null) return a == null && b == null;
  if (typeof a === 'number' && typeof b === 'number') return a === b;
  if (typeof a === 'string' && typeof b === 'string') return a === b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return a === b;
  if (esMapa(a) && esMapa(b)) return a === b;
  if (Array.isArray(a) && Array.isArray(b)) return a === b;
  return false;
}
function k_rebanada(l, fin) {
  const x = k_aNumero(fin);
  const rel = isNaN(x) ? 0 : !isFinite(x) ? x : Math.trunc(x);
  const n = l.length;
  const f = rel < 0 ? Math.max(n + rel, 0) : Math.min(rel, n);
  return l.slice(0, f);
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

// ════════════════════════════════════════════════════════════════════
// LADO JS — el código de producción, recortado de los archivos
// ════════════════════════════════════════════════════════════════════
/** Recorta desde `inicio` hasta la llave que cierra, respetando cadenas,
 *  plantillas y comentarios (el mismo de espejo-hoy). */
function recortar(fuente, inicio) {
  const i = fuente.indexOf(inicio);
  if (i < 0) throw new Error('no se encontró: ' + inicio);
  if (fuente.indexOf(inicio, i + 1) >= 0) throw new Error('aparece dos veces: ' + inicio);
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
const linea = (fuente, re) => { const m = fuente.match(re); if (!m) throw new Error('no se encontró ' + re); return m[0]; };

// Las seis funciones que escriben, tal cual están hoy.
const FUN = {
  cobroRapido: recortar(html, 'window.cobroRapido=async function(k)') + ';',
  togglePago: recortar(html, 'window.togglePago=async function(k,num)') + ';',
  registrarPago: recortar(html, 'window.registrarPago=async function(k, montoParam, notaParam)') + ';',
  crearCompromiso: recortar(cmpJs, 'export async function crearCompromiso(datos)').replace(/^export /, ''),
  cerrarCompromiso: recortar(cmpJs, 'export async function cerrarCompromiso(key, estado)').replace(/^export /, ''),
  reabrirCompromiso: recortar(cmpJs, 'export async function reabrirCompromiso(key)').replace(/^export /, ''),
};
const OPS = Object.keys(FUN);

/**
 * SIN ENGANCHE: el código de antes de la v417, reconstruido del de hoy.
 * Se quitan las líneas del espejo y se vuelve a meter el objeto escrito
 * en la llamada: `const escrito=X; await update(R, escrito)` → `await
 * update(R, X)`. Si una edición futura rompe la forma, esto lo dice en
 * vez de comparar contra algo que no es el original.
 */
const ES_ENGANCHE = /_espejoEscFoto\(|_espejoEscritura\(|_espejoCmp\(/;
function sinEnganche(txt) {
  const lineas = txt.split('\n');
  const quitadas = lineas.filter(l => ES_ENGANCHE.test(l)).length;
  let t = lineas.filter(l => !ES_ENGANCHE.test(l)).join('\n');
  let metidas = 0;
  t = t.replace(/const escrito ?= ?(\{.*\});\n(\s*)(await [^\n]*?), ?escrito\);/g, (_, obj, sangria, llamada) => {
    metidas++; return sangria + llamada + ', ' + obj + ');';
  });
  return { t, quitadas, metidas };
}
const SIN = {};
for (const op of OPS) SIN[op] = sinEnganche(FUN[op]);

const CODIGO_COMUN = [
  recortar(html, 'function fmt(n)'),
  recortar(html, 'function getHist(c)'),
  linea(cmpJs, /export const ESTADOS = \[[^\]]*\];/).replace(/^export /, ''),
  recortar(cmpJs, 'function _refCompromisos()'),
].join('\n');
const CODIGO_ESPEJO = [
  recortar(html, 'window._espejoNativo = function(nombre, entrada, resultado)') + ';',
  recortar(html, 'function _espejoEscFoto(c, params)'),
  recortar(html, 'function _espejoEscritura(op, foto, tipo, ruta, valor)'),
  linea(html, /window\._espejoEscritura = _espejoEscritura;/),
  recortar(cmpJs, 'function _espejoCmp('),
].join('\n');
const EXPONER = 'globalThis.__ops = { cobroRapido: window.cobroRapido, togglePago: window.togglePago, registrarPago: window.registrarPago, crearCompromiso, cerrarCompromiso, reabrirCompromiso };';
const CODIGO = {
  con: [CODIGO_COMUN, CODIGO_ESPEJO, ...OPS.map(op => FUN[op]), EXPONER].join('\n'),
  sin: [CODIGO_COMUN, ...OPS.map(op => SIN[op].t), EXPONER].join('\n'),
  // Prueba negativa: un enganche que lanza DENTRO del try de la escritura.
  // La comparación de conducta tiene que verlo (el cobro sale como fallido).
  roto: [CODIGO_COMUN, CODIGO_ESPEJO
    .replace('function _espejoEscritura(op, foto, tipo, ruta, valor){', '$& throw new Error("roto a propósito");')
    .replace('function _espejoCmp(op, params, ahoraMs, tipo, ruta, valor) {', '$& throw new Error("roto a propósito");'),
    ...OPS.map(op => FUN[op]), EXPONER].join('\n'),
};
if ((CODIGO.roto.match(/roto a propósito/g) || []).length !== 2) throw new Error('no se pudo armar la versión rota de los enganches');

/**
 * EL FIREBASE SIMULADO. Lo que rechaza sale del SDK Web 10.12.2 (el que
 * importa index.html): ref() lanza con una ruta vacía o con . # $ [ ] o
 * caracteres de control; update() y push() lanzan si el valor trae
 * undefined, una función, NaN o ±Infinity, o una clave con . # $ / [ ].
 * Lanzan ANTES de tocar la red, y el catch del cobro lo cuenta como
 * «Error al guardar».
 *
 * Como el de verdad, al escribir avisa en el acto: DB se REEMPLAZA con
 * lo nuevo (el onValue de index.html). Así, si el espejo tomara «lo de
 * antes» después del await, vería lo nuevo y la prueba fallaría.
 */
const RUTA_MALA = /[\[\].#$\u0000-\u001F\u007F]/;
const CLAVE_MALA = /[\[\].#$\/\u0000-\u001F\u007F]/;
function validarDato(v, donde) {
  if (v === undefined) throw new Error('contains undefined ' + donde);
  if (typeof v === 'function') throw new Error('contains a function ' + donde);
  if (typeof v === 'number' && (v !== v || v === Infinity || v === -Infinity)) throw new Error('contains ' + v + ' ' + donde);
  if (v && typeof v === 'object') {
    for (const k in v) {
      if (!Object.prototype.hasOwnProperty.call(v, k)) continue;
      if (k !== '.value' && k !== '.priority' && k !== '.sv' && (!k.length || CLAVE_MALA.test(k))) throw new Error('invalid key ' + k);
      validarDato(v[k], donde + '/' + k);
    }
  }
}
const clonar = v => JSON.parse(JSON.stringify(v));

function contexto(version) {
  const e = { ahora: 0, db: {}, cmp: {}, dom: {}, plugin: null, log: [], trazas: [], escrituras: [], espejos: [], nPush: 0 };
  class FakeDate extends REAL_DATE {
    constructor(...a) { if (a.length === 0) super(e.ahora); else super(...a); }
    static now() { return e.ahora; }
  }
  const sandbox = {
    Date: FakeDate, JSON, Math, Object, Array, String, Number, Promise, Error, isNaN, isFinite, parseFloat,
    console: { warn: (...a) => e.log.push(['warn', String(a[0])]), log() {} },
    db: { raiz: true },
    ref(db, ruta) {
      if (typeof ruta !== 'string' || !ruta.length || RUTA_MALA.test(ruta)) throw new Error('invalid path = "' + ruta + '"');
      return { ruta };
    },
    update(r, valores) {
      if (!valores || typeof valores !== 'object' || Array.isArray(valores)) throw new Error('update: values must be an object');
      for (const k in valores) if (Object.prototype.hasOwnProperty.call(valores, k)) {
        if (!k.length || CLAVE_MALA.test(k)) throw new Error('invalid key ' + k);
        validarDato(valores[k], r.ruta + '/' + k);
      }
      const w = { tipo: 'update', ruta: r.ruta, valor: clonar(valores) };
      e.escrituras.push(w); e.log.push(['escribe', JSON.stringify(w)]);
      const m = r.ruta.match(/^clientes\/(.+)$/);
      if (m && sandbox.DB[m[1]]) sandbox.DB = { ...sandbox.DB, [m[1]]: { ...sandbox.DB[m[1]], ...clonar(valores) } };
      return Promise.resolve();
    },
    push(r, valor) {
      if (valor !== undefined) validarDato(valor, r.ruta);
      const w = { tipo: 'push', ruta: r.ruta, valor: clonar(valor) };
      e.escrituras.push(w); e.log.push(['escribe', JSON.stringify(w)]);
      return Promise.resolve({ key: '-Nsim' + (e.nPush++) });
    },
    syncBadge: (t, m) => e.log.push(['badge', t, m]),
    renderHoy: () => e.log.push(['renderHoy']),
    _aviso: m => e.log.push(['aviso', m]),
    _confirmar: async m => { e.log.push(['confirmar', m]); return true; },
    alert: m => e.log.push(['alert', String(m)]),
    vibrarExito: () => e.log.push(['vibrarExito']),
    vibrarError: () => e.log.push(['vibrarError']),
    _fbMarcarOperacion: k => e.log.push(['operacion', k]),
    _traza: (donde) => e.trazas.push(donde),
    document: { getElementById: id => e.dom[id] || null },
  };
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(CODIGO[version], ctx);
  return {
    e, ctx,
    async correr(caso, plugin) {
      e.ahora = caso.ahora; e.log = []; e.trazas = []; e.escrituras = []; e.espejos = []; e.nPush = 0;
      e.dom = structuredClone(caso.dom || {});
      ctx.DB = structuredClone(caso.db || {});
      ctx._COMPROMISOS = {};
      ctx.Capacitor = plugin === 'ausente' ? undefined : { Plugins: { FirebaseNativePlugin: { espejo(x) {
        if (plugin === 'lanza') throw new Error('plugin roto');
        e.espejos.push(x);
        return plugin === 'rechaza' ? Promise.reject(new Error('plugin rechaza')) : Promise.resolve();
      } } } };
      const ops = ctx.__ops;
      let ret;
      switch (caso.op) {
        case 'cobroRapido': ret = await ops.cobroRapido(caso.k); break;
        case 'togglePago': ret = await ops.togglePago(caso.k, caso.num); break;
        case 'registrarPago': ret = await ops.registrarPago(caso.k, caso.montoParam, caso.notaParam); break;
        case 'crearCompromiso': ret = await ops.crearCompromiso(caso.datos); break;
        case 'cerrarCompromiso': ret = await ops.cerrarCompromiso(caso.key, caso.estado); break;
        case 'reabrirCompromiso': ret = await ops.reabrirCompromiso(caso.key); break;
      }
      await new Promise(r => setImmediate(r));   // que se asienten los .catch del plugin
      return {
        conducta: JSON.stringify({ ret: ret === undefined ? '(undefined)' : ret, log: e.log, dom: e.dom }),
        escrituras: e.escrituras.slice(), espejos: e.espejos.slice(), trazas: e.trazas.slice(),
      };
    },
    /** La entrada que Kotlin habría recibido si JS hubiera escrito (para los casos en que no escribe). */
    entradaSupuesta(caso) {
      if (caso.op === 'crearCompromiso' || caso.op === 'cerrarCompromiso' || caso.op === 'reabrirCompromiso') {
        const params = caso.op === 'crearCompromiso' ? caso.datos : caso.op === 'cerrarCompromiso' ? { key: caso.key, estado: caso.estado } : { key: caso.key };
        return clonar({ op: caso.op, antes: null, params, ahoraMs: caso.ahora });
      }
      e.ahora = caso.ahora;
      const db = structuredClone(caso.db || {});
      const params = caso.op === 'cobroRapido' ? { k: caso.k } : caso.op === 'togglePago' ? { k: caso.k, num: caso.num }
        : { k: caso.k, montoParam: caso.montoParam, notaParam: caso.notaParam,
            montoCampo: caso.dom && caso.dom['pago-monto'] ? caso.dom['pago-monto'].value : undefined,
            notaCampo: caso.dom && caso.dom['pago-nota'] ? caso.dom['pago-nota'].value : undefined };
      const foto = ctx._espejoEscFoto(db[caso.k], params);
      return clonar({ op: caso.op, antes: foto.antes, params: foto.params, ahoraMs: foto.ahoraMs });
    },
  };
}

/** TimeZone.getOffset(ms) del proceso. */
const OFF = ms => -new REAL_DATE(ms).getTimezoneOffset() * 60000;

// ════════════════════════════════════════════════════════════════════
// DATOS AL AZAR — con la forma y las trampas de la cartera real
// ════════════════════════════════════════════════════════════════════
let semilla = 20260929;
const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; };
const uno = arr => arr[Math.floor(azar() * arr.length)];
const entre = (a, b) => a + Math.floor(azar() * (b - a + 1));
const barajar = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const dmy = ms => { const d = new REAL_DATE(ms); return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear(); };
const T0 = REAL_DATE.UTC(2020, 0, 1), T1 = REAL_DATE.UTC(2030, 11, 31);

function instante() {
  const r = azar();
  const cualquiera = () => T0 + Math.floor(azar() * (T1 - T0));
  if (r < 0.4) return cualquiera();
  if (r < 0.65) { const d = new REAL_DATE(cualquiera()); d.setHours(0, 0, 0, 0); return d.getTime() + entre(-120000, 120000); }
  if (r < 0.8) { const d = cualquiera(); return d - (d % DIA) + entre(-120000, 120000); }
  // 2021: el último año con horario de verano en Monterrey (4-abr y 31-oct) y medianoches de verano.
  return uno([REAL_DATE.UTC(2021, 3, 4, 8), REAL_DATE.UTC(2021, 9, 31, 7), REAL_DATE.UTC(2021, 5, 16, 5), REAL_DATE.UTC(2021, 6, 1, 4, 59, 59, 999)])
    + entre(-3600000, 3600000);
}
function renglonHist(ahora) {
  const h = { fecha: azar() < 0.1 ? '28/09/2026' : dmy(ahora - entre(0, 400) * DIA) };
  if (azar() < 0.8) h.monto = uno([304, 420, 150, 304.5, 0, '304', 1250]);
  if (azar() < 0.7) h.nota = uno(['', 'Abono parcial', 'x · ', 'pagó la esposa']);
  if (azar() < 0.1) h.metodo = 'efectivo';   // un campo que el código no conoce: se copia tal cual
  return h;
}
function cliente(ahora) {
  const c = {};
  const np = uno([undefined, 4, 10, 12, 20, 30, 40, '30', 0]);
  if (np !== undefined) c.numeroPagos = np;
  const tope = typeof np === 'number' ? np : 20;
  const pr = azar();
  if (pr < 0.75) c.pagosRealizados = entre(0, tope + 2);
  else if (pr < 0.85) c.pagosRealizados = uno(['3', '', '12', 2.5, true, 0, '0x1A']);
  const cu = uno([304, 420, 150, 1250, 304.5, 99.995, 0, undefined, '304', 2000]);
  if (cu !== undefined) c.cuotaSemanal = cu;
  const hv = azar();
  if (hv < 0.12) { /* sin historial */ }
  else if (hv < 0.2) c.historialPagos = [];
  else if (hv < 0.75) c.historialPagos = Array.from({ length: entre(1, 12) }, () => renglonHist(ahora));
  else if (hv < 0.85) {
    // Así lo entrega Firebase cuando el arreglo tiene demasiados huecos: un objeto con índices.
    const o = {}; const salto = uno([1, 3]);
    for (const k of barajar(Array.from({ length: entre(1, 6) }, (_, i) => String(i * salto)))) o[k] = renglonHist(ahora);
    c.historialPagos = o;
  } else if (hv < 0.9) {
    const o = {}; o['-Nx' + entre(100, 999)] = renglonHist(ahora); o['1'] = renglonHist(ahora); o['0'] = renglonHist(ahora); o['-Na'] = renglonHist(ahora);
    c.historialPagos = o;
  } else if (hv < 0.96) {
    // Un hueco de verdad: el cobro lo copia como undefined y Firebase lo rechaza.
    const a = []; const n = entre(2, 6); for (let i = 0; i < n; i++) if (i !== 1) a[i] = renglonHist(ahora);
    c.historialPagos = a;
  } else c.historialPagos = uno(['ab', 5, true]);
  if (azar() < 0.9) c.nombre = uno(['Ana López', 'YANEZ ESPINOZA JORGE ALBERTO', 'Kenia']);
  c.diaPago = 'Lunes';
  c.tipo = uno(['', 'ruta', 'convenio']);
  return c;
}
function casoAlAzar() {
  const ahora = instante();
  const r = azar();
  const op = r < 0.3 ? 'cobroRapido' : r < 0.6 ? 'registrarPago' : r < 0.73 ? 'togglePago'
    : r < 0.85 ? 'crearCompromiso' : r < 0.94 ? 'cerrarCompromiso' : 'reabrirCompromiso';
  const caso = { op, ahora };
  if (op === 'cobroRapido' || op === 'registrarPago' || op === 'togglePago') {
    const k = '-N' + entre(100000, 999999).toString(36);
    const db = {};
    for (let i = 0; i < entre(0, 3); i++) db['-Otro' + i] = cliente(ahora);
    if (azar() < 0.95) db[k] = cliente(ahora);
    caso.db = db; caso.k = k;
    caso.dom = {};
    if (azar() < 0.5) caso.dom['hbtn-' + k] = { disabled: false, textContent: '💰 Cobrar', innerHTML: '' };
    if (azar() < 0.6) caso.dom['pago-monto'] = { value: uno(['', '350', ' 1e3', '12abc', 'abc', '0', '-0', 'Infinity', '304', '.5', '1.2.3', '  20', '304.50']) };
    if (azar() < 0.5) caso.dom['pago-nota'] = { value: uno(['', 'nota del modal', ' ']) };
    if (azar() < 0.5) caso.dom['btn-pago'] = { disabled: false };
    if (op === 'registrarPago') {
      caso.montoParam = uno([undefined, null, NaN, 304, 200, 500, 304.5, 0, -5, '304', '12abc', true, 420, 1250, 99.995]);
      caso.notaParam = uno([undefined, null, '', 'pagó en efectivo', ' x ', 0]);
    }
    if (op === 'togglePago') {
      const c = db[k]; const p = c ? (Number(c.pagosRealizados) || 0) : 0;
      caso.num = uno([p - 2, p - 1, p, p + 1, p + 1, p + 2, 0, -1, 1, 2.5, String(p + 1), p + 1]);
    }
  } else if (op === 'crearCompromiso') {
    const d = {};
    const pon = (k, v) => { if (v !== undefined) d[k] = v; };
    pon('clienteKey', uno(['-Nabc123', '-Nabc123', ' -Nxyz ', '', undefined, 12345]));
    pon('tipo', uno(['pago', 'pago', 'nota', 'otro', undefined]));
    pon('fecha', uno(['2026-09-30', '2026-09-30', ' 2026-10-01 ', '', undefined]));
    pon('hora', uno(['', '10:00', ' 9:30 ', undefined, null, ' ']));
    pon('monto', uno(['1,050', '$1,050.50', '0.4', '0.5', '1.2.3', '.5', '', undefined, null, 0, 1050, 1e-7, 1e21, '9'.repeat(400), 'abc', '2.5', '304', 99.995]));
    pon('nota', uno(['', ' me trae el comprobante ', undefined, 'pagará el jueves']));
    caso.datos = d;
  } else {
    caso.key = uno(['-Nabc123', '-Nq9', 'a.b', 'x/y', '', undefined, 5, 'con#gato', ' espacio ']);
    if (op === 'cerrarCompromiso') caso.estado = uno(['cumplido', 'incumplido', 'vencido', 'pendiente', 'otro', undefined, 1, 'cumplido']);
  }
  return caso;
}

// ════════════════════════════════════════════════════════════════════
// LOS CASOS FIJOS DE EscriturasTest
// ════════════════════════════════════════════════════════════════════
// Instantes a salvo de la tabla de zonas del CI: el horario de verano de
// Monterrey existía en 2021 en TODAS las tablas y en enero no aplica en
// ninguna. Los de 2026 cerca de medianoche van en enero.
const F = {
  mediodia: REAL_DATE.UTC(2026, 8, 28, 18, 0, 0, 0),          // lunes 28-sep-2026, 12:00 en Monterrey
  casiMedianoche: REAL_DATE.UTC(2026, 0, 13, 5, 30, 0, 7),    // 12-ene-2026 23:30 en Monterrey, ya 13 en UTC
  verano2021: REAL_DATE.UTC(2021, 5, 16, 4, 30, 0, 250),      // 15-jun-2021 23:30 CDT (UTC−5), ya 16 en UTC
};
function casosFijos() {
  const K = '-NcobroFijo01';
  const base = extra => Object.assign({ nombre: 'Ana López', tipo: '', numeroPagos: 30, pagosRealizados: 20, cuotaSemanal: 304,
    historialPagos: [{ fecha: '21/9/2026', monto: 304, nota: '' }, { fecha: '14/9/2026', monto: 200, nota: 'Abono parcial', metodo: 'efectivo' }] }, extra);
  const cobro = (nombre, op, cli, extra, ahora) => Object.assign({ nombre, op, ahora: ahora ?? F.mediodia, db: cli === null ? {} : { [K]: cli }, k: K, dom: {} }, extra);
  const hueco = []; hueco[0] = { fecha: '7/9/2026', monto: 304, nota: '' }; hueco[2] = { fecha: '21/9/2026', monto: 304, nota: '' };
  return [
    cobro('cobroRapido normal', 'cobroRapido', base({})),
    cobro('cobroRapido casi medianoche', 'cobroRapido', base({}), {}, F.casiMedianoche),
    cobro('cobroRapido verano 2021', 'cobroRapido', base({}), {}, F.verano2021),
    cobro('cobroRapido sin pagos ni historial, cuota con centavos', 'cobroRapido', base({ pagosRealizados: undefined, historialPagos: undefined, cuotaSemanal: 304.5 })),
    cobro('cobroRapido ya liquidado', 'cobroRapido', base({ pagosRealizados: 30 })),
    cobro('cobroRapido de ruta sin cuota (Firebase lo rechaza)', 'cobroRapido', base({ tipo: 'ruta', cuotaSemanal: undefined, numeroPagos: undefined })),
    cobro('cobroRapido cliente que no está', 'cobroRapido', null),
    cobro('cobroRapido historial como objeto', 'cobroRapido', base({ historialPagos: { 2: { fecha: '21/9/2026', monto: 304 }, 0: { fecha: '7/9/2026', monto: 304 }, '-Nx': { fecha: '1/9/2026', monto: 1 } } })),
    cobro('cobroRapido historial con hueco (Firebase lo rechaza)', 'cobroRapido', base({ historialPagos: hueco })),
    cobro('cobroRapido pagos guardados como texto', 'cobroRapido', base({ pagosRealizados: '3' })),
    cobro('togglePago marca el siguiente', 'togglePago', base({}), { num: 21 }),
    cobro('togglePago desmarca', 'togglePago', base({ pagosRealizados: 2 }), { num: 2 }),
    cobro('togglePago desmarca el primero', 'togglePago', base({ pagosRealizados: 2 }), { num: 1 }),
    cobro('togglePago fuera de orden', 'togglePago', base({}), { num: 23 }),
    cobro('registrarPago la cuota', 'registrarPago', base({}), { montoParam: 304, notaParam: null }),
    cobro('registrarPago abono parcial', 'registrarPago', base({}), { montoParam: 200, notaParam: '' }),
    cobro('registrarPago pago extra', 'registrarPago', base({}), { montoParam: 500, notaParam: null }),
    cobro('registrarPago distinto con nota', 'registrarPago', base({}), { montoParam: 200, notaParam: 'pagó la esposa' }),
    cobro('registrarPago monto del modal', 'registrarPago', base({}), { dom: { 'pago-monto': { value: ' 350.50' }, 'pago-nota': { value: 'del modal' } } }),
    cobro('registrarPago modal vacío cae a la cuota', 'registrarPago', base({}), { montoParam: NaN, notaParam: null, dom: { 'pago-monto': { value: '' } } }),
    cobro('registrarPago en cero', 'registrarPago', base({}), { montoParam: 0, notaParam: '' }),
    cobro('registrarPago ya liquidado', 'registrarPago', base({ pagosRealizados: 30 }), { montoParam: 304, notaParam: '' }),
    cobro('registrarPago cuota como texto', 'registrarPago', base({ cuotaSemanal: '304' }), { montoParam: 304, notaParam: '' }),
    { nombre: 'crearCompromiso de pago', op: 'crearCompromiso', ahora: F.casiMedianoche,
      datos: { clienteKey: ' -NcobroFijo01 ', tipo: 'pago', fecha: '2026-01-15', hora: '10:30', monto: '$1,050.50', nota: '  el jueves  ' } },
    { nombre: 'crearCompromiso nota sin hora', op: 'crearCompromiso', ahora: F.mediodia,
      datos: { clienteKey: '-NcobroFijo01', tipo: 'nota', fecha: '2026-09-30', hora: '  ', monto: '500', nota: 'está después de las 6' } },
    { nombre: 'crearCompromiso monto ilegible', op: 'crearCompromiso', ahora: F.verano2021,
      datos: { clienteKey: '-NcobroFijo01', tipo: 'pago', fecha: '2021-06-16', monto: 'abc' } },
    { nombre: 'crearCompromiso monto 0.5 redondea a 1', op: 'crearCompromiso', ahora: F.mediodia,
      datos: { clienteKey: '-NcobroFijo01', fecha: '2026-09-30', monto: '0.5' } },
    { nombre: 'crearCompromiso sin fecha', op: 'crearCompromiso', ahora: F.mediodia, datos: { clienteKey: '-NcobroFijo01', fecha: '  ' } },
    { nombre: 'cerrarCompromiso cumplido', op: 'cerrarCompromiso', ahora: F.casiMedianoche, key: '-NcmpFijo', estado: 'cumplido' },
    { nombre: 'cerrarCompromiso incumplido', op: 'cerrarCompromiso', ahora: F.verano2021, key: '-NcmpFijo', estado: 'incumplido' },
    { nombre: 'cerrarCompromiso estado inválido', op: 'cerrarCompromiso', ahora: F.mediodia, key: '-NcmpFijo', estado: 'hecho' },
    { nombre: 'cerrarCompromiso clave con punto', op: 'cerrarCompromiso', ahora: F.mediodia, key: 'a.b', estado: 'vencido' },
    { nombre: 'reabrirCompromiso', op: 'reabrirCompromiso', ahora: F.mediodia, key: '-NcmpFijo' },
  ];
}
// Las piezas, con el valor que da JS de verdad.
const PIEZAS = {
  numeros: [0, 4, 304, 304.5, 1000, 1250.75, 0.1 + 0.2, 99.995, 1e21, 1.5e21, 1e-7, 1.5e-6, 123456789012345680000, -1250, 0.000001],
  flotantes: ['', '350', ' 1e3x', '1.e5', '.e5', '-.5', '12abc', 'abc', 'Infinityx', '-Infinity', ' 　 20', '0x1A', '1.2.3'],
  numerosDeTexto: ['', ' 12 ', '0x1A', '0b101', '0o17', '12abc', '1e3', '-Infinity', '  5 ﻿', '.5', '5.', '+-5'],
  recortes: ['  a b  ', ' x　', '﻿ y ', '​z', '\u0085w', '᠎v'],
  instantes: [F.mediodia, F.casiMedianoche, F.verano2021, 0, -1, 1e12, REAL_DATE.UTC(2024, 1, 29, 23, 59, 59, 999)],
  isoRaros: [253402300800000, -62198755200001, -62167219200000],   // años 10000, −1 y 0: solo ISO
};

// ════════════════════════════════════════════════════════════════════
// PROCESO HIJO: una zona horaria
// ════════════════════════════════════════════════════════════════════
async function hija() {
  const hechos = [], fallos = [];
  const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push((ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '\n      ' + detalle : ''));
  const CON = contexto('con'), SINC = contexto('sin'), ROTO = contexto('roto');

  // ── Los casos fijos (salen también para EscriturasTest) ──
  const fijos = [];
  for (const caso of casosFijos()) {
    const r = await CON.correr(caso, 'anota');
    const esp = r.espejos[0];
    const entrada = esp ? JSON.parse(esp.entradaJson) : CON.entradaSupuesta(caso);
    const esperado = esp ? JSON.parse(esp.resultadoJson) : null;
    const port = k_calcular(clonar(entrada), OFF);
    const dif = esperado ? k_primeraDiferencia(esperado, port) : (String(port.tipo).startsWith('nada') ? null : 'JS no escribe y el port sí: ' + JSON.stringify(port));
    fijos.push({ nombre: caso.nombre, entrada, esperado, port, dif });
  }
  if (JUNIT) {
    const piezas = {
      numeros: PIEZAS.numeros.map(n => [n, String(n)]),
      // NaN e Infinity no sobreviven al JSON entre procesos: viajan como texto.
      flotantes: PIEZAS.flotantes.map(s => [s, String(parseFloat(s))]),
      numerosDeTexto: PIEZAS.numerosDeTexto.map(s => [s, String(Number(s))]),
      recortes: PIEZAS.recortes.map(s => [s, s.trim()]),
      instantes: PIEZAS.instantes.map(ms => [ms, new REAL_DATE(ms).toISOString(), new REAL_DATE(ms).toLocaleDateString('es-MX')]),
      isoRaros: PIEZAS.isoRaros.map(ms => [ms, new REAL_DATE(ms).toISOString()]),
      objeto: (() => { const pares = [['2', 'c'], ['b', 'x'], ['0', 'a'], ['10', 'd'], ['01', 'y'], ['1', 'b']]; return { pares, valores: Object.values(Object.fromEntries(pares)) }; })(),
    };
    console.log(JSON.stringify({ zona: HIJA, fijos, piezas }));
    return;
  }
  const malosFijos = fijos.filter(f => f.dif);
  comprueba(`[${HIJA}] casos fijos de EscriturasTest: ${fijos.length}, el port igual a JS en todos`, malosFijos.length === 0,
    malosFijos.slice(0, 3).map(f => f.nombre + ': ' + f.dif).join(' | '));
  const nadaFijos = fijos.filter(f => !f.esperado).length;
  comprueba(`[${HIJA}] …con ${fijos.length - nadaFijos} escrituras y ${nadaFijos} en que JS no escribe`, nadaFijos >= 8 && fijos.length - nadaFijos >= 20);

  // ── La reconstrucción SIN enganche es limpia ──
  {
    const malos = OPS.filter(op => SIN[op].quitadas !== (op === 'crearCompromiso' ? 1 : (op === 'cobroRapido' || op === 'togglePago' || op === 'registrarPago') ? 2 : 1)
      || SIN[op].metidas !== (op === 'crearCompromiso' ? 0 : 1) || /escrito|_espejo/.test(SIN[op].t));
    comprueba(`[${HIJA}] sin enganche: se quitan las líneas del espejo y el objeto vuelve a la llamada, en las seis`, malos.length === 0,
      malos.map(op => `${op}: ${SIN[op].quitadas} quitadas, ${SIN[op].metidas} metidas`).join(' | '));
  }

  // ── Miles de casos al azar ──
  const N = 10000;
  const cuenta = { casos: 0, escriben: 0, nada: 0, porOp: {} };
  const primero = {};
  const anota = (clave, texto) => { if (!primero[clave]) primero[clave] = texto; cuenta[clave] = (cuenta[clave] || 0) + 1; };
  const PLUGIN_ROTO = ['lanza', 'rechaza', 'ausente'];
  for (let i = 0; i < N; i++) {
    const caso = casoAlAzar();
    cuenta.casos++;
    const sin = await SINC.correr(caso, 'anota');
    const con = await CON.correr(caso, 'anota');
    const roto = await CON.correr(caso, PLUGIN_ROTO[i % 3]);
    const desc = () => JSON.stringify({ op: caso.op, k: caso.k, num: caso.num, montoParam: caso.montoParam, datos: caso.datos, key: caso.key, estado: caso.estado, ahora: caso.ahora });
    // 1 · conducta
    if (sin.conducta !== con.conducta) anota('conductaDistinta', desc() + '\n      sin: ' + sin.conducta.slice(0, 300) + '\n      con: ' + con.conducta.slice(0, 300));
    if (roto.conducta !== con.conducta) anota('conductaConPluginRoto', desc() + ' plugin ' + PLUGIN_ROTO[i % 3]);
    if (con.trazas.length) anota('trazasSinFallo', desc() + ' ' + con.trazas.join(','));
    // 2 · espejo
    const escribe = con.escrituras.length > 0;
    cuenta.porOp[caso.op] = cuenta.porOp[caso.op] || { escriben: 0, nada: 0 };
    if (escribe) {
      cuenta.escriben++; cuenta.porOp[caso.op].escriben++;
      if (con.escrituras.length !== 1 || con.espejos.length !== 1 || con.espejos[0].nombre !== 'escrituras') {
        anota('espejoNoLlega', desc() + ` escrituras ${con.escrituras.length} · espejos ${con.espejos.length}`);
        continue;
      }
      const js = JSON.parse(con.espejos[0].resultadoJson);
      const entrada = JSON.parse(con.espejos[0].entradaJson);
      if (JSON.stringify(js) !== JSON.stringify(con.escrituras[0])) anota('espejoNoEsLoEscrito', desc() + '\n      escrito: ' + JSON.stringify(con.escrituras[0]).slice(0, 200) + '\n      espejo: ' + con.espejos[0].resultadoJson.slice(0, 200));
      if (entrada.op !== caso.op || entrada.ahoraMs !== caso.ahora) anota('entradaMal', desc() + ' ' + con.espejos[0].entradaJson.slice(0, 200));
      const d = k_primeraDiferencia(js, k_calcular(entrada, OFF));
      if (d) anota('portDifiere', desc() + '\n      ' + d);
    } else {
      cuenta.nada++; cuenta.porOp[caso.op].nada++;
      if (con.espejos.length) anota('espejoSinEscritura', desc());
      const port = k_calcular(CON.entradaSupuesta(caso), OFF);
      if (!String(port.tipo).startsWith('nada')) anota('portEscribeDeMas', desc() + '\n      port: ' + JSON.stringify(port).slice(0, 300));
    }
  }
  const zona = `[${HIJA}]`;
  comprueba(`${zona} conducta: ${N} casos, mismas escrituras, avisos y botones con el enganche y sin él`, !cuenta.conductaDistinta,
    `${cuenta.conductaDistinta} distintos · ${primero.conductaDistinta}`);
  comprueba(`${zona} …y con el plugin que lanza, que rechaza o que no está`, !cuenta.conductaConPluginRoto,
    `${cuenta.conductaConPluginRoto} distintos · ${primero.conductaConPluginRoto}`);
  comprueba(`${zona} …y el espejo no dejó nada en la traza cuando nada falló`, !cuenta.trazasSinFallo, primero.trazasSinFallo);
  comprueba(`${zona} espejo: una llamada por escritura, con exactamente lo escrito y el instante del caso`,
    !cuenta.espejoNoLlega && !cuenta.espejoNoEsLoEscrito && !cuenta.entradaMal && !cuenta.espejoSinEscritura,
    [primero.espejoNoLlega, primero.espejoNoEsLoEscrito, primero.entradaMal, primero.espejoSinEscritura].filter(Boolean).join(' | '));
  comprueba(`${zona} port: ${cuenta.escriben} escrituras idénticas a JS según EspejoArbol`, !cuenta.portDifiere,
    `${cuenta.portDifiere} distintas · ${primero.portDifiere}`);
  comprueba(`${zona} port: en los ${cuenta.nada} casos en que JS no escribe, Kotlin dice «nada»`, !cuenta.portEscribeDeMas,
    `${cuenta.portEscribeDeMas} · ${primero.portEscribeDeMas}`);
  const flojas = Object.entries(cuenta.porOp).filter(([, v]) => v.escriben < 150 || v.nada < 40);
  comprueba(`${zona} …y la prueba ejerce las seis operaciones por los dos caminos: ` +
    Object.entries(cuenta.porOp).map(([op, v]) => `${op} ${v.escriben}/${v.nada}`).join(', '), flojas.length === 0 && Object.keys(cuenta.porOp).length === 6,
    JSON.stringify(flojas));

  // ── Prueba negativa: un enganche que lanza SÍ cambia la conducta ──
  {
    let vistos = 0, total = 0;
    for (const caso of casosFijos()) {
      const a = await CON.correr(caso, 'anota');
      if (!a.escrituras.length) continue;
      total++;
      const b = await ROTO.correr(caso, 'anota');
      if (a.conducta !== b.conducta) vistos++;
    }
    comprueba(`${zona} prueba negativa: un enganche que lanza dentro del try se ve en ${vistos} de ${total} escrituras`, total > 0 && vistos === total);
  }
  // ── Prueba negativa: una fecha con ceros (12/08/2026) no pasa ──
  {
    let vistos = 0, total = 0;
    for (const f of fijos) {
      // Solo los cobros que agregan un renglón con la fecha de hoy.
      const h0 = f.esperado && f.esperado.valor && f.esperado.valor.historialPagos;
      if (!Array.isArray(h0) || !h0.length || h0[h0.length - 1].fecha !== k_fechaLocal(f.entrada.ahoraMs, OFF)) continue;
      total++;
      const conCeros = ms => { const t = new REAL_DATE(ms + OFF(ms)); return String(t.getUTCDate()).padStart(2, '0') + '/' + String(t.getUTCMonth() + 1).padStart(2, '0') + '/' + t.getUTCFullYear(); };
      const nat = clonar(k_calcular(clonar(f.entrada), OFF));
      const h = nat.valor.historialPagos; h[h.length - 1].fecha = conCeros(f.entrada.ahoraMs);
      if (k_primeraDiferencia(f.esperado, nat)) vistos++;
    }
    comprueba(`${zona} prueba negativa: la fecha con ceros de Android se detecta en ${vistos} de ${total} cobros`, total > 5 && vistos === total);
  }

  // ── Las piezas, una por una, contra el operador real ──
  {
    const malos = [];
    const nums = [...PIEZAS.numeros, NaN, Infinity, -Infinity, -0, 5e-324, 1.7976931348623157e308];
    for (let i = 0; i < 20000; i++) nums.push(uno([1, -1]) * Math.round(azar() * 1e7) / uno([1, 10, 100, 1000, 1e6, 1e9, 1e15, 1e-3, 1e-12]) * uno([1, 1, 1e20, 1e-20]));
    for (const n of nums) if (k_numeroJs(n) !== String(n)) malos.push(`${n}: JS ${String(n)} · port ${k_numeroJs(n)}`);
    comprueba(`${zona} String(número): ${nums.length} números iguales`, !malos.length, malos.slice(0, 4).join(' | '));
  }
  const alfabeto = [...'  \t　﻿ \u0085​0123456789.eE+-xXobInfinityacz,$'];
  const cadena = () => Array.from({ length: entre(0, 8) }, () => uno(alfabeto)).join('');
  {
    const malos = [];
    const iguales = (a, b) => Object.is(a, b) || (a === b);
    for (let i = 0; i < 30000; i++) {
      const s = i < PIEZAS.flotantes.length ? PIEZAS.flotantes[i] : cadena();
      if (!iguales(k_parseFloatJs(s), parseFloat(s))) malos.push(`parseFloat(${JSON.stringify(s)}): JS ${parseFloat(s)} · port ${k_parseFloatJs(s)}`);
      if (!iguales(k_textoANumero(s), Number(s))) malos.push(`Number(${JSON.stringify(s)}): JS ${Number(s)} · port ${k_textoANumero(s)}`);
      if (k_recortarJs(s) !== s.trim()) malos.push(`trim(${JSON.stringify(s)})`);
    }
    for (const s of [...PIEZAS.numerosDeTexto, ...PIEZAS.recortes]) {
      if (!iguales(k_textoANumero(s), Number(s))) malos.push(`Number(${JSON.stringify(s)})`);
      if (k_recortarJs(s) !== s.trim()) malos.push(`trim(${JSON.stringify(s)})`);
    }
    comprueba(`${zona} parseFloat, Number y trim: 30,000 cadenas raras iguales`, !malos.length, malos.slice(0, 4).join(' | '));
  }
  {
    // Operadores sobre los tipos que llegan de Firebase y de la pantalla.
    // Kotlin null = undefined de JS.
    const valores = [undefined, 0, 1, 3, 30, 304, 304.5, -5, NaN, '', '3', '30', '304', 'abc', ' 12 ', '0x1A', true, false, [], [5], [1, 2], {}, 2.5, '2.5', '31'];
    const malos = [];
    const aK = v => v === undefined ? null : v;
    const mismo = (a, b) => (typeof a === 'number' && typeof b === 'number') ? Object.is(a + 0, b + 0) || (a === b) : a === b;
    for (const a of valores) for (const b of valores) {
      if (k_menor(aK(a), aK(b)) !== (a < b)) malos.push(`${JSON.stringify(a)} < ${JSON.stringify(b)}`);
      if (k_menorOIgual(aK(a), aK(b)) !== (a <= b)) malos.push(`${JSON.stringify(a)} <= ${JSON.stringify(b)}`);
      if (k_mayorOIgual(aK(a), aK(b)) !== (a >= b)) malos.push(`${JSON.stringify(a)} >= ${JSON.stringify(b)}`);
      if (k_estrictoIgual(aK(a), aK(b)) !== (a === b)) malos.push(`${JSON.stringify(a)} === ${JSON.stringify(b)}`);
      if (typeof b !== 'object' && !mismo(k_suma(aK(a), aK(b)), a + b)) malos.push(`${JSON.stringify(a)} + ${JSON.stringify(b)}: JS ${a + b} · port ${k_suma(aK(a), aK(b))}`);
      if (typeof a !== 'object' && !mismo(k_resta(aK(a), 1), a - 1)) malos.push(`${JSON.stringify(a)} - 1`);
      if (!mismo(k_aNumero(aK(a)), Number(a))) malos.push(`Number(${JSON.stringify(a)})`);
      if (!Number.isNaN(k_aNumero(aK(a))) !== !isNaN(a)) malos.push(`isNaN(${JSON.stringify(a)})`);
      if (k_o(aK(a), 'x') !== (a || 'x') && !(Number.isNaN(a))) malos.push(`${JSON.stringify(a)} || 'x'`);
      if (a !== undefined && typeof a !== 'object' && k_textoJs(a) !== String(a)) malos.push(`String(${JSON.stringify(a)})`);
    }
    const lista = ['a', 'b', 'c', 'd', 'e'];
    for (const fin of [-7, -5, -2, -1, -0.5, 0, 0.5, 1, 2.9, 5, 9, NaN, Infinity, -Infinity])
      if (JSON.stringify(k_rebanada(lista, fin)) !== JSON.stringify(lista.slice(0, fin))) malos.push(`slice(0, ${fin})`);
    comprueba(`${zona} <, <=, >=, ===, +, -, ||, Number y slice: ${valores.length ** 2} pares iguales a JS`, !malos.length, malos.slice(0, 5).join(' | '));
  }
  {
    // getHist real contra k_historial, con lo que cruza el puente (JSON).
    const getHist = vm.runInNewContext('(' + recortar(html, 'function getHist(c)') + ')');
    const malos = [];
    for (let i = 0; i < 3000; i++) {
      const c = cliente(T0 + Math.floor(azar() * (T1 - T0)));
      const js = JSON.stringify(getHist(c).map(x => x === undefined ? null : x));
      const port = JSON.stringify(k_historial(clonar({ h: c.historialPagos }).h ?? null));
      if (js !== port) malos.push(js.slice(0, 80) + ' · ' + port.slice(0, 80));
    }
    comprueba(`${zona} getHist: 3,000 historiales (arreglo, objeto con índices, con hueco, texto) iguales`, !malos.length, malos.slice(0, 3).join(' | '));
  }
  {
    // Las dos fechas, contra el Date de verdad EN ESTA ZONA.
    const malos = [];
    const ms = [...PIEZAS.instantes];
    for (const t of PIEZAS.isoRaros) if (k_isoUtc(t) !== new REAL_DATE(t).toISOString()) malos.push(`${t}: ISO JS ${new REAL_DATE(t).toISOString()} · port ${k_isoUtc(t)}`);
    for (let i = 0; i < 40000; i++) ms.push(instante() + (azar() < 0.2 ? entre(-5e12, 5e12) : 0));
    for (const t of ms) {
      const d = new REAL_DATE(t);
      if (k_fechaLocal(t, OFF) !== d.toLocaleDateString('es-MX')) malos.push(`${t}: JS ${d.toLocaleDateString('es-MX')} · port ${k_fechaLocal(t, OFF)}`);
      if (k_isoUtc(t) !== d.toISOString()) malos.push(`${t}: JS ${d.toISOString()} · port ${k_isoUtc(t)}`);
    }
    comprueba(`${zona} fechas: ${ms.length} instantes, D/M/AAAA local e ISO en UTC iguales (cerca de medianoche, 2021 con verano, años raros)`,
      !malos.length, malos.slice(0, 4).join(' | '));
  }
  // ── El comparador ve una diferencia plantada ──
  {
    const js = { tipo: 'update', ruta: 'clientes/-N1', valor: { pagosRealizados: 21, historialPagos: [{ fecha: '28/9/2026', monto: 304, nota: '' }] } };
    const nat = clonar(js); nat.valor.historialPagos[0].fecha = '28/09/2026';
    comprueba(`${zona} el comparador dice dónde: historialPagos[0].fecha`,
      k_primeraDiferencia(js, nat) === 'valor.historialPagos[0].fecha: JS «28/9/2026» · nativo «28/09/2026»', k_primeraDiferencia(js, nat));
    comprueba(`${zona} …y «nada» contra una escritura se lee con el motivo`,
      /^tipo: JS «update» · nativo «nada: ya liquidó/.test(k_primeraDiferencia(js, { tipo: 'nada: ya liquidó todos sus pagos' }) || ''));
    comprueba(`${zona} …y 21 contra 21.0 no es diferencia`, k_primeraDiferencia({ a: 21 }, { a: 21.0 }) === null);
  }
  console.log(JSON.stringify({ zona: HIJA, hechos, fallos }));
}

// ════════════════════════════════════════════════════════════════════
// EscriturasTest.kt, generado con lo que devolvió el JS de producción
// ════════════════════════════════════════════════════════════════════
function kt(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') {
    if (Number.isNaN(v)) return 'Double.NaN';
    if (!isFinite(v)) return v > 0 ? 'Double.POSITIVE_INFINITY' : 'Double.NEGATIVE_INFINITY';
    if (Number.isInteger(v) && Math.abs(v) < 2 ** 53) return v + 'L';
    const s = String(v);
    return /[.e]/.test(s) ? s : s + '.0';
  }
  if (typeof v === 'string') return ktTexto(v);
  if (Array.isArray(v)) return 'l(' + v.map(kt).join(', ') + ')';
  return 'm(' + Object.entries(v).map(([k, x]) => ktTexto(k) + ' to ' + kt(x)).join(', ') + ')';
}
/** Un Double de Kotlin a partir del String(n) de JS: "NaN", "-Infinity", "304" → 304.0, "1e+21". */
function ktDoble(t) {
  if (t === 'NaN') return 'Double.NaN';
  if (t === 'Infinity') return 'Double.POSITIVE_INFINITY';
  if (t === '-Infinity') return 'Double.NEGATIVE_INFINITY';
  if (String(Number(t)) !== t) throw new Error('número raro para la prueba: ' + t);
  return /[.e]/.test(t) ? t : t + '.0';
}
function ktTexto(s) {
  let o = '"';
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (ch === '"') o += '\\"';
    else if (ch === '\\') o += '\\\\';
    else if (ch === '$') o += '\\$';
    else if (c >= 0x20 && c < 0x7F) o += ch;
    else for (const u of ch.split('')) o += '\\u' + u.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0');
  }
  return o + '"';
}
function generarTest(porZona) {
  const [mty, utc] = ZONAS.map(z => porZona[z]);
  const casos = mty.fijos.map((f, i) => {
    const u = utc.fijos[i];
    if (JSON.stringify(f.entrada) !== JSON.stringify(u.entrada)) throw new Error('la entrada de «' + f.nombre + '» cambia con la zona');
    const nombre = 'caso' + String(i + 1).padStart(2, '0') + '_' + f.nombre.normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => c ? c.toUpperCase() : '');
    return `
    /** ${f.nombre} */
    @Test fun ${nombre}() = revisar(
        ${ktTexto(f.nombre)},
        ${kt(f.entrada)},
        mty = ${kt(f.esperado)},
        utc = ${kt(u.esperado)},
    )
`;
  }).join('');
  const p = mty.piezas, pu = utc.piezas;
  return `package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * EscriturasTest — lo que JS escribe al cobrar y con los compromisos
 * (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ARCHIVO GENERADO. No se edita a mano:
 *
 *     node herramientas/espejo-escrituras.mjs --junit > native-plugins/nucleo/test/mx/controla/convau/EscriturasTest.kt
 *
 * LOS ESPERADOS NO LOS ESCRIBIÓ NADIE. Salen de ejecutar las funciones
 * de producción (window.cobroRapido, togglePago y registrarPago de
 * index.html; crearCompromiso, cerrarCompromiso y reabrirCompromiso de
 * compromisos.js) con un Firebase simulado, en un proceso con
 * TZ=America/Monterrey y otro con TZ=UTC. La ENTRADA de cada caso es la
 * que JS le manda al espejo (_espejoEscritura) justo después de
 * escribir: la misma que recibe Escrituras.calcular en el teléfono.
 * \`null\` como esperado = JS no escribe nada (y Kotlin tiene que decir
 * «nada»).
 *
 * Los instantes están a salvo de la tabla de zonas del CI: casi
 * medianoche en enero de 2026 (sin horario de verano en ninguna tabla)
 * y en junio de 2021 (con horario de verano en todas).
 *
 * Si falla, el mensaje dice la ruta exacta de la primera diferencia
 * (EspejoArbol), no un "expected true but was false".
 */
class EscriturasTest {

    private fun m(vararg p: Pair<String, Any?>): Map<String, Any?> = linkedMapOf(*p)
    private fun l(vararg x: Any?): List<Any?> = listOf(*x)

    private fun zona(id: String): TimeZone {
        val z = TimeZone.getTimeZone(id)
        assertEquals("la JVM no conoce la zona $id", id, z.id)
        return z
    }

    private fun revisar(nombre: String, entrada: Map<String, Any?>, mty: Map<String, Any?>?, utc: Map<String, Any?>?) {
        for ((id, esperado) in listOf("America/Monterrey" to mty, "UTC" to utc)) {
            val r = Escrituras.calcular(entrada, zona(id))
            if (esperado == null) {
                assertTrue("$nombre [$id]: JS no escribe y Kotlin dio \${r["tipo"]}", (r["tipo"] as String).startsWith("nada"))
            } else {
                assertNull("$nombre [$id]", EspejoArbol.primeraDiferencia(esperado, r))
            }
        }
    }
${casos}
    /** String(n) de JS. */
    @Test fun numeroComoTextoDeJs() {
${p.numeros.map(([n, s]) => `        assertEquals(${ktTexto(s)}, Escrituras.numeroJs(${ktDoble(String(n))}))`).join('\n')}
    }

    /** parseFloat(s) de JS. */
    @Test fun parseFloatDeJs() {
${p.flotantes.map(([s, n]) => `        assertEquals(${ktTexto(s)}, ${ktDoble(n)}, Escrituras.parseFloatJs(${ktTexto(s)}), 0.0)`).join('\n')}
    }

    /** Number(s) de JS. */
    @Test fun textoANumeroDeJs() {
${p.numerosDeTexto.map(([s, n]) => `        assertEquals(${ktTexto(s)}, ${ktDoble(n)}, Escrituras.textoANumero(${ktTexto(s)}), 0.0)`).join('\n')}
    }

    /** s.trim() de JS: NBSP, U+3000, BOM y separadores sí; U+200B, U+0085 y U+180E no. */
    @Test fun recorteDeJs() {
${p.recortes.map(([s, t]) => `        assertEquals(${ktTexto(t)}, Escrituras.recortarJs(${ktTexto(s)}))`).join('\n')}
    }

    /** toISOString() y toLocaleDateString('es-MX') en las dos zonas. */
    @Test fun fechasDeJs() {
${p.instantes.map(([ms, iso, loc], i) => `        assertEquals(${ktTexto(iso)}, Escrituras.isoUtc(${ms}L))
        assertEquals(${ktTexto(loc)}, Escrituras.fechaLocal(${ms}L, zona("America/Monterrey")))
        assertEquals(${ktTexto(pu.instantes[i][2])}, Escrituras.fechaLocal(${ms}L, zona("UTC")))`).join('\n')}
${p.isoRaros.map(([ms, iso]) => `        assertEquals(${ktTexto(iso)}, Escrituras.isoUtc(${ms}L))`).join('\n')}
    }

    /** Object.values: los índices primero y en orden, aunque el mapa llegue revuelto (así llegará del SDK nativo). */
    @Test fun historialComoObjetoEnElOrdenDeJs() {
        val revuelto = linkedMapOf<String, Any?>(${p.objeto.pares.map(([k, v]) => ktTexto(k) + ' to ' + ktTexto(v)).join(', ')})
        assertEquals(${kt(p.objeto.valores)}, Escrituras.historial(revuelto))
    }

    /** El interruptor y los estados que comparte con compromisos.js. */
    @Test fun interruptorYEstados() {
        assertTrue("el espejo de escrituras está apagado", Escrituras.ACTIVO)
        assertEquals(listOf("pendiente", "cumplido", "incumplido", "vencido"), Escrituras.ESTADOS)
    }
}
`;
}

// ════════════════════════════════════════════════════════════════════
// PROCESO PADRE: una hija por zona, el cableado y el reporte
// ════════════════════════════════════════════════════════════════════
function correrHija(zona, junit) {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...(junit ? ['--junit'] : [])], {
    env: { ...process.env, TZ: zona, ESPEJO_ESCRITURAS_ZONA: zona }, encoding: 'utf8', maxBuffer: 1 << 28,
  });
  const ultima = (r.stdout || '').trim().split('\n').pop();
  try { return JSON.parse(ultima); } catch {
    throw new Error(`la hija de ${zona} no terminó bien (código ${r.status})\n${(r.stderr || '').slice(0, 2000)}\n${(r.stdout || '').slice(0, 2000)}`);
  }
}

function cableado() {
  const hechos = [], fallos = [];
  const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push((ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '\n      ' + detalle : ''));
  const ESCRITURA = {
    cobroRapido: /await update\(ref\(db,`clientes\/\$\{k\}`\),escrito\);/, togglePago: /await update\(ref\(db,`clientes\/\$\{k\}`\),escrito\);/,
    registrarPago: /await update\(ref\(db,`clientes\/\$\{k\}`\),escrito\);/, crearCompromiso: /const nuevo = await window\.push\(R, registro\);/,
    cerrarCompromiso: /await window\.update\(window\.ref\(window\.db, 'compromisos\/' \+ key\), escrito\);/,
    reabrirCompromiso: /await window\.update\(window\.ref\(window\.db, 'compromisos\/' \+ key\), escrito\);/,
  };
  const malos = [];
  for (const op of OPS) {
    const l = FUN[op].split('\n');
    const iEsc = l.findIndex(x => ESCRITURA[op].test(x));
    const ganchos = l.map((x, i) => [x, i]).filter(([x]) => /_espejoEscritura\(|_espejoCmp\(/.test(x));
    if (iEsc < 0) { malos.push(op + ': no encuentro la escritura'); continue; }
    if (ganchos.length !== 1) { malos.push(op + ': ' + ganchos.length + ' enganches'); continue; }
    const [g, iG] = ganchos[0];
    if (iG !== iEsc + 1) malos.push(op + ': el enganche no va justo después del await de la escritura');
    if (/await|\.then/.test(g)) malos.push(op + ': el enganche se espera');
    if (!g.includes(`'${op}'`)) malos.push(op + ': el enganche no dice su operación');
    if (/Pago|Rapido/.test(op)) {
      const fotos = l.map((x, i) => [x, i]).filter(([x]) => /_espejoEscFoto\(/.test(x));
      if (fotos.length !== 1 || fotos[0][1] > iEsc || !/syncBadge\('sync'/.test(l[fotos[0][1] + 1])) malos.push(op + ': la foto de antes no va justo antes del syncBadge previo a la escritura');
    }
    if (!(op === 'crearCompromiso' ? /, registro\);$/ : /, ?escrito\);$/).test(g.trim())) malos.push(op + ': el enganche no manda el mismo objeto que se escribió');
  }
  comprueba('JS: un enganche por función, justo después del await de la escritura, sin await propio, con el objeto escrito', !malos.length, malos.join(' | '));
  const helper = recortar(html, 'function _espejoEscritura(op, foto, tipo, ruta, valor)') + recortar(html, 'function _espejoEscFoto(c, params)') + recortar(cmpJs, 'function _espejoCmp(');
  comprueba('JS: los dos ayudantes y el de compromisos.js van enteros en try/catch', (helper.match(/try\s*\{/g) || []).length === 3 && (helper.match(/catch\s*\(/g) || []).length === 3);
  const puerta = leer('native-plugins', 'firebase', 'java', 'mx', 'controla', 'convau', 'EspejosDesdeJs.kt');
  const rama = puerta.slice(puerta.indexOf('"escrituras" ->'));
  comprueba('EspejosDesdeJs: la rama "escrituras" compara con Escrituras.calcular, sin confirmar a los 3 s y con el interruptor',
    puerta.includes('"escrituras" ->') && /confirmar = false/.test(rama.slice(0, 600)) && /Escrituras\.calcular\(Espejos\.aArbol\(entrada\)\)/.test(rama.slice(0, 600)) &&
    /\.activo = Escrituras\.ACTIVO/.test(rama.slice(0, 600)));
  const estadosJs = JSON.parse(linea(cmpJs, /export const ESTADOS = \[[^\]]*\];/).replace(/^.*= /, '').replace(/;$/, '').replace(/'/g, '"'));
  comprueba('ESTADOS: los mismos en compromisos.js y en Escrituras.kt', JSON.stringify(estadosJs) === JSON.stringify(K_ESTADOS), estadosJs + ' · ' + K_ESTADOS);
  const activo = /const val ACTIVO = true/.test(KT);
  comprueba('Escrituras.ACTIVO = ' + activo + (activo ? ' (el espejo compara)' : ' — ¡APAGADO!'), true);
  return { hechos, fallos };
}

if (HIJA) {
  await hija();
} else if (JUNIT) {
  const porZona = {};
  for (const z of ZONAS) porZona[z] = correrHija(z, true);
  const malos = ZONAS.flatMap(z => porZona[z].fijos.filter(f => f.dif).map(f => `[${z}] ${f.nombre}: ${f.dif}`));
  if (malos.length) { console.error('El port difiere de JS en casos fijos; no se genera la prueba:\n' + malos.join('\n')); process.exit(1); }
  process.stdout.write(generarTest(porZona));
} else {
  const hechos = [], fallos = [];
  const c = cableado(); hechos.push(...c.hechos); fallos.push(...c.fallos);
  const porZona = {};
  for (const z of ZONAS) {
    const r = correrHija(z, false);
    hechos.push(...r.hechos); fallos.push(...r.fallos);
  }
  // EscriturasTest.kt al día
  {
    for (const z of ZONAS) porZona[z] = correrHija(z, true);
    const ruta = join(RAIZ, ...RUTA_TEST);
    const actual = existsSync(ruta) ? readFileSync(ruta, 'utf8') : '';
    let generado = '';
    try { generado = generarTest(porZona); } catch (err) { generado = 'ERROR ' + err.message; }
    const ok = actual === generado;
    (ok ? hechos : fallos).push((ok ? '  ✓ ' : '  ✗ ') + 'EscriturasTest.kt está al día con lo que da JS hoy' +
      (ok ? '' : '\n      regenerar: node herramientas/espejo-escrituras.mjs --junit > ' + RUTA_TEST.join('/')));
  }
  console.log('');
  console.log('  ── espejo de las escrituras (cobro y compromisos) ──');
  for (const h of hechos) console.log(h);
  for (const f of fallos) console.log(f);
  console.log('');
  console.log('════ comprobaciones: ' + (hechos.length + fallos.length) + ' · PROBLEMAS: ' + fallos.length + ' ════');
  console.log('');
  process.exit(fallos.length ? 1 : 0);
}
