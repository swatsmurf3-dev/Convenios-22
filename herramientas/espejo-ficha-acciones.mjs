#!/usr/bin/env node
/**
 * espejo-ficha-acciones.mjs — la ficha sin JS, sin compilar (v418)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * Desde la v418 Kotlin hace lo que antes hacía JS en la ficha:
 *
 *   · FichaPendientes.kt   ← _fichaPendientes (los pendientes de la ficha)
 *   · FichaFotosMemoria.kt ← la memoria de window._fotoFicha (40, media hora, reloj de 2,5 s)
 *   · FichaAcciones.kt     ← el oyente 'accionCliente' y lo que llama:
 *                            llamar, compartirFichaCliente (+compartirTexto),
 *                            verEnMapa, marcarNoContactable, reactivarContacto,
 *                            eliminarClienteSinPreguntar (+fotosBorrarTodas),
 *                            registrarPago, y el menú _abrirMenuCliente
 *                            (+eliminarCliente)
 *
 * Kotlin no se puede ejecutar aquí, así que este archivo:
 *
 *   1. TRANSCRIBE esos archivos a JS (k_*), junto con Escrituras.registrarPago
 *      y la forma en que AccionesFicha.kt ejecuta un plan (pregunta → zona →
 *      escritura → borrados → aviso). Lo que ya está portado y comprobado en
 *      otra herramienta se usa por su función JS equivalente: las fechas y
 *      fmt de FichaContrato (espejo-ficha.mjs), Number() y parseFloat
 *      (espejo-ficha.mjs, espejo-escrituras.mjs).
 *   2. EJECUTA las funciones REALES de www/index.html y www/fotos-cliente.js
 *      —recortadas del archivo, no copiadas— en un `vm` con el reloj fijo,
 *      un Firebase simulado (que valida como el SDK: undefined, NaN e
 *      Infinity lanzan), el oyente 'accionCliente' de verdad, y el menú
 *      HTML de verdad (se lee su innerHTML y se ejecutan sus onclick).
 *   3. Los compara sobre miles de clientes al azar con las trampas de la
 *      cartera real, en CINCO zonas horarias (cada una en su propio
 *      proceso): Monterrey, UTC, Los Ángeles, Santiago y Tokio.
 *
 * Y dos pruebas NEGATIVAS: si alguien ordena los pendientes solo por la
 * hora, o le da a Escrituras el historial del SDK de Android sin ponerlo
 * en el orden de JS, esto lo tiene que ver.
 *
 * LO QUE NO VE
 * ------------
 * El Kotlin en sí (tipos, API, hilos, Intents, diálogos) — eso lo
 * compila el CI y lo prueban FichaAccionesTest y FichaContratoTest con
 * casos generados aquí (--junit). Tampoco la ICU del WebView frente a la
 * de Node (solo en el alfabeto de las horas, que es el mismo en toda
 * CLDR) ni cómo el WebView normaliza la URL del mapa antes de dársela a
 * Android: eso solo lo dice el teléfono.
 *
 * Uso:  node herramientas/espejo-ficha-acciones.mjs [.]            (todo)
 *       node herramientas/espejo-ficha-acciones.mjs --junit        (los casos fijos de FichaAccionesTest, en JSON)
 *       node herramientas/espejo-ficha-acciones.mjs --junit=kotlin (FichaAccionesTest.kt completo)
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
const RAIZ_APP = !argRuta ? RAIZ : (statSync(argRuta).isDirectory() ? argRuta : join(dirname(argRuta), '..'));
const RUTA_HTML = join(RAIZ_APP, 'www', 'index.html');
const RUTA_FOTOS = join(RAIZ_APP, 'www', 'fotos-cliente.js');
const KT = n => readFileSync(join(RAIZ, 'native-plugins', 'nucleo', 'java', 'mx', 'controla', 'convau', n), 'utf8');
const KT_CONTRATO = KT('FichaContrato.kt');
const KT_PEND = KT('FichaPendientes.kt');
const KT_MEM = KT('FichaFotosMemoria.kt');
const KT_ACC = KT('FichaAcciones.kt');
const KT_ESC = KT('Escrituras.kt');
const REAL_DATE = Date;
const MS_DIA = 86400000;

// ════════════════════════════════════════════════════════════════════
// LO QUE SE LEE DEL KOTLIN
// ════════════════════════════════════════════════════════════════════
function cadena(kt, inicio) {
  const i = kt.indexOf(inicio);
  if (i < 0) throw new Error('no está en el Kotlin: ' + inicio);
  const m = /^\s*"((?:[^"\\]|\\.)*)"/.exec(kt.slice(i + inicio.length));
  if (!m) throw new Error('sin cadena tras: ' + inicio);
  return m[1].replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\(.)/g, (_, c) => ({ n: '\n', t: '\t', '"': '"', '\\': '\\', $: '$' })[c] ?? c);
}
const numeroKt = (kt, re) => { const m = re.exec(kt); if (!m) throw new Error('no está en el Kotlin: ' + re); return m; };
const K_ZONA_NC = cadena(KT_ACC, 'const val ZONA_NC = ');
const K_MARCA = cadena(KT_ACC, 'const val MARCA = ');
const K_MAPS = cadena(KT_ACC, 'const val MAPS = ');
const K_SIN_CODIFICAR = cadena(KT_ACC, 'private const val SIN_CODIFICAR = ');
const K_MAX = Number(numeroKt(KT_MEM, /const val MAX = (\d+)/)[1]);
const K_TTL = (() => { const m = numeroKt(KT_MEM, /const val TTL_MS = ([\dL *]+)\n/); return m[1].split('*').map(x => Number(x.trim().replace(/L$/, ''))).reduce((a, b) => a * b, 1); })();
const K_ESPERA = Number(numeroKt(KT_MEM, /const val ESPERA_MS = (\d+)L/)[1]);
const K_ORIGENES = ['SIN_FOTOS', 'MEMORIA', 'RED', 'AGOTADO', 'ERROR'].map(n => cadena(KT_MEM, `const val ${n} = `));
const [O_SIN, O_MEM, O_RED, O_AGOT, O_ERR] = K_ORIGENES;
const RE_INDICE = new RegExp('^(?:' + cadena(KT_CONTRATO, 'private val INDICE = Regex(') + ')$');
const RE_ENTERO_FB = new RegExp('^(?:' + cadena(KT_CONTRATO, 'private val ENTERO_FIREBASE = Regex(') + ')$');

// Los textos que la transcripción escribe tal cual tienen que estar tal cual en el Kotlin.
const TEXTOS_FIJOS = [
  [KT_ACC, '"Ya estaba en Cambio de domicilio"'], [KT_ACC, '"No se pudo marcar"'], [KT_ACC, '"$n → No contactable"'],
  [KT_ACC, '"No se pudo reactivar"'], [KT_ACC, '" reactivado"'], [KT_ACC, '" en "'], [KT_ACC, '"Eliminando…"'],
  [KT_ACC, '"Eliminado"'], [KT_ACC, '"Error al eliminar"'], [KT_ACC, '"Registrando…"'], [KT_ACC, '"¡Pago de "'],
  [KT_ACC, '" registrado!"'], [KT_ACC, 'Aviso("Error", false)'], [KT_ACC, '"Escribe primero el domicilio."'],
  [KT_ACC, '"¿Marcar a "'], [KT_ACC, '" como no contactable?\\n\\nSe moverá a la zona \\"Cambio de domicilio\\" y saldrá de su ruta normal hasta que lo reactives."'],
  [KT_ACC, '"este cliente"'], [KT_ACC, '"¿Eliminar a \\"$nombre\\"? No se puede deshacer."'], [KT_ACC, '"👤 "'], [KT_ACC, '"#"'],
  [KT_ACC, '"📞 "'], [KT_ACC, '"📍 "'], [KT_ACC, '"Día de pago: "'], [KT_ACC, '"Cuota: "'], [KT_ACC, '" · "'], [KT_ACC, '" pagos"'],
  [KT_ACC, '"Saldo pendiente: "'], [KT_ACC, '"Liquidado"'], [KT_ACC, '"Estado: "'], [KT_ACC, '"tel:"'],
  [KT_ACC, '"Ver ficha completa"'], [KT_ACC, '"Editar cliente"'], [KT_ACC, '"Marcar No contactable"'],
  [KT_ACC, '"Reactivar contacto (volver a $z)"'], [KT_ACC, '"Reactivar contacto"'], [KT_ACC, '"Eliminar cliente"'],
  [KT_ACC, '"fotosClientes/$clave", "fotosMini/$clave"'], [KT_ACC, 'marca = "cobrar"'],
];

// ════════════════════════════════════════════════════════════════════
// LADO KOTLIN — transcripción
// ════════════════════════════════════════════════════════════════════
const g = (c, k) => (c instanceof Map ? (c.has(k) ? c.get(k) : null) : (c && typeof c === 'object' && k in c ? c[k] : null));

// FichaContrato: las verdades de JS (transcritas; las mismas que en espejo-ficha.mjs).
function k_verdadero(v) {
  if (v == null) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return !isNaN(v) && Math.abs(v) > 0;
  if (typeof v === 'string') return v.length > 0;
  return true;
}
const k_o = (v, def) => (k_verdadero(v) ? v : def);
function k_texto(v) {
  if (v == null) return 'undefined';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return String(v);
  if (v instanceof Map) return '[object Object]';
  if (Array.isArray(v)) return v.map(x => (x == null ? '' : k_texto(x))).join(',');
  return String(v);
}
function k_primitivo(v) {
  if (v == null) return null;
  if (typeof v === 'string' || typeof v === 'boolean' || typeof v === 'number') return v;
  if (v instanceof Map) return '[object Object]';
  if (Array.isArray(v)) return k_texto(v);
  return String(v);
}
/** FichaContrato.numero; su textoANumero es Number(texto) (espejo-ficha.mjs lo prueba). */
function k_numero(v) {
  const p = k_primitivo(v);
  if (p == null) return NaN;
  if (typeof p === 'boolean') return p ? 1 : 0;
  if (typeof p === 'number') return p;
  return Number(p);
}
function k_sumar(a, b) { const p = k_primitivo(a); return typeof p === 'string' ? p + String(b) : k_numero(p) + b; }
function k_indiceDeArreglo(k) { if (k.length <= 10 && RE_INDICE.test(k)) { const n = Number(k); return n <= 4294967294 ? n : null; } return null; }
function k_enteroFirebase(k) { if (!RE_ENTERO_FB.test(k)) return null; const n = Number(k); return n >= -2147483648 && n <= 2147483647 ? n : null; }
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
/** Lo que vive en FichaContrato y ya compara espejo-ficha.mjs: por su función JS real (se llena en el hijo). */
const FC = { fichaFecha: null, fechaDeCalendario: null, fmt: null, estado: null, estadoTexto: null };
const plano = v => { if (v instanceof Map) { const o = {}; for (const [k, x] of v) o[String(k)] = plano(x); return o; } if (Array.isArray(v)) return v.map(plano); return v; };

// FichaPendientes.kt
let NEGATIVA_PENDIENTES = false;
function k_peso(c) { if (c === '-') return 0; if (c === ':') return 1; if (c === '.') return 2; if (c >= '0' && c <= '9') return 10 + c.charCodeAt(0) - 48; return -1; }
function k_compararComoLocale(a, b) {
  if ([...a].every(c => k_peso(c) >= 0) && [...b].every(c => k_peso(c) >= 0)) {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) { const d = k_peso(a[i]) - k_peso(b[i]); if (d !== 0) return d < 0 ? -1 : 1; }
    return Math.sign(a.length - b.length);
  }
  return a < b ? -1 : a > b ? 1 : 0;
}
function k_enOrdenJs(v) {
  if (!k_verdadero(v)) return [];
  if (Array.isArray(v)) return [...v];
  if (v instanceof Map) return [...v.keys()].map(String).sort(k_ordenObjectValues).map(k => v.get(k));
  return [];
}
const k_cuando = x => { const t = FC.fechaDeCalendario(g(x, 'fecha')); return isNaN(t) ? Infinity : t; };
const k_hora = x => k_texto(k_o(g(x, 'hora'), ''));
function k_pendientes(compromisos, clave) {
  const abiertos = [];
  for (const x of k_enOrdenJs(compromisos)) {
    if (!(x instanceof Map)) continue;
    if (g(x, 'clienteKey') !== clave) continue;
    if (g(x, 'estado') !== 'pendiente') continue;
    abiertos.push(x);
  }
  const orden = NEGATIVA_PENDIENTES
    ? (a, b) => k_compararComoLocale(k_hora(a), k_hora(b))
    : (a, b) => { const d = k_cuando(a) - k_cuando(b); return (!isNaN(d) && d !== 0) ? (d < 0 ? -1 : 1) : k_compararComoLocale(k_hora(a), k_hora(b)); };
  return abiertos.sort(orden).map(x => {
    const fecha = FC.fichaFecha(g(x, 'fecha'));
    return {
      fecha: fecha === '' ? k_texto(k_o(g(x, 'fecha'), '')) : fecha,
      monto: (g(x, 'tipo') === 'pago' && k_verdadero(g(x, 'monto'))) ? FC.fmt(g(x, 'monto')) : '',
      texto: k_o(g(x, 'nota'), ''),
    };
  });
}

// FichaFotosMemoria.kt + FichaCompleta.leerFotos (con un reloj simulado)
function k_Memoria() {
  const mapa = new Map();
  return {
    buscar(cid, ahora) { const e = mapa.get(cid); if (e && (ahora - e.t) < K_TTL) { mapa.delete(cid); mapa.set(cid, e); return { valor: e.valor }; } if (e) mapa.delete(cid); return null; },
    guardar(cid, valor, ahora) { mapa.set(cid, { valor, t: ahora }); while (mapa.size > K_MAX) mapa.delete(mapa.keys().next().value); },
    olvidar(cid) { mapa.delete(cid); },
    claves() { return [...mapa.keys()]; },
  };
}
const k_foto = (valor, cual) => { const v = g(valor instanceof Map || (valor && typeof valor === 'object' && !Array.isArray(valor)) ? valor : null, cual); return typeof v === 'string' ? v : ''; };
const k_banderas = c => k_verdadero(g(c, 'fotoPersona')) || k_verdadero(g(c, 'fotoDomicilio'));
const k_comparable = o => o === O_SIN || o === O_MEM || o === O_RED;

// Escrituras.registrarPago (transcrito: el cálculo de la v417 con la entrada del SDK de Android)
const e_verdadero = v => { if (v == null) return false; if (typeof v === 'boolean') return v; if (typeof v === 'number') return v !== 0 && !isNaN(v); if (typeof v === 'string') return v.length > 0; return true; };
const e_o = (a, b) => (e_verdadero(a) ? a : b);
function e_textoJs(v) { if (v == null) return 'undefined'; if (v instanceof Map) return '[object Object]'; if (Array.isArray(v)) return v.map(x => (x == null ? '' : e_textoJs(x))).join(','); return String(v); }
const e_primitivo = v => ((v instanceof Map || Array.isArray(v)) ? e_textoJs(v) : v);
function e_aNumero(v) { if (v == null) return NaN; if (typeof v === 'boolean') return v ? 1 : 0; if (typeof v === 'number') return v; if (typeof v === 'string') return Number(v); return Number(e_textoJs(v)); }
function e_menorJs(a, b) { const pa = e_primitivo(a), pb = e_primitivo(b); if (typeof pa === 'string' && typeof pb === 'string') return pa < pb; const x = e_aNumero(pa), y = e_aNumero(pb); if (isNaN(x) || isNaN(y)) return null; return x < y; }
const e_menor = (a, b) => e_menorJs(a, b) === true;
const e_menorOIgual = (a, b) => e_menorJs(b, a) === false;
const e_mayorOIgual = (a, b) => e_menorJs(a, b) === false;
function e_estrictoIgual(a, b) { if (a == null || b == null) return a == null && b == null; if (typeof a === 'number' && typeof b === 'number') return a === b; if (typeof a === 'string' && typeof b === 'string') return a === b; if (typeof a === 'boolean' && typeof b === 'boolean') return a === b; return a === b && typeof a === 'object'; }
function e_suma(a, b) { const pa = e_primitivo(a), pb = e_primitivo(b); if (typeof pa === 'string' || typeof pb === 'string') return e_textoJs(pa) + e_textoJs(pb); return e_aNumero(pa) + e_aNumero(pb); }
function e_esIndiceJs(k) { if (!k.length || k.length > 10 || !/^\d+$/.test(k)) return false; if (k.length > 1 && k[0] === '0') return false; return Number(k) <= 4294967294; }
// Escrituras.historial. v421: sin los huecos (null/undefined), como getHist.
function e_historial(h) {
  const sinHuecos = a => a.filter(x => x != null);
  if (Array.isArray(h)) return sinHuecos([...h]);
  if (!e_verdadero(h)) return [];
  if (h instanceof Map) { const idx = [], resto = []; for (const [k, v] of h) (e_esIndiceJs(String(k)) ? idx.push([Number(k), v]) : resto.push(v)); idx.sort((a, b) => a[0] - b[0]); return sinHuecos([...idx.map(x => x[1]), ...resto]); }
  if (typeof h === 'string') return h.split('');
  return [];
}
/** TimeZone.getOffset(t) de la zona del proceso. */
function k_desfase(t) { const d = new REAL_DATE(t); const u = new REAL_DATE(0); u.setUTCFullYear(d.getFullYear(), d.getMonth(), d.getDate()); u.setUTCHours(d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()); return u.getTime() - t; }
function e_civil(dias) { const z = dias + 719468; const era = Math.floor(z / 146097); const doe = z - era * 146097; const yoe = Math.trunc((doe - Math.trunc(doe / 1460) + Math.trunc(doe / 36524) - Math.trunc(doe / 146096)) / 365); const doy = doe - (365 * yoe + Math.trunc(yoe / 4) - Math.trunc(yoe / 100)); const mp = Math.trunc((5 * doy + 2) / 153); const d = doy - Math.trunc((153 * mp + 2) / 5) + 1; const m = mp < 10 ? mp + 3 : mp - 9; return [yoe + era * 400 + (m <= 2 ? 1 : 0), m, d]; }
const e_fechaLocal = ms => { const f = e_civil(Math.floor((ms + k_desfase(ms)) / MS_DIA)); return f[2] + '/' + f[1] + '/' + f[0]; };
function e_valorRechazado(v, ruta) {
  if (v == null) return (ruta || '(raíz)') + ' es undefined';
  if (typeof v === 'number' && !isFinite(v)) return ruta + ' es ' + v;
  if (v instanceof Map) { for (const [k, x] of v) { const m = e_valorRechazado(x, ruta ? ruta + '.' + k : String(k)); if (m) return m; } }
  else if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const m = e_valorRechazado(v[i], ruta + '[' + i + ']'); if (m) return m; } }
  else if (typeof v === 'object') { for (const k of Object.keys(v)) { const m = e_valorRechazado(v[k], ruta ? ruta + '.' + k : k); if (m) return m; } }
  return null;
}
/** validateFirebaseData del SDK Web: undefined, NaN e Infinity lanzan; null en un update borra y vale. */
function validarFirebase(v, ruta) {
  if (v === undefined) return (ruta || '(raíz)') + ' es undefined';
  if (typeof v === 'number' && !isFinite(v)) return ruta + ' es ' + v;
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const m = validarFirebase(v[i], ruta + '[' + i + ']'); if (m) return m; } }
  else if (v && typeof v === 'object') { for (const k of Object.keys(v)) { const m = validarFirebase(v[k], ruta ? ruta + '.' + k : k); if (m) return m; } }
  return null;
}
const e_rutaValida = r => r.length > 0 && ![...r].some(ch => '.#$[]'.includes(ch) || ch <= '\u001F' || ch === '\u007F');
function e_registrarPago(k, c, montoParam, notaParam, montoCampo, notaCampo, ahora) {
  if (!c) return { nada: 'el cliente no está' };
  const p = e_o(g(c, 'pagosRealizados'), 0);
  if (e_mayorOIgual(p, g(c, 'numeroPagos'))) return { nada: 'ya liquidó todos sus pagos' };
  const cuota = g(c, 'cuotaSemanal');
  const monto = (montoParam != null && !isNaN(e_aNumero(montoParam))) ? montoParam : e_o(parseFloat(montoCampo), cuota);
  if (e_menorOIgual(monto, 0)) return { nada: 'el monto no es mayor a $0' };
  const nota = notaParam ?? e_o(notaCampo, '');
  const hist = e_historial(g(c, 'historialPagos'));
  const esDif = !e_estrictoIgual(monto, cuota);
  // v421: «nota · Abono parcial» (antes «nota · »). NEGATIVA_NOTA planta lo de antes.
  const etiqueta = e_menor(monto, cuota) ? 'Abono parcial' : 'Pago extra';
  const cola = !esDif ? '' : NEGATIVA_NOTA ? (e_verdadero(nota) ? ' · ' : etiqueta) : (e_verdadero(nota) ? ' · ' : '') + etiqueta;
  hist.push(new Map([['fecha', e_fechaLocal(ahora)], ['monto', monto], ['nota', e_suma(nota, cola)]]));
  const ruta = 'clientes/' + e_textoJs(k);
  if (!e_rutaValida(ruta)) return { nada: 'ruta', rechazo: true };
  const valor = new Map([['pagosRealizados', e_suma(p, 1)], ['historialPagos', hist]]);
  const malo = e_valorRechazado(valor, '');
  if (malo) return { nada: 'Firebase rechaza: ' + malo, rechazo: true };
  return { ruta, valor };
}

// FichaAcciones.kt
let NEGATIVA_HISTORIAL = false;
// v421: cada una planta el fallo de JS de antes (tiene que verse en los toques al azar).
let NEGATIVA_NOTA = false, NEGATIVA_COMPARTIR = false, NEGATIVA_NOMBRE = false;
const k_aviso = (texto, vibra) => ({ texto, vibra });
const k_llamar = c => (k_verdadero(g(c, 'telefono')) ? 'tel:' + k_texto(g(c, 'telefono')) : null);
function k_compartir(c, ahora) {
  const e = FC.estado(c, ahora);
  const p = k_o(g(c, 'pagosRealizados'), 0);
  // v421: lo que falta se omite (antes «undefined»), y un saldo NaN no se comparte como «Liquidado».
  const hay = k => NEGATIVA_COMPARTIR || g(c, k) != null;
  const partes = [];
  if (hay('nombre')) partes.push('👤 ' + k_texto(g(c, 'nombre')));
  if (hay('numCliente')) partes.push('#' + k_texto(g(c, 'numCliente')));
  if (k_verdadero(g(c, 'telefono'))) partes.push('📞 ' + k_texto(g(c, 'telefono')));
  if (k_verdadero(g(c, 'domicilio'))) partes.push('📍 ' + k_texto(g(c, 'domicilio')));
  if (hay('diaPago')) partes.push('Día de pago: ' + k_texto(g(c, 'diaPago')));
  if (g(c, 'tipo') !== 'ruta') {
    partes.push('Cuota: ' + FC.fmt(g(c, 'cuotaSemanal')) + (hay('numeroPagos') ? ' · ' + k_texto(p) + '/' + k_texto(g(c, 'numeroPagos')) + ' pagos' : ''));
    const acordado = k_sumar(g(c, 'pagoInicial'), k_numero(g(c, 'numeroPagos')) * k_numero(g(c, 'cuotaSemanal')));
    const cobrado = k_sumar(g(c, 'pagoInicial'), k_numero(p) * k_numero(g(c, 'cuotaSemanal')));
    const pend = Math.max(0, k_numero(acordado) - k_numero(cobrado));
    if (NEGATIVA_COMPARTIR || !isNaN(pend)) partes.push('Saldo pendiente: ' + (pend > 0 ? FC.fmt(pend) : 'Liquidado'));
  }
  partes.push('Estado: ' + FC.estadoTexto(e));
  const n = g(c, 'nombre');
  return { texto: partes.join('\n'), asunto: !k_verdadero(n) ? K_MARCA : (typeof n === 'string' ? n : '') };
}
const k_recortarJs = s => s.replace(/^[\t\n\v\f\r \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+|[\t\n\v\f\r \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+$/g, '');
function k_codificar(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i], c = s.charCodeAt(i);
    if (/[A-Za-z0-9]/.test(ch) || K_SIN_CODIFICAR.includes(ch)) { out += ch; continue; }
    let cp;
    if (c >= 0xD800 && c <= 0xDBFF) { const d = s.charCodeAt(i + 1); if (!(d >= 0xDC00 && d <= 0xDFFF)) return null; cp = (c - 0xD800) * 0x400 + (d - 0xDC00) + 0x10000; i++; }
    else if (c >= 0xDC00 && c <= 0xDFFF) return null;
    else cp = c;
    for (const b of Buffer.from(String.fromCodePoint(cp), 'utf8')) out += '%' + b.toString(16).toUpperCase().padStart(2, '0');
  }
  return out;
}
function k_mapa(c) {
  const lat = g(c, 'domLat'), lng = g(c, 'domLng');
  const destino = (lat != null && lng != null) ? k_texto(lat) + ',' + k_texto(lng) : k_o(g(c, 'domicilio'), '');
  if (typeof destino !== 'string') return { nada: 'no es texto' };
  const t = k_recortarJs(destino);
  if (t === '') return { aviso: 'Escribe primero el domicilio.' };
  const q = k_codificar(t);
  if (q === null) return { nada: 'sustituto suelto' };
  return { abrir: K_MAPS + q };
}
/** FichaAcciones.primerNombre (v421): String(c.nombre||'').trim().split(' ')[0]. NEGATIVA_NOMBRE: lo de antes (null = JS lanzaba). */
function k_primerNombre(c) {
  const n = g(c, 'nombre');
  if (!k_verdadero(n)) return '';
  if (NEGATIVA_NOMBRE) { if (typeof n !== 'string') return null; const i = n.indexOf(' '); return i < 0 ? n : n.slice(0, i); }
  const t = k_recortarJs(k_texto(n)), i = t.indexOf(' ');
  return i < 0 ? t : t.slice(0, i);
}
function k_zonasIncluyen(z, nombre) { const vals = z instanceof Map ? [...z.values()] : Array.isArray(z) ? z : []; return vals.some(x => x === nombre); }
const k_esNoContactable = c => k_verdadero(g(c, 'noContactable')) || g(c, 'zona') === K_ZONA_NC;
const k_escritura = o => Object.assign({ tipo: 'escritura', confirmar: null, zonaNueva: null, op: 'update', ruta: null, valor: null, enCurso: null, exito: null, fallo: null, despues: [], marca: null }, o);
function k_noContactable(clave, c, zonas) {
  if (g(c, 'zona') === K_ZONA_NC) return { tipo: 'aviso', aviso: k_aviso('Ya estaba en Cambio de domicilio', null) };
  const ruta = 'clientes/' + clave;
  if (!e_rutaValida(ruta)) return { tipo: 'js' };
  const n = k_primerNombre(c);
  const fallo = k_aviso('No se pudo marcar', false);
  return k_escritura({
    confirmar: '¿Marcar a ' + k_texto(k_o(g(c, 'nombre'), 'este cliente')) + ' como no contactable?\n\nSe moverá a la zona "Cambio de domicilio" y saldrá de su ruta normal hasta que lo reactives.',
    zonaNueva: k_zonasIncluyen(zonas, K_ZONA_NC) ? null : K_ZONA_NC, ruta,
    valor: new Map([['noContactable', true], ['zonaOriginal', k_o(g(c, 'zonaOriginal'), k_o(g(c, 'zona'), ''))], ['zona', K_ZONA_NC]]),
    exito: n === null ? fallo : k_aviso(n + ' → No contactable', true), fallo,
  });
}
function k_reactivar(clave, c) {
  const ruta = 'clientes/' + clave;
  if (!e_rutaValida(ruta)) return { tipo: 'js' };
  const destino = k_o(g(c, 'zonaOriginal'), '');
  const n = k_primerNombre(c);
  const fallo = k_aviso('No se pudo reactivar', false);
  return k_escritura({ ruta, valor: new Map([['noContactable', false], ['zonaOriginal', null], ['zona', destino]]),
    exito: n === null ? fallo : k_aviso(n + ' reactivado' + (k_verdadero(destino) ? ' en ' + k_texto(destino) : ''), true), fallo });
}
function k_eliminar(clave, confirmar) {
  const ruta = 'clientes/' + clave;
  if (!e_rutaValida(ruta)) return { tipo: 'js' };
  return k_escritura({ confirmar, op: 'remove', ruta, enCurso: 'Eliminando…', exito: k_aviso('Eliminado', null), fallo: k_aviso('Error al eliminar', null),
    despues: ['fotosClientes/' + clave, 'fotosMini/' + clave] });
}
const k_preguntaEliminarMenu = nombre => '¿Eliminar a "' + nombre + '"? No se puede deshacer.';
function k_antesComoJs(c) {
  const h = g(c, 'historialPagos');
  if (!(h instanceof Map) || NEGATIVA_HISTORIAL) return c;
  const m = new Map(c);
  m.set('historialPagos', [...h.keys()].map(String).sort(k_ordenObjectValues).map(k => h.get(k)));
  return m;
}
function k_cobro(clave, c, montoTexto, notaTexto, ahora) {
  if (montoTexto == null) return { tipo: 'js' };
  const monto = parseFloat(montoTexto);
  if (isNaN(monto)) return { tipo: 'js' };
  const r = e_registrarPago(clave, k_antesComoJs(c), monto, notaTexto, null, null, ahora);
  if (r.nada) return { tipo: 'js', motivo: r.nada };
  return k_escritura({ ruta: r.ruta, valor: r.valor, enCurso: 'Registrando…', exito: k_aviso('¡Pago de ' + FC.fmt(monto) + ' registrado!', true),
    fallo: k_aviso('Error', false), marca: 'cobrar' });
}
const k_seguroEnOnclick = s => ![...s].some(ch => ch === '"' || ch === '&' || ch === '\\' || ch === '\n' || ch === '\r');
function k_menu(clave, c) {
  const nombre = g(c, 'nombre');
  if (typeof nombre !== 'string') return null;
  if (!k_seguroEnOnclick(clave) || clave.includes("'")) return null;
  if (!k_seguroEnOnclick(nombre)) return null;
  const nc = k_esNoContactable(c);
  const zo = g(c, 'zonaOriginal');
  let rotulo;
  if (!nc) rotulo = 'Marcar No contactable';
  else if (k_verdadero(zo)) { const z = k_texto(zo); if (z.includes('<') || z.includes('&')) return null; rotulo = 'Reactivar contacto (volver a ' + z + ')'; }
  else rotulo = 'Reactivar contacto';
  return [['ficha', 'Ver ficha completa'], ['editar', 'Editar cliente'], [nc ? 'reactivar' : 'noContactable', rotulo], ['eliminar', 'Eliminar cliente']];
}

/**
 * AccionesFicha.kt ejecutando un plan, con un guion (¿contesta que sí?,
 * ¿qué rutas rechaza Firebase?). Sale la bitácora con la misma forma que
 * la del lado de JS. La marca del espejo de huellas va aparte.
 */
function k_ejecutar(plan, guion) {
  const log = [];
  const aviso = a => { log.push(['aviso', a.texto]); if (a.vibra !== null) log.push(['vibrar', a.vibra ? 'exito' : 'error']); };
  if (plan.tipo === 'aviso') { aviso(plan.aviso); return { log, marca: null }; }
  if (plan.confirmar !== null) { log.push(['confirmar', plan.confirmar]); if (!guion.si) return { log, marca: null }; }
  if (plan.zonaNueva !== null) log.push(['push', 'zonas', plan.zonaNueva]);
  if (plan.enCurso !== null) log.push(['aviso', plan.enCurso]);
  log.push(plan.op === 'remove' ? ['remove', plan.ruta] : ['update', plan.ruta, plan.valor]);
  if (guion.falla.has(plan.ruta)) { aviso(plan.fallo); return { log, marca: null }; }
  for (const r of plan.despues) log.push(['remove', r]);
  aviso(plan.exito);
  return { log, marca: plan.marca };
}

// Espejos.aArbol + EspejoArbol.primeraDiferencia, transcritos (como en espejo-ficha.mjs)
function k_aArbol(v) {
  if (v instanceof Map) { const o = {}; for (const [k, x] of v) o[String(k)] = k_aArbol(x); return o; }
  if (Array.isArray(v)) return v.map(k_aArbol);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = k_aArbol(v[k]); return o; }
  return v === undefined ? null : v;
}
function k_muestra(v) { if (v == null) return 'nada'; if (typeof v === 'string') return '«' + (v.length > 60 ? v.slice(0, 60) + '…' : v) + '»'; if (Array.isArray(v)) return '[' + v.length + ']'; if (typeof v === 'object') return '{' + Object.keys(v).length + ' campos}'; return String(v); }
function k_diferencia(a, b, ruta) {
  const esMapa = x => x != null && typeof x === 'object' && !Array.isArray(x);
  const unir = (r, k) => (r ? r + '.' + k : k);
  const nombre = r => r || '(raíz)';
  if (esMapa(a) && esMapa(b)) {
    for (const k of Object.keys(a)) { const sub = unir(ruta, k); if (!(k in b)) return sub + ': falta del lado nativo'; const d = k_diferencia(a[k], b[k], sub); if (d) return d; }
    for (const k of Object.keys(b)) if (!(k in a)) return unir(ruta, k) + ': sobra del lado nativo';
    return null;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) { const d = k_diferencia(a[i], b[i], `${ruta}[${i}]`); if (d) return d; }
    if (a.length !== b.length) return nombre(ruta) + ': JS trae ' + a.length + ' · nativo ' + b.length;
    return null;
  }
  if (typeof a === 'number' && typeof b === 'number') { if (a === b || (isNaN(a) && isNaN(b))) return null; return nombre(ruta) + ': JS ' + k_muestra(a) + ' · nativo ' + k_muestra(b); }
  if (a === b) return null;
  return nombre(ruta) + ': JS ' + k_muestra(a) + ' · nativo ' + k_muestra(b);
}
const dif = (js, nat) => k_diferencia(k_aArbol(js), k_aArbol(nat), '');

// ════════════════════════════════════════════════════════════════════
// DATOS — con la forma que entregan los SDK de Firebase
// ════════════════════════════════════════════════════════════════════
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let azar = mulberry32(20260929);
const uno = arr => arr[Math.floor(azar() * arr.length)];
const dos = n => String(n).padStart(2, '0');
const ALFABETO_PUSH = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
const clavePush = () => '-N' + Array.from({ length: 18 }, () => uno(ALFABETO_PUSH.split(''))).join('');

/** snap.val() del SDK Web sobre un nodo [[clave, valor-web]]: arreglo si todas son índices y la mayor < 2 × cuántas. */
function webVal(pares) {
  if (!pares.length) return null;
  const orden = [...pares].sort((a, b) => k_ordenFirebase(a[0], b[0]));
  let max = 0, enteros = true;
  for (const [k] of orden) { if (enteros && /^(0|[1-9]\d*)$/.test(k)) max = Math.max(max, Number(k)); else enteros = false; }
  if (enteros && max < 2 * orden.length) { const a = []; for (const [k, v] of orden) a[k] = v; return a; }
  const o = {}; for (const [k, v] of orden) o[k] = v; return o;
}
/** DataSnapshot.value del SDK de Android: List (con null en los huecos) con la misma regla, si no HashMap (aquí barajado). */
function androidVal(pares) {
  if (!pares.length) return null;
  let max = 0, enteros = true;
  for (const [k] of pares) { if (enteros && /^(0|[1-9]\d{0,9})$/.test(k) && Number(k) <= 2147483647) max = Math.max(max, Number(k)); else enteros = false; }
  if (enteros && max < 2 * pares.length) { const a = Array.from({ length: max + 1 }, () => null); for (const [k, v] of pares) a[Number(k)] = v; return a; }
  const p = [...pares];
  for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  return new Map(p);
}
/** Un objeto JS → la forma de Android: objetos a Map barajado; arreglos (con huecos) a List con null. */
function aCrudo(v) {
  if (Array.isArray(v)) return Array.from({ length: v.length }, (_, i) => (i in v ? aCrudo(v[i]) : null));
  if (v && typeof v === 'object') {
    const pares = Object.entries(v).map(([k, x]) => [k, aCrudo(x)]);
    for (let i = pares.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [pares[i], pares[j]] = [pares[j], pares[i]]; }
    return new Map(pares);
  }
  return v;
}
function objetoFirebase(pares) { const o = {}; for (const [k, v] of [...pares].sort((x, y) => k_ordenFirebase(x[0], y[0]))) o[k] = v; return o; }

const NOMBRES = ['Kenia Judith Ruvalcaba Hernández', 'YANEZ ESPINOZA JORGE ALBERTO', 'josé  ángel garcía', '', 'Ana', 12345, 'ZUÑIGA LOPEZ MARIA',
  "O'Brien Pérez", 'Juan "El Güero" Soto', 'Luz & Fuerza', 'Barra \\ Inversa', 'Salto\nde línea', ' Espacio Adelante', 'Ñ<b>negrita</b>'];
const ZONAS_CLI = ['Centro', 'Álamos', K_ZONA_NC, '', 'Obrera', 'Zona 10', 7];
const ZONAS_ORIG = ['Centro', '', 'Obrera', 5, 'Col <b>', 'Pepe & Hijos', 'Dos  espacios'];
const DOMICILIOS = ['C. 5 DE MAYO "B" 214', 'Lat 23.75700, Lng -99.13481', '   ', '', 'Privada Álamos 3 #12 ¿? ñ', 834, '\u00A0Calle\u3000 5 ',
  'Con emoji 🏠 casa', 'Suelto \uD83D fin', "Col. O'Higgins", 'a+b=c&d', true];
const TELS = ['8341600611', 8341600611, '', '834 160 0611', 0, '+52 834-160-0611'];
const DIAS_PAGO = ['Lunes', 'Martes', 'Miércoles', '', 3];
const RAROS = ['', ' 30 ', 'abc', '1,250', '0x1F', '1e3', true, false, 0, -5, 2.5, '5', '30', ' 12　', '-0', 'Infinity', '.5'];
const numeroRaro = normal => { const x = azar(); if (x < 0.8) return normal; if (x < 0.9) return String(normal); return uno(RAROS); };
const dmy = ms => { const d = new REAL_DATE(ms); return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear(); };

function historialAlAzar(ahora) {
  const n = 1 + Math.floor(azar() * 6);
  const pago = () => { const h = { fecha: dmy(ahora - Math.floor(azar() * 120) * MS_DIA) }; if (azar() < 0.85) h.monto = uno([304, 420, 304.5, 150, '304', 0]); if (azar() < 0.4) h.nota = uno(['', 'abonó en tienda', 'Ñ «x»']); return h; };
  const pagos = Array.from({ length: n }, pago);
  const x = azar();
  if (x < 0.55) return pagos;
  if (x < 0.8) return objetoFirebase(pagos.map(p => [clavePush(), p]));
  if (x < 0.88) { const usadas = new Set(); while (usadas.size < n) usadas.add(2 * n + Math.floor(azar() * 8 * n)); return objetoFirebase([...usadas].map((k, i) => [String(k), pagos[i]])); }
  if (x < 0.93) { const a = [...pagos]; if (a.length > 2) delete a[1]; return a; }   // un hueco: desde la v421 el cobro lo escribe compactado
  if (x < 0.96) return 'ab';
  return undefined;
}
function clienteAlAzar(ahora) {
  const c = {};
  const r = azar();
  c.tipo = r < 0.2 ? 'ruta' : r < 0.9 ? 'convenio' : uno([undefined, '', 'Ruta']);
  const numeroPagos = uno([4, 10, 12, 20, 30, 52]);
  if (!(c.tipo === 'ruta' && azar() < 0.6) && azar() < 0.95) c.numeroPagos = numeroRaro(numeroPagos);
  if (azar() < 0.95) c.pagosRealizados = numeroRaro(Math.floor(azar() * (numeroPagos + 2)));
  if (!(c.tipo === 'ruta' && azar() < 0.6) && azar() < 0.93) c.cuotaSemanal = numeroRaro(uno([304, 420, 150, 1250, 304.5, 2000, 99.995]));
  if (azar() < 0.8) c.pagoInicial = numeroRaro(uno([0, 500, 1000, 250.5]));
  const f = new REAL_DATE(ahora - Math.floor(azar() * 70) * 7 * MS_DIA);
  c.fechaInicio = uno([`${f.getUTCFullYear()}-${dos(f.getUTCMonth() + 1)}-${dos(f.getUTCDate())}`, `${f.getUTCFullYear()}-${f.getUTCMonth() + 1}-${f.getUTCDate()}`, 'pronto', undefined]);
  c.nombre = uno([...NOMBRES, undefined]);
  c.diaPago = uno([...DIAS_PAGO, undefined]);
  c.zona = uno([...ZONAS_CLI, undefined]);
  if (azar() < 0.3) c.noContactable = uno([true, false, 'si', 1, 0]);
  if (azar() < 0.4) c.zonaOriginal = uno(ZONAS_ORIG);
  if (azar() < 0.85) c.telefono = uno(TELS);
  if (azar() < 0.85) c.domicilio = uno(DOMICILIOS);
  if (azar() < 0.25) { c.domLat = uno([23.7369164, 0, -99.1, '23.7', 1e-7, 24]); if (azar() < 0.85) c.domLng = uno([-99.1386, 0, '-99.2', 2.5e21]); }
  const nc = azar();
  if (nc < 0.7) c.numCliente = '01-01-0' + Math.floor(1000 + azar() * 9000) + '-' + Math.floor(1000000 + azar() * 9000000);
  else if (nc < 0.85) c.numCliente = uno([1774743, 1e21, 1.5]);
  if (azar() < 0.2) { c.fotoPersona = uno([true, false, 1]); c.fotoDomicilio = uno([true, false]); }
  const h = historialAlAzar(ahora);
  if (h !== undefined) c.historialPagos = h;
  for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k];
  return c;
}
function zonasAlAzar() {
  const x = azar();
  if (x < 0.15) return [];
  const n = 1 + Math.floor(azar() * 5);
  const pares = Array.from({ length: n }, () => [clavePush(), uno(['Centro', 'Obrera', 'Álamos', 'Jaumave', '', 5])]);
  if (azar() < 0.5) pares.push([clavePush(), K_ZONA_NC]);
  if (azar() < 0.1) pares.push([clavePush(), K_ZONA_NC + ' ']);
  return pares;
}
const FECHAS_CMP = ['2026-09-30', '2026-9-30', '2026-10-01', '2026-10-10', '2026-09-28', ' 2026-09-29 ', '2026-09-28T10:00', '2026-13-01', '', 'pronto',
  '2026-03-08', '2026-11-01', '2026-09-06', '2026-04-05', 1790000000000, undefined, '2027-01-01', '2026-12-31'];
const HORAS = ['08:00', '10:30', '', '8:00', '24:00', '09:05', '19:45', undefined, null, 830, '1.5', '-1', '07:5', '10:00'];
function compromisosAlAzar(claves) {
  const n = Math.floor(azar() * 14);
  const pares = [];
  const usar = azar() < 0.1 ? 'indices' : 'push';
  for (let i = 0; i < n; i++) {
    const x = { clienteKey: azar() < 0.8 ? uno(claves) : uno([5, '', clavePush()]), tipo: uno(['pago', 'pago', 'nota', 'otro']),
      fecha: uno(FECHAS_CMP), estado: uno(['pendiente', 'pendiente', 'pendiente', 'cumplido', 'incumplido', 'vencido', undefined]) };
    const h = uno(HORAS); if (h !== undefined) x.hora = h;
    const m = uno([304, 1500, 250.5, '350', '', 0, null, undefined, 99.995]); if (m !== undefined) x.monto = m;
    const nota = uno(['viene el miércoles', '', 'Ñ «x»', 42, undefined, { a: 1 }]); if (nota !== undefined) x.nota = nota;
    for (const k of Object.keys(x)) if (x[k] === undefined || x[k] === null) delete x[k];
    pares.push([usar === 'indices' ? String(i + (azar() < 0.2 ? 1 : 0)) : clavePush(), x]);
  }
  if (azar() < 0.05) pares.push([clavePush(), uno(['texto suelto', 7, true])]);
  // claves repetidas no existen en Firebase
  const vistas = new Set();
  return pares.filter(([k]) => (vistas.has(k) ? false : vistas.add(k)));
}

const AHORAS = [
  Date.UTC(2026, 8, 28, 18, 0, 0), Date.UTC(2026, 8, 29, 0, 0, 0) - 1, Date.UTC(2026, 8, 29, 5, 58, 0),
  Date.UTC(2027, 0, 1, 0, 0, 0), Date.UTC(2026, 11, 31, 23, 59, 59), Date.UTC(2026, 2, 8, 10, 30, 0), Date.UTC(2026, 10, 1, 8, 30, 0),
  Date.UTC(2026, 8, 6, 4, 0, 0), Date.UTC(2026, 3, 5, 3, 0, 0),
];
const AHORA_JUNIT = AHORAS[0];

/** El texto que manda la hoja: `monto.toString()` de un Double de Kotlin ("350.0", "1.0E7"). */
function ktDouble(d) {
  const a = Math.abs(d);
  if (a >= 1e-3 && a < 1e7) { const s = String(d); return s.includes('.') ? s : s + '.0'; }
  const [m, e] = d.toExponential().split('e');
  return (m.includes('.') ? m : m + '.0') + 'E' + (e[0] === '+' ? e.slice(1) : e);
}

// ── LOS CASOS FIJOS DE FichaAccionesTest ─────────────────────────────
function casoJunit() {
  const base = extra => Object.assign({ tipo: 'convenio', numeroPagos: 30, pagosRealizados: 9, cuotaSemanal: 304, pagoInicial: 500,
    fechaInicio: '2026-07-20', diaPago: 'Lunes', zona: 'Centro', numCliente: '01-01-09305-1774743', telefono: '8341600611',
    domicilio: 'C. 5 DE MAYO "B" 214' }, extra);
  const hist = objetoFirebase([['-Nb2', { fecha: '21/9/2026', monto: 304 }], ['-Na9', { fecha: '14/9/2026', monto: 304, nota: 'abonó' }], ['-Nc1', { fecha: '7/9/2026', monto: 304 }]]);
  return [
    ['-J01', 'convenio completo', base({ nombre: 'Kenia Judith Ruvalcaba Hernández', historialPagos: [{ fecha: '7/9/2026', monto: 304, nota: '' }] })],
    ['-J02', 'historial como OBJETO con claves push: el cobro lo pone en el orden de JS', base({ nombre: 'YANEZ ESPINOZA JORGE', historialPagos: hist })],
    ['-J03', 'no contactable con zona original', base({ nombre: 'Se Mudo', zona: K_ZONA_NC, zonaOriginal: 'Obrera' })],
    ['-J04', 'nombre guardado como número: el aviso lo dice con su texto (v421; antes JS lanzaba y decía «No se pudo marcar»)', base({ nombre: 12345, telefono: 8341600611 })],
    ['-J05', 'ruta sin monto ni teléfono, con coordenadas', { tipo: 'ruta', nombre: 'ZUÑIGA LOPEZ MARIA', zona: 'Obrera', diaPago: 'Lunes', domLat: 23.7369164, domLng: -99.1386 }],
    ['-J06', 'números como texto: la cuota "304" nunca es === al monto', base({ nombre: 'Numeros Texto', numeroPagos: '30', pagosRealizados: '5', cuotaSemanal: '304', pagoInicial: '500' })],
    ['-J07', 'ya liquidado: el cobro se le deja a JS', base({ nombre: 'Ya Liquidado', pagosRealizados: 30 })],
    ['-J08', 'domicilio solo con espacios: «Escribe primero el domicilio.»', base({ nombre: 'Sin Domicilio', domicilio: '   ' })],
    ['-J09', "nombre con apóstrofo y bandera no contactable sin zona original", base({ nombre: "O'Brien Pérez", noContactable: true })],
    ['-J10', 'nombre con comillas dobles: el menú se le deja a JS', base({ nombre: 'Juan "El Güero" Soto' })],
    ['-J11', 'sin nombre: compartir usa la marca como asunto, sin «undefined» (v421), y el menú de JS no abre', base({ nombre: undefined, domicilio: 834 })],
    ['-J13', 'sin número de cliente, día de pago, número de pagos ni enganche: compartir omite esas líneas y no dice «Liquidado» (v421)', { tipo: 'convenio', nombre: ' Dora Luz Pérez', cuotaSemanal: 304, pagosRealizados: 3, zona: 'Centro', telefono: '8341600611' }],
    ['-J12', 'historial con un hueco: el cobro lo escribe compactado (v421; antes Firebase lo rechazaba y se le dejaba a JS)', base({ nombre: 'Con Hueco', historialPagos: (() => { const a = [{ fecha: '1/9/2026', monto: 304 }, { fecha: '8/9/2026', monto: 304 }, { fecha: '15/9/2026', monto: 304 }]; delete a[1]; return a; })() })],
  ].map(([k, porque, v]) => { for (const x of Object.keys(v)) if (v[x] === undefined) delete v[x]; return [k, porque, v]; });
}
const ZONAS_JUNIT_NODO = [['-Z1', 'Centro'], ['-Z2', 'Obrera']];
const ZONAS_JUNIT_NODO_NC = [['-Z1', 'Centro'], ['-Z3', K_ZONA_NC]];
const COBROS_JUNIT = [[304, ''], [150.5, 'abono en tienda'], [1e7, '']];
function compromisosJunit() {
  const p = (clienteKey, tipo, fecha, hora, monto, nota, estado = 'pendiente') => { const x = { clienteKey, tipo, fecha, estado }; if (hora !== undefined) x.hora = hora; if (monto !== undefined) x.monto = monto; if (nota !== undefined) x.nota = nota; return x; };
  return [
    ['-C01', p('-J01', 'pago', '2026-10-10', '08:00', 1500, 'promete el sueldo')],
    ['-C02', p('-J01', 'pago', '2026-09-30', '10:30', 304, 'viene el miércoles')],
    ['-C03', p('-J01', 'nota', '2026-09-30', '08:00', undefined, 'tocar dos veces')],
    ['-C04', p('-J01', 'pago', '2026-09-30', '', 250.5, '')],
    ['-C05', p('-J01', 'pago', 'pronto', '09:00', '350', 'fecha ilegible: al final')],
    ['-C06', p('-J01', 'pago', '2026-09-29', '1:00', 0, 'hora sin cero: «1:00» antes que «10:00»')],
    ['-C07', p('-J01', 'pago', '2026-09-29', '10:00', 304, 42)],
    ['-C08', p('-J01', 'pago', '2026-09-28', '07:00', 304, 'cerrado', 'cumplido')],
    ['-C09', p('-J02', 'nota', '2026-9-30', undefined, undefined, 'otro cliente')],
    ['-C10', p(5, 'pago', '2026-09-30', '08:00', 304, 'clave numérica: de nadie')],
    ['-C11', p('-J01', 'pago', '2026-03-08', '08:00', 99.995, 'cambio de horario en Los Ángeles')],
  ].map(([k, v]) => { for (const x of Object.keys(v)) if (v[x] === undefined) delete v[x]; return [k, v]; });
}
const HORAS_LOCALE = [['1:00', '10:00'], ['08:00', '8:00'], ['', '08:00'], ['-5', ':'], ['8.5', '08:00'], ['10:30', '10:30'], ['24:00', '23:59'], ['830', '8:30'], ['9', '10']];
const TEXTOS_CODIFICAR = ['C. 5 DE MAYO "B" 214', "Col. O'Higgins (norte)", 'a+b=c&d/e?f#g', 'Ñandú 🏠', '23.7369164,-99.1386', '~!*()_-.', 'Suelto \uD83D fin', 'x\uDC00'];

// ════════════════════════════════════════════════════════════════════
// PROCESO PADRE
// ════════════════════════════════════════════════════════════════════
if (!modoZona && !modoJunitZona) {
  const hijo = (argsHijo, zona) => {
    const r = spawnSync(process.execPath, [AQUI, ...argsHijo], { env: { ...process.env, TZ: zona }, encoding: 'utf8', maxBuffer: 256 << 20 });
    try { return JSON.parse(r.stdout); } catch { return { error: 'no corrió en ' + zona + ': ' + (r.stderr || r.stdout || '').slice(0, 800) }; }
  };
  if (modoJunit) {
    const porZona = {};
    for (const z of ZONAS_JUNIT) {
      porZona[z] = hijo(['--junit-zona', z, RAIZ_APP], z);
      if (porZona[z].error) { console.error(porZona[z].error); process.exit(1); }
    }
    const datos = { ahora: AHORA_JUNIT, porZona, clientes: casoJunit().map(([clave, porque, valor]) => ({ clave, porque, valor })),
      compromisos: compromisosJunit(), zonas: ZONAS_JUNIT_NODO, zonasNc: ZONAS_JUNIT_NODO_NC, cobros: COBROS_JUNIT };
    if (modoJunit === '--junit=kotlin') process.stdout.write(kotlinDeLaPrueba(datos));
    else console.log(JSON.stringify(datos, null, 1));
    // Antes de salir, que llegue todo lo escrito: con la salida a una tubería (spawnSync, el CI), process.exit() corta lo que quedó en cola (v476: banco-angel daba 18 de 175 casos con la máquina cargada).
    await new Promise(r => process.stdout.write('', r));
    process.exit(0);
  }
  let total = 0, fallos = 0;
  console.log('\n  ── espejo de la ficha sin JS: pendientes, fotos, botones y menú ──   (' + RAIZ_APP + ')');
  for (const z of ZONAS) {
    const s = hijo(['--zona', z, RAIZ_APP], z);
    const hechos = s.hechos || [], malos = s.fallos || (s.error ? [s.error] : ['sin salida']);
    total += hechos.length + malos.length; fallos += malos.length;
    console.log('\n  ' + z);
    for (const h of hechos) console.log('  ✓ ' + h);
    for (const f of malos) console.log('  ✗ ' + f);
  }
  const c = conexiones();
  total += c.hechos.length + c.malos.length; fallos += c.malos.length;
  console.log('\n  conexiones');
  for (const h of c.hechos) console.log('  ✓ ' + h);
  for (const f of c.malos) console.log('  ✗ ' + f);
  console.log('\n════ comprobaciones: ' + total + ' · PROBLEMAS: ' + fallos + ' ════\n');
  process.exit(fallos ? 1 : 0);
}

/** Lo que no se ejecuta: que las piezas estén enchufadas donde deben. */
function conexiones() {
  const hechos = [], malos = [];
  const comprueba = (que, ok, detalle) => (ok ? hechos : malos).push(que + (!ok && detalle ? '  — ' + detalle : ''));
  const leer = r => readFileSync(join(RAIZ, 'native-plugins', r), 'utf8');
  const html = readFileSync(RUTA_HTML, 'utf8');
  const plugin = leer('nativesheet/java/mx/controla/convau/NativeSheetPlugin.kt');
  const directa = leer('nativesheet/java/mx/controla/convau/FichaDirecta.kt');
  const completa = leer('nativesheet/java/mx/controla/convau/FichaCompleta.kt');
  const acciones = leer('nativesheet/java/mx/controla/convau/AccionesFicha.kt');
  const cartera = leer('cartera/java/mx/controla/convau/CarteraSheet.kt');
  const shell = leer('shell/java/mx/controla/convau/ShellNav.kt');
  const puente = leer('firebase/java/mx/controla/convau/FirebaseNativeBridge.kt');
  const TEXTOS_MALOS = TEXTOS_FIJOS.filter(([kt, t]) => !kt.includes(t)).map(x => x[1]);
  comprueba('los textos fijos de la transcripción están tal cual en FichaAcciones.kt', !TEXTOS_MALOS.length, TEXTOS_MALOS.join(' '));
  const crear = plugin.slice(plugin.indexOf('private fun crearHoja('), plugin.indexOf('fun abrirDesdeKotlin('));
  comprueba('la ficha: cada botón pasa por AccionesFicha.intentar ANTES de emitir accionCliente',
    /if \(!AccionesFicha\.intentar\(act, accion, clienteId, extra\)\) emitirAccionCliente\(accion, clienteId, extra\)/.test(crear));
  // v419: «Pendientes» (compromiso) los abre PendientesDirectos, «Editar»
  // FormularioNativo y «WhatsApp» la hoja Mensaje de Kotlin (MensajeNativo);
  // los tres vuelven a JS si Kotlin no puede.
  comprueba('…y compromiso, editar y whatsapp van a JS solo si Kotlin no puede',
    /private val NATIVAS = setOf\("llamar", "compartir", "verMapa", "noContactable", "reactivar", "eliminar", "registrarCobro", "compromiso", "editar", "whatsapp"\)/.test(acciones) &&
    /if \(accion !in NATIVAS\) return false/.test(acciones));
  comprueba('interruptores encendidos: ACCIONES_NATIVAS y FOTOS_Y_PENDIENTES_DIRECTOS',
    /private const val ACCIONES_NATIVAS = true/.test(acciones) && /private const val FOTOS_Y_PENDIENTES_DIRECTOS = true/.test(completa));
  comprueba('compuerta de las escrituras: cartera nativa y sesión nativa (y /zonas para No contactable)',
    /FirebaseNativeBridge\.clientesCrudosParaEspejo\(\) == null -> "sin cartera nativa"/.test(acciones) &&
    /!FirebaseNativeBridge\.haySesionNativa\(\) -> "sin sesión nativa"/.test(acciones) && /FirebaseNativeBridge\.nodo\("zonas"\) \?: return aJs/.test(acciones) &&
    /fun haySesionNativa\(\): Boolean/.test(puente));
  comprueba('compartir: el Intent del plugin Share (EXTRA_TEXT, text/plain, EXTRA_SUBJECT, selector «Compartir») y JS pide lo mismo',
    /Intent\.EXTRA_TEXT, s\.texto/.test(acciones) && /setTypeAndNormalize\("text\/plain"\)/.test(acciones) && /Intent\.EXTRA_SUBJECT, s\.asunto/.test(acciones) &&
    /Intent\.createChooser\(envio, "Compartir"\)/.test(acciones) && /title: titulo \|\| MARCA, dialogTitle: 'Compartir'/.test(html) &&
    new RegExp("const MARCA = '" + K_MARCA + "';").test(html));
  comprueba('llamar con ACTION_DIAL y el mapa con ACTION_VIEW', /Intent\(Intent\.ACTION_DIAL, Uri\.parse\(it\)\)/.test(acciones) && /Intent\(Intent\.ACTION_VIEW, Uri\.parse\(m\.url\)\)/.test(acciones));
  comprueba('JS se entera de lo que Kotlin escribe: escrituraFicha → _escAplicarLocal (emitida / confirmada / rechazada)',
    /notifyListeners\("escrituraFicha", datos\)/.test(plugin) && /NS\.addListener\('escrituraFicha'/.test(html) &&
    /_escAplicarLocal\(ev\.tipo, ev\.ruta, JSON\.parse\(ev\.valorJson \|\| 'null'\), null\)/.test(html) &&
    ['"emitida"', '"confirmada"', '"rechazada"'].every(f => acciones.includes(f)));
  comprueba('los oyentes de la hoja se enganchan también al arrancar (el menú de Cartera no espera a una ficha)',
    /if\(_NS0\) _prepararListenersHojaNativa\(_NS0\);/.test(html));
  comprueba('el menú: Cartera lo pide a ShellNav ANTES de emitir menuCliente, y NativeSheetPlugin lo registra',
    (() => { const m = cartera.slice(cartera.indexOf('private fun notificarMenu(')); return m.indexOf('ShellNav.menuCliente(this, cliente.clienteId) { notificarVerFicha(cliente) }') > 0 &&
      m.indexOf('ShellNav.menuCliente(') < m.indexOf('CarteraSheetPlugin.notificar("menuCliente", datos)'); })() &&
    /@Volatile var abrirMenuCliente: \(\(Activity, String, \(\) -> Unit\) -> Boolean\)\? = null/.test(shell) &&
    /ShellNav\.abrirMenuCliente = \{ act, clave, verFicha -> AccionesFicha\.menuCliente\(act, clave, verFicha\) \}/.test(plugin));
  comprueba('…«Editar cliente» sigue en JS (openEditModal, sin ficha que cerrar)',
    /emitirAccionCliente\("editarDesdeMenu", clave, emptyMap\(\)\)/.test(acciones) && /else if\(ev\.accion==='editarDesdeMenu'\) window\.openEditModal && window\.openEditModal\(k\);/.test(html));
  const alTocar = directa.slice(directa.indexOf('fun alTocar('), directa.indexOf('fun alLlegarDeJs('));
  comprueba('ficha directa: los pendientes de Kotlin van en la hoja que abre, y sus fotos se piden en cuanto abre',
    alTocar.indexOf('FichaCompleta.pendientesAlAbrir(clave)') > 0 && alTocar.indexOf('FichaCompleta.pendientesAlAbrir(') < alTocar.indexOf('plugin.abrirDesdeKotlin(') &&
    alTocar.indexOf('FichaCompleta.abierta(t, clave, nueva, datos, crudo.second, pendientes)') > alTocar.indexOf('turnos.abierta('));
  const llegar = directa.slice(directa.indexOf('FichaTurnos.AlLlegar.COMPLETAR ->'));
  comprueba('ficha directa: al llegar JS, primero FichaCompleta decide si solo compara; si no, completa como en la v417',
    llegar.indexOf('FichaCompleta.alLlegarDeJs(turnoJs, h, call)') > 0 && llegar.indexOf('FichaCompleta.alLlegarDeJs(') < llegar.indexOf('h.completar('));
  const mostrar = plugin.slice(plugin.indexOf('private fun compararFichaEnEspejo('), plugin.indexOf('private fun mostrarClienteEnPrincipal'));
  comprueba('el espejo de los pendientes corre en CADA ficha que manda JS, en el hilo de Capacitor', /FichaCompleta\.compararPendientes\(call\)/.test(mostrar));
  comprueba('fotos: el reloj de openModal (2500) es el de Kotlin, y la memoria tiene los mismos topes que la de JS',
    /window\._fotoFicha\(k, (\d+)\)/.exec(html)?.[1] === String(K_ESPERA) && new RegExp('const _FOTO_FICHA_MAX = ' + K_MAX + ';').test(html) &&
    /const _FOTO_FICHA_TTL = 30 \* 60 \* 1000;/.test(html) && K_TTL === 30 * 60 * 1000);
  comprueba('fotos: Kotlin las pide al servidor (get), no al caché de disco, y JS le avisa cuando cambian',
    /leerDelServidor\("fotosClientes\/\$clave", FichaFotosMemoria\.ESPERA_MS/.test(completa) && /\.get\(\)\.addOnCompleteListener/.test(puente) &&
    /NS\.olvidarFotoFicha\(\{ clienteId:/.test(html) && /fun olvidarFotoFicha\(call: PluginCall\)/.test(plugin));
  comprueba('fotos: JS dice de dónde salieron las suyas (fotosOrigen), y está en FichaContrato.EXCLUIDOS',
    /fotosOrigen: _fichaFotos,/.test(html) && /"fichaDirecta", "fotosOrigen"\)/.test(KT_CONTRATO));
  comprueba('Permisos: _ajFbFichaNativaTexto tras la ficha directa en _ajFirebaseDetalle (solo otros bloques _ajFb detrás) y "fichaNativa" en el tramo final del diagnóstico',
    /_ajFbFichaDirectaTexto\(\) \+\s*_ajFbFichaNativaTexto\(\)(\s*\+\s*_ajFb\w+\(\))*;\s*\}/.test(html) && /function _ajFbFichaNativaTexto\(\)/.test(html) &&
    /o\.put\("fichaNativa", [^\n]*\n(\s*\/\/[^\n]*\n|\s*try \{ o\.put\([^\n]*\n)*\s*return o/.test(puente));
  return { hechos, malos };
}

// ════════════════════════════════════════════════════════════════════
// PROCESO HIJO — en SU zona horaria
// ════════════════════════════════════════════════════════════════════
const html = readFileSync(RUTA_HTML, 'utf8');
const fotosJs = readFileSync(RUTA_FOTOS, 'utf8');
function recortar(texto, inicio, desde = 0) {
  const i = texto.indexOf(inicio, desde);
  if (i < 0) return null;
  let k = texto.indexOf('{', i), prof = 0; const pila = [];
  for (; k < texto.length; k++) {
    const c = texto[k], s = texto[k + 1];
    if (pila.length && pila[pila.length - 1] !== '{') {
      const q = pila[pila.length - 1];
      if (c === '\\') { k++; continue; }
      if (q === '`' && c === '$' && s === '{') { pila.push('{'); prof++; k++; continue; }
      if (c === q) pila.pop();
      continue;
    }
    if (c === '/' && s === '/') { k = texto.indexOf('\n', k); continue; }
    if (c === '/' && s === '*') { k = texto.indexOf('*/', k) + 1; continue; }
    if (c === '"' || c === "'" || c === '`') { pila.push(c); continue; }
    if (c === '{') { prof++; pila.push('{'); }
    else if (c === '}') { prof--; pila.pop(); if (prof === 0) break; }
  }
  return texto.slice(i, k + 1);
}
const entre = (texto, inicio, fin) => { const i = texto.indexOf(inicio); const j = i < 0 ? -1 : texto.indexOf(fin, i); return i < 0 || j < 0 ? null : texto.slice(i, j); };
const linea = re => { const m = html.match(re); return m ? m[0] : null; };
const R = (x, que) => { if (x == null) throw new Error('no se encontró en www/: ' + que); return x; };
const CODIGO = [
  R(linea(/const MARCA = '[^']*';/), 'MARCA'), R(recortar(html, 'window.compartirTexto = async function (texto, titulo)'), 'compartirTexto') + ';',
  R(recortar(html, 'function fmt(n)'), 'fmt'), R(recortar(html, 'function estadoCliente(c)'), 'estadoCliente'), R(recortar(html, 'function pagoIdx(c)'), 'pagoIdx'),
  R(recortar(html, 'function getHist(c)'), 'getHist'), R(linea(/const ZONA_NC = '[^']*';/), 'ZONA_NC'), R(recortar(html, 'function esNoContactable(c)'), 'esNoContactable'),
  R(recortar(html, 'function _fechaDeCalendario(v)'), '_fechaDeCalendario'), R(recortar(html, 'function _fichaFecha(iso)'), '_fichaFecha'),
  R(recortar(html, 'function _fichaPendientes(clienteKey)'), '_fichaPendientes'),
  R(linea(/const _FOTO_FICHA_MAX = \d+;/), '_FOTO_FICHA_MAX'), R(linea(/const _FOTO_FICHA_TTL = [^;]+;/), '_FOTO_FICHA_TTL'), R(linea(/const _fotoFichaMemoria = new Map\(\);/), '_fotoFichaMemoria'),
  R(recortar(html, 'window._fotoFichaOlvidar = function(cid)'), '_fotoFichaOlvidar') + ';', R(recortar(html, 'window._fotoFicha = async function(cid, esperaMaxMs)'), '_fotoFicha') + ';',
  R(recortar(html, 'window._fotoDel = async function(cid)'), '_fotoDel') + ';', R(recortar(html, 'window._fotoMiniSet = async function(cid, mini)'), '_fotoMiniSet') + ';',
  R(recortar(fotosJs, 'window.fotosBorrarTodas = async function (clienteId)'), 'fotosBorrarTodas') + ';',
  R(recortar(html, 'window.verEnMapa=function(inputIdOrTexto)'), 'verEnMapa') + ';',
  R(entre(html, 'window._abrirMenuCliente=function(k){', 'window._cerrarMenuCliente=function(){'), '_abrirMenuCliente'),
  R(recortar(html, 'window._cerrarMenuCliente=function()'), '_cerrarMenuCliente') + ';',
  R(recortar(html, 'window.marcarNoContactable=async function(k)'), 'marcarNoContactable') + ';',
  R(recortar(html, 'window.reactivarContacto=async function(k)'), 'reactivarContacto') + ';',
  R(recortar(html, 'window.eliminarClienteSinPreguntar=async function(k)'), 'eliminarClienteSinPreguntar') + ';',
  R(recortar(html, 'window.eliminarCliente=async function(k,nombre)'), 'eliminarCliente') + ';',
  R(recortar(html, 'window.compartirFichaCliente=function(k)'), 'compartirFichaCliente') + ';',
  R(recortar(html, 'window.registrarPago=async function(k, montoParam, notaParam)'), 'registrarPago') + ';',
  R(recortar(html, 'function _fbOrdenClaves(a, b)'), '_fbOrdenClaves'), R(recortar(html, 'function _fbComoQueda(v)'), '_fbComoQueda'),
  R(recortar(html, 'function _escAplicarLocal(tipo, ruta, valor, clave)'), '_escAplicarLocal'),
  R(linea(/let _hojaNativaLista = false;/), '_hojaNativaLista'), R(recortar(html, 'function _prepararListenersHojaNativa(NS)'), '_prepararListenersHojaNativa'),
];

// El mundo simulado: reloj, temporizadores, Firebase y la bitácora.
const reloj = { ahora: AHORAS[0] };
class FakeDate extends REAL_DATE { constructor(...a) { if (a.length === 0) super(reloj.ahora); else super(...a); } static now() { return reloj.ahora; } }
const temporizadores = [];
let secuencia = 0;
const h = {
  log: [], marca: null, compartido: null, guion: { si: true, falla: new Set() }, menuHtml: null, lecturas: new Map(),
  reset(guion) { this.log = []; this.marca = null; this.compartido = null; this.guion = guion || { si: true, falla: new Set() }; this.menuHtml = null; },
  escribir(op, ruta, valor) {
    // Como validateFirebaseData del SDK Web: lanza antes de tocar la red.
    const malo = op === 'remove' ? null : validarFirebase(valor, '');
    if (malo) throw new Error('Firebase: ' + malo);
    this.log.push(op === 'remove' ? ['remove', ruta] : [op, ruta, JSON.parse(JSON.stringify(valor))]);
    return this.guion.falla.has(ruta) ? Promise.reject(new Error('PERMISSION_DENIED')) : Promise.resolve();
  },
};
const win = {
  Capacitor: { Plugins: { NativeSheet: { olvidarFotoFicha: () => Promise.resolve(), cerrarCliente: () => Promise.resolve({ cerrada: true }) } } },
  _COMPROMISOS: {},
  _confirmar: async (m, t) => { h.log.push(['confirmar', String(m)]); if (t !== undefined) h.log.push(['tituloConfirmar', t]); return h.guion.si; },
  _aviso: t => h.log.push(['avisoCorto', String(t)]),
  vibrarExito: () => h.log.push(['vibrar', 'exito']), vibrarError: () => h.log.push(['vibrar', 'error']),
  _fbMarcarOperacion: m => { h.marca = m; },
  open: u => h.log.push(['abrir', String(u)]),
  location: { set href(v) { h.log.push(['abrir', String(v)]); }, get href() { return ''; } },
  _fotoGet: cid => new Promise((res, rej) => { const l = h.lecturas.get(cid) || []; l.push({ res, rej }); h.lecturas.set(cid, l); }),
  openModal: () => {}, openEditModal: () => {}, openWaModal: () => {}, abrirCompromisosCliente: () => {}, _traza: () => {},
};
const elMenu = { classList: { add() {}, remove() {} }, set innerHTML(v) { h.menuHtml = v; }, get innerHTML() { return h.menuHtml; } };
const ctx = vm.createContext({
  Date: FakeDate, window: win, console: { error() {}, log() {}, warn() {} }, JSON, Map, Promise, Object, Number, String, Array, Math, isNaN, parseFloat, Error, Infinity, NaN,
  setTimeout: (fn, ms) => { temporizadores.push({ at: reloj.ahora + (ms || 0), fn, n: secuencia++ }); return secuencia; }, clearTimeout: () => {},
  alert: m => h.log.push(['alerta', String(m)]), __h: h,
  document: { getElementById: () => null, createElement: () => elMenu, body: { appendChild() {} } },
});
vm.runInContext(`var DB = {}; var ZONAS = []; var db = {}; var _minis = {};
function ref(_db, p){ return { path: p }; }
var ZREF = ref(db, 'zonas');
function update(r, v){ return __h.escribir('update', r.path, v); }
function push(r, v){ return __h.escribir('push', r.path, v); }
function remove(r){ return __h.escribir('remove', r.path); }
function syncBadge(t, m){ __h.log.push(['aviso', m]); }
var ICONS = { check: '\\u0001', noContact: '\\u0001' };
function _espejoEscFoto(){ return null; }
async function _escribirNativoOWeb(op, foto, tipo, ruta, valor, web){ return web(); }
var Share = { share(o){ __h.compartido = o; return Promise.resolve(); } };
${CODIGO.join('\n')}
var __oyentes = {};
_prepararListenersHojaNativa({ addListener(ev, fn){ __oyentes[ev] = fn; }, cerrarCliente(){ return Promise.resolve({ cerrada: true }); } });
window._escOyenteClientes = snap => { DB = snap.val() || {}; };
globalThis.__poner = function(db, zonas){ DB = db; ZONAS = zonas; };
globalThis.__DB = () => DB;
globalThis.__accion = ev => __oyentes.accionCliente(ev);
globalThis.__escritura = ev => __oyentes.escrituraFicha(ev);
globalThis.__mem = () => [..._fotoFichaMemoria.keys()];
globalThis.__f = { fmt, _fichaFecha, _fechaDeCalendario, _fichaPendientes, estadoCliente };`, ctx);

// null es el undefined de JS en el Kotlin (un campo que no está): así se le pasa a la función real.
const js = v => (v == null ? undefined : plano(v));
FC.fichaFecha = v => ctx.__f._fichaFecha(js(v));
FC.fechaDeCalendario = v => ctx.__f._fechaDeCalendario(js(v)).getTime();
FC.fmt = v => ctx.__f.fmt(js(v));
FC.estado = c => ctx.__f.estadoCliente(plano(c));
FC.estadoTexto = e => (({ liquidado: 'Liquidado', activo: 'Activo', vencido: 'Vencido', ruta: 'Ruta' })[e] || e);

const drenar = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); };
async function avanzar(ms) {
  const fin = reloj.ahora + ms;
  for (;;) {
    temporizadores.sort((a, b) => a.at - b.at || a.n - b.n);
    const t = temporizadores[0];
    if (!t || t.at > fin) break;
    temporizadores.shift();
    reloj.ahora = t.at;
    t.fn();
    await drenar();
  }
  reloj.ahora = fin;
}
const zonasJsDe = pares => { const v = webVal(pares); return v && typeof v === 'object' ? Object.values(v).filter(Boolean).sort() : []; };

/** El oyente 'accionCliente' real, con su bitácora. */
async function accionJs(clienteWeb, clave, zonasPares, ev, guion, ahora) {
  reloj.ahora = ahora;
  h.reset(guion);
  ctx.__poner({ [clave]: JSON.parse(JSON.stringify(clienteWeb)) , otro: { nombre: 'x' } }, zonasJsDe(zonasPares));
  // El hueco del historial no sobrevive a JSON: se repone.
  const hist = clienteWeb.historialPagos;
  if (Array.isArray(hist)) ctx.__DB()[clave].historialPagos = [...hist];
  let lanza = null;
  try { ctx.__accion(Object.assign({ clienteId: clave }, ev)); } catch (err) { lanza = String(err && err.message || err); }
  await drenar();
  return { log: h.log, marca: h.marca, compartido: h.compartido, lanza };
}

// Planes y bitácoras: lo de JS, reconstruido, para comparar y para FichaAccionesTest.
function planDeJs(ok, falla) {
  const L = ok.log;
  const avisoEn = (log, i) => (log[i] && log[i][0] === 'aviso' ? { texto: log[i][1], vibra: log[i + 1] && log[i + 1][0] === 'vibrar' ? log[i + 1][1] === 'exito' : null } : null);
  if (!L.length) return { tipo: 'nada' };
  if (L.length <= 2 && L[0][0] === 'aviso' && !L.some(x => x[0] === 'update' || x[0] === 'remove' || x[0] === 'push')) return { tipo: 'aviso', aviso: avisoEn(L, 0) };
  let i = 0;
  const p = k_escritura({ marca: ok.marca });
  if (L[i] && L[i][0] === 'confirmar') p.confirmar = L[i++][1];
  if (L[i] && L[i][0] === 'push') { if (L[i][1] !== 'zonas') return { tipo: 'raro', log: L }; p.zonaNueva = L[i++][2]; }
  if (L[i] && L[i][0] === 'aviso' && L[i + 1] && (L[i + 1][0] === 'update' || L[i + 1][0] === 'remove')) p.enCurso = L[i++][1];
  if (!L[i] || (L[i][0] !== 'update' && L[i][0] !== 'remove')) return { tipo: 'raro', log: L };
  p.op = L[i][0]; p.ruta = L[i][1]; p.valor = L[i][0] === 'update' ? L[i][2] : null; i++;
  while (L[i] && L[i][0] === 'remove') p.despues.push(L[i++][1]);
  p.exito = avisoEn(L, i);
  const j = falla.log.findIndex(x => (x[0] === 'update' || x[0] === 'remove') && x[1] === p.ruta);
  p.fallo = j < 0 ? null : avisoEn(falla.log, j + 1);
  return p;
}
async function planesDeJs(clienteWeb, clave, zonasPares, ev, ahora) {
  const ok = await accionJs(clienteWeb, clave, zonasPares, ev, { si: true, falla: new Set() }, ahora);
  const falla = await accionJs(clienteWeb, clave, zonasPares, ev, { si: true, falla: new Set(['clientes/' + clave]) }, ahora);
  return planDeJs(ok, falla);
}

/** El menú HTML real: sus botones, con lo que hace cada onclick. null = JS no lo arma (lanza). */
function menuDeJs(clienteWeb, clave) {
  h.reset();
  ctx.__poner({ [clave]: JSON.parse(JSON.stringify(clienteWeb)) }, []);
  try { ctx.window._abrirMenuCliente(clave); } catch (err) { return { lanza: String(err && err.message || err) }; }
  const out = [];
  const re = /<button( class="([^"]*)")? onclick="([^"]*)">([\s\S]*?)<\/button>/g;
  let m;
  while ((m = re.exec(h.menuHtml || ''))) {
    const llamadas = [];
    const f = (nombre) => (...a) => llamadas.push([nombre, ...a]);
    const w = { _cerrarMenuCliente: () => {}, reactivarContacto: f('reactivar'), marcarNoContactable: f('noContactable') };
    try { new Function('window', 'openModal', 'openEditModal', 'eliminarCliente', m[3])(w, f('ficha'), f('editar'), f('eliminar')); } catch (err) { llamadas.push(['lanza', String(err.message)]); }
    out.push({ texto: m[4].replace(/\u0001/g, '').trim(), llamadas });
  }
  return { botones: out };
}

// ════════════════════════════════════════════════════════════════════
// FichaAccionesTest — los esperados (en este proceso, en su zona)
// ════════════════════════════════════════════════════════════════════
if (modoJunitZona) {
  const salida = { pendientes: {}, acciones: {}, memoria: null, locale: null, codificar: null };
  const node = compromisosJunit();
  ctx.window._COMPROMISOS = webVal(node);
  for (const k of ['-J01', '-J02', '-J03']) salida.pendientes[k] = JSON.parse(JSON.stringify(ctx.__f._fichaPendientes(k)));
  for (const [clave, , v] of casoJunit()) {
    const a = {};
    const r1 = await accionJs(v, clave, ZONAS_JUNIT_NODO, { accion: 'llamar' }, null, AHORA_JUNIT);
    a.llamar = r1.log.length ? r1.log[0][1] : null;
    const r2 = await accionJs(v, clave, ZONAS_JUNIT_NODO, { accion: 'compartir' }, null, AHORA_JUNIT);
    a.compartir = { texto: r2.compartido.text, asunto: typeof r2.compartido.title === 'string' ? r2.compartido.title : '' };
    const r3 = await accionJs(v, clave, ZONAS_JUNIT_NODO, { accion: 'verMapa' }, null, AHORA_JUNIT);
    a.mapa = r3.log.length && r3.log[0][0] === 'abrir' ? { abrir: r3.log[0][1] } : r3.log.length ? { aviso: r3.log[0][1] } : { nada: true };
    a.noContactable = await planesDeJs(v, clave, ZONAS_JUNIT_NODO, { accion: 'noContactable' }, AHORA_JUNIT);
    a.noContactableConZona = await planesDeJs(v, clave, ZONAS_JUNIT_NODO_NC, { accion: 'noContactable' }, AHORA_JUNIT);
    a.reactivar = await planesDeJs(v, clave, ZONAS_JUNIT_NODO, { accion: 'reactivar' }, AHORA_JUNIT);
    a.eliminar = await planesDeJs(v, clave, ZONAS_JUNIT_NODO, { accion: 'eliminar' }, AHORA_JUNIT);
    a.cobros = [];
    for (const [monto, nota] of COBROS_JUNIT) {
      const kPlan = k_cobro(clave, aCrudo(v), ktDouble(monto), nota, AHORA_JUNIT);
      // Lo que Kotlin deja a JS no tiene esperado de JS: se prueba que Kotlin lo deja.
      a.cobros.push(kPlan.tipo === 'js' ? { tipo: 'js' } : await planesDeJs(v, clave, ZONAS_JUNIT_NODO, { accion: 'registrarCobro', monto: ktDouble(monto), nota }, AHORA_JUNIT));
    }
    const menu = menuDeJs(v, clave);
    // Lo que Kotlin le deja a JS (null) no tiene esperado de JS: se prueba que Kotlin lo deja.
    const kMenu = k_menu(clave, aCrudo(v));
    a.menu = kMenu === null ? null : menu.botones.filter(b => b.llamadas[0]).map(b => [b.llamadas[0][0], b.texto]);
    a.preguntaMenu = kMenu === null ? null : (menu.botones.find(b => b.llamadas.some(x => x[0] === 'eliminar'))?.llamadas.find(x => x[0] === 'eliminar')?.[2] ?? null);
    salida.acciones[clave] = JSON.parse(JSON.stringify(a, (k, x) => (x instanceof Map ? k_aArbol(x) : x)));
  }
  // La memoria de las fotos: un guion fijo.
  salida.memoria = await guionMemoriaJs(guionMemoriaFijo());
  salida.locale = HORAS_LOCALE.map(([a, b]) => Math.sign(a.localeCompare(b)));
  salida.codificar = TEXTOS_CODIFICAR.map(s => { try { return encodeURIComponent(s); } catch { return null; } });
  process.stdout.write(JSON.stringify(salida));
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// ── La memoria de las fotos: un guion de pedidos, respuestas y tiempo ──
function guionMemoriaFijo() {
  const g = [];
  const p = (c) => g.push(['pedir', c]);
  p('A'); g.push(['llega', 'A', { persona: 'data:A', domicilio: 'data:casaA' }]);
  p('A');                                       // memoria
  p('B'); g.push(['avanzar', 2600]); g.push(['llega', 'B', { persona: 'data:B' }]);   // se agotó y la tardía se tira
  p('B'); g.push(['falla', 'B']);               // error: no se guarda
  p('C'); g.push(['llega', 'C', null]);         // sin nodo: se guarda null
  p('C');
  g.push(['avanzar', 31 * 60 * 1000]); p('A'); g.push(['llega', 'A', { persona: 'data:A2' }]);   // vencida: a la red otra vez
  g.push(['olvidar', 'C']); p('C'); g.push(['llega', 'C', { domicilio: 'data:casaC' }]);
  for (let i = 0; i < 42; i++) { p('X' + i); g.push(['llega', 'X' + i, { persona: 'x' + i }]); }   // se pasa de 40
  p('A'); g.push(['llega', 'A', { persona: 'data:A3' }]);
  return g;
}
function guionMemoriaAlAzar() {
  const g = [];
  const claves = ['A', 'B', 'C', 'D', 'E'];
  for (let i = 0; i < 60; i++) {
    const x = azar();
    if (x < 0.35) g.push(['pedir', uno(claves)]);
    else if (x < 0.6) g.push(['llega', uno(claves), uno([{ persona: 'p' + i, domicilio: 'd' + i }, null, { persona: 5 }, 'texto', { domicilio: '' }])]);
    else if (x < 0.7) g.push(['falla', uno(claves)]);
    else if (x < 0.9) g.push(['avanzar', uno([100, 1000, 2400, 2500, 2600, 60000, 29 * 60000, 31 * 60000])]);
    else g.push(['olvidar', uno(claves)]);
  }
  return g;
}
async function guionMemoriaJs(guion) {
  h.lecturas = new Map(); temporizadores.length = 0; reloj.ahora = AHORAS[0];
  for (const k of ctx.__mem()) ctx.window._fotoFichaOlvidar(k);
  const res = [];
  for (const [op, c, v] of guion) {
    if (op === 'pedir') { const i = res.length; res.push(null); ctx.window._fotoFicha(c, K_ESPERA).then(r => { res[i] = { origen: r.origen, persona: k_foto(r.fotos, 'persona'), domicilio: k_foto(r.fotos, 'domicilio') }; }); }
    else if (op === 'llega' || op === 'falla') { const l = h.lecturas.get(c) || []; const x = l.shift(); if (x) (op === 'llega' ? x.res(v) : x.rej(new Error('x'))); }
    else if (op === 'avanzar') await avanzar(c);
    else if (op === 'olvidar') ctx.window._fotoFichaOlvidar(c);
    await drenar();
  }
  await avanzar(K_ESPERA + 1);
  return { res, claves: ctx.__mem() };
}
async function guionMemoriaK(guion) {
  const mem = k_Memoria();
  const lecturas = new Map(), timers = [];
  let ahora = AHORAS[0], n = 0;
  const res = [];
  const correrHasta = fin => { for (;;) { timers.sort((a, b) => a.at - b.at || a.n - b.n); const t = timers[0]; if (!t || t.at > fin) break; timers.shift(); ahora = t.at; t.fn(); } ahora = fin; };
  for (const [op, c, v] of guion) {
    if (op === 'pedir') {
      const i = res.length; res.push(null);
      const listo = (valor, origen) => { res[i] = { origen, persona: k_foto(valor, 'persona'), domicilio: k_foto(valor, 'domicilio') }; };
      const hit = mem.buscar(c, ahora);
      if (hit) { listo(hit.valor, O_MEM); continue; }
      const estado = { hecho: false };
      timers.push({ at: ahora + K_ESPERA, n: n++, fn: () => { if (!estado.hecho) { estado.hecho = true; listo(null, O_AGOT); } } });
      const l = lecturas.get(c) || []; l.push({ res: val => { if (!estado.hecho) { estado.hecho = true; mem.guardar(c, val, ahora); listo(val, O_RED); } }, rej: () => { if (!estado.hecho) { estado.hecho = true; listo(null, O_ERR); } } });
      lecturas.set(c, l);
    } else if (op === 'llega' || op === 'falla') { const l = lecturas.get(c) || []; const x = l.shift(); if (x) (op === 'llega' ? x.res(aCrudo(v)) : x.rej()); }
    else if (op === 'avanzar') correrHasta(ahora + c);
    else if (op === 'olvidar') mem.olvidar(c);
  }
  correrHasta(ahora + K_ESPERA + 1);
  return { res, claves: mem.claves() };
}

// ════════════════════════════════════════════════════════════════════
// LAS COMPROBACIONES DE ESTA ZONA
// ════════════════════════════════════════════════════════════════════
const hechos = [], fallos = [];
const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push(que + (!ok && detalle !== undefined ? '  — ' + detalle : ''));

// 1 · los pendientes de la ficha
async function pruebaPendientes(n) {
  let malos = 0, primera = '', vistos = { conPendientes: 0, variosMismoDia: 0, ilegibles: 0, arreglo: 0, notaNumero: 0, horaSinCero: 0 };
  for (let i = 0; i < n; i++) {
    reloj.ahora = uno(AHORAS);
    const claves = [clavePush(), clavePush(), '-J01'];
    const pares = compromisosAlAzar(claves).map(([k, x]) => [k, x]);
    ctx.window._COMPROMISOS = webVal(pares) || {};
    const crudo = androidVal(pares.map(([k, x]) => [k, aCrudo(x)]));
    for (const clave of claves) {
      const js = JSON.parse(JSON.stringify(ctx.__f._fichaPendientes(clave)));
      const nat = k_pendientes(crudo, clave);
      const d = dif(js, nat);
      if (js.length) vistos.conPendientes++;
      if (js.length > 1 && new Set(js.map(x => x.fecha)).size < js.length) vistos.variosMismoDia++;
      if (js.some(x => !/^\d+ \w+ \d+$/.test(x.fecha))) vistos.ilegibles++;
      if (Array.isArray(ctx.window._COMPROMISOS)) vistos.arreglo++;
      if (js.some(x => typeof x.texto !== 'string')) vistos.notaNumero++;
      if (pares.some(([, x]) => x && x.clienteKey === clave && x.hora === '8:00')) vistos.horaSinCero++;
      if (d) { malos++; if (!primera) primera = d + '   ← ' + JSON.stringify(pares).slice(0, 400); }
    }
  }
  return { malos, primera, vistos };
}
{
  azar = mulberry32(418001);
  const r = await pruebaPendientes(1500);
  comprueba(`pendientes: 4,500 fichas al azar idénticas a _fichaPendientes`, r.malos === 0, r.malos + ' difieren · ' + r.primera);
  comprueba(`…y la prueba ejerce las trampas (${Object.entries(r.vistos).map(([a, b]) => a + ' ' + b).join(', ')})`, Object.values(r.vistos).every(x => x >= 5), JSON.stringify(r.vistos));
  // localeCompare de la ICU en el alfabeto de las horas, contra el de Kotlin
  const alfabeto = ['0', '1', '2', '5', '9', ':', '.', '-'];
  let malosL = 0, ejemploL = '';
  for (let i = 0; i < 20000; i++) {
    const s = () => Array.from({ length: Math.floor(azar() * 6) }, () => uno(alfabeto)).join('');
    const a = s(), b = s();
    const js = Math.sign(a.localeCompare(b)), js2 = Math.sign(a.localeCompare(b, 'es-MX'));
    if (js !== k_compararComoLocale(a, b) || js2 !== js) { malosL++; if (!ejemploL) ejemploL = JSON.stringify([a, b, js, js2, k_compararComoLocale(a, b)]); }
  }
  comprueba('pendientes: el orden de las horas (FichaPendientes.compararComoLocale) es el de la ICU, en en-US y es-MX (20,000 pares)', malosL === 0, ejemploL);
  // Prueba negativa: ordenar solo por la hora.
  NEGATIVA_PENDIENTES = true;
  azar = mulberry32(418001);
  const neg = await pruebaPendientes(300);
  NEGATIVA_PENDIENTES = false;
  comprueba('…prueba negativa: si Kotlin ordenara solo por la hora, esto lo vería', neg.malos > 0, 'no vio nada');
}

// 2 · la memoria de las fotos
{
  const fijo = guionMemoriaFijo();
  const js = await guionMemoriaJs(fijo), k = await guionMemoriaK(fijo);
  comprueba('fotos: el guion fijo (memoria, reloj agotado, error, sin nodo, vencida, olvidar, tope de 40) da lo mismo que _fotoFicha',
    !dif(js, k), dif(js, k));
  azar = mulberry32(418002);
  let malos = 0, primera = '', origenes = {};
  for (let i = 0; i < 400; i++) {
    const guion = guionMemoriaAlAzar();
    const a = await guionMemoriaJs(guion), b = await guionMemoriaK(guion);
    for (const r of a.res) if (r) origenes[r.origen] = (origenes[r.origen] || 0) + 1;
    const d = dif(a, b);
    if (d) { malos++; if (!primera) primera = d + ' ← ' + JSON.stringify(guion).slice(0, 300); }
  }
  comprueba(`fotos: 400 guiones al azar dan los mismos orígenes, fotos y memoria que _fotoFicha (${Object.entries(origenes).map(([a, b]) => a + ' ' + b).join(', ')})`,
    malos === 0 && K_ORIGENES.slice(1).every(o => (origenes[o] || 0) >= 5), malos + ' difieren · ' + primera + ' · ' + JSON.stringify(origenes));
  comprueba('fotos: los orígenes de Kotlin son los de openModal', JSON.stringify(K_ORIGENES) === JSON.stringify(['sin fotos', 'memoria', 'red', 'se agotó', 'error']) &&
    /let _fichaFotos = 'sin fotos';/.test(html), JSON.stringify(K_ORIGENES));
}

// 3 · los botones: el oyente real contra la transcripción
async function pruebaAcciones(n) {
  const cuenta = {}, jsCuenta = {};
  let malos = [], vistos = { confirmaNo: 0, fallaEscritura: 0, pushZona: 0, nombreNumero: 0, historialObjeto: 0, cobroNativo: 0, mapaAviso: 0, mapaNada: 0, sinTelefono: 0,
    compartirSinDato: 0, avisoNombreNumero: 0, notaConEtiqueta: 0 };
  const jsDijo = { undefinedCompartido: 0, noSePudoConCambio: 0, notaColgada: 0 };
  const ACC = ['llamar', 'compartir', 'verMapa', 'noContactable', 'reactivar', 'eliminar', 'registrarCobro'];
  for (let i = 0; i < n; i++) {
    const ahora = uno(AHORAS) + uno([0, 0, 7, -7, 35]) * MS_DIA + (azar() < 0.2 ? Math.floor(azar() * MS_DIA) : 0);
    const clave = clavePush();
    const v = clienteAlAzar(ahora);
    const zonas = zonasAlAzar();
    const crudo = aCrudo(v), zonasCrudo = androidVal(zonas);
    const accion = uno(ACC);
    const guion = { si: azar() < 0.8, falla: new Set(azar() < 0.2 ? [uno(['clientes/' + clave, 'zonas', 'fotosClientes/' + clave, 'fotosMini/' + clave])] : []) };
    let ev = { accion }, kPlan = null, kRes = null;
    reloj.ahora = ahora;
    if (accion === 'llamar') { const t = k_llamar(crudo); kRes = { log: t ? [['abrir', t]] : [] }; if (!t) vistos.sinTelefono++; }
    else if (accion === 'compartir') kRes = { compartir: k_compartir(crudo, ahora) };
    else if (accion === 'verMapa') { const m = k_mapa(crudo); kRes = { log: m.abrir ? [['abrir', m.abrir]] : m.aviso ? [['avisoCorto', m.aviso]] : [] }; if (m.aviso) vistos.mapaAviso++; if (m.nada) vistos.mapaNada++; }
    else if (accion === 'noContactable') kPlan = k_noContactable(clave, crudo, zonasCrudo);
    else if (accion === 'reactivar') kPlan = k_reactivar(clave, crudo);
    else if (accion === 'eliminar') kPlan = k_eliminar(clave, null);
    else {
      const monto = uno([304, 304.5, 150, 0.5, 99.99, 1e7, 1250, 0.1 + 0.2, 2000]);
      const nota = uno(['', 'abono en tienda', 'Ñ «x»']);
      ev = { accion, monto: ktDouble(monto), nota };
      kPlan = k_cobro(clave, crudo, ev.monto, nota, ahora);
    }
    const js = await accionJs(v, clave, zonas, ev, guion, ahora);
    if (kPlan && kPlan.tipo === 'js') { jsCuenta[accion] = (jsCuenta[accion] || 0) + 1; continue; }
    cuenta[accion] = (cuenta[accion] || 0) + 1;
    let d;
    if (accion === 'compartir') {
      const asunto = js.compartido && (typeof js.compartido.title === 'string' ? js.compartido.title : '');
      d = !js.compartido ? 'JS no compartió' : dif({ texto: js.compartido.text, asunto }, kRes.compartir);
      // v421: lo que dice el JS real (no la transcripción): nunca «undefined».
      if (['nombre', 'numCliente', 'diaPago', 'numeroPagos', 'pagoInicial', 'cuotaSemanal'].some(x => v[x] === undefined)) vistos.compartirSinDato++;
      if (js.compartido && /undefined/.test(js.compartido.text)) jsDijo.undefinedCompartido++;
    } else if (kRes) {
      d = dif(js.log, kRes.log) || (js.lanza && kRes.log.length ? 'JS lanzó: ' + js.lanza : null);
    } else {
      const k = k_ejecutar(kPlan, guion);
      d = dif({ log: js.log, marca: js.marca ?? null }, { log: k.log, marca: k.marca ?? null });
      if (!guion.si && kPlan.confirmar) vistos.confirmaNo++;
      if (guion.falla.size) vistos.fallaEscritura++;
      if (kPlan.zonaNueva) vistos.pushZona++;
      if (accion === 'registrarCobro') vistos.cobroNativo++;
      // v421: lo que dice el JS real. Un nombre que no es texto ya no da «No se pudo…» con el cambio hecho;
      // la nota de un cobro distinto con nota ya no queda colgada en « · ».
      if ((accion === 'noContactable' || accion === 'reactivar') && typeof v.nombre === 'number' && guion.si && !guion.falla.size) {
        vistos.avisoNombreNumero++;
        if (js.log.some(l => l[0] === 'aviso' && /^No se pudo/.test(l[1]))) jsDijo.noSePudoConCambio++;
      }
      if (accion === 'registrarCobro') {
        const w = js.log.find(l => l[0] === 'update');
        const h = w && w[2] && (w[2] instanceof Map ? w[2].get('historialPagos') : w[2].historialPagos);
        const ult = Array.isArray(h) && h.length ? h[h.length - 1] : null;
        const nota = ult && (ult instanceof Map ? ult.get('nota') : ult.nota);
        if (typeof nota === 'string' && / · $/.test(nota)) jsDijo.notaColgada++;
        if (typeof nota === 'string' && /. · (Abono parcial|Pago extra)$/.test(nota)) vistos.notaConEtiqueta++;
      }
    }
    if (typeof v.nombre === 'number') vistos.nombreNumero++;
    if (v.historialPagos && typeof v.historialPagos === 'object' && !Array.isArray(v.historialPagos)) vistos.historialObjeto++;
    if (d) malos.push(accion + ': ' + d + '   ← ' + JSON.stringify(v).slice(0, 260));
  }
  return { malos, cuenta, jsCuenta, vistos, jsDijo };
}
{
  azar = mulberry32(418003);
  const r = await pruebaAcciones(6000);
  comprueba(`v421 · lo que dice el JS real en los toques al azar: compartir nunca escribe «undefined» (${r.vistos.compartirSinDato} clientes con un dato que falta: ${r.jsDijo.undefinedCompartido}), ` +
    `No contactable / reactivar con un nombre guardado como número no dicen «No se pudo…» con el cambio hecho (${r.vistos.avisoNombreNumero}: ${r.jsDijo.noSePudoConCambio}), ` +
    `y ningún cobro con nota deja la nota en « · » (${r.vistos.notaConEtiqueta} con «Abono parcial»/«Pago extra» tras la nota: ${r.jsDijo.notaColgada})`,
    r.vistos.compartirSinDato >= 50 && r.jsDijo.undefinedCompartido === 0 && r.vistos.avisoNombreNumero >= 10 && r.jsDijo.noSePudoConCambio === 0 &&
    r.vistos.notaConEtiqueta >= 20 && r.jsDijo.notaColgada === 0, JSON.stringify([r.vistos, r.jsDijo]));
  comprueba(`botones: 6,000 toques al azar, lo que hace Kotlin es lo que hacía el oyente real (${Object.entries(r.cuenta).map(([a, b]) => a + ' ' + b).join(', ')}; a JS: ${Object.entries(r.jsCuenta).map(([a, b]) => a + ' ' + b).join(', ')})`,
    r.malos.length === 0, r.malos.length + ' difieren · ' + r.malos.slice(0, 2).join(' | '));
  comprueba(`…y la prueba ejerce las trampas (${Object.entries(r.vistos).map(([a, b]) => a + ' ' + b).join(', ')})`,
    Object.values(r.vistos).every(x => x >= 5) && ['llamar', 'compartir', 'verMapa', 'noContactable', 'reactivar', 'eliminar', 'registrarCobro'].every(a => (r.cuenta[a] || 0) >= 100),
    JSON.stringify([r.vistos, r.cuenta]));
  // Prueba negativa: el historial del SDK de Android sin reordenar.
  NEGATIVA_HISTORIAL = true;
  azar = mulberry32(418003);
  const neg = await pruebaAcciones(3000);
  NEGATIVA_HISTORIAL = false;
  comprueba('…prueba negativa: si el cobro usara el historial en el orden del HashMap de Android, esto lo vería',
    neg.malos.some(m => m.startsWith('registrarCobro')), 'no vio nada');
  // v421: cada fallo de JS de antes, plantado en la transcripción, tiene que verse.
  for (const [bandera, que, accion] of [['NOTA', 'la nota de antes («nota · » sin etiqueta)', 'registrarCobro'], ['COMPARTIR', 'compartir de antes («undefined», «Liquidado» sin saldo)', 'compartir'],
    ['NOMBRE', 'el aviso de antes (un nombre que no es texto → «No se pudo…»)', 'noContactable|reactivar']]) {
    if (bandera === 'NOTA') NEGATIVA_NOTA = true; else if (bandera === 'COMPARTIR') NEGATIVA_COMPARTIR = true; else NEGATIVA_NOMBRE = true;
    azar = mulberry32(418003);
    const n2 = await pruebaAcciones(3000);
    NEGATIVA_NOTA = NEGATIVA_COMPARTIR = NEGATIVA_NOMBRE = false;
    const vistas = n2.malos.filter(m => new RegExp('^(' + accion + '):').test(m)).length;
    comprueba(`…prueba negativa (v421): con ${que}, ${vistas} toques difieren`, vistas > 0);
  }
}

// 4 · el menú del cliente
{
  azar = mulberry32(418004);
  let malos = [], nativos = 0, aJs = 0, jsLanza = 0, conApostrofo = 0, conZona = 0;
  for (let i = 0; i < 3000; i++) {
    const clave = azar() < 0.03 ? uno(["-N'x", '-N"y', '-N&z', '-N\\w']) : clavePush();
    const v = clienteAlAzar(AHORAS[0]);
    const k = k_menu(clave, aCrudo(v));
    const js = menuDeJs(v, clave);
    if (js.lanza) jsLanza++;
    if (k === null) { aJs++; if (js.lanza) continue; continue; }
    nativos++;
    if (js.lanza) { malos.push('JS no arma el menú y Kotlin sí: ' + js.lanza); continue; }
    const botones = js.botones;
    const ultimo = botones[botones.length - 1];
    if (!ultimo || ultimo.texto !== 'Cancelar' || ultimo.llamadas.length) { malos.push('el último botón no es Cancelar'); continue; }
    const jsOpc = botones.slice(0, -1).map(b => [b.llamadas[0] ? b.llamadas[0][0] : '?', b.texto]);
    const d = dif(jsOpc, k);
    if (d) { malos.push(d + ' ← ' + JSON.stringify(v).slice(0, 200)); continue; }
    for (const b of botones.slice(0, -1)) {
      const l = b.llamadas[0];
      if (!l || l[1] !== clave) { malos.push('el onclick no lleva la clave: ' + JSON.stringify(b)); break; }
      if (l[0] === 'eliminar') {
        if (l[2] !== v.nombre) malos.push('eliminarCliente no recibe el nombre tal cual: ' + JSON.stringify([l[2], v.nombre]));
        if (typeof v.nombre === 'string' && v.nombre.includes("'")) conApostrofo++;
      }
    }
    if (k[2][1].startsWith('Reactivar contacto (')) conZona++;
  }
  comprueba(`menú: 3,000 clientes, las opciones y lo que hace cada una son las del menú HTML (${nativos} nativos, ${aJs} a JS de los que JS no arma ${jsLanza})`,
    malos.length === 0 && nativos > 1200 && conApostrofo >= 5 && conZona >= 5, malos.length + ' · ' + malos.slice(0, 2).join(' | ') + ` · apóstrofo ${conApostrofo} · zona ${conZona}`);
  // La pregunta de «Eliminar cliente» del menú: la de eliminarCliente.
  h.reset({ si: false, falla: new Set() });
  ctx.__poner({ '-Q': { nombre: 'Ana López' } }, []);
  await ctx.window.eliminarCliente('-Q', 'Ana López');
  comprueba('menú: «Eliminar cliente» pregunta lo mismo que eliminarCliente', h.log.length === 1 && h.log[0][1] === k_preguntaEliminarMenu('Ana López'), JSON.stringify(h.log));
}

// 5 · encodeURIComponent
{
  azar = mulberry32(418005);
  let malos = 0, ejemplo = '';
  for (let i = 0; i < 20000; i++) {
    const s = Array.from({ length: Math.floor(azar() * 8) }, () => (azar() < 0.1 ? String.fromCharCode(0xD800 + Math.floor(azar() * 0x800)) : String.fromCodePoint(uno([32, 33, 35, 38, 39, 40, 42, 43, 45, 46, 47, 58, 61, 63, 95, 126, 65, 122, 48, 241, 209, 0x1F3E0, 0x3000, 0xA0, 0x7F, 1, 0x10FFFF])))).join('');
    let js; try { js = encodeURIComponent(s); } catch { js = null; }
    if (js !== k_codificar(s)) { malos++; if (!ejemplo) ejemplo = JSON.stringify([s, js, k_codificar(s)]); }
  }
  comprueba('mapa: FichaAcciones.codificarComponente es encodeURIComponent (20,000 textos, con sustitutos sueltos)', malos === 0, ejemplo);
}

// 6 · JS se entera de lo que escribe Kotlin (escrituraFicha → _escAplicarLocal)
{
  azar = mulberry32(418006);
  let malos = [], vistos = 0;
  for (let i = 0; i < 1500; i++) {
    const clave = clavePush();
    const v = clienteAlAzar(AHORAS[0]);
    if (Array.isArray(v.historialPagos) && v.historialPagos.some((_, j, a) => !(j in a))) continue;
    const crudo = aCrudo(v);
    const accion = uno(['noContactable', 'reactivar', 'eliminar', 'registrarCobro']);
    const plan = accion === 'noContactable' ? k_noContactable(clave, crudo, null) : accion === 'reactivar' ? k_reactivar(clave, crudo)
      : accion === 'eliminar' ? k_eliminar(clave, null) : k_cobro(clave, crudo, '304.0', '', AHORAS[0]);
    if (plan.tipo !== 'escritura') continue;
    vistos++;
    const base = { [clave]: JSON.parse(JSON.stringify(v)), otro: { nombre: 'Otro', zona: 'Centro' } };
    // Lo que deja el SDK Web con la escritura de JS…
    ctx.__poner(JSON.parse(JSON.stringify(base)), []);
    // update() de Firebase: pisa solo esas claves, y un null la borra.
    const esperado = JSON.parse(JSON.stringify(base));
    if (plan.op === 'remove') delete esperado[clave];
    else for (const [k2, x] of Object.entries(k_aArbol(plan.valor))) { if (x === null) delete esperado[clave][k2]; else esperado[clave][k2] = x; }
    // …y lo que manda AccionesFicha.avisarJs (un remove va como update de `clientes` con {k: null}).
    ctx.__poner(JSON.parse(JSON.stringify(base)), []);
    const ev = plan.op === 'remove' ? { fase: 'emitida', id: 'k1', tipo: 'update', ruta: 'clientes', valorJson: JSON.stringify({ [clave]: null }) }
      : { fase: 'emitida', id: 'k1', tipo: 'update', ruta: plan.ruta, valorJson: JSON.stringify(k_aArbol(plan.valor)) };
    ctx.__escritura(ev);
    const d = dif(esperado, JSON.parse(JSON.stringify(ctx.__DB())));
    if (d) malos.push(accion + ': ' + d);
    // 'rechazada' lo deshace
    ctx.__escritura({ fase: 'rechazada', id: 'k1' });
    const d2 = dif(JSON.parse(JSON.stringify(base)), JSON.parse(JSON.stringify(ctx.__DB())));
    if (d2) malos.push(accion + ' (deshacer): ' + d2);
  }
  comprueba(`JS se entera: ${vistos} escrituras de Kotlin aplicadas en DB con _escAplicarLocal quedan como las de JS, y «rechazada» las deshace`,
    malos.length === 0 && vistos > 800, malos.length + ' · ' + malos.slice(0, 2).join(' | '));
}

process.stdout.write(JSON.stringify({ hechos, fallos }));

// ════════════════════════════════════════════════════════════════════
// FichaAccionesTest.kt — generado, nadie escribe los esperados a mano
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
  const escSuelto = s => '"' + [...Array(s.length).keys()].map(i => { const c = s.charCodeAt(i); const ch = s[i]; if (ch === '\\') return '\\\\'; if (ch === '"') return '\\"'; if (ch === '$') return '\\$'; if (c < 0x20 || c > 0x7E) return '\\u' + c.toString(16).toUpperCase().padStart(4, '0'); return ch; }).join('') + '"';
  const dbl = x => (Number.isInteger(x) && Math.abs(x) < 1e21 ? String(x) + '.0' : String(x));
  const valor = (v, s, barajar) => {
    if (v === null || v === undefined) return 'null';
    if (typeof v === 'string') return escSuelto(v);
    if (typeof v === 'boolean') return String(v);
    if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) < 2 ** 53 && !Object.is(v, -0) ? String(v) + 'L' : dbl(v);
    const s2 = s + '    ';
    if (Array.isArray(v)) {
      const xs = Array.from({ length: v.length }, (_, i) => (i in v ? v[i] : null));
      return xs.length ? 'listOf(\n' + xs.map(x => s2 + valor(x, s2)).join(',\n') + '\n' + s + ')' : 'listOf<Any?>()';
    }
    let pares = Object.entries(v);
    if (barajar) pares = [...pares.filter((_, i) => i % 2 === 1), ...pares.filter((_, i) => i % 2 === 0)];
    if (!pares.length) return 'mapOf<String, Any?>()';
    return 'mapOf(\n' + pares.map(([k, x]) => s2 + esc(k) + ' to ' + valor(x, s2, k === 'historialPagos' && x && typeof x === 'object' && !Array.isArray(x))).join(',\n') + '\n' + s + ')';
  };
  const [zM, zU] = ZONAS_JUNIT;
  const M = d.porZona[zM], U = d.porZona[zU];
  const nodo = pares => 'mapOf(\n' + [...pares.filter((_, i) => i % 2 === 1), ...pares.filter((_, i) => i % 2 === 0)].map(([k, x]) => '            ' + esc(k) + ' to ' + valor(x, '            ')).join(',\n') + '\n        )';
  const casos = d.clientes.map((c, i) => {
    const n = String(i + 1).padStart(2, '0');
    const aM = M.acciones[c.clave], aU = U.acciones[c.clave];
    const igual = JSON.stringify(aM) === JSON.stringify(aU);
    return `    /** ${c.clave} — ${c.porque}${igual ? '' : '. EN UTC CAMBIA (la fecha del cobro).'} */\n` +
      `    private fun caso${n}(): Caso {\n` +
      `        val crudo: Map<String, Any?> = ${valor(c.valor, '        ')}\n` +
      `        val monterrey: Map<String, Any?> = ${valor(aM, '        ')}\n` +
      (igual ? `        return Caso(${esc(c.clave)}, crudo, monterrey, monterrey)\n`
        : `        val utc: Map<String, Any?> = ${valor(aU, '        ')}\n        return Caso(${esc(c.clave)}, crudo, monterrey, utc)\n`) +
      `    }\n`;
  }).join('\n');
  const memoriaOps = guionMemoriaFijo().map(([op, c, v]) => `            listOf<Any?>(${esc(op)}, ${typeof c === 'number' ? c + 'L' : esc(c)}, ${valor(v === undefined ? null : v, '            ')})`).join(',\n');
  return `package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/**
 * ═══════════════════════════════════════════════════════════════════
 * FichaAccionesTest — la ficha sin JS, igual que el JS (v418)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA. Los esperados salen de
 * ejecutar las funciones REALES de www/index.html (el oyente
 * 'accionCliente', marcarNoContactable, reactivarContacto,
 * eliminarClienteSinPreguntar, registrarPago, compartirFichaCliente,
 * verEnMapa, _abrirMenuCliente, _fichaPendientes y _fotoFicha) con un
 * Firebase simulado:
 *
 *     node herramientas/espejo-ficha-acciones.mjs --junit=kotlin > native-plugins/nucleo/test/mx/controla/convau/FichaAccionesTest.kt
 *
 * Se generó en Monterrey y en UTC (la fecha D/M/AAAA del cobro y los
 * días de los pendientes cambian con la zona), y la prueba corre en las
 * dos poniendo la zona de la JVM a mano.
 *
 * LA HORA ESTÁ CONGELADA: lunes 28-sep-2026, 12:00 en Monterrey.
 *
 * Cada «plan» de FichaAcciones se compara con el que se reconstruye de
 * lo que hizo JS: la pregunta, el push de la zona, el aviso en curso, la
 * escritura, los borrados de después, el aviso de éxito (con su
 * vibración) y el de fallo. Lo que Kotlin le deja a JS sale como
 * {tipo: js}. Los historiales y los compromisos van en desorden a
 * propósito: el SDK de Android los entrega como HashMap.
 */
class FichaAccionesTest {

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

    private val zonas: Map<String, Any?> = ${nodo(d.zonas)}
    private val zonasConNc: Map<String, Any?> = ${nodo(d.zonasNc)}
    private val cobros: List<Pair<Double, String>> = listOf(${d.cobros.map(([m, n]) => `${dbl(m)} to ${esc(n)}`).join(', ')})

    private fun aviso(a: FichaAcciones.Aviso): Map<String, Any?> = linkedMapOf("texto" to a.texto, "vibra" to a.vibra)

    private fun arbol(p: FichaAcciones.Plan): Map<String, Any?> = when (p) {
        is FichaAcciones.Plan.AJs -> linkedMapOf("tipo" to "js")
        is FichaAcciones.Plan.SoloAviso -> linkedMapOf("tipo" to "aviso", "aviso" to aviso(p.aviso))
        is FichaAcciones.Plan.Escritura -> linkedMapOf(
            "tipo" to "escritura", "confirmar" to p.confirmar, "zonaNueva" to p.zonaNueva, "op" to p.tipo, "ruta" to p.ruta,
            "valor" to p.valor, "enCurso" to p.enCurso, "exito" to aviso(p.exito), "fallo" to aviso(p.fallo),
            "despues" to p.despues, "marca" to p.marca,
        )
    }

    private fun mapa(m: FichaAcciones.Mapa): Map<String, Any?> = when (m) {
        is FichaAcciones.Mapa.Abrir -> mapOf("abrir" to m.url)
        is FichaAcciones.Mapa.Aviso -> mapOf("aviso" to m.texto)
        is FichaAcciones.Mapa.Nada -> mapOf("nada" to true)
    }

    /** Todo lo que hace la ficha con un cliente, como el árbol que dio JS. */
    private fun todo(c: Caso): Map<String, Any?> {
        val m = LinkedHashMap<String, Any?>()
        m["llamar"] = FichaAcciones.llamar(c.crudo)
        val s = FichaAcciones.compartir(c.crudo, ahora)
        m["compartir"] = linkedMapOf("texto" to s.texto, "asunto" to s.asunto)
        m["mapa"] = mapa(FichaAcciones.mapa(c.crudo))
        m["noContactable"] = arbol(FichaAcciones.noContactable(c.clave, c.crudo, zonas))
        m["noContactableConZona"] = arbol(FichaAcciones.noContactable(c.clave, c.crudo, zonasConNc))
        m["reactivar"] = arbol(FichaAcciones.reactivar(c.clave, c.crudo))
        m["eliminar"] = arbol(FichaAcciones.eliminar(c.clave, null))
        m["cobros"] = cobros.map { (monto, nota) -> arbol(FichaAcciones.cobro(c.clave, c.crudo, monto.toString(), nota, ahora, TimeZone.getDefault())) }
        val menu = FichaAcciones.menu(c.clave, c.crudo)
        m["menu"] = menu?.map { listOf(it.valor, it.rotulo) }
        m["preguntaMenu"] = if (menu == null) null else (c.crudo["nombre"] as? String)
        return m
    }

    @Test
    fun accionesIgualQueJsEnMonterrey() = enZona("${zM}") {
        for (c in casos()) assertNull(c.clave, EspejoArbol.primeraDiferencia(c.monterrey, todo(c)))
    }

    @Test
    fun accionesIgualQueJsEnUtc() = enZona("${zU}") {
        for (c in casos()) assertNull(c.clave, EspejoArbol.primeraDiferencia(c.utc, todo(c)))
    }

    @Test
    fun laPreguntaDelMenuEsLaDeEliminarCliente() {
        assertEquals("¿Eliminar a \\"Ana López\\"? No se puede deshacer.", FichaAcciones.preguntaEliminarMenu("Ana López"))
    }

    // ── Los pendientes de la ficha ──────────────────────────────────

    private val compromisos: Map<String, Any?> = ${nodo(d.compromisos)}

    @Test
    fun pendientesIgualQueJsEnMonterrey() = enZona("${zM}") {
${['-J01', '-J02', '-J03'].map(k => `        assertNull(${esc(k)}, EspejoArbol.primeraDiferencia(${valor(M.pendientes[k], '        ')}, FichaPendientes.armar(compromisos, ${esc(k)})))`).join('\n')}
    }

    @Test
    fun pendientesIgualQueJsEnUtc() = enZona("${zU}") {
${['-J01', '-J02', '-J03'].map(k => `        assertNull(${esc(k)}, EspejoArbol.primeraDiferencia(${valor(U.pendientes[k], '        ')}, FichaPendientes.armar(compromisos, ${esc(k)})))`).join('\n')}
    }

    @Test
    fun pendientesSinNodoOVacio() {
        assertEquals(0, FichaPendientes.armar(null, "-J01").size)
        assertEquals(0, FichaPendientes.armar("texto", "-J01").size)
        assertEquals(0, FichaPendientes.armar(mapOf<String, Any?>(), "-J01").size)
    }

    @Test
    fun lasHorasSeOrdenanComoLaIcu() {
        val pares = listOf(${HORAS_LOCALE.map(([a, b]) => `${esc(a)} to ${esc(b)}`).join(', ')})
        val esperado = listOf(${M.locale.join(', ')})
        for (i in pares.indices) assertEquals(pares[i].toString(), esperado[i], FichaPendientes.compararComoLocale(pares[i].first, pares[i].second))
    }

    @Test
    fun codificarEsEncodeUriComponent() {
        val textos = listOf(${TEXTOS_CODIFICAR.map(escSuelto).join(', ')})
        val esperado = listOf<String?>(${M.codificar.map(x => (x === null ? 'null' : esc(x))).join(', ')})
        for (i in textos.indices) assertEquals(textos[i], esperado[i], FichaAcciones.codificarComponente(textos[i]))
    }

    // ── La memoria de las fotos (window._fotoFicha) ────────────────

    /**
     * El guion: pedir, llega (con el valor del nodo), falla, avanzar (ms),
     * olvidar. Se reproduce la lógica de FichaCompleta.leerFotos con un
     * reloj a mano: memoria primero; si no, una lectura con reloj de
     * ESPERA_MS; lo que llega tarde se tira.
     */
    @Test
    fun laMemoriaDeLasFotosEsLaDeJs() {
        val ops: List<List<Any?>> = listOf(
${memoriaOps}
        )
        val mem = FichaFotosMemoria()
        var reloj = ${AHORAS[0]}L
        class Lectura(val i: Int, val hasta: Long) { var hecho = false }
        val lecturas = HashMap<String, ArrayList<Lectura>>()
        val todas = ArrayList<Lectura>()
        val res = ArrayList<List<String>?>()
        fun vencer(hasta: Long) {
            for (x in todas) if (!x.hecho && x.hasta <= hasta) { x.hecho = true; res[x.i] = listOf(FichaFotosMemoria.AGOTADO, "", "") }
        }
        for (op in ops) {
            val que = op[0] as String
            if (que == "avanzar") {
                reloj += op[1] as Long
                vencer(reloj)
            } else if (que == "olvidar") {
                mem.olvidar(op[1] as String)
            } else if (que == "pedir") {
                val c = op[1] as String
                val hit = mem.buscar(c, reloj)
                if (hit != null) {
                    res.add(listOf(FichaFotosMemoria.MEMORIA, FichaFotosMemoria.foto(hit.valor, "persona"), FichaFotosMemoria.foto(hit.valor, "domicilio")))
                } else {
                    res.add(null)
                    val l = Lectura(res.size - 1, reloj + FichaFotosMemoria.ESPERA_MS)
                    todas.add(l)
                    lecturas.getOrPut(c) { ArrayList() }.add(l)
                }
            } else {
                // llega / falla: contesta la lectura más vieja de ese cliente
                val l = lecturas[op[1] as String]
                val x = if (l == null || l.isEmpty()) null else l.removeAt(0)
                if (x != null && !x.hecho) {
                    x.hecho = true
                    if (que == "falla") {
                        res[x.i] = listOf(FichaFotosMemoria.ERROR, "", "")
                    } else {
                        mem.guardar(op[1] as String, op[2], reloj)
                        res[x.i] = listOf(FichaFotosMemoria.RED, FichaFotosMemoria.foto(op[2], "persona"), FichaFotosMemoria.foto(op[2], "domicilio"))
                    }
                }
            }
        }
        vencer(reloj + FichaFotosMemoria.ESPERA_MS + 1)
        val esperado = ${valor(M.memoria.res.map(r => (r ? [r.origen, r.persona, r.domicilio] : null)), '        ')}
        assertNull(EspejoArbol.primeraDiferencia(esperado, res))
        assertEquals(${valor(M.memoria.claves, '        ')}, mem.claves())
    }

    // ── Cuándo Kotlin pone fotos y pendientes (FichaCompletaReglas) ─

    @Test
    fun laCompuerta() {
        assertTrue(FichaCompletaReglas.compuerta(false, true, 3, 0, 0, "x")!!.contains("interruptor"))
        assertTrue(FichaCompletaReglas.compuerta(true, true, 0, 0, 0, "x")!!.contains("aún no confirma"))
        assertTrue(FichaCompletaReglas.compuerta(true, true, 5, 1, 0, "x")!!.contains("diferencia"))
        assertTrue(FichaCompletaReglas.compuerta(true, true, 5, 0, 1, "x")!!.contains("error"))
        assertNull(FichaCompletaReglas.compuerta(true, true, 1, 0, 0, "x"))
    }

    @Test
    fun loQueSeHaceCuandoLlegaJs() {
        fun d(pend: Boolean, fotos: Boolean, pendIg: Boolean, oK: String?, pK: String, oJ: String, pJ: String) =
            FichaCompletaReglas.decidir(pend, fotos, pendIg, oK, pK, "", oJ, pJ, "")
        val completar = FichaCompletaReglas.Decision.COMPLETAR_JS
        val esperar = FichaCompletaReglas.Decision.ESPERAR_FOTOS
        val soloEspejo = FichaCompletaReglas.Decision.SOLO_ESPEJO
        assertEquals(completar, d(false, true, true, "red", "a", "red", "a"))
        assertEquals(completar, d(true, false, true, "red", "a", "red", "a"))
        assertEquals(completar, d(true, true, false, "red", "a", "red", "a"))
        assertEquals(esperar, d(true, true, true, null, "", "red", "a"))
        assertEquals(soloEspejo, d(true, true, true, "memoria", "a", "red", "a"))
        assertEquals(completar, d(true, true, true, "red", "a", "red", "b"))
        assertEquals(completar, d(true, true, true, "se agotó", "", "red", "a"))
        assertEquals(soloEspejo, d(true, true, true, "se agotó", "", "sin fotos", ""))
        assertEquals(soloEspejo, d(true, true, true, "red", "a", "se agotó", ""))
        assertEquals(soloEspejo, d(true, true, true, "sin fotos", "", "sin fotos", ""))
    }

    @Test
    fun laHuellaDeUnaFoto() {
        assertEquals("", FichaFotosMemoria.huella(""))
        assertEquals(FichaFotosMemoria.huella("data:abc"), FichaFotosMemoria.huella("data:abc"))
        assertTrue(FichaFotosMemoria.huella("data:abc") != FichaFotosMemoria.huella("data:abd"))
    }

${casos}
}
`;
}
