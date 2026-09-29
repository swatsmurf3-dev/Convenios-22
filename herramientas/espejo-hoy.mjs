#!/usr/bin/env node
/**
 * espejo-hoy.mjs — el contrato de Hoy, sin compilar (v412)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * HoyContrato.kt arma del lado nativo el mismo árbol que
 * `_hoyContratoNativo()` le manda a Hoy. Kotlin no se puede ejecutar
 * aquí, así que este archivo:
 *
 *   1. TRANSCRIBE HoyContrato.kt y EspejoArbol.kt a JS, línea por línea
 *      (funciones k_*), junto con la conversión que hace
 *      FirebaseNativeBridge de un nodo de Firebase a HoyContrato.Cliente.
 *   2. EJECUTA el `_hoyContratoNativo()` REAL de www/index.html —
 *      recortado del archivo, no copiado— en un `vm` con el reloj fijo.
 *   3. Los compara con el comparador transcrito sobre miles de carteras
 *      al azar, y además pieza por pieza: fmt contra la ICU,
 *      compararEs contra localeCompare, iniciales y apellido contra las
 *      funciones reales.
 *
 * Si esto pasa, HoyContratoTest va a pasar en el CI y el espejo del
 * teléfono solo debería encontrar diferencias de DATOS (lo que ve cada
 * SDK), no de lógica.
 *
 * LO QUE NO VE
 * ------------
 * Lo mismo que espejo-cartera: el Kotlin en sí (tipos, imports, API).
 * Y el orden real en que Firebase Android entrega los hijos frente al
 * que ve el SDK Web: eso solo lo dice el espejo del teléfono.
 *
 * Casos que se dejan FUERA a propósito, porque la diferencia no es de
 * este port sino de Cartera.kt y ya está anotada ahí o en CAMBIOS-v412:
 * numeroPagos ausente en un convenio, fechaInicio sin ceros
 * ("2026-3-5"), números guardados como texto y liquidadoManual que no
 * sea booleano.
 *
 * Uso:  node herramientas/espejo-hoy.mjs            (5,000 carteras)
 *       node herramientas/espejo-hoy.mjs --junit    (imprime el caso fijo de HoyContratoTest)
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(RAIZ, 'www', 'index.html'), 'utf8');
const KT = readFileSync(join(RAIZ, 'native-plugins', 'nucleo', 'java', 'mx', 'controla', 'convau', 'HoyContrato.kt'), 'utf8');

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
const ESP = new Set(['\u0009', '\u000A', '\u000B', '\u000C', '\u000D', '\u0020', '\u00A0', '\u1680', '\u2028', '\u2029', '\u202F', '\u205F', '\u3000', '\uFEFF']);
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
  // Descomponer la representación más corta en dígitos y exponente.
  let [mant, exp] = abs.toExponential().split('e');
  let digitos = mant.replace('.', ''); let e = parseInt(exp, 10);
  // valor = 0.digitos * 10^(e+1)
  let entero, frac;
  const punto = e + 1;
  if (punto <= 0) { entero = '0'; frac = '0'.repeat(-punto) + digitos; }
  else if (punto >= digitos.length) { entero = digitos + '0'.repeat(punto - digitos.length); frac = ''; }
  else { entero = digitos.slice(0, punto); frac = digitos.slice(punto); }
  // redondeo HALF_UP a 3 decimales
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
function k_armar(clientes, ahora) {
  const d = new REAL_DATE(ahora);
  const dow = d.getDay();
  const fechaHoy = k_fechaDelHistorial(ahora);
  const estados = new Map();
  const estado = c => { if (!estados.has(c.base.clave)) estados.set(c.base.clave, k_estado(c.base, ahora)); return estados.get(c.base.clave); };
  const dia = c => (Object.prototype.hasOwnProperty.call(DIAS_SEMANA, c.base.diaPago) ? DIAS_SEMANA[c.base.diaPago] : null);
  const cobradoHoy = c => c.pagos.some(p => p.fecha === fechaHoy);
  const clientesHoy = clientes.filter(c => estado(c) !== 'liquidado' && dia(c) === dow);
  const pendientes = clientesHoy.filter(c => !cobradoHoy(c) && estado(c) !== 'ruta');
  const cobrados = clientesHoy.filter(c => cobradoHoy(c) && estado(c) !== 'ruta');
  const rutas = clientesHoy.filter(c => estado(c) === 'ruta');
  const vencidos = clientes.filter(c => estado(c) === 'vencido' && dia(c) !== dow);
  const porVisitar = pendientes.length + rutas.length + vencidos.length;
  let recaudado = 0;
  for (const c of cobrados) for (const p of c.pagos) if (p.fecha === fechaHoy) { const m = p.monto; if (m != null && !isNaN(m)) recaudado += m; }
  const meta = porVisitar + cobrados.length;
  const pct = meta > 0 ? Math.floor(cobrados.length / meta * 100 + 0.5) : 0;   // Math.round de Java
  const cabecera = { diaNombre: K_DIAS_ES[dow], fechaCompleta: d.getDate() + ' de ' + K_MESES_ES[d.getMonth()] + ' de ' + d.getFullYear(),
    cobrados: cobrados.length, pendientes: porVisitar, vencidos: vencidos.length, recaudadoTxt: k_fmt(recaudado), pct, aviso: '' };
  let vacio = null;
  if (!clientesHoy.length && !vencidos.length && !rutas.length)
    vacio = { icono: '\uD83D\uDE34', titulo: 'Nada programado para hoy', detalle: 'No hay cobros para ' + K_DIAS_ES[dow] + '.' };
  const secciones = [];
  if (pendientes.length) secciones.push({ tipo: 'pendiente', titulo: 'Por cobrar hoy', conteo: String(pendientes.length),
    zonas: k_zonas(pendientes, (c, i) => k_boleto(c, { numero: i, estado: 'pendiente', puedeCobrar: true }, ahora)) });
  if (cobrados.length) secciones.push({ tipo: 'cobrado', titulo: 'Ya cobrados', conteo: String(cobrados.length),
    zonas: k_zonas(cobrados, (c) => { const h = c.pagos.find(p => p.fecha === fechaHoy);
      return k_boleto(c, { estado: 'cobrado', estadoTexto: 'Cobrado', monto: (h ? h.monto : null) ?? c.cuotaSemanal, puedeCobrar: false }, ahora); }) });
  if (rutas.length) secciones.push({ tipo: 'ruta', titulo: 'Rutas de hoy', conteo: String(rutas.length),
    zonas: k_zonas(rutas, (c, i) => k_boleto(c, { numero: i, estado: 'ruta', estadoTexto: 'Ruta', sinMonto: true, puedeCobrar: false }, ahora)) });
  let textoMas = '';
  if (vencidos.length) {
    secciones.push({ tipo: 'vencido', titulo: 'Vencidos sin cobrar', conteo: String(vencidos.length),
      zonas: k_zonas(vencidos.slice(0, 5), (c, i) => { const atras = k_atraso(c.base, ahora) ?? 0;
        return k_boleto(c, { numero: i, estado: 'vencido', estadoTexto: 'Vencido', metaExtra: `${atras} cuota` + (atras > 1 ? 's' : '') + ' atrás', puedeCobrar: false }, ahora); }) });
    if (vencidos.length > 5) textoMas = `Ver los ${vencidos.length - 5} vencidos restantes en Cartera`;
  }
  return { cabecera, secciones, vacio, textoMas };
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
    base: { tipo: txt('tipo'), numeroPagos: num('numeroPagos'), pagosRealizados: num('pagosRealizados'),
      fechaInicio: txt('fechaInicio'), diaPago: txt('diaPago'), liquidadoManual: v.liquidadoManual === true, clave },
    nombre: v.nombre ?? null, numCliente: v.numCliente ?? null, domicilio: v.domicilio ?? null,
    telefono: v.telefono ?? null, zona: v.zona ?? null, cuotaSemanal: k_numeroONulo(v.cuotaSemanal),
    pagos: hist.filter(h => h != null).map(h => ({
      fecha: (typeof h === 'object' && typeof h.fecha === 'string') ? h.fecha : null,
      monto: typeof h === 'object' ? k_numeroONulo(h.monto) : null })),
  };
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
  recortar('function _calNormalizar(d)'), recortar('function _hoyIniciales(nombre)'), recortar('function _hoyApellido(nombre)'),
  recortar('function _hoyBoletoAJson(c, opts)'), recortar('function _hoyZonasAJson(arr, hacerBoleto)'),
  recortar('function _hoyContratoNativo()'),
].join('\n');

const REAL_DATE = Date;
function contextoJs(ahora, db) {
  class FakeDate extends REAL_DATE {
    constructor(...a) { if (a.length === 0) super(ahora); else super(...a); }
    static now() { return ahora; }
  }
  const ctx = vm.createContext({ Date: FakeDate, Number, Object, Array, Math, String, JSON, isFinite, isNaN });
  vm.runInContext(`
    var DB = __db; let calSelectedDate = null; let hoyBusqueda = '';
    function _franja14Dias(){ return []; }
    function _rutaListaAJson(){ return []; }
    ${CODIGO}
    globalThis.__contrato = _hoyContratoNativo;
    globalThis.__fmt = fmt; globalThis.__ini = _hoyIniciales; globalThis.__ape = _hoyApellido;
  `.replace('__db', JSON.stringify(db)), ctx);
  return ctx;
}
/** Lo que hace EspejoHoy con lo que llega del puente. */
function arbolDeJs(r) {
  return { cabecera: JSON.parse(r.cabeceraJson), secciones: JSON.parse(r.seccionesJson),
    vacio: r.vacioJson ? JSON.parse(r.vacioJson) : null, textoMas: r.textoMas };
}

// ════════════════════════════════════════════════════════════════════
// DATOS AL AZAR — con la forma y las trampas de la cartera real
// ════════════════════════════════════════════════════════════════════
let semilla = 20260928;
const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; };
const uno = arr => arr[Math.floor(azar() * arr.length)];
const NOMBRES = ['Kenia Judith Ruvalcaba Hernández', 'YANEZ ESPINOZA JORGE ALBERTO', 'ZUÑIGA LOPEZ MARIA', 'Ana', '  Luis  Pérez ',
  'josé  ángel\u00A0garcía', 'ÑANDÚ RAMOS', 'María\u2003de la Luz', '', 'Él Único', 'o\'connor ruiz', 'ÉRIKA ürsula'];
const ZONAS = ['Centro', 'centro', 'Álamos', 'Alamos', 'Ampliación Unidad Nacional', 'Obrera', 'Ñandú', 'Nogal', 'Zona 2', 'Zona 10',
  '2 de Abril', 'Lomas Norte', 'Lomas', '', null, undefined, 'Col. Obrera', 'Élite', 'eje', 'Mi Ranchito'];
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo', 'Miercoles', '', undefined];
const iso = ms => { const d = new REAL_DATE(ms); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); };
const dmy = ms => { const d = new REAL_DATE(ms); return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear(); };

function cliente(ahora) {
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
  else if (nc < 0.8) c.numCliente = Math.floor(azar() * 1e7);
  const tel = azar();
  if (tel < 0.6) c.telefono = '834' + Math.floor(1000000 + azar() * 9000000);
  else if (tel < 0.75) c.telefono = 8340000000 + Math.floor(azar() * 1e6);
  if (azar() < 0.8) c.domicilio = uno(['C. 5 DE MAYO "B" 214', 'Privada Álamos 3', 'CALLE 16 Y 17 HIDALGO', '']);
  for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k];
  return c;
}
function cartera(ahora, n) {
  const db = {};
  const claves = Array.from({ length: n }, (_, i) => '-N' + (1000000 + Math.floor(azar() * 8999999)).toString(36) + i.toString(36));
  claves.sort();
  for (const k of claves) db[k] = cliente(ahora);
  return db;
}

// ════════════════════════════════════════════════════════════════════
// LAS COMPROBACIONES
// ════════════════════════════════════════════════════════════════════
const hechos = [], fallos = [];
const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push((ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '\n      ' + detalle : ''));

const AHORAS = [
  new REAL_DATE(2026, 8, 28, 12, 0, 0).getTime(),   // lunes, mediodía
  new REAL_DATE(2026, 8, 28, 23, 58, 0).getTime(),  // casi medianoche: la ventana que ya mordió a Cartera
  new REAL_DATE(2026, 9, 3, 7, 30, 0).getTime(),    // sábado temprano
  new REAL_DATE(2026, 11, 31, 18, 0, 0).getTime(),  // cambio de año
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

if (process.argv.includes('--junit')) {
  // Se imprime lo que devuelve el JS de PRODUCCIÓN para el caso fijo:
  // el esperado de HoyContratoTest no lo escribe nadie a mano.
  const { ahora, db } = casoJunit();
  const contrato = arbolDeJs(contextoJs(ahora, db).__contrato());
  const nat = k_armar(Object.entries(db).map(([k, v]) => k_aCliente(k, v)), ahora);
  const dif = k_primeraDiferencia(contrato, nat);
  const extra = {
    fmt: [0, 4, 304, 999, 1000, 1250, 12500, 1234567, 304.5, 304.123456, 1250.9999, 99.995, 1.0005, -1250]
      .map(n => [n, contextoJs(ahora, {}).__fmt(n)]),
    zonas: ['Centro', 'centro', 'Álamos', 'Alamos', 'Ampliación Unidad Nacional', 'Obrera', 'Zona 2', 'Zona 10', '2 de Abril', 'Lomas Norte', 'Lomas', 'Élite', 'eje']
      .sort((a, b) => a.localeCompare(b, 'es')),
    nombres: ['Kenia Judith Ruvalcaba Hernández', 'YANEZ ESPINOZA JORGE ALBERTO', '  Luis  Pérez ', 'josé  ángel\u00A0garcía', 'María\u2003de la Luz', '', 'Ana']
      .map(n => { const c = contextoJs(ahora, {}); return [n, c.__ini(n), c.__ape(n)]; }),
  };
  console.log(JSON.stringify({ ahora, db, contrato, diferenciaDelPort: dif, extra }));
  process.exit(0);
}

// 1 · fmt contra la ICU real
{
  const ctx = contextoJs(AHORAS[0], {});
  const casos = [0, 4, 304, 999, 1000, 1250, 12500, 1234567, 304.5, 304.123456, 0.0005, 1250.9999, 2.5e6, 99.995, 1.0005, 0.1 + 0.2, 1e21, -1250, null, undefined, NaN];
  for (let i = 0; i < 20000; i++) casos.push(Math.round(azar() * 1e7) / (uno([1, 10, 100, 1000, 10000])));
  const malos = casos.filter(n => ctx.__fmt(n) !== k_fmt(n));
  comprueba(`fmt: ${casos.length} montos iguales a la ICU (es-MX)`, malos.length === 0,
    malos.slice(0, 5).map(n => `${n}: JS ${ctx.__fmt(n)} · k ${k_fmt(n)}`).join(' | '));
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
  const ctx = contextoJs(AHORAS[0], {});
  const nombres = [...NOMBRES, null, undefined, 'x', ' \uFEFFAna\u3000Bel ', 'ß straße', 'éa'];
  const malos = nombres.filter(n => ctx.__ini(n) !== k_iniciales(n) || ctx.__ape(n) !== k_apellido(n));
  comprueba('iniciales y apellido: iguales en nombres raros (NBSP, U+3000, BOM, ß)', malos.length === 0, JSON.stringify(malos));
}
// 4 · el contrato completo, miles de carteras
{
  let n = 0, malos = 0, primera = '', vacios = 0, conMas = 0, zonasVistas = 0;
  for (let i = 0; i < 5000; i++) {
    const ahora = AHORAS[i % AHORAS.length] + Math.floor(azar() * 3) * 7 * MS_DIA;
    const tam = uno([0, 1, 3, 12, 40, 120]);
    const db = cartera(ahora, tam);
    const js = arbolDeJs(contextoJs(ahora, db).__contrato());
    const lista = Object.entries(db).map(([k, v]) => k_aCliente(k, v));
    const nat = k_armar(lista, ahora);
    const d = k_primeraDiferencia(js, nat);
    n++;
    if (js.vacio) vacios++;
    if (js.textoMas) conMas++;
    for (const s of js.secciones) zonasVistas += s.zonas.length;
    if (d) { malos++; if (!primera) primera = d; }
  }
  comprueba(`contrato completo: ${n} carteras al azar, idénticas`, malos === 0, primera);
  comprueba(`…y la prueba ejerce los caminos raros (vacío ${vacios}, «ver más» ${conMas}, ${zonasVistas} zonas)`,
    vacios > 50 && conMas > 50 && zonasVistas > 1000);
}
// 4b · el .5 exacto: 1 cobrado de 8 es 12.5 %, y JS lo sube a 13.
// Con carteras al azar casi nunca cae justo en .5, así que va fijo. Es
// la trampa de kotlin.math.round, que redondea al par (12).
{
  const ahora = AHORAS[0];
  const db = {};
  for (let i = 0; i < 8; i++) db['-N0' + i] = { nombre: 'Cliente ' + i, diaPago: 'Lunes', tipo: 'convenio', zona: 'Centro',
    numeroPagos: 30, pagosRealizados: 20, cuotaSemanal: 300, fechaInicio: iso(ahora - 10 * MS_SEMANA),
    historialPagos: i === 0 ? [{ fecha: dmy(ahora), monto: 300 }] : [] };
  const js = arbolDeJs(contextoJs(ahora, db).__contrato());
  const nat = k_armar(Object.entries(db).map(([k, v]) => k_aCliente(k, v)), ahora);
  comprueba('1 cobrado de 8: JS dice 13 % y el port también (redondeo hacia arriba)',
    js.cabecera.pct === 13 && nat.cabecera.pct === 13, 'JS ' + js.cabecera.pct + ' · port ' + nat.cabecera.pct);
}

// 4c · el caso fijo de HoyContratoTest, idéntico
{
  const { ahora, db } = casoJunit();
  const js = arbolDeJs(contextoJs(ahora, db).__contrato());
  const nat = k_armar(Object.entries(db).map(([k, v]) => k_aCliente(k, v)), ahora);
  const d = k_primeraDiferencia(js, nat);
  const secc = js.secciones.map(x => x.tipo).join(',');
  comprueba('caso fijo de HoyContratoTest: idéntico, con las cuatro secciones y «ver más»',
    d === null && secc === 'pendiente,cobrado,ruta,vencido' && !!js.textoMas, d || secc);
}

// 5 · el comparador sí ve una diferencia plantada
{
  const ahora = AHORAS[0];
  const db = cartera(ahora, 40);
  const js = arbolDeJs(contextoJs(ahora, db).__contrato());
  const nat = k_armar(Object.entries(db).map(([k, v]) => k_aCliente(k, v)), ahora);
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
  const codigo = recortar('function _ajFbEspejoHoyTexto()') + '\n' + recortar('function _ajFbHoyDirectoTexto()');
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
}

// 6b · la compuerta, transcrita de EspejoHoy.kt, contra la secuencia real
//      de un día: arranque, repintados, un cobro, otro día, una diferencia.
{
  const e = { ACTIVO: true, identicas: 0, difieren: 0, ultimoComparable: false, ultimoIdentico: false };
  const k_compuerta = () => !e.ACTIVO ? 'apagado' : e.difieren > 0 ? 'diferencia' : e.identicas === 0 ? 'sin confirmar'
    : !e.ultimoComparable ? 'otro día' : !e.ultimoIdentico ? 'por confirmar' : null;
  const llega = (comparable) => { e.ultimoComparable = comparable; };
  const igual = () => { e.ultimoIdentico = true; e.identicas++; };
  const primeraDif = () => { e.ultimoIdentico = false; };
  const confirmada = () => { e.ultimoIdentico = false; e.difieren++; };
  const pasos = [];
  pasos.push(['al arrancar, cerrada', k_compuerta() === 'sin confirmar']);
  llega(true); igual();
  pasos.push(['primer repintado idéntico: se abre', k_compuerta() === null]);
  llega(false);
  pasos.push(['el gestor mira el martes: se cierra', k_compuerta() === 'otro día']);
  llega(true); igual();
  pasos.push(['vuelve a hoy e iguala: se abre', k_compuerta() === null]);
  llega(true); primeraDif();
  pasos.push(['tras un cobro, diferencia sin confirmar: cerrada', k_compuerta() === 'por confirmar']);
  igual();
  pasos.push(['a los 3 s se igualó (pasajera): abierta', k_compuerta() === null]);
  llega(true); primeraDif(); confirmada();
  pasos.push(['una diferencia confirmada: cerrada', k_compuerta() === 'diferencia']);
  llega(true); igual();
  pasos.push(['…y sigue cerrada aunque después iguale (hasta reiniciar)', k_compuerta() === 'diferencia']);
  const malos = pasos.filter(p => !p[1]).map(p => p[0]);
  comprueba('compuerta: ' + pasos.length + ' pasos de un día, cada uno como debe', malos.length === 0, malos.join(' | '));
  // Y la transcripción corresponde al Kotlin: mismo orden de condiciones.
  const kt = readFileSync(join(RAIZ, 'native-plugins', 'hoy', 'java', 'mx', 'controla', 'convau', 'EspejoHoy.kt'), 'utf8');
  const orden = ['!ACTIVO ->', 'difieren > 0 ->', 'identicas == 0 ->', '!ultimoComparable ->', '!ultimoIdentico ->', 'else -> null'].map(x => kt.indexOf(x));
  comprueba('compuerta: las condiciones del Kotlin están en ese mismo orden',
    orden.every((x, i) => x > 0 && (i === 0 || x > orden[i - 1])), JSON.stringify(orden));
}

// 7 · las piezas del teléfono están conectadas (lectura del Kotlin)
{
  const leer = r => readFileSync(join(RAIZ, 'native-plugins', r), 'utf8');
  const plugin = leer('hoy/java/mx/controla/convau/HoySheetPlugin.kt');
  const puente = leer('firebase/java/mx/controla/convau/FirebaseNativeBridge.kt');
  const espejo = leer('hoy/java/mx/controla/convau/EspejoHoy.kt');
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
  const nav = leer('shell/java/mx/controla/convau/ShellNav.kt');
  const directo = leer('hoy/java/mx/controla/convau/HoyDirecto.kt');
  const menu = nav.slice(nav.indexOf('nav.setOnItemSelectedListener { item ->'));
  const iEmit = menu.indexOf('ShellPlugin.emitirNavegar(destino)');
  const iCierre = menu.indexOf('cerrarCuandoLlegueLaSiguiente(activity, tabPropia)');
  // v417: un atajo por pestaña (registrarAbrirSinEsperar); el menú llama el del destino.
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

console.log('');
console.log('  ── espejo del contrato de Hoy ──');
for (const h of hechos) console.log(h);
for (const f of fallos) console.log(f);
console.log('');
console.log('════ comprobaciones: ' + (hechos.length + fallos.length) + ' · PROBLEMAS: ' + fallos.length + ' ════');
console.log('');
process.exit(fallos.length ? 1 : 0);
