/**
 * ¿Hay alguien escuchando cuando la hoja avisa?
 *
 * POR QUÉ EXISTE. Costó varias entregas: el revelado del gestor no
 * aparecía nunca y al entrar salía la franja «La sesión no se pudo
 * entregar a la app». Eran el MISMO fallo, y ningún validador lo veía
 * porque el código estaba bien — en el sitio equivocado.
 *
 * La hoja de login la abren DOS caminos de index.html:
 *
 *   1. abrirLoginNativoOWeb()          — ya hay gestor, falta la sesión
 *   2. _entrarSinSelector() → _pedirHoja() — primer arranque, cambiar
 *                                            de gestor, reinstalar
 *
 * El oyente de 'loginExitoso' vivía SOLO en el camino 1, ~700 líneas
 * por DEBAJO del `await` de nivel superior que el camino 2 mantiene
 * pausado. Ahí no está «más abajo»: está SIN EXISTIR. Y de esa sola
 * causa salían los dos síntomas:
 *
 *   · notifyListeners("loginExitoso") no encontraba a nadie → Kotlin lo
 *     anota SIN_OYENTE y saca la franja.
 *   · _loginHojaAbierta tampoco se ponía, así que onAuthStateChanged no
 *     retenía a Hoy: los 4,45 s del revelado corrían DEBAJO de una
 *     Activity a pantalla completa. No es que no corriera: corría tapada.
 *
 * ═══ POR QUÉ ESTE VALIDADOR NO BUSCA EL `await` ═══════════════════════
 *
 * La primera versión intentaba localizar el await de nivel superior por
 * la sangría (columna 0) y **pasó limpia sobre el código roto**: el
 * await real vive dentro de un `if(!_gsel){…}`, o sea indentado, y el
 * primero que encontraba era un `await` dentro de una función 2.200
 * líneas más abajo. El trozo «arriba» salía enorme, la hoja caía dentro,
 * y daba cero problemas sobre el bug que venía a cazar.
 *
 * Un validador que se rinde en silencio es una segunda forma de no tener
 * validador — la misma regla que ya está escrita para los respaldos que
 * nunca se han visto funcionar. Así que aquí no se adivina dónde está el
 * corte: se comprueban invariantes de texto, exactas y baratas.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';

const raiz = new URL('..', import.meta.url).pathname;
const leer = r => readFileSync(raiz + r, 'utf8');
const problemas = [];
const fallo = t => problemas.push(t);

// ── Todo el Kotlin ────────────────────────────────────────────────
function kotlinDe(dir, salida = []) {
  for (const n of readdirSync(dir)) {
    const p = dir + '/' + n;
    if (statSync(p).isDirectory()) kotlinDe(p, salida);
    else if (n.endsWith('.kt')) salida.push([p.slice(raiz.length), readFileSync(p, 'utf8')]);
  }
  return salida;
}
const kotlin = kotlinDe(raiz + 'native-plugins');

// ── Todo el JS que viaja en el APK ────────────────────────────────
const html = leer('www/index.html');
let jsTodo = html;
for (const n of readdirSync(raiz + 'www')) {
  if (n.endsWith('.js') || n.endsWith('.mjs')) jsTodo += '\n' + leer('www/' + n);
}

const OYE = /\.addListener\(\s*['"]([A-Za-z0-9_]+)['"]/g;
const EMITE = /notifyListeners\(\s*"([A-Za-z0-9_]+)"/g;

// ══ REGLA 1 · todo lo que Kotlin emite, alguien lo escucha ════════
// Sin oyente el evento se pierde sin ruido: es el botón mudo, el
// síntoma más caro del proyecto.
const oidos = new Set([...jsTodo.matchAll(OYE)].map(m => m[1]));
const emitidos = new Map();
for (const [arch, txt] of kotlin) {
  for (const m of txt.matchAll(EMITE)) if (!emitidos.has(m[1])) emitidos.set(m[1], arch);
}
if (!emitidos.size) fallo('no se encontró ni un notifyListeners en el Kotlin — el barrido se rompió');
for (const [evt, arch] of emitidos) {
  if (!oidos.has(evt)) fallo(`'${evt}' lo emite ${arch} y NADIE lo escucha en JS — botón mudo`);
}

// ══ REGLA 2 · quien abre el login, cablea sus oyentes ═════════════
// No se hereda el oyente de otro camino. Es literalmente el fallo.
const CABLEADOR = '_cablearOyentesLogin(';
const aperturas = [...html.matchAll(/\.mostrarLogin\s*\(/g)];
if (!aperturas.length) fallo('ya nadie llama a mostrarLogin() en index.html — revisa esta regla');
for (const a of aperturas) {
  // La ventana es generosa a propósito: lo que se exige es que el
  // cableado esté en el mismo tramo de código, no en qué línea exacta.
  const ventana = html.slice(Math.max(0, a.index - 3000), a.index);
  if (!ventana.includes(CABLEADOR)) {
    const linea = html.slice(0, a.index).split('\n').length;
    fallo(`mostrarLogin() en la línea ${linea} abre la hoja sin llamar antes a ` +
          `${CABLEADOR}) — se abre muda y 'loginExitoso' se pierde`);
  }
}

// El cableador no puede quedarse hueco.
for (const evt of ['loginExitoso', 'loginCancelado']) {
  const dentro = html.slice(html.indexOf('function _cablearOyentesLogin'));
  if (!new RegExp(`addListener\\(\\s*['"]${evt}['"]`).test(dentro.slice(0, 2000)))
    fallo(`_cablearOyentesLogin no registra '${evt}'`);
}

// ══ REGLA 3 · lo que usa el camino pausado se declara antes ═══════
// _entrarSinSelector() pausa el módulo con un await de nivel superior.
// Todo lo que ella —o los oyentes que cablea— necesite tiene que estar
// declarado ANTES en el texto: un `let` de más abajo está en zona
// muerta y lanza ReferenceError dentro de un oyente, o sea otro
// silencio. Comparar posiciones de texto es exacto y no se adivina.
const pausa = html.indexOf('function _entrarSinSelector');
if (pausa < 0) {
  fallo('no se encontró _entrarSinSelector en index.html — revisa esta regla');
} else {
  const ANTES = [
    ['let _loginHojaAbierta',      'la bandera que retiene a Hoy durante el revelado'],
    ['let _reveladoEnCurso',       'el estado del revelado'],
    ['function _esperarRevelado',  'quien retiene a Hoy'],
    ['function _terminarRevelado', 'quien suelta a Hoy'],
    ['function _cablearOyentesLogin', 'quien registra los oyentes de la hoja'],
  ];
  for (const [decl, para] of ANTES) {
    const d = html.indexOf(decl);
    if (d < 0) fallo(`falta '${decl}' — ${para}`);
    else if (d > pausa)
      fallo(`'${decl}' se declara DESPUÉS de _entrarSinSelector: zona muerta para el ` +
            `camino que pausa el módulo (${para})`);
  }
  // Y no puede haber una segunda declaración por debajo que la tape.
  for (const decl of ['let _loginHojaAbierta', 'let _reveladoEnCurso']) {
    const veces = html.split(decl).length - 1;
    if (veces > 1) fallo(`'${decl}' está declarada ${veces} veces — dos fuentes de verdad`);
  }
}

console.log(`\n════ eventos de Kotlin: ${emitidos.size} · escuchados: ${oidos.size} · ` +
            `aperturas de login: ${aperturas.length} · PROBLEMAS: ${problemas.length} ════\n`);
if (problemas.length) { problemas.forEach(p => console.log('  ✗ ' + p)); console.log(); process.exit(1); }
