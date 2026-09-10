#!/usr/bin/env node
/**
 * PRESIÓN SOBRE ÁNGULOS: NI BOLSA VACÍA, NI FUGA CRUZADA
 * =====================================================================
 * v374/375: ANGULOS_IA y ANGULOS_SEGUIMIENTO_IA ganaron presionMin /
 * presionMax para que Suave, Media y Alta dejen de sonar iguales. Dos
 * formas concretas de romperlo, ambas mudas si nadie las prueba:
 *
 *  1. Una etiqueta mal puesta deja alguna combinación etapa×presión sin
 *     un solo ángulo elegible — obtenerSemillaVariabilidadIA tiene
 *     respaldo (usa la bolsa sin filtrar), así que esto NO truena: solo
 *     apaga en silencio la variedad que se acababa de comprar.
 *  2. Un ángulo exclusivo de Alta se cuela en Suave, o al revés — un
 *     copy-paste al añadir uno nuevo, por ejemplo.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const N = await import(join(RAIZ, 'www/ia-nucleo.js'));

let problemas = 0;
function fallo(msg) { problemas++; console.log('  X  ' + msg); }
function bien(msg) { console.log('  OK ' + msg); }

console.log('-- presión sobre ángulos: bolsa nunca vacía, sin fuga cruzada --');

const ETAPAS = ['visita', 'seguimiento'];
const PRESIONES = ['suave', 'media', 'alta'];

for (const etapa of ETAPAS) {
  for (const presion of PRESIONES) {
    const vistos = new Set();
    for (let i = 0; i < 500; i++) vistos.add(N.obtenerSemillaVariabilidadIA(etapa, presion));
    if (vistos.size === 0) fallo(`${etapa}/${presion}: 0 ángulos en 500 tiradas — bolsa vacía`);
    else if (vistos.size < 3) fallo(`${etapa}/${presion}: solo ${vistos.size} ángulo(s) distinto(s) en 500 — sospechosamente poca variedad`);
  }
}

// Fuga cruzada: un ángulo con presionMin:'alta' nunca debe salir para
// suave/media; uno con presionMax:'suave' nunca debe salir para media/alta.
const soloAlta = [...N.ANGULOS_IA, ...N.ANGULOS_SEGUIMIENTO_IA].filter(a => a.presionMin === 'alta').map(a => a.txt);
const soloSuave = [...N.ANGULOS_IA, ...N.ANGULOS_SEGUIMIENTO_IA].filter(a => a.presionMax === 'suave').map(a => a.txt);

for (const etapa of ETAPAS) {
  const vistosSuaveMedia = new Set();
  for (let i = 0; i < 500; i++) { vistosSuaveMedia.add(N.obtenerSemillaVariabilidadIA(etapa, 'suave')); vistosSuaveMedia.add(N.obtenerSemillaVariabilidadIA(etapa, 'media')); }
  for (const txt of soloAlta) if (vistosSuaveMedia.has(txt)) fallo(`${etapa}: un ángulo de Alta se coló en suave/media -> "${txt.slice(0, 50)}..."`);

  const vistosMediaAlta = new Set();
  for (let i = 0; i < 500; i++) { vistosMediaAlta.add(N.obtenerSemillaVariabilidadIA(etapa, 'media')); vistosMediaAlta.add(N.obtenerSemillaVariabilidadIA(etapa, 'alta')); }
  for (const txt of soloSuave) if (vistosMediaAlta.has(txt)) fallo(`${etapa}: un ángulo de Suave se coló en media/alta -> "${txt.slice(0, 50)}..."`);
}

if (!problemas) bien(`${ETAPAS.length} etapas × ${PRESIONES.length} presiones · ninguna bolsa vacía · sin fuga cruzada en 500 tiradas por combinación`);

if (process.argv.includes('--negativo')) {
  const antes = N.ANGULOS_IA.find(a => a.presionMin === 'alta');
  antes.presionMin = undefined; // simula el hueco: un ángulo de alta ahora es universal
  let colado = false;
  for (let i = 0; i < 500; i++) if (N.obtenerSemillaVariabilidadIA('visita', 'suave') === antes.txt) { colado = true; break; }
  antes.presionMin = 'alta'; // se repone: esto es una prueba, no una edición
  console.log(colado ? '  Prueba negativa OK: la fuga se coló y se detectó.' : '  !! PRUEBA NEGATIVA FALLIDA: no se coló nada, revisar la prueba.');
}

console.log(`\n════ PROBLEMAS: ${problemas} ════`);
process.exit(problemas ? 1 : 0);
