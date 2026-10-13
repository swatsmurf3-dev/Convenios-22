#!/usr/bin/env node
/**
 * espejo-formularios.mjs — nuevo y editar cliente calculados en Kotlin (v419)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * FormularioCliente.kt y UbicacionReglas.kt (nucleo/) calculan del lado
 * nativo lo que JS hace hoy con los formularios de Nuevo y Editar
 * cliente: lo que se escribe en Firebase (el push de clientes, el update
 * de la edición, las fotos, la miniatura, las banderas, la zona nueva
 * del catálogo), los avisos (⚠️/❌/✅ y syncBadge), el diálogo de
 * duplicados, el resumen en vivo, la reducción de las fotos y las reglas
 * de texto del GPS y del mapa. Kotlin no se puede ejecutar aquí, así que
 * este archivo:
 *
 *   1. TRANSCRIBE FormularioCliente.kt y UbicacionReglas.kt a JS,
 *      función por función (k_*).
 *   2. EJECUTA el código REAL —recortado de www/index.html y
 *      www/fotos-cliente.js, no copiado—: guardarCliente 🔒, limpiarForm 🔒,
 *      actualizarCamposPago 🔒, el oyente continuarNuevoCliente,
 *      buscarDuplicados, nombreSimilar, mostrarAlertaDuplicado,
 *      refreshZonaSelects, openEditModal, _abrirEditModalHTML, el oyente
 *      guardarEdicionCliente, guardarEdicion, actualizarResumenNuevo,
 *      los puentes _fotoSet/_fotoGet/_fotoMiniSet, fotosSetDesdeNativo,
 *      fotoQuitar, fotosCargar, fotosGuardarPara, _domicilioDesdeNominatim,
 *      obtenerUbicacionActualDirecta, mpReverseGeocode, mpMostrarPrecision
 *      y confirmarUbicacionMapa. Con un DOM de mentira que imita lo que
 *      el navegador hace con cada campo (text/tel quitan \r\n, date deja
 *      '' si no es fecha válida, select, hidden), un Firebase de mentira
 *      que rechaza lo que el SDK Web rechaza (NaN, Infinity, undefined),
 *      un lienzo de mentira para las fotos y el reloj fijo.
 *   3. Los compara sobre miles de capturas al azar con las trampas de la
 *      cartera real (nombres en dos órdenes, acentos, ñ, espacios de JS
 *      que Kotlin no quita, saltos de línea, "5,000", "0x10", "10.7",
 *      ruta sin monto, fechas mal escritas, teléfonos y nombres que no
 *      son texto, zonas nuevas, «Cambio de domicilio», fotos de más de
 *      400 KB…) en dos zonas horarias (Monterrey y UTC: sin fecha, el
 *      alta toma la de HOY en el reloj del teléfono desde la v421).
 *   4. Pruebas NEGATIVAS (mutaciones plantadas en la transcripción que
 *      TIENEN que salir), el FormularioClienteTest.kt generado desde el
 *      JS real (--junit-kotlin) y el cableado de FormularioNativo.
 *
 * v421 · LOS FALLOS DE JS QUE SE CORRIGIERON (y lo que ahora lo exige):
 *   · sin fecha, el alta tomaba la de HOY EN UTC → la negativa `fechaUtc`
 *     planta la de UTC y tiene que salir (en Monterrey).
 *   · «5,000» guardado como texto era 5 al editar → negativa `montoSinLimpiar`.
 *   · un cliente sin nombre era «posible duplicado» de toda alta →
 *     negativa `nombreVacioParecido`.
 *   · teléfono o nombre que no son texto hacían LANZAR a buscarDuplicados
 *     (el alta no se guardaba) → ahora un JS que lanza es un fallo, y la
 *     corrida exige casos con esos datos.
 *   · editar con las fotos sin cargar las BORRABA → se compara tal cual,
 *     sin quitar nada, y la corrida exige esos casos.
 *   · el día de pago fuera de la lista se volvía «Lunes» → el JUnit
 *     `diaDePagoAlEditar` y los casos de alAbrirEdicion.
 *   · una foto quitada en la hoja tras un guardado fallido se guardaba
 *     igual (_st.f) → la comprobación «foto quitada tras un intento fallido».
 *
 * LAS DIFERENCIAS A PROPÓSITO (se cuentan aparte, no son fallos):
 *   · zona nueva con un alta que no se guarda: JS (continuarNuevoCliente)
 *     ya la había agregado al catálogo; Kotlin solo al guardar.
 *   · update rechazado al editar (coordenada ilegible): JS ya escribió
 *     las fotos; Kotlin no escribe nada.
 *
 * Uso:  node herramientas/espejo-formularios.mjs
 *       node herramientas/espejo-formularios.mjs --junit-kotlin   (FormularioClienteTest.kt)
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const ESTE = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(ESTE), '..');
const ARGS = process.argv.slice(2);
const RUTA_TEST = join(RAIZ, 'native-plugins', 'nucleo', 'test', 'mx', 'controla', 'convau', 'FormularioClienteTest.kt');
const ZONAS_HORARIAS = ['America/Monterrey', 'UTC'];
if (!ARGS.includes('--zona')) {
  if (ARGS.includes('--junit-kotlin')) {
    const r = spawnSync(process.execPath, [ESTE, '--zona', ...ARGS], { env: { ...process.env, TZ: 'America/Monterrey' }, stdio: 'inherit' });
    process.exit(r.status ?? 1);
  }
  let fallos = 0, total = 0;
  console.log('\n  ── espejo de los formularios de nuevo y editar cliente ──');
  for (const z of ZONAS_HORARIAS) {
    const r = spawnSync(process.execPath, [ESTE, '--zona'], { env: { ...process.env, TZ: z }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    let o; try { o = JSON.parse(r.stdout); } catch { o = { hechos: [], fallos: ['no corrió: ' + (r.stderr || r.stdout).slice(0, 1500)] }; }
    console.log('\n  ' + z);
    for (const h of o.hechos) console.log('  ✓ ' + h);
    for (const f of o.fallos) console.log('  ✗ ' + f);
    total += o.hechos.length + o.fallos.length; fallos += o.fallos.length;
  }
  console.log('\n════ comprobaciones: ' + total + ' · PROBLEMAS: ' + fallos + ' ════\n');
  process.exit(fallos ? 1 : 0);
}

const html = readFileSync(join(RAIZ, 'www', 'index.html'), 'utf8');
const fotosJs = readFileSync(join(RAIZ, 'www', 'fotos-cliente.js'), 'utf8');
const leerKt = r => readFileSync(join(RAIZ, 'native-plugins', r), 'utf8');
const REAL_DATE = Date;

function recortarDe(texto, inicio) {
  const i = texto.indexOf(inicio);
  if (i < 0) throw new Error('no se encontró: ' + inicio);
  let k = texto.indexOf('{', i), prof = 0;
  const pila = [];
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
const recortar = s => recortarDe(html, s);

// ════════════════════════════════════════════════════════════════════
// LADO KOTLIN — FormularioCliente.kt y UbicacionReglas.kt, transcritos
// ════════════════════════════════════════════════════════════════════
const MUT = { trimKotlin: false, parseIntComoFloat: false, sinZonaNC: false, fechaUtc: false, medidasPiso: false, dupsSinOcho: false, confirmarSinBuscando: false,
  montoSinLimpiar: false, nombreVacioParecido: false };

/** HoyContrato.esEspacioJs. */
const k_esEspacio = ch => /[\u0009-\u000D \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]/.test(ch);
/** Para la mutación: el trim de Kotlin (Char.isWhitespace), que no quita U+FEFF. */
const k_esEspacioKotlin = ch => /[\u0009-\u000D\u001C- \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]/.test(ch);
/** Escrituras.recortarJs. */
function k_recortar(s) {
  const esp = MUT.trimKotlin ? k_esEspacioKotlin : k_esEspacio;
  let i = 0, j = s.length;
  while (i < j && esp(s[i])) i++;
  while (j > i && esp(s[j - 1])) j--;
  return s.substring(i, j);
}
const k_sinSaltos = s => (s.indexOf('\n') < 0 && s.indexOf('\r') < 0) ? s : s.split('').filter(ch => ch !== '\n' && ch !== '\r').join('');
const k_texto = s => k_recortar(k_sinSaltos(s));
const k_seleccion = s => k_recortar(s);
function k_fechaDelInput(s) {
  const m = /^([0-9]{4,})-([0-9]{2})-([0-9]{2})$/.exec(s);
  if (!m) return '';
  const anio = Number(m[1]), mes = Number(m[2]), dia = Number(m[3]);
  if (anio < 1 || anio > 275760 || mes < 1 || mes > 12 || dia < 1) return '';
  const bis = (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
  const max = mes === 2 ? (bis ? 29 : 28) : [4, 6, 9, 11].includes(mes) ? 30 : 31;
  if (dia > max) return '';
  if (anio === 275760 && (mes > 9 || (mes === 9 && dia > 13))) return '';
  return s;
}
/** Escrituras.parseFloatJs (misma expresión). */
function k_parseFloat(s) {
  let i = 0;
  while (i < s.length && k_esEspacio(s[i])) i++;
  const m = /^[+-]?(Infinity|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)/.exec(s.substring(i));
  if (!m) return NaN;
  const t = m[0];
  if (t === 'Infinity' || t === '+Infinity') return Infinity;
  if (t === '-Infinity') return -Infinity;
  return Number(t);
}
/** FormularioCliente.parseIntJs. */
function k_parseInt(s) {
  if (MUT.parseIntComoFloat) return k_parseFloat(s);
  let i = 0;
  while (i < s.length && k_esEspacio(s[i])) i++;
  let signo = 1;
  if (i < s.length && (s[i] === '-' || s[i] === '+')) { if (s[i] === '-') signo = -1; i++; }
  let base = 10;
  if (i + 1 < s.length && s[i] === '0' && (s[i + 1] === 'x' || s[i + 1] === 'X')) { base = 16; i += 2; }
  const cifra = ch => /[0-9]/.test(ch) ? ch.charCodeAt(0) - 48 : /[a-z]/.test(ch) ? ch.charCodeAt(0) - 87 : /[A-Z]/.test(ch) ? ch.charCodeAt(0) - 55 : 99;
  const ini = i;
  while (i < s.length && cifra(s[i]) < base) i++;
  if (i === ini) return NaN;
  const cifras = s.substring(ini, i);
  const v = base === 10 ? Number(cifras) : Number(BigInt('0x' + cifras));
  return signo * v;
}
/** FichaContrato.verdadero. */
const k_verdadero = v => v != null && v !== false && !(typeof v === 'number' && (isNaN(v) || v === 0)) && v !== '';
const k_verdaderoNum = x => !isNaN(x) && x !== 0;
const k_o = x => k_verdaderoNum(x) ? x : 0;
/** Escrituras.textoJs (null = undefined). */
function k_textoJs(v) {
  if (v == null) return 'undefined';
  if (Array.isArray(v)) return v.map(x => x == null ? '' : k_textoJs(x)).join(',');
  if (typeof v === 'object') return '[object Object]';
  return String(v);
}
/** Escrituras.estrictoIgual. */
function k_estrictoIgual(a, b) {
  if (a == null || b == null) return a == null && b == null;
  if (typeof a === 'number' && typeof b === 'number') return a === b;
  if (typeof a === 'string' && typeof b === 'string') return a === b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return a === b;
  return a === b;
}
const k_isoUtc = ms => new REAL_DATE(ms).toISOString();   // Escrituras.isoUtc (lo prueba espejo-escrituras)
function k_rechazo(v, ruta) {
  if (typeof v === 'number' && !isFinite(v)) return ruta + ' es ' + String(v);
  if (v && typeof v === 'object') {
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const m = k_rechazo(v[i], ruta + '.' + i); if (m) return m; } }
    else for (const k of Object.keys(v)) { const m = k_rechazo(v[k], ruta ? ruta + '.' + k : k); if (m) return m; }
  }
  return null;
}
const K_TXT = {
  FALTAN_CAMPOS: '⚠️ Completa todos los campos obligatorios.', NUMERO_REPETIDO: '⚠️ Ya existe un cliente con ese número.',
  ERROR_CONEXION: '❌ Error. Verifica tu conexión.', ERROR_EDICION: '❌ Error al guardar.', EDICION_OK: '✅ Cliente actualizado correctamente.',
  GUARDANDO: 'Guardando…', CLIENTE_GUARDADO: '¡Cliente guardado!', CAMBIOS_GUARDADOS: '¡Cambios guardados!',
  BADGE_ERROR_NUEVO: 'Error al guardar', BADGE_ERROR_EDICION: 'Error', ZONA_NC: 'Cambio de domicilio',
};
const k_registrado = nombre => '✅ "' + nombre + '" registrado correctamente.';
function k_coordenada(s) { const t = k_recortar(s); return t === '' ? null : k_parseFloat(t); }
/** FormularioCliente.hoyLocal (v421): AAAA-MM-DD con getFullYear/getMonth/getDate de la zona. */
function k_hoyLocal(ms) { const d = new REAL_DATE(ms); const dos = n => (n >= 0 && n <= 9) ? '0' + n : String(n); return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()); }
/** FormularioCliente.sinSeparadores / montoDelCampo (v421): fuera «,», «$» y los espacios de JS. */
const k_sinSeparadores = s => s.split('').filter(ch => ch !== ',' && ch !== '$' && !k_esEspacio(ch)).join('');
const k_montoDelCampo = s => MUT.montoSinLimpiar ? k_parseFloat(s) : k_parseFloat(k_sinSeparadores(s));

/** FormularioCliente.nuevo. */
function k_nuevo(c, cartera, zonas, forzar, ahoraMs) {
  const num = k_texto(c.num), nombre = k_texto(c.nombre), tel = k_texto(c.telefono);
  const tipo = k_seleccion(c.tipo), esRuta = tipo === 'ruta';
  const deuda = esRuta ? 0 : k_parseFloat(k_texto(c.deuda));
  const inicial = esRuta ? 0 : k_o(k_parseFloat(k_texto(c.inicial)));
  const npagos = esRuta ? 1 : k_parseInt(k_texto(c.npagos));
  const cuota = esRuta ? 0 : k_parseFloat(k_texto(c.cuota));
  const dia = k_seleccion(c.diaPago);
  // v421: FormularioCliente.hoyLocal. La negativa `fechaUtc` planta lo de antes (toISOString).
  const hoy = MUT.fechaUtc ? k_isoUtc(ahoraMs).split('T')[0] : k_hoyLocal(ahoraMs);
  const fecha = k_fechaDelInput(c.fecha) || hoy;
  const notas = k_texto(c.notas), zona = k_seleccion(c.zona), domicilio = k_texto(c.domicilio);
  const lat = k_coordenada(c.domLat), lng = k_coordenada(c.domLng);
  if (num === '' || nombre === '' || tel === '' || (!esRuta && (!k_verdaderoNum(deuda) || !k_verdaderoNum(npagos) || !k_verdaderoNum(cuota)))) return { tipo: 'Aviso', texto: K_TXT.FALTAN_CAMPOS };
  if (cartera.some(([, x]) => k_estrictoIgual(x.numCliente, num))) return { tipo: 'Aviso', texto: K_TXT.NUMERO_REPETIDO };
  if (!forzar) {
    const dups = k_buscarDuplicados(nombre, tel, cartera, null);
    if (dups.length) return { tipo: 'Duplicados', lista: dups.map(([, x]) => k_filaDuplicado(x)) };
  }
  const valor = {
    numCliente: num, nombre, telefono: tel, deudaTotal: deuda, pagoInicial: inicial, numeroPagos: npagos, cuotaSemanal: cuota,
    diaPago: dia, fechaInicio: fecha, zona, notas, domicilio, domLat: lat, domLng: lng, tipo,
    pagosRealizados: 0, historialPagos: [], creadoEn: k_isoUtc(ahoraMs),
  };
  const r = k_rechazo(valor, '');
  if (r) return { tipo: 'Rechazada', motivo: r, texto: K_TXT.ERROR_CONEXION, badge: K_TXT.BADGE_ERROR_NUEVO };
  const nueva = (zona !== '' && !k_zonasDelCatalogo(zonas).some(z => k_estrictoIgual(z, zona))) ? zona : null;
  return { tipo: 'Escribir', valor, zonaNueva: nueva, exito: k_registrado(nombre), badge: K_TXT.CLIENTE_GUARDADO };
}
/** FormularioCliente.edicion. */
function k_edicion(c, prev, banderas) {
  const nombre = k_texto(c.nombre), tel = k_texto(c.telefono);
  const tipo = k_seleccion(c.tipo), esRuta = tipo === 'ruta';
  const deuda = esRuta ? 0 : k_montoDelCampo(k_texto(c.deuda));
  const inicial = esRuta ? 0 : k_o(k_montoDelCampo(k_texto(c.inicial)));
  const npagos = esRuta ? 1 : k_parseInt(k_texto(c.npagos));
  const cuota = esRuta ? 0 : k_montoDelCampo(k_texto(c.cuota));
  const dia = k_seleccion(c.diaPago), fecha = k_fechaDelInput(c.fecha), notas = k_texto(c.notas), zona = k_seleccion(c.zona), domicilio = k_texto(c.domicilio);
  const lat = k_coordenada(c.domLat), lng = k_coordenada(c.domLng);
  if (nombre === '' || tel === '' || (!esRuta && (!k_verdaderoNum(deuda) || !k_verdaderoNum(npagos) || !k_verdaderoNum(cuota)))) return { tipo: 'Aviso', texto: K_TXT.FALTAN_CAMPOS };
  const p = prev || {};
  const valor = { nombre, telefono: tel, deudaTotal: deuda, pagoInicial: inicial, numeroPagos: npagos, cuotaSemanal: cuota, diaPago: dia, fechaInicio: fecha, zona, notas, domicilio, domLat: lat, domLng: lng, tipo };
  if (!MUT.sinZonaNC) {
    if (zona === K_TXT.ZONA_NC) {
      valor.noContactable = true;
      valor.zonaOriginal = k_verdadero(p.zonaOriginal) ? p.zonaOriginal : (k_verdadero(p.zona) && !k_estrictoIgual(p.zona, K_TXT.ZONA_NC)) ? p.zona : '';
    } else if (k_verdadero(p.noContactable) || k_estrictoIgual(p.zona, K_TXT.ZONA_NC)) {
      valor.noContactable = false;
      valor.zonaOriginal = null;
    }
  }
  for (const k of Object.keys(banderas)) valor[k] = banderas[k];
  const r = k_rechazo(valor, '');
  if (r) return { tipo: 'Rechazada', motivo: r, texto: K_TXT.ERROR_EDICION, badge: K_TXT.BADGE_ERROR_EDICION };
  return { tipo: 'Escribir', valor, zonaNueva: null, exito: K_TXT.EDICION_OK, badge: K_TXT.CAMBIOS_GUARDADOS };
}
const K_DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
/** FormularioCliente.normalDia: NFD sin marcas (\p{Mn}), minúsculas y sin orillas. */
const k_normalDia = s => k_recortar(s.normalize('NFD').replace(/\p{Mn}+/gu, '').toLowerCase());
/** FormularioCliente.diaDeLaLista. */
function k_diaDeLaLista(s) { const n = k_normalDia(s); if (n === '') return null; return K_DIAS.find(d => k_normalDia(d) === n) ?? null; }
/** FormularioCliente.diaParaEditar (v421): de la lista si casa; si no, se conserva; vacío = «Lunes». */
function k_diaParaEditar(s) { if (k_recortar(s) === '') return K_DIAS[0]; return k_diaDeLaLista(s) ?? s; }
/** FormularioCliente.opcionesDeDia. */
const k_opcionesDeDia = actual => K_DIAS.includes(actual) ? K_DIAS : [...K_DIAS, actual];
/** FormularioCliente.alAbrirEdicion. */
function k_alAbrirEdicion(c) {
  const oVacio = v => k_verdadero(v) ? k_textoJs(v) : '';
  const oNulo = (v, def) => v == null ? def : k_textoJs(v);
  const tipo = k_verdadero(c.tipo) ? k_textoJs(c.tipo) : 'convenio';
  const dia = k_verdadero(c.diaPago) ? k_textoJs(c.diaPago) : 'Lunes';
  return {
    num: oVacio(c.numCliente), nombre: oVacio(c.nombre), telefono: oVacio(c.telefono), tipo: tipo.trim() === '' ? 'convenio' : tipo,
    deuda: oNulo(c.deudaTotal, ''), inicial: oNulo(c.pagoInicial, '0'), npagos: oNulo(c.numeroPagos, ''), cuota: oNulo(c.cuotaSemanal, ''),
    fecha: oVacio(c.fechaInicio), diaPago: k_diaParaEditar(dia), zona: oVacio(c.zona), notas: oVacio(c.notas),
    domicilio: oVacio(c.domicilio), domLat: oNulo(c.domLat, ''), domLng: oNulo(c.domLng, ''),
  };
}
const k_soloDigitos = s => s.split('').filter(ch => ch >= '0' && ch <= '9').join('');
/** FormularioCliente.buscarDuplicados. */
function k_buscarDuplicados(nombre, tel, cartera, excluir) {
  const dig = k_soloDigitos(tel);
  return cartera.filter(([k, c]) => {
    if (k === excluir) return false;
    const t = c.telefono;
    const mismaTel = tel !== '' && k_verdadero(t) && k_soloDigitos(k_textoJs(t)) === dig && (MUT.dupsSinOcho || dig.length >= 8);
    return mismaTel || k_nombreSimilar(k_verdadero(c.nombre) ? k_textoJs(c.nombre) : '', nombre);
  });
}
/** FormularioCliente.nombreSimilar (lowercase(Locale.ROOT) ≈ toLowerCase; los casos raros los prueba el JUnit). */
function k_nombreSimilar(a, b) {
  const x = k_recortar(a.toLowerCase()), y = k_recortar(b.toLowerCase());
  if (!MUT.nombreVacioParecido && (x === '' || y === '')) return false;   // v421
  return x === y || x.includes(y) || y.includes(x);
}
function k_filaDuplicado(c) {
  const t = v => k_verdadero(v) ? k_textoJs(v) : '';
  return { nombre: t(c.nombre), telefono: t(c.telefono), zona: t(c.zona), numCliente: t(c.numCliente) };
}
function k_zonasDelCatalogo(nodo) {
  let valores;
  if (Array.isArray(nodo)) valores = nodo.filter(x => x != null);
  else if (nodo && typeof nodo === 'object') valores = Object.keys(nodo).map(k => nodo[k]);
  else return [];
  return valores.filter(k_verdadero).map((v, i) => [v, i]).sort((a, b) => { const x = k_textoJs(a[0]), y = k_textoJs(b[0]); return x < y ? -1 : x > y ? 1 : a[1] - b[1]; }).map(p => p[0]);
}
const k_sugerencias = nodo => k_zonasDelCatalogo(nodo).map(k_textoJs);
let fmtReal = null;
/** FormularioCliente.resumen (fmt: FichaContrato.fmt, que ya prueba espejo-ficha; nuevaFecha contra V8 en espejo-ficha). */
function k_resumen(tipo, deuda, inicial, npagos, cuota, fecha) {
  if (tipo === 'ruta' || tipo === '') return null;
  const d = k_o(k_parseFloat(k_sinSaltos(deuda))), i = k_o(k_parseFloat(k_sinSaltos(inicial)));
  const n = k_o(k_parseInt(k_sinSaltos(npagos))), q = k_o(k_parseFloat(k_sinSaltos(cuota)));
  if (!k_verdaderoNum(d) && !k_verdaderoNum(n) && !k_verdaderoNum(q)) return null;
  const totalCuotas = n * q, totalConvenio = i + totalCuotas;
  let termina = '';
  const f = k_fechaDelInput(fecha);
  if (f !== '' && k_verdaderoNum(n)) {
    const ini = new REAL_DATE(f + 'T00:00:00').getTime();
    if (!isNaN(ini)) termina = ' · termina ~ ' + k_fechaCorta(ini + n * 7 * 864e5);
  }
  return '<strong>' + String(n) + '</strong> pagos de <strong>' + fmtReal(q) + '</strong> (' + fmtReal(totalCuotas) + ' en cuotas)' +
    (k_verdaderoNum(i) ? ' + ' + fmtReal(i) + ' inicial' : '') + ' = <strong>' + fmtReal(totalConvenio) + '</strong> total' + termina;
}
function k_fechaCorta(t) {
  if (isNaN(t) || !isFinite(t) || Math.abs(t) > 8.64e15) return 'NaN/NaN/NaN';
  const d = new REAL_DATE(Math.trunc(t));
  const dos = n => (n >= 0 && n <= 9) ? '0' + n : String(n);
  return dos(d.getDate()) + '/' + dos(d.getMonth() + 1) + '/' + d.getFullYear();
}
// ── Fotos ──
const K_FOTO = { MAX_LADO_PERSONA: 640, MAX_LADO_DOMICILIO: 900, CALIDAD: 62, LIMITE_KB: 400, MINI_LADO: 96, MINI_CALIDAD: 55 };
const k_maxLado = tipo => tipo === 'domicilio' ? K_FOTO.MAX_LADO_DOMICILIO : K_FOTO.MAX_LADO_PERSONA;
const k_etiqueta = tipo => tipo === 'domicilio' ? 'Domicilio' : 'Persona';
function k_redondear(x) { if (isNaN(x) || !isFinite(x)) return x; const p = Math.floor(x); return (x - p >= 0.5) ? p + 1 : p; }
function k_medidas(w, h, maxLado) {
  const mayor = Math.max(w, h);
  if (mayor <= maxLado) return [w, h];
  const f = maxLado / mayor;
  if (MUT.medidasPiso) return [Math.floor(w * f), Math.floor(h * f)];
  return [k_redondear(w * f), k_redondear(h * f)];
}
const k_pesoKB = largo => k_redondear(largo * 0.75 / 1024);
const k_demasiadoPesada = (tipo, kb) => 'La imagen de ' + k_etiqueta(tipo) + ' quedó en ' + kb + ' KB, demasiado pesada.';
/** FormularioCliente.planFotos. foto: {conocida:false} | {conocida:true, dataUrl} */
function k_planFotos(persona, domicilio, ahoraMs) {
  const nodo = {}, banderas = {};
  if (persona.conocida) { nodo.persona = persona.dataUrl; banderas.fotoPersona = persona.dataUrl != null && persona.dataUrl !== ''; }
  if (domicilio.conocida) { nodo.domicilio = domicilio.dataUrl; banderas.fotoDomicilio = domicilio.dataUrl != null && domicilio.dataUrl !== ''; }
  if (!Object.keys(nodo).length) return { nodo: null, tocarMini: false, mini: null, banderas };
  nodo.actualizado = k_isoUtc(ahoraMs);
  const p = persona.conocida && persona.dataUrl ? persona.dataUrl : null;
  return { nodo, tocarMini: persona.conocida, mini: p, banderas };
}
// ── Ubicación ──
function k_domicilioNominatim(d) {
  const m = (d && typeof d === 'object' && !Array.isArray(d)) ? d : null;
  const a = m ? m.address : undefined;
  const textoO = v => k_verdadero(v) ? k_textoJs(v) : '';
  if (!k_verdadero(a)) return textoO(m ? m.display_name : undefined);
  const dir = (a && typeof a === 'object' && !Array.isArray(a)) ? a : {};
  const primero = (...ks) => { for (const k of ks) if (k_verdadero(dir[k])) return dir[k]; return ''; };
  const calle = primero('road', 'pedestrian', 'residential', 'footway'), numero = primero('house_number');
  const colonia = primero('neighbourhood', 'suburb', 'quarter', 'city_district');
  const partes = [];
  if (k_verdadero(calle)) partes.push(k_verdadero(numero) ? k_textoJs(calle) + ' ' + k_textoJs(numero) : k_textoJs(calle));
  if (k_verdadero(colonia)) partes.push('Col. ' + k_textoJs(colonia));
  if (!partes.length) return textoO(m ? m.display_name : undefined);
  return partes.join(', ');
}
/** UbicacionReglas.toFixed (BigDecimal exacto con HALF_UP = el toFixed de JS). */
const k_toFixed = (x, f) => x.toFixed(f);
function k_textoReverso(lat, lng, resp, fallo) {
  const coords = 'Lat ' + k_toFixed(lat, 5) + ', Lng ' + k_toFixed(lng, 5);
  if (fallo) return coords + ' (no se pudo obtener la dirección, puedes escribirla manualmente)';
  const nombre = (resp && typeof resp === 'object' && !Array.isArray(resp)) ? resp.display_name : undefined;
  return k_verdadero(nombre) ? k_textoJs(nombre) : coords + ' (sin dirección legible)';
}
function k_precision(acc) {
  if (acc == null || isNaN(acc) || !isFinite(acc)) return { texto: '', nivel: '' };
  const r = k_redondear(acc), m = String(r + 0);
  if (r <= 25) return { texto: `📍 Precisión ±${m} m — confiable.`, nivel: 'verde' };
  if (r <= 100) return { texto: `📍 Precisión ±${m} m — ajusta el pin si hace falta.`, nivel: 'ambar' };
  return { texto: `📍 Precisión ±${m} m — muy imprecisa. Sal a cielo abierto y vuelve a intentar, o coloca el pin a mano.`, nivel: 'rojo' };
}
function k_alConfirmar(texto, lat, lng) {
  const addr = k_recortar(texto);
  const valido = addr !== '' && (MUT.confirmarSinBuscando || !addr.includes('Buscando')) && !addr.includes('Mueve el pin');
  const dom = valido ? addr : lat != null ? 'Lat ' + k_toFixed(lat, 5) + ', Lng ' + k_toFixed(lng == null ? NaN : lng, 5) : '';
  return { domicilio: dom, lat: lat != null ? String(lat) : '', lng: lng != null ? String(lng) : '' };
}
const K_UBI = {
  AVISO_SIN_DIRECCION: 'Ubicación guardada. No se encontró una dirección: escríbela tú.',
  AVISO_SIN_RED: 'Ubicación guardada, pero no hubo red para buscar la dirección: escríbela tú.',
  ERROR_GPS: 'No se pudo obtener tu ubicación. Revisa el GPS e inténtalo de nuevo.',
};

// ════════════════════════════════════════════════════════════════════
// LADO JS — el código real, con un DOM, un Firebase y un lienzo de mentira
// ════════════════════════════════════════════════════════════════════
const RELOJ = { ahora: 0 };
class FakeDate extends REAL_DATE { constructor(...a) { if (a.length === 0) super(RELOJ.ahora); else super(...a); } static now() { return RELOJ.ahora; } }

/** <option>: sin atributo value, su value es el texto. */
class Opcion {
  constructor(value, texto) { this._v = value; this.textContent = texto ?? (value ?? ''); }
  get value() { return this._v !== undefined ? this._v : this.textContent; }
  set value(v) { this._v = String(v); }
  cloneNode() { const o = new Opcion(this._v, this.textContent); return o; }
}
/** <select> de una línea: al insertar sin nada elegido se elige la primera. */
class Selector {
  constructor(opciones) { this.options = opciones; this.selectedIndex = opciones.length ? 0 : -1; this.style = {}; }
  get value() { return this.selectedIndex >= 0 ? this.options[this.selectedIndex].value : ''; }
  set value(v) { const s = v === null ? '' : String(v); this.selectedIndex = this.options.findIndex(o => o.value === s); }
  appendChild(o) { this.options.push(o); if (this.selectedIndex < 0) this.selectedIndex = 0; }
  set innerHTML(_) { this.options = []; this.selectedIndex = -1; }
}
function fechaValidaDom(s) { return k_fechaDelInput(s) === s && s !== ''; }   // el algoritmo de la especificación HTML
class Entrada {
  constructor(tipo) { this.type = tipo; this._v = ''; this.style = {}; this.disabled = false; }
  get value() { return this._v; }
  set value(v) {
    let s = v === null ? '' : String(v);
    if (this.type === 'text' || this.type === 'tel') s = s.replace(/[\r\n]/g, '');
    if (this.type === 'date' && !fechaValidaDom(s)) s = '';
    this._v = s;
  }
  set valueAsDate(d) { this.value = d ? new REAL_DATE(d.getTime()).toISOString().slice(0, 10) : ''; }
  focus() {}
}
class Clases { constructor() { this.s = new Set(); } add(c) { this.s.add(c); } remove(c) { this.s.delete(c); } contains(c) { return this.s.has(c); } }
/** Un elemento cualquiera: textContent e innerHTML siempre son texto, como en el DOM. */
class Caja {
  constructor() { this.style = {}; this._t = ''; this._h = ''; this.classList = new Clases(); this.disabled = false; }
  get textContent() { return this._t; } set textContent(v) { this._t = v == null ? '' : String(v); }
  get innerHTML() { return this._h; } set innerHTML(v) { this._h = v == null ? '' : String(v); }
  scrollIntoView() {}
}
let DOM = {};
function nuevoDom() {
  const d = {};
  for (const id of ['f-num', 'f-nombre', 'f-deuda', 'f-inicial', 'f-npagos', 'f-cuota', 'f-notas', 'f-domicilio', 'e-nombre', 'e-deuda', 'e-inicial', 'e-npagos', 'e-cuota', 'e-notas', 'e-domicilio']) d[id] = new Entrada('text');
  d['f-tel'] = new Entrada('tel'); d['e-tel'] = new Entrada('tel');
  d['f-fecha'] = new Entrada('date'); d['e-fecha'] = new Entrada('date');
  for (const id of ['f-domicilio-lat', 'f-domicilio-lng', 'e-domicilio-lat', 'e-domicilio-lng']) d[id] = new Entrada('hidden');
  d['f-inicial'].value = '0';
  const dias = () => K_DIAS.map(t => new Opcion(undefined, t));
  d['f-tipo'] = new Selector([new Opcion('', '— Selecciona tipo —'), new Opcion('convenio', 'Convenio'), new Opcion('ruta', 'Ruta')]);
  d['e-tipo'] = new Selector([new Opcion('', '— Sin tipo —'), new Opcion('convenio', 'Convenio'), new Opcion('ruta', 'Ruta')]);
  d['f-dia'] = new Selector(dias()); d['e-dia'] = new Selector(dias());
  d['f-zona'] = new Selector([new Opcion('', '— Selecciona zona —')]); d['e-zona'] = new Selector([new Opcion('', '— Sin zona —')]);
  for (const id of ['form-msg', 'edit-msg', 'btn-guardar', 'btn-edit-guardar', 'nuevo-resumen', 'edit-overlay', 'map-picker-addr', 'map-picker-precision', 'map-picker-overlay', 'nuevo-seccion-ubicacion']) d[id] = new Caja();
  for (const p of ['f', 'e']) for (const c of ['deuda', 'inicial', 'npagos', 'cuota']) d[`grp-${p}-${c}`] = new Caja();
  return d;
}
/** Las fotos de mentira: "W{ancho}H{alto}P{peso}." y relleno hasta que el base64 mida el peso. */
function fotoFalsa(w, h, p) { const cab = 'W' + w + 'H' + h + 'P' + p + '.'; return 'data:image/jpeg;base64,' + cab + 'A'.repeat(Math.max(0, p - cab.length)); }
function leerFalsa(u) { const m = /^data:image\/jpeg;base64,W(\d+)H(\d+)P(\d+)\./.exec(String(u)); return m ? { w: +m[1], h: +m[2], p: +m[3] } : null; }
/** Lo que pesa lo que sale del lienzo: proporcional al área (la misma cuenta en los dos lados). */
const pesoSalida = (fuente, w, h) => Math.max(40, Math.floor(fuente.p * w * h / (fuente.w * fuente.h)));
class Imagen { set src(u) { this._src = u; const f = leerFalsa(u); Promise.resolve().then(() => { if (f) { this.width = f.w; this.height = f.h; this.onload && this.onload(); } else this.onerror && this.onerror(); }); } get src() { return this._src; } }
class Lienzo { constructor() { this.width = 0; this.height = 0; } getContext() { const yo = this; return { drawImage(im) { yo._f = leerFalsa(im.src); } }; } toDataURL() { return fotoFalsa(this.width, this.height, pesoSalida(this._f, this.width, this.height)); } }
/** La transcripción de _reducir: las medidas de Kotlin y la misma cuenta del peso. */
function k_reducir(u, maxLado) { const f = leerFalsa(u); const [w, h] = k_medidas(f.w, f.h, maxLado); return fotoFalsa(w, h, pesoSalida(f, w, h)); }

const E = { log: [], escrito: [], red: 'ok', dups: null, oyentes: {}, editarArgs: null, alertas: [], fotosDB: {}, fotoGetFalla: false, fetch: null, geo: null };
function validarFirebase(v, donde) {
  if (v === undefined) throw new Error('contains undefined in property ' + donde);
  if (typeof v === 'number' && !isFinite(v)) throw new Error('contains ' + v + ' in property ' + donde);
  if (v && typeof v === 'object') for (const k of Object.keys(v)) validarFirebase(v[k], donde + '.' + k);
}
const NS = {
  addListener(ev, fn) { E.oyentes[ev] = fn; return { remove() {} }; },
  mostrarDuplicados(o) { E.dups = JSON.parse(o.dupsJson); return Promise.resolve(); },
  mostrarEditarCliente(o) { E.editarArgs = o; return Promise.resolve(); },
  olvidarFotoFicha() { return Promise.resolve(); },
};
const sb = {
  Date: FakeDate, JSON, Math, Object, Array, String, Number, Promise, Error, isNaN, isFinite, parseFloat, parseInt, console, Set, Map, BigInt,
  setTimeout: () => 0, clearTimeout() {},
  document: { getElementById: id => DOM[id] || null, createElement: t => t === 'canvas' ? new Lienzo() : new Opcion(undefined, ''), readyState: 'complete', addEventListener() {} },
  Image: Imagen,
  syncBadge: (t, m) => E.log.push(t + ':' + m), showView() {}, alert: m => E.alertas.push(String(m)), _aviso: m => E.alertas.push(String(m)),
  db: {}, ref: (db, ruta) => ({ ruta }),
  push: (r, v) => { validarFirebase(v, r.ruta); E.escrito.push({ tipo: 'push', ruta: r.ruta, valor: JSON.parse(JSON.stringify(v)) }); return E.red === 'ok' || r.ruta === 'zonas' ? Promise.resolve({ key: '-NUEVO' }) : Promise.reject(new Error('PERMISSION_DENIED')); },
  update: (r, v) => { for (const k of Object.keys(v)) validarFirebase(v[k], k); E.escrito.push({ tipo: 'update', ruta: r.ruta, valor: JSON.parse(JSON.stringify(v)) }); return E.red === 'ok' ? Promise.resolve() : Promise.reject(new Error('PERMISSION_DENIED')); },
  remove: r => { E.escrito.push({ tipo: 'remove', ruta: r.ruta }); return Promise.resolve(); },
  get: r => { const cid = r.ruta.split('/')[1]; if (E.fotoGetFalla) return Promise.reject(new Error('sin red')); const v = E.fotosDB[cid]; return Promise.resolve({ exists: () => v != null, val: () => v ?? null }); },
  fetch: () => E.fetch && E.fetch.falla ? Promise.reject(new Error('sin red')) : Promise.resolve({ json: () => E.fetch && E.fetch.malJson ? Promise.reject(new SyntaxError('no es JSON')) : Promise.resolve(E.fetch ? E.fetch.cuerpo : {}) }),
  navigator: { geolocation: { getCurrentPosition: (ok, err) => { const g = E.geo; if (g.error) err({ code: g.error }); else ok({ coords: { latitude: g.lat, longitude: g.lng, accuracy: g.acc } }); } } },
};
sb.window = sb;
sb.globalThis = sb;
sb.Capacitor = { Plugins: { NativeSheet: NS } };
sb.CREF = { ruta: 'clientes' };
sb.ZREF = { ruta: 'zonas' };
const ctx = vm.createContext(sb);
vm.runInContext(`var DB = {}; let ZONAS = []; let dashFiltroZona = ''; let _ek = null; const ZONA_NC = 'Cambio de domicilio';
let _mpMap = null, _mpMarker = null, _mpTargetId = null, _mpLat = null, _mpLng = null;
const GEO_OPTS_PRECISO = {enableHighAccuracy:true, timeout:20000, maximumAge:0};
${recortar('function fmt(n)')}
${recortar('function getList()')}
${recortar('function nombreSimilar(a, b)')}
${recortar('function buscarDuplicados(nombre, tel, excluirKey=null)')}
let _dupListo = false;
${recortar('function _prepararListenerDuplicados(NS)')}
${recortar('function mostrarAlertaDuplicado(dups, onConfirm)')}
${recortar('window.actualizarCamposPago=function(prefix)')};
${recortar('window.actualizarResumenNuevo=function()')};
${recortar('function _fechaLocalISO(d)')}
${recortar('window.guardarCliente=async function(forzar=false)')};
${recortar('window.limpiarForm=function(cm=true)')};
${recortar('function refreshZonaSelects()')}
let _nuevoClienteListo = false;
${recortar('function _prepararListenersNuevoCliente(NS)')}
${recortar('window._abrirEditModalHTML=function(k)')};
${recortar('window.openEditModal=function(k)')};
let _editarClienteListo = false;
${recortar('function _prepararListenersEditarCliente(NS)')}
${recortar('window.closeEditModal=function(e)')};
${recortar('function _montoDelCampo(s)')}
${recortar('window.guardarEdicion=async function()')};
${recortar('window._fotoSet = async function(cid, datos)')};
${recortar('window._fotoGet = async function(cid)')};
${recortar('window._fotoMiniSet = async function(cid, mini)')};
${recortar('function _domicilioDesdeNominatim(d)')}
${recortar('window.obtenerUbicacionActualDirecta=function(targetInputId,btnEl)')};
${recortar('function mpReverseGeocode(lat,lng)')}
${recortar('function mpMostrarPrecision(acc)')}
${recortar('window.cerrarSelectorMapa=function()')};
${recortar('window.confirmarUbicacionMapa=function()')};
globalThis.__poner = (db, zonas) => { DB = db; ZONAS = zonas; };
globalThis.__mapa = (t, lat, lng) => { _mpTargetId = t; _mpLat = lat; _mpLng = lng; };
globalThis.__fmt = fmt; globalThis.__nominatim = _domicilioDesdeNominatim; globalThis.__reverso = mpReverseGeocode; globalThis.__precision = mpMostrarPrecision;
globalThis.__buscarDuplicados = buscarDuplicados; globalThis.__nombreSimilar = nombreSimilar; globalThis.__ek = k => { _ek = k; };`, ctx);
vm.runInContext(fotosJs.replace(/^export\s+/gm, '') + '\nglobalThis.__reducir = _reducir; globalThis.__pesoKB = _pesoKB; globalThis.__st = () => _st;', ctx);
fmtReal = ctx.__fmt;
// Los oyentes de las dos hojas los enganchan las funciones reales, una sola vez.
vm.runInContext('_prepararListenersNuevoCliente(window.Capacitor.Plugins.NativeSheet); _prepararListenersEditarCliente(window.Capacitor.Plugins.NativeSheet);', ctx);
async function drenar() { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); }

function ponerZonas(nodo) {
  const data = nodo;
  return (data && typeof data === 'object') ? Object.values(data).filter(Boolean).sort() : [];
}

/**
 * NUEVO por el camino del gestor: las fotos pasan por fotosSetDesdeNativo
 * (lo que hacía la hoja antes de guardar), los datos por el oyente
 * continuarNuevoCliente (la zona nueva se agrega como opción y al
 * catálogo), el domicilio y las coordenadas se escriben directo como en
 * escribirCamposYGuardar, y luego guardarCliente(); si sale el diálogo de
 * duplicados y el caso lo confirma, «Registrar de todas formas».
 */
async function nuevoJs(caso) {
  RELOJ.ahora = caso.ahora; E.log = []; E.escrito = []; E.red = caso.red || 'ok'; E.dups = null; E.alertas = [];
  DOM = nuevoDom();
  ctx.__poner(structuredClone(caso.db), ponerZonas(caso.zonas));
  sb.fotosLimpiar('f');
  for (const tipo of ['persona', 'domicilio']) {
    const u = caso.fotos[tipo];
    if (!u) continue;
    await sb.fotosSetDesdeNativo('f', tipo, u);
    if (sb.__nuevoClienteFotoGuardarErr) return { fotoError: String(sb.__nuevoClienteFotoGuardarErr) };
  }
  const c = caso.campos;
  E.oyentes.continuarNuevoCliente({ num: c.num, nombre: c.nombre, telefono: c.telefono, tipo: c.tipo, deuda: c.deuda, inicial: c.inicial, npagos: c.npagos, cuota: c.cuota, fecha: c.fecha, diaPago: c.diaPago, zona: c.zona, notas: c.notas });
  DOM['f-domicilio'].value = c.domicilio; DOM['f-domicilio-lat'].value = c.domLat; DOM['f-domicilio-lng'].value = c.domLng;
  DOM['form-msg'].textContent = '';
  let lanzo = null;
  try { await sb.guardarCliente(); } catch (err) { lanzo = String(err && err.message || err); }
  // El diálogo nativo lee cada campo con optString: un número se ve como su texto.
  let dups = E.dups && E.dups.map(o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? v : String(v)])));
  if (!lanzo && dups && caso.confirmar) { try { await sb._dupCallback(); } catch (err) { lanzo = String(err && err.message || err); } }
  await drenar();
  return { lanzo, msg: DOM['form-msg'].textContent, log: E.log, dups, escrito: E.escrito };
}
/** Lo que pasa con Kotlin, en el mismo formato. */
function nuevoKotlin(caso) {
  for (const tipo of ['persona', 'domicilio']) {
    const u = caso.fotos[tipo];
    if (!u) continue;
    const r = k_reducir(u, k_maxLado(tipo));
    const kb = k_pesoKB(r.split(',')[1].length);
    if (kb > K_FOTO.LIMITE_KB) return { fotoError: k_demasiadoPesada(tipo, kb) };
  }
  const cartera = Object.entries(JSON.parse(JSON.stringify(caso.db)));
  let paso = k_nuevo(caso.campos, cartera, caso.zonas, false, caso.ahora);
  let dups = null;
  if (paso.tipo === 'Duplicados') { dups = paso.lista; if (!caso.confirmar) return { lanzo: null, msg: '', log: [], dups, escrito: [], paso }; paso = k_nuevo(caso.campos, cartera, caso.zonas, true, caso.ahora); }
  if (paso.tipo === 'Aviso') return { lanzo: null, msg: paso.texto, log: [], dups, escrito: [], paso };
  if (paso.tipo === 'Rechazada') return { lanzo: null, msg: paso.texto, log: ['sync:' + K_TXT.GUARDANDO, 'err:' + paso.badge], dups, escrito: [], paso };
  const escrito = [];
  if (paso.zonaNueva != null) escrito.push({ tipo: 'push', ruta: 'zonas', valor: paso.zonaNueva });
  escrito.push({ tipo: 'push', ruta: 'clientes', valor: JSON.parse(JSON.stringify(paso.valor)) });
  if (caso.red !== 'rechaza') {
    const fotos = { persona: { conocida: true, dataUrl: caso.fotos.persona ? k_reducir(caso.fotos.persona, k_maxLado('persona')) : null }, domicilio: { conocida: true, dataUrl: caso.fotos.domicilio ? k_reducir(caso.fotos.domicilio, k_maxLado('domicilio')) : null } };
    escrito.push(...escriturasDeFotos('-NUEVO', k_planFotos(fotos.persona, fotos.domicilio, caso.ahora)));
    escrito.push({ tipo: 'update', ruta: 'clientes/-NUEVO', valor: k_planFotos(fotos.persona, fotos.domicilio, caso.ahora).banderas });
  }
  const log = ['sync:' + K_TXT.GUARDANDO, caso.red === 'rechaza' ? 'err:' + K_TXT.BADGE_ERROR_NUEVO : 'ok:' + paso.badge];
  return { lanzo: null, msg: caso.red === 'rechaza' ? K_TXT.ERROR_CONEXION : paso.exito, log, dups, escrito, paso };
}
function escriturasDeFotos(k, plan) {
  const out = [];
  if (plan.nodo) out.push({ tipo: 'update', ruta: 'fotosClientes/' + k, valor: plan.nodo });
  if (plan.tocarMini) {
    if (plan.mini) out.push({ tipo: 'update', ruta: 'fotosMini', valor: { [k]: k_reducir(plan.mini, K_FOTO.MINI_LADO) } });
    else out.push({ tipo: 'remove', ruta: 'fotosMini/' + k });
  }
  return out;
}

/**
 * EDITAR por el camino del gestor: openEditModal (arma lo que ve la hoja
 * y deja lat/lng en los ocultos), las fotos se cargan, el gestor cambia
 * o quita alguna (fotosSetDesdeNativo / fotoQuitar), y el oyente
 * guardarEdicionCliente llena e-* y llama a guardarEdicion().
 */
async function edicionJs(caso) {
  RELOJ.ahora = caso.ahora; E.log = []; E.escrito = []; E.red = caso.red || 'ok'; E.alertas = []; E.editarArgs = null;
  E.fotosDB = structuredClone(caso.fotosDB || {}); E.fotoGetFalla = !!caso.fotoGetFalla;
  DOM = nuevoDom();
  ctx.__poner(structuredClone(caso.db), ponerZonas(caso.zonas));
  sb.openEditModal(caso.clave);
  const args = E.editarArgs;
  const ocultos = { domLat: DOM['e-domicilio-lat'].value, domLng: DOM['e-domicilio-lng'].value };
  await drenar();   // fotosCargar
  for (const [tipo, que] of Object.entries(caso.cambiosFoto || {})) {
    if (que === 'quitar') sb.fotoQuitar('e', tipo);
    else {
      await sb.fotosSetDesdeNativo('e', tipo, que);
      if (sb.__nuevoClienteFotoGuardarErr) return { args, ocultos, fotoError: String(sb.__nuevoClienteFotoGuardarErr) };
    }
  }
  E.escrito = [];
  const c = caso.campos;
  E.oyentes.guardarEdicionCliente({ clienteId: caso.clave, nombre: c.nombre, telefono: c.telefono, tipo: c.tipo, deuda: c.deuda, inicial: c.inicial, npagos: c.npagos, cuota: c.cuota, fecha: c.fecha, diaPago: c.diaPago, zona: c.zona, domicilio: c.domicilio, notas: c.notas });
  await drenar();
  return { args, ocultos, msg: DOM['edit-msg'].textContent, log: E.log, escrito: E.escrito };
}
function edicionKotlin(caso) {
  const crudo = JSON.parse(JSON.stringify(caso.db[caso.clave]));
  const cargadas = caso.fotoGetFalla ? null : (caso.fotosDB || {})[caso.clave] || {};
  const foto = tipo => {
    const que = (caso.cambiosFoto || {})[tipo];
    if (que === 'quitar') return { conocida: true, dataUrl: null };
    if (que) return { conocida: true, dataUrl: k_reducir(que, k_maxLado(tipo)) };
    if (cargadas == null) return { conocida: false };
    return { conocida: true, dataUrl: cargadas[tipo] || null };
  };
  for (const [tipo, que] of Object.entries(caso.cambiosFoto || {})) {
    if (que === 'quitar') continue;
    const kb = k_pesoKB(k_reducir(que, k_maxLado(tipo)).split(',')[1].length);
    if (kb > K_FOTO.LIMITE_KB) return { fotoError: k_demasiadoPesada(tipo, kb) };
  }
  const plan = k_planFotos(foto('persona'), foto('domicilio'), caso.ahora);
  // La hoja muestra lo de alAbrirEdicion; los campos del caso son lo que el gestor dejó escrito, y lat/lng
  // son los ocultos de la hoja (que el caso no cambia).
  const campos = { ...caso.campos, domLat: k_alAbrirEdicion(crudo).domLat, domLng: k_alAbrirEdicion(crudo).domLng };
  const paso = k_edicion(campos, crudo, plan.banderas);
  if (paso.tipo === 'Aviso') return { msg: paso.texto, log: [], escrito: [], paso, plan };
  if (paso.tipo === 'Rechazada') return { msg: paso.texto, log: ['sync:' + K_TXT.GUARDANDO, 'err:' + paso.badge], escrito: [], paso, plan };
  const ok = caso.red !== 'rechaza';
  // Con el servidor rechazando, el _fotoSet de JS falla y ya no llega a la
  // miniatura; Kotlin encola todo de una vez (y el servidor lo rechaza igual).
  const escrito = [...escriturasDeFotos(caso.clave, plan).filter(w => ok || !w.ruta.startsWith('fotosMini')), { tipo: 'update', ruta: 'clientes/' + caso.clave, valor: JSON.parse(JSON.stringify(paso.valor)) }];
  return { msg: ok ? paso.exito : K_TXT.ERROR_EDICION, log: ['sync:' + K_TXT.GUARDANDO, ok ? 'ok:' + paso.badge : 'err:' + K_TXT.BADGE_ERROR_EDICION], escrito, paso, plan };
}
/**
 * Lo que la hoja de editar del camino de JS pone con los argumentos de
 * openEditModal (getString + EditarClienteSheet). v421: el día pasa por
 * FormularioCliente.diaParaEditar y el Spinner lo lleva aunque no sea de
 * la lista (antes: `K_DIAS[max(0, indexOf)]`, o sea «Lunes»).
 */
function hojaEditarV418(args, ocultos) {
  const getString = (v, def) => v == null ? def : typeof v === 'string' ? v : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(v)) : typeof v === 'boolean' ? String(v) : JSON.stringify(v);
  const tipo = getString(args.tipo, 'convenio');
  const dia = k_diaParaEditar(getString(args.diaPago, 'Lunes'));
  const opciones = k_opcionesDeDia(dia);
  return {
    nombre: getString(args.nombre, ''), telefono: getString(args.telefono, ''), tipo: tipo.trim() === '' ? 'convenio' : tipo,
    deuda: getString(args.deuda, ''), inicial: getString(args.inicial, '0'), npagos: getString(args.npagos, ''), cuota: getString(args.cuota, ''),
    fecha: getString(args.fecha, ''), diaPago: opciones[Math.max(0, opciones.indexOf(dia))], zona: getString(args.zona, ''), notas: getString(args.notas, ''),
    domicilio: getString(args.domicilio, ''), domLat: ocultos.domLat, domLng: ocultos.domLng,
  };
}

// ════════════════════════════════════════════════════════════════════
// DATOS AL AZAR, CON LAS TRAMPAS DE LA CARTERA
// ════════════════════════════════════════════════════════════════════
let semilla = 20260929;
const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; };
const uno = arr => arr[Math.floor(azar() * arr.length)];
const AHORA = new REAL_DATE(2026, 8, 28, 12, 0, 0).getTime();
const NOMBRES = ['Ana López', 'LÓPEZ ANA', 'YANEZ ESPINOZA JORGE', 'Jorge Yañez Espinoza', 'MARÍA ZÚÑIGA', 'maria zuñiga', 'Ñandú Peña', 'Ana', 'Pedro', 'josé ángel garcía', 'GARCIA JOSE ANGEL'];
const DECORA = [s => s, s => s, s => ' ' + s + ' ', s => '\u00A0' + s, s => s + '\uFEFF', s => s.replace(' ', '\n'), s => s.toUpperCase(), s => s + ' Jr'];
const nombreAlAzar = () => uno(DECORA)(uno(NOMBRES));
const TELEFONOS = ['8341234567', '834 123 4567', '(834)123-45-67', '834-123-4567', '8349876543', '12345', '1234567', '', '834123456\n7', '+52 834 123 4567'];
const MONTOS = ['5000', '5,000', '$800', ' 12 ', '12.5.3', '1e3', '', '0', '-5', 'abc', '.5', '0x10', 'Infinity', '400.50', '\u00A0300', '1250', '304.5', '10\n00'];
const PAGOS = ['10', '12', '10.7', '0x10', '', '0', '-0', ' 12', '1e2', 'abc', '20', '30'];
const INICIAL = ['0', '', '1000', 'abc', '-0', '500.5', ' 200'];
const FECHAS = ['', '', '2026-09-29', '2026-02-30', '2026-9-3', '2026-13-01', ' 2026-09-29', '2024-02-29', '2025-02-29', '0000-01-01', '2026-01-05', '2025-12-31'];
const DIAS_ALAZAR = [...K_DIAS, ...K_DIAS, 'lunes', ' Martes ', 'Miercoles'];
const ZONAS_ALAZAR = ['', '', 'Centro', ' Centro ', 'Mainero', 'Nueva Zona', 'Cambio de domicilio', 'Jaumave', '123', 'Col. Nueva Tamaulipas y más largo', 'centro'];
const DOMICILIOS = ['', 'Calle Hidalgo 12, Col. Centro', 'Madero 12\nCol. Centro', ' Av. 17 ', 'Lat 23.73690, Lng -99.14110'];
const COORDS = ['', '', '23.7369', '-99.1411', ' 23.7 ', '23.736945', 'abc'];

function clienteCarteraAlAzar(i) {
  const c = {};
  const n = azar();
  c.nombre = n < 0.04 ? 12345 : n < 0.08 ? '' : n < 0.11 ? undefined : nombreAlAzar();
  const t = azar();
  c.telefono = t < 0.04 ? 8341234567 : t < 0.1 ? undefined : t < 0.3 ? uno(['12345', '1234567']) : uno(TELEFONOS);
  c.numCliente = azar() < 0.1 ? 1234567890 + i : '01020' + String(10000 + i) + '0000' + String(100 + i);
  c.zona = uno(ZONAS_ALAZAR);
  if (azar() < 0.3) c.tipo = uno(['convenio', 'ruta', '']);
  for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k];
  return c;
}
function carteraAlAzar() {
  const n = Math.floor(azar() * 9);
  const db = {};
  const claves = [];
  for (let i = 0; i < n; i++) claves.push(azar() < 0.1 ? String(100 + i) : '-N' + String.fromCharCode(65 + i) + 'x' + i);
  // En el orden de Firebase: enteros primero (ascendentes), luego textos.
  claves.sort((a, b) => { const ea = /^\d+$/.test(a), eb = /^\d+$/.test(b); if (ea && eb) return +a - +b; if (ea) return -1; if (eb) return 1; return a < b ? -1 : 1; });
  claves.forEach((k, i) => { db[k] = clienteCarteraAlAzar(i); });
  return db;
}
function zonasAlAzar() {
  const r = azar();
  if (r < 0.1) return null;
  if (r < 0.15) return ['Centro', null, 'Mainero'];
  const o = {};
  const base = ['Centro', 'Mainero', 'Jaumave', 'Cambio de domicilio', '', 'centro', 123, 'Pedregal'];
  for (let i = 0; i < base.length; i++) if (azar() < 0.6) o['-Z' + i] = base[i];
  return o;
}
function camposAlAzar(db) {
  const existentes = Object.values(db).map(c => c.numCliente).filter(x => typeof x === 'string');
  const num = azar() < 0.08 && existentes.length ? uno(existentes) : uno(['', ' ', '0102012345000012345', '01020 1234500001234', '0102012345000012346\n', '\u00A001020123450000123']);
  return {
    num, nombre: azar() < 0.05 ? '' : nombreAlAzar(), telefono: uno(TELEFONOS), tipo: azar() < 0.25 ? 'ruta' : 'convenio',
    deuda: uno(MONTOS), inicial: uno(INICIAL), npagos: uno(PAGOS), cuota: uno(MONTOS), fecha: uno(FECHAS), diaPago: uno(DIAS_ALAZAR),
    zona: uno(ZONAS_ALAZAR), notas: uno(['', 'Referencia: portón verde', 'dos\nrenglones', '  ']), domicilio: uno(DOMICILIOS),
    domLat: uno(COORDS), domLng: uno(COORDS),
  };
}
function camposBuenosAlAzar(db) {
  const c = camposAlAzar(db);
  if (azar() < 0.7) { c.deuda = uno(['5000', '4550', '1250.5', '12000']); c.cuota = uno(['400', '304.5', '250']); }
  if (azar() < 0.7) c.npagos = uno(['10', '12', '20', '10.7', '0x10', '1e2', ' 12', '30']);
  if (azar() < 0.2) c.telefono = uno(['12345', '1234567', '123-4567']);
  if (azar() < 0.7) { c.num = '0102012345' + String(Math.floor(azar() * 1e9)).padStart(9, '0'); c.nombre = nombreAlAzar(); }
  if (azar() < 0.6) { c.domLat = uno(['', '23.7369', '23.736945']); c.domLng = uno(['', '-99.1411', '-99.141105']); }
  return c;
}
function fotoAlAzar() {
  const w = uno([1600, 1200, 900, 640, 480, 1599, 1333, 1601]), h = uno([1200, 1600, 900, 480, 640, 1067, 1601]);
  return fotoFalsa(w, h, Math.floor(azar() * 2600000) + 20000);
}
function casoNuevoAlAzar(op = {}) {
  const db = carteraAlAzar();
  const campos = azar() < 0.5 ? camposBuenosAlAzar(db) : camposAlAzar(db);
  if (op.nombreUnico) {
    // Para la prueba negativa del teléfono: ningún nombre parecido que tape la comparación de dígitos.
    campos.nombre = 'Zacarías Quintanilla Ybarra';
    for (const c of Object.values(db)) if (typeof c.nombre !== 'string' || c.nombre === '' || /Zacar/.test(c.nombre)) c.nombre = 'Pedro Pérez';
    if (azar() < 0.5) campos.telefono = uno(['12345', '1234567', '123-4567']);
  }
  const fotos = {};
  if (azar() < 0.35) fotos.persona = fotoAlAzar();
  if (azar() < 0.25) fotos.domicilio = fotoAlAzar();
  return { db, zonas: zonasAlAzar(), campos, fotos, confirmar: azar() < 0.6, red: azar() < 0.05 ? 'rechaza' : 'ok', ahora: AHORA + Math.floor(azar() * 720) * 1800000 };
}
function casoEdicionAlAzar() {
  const db = carteraAlAzar();
  const clave = '-EDITA';
  const c = clienteCarteraAlAzar(99);
  c.nombre = azar() < 0.1 ? 12345 : nombreAlAzar();
  c.telefono = azar() < 0.1 ? 8341234567 : uno(TELEFONOS.filter(Boolean));
  c.deudaTotal = uno([5000, 4550.5, '5,000', '6000', undefined, 0]);
  c.pagoInicial = uno([0, 500, undefined, '1000']);
  c.numeroPagos = uno([10, 12, '20', undefined]);
  c.cuotaSemanal = uno([400, 304.5, '250', undefined]);
  c.fechaInicio = uno(['2026-07-20', '', '2026-7-20', undefined, '2026-02-30']);
  c.diaPago = uno([...K_DIAS, 'lunes', 'Miercoles', undefined]);
  c.zona = uno(['Centro', 'Cambio de domicilio', '', 'Zona fuera del catálogo', undefined]);
  if (azar() < 0.3) c.noContactable = uno([true, false, 'si']);
  if (azar() < 0.3) c.zonaOriginal = uno(['Mainero', '', 'Centro', 7]);
  c.domicilio = uno(DOMICILIOS);
  c.notas = uno(['', 'portón verde', undefined]);
  const lat = azar();
  if (lat < 0.4) { c.domLat = uno([23.7369, 23.736945, '23.7']); c.domLng = uno([-99.1411, -99.141105, '-99.1']); }
  else if (lat < 0.43) { c.domLat = 'abc'; c.domLng = -99.1; }
  c.historialPagos = [{ fecha: '21/9/2026', monto: 400, nota: '' }];
  c.pagosRealizados = 3;
  c.pagoRequerido = 1200;
  if (azar() < 0.4) c.fotoPersona = true;
  for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k];
  db[clave] = c;
  const fotosDB = {};
  if (azar() < 0.5) fotosDB[clave] = { persona: azar() < 0.7 ? fotoFalsa(640, 480, 60000) : null, domicilio: azar() < 0.5 ? fotoFalsa(900, 675, 90000) : null, actualizado: '2026-01-01T00:00:00.000Z' };
  for (const k of Object.keys(fotosDB[clave] || {})) if (fotosDB[clave][k] == null) delete fotosDB[clave][k];
  const cambiosFoto = {};
  if (azar() < 0.2) cambiosFoto.persona = azar() < 0.5 ? 'quitar' : fotoAlAzar();
  if (azar() < 0.15) cambiosFoto.domicilio = azar() < 0.5 ? 'quitar' : fotoAlAzar();
  // Lo que el gestor deja escrito: lo que ya estaba (a veces) o algo nuevo.
  const base = k_alAbrirEdicion(JSON.parse(JSON.stringify(c)));
  const nuevo = camposBuenosAlAzar(db);
  const campos = {};
  for (const k of ['nombre', 'telefono', 'tipo', 'deuda', 'inicial', 'npagos', 'cuota', 'fecha', 'diaPago', 'zona', 'notas', 'domicilio']) campos[k] = azar() < 0.6 ? base[k] : nuevo[k];
  if (azar() < 0.2) campos.zona = 'Cambio de domicilio';
  return { db, clave, zonas: zonasAlAzar(), campos, fotosDB, fotoGetFalla: azar() < 0.1, cambiosFoto, red: azar() < 0.05 ? 'rechaza' : 'ok', ahora: AHORA + Math.floor(azar() * 720) * 1800000 };
}

// ════════════════════════════════════════════════════════════════════
// FormularioClienteTest.kt, GENERADO DESDE EL JS REAL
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
  if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) < 9e15 ? String(v) + 'L' : (String(v).includes('.') || /e/.test(String(v)) ? String(v) : String(v) + '.0');
  if (Array.isArray(v)) return v.length ? 'listOf<Any?>(\n' + v.map(x => s1 + kt(x, s1)).join(',\n') + '\n' + s + ')' : 'emptyList<Any?>()';
  const ks = Object.keys(v);
  return ks.length ? 'linkedMapOf<String, Any?>(\n' + ks.map(k => s1 + ktCadena(k) + ' to ' + kt(v[k], s1)).join(',\n') + '\n' + s + ')' : 'linkedMapOf<String, Any?>()';
}
/** Un Double de Kotlin escrito para que no lo lea como Int. */
const ktD = x => { const t = String(x); return /[.eE]/.test(t) ? t : t + '.0'; };
const ktCampos = (c, s) => 'FormularioCliente.Campos(\n' + Object.keys(c).map(k => s + '    ' + k + ' = ' + ktCadena(c[k])).join(',\n') + '\n' + s + ')';
const ktCartera = (db, s) => { const e = Object.entries(JSON.parse(JSON.stringify(db))); return e.length ? 'listOf<Pair<String, Map<String, Any?>>>(\n' + e.map(([k, v]) => s + '    ' + ktCadena(k) + ' to ' + kt(v, s + '    ')).join(',\n') + '\n' + s + ')' : 'emptyList<Pair<String, Map<String, Any?>>>()'; };
const CAMPOS_BASE = { num: '01020123450000123', nombre: 'Ana López', telefono: '834 123 4567', tipo: 'convenio', deuda: '5000', inicial: '1000', npagos: '10', cuota: '400', fecha: '2026-09-28', diaPago: 'Lunes', zona: 'Centro', notas: 'portón verde', domicilio: 'Hidalgo 12, Col. Centro', domLat: '23.7369', domLng: '-99.1411' };
const CARTERA_BASE = { '-Na1': { nombre: 'YANEZ ESPINOZA JORGE', telefono: '8349876543', numCliente: '01020123450000999', zona: 'Mainero' }, '-Nb2': { nombre: 'Pedro Pérez', telefono: '(834) 555-12-12', numCliente: '01020123450000777', zona: 'Centro' } };
const ZONAS_BASE = { '-Z1': 'Mainero', '-Z2': 'Centro', '-Z3': 'Jaumave' };
const AHORA_TARDE = new REAL_DATE(2026, 8, 28, 20, 30, 0).getTime();   // 20:30 en Monterrey: en UTC ya es el 29
const CASOS_NUEVO = [
  ['normal', 'un convenio completo', { campos: CAMPOS_BASE }],
  ['ruta', 'ruta: sin montos, un pago, deuda 0', { campos: { ...CAMPOS_BASE, tipo: 'ruta', deuda: '', cuota: '', npagos: '' } }],
  ['faltanCampos', 'sin cuota', { campos: { ...CAMPOS_BASE, cuota: '' } }],
  ['numeroRepetido', 'el número ya existe', { campos: { ...CAMPOS_BASE, num: '01020123450000999' } }],
  ['duplicadoPorTelefono', 'mismo teléfono con otro formato: diálogo', { campos: { ...CAMPOS_BASE, telefono: '834-987-6543', nombre: 'Otra Persona' } }],
  ['duplicadoPorNombre', 'nombre contenido en otro: diálogo', { campos: { ...CAMPOS_BASE, nombre: 'yanez espinoza' } }],
  ['duplicadoForzado', 'el gestor registra de todas formas', { campos: { ...CAMPOS_BASE, nombre: 'Pedro Pérez' }, forzar: true }],
  ['zonaNueva', 'zona escrita que no está en el catálogo', { campos: { ...CAMPOS_BASE, zona: ' Pedregal ' } }],
  ['sinFechaDeNoche', 'sin fecha a las 20:30: la de HOY en el reloj del teléfono (v421; antes la de UTC, que ya era mañana)', { campos: { ...CAMPOS_BASE, fecha: '' }, ahora: AHORA_TARDE }],
  ['fechaInvalida', '2026-02-30 no es fecha: la de hoy', { campos: { ...CAMPOS_BASE, fecha: '2026-02-30' } }],
  ['espaciosDeJs', 'NBSP y BOM alrededor (Kotlin no quita el BOM; JS sí)', { campos: { ...CAMPOS_BASE, nombre: '\u00A0Ana López\uFEFF', num: '\uFEFF01020123450000123 ' } }],
  ['saltosDeLinea', 'los saltos de línea se van del campo de texto', { campos: { ...CAMPOS_BASE, domicilio: 'Madero 12\nCol. Centro', notas: 'dos\r\nrenglones' } }],
  ['montosRaros', '"5,000" es 5, "10.7" pagos son 10, "0x10" de cuota es 0', { campos: { ...CAMPOS_BASE, deuda: '5,000', npagos: '10.7', cuota: '400abc', inicial: 'abc' } }],
  ['pagosHex', 'parseInt("0x10") = 16', { campos: { ...CAMPOS_BASE, npagos: '0x10' } }],
  ['sinCoordenadas', 'sin ubicación: domLat y domLng null, nunca 0', { campos: { ...CAMPOS_BASE, domLat: '', domLng: '' } }],
  ['coordenadaIlegible', 'una coordenada que no es número: Firebase rechaza', { campos: { ...CAMPOS_BASE, domLat: 'abc' } }],
  ['deudaInfinita', '"Infinity" pasa la validación y Firebase lo rechaza', { campos: { ...CAMPOS_BASE, deuda: 'Infinity' } }],
  ['clienteSinNombre', 'un cliente sin nombre en la cartera ya no es «posible duplicado» de toda alta (v421)', { campos: CAMPOS_BASE, db: { ...CARTERA_BASE, '-Nc3': { telefono: '8341111111', numCliente: '1' } } }],
  ['carteraConNumeros', 'teléfono y nombre guardados como NÚMERO en la cartera: se comparan por su texto (v421; JS lanzaba y el alta no se guardaba)', { campos: { ...CAMPOS_BASE, telefono: '834-987-6543', nombre: 'Otra Persona' }, db: { ...CARTERA_BASE, '-Nc4': { nombre: 12345, telefono: 8349876543, numCliente: '01020123450000555' } } }],
];
const CASOS_EDICION = [
  ['normal', 'cambia nombre y cuota; historial y capa del banco no se tocan', { campos: { ...CAMPOS_BASE, nombre: 'Ana María López', cuota: '450' }, prev: { nombre: 'Ana López', zona: 'Centro', historialPagos: [{ fecha: '21/9/2026', monto: 400 }], pagosRealizados: 3, pagoRequerido: 1200 } }],
  ['aNoContactable', 'pasa a «Cambio de domicilio»: guarda la zona de antes', { campos: { ...CAMPOS_BASE, zona: 'Cambio de domicilio' }, prev: { zona: 'Mainero' } }],
  ['conservaZonaOriginal', 'ya tenía zonaOriginal: se conserva', { campos: { ...CAMPOS_BASE, zona: 'Cambio de domicilio' }, prev: { zona: 'Cambio de domicilio', zonaOriginal: 'Centro', noContactable: true } }],
  ['saleDeNoContactable', 'deja «Cambio de domicilio»: se reactiva', { campos: { ...CAMPOS_BASE, zona: 'Centro' }, prev: { zona: 'Cambio de domicilio', noContactable: true, zonaOriginal: 'Centro' } }],
  ['conBanderas', 'con las banderas de fotos al final', { campos: CAMPOS_BASE, prev: {}, fotos: { persona: 'data:image/jpeg;base64,PERSONA' } }],
  ['rutaSinFecha', 'ruta y sin fecha: fechaInicio vacía (al editar no hay fecha por omisión)', { campos: { ...CAMPOS_BASE, tipo: 'ruta', fecha: '' }, prev: {} }],
  ['faltanCampos', 'sin teléfono', { campos: { ...CAMPOS_BASE, telefono: '  ' }, prev: {} }],
  ['coordenadaIlegible', 'coordenada ilegible guardada: Firebase rechaza', { campos: { ...CAMPOS_BASE, domLat: '[object Object]' }, prev: {} }],
  ['deudaConComas', 'montos guardados como texto con comas y «$»: «5,000» es 5000 (v421; antes 5)', { campos: { ...CAMPOS_BASE, deuda: '5,000', inicial: '$1,000', cuota: '$ 400' }, prev: { deudaTotal: '5,000' } }],
];
const CRUDOS_EDICION = [
  ['completo', { nombre: 'Ana López', telefono: '8341234567', tipo: '', deudaTotal: 5000, pagoInicial: 0, numeroPagos: 10, cuotaSemanal: 304.5, fechaInicio: '2026-07-20', diaPago: 'Miércoles', zona: 'Centro', domicilio: 'Hidalgo 12', notas: 'x', domLat: 23.7369, domLng: -99.1411 }],
  ['numerosYTextos', { nombre: 12345, telefono: 8341234567, tipo: 'ruta', deudaTotal: '5,000', numeroPagos: '20', diaPago: 'miercoles', zona: 'Fuera', domLat: '23.7' }],
  ['vacio', {}],
  ['diaFueraDeLista', { nombre: 'Ana', telefono: '8341234567', diaPago: 'Diario' }],
  ['diaConEspaciosYMayusculas', { nombre: 'Ana', telefono: '8341234567', diaPago: ' SABADO ' }],
];
const CASOS_RESUMEN = [
  ['convenio', 'convenio', '5000', '1000', '10', '400', '2026-09-28'],
  ['sinInicial', 'convenio', '4000', '0', '10', '400', ''],
  ['ruta', 'ruta', '5000', '0', '10', '400', '2026-09-28'],
  ['vacio', 'convenio', '', '', '', '', ''],
  ['decimales', 'convenio', '1250.5', '100.25', '12', '304.5', '2026-02-28'],
  ['fechaMala', 'convenio', '5000', '0', '10', '400', '2026-02-30'],
  ['pagosEnormes', 'convenio', '5000', '0', '99999999999', '400', '2026-01-01'],
  ['hex', 'convenio', '0x10', '', '0x10', '', '2026-09-28'],
];
const CASOS_NOMINATIM = [
  ['completo', { address: { road: 'Calle Francisco I. Madero', house_number: '12', neighbourhood: 'Centro', city: 'Victoria' }, display_name: 'Calle Francisco I. Madero, Centro, Victoria, Tamaulipas, 87000, México' }],
  ['sinNumero', { address: { pedestrian: 'Andador 5', suburb: 'Mainero' }, display_name: 'x' }],
  ['soloColonia', { address: { quarter: 'Pedregal' }, display_name: 'x' }],
  ['nada', { address: { state: 'Tamaulipas' }, display_name: 'Tamaulipas, México' }],
  ['sinAddress', { display_name: 'Algún lugar' }],
  ['error', { error: 'Unable to geocode' }],
  ['numero', { address: { road: 'Calle 17', house_number: 305 } }],
];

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
 * FormularioClienteTest — nuevo y editar cliente, igual que JS (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-formularios.mjs --junit-kotlin \\
 *         > native-plugins/nucleo/test/mx/controla/convau/FormularioClienteTest.kt
 *
 * Los esperados salen de EJECUTAR guardarCliente, guardarEdicion,
 * openEditModal, buscarDuplicados, actualizarResumenNuevo,
 * fotosGuardarPara, _reducir, _pesoKB, _domicilioDesdeNominatim,
 * mpReverseGeocode, mpMostrarPrecision y confirmarUbicacionMapa de
 * www/index.html y www/fotos-cliente.js, con un DOM y un Firebase de
 * mentira. La zona horaria va fija (Monterrey).
 *
 * Aquí se prueba además lo que la herramienta no puede: el trim de JS
 * contra el de Kotlin, lowercase(Locale.ROOT) contra toLowerCase, los
 * dígitos de toFixed y de numeroJs, y los Long/Double que ve Firebase.
 */
class FormularioClienteTest {

    private val monterrey = TimeZone.getTimeZone("America/Monterrey")

    private fun enMonterrey(bloque: () -> Unit) {
        val antes = TimeZone.getDefault()
        try {
            TimeZone.setDefault(monterrey)
            bloque()
        } finally {
            TimeZone.setDefault(antes)
        }
    }

    private fun hora(anio: Int, mes: Int, dia: Int, h: Int, m: Int): Long = Calendar.getInstance(monterrey).apply {
        clear(); set(anio, mes - 1, dia, h, m, 0)
    }.timeInMillis
`);
  return (async () => {
    // ── NUEVO ──
    for (const [nombre, por, def] of CASOS_NUEVO) {
      const caso = { db: def.db || CARTERA_BASE, zonas: ZONAS_BASE, campos: def.campos, fotos: {}, confirmar: !!def.forzar, red: 'ok', ahora: def.ahora || AHORA };
      const js = await nuevoJs(caso);
      const k = nuevoKotlin(caso);
      const quitaPaso = x => { const { paso, ...r } = x; return r; };
      if (JSON.stringify(quitaPaso(k)) !== JSON.stringify(js)) throw new Error('el port no da lo de JS en nuevo «' + nombre + '»:\n' + JSON.stringify(quitaPaso(k)) + '\n' + JSON.stringify(js));
      const d = new REAL_DATE(caso.ahora);
      p('    /** Nuevo: ' + por + '. */');
      p('    @Test');
      p(`    fun nuevo_${nombre}() = enMonterrey {`);
      p(`${S}val campos = ${ktCampos(caso.campos, S)}`);
      p(`${S}val cartera = ${ktCartera(caso.db, S)}`);
      p(`${S}val zonas = ${kt(caso.zonas, S)}`);
      p(`${S}val ahora = hora(${d.getFullYear()}, ${d.getMonth() + 1}, ${d.getDate()}, ${d.getHours()}, ${d.getMinutes()})`);
      let paso = k_nuevo(caso.campos, Object.entries(JSON.parse(JSON.stringify(caso.db))), caso.zonas, false, caso.ahora);
      if (paso.tipo === 'Duplicados') {
        p(`${S}val primero = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)`);
        p(`${S}assertTrue(primero.toString(), primero is FormularioCliente.Paso.Duplicados)`);
        p(`${S}assertNull(EspejoArbol.primeraDiferencia(${kt(js.dups, S)}, (primero as FormularioCliente.Paso.Duplicados).lista))`);
        if (!caso.confirmar) { p('    }'); p(''); continue; }
        paso = k_nuevo(caso.campos, Object.entries(JSON.parse(JSON.stringify(caso.db))), caso.zonas, true, caso.ahora);
        p(`${S}val paso = FormularioCliente.nuevo(campos, cartera, zonas, true, ahora)`);
      } else {
        p(`${S}val paso = FormularioCliente.nuevo(campos, cartera, zonas, false, ahora)`);
      }
      if (paso.tipo === 'Aviso') p(`${S}assertEquals(FormularioCliente.Paso.Aviso(${ktCadena(js.msg)}), paso)`);
      else if (paso.tipo === 'Rechazada') {
        p(`${S}assertTrue(paso.toString(), paso is FormularioCliente.Paso.Rechazada)`);
        p(`${S}assertEquals(${ktCadena(js.msg)}, (paso as FormularioCliente.Paso.Rechazada).texto)`);
        p(`${S}// syncBadge: ${js.log.join(' → ')}`);
        p(`${S}assertEquals(${ktCadena(js.log[1].slice(4))}, paso.badge)`);
      } else {
        const push = js.escrito.find(w => w.ruta === 'clientes' && w.tipo === 'push');
        const zona = js.escrito.find(w => w.ruta === 'zonas');
        p(`${S}assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)`);
        p(`${S}paso as FormularioCliente.Paso.Escribir`);
        p(`${S}assertNull(EspejoArbol.primeraDiferencia(${kt(push.valor, S)}, paso.valor))`);
        p(`${S}assertEquals(${zona ? ktCadena(zona.valor) : 'null'}, paso.zonaNueva)`);
        p(`${S}assertEquals(${ktCadena(js.msg)}, paso.exito)`);
        p(`${S}assertEquals(${ktCadena(js.log[1].slice(3))}, paso.badge)`);
        p(`${S}// Firebase guarda Long los enteros: ${kt(push.valor.deudaTotal, '')} / ${kt(push.valor.numeroPagos, '')}`);
        p(`${S}assertTrue(paso.valor["numeroPagos"] is Long)`);
      }
      p('    }');
      p('');
    }
    // ── EDICIÓN ──
    for (const [nombre, por, def] of CASOS_EDICION) {
      const clave = '-K1';
      const fotos = def.fotos || {};
      const js = await edicionDirectaJs(clave, def.prev, def.campos, fotos);
      const band = k_planFotos({ conocida: true, dataUrl: fotos.persona ?? null }, { conocida: true, dataUrl: fotos.domicilio ?? null }, AHORA).banderas;
      const paso = k_edicion(def.campos, JSON.parse(JSON.stringify(def.prev)), band);
      const ok = paso.tipo === 'Aviso' || paso.tipo === 'Rechazada' ? paso.texto === js.msg && js.update === undefined
        : JSON.stringify(paso.valor) === JSON.stringify(js.update.valor) && paso.exito === js.msg;
      if (!ok) throw new Error('el port no da lo de JS en edición «' + nombre + '»: ' + JSON.stringify([paso, js]));
      p('    /** Editar: ' + por + '. */');
      p('    @Test');
      p(`    fun edicion_${nombre}() = enMonterrey {`);
      p(`${S}val campos = ${ktCampos(def.campos, S)}`);
      p(`${S}val prev: Map<String, Any?> = ${kt(JSON.parse(JSON.stringify(def.prev)), S)}`);
      p(`${S}val paso = FormularioCliente.edicion(campos, prev, ${kt(band, S)})`);
      if (paso.tipo === 'Aviso') p(`${S}assertEquals(FormularioCliente.Paso.Aviso(${ktCadena(js.msg)}), paso)`);
      else if (paso.tipo === 'Rechazada') {
        p(`${S}assertTrue(paso.toString(), paso is FormularioCliente.Paso.Rechazada)`);
        p(`${S}assertEquals(${ktCadena(js.msg)}, (paso as FormularioCliente.Paso.Rechazada).texto)`);
        p(`${S}assertEquals(${ktCadena(js.log[1].slice(4))}, paso.badge)`);
      } else {
        p(`${S}assertTrue(paso.toString(), paso is FormularioCliente.Paso.Escribir)`);
        p(`${S}paso as FormularioCliente.Paso.Escribir`);
        p(`${S}// Lo que escribió guardarEdicion (update de clientes/{k}); lo demás del cliente queda como estaba.`);
        p(`${S}assertNull(EspejoArbol.primeraDiferencia(${kt(js.update.valor, S)}, paso.valor))`);
        p(`${S}assertEquals(${ktCadena(js.msg)}, paso.exito)`);
        p(`${S}assertEquals(${ktCadena(js.log[1].slice(3))}, paso.badge)`);
        p(`${S}assertEquals(${'zonaOriginal' in js.update.valor}, paso.valor.containsKey("zonaOriginal"))`);
      }
      p('    }');
      p('');
    }
    // ── LO QUE MUESTRA LA HOJA AL EDITAR ──
    for (const [nombre, crudo] of CRUDOS_EDICION) {
      E.editarArgs = null; DOM = nuevoDom();
      ctx.__poner({ '-K1': structuredClone(crudo) }, []);
      sb.openEditModal('-K1');
      const visto = hojaEditarV418(E.editarArgs, { domLat: DOM['e-domicilio-lat'].value, domLng: DOM['e-domicilio-lng'].value });
      const k = k_alAbrirEdicion(JSON.parse(JSON.stringify(crudo)));
      const { num, ...kSinNum } = k;
      if (JSON.stringify(kSinNum) !== JSON.stringify(visto)) throw new Error('alAbrirEdicion «' + nombre + '»: ' + JSON.stringify([kSinNum, visto]));
      p('    /** Lo que la hoja de editar muestra al abrir: ' + nombre + '. */');
      p('    @Test');
      p(`    fun alAbrirEdicion_${nombre}() {`);
      p(`${S}val c: Map<String, Any?> = ${kt(JSON.parse(JSON.stringify(crudo)), S)}`);
      p(`${S}assertEquals(${ktCampos(k, S)}, FormularioCliente.alAbrirEdicion(c))`);
      p('    }');
      p('');
    }
    // ── EL DÍA DE PAGO AL EDITAR (v421) ──
    p('    /** v421: el día que no está tal cual en la lista se normaliza o se conserva; ya no se vuelve «Lunes». */');
    p('    @Test');
    p('    fun diaDePagoAlEditar() {');
    for (const d of ['Lunes', 'Miercoles', 'miércoles', 'lunes', ' Martes ', 'SÁBADO', 'sabado', 'Domingo ', 'Diario', 'Lunes y jueves', '', '   ']) {
      const r = k_diaParaEditar(d);
      p(`${S}assertEquals(${ktCadena(r)}, FormularioCliente.diaParaEditar(${ktCadena(d)}))`);
      p(`${S}assertEquals(listOf(${k_opcionesDeDia(r).map(ktCadena).join(', ')}), FormularioCliente.opcionesDeDia(${ktCadena(r)}))`);
    }
    p('    }');
    p('');
    // ── RESUMEN ──
    p('    @Test');
    p('    fun resumenEnVivo() = enMonterrey {');
    for (const [, tipo, deuda, inicial, npagos, cuota, fecha] of CASOS_RESUMEN) {
      const r = resumenJs(tipo, deuda, inicial, npagos, cuota, fecha, AHORA);
      p(`${S}assertEquals(${r == null ? 'null' : ktCadena(r)}, FormularioCliente.resumen(${[tipo, deuda, inicial, npagos, cuota, fecha].map(ktCadena).join(', ')}))`);
    }
    p('    }');
    p('');
    // ── DUPLICADOS Y MINÚSCULAS ──
    p('    @Test');
    p('    fun nombreSimilarComoJs() {');
    for (const [a, b] of [['İSTANBUL', 'i̇stanbul'], ['ΟΔΟΣ', 'οδος'], ['ÑANDÚ PEÑA', 'ñandú'], ['\u00A0Ana\uFEFF', 'ana'], ['', 'Ana'], ['Ana López', 'LÓPEZ ANA'], ['Straße', 'STRASSE']]) {
      p(`${S}assertEquals(${ctx.__nombreSimilar(a, b)}, FormularioCliente.nombreSimilar(${ktCadena(a)}, ${ktCadena(b)}))`);
    }
    p('    }');
    p('');
    // ── FOTOS ──
    p('    @Test');
    p('    fun fotosComoFotosClienteJs() {');
    for (const [w, h, lado] of [[1600, 1200, 640], [1200, 1600, 900], [640, 480, 640], [1601, 1067, 640], [1333, 1000, 900], [1599, 1601, 96], [100, 50, 96]]) {
      const cv = await medirReduccion(w, h, lado);
      p(`${S}assertEquals(listOf(${cv[0]}, ${cv[1]}), FormularioCliente.medidas(${w}, ${h}, ${lado}).toList())`);
    }
    for (const largo of [0, 1365, 546133, 546134, 546816, 547500]) p(`${S}assertEquals(${ctx.__pesoKB('data:image/jpeg;base64,' + 'A'.repeat(largo))}L, FormularioCliente.pesoKB(${largo}))`);
    const pesada = await (async () => { DOM = nuevoDom(); await sb.fotosSetDesdeNativo('f', 'domicilio', fotoFalsa(1600, 1200, 2000000)); return String(sb.__nuevoClienteFotoGuardarErr); })();
    const kbP = k_pesoKB(k_reducir(fotoFalsa(1600, 1200, 2000000), 900).split(',')[1].length);
    if (pesada !== k_demasiadoPesada('domicilio', kbP)) throw new Error('foto pesada: ' + pesada);
    p(`${S}assertEquals(${ktCadena(pesada)}, FormularioCliente.demasiadoPesada("domicilio", ${kbP}L))`);
    p(`${S}assertEquals(${K_FOTO.MAX_LADO_PERSONA}, FormularioCliente.MAX_LADO_PERSONA)`);
    p(`${S}assertEquals(${K_FOTO.MAX_LADO_DOMICILIO}, FormularioCliente.MAX_LADO_DOMICILIO)`);
    p(`${S}assertEquals(${K_FOTO.LIMITE_KB}, FormularioCliente.LIMITE_KB)`);
    p('    }');
    p('');
    p('    @Test');
    p('    fun planDeFotosComoFotosGuardarPara() {');
    {
      const ahora = AHORA;
      RELOJ.ahora = ahora; E.escrito = [];
      const st = ctx.__st();
      st.f = { persona: 'data:image/jpeg;base64,PERSONA', domicilio: null, cargadoDe: null };
      const banderas = await sb.fotosGuardarPara('-K1', 'f');
      const nodo = E.escrito.find(w => w.ruta === 'fotosClientes/-K1').valor;
      const d = new REAL_DATE(ahora);
      p(`${S}val plan = FormularioCliente.planFotos(FormularioCliente.Foto.Conocida("data:image/jpeg;base64,PERSONA"), FormularioCliente.Foto.Conocida(null), hora(${d.getFullYear()}, ${d.getMonth() + 1}, ${d.getDate()}, ${d.getHours()}, ${d.getMinutes()}))`);
      p(`${S}assertNull(EspejoArbol.primeraDiferencia(${kt(nodo, S)}, plan.nodo))`);
      p(`${S}assertNull(EspejoArbol.primeraDiferencia(${kt(banderas, S)}, plan.banderas))`);
      p(`${S}assertTrue(plan.tocarMini)`);
      p(`${S}assertEquals("data:image/jpeg;base64,PERSONA", plan.mini)`);
      p(`${S}// Lo que no se pudo leer no se toca (JS lo borraba): sin nodo, sin banderas, sin miniatura.`);
      p(`${S}val nada = FormularioCliente.planFotos(FormularioCliente.Foto.Desconocida, FormularioCliente.Foto.Desconocida, 0L)`);
      p(`${S}assertNull(nada.nodo)`);
      p(`${S}assertTrue(nada.banderas.isEmpty() && !nada.tocarMini)`);
      p(`${S}val soloDomicilio = FormularioCliente.planFotos(FormularioCliente.Foto.Desconocida, FormularioCliente.Foto.Conocida(null), 0L)`);
      p(`${S}assertEquals(listOf("domicilio", "actualizado"), soloDomicilio.nodo!!.keys.toList())`);
      p(`${S}assertEquals(mapOf("fotoDomicilio" to false), soloDomicilio.banderas)`);
    }
    p('    }');
    p('');
    // ── UBICACIÓN ──
    p('    @Test');
    p('    fun domicilioDesdeNominatim() {');
    for (const [, d] of CASOS_NOMINATIM) p(`${S}assertEquals(${ktCadena(String(ctx.__nominatim(d)))}, UbicacionReglas.domicilioDesdeNominatim(${kt(d, S)}))`);
    p('    }');
    p('');
    p('    @Test');
    p('    fun textoBajoElMapa() {');
    for (const [lat, lng, d, fallo] of [[23.736945, -99.141105, { display_name: 'Madero 12, Centro, Victoria' }, false], [23.7369, -99.1411, {}, false], [23.73694500001, -99.1, null, true], [1.000005, -0.000001, {}, false]]) {
      const t = await reversoJs(lat, lng, d, fallo);
      p(`${S}assertEquals(${ktCadena(t)}, UbicacionReglas.textoReverso(${ktD(lat)}, ${ktD(lng)}, ${kt(d, S)}, ${fallo}))`);
    }
    for (const acc of [3.2, 25.4, 25.5, 99.5, 100.4, 1500, null]) {
      const r = precisionJs(acc);
      p(`${S}UbicacionReglas.precision(${acc === null ? 'null' : ktD(acc)}).let { assertEquals(${ktCadena(r.texto)}, it.texto); assertEquals(${ktCadena(r.nivel)}, it.nivel) }`);
    }
    for (const [texto, lat, lng] of [['Madero 12, Centro', 23.7369, -99.1411], ['Buscando dirección…', 23.736945, -99.141105], ['Mueve el pin para ver la dirección aquí…', null, null], ['  ', 23.5, -99.0], ['Lat 23.73690, Lng -99.14110 (sin dirección legible)', 23.7369, -99.1411]]) {
      const r = confirmarJs(texto, lat, lng);
      p(`${S}UbicacionReglas.alConfirmar(${ktCadena(texto)}, ${lat === null ? 'null' : ktD(lat)}, ${lng === null ? 'null' : ktD(lng)}).let { assertEquals(${ktCadena(r.domicilio)}, it.domicilio); assertEquals(${ktCadena(r.lat)}, it.lat); assertEquals(${ktCadena(r.lng)}, it.lng) }`);
    }
    for (const x of [23.736945, -99.141105, 1.000005, 0.5, -0.000001, 2.5e-6, 99.999995]) p(`${S}assertEquals(${ktCadena(x.toFixed(5))}, UbicacionReglas.toFixed(${ktD(x)}, 5))`);
    p('    }');
    p('');
    p('    @Test');
    p('    fun zonasComoLasOrdenaJs() {');
    const zn = { '-Z1': 'Mainero', '-Z2': 'Centro', '-Z3': '', '-Z4': 'centro', '-Z5': 123, '-Z6': 'Ángeles' };
    p(`${S}assertEquals(listOf(${ponerZonas(zn).map(z => ktCadena(String(z))).join(', ')}), FormularioCliente.sugerenciasDeZona(${kt(zn, S)}))`);
    p('    }');
    p('}');
    return L.join('\n') + '\n';
  })();
}

/** guardarEdicion directo: el cliente en DB, _ek, las fotos ya en el estado de fotos-cliente.js y el oyente con lo escrito. */
async function edicionDirectaJs(clave, prev, campos, fotos) {
  RELOJ.ahora = AHORA; DOM = nuevoDom(); E.escrito = []; E.log = []; E.red = 'ok';
  ctx.__poner({ [clave]: structuredClone(prev) }, []);
  ctx.__ek(clave);
  ctx.__st().e = { persona: fotos.persona ?? null, domicilio: fotos.domicilio ?? null, cargadoDe: clave };
  DOM['e-domicilio-lat'].value = campos.domLat; DOM['e-domicilio-lng'].value = campos.domLng;
  E.oyentes.guardarEdicionCliente({ clienteId: clave, nombre: campos.nombre, telefono: campos.telefono, tipo: campos.tipo, deuda: campos.deuda, inicial: campos.inicial, npagos: campos.npagos, cuota: campos.cuota, fecha: campos.fecha, diaPago: campos.diaPago, zona: campos.zona, domicilio: campos.domicilio, notas: campos.notas });
  await drenar();
  return { msg: DOM['edit-msg'].textContent, log: E.log, update: E.escrito.find(w => w.ruta === 'clientes/' + clave) };
}
function resumenJs(tipo, deuda, inicial, npagos, cuota, fecha, ahora) {
  RELOJ.ahora = ahora; DOM = nuevoDom();
  DOM['f-tipo'].value = tipo; DOM['f-deuda'].value = deuda; DOM['f-inicial'].value = inicial; DOM['f-npagos'].value = npagos; DOM['f-cuota'].value = cuota; DOM['f-fecha'].value = fecha;
  sb.actualizarResumenNuevo();
  const el = DOM['nuevo-resumen'];
  return el.classList.contains('hidden') ? null : el.innerHTML;
}
async function medirReduccion(w, h, lado) {
  const r = await ctx.__reducir(fotoFalsa(w, h, 100000), lado, 0.62);
  const f = leerFalsa(r);
  return [f.w, f.h];
}
async function reversoJs(lat, lng, d, fallo) {
  DOM = nuevoDom();
  E.fetch = fallo ? { falla: true } : d == null ? { malJson: true } : { cuerpo: d };
  ctx.__reverso(lat, lng);
  await drenar();
  return DOM['map-picker-addr'].textContent;
}
function precisionJs(acc) {
  DOM = nuevoDom();
  ctx.__precision(acc);
  const el = DOM['map-picker-precision'];
  const nivel = { 'var(--green)': 'verde', 'var(--amber)': 'ambar', 'var(--red)': 'rojo' }[el.style.color] || '';
  return { texto: el.textContent, nivel: el.textContent === '' ? '' : nivel };
}
function confirmarJs(texto, lat, lng) {
  DOM = nuevoDom();
  DOM['map-picker-addr'].textContent = texto;
  ctx.__mapa('f-domicilio', lat, lng);
  sb.confirmarUbicacionMapa();
  return { domicilio: DOM['f-domicilio'].value, lat: DOM['f-domicilio-lat'].value, lng: DOM['f-domicilio-lng'].value };
}
async function gpsJs(g, fetchDef, domAntes) {
  DOM = nuevoDom(); E.alertas = [];
  DOM['f-domicilio'].value = domAntes;
  E.geo = g; E.fetch = fetchDef;
  sb.obtenerUbicacionActualDirecta('f-domicilio', null);
  await drenar();
  return { dom: DOM['f-domicilio'].value, lat: DOM['f-domicilio-lat'].value, lng: DOM['f-domicilio-lng'].value, alertas: E.alertas };
}
/** Lo que hace el GPS nativo (FormularioNativo/UbicacionNativa) con las reglas de UbicacionReglas. */
function gpsKotlin(g, fetchDef, domAntes) {
  if (g.error) return { dom: k_sinSaltos(domAntes), lat: '', lng: '', alertas: [g.error === 1 ? '(permiso: texto propio de la hoja nativa)' : K_UBI.ERROR_GPS] };
  const lat = String(g.lat), lng = String(g.lng);
  if (fetchDef.falla || fetchDef.malJson) return { dom: k_sinSaltos(domAntes), lat, lng, alertas: [K_UBI.AVISO_SIN_RED] };
  const dir = k_domicilioNominatim(fetchDef.cuerpo);
  if (dir) return { dom: k_sinSaltos(dir), lat, lng, alertas: [] };
  return { dom: k_sinSaltos(domAntes), lat, lng, alertas: [K_UBI.AVISO_SIN_DIRECCION] };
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
const sinPaso = x => { const { paso, plan, ...r } = x; return r; };
const tieneTextoRaro = db => Object.values(db).some(c => (c.telefono != null && c.telefono !== '' && typeof c.telefono !== 'string') || (c.nombre != null && c.nombre !== '' && typeof c.nombre !== 'string'));

async function corridaNuevo(n, op = {}) {
  let malos = 0, ej = '';
  const cuenta = { escriben: 0, avisos: 0, repetido: 0, dups: 0, forzados: 0, rechazadas: 0, fotoPesada: 0, conFotos: 0, zonaNueva: 0, jsLanza: 0, textoRaro: 0, zonaDeMas: 0, fechaHoy: 0 };
  for (let i = 0; i < n; i++) {
    const caso = casoNuevoAlAzar(op);
    const js = await nuevoJs(caso);
    const k = nuevoKotlin(caso);
    if (tieneTextoRaro(caso.db)) cuenta.textoRaro++;
    if (js.lanzo) {
      // v421: JS ya no lanza con un teléfono o un nombre que no son texto (antes era la diferencia a propósito).
      cuenta.jsLanza++;
      malos++; if (!ej) ej = 'JS lanzó: ' + js.lanzo + ' · ' + JSON.stringify(caso.db).slice(0, 300);
      continue;
    }
    if (k.paso) {
      if (k.paso.tipo === 'Escribir') { cuenta.escriben++; if (k.paso.zonaNueva) cuenta.zonaNueva++; if (caso.fotos.persona || caso.fotos.domicilio) cuenta.conFotos++; if (!k_fechaDelInput(caso.campos.fecha)) cuenta.fechaHoy++; }
      if (k.paso.tipo === 'Aviso') { cuenta.avisos++; if (k.paso.texto === K_TXT.NUMERO_REPETIDO) cuenta.repetido++; }
      if (k.paso.tipo === 'Rechazada') cuenta.rechazadas++;
    }
    if (k.fotoError) cuenta.fotoPesada++;
    if (k.dups) { cuenta.dups++; if (caso.confirmar) cuenta.forzados++; }
    let jsCmp = js;
    // continuarNuevoCliente agrega la zona al catálogo aunque luego el alta no se guarde: Kotlin solo al guardar.
    if (!(k.paso && k.paso.tipo === 'Escribir') && js.escrito && js.escrito.some(w => w.ruta === 'zonas')) {
      cuenta.zonaDeMas++;
      jsCmp = { ...js, escrito: js.escrito.filter(w => w.ruta !== 'zonas') };
    }
    if (JSON.stringify(sinPaso(k)) !== JSON.stringify(jsCmp)) { malos++; if (!ej) ej = JSON.stringify(caso.campos) + '\n      port ' + JSON.stringify(sinPaso(k)).slice(0, 900) + '\n      JS   ' + JSON.stringify(jsCmp).slice(0, 900); }
  }
  return { malos, ej, cuenta };
}
async function corridaEdicion(n) {
  let malos = 0, ej = '';
  const cuenta = { escriben: 0, avisos: 0, rechazadas: 0, noContactable: 0, reactiva: 0, fotosSinCargar: 0, fotosCambiadas: 0, fotoPesada: 0, prefill: 0 };
  for (let i = 0; i < n; i++) {
    const caso = casoEdicionAlAzar();
    const js = await edicionJs(caso);
    const k = edicionKotlin(caso);
    // 1) Lo que muestra la hoja al abrir: alAbrirEdicion == openEditModal + la hoja de la v418.
    const visto = hojaEditarV418(js.args, js.ocultos);
    const { num, ...kv } = k_alAbrirEdicion(JSON.parse(JSON.stringify(caso.db[caso.clave])));
    if (JSON.stringify(kv) !== JSON.stringify(visto)) { malos++; if (!ej) ej = 'alAbrirEdicion: ' + JSON.stringify([kv, visto]); continue; }
    cuenta.prefill++;
    if (k.fotoError || js.fotoError) {
      cuenta.fotoPesada++;
      if (k.fotoError !== js.fotoError) { malos++; if (!ej) ej = 'foto: ' + JSON.stringify([k.fotoError, js.fotoError]); }
      continue;
    }
    if (Object.keys(caso.cambiosFoto).length) cuenta.fotosCambiadas++;
    let jsCmp = { msg: js.msg, log: js.log, escrito: js.escrito };
    const kCmp = { msg: k.msg, log: k.log, escrito: k.escrito };
    if (k.paso.tipo === 'Escribir') { cuenta.escriben++; if (k.paso.valor.noContactable === true) cuenta.noContactable++; if (k.paso.valor.noContactable === false) cuenta.reactiva++; }
    if (k.paso.tipo === 'Aviso') cuenta.avisos++;
    if (k.paso.tipo === 'Rechazada') {
      // JS ya había escrito las fotos antes del update que Firebase rechaza; Kotlin no escribe nada.
      cuenta.rechazadas++;
      jsCmp = { ...jsCmp, escrito: [] };
    }
    // v421: con las fotos sin cargar JS ya no las borra (fotos-cliente.js `sinLeer`): se compara TAL CUAL.
    const sinCargar = caso.fotoGetFalla && k.plan && (!k.plan.banderas || Object.keys(k.plan.banderas).length < 2);
    if (sinCargar && k.paso.tipo === 'Escribir') cuenta.fotosSinCargar++;
    if (JSON.stringify(kCmp) !== JSON.stringify(jsCmp)) { malos++; if (!ej) ej = JSON.stringify(caso.campos) + '\n      port ' + JSON.stringify(kCmp).slice(0, 900) + '\n      JS   ' + JSON.stringify(jsCmp).slice(0, 900); }
  }
  return { malos, ej, cuenta };
}
async function corridaResumen(n) {
  let malos = 0, ej = '', visibles = 0;
  for (let i = 0; i < n; i++) {
    const args = [uno(['convenio', 'convenio', 'ruta', '']), uno(MONTOS), uno(INICIAL), uno(PAGOS), uno(MONTOS), uno(FECHAS)];
    const js = resumenJs(...args, AHORA);
    const k = k_resumen(...args);
    if (k != null) visibles++;
    if (js !== k) { malos++; if (!ej) ej = JSON.stringify(args) + ' · port ' + k + ' · JS ' + js; }
  }
  return { malos, ej, visibles };
}
async function corridaUbicacion(n) {
  let malos = 0, ej = '';
  const cuenta = { gps: 0, reverso: 0, precision: 0, confirmar: 0, nominatim: 0 };
  const calles = ['Madero', 'Calle 17', '', 'Av. Hidalgo', 0, 305];
  const d = () => {
    const r = azar();
    if (r < 0.1) return { error: 'Unable to geocode' };
    if (r < 0.15) return [];
    if (r < 0.2) return { display_name: uno(['Lugar', '', 0]) };
    const a = {};
    for (const k of ['road', 'pedestrian', 'residential', 'footway', 'house_number', 'neighbourhood', 'suburb', 'quarter', 'city_district']) if (azar() < 0.3) a[k] = uno(calles);
    return { address: azar() < 0.05 ? 'raro' : a, display_name: uno(['Calle, Colonia, Victoria, Tamaulipas, México', '', undefined, 12]) };
  };
  for (let i = 0; i < n; i++) {
    const cuerpo = d();
    const kn = k_domicilioNominatim(cuerpo), jn = ctx.__nominatim(cuerpo);
    cuenta.nominatim++;
    if (kn !== (jn || '') && !(typeof jn !== 'string' && kn === (k_verdadero(jn) ? String(jn) : ''))) { malos++; if (!ej) ej = 'nominatim ' + JSON.stringify([cuerpo, kn, jn]); }
    const lat = 23 + azar(), lng = -99 - azar();
    const falla = azar() < 0.15, malJson = !falla && azar() < 0.1;
    const t = await reversoJs(lat, lng, malJson ? null : cuerpo, falla);
    const tk = k_textoReverso(lat, lng, cuerpo, falla || malJson);
    cuenta.reverso++;
    if (t !== tk) { malos++; if (!ej) ej = 'reverso ' + JSON.stringify([t, tk]); }
    const acc = uno([null, NaN, Infinity, azar() * 30, azar() * 200, 25.5, 100.5, 0.4, 24.49999999999999]);
    const pj = precisionJs(acc), pk = k_precision(acc);
    cuenta.precision++;
    if (JSON.stringify(pj) !== JSON.stringify(pk)) { malos++; if (!ej) ej = 'precision ' + JSON.stringify([acc, pj, pk]); }
    const texto = uno(['Buscando dirección…', 'Mueve el pin para ver la dirección aquí…', '', '  ', tk, 'Calle Madero 12,\nCentro', 'Activa la ubicación o busca tu calle arriba…']);
    const la = azar() < 0.2 ? null : lat, ln = la == null ? null : lng;
    const cj = confirmarJs(texto, la, ln), ck = k_alConfirmar(texto, la, ln);
    cuenta.confirmar++;
    if (JSON.stringify(cj) !== JSON.stringify({ ...ck, domicilio: k_sinSaltos(ck.domicilio) })) { malos++; if (!ej) ej = 'confirmar ' + JSON.stringify([texto, la, cj, ck]); }
    const g = azar() < 0.15 ? { error: uno([2, 3]) } : { lat, lng, acc: 10 };
    const fd = falla ? { falla: true } : malJson ? { malJson: true } : { cuerpo };
    const antes = uno(['', 'Lo que ya escribió', 'dos\nrenglones']);
    const gj = await gpsJs(g, fd, antes), gk = gpsKotlin(g, fd, antes);
    cuenta.gps++;
    if (JSON.stringify(gj) !== JSON.stringify(gk)) { malos++; if (!ej) ej = 'gps ' + JSON.stringify([g, fd, gj, gk]); }
  }
  return { malos, ej, cuenta };
}

{
  const { malos, ej, cuenta } = await corridaNuevo(4000);
  const c = cuenta;
  comprueba(`4,000 altas al azar por el camino del gestor (fotos → continuarNuevoCliente → guardarCliente 🔒 → duplicados): lo que se escribe (push, fotos, miniatura, banderas, zona nueva) y lo que se ve (⚠️/✅/❌, syncBadge, diálogo) igual que JS · ` +
    `${c.escriben} se guardan (${c.conFotos} con fotos, ${c.zonaNueva} con zona nueva, ${c.fechaHoy} con la fecha de hoy local), ${c.avisos} avisos (${c.repetido} número repetido), ${c.dups} diálogos de duplicados (${c.forzados} registrados de todas formas), ` +
    `${c.rechazadas} que Firebase rechaza, ${c.fotoPesada} fotos de más de 400 KB, ${c.textoRaro} con teléfono o nombre que no son texto en la cartera (JS ya no lanza: ${c.jsLanza}) · aparte: ${c.zonaDeMas} donde JS agregó la zona sin guardar el alta`,
    malos === 0 && c.escriben > 400 && c.avisos > 400 && c.dups > 200 && c.forzados > 100 && c.rechazadas > 20 && c.fotoPesada > 20 && c.conFotos > 100 && c.zonaNueva > 50 && c.repetido > 10 && c.textoRaro > 20 && c.jsLanza === 0, ej);
}
{
  const { malos, ej, cuenta } = await corridaEdicion(3000);
  const c = cuenta;
  comprueba(`3,000 ediciones al azar (openEditModal → fotos → guardarEdicionCliente → guardarEdicion): lo que la hoja muestra al abrir, lo que se escribe y lo que se ve igual que JS · ` +
    `${c.prefill} hojas abiertas igual, ${c.escriben} se guardan (${c.noContactable} a «Cambio de domicilio», ${c.reactiva} que se reactivan, ${c.fotosCambiadas} con fotos cambiadas o quitadas), ${c.avisos} avisos, ${c.rechazadas} que Firebase rechaza, ${c.fotoPesada} fotos pesadas · ` +
    `${c.fotosSinCargar} con las fotos sin cargar, comparadas tal cual (v421: JS ya no las borra; Kotlin nunca las tocó)`,
    malos === 0 && c.escriben > 800 && c.avisos > 100 && c.noContactable > 100 && c.reactiva > 50 && c.rechazadas > 10 && c.fotosSinCargar > 20 && c.fotosCambiadas > 200, ej);
}
{
  const { malos, ej, visibles } = await corridaResumen(4000);
  comprueba(`4,000 resúmenes en vivo al azar: el innerHTML de actualizarResumenNuevo (o que se oculta) · ${visibles} visibles`, malos === 0 && visibles > 1000, ej);
}
{
  const { malos, ej, cuenta } = await corridaUbicacion(2000);
  comprueba(`2,000 ubicaciones al azar: _domicilioDesdeNominatim, el GPS directo (dirección o sus avisos, lat/lng en los ocultos), el texto bajo el mapa (mpReverseGeocode), mpMostrarPrecision y confirmarUbicacionMapa igual que JS · ${JSON.stringify(cuenta)}`, malos === 0, ej);
}
{
  // v421: camino de JS de la hoja de Nuevo cliente. Toma una foto, el guardado
  // falla con ⚠️, el gestor la QUITA en la hoja y vuelve a guardar: la hoja ya
  // le dice a JS que no va foto (guardarFotoSiExiste → fotosSetDesdeNativo(null)).
  RELOJ.ahora = AHORA; E.log = []; E.escrito = []; E.red = 'ok'; E.dups = null; E.alertas = [];
  DOM = nuevoDom();
  ctx.__poner({}, []);
  sb.fotosLimpiar('f');
  const foto = fotoFalsa(640, 480, 60000);
  const intento = async (conFoto, campos) => {
    await sb.fotosSetDesdeNativo('f', 'persona', conFoto ? foto : null);
    const errFoto = sb.__nuevoClienteFotoGuardarErr;
    for (const [id, v] of Object.entries(campos)) DOM[id].value = v;
    DOM['form-msg'].textContent = '';
    await sb.guardarCliente();
    await drenar();
    return { msg: DOM['form-msg'].textContent, errFoto };
  };
  const base = { 'f-num': '0102012345000077', 'f-nombre': 'Zacarías Quintanilla', 'f-tel': '8340001111', 'f-tipo': 'convenio', 'f-deuda': '5000',
    'f-inicial': '0', 'f-npagos': '10', 'f-cuota': '', 'f-fecha': '2026-09-28', 'f-dia': 'Lunes' };
  const r1 = await intento(true, base);
  E.escrito = [];
  const r2 = await intento(false, { ...base, 'f-cuota': '400' });
  const fotos = E.escrito.find(w => w.ruta === 'fotosClientes/-NUEVO');
  const banderas = E.escrito.find(w => w.ruta === 'clientes/-NUEVO' && w.tipo === 'update');
  comprueba('foto quitada en la hoja tras un guardado fallido: el cliente se guarda SIN esa foto (v421: fotosSetDesdeNativo(null) la suelta; antes _st.f la conservaba)',
    r1.msg === K_TXT.FALTAN_CAMPOS && r2.msg.startsWith('✅') && !r2.errFoto && !!fotos && fotos.valor.persona === null && !!banderas && banderas.valor.fotoPersona === false,
    JSON.stringify({ r1, r2, fotos: fotos && { ...fotos.valor, persona: fotos.valor.persona && fotos.valor.persona.slice(0, 40) }, banderas }));
}
for (const [clave, que, corrida] of [
  ['trimKotlin', 'el trim de Kotlin en vez del de JS (el BOM se queda)', () => corridaNuevo(1500)],
  ['parseIntComoFloat', 'parseFloat en vez de parseInt para el número de pagos', () => corridaNuevo(1500)],
  ['fechaUtc', 'la fecha de hoy en UTC (lo de antes de la v421) en vez de la local', () => corridaNuevo(1500)],
  ['montoSinLimpiar', 'los montos de la edición sin quitar «,», «$» ni espacios (lo de antes de la v421)', () => corridaEdicion(1500)],
  ['nombreVacioParecido', 'un nombre vacío «parecido» a cualquiera (lo de antes de la v421)', () => corridaNuevo(1500)],
  ['medidasPiso', 'Math.floor en vez de Math.round al reducir las fotos', () => corridaNuevo(1500)],
  ['dupsSinOcho', 'sin el mínimo de 8 dígitos para el mismo teléfono', () => corridaNuevo(1000, { nombreUnico: true })],
  ['sinZonaNC', 'sin la regla de «Cambio de domicilio»', () => corridaEdicion(1500)],
  ['confirmarSinBuscando', 'confirmar el mapa con «Buscando…» como si fuera dirección', () => corridaUbicacion(800)],
]) {
  MUT[clave] = true;
  const { malos } = await corrida();
  MUT[clave] = false;
  comprueba(`prueba negativa: con ${que}, ${malos} casos difieren`, malos > 0 || (clave === 'fechaUtc' && process.env.TZ === 'UTC'));
}
{
  const kt2 = await kotlinDeLaPrueba();
  const enRepo = existsSync(RUTA_TEST) ? readFileSync(RUTA_TEST, 'utf8') : '';
  comprueba('FormularioClienteTest.kt es idéntico a lo que genera --junit-kotlin (casos fijos del JS real, uno por trampa)', kt2 === enRepo || process.env.TZ !== 'America/Monterrey',
    enRepo ? 'regenerar con --junit-kotlin' : 'no existe el archivo');
}
{
  const nucleo = leerKt('nucleo/java/mx/controla/convau/FormularioCliente.kt');
  const reglas = leerKt('nucleo/java/mx/controla/convau/UbicacionReglas.kt');
  const textosForm = Object.values(K_TXT);
  comprueba('los textos de Kotlin son los de JS, letra por letra (avisos, syncBadge, «Cambio de domicilio», GPS y mapa)',
    textosForm.every(t => nucleo.includes('"' + t + '"') && html.includes(t)) &&
    Object.values(K_UBI).every(t => reglas.includes('"' + t + '"') && html.includes(t)) &&
    ['registrado correctamente.', '(no se pudo obtener la dirección, puedes escribirla manualmente)', '(sin dirección legible)', 'confiable.', 'ajusta el pin si hace falta.', 'muy imprecisa. Sal a cielo abierto y vuelve a intentar, o coloca el pin a mano.'].every(t => (nucleo + reglas).includes(t) && html.includes(t)) &&
    fotosJs.includes('quedó en ${kb} KB, demasiado pesada.') && nucleo.includes('" KB, demasiado pesada."'));
  const m = (re, s) => { const x = re.exec(s); return x ? x[1] : null; };
  comprueba('las medidas de las fotos son las de fotos-cliente.js (640/900 px, calidad 0.62, 400 KB, miniatura de 96 px a 0.55)',
    m(/persona:\s*(\d+)/, fotosJs) === String(K_FOTO.MAX_LADO_PERSONA) && m(/domicilio:\s*(\d+)\s*\}/, fotosJs) === String(K_FOTO.MAX_LADO_DOMICILIO) &&
    m(/const CALIDAD\s*=\s*([\d.]+)/, fotosJs) === '0.62' && m(/const LIMITE_KB\s*=\s*(\d+)/, fotosJs) === '400' &&
    m(/const MINI_LADO\s*=\s*(\d+)/, fotosJs) === '96' && m(/const MINI_CALIDAD\s*=\s*([\d.]+)/, fotosJs) === '0.55' &&
    /MAX_LADO_PERSONA = 640\b/.test(nucleo) && /MAX_LADO_DOMICILIO = 900\b/.test(nucleo) && /CALIDAD = 62\b/.test(nucleo) && /LIMITE_KB = 400\b/.test(nucleo) && /MINI_LADO = 96\b/.test(nucleo) && /MINI_CALIDAD = 55\b/.test(nucleo));
}
{
  const f = p => existsSync(join(RAIZ, 'native-plugins', p)) ? leerKt(p) : '';
  const nat = f('nativesheet/java/mx/controla/convau/FormularioNativo.kt');
  const hoy = f('hoy/java/mx/controla/convau/HoySheet.kt');
  const cartera = f('cartera/java/mx/controla/convau/CarteraSheet.kt');
  const acciones = f('nativesheet/java/mx/controla/convau/AccionesFicha.kt');
  const hoja = f('nativesheet/java/mx/controla/convau/NuevoClienteSheet.kt');
  const ci = readFileSync(join(RAIZ, '.github', 'workflows', 'build-apk.yml'), 'utf8');
  comprueba('FormularioNativo: interruptor ACTIVO, abrirNuevo/abrirEditar públicas, escribe con FirebaseNativeBridge.escribir (push de clientes, update de fotos y banderas) y JS se entera callado (escrituraFicha)',
    /const val ACTIVO\s*=\s*true/.test(nat) && /fun abrirNuevo\(act: Activity\)/.test(nat) && /fun abrirEditar\(act: Activity, clave: String\)/.test(nat) &&
    /FormularioCliente\.nuevo\(/.test(nat) && /FormularioCliente\.edicion\(/.test(nat) && /FormularioCliente\.planFotos\(/.test(nat) &&
    /FirebaseNativeBridge\.escribir\("push", "clientes"/.test(nat) && /FirebaseNativeBridge\.escribir\("update", "fotosClientes\//.test(nat) && /emitirEscrituraFicha\(/.test(nat));
  comprueba('Quién abre: el FAB de Hoy y el de Cartera (y su menú) piden FormularioNativo ANTES de avisar a JS; «Editar» de la ficha y del menú de Cartera también',
    /FormularioNativo\.abrirNuevo\(this\)\) emitirSimple\("nuevoCliente"\)/.test(hoy) &&
    (cartera.match(/FormularioNativo\.abrirNuevo\(this\)\) CarteraSheetPlugin\.notificar\("nuevoCliente"/g) || []).length === 2 &&
    /"editar" -> \{[\s\S]{0,400}FormularioNativo\.abrirEditar\(/.test(acciones) && /"editar" -> if \(!FormularioNativo\.abrirEditar\(act, clave\)\)/.test(acciones));
  comprueba('La hoja: con modo nativo, el GPS, el mapa, las fotos y el guardado no pasan por el WebView (el camino de antes sigue entero debajo)',
    /if \(nativo != null\)/.test(hoja) && /UbicacionNativa\./.test(hoja) && /MapaSelectorSheet/.test(hoja) && /FormularioNativo\.guardar\(/.test(hoja) &&
    /window\.obtenerUbicacionActualDirecta\('f-domicilio', null\);/.test(hoja) && /window\.guardarCliente\(\);/.test(hoja));
  const editar = f('nativesheet/java/mx/controla/convau/EditarClienteSheet.kt');
  const fotoNula = (hoja.match(/private fun guardarFotoSiExiste\([\s\S]*?\n    \}/) || [''])[0];
  comprueba('v421 · las hojas: el día de pago pasa por FormularioCliente (diaParaEditar / opcionesDeDia) y la validación de montos al editar por sinSeparadores; sin foto, la hoja se lo dice a JS (fotosSetDesdeNativo con null)',
    /val dias = FormularioCliente\.opcionesDeDia\(nativo\?\.alAbrir\?\.diaPago/.test(hoja) && /spinnerDia\.setSelection\(dias\.indexOf\(a\.diaPago\)/.test(hoja) &&
    /FormularioCliente\.sinSeparadores\(t\)/.test(hoja) &&
    /FormularioCliente\.diaParaEditar\(args\.getString\("diaPago", "Lunes"\)\)/.test(editar) && /FormularioCliente\.opcionesDeDia\(diaActual\)/.test(editar) &&
    (editar.match(/FormularioCliente\.sinSeparadores\(/g) || []).length === 2 &&
    /if \(dataUrl == null\) \{[\s\S]*window\.fotosSetDesdeNativo\('f', \$\{JSONObject\.quote\(tipo\)\}, null\)/.test(fotoNula));
  comprueba('osmdroid entra con su propio paso del CI, versión con margen (no la última publicada, 6.1.20)',
    /- name: Agregar osmdroid \(Gradle\)/.test(ci) && /OSMDROID = '6\.1\.18'/.test(ci) && !/osmdroid-android:6\.1\.20/.test(ci));
}
process.stdout.write(JSON.stringify({ hechos, fallos }));
