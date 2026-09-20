#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────
// identidad-varia.mjs — la identificación no se adjudica la cuenta,
//                       y no sale igual en los cuarenta mensajes del día
//
// POR QUÉ EXISTE. Este defecto ha vuelto CUATRO veces, y las cuatro con
// la misma forma: se corrige la instrucción y se dejan los ejemplos, o
// al revés. Entre lo que se le dice y lo que se le enseña, el modelo
// copia lo que se le enseña.
//
//   · 27-jul  los 5 ejemplos de Directos compartían esqueleto.
//   · 29-ago  «llevo su cuenta» estaba en 33 sitios.
//   ·  1-sep  los 46 ejemplos llevaban identificación completa.
//   ·  8-sep  siete mensajes reales, la MISMA frase en los siete, y
//             cinco diciéndole a la clienta que su cuenta la lleva él.
//
// Y en la v355 la [LEY] tenía escrito, textual, que la identificación
// NO podía variar («se dice como la dicen los ejemplos y ahí se acaba»)
// mientras el bloque de no-repetir, tres renglones más abajo, pedía lo
// contrario. Dos órdenes sobre el mismo renglón: gana la concreta.
//
// QUÉ COMPRUEBA, sobre prompts REALES de los tres motores:
//
//   A · CERO léxico de adjudicación. Angel no es dueño de la cuenta ni
//       la tiene a su cargo: cobra en la calle por Controla Mx, y el
//       cliente le debe a Banco Azteca. Decir lo otro es impreciso
//       delante de un cliente real.
//   B · La forma de identificarse ROTA. Se mide la probabilidad de
//       calca —sum(p²), la misma métrica de variedad-real—: no cuántas
//       formas hay, sino cuánto se lleva la que más sale.
//   C · Los ejemplos few-shot no traen la fórmula. Es donde se cuela
//       siempre, porque un ejemplo no parece una instrucción.
//
// LO QUE NO MIRA. La firma «Controla Mx | Gestor asignado» de la
// NOTIFICACIÓN formal. Ahí no es una presentación: es lo que convierte
// el texto en documento, el guardrail la corta por esa cadena exacta y
// las plantillas manuales de Angel la llevan. Se excluye a propósito.
// ─────────────────────────────────────────────────────────────────────
import * as A from '../netlify/functions/armar-prompt.mjs';
import * as N from '../www/ia-nucleo.js';
import * as D from '../www/ia-nucleo-dir.js';

const N_TIRADAS = 150;
const TOPE_CALCA = 0.30;   // ninguna forma puede llevarse más del 30%

// El movimiento prohibido: ponerse la cuenta encima. No es una lista de
// cadenas de estilo — cada una afirma algo que no es cierto.
const ADJUDICA = [
  [/\ba cargo de (su|ese|esa|esta|la) (cuenta|crédito)/i, 'a cargo de su cuenta'],
  [/\basignad[oa] a (su|esa|esta) cuenta/i,               'asignado a su cuenta'],
  [/\bel gestor asignado\b/i,                             'el gestor asignado'],
  [/\bgestor real asignado\b/i,                           'gestor real asignado'],
  [/\bencargad[oa] de (su|ese|esa) (cuenta|crédito)/i,    'encargado de su cuenta'],
  [/\bllev[oa] (su|esa) cuenta\b/i,                       'llevo/lleva su cuenta'],
  [/\bsu cuenta la llev[oa]\b/i,                          'su cuenta la llevo'],
  [/\b(tengo|tiene).{0,18}a mi cargo\b/i,                 'a mi cargo'],
  [/\badministra (su|esta) cuenta\b/i,                    'administra su cuenta'],
  [/\bgestor de su cuenta\b/i,                            'gestor de su cuenta'],
  [/\bsu cuenta (sigue |está |esta )?asignada\b/i,        'su cuenta asignada'],
];

// La firma del documento se descuenta antes de buscar: ver cabecera.
const sinFirma = t => t.split('Controla Mx | Gestor asignado').join('«firma»');

const CLIENTE = {
  nombre: 'ARACELI MARTINEZ SOLIS', numCliente: '01-01-07604-44859523',
  cuotaSemanal: 304, numeroPagos: 52, pagosRealizados: 9,
  fechaInicio: '2026-01-05', tipo: 'convenio', telefono: '8341600611',
  diaPago: 'Sábado', domicilio: 'C. 5 DE MAYO 214', zona: 'Centro',
};
const FIRMA = { nombreGestor: 'Angel Ubaldo', firmaTel: '8341600611' };

let fallos = 0, avisos = 0;
const pega = m => { console.log('✗ ' + m); fallos++; };

// ── A · el léxico, en prompts reales de los tres motores ─────────────
const encontrados = new Map();
let revisados = 0;
for (const situacion of ['cobranza', 'visita', 'seguimiento', 'notificacion', 'recordatorio', 'dialogo']) {   // v406: 'dialogo' entra a la vigilancia de identidad
  for (const extension of ['corto', 'normal', 'largo']) {
    for (let i = 0; i < 10; i++) {
      let p;
      try {
        p = A.armarCobranza({
          cliente: CLIENTE, memoria: {}, firma: FIRMA,
          opciones: { etapa: situacion, tono: 'media', extension,
                      variante: 'ficha', montoAtraso: '$912', semanasAtraso: 3 },
        }).systemPrompt;
      } catch { continue; }
      revisados++;
      for (const [rx, nombre] of ADJUDICA) {
        const m = sinFirma(p).match(rx);
        if (m) encontrados.set(nombre, (encontrados.get(nombre) || 0) + 1);
      }
    }
  }
}
console.log(`identidad-varia · ${revisados} prompts reales de cobranza`);
if (encontrados.size) {
  pega(`léxico de adjudicación en el prompt (${encontrados.size} fórmula(s)):`);
  for (const [k, v] of [...encontrados].sort((a, b) => b[1] - a[1]))
    console.log(`     ${String(v).padStart(4)} × «${k}»`);
} else {
  console.log('  ✓ A · cero léxico de adjudicación en el prompt de cobranza');
}

// ── A bis · los pools de los otros dos motores ───────────────────────
const textosSueltos = [
  ...(D.FEWSHOT_DIR_V2 || []).map(e => e.out || ''),
  D.CONTRAEJEMPLO_DIR_V2 || '',
];
const malDir = [];
for (const t of textosSueltos)
  for (const [rx, nombre] of ADJUDICA)
    if (rx.test(sinFirma(t))) malDir.push(`${nombre} — ${t.slice(0, 60)}…`);
if (malDir.length) {
  pega(`léxico de adjudicación en los ejemplos de Mensajes Directos (${malDir.length}):`);
  malDir.slice(0, 6).forEach(m => console.log('     ' + m));
} else {
  console.log('  ✓ A · cero en los ejemplos de Mensajes Directos');
}

// ── C · los ejemplos few-shot de cobranza ────────────────────────────
const ejs = Object.values(N.EJEMPLOS_FEWSHOT_IA || {}).flat()
  .concat(Object.values(N.EJEMPLOS_FEWSHOT_LARGOS_IA || {}).flat())
  .concat(N.EJEMPLOS_NOTIF_SIN_MONTO_IA || [])
  .filter(t => typeof t === 'string');
const malEj = [];
for (const t of ejs)
  for (const [rx, nombre] of ADJUDICA)
    if (rx.test(sinFirma(t))) malEj.push(`${nombre} — ${t.slice(0, 58)}…`);
if (malEj.length) {
  pega(`léxico de adjudicación en ${malEj.length} de ${ejs.length} ejemplos few-shot:`);
  malEj.slice(0, 6).forEach(m => console.log('     ' + m));
} else {
  console.log(`  ✓ C · cero en los ${ejs.length} ejemplos few-shot`);
}

// ── B · la forma de identificarse rota de verdad ─────────────────────
const formas = new Map();
for (let i = 0; i < N_TIRADAS; i++) {
  const p = A.armarCobranza({
    cliente: CLIENTE, memoria: {}, firma: FIRMA,
    opciones: { etapa: 'cobranza', tono: 'media', extension: 'normal',
                variante: 'ficha', montoAtraso: '$912', semanasAtraso: 3 },
  }).systemPrompt;
  const m = p.match(/preséntate ASÍ, que es la forma que le toca a este mensaje: ([^\n]+?)\./);
  if (m) formas.set(m[1], (formas.get(m[1]) || 0) + 1);
}
if (!formas.size) {
  pega('la forma de identificarse NO llega al prompt — el sorteo está desconectado');
} else {
  const tot = [...formas.values()].reduce((a, b) => a + b, 0);
  const calca = [...formas.values()].reduce((a, v) => a + (v / tot) ** 2, 0);
  const mayor = Math.max(...formas.values()) / tot;
  console.log(`  ${mayor > TOPE_CALCA ? '✗' : '✓'} B · ${formas.size} formas · la que más sale se lleva ${(100 * mayor).toFixed(0)}% · calca ${(100 * calca).toFixed(1)}%`);
  if (mayor > TOPE_CALCA)
    pega(`una forma se lleva el ${(100 * mayor).toFixed(0)}% (tope ${100 * TOPE_CALCA}%): el pool mide varias y se siente como una`);
  if (formas.size < 5) { console.log(`  ⚠ solo ${formas.size} formas alcanzables`); avisos++; }
}

console.log('');
if (fallos) {
  console.log(`✗ ${fallos} problema(s).`);
  console.log('');
  console.log('La identificación es el renglón que más se repite del día: sale en');
  console.log('los cuarenta mensajes. Si trae una fórmula fija, es lo primero que');
  console.log('delata la plantilla; y si esa fórmula además dice que la cuenta es');
  console.log('del gestor, dice algo que no es cierto delante de un cliente real.');
  process.exit(1);
}
console.log(`✓ sin léxico de adjudicación y con la forma rotando${avisos ? ` (${avisos} aviso)` : ''}.`);
