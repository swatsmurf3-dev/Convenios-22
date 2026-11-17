#!/usr/bin/env node
// Comprueba que migrar angeldos no reutilice su cartera anterior ni invalide las otras cinco.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const archivo = process.argv[2] ? resolve(process.argv[2]) : resolve(raiz, 'www/index.html');
const html = readFileSync(archivo, 'utf8');
const inicio = html.indexOf('function _cacheCarteraLlave(){');
const fin = html.indexOf('// El revelado y sus dos funciones viven ARRIBA', inicio);
assert(inicio >= 0 && fin > inicio, 'No se encontró el bloque real de caché');
const almacen = new Map();
const temporizadores = [];
const contexto = {
  _gsel: {id: 'angeldos', config: {projectId: 'xddd-b9f40'}},
  localStorage: {
    getItem: k => almacen.get(k) ?? null,
    setItem: (k, v) => almacen.set(k, String(v)),
    removeItem: k => almacen.delete(k),
  },
  window: {},
  setTimeout: fn => { temporizadores.push(fn); return temporizadores.length; },
};
runInNewContext(html.slice(inicio, fin), contexto);
const anterior = JSON.stringify({datos: {anterior: {nombre: 'Ejemplo anterior'}}, ts: 1, gestor: 'angeldos'});
almacen.set('cacheCartera:angeldos', anterior);
assert.equal(contexto._leerCacheCartera(), null, 'La base nueva no debe mostrar la cartera de la anterior');
assert.equal(almacen.get('cacheCartera:angeldos'), anterior, 'La copia anterior debe conservarse');
contexto._guardarCacheCartera({nuevo: {nombre: 'Ejemplo nuevo'}});
temporizadores.shift()();
assert.equal(contexto._leerCacheCartera().datos.nuevo.nombre, 'Ejemplo nuevo', 'La copia nueva debe poder reutilizarse');
contexto._gsel.config.projectId = 'otro-proyecto';
assert.equal(contexto._leerCacheCartera(), null, 'Una migración posterior tampoco debe cruzar proyectos');
for (const id of ['angel', 'garcia', 'romero', 'camacho', 'josue']) {
  contexto._gsel = {id, config: {projectId: 'sin-cambio'}};
  almacen.set('cacheCartera:' + id, JSON.stringify({datos: {existente: true}, ts: 2, gestor: id}));
  assert.equal(contexto._leerCacheCartera().datos.existente, true, 'Debe conservarse la caché de ' + id);
}
console.log('✓ Caché: proyecto nuevo aislado, copia anterior conservada y otros cinco gestores compatibles.');
