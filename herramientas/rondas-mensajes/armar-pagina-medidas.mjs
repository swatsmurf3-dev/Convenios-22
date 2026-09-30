// Arma la página «¿Cuál mandarías?» de una ronda de medidas (ronda 5 del
// PLAN-MENSAJES.md): el mismo mensaje en varias medidas, en desorden por
// caso, con lo que cambia entre ellas marcado.
//
// Uso: node herramientas/rondas-mensajes/armar-pagina-medidas.mjs <pares.json> <ronda> <etiqueta> <salida.html>
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [,, entrada, ronda, etiqueta, salida] = process.argv;
const d = JSON.parse(readFileSync(entrada, 'utf8'));
const MEDIDAS = [
  { v: 'corto', nombre: 'Ganó el más corto' },
  { v: 'conTrato', nombre: 'Ganó el de trato' },
  { v: 'conRazon', nombre: 'Ganó el de trato y razón' },
];
const dinero = n => '$' + Number(n).toLocaleString('en-US');
function fnv(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
// Barajado fijo por ronda y caso (Fisher–Yates con la semilla FNV-1a).
function barajar(lista, semilla) {
  const a = lista.slice(); let h = fnv(semilla);
  for (let k = a.length - 1; k > 0; k--) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; const j = h % (k + 1); [a[k], a[j]] = [a[j], a[k]]; }
  return a;
}
const casos = d.pares.map(p => {
  const orden = barajar(MEDIDAS.map(m => m.v), ronda + p.id);
  for (const v of orden) if (!p[v] || !p[v].texto) throw new Error(`${p.id}: falta el texto de ${v}`);
  return { id: p.id, situacion: p.situacion, tipo: p.tipo, diaPago: p.diaPago,
    cliente: (p.trato ? p.trato + ' ' : '') + p.saludo, monto: dinero(p.monto),
    opciones: orden.map((v, k) => ({ letra: 'ABC'[k], v, texto: p[v].texto })) };
});
const datos = { ronda, etiqueta, modelo: d.modelo, medidas: MEDIDAS, casos };
const plantilla = join(dirname(fileURLToPath(import.meta.url)), 'pagina-medidas.plantilla.html');
const html = readFileSync(plantilla, 'utf8').replace('/*DATOS*/null', JSON.stringify(datos).replace(/</g, '\\u003c'));
writeFileSync(salida, html);
console.log(casos.map(c => c.id + ':' + c.opciones.map(o => o.v).join('/')).join('  '));
