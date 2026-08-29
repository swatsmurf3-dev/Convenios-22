#!/usr/bin/env node
// Por QUÉ BLOQUE entra cada concepto al prompt. Sin esto se sabe que
// se repite pero no dónde taparlo.
import { armarCobranza } from '../netlify/functions/armar-prompt.mjs';

const CLIENTE = { nombre:'RAFAEL CONTRERAS GONZALEZ', numCliente:'01-01-09305-1774743',
  cuotaSemanal:685, numeroPagos:52, pagosRealizados:9, fechaInicio:'2026-01-05',
  tipo:'convenio', telefono:'8341600611', diaPago:'Martes' };

const CONCEPTO = process.argv[2] ? new RegExp(process.argv[2], 'i') : /moratori/i;
const VETO = /PROHIBID|Prohibid|prohibido|No menciones|no menciones|NUNCA (des|menciones)|queda fuera|ignórala|est[áa] vac[íi]a/;

const casos = [];
for (const variante of ['ficha','v2'])
 for (const etapa of ['visita','seguimiento','notificacion'])
  for (const tono of ['suave','media','alta'])
   for (const extension of ['corto','normal','detallado'])
    for (const objetivo of ['hoy','salida'])
     for (const perfil of ['buena','regular','batallozo'])
      casos.push({ variante, etapa, tono, extension, objetivo, perfil });

const porBloque = new Map();
const ejemplos = new Map();
let n = 0;
for (const c of casos) for (let r = 0; r < 6; r++) {
  const p = armarCobranza({ cliente: CLIENTE, memoria: {},
    opciones: { ...c, incluirMonto:true, montoManual:2056, atraso:3,
      nombreGestor:'Ubaldo', firmaTel:'8341600611', telefono:'8341600611' } }).systemPrompt;
  n++;
  let bloque = '(sin bloque)';
  const vistos = new Set();
  for (const l of String(p).split('\n')) {
    const m = l.match(/^\[([^\]]+)\]/);
    if (m) bloque = m[1];
    if (CONCEPTO.test(l) && !VETO.test(l)) {
      vistos.add(bloque);
      if (!ejemplos.has(bloque)) ejemplos.set(bloque, l.trim().slice(0, 150));
    }
  }
  for (const b of vistos) porBloque.set(b, (porBloque.get(b) || 0) + 1);
}

console.log(`concepto: ${CONCEPTO}  ·  prompts: ${n}\n`);
const ord = [...porBloque.entries()].sort((a,b) => b[1]-a[1]);
for (const [b, c] of ord) {
  console.log(`${String((100*c/n).toFixed(0)).padStart(3)}%  [${b}]`);
  console.log(`      → ${ejemplos.get(b)}`);
}
const conAlguno = new Set();
console.log(`\ntotal de prompts con al menos una ruta: ${
  ord.reduce((s,[,c])=>Math.max(s,c),0)}+ (ver tabla)`);
