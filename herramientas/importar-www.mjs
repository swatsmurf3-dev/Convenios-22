#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────
// importar-www.mjs — importa DE VERDAD cada módulo de www/, con los
// globales del navegador fingidos.
//
// NACIÓ DE UN FALLO DE ESTA MISMA SESIÓN. Se agregó un nombre a la lista
// de imports EQUIVOCADA —el bloque que viene de ia-mensajes.js en vez del
// que viene de ia-nucleo.js— y `node --check` lo dio por bueno: la
// sintaxis era impecable. El error solo aparece al RESOLVER el módulo:
//
//   The requested module './ia-mensajes.js' does not provide an
//   export named 'construirBloqueContextoIA'
//
// En el teléfono eso no es un aviso: el módulo no carga, y la pantalla
// entera deja de existir. Es de los pocos fallos de JS que cuestan un APK.
//
// Los archivos de pantalla tocan `window` en cuanto se cargan, así que
// hasta ahora no se podían importar aquí y se quedaban sin esta red. Se
// finge lo mínimo para que lleguen hasta el final: lo que se comprueba no
// es que funcionen, es que TODOS SUS IMPORTS RESUELVAN.
// ─────────────────────────────────────────────────────────────────────
import { readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const WWW = join(dirname(fileURLToPath(import.meta.url)), '..', 'www');

// ── El navegador de mentira ─────────────────────────────────────────
// Un Proxy que contesta a cualquier cosa: así da igual qué propiedad
// pida el archivo al cargarse. No se persigue fidelidad, se persigue
// llegar al final del módulo sin reventar por algo que no es el import.
const nada = () => trampa;
const trampa = new Proxy(nada, {
  get(_, k) {
    if (k === Symbol.toPrimitive || k === 'toString' || k === 'valueOf') return () => '';
    if (k === Symbol.iterator) return function* () {};
    if (k === 'then') return undefined;          // que no lo confundan con una promesa
    if (k === 'length') return 0;
    return trampa;
  },
  set() { return true; },
  has() { return true; },
  apply() { return trampa; },
  construct() { return trampa; },
});

const almacen = new Map();
globalThis.window = globalThis;
const poner = (n, v) => { try { globalThis[n] = v; } catch (e) { /* de solo lectura en Node */ } };
poner('document', trampa);
poner('location', trampa);
const _ls = {
  getItem: k => (almacen.has(k) ? almacen.get(k) : null),
  setItem: (k, v) => almacen.set(k, String(v)),
  removeItem: k => almacen.delete(k),
  clear: () => almacen.clear(),
};
poner('localStorage', _ls); poner('sessionStorage', _ls);
poner('alert', () => {});
poner('requestAnimationFrame', () => 0);
poner('matchMedia', () => trampa);
poner('Capacitor', trampa);
// Firebase y compañía se cuelgan de window desde index.html.
for (const n of ['ref', 'db', 'push', 'set', 'onValue', 'DB', 'fmt', 'calidadPago',
                 'abrirWhatsAppTexto', '_traza', '_iaAvisar', 'firebase']) {
  if (globalThis[n] === undefined) poner(n, trampa);
}

const archivos = readdirSync(WWW)
  .filter(f => f.endsWith('.js') || f.endsWith('.mjs'))
  // sw.js vive en otro mundo; auditoria-legal y eval-motor son HERRAMIENTAS
  // que corren al importarse (una audita, la otra llama a Gemini), no
  // módulos del APK: aquí solo ensuciarían la salida.
  .filter(f => !['sw.js', 'auditoria-legal.mjs', 'eval-motor.mjs'].includes(f))
  .sort();

let fallos = 0;
for (const f of archivos) {
  try {
    await import(pathToFileURL(join(WWW, f)).href);
    console.log('  ✓ ' + f);
  } catch (e) {
    const m = String((e && e.message) || e);
    // Lo que se caza aquí es la RESOLUCIÓN. Un fallo de ejecución del
    // navegador fingido no es un fallo del código y no debe teñir de rojo.
    const esResolucion = /does not provide an export|Cannot find module|Cannot find package|ERR_MODULE_NOT_FOUND|is not defined/.test(m);
    if (esResolucion && !/is not defined/.test(m)) {
      fallos++;
      console.log('  ✗ ' + f + '\n      ' + m);
    } else {
      console.log('  ~ ' + f + '  (no resolvió por el navegador fingido: ' + m.slice(0, 60) + ')');
    }
  }
}

console.log('\n════ módulos: ' + archivos.length + ' · PROBLEMAS: ' + fallos + ' ════');
process.exit(fallos ? 1 : 0);
