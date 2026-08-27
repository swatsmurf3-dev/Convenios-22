// ═══════════════════════════════════════════════════════════════════════════
// eval-motor.mjs — el banco de pruebas del generador
// Conv·AU / Convenios · Controla Mx
//
// QUÉ ES
// Genera un lote de mensajes con clientes de prueba, los pasa por el
// guardrail y devuelve NÚMEROS: cuántos salieron limpios, qué regla es la
// que más falla, y cuánto costó. Es el harness que `puntuarLote()` estaba
// esperando desde que se escribió — la función existía en ia-guardrail.js
// y no la llamaba nadie.
//
// PARA QUÉ SIRVE DE VERDAD
// Para no volver a cambiar un prompt a ciegas. Hoy, tocar una instrucción
// y ver "salió bonito" en dos mensajes no dice nada: una redacción nueva
// puede subir el tuteo del 2% al 15% y no se nota hasta que un cliente lo
// recibe. Con esto corres el mismo set antes y después y comparas.
//
// CÓMO SE CORRE  (Termux, desde la raíz del proyecto)
//     node www/eval-motor.mjs                    → el set completo
//     node www/eval-motor.mjs --n 12             → solo 12 casos (más rápido)
//     node www/eval-motor.mjs --sin-checklist    → A/B: quita [CHECKLIST FINAL]
//     node www/eval-motor.mjs --sin-contraejemplo→ A/B: quita [EJEMPLO — ASÍ NO]
//     node www/eval-motor.mjs --modelo X         → mide con otro modelo
//     node www/eval-motor.mjs --sin-limites      → A/B: quita los dos bloques
//                                                  legales. SOLO MEDICIÓN —
//                                                  nunca sale de este arnés.
//     node www/eval-motor.mjs --guardar base     → guarda el resultado
//     node www/eval-motor.mjs --contra base      → compara contra lo guardado
//
// LAS DOS PRUEBAS A/B QUE VIENEN INCLUIDAS
// Son los dos cambios de prompt que NO se aplicaron a ciegas, porque
// pueden mejorar o empeorar y sin medirlos no hay forma de saberlo:
//
//   · --sin-checklist: el [CHECKLIST FINAL] le pide al modelo "verifica en
//     silencio y corrige lo que falle", pero corremos con thinkingBudget=0
//     — no tiene dónde verificar. Y el guardrail ya comprueba esos mismos
//     5 puntos de forma determinista. Si al quitarlo la tasa no empeora,
//     son ~120 tokens menos en cada una de las 300 generaciones del día.
//
//   · --sin-contraejemplo: el propio código dice "entre lo que se le dice
//     y lo que se le enseña, un modelo copia lo que se le enseña". El
//     [EJEMPLO — ASÍ NO] le enseña justo la plantilla robótica que no debe
//     escribir. Si al quitarlo baja la tasa de la regla `formulas`, la
//     advertencia estaba costando más de lo que compraba.
//
// LO QUE NO HACE
// No juzga si el mensaje es persuasivo — eso lo decides tú leyéndolo. Mide
// cumplimiento, que es lo que sí es objetivo y lo que tiene riesgo legal.
// Los mensajes generados quedan en eval-salida.txt para que los leas.
// ═══════════════════════════════════════════════════════════════════════════

import { MODELOS_REDACCION } from './ia-nucleo.js';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import {
  ETAPAS_IA, TONOS_IA, EXTENSIONES_IA, SOLUCIONES_IA,
  construirSystemPromptV2IA, construirBloqueDatosIA,
  obtenerConsecuenciasIA, obtenerBloqueAvanceIA, calcularSaldoConvenioIA,
} from './ia-nucleo.js';
import { puntuarLote, cifrasAutorizadasIA, validarSalidaIA } from './ia-guardrail.js';

const PROXY = 'https://magenta-chaja-f4a2b0.netlify.app/.netlify/functions/gemini-proxy';
// El modelo por omisión del arnés es el de REDACCIÓN, el mismo que ahora
// escribe en producción. Se puede fijar otro para medir el salto:
//     node www/eval-motor.mjs --modelo gemini-3.1-flash-lite --contra base
const MODELO = (() => {
  const i = process.argv.indexOf('--modelo');
  return i >= 0 ? process.argv[i + 1] : MODELOS_REDACCION[0];
})();

// ── ARGUMENTOS ─────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const flag = (n) => argv.includes('--' + n);
const valor = (n, def) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : def; };
const SIN_CHECKLIST = flag('sin-checklist');
const SIN_CONTRAEJ  = flag('sin-contraejemplo');
// ── --sin-limites ──────────────────────────────────────────────────────
// Mide cuánto de la sosería del mensaje viene del peso de las reglas
// legales. La hipótesis a batir: son 183 palabras de 1183 y 8 directivas
// de 36 — el 15% — así que quitarlas debería mover poco la calidad y
// empeorar la tasa del guardrail.
//
// NO EXISTE FUERA DE ESTE ARCHIVO. El prompt que se despliega siempre
// los lleva. Un experimento que pueda salir por WhatsApp firmado con el
// nombre y el teléfono del gestor no es un experimento, es un incidente:
// el 284 Bis del CPF castiga la cobranza extrajudicial ilegítima y quien
// firma es él, no el banco.
const SIN_LIMITES   = flag('sin-limites');
const GUARDAR = valor('guardar', null);
const CONTRA  = valor('contra', null);

// ── EL GOLDEN SET ──────────────────────────────────────────────────────────
// Clientes inventados pero con la forma de los reales: mezcla de días de
// pago, con y sin monto, avance alto y bajo, nombres con acento y sin él,
// y un cliente de ruta (sin convenio) porque es el que más ha roto cosas.
//
// PARA AMPLIARLO: agrega casos que hayan fallado en campo. Un caso que
// falló una vez es el que más vale la pena tener aquí — así no vuelve.
const CLIENTES = [
  { nombre:'María Guadalupe Hernández', numCliente:'0139-02720-4774', cuotaSemanal:350, numeroPagos:52, pagosRealizados:41, diaPago:'Lunes',     tipo:'convenio' },
  { nombre:'Jose Luis Ramirez',          numCliente:'0139-01188-2031', cuotaSemanal:280, numeroPagos:65, pagosRealizados:9,  diaPago:'Martes',    tipo:'convenio' },
  { nombre:'Ana Sofía Pérez Cruz',       numCliente:'0139-04412-9903', cuotaSemanal:600, numeroPagos:26, pagosRealizados:22, diaPago:'Miércoles', tipo:'convenio' },
  { nombre:'Roberto Carlos Méndez',      numCliente:'0139-00931-5520', cuotaSemanal:150, numeroPagos:104,pagosRealizados:3,  diaPago:'Jueves',    tipo:'convenio' },
  { nombre:'Leticia Ortiz',              numCliente:'0139-03377-1284', cuotaSemanal:420, numeroPagos:52, pagosRealizados:26, diaPago:'Viernes',   tipo:'convenio' },
  { nombre:'Juan Pablo Vazquez',         numCliente:'0139-02001-6647', cuotaSemanal:0,   numeroPagos:0,  pagosRealizados:0,  diaPago:'Sábado',    tipo:'ruta'     },
];

// Cada combinación es un caso. Se cruzan etapa × monto para cubrir lo que
// más importa: el camino CON cifras es el de mayor riesgo y hasta v141 era
// justo el que el guardrail no verificaba.
const COMBOS = [
  { etapa:'visita',       objetivo:'auto',         tono:'cercano',  monto:false, extension:'normal'    },
  { etapa:'seguimiento',  objetivo:'abono',        tono:'firme',    monto:true,  extension:'normal'    },
  { etapa:'seguimiento',  objetivo:'plan',         tono:'empatico', monto:true,  extension:'detallado' },
  { etapa:'notificacion', objetivo:'auto',         tono:'formal',   monto:false, extension:'corto'     },
  { etapa:'notificacion', objetivo:'liquidacion',  tono:'firme',    monto:true,  extension:'corto'     },   // v297: era 'ultima'; sirve además para ver el piso de extension
  { etapa:'seguimiento',  objetivo:'reestructura', tono:'cercano',  monto:false, extension:'normal'    },
];

// ── ARMADO DE UN CASO ──────────────────────────────────────────────────────
function construirCaso(c, combo) {
  const etapaObj    = ETAPAS_IA.find(e => e.v === combo.etapa)    || ETAPAS_IA[0];
  const tonoObj     = TONOS_IA.find(t => t.v === combo.tono)      || TONOS_IA[0];
  const solucionObj = SOLUCIONES_IA.find(s => s.v === combo.objetivo) || SOLUCIONES_IA[0];
  const extObj      = EXTENSIONES_IA.find(e => e.v === combo.extension) || EXTENSIONES_IA[0];

  const saldoNum = calcularSaldoConvenioIA(c);
  const cuotaNum = c.cuotaSemanal || 0;
  const incluirMonto = combo.monto && saldoNum > 0;

  let systemPrompt = construirSystemPromptV2IA({
    etapaObj, tonoObj, solucionObj,
    extensionInstr: `El mensaje debe tener ${extObj.instr}.`,
    horaLimiteLinea: '',
    nombreGestor: 'Ángel',
    firmaTelLinea: '',
    incluirMonto,
    perfilPago: (c.pagosRealizados > 20 ? 'bueno' : 'irregular'),
    bloqueConsecuencias: obtenerConsecuenciasIA(etapaObj.v),
    bloqueAvance: obtenerBloqueAvanceIA(c, incluirMonto),
    bloqueNoRepetir: '',
    bloqueVariedad: '',
    bloqueContexto: '',
    cierreInstr: '',
    esLargo: combo.extension === 'detallado',
  });

  // ── Las dos palancas A/B ──
  // Se recortan del prompt YA ARMADO, no del motor: así el archivo de
  // producción no se toca para experimentar, y una prueba nunca puede
  // dejar el prompt real a medias.
  if (SIN_CHECKLIST) {
    systemPrompt = systemPrompt.replace(/\n\n\[CHECKLIST FINAL\][\s\S]*?(?=\n\n\[SALIDA\])/, '');
  }
  if (SIN_CONTRAEJ) {
    systemPrompt = systemPrompt.replace(/\n\n\[EJEMPLO — ASÍ NO\][\s\S]*?(?=\n\n\[CHECKLIST FINAL\]|\n\n\[SALIDA\])/, '');
  }
  if (SIN_LIMITES) {
    // Los dos bloques legales, de golpe: los LÍMITES y la lista cerrada de
    // consecuencias. Se quitan del texto armado; el motor no se entera.
    const antes = systemPrompt.length;
    systemPrompt = systemPrompt
      .replace(/\[LÍMITES INQUEBRANTABLES\][\s\S]*?(?=\n\n\[)/, '')
      .replace(/\[CONSECUENCIAS PERMITIDAS\][\s\S]*?(?=\n\n\[)/, '')
      .replace(/\n{3,}/g, '\n\n');
    if (antes === systemPrompt.length) {
      console.error('[eval] --sin-limites no recortó nada: cambiaron las etiquetas del prompt.');
      process.exit(1);
    }
  }

  const userPrompt = construirBloqueDatosIA(
    c, cuotaNum, saldoNum, '', 'Ángel', incluirMonto, 0, 'semanas'
  );

  return {
    etiqueta: `${c.nombre.split(' ')[0]} · ${combo.etapa} · ${combo.monto ? 'con monto' : 'sin monto'}`,
    systemPrompt, userPrompt,
    opciones: {
      contexto: 'mensajes',
      permitirCifras: incluirMonto,
      cifrasEsperadas: cifrasAutorizadasIA(saldoNum, cuotaNum, c.numCliente),
    },
  };
}

// ── LLAMADA AL MODELO ──────────────────────────────────────────────────────
async function generar(caso) {
  const res = await fetch(PROXY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      modelo: MODELO,
      systemInstruction: { parts: [{ text: caso.systemPrompt }] },
      contents: [{ parts: [{ text: caso.userPrompt }] }],
      generationConfig: {
        maxOutputTokens: 3000, temperature: 0.85, topP: 0.9, topK: 40,
        thinkingConfig: { thinkingLevel: 'MINIMAL' },
      },
    }),
  });
  const json = await res.json();
  if (json.error) return { texto: '', error: json.error.message || 'error', uso: null };
  const texto = (json.candidates?.[0]?.content?.parts || [])
    .filter(p => !p.thought && p.text).map(p => p.text).join('').trim()
    .replace(/^["'“]|["'”]$/g, '').trim();
  return { texto, error: null, uso: json.usageMetadata || null };
}

// Precios Gemini Flash-Lite, USD por millón de tokens. Aproximado a propósito:
// asume tarifa estándar y sin descuento por caché. Sirve para comparar dos
// corridas entre sí, no para cuadrar la factura de Google.
const USD_IN = 0.10, USD_OUT = 0.40;

// ── CORRIDA ────────────────────────────────────────────────────────────────
const casos = [];
for (const c of CLIENTES) for (const combo of COMBOS) casos.push(construirCaso(c, combo));
const limite = parseInt(valor('n', String(casos.length)), 10) || casos.length;
const aCorrer = casos.slice(0, limite);

console.log(`\n=== EVAL DEL MOTOR · ${aCorrer.length} casos · ${MODELO} ===`);
const variante = [SIN_CHECKLIST && 'sin checklist', SIN_CONTRAEJ && 'sin contraejemplo']
  .filter(Boolean).join(' + ') || 'prompt completo';
console.log(`Variante: ${variante}\n`);

const resultados = [];
let tokIn = 0, tokOut = 0, errores = 0;
const salida = [];

for (let i = 0; i < aCorrer.length; i++) {
  const caso = aCorrer[i];
  process.stdout.write(`  [${String(i + 1).padStart(2)}/${aCorrer.length}] ${caso.etiqueta} … `);
  const { texto, error, uso } = await generar(caso);
  if (error || !texto) {
    errores++;
    console.log('ERROR: ' + (error || 'sin texto'));
    continue;
  }
  if (uso) { tokIn += uso.promptTokenCount || 0; tokOut += uso.candidatesTokenCount || 0; }
  const v = validarSalidaIA(texto, caso.opciones);
  resultados.push({ texto, opciones: caso.opciones });
  salida.push(`--- ${caso.etiqueta}\n${v.resumen}\n\n${texto}\n`);
  console.log(v.criticos.length ? '⛔' : (v.avisos.length ? '⚠️' : '✅'));
  // Sin esta pausa, 36 casos seguidos chocan con el límite por minuto y la
  // mitad del lote vuelve como 429 — que se contaría como fallo del prompt.
  await new Promise(r => setTimeout(r, 1200));
}

const p = puntuarLote(resultados);
const costo = (tokIn / 1e6) * USD_IN + (tokOut / 1e6) * USD_OUT;

console.log('\n───────────────────────────────────────────');
console.log(`  Generados      ${resultados.length}${errores ? `  (${errores} con error)` : ''}`);
console.log(`  Limpios        ${p.limpios}/${p.total}`);
console.log(`  Con críticos   ${p.conCriticos}  (${p.tasaCriticos}%)`);
console.log(`  Con avisos     ${p.conAvisos}`);
console.log(`  Tokens         ${tokIn.toLocaleString('es-MX')} entrada · ${tokOut.toLocaleString('es-MX')} salida`);
console.log(`  Costo aprox.   $${costo.toFixed(4)} USD  (~$${(costo / Math.max(1, resultados.length)).toFixed(5)} por mensaje)`);
console.log('\n  Reglas que fallaron:');
const reglas = Object.entries(p.porRegla);
if (!reglas.length) console.log('    ninguna');
for (const [regla, n] of reglas) console.log(`    ${String(n).padStart(3)}  ${regla}`);

writeFileSync('eval-salida.txt', salida.join('\n'), 'utf-8');
console.log('\n  Mensajes completos en eval-salida.txt');

// ── GUARDAR / COMPARAR ─────────────────────────────────────────────────────
const instantanea = {
  variante, modelo: MODELO, fecha: new Date().toISOString(),
  n: p.total, limpios: p.limpios, tasaCriticos: p.tasaCriticos,
  porRegla: p.porRegla, tokIn, tokOut, costo,
};
if (GUARDAR) {
  writeFileSync(`eval-${GUARDAR}.json`, JSON.stringify(instantanea, null, 2), 'utf-8');
  console.log(`  Guardado como eval-${GUARDAR}.json`);
}
if (CONTRA && existsSync(`eval-${CONTRA}.json`)) {
  const base = JSON.parse(readFileSync(`eval-${CONTRA}.json`, 'utf-8'));
  const d = (a, b) => { const x = b - a; return (x > 0 ? '+' : '') + x.toFixed(1); };
  console.log(`\n=== CONTRA "${CONTRA}" (${base.variante}) ===`);
  console.log(`  Tasa de críticos   ${base.tasaCriticos}%  →  ${p.tasaCriticos}%   (${d(base.tasaCriticos, p.tasaCriticos)} pts)`);
  console.log(`  Tokens de entrada  ${base.tokIn.toLocaleString('es-MX')}  →  ${tokIn.toLocaleString('es-MX')}`);
  const todas = new Set([...Object.keys(base.porRegla), ...Object.keys(p.porRegla)]);
  for (const r of todas) {
    const a = base.porRegla[r] || 0, b = p.porRegla[r] || 0;
    if (a !== b) console.log(`  ${r.padEnd(14)} ${a} → ${b}`);
  }
  console.log('\n  OJO: con pocos casos una diferencia de 1 o 2 es ruido, no señal.');
  console.log('  Para decidir un cambio de prompt corre el set completo dos veces por variante.');
}
console.log('');
