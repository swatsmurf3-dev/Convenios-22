#!/usr/bin/env node
/**
 * herramientas/actualizacion.mjs · v535
 *
 * La app se actualiza sola (ActualizarApp.kt + la función app-version de Firebase).
 * Lo que puede romperse sin que nada truene, y esto comprueba:
 *
 *  1. La función, con un GitHub y una sesión de mentiras: sin sesión → 401; proyecto
 *     ajeno → 403 sin llamar a GitHub; sin la llave → 503 que la nombra; token vencido
 *     → lo dice; release sin APK o sin huella → lo dice; todo bien → build, versión,
 *     tamaño, huella en minúsculas y el enlace firmado (y la llave de GitHub NUNCA va
 *     al enlace firmado ni a la respuesta).
 *  2. La lista de proyectos de la función es la de FirebaseNativeBridge (CONFIGS) y la
 *     de GESTORES en www/index.html. Si un gestor cambia de proyecto (como angeldos en
 *     la v532) y aquí no, ese gestor nunca recibe la versión nueva y nadie se entera.
 *  3. build-apk.yml escribe en el release la marca que la función lee
 *     («Versión de la app:») y pone el versionCode con la corrida.
 *  4. index.js exporta app.version y Kotlin la llama como «app-version»
 *     (Actualizacion.FUNCION) sobre SITIO_FIREBASE.
 *
 * Con --negativo comprueba que el validador SÍ falla sobre código roto.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const raiz = new URL('..', import.meta.url).pathname;
const leer = r => readFileSync(join(raiz, r), 'utf8');

const LLAVE = 'ghp_PRUEBA_no_es_real_123';
const SHA = 'AB'.repeat(32);

function tokenDePrueba(aud) {
  const b = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b({ alg: 'RS256' })}.${b({ aud, sub: 'u1' })}.firma`;
}

/** Un GitHub de mentiras. `cambios` rompe una parte. Devuelve { fetch, llamadas }. */
function githubFalso(cambios = {}) {
  const llamadas = [];
  const rel = cambios.release ?? {
    tag_name: 'v243',
    body: 'APK de prueba.\n\nVersión de la app: v535\n',
    published_at: '2026-12-05T01:00:00Z',
    assets: [
      { name: 'Convenios-v243.apk', size: 22535630, url: 'https://api.github.com/repos/x/assets/1' },
      { name: 'Convenios-v243.apk.sha256.txt', size: 92, url: 'https://api.github.com/repos/x/assets/2' },
    ],
  };
  const fetch = async (url, opts = {}) => {
    llamadas.push({ url, opts });
    const h = new Headers();
    if (url.endsWith('/releases/latest')) {
      if (cambios.estadoRelease) return new Response('{}', { status: cambios.estadoRelease });
      return new Response(JSON.stringify(rel), { status: 200 });
    }
    if (url.endsWith('/assets/1') || url.endsWith('/assets/2')) {
      const cual = url.endsWith('/assets/1') ? 'apk' : 'txt';
      if (opts.redirect !== 'manual') return new Response('se siguió la redirección con la llave', { status: 500 });
      h.set('location', `https://objetos.example/${cual}?firma=temporal`);
      return new Response(null, { status: 302, headers: h });
    }
    if (url.startsWith('https://objetos.example/txt')) {
      return new Response(cambios.huella ?? `${SHA}  salida/Convenios-v243.apk\n`, { status: 200 });
    }
    return new Response('no esperada', { status: 599 });
  };
  return { fetch, llamadas };
}

const verificarBien = async () => ({ uid: 'u1' });

/** Las comprobaciones (fuentes dadas para que la prueba negativa las rompa en memoria). */
export async function comprobar(f) {
  const fallos = [], hechos = [];
  const ok = (nombre, cond, dato = '') => (cond ? hechos : fallos).push(dato ? `${nombre} · ${dato}` : nombre);
  const m = f.modulo;

  // 1. La función.
  const llamar = async ({ token = tokenDePrueba('ruta-angel'), env = { CONVAU_GITHUB_LECTURA: LLAVE }, gh = githubFalso(), verificar = verificarBien } = {}) => {
    const headers = token ? { authorization: `Bearer ${token}` } : {};
    const r = await m.handler({ httpMethod: 'POST', headers }, { fetch: gh.fetch, verificar, env });
    let j = null;
    try { j = JSON.parse(r.body); } catch (_) {}
    return { r, j, gh };
  };

  let x = await llamar({ token: '' });
  ok('sin sesión → 401 que lo dice', x.r.statusCode === 401 && /sin la sesión/.test(x.j?.error?.message || ''), x.j?.error?.message);
  ok('sin sesión no llama a GitHub', x.gh.llamadas.length === 0);

  x = await llamar({ token: tokenDePrueba('proyecto-ajeno') });
  ok('proyecto ajeno → 403 que lo nombra', x.r.statusCode === 403 && /proyecto-ajeno/.test(x.j?.error?.message || ''), x.j?.error?.message);
  ok('proyecto ajeno no llama a GitHub', x.gh.llamadas.length === 0);

  x = await llamar({ verificar: async () => { const e = new Error('vencido'); e.code = 'auth/id-token-expired'; throw e; } });
  ok('sesión que no se verifica → 401 con el código', x.r.statusCode === 401 && /id-token-expired/.test(x.j?.error?.message || ''), x.j?.error?.message);

  let vistoProyecto = '';
  await llamar({ token: tokenDePrueba('xddd-b9f40'), verificar: async (_t, p) => { vistoProyecto = p; return {}; } });
  ok('verifica contra el proyecto del token', vistoProyecto === 'xddd-b9f40', vistoProyecto);

  x = await llamar({ env: {} });
  ok('sin la llave → 503 que la nombra', x.r.statusCode === 503 && /CONVAU_GITHUB_LECTURA/.test(x.j?.error?.message || ''), x.j?.error?.message);

  x = await llamar({ gh: githubFalso({ estadoRelease: 401 }) });
  ok('token rechazado por GitHub → lo dice', x.r.statusCode === 502 && /venció/.test(x.j?.error?.message || ''), x.j?.error?.message);

  x = await llamar({ gh: githubFalso({ estadoRelease: 404 }) });
  ok('sin release o sin acceso → 404 que lo dice', x.r.statusCode === 404 && /no ve el repo/.test(x.j?.error?.message || ''), x.j?.error?.message);

  x = await llamar({ gh: githubFalso({ release: { tag_name: 'v9', body: '', assets: [{ name: 'Convenios-v9.apk.sha256.txt', url: 'https://api.github.com/repos/x/assets/2' }] } }) });
  ok('release sin APK → lo dice', x.r.statusCode === 404 && /no trae el APK/.test(x.j?.error?.message || ''), x.j?.error?.message);

  x = await llamar({ gh: githubFalso({ release: { tag_name: 'v9', body: '', assets: [{ name: 'Convenios-v9.apk', size: 5, url: 'https://api.github.com/repos/x/assets/1' }] } }) });
  ok('release sin huella → no da enlace', x.r.statusCode === 404 && /huella/.test(x.j?.error?.message || '') && !x.j?.url, x.j?.error?.message);

  x = await llamar({ gh: githubFalso({ huella: 'no es una huella' }) });
  ok('huella ilegible → no da enlace', x.r.statusCode === 502 && !x.j?.url, x.j?.error?.message);

  x = await llamar();
  const j = x.j || {};
  ok('todo bien → 200', x.r.statusCode === 200, JSON.stringify(j).slice(0, 160));
  ok('build de la corrida', j.build === 243, String(j.build));
  ok('versión del cuerpo del release', j.version === 'v535', String(j.version));
  ok('tamaño del APK', j.tamano === 22535630, String(j.tamano));
  ok('huella en minúsculas', j.sha256 === SHA.toLowerCase(), String(j.sha256));
  ok('el enlace es el firmado del APK', j.url === 'https://objetos.example/apk?firma=temporal', String(j.url));
  ok('la llave no va en la respuesta', !x.r.body.includes(LLAVE));
  const conLlave = x.gh.llamadas.filter(l => JSON.stringify(l.opts.headers || {}).includes(LLAVE)).map(l => l.url);
  ok('la llave solo va a api.github.com', conLlave.length > 0 && conLlave.every(u => u.startsWith('https://api.github.com/')), conLlave.join(', '));
  ok('no se guarda en caché', /no-store/.test(x.r.headers['Cache-Control'] || ''));

  ok('versionDe sin marca → vacío', m.versionDe('APK de prueba') === '');
  ok('buildDe de un tag raro → 0', m.buildDe('untagged-21bd') === 0);

  // 2. Las listas de proyectos.
  const deKotlin = [...f.puente.matchAll(/projectId = "([^"]+)"/g)].map(x => x[1]).sort();
  const deIndex = [...f.index.matchAll(/projectId:"([^"]+)"/g)].map(x => x[1]).sort();
  const deFuncion = [...m.PROYECTOS_GESTORES].sort();
  ok('los proyectos de la función son los de FirebaseNativeBridge',
    deKotlin.length > 0 && JSON.stringify(deKotlin) === JSON.stringify(deFuncion), `función: ${deFuncion.join(',')} · Kotlin: ${deKotlin.join(',')}`);
  ok('los proyectos de la función son los de GESTORES (index.html)',
    deIndex.length > 0 && JSON.stringify(deIndex) === JSON.stringify(deFuncion), `función: ${deFuncion.join(',')} · index.html: ${deIndex.join(',')}`);

  // 3. El CI.
  ok('build-apk.yml escribe la marca que lee la función', f.ci.includes(m.MARCA_VERSION), m.MARCA_VERSION);
  ok('build-apk.yml pone el versionCode con la corrida', /versionCode/.test(f.ci) && /github\.run_number/.test(f.ci));
  ok('build-apk.yml declara REQUEST_INSTALL_PACKAGES', f.ci.includes('android.permission.REQUEST_INSTALL_PACKAGES'));

  // 4. Exportada y llamada con el mismo nombre.
  ok('index.js exporta app.version (app-version)', /export const app = \{ version: /.test(f.indexJs) && /deNetlify\('app-version'/.test(f.indexJs));
  ok('Actualizacion.FUNCION es "app-version"', /const val FUNCION = "app-version"/.test(f.nucleo));
  ok('ActualizarApp llama a SITIO_FIREBASE + "/" + Actualizacion.FUNCION',
    /ServidorFunciones\.SITIO_FIREBASE \+ "\/" \+ Actualizacion\.FUNCION/.test(f.kotlin));

  return { fallos, hechos };
}

async function fuentes() {
  return {
    modulo: await import(join(raiz, 'firebase/funciones/actualizacion.mjs')),
    puente: leer('native-plugins/firebase/java/mx/controla/convau/FirebaseNativeBridge.kt'),
    index: leer('www/index.html'),
    ci: leer('.github/workflows/build-apk.yml'),
    indexJs: leer('firebase/funciones/index.js'),
    kotlin: leer('native-plugins/gala/java/mx/controla/convau/ActualizarApp.kt'),
    nucleo: leer('native-plugins/nucleo/java/mx/controla/convau/Actualizacion.kt'),
  };
}

async function negativo(f) {
  const roturas = {
    'un gestor cambia de proyecto solo en Kotlin': g => ({ ...g, puente: g.puente.replace('projectId = "xddd-b9f40"', 'projectId = "otro-proyecto"') }),
    'un gestor nuevo solo en index.html': g => ({ ...g, index: g.index + '\nprojectId:"gestor-nuevo"' }),
    'la función acepta cualquier proyecto': g => ({ ...g, modulo: { ...g.modulo, handler: (ev, d) => g.modulo.handler(
      g.modulo.proyectoDe(g.modulo.tokenDe(ev.headers)) === 'proyecto-ajeno' ? { ...ev, headers: { authorization: `Bearer ${tokenDePrueba('ruta-angel')}` } } : ev, d) } }),
    'la función sigue la redirección con la llave': g => ({ ...g, modulo: { ...g.modulo, handler: (ev, d) => g.modulo.handler(ev, { ...d, fetch: (u, o = {}) => d.fetch(u, { ...o, redirect: 'follow' }) }) } }),
    'la función devuelve la llave': g => ({ ...g, modulo: { ...g.modulo, handler: async (ev, d) => { const r = await g.modulo.handler(ev, d); return { ...r, body: r.body.replace('}', `,"k":"${d.env.CONVAU_GITHUB_LECTURA || ''}"}`) }; } } }),
    'el CI sin la marca de versión': g => ({ ...g, ci: g.ci.split(g.modulo.MARCA_VERSION).join('Version:') }),
    'Kotlin llama a otra función': g => ({ ...g, nucleo: g.nucleo.replace('const val FUNCION = "app-version"', 'const val FUNCION = "version-app"') }),
    'Kotlin arma otra dirección': g => ({ ...g, kotlin: g.kotlin.replace('SITIO_FIREBASE + "/" + Actualizacion.FUNCION', 'SITIO_NETLIFY + "/" + Actualizacion.FUNCION') }),
  };
  let bien = 0;
  for (const [nombre, romper] of Object.entries(roturas)) {
    const { fallos } = await comprobar(romper(f));
    if (fallos.length) { bien++; console.log(`  ✓ detecta: ${nombre} (${fallos[0]})`); }
    else console.log(`  ✗ NO detecta: ${nombre}`);
  }
  return bien === Object.keys(roturas).length;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const f = await fuentes();
  const { fallos, hechos } = await comprobar(f);
  for (const h of hechos) console.log('  ✓ ' + h);
  for (const x of fallos) console.log('  ✗ ' + x);
  if (fallos.length) {
    console.log(`\nactualizacion: ${fallos.length} fallo(s)`);
    process.exit(1);
  }
  if (process.argv.includes('--negativo')) {
    console.log('\nPrueba negativa:');
    if (!(await negativo(f))) { console.log('\nactualizacion: la prueba negativa no detectó todo'); process.exit(1); }
  }
  console.log(`\nactualizacion: ${hechos.length} comprobaciones en verde`);
}
