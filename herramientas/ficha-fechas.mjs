#!/usr/bin/env node
/**
 * ficha-fechas.mjs — lo que la ficha enseña, en la hora de México (v414)
 * =====================================================================
 *
 * POR QUÉ EXISTE
 * --------------
 * `new Date('2026-07-20')` es la medianoche en UTC: en Monterrey, las 6
 * de la tarde del día 19. La ficha enseñaba la fecha de inicio un día
 * antes, el próximo pago un día antes y en otro día de la semana, y los
 * compromisos igual. Nadie lo vio en meses porque la diferencia es de un
 * día y la ficha se lee de pie.
 *
 * Aquí se EJECUTAN las funciones reales de www/index.html —recortadas
 * del archivo, no copiadas— en cuatro zonas horarias (cada una en su
 * propio proceso, porque TZ se lee al arrancar node):
 *
 *   America/Monterrey · UTC · America/Los_Angeles (horario de verano)
 *   · Asia/Tokyo (al otro lado de UTC)
 *
 * y también contra un index.html anterior, donde DEBE fallar:
 *
 *     node herramientas/ficha-fechas.mjs ruta/a/index.html-viejo
 *
 * Comprueba además las fotos de la ficha en memoria (_fotoFicha).
 */
import { readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const modoZona = args[0] === '--zona';
// Acepta un index.html o la raíz de un repo (como las demás herramientas: `node … .`).
const arg = modoZona ? args[2] : args[0];
const ruta = !arg ? join(RAIZ, 'www', 'index.html')
  : (statSync(arg).isDirectory() ? join(arg, 'www', 'index.html') : arg);

// ── EL PROCESO PADRE: una corrida por zona horaria ───────────────────
if (!modoZona) {
  const ZONAS = ['America/Monterrey', 'UTC', 'America/Los_Angeles', 'Asia/Tokyo'];
  let fallos = 0, total = 0;
  console.log('\n  ── lo que la ficha enseña ──   (' + ruta.replace(RAIZ + '/', '') + ')');
  for (const z of ZONAS) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--zona', z, ruta],
      { env: { ...process.env, TZ: z }, encoding: 'utf8' });
    const salida = JSON.parse(r.stdout || '{"hechos":[],"fallos":["no corrió: ' + (r.stderr || '').slice(0, 200).replace(/"/g, "'") + '"]}');
    total += salida.hechos.length + salida.fallos.length;
    fallos += salida.fallos.length;
    console.log('\n  ' + z);
    for (const h of salida.hechos) console.log('  ✓ ' + h);
    for (const f of salida.fallos) console.log('  ✗ ' + f);
  }
  console.log('\n════ comprobaciones: ' + total + ' · PROBLEMAS: ' + fallos + ' ════\n');
  process.exit(fallos ? 1 : 0);
}

// ── EL PROCESO HIJO: todas las comprobaciones en SU zona ─────────────
const html = readFileSync(ruta, 'utf8');
function recortar(inicio, hasta) {
  const i = html.indexOf(inicio);
  if (i < 0) return null;
  if (hasta) { const j = html.indexOf(hasta, i); return j < 0 ? null : html.slice(i, j); }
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
const piezas = [
  recortar('function fmt(n)'),
  recortar('function _fechaDeCalendario(v)') || '',          // no existe en versiones viejas
  recortar('function _fichaFecha(iso)'),
  recortar('function _fichaProximoPago(c)'),
  recortar('function _fichaPendientes(clienteKey)'),
];
const memoria = recortar('const _FOTO_FICHA_MAX', '\n/**\n * RELOJ PARA FIREBASE');
const hechos = [], fallos = [];
const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push(que + (!ok && detalle !== undefined ? '  — ' + detalle : ''));

const ctx = vm.createContext({ Date, Number, String, Math, isNaN, Infinity, Map, Promise, setTimeout, window: {} });
vm.runInContext(piezas.join('\n') + `
  globalThis.__f = { _fichaFecha, _fichaProximoPago, _fichaPendientes };
`, ctx);
const F = ctx.__f;

// 1 · la fecha de inicio
comprueba('inicio «2026-07-20» se lee «20 jul 2026»', F._fichaFecha('2026-07-20') === '20 jul 2026', F._fichaFecha('2026-07-20'));
comprueba('inicio sin ceros «2026-7-5» se lee «5 jul 2026»', F._fichaFecha('2026-7-5') === '5 jul 2026', F._fichaFecha('2026-7-5'));
comprueba('primero de año no se va al año anterior', F._fichaFecha('2027-01-01') === '1 ene 2027', F._fichaFecha('2027-01-01'));
comprueba('vacío sigue vacío y la basura se enseña tal cual', F._fichaFecha('') === '' && F._fichaFecha('pronto') === 'pronto');
{
  const inst = '2026-07-20T22:30:00-06:00';
  const d = new Date(inst);
  const M = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  comprueba('un instante con hora se sigue leyendo como antes', F._fichaFecha(inst) === `${d.getDate()} ${M[d.getMonth()]} ${d.getFullYear()}`, F._fichaFecha(inst));
}
// 2 · el próximo pago
const px = (fi, n) => F._fichaProximoPago({ fechaInicio: fi, pagosRealizados: n });
comprueba('próximo pago de un convenio de lunes cae en lunes: «lun 28 sep»', px('2026-07-20', 9) === 'lun 28 sep', px('2026-07-20', 9));
comprueba('sin pagos, a la semana del inicio: «lun 27 jul»', px('2026-07-20', 0) === 'lun 27 jul', px('2026-07-20', 0));
comprueba('cruzando el fin del horario de verano de EE.UU.: «lun 9 nov»', px('2026-10-26', 1) === 'lun 9 nov', px('2026-10-26', 1));
comprueba('cruzando fin de año: «lun 4 ene»', px('2026-12-21', 1) === 'lun 4 ene', px('2026-12-21', 1));
comprueba('sin fecha de inicio, vacío', F._fichaProximoPago({}) === '');
// 3 · los compromisos
{
  const esc = (id, fecha, hora) => ({ clienteKey: 'C', tipo: 'pago', fecha, hora, monto: 300, nota: id, estado: 'pendiente' });
  ctx.window._COMPROMISOS = {
    a: esc('10oct', '2026-10-10'), b: esc('28sep-tarde', '2026-09-28', '17:00'), c: esc('4oct', '2026-10-04'),
    d: esc('28sep-mañana', '2026-09-28', '09:30'), e: esc('sinFecha', ''), f: { ...esc('otro', '2026-09-01'), clienteKey: 'X' },
    g: { ...esc('cerrado', '2026-09-02'), estado: 'cumplido' },
  };
  const l = F._fichaPendientes('C');
  const orden = l.map(x => x.texto).join(',');
  comprueba('compromisos en orden de fecha y hora, sin fecha al final', orden === '28sep-mañana,28sep-tarde,4oct,10oct,sinFecha', orden);
  comprueba('la fecha del compromiso es la que se capturó: «28 sep 2026»', l[0] && l[0].fecha === '28 sep 2026', l[0] && l[0].fecha);
  comprueba('solo los del cliente y solo los pendientes', l.length === 5);
}

// 4 · las fotos de la ficha en memoria
if (memoria) {
  const w = {};
  const mc = vm.createContext({ Date, Map, Promise, setTimeout, window: w });
  vm.runInContext(memoria, mc);
  let llamadas = 0, modo = 'ok';
  w._fotoGet = async (cid) => {
    llamadas++;
    if (modo === 'cuelga') return new Promise(() => {});
    if (modo === 'error') throw new Error('sin red');
    return { persona: 'P-' + cid, domicilio: 'D-' + cid };
  };
  const r1 = await w._fotoFicha('A', 200);
  const r2 = await w._fotoFicha('A', 200);
  comprueba('fotos: la primera va a la red, la segunda sale de memoria sin llamar',
    r1.origen === 'red' && r2.origen === 'memoria' && llamadas === 1 && r2.fotos.persona === 'P-A', JSON.stringify([r1.origen, r2.origen, llamadas]));
  w._fotoFichaOlvidar('A');
  const r3 = await w._fotoFicha('A', 200);
  comprueba('fotos: al guardarlas se olvidan y la siguiente va a la red', r3.origen === 'red' && llamadas === 2);
  modo = 'cuelga';
  const t0 = Date.now(); const r4 = await w._fotoFicha('B', 120);
  const r5 = await w._fotoFicha('B', 120);
  comprueba('fotos: si la red no contesta, se rinde a tiempo y NO guarda el fallo',
    r4.origen === 'se agotó' && r5.origen === 'se agotó' && Date.now() - t0 < 1000 && llamadas === 4, JSON.stringify([r4.origen, r5.origen, llamadas]));
  modo = 'error';
  const r6 = await w._fotoFicha('C', 120);
  comprueba('fotos: un error de red no revienta la ficha', r6.origen === 'error' && r6.fotos === null);
  modo = 'ok';
  for (let i = 0; i < 45; i++) await w._fotoFicha('L' + i, 200);
  const antes = llamadas;
  const viejo = await w._fotoFicha('L0', 200), nuevo = await w._fotoFicha('L44', 200);
  comprueba('fotos: guarda las últimas 40 y suelta las más viejas', viejo.origen === 'red' && nuevo.origen === 'memoria' && llamadas === antes + 1);
  const html2 = html;
  comprueba('fotos: _fotoSet y _fotoDel olvidan la memoria de ese cliente',
    /window\._fotoSet = async function\(cid, datos\)\{\s*window\._fotoFichaOlvidar/.test(html2) && /window\._fotoDel = async function\(cid\)\{\s*window\._fotoFichaOlvidar/.test(html2));
  comprueba('fotos: openModal usa la memoria y anota ficha/viaje',
    /await window\._fotoFicha\(k, 2500\)/.test(html2) && /'ficha\/viaje'/.test(html2));
} else {
  fallos.push('fotos: no existe _fotoFicha en este index.html');
}

process.stdout.write(JSON.stringify({ hechos, fallos }));
