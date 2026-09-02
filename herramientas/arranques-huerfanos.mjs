#!/usr/bin/env node
// ---------------------------------------------------------------------
// arranques-huerfanos.mjs - una apertura que ningun ejemplo demuestra.
//
// La regla ya escrita en ia-nucleo.js: "entre lo que se le dice y lo que
// se le enseña, el modelo copia lo que se le enseña". El corolario que
// no se estaba midiendo: si el pool le PIDE un arranque que ninguno de
// los ejemplos ENSEÑA, no tiene de donde copiarlo -- y lo resuelve con
// el registro por defecto, que es el burocratico.
//
// Es lo que salio el 1-sep: la apertura sorteada fue "arranca por el
// dato de su cuenta, sin saludo previo, y saludalo en la frase
// siguiente", y los ocho ejemplos de 'visita' abren con saludo o nombre.
// ---------------------------------------------------------------------
import * as N from '../www/ia-nucleo.js';

const limpiar = t => String(t).replace(/^"|"$/g, '');
const primera = t => limpiar(t).split('\n')[0];

// Como abre cada ejemplo, mirando solo su primer renglon.
function clasificar(l) {
  const ini = l.slice(0, 60);
  if (/^(buen[oa]s?\b|buen d[ií]a|hola)/i.test(ini))            return 'saludo primero';
  if (/^(le escribe|soy |le saluda)/i.test(ini))                return 'presentacion primero';
  if (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+ [A-ZÁÉÍÓÚÑ]/.test(ini))         return 'nombre primero';
  if (/^(su cuenta|su cr[eé]dito|le informo|por este)/i.test(ini)) return 'adeudo primero';
  if (/^¿/.test(ini))                                           return 'pregunta primero';
  if (/^(hoy|ando|paso|le ando|lo ando|la ando|ma[nñ]ana)\b/i.test(ini)) return 'motivo primero';
  return 'otro';
}

for (const etapa of ['visita', 'seguimiento']) {
  const pool = N.EJEMPLOS_FEWSHOT_IA[etapa] || [];
  const cuenta = {};
  for (const e of pool) {
    const c = clasificar(primera(e));
    cuenta[c] = (cuenta[c] || 0) + 1;
  }
  console.log(`\n== EJEMPLOS DE '${etapa}' (${pool.length}) — como arrancan ==\n`);
  for (const [k, v] of Object.entries(cuenta).sort((a,b)=>b[1]-a[1]))
    console.log(`  ${String(v).padStart(2)}  ${k}`);
}

console.log('\n== LO QUE PIDEN LAS APERTURAS ==\n');
// v318: las siete piden saludo. No es que el pool se haya vuelto uno
// solo -- lo que rota ahora es DONDE cae la identificacion y como se
// dice, no si el mensaje saluda. Esta lista sigue existiendo porque el
// dia que alguien vuelva a meter un arranque raro, esto lo caza.
const PIDE = [
  'saludo primero',        // 1 saludo + nombre, identificacion aparte
  'saludo primero',        // 2 saludo + identificacion colgada
  'saludo primero',        // 3 saludo, y la cuenta antes que el nombre
  'saludo primero',        // 4 saludo corto, identificacion aparte
  'saludo primero',        // 5 saludo, papel antes que nombre
  'saludo primero',        // 6 saludo redactado, identificacion detras
  'saludo primero',        // 7 saludo + de donde escribes
];
const pool = N.EJEMPLOS_FEWSHOT_IA.visita.map(e => clasificar(primera(e)));
N.APERTURAS_ESTILO_IA.forEach((a, i) => {
  const q = PIDE[i];
  const cubierta = pool.includes(q);
  console.log(`  ${cubierta ? 'OK ' : 'X  '} [${i+1}] pide "${q}"`);
  if (!cubierta) console.log(`         ningun ejemplo de 'visita' lo demuestra`);
});

const huerfanas = PIDE.filter(q => !pool.includes(q));
console.log(`\n  ${huerfanas.length} de ${PIDE.length} aperturas piden un arranque que el pool no enseña.`);
console.log(`  Sorteadas con igual peso: ${Math.round(huerfanas.length/PIDE.length*100)}% de los mensajes.\n`);

// ── EL CAMINO DE TRATO PREVIO (v330) ─────────────────────────────────
// El clasificador de arriba mira los primeros 60 caracteres y solo
// distingue QUE abre el mensaje. Aqui hace falta una pregunta mas fina,
// porque las cinco aperturas de trato previo piden saludo IGUAL que las
// otras siete: lo que cambia es si la presentacion se come la primera
// frase entera o va colgada de la frase que ya trae el asunto.
//
// Es justo lo que la v329 no midio: quito la disculpa de los ejemplos y
// dejo la forma, asi que el pool seguia enseñando una presentacion.
const SOLO_PRESENTA = /^[^,]+,\s*(soy|le escribe|mi nombre es|le habla)\b[^.?!]*[.?!]?$/i;
const primeraFrase = e => limpiar(e).split(/(?<=[.?!])\s/)[0];

console.log('== EL CAMINO DE TRATO PREVIO ==\n');
console.log(`  ${(N.APERTURAS_ESTILO_PREVIO || []).length} aperturas propias, todas piden que la primera frase`);
console.log(`  traiga el asunto y la identificacion colgada de ella.\n`);
for (const k of ['previo', 'previoMonto', 'previoSeg', 'previoSegMonto']) {
  const p = [...N.poolEjemplosIA(k, false), ...N.poolEjemplosIA(k, true)];
  const solo = p.filter(e => SOLO_PRESENTA.test(primeraFrase(e))).length;
  console.log(`  ${solo ? 'X  ' : 'OK '} ${k.padEnd(15)} ${solo}/${p.length} lo desmienten abriendo con la presentacion sola`);
}
console.log('\n  Control — a quien NO te conoce si te presentas de entrada:');
for (const k of ['visita', 'seguimiento']) {
  const p = [...N.poolEjemplosIA(k, false), ...N.poolEjemplosIA(k, true)];
  const solo = p.filter(e => SOLO_PRESENTA.test(primeraFrase(e))).length;
  console.log(`  ${solo ? 'OK ' : 'X  '} ${k.padEnd(15)} ${solo}/${p.length} abren presentandose (aqui debe ser alto)`);
}
console.log('');
