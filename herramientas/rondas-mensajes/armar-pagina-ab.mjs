import { readFileSync, writeFileSync } from 'node:fs';
const [,, entrada, ronda, etiqueta, salida] = process.argv;
const d = JSON.parse(readFileSync(entrada, 'utf8'));
const dinero = n => '$' + Number(n).toLocaleString('en-US');
// FNV-1a: con el hash de antes, r2 y r4 salían con el mismo orden A/B.
function moneda(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return ((h >>> 7) & 1) === 0; }
const casos = d.pares.map(p => {
  const v3primero = moneda(ronda + p.id);
  const [a, b] = v3primero ? ['v3', 'v2'] : ['v2', 'v3'];
  return { id: p.id, situacion: p.situacion, tipo: p.tipo, diaPago: p.diaPago,
    cliente: (p.trato ? p.trato + ' ' : '') + p.saludo, monto: dinero(p.monto),
    A: p[a].texto, B: p[b].texto, a, b };
});
const datos = { ronda, etiqueta, modelo: d.modelo, casos };
const html = readFileSync(new URL('./pagina-ab.plantilla.html', import.meta.url), 'utf8').replace('/*DATOS*/null', JSON.stringify(datos).replace(/</g, '\\u003c'));
writeFileSync(salida, html);
console.log(casos.map(c => c.id + ':' + c.a).join(' '));
