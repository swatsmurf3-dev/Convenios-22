// ─────────────────────────────────────────────────────────────────────
// comparar-prompts.mjs — una ronda A/B del PLAN-MENSAJES.md: el prompt de
// hoy (v2, el de producción) contra el prototipo v3 (prompt-v3.mjs), con
// el modelo REAL por el gemini-proxy de producción. No toca el prompt de
// producción: los dos se arman aquí y solo se le pide el texto a Gemini
// (gasta cuota: 32 llamadas por ronda, ~4,600 y ~500 tokens de entrada).
// Imprime los pares con lo que marca el guardrail y guarda el JSON que
// arma la página «¿Cuál mandarías?» (ver PLAN-MENSAJES.md).
//
// FUERA DEL CI a propósito: necesita red y cuota.
//
// Uso: node herramientas/comparar-prompts.mjs <salida.json>
//      node herramientas/comparar-prompts.mjs <salida.json> --niveles   (ronda 5: v3 corto · trato · tratoRazon, 8 casos)
//      node herramientas/comparar-prompts.mjs <salida.json> --enfoques  (ronda 6: visita · conserva · apoyo, 8 casos)
// ─────────────────────────────────────────────────────────────────────
import { writeFileSync } from 'node:fs';
import * as A from '../netlify/functions/armar-prompt.mjs';
import { MODELO_IA } from '../www/ia-nucleo.js';
import { validarSalidaIA, bloqueCorreccionIA } from '../www/ia-guardrail.js';
import { promptV3, promptEnfoque, ENFOQUES } from './prompt-v3.mjs';

const PROXY = 'https://cobros2.netlify.app/.netlify/functions/gemini-proxy';
const GESTOR = 'Angel Ubaldo';
const TEL = '8341600611';

// 16 casos: 2 situaciones × 4 tipos de cliente × 2 variantes.
// Desde la ronda 7, el saludo con el primer nombre, como lo escogió Angel
// («señor Francisco», no «señor Francisco Javier»). Los compuestos que se
// dicen juntos (José Luis, Juan Carlos, María Guadalupe) se quedan juntos.
const PERSONAS = [
  { nombre: 'FRANCISCO JAVIER RAMIREZ LUNA', saludo: 'Francisco', trato: 'señor' },
  { nombre: 'MARIA GUADALUPE TORRES SALAS', saludo: 'María Guadalupe', trato: 'señora' },
  { nombre: 'KENIA JUDITH RUVALCABA HERNANDEZ', saludo: 'Kenia', trato: 'señorita' },
  { nombre: 'JOSE LUIS HERNANDEZ CRUZ', saludo: 'José Luis', trato: 'señor' },
  { nombre: 'ROSA ELENA MARTINEZ PEREZ', saludo: 'Rosa', trato: 'señora' },
  { nombre: 'JUAN CARLOS MENDOZA RIOS', saludo: 'Juan Carlos', trato: 'señor' },
  { nombre: 'ANA KAREN LOPEZ GARZA', saludo: 'Ana Karen', trato: 'señorita' },
  { nombre: 'JORGE ALBERTO YANEZ ESPINOZA', saludo: 'Jorge', trato: 'señor' },
];
const MONTOS = [518, 760, 1250, 2056, 350, 4380, 685, 1540];
const DIAS = ['Sábado', 'Lunes', 'Viernes', 'Domingo', 'Sábado', 'Jueves', 'Lunes', 'Viernes'];
const TIPOS = ['normal', 'noContesta', 'noPuede', 'molesto'];
const SITS = ['visita', 'seguimiento'];

export function casos() {
  const out = [];
  let i = 0;
  for (const situacion of SITS) for (const tipo of TIPOS) for (let v = 0; v < 2; v++) {
    const p = PERSONAS[i % PERSONAS.length];
    const monto = MONTOS[(i * 3) % MONTOS.length];
    const dias = tipo === 'noPuede' ? 45 + (i % 3) * 20 : 3 + (i % 4);
    out.push({ id: 'c' + String(i + 1).padStart(2, '0'), situacion, tipo, ...p, monto, dias,
      diaPago: DIAS[i % DIAS.length], numCliente: '01-01-0' + (9300 + i) + '-17747' + String(40 + i) });
    i++;
  }
  return out;
}

function promptV2(c) {
  const contexto = c.tipo === 'noContesta' ? 'No ha contestado los últimos mensajes.'
    : c.tipo === 'molesto' ? 'Le molesta que le escriban para cobrarle.' : '';
  const cliente = { nombre: c.nombre, numCliente: c.numCliente, cuotaSemanal: c.monto, numeroPagos: 52, pagosRealizados: 9,
    fechaInicio: '2026-01-05', tipo: 'convenio', telefono: TEL, diaPago: c.diaPago };
  const opciones = { variante: 'ficha', objetivo: 'hoy', incluirMonto: true, montoManual: c.monto, atraso: c.dias,
    perfil: c.tipo === 'noPuede' ? 'batallozo' : 'regular', nombreGestor: GESTOR, firmaTel: TEL, telefono: TEL,
    etapa: c.situacion, tono: 'media', extension: (c.tipo === 'noContesta' || c.tipo === 'molesto') ? 'corto' : 'normal', contexto };
  const p = A.armarCobranza({ cliente, opciones, memoria: {} });
  return { system: p.systemPrompt, user: p.userPrompt };
}

async function generar({ system, user }) {
  const cuerpo = { modelo: MODELO_IA, systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }] };
  for (let intento = 0; intento < 3; intento++) {
    const t0 = Date.now();
    try {
      const r = await fetch(PROXY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
      const js = await r.json().catch(() => null);
      const texto = js?.candidates?.[0]?.content?.parts?.map(x => x.text).join('').trim();
      if (r.ok && texto) return { texto, ms: Date.now() - t0, tokens: js?.usageMetadata?.promptTokenCount || 0 };
    } catch (e) { /* reintenta */ }
    await new Promise(z => setTimeout(z, 1500 * (intento + 1)));
  }
  return { texto: '', ms: 0, tokens: 0, error: 'sin respuesta' };
}

async function enLotes(items, n, fn) {
  const out = new Array(items.length); let k = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (k < items.length) { const j = k++; out[j] = await fn(items[j], j); } }));
  return out;
}

const salida = process.argv[2] || 'pares.json';
const NIVELES = process.argv.includes('--niveles');
const CON_ENFOQUES = process.argv.includes('--enfoques');
// Con tres opciones se leen tres mensajes largos por caso: basta uno por
// situación y tipo (los dos de cada par solo cambian nombre y monto).
const lista = NIVELES || CON_ENFOQUES ? casos().filter((c, k) => k % 2 === 0) : casos();
const VERSIONES = CON_ENFOQUES ? ENFOQUES : NIVELES ? ['corto', 'conTrato', 'conRazon'] : ['v2', 'v3'];  // no 'trato': choca con el campo del caso
const trabajos = [];
for (const c of lista) for (const v of VERSIONES) trabajos.push({ c, v });
const res = await enLotes(trabajos, 4, async ({ c, v }) => {
  const pr = v === 'v2' ? promptV2(c)
    : CON_ENFOQUES ? promptEnfoque(c, { gestor: GESTOR, enfoque: v })
    : promptV3(c, { gestor: GESTOR, nivel: { v3: 'corto', corto: 'corto', conTrato: 'trato', conRazon: 'tratoRazon' }[v] });
  const opcVal = { contexto: 'mensajes', permitirCifras: true, cifrasEsperadas: [String(c.monto), ...c.numCliente.split('-')] };
  let g = await generar(pr);
  let val = g.texto ? validarSalidaIA(g.texto, opcVal) : { criticos: [{ detalle: 'sin texto' }], avisos: [] };
  // Como en producción (modo final): con un crítico del guardrail, una
  // segunda vuelta con el bloque de corrección. Igual para los dos prompts.
  let segunda = false;
  if (g.texto && val.criticos.length) {
    const g2 = await generar({ system: pr.system + '\n\n' + bloqueCorreccionIA(val), user: pr.user });
    if (g2.texto) { g = g2; val = validarSalidaIA(g.texto, opcVal); segunda = true; }
  }
  return { id: c.id, v, segunda, texto: g.texto, ms: g.ms, tokensPrompt: g.tokens, largoPrompt: pr.system.length,
    criticos: val.criticos.map(x => x.detalle), avisos: val.avisos.map(x => x.detalle) };
});
const pares = lista.map(c => { const o = { ...c }; for (const v of VERSIONES) o[v] = res.find(r => r.id === c.id && r.v === v); return o; });
writeFileSync(salida, JSON.stringify({ modelo: MODELO_IA, generado: new Date().toISOString(), pares }, null, 1));
for (const p of pares) {
  console.log(`\n=== ${p.id} · ${p.situacion} · ${p.tipo} · ${p.trato} ${p.saludo} · $${p.monto}`);
  for (const v of VERSIONES) {
    const r = p[v];
    console.log(`  [${v}] (${r.largoPrompt} car. de prompt, ${r.ms} ms${r.criticos.length ? ', ⛔ ' + r.criticos.join(' | ') : ''}${r.avisos.length ? ', ⚠️ ' + r.avisos.join(' | ') : ''})`);
    console.log('   ' + r.texto);
  }
}
const cuenta = v => pares.filter(p => p[v].criticos.length).length;
console.log('\nCríticos del guardrail: ' + VERSIONES.map(v => `${v} ${cuenta(v)}/${pares.length}`).join(' · '));
