#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────
// cuerpos-peticion.mjs — comprueba el CUERPO que manda cada pantalla,
// no la función que lo recibe.
//
// NACIÓ DE UN FALLO QUE LAS DOS HERRAMIENTAS DABAN POR VERDE.
// `armar-prompt.mjs` lee la variante de `entrada.opciones.variante`.
// La pantalla de número libre la mandaba junto a `tipo`, un nivel más
// arriba. Nunca llegaba: caía en 'ficha', y 'ficha' etiqueta el atraso
// como SEMANAS mientras esa pantalla lo pide en DÍAS. El gestor tecleaba
// 12 y al cliente se le describían 12 semanas.
//
// invariantes.mjs sección J probaba lo mismo pasando `variante` DENTRO
// de opciones — que es justo lo que la app no hacía. La función estaba
// bien; el llamador, no. Ninguna prueba miraba el llamador.
//
// Aquí no se arma ningún prompt: se lee el código de las pantallas y se
// mira la forma del objeto que sale hacia la red.
//
//   A · claves de primer nivel que el servidor no lee
//   B · JSON.stringify con un número de segundo argumento
// ─────────────────────────────────────────────────────────────────────
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const WWW = join(dirname(fileURLToPath(import.meta.url)), '..', 'www');
const archivos = readdirSync(WWW).filter(f => f.endsWith('.js'));

let fallos = 0;
const mal = (donde, m) => { console.log('  ✗ ' + donde + ' — ' + m); fallos++; };

// Lo único que el handler de armar-prompt.mjs mira del primer nivel.
// Todo lo demás que se ponga ahí se ignora EN SILENCIO, que es la forma
// exacta en que se perdió la variante.
// v417: `final`, `correccion` y `revision` son del modo final (ver la
// cabecera de armar-prompt.mjs); hoy ninguna pantalla de www/ los manda.
const PRIMER_NIVEL_VALIDO = new Set([
  'tipo', 'cliente', 'opciones', 'memoria', 'cual', 'modelo', 'solo_prompt',
  'final', 'correccion', 'revision',
  // v418: el modo crudo (los datos tal cual; ver desdeCrudoIA en ia-entrada.js).
  'crudo',
]);

/**
 * Recorre desde una `{` y devuelve el índice de su `}` pareja.
 * Cuenta a nivel de carácter porque con expresiones regulares hay falsos
 * positivos: dentro de estos cuerpos hay plantillas, comillas de los tres
 * tipos y comentarios de línea con llaves.
 */
function cierraLlave(s, i) {
  let prof = 0;
  for (; i < s.length; i++) {
    const c = s[i];
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i + 2); if (i < 0) return -1; i++; continue; }
    if (c === '"' || c === "'" || c === '`') {
      const q = c; i++;
      for (; i < s.length; i++) {
        if (s[i] === '\\') { i++; continue; }
        if (s[i] === q) break;
        // Interpolación de plantilla: puede traer objetos dentro.
        if (q === '`' && s[i] === '$' && s[i + 1] === '{') { i = cierraLlave(s, i + 1); if (i < 0) return -1; }
      }
      continue;
    }
    if (c === '{') prof++;
    else if (c === '}') { prof--; if (prof === 0) return i; }
  }
  return -1;
}

/** Claves de primer nivel de un literal de objeto `{ … }`. */
function clavesDePrimerNivel(obj) {
  const claves = [];
  let prof = 0, esperando = true;
  for (let i = 0; i < obj.length; i++) {
    const c = obj[i];
    if (c === '/' && obj[i + 1] === '/') { while (i < obj.length && obj[i] !== '\n') i++; continue; }
    if (c === '/' && obj[i + 1] === '*') { i = obj.indexOf('*/', i + 2); if (i < 0) break; i++; continue; }
    if (c === '"' || c === "'" || c === '`') {
      const q = c; i++;
      for (; i < obj.length; i++) {
        if (obj[i] === '\\') { i++; continue; }
        if (obj[i] === q) break;
        if (q === '`' && obj[i] === '$' && obj[i + 1] === '{') { const f = cierraLlave(obj, i + 1); if (f < 0) break; i = f; }
      }
      continue;
    }
    if (c === '{' || c === '[' || c === '(') { prof++; continue; }
    if (c === '}' || c === ']' || c === ')') { prof--; continue; }
    if (prof !== 1) continue;
    if (c === ',') { esperando = true; continue; }
    if (esperando && /[A-Za-z_$]/.test(c)) {
      let j = i; while (j < obj.length && /[\w$]/.test(obj[j])) j++;
      claves.push(obj.slice(i, j));
      esperando = false; i = j - 1;
    } else if (!/\s/.test(c)) esperando = false;
  }
  return claves;
}

console.log('── A · claves de primer nivel que armar-prompt no lee ──');
for (const f of archivos) {
  const s = readFileSync(join(WWW, f), 'utf8');
  let desde = 0, n = 0;
  for (;;) {
    const p = s.indexOf('ARMAR_PROMPT_URL', desde);
    if (p < 0) break;
    desde = p + 1;
    const st = s.indexOf('JSON.stringify(', p);
    if (st < 0 || st - p > 2500) continue;          // no es una llamada, es el import
    const ab = s.indexOf('{', st);
    const ci = cierraLlave(s, ab);
    if (ci < 0) continue;
    n++;
    const cuerpo = s.slice(ab, ci + 1);
    const sueltas = clavesDePrimerNivel(cuerpo).filter(k => !PRIMER_NIVEL_VALIDO.has(k));
    if (sueltas.length)
      mal(f + ' (cuerpo ' + n + ')', 'clave suelta arriba, el servidor NUNCA la lee: ' +
        sueltas.join(', ') + '. Va dentro de `opciones`.');
  }
  if (n) console.log('  ' + (fallos ? ' ' : '✓') + ' ' + f + ' — ' + n + ' cuerpo(s) revisado(s)');
}

console.log('\n── B · JSON.stringify(obj, <número>) — el tope que se coló dentro ──');
// El segundo argumento de JSON.stringify es el `replacer`. Un número ahí
// se ignora sin decir nada. Aparece cuando el tope de fetchConTope se
// queda del lado equivocado del paréntesis: la llamada pierde su tope y
// se queda con el de por omisión.
let colados = 0;
for (const f of archivos) {
  const s = readFileSync(join(WWW, f), 'utf8');
  const rx = /JSON\.stringify\(/g;
  let m;
  while ((m = rx.exec(s))) {
    const tras = m.index + m[0].length;   // justo despues de "JSON.stringify("
    const ab = s.indexOf('{', tras);
    if (ab < 0 || ab - tras > 2) continue;
    const ci = cierraLlave(s, ab);
    if (ci < 0) continue;
    const cola = s.slice(ci + 1, ci + 40);
    const num = cola.match(/^\s*,\s*(\d+)\s*\)/);
    if (num) {
      mal(f, 'JSON.stringify(…, ' + num[1] + ') — ese número es el `replacer` y se ignora. ' +
        'El tope va como tercer argumento de fetchConTope, fuera del paréntesis.');
      colados++;
    }
  }
}
if (!colados) console.log('  ✓ ninguno');

console.log('\n── C · signal propio hacia fetchConTope ──');
// fetchConTope construye su propio AbortController. Si además enlaza el
// que le llega, los dos topes valen; si no, el del llamador se pierde.
const nucleo = readFileSync(join(WWW, 'ia-mensajes.js'), 'utf8');
const cuerpoFC = nucleo.slice(nucleo.indexOf('export async function fetchConTope'));
if (!/opciones\s*&&\s*opciones\.signal/.test(cuerpoFC.slice(0, 1600)))
  mal('ia-mensajes.js', 'fetchConTope no enlaza el signal del llamador: Object.assign lo pisa ' +
    'y los topes de 12 s de las pantallas no existen.');
else console.log('  ✓ fetchConTope respeta el signal que le llega');

console.log('\n════ PROBLEMAS: ' + fallos + ' ════');
process.exit(fallos ? 1 : 0);
