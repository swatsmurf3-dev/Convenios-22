#!/usr/bin/env node
/**
 * LA MEMORIA DE LOS MENSAJES EN EL ALMACÉN NATIVO (v418)
 * =====================================================================
 *
 * POR QUÉ EXISTE
 * --------------
 * La memoria que evita mensajes calcados (previo, variedad, historial,
 * contacto, palancas) salió de localStorage —que Kotlin no puede leer—
 * a SharedPreferences, con el plugin MemoriaIA (native-plugins/memoria/)
 * y una copia en memoria en JS (www/ia-memoria.js). Lo que puede salir
 * mal no se ve: los mensajes salen igual de plausibles aunque la memoria
 * se pierda, se duplique o sea la de otro gestor.
 *
 * QUÉ COMPRUEBA — con ia-memoria.js e ia-mensajes.js REALES y un plugin
 * simulado (asíncrono, como el puente de Capacitor):
 *   A · sin plugin, o con MEMORIA_NATIVA apagada: es localStorage, igual
 *       que en la v417, y el plugin no se toca.
 *   B · con plugin: antes de que llegue la copia se lee de localStorage;
 *       la primera vez se migra lo de localStorage (solo la memoria); lo
 *       escrito mientras cargaba no se pierde; después se lee de la copia
 *       (también lo que escribió Kotlin) y cada escritura va al plugin y
 *       a localStorage.
 *   C · otro gestor: se borra historial, previo y variedad —lo mismo que
 *       _fijarGestor borra de localStorage— y se conservan contacto y
 *       palancas; al llegar la copia y con el aviso de index.html.
 *   D · si el plugin falla, todo sigue por localStorage.
 *   E · ia-mensajes.js escribe por el almacén (variedad, previo, historial,
 *       palancas) y purga el historial vencido también en el nativo.
 *   F · el contrato con Kotlin: nombre del plugin, métodos y campos.
 *
 *     node herramientas/memoria-nativa.mjs .
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const hechos = [], fallos = [];
const cuenta = {};
function comprueba(sec, que, ok, detalle) {
  cuenta[sec] = cuenta[sec] || [0, 0]; cuenta[sec][0]++; if (!ok) cuenta[sec][1]++;
  (ok ? hechos : fallos).push({ sec, linea: (ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '\n        ' + detalle : '') });
}
const espera = () => new Promise(r => setTimeout(r, 5));

// ── El navegador de mentira ──────────────────────────────────────────
const nada = () => trampa;
const trampa = new Proxy(nada, {
  get(_, k) {
    if (k === Symbol.toPrimitive || k === 'toString' || k === 'valueOf') return () => '';
    if (k === Symbol.iterator) return function* () {};
    if (k === 'then') return undefined;
    if (k === 'length') return 0;
    return trampa;
  },
  set() { return true; }, has() { return true; },
  apply() { return trampa; }, construct() { return trampa; },
});
// localStorage con las claves como propiedades propias, como el de
// verdad: Object.keys(localStorage) las enumera.
function nuevoLs(inicial) {
  const ls = {};
  Object.defineProperties(ls, {
    getItem: { value: k => (Object.prototype.hasOwnProperty.call(ls, k) ? ls[k] : null) },
    setItem: { value: (k, v) => { ls[k] = String(v); } },
    removeItem: { value: k => { delete ls[k]; } },
  });
  for (const [k, v] of Object.entries(inicial || {})) ls[k] = v;
  return ls;
}
// El plugin: SharedPreferences en un Map, contestando en otra vuelta.
function nuevoPlugin(sp, meta, falla) {
  const llamadas = [];
  return {
    llamadas, sp, meta,
    leerTodo() {
      llamadas.push(['leerTodo']);
      if (falla) return Promise.reject(new Error('simulado'));
      const datos = Object.fromEntries(sp);
      return new Promise(r => setTimeout(() => r({ datos, migrado: !!meta.migrado, gestor: meta.gestor || '' }), 1));
    },
    escribir(o) {
      llamadas.push(['escribir', JSON.parse(JSON.stringify(o))]);
      for (const [k, v] of Object.entries(o.cambios || {})) { if (v == null) sp.delete(k); else sp.set(k, v); }
      if (typeof o.migrado === 'boolean') meta.migrado = o.migrado;
      if (typeof o.gestor === 'string') meta.gestor = o.gestor;
      return Promise.resolve({ ok: true });
    },
  };
}
globalThis.window = globalThis;
const poner = (n, v) => { try { globalThis[n] = v; } catch { /* de solo lectura */ } };
poner('_traza', () => {});
const { crearMemoriaIA } = await import(pathToFileURL(join(RAIZ, 'www/ia-memoria.js')).href);
const montar = (lsIni, plugin) => {
  poner('localStorage', nuevoLs(lsIni));
  poner('Capacitor', { Plugins: plugin ? { MemoriaIA: plugin } : {} });
};

// ── A · sin plugin y apagada ─────────────────────────────────────────
{
  montar({ 'iaVar:ficha': '{"a":[],"c":[]}', gestorActivo: 'angel' }, null);
  const m = crearMemoriaIA({ nativa: true });
  m.escribir('iaPrevMsg:-N1:visita', 'hola'); m.borrar('iaVar:ficha');
  await espera();
  comprueba('A', 'sin plugin: escribe y borra en localStorage', localStorage.getItem('iaPrevMsg:-N1:visita') === 'hola' && localStorage.getItem('iaVar:ficha') === null);
  comprueba('A', 'sin plugin: lee de localStorage y enumera como Object.keys(localStorage)',
    m.leer('iaPrevMsg:-N1:visita') === 'hola' && JSON.stringify(m.claves()) === JSON.stringify(Object.keys(localStorage)));
  comprueba('A', 'sin plugin: lo dice (localStorage · sin plugin)', m.estado().fuente === 'localStorage' && m.estado().motivo === 'sin plugin', JSON.stringify(m.estado()));
  const p = nuevoPlugin(new Map(), {});
  montar({ 'iaVar:ficha': 'x' }, p);
  const m2 = crearMemoriaIA({ nativa: false });
  m2.escribir('iaVar:ficha', 'y');
  await espera();
  comprueba('A', 'apagada (MEMORIA_NATIVA=false): el plugin ni se toca', p.llamadas.length === 0 && localStorage.getItem('iaVar:ficha') === 'y' && m2.estado().motivo === 'apagada');
}

// ── B · la primera vez: migración, copia y escrituras ─────────────────
{
  const sp = new Map([['iaVar:viejo', 'no debe sobrevivir']]);
  const p = nuevoPlugin(sp, { migrado: false });
  montar({ 'iaVar:ficha': 'F', 'iaHistorial:tel:8341600611': '[]', 'iaContacto:tel:1': '{}', nombreGestor: 'Angel', gestorActivo: 'angel' }, p);
  let cargo = 0;
  const m = crearMemoriaIA({ nativa: true, alCargar: () => { cargo++; } });
  comprueba('B', 'antes de la copia se lee de localStorage', m.leer('iaVar:ficha') === 'F' && m.estado().fuente === 'localStorage');
  m.escribir('iaPrevMsg:-N1:visita', 'mientras cargaba');
  await espera(); await espera();
  comprueba('B', 'la migración deja el nativo igual a la memoria de localStorage (ni más ni menos)',
    JSON.stringify([...sp.keys()].sort()) === JSON.stringify(['iaContacto:tel:1', 'iaHistorial:tel:8341600611', 'iaPrevMsg:-N1:visita', 'iaVar:ficha'].sort())
      && sp.get('iaVar:ficha') === 'F', JSON.stringify([...sp]));
  comprueba('B', 'lo que no es memoria no se migra (nombreGestor, gestorActivo)', !sp.has('nombreGestor') && !sp.has('gestorActivo'));
  comprueba('B', 'queda anotado: migrada y de qué gestor', p.meta.migrado === true && p.meta.gestor === 'angel', JSON.stringify(p.meta));
  comprueba('B', 'lo escrito mientras cargaba está en la copia y en el nativo', m.leer('iaPrevMsg:-N1:visita') === 'mientras cargaba' && sp.get('iaPrevMsg:-N1:visita') === 'mientras cargaba');
  comprueba('B', 'alCargar corre una vez, con la copia puesta', cargo === 1 && m.estado().fuente === 'nativa', JSON.stringify(m.estado()));
  m.escribir('iaVar:ficha', 'G'); m.escribir('iaVar:recado', 'R'); m.borrar('iaContacto:tel:1');
  const antes = p.llamadas.length;
  await espera();
  comprueba('B', 'tres escrituras seguidas = UNA llamada al puente', p.llamadas.length === antes + 1, (p.llamadas.length - antes) + ' llamadas');
  comprueba('B', 'y llegan al nativo y a localStorage', sp.get('iaVar:ficha') === 'G' && sp.get('iaVar:recado') === 'R' && !sp.has('iaContacto:tel:1')
    && localStorage.getItem('iaVar:ficha') === 'G' && localStorage.getItem('iaContacto:tel:1') === null);
  // Lo que escriba Kotlin (en un arranque siguiente) se lee desde JS.
  sp.set('iaPrevMsg:-N9:visita', 'escrito por Kotlin');
  const p2 = nuevoPlugin(sp, p.meta);
  montar({ gestorActivo: 'angel' }, p2);
  const m2 = crearMemoriaIA({ nativa: true });
  await espera(); await espera();
  comprueba('B', 'el siguiente arranque no vuelve a migrar y lee lo que escribió Kotlin',
    m2.leer('iaPrevMsg:-N9:visita') === 'escrito por Kotlin' && m2.leer('iaVar:ficha') === 'G' && sp.get('iaVar:ficha') === 'G');
  comprueba('B', 'claves() enumera la copia (solo memoria)', m2.claves().every(k => /^ia(PrevMsg|Var|Historial|Contacto|Palancas):/.test(k)) && m2.claves().length === sp.size);
}

// ── C · otro gestor ──────────────────────────────────────────────────
{
  const sp = new Map([['iaVar:ficha', 'A'], ['iaPrevMsg:-N1:visita', 'A'], ['iaHistorial:tel:1', '[]'], ['iaContacto:tel:1', '{}'], ['iaPalancas:-N1', '[]']]);
  const p = nuevoPlugin(sp, { migrado: true, gestor: 'angel' });
  montar({ gestorActivo: 'josue' }, p);   // _fijarGestor ya corrió antes de que esto cargara
  const m = crearMemoriaIA({ nativa: true });
  await espera(); await espera();
  comprueba('C', 'al cargar con otro gestor: fuera historial, previo y variedad; se quedan contacto y palancas',
    JSON.stringify([...sp.keys()].sort()) === JSON.stringify(['iaContacto:tel:1', 'iaPalancas:-N1']) && m.leer('iaVar:ficha') === null, JSON.stringify([...sp.keys()]));
  comprueba('C', 'y queda anotado el gestor nuevo', p.meta.gestor === 'josue');
  sp.set('iaVar:ficha', 'B'); m.escribir('iaVar:ficha', 'B');
  await espera();
  m.borrarPrefijos(['iaHistorial:', 'iaPrevMsg:', 'iaVar:'], 'garcia');
  await espera();
  comprueba('C', 'el aviso de _fijarGestor (con la copia puesta) borra lo mismo y anota el gestor', !sp.has('iaVar:ficha') && m.leer('iaVar:ficha') === null && p.meta.gestor === 'garcia');
  // El aviso ANTES de que llegue la copia se aplica al llegar.
  const sp2 = new Map([['iaVar:ficha', 'X'], ['iaPalancas:-N1', '[]']]);
  const p2 = nuevoPlugin(sp2, { migrado: true, gestor: 'garcia' });
  montar({ gestorActivo: 'garcia' }, p2);
  const m2 = crearMemoriaIA({ nativa: true });
  m2.borrarPrefijos(['iaVar:'], 'garcia');
  await espera(); await espera();
  comprueba('C', 'el aviso antes de la copia se aplica al llegar', !sp2.has('iaVar:ficha') && sp2.has('iaPalancas:-N1') && m2.leer('iaVar:ficha') === null);
  const html = readFileSync(join(RAIZ, 'www/index.html'), 'utf8');
  const fij = html.slice(html.indexOf('function _fijarGestor(id){'), html.indexOf('window.elegirGestor'));
  comprueba('C', "_fijarGestor (index.html) avisa al almacén con los mismos prefijos que borra de localStorage",
    /window\._memoriaIABorrarPrefijos\(\['iaHistorial:','iaPrevMsg:','iaVar:'\], id\)/.test(fij)
      && fij.includes("k.startsWith('iaHistorial:')||k.startsWith('iaPrevMsg:')||k.startsWith('iaVar:')"));
}

// ── D · el plugin falla ──────────────────────────────────────────────
{
  const p = nuevoPlugin(new Map(), {}, true);
  montar({ 'iaVar:ficha': 'F' }, p);
  const m = crearMemoriaIA({ nativa: true });
  await espera(); await espera();
  const n = p.llamadas.length;
  m.escribir('iaVar:ficha', 'G');
  await espera();
  comprueba('D', 'si leerTodo falla: se queda en localStorage, lo dice, y no vuelve a llamar al plugin',
    m.leer('iaVar:ficha') === 'G' && localStorage.getItem('iaVar:ficha') === 'G' && m.estado().fuente === 'localStorage'
      && /plugin falló/.test(m.estado().motivo) && p.llamadas.length === n, JSON.stringify(m.estado()));
  const raro = { leerTodo: () => Promise.resolve('no es un objeto'), escribir: () => Promise.resolve({}) };
  montar({ 'iaVar:ficha': 'F' }, raro);
  const m2 = crearMemoriaIA({ nativa: true });
  await espera(); await espera();
  comprueba('D', 'si contesta sin datos: igual, localStorage', m2.leer('iaVar:ficha') === 'F' && m2.estado().fuente === 'localStorage');
}

// ── E · ia-mensajes.js escribe por el almacén ────────────────────────
{
  const ahora = Date.now();
  const sp = new Map([['iaHistorial:tel:8341600611', JSON.stringify([{ quien: 'gestor', texto: 'viejo', fecha: ahora - 40 * 864e5 },
                                                                      { quien: 'cliente', texto: 'vigente', fecha: ahora - 864e5 }])],
                      ['iaHistorial:tel:8340000000', JSON.stringify([{ quien: 'gestor', texto: 'todo vencido', fecha: ahora - 45 * 864e5 }])]]);
  const p = nuevoPlugin(sp, { migrado: true, gestor: 'angel' });
  montar({ gestorActivo: 'angel' }, p);
  const doc = new Proxy({}, { get: (_, k) => (k === 'getElementById' ? () => null : k === 'querySelectorAll' ? () => [] : trampa) });
  poner('document', doc); poner('location', trampa); poner('alert', () => {});
  poner('ref', trampa); poner('db', trampa); poner('push', trampa); poner('onValue', trampa);
  globalThis._wk = '-N1'; globalThis.DB = { '-N1': { telefono: '8341600611' } };
  const IM = await import(pathToFileURL(join(RAIZ, 'www/ia-mensajes.js')).href);
  await espera(); await espera();
  comprueba('E', 'al llegar la copia se purga el historial vencido también en el nativo',
    !sp.has('iaHistorial:tel:8340000000') && JSON.parse(sp.get('iaHistorial:tel:8341600611')).length === 1, JSON.stringify([...sp.keys()]));
  IM.variedadRegistrarIA('ficha', 'Buenas tardes señora Araceli (01-01-07604-44859523), le escribo de Controla Mx. ¿Me confirma a qué hora paso por su abono de $500?');
  IM.guardarPrevMsgIA('-N1', 'visita', 'el mensaje de hoy');
  IM.agregarTurnoHistorialIA('tel:8341600611', 'gestor', 'lo que se mandó');
  window.guardarPalancasGastadasIA('-N1', ['avance']);
  await espera();
  // v421: «señora» + nombre se normaliza como «señor» y «señorita» (hasta la
  // v420 el nombre de la clienta llegaba tal cual a la memoria).
  comprueba('E', 'variedad, previo, historial y palancas llegan al nativo',
    /Buenas tardes señora NOMBRE, le escribo/.test(sp.get('iaVar:ficha') || '') && sp.get('iaPrevMsg:-N1:visita') === 'el mensaje de hoy'
      && JSON.parse(sp.get('iaHistorial:tel:8341600611')).length === 2 && sp.get('iaPalancas:-N1') === '[["avance"]]', JSON.stringify([...sp]));
  comprueba('E', 'y se leen de vuelta como antes', IM.obtenerBloqueNoRepetirIA('-N1', 'visita').includes('"el mensaje de hoy"')
    && /FÓRMULAS QUEMADAS/.test(IM.bloqueVariedadIA('ficha')) && window.leerPalancasGastadasIA('-N1').join() === 'avance');
  comprueba('E', 'expone el aviso para _fijarGestor', typeof window._memoriaIABorrarPrefijos === 'function');
  comprueba('E', 'MEMORIA_NATIVA está encendida', IM.MEMORIA_NATIVA === true);
}

// ── F · el contrato con Kotlin ───────────────────────────────────────
{
  const kt = readFileSync(join(RAIZ, 'native-plugins/memoria/java/mx/controla/convau/MemoriaIAPlugin.kt'), 'utf8');
  const js = readFileSync(join(RAIZ, 'www/ia-memoria.js'), 'utf8');
  comprueba('F', 'el plugin se llama MemoriaIA en los dos lados', /@CapacitorPlugin\(name = "MemoriaIA"\)/.test(kt) && /P\.MemoriaIA/.test(js));
  comprueba('F', 'métodos leerTodo y escribir con @PluginMethod', /@PluginMethod\s+fun leerTodo\(/.test(kt) && /@PluginMethod\s+fun escribir\(/.test(kt));
  comprueba('F', 'campos: datos · migrado · gestor · cambios', ['"datos"', '"migrado"', '"gestor"', '"cambios"'].every(c => kt.includes(c))
    && /r\.datos/.test(js) && /r\.migrado/.test(js) && /r\.gestor/.test(js) && /\{ cambios \}/.test(js));
  comprueba('F', 'Kotlin guarda texto tal cual y borra con null', /if \(v == null\) ed\.remove\(k\) else ed\.putString\(k, v\)/.test(
    readFileSync(join(RAIZ, 'native-plugins/memoria/java/mx/controla/convau/MemoriaIA.kt'), 'utf8')));
}

console.log('');
const TIT = { A: 'A · sin plugin o apagada: localStorage, como en la v417', B: 'B · con plugin: migración, copia y escrituras',
  C: 'C · otro gestor', D: 'D · si el plugin falla', E: 'E · ia-mensajes.js por el almacén', F: 'F · el contrato con Kotlin' };
for (const sec of Object.keys(TIT)) {
  const propios = [...hechos, ...fallos].filter(x => x.sec === sec);
  if (!propios.length) continue;
  console.log('  ── ' + TIT[sec] + ' ──');
  for (const x of propios) console.log(x.linea);
  console.log('');
}
const tot = Object.values(cuenta).reduce((a, [n]) => a + n, 0);
console.log('════ ' + Object.entries(cuenta).map(([k, [n, f]]) => `${k}: ${n - f}/${n}`).join(' · ') + ' · comprobaciones: ' + tot + ' · PROBLEMAS: ' + fallos.length + ' ════');
console.log('');
process.exit(fallos.length ? 1 : 0);
