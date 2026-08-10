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

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(cuerpoGemini),
      }
    );
    const texto = await res.text();
    // Reenvío tal cual: mismo status HTTP, mismo cuerpo de respuesta.
    return {
      statusCode: res.status,
      headers: { ...CORS, 'Content-Type': 'application/json' },
      body: texto,
    };
  } catch (e) {
    return {
      statusCode: 502,
      headers: CORS,
      body: JSON.stringify({
        error: { message: 'No se pudo contactar a Gemini: ' + String((e && e.message) || e) },
      }),
    };
  }
};
