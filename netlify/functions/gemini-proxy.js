// netlify/functions/gemini-proxy.js
//
// ─────────────────────────────────────────────────────────────────
// QUÉ ES ESTO Y POR QUÉ EXISTE
// ─────────────────────────────────────────────────────────────────
// Antes, cada módulo IA (ia-mensajes.js, ia-directos.js, ia-negociacion.js,
// ia-legal.js, centro-envio.js) llamaba directo a Gemini con la key en
// texto plano dentro del propio archivo JS. Eso significa que la key
// viajaba en TODO lugar donde ese código terminara: el código fuente en
// GitHub, el sitio publicado en Netlify (visible con solo ver el código
// fuente de la página) y, sobre todo, empaquetada dentro del APK — un
// APK es un .zip; cualquiera puede abrirlo y leer los .js tal cual.
//
// Esta función resuelve eso SIN cambiar cómo funciona la app para el
// gestor: los módulos IA ahora llaman a esta URL propia en vez de
// llamar a Gemini directo, y esta función es la única pieza que sí
// tiene la key real — porque la lee de una variable de entorno de
// Netlify, que nunca se sube a GitHub ni se empaqueta en el APK.
//
// ─────────────────────────────────────────────────────────────────
// REGLA DE ARQUITECTURA DEL PROYECTO: JS decide, esto solo presenta
// ─────────────────────────────────────────────────────────────────
// Este archivo NO decide nada de negocio: no arma prompts, no elige
// modelo, no valida nada, no sabe qué es una etapa ni un tono. Recibe
// exactamente el mismo cuerpo que antes se le mandaba a Gemini
// directo (más el nombre del modelo, que antes iba en la URL y ahora
// viaja dentro del cuerpo porque la URL de esta función es fija), le
// pone la key real, lo reenvía, y devuelve la respuesta de Gemini tal
// cual — mismo status, mismo cuerpo. Así el JS de siempre (que ya sabe
// leer json.error, json.error.code===429, finishReason, etc.) sigue
// funcionando exactamente igual, sin tener que aprender un formato
// nuevo de respuesta.
//
// ─────────────────────────────────────────────────────────────────
// CONFIGURACIÓN — hacer UNA vez en el panel de Netlify
// ─────────────────────────────────────────────────────────────────
// Site settings → Environment variables → Add a variable
//   Key:   GEMINI_API_KEY
//   Value: (la key real, la misma que traía GEMINI_KEY_WA)
//
// Después de guardarla hace falta un "Trigger deploy" (o subir
// cualquier archivo) para que la función arranque viéndola — las
// variables de entorno nuevas no aplican a un deploy que ya estaba
// corriendo.
//
exports.handler = async (event) => {
  // CORS abierto a propósito: esta función la llaman tanto el sitio en
  // Netlify como el APK (que sirve su contenido desde https://localhost,
  // un origen distinto). Restringir el origen aquí no añade seguridad
  // real — la key ya está a salvo del lado servidor pase lo que pase — y
  // sí podría romper el APK si el origen exacto no coincidiera.
  const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };

  // El navegador manda esto solo antes del POST real (preflight). Sin
  // responder aquí, el POST real nunca llega a salir.
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: CORS,
      body: JSON.stringify({ error: { message: 'Método no permitido.' } }),
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    // Solo pasa si falta configurar la variable de entorno en Netlify —
    // nunca por algo que haya hecho mal la app del gestor.
    // v527: en Firebase no hay Gemini a propósito (Angel: solo OpenAI): 503 con respaldo 'netlify'
    // y el teléfono repite la petición en Netlify (servidor-funciones.js, ServidorFunciones.kt).
    if (process.env.K_SERVICE) {
      return {
        statusCode: 503,
        headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ error: { code: 503, message: 'Firebase no tiene Gemini (solo OpenAI): esto lo hace Netlify.' }, respaldo: 'netlify' }),
      };
    }
    return {
      statusCode: 500,
      headers: CORS,
      body: JSON.stringify({
        error: { message: 'Falta configurar GEMINI_API_KEY en las variables de entorno de Netlify.' },
      }),
    };
  }

  let payload;
  try {
    payload = JSON.parse(event.body || '{}');
  } catch (e) {
    return {
      statusCode: 400,
      headers: CORS,
      body: JSON.stringify({ error: { message: 'Cuerpo de la petición inválido (no es JSON).' } }),
    };
  }

  // "modelo" es el único campo que esta función sí necesita leer — el
  // resto del cuerpo (contents, systemInstruction, generationConfig...)
  // se reenvía intacto, sin inspeccionarlo, porque decidir su forma es
  // trabajo del JS de siempre, no de esta función.
  const { modelo, ...cuerpoGemini } = payload;
  if (!modelo || typeof modelo !== 'string') {
    return {
      statusCode: 400,
      headers: CORS,
      body: JSON.stringify({ error: { message: 'Falta el campo "modelo" en la petición.' } }),
    };
  }

  // ─────────────────────────────────────────────────────────────────
  // EL RELOJ PROPIO, PORQUE EL DE NETLIFY NO AVISA
  // ─────────────────────────────────────────────────────────────────
  // Netlify corta las funciones sincrónicas a los 10 segundos (plan
  // gratuito; el Pro sube a 26). Cuando eso pasa, la función NO llega a
  // ejecutar su propio catch: la mata la plataforma, y lo que le llega
  // al teléfono es una página de error de Lambda. El JS del otro lado
  // hacía res.json() sobre eso y reventaba con un SyntaxError, o peor,
  // lo aceptaba como respuesta buena y moría más adelante buscando
  // candidates — y el gestor leía "toma la foto más de frente", que no
  // tiene nada que ver con lo que pasó.
  //
  // Con este reloj a 8.5 s la función se rinde ELLA MISMA, a tiempo, y
  // devuelve un JSON con la forma que el cliente ya sabe leer
  // ({error:{code,message}}). El corte deja de ser un misterio y pasa a
  // ser un dato: el teléfono lo reconoce por el 504 y reintenta con la
  // imagen más chica en vez de repetir lo mismo.
  //
  // 8.5 y no 9.5: hay que dejar margen para serializar y devolver.
  const RELOJ_MS = 8500;
  const ctrl = new AbortController();
  const reloj = setTimeout(() => ctrl.abort(), RELOJ_MS);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(cuerpoGemini),
        signal: ctrl.signal,
      }
    );
    const texto = await res.text();
    clearTimeout(reloj);
    // Reenvío tal cual: mismo status HTTP, mismo cuerpo de respuesta.
    return {
      statusCode: res.status,
      headers: { ...CORS, 'Content-Type': 'application/json' },
      body: texto,
    };
  } catch (e) {
    clearTimeout(reloj);
    // El aborto propio se nombra aparte: no es "no se pudo contactar a
    // Gemini", es "Gemini no contestó a tiempo para lo que Netlify
    // aguanta". Son dos cosas distintas y llevan a arreglos distintos.
    const abortado = (e && (e.name === 'AbortError' || /abort/i.test(String(e.message || ''))));
    if (abortado) {
      return {
        statusCode: 504,
        headers: { ...CORS, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          error: {
            code: 504,
            message: 'El servidor se quedó sin tiempo: Gemini tardó más de ' +
              (RELOJ_MS / 1000) + ' s y Netlify corta a los 10. Con una imagen más chica suele entrar.',
          },
        }),
      };
    }
    return {
      statusCode: 502,
      headers: { ...CORS, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        error: { code: 502, message: 'No se pudo contactar a Gemini: ' + String((e && e.message) || e) },
      }),
    };
  }
};
