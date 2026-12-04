// firebase/funciones/actualizacion.mjs · v535
//
// ─────────────────────────────────────────────────────────────────
// QUÉ ES ESTO
// ─────────────────────────────────────────────────────────────────
// La función «app-version» (Angel, 4-dic: «que la misma aplicación se actualice
// cuando haya una nueva versión sin tener que estar descargando y descargando el
// APK»). La app (ActualizarApp.kt) le pregunta cuál es la última versión y ella
// contesta con lo que necesita para bajarla e instalarla encima:
//
//   { build: 243, version: 'v535', tamano: 22535630, sha256: '…64 hex…',
//     url: 'https://…' (el enlace de descarga, vence en minutos), publicado, ms }
//
// El repo es privado: sus Releases solo se bajan con una llave. La llave
// (CONVAU_GITHUB_LECTURA, un token de GitHub de SOLO LECTURA del repo) vive aquí,
// en el servidor, nunca en el APK (CLAUDE.md §9, como la de Gemini). Al teléfono
// solo le llega el enlace temporal que GitHub firma para ese archivo.
//
// Solo contesta a un equipo con sesión de gestor: el teléfono manda el token de
// su sesión de Firebase (Authorization: Bearer …) y aquí se verifica contra el
// proyecto de ese gestor. Sin sesión de uno de los proyectos de la lista, no hay
// enlace: el APK no queda público. La lista es la misma de FirebaseNativeBridge
// (CONFIGS) y de GESTORES en www/index.html; herramientas/actualizacion.mjs
// falla si no coinciden.
//
// Es solo de Firebase (no hay copia en Netlify): la app la llama directo, sin
// respaldo. Si Firebase no está, la app lo dice y vuelve a intentar después.
//
// ─────────────────────────────────────────────────────────────────
// CÓMO
// ─────────────────────────────────────────────────────────────────
// 1. GET /releases/latest del repo: el último release publicado (no los
//    borradores). build-apk.yml lo publica con cada merge a main: tag vN (la
//    corrida, que es también el versionCode del APK) y en el cuerpo
//    «Versión de la app: vNNN».
// 2. Su .sha256.txt: la huella que calculó el CI. La app la compara contra lo
//    que bajó antes de instalar; si no coincide, no instala.
// 3. El enlace del .apk: GitHub contesta 302 a una dirección firmada que no pide
//    llave. Se pide con redirect 'manual' para quedarse con esa dirección.
//
// Cada respuesta de error lleva {error: {code, message, paso}} con el dato para
// no adivinar (CLAUDE.md §8). Los mensajes los enseña la app tal cual.

export const REPO = 'swatsmurf3-dev/Convenios-22';

/** Los proyectos de Firebase de los gestores (FirebaseNativeBridge.CONFIGS · GESTORES de index.html). */
export const PROYECTOS_GESTORES = [
  'ruta-angel',        // angel
  'cobrador-5be5f',    // garcia
  'cobrador-2-90e02',  // romero
  'camacho-6356f',     // camacho
  'josue-garza',       // josue
  'xddd-b9f40',        // angeldos (v532)
];

/** Lo que la app busca en el cuerpo del release (lo escribe build-apk.yml). */
export const MARCA_VERSION = 'Versión de la app:';

const APK = /^Convenios-v(\d+)\.apk$/;
const HUELLA = /^Convenios-v(\d+)\.apk\.sha256\.txt$/;
const TOPE_MS = 8000;

function json(statusCode, cuerpo) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    body: JSON.stringify(cuerpo),
  };
}

function error(statusCode, paso, message) {
  return json(statusCode, { error: { code: statusCode, paso, message } });
}

/** El token de la sesión (Authorization: Bearer …), o ''. */
export function tokenDe(headers = {}) {
  const h = headers.authorization || headers.Authorization || '';
  const m = String(h).match(/^Bearer\s+(\S+)$/i);
  return m ? m[1] : '';
}

/** El proyecto para el que se emitió el token (su `aud`), sin verificar todavía. '' si no se lee. */
export function proyectoDe(token) {
  try {
    const partes = String(token).split('.');
    if (partes.length !== 3) return '';
    const datos = JSON.parse(Buffer.from(partes[1], 'base64url').toString('utf8'));
    return typeof datos.aud === 'string' ? datos.aud : '';
  } catch (_) {
    return '';
  }
}

/** El build (la corrida del CI) de un tag «vN», o 0. */
export function buildDe(tag) {
  const m = String(tag || '').match(/^v(\d+)$/);
  return m ? Number(m[1]) : 0;
}

/** «vNNN» del cuerpo del release, o ''. */
export function versionDe(cuerpo) {
  const i = String(cuerpo || '').indexOf(MARCA_VERSION);
  if (i < 0) return '';
  const m = String(cuerpo).slice(i + MARCA_VERSION.length).match(/^\s*(v\d+)\b/);
  return m ? m[1] : '';
}

/** La huella del .sha256.txt («<64 hex>  ruta»), o ''. */
export function huellaDe(texto) {
  const m = String(texto || '').trim().match(/^([0-9a-fA-F]{64})\b/);
  return m ? m[1].toLowerCase() : '';
}

/** Verifica la sesión con firebase-admin, contra el proyecto del gestor. Lanza si no vale. */
async function verificarConAdmin(token, proyecto) {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getAuth } = await import('firebase-admin/auth');
  const nombre = 'gestor-' + proyecto;
  const app = getApps().find(a => a.name === nombre) || initializeApp({ projectId: proyecto }, nombre);
  // verifyIdToken comprueba la firma de Google, que aud sea ESTE proyecto, iss y que no haya vencido.
  return getAuth(app).verifyIdToken(token);
}

/**
 * El handler (con la forma de los de Netlify, para deNetlify de index.js).
 * `deps` es para las pruebas: { fetch, verificar, env }.
 */
export async function handler(event = {}, deps = {}) {
  const pedir = deps.fetch || globalThis.fetch;
  const verificar = deps.verificar || verificarConAdmin;
  const env = deps.env || process.env;
  let paso = 'sesión';
  try {
    const metodo = String(event.httpMethod || 'GET').toUpperCase();
    if (metodo !== 'GET' && metodo !== 'POST') return error(405, paso, `app-version: método ${metodo} no aceptado (GET o POST).`);

    const token = tokenDe(event.headers || {});
    if (!token) return error(401, paso, 'app-version: llegó sin la sesión del gestor (falta Authorization).');
    const proyecto = proyectoDe(token);
    if (!proyecto) return error(401, paso, 'app-version: la sesión que llegó no es un token de Firebase.');
    if (!PROYECTOS_GESTORES.includes(proyecto)) {
      return error(403, paso, `app-version: el proyecto ${proyecto} no es de ningún gestor (la lista de firebase/funciones/actualizacion.mjs).`);
    }
    try {
      await verificar(token, proyecto);
    } catch (e) {
      const codigo = (e && (e.code || e.errorInfo?.code)) || '';
      return error(401, paso, `app-version: la sesión del gestor no se pudo verificar (${proyecto} · ${String(codigo || (e && e.message) || e).slice(0, 120)}).`);
    }

    paso = 'llave';
    const llave = String(env.CONVAU_GITHUB_LECTURA || '').trim();
    if (!llave) {
      return error(503, paso, 'app-version: falta CONVAU_GITHUB_LECTURA en el servidor (el token de GitHub de solo lectura). Se pone en los secretos del repo y se corre «Desplegar funciones a Firebase».');
    }
    const conLlave = {
      Authorization: `Bearer ${llave}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'convau-actualizacion',
    };

    paso = 'release';
    const r = await pedir(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { ...conLlave, Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(TOPE_MS),
    });
    if (r.status === 401) return error(502, paso, 'app-version: GitHub no aceptó CONVAU_GITHUB_LECTURA (HTTP 401): el token venció o se borró. Hay que crear otro y desplegar.');
    if (r.status === 403) return error(502, paso, `app-version: GitHub negó la lectura (HTTP 403${r.headers?.get?.('x-ratelimit-remaining') === '0' ? ', se acabó el límite de la hora' : ''}). El token necesita «Contents: Read-only» sobre ${REPO}.`);
    if (r.status === 404) return error(404, paso, `app-version: GitHub no da el último release de ${REPO} (HTTP 404): o el token no ve el repo o todavía no hay un release publicado.`);
    if (!r.ok) return error(502, paso, `app-version: GitHub contestó HTTP ${r.status} al pedir el último release.`);
    const rel = await r.json();
    const build = buildDe(rel.tag_name);
    if (!build) return error(502, paso, `app-version: el último release tiene un tag que no es vN (${String(rel.tag_name).slice(0, 40)}).`);
    const activos = Array.isArray(rel.assets) ? rel.assets : [];
    const apk = activos.find(a => APK.test(a.name || ''));
    const txt = activos.find(a => HUELLA.test(a.name || ''));
    if (!apk) return error(404, paso, `app-version: el release ${rel.tag_name} no trae el APK.`);
    if (!txt) return error(404, paso, `app-version: el release ${rel.tag_name} no trae la huella (.sha256.txt): sin ella la app no instala.`);

    paso = 'huella';
    const enlaceHuella = await enlaceFirmado(pedir, txt, conLlave);
    if (enlaceHuella.error) return error(502, paso, `app-version: ${enlaceHuella.error} (${txt.name}).`);
    const h = await pedir(enlaceHuella.url, { signal: AbortSignal.timeout(TOPE_MS) });
    if (!h.ok) return error(502, paso, `app-version: no se pudo leer ${txt.name} (HTTP ${h.status}).`);
    const sha256 = huellaDe(await h.text());
    if (!sha256) return error(502, paso, `app-version: ${txt.name} no trae una huella SHA-256.`);

    paso = 'enlace';
    const enlaceApk = await enlaceFirmado(pedir, apk, conLlave);
    if (enlaceApk.error) return error(502, paso, `app-version: ${enlaceApk.error} (${apk.name}).`);

    return json(200, {
      build,
      version: versionDe(rel.body),
      tamano: Number(apk.size) || 0,
      sha256,
      url: enlaceApk.url,
      publicado: rel.published_at || '',
      ms: Date.now(),
    });
  } catch (e) {
    const vencio = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
    return error(vencio ? 504 : 500, paso, `app-version: ${vencio ? `GitHub no contestó en ${TOPE_MS / 1000} s` : 'falló'} al pedir ${paso} (${String((e && e.message) || e).slice(0, 160)}).`);
  }
}

/** La dirección firmada de un archivo del release (GitHub contesta 302; la firma vence en minutos). */
async function enlaceFirmado(pedir, activo, conLlave) {
  const r = await pedir(activo.url, {
    headers: { ...conLlave, Accept: 'application/octet-stream' },
    redirect: 'manual',
    signal: AbortSignal.timeout(TOPE_MS),
  });
  const donde = r.headers?.get?.('location') || '';
  if (r.status >= 300 && r.status < 400 && /^https:\/\//.test(donde)) return { url: donde };
  return { error: `GitHub no dio el enlace de descarga (HTTP ${r.status}${donde ? '' : ', sin dirección'})` };
}
