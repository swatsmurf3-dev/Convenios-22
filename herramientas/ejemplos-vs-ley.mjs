#!/usr/bin/env node
/**
 * ejemplos-vs-ley.mjs — ¿los ejemplos enseñan lo que las órdenes prohíben?
 *
 * POR QUÉ EXISTE
 * --------------
 * El 8-sep salieron cinco mensajes seguidos con tres defectos, y los tres
 * eran la misma avería: una orden del prompt prohibía algo y los ejemplos
 * few-shot de esa misma situación lo enseñaban.
 *
 *   · «Nada de plazos vagos … esta semana, como le acomode»  ← la orden
 *     …y 9 ejemplos cerraban ofreciendo otro día.
 *   · «NADA DE LÉXICO DE CALLE … con lo que traiga, sale»    ← la orden
 *     …y 12 ejemplos lo escribían.
 *
 * El archivo ya tenía escrita la regla que explica el resultado:
 *
 *   «Entre lo que se le dice y lo que se le enseña, el modelo copia lo
 *    que se le enseña.»
 *
 * Cada arreglo se hacía añadiendo OTRA orden encima de las ~4.000
 * palabras, sin tocar nunca los ejemplos. Así el prompt acumula
 * contradicciones, y una contradicción el modelo la resuelve
 * improvisando — que es exactamente lo que es una frase deforme.
 *
 * QUÉ COMPRUEBA
 * -------------
 * 1. Léxico de calle: lo que la [VOZ] prohíbe POR SU NOMBRE no puede
 *    aparecer en ningún ejemplo.
 * 2. Plazos vagos: ningún ejemplo puede cerrar mandando el asunto a
 *    otro día. La visita es HOY.
 * 3. Persona: ningún ejemplo puede presentar al gestor en tercera
 *    persona ni hablar de «las cuentas» en plural.
 *
 * Las dos primeras listas se LEEN DEL PROPIO PROMPT, no se copian aquí:
 * si alguien edita la prohibición, el validador la sigue. Si el ancla
 * desaparece, el validador falla en vez de pasar callado — un validador
 * que no encuentra qué comprobar y dice OK es peor que no tenerlo.
 */

import fs from 'fs';
import path from 'path';

const RAIZ = process.argv[2] || '.';
const ARCHIVO = path.join(RAIZ, 'www', 'ia-nucleo.js');

if (!fs.existsSync(ARCHIVO)) {
  console.error('✗ no encuentro ' + ARCHIVO);
  process.exit(1);
}
const src = fs.readFileSync(ARCHIVO, 'utf8');
const lineas = src.split('\n');

let fallos = 0;
const mal = (linea, clase, detalle) => {
  fallos++;
  console.log(`  ✗ L${linea}  [${clase}]  ${detalle}`);
};

// ── 1 · leer las prohibiciones DEL PROMPT ────────────────────────────

function anclar(rx, nombre) {
  const m = src.match(rx);
  if (!m) {
    console.error(`✗ ANCLA PERDIDA: no encuentro la orden de «${nombre}» en ia-nucleo.js.`);
    console.error('  Alguien la reescribió o la borró. Este validador no puede comprobar');
    console.error('  nada hasta que se actualice el ancla — no pasa por omisión.');
    process.exit(2);
  }
  return m[1];
}

// v381 · EL ANCLA SE MUDÓ AL GUARDRAIL.
// La orden vivía como viñeta del bloque [VOZ] del prompt y ahora es la
// lista LEXICO_CALLE de ia-guardrail.js: una lista de palabras la aplica
// mejor un comprobador que una instrucción entre otras cincuenta. El
// validador sigue haciendo LO MISMO —que ningún ejemplo del few-shot use
// ese léxico—, solo que lee la lista de donde ahora vive.
const srcGuardrail = fs.readFileSync(ARCHIVO.replace('ia-nucleo.js','ia-guardrail.js'), 'utf8');
const mLexico = srcGuardrail.match(/const LEXICO_CALLE = \[([\s\S]*?)\];/);
if (!mLexico) {
  console.error('✗ ANCLA PERDIDA: no encuentro LEXICO_CALLE en ia-guardrail.js.');
  console.error('  Este validador no puede comprobar nada — no pasa por omisión.');
  process.exit(2);
}
const crudoLexico = [...mLexico[1].matchAll(/'([^']+)'|"([^"]+)"/g)]
  .map(m => m[1] || m[2]).join(', ');

// «Nada de plazos vagos EN TODO EL MENSAJE, no solo en el cierre: a, b, c.»
const crudoPlazos = anclar(
  /Nada de plazos vagos EN TODO EL MENSAJE[^:]*:\s*([^.]+)\./,
  'plazos vagos'
);

const trocear = s => s.split(',').map(x => x.trim()).filter(Boolean);

// «va» y «sale» sueltas son verbos corrientes en español («su atraso va
// en $912»), así que se buscan sólo en la forma en que son léxico de
// calle: como núcleo de la pregunta o del ofrecimiento.
const AFINADO = {
  'va':    /\bva,|\bva\.|¿va\?/i,
  'sale':  /¿[^?]{0,25}le sale\b|\bsi\s+(?:hoy\s+)?(?:no\s+)?le sale\b|¿sale\?/i,
  'ahí nos vemos': /ahí nos vemos/i
};

const lexico = trocear(crudoLexico).map(t => ({
  termino: t,
  rx: AFINADO[t] || new RegExp(t.replace(/\s+/g, '\\s+(?:usted\\s+)?'), 'i')
}));

// «esta semana» es plazo vago cuando enmarca la ACCIÓN («nos vemos esta
// semana») y es el nombre de la cuota cuando enmarca el PAGO («su pago de
// esta semana», «¿ya pagó esta semana?»). El crédito se cobra por semanas:
// prohibir el segundo sentido dejaría a los ejemplos sin poder nombrar la
// parcialidad, que es de lo que trata el mensaje entero.
const SENTIDO_CUOTA = /(pago|cuota|parcialidad|abono)\s+de\s+esta\s+semana|pag[óo]\s+esta\s+semana|pag[óa]r?\s+lo\s+de\s+esta\s+semana/i;

const plazos = trocear(crudoPlazos)
  .filter(t => t.length > 3)                 // «hoy» no, es lo que se quiere
  .map(t => ({
    termino: t,
    rx: new RegExp(t.replace(/\s+/g, '\\s+'), 'i'),
    salvo: /esta semana/i.test(t) ? SENTIDO_CUOTA : null
  }));

// Formas de mandar el asunto a otro día que la orden no nombra pero son
// lo mismo. Éstas sí van a mano: son construcciones, no palabras.
const OTRO_DIA = [
  { termino: 'otro día',           rx: /otro d[íi]a/i },
  { termino: '¿cuándo le viene?',  rx: /cu[áa]ndo le viene/i },
  { termino: 'qué día sí',         rx: /qu[ée] d[íi]a s[íi]/i },
  { termino: 'cuando le acomode',  rx: /cuando le acomode/i },
  { termino: 'lo acomodamos',      rx: /lo acomodamos(?! el)/i },
  { termino: 'qué día … vernos',   rx: /qu[ée] d[íi]a .{0,25}(vernos|podemos)/i }
];

// ── LA LISTA QUE ESTE VALIDADOR NO MIRABA (v370) ─────────────────────
// FORMULAS_QUEMADAS_PROHIBIDAS_IA llegó después de que se escribiera este
// archivo, y trae TRECE prohibiciones en un solo renglón. Nunca se leyó
// desde aquí, así que el validador daba ✓ mientras dieciséis ejemplos
// enseñaban lo que esa línea prohíbe. Los cuatro mensajes calcados del
// 9-sep salieron de ahí.
//
// La prosa de esa línea no se puede trocear como las otras dos —no es una
// lista de términos separados por comas, son cláusulas—, así que cada regla
// va escrita a mano PERO ANCLADA a su cláusula: si alguien reescribe la ley,
// el ancla se pierde y el validador se cae en vez de pasar callado.
//
// Sólo se aplica a los pools que de verdad reciben esa línea: el documento
// formal y el recado a una referencia salen por otros caminos y no la
// llevan (comprobado generando los tres). Vigilarlos aquí sería inventar
// fallos que el modelo nunca ve.
const leyQuemadas = anclar(
  /export const FORMULAS_QUEMADAS_PROHIBIDAS_IA = `([\s\S]*?)`/,
  'fórmulas prohibidas por gastadas'
);

const POOLS_SIN_LEY_QUEMADAS = /^(EJEMPLOS_RECADO_IA|EJEMPLOS_NOTIF)/;

// ── EL VETO PUEDE VIVIR EN DOS SITIOS (v385) ─────────────────────────
// Hasta v383 toda fórmula quemada se prohibía DENTRO del prompt, citada
// letra por letra. Ese es el peor sitio posible: escribir una cadena para
// vetarla la mete en el contexto del modelo, y la presencia pesa más que
// la negación. Las que eran cadenas exactas bajaron a MULETILLAS_QUEMADAS
// en ia-guardrail.js, donde se miden sobre el texto YA devuelto.
//
// El ancla resuelve ahora contra las dos leyes. Lo que sigue vigilando es
// lo mismo: que ninguna cláusula se quede sin veto en NINGUNA de las dos,
// y que ningún ejemplo enseñe lo que alguna prohíbe.
const _mGr = srcGuardrail.match(/const MULETILLAS_QUEMADAS = \[([\s\S]*?)\n\];/);
if (!_mGr) {
  console.error('✗ no se encontró MULETILLAS_QUEMADAS en ia-guardrail.js');
  process.exit(2);
}
const leyGuardrail = _mGr[1];

const QUEMADAS = [
  { clausula: 'dígame si le es posible',
    termino: 'la familia «tendría manera de»',
    rx: /tendr[íi]a\s+manera\s+de|d[íi]game\s+si\s+le\s+es\s+posible|destinar\s+un\s+abono|dentro\s+de\s+sus\s+posibilidades/i },
  { clausula: 'darle de antemano la salida',
    termino: 'le da de antemano la salida de que avise si no puede',
    rx: /si\s+hoy\s+no\s+(?:le\s+queda|puede|se\s+puede)|d[íi]game(?:lo)?\s+(?:tambi[ée]n|igual)|no\s+(?:la|lo)\s+compromete\s+a\s+nada/i },
  { clausula: 'la juntura «al hacer X gana Y»',
    termino: 'la juntura «al hacer X gana Y»',
    rx: /\bal\s+(?:abonar|pagar|cubrir|ponerse)\b[^.]{0,45}\b(?:le\s+)?(?:evita|sostiene|cuida|mantiene|conserva|baja)\b/i },
  { clausula: 'el historial crediticio, el buró',
    termino: 'el historial crediticio o el buró como razón',
    rx: /historial\s+crediticio|bur[óo]\s+de\s+cr[ée]dito/i },
  { clausula: 'contar el atraso en semanas',
    termino: 'cuenta el atraso en semanas',
    rx: /\b\d+\s+semanas?\s+(?:de\s+)?(?:atraso|atrasad)/i },
];

for (const q of QUEMADAS) {
  if (!leyQuemadas.includes(q.clausula) && !leyGuardrail.includes(q.clausula)) {
    console.error(`✗ ANCLA PERDIDA: la cláusula «${q.clausula}» ya no está en`);
    console.error('  FORMULAS_QUEMADAS_PROHIBIDAS_IA (www/ia-nucleo.js) ni en');
    console.error('  MULETILLAS_QUEMADAS (www/ia-guardrail.js). O se levantó la');
    console.error('  prohibición —y hay que quitar la regla de aquí— o se reescribió');
    console.error('  y hay que reanclarla a la ley donde haya quedado.');
    process.exit(2);
  }
}

const TERCERA_PERSONA = [
  { termino: 'gestor en 3ª persona', rx: /(?:cuentas?|cr[ée]dito) que (?:le )?(?:lleva|administra|maneja) [A-ZÁÉÍÓÚ]/ },
  { termino: '"las cuentas" (es UNA)', rx: /\blas cuentas\b/i }
];

// ── 2 · recorrer los ejemplos ────────────────────────────────────────

let obj = null, pool = null, total = 0;
const porPool = {};

lineas.forEach((l, i) => {
  const decl = l.match(/^export const (EJEMPLOS_[A-Z_0-9]+_IA)\s*=\s*[{[]/);
  if (decl) { obj = decl[1]; pool = decl[1]; return; }
  const clave = l.match(/^\s{2}([a-zA-Z]+):\s*\[/);
  if (clave && obj) { pool = clave[1]; return; }

  const ej = l.match(/^\s*`"(.+)"`,?\s*$/);
  if (!ej || !pool) return;

  const texto = ej[1];
  const n = i + 1;
  total++;
  porPool[pool] = (porPool[pool] || 0) + 1;

  for (const { termino, rx } of lexico)
    if (rx.test(texto)) mal(n, pool, `léxico de calle que la [VOZ] prohíbe: «${termino}»`);

  for (const { termino, rx, salvo } of plazos) {
    if (!rx.test(texto)) continue;
    // Si TODA aparición es en el sentido de la cuota semanal, no es plazo.
    if (salvo && salvo.test(texto) && !texto.replace(salvo, '').match(rx)) continue;
    mal(n, pool, `plazo vago que la orden de cierre prohíbe: «${termino}»`);
  }

  for (const { termino, rx } of OTRO_DIA)
    if (rx.test(texto)) mal(n, pool, `manda el asunto a otro día: «${termino}» — la visita es HOY`);

  for (const { termino, rx } of TERCERA_PERSONA)
    if (rx.test(texto)) mal(n, pool, `${termino}`);

  if (!POOLS_SIN_LEY_QUEMADAS.test(obj || ''))
    for (const { termino, rx } of QUEMADAS)
      if (rx.test(texto)) mal(n, pool, `fórmula quemada que la [LEY] prohíbe: ${termino}`);
});

// ── 3 · el informe ───────────────────────────────────────────────────

console.log(`ejemplos-vs-ley · ${total} ejemplos en ${Object.keys(porPool).length} pools`);
console.log(`  léxico vigilado: ${lexico.map(x => x.termino).join(', ')}`);
console.log(`  plazos vigilados: ${plazos.map(x => x.termino).join(', ')}`);
console.log(`  fórmulas quemadas vigiladas: ${QUEMADAS.length} cláusulas, leídas de la propia ley`);
console.log('');

if (!total) {
  console.error('✗ no reconocí ni un solo ejemplo — cambió el formato del pool.');
  process.exit(2);
}

if (fallos) {
  console.log('');
  console.log(`✗ ${fallos} ejemplo(s) enseñan lo que el prompt prohíbe.`);
  console.log('  Corregir el EJEMPLO, no añadir otra orden: el modelo copia lo que se');
  console.log('  le enseña, y una orden más sobre una contradicción sólo la agrava.');
  process.exit(1);
}

console.log('✓ ningún ejemplo contradice las órdenes del prompt');
