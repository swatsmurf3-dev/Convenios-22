#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────
// config-generacion.mjs — que nadie vuelva a escribir a mano los
// parámetros con los que se genera un mensaje.
//
// NACIÓ DE ESTO: estaban escritos en TRECE sitios —seis primeras vueltas,
// seis segundas y la del servidor—. Once decían lo mismo y dos no, y los
// dos que no eran del asistente legal, que pide `thinkingLevel: MEDIUM`
// porque razona sobre normativa en vez de redactar.
//
// Como el servidor es el camino normal y tenía UNA sola configuración
// para los seis generadores, ese perfil no se aplicaba nunca en
// operación. Y la segunda vuelta lo perdía también por el teléfono.
//
// Es la misma lección que MODELO_IA: mientras el valor viva en trece
// sitios, basta con que uno se quede atrás.
//
//   A · ningún generationConfig escrito a mano
//   B · el `tipo` que se manda al servidor tiene perfil declarado
//   C · el servidor pasa el tipo a la tabla
// ─────────────────────────────────────────────────────────────────────
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = p => readFileSync(join(RAIZ, p), 'utf8');
const { PERFIL_POR_TIPO_IA } = await import('file://' + join(RAIZ, 'www/ia-nucleo.js'));

let fallos = 0;

// ── A · nada de maxOutputTokens/thinkingConfig a mano ────────────────
// Se permite en ia-nucleo.js (es la tabla), en la función de escaneo
// —que es otro oficio, con su propio tope por llamada— y en el proxy.
const EXENTOS = new Set(['ia-nucleo.js', 'gemini-proxy.js']);
console.log('── A · parámetros de generación escritos a mano ──');
const archivos = [
  ...readdirSync(join(RAIZ, 'www')).filter(f => f.endsWith('.js')).map(f => 'www/' + f),
  'netlify/functions/armar-prompt.mjs',
];
for (const rel of archivos) {
  const base = rel.split('/').pop();
  if (EXENTOS.has(base)) continue;
  const lineas = leer(rel).split('\n');
  const malas = [];
  lineas.forEach((l, i) => {
    if (!/thinkingConfig\s*:/.test(l)) return;
    if (/^\s*(\/\/|\*)/.test(l)) return;                      // un comentario no genera nada
    // El escaneo y la extracción por foto tienen su propio oficio: topes
    // por llamada, temperatura 0.1 y ningún `tipo` que mandar al servidor.
    // Se reconocen por el vecindario, no por el nombre de la variable.
    const vecindario = lineas.slice(Math.max(0, i - 20), i + 12).join('\n');
    if (/_cfgEscaneo|ESCANEO|SCAN_PROMPT|MODELOS_EXTRACCION|inline_data/.test(vecindario)) return;
    malas.push((i + 1) + ': ' + l.trim().slice(0, 80));
  });
  if (malas.length) { fallos += malas.length; console.log('  ✗ ' + rel); malas.forEach(m => console.log('      ' + m)); }
}
if (!fallos) console.log('  ✓ ninguno');

// ── B · todo `tipo` que se manda tiene perfil ────────────────────────
console.log('\n── B · cada `tipo` de la petición tiene perfil declarado ──');
const tipos = new Set();
for (const rel of archivos.filter(f => f.startsWith('www/'))) {
  for (const m of leer(rel).matchAll(/tipo\s*:\s*'([a-zA-Z]+)'/g)) {
    // Solo los que viajan a armar-prompt; los `tipo:` de la tabla de
    // campos nativos son otra cosa y no tienen perfil que declarar.
    if (['cobranza','negociacion','negociacionDirecta','directo','sms','legal','escaneo'].includes(m[1])) tipos.add(m[1]);
  }
}
for (const t of [...tipos].sort()) {
  if (t === 'escaneo') { console.log('  · escaneo — no llama a Gemini desde el servidor'); continue; }
  if (PERFIL_POR_TIPO_IA[t]) console.log('  ✓ ' + t + ' → ' + PERFIL_POR_TIPO_IA[t]);
  else { fallos++; console.log('  ✗ ' + t + ' — sin perfil en PERFIL_POR_TIPO_IA'); }
}

// ── C · el servidor le pasa el tipo a la tabla ───────────────────────
console.log('\n── C · el servidor elige perfil por tipo ──');
const srv = leer('netlify/functions/armar-prompt.mjs');
const ok = /configGeneracionIA\(\s*tipo\s*,\s*modelo\s*\)/.test(srv)
        && /llamarGemini\([^)]*entrada\.tipo/.test(srv.replace(/\n/g, ' '));
if (ok) console.log('  ✓ llamarGemini recibe el tipo y lo pasa a configGeneracionIA');
else { fallos++; console.log('  ✗ el servidor no propaga el tipo: vuelve a generar los seis igual'); }

console.log('\n════ PROBLEMAS: ' + fallos + ' ════');
process.exit(fallos ? 1 : 0);
