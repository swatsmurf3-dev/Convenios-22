#!/usr/bin/env node
/**
 * herramientas/armar-firebase.mjs · v526
 *
 * Arma firebase/armado/: lo que se sube a Cloud Functions (proyecto convenios-514814).
 * Lo usan el workflow deploy-firebase.yml y las pruebas locales, así que los dos
 * suben exactamente lo mismo.
 *
 *   firebase/funciones/index.js, package.json   → armado/
 *   firebase/funciones/actualizacion.mjs        → armado/ (v535, app-version)
 *   netlify/functions/armar-prompt.mjs          → armado/netlify/functions/
 *   netlify/functions/gemini-proxy.js           → armado/netlify/functions/gemini-proxy.cjs (es CommonJS)
 *   netlify/lib/*.mjs                           → armado/netlify/lib/
 *   los www/ de included_files (netlify.toml)   → armado/www/
 *
 * La lista de www/ sale de netlify.toml para que haya UNA sola: si armar-prompt
 * gana un import de www/ y no se agrega allá, falla aquí también (la prueba
 * importa el handler armado de verdad).
 *
 * Con --env escribe armado/.env con las variables del servidor que estén en el
 * entorno (el workflow las pasa desde los secretos y variables de GitHub). Nunca
 * se imprime un valor.
 *
 * Uso: node herramientas/armar-firebase.mjs [--env]
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const raiz = new URL('..', import.meta.url).pathname;
const destino = join(raiz, 'firebase', 'armado');

/** Las variables que leen las funciones (process.env). Lo demás no viaja. */
export const VARIABLES = [
  'OPENAI_API_KEY', 'GEMINI_API_KEY',
  'CONVAU_MODELO', 'CONVAU_OPENAI_MODELO', 'CONVAU_OPENAI_SOLO', 'CONVAU_OPENAI_ESFUERZO',
  'CONVAU_MAESTRO', 'CONVAU_MOTOR', 'CONVAU_EJEMPLOS', 'CONVAU_BANCO', 'CONVAU_RECADOS', 'CONVAU_PROMPT_V',
  'CONVAU_CAMPANA', 'CONVAU_CIERRE', 'CONVAU_NOCONTESTA', 'CONVAU_COMOESTA', 'CONVAU_REQUERIDO',
  'CONVAU_REPARAR', 'CONVAU_DIAPAGO', 'CONVAU_TONO',
  'CONVAU_RELOJ_MS', 'CONVAU_PRUEBA_ESFUERZO', 'CONVAU_PRUEBA_RELOJ_MS',
  'CONVAU_GITHUB_LECTURA',   // v535 · app-version: el token de GitHub de solo lectura
];

/** Los www/ que viajan al servidor: included_files de netlify.toml. */
export function wwwDelServidor(toml = readFileSync(join(raiz, 'netlify.toml'), 'utf8')) {
  const m = toml.match(/included_files\s*=\s*\[([^\]]*)\]/);
  if (!m) throw new Error('no se encontró included_files en netlify.toml');
  return [...m[1].matchAll(/"(www\/[^"]+)"/g)].map(x => x[1]);
}

/** Una línea de .env: sin comillas si no hace falta; con ellas (escapadas) si sí. */
export function lineaEnv(k, v) {
  const s = String(v);
  if (/[\r\n]/.test(s)) throw new Error(`${k}: el valor trae un salto de línea`);
  return `${k}=${/^[A-Za-z0-9_.,:\/@+-]*$/.test(s) ? s : JSON.stringify(s)}`;
}

function copiar(de, a) {
  mkdirSync(dirname(a), { recursive: true });
  copyFileSync(de, a);
}

export function armar({ conEnv = false, env = process.env } = {}) {
  rmSync(destino, { recursive: true, force: true });
  mkdirSync(destino, { recursive: true });
  for (const f of ['index.js', 'package.json', 'actualizacion.mjs']) copiar(join(raiz, 'firebase', 'funciones', f), join(destino, f));
  copiar(join(raiz, 'netlify/functions/armar-prompt.mjs'), join(destino, 'netlify/functions/armar-prompt.mjs'));
  copiar(join(raiz, 'netlify/functions/gemini-proxy.js'), join(destino, 'netlify/functions/gemini-proxy.cjs'));
  for (const f of readdirSync(join(raiz, 'netlify/lib')).filter(f => f.endsWith('.mjs')))
    copiar(join(raiz, 'netlify/lib', f), join(destino, 'netlify/lib', f));
  const www = wwwDelServidor();
  for (const f of www) {
    if (!existsSync(join(raiz, f))) throw new Error(`${f} está en included_files pero no existe`);
    copiar(join(raiz, f), join(destino, f));
  }
  const puestas = [];
  if (conEnv) {
    const lineas = [];
    for (const k of VARIABLES) {
      const v = env[k];
      if (v == null || String(v).trim() === '') continue;
      lineas.push(lineaEnv(k, String(v).trim()));
      puestas.push(k);
    }
    writeFileSync(join(destino, '.env'), lineas.join('\n') + '\n');
  }
  return { destino, www, puestas };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = armar({ conEnv: process.argv.includes('--env') });
  console.log(`armado en ${r.destino.replace(raiz, '')} · www: ${r.www.length}`);
  if (process.argv.includes('--env')) {
    console.log(`variables puestas: ${r.puestas.join(', ') || '(ninguna)'}`);
    const faltan = ['OPENAI_API_KEY', 'CONVAU_MODELO', 'CONVAU_OPENAI_MODELO'].filter(k => !r.puestas.includes(k));
    if (faltan.length) console.log(`AVISO: faltan ${faltan.join(', ')}: sin OpenAI, Firebase manda todo a Netlify`);
    // v527: sin GEMINI_API_KEY a propósito (Angel: «No usaré Gemini, aquí usaré OpenAI»).
    if (!r.puestas.includes('GEMINI_API_KEY')) console.log('sin GEMINI_API_KEY: lo que necesita Gemini se repite en Netlify (respaldo)');
    if (!r.puestas.includes('CONVAU_GITHUB_LECTURA')) console.log('AVISO: falta CONVAU_GITHUB_LECTURA: la app no podrá actualizarse sola (app-version lo dice)');
  }
}
