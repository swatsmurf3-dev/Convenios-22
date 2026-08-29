#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────
// palancas-repetidas.mjs — mide la repetición POR CONCEPTO, no por línea.
//
// POR QUÉ EXISTE. auditar-prompts.mjs busca LÍNEAS de texto idénticas en
// muchos prompts. Eso no caza el fallo que reporta el gestor: "el
// mensaje cambia, pero siempre acaba hablando de moratorios". El mismo
// concepto llega al prompt por CUATRO rutas distintas y con redacción
// distinta cada vez, así que ninguna línea se repite — y el concepto
// está en el 100%.
//
// Aquí se cuenta el CONCEPTO, separando dos cosas que no son lo mismo:
//   · EMPUJE — una línea que le dice al modelo que hable de eso.
//   · VETO   — una línea que le prohíbe hablar de eso. No cuenta.
// ─────────────────────────────────────────────────────────────────────
import { armarCobranza } from '../netlify/functions/armar-prompt.mjs';

const CLIENTE = {
  nombre: 'RAFAEL CONTRERAS GONZALEZ', numCliente: '01-01-09305-1774743',
  cuotaSemanal: 685, numeroPagos: 52, pagosRealizados: 9,
  fechaInicio: '2026-01-05', tipo: 'convenio', telefono: '8341600611',
  diaPago: 'Martes',
};

const CONCEPTOS = {
  'moratorio':  /moratori/i,
  'buró':       /bur[óo] de cr[ée]dito|Sociedades de Informaci[óo]n/i,
  'historial':  /historial (crediticio|de pago)/i,
  'legal':      /acciones legales|v[ée]ncimiento anticipado|saldo insoluto/i,
  'calendario': /apartar el pago|adelantar el pago|amarrar el pago|apenas (recibe|le cae)/i,
  'tranquil.':  /pendiente de encima|cuenta tranquila|le cierra el tema|control de su cr[ée]dito/i,
  'propiedad':  /queda completamente suyo|due[ñn]o pleno|propiedad completa|cierra el cr[ée]dito/i,
};

// Una línea que PROHÍBE no empuja. Se detecta por la línea, no por el prompt.
const VETO = /PROHIBID|Prohibid|prohibido|No menciones|no menciones|NUNCA (des|menciones)|queda fuera|ignórala|est[áa] vac[íi]a/;

const ejes = { variante: ['ficha', 'v2'], etapa: ['visita', 'seguimiento', 'notificacion'],
  tono: ['suave', 'media', 'alta'], extension: ['corto', 'normal', 'detallado'],
  objetivo: ['hoy', 'salida'], perfil: ['buena', 'regular', 'batallozo'] };

const casos = [];
for (const variante of ejes.variante) for (const etapa of ejes.etapa)
  for (const tono of ejes.tono) for (const extension of ejes.extension)
    for (const objetivo of ejes.objetivo) for (const perfil of ejes.perfil)
      casos.push({ variante, etapa, tono, extension, objetivo, perfil });

const REP = 6;
const filas = [];
for (const c of casos) for (let r = 0; r < REP; r++) {
  const p = armarCobranza({ cliente: CLIENTE, memoria: {},
    opciones: { ...c, incluirMonto: true, montoManual: 2056, atraso: 3,
      nombreGestor: 'Ubaldo', firmaTel: '8341600611', telefono: '8341600611' },
  }).systemPrompt;
  const empuja = {};
  for (const [nombre, re] of Object.entries(CONCEPTOS)) {
    empuja[nombre] = String(p).split('\n')
      .some(l => re.test(l) && !VETO.test(l));
  }
  filas.push({ ...c, empuja });
}

const pct = (n, d) => (100 * n / d).toFixed(0).padStart(3) + '%';
const tabla = (titulo, agrupar) => {
  console.log('\n── ' + titulo + ' ──');
  const grupos = new Map();
  for (const f of filas) {
    const k = agrupar(f);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(f);
  }
  const cab = Object.keys(CONCEPTOS);
  console.log('  '.padEnd(16) + cab.map(c => c.padStart(11)).join(''));
  for (const [k, g] of grupos) {
    console.log('  ' + k.padEnd(14) +
      cab.map(c => pct(g.filter(f => f.empuja[c]).length, g.length).padStart(11)).join(''));
  }
};

console.log(`prompts medidos: ${filas.length}`);
tabla('TOTAL', () => 'todos');
tabla('por perfil de pago', f => f.perfil);
tabla('por presión', f => f.tono);
tabla('por situación', f => f.etapa);
tabla('por variante', f => f.variante);
