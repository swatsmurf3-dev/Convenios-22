#!/usr/bin/env node
/**
 * herramientas/servidor-funciones.mjs · v526
 *
 * ¿Dicen lo mismo los lados del cambio a Firebase? Sin esto, una dirección distinta
 * entre JS y Kotlin, o una función que el teléfono llama y Firebase no exporta, no
 * falla en ningún lado: el teléfono se va callado al respaldo (Netlify) o al motor
 * local, y todo «funciona» hasta que Netlify se acaba los créditos.
 *
 *  1. www/servidor-funciones.js y ServidorFunciones.kt: mismas direcciones y mismo
 *     interruptor.
 *  2. pasarAlRespaldo de JS da lo mismo que la tabla de ServidorFuncionesTest.kt.
 *  3. El proyecto de firebase/.firebaserc es el de SITIO_FIREBASE.
 *  4. firebase/funciones/index.js exporta cada función que el teléfono llama
 *     (armar-prompt, gemini-proxy) como grupo (armar.prompt, gemini.proxy).
 *  5. Ninguna llamada de www/ a ARMAR_PROMPT_URL / GEMINI_PROXY_URL / proxyUrl sale
 *     con fetch pelón (sin respaldo).
 *  6. Kotlin: nadie arma la dirección del servidor a mano; todos usan ServidorFunciones.
 *
 * Con --negativo comprueba que el validador SÍ falla sobre código roto.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const raiz = new URL('..', import.meta.url).pathname;
const leer = r => readFileSync(join(raiz, r), 'utf8');

function archivos(dir, ext) {
  const out = [];
  for (const f of readdirSync(join(raiz, dir))) {
    const r = join(dir, f);
    if (statSync(join(raiz, r)).isDirectory()) out.push(...archivos(r, ext));
    else if (f.endsWith(ext)) out.push(r);
  }
  return out;
}

/** Las comprobaciones sobre las fuentes dadas (así la prueba negativa las rompe en memoria). */
export async function comprobar(f, pasarJs) {
  const fallos = [], hechos = [];
  const ok = (d, c, info = '') => (c ? hechos : fallos).push((c ? '✓ ' : '✗ ') + d + (c || !info ? '' : ` — ${info}`));

  const js = k => (f.js.match(new RegExp(`export const ${k} = '([^']+)'`)) || [])[1];
  const kt = k => (f.kt.match(new RegExp(`const val ${k} = "([^"]+)"`)) || [])[1];
  for (const k of ['SITIO_FIREBASE', 'SITIO_NETLIFY'])
    ok(`${k} igual en JS y Kotlin`, !!js(k) && js(k) === kt(k), `JS ${js(k)} · Kotlin ${kt(k)}`);
  const usarJs = (f.js.match(/export const USAR_FIREBASE = (true|false);/) || [])[1];
  const usarKt = (f.kt.match(/const val USAR_FIREBASE = (true|false)/) || [])[1];
  ok('USAR_FIREBASE igual en JS y Kotlin', !!usarJs && usarJs === usarKt, `JS ${usarJs} · Kotlin ${usarKt}`);

  // 2. La tabla de ServidorFuncionesTest.kt: (codigo, falloRed, vencio, json) → esperado.
  const tabla = [...f.test.matchAll(/assert(True|False)\(ServidorFunciones\.pasarAlRespaldo\((\d+), (true|false), (true|false), (true|false)(?:, (true|false))?\)\)/g)]
    .map(m => ({ esperado: m[1] === 'True', codigo: +m[2], red: m[3] === 'true', vencio: m[4] === 'true', json: m[5] === 'true', pide: m[6] === 'true' }));
  ok('la tabla de ServidorFuncionesTest trae casos de los dos lados', tabla.some(t => t.esperado) && tabla.some(t => !t.esperado), String(tabla.length));
  const distintos = tabla.filter(t => {
    const error = t.red ? Object.assign(new Error('x'), { name: t.vencio ? 'AbortError' : 'TypeError' }) : null;
    return pasarJs(t.codigo, error, t.json, t.pide) !== t.esperado;
  });
  ok('pasarAlRespaldo de JS da lo mismo que Kotlin en cada caso', !distintos.length, JSON.stringify(distintos));

  // 3. El proyecto.
  const proyecto = (f.rc.match(/"default":\s*"([^"]+)"/) || [])[1];
  ok('firebase/.firebaserc apunta al proyecto de SITIO_FIREBASE',
    !!proyecto && String(js('SITIO_FIREBASE')).includes(`-${proyecto}.cloudfunctions.net`), `${proyecto} · ${js('SITIO_FIREBASE')}`);

  // 4. Lo que exporta index.js.
  for (const [grupo, nombre] of [['armar', 'prompt'], ['gemini', 'proxy']])
    ok(`firebase/funciones/index.js exporta ${grupo}-${nombre}`,
      new RegExp(`export const ${grupo} = \\{ ${nombre}: `).test(f.index));

  // 4b. (v527) Firebase sin Gemini: las dos funciones piden el respaldo con el mismo nombre que lee el teléfono.
  ok("armar-prompt y gemini-proxy contestan respaldo: 'netlify' sin Gemini en Firebase",
    /respaldo: 'netlify'/.test(f.armar) && /respaldo: 'netlify'/.test(f.proxy) &&
    /j\.respaldo === 'netlify'/.test(f.js) && /get\("respaldo"\) == "netlify"/.test(f.kt));

  // 5. Sin fetch pelón al servidor en www/.
  for (const [r, s] of f.www) {
    const malos = [...s.matchAll(/[^.\w]fetch\(\s*(ARMAR_PROMPT_URL|GEMINI_PROXY_URL|proxyUrl)\b/g)].map(m => m[1]);
    if (malos.length) ok(`${r}: llama al servidor sin fetchFunciones`, false, malos.join(', '));
  }
  ok('www/: toda llamada al servidor pasa por fetchFunciones o fetchConTope',
    f.www.every(([, s]) => !/[^.\w]fetch\(\s*(ARMAR_PROMPT_URL|GEMINI_PROXY_URL|proxyUrl)\b/.test(s)));

  // 6. Kotlin.
  for (const [r, s] of f.kotlin) {
    if (r.endsWith('ServidorFunciones.kt')) continue;
    const codigo = s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, "$1");
    if (/netlify\.app|cloudfunctions\.net/.test(codigo)) ok(`${r}: arma la dirección del servidor a mano`, false);
  }
  ok('Kotlin: la dirección del servidor solo vive en ServidorFunciones.kt',
    f.kotlin.every(([r, s]) => r.endsWith('ServidorFunciones.kt') ||
      !/netlify\.app|cloudfunctions\.net/.test(s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, "$1"))));
  return { fallos, hechos };
}

function fuentes() {
  return {
    js: leer('www/servidor-funciones.js'),
    kt: leer('native-plugins/nucleo/java/mx/controla/convau/ServidorFunciones.kt'),
    test: leer('native-plugins/nucleo/test/mx/controla/convau/ServidorFuncionesTest.kt'),
    rc: leer('firebase/.firebaserc'),
    index: leer('firebase/funciones/index.js'),
    armar: leer('netlify/functions/armar-prompt.mjs'),
    proxy: leer('netlify/functions/gemini-proxy.js'),
    www: archivos('www', '.js').map(r => [r, leer(r)]),
    kotlin: archivos('native-plugins', '.kt').map(r => [r, leer(r)]),
  };
}

const { pasarAlRespaldo } = await import(join(raiz, 'www/servidor-funciones.js'));

if (process.argv.includes('--negativo')) {
  // Cada rotura tiene que fallar: si alguna pasa, el validador no sirve.
  const roturas = {
    'dirección distinta en Kotlin': f => ({ ...f, kt: f.kt.replace(/us-central1-[a-z0-9-]+\.cloudfunctions/, 'us-central1-otro.cloudfunctions') }),
    'interruptor distinto': f => ({ ...f, kt: f.kt.replace('const val USAR_FIREBASE = true', 'const val USAR_FIREBASE = false') }),
    'otro proyecto en .firebaserc': f => ({ ...f, rc: f.rc.replace(/"default":\s*"[^"]+"/, '"default": "otro-proyecto"') }),
    'gemini-proxy sin pedir el respaldo': f => ({ ...f, proxy: f.proxy.replace("respaldo: 'netlify'", "respaldo: 'otro'") }),
    'index.js sin gemini-proxy': f => ({ ...f, index: f.index.replace('export const gemini = { proxy: geminiProxy };', '') }),
    'fetch pelón en www': f => ({ ...f, www: [...f.www, ['www/roto.js', 'const r = await fetch(ARMAR_PROMPT_URL, {});']] }),
    'Kotlin con la dirección a mano': f => ({ ...f, kotlin: [...f.kotlin, ['Roto.kt', 'val u = "https://magenta-chaja-f4a2b0.netlify.app/x"']] }),
  };
  let mal = 0;
  for (const [nombre, romper] of Object.entries(roturas)) {
    const { fallos } = await comprobar(romper(fuentes()), pasarAlRespaldo);
    console.log(`  ${fallos.length ? '✓ falla' : '✗ NO falla'} con: ${nombre}`);
    if (!fallos.length) mal++;
  }
  // Y una regla de respaldo distinta en JS.
  const { fallos } = await comprobar(fuentes(), (s, e, j, p) => !pasarAlRespaldo(s, e, j, p));
  console.log(`  ${fallos.length ? '✓ falla' : '✗ NO falla'} con: pasarAlRespaldo de JS al revés`);
  if (!fallos.length) mal++;
  console.log(mal ? `\n✗ ${mal} roturas no se detectan` : '\nprueba negativa: todas las roturas se detectan');
  process.exit(mal ? 1 : 0);
}

const { fallos, hechos } = await comprobar(fuentes(), pasarAlRespaldo);

// 7. fetchFunciones de verdad, con un fetch simulado.
{
  const m = await import(join(raiz, 'www/servidor-funciones.js'));
  const url = m.SITIO_FIREBASE + '/armar-prompt';
  const caso = async (respuestaFirebase) => {
    const vistos = [];
    globalThis.fetch = async (u) => {
      vistos.push(u.startsWith(m.SITIO_NETLIFY) ? 'netlify' : 'firebase');
      if (u.startsWith(m.SITIO_NETLIFY)) return new Response('{"ok":true}', { status: 200 });
      if (respuestaFirebase instanceof Error) throw respuestaFirebase;
      return new Response(respuestaFirebase.cuerpo, { status: respuestaFirebase.status });
    };
    let lanzo = null;
    try { await m.fetchFunciones(url, { method: 'POST', body: '{}' }); } catch (e) { lanzo = e.name; }
    return vistos.join('>') + (lanzo ? ' · lanzó ' + lanzo : '');
  };
  const esperado = [
    [{ status: 404, cuerpo: '<html>404</html>' }, 'firebase>netlify', 'aún sin desplegar (404)'],
    [Object.assign(new Error('x'), { name: 'TypeError' }), 'firebase>netlify', 'sin conexión con Firebase'],
    [{ status: 200, cuerpo: '{"final":{}}' }, 'firebase', 'Firebase contesta'],
    [{ status: 429, cuerpo: '{"error":{"code":429}}' }, 'firebase', 'la cuota (error de la función)'],
    [Object.assign(new Error('x'), { name: 'AbortError' }), 'firebase · lanzó AbortError', 'el tope venció'],
    [{ status: 503, cuerpo: '{"error":{"code":503},"respaldo":"netlify"}' }, 'firebase>netlify', 'Firebase sin Gemini pide Netlify (v527)'],
    [{ status: 503, cuerpo: '{"error":{"code":503}}' }, 'firebase', '503 de la función sin pedir respaldo'],
  ];
  for (const [r, quiere, nombre] of esperado) {
    const tiene = await caso(r);
    (tiene === quiere ? hechos : fallos).push(`${tiene === quiere ? '✓' : '✗'} fetchFunciones · ${nombre}: ${tiene}`);
  }
}
console.log('\n  ── servidor de funciones (Firebase con Netlify de respaldo) ──');
for (const h of hechos) console.log('  ' + h);
for (const x of fallos) console.log('  ' + x);
console.log(`\n${hechos.length + fallos.length} comprobaciones · ${fallos.length ? fallos.length + ' FALLOS' : 'todo bien'}`);
process.exit(fallos.length ? 1 : 0);
