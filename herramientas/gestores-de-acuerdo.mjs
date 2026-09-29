/**
 * ¿Dicen lo mismo los SEIS sitios donde vive un gestor?
 *
 * POR QUÉ EXISTE. Agregar un gestor son seis archivos. Tres viajan en
 * el APK:
 *
 *   www/index.html                      -> const GESTORES
 *   native-plugins/firebase/…Bridge.kt  -> val CONFIGS
 *   native-plugins/login/…LoginSheet.kt -> NUMERO_ / NOMBRE_ / APELLIDO_GESTOR
 *
 * Y tres viven en el servidor, en el subsistema del aviso de WhatsApp:
 *
 *   netlify/lib/callmebot.mjs        -> const GESTORES    (a quién avisar)
 *   netlify/lib/firebase-lectura.mjs -> const PROYECTOS   (qué base leer)
 *   netlify/lib/texto-aviso.mjs      -> const APELLIDOS   (cómo encabezar)
 *
 * Los valores están duplicados a propósito y no hay forma de quitarlos.
 * En el APK, porque el boleto del login se pinta ANTES de que exista el
 * WebView, así que Kotlin no puede leerlos de JS. En el servidor, porque
 * la función corre sin teléfono delante: nadie le va a pasar GESTORES.
 *
 * Y ahí está la trampa. Si uno se queda atrás, NADA falla al compilar:
 *
 *   · Falta en CONFIGS  -> el puente nativo no prepara ese gestor y el
 *     diagnóstico de Ajustes sale vacío, sin decir por qué.
 *   · Falta en LoginSheet -> el boleto sale con el talón y el apellido
 *     de OTRO gestor, o en blanco. Es lo primero que ve el gestor nuevo.
 *   · databaseUrl distinto entre JS y Kotlin -> cada lado escucha una
 *     base distinta y el espejo compara peras con manzanas.
 *   · Falta en las tres del servidor -> el gestor NO recibe el aviso de
 *     la mañana. Y esto no se parece a un fallo: se parece a un día sin
 *     compromisos. Es el más caro de los cinco por eso mismo.
 *
 * LA TERCERA VIÑETA NO ES TEÓRICA. Camacho entró a la app en la v335 y
 * no entró a ninguna de las tres del servidor. El validador de entonces
 * daba OK con las tres del APK cuadradas. Por eso ahora son seis.
 *
 * Todo eso cuesta una compilación a ciegas. Esto cuesta un segundo.
 *
 * v419: un séptimo, en el APK. «Cartera de …» de Ajustes lo arma Kotlin
 * (AjustesContrato.NOMBRE_GESTOR) cuando no hay JS que diga el nombre. Si
 * falta, la fila dice «—» en vez del nombre, sin error.
 */
import { readFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url).pathname;
const leer = r => readFileSync(raiz + r, 'utf8');

const problemas = [];
const fallo = m => problemas.push(m);

// ── 1. GESTORES de index.html ────────────────────────────────────────
const html = leer('www/index.html');
const mGest = html.match(/const GESTORES = \[([\s\S]*?)\n\];/);
if (!mGest) { console.error('✗ no se encontró const GESTORES en index.html'); process.exit(1); }

const js = {};
for (const bloque of mGest[1].split(/\n  \{/).slice(1)) {
  const id = (bloque.match(/id:\s*'([^']+)'/) || [])[1];
  if (!id) continue;
  const campo = (n, re) => (bloque.match(re) || [])[1];
  js[id] = {
    nombre:   campo('nombre',   /nombre:\s*'([^']*)'/),
    apellido: campo('apellido', /apellido:\s*'([^']*)'/),
    num:      campo('num',      /num:\s*'([^']*)'/),
    apiKey:   campo('apiKey',   /apiKey:\s*"([^"]*)"/),
    appId:    campo('appId',    /appId:\s*"([^"]*)"/),
    dbUrl:    campo('dbUrl',    /databaseURL:\s*"([^"]*)"/),
    projectId:campo('projectId',/projectId:\s*"([^"]*)"/),
    bucket:   campo('bucket',   /storageBucket:\s*"([^"]*)"/),
    sender:   campo('sender',   /messagingSenderId:\s*"([^"]*)"/),
  };
}

// El primero hereda su config de la constante firebaseConfig de arriba.
for (const [id, g] of Object.entries(js)) {
  if (g.dbUrl) continue;
  const fc = html.match(/const firebaseConfig = \{([\s\S]*?)\n\};/);
  if (!fc) continue;
  const c = (re) => (fc[1].match(re) || [])[1];
  g.apiKey    = c(/apiKey:\s*"([^"]*)"/);
  g.appId     = c(/appId:\s*"([^"]*)"/);
  g.dbUrl     = c(/databaseURL:\s*"([^"]*)"/);
  g.projectId = c(/projectId:\s*"([^"]*)"/);
  g.bucket    = c(/storageBucket:\s*"([^"]*)"/);
  g.sender    = c(/messagingSenderId:\s*"([^"]*)"/);
}

const ids = Object.keys(js);
if (!ids.length) { console.error('✗ GESTORES quedó vacío'); process.exit(1); }

// ── 2. CONFIGS de FirebaseNativeBridge.kt ────────────────────────────
const kt = leer('native-plugins/firebase/java/mx/controla/convau/FirebaseNativeBridge.kt');
const mCfg = kt.match(/private val CONFIGS = mapOf\(([\s\S]*?)\n    \)/);
if (!mCfg) { console.error('✗ no se encontró CONFIGS en FirebaseNativeBridge.kt'); process.exit(1); }

const nativo = {};
for (const b of mCfg[1].split(/"(?=[a-z]+" to ConfigGestor)/).slice(1)) {
  const id = (b.match(/^([a-z]+)"/) || [])[1];
  if (!id) continue;
  const c = re => (b.match(re) || [])[1];
  nativo[id] = {
    apiKey:    c(/apiKey\s*=\s*"([^"]*)"/),
    appId:     c(/appId\s*=\s*"([^"]*)"/),
    dbUrl:     c(/databaseUrl\s*=\s*"([^"]*)"/),
    projectId: c(/projectId\s*=\s*"([^"]*)"/),
    bucket:    c(/storageBucket\s*=\s*"([^"]*)"/),
    sender:    c(/messagingSenderId\s*=\s*"([^"]*)"/),
  };
}

// EL ORDEN TAMBIÉN (v419). Con el login nativo (LoginNativo) Kotlin arma
// su lista de gestores desde CONFIGS, y ese orden decide el de las
// respuestas del sondeo y el de las opciones cuando una cuenta existe en
// dos carteras. JS usa el de GESTORES: si difieren, el desempate nativo
// ofrece las carteras en otro orden que el selector de JS.
const ordenKt = Object.keys(nativo);
const ordenIds = [...ids];
if (JSON.stringify(ordenKt.filter(i => js[i])) !== JSON.stringify(ordenIds.filter(i => nativo[i])))
  problemas.push('CONFIGS de FirebaseNativeBridge.kt no va en el orden de GESTORES: ' + ordenKt.join(', ') + ' vs ' + ordenIds.join(', '));

// ── 3. Las tres tablas de LoginSheet.kt ──────────────────────────────
const login = leer('native-plugins/login/java/mx/controla/convau/LoginSheet.kt');
const tabla = nombre => {
  const m = login.match(new RegExp(`private val ${nombre} = mapOf\\(([\\s\\S]*?)\\n        \\)`));
  const out = {};
  if (!m) return out;
  for (const [, k, v] of m[1].matchAll(/"([a-z]+)"\s*to\s*"([^"]*)"/g)) out[k] = v;
  return out;
};
const numero   = tabla('NUMERO_GESTOR');
const nombre   = tabla('NOMBRE_GESTOR');
const apellido = tabla('APELLIDO_GESTOR');

// ── 3b. La tabla de Ajustes nativo (v419) ────────────────────────────
const ajustes = leer('native-plugins/nucleo/java/mx/controla/convau/AjustesContrato.kt');
const nombreAjustes = {};
{
  const m = ajustes.match(/val NOMBRE_GESTOR: Map<String, String> = mapOf\(([\s\S]*?)\n    \)/);
  if (!m) fallo('no se encontró NOMBRE_GESTOR en AjustesContrato.kt');
  else for (const [, k, v] of m[1].matchAll(/"([a-z]+)"\s*to\s*"([^"]*)"/g)) nombreAjustes[k] = v;
}

// ── Comparación ──────────────────────────────────────────────────────
console.log(`\n  Gestores en index.html: ${ids.length} — ${ids.join(', ')}\n`);

for (const id of ids) {
  const g = js[id];
  const n = nativo[id];

  if (!n) { fallo(`${id}: falta en CONFIGS de FirebaseNativeBridge.kt`); }
  else {
    const pares = [
      ['apiKey', g.apiKey, n.apiKey], ['appId', g.appId, n.appId],
      ['databaseURL', g.dbUrl, n.dbUrl], ['projectId', g.projectId, n.projectId],
      ['storageBucket', g.bucket, n.bucket], ['messagingSenderId', g.sender, n.sender],
    ];
    for (const [campo, a, b] of pares) {
      if (a !== b) fallo(`${id}: ${campo} distinto — JS "${a}" vs Kotlin "${b}"`);
    }
  }

  if (!numero[id])   fallo(`${id}: falta en NUMERO_GESTOR de LoginSheet.kt`);
  else if (numero[id] !== g.num)
    fallo(`${id}: talón distinto — JS "${g.num}" vs LoginSheet "${numero[id]}"`);

  if (!nombre[id])   fallo(`${id}: falta en NOMBRE_GESTOR de LoginSheet.kt`);
  else if (nombre[id] !== g.nombre)
    fallo(`${id}: nombre distinto — JS "${g.nombre}" vs LoginSheet "${nombre[id]}"`);

  if (!nombreAjustes[id]) fallo(`${id}: falta en NOMBRE_GESTOR de AjustesContrato.kt — Ajustes diría «—» en vez de «Cartera de ${g.nombre}»`);
  else if (nombreAjustes[id] !== g.nombre)
    fallo(`${id}: nombre distinto — JS "${g.nombre}" vs AjustesContrato "${nombreAjustes[id]}"`);

  if (!apellido[id]) fallo(`${id}: falta en APELLIDO_GESTOR de LoginSheet.kt`);
  else if (apellido[id] !== g.apellido)
    fallo(`${id}: apellido distinto — JS "${g.apellido}" vs LoginSheet "${apellido[id]}"`);

  const ok = n && numero[id] === g.num && nombre[id] === g.nombre && apellido[id] === g.apellido && nombreAjustes[id] === g.nombre;
  console.log(`  ${ok ? 'OK ' : '✗  '} ${id.padEnd(9)} talón ${g.num} · ${g.nombre} · ${g.projectId}`);
}

// ── 4. Las tres listas del servidor (aviso de WhatsApp) ──────────────
// La llave allá es el id en MAYÚSCULAS: 'josue' -> 'JOSUE'. Los ids son
// solo a-z, así que toUpperCase() basta y no hay acentos que traducir.
const cmb = leer('netlify/lib/callmebot.mjs');
const avisados = new Set(
  [...((cmb.match(/const GESTORES = \[([^\]]*)\]/) || [, ''])[1]).matchAll(/'([A-Z]+)'/g)].map(m => m[1])
);

const lec = leer('netlify/lib/firebase-lectura.mjs');
const proyectosSrv = {};
for (const [, k, apiKey, db] of (lec.match(/const PROYECTOS = \{([\s\S]*?)\n\};/) || [, ''])[1]
    .matchAll(/([A-Z]+):\s*\{\s*apiKey:\s*'([^']*)',\s*db:\s*'([^']*)',?\s*\}/g))
  proyectosSrv[k] = { apiKey, db };

const txt = leer('netlify/lib/texto-aviso.mjs');
const apellidosSrv = {};
for (const [, k, v] of (txt.match(/const APELLIDOS = \{([\s\S]*?)\n\};/) || [, ''])[1]
    .matchAll(/([A-Z]+):\s*'([^']*)'/g))
  apellidosSrv[k] = v;

if (!avisados.size)             fallo('no se pudo leer GESTORES de netlify/lib/callmebot.mjs');
if (!Object.keys(proyectosSrv).length) fallo('no se pudo leer PROYECTOS de netlify/lib/firebase-lectura.mjs');
if (!Object.keys(apellidosSrv).length) fallo('no se pudo leer APELLIDOS de netlify/lib/texto-aviso.mjs');

console.log('\n  Aviso de WhatsApp (servidor):\n');
for (const id of ids) {
  const K = id.toUpperCase();
  const g = js[id];

  if (!avisados.has(K)) fallo(`${id}: falta en GESTORES de callmebot.mjs — NO recibiría el aviso de la mañana`);

  const pr = proyectosSrv[K];
  if (!pr) fallo(`${id}: falta en PROYECTOS de firebase-lectura.mjs — su aviso saldría corto, sin detalle`);
  else {
    if (pr.apiKey !== g.apiKey) fallo(`${id}: apiKey distinta — JS "${g.apiKey}" vs firebase-lectura "${pr.apiKey}"`);
    if (pr.db !== g.dbUrl)      fallo(`${id}: db distinta — JS "${g.dbUrl}" vs firebase-lectura "${pr.db}"`);
  }

  if (!apellidosSrv[K]) fallo(`${id}: falta en APELLIDOS de texto-aviso.mjs — el aviso saldría encabezado "Gestor ${K}"`);
  else if (apellidosSrv[K] !== g.apellido)
    fallo(`${id}: apellido distinto — JS "${g.apellido}" vs texto-aviso "${apellidosSrv[K]}"`);

  const okSrv = avisados.has(K) && pr && pr.db === g.dbUrl && apellidosSrv[K] === g.apellido;
  console.log(`  ${okSrv ? 'OK ' : '✗  '} ${id.padEnd(9)} avisa · lee · encabeza`);
}

// Sobrantes: un gestor que quedó en Kotlin y ya no está en JS.
for (const id of Object.keys(nativo)) if (!js[id]) fallo(`${id}: está en CONFIGS pero ya no en GESTORES`);
for (const id of Object.keys(numero)) if (!js[id]) fallo(`${id}: está en LoginSheet pero ya no en GESTORES`);

// Y lo mismo del lado del servidor: un gestor retirado que siguiera en
// callmebot recibiría avisos de una cartera que ya no trabaja.
const idsAlto = new Set(ids.map(i => i.toUpperCase()));
for (const K of avisados)                    if (!idsAlto.has(K)) fallo(`${K}: está en callmebot.mjs pero ya no en GESTORES`);
for (const K of Object.keys(proyectosSrv))   if (!idsAlto.has(K)) fallo(`${K}: está en firebase-lectura.mjs pero ya no en GESTORES`);
for (const K of Object.keys(apellidosSrv))   if (!idsAlto.has(K)) fallo(`${K}: está en texto-aviso.mjs pero ya no en GESTORES`);

// Talones y proyectos irrepetibles.
const vistos = {};
for (const id of ids) {
  if (vistos[js[id].num]) fallo(`talón ${js[id].num} repetido: ${vistos[js[id].num]} y ${id}`);
  vistos[js[id].num] = id;
}
const proyectos = {};
for (const id of ids) {
  if (proyectos[js[id].projectId]) fallo(`dos gestores sobre el mismo proyecto: ${proyectos[js[id].projectId]} y ${id}`);
  proyectos[js[id].projectId] = id;
}

// El retardo de entrada del selector no puede volver a escribirse a mano.
if (/sel-gestor-boleto:nth-child\(\d+\)\{animation-delay/.test(html))
  fallo('el selector volvió a tener retardos :nth-child fijos — se quedan cortos al llegar otro gestor');

console.log(`\n════ gestores: ${ids.length} · sitios: 7 · PROBLEMAS: ${problemas.length} ════\n`);
if (problemas.length) { problemas.forEach(p => console.log('  ✗ ' + p)); console.log(); process.exit(1); }
