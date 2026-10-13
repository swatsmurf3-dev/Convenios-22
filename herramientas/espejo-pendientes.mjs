#!/usr/bin/env node
/**
 * espejo-pendientes.mjs — la campana, los paneles y los avisos de
 * compromisos, sin compilar (v418)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * PendientesContrato.kt arma del lado nativo lo mismo que arma
 * www/compromisos.js para:
 *
 *   · la campana y el panel del día   refrescarCampana() → setPendientes({n, panelJson})
 *   · los pendientes de un cliente    _datosFicha(k)     → abrir/actualizarPendientesCliente
 *   · los avisos por compromiso       reprogramarAvisos() → LocalNotifications.schedule
 *
 * Kotlin no se puede ejecutar aquí, así que este archivo:
 *
 *   1. TRANSCRIBE PendientesContrato.kt (y lo que usa de FichaContrato,
 *      HoyContrato y EspejoArbol) a JS, línea por línea: funciones k_*.
 *      La tabla de colación se LEE de HoyContrato.kt, no se copia.
 *   2. EJECUTA el compromisos.js REAL —el archivo entero, en un `vm`, con
 *      Capacitor simulado— con el reloj fijo, y con las dos funciones de
 *      index.html que hacen falta recortadas del archivo:
 *      _fbComoQueda (lo que da snap.val() del SDK web) y _espejoNativo.
 *   3. Compara árbol contra árbol, con el comparador transcrito, sobre
 *      miles de escenarios al azar con trampas y en tres zonas horarias:
 *      Monterrey (la de campo), UTC (la del CI) y Matamoros (horario de
 *      verano: la hora que no existe y la que existe dos veces).
 *      El nodo llega a Kotlin como lo da Firebase Android: HashMap SIN
 *      orden (aquí, un Map barajado) y lista con huecos null.
 *
 * Y además, que lo que agrega la v418 a compromisos.js no cambia la
 * conducta (va rotulado; aquí se quita y se compara):
 *
 *   · el espejo de los avisos dice exactamente lo que se programa;
 *   · sin Campana.configurarAvisos, con {activo:false}, con el puente
 *     roto, rechazando o lento (> 1 s), LocalNotifications recibe las
 *     MISMAS llamadas que antes de la v418;
 *   · con {activo:true} JS no programa nada: solo cancela lo suyo;
 *   · 'avisosCompromisosTomados' cancela lo de JS (y solo ids >= 10000);
 *   · 'pendientesPideDatos' vuelve a mandar la campana y el cliente;
 *   · setPendientes lleva datosListos (false antes del primer onValue).
 *
 * Y que el caso fijo de PendientesContratoTest.kt es el que imprime
 * --junit, y que las piezas nativas están conectadas con los nombres que
 * usa JS (métodos, eventos, textos de los avisos, la URL del timbre, el
 * grupo de las notificaciones, los interruptores).
 *
 * LO QUE NO VE
 * ------------
 * El Kotlin en sí: eso lo prueba PendientesContratoTest en el CI con los
 * esperados que salen de aquí. Y lo que ve cada SDK de Firebase: eso
 * solo lo dice el espejo del teléfono (Ajustes → Permisos).
 *
 * Uso:  node herramientas/espejo-pendientes.mjs            (3 zonas × 1,500 escenarios)
 *       node herramientas/espejo-pendientes.mjs --junit    (imprime el caso fijo de PendientesContratoTest)
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(AQUI), '..');
const ZONAS = ['America/Monterrey', 'UTC', 'America/Matamoros'];
const ESCENARIOS = 1500;
const leer = (...r) => readFileSync(join(RAIZ, ...r), 'utf8');
const html = leer('www', 'index.html');
const FUENTE_CMP = leer('www', 'compromisos.js');
const KT = (...r) => leer('native-plugins', ...r);
const NUCLEO = f => KT('nucleo', 'java', 'mx', 'controla', 'convau', f);
const TEST = ['native-plugins', 'nucleo', 'test', 'mx', 'controla', 'convau', 'PendientesContratoTest.kt'];

const REAL_DATE = Date;
const MS_DIA = 86400000;

// ════════════════════════════════════════════════════════════════════
// LADO KOTLIN — transcripción de PendientesContrato.kt
// ════════════════════════════════════════════════════════════════════
// Valores como los da Firebase Android: un Map de JS es un Map de
// Kotlin (sin orden), un arreglo es una List, y números, textos y
// booleanos. La zona es la del proceso (TZ=…): cada zona corre en su
// propio proceso hijo, y TimeZone.getOffset(ms) es el desfase del Date.

class K_LANZA extends Error {}
class K_INCIERTO extends Error {}

// ── HoyContrato: la tabla de la ICU (leída del .kt) y compararEs ──
const TABLA_ES = (() => {
  const kt = NUCLEO('HoyContrato.kt');
  const i = kt.indexOf('private val TABLA_ES');
  const j = kt.indexOf('\n    )\n', i);
  if (i < 0 || j < 0) throw new Error('no se encontró TABLA_ES en HoyContrato.kt');
  const filas = [...kt.slice(i, j).matchAll(/listOf\(((?:"[^"]*"(?:, )?)+)\)/g)];
  return filas.map(f => [...f[1].matchAll(/"([^"]*)"/g)].map(g => JSON.parse('"' + g[1] + '"')));
})();
const PESOS = (() => {
  const m = new Map();
  TABLA_ES.forEach((grupo, p) => grupo.forEach((variante, s) => [...variante].forEach((c, t) => m.set(c, [p, s, t]))));
  return m;
})();
function k_peso(c, nivel) {
  const w = PESOS.get(c);
  if (!w) return nivel === 0 ? 1000000 + c.charCodeAt(0) : 0;
  return w[nivel];
}
function k_compararEs(a, b) {
  for (let nivel = 0; nivel <= 2; nivel++) {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) {
      const x = k_peso(a[i], nivel), y = k_peso(b[i], nivel);
      if (x !== y) return x < y ? -1 : 1;
    }
    if (a.length !== b.length) return a.length < b.length ? -1 : 1;
  }
  return 0;
}

// ── HoyContrato.fmt: BigDecimal.valueOf(v).setScale(3, HALF_UP) ──
/** Texto decimal plano de un número de JS (los dígitos más cortos, como Double.toString). */
function plano(v) {
  const s = String(Math.abs(v));
  const m = s.match(/^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/);
  if (!m) throw new Error('número raro: ' + s);
  let dig = m[1] + (m[2] || ''), punto = m[1].length + (m[3] ? Number(m[3]) : 0);
  if (punto <= 0) { dig = '0'.repeat(1 - punto) + dig; punto = 1; }
  if (punto > dig.length) dig = dig + '0'.repeat(punto - dig.length);
  return [dig.slice(0, punto), dig.slice(punto)];
}
function k_fmtHoy(n) {
  const v = (n == null || isNaN(n)) ? 0 : n;
  if (!isFinite(v)) return v > 0 ? '$∞' : '$-∞';
  let [ent, dec] = plano(v);
  dec = (dec + '000');
  let entero = BigInt(ent + dec.slice(0, 3));
  if (Number(dec[3] || '0') >= 5) entero += 1n;          // HALF_UP: el .5 se aleja del cero
  const negativo = v < 0 && entero !== 0n;
  let s = entero.toString().padStart(4, '0');
  let e = s.slice(0, -3).replace(/^0+(?=\d)/, ''), d = s.slice(-3).replace(/0+$/, '');
  let g = '';
  for (let i = 0; i < e.length; i++) { if (i > 0 && (e.length - i) % 3 === 0) g += ','; g += e[i]; }
  return '$' + (negativo ? '-' : '') + g + (d ? '.' + d : '');
}

// ── FichaContrato: texto, numero ──
function k_texto(v) {
  if (v === null || v === undefined) return 'undefined';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean' || typeof v === 'number') return String(v);
  if (v instanceof Map) return '[object Object]';
  if (Array.isArray(v)) return v.map(x => (x === null || x === undefined) ? '' : k_texto(x)).join(',');
  return String(v);
}
function k_numero(v) {
  if (v === null || v === undefined) return NaN;
  if (typeof v === 'string') return Number(v);
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number') return v;
  if (v instanceof Map) return NaN;
  if (Array.isArray(v)) return Number(k_texto(v));
  return NaN;
}

// ── PendientesContrato: los valores de JS ──
function k_verdadero(v) {
  if (v === null || v === undefined) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return !isNaN(v) && Math.abs(v) > 0;
  if (typeof v === 'string') return v.length > 0;
  return true;
}
const k_o = (v, def) => k_verdadero(v) ? v : def;
const k_textoO = v => k_verdadero(v) ? k_texto(v) : '';
const k_numeroVerdadero = d => d !== null && d !== undefined && !isNaN(d) && d !== 0;
const k_finito = d => !isNaN(d) && isFinite(d);

// ── El orden de Object.keys ──
function k_indiceDeArreglo(k) {
  if (k.length <= 10 && /^(0|[1-9][0-9]*)$/.test(k)) { const n = Number(k); return n <= 4294967294 ? n : null; }
  return null;
}
function k_enteroFirebase(k) {
  if (/^-?0*[0-9]{1,10}$/.test(k)) { const n = Number(k); return (n >= -2147483648 && n <= 2147483647) ? n : null; }
  return null;
}
function k_ordenFirebase(a, b) {
  if (a === b) return 0;
  const na = k_enteroFirebase(a), nb = k_enteroFirebase(b);
  if (na !== null && nb !== null) return na === nb ? a.length - b.length : (na < nb ? -1 : 1);
  if (na !== null) return -1;
  if (nb !== null) return 1;
  return a < b ? -1 : 1;
}
function k_ordenObjectKeys(a, b) {
  const ia = k_indiceDeArreglo(a), ib = k_indiceDeArreglo(b);
  if (ia !== null && ib !== null) return ia < ib ? -1 : ia > ib ? 1 : 0;
  if (ia !== null) return -1;
  if (ib !== null) return 1;
  return k_ordenFirebase(a, b);
}

// ── Los compromisos ──
const k_get = (c, campo) => { const v = c.d.get(campo); return v === undefined ? null : v; };
const k_key = c => c.d.has('key') ? c.d.get('key') : c.clave;
function k_registros(valor) {
  if (valor instanceof Map) {
    return [...valor.keys()].map(String).sort(k_ordenObjectKeys)
      .flatMap(k => { const v = valor.get(k); return v instanceof Map ? [{ clave: k, d: v }] : []; });
  }
  if (Array.isArray(valor)) return valor.flatMap((v, i) => v instanceof Map ? [{ clave: String(i), d: v }] : []);
  return [];
}
function k_mapaDeClientes(clientes) { const m = new Map(); for (const [k, v] of clientes) m.set(k, v); return m; }
const k_clienteDe = (cli, clienteKey) => cli.get(k_texto(clienteKey)) || new Map();
const k_orden = c => k_textoO(k_get(c, 'fecha')) + (k_verdadero(k_get(c, 'hora')) ? k_texto(k_get(c, 'hora')) : '99:99');
function k_exigirTabla(s) {
  for (let i = 0; i < s.length; i++) {
    if (k_compararEs(s[i], 'z￿') >= 0) throw new K_INCIERTO('orden con un carácter fuera de la tabla: U+' + s.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0'));
  }
}
function k_ordenarPor(lista, estricto, clave) {
  if (lista.length < 2) return lista;
  const claves = new Map();
  for (const c of lista) { const k = clave(c); if (estricto) k_exigirTabla(k); claves.set(c, k); }
  return [...lista].sort((a, b) => k_compararEs(claves.get(a), claves.get(b)));
}
const k_abiertosDe = (regs, clienteKey, r) =>
  k_ordenarPor(regs.filter(c => k_get(c, 'clienteKey') === clienteKey && k_get(c, 'estado') === 'pendiente'), true, k_orden);
function k_historialDe(regs, clienteKey) {
  const lista = regs.filter(c => k_get(c, 'clienteKey') === clienteKey);
  if (lista.length < 2) return lista;
  for (const c of lista) k_exigirTabla(k_textoO(k_get(c, 'creadoEn')));
  return [...lista].sort((a, b) => k_compararEs(k_textoO(k_get(b, 'creadoEn')), k_textoO(k_get(a, 'creadoEn'))));
}
const k_pendientesDeHoy = (regs, r, estricto) =>
  k_ordenarPor(regs.filter(c => k_get(c, 'estado') === 'pendiente' && k_textoO(k_get(c, 'fecha')) <= r.hoy), estricto, k_orden);
const k_futuros = (regs, r) => regs.filter(c => k_get(c, 'estado') === 'pendiente' && k_textoO(k_get(c, 'fecha')) > r.hoy);
function k_resueltosDeHoy(regs, r) {
  const lista = regs.filter(c => {
    if (k_get(c, 'estado') === 'pendiente' || !k_verdadero(k_get(c, 'cerradoEn'))) return false;
    const t = k_instante(k_get(c, 'cerradoEn'));
    if (isNaN(t)) return false;
    return k_fechaTexto(k_camposLocales(t)) === r.hoy;
  });
  if (lista.length < 2) return lista;
  for (const c of lista) k_exigirTabla(k_textoO(k_get(c, 'cerradoEn')));
  return [...lista].sort((a, b) => k_compararEs(k_textoO(k_get(b, 'cerradoEn')), k_textoO(k_get(a, 'cerradoEn'))));
}
const k_estaVencido = (c, r) => k_get(c, 'estado') === 'pendiente' && k_textoO(k_get(c, 'fecha')) < r.hoy;
function k_estadoTxt(c, abierto, vencido) {
  if (abierto) return vencido ? 'Se pasó' : '';
  if (k_get(c, 'estado') === 'cumplido') return 'Cumplió';
  if (k_get(c, 'estado') === 'incumplido') return 'No cumplió';
  return 'Venció';
}
const k_tipoTxt = tipo => tipo === 'nota' ? 'Nota con fecha' : 'Compromiso de pago';
function k_itemPanel(c, cli, r) {
  const cl = k_clienteDe(cli, k_get(c, 'clienteKey'));
  const abierto = k_get(c, 'estado') === 'pendiente';
  const vencido = k_estaVencido(c, r);
  const m = new Map();
  m.set('key', k_key(c));
  if (k_get(c, 'clienteKey') !== null) m.set('clienteKey', k_get(c, 'clienteKey'));
  if (k_get(c, 'tipo') !== null) m.set('tipo', k_get(c, 'tipo'));
  m.set('nombre', k_o(cl.get('nombre'), 'Cliente'));
  m.set('tipoTxt', k_tipoTxt(k_get(c, 'tipo')));
  m.set('cuandoTxt', k_fechaLegible(k_get(c, 'fecha'), k_get(c, 'hora'), r));
  m.set('montoTxt', k_verdadero(k_get(c, 'monto')) ? k_dinero(k_get(c, 'monto')) : '');
  m.set('nota', k_o(k_get(c, 'nota'), ''));
  m.set('telefono', k_textoO(cl.get('telefono')));
  m.set('diaPagoTxt', k_verdadero(cl.get('diaPago')) ? 'Su día de pago: ' + k_texto(cl.get('diaPago')) : '');
  m.set('vencido', vencido);
  m.set('abierto', abierto);
  m.set('estadoTxt', k_estadoTxt(c, abierto, vencido));
  m.set('estadoCierre', k_get(c, 'tipo') === 'pago' ? 'incumplido' : 'vencido');
  return m;
}
function k_itemFicha(c, r) {
  const abierto = k_get(c, 'estado') === 'pendiente';
  const vencido = k_estaVencido(c, r);
  const m = new Map();
  m.set('key', k_key(c));
  if (k_get(c, 'tipo') !== null) m.set('tipo', k_get(c, 'tipo'));
  m.set('tipoTxt', k_tipoTxt(k_get(c, 'tipo')));
  m.set('cuandoTxt', k_fechaLegible(k_get(c, 'fecha'), k_get(c, 'hora'), r));
  m.set('montoTxt', k_verdadero(k_get(c, 'monto')) ? k_dinero(k_get(c, 'monto')) : '');
  m.set('nota', k_o(k_get(c, 'nota'), ''));
  m.set('estadoTxt', k_estadoTxt(c, abierto, vencido));
  m.set('abierto', abierto);
  m.set('vencido', vencido);
  m.set('estadoCierre', k_get(c, 'tipo') === 'pago' ? 'incumplido' : 'vencido');
  return m;
}
function k_cuerpoAviso(c) {
  if (k_get(c, 'tipo') === 'pago') {
    const mt = k_verdadero(k_get(c, 'monto')) ? k_dinero(k_get(c, 'monto')) : '';   // v421
    const m = mt !== '' ? ' · ' + mt : '';
    return 'Se comprometió a pagar hoy' + m + '. Verifica si entró.';
  }
  return k_o(k_get(c, 'nota'), 'Tienes una nota para hoy.');
}
function k_cuandoAvisar(c) {
  const p = k_textoO(k_get(c, 'fecha')).split('-').map(Number);
  const a = p.length > 0 ? p[0] : null, m = p.length > 1 ? p[1] : null, d = p.length > 2 ? p[2] : null;
  if (!k_numeroVerdadero(a) || !k_numeroVerdadero(m) || !k_numeroVerdadero(d)) return null;
  const horaTxt = k_verdadero(k_get(c, 'hora')) ? k_texto(k_get(c, 'hora')) : '08:00';
  const h = horaTxt.split(':').map(Number);
  const hh = h.length > 0 ? h[0] : null, mm = h.length > 1 ? h[1] : null;
  return k_fechaLocal(a, m - 1, d, (hh !== null && k_finito(hh)) ? hh : 8, (mm !== null && k_finito(mm)) ? mm : 0);
}
function k_idAviso(key) {
  const s = k_textoO(key);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return 10000 + Math.abs(h % 2000000000);
}

// ── fechaLegible, hoyStr ──
const K_DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const K_MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function k_reloj(ahoraMs) {
  const local = ahoraMs + k_offset(ahoraMs);
  const dias = Math.floor(local / MS_DIA);
  const hoy = k_fechaTexto(k_civilDesdeDias(dias));
  const enElDia = local - dias * MS_DIA;
  const u = k_recortarTiempo(k_utcDeLocal((dias + 1) * MS_DIA + enElDia));
  return { ahoraMs, hoy, manana: isNaN(u) ? 'NaN-NaN-NaN' : k_fechaTexto(k_camposLocales(u)) };
}
const k_fechaTexto = f => String(f.anio) + '-' + String(f.mes + 1).padStart(2, '0') + '-' + String(f.dia).padStart(2, '0');
function k_fechaLegible(fecha, hora, r) {
  if (!k_verdadero(fecha)) return '';
  const f = typeof fecha === 'string' ? fecha : k_texto(fecha);   // v421: antes lanzaba (K_LANZA)
  const p = f.split('-');
  const a = Number(p[0]);
  const m = p.length > 1 ? Number(p[1]) : null;
  const d = p.length > 2 ? Number(p[2]) : null;
  let cuando;
  if (f === r.hoy) cuando = 'Hoy';
  else if (f === r.manana) cuando = 'Mañana';
  else {
    const t = k_fechaLocal(a, (m === null ? NaN : m) - 1, d === null ? NaN : d, 0, 0);
    if (isNaN(t)) cuando = f;   // v421: la fecha que no da un día, como está guardada
    else {
      const dia = K_DIAS[k_camposLocales(t).semana];
      const diaTxt = d === null ? 'undefined' : String(d);
      const i = m === null ? NaN : m - 1;
      const mes = (i === Math.floor(i) && i >= 0 && i <= 11) ? K_MESES[i] : 'undefined';
      cuando = dia + ' ' + diaTxt + ' ' + mes;
    }
  }
  return k_verdadero(hora) ? cuando + ' · ' + k_texto(hora) : cuando;
}
function k_dinero(v) {
  if (v === null || v === undefined) return '';
  const d = k_numero(v);
  if (isNaN(d) || !isFinite(d)) return '';
  if (d < 0 || (d === 0 && 1 / d < 0)) return '$-' + k_fmtHoy(-d).slice(1);
  return k_fmtHoy(d);
}

// ── El Date de JS, a mano ──
const TIEMPO_MAX = 8.64e15, LOCAL_MAX = 8.64e15 + 864e6;
/** TimeZone.getOffset(ms): el desfase del Date de este proceso (fuera de rango, el del borde). */
function k_offset(ms) {
  const x = Math.max(-TIEMPO_MAX, Math.min(TIEMPO_MAX, ms));
  return -new REAL_DATE(x).getTimezoneOffset() * 60000;
}
const k_truncar = x => x < 0 ? Math.ceil(x) : Math.floor(x);
const k_recortarTiempo = t => (isNaN(t) || !isFinite(t) || Math.abs(t) > TIEMPO_MAX) ? NaN : k_truncar(t) + 0;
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
  if (!(anio >= -1000000 && anio <= 1000000)) return NaN;
  if (!(mes >= -10000000 && mes <= 10000000)) return NaN;
  if (isNaN(dia) || !isFinite(dia)) return NaN;
  let y = Math.trunc(anio), m = Math.trunc(mes);
  y += Math.trunc(m / 12);
  m %= 12;
  if (m < 0) { m += 12; y -= 1; }
  return k_diasDesdeCivil(y, m + 1, 1) + k_truncar(dia) - 1;
}
function k_camposLocales(t) {
  const ms = Math.trunc(t);
  const local = ms + k_offset(ms);
  return k_civilDesdeDias(Math.floor(local / MS_DIA));
}
function k_utcDeLocal(tLocal) {
  if (isNaN(tLocal) || Math.abs(tLocal) > LOCAL_MAX) return NaN;
  const t = Math.trunc(tLocal);
  const antes = k_offset(t - MS_DIA), despues = k_offset(t + MS_DIA);
  let elegido = null;
  for (const desfase of [antes, despues]) {
    const i = t - desfase;
    if (k_offset(i) === desfase && (elegido === null || i < elegido)) elegido = i;
  }
  return elegido !== null ? elegido : t - antes;
}
function k_fechaLocal(anio, mes, dia, horas, minutos) {
  let y = anio;
  if (!isNaN(y)) { const yi = k_truncar(y); if (yi >= 0 && yi <= 99) y = 1900 + yi; }
  const dias = k_hacerDia(y, mes, dia);
  if (isNaN(dias)) return NaN;
  const tiempo = k_truncar(horas) * 3600000 + k_truncar(minutos) * 60000;
  const t = dias * MS_DIA + tiempo;
  if (isNaN(t) || !isFinite(t)) return NaN;
  return k_recortarTiempo(k_utcDeLocal(t));
}
function k_instante(v) {
  if (v === null || v === undefined) return NaN;
  if (typeof v === 'string') return k_leerIso(v);
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number') return k_recortarTiempo(v);
  if (v instanceof Map) return NaN;
  if (Array.isArray(v)) return k_leerIso(k_texto(v));
  throw new K_INCIERTO('cerradoEn de un tipo desconocido');
}
const K_ISO = /^([+-][0-9]{6}|[0-9]{4})(?:-([0-9]{2})(?:-([0-9]{2}))?)?(?:[Tt]([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:\.([0-9]+))?)?([Zz]|[+-][0-9]{2}:?[0-9]{2})?)?$/;
function k_leerIso(s) {
  if (s.length === 0 || s === '[object Object]') return NaN;
  const g0 = s.match(K_ISO);
  if (!g0) throw new K_INCIERTO('cerradoEn que no es ISO');
  const g = g0.map(x => x === undefined ? '' : x);
  if (g[1] === '-000000') throw new K_INCIERTO('cerradoEn con el año -000000');
  const anio = Number(g[1]);
  const mes = g[2] === '' ? 1 : Number(g[2]), dia = g[3] === '' ? 1 : Number(g[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) throw new K_INCIERTO('cerradoEn ISO fuera de rango');
  const conHora = g[4] !== '';
  let ms = 0;
  if (conHora) {
    const h = Number(g[4]), mi = Number(g[5]), se = g[6] === '' ? 0 : Number(g[6]);
    if (h > 24 || mi > 59 || se > 59) throw new K_INCIERTO('cerradoEn ISO fuera de rango');
    const mil = g[7] === '' ? 0 : Number((g[7] + '00').slice(0, 3));
    if (h === 24 && (mi !== 0 || se !== 0 || /[^0]/.test(g[7]))) throw new K_INCIERTO('cerradoEn ISO fuera de rango');
    ms = h * 3600000 + mi * 60000 + se * 1000 + mil;
  }
  const dias = k_hacerDia(anio, mes - 1, dia);
  if (isNaN(dias)) return NaN;
  const t = dias * MS_DIA + ms;
  const z = g[8];
  if (!conHora) return k_recortarTiempo(t);
  if (z === '') return k_recortarTiempo(k_utcDeLocal(t));
  if (z === 'Z' || z === 'z') return k_recortarTiempo(t);
  const hh = Number(z.slice(1, 3)), mm = Number(z.slice(-2));
  if (hh > 23 || mm > 59) throw new K_INCIERTO('cerradoEn ISO con una zona fuera de rango');
  const desfase = (hh * 60 + mm) * 60000;
  return k_recortarTiempo(z[0] === '+' ? t - desfase : t + desfase);
}

// ── Las tres puertas ──
function k_campana(valor, clientes, ahoraMs) {
  try {
    const r = k_reloj(ahoraMs);
    const regs = k_registros(valor);
    const cli = k_mapaDeClientes(clientes);
    const abiertos = k_pendientesDeHoy(regs, r, true);
    const n = abiertos.length;
    // v421: ya no hay rama «JS lanza y manda panelJson vacío» (panel null).
    const panel = new Map([['n', n], ['abiertos', abiertos.map(c => k_itemPanel(c, cli, r))],
      ['resueltos', k_resueltosDeHoy(regs, r).map(c => k_itemPanel(c, cli, r))]]);
    return { arbol: new Map([['n', n], ['panel', panel]]), incierto: null, lanza: null };
  } catch (e) { if (e instanceof K_INCIERTO) return { arbol: null, incierto: e.message, lanza: null }; throw e; }
}
function k_cliente(valor, clientes, clienteKey, ahoraMs) {
  try {
    const r = k_reloj(ahoraMs);
    const regs = k_registros(valor);
    const c = k_mapaDeClientes(clientes).get(clienteKey) || new Map();
    const datos = new Map();
    datos.set('clienteKey', clienteKey);
    datos.set('nombre', k_o(c.get('nombre'), 'Cliente'));
    datos.set('abiertos', k_abiertosDe(regs, clienteKey, r).map(x => k_itemFicha(x, r)));
    datos.set('cerrados', k_historialDe(regs, clienteKey).filter(x => k_get(x, 'estado') !== 'pendiente').slice(0, 10).map(x => k_itemFicha(x, r)));
    return { arbol: datos, incierto: null, lanza: null };
  } catch (e) {
    if (e instanceof K_INCIERTO) return { arbol: null, incierto: e.message, lanza: null };
    throw e;
  }
}
function k_avisos(valor, clientes, ahoraMs) {
  try {
    const r = k_reloj(ahoraMs);
    const regs = k_registros(valor);
    const cli = k_mapaDeClientes(clientes);
    const out = new Map();
    for (const c of [...k_pendientesDeHoy(regs, r, false), ...k_futuros(regs, r)]) {
      const at = k_cuandoAvisar(c);
      if (at === null) continue;
      if (!isNaN(at) && at <= ahoraMs) continue;
      const id = k_idAviso(k_key(c));
      const cl = k_clienteDe(cli, k_get(c, 'clienteKey'));
      out.set(String(id), new Map([['id', id], ['title', k_o(cl.get('nombre'), 'Cliente')], ['body', k_cuerpoAviso(c)],
        ['at', isNaN(at) ? null : Math.trunc(at)], ['cmpKey', k_key(c)]]));
    }
    return { arbol: out, incierto: null, lanza: null };
  } catch (e) { if (e instanceof K_INCIERTO) return { arbol: null, incierto: e.message, lanza: null }; throw e; }
}

// ── EspejoArbol.kt ──
function k_muestra(v) {
  if (v === null || v === undefined) return 'nada';
  if (typeof v === 'string') return '«' + (v.length > 60 ? v.slice(0, 60) + '…' : v) + '»';
  if (Array.isArray(v)) return '[' + v.length + ']';
  if (typeof v === 'object') return '{' + Object.keys(v).length + ' campos}';
  return String(v);
}
/** A objetos y arreglos de JS (los Map de Kotlin se vuelven objetos). */
function k_aJson(v) {
  if (v instanceof Map) { const o = {}; for (const [k, x] of v) o[k] = k_aJson(x); return o; }
  if (Array.isArray(v)) return v.map(k_aJson);
  return v;
}
function k_diferencia(a, b, ruta) {
  const esMapa = x => x !== null && typeof x === 'object' && !Array.isArray(x);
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
const k_primeraDiferencia = (js, nat) => k_diferencia(js, k_aJson(nat), '');

// ════════════════════════════════════════════════════════════════════
// LADO JS — compromisos.js entero, y lo que hace falta de index.html
// ════════════════════════════════════════════════════════════════════
/** Recorta desde `inicio` hasta la llave que cierra (el de espejo-avisos.mjs). */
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
const FB = recortar(html, 'function _fbOrdenClaves(a, b)') + '\n' + recortar(html, 'function _fbComoQueda(v)');
const ESPEJO_NATIVO = recortar(html, 'window._espejoNativo = function(nombre, entrada, resultado)') + ';';

/** El módulo como script: sin `export` (no tiene imports). */
const sinExport = s => s.replace(/^export (?=(async )?function |const )/gm, '');
const CMP_ACTUAL = sinExport(FUENTE_CMP);

/**
 * Lo que la v418 agrega a compromisos.js va ROTULADO: bloques entre dos
 * rótulos, líneas con su marca al final y UNA línea cambiada (el
 * setPendientes con datosListos). Quitándolo queda lo de antes.
 */
const ROTULOS = [
  ['// ── Pendientes nativos (v418)', '// ── fin de los pendientes nativos ──'],
  ['// ── Espejo nativo de los avisos de compromisos (v418)', '// ── fin del espejo ──'],
];
const MARCA = '// ← pendientes nativos (v418)';
const CAMBIADAS = [['P.setPendientes({ n, panelJson, datosListos: _datosListos() })', 'P.setPendientes({ n, panelJson })']];
function antesDeLaV418(s0) {
  let s = s0;
  const n = { bloques: 0, lineas: 0, cambiadas: 0 };
  for (const [ini, fin] of ROTULOS) {
    for (;;) {
      const i = s.indexOf(ini); if (i < 0) break;
      const j = s.indexOf(fin, i); if (j < 0) throw new Error('bloque sin rótulo de cierre: ' + ini);
      const antes = s.slice(0, s.lastIndexOf('\n', i) + 1);
      let despues = s.slice(s.indexOf('\n', j) + 1);
      // El bloque se metió con un renglón en blanco a cada lado: se deja uno.
      if (antes.endsWith('\n\n') && despues.startsWith('\n')) despues = despues.slice(1);
      s = antes + despues;
      n.bloques++;
    }
  }
  s = s.split('\n').filter(l => { const f = l.includes(MARCA); if (f) n.lineas++; return !f; }).join('\n');
  for (const [nuevo, viejo] of CAMBIADAS) { if (s.includes(nuevo)) { s = s.replace(nuevo, viejo); n.cambiadas++; } }
  return { s, n };
}

/**
 * Un teléfono simulado con compromisos.js cargado. `cfg` es cómo
 * contesta Campana.configurarAvisos:
 *   ausente  APK sin el método;   no  {activo:false};   si  {activo:true};
 *   rota     lanza al llamar;     falla  rechaza;       lenta  1.5 s (y diría que sí).
 */
function telefono(fuente, { cfg = 'no', conEspejo = true } = {}) {
  const t = { ahora: REAL_DATE.UTC(2026, 8, 28, 18), campana: [], cliente: [], ln: [], pendientesLN: [], espejos: [],
    oyentes: {}, oyentesLN: {}, permiso: true, avisos: {}, cfgs: [], fetch: [] };
  class FakeDate extends REAL_DATE {
    constructor(...a) { if (a.length === 0) super(t.ahora); else super(...a); }
    static now() { return t.ahora; }
  }
  const ctx = vm.createContext({
    Date: FakeDate, setTimeout, clearTimeout,
    console: { warn() {}, log() {} }, alert() {},
    fetch: async (url, o) => { t.fetch.push({ url, metodo: o && o.method, cuerpo: o && o.body }); return { ok: true }; },
    document: { getElementById: () => null, querySelectorAll: () => [] },
  });
  vm.runInContext('var window = globalThis;', ctx);
  const respuesta = () => cfg === 'si' || cfg === 'lenta' ? { activo: true, motivo: '' } : { activo: false, motivo: 'sin datos nativos' };
  const campana = {
    setPendientes: o => { t.campana.push(o); return Promise.resolve(); },
    abrirPendientesCliente: o => { t.cliente.push(['abrir', o.datosJson]); return Promise.resolve(); },
    actualizarPendientesCliente: o => { t.cliente.push(['actualizar', o.datosJson]); return Promise.resolve(); },
    avisar: () => Promise.resolve(),
    abrirPanel: () => Promise.resolve(),
    addListener: (ev, fn) => { (t.oyentes[ev] = t.oyentes[ev] || []).push(fn); return Promise.resolve({ remove() {} }); },
  };
  if (cfg !== 'ausente') {
    campana.configurarAvisos = o => {
      t.cfgs.push(o);
      if (cfg === 'rota') throw new Error('puente roto');
      if (cfg === 'falla') return Promise.reject(new Error('sin respuesta'));
      if (cfg === 'lenta') return new Promise(r => setTimeout(() => r(respuesta()), 1500));
      return Promise.resolve(respuesta());
    };
  }
  ctx.Capacitor = { Plugins: {
    Campana: campana,
    LocalNotifications: {
      getPending: async () => ({ notifications: t.pendientesLN.map(id => ({ id })) }),
      cancel: async o => { t.ln.push('cancel ' + o.notifications.map(n => n.id).join(',')); },
      schedule: async o => {
        for (const n of o.notifications) {
          t.ln.push({ id: n.id, title: n.title, body: n.body, group: n.group, extra: n.extra,
            at: n.schedule.at.getTime(), allowWhileIdle: n.schedule.allowWhileIdle });
        }
      },
      addListener: (ev, fn) => { (t.oyentesLN[ev] = t.oyentesLN[ev] || []).push(fn); return Promise.resolve({ remove() {} }); },
    },
    FirebaseNativePlugin: { espejo: o => { t.espejos.push(o); return Promise.resolve(); } },
  } };
  ctx.avisoActivo = clave => t.avisos[clave] === true;
  ctx.__permisoNotifConcedido = async () => t.permiso;
  ctx.SITIO_FUNCIONES = 'https://magenta-chaja-f4a2b0.netlify.app/.netlify/functions';
  vm.runInContext(FB + '\n' + (conEspejo ? ESPEJO_NATIVO : '') + '\n' + fuente, ctx);
  t.ctx = ctx;
  t.money = vm.runInContext('money', ctx);
  /** Lo que tiene JS en memoria: snap.val() || {} de cada nodo. */
  t.cargar = (cmp, db, ahora) => {
    t.ahora = ahora;
    ctx._COMPROMISOS = ctx._fbComoQueda(JSON.parse(JSON.stringify(cmp))) || {};
    ctx.DB = ctx._fbComoQueda(JSON.parse(JSON.stringify(db))) || {};
  };
  t.recibidos = () => vm.runInContext('_cmpRecibidos = true;', ctx);
  return t;
}

// ════════════════════════════════════════════════════════════════════
// LOS DATOS — la forma y las trampas de /compromisos y de la cartera
// ════════════════════════════════════════════════════════════════════
let semilla = 20260929;
const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; };
const uno = arr => arr[Math.floor(azar() * arr.length)];
const ALFABETO = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
const pushKey = () => '-O' + Array.from({ length: 18 }, () => ALFABETO[Math.floor(azar() * 64)]).join('');
const dos = n => String(n).padStart(2, '0');
/** AAAA-MM-DD del día local `ahora + dias`. */
const diaLocal = (ahora, dias) => { const d = new REAL_DATE(ahora); d.setDate(d.getDate() + dias); return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()); };

function fecha(ahora) {
  const r = azar();
  if (r < 0.62) return diaLocal(ahora, Math.floor(azar() * 16) - 5);
  if (r < 0.66) { const d = new REAL_DATE(ahora); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }  // sin ceros
  return uno(['', undefined, 20260929, true, '2026-09-29T10:00', 'abc', '2026-13-45', '0099-01-05', '300000-01-01', '2026',
    '2026-09', ' 2026-09-30', '2026-09-30-extra', '0x7EA-10-01', '2026-10-1.5', '2026--01', { a: 1 }, ['2026-10-01'], ['2026-09-20'],
    '2026-03-08', '2026-11-01', '2027-03-14']);
}
const hora = () => uno(['09:00', '18:30', '07:05', '10:00', '10:00', '', undefined, undefined, undefined, '9:5', '25:70', 930,
  '08', ':30', '02:30', '01:30', '23:59', '00:00', 'mediodía', '7:05 pm']);
function cerradoEn(ahora) {
  const r = azar();
  if (r < 0.55) return new REAL_DATE(ahora - Math.floor(azar() * 2.2 * MS_DIA) + Math.floor(azar() * 3600000)).toISOString();
  if (r < 0.65) { const d = new REAL_DATE(ahora); d.setHours(uno([0, 17, 18, 19, 23]), uno([0, 59]), uno([0, 59]), uno([0, 999])); return d.toISOString(); }
  if (r < 0.75) return undefined;
  const d = new REAL_DATE(ahora);
  return uno([ahora - 3600000, true, 'ayer', diaLocal(ahora, 0), diaLocal(ahora, 0) + 'T10:00', diaLocal(ahora, 0) + 'T10:00:00+05:00',
    { a: 1 }, [new REAL_DATE(ahora - 60000).toISOString()], d.toISOString().slice(0, 19), '', 0, 20260929]);
}
/** En un escenario «apretado» casi todo cae hoy o ayer y sin hora: empates de orden. */
let apretado = false;
function compromiso(ahora, claves) {
  const estado = uno(['pendiente', 'pendiente', 'pendiente', 'pendiente', 'cumplido', 'incumplido', 'vencido', 'Pendiente', undefined]);
  const c = {
    clienteKey: uno([uno(claves), uno(claves), uno(claves), 'NO-EXISTE', 5, undefined]),
    tipo: uno(['pago', 'pago', 'nota', 'nota', undefined, 'otro', '']),
    fecha: apretado && azar() < 0.9 ? diaLocal(ahora, uno([0, -1])) : fecha(ahora),
    hora: apretado && azar() < 0.7 ? undefined : hora(),
    monto: uno([500, 1050, 304.5, 0, undefined, '500', 'abc', -20, 1234567, '1,050', true, 99.9995, '-0']),
    nota: uno(['', 'Está después de las 6', undefined, 42, 'El sábado está su esposa']),
    estado,
    creadoEn: uno([new REAL_DATE(ahora - Math.floor(azar() * 9 * MS_DIA)).toISOString(), undefined, 1790000000000]),
    cerradoEn: estado === 'pendiente' ? uno([undefined, undefined, undefined, 'x']) : cerradoEn(ahora),
  };
  if (azar() < 0.03) c.key = uno(['otra', 7, '']);
  for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k];
  return c;
}
function cliente() {
  const c = { nombre: uno(['Juana Pérez López', 'ÁLVAREZ NÚÑEZ ROSA', '', undefined, 123]),
    telefono: uno(['8341234567', 8341234567, '', undefined]), diaPago: uno(['Lunes', 'Sábado', '', undefined, 3]) };
  for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k];
  if (!Object.keys(c).length) c.zona = 'Centro';
  return c;
}
/** Un escenario: los dos nodos como los guarda Firebase. */
function escenario(ahora) {
  const db = {};
  const claves = Array.from({ length: 6 + Math.floor(azar() * 5) }, pushKey);
  for (const k of claves) db[k] = azar() < 0.04 ? uno(['texto', 12]) : cliente();
  const cmp = {};
  apretado = azar() < 0.25;
  const n = Math.floor(azar() * 22);
  const enteras = azar() < 0.08;
  // Claves que Object.keys pone primero (índices) mezcladas con las de push,
  // en un escenario apretado: el orden de Object.keys decide los empates.
  const mezcladas = !enteras && azar() < 0.12;
  if (mezcladas) apretado = true;
  for (let i = 0; i < n; i++) {
    const k = enteras ? String(i)
      : mezcladas && azar() < 0.5 ? uno(['1', '2', '3', '10', '20', '100', '007', '-5', '2147483648', '4294967295'])
      : (azar() < 0.05 ? uno(['0', '3', '10', '007', '-5', '2147483648']) : pushKey());
    cmp[k] = azar() < 0.03 ? uno(['texto', 12, [1, 2]]) : compromiso(ahora, claves);
  }
  // Un cliente con muchos cerrados: los pendientes del cliente solo enseñan 10.
  if (azar() < 0.1) {
    for (let i = 0; i < 12 + Math.floor(azar() * 6); i++) {
      const c = compromiso(ahora, claves);
      c.clienteKey = claves[0];
      if (azar() < 0.85) { c.estado = uno(['cumplido', 'incumplido', 'vencido']); c.cerradoEn = new REAL_DATE(ahora - Math.floor(azar() * 30 * MS_DIA)).toISOString(); }
      cmp[pushKey()] = c;
    }
  }
  if (enteras && n > 3 && azar() < 0.5) delete cmp['2'];     // arreglo con hueco
  const raiz = azar() < 0.01 ? uno(['texto', 12]) : cmp;
  return { cmp: raiz, db, claves };
}
/** Un nodo como lo entrega Firebase Android: HashMap barajado, o lista con huecos si son índices. */
function android(v) {
  if (v === null || typeof v !== 'object') return v;
  const entradas = Object.entries(v).map(([k, x]) => [k, android(x)]);
  let todas = entradas.length > 0, mayor = 0;
  for (const [k] of entradas) {
    if (k.length > 1 && k[0] === '0') { todas = false; break; }
    const n = /^-?[0-9]{1,10}$/.test(k) ? Number(k) : null;
    if (n !== null && n >= 0 && n <= 2147483647) mayor = Math.max(mayor, n); else { todas = false; break; }
  }
  if (todas && mayor < 2 * entradas.length) {
    const a = []; for (let i = 0; i <= mayor; i++) a.push(null);
    for (const [k, x] of entradas) a[Number(k)] = x;
    return a;
  }
  for (let i = entradas.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [entradas[i], entradas[j]] = [entradas[j], entradas[i]]; }
  return new Map(entradas);
}
/** La cartera cruda (FirebaseNativeBridge.clientesCrudos): lo que no es objeto, vacío. */
const crudos = db => Object.entries(JSON.parse(JSON.stringify(db))).map(([k, v]) => { const a = android(v); return [k, a instanceof Map ? a : new Map()]; });

/** Un instante al azar, con peso en los bordes que muerden. */
function instante() {
  const r = azar();
  if (r < 0.08) return new REAL_DATE(...uno([[2026, 2, 8, 1, 30], [2026, 2, 8, 3, 10], [2026, 10, 1, 0, 45], [2026, 10, 1, 1, 30], [2026, 10, 1, 12, 0], [2026, 2, 7, 23, 0]])).getTime();
  const d = 25 + Math.floor(azar() * 12);
  if (r < 0.35) return new REAL_DATE(2026, 8, d, ...uno([[0, 0, 0, 0], [23, 59, 59, 999], [17, 59, 59, 999], [18, 0, 0, 0], [7, 59, 59, 999], [8, 0, 0, 0]])).getTime();
  return new REAL_DATE(2026, 8, d, Math.floor(azar() * 24), Math.floor(azar() * 60), Math.floor(azar() * 60), Math.floor(azar() * 1000)).getTime();
}

// ════════════════════════════════════════════════════════════════════
// EL CASO FIJO DE PendientesContratoTest
// ════════════════════════════════════════════════════════════════════
// Martes 29-sep-2026 es el día base. Una trampa por renglón.
const CARTERA_FIJA = {
  '-C01': { nombre: 'Juana Pérez López', telefono: '8341234567', diaPago: 'Viernes' },
  '-C02': { nombre: 'ÁLVAREZ NÚÑEZ ROSA', telefono: 8341112233 },
  '-C03': { nombre: '', diaPago: 3 },
  '-C04': 'texto suelto',
  '-C05': { nombre: 123, telefono: '' },
};
const COMPROMISOS_FIJOS = {
  '-Oa01': { clienteKey: '-C01', tipo: 'pago', fecha: '2026-09-29', hora: '10:00', monto: 500, nota: '', estado: 'pendiente', creadoEn: '2026-09-25T15:00:00.000Z' },
  '-Oa02': { clienteKey: '-C01', tipo: 'nota', fecha: '2026-09-29', nota: 'Está después de las 6', estado: 'pendiente', creadoEn: '2026-09-26T15:00:00.000Z' },
  '-Oa03': { clienteKey: '-C01', tipo: 'pago', fecha: '2026-09-27', monto: 1050, estado: 'pendiente', creadoEn: '2026-09-20T10:00:00.000Z' },
  '-Oa04': { clienteKey: '-C01', tipo: 'pago', fecha: '2026-09-29', hora: '09:30', monto: 304.5, estado: 'cumplido',
    creadoEn: '2026-09-24T10:00:00.000Z', cerradoEn: '2026-09-30T01:15:00.000Z' },
  '-Oa05': { clienteKey: '-C02', tipo: 'pago', fecha: '2026-09-30', hora: '08:00', monto: '1,050', estado: 'pendiente', creadoEn: '2026-09-28T10:00:00.000Z' },
  '-Oa06': { clienteKey: '-C02', tipo: 'nota', fecha: '2026-10-02', estado: 'pendiente', creadoEn: '2026-09-28T11:00:00.000Z' },
  '-Oa07': { clienteKey: '-C02', tipo: 'pago', fecha: '2026-09-28', monto: 'abc', estado: 'incumplido',
    creadoEn: '2026-09-21T11:00:00.000Z', cerradoEn: '2026-09-29T16:00:00.000Z' },
  '-Oa08': { clienteKey: '-C03', tipo: 'otro', fecha: '2026-9-29', hora: 930, estado: 'pendiente', creadoEn: '2026-09-27T11:00:00.000Z' },
  '-Oa09': { clienteKey: '-C03', tipo: 'nota', fecha: '2026-10-05', hora: '02:30', nota: 42, estado: 'pendiente' },
  '-Oa10': { clienteKey: '-C04', tipo: 'pago', fecha: '2026-09-29', estado: 'vencido', cerradoEn: '2026-09-29T20:00:00.000Z' },
  '-Oa11': { clienteKey: 'NO-EXISTE', tipo: 'pago', fecha: '2026-09-29', monto: 99.9995, estado: 'pendiente', key: 'otra' },
  '-Oa12': { clienteKey: '-C05', tipo: 'nota', fecha: 20260929, estado: 'pendiente' },
  '-Oa13': { clienteKey: '-C01', tipo: 'pago', fecha: '2026-09-29', estado: 'cumplido', cerradoEn: 1790000000000 },
  '0': { clienteKey: '-C02', tipo: 'nota', fecha: '2026-10-01', hora: '18:00', estado: 'pendiente' },
  // Las dos horas que muerden en Matamoros: la que se repite y la que no existe.
  '-Oa14': { clienteKey: '-C02', tipo: 'nota', fecha: '2026-11-01', hora: '01:30', nota: 'Regresa la hora', estado: 'pendiente' },
  '-Oa15': { clienteKey: '-C05', tipo: 'pago', fecha: '2027-03-14', hora: '02:30', monto: 750, estado: 'pendiente' },
};
/** money(): montos que muerden, con lo que da el JS de producción. */
const DINEROS = [1050, 304.5, 0.0005, -0.0001, 999.9995, 1234567.891, 1e21, '1,050', ' 12 ', '0x1A', 'abc', true, '-0', 0];
const MOMENTOS_FIJOS = [
  [2026, 8, 29, 12, 0, 0, 0],       // martes a mediodía
  [2026, 8, 29, 9, 45, 0, 0],       // antes del de las 10:00
  [2026, 8, 29, 23, 59, 59, 999],   // último instante del martes
  [2026, 8, 30, 0, 0, 0, 0],        // miércoles: el «Mañana» pasa a «Hoy»
];
const CLIENTES_FIJOS = ['-C01', '-C02', '-C03', '-C05'];
const cuandoTxt = (y, mo, d, h, mi, s, ms) => `${d}/${mo + 1}/${y} ${h}:${dos(mi)}:${dos(s)}.${String(ms).padStart(3, '0')}`;

/** Lo que dice el JS de producción para el caso fijo, en la zona de este proceso. */
function casosFijos() {
  const t = telefono(CMP_ACTUAL);
  t.recibidos();
  const out = [];
  for (const m of MOMENTOS_FIJOS) {
    const ahora = new REAL_DATE(...m).getTime();
    t.cargar(COMPROMISOS_FIJOS, CARTERA_FIJA, ahora);
    t.campana = []; t.espejos = [];
    t.ctx.refrescarCampana();
    const c = t.campana.pop();
    const campana = { n: c.n, panel: c.panelJson ? JSON.parse(c.panelJson) : null };
    const clientes = {};
    for (const k of CLIENTES_FIJOS) {
      try { clientes[k] = JSON.parse(t.ctx._datosFicha(k)); } catch (e) { clientes[k] = 'LANZA'; }
    }
    t.ctx.reprogramarAvisos();
    const e = t.espejos.find(x => x.nombre === 'avisosCompromisos');
    const avisos = JSON.parse(e.resultadoJson);
    const nat = { campana: k_campana(android(COMPROMISOS_FIJOS), crudos(CARTERA_FIJA), ahora),
      avisos: k_avisos(android(COMPROMISOS_FIJOS), crudos(CARTERA_FIJA), ahora) };
    let dif = k_primeraDiferencia(campana, nat.campana.arbol) || k_primeraDiferencia(avisos, nat.avisos.arbol);
    for (const k of CLIENTES_FIJOS) {
      const r = k_cliente(android(COMPROMISOS_FIJOS), crudos(CARTERA_FIJA), k, ahora);
      if (clientes[k] === 'LANZA') { if (!r.lanza) dif = dif || `cliente ${k}: JS lanza y Kotlin no`; }
      else dif = dif || (r.arbol ? k_primeraDiferencia(clientes[k], r.arbol) : `cliente ${k}: Kotlin no armó (${r.lanza || r.incierto})`);
    }
    out.push({ zona: process.env.TZ, cuando: cuandoTxt(...m), ahoraMs: ahora, campana, clientes, avisos, dif });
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
/** Un árbol como texto JSON, con los Map (de Android, barajados) como objetos. */
const comoJson = v => JSON.stringify(k_aJson(v));
const R_INI = '    // ── CASO FIJO · generado con `node herramientas/espejo-pendientes.mjs --junit` ──';
const R_FIN = '    // ── fin del caso fijo ──';
/** Un valor de JS como literal de Kotlin, con los enteros como Long (lo que da Firebase Android). */
function ktValor(v) {
  if (v === null) return 'null';
  if (typeof v === 'string') return ktTexto(v);
  if (typeof v === 'boolean') return String(v);
  if (Number.isInteger(v) && Math.abs(v) < 2 ** 53) return v + 'L';
  const s = String(v);
  return /[.eE]/.test(s) ? s.replace('e+', 'e') : s + '.0';
}
function bloqueKotlin(casos) {
  // El nodo como lo da Android (barajado con la semilla fija) y la cartera.
  semilla = 4180929;
  const money = telefono(CMP_ACTUAL).money;
  const l = [R_INI, '',
    '    private val compromisosJson = ' + ktTexto(comoJson(android(COMPROMISOS_FIJOS))),
    '    private val carteraJson = ' + ktTexto(JSON.stringify(CARTERA_FIJA)), '',
    '    private val dineros: List<Pair<Any?, String>> = listOf(',
    ...DINEROS.map((v, i) => '        ' + ktValor(v) + ' to ' + ktTexto(money(v)) + (i < DINEROS.length - 1 ? ',' : '')),
    '    )', '',
    '    private val casos: List<Caso> = listOf('];
  casos.forEach((c, i) => {
    l.push('        Caso(' + ktTexto(c.zona) + ', ' + ktTexto(c.cuando) + ', ' + c.ahoraMs + 'L,');
    l.push('            campana = ' + ktTexto(JSON.stringify(c.campana)) + ',');
    l.push('            clientes = mapOf(');
    const ks = Object.keys(c.clientes);
    ks.forEach((k, j) => l.push('                ' + ktTexto(k) + ' to ' + ktTexto(c.clientes[k] === 'LANZA' ? 'LANZA' : JSON.stringify(c.clientes[k])) + (j < ks.length - 1 ? ',' : '')));
    l.push('            ),');
    l.push('            avisos = ' + ktTexto(JSON.stringify(c.avisos)) + ')' + (i < casos.length - 1 ? ',' : ''));
  });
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
  const loc = new Intl.Collator().resolvedOptions().locale;
  comprueba(`la colación por defecto es la española, como la del WebView (${loc})`, /^es/.test(loc), loc);

  const tel = telefono(CMP_ACTUAL);
  tel.recibidos();

  // 1 · los tres armados, en escenarios al azar
  const cuenta = { escenarios: 0, campana: 0, conItems: 0, sinPanel: 0, fechaNoTexto: 0, cliente: 0, lanza: 0, avisos: 0, conAvisos: 0,
    atNulo: 0, inciertos: 0, conResueltos: 0, empates: 0 };
  const malos = { campana: [], cliente: [], avisos: [], programa: [] };
  for (let i = 0; i < ESCENARIOS; i++) {
    const ahora = instante();
    const { cmp, db, claves } = escenario(ahora);
    const cmpA = android(cmp), cr = crudos(db);
    tel.cargar(cmp, db, ahora);
    cuenta.escenarios++;
    if (Object.values(cmp).some(x => x && typeof x === 'object' && x.fecha && typeof x.fecha !== 'string')) cuenta.fechaNoTexto++;
    // campana
    tel.campana = [];
    tel.ctx.refrescarCampana();
    const c = tel.campana.pop();
    const js = { n: c.n, panel: c.panelJson ? JSON.parse(c.panelJson) : null };
    const nat = k_campana(cmpA, cr, ahora);
    if (nat.incierto) cuenta.inciertos++;
    else {
      cuenta.campana++;
      if (js.panel && js.panel.abiertos.length) cuenta.conItems++;
      if (js.panel && js.panel.resueltos.length) cuenta.conResueltos++;
      if (!js.panel) cuenta.sinPanel++;
      const d = k_primeraDiferencia(js, nat.arbol);
      if (d && malos.campana.length < 3) malos.campana.push(d);
      if (d) malos.campana.n = (malos.campana.n || 0) + 1;
      if (js.panel) {
        const vistos = new Set();
        for (const x of js.panel.abiertos) { const o = x.cuandoTxt; if (vistos.has(o)) cuenta.empates++; vistos.add(o); }
        for (const x of js.panel.resueltos) { const o = x.cuandoTxt; if (vistos.has('r' + o)) cuenta.empates++; vistos.add('r' + o); }
      }
    }
    // pendientes de cada cliente (y de uno que no existe)
    for (const k of [claves[0], claves[1], uno(claves), 'NO-EXISTE']) {
      let jsC;
      try { jsC = JSON.parse(tel.ctx._datosFicha(k)); } catch (e) { jsC = 'LANZA'; }
      const r = k_cliente(cmpA, cr, k, ahora);
      if (r.incierto) { cuenta.inciertos++; continue; }
      cuenta.cliente++;
      let d = null;
      if (jsC === 'LANZA') { cuenta.lanza++; if (!r.lanza) d = `JS lanza y Kotlin no (${k})`; }
      else if (!r.arbol) d = `Kotlin dice que JS lanza (${r.lanza}) y JS no`;
      else d = k_primeraDiferencia(jsC, r.arbol);
      if (d) { malos.cliente.n = (malos.cliente.n || 0) + 1; if (malos.cliente.length < 3) malos.cliente.push(d); }
    }
    // avisos: el espejo de JS contra Kotlin, y el espejo contra lo que de verdad se programa
    tel.espejos = []; tel.ln = []; tel.pendientesLN = []; tel.avisos = { compromisos: true }; tel.permiso = true;
    await tel.ctx.reprogramarAvisos();
    const e = tel.espejos.find(x => x.nombre === 'avisosCompromisos');
    if (e && Object.keys(tel.ctx.DB).length) {
      cuenta.avisos++;
      const jsA = JSON.parse(e.resultadoJson);
      if (Object.keys(jsA).length) cuenta.conAvisos++;
      if (Object.values(jsA).some(x => x.at === null)) cuenta.atNulo++;
      const r = k_avisos(cmpA, cr, ahora);
      const d = r.arbol ? k_primeraDiferencia(jsA, r.arbol) : 'Kotlin incierto: ' + r.incierto;
      if (d) { malos.avisos.n = (malos.avisos.n || 0) + 1; if (malos.avisos.length < 3) malos.avisos.push(d); }
      const programado = {};
      for (const x of tel.ln) if (typeof x === 'object') programado[x.id] = { id: x.id, title: x.title, body: x.body, at: isNaN(x.at) ? null : x.at, cmpKey: x.extra.cmpKey };
      const d2 = k_diferencia(jsA, programado, '');
      if (d2) { malos.programa.n = (malos.programa.n || 0) + 1; if (malos.programa.length < 3) malos.programa.push(d2); }
    }
  }
  // v421: una fecha que no es texto ya no hace lanzar a JS. Hasta la v420
  // esos escenarios mandaban panelJson vacío y los pendientes del cliente
  // no abrían; ahora tiene que haber muchos y ninguno así.
  comprueba(`campana y panel del día: idénticos en ${cuenta.campana} escenarios (${cuenta.conItems} con pendientes, ${cuenta.conResueltos} con resueltos, ${cuenta.fechaNoTexto} con una fecha que no es texto; JS manda panelJson vacío en ${cuenta.sinPanel}: tienen que ser 0)`,
    !malos.campana.n && cuenta.conItems > ESCENARIOS / 3 && cuenta.sinPanel === 0 && cuenta.fechaNoTexto > 50 && cuenta.conResueltos > 20, (malos.campana.n || 0) + ' difieren: ' + malos.campana.join(' | '));
  comprueba(`pendientes del cliente: idénticos en ${cuenta.cliente} (JS lanza en ${cuenta.lanza}: tienen que ser 0)`,
    !malos.cliente.n && cuenta.lanza === 0, (malos.cliente.n || 0) + ' difieren: ' + malos.cliente.join(' | '));
  comprueba(`avisos: el espejo de JS y Kotlin idénticos en ${cuenta.avisos} (${cuenta.conAvisos} con avisos, ${cuenta.atNulo} con una fecha inválida)`,
    !malos.avisos.n && cuenta.conAvisos > ESCENARIOS / 3, (malos.avisos.n || 0) + ' difieren: ' + malos.avisos.join(' | '));
  comprueba('avisos: el espejo de JS dice EXACTAMENTE lo que se programa (id, título, texto, hora, cmpKey)',
    !malos.programa.n, (malos.programa.n || 0) + ' difieren: ' + malos.programa.join(' | '));
  comprueba(`lo incierto (cerradoEn que no es ISO, orden con caracteres fuera de la tabla) es la excepción: ${cuenta.inciertos}`,
    cuenta.inciertos < ESCENARIOS / 4 && cuenta.inciertos > 0, String(cuenta.inciertos));
  comprueba(`hubo empates de orden (misma fecha y hora): los decide el orden de Object.keys (${cuenta.empates})`, cuenta.empates > 50, String(cuenta.empates));

  // 2 · las piezas sueltas contra las funciones de JS, con más trampas
  {
    const r0 = [];
    const cuandos = [];
    for (let i = 0; i < 4000; i++) {
      const ahora = instante();
      tel.ahora = ahora;
      const f = fecha(ahora), h = hora();
      let js; try { js = tel.ctx.fechaLegible(f, h); } catch (e) { js = 'LANZA'; }
      let kt; try { kt = k_fechaLegible(f === undefined ? null : f, h === undefined ? null : h, k_reloj(ahora)); } catch (e) { kt = e instanceof K_LANZA ? 'LANZA' : 'ERROR ' + e.message; }
      if (js !== kt && r0.length < 3) r0.push(`${JSON.stringify(f)} ${JSON.stringify(h)} @${new REAL_DATE(ahora).toString().slice(0, 24)}: JS «${js}» · Kotlin «${kt}»`);
      const cj = tel.ctx._cuandoAvisar({ fecha: f, hora: h });
      const ck = k_cuandoAvisar({ clave: 'x', d: new Map(Object.entries({ fecha: f, hora: h }).filter(([, v]) => v !== undefined)) });
      const cjv = cj === null ? null : cj.getTime();
      if (!(cjv === ck || (cjv !== null && ck !== null && isNaN(cjv) && isNaN(ck))) && cuandos.length < 3) cuandos.push(`${JSON.stringify(f)} ${JSON.stringify(h)}: JS ${cjv} · Kotlin ${ck}`);
    }
    comprueba('fechaLegible: igual en 4,000 fechas y horas con trampas (sin ceros, número, fuera de rango, año 0099, días de cambio de horario)', !r0.length, r0.join(' | '));
    comprueba('_cuandoAvisar: el mismo instante en 4,000 (la hora que no existe y la que se repite en Matamoros, las 8:00 sin hora)', !cuandos.length, cuandos.join(' | '));
    // Las horas de los cambios de horario, una por una.
    const dst = [];
    for (const [f, h] of [['2026-03-08', '02:30'], ['2026-03-08', '02:00'], ['2026-03-08', '03:00'], ['2026-11-01', '01:30'], ['2026-11-01', '01:00'], ['2026-11-01', '02:00'], ['2027-03-14', '02:15']]) {
      const cj = tel.ctx._cuandoAvisar({ fecha: f, hora: h }).getTime();
      const ck = k_cuandoAvisar({ clave: 'x', d: new Map([['fecha', f], ['hora', h]]) });
      if (cj !== ck) dst.push(`${f} ${h}: JS ${new REAL_DATE(cj).toISOString()} · Kotlin ${new REAL_DATE(ck).toISOString()}`);
    }
    comprueba('las horas del cambio de horario (la que no existe usa la zona de antes; la repetida, la primera)', !dst.length, dst.join(' | '));
    // new Date(cerradoEn): lo que sabe leer Kotlin, contra el Date real.
    const fechasMal = [];
    let leidas = 0, inciertas = 0;
    for (let i = 0; i < 20000; i++) {
      const ms = instante() + Math.floor((azar() - 0.5) * 4 * MS_DIA);
      const d = new REAL_DATE(ms), iso = d.toISOString();
      const v = uno([iso, iso.slice(0, 19), iso.slice(0, 16), iso.slice(0, 10), iso.slice(0, 7), iso.slice(0, 4),
        iso.slice(0, 19) + '.5Z', iso.slice(0, 19) + '.123456Z', iso.replace('T', 't').replace('Z', 'z'),
        iso.slice(0, 19) + uno(['+05:00', '-06:00', '+0530', '-1200', '+23:59']), iso.slice(0, 11) + '24:00:00.000Z',
        iso.slice(0, 11) + '24:00:01Z', iso.slice(0, 5) + '13' + iso.slice(7), iso.slice(0, 8) + '32' + iso.slice(10),
        '+00' + iso.slice(0, 4) + iso.slice(4), '-000000-01-01T00:00:00Z', ms, -ms, 8.64e15, 8.64e15 + 1, 1.7, true, false,
        { a: 1 }, [iso], [], '', 'ayer', '29/9/2026', 'Sep 29 2026']);
      const js = new REAL_DATE(v).getTime();
      let kt;
      try { kt = k_instante(v === null || typeof v !== 'object' || Array.isArray(v) ? v : new Map(Object.entries(v))); }
      catch (e) { if (e instanceof K_INCIERTO) { inciertas++; continue; } throw e; }
      leidas++;
      if (!(js === kt || (isNaN(js) && isNaN(kt))) && fechasMal.length < 3) fechasMal.push(`${JSON.stringify(v)}: JS ${js} · Kotlin ${kt}`);
    }
    comprueba(`new Date(cerradoEn): el mismo instante en ${leidas} valores (ISO con y sin zona, fracciones, 24:00, número, true, objeto); ${inciertas} inciertos no se leen`,
      !fechasMal.length && leidas > 13000 && inciertas > 3000, fechasMal.join(' | '));
    const ids = [];
    for (let i = 0; i < 20000; i++) {
      const k = uno([pushKey(), pushKey() + 'ñ😀', String(Math.floor(azar() * 1e9)), '', 0, 7, 'otra', true]);
      const j = tel.ctx._idAviso(k), q = k_idAviso(k);
      if (j !== q && ids.length < 3) ids.push(`${JSON.stringify(k)}: JS ${j} · Kotlin ${q}`);
      if (q < 10000 && ids.length < 3) ids.push(`${JSON.stringify(k)}: id ${q} < 10000`);
    }
    comprueba('_idAviso: el mismo id en 20,000 claves (y nunca debajo de 10000)', !ids.length, ids.join(' | '));
    const dinero = [];
    for (let i = 0; i < 20000; i++) {
      const v = uno([Math.floor(azar() * 1e7), Math.round(azar() * 1e6) / 100, azar() * 1000, -azar() * 5000, -0.0001, 0.0005, 0.0015, 1e21, 123456.7895,
        String(Math.floor(azar() * 99999)), ' 12 ', '0x1A', '1e3', 'abc', '', true, false, null, '-0', 1.005, 999.9995]);
      const j = tel.money(v), q = k_dinero(v);
      if (j !== q && dinero.length < 3) dinero.push(`${JSON.stringify(v)}: JS «${j}» · Kotlin «${q}»`);
    }
    comprueba('money(): igual en 20,000 montos (miles, decimales, redondeo, negativos, texto, «$-0»)', !dinero.length, dinero.join(' | '));
    const orden = [];
    const letras = '0123456789-:9999 aAbBnNñÑé.TZ_/';
    for (let i = 0; i < 30000; i++) {
      const gen = () => Array.from({ length: Math.floor(azar() * 16) }, () => letras[Math.floor(azar() * letras.length)]).join('');
      const a = azar() < 0.5 ? gen() : diaLocal(REAL_DATE.UTC(2026, 8, 29), Math.floor(azar() * 9) - 4) + uno(['10:00', '99:99', '9:5', '']);
      const b = azar() < 0.5 ? gen() : diaLocal(REAL_DATE.UTC(2026, 8, 29), Math.floor(azar() * 9) - 4) + uno(['10:00', '99:99', '9:5', '']);
      const j = Math.sign(a.localeCompare(b)), q = k_compararEs(a, b);
      if (j !== q && orden.length < 3) orden.push(`«${a}» vs «${b}»: JS ${j} · Kotlin ${q}`);
    }
    comprueba('localeCompare (sin idioma, el del teléfono) igual que la tabla de HoyContrato en 30,000 pares de claves de orden', !orden.length, orden.join(' | '));
  }

  // 3 · el caso fijo, idéntico
  {
    const casos = casosFijos();
    const d = casos.find(c => c.dif);
    comprueba(`caso fijo de PendientesContratoTest (${casos.length} momentos): idéntico`, !d, d ? `${d.cuando}: ${d.dif}` : '');
  }

  // 4 · el comparador sí ve una diferencia plantada
  {
    const ahora = new REAL_DATE(2026, 8, 29, 12).getTime();
    tel.cargar(COMPROMISOS_FIJOS, CARTERA_FIJA, ahora);
    tel.campana = [];
    tel.ctx.refrescarCampana();
    const js = { n: tel.campana[0].n, panel: JSON.parse(tel.campana[0].panelJson) };
    js.panel.abiertos[0].nombre = 'Otra Persona';
    const d = k_primeraDiferencia(js, k_campana(android(COMPROMISOS_FIJOS), crudos(CARTERA_FIJA), ahora).arbol);
    comprueba('una diferencia plantada se dice con la ruta y los dos valores', /^panel\.abiertos\[0\]\.nombre: JS «Otra Persona» · nativo «/.test(d || ''), d);
  }

  // 4b · v421: lo corregido, con el JS de ahora y con el de la v420 plantado
  // (la comprobación tiene que MORDER: sobre el código viejo, falla).
  {
    const V420 = [
      [recortar(CMP_ACTUAL, 'function fechaLegible(fecha, hora)'), [
        'function fechaLegible(fecha, hora) {',
        "  if (!fecha) return '';",
        "  const [a, m, d] = fecha.split('-').map(Number);",
        '  const dt = new Date(a, m - 1, d);',
        "  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];",
        "  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];",
        '  const hoy = hoyStr();',
        '  let cuando;',
        "  if (fecha === hoy) cuando = 'Hoy';",
        '  else {',
        '    const manana = new Date(); manana.setDate(manana.getDate() + 1);',
        "    const mStr = `${manana.getFullYear()}-${String(manana.getMonth() + 1).padStart(2, '0')}-${String(manana.getDate()).padStart(2, '0')}`;",
        "    cuando = (fecha === mStr) ? 'Mañana' : `${DIAS[dt.getDay()]} ${d} ${MESES[m - 1]}`;",
        '  }',
        '  return hora ? `${cuando} · ${hora}` : cuando;',
        '}'].join('\n')],
      ["const mt = cmp.monto ? money(cmp.monto) : '';\n    const m = mt ? ' · ' + mt : '';", "const m = cmp.monto ? ' · ' + money(cmp.monto) : '';"],
    ];
    let viejo = CMP_ACTUAL, plantados = 0;
    for (const [nuevo, antes] of V420) if (viejo.includes(nuevo)) { viejo = viejo.replace(nuevo, antes); plantados++; }
    const ahora = new REAL_DATE(2026, 8, 29, 12).getTime();
    const cmp = {
      '-Ov1': { clienteKey: '-C01', tipo: 'pago', fecha: ['2026-09-29'], monto: '1,050', estado: 'pendiente' },
      '-Ov2': { clienteKey: '-C01', tipo: 'nota', fecha: 20261005, estado: 'pendiente' },
    };
    /** Lo que tiene que pasar desde la v421. Devuelve lo que no pasó. */
    const pruebas = fuente => {
      const t = telefono(fuente); t.recibidos();
      t.cargar(cmp, CARTERA_FIJA, ahora);
      const mal = [];
      let fl; try { fl = t.ctx.fechaLegible(20261005, '9:00'); } catch (e) { fl = 'lanza: ' + e.message; }
      if (fl !== '20261005 · 9:00') mal.push(`fechaLegible(20261005, '9:00') = «${fl}»`);
      t.campana = []; t.ctx.refrescarCampana();
      const c = t.campana.pop();
      const panel = c && c.panelJson ? JSON.parse(c.panelJson) : null;
      if (!panel) mal.push('la campana manda panelJson vacío (el panel se queda con lo de antes)');
      else if (!(panel.abiertos.length === 1 && panel.abiertos[0].cuandoTxt === 'Hoy')) mal.push('el panel no trae el pago de hoy: ' + c.panelJson);
      let ficha; try { ficha = JSON.parse(t.ctx._datosFicha('-C01')); } catch (e) { ficha = null; mal.push('los pendientes del cliente no abren: ' + e.message); }
      if (ficha && ficha.abiertos.map(x => x.cuandoTxt).join(' | ') !== 'Hoy | 20261005') mal.push('pendientes del cliente: ' + JSON.stringify(ficha.abiertos.map(x => x.cuandoTxt)));
      const aviso = t.ctx._textoAviso(t.ctx._COMPROMISOS['-Ov1']);
      if (aviso.body !== 'Se comprometió a pagar hoy. Verifica si entró.') mal.push(`aviso de un monto que no es número: «${aviso.body}»`);
      return mal;
    };
    const ahoraMal = pruebas(CMP_ACTUAL), antesMal = pruebas(viejo);
    comprueba('v421: una fecha que no es texto ya no tumba la campana ni los pendientes del cliente, y el aviso de un monto que no es número va sin « · »',
      !ahoraMal.length, ahoraMal.join(' | '));
    comprueba(`v421: la misma prueba sobre el compromisos.js de la v420 (plantado, ${plantados} de ${V420.length} cambios) FALLA en las 4 cosas`,
      plantados === V420.length && antesMal.length >= 4, antesMal.length + ': ' + antesMal.join(' | '));
    const kFecha = k_fechaLegible(20261005, '9:00', k_reloj(ahora));
    const kAviso = k_cuerpoAviso({ clave: '-Ov1', d: new Map([['tipo', 'pago'], ['monto', '1,050']]) });
    comprueba('v421: Kotlin (transcrito) dice lo mismo: «20261005 · 9:00» y el aviso sin « · »',
      kFecha === '20261005 · 9:00' && kAviso === 'Se comprometió a pagar hoy. Verifica si entró.', `«${kFecha}» · «${kAviso}»`);
  }

  // 5 · la v418 en compromisos.js no cambia la conducta
  {
    const { s: ANTES, n } = antesDeLaV418(CMP_ACTUAL);
    comprueba(`lo de la v418 va rotulado y se quita entero (${n.bloques} bloques, ${n.lineas} líneas, ${n.cambiadas} cambiada)`,
      n.bloques === 3 && n.lineas >= 5 && n.cambiadas === 1 && !/pendientes nativos|_datosListos|_avisosEnKotlin|_cancelarAvisosPropios|_cmpRecibidos|configurarAvisos|pendientesPideDatos|avisosCompromisos/.test(ANTES), JSON.stringify(n));
    /** Una corrida de reprogramarAvisos: las llamadas a LocalNotifications. */
    const corrida = async (fuente, cfg, { encendido = true, permiso = true, pendientes = [], cmp, db, ahora, conEspejo = true }) => {
      const t = telefono(fuente, { cfg, conEspejo });
      if (fuente === CMP_ACTUAL) t.recibidos();
      t.cargar(cmp, db, ahora);
      t.avisos = { compromisos: encendido }; t.permiso = permiso; t.pendientesLN = pendientes; t.ln = []; t.espejos = [];
      await t.ctx.reprogramarAvisos();
      return { ln: JSON.stringify(t.ln), cfgs: t.cfgs, espejos: t.espejos };
    };
    let iguales = 0, distintas = [];
    let soloCancelan = 0, malSi = [];
    for (let i = 0; i < 150; i++) {
      const ahora = instante();
      const { cmp, db } = escenario(ahora);
      const pendientes = azar() < 0.5 ? [] : [9001, 9002, 10001, uno([12345, 99999999, 10000])];
      const opc = { encendido: azar() < 0.8, permiso: azar() < 0.85, pendientes, cmp, db, ahora };
      const antes = await corrida(ANTES, 'ausente', { ...opc, conEspejo: false });
      for (const cfg of ['ausente', 'no', 'rota', 'falla']) {
        const ahoraV = await corrida(CMP_ACTUAL, cfg, opc);
        if (ahoraV.ln === antes.ln) iguales++; else if (distintas.length < 2) distintas.push(cfg + ': ' + ahoraV.ln + ' contra ' + antes.ln);
      }
      const si = await corrida(CMP_ACTUAL, 'si', opc);
      const esperado = pendientes.filter(x => x >= 10000);
      const ok = si.ln === (esperado.length ? JSON.stringify(['cancel ' + esperado.join(',')]) : '[]') && si.cfgs.length === 1 && si.cfgs[0].encendido === !!opc.encendido;
      if (ok) soloCancelan++; else if (malSi.length < 2) malSi.push(si.ln + ' ' + JSON.stringify(si.cfgs));
    }
    comprueba(`sin configurarAvisos, con {activo:false}, con el puente roto o rechazando: LocalNotifications recibe lo MISMO que antes de la v418 (${iguales} de 600)`,
      iguales === 600, distintas.join(' | '));
    comprueba(`con Kotlin a cargo ({activo:true}): JS no programa nada, solo cancela sus ids >= 10000, y le pasa el interruptor (${soloCancelan} de 150)`,
      soloCancelan === 150, malSi.join(' | '));
    // lenta: el reloj de 1 s gana y JS programa como antes
    {
      const ahora = new REAL_DATE(2026, 8, 29, 7).getTime();
      const antes = await corrida(ANTES, 'ausente', { cmp: COMPROMISOS_FIJOS, db: CARTERA_FIJA, ahora, conEspejo: false });
      const t0 = REAL_DATE.now();
      const lenta = await corrida(CMP_ACTUAL, 'lenta', { cmp: COMPROMISOS_FIJOS, db: CARTERA_FIJA, ahora });
      const ms = REAL_DATE.now() - t0;
      comprueba(`si Kotlin tarda más de 1 s, JS programa como antes (tardó ${ms} ms)`, lenta.ln === antes.ln && ms >= 950 && ms < 1450 && JSON.parse(antes.ln).length > 3, lenta.ln);
    }
    // el espejo se manda aunque el aviso esté apagado; no se manda sin datos
    {
      const ahora = new REAL_DATE(2026, 8, 29, 7).getTime();
      const apagado = await corrida(CMP_ACTUAL, 'no', { encendido: false, cmp: COMPROMISOS_FIJOS, db: CARTERA_FIJA, ahora });
      const t = telefono(CMP_ACTUAL);
      t.cargar(COMPROMISOS_FIJOS, CARTERA_FIJA, ahora);
      await t.ctx.reprogramarAvisos();
      const t2 = telefono(CMP_ACTUAL); t2.recibidos(); t2.cargar(COMPROMISOS_FIJOS, {}, ahora);
      await t2.ctx.reprogramarAvisos();
      const antesDe = t.espejos.filter(x => x.nombre === 'avisosCompromisos').length;
      const sinCartera = t2.espejos.filter(x => x.nombre === 'avisosCompromisos').length;
      comprueba('el espejo de los avisos va aunque estén apagados, y NO antes del primer onValue ni sin cartera en memoria',
        apagado.espejos.filter(x => x.nombre === 'avisosCompromisos').length === 1 && antesDe === 0 && sinCartera === 0,
        `apagado ${apagado.espejos.length} · antes ${antesDe} · sin cartera ${sinCartera}`);
    }
    // eventos de Kotlin
    {
      const ahora = new REAL_DATE(2026, 8, 29, 12).getTime();
      const t = telefono(CMP_ACTUAL);
      t.cargar(COMPROMISOS_FIJOS, CARTERA_FIJA, ahora);
      t.pendientesLN = [9001, 9002, 10001, 45678];
      t.ln = [];
      const oyentes = t.oyentes;
      for (const f of oyentes.avisosCompromisosTomados || []) f({});
      await new Promise(r => setTimeout(r, 20));
      comprueba("'avisosCompromisosTomados' cancela los de JS, solo ids >= 10000 (los 9001 y 9002 son de otro dueño)",
        JSON.stringify(t.ln) === JSON.stringify(['cancel 10001,45678']) && t.ctx.__avisosCmpUltimo && t.ctx.__avisosCmpUltimo.quien === 'kotlin', JSON.stringify(t.ln));
      const primero = t.campana[0];
      t.campana = []; t.cliente = [];
      t.ctx._cmpCliente = '-C01';
      for (const f of oyentes.pendientesPideDatos || []) f({});
      comprueba("'pendientesPideDatos' vuelve a mandar la campana y los pendientes del cliente abierto",
        t.campana.length === 1 && t.cliente.length === 1 && t.cliente[0][0] === 'actualizar', JSON.stringify([t.campana.length, t.cliente.length]));
      // datosListos
      const t2 = telefono(CMP_ACTUAL);
      t2.cargar(COMPROMISOS_FIJOS, CARTERA_FIJA, ahora);
      t2.campana = [];
      t2.ctx.__compromisosCambiaron();
      const t3 = telefono(CMP_ACTUAL);
      t3.cargar(COMPROMISOS_FIJOS, {}, ahora);
      t3.campana = [];
      t3.ctx.__compromisosCambiaron();
      comprueba('setPendientes lleva datosListos: false al enganchar (antes del primer onValue) y sin cartera en memoria; true con los dos',
        primero && primero.datosListos === false && t2.campana[0].datosListos === true && t3.campana[0].datosListos === false,
        JSON.stringify([primero && primero.datosListos, t2.campana[0] && t2.campana[0].datosListos, t3.campana[0] && t3.campana[0].datosListos]));
      // mismo n y panelJson que antes de la v418
      const { s: ANTES } = antesDeLaV418(CMP_ACTUAL);
      const tA = telefono(ANTES);
      tA.cargar(COMPROMISOS_FIJOS, CARTERA_FIJA, ahora);
      tA.campana = [];
      tA.ctx.refrescarCampana();
      const tN = telefono(CMP_ACTUAL);
      tN.cargar(COMPROMISOS_FIJOS, CARTERA_FIJA, ahora);
      tN.campana = [];
      tN.ctx.refrescarCampana();
      comprueba('setPendientes manda el mismo n y el mismo panelJson que antes de la v418 (solo se agrega datosListos)',
        tA.campana[0].n === tN.campana[0].n && tA.campana[0].panelJson === tN.campana[0].panelJson &&
        JSON.stringify(Object.keys(tN.campana[0])) === '["n","panelJson","datosListos"]');
    }
    // el timbre
    {
      const ahora = new REAL_DATE(2026, 8, 29, 12).getTime();
      const t = telefono(CMP_ACTUAL);
      t.ahora = ahora;
      await t.ctx._tocarTimbre(k_reloj(ahora).hoy);
      await t.ctx._tocarTimbre(k_reloj(ahora).manana);
      comprueba('el timbre (aviso-ahora): POST sin cuerpo a SITIO_FUNCIONES/aviso-ahora, y solo con fecha de HOY',
        t.fetch.length === 1 && t.fetch[0].url === 'https://magenta-chaja-f4a2b0.netlify.app/.netlify/functions/aviso-ahora' &&
        t.fetch[0].metodo === 'POST' && t.fetch[0].cuerpo === undefined, JSON.stringify(t.fetch));
    }
  }

  console.log(`\n  ── espejo de los pendientes · ${zona} ──`);
  for (const h of hechos) console.log(h);
  for (const f of fallos) console.log(f);
  return fallos.length;
}

// ════════════════════════════════════════════════════════════════════
// LO QUE NO DEPENDE DE LA ZONA (proceso padre): las piezas conectadas
// ════════════════════════════════════════════════════════════════════
function estaticas() {
  const hechos = [], fallos = [];
  const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push((ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '\n      ' + detalle : ''));
  const kt = NUCLEO('PendientesContrato.kt');
  comprueba('PendientesContrato.kt es Kotlin puro: sin Android, sin Capacitor, sin org.json',
    !/^import (android|com\.getcapacitor|org\.json)/m.test(kt));
  comprueba('los textos que arma Kotlin son los de compromisos.js (tipos, estados, avisos, días y meses)',
    ['Compromiso de pago', 'Nota con fecha', 'Se pasó', 'Cumplió', 'No cumplió', 'Venció', 'Su día de pago: ',
      'Se comprometió a pagar hoy', '. Verifica si entró.', 'Tienes una nota para hoy.', '"Hoy"', '"Mañana"', '99:99']
      .every(x => kt.includes(x)) &&
    ["l: 'Compromiso de pago'", "l: 'Nota con fecha'", "'Se pasó'", "'Cumplió'", "'No cumplió'", "'Venció'", "'Su día de pago: '",
      'Se comprometió a pagar hoy${m}. Verifica si entró.', "'Tienes una nota para hoy.'", "'99:99'"].every(x => FUENTE_CMP.includes(x)) &&
    /DIAS = arrayOf\("Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"\)/.test(kt) &&
    /MESES = arrayOf\("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"\)/.test(kt) &&
    FUENTE_CMP.includes("const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];") &&
    FUENTE_CMP.includes("const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];"));
  comprueba('ESTADOS en el mismo orden en los dos lados',
    /val ESTADOS = listOf\("pendiente", "cumplido", "incumplido", "vencido"\)/.test(kt) &&
    FUENTE_CMP.includes("export const ESTADOS = ['pendiente', 'cumplido', 'incumplido', 'vencido'];"));
  comprueba('_idAviso: el mismo hash y el mismo piso (10000) en los dos lados',
    /h = \(h\.toLong\(\) \* 31L \+ ch\.code\.toLong\(\)\)\.toInt\(\)/.test(kt) && /return 10000 \+ Math\.abs\(h % 2000000000\)/.test(kt) &&
    FUENTE_CMP.includes('h = (h * 31 + s.charCodeAt(i)) | 0;') && FUENTE_CMP.includes('return 10000 + Math.abs(h % 2000000000);'));

  // ── Las piezas nativas, con los nombres que usa JS ──
  const K = (dir, f) => KT(dir, 'java', 'mx', 'controla', 'convau', f);
  const plugin = K('campana', 'CampanaPlugin.kt'), directos = K('campana', 'PendientesDirectos.kt');
  const espejo = K('campana', 'EspejoPendientes.kt'), avisos = K('avisos', 'AvisosCompromisos.kt');
  const alarma = K('avisos', 'AvisoAlarma.kt'), reinicio = K('avisos', 'AvisosReinicio.kt');
  const panel = K('panel', 'PanelPendientesSheet.kt'), hojaCliente = K('panel', 'PendientesClienteSheet.kt');
  const puerta = K('firebase', 'EspejosDesdeJs.kt'), puente = K('firebase', 'FirebaseNativeBridge.kt');
  const iaMensajes = leer('www', 'ia-mensajes.js');
  const flujo = leer('.github', 'workflows', 'build-apk.yml');
  const cuerpo = (fuente, inicio) => { try { return recortar(fuente, inicio); } catch (e) { return ''; } };

  comprueba('setPendientes: Kotlin lee n, panelJson y datosListos, y se lo pasa a PendientesDirectos (con el camino de siempre si no lo toma)',
    /call\.getInt\("n"\)/.test(plugin) && /call\.getString\("panelJson"\)/.test(plugin) && /call\.data\.has\("datosListos"\)/.test(plugin) &&
    /PendientesDirectos\.deJsPanel\(n, panelJson, datosListos\)/.test(plugin) && /if \(!tomado\) \{\s*CampanaNav\.actualizar\(n\)/.test(plugin) &&
    FUENTE_CMP.includes('P.setPendientes({ n, panelJson, datosListos: _datosListos() })'));
  comprueba('abrir/actualizarPendientesCliente pasan por PendientesDirectos; el clienteKey del JSON es el de _datosFicha',
    /PendientesDirectos\.abrirClienteDeJs\(act, json\)/.test(plugin) && /PendientesDirectos\.deJsCliente\(json\)/.test(plugin) &&
    /optString\("clienteKey"/.test(directos) && /return JSON\.stringify\(\{\s*clienteKey,/.test(FUENTE_CMP));
  comprueba('Campana.configurarAvisos: el método, lo que lee (encendido) y lo que contesta (activo, motivo) son lo que usa JS',
    /@PluginMethod\s*\n\s*fun configurarAvisos\(call: PluginCall\)/.test(plugin) && /call\.getBoolean\("encendido"/.test(plugin) &&
    /o\.put\("activo", e\.aCargo\)/.test(plugin) && /o\.put\("motivo", e\.motivo\)/.test(plugin) &&
    FUENTE_CMP.includes('P.configurarAvisos({ encendido: !!encendido })') && FUENTE_CMP.includes('fin(!!(r && r.activo), (r && r.motivo) || \'\')'));
  const eventos = ['pendientesPideDatos', 'avisosCompromisosTomados'];
  comprueba(`los dos eventos nuevos los emite Kotlin por CampanaPlugin y los escucha JS en Campana (${eventos.join(', ')})`,
    /CampanaPlugin\.emitirEvento\("pendientesPideDatos"/.test(directos) && /CampanaPlugin\.emitirEvento\("avisosCompromisosTomados"/.test(avisos) &&
    eventos.every(e => FUENTE_CMP.includes(`P.addListener('${e}'`)));
  // Los avisos de las acciones: exactamente los textos de _panelAccion y _fichaAccion.
  const textosPanel = [...cuerpo(FUENTE_CMP, 'async function _panelAccion(d)').matchAll(/_avisoNativo\('([^']+)'\)/g)].map(m => m[1]);
  const textosFicha = [...cuerpo(FUENTE_CMP, 'async function _fichaAccion(d)').matchAll(/_avisoFicha\('([^']+)'\)/g)].map(m => m[1]);
  comprueba(`las acciones nativas avisan con los MISMOS textos que JS (${textosPanel.length + textosFicha.length})`,
    textosPanel.length === 2 && textosFicha.length === 5 && [...textosPanel, ...textosFicha].every(t => directos.includes('"' + t + '"')),
    [...textosPanel, ...textosFicha].filter(t => !directos.includes('"' + t + '"')).join(' | '));
  const accPanel = cuerpo(directos, 'fun accionPanel(accion: String, key: String, estado: String): Boolean');
  const accCliente = cuerpo(directos, 'fun accionCliente(accion: String, extras: Map<String, String>): Boolean');
  comprueba('panel: Kotlin resuelve solo cerrar y reabrir (escribir y ver ficha siguen yendo a JS), con Escrituras y la compuerta',
    /if \(accion != "cerrar" && accion != "reabrir"\) return false/.test(accPanel) && /Escrituras\.cerrarCompromiso\(/.test(accPanel) &&
    /Escrituras\.reabrirCompromiso\(/.test(accPanel) && /motivoParaJs\(EspejoPendientes\.panel\)/.test(accPanel) &&
    /if \(PendientesDirectos\.accionPanel\(accion, item\.key, estado\)\) return\s*\n\s*CampanaPlugin\.emitirEvento\("panelAccion"/.test(panel));
  comprueba('pendientes del cliente: guardar, cerrar, reabrir y borrar en Kotlin (crear con Escrituras, borrar con remove), con la compuerta',
    /Escrituras\.crearCompromiso\(extras, ahora\)/.test(accCliente) && /Escrituras\.cerrarCompromiso\(extras\["key"\]/.test(accCliente) &&
    /Escrituras\.reabrirCompromiso\(extras\["key"\]\)/.test(accCliente) && /FirebaseNativeBridge\.escribir\("remove", ruta, null\)/.test(directos) &&
    /motivoParaJs\(EspejoPendientes\.cliente\)/.test(accCliente) && /Escrituras\.ESCRIBIR_NATIVO/.test(directos) &&
    /if \(PendientesDirectos\.accionCliente\(accion, extras\)\) return\s*\n\s*CampanaPlugin\.emitirEvento\("fichaAccion"/.test(hojaCliente));
  comprueba('sin sesión nativa (Emision con motivo) la acción se deja a JS; el guardado toca el timbre solo al confirmarse',
    (directos.match(/if \(em\.motivo != null\) return aJs\(em\.motivo\)/g) || []).length === 2 &&
    /alListo = \{ vibrarExito\(\); tocarTimbre\(fecha\); repintar\(\) \}/.test(accCliente));
  const sitio = (iaMensajes.match(/export const SITIO_FUNCIONES = '([^']+)'/) || [])[1];
  comprueba('el timbre de Kotlin: la MISMA URL (SITIO_FUNCIONES de ia-mensajes.js)/aviso-ahora, POST sin cuerpo, solo con fecha de hoy',
    !!sitio && directos.includes(`const val SITIO_FUNCIONES = "${sitio}"`) && /URL\("\$SITIO_FUNCIONES\/aviso-ahora"\)/.test(directos) &&
    /requestMethod = "POST"/.test(directos) && /setFixedLengthStreamingMode\(0\)/.test(directos) &&
    /if \(fecha != PendientesContrato\.hoy\(System\.currentTimeMillis\(\)\)\) return/.test(directos) &&
    FUENTE_CMP.includes("await fetch(`${base}/aviso-ahora`, { method: 'POST' });"), sitio);
  comprueba('la vibración de éxito es el patrón de Haptics (SUCCESS)',
    /longArrayOf\(0, 35, 65, 21\), intArrayOf\(0, 250, 0, 180\)/.test(directos));
  const grupo = (FUENTE_CMP.match(/const AVISO_GRUPO = '([^']+)'/) || [])[1];
  const clave = (FUENTE_CMP.match(/const AVISO_CLAVE = '([^']+)'/) || [])[1];
  comprueba('los avisos de Kotlin: el grupo y el interruptor de JS, el canal y el ícono de LocalNotifications, al tocar el MainActivity',
    !!grupo && avisos.includes(`const val GRUPO = "${grupo}"`) && !!clave && avisos.includes(`const val CLAVE_ENCENDIDO = "aviso:${clave}"`) &&
    /const val CANAL = "default"/.test(avisos) && /setSmallIcon\(android\.R\.drawable\.ic_dialog_info\)/.test(avisos) &&
    /Intent\.FLAG_ACTIVITY_SINGLE_TOP or Intent\.FLAG_ACTIVITY_CLEAR_TOP/.test(avisos) && /putExtra\(EXTRA_TOQUE, clave\)/.test(avisos) &&
    /setExactAndAllowWhileIdle\(AlarmManager\.RTC_WAKEUP/.test(avisos) && /setAndAllowWhileIdle\(AlarmManager\.RTC_WAKEUP/.test(avisos) &&
    /nm\.notify\(ETIQUETA, id, n\)/.test(avisos) && /PendientesContrato\.avisos\(lectura\.valor, crudos, ahora\)/.test(avisos));
  comprueba('el toque del aviso de Kotlin abre el panel en ese pendiente: CampanaPlugin lo recoge al crearse y con la app viva',
    /PendientesDirectos\.alTocarAviso\(activity\?\.intent, activity\)/.test(plugin) && /override fun handleOnNewIntent\(intent: Intent\)/.test(plugin) &&
    /getStringExtra\(AvisosCompromisos\.EXTRA_TOQUE\)/.test(directos) && /PanelPendientesSheet\.abrir\(act, key\)/.test(directos) &&
    /P\.abrirPanel\(\{ key \}\)/.test(FUENTE_CMP));
  const iPaso = flujo.indexOf('- name: Declarar el receptor de los avisos en el manifest');
  comprueba('reutiliza AvisoAlarma (su acción propia) y AvisosReinicio: sin receptor ni paso nuevo en el manifest',
    /if \(intent\.action == AvisosCompromisos\.ACCION\) \{\s*AvisosCompromisos\.publicar\(context, intent\)/.test(alarma) &&
    /intent\.action != AvisosNativos\.ACCION/.test(alarma) && /AvisosCompromisos\.restaurar\(context\)/.test(reinicio) &&
    /Intent\(ctx, AvisoAlarma::class\.java\)\.setAction\(ACCION\)/.test(avisos) && iPaso > 0 &&
    !/BroadcastReceiver|: AppCompatActivity|: Activity\(/.test(avisos + directos + espejo));
  comprueba('JS pregunta a Kotlin ANTES de programar, y si Kotlin los tiene solo cancela los suyos',
    /const encendido = window\.avisoActivo && window\.avisoActivo\(AVISO_CLAVE\);\s*\n.*\n\s*if \(await _avisosEnKotlin\(encendido\)\) \{/.test(FUENTE_CMP) &&
    /configurar\(ctx: Context, encendido: Boolean\): Estado/.test(avisos) && /else cancelarTodos\(app, "los programa JS: " \+ e\.motivo\)/.test(avisos));
  comprueba('interruptores encendidos: DIRECTO, ACCIONES_NATIVAS, EspejoPendientes.ACTIVO y AvisosCompromisos.ACTIVO',
    /const val DIRECTO = true/.test(directos) && /const val ACCIONES_NATIVAS = true/.test(directos) &&
    /const val ACTIVO = true/.test(espejo) && /const val ACTIVO = true/.test(avisos));
  comprueba('Kotlin repinta con las escuchas del puente (alCambiarNodo), sin escuchas nuevas de Firebase',
    /FirebaseNativeBridge\.alCambiarNodo\("compromisos", "pendientes"\)/.test(directos) && /FirebaseNativeBridge\.alCambiarNodo\("clientes", "pendientes"\)/.test(directos) &&
    /FirebaseNativeBridge\.alCambiarNodo\("compromisos", "avisosCompromisos"\)/.test(avisos) &&
    !/addValueEventListener|addListenerForSingleValueEvent|getReference/.test(directos + espejo + avisos));
  comprueba('el espejo de los avisos: la rama de EspejosDesdeJs con el nombre y la entrada que manda JS',
    /"avisosCompromisos" -> \{/.test(puerta) && /entrada\.optLong\("ahoraMs"/.test(puerta) &&
    /PendientesContrato\.avisos\(lectura\.valor, crudos, ahoraMs\)\.arbol/.test(puerta) &&
    FUENTE_CMP.includes("window._espejoNativo('avisosCompromisos', { ahoraMs: ahoraE }, avisosE);"));
  // Permisos: la línea de Kotlin al final del diagnóstico y la de JS al final del detalle.
  const diag = cuerpo(puente, 'fun diagnostico(): JSObject');
  const detalle = cuerpo(html, 'function _ajFirebaseDetalle()');
  comprueba('Permisos: «pendientes» es lo último del diagnóstico y _ajFbPendientesTexto lo último del detalle',
    /o\.put\("pendientes", PendientesDirectos\.resumen\(\)\).*\n\s*return o\s*\n\s*\}$/.test(diag) && /_ajFbPendientesTexto\(\);\s*\n\}$/.test(detalle));
  {
    const codigo = cuerpo(html, 'function _ajFbPendientesTexto()');
    const pinta = (diagJs, ultimo) => {
      const c = vm.createContext({ Date: REAL_DATE, _ajFirebaseDiag: diagJs, window: { __avisosCmpUltimo: ultimo } });
      vm.runInContext(codigo + '\nglobalThis.__t = _ajFbPendientesTexto();', c);
      return c.__t;
    };
    const campos = ['directo', 'acciones', 'panel', 'cliente', 'compuerta', 'repintados', 'deJsPintados', 'deJsOmitidos', 'devueltas',
      'pedidos', 'incierto', 'abiertos', 'accionesNativas', 'accionesAJs', 'ultimoMotivoAccion', 'ultimoFalloAccion', 'timbres', 'ultimoTimbre', 'avisos'];
    const camposAvisos = ['activo', 'aCargo', 'motivo', 'encendido', 'programados', 'proximo', 'sinPublicar', 'ultimoSinPublicar'];
    const k = pinta({ pendientes: { directo: true, acciones: true, accionesNativas: 3, accionesAJs: 0,
      panel: { compuerta: '', repintados: 5, deJsPintados: 1, deJsOmitidos: 4 }, cliente: { compuerta: 'el espejo aún no confirma ninguna comparación en esta sesión', repintados: 0, deJsPintados: 2 },
      avisos: { activo: true, aCargo: true, motivo: '', encendido: true, programados: 2, proximo: '30/9/2026 8:00' } } }, null);
    const j = pinta({ pendientes: { directo: true, acciones: true, accionesNativas: 0, accionesAJs: 1, ultimoMotivoAccion: 'sin sesión nativa',
      panel: { compuerta: 'el lado nativo aún no lee compromisos y cartera' }, cliente: {},
      avisos: { activo: true, aCargo: false, motivo: 'el lado nativo aún no lee compromisos y cartera' } } },
      { quien: 'js', motivo: 'sin datos nativos', ms: new REAL_DATE(2026, 8, 29, 12, 5).getTime() });
    comprueba('Permisos: dice quién pinta cada pieza y por qué, las acciones y quién tiene los avisos (con la función REAL)',
      /Campana y panel del día: los pinta Kotlin/.test(k) && /Pendientes del cliente: los pinta JS — el espejo aún no confirma/.test(k) &&
      /Botones: 3 en Kotlin · 0 por JS/.test(k) && /los programa Kotlin \(AlarmManager\) — 2 programados, el próximo 30\/9\/2026 8:00/.test(k) &&
      /los programa JS \(LocalNotifications\) — el lado nativo aún no lee/.test(j) && /\(último: sin sesión nativa\)/.test(j) &&
      /\(12:05\): los programó JS — sin datos nativos/.test(j) && pinta({ conectado: true }, null) === '' &&
      campos.every(c => directos.includes(`.put("${c}"`)) && camposAvisos.every(c => avisos.includes(`o.put("${c}"`)), k + '\n' + j);
  }
  return { hechos, fallos };
}

function hijo(zona, flag) {
  const env = { ...process.env, TZ: zona, LANG: 'es_MX.UTF-8', LC_ALL: 'es_MX.UTF-8' };
  const r = spawnSync(process.execPath, [AQUI, flag], { env, encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.error) throw r.error;
  return r;
}

// ════════════════════════════════════════════════════════════════════
if (process.argv.includes('--zona-hija')) {
  process.exit(await unaZona() ? 1 : 0);
} else if (process.argv.includes('--junit-hija')) {
  console.log(JSON.stringify(casosFijos()));
  // Antes de salir, que llegue todo lo escrito: con la salida a una tubería (spawnSync, el CI), process.exit() corta lo que quedó en cola (v476: banco-angel daba 18 de 175 casos con la máquina cargada).
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
} else {
  const casos = [];
  for (const z of ZONAS) {
    const r = hijo(z, '--junit-hija');
    if (r.status !== 0) { console.error(r.stdout + r.stderr); process.exit(1); }
    casos.push(...JSON.parse(r.stdout));
  }
  const bloque = bloqueKotlin(casos);
  if (process.argv.includes('--junit')) {
    // Se imprime lo que devuelve el JS de PRODUCCIÓN: el esperado de
    // PendientesContratoTest no lo escribe nadie a mano. Se pega entre los
    // dos rótulos del archivo de prueba.
    console.log(bloque);
    const d = casos.find(c => c.dif);
    if (d) console.error(`\n  ✗ OJO: el port difiere en ${d.zona} ${d.cuando}: ${d.dif}`);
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
    `PendientesContratoTest.kt trae el caso fijo que da hoy el JS (${casos.length} momentos en ${ZONAS.length} zonas)` +
    (actual === bloque ? '' : '\n      regenerarlo: node herramientas/espejo-pendientes.mjs --junit'));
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
