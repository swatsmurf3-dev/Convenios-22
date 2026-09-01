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
const PIDE = [
  'saludo primero',        // 1 dia + nombre
  'nombre primero',        // 2 nombre a secas + motivo
  'pregunta primero',      // 3 pregunta corta: si hoy lo encuentras
  'presentacion primero',  // 4 presentarse antes de saludar
  'motivo primero',        // 5 motivo de campo
  'saludo primero',        // 6 saludo propio
  'pregunta primero',      // 7 lo que necesitas saber, como pregunta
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
