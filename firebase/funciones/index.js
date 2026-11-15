// firebase/funciones/index.js · v526
//
// ─────────────────────────────────────────────────────────────────
// QUÉ ES ESTO
// ─────────────────────────────────────────────────────────────────
// Las funciones de Conv·AU en Firebase (proyecto convenios-514814, Cloud
// Functions de 2ª generación). Netlify cobraba 15 créditos por cada
// despliegue y el plan gratis (300 al mes) se acababa con los merges;
// en Firebase desplegar no se cobra y el uso de la app cabe en el nivel
// gratis de Blaze.
//
// NO HAY UNA SEGUNDA COPIA DE LA LÓGICA. Este archivo solo traduce: la
// petición de Firebase (Express) se vuelve el `event` de Netlify, se
// llama al MISMO handler de netlify/functions/ y su respuesta se
// devuelve tal cual. Lo que cambia el prompt, la revisión o el banco
// cambia aquí y en Netlify a la vez, porque es el mismo archivo.
// herramientas/armar-firebase.mjs copia esos archivos junto a este en
// firebase/armado/ con las mismas rutas relativas (../lib, ../../www).
//
// Los nombres con guion («armar-prompt», «gemini-proxy», como grupos al
// final) son a propósito: la dirección queda igual que en Netlify con otra base
// (SITIO_FIREBASE de www/servidor-funciones.js y ServidorFunciones.kt).
//
// ─────────────────────────────────────────────────────────────────
// POR QUÉ ASÍ
// ─────────────────────────────────────────────────────────────────
// · concurrency 1: como en Netlify (una petición por instancia). Si algún
//   módulo guarda algo a nivel de módulo durante una petición, dos a la
//   vez en la misma instancia se pisarían.
// · timeoutSeconds 60: el tope de la plataforma. El reloj propio de
//   armar-prompt sigue en 8,5 s (RELOJ_GEMINI_MS): la hoja del teléfono
//   espera 15 s y el gestor está de pie en la calle.
// · El handler se carga al primer uso (import dinámico): cada función
//   carga solo lo suyo y el análisis del despliegue no ejecuta la app.
// · invoker 'public': el teléfono llama sin sesión, como a Netlify.
// · maxInstances 10: tope de gasto si algo se descontrola.

import { onRequest } from 'firebase-functions/v2/https';

// v528 · prueba-armar: el MISMO armar-prompt con el esfuerzo de OpenAI y el reloj de prueba, para medir antes de
// cambiar el de todos (Angel: «Probar low y decidir»). Cada función es su propio servicio de Cloud Run (K_SERVICE):
// esto solo cambia la de prueba, antes de cargar el handler. Se quita cuando se decida.
if (process.env.K_SERVICE === 'prueba-armar') {
  process.env.CONVAU_OPENAI_ESFUERZO = process.env.CONVAU_PRUEBA_ESFUERZO || 'low';
  process.env.CONVAU_RELOJ_MS = process.env.CONVAU_PRUEBA_RELOJ_MS || '14000';
}
// prueba-none: el mismo código nuevo con el esfuerzo y el reloj de siempre (none, 8,5 s), para comparar.
if (process.env.K_SERVICE === 'prueba-none') {
  process.env.CONVAU_OPENAI_ESFUERZO = 'none';
  delete process.env.CONVAU_RELOJ_MS;
}
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const OPCIONES = {
  region: 'us-central1',
  memory: '1GiB',
  cpu: 1,
  concurrency: 1,
  timeoutSeconds: 60,
  maxInstances: 10,
  invoker: 'public',
  cors: false,   // los handlers ya contestan el preflight con sus encabezados
};

/** El cuerpo como texto, como lo da Netlify en `event.body`. */
function cuerpoDe(req) {
  if (req.rawBody && req.rawBody.length) return req.rawBody.toString('utf8');
  if (typeof req.body === 'string') return req.body;
  if (req.body && typeof req.body === 'object' && Object.keys(req.body).length) return JSON.stringify(req.body);
  return '';
}

/** Una función de Firebase sobre un handler de Netlify (`cargar` lo importa al primer uso). */
function deNetlify(nombre, cargar) {
  let modulo = null;
  return onRequest(OPCIONES, async (req, res) => {
    let paso = 'cargar';
    try {
      modulo = modulo || await cargar();
      paso = 'ejecutar';
      const r = await modulo.handler({
        httpMethod: req.method,
        headers: req.headers || {},
        body: cuerpoDe(req),
        isBase64Encoded: false,
        queryStringParameters: req.query || {},
        path: req.path,
      });
      paso = 'responder';
      res.status((r && r.statusCode) || 200);
      for (const [k, v] of Object.entries((r && r.headers) || {})) res.set(k, String(v));
      res.send((r && r.body) != null ? r.body : '');
    } catch (e) {
      // Mismo formato de error que ya leen el teléfono y la hoja ({error:{code,message}}),
      // con el paso y la función para no adivinar (CLAUDE.md §8).
      console.error(`[${nombre}] falló al ${paso}:`, e);
      res.status(500)
        .set('Access-Control-Allow-Origin', '*')
        .set('Content-Type', 'application/json; charset=utf-8')
        .send(JSON.stringify({ error: { code: 500, message: `Firebase · ${nombre}: falló al ${paso} (${String((e && e.message) || e).slice(0, 200)})` } }));
    }
  });
}

const armarPrompt = deNetlify('armar-prompt', () => import('./netlify/functions/armar-prompt.mjs'));
// gemini-proxy.js es CommonJS (exports.handler): el armado lo copia como .cjs.
const geminiProxy = deNetlify('gemini-proxy', async () => require('./netlify/functions/gemini-proxy.cjs'));

// Grupos de Firebase: «armar» con «prompt» se despliega como armar-prompt (el guion separa el
// grupo del nombre; un export llamado 'armar-prompt' no lo encuentra el runtime).
export const armar = { prompt: armarPrompt };
export const gemini = { proxy: geminiProxy };
// v528 · La de prueba (ver arriba); el teléfono no la llama.
export const prueba = {
  armar: deNetlify('prueba-armar', () => import('./netlify/functions/armar-prompt.mjs')),
  none: deNetlify('prueba-none', () => import('./netlify/functions/armar-prompt.mjs')),
};
