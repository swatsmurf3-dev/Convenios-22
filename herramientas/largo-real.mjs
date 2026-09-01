#!/usr/bin/env node
// ---------------------------------------------------------------------
// largo-real.mjs - cuanto mide lo que se ENSEÑA contra lo que se EXIGE.
//
// El pool de 'visita' se acorto en v316 justo por esto. Pero el ejemplo
// no es la unica fuerza del prompt: el ENCARGO mete una palanca que
// "tiene que notarse en el mensaje entero", un beneficio que hay que
// "desarrollar", un esqueleto de N partes y una CADENCIA que exige un
// parrafo por parte con linea en blanco. Cada uno empuja hacia arriba.
// v321: la cadencia dejo de pedir un parrafo por parte. Las dos citas de
// abajo se actualizaron; si vuelven a cambiar en el nucleo, cambian aqui.
// ---------------------------------------------------------------------
import * as N from '../www/ia-nucleo.js';

const limpiar = t => String(t).replace(/^"|"$/g, '');
const pals = t => limpiar(t).split(/\s+/).filter(Boolean).length;
const parr = t => limpiar(t).split(/\n\s*\n/).filter(x => x.trim()).length;

console.log('\n== LO QUE ENSEÑAN LOS EJEMPLOS (pool visita, v316) ==\n');
const ej = N.EJEMPLOS_FEWSHOT_IA.visita;
for (const e of ej) console.log(`  ${String(pals(e)).padStart(3)} pal · ${parr(e)} párr`);
const medias = ej.map(pals);
console.log(`\n  media ${Math.round(medias.reduce((a,b)=>a+b,0)/medias.length)} palabras · `
  + `todos de ${[...new Set(ej.map(parr))].join('/')} párrafos`);

console.log('\n== LO QUE SALIO EL 1-SEP (captura de Angel) ==\n');
const real = `Su cuenta con Banco Azteca mantiene un saldo pendiente, Ana Karen Tovar Guzman. Buenos días.

Le escribe Angel Ubaldo, gestor de Controla Mx. La mayoría de la gente que lleva sus cuentas en esta zona se mantiene al corriente, y poner al día sus pagos le beneficia porque el interés se calcula directamente sobre lo que debe, de modo que al reducir el saldo disminuye también lo que se le sigue cargando.

¿A qué hora lo encuentro hoy en su domicilio?`;
console.log(`  ${pals(real)} pal · ${parr(real)} párr`);
console.log(`\n  ${(pals(real)/(medias.reduce((a,b)=>a+b,0)/medias.length)).toFixed(1)}x el ejemplo medio.`);
console.log(`  Referencia v321: el mensaje real de Angel mide 58 palabras en un parrafo.`);
console.log(`  (Antes se comparaba contra los de Romero, de 9 y 17. Ese ya no es el patron.)`);

console.log('\n== LO QUE EXIGE EL PROMPT, ADEMAS DEL EJEMPLO ==\n');
const exige = [
  ['ENCARGO / apertura',   'un movimiento de APERTURAS_ESTILO_IA'],
  ['ENCARGO / recorrido',  'N partes, seguidas dentro del MISMO parrafo (v321)'],
  // v318: palanca, beneficio, alternativa y DATO DE APOYO ya NO entran en
  // banda corta, que es la unica que usa el chat desde BANDA_MAX_CHAT_IA.
  // Se anotan igual porque esta cuenta vale para las bandas normal y larga
  // y para el documento -- y porque el dia que se suba el techo del chat,
  // vuelven a pesar sobre el mensaje corto exactamente igual que antes.
  ['ENCARGO / palanca',    '"tiene que notarse en el mensaje entero" -- fuera del corto (v318)'],
  ['ENCARGO / beneficio',  '"Desarrolla este punto con sus propias palabras" -- fuera del corto (v318)'],
  ['ENCARGO / cierre',     'peticion + estilo de cierre'],
  ['LEY / identidad',      'nombre completo + gestor + Controla Mx + Banco Azteca, ANTES de pedir nada'],
  ['VOZ',                  '"al menos una frase encadena lo que se hace con lo que produce"'],
  ['CADENCIA',             '"UN SOLO PARRAFO CORRIDO, sin lineas en blanco" (v321)'],
  ['DATO DE APOYO',        'avance del cliente + alternativa -- fuera del corto (v318)'],
];
for (const [d, q] of exige) console.log(`  · ${d.padEnd(22)} ${q}`);
console.log(`\n  ${exige.length} fuerzas que suman texto contra 1 ejemplo de ~20 palabras.`);
console.log(`  El ejemplo gana en la VOZ. En el LARGO y en la FORMA gana el resto.\n`);
