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
//      node herramientas/comparar-prompts.mjs <salida.json> --enfoques  (ronda 6 y 7: visita · conserva · apoyo, 8 casos)
//      node herramientas/comparar-prompts.mjs <salida.json> --libre     (ronda 8: cercano · comprensivo · horario, 8 casos)
//      node herramientas/comparar-prompts.mjs <salida.json> --libre --r9 (ronda 9: cercano · detallado · cercanoHora)
//      node herramientas/comparar-prompts.mjs <salida.json> --libre --r10 (ronda 10: detallado · ejemplos · ejemplos2)
//      node herramientas/comparar-prompts.mjs <salida.json> --orden     (ronda 11: control · tratoPrimero · sinMonto, 4 casos, modelo de hoy)
//      node herramientas/comparar-prompts.mjs <salida.json> --suyo      (ronda 12: su mensaje y dos variantes, 8 casos, modelo de hoy)
//      node herramientas/comparar-prompts.mjs <salida.json> --gestor    (ronda 13: prompt-gestor.mjs, el mismo cliente tres días seguidos;
//                                                                        desde la v424, de punta a punta y en todos los chips: gestor-real.mjs)
//      con --modelo gemini-3.8-flash --pensar LOW desde la ronda 8
// ─────────────────────────────────────────────────────────────────────
import { writeFileSync } from 'node:fs';
import * as A from '../netlify/functions/armar-prompt.mjs';
import { MODELO_IA, configGeneracionIA } from '../www/ia-nucleo.js';
import { validarSalidaIA, bloqueCorreccionIA } from '../www/ia-guardrail.js';
import { promptV3, promptEnfoque, ENFOQUES, promptLibre, ESTILOS, ESTILOS_R9, ESTILOS_R10, NO_DECIR_LIBRE, promptOrden, ORDENES, promptSuyo, SUYOS } from './prompt-v3.mjs';
import { promptGestor } from './prompt-gestor.mjs';

const PROXY = 'https://magenta-chaja-f4a2b0.netlify.app/.netlify/functions/gemini-proxy';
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

// --modelo <nombre>: otro modelo del catálogo (ai.google.dev/gemini-api/docs/models)
// para medir si escribe mejor y cuánto tarda; sin él, el de producción.
const iModelo = process.argv.indexOf('--modelo');
const MODELO = iModelo > 0 ? process.argv[iModelo + 1] : MODELO_IA;
// --pensar <nivel>: gemini-3.8-flash no acepta el MINIMAL de la app
// («Thinking level MINIMAL is not supported for this model»); desde LOW sí.
const iPensar = process.argv.indexOf('--pensar');
const PENSAR = iPensar > 0 ? process.argv[iPensar + 1] : '';

async function generar({ system, user }) {
  // La misma configuración que usa la app para la cobranza (pensar lo mínimo,
  // tope de largo). Hasta la ronda 8 no se mandaba: el modelo pensaba lo que
  // quería, más lento de lo que sería en producción.
  const cuerpo = { modelo: MODELO, systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: configGeneracionIA('cobranza', MODELO) };
  if (PENSAR) cuerpo.generationConfig.thinkingConfig = { thinkingLevel: PENSAR };
  for (let intento = 0; intento < 3; intento++) {
    const t0 = Date.now();
    try {
      const r = await fetch(PROXY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
      const js = await r.json().catch(() => null);
      // Sin los parts de pensamiento (con gemini-3 pueden ocupar parts[0]).
      const texto = js?.candidates?.[0]?.content?.parts?.filter(x => !x.thought).map(x => x.text || '').join('').trim();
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
const LIBRE = process.argv.includes('--libre');
// --r9: las tres variantes del cercano (ronda 9) en lugar de los estilos de la 8.
const R9 = process.argv.includes('--r9');
// --r10: el detallado contra dos muestras escritas desde sus mensajes aprobados.
const R10 = process.argv.includes('--r10');
// --orden: ronda 11, dónde va el monto; solo los 4 casos de ruta de hoy (uno por tipo).
const ORDEN = process.argv.includes('--orden');
// --suyo: ronda 12, desde el mensaje que Angel escribió en la 11.
const SUYO = process.argv.includes('--suyo');
// --gestor: el prompt del gestor (prompt-gestor.mjs), lo que el mismo cliente
// recibiría tres días seguidos (cambia el ángulo y el cierre cada día).
const GESTOR_P = process.argv.includes('--gestor');
const FECHA_BASE = '2026-10-01';
const masDias = (f, n) => new Date(Date.parse(f + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
// Con tres opciones se leen tres mensajes largos por caso: basta uno por
// situación y tipo (los dos de cada par solo cambian nombre y monto).
const lista = ORDEN ? casos().filter((c, k) => k % 2 === 0 && c.situacion === 'visita')
  : GESTOR_P || SUYO || NIVELES || CON_ENFOQUES || LIBRE ? casos().filter((c, k) => k % 2 === 0) : casos();
const VERSIONES = GESTOR_P ? ['dia1', 'dia2', 'dia3'] : SUYO ? SUYOS : ORDEN ? ORDENES : LIBRE ? (R10 ? ESTILOS_R10 : R9 ? ESTILOS_R9 : ESTILOS) : CON_ENFOQUES ? ENFOQUES : NIVELES ? ['corto', 'conTrato', 'conRazon'] : ['v2', 'v3'];  // no 'trato': choca con el campo del caso
const trabajos = [];
for (const c of lista) for (const v of VERSIONES) trabajos.push({ c, v });
const res = await enLotes(trabajos, 4, async ({ c, v }) => {
  const pr = v === 'v2' ? promptV2(c)
    : GESTOR_P ? promptGestor(c, { gestor: GESTOR, fecha: masDias(FECHA_BASE, Number(v.slice(3)) - 1) })
    : SUYO ? promptSuyo(c, { gestor: GESTOR, version: v })
    : ORDEN ? promptOrden(c, { gestor: GESTOR, orden: v })
    : LIBRE ? promptLibre(c, { gestor: GESTOR, estilo: v })
    : CON_ENFOQUES ? promptEnfoque(c, { gestor: GESTOR, enfoque: v })
    : promptV3(c, { gestor: GESTOR, nivel: { v3: 'corto', corto: 'corto', conTrato: 'trato', conRazon: 'tratoRazon' }[v] });
  const opcVal = { contexto: 'mensajes', permitirCifras: true, cifrasEsperadas: [String(c.monto), ...c.numCliente.split('-')] };
  // Con --libre, además del guardrail, lo que no puede decir (NO_DECIR_LIBRE)
  // y que la base de Angel salga tal cual; si falla, hasta dos vueltas más.
  const revisar = texto => {
    const val = texto ? validarSalidaIA(texto, opcVal) : { criticos: [{ detalle: 'sin texto' }], avisos: [] };
    if ((LIBRE || GESTOR_P) && texto) {
      for (const f of pr.noDecir || NO_DECIR_LIBRE) if (f.rx.test(texto)) val.criticos.push({ detalle: 'No decir: ' + f.nombre });
      // La base de Angel tiene que salir tal cual (con --gestor la trae el prompt en `fijas`).
      const base = pr.fijas || (pr.system.match(/«([^»]+)» «(Mi nombre es [^»]+)» «(Su cuenta [^»]+)»/) || []).slice(1);
      if (base.length && !base.every(b => texto.includes(b))) val.criticos.push({ detalle: 'La entrada, la presentación o el monto no salieron tal cual' });
      if (GESTOR_P) {
        const libre = base.reduce((t, b) => t.replace(b, ''), texto);
        if (/[¿?]/.test(libre)) val.criticos.push({ detalle: 'Pregunta para cobrar: ofreces, no preguntas' });
        // v424: el cierre puede ir pegado o aparte, con mayúscula (como vGestor).
        if (pr.cierre && !texto.toLowerCase().includes(pr.cierre.toLowerCase())) val.criticos.push({ detalle: 'El cierre no salió tal cual: «' + pr.cierre + '»' });
        if (pr.clave && !pr.clave.test(libre)) val.criticos.push({ detalle: 'Falta lo del ángulo: ' + pr.claveTxt });
      }
    }
    return val;
  };
  let g = await generar(pr);
  let val = revisar(g.texto);
  // Como en producción (modo final): con un crítico del guardrail, una
  // segunda vuelta con el bloque de corrección. Igual para los dos prompts.
  let segunda = false;
  for (let vuelta = 0; vuelta < (LIBRE || GESTOR_P ? 2 : 1) && g.texto && val.criticos.length; vuelta++) {
    const correccion = LIBRE || GESTOR_P ? 'Tu mensaje anterior falló en esto; reescríbelo sin ello:\n' + val.criticos.map(x => '- ' + x.detalle).join('\n') : bloqueCorreccionIA(val);
    const g2 = await generar({ system: pr.system + '\n\n' + correccion, user: pr.user });
    if (g2.texto) { g = g2; val = revisar(g.texto); segunda = true; }
  }
  return { id: c.id, v, angulo: pr.angulo, cierre: pr.cierre, segunda, texto: g.texto, ms: g.ms, tokensPrompt: g.tokens, largoPrompt: pr.system.length,
    criticos: val.criticos.map(x => x.detalle), avisos: val.avisos.map(x => x.detalle) };
});
const pares = lista.map(c => { const o = { ...c }; for (const v of VERSIONES) o[v] = res.find(r => r.id === c.id && r.v === v); return o; });
writeFileSync(salida, JSON.stringify({ modelo: MODELO, generado: new Date().toISOString(), pares }, null, 1));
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
