#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────
// serie-mismo-cliente.mjs — lo que de verdad ve el gestor.
//
// Nadie compara 400 prompts sueltos. El cliente compara los SEIS
// mensajes que le llegaron a él. Esto simula esa serie guardando
// exactamente lo que guarda el teléfono (js.palancas) y cuenta cuántas
// veces se repite el MISMO argumento.
//
// Mide los tres bloques que deciden de qué habla el mensaje:
//   · [DATO DE APOYO]  — argumento informativo (obtenerArgumentosIA)
//   · beneficios       — el eje del mensaje (obtenerBeneficiosIA)
//   · palancas         — la psicológica (obtenerPersuasionIA)
// ─────────────────────────────────────────────────────────────────────
import { armarCobranza } from '../netlify/functions/armar-prompt.mjs';
import { BENEFICIOS_IA } from '../www/ia-nucleo.js';

const CLIENTE = { nombre:'RAFAEL CONTRERAS GONZALEZ', numCliente:'01-01-09305-1774743',
  cuotaSemanal:685, numeroPagos:52, pagosRealizados:9, fechaInicio:'2026-01-05',
  tipo:'convenio', telefono:'8341600611', diaPago:'Martes' };

const ARG = { moratorio:/moratori/i, historial:/historial (crediticio|de pago)/i,
  calendario:/apartar el pago|adelantar el pago|amarrar el pago|apenas (recibe|le cae)|ingreso entra en d[íi]a fijo/i,
  tranquil:/pendiente de encima|cuenta tranquila|cierra el tema|control de su cr[ée]dito|solo su cuota/i,
  propiedad:/queda completamente suyo|due[ñn]o pleno|propiedad completa|[úu]ltimo pago/i };

function bloque(p, cab) {
  const L = String(p).split('\n');
  const i = L.findIndex(l => l.startsWith(cab));
  if (i < 0) return '';
  const out = [];
  for (let j = i; j < L.length; j++) {
    if (j > i && /^\[[A-ZÁÉÍÓÚÑ]/.test(L[j])) break;
    out.push(L[j]);
  }
  return out.join('\n');
}
// Los beneficios se identifican por su frase: el prompt no lleva el id.
const FRASE_A_ID = new Map();
for (const b of BENEFICIOS_IA) for (const m of b.mov) FRASE_A_ID.set(m.trim(), b.v);

const SERIE = [
  { etapa:'seguimiento',  tono:'suave', extension:'normal',    objetivo:'salida' },
  { etapa:'visita',       tono:'media', extension:'normal',    objetivo:'hoy'    },
  { etapa:'visita',       tono:'media', extension:'detallado', objetivo:'hoy'    },
  { etapa:'seguimiento',  tono:'media', extension:'normal',    objetivo:'salida' },
  { etapa:'visita',       tono:'alta',  extension:'normal',    objetivo:'hoy'    },
  { etapa:'notificacion', tono:'alta',  extension:'detallado', objetivo:'hoy'    },
];
const CORRIDAS = 400;

for (const perfil of ['buena','regular','batallozo']) {
  const cArg = {}, cBen = {};
  let repeArg = 0, serieMoratorio = 0, ejArg = '', ejBen = '';
  for (let k = 0; k < CORRIDAS; k++) {
    let gastadas = [];
    const seqA = [], seqB = [];
    for (const paso of SERIE) {
      const r = armarCobranza({ cliente: CLIENTE,
        memoria: { palancasGastadas: gastadas },
        opciones: { ...paso, variante:'ficha', perfil, incluirMonto:true,
          montoManual:2056, atraso:3, nombreGestor:'Ubaldo',
          firmaTel:'8341600611', telefono:'8341600611' } });
      gastadas = Array.isArray(r.palancas) ? r.palancas : [];   // lo que guarda el teléfono

      const d = bloque(r.systemPrompt, '[DATO DE APOYO]');
      let a = '—';
      for (const [n, re] of Object.entries(ARG))
        if (d.split('\n').some(l => re.test(l))) { a = n; break; }
      seqA.push(a); cArg[a] = (cArg[a]||0)+1;

      const enc = bloque(r.systemPrompt, '[EL ENCARGO]');
      const ids = [];
      for (const l of enc.split('\n')) {
        const t = l.replace(/^·\s*/,'').trim();
        if (FRASE_A_ID.has(t)) ids.push(FRASE_A_ID.get(t));
      }
      for (const id of new Set(ids)) cBen[id] = (cBen[id]||0)+1;
      seqB.push(ids.includes('base_intereses') ? 'base_intereses' : (ids[0]||'—'));
    }
    const conArg = seqA.filter(x=>x!=='—');
    if (conArg.length && new Set(conArg).size === 1) repeArg++;
    if (seqB.filter(x=>x==='base_intereses').length >= 3) serieMoratorio++;
    if (!k) { ejArg = seqA.join(' → '); ejBen = seqB.join(' → '); }
  }
  const tot = CORRIDAS * SERIE.length;
  const pc = (v,d=tot) => (100*v/d).toFixed(0).padStart(3)+'%';
  console.log(`\n═══ perfil ${perfil} ═══`);
  console.log('  [DATO DE APOYO] en una serie:  ' + ejArg);
  console.log('  beneficio "intereses" en una serie: ' + ejBen);
  console.log('  · argumento de apoyo — reparto:');
  for (const [k,v] of Object.entries(cArg).sort((a,b)=>b[1]-a[1]))
    console.log('      ' + k.padEnd(14) + pc(v));
  console.log('  · series de 6 con SIEMPRE el mismo argumento: ' + pc(repeArg, CORRIDAS));
  console.log('  · beneficios — reparto:');
  for (const [k,v] of Object.entries(cBen).sort((a,b)=>b[1]-a[1]))
    console.log('      ' + k.padEnd(20) + pc(v));
  console.log('  · series donde "base_intereses" sale 3+ de 6 veces: ' + pc(serieMoratorio, CORRIDAS));
}
