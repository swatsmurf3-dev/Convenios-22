import { readFileSync, writeFileSync } from 'node:fs';
const [,, entrada, ronda, etiqueta, salida] = process.argv;
const d = JSON.parse(readFileSync(entrada, 'utf8'));
const dinero = n => '$' + Number(n).toLocaleString('en-US');
function moneda(s) { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 2 === 0; }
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
