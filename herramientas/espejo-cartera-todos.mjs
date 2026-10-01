#!/usr/bin/env node
/**
 * espejo-cartera-todos.mjs — «Todos los clientes» de la A a la Z, sin compilar (v428)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * CarteraTodos.kt decide el orden A–Z de toda la cartera, qué dice cada
 * renglón y los textos de arriba (título, conteo) y de la lista vacía.
 * Kotlin no se puede ejecutar aquí, así que este archivo:
 *
 *   1. TRANSCRIBE CarteraTodos.kt (y lo que usa de HoyContrato.kt y
 *      FichaContrato.kt) a JS, línea por línea: funciones k_*. La tabla
 *      de colación se LEE de HoyContrato.kt, no se copia (igual que
 *      espejo-hoy y espejo-cartera-contrato).
 *   2. Escribe una REFERENCIA independiente (ref_*) con lo que dice la
 *      regla y no con lo que hace el Kotlin: localeCompare(b, 'es') de la
 *      ICU de Node —la del WebView—, String(), trim() y split(/\s+/) de
 *      JS, y los mismos desempates.
 *   3. Las compara en miles de listas al azar con las trampas de la
 *      cartera real: nombres en dos órdenes, acentos, Ñ/ñ (Nunez, Nuñez,
 *      Ñeli), mayúsculas y minúsculas, espacios al inicio, al final,
 *      dobles y NBSP, nombre vacío, null, número y booleano, el mismo
 *      nombre en zonas distintas y en la misma, clienteId repetidos,
 *      «Sin zona» y zona en blanco, numCliente vacío, número o de 20
 *      dígitos, nombres y zonas de 26 caracteres, y carteras de 607
 *      clientes en 25 zonas.
 *   4. Los textos (título, entrada, conteo, lista vacía) en las 12
 *      combinaciones de filtro, con y sin búsqueda, con 0, 1 y 607
 *      clientes y una búsqueda larga, contra la referencia y contra
 *      frases escritas a mano; ninguno sale vacío.
 *   5. Que el .kt tenga, letra por letra, las piezas que se transcribieron.
 *
 * PRUEBA NEGATIVA: se descompone a propósito la transcripción (el orden
 * de código en vez de compararEs, «Sin nombre» en su sitio de la S, sin
 * descartar los clienteId repetidos, «Sin zona» en su sitio de la S) y
 * cada vez las listas al azar TIENEN que encontrar la diferencia. Si
 * alguna no la encuentra, las trampas no se están ejercitando y un verde
 * no valdría nada: la herramienta falla.
 *
 * LO QUE NO VE
 * ------------
 * El Kotlin en sí (tipos, API): eso lo dice el compilador, y las JUnit
 * corren el Kotlin de verdad contra lo que esto genera. Un carácter
 * fuera de la tabla de HoyContrato (un emoji, otra escritura): ahí
 * compararEs va por código y la ICU no; las listas al azar solo usan lo
 * que la tabla cubre, como la cartera real.
 *
 * Uso:  node herramientas/espejo-cartera-todos.mjs
 *       node herramientas/espejo-cartera-todos.mjs --junit-kotlin   (CarteraTodosTest.kt completo)
 *
 * CarteraTodosTest.kt NO se escribe a mano: sale de --junit-kotlin, y
 * esta herramienta falla si el archivo del repo no es idéntico a lo que
 * genera.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ESTE = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(ESTE), '..');
const ARGS = process.argv.slice(2);
const RUTA_TEST = join(RAIZ, 'native-plugins', 'nucleo', 'test', 'mx', 'controla', 'convau', 'CarteraTodosTest.kt');

// ════════════════════════════════════════════════════════════════════
// LO QUE SE LEE DEL REPO
// ════════════════════════════════════════════════════════════════════
const leerKt = r => readFileSync(join(RAIZ, 'native-plugins', 'nucleo', 'java', 'mx', 'controla', 'convau', r), 'utf8');
const KT = leerKt('CarteraTodos.kt');
const KT_HOY = leerKt('HoyContrato.kt');
const KT_CARTERA = leerKt('CarteraContrato.kt');

// La tabla de colación se lee de HoyContrato.kt, no se copia (igual que espejo-hoy).
const TABLA_ES = (() => {
  const i = KT_HOY.indexOf('private val TABLA_ES');
  const j = KT_HOY.indexOf('\n    )\n', i);
  return [...KT_HOY.slice(i, j).matchAll(/listOf\(([^)]*)\)/g)].slice(1).map(m =>
    [...m[1].matchAll(/"((?:\\u[0-9A-Fa-f]{4}|[A-Za-z0-9])*)"/g)].map(s =>
      s[1].replace(/\\u([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))));
})();

// La clave de «Sin zona» es la de CarteraContrato.kt: se lee, no se copia.
const SIN_ZONA_CLAVE = (KT_CARTERA.match(/const val SIN_ZONA = "([^"]*)"/) || [])[1];
if (!SIN_ZONA_CLAVE) throw new Error('no se encontró CarteraContrato.SIN_ZONA');

// ════════════════════════════════════════════════════════════════════
// LADO KOTLIN — transcripción
// ════════════════════════════════════════════════════════════════════
// MUT: las descomposturas a propósito de la prueba negativa. En la
// corrida normal están todas en false y la transcripción es la del .kt.
const MUT = { ordenCodigo: false, sinNombreEnSuSitio: false, conRepetidos: false, sinZonaEnSuSitio: false };

// ── HoyContrato.kt (lo que se reutiliza) ────────────────────────────
const ESP = new Set(['\u0009', '\u000A', '\u000B', '\u000C', '\u000D', ' ', ' ', ' ', ' ', ' ', ' ', ' ', '　', '﻿']);
const k_esEspacioJs = c => ESP.has(c) || (c >= ' ' && c <= ' ');
function k_palabras(s) {
  const out = []; let sb = '';
  for (const c of s.split('')) {
    if (k_esEspacioJs(c)) { if (sb) { out.push(sb); sb = ''; } } else sb += c;
  }
  if (sb) out.push(sb);
  return out;
}
const PESOS = new Map();
TABLA_ES.forEach((grupo, p) => grupo.forEach((variante, s) => variante.split('').forEach((c, t) => PESOS.set(c, [p, s, t]))));
function k_peso(c, nivel) { const w = PESOS.get(c); if (!w) return nivel === 0 ? 1000000 + c.charCodeAt(0) : 0; return w[nivel]; }
/** HoyContrato.compararEs. MUT.ordenCodigo = el orden de código (String.compareTo), el que daría un sortBy ingenuo. */
function k_compararEs(a, b) {
  if (MUT.ordenCodigo) return a < b ? -1 : a > b ? 1 : 0;
  for (let nivel = 0; nivel <= 2; nivel++) {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) { const x = k_peso(a[i], nivel), y = k_peso(b[i], nivel); if (x !== y) return x < y ? -1 : 1; }
    if (a.length !== b.length) return a.length < b.length ? -1 : 1;
  }
  return 0;
}

// ── FichaContrato.texto: el String() de JS (numeroJs ya lo prueba espejo-ficha) ──
function k_textoJs(v) {
  if (v == null) return 'undefined';
  if (Array.isArray(v)) return v.map(x => x == null ? '' : k_textoJs(x)).join(',');
  if (typeof v === 'object') return '[object Object]';
  return String(v);
}

// ── CarteraTodos.kt ─────────────────────────────────────────────────
const K_SIN_NOMBRE = 'Sin nombre';
const K_SIN_ZONA_TEXTO = 'Sin zona';
const K_SEP = ' · ';
const K_BUSQUEDA_MAX = 30;
const K_QUITAR_FILTRO = ' El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.';
const k_texto = v => v == null ? '' : k_textoJs(v);
const k_limpio = s => k_palabras(s).join(' ');
function k_zonaVisible(zonaKey, zonaTitulo) {
  if (zonaKey === SIN_ZONA_CLAVE) return K_SIN_ZONA_TEXTO;
  const z = k_limpio(zonaTitulo);
  return z === '' ? K_SIN_ZONA_TEXTO : z;
}
/** CarteraTodos.comparar. MUT.sinNombreEnSuSitio / sinZonaEnSuSitio quitan el «al final». */
function k_comparar(a, b) {
  if (!MUT.sinNombreEnSuSitio) {
    const aSin = a.r.nombre === K_SIN_NOMBRE, bSin = b.r.nombre === K_SIN_NOMBRE;
    if (aSin !== bSin) return aSin ? 1 : -1;
  }
  const n = k_compararEs(a.r.nombre, b.r.nombre);
  if (n !== 0) return n;
  if (!MUT.sinZonaEnSuSitio) {
    const aSinZona = a.zona === K_SIN_ZONA_TEXTO, bSinZona = b.zona === K_SIN_ZONA_TEXTO;
    if (aSinZona !== bSinZona) return aSinZona ? 1 : -1;
  }
  const z = k_compararEs(a.zona, b.zona);
  if (z !== 0) return z;
  // String.compareTo: por unidad UTF-16, el mismo `<` de JS.
  return a.r.clienteId < b.r.clienteId ? -1 : a.r.clienteId > b.r.clienteId ? 1 : 0;
}
/** CarteraTodos.ordenar. MUT.conRepetidos deja pasar los clienteId repetidos. */
function k_ordenar(entradas) {
  const vistos = new Set();
  const filas = [];
  entradas.forEach((e, i) => {
    if (vistos.has(e.clienteId) && !MUT.conRepetidos) return;
    vistos.add(e.clienteId);
    const nombre = k_limpio(k_texto(e.nombre));
    const zona = k_zonaVisible(e.zonaKey, e.zonaTitulo);
    const numero = k_limpio(k_texto(e.numCliente));
    const meta = numero === '' ? zona : zona + K_SEP + numero;
    filas.push({ r: { indice: i, clienteId: e.clienteId, nombre: nombre === '' ? K_SIN_NOMBRE : nombre, meta }, zona });
  });
  return filas.slice().sort(k_comparar).map(f => f.r);
}
const k_cuantos = entradas => new Set(entradas.map(e => e.clienteId)).size;
const k_filtro = (etiquetaEstado, etiquetaTipo) => [etiquetaEstado, etiquetaTipo].filter(x => x !== '').join(K_SEP);
function k_titulo(etiquetaEstado, etiquetaTipo) {
  const f = k_filtro(etiquetaEstado, etiquetaTipo);
  return f === '' ? 'Todos los clientes' : 'Todos' + K_SEP + f;
}
const k_entrada = (etiquetaEstado, etiquetaTipo) => k_titulo(etiquetaEstado, etiquetaTipo) + K_SEP + 'A–Z';
const k_conteo = (n, total) => n === total ? `${total}` : `${n} de ${total}`;
function k_textoVacio(busqueda, etiquetaEstado, etiquetaTipo, total) {
  if (total === 0) return 'La cartera no tiene clientes (llegaron 0).';
  const limpia = k_limpio(busqueda);
  const b = limpia.length > K_BUSQUEDA_MAX ? limpia.substring(0, K_BUSQUEDA_MAX) + '…' : limpia;
  const f = k_filtro(etiquetaEstado, etiquetaTipo);
  if (b !== '' && f === '') return `Nadie coincide con «${b}» ` + (total === 1 ? 'en el único cliente.' : `en los ${total} clientes.`);
  if (b !== '') return `Nadie coincide con «${b}» con el filtro ${f}.${K_QUITAR_FILTRO}`;
  if (f !== '') return `Ningún cliente con el filtro ${f}.${K_QUITAR_FILTRO}`;
  return 'La lista llegó vacía aunque la cartera tiene ' + (total === 1 ? '1 cliente.' : `${total} clientes.`);
}

// ════════════════════════════════════════════════════════════════════
// LA REFERENCIA — la regla, escrita aparte, con la ICU de Node
// ════════════════════════════════════════════════════════════════════
const refVisible = v => (v === null || v === undefined ? '' : String(v)).trim().split(/\s+/).filter(x => x !== '').join(' ');
/** Las filas con su zona visible (la usa el conteo de desempates). */
function ref_filas(entradas) {
  const primera = new Map();
  entradas.forEach((e, i) => { if (!primera.has(e.clienteId)) primera.set(e.clienteId, i); });
  const filas = [...primera.values()].map(i => {
    const e = entradas[i];
    const nombre = refVisible(e.nombre) || 'Sin nombre';
    const zona = e.zonaKey === SIN_ZONA_CLAVE ? 'Sin zona' : (refVisible(e.zonaTitulo) || 'Sin zona');
    const numero = refVisible(e.numCliente);
    return { indice: i, clienteId: e.clienteId, nombre, meta: numero ? `${zona} · ${numero}` : zona, zona };
  });
  const alFinal = (x, y, fin) => (x === fin ? 1 : 0) - (y === fin ? 1 : 0);
  return filas.sort((a, b) =>
    alFinal(a.nombre, b.nombre, 'Sin nombre') || a.nombre.localeCompare(b.nombre, 'es') ||
    alFinal(a.zona, b.zona, 'Sin zona') || a.zona.localeCompare(b.zona, 'es') ||
    (a.clienteId === b.clienteId ? 0 : a.clienteId < b.clienteId ? -1 : 1));
}
const ref_ordenar = entradas => ref_filas(entradas).map(({ indice, clienteId, nombre, meta }) => ({ indice, clienteId, nombre, meta }));
const ref_cuantos = entradas => [...new Set(entradas.map(e => e.clienteId))].length;
function ref_textos(busqueda, estado, tipo, total) {
  const filtro = [estado, tipo].filter(Boolean).join(' · ');
  const limpia = busqueda.trim().split(/\s+/).filter(Boolean).join(' ');
  const b = limpia.length > 30 ? limpia.slice(0, 30) + '…' : limpia;
  const comoSeQuita = ' El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.';
  let vacio;
  if (total === 0) vacio = 'La cartera no tiene clientes (llegaron 0).';
  else if (b && !filtro) vacio = `Nadie coincide con «${b}» ${total === 1 ? 'en el único cliente' : `en los ${total} clientes`}.`;
  else if (b) vacio = `Nadie coincide con «${b}» con el filtro ${filtro}.` + comoSeQuita;
  else if (filtro) vacio = `Ningún cliente con el filtro ${filtro}.` + comoSeQuita;
  else vacio = `La lista llegó vacía aunque la cartera tiene ${total === 1 ? '1 cliente' : `${total} clientes`}.`;
  const titulo = filtro ? `Todos · ${filtro}` : 'Todos los clientes';
  return { titulo, entrada: `${titulo} · A–Z`, vacio };
}

// ════════════════════════════════════════════════════════════════════
// DATOS AL AZAR
// ════════════════════════════════════════════════════════════════════
/** (a·s + c) mod 2³¹ EXACTO: Math.imul da los 32 bits de abajo del producto.
 *  `s * 1103515245` en doble pasa de 2⁵³, pierde bits y cae en un ciclo
 *  corto (de 10,466 valores con la semilla de espejo-cartera-contrato). */
const pasoAzar = s => (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
function crearAzar(semilla) {
  let s = semilla;
  const azar = () => { s = pasoAzar(s); return s / 2147483648; };
  const uno = arr => arr[Math.floor(azar() * arr.length)];
  const entre = (a, b) => a + Math.floor(azar() * (b - a + 1));
  return { azar, uno, entre };
}
const PILA = ['María', 'José', 'Ángel', 'Ana', 'Aarón', 'Óscar', 'Oscar', 'Ñeli', 'Kenia', 'Judith', 'Íñigo', 'Úrsula', 'Éder', 'Rosa',
  'Luis', 'Juan', 'Ma. Guadalupe', 'Juan-Carlos', 'Jorge', 'Inés', 'Agustín', 'Pedro', 'Zoila'];
const APELLIDOS = ['Zúñiga', 'Zuniga', 'López', 'Lopez', 'Núñez', 'Nuñez', 'Nunez', 'Yáñez', 'Yanez', 'Espinoza', 'Ruvalcaba', 'Hernández',
  'Hernandez', 'Garza', 'García', 'Peña', 'Pena', 'Ibáñez', 'Muñoz', 'Muñiz', 'Chávez', 'Llamas', 'Lara', 'Güemes', 'Agüero', 'Treviño',
  'de la Cruz', 'Del Ángel', "O'Neil", 'Salazar', 'Solís', 'Sierra', 'Sánchez', 'Álvarez', 'Alvarez', 'Ortiz', 'Castillo', 'Zapata',
  'Vázquez', 'Uribe', 'Becerra', 'Wong', 'Xicoténcatl'];
// Lo que separa palabras en la cartera real: espacio, dos, NBSP del banco, tabulador, espacios anchos.
const SEPARADORES = [' ', ' ', ' ', ' ', ' ', '  ', ' ', '   ', '\t', '　', ' '];
const ORILLAS = ['', '', '', '', '', '', ' ', '  ', ' ', '\t', '  '];
const NOMBRE_26 = 'Kenia Judith Ruvalcaba Hdz';
const ZONA_26 = 'Fraccionamiento Las Palmas';
if (NOMBRE_26.length !== 26 || ZONA_26.length !== 26) throw new Error('los de 26 caracteres no miden 26');
const NOMBRES_RAROS = ['', '   ', ' ', '  \t', null, 12345, 0, true, false, 304.5, 'Sin nombre', 'sin nombre', 'SIN NOMBRE', NOMBRE_26];
// 24 colonias + «Sin zona» = las 25 zonas de la cartera grande.
const ZONAS_REALES = ['Centro', 'Tamatán', 'Álvaro Obregón', 'Altavista', 'Framboyanes', 'El Mirador', 'Mainero', 'Jaumave', 'Pedro Sosa',
  'Sierra Gorda', 'Las Flores', 'Infonavit', 'Adelitas', 'Echeverría', 'Liberal', 'Niños Héroes', 'Valle de Aguayo', 'Mariano Matamoros',
  'Ampliación Norte', ZONA_26, 'Zozaya', 'Teocaltiche', 'Benito Juárez', 'Unidad Modelo'];

function nombreAlAzar(A) {
  if (A.azar() < 0.14) return A.uno(NOMBRES_RAROS);
  const pila = A.uno(PILA), ap = [A.uno(APELLIDOS), A.uno(APELLIDOS)].slice(0, A.entre(1, 2));
  // Los dos órdenes de la cartera: nombre-apellido y APELLIDO-NOMBRE.
  let partes = A.azar() < 0.5 ? [pila, ...ap] : [...ap, pila];
  const caja = A.azar();
  if (caja < 0.35) partes = partes.map(p => p.toUpperCase());
  else if (caja < 0.45) partes = partes.map(p => p.toLowerCase());
  let s = partes[0];
  for (let i = 1; i < partes.length; i++) s += A.uno(SEPARADORES) + partes[i];
  return A.uno(ORILLAS) + s + A.uno(ORILLAS);
}
function zonaAlAzar(A) {
  const r = A.azar();
  if (r < 0.10) return { zonaKey: SIN_ZONA_CLAVE, zonaTitulo: 'Sin zona' };
  if (r < 0.13) return { zonaKey: SIN_ZONA_CLAVE, zonaTitulo: '' };
  if (r < 0.17) return A.uno([{ zonaKey: '   ', zonaTitulo: '   ' }, { zonaKey: 'x', zonaTitulo: ' ' }, { zonaKey: '', zonaTitulo: '' }]);
  if (r < 0.19) return A.uno([{ zonaKey: 'Sin zona', zonaTitulo: 'Sin zona' }, { zonaKey: 'sin zona', zonaTitulo: 'sin zona' }]);
  const z = A.uno(ZONAS_REALES);
  if (r < 0.24) return { zonaKey: z, zonaTitulo: A.uno(ORILLAS) + z + ' ' };   // mismo texto visible, otra clave de grupo
  if (r < 0.27) return { zonaKey: z.toLowerCase(), zonaTitulo: z.toLowerCase() };
  return { zonaKey: z, zonaTitulo: z };
}
const veinteDigitos = A => Array.from({ length: 20 }, () => A.entre(0, 9)).join('');
function numAlAzar(A) {
  const r = A.azar();
  if (r < 0.40) return veinteDigitos(A);
  if (r < 0.50) return '';
  if (r < 0.54) return '   ';
  if (r < 0.60) return null;
  if (r < 0.65) return 12345;
  if (r < 0.68) return 12345678901234567890;
  if (r < 0.70) return 0;
  if (r < 0.80) return '#01-01-08624-' + String(A.entre(0, 9999999)).padStart(7, '0');
  if (r < 0.85) return ' 0101 0862 4123 ';
  return veinteDigitos(A);
}
/**
 * Una lista al azar. `apretada`: pocos nombres y pocas zonas, para que
 * los desempates (zona, clienteId) se ejerciten de verdad.
 */
function listaAlAzar(A, n, apretada) {
  const nombres = apretada ? Array.from({ length: A.entre(1, 4) }, () => nombreAlAzar(A)) : null;
  const zonas = apretada ? Array.from({ length: A.entre(1, 3) }, () => zonaAlAzar(A)) : null;
  const out = [];
  for (let i = 0; i < n; i++) {
    let clienteId;
    if (out.length && A.azar() < 0.07) clienteId = A.uno(out).clienteId;     // repetido: el «eco» de un No contactable
    else clienteId = A.uno(['-N', '-N', '-N', '-n', '7', '12', 'A', 'a', 'Ñ']) + i.toString(36);
    const z = apretada ? A.uno(zonas) : zonaAlAzar(A);
    out.push({ clienteId, nombre: apretada ? A.uno(nombres) : nombreAlAzar(A), numCliente: numAlAzar(A), zonaKey: z.zonaKey, zonaTitulo: z.zonaTitulo });
  }
  return out;
}
/** 607 clientes en 25 zonas, como la cartera grande de verdad (con colonias de distinto tamaño). */
function carteraGrande(A) {
  const zonas = [...ZONAS_REALES.map(z => ({ zonaKey: z, zonaTitulo: z })), { zonaKey: SIN_ZONA_CLAVE, zonaTitulo: 'Sin zona' }];
  const out = [];
  for (let i = 0; i < 607; i++) {
    const z = zonas[Math.min(zonas.length - 1, Math.floor(Math.pow(A.azar(), 1.6) * zonas.length))];
    // Los nombres se repiten de verdad: uno de cada diez es un nombre que ya está (en otra zona o en la misma).
    const nombre = out.length && A.azar() < 0.1 ? A.uno(out).nombre : nombreAlAzar(A);
    out.push({ clienteId: '-N' + (100000 + i * 7919 % 99991).toString(36), nombre, numCliente: numAlAzar(A), zonaKey: z.zonaKey, zonaTitulo: z.zonaTitulo });
  }
  return out;
}

// ════════════════════════════════════════════════════════════════════
// LOS CASOS FIJOS (los de CarteraTodosTest)
// ════════════════════════════════════════════════════════════════════
const SZ = SIN_ZONA_CLAVE;
const FIJOS = [
  ['-K01', 'María Zúñiga López', '01010862412345678901', 'Centro', 'Centro'],
  ['-K02', 'ZÚÑIGA LÓPEZ MARÍA', '01010862412345678902', 'Tamatán', 'Tamatán'],
  ['-K03', 'NUÑEZ OSCAR', 12345, 'Álvaro Obregón', 'Álvaro Obregón'],
  ['-K04', 'Oscar Nunez', '', 'Centro', 'Centro'],
  ['-K05', 'Ñeli Garza', null, SZ, 'Sin zona'],
  ['-K06', 'YANEZ ESPINOZA JOSE', '#01-01-08624-0012345', 'Jaumave', 'Jaumave'],
  ['-K07', 'José Yáñez', 12345678901234567890, 'Jaumave', 'Jaumave'],
  ['-K08', 'Kenia Judith Ruvalcaba Hernández', ' 0101 0862 4123 ', ZONA_26, ZONA_26],
  ['-K09', '  ana   lópez ', '', 'Centro', 'Centro'],
  ['-K10', 'Ana López', '', 'Centro', 'Centro'],
  ['-K11', 'ANA LOPEZ', '', 'Centro', 'Centro'],
  ['-K12', 'Ana López', '', '   ', '   '],
  ['-K13', 'Ana López', '', SZ, 'Sin zona'],
  ['-K14', 'Ana López', '', 'Tamatán', 'Tamatán'],
  ['-K16', 'Ana López', '', 'Centro', ' Centro '],
  ['-K15', 'Ana López', '', 'Centro', 'Centro'],
  ['-K17', '', '1', 'Centro', 'Centro'],
  ['-K18', null, null, SZ, ''],
  ['-K19', '  ', '', 'Tamatán', 'Tamatán'],
  ['-K20', 12345, '', 'Centro', 'Centro'],
  ['-K21', true, '', 'Centro', 'Centro'],
  ['-K22', 'Salazar Treviño Rosa', '01010862400000000022', 'Sierra Gorda', 'Sierra Gorda'],
  ['-K23', 'Solís Peña Luis', '01010862400000000023', 'Zozaya', 'Zozaya'],
  ['-K24', 'Sin nombre', '', 'Mainero', 'Mainero'],
  ['-K02', 'Repetido Que No Entra', '', 'Centro', 'Centro'],
  ['-K25', 'Nunez Pedro', '', 'Mainero', 'Mainero'],
  ['-K26', 'Nuñez Pedro', '', 'Mainero', 'Mainero'],
  ['-K27', 'nuñez pedro', '', 'Mainero', 'Mainero'],
  ['-K28', 'Álvarez Íñigo', '', 'Liberal', 'Liberal'],
  ['-K29', 'Alvarez Inigo', '', 'Liberal', 'Liberal'],
  ['-K30', NOMBRE_26, '01010862400000000030', ZONA_26, ZONA_26],
  ['b-1', 'Rosa Peña', '', 'Mainero', 'Mainero'],
  ['B-1', 'Rosa Peña', '', 'Mainero', 'Mainero'],
  ['-K31', 'Zúñiga María', '', 'Sin zona', 'Sin zona'],
  ['-K32', 'sin nombre', '', 'Centro', 'Centro'],
].map(([clienteId, nombre, numCliente, zonaKey, zonaTitulo]) => ({ clienteId, nombre, numCliente, zonaKey, zonaTitulo }));
const GRANDE = carteraGrande(crearAzar(20261001));
const ESTADOS = ['', 'Vencidos', 'Activos', 'Liquidados'];
const TIPOS = ['', 'Convenio', 'Ruta'];
const BUSQUEDA_30 = 'Kenia Judith Ruvalcaba Hernánd';
const BUSQUEDAS = ['', '   ', 'ana', '  María  Zúñiga ', BUSQUEDA_30, BUSQUEDA_30 + 'e', 'Kenia Judith Ruvalcaba Hernández de la Garza'];
const TOTALES = [0, 1, 607];
const CONTEOS = [[0, 0], [0, 1], [1, 1], [0, 607], [12, 607], [606, 607], [607, 607]];

// ════════════════════════════════════════════════════════════════════
// CarteraTodosTest.kt, GENERADO
// ════════════════════════════════════════════════════════════════════
/** Una cadena de Kotlin. Las letras con acento van tal cual; los espacios raros, escapados. */
function ktCadena(s) {
  let o = '"';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i), ch = s[i];
    if (c === 0x22) o += '\\"';
    else if (c === 0x5C) o += '\\\\';
    else if (c === 0x24) o += '\\$';
    else if (c >= 0x20 && c < 0x7F) o += ch;
    else if (c > 0xA0 && !/\s/.test(ch) && /[\p{L}\p{N}\p{P}\p{S}]/u.test(ch)) o += ch;
    else o += '\\u' + c.toString(16).toUpperCase().padStart(4, '0');
  }
  return o + '"';
}
function ktDouble(x) {
  const t = String(x);
  return /[.eE]/.test(t) ? t : t + '.0';
}
/** Un valor crudo como lo da Firebase Android: entero → Long, con decimales (o más allá de Long) → Double. */
function ktValor(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return ktCadena(v);
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return Number.isSafeInteger(v) ? v + 'L' : ktDouble(v);
  throw new Error('valor sin traducción a Kotlin: ' + JSON.stringify(v));
}
const ktClave = k => k === SIN_ZONA_CLAVE ? 'sinZona' : ktCadena(k);
const ktEntrada = e => `e(${ktCadena(e.clienteId)}, ${ktValor(e.nombre)}, ${ktValor(e.numCliente)}, ${ktClave(e.zonaKey)}, ${ktCadena(e.zonaTitulo)})`;
const ktRenglon = r => `r(${r.indice}, ${ktCadena(r.clienteId)}, ${ktCadena(r.nombre)}, ${ktCadena(r.meta)})`;

/** El esperado de una lista fija: la transcripción, y solo si la referencia de la ICU dice lo mismo. */
function esperadoDe(entradas, que) {
  const k = k_ordenar(entradas), r = ref_ordenar(entradas);
  if (JSON.stringify(k) !== JSON.stringify(r)) throw new Error('la transcripción no da lo de la referencia en ' + que + ': ' + primeraDiferencia(k, r));
  return k;
}

function kotlinDeLaPrueba() {
  const S = '        ';
  const L = [];
  const p = x => L.push(x);
  const fijos = esperadoDe(FIJOS, 'la lista fija');
  const grande = esperadoDe(GRANDE, 'la cartera grande');
  const sinRepetidos = FIJOS.filter((e, i) => FIJOS.findIndex(x => x.clienteId === e.clienteId) === i);
  const idsAlReves = esperadoDe([...sinRepetidos].reverse(), 'la lista fija al revés').map(r => r.clienteId);
  if (idsAlReves.join('|') !== fijos.map(r => r.clienteId).join('|')) throw new Error('el orden de llegada cambia el orden');
  const zonasGrande = new Set(GRANDE.map(e => k_zonaVisible(e.zonaKey, e.zonaTitulo))).size;
  p(`package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * ═══════════════════════════════════════════════════════════════════
 * CarteraTodosTest — «Todos los clientes» de la A a la Z (v428)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-cartera-todos.mjs --junit-kotlin \\
 *         > native-plugins/nucleo/test/mx/controla/convau/CarteraTodosTest.kt
 *
 * Los esperados salen de la transcripción de CarteraTodos.kt, y la
 * herramienta no genera nada si esa transcripción no da lo mismo que
 * una referencia escrita aparte con localeCompare(b, 'es') de la ICU (la
 * del WebView). Falla también si este archivo no es idéntico a lo que
 * genera.
 *
 * La lista fija tiene un cliente por trampa: los nombres reales en sus
 * dos órdenes («María Zúñiga López», «NUÑEZ OSCAR», «YANEZ ESPINOZA
 * JOSE», «José Yáñez», «Kenia Judith Ruvalcaba Hernández»), Nunez,
 * Nuñez y Ñeli, mayúsculas y minúsculas, espacios de más y NBSP, nombre
 * vacío, null, número y booleano, «Sin nombre» guardado como texto, el
 * mismo nombre en cuatro zonas (dos de ellas «Sin zona», una en blanco)
 * y dos veces en la misma, clienteId que solo difieren en mayúscula, uno
 * repetido, numCliente vacío, número y de 20 dígitos, y nombre y zona de
 * 26 caracteres. Y una cartera de ${GRANDE.length} clientes en ${zonasGrande} zonas.
 *
 * Si falla, el mensaje dice el primer renglón distinto.
 */
class CarteraTodosTest {

    private val sinZona = CarteraContrato.SIN_ZONA

    private fun e(id: String, nombre: Any?, numCliente: Any?, zonaKey: String, zonaTitulo: String) =
        CarteraTodos.Entrada(id, nombre, numCliente, zonaKey, zonaTitulo)

    private fun r(indice: Int, id: String, nombre: String, meta: String) = CarteraTodos.Renglon(indice, id, nombre, meta)

    private fun mismaLista(esperado: List<CarteraTodos.Renglon>, real: List<CarteraTodos.Renglon>) {
        for (i in 0 until minOf(esperado.size, real.size)) assertEquals("renglón $i", esperado[i], real[i])
        assertEquals("cuántos renglones", esperado.size, real.size)
    }
`);
  p('    /** Un cliente por trampa, en el orden en que llegan (el -K02 viene dos veces). */');
  p('    private fun fijos(): List<CarteraTodos.Entrada> = listOf(');
  FIJOS.forEach((e, i) => p(`${S}${ktEntrada(e)}${i < FIJOS.length - 1 ? ',' : ''}`));
  p('    )');
  p('');
  p('    private fun esperadoFijos(): List<CarteraTodos.Renglon> = listOf(');
  fijos.forEach((r, i) => p(`${S}${ktRenglon(r)}${i < fijos.length - 1 ? ',' : ''}`));
  p('    )');
  p('');
  p(`    /** ${GRANDE.length} clientes en ${zonasGrande} zonas, nombres en dos órdenes, uno de cada diez repetido. */`);
  p('    private fun grande(): List<CarteraTodos.Entrada> = listOf(');
  GRANDE.forEach((e, i) => p(`${S}${ktEntrada(e)}${i < GRANDE.length - 1 ? ',' : ''}`));
  p('    )');
  p('');
  p('    private fun esperadoGrande(): List<CarteraTodos.Renglon> = listOf(');
  grande.forEach((r, i) => p(`${S}${ktRenglon(r)}${i < grande.length - 1 ? ',' : ''}`));
  p('    )');
  p(`
    @Test
    fun losNombresRealesDeLaAALaZ() {
        mismaLista(esperadoFijos(), CarteraTodos.ordenar(fijos()))
    }

    @Test
    fun elOrdenDeLlegadaNoImporta() {
        // Sin repetidos, al revés: los mismos clientes en el mismo orden (el orden es total).
        val ids = esperadoFijos().map { it.clienteId }
        assertEquals(ids, CarteraTodos.ordenar(fijos().distinctBy { it.clienteId }.reversed()).map { it.clienteId })
    }

    @Test
    fun unRepetidoEntraUnaVezYGanaElPrimero() {
        val lista = CarteraTodos.ordenar(fijos())
        assertEquals(${k_cuantos(FIJOS)}, CarteraTodos.cuantos(fijos()))
        assertEquals(CarteraTodos.cuantos(fijos()), lista.size)
        assertEquals(lista.size, lista.map { it.clienteId }.toSet().size)
        assertEquals(${FIJOS.findIndex(e => e.clienteId === '-K02')}, lista.single { it.clienteId == "-K02" }.indice)
    }

    @Test
    fun laCarteraGrande() {
        mismaLista(esperadoGrande(), CarteraTodos.ordenar(grande()))
        assertEquals(${k_cuantos(GRANDE)}, CarteraTodos.cuantos(grande()))
    }

    @Test
    fun laListaVacia() {
        assertTrue(CarteraTodos.ordenar(emptyList()).isEmpty())
        assertEquals(0, CarteraTodos.cuantos(emptyList()))
    }

    @Test
    fun ningunRenglonDiceNada() {
        for (renglon in CarteraTodos.ordenar(fijos()) + CarteraTodos.ordenar(grande())) {
            assertTrue(renglon.toString(), renglon.nombre.isNotEmpty() && renglon.meta.isNotEmpty())
        }
    }
`);
  p('    private fun titulo(titulo: String, entrada: String, estado: String, tipo: String) {');
  p('        assertEquals(titulo, CarteraTodos.titulo(estado, tipo))');
  p('        assertEquals(entrada, CarteraTodos.entrada(estado, tipo))');
  p('    }');
  p('');
  p('    @Test');
  p('    fun losTitulos() {');
  for (const est of ESTADOS) for (const tip of TIPOS) p(`${S}titulo(${ktCadena(k_titulo(est, tip))}, ${ktCadena(k_entrada(est, tip))}, ${ktCadena(est)}, ${ktCadena(tip)})`);
  p('    }');
  p('');
  p('    @Test');
  p('    fun losConteos() {');
  for (const [n, t] of CONTEOS) p(`${S}assertEquals(${ktCadena(k_conteo(n, t))}, CarteraTodos.conteo(${n}, ${t}))`);
  p('    }');
  p('');
  p('    private fun vacio(esperado: String, busqueda: String, estado: String, tipo: String, total: Int) =');
  p('        assertEquals(esperado, CarteraTodos.textoVacio(busqueda, estado, tipo, total))');
  p('');
  p('    @Test');
  p('    fun laListaVaciaDicePorQue() {');
  for (const total of TOTALES) for (const b of BUSQUEDAS) for (const est of ESTADOS) for (const tip of TIPOS) {
    p(`${S}vacio(${ktCadena(k_textoVacio(b, est, tip, total))}, ${ktCadena(b)}, ${ktCadena(est)}, ${ktCadena(tip)}, ${total})`);
  }
  p('    }');
  p('}');
  return L.join('\n') + '\n';
}

function primeraDiferencia(k, r) {
  const n = Math.min(k.length, r.length);
  for (let i = 0; i < n; i++) {
    if (JSON.stringify(k[i]) !== JSON.stringify(r[i])) return `renglón ${i}: port ${JSON.stringify(k[i])} · referencia ${JSON.stringify(r[i])}`;
  }
  return k.length !== r.length ? `port ${k.length} renglones · referencia ${r.length}` : null;
}

if (ARGS.includes('--junit-kotlin')) {
  process.stdout.write(kotlinDeLaPrueba());
  process.exit(0);
}

// ════════════════════════════════════════════════════════════════════
// LAS COMPROBACIONES
// ════════════════════════════════════════════════════════════════════
const hechos = [], fallos = [];
const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push(que + (!ok && detalle ? '\n      ' + detalle : ''));
const miles = n => n.toLocaleString('en-US');
const enOrden = (txt, trozos) => { let d = 0; for (const x of trozos) { const i = txt.indexOf(x, d); if (i < 0) return x; d = i + x.length; } return null; };

/** `vueltas` listas al azar: port contra referencia. Con `stats`, cuenta las trampas que se ejercitaron. */
function corrida(A, vueltas, stats) {
  let malos = 0, primera = '';
  for (let v = 0; v < vueltas; v++) {
    const grande = v % 100 === 99;
    const entradas = grande ? carteraGrande(A) : listaAlAzar(A, A.uno([0, 1, 2, 3, 5, 8, 13, 30, 60, 120]), A.azar() < 0.35);
    const k = k_ordenar(entradas), r = ref_ordenar(entradas);
    const dif = primeraDiferencia(k, r) || (k_cuantos(entradas) !== ref_cuantos(entradas) ? 'cuantos: port ' + k_cuantos(entradas) + ' · referencia ' + ref_cuantos(entradas) : null);
    if (dif) { malos++; if (!primera) primera = dif + '\n      lista: ' + JSON.stringify(entradas).slice(0, 600); }
    if (!stats) continue;
    stats.listas++; stats.entradas += entradas.length; if (grande) stats.grandes++;
    for (const e of entradas) {
      if (e.nombre === null) stats.nulos++;
      else if (typeof e.nombre === 'number') stats.numeros++;
      else if (typeof e.nombre === 'boolean') stats.booleanos++;
      else if (/^\s*$/.test(e.nombre)) stats.vacios++;
      else {
        if (/ /.test(e.nombre)) stats.nbsp++;
        if (/^\s|\s$|\s\s/.test(e.nombre)) stats.espacios++;
        if (/[ñÑ]/.test(e.nombre)) stats.enies++;
        if (e.nombre.length === 26) stats.de26++;
      }
      if (e.zonaKey === SIN_ZONA_CLAVE) stats.sinZona++;
      else if (/^\s*$/.test(e.zonaTitulo)) stats.zonaEnBlanco++;
      if (typeof e.numCliente === 'string' && /^\d{20}$/.test(e.numCliente)) stats.veinte++;
      if (typeof e.numCliente === 'number') stats.numNumero++;
    }
    stats.repetidos += entradas.length - ref_cuantos(entradas);
    const filas = ref_filas(entradas);
    for (let i = 1; i < filas.length; i++) {
      if (filas[i].nombre !== filas[i - 1].nombre) continue;
      if (filas[i].zona !== filas[i - 1].zona) stats.porZona++; else stats.porId++;
    }
    for (const f of filas) { if (f.nombre === 'Sin nombre') stats.sinNombre++; if (f.meta === '' || f.nombre === '') stats.vaciosVisibles++; }
    for (const x of k) if (x.nombre === '' || x.meta === '') stats.vaciosVisibles++;
  }
  return { malos, primera };
}

// 0 · el azar no se repite (con el paso en doble, sí)
{
  const ciclo = (paso, s0, n) => { const vistos = new Set(); let s = s0; for (let i = 0; i < n; i++) { s = paso(s); if (vistos.has(s)) return i; vistos.add(s); } return n; };
  const N = 1000000;
  const semillas = [7, 4242, 20261001];
  const conImul = Math.min(...semillas.map(x => ciclo(pasoAzar, x, N)));
  const conDoble = Math.min(...semillas.map(x => ciclo(s => (s * 1103515245 + 12345) % 2147483648, x, N)));
  comprueba(`el azar recorre ${miles(conImul)} valores sin repetirse con cada semilla (prueba negativa: con el paso en doble se repite a los ${miles(conDoble)})`,
    conImul === N && conDoble < N);
}

// 1 · compararEs contra localeCompare con los nombres y las zonas de las listas
{
  const A = crearAzar(7);
  const piezas = new Set([...PILA, ...APELLIDOS, ...ZONAS_REALES, 'Sin nombre', 'sin nombre', 'Sin zona', 'sin zona',
    ...FIJOS.map(e => refVisible(e.nombre)), ...Array.from({ length: 400 }, () => refVisible(nombreAlAzar(A)))]);
  piezas.delete('');
  const lista = [...piezas];
  let malos = 0, ej = '';
  for (const a of lista) for (const b of lista) if (Math.sign(a.localeCompare(b, 'es')) !== Math.sign(k_compararEs(a, b))) { malos++; if (!ej) ej = JSON.stringify([a, b]); }
  comprueba(`compararEs: ${miles(lista.length ** 2)} pares de nombres y zonas en el orden de localeCompare(es) de la ICU ${process.versions.icu}`, malos === 0, ej);
}

// 2 · el orden: miles de listas al azar, port contra referencia
{
  const A = crearAzar(20261001);
  const stats = { listas: 0, entradas: 0, grandes: 0, nulos: 0, numeros: 0, booleanos: 0, vacios: 0, nbsp: 0, espacios: 0, enies: 0, de26: 0,
    sinZona: 0, zonaEnBlanco: 0, veinte: 0, numNumero: 0, repetidos: 0, porZona: 0, porId: 0, sinNombre: 0, vaciosVisibles: 0 };
  const t0 = Date.now();
  const { malos, primera } = corrida(A, 4000, stats);
  comprueba(`orden A–Z: ${miles(stats.listas)} listas al azar (${stats.grandes} de 607 en 25 zonas) · ${miles(stats.entradas)} clientes · ` +
    `idénticas a la referencia con localeCompare(es) · ${((Date.now() - t0) / 1000).toFixed(1)} s`, malos === 0, primera);
  comprueba(`…y las trampas se ejercitan: ${miles(stats.nulos)} nombres null, ${miles(stats.numeros)} número, ${miles(stats.booleanos)} booleano, ` +
    `${miles(stats.vacios)} vacíos o solo espacios, ${miles(stats.nbsp)} con NBSP, ${miles(stats.espacios)} con espacios de más, ${miles(stats.enies)} con Ñ, ` +
    `${miles(stats.de26)} de 26 letras · ${miles(stats.sinZona)} «Sin zona», ${miles(stats.zonaEnBlanco)} zonas en blanco · ` +
    `${miles(stats.veinte)} numCliente de 20 dígitos, ${miles(stats.numNumero)} como número · ${miles(stats.repetidos)} clienteId repetidos · ` +
    `desempates: ${miles(stats.porZona)} por zona, ${miles(stats.porId)} por clienteId · ${miles(stats.sinNombre)} «Sin nombre»`,
    stats.nulos > 100 && stats.numeros > 100 && stats.booleanos > 100 && stats.vacios > 200 && stats.nbsp > 200 && stats.espacios > 500 &&
    stats.enies > 500 && stats.de26 > 50 && stats.sinZona > 500 && stats.zonaEnBlanco > 200 && stats.veinte > 1000 && stats.numNumero > 500 &&
    stats.repetidos > 500 && stats.porZona > 200 && stats.porId > 200 && stats.sinNombre > 200 && stats.grandes >= 40);
  comprueba('ningún renglón sale con nombre o renglón de abajo vacío', stats.vaciosVisibles === 0, stats.vaciosVisibles + ' vacíos');
}

// 3 · los textos
{
  let n = 0, malos = 0, ej = '', vacios = 0;
  for (const total of TOTALES) for (const b of BUSQUEDAS) for (const est of ESTADOS) for (const tip of TIPOS) {
    n++;
    const ref = ref_textos(b, est, tip, total);
    const k = { titulo: k_titulo(est, tip), entrada: k_entrada(est, tip), vacio: k_textoVacio(b, est, tip, total) };
    if (JSON.stringify(k) !== JSON.stringify(ref)) { malos++; if (!ej) ej = JSON.stringify({ b, est, tip, total }) + ' · port ' + JSON.stringify(k) + ' · referencia ' + JSON.stringify(ref); }
    if (!k.titulo || !k.entrada || !k.vacio) vacios++;
  }
  for (const [c, t] of CONTEOS) { if (!k_conteo(c, t)) vacios++; }
  comprueba(`textos: título, entrada y lista vacía en ${n} casos (12 filtros × ${BUSQUEDAS.length} búsquedas × totales 0, 1 y 607) iguales a la referencia`, malos === 0, ej);
  comprueba('ningún título, conteo ni texto de lista vacía sale vacío', vacios === 0, vacios + ' vacíos');
  const Q = ' El filtro se quita en ⋮ → Resumen de cartera → Limpiar ✕.';
  const aMano = [
    [k_titulo('', ''), 'Todos los clientes'],
    [k_titulo('Vencidos', ''), 'Todos · Vencidos'],
    [k_titulo('', 'Convenio'), 'Todos · Convenio'],
    [k_titulo('Vencidos', 'Ruta'), 'Todos · Vencidos · Ruta'],
    [k_entrada('', ''), 'Todos los clientes · A–Z'],
    [k_entrada('Liquidados', 'Ruta'), 'Todos · Liquidados · Ruta · A–Z'],
    [k_conteo(607, 607), '607'],
    [k_conteo(12, 607), '12 de 607'],
    [k_conteo(0, 0), '0'],
    [k_textoVacio('ana', '', '', 0), 'La cartera no tiene clientes (llegaron 0).'],
    [k_textoVacio('', 'Vencidos', '', 0), 'La cartera no tiene clientes (llegaron 0).'],
    [k_textoVacio('ana', '', '', 607), 'Nadie coincide con «ana» en los 607 clientes.'],
    [k_textoVacio('  María  Zúñiga ', '', '', 1), 'Nadie coincide con «María Zúñiga» en el único cliente.'],
    [k_textoVacio('ana', 'Activos', 'Convenio', 607), 'Nadie coincide con «ana» con el filtro Activos · Convenio.' + Q],
    [k_textoVacio('', 'Vencidos', 'Ruta', 607), 'Ningún cliente con el filtro Vencidos · Ruta.' + Q],
    [k_textoVacio('   ', '', 'Ruta', 1), 'Ningún cliente con el filtro Ruta.' + Q],
    [k_textoVacio('', '', '', 607), 'La lista llegó vacía aunque la cartera tiene 607 clientes.'],
    [k_textoVacio('', '', '', 1), 'La lista llegó vacía aunque la cartera tiene 1 cliente.'],
    [k_textoVacio(BUSQUEDA_30, '', '', 607), 'Nadie coincide con «Kenia Judith Ruvalcaba Hernánd» en los 607 clientes.'],
    [k_textoVacio(BUSQUEDA_30 + 'e', '', '', 607), 'Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» en los 607 clientes.'],
    [k_textoVacio('Kenia Judith Ruvalcaba Hernández de la Garza', 'Vencidos', '', 607), 'Nadie coincide con «Kenia Judith Ruvalcaba Hernánd…» con el filtro Vencidos.' + Q],
  ];
  const mal = aMano.filter(([k, esperado]) => k !== esperado);
  comprueba(`textos: ${aMano.length} frases escritas a mano, letra por letra (singular con 1 cliente, búsqueda de 30 sin cortar y de 31 cortada con «…»)`,
    mal.length === 0, mal.map(([k, e]) => `«${k}» en vez de «${e}»`).join(' | '));
}

// 4 · PRUEBA NEGATIVA: con cada descompostura, las listas al azar la ven
{
  const casos = [['ordenCodigo', 'el orden de código en vez de compararEs'], ['sinNombreEnSuSitio', '«Sin nombre» en su sitio de la S y no al final'],
    ['conRepetidos', 'los clienteId repetidos sin descartar'], ['sinZonaEnSuSitio', '«Sin zona» en su sitio de la S y no al final del desempate']];
  for (const [clave, que] of casos) {
    MUT[clave] = true;
    const { malos } = corrida(crearAzar(4242), 400, null);
    MUT[clave] = false;
    comprueba(`prueba negativa: con ${que}, ${malos} de 400 listas difieren`, malos > 0);
  }
}

// 5 · el .kt tiene las piezas transcritas
{
  const pieza = (que, faltante) => comprueba(que, faltante === null, 'falta en CarteraTodos.kt: ' + faltante);
  comprueba('CarteraTodos.kt es Kotlin puro: sin Android, sin Capacitor y sin org.json (en JUnit es un esqueleto)',
    !/^import (android|com\.getcapacitor|org\.json)/m.test(KT) && /^object CarteraTodos \{/m.test(KT));
  pieza('la API: Entrada, Renglon, ordenar, cuantos, titulo, entrada, conteo, textoVacio', enOrden(KT, [
    'data class Entrada(val clienteId: String, val nombre: Any?, val numCliente: Any?, val zonaKey: String, val zonaTitulo: String)',
    'data class Renglon(val indice: Int, val clienteId: String, val nombre: String, val meta: String)',
    'fun ordenar(entradas: List<Entrada>): List<Renglon>', 'fun cuantos(entradas: List<Entrada>): Int',
    'fun titulo(etiquetaEstado: String, etiquetaTipo: String): String', 'fun entrada(etiquetaEstado: String, etiquetaTipo: String): String',
    'fun conteo(n: Int, total: Int): String', 'fun textoVacio(busqueda: String, etiquetaEstado: String, etiquetaTipo: String, total: Int): String']));
  const constantes = [['SIN_NOMBRE', K_SIN_NOMBRE], ['SIN_ZONA_TEXTO', K_SIN_ZONA_TEXTO], ['SEP', K_SEP], ['QUITAR_FILTRO', K_QUITAR_FILTRO]];
  const malasC = constantes.filter(([n, v]) => !new RegExp('const val ' + n + ' = ' + JSON.stringify(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\n').test(KT));
  comprueba('las constantes del .kt son las de la transcripción (Sin nombre, Sin zona, « · », cómo se quita el filtro, búsqueda hasta 30)',
    malasC.length === 0 && new RegExp('const val BUSQUEDA_MAX = ' + K_BUSQUEDA_MAX + '\n').test(KT), malasC.map(c => c[0]).join(', '));
  pieza('el texto visible: null es vacío, el String() de JS, el \\s de JS, la clave de «Sin zona» de CarteraContrato', enOrden(KT, [
    'private fun texto(v: Any?): String = if (v == null) "" else FichaContrato.texto(v)',
    'private fun limpio(s: String): String = HoyContrato.palabras(s).joinToString(" ")',
    'if (zonaKey == CarteraContrato.SIN_ZONA) return SIN_ZONA_TEXTO', 'val z = limpio(zonaTitulo)', 'return if (z.isEmpty()) SIN_ZONA_TEXTO else z']));
  pieza('el desempate, en este orden: «Sin nombre» al final, compararEs del nombre, «Sin zona» al final, compararEs de la zona, clienteId por código', enOrden(KT, [
    'private fun comparar(a: Fila, b: Fila): Int {', 'val aSin = a.r.nombre == SIN_NOMBRE', 'val bSin = b.r.nombre == SIN_NOMBRE',
    'if (aSin != bSin) return if (aSin) 1 else -1', 'val n = HoyContrato.compararEs(a.r.nombre, b.r.nombre)', 'if (n != 0) return n',
    'val aSinZona = a.zona == SIN_ZONA_TEXTO', 'val bSinZona = b.zona == SIN_ZONA_TEXTO', 'if (aSinZona != bSinZona) return if (aSinZona) 1 else -1',
    'val z = HoyContrato.compararEs(a.zona, b.zona)', 'if (z != 0) return z', 'return a.r.clienteId.compareTo(b.r.clienteId)']));
  pieza('ordenar: descarta repetidos (gana el primero), nombre, zona y número visibles, «Sin nombre», y ordena con comparar', enOrden(KT, [
    'fun ordenar(entradas: List<Entrada>): List<Renglon> {', 'val vistos = HashSet<String>()', 'for ((i, e) in entradas.withIndex()) {',
    'if (!vistos.add(e.clienteId)) continue', 'val nombre = limpio(texto(e.nombre))', 'val zona = zonaVisible(e.zonaKey, e.zonaTitulo)',
    'val numero = limpio(texto(e.numCliente))', 'val meta = if (numero.isEmpty()) zona else zona + SEP + numero',
    'filas.add(Fila(Renglon(i, e.clienteId, if (nombre.isEmpty()) SIN_NOMBRE else nombre, meta), zona))',
    'return filas.sortedWith(Comparator { a, b -> comparar(a, b) }).map { it.r }']));
  pieza('cuantos, título, entrada y conteo', enOrden(KT, [
    'fun cuantos(entradas: List<Entrada>): Int = entradas.mapTo(HashSet()) { it.clienteId }.size',
    'listOf(etiquetaEstado, etiquetaTipo).filter { it.isNotEmpty() }.joinToString(SEP)',
    'return if (f.isEmpty()) "Todos los clientes" else "Todos" + SEP + f', 'titulo(etiquetaEstado, etiquetaTipo) + SEP + "A–Z"',
    'fun conteo(n: Int, total: Int): String = if (n == total) "$total" else "$n de $total"']));
  pieza('textoVacio: los cinco casos en el orden de la transcripción, con el singular y el corte a 30', enOrden(KT, [
    'if (total == 0) return "La cartera no tiene clientes (llegaron 0)."', 'val limpia = limpio(busqueda)',
    'val b = if (limpia.length > BUSQUEDA_MAX) limpia.substring(0, BUSQUEDA_MAX) + "…" else limpia',
    'b.isNotEmpty() && f.isEmpty() ->', '"Nadie coincide con «$b» " + (if (total == 1) "en el único cliente." else "en los $total clientes.")',
    'b.isNotEmpty() -> "Nadie coincide con «$b» con el filtro $f.$QUITAR_FILTRO"',
    'f.isNotEmpty() -> "Ningún cliente con el filtro $f.$QUITAR_FILTRO"',
    'else -> "La lista llegó vacía aunque la cartera tiene " + (if (total == 1) "1 cliente." else "$total clientes.")']));
}

// 6 · CarteraTodosTest.kt es el que genera esta herramienta
{
  let kt = '', error = '';
  try { kt = kotlinDeLaPrueba(); } catch (e) { error = e.message; }
  const enRepo = existsSync(RUTA_TEST) ? readFileSync(RUTA_TEST, 'utf8') : '';
  let linea1 = -1;
  if (kt && kt !== enRepo) { const a = kt.split('\n'), b = enRepo.split('\n'); linea1 = a.findIndex((x, i) => x !== b[i]) + 1; }
  comprueba('CarteraTodosTest.kt es idéntico a lo que genera --junit-kotlin (los esperados, confirmados contra la referencia de la ICU)', !error && kt === enRepo,
    error || (enRepo ? 'primera línea distinta: ' + linea1 + ' · regenerar con --junit-kotlin' : 'no existe el archivo'));
}

console.log('\n  ── espejo de «Todos los clientes» A–Z ──\n');
for (const h of hechos) console.log('  ✓ ' + h);
for (const f of fallos) console.log('  ✗ ' + f);
console.log('\n════ comprobaciones: ' + (hechos.length + fallos.length) + ' · PROBLEMAS: ' + fallos.length + ' ════\n');
process.exit(fallos.length ? 1 : 0);
