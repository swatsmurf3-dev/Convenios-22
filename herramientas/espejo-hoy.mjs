#!/usr/bin/env node
/**
 * espejo-hoy.mjs — el contrato de Hoy, sin compilar (v412 · v418)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * HoyContrato.kt arma del lado nativo el mismo árbol que
 * `_hoyContratoNativo()` le manda a Hoy. Kotlin no se puede ejecutar
 * aquí, así que este archivo:
 *
 *   1. TRANSCRIBE HoyContrato.kt, SeguimientoDeEstado.kt y EspejoArbol.kt
 *      a JS, línea por línea (funciones k_*), junto con la conversión que
 *      hace FirebaseNativeBridge de un nodo de Firebase a
 *      HoyContrato.Cliente.
 *   2. EJECUTA el código REAL de www/index.html —recortado del archivo,
 *      no copiado— en un `vm` con el reloj fijo: `_hoyContratoNativo()`
 *      con su franja y su estadoJson, y `_abrirHoyNativaSiCorresponde()`
 *      con un HoySheetPlugin de mentira que se queda con los oyentes REALES
 *      ('buscarHoy', 'hoyDia', 'hoySemana', 'hoyVolverHoy', 'hoyCerrada').
 *   3. Los compara con el comparador transcrito sobre miles de carteras
 *      al azar, y además pieza por pieza: fmt contra la ICU, compararEs
 *      contra localeCompare, iniciales y apellido contra las funciones
 *      reales.
 *
 * v418 · HOY EN CUALQUIER ESTADO (sección 8 en adelante):
 *   · el contrato en CUALQUIER día elegido, con su franja de 14 días y
 *     con búsqueda, contra el de JS (incluido cuándo JS lanza);
 *   · las piezas de fecha (_calFromKey con sus desbordes, _calKey, el día
 *     de la semana, sumar días) y el trim de JS;
 *   · cada toque (la regla de los oyentes) contra los oyentes reales, con
 *     el `n` que devuelve JS en estadoJson;
 *   · SeguimientoDeEstado paseado contra los oyentes reales con JS
 *     atrasado, recargado y con una regla portada mal a propósito;
 *   · pruebas negativas: cinco descomposturas que las carteras al azar
 *     TIENEN que ver;
 *   · el cableado de Kotlin y de JS, y el texto de Permisos;
 *   · HoyNavegacionTest.kt, que NO se escribe a mano: sale de
 *     --junit-kotlin y esta herramienta falla si el del repo no es
 *     idéntico.
 * Todo en CUATRO zonas horarias, cada una en su proceso: Monterrey,
 * Matamoros (con horario de verano), UTC (el CI) y Tokio.
 *
 * Si esto pasa, HoyContratoTest y HoyNavegacionTest van a pasar en el CI
 * y el espejo del teléfono solo debería encontrar diferencias de DATOS
 * (lo que ve cada SDK), no de lógica.
 *
 * LO QUE NO VE
 * ------------
 * El Kotlin en sí (tipos, imports, API) y el toLowerCase de Android
 * (Locale.ROOT) frente al de V8: eso lo fija HoyNavegacionTest con
 * casos raros («İ», «Σ» final). Y el orden real en que Firebase Android
 * entrega los hijos frente al que ve el SDK Web: eso solo lo dice el
 * espejo del teléfono.
 *
 * Casos que se dejan FUERA a propósito, porque la diferencia no es de
 * este port sino de Cartera.kt y ya está anotada ahí o en CAMBIOS-v412:
 * numeroPagos ausente en un convenio, fechaInicio sin ceros
 * ("2026-3-5"), números guardados como texto y liquidadoManual que no sea
 * booleano. (Hasta la v420 también un nombre que no es texto, que hacía
 * lanzar a _hoyIniciales; desde la v421 entra.)
 *
 * v421 · LO CORREGIDO (sección 9b y las negativas de la 12): la búsqueda
 * ya no lanza con un numCliente numérico o un nombre que no es texto, la
 * cabecera trae la fecha del día que se ve, el título vacío dice ese día,
 * y Hoy cambia de día a medianoche (al repintar y al entrar a cada toque)
 * si lo que se veía era «hoy». Cada corrección tiene su descompostura en
 * MUT que planta de vuelta lo de la v420, y la corrida la TIENE que ver.
 *
 * Uso:  node herramientas/espejo-hoy.mjs                  (cuatro zonas horarias)
 *       node herramientas/espejo-hoy.mjs --junit          (el caso fijo de HoyContratoTest, en JSON)
 *       node herramientas/espejo-hoy.mjs --junit-kotlin   (HoyNavegacionTest.kt completo)
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import vm from 'node:vm';

const ESTE = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(ESTE), '..');
const ARGS = process.argv.slice(2);
const ZONAS_HORARIAS = ['America/Monterrey', 'America/Matamoros', 'UTC', 'Asia/Tokyo'];
const TZ_JUNIT = 'America/Monterrey';
const RUTA_TEST = join(RAIZ, 'native-plugins', 'nucleo', 'test', 'mx', 'controla', 'convau', 'HoyNavegacionTest.kt');

// ════════════════════════════════════════════════════════════════════
// EL PROCESO PADRE: una corrida por zona horaria
// ════════════════════════════════════════════════════════════════════
const modoZona = ARGS[0] === '--zona';
const modoJunit = ARGS.includes('--junit') || ARGS.includes('--junit-kotlin');
if (modoJunit && process.env.TZ !== TZ_JUNIT) {
  // Los casos fijos se generan siempre en hora de Monterrey. Las otras
  // zonas comprueban después que HoyNavegacionTest no cambia con la zona.
  const r = spawnSync(process.execPath, [ESTE, ...ARGS], { env: { ...process.env, TZ: TZ_JUNIT }, stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
if (!modoZona && !modoJunit) {
  const correr = z => new Promise(listo => {
    const h = spawn(process.execPath, [ESTE, '--zona', z], { env: { ...process.env, TZ: z } });
    let out = '', err = '';
    h.stdout.on('data', d => { out += d; });
    h.stderr.on('data', d => { err += d; });
    h.on('close', () => {
      try { listo(JSON.parse(out)); }
      catch { listo({ hechos: [], fallos: ['no corrió: ' + String(err || out).slice(0, 900)] }); }
    });
  });
  const salidas = await Promise.all(ZONAS_HORARIAS.map(correr));
  let fallos = 0, total = 0;
  console.log('\n  ── espejo del contrato de Hoy ──');
  ZONAS_HORARIAS.forEach((z, i) => {
    const salida = salidas[i];
    total += salida.hechos.length + salida.fallos.length;
    fallos += salida.fallos.length;
    console.log('\n  ' + z);
    for (const h of salida.hechos) console.log('  ✓ ' + h);
    for (const f of salida.fallos) console.log('  ✗ ' + f);
  });
  console.log('\n════ comprobaciones: ' + total + ' · PROBLEMAS: ' + fallos + ' ════\n');
  process.exit(fallos ? 1 : 0);
}

const html = readFileSync(join(RAIZ, 'www', 'index.html'), 'utf8');
const leerKt = r => readFileSync(join(RAIZ, 'native-plugins', r), 'utf8');
const KT = leerKt('nucleo/java/mx/controla/convau/HoyContrato.kt');

// ════════════════════════════════════════════════════════════════════
// LA TABLA DE COLACIÓN SE LEE DEL KOTLIN, NO SE COPIA
// ════════════════════════════════════════════════════════════════════
// Así, si alguien toca la tabla en HoyContrato.kt, esto prueba la tabla
// nueva y no un recuerdo de ella.
const TABLA_ES = (() => {
  const i = KT.indexOf('private val TABLA_ES');
  const j = KT.indexOf('\n    )\n', i);
  const cuerpo = KT.slice(i, j);
  return [...cuerpo.matchAll(/listOf\(([^)]*)\)/g)].slice(1).map(m =>
    [...m[1].matchAll(/"((?:\\u[0-9A-Fa-f]{4}|[A-Za-z0-9])*)"/g)].map(s =>
      s[1].replace(/\\u([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))));
})();

// ════════════════════════════════════════════════════════════════════
// LADO KOTLIN — transcripción
// ════════════════════════════════════════════════════════════════════
// MUT: las descomposturas a propósito de la prueba negativa (sección 12).
// En la corrida normal están todas en false y la transcripción es la del .kt.
const MUT = { fechaCompletaDeHoy: false, trimKotlin: false, busquedaLanza: false, calFromKeySinSiglo: false, seleccionEsHoy: false,
  // v421 · lo de la v420, plantado de vuelta
  tituloSiempreHoy: false, sinCambioDeDia: false };

const REAL_DATE = Date;
const MS_DIA = 86400000, MS_SEMANA = 7 * MS_DIA;
const DIAS_SEMANA = { Domingo: 0, Lunes: 1, Martes: 2, 'Miércoles': 3, Jueves: 4, Viernes: 5, 'Sábado': 6 };
const K_DIAS_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const K_MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const SIN_ZONA = '__sin_zona__';

// Cartera.kt (solo lo que usa Hoy)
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
function k_atraso(c, ahora) { const idx = k_pagoIdx(c, ahora); return idx == null ? null : Math.max(0, idx - c.pagosRealizados); }

// HoyContrato.kt
const k_verdadero = v => v != null && v !== false && v !== 0 && v !== '' && !(typeof v === 'number' && isNaN(v));
function k_numeroATexto(d) {
  if (isNaN(d)) return 'NaN';
  if (!isFinite(d)) return d > 0 ? 'Infinity' : '-Infinity';
  if (d === Math.floor(d) && Math.abs(d) < 1e21) return BigInt(d).toString();
  return String(d);
}
function k_texto(v) {
  if (v == null) return 'null';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) < 2 ** 53 ? String(v) : k_numeroATexto(v);
  if (typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map(x => x == null ? '' : k_texto(x)).join(',');
  if (typeof v === 'object') return '[object Object]';
  return String(v);
}
const ESP = new Set(['\u0009', '\u000A', '\u000B', '\u000C', '\u000D', ' ', '\u00A0', '\u1680', '\u2028', '\u2029', '\u202F', '\u205F', '\u3000', '\uFEFF']);
const k_esEspacioJs = c => ESP.has(c) || (c >= '\u2000' && c <= '\u200A');
function k_palabras(s) {
  const out = []; let sb = '';
  for (const c of s.split('')) {
    if (k_esEspacioJs(c)) { if (sb) { out.push(sb); sb = ''; } } else sb += c;
  }
  if (sb) out.push(sb);
  return out;
}
function k_iniciales(nombre) {
  const p = k_palabras(k_verdadero(nombre) ? k_texto(nombre) : '');
  if (!p.length) return '';
  return (p[0].substring(0, 1) + (p.length > 1 ? p[1].substring(0, 1) : '')).toUpperCase();
}
function k_apellido(nombre) {
  const p = k_palabras(k_verdadero(nombre) ? k_texto(nombre) : '');
  return p.length ? p[0] : '';
}
/** BigDecimal.valueOf(v).setScale(3, HALF_UP), sobre la cadena más corta. */
function k_fmt(n) {
  let v = (n == null || isNaN(n)) ? 0 : n;
  if (!isFinite(v)) return v > 0 ? '$∞' : '$-∞';
  const neg0 = v < 0; const abs = Math.abs(v);
  let [mant, exp] = abs.toExponential().split('e');
  let digitos = mant.replace('.', ''); let e = parseInt(exp, 10);
  let entero, frac;
  const punto = e + 1;
  if (punto <= 0) { entero = '0'; frac = '0'.repeat(-punto) + digitos; }
  else if (punto >= digitos.length) { entero = digitos + '0'.repeat(punto - digitos.length); frac = ''; }
  else { entero = digitos.slice(0, punto); frac = digitos.slice(punto); }
  let f3 = (frac + '000').slice(0, 3); const resto = frac.slice(3);
  let n3 = BigInt(entero) * 1000n + BigInt(f3);
  if (resto.length && resto[0] >= '5') n3 += 1n;
  const negativo = neg0 && n3 !== 0n;
  const ent = (n3 / 1000n).toString();
  let dec = (n3 % 1000n).toString().padStart(3, '0').replace(/0+$/, '');
  let sb = '';
  for (let i = 0; i < ent.length; i++) { if (i > 0 && (ent.length - i) % 3 === 0) sb += ','; sb += ent[i]; }
  return '$' + (negativo ? '-' : '') + sb + (dec ? '.' + dec : '');
}
const PESOS = new Map();
TABLA_ES.forEach((grupo, p) => grupo.forEach((variante, s) => variante.split('').forEach((c, t) => PESOS.set(c, [p, s, t]))));
function k_peso(c, nivel) { const w = PESOS.get(c); if (!w) return nivel === 0 ? 1000000 + c.charCodeAt(0) : 0; return w[nivel]; }
function k_compararEs(a, b) {
  for (let nivel = 0; nivel <= 2; nivel++) {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) { const x = k_peso(a[i], nivel), y = k_peso(b[i], nivel); if (x !== y) return x < y ? -1 : 1; }
    if (a.length !== b.length) return a.length < b.length ? -1 : 1;
  }
  return 0;
}
function k_fechaDelHistorial(ahora) { const d = new REAL_DATE(ahora); return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear(); }

function k_boleto(c, o, ahora) {
  const esRuta = k_estado(c.base, ahora) === 'ruta';
  const meta = [k_verdadero(c.numCliente) ? '#' + k_texto(c.numCliente) : '', o.metaExtra || ''].filter(s => s.length).join(' · ');
  const sinMonto = esRuta || !!o.sinMonto;
  return {
    clienteId: c.base.clave,
    numero: o.numero != null ? String(o.numero) : '·',
    iniciales: k_iniciales(c.nombre),
    nombre: k_verdadero(c.nombre) ? c.nombre : 'Sin nombre',
    apellido: k_apellido(c.nombre),
    estado: o.estado || 'pendiente',
    estadoTexto: o.estadoTexto || '',
    montoTxt: sinMonto ? '' : k_fmt(o.monto ?? c.cuotaSemanal),
    montoNum: sinMonto ? 0 : (o.monto ?? (k_verdadero(c.cuotaSemanal) ? c.cuotaSemanal : 0)),
    domicilio: k_verdadero(c.domicilio) ? c.domicilio : '',
    telefono: k_verdadero(c.telefono) ? c.telefono : '',
    meta,
    puedeCobrar: !!o.puedeCobrar,
  };
}
function k_zonas(arr, hacer) {
  const grupos = new Map();
  for (const c of arr) {
    const z = k_verdadero(c.zona) ? k_texto(c.zona) : SIN_ZONA;
    if (!grupos.has(z)) grupos.set(z, []);
    grupos.get(z).push(c);
  }
  const claves = [...grupos.keys()].sort((a, b) => a === b ? 0 : a === SIN_ZONA ? 1 : b === SIN_ZONA ? -1 : k_compararEs(a, b));
  let i = 0; const out = [];
  for (const k of claves) {
    const boletos = [];
    for (const c of grupos.get(k)) { i++; boletos.push(hacer(c, i)); }
    const pendientes = boletos.filter(b => b.estado !== 'cobrado');
    let suma = 0; for (const b of pendientes) suma += (typeof b.montoNum === 'number' ? b.montoNum : 0);
    const nRuta = pendientes.filter(b => b.estado === 'ruta').length;
    const nVenc = pendientes.filter(b => b.estado === 'vencido').length;
    const resumenTxt = suma > 0 ? k_fmt(suma) : nRuta > 0 ? `${nRuta} de ruta` : nVenc > 0 ? `${nVenc} vencido` + (nVenc > 1 ? 's' : '') : '';
    out.push({ zonaKey: k, zona: k === SIN_ZONA ? 'Sin zona' : k, totalClientes: boletos.length, pendientes: pendientes.length,
      montoPendienteTxt: suma > 0 ? k_fmt(suma) : '', resumenTxt, clientes: boletos });
  }
  return out;
}

// ── HoyContrato.kt · v418: fechas ─────────────────────────────────
const k_trunc = x => (x < 0 ? Math.ceil(x) : Math.floor(x));
const k_div = (a, b) => Math.trunc(a / b);                 // `/` de Long en Kotlin: hacia el cero
const k_floorMod = (a, b) => ((a % b) + b) % b;
/** fechaDe: GregorianCalendar en la zona del proceso (la del teléfono). */
function k_fechaDe(ms) { const d = new REAL_DATE(ms); return { anio: d.getFullYear(), mes: d.getMonth() + 1, dia: d.getDate() }; }
function k_diasDesdeEpoca(f) {
  const a = f.mes <= 2 ? f.anio - 1 : f.anio;
  const era = k_div(a >= 0 ? a : a - 399, 400);
  const yoe = a - era * 400;
  const mp = (f.mes + 9) % 12;
  const doy = k_div(153 * mp + 2, 5) + f.dia - 1;
  const doe = yoe * 365 + k_div(yoe, 4) - k_div(yoe, 100) + doy;
  return era * 146097 + doe - 719468;
}
function k_fechaDeDias(dias) {
  const z = dias + 719468;
  const era = k_div(z >= 0 ? z : z - 146096, 146097);
  const doe = z - era * 146097;
  const yoe = k_div(doe - k_div(doe, 1460) + k_div(doe, 36524) - k_div(doe, 146096), 365);
  const doy = doe - (365 * yoe + k_div(yoe, 4) - k_div(yoe, 100));
  const mp = k_div(5 * doy + 2, 153);
  const d = doy - k_div(153 * mp + 2, 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return { anio: y, mes: m, dia: d };
}
const k_mismaFecha = (a, b) => a != null && b != null && a.anio === b.anio && a.mes === b.mes && a.dia === b.dia;
const k_sumarDias = (f, dias) => k_fechaDeDias(k_diasDesdeEpoca(f) + dias);
const k_diaDeLaSemana = f => k_floorMod(k_diasDesdeEpoca(f) + 4, 7);
const k_clave = f => '' + f.anio + '-' + (f.mes < 10 ? '0' : '') + f.mes + '-' + (f.dia < 10 ? '0' : '') + f.dia;
function k_fechaDeClave(s) {
  if (typeof s !== 'string') return null;
  const m = /^(-?\d{1,6})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const f = { anio: parseInt(m[1], 10), mes: parseInt(m[2], 10), dia: parseInt(m[3], 10) };
  return (f.mes >= 1 && f.mes <= 12 && f.dia >= 1 && f.dia <= 31 && k_mismaFecha(k_fechaDeDias(k_diasDesdeEpoca(f)), f)) ? f : null;
}
// CarteraContrato.textoANumero (lo usa fechaDeCalFromKey)
const K_DECIMAL_JS = /^[+-]?(?:Infinity|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)$/;
function k_recortar(s) { let i = 0, j = s.length; while (i < j && k_esEspacioJs(s[i])) i++; while (j > i && k_esEspacioJs(s[j - 1])) j--; return s.slice(i, j); }
function k_textoANumero(s) {
  const t = k_recortar(s);
  if (!t.length) return 0;
  if (t.length > 2 && t[0] === '0') {
    const base = { x: 16, X: 16, o: 8, O: 8, b: 2, B: 2 }[t[1]] || 0;
    if (base) {
      const cuerpo = t.slice(2);
      const dig = c => c >= '0' && c <= '9' ? c.charCodeAt(0) - 48 : c >= 'a' && c <= 'z' ? c.charCodeAt(0) - 87 : c >= 'A' && c <= 'Z' ? c.charCodeAt(0) - 55 : 99;
      for (const c of cuerpo) if (dig(c) >= base) return NaN;
      return Number(BigInt((base === 16 ? '0x' : base === 8 ? '0o' : '0b') + cuerpo));
    }
  }
  if (!K_DECIMAL_JS.test(t)) return NaN;
  if (t === 'Infinity' || t === '+Infinity') return Infinity;
  if (t === '-Infinity') return -Infinity;
  return parseFloat(t);
}
function k_fechaDeCalFromKey(key) {
  const partes = key.split('-');
  const parte = i => i < partes.length ? k_textoANumero(partes[i]) : NaN;
  const y = parte(0), m = parte(1) - 1, d = parte(2);
  if ([y, m, d].some(x => isNaN(x) || !isFinite(x))) return null;
  let anio = k_trunc(y);
  if (!MUT.calFromKeySinSiglo && anio >= 0 && anio <= 99) anio += 1900;
  const mes = k_trunc(m), dia = k_trunc(d);
  const anioTotal = anio + Math.floor(mes / 12);
  const mesEnAnio = k_floorMod(mes, 12);
  if (Math.abs(anioTotal) > 400000 || Math.abs(dia) > 1e9) return null;
  const dias = k_diasDesdeEpoca({ anio: anioTotal, mes: mesEnAnio + 1, dia: 1 }) + dia - 1;
  if (Math.abs(dias) > 100000000) return null;
  return k_fechaDeDias(dias);
}
// Escrituras.recortarJs · con la descompostura «trim de Kotlin» (isWhitespace || isSpaceChar)
const K_ESPACIO_KOTLIN = c => /[\t\n\u000B\f\r\u001C-\u001F ]/.test(c) || /\p{Zs}|\u2028|\u2029/u.test(c);
function k_recortarJs(s) {
  const esp = MUT.trimKotlin ? K_ESPACIO_KOTLIN : k_esEspacioJs;
  let i = 0, j = s.length;
  while (i < j && esp(s[i])) i++;
  while (j > i && esp(s[j - 1])) j--;
  return s.slice(i, j);
}
const k_minusculasJs = s => s.toLowerCase();

// Los toques (los oyentes de index.html). null = JS queda con una fecha inválida.
const k_estadoDeHoy = ahora => { const f = k_fechaDe(ahora); return { dia: f, franja: f, busqueda: '' }; };
const k_alBuscar = (e, texto) => ({ ...e, busqueda: k_minusculasJs(k_recortarJs(texto)) });
function k_alElegirDia(e, key) { if (key === '') return e; const f = k_fechaDeCalFromKey(key); return f ? { ...e, dia: f } : null; }
const k_alMoverSemana = (e, dias) => ({ ...e, franja: k_sumarDias(e.franja, dias) });
const k_alVolverAHoy = (e, ahora) => ({ ...e, dia: k_fechaDe(ahora), franja: k_fechaDe(ahora) });
const k_alCerrar = e => ({ ...e, busqueda: '' });
/** v421 · alCambiarDeDia: el día elegido (y la franja) que eran el hoy de antes pasan al nuevo. MUT.sinCambioDeDia = la v420. */
function k_alCambiarDeDia(e, antes, ahora) {
  if (MUT.sinCambioDeDia || k_mismaFecha(antes, ahora)) return e;
  return { ...e, dia: k_mismaFecha(e.dia, antes) ? ahora : e.dia, franja: k_mismaFecha(e.franja, antes) ? ahora : e.franja };
}
const k_mismoEstado = (a, b) => a != null && b != null && k_mismaFecha(a.dia, b.dia) && k_mismaFecha(a.franja, b.franja) && a.busqueda === b.busqueda;

class JsLanza extends Error { constructor(m) { super(m); this.jsLanza = true; } }
function k_minusculasDe(v) {
  if (MUT.busquedaLanza) {   // la de la v420: `(v||'').toLowerCase()`
    if (!k_verdadero(v)) return '';
    if (typeof v === 'string') return k_minusculasJs(v);
    throw new JsLanza('TypeError: (' + k_texto(v) + ').toLowerCase is not a function');
  }
  // v421 · `String(v ?? '').toLowerCase()` (FichaContrato.texto es el String() de JS).
  return v == null ? '' : k_minusculasJs(String(v));
}
function k_coincide(c, q) {
  if (!q.length) return true;
  if (k_minusculasDe(c.nombre).includes(q)) return true;
  return k_minusculasDe(c.numCliente).includes(q);
}
function k_franja(clientes, e, ahora, estado) {
  const conteo = [0, 0, 0, 0, 0, 0, 0], vencido = [false, false, false, false, false, false, false];
  for (const c of clientes) {
    if (estado(c) === 'liquidado') continue;
    const dow = Object.prototype.hasOwnProperty.call(DIAS_SEMANA, c.base.diaPago) ? DIAS_SEMANA[c.base.diaPago] : null;
    if (dow == null) continue;
    conteo[dow]++;
    if (estado(c) === 'vencido') vencido[dow] = true;
  }
  const hoy = k_fechaDe(ahora);
  const out = [];
  for (let i = 0; i < 14; i++) {
    const d = k_sumarDias(e.franja, i);
    const dow = k_diaDeLaSemana(d);
    out.push({ fechaKey: k_clave(d), dow: K_DIAS_ES[dow].substring(0, 3), num: String(d.dia), conteo: conteo[dow], vencido: vencido[dow],
      esHoy: k_mismaFecha(d, hoy), esSeleccionado: k_mismaFecha(d, MUT.seleccionEsHoy ? hoy : e.dia) });
  }
  return out;
}
function k_armarEn(clientes, ahora, e) {
  const hoy = k_fechaDe(ahora);
  const sel = e.dia;
  const dow = k_diaDeLaSemana(sel);
  const fechaDia = sel.dia + '/' + sel.mes + '/' + sel.anio;
  const estados = new Map();
  const estado = c => { if (!estados.has(c.base.clave)) estados.set(c.base.clave, k_estado(c.base, ahora)); return estados.get(c.base.clave); };
  const dia = c => (Object.prototype.hasOwnProperty.call(DIAS_SEMANA, c.base.diaPago) ? DIAS_SEMANA[c.base.diaPago] : null);
  const cobradoElDia = c => c.pagos.some(p => p.fecha === fechaDia);
  const clientesDia = clientes.filter(c => estado(c) !== 'liquidado' && dia(c) === dow);
  const pendientes = clientesDia.filter(c => !cobradoElDia(c) && estado(c) !== 'ruta');
  const cobrados = clientesDia.filter(c => cobradoElDia(c) && estado(c) !== 'ruta');
  const rutas = clientesDia.filter(c => estado(c) === 'ruta');
  const vencidos = clientes.filter(c => estado(c) === 'vencido' && dia(c) !== dow);
  const q = e.busqueda;
  const pendShow = pendientes.filter(c => k_coincide(c, q)), cobShow = cobrados.filter(c => k_coincide(c, q)),
    rutShow = rutas.filter(c => k_coincide(c, q)), venShow = vencidos.filter(c => k_coincide(c, q));
  const porVisitar = pendientes.length + rutas.length + vencidos.length;
  let recaudado = 0;
  for (const c of cobrados) for (const p of c.pagos) if (p.fecha === fechaDia) { const m = p.monto; if (m != null && !isNaN(m)) recaudado += m; }
  const meta = porVisitar + cobrados.length;
  const pct = meta > 0 ? Math.floor(cobrados.length / meta * 100 + 0.5) : 0;   // Math.round de Java
  const fc = MUT.fechaCompletaDeHoy ? hoy : sel;   // v421: la del día que se ve
  const cabecera = { diaNombre: K_DIAS_ES[dow], fechaCompleta: fc.dia + ' de ' + K_MESES_ES[fc.mes - 1] + ' de ' + fc.anio,
    cobrados: cobrados.length, pendientes: porVisitar, vencidos: vencidos.length, recaudadoTxt: k_fmt(recaudado), pct, aviso: '' };
  let vacio = null;
  if (!clientesDia.length && !vencidos.length && !rutas.length)
    vacio = { icono: '\uD83D\uDE34', detalle: 'No hay cobros para ' + K_DIAS_ES[dow] + '.',
      titulo: (MUT.tituloSiempreHoy || k_mismaFecha(sel, hoy)) ? 'Nada programado para hoy' : 'Nada programado para el ' + K_DIAS_ES[dow].toLowerCase() + ' ' + sel.dia };
  else if (q.length && !pendShow.length && !cobShow.length && !rutShow.length && !venShow.length)
    vacio = { icono: '\uD83D\uDD0D', titulo: 'Sin coincidencias', detalle: 'Ningún cliente de hoy coincide con "' + q + '".' };
  const conteo = (m, t) => q.length ? `${m} de ${t}` : String(m);
  const secciones = [];
  if (pendShow.length) secciones.push({ tipo: 'pendiente', titulo: 'Por cobrar hoy', conteo: conteo(pendShow.length, pendientes.length),
    zonas: k_zonas(pendShow, (c, i) => k_boleto(c, { numero: i, estado: 'pendiente', puedeCobrar: true }, ahora)) });
  if (cobShow.length) secciones.push({ tipo: 'cobrado', titulo: 'Ya cobrados', conteo: conteo(cobShow.length, cobrados.length),
    zonas: k_zonas(cobShow, (c) => { const h = c.pagos.find(p => p.fecha === fechaDia);
      return k_boleto(c, { estado: 'cobrado', estadoTexto: 'Cobrado', monto: (h ? h.monto : null) ?? c.cuotaSemanal, puedeCobrar: false }, ahora); }) });
  if (rutShow.length) secciones.push({ tipo: 'ruta', titulo: 'Rutas de hoy', conteo: conteo(rutShow.length, rutas.length),
    zonas: k_zonas(rutShow, (c, i) => k_boleto(c, { numero: i, estado: 'ruta', estadoTexto: 'Ruta', sinMonto: true, puedeCobrar: false }, ahora)) });
  let textoMas = '';
  if (venShow.length) {
    secciones.push({ tipo: 'vencido', titulo: 'Vencidos sin cobrar', conteo: conteo(venShow.length, vencidos.length),
      zonas: k_zonas(venShow.slice(0, 5), (c, i) => { const atras = k_atraso(c.base, ahora) ?? 0;
        return k_boleto(c, { numero: i, estado: 'vencido', estadoTexto: 'Vencido', metaExtra: `${atras} cuota` + (atras > 1 ? 's' : '') + ' atrás', puedeCobrar: false }, ahora); }) });
    if (venShow.length > 5) textoMas = `Ver los ${venShow.length - 5} vencidos restantes en Cartera`;
  }
  return { cabecera, secciones, vacio, textoMas, franja: k_franja(clientes, e, ahora, estado) };
}
/** armar(): armarEn con el estado de hoy, sin la franja. */
function k_armar(clientes, ahora) { const c = k_armarEn(clientes, ahora, k_estadoDeHoy(ahora)); delete c.franja; return c; }

// SeguimientoDeEstado.kt
class K_Seguimiento {
  constructor(ventana = 4000) { this.ventana = ventana; this.estado = null; this.prediccion = false; this.sesionConocida = false; this.sesion = null;
    this.contador = 0; this.esperado = -1; this.ultimoToque = -1e18; this.kotlinPinto = false;
    this.toques = 0; this.atrasadosSinPintar = 0; this.desfases = 0; this.adoptados = 0; }
  actual() { return this.estado; }
  tocar(nuevo, ahora, pinta) { this.contador++; this.esperado = this.contador; this.estado = nuevo; this.prediccion = nuevo != null; this.ultimoToque = ahora;
    this.kotlinPinto = pinta && nuevo != null; this.toques++; return this.contador; }
  noPinto() { this.kotlinPinto = false; }
  ajustar(f) { if (this.estado != null) this.estado = f(this.estado); }   // v421: sin toque
  llegaDeJs(deJs, nDeJs, sesion, ahora) {
    if (deJs == null) return { pintar: true, desfase: null, atrasado: false };
    const n = nDeJs ?? -1;
    if (!this.sesionConocida || sesion !== this.sesion) {
      if (this.sesionConocida) this.adoptados++;
      this.sesionConocida = true; this.sesion = sesion; this.estado = n === this.esperado ? deJs : null; this.prediccion = false; this.kotlinPinto = false;
      return { pintar: true, desfase: null, atrasado: false };
    }
    if (n === this.esperado) {
      const previo = this.estado;
      const desfase = (this.prediccion && previo != null && !k_mismoEstado(previo, deJs)) ? 'desfase' : null;
      this.estado = deJs; this.prediccion = false;
      if (desfase) this.desfases++;
      return { pintar: true, desfase, atrasado: false };
    }
    if (ahora - this.ultimoToque < this.ventana) {
      const pintar = !this.kotlinPinto;
      if (!pintar) this.atrasadosSinPintar++;
      return { pintar, desfase: null, atrasado: true };
    }
    this.estado = deJs; this.esperado = n; this.prediccion = false; this.adoptados++;
    return { pintar: true, desfase: null, atrasado: false };
  }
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

// FirebaseNativeBridge: nodo de Firebase -> HoyContrato.Cliente
function k_numeroONulo(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') { const t = v.trim(); return /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t) ? parseFloat(t) : null; }
  return null;
}
function k_aCliente(clave, v) {
  const txt = k => v[k] == null ? null : String(v[k]);
  const num = k => { const x = v[k]; if (x == null) return 0; if (typeof x === 'number') return Math.trunc(x); const d = k_numeroONulo(String(x)); return d == null ? 0 : Math.trunc(d); };
  const hist = Array.isArray(v.historialPagos) ? v.historialPagos : Object.values(v.historialPagos || {});
  return {
    base: { tipo: txt('tipo'), numeroPagos: num('numeroPagos'), pagosRealizados: num('pagosRealizados'), cuotaSemanal: num('cuotaSemanal'),
      fechaInicio: txt('fechaInicio'), diaPago: txt('diaPago'), liquidadoManual: v.liquidadoManual === true, clave },
    nombre: v.nombre ?? null, numCliente: v.numCliente ?? null, domicilio: v.domicilio ?? null,
    telefono: v.telefono ?? null, zona: v.zona ?? null, cuotaSemanal: k_numeroONulo(v.cuotaSemanal),
    pagos: hist.filter(h => h != null).map(h => ({
      fecha: (typeof h === 'object' && typeof h.fecha === 'string') ? h.fecha : null,
      monto: typeof h === 'object' ? k_numeroONulo(h.monto) : null })),
  };
}
const k_lista = db => Object.entries(db).map(([k, v]) => k_aCliente(k, v));
/** HoyNavegacion.leer: el estadoJson de JS a un Estado (null si alguna fecha no se deja leer). */
function k_leerEstado(ej) {
  if (!ej) return { estado: null, n: null, sesion: null };
  const o = JSON.parse(ej);
  const dia = k_fechaDeClave(o.dia), franja = k_fechaDeClave(o.franja);
  const n = typeof o.n === 'number' ? o.n : null;
  return { estado: (dia && franja && typeof o.busqueda === 'string') ? { dia, franja, busqueda: o.busqueda } : null, n,
    sesion: typeof o.s === 'string' ? o.s : null };
}

// ════════════════════════════════════════════════════════════════════
// LADO JS — el código de producción, recortado de index.html
// ════════════════════════════════════════════════════════════════════
/** Recorta desde `inicio` hasta la llave que cierra, respetando cadenas,
 *  plantillas y comentarios. */
function recortar(inicio) {
  const i = html.indexOf(inicio);
  if (i < 0) throw new Error('no se encontró: ' + inicio);
  let j = html.indexOf('{', i), prof = 0, k = j;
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
const linea = (re) => { const m = html.match(re); if (!m) throw new Error('no se encontró ' + re); return m[0]; };
const CODIGO = [
  recortar('function fmt(n)'), recortar('function estadoCliente(c)'), recortar('function pagoIdx(c)'),
  recortar('function getHist(c)'), recortar('function getList()'), recortar('function _agruparZona(arr)'),
  linea(/const _HOY_DIAS_MAP=\{[^}]*\};/), linea(/const DIAS_ES=\[[^\]]*\];/), linea(/const MESES_ES=\[[^\]]*\];/),
  linea(/const DIAS=\{[^}]*\};/),
  recortar('function _calNormalizar(d)'), recortar('function _calKey(d)'), recortar('function _calFromKey(key)'),
  recortar('function _hoyIniciales(nombre)'), recortar('function _hoyApellido(nombre)'),
  recortar('function _hoyBoletoAJson(c, opts)'), recortar('function _hoyZonasAJson(arr, hacerBoleto)'),
  recortar('function _rutaListaBoletoAJson(c, orden)'), recortar('function _rutaListaAJson()'),
  recortar('function _hoyContratoNativo()'),
  linea(/let _hoyNativoN = null;/), linea(/const _SESION_JS = [^\n]*;/), linea(/const _cobrosNativos = \{\};/),
  recortar('function _hoyAnotarN(d)'), recortar('function _hoyEstadoJson(sel)'),
  linea(/let _hoyUltimoHoy = [^\n]*;/), recortar('function _hoyAlCambiarDeDia()'),
  recortar('function _franja14Dias()'), recortar('function _agendaCargaPorDow()'),
  linea(/let _hoyListenersNativosListos=false;/), linea(/let _hoyNativaPedida=false;/),
  recortar('function _abrirHoyNativaSiCorresponde()'), recortar('window._actualizarHoyNativa=function()') + ';',
].join('\n');

const RELOJ = { ahora: 0 };
class FakeDate extends REAL_DATE {
  constructor(...a) { if (a.length === 0) super(RELOJ.ahora); else super(...a); }
  static now() { return RELOJ.ahora; }
}
/**
 * Un index.html de mentira con el código real: DB, el estado de Hoy
 * (calSelectedDate, calStripStart, hoyBusqueda) y un HoySheetPlugin que
 * se queda con los oyentes y con cada contrato que JS le mandaría.
 */
function nuevoJs() {
  const e = { oyentes: new Map(), pagos: [] };
  const HS = {
    addListener: (ev, fn) => { e.oyentes.set(ev, fn); return { remove() {} }; },
    mostrarHoy: p => { e.pagos.push(p); return Promise.resolve(); },
    actualizarHoy: p => { e.pagos.push(p); return Promise.resolve(); },
  };
  const sb = { Date: FakeDate, Number, Object, Array, Math, String, JSON, isFinite, isNaN, Promise, console,
    Capacitor: { Plugins: { HoySheetPlugin: HS } },
    subirTelon() {}, _traza() {}, cobroRapido() {}, openModal() {}, abrirNuevoCliente() {}, showView() {}, filtrarVencidosDash() {} };
  sb.window = sb;
  const ctx = vm.createContext(sb);
  vm.runInContext(`var DB = {}; let _reveladoEnCurso = false; function _trazaLogin(){} function renderHoy(){} function _siNoAbre(p){ return p; }
    function _escAplicarLocal(){ return null; }
    let calYear = 0, calMonth = 0;
    ${CODIGO}
    let calSelectedDate = _calNormalizar(new Date()); let calStripStart = _calNormalizar(new Date()); let hoyBusqueda = '';
    globalThis.__db = db => { DB = db; };
    // v421: el estado se pone AHORA, así que el hoy de la última vista es el de ahora (si no, un reloj que saltó de día movería el estado).
    globalThis.__estado = (dia, franja, q) => { calSelectedDate = _calFromKey(dia); calStripStart = _calFromKey(franja); hoyBusqueda = q; _hoyUltimoHoy = _calNormalizar(new Date()); };
    globalThis.__contrato = _hoyContratoNativo;
    globalThis.__abrir = _abrirHoyNativaSiCorresponde;
    globalThis.__fmt = fmt; globalThis.__ini = _hoyIniciales; globalThis.__ape = _hoyApellido;
    globalThis.__calKey = _calKey; globalThis.__calFromKey = _calFromKey; globalThis.__norm = _calNormalizar;
    globalThis.__fecha = (y, m, d) => new Date(y, m, d);
  `, ctx);
  return { ctx, e };
}
const JS = nuevoJs();
/** El contrato de JS para esta cartera, a esta hora, en este estado ({dia, franja, busqueda} de Kotlin). */
function contratoJs(db, ahora, estado) {
  RELOJ.ahora = ahora;
  JS.ctx.__db(db);
  const e = estado || k_estadoDeHoy(ahora);
  JS.ctx.__estado(k_clave(e.dia), k_clave(e.franja), e.busqueda);
  return JS.ctx.__contrato();
}
/** Lo que hace EspejoHoy con lo que llega del puente (con estado, también la franja). */
function arbolDeJs(r, conFranja) {
  const a = { cabecera: JSON.parse(r.cabeceraJson), secciones: JSON.parse(r.seccionesJson),
    vacio: r.vacioJson ? JSON.parse(r.vacioJson) : null, textoMas: r.textoMas };
  if (conFranja) a.franja = JSON.parse(r.franjaJson);
  return a;
}

// ════════════════════════════════════════════════════════════════════
// DATOS AL AZAR — con la forma y las trampas de la cartera real
// ════════════════════════════════════════════════════════════════════
let semilla = 20260928;
const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; };
const uno = arr => arr[Math.floor(azar() * arr.length)];
const entre = (a, b) => a + Math.floor(azar() * (b - a + 1));
const NOMBRES = ['Kenia Judith Ruvalcaba Hernández', 'YANEZ ESPINOZA JORGE ALBERTO', 'ZUÑIGA LOPEZ MARIA', 'Ana', '  Luis  Pérez ',
  'josé  ángel\u00A0garcía', 'ÑANDÚ RAMOS', 'María\u2003de la Luz', '', 'Él Único', 'o\'connor ruiz', 'ÉRIKA ürsula'];
const ZONAS = ['Centro', 'centro', 'Álamos', 'Alamos', 'Ampliación Unidad Nacional', 'Obrera', 'Ñandú', 'Nogal', 'Zona 2', 'Zona 10',
  '2 de Abril', 'Lomas Norte', 'Lomas', '', null, undefined, 'Col. Obrera', 'Élite', 'eje', 'Mi Ranchito'];
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo', 'Miercoles', '', undefined];
const iso = ms => { const d = new REAL_DATE(ms); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); };
const dmy = ms => { const d = new REAL_DATE(ms); return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear(); };

/** `numClienteNumero`: prob. de un numCliente guardado como número (hace lanzar a la búsqueda de JS). */
function cliente(ahora, numClienteNumero = 0.1) {
  const esRuta = azar() < 0.3;
  const numeroPagos = 4 + Math.floor(azar() * 50);
  const hist = [];
  const nh = Math.floor(azar() * 6);
  for (let i = 0; i < nh; i++) {
    const cuando = azar() < 0.35 ? ahora : ahora - Math.floor(azar() * 30) * MS_DIA;
    const h = { fecha: azar() < 0.05 ? '28/09/2026' : dmy(cuando), nota: '' };
    const r = azar();
    if (r < 0.8) h.monto = uno([420, 304, 150, 1250, 304.5, 0, 99.995, 12500]);
    else if (r < 0.9) h.monto = 0;
    hist.push(h);
  }
  const c = {
    nombre: uno(NOMBRES), diaPago: uno(DIAS), zona: uno(ZONAS),
    tipo: esRuta ? 'ruta' : (azar() < 0.9 ? 'convenio' : undefined),
    numeroPagos, pagosRealizados: Math.floor(azar() * (numeroPagos + 3)),
    cuotaSemanal: uno([304, 420, 150, 1250, 304.5, 0, undefined, 2000]),
    historialPagos: hist,
  };
  if (azar() < 0.9) c.fechaInicio = iso(ahora - Math.floor(azar() * 70 * 7 + 1) * MS_DIA);
  if (esRuta && azar() < 0.15) c.liquidadoManual = true;
  const nc = azar();
  if (nc < 0.7) c.numCliente = '01-01-0' + Math.floor(1000 + azar() * 9000) + '-' + Math.floor(1000000 + azar() * 9000000);
  else if (nc < 0.7 + numClienteNumero) c.numCliente = Math.floor(azar() * 1e7);
  const tel = azar();
  if (tel < 0.6) c.telefono = '834' + Math.floor(1000000 + azar() * 9000000);
  else if (tel < 0.75) c.telefono = 8340000000 + Math.floor(azar() * 1e6);
  if (azar() < 0.8) c.domicilio = uno(['C. 5 DE MAYO "B" 214', 'Privada Álamos 3', 'CALLE 16 Y 17 HIDALGO', '']);
  for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k];
  return c;
}
function cartera(ahora, n, numClienteNumero) {
  const db = {};
  const claves = Array.from({ length: n }, (_, i) => '-N' + (1000000 + Math.floor(azar() * 8999999)).toString(36) + i.toString(36));
  claves.sort();
  for (const k of claves) db[k] = cliente(ahora, numClienteNumero);
  // v421: uno de cada ~31 con un nombre que no es texto (hasta la v420 hacía lanzar a
  // _hoyIniciales y a la búsqueda). Sin gastar azar: la semilla de las demás secciones no se mueve.
  claves.forEach((k, i) => { if ((i * 7 + n) % 31 === 3) db[k].nombre = [12345, 7, 3.5, true][i % 4]; });
  // v421: uno de cada ~13 con un HUECO en el historial (un pago borrado de en medio: arreglo disperso,
  // como lo da el SDK Web). Hasta la v420 hacía lanzar a _hoyContratoNativo. Tampoco gasta azar.
  claves.forEach((k, i) => { const h = db[k].historialPagos; if ((i * 5 + n) % 13 === 2 && Array.isArray(h) && h.length > 1) delete h[0]; });
  return db;
}
/** Lo que se busca: ya como lo deja el oyente (recortado, en minúsculas), salvo la mayúscula a propósito. */
const BUSQUEDAS = ['a', 'ana', 'lu', 'pérez', 'ñandú', 'zz', '01-01', '834', ' ', 'kenia', 'yanez', 'é', 'z', 'ANA', 'luis  pérez', '\u00A0', 'maría', '0'];
function estadoAlAzar(ahora) {
  const hoy = k_fechaDe(ahora);
  const dia = azar() < 0.3 ? hoy : k_sumarDias(hoy, entre(-10, 10));
  const franja = azar() < 0.4 ? dia : k_sumarDias(dia, -entre(0, 20));
  return { dia, franja, busqueda: azar() < 0.35 ? '' : uno(BUSQUEDAS) };
}

// ════════════════════════════════════════════════════════════════════
// LAS COMPROBACIONES
// ════════════════════════════════════════════════════════════════════
const hechos = [], fallos = [];
const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push(que + (!ok && detalle ? '\n      ' + detalle : ''));
const miles = n => n.toLocaleString('en-US');

const AHORAS = [
  new REAL_DATE(2026, 8, 28, 12, 0, 0).getTime(),   // lunes, mediodía
  new REAL_DATE(2026, 8, 28, 23, 58, 0).getTime(),  // casi medianoche: la ventana que ya mordió a Cartera
  new REAL_DATE(2026, 9, 3, 7, 30, 0).getTime(),    // sábado temprano
  new REAL_DATE(2026, 11, 31, 18, 0, 0).getTime(),  // cambio de año
  new REAL_DATE(2026, 2, 8, 3, 30, 0).getTime(),    // cambio de horario en Matamoros
];

// ── EL CASO FIJO DE HoyContratoTest ──────────────────────────────────
// Lunes 28-sep-2026, mediodía. Cada cliente está puesto por una razón:
// las trampas documentadas de la cartera real, una por renglón.
function casoJunit() {
  const ahora = AHORAS[0];
  const hace = semanas => iso(ahora - semanas * MS_SEMANA);
  const conv = (extra) => Object.assign({ tipo: 'convenio', numeroPagos: 30, pagosRealizados: 20, cuotaSemanal: 304,
    fechaInicio: hace(10), diaPago: 'Lunes' }, extra);
  const venc = (extra) => conv(Object.assign({ fechaInicio: hace(20), pagosRealizados: 10, diaPago: 'Martes' }, extra));
  const db = {
    '-J01': conv({ nombre: 'Kenia Judith Ruvalcaba Hernández', zona: 'Centro', numCliente: '01-01-09305-1774743', domicilio: 'C. 5 DE MAYO "B" 214', telefono: '8341600611' }),
    '-J02': conv({ nombre: 'YANEZ ESPINOZA JORGE ALBERTO', zona: 'Álamos', cuotaSemanal: 1250, telefono: 8341600611 }),
    '-J03': conv({ nombre: 'Ana Ramírez', zona: 'Centro', historialPagos: [{ fecha: '21/9/2026', monto: 304 }, { fecha: '28/9/2026', monto: 420, nota: '' }] }),
    '-J04': conv({ nombre: 'Pago Sin Monto', zona: 'Ampliación Unidad Nacional', cuotaSemanal: 350, historialPagos: [{ fecha: '28/9/2026', nota: 'olvidó el monto' }] }),
    '-J05': { tipo: 'ruta', nombre: 'ZUÑIGA LOPEZ MARIA', zona: 'Obrera', diaPago: 'Lunes', numCliente: '01-01-08624-0077643' },
    '-J06': { tipo: 'ruta', nombre: 'Ruta Cerrada', zona: 'Obrera', diaPago: 'Lunes', liquidadoManual: true },
    '-J07': conv({ nombre: 'Ya Liquidado', zona: 'Centro', pagosRealizados: 30 }),
    '-J08': conv({ nombre: 'josé  ángel\u00A0garcía', cuotaSemanal: 304.5 }),
    '-J09': venc({ nombre: 'Ñandú Primero', zona: 'Ñandú' }),
    '-J10': venc({ nombre: 'Nogal Segundo', zona: 'Nogal' }),
    '-J11': venc({ nombre: 'centro minúscula', zona: 'centro', pagosRealizados: 20 }),
    '-J12': venc({ nombre: 'Zona Diez', zona: 'Zona 10' }),
    '-J13': venc({ nombre: 'Zona Dos', zona: 'Zona 2' }),
    '-J14': venc({ nombre: 'Sin Zona Vacia', zona: '' }),
    '-J15': venc({ nombre: 'Élite Siete', zona: 'Élite' }),
    '-J16': conv({ nombre: 'Fecha Con Ceros', zona: 'Centro', historialPagos: [{ fecha: '28/09/2026', monto: 304 }] }),
    '-J17': conv({ nombre: 'Martes Al Corriente', zona: 'Centro', diaPago: 'Martes' }),
    '-J18': venc({ nombre: 'Vencido De Lunes', zona: 'Centro', diaPago: 'Lunes' }),
  };
  return { ahora, db };
}

if (ARGS.includes('--junit')) {
  // Se imprime lo que devuelve el JS de PRODUCCIÓN para el caso fijo:
  // el esperado de HoyContratoTest no lo escribe nadie a mano.
  const { ahora, db } = casoJunit();
  const contrato = arbolDeJs(contratoJs(db, ahora), false);
  const nat = k_armar(k_lista(db), ahora);
  const dif = k_primeraDiferencia(contrato, nat);
  const extra = {
    fmt: [0, 4, 304, 999, 1000, 1250, 12500, 1234567, 304.5, 304.123456, 1250.9999, 99.995, 1.0005, -1250].map(n => [n, JS.ctx.__fmt(n)]),
    zonas: ['Centro', 'centro', 'Álamos', 'Alamos', 'Ampliación Unidad Nacional', 'Obrera', 'Zona 2', 'Zona 10', '2 de Abril', 'Lomas Norte', 'Lomas', 'Élite', 'eje']
      .sort((a, b) => a.localeCompare(b, 'es')),
    nombres: ['Kenia Judith Ruvalcaba Hernández', 'YANEZ ESPINOZA JORGE ALBERTO', '  Luis  Pérez ', 'josé  ángel\u00A0garcía', 'María\u2003de la Luz', '', 'Ana']
      .map(n => [n, JS.ctx.__ini(n), JS.ctx.__ape(n)]),
  };
  console.log(JSON.stringify({ ahora, db, contrato, diferenciaDelPort: dif, extra }));
  // Antes de salir, que llegue todo lo escrito: con la salida a una tubería (spawnSync, el CI), process.exit() corta lo que quedó en cola (v476: banco-angel daba 18 de 175 casos con la máquina cargada).
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// ════════════════════════════════════════════════════════════════════
// HoyNavegacionTest.kt, GENERADO (v418)
// ════════════════════════════════════════════════════════════════════
function ktCadena(s) {
  let o = '"';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 0x22) o += '\\"';
    else if (c === 0x5C) o += '\\\\';
    else if (c === 0x24) o += '\\$';
    else if (c >= 0x20 && c < 0x7F) o += s[i];
    else o += '\\u' + c.toString(16).toUpperCase().padStart(4, '0');
  }
  return o + '"';
}
function ktDouble(x) {
  if (isNaN(x)) return 'Double.NaN';
  if (Object.is(x, -0)) return '-0.0';
  const t = String(x);
  return /[.eE]/.test(t) ? t : t + '.0';
}
function ktNumero(x) {
  if (Number.isInteger(x) && Math.abs(x) <= Number.MAX_SAFE_INTEGER) return (x >= -2147483648 && x <= 2147483647) ? String(x) : String(x) + 'L';
  return ktDouble(x);
}
function kt(v, sangria) {
  const s1 = sangria + '    ';
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return ktCadena(v);
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return ktNumero(v);
  if (Array.isArray(v)) {
    if (!v.length) return 'emptyList<Any?>()';
    return 'listOf<Any?>(\n' + v.map(x => s1 + kt(x, s1)).join(',\n') + '\n' + sangria + ')';
  }
  const ks = Object.keys(v);
  if (!ks.length) return 'emptyMap<String, Any?>()';
  return 'mapOf<String, Any?>(\n' + ks.map(k => s1 + ktCadena(k) + ' to ' + kt(v[k], s1)).join(',\n') + '\n' + sangria + ')';
}
/** Un valor crudo de Firebase como lo da el SDK de Android: entero → Long. */
function ktCrudo(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return ktCadena(v);
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) + 'L' : ktDouble(v);
  return String(v);
}
function ktCliente(c, s) {
  const b = c.base;
  const txt = x => x == null ? 'null' : ktCadena(x);
  return s + 'HoyContrato.Cliente(\n' +
    s + '    base = Cartera.Cliente(tipo = ' + txt(b.tipo) + ', numeroPagos = ' + b.numeroPagos + ', pagosRealizados = ' + b.pagosRealizados +
    ', cuotaSemanal = ' + b.cuotaSemanal + ',\n' +
    s + '        fechaInicio = ' + txt(b.fechaInicio) + ', diaPago = ' + txt(b.diaPago) + ', liquidadoManual = ' + b.liquidadoManual + ', clave = ' + ktCadena(b.clave) + '),\n' +
    s + '    nombre = ' + ktCrudo(c.nombre) + ', numCliente = ' + ktCrudo(c.numCliente) + ', domicilio = ' + ktCrudo(c.domicilio) +
    ', telefono = ' + ktCrudo(c.telefono) + ', zona = ' + ktCrudo(c.zona) + ',\n' +
    s + '    cuotaSemanal = ' + (c.cuotaSemanal == null ? 'null' : ktDouble(c.cuotaSemanal)) + ',\n' +
    s + '    pagos = listOf(' + c.pagos.map(p => 'HoyContrato.Pago(' + (p.fecha == null ? 'null' : ktCadena(p.fecha)) + ', ' + (p.monto == null ? 'null' : ktDouble(p.monto)) + ')').join(', ') + '),\n' +
    s + ')';
}
const ktFecha = f => `f(${f.anio}, ${f.mes}, ${f.dia})`;
const ktEstado = e => `HoyContrato.Estado(${ktFecha(e.dia)}, ${ktFecha(e.franja)}, ${ktCadena(e.busqueda)})`;

/** Todo lo que HoyNavegacionTest necesita, sacado del JS de producción y de V8. */
function datosJunit() {
  const { ahora, db } = casoJunit();
  RELOJ.ahora = ahora;
  const hoy = k_fechaDe(ahora);
  // Los estados fijos, cada uno por una razón.
  const estados = [
    ['otroDia', 'el martes 29, con la franja desde el lunes 21: cobrados de ESE día, la fecha de ESE día en la cabecera (v421), sin búsqueda',
      { dia: { anio: 2026, mes: 9, dia: 29 }, franja: { anio: 2026, mes: 9, dia: 21 }, busqueda: '' }],
    ['busqueda', 'hoy, buscando «an» (nombre en minúsculas, conteo «x de y»)', { dia: hoy, franja: hoy, busqueda: 'an' }],
    ['busquedaPorNumero', 'hoy, buscando por número de cliente «09305»', { dia: hoy, franja: hoy, busqueda: '09305' }],
    ['sinCoincidencias', 'hoy, una búsqueda que nadie cumple: el vacío de la lupa', { dia: hoy, franja: hoy, busqueda: 'zzz' }],
    ['domingo', 'un domingo: nadie paga ese día, pero los vencidos de los otros días salen igual', { dia: { anio: 2026, mes: 10, dia: 4 }, franja: { anio: 2026, mes: 9, dia: 28 }, busqueda: '' }],
    ['otroDiaConBusqueda', 'el martes 29 buscando «zona»: vencidos de otros días que coinciden, con «x de y»', { dia: { anio: 2026, mes: 9, dia: 29 }, franja: { anio: 2026, mes: 9, dia: 28 }, busqueda: 'zona' }],
  ];
  const lista = k_lista(db);
  const contratos = estados.map(([nombre, por, e]) => {
    const js = arbolDeJs(contratoJs(db, ahora, e), true);
    const dif = k_primeraDiferencia(js, k_armarEn(lista, ahora, e));
    if (dif) throw new Error('el port no da lo de JS en «' + nombre + '»: ' + dif);
    return { nombre, por, e, js };
  });
  // Un numCliente guardado como número: hasta la v420 la búsqueda de JS lanzaba con él; desde la v421 se busca en su texto.
  const dbLanza = { ...db, '-J19': { tipo: 'convenio', nombre: 'Numero Como Numero', zona: 'Centro', numCliente: 1774743, numeroPagos: 30, pagosRealizados: 20, cuotaSemanal: 304, fechaInicio: iso(ahora - 10 * MS_SEMANA), diaPago: 'Lunes' } };
  const conNumero = q => {
    try { return arbolDeJs(contratoJs(dbLanza, ahora, { dia: hoy, franja: hoy, busqueda: q }), true); }
    catch (err) { throw new Error('la búsqueda «' + q + '» con un numCliente numérico vuelve a lanzar: ' + err.message); }
  };
  const sinLanzar = contratoJs(dbLanza, ahora, { dia: hoy, franja: hoy, busqueda: 'numero' });   // su nombre coincide antes de llegar al número
  const numeroZzz = conNumero('zzz'), numeroPorNumero = conNumero('177474');
  if (!numeroPorNumero.secciones.length) throw new Error('la búsqueda «177474» no encuentra el numCliente numérico');
  // El vacío de un día sin nadie: hoy dice «para hoy»; otro día, ese día (v421).
  const vacioHoy = arbolDeJs(contratoJs({}, ahora, { dia: hoy, franja: hoy, busqueda: '' }), true);
  const vacioOtroDia = arbolDeJs(contratoJs({}, ahora, { dia: { anio: 2026, mes: 9, dia: 29 }, franja: hoy, busqueda: '' }), true);
  // El cambio de día a medianoche contra el _hoyAlCambiarDeDia REAL (v421): el estado se pone el lunes 28 a
  // mediodía y la vista se vuelve a armar a la hora de cada caso.
  const cambios = [
    ['lo que se veía era «hoy»: pasa al martes, con la franja', { dia: hoy, franja: hoy, busqueda: 'an' }, new REAL_DATE(2026, 8, 29, 0, 5).getTime()],
    ['un día elegido a propósito se queda; la franja que empezaba hoy, no', { dia: { anio: 2026, mes: 10, dia: 2 }, franja: hoy, busqueda: '' }, new REAL_DATE(2026, 8, 29, 7, 0).getTime()],
    ['hoy con la franja desde antes: el día pasa, la franja se queda', { dia: hoy, franja: { anio: 2026, mes: 9, dia: 21 }, busqueda: '' }, new REAL_DATE(2026, 8, 29, 0, 0).getTime()],
    ['el mismo día, más tarde: nada cambia', { dia: hoy, franja: hoy, busqueda: '' }, new REAL_DATE(2026, 8, 28, 23, 59, 59, 999).getTime()],
    ['tres días después: al nuevo hoy', { dia: hoy, franja: hoy, busqueda: '' }, new REAL_DATE(2026, 9, 1, 9, 0).getTime()],
  ].map(([por, e, t2]) => {
    RELOJ.ahora = ahora;
    const x = nuevoJs();
    x.ctx.__db(db); x.ctx.__estado(k_clave(e.dia), k_clave(e.franja), e.busqueda);
    RELOJ.ahora = t2;
    const fin = k_leerEstado(x.ctx.__contrato().estadoJson).estado;
    RELOJ.ahora = ahora;
    return { por, e, hoy2: k_fechaDe(t2), fin };
  });
  // _calFromKey con sus desbordes, según V8.
  const claves = ['2026-09-29', '2026-13-40', '2026-02-30', '2026-00-00', '2026-1-5', '0026-09-29', '99-12-31', '100-01-01', '2026-09',
    '2026-09-29-7', ' 2026 - 09 - 29 ', '2026-0x1-0x1F', '2026-1e1-1', '2026-2.9-3.9', '-5-01-01', '2026--1-1', 'x-1-1', '', '2026-09-29T10',
    '275761-01-01', '1970-01-01', '1582-10-10']
    .map(k => { const d = JS.ctx.__calFromKey(k); return [k, isNaN(d.getTime()) ? null : JS.ctx.__calKey(d)]; });
  // Minúsculas y recorte de JS, con los caracteres raros.
  const minusculas = ['ÑANDÚ', 'İSTANBUL', 'ΟΔΟΣ', 'ΣΑΣ Α', 'ǅ', 'ÉRIKA ÜRSULA', 'ß', 'Ⅻ', 'Ａ']
    .map(s => [s, s.toLowerCase()]);
  const recortes = ['  Ana  ', '\u00A0Ana\u3000', '\uFEFFana', '\u001Fana', 'ana\u2028', '\u200Bana', '\u0085ana', '\u180Eana', '\t\n ana \r']
    .map(s => [s, s.trim()]);
  // Los toques contra los oyentes REALES, uno tras otro.
  const toques = [];
  {
    const { ctx, e } = nuevoJs();
    RELOJ.ahora = ahora; ctx.__db(db); ctx.__abrir();
    let n = 0;
    const pasos = [
      ['buscarHoy', { texto: '  ÑANDÚ ' }], ['buscarHoy', { texto: '\uFEFFKenia\u00A0' }], ['hoySemana', { dias: 7 }], ['hoySemana', { dias: -14 }],
      ['hoyDia', { fechaKey: '2026-10-02' }], ['hoyDia', { fechaKey: '2026-13-40' }], ['hoyDia', { fechaKey: '' }], ['hoyVolverHoy', {}], ['hoyCerrada', {}],
    ];
    for (const [ev, d] of pasos) {
      n++;
      e.oyentes.get(ev)({ ...d, n });
      ctx._actualizarHoyNativa();
      toques.push([ev, d, JSON.parse(e.pagos[e.pagos.length - 1].estadoJson)]);
    }
  }
  return { ahora, db, lista, contratos, dbLanza: k_lista(dbLanza), sinLanzar: arbolDeJs(sinLanzar, true), numeroZzz, numeroPorNumero,
    vacioHoy, vacioOtroDia, cambios, claves, minusculas, recortes, toques };
}

/** Un paseo fijo de SeguimientoDeEstado, con lo que decide la transcripción. */
function paseoSeguimiento() {
  const e = (d, q) => ({ dia: { anio: 2026, mes: 9, dia: d }, franja: { anio: 2026, mes: 9, dia: 28 }, busqueda: q });
  const pasos = [
    ['llega', e(28, ''), null, 'A', 0, 'primer contrato de JS: se adopta'],
    ['toca', e(28, 'a'), true, null, 100, 'toque que pinta Kotlin'],
    ['toca', e(28, 'an'), true, null, 150, 'otro toque'],
    ['llega', e(28, 'a'), 1, 'A', 300, 'JS atrasado (n=1 de 2): no se pinta'],
    ['llega', e(28, 'an'), 2, 'A', 400, 'JS al día e igual: se pinta, sin desfase'],
    ['toca', e(28, 'ana'), false, null, 500, 'toque con la compuerta cerrada: no pinta Kotlin'],
    ['llega', e(28, 'an'), 2, 'A', 600, 'JS atrasado pero Kotlin no pintó: se pinta'],
    ['llega', e(28, 'anA'), 3, 'A', 700, 'JS al día con OTRO estado: desfase'],
    ['toca', e(28, ''), true, null, 800, 'toque'],
    ['llega', e(28, 'x'), 3, 'A', 5000, 'JS no alcanzó el toque en toda la ventana: se adopta lo suyo'],
    ['toca', e(28, 'k'), true, null, 5100, 'toque'],
    ['llega', e(28, ''), null, 'B', 5200, 'JS se recargó (otra sesión) con un toque en camino: se pinta y el estado queda desconocido'],
    ['llega', e(28, 'k'), 5, 'B', 5300, 'la página nueva procesó el toque: al día, y lo predicho antes de la recarga no cuenta'],
    ['llega', e(29, 'k'), 5, 'B', 5400, 'otro contrato al día: se adopta tal cual'],
  ];
  const s = new K_Seguimiento(4000);
  return pasos.map(([que, est, x, ses, t, por]) => {
    if (que === 'toca') return { que, est, pinta: x, t, por, n: s.tocar(est, t, x) };
    const r = s.llegaDeJs(est, x, ses, t);
    return { que, est, nJs: x, ses, t, por, r: { pintar: r.pintar, desfase: r.desfase != null, atrasado: r.atrasado }, actual: s.actual() };
  }).concat([{ fin: { toques: s.toques, atrasadosSinPintar: s.atrasadosSinPintar, desfases: s.desfases, adoptados: s.adoptados } }]);
}

function kotlinDeLaPrueba() {
  const d = datosJunit();
  const S = '        ';
  const L = [];
  const p = x => L.push(x);
  p(`package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.util.Calendar

/**
 * ═══════════════════════════════════════════════════════════════════
 * HoyNavegacionTest — Hoy en cualquier día, con franja y búsqueda (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-hoy.mjs --junit-kotlin \\
 *         > native-plugins/nucleo/test/mx/controla/convau/HoyNavegacionTest.kt
 *
 * Los esperados salen de EJECUTAR el JS de producción de www/index.html
 * (_hoyContratoNativo con su franja y los oyentes de 'buscarHoy',
 * 'hoyDia', 'hoySemana', 'hoyVolverHoy' y 'hoyCerrada') sobre la cartera
 * fija de HoyContratoTest, y de preguntarle a V8 (_calFromKey, trim,
 * toLowerCase). La herramienta falla si este archivo no es idéntico a lo
 * que genera, y lo genera en cuatro zonas horarias.
 *
 * LA HORA ESTÁ CONGELADA: lunes 28-sep-2026 a mediodía, hora local.
 *
 * Si falla, el mensaje dice la ruta exacta de la primera diferencia
 * (EspejoArbol), no un "expected true but was false".
 */
class HoyNavegacionTest {

    private val ahora: Long = Calendar.getInstance().apply {
        clear(); set(2026, Calendar.SEPTEMBER, 28, 12, 0, 0)
    }.timeInMillis

    private fun f(a: Int, m: Int, d: Int) = HoyContrato.Fecha(a, m, d)
`);
  p('    /** La cartera de HoyContratoTest, como la da FirebaseNativeBridge. */');
  p('    private val clientes = listOf(\n' + d.lista.map(c => ktCliente(c, S)).join(',\n') + '\n    )');
  p('');
  p('    /** La misma, más un numCliente guardado como número (hasta la v420 la búsqueda de JS lanzaba con él). */');
  p('    private val conNumero = clientes + listOf(\n' + ktCliente(d.dbLanza[d.dbLanza.length - 1], S) + '\n    )');
  for (const c of d.contratos) {
    p('');
    p('    /** ' + c.por + '. */');
    p('    private fun ' + c.nombre + '(): Map<String, Any?> = ' + kt(c.js, '    '));
  }
  p('');
  p('    private fun busquedaNumero(): Map<String, Any?> = ' + kt(d.sinLanzar, '    '));
  p('');
  p('    /** v421: una búsqueda que nadie cumple, con el numCliente numérico en la cartera. */');
  p('    private fun numeroZzz(): Map<String, Any?> = ' + kt(d.numeroZzz, '    '));
  p('');
  p('    /** v421: buscando «177474», que solo está en el numCliente guardado como número. */');
  p('    private fun numeroPorNumero(): Map<String, Any?> = ' + kt(d.numeroPorNumero, '    '));
  p('');
  p('    /** v421: una cartera vacía, hoy. */');
  p('    private fun vacioHoy(): Map<String, Any?> = ' + kt(d.vacioHoy, '    '));
  p('');
  p('    /** v421: una cartera vacía, el martes 29: el título dice ese día. */');
  p('    private fun vacioOtroDia(): Map<String, Any?> = ' + kt(d.vacioOtroDia, '    '));
  for (const c of d.contratos) {
    p('');
    p('    @Test');
    p('    fun contrato_' + c.nombre + '() {');
    p(`${S}assertNull(EspejoArbol.primeraDiferencia(${c.nombre}(), HoyContrato.armarEn(clientes, ahora, ${ktEstado(c.e)})))`);
    p('    }');
  }
  p(`
    @Test
    fun laBusquedaYaNoLanzaConUnNumClienteNumerico() {
        // v421 · hasta la v420, (c.numCliente||'').toLowerCase() hacía lanzar a JS (y a Kotlin, por copiarlo)
        // con un numCliente guardado como número. Ahora se busca en String(x ?? '').
        try {
            assertNull(EspejoArbol.primeraDiferencia(numeroZzz(),
                HoyContrato.armarEn(conNumero, ahora, HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "zzz"))))
            assertNull(EspejoArbol.primeraDiferencia(numeroPorNumero(),
                HoyContrato.armarEn(conNumero, ahora, HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "177474"))))
        } catch (e: HoyContrato.JsLanza) {
            fail("la búsqueda vuelve a lanzar: " + e.message)
        }
        assertNull(EspejoArbol.primeraDiferencia(busquedaNumero(),
            HoyContrato.armarEn(conNumero, ahora, HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "numero"))))
    }

    @Test
    fun elVacioDiceElDiaQueSeVe() {
        // v421 · el título decía «Nada programado para hoy» en cualquier día.
        assertNull(EspejoArbol.primeraDiferencia(vacioHoy(),
            HoyContrato.armarEn(emptyList(), ahora, HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), ""))))
        assertNull(EspejoArbol.primeraDiferencia(vacioOtroDia(),
            HoyContrato.armarEn(emptyList(), ahora, HoyContrato.Estado(f(2026, 9, 29), f(2026, 9, 28), ""))))
    }

    @Test
    fun hoyEsArmarEnConElEstadoDeHoySinFranja() {
        val conFranja = HoyContrato.armarEn(clientes, ahora, HoyContrato.estadoDeHoy(ahora))
        assertTrue(conFranja.containsKey("franja"))
        val sin = LinkedHashMap(conFranja)
        sin.remove("franja")
        assertNull(EspejoArbol.primeraDiferencia(sin, HoyContrato.armar(clientes, ahora)))
        assertFalse(HoyContrato.armar(clientes, ahora).containsKey("franja"))
    }
`);
  p('    @Test');
  p('    fun cambioDeDiaComoJs() {');
  p(`${S}// v421 · lo que deja _hoyAlCambiarDeDia (el JS real) cuando la fecha cambia desde la última vista (lunes 28).`);
  for (const c of d.cambios) {
    p(`${S}// ${c.por}`);
    p(`${S}assertEquals(${ktEstado(c.fin)}, HoyContrato.alCambiarDeDia(${ktEstado(c.e)}, f(2026, 9, 28), ${ktFecha(c.hoy2)}))`);
  }
  p(`${S}// SeguimientoDeEstado.ajustar no es un toque: no cambia n ni lo que falta por confirmar.`);
  p(`${S}val s = SeguimientoDeEstado<HoyContrato.Estado>(4000L)`);
  p(`${S}s.ajustar { HoyContrato.alCambiarDeDia(it, f(2026, 9, 28), f(2026, 9, 29)) }`);
  p(`${S}assertNull(s.actual())`);
  p(`${S}s.llegaDeJs(HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), ""), null, "A", 0L)   // primer contrato de JS: se adopta`);
  p(`${S}assertEquals(1L, s.tocar(HoyContrato.Estado(f(2026, 9, 28), f(2026, 9, 28), "a"), 100L, true))`);
  p(`${S}s.ajustar { HoyContrato.alCambiarDeDia(it, f(2026, 9, 28), f(2026, 9, 29)) }`);
  p(`${S}assertEquals(HoyContrato.Estado(f(2026, 9, 29), f(2026, 9, 29), "a"), s.actual())`);
  p(`${S}assertEquals(1, s.toques)`);
  p(`${S}// JS procesó el toque ya en el día nuevo (su cambio de día va antes del toque): el mismo estado, sin desfase.`);
  p(`${S}assertNull(s.llegaDeJs(HoyContrato.Estado(f(2026, 9, 29), f(2026, 9, 29), "a"), 1L, "A", 200L).desfase)`);
  p('    }');
  p('');
  p('    @Test');
  p('    fun calFromKeyComoV8() {');
  for (const [k, v] of d.claves) p(`${S}assertEquals(${ktCadena(k)}, ${v == null ? 'null' : ktCadena(v)}, HoyContrato.fechaDeCalFromKey(${ktCadena(k)})?.let { HoyContrato.clave(it) })`);
  p('    }');
  p('');
  p('    @Test');
  p('    fun clavesQueSeLeenYQueNo() {');
  p(`${S}assertEquals(f(2026, 9, 29), HoyContrato.fechaDeClave("2026-09-29"))`);
  p(`${S}assertEquals(f(-5, 1, 1), HoyContrato.fechaDeClave("-5-01-01"))`);
  for (const k of ['NaN-NaN-NaN', '2026-02-30', '2026-9-29', '2026-13-01', '', ' 2026-09-29']) p(`${S}assertNull(HoyContrato.fechaDeClave(${ktCadena(k)}))`);
  p(`${S}assertNull(HoyContrato.fechaDeClave(null))`);
  p('    }');
  p('');
  p('    @Test');
  p('    fun diasSemanasYClaves() {');
  const fechas = [[2026, 9, 28], [1970, 1, 1], [2000, 2, 29], [1582, 10, 10], [2026, 12, 31], [-5, 3, 1]];
  for (const [a, m, dd] of fechas) {
    const fx = { anio: a, mes: m, dia: dd };
    p(`${S}assertEquals(${k_diaDeLaSemana(fx)}, HoyContrato.diaDeLaSemana(${ktFecha(fx)}))`);
    p(`${S}assertEquals(${ktCadena(k_clave(fx))}, HoyContrato.clave(${ktFecha(fx)}))`);
    for (const n of [-400, -1, 1, 7, 366]) {
      const js = JS.ctx.__fecha(a, m - 1, dd + n);
      const esperado = a >= 100 ? { anio: js.getFullYear(), mes: js.getMonth() + 1, dia: js.getDate() } : k_sumarDias(fx, n);
      p(`${S}assertEquals(${ktFecha(esperado)}, HoyContrato.sumarDias(${ktFecha(fx)}, ${n}))`);
    }
  }
  p(`${S}assertEquals(f(2026, 9, 28), HoyContrato.fechaDe(ahora))`);
  p('    }');
  p('');
  p('    @Test');
  p('    fun minusculasYRecorteComoJs() {');
  p(`${S}// toLowerCase de V8 contra lowercase(Locale.ROOT) de la JVM.`);
  for (const [s, v] of d.minusculas) p(`${S}assertEquals(${ktCadena(v)}, HoyContrato.minusculasJs(${ktCadena(s)}))`);
  p(`${S}// trim de V8: no es el de Kotlin (U+FEFF sí; U+001F y U+0085 no).`);
  for (const [s, v] of d.recortes) p(`${S}assertEquals(${ktCadena(v)}, Escrituras.recortarJs(${ktCadena(s)}))`);
  p('    }');
  p('');
  p('    @Test');
  p('    fun losToquesComoLosOyentesDeJs() {');
  p(`${S}// Cada paso: el toque en Kotlin y el estado que dejó en JS su oyente REAL.`);
  p(`${S}var e: HoyContrato.Estado? = HoyContrato.estadoDeHoy(ahora)`);
  for (const [ev, dd, est] of d.toques) {
    const expr = ev === 'buscarHoy' ? `HoyContrato.alBuscar(e!!, ${ktCadena(dd.texto)})`
      : ev === 'hoySemana' ? `HoyContrato.alMoverSemana(e!!, ${dd.dias})`
      : ev === 'hoyDia' ? `HoyContrato.alElegirDia(e!!, ${ktCadena(dd.fechaKey)})`
      : ev === 'hoyVolverHoy' ? 'HoyContrato.alVolverAHoy(e!!, ahora)' : 'HoyContrato.alCerrar(e!!)';
    const dia = k_fechaDeClave(est.dia), franja = k_fechaDeClave(est.franja);
    p(`${S}e = ${expr}   // ${ev}`);
    if (dia && franja) p(`${S}assertEquals(${ktEstado({ dia, franja, busqueda: est.busqueda })}, e)`);
    else p(`${S}assertNull(e)\n${S}e = HoyContrato.estadoDeHoy(ahora)`);
  }
  p('    }');
  // SeguimientoDeEstado
  const paseo = paseoSeguimiento();
  p('');
  p('    private fun est(dia: Int, q: String) = HoyContrato.Estado(f(2026, 9, dia), f(2026, 9, 28), q)');
  p('');
  p('    @Test');
  p('    fun seguimientoDelEstadoDeJs() {');
  p(`${S}val s = SeguimientoDeEstado<HoyContrato.Estado>(4000L)`);
  for (const x of paseo) {
    if (x.fin) {
      p(`${S}assertEquals(${x.fin.toques}, s.toques)`);
      p(`${S}assertEquals(${x.fin.atrasadosSinPintar}, s.atrasadosSinPintar)`);
      p(`${S}assertEquals(${x.fin.desfases}, s.desfases)`);
      p(`${S}assertEquals(${x.fin.adoptados}, s.adoptados)`);
      continue;
    }
    const e = `est(${x.est.dia.dia}, ${ktCadena(x.est.busqueda)})`;
    p(`${S}// ${x.por}`);
    if (x.que === 'toca') p(`${S}assertEquals(${x.n}L, s.tocar(${e}, ${x.t}L, ${x.pinta}))`);
    else {
      p(`${S}s.llegaDeJs(${e}, ${x.nJs == null ? 'null' : x.nJs + 'L'}, ${ktCadena(x.ses)}, ${x.t}L).let {`);
      p(`${S}    assertEquals(${x.r.pintar}, it.pintar)`);
      p(`${S}    assertEquals(${x.r.desfase}, it.desfase != null)`);
      p(`${S}    assertEquals(${x.r.atrasado}, it.atrasado)`);
      p(`${S}}`);
      p(x.actual == null ? `${S}assertNull(s.actual())` : `${S}assertEquals(est(${x.actual.dia.dia}, ${ktCadena(x.actual.busqueda)}), s.actual())`);
    }
  }
  p('    }');
  p('}');
  return L.join('\n') + '\n';
}

if (ARGS.includes('--junit-kotlin')) {
  process.stdout.write(kotlinDeLaPrueba());
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// 1 · fmt contra la ICU real
{
  const casos = [0, 4, 304, 999, 1000, 1250, 12500, 1234567, 304.5, 304.123456, 0.0005, 1250.9999, 2.5e6, 99.995, 1.0005, 0.1 + 0.2, 1e21, -1250, null, undefined, NaN];
  for (let i = 0; i < 20000; i++) casos.push(Math.round(azar() * 1e7) / (uno([1, 10, 100, 1000, 10000])));
  const malos = casos.filter(n => JS.ctx.__fmt(n) !== k_fmt(n));
  comprueba(`fmt: ${miles(casos.length)} montos iguales a la ICU (es-MX)`, malos.length === 0,
    malos.slice(0, 5).map(n => `${n}: JS ${JS.ctx.__fmt(n)} · k ${k_fmt(n)}`).join(' | '));
}
// 2 · compararEs contra localeCompare
{
  const alf = [...' _-.,0129aAáÁbcCdeéEÉiíIlmnñÑNoóOuúüÜzZ'];
  const cad = () => Array.from({ length: Math.floor(azar() * 8) }, () => uno(alf)).join('');
  let malos = 0, ej = '';
  for (let i = 0; i < 200000; i++) {
    const a = cad(), b = azar() < 0.3 ? a.split('').map(c => azar() < 0.2 ? uno(alf) : c).join('') : cad();
    if (Math.sign(a.localeCompare(b, 'es')) !== Math.sign(k_compararEs(a, b))) { malos++; if (!ej) ej = JSON.stringify([a, b]); }
  }
  const zonas = ZONAS.filter(Boolean);
  const icu = [...zonas].sort((a, b) => a.localeCompare(b, 'es')).join('|');
  const k = [...zonas].sort(k_compararEs).join('|');
  comprueba('compararEs: 200,000 pares iguales a localeCompare(es)', malos === 0, ej);
  comprueba('compararEs: las colonias reales en el mismo orden que la ICU', icu === k, icu + '\n      ' + k);
}
// 3 · iniciales y apellido contra las funciones reales
{
  const nombres = [...NOMBRES, null, undefined, 'x', ' \uFEFFAna\u3000Bel ', 'ß straße', 'éa', 12345, 3.5, true];   // v421: los que no son texto ya no lanzan
  const malos = nombres.filter(n => JS.ctx.__ini(n) !== k_iniciales(n) || JS.ctx.__ape(n) !== k_apellido(n));
  comprueba('iniciales y apellido: iguales en nombres raros (NBSP, U+3000, BOM, ß)', malos.length === 0, JSON.stringify(malos));
}
// 4 · el contrato del día de hoy sin búsqueda (el de la v412), miles de carteras
{
  let n = 0, malos = 0, primera = '', vacios = 0, conMas = 0, zonasVistas = 0;
  for (let i = 0; i < 3000; i++) {
    const ahora = AHORAS[i % AHORAS.length] + Math.floor(azar() * 3) * 7 * MS_DIA;
    const db = cartera(ahora, uno([0, 1, 3, 12, 40, 120]));
    const js = arbolDeJs(contratoJs(db, ahora), false);
    const d = k_primeraDiferencia(js, k_armar(k_lista(db), ahora));
    n++;
    if (js.vacio) vacios++;
    if (js.textoMas) conMas++;
    for (const s of js.secciones) zonasVistas += s.zonas.length;
    if (d) { malos++; if (!primera) primera = d; }
  }
  comprueba(`contrato de hoy sin búsqueda: ${miles(n)} carteras al azar, idénticas`, malos === 0, primera);
  comprueba(`…y la prueba ejerce los caminos raros (vacío ${vacios}, «ver más» ${conMas}, ${miles(zonasVistas)} zonas)`,
    vacios > 30 && conMas > 30 && zonasVistas > 1000);
}
// 4b · el .5 exacto: 1 cobrado de 8 es 12.5 %, y JS lo sube a 13.
{
  const ahora = AHORAS[0];
  const db = {};
  for (let i = 0; i < 8; i++) db['-N0' + i] = { nombre: 'Cliente ' + i, diaPago: 'Lunes', tipo: 'convenio', zona: 'Centro',
    numeroPagos: 30, pagosRealizados: 20, cuotaSemanal: 300, fechaInicio: iso(ahora - 10 * MS_SEMANA),
    historialPagos: i === 0 ? [{ fecha: dmy(ahora), monto: 300 }] : [] };
  const js = arbolDeJs(contratoJs(db, ahora), false);
  const nat = k_armar(k_lista(db), ahora);
  comprueba('1 cobrado de 8: JS dice 13 % y el port también (redondeo hacia arriba)',
    js.cabecera.pct === 13 && nat.cabecera.pct === 13, 'JS ' + js.cabecera.pct + ' · port ' + nat.cabecera.pct);
}
// 4c · el caso fijo de HoyContratoTest, idéntico
{
  const { ahora, db } = casoJunit();
  const js = arbolDeJs(contratoJs(db, ahora), false);
  const d = k_primeraDiferencia(js, k_armar(k_lista(db), ahora));
  const secc = js.secciones.map(x => x.tipo).join(',');
  comprueba('caso fijo de HoyContratoTest: idéntico, con las cuatro secciones y «ver más»',
    d === null && secc === 'pendiente,cobrado,ruta,vencido' && !!js.textoMas, d || secc);
}
// 5 · el comparador sí ve una diferencia plantada
{
  const ahora = AHORAS[0];
  const db = cartera(ahora, 40);
  const js = arbolDeJs(contratoJs(db, ahora), false);
  const nat = k_armar(k_lista(db), ahora);
  const s = js.secciones.findIndex(x => x.zonas.length);
  const cli = js.secciones[s].zonas[0].clientes[0];
  const nat2 = JSON.parse(JSON.stringify(nat));
  nat2.secciones[s].zonas[0].clientes[0].apellido = 'OTRO';
  const d = k_primeraDiferencia(js, nat2);
  comprueba('el comparador señala ruta, cliente y los dos valores',
    d === `secciones[${s}].zonas[0].clientes[0]{${cli.clienteId}}.apellido: JS «${cli.apellido}» · nativo «OTRO»`, d);
  const nat3 = JSON.parse(JSON.stringify(nat)); nat3.secciones[s].zonas[0].clientes.pop();
  const d3 = k_primeraDiferencia(js, nat3);
  comprueba('una lista más corta se dice como tal', /: JS trae \d+ · nativo \d+$/.test(d3 || ''), d3);
  const nat4 = JSON.parse(JSON.stringify(nat)); nat4.secciones[s].zonas[0].clientes[0].telefono = 8341600611;
  const js4 = JSON.parse(JSON.stringify(js)); js4.secciones[s].zonas[0].clientes[0].telefono = '8341600611';
  comprueba('un teléfono número contra texto SÍ es diferencia', !!k_primeraDiferencia(js4, nat4));
  comprueba('1250 contra 1250.0 no es diferencia', k_primeraDiferencia({ a: 1250 }, { a: 1250.0 }) === null);
}

// 6 · el texto del diagnóstico, con la función REAL de index.html
{
  const codigo = ['function _ajFbEspejoHoyTexto()', 'function _ajFbHoyDirectoTexto()', 'function _ajFbHoyNavegacionTexto(n)', 'function _ajFbCobroNativoTexto(c)']
    .map(recortar).join('\n');
  const pinta = (espejoHoy, hoyDirecto) => {
    const diag = espejoHoy === undefined ? {} : { espejoHoy };
    if (hoyDirecto) diag.hoyDirecto = hoyDirecto;
    const ctx = vm.createContext({ Date: REAL_DATE, _ajFirebaseDiag: diag });
    vm.runInContext(codigo + '\nglobalThis.__t = _ajFbEspejoHoyTexto();', ctx);
    return ctx.__t;
  };
  const base = { activo: true, identicas: 0, difieren: 0, pasajeras: 0, sinDatos: 0, sinComparar: 0, errores: 0,
    ultimaDiferencia: '', ultimaDiferenciaMs: 0, ultimaIdenticaMs: 0, ultimoError: '', msArmado: -1 };
  const t1 = pinta({ ...base, identicas: 41, pasajeras: 2, sinComparar: 3, ultimaIdenticaMs: AHORAS[0], msArmado: 18 });
  comprueba('diagnóstico: idéntico, con cifras, pasajeras y sin comparar',
    /✓ idéntico a JS en 41 de 41 repintados/.test(t1) && /2 diferencias pasajeras/.test(t1) && /3 sin comparar/.test(t1) && /18 ms/.test(t1), t1);
  const t2 = pinta({ ...base, identicas: 40, difieren: 1, ultimaDiferencia: 'secciones[0].zonas[1]{-Nx}.apellido: JS «A» · nativo «B»', ultimaDiferenciaMs: AHORAS[0] });
  comprueba('diagnóstico: una diferencia se enseña con su ruta y el aviso de no cortar',
    /⚠️ difiere en 1 de 41/.test(t2) && /zonas\[1\]\{-Nx\}\.apellido/.test(t2) && /No abrir Hoy desde Kotlin/.test(t2), t2);
  const t3 = pinta(undefined);
  comprueba('diagnóstico: un APK viejo sin espejo lo dice, no revienta', /build anterior a la v412/.test(t3), t3);
  const t4 = pinta({ ...base, sinDatos: 2 });
  comprueba('diagnóstico: sin cartera nativa todavía, lo dice', /esperando la cartera nativa \(2 intentos\)/.test(t4), t4);
  const t5 = pinta({ ...base, identicas: 9, compuerta: '' }, { activo: true, directas: 7, porJs: 1, ultimoMotivo: 'doble toque', msArmado: 21 });
  comprueba('diagnóstico: Hoy directo con cifras, compuerta abierta y el último motivo',
    /Hoy directo: 7 aperturas desde Kotlin · 1 por JS · armado 21 ms/.test(t5) && /Compuerta abierta/.test(t5) && /Última vez por JS: doble toque/.test(t5), t5);
  const t6 = pinta({ ...base, identicas: 9, difieren: 1, compuerta: 'el espejo encontró una diferencia en esta sesión' }, { activo: true, directas: 3, porJs: 4, ultimoMotivo: 'el espejo encontró una diferencia en esta sesión', msArmado: 19 });
  comprueba('diagnóstico: con una diferencia, la compuerta sale cerrada y dice por qué',
    /Compuerta cerrada: el espejo encontró una diferencia/.test(t6), t6);
  // v418: la búsqueda desde Kotlin y el cobro rápido nativo.
  const nav = { activo: true, pintados: 12, porJs: 2, ultimoMotivo: 'Hoy no está abierta', atrasados: 5, lanzan: 1, adoptados: 1, desfases: 0, ultimoDesfase: '' };
  const cobro = { activo: true, nativos: 3, porJs: 1, ultimoMotivo: 'sin cartera nativa', avisos: 1, errores: 1, ultimoError: 'Firebase: Permission denied' };
  const t7 = pinta({ ...base, identicas: 9, compuerta: '' }, { activo: true, directas: 1, porJs: 0, ultimoMotivo: '', msArmado: 5, navegacion: nav, cobro });
  comprueba('diagnóstico v418: búsqueda desde Kotlin (pintados, por JS, atrasados, las que JS no puede pintar) y cobro rápido (cobros, avisos, errores)',
    /Búsqueda desde Kotlin: 12 toques repintados sin esperar a JS · 2 por JS \(último: Hoy no está abierta\)/.test(t7) && /5 contratos de JS atrasados sin pintar/.test(t7) &&
    /1 búsqueda que JS no puede pintar/.test(t7) && /1 vez se tomó el estado de JS/.test(t7) &&
    /Cobro rápido desde Kotlin: 3 cobros · 1 por JS \(último: sin cartera nativa\)/.test(t7) && /1 «Ya liquidó todos sus pagos\.»/.test(t7) &&
    /⚠️ 1 «Error al guardar»: Firebase: Permission denied/.test(t7), t7);
  const t8 = pinta({ ...base, identicas: 9, compuerta: '' }, { activo: true, directas: 1, porJs: 0, ultimoMotivo: '', msArmado: 5,
    navegacion: { ...nav, activo: false }, cobro: { ...cobro, activo: false } });
  const t9 = pinta({ ...base, identicas: 9, compuerta: '' }, { activo: true, directas: 1, porJs: 0, ultimoMotivo: '', msArmado: 5, navegacion: { ...nav, desfases: 1, ultimoDesfase: 'Kotlin esperaba X y JS tiene Y' } });
  comprueba('diagnóstico v418: interruptores apagados lo dicen; un desfase sale con su detalle; un APK sin los bloques no pinta nada de más',
    /Búsqueda desde Kotlin: apagada \(HoyNavegacion\.NAVEGAR_DIRECTO\)/.test(t8) && /Cobro rápido desde Kotlin: apagado \(CobroNativo\.COBRO_NATIVO\)/.test(t8) &&
    /⚠️ 1 desfase de estado con JS: Kotlin esperaba X y JS tiene Y/.test(t9) && !/Búsqueda desde Kotlin|Cobro rápido/.test(t5), [t8, t9].join(' ¦ '));
}

// 6b · la compuerta, transcrita de EspejoHoy.kt, contra la secuencia real
//      de un día: arranque, repintados, un cobro, otro día, una diferencia.
{
  const e = { ACTIVO: true, identicas: 0, difieren: 0, ultimoComparable: false, ultimoIdentico: false };
  const k_compuerta = () => !e.ACTIVO ? 'apagado' : e.difieren > 0 ? 'diferencia' : e.identicas === 0 ? 'sin confirmar'
    : !e.ultimoComparable ? 'otro día' : !e.ultimoIdentico ? 'por confirmar' : null;
  // v418: comparable = llegó el estado de JS (o, sin él, el día de hoy sin búsqueda).
  const llega = (conEstado, deHoy) => { e.ultimoComparable = conEstado || deHoy; };
  const igual = () => { e.ultimoIdentico = true; e.identicas++; };
  const primeraDif = () => { e.ultimoIdentico = false; };
  const confirmada = () => { e.ultimoIdentico = false; e.difieren++; };
  const pasos = [];
  pasos.push(['al arrancar, cerrada', k_compuerta() === 'sin confirmar']);
  llega(true, true); igual();
  pasos.push(['primer repintado idéntico: se abre', k_compuerta() === null]);
  llega(true, false); igual();
  pasos.push(['v418: el gestor busca, JS manda su estado y se compara: sigue abierta', k_compuerta() === null]);
  llega(false, false);
  pasos.push(['sin el estado de JS (interruptor apagado) y con búsqueda: se cierra', k_compuerta() === 'otro día']);
  llega(true, true); igual();
  pasos.push(['vuelve a hoy e iguala: se abre', k_compuerta() === null]);
  llega(true, true); primeraDif();
  pasos.push(['tras un cobro, diferencia sin confirmar: cerrada', k_compuerta() === 'por confirmar']);
  igual();
  pasos.push(['a los 3 s se igualó (pasajera): abierta', k_compuerta() === null]);
  confirmada();
  pasos.push(['un desfase de estado (desfaseDeEstado): cerrada', k_compuerta() === 'diferencia']);
  llega(true, true); igual();
  pasos.push(['…y sigue cerrada aunque después iguale (hasta reiniciar)', k_compuerta() === 'diferencia']);
  const malos = pasos.filter(p => !p[1]).map(p => p[0]);
  comprueba('compuerta: ' + pasos.length + ' pasos de un día, cada uno como debe', malos.length === 0, malos.join(' | '));
  const kt = leerKt('hoy/java/mx/controla/convau/EspejoHoy.kt');
  const orden = ['!ACTIVO ->', 'difieren > 0 ->', 'identicas == 0 ->', '!ultimoComparable ->', '!ultimoIdentico ->', 'else -> null'].map(x => kt.indexOf(x));
  comprueba('compuerta: las condiciones del Kotlin están en ese mismo orden, y «comparable» es tener el estado de JS o ser el día de hoy',
    orden.every((x, i) => x > 0 && (i === 0 || x > orden[i - 1])) && /ultimoComparable = estado != null \|\| comparable/.test(kt), JSON.stringify(orden));
}

// 7 · las piezas del teléfono están conectadas (lectura del Kotlin)
const enOrden = (txt, trozos) => { let desde = 0; for (const x of trozos) { const i = txt.indexOf(x, desde); if (i < 0) return false; desde = i + x.length; } return true; };
{
  const plugin = leerKt('hoy/java/mx/controla/convau/HoySheetPlugin.kt');
  const puente = leerKt('firebase/java/mx/controla/convau/FirebaseNativeBridge.kt');
  const espejo = leerKt('hoy/java/mx/controla/convau/EspejoHoy.kt');
  comprueba('HoySheetPlugin compara en mostrarHoy Y en actualizarHoy',
    (plugin.match(/compararEnEspejo\(call, cabeceraJson\)/g) || []).length === 2);
  comprueba('…y le pasa espejoComparable, el mismo nombre que manda JS',
    /call\.getBoolean\("espejoComparable", false\)/.test(plugin) && /espejoComparable: esDiaDeHoy && !hoyBusqueda/.test(html));
  comprueba('FirebaseNativeBridge llena la cartera de Hoy en cada lectura y la suelta al cambiar de gestor',
    /clientesHoy = lista/.test(puente) && /clientesHoy = null/.test(puente) && /"espejoHoy", EspejoHoy\.resumen\(\)/.test(puente));
  comprueba('EspejoHoy confirma a los 3 s antes de contar y descarta lo viejo',
    /ESPERA_CONFIRMAR_S = 3L/.test(espejo) && /if \(gen != generacion\.get\(\)\) return/.test(espejo));
  const textoDiag = recortar('function _ajFbEspejoHoyTexto()') + recortar('function _ajFbHoyDirectoTexto()');
  comprueba('los nombres del resumen de Kotlin son los que lee el diagnóstico',
    ['identicas', 'difieren', 'pasajeras', 'sinDatos', 'sinComparar', 'errores', 'ultimaDiferencia', 'ultimaDiferenciaMs', 'ultimaIdenticaMs', 'ultimoError', 'msArmado', 'activo', 'compuerta']
      .every(k => espejo.includes('o.put("' + k + '"') && textoDiag.includes('e.' + k)));

  // v413: el atajo de la barra
  const nav = leerKt('shell/java/mx/controla/convau/ShellNav.kt');
  const directo = leerKt('hoy/java/mx/controla/convau/HoyDirecto.kt');
  const menu = nav.slice(nav.indexOf('nav.setOnItemSelectedListener { item ->'));
  const iEmit = menu.indexOf('ShellPlugin.emitirNavegar(destino)');
  const iCierre = menu.indexOf('cerrarCuandoLlegueLaSiguiente(activity, tabPropia)');
  const iAtajo = menu.indexOf('abrirSinEsperar[destino]');
  comprueba('ShellNav: el atajo va DESPUÉS de avisar a JS y de armar el cierre',
    iEmit > 0 && iCierre > iEmit && iAtajo > iCierre, `emitir@${iEmit} cierre@${iCierre} atajo@${iAtajo}`);
  comprueba('HoySheetPlugin registra el atajo solo para la pestaña de Hoy y guarda la lista de ruta',
    /ShellNav\.registrarAbrirSinEsperar\(ShellNav\.TAB_HOY\) \{ act -> HoyDirecto\.intentar\(act\) \}/.test(plugin) &&
    /HoyDirecto\.ultimaRutaJson = call\.getString\("rutaJson"\)/.test(plugin));
  comprueba('HoyDirecto: compuerta primero, candado de doble toque, buzón y salida 5',
    directo.indexOf('EspejoHoy.compuertaCerrada()') > 0 &&
    directo.indexOf('EspejoHoy.compuertaCerrada()') < directo.indexOf('HoyContrato.armar(') &&
    /ShellNav\.puedeLanzar\("HoySheet"\)/.test(directo) && /HoySheet\.datosPendientes = datos/.test(directo) &&
    /ShellNav\.destinoRepintadoEnSitio\(\)/.test(directo));
  comprueba('HoyDirecto: nunca le pasa null a org.json (put(k, null) BORRA la clave)',
    /else -> v \?: JSONObject\.NULL/.test(directo) && /null -> JSONObject\.NULL/.test(directo));
  comprueba('el diagnóstico trae hoyDirecto y sus nombres coinciden',
    /"hoyDirecto", HoyDirecto\.resumen\(\)/.test(puente) &&
    ['activo', 'directas', 'porJs', 'ultimoMotivo', 'msArmado'].every(k => directo.includes('o.put("' + k + '"') && textoDiag.includes('d.' + k)));
}

// ════════════════════════════════════════════════════════════════════
// v418 · HOY EN CUALQUIER ESTADO
// ════════════════════════════════════════════════════════════════════

// 8 · las piezas de fecha y el trim, contra V8
{
  // _calFromKey: partes que desbordan, que no son número, años de 0 a 99, de más y de menos.
  // (Sin el día exacto del borde, ±8.64e15 ms: ahí V8 depende de la zona horaria.)
  const partesY = ['2026', '2025', '26', '0', '99', '100', '1900', '0026', ' 2026 ', '2026.7', '0x7EA', '-0', '', 'abc', '1e3', '275761', '-271822'];
  const partesM = ['01', '1', '12', '13', '0', '00', '-1', '25', '2.9', ' 7 ', '', 'x', '0b11', 'Infinity', '1e1'];
  const partesD = ['01', '29', '30', '31', '32', '0', '-40', '70', '400', '9.9', ' 5', '', '0o17', 'NaN'];
  let n = 0, malos = 0, ej = '', validas = 0;
  const probar = key => {
    n++;
    const d = JS.ctx.__calFromKey(key);
    const js = isNaN(d.getTime()) ? null : JS.ctx.__calKey(d);
    const f = k_fechaDeCalFromKey(key);
    const k = f ? k_clave(f) : null;
    if (js) validas++;
    if (js !== k) { malos++; if (!ej) ej = JSON.stringify(key) + `: V8 ${js} · port ${k}`; }
  };
  for (let i = 0; i < 40000; i++) {
    const partes = [uno(partesY), uno(partesM), uno(partesD)];
    const extra = azar() < 0.1 ? uno([[], ['7'], ['', '']]) : [];
    probar((azar() < 0.05 ? partes.slice(0, entre(0, 2)) : partes.concat(extra)).join('-'));
  }
  for (const k of ['', '-', '--', '2026-09-29', '-5-01-01', '2026--1-1', '2026-09-29T10']) probar(k);
  comprueba(`fechaDeCalFromKey: ${miles(n)} claves iguales a _calFromKey + _calKey de V8 (${miles(validas)} válidas; desbordes, siglo 1900, hex, vacíos)`, malos === 0, ej);
  // sumarDias, diaDeLaSemana, clave y fechaDe contra el Date de V8.
  let malos2 = 0, ej2 = '';
  for (let i = 0; i < 30000; i++) {
    const a = entre(1900, 2100), m = entre(1, 12), dd = entre(1, 28), s = entre(-2000, 2000);
    const f = { anio: a, mes: m, dia: dd };
    const js = JS.ctx.__fecha(a, m - 1, dd + s);
    const k = k_sumarDias(f, s);
    if (JS.ctx.__calKey(js) !== k_clave(k) || js.getDay() !== k_diaDeLaSemana(k) ||
        !k_mismaFecha(k_fechaDeClave(JS.ctx.__calKey(js)), k)) { malos2++; if (!ej2) ej2 = JSON.stringify([f, s, JS.ctx.__calKey(js), k_clave(k)]); }
    const ms = AHORAS[0] + entre(-800, 800) * MS_DIA + entre(0, 1439) * 60000;
    if (JS.ctx.__calKey(JS.ctx.__norm(new REAL_DATE(ms))) !== k_clave(k_fechaDe(ms))) { malos2++; if (!ej2) ej2 = 'fechaDe(' + ms + ')'; }
  }
  const noSeLeen = ['NaN-NaN-NaN', '2026-02-30', '2026-9-29', '2026-13-01', '', ' 2026-09-29', '2026-09-29 '].filter(s => k_fechaDeClave(s) !== null);
  comprueba('sumarDias, diaDeLaSemana, clave, fechaDe y fechaDeClave: 30,000 fechas iguales a las de V8; lo que _calKey no escribe no se lee',
    malos2 === 0 && noSeLeen.length === 0, ej2 || JSON.stringify(noSeLeen));
  // trim de JS (recortarJs) contra String.prototype.trim.
  const alf = ['a', 'Ñ', ' ', '\u00A0', '\u3000', '\uFEFF', '\u001F', '\u001C', '\u0085', '\u180E', '\u200B', '\u2028', '\u2029', '\t', '\n', '\u2000', '\u200A', '\u202F', '\u205F', '\u1680'];
  let malos3 = 0, ej3 = '';
  for (let i = 0; i < 50000; i++) {
    const s = Array.from({ length: entre(0, 8) }, () => uno(alf)).join('');
    if (k_recortarJs(s) !== s.trim()) { malos3++; if (!ej3) ej3 = JSON.stringify(s); }
  }
  comprueba('recortarJs: 50,000 textos iguales al trim de V8 (BOM sí; \\u001F, \\u0085, \\u180E y \\u200B no)', malos3 === 0, ej3);
}

// 9 · el contrato en CUALQUIER estado: otro día, su franja y la búsqueda
const stats = { carteras: 0, comparadas: 0, otroDia: 0, conBusqueda: 0, lanzan: 0, sinCoincidencias: 0, franjasConSeleccion: 0, fechaDistinta: 0,
  busquedaNoTexto: 0, vacioOtroDia: 0, huecoDelDia: 0 };
function corridaEstados(nCarteras, st) {
  let malos = 0, primera = '';
  for (let i = 0; i < nCarteras; i++) {
    const ahora = uno(AHORAS) + entre(-3, 3) * MS_DIA + entre(-600, 600) * 60000;
    const db = cartera(ahora, uno([0, 1, 5, 12, 40, 90]), uno([0, 0, 0.1, 0.3]));
    const e = estadoAlAzar(ahora);
    let pj = null, lanzoJs = false, nat = null, lanzoK = false;
    try { pj = contratoJs(db, ahora, e); } catch (err) { lanzoJs = true; }
    try { nat = k_armarEn(k_lista(db), ahora, e); } catch (err) { if (err.jsLanza) lanzoK = true; else throw err; }
    if (st) st.carteras++;
    if (lanzoJs !== lanzoK) { malos++; if (!primera) primera = `JS ${lanzoJs ? 'lanza' : 'no lanza'} y el port ${lanzoK ? 'lanza' : 'no lanza'} con «${e.busqueda}»`; continue; }
    // v421: la búsqueda ya no hace lanzar a JS (ni al port): que lancen los dos también es un fallo.
    if (lanzoJs) { if (st) st.lanzan++; malos++; if (!primera) primera = `JS y el port lanzan con «${e.busqueda}»`; continue; }
    const js = arbolDeJs(pj, true);
    const ej = k_leerEstado(pj.estadoJson);
    let dif = k_primeraDiferencia(js, nat);
    if (!dif && !(k_mismoEstado(ej.estado, e) && ej.n === null)) dif = 'estadoJson ' + pj.estadoJson + ' no es el estado puesto';
    if (st) {
      st.comparadas++;
      if (!k_mismaFecha(e.dia, k_fechaDe(ahora))) st.otroDia++;
      if (e.busqueda) st.conBusqueda++;
      if (js.vacio && js.vacio.titulo === 'Sin coincidencias') st.sinCoincidencias++;
      if (js.franja.some(x => x.esSeleccionado)) st.franjasConSeleccion++;
      if (k_diaDeLaSemana(e.dia) !== new REAL_DATE(ahora).getDay()) st.fechaDistinta++;   // otro nombre de día (v421: con SU fecha)
      if (e.busqueda && Object.values(db).some(c => (c.nombre != null && typeof c.nombre !== 'string') || (c.numCliente != null && typeof c.numCliente !== 'string'))) st.busquedaNoTexto++;
      if (js.vacio && js.vacio.titulo.startsWith('Nada programado para el ')) st.vacioOtroDia++;
      if (Object.values(db).some(c => Array.isArray(c.historialPagos) && c.historialPagos.length !== Object.keys(c.historialPagos).length &&
        DIAS_SEMANA[c.diaPago] === k_diaDeLaSemana(e.dia))) st.huecoDelDia++;
    }
    if (dif) { malos++; if (!primera) primera = dif + ` (día ${k_clave(e.dia)}, franja ${k_clave(e.franja)}, «${e.busqueda}»)`; }
  }
  return { malos, primera };
}
{
  const t0 = Date.now();
  const { malos, primera } = corridaEstados(2500, stats);
  comprueba(`contrato en cualquier estado: ${miles(stats.carteras)} carteras al azar, ${miles(stats.comparadas)} idénticas a JS con su franja y su estadoJson · ` +
    `v421: JS lanzó en ${stats.lanzan} (tienen que ser 0) · ${((Date.now() - t0) / 1000).toFixed(1)} s`, malos === 0 && stats.lanzan === 0, primera);
  comprueba(`…y se ejercita todo: ${stats.otroDia} en otro día (${stats.fechaDistinta} con otro nombre de día), ${stats.conBusqueda} con búsqueda, ` +
    `${stats.sinCoincidencias} sin coincidencias, ${stats.franjasConSeleccion} franjas con el día elegido · v421: ${stats.busquedaNoTexto} búsquedas con un nombre o numCliente que no es texto, ` +
    `${stats.vacioOtroDia} vacíos de otro día, ${stats.huecoDelDia} con un hueco en el historial de un cliente de ese día`,
    stats.otroDia > 800 && stats.conBusqueda > 800 && stats.sinCoincidencias > 50 && stats.franjasConSeleccion > 800 && stats.fechaDistinta > 300 &&
    stats.busquedaNoTexto > 300 && stats.vacioOtroDia > 50 && stats.huecoDelDia > 100);
}

// 9b · v421: HOY CAMBIA DE DÍA A MEDIANOCHE, contra el _hoyAlCambiarDeDia REAL
/**
 * El estado se pone a una hora (t1) y la vista se vuelve a armar a otra
 * (t2: el mismo día, horas después, al día siguiente o días después), por
 * los dos caminos por los que JS lo aplica: al repintar (_hoyContratoNativo)
 * y al entrar a un toque (_hoyAnotarN, antes del toque). Kotlin (transcrito)
 * hace alCambiarDeDia antes de todo, como HoyNavegacion.estadoParaPintar.
 */
function corridaDias(n, st) {
  let malos = 0, primera = '', movidos = 0, quietos = 0, porToque = 0;
  const mal = t => { malos++; if (!primera) primera = t; };
  for (let i = 0; i < n; i++) {
    const t1 = uno(AHORAS) + entre(-3, 3) * MS_DIA + entre(-600, 600) * 60000;
    const db = cartera(t1, uno([0, 1, 5, 12, 40]), 0.1);
    const hoy1 = k_fechaDe(t1);
    const r = azar();
    const e = r < 0.6 ? { dia: hoy1, franja: hoy1, busqueda: azar() < 0.3 ? uno(BUSQUEDAS) : '' }
      : r < 0.8 ? { dia: hoy1, franja: k_sumarDias(hoy1, -entre(1, 10)), busqueda: '' }
      : { dia: k_sumarDias(hoy1, uno([-5, -1, 1, 2, 6])), franja: hoy1, busqueda: '' };
    const t2 = t1 + uno([0, entre(1, 90) * 60000, MS_DIA, entre(1, 3) * MS_DIA + entre(-300, 300) * 60000, (24 * 60 - 1) * 60000]);
    const hoy2 = k_fechaDe(t2);
    const esperado = k_alCambiarDeDia(e, hoy1, hoy2);
    const cambio = !k_mismaFecha(hoy1, hoy2);
    // (a) al repintar
    RELOJ.ahora = t1;
    const x = nuevoJs();
    x.ctx.__db(db); x.ctx.__estado(k_clave(e.dia), k_clave(e.franja), e.busqueda);
    RELOJ.ahora = t2;
    const pj = x.ctx.__contrato();
    const ej = k_leerEstado(pj.estadoJson).estado;
    if (!k_mismoEstado(ej, esperado)) { mal(`al repintar: JS ${pj.estadoJson} · port ${JSON.stringify(esperado)} (de ${k_clave(hoy1)} a ${k_clave(hoy2)})`); continue; }
    if (cambio && k_mismaFecha(e.dia, hoy1) && !k_mismaFecha(ej.dia, hoy2)) { mal('JS se quedó en el día de antes: ' + pj.estadoJson); continue; }
    const dif = k_primeraDiferencia(arbolDeJs(pj, true), k_armarEn(k_lista(db), t2, ej));
    if (dif) { mal('al repintar: ' + dif); continue; }
    if (cambio && k_mismaFecha(e.dia, hoy1)) movidos++; else quietos++;
    // (b) al entrar a un toque (buscar): el cambio de día va ANTES del toque, en los dos lados
    RELOJ.ahora = t1;
    const y = nuevoJs();
    y.ctx.__db(db); y.ctx.__abrir(); y.ctx.__estado(k_clave(e.dia), k_clave(e.franja), e.busqueda);
    RELOJ.ahora = t2;
    const texto = uno(TEXTOS_DIA);
    y.e.oyentes.get('buscarHoy')({ texto, n: 1 });
    y.ctx._actualizarHoyNativa();
    const pt = y.e.pagos[y.e.pagos.length - 1];
    const et = k_leerEstado(pt.estadoJson);
    const esperadoT = k_alBuscar(k_alCambiarDeDia(e, hoy1, hoy2), texto);
    if (et.n !== 1 || !k_mismoEstado(et.estado, esperadoT)) { mal(`al buscar «${texto}»: JS ${pt.estadoJson} · port ${JSON.stringify(esperadoT)}`); continue; }
    porToque++;
  }
  RELOJ.ahora = AHORAS[0];
  if (st) Object.assign(st, { movidos, quietos, porToque });
  return { malos, primera };
}

// 10 · cada toque: la regla de Kotlin contra el oyente REAL, con el `n` de vuelta
const TEXTOS = ['a', 'An', '  ÑANDÚ ', '\uFEFFKenia\u00A0', '\u001Fana', 'ana\u0085', 'İ', 'ΣΑΣ', 'LUIS  PÉREZ', '', ' ', '834', '01-01-0', 'zz', 'María\u3000'];
function toqueAlAzar(e0) {
  const r = azar();
  if (r < 0.45) { const texto = uno(TEXTOS); return ['buscarHoy', { texto }, e => k_alBuscar(e, texto)]; }
  if (r < 0.62) {
    const fechaKey = azar() < 0.5 ? k_clave(k_sumarDias(e0.franja, entre(0, 13))) : uno(['2026-13-40', '2026-02-30', '', 'x-1-1', '99-12-31', '2026-10-02', '2026-1-5']);
    return ['hoyDia', { fechaKey }, e => k_alElegirDia(e, fechaKey)];
  }
  if (r < 0.8) { const dias = uno([7, -7, 14, -14, 1, -3]); return ['hoySemana', { dias }, e => k_alMoverSemana(e, dias)]; }
  if (r < 0.9) return ['hoyVolverHoy', {}, e => k_alVolverAHoy(e, RELOJ.ahora)];
  return ['hoyCerrada', {}, e => k_alCerrar(e)];
}
function corridaToques(nSecuencias, st) {
  let malos = 0, primera = '', pasos = 0, invalidas = 0, lanzan = 0, porEvento = {};
  for (let i = 0; i < nSecuencias; i++) {
    const ahora = uno(AHORAS) + entre(-2, 2) * MS_DIA;
    const db = cartera(ahora, uno([3, 12, 40]), uno([0, 0.1]));
    const { ctx, e } = nuevoJs();
    RELOJ.ahora = ahora; ctx.__db(db); ctx.__abrir();
    let k = k_leerEstado(e.pagos[0].estadoJson).estado;
    let n = 0;
    for (let s = 0; s < entre(3, 12); s++) {
      const base = k || k_estadoDeHoy(ahora);
      const [ev, datos, cambio] = toqueAlAzar(base);
      n++;
      porEvento[ev] = (porEvento[ev] || 0) + 1;
      try { e.oyentes.get(ev)({ ...datos, n }); } catch { /* la búsqueda que lanza: se ve abajo */ }
      k = k ? cambio(k) : null;
      pasos++;
      let pj = null, lanzoJs = false;
      try { ctx._actualizarHoyNativa(); pj = e.pagos[e.pagos.length - 1]; } catch { lanzoJs = true; }
      if (lanzoJs) {
        // v421: la búsqueda ya no hace lanzar a JS; si lanza, es un fallo.
        lanzan++;
        malos++; if (!primera) primera = `${ev} ${JSON.stringify(datos)}: JS lanzó`;
        continue;
      }
      const ej = k_leerEstado(pj.estadoJson);
      if (ej.n !== n) { malos++; if (!primera) primera = `${ev}: JS devolvió n=${ej.n} y el toque era ${n}`; continue; }
      if (k === null || ej.estado === null) {
        invalidas++;
        if ((k === null) !== (ej.estado === null)) { malos++; if (!primera) primera = `${ev} ${JSON.stringify(datos)}: port ${k === null ? 'inválido' : 'válido'} · JS ${pj.estadoJson}`; }
        break;   // JS quedó con una fecha que Kotlin no sabe leer: ahí Kotlin deja todo a JS.
      }
      if (!k_mismoEstado(k, ej.estado)) { malos++; if (!primera) primera = `${ev} ${JSON.stringify(datos)}: port ${JSON.stringify(k)} · JS ${pj.estadoJson}`; continue; }
      const dif = k_primeraDiferencia(arbolDeJs(pj, true), k_armarEn(k_lista(db), ahora, ej.estado));
      if (dif) { malos++; if (!primera) primera = `${ev}: ${dif}`; }
    }
  }
  if (st) Object.assign(st, { pasos, invalidas, lanzan, porEvento });
  return { malos, primera };
}
const statsToques = {};
{
  const { malos, primera } = corridaToques(600, statsToques);
  const pe = statsToques.porEvento;
  comprueba(`toques: ${miles(statsToques.pasos)} contra los oyentes reales (buscar ${pe.buscarHoy}, día ${pe.hoyDia}, semana ${pe.hoySemana}, hoy ${pe.hoyVolverHoy}, cerrar ${pe.hoyCerrada}) · ` +
    `mismo estado, mismo n y mismo contrato · v421: JS lanzó en ${statsToques.lanzan} (tienen que ser 0) · ${statsToques.invalidas} fechas inválidas que los dos ven`,
    malos === 0 && statsToques.pasos > 3000 && statsToques.invalidas > 20 && statsToques.lanzan === 0, primera);
}

// 11 · SeguimientoDeEstado paseado contra los oyentes reales, con JS atrasado
/**
 * Un gestor tecleando: los toques de Kotlin van a JS por una cola con
 * retrasos al azar y los contratos de JS vuelven por otra. Lo que queda en
 * pantalla lo decide la transcripción de SeguimientoDeEstado; al final,
 * con las colas vacías, la pantalla TIENE que ser el contrato de JS y el
 * estado de Kotlin el de JS, sin desfases. `recarga`: a media corrida JS
 * se recarga (cambio de gestor) y pierde su estado y su `n`.
 */
function paseo(recarga, reglaMala) {
  const ahora = uno(AHORAS);
  const db = cartera(ahora, uno([12, 40]), 0);
  const lista = k_lista(db);
  let js = nuevoJs();
  RELOJ.ahora = ahora; js.ctx.__db(db);
  const seg = new K_Seguimiento(4000);
  let t = 0, pantalla = null;
  const aJs = [], deJs = [];
  let desfases = 0, pintadosKotlin = 0, atrasados = 0;
  // Las dos colas son FIFO, como los eventos de Capacitor y las llamadas a
  // un plugin: un retraso al azar, pero nunca antes que el anterior.
  let finAJs = 0, finDeJs = 0;
  const aJsEn = x => { finAJs = Math.max(finAJs, x); return finAJs; };
  const deJsEn = x => { finDeJs = Math.max(finDeJs, x); return finDeJs; };
  const recibir = p => {
    const ej = k_leerEstado(p.estadoJson);
    const r = seg.llegaDeJs(ej.estado, ej.n, ej.sesion, t);
    if (r.desfase) desfases++;
    if (r.pintar) pantalla = arbolDeJs(p, true); else atrasados++;
  };
  js.ctx.__abrir();
  deJs.push({ cuando: deJsEn(t + entre(10, 300)), p: js.e.pagos[js.e.pagos.length - 1] });
  const avanzar = hasta => {
    for (;;) {
      const cola = [...aJs.map(x => ['aJs', x]), ...deJs.map(x => ['deJs', x])].filter(([, x]) => x.cuando <= hasta).sort((a, b) => a[1].cuando - b[1].cuando);
      if (!cola.length) break;
      const [q, x] = cola[0];
      t = Math.max(t, x.cuando);
      if (q === 'aJs') {
        aJs.splice(aJs.indexOf(x), 1);
        const antes = js.e.pagos.length;
        try { js.e.oyentes.get(x.ev)(x.datos); } catch { /* lanza */ }
        for (const p of js.e.pagos.slice(antes)) deJs.push({ cuando: deJsEn(t + entre(5, 900)), p });
      } else { deJs.splice(deJs.indexOf(x), 1); recibir(x.p); }
    }
    t = Math.max(t, hasta);
  };
  let nToques = entre(8, 30);
  for (let i = 0; i < nToques; i++) {
    // Casi siempre tecleando seguido; a veces una pausa en la que JS alcanza.
    avanzar(t + (azar() < 0.2 ? entre(1500, 3000) : entre(0, 400)));
    if (recarga && i === Math.floor(nToques / 2)) {
      // JS vuelve a empezar (otra sesión): hoy, sin búsqueda, sin n. Lo que
      // iba en camino a la página vieja se pierde; Kotlin sigue tocando.
      js = nuevoJs(); js.ctx.__db(db); js.ctx.__abrir();
      aJs.length = 0;
      for (const p of js.e.pagos) deJs.push({ cuando: deJsEn(t + entre(5, 3000)), p });
    }
    const actual = seg.actual();
    const r = azar();
    // ('hoyCerrada' no: cierra la pantalla. Lo cubre la sección 10.)
    const [ev, datos, cambio] = r < 0.8 ? (() => { const texto = uno(['a', 'An', 'ana ', 'k', 'Ke', 'ken', 'L', 'lu', '', ' Ñ', 'z']); return ['buscarHoy', { texto }, e => k_alBuscar(e, texto)]; })()
      : r < 0.9 ? ['hoySemana', { dias: 7 }, e => k_alMoverSemana(e, 7)] : ['hoyVolverHoy', {}, e => k_alVolverAHoy(e, RELOJ.ahora)];
    let nuevo = actual ? cambio(actual) : null;
    if (reglaMala && nuevo && ev === 'buscarHoy') nuevo = { ...nuevo, busqueda: datos.texto };   // sin recortar ni bajar a minúsculas
    const pinta = nuevo != null;
    const n = seg.tocar(nuevo, t, pinta);
    aJs.push({ cuando: aJsEn(t + entre(20, 700)), ev, datos: { ...datos, n } });
    if (pinta) { try { pantalla = k_armarEn(lista, ahora, nuevo); pintadosKotlin++; } catch (err) { if (!err.jsLanza) throw err; seg.noPinto(); } }
  }
  avanzar(t + 60000);
  // Lo que JS tiene al final, pedido aparte: con las colas vacías, lo que
  // quedó en pantalla YA tiene que ser esto (sin volver a recibirlo).
  let final = null;
  try { js.ctx._actualizarHoyNativa(); final = js.e.pagos[js.e.pagos.length - 1]; } catch { /* lanza */ }
  const ok = final ? (k_primeraDiferencia(arbolDeJs(final, true), pantalla) === null && k_mismoEstado(seg.actual(), k_leerEstado(final.estadoJson).estado)) : true;
  return { ok, desfases, pintadosKotlin, atrasados, adoptados: seg.adoptados };
}
{
  let malos = 0, desf = 0, pintados = 0, atras = 0, adopt = 0, n = 0;
  for (let i = 0; i < 300; i++) {
    const r = paseo(i % 5 === 0, false);
    n++;
    if (!r.ok) malos++;
    desf += r.desfases; pintados += r.pintadosKotlin; atras += r.atrasados; adopt += r.adoptados;
  }
  comprueba(`seguimiento: ${n} paseos con JS atrasado (y 1 de cada 5 recargado): la pantalla termina igual a JS y sin desfases · ` +
    `${miles(pintados)} toques pintados por Kotlin, ${miles(atras)} contratos atrasados de JS sin pintar, ${adopt} veces se tomó el estado de JS (recargas)`,
    malos === 0 && desf === 0 && pintados > 2000 && atras > 100 && adopt > 20, `${malos} paseos mal · ${desf} desfases`);
  let vistos = 0;
  for (let i = 0; i < 60; i++) if (paseo(false, true).desfases > 0) vistos++;
  comprueba(`prueba negativa: con una regla de búsqueda portada mal, ${vistos} de 60 paseos dan desfase (el espejo cerraría la compuerta)`, vistos > 30);
}

// 11b · v421: el cambio de día (corridaDias, arriba). Va después de las
// secciones 9 a 11 para no moverles la semilla del azar.
const TEXTOS_DIA = ['a', 'An', '  ÑANDÚ ', '', '01-01', 'zz'];
{
  const st = {};
  const { malos, primera } = corridaDias(400, st);
  comprueba(`v421 · cambio de día: ${st.movidos + st.quietos} vistas vueltas a armar a otra hora — ${st.movidos} pasaron al nuevo hoy, ${st.quietos} se quedaron ` +
    `(mismo día o día elegido a propósito); ${st.porToque} por un toque de búsqueda (el cambio va antes): mismo estado y mismo contrato que JS`,
    malos === 0 && st.movidos > 100 && st.quietos > 100 && st.porToque > 300, primera);
}

// 12 · PRUEBAS NEGATIVAS: cada descompostura, las carteras al azar la ven
{
  const casos = [['fechaCompletaDeHoy', 'la fecha de la cabecera de HOY aunque se mire otro día (la de la v420)', () => corridaEstados(300, null).malos],
    ['busquedaLanza', 'la búsqueda de la v420, que lanza con un numCliente numérico o un nombre que no es texto', () => corridaEstados(300, null).malos],
    ['tituloSiempreHoy', 'el título vacío «Nada programado para hoy» en cualquier día (la v420)', () => corridaEstados(300, null).malos],
    ['sinCambioDeDia', 'Hoy sin cambiar de día a medianoche (la v420)', () => corridaDias(100, null).malos],
    ['seleccionEsHoy', 'la franja marcando hoy en vez del día elegido', () => corridaEstados(300, null).malos],
    ['calFromKeySinSiglo', '_calFromKey sin el siglo 1900 de los años 0–99', () => corridaToques(150, null).malos],
    ['trimKotlin', 'el trim de Kotlin en vez del de JS', () => corridaToques(150, null).malos]];
  for (const [clave, que, correr] of casos) {
    MUT[clave] = true;
    const malos = correr();
    MUT[clave] = false;
    comprueba(`prueba negativa: con ${que}, ${malos} casos difieren`, malos > 0);
  }
}

// 13 · el caso fijo de HoyNavegacionTest, y que el archivo del repo sea el generado
{
  const kt = kotlinDeLaPrueba();
  const enRepo = existsSync(RUTA_TEST) ? readFileSync(RUTA_TEST, 'utf8') : '';
  let linea1 = -1;
  if (kt !== enRepo) { const a = kt.split('\n'), b = enRepo.split('\n'); linea1 = a.findIndex((x, i) => x !== b[i]) + 1; }
  comprueba('HoyNavegacionTest.kt es idéntico a lo que genera --junit-kotlin en esta zona horaria', kt === enRepo,
    enRepo ? 'primera línea distinta: ' + linea1 : 'no existe el archivo');
}

// 14 · el cableado de la v418, en Kotlin y en JS
{
  const hoySheet = leerKt('hoy/java/mx/controla/convau/HoySheet.kt');
  const plugin = leerKt('hoy/java/mx/controla/convau/HoySheetPlugin.kt');
  const navKt = leerKt('hoy/java/mx/controla/convau/HoyNavegacion.kt');
  const directo = leerKt('hoy/java/mx/controla/convau/HoyDirecto.kt');
  const espejo = leerKt('hoy/java/mx/controla/convau/EspejoHoy.kt');
  const segKt = leerKt('nucleo/java/mx/controla/convau/SeguimientoDeEstado.kt');
  comprueba('HoySheet: la búsqueda, la franja, «Hoy» y el cierre pasan por HoyNavegacion; ya no emite buscarHoy ni hoyCerrada directo',
    /HoyNavegacion\.buscar\(txt\)/.test(hoySheet) && /HoyNavegacion\.semana\(dias\)/.test(hoySheet) && /HoyNavegacion\.volverHoy\(\)/.test(hoySheet) &&
    /HoyNavegacion\.dia\(fechaKey\)/.test(hoySheet) && /HoyNavegacion\.cerrada\(\)/.test(hoySheet) &&
    !/emitirEvento\("buscarHoy"/.test(hoySheet) && !/emitirEvento\("hoyCerrada"/.test(hoySheet));
  comprueba('HoyNavegacion: con el interruptor apagado emite igual que antes; con él, el aviso a JS sale una vez, con `n`, ANTES de pintar',
    /if \(!NAVEGAR_DIRECTO\) \{\s*HoySheetPlugin\.emitirEvento\(evento, datos\)\s*return/.test(navKt) &&
    enOrden(navKt.slice(navKt.indexOf('private fun tocar(')), ['seguimiento.tocar(', 'datos.put("n", n)', 'emitido = true', 'HoySheetPlugin.emitirEvento(evento, datos)', 'HoyDirecto.pintarNavegacion(nuevo)', 'if (!emitido)']));
  comprueba('HoyNavegacion usa las reglas de HoyContrato para cada evento, y leer() pide las tres llaves del estadoJson de JS',
    ['"buscarHoy", datos, true) { HoyContrato.alBuscar(', '"hoySemana", datos, true) { HoyContrato.alMoverSemana(', '"hoyVolverHoy", JSObject(), true) { HoyContrato.alVolverAHoy(',
      '"hoyDia", datos, true) { HoyContrato.alElegirDia(', '"hoyCerrada", JSObject(), false) { HoyContrato.alCerrar('].every(x => navKt.includes(x)) &&
    ['o.opt("dia")', 'o.opt("franja")', 'o.opt("busqueda")', 'o.isNull("n")', 'o.opt("s")'].every(x => navKt.includes(x)) &&
    /estadoJson: _hoyEstadoJson\(sel\)/.test(html) && /dia:_calKey\(sel\), franja:_calKey\(calStripStart\), busqueda:hoyBusqueda, n:_hoyNativoN, s:_SESION_JS/.test(html));
  const oyentes = recortar('function _abrirHoyNativaSiCorresponde()');
  comprueba('JS: cada oyente de un toque anota `n` ANTES de hacer nada (también el que sale temprano, hoyDia sin clave)',
    ['buscarHoy', 'hoyDia', 'hoySemana', 'hoyVolverHoy', 'hoyCerrada'].every(ev => new RegExp(`HS\\.addListener\\('${ev}', d=>\\{\\s*_hoyAnotarN\\(d\\);`).test(oyentes)));
  comprueba('HoySheetPlugin: lee el estado, se lo pasa al espejo con la franja, y solo deja de pintar lo que HoyNavegacion dice que viene atrasado',
    /val deJs = HoyNavegacion\.leer\(call\.getString\("estadoJson"\)\)/.test(plugin) && /deJs\.estado,/.test(plugin) && /call\.getString\("franjaJson"\) \?: "\[\]"\s*\)/.test(plugin) &&
    /return HoyNavegacion\.alLlegarDeJs\(deJs\)/.test(plugin) && (plugin.match(/if \(pintar\) HoySheet\.actualizarSiEstaAbierta\(/g) || []).length === 2);
  comprueba('EspejoHoy: con estado arma con armarEn y compara la franja; Kotlin que lanza donde JS no es diferencia; un desfase cuenta como diferencia',
    /HoyContrato\.armarEn\(clientes, System\.currentTimeMillis\(\), estado\)/.test(espejo) && /if \(estado != null\) js\["franja"\]/.test(espejo) &&
    /Kotlin lanzaría/.test(espejo) && /fun desfaseDeEstado\(/.test(espejo) && /difieren\+\+/.test(espejo.slice(espejo.indexOf('fun desfaseDeEstado('))));
  comprueba('HoyDirecto: abre, repinta y pinta la búsqueda con el estado de JS; si JS lanzaría, no pinta; la franja ya no va vacía',
    (directo.match(/catch \(_: HoyContrato\.JsLanza\)/g) || []).length >= 3 && /franjaJson = if \(franja == null\) "\[\]" else aJson\(franja\)\.toString\(\)/.test(directo) &&
    /fun motivoParaPintarNavegacion\(\)/.test(directo) && /HoyNavegacion\.noPinto\(true\)/.test(directo) && /"navegacion", HoyNavegacion\.resumen\(\)/.test(directo));
  comprueba('SeguimientoDeEstado: la transcripción tiene las mismas ramas (al día → desfase; atrasado en la ventana → no pinta si Kotlin pintó; fuera → adopta)',
    enOrden(segKt.slice(segKt.indexOf('fun llegaDeJs(')), ['if (deJs == null) return', 'sesionDeJs != sesion', 'if (sesionConocida) adoptados++',
      'estado = if (n == esperado) deJs else null', 'prediccion = false',
      'if (n == esperado)', 'prediccion && previo != null && previo != deJs', 'if (ahoraMs - ultimoToqueMs < ventanaMs)', 'val pintar = !kotlinPintoElUltimo', 'estado = deJs', 'esperado = n', 'adoptados++']) &&
    /const val VENTANA_MS = 4000L/.test(segKt));
  // v421 · el cambio de día, cableado en los dos lados.
  const contratoJsTxt = recortar('function _hoyContratoNativo()'), anotarTxt = recortar('function _hoyAnotarN(d)');
  const paraPintar = navKt.slice(navKt.indexOf('fun estadoParaPintar()'), navKt.indexOf('private fun alCambiarDeDia('));
  comprueba('v421 · cambio de día: JS lo aplica al armar Hoy (lo primero) y al entrar a cada toque (en _hoyAnotarN, antes de anotar n); ' +
    'Kotlin, en estadoParaPintar antes de devolver el estado (sin toque: ajustar), recuerda el día de cada contrato de JS, y HoySheet pide datos al volver si lo pintado es de otro día',
    /^function _hoyContratoNativo\(\)\{[\s\S]*?\n  _hoyAlCambiarDeDia\(\);[^\n]*\n  const ahora=new Date\(\);/.test(contratoJsTxt) &&
    enOrden(anotarTxt, ['_hoyAlCambiarDeDia();', '_hoyNativoN = d.n']) && /let _hoyUltimoHoy = _calNormalizar\(new Date\(\)\);/.test(html) &&
    enOrden(paraPintar, ['seguimiento.tocar(HoyContrato.estadoDeHoy(ahora)', 'alCambiarDeDia(ahora)', 'return seguimiento.actual()']) &&
    /seguimiento\.ajustar \{ HoyContrato\.alCambiarDeDia\(it, antes, hoy\) \}/.test(navKt) &&
    /if \(deJs\.estado != null\) ultimoHoy = HoyContrato\.fechaDe\(System\.currentTimeMillis\(\)\)/.test(navKt) &&
    /override fun onResume\(\)[\s\S]*?pintadoEl != HoyContrato\.fechaDe\(System\.currentTimeMillis\(\)\)[\s\S]*?pedirDatos\(\)/.test(hoySheet) &&
    /hoyAlPintar = HoyContrato\.fechaDe\(System\.currentTimeMillis\(\)\)/.test(hoySheet) &&
    /@Synchronized fun ajustar\(cambio: \(E\) -> E\)/.test(segKt));
  const nomNav = ['activo', 'pintados', 'porJs', 'ultimoMotivo', 'atrasados', 'lanzan', 'adoptados', 'desfases', 'ultimoDesfase'];
  const nomCobro = ['activo', 'nativos', 'porJs', 'ultimoMotivo', 'avisos', 'errores', 'ultimoError'];
  const cobroKt = leerKt('hoy/java/mx/controla/convau/CobroNativo.kt');
  const txtNav = recortar('function _ajFbHoyNavegacionTexto(n)'), txtCobro = recortar('function _ajFbCobroNativoTexto(c)');
  comprueba('Permisos: los nombres de los resúmenes de HoyNavegacion y CobroNativo son los que leen sus textos',
    nomNav.every(k => navKt.includes('o.put("' + k + '"') && txtNav.includes('n.' + k)) && nomCobro.every(k => cobroKt.includes('o.put("' + k + '"') && txtCobro.includes('c.' + k)));
}

process.stdout.write(JSON.stringify({ hechos, fallos }));
process.exit(0);
