#!/usr/bin/env node
/**
 * espejo-ficha.mjs — la ficha del cliente, sin compilar (v417)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * FichaContrato.kt arma del lado nativo los campos de `datosFicha` que
 * salen del registro del cliente: lo que `window.openModal` le manda a
 * NativeSheetPlugin.mostrarCliente. Kotlin no se puede ejecutar aquí,
 * así que este archivo:
 *
 *   1. TRANSCRIBE FichaContrato.kt, EspejoFicha.arbolDeJs y EspejoArbol
 *      a JS, función por función (k_*). Las expresiones regulares, las
 *      listas y los textos fijos se LEEN del Kotlin, no se copian: si
 *      alguien los toca allá, esto prueba lo nuevo.
 *   2. EJECUTA el `window.openModal` REAL de www/index.html —recortado
 *      del archivo con sus helpers, no copiado— en un `vm` con el reloj
 *      fijo, un NativeSheet falso que se queda con `datosFicha`, y el
 *      mismo viaje por JSON que hace el puente de Capacitor.
 *   3. Los compara con el comparador transcrito sobre miles de clientes
 *      al azar con las trampas de la cartera real, en CINCO zonas
 *      horarias (cada una en su propio proceso: TZ se lee al arrancar):
 *      Monterrey, UTC, Los Ángeles (horario de verano a las 2:00),
 *      Santiago de Chile (horario de verano a la MEDIANOCHE: el día del
 *      cambio no tiene 00:00) y Tokio (al otro lado de UTC).
 *
 * Además, pieza por pieza: `new Date(texto)` contra V8, `Number(texto)`,
 * fmt con sus orillas, _fichaFecha, _fichaProximoPago y
 * _domicilioEsCoordenadas contra las funciones reales.
 *
 * Y una prueba NEGATIVA: si alguien reintroduce en Kotlin el error de la
 * v414 (leer AAAA-MM-DD en UTC), este espejo lo tiene que ver en
 * Monterrey. En UTC no se ve, y por eso hacen falta las dos zonas.
 *
 * LO QUE NO VE
 * ------------
 * El Kotlin en sí (tipos, API) y dos cosas que solo existen en la JVM:
 * los dígitos de numeroJs (la transcripción usa String(d), que es justo
 * lo que el Kotlin imita) y la igualdad de un Double que llega como Any.
 * Eso lo prueba FichaContratoTest con casos generados aquí (--junit).
 * Tampoco ve la base de horarios de Android frente a la de la ICU del
 * WebView: eso solo lo dice el espejo del teléfono.
 *
 * Uso:  node herramientas/espejo-ficha.mjs [.]               (todo)
 *       node herramientas/espejo-ficha.mjs otro/index.html   (contra otro index.html; el de la v413 DEBE fallar)
 *       node herramientas/espejo-ficha.mjs --junit           (el caso fijo de FichaContratoTest, en JSON)
 *       node herramientas/espejo-ficha.mjs --junit=kotlin    (FichaContratoTest.kt completo)
 */
import { readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(AQUI), '..');
const ZONAS = ['America/Monterrey', 'UTC', 'America/Los_Angeles', 'America/Santiago', 'Asia/Tokyo'];
const ZONAS_JUNIT = ['America/Monterrey', 'UTC'];
const args = process.argv.slice(2);
const modoZona = args[0] === '--zona';
const modoJunitZona = args[0] === '--junit-zona';
const modoJunit = !modoZona && !modoJunitZona ? args.find(a => a.startsWith('--junit')) : null;
const argRuta = modoZona || modoJunitZona ? args[2] : args.find(a => !a.startsWith('--'));
const ruta = !argRuta ? join(RAIZ, 'www', 'index.html')
  : (statSync(argRuta).isDirectory() ? join(argRuta, 'www', 'index.html') : argRuta);
const KT_RUTA = join(RAIZ, 'native-plugins', 'nucleo', 'java', 'mx', 'controla', 'convau', 'FichaContrato.kt');
const KT = readFileSync(KT_RUTA, 'utf8');
const REAL_DATE = Date;
const MS_DIA = 86400000;

// ════════════════════════════════════════════════════════════════════
// LO QUE SE LEE DEL KOTLIN
// ════════════════════════════════════════════════════════════════════
/** Los literales "…" concatenados que siguen a `inicio`, ya sin escapes de Kotlin. */
function cadenaKt(inicio) {
  let i = KT.indexOf(inicio);
  if (i < 0) throw new Error('no está en FichaContrato.kt: ' + inicio);
  i += inicio.length;
  let out = '';
  for (;;) {
    while (/[\s+]/.test(KT[i])) i++;
    if (KT[i] !== '"') break;
    i++;
    let s = '';
    while (KT[i] !== '"') { if (KT[i] === '\\') { s += KT[i] + KT[i + 1]; i += 2; } else s += KT[i++]; }
    i++;
    out += desescaparKt(s);
  }
  return out;
}
function desescaparKt(s) {
  let r = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') {
      const n = s[++i];
      if (n === 'u') { r += String.fromCharCode(parseInt(s.slice(i + 1, i + 5), 16)); i += 4; }
      else r += ({ n: '\n', t: '\t', r: '\r', b: '\b', '\\': '\\', '"': '"', $: '$', "'": "'" })[n];
    } else if (c === '$') {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i + 1));
      r += cadenaKt(`private const val ${m[0]} = `);
      i += m[0].length;
    } else r += c;
  }
  return r;
}
function listaKt(inicio) {
  const i = KT.indexOf(inicio);
  if (i < 0) throw new Error('no está en FichaContrato.kt: ' + inicio);
  const j = KT.indexOf(')', i + inicio.length);
  return [...KT.slice(i + inicio.length, j).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(m => desescaparKt(m[1]));
}
const reKt = (inicio, banderas = '') => new RegExp('^(?:' + cadenaKt(inicio) + ')' + (banderas.includes('prefijo') ? '' : '$'), banderas.replace('prefijo', ''));

const K_CAMPOS = listaKt('val CAMPOS: List<String> = listOf(');
const K_EXCLUIDOS = listaKt('val EXCLUIDOS: List<String> = listOf(');
const K_DIAS = listaKt('private val DIAS = listOf(');
const K_MESES = listaKt('private val MESES = listOf(');
const K_ESTADO_TEXTO = Object.fromEntries((() => {
  const i = KT.indexOf('private val ESTADO_TEXTO = mapOf(');
  const j = KT.indexOf('\n    )', i);
  return [...KT.slice(i, j).matchAll(/"([^"]*)" to "([^"]*)"/g)].map(m => [m[1], m[2]]);
})());
const K_ZONA_NC = cadenaKt('private const val ZONA_NC = ');
const K_SIN_DIRECCION = cadenaKt('private const val SIN_DIRECCION = ');
const RE_CALENDARIO = reKt('private val CALENDARIO = Regex(');
const RE_COORDENADAS = reKt('private val COORDENADAS: Pattern = Pattern.compile(', 'iprefijo');
const RE_ISO = reKt('private val ISO = Regex(');
const RE_LEGADO = reKt('private val LEGADO = Regex(');
const RE_DECIMAL = reKt('private val DECIMAL = Regex(');
const RE_HEX = reKt('private val HEX = Regex(');
const RE_OCTAL = reKt('private val OCTAL = Regex(');
const RE_BINARIO = reKt('private val BINARIO = Regex(');
const RE_INDICE = reKt('private val INDICE = Regex(');
const RE_ENTERO_FB = reKt('private val ENTERO_FIREBASE = Regex(');

// ════════════════════════════════════════════════════════════════════
// LADO KOTLIN — transcripción de FichaContrato.kt
// ════════════════════════════════════════════════════════════════════
const g = (c, k) => (c instanceof Map && c.has(k) ? c.get(k) : null);

// HoyContrato.esEspacioJs y HoyContrato.fmt (transcritos también en espejo-hoy.mjs)
const ESP_SET = new Set(['\u0009', '\u000A', '\u000B', '\u000C', '\u000D', ' ', ' ', ' ', ' ', ' ', ' ', ' ', '　', '﻿']);
const k_esEspacioJs = c => ESP_SET.has(c) || (c >= ' ' && c <= ' ');
function k_fmtHoy(n) {
  const v = (n == null || isNaN(n)) ? 0 : n;
  if (!isFinite(v)) return v > 0 ? '$∞' : '$-∞';
  const neg0 = v < 0; const abs = Math.abs(v);
  const [mant, exp] = abs.toExponential().split('e');
  const digitos = mant.replace('.', ''); const punto = parseInt(exp, 10) + 1;
  let entero, frac;
  if (punto <= 0) { entero = '0'; frac = '0'.repeat(-punto) + digitos; }
  else if (punto >= digitos.length) { entero = digitos + '0'.repeat(punto - digitos.length); frac = ''; }
  else { entero = digitos.slice(0, punto); frac = digitos.slice(punto); }
  const f3 = (frac + '000').slice(0, 3); const resto = frac.slice(3);
  let n3 = BigInt(entero) * 1000n + BigInt(f3);
  if (resto.length && resto[0] >= '5') n3 += 1n;
  const negativo = neg0 && n3 !== 0n;
  const ent = (n3 / 1000n).toString();
  const dec = (n3 % 1000n).toString().padStart(3, '0').replace(/0+$/, '');
  let sb = '';
  for (let i = 0; i < ent.length; i++) { if (i > 0 && (ent.length - i) % 3 === 0) sb += ','; sb += ent[i]; }
  return '$' + (negativo ? '-' : '') + sb + (dec ? '.' + dec : '');
}

// Los valores de JS
function k_verdadero(v) {
  if (v == null) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return !isNaN(v) && Math.abs(v) > 0;
  if (typeof v === 'string') return v.length > 0;
  return true;
}
const k_o = (v, def) => (k_verdadero(v) ? v : def);
const k_json = d => (isNaN(d) || !isFinite(d) ? null : d);
function k_primitivo(v) {
  if (v == null) return null;
  if (typeof v === 'string' || typeof v === 'boolean' || typeof v === 'number') return v;
  if (v instanceof Map) return '[object Object]';
  if (Array.isArray(v)) return k_texto(v);
  return String(v);
}
function k_numero(v) {
  const p = k_primitivo(v);
  if (p == null) return NaN;
  if (typeof p === 'boolean') return p ? 1 : 0;
  if (typeof p === 'number') return p;
  if (typeof p === 'string') return k_textoANumero(p);
  return NaN;
}
/** numeroJs: su transcripción ES String(d); el algoritmo del Kotlin lo prueba FichaContratoTest. */
const k_numeroJs = d => String(d);
function k_sumar(a, b) {
  const p = k_primitivo(a);
  if (typeof p === 'string') return p + k_numeroJs(b);
  return k_numero(p) + b;
}
function k_menorQue(a, b) {
  const pa = k_primitivo(a), pb = k_primitivo(b);
  if (typeof pa === 'string' && typeof pb === 'string') return pa < pb;
  const x = k_numero(pa), y = k_numero(pb);
  if (isNaN(x) || isNaN(y)) return null;
  return x < y;
}
const k_mayorOIgual = (a, b) => k_menorQue(a, b) === false;
const k_mayorQue = (a, b) => k_menorQue(b, a) === true;
function k_redondear(x) {
  if (isNaN(x) || !isFinite(x)) return x;
  const f = Math.floor(x);
  return x - f >= 0.5 ? f + 1 : f;
}
function k_texto(v) {
  if (v == null) return 'undefined';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return k_numeroJs(v);
  if (v instanceof Map) return '[object Object]';
  if (Array.isArray(v)) return v.map(x => (x == null ? '' : k_texto(x))).join(',');
  return String(v);
}
/** textoANumero: la validación es la del Kotlin; parseFloat es su Double.parseDouble. */
function k_textoANumero(s) {
  let i = 0, j = s.length;
  while (i < j && k_esEspacioJs(s[i])) i++;
  while (j > i && k_esEspacioJs(s[j - 1])) j--;
  const t = s.slice(i, j);
  if (t === '') return 0;
  if (t === 'Infinity' || t === '+Infinity') return Infinity;
  if (t === '-Infinity') return -Infinity;
  let m;
  if ((m = RE_HEX.exec(t))) return Number(BigInt('0x' + /^0[xX](.*)$/.exec(t)[1]));
  if ((m = RE_OCTAL.exec(t))) return Number(BigInt('0o' + t.slice(2)));
  if ((m = RE_BINARIO.exec(t))) return Number(BigInt('0b' + t.slice(2)));
  if (RE_DECIMAL.test(t)) return parseFloat(t);
  return NaN;
}

// Dinero
function k_fmt(v) {
  const d = k_numero(k_o(v, 0));
  if (isNaN(d)) return '$NaN';
  if (d < 0 || Object.is(d, -0)) return '$-' + k_fmtHoy(-d).slice(1);
  return k_fmtHoy(d);
}

// Domicilio
const k_domicilioEsCoordenadas = v => RE_COORDENADAS.test(k_texto(k_o(v, '')));

// El Date de JS, a mano
const k_truncar = x => (x < 0 ? Math.ceil(x) : Math.floor(x));
const k_recortarTiempo = t => (isNaN(t) || !isFinite(t) || Math.abs(t) > 8.64e15 ? NaN : k_truncar(t) + 0);
function k_diasDesdeCivil(anio, mes, dia) {
  const y = mes <= 2 ? anio - 1 : anio;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = mes > 2 ? mes - 3 : mes + 9;
  const doy = Math.trunc((153 * mp + 2) / 5) + dia - 1;
  const doe = yoe * 365 + Math.trunc(yoe / 4) - Math.trunc(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
function k_civilDesdeDias(dias) {
  const z = dias + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.trunc((doe - Math.trunc(doe / 1460) + Math.trunc(doe / 36524) - Math.trunc(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.trunc(yoe / 4) - Math.trunc(yoe / 100));
  const mp = Math.trunc((5 * doy + 2) / 153);
  const d = doy - Math.trunc((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return { anio: y, mes: m - 1, dia: d, semana: (((dias + 4) % 7) + 7) % 7 };
}
function k_hacerDia(anio, mes, dia) {
  if (!(anio >= -1e6 && anio <= 1e6)) return NaN;
  if (!(mes >= -1e7 && mes <= 1e7)) return NaN;
  if (isNaN(dia) || !isFinite(dia)) return NaN;
  let y = Math.trunc(anio), m = Math.trunc(mes);
  y += Math.trunc(m / 12);
  m = m % 12;
  if (m < 0) { m += 12; y -= 1; }
  return k_diasDesdeCivil(y, m + 1, 1) + k_truncar(dia) - 1;
}
/** TimeZone.getDefault().getOffset(t): lo que la zona del proceso dice para ese instante. */
function k_desfase(t) {
  const d = new REAL_DATE(t);
  const u = new REAL_DATE(0);
  u.setUTCFullYear(d.getFullYear(), d.getMonth(), d.getDate());
  u.setUTCHours(d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds());
  return u.getTime() - t;
}
function k_camposLocales(t) {
  const local = t + k_desfase(t);
  return k_civilDesdeDias(Math.floor(local / MS_DIA));
}
function k_utcDeLocal(tLocal) {
  if (isNaN(tLocal) || Math.abs(tLocal) > 8.64e15 + 864e6) return NaN;
  const t = k_truncar(tLocal);
  const antes = k_desfase(t - MS_DIA), despues = k_desfase(t + MS_DIA);
  let elegido = null;
  for (const desfase of [antes, despues]) {
    const i = t - desfase;
    if (k_desfase(i) === desfase && (elegido === null || i < elegido)) elegido = i;
  }
  return elegido ?? (t - antes);
}
function k_fechaLocal(anio, mes, dia) {
  let y = anio;
  if (!isNaN(y)) { const yi = k_truncar(y); if (yi >= 0 && yi <= 99) y = 1900 + yi; }
  const dias = k_hacerDia(y, mes, dia);
  if (isNaN(dias)) return NaN;
  return k_recortarTiempo(k_utcDeLocal(dias * MS_DIA));
}
function k_nuevaFecha(v) {
  const p = k_primitivo(v);
  if (p == null) return NaN;
  if (typeof p === 'string') return k_leerFecha(p);
  if (typeof p === 'boolean') return p ? 1 : 0;
  if (typeof p === 'number') return k_recortarTiempo(p);
  return NaN;
}
const grupos = m => Array.from({ length: m.length }, (_, i) => (m[i] === undefined ? '' : m[i]));
function k_leerFecha(s) {
  let m = RE_ISO.exec(s);
  if (m) return k_fechaIso(grupos(m));
  m = RE_LEGADO.exec(s);
  if (m) return k_fechaLegado(grupos(m));
  return NaN;
}
const k_milisegundos = f => (f === '' ? 0 : parseInt((f + '00').slice(0, 3), 10));
function k_fechaIso(gv) {
  if (gv[1] === '-000000') return NaN;
  const anio = parseFloat(gv[1]);
  const mes = gv[2] === '' ? 1 : parseInt(gv[2], 10);
  const dia = gv[3] === '' ? 1 : parseInt(gv[3], 10);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return NaN;
  const conHora = gv[4] !== '';
  let ms = 0;
  if (conHora) {
    const h = parseInt(gv[4], 10), mi = parseInt(gv[5], 10), se = gv[6] === '' ? 0 : parseInt(gv[6], 10);
    if (h > 24 || mi > 59 || se > 59) return NaN;
    if (h === 24 && (mi !== 0 || se !== 0 || /[^0]/.test(gv[7]))) return NaN;
    ms = h * 3600000 + mi * 60000 + se * 1000 + k_milisegundos(gv[7]);
  }
  const dias = k_hacerDia(anio, mes - 1, dia);
  if (isNaN(dias)) return NaN;
  const t = dias * MS_DIA + ms;
  const zona = gv[8];
  if (!conHora) return k_recortarTiempo(t);
  if (zona === '') return k_recortarTiempo(k_utcDeLocal(t));
  if (zona === 'Z' || zona === 'z') return k_recortarTiempo(t);
  const hh = parseInt(zona.slice(1, 3), 10), mm = parseInt(zona.slice(-2), 10);
  if (hh > 23 || mm > 59) return NaN;
  const desfase = (hh * 60 + mm) * 60000;
  return k_recortarTiempo(zona[0] === '+' ? t - desfase : t + desfase);
}
function k_fechaLegado(gv) {
  let anio = parseInt(gv[1], 10);
  if (anio >= 1 && anio <= 31) return NaN;
  if (anio >= 0 && anio <= 49) anio += 2000; else if (anio >= 50 && anio <= 99) anio += 1900;
  const mes = parseInt(gv[2], 10), dia = parseInt(gv[3], 10);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return NaN;
  let ms = 0;
  if (gv[4] !== '') {
    const h = parseInt(gv[4], 10), mi = parseInt(gv[5], 10), se = gv[6] === '' ? 0 : parseInt(gv[6], 10);
    const mil = k_milisegundos(gv[7]);
    if (h > 24 || mi > 59 || se > 59) return NaN;
    if (h === 24 && (mi !== 0 || se !== 0 || mil !== 0)) return NaN;
    ms = h * 3600000 + mi * 60000 + se * 1000 + mil;
  }
  const dias = k_hacerDia(anio, mes - 1, dia);
  if (isNaN(dias)) return NaN;
  return k_recortarTiempo(k_utcDeLocal(dias * MS_DIA + ms));
}
/** Se deja cambiar para la prueba negativa: el error de la v414 plantado en el port. */
let k_fechaDeCalendario = function (v) {
  const m = RE_CALENDARIO.exec(v == null ? '' : k_texto(v));
  if (m) return k_fechaLocal(parseFloat(m[1]), parseFloat(m[2]) - 1, parseFloat(m[3]));
  return k_nuevaFecha(v);
};
function k_fichaFecha(v) {
  if (!k_verdadero(v)) return '';
  const t = k_fechaDeCalendario(v);
  if (isNaN(t)) return k_texto(v);
  const f = k_camposLocales(t);
  return '' + f.dia + ' ' + K_MESES[f.mes] + ' ' + f.anio;
}
function k_fichaProximoPago(c) {
  const fi = g(c, 'fechaInicio');
  if (!k_verdadero(fi)) return '';
  const ini = k_fechaDeCalendario(fi);
  if (isNaN(ini)) return '';
  const f = k_camposLocales(ini);
  const salto = k_numero(k_sumar(k_o(g(c, 'pagosRealizados'), 0), 1)) * 7;
  const sig = k_fechaLocal(f.anio, f.mes, f.dia + salto);
  if (isNaN(sig)) return 'undefined NaN undefined';
  const s = k_camposLocales(sig);
  return K_DIAS[s.semana] + ' ' + s.dia + ' ' + K_MESES[s.mes];
}

// El historial
function k_indiceDeArreglo(k) {
  if (k.length <= 10 && RE_INDICE.test(k)) { const n = Number(k); return n <= 4294967294 ? n : null; }
  return null;
}
function k_enteroFirebase(k) {
  if (!RE_ENTERO_FB.test(k)) return null;
  const n = Number(k);
  return n >= -2147483648 && n <= 2147483647 ? n : null;
}
function k_ordenFirebase(a, b) {
  if (a === b) return 0;
  const na = k_enteroFirebase(a), nb = k_enteroFirebase(b);
  if (na !== null && nb !== null) return na === nb ? a.length - b.length : (na < nb ? -1 : 1);
  if (na !== null) return -1;
  if (nb !== null) return 1;
  return a < b ? -1 : 1;
}
function k_ordenObjectValues(a, b) {
  const ia = k_indiceDeArreglo(a), ib = k_indiceDeArreglo(b);
  if (ia !== null && ib !== null) return ia < ib ? -1 : ia > ib ? 1 : 0;
  if (ia !== null) return -1;
  if (ib !== null) return 1;
  return k_ordenFirebase(a, b);
}
function k_historial(h) {
  if (Array.isArray(h)) return [...h];
  if (!k_verdadero(h)) return [];
  if (h instanceof Map) return [...h.keys()].map(String).sort(k_ordenObjectValues).map(k => h.get(k));
  if (typeof h === 'string') return h.split('');
  return [];
}
function k_historialDeLaFicha(h) {
  const campo = (x, k) => (x instanceof Map && x.has(k) ? x.get(k) : null);
  return k_historial(h).reverse().map(x => ({
    fecha: k_o(campo(x, 'fecha'), ''), monto: k_o(campo(x, 'monto'), 0), nota: k_o(campo(x, 'nota'), ''),
  }));
}

// La ficha
const k_esNoContactable = c => k_verdadero(g(c, 'noContactable')) || g(c, 'zona') === K_ZONA_NC;
function k_pagoIdx(c, hoy) {
  const ini = k_nuevaFecha(g(c, 'fechaInicio'));
  return Math.min(Math.floor((hoy - ini) / (7 * 864e5)) + 1, k_numero(g(c, 'numeroPagos')));
}
function k_estado(c, hoy) {
  if (g(c, 'tipo') === 'ruta') return k_verdadero(g(c, 'liquidadoManual')) ? 'liquidado' : 'ruta';
  const p = k_o(g(c, 'pagosRealizados'), 0);
  if (k_mayorOIgual(p, g(c, 'numeroPagos'))) return 'liquidado';
  if (k_mayorQue(k_pagoIdx(c, hoy), p)) return 'vencido';
  return 'activo';
}
function k_armar(clave, c, ahoraMs) {
  const hoy = ahoraMs;
  const e = k_estado(c, hoy);
  const p = k_o(g(c, 'pagosRealizados'), 0);
  const esRuta = g(c, 'tipo') === 'ruta';
  const puedeCobrar = !esRuta && e !== 'liquidado';
  const pct = k_redondear(k_numero(p) / k_numero(g(c, 'numeroPagos')) * 100);
  const acordado = k_sumar(g(c, 'pagoInicial'), k_numero(g(c, 'numeroPagos')) * k_numero(g(c, 'cuotaSemanal')));
  const cobrado = k_sumar(g(c, 'pagoInicial'), k_numero(p) * k_numero(g(c, 'cuotaSemanal')));
  const pend = Math.max(0, k_numero(acordado) - k_numero(cobrado));
  const nc = k_esNoContactable(c);
  const atraso = Math.max(0, k_pagoIdx(c, hoy) - k_numero(p));
  return {
    clienteId: clave,
    nombre: k_o(g(c, 'nombre'), ''),
    telefono: k_o(g(c, 'telefono'), ''),
    domicilio: k_domicilioEsCoordenadas(g(c, 'domicilio')) ? K_SIN_DIRECCION : k_o(g(c, 'domicilio'), ''),
    estado: e,
    estadoTexto: K_ESTADO_TEXTO[e] ?? e,
    cuota: esRuta ? '—' : k_fmt(g(c, 'cuotaSemanal')),
    diaPago: k_o(g(c, 'diaPago'), ''),
    saldoTexto: esRuta ? '' : pend > 0 ? 'Saldo pendiente: ' + k_fmt(pend) : 'Liquidado',
    mostrarWhatsapp: k_verdadero(g(c, 'telefono')),
    mostrarSaldo: !esRuta,
    mostrarProgreso: !esRuta,
    pagosHechos: p,
    pagosTotal: k_o(g(c, 'numeroPagos'), 0),
    pagosPct: esRuta ? 0 : k_json(pct),
    esNoContactable: nc,
    zonaOriginal: nc && k_verdadero(g(c, 'zonaOriginal')) ? g(c, 'zonaOriginal') : '',
    puedeCobrar,
    historialJson: k_historialDeLaFicha(g(c, 'historialPagos')),
    numCliente: k_texto(k_o(g(c, 'numCliente'), '')),
    zona: k_o(g(c, 'zona'), ''),
    tipo: k_o(g(c, 'tipo'), 'convenio'),
    deudaTotal: esRuta ? '' : k_fmt(acordado),
    inicial: esRuta ? '' : k_fmt(k_o(g(c, 'pagoInicial'), 0)),
    totalAbonado: k_fmt(cobrado),
    saldo: esRuta ? '' : k_fmt(pend),
    fechaInicio: k_fichaFecha(g(c, 'fechaInicio')),
    proximoPago: esRuta ? '' : k_fichaProximoPago(c),
    semanasAtraso: esRuta ? 0 : k_json(atraso),
    montoAtraso: esRuta ? '' : k_fmt(atraso * k_numero(k_o(g(c, 'cuotaSemanal'), 0))),
    notas: k_o(g(c, 'notas'), ''),
  };
}
// Los textos fijos de la transcripción tienen que estar tal cual en el Kotlin.
const TEXTOS_FIJOS = ['"—"', '"Saldo pendiente: "', '"Liquidado"', '"convenio"', '"undefined NaN undefined"',
  '"\\$NaN"', '"\\$-"', '"[object Object]"', '"undefined"'];

// EspejoFicha.arbolDeJs, transcrito
function k_arbolDeJs(d) {
  const m = {};
  for (const k of K_CAMPOS) {
    if (!Object.prototype.hasOwnProperty.call(d, k)) continue;
    const v = d[k];
    if (k === 'historialJson' && typeof v === 'string') { try { m[k] = JSON.parse(v); } catch { m[k] = v; } }
    else m[k] = v;
  }
  return m;
}

// Espejos.aArbol + EspejoArbol.primeraDiferencia, transcritos
function k_aArbol(v) {
  if (v instanceof Map) { const o = {}; for (const [k, x] of v) o[String(k)] = k_aArbol(x); return o; }
  if (Array.isArray(v)) return v.map(k_aArbol);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = k_aArbol(v[k]); return o; }
  return v;
}
function k_muestra(v) {
  if (v == null) return 'nada';
  if (typeof v === 'string') return '«' + (v.length > 60 ? v.slice(0, 60) + '…' : v) + '»';
  if (Array.isArray(v)) return '[' + v.length + ']';
  if (typeof v === 'object') return '{' + Object.keys(v).length + ' campos}';
  return String(v);
}
function k_diferencia(a, b, ruta) {
  const esMapa = x => x != null && typeof x === 'object' && !Array.isArray(x);
  const unir = (r, k) => (r ? r + '.' + k : k);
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
const k_primeraDiferencia = (js, nat) => k_diferencia(js, k_aArbol(nat), '');

// ════════════════════════════════════════════════════════════════════
// DATOS — con la forma que entregan los SDK de Firebase
// ════════════════════════════════════════════════════════════════════
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let azar = mulberry32(20260929);
const uno = arr => arr[Math.floor(azar() * arr.length)];
const dos = n => String(n).padStart(2, '0');
const isoDe = (y, m, d) => `${y}-${dos(m)}-${dos(d)}`;
const dmy = ms => { const d = new REAL_DATE(ms); return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear(); };

/** nameCompare del SDK de Firebase: el orden en que el SDK web mete las claves. */
function ordenFirebase(a, b) { return k_ordenFirebase(a, b); }
/** Un objeto como lo arma snap.val(): claves en orden de Firebase (JS pone solas primero las de índice). */
function objetoFirebase(pares) {
  const o = {};
  for (const [k, v] of [...pares].sort((x, y) => ordenFirebase(x[0], y[0]))) o[k] = v;
  return o;
}
/** Lo que da DataSnapshot.value en Android: objetos → Map (HashMap: sin orden, aquí barajado), arreglos → List. */
function aCrudo(v, barajar = true) {
  if (Array.isArray(v)) return v.map(x => aCrudo(x, barajar));
  if (v && typeof v === 'object') {
    const pares = Object.entries(v).map(([k, x]) => [k, aCrudo(x, barajar)]);
    if (barajar) for (let i = pares.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [pares[i], pares[j]] = [pares[j], pares[i]]; }
    return new Map(pares);
  }
  return v;
}
const ALFABETO_PUSH = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
const clavePush = () => '-N' + Array.from({ length: 18 }, () => uno(ALFABETO_PUSH.split(''))).join('');

const NOMBRES = ['Kenia Judith Ruvalcaba Hernández', 'YANEZ ESPINOZA JORGE ALBERTO', 'josé  ángel garcía', '', 'Ana', 12345, 'ZUÑIGA LOPEZ MARIA', 'María de la Luz'];
const DIAS_PAGO = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo', 'Miercoles', '', 3];
const ZONAS_CLI = ['Centro', 'Álamos', K_ZONA_NC, '', 'Obrera', 'Zona 10', 'Ampliación Unidad Nacional'];
const DOMICILIOS = ['C. 5 DE MAYO "B" 214', 'Lat 23.75700, Lng -99.13481', 'lat 23.1,lng -99.2 extra', ' LAT -23.5 , LNG 99.1',
  'Lat 23, Lng -99', 'Lat 23.1,　Lng -99.1', 'Lat 23.1, Lng', 'Calle Lat 23.1, Lng -99.1', ' Lat 1.0,Lng 2.0',
  'Privada Álamos 3', '', 834, 'Lat 23.757.1, Lng -99.1', 'Lat -0.5, Lng -0.5', 'LAT 1.1 , lng 2.2', '﻿Lat 1.5,Lng 2.5'];
const RAROS = ['', ' 30 ', 'abc', '1,250', '0x1F', '1e3', true, false, 0, -5, 2.5, '5', '30', [7], ' 12　', '-0',
  'Infinity', { a: 1 }, '0b101', '12px', ' ', '.5', '5.'];
function numeroRaro(normal) {
  const x = azar();
  if (x < 0.78) return normal;
  if (x < 0.88) return String(normal);
  return uno(RAROS);
}
function hora() {
  const h = azar() < 0.05 ? 24 : Math.floor(azar() * 24);
  const m = h === 24 ? 0 : Math.floor(azar() * 60);
  const x = azar();
  if (x < 0.4) return `${dos(h)}:${dos(m)}`;
  if (x < 0.8) return `${dos(h)}:${dos(m)}:${dos(h === 24 ? 0 : Math.floor(azar() * 60))}`;
  if (x < 0.95) return `${dos(h)}:${dos(m)}:${dos(h === 24 ? 0 : Math.floor(azar() * 60))}.` + uno(['0', '5', '05', '123', '999', '1234', '000', '000001']);
  return uno(['23:59:60', '25:00', '12:60', '24:01', '24:00:00.001']);   // inválidas en V8 y aquí
}
const FECHAS_DST = ['2026-03-08T02:30', '2026-03-08T01:59:59.999', '2026-03-08T03:00', '2026-11-01T01:30', '2026-11-01T00:59',
  '2026-09-06T00:30', '2026-09-06', '2026-04-04T23:30', '2026-04-05', '2026-03-08', '2026-11-01', '2026-9-6 0:30',
  '2026-04-04T23:59:59', '2026-08-23', '2026-10-25', '2026-03-29'];
const FECHAS_RARAS = ['', 'pronto', '2026-13-01', '2026-07-32', '2026-00-10', '20/07/2026', 'lunes', '2026-7-5T10:00',
  '2026-07-20T10', '2026-07-20T1:00', '2026-07-20T10:00:00 ', '2026-07-20 T10:00', '2026-7-5x', '2026--7-5', '26-7-5'];
const FECHAS_ORILLA = ['2026-02-30', '2026-02-29', '2028-02-29', '0099-01-01', '2026-04-31', '0000-01-01', '2026-12-31', '2027-01-01', '0099-7-5', '0049-07-05'];
function fechaInicioAlAzar(ahora) {
  const x = azar();
  const dias = Math.floor(azar() * 70) * 7 + uno([0, 0, 0, 1, -1, 3, -210]);
  const f = new REAL_DATE(ahora - dias * MS_DIA);
  const y = f.getUTCFullYear(), m = f.getUTCMonth() + 1, d = f.getUTCDate();
  if (x < 0.60) return isoDe(y, m, d);
  if (x < 0.65) return `${y}-${m}-${d}`;
  if (x < 0.69) return uno([' ', ' ', '\t', '　', '\n', '']) + isoDe(y, m, d) + uno(['', ' ', ' ', '﻿']);
  if (x < 0.76) return isoDe(y, m, d) + uno(['T', 'T', 't']) + hora() + uno(['', '', 'Z', 'z', '-06:00', '+05:30', '+0530', '-0000', '+14:00', '+24:00', '-05:60']);
  if (x < 0.80) return `${y}-${uno([m, dos(m)])}-${uno([d, dos(d)])}` + uno([' ', '  ', '\t']) + `${uno([Math.floor(azar() * 24), dos(Math.floor(azar() * 24))])}:${dos(Math.floor(azar() * 60))}` + uno(['', ':30', ':05.5', ' ']);
  if (x < 0.83) return uno(FECHAS_RARAS);
  if (x < 0.85) return uno(FECHAS_ORILLA);
  if (x < 0.87) return ahora - dias * MS_DIA + uno([0, 1, -1, 0.5]);
  if (x < 0.88) return uno([true, [isoDe(y, m, d)], { a: 1 }]);
  if (x < 0.92) return uno(FECHAS_DST);
  return undefined;
}
function pagoAlAzar(ahora) {
  if (azar() < 0.04) return uno(['5/8/2026', 'pago viejo', 304, true]);
  const h = {};
  const cuando = ahora - Math.floor(azar() * 200) * MS_DIA;
  const r = azar();
  if (r < 0.85) h.fecha = azar() < 0.1 ? '28/09/2026' : dmy(cuando);
  else if (r < 0.9) h.fecha = '';
  else if (r < 0.95) h.fecha = 20260928;
  const m = azar();
  if (m < 0.75) h.monto = uno([304, 420, 150, 1250, 304.5, 99.995, 12500, 0.1, -50]);
  else if (m < 0.85) h.monto = uno(['304', '', 'abc', 0]);
  if (azar() < 0.5) h.nota = uno(['', 'abonó en tienda', 'olvidó el monto', 'Ñ «comillas» "dobles" \\ barra\n salto', 7]);
  if (azar() < 0.05) h.extra = { a: [1, 'b'] };
  if (!Object.keys(h).length) h.nota = 'x';   // Firebase no guarda objetos vacíos
  return h;
}
function historialAlAzar(ahora) {
  const x = azar();
  const n = 1 + Math.floor(azar() * 8);
  const pagos = Array.from({ length: n }, () => pagoAlAzar(ahora));
  if (x < 0.55) return pagos;
  if (x < 0.70) return objetoFirebase(pagos.map(p => [clavePush(), p]));
  if (x < 0.78) {
    // índices tan salteados que ningún SDK lo vuelve arreglo (clave mayor ≥ 2 × cuántas)
    const usadas = new Set();
    while (usadas.size < n) usadas.add(2 * n + Math.floor(azar() * 8 * n));
    return objetoFirebase([...usadas].map((k, i) => [String(k), pagos[i]]));
  }
  if (x < 0.83) {
    const claves = ['-5', '007', String(3 + n * 4), clavePush(), '10', '4294967295', '2147483648', '-2147483648', 'a', '_b', 'Z'];
    return objetoFirebase(pagos.map((p, i) => [claves[i % claves.length] + (i >= claves.length ? 'x' + i : ''), p]));
  }
  if (x < 0.86) return uno(['ab', 'pago', 'ñ']);
  if (x < 0.88) return 7;
  return undefined;
}
function clienteAlAzar(ahora) {
  const c = {};
  const r = azar();
  c.tipo = r < 0.25 ? 'ruta' : r < 0.85 ? 'convenio' : uno([undefined, '', 'Ruta', 'convenio ']);
  const esRuta = c.tipo === 'ruta';
  const numeroPagos = uno([4, 10, 12, 20, 30, 52, 1]);
  if (!(esRuta && azar() < 0.6) && azar() < 0.95) c.numeroPagos = numeroRaro(numeroPagos);
  if (azar() < 0.95) c.pagosRealizados = numeroRaro(Math.floor(azar() * (numeroPagos + 3)));
  if (!(esRuta && azar() < 0.6) && azar() < 0.93) c.cuotaSemanal = numeroRaro(uno([304, 420, 150, 1250, 304.5, 0, 2000, 99.995, -40]));
  if (!(esRuta && azar() < 0.6) && azar() < 0.85) c.pagoInicial = numeroRaro(uno([0, 500, 1000, 250.5, 0.0001]));
  c.fechaInicio = fechaInicioAlAzar(ahora);
  c.nombre = uno([...NOMBRES, undefined]);
  c.diaPago = uno([...DIAS_PAGO, undefined]);
  c.zona = uno([...ZONAS_CLI, undefined]);
  if (azar() < 0.15) c.noContactable = uno([true, false, 'si', 1]);
  if (azar() < 0.3) c.zonaOriginal = uno(['Centro', '', 'Obrera', 5]);
  const tel = azar();
  if (tel < 0.6) c.telefono = '834' + Math.floor(1000000 + azar() * 9000000);
  else if (tel < 0.75) c.telefono = 8340000000 + Math.floor(azar() * 1e6);
  else if (tel < 0.8) c.telefono = '';
  if (azar() < 0.85) c.domicilio = uno(DOMICILIOS);
  const nc = azar();
  if (nc < 0.65) c.numCliente = '01-01-0' + Math.floor(1000 + azar() * 9000) + '-' + Math.floor(1000000 + azar() * 9000000);
  else if (nc < 0.8) c.numCliente = uno([1774743, 12345678901234567000, 1e21, 1.5, 0.000001, 1e-7, 2 ** 60, -3, 9007199254740993]);
  if (azar() < 0.5) c.notas = uno(['Paga en la tienda', '', 'Ñ «x»\n"y"', 42]);
  if (azar() < 0.15) c.liquidadoManual = uno([true, false, 'no', 1]);
  if (azar() < 0.1) c.calidadPagoManual = uno(['buena', 'batallozo']);
  if (azar() < 0.1) { c.fotoPersona = true; c.fotoDomicilio = azar() < 0.5; }
  const h = historialAlAzar(ahora);
  if (h !== undefined) c.historialPagos = h;
  for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k];
  return c;
}

// Los instantes: el lunes de siempre, la frontera de la semana (medianoche
// UTC = 18:00 en Monterrey), casi medianoche, fin de año y los cambios de
// horario de Los Ángeles y Santiago.
const AHORAS = [
  Date.UTC(2026, 8, 28, 18, 0, 0),
  Date.UTC(2026, 8, 29, 0, 0, 0) - 1, Date.UTC(2026, 8, 29, 0, 0, 0), Date.UTC(2026, 8, 29, 0, 0, 0) + 1,
  Date.UTC(2026, 8, 29, 5, 58, 0),
  Date.UTC(2027, 0, 1, 0, 0, 0), Date.UTC(2026, 11, 31, 23, 59, 59),
  Date.UTC(2026, 2, 8, 10, 30, 0), Date.UTC(2026, 10, 1, 8, 30, 0),
  Date.UTC(2026, 8, 6, 4, 0, 0), Date.UTC(2026, 3, 5, 3, 0, 0),
];
const AHORA_JUNIT = AHORAS[0];

// ── EL CASO FIJO DE FichaContratoTest ────────────────────────────────
// Lunes 28-sep-2026, 12:00 en Monterrey (18:00 UTC). Un cliente por
// trampa conocida; el comentario de cada uno dice cuál.
function casoJunit() {
  const conv = extra => Object.assign({ tipo: 'convenio', numeroPagos: 30, pagosRealizados: 9, cuotaSemanal: 304, pagoInicial: 500,
    fechaInicio: '2026-07-20', diaPago: 'Lunes', zona: 'Centro' }, extra);
  const hist = (...xs) => xs.map(([fecha, monto, nota]) => { const h = { fecha }; if (monto !== undefined) h.monto = monto; if (nota !== undefined) h.nota = nota; return h; });
  return [
    ['-J01', 'inicio 2026-07-20: «20 jul 2026» y próximo «lun 28 sep» también en Monterrey (v414)', conv({ nombre: 'Kenia Judith Ruvalcaba Hernández',
      numCliente: '01-01-09305-1774743', domicilio: 'C. 5 DE MAYO "B" 214', telefono: '8341600611', notas: 'Paga en la tienda',
      historialPagos: hist(['27/7/2026', 304, ''], ['3/8/2026', 304, 'abonó'], ['10/8/2026', 304]) })],
    ['-J02', 'vencido: once semanas de atraso', conv({ nombre: 'YANEZ ESPINOZA JORGE ALBERTO', fechaInicio: '2026-05-11', pagosRealizados: 10, diaPago: 'Martes' })],
    ['-J03', 'liquidado por pagos', conv({ nombre: 'Ya Liquidado', pagosRealizados: 30 })],
    ['-J04', 'ruta sin monto: cuota «—» y totalAbonado «$0»', { tipo: 'ruta', nombre: 'ZUÑIGA LOPEZ MARIA', zona: 'Obrera', diaPago: 'Lunes', numCliente: '01-01-08624-0077643' }],
    ['-J05', 'ruta cerrada a mano', { tipo: 'ruta', nombre: 'Ruta Cerrada', zona: 'Obrera', diaPago: 'Lunes', liquidadoManual: true, pagosRealizados: 3 }],
    ['-J06', 'números como TEXTO: "5" >= "30" es true (liquidado), la deuda PEGA "500"+9135 y el próximo pago va 51 semanas adelante',
      conv({ nombre: 'Numeros Texto', numeroPagos: '30', pagosRealizados: '5', cuotaSemanal: '304.5', pagoInicial: '500' })],
    ['-J07', 'convenio SIN numeroPagos: activo, porcentaje y atraso nulos', conv({ nombre: 'Sin Plazo', numeroPagos: undefined })],
    ['-J08', 'sin fecha de inicio', conv({ nombre: 'Sin Fecha', fechaInicio: undefined })],
    ['-J09', 'inicio el 1 de enero: no se va al año anterior', conv({ nombre: 'Año Nuevo', fechaInicio: '2027-01-01', pagosRealizados: 0 })],
    ['-J10', 'inicio como instante con zona: el día cambia entre Monterrey y UTC', conv({ nombre: 'Con Hora', fechaInicio: '2026-07-20T22:30:00-06:00' })],
    ['-J11', 'inicio sin ceros «2026-7-5»: calendario local y V8 viejo en hora local', conv({ nombre: 'Sin Ceros', fechaInicio: '2026-7-5' })],
    ['-J12', 'inicio ilegible: se enseña tal cual y no hay próximo pago', conv({ nombre: 'Fecha Rara', fechaInicio: 'pronto' })],
    ['-J13', 'domicilio que son coordenadas', conv({ nombre: 'Solo Ubicacion', domicilio: 'Lat 23.75700, Lng -99.13481' })],
    ['-J14', 'no contactable por zona, con zona original', conv({ nombre: 'Se Mudo', zona: K_ZONA_NC, zonaOriginal: 'Centro' })],
    ['-J15', 'no contactable por bandera, sin zona original', conv({ nombre: 'Bandera NC', noContactable: true })],
    ['-J16', 'teléfono guardado como número', conv({ nombre: 'Tel Numero', telefono: 8341600611 })],
    ['-J17', 'numCliente número y nombre con espacio duro', conv({ nombre: 'josé  ángel garcía', numCliente: 1774743 })],
    ['-J18', 'historial como OBJETO con claves push (Android lo da en desorden), pago sin monto y fecha con ceros', conv({ nombre: 'Historial Push',
      historialPagos: objetoFirebase([['-Nb2', { fecha: '21/9/2026', monto: 304 }], ['-Na9', { fecha: '14/9/2026', nota: 'olvidó el monto' }],
        ['-Nc1', { fecha: '28/09/2026', monto: 420, nota: '' }], ['-N_z', { fecha: '7/9/2026', monto: '304' }]]) })],
    ['-J19', 'historial como texto: Object.values da sus letras', conv({ nombre: 'Historial Texto', historialPagos: 'ab' })],
    ['-J20', 'pagoInicial ilegible: «$NaN»', conv({ nombre: 'Inicial Rara', pagoInicial: 'abc' })],
    ['-J21', 'cuota con decimales y sin enganche', conv({ nombre: 'Cuota Decimal', cuotaSemanal: 304.5, pagoInicial: 0 })],
    ['-J22', 'pagosRealizados ilegible: «undefined NaN undefined»', conv({ nombre: 'Pagos Raros', pagosRealizados: 'abc' })],
    ['-J23', 'año 0099: JS lo lee como 1999', conv({ nombre: 'Anio Corto', fechaInicio: '0099-01-01' })],
    ['-J24', '30 de febrero: se desborda a marzo', conv({ nombre: 'Treinta Feb', fechaInicio: '2026-02-30' })],
    ['-J25', 'más pagos que el plazo: saldo «$0» y «Liquidado»', conv({ nombre: 'Pago De Mas', pagosRealizados: 33 })],
    ['-J26', 'sin tipo ni día de pago', conv({ nombre: 'Sin Tipo', tipo: undefined, diaPago: undefined })],
    ['-J27', 'fecha de inicio como número (milisegundos)', conv({ nombre: 'Fecha Numero', fechaInicio: 1784000000000 })],
    ['-J28', 'pagoInicial "-0": «$-0» y la deuda pegada «$-9,120»', conv({ nombre: 'Menos Cero', pagoInicial: '-0' })],
    ['-J29', 'cuota negativa con atraso cero: 0 × -40 es -0 y JS escribe «$0»', conv({ nombre: 'Cuota Negativa', cuotaSemanal: -40, pagosRealizados: 11 })],
    ['-J30', 'inicio con hora local sin zona y espacios «viejos»', conv({ nombre: 'Hora Local', fechaInicio: '2026-07-20 10:00' })],
  ].map(([k, porque, v]) => { for (const x of Object.keys(v)) if (v[x] === undefined) delete v[x]; return [k, porque, v]; });
}

// Casos sueltos para las pruebas de piezas de FichaContratoTest.
const NUMEROS_JUNIT = [0.1, 0.2, 0.1 + 0.2, 1 / 3, 2 / 3, 304.5, 1e21, 1e-7, 1.5e-7, 0.000001, 123e-20, 5e-324, 1.7976931348623157e308,
  2 ** 53, 2 ** 53 + 2, 2 ** 60, 2 ** 63, 1234567.891, 100, 1e20, 1.2345678901234567e-5, 4.35, 0.07, 1e23, 9.999999999999999e22,
  1.5e-323, 123456789012345680000, -1.5, -0, NaN, Infinity, -Infinity, 99.995, 1.0005, 5e-7, 2.5e-6, 1e15 + 0.3, 0.1 * 3,
  8341600611, 12345678901234567000, 4.94e-322, 2 ** -1022, 144115188075855877, 1.1e-6, 123e18, 0.30000000000000004 * 3];
const TEXTOS_JUNIT = ['', ' ', '30', ' 30 ', '1,250', '12px', '0x1F', '0o17', '0b101', '+0x10', '1e3', '1e400', '.5', '5.', '+.5',
  '-0', 'Infinity', '-Infinity', 'infinity', '1_000', ' 30　', ' 30 ', '1e', 'e1', '..', '0.1', '00012', '-', '+',
  'NaN', '0X1f', '0xg', '0x', '1e-400', '﻿7', '᠎7', '123456789012345678901234567890', '0x1fffffffffffff1'];
const FMT_JUNIT = [0, 304, 304.5, 1250, -1250, '304', ' 304 ', 'abc', '', '-0', -0.0001, '1e400', NaN, Infinity, 'Infinity',
  '-Infinity', true, '0x10', [5], { a: 1 }, 1234567.891, 99.995, -0];
const DOMICILIOS_JUNIT = [...DOMICILIOS, 'lAt 1.0,LnG 2.0', 'Lat 1.0 ,Lng 2.0 y más', 'Lat 1.0,Lng 2.0'];
const FECHAS_JUNIT = ['2026-07-20', '2026-7-5', ' 2026-07-20', '2026-07-20 ', '2026-07-20T00:00', '2026-07-20T10:00:00.5',
  '2026-07-20T10:00:00.123456', '2026-07-20T24:00', '2026-07-20T10:00Z', '2026-07-20T10:00+05:30', '2026-07-20T10:00:00+0530',
  '2026-07-20 10:00', '2026-02-30', '2026-13-01', '2026-07', '2026', '+002026-07-20', '-000001-01-01', '20/07/2026', 'pronto', '',
  '2026-07-20t10:00', '2026-07-20T10:00z', '2026-07-20T10', '0049-7-5', '0099-7-5', '2026-7-5 24:00', '2026-7-5 24:01',
  '2026-07-20T23:59:60', '+275760-09-13', '+275760-09-14', '2026-07-20 ', ' 2026-07-20', '2026T10:00', '2026-07T10:00',
  '1969-12-31T23:59:59.999', 1784000000000, 8.64e15, 8.64e15 + 1, true, false, 0];

// ════════════════════════════════════════════════════════════════════
// PROCESO PADRE
// ════════════════════════════════════════════════════════════════════
if (!modoZona && !modoJunitZona) {
  const hijo = (argsHijo, zona) => {
    const r = spawnSync(process.execPath, [AQUI, ...argsHijo], { env: { ...process.env, TZ: zona }, encoding: 'utf8', maxBuffer: 256 << 20 });
    try { return JSON.parse(r.stdout); } catch { return { error: 'no corrió en ' + zona + ': ' + (r.stderr || r.stdout || '').slice(0, 600) }; }
  };

  if (modoJunit) {
    const porZona = {};
    for (const z of ZONAS_JUNIT) {
      porZona[z] = hijo(['--junit-zona', z], z);
      if (porZona[z].error) { console.error(porZona[z].error); process.exit(1); }
    }
    const datos = {
      ahora: AHORA_JUNIT,
      clientes: casoJunit().map(([k, porque, v]) => ({ clave: k, porque, valor: v })),
      esperado: Object.fromEntries(ZONAS_JUNIT.map(z => [z, porZona[z].esperado])),
      diferenciasDelPort: Object.fromEntries(ZONAS_JUNIT.map(z => [z, porZona[z].diferencias])),
      // Los valores de entrada salen de aquí (JSON no lleva NaN); de cada zona, solo los resultados.
      fechas: Object.fromEntries(ZONAS_JUNIT.map(z => [z, FECHAS_JUNIT.map((v, i) => [v, porZona[z].fechas[i]])])),
      numeros: NUMEROS_JUNIT.map(d => [d, String(d)]),
      textos: TEXTOS_JUNIT.map(s => [s, Number(s)]),
      fmt: FMT_JUNIT.map((v, i) => [v, porZona[ZONAS_JUNIT[0]].fmt[i]]),
      domicilios: DOMICILIOS_JUNIT.map((s, i) => [s, porZona[ZONAS_JUNIT[0]].domicilios[i]]),
      camposDatosFicha: porZona[ZONAS_JUNIT[0]].camposDatosFicha,
    };
    if (modoJunit === '--junit=kotlin') process.stdout.write(kotlinDeLaPrueba(datos));
    else console.log(JSON.stringify(datos, (k, v) => (typeof v === 'number' && !isFinite(v) ? String(v) : v)));
    // Antes de salir, que llegue todo lo escrito: con la salida a una tubería (spawnSync, el CI), process.exit() corta lo que quedó en cola (v476: banco-angel daba 18 de 175 casos con la máquina cargada).
    await new Promise(r => process.stdout.write('', r));
    process.exit(0);
  }

  let total = 0, fallos = 0;
  console.log('\n  ── espejo de la ficha del cliente ──   (' + ruta.replace(RAIZ + '/', '') + ')');
  for (const z of ZONAS) {
    const s = hijo(['--zona', z, ruta], z);
    const hechos = s.hechos || [], malos = s.fallos || (s.error ? [s.error] : ['sin salida']);
    total += hechos.length + malos.length; fallos += malos.length;
    console.log('\n  ' + z);
    for (const h of hechos) console.log('  ✓ ' + h);
    for (const f of malos) console.log('  ✗ ' + f);
  }

  // Las piezas del teléfono están conectadas (lectura del Kotlin y del JS).
  {
    const hechos = [], malos = [];
    const comprueba = (que, ok, detalle) => (ok ? hechos : malos).push(que + (!ok && detalle ? '  — ' + detalle : ''));
    const leer = r => readFileSync(join(RAIZ, 'native-plugins', r), 'utf8');
    const plugin = leer('nativesheet/java/mx/controla/convau/NativeSheetPlugin.kt');
    const espejo = leer('nativesheet/java/mx/controla/convau/EspejoFicha.kt');
    const espejos = leer('firebase/java/mx/controla/convau/Espejos.kt');
    const puente = leer('firebase/java/mx/controla/convau/FirebaseNativeBridge.kt');
    const html = readFileSync(ruta, 'utf8');
    const mostrar = plugin.slice(plugin.indexOf('fun mostrarCliente(call: PluginCall) {'), plugin.indexOf('private fun mostrarClienteEnPrincipal'));
    comprueba('NativeSheetPlugin.mostrarCliente compara ANTES de pasar al hilo principal',
      mostrar.indexOf('compararFichaEnEspejo(call)') > 0 && mostrar.indexOf('compararFichaEnEspejo(call)') < mostrar.indexOf('ShellNav.enPrincipal'));
    comprueba('…con Espejos.comparar("ficha", "Ficha del cliente", …, confirmar = true) y la hoja no se toca',
      /Espejos\.comparar\("ficha", "Ficha del cliente", arbolDeJs, confirmar = true\)/.test(mostrar) &&
      !/ClienteSheet|mostrarUnaSola/.test(mostrar.slice(mostrar.indexOf('private fun compararFichaEnEspejo'))));
    comprueba('…y un fallo del espejo se traga (try/catch con Traza)', /catch \(t: Throwable\) \{\s*Traza\.anota\("NativeSheetPlugin\.espejoFicha", t\)/.test(mostrar));
    comprueba('EspejoFicha: interruptor ACTIVO, busca por clienteId en la cartera cruda y arma con FichaContrato',
      /const val ACTIVO = (true|false)/.test(espejo) && /FirebaseNativeBridge\.clientesCrudosParaEspejo\(\)/.test(espejo) &&
      /it\.first == clave/.test(espejo) && /FichaContrato\.armar\(crudo, ahoraMs\)/.test(espejo) && /for \(k in FichaContrato\.CAMPOS\)/.test(espejo));
    comprueba('…el interruptor está encendido', /const val ACTIVO = true/.test(espejo));
    comprueba('openModal manda la clave como clienteId y llama a NS.mostrarCliente(datosFicha)',
      /clienteId: k,/.test(html) && /await NS\.mostrarCliente\(datosFicha\)/.test(html));
    comprueba('la base común existe: Espejos.comparar con confirmación y la cartera cruda del puente',
      /fun comparar\(\s*nombre: String, titulo: String, deJs: Any\?, confirmar: Boolean = true,/.test(espejos) &&
      /fun clientesCrudosParaEspejo\(\): List<Pair<String, Map<String, Any\?>>>\?/.test(puente) && /"espejos", Espejos\.resumen\(\)/.test(puente));
    comprueba('Ajustes → Permisos pinta los espejos de la v417 (donde sale «Ficha del cliente»)', /function _ajFbEspejosTexto\(\)/.test(html));
    comprueba('los textos fijos de la transcripción están tal cual en FichaContrato.kt',
      TEXTOS_FIJOS.every(t => KT.includes(t)), TEXTOS_FIJOS.filter(t => !KT.includes(t)).join(' '));

    // v417 · la ficha directa
    const hoySheet = leer('hoy/java/mx/controla/convau/HoySheet.kt');
    const carteraSheet = leer('cartera/java/mx/controla/convau/CarteraSheet.kt');
    const shellNav = leer('shell/java/mx/controla/convau/ShellNav.kt');
    const directa = leer('nativesheet/java/mx/controla/convau/FichaDirecta.kt');
    const turnosKt = leer('nucleo/java/mx/controla/convau/FichaTurnos.kt');
    const hoja = leer('nativesheet/java/mx/controla/convau/ClienteSheet.kt');
    const emitirFicha = hoySheet.slice(hoySheet.indexOf('private fun emitirFicha('));
    comprueba('ficha directa · Hoy: el toque abre por ShellNav.fichaDirecta ANTES de avisar a JS, y el aviso lleva el turno',
      /onFicha = \{ id -> emitirFicha\(id\) \}/.test(hoySheet) && emitirFicha.indexOf('ShellNav.fichaDirecta(this, clienteId)') > 0 &&
      emitirFicha.indexOf('ShellNav.fichaDirecta(') < emitirFicha.indexOf('HoySheetPlugin.emitirEvento("verFichaCliente", datos)') &&
      /datos\.put\("fichaDirecta", it\)/.test(emitirFicha));
    const verFichaCartera = carteraSheet.slice(carteraSheet.indexOf('private fun notificarVerFicha('), carteraSheet.indexOf('private fun notificarLlamar('));
    comprueba('ficha directa · Cartera: lo mismo, en el mismo punto del toque',
      verFichaCartera.indexOf('ShellNav.fichaDirecta(this, cliente.clienteId)') > 0 &&
      verFichaCartera.indexOf('ShellNav.fichaDirecta(') < verFichaCartera.indexOf('CarteraSheetPlugin.notificar("verFichaCliente", datos)'));
    comprueba('ficha directa · ShellNav tiene el gancho y NativeSheetPlugin.load() lo registra',
      /@Volatile var abrirFichaDirecta: \(\(Activity, String\) -> Long\?\)\? = null/.test(shellNav) &&
      /ShellNav\.abrirFichaDirecta = \{ act, clave -> FichaDirecta\.alTocar\(act, clave\) \}/.test(plugin));
    const enPrincipal = plugin.slice(plugin.indexOf('private fun mostrarClienteEnPrincipal('));
    comprueba('ficha directa · mostrarCliente mira primero si ya la abrió Kotlin, y si no sigue el camino de siempre',
      enPrincipal.indexOf('FichaDirecta.alLlegarDeJs(call)') > 0 && enPrincipal.indexOf('FichaDirecta.alLlegarDeJs(call)') < enPrincipal.indexOf('actividadDestino()'));
    comprueba('ficha directa · la hoja de Kotlin sale por ShellNav.mostrarUnaSola con la etiqueta de siempre (cerrarCliente la encuentra)',
      /fun abrirDesdeKotlin\([^)]*\): ClienteSheet\? \{[\s\S]*?ShellNav\.mostrarUnaSola\(act\.supportFragmentManager, "clienteSheet", hoja\)/.test(plugin));
    comprueba('ficha directa · interruptor FICHA_DIRECTA y compuerta sobre el MISMO espejo ("ficha")',
      /private const val FICHA_DIRECTA = (true|false)/.test(directa) && /Espejos\.de\("ficha", "Ficha del cliente"\)/.test(directa));
    comprueba('…el interruptor está encendido', /private const val FICHA_DIRECTA = true/.test(directa));
    const ordenCompuerta = ['!interruptor ->', '!espejoActivo ->', 'difieren > 0 ->', 'errores > 0 ->', 'identicas == 0 ->', 'else -> null'].map(x => turnosKt.indexOf(x));
    const ordenTurno = ['turnoJs <= 0L ->', 'turnoJs < turno ->', 'turnoJs > turno || claveJs != clave ->', '!hojaViva ->', 'else -> AlLlegar.COMPLETAR'].map(x => turnosKt.indexOf(x));
    comprueba('ficha directa · FichaTurnos.kt tiene las condiciones en el orden transcrito (compuerta y pedido de JS)',
      [ordenCompuerta, ordenTurno].every(o => o.every((x, i) => x > 0 && (i === 0 || x > o[i - 1]))), JSON.stringify([ordenCompuerta, ordenTurno]));
    const completar = hoja.slice(hoja.indexOf('fun completar('), hoja.indexOf('private fun pintar('));
    comprueba('ficha directa · completar en sitio no toca arguments ni cambia la pestaña',
      completar.length > 0 && !/arguments\s*=/.test(completar) && /if \(primeraVez\) activarTab\(view, 0, animar = false\)/.test(hoja));
    // v419: los dos avisos pasan por _abrirFichaDesdeNativo (que ya no calla
    // si la ficha no abre) y ése le pasa el turno a openModal.
    comprueba('ficha directa · JS pasa el turno: los dos avisos, openModal y datosFicha',
      /HS\.addListener\('verFichaCliente', d=>\{ window\._abrirFichaDesdeNativo\(d && d\.clienteId, d && d\.fichaDirecta, 'Hoy'\); \}\)/.test(html) &&
      /window\._abrirFichaDesdeNativo\(datos && datos\.clienteId, datos && datos\.fichaDirecta, 'Cartera'\)/.test(html) &&
      /window\._abrirFichaDesdeNativo = function\(k, fichaDirecta, desde\)\{[\s\S]*?\.then\(\(\)=>window\.openModal\(clave, fichaDirecta\)\)/.test(html) &&
      /window\.openModal=async function\(k, fichaDirecta\)\{/.test(html) && /fichaDirecta: Number\(fichaDirecta\) \|\| 0,/.test(html));
    comprueba('ficha directa · Permisos la pinta', /function _ajFbFichaDirectaTexto\(\)/.test(html) && /"fichaDirecta", FichaDirecta\.resumen\(\)/.test(puente));
    total += hechos.length + malos.length; fallos += malos.length;
    console.log('\n  conexiones');
    for (const h of hechos) console.log('  ✓ ' + h);
    for (const f of malos) console.log('  ✗ ' + f);
  }
  console.log('\n════ comprobaciones: ' + total + ' · PROBLEMAS: ' + fallos + ' ════\n');
  process.exit(fallos ? 1 : 0);
}

// ════════════════════════════════════════════════════════════════════
// PROCESO HIJO — en SU zona horaria
// ════════════════════════════════════════════════════════════════════
const ZONA = args[1];
const html = readFileSync(ruta, 'utf8');
function recortar(inicio, desde = 0) {
  const i = html.indexOf(inicio, desde);
  if (i < 0) return null;
  let k = html.indexOf('{', i), prof = 0; const pila = [];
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
const linea = re => { const m = html.match(re); return m ? m[0] : ''; };
/**
 * openModal HASTA el final de su rama nativa: la cabecera tal cual, el
 * bloque `if (NS) { … }` entero (que siempre sale con return) y la llave
 * que cierra. Lo que sigue es el modal HTML para el navegador, que toca
 * el DOM y que con la hoja nativa nunca corre; además trae un
 * `.replace(/'/g, …)` que ningún recortador de llaves sin lexer de
 * expresiones regulares atraviesa.
 */
function openModalNativo() {
  const i = html.indexOf('window.openModal=async function(');
  if (i < 0) return null;
  const j = html.indexOf('if (NS) {', i);
  const bloque = j < 0 ? null : recortar('if (NS) {', j);
  return bloque ? html.slice(i, j) + bloque + '\n};' : null;
}
const CODIGO = [
  recortar('function fmt(n)'), recortar('function estadoCliente(c)'), recortar('function pagoIdx(c)'),
  recortar('function pcolor(p)'), recortar('function getHist(c)'),
  linea(/const ZONA_NC = '[^']*';/), recortar('function esNoContactable(c)'),
  recortar('function _fechaDeCalendario(v)') || '', recortar('function _fichaFecha(iso)'),
  recortar('function _fichaProximoPago(c)'), recortar('function _fichaPendientes(clienteKey)'),
  recortar('function _domicilioEsCoordenadas(txt)'),
  linea(/let _turnoFicha = 0;/), linea(/let _ultimaFichaK = '';/), linea(/let _ultimaFichaT = 0;/),
  openModalNativo(),
];
if (CODIGO.some(x => x == null)) {
  process.stdout.write(JSON.stringify({ hechos: [], fallos: ['no se encontró alguna función de la ficha en ' + ruta] }));
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

const reloj = { ahora: AHORAS[0] };
class FakeDate extends REAL_DATE {
  constructor(...a) { if (a.length === 0) super(reloj.ahora); else super(...a); }
  static now() { return reloj.ahora; }
}
const capturas = [], alertas = [];
// La simulación de la ficha directa (sección 9) cambia estos dos.
let manejadorNS = d => { capturas.push(d); return Promise.resolve(); };
let fotosDe = async k => ({ origen: 'memoria', fotos: { persona: 'data:persona-' + k, domicilio: 'data:domicilio-' + k } });
const win = {
  Capacitor: { Plugins: { NativeSheet: { mostrarCliente(d) { return manejadorNS(d); } } } },
  _COMPROMISOS: { x1: { clienteKey: '-J01', tipo: 'pago', fecha: '2026-09-30', hora: '10:00', monto: 304, nota: 'viene el miércoles', estado: 'pendiente' } },
  // Fotos «de la memoria»: van en datosFicha pero NO se comparan.
  _fotoFicha: (k, ms) => fotosDe(k, ms),
};
const ctx = vm.createContext({ Date: FakeDate, window: win, console: { error() {}, log() {}, warn() {} }, alert: m => alertas.push(String(m)) });
vm.runInContext(`var DB = {};\nfunction _prepararListenersHojaNativa(){}\n${CODIGO.join('\n')}\n` +
  `globalThis.__abrir = async function(db, k){ DB = db; _ultimaFichaK = ''; await window.openModal(k); };\n` +
  `globalThis.__ponerDB = function(db){ DB = db; _ultimaFichaK = ''; };\n` +
  `globalThis.__f = { fmt, _fichaFecha, _fichaProximoPago, _domicilioEsCoordenadas };`, ctx);

/** openModal de producción → lo que llega a mostrarCliente → el viaje por JSON del puente. */
async function datosFichaDeJs(db, k, ahora) {
  reloj.ahora = ahora; capturas.length = 0;
  await ctx.__abrir(db, k);
  if (capturas.length !== 1) return null;
  return JSON.parse(JSON.stringify(capturas[0]));
}
/** V8 de verdad: new Date(v).getTime(). */
const v8 = v => new REAL_DATE(v).getTime();
const mismoTiempo = (a, b) => (isNaN(a) && isNaN(b)) || a === b;

if (modoJunitZona) {
  const esperado = {}, diferencias = {};
  for (const [k, , v] of casoJunit()) {
    const d = await datosFichaDeJs({ [k]: v }, k, AHORA_JUNIT);
    esperado[k] = k_arbolDeJs(d);
    diferencias[k] = k_primeraDiferencia(esperado[k], k_armar(k, aCrudo(v), AHORA_JUNIT));
  }
  const muestra = await datosFichaDeJs({ '-J01': casoJunit()[0][2] }, '-J01', AHORA_JUNIT);
  process.stdout.write(JSON.stringify({
    esperado, diferencias,
    fechas: FECHAS_JUNIT.map(s => (isNaN(v8(s)) ? null : v8(s))),
    fmt: FMT_JUNIT.map(v => ctx.__f.fmt(v)),
    domicilios: DOMICILIOS_JUNIT.map(s => ctx.__f._domicilioEsCoordenadas(s)),
    camposDatosFicha: Object.keys(muestra),
  }, (k, v) => (typeof v === 'number' && !isFinite(v) ? String(v) : v)));
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// ── La ficha directa: FichaTurnos.kt transcrito y un mundo simulado ──
const KT_TURNOS = readFileSync(join(RAIZ, 'native-plugins', 'nucleo', 'java', 'mx', 'controla', 'convau', 'FichaTurnos.kt'), 'utf8');
const DOBLE_TOQUE_MS = Number(/const val DOBLE_TOQUE_MS = (\d+)L/.exec(KT_TURNOS)[1]);
function k_FichaTurnos() {
  return {
    turno: 0, clave: '', abiertaMs: null,
    esDobleToque(clave, viva, ahora) { return viva && clave === this.clave && this.abiertaMs !== null && ahora - this.abiertaMs < DOBLE_TOQUE_MS; },
    abierta(clave, ahora) { this.turno += 1; this.clave = clave; this.abiertaMs = ahora; return this.turno; },
    alLlegarDeJs(t, clave, viva) {
      if (t <= 0) return 'CAMINO_DE_SIEMPRE';
      if (t < this.turno) return 'IGNORAR_VIEJO';
      if (t > this.turno || clave !== this.clave) return 'CAMINO_DE_SIEMPRE';
      if (!viva) return 'IGNORAR_CERRADA';
      return 'COMPLETAR';
    },
  };
}
const CODIGO_OPENMODAL_ACTUAL = null;
/**
 * Corre los casos de la ficha directa con el openModal de este
 * index.html (o con `buscar` → `poner` aplicado, para la prueba negativa).
 */
async function casosFichaDirecta(buscar, poner) {
  let contexto = ctx;
  const openModalOriginal = win.openModal;   // el otro contexto lo pisa en el mismo `window`
  if (buscar) {
    contexto = vm.createContext({ Date: FakeDate, window: win, console: { error() {}, log() {}, warn() {} }, alert: m => alertas.push(String(m)) });
    vm.runInContext(`var DB = {};\nfunction _prepararListenersHojaNativa(){}\n${CODIGO.join('\n').replace(buscar, poner)}\n` +
      `globalThis.__ponerDB = function(db){ DB = db; _ultimaFichaK = ''; };`, contexto);
  }
  const cli = (nombre, extra) => Object.assign({ tipo: 'convenio', numeroPagos: 30, pagosRealizados: 9, cuotaSemanal: 304,
    fechaInicio: '2026-07-20', diaPago: 'Lunes', zona: 'Centro', nombre }, extra);
  const DBX = { '-X': cli('Equis', { fotoPersona: true }), '-Y': cli('Ye'), '-Z': cli('Zeta') };
  const CARTERA_NATIVA = new Set(['-X', '-Y']);   // -Z todavía no llega al SDK nativo
  const salida = [];

  async function correr(nombre, compuertaAbierta, pasos, espera) {
    const m = { t: k_FichaTurnos(), hoja: null, hojaK: null, abiertas: [], eventos: [], enVuelo: [], ignoradas: 0, reloj: AHORA_JUNIT };
    let fotoLenta = null;
    const mostrarUnaSola = h => { if (m.hoja) m.hoja.viva = false; m.hoja = h; m.abiertas.push(h.origen + ':' + h.clave); };
    manejadorNS = d0 => {
      const d = JSON.parse(JSON.stringify(d0));   // el puente
      // FichaDirecta.alLlegarDeJs
      const turnoJs = typeof d.fichaDirecta === 'number' ? Math.trunc(d.fichaDirecta) : 0;
      if (turnoJs > 0) {
        const h = m.hojaK;
        const viva = !!h && h.viva && h.clave === d.clienteId;
        const r = m.t.alLlegarDeJs(turnoJs, d.clienteId, viva);
        if (r === 'COMPLETAR') { h.completada++; h.fotoPersona = d.fotoPersona; h.pendientes = d.pendientesJson; return Promise.resolve({ fichaDirecta: 'completada en sitio' }); }
        if (r === 'IGNORAR_VIEJO' || r === 'IGNORAR_CERRADA') { m.ignoradas++; return Promise.resolve({ fichaDirecta: 'sin abrir' }); }
      }
      mostrarUnaSola({ clave: d.clienteId, origen: 'js', viva: true, completada: 0 });
      return Promise.resolve();
    };
    fotosDe = async k => {
      if (fotoLenta) { const p = fotoLenta; return p.then(() => ({ origen: 'red', fotos: { persona: 'data:persona-' + k, domicilio: '' } })); }
      return { origen: 'memoria', fotos: { persona: 'data:persona-' + k, domicilio: '' } };
    };
    reloj.ahora = m.reloj;
    contexto.__ponerDB(DBX);
    const compuerta = compuertaAbierta ? null : 'el espejo aún no confirma ninguna ficha en esta sesión';
    for (const paso of pasos) {
      const [que, arg] = paso;
      if (que === 'tocar') {   // FichaDirecta.alTocar + emitirFicha (HoySheet / CarteraSheet)
        let turno = null;
        if (compuerta === null && CARTERA_NATIVA.has(arg)) {
          const viva = !!m.hojaK && m.hojaK.viva;
          if (m.t.esDobleToque(arg, viva, m.reloj)) turno = m.t.turno;
          else { const h = { clave: arg, origen: 'kotlin', viva: true, completada: 0 }; mostrarUnaSola(h); m.hojaK = h; turno = m.t.abierta(arg, m.reloj); }
        }
        m.eventos.push(turno === null ? { clienteId: arg } : { clienteId: arg, fichaDirecta: turno });
      } else if (que === 'cerrar') { if (m.hoja) m.hoja.viva = false; }
      else if (que === 'tick') { m.reloj += arg; reloj.ahora = m.reloj; }
      else if (que === 'fotosLentas') { let soltar; fotoLenta = new Promise(r => { soltar = r; }); fotoLenta.soltar = soltar; }
      else if (que === 'soltarFotos') { const f = fotoLenta; fotoLenta = null; f.soltar(); await Promise.all(m.enVuelo); }
      else if (que === 'js') {   // JS recibe los avisos pendientes, en orden (el listener de Hoy)
        while (m.eventos.length) {
          const ev = m.eventos.shift();
          const p = win.openModal(ev.clienteId, ev.fichaDirecta);
          if (arg === 'sin esperar') m.enVuelo.push(p); else await p;
        }
      } else if (que === 'campana') { await win.openModal(arg); }   // otro camino: openModal sin turno
    }
    await Promise.all(m.enVuelo);
    const vivas = [m.hoja].filter(h => h && h.viva).length;
    const r = espera(m);
    salida.push({ nombre, ok: r === true && vivas <= 1, detalle: (r === true ? '' : r + ' · ') + 'abiertas ' + JSON.stringify(m.abiertas) +
      ' · final ' + JSON.stringify(m.hoja) + ' · ignoradas ' + m.ignoradas });
  }
  const X = '-X', Y = '-Y', Z = '-Z';
  const es = (cond, que) => (cond ? true : que);
  await correr('misma ficha: Kotlin la abre y JS la completa en sitio (fotos y pendientes), sin abrir otra', true,
    [['tocar', X], ['js']],
    m => es(m.abiertas.join() === 'kotlin:-X' && m.hoja.viva && m.hoja.completada === 1 && m.hoja.fotoPersona === 'data:persona--X' && m.hoja.pendientes === '[]', 'no se completó en sitio'));
  await correr('doble toque: una sola ficha y JS la completa', true,
    [['tocar', X], ['tick', 120], ['tocar', X], ['js']],
    m => es(m.abiertas.join() === 'kotlin:-X' && m.hoja.viva && m.hoja.completada >= 1, 'se abrió de más o no se completó'));
  await correr('otra ficha antes de que llegue JS: la vieja no se reabre y la nueva se completa', true,
    [['tocar', X], ['tick', 60], ['tocar', Y], ['js']],
    m => es(m.abiertas.join() === 'kotlin:-X,kotlin:-Y' && m.hoja.clave === Y && m.hoja.viva && m.hoja.completada === 1 && m.ignoradas === 1, 'parpadeó o no se completó'));
  await correr('cierre a medias: el gestor la cierra antes de que llegue JS y no se reabre sola', true,
    [['tocar', X], ['cerrar'], ['js']],
    m => es(m.abiertas.join() === 'kotlin:-X' && !m.hoja.viva && m.ignoradas === 1, 'se reabrió'));
  await correr('cerrar y volver a tocar enseguida: la segunda se completa', true,
    [['tocar', X], ['cerrar'], ['tick', 100], ['tocar', X], ['js']],
    m => es(m.abiertas.join() === 'kotlin:-X,kotlin:-X' && m.hoja.viva && m.hoja.completada === 1, 'la reabierta se quedó sin completar'));
  await correr('fotos lentas y otro cliente mientras: JS abandona la vieja y completa la nueva', true,
    [['fotosLentas'], ['tocar', X], ['js', 'sin esperar'], ['tocar', Y], ['js', 'sin esperar'], ['soltarFotos']],
    m => es(m.abiertas.join() === 'kotlin:-X,kotlin:-Y' && m.hoja.clave === Y && m.hoja.viva && m.hoja.completada === 1, 'quedó la vieja o sin completar'));
  await correr('compuerta cerrada: todo como en la v416 (el aviso va sin turno y JS abre la ficha)', false,
    [['tocar', X], ['js']],
    m => es(m.abiertas.join() === 'js:-X' && m.hoja.viva, 'no abrió por JS'));
  await correr('cliente que aún no está en la cartera nativa: lo abre JS', true,
    [['tocar', Z], ['js']],
    m => es(m.abiertas.join() === 'js:-Z' && m.hoja.viva, 'no abrió por JS'));
  await correr('un openModal sin turno (la campana) con una directa abierta: el camino de siempre', true,
    [['tocar', X], ['js'], ['campana', Y]],
    m => es(m.abiertas.join() === 'kotlin:-X,js:-Y' && m.hoja.clave === Y && m.hoja.viva, 'no abrió la de la campana'));
  manejadorNS = d => { capturas.push(d); return Promise.resolve(); };
  fotosDe = async k => ({ origen: 'memoria', fotos: { persona: 'data:persona-' + k, domicilio: 'data:domicilio-' + k } });
  win.openModal = openModalOriginal;
  return salida;
}

// ── Las comprobaciones de esta zona ──────────────────────────────────
const hechos = [], fallos = [];
const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push(que + (!ok && detalle !== undefined ? '  — ' + detalle : ''));
const desfaseAhora = -new REAL_DATE(AHORA_JUNIT).getTimezoneOffset();

// 1 · los campos: lo que manda openModal es exactamente CAMPOS + EXCLUIDOS
{
  const d = await datosFichaDeJs({ '-J01': casoJunit()[0][2] }, '-J01', AHORA_JUNIT);
  const esperadas = [...K_CAMPOS, ...K_EXCLUIDOS].sort().join(',');
  const llegan = d ? Object.keys(d).sort().join(',') : '(no abrió)';
  comprueba(`datosFicha trae ${K_CAMPOS.length} campos portados + ${K_EXCLUIDOS.length} excluidos, ninguno sin clasificar`,
    esperadas === llegan, 'sin clasificar: ' + (d ? Object.keys(d).filter(k => !K_CAMPOS.includes(k) && !K_EXCLUIDOS.includes(k)).join(',') : '') +
    ' · faltan: ' + [...K_CAMPOS, ...K_EXCLUIDOS].filter(k => !d || !(k in d)).join(','));
  const conFotos = await datosFichaDeJs({ '-J01': { ...casoJunit()[0][2], fotoPersona: true } }, '-J01', AHORA_JUNIT);
  comprueba('los excluidos de verdad no salen del cliente: fotos de _fotoFicha y compromisos de /compromisos',
    !!conFotos && conFotos.fotoPersona === 'data:persona--J01' && JSON.parse(conFotos.pendientesJson).length === 1,
    conFotos && JSON.stringify([conFotos.fotoPersona, conFotos.pendientesJson]));
}

// 2 · la ficha completa: miles de clientes al azar
{
  azar = mulberry32(20260929);
  let n = 0, malos = 0, primera = '', noAbrio = 0;
  const vistos = { liquidado: 0, vencido: 0, activo: 0, ruta: 0, textoNum: 0, nan: 0, histObjeto: 0, coords: 0, nc: 0, invalida: 0 };
  for (let i = 0; i < 3000; i++) {
    const ahora = AHORAS[i % AHORAS.length] + uno([0, 0, 7, -7, 14, 35]) * MS_DIA + (azar() < 0.2 ? Math.floor(azar() * MS_DIA) : 0);
    const k = clavePush();
    const v = clienteAlAzar(ahora);
    const d = await datosFichaDeJs({ [k]: v }, k, ahora);
    if (!d) { noAbrio++; continue; }
    const js = k_arbolDeJs(d);
    const nat = k_armar(k, aCrudo(v), ahora);
    const dif = k_primeraDiferencia(js, nat);
    n++;
    vistos[js.estado]++;
    if (typeof v.numeroPagos === 'string' || typeof v.pagosRealizados === 'string') vistos.textoNum++;
    if (js.pagosPct === null || js.semanasAtraso === null) vistos.nan++;
    if (v.historialPagos && typeof v.historialPagos === 'object' && !Array.isArray(v.historialPagos)) vistos.histObjeto++;
    if (js.domicilio === K_SIN_DIRECCION) vistos.coords++;
    if (js.esNoContactable) vistos.nc++;
    if (js.proximoPago === 'undefined NaN undefined') vistos.invalida++;
    if (dif) { malos++; if (!primera) primera = dif + '   ← ' + JSON.stringify(v).slice(0, 300) + ' @' + ahora; }
  }
  comprueba(`ficha completa: ${n} clientes al azar, idénticos a openModal`, malos === 0 && noAbrio === 0,
    `${malos} difieren, ${noAbrio} no abrieron · ${primera}`);
  comprueba(`…y la prueba ejerce las trampas (${Object.entries(vistos).map(([a, b]) => a + ' ' + b).join(', ')})`,
    Object.values(vistos).every(x => x >= 5), JSON.stringify(vistos));
}

// 3 · el caso fijo de FichaContratoTest
{
  let malos = [];
  for (const [k, porque, v] of casoJunit()) {
    const d = await datosFichaDeJs({ [k]: v }, k, AHORA_JUNIT);
    const dif = d ? k_primeraDiferencia(k_arbolDeJs(d), k_armar(k, aCrudo(v), AHORA_JUNIT)) : 'no abrió';
    if (dif) malos.push(k + ' (' + porque + '): ' + dif);
  }
  comprueba(`caso fijo de FichaContratoTest: ${casoJunit().length} clientes-trampa idénticos`, malos.length === 0, malos.slice(0, 3).join(' | '));
  const d1 = await datosFichaDeJs({ '-J01': casoJunit()[0][2] }, '-J01', AHORA_JUNIT);
  if (ZONA === 'America/Monterrey') {
    comprueba('en Monterrey la ficha dice «20 jul 2026» y «lun 28 sep» (la corrección de la v414)',
      d1 && d1.fechaInicio === '20 jul 2026' && d1.proximoPago === 'lun 28 sep', d1 && d1.fechaInicio + ' · ' + d1.proximoPago);
  }
}

// 4 · new Date(texto) contra V8: la gramática que el Kotlin dice leer
{
  azar = mulberry32(4172026);
  const casos = [...FECHAS_JUNIT.filter(x => typeof x === 'string'), ...FECHAS_DST, ...FECHAS_RARAS, ...FECHAS_ORILLA];
  for (let i = 0; i < 30000; i++) {
    const v = fechaInicioAlAzar(AHORAS[i % AHORAS.length] + Math.floor(azar() * 400) * MS_DIA);
    if (v !== undefined) casos.push(v);
  }
  const malos = casos.filter(s => !mismoTiempo(v8(s), k_nuevaFecha(typeof s === 'object' ? aCrudo(s) : s)));
  comprueba(`new Date(v): ${casos.length} valores iguales a V8 (ISO, AAAA-M-D viejo, horas, zonas, números)`, malos.length === 0,
    malos.slice(0, 5).map(s => JSON.stringify(s) + ': V8 ' + v8(s) + ' · k ' + k_nuevaFecha(s)).join(' | '));
  // Lo que V8 adivina y el Kotlin NO sabe leer: el espejo lo dirá como diferencia (nunca lo acepta callado).
  const fuera = ['07/20/2026', '5/8/2026', '2026/07/20', 'Jul 20 2026', '20 jul 2026', '12', '2026-07-20Z', '12026-07-20',
    '02026-07-20', '2026-007-05', '-000000-01-01', '2026-07-20 10:00:00Z', '0012-7-5'];
  const aceptadas = fuera.filter(s => !isNaN(k_nuevaFecha(s)));
  const v8Lee = fuera.filter(s => !isNaN(v8(s))).length;
  comprueba(`fuera de lo que se sabe leer: ${v8Lee} de ${fuera.length} los adivina V8 y el Kotlin da inválida (el espejo avisa)`,
    aceptadas.length === 0 && v8Lee >= 10, aceptadas.join(' | '));
}

// 5 · _fichaFecha y _fichaProximoPago contra las funciones reales
{
  azar = mulberry32(28092026);
  let n = 0; const malos = [];
  for (let i = 0; i < 20000; i++) {
    const ahora = AHORAS[i % AHORAS.length];
    const fi = fechaInicioAlAzar(ahora);
    const pr = azar() < 0.85 ? Math.floor(azar() * 60) : uno(RAROS);
    const cli = { fechaInicio: fi, pagosRealizados: pr };
    for (const x of Object.keys(cli)) if (cli[x] === undefined) delete cli[x];
    const crudo = aCrudo(cli);
    const a = [ctx.__f._fichaFecha(fi), ctx.__f._fichaProximoPago(cli)];
    const b = [k_fichaFecha(g(crudo, 'fechaInicio')), k_fichaProximoPago(crudo)];
    n++;
    if (a[0] !== b[0] || a[1] !== b[1]) malos.push(JSON.stringify(cli) + ': JS ' + JSON.stringify(a) + ' · k ' + JSON.stringify(b));
  }
  comprueba(`_fichaFecha y _fichaProximoPago: ${n} pares iguales (incluidos los días de cambio de horario)`, malos.length === 0, malos.slice(0, 3).join(' | '));
}

// 6 · Number(texto), fmt y el domicilio contra JS
{
  azar = mulberry32(7);
  const alf = [...'0123456789+-.eExXoObB_ ,aIfinty  　﻿᠎'];
  const casos = [...TEXTOS_JUNIT];
  for (let i = 0; i < 100000; i++) casos.push(Array.from({ length: Math.floor(azar() * 9) }, () => uno(alf)).join(''));
  for (let i = 0; i < 20000; i++) casos.push(String(Math.round((azar() - 0.3) * 1e7) / uno([1, 10, 100, 1000])) + uno(['', ' ', 'e2', '.']));
  const malos = casos.filter(s => !Object.is(Number(s), k_textoANumero(s)));
  comprueba(`Number(texto): ${casos.length} textos iguales (espacios de JS, 0x/0o/0b, exponentes, -0)`, malos.length === 0,
    malos.slice(0, 5).map(s => JSON.stringify(s) + ': JS ' + Number(s) + ' · k ' + k_textoANumero(s)).join(' | '));
  const valores = [...FMT_JUNIT, ...RAROS];
  for (let i = 0; i < 20000; i++) valores.push(uno([Math.round((azar() - 0.2) * 1e7) / uno([1, 10, 100, 1000]), String(Math.round(azar() * 1e6) / 100)]));
  const malosFmt = valores.filter(v => ctx.__f.fmt(v) !== k_fmt(aCrudo(v)));
  comprueba(`fmt: ${valores.length} valores iguales, con "$NaN", "$-0" y números como texto`, malosFmt.length === 0,
    malosFmt.slice(0, 5).map(v => JSON.stringify(v) + ': JS ' + ctx.__f.fmt(v) + ' · k ' + k_fmt(aCrudo(v))).join(' | '));
  const malosDom = DOMICILIOS_JUNIT.filter(s => ctx.__f._domicilioEsCoordenadas(s) !== k_domicilioEsCoordenadas(s));
  comprueba(`_domicilioEsCoordenadas: ${DOMICILIOS_JUNIT.length} domicilios iguales (mayúsculas, NBSP, U+2028, solo al principio)`,
    malosDom.length === 0, malosDom.map(s => JSON.stringify(s)).join(' | '));
}

// 7 · la prueba NEGATIVA: el error de la v414 plantado en el port
{
  const bueno = k_fechaDeCalendario;
  k_fechaDeCalendario = v => new REAL_DATE(v).getTime();   // lo de antes de la v414: AAAA-MM-DD en UTC
  let difieren = 0;
  // Solo las fechas AAAA-MM-DD de siempre: el año 0099 difiere en todas las zonas por otra razón (la regla 1900 + año).
  for (const [k, , v] of casoJunit().filter(([, , v]) => /^[12][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(v.fechaInicio || ''))) {
    const d = await datosFichaDeJs({ [k]: v }, k, AHORA_JUNIT);
    if (k_primeraDiferencia(k_arbolDeJs(d), k_armar(k, aCrudo(v), AHORA_JUNIT))) difieren++;
  }
  k_fechaDeCalendario = bueno;
  if (desfaseAhora < 0) {
    comprueba(`con el error de la v414 plantado en el port, el espejo lo ve aquí (${difieren} clientes difieren)`, difieren > 0);
  } else {
    comprueba(`con el error de la v414 plantado, aquí (UTC${desfaseAhora ? '+' + desfaseAhora / 60 : ''}) NO se ve: por eso se prueba también en Monterrey`, difieren === 0, String(difieren));
  }
}

// 8 · el comparador señala ruta, cliente y valores
{
  const d = await datosFichaDeJs({ '-J01': casoJunit()[0][2] }, '-J01', AHORA_JUNIT);
  const js = k_arbolDeJs(d);
  const nat = k_armar('-J01', aCrudo(casoJunit()[0][2]), AHORA_JUNIT);
  nat.proximoPago = 'dom 27 sep';
  comprueba('una diferencia se dice con cliente, campo y los dos valores',
    k_primeraDiferencia(js, nat) === `{-J01}.proximoPago: JS «${js.proximoPago}» · nativo «dom 27 sep»`, k_primeraDiferencia(js, nat));
  const nat2 = k_armar('-J01', aCrudo(casoJunit()[0][2]), AHORA_JUNIT); nat2.historialJson.pop();
  comprueba('un historial más corto se dice como tal', /historialJson: JS trae 3 · nativo 2$/.test(k_primeraDiferencia(js, nat2) || ''), k_primeraDiferencia(js, nat2));
  comprueba('ninguna ficha hizo saltar el alert de «no se pudo abrir»', alertas.length === 0, alertas[0]);
}

// 9 · LA FICHA DIRECTA (v417): el toque en Kotlin, el aviso con turno y
//     el mostrarCliente de JS, con el openModal REAL. FichaTurnos.kt
//     transcrito; la hoja y ShellNav.mostrarUnaSola, simulados: a lo más
//     una hoja viva, y mostrar otra cierra la anterior.
{
  const casos = await casosFichaDirecta(CODIGO_OPENMODAL_ACTUAL);
  for (const c of casos) comprueba('ficha directa · ' + c.nombre, c.ok, c.detalle);
  // Prueba negativa: sin la excepción al freno de 600 ms de openModal,
  // una ficha cerrada y reabierta al instante se queda sin completar.
  if (html.includes('!datosFicha.fichaDirecta && k === _ultimaFichaK')) {
    const sinExcepcion = await casosFichaDirecta('!datosFicha.fichaDirecta && k === _ultimaFichaK', 'k === _ultimaFichaK');
    const reabierta = sinExcepcion.find(c => c.nombre.startsWith('cerrar y volver a tocar'));
    comprueba('…y sin la excepción al freno de 600 ms de openModal, la ficha reabierta se queda sin completar (por eso está)',
      reabierta && !reabierta.ok, reabierta && reabierta.detalle);
  }
}

process.stdout.write(JSON.stringify({ hechos, fallos }));

// ════════════════════════════════════════════════════════════════════
// FichaContratoTest.kt — generado, nadie escribe los esperados a mano
// ════════════════════════════════════════════════════════════════════
function kotlinDeLaPrueba(d) {
  const esc = s => '"' + [...s].map(ch => {
    const c = ch.charCodeAt(0);
    if (ch === '\\') return '\\\\';
    if (ch === '"') return '\\"';
    if (ch === '$') return '\\$';
    if (ch.length > 1) return [...ch].map(u => '\\u' + u.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')).join('');
    if (c < 0x20 || c > 0x7E) return '\\u' + c.toString(16).toUpperCase().padStart(4, '0');
    return ch;
  }).join('') + '"';
  const bits = x => {
    const b = new DataView(new ArrayBuffer(8)); b.setFloat64(0, x);
    const n = b.getBigInt64(0);
    return n === -(2n ** 63n) ? 'Long.MIN_VALUE' : n.toString() + 'L';
  };
  const dbl = x => (Number.isNaN(x) ? 'Double.NaN' : x === Infinity ? 'Double.POSITIVE_INFINITY' : x === -Infinity ? 'Double.NEGATIVE_INFINITY'
    : Object.is(x, -0) ? '-0.0' : Number.isInteger(x) && Math.abs(x) < 1e21 ? String(x) + '.0' : String(x));
  // barajar: los de lugar impar primero y luego los pares. Ni el orden de
  // Firebase ni su reverso (que es justo el del historial en la ficha):
  // así la prueba ve si el Kotlin ordena Y si invierte.
  const valor = (v, sangria, barajar) => {
    if (v === null || v === undefined) return 'null';
    if (typeof v === 'string') return esc(v);
    if (typeof v === 'boolean') return String(v);
    if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) < 2 ** 63 && !Object.is(v, -0) ? BigInt(v).toString() + 'L' : dbl(v);
    const s2 = sangria + '    ';
    if (Array.isArray(v)) return v.length ? 'listOf(\n' + v.map(x => s2 + valor(x, s2)).join(',\n') + '\n' + sangria + ')' : 'listOf<Any?>()';
    let pares = Object.entries(v);
    if (barajar) pares = [...pares.filter((_, i) => i % 2 === 1), ...pares.filter((_, i) => i % 2 === 0)];
    if (!pares.length) return 'mapOf<String, Any?>()';
    return 'mapOf(\n' + pares.map(([k, x]) => s2 + esc(k) + ' to ' + valor(x, s2, k === 'historialPagos' && x && typeof x === 'object' && !Array.isArray(x))).join(',\n') + '\n' + sangria + ')';
  };
  const [zM, zU] = ZONAS_JUNIT;
  const casos = d.clientes.map((c, i) => {
    const n = String(i + 1).padStart(2, '0');
    const m = d.esperado[zM][c.clave], u = d.esperado[zU][c.clave];
    const igual = JSON.stringify(m) === JSON.stringify(u);
    return `    /** ${c.clave} — ${c.porque}${igual ? '' : '. EN UTC CAMBIA.'} */\n` +
      `    private fun caso${n}(): Caso {\n` +
      `        val crudo: Map<String, Any?> = ${valor(c.valor, '        ')}\n` +
      `        val monterrey: Map<String, Any?> = ${valor(m, '        ')}\n` +
      (igual ? `        return Caso(${esc(c.clave)}, crudo, monterrey, monterrey)\n`
        : `        val utc: Map<String, Any?> = ${valor(u, '        ')}\n        return Caso(${esc(c.clave)}, crudo, monterrey, utc)\n`) +
      `    }\n`;
  }).join('\n');
  const fechas = z => d.fechas[z].map(([v, t]) => `            ${valor(v, '            ')} to ${t === null ? 'null' : t + 'L'}`).join(',\n');
  return `package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaContratoTest — la ficha del cliente, igual que la de JS (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA. Los esperados salen de
 * ejecutar el \`window.openModal\` de producción (www/index.html) sobre
 * los clientes de abajo, y de las funciones reales de JS y V8:
 *
 *     node herramientas/espejo-ficha.mjs --junit=kotlin > native-plugins/nucleo/test/mx/controla/convau/FichaContratoTest.kt
 *
 * Se generó en DOS zonas horarias, Monterrey y UTC, y la prueba corre
 * en las dos poniendo la zona de la JVM a mano (y regresándola): la
 * corrección de la v414 solo se ve en Monterrey, y un CI en UTC no la
 * probaría.
 *
 * LA HORA ESTÁ CONGELADA: lunes 28-sep-2026, 12:00 en Monterrey.
 *
 * Cada cliente es una trampa de la cartera real (el comentario de cada
 * caso dice cuál). Los mapas de historialPagos van en desorden a
 * propósito: el SDK de Android los entrega como HashMap.
 *
 * Aquí se prueba además lo que la herramienta no puede: los dígitos de
 * numeroJs contra String(d) de JS, y el -0 que llega como Any.
 *
 * Si falla, el mensaje dice la ruta exacta de la primera diferencia
 * (EspejoArbol), no un "expected true but was false".
 */
class FichaContratoTest {

    private class Caso(val clave: String, val crudo: Map<String, Any?>, val monterrey: Map<String, Any?>, val utc: Map<String, Any?>)

    private val ahora = ${d.ahora}L

    private fun enZona(zona: String, bloque: () -> Unit) {
        val antes = TimeZone.getDefault()
        try {
            TimeZone.setDefault(TimeZone.getTimeZone(zona))
            bloque()
        } finally {
            TimeZone.setDefault(antes)
        }
    }

    private fun casos(): List<Caso> = listOf(
${d.clientes.map((c, i) => '        caso' + String(i + 1).padStart(2, '0') + '()').join(',\n')}
    )

    @Test
    fun fichaIgualQueJsEnMonterrey() = enZona("${zM}") {
        for (c in casos()) assertNull(c.clave, EspejoArbol.primeraDiferencia(c.monterrey, FichaContrato.armar(c.clave to c.crudo, ahora)))
    }

    @Test
    fun fichaIgualQueJsEnUtc() = enZona("${zU}") {
        for (c in casos()) assertNull(c.clave, EspejoArbol.primeraDiferencia(c.utc, FichaContrato.armar(c.clave to c.crudo, ahora)))
    }

    @Test
    fun losCamposSonLosDeDatosFicha() {
        // Todo campo de datosFicha está portado o excluido a propósito.
        val deJs = listOf(${d.camposDatosFicha.map(esc).join(', ')})
        assertEquals(deJs.sorted(), (FichaContrato.CAMPOS + FichaContrato.EXCLUIDOS).sorted())
    }

    private fun comparaFechas(casos: List<Pair<Any?, Long?>>) {
        for ((v, t) in casos) {
            val k = FichaContrato.nuevaFecha(v)
            if (t == null) assertTrue("new Date($v) es inválida en V8 y aquí da $k", k.isNaN())
            else assertEquals("new Date($v)", t.toDouble(), k, 0.0)
        }
    }

    @Test
    fun fechasComoV8EnMonterrey() = enZona("${zM}") {
        comparaFechas(listOf(
${fechas(zM)}
        ))
    }

    @Test
    fun fechasComoV8EnUtc() = enZona("${zU}") {
        comparaFechas(listOf(
${fechas(zU)}
        ))
    }

    @Test
    fun numerosComoLosEscribeJs() {
        // Por bits: un literal decimal podría no ser el mismo double.
        val casos = listOf(
${d.numeros.map(([x, s]) => `            ${bits(x)} to ${esc(s)}`).join(',\n')}
        )
        for ((b, s) in casos) assertEquals("String(${'$'}{Double.fromBits(b)})", s, FichaContrato.numeroJs(Double.fromBits(b)))
    }

    @Test
    fun textoANumeroComoNumberDeJs() {
        val casos = listOf(
${d.textos.map(([s, x]) => `            ${esc(s)} to ${bits(x)}`).join(',\n')}
        )
        for ((s, b) in casos) {
            assertEquals("Number(${'$'}s)", java.lang.Double.doubleToLongBits(Double.fromBits(b)), java.lang.Double.doubleToLongBits(FichaContrato.textoANumero(s)))
        }
    }

    @Test
    fun fmtConLasOrillasDeJs() {
        val casos = listOf(
${d.fmt.map(([v, s]) => `            Pair<Any?, String>(${typeof v === 'number' && !Number.isInteger(v) || Object.is(v, -0) || (typeof v === 'number' && !isFinite(v)) ? dbl(v) : valor(v, '            ')}, ${esc(s)})`).join(',\n')}
        )
        for ((v, s) in casos) assertEquals("fmt(${'$'}v)", s, FichaContrato.fmt(v))
        // El -0 que sale de 0 × una cuota negativa llega como Any: JS lo ve falso y escribe "$0".
        val menosCero: Any = -0.0
        assertEquals("\\$0", FichaContrato.fmt(menosCero))
    }

    @Test
    fun domicilioComoCoordenadas() {
        val casos = listOf(
${d.domicilios.map(([s, b]) => `            ${valor(s, '            ')} to ${b}`).join(',\n')}
        )
        for ((s, b) in casos) assertEquals("¿coordenadas? ${'$'}s", b, FichaContrato.domicilioEsCoordenadas(s))
    }

${casos}}
`;
}
