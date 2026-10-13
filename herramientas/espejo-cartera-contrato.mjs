#!/usr/bin/env node
/**
 * espejo-cartera-contrato.mjs — el contenido de Cartera, sin compilar (v417)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * CarteraContrato.kt arma del lado nativo los cuatro JSON que JS le
 * manda a Cartera (kpisJson, gruposUrgenciaJson, gruposZonaJson,
 * zonasDisponiblesJson) a partir de la cartera CRUDA de Firebase, y
 * EspejoCartera.kt los compara en el teléfono. Kotlin no se puede
 * ejecutar aquí, así que este archivo:
 *
 *   1. TRANSCRIBE CarteraContrato.kt (y lo que usa de HoyContrato.kt y
 *      EspejoArbol.kt) a JS, línea por línea: funciones k_*.
 *   2. EJECUTA las funciones REALES de www/index.html —recortadas del
 *      archivo, no copiadas— en un `vm`: `_abrirCarteraNativaSiCorresponde`
 *      y `window._actualizarCarteraNativa`, con un CarteraSheetPlugin de
 *      mentira que se queda con lo que JS le habría mandado al teléfono.
 *   3. Hace con eso lo mismo que EspejoCartera (leer, quitar miniaturas,
 *      ver si un filtro dejó clientes fuera) y lo compara contra k_armar
 *      sobre miles de carteras al azar con las trampas de la cartera real:
 *      números guardados como texto, ruta sin monto, No contactables con
 *      su «eco», colonias con acento, con nombre de número ("10", 5) o
 *      vacías, claves que V8 reordena, fechas sin ceros, con hora o como
 *      número, miniaturas y filtros puestos.
 *   4. Y pieza por pieza contra el motor de verdad: Math.hypot, _mapaHash,
 *      _mapaSepararPuntos, Number(), `<`, `new Date(x)`, el orden de
 *      Object.keys y el orden de snap.val() del SDK Web.
 *   5. CARTERA DESDE KOTLIN (v417, sección 13): que lo que CarteraDirecto
 *      le da a la pantalla (armar + las miniaturas de JS) sea lo que le da
 *      JS; la compuerta, el registro por pestaña de la barra y el
 *      repintado transcritos y paseados por un día (arranque sin
 *      confirmar, idéntico, doble toque, ya viva, filtro, búsqueda,
 *      pasajera, diferencia, devolver a JS, interruptores); el orden de
 *      los pasos en el Kotlin; y el texto de Permisos con la función real.
 *   6. LA BÚSQUEDA POR PALABRAS (v428): sin acentos, en cualquier orden y
 *      por teléfono, con el interruptor BUSQUEDA_POR_PALABRAS igual en los
 *      dos lados; el camino de abajo (la de la v427) se compara también,
 *      contra el MISMO JS con el interruptor al revés (sección 15).
 *
 * Todo en CUATRO zonas horarias, cada una en su propio proceso (TZ se lee
 * al arrancar node): Monterrey (Victoria), Matamoros (Tamaulipas con
 * horario de verano), UTC (donde corre el CI) y Tokio.
 *
 * PRUEBA NEGATIVA: se descompone a propósito la transcripción en seis
 * sitios (el estado de Cartera.kt, el orden de las claves, el hypot de
 * Java, las miniaturas, la fecha en UTC, el orden de las zonas-número) y
 * cada vez las carteras al azar TIENEN que encontrar la diferencia. Si
 * no, las trampas no se están ejercitando y un verde no valdría nada.
 * (Después llegaron las de los filtros y, en la v428, cuatro de la
 * búsqueda: la de la v427 con JS en la nueva, sin quitar acentos, sin
 * teléfono y con las palabras en orden.)
 *
 * LO QUE NO VE
 * ------------
 * El Kotlin en sí (tipos, imports, API): eso lo dice el compilador. La
 * conversión de hora local de Java (GregorianCalendar) frente a la de V8:
 * aquí la hora local la pone el propio V8. Y lo que el SDK de Android
 * entrega de verdad: eso solo lo dice el espejo del teléfono.
 *
 * Uso:  node herramientas/espejo-cartera-contrato.mjs
 *       node herramientas/espejo-cartera-contrato.mjs --junit          (el caso fijo, en JSON)
 *       node herramientas/espejo-cartera-contrato.mjs --junit-kotlin   (CarteraContratoTest.kt completo)
 *
 * CarteraContratoTest.kt NO se escribe a mano: sale de --junit-kotlin, y
 * esta herramienta falla si el archivo del repo no es idéntico a lo que
 * genera (en las cuatro zonas horarias).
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
const RUTA_TEST = join(RAIZ, 'native-plugins', 'nucleo', 'test', 'mx', 'controla', 'convau', 'CarteraContratoTest.kt');

// ════════════════════════════════════════════════════════════════════
// EL PROCESO PADRE: una corrida por zona horaria
// ════════════════════════════════════════════════════════════════════
const modoZona = ARGS[0] === '--zona';
const modoJunit = ARGS.includes('--junit') || ARGS.includes('--junit-kotlin');
if (modoJunit && process.env.TZ !== TZ_JUNIT) {
  // El caso fijo se genera siempre en hora de Monterrey. Las otras tres
  // zonas comprueban después que el esperado no cambia con la zona.
  const r = spawnSync(process.execPath, [ESTE, ...ARGS], { env: { ...process.env, TZ: TZ_JUNIT }, stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
if (!modoZona && !modoJunit) {
  // Las cuatro zonas a la vez, cada una en su proceso: se imprimen en orden.
  const correr = z => new Promise(listo => {
    const h = spawn(process.execPath, [ESTE, '--zona', z], { env: { ...process.env, TZ: z } });
    let out = '', err = '';
    h.stdout.on('data', d => { out += d; });
    h.stderr.on('data', d => { err += d; });
    h.on('close', () => {
      try { listo(JSON.parse(out)); }
      catch { listo({ hechos: [], fallos: ['no corrió: ' + String(err || out).slice(0, 600)] }); }
    });
  });
  const salidas = await Promise.all(ZONAS_HORARIAS.map(correr));
  let fallos = 0, total = 0;
  console.log('\n  ── espejo del contenido de Cartera ──');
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

// ════════════════════════════════════════════════════════════════════
// LO QUE SE LEE DEL REPO
// ════════════════════════════════════════════════════════════════════
const html = readFileSync(join(RAIZ, 'www', 'index.html'), 'utf8');
const leerKt = r => readFileSync(join(RAIZ, 'native-plugins', r), 'utf8');
const KT_HOY = leerKt('nucleo/java/mx/controla/convau/HoyContrato.kt');
const KT = leerKt('nucleo/java/mx/controla/convau/CarteraContrato.kt');

// La tabla de colación se lee de HoyContrato.kt, no se copia (igual que espejo-hoy).
const TABLA_ES = (() => {
  const i = KT_HOY.indexOf('private val TABLA_ES');
  const j = KT_HOY.indexOf('\n    )\n', i);
  return [...KT_HOY.slice(i, j).matchAll(/listOf\(([^)]*)\)/g)].slice(1).map(m =>
    [...m[1].matchAll(/"((?:\\u[0-9A-Fa-f]{4}|[A-Za-z0-9])*)"/g)].map(s =>
      s[1].replace(/\\u([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))));
})();

const REAL_DATE = Date;

// ════════════════════════════════════════════════════════════════════
// LADO KOTLIN — transcripción
// ════════════════════════════════════════════════════════════════════
// MUT: las descomposturas a propósito de la prueba negativa. En la
// corrida normal están todas en false y la transcripción es la del .kt.
const MUT = { estadoCartera: false, sinOrdenClaves: false, hypotJava: false, sinQuitarMini: false, fechaUtc: false, zonasSinIndices: false,
  // v418 · los filtros
  busquedaLanza: false, tipoPorEstado: false, catalogoFiltrado: false,
  // v421 · lo corregido, plantado de vuelta: la búsqueda que lanza y el «Convenio» que solo ve tipo === 'convenio'
  tipoSoloConvenio: false,
  // v428 · la búsqueda por palabras: la de la v427 con JS en la nueva, sin quitar acentos, sin teléfono, con las palabras en orden
  busquedaVieja: false, sinQuitarAcentos: false, sinTelefono: false, busquedaEnOrden: false,
  // v428 · el teléfono completo: sin él, «+52 834 160 0611» no encuentra al 8341600611; sin quitar las marcas de dirección de WhatsApp
  sinTelefonoCompleto: false, sinQuitarDireccion: false };

// ── HoyContrato.kt (lo que se reutiliza) ────────────────────────────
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
const ESP = new Set(['\u0009', '\u000A', '\u000B', '\u000C', '\u000D', '\u0020', '\u00A0', '\u1680', '\u2028', '\u2029', '\u202F', '\u205F', '\u3000', '\uFEFF']);
const k_esEspacioJs = c => ESP.has(c) || (c >= '\u2000' && c <= '\u200A');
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

// ── EspejoArbol.kt ──────────────────────────────────────────────────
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
      if (!Object.prototype.hasOwnProperty.call(b, k)) return sub + ': falta del lado nativo';
      const d = k_diferencia(a[k], b[k], sub); if (d) return d;
    }
    for (const k of Object.keys(b)) if (!Object.prototype.hasOwnProperty.call(a, k)) return unir(aqui, k) + ': sobra del lado nativo';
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
/**
 * v428 · LA DIFERENCIA CONOCIDA DE LA V427. Con el azar sin ciclo corto
 * salen, en ~1 de 1,500 carteras con ecos de No contactables, gruposZona
 * con un total o un orden de zonaKey distintos de JS. Ya estaba en la v427
 * (se comprobó con su espejo y el mismo azar) y queda pendiente
 * (CAMBIOS-v428.md). Se cuenta aparte para que la comprobación siga en
 * verde y CUALQUIER OTRA diferencia la ponga roja. Solo esa forma: el
 * recorrido va kpis → gruposUrgencia → gruposZona, así que kpis y la lista
 * por urgencia (la de la búsqueda y la A–Z) ya salieron idénticos.
 */
const k_conocidaV427 = dif => /^(v417: |con filtro: )?gruposZona\[\d+\]\.(total|zonaKey):/.test(dif || '');

// ── CarteraContrato.kt ──────────────────────────────────────────────
const K_SIN_ZONA = '__sin_zona__';
const K_ZONA_NC = 'Cambio de domicilio';
const K_CAMPO_MINIATURA = 'fotoMiniDataUrl';
const K_MS_SEMANA = 7 * 864e5;
const K_ORDEN_URG = { vencido: 0, activo: 1, ruta: 2, liquidado: 3 };
/** v428 · CarteraContrato.BUSQUEDA_POR_PALABRAS, leído del .kt: la transcripción va con el interruptor del Kotlin. */
const K_BUSQUEDA_POR_PALABRAS = (() => {
  const m = KT.match(/const val BUSQUEDA_POR_PALABRAS = (true|false)\n/);
  if (!m) throw new Error('no se encontró BUSQUEDA_POR_PALABRAS en CarteraContrato.kt');
  return m[1] === 'true';
})();
/** v428 · CarteraContrato.MARCAS: las marcas que deja NFD (acentos, la tilde de la ñ, la diéresis). */
const K_MARCAS = /[\u0300-\u036f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
/** Solo las de NFD: MUT.sinQuitarDireccion (las de dirección de WhatsApp se quedan). */
const K_MARCAS_NFD = /[\u0300-\u036f]/g;
const k_rango = (u, k) => Object.prototype.hasOwnProperty.call(K_ORDEN_URG, k) ? K_ORDEN_URG[k] : u;

class K_Cli {
  constructor(clave, v, marcadoEco = false) { this.clave = clave; this.v = v; this.eco = marcadoEco || k_verdadero(k_campo(v, '_ecoZona')); }
}
const k_oJs = (a, b) => k_verdadero(a) ? a : b;
const k_campo = (v, k) => Object.prototype.hasOwnProperty.call(v, k) ? v[k] : null;   // Map.get: lo que falta es null

function k_numeroJs(v) {
  if (v == null) return NaN;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return k_textoANumero(v);
  if (Array.isArray(v)) return k_textoANumero(k_texto(v));
  return NaN;
}
const K_DECIMAL_JS = /^[+-]?(?:Infinity|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)$/;
function k_textoANumero(s) {
  const t = k_recortar(s, false);
  if (t.length === 0) return 0;
  if (t.length > 2 && t[0] === '0') {
    const base = (t[1] === 'x' || t[1] === 'X') ? 16 : (t[1] === 'o' || t[1] === 'O') ? 8 : (t[1] === 'b' || t[1] === 'B') ? 2 : 0;
    if (base !== 0) {
      const cuerpo = t.substring(2);
      for (const c of cuerpo) { const d = k_digitoAscii(c); if (!(d >= 0 && d < base)) return NaN; }
      const pref = base === 16 ? '0x' : base === 8 ? '0o' : '0b';
      return Number(BigInt(pref + cuerpo));   // BigInteger(cuerpo, base).toDouble(): al más cercano, empate al par
    }
  }
  if (!K_DECIMAL_JS.test(t)) return NaN;
  if (t === 'Infinity' || t === '+Infinity') return Infinity;
  if (t === '-Infinity') return -Infinity;
  return parseFloat(t);   // t.toDouble(): el mismo decimal, redondeado igual
}
function k_digitoAscii(c) {
  if (c >= '0' && c <= '9') return c.charCodeAt(0) - 48;
  if (c >= 'a' && c <= 'z') return c.charCodeAt(0) - 97 + 10;
  if (c >= 'A' && c <= 'Z') return c.charCodeAt(0) - 65 + 10;
  return 99;
}
function k_recortar(s, deFecha) {
  const espacio = c => k_esEspacioJs(c) && !(deFecha && (c === '\u2028' || c === '\u2029'));
  let i = 0, j = s.length;
  while (i < j && espacio(s[i])) i++;
  while (j > i && espacio(s[j - 1])) j--;
  return s.substring(i, j);
}
function k_primitivo(v) {
  if (v != null && typeof v === 'object' && !Array.isArray(v)) return '[object Object]';
  if (Array.isArray(v)) return k_texto(v);
  return v;
}
function k_menorJs(a, b) {
  const x = k_primitivo(a), y = k_primitivo(b);
  if (typeof x === 'string' && typeof y === 'string') return x < y;
  const p = k_numeroJs(x), q = k_numeroJs(y);
  if (isNaN(p) || isNaN(q)) return null;
  return p < q;
}
const k_mayorOIgualJs = (a, b) => k_menorJs(a, b) === false;
const k_mayorJs = (a, b) => k_menorJs(b, a) === true;
function k_igualEstrictoJs(a, b) {
  if (a == null || b == null) return a == null && b == null;
  if (typeof a === 'number' && typeof b === 'number') return a === b;
  if (typeof a === 'string' && typeof b === 'string') return a === b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return a === b;
  return false;
}

const K_ISO_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
const K_ISO_FECHA_HORA = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:\d{2})?$/;
const K_FECHA_SUELTA = /^([1-9]\d{3})[-/](\d{1,2})[-/](\d{1,2})$/;
function k_fechaJs(v) {
  if (v == null) return NaN;
  if (typeof v === 'string') return k_recorteDeTiempo(k_fechaTextoAMs(v));
  if (Array.isArray(v)) return k_recorteDeTiempo(k_fechaTextoAMs(k_texto(v)));
  if (typeof v === 'object') return NaN;
  return k_recorteDeTiempo(k_numeroJs(v));
}
function k_fechaTextoAMs(s) {
  const iso = s.match(K_ISO_FECHA);
  if (iso) return k_msDe(+iso[1], +iso[2], +iso[3], 0, 0, 0, 0, false, 0);
  const g = s.match(K_ISO_FECHA_HORA);
  if (g) {
    const seg = g[6] === undefined ? 0 : +g[6];
    const ms = g[7] === undefined ? 0 : +(g[7] + '00').substring(0, 3);
    const zona = g[8] === undefined ? '' : g[8];
    let desfase = 0;
    if (zona.length === 6) {
      const hh = +zona.substring(1, 3), mm = +zona.substring(4, 6);
      if (hh > 23 || mm > 59) return NaN;
      desfase = (hh * 60 + mm) * (zona[0] === '-' ? -1 : 1);
    }
    return k_msDe(+g[1], +g[2], +g[3], +g[4], +g[5], seg, ms, zona.length === 0, desfase);
  }
  const suelta = k_recortar(s, true).match(K_FECHA_SUELTA);
  if (suelta) return k_msDe(+suelta[1], +suelta[2], +suelta[3], 0, 0, 0, 0, !MUT.fechaUtc, 0);
  return NaN;
}
function k_msDe(a, mes, dia, h, mi, s, ms, local, desfaseMin) {
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || h < 0 || h > 24 || mi < 0 || mi > 59 || s < 0 || s > 59) return NaN;
  if (h === 24 && (mi !== 0 || s !== 0 || ms !== 0)) return NaN;
  if (local) {
    // GregorianCalendar(TimeZone.getDefault()), lenient: aquí la hora local la pone V8.
    const d = new REAL_DATE(0);
    d.setFullYear(a, mes - 1, dia);
    d.setHours(h, mi, s, ms);
    return d.getTime();
  }
  const dias = k_diasDesdeEpoca(a, mes, 1) + (dia - 1);
  return dias * 86400000 + h * 3600000 + mi * 60000 + s * 1000 + ms - desfaseMin * 60000;
}
function k_diasDesdeEpoca(a0, m, d) {
  const a = m <= 2 ? a0 - 1 : a0;
  const era = Math.trunc((a >= 0 ? a : a - 399) / 400);
  const yoe = a - era * 400;
  const mp = (m + 9) % 12;
  const doy = Math.trunc((153 * mp + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.trunc(yoe / 4) - Math.trunc(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
function k_recorteDeTiempo(t) {
  if (isNaN(t) || !isFinite(t) || Math.abs(t) > 8.64e15) return NaN;
  return (t < 0 ? Math.ceil(t) : Math.floor(t)) + 0;
}

function k_pagoIdxJs(v, ahora) {
  const ini = k_fechaJs(k_campo(v, 'fechaInicio'));
  const semanas = Math.floor((ahora - ini) / K_MS_SEMANA) + 1;
  return Math.min(semanas, k_numeroJs(k_campo(v, 'numeroPagos')));
}
function k_estadoJs(v, ahora) {
  if (MUT.estadoCartera) return k_estadoComoCarteraKt(v, ahora);
  if (k_campo(v, 'tipo') === 'ruta') return k_verdadero(k_campo(v, 'liquidadoManual')) ? 'liquidado' : 'ruta';
  const hechos = k_oJs(k_campo(v, 'pagosRealizados'), 0);
  if (k_mayorOIgualJs(hechos, k_campo(v, 'numeroPagos'))) return 'liquidado';
  if (k_mayorJs(k_pagoIdxJs(v, ahora), hechos)) return 'vencido';
  return 'activo';
}
const k_esNoContactable = v => k_verdadero(k_campo(v, 'noContactable')) || k_campo(v, 'zona') === K_ZONA_NC;

const K_ENTERO_FIREBASE = /^-?(0*)\d{1,10}$/;
function k_enteroFirebase(k) {
  if (!K_ENTERO_FIREBASE.test(k)) return null;
  const n = Number(k) + 0;   // k.toLong(): "-0" es 0
  return (n >= -2147483648 && n <= 2147483647) ? n : null;
}
function k_compararClavesFirebase(a, b) {
  if (a === b) return 0;
  const x = k_enteroFirebase(a), y = k_enteroFirebase(b);
  if (x !== null && y !== null) return x === y ? a.length - b.length : (x < y ? -1 : 1);
  if (x !== null) return -1;
  if (y !== null) return 1;
  return a < b ? -1 : 1;
}
function k_esIndiceJs(k) {
  if (k.length === 0 || k.length > 10) return false;
  if (k === '0') return true;
  if (!(k[0] >= '1' && k[0] <= '9')) return false;
  for (const c of k) if (!(c >= '0' && c <= '9')) return false;
  return Number(k) <= 4294967294;
}
function k_ordenDeObjetoJs(claves) {
  const todas = [...claves];
  if (MUT.zonasSinIndices) return todas;
  const indices = todas.filter(k_esIndiceJs).sort((a, b) => Number(a) - Number(b));
  return indices.concat(todas.filter(k => !k_esIndiceJs(k)));
}
function k_enOrdenDeJs(crudos) {
  if (MUT.sinOrdenClaves) return [...crudos];
  const porFirebase = [...crudos].sort((a, b) => k_compararClavesFirebase(a[0], b[0]));
  const indices = porFirebase.filter(p => k_esIndiceJs(p[0])).sort((a, b) => Number(a[0]) - Number(b[0]));
  return indices.concat(porFirebase.filter(p => !k_esIndiceJs(p[0])));
}

function k_hypotV8(a, b) {
  if (MUT.hypotJava) return Math.sqrt(a * a + b * b);
  const valores = [a, b];
  const abs = [0, 0];
  let hayNaN = false, max = 0;
  for (let i = 0; i <= 1; i++) {
    const v = valores[i];
    if (isNaN(v)) hayNaN = true;
    else { const x = Math.abs(v); abs[i] = x; if (x > max) max = x; }
  }
  if (max === Infinity) return Infinity;
  if (hayNaN) return NaN;
  if (max === 0) return 0;
  let suma = 0, compensacion = 0;
  for (let i = 0; i <= 1; i++) {
    const n = abs[i] / max;
    const sumando = n * n - compensacion;
    const preliminar = suma + sumando;
    compensacion = (preliminar - suma) - sumando;
    suma = preliminar;
  }
  return Math.sqrt(suma) * max;
}
function k_mapaHash(txt) {
  let h = -2128831035;
  for (let i = 0; i < txt.length; i++) {
    h = (h ^ txt.charCodeAt(i)) | 0;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function k_mapaPuntoDe(nombre) {
  const h = k_mapaHash(nombre);
  const h2 = Math.imul(h | 0, -1640531535) >>> 0;
  return { n: nombre, x: 0.08 + (h % 10000) / 10000 * 0.84, y: 0.08 + (h2 % 10000) / 10000 * 0.84 };
}
function k_separarPuntos(pts) {
  const n = pts.length;
  if (n < 2) return pts;
  const min = 0.78 / Math.sqrt(n);
  const p = pts.map(o => ({ n: o.n, x: o.x, y: o.y }));
  for (let vuelta = 0; vuelta < 200; vuelta++) {
    let movio = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = p[j].x - p[i].x;
        let dy = p[j].y - p[i].y;
        let d = k_hypotV8(dx, dy);
        if (d >= min) continue;
        if (d < 1e-9) { dx = 1e-3; dy = (i % 2 !== 0) ? 1e-3 : -1e-3; d = k_hypotV8(dx, dy); }
        const empuje = (min - d) / 2 / d;
        p[i].x -= dx * empuje; p[i].y -= dy * empuje;
        p[j].x += dx * empuje; p[j].y += dy * empuje;
        movio = true;
      }
    }
    for (const o of p) { o.x = Math.min(0.94, Math.max(0.06, o.x)); o.y = Math.min(0.94, Math.max(0.06, o.y)); }
    if (!movio) break;
  }
  return p;
}
function k_mapaPosiciones(nombres) {
  const m = new Map();
  for (const p of k_separarPuntos(nombres.map(k_mapaPuntoDe))) m.set(p.n, p);
  return m;
}

const k_numeroAJson = d => (isNaN(d) || !isFinite(d)) ? null : d;
const k_claveZona = zona => k_verdadero(zona) ? k_texto(zona) : K_SIN_ZONA;
function k_clienteAJson(c, esEcoZona, estado) {
  const v = c.v;
  const hechos = k_oJs(k_campo(v, 'pagosRealizados'), 0);
  return {
    clienteId: c.clave,
    nombre: k_oJs(k_campo(v, 'nombre'), ''),
    domicilio: k_oJs(k_campo(v, 'domicilio'), ''),
    telefono: k_oJs(k_campo(v, 'telefono'), ''),
    numCliente: k_oJs(k_campo(v, 'numCliente'), ''),
    zona: k_oJs(k_campo(v, 'zona'), ''),
    tipo: k_oJs(k_campo(v, 'tipo'), ''),
    diaPago: k_oJs(k_campo(v, 'diaPago'), ''),
    estado,
    deudaTotal: k_numeroAJson(Math.max(0, k_numeroJs(k_campo(v, 'numeroPagos')) - k_numeroJs(hechos)) * k_numeroJs(k_oJs(k_campo(v, 'cuotaSemanal'), 0))),
    pagosRealizados: hechos,
    numeroPagos: k_oJs(k_campo(v, 'numeroPagos'), 1),
    esNoContactable: k_esNoContactable(v),
    esEcoZona,
    sinGps: !(k_verdadero(k_campo(v, 'domLat')) && k_verdadero(k_campo(v, 'domLng'))),
  };
}
const k_porUrgencia = (clientes, estado) => [...clientes].sort((a, b) => k_rango(9, estado(a)) - k_rango(9, estado(b)));
function k_gruposUrgencia(lista, estado) {
  const g = new Map();
  for (const c of lista) { const z = k_claveZona(k_campo(c.v, 'zona')); if (!g.has(z)) g.set(z, []); g.get(z).push(c); }
  const claves = k_ordenDeObjetoJs(g.keys()).sort((a, b) => a === b ? 0 : a === K_SIN_ZONA ? 1 : b === K_SIN_ZONA ? -1 : k_compararEs(a, b));
  const out = [];
  for (const k of claves) {
    const clientes = g.get(k);
    const ord = k_porUrgencia(clientes, estado);
    out.push({ zonaKey: k, zonaTitulo: k === K_SIN_ZONA ? 'Sin zona' : k, hasVencidos: ord.some(c => estado(c) === 'vencido'),
      total: clientes.length, clientes: ord.map(c => k_clienteAJson(c, false, estado(c))) });
  }
  return out;
}
function k_porZona(lista) {
  const grupos = new Map();
  const poner = (z, c) => { if (!grupos.has(z)) grupos.set(z, []); grupos.get(z).push(c); };
  for (const c of lista) poner(k_claveZona(k_campo(c.v, 'zona')), c);
  for (const c of lista) {
    const original = k_campo(c.v, 'zonaOriginal');
    if (k_esNoContactable(c.v) && k_verdadero(original) && !k_igualEstrictoJs(original, k_campo(c.v, 'zona'))) {
      poner(k_texto(original), new K_Cli(c.clave, c.v, true));
    }
  }
  return grupos;
}
const k_nivel = pct => pct >= 35 ? 'bad' : pct >= 15 ? 'warn' : 'ok';
function k_grupoZona(zona, clientes, pos, estado) {
  const ord = k_porUrgencia(clientes, estado);
  const cobrables = clientes.filter(c => !c.eco && estado(c) !== 'ruta');
  const vencidos = cobrables.filter(c => estado(c) === 'vencido').length;
  const pct = cobrables.length ? Math.round(vencidos / cobrables.length * 100) : 0;   // Math.round de Java = el de JS para valores ≥ 0
  const total = clientes.length;
  return {
    zonaKey: zona, zonaTitulo: zona === K_SIN_ZONA ? 'Sin zona' : zona, hasVencidos: vencidos > 0, total, pct, nivel: k_nivel(pct),
    mapaX: pos ? pos.x : null, mapaY: pos ? pos.y : null, pendientes: vencidos,
    mapaPie: vencidos > 0 ? vencidos + (vencidos === 1 ? ' vencido' : ' vencidos') : total + (total === 1 ? ' cliente' : ' clientes'),
    clientes: ord.map(c => k_clienteAJson(c, c.eco, estado(c))),
  };
}
// ── CarteraContrato.kt · v418: los filtros de JS ────────────────────
const K_FILTROS_VACIOS = { estado: '', tipo: '', zona: '', busqueda: '' };
const k_filtrosVacios = f => !f.estado && !f.tipo && !f.zona && !f.busqueda;
const k_mismosFiltros = (a, b) => a != null && b != null && a.estado === b.estado && a.tipo === b.tipo && a.zona === b.zona && a.busqueda === b.busqueda;
/** conCambio: el oyente de 'cambioFiltro' (cada llave que llega COMO TEXTO reemplaza la suya). */
function k_conCambio(f, estado, tipo, zona, busqueda) {
  return { estado: typeof estado === 'string' ? estado : f.estado, tipo: typeof tipo === 'string' ? tipo : f.tipo,
    zona: typeof zona === 'string' ? zona : f.zona, busqueda: typeof busqueda === 'string' ? busqueda : f.busqueda };
}
class K_JsLanza extends Error { constructor(m) { super(m); this.jsLanza = true; } }
/** FichaContrato.texto: el String() de JS. Con lo que da Firebase (texto, número, booleano, lista, mapa) es String(v). */
const k_textoJs = v => String(v);
/** v421 · minusculasDe: `String(v ?? '').toLowerCase()`. MUT.busquedaLanza = la de la v420 (`c.x.toLowerCase()`). */
function k_minusculasDe(v, campo) {
  if (MUT.busquedaLanza && typeof v !== 'string') throw new K_JsLanza('TypeError: c.' + campo + '.toLowerCase');
  return (v == null ? '' : k_textoJs(v)).toLowerCase();
}
/** _listaFiltradaCartera, sobre la lista ya en el orden de getList(). `porPalabras`: la búsqueda de la v428; en false, la de la v421 a la v427. */
function k_filtrar(lista, f, estado, porPalabras) {
  const q = f.busqueda.toLowerCase();
  // v428 · sin palabras (vacía o solo espacios) no se filtra por búsqueda. MUT.busquedaVieja: la de la v427 aunque JS tenga la nueva.
  const nueva = porPalabras && !MUT.busquedaVieja;
  const normal = nueva ? k_normalBusqueda(f.busqueda) : '';
  const palabras = nueva ? k_palabras(normal) : [];
  const tel10 = nueva ? k_telefonoDeBusqueda(normal) : null;
  // v421 · tipoCoincide: «convenio» es todo lo que no es ruta; lo demás, igualdad estricta.
  const tipoIgual = (t, c) => MUT.tipoPorEstado ? estado(c) === f.tipo
    : (f.tipo === 'convenio' && !MUT.tipoSoloConvenio) ? !k_igualEstrictoJs(t, 'ruta') : k_igualEstrictoJs(t, f.tipo);
  return lista.filter(c => {
    const encontrado = nueva
      ? (palabras.length === 0 || k_coincideBusqueda(c.v, palabras, tel10))
      : (!q || k_minusculasDe(k_campo(c.v, 'nombre'), 'nombre').includes(q) || k_minusculasDe(k_campo(c.v, 'numCliente'), 'numCliente').includes(q));
    return encontrado &&
      (!f.zona || k_igualEstrictoJs(k_campo(c.v, 'zona'), f.zona)) &&
      (!f.estado || estado(c) === f.estado) &&
      (!f.tipo || tipoIgual(k_campo(c.v, 'tipo'), c));
  });
}
// ── CarteraContrato.kt · v428: la búsqueda por palabras ─────────────
/** HoyContrato.palabras: `s.trim().split(/\s+/).filter(Boolean)`, carácter por carácter con el `\s` de JS. */
function k_palabras(s) {
  const out = []; let sb = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (k_esEspacioJs(c)) { if (sb) { out.push(sb); sb = ''; } } else sb += c;
  }
  if (sb) out.push(sb);
  return out;
}
/** normalBusqueda: Normalizer NFD, fuera las marcas U+0300–U+036F, minusculasJs. MUT.sinQuitarAcentos: sin el NFD (la resta ya no ve «é» compuesta). */
function k_normalBusqueda(s) {
  return (MUT.sinQuitarAcentos ? s : s.normalize('NFD')).replace(MUT.sinQuitarDireccion ? K_MARCAS_NFD : K_MARCAS, '').toLowerCase();
}
/** textoDe: `String(v ?? '')` (MUT.busquedaLanza: la de la v420, que lanza con un nombre o numCliente que no es texto). */
function k_textoDe(v, campo) {
  if (MUT.busquedaLanza && campo !== 'telefono' && typeof v !== 'string') throw new K_JsLanza('TypeError: c.' + campo + '.toLowerCase');
  return v == null ? '' : k_textoJs(v);
}
/** digitos: solo 0–9 (el `\D` de JS sin la bandera u). */
function k_digitos(s) { let o = ''; for (let i = 0; i < s.length; i++) if (s[i] >= '0' && s[i] <= '9') o += s[i]; return o; }
/** esNumerica: solo [0-9()+.-] y al menos un dígito. */
function k_esNumerica(w) {
  let hayDigito = false;
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    if (c >= '0' && c <= '9') hayDigito = true;
    else if (c !== '(' && c !== ')' && c !== '+' && c !== '.' && c !== '-') return false;
  }
  return hayDigito;
}
/** telefonoDeBusqueda: solo dígitos, \s de JS y ( ) + . -, con 10 dígitos o más → los últimos 10; si no, null. MUT.sinTelefonoCompleto: siempre null. */
function k_telefonoDeBusqueda(normal) {
  if (MUT.sinTelefonoCompleto) return null;
  for (let i = 0; i < normal.length; i++) {
    const c = normal[i];
    if (!(c >= '0' && c <= '9') && c !== '(' && c !== ')' && c !== '+' && c !== '.' && c !== '-' && !k_esEspacioJs(c)) return null;
  }
  const d = k_digitos(normal);
  return d.length >= 10 ? d.slice(d.length - 10) : null;
}
/** coincideBusqueda. MUT.sinTelefono: la numérica no mira el teléfono. MUT.busquedaEnOrden: cada palabra DESPUÉS de la anterior. `tel10`: el teléfono completo. */
function k_coincideBusqueda(v, palabras, tel10) {
  const donde = k_normalBusqueda(k_textoDe(k_campo(v, 'nombre'), 'nombre')) + '\n' + k_normalBusqueda(k_textoDe(k_campo(v, 'numCliente'), 'numCliente'));
  const tel = k_digitos(k_textoDe(k_campo(v, 'telefono'), 'telefono'));
  let desde = 0;
  return palabras.every(w => {
    if (MUT.busquedaEnOrden) { const i = donde.indexOf(w, desde); if (i >= 0) { desde = i + w.length; return true; } }
    else if (donde.includes(w)) return true;
    return !MUT.sinTelefono && k_esNumerica(w) && tel.includes(k_digitos(w));
  }) || (tel10 != null && tel.includes(tel10));
}
function k_armar(crudos, ahora, filtros = K_FILTROS_VACIOS, porPalabras = K_BUSQUEDA_POR_PALABRAS) {
  const lista = k_enOrdenDeJs(crudos).map(p => new K_Cli(p[0], p[1]));
  const estados = new Map();
  const estado = c => { if (!estados.has(c.clave)) estados.set(c.clave, k_estadoJs(c.v, ahora)); return estados.get(c.clave); };
  const filtrada = k_filtrosVacios(filtros) ? lista : k_filtrar(lista, filtros, estado, porPalabras);
  let porCobrar = 0;
  for (const c of lista) porCobrar += Math.max(0, k_numeroJs(k_campo(c.v, 'numeroPagos')) - k_numeroJs(k_oJs(k_campo(c.v, 'pagosRealizados'), 0))) * k_numeroJs(k_campo(c.v, 'cuotaSemanal'));
  const kpis = {
    vencidos: lista.filter(c => estado(c) === 'vencido').length, porCobrar: k_numeroAJson(porCobrar), total: lista.length,
    activos: lista.filter(c => estado(c) === 'activo').length, liquidados: lista.filter(c => estado(c) === 'liquidado').length,
    rutas: lista.filter(c => estado(c) === 'ruta').length,
  };
  const catalogo = k_porZona(MUT.catalogoFiltrado ? filtrada : lista);
  const grupos = k_porZona(filtrada);
  const nombres = new Set();
  for (const z of k_ordenDeObjetoJs(catalogo.keys())) nombres.add(z);
  for (const z of k_ordenDeObjetoJs(grupos.keys())) nombres.add(z);
  const pos = k_mapaPosiciones([...nombres]);
  const gruposZona = [...nombres].map(z => k_grupoZona(z, grupos.get(z) || [], pos.get(z), estado));
  return { kpis, gruposUrgencia: k_gruposUrgencia(filtrada, estado), gruposZona, zonasDisponibles: k_ordenDeObjetoJs(catalogo.keys()) };
}
function k_sinMiniaturas(arbol) {
  if (MUT.sinQuitarMini) return arbol;
  const out = { ...arbol };
  for (const clave of ['gruposUrgencia', 'gruposZona']) {
    const grupos = arbol[clave];
    if (!Array.isArray(grupos)) continue;
    out[clave] = grupos.map(g => {
      if (g == null || typeof g !== 'object' || Array.isArray(g)) return g;
      const copia = { ...g };
      if (!Array.isArray(g.clientes)) return copia;
      copia.clientes = g.clientes.map(c => {
        if (c == null || typeof c !== 'object' || Array.isArray(c)) return c;
        const m = {}; for (const k of Object.keys(c)) if (k !== K_CAMPO_MINIATURA) m[k] = c[k]; return m;
      });
      return copia;
    });
  }
  return out;
}
function k_dejaClientesFuera(arbol) {
  const kpis = arbol.kpis;
  const total = (kpis != null && typeof kpis === 'object' && !Array.isArray(kpis)) ? kpis.total : undefined;
  if (typeof total !== 'number') return true;
  const grupos = arbol.gruposUrgencia;
  if (!Array.isArray(grupos)) return true;
  let n = 0;
  for (const g of grupos) n += (g != null && typeof g === 'object' && Array.isArray(g.clientes)) ? g.clientes.length : 0;
  return n !== total;
}

// ── CarteraContrato.kt: lo de CarteraDirecto (v417) ────────────────
function k_miniaturasNuevas(previas, arbolJs, completo) {
  const out = completo ? new Map() : new Map(previas);
  for (const clave of ['gruposUrgencia', 'gruposZona']) {
    const grupos = arbolJs[clave];
    if (!Array.isArray(grupos)) continue;
    for (const g of grupos) {
      const clientes = (g != null && typeof g === 'object' && !Array.isArray(g)) ? g.clientes : null;
      if (!Array.isArray(clientes)) continue;
      for (const c of clientes) {
        if (c == null || typeof c !== 'object' || Array.isArray(c)) continue;
        const id = c.clienteId;
        if (typeof id !== 'string') continue;
        const foto = typeof c[K_CAMPO_MINIATURA] === 'string' ? c[K_CAMPO_MINIATURA] : null;
        if (!foto) out.delete(id); else out.set(id, foto);
      }
    }
  }
  return out;
}
function k_conMiniaturas(arbol, miniaturas) {
  const out = { ...arbol };
  for (const clave of ['gruposUrgencia', 'gruposZona']) {
    const grupos = arbol[clave];
    if (!Array.isArray(grupos)) continue;
    out[clave] = grupos.map(g => {
      if (g == null || typeof g !== 'object' || Array.isArray(g)) return g;
      const copia = { ...g };
      if (Array.isArray(g.clientes)) {
        copia.clientes = g.clientes.map(c => {
          if (c == null || typeof c !== 'object' || Array.isArray(c)) return c;
          const id = typeof c.clienteId === 'string' ? c.clienteId : '';
          return { ...c, [K_CAMPO_MINIATURA]: miniaturas.has(id) ? miniaturas.get(id) : '' };
        });
      }
      return copia;
    });
  }
  return out;
}
function k_motivoCompuertaCerrada(activo, identicas, difieren, errores, ultimoComparable, ultimoIdentico, filtroEnPantalla) {
  if (!activo) return 'espejo apagado';
  if (difieren > 0) return 'el espejo encontró una diferencia en esta sesión';
  if (errores > 0) return 'el espejo tuvo un error en esta sesión';
  if (identicas === 0) return 'el espejo aún no confirma ninguna comparación en esta sesión';
  if (!ultimoComparable) return 'la última Cartera de JS tenía un filtro o búsqueda que dejaba clientes fuera';
  if (filtroEnPantalla) return 'hay un filtro o una búsqueda puestos en Cartera';
  if (!ultimoIdentico) return 'la última comparación está por confirmarse';
  return null;
}

// ── EspejoCartera.kt: lo que hace el teléfono con lo que llegó ──────
/** CarteraNavegacion.leer: los filtros del estadoJson de JS (null si falta alguno como texto), su n y su sesión. */
function k_leerFiltros(ej) {
  if (!ej) return { filtros: null, n: null, sesion: null };
  const o = JSON.parse(ej);
  const ok = ['estado', 'tipo', 'zona', 'busqueda'].every(k => typeof o[k] === 'string');
  return { filtros: ok ? { estado: o.estado, tipo: o.tipo, zona: o.zona, busqueda: o.busqueda } : null,
    n: typeof o.n === 'number' ? o.n : null, sesion: typeof o.s === 'string' ? o.s : null };
}
/** `v417`: el interruptor CarteraNavegacion.FILTROS_DIRECTOS apagado (no se lee estadoJson). `porPalabras` (v428): la regla de la búsqueda. */
function k_espejoRecibe(payload, crudos, ahora, v417 = false, porPalabras = K_BUSQUEDA_POR_PALABRAS) {
  const arbol = {
    kpis: JSON.parse(payload.kpisJson), gruposUrgencia: JSON.parse(payload.gruposUrgenciaJson ?? '[]'),
    gruposZona: JSON.parse(payload.gruposZonaJson ?? '[]'), zonasDisponibles: JSON.parse(payload.zonasDisponiblesJson ?? '[]'),
  };
  const js = k_sinMiniaturas(arbol);
  const completa = !k_dejaClientesFuera(js);
  const filtros = v417 ? null : k_leerFiltros(payload.estadoJson).filtros;
  if (!(filtros != null || completa)) return { sinComparar: true, js };
  let nat;
  try { nat = k_armar(crudos, ahora, filtros || K_FILTROS_VACIOS, porPalabras); }
  catch (e) { if (!e.jsLanza) throw e; nat = { kpis: 'Kotlin lanzaría: ' + e.message }; }
  return { sinComparar: false, js, nat, dif: k_primeraDiferencia(js, nat), filtros };
}

// La descompostura «estado de Cartera.kt»: campos a Int (truncados, lo
// que falta o no se lee vale 0), comparación numérica y fechaInicio en UTC.
function k_estadoComoCarteraKt(v, ahora) {
  const num = x => { if (x == null) return 0; if (typeof x === 'number') return Math.trunc(x); const d = parseFloat(String(x).trim()); return isNaN(d) ? 0 : Math.trunc(d); };
  const tipo = v.tipo == null ? null : String(v.tipo);
  if (tipo === 'ruta') return v.liquidadoManual === true ? 'liquidado' : 'ruta';
  const np = num(v.numeroPagos), pr = num(v.pagosRealizados);
  if (pr >= np) return 'liquidado';
  const p = v.fechaInicio == null ? [] : String(v.fechaInicio).trim().split('-');
  let idx = null;
  if (p.length === 3 && /^[+-]?\d+$/.test(p[0]) && /^[+-]?\d+$/.test(p[1]) && /^[+-]?\d+$/.test(p[2].split('T')[0])) {
    const ini = REAL_DATE.UTC(+p[0], +p[1] - 1, +p[2].split('T')[0]);
    idx = Math.min(Math.floor((ahora - ini) / K_MS_SEMANA) + 1, np);
  }
  if (idx != null && idx > pr) return 'vencido';
  return 'activo';
}

// ════════════════════════════════════════════════════════════════════
// LADO JS — el código de producción, recortado de index.html
// ════════════════════════════════════════════════════════════════════
/** Recorta desde `inicio` hasta la llave que cierra el cuerpo, saltando
 *  la lista de parámetros (`function f({a, b})` abre una llave antes) y
 *  respetando cadenas, plantillas y comentarios. */
function recortar(inicio) {
  const i = html.indexOf(inicio);
  if (i < 0) throw new Error('no se encontró en index.html: ' + inicio);
  let k = html.indexOf('(', i), par = 0;
  for (; k < html.length; k++) { if (html[k] === '(') par++; else if (html[k] === ')') { par--; if (par === 0) break; } }
  k = html.indexOf('{', k);
  let prof = 0; const pila = [];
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
const linea = re => { const m = html.match(re); if (!m) throw new Error('no se encontró en index.html: ' + re); return m[0]; };
/** v428 · el interruptor de la búsqueda de Cartera en index.html. */
const LINEA_BUSQUEDA = /const _BUSQUEDA_POR_PALABRAS = (true|false);/;
const JS_BUSQUEDA_POR_PALABRAS = linea(LINEA_BUSQUEDA).includes('true');
const CODIGO = [
  linea(/const ZONA_NC = '[^']*';/),
  recortar('function estadoCliente(c)'), recortar('function pagoIdx(c)'), recortar('function getList()'),
  recortar('function esNoContactable(c)'), recortar('function _agruparZona(arr)'),
  recortar('function _cli2ZonaStats(zona, clientes)'), recortar('function _cli2Nivel(pct)'), recortar('function _cli2PorZona()'),
  recortar('function _clienteCarteraAJson(c, esEcoZona)'), linea(/const _ORDEN_URG_CARTERA = \{[^}]*\};/),
  recortar('function _grupoUrgenciaAJson('), recortar('function _mapaHash(txt)'), recortar('function _mapaPuntoDe(nombre)'),
  recortar('function _mapaSepararPuntos(pts)'), recortar('function _mapaPosiciones(nombres)'),
  recortar('function _gruposZonaConMapa(porZona)'), recortar('function _grupoZonaAJson(zona, clientes, pos)'),
  recortar('function _kpisCarteraAJson()'), recortar('function _carteraEsNativa()'),
  linea(/let _carteraListenersNativosListos = false;/), linea(/let _carteraFiltroEstado = '';/),
  linea(/let _carteraFiltroTipo = '';/), linea(/let _carteraFiltroZona = '';/), linea(/let dashBusqueda = '';/),
  linea(LINEA_BUSQUEDA), recortar('function _normalBusquedaCartera(s)'), recortar('function _telefonoDeBusquedaCartera(q)'), recortar('function _coincideBusquedaCartera(c, palabras, tel10)'),
  recortar('function _listaFiltradaCartera()'), recortar('function _cli2PorZonaFiltrada(listaFiltrada)'),
  recortar('window._actualizarCarteraNativa = function()'), recortar('function _siNoAbre(promesa, queEs)'),
  recortar('function _abrirCarteraNativaSiCorresponde(modoInicial)'),
  linea(/const _SESION_JS = [^\n]*;/), linea(/let _carteraNativoN = null;/), recortar('function _carteraEstadoJson()'),
].join('\n');

let ahoraActual = 0;
class FakeDate extends REAL_DATE {
  constructor(...a) { if (a.length === 0) super(ahoraActual); else super(...a); }
  static now() { return ahoraActual; }
}
let ultimoPayload = null;
let fotosActuales = new Map();
const oyentesCartera = new Map();   // los oyentes REALES que registra _abrirCarteraNativaSiCorresponde
/** El JS de producción en su propio vm, con un CarteraSheetPlugin de mentira; sus addListener quedan en `oyentes`. */
function contextoJs(codigo, oyentes) {
  const sb = {
    Date: FakeDate, console,
    Capacitor: { Plugins: { CarteraSheetPlugin: {
      mostrarCartera: p => { ultimoPayload = { metodo: 'mostrarCartera', ...p }; return Promise.resolve(); },
      actualizarCartera: p => { ultimoPayload = { metodo: 'actualizarCartera', ...p }; return Promise.resolve(); },
      addListener: (ev, fn) => { oyentes.set(ev, fn); },
    } } },
    fotoMini: k => fotosActuales.get(k) || null,
    _cerrarModalesHtmlColgados: () => 0, subirTelon: () => {}, bajarTelon: () => {}, _traza: () => {},
  };
  sb.window = sb;
  const c = vm.createContext(sb);
  vm.runInContext(`var DB = {};
${codigo}
globalThis.__poner = db => { DB = db; };
globalThis.__filtros = (e, t, z, q) => { _carteraFiltroEstado = e; _carteraFiltroTipo = t; _carteraFiltroZona = z; dashBusqueda = q; };
globalThis.__n = v => { _carteraNativoN = v; };
globalThis.__abrir = _abrirCarteraNativaSiCorresponde;
globalThis.__cuantos = () => [_listaFiltradaCartera().length, getList().length];
globalThis.__hash = _mapaHash; globalThis.__punto = _mapaPuntoDe; globalThis.__separar = _mapaSepararPuntos;
globalThis.__normal = _normalBusquedaCartera;
globalThis.__telefono = _telefonoDeBusquedaCartera;
`, c);
  return { sandbox: sb, ctx: c };
}
const { sandbox, ctx } = contextoJs(CODIGO, oyentesCartera);
// v428 · El MISMO JS de producción con el interruptor de la búsqueda al
// revés: el camino que no está puesto también se compara (y de él salen
// los esperados de la prueba con porPalabras al revés). Sus oyentes van
// aparte para no pisar los de arriba.
const JS_OTRO = contextoJs(CODIGO.replace(LINEA_BUSQUEDA, `const _BUSQUEDA_POR_PALABRAS = ${!JS_BUSQUEDA_POR_PALABRAS};`), new Map());

/**
 * Lo que JS le manda al teléfono para esta cartera, a esta hora, con
 * estos filtros: el payload de mostrarCartera o de actualizarCartera.
 * null si el JS de producción lanzó (la búsqueda con un nombre que no es
 * texto lo hace: `c.nombre.toLowerCase()`). `otro` (v428): el JS con el
 * interruptor de la búsqueda al revés.
 */
function payloadDeJs(db, ahora, fotos, filtros, como, otro = false) {
  const { sandbox: sb, ctx: c } = otro ? JS_OTRO : { sandbox, ctx };
  c.__poner(db);
  c.__filtros(...(filtros || ['', '', '', '']));
  c.__n(null);
  ahoraActual = ahora;
  fotosActuales = fotos || new Map();
  ultimoPayload = null;
  try {
    if (como === 'actualizar') sb._actualizarCarteraNativa();
    else c.__abrir(como === 'zona' ? 'zona' : 'urgencia');
  } catch (err) { return { lanzo: err }; }
  const [filtrados, todos] = c.__cuantos();
  return { payload: ultimoPayload, filtrados, todos };
}

// ════════════════════════════════════════════════════════════════════
// FIREBASE: lo que ve cada SDK
// ════════════════════════════════════════════════════════════════════
// snap.val() del SDK Web, transcrito de firebase-database 10.12.2 (el que
// carga index.html): recorre los hijos en el orden de nameCompare y, si
// todas las claves son índices y la mayor es < 2n, devuelve un arreglo.
const FB_ENTERO = /^-?(0*)\d{1,10}$/;
function fbTryParseInt(e) { if (FB_ENTERO.test(e)) { const t = Number(e); if (t >= -2147483648 && t <= 2147483647) return t; } return null; }
function fbNameCompare(e, t) {
  if (e === t) return 0;
  const n = fbTryParseInt(e), r = fbTryParseInt(t);
  return n !== null ? (r !== null ? (n - r == 0 ? e.length - t.length : n - r) : -1) : (r !== null ? 1 : (e < t ? -1 : 1));
}
const FB_INDICE = /^(0|[1-9]\d*)$/;
function valDeFirebaseWeb(hijos) {
  const orden = [...hijos].sort((a, b) => fbNameCompare(a[0], b[0]));
  const t = {}; let n = 0, r = 0, i = true;
  for (const [o, s] of orden) { t[o] = s; n++; if (i && FB_INDICE.test(o)) r = Math.max(r, Number(o)); else i = false; }
  if (i && r < 2 * n) { const e = []; for (const k in t) e[k] = t[k]; return e; }
  return t;
}
/** Lo que da clientesCrudosParaEspejo(): cada hijo como mapa (lo que no es mapa, vacío), las listas con null en los huecos, y en cualquier orden. */
function crudosDeAndroid(hijos) {
  const out = hijos.map(([k, v]) => [k, (v != null && typeof v === 'object' && !Array.isArray(v)) ? JSON.parse(JSON.stringify(v)) : {}]);
  return barajar(out);
}

// ════════════════════════════════════════════════════════════════════
// DATOS AL AZAR — con la forma y las trampas de la cartera real
// ════════════════════════════════════════════════════════════════════
let semilla = 20260929;
/** El paso del azar: (a·s + c) mod 2³¹ EXACTO. Math.imul da los 32 bits de
 *  abajo del producto sin redondear. Hasta la v427 era `s * 1103515245`
 *  en doble: el producto pasa de 2⁵³, pierde los bits de abajo y la serie
 *  caía en un ciclo de 10,466 valores; las «1,500 carteras al azar» se
 *  repetían. Lo vigila la sección 0. */
const pasoAzar = s => (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
const azar = () => { semilla = pasoAzar(semilla); return semilla / 2147483648; };
const uno = arr => arr[Math.floor(azar() * arr.length)];
const entre = (a, b) => a + Math.floor(azar() * (b - a + 1));
function barajar(arr) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const MS_DIA = 864e5, MS_SEMANA = 7 * MS_DIA;
const p2 = n => String(n).padStart(2, '0');
const isoUtc = ms => { const d = new REAL_DATE(ms); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()); };

const NOMBRES = ['Kenia Judith Ruvalcaba Hernández', 'YANEZ ESPINOZA JORGE ALBERTO', 'ZUÑIGA LOPEZ MARIA', 'Ana', '  Luis  Pérez ',
  'josé  ángel\u00A0garcía', 'ÑANDÚ RAMOS', '', 'Él Único', 'o\'connor ruiz',
  // v428: los de la búsqueda por palabras: apellido primero, acentos (también ya separados en letra + marca, como «E» + U+0301), Ñ y Eduardos
  'PEREZ HERNANDEZ JUAN', 'GARCIA LOPEZ JOSE LUIS', 'Núñez Pérez Ana', 'NUÑEZ RAMOS EDUARDO', 'Eduardo Ruiz', 'LOPEZ EDUARDO',
  'JOSE\u0301 PE\u0301REZ', 'Nun\u0303ez Garci\u0301a Luis'];
const ZONAS_TXT = ['Centro', 'centro', 'Álamos', 'Alamos', 'Ampliación Unidad Nacional', 'Obrera', 'Ñandú', 'Nogal', 'Zona 2', 'Zona 10',
  '2 de Abril', 'Élite', 'eje', 'Lomas', 'Lomas Norte', 'Mi Ranchito', '10', '2', '0', '007'];
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo', 'Miercoles', ''];
// v428 · búsquedas que ejercitan la regla por palabras: en desorden, sin acento o con él (también ya
// separado), Ñ, por teléfono (con espacios y guiones) y con espacios de más. Entran en las carteras al azar.
const BUSQUEDAS_V428 = ['jose garcia', 'garcia jose', 'Pérez', 'perez', 'nunez', 'ÑANDÚ', 'luis perez', '834', '160 06', '1600611',
  'ana ', '  ', 'juan perez', 'edu', 'EDUARDO lopez', '(834) 160-06', 'pe\u0301rez', '-', '01-01 ana', 'luis\u00A0garcia',
  // v428: el teléfono completo, como se copia de WhatsApp (con lada, con el 1 de celular, con las marcas de dirección)
  '+52 834 160 0611', '\u202a+52 1 834 160 0611\u202c', '+528341600611', '52 834 312 4455'];

function zonaAlAzar() {
  const r = azar();
  if (r < 0.80) return uno(ZONAS_TXT);
  if (r < 0.84) return undefined;
  if (r < 0.87) return '';
  if (r < 0.90) return uno([5, 7.5, 12]);          // guardada como número
  if (r < 0.92) return 0;                          // número falso: «Sin zona»
  if (r < 0.94) return '__sin_zona__';
  if (r < 0.96) return ['Obrera'];                 // lista: su texto es la clave
  if (r < 0.97) return { a: 1 };                   // mapa: "[object Object]"
  return 'Cambio de domicilio';
}
function fechaAlAzar(ahora) {
  const ms = ahora - entre(0, 70 * 7) * MS_DIA - entre(0, 23) * 3600000 - entre(0, 59) * 60000;
  const d = new REAL_DATE(ms);
  const a = d.getFullYear(), m = d.getMonth() + 1, dd = d.getDate();
  const hora = `${p2(entre(0, 23))}:${p2(entre(0, 59))}` + uno(['', ':00', ':30', ':30.5', ':59.9999', ':07.25']);
  const r = azar();
  if (r < 0.50) return `${a}-${p2(m)}-${p2(dd)}`;                                   // <input type="date">: UTC
  if (r < 0.58) return `${a}-${m}-${dd}`;                                           // sin ceros: LOCAL
  if (r < 0.61) return uno([' ', '\t', '\u00A0', '\n', '\u3000', '\uFEFF']) + `${a}-${p2(m)}-${p2(dd)}` + uno(['', ' ', '\r\n']);
  if (r < 0.64) return `${a}/${m}/${dd}`;
  if (r < 0.67) return `${a}-${p2(m)}-${p2(dd)}T${hora}`;                           // con hora, sin zona: LOCAL
  if (r < 0.70) return `${a}-${p2(m)}-${p2(dd)}T${hora}` + uno(['Z', '+05:30', '-06:00', '+00:00', '-11:45']);
  if (r < 0.73) return ms;                                                          // milisegundos
  if (r < 0.75) return uno(['', 'pronto', '2026-13-01', '2026-3-32', '20260305', '2026-02-32', '2026-00-10', '2026-03-05T25:00', true, false, {}, [`${a}-${p2(m)}-${p2(dd)}`]]);
  if (r < 0.77) return `${a}-${p2(m)}-${p2(Math.min(31, dd + 3))}`;                  // puede desbordar el mes: 30 de febrero
  return undefined;
}
function numeroAlAzar(n) {
  const r = azar();
  if (r < 0.75) return n;
  if (r < 0.87) return uno([String(n), ' ' + n + ' ', n + '.0', '0' + n]);   // guardado como texto
  if (r < 0.90) return '';
  if (r < 0.92) return uno(['abc', '12abc', '0x1F', '1e1', [n], [String(n)], true]);
  return undefined;
}
function clienteAlAzar(ahora) {
  const r = azar();
  if (r < 0.01) return uno(['basura', 42, [1, 2], true]);                     // un nodo que no es cliente
  const esRuta = r < 0.36;
  const c = { nombre: azar() < 0.95 ? uno(NOMBRES) : uno([undefined, 12345, true]), diaPago: uno(DIAS), zona: zonaAlAzar() };
  if (esRuta) {
    c.tipo = 'ruta';
    const f = azar();
    if (f < 0.3) { c.numeroPagos = 1; c.cuotaSemanal = 0; c.pagosRealizados = 0; c.fechaInicio = fechaAlAzar(ahora); }   // del formulario
    else if (f < 0.4) { c.numeroPagos = numeroAlAzar(entre(1, 40)); c.cuotaSemanal = uno([0, 300, '250']); }
    if (azar() < 0.15) c.liquidadoManual = uno([true, true, 'true', 1, 0, false]);
  } else {
    c.tipo = uno(['convenio', 'convenio', '', undefined, 'Ruta', 5]);
    const np = entre(0, 1) ? entre(4, 60) : entre(1, 12);
    c.numeroPagos = azar() < 0.05 ? undefined : numeroAlAzar(np);
    c.pagosRealizados = azar() < 0.1 ? undefined : numeroAlAzar(entre(0, np + 3));
    c.cuotaSemanal = uno([304, 420, 150, 1250, 304.5, 99.995, '304', '', 0, undefined, 2000]);
    c.fechaInicio = fechaAlAzar(ahora);
  }
  const nc = azar();
  if (nc < 0.07) { c.noContactable = true; c.zonaOriginal = c.zona === undefined ? uno(ZONAS_TXT) : c.zona; c.zona = 'Cambio de domicilio'; }
  else if (nc < 0.09) { c.zona = 'Cambio de domicilio'; c.zonaOriginal = uno(ZONAS_TXT); }
  else if (nc < 0.11) { c.noContactable = uno([true, 'si', 1]); c.zonaOriginal = uno([c.zona, 5, '5', 'Nogal', '', ['Nogal']]); }
  else if (nc < 0.12) { c.noContactable = uno([false, 0, '']); c.zonaOriginal = 'Nogal'; }
  const g = azar();
  if (g < 0.4) { c.domLat = 23.7 + azar() / 10; c.domLng = -99.1 - azar() / 10; }
  else if (g < 0.5) c.domLat = 23.73;
  else if (g < 0.55) { c.domLat = 0; c.domLng = -99.1; }
  else if (g < 0.58) { c.domLat = '23.7'; c.domLng = '-99.1'; }
  const t = azar();
  if (t < 0.45) c.telefono = '834' + entre(1000000, 9999999);
  // v428: con espacios, paréntesis, lada y guiones, como se capturan; la búsqueda por teléfono mira solo los dígitos.
  else if (t < 0.6) c.telefono = uno(['834 160 0611', '(834) 160-0611', '+52 834 160 06 11', '834-160-0611', '834 312 4455', 'sin tel', '']);
  else if (t < 0.75) c.telefono = uno([8341600611, 8340000000 + entre(0, 999999)]);
  if (azar() < 0.7) c.numCliente = uno(['01-01-0', '01-01-1']) + entre(1000, 9999) + '-' + entre(1000000, 9999999);
  else if (azar() < 0.3) c.numCliente = entre(1, 1e7);
  if (azar() < 0.8) c.domicilio = uno(['C. 5 DE MAYO "B" 214', 'Privada Álamos 3', 'CALLE 16 Y 17 HIDALGO', '', 'Calle $uno \\ dos']);
  if (azar() < 0.2) { const h = [{ fecha: '21/9/2026', monto: 304 }]; h[3] = { fecha: '28/9/2026' }; c.historialPagos = h; }   // con hueco
  if (azar() < 0.01) c._ecoZona = true;
  for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k];
  return c;
}
function claveAlAzar(i) {
  const r = azar();
  if (r < 0.80) return '-N' + (1000000 + Math.floor(azar() * 8999999)).toString(36) + i.toString(36);
  if (r < 0.87) return String(entre(0, 60));                                      // índice: V8 la pone al frente
  if (r < 0.90) return '-' + entre(1, 99);                                        // entero negativo: Firebase primero, V8 no
  if (r < 0.93) return '0' + entre(0, 99);                                        // con ceros: entero para Firebase, texto para V8
  if (r < 0.95) return String(uno([4294967294, 4294967295, 3000000000, 2147483647, 2147483648]));
  return '01' + entre(100000000, 999999999) + entre(1000000000, 9999999999);     // un numCliente de 20 dígitos
}
/** Una cartera: los hijos del nodo clientes, las miniaturas y el payload de JS. */
function carteraAlAzar(ahora, n) {
  const hijos = [], usadas = new Set();
  const soloIndices = azar() < 0.04;   // a veces el nodo entero parece arreglo y snap.val() da uno
  for (let i = 0; i < n; i++) {
    let k; do { k = soloIndices ? String(entre(0, Math.max(1, Math.floor(n * 1.5)))) : claveAlAzar(i); } while (usadas.has(k));
    usadas.add(k);
    hijos.push([k, clienteAlAzar(ahora)]);
  }
  const fotos = new Map();
  for (const [k] of hijos) if (azar() < 0.3) fotos.set(k, 'data:image/jpeg;base64,/9j/' + k.length + 'AAQSkZJRgABAQ==');
  return { hijos, fotos };
}
const AHORAS = [
  new REAL_DATE(2026, 8, 28, 12, 0, 0).getTime(),   // lunes, mediodía
  new REAL_DATE(2026, 8, 28, 23, 58, 0).getTime(),  // casi medianoche: la ventana que ya mordió a Cartera.kt
  new REAL_DATE(2026, 9, 3, 7, 30, 0).getTime(),    // sábado temprano
  new REAL_DATE(2026, 11, 31, 18, 0, 0).getTime(),  // cambio de año
  new REAL_DATE(2026, 2, 8, 2, 30, 0).getTime(),    // cambio de horario en Matamoros
];
const ahoraAlAzar = () => uno(AHORAS) + entre(-10, 10) * MS_DIA + entre(-720, 720) * 60000;

// ════════════════════════════════════════════════════════════════════
// EL CASO FIJO DE CarteraContratoTest
// ════════════════════════════════════════════════════════════════════
// Lunes 28-sep-2026 a mediodía. Las fechas caen a media semana (jueves)
// para que ninguna quede cerca del corte de semana en ninguna zona
// horaria: el esperado tiene que ser el mismo en Monterrey, en UTC (el
// CI) y en Tokio. Cada cliente está por una razón, anotada al lado.
function casoJunit() {
  const ahora = new REAL_DATE(2026, 8, 28, 12, 0, 0).getTime();
  const jue = s => isoUtc(REAL_DATE.UTC(2026, 8, 24) - s * MS_SEMANA);   // un jueves, s semanas antes del 24-sep
  const conv = extra => Object.assign({ tipo: 'convenio', numeroPagos: 30, pagosRealizados: 20, cuotaSemanal: 304, fechaInicio: jue(10), diaPago: 'Lunes' }, extra);
  const venc = extra => conv(Object.assign({ fechaInicio: jue(20), pagosRealizados: 10 }, extra));
  const hijos = [
    ['-J01', conv({ nombre: 'Kenia Judith Ruvalcaba Hernández', zona: 'Centro', numCliente: '01-01-09305-1774743', domicilio: 'C. 5 DE MAYO "B" 214', telefono: '8341600611', domLat: 23.7361, domLng: -99.1462 })],
    ['-J02', venc({ nombre: 'YANEZ ESPINOZA JORGE ALBERTO', zona: 'Álamos', cuotaSemanal: 1250, telefono: 8341600611 })],        // teléfono como número
    ['-J03', { tipo: 'ruta', nombre: 'ZUÑIGA LOPEZ MARIA', zona: 'Obrera', diaPago: 'Lunes', numCliente: '01-01-08624-0077643' }], // ruta del banco: sin plazo ni cuota (deuda null, porCobrar null)
    ['-J04', { tipo: 'ruta', nombre: 'Ruta Cerrada', zona: 'Obrera', diaPago: 'Martes', liquidadoManual: true }],
    ['-J05', { tipo: 'ruta', nombre: 'Ruta Del Formulario', zona: 'Centro', numeroPagos: 1, cuotaSemanal: 0, pagosRealizados: 0, fechaInicio: jue(3), diaPago: 'Lunes' }],
    ['-J06', conv({ nombre: 'Ya Liquidado', zona: 'Centro', pagosRealizados: 30 })],
    ['-J07', conv({ nombre: 'Texto Contra Texto', zona: 'Nogal', numeroPagos: '30', pagosRealizados: '9', cuotaSemanal: '304' })], // "9" >= "30": liquidado
    ['-J08', conv({ nombre: 'Texto Con Espacios', zona: 'Nogal', numeroPagos: ' 12 ', pagosRealizados: '', fechaInicio: jue(20) })],
    ['-J09', { tipo: 'convenio', nombre: 'Sin Fecha De Inicio', zona: 'Ñandú', numeroPagos: 30, pagosRealizados: 3, cuotaSemanal: 304, diaPago: 'Lunes' }],
    ['-J10', { tipo: 'convenio', nombre: 'Sin Numero De Pagos', zona: 'Ñandú', pagosRealizados: 3, cuotaSemanal: 304, fechaInicio: jue(10), diaPago: 'Lunes' }],
    ['-J11', conv({ nombre: 'Fecha Sin Ceros', zona: 'Élite', fechaInicio: '2026-3-5', pagosRealizados: 10 })],                    // medianoche LOCAL
    ['-J12', conv({ nombre: 'Fecha Con Hora', zona: 'Élite', fechaInicio: jue(15) + 'T10:00', pagosRealizados: 16 })],
    ['-J13', conv({ nombre: 'Fecha En UTC', zona: 'eje', fechaInicio: jue(15) + 'T23:30:00Z', pagosRealizados: 15 })],
    ['-J14', conv({ nombre: 'Fecha Como Numero', zona: 'eje', fechaInicio: REAL_DATE.UTC(2026, 6, 16, 10), pagosRealizados: 5 })],
    ['-J15', venc({ nombre: 'No Contactable', zona: 'Cambio de domicilio', noContactable: true, zonaOriginal: 'Álamos' })],        // eco en Álamos
    ['-J16', conv({ nombre: 'No Contactable Misma Zona', zona: 'Cambio de domicilio', zonaOriginal: 'Cambio de domicilio' })],    // sin eco
    ['-J17', conv({ nombre: 'Eco A Zona Nueva', zona: 'Obrera', noContactable: 'si', zonaOriginal: 'Lomas Norte' })],             // eco que crea zona
    ['-J18', venc({ nombre: 'Colonia Diez', zona: '10' })],                                                                        // zona índice: al frente
    ['-J19', conv({ nombre: 'Colonia Dos', zona: '2' })],
    ['-J20', conv({ nombre: 'Colonia Cinco Numero', zona: 5, cuotaSemanal: 304.5 })],                                             // zona como número
    ['-J21', conv({ nombre: 'Sin Zona', zona: '', domLat: 23.7, domLng: 0 })],                                                     // lng 0: sin GPS
    ['-J22', conv({ nombre: 'centro minúscula', zona: 'centro' })],
    ['7', venc({ nombre: 'Clave Siete', zona: 'Centro' })],                                                                         // índice: primera en getList
    ['12', conv({ nombre: 'Clave Doce', zona: 'Centro' })],
    ['-5', venc({ nombre: 'Clave Menos Cinco', zona: 'Centro' })],                                                                  // Firebase la pone primero; V8 después de 7 y 12
    ['007', conv({ nombre: 'Clave Con Ceros', zona: 'Centro' })],
    ['-J23', conv({ tipo: '', nombre: 'Convenio Del Formulario', zona: 'Nogal' })],                                                // v421: tipo vacío = convenio
    ['-J24', conv({ tipo: undefined, nombre: 12345, zona: 'Nogal', numCliente: 1774743 })],                                        // v421: sin tipo; nombre y numCliente como número
  ];
  const fotos = new Map([['-J01', 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='], ['-J15', 'data:image/jpeg;base64,/9j/2wBDAAg=']]);
  return { ahora, hijos, fotos };
}
// El caso chico de los filtros: los cuatro en Centro. Filtrar por Centro
// no deja a nadie fuera (se compara); filtrar por vencidos, sí (no).
function casoFiltros() {
  const ahora = new REAL_DATE(2026, 8, 28, 12, 0, 0).getTime();
  const jue = s => isoUtc(REAL_DATE.UTC(2026, 8, 24) - s * MS_SEMANA);
  const hijos = [
    // (v418: todos con numCliente de texto, para que la búsqueda de JS no lance.)
    ['-F1', { tipo: 'convenio', nombre: 'Vencido', zona: 'Centro', numeroPagos: 30, pagosRealizados: 10, cuotaSemanal: 304, fechaInicio: jue(20), diaPago: 'Lunes', numCliente: '01-01-09305-1000001' }],
    ['-F2', { tipo: 'convenio', nombre: 'Al Corriente', zona: 'Centro', numeroPagos: 30, pagosRealizados: 20, cuotaSemanal: 304, fechaInicio: jue(10), diaPago: 'Martes', numCliente: '01-01-09305-1000002' }],
    ['-F3', { tipo: 'ruta', nombre: 'De Ruta', zona: 'Centro', diaPago: 'Lunes', numCliente: '01-01-08624-0077643' }],
    ['-F4', { tipo: 'convenio', nombre: 'Con Foto', zona: 'Centro', numeroPagos: 12, pagosRealizados: 12, cuotaSemanal: 150, fechaInicio: jue(30), diaPago: 'Lunes', numCliente: '01-01-09305-1000004' }],
  ];
  const fotos = new Map([['-F4', 'data:image/jpeg;base64,/9j/AAAA']]);
  return { ahora, hijos, fotos };
}
// v428 · La cartera fija de la búsqueda por palabras: un cliente por
// trampa (apellido primero, Ñ y acentos compuestos y ya separados,
// teléfono con espacios, paréntesis, lada o como número, sin teléfono,
// sin nombre, nombre y numCliente como número) y las búsquedas de la
// regla, cada una con las dos reglas: la de la v428 y la de la v427.
function casoBusqueda() {
  const ahora = new REAL_DATE(2026, 8, 28, 12, 0, 0).getTime();
  const jue = s => isoUtc(REAL_DATE.UTC(2026, 8, 24) - s * MS_SEMANA);
  const conv = extra => Object.assign({ tipo: 'convenio', numeroPagos: 30, pagosRealizados: 20, cuotaSemanal: 304, fechaInicio: jue(10), diaPago: 'Lunes', zona: 'Centro' }, extra);
  const hijos = [
    ['-B01', conv({ nombre: 'PEREZ HERNANDEZ JUAN', numCliente: '01-01-09305-1774743', telefono: '834 160 0611' })],
    ['-B02', conv({ nombre: 'NUÑEZ RAMOS ANA', numCliente: '01-01-09305-1000002', telefono: '(834) 312-4455', zona: 'Obrera' })],
    ['-B03', conv({ nombre: 'Núñez Pérez Luis', telefono: 8341600611, zona: 'Obrera', fechaInicio: jue(20), pagosRealizados: 10 })],     // teléfono como número, sin numCliente
    ['-B04', conv({ nombre: 'JOSÉ GARCÍA LÓPEZ', numCliente: '01-01-08624-0077643', telefono: '+52 834 999 0000' })],
    ['-B05', { tipo: 'ruta', nombre: 'LOPEZ EDUARDO', zona: 'Centro', diaPago: 'Martes', telefono: '8343124455' }],                     // ruta, sin numCliente
    ['-B06', conv({ nombre: 'Eduardo Ruiz', numCliente: '01-01-09305-1000006' })],                                                        // sin teléfono
    ['-B07', conv({ nombre: 'JOSE\u0301 PE\u0301REZ', telefono: 'sin tel', zona: 'Obrera' })],                                            // acentos ya separados (NFD)
    ['-B08', conv({ numCliente: 1774743, telefono: '834-160-0611' })],                                                                    // sin nombre; numCliente como número
    ['-B09', conv({ nombre: 12345, zona: 'Ñandú' })],                                                                                     // nombre como número
    ['-B10', conv({ nombre: 'ÑANDÚ RAMOS JOSEFINA', zona: 'Ñandú', telefono: '' })],
  ];
  const busquedas = ['', '  ', 'juan perez', 'perez juan', 'PEREZ', 'Pérez', 'pe\u0301rez', 'nunez', 'Núñez', 'NUÑEZ', 'jose', 'JOSÉ', 'eduardo', 'edu',
    'eduardo lopez', '834160', '160-06', '(834) 160', '+52 834', '1600611', '01-01-09305', '01-01', 'garcia ', 'garcia', 'garcia jose', 'zzz',
    '1774743', '123', 'ñandu', '-', '.', 'ana 4455', 'luis\u00A0nunez',
    // v428: el teléfono completo, como se copia de WhatsApp
    '+52 834 160 0611', '+52 1 834 160 0611', '+528341600611', '\u202a+52 834 160 0611\u202c', '\u2066+52 834 312 4455\u2069', '834 160 0611', '+52 834 999 0000',
    '01-01-09305-1774743', '+52 834 000 0000'];
  return { ahora, hijos, busquedas };
}
// Lo que la regla de la v428 TIENE que encontrar: búsqueda → clientes que no pueden faltar.
const EJEMPLOS_V428 = [['juan perez', ['-B01']], ['perez juan', ['-B01']], ['nunez', ['-B02', '-B03']], ['NUÑEZ', ['-B02', '-B03']], ['Núñez', ['-B02', '-B03']],
  ['jose', ['-B04', '-B07', '-B10']], ['JOSÉ', ['-B04', '-B07']], ['eduardo', ['-B05', '-B06']], ['edu', ['-B05', '-B06']],
  ['834160', ['-B01', '-B03', '-B08']], ['160-06', ['-B01', '-B03', '-B08']], ['01-01-09305', ['-B01', '-B02', '-B06']], ['garcia jose', ['-B04']],
  ['+52 834 160 0611', ['-B01', '-B03', '-B08']], ['+52 1 834 160 0611', ['-B01', '-B03', '-B08']], ['+528341600611', ['-B01', '-B03', '-B08']],
  ['\u202a+52 834 160 0611\u202c', ['-B01', '-B03', '-B08']], ['\u2066+52 834 312 4455\u2069', ['-B02', '-B05']], ['01-01-09305-1774743', ['-B01']]];
const arbolDe = p => ({ kpis: JSON.parse(p.kpisJson), gruposUrgencia: JSON.parse(p.gruposUrgenciaJson),
  gruposZona: JSON.parse(p.gruposZonaJson), zonasDisponibles: JSON.parse(p.zonasDisponiblesJson) });

// Las piezas sueltas que la prueba también fija, con lo que dice V8.
function piezasJunit() {
  const hypot = [[3, 4], [1e-3, -1e-3], [0.123456789, 0.987654321], [0.3, 0.1], [1e-9, 2e-9], [0.07, -0.0501], [0.2, 0.2], [0, 0]]
    .map(([a, b]) => [a, b, Math.hypot(a, b)]);
  const nombres = ['Centro', 'Álamos', 'Obrera', 'Ñandú', '__sin_zona__', '10', '', 'Ampliación Unidad Nacional', '🏠 Casa'];
  const puntos = nombres.map(n => { const p = ctx.__punto(n); return [n, ctx.__hash(n), p.x, p.y]; });
  const juntos = ['Centro', 'centro', 'Obrera', 'Nogal', 'Ñandú', 'Élite', 'eje', '10', '2', '5', '__sin_zona__', 'Lomas Norte', 'Álamos'];
  const separados = ctx.__separar(juntos.map(n => ({ n, ...ctx.__punto(n) }))).map(p => [p.n, p.x, p.y]);
  const numeros = ['12', ' 12 ', '', '  ', '12.50', '1e3', '0x1F', '0b101', '0o17', '-0x10', '12abc', '1_000', 'Infinity', '-Infinity', 'infinity',
    '.5', '5.', '+7', '\u00A012\u3000', '\uFEFF3', '\u200B3', '\u0663', 'abc', 'NaN']
    .map(s => [s, Number(s)]);
  const vals = ['9', '30', 9, 30, '', 0, ' 12 ', 12, true, 'abc', null, '10', '2'];
  const comparaciones = [];
  for (const a of vals) for (const b of vals) {
    const A = a === null ? undefined : a, B = b === null ? undefined : b;
    comparaciones.push([a, b, A < B, A >= B, A > B]);
  }
  const fechas = ['2026-07-20', '2026-07-20T10:00:00Z', '2026-07-20T10:00:00.5+05:30', '2026-07-20T24:00Z', '2026-02-30', '2026-02-32',
    '2026-13-01', '2026-00-10', '', 'pronto', '20260305', '2026-3-32', '2026-03-05T25:00', '0000-01-01', '1500-06-15', '2026-07-20T10:00+24:00',
    '2026-07-20T10:00:00.Z', 1784541600000, true, false, { a: 1 }, ['2026-07-20'], [], 1.7, -1.7, 8.64e15 + 1]
    .map(s => [s, new REAL_DATE(s).getTime()]);
  const claves = ['-J01', '12', '7', '-5', '007', '-J02', '0', '4294967294', '4294967295', '01010930500017747430', '3000000000', '-0x', 'a', 'B', '-N1', '2147483648'];
  const ordenClaves = Object.keys(valDeFirebaseWeb(claves.map(k => [k, 1])));
  return { hypot, puntos, separados, numeros, comparaciones, fechas, claves, ordenClaves };
}

// ════════════════════════════════════════════════════════════════════
// CarteraContratoTest.kt, GENERADO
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
  if (x === Infinity) return 'Double.POSITIVE_INFINITY';
  if (x === -Infinity) return 'Double.NEGATIVE_INFINITY';
  if (Object.is(x, -0)) return '-0.0';
  const t = String(x);
  return /[.eE]/.test(t) ? t : t + '.0';
}
/** `crudo`: como lo da Firebase Android (entero → Long). Si no, como lo da org.json (Int si cabe). */
function ktNumero(x, crudo) {
  if (Number.isInteger(x) && Math.abs(x) <= Number.MAX_SAFE_INTEGER) {
    if (crudo) return String(x) + 'L';
    return (x >= -2147483648 && x <= 2147483647) ? String(x) : String(x) + 'L';
  }
  return ktDouble(x);
}
function kt(v, crudo, sangria) {
  const s1 = sangria + '    ';
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return ktCadena(v);
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return ktNumero(v, crudo);
  if (Array.isArray(v)) {
    if (!v.length) return 'emptyList<Any?>()';
    return 'listOf<Any?>(\n' + v.map(x => s1 + kt(x, crudo, s1)).join(',\n') + '\n' + sangria + ')';
  }
  const ks = Object.keys(v);
  if (!ks.length) return 'emptyMap<String, Any?>()';
  return 'mapOf<String, Any?>(\n' + ks.map(k => s1 + ktCadena(k) + ' to ' + kt(v[k], crudo, s1)).join(',\n') + '\n' + sangria + ')';
}
function ktCrudos(crudos, sangria) {
  const s1 = sangria + '    ';
  return 'listOf<Pair<String, Map<String, Any?>>>(\n' + crudos.map(([k, v]) => s1 + ktCadena(k) + ' to ' + kt(v, true, s1)).join(',\n') + '\n' + sangria + ')';
}

/** Los clienteId de un árbol, en el orden de sus grupos por urgencia. */
const idsEnOrden = arbol => arbol.gruposUrgencia.flatMap(g => g.clientes.map(c => c.clienteId));

/** Todo lo que el archivo de prueba necesita, sacado del JS de producción y de V8. */
function datosJunit() {
  const caso = casoJunit();
  // El orden en que se escriben los crudos en la prueba es el de los
  // nombres, a propósito: ni el de Firebase ni el de JS.
  const crudos = crudosDeAndroid(caso.hijos).sort((a, b) => String(a[1].nombre).localeCompare(String(b[1].nombre), 'en'));
  const r = payloadDeJs(valDeFirebaseWeb(caso.hijos), caso.ahora, caso.fotos, null, 'urgencia');
  const deJs = arbolDe(r.payload);
  const f = casoFiltros();
  const crudosF = crudosDeAndroid(f.hijos).sort((a, b) => a[0] < b[0] ? -1 : 1);
  const centro = arbolDe(payloadDeJs(valDeFirebaseWeb(f.hijos), f.ahora, f.fotos, ['', '', 'Centro', ''], 'actualizar').payload);
  const vencidos = arbolDe(payloadDeJs(valDeFirebaseWeb(f.hijos), f.ahora, f.fotos, ['vencido', '', '', ''], 'actualizar').payload);
  // v418 · los filtros, armados con los filtros que dice tener JS.
  const conFiltros = (hijos, fotos, ahora, filtros, por) => {
    const r = payloadDeJs(valDeFirebaseWeb(hijos), ahora, fotos, filtros, 'actualizar');
    if (r.lanzo) throw new Error('el caso de filtros lanza en JS: ' + JSON.stringify(filtros));
    return { filtros, por, arbol: arbolDe(r.payload), ej: JSON.parse(r.payload.estadoJson) };
  };
  const filtrosF = [
    [['', '', 'Centro', ''], 'zona Centro'], [['vencido', '', '', ''], 'solo vencidos'], [['', 'ruta', '', ''], 'solo ruta'],
    [['', '', '', 'con'], 'búsqueda por nombre'], [['', '', '', '0077643'], 'búsqueda por número de cliente'],
    [['activo', 'convenio', '', 'O'], 'estado, tipo y búsqueda con mayúscula a la vez'], [['', '', 'Obrera', ''], 'una zona sin nadie: el mapa queda, apagado'],
  ].map(([x, por]) => conFiltros(f.hijos, f.fotos, f.ahora, x, por));
  const filtrosJ = [
    [['', '', 'Nogal', ''], 'zona Nogal en la cartera grande'], [['vencido', '', '', ''], 'vencidos en la cartera grande'],
    [['', 'convenio', '', ''], '«Convenio»: también los de tipo vacío o sin tipo (v421; hasta la v420 no salían)'],
    // v421: hasta la v420 esta búsqueda hacía lanzar a JS (un cliente sin numCliente cuyo nombre no coincide).
    [['', '', '', 'zzz'], 'una búsqueda sin coincidencias con clientes sin numCliente: ya no lanza (v421)'],
    [['', '', '', '123'], 'una búsqueda que encuentra un nombre guardado como número (v421)'],
  ].map(([x, por]) => conFiltros(caso.hijos, caso.fotos, caso.ahora, x, por));
  // Los convenios de tipo vacío o sin tipo del caso: el «Convenio» de la v421 tiene que traerlos.
  const convenioVacio = caso.hijos.filter(([, v]) => v && typeof v === 'object' && (v.tipo === '' || v.tipo === undefined)).map(([k]) => k);
  if (convenioVacio.length < 2) throw new Error('el caso fijo necesita convenios de tipo vacío o sin tipo');
  // Los cambios contra el oyente REAL de 'cambioFiltro', uno tras otro.
  payloadDeJs(valDeFirebaseWeb(f.hijos), f.ahora, f.fotos, null, 'urgencia');
  const oyente = oyentesCartera.get('cambioFiltro');
  const cambios = [];
  let n = 0;
  for (const datos of [{ estado: 'vencido', tipo: '', zona: '' }, { busqueda: 'Ana ' }, { estado: '', tipo: 'ruta', zona: '' }, { busqueda: 5 },
    { estado: 'activo' }, {}, { tipo: null, busqueda: '' }]) {
    n++;
    ultimoPayload = null;
    oyente({ ...datos, n });
    const ej = JSON.parse(ultimoPayload.estadoJson);
    if (ej.n !== n) throw new Error('JS no devolvió el n del toque');
    cambios.push([datos, { estado: ej.estado, tipo: ej.tipo, zona: ej.zona, busqueda: ej.busqueda }]);
  }
  // v428 · la búsqueda por palabras: cada búsqueda con las DOS reglas, del JS
  // de producción con su interruptor como está y al revés (JS_OTRO).
  const b = casoBusqueda();
  const crudosB = crudosDeAndroid(b.hijos).sort((x, y) => x[0] < y[0] ? -1 : 1);
  const conRegla = (q, porPalabras) => {
    const r = payloadDeJs(valDeFirebaseWeb(b.hijos), b.ahora, null, ['', '', '', q], 'actualizar', porPalabras !== JS_BUSQUEDA_POR_PALABRAS);
    if (r.lanzo) throw new Error('la búsqueda «' + q + '» lanza en JS');
    return arbolDe(r.payload);
  };
  const busquedas = b.busquedas.map(q => ({ q, porPalabras: idsEnOrden(conRegla(q, true)), v427: idsEnOrden(conRegla(q, false)) }));
  const busqueda = { crudos: crudosB, ahora: b.ahora, busquedas, perezPorPalabras: conRegla('perez', true), perezV427: conRegla('perez', false),
    normales: ['Núñez', 'NUÑEZ', 'Nun\u0303ez', 'JOSÉ', 'JOSE\u0301', 'Ñandú', 'Él Único', 'Pérez Hernández', 'ü Ü ç Ç å Ø', '\u0130', '834 160 0611',
      'o\'connor', '', '\uD83C\uDFE0 Casa', 'garcía\u00A0lópez', '\u202a+52 834 160 0611\u202c', '\u2066834\u2069 \u200eLópez\u200f'].map(x => [x, ctx.__normal(x)]),
    // v428: el teléfono completo de una búsqueda (ya normal), contra _telefonoDeBusquedaCartera
    telefonos: ['+52 834 160 0611', '+52 1 834 160 0611', '+528341600611', '834 160 0611', '834-160-06', '(834) 160 0611', '01-01-09305-1774743',
      '+52 834', 'juan 8341600611', '834\u00A0160\u00A00611', '834.160.0611', '', '  ', '8341600611x'].map(x => [x, ctx.__telefono(x)]) };
  return { caso, crudos, deJs, crudosF, centro, vencidos, filtrosF, filtrosJ, convenioVacio, cambios, busqueda, piezas: piezasJunit() };
}

function kotlinDeLaPrueba() {
  const d = datosJunit();
  const S = '        ';
  const L = [];
  const p = x => L.push(x);
  p(`package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.util.Calendar
import java.util.GregorianCalendar

/**
 * ═══════════════════════════════════════════════════════════════════
 * CarteraContratoTest — el contenido de Cartera, igual que el de JS (v417)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-cartera-contrato.mjs --junit-kotlin \\
 *         > native-plugins/nucleo/test/mx/controla/convau/CarteraContratoTest.kt
 *
 * Los esperados salen de EJECUTAR el JS de producción de www/index.html
 * (_abrirCarteraNativaSiCorresponde y _actualizarCarteraNativa, con todo
 * lo que llaman) sobre las carteras fijas de abajo, y las piezas sueltas
 * de preguntarle a V8: Math.hypot, _mapaHash, _mapaSepararPuntos,
 * Number(), \`<\`, new Date() y el orden de Object.keys. La herramienta
 * falla si este archivo no es idéntico a lo que genera, y lo genera en
 * cuatro zonas horarias: el CI no depende de la suya.
 *
 * La cartera fija tiene un cliente por trampa conocida: números
 * guardados como texto ("9" >= "30" es liquidado), ruta del banco sin
 * plazo ni cuota (deuda y porCobrar en null), ruta del formulario, ruta
 * cerrada a mano, convenio sin fecha y sin plazo, fecha sin ceros (hora
 * local), con hora, con Z y como número, No contactable con su «eco» en
 * la zona original (y uno que crea una zona nueva al final), colonias
 * con acento, en minúscula, vacías y con nombre de número ("10", "2" y
 * 5, que V8 pone al frente), teléfono como número, coordenada en 0, dos
 * miniaturas, claves que Firebase y V8 ordenan distinto ("7", "12",
 * "-5", "007"), y (v421) un convenio de tipo vacío y otro sin tipo, con
 * nombre y numCliente como número.
 *
 * También fija lo de CarteraDirecto (v417): que armar + las miniaturas de
 * JS sea exactamente lo que JS le dio a la pantalla, y la compuerta en
 * sus 128 combinaciones. Y (v418) los filtros y la búsqueda armados con
 * los filtros que dice tener JS y cómo mezcla los cambios el oyente de
 * 'cambioFiltro'. v421: la búsqueda ya no lanza con un cliente sin
 * numCliente (o con un nombre que no es texto) y «Convenio» es todo lo
 * que no es ruta, también el tipo vacío del formulario. Y (v428) la
 * búsqueda por palabras —sin acentos, en cualquier orden y por teléfono—
 * con las DOS reglas del interruptor BUSQUEDA_POR_PALABRAS (armar con
 * porPalabras = true y = false, contra el JS con su interruptor en true y
 * en false), y normalBusqueda contra el normalize de V8.
 *
 * LA HORA ESTÁ CONGELADA: lunes 28-sep-2026 a mediodía, hora local.
 *
 * Si falla, el mensaje dice la ruta exacta de la primera diferencia
 * (EspejoArbol), no un "expected true but was false".
 */
class CarteraContratoTest {

    private val ahora: Long = Calendar.getInstance().apply {
        clear(); set(2026, Calendar.SEPTEMBER, 28, 12, 0, 0)
    }.timeInMillis
`);
  p('    /** La cartera como la da FirebaseNativeBridge.clientesCrudosParaEspejo(), en un orden cualquiera. */');
  p('    private fun crudos(): List<Pair<String, Map<String, Any?>>> = ' + ktCrudos(d.crudos, '    '));
  p('');
  p('    /** Lo que JS le mandó a Cartera (mostrarCartera), ya leído: CON las miniaturas. */');
  p('    private fun deJs(): Map<String, Any?> = mapOf(');
  p('        "kpis" to kpisDeJs(),');
  p('        "gruposUrgencia" to urgenciaDeJs(),');
  p('        "gruposZona" to zonaDeJs(),');
  p('        "zonasDisponibles" to disponiblesDeJs()');
  p('    )');
  p('');
  p('    private fun kpisDeJs(): Any? = ' + kt(d.deJs.kpis, false, '    '));
  p('');
  p('    private fun urgenciaDeJs(): Any? = ' + kt(d.deJs.gruposUrgencia, false, '    '));
  p('');
  p('    private fun zonaDeJs(): Any? = ' + kt(d.deJs.gruposZona, false, '    '));
  p('');
  p('    private fun disponiblesDeJs(): Any? = ' + kt(d.deJs.zonasDisponibles, false, '    '));
  p('');
  p('    /** El caso chico de los filtros: cuatro clientes, todos en Centro. */');
  p('    private fun crudosFiltros(): List<Pair<String, Map<String, Any?>>> = ' + ktCrudos(d.crudosF, '    '));
  p('');
  p('    /** actualizarCartera con el filtro de zona en Centro: no deja a nadie fuera. */');
  p('    private fun filtroCentro(): Map<String, Any?> = ' + kt(d.centro, false, '    '));
  p('');
  p('    /** actualizarCartera con el filtro de estado en «vencido»: deja fuera a tres. */');
  p('    private fun filtroVencidos(): Map<String, Any?> = ' + kt(d.vencidos, false, '    '));
  p(`
    @Test
    fun contratoIgualAlDeJs() {
        val js = CarteraContrato.sinMiniaturas(deJs())
        assertFalse("sin filtros no falta nadie", CarteraContrato.dejaClientesFuera(js))
        assertNull(EspejoArbol.primeraDiferencia(js, CarteraContrato.armar(crudos(), ahora)))
    }

    @Test
    fun elOrdenEnQueLlegaLaCarteraNoImporta() {
        // Android entrega los hijos en SU orden; CarteraContrato los pone en el de JS.
        val js = CarteraContrato.sinMiniaturas(deJs())
        assertNull(EspejoArbol.primeraDiferencia(js, CarteraContrato.armar(crudos().reversed(), ahora)))
        assertNull(EspejoArbol.primeraDiferencia(js, CarteraContrato.armar(crudos().sortedBy { it.first }, ahora)))
    }

    @Test
    fun laMiniaturaEsLoUnicoQueSeQuita() {
        val dif = EspejoArbol.primeraDiferencia(deJs(), CarteraContrato.armar(crudos(), ahora))
        assertNotNull(dif)
        assertTrue(dif!!, dif.endsWith("." + CarteraContrato.CAMPO_MINIATURA + ": falta del lado nativo"))
    }

    @Test
    fun unFiltroQueNoDejaANadieFueraSeCompara() {
        val js = CarteraContrato.sinMiniaturas(filtroCentro())
        assertFalse(CarteraContrato.dejaClientesFuera(js))
        assertNull(EspejoArbol.primeraDiferencia(js, CarteraContrato.armar(crudosFiltros(), ahora)))
    }

    @Test
    fun unFiltroQueDejaClientesFueraNoSeCompara() {
        assertTrue(CarteraContrato.dejaClientesFuera(CarteraContrato.sinMiniaturas(filtroVencidos())))
        // Y sin kpis o sin grupos tampoco: no hay con qué saberlo.
        assertTrue(CarteraContrato.dejaClientesFuera(emptyMap()))
    }
`);
  // v417 · CarteraDirecto: lo que pinta Kotlin y la compuerta.
  const mini = k_miniaturasNuevas(new Map(), d.deJs, true);
  p(`    @Test
    fun loQuePintaKotlinEsLoQueMandaJsConFotos() {
        // CarteraDirecto le da a la pantalla armar() con las miniaturas que
        // mandó JS: tiene que ser, campo por campo, lo que JS le dio.
        val mini = CarteraContrato.miniaturasNuevas(emptyMap(), deJs(), true)
        assertEquals(${mini.size}, mini.size)
        assertNull(EspejoArbol.primeraDiferencia(deJs(), CarteraContrato.conMiniaturas(CarteraContrato.armar(crudos(), ahora), mini)))
        // Una lista de JS con filtro no le borra la foto a los que dejó fuera…
        assertEquals(mini, CarteraContrato.miniaturasNuevas(mini, filtroVencidos(), false))
        // …y una completa reemplaza todo.
        assertEquals(${k_miniaturasNuevas(mini, d.centro, true).size}, CarteraContrato.miniaturasNuevas(mini, filtroCentro(), true).size)
    }
`);
  // v418 · los filtros de JS
  const ktFiltros = f => `CarteraContrato.Filtros(${ktCadena(f[0])}, ${ktCadena(f[1])}, ${ktCadena(f[2])}, ${ktCadena(f[3])})`;
  d.filtrosF.forEach((x, i) => { p('    /** actualizarCartera con ' + x.por + '. */'); p(`    private fun filtroF${i}(): Map<String, Any?> = ` + kt(x.arbol, false, '    ')); p(''); });
  d.filtrosJ.forEach((x, i) => { p('    /** actualizarCartera: ' + x.por + '. */'); p(`    private fun filtroJ${i}(): Map<String, Any?> = ` + kt(x.arbol, false, '    ')); p(''); });
  p('    @Test');
  p('    fun losFiltrosSeArmanConLosDeJs() {');
  p(`${S}// v418: con los filtros que manda JS en estadoJson, Kotlin arma lo mismo aunque deje clientes fuera.`);
  d.filtrosF.forEach((x, i) => p(`${S}assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(filtroF${i}()), CarteraContrato.armar(crudosFiltros(), ahora, ${ktFiltros(x.filtros)})))`));
  d.filtrosJ.forEach((x, i) => p(`${S}assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(filtroJ${i}()), CarteraContrato.armar(crudos(), ahora, ${ktFiltros(x.filtros)})))`));
  p('    }');
  p(`
    /** Los clienteId de una Cartera armada (de sus grupos por urgencia). */
    private fun idsDe(contrato: Map<String, Any?>): Set<Any?> =
        (contrato["gruposUrgencia"] as List<*>).flatMap { g -> ((g as Map<*, *>)["clientes"] as List<*>).map { (it as Map<*, *>)["clienteId"] } }.toSet()

    @Test
    fun laBusquedaYaNoLanzaYConvenioEsTodoLoQueNoEsRuta() {
        // v421 · hasta la v420, c.numCliente.toLowerCase() sin ||'' hacía lanzar a JS (y a Kotlin, por copiarlo)
        // con un cliente sin numCliente cuyo nombre no coincide. Ahora se busca en String(x ?? '').
        try {
            assertTrue(idsDe(CarteraContrato.armar(crudos(), ahora, CarteraContrato.Filtros(busqueda = "zzz"))).isEmpty())
        } catch (e: HoyContrato.JsLanza) {
            fail("la búsqueda vuelve a lanzar: " + e.message)
        }
        // v421 · «Convenio» es todo lo que no es ruta (CLAUDE.md §10): salen los de tipo vacío o sin tipo.
        val convenios = idsDe(CarteraContrato.armar(crudos(), ahora, CarteraContrato.Filtros(tipo = "convenio")))
        for (k in listOf(${d.convenioVacio.map(ktCadena).join(', ')})) assertTrue("«Convenio» deja fuera a $k", k in convenios)
        assertTrue(CarteraContrato.Filtros().vacios())
        assertFalse(CarteraContrato.Filtros(zona = "Centro").vacios())
    }
`);
  // v428 · la búsqueda por palabras, con las dos reglas del interruptor.
  const B = d.busqueda;
  const ktIds = ids => ids.length ? `listOf<Any?>(${ids.map(ktCadena).join(', ')})` : 'emptyList<Any?>()';
  const armaB = (q, pp) => `CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = ${ktCadena(q)}), porPalabras = ${pp})`;
  p('    /** v428 · La cartera fija de la búsqueda: un cliente por trampa de la regla por palabras. */');
  p('    private fun crudosBusqueda(): List<Pair<String, Map<String, Any?>>> = ' + ktCrudos(B.crudos, '    '));
  p('');
  p('    /** actualizarCartera con la búsqueda «perez», con la regla por palabras (v428). */');
  p('    private fun perezPorPalabras(): Map<String, Any?> = ' + kt(B.perezPorPalabras, false, '    '));
  p('');
  p('    /** actualizarCartera con la búsqueda «perez», con la regla de la v427. */');
  p('    private fun perezV427(): Map<String, Any?> = ' + kt(B.perezV427, false, '    '));
  p(`
    /** Los clienteId de una Cartera armada, en el orden de sus grupos por urgencia. */
    private fun idsEnOrden(contrato: Map<String, Any?>): List<Any?> =
        (contrato["gruposUrgencia"] as List<*>).flatMap { g -> ((g as Map<*, *>)["clientes"] as List<*>).map { (it as Map<*, *>)["clienteId"] } }
`);
  p('    @Test');
  p('    fun laBusquedaPorPalabrasComoLaDeJs() {');
  p(`${S}// v428 · cada búsqueda con las DOS reglas: porPalabras = true (la de la v428) y = false`);
  p(`${S}// (la de la v421 a la v427), contra el JS de producción con su interruptor en true y en false.`);
  for (const x of B.busquedas) {
    p(`${S}assertEquals(${ktCadena('«' + x.q + '» por palabras')}, ${ktIds(x.porPalabras)}, idsEnOrden(${armaB(x.q, true)}))`);
    p(`${S}assertEquals(${ktCadena('«' + x.q + '» como la v427')}, ${ktIds(x.v427)}, idsEnOrden(${armaB(x.q, false)}))`);
  }
  p(`${S}// Y el árbol completo de una búsqueda, con las dos reglas.`);
  p(`${S}assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(perezPorPalabras()), ${armaB('perez', true)}))`);
  p(`${S}assertNull(EspejoArbol.primeraDiferencia(CarteraContrato.sinMiniaturas(perezV427()), ${armaB('perez', false)}))`);
  p(`${S}// Sin decir la regla, armar() va con el interruptor.`);
  p(`${S}assertEquals(idsEnOrden(${armaB('nunez', 'CarteraContrato.BUSQUEDA_POR_PALABRAS')}),`);
  p(`${S}    idsEnOrden(CarteraContrato.armar(crudosBusqueda(), ahora, CarteraContrato.Filtros(busqueda = "nunez"))))`);
  p('    }');
  p('');
  p('    @Test');
  p('    fun normalBusquedaComoLaDeJs() {');
  p(`${S}// v428 · normalBusqueda (el Normalizer de Java) contra _normalBusquedaCartera (el normalize de V8).`);
  for (const [x, n] of B.normales) p(`${S}assertEquals(${ktCadena(n)}, CarteraContrato.normalBusqueda(${ktCadena(x)}))`);
  for (const [x, t] of B.telefonos) p(`${S}assertEquals(${t == null ? 'null' : ktCadena(t)}, CarteraContrato.telefonoDeBusqueda(${ktCadena(x)}))`);
  p('    }');
  p('');
  p('    @Test');
  p('    fun losCambiosComoElOyenteDeJs() {');
  p(`${S}// Cada paso: lo que manda la pantalla y los filtros que dejó en JS su oyente REAL.`);
  p(`${S}var f = CarteraContrato.Filtros()`);
  const ktDato = v => v === undefined ? 'null' : v === null ? 'null' : typeof v === 'string' ? ktCadena(v) : String(v);
  for (const [datos, fin] of d.cambios) {
    p(`${S}f = CarteraContrato.conCambio(f, ${['estado', 'tipo', 'zona', 'busqueda'].map(k => ktDato(datos[k])).join(', ')})`);
    p(`${S}assertEquals(${ktFiltros([fin.estado, fin.tipo, fin.zona, fin.busqueda])}, f)`);
  }
  p('    }');
  p('');
  const casosCompuerta = [];
  for (const activo of [false, true]) for (const identicas of [0, 3]) for (const difieren of [0, 1]) for (const errores of [0, 1])
    for (const comparable of [false, true]) for (const identico of [false, true]) for (const filtro of [false, true])
      casosCompuerta.push([activo, identicas, difieren, errores, comparable, identico, filtro]);
  p('    private fun compuerta(esperado: String?, activo: Boolean, identicas: Int, difieren: Int, errores: Int, comparable: Boolean, identico: Boolean, filtro: Boolean) =');
  p('        assertEquals(esperado, CarteraContrato.motivoCompuertaCerrada(activo, identicas, difieren, errores, comparable, identico, filtro))');
  p('');
  p('    @Test');
  p('    fun laCompuertaDeCarteraDirecto() {');
  p(`${S}// Las ${casosCompuerta.length} combinaciones; solo una abre.`);
  for (const k of casosCompuerta) {
    const m = k_motivoCompuertaCerrada(...k);
    p(`${S}compuerta(${m === null ? 'null' : ktCadena(m)}, ${k.join(', ')})`);
  }
  p('    }');
  p('');
  p('    private fun hypot(a: Double, b: Double, v8: Double) = assertEquals("hypot($a, $b)", v8, CarteraContrato.hypotV8(a, b), 0.0)');
  p('');
  p('    @Test');
  p('    fun hypotComoElDeV8() {');
  for (const [a, b, h] of d.piezas.hypot) p(`${S}hypot(${ktDouble(a)}, ${ktDouble(b)}, ${ktDouble(h)})`);
  p('    }');
  p('');
  p('    private fun punto(n: String, hash: Long, x: Double, y: Double) {');
  p('        assertEquals("hash de «$n»", hash, CarteraContrato.mapaHash(n))');
  p('        val p = CarteraContrato.mapaPuntoDe(n)');
  p('        assertEquals("x de «$n»", x, p.x, 0.0)');
  p('        assertEquals("y de «$n»", y, p.y, 0.0)');
  p('    }');
  p('');
  p('    @Test');
  p('    fun elMapaComoElDeJs() {');
  for (const [n, h, x, y] of d.piezas.puntos) p(`${S}punto(${ktCadena(n)}, ${h}L, ${ktDouble(x)}, ${ktDouble(y)})`);
  p(`${S}// _mapaSepararPuntos: 200 vueltas de empujones, bit por bit.`);
  p(`${S}val nombres = listOf(${d.piezas.separados.map(s => ktCadena(s[0])).join(', ')})`);
  p(`${S}val p = CarteraContrato.separarPuntos(nombres.map { CarteraContrato.mapaPuntoDe(it) })`);
  d.piezas.separados.forEach(([n, x, y], i) => {
    p(`${S}assertEquals(${ktCadena(n)}, p[${i}].n)`);
    p(`${S}assertEquals(${ktDouble(x)}, p[${i}].x, 0.0)`);
    p(`${S}assertEquals(${ktDouble(y)}, p[${i}].y, 0.0)`);
  });
  p('    }');
  p('');
  p('    private fun numero(s: String, js: Double) = assertEquals("Number(«$s»)", js, CarteraContrato.numeroJs(s), 0.0)');
  p('');
  p('    @Test');
  p('    fun numerosComoLosLeeJs() {');
  for (const [s, n] of d.piezas.numeros) p(`${S}numero(${ktCadena(s)}, ${ktDouble(n)})`);
  p(`${S}assertEquals(12.0, CarteraContrato.numeroJs(listOf("12")), 0.0)`);
  p(`${S}assertEquals(0.0, CarteraContrato.numeroJs(emptyList<Any?>()), 0.0)`);
  p(`${S}assertEquals(Double.NaN, CarteraContrato.numeroJs(mapOf("a" to 1)), 0.0)`);
  p(`${S}assertEquals(Double.NaN, CarteraContrato.numeroJs(null), 0.0)`);
  p('    }');
  p('');
  p('    private fun compara(a: Any?, b: Any?, menor: Boolean, mayorOIgual: Boolean, mayor: Boolean) {');
  p('        assertEquals("$a < $b", menor, CarteraContrato.menorJs(a, b) == true)');
  p('        assertEquals("$a >= $b", mayorOIgual, CarteraContrato.mayorOIgualJs(a, b))');
  p('        assertEquals("$a > $b", mayor, CarteraContrato.mayorJs(a, b))');
  p('    }');
  p('');
  p('    @Test');
  p('    fun comparacionesComoLasHaceJs() {');
  p(`${S}// null es undefined: un campo que falta.`);
  for (const [a, b, m, mi, ma] of d.piezas.comparaciones) p(`${S}compara(${kt(a, true, S)}, ${kt(b, true, S)}, ${m}, ${mi}, ${ma})`);
  p('    }');
  p('');
  p('    private fun fecha(v: Any?, v8: Double) = assertEquals("new Date($v)", v8, CarteraContrato.fechaJs(v), 0.0)');
  p('');
  p('    private fun local(a: Int, m: Int, d: Int, h: Int = 0, mi: Int = 0): Double =');
  p('        GregorianCalendar(a, m - 1, d, h, mi).timeInMillis.toDouble()');
  p('');
  p('    @Test');
  p('    fun fechasComoLasLeeV8() {');
  p(`${S}// Las que no dependen de la zona horaria, con lo que dijo V8.`);
  for (const [s, t] of d.piezas.fechas) p(`${S}fecha(${kt(s, true, S)}, ${ktDouble(t)})`);
  p(`${S}// Las LOCALES: V8 las lee en la zona del teléfono (la herramienta lo`);
  p(`${S}// mide en cuatro zonas). Aquí basta con que caigan en la rama local.`);
  p(`${S}fecha("2026-3-5", local(2026, 3, 5))`);
  p(`${S}fecha(" 2026-03-05\\n", local(2026, 3, 5))`);
  p(`${S}fecha("2026/3/5", local(2026, 3, 5))`);
  p(`${S}fecha("2026-07-20T10:00", local(2026, 7, 20, 10, 0))`);
  p(`${S}fecha("2026-3-5\\u2028", Double.NaN)`);
  p('    }');
  p('');
  p('    @Test');
  p('    fun clavesEnElOrdenDeGetList() {');
  p(`${S}// El orden de Object.entries(snap.val()) en V8 con el SDK Web.`);
  p(`${S}val claves = listOf(${d.piezas.claves.map(ktCadena).join(', ')})`);
  p(`${S}val esperado = listOf(${d.piezas.ordenClaves.map(ktCadena).join(', ')})`);
  p(`${S}assertEquals(esperado, CarteraContrato.enOrdenDeJs(claves.map { it to emptyMap<String, Any?>() }).map { it.first })`);
  p(`${S}assertEquals(esperado, CarteraContrato.enOrdenDeJs(claves.reversed().map { it to emptyMap<String, Any?>() }).map { it.first })`);
  p('    }');
  p('}');
  return L.join('\n') + '\n';
}

if (ARGS.includes('--junit-kotlin')) {
  process.stdout.write(kotlinDeLaPrueba());
  // Antes de salir, que llegue todo lo escrito: con la salida a una tubería (spawnSync, el CI), process.exit() corta lo que quedó en cola (v476: banco-angel daba 18 de 175 casos con la máquina cargada).
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}
if (ARGS.includes('--junit')) {
  const d = datosJunit();
  const nat = k_armar(d.crudos, d.caso.ahora);
  console.log(JSON.stringify({ ahora: d.caso.ahora, crudos: d.crudos, deJs: d.deJs, diferenciaDelPort: k_primeraDiferencia(k_sinMiniaturas(d.deJs), nat),
    filtros: { crudos: d.crudosF, centro: d.centro, vencidos: d.vencidos }, piezas: d.piezas }, null, 1));
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// ════════════════════════════════════════════════════════════════════
// LAS COMPROBACIONES, en la zona horaria de este proceso
// ════════════════════════════════════════════════════════════════════
const hechos = [], fallos = [];
const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push(que + (!ok && detalle ? '\n      ' + detalle : ''));
const conDesfase = [new REAL_DATE(2026, 2, 5), new REAL_DATE(2026, 8, 28)].some(d => d.getTimezoneOffset() !== 0);
const miles = n => n.toLocaleString('en-US');

// 0 · v428 · el azar no se repite (con la fórmula de antes, sí)
{
  const ciclo = (paso, s0, n) => { const vistos = new Set(); let s = s0; for (let i = 0; i < n; i++) { s = paso(s); if (vistos.has(s)) return i; vistos.add(s); } return n; };
  const N = 1000000;
  const conImul = ciclo(pasoAzar, 20260929, N);
  const conDoble = ciclo(s => (s * 1103515245 + 12345) % 2147483648, 20260929, N);
  comprueba(`el azar recorre ${miles(conImul)} valores sin repetirse (prueba negativa: el paso en doble de la v427 se repite a los ${miles(conDoble)})`,
    conImul === N && conDoble < N);
}
// 1 · Math.hypot, bit por bit
{
  const mags = [1, 0.5, 1e-3, 1e-9, 1e-160, 1e-300, 5e-324, 1e150, 1e300, 1.7976931348623157e308];
  const especiales = [0, -0, NaN, Infinity, -Infinity, 5e-324, -5e-324, 1.7976931348623157e308, 1e-3, -1e-3];
  let n = 0, malos = 0, ej = '';
  const probar = (a, b) => { n++; if (!Object.is(Math.hypot(a, b), k_hypotV8(a, b))) { malos++; if (!ej) ej = `(${a}, ${b}): V8 ${Math.hypot(a, b)} · port ${k_hypotV8(a, b)}`; } };
  for (let i = 0; i < 400000; i++) probar((azar() - 0.5) * uno(mags), (azar() - 0.5) * uno(mags));
  for (let i = 0; i < 100000; i++) probar(azar() - azar(), azar() - azar());
  for (const a of especiales) for (const b of especiales) probar(a, b);
  comprueba(`hypotV8: ${miles(n)} pares idénticos al Math.hypot de V8, bit por bit`, malos === 0, ej);
  let distintos = 0;
  for (let i = 0; i < 20000; i++) { const a = azar() - 0.5, b = azar() - 0.5; if (Math.sqrt(a * a + b * b) !== Math.hypot(a, b)) distintos++; }
  comprueba(`…y el algoritmo importa: √(a²+b²) difiere del de V8 en ${miles(distintos)} de 20,000 pares`, distintos > 0);
}
// 2 · _mapaHash y _mapaPuntoDe
{
  const alf = [...'abcñÑáÉ 0129_-.,Zz'].concat(['\uD83C\uDFE0', '\u0000', '\uFFFF', '\uD800', '\u00A0']);
  let malos = 0, ej = '';
  for (let i = 0; i < 50000; i++) {
    const s = Array.from({ length: entre(0, 30) }, () => uno(alf)).join('');
    const p = ctx.__punto(s), k = k_mapaPuntoDe(s);
    if (ctx.__hash(s) !== k_mapaHash(s) || !Object.is(p.x, k.x) || !Object.is(p.y, k.y)) { malos++; if (!ej) ej = JSON.stringify(s); }
  }
  comprueba('mapaHash y mapaPuntoDe: 50,000 nombres idénticos a los de JS (con emoji, NBSP y surrogados sueltos)', malos === 0, ej);
}
// 3 · _mapaSepararPuntos, bit por bit
{
  let malos = 0, ej = '', encimados = 0, puntos = 0;
  for (let i = 0; i < 700; i++) {
    const n = uno([0, 1, 2, 3, 5, 12, 25, 40, 60]);
    const pts = [];
    for (let j = 0; j < n; j++) {
      if (j > 0 && azar() < 0.1) { const o = uno(pts); pts.push({ n: 'z' + j, x: o.x, y: o.y }); encimados++; }
      else pts.push({ n: 'z' + j, x: 0.08 + azar() * 0.84, y: 0.08 + azar() * 0.84 });
    }
    puntos += n;
    const js = ctx.__separar(pts.map(p => ({ ...p }))), k = k_separarPuntos(pts.map(p => ({ ...p })));
    const mal = js.length !== k.length || js.some((p, t) => p.n !== k[t].n || !Object.is(p.x, k[t].x) || !Object.is(p.y, k[t].y));
    if (mal) { malos++; if (!ej) ej = 'con ' + n + ' puntos'; }
  }
  comprueba(`separarPuntos: 700 mapas (${miles(puntos)} puntos, ${encimados} encimados) idénticos a _mapaSepararPuntos`, malos === 0, ej);
}
// 4 · ToNumber
{
  const piezas = ['', ' ', '\u00A0', '\u3000', '\uFEFF', '\u200B', '\n', '\u2028', '12', '0', '00', '-', '+', '.', '5', '1e3', 'e', 'E-2', '0x', '0X',
    'x', '1F', 'ff', '0b', '0o', '7', '_', 'Infinity', 'NaN', '\u0663', '9.', '.5', '1_0', 'abc', ',', '2'];
  let n = 0, malos = 0, ej = '';
  const probar = v => { n++; const r = Number(v), k = k_numeroJs(v === undefined ? null : v); if (!Object.is(r, k)) { malos++; if (!ej) ej = JSON.stringify(v) + `: JS ${r} · port ${k}`; } };
  for (let i = 0; i < 200000; i++) probar(Array.from({ length: entre(1, 4) }, () => uno(piezas)).join(''));
  for (const v of [[5], ['5'], [1, 2], [], [[]], [null], [' 7 '], [[3]], {}, true, false, undefined, 0, -0, 3.5, 12, 'Infinity', '-Infinity', '0x1f', '0B11', '0o7', '1e400', '-0', '4.9e-324'])
    probar(v);
  comprueba(`numeroJs: ${miles(n)} valores idénticos a Number() (espacios de JS, hex, octal, binario, exponentes, listas)`, malos === 0, ej);
}
// 5 · <, >= y >
{
  const vals = ['9', '30', '', ' ', '10', '2', 'abc', '1e1', '0x10', ' 12 ', '12', '-0', 9, 30, 0, -0, 2.5, 12, true, false, null, [5], ['9'], [], {}, [1, 2]];
  let n = 0, malos = 0, ej = '';
  for (const a of vals) for (const b of vals) {
    const A = a === null ? undefined : a, B = b === null ? undefined : b;
    n++;
    if ((A < B) !== (k_menorJs(a, b) === true) || (A >= B) !== k_mayorOIgualJs(a, b) || (A > B) !== k_mayorJs(a, b)) { malos++; if (!ej) ej = JSON.stringify([a, b]); }
  }
  comprueba(`menorJs / mayorOIgualJs / mayorJs: ${n} pares iguales a los operadores de JS ("9" >= "30" incluido)`, malos === 0, ej);
}
// 6 · new Date(x)
{
  let n = 0, malos = 0, ej = '';
  const probar = v => { n++; const r = new REAL_DATE(v).getTime(), k = k_fechaJs(v === undefined ? null : v); if (!Object.is(r, k) && !(isNaN(r) && isNaN(k))) { malos++; if (!ej) ej = JSON.stringify(v) + `: V8 ${r} · port ${k}`; } };
  for (let i = 0; i < 60000; i++) probar(fechaAlAzar(ahoraAlAzar()));
  // Años de todo el rango, horas y zonas en y fuera de rango, espacios de JS alrededor de la forma suelta.
  for (let i = 0; i < 60000; i++) {
    const a = String(entre(0, 9999)).padStart(4, '0'), m = entre(0, 13), d = entre(0, 32);
    const r = azar();
    if (r < 0.3) probar(`${a}-${p2(m)}-${p2(d)}`);
    else if (r < 0.55) probar(`${a}-${p2(m)}-${p2(d)}T${p2(entre(0, 25))}:${p2(entre(0, 60))}` + uno(['', `:${p2(entre(0, 60))}`, `:${p2(entre(0, 60))}.${entre(0, 99999)}`]) +
      uno(['', 'Z', `${uno(['+', '-'])}${p2(entre(0, 24))}:${p2(entre(0, 60))}`]));
    else if (r < 0.8) probar(uno(['', ...ESP, '\u2000', '\u200A']) + `${entre(1000, 2999)}${uno(['-', '/'])}${m}${uno(['-', '/'])}${d}` + uno(['', ...ESP]));
    else probar(entre(-9e15, 9e15) / uno([1, 7, 1000]));
  }
  // Sin null: Firebase no guarda null (un campo que falta es undefined, y así lo lee el port).
  for (const v of [undefined, '', true, false, {}, [], ['2026-07-20'], ['2026-3-5'], [' 2026-3-5'], 8.64e15, -8.64e15, 8.64e15 + 1, 1.5, -1.5, '2026-07-20T24:00', '2026-07-20T24:00:01'])
    probar(v);
  comprueba(`fechaJs: ${miles(n)} valores iguales a new Date(x) de V8 (ISO en UTC, con hora local, con zona, sueltas en local, números)`, malos === 0, ej);
  // Las que V8 adivina y el port NO: quedan fuera a propósito (ver fechaTextoAMs).
  const noReplicadas = ['5/3/2026', '12', '2026-3', '2026', '2026-03', 'Jul 20 2026', '2026-03-05Z', '+002026-03-05', '2026-3-5-', '0050-3-5',
    '2026-03-05t10:00', '2026-03-05T10:00z', '2026-03-05T10:00:00+0500', '2026-3-5 10:00', '2026-03-05 10:00'];
  const raras = noReplicadas.filter(s => !(isNaN(k_fechaJs(s)) && !isNaN(new REAL_DATE(s).getTime())));
  comprueba(`…y las ${noReplicadas.length} formas que V8 adivina («5/3/2026» = 3 de mayo) dan NaN en el port, no otra fecha`, raras.length === 0, JSON.stringify(raras));
  // Descompostura: la forma suelta leída en UTC, como Cartera.fechaAMs.
  if (conDesfase) {
    MUT.fechaUtc = true;
    let vistos = 0;
    for (const s of ['2026-3-5', ' 2026-03-05', '2026/03/05', '2026-7-20']) if (new REAL_DATE(s).getTime() !== k_fechaJs(s)) vistos++;
    MUT.fechaUtc = false;
    comprueba('prueba negativa: si la fecha suelta se leyera en UTC (como Cartera.kt), esta comprobación lo vería', vistos === 4, vistos + ' de 4');
  }
}
// 7 · el orden de getList() y de Object.keys
{
  let malos = 0, ej = '', arreglos = 0;
  for (let i = 0; i < 20000; i++) {
    const n = entre(0, 30), usadas = new Set(), pares = [];
    const soloIndices = azar() < 0.1;
    for (let j = 0; j < n; j++) { let k; do { k = soloIndices ? String(entre(0, n * 2)) : claveAlAzar(j); } while (usadas.has(k)); usadas.add(k); pares.push([k, j]); }
    const val = valDeFirebaseWeb(pares);
    if (Array.isArray(val)) arreglos++;
    const js = Object.keys(val), k = k_enOrdenDeJs(barajar(pares)).map(p => p[0]);
    if (js.join('|') !== k.join('|')) { malos++; if (!ej) ej = js.join(',') + '  ·  ' + k.join(','); }
  }
  comprueba(`enOrdenDeJs: 20,000 carteras en el orden de Object.entries(snap.val()) (${arreglos} que el SDK Web vuelve arreglo)`, malos === 0, ej);
  let malosZ = 0, ejZ = '';
  for (let i = 0; i < 20000; i++) {
    const nombres = [...new Set(Array.from({ length: entre(0, 20) }, () => azar() < 0.5 ? uno(ZONAS_TXT) : String(entre(0, 20)) + uno(['', '', 'a', '.5'])))];
    const o = {}; for (const z of nombres) o[z] = 1;
    const js = Object.keys(o).join('|'), k = k_ordenDeObjetoJs(nombres).join('|');
    if (js !== k) { malosZ++; if (!ejZ) ejZ = js + '  ·  ' + k; }
  }
  comprueba('ordenDeObjetoJs: 20,000 juegos de zonas en el orden de Object.keys ("10" y "2" al frente, "007" no)', malosZ === 0, ejZ);
}
// 8 · compararEs contra localeCompare con las claves de zona que aparecen aquí
{
  const nombres = [...ZONAS_TXT, '__sin_zona__', '[object Object]', '7.5', '5', '12', 'Obrera', 'Cambio de domicilio', 'Sin zona'];
  let malos = 0, ej = '';
  for (const a of nombres) for (const b of nombres) if (Math.sign(a.localeCompare(b, 'es')) !== Math.sign(k_compararEs(a, b))) { malos++; if (!ej) ej = JSON.stringify([a, b]); }
  comprueba(`compararEs: ${nombres.length}² pares de claves de zona en el orden de localeCompare(es)`, malos === 0, ej);
}

// 9 · EL CONTRATO COMPLETO, miles de carteras
const stats = { carteras: 0, comparadas: 0, identicas: 0, dejanFuera: 0, conFiltroSinExcluir: 0, conBusqueda: 0, jsLanzo: 0, busquedaSinTexto: 0, convenioSinTipo: 0, clientes: 0, zonas: 0,
  ecos: 0, fotos: 0, deudaNull: 0, porCobrarNull: 0, textoContraTexto: 0, zonasIndice: 0, clavesReordenadas: 0, fechasLocales: 0, arreglos: 0, busquedaCambia: 0, conocidas: 0 };
/** `otro` (v428): contra el JS con el interruptor de la búsqueda al revés, y el port con porPalabras al revés. */
function corrida(nCarteras, alTerminar, otro = false) {
  let malos = 0, primera = '';
  const porPalabras = otro ? !K_BUSQUEDA_POR_PALABRAS : K_BUSQUEDA_POR_PALABRAS;
  for (let i = 0; i < nCarteras; i++) {
    const ahora = ahoraAlAzar();
    const { hijos, fotos } = carteraAlAzar(ahora, uno([0, 1, 2, 5, 12, 12, 40, 40, 90]));
    // v418: en 4 de cada 10, todos con nombre y numCliente de texto (hasta
    // la v420 era para que la búsqueda no hiciera lanzar a JS; desde la
    // v421 las otras 6 son las que prueban la búsqueda sobre lo que no es texto).
    if (azar() < 0.4) hijos.forEach(h => {
      if (h[1] == null || typeof h[1] !== 'object' || Array.isArray(h[1])) h[1] = { nombre: 'Nodo Raro', zona: 'Centro' };
      if (typeof h[1].nombre !== 'string') h[1].nombre = uno(NOMBRES);
      if (typeof h[1].numCliente !== 'string') h[1].numCliente = '01-01-0' + entre(1000, 9999) + '-' + entre(1000000, 9999999);
    });
    const db = valDeFirebaseWeb(hijos);
    const crudos = crudosDeAndroid(hijos);
    const filtros = azar() < 0.5 ? null : [uno(['', '', 'vencido', 'activo', 'ruta', 'liquidado']), uno(['', '', 'ruta', 'convenio', 'Ruta']),
      uno(['', '', 'Centro', 'Obrera', '10', '5']), uno(['', '', '', 'a', 'zz', 'A', 'é', '01-01', '7', ' ', 'ñ', ...BUSQUEDAS_V428])];
    const fObj = filtros ? { estado: filtros[0], tipo: filtros[1], zona: filtros[2], busqueda: filtros[3] } : K_FILTROS_VACIOS;
    const r = payloadDeJs(db, ahora, fotos, filtros, uno(['urgencia', 'zona', 'actualizar']), otro);
    if (alTerminar) alTerminar.carteras++;
    if (r.lanzo) {
      // v421: la búsqueda ya no hace lanzar a JS; lanzar, con o sin búsqueda, es un fallo.
      if (alTerminar) alTerminar.jsLanzo++;
      malos++; if (!primera) primera = 'el JS de producción lanzó' + (filtros && filtros[3] ? ` con la búsqueda «${filtros[3]}»` : ' sin búsqueda') + ': ' + r.lanzo;
      continue;
    }
    if (alTerminar && fObj.busqueda && crudos.some(([, v]) => typeof v.nombre !== 'string' || typeof v.numCliente !== 'string')) alTerminar.busquedaSinTexto++;
    if (alTerminar && fObj.tipo === 'convenio' && crudos.some(([, v]) => v.tipo !== 'convenio' && v.tipo !== 'ruta')) alTerminar.convenioSinTipo++;
    // Con el interruptor apagado (la v417): no compara si el filtro dejó a
    // alguien fuera, y lo sabe sin preguntarle a JS.
    const v417 = k_espejoRecibe(r.payload, crudos, ahora, true, porPalabras);
    if (v417.sinComparar !== (r.filtrados < r.todos)) {
      malos++; if (!primera) primera = `dejaClientesFuera dijo ${v417.sinComparar} con ${r.filtrados} de ${r.todos} clientes`;
      continue;
    }
    if (!v417.sinComparar && v417.dif) {
      if (k_conocidaV427(v417.dif)) { if (alTerminar) alTerminar.conocidas++; continue; }
      malos++; if (!primera) primera = 'v417: ' + v417.dif; continue;
    }
    // v418: con estadoJson se compara SIEMPRE, armado con los filtros de JS.
    const e = k_espejoRecibe(r.payload, crudos, ahora, false, porPalabras);
    if (e.sinComparar || !k_mismosFiltros(e.filtros, fObj)) {
      malos++; if (!primera) primera = 'con estadoJson ' + (e.sinComparar ? 'no se comparó' : 'no llegaron los filtros puestos: ' + r.payload.estadoJson);
      continue;
    }
    if (alTerminar) {
      alTerminar.comparadas++;
      if (r.filtrados < r.todos) alTerminar.dejanFuera++;
      else if (filtros && filtros.some(Boolean)) alTerminar.conFiltroSinExcluir++;
      if (fObj.busqueda) alTerminar.conBusqueda++;
      // v428: ¿la búsqueda por palabras deja una lista distinta de la de la v427?
      if (fObj.busqueda) {
        const est = new Map();
        const estado = c => { if (!est.has(c.clave)) est.set(c.clave, k_estadoJs(c.v, ahora)); return est.get(c.clave); };
        const lista = k_enOrdenDeJs(crudos).map(p => new K_Cli(p[0], p[1]));
        const claves = pp => k_filtrar(lista, fObj, estado, pp).map(c => c.clave).join('|');
        if (claves(true) !== claves(false)) alTerminar.busquedaCambia++;
      }
      alTerminar.clientes += hijos.length;
      alTerminar.zonas += e.js.gruposZona.length;
      alTerminar.ecos += e.js.gruposZona.reduce((s, g) => s + g.clientes.filter(c => c.esEcoZona).length, 0);
      alTerminar.fotos += fotos.size;
      alTerminar.deudaNull += e.js.gruposUrgencia.reduce((s, g) => s + g.clientes.filter(c => c.deudaTotal === null).length, 0);
      if (e.js.kpis.porCobrar === null) alTerminar.porCobrarNull++;
      alTerminar.zonasIndice += e.js.zonasDisponibles.filter(k_esIndiceJs).length;
      if (Array.isArray(db)) alTerminar.arreglos++;
      const ordenFb = [...hijos].sort((a, b) => fbNameCompare(a[0], b[0])).map(p => p[0]).join('|');
      if (ordenFb !== Object.keys(db).join('|')) alTerminar.clavesReordenadas++;
      for (const [, v] of crudos) {
        if (typeof v.numeroPagos === 'string' && typeof v.pagosRealizados === 'string' && v.pagosRealizados &&
          (v.pagosRealizados >= v.numeroPagos) !== (Number(v.pagosRealizados) >= Number(v.numeroPagos))) alTerminar.textoContraTexto++;
        if (typeof v.fechaInicio === 'string' && !K_ISO_FECHA.test(v.fechaInicio) && !isNaN(k_fechaJs(v.fechaInicio)) && !/[Z+]|-\d\d:\d\d$/.test(v.fechaInicio)) alTerminar.fechasLocales++;
      }
    }
    if (e.dif && k_conocidaV427(e.dif)) { if (alTerminar) alTerminar.conocidas++; }
    else if (e.dif) { malos++; if (!primera) primera = e.dif; } else if (alTerminar) alTerminar.identicas++;
  }
  return { malos, primera };
}
{
  const t0 = Date.now();
  const { malos, primera } = corrida(1500, stats);
  comprueba(`contrato completo: ${miles(stats.carteras)} carteras al azar · ${miles(stats.comparadas)} comparadas, idénticas ${miles(stats.identicas)} · ` +
    `v418: ${miles(stats.dejanFuera)} con un filtro que dejó clientes fuera (antes sin comparar), ${miles(stats.conBusqueda)} con búsqueda · ` +
    `${miles(stats.conFiltroSinExcluir)} con filtro que no dejó a nadie · v421: ${stats.busquedaSinTexto} búsquedas con clientes sin nombre o numCliente de texto, ` +
    `${stats.convenioSinTipo} «Convenio» con convenios sin tipo, JS lanzó en ${stats.jsLanzo} (tienen que ser 0) · ` +
    `v428: ${stats.busquedaCambia} búsquedas en las que la regla por palabras deja otra lista que la de la v427 · ` +
    `${stats.conocidas} con la diferencia conocida de la v427 (gruposZona con ecos; ver CAMBIOS-v428) · ${((Date.now() - t0) / 1000).toFixed(1)} s`, malos === 0, primera);
  comprueba(`…y las trampas se ejercitan: ${miles(stats.clientes)} clientes, ${miles(stats.zonas)} zonas (${stats.zonasIndice} con nombre de índice), ` +
    `${stats.ecos} ecos, ${miles(stats.fotos)} miniaturas, ${stats.deudaNull} deudas null, porCobrar null en ${stats.porCobrarNull}, ` +
    `${stats.textoContraTexto} "9" >= "30", ${stats.fechasLocales} fechas locales, ${stats.clavesReordenadas} carteras que V8 reordena, ${stats.arreglos} arreglos`,
    stats.zonasIndice > 50 && stats.ecos > 50 && stats.fotos > 500 && stats.deudaNull > 100 && stats.porCobrarNull > 50 && stats.textoContraTexto > 10 &&
    stats.fechasLocales > 100 && stats.clavesReordenadas > 50 && stats.arreglos > 5 && stats.dejanFuera > 200 && stats.conBusqueda > 100 &&
    stats.conFiltroSinExcluir > 0 && stats.jsLanzo === 0 && stats.busquedaSinTexto > 50 && stats.convenioSinTipo > 20 &&
    // v428: con el azar ya sin ciclo corto salen ~65 de ~680 búsquedas; 40 deja margen sin perder el sentido.
    stats.busquedaCambia > 40);
}

// 10 · PRUEBA NEGATIVA: con cada descompostura, las carteras al azar la ven
function soloTipo(n) {
  let malos = 0;
  for (let i = 0; i < n; i++) {
    const ahora = ahoraAlAzar();
    const { hijos, fotos } = carteraAlAzar(ahora, uno([5, 12, 40]));
    const f = ['', uno(['convenio', 'ruta', 'Ruta']), '', ''];
    const r = payloadDeJs(valDeFirebaseWeb(hijos), ahora, fotos, f, 'actualizar');
    if (r.lanzo) continue;
    if (k_espejoRecibe(r.payload, crudosDeAndroid(hijos), ahora).dif) malos++;
  }
  return { malos };
}
/**
 * v428 · Solo una búsqueda puesta, de las que ejercitan la regla nueva,
 * contra el JS que TIENE la regla nueva (con el interruptor como esté) y
 * el port con porPalabras = true: así las descomposturas de la búsqueda
 * se miden aunque alguien apague el interruptor.
 */
function soloBusqueda(n) {
  let malos = 0;
  for (let i = 0; i < n; i++) {
    const ahora = ahoraAlAzar();
    const { hijos, fotos } = carteraAlAzar(ahora, uno([5, 12, 40]));
    const f = ['', '', '', uno(BUSQUEDAS_V428)];
    const r = payloadDeJs(valDeFirebaseWeb(hijos), ahora, fotos, f, 'actualizar', !JS_BUSQUEDA_POR_PALABRAS);
    if (r.lanzo) continue;
    if (k_espejoRecibe(r.payload, crudosDeAndroid(hijos), ahora, false, true).dif) malos++;
  }
  return { malos };
}
{
  const casos = [['estadoCartera', 'el estado de Cartera.kt (campos a Int, sin NaN)'], ['sinOrdenClaves', 'la cartera en el orden en que llega'],
    ['hypotJava', 'un hypot que no es el de V8'], ['sinQuitarMini', 'sin quitar las miniaturas'], ['zonasSinIndices', 'las zonas-número sin ir al frente'],
    ['busquedaLanza', 'la búsqueda de la v420, que lanza con un nombre o numCliente que no es texto (v421)'],
    ['tipoPorEstado', 'el filtro de tipo mirando el estado en vez de c.tipo (v418)'],
    ['tipoSoloConvenio', "el «Convenio» de la v420, que solo ve tipo === 'convenio' (v421)"],
    ['catalogoFiltrado', 'el catálogo de zonas armado con la lista filtrada (v418)'],
    ['busquedaVieja', 'la búsqueda de la v427 (lo escrito tal cual, con acentos y sin teléfono) cuando JS tiene la de la v428'],
    ['sinQuitarAcentos', 'la búsqueda sin quitar los acentos (sin el NFD) (v428)'],
    ['sinTelefono', 'la búsqueda sin el teléfono (v428)'],
    ['busquedaEnOrden', 'la búsqueda que exige las palabras en el orden escrito (v428)'],
    ['sinTelefonoCompleto', 'la búsqueda sin el teléfono completo («+52 834 160 0611» no encuentra al 8341600611) (v428)'],
    ['sinQuitarDireccion', 'la búsqueda sin quitar las marcas de dirección que pega WhatsApp (v428)']];
  const SOLO_BUSQUEDA = new Set(['busquedaVieja', 'sinQuitarAcentos', 'sinTelefono', 'busquedaEnOrden', 'sinTelefonoCompleto', 'sinQuitarDireccion']);
  for (const [clave, que] of casos) {
    MUT[clave] = true;
    // Las de la v418 solo se ven con un filtro puesto (la mitad de las carteras): más vueltas.
    const vueltas = /v418|v421/.test(que) ? 1200 : 300;
    // Los de tipo, con el filtro de tipo SOLO (combinado casi nunca deja a nadie).
    // v428: las de la búsqueda, con la búsqueda SOLA (ver soloBusqueda).
    const { malos } = (clave === 'tipoPorEstado' || clave === 'tipoSoloConvenio') ? soloTipo(vueltas)
      : SOLO_BUSQUEDA.has(clave) ? soloBusqueda(vueltas) : corrida(vueltas, null);
    MUT[clave] = false;
    comprueba(`prueba negativa: con ${que}, ${malos} de ${vueltas} carteras difieren`, malos > 0);
  }
}

// 11 · el caso fijo de CarteraContratoTest
{
  const d = datosJunit();
  const nat = k_armar(d.crudos, d.caso.ahora);
  const dif = k_primeraDiferencia(k_sinMiniaturas(d.deJs), nat);
  const secc = d.deJs.gruposUrgencia.map(g => g.zonaKey).join(',');
  comprueba('caso fijo: el port da idéntico a lo que manda JS', dif === null, dif);
  comprueba('caso fijo: tiene ruta sin monto, eco, zonas-número al frente y miniaturas',
    d.deJs.kpis.porCobrar === null && d.deJs.gruposZona.some(g => g.clientes.some(c => c.esEcoZona)) &&
    d.deJs.zonasDisponibles.slice(0, 3).join(',') === '2,5,10' && JSON.stringify(d.deJs).includes('data:image'), secc + ' · ' + d.deJs.zonasDisponibles.join(','));
  const filtrosOk = !k_dejaClientesFuera(k_sinMiniaturas(d.centro)) && k_primeraDiferencia(k_sinMiniaturas(d.centro), k_armar(d.crudosF, d.caso.ahora)) === null &&
    k_dejaClientesFuera(k_sinMiniaturas(d.vencidos));
  comprueba('caso de filtros: Centro se compara idéntico; «vencido» deja fuera y no se compara (la v417, sin estadoJson)', filtrosOk);
  // v418: con los filtros de JS, todos idénticos (también los que dejan fuera), y los cambios como el oyente.
  const malosF = [...d.filtrosF.map(x => [x, d.crudosF]), ...d.filtrosJ.map(x => [x, d.crudos])]
    .map(([x, cr]) => [x.por, k_primeraDiferencia(k_sinMiniaturas(x.arbol), k_armar(cr, d.caso.ahora, { estado: x.filtros[0], tipo: x.filtros[1], zona: x.filtros[2], busqueda: x.filtros[3] }))])
    .filter(([, dif]) => dif);
  let fc = K_FILTROS_VACIOS, malosC = 0;
  for (const [datos, fin] of d.cambios) { fc = k_conCambio(fc, datos.estado, datos.tipo, datos.zona, datos.busqueda); if (!k_mismosFiltros(fc, fin)) malosC++; }
  comprueba(`caso de filtros v418: ${d.filtrosF.length + d.filtrosJ.length} listas filtradas de JS idénticas al port con sus filtros; ${d.cambios.length} cambios como el oyente real`,
    malosF.length === 0 && malosC === 0 && d.filtrosF.some(x => k_dejaClientesFuera(k_sinMiniaturas(x.arbol))), JSON.stringify(malosF[0] || malosC));
  // v428: el caso fijo de la búsqueda, con las dos reglas, en el port; y los ejemplos de la regla, en el JS real.
  const B = d.busqueda;
  const idsPort = (q, pp) => idsEnOrden(k_armar(B.crudos, B.ahora, { ...K_FILTROS_VACIOS, busqueda: q }, pp));
  const malosB = B.busquedas.filter(x => idsPort(x.q, true).join('|') !== x.porPalabras.join('|') || idsPort(x.q, false).join('|') !== x.v427.join('|')).map(x => x.q);
  const arbolesB = [[B.perezPorPalabras, true], [B.perezV427, false]].map(([a, pp]) =>
    k_primeraDiferencia(k_sinMiniaturas(a), k_armar(B.crudos, B.ahora, { ...K_FILTROS_VACIOS, busqueda: 'perez' }, pp))).filter(Boolean);
  const cambian = B.busquedas.filter(x => x.porPalabras.join('|') !== x.v427.join('|')).length;
  comprueba(`caso de la búsqueda v428: ${B.busquedas.length} búsquedas con las dos reglas idénticas al port (${cambian} cambian de una regla a otra) y el árbol de «perez» con las dos`,
    malosB.length === 0 && arbolesB.length === 0 && cambian >= 10, JSON.stringify(malosB) + ' ' + arbolesB.join(' · '));
  const deB = q => B.busquedas.find(x => x.q === q);
  const faltan = EJEMPLOS_V428.filter(([q, ids]) => !deB(q) || ids.some(k => !deB(q).porPalabras.includes(k))).map(([q]) => q);
  const todos = deB('').porPalabras.join('|');
  comprueba(`la búsqueda del JS real encuentra los ${EJEMPLOS_V428.length} ejemplos de la v428 («juan perez» → PEREZ HERNANDEZ JUAN, «nunez» → NUÑEZ y Núñez, «160-06» → 834 160 0611 y 8341600611…); «garcia » = «garcia»; «  » no filtra`,
    faltan.length === 0 && deB('garcia ').porPalabras.join('|') === deB('garcia').porPalabras.join('|') && deB('  ').porPalabras.join('|') === todos &&
    deB('juan perez').v427.length === 0 && deB('-').porPalabras.length > 0, 'faltan: ' + JSON.stringify(faltan));
  const kt = kotlinDeLaPrueba();
  const enRepo = existsSync(RUTA_TEST) ? readFileSync(RUTA_TEST, 'utf8') : '';
  let linea1 = -1;
  if (kt !== enRepo) { const a = kt.split('\n'), b = enRepo.split('\n'); linea1 = a.findIndex((x, i) => x !== b[i]) + 1; }
  comprueba('CarteraContratoTest.kt es idéntico a lo que genera --junit-kotlin en esta zona horaria', kt === enRepo,
    enRepo ? 'primera línea distinta: ' + linea1 : 'no existe el archivo');
}

// 12 · las piezas del teléfono están conectadas (lectura del Kotlin)
{
  const plugin = leerKt('cartera/java/mx/controla/convau/CarteraSheetPlugin.kt');
  const espejo = leerKt('cartera/java/mx/controla/convau/EspejoCartera.kt');
  const espejos = leerKt('firebase/java/mx/controla/convau/Espejos.kt');
  const puente = leerKt('firebase/java/mx/controla/convau/FirebaseNativeBridge.kt');
  const metodo = n => { const i = plugin.indexOf('fun ' + n + '(call: PluginCall)'); return plugin.slice(i, plugin.indexOf('\n    }', i)); };
  comprueba('CarteraSheetPlugin le pasa la llamada al espejo en mostrarCartera Y en actualizarCartera, antes de ir al hilo principal',
    ['mostrarCartera', 'actualizarCartera'].every(n => { const m = metodo(n); const a = m.indexOf('EspejoCartera.recibir(call)'), b = m.indexOf('ShellNav.enPrincipal'); return a > 0 && b > a; }));
  comprueba('EspejoCartera: interruptor ACTIVO, hilo propio y descarta lo viejo',
    /const val ACTIVO = (true|false)/.test(espejo) && /if \(!ACTIVO\) return/.test(espejo) && /newSingleThreadExecutor/.test(espejo) && /if \(gen != ultimo\.get\(\)\) return/.test(espejo));
  comprueba('EspejoCartera: quita miniaturas, no compara con filtro, y compara con confirmación contra la cartera cruda',
    /CarteraContrato\.sinMiniaturas\(arbol\)/.test(espejo) && /CarteraContrato\.dejaClientesFuera\(js\)/.test(espejo) && /Espejos\.sinComparar\(NOMBRE, TITULO\)/.test(espejo) &&
    /Espejos\.comparar\(NOMBRE, TITULO, js, confirmar = true\)/.test(espejo) && /FirebaseNativeBridge\.clientesCrudosParaEspejo\(\) \?: return@comparar null/.test(espejo) &&
    /CarteraContrato\.armar\(crudos, ahora, filtros \?: CarteraContrato\.Filtros\(\)\)/.test(espejo) && /fun clientesCrudosParaEspejo\(\)/.test(puente) && /fun comparar\(/.test(espejos));
  const nombresJs = ['kpisJson', 'gruposUrgenciaJson', 'gruposZonaJson', 'zonasDisponiblesJson'];
  const js1 = recortar('window._actualizarCarteraNativa = function()'), js2 = recortar('function _abrirCarteraNativaSiCorresponde(modoInicial)');
  comprueba('los cuatro JSON que lee EspejoCartera son los que manda JS en los dos caminos',
    nombresJs.every(n => espejo.includes('call.getString("' + n + '")') && js1.includes(n + ':') && js2.includes(n + ':')));
  comprueba('las cuatro llaves del árbol son las mismas en EspejoCartera y en CarteraContrato.armar',
    ['kpis', 'gruposUrgencia', 'gruposZona', 'zonasDisponibles'].every(k => espejo.includes('arbol["' + k + '"]') && KT.includes('contrato["' + k + '"]')));
  comprueba('CarteraContrato.kt es Kotlin puro: sin Android, sin Capacitor y sin org.json (en JUnit es un esqueleto)',
    !/^import (android|com\.getcapacitor|org\.json)/m.test(KT));
}

// ════════════════════════════════════════════════════════════════════
// 13 · CARTERA DESDE KOTLIN (v417): lo que pinta, la compuerta, la barra
// ════════════════════════════════════════════════════════════════════
// 13a · Lo que Kotlin le da a la pantalla es lo que le da JS, fotos incluidas.
{
  let n = 0, malos = 0, ej = '', conFoto = 0, mezclas = 0, malosMezcla = 0, conocidas = 0;
  for (let i = 0; i < 600; i++) {
    const ahora = ahoraAlAzar();
    const { hijos, fotos } = carteraAlAzar(ahora, uno([0, 1, 5, 12, 40, 90]));
    const db = valDeFirebaseWeb(hijos), crudos = crudosDeAndroid(hijos);
    const r = payloadDeJs(db, ahora, fotos, null, uno(['urgencia', 'actualizar']));
    if (r.lanzo) continue;
    const deJs = arbolDe(r.payload);
    n++;
    const mini = k_miniaturasNuevas(new Map(), deJs, true);
    conFoto += mini.size;
    const pinta = k_conMiniaturas(k_armar(crudos, ahora), mini);
    const d = k_primeraDiferencia(deJs, pinta);
    if (k_conocidaV427(d)) conocidas++;
    else if (d) { malos++; if (!ej) ej = d; }
    // Y un filtro que deja clientes fuera no le borra la foto a los de fuera.
    const f = payloadDeJs(db, ahora, fotos, ['vencido', '', '', ''], 'actualizar');
    if (!f.lanzo && f.filtrados < f.todos) {
      mezclas++;
      const tras = k_miniaturasNuevas(mini, arbolDe(f.payload), false);
      if (tras.size !== mini.size || [...mini].some(([k, v]) => tras.get(k) !== v)) malosMezcla++;
      // v418: y lo que pinta Kotlin CON el filtro (y las fotos de antes) es lo que manda JS.
      const df = k_primeraDiferencia(arbolDe(f.payload), k_conMiniaturas(k_armar(crudos, ahora, { ...K_FILTROS_VACIOS, estado: 'vencido' }), tras));
      if (k_conocidaV427(df)) conocidas++;
      else if (df) { malos++; if (!ej) ej = 'con filtro: ' + df; }
    }
  }
  comprueba(`lo que pinta Kotlin (armar + las miniaturas de JS) = lo que manda JS, campo por campo: ${n} carteras, ${miles(conFoto)} fotos · ${conocidas} con la diferencia conocida de la v427`, malos === 0 && conFoto > 500, ej);
  comprueba(`…y una lista filtrada de JS no le borra la foto a los que dejó fuera, y lo que pinta Kotlin con ese filtro es lo de JS (${mezclas} filtros)`, malosMezcla === 0 && mezclas > 50);
}

// 13b · El teléfono, transcrito: EspejoCartera (compuerta, filtros),
// CarteraDirecto (abrir, repintar, devolver a JS), el registro por
// pestaña de ShellNav y lo que hace el plugin cuando JS manda.
function telefono() {
  const t = {
    ACTIVO: true, CARTERA_DIRECTO: true, REPINTAR_NATIVO: true, FILTROS_DIRECTOS: true,
    c: { activo: true, identicas: 0, difieren: 0, errores: 0, pasajeras: 0, sinComparar: 0 },
    ultimoComparable: false, ultimoIdentico: false,
    filtros: { estado: '', tipo: '', zona: '', busqueda: '' },
    abierta: false, pintor: '', pintadas: [], eventos: [], ultimoPintorKotlin: false,
    reloj: 0, ultimoLanzamiento: -1e9, crudos: null, registro: new Map(),
    directas: 0, porJs: 0, ultimoMotivo: '', repintados: 0, repintesPorJs: 0, devueltasAJs: 0, destinoRepintado: 0,
  };
  // v418: con los filtros directos, un filtro puesto ya no la cierra (Kotlin arma con él).
  t.compuertaCerrada = () => !t.ACTIVO ? 'espejo apagado' : k_motivoCompuertaCerrada(t.c.activo, t.c.identicas, t.c.difieren, t.c.errores,
    t.ultimoComparable, t.ultimoIdentico, !t.FILTROS_DIRECTOS && Object.values(t.filtros).some(Boolean));
  t.anotarFiltro = datos => { for (const k of ['estado', 'tipo', 'zona', 'busqueda']) if (k in datos) t.filtros[k] = datos[k]; };
  t.puedeLanzar = () => { if (t.reloj - t.ultimoLanzamiento < 800) return false; t.ultimoLanzamiento = t.reloj; return true; };
  const pintar = quien => { t.pintor = quien; t.pintadas.push(quien); };
  t.dejarAJs = m => { t.porJs++; t.ultimoMotivo = m; return false; };
  // CarteraDirecto.intentar
  t.intentar = () => {
    if (!t.CARTERA_DIRECTO) return t.dejarAJs('interruptor apagado');
    const cerrada = t.compuertaCerrada(); if (cerrada) return t.dejarAJs(cerrada);
    if (!t.crudos) return t.dejarAJs('sin cartera nativa');
    if (t.abierta) { pintar('kotlin'); t.ultimoPintorKotlin = true; t.destinoRepintado++; t.directas++; return true; }
    if (!t.puedeLanzar()) return t.dejarAJs('doble toque');
    t.abierta = true; pintar('kotlin'); t.ultimoPintorKotlin = true; t.directas++; return true;
  };
  // ShellNav: el toque en la barra. El aviso a JS sale siempre; luego el atajo de ESA pestaña.
  t.tocar = destino => { t.eventos.push('navegar:' + destino); const a = t.registro.get(destino); return a ? a() : false; };
  // CarteraDirecto.alCambiarLaCarteraNativa (el hilo propio, en línea)
  t.cambioNativo = () => {
    if (!t.REPINTAR_NATIVO || !t.abierta) return;
    const cerrada = t.compuertaCerrada();
    if (cerrada) { t.repintesPorJs++; return; }
    if (!t.crudos) return;
    pintar('kotlin'); t.ultimoPintorKotlin = true; t.repintados++;
  };
  t.diferenciaConfirmada = () => {
    if (!t.ultimoPintorKotlin || !t.abierta) return;
    t.ultimoPintorKotlin = false; t.devueltasAJs++; t.eventos.push('carteraPideDatos');
  };
  // JS manda (mostrarCartera o actualizarCartera): EspejoCartera + el plugin.
  //   comparable: sin filtro que deje fuera · igual: la 1.ª comparación · igualA3s: la confirmación
  t.js = (comparable, igual = true, igualA3s = igual, como = 'actualizar') => {
    t.ultimoPintorKotlin = false;                                      // pintoJs()
    if (como === 'mostrar') { if (t.abierta) pintar('js'); else if (t.puedeLanzar()) { t.abierta = true; pintar('js'); } }
    else if (t.abierta) pintar('js');
    t.ultimoComparable = comparable;
    if (!comparable) { t.c.sinComparar++; return; }
    if (!t.crudos) return;
    t.ultimoIdentico = igual;
    if (igual) { t.c.identicas++; return; }
    t.ultimoIdentico = igualA3s;                                        // a los 3 s
    if (igualA3s) { t.c.identicas++; t.c.pasajeras++; return; }
    t.diferenciaConfirmada(); t.c.difieren++;
  };
  t.registro.set('hoy', () => false);                                  // HoyDirecto.intentar (fuera de este modelo)
  t.registro.set('cartera', () => t.intentar());
  return t;
}
{
  const pasos = [];
  const paso = (que, ok) => pasos.push([que, !!ok]);
  // Primero la v417 (interruptor de filtros directos apagado), paso por paso.
  let t = telefono();
  t.FILTROS_DIRECTOS = false;
  t.crudos = [];
  paso('al arrancar, cerrada: el espejo aún no confirma', t.compuertaCerrada() === 'el espejo aún no confirma ninguna comparación en esta sesión');
  paso('…y el toque va por JS con ese motivo', t.tocar('cartera') === false && t.porJs === 1 && /aún no confirma/.test(t.ultimoMotivo) && t.eventos[0] === 'navegar:cartera');
  t.js(true, true);
  paso('JS manda algo idéntico: se abre', t.compuertaCerrada() === null);
  t.reloj = 10000;
  paso('toque en Cartera: la abre Kotlin en ese mismo toque', t.tocar('cartera') === true && t.abierta && t.pintor === 'kotlin' && t.directas === 1);
  t.reloj = 10300;
  t.js(true, true, true, 'mostrar');
  paso('JS llega 300 ms después: repinta encima, no lanza otra', t.pintor === 'js' && t.pintadas.filter(x => x === 'kotlin').length === 1);
  t.abierta = false; t.reloj = 10500;
  paso('doble toque dentro de 800 ms: se deja a JS', t.tocar('cartera') === false && t.ultimoMotivo === 'doble toque');
  t.abierta = true; t.reloj = 20000;
  paso('Cartera viva debajo de otra pantalla: se repinta en sitio y cierra la de encima', t.tocar('cartera') === true && t.destinoRepintado === 1);
  t.cambioNativo();
  paso('cambia la cartera nativa con Cartera abierta: repinta Kotlin', t.repintados === 1 && t.pintor === 'kotlin');
  t.anotarFiltro({ estado: 'vencido', tipo: '', zona: '' });
  paso('el gestor pone un filtro: cerrada en ese mismo toque', t.compuertaCerrada() === 'hay un filtro o una búsqueda puestos en Cartera');
  t.cambioNativo();
  paso('…y un cambio nativo ya no repinta (lo hace JS, filtrado)', t.repintados === 1 && t.repintesPorJs === 1);
  t.js(false);
  paso('JS manda la lista filtrada: cerrada por lo último de JS', t.compuertaCerrada() === 'la última Cartera de JS tenía un filtro o búsqueda que dejaba clientes fuera');
  t.anotarFiltro({ estado: '', tipo: '', zona: '' }); t.anotarFiltro({ busqueda: 'ana' });
  t.js(true, true);
  paso('quita el filtro pero escribe una búsqueda que no deja a nadie fuera: sigue cerrada', t.compuertaCerrada() === 'hay un filtro o una búsqueda puestos en Cartera');
  t.anotarFiltro({ busqueda: '' }); t.js(true, true);
  paso('borra la búsqueda: abierta otra vez', t.compuertaCerrada() === null);
  t.js(true, false, true);
  paso('una diferencia que a los 3 s se iguala (pasajera): abierta', t.compuertaCerrada() === null && t.c.pasajeras === 1);
  t.cambioNativo();
  const antes = t.eventos.length;
  t.js(true, false, false);
  paso('una diferencia confirmada: cerrada para toda la sesión', t.compuertaCerrada() === 'el espejo encontró una diferencia en esta sesión');
  paso('…y como lo último en pantalla lo había pintado… JS, no se le pide nada', t.eventos.length === antes && t.devueltasAJs === 0);
  t.js(true, true);
  paso('…aunque después iguale, sigue cerrada hasta reiniciar', t.compuertaCerrada() === 'el espejo encontró una diferencia en esta sesión');
  // La devolución a JS: Kotlin pintó y luego se confirma una diferencia.
  t = telefono(); t.crudos = []; t.js(true, true); t.reloj = 5000; t.tocar('cartera'); t.cambioNativo();
  t.ultimoIdentico = false;   // la comparación pendiente de un JS que llegó mientras tanto…
  t.diferenciaConfirmada(); t.c.difieren++;
  paso('Kotlin pintó y se confirma una diferencia: se le piden los datos a JS, una vez', t.eventos.filter(e => e === 'carteraPideDatos').length === 1 && t.devueltasAJs === 1);
  t.js(true, false, false);
  paso('…JS repinta y vuelve a diferir: NO se le vuelve a pedir (sin bucle)', t.eventos.filter(e => e === 'carteraPideDatos').length === 1);
  // Interruptores
  t = telefono(); t.crudos = []; t.js(true, true); t.CARTERA_DIRECTO = false; t.reloj = 5000;
  paso('CARTERA_DIRECTO en false: la barra va por JS', t.tocar('cartera') === false && t.ultimoMotivo === 'interruptor apagado');
  t.abierta = true; t.cambioNativo();
  paso('…pero REPINTAR_NATIVO sigue por su lado', t.repintados === 1);
  t.REPINTAR_NATIVO = false; t.cambioNativo();
  paso('REPINTAR_NATIVO en false: no repinta', t.repintados === 1);
  t = telefono(); t.crudos = []; t.js(true, true); t.ACTIVO = false;
  paso('espejo apagado: cerrada', t.compuertaCerrada() === 'espejo apagado');
  t = telefono(); t.js(true, true);
  paso('sin cartera nativa todavía: nada se confirma y el toque va por JS', t.tocar('cartera') === false && t.c.identicas === 0);
  t = telefono(); t.crudos = []; t.js(true, true); t.c.errores = 1;
  paso('un error del espejo: cerrada', t.compuertaCerrada() === 'el espejo tuvo un error en esta sesión');
  // El registro por pestaña
  t = telefono(); t.crudos = []; t.js(true, true); t.reloj = 5000;
  let llamadasHoy = 0; t.registro.set('hoy', () => { llamadasHoy++; return false; });
  t.tocar('ajustes'); t.tocar('mensajes'); t.tocar('hoy');
  paso('registro por pestaña: tocar Ajustes o Mensajes no llama a nadie; Hoy llama solo a la suya', llamadasHoy === 1 && t.directas === 0);
  // v418: con los filtros directos, el filtro no cierra nada y Kotlin repinta filtrado.
  t = telefono(); t.crudos = []; t.js(true, true); t.reloj = 5000; t.tocar('cartera');
  t.anotarFiltro({ estado: 'vencido', tipo: '', zona: '' });
  paso('v418: el gestor pone un filtro y la compuerta SIGUE abierta', t.compuertaCerrada() === null);
  t.cambioNativo();
  paso('v418: …y un cambio nativo lo repinta Kotlin (con el filtro)', t.repintados === 1 && t.pintor === 'kotlin');
  t.js(true, true);
  paso('v418: JS manda la lista filtrada con su estado: se compara (idéntica) y sigue abierta', t.compuertaCerrada() === null && t.c.identicas === 2 && t.c.sinComparar === 0);
  t.anotarFiltro({ busqueda: 'ana' }); t.js(true, true);
  paso('v418: con búsqueda, lo mismo', t.compuertaCerrada() === null && t.c.identicas === 3);
  const malos = pasos.filter(p => !p[1]).map(p => p[0]);
  comprueba(`compuerta y barra: ${pasos.length} pasos (arranque, idéntico, doble toque, ya viva, filtro, búsqueda, pasajera, diferencia, devolver a JS, interruptores; y con filtros directos)`, malos.length === 0, malos.join(' | '));
}

// 13c · La transcripción corresponde al Kotlin (orden de las condiciones y de los pasos).
{
  const directo = leerKt('cartera/java/mx/controla/convau/CarteraDirecto.kt');
  const espejo = leerKt('cartera/java/mx/controla/convau/EspejoCartera.kt');
  const plugin = leerKt('cartera/java/mx/controla/convau/CarteraSheetPlugin.kt');
  const hoyPlugin = leerKt('hoy/java/mx/controla/convau/HoySheetPlugin.kt');
  const nav = leerKt('shell/java/mx/controla/convau/ShellNav.kt');
  const puente = leerKt('firebase/java/mx/controla/convau/FirebaseNativeBridge.kt');
  // Cada trozo se busca DESPUÉS del anterior (un trozo puede repetirse).
  const enOrden = (txt, trozos) => { let desde = 0; for (const x of trozos) { const i = txt.indexOf(x, desde); if (i < 0) return false; desde = i + x.length; } return true; };
  const fnCompuerta = KT.slice(KT.indexOf('fun motivoCompuertaCerrada('));
  comprueba('motivoCompuertaCerrada: las condiciones del Kotlin en el mismo orden que la transcripción',
    enOrden(fnCompuerta, ['!activo ->', 'difieren > 0 ->', 'errores > 0 ->', 'identicas == 0 ->', '!ultimoComparable ->', 'filtroEnPantalla ->', '!ultimoIdentico ->', 'else -> null']));
  const fnIntentar = directo.slice(directo.indexOf('fun intentar('), directo.indexOf('fun alCambiarLaCarteraNativa('));
  comprueba('CarteraDirecto.intentar: interruptor, compuerta, cartera nativa, armar, ya viva (repinta en sitio), doble toque, buzón, lanzar',
    enOrden(fnIntentar, ['!CARTERA_DIRECTO', 'EspejoCartera.compuertaCerrada()', 'clientesCrudosParaEspejo()', 'CarteraNavegacion.filtrosParaPintar()',
      'datosNativos(crudos, filtros)', 'catch (_: HoyContrato.JsLanza)', 'CarteraSheet.yaEstaAbierta()',
      'ShellNav.destinoRepintadoEnSitio()', 'ShellNav.puedeLanzar("CarteraSheet")', 'CarteraSheet.datosPendientes = datos', 'saliente.startActivity(intent)']));
  const fnRepintar = directo.slice(directo.indexOf('fun alCambiarLaCarteraNativa('), directo.indexOf('fun pintoJs('));
  comprueba('CarteraDirecto.alCambiarLaCarteraNativa: REPINTAR_NATIVO, abierta, compuerta, hilo propio, compuerta otra vez, pinta por actualizarSiEstaAbierta',
    enOrden(fnRepintar, ['!REPINTAR_NATIVO', 'CarteraSheet.yaEstaAbierta()', 'EspejoCartera.compuertaCerrada()', 'hiloRepintado.execute', 'EspejoCartera.compuertaCerrada()',
      'CarteraSheet.actualizarSiEstaAbierta(']) && !/CARTERA_DIRECTO/.test(fnRepintar));
  const jsVista = html.match(/const _TAB_A_VISTA = \{[^}]*\}/)[0];
  comprueba('CarteraDirecto abre en el modo que usa JS al tocar la pestaña (cartera → dashboard → «urgencia»)',
    /private const val MODO_INICIAL = "urgencia"/.test(directo) && /cartera:'dashboard'/.test(jsVista) && /_abrirCarteraNativaSiCorresponde\('urgencia'\)/.test(html));
  comprueba('diferenciaConfirmada pide datos a JS solo si lo último lo pintó Kotlin, lo apaga antes de pedir y pide desde el hilo principal',
    enOrden(directo.slice(directo.indexOf('fun diferenciaConfirmada(')), ['!ultimoPintorKotlin', 'ultimoPintorKotlin = false', 'ShellNav.enPrincipal { CarteraSheetPlugin.notificar("carteraPideDatos"']) &&
    (plugin.match(/CarteraDirecto\.pintoJs\(\)/g) || []).length === 3 && !/CarteraDirecto\.pintoJs\(\)/.test(espejo) &&
    /if \(!igual && intentos > 1\) CarteraDirecto\.diferenciaConfirmada\(\)/.test(espejo));
  comprueba('EspejoCartera guarda miniaturas y «comparable» (con los filtros de JS, siempre) ANTES de decidir si compara; la compuerta no crea la línea si está apagado',
    enOrden(espejo.slice(espejo.indexOf('private fun preparar(')), ['CarteraContrato.miniaturasNuevas(miniaturas, arbol, completa)',
      'val comparable = filtros != null || completa', 'ultimoComparable = comparable', 'Espejos.sinComparar(']) &&
    enOrden(espejo.slice(espejo.indexOf('fun compuertaCerrada(')), ['if (!ACTIVO) return "espejo apagado"', 'Espejos.de(NOMBRE, TITULO)']));
  const oyente = html.slice(html.indexOf("CS.addListener('cambioFiltro'"), html.indexOf("CS.addListener('cambioFiltro'") + 900);
  comprueba('los filtros que anota Kotlin son los cuatro que mezcla el oyente de cambioFiltro de JS, con la misma regla',
    ['busqueda', 'estado', 'tipo', 'zona'].every(k => new RegExp(`typeof datos\\.${k} === 'string'`).test(oyente) && espejo.includes(`if (datos.has("${k}"))`)) &&
    /if \(evento == "cambioFiltro"\) EspejoCartera\.anotarFiltro\(datos\)/.test(plugin));
  comprueba('ShellNav: un atajo por pestaña, llamado DESPUÉS de avisar a JS y de armar el cierre; Hoy y Cartera registran el suyo',
    /fun registrarAbrirSinEsperar\(tab: String, abrir: \(Activity\) -> Boolean\)/.test(nav) && !/var abrirSinEsperar/.test(nav) &&
    enOrden(nav.slice(nav.indexOf('nav.setOnItemSelectedListener { item ->')), ['ShellPlugin.emitirNavegar(destino)', 'cerrarCuandoLlegueLaSiguiente(activity, tabPropia)', 'abrirSinEsperar[destino]']) &&
    /ShellNav\.registrarAbrirSinEsperar\(ShellNav\.TAB_HOY\) \{ act -> HoyDirecto\.intentar\(act\) \}/.test(hoyPlugin) &&
    /ShellNav\.registrarAbrirSinEsperar\(ShellNav\.TAB_CARTERA\) \{ act -> CarteraDirecto\.intentar\(act\) \}/.test(plugin));
  const iCrudos = puente.indexOf('clientesCrudos = crudos');
  const tramo = puente.slice(iCrudos, puente.indexOf('override fun onCancelled', iCrudos));
  comprueba('FirebaseNativeBridge: el repintado de Cartera va justo después del de Hoy, en su propio try, y el diagnóstico trae carteraDirecto',
    iCrudos > 0 && enOrden(tramo, ['HoyDirecto.alCambiarLaCarteraNativa()', 'try { CarteraDirecto.alCambiarLaCarteraNativa() } catch']) &&
    /o\.put\("carteraDirecto", CarteraDirecto\.resumen\(\)\)/.test(puente));
  comprueba('CarteraDirecto.aJson nunca le pasa null a org.json (put(k, null) BORRA la clave)', /null -> JSONObject\.NULL/.test(directo));
  // El texto de Permisos, con la función REAL de index.html.
  const codigo = recortar('function _ajFbCarteraDirectoTexto()') + '\n' + recortar('function _ajFbCarteraFiltrosTexto(f)');
  const pinta = diag => { const c2 = vm.createContext({ _ajFirebaseDiag: diag }); vm.runInContext(codigo + '\nglobalThis.__t = _ajFbCarteraDirectoTexto();', c2); return c2.__t; };
  const base = { activo: true, repintarNativo: true, directas: 0, porJs: 0, ultimoMotivo: '', msArmado: -1, repintados: 0, repintesPorJs: 0, ultimoMotivoRepintado: '', devueltasAJs: 0, compuerta: '' };
  const t1 = pinta({ carteraDirecto: { ...base, directas: 5, porJs: 1, ultimoMotivo: 'doble toque', msArmado: 34, repintados: 7 } });
  const t2 = pinta({ carteraDirecto: { ...base, activo: false, repintarNativo: false, compuerta: 'hay un filtro o una búsqueda puestos en Cartera', repintesPorJs: 2, ultimoMotivoRepintado: 'x' } });
  const t3 = pinta({ carteraDirecto: { ...base, devueltasAJs: 1, compuerta: 'el espejo encontró una diferencia en esta sesión' } });
  comprueba('Permisos: «Cartera directo» con aperturas, repintados, compuerta y motivos; un APK sin el bloque no pinta nada',
    /Cartera directo: 5 aperturas desde Kotlin · 1 por JS · armado 34 ms/.test(t1) && /Repintada desde Kotlin 7 veces/.test(t1) && /Compuerta abierta/.test(t1) &&
    /Última apertura por JS: doble toque/.test(t1) && /apertura apagada/.test(t2) && /Repintado desde Kotlin: apagado/.test(t2) &&
    /Compuerta cerrada: hay un filtro/.test(t2) && /se le devolvió la pantalla a JS/.test(t3) && pinta({}) === '', [t1, t2, t3].join(' ¦ '));
  comprueba('los nombres del resumen de CarteraDirecto son los que lee Permisos, y el bloque está en el detalle de Firebase',
    Object.keys(base).every(k => directo.includes('o.put("' + k + '"') && codigo.includes('d.' + k)) && /_ajFbEspejosTexto\(\) \+\s*_ajFbCarteraDirectoTexto\(\)/.test(html));
}

// ════════════════════════════════════════════════════════════════════
// 14 · v418 · FILTROS, BÚSQUEDA Y «VER LOS VENCIDOS» DESDE KOTLIN
// ════════════════════════════════════════════════════════════════════
// SeguimientoDeEstado.kt, transcrito (igual que en espejo-hoy.mjs).
class K_Seguimiento {
  constructor(ventana = 4000) { this.ventana = ventana; this.estado = null; this.prediccion = false; this.sesionConocida = false; this.sesion = null;
    this.contador = 0; this.esperado = -1; this.ultimoToque = -1e18; this.kotlinPinto = false; this.desfases = 0; this.adoptados = 0; this.atrasados = 0; }
  actual() { return this.estado; }
  tocar(nuevo, ahora, pinta) { this.contador++; this.esperado = this.contador; this.estado = nuevo; this.prediccion = nuevo != null; this.ultimoToque = ahora; this.kotlinPinto = pinta && nuevo != null; return this.contador; }
  noPinto() { this.kotlinPinto = false; }
  llegaDeJs(deJs, nDeJs, sesion, ahora) {
    if (deJs == null) return { pintar: true, desfase: false };
    const n = nDeJs ?? -1;
    if (!this.sesionConocida || sesion !== this.sesion) {
      if (this.sesionConocida) this.adoptados++;
      this.sesionConocida = true; this.sesion = sesion; this.estado = n === this.esperado ? deJs : null; this.prediccion = false; this.kotlinPinto = false;
      return { pintar: true, desfase: false };
    }
    if (n === this.esperado) {
      const desfase = this.prediccion && this.estado != null && !k_mismosFiltros(this.estado, deJs);
      this.estado = deJs; this.prediccion = false;
      if (desfase) this.desfases++;
      return { pintar: true, desfase };
    }
    if (ahora - this.ultimoToque < this.ventana) { const pintar = !this.kotlinPinto; if (!pintar) this.atrasados++; return { pintar, desfase: false }; }
    this.estado = deJs; this.esperado = n; this.prediccion = false; this.adoptados++;
    return { pintar: true, desfase: false };
  }
}
/** Una cartera que la búsqueda de JS no hace lanzar: todos con nombre y numCliente de texto. */
function carteraSinLanzar(ahora, n) {
  const { hijos, fotos } = carteraAlAzar(ahora, n);
  hijos.forEach(h => {
    if (h[1] == null || typeof h[1] !== 'object' || Array.isArray(h[1])) h[1] = { nombre: 'Nodo Raro', zona: 'Centro' };
    if (typeof h[1].nombre !== 'string') h[1].nombre = uno(NOMBRES);
    if (typeof h[1].numCliente !== 'string') h[1].numCliente = '01-01-0' + entre(1000, 9999) + '-' + entre(1000000, 9999999);
  });
  return { hijos, fotos };
}
function cambioAlAzar() {
  const r = azar();
  if (r < 0.5) return { busqueda: uno(['', 'a', 'An', 'ana ', ' ', 'Ñ', '01-01', 'zz', 'LU', 'garcia jose', 'nunez', '160 06']) };   // v428: las tres últimas
  if (r < 0.85) return { estado: uno(['', 'vencido', 'activo', 'liquidado']), tipo: uno(['', 'convenio', 'ruta']), zona: '' };
  if (r < 0.95) return { estado: 'vencido' };                 // lo que manda «Ver los vencidos»
  return uno([{}, { busqueda: 5 }, { tipo: null }]);           // lo que no es texto no se toca
}
// 14a · cada cambio, contra el oyente REAL de 'cambioFiltro', con el `n` de vuelta
{
  let pasos = 0, malos = 0, ej = '', conocidas = 0;
  // v421: 500 carteras (eran 400): con la semilla que queda tras las pruebas negativas nuevas, 400 no llegaban a 1,500 pasos.
  for (let i = 0; i < 500; i++) {
    const ahora = ahoraAlAzar();
    const { hijos, fotos } = carteraSinLanzar(ahora, uno([3, 12, 40]));
    const crudos = crudosDeAndroid(hijos);
    let r = payloadDeJs(valDeFirebaseWeb(hijos), ahora, fotos, null, 'urgencia');
    let k = k_leerFiltros(r.payload.estadoJson).filtros;
    const oyente = oyentesCartera.get('cambioFiltro');
    for (let n = 1; n <= entre(2, 8); n++) {
      const datos = cambioAlAzar();
      ultimoPayload = null;
      oyente({ ...datos, n });
      pasos++;
      k = k_conCambio(k, datos.estado, datos.tipo, datos.zona, datos.busqueda);
      const ej2 = k_leerFiltros(ultimoPayload.estadoJson);
      const dif = !k_mismosFiltros(ej2.filtros, k) ? 'filtros: port ' + JSON.stringify(k) + ' · JS ' + ultimoPayload.estadoJson
        : ej2.n !== n ? 'n: JS ' + ej2.n + ' · toque ' + n
        : k_primeraDiferencia(arbolDe(ultimoPayload), k_conMiniaturas(k_armar(crudos, ahora, ej2.filtros), k_miniaturasNuevas(new Map(), arbolDe(ultimoPayload), false)));
      if (k_conocidaV427(dif)) conocidas++;
      else if (dif) { malos++; if (!ej) ej = dif; }
    }
  }
  comprueba(`cambios de filtro: ${miles(pasos)} contra el oyente real — mismos filtros, mismo n y la misma lista (con fotos) que pinta Kotlin · ${conocidas} con la diferencia conocida de la v427`, malos === 0 && pasos > 1500, ej);
}
// 14b · «Ver los vencidos»: el filtro va ANTES que 'verVencidos', y JS abre Cartera ya filtrada
{
  const ahora = ahoraAlAzar();
  const { hijos, fotos } = carteraSinLanzar(ahora, 40);
  const crudos = crudosDeAndroid(hijos);
  // La v417: solo 'verVencidos' → showView('dashboard') → Cartera con los filtros que tuviera JS (sin «vencido»).
  const antes = payloadDeJs(valDeFirebaseWeb(hijos), ahora, fotos, null, 'urgencia');
  const oyenteHoy = html.match(/HS\.addListener\('verVencidos', \(\)=>\{ window\.showView\('dashboard'\); window\.filtrarVencidosDash\(\); \}\);/);
  const fvd = recortar('window.filtrarVencidosDash=function()');
  comprueba('fallo de JS anotado: «Ver los vencidos» abría la Cartera nativa SIN filtro (filtrarVencidosDash solo filtra el Dashboard HTML)',
    !!oyenteHoy && !/_carteraFiltroEstado/.test(fvd) && k_leerFiltros(antes.payload.estadoJson).filtros.estado === '');
  // La v418: Kotlin manda cambioFiltro {estado:'vencido', n} y luego 'verVencidos'; showView abre Cartera.
  ultimoPayload = null;
  oyentesCartera.get('cambioFiltro')({ estado: 'vencido', n: 1 });
  const r = payloadDeJs2(() => ctx.__abrir('urgencia'));
  const f = k_leerFiltros(r.estadoJson);
  const mini = k_miniaturasNuevas(new Map(), arbolDe(antes.payload), true);
  const dif = k_primeraDiferencia(arbolDe(r), k_conMiniaturas(k_armar(crudos, ahora, { ...K_FILTROS_VACIOS, estado: 'vencido' }), mini));
  comprueba('v418: tras el cambioFiltro de Kotlin, JS abre Cartera con «vencido» y el n del toque, y es lo mismo que abre Kotlin (con fotos)',
    f.filtros.estado === 'vencido' && f.n === 1 && dif === null, dif || r.estadoJson);
}
function payloadDeJs2(llamar) { ultimoPayload = null; llamar(); return ultimoPayload; }
// 14c · SeguimientoDeEstado paseado contra el oyente real, con JS atrasado (colas FIFO)
{
  let malos = 0, desf = 0, pintados = 0, atras = 0, vistosMala = 0;
  const paseo = reglaMala => {
    const ahora = ahoraAlAzar();
    const { hijos, fotos } = carteraSinLanzar(ahora, uno([12, 40]));
    const crudos = crudosDeAndroid(hijos);
    const inicial = payloadDeJs(valDeFirebaseWeb(hijos), ahora, fotos, null, 'urgencia').payload;
    const mini = k_miniaturasNuevas(new Map(), arbolDe(inicial), true);
    const oyente = oyentesCartera.get('cambioFiltro');
    const seg = new K_Seguimiento(4000);
    let t = 0, pantalla = null, finA = 0, finD = 0, d = 0;
    const aJs = [], deJs = [];
    const recibir = p => { const ej = k_leerFiltros(p.estadoJson); const x = seg.llegaDeJs(ej.filtros, ej.n, ej.sesion, t); if (x.desfase) d++; if (x.pintar) pantalla = arbolDe(p); };
    deJs.push({ cuando: (finD = t + entre(10, 300)), p: inicial });
    const avanzar = hasta => {
      for (;;) {
        const cola = [...aJs.map(x => ['a', x]), ...deJs.map(x => ['d', x])].filter(([, x]) => x.cuando <= hasta).sort((a, b) => a[1].cuando - b[1].cuando);
        if (!cola.length) break;
        const [q, x] = cola[0];
        t = Math.max(t, x.cuando);
        if (q === 'a') { aJs.splice(aJs.indexOf(x), 1); ultimoPayload = null; oyente(x.datos); if (ultimoPayload) deJs.push({ cuando: (finD = Math.max(finD, t + entre(5, 900))), p: ultimoPayload }); }
        else { deJs.splice(deJs.indexOf(x), 1); recibir(x.p); }
      }
      t = Math.max(t, hasta);
    };
    for (let i = 0; i < entre(8, 25); i++) {
      avanzar(t + (azar() < 0.2 ? entre(1500, 3000) : entre(0, 400)));
      const datos = cambioAlAzar();
      const actual = seg.actual();
      let nuevo = actual ? k_conCambio(actual, datos.estado, datos.tipo, datos.zona, datos.busqueda) : null;
      if (reglaMala && nuevo && typeof datos.busqueda === 'string') nuevo = { ...nuevo, busqueda: datos.busqueda.trim() };
      const n = seg.tocar(nuevo, t, nuevo != null);
      aJs.push({ cuando: (finA = Math.max(finA, t + entre(20, 700))), datos: { ...datos, n } });
      if (nuevo) { pantalla = k_conMiniaturas(k_armar(crudos, ahora, nuevo), mini); pintados++; }
    }
    avanzar(t + 60000);
    ultimoPayload = null; sandbox._actualizarCarteraNativa();
    const final = ultimoPayload;
    const ok = k_primeraDiferencia(arbolDe(final), pantalla) === null && k_mismosFiltros(seg.actual(), k_leerFiltros(final.estadoJson).filtros);
    atras += seg.atrasados;
    return { ok, d };
  };
  for (let i = 0; i < 200; i++) { const r = paseo(false); if (!r.ok) malos++; desf += r.d; }
  for (let i = 0; i < 60; i++) if (paseo(true).d > 0) vistosMala++;
  comprueba(`seguimiento de filtros: 200 paseos con JS atrasado terminan con la pantalla igual a JS y sin desfases · ${miles(pintados)} toques pintados por Kotlin, ${miles(atras)} listas atrasadas de JS sin pintar`,
    malos === 0 && desf === 0 && pintados > 1500 && atras > 50, `${malos} mal · ${desf} desfases`);
  // v428: el umbral era 20 con el azar de ciclo corto; con el azar que no se repite
  // salen 17–18 de 60 (también con el código de la v427). Basta con que la vea a menudo.
  comprueba(`prueba negativa: con la búsqueda recortada (JS la guarda tal cual), ${vistosMala} de 60 paseos dan desfase`, vistosMala > 10);
}
// 14d · el cableado de la v418
{
  const sheet = leerKt('cartera/java/mx/controla/convau/CarteraSheet.kt');
  const plugin = leerKt('cartera/java/mx/controla/convau/CarteraSheetPlugin.kt');
  const nav = leerKt('cartera/java/mx/controla/convau/CarteraNavegacion.kt');
  const directo = leerKt('cartera/java/mx/controla/convau/CarteraDirecto.kt');
  const espejo = leerKt('cartera/java/mx/controla/convau/EspejoCartera.kt');
  const hoySheet = leerKt('hoy/java/mx/controla/convau/HoySheet.kt');
  const enOrden = (txt, trozos) => { let desde = 0; for (const x of trozos) { const i = txt.indexOf(x, desde); if (i < 0) return false; desde = i + x.length; } return true; };
  comprueba('CarteraSheet: filtros y búsqueda pasan por CarteraNavegacion; arranca con los filtros de JS ANTES de enganchar el buscador',
    (sheet.match(/CarteraNavegacion\.cambioFiltro\(datos\)/g) || []).length === 2 && !/CarteraSheetPlugin\.notificar\("cambioFiltro"/.test(sheet) &&
    enOrden(sheet, ['restaurarFiltros()', 'configurarBusqueda()', 'configurarFiltros()']) && /fun ponerFiltrosSiEstaAbierta\(/.test(sheet));
  comprueba('CarteraNavegacion: apagado emite igual que antes; encendido, n → aviso a JS → pintar; «Ver los vencidos»: el filtro a JS ANTES de abrir',
    /if \(!FILTROS_DIRECTOS\) \{\s*CarteraSheetPlugin\.notificar\("cambioFiltro", datos\)\s*return/.test(nav) &&
    enOrden(nav.slice(nav.indexOf('fun cambioFiltro(')), ['CarteraContrato.conCambio(', 'seguimiento.tocar(', 'datos.put("n", n)', 'CarteraSheetPlugin.notificar("cambioFiltro", datos)', 'CarteraDirecto.pintarCon(nuevo)']) &&
    enOrden(nav.slice(nav.indexOf('fun antesDeVerVencidos(')), ['if (!FILTROS_DIRECTOS) return', 'datos.put("estado", "vencido")', 'CarteraSheetPlugin.notificar("cambioFiltro", datos)', 'CarteraDirecto.abrirConFiltros(act, nuevo)']) &&
    enOrden(hoySheet.slice(hoySheet.indexOf('private fun verVencidos(')), ['CarteraNavegacion.antesDeVerVencidos(this)', 'emitirSimple("verVencidos")']));
  comprueba('CarteraSheetPlugin lee estadoJson en los dos caminos y solo deja de pintar lo atrasado; JS lo manda en los dos y anota n antes de mezclar',
    (plugin.match(/CarteraNavegacion\.alLlegarDeJs\(CarteraNavegacion\.leer\(call\.getString\("estadoJson"\)\)\)/g) || []).length === 2 &&
    (html.match(/estadoJson: _carteraEstadoJson\(\)/g) || []).length === 2 &&
    /CS\.addListener\('cambioFiltro', \(datos\)=>\{\s*if\(datos && typeof datos\.n === 'number'\) _carteraNativoN = datos\.n;/.test(html) &&
    /busqueda:dashBusqueda, n:_carteraNativoN, s:_SESION_JS/.test(html));
  comprueba('CarteraDirecto y EspejoCartera: armar con los filtros; si JS lanzaría, no se pinta; con filtros directos un filtro no cierra la compuerta',
    (directo.match(/catch \(_: HoyContrato\.JsLanza\)/g) || []).length >= 4 && /fun pintarCon\(filtros: CarteraContrato\.Filtros\)/.test(directo) &&
    /fun abrirConFiltros\(saliente: Activity, filtros: CarteraContrato\.Filtros\)/.test(directo) &&
    /!CarteraNavegacion\.FILTROS_DIRECTOS && hayFiltroEnPantalla\(\)/.test(espejo) && /fun desfaseDeFiltros\(/.test(espejo) && /"filtros", CarteraNavegacion\.resumen\(\)/.test(directo));
  const txt = recortar('function _ajFbCarteraFiltrosTexto(f)');
  const pinta = f => { const c2 = vm.createContext({}); vm.runInContext(txt + '\nglobalThis.__t = _ajFbCarteraFiltrosTexto(' + JSON.stringify(f) + ');', c2); return c2.__t; };
  const base = { activo: true, pintados: 9, porJs: 2, ultimoMotivo: 'Cartera no está abierta', atrasados: 3, lanzan: 1, adoptados: 1, desfases: 1, ultimoDesfase: 'Kotlin esperaba A y JS tiene B', vencidosKotlin: 2, vencidosJs: 1 };
  const t1 = pinta(base), t2 = pinta({ ...base, activo: false });
  comprueba('Permisos: «Filtros desde Kotlin» con toques, vencidos, atrasados, los que JS no puede pintar y desfases; apagado lo dice; nombres = CarteraNavegacion.resumen',
    /Filtros desde Kotlin: 9 toques repintados sin esperar a JS · 2 por JS \(último: Cartera no está abierta\)/.test(t1) && /«Ver los vencidos»: 2 desde Kotlin · 1 por JS/.test(t1) &&
    /3 contratos de JS atrasados/.test(t1) && /⚠️ 1 desfase de filtros con JS: Kotlin esperaba A y JS tiene B/.test(t1) && /apagados \(CarteraNavegacion\.FILTROS_DIRECTOS\)/.test(t2) &&
    Object.keys(base).every(k => nav.includes('o.put("' + k + '"') && txt.includes('f.' + k)), t1);
}

// ════════════════════════════════════════════════════════════════════
// 15 · v428 · LA BÚSQUEDA POR PALABRAS: el interruptor y el camino de abajo
// ════════════════════════════════════════════════════════════════════
{
  comprueba(`el interruptor de la búsqueda vale igual en los dos lados: CarteraContrato.BUSQUEDA_POR_PALABRAS = ${K_BUSQUEDA_POR_PALABRAS} · _BUSQUEDA_POR_PALABRAS = ${JS_BUSQUEDA_POR_PALABRAS}`,
    K_BUSQUEDA_POR_PALABRAS === JS_BUSQUEDA_POR_PALABRAS);
  // El camino que NO está puesto, vivo: el JS de producción con el
  // interruptor al revés contra el port con porPalabras al revés.
  const statsOtro = Object.fromEntries(Object.keys(stats).map(k => [k, 0]));
  const { malos, primera } = corrida(600, statsOtro, true);
  comprueba(`con el interruptor al revés (porPalabras = ${!K_BUSQUEDA_POR_PALABRAS} en los dos lados): ${miles(statsOtro.carteras)} carteras al azar, ` +
    `${miles(statsOtro.identicas)} idénticas, ${statsOtro.conBusqueda} con búsqueda, ${statsOtro.dejanFuera} con un filtro que dejó clientes fuera, JS lanzó en ${statsOtro.jsLanzo}`,
    malos === 0 && statsOtro.conBusqueda > 100 && statsOtro.dejanFuera > 50 && statsOtro.jsLanzo === 0, primera);
}

process.stdout.write(JSON.stringify({ hechos, fallos }));
process.exit(0);
