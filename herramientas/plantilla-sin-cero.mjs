#!/usr/bin/env node
/**
 * plantilla-sin-cero.mjs — una plantilla de «Qué mandar» nunca sale con $0 (v431)
 * ================================================================================
 *
 * EL FALLO (reportado con la cartera de García, octubre 2026)
 * -----------------------------------------------------------
 * En la hoja Mensaje, «Qué mandar» = Recordatorio, Vencido, Gracias o
 * Bienvenida. Con plantilla, «Generar» no llama al servidor: sustituye
 * {cuota} y {saldoPend} con c.cuotaSemanal, c.numeroPagos y
 * c.pagosRealizados. Un cliente de ruta (la cartera del banco no trae
 * cuota) salía con «Monto a pagar: $0», «Saldo pendiente total: $0» o
 * «Hemos recibido su pago de $0», aunque el gestor hubiera escrito 1,533 en
 * «Pago requerido»: la plantilla no leía la hoja. Y la plantilla elegida se
 * queda puesta al abrir otro cliente, así que «siempre sale $0».
 *
 * LO QUE COMPRUEBA (sobre las funciones REALES de www/index.html, recortadas)
 * -------------------------------------------------------------------------
 *   1. Cliente sin cuota + cantidad escrita: Recordatorio, Gracias y
 *      Bienvenida salen con ESA cantidad (Sugerido manda si el chip lo dice).
 *   2. Cliente sin cuota y sin cantidad, o Vencido sin saldo calculable: no
 *      hay texto, hay un aviso que dice por qué (nunca «$0»).
 *   3. Un convenio con cuota sale como siempre (la cuota, el saldo).
 *   4. Barrido: ningún texto de plantilla lleva «$0» en ninguna combinación
 *      de cliente × plantilla × cantidad × chip.
 *   5. Los avisos de Kotlin (MensajeHoja.kt) son los mismos textos, y su
 *      generar() le pasa la cantidad de la hoja a la plantilla. Lo que hace
 *      Kotlin de verdad lo prueban PlantillaSinCeroTest y MensajeHojaTest
 *      (JUnit, contra estas mismas funciones de JS).
 *   6. NEGATIVO: con el código de la v430 plantado, 1, 2 y 4 TIENEN que
 *      fallar. Si no fallan, esta herramienta no está mirando nada.
 *
 * Uso:  node herramientas/plantilla-sin-cero.mjs [raíz]
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..');
const HTML = readFileSync(join(RAIZ, 'www', 'index.html'), 'utf8');
const KT = readFileSync(join(RAIZ, 'native-plugins', 'nucleo', 'java', 'mx', 'controla', 'convau', 'MensajeHoja.kt'), 'utf8');

function recortarDe(src, inicio, fin) {
  const i = src.indexOf(inicio);
  if (i < 0) throw new Error('no se encontró: ' + inicio.slice(0, 60));
  const j = src.indexOf(fin, i);
  if (j < 0) throw new Error('no se encontró el final de: ' + inicio.slice(0, 60));
  return src.slice(i, j);
}
/** Una función entera por llaves (el mismo recorte que espejo-mensaje.mjs). */
function recortarFuncion(src, inicio) {
  const i = src.indexOf(inicio);
  if (i < 0) throw new Error('no se encontró: ' + inicio);
  let k = src.indexOf('{', i), prof = 0;
  const pila = [];
  for (; k < src.length; k++) {
    const c = src[k], s = src[k + 1];
    if (pila.length && pila[pila.length - 1] !== '{') {
      const q = pila[pila.length - 1];
      if (c === '\\') { k++; continue; }
      if (q === '`' && c === '$' && s === '{') { pila.push('{'); prof++; k++; continue; }
      if (c === q) pila.pop();
      continue;
    }
    if (c === '/' && s === '/') { k = src.indexOf('\n', k); continue; }
    if (c === '/' && s === '*') { k = src.indexOf('*/', k) + 1; continue; }
    if (c === '"' || c === "'" || c === '`') { pila.push(c); continue; }
    if (c === '{') { prof++; pila.push('{'); }
    else if (c === '}') { prof--; pila.pop(); if (prof === 0) break; }
  }
  return src.slice(i, k + 1);
}

// ── El código de la hoja de JS, tal como está en index.html ──────────
const FUNCIONES = ['_msgCombo', '_msgVal', '_msgSet', '_msgAplicar', '_msgMontoDeHoja',
  '_msgAvisoPlantillaSinCifra', '_msgTextoPlantilla'];
// Las dos de la v431 pueden faltar (el código de antes): sin ellas también
// se corre, para que el fallo se vea como lo vería el gestor.
const NUEVAS = new Set(['_msgMontoDeHoja', '_msgAvisoPlantillaSinCifra']);
function codigoDeHoy() {
  return ["'use strict';",
    'let PLANTILLAS = {};',
    recortarDe(HTML, 'const DEFAULT_PLANTILLAS = {', '\n\n// ── HELPERS'),
    recortarFuncion(HTML, 'function fmt(n)'),
    recortarDe(HTML, '// ── Estado de la pantalla ──', '\n// Rechazos SEGUIDOS'),
    recortarDe(HTML, 'const _MSG_SALIDA={', '\n};') + '\n};',
    recortarDe(HTML, "const MSG_PLANTILLA_IA = '__ia__';", '\n'),
    ...FUNCIONES.filter(f => !NUEVAS.has(f) || HTML.includes('function ' + f + '('))
      .map(f => recortarFuncion(HTML, 'function ' + f + '(')),
    recortarFuncion(HTML, 'async function _msgGenerar(valores)'),
    `return {
      generar: v => _msgGenerar(v),
      salida: () => ({ texto: _msgTexto, aviso: _msgAviso }),
      plantillas: p => { PLANTILLAS = p; },
    };`].join('\n');
}

// ── La v430, plantada: la plantilla no lee la hoja y nada avisa ───────
const V430 = [
  ['    const texto = _msgTextoPlantilla(elegida, _msgMontoDeHoja());', '    const texto = _msgTextoPlantilla(elegida);'],
  ["    }else if(falta){\n      _msgAviso=_msgAvisoPlantillaSinCifra(falta);\n", ''],
  ['  if(!(Number(c.cuotaSemanal)>0)){\n    if(montoHoja>0) vars.cuota = fmt(montoHoja); else delete vars.cuota;\n  }\n', ''],
  ['  if(!(Number(c.cuotaSemanal)>0 && Number(c.numeroPagos)>0)) delete vars.saldoPend;\n', ''],
];
function plantar(codigo, cambios) {
  for (const [buscar, poner] of cambios) {
    const n = codigo.split(buscar).length - 1;
    if (n !== 1) throw new Error(`negativo: «${buscar.trim().slice(0, 70)}» aparece ${n} veces (tiene que ser 1): ¿cambió el código?`);
    codigo = codigo.replace(buscar, () => poner);
  }
  return codigo;
}

/** Una hoja nueva con el código dado (cada caso empieza de cero). */
function hoja(codigo) {
  const almacen = {};
  let cifra = 'requerido';
  const window = {
    DB: {}, _wk: null, GESTOR_ACTIVO: { nombre: 'García' },
    _traza() {}, _msgActualizar() {},
    campoEscribir(id, v) { almacen[window._wk + '::' + id] = v == null ? '' : String(v); },
    campoTexto(id) { return almacen[window._wk + '::' + id] || ''; },
    setEtapaIA() {}, setObjetivoIA() {}, setTonoIA() {}, setSolucionIA() {}, setRelacionIA() {},
    setContextoIA() {}, setOfertaIA() {}, setExtensionIA() {}, setIncluirMontoIA() {},
    // El de ia-mensajes.js, tal cual.
    setCifraIA(v) { cifra = (v === 'sugerido') ? 'sugerido' : 'requerido'; },
    _iaOpcionesCobrar() { return { opciones: {}, valores: { cifra } }; },
  };
  const localStorage = { getItem: k => (k === 'nombreGestor' ? 'Juan García' : null) };
  const document = { getElementById: () => null, querySelector: () => null };
  const api = new Function('window', 'localStorage', 'document', codigo)(window, localStorage, document);
  return {
    async generar(cliente, valores, plantillas = {}) {
      window._wk = '-K' + Math.random().toString(36).slice(2, 8);
      window.DB[window._wk] = cliente;
      api.plantillas(plantillas);
      await api.generar(valores);
      return api.salida();
    },
  };
}

const valores = (plantilla, montoManual = '', pagoSugerido = '', cifra = 'requerido') => ({
  plantilla, etapa: 'visita', tono: 'media', monto: true, cifra, montoManual, pagoSugerido, atraso: '',
  oferta: '', relacion: 'deudor', contexto: '', solucion: 'auto', extension: 'normal', lineas: '', telContacto: '' });

// La cartera de García: ruta del banco, sin cuotaSemanal ni numeroPagos.
const RUTA = { nombre: 'ARACELI MARTINEZ SOLIS', telefono: '8341600611', tipo: 'ruta', diaPago: 'Sábado',
  numCliente: '01-01-07604-44859523', pagoRequerido: 1533, diasAtraso: 35 };
const CONVENIO = { nombre: 'JUAN PEREZ', telefono: '8341234567', tipo: '', diaPago: 'Lunes',
  numeroPagos: 30, pagosRealizados: 5, cuotaSemanal: 304 };
const CERO = /\$0(?![\d.,])/;

async function comprobar(codigo) {
  const fallos = {};
  const mal = (grupo, txt) => { (fallos[grupo] = fallos[grupo] || []).push(txt); };
  const H = () => hoja(codigo);

  // 1 · sin cuota + cantidad escrita → esa cantidad
  for (const pl of ['recordatorio', 'gracias', 'bienvenida']) {
    const r = await H().generar(RUTA, valores(pl, '1533'));
    if (!r.texto.includes('$1,533') || CERO.test(r.texto)) mal(1, `ruta · ${pl} · Pago requerido 1533 → «${r.texto.split('\n').filter(l => l.includes('$')).join(' / ') || r.aviso}»`);
  }
  {
    const r = await H().generar(RUTA, valores('recordatorio', '1533', '800', 'sugerido'));
    if (!r.texto.includes('$800')) mal(1, `ruta · recordatorio · Sugerido 800 → «${r.texto.split('\n').filter(l => l.includes('$')).join(' / ') || r.aviso}» (tocaba $800)`);
  }
  {
    const r = await H().generar({ ...CONVENIO, cuotaSemanal: '1,500' }, valores('recordatorio', '1500'));
    if (!r.texto.includes('$1,500')) mal(1, `convenio con la cuota como texto «1,500» · Pago requerido 1500 → «${r.texto.split('\n').filter(l => l.includes('$')).join(' / ') || r.aviso}»`);
  }

  // 2 · sin cifra → aviso, sin texto
  {
    const r = await H().generar(RUTA, valores('recordatorio', ''));
    if (r.texto || !/no tiene cuota semanal/.test(r.aviso) || !/Pago requerido/.test(r.aviso)) mal(2, `ruta · recordatorio · sin cantidad → texto «${r.texto.split('\n').filter(l => l.includes('$')).join(' / ')}» · aviso «${r.aviso}»`);
  }
  {
    const r = await H().generar(RUTA, valores('vencido', '1533'));
    if (r.texto || !/saldo pendiente/.test(r.aviso)) mal(2, `ruta · vencido · 1533 → texto «${r.texto.split('\n').filter(l => l.includes('$')).join(' / ')}» · aviso «${r.aviso}»`);
  }

  // 3 · el convenio con cuota, como siempre
  {
    const r = await H().generar(CONVENIO, valores('vencido', '1533'));
    if (!r.texto.includes('Monto a pagar: $304') || !r.texto.includes('Saldo pendiente total: $7,600') || r.aviso) mal(3, `convenio · vencido → «${r.texto.split('\n').filter(l => l.includes('$')).join(' / ')}» · aviso «${r.aviso}»`);
    const g = await H().generar(CONVENIO, valores('pers:-P1', '1533'), { personalizadas: { '-P1': { texto: 'Saldo {saldoPend}, tal cual', fecha: 1 } } });
    if (g.texto !== 'Saldo {saldoPend}, tal cual') mal(3, `las guardadas (pers:) se mandan tal cual: salió «${g.texto}» · aviso «${g.aviso}»`);
  }

  // 4 · barrido: ningún texto con $0
  const clientes = [RUTA, CONVENIO, { ...CONVENIO, cuotaSemanal: 0 }, { ...CONVENIO, cuotaSemanal: undefined },
    { ...CONVENIO, numeroPagos: undefined }, { ...CONVENIO, pagosRealizados: 30 }, { nombre: 'KENIA' }];
  const propias = [{}, { recordatorio: 'Su pago {cuota} · saldo {saldoPend} · {gestor}' }];
  let n = 0, conCero = 0;
  for (const c of clientes) for (const pl of ['recordatorio', 'vencido', 'gracias', 'bienvenida'])
    for (const m of ['', '0', '1500', '$1,500', 'abc']) for (const s of ['', '800']) for (const ch of ['requerido', 'sugerido'])
      for (const p of propias) {
        n++;
        const r = await H().generar(c, valores(pl, m, s, ch), p);
        // Un convenio liquidado SÍ tiene saldo $0: es un dato, no un hueco.
        const t = c.pagosRealizados === 30 ? r.texto.replace(/Saldo pendiente total: \$0|saldo \$0/g, '') : r.texto;
        if (CERO.test(t)) { conCero++; if (conCero <= 4) mal(4, `${c.tipo === 'ruta' ? 'ruta' : JSON.stringify({ cuota: c.cuotaSemanal, pagos: c.numeroPagos })} · ${pl} · requerido «${m}» · sugerido «${s}» · ${ch} → «${r.texto.split('\n').filter(l => /\$0/.test(l)).join(' / ')}»`); }
        if (!r.texto && !r.aviso) mal(4, `sin texto y sin aviso: ${pl} · «${m}»`);
      }
  if (conCero > 4) mal(4, `… y ${conCero - 4} más (de ${n})`);
  return { fallos, n };
}

// 5 · Kotlin dice lo mismo
function avisosKotlin() {
  const malos = [];
  if (!KT.includes('fun avisoPlantillaSinCifra(')) return ['MensajeHoja.kt no tiene avisoPlantillaSinCifra: Kotlin sigue mandando la plantilla con $0'];
  const js = recortarFuncion(HTML, 'function _msgAvisoPlantillaSinCifra(');
  const kt = recortarDe(KT, 'fun avisoPlantillaSinCifra(', '\n\n');
  const textosJs = [...js.matchAll(/'([^']+)'/g)].map(m => m[1]).filter(t => t.length > 40);
  const textosKt = [...kt.matchAll(/"([^"]+)"/g)].map(m => m[1].replace(/\\\$/g, '$')).filter(t => t.length > 40);
  if (textosJs.length !== 2 || JSON.stringify(textosJs) !== JSON.stringify(textosKt))
    malos.push('los avisos no son los mismos:\n      JS:     ' + JSON.stringify(textosJs) + '\n      Kotlin: ' + JSON.stringify(textosKt));
  const gen = recortarDe(KT, 'fun generar(e: Estado', 'val tipo = tipoCrudo(e)');
  if (!/textoPlantilla\([^)]*montoDeHoja\(e\)\)/.test(gen)) malos.push('MensajeHoja.generar no le pasa montoDeHoja(e) a textoPlantilla');
  if (!/avisoPlantillaSinCifra\(falta\)/.test(gen)) malos.push('MensajeHoja.generar no avisa con avisoPlantillaSinCifra');
  return malos;
}

const t0 = Date.now();
let rojo = false;
const NOMBRES = {
  1: 'sin cuota, la plantilla lleva la cantidad que el gestor escribió',
  2: 'sin cifra que poner, aviso y ningún texto',
  3: 'el convenio con cuota y las guardadas, como siempre',
  4: 'barrido: ningún texto de plantilla con $0',
};
const hoy = await comprobar(codigoDeHoy());
console.log('A · la hoja de JS de hoy (www/index.html)');
for (const g of [1, 2, 3, 4]) {
  const f = hoy.fallos[g];
  console.log(`  ${f ? '✗' : '✓'} ${g} · ${NOMBRES[g]}${g === 4 ? ` (${hoy.n} combinaciones)` : ''}`);
  if (f) { rojo = true; for (const x of f) console.log('      ' + x); }
}
console.log('B · Kotlin (MensajeHoja.kt)');
const kt = avisosKotlin();
console.log(`  ${kt.length ? '✗' : '✓'} los mismos avisos y generar() le pasa la cantidad de la hoja a la plantilla`);
if (kt.length) { rojo = true; for (const x of kt) console.log('      ' + x); }

console.log('C · negativo: con el código de la v430 plantado, 1, 2 y 4 TIENEN que fallar');
let viejo;
try {
  if (!HTML.includes('function _msgMontoDeHoja(')) throw new Error('no hay nada que plantar: index.html todavía es el de la v430 (ver A)');
  viejo = await comprobar(plantar(codigoDeHoy(), V430));
}
catch (err) { console.log('  ✗ ' + err.message); rojo = true; }
if (viejo) for (const g of [1, 2, 4]) {
  const f = viejo.fallos[g];
  console.log(`  ${f ? '✓' : '✗'} ${g} falla con la v430${f ? ': ' + f[0] : ' (NO falló: la comprobación no mira nada)'}`);
  if (!f) rojo = true;
}

console.log(`\n${rojo ? '✗ Hay fallos' : '✓ Todo en verde'} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(rojo ? 1 : 0);
