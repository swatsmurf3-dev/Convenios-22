#!/usr/bin/env node
// ---------------------------------------------------------------------
// prosa-servida.mjs - la frase dictada SIN comillas.
//
// POR QUE EXISTE. frases-dictadas.mjs solo mira lo que va entre
// comillas. El mensaje del 1-sep no traia ninguna, y aun asi dos de sus
// tres frases salieron copiadas del prompt casi palabra por palabra:
//
//   pool : 'Haz ver que el interes se calcula sobre lo que queda
//           debiendo, de modo que reducir el saldo reduce tambien lo
//           que se le sigue cargando.'
//   sale : 'el interes se calcula directamente sobre lo que debe, de
//           modo que al reducir el saldo disminuye tambien lo que se
//           le sigue cargando.'
//
// El mecanismo: la entrada es <verbo de instruccion> + que + <oracion
// TERMINADA y lista para el cliente>. Quitar el verbo deja prosa
// servida. El modelo no tiene que redactar nada, solo recortar.
//
// QUE MIDE. Por cada entrada de los pools persuasivos, la longitud de
// la oracion que queda al quitarle la cabeza de instruccion. Cuanto mas
// larga, mas literal sale en el mensaje.
// ---------------------------------------------------------------------
import * as N from '../www/ia-nucleo.js';

const CABEZA = new RegExp(
  '^(?:' + [
    'haz(?:le)? ver (?:de )?que', 'explica(?:le)?(?: que)?', 'se[nñ]ala(?:le)?(?: que)?',
    'd[ií]le que', 'dilo', 'sit[uú]a(?:lo)?(?::| que)?', 'ofr[eé]cele',
    'plantea(?:lo|le)?(?: que| como)?', 'recu[eé]rdale(?: que| lo)?',
    'menciona(?:le)?(?:,| que)?', 'pon(?:le)? (?:en valor|enfrente)(?: que)?',
    'aterriza', 'b[aá]jale', 'apunta(?: que)?', 'reconoce(?: que)?',
    'usa', 'apela a', 'hazlo ver(?: que)?', 'deja(?:le)? (?:claro|ver)(?: que)?',
    'advierte(?: sin dramatizar)?(?: que)?', 'nombra', 'ancla',
  ].join('|') + ')\\b[:,]?\\s*', 'i');

// Corta en el primer aviso de manejo: lo que va despues es instruccion
// para el modelo, no prosa para el cliente.
const CORTE = /\s*(?:PROHIBIDO|Dilo EN GENERAL|No digas|Nada de|Expr[eé]salo|Si te descubres|Sin |nunca )/;

function servida(txt) {
  let t = String(txt).trim();
  if (!CABEZA.test(t)) return null;          // ya describe, no dicta
  t = t.replace(CABEZA, '').split(CORTE)[0].trim();
  t = t.replace(/^que\s+/i, '').replace(/[.,;:]$/, '');
  return t;
}

const POOLS = [
  ['BENEFICIOS_IA', N.BENEFICIOS_IA],
  ['PERSUASION_IA', N.PERSUASION_IA],
];

let total = 0, servidas = 0;
const filas = [];

for (const [nombre, pool] of POOLS) {
  if (!Array.isArray(pool)) { console.log('  (no exportado: ' + nombre + ')'); continue; }
  for (const grupo of pool) {
    const movs = grupo.mov || (grupo.txt ? [grupo.txt] : []);
    for (let i = 0; i < movs.length; i++) {
      total++;
      const s = servida(movs[i]);
      if (!s) continue;
      const palabras = s.split(/\s+/).filter(Boolean).length;
      if (palabras >= 9) {
        servidas++;
        filas.push({ pool: nombre, v: grupo.v, i, palabras, s });
      }
    }
  }
}

filas.sort((a, b) => b.palabras - a.palabras);

console.log('\n== PROSA SERVIDA: instruccion que ya trae la frase del cliente ==\n');
for (const f of filas.slice(0, 18)) {
  console.log(`  ${String(f.palabras).padStart(2)} pal  ${f.pool}/${f.v}[${f.i}]`);
  console.log(`          "${f.s}"`);
}

console.log(`\n  ${servidas} de ${total} entradas (${Math.round(servidas / total * 100)}%) `
  + `dejan una oracion de 9+ palabras lista para pegar.`);
console.log('\n  Ninguna la ve frases-dictadas.mjs: no llevan comillas.\n');
