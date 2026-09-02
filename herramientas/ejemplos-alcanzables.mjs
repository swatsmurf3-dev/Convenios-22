#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────
// ejemplos-alcanzables.mjs — que el sorteo de ejemplos sortee de verdad.
//
// POR QUÉ EXISTE. `elegirEjemploPorLongitudIA` ha dejado de sortear TRES
// veces, cada una por un motivo distinto y cada una encontrada desde la
// calle porque los mensajes salían iguales:
//
//   1ª  contaba renglones donde había párrafos → nada caía en el rango
//       y todo se iba al respaldo
//   2ª  el respaldo hacía `sort(...)[0]`, que con empates devuelve
//       siempre el primero → cinco de seis ejemplos inalcanzables
//   3ª  el filtro exacto MANDABA aunque trajera un solo elemento → con
//       `visita` en corto salía siempre el mismo de nueve, y 33 de los
//       57 ejemplos escritos (58%) no se veían nunca
//
// Las tres son invisibles leyendo el código: la función parece sortear
// en los tres casos. Solo se ven contando qué sale al tirar mil veces.
// Por eso esto no es una revisión, es una MEDICIÓN.
//
// LO QUE COMPRUEBA. Para cada pool × extensión que la app puede pedir de
// verdad, tira N veces y cuenta cuántos ejemplos distintos salen:
//
//   · FALLA  si sortea entre menos de MIN_VARIEDAD_EJEMPLO_IA
//            (o menos que el pool entero, cuando el pool es más chico)
//   · AVISA  si hay ejemplos escritos que no salen nunca — eso no es un
//            fallo del sorteo sino texto que sobra o longitudes que no
//            cuadran, y se arregla escribiendo, no programando
// ─────────────────────────────────────────────────────────────────────
import {
  EXTENSIONES_IA, EJEMPLOS_NOTIF_SIN_MONTO_IA,
  MIN_VARIEDAD_EJEMPLO_IA, poolEjemplosIA, elegirEjemploPorLongitudIA,
} from '../www/ia-nucleo.js';
import {
  EJEMPLOS_FEWSHOT_NEGOCIACION_IA, EJEMPLOS_FEWSHOT_NEG_YAPAGO_IA,
} from '../www/ia-nucleo-neg.js';

const TIRADAS = 4000;
const INSTR = Object.fromEntries((EXTENSIONES_IA || []).map(e => [e.v, e.instr]));

// La notificación formal declara extensionMin:'largo': pida lo que pida
// el chip, siempre llega aquí como detallada. Se prueba como llega.
const CASOS = [
  ['visita · corto',            poolEjemplosIA('visita', false),       INSTR.corto],
  ['visita · normal',           poolEjemplosIA('visita', false),       INSTR.normal],
  ['visita · detallado',        poolEjemplosIA('visita', true),        INSTR.detallado],
  // v319. Pool aparte de 'visita', como el de notificacion sin cifra y por
  // el mismo motivo: existe PARA ensenar donde va el monto. Si no se mide
  // aqui, el dia que se quede corto nadie se entera.
  ['visita con cifra · corto',  poolEjemplosIA('visitaMonto', false),  INSTR.corto],
  // v328. Mismo motivo que la línea de arriba: existen PARA ensenar otra
  // forma de mensaje, y si el sorteo no alcanza el minimo de variedad el
  // cliente de al lado recibe la misma una vez de cada dos.
  ['previo · corto',            poolEjemplosIA('previo', false),       INSTR.corto],
  ['previo · normal',           poolEjemplosIA('previo', false),       INSTR.normal],
  ['previo · detallado',        poolEjemplosIA('previo', true),        INSTR.detallado],
  ['previo cifra · corto',      poolEjemplosIA('previoMonto', false),  INSTR.corto],
  ['previo cifra · normal',     poolEjemplosIA('previoMonto', false),  INSTR.normal],
  ['previo cifra · detallado',  poolEjemplosIA('previoMonto', true),   INSTR.detallado],
  ['previo ya-pagó · corto',    poolEjemplosIA('previoSeg', false),    INSTR.corto],
  ['previo ya-pagó · normal',   poolEjemplosIA('previoSeg', false),    INSTR.normal],
  ['previo ya-pagó · detallado',poolEjemplosIA('previoSeg', true),     INSTR.detallado],
  ['previo ya-pagó cifra · corto',   poolEjemplosIA('previoSegMonto', false), INSTR.corto],
  ['previo ya-pagó cifra · normal',  poolEjemplosIA('previoSegMonto', false), INSTR.normal],
  ['previo ya-pagó cifra · detallado',poolEjemplosIA('previoSegMonto', true), INSTR.detallado],
  ['seguimiento · corto',       poolEjemplosIA('seguimiento', false),  INSTR.corto],
  ['seguimiento · normal',      poolEjemplosIA('seguimiento', false),  INSTR.normal],
  ['seguimiento · detallado',   poolEjemplosIA('seguimiento', true),   INSTR.detallado],
  ['notificación (documento)',  poolEjemplosIA('notificacion', true),  INSTR.detallado],
  // Sin cifra va aparte a propósito: sus ejemplos existen para NO enseñar
  // un monto, así que no se unen con ningún otro grupo. Su techo es tres.
  ['notificación sin cifra',    EJEMPLOS_NOTIF_SIN_MONTO_IA,           INSTR.detallado],
  // Negociación: mismo sorteo, otro archivo. Sus ejemplos no llevan línea
  // en blanco, que fue justo lo que rompió la primera vez.
  ['negociación',               EJEMPLOS_FEWSHOT_NEGOCIACION_IA,       INSTR.normal],
  ['negociación · corto',       EJEMPLOS_FEWSHOT_NEGOCIACION_IA,       INSTR.corto],
  ['negociación · detallado',   EJEMPLOS_FEWSHOT_NEGOCIACION_IA,       INSTR.detallado],
  ['negociación "ya pagué"',    EJEMPLOS_FEWSHOT_NEG_YAPAGO_IA,        INSTR.normal],
];

let fallo = false;
const avisos = [];
console.log(`sorteo de ejemplos · ${TIRADAS} tiradas por caso · mínimo exigido: ${MIN_VARIEDAD_EJEMPLO_IA}\n`);

for (const [nombre, pool, instr] of CASOS) {
  if (!pool || !pool.length) { console.log(`  ✗ ${nombre}: pool vacío`); fallo = true; continue; }
  const salieron = new Set();
  for (let i = 0; i < TIRADAS; i++) salieron.add(elegirEjemploPorLongitudIA(pool, instr));
  const exigido = Math.min(MIN_VARIEDAD_EJEMPLO_IA, pool.length);
  const ok = salieron.size >= exigido;
  if (!ok) fallo = true;
  console.log(`  ${ok ? '✓' : '✗'} ${nombre.padEnd(26)} pool ${String(pool.length).padStart(2)} → sortea entre ${String(salieron.size).padStart(2)}${ok ? '' : `   (exigido ${exigido})`}`);
  const mudos = pool.length - salieron.size;
  if (mudos > 0) avisos.push([nombre, mudos, pool.length]);
}

if (avisos.length) {
  console.log('\n· ejemplos escritos que no salen nunca (no rompe nada, pero es texto muerto):');
  for (const [n, m, t] of avisos) console.log(`    ${n.padEnd(26)} ${m} de ${t}`);
  console.log('  Se corrige escribiendo variantes de la longitud que falta, no tocando el sorteo.');
}

console.log(fallo
  ? '\n✗ hay un sorteo que no sortea — los mensajes van a ciclar entre pocas formas'
  : '\n✓ todos los sorteos alcanzan el mínimo de variedad');
process.exit(fallo ? 1 : 0);
