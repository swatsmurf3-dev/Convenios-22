#!/usr/bin/env node
/**
 * espejo-escrituras.mjs — lo que JS escribe al cobrar y con los
 * compromisos, y Kotlin escribiéndolo, sin compilar (v417)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * Escrituras.kt calcula del lado nativo lo que escriben en Firebase
 * window.cobroRapido, window.togglePago y window.registrarPago
 * (www/index.html) y crearCompromiso, cerrarCompromiso y
 * reabrirCompromiso (www/compromisos.js). En el primer tramo solo se
 * comparaba (el espejo); en el segundo, Kotlin ESCRIBE lo suyo cuando
 * da idéntico (FirebaseNativePlugin.escribir) y JS cae al Web SDK si no.
 * Kotlin no se puede ejecutar aquí, así que este archivo:
 *
 *   1. TRANSCRIBE Escrituras.kt (con decidir) y EspejoArbol.kt a JS,
 *      línea por línea (funciones k_*).
 *   2. EJECUTA el código REAL —recortado de los archivos, no copiado—:
 *      las seis funciones, la puerta _escribirNativoOWeb, la memoria
 *      optimista y los DOS onValue de index.html, en un `vm` con el
 *      reloj fijo y
 *        · un Firebase Web simulado: un árbol como el de Firebase que
 *          rechaza lo mismo que el SDK 10.12.2, avisa EN EL ACTO a los
 *          onValue con val() (orden de claves y regla de arreglos) y
 *          contesta según la red: ok, el servidor rechaza, sin señal;
 *        · un plugin simulado cuyo escribir() decide con el Kotlin
 *          transcrito, en todos sus casos: escribe, difiere, sin sesión
 *          nativa, apagado, el puente lanza o rechaza, falla al
 *          confirmar, no hay plugin, APK solo con espejo.
 *   3. Compara contra HEAD —el código de antes de la v417, reconstruido
 *      quitando la foto y la puerta— sobre miles de casos al azar y en
 *      DOS zonas horarias (Monterrey y UTC, cada una en su proceso):
 *        · RESPALDO: cuando Kotlin no escribe, el Web SDK recibe
 *          exactamente lo de HEAD, con los mismos mensajes, botones,
 *          valores de regreso y memoria de JS.
 *        · NATIVA: cuando Kotlin escribe, el Web SDK no recibe nada, lo
 *          escrito es lo que HEAD habría escrito, y mensajes, valores de
 *          regreso y memoria quedan como con el Web SDK (con red, con
 *          servidor que rechaza y sin señal).
 *        · DECISIÓN: Kotlin escribe en TODAS las que el Web SDK escribió
 *          y dice «rechazada» en las que el Web SDK rechaza.
 *        · ESPEJO: cada escritura se cuenta una sola vez; y con un APK
 *          sin escribir() el espejo del primer tramo sigue igual.
 *        · PIEZAS: cada verdad de JS del port (String(n), parseFloat,
 *          Number, trim, <, <=, >=, ===, +, slice, Object.values, las
 *          dos fechas) y la memoria optimista contra val() del SDK.
 *        · PRUEBAS NEGATIVAS: un enganche que lanza, no poner el cambio
 *          en memoria, dar por guardado sin confirmación y la fecha con
 *          ceros de Android se ven en todos los casos.
 *   4. Revisa el cableado de JS y de Kotlin, y que EscriturasTest.kt
 *      esté al día.
 *
 * LO QUE NO VE
 * ------------
 * El Kotlin en sí (tipos, API del SDK nativo): eso lo dicen
 * EscriturasTest y la compilación. Y la red de verdad: el orden en que
 * llega el eco del servidor al Web SDK frente a otras escrituras.
 *
 * LO QUE SE DEJA FUERA A PROPÓSITO (y por qué el teléfono no lo ve)
 * ----------------------------------------------------------------
 *  · montoParam ±Infinity: JSON lo vuelve null. Tampoco hay escritura
 *    que comparar: Firebase rechaza Infinity.
 *  · Una clave de compromiso null: los que llaman mandan texto.
 *  · Un null DE VERDAD dentro del historial (solo existe si la cartera
 *    se leyó del caché local y trae un hueco): desde la v421 getHist y
 *    Escrituras.historial quitan los huecos, null o undefined.
 *
 * Uso:  node herramientas/espejo-escrituras.mjs           (5,000 casos × 11 escenarios por zona)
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
const nada = (motivo, rechazo) => ({ que: 'Nada', motivo, rechazo: !!rechazo });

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
// Escrituras.decidir (segundo tramo): Kotlin escribe solo si da idéntico.
const K_ESCRIBIR_NATIVO = (() => {
  const m = KT.match(/const val ESCRIBIR_NATIVO = (true|false)/);
  if (!m) throw new Error('no se encontró ESCRIBIR_NATIVO en Escrituras.kt');
  return m[1] === 'true';
})();
function k_decidir(entrada, deJs, off) {
  if (!K_ESCRIBIR_NATIVO) return { que: 'Apagado' };
  const r = k_resolver(entrada, off);
  if (r.que === 'Nada' && r.rechazo) return { que: 'Rechazada', motivo: r.motivo };
  const arbol = k_aArbol(r);
  const dif = k_primeraDiferencia(deJs, arbol);
  if (r.que === 'Actualiza' || r.que === 'Agrega') return dif == null ? { que: 'Escribir', escritura: r, arbol } : { que: 'Difiere', detalle: dif, arbol };
  return { que: 'Difiere', detalle: dif != null ? dif : 'Kotlin no escribe: ' + r.motivo, arbol };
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
let NOTA_COMO_ANTES = false;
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
  // v421: con nota, «nota · Abono parcial» (antes «nota · »). NOTA_COMO_ANTES planta lo de antes.
  const etiqueta = k_menor(monto, cuota) ? 'Abono parcial' : 'Pago extra';
  const cola = !esDiferente ? '' : NOTA_COMO_ANTES ? (k_verdadero(nota) ? ' · ' : etiqueta) : (k_verdadero(nota) ? ' · ' : '') + etiqueta;
  hist.push(k_pago(k_fechaLocal(ahora, off), monto, k_suma(nota, cola)));
  return k_escribirCliente(k, { pagosRealizados: k_suma(p, 1), historialPagos: hist });
}
const k_pago = (fecha, monto, nota) => ({ fecha, monto, nota });
function k_escribirCliente(k, valor) {
  const ruta = 'clientes/' + k_textoJs(k);
  if (!k_rutaValida(ruta)) return nada('Firebase rechaza la ruta «' + ruta + '»', true);
  const malo = k_valorRechazado(valor, '');
  if (malo != null) return nada('Firebase rechaza el valor: ' + malo, true);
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
  return out.filter(x => x != null);   // v421: sin los huecos, como getHist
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
  if (!k_rutaValida(ruta)) return nada('Firebase rechaza la ruta «' + ruta + '»', true);
  return { que: 'Actualiza', ruta, valor: { estado, cerradoEn: k_isoUtc(ahora) } };
}
function k_reabrirCompromiso(key) {
  const ruta = 'compromisos/' + k_textoJs(key);
  if (!k_rutaValida(ruta)) return nada('Firebase rechaza la ruta «' + ruta + '»', true);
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
 * HEAD: el código de antes de la v417, reconstruido del de hoy. Se
 * quita la foto del espejo, la puerta vuelve a ser la llamada de
 * siempre (`await _escribir…(…, () => LLAMADA)` → `await LLAMADA`) y el
 * objeto escrito vuelve a la llamada (`const escrito=X; await f(R,
 * escrito)` → `await f(R, X)`). Se comprobó una vez contra el commit de
 * la v416 (igual salvo espacios); si una edición futura rompe la forma,
 * la revisión de abajo lo dice en vez de comparar contra otra cosa.
 */
function sinEnganche(txt) {
  const lineas = txt.split('\n');
  const fotos = lineas.filter(l => /_espejoEscFoto\(/.test(l)).length;
  let t = lineas.filter(l => !/_espejoEscFoto\(/.test(l)).join('\n');
  let puertas = 0, metidas = 0;
  t = t.replace(/await _escribir(?:NativoOWeb|Cmp)\([^\n]*?\(\) ?=> ?([^\n]*)\);/g, (_, llamada) => { puertas++; return 'await ' + llamada + ';'; });
  t = t.replace(/const escrito ?= ?(\{.*\});\n(\s*)(await [^\n]*?), ?escrito\);/g, (_, obj, sangria, llamada) => {
    metidas++; return sangria + llamada + ', ' + obj + ');';
  });
  return { t, fotos, puertas, metidas };
}
const SIN = {};
for (const op of OPS) SIN[op] = sinEnganche(FUN[op]);

// Los dos onValue de index.html, recortados: el Firebase simulado los
// llama al escribir (como el evento local del Web SDK) y la escritura
// nativa los reusa por window._escOyente*. Así las dos rutas pasan por
// el MISMO código de repintado.
const OYENTES = [
  recortar(html, 'window._escOyenteClientes = snap=>') + ';',
  recortar(html, 'window._escOyenteCompromisos = snap=>') + ';',
].join('\n');
const CODIGO_COMUN = [
  recortar(html, 'function fmt(n)'),
  recortar(html, 'function getHist(c)'),
  linea(cmpJs, /export const ESTADOS = \[[^\]]*\];/).replace(/^export /, ''),
  recortar(cmpJs, 'function _refCompromisos()'),
  OYENTES,
].join('\n');
const CODIGO_NUEVO = [
  // El espejo (primer tramo)
  recortar(html, 'window._espejoNativo = function(nombre, entrada, resultado)') + ';',
  recortar(html, 'function _espejoEscFoto(c, params)'),
  recortar(html, 'function _espejoEscritura(op, foto, tipo, ruta, valor)'),
  linea(html, /window\._espejoEscritura = _espejoEscritura;/),
  recortar(cmpJs, 'function _espejoCmp('),
  recortar(cmpJs, 'async function _escribirCmp('),
  // Kotlin escribe (segundo tramo)
  linea(html, /const ESCRIBIR_NATIVO = (true|false);/),
  recortar(html, 'function _fbOrdenClaves(a, b)'),
  recortar(html, 'function _fbComoQueda(v)'),
  recortar(html, 'function _escAplicarLocal(tipo, ruta, valor, clave)'),
  recortar(html, 'async function _escNativa(op, foto, tipo, ruta, valor)'),
  recortar(html, 'async function _escribirNativoOWeb(op, foto, tipo, ruta, valor, web)'),
  linea(html, /window\._escribirNativoOWeb = _escribirNativoOWeb;/),
].join('\n');
const EXPONER = 'globalThis.__ops = { cobroRapido: window.cobroRapido, togglePago: window.togglePago, registrarPago: window.registrarPago, crearCompromiso, cerrarCompromiso, reabrirCompromiso };';
const conCambio = (texto, a, b) => { if (!texto.includes(a)) throw new Error('no se pudo armar una variante: falta ' + a); return texto.replace(a, b); };
const CODIGO = {
  head: [CODIGO_COMUN, ...OPS.map(op => SIN[op].t), EXPONER].join('\n'),
  hoy: [CODIGO_COMUN, CODIGO_NUEVO, ...OPS.map(op => FUN[op]), EXPONER].join('\n'),
  // Pruebas negativas: cada una rompe UNA cosa y la comparación tiene que verla.
  espejoLanza: [CODIGO_COMUN, conCambio(conCambio(CODIGO_NUEVO,
    'function _espejoEscritura(op, foto, tipo, ruta, valor){', '$& throw new Error("roto a propósito");'),
    'function _espejoCmp(op, params, ahoraMs, tipo, ruta, valor) {', '$& throw new Error("roto a propósito");'),
    ...OPS.map(op => FUN[op]), EXPONER].join('\n'),
  sinOptimista: [CODIGO_COMUN, conCambio(CODIGO_NUEVO,
    'const deshacer = _escAplicarLocal(tipo, ruta, valor, nat.clave);', 'const deshacer = null;'), ...OPS.map(op => FUN[op]), EXPONER].join('\n'),
  sinEsperar: [CODIGO_COMUN, conCambio(CODIGO_NUEVO,
    'try{ fin = await nat.FN.confirmacion({ id: nat.id }); }', 'try{ fin = { ok: true }; }'), ...OPS.map(op => FUN[op]), EXPONER].join('\n'),
};

// ════════════════════════════════════════════════════════════════════
// EL FIREBASE WEB SIMULADO
// ════════════════════════════════════════════════════════════════════
// Lo que rechaza sale del SDK Web 10.12.2 (el que importa index.html):
// ref() lanza con una ruta vacía o con . # $ [ ] o caracteres de
// control; update() y push() lanzan si el valor trae undefined, una
// función, NaN o ±Infinity, o una clave con . # $ / [ ]. Lanzan ANTES de
// tocar la red, y el catch del cobro lo cuenta como «Error al guardar».
//
// Guarda un árbol como el de Firebase (sin null ni vacíos, sin
// arreglos) y al escribir avisa EN EL ACTO a los onValue reales con
// val() — orden de claves de Firebase y la regla de arreglos —, solo si
// el valor cambió. Con la red:
//   ok        la promesa se cumple;
//   rechaza   el servidor la rechaza: se deshace, avisa y la promesa falla;
//   sinSenal  la promesa no termina nunca.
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
function aNodo(v) {
  if (v === null || v === undefined) return undefined;
  if (typeof v !== 'object') return v;
  const o = {}; let n = 0;
  for (const k of Object.keys(v)) { const x = aNodo(v[k]); if (x !== undefined) { o[k] = x; n++; } }
  return n ? o : undefined;
}
function enteroFb(k) { if (/^-?(0*)\d{1,10}$/.test(k)) { const n = Number(k); if (n >= -2147483648 && n <= 2147483647) return n; } return null; }
function ordenFb(a, b) {
  if (a === b) return 0;
  const x = enteroFb(a), y = enteroFb(b);
  if (x !== null) return y !== null ? (x - y === 0 ? a.length - b.length : x - y) : -1;
  if (y !== null) return 1;
  return a < b ? -1 : 1;
}
/** val() del SDK Web, transcrito de ChildrenNode.val. */
function valDe(n) {
  if (n === undefined) return null;
  if (typeof n !== 'object') return n;
  const obj = {}; let num = 0, max = 0, todos = true;
  for (const k of Object.keys(n).sort(ordenFb)) {
    obj[k] = valDe(n[k]); num++;
    if (todos && /^(0|[1-9]\d*)$/.test(k)) max = Math.max(max, Number(k)); else todos = false;
  }
  if (todos && max < 2 * num) { const a = []; for (const k in obj) a[k] = obj[k]; return a; }
  return obj;
}
function ponerEn(n, seg, i, nuevo) {
  if (i === seg.length) return nuevo;
  // LeafNode.updateChild: un vacío bajo una hoja la deja como estaba.
  if (n !== undefined && typeof n !== 'object' && nuevo === undefined) return n;
  const base = (n !== undefined && typeof n === 'object') ? { ...n } : {};
  const h = ponerEn(base[seg[i]], seg, i + 1, nuevo);
  if (h === undefined) delete base[seg[i]]; else base[seg[i]] = h;
  return Object.keys(base).length ? base : undefined;
}

/** Una forma canónica para comparar memorias: claves ordenadas, arreglos en su orden (un hueco sale null). */
function canonico(v) {
  if (v === undefined) return '(nada)';
  return JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x))
    ? Object.fromEntries(Object.keys(x).sort().map(c => [c, x[c]])) : x);
}

/** TimeZone.getOffset(ms) del proceso. */
const OFF = ms => -new REAL_DATE(ms).getTimezoneOffset() * 60000;

/**
 * EL PLUGIN SIMULADO. `modo`:
 *   soloEspejo         un APK sin escribir(): solo el espejo (primer tramo)
 *   kotlin             escribir() decide con el Kotlin transcrito (k_decidir)
 *   sinSesion          decide igual, pero sin sesión nativa
 *   difiere            dice «difiere» aunque Kotlin coincida
 *   apagado            Escrituras.ESCRIBIR_NATIVO = false
 *   lanza · rechazaPromesa   el puente falla al pedir
 *   confirmacionLanza  emite, pero el puente falla al confirmar
 *   ausente            sin Capacitor (el navegador)
 * La red la comparte con el Firebase Web simulado: ok · rechaza · sinSenal.
 */
function contexto(version) {
  const e = { ahora: 0, arbol: {}, dom: {}, log: [], trazas: [], web: [], nativas: [], espejos: [], pedidos: [],
    decisiones: [], comparadas: 0, confirmaciones: {}, nClave: 0, nId: 0, badge: [], red: 'ok', modo: 'kotlin' };
  class FakeDate extends REAL_DATE {
    constructor(...a) { if (a.length === 0) super(e.ahora); else super(...a); }
    static now() { return e.ahora; }
  }
  const siguienteClave = () => '-Nclave' + (e.nClave++);
  let sandbox = null;
  const avisar = (antes) => {
    for (const raiz of ['clientes', 'compromisos']) {
      const a = antes[raiz], b = e.arbol[raiz];
      if (JSON.stringify(valDe(a)) === JSON.stringify(valDe(b))) continue;   // sin cambio, Firebase no avisa
      const oyente = raiz === 'clientes' ? sandbox._escOyenteClientes : sandbox._escOyenteCompromisos;
      oyente({ val: () => valDe(e.arbol[raiz]) });
    }
  };
  const alServidor = (antes, resultado) => {
    if (e.red === 'sinSenal') return new Promise(() => {});
    if (e.red === 'rechaza') return new Promise((_, rechazar) => setImmediate(() => {
      const ahora = e.arbol; e.arbol = antes; avisar(ahora);
      rechazar(new Error('PERMISSION_DENIED: Permission denied'));
    }));
    return Promise.resolve(resultado);
  };
  const escribirWeb = (tipo, seg, cambios, ruta, valor) => {
    const antes = e.arbol;
    for (const [s, v] of cambios) e.arbol = ponerEn(e.arbol, s, 0, aNodo(v)) || {};
    const w = { tipo, ruta, valor: clonar(valor) };
    e.web.push(w); e.log.push(['escribe', JSON.stringify(w)]);
    avisar(antes);
    return antes;
  };
  sandbox = {
    Date: FakeDate, JSON, Math, Object, Array, String, Number, Promise, Error, isNaN, isFinite, parseFloat,
    console: { warn: (...a) => e.log.push(['warn', String(a[0])]), log() {}, error() {} },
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
      const seg = r.ruta.split('/').filter(Boolean);
      const antes = escribirWeb('update', seg, Object.keys(valores).map(k => [seg.concat(k.split('/').filter(Boolean)), valores[k]]), r.ruta, valores);
      return alServidor(antes, undefined);
    },
    push(r, valor) {
      if (valor !== undefined) validarDato(valor, r.ruta);
      const key = siguienteClave();
      const seg = r.ruta.split('/').filter(Boolean).concat(key);
      const antes = escribirWeb('push', seg, [[seg, valor]], r.ruta, valor);
      return alServidor(antes, { key });
    },
    // Lo que usan las funciones y los onValue
    syncBadge: (t, m) => { e.log.push(['badge', t, m]); e.badge = ['visible', t]; },
    renderHoy: () => e.log.push(['renderHoy']),
    _aviso: m => e.log.push(['aviso', m]),
    _confirmar: async m => { e.log.push(['confirmar', m]); return true; },
    alert: m => e.log.push(['alert', String(m)]),
    vibrarExito: () => e.log.push(['vibrarExito']),
    vibrarError: () => e.log.push(['vibrarError']),
    _fbMarcarOperacion: k => e.log.push(['operacion', k]),
    _traza: (donde) => e.trazas.push(donde),
    _guardarCacheCartera: () => e.log.push(['cache']),
    setTimeout: () => 0,
    _hoyEsNativa: () => true,
    _carteraEsNativa: () => true,
    _actualizarHoyNativa: () => e.log.push(['hoyNativa']),
    _abrirHoyNativaAlArrancar: () => e.log.push(['abrirHoy']),
    _actualizarCarteraNativa: () => e.log.push(['carteraNativa']),
    renderDash: () => e.log.push(['renderDash']),
    renderClientes: () => e.log.push(['renderClientes']),
    renderCalendar: () => e.log.push(['renderCalendar']),
    openModal: () => e.log.push(['openModal']),
    __compromisosCambiaron: () => e.log.push(['compromisosCambiaron']),
    _mk: null,
    document: {
      getElementById: id => {
        if (e.dom[id]) return e.dom[id];
        if (id === 'firebase-dot') return { classList: { add() {} } };
        if (id === 'sync-badge') return { classList: { contains: c => e.badge.includes(c) } };
        if (id === 'loading-screen') return { classList: { add() {} }, style: {} };
        if (id === 'modal-overlay') return { classList: { contains: () => true } };
        return null;
      },
      querySelector: () => ({ id: 'view-hoy' }),
    },
  };
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(CODIGO[version], ctx);

  const plugin = () => {
    if (e.modo === 'ausente') return undefined;
    const FN = {
      espejo(x) { e.espejos.push(x); return Promise.resolve(); },
    };
    if (e.modo !== 'soloEspejo') {
      FN.escribir = (pedido) => {
        e.pedidos.push(pedido);
        if (e.modo === 'lanza') throw new Error('plugin roto');
        if (e.modo === 'rechazaPromesa') return Promise.reject(new Error('puente caído'));
        if (e.modo === 'apagado') return Promise.resolve({ ok: false, apagado: true });
        const d = k_decidir(JSON.parse(pedido.entradaJson), JSON.parse(pedido.jsJson), OFF);
        e.decisiones.push(d);
        if (d.que === 'Rechazada') return Promise.resolve({ ok: false, rechazada: true, detalle: d.motivo });
        e.comparadas++;
        if (d.que === 'Difiere' || e.modo === 'difiere') return Promise.resolve({ ok: false, difiere: true, comparado: true, detalle: d.detalle || '' });
        if (e.modo === 'sinSesion') return Promise.resolve({ ok: false, sinSesion: true, comparado: true });
        const r = d.escritura;
        const clave = r.que === 'Agrega' ? siguienteClave() : undefined;
        e.nativas.push({ tipo: r.que === 'Agrega' ? 'push' : 'update', ruta: r.ruta, valor: clonar(r.valor) });
        const id = 'e' + (++e.nId);
        e.confirmaciones[id] = e.red === 'sinSenal' ? null
          : e.red === 'rechaza' ? { ok: false, error: 'Firebase: Permission denied (-3)' }
          : Object.assign({ ok: true, via: 'nativo' }, clave ? { clave } : {});
        return Promise.resolve(Object.assign({ emitida: true, id, comparado: true }, clave ? { clave } : {}));
      };
      FN.confirmacion = ({ id }) => {
        if (e.modo === 'confirmacionLanza') return Promise.reject(new Error('puente caído al confirmar'));
        const f = e.confirmaciones[id];
        if (f === null) return new Promise(() => {});
        return Promise.resolve(f || { ok: false, error: 'desconocida' });
      };
    }
    return { Plugins: { FirebaseNativePlugin: FN } };
  };

  return {
    e, ctx,
    async correr(caso, modo, red) {
      Object.assign(e, { ahora: caso.ahora, log: [], trazas: [], web: [], nativas: [], espejos: [], pedidos: [], decisiones: [],
        comparadas: 0, confirmaciones: {}, nClave: 0, nId: 0, badge: [], red: red || 'ok', modo });
      e.dom = structuredClone(caso.dom || {});
      e.arbol = aNodo({ clientes: caso.db || {}, compromisos: caso.cmp || {} }) || {};
      ctx.DB = valDe(e.arbol.clientes) || {};
      ctx._COMPROMISOS = valDe(e.arbol.compromisos) || {};
      ctx.Capacitor = plugin();
      const ops = ctx.__ops;
      let p;
      switch (caso.op) {
        case 'cobroRapido': p = ops.cobroRapido(caso.k); break;
        case 'togglePago': p = ops.togglePago(caso.k, caso.num); break;
        case 'registrarPago': p = ops.registrarPago(caso.k, caso.montoParam, caso.notaParam); break;
        case 'crearCompromiso': p = ops.crearCompromiso(caso.datos); break;
        case 'cerrarCompromiso': p = ops.cerrarCompromiso(caso.key, caso.estado); break;
        case 'reabrirCompromiso': p = ops.reabrirCompromiso(caso.key); break;
      }
      // Sin señal la función se queda esperando: se mira cómo va tras
      // unas vueltas del bucle, como la vería el gestor.
      let ret = '(esperando)';
      p.then(v => { ret = v === undefined ? '(undefined)' : v; }, err => { ret = '(lanzó) ' + err; });
      for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r));
      const sinEscribe = e.log.filter(x => x[0] !== 'escribe');
      return {
        ret, log: e.log.slice(), sinEscribe, dom: JSON.stringify(e.dom),
        conducta: JSON.stringify({ ret, log: e.log, dom: e.dom }),
        conductaSinEscribe: JSON.stringify({ ret: typeof ret === 'string' && ret.startsWith('-Nclave') ? '(clave)' : ret, log: sinEscribe, dom: e.dom }),
        memoria: canonico({ DB: ctx.DB, COMPROMISOS: ctx._COMPROMISOS }),
        web: e.web.slice(), nativas: e.nativas.slice(), espejos: e.espejos.slice(), pedidos: e.pedidos.slice(),
        decisiones: e.decisiones.slice(), comparadas: e.comparadas, trazas: e.trazas.slice(),
      };
    },
    /** La entrada que Kotlin habría recibido si JS hubiera escrito (para los casos en que no escribe). */
    entradaSupuesta(caso) {
      if (caso.op === 'crearCompromiso' || caso.op === 'cerrarCompromiso' || caso.op === 'reabrirCompromiso') {
        const params = caso.op === 'crearCompromiso' ? caso.datos : caso.op === 'cerrarCompromiso' ? { key: caso.key, estado: caso.estado } : { key: caso.key };
        return clonar({ op: caso.op, antes: null, params, ahoraMs: caso.ahora });
      }
      e.ahora = caso.ahora;
      const db = valDe(aNodo(caso.db || {})) || {};
      const params = caso.op === 'cobroRapido' ? { k: caso.k } : caso.op === 'togglePago' ? { k: caso.k, num: caso.num }
        : { k: caso.k, montoParam: caso.montoParam, notaParam: caso.notaParam,
            montoCampo: caso.dom && caso.dom['pago-monto'] ? caso.dom['pago-monto'].value : undefined,
            notaCampo: caso.dom && caso.dom['pago-nota'] ? caso.dom['pago-nota'].value : undefined };
      const foto = ctx._espejoEscFoto(db[caso.k], params);
      return clonar({ op: caso.op, antes: foto.antes, params: foto.params, ahoraMs: foto.ahoraMs });
    },
  };
}
// ════════════════════════════════════════════════════════════════════
// DATOS AL AZAR — con la forma y las trampas de la cartera real
// ════════════════════════════════════════════════════════════════════
let semilla = 20260929;
// mulberry32: el congruencial de espejo-hoy encadena sorteos seguidos
// (tras elegir «reabrir», la clave nunca salía inválida).
const azar = () => { semilla = (semilla + 0x6D2B79F5) | 0; let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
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
    // Un hueco de verdad: desde la v421 el cobro lo escribe compactado (antes Firebase lo rechazaba).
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
    caso.cmp = azar() < 0.5 ? {} : { '-Nviejo': { clienteKey: '-Nzz', tipo: 'nota', fecha: '2026-10-02', estado: 'pendiente', creadoEn: '2026-09-29T15:00:00.000Z' } };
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
    // Lo que ya había en compromisos/: a veces el mismo que se cierra, a
    // veces ya cerrado (reabrir lo cambia) o ya pendiente (reabrir no
    // cambia nada y Firebase no avisa).
    caso.cmp = {};
    if (azar() < 0.6 && typeof caso.key === 'string' && caso.key) caso.cmp[caso.key] = uno([
      { clienteKey: '-Nabc123', tipo: 'pago', fecha: '2026-09-30', monto: 500, nota: '', estado: 'pendiente', creadoEn: '2026-09-29T15:00:00.000Z' },
      { clienteKey: '-Nabc123', tipo: 'nota', fecha: '2026-09-30', nota: 'x', estado: 'cumplido', creadoEn: '2026-09-29T15:00:00.000Z', cerradoEn: '2026-09-30T15:00:00.000Z' },
      { estado: 'pendiente' },
    ]);
    if (azar() < 0.5) caso.cmp['-Notro'] = { clienteKey: '-Nzz', tipo: 'pago', fecha: '2026-10-02', estado: 'pendiente', creadoEn: '2026-09-29T15:00:00.000Z' };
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
    cobro('cobroRapido historial con hueco (v421: se escribe compactado)', 'cobroRapido', base({ historialPagos: hueco })),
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
const ESCENARIOS = [
  { modo: 'kotlin', red: 'ok' },
  { modo: 'kotlin', red: 'rechaza' },
  { modo: 'kotlin', red: 'sinSenal' },
  { modo: 'sinSesion', red: 'ok' },
  { modo: 'difiere', red: 'ok' },
  { modo: 'apagado', red: 'ok' },
  { modo: 'lanza', red: 'ok' },
  { modo: 'rechazaPromesa', red: 'ok' },
  { modo: 'confirmacionLanza', red: 'ok' },
  { modo: 'ausente', red: 'ok' },
  { modo: 'soloEspejo', red: 'ok' },
];

async function hija() {
  const hechos = [], fallos = [];
  const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push((ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '\n      ' + detalle : ''));
  const Z = `[${HIJA}]`;
  const HEAD = contexto('head'), HOY = contexto('hoy');

  // ── Los casos fijos (salen también para EscriturasTest) ──
  const fijos = [], decisiones = [];
  for (const caso of casosFijos()) {
    const r = await HOY.correr(caso, 'soloEspejo', 'ok');
    const esp = r.espejos[0];
    const entrada = esp ? JSON.parse(esp.entradaJson) : HOY.entradaSupuesta(caso);
    const esperado = esp ? JSON.parse(esp.resultadoJson) : null;
    const port = k_calcular(clonar(entrada), OFF);
    const dif = esperado ? k_primeraDiferencia(esperado, port) : (String(port.tipo).startsWith('nada') ? null : 'JS no escribe y el port sí: ' + JSON.stringify(port));
    fijos.push({ nombre: caso.nombre, entrada, esperado, port, dif });
    // Lo que JS le pide a escribir() y lo que Kotlin tiene que decidir:
    // escribir si el Web SDK escribió; «rechazada» si el Web SDK lanzó.
    const h = await HEAD.correr(caso, 'ausente', 'ok');
    const k = await HOY.correr(caso, 'kotlin', 'ok');
    if (k.pedidos.length) {
      const espera = h.web.length ? 'Escribir' : 'Rechazada';
      const js = JSON.parse(k.pedidos[0].jsJson);
      const ent = JSON.parse(k.pedidos[0].entradaJson);
      const d = k_decidir(ent, js, OFF);
      decisiones.push({ nombre: caso.nombre, entrada: ent, js, espera, dio: d.que });
    }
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
    console.log(JSON.stringify({ zona: HIJA, fijos, decisiones, piezas }));
    return;
  }
  const malosFijos = fijos.filter(f => f.dif);
  comprueba(`${Z} casos fijos de EscriturasTest: ${fijos.length}, el port igual a JS en todos`, malosFijos.length === 0,
    malosFijos.slice(0, 3).map(f => f.nombre + ': ' + f.dif).join(' | '));
  const nadaFijos = fijos.filter(f => !f.esperado).length;
  comprueba(`${Z} …con ${fijos.length - nadaFijos} escrituras y ${nadaFijos} en que JS no escribe`, nadaFijos >= 8 && fijos.length - nadaFijos >= 20);
  const malasDec = decisiones.filter(d => d.dio !== d.espera);
  comprueba(`${Z} …y decidir() da lo que toca en los ${decisiones.length} que llegan a escribir() (` +
    decisiones.filter(d => d.espera === 'Escribir').length + ' escribir, ' + decisiones.filter(d => d.espera === 'Rechazada').length + ' rechazadas)',
    !malasDec.length && decisiones.length >= 20, malasDec.map(d => `${d.nombre}: da ${d.dio}, toca ${d.espera}`).join(' | '));

  // ── La reconstrucción de HEAD es limpia ──
  {
    const esperado = op => ({ fotos: /Compromiso/.test(op) ? 0 : 1, puertas: 1, metidas: op === 'crearCompromiso' ? 0 : 1 });
    const malos = OPS.filter(op => { const x = SIN[op], y = esperado(op); return x.fotos !== y.fotos || x.puertas !== y.puertas || x.metidas !== y.metidas || /escrito|_espejo|_escribir/.test(x.t); });
    comprueba(`${Z} HEAD reconstruido: sin foto, la puerta vuelve a ser la llamada de siempre y el objeto vuelve a ella, en las seis`,
      !malos.length, malos.map(op => `${op}: ${JSON.stringify({ fotos: SIN[op].fotos, puertas: SIN[op].puertas, metidas: SIN[op].metidas })}`).join(' | '));
  }

  // ── Miles de casos al azar ──
  const N = 5000;
  const cuenta = { porOp: {}, porEscenario: {} };
  const primero = {};
  const anota = (clave, texto) => { if (!primero[clave]) primero[clave] = texto; cuenta[clave] = (cuenta[clave] || 0) + 1; };
  for (let i = 0; i < N; i++) {
    const caso = casoAlAzar();
    const desc = () => JSON.stringify({ op: caso.op, k: caso.k, num: caso.num, montoParam: caso.montoParam, datos: caso.datos, key: caso.key, estado: caso.estado, ahora: caso.ahora });
    const head = {};
    for (const red of ['ok', 'rechaza', 'sinSenal']) head[red] = await HEAD.correr(caso, 'ausente', red);
    const hOk = head.ok;
    const escribeHead = hOk.web.length > 0;
    cuenta.porOp[caso.op] = cuenta.porOp[caso.op] || { escriben: 0, nada: 0, nativas: 0 };
    cuenta.porOp[caso.op][escribeHead ? 'escriben' : 'nada']++;

    for (const s of ESCENARIOS) {
      const c = await HOY.correr(caso, s.modo, s.red);
      const nombre = s.modo + '/' + s.red;
      const ce = cuenta.porEscenario[nombre] = cuenta.porEscenario[nombre] || { nativas: 0, respaldo: 0 };
      const nativa = c.nativas.length > 0;
      ce[nativa ? 'nativas' : 'respaldo']++;
      if (nativa && s.modo === 'kotlin' && s.red === 'ok') cuenta.porOp[caso.op].nativas++;
      if (!nativa) {
        // RESPALDO: el Web SDK recibe exactamente lo de HEAD, y todo lo demás igual.
        const h = head[s.red];
        if (JSON.stringify(c.web) !== JSON.stringify(h.web)) anota('respaldoWebDistinto', nombre + ' ' + desc() + '\n      HEAD: ' + JSON.stringify(h.web).slice(0, 200) + '\n      hoy : ' + JSON.stringify(c.web).slice(0, 200));
        if (c.conducta !== h.conducta) anota('respaldoConducta', nombre + ' ' + desc() + '\n      HEAD: ' + h.conducta.slice(0, 300) + '\n      hoy : ' + c.conducta.slice(0, 300));
        if (c.memoria !== h.memoria) anota('respaldoMemoria', nombre + ' ' + desc());
      } else {
        // NATIVA: el Web SDK no recibe nada; Kotlin escribió lo que HEAD habría escrito;
        // mensajes, valores de regreso y memoria de JS como con el Web SDK.
        const h = head[s.modo === 'confirmacionLanza' ? 'rechaza' : s.red];
        if (c.web.length) anota('nativaYWeb', nombre + ' ' + desc());
        if (c.nativas.length !== 1 || !hOk.web.length || canonico(c.nativas[0]) !== canonico(hOk.web[0]))
          anota('nativaDistintaDeHead', nombre + ' ' + desc() + '\n      HEAD: ' + canonico(hOk.web[0]).slice(0, 250) + '\n      Kotlin: ' + canonico(c.nativas[0]).slice(0, 250));
        if (c.conductaSinEscribe !== h.conductaSinEscribe) anota('nativaConducta', nombre + ' ' + desc() + '\n      HEAD: ' + h.conductaSinEscribe.slice(0, 350) + '\n      hoy : ' + c.conductaSinEscribe.slice(0, 350));
        if (c.memoria !== h.memoria) anota('nativaMemoria', nombre + ' ' + desc() + '\n      HEAD: ' + h.memoria.slice(0, 250) + '\n      hoy : ' + c.memoria.slice(0, 250));
      }
      // El espejo cuenta cada escritura UNA vez: en escribir() o después del Web SDK.
      const vistas = c.comparadas + c.espejos.length;
      if (vistas > 1) anota('contadaDosVeces', nombre + ' ' + desc());
      if (s.red === 'ok' && s.modo !== 'ausente' && escribeHead && vistas !== 1) anota('noContada', nombre + ' ' + desc() + ` (comparadas ${c.comparadas}, espejo ${c.espejos.length})`);
      if ((s.modo === 'kotlin' || s.modo === 'soloEspejo') && s.red === 'ok' && c.trazas.length) anota('trazasSinFallo', nombre + ' ' + desc() + ' ' + c.trazas.join(','));
      // Kotlin decide lo que toca: escribir si el Web SDK escribió, «rechazada» si lanzó.
      if (s.modo === 'kotlin' && s.red === 'ok') {
        if (escribeHead && (c.decisiones.length !== 1 || c.decisiones[0].que !== 'Escribir'))
          anota('portDifiere', desc() + '\n      ' + (c.decisiones[0] ? c.decisiones[0].que + ': ' + (c.decisiones[0].detalle || c.decisiones[0].motivo || '') : 'sin decisión'));
        if (!escribeHead && c.decisiones.some(d => d.que !== 'Rechazada'))
          anota('portEscribeDeMas', desc() + '\n      ' + c.decisiones.map(d => d.que + ' ' + (d.detalle || '')).join(' | '));
      }
      // El espejo del primer tramo (APK sin escribir()): lo mismo que antes.
      if (s.modo === 'soloEspejo') {
        if (escribeHead) {
          if (c.espejos.length !== 1 || c.espejos[0].nombre !== 'escrituras') anota('espejoNoLlega', desc());
          else {
            const js = JSON.parse(c.espejos[0].resultadoJson), entrada = JSON.parse(c.espejos[0].entradaJson);
            if (JSON.stringify(js) !== JSON.stringify(c.web[0])) anota('espejoNoEsLoEscrito', desc());
            if (entrada.op !== caso.op || entrada.ahoraMs !== caso.ahora) anota('entradaMal', desc());
            const d = k_primeraDiferencia(js, k_calcular(entrada, OFF));
            if (d) anota('espejoPortDifiere', desc() + '\n      ' + d);
          }
        } else {
          if (c.espejos.length) anota('espejoSinEscritura', desc());
          const port = k_calcular(HOY.entradaSupuesta(caso), OFF);
          if (!String(port.tipo).startsWith('nada')) anota('espejoPortEscribeDeMas', desc() + '\n      ' + JSON.stringify(port).slice(0, 300));
        }
      }
    }
  }
  const ok = k => !cuenta[k];
  const det = (...ks) => ks.filter(k => cuenta[k]).map(k => `${k} ×${cuenta[k]}: ${primero[k]}`).join('\n      ');
  const nEsc = ESCENARIOS.length;
  comprueba(`${Z} respaldo: en ${N} casos × ${nEsc} escenarios, cuando Kotlin no escribe, el Web SDK recibe exactamente lo de HEAD, con los mismos mensajes, botones, valores de regreso y memoria`,
    ok('respaldoWebDistinto') && ok('respaldoConducta') && ok('respaldoMemoria'), det('respaldoWebDistinto', 'respaldoConducta', 'respaldoMemoria'));
  comprueba(`${Z} nativa: cuando Kotlin escribe, el Web SDK no recibe nada, lo escrito es lo de HEAD, y mensajes, valores de regreso y memoria de JS quedan como con el Web SDK (con red, servidor que rechaza y sin señal)`,
    ok('nativaYWeb') && ok('nativaDistintaDeHead') && ok('nativaConducta') && ok('nativaMemoria'), det('nativaYWeb', 'nativaDistintaDeHead', 'nativaConducta', 'nativaMemoria'));
  comprueba(`${Z} Kotlin decide escribir en TODAS las que el Web SDK escribió, y «rechazada» en las que el Web SDK rechaza`,
    ok('portDifiere') && ok('portEscribeDeMas'), det('portDifiere', 'portEscribeDeMas'));
  comprueba(`${Z} el espejo cuenta cada escritura una sola vez (en escribir() o tras el Web SDK), y nada va a la traza cuando nada falla`,
    ok('contadaDosVeces') && ok('noContada') && ok('trazasSinFallo'), det('contadaDosVeces', 'noContada', 'trazasSinFallo'));
  comprueba(`${Z} espejo del primer tramo (APK sin escribir()): una llamada por escritura, con lo escrito, y el port idéntico o «nada»`,
    ok('espejoNoLlega') && ok('espejoNoEsLoEscrito') && ok('entradaMal') && ok('espejoPortDifiere') && ok('espejoSinEscritura') && ok('espejoPortEscribeDeMas'),
    det('espejoNoLlega', 'espejoNoEsLoEscrito', 'entradaMal', 'espejoPortDifiere', 'espejoSinEscritura', 'espejoPortEscribeDeMas'));
  const flojas = Object.entries(cuenta.porOp).filter(([, v]) => v.escriben < 100 || v.nada < 30 || v.nativas < 100);
  comprueba(`${Z} …y la prueba ejerce las seis operaciones (escriben/no/nativas): ` +
    Object.entries(cuenta.porOp).map(([op, v]) => `${op} ${v.escriben}/${v.nada}/${v.nativas}`).join(', '),
    !flojas.length && Object.keys(cuenta.porOp).length === 6, JSON.stringify(flojas));
  const esc = cuenta.porEscenario;
  comprueba(`${Z} …y cada escenario por su camino (nativas/respaldo): ` + Object.entries(esc).map(([k, v]) => `${k} ${v.nativas}/${v.respaldo}`).join(', '),
    esc['kotlin/ok'].nativas > 1000 && esc['kotlin/rechaza'].nativas > 1000 && esc['kotlin/sinSenal'].nativas > 1000 && esc['confirmacionLanza/ok'].nativas > 1000 &&
    ['sinSesion/ok', 'difiere/ok', 'apagado/ok', 'lanza/ok', 'rechazaPromesa/ok', 'ausente/ok', 'soloEspejo/ok'].every(k => esc[k].nativas === 0 && esc[k].respaldo === N));

  // ── Pruebas negativas: cada una rompe UNA cosa y tiene que verse ──
  {
    const variantes = [
      ['espejoLanza', 'soloEspejo', 'ok', 'un enganche del espejo que lanza'],
      ['sinOptimista', 'kotlin', 'ok', 'no poner el cambio en la memoria de JS'],
      ['sinEsperar', 'kotlin', 'sinSenal', 'dar por guardado sin la confirmación de Firebase'],
    ];
    for (const [v, modo, red, que] of variantes) {
      const X = contexto(v);
      let total = 0, vistos = 0;
      for (const caso of casosFijos()) {
        const h = await HEAD.correr(caso, 'ausente', red);
        const c = await HOY.correr(caso, modo, red);
        const x = await X.correr(caso, modo, red);
        if (!(modo === 'soloEspejo' ? c.web.length : c.nativas.length)) continue;
        total++;
        if (x.conducta !== c.conducta || x.memoria !== c.memoria || x.memoria !== h.memoria) vistos++;
      }
      comprueba(`${Z} prueba negativa: ${que} se ve en ${vistos} de ${total} escrituras`, total > 10 && vistos === total);
    }
  }
  // ── Prueba negativa: una fecha con ceros (12/08/2026) no pasa ──
  {
    let vistos = 0, total = 0;
    for (const f of fijos) {
      const h0 = f.esperado && f.esperado.valor && f.esperado.valor.historialPagos;
      if (!Array.isArray(h0) || !h0.length || h0[h0.length - 1].fecha !== k_fechaLocal(f.entrada.ahoraMs, OFF)) continue;
      total++;
      const conCeros = ms => { const t = new REAL_DATE(ms + OFF(ms)); return String(t.getUTCDate()).padStart(2, '0') + '/' + String(t.getUTCMonth() + 1).padStart(2, '0') + '/' + t.getUTCFullYear(); };
      const nat = clonar(k_calcular(clonar(f.entrada), OFF));
      const h = nat.valor.historialPagos; h[h.length - 1].fecha = conCeros(f.entrada.ahoraMs);
      if (k_primeraDiferencia(f.esperado, nat)) vistos++;
    }
    comprueba(`${Z} prueba negativa: la fecha con ceros de Android se detecta en ${vistos} de ${total} cobros`, total > 5 && vistos === total);
  }
  // ── v421: con nota y un monto distinto, la nota ya no queda en « · » ──
  {
    let conNota = 0, vistos = 0, colgadas = 0;
    for (const f of fijos) {
      const h0 = f.esperado && f.esperado.valor && f.esperado.valor.historialPagos;
      if (f.entrada.op !== 'registrarPago' || !Array.isArray(h0) || !h0.length) continue;
      const nota = h0[h0.length - 1].nota;
      if (typeof nota === 'string' && / · $/.test(nota)) colgadas++;
      if (typeof nota !== 'string' || !/. · (Abono parcial|Pago extra)$/.test(nota)) continue;
      conNota++;
      NOTA_COMO_ANTES = true;
      const viejo = k_calcular(clonar(f.entrada), OFF);
      NOTA_COMO_ANTES = false;
      if (k_primeraDiferencia(f.esperado, viejo)) vistos++;
    }
    comprueba(`${Z} v421 · registrarPago con nota y un monto distinto: la nota del JS real lleva «Abono parcial»/«Pago extra» (${conNota} casos fijos), ninguna queda en « · » (${colgadas}) y la regla de antes se detecta en ${vistos}`,
      conNota >= 2 && colgadas === 0 && vistos === conNota);
  }

  // ── Las piezas, una por una, contra el operador real ──
  {
    const malos = [];
    const nums = [...PIEZAS.numeros, NaN, Infinity, -Infinity, -0, 5e-324, 1.7976931348623157e308];
    for (let i = 0; i < 20000; i++) nums.push(uno([1, -1]) * Math.round(azar() * 1e7) / uno([1, 10, 100, 1000, 1e6, 1e9, 1e15, 1e-3, 1e-12]) * uno([1, 1, 1e20, 1e-20]));
    for (const n of nums) if (k_numeroJs(n) !== String(n)) malos.push(`${n}: JS ${String(n)} · port ${k_numeroJs(n)}`);
    comprueba(`${Z} String(número): ${nums.length} números iguales`, !malos.length, malos.slice(0, 4).join(' | '));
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
    comprueba(`${Z} parseFloat, Number y trim: 30,000 cadenas raras iguales`, !malos.length, malos.slice(0, 4).join(' | '));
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
    comprueba(`${Z} <, <=, >=, ===, +, -, ||, Number y slice: ${valores.length ** 2} pares iguales a JS`, !malos.length, malos.slice(0, 5).join(' | '));
  }
  {
    // getHist real contra k_historial, con lo que cruza el puente (JSON).
    const getHist = vm.runInNewContext('(' + recortar(html, 'function getHist(c)') + ')');
    // v421: el getHist de la v420, que dejaba el hueco adentro (la negativa).
    const getHistV420 = vm.runInNewContext('(function getHist(c){ return Array.isArray(c.historialPagos)?[...c.historialPagos]:Object.values(c.historialPagos||{}); })');
    const malos = [];
    let conHueco = 0, v420Distintos = 0;
    for (let i = 0; i < 3000; i++) {
      const c = cliente(T0 + Math.floor(azar() * (T1 - T0)));
      const js = JSON.stringify(getHist(c).map(x => x === undefined ? null : x));
      const port = JSON.stringify(k_historial(clonar({ h: c.historialPagos }).h ?? null));
      if (js !== port) malos.push(js.slice(0, 80) + ' · ' + port.slice(0, 80));
      if (Array.isArray(c.historialPagos) && [...c.historialPagos].some(x => x == null)) conHueco++;
      if (JSON.stringify(getHistV420(c).map(x => x === undefined ? null : x)) !== port) v420Distintos++;
    }
    comprueba(`${Z} getHist: 3,000 historiales (arreglo, objeto con índices, ${conHueco} con hueco, texto) iguales`, !malos.length && conHueco > 50, malos.slice(0, 3).join(' | '));
    comprueba(`${Z} prueba negativa: con el getHist de la v420 (el hueco adentro), ${v420Distintos} historiales no casan con Escrituras.historial`, v420Distintos > 50);
  }
  {
    // _fbComoQueda (index.html) contra el val() transcrito del SDK, sobre árboles al azar.
    const X = HOY.ctx;
    const malos = [];
    const hoja = () => uno([0, 1, 304, 'a', '', true, false, 2.5, null, undefined]);
    const arbol = (p) => {
      if (p > 3 || azar() < 0.3) return hoja();
      if (azar() < 0.5) { const a = []; const n = entre(0, 6); for (let i = 0; i < n; i++) if (azar() < 0.8) a[i] = arbol(p + 1); return a; }
      const o = {}; for (const k of barajar(['0', '1', '2', '5', '10', '-1', '01', 'a', 'B', '-Nx', 'fecha', 'monto']).slice(0, entre(0, 6))) o[k] = arbol(p + 1);
      return o;
    };
    for (let i = 0; i < 20000; i++) {
      const v = arbol(0);
      const a = X._fbComoQueda(v), b = aNodo(v);
      if (JSON.stringify(a === undefined ? null : a) !== JSON.stringify(valDe(b))) malos.push(JSON.stringify(v).slice(0, 120));
    }
    comprueba(`${Z} _fbComoQueda (la memoria optimista) igual a val() del SDK en 20,000 árboles (huecos, índices, orden de claves)`, !malos.length, malos.slice(0, 3).join(' | '));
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
    comprueba(`${Z} fechas: ${ms.length} instantes, D/M/AAAA local e ISO en UTC iguales (cerca de medianoche, 2021 con verano, años raros)`,
      !malos.length, malos.slice(0, 4).join(' | '));
  }
  // ── El comparador ve una diferencia plantada ──
  {
    const js = { tipo: 'update', ruta: 'clientes/-N1', valor: { pagosRealizados: 21, historialPagos: [{ fecha: '28/9/2026', monto: 304, nota: '' }] } };
    const nat = clonar(js); nat.valor.historialPagos[0].fecha = '28/09/2026';
    comprueba(`${Z} el comparador dice dónde: historialPagos[0].fecha`,
      k_primeraDiferencia(js, nat) === 'valor.historialPagos[0].fecha: JS «28/9/2026» · nativo «28/09/2026»', k_primeraDiferencia(js, nat));
    comprueba(`${Z} …y «nada» contra una escritura se lee con el motivo`,
      /^tipo: JS «update» · nativo «nada: ya liquidó/.test(k_primeraDiferencia(js, { tipo: 'nada: ya liquidó todos sus pagos' }) || ''));
    comprueba(`${Z} …y 21 contra 21.0 no es diferencia`, k_primeraDiferencia({ a: 21 }, { a: 21.0 }) === null);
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
  const nombreKt = (prefijo, i, n) => prefijo + String(i + 1).padStart(2, '0') + '_' + n.normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => c ? c.toUpperCase() : '');
  const casos = mty.fijos.map((f, i) => {
    const u = utc.fijos[i];
    if (JSON.stringify(f.entrada) !== JSON.stringify(u.entrada)) throw new Error('la entrada de «' + f.nombre + '» cambia con la zona');
    return `
    /** ${f.nombre} */
    @Test fun ${nombreKt('caso', i, f.nombre)}() = revisar(
        ${ktTexto(f.nombre)},
        ${kt(f.entrada)},
        mty = ${kt(f.esperado)},
        utc = ${kt(u.esperado)},
    )
`;
  }).join('');
  // decidir(): los pedidos que JS le hace a escribir() en los casos fijos,
  // más dos que tienen que salir «difiere»: una ruta cambiada y un cobro
  // a un cliente ya liquidado (Kotlin dice «nada» y JS sí escribe).
  const dec = mty.decisiones.map((d, i) => {
    const u = utc.decisiones[i];
    if (!u || u.nombre !== d.nombre || JSON.stringify(u.entrada) !== JSON.stringify(d.entrada)) throw new Error('los pedidos de «' + d.nombre + '» cambian con la zona');
    return { nombre: d.nombre, entrada: d.entrada, mty: d.js, utc: u.js, espera: d.espera };
  });
  const base = dec.find(d => d.espera === 'Escribir' && d.entrada.op === 'cobroRapido');
  const liquidado = mty.fijos.find(f => f.nombre === 'cobroRapido ya liquidado');
  if (!base || !liquidado) throw new Error('faltan los casos base de decidir()');
  const cambiada = js => Object.assign({}, js, { ruta: js.ruta + 'X' });
  dec.push({ nombre: base.nombre + ', con la ruta cambiada', entrada: base.entrada, mty: cambiada(base.mty), utc: cambiada(base.utc), espera: 'Difiere' });
  dec.push({ nombre: 'cobroRapido a un liquidado que JS sí escribe', entrada: liquidado.entrada, mty: base.mty, utc: base.utc, espera: 'Difiere' });
  const decisiones = dec.map((d, i) => `
    /** decidir(): ${d.nombre} → ${d.espera} */
    @Test fun ${nombreKt('decidir', i, d.nombre)}() = decide(
        ${ktTexto(d.nombre)},
        ${kt(d.entrada)},
        mty = ${kt(d.mty)},
        utc = ${kt(d.utc)},
        espera = ${ktTexto(d.espera)},
    )
`).join('');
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
 * Las pruebas decidir…() son el permiso para escribir desde Kotlin: con
 * lo que JS le pide a FirebaseNativePlugin.escribir(), Kotlin tiene que
 * decidir «Escribir» cuando el Web SDK escribió, «Rechazada» cuando el
 * Web SDK la habría rechazado, y «Difiere» si lo de JS no es lo suyo.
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

    private fun decide(nombre: String, entrada: Map<String, Any?>, mty: Map<String, Any?>, utc: Map<String, Any?>, espera: String) {
        for ((id, js) in listOf("America/Monterrey" to mty, "UTC" to utc)) {
            val d = Escrituras.decidir(entrada, js, zona(id))
            assertEquals("$nombre [$id]: \$d", espera, d.javaClass.simpleName)
            if (d is Escrituras.Decision.Escribir) {
                assertNull("$nombre [$id]", EspejoArbol.primeraDiferencia(js, d.arbol))
                assertNull("$nombre [$id]: lo que se escribe", EspejoArbol.primeraDiferencia(js, Escrituras.aArbol(d.escritura)))
            }
        }
    }
${casos}${decisiones}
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

    /** Los interruptores y los estados que comparte con compromisos.js. */
    @Test fun interruptoresYEstados() {
        assertTrue("el espejo de escrituras está apagado", Escrituras.ACTIVO)
        assertTrue("la escritura nativa está apagada", Escrituras.ESCRIBIR_NATIVO)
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
  const PUERTA = {
    cobroRapido: /await _escribirNativoOWeb\('cobroRapido',_espejo,'update',`clientes\/\$\{k\}`,escrito,\(\)=>update\(ref\(db,`clientes\/\$\{k\}`\),escrito\)\);/,
    togglePago: /await _escribirNativoOWeb\('togglePago',_espejo,'update',`clientes\/\$\{k\}`,escrito,\(\)=>update\(ref\(db,`clientes\/\$\{k\}`\),escrito\)\);/,
    registrarPago: /await _escribirNativoOWeb\('registrarPago',_espejo,'update',`clientes\/\$\{k\}`,escrito,\(\)=>update\(ref\(db,`clientes\/\$\{k\}`\),escrito\)\);/,
    crearCompromiso: /const nuevo = await _escribirCmp\('crearCompromiso', datos, Date\.parse\(registro\.creadoEn\), 'push', 'compromisos', registro, \(\) => window\.push\(R, registro\)\);/,
    cerrarCompromiso: /await _escribirCmp\('cerrarCompromiso', \{ key, estado \}, Date\.parse\(escrito\.cerradoEn\), 'update', 'compromisos\/' \+ key, escrito, \(\) => window\.update\(window\.ref\(window\.db, 'compromisos\/' \+ key\), escrito\)\);/,
    reabrirCompromiso: /await _escribirCmp\('reabrirCompromiso', \{ key \}, Date\.now\(\), 'update', 'compromisos\/' \+ key, escrito, \(\) => window\.update\(window\.ref\(window\.db, 'compromisos\/' \+ key\), escrito\)\);/,
  };
  const malos = [];
  for (const op of OPS) {
    const l = FUN[op].split('\n');
    const puertas = l.filter(x => /_escribir(NativoOWeb|Cmp)\(/.test(x));
    if (puertas.length !== 1 || !PUERTA[op].test(puertas[0])) malos.push(op + ': la escritura no pasa (una vez) por la puerta con la llamada de siempre');
    if (/_espejoEscritura\(|_espejoCmp\(|await update\(|await window\.(update|push)\(/.test(FUN[op])) malos.push(op + ': queda una escritura o un espejo fuera de la puerta');
    if (!/Compromiso/.test(op)) {
      const iP = l.findIndex(x => /_escribirNativoOWeb\(/.test(x));
      const fotos = l.map((x, i) => [x, i]).filter(([x]) => /_espejoEscFoto\(/.test(x));
      if (fotos.length !== 1 || fotos[0][1] > iP || !/syncBadge\('sync'/.test(l[fotos[0][1] + 1])) malos.push(op + ': la foto de antes no va justo antes del syncBadge previo a la escritura');
    }
  }
  comprueba('JS: las seis escrituras pasan una vez por la puerta, con la llamada de siempre como respaldo y la foto antes del await', !malos.length, malos.join(' | '));
  const puerta = recortar(html, 'async function _escribirNativoOWeb(op, foto, tipo, ruta, valor, web)');
  const nativa = recortar(html, 'async function _escNativa(op, foto, tipo, ruta, valor)');
  const local = recortar(html, 'function _escAplicarLocal(tipo, ruta, valor, clave)');
  comprueba('JS: el optimista va al EMITIR (antes de esperar la confirmación), el éxito solo con ella, y un fallo nativo deshace y lanza',
    puerta.indexOf('_escAplicarLocal(') > 0 && puerta.indexOf('_escAplicarLocal(') < puerta.indexOf('confirmacion(') &&
    /if\(fin && fin\.ok\) return/.test(puerta) && puerta.indexOf('deshacer()') > puerta.indexOf('fin.ok') && /throw new Error/.test(puerta));
  comprueba('JS: el respaldo es la llamada de siempre y solo va al espejo si Kotlin no lo comparó',
    /const r = await web\(\);\s*if\(!nat\.comparado\) _espejoEscritura\(op, foto, tipo, ruta, valor\);/.test(puerta));
  comprueba('JS: pedirle a Kotlin nunca lanza (todo en try) y respeta el interruptor ESCRIBIR_NATIVO',
    (nativa.match(/try\s*\{/g) || []).length === 2 && /!ESCRIBIR_NATIVO/.test(nativa) && /catch\(err\)/.test(local));
  comprueba('JS: la memoria optimista pasa por los MISMOS onValue de clientes y compromisos',
    /unsubDB = onValue\(CREF, window\._escOyenteClientes = snap=>\{/.test(html) &&
    /unsubCOMPROMISOS = onValue\(ref\(db,'compromisos'\), window\._escOyenteCompromisos = snap=>\{/.test(html) &&
    /window\._escOyenteClientes : window\._escOyenteCompromisos/.test(local));
  const helper = recortar(html, 'function _espejoEscritura(op, foto, tipo, ruta, valor)') + recortar(html, 'function _espejoEscFoto(c, params)') + recortar(cmpJs, 'function _espejoCmp(');
  comprueba('JS: los ayudantes del espejo van enteros en try/catch', (helper.match(/try\s*\{/g) || []).length === 3 && (helper.match(/catch\s*\(/g) || []).length === 3);
  const leerKt = (...r) => leer('native-plugins', ...r);
  const pdj = leerKt('firebase', 'java', 'mx', 'controla', 'convau', 'EspejosDesdeJs.kt');
  const rama = pdj.slice(pdj.indexOf('"escrituras" ->'));
  comprueba('EspejosDesdeJs: la rama "escrituras" compara con Escrituras.calcular, sin confirmar a los 3 s y con el interruptor',
    pdj.includes('"escrituras" ->') && /confirmar = false/.test(rama.slice(0, 600)) && /Escrituras\.calcular\(Espejos\.aArbol\(entrada\)\)/.test(rama.slice(0, 600)) &&
    /\.activo = Escrituras\.ACTIVO/.test(rama.slice(0, 600)));
  const plugin = leerKt('firebase', 'java', 'mx', 'controla', 'convau', 'FirebaseNativePlugin.kt');
  const en = leerKt('firebase', 'java', 'mx', 'controla', 'convau', 'EscrituraNativa.kt');
  const puente = leerKt('firebase', 'java', 'mx', 'controla', 'convau', 'FirebaseNativeBridge.kt');
  comprueba('Kotlin: el plugin tiene escribir() y confirmacion(), y escribir() nunca rechaza',
    /@PluginMethod\s+fun escribir\(call: PluginCall\)/.test(plugin) && /@PluginMethod\s+fun confirmacion\(call: PluginCall\)/.test(plugin) &&
    !/call\.reject/.test(plugin.slice(plugin.indexOf('fun escribir('))));
  comprueba('Kotlin: EscrituraNativa decide con Escrituras.decidir, cuenta en el espejo "escrituras" y escribe lo de Kotlin',
    /Escrituras\.decidir\(entrada, deJs\)/.test(en) && /ESPEJO = "escrituras"/.test(en) && /Espejos\.comparar\(ESPEJO, Escrituras\.TITULO, deJs, confirmar = false\) \{ arbol \}/.test(en) &&
    /FirebaseNativeBridge\.escribir\(tipo, ruta, valor\)/.test(en));
  comprueba('Kotlin: el puente escribe con el SDK nativo del gestor activo (updateChildren / push().setValue con CompletionListener) y sin sesión devuelve el motivo',
    /ref\.updateChildren\((valor|mapa), listo\)/.test(puente) && /nuevo\.setValue\(valor, listo\)/.test(puente) && /CompletionListener/.test(puente) &&
    /currentUser/.test(puente.slice(puente.indexOf('fun escribir('))) && /Emision\("sin sesión nativa", true, null\)/.test(puente));
  // Los nombres de lo que responde Kotlin son los que lee JS.
  const nat = nativa + puerta;
  comprueba('los nombres de la respuesta de Kotlin (emitida, id, clave, comparado, ok, error) son los que lee JS',
    ['emitida', 'id', 'clave', 'comparado'].every(k => en.includes('o.put("' + k + '"') && nat.includes('r.' + k)) &&
    /fin\.put\("ok"/.test(en) && /fin\.put\("error"/.test(en) && /fin\.ok/.test(puerta) && /fin\.error/.test(puerta));
  const estadosJs = JSON.parse(linea(cmpJs, /export const ESTADOS = \[[^\]]*\];/).replace(/^.*= /, '').replace(/;$/, '').replace(/'/g, '"'));
  comprueba('ESTADOS: los mismos en compromisos.js y en Escrituras.kt', JSON.stringify(estadosJs) === JSON.stringify(K_ESTADOS), estadosJs + ' · ' + K_ESTADOS);
  const activo = /const val ACTIVO = true/.test(KT), escribe = K_ESCRIBIR_NATIVO, escribeJs = /const ESCRIBIR_NATIVO = true;/.test(html);
  comprueba(`interruptores: espejo ${activo ? 'encendido' : 'APAGADO'} · Kotlin escribe ${escribe ? 'sí' : 'NO'} · JS le pide ${escribeJs ? 'sí' : 'NO'}`, true);
  return { hechos, fallos };
}

if (HIJA) {
  await hija();
} else if (JUNIT) {
  const porZona = {};
  for (const z of ZONAS) porZona[z] = correrHija(z, true);
  const malos = ZONAS.flatMap(z => porZona[z].fijos.filter(f => f.dif).map(f => `[${z}] ${f.nombre}: ${f.dif}`)
    .concat(porZona[z].decisiones.filter(d => d.dio !== d.espera).map(d => `[${z}] decidir ${d.nombre}: da ${d.dio}, toca ${d.espera}`)));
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
  console.log('  ── espejo y escritura nativa de los cobros y compromisos ──');
  for (const h of hechos) console.log(h);
  for (const f of fallos) console.log(f);
  console.log('');
  console.log('════ comprobaciones: ' + (hechos.length + fallos.length) + ' · PROBLEMAS: ' + fallos.length + ' ════');
  console.log('');
  process.exit(fallos.length ? 1 : 0);
}
