// netlify/functions/armar-prompt.mjs
//
// ─────────────────────────────────────────────────────────────────
// QUÉ ES ESTO
// ─────────────────────────────────────────────────────────────────
// Arma el prompt de cobranza del lado del servidor, importando el MISMO
// archivo que usa el teléfono: ../../www/ia-nucleo.js.
//
// No es una copia ni una reimplementación. Es literalmente el mismo
// módulo corriendo en otro lugar. Esa fue la decisión de fondo: dos
// versiones de las reglas legales de cobranza se desincronizan, y no es
// una posibilidad remota sino cuestión de tiempo. Compartiendo el
// archivo esa divergencia es imposible por construcción.
//
// ─────────────────────────────────────────────────────────────────
// PARA QUÉ SIRVE
// ─────────────────────────────────────────────────────────────────
// Es el primer paso real para sacar el motor de mensajes del WebView.
// Hoy las ~4,500 líneas de construcción de prompt viven en el teléfono;
// aquí empiezan a vivir en el servidor. Y trae un beneficio que se nota
// desde el primer día: corregir una redacción legal pasa a ser un
// despliegue de Netlify, no un APK que los tres gestores tienen que
// instalar.
//
// ─────────────────────────────────────────────────────────────────
// POR QUÉ ES .mjs Y NO .js
// ─────────────────────────────────────────────────────────────────
// gemini-proxy.js es CommonJS (exports.handler) y ia-nucleo.js es un
// módulo ES. Un CommonJS no puede require() un módulo ES sin rodeos.
// Con la extensión .mjs no hay ambigüedad posible para el empaquetador:
// esto es un módulo ES y el import relativo se resuelve solo.
//
// ─────────────────────────────────────────────────────────────────
// LO QUE ESTA FUNCIÓN NO DECIDE
// ─────────────────────────────────────────────────────────────────
// No lee nada del gestor ni de su teléfono. El historial de
// conversación, la memoria de variedad y el perfil de pago viven en el
// dispositivo y VIAJAN en la petición, ya calculados. Aquí solo se
// arma texto con lo que llega — si un dato no viene, el bloque
// correspondiente simplemente no aparece, igual que en el teléfono.

import {
  SITUACIONES_V2, OBJETIVOS_V2, PRESIONES_V2, SOLUCIONES_IA, EXTENSIONES_IA,
  construirSystemPromptV2IA, construirBloqueDatosIA, calcularSaldoConvenioIA,
  obtenerConsecuenciasIA, obtenerBloqueAvanceIA, obtenerBloquePerfilIA,
} from '../../www/ia-nucleo.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
};

const responder = (codigo, cuerpo) => ({
  statusCode: codigo,
  headers: CORS,
  body: JSON.stringify(cuerpo),
});

/**
 * Arma los dos prompts a partir de lo que mandó el teléfono.
 *
 * Está fuera del handler a propósito: así se puede probar sin simular
 * una petición HTTP, que es como se verificó que produce lo mismo que
 * el camino del dispositivo.
 */
export function armarCobranza(entrada) {
  const cliente = entrada.cliente || {};
  const o = entrada.opciones || {};
  const mem = entrada.memoria || {};

  const sit = SITUACIONES_V2.find(x => x.v === o.etapa) || SITUACIONES_V2[0];
  const pres = PRESIONES_V2.find(x => x.v === o.tono) || PRESIONES_V2[1];
  const obj = OBJETIVOS_V2.find(x => x.v === o.objetivo) || OBJETIVOS_V2[0];
  const sol = SOLUCIONES_IA.find(x => x.v === o.solucion) || SOLUCIONES_IA[0];

  // Longitud: las líneas exactas ganan sobre la extensión, igual que en
  // el teléfono.
  const lineas = Number(o.lineas) > 0 ? Math.round(Number(o.lineas)) : 0;
  const ext = EXTENSIONES_IA.find(x => x.v === o.extension);
  const extensionInstr = lineas
    ? `El mensaje debe tener exactamente ${lineas} línea${lineas === 1 ? '' : 's'} (ni más ni menos).`
    : `El mensaje debe tener ${ext ? ext.instr : '4 a 6 líneas'}.`;

  // Cifras. El monto manual manda sobre el calculado: es lo que el
  // gestor leyó en PAX, y PAX es la autoridad.
  const cuotaNum = Math.round(cliente.cuotaSemanal || 0);
  const montoManual = Number(o.montoManual) > 0 ? Math.round(Number(o.montoManual)) : 0;
  const saldoNum = montoManual > 0 ? montoManual : calcularSaldoConvenioIA(cliente);
  const incluirMonto = !!o.incluirMonto;
  // Las semanas de atraso nunca aplican en 'seguimiento': esa situación
  // no afirma el impago, así que dar semanas se contradiría con ella.
  const semanas = (o.etapa !== 'seguimiento' && Number(o.atraso) > 0)
    ? Math.round(Number(o.atraso)) : 0;

  // La presión gobierna si el mensaje puede advertir algo. Cuando no
  // puede, se DECLARA la ausencia en vez de dejar el hueco: la
  // instrucción de "último aviso" remite a la lista de consecuencias, y
  // sin este bloque el modelo recibiría dos órdenes contrarias.
  const bloqueConsecuencias = pres.consecOn
    ? obtenerConsecuenciasIA(sit.consec)
    : '[SIN CONSECUENCIAS] En este mensaje está PROHIBIDO mencionar cualquier consecuencia: nada de intereses moratorios, buró de crédito, acciones legales, escalamiento del caso ni advertencias de ningún tipo. Este mensaje persuade SOLO por lo que el cliente gana al resolver. Si alguna instrucción de ETAPA te remite a una lista de consecuencias permitidas, ignórala: en este mensaje esa lista está vacía a propósito.';

  const contexto = String(o.contexto || '').trim();
  const marca = String.fromCharCode(34, 34, 34);
  const bloqueContexto = contexto
    ? '[CONTEXTO DE CAMPO] Información que el gestor anotó sobre este caso. Úsala para personalizar el mensaje; PARAFRASEA, nunca cites textual. Si dice que el cliente afirma haber pagado, NO pidas dinero: agradece el dato y pide el comprobante para verificarlo. Nunca la conviertas en reproche, acusación ni mención de terceros:\n' + marca + contexto + marca
    : '';

  const systemPrompt = construirSystemPromptV2IA({
    etapaObj: { v: sit.v, l: sit.l, instr: typeof sit.instr === 'function' ? sit.instr() : sit.instr },
    tonoObj: { v: 'presion-' + pres.v, l: pres.l, instr: pres.tono },
    solucionObj: sol,
    extensionInstr,
    horaLimiteLinea: String(o.horaLimite || ''),
    nombreGestor: String(o.nombreGestor || ''),
    firmaTelLinea: String(o.firmaTel || ''),
    incluirMonto,
    // El perfil se calcula en el teléfono (necesita el historial de
    // pagos) y viaja ya resuelto. null es respuesta válida: un cliente
    // de ruta no tiene perfil.
    perfilPago: o.perfil == null ? null : o.perfil,
    bloqueConsecuencias,
    bloqueAvance: obtenerBloqueAvanceIA(cliente, incluirMonto),
    bloqueNoRepetir: String(mem.noRepetir || ''),
    bloqueContexto,
    bloqueVariedad: String(mem.variedad || ''),
    cierreInstr: obj.cierre,
  });

  const userPrompt = construirBloqueDatosIA(
    cliente, cuotaNum, saldoNum, String(o.telefono || ''),
    String(o.nombreGestor || ''), incluirMonto, semanas
  );

  return { systemPrompt, userPrompt };
}

/**
 * Llama a Gemini con la misma cascada de modelos que usaba el teléfono:
 * primero el rápido, y si contesta 429 (cuota) o 503 (saturado) se pasa
 * al siguiente. Cualquier otro error se devuelve tal cual, para que el
 * lado JS decida — ya sabe leer json.error.
 *
 * POR QUÉ LA LLAMADA VIVE AQUÍ Y NO EN EL TELÉFONO: si la app pidiera
 * el prompt y luego llamara a Gemini por su cuenta, serían DOS viajes
 * de red por mensaje en vez de uno. En una oficina da igual; en la
 * calle con mala señal es el doble de probabilidad de que algo se
 * corte. El beneficio de armar en el servidor es de mantenimiento, y no
 * se puede pagar empeorando el trabajo de campo.
 */
async function llamarGemini(systemPrompt, userPrompt, apiKey) {
  const MODELOS = ['gemini-3.1-flash-lite-preview', 'gemini-2.5-flash'];
  let ultimoError = null;

  for (const modelo of MODELOS) {
    try {
      const esGemini3 = modelo.startsWith('gemini-3');
      const genCfg = esGemini3
        ? { maxOutputTokens: 3000, temperature: 0.85, topP: 0.9, topK: 40, thinkingConfig: { thinkingLevel: 'MINIMAL' } }
        : { maxOutputTokens: 1200, temperature: 0.85, topP: 0.9, topK: 40, thinkingConfig: { thinkingBudget: 0 } };

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ parts: [{ text: userPrompt }] }],
            generationConfig: genCfg,
          }),
        }
      );
      const json = await res.json();
      if (json.error && (json.error.code === 429 || json.error.code === 503)) {
        ultimoError = json.error;
        continue;
      }
      return { json, modelo };
    } catch (e) {
      ultimoError = { message: String(e) };
    }
  }
  return { json: { error: ultimoError || { message: 'Todos los modelos fallaron.' } }, modelo: null };
}

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST') {
    return responder(405, { error: { message: 'Método no permitido.' } });
  }

  let entrada;
  try {
    entrada = JSON.parse(event.body || '{}');
  } catch (e) {
    return responder(400, { error: { message: 'El cuerpo no es JSON válido.' } });
  }

  if (!entrada.cliente || typeof entrada.cliente !== 'object') {
    return responder(400, { error: { message: 'Falta el cliente.' } });
  }

  let prompts;
  try {
    prompts = armarCobranza(entrada);
  } catch (e) {
    // Un fallo aquí NO debe dejar al gestor sin mensaje: el teléfono
    // conserva su propio camino y puede armarlo él mismo. Por eso se
    // devuelve el motivo en claro, para que el lado JS decida.
    return responder(500, { error: { message: 'No se pudo armar el prompt: ' + (e && e.message ? e.message : 'error desconocido') } });
  }

  // solo_prompt: para diagnóstico y para comparar contra lo que arma el
  // teléfono, sin gastar cuota de Gemini.
  if (entrada.solo_prompt) return responder(200, prompts);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return responder(500, {
      error: { message: 'Falta configurar GEMINI_API_KEY en las variables de entorno de Netlify.' },
      ...prompts,
    });
  }

  const { json, modelo } = await llamarGemini(prompts.systemPrompt, prompts.userPrompt, apiKey);

  // Los prompts viajan de vuelta SIEMPRE, con o sin error: la línea de
  // diagnóstico de la app los muestra, y sin ellos se perdería la única
  // forma de ver qué se le mandó de verdad al modelo.
  return responder(200, { ...prompts, modelo, gemini: json });
};
