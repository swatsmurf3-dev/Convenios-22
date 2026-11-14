// ═══════════════════════════════════════════════════════════════
// ia-nucleo.js — NÚCLEO PURO del motor de mensajes
// ═══════════════════════════════════════════════════════════════
//
// QUÉ ES: las tablas de contenido y los constructores que NO dependen
// del navegador. Ni DOM, ni localStorage, ni window, ni Firebase. Solo
// entra un dato y sale texto.
//
// POR QUÉ EXISTE: este mismo archivo lo va a importar la función de
// Netlify que arme los prompts del lado del servidor. La alternativa
// era escribir una segunda versión allá, y dos copias de las reglas
// legales de cobranza se desincronizan — no es una posibilidad, es
// cuestión de tiempo. Compartir el archivo hace que esa divergencia
// sea imposible por construcción: es el mismo código corriendo en dos
// lugares, no dos códigos que se parecen.
//
// LO QUE HAY AQUÍ NO SE MODIFICÓ AL MOVERLO. Cada bloque está copiado
// carácter por carácter desde ia-mensajes.js, incluidos sus
// comentarios. Tres de estas tablas — SOLUCIONES_IA, TONOS_IA y
// EXTENSIONES_IA — están en la lista de protegidas del proyecto; el
// movimiento se hizo con autorización explícita y sin tocar su
// contenido.
//
// REGLA PARA QUIEN EDITE ESTO: nada que use window, document,
// localStorage o fetch entra aquí. Si una función necesita algo del
// teléfono, ese dato se le pasa como argumento — porque del lado del
// servidor ese teléfono no existe.
// ═══════════════════════════════════════════════════════════════


// La oferta del PAX la pega el gestor a mano y viaja dentro del prompt.
// Se aísla igual que en ia-nucleo-neg.js: es texto que no escribió quien
// redactó las instrucciones, y el modelo no debe leerlo como una orden.
import { aislarContenidoNoConfiable, nombreRefRevelaAsuntoIA } from './ia-guardrail.js';

// ── QUÉ MODELO HACE QUÉ ──────────────────────────────────────────────
// Dos listas porque son dos trabajos distintos, y hasta ahora ambos
// usaban el mismo modelo por omisión.
//
// ══════════════════════════════════════════════════════════════════
// EL MODELO, EN UNA SOLA LÍNEA
// ══════════════════════════════════════════════════════════════════
// Antes había dos listas (redacción y extracción) y dos nombres sueltos
// más repartidos por ia-shared.js y armar-prompt.mjs. Cambiar de modelo
// era acordarse de cuatro sitios, y el día que uno se quedó atrás nadie
// se enteró hasta que falló.
//
// Ahora manda ESTA línea. Volver atrás es cambiarla y desplegar Netlify:
// sin APK, sin compilar, sin tocar nada más.
//
//     Anterior:  'gemini-3.1-flash-lite'
//     Ahora:     'gemini-3.5-flash-lite'
//
// ── QUÉ CAMBIA AL PASAR A 3.5 FLASH-LITE ──────────────────────────
//
// PRECIO (por millón de tokens, tarifa estándar de pago):
//     3.1 Flash-Lite   $0,25 entrada · $1,50 salida
//     3.5 Flash-Lite   $0,30 entrada · $2,50 salida
// O sea: +20% en entrada y +67% en salida. Con un mensaje típico
// —prompt largo, salida corta— el aumento real ronda un tercio, no se
// multiplica. Sigue siendo el escalón barato de la familia.
// La cuenta de verdad está en la facturación de Google Cloud; esto es
// una estimación y no la sustituye.
//
// TEMPERATURE Y TOP_P DEJAN DE APLICARSE. Google lo documenta como
// cambio incompatible de 3.5 Flash-Lite: los valores propios de
// temperature, top_k y top_p SE IGNORAN. No dan error — se ignoran, que
// es peor, porque el código sigue pareciendo que los usa.
//
//   · La redacción pedía temperature 0.9 y topP 0.95 para que dos
//     mensajes seguidos no salieran calcados. Esa variedad ahora
//     depende SOLO de lo que ya hace el prompt: la semilla de
//     variabilidad, el bloque de no-repetir y el estilo aleatorio de
//     aperturas y cierres. Existen y son buenos, pero es la mitad del
//     mecanismo que había. **Si los mensajes empiezan a sonar iguales
//     entre sí, ésta es la causa, no el modelo siendo peor.**
//   · La extracción pedía temperature 0.1 para que la lectura fuera
//     literal. Se compensa con thinkingLevel MINIMAL y un prompt que ya
//     prohíbe calcular e inferir.
//
// Los valores se dejan en el código A PROPÓSITO, aunque hoy se ignoren:
// el día que se vuelva a 3.1 tienen que seguir ahí. Borrarlos haría que
// el regreso fuera silenciosamente distinto de lo que había antes.
//
// VELOCIDAD, Y POR QUÉ IMPORTA AQUÍ MÁS QUE EN OTRO SITIO. El escaneo
// pasa por una función de Netlify que corta a los 10 segundos. Si 3.5
// Flash-Lite tarda más en arrancar que 3.1, el escáner volverá a decir
// "el servidor se quedó sin tiempo". No es una regresión del arreglo
// anterior: es este cambio. La traza anota el modelo en cada fallo, así
// que se distingue sin adivinar.
//
// SIN RESPALDO, A SABIENDAS. Un solo modelo en las dos listas es lo que
// hace que la comparación sea limpia: si hubiera un segundo modelo, un
// 429 haría que algunos mensajes salieran del otro sin que se note, y
// entonces no se estaría comparando nada. El precio es que un 429 deja
// al gestor sin mensaje en la puerta. Es reversible en una línea.
export const MODELO_IA = 'gemini-3.5-flash-lite';

// Se conservan las dos listas —y no una sola— porque los dos trabajos
// SÍ son distintos y algún día volverán a separarse: redactar quiere
// variedad, extraer quiere literalidad. Hoy apuntan al mismo sitio.
export const MODELOS_REDACCION = [MODELO_IA];
export const MODELOS_EXTRACCION = [MODELO_IA];

// ── LOS PARÁMETROS DE GENERACIÓN, EN UNA SOLA TABLA ─────────────────
//
// Estaban escritos a mano en TRECE sitios: seis primeras vueltas, seis
// segundas y la del servidor. Medidos uno contra otro, once decían lo
// mismo y dos no — y los dos que no eran del asistente legal.
//
// EL FALLO CONCRETO. `ia-legal.js` pide a propósito `thinkingLevel:
// 'MEDIUM'` y `temperature: 0.7`: ese generador RAZONA —refuta con
// normativa— en vez de redactar. Pero el servidor aplicaba la misma
// configuración a los seis, y el servidor es el camino normal. Así que
// el presupuesto de razonamiento del asistente legal solo se aplicaba
// cuando Netlify fallaba. La segunda vuelta lo perdía también, incluso
// por el camino del teléfono.
//
// Es la misma lección que MODELO_IA: mientras el valor viva en trece
// sitios, basta con que uno se quede atrás para que el mensaje salga
// generado con parámetros distintos de los que alguien decidió.
//
// LOS VALORES DE `temperature` Y `topP` SE QUEDAN AUNQUE HOY SE IGNOREN.
// gemini-3.5-flash-lite los descarta en silencio; el día que se vuelva a
// un modelo que sí los lea tienen que seguir aquí, o el regreso sería
// silenciosamente distinto de lo que había.
export const PERFILES_GENERACION_IA = {
  // Redacción de mensajes al cliente. Cinco de los seis generadores.
  redaccion: { tokens3: 3000, tokensLite: 2048, temperature: 0.9, topP: 0.95,
               pensar3: 'MINIMAL', pensarLite: 512 },
  // Asistente de respuesta legal. Piensa más y con menos temperatura
  // porque su tarea es razonar sobre normativa, no encontrar la frase
  // que suene mejor.
  legal:     { tokens3: 3000, tokensLite: 2000, temperature: 0.7, topP: null,
               pensar3: 'MEDIUM',  pensarLite: 0 },
};

// La misma llave que viaja como `tipo` en la petición a armar-prompt, para
// que el teléfono y el servidor no puedan elegir perfiles distintos.
export const PERFIL_POR_TIPO_IA = {
  cobranza: 'redaccion', negociacion: 'redaccion', negociacionDirecta: 'redaccion',
  directo: 'redaccion', sms: 'redaccion', legal: 'legal',
};

export function configGeneracionIA(tipo, modelo){
  const p = PERFILES_GENERACION_IA[PERFIL_POR_TIPO_IA[tipo] || 'redaccion'];
  // Se pregunta por el modelo, no se supone. Los bloques escritos a mano
  // de la segunda vuelta mandaban `thinkingLevel` SIEMPRE, incluso en la
  // rama que corresponde a un modelo que espera `thinkingBudget`: hoy no
  // se nota porque solo hay un modelo y empieza por gemini-3.
  const nombreModelo = String(modelo || '');
  const es3 = nombreModelo.startsWith('gemini-3');
  // Gemini 3.8 Flash ya no acepta MINIMAL ni parámetros de sampling.
  // Solo aplica cuando se pide ese modelo; el Lite actual permanece intacto.
  const es38 = nombreModelo.startsWith('gemini-3.8-flash');
  const cfg = {
    maxOutputTokens: es3 ? p.tokens3 : p.tokensLite,
    ...(!es38 ? { temperature: p.temperature } : {}),
    thinkingConfig: es3 ? { thinkingLevel: es38 ? 'LOW' : p.pensar3 } : { thinkingBudget: p.pensarLite },
  };
  if (p.topP != null && !es38) cfg.topP = p.topP;
  return cfg;
}

// ═══════════════════════════════════════════════════════════════════════
// LO QUE VUELVE DEL MODELO SE NOMBRA
// ═══════════════════════════════════════════════════════════════════════
//
// SÍNTOMA. «Respuesta vacía, intenta de nuevo.» Y volver a intentar no
// arregla ninguna de las causas que producen esa frase.
//
// CAUSA. Los cuatro generadores tenían escrito, en este orden:
//
//     if(!texto) throw new Error('Respuesta vacía, intenta de nuevo.');
//     if(finishReason === 'MAX_TOKENS') avisar('se cortó por tokens');
//
// El aviso de MAX_TOKENS está bien escrito y es correcto — pero va
// DESPUÉS del throw. Cuando el corte por tokens deja el texto vacío, que
// es el caso documentado y el más grave, la línea que explicaría lo que
// pasó NO SE EJECUTA NUNCA. Solo se alcanza en el caso leve, con texto
// parcial. Y un bloqueo del filtro de seguridad llegaba igual: sin
// texto, sin nombre, y con una instrucción —«intenta de nuevo»— que es
// justo lo único que no lo arregla.
//
// Es la misma lección de mensajeErrorFoto() devolviendo cadena vacía:
// una rama que se calla cuesta más que una que grita, y el dato que hace
// falta para no volver a adivinar va DENTRO del mensaje.
//
// REGLA. `motivo` nunca vuelve vacío cuando no hay texto. Si no se sabe
// la causa, lo dice — pero no manda a repetir.
export function leerRespuestaIA(data){
  const cand    = (data && data.candidates && data.candidates[0]) || null;
  const fin     = (cand && cand.finishReason) || '';
  const bloqueo = (data && data.promptFeedback && data.promptFeedback.blockReason) || '';

  // Concatenar TODOS los parts que no sean 'thought': con gemini-3 el
  // pensamiento puede ocupar parts[0] y dejar el texto visible después.
  let texto = ((cand && cand.content && cand.content.parts) || [])
    .filter(pt => pt && !pt.thought && typeof pt.text === 'string' && pt.text)
    .map(pt => pt.text).join('').trim();
  texto = texto.replace(/^["'“]|["'”]$/g, '').trim();

  // Los riesgos solo se nombran cuando dicen algo: NEGLIGIBLE en las
  // cuatro categorías es el caso normal y no le aporta nada al gestor.
  const riesgos = ((cand && cand.safetyRatings) || [])
    .filter(r => r && (r.blocked || (r.probability && r.probability !== 'NEGLIGIBLE')))
    .map(r => String(r.category || '').replace('HARM_CATEGORY_', '') + '=' + r.probability)
    .join(' · ');

  let motivo = '';
  if (!texto) {
    if (bloqueo) {
      motivo = 'El filtro de seguridad bloqueó la petición antes de escribir (' + bloqueo + ')'
             + (riesgos ? ' · ' + riesgos : '')
             + '. Repetir da lo mismo: cambia el enfoque o quita el dato que lo dispara.';
    } else if (fin === 'MAX_TOKENS') {
      motivo = 'Se acabó el límite de tokens antes de escribir una sola línea. '
             + 'Pide el mensaje más corto o quita contexto.';
    } else if (fin === 'SAFETY' || fin === 'PROHIBITED_CONTENT') {
      motivo = 'El filtro de seguridad detuvo la redacción (' + fin + ')'
             + (riesgos ? ' · ' + riesgos : '') + '. Repetir da lo mismo.';
    } else if (fin === 'RECITATION') {
      motivo = 'El modelo se detuvo por recitación (RECITATION): estaba copiando texto que reconoce.';
    } else if (fin) {
      motivo = 'El modelo no devolvió texto (finishReason=' + fin + ').';
    } else {
      // El «no sé qué pasó» honesto. No sugiere ninguna acción, a
      // propósito: es preferible a mandar a repetir la generación.
      motivo = 'El modelo no devolvió texto y no dijo por qué.';
    }
  }

  // `cortado` es el caso LEVE: sí hay texto, pero está a medias.
  return { texto, motivo, fin, bloqueo, riesgos, cortado: fin === 'MAX_TOKENS' && !!texto };
}

// ═══════════════════════════════════════════════════════════════════════
// UNA CUOTA LLENA NO ES UN FALLO DEFINITIVO: ES UN FALLO CON HORA
// ═══════════════════════════════════════════════════════════════════════
//
// CAUSA. Los generadores llevan todos la misma línea:
//
//     if(json.error && (code===429 || code===503)){ lastErr=json.error; continue; }
//
// Ese `continue` avanza al siguiente modelo de la lista. Desde que
// MODELOS_REDACCION tiene UN SOLO elemento no hay siguiente: el bucle
// termina y el error se lanza en el mismo milisegundo. La estructura de
// reintento quedó vacía cuando se quitó el respaldo, y no se notó porque
// en el generador el 429 sale de uno en uno.
//
// centro-envio.js ya sabía esperar —Math.min(2000*n, 10000)— porque ahí
// el problema se ve de golpe, en cadena. Esto es lo mismo, para uno.
//
// La espera es corta a propósito: el gestor está parado en una puerta.
// Un 429 vuelve en menos de un segundo, así que reintentar cuesta poco
// más que la espera; el tope de fetchConTope sigue mandando sobre el
// tiempo total de cada intento.
export async function pedirConEsperaIA(intento, opciones){
  const o = opciones || {};
  const max  = o.intentos || 3;
  const base = o.esperaMs || 1500;
  const tope = o.topeMs   || 6000;
  let ultimo = null;
  for (let i = 1; i <= max; i++){
    ultimo = await intento(i);
    const code = ultimo && ultimo.error && ultimo.error.code;
    if (!(code === 429 || code === 503) || i === max) return ultimo;
    const espera = Math.min(base * i, tope);
    if (typeof o.avisar === 'function') o.avisar(espera, i, code);
    await new Promise(r => setTimeout(r, espera));
  }
  return ultimo;
}

export const ETAPAS_IA = [
  {
    v:'visita',
    l:'📍 Visita hoy',
    montoDefault:true,
    instr:`Hoy el gestor visitó o tiene programada visita a este cliente en su ruta, por lo que SABE CON CERTEZA que el cliente sigue en atraso (no ha pagado).
- Tono firme y afirmativo: puede afirmar directamente que continúa el atraso.
- La visita se menciona como LOGÍSTICA, no como consecuencia, y con tus palabras. PROHIBIDO plantearla como lo que ocurrirá si no paga —"de no resolverse hoy se realizará visita"— : eso es intimidar con la gestión, y se le escribe a alguien cuya puerta se va a tocar otras cuarenta semanas.
- NO menciones contactar o visitar referencias, familiares, compañeros de trabajo o su empleo — el contrato no autoriza ni respalda gestionar el cobro con terceros ajenos al crédito.
- El cierre lo pone la petición del ENCARGO. No agregues otra petición además de ésa — pedirle que te confirme no cuenta como otra, es la misma dicha con cortesía y ahí sí va.
- NO uses condicionales tipo "si no ha pagado" — aquí se afirma directamente el atraso.`
  },
  {
    v:'seguimiento',
    l:'🔁 Seguimiento',
    montoDefault:false,
    instr:`Ya pasó al menos un día desde el último contacto y el gestor NO SABE si el cliente ya pagó o sigue en atraso (no hubo visita física que lo confirme hoy).
- Todo el mensaje debe ir en forma de pregunta o condicional, nunca afirmando que no ha pagado.
- El verbo de la visita va SIEMPRE en condicional o en pregunta: se ofrece pasar, nunca se anuncia que se va a pasar.
- La pregunta central es si el pago ya se hizo. Formúlala con TUS palabras y distinta cada vez: no existe una frase oficial para preguntarlo, y repetir la misma es lo que delata la plantilla.
- Que responderte sea fácil: sin trámites, sin que tenga que explicar nada ni justificarse. No expliques por qué necesitas saberlo.
- Objetivo: sonar a que se le está dando seguimiento u ofreciendo apoyo, NUNCA a una acusación o reclamo — si el cliente ya pagó y recibe un mensaje agresivo se puede molestar y bloquear el contacto.`
  },
  // NO LA PINTA NINGÚN CHIP desde v297: 'ultima' se retiró del selector de
  // situaciones. La entrada se conserva porque 'ultima' sigue nombrando un
  // POOL DE CONSECUENCIAS —la notificación formal declara consec:'ultima' y
  // obtenerConsecuenciasIA lo lee por ese nombre—, y porque su instrucción
  // está verificada contra fuente legal: reescribirla desde cero costaría
  // más que dejarla. Su `instr` hoy no la consume nadie.
  {
    v:'ultima',
    l:'⏰ Última advertencia',
    montoDefault:false,
    instr:`Han pasado varios días sin respuesta del cliente y sin confirmación de pago. Es el último mensaje antes de que el caso avance a la siguiente etapa de gestión.
- Sigue sin afirmar directamente que no ha pagado (el gestor tampoco lo sabe con certeza) — en vez de eso, constata un hecho verificable como "la cuenta continúa sin regularización".
- Aumenta la urgencia apoyándote ÚNICAMENTE en las consecuencias listadas en [CONSECUENCIAS PERMITIDAS] (nunca inventes montos, cifras ni plazos que no se te dieron).
- NO uses frases de urgencia sin sustento verificable como "es el último momento del día" o "última oportunidad" — en vez de eso, ancla la urgencia al avance real del caso a la siguiente etapa de gestión.
- Pide una indicación inmediata de si realizará el pago hoy.`
  },
  {
    v:'notificacion',
    l:'📑 Notificación formal',
    montoDefault:true,
    instr:`Este mensaje NO es un mensaje de chat: es una NOTIFICACIÓN ESCRITA que el cliente debe leer como un documento. Cambia el registro por completo respecto de las demás situaciones.

FORMA (obligatoria):
- Abre con un título en MAYÚSCULAS en su propia línea, del tipo "NOTIFICACIÓN DE ADEUDO VENCIDO".
- Después, el nombre del cliente precedido de "C." en una línea, y "Presente." en la siguiente.
- Cuerpo en tercera persona formal, sin emojis, sin abreviaturas de chat, sin preguntas coloquiales.
- Cierra con "Atentamente" y la firma.
- NO escribas fecha ni ciudad: no se te dieron y no debes inventarlas.
- Las cifras van SOLO en dígitos, tal como aparecen en [DATOS_CLIENTE]. NUNCA escribas el monto con letra.

FONDO (lo que puede y no puede decir):
- Puedes constatar que el adeudo se encuentra vencido y es exigible, y que a la fecha no se ha recibido el pago.
- Las consecuencias que menciones salen ÚNICAMENTE de [CONSECUENCIAS PERMITIDAS], y se describen como situación que ya corre hoy, no como un evento programado.
- PROHIBIDO redactar como si fueras autoridad o abogado. Nada de: "apercibimiento", "se le requiere", "término improrrogable", "se procederá", "bajo apercibimiento de ley", ni citas de artículos, códigos, juzgados o despachos.
- PROHIBIDO anunciar demanda, embargo, visita de abogados o envío del expediente a un despacho: eso no va a ocurrir y anunciarlo es ilegal.
- El único plazo que puedes escribir es el de la OFERTA: si en [DATOS_CLIENTE] hay monto autorizado, indica que esa cantidad está autorizada para cubrirse dentro de las próximas 24 horas y que, de no cubrirse, la autorización se pierde y habría que solicitarla de nuevo. Si NO hay monto autorizado, no menciones ningún plazo.
- El cierre lo dicta la petición del ENCARGO. No lo sustituyas por un ofrecimiento de contacto a secas: un documento que solo invita a llamar no cobra.`
  }
];

export const TONOS_IA_LABEL_LEGACY = {formal:'📄 Formal', cercano:'😊 Cercano', firme:'⚠️ Firme', empatico:'🤝 Empático'};

export const EXTENSIONES_IA = [
  // El "2 a 3 líneas" se conserva porque nivelExtensionIA y la cadencia
  // del documento lo parsean con expresión regular: sin esa cifra el
  // nivel cae a 'normal' y el chip deja de significar nada. Lo que
  // cambió en v321 es la cola, que antes describía un telegrama de dos
  // frases y ahora describe el recado completo de Angel.
  // ── DOS BANDAS POR CHIP, UNA POR MEDIO (v322) ────────────────────
  // `instr` sirve al DOCUMENTO, que se mide en renglones de cuerpo y
  // donde 8 a 12 es lo correcto. `instrChat` sirve al mensaje, que desde
  // la v321 se mide en FRASES dentro de un párrafo corrido — y 8 a 12
  // frases ahí son 180 palabras, un comunicado.
  //
  // Compartir la misma cifra era lo que dejaba al chip Detallado sin un
  // solo ejemplo en banda: los largos miden 6 y 7 frases y el rango
  // pedía 8 a 12, así que el selector caía al respaldo del "más cercano"
  // y enseñaba lo mismo que Normal.
  {v:'corto',     l:'✂️ Corto',     instr:'2 a 3 líneas, todo en un párrafo corrido: te presentas, dices a qué vienes y pides UNA cosa',
                                    instrChat:'2 a 3 frases, todo en un párrafo corrido: te presentas, dices a qué vienes y pides una cosa'},
  {v:'normal',    l:'📄 Normal',    instr:'4 a 6 líneas',
                                    instrChat:'4 a 5 frases en un párrafo corrido: cabe además la columna del encargo, con su propio espacio'},
  {v:'detallado', l:'📚 Detallado', instr:'8 a 12 líneas, con espacio para explicar el contexto y las opciones de pago',
                                    instrChat:'6 a 8 frases en un párrafo corrido, con espacio para explicarle cómo va su cuenta y por qué le conviene resolverlo hoy'}
];

export const TONOS_IA = [
  {v:'formal',   l:'📄 Formal',   instr:'Formal y profesional: lenguaje correcto, distancia respetuosa, sin coloquialismos.'},
  {v:'cercano',  l:'😊 Cercano',  instr:'Cercano y amable: trato cálido y cordial, como un gestor que busca mantener buena relación con el cliente.'},
  {v:'firme',    l:'⚠️ Firme',    instr:'Firme y directo: sin rodeos, transmite seriedad y urgencia, pero sin faltar el respeto.'},
  {v:'empatico', l:'🤝 Empático', instr:'Empático: reconoce que puede haber dificultades del cliente, ofrece entendimiento antes de pedir la acción.'}
];

export const SOLUCIONES_IA = [
  {v:'auto',        l:'🤖 Automático',    instr:''},
  {v:'abono',       l:'💵 Abono parcial', instr:'Ofrece que el cliente abone la cantidad que tenga disponible hoy, sin exigir el total, para generar un pago y no perder el avance. No condiciones el abono a un monto mínimo.'},
  {v:'plan',        l:'📅 Plan de pago',  instr:'Ofrece SOLO la posibilidad de dividir el atraso en un plan de pago — no menciones número de exhibiciones, montos ni fechas. Indica que los detalles se acuerdan directamente contigo o con el banco.'},
  {v:'liquidacion', l:'✅ Liquidación',    instr:'Ofrece la posibilidad de liquidar el total del adeudo y menciona que puedes consultar si aplica algún descuento por cierre de cuenta — nunca confirmes un porcentaje ni monto de descuento, solo que lo puedes revisar.'},
  {v:'reestructura',l:'🔄 Reestructura',  instr:'Menciona que existe la opción de escalar el caso para revisar un ajuste en las condiciones del crédito — no sugieras ni prometas cuáles serían esas nuevas condiciones, solo que puedes gestionar la revisión.'}
];

export const ANGULOS_IA = [
  // UNIVERSALES (visita + seguimiento). `todas:true` en vez de contar la
  // longitud: cuántas etapas existen es un número que cambia, y usarlo como
  // sinónimo de "universal" ya rompió el respaldo una vez.
  //
  // v374/375: se etiquetan con presionMin/presionMax los ángulos donde
  // el texto YA trae, por sí solo, una urgencia o una calidez que no
  // tiene sentido mezclar con el extremo contrario de Presión — 3
  // urgentes que solo entran en Alta, 4 de acomodo/calidez que solo
  // entran en Suave. Media queda como el terreno neutro: todo lo que no
  // es ni urgente ni de trato personal, que es justo lo que pide su
  // frase de tono nueva ("no en el trato personal ni en ninguna
  // advertencia"). El resto, sin etiqueta, sigue disponible para las
  // tres: no se tocan por no tener una razón tan clara como éstas.
  //
  // v422: tres se reescriben sin cambiar de eje. «Quitarle el peso de
  // encima: dejarlo resuelto es dejar de pensarlo cada semana» salía casi
  // literal y Angel lo marcó; «te ajustas tú a él —horario, forma,
  // cantidad—» era el «me acomodo» que prohíbe GASTADAS (y la cantidad no
  // se ajusta); «eres el mismo gestor que va a seguir pasando» afirmaba una
  // costumbre que la [VOZ] prohíbe y salía como «sigo siendo el mismo de
  // la vez pasada».
  {todas:true, etapas:['visita','seguimiento'], txt:'Apóyate sobre todo en el dato concreto de su crédito (su cuota, su día de pago).'},
  {todas:true, etapas:['visita','seguimiento'], txt:'Apóyate sobre todo en el beneficio de quedar al corriente y dejar el pendiente atrás.'},
  {todas:true, etapas:['visita','seguimiento'], txt:'Apóyate sobre todo en facilitarle el paso: que responderte le tome un segundo.'},
  {todas:true, etapas:['visita','seguimiento'], txt:'Apóyate sobre todo en el trato directo: que sabe con quién está tratando y que no lo van a andar pasando de un lado a otro.'},
  {todas:true, etapas:['visita','seguimiento'], txt:'Apóyate sobre todo en el avance que ya lleva del plan, que es suyo y no conviene desperdiciar.'},
  {todas:true, etapas:['visita','seguimiento'], presionMax:'media', txt:'Apóyate sobre todo en el alivio de quedar al corriente: lo que sigue es solo su pago normal.'},
  {todas:true, etapas:['visita','seguimiento'], presionMax:'suave', txt:'Apóyate sobre todo en que la hora la decide él: si hace falta pasar, pasas cuando a él le convenga.'},

  // VISITA HOY — hay un pendiente constatado y el gestor va a estar ahí.
  // Es la única que puede empujar a resolver hoy sin condicionales.
  {etapas:['visita'], txt:'Apóyate sobre todo en lo fácil que es resolverlo hoy mismo.'},
  {etapas:['visita'], presionMin:'alta', txt:'Apóyate sobre todo en pedir una respuesta concreta: cuánto y cuándo.'},
  {etapas:['visita'], presionMin:'alta', txt:'Apóyate sobre todo en que el tiempo corre y conviene no dejarlo pasar más.'},
  {etapas:['visita'], txt:'Apóyate sobre todo en la claridad: que quede clarísimo qué sigue después de este mensaje.'},
  {etapas:['visita'], txt:'Apóyate sobre todo en que ya andas por su rumbo: el esfuerzo del viaje ya está hecho y aprovecharlo no le cuesta nada.'},
  {etapas:['visita'], presionMin:'alta', txt:'Apóyate sobre todo en evitarle la espera: si contesta ahora, no tiene que estar pendiente de a qué hora le tocan.'},
  {etapas:['visita'], txt:'Apóyate sobre todo en la parcialidad: que no necesita traer el total para que la visita sirva de algo.'},
  {etapas:['visita'], txt:'Apóyate sobre todo en darle el control de la cita: que elija él la hora en vez de que se la impongas.'},
  {etapas:['visita'], txt:'Apóyate sobre todo en el trato con una persona: quien le escribe tiene nombre y es quien toca su puerta hoy.'},

  // NOTIFICACIÓN FORMAL — los ángulos de calle empujan a un registro
  // conversacional que aquí sobra. Estos varían el peso del documento sin
  // sacarlo de su forma.
  {etapas:['notificacion'], txt:'Apóyate sobre todo en la constatación de los hechos: qué debe, desde cuándo y qué sigue corriendo mientras no se resuelva.'},
  {etapas:['notificacion'], txt:'Apóyate sobre todo en lo que el cliente pierde si deja vencer la autorización que hoy tiene disponible.'},
  {etapas:['notificacion'], txt:'Apóyate sobre todo en que, pese al tono formal del documento, hay una persona del otro lado dispuesta a resolverlo por teléfono hoy.'},
  {etapas:['notificacion'], txt:'Apóyate sobre todo en la restitución: regularizar devuelve el historial de pagos a su lugar y cierra el asunto en definitiva.'},
  {etapas:['notificacion'], txt:'Apóyate sobre todo en la precisión del dato: cifra exacta, cuenta exacta, situación exacta — el peso del documento viene de que todo es verificable.'},
  {etapas:['notificacion'], txt:'Apóyate sobre todo en que existe una vía concreta para resolverlo y en quién se la va a explicar.'},
  {etapas:['notificacion'], txt:'Apóyate sobre todo en la serenidad: el documento informa una situación, no la dramatiza ni la amenaza.'},
  {etapas:['notificacion'], txt:'Apóyate sobre todo en el contraste entre lo que corre hoy y lo que se detiene el día que se cubra.'},

  // ÚLTIMO AVISO — solo la usa el centro de envío. Constata un hecho
  // verificable y ancla la urgencia al avance real del caso, nunca a una
  // frase de urgencia sin sustento.
  {etapas:['ultima'], txt:'Apóyate sobre todo en el hecho verificable: la cuenta continúa sin regularización, dicho sin adornos.'},
  {etapas:['ultima'], txt:'Apóyate sobre todo en que todavía se puede resolver contigo, antes de que el caso avance de etapa.'},
  {etapas:['ultima'], txt:'Apóyate sobre todo en pedir una definición hoy: un sí o un no, pero hoy.'},
  {etapas:['ultima'], txt:'Apóyate sobre todo en el avance que ya lleva y en lo que cuesta perderlo a estas alturas.'},
  {etapas:['ultima'], txt:'Apóyate sobre todo en que un abono parcial ya frena lo que va corriendo, aunque no sea el total.'}
];

const _ORDEN_PRESION_ANGULO = ['suave', 'media', 'alta'];
function _entraPorPresion(a, presionValor){
  if (!presionValor) return true; // llamador sin noción de presión (p.ej. centro de envío): no se filtra
  const i = _ORDEN_PRESION_ANGULO.indexOf(presionValor);
  if (i < 0) return true; // valor que no reconocemos: no se filtra, mejor pasarlo todo que vaciar la bolsa
  if (a.presionMin && i < _ORDEN_PRESION_ANGULO.indexOf(a.presionMin)) return false;
  if (a.presionMax && i > _ORDEN_PRESION_ANGULO.indexOf(a.presionMax)) return false;
  return true;
}

export function obtenerSemillaVariabilidadIA(etapaValor, presionValor){
  // Los ángulos propios de una situación se SUMAN a los del catálogo
  // general. Sustituirlos habría dejado a seguimiento con cuatro en vez
  // de diez, que es menos variedad, no más.
  const propios = (typeof ANGULOS_SEGUIMIENTO_IA !== 'undefined')
    ? ANGULOS_SEGUIMIENTO_IA.filter(a=>a.etapas.includes(etapaValor)) : [];
  const permitidos = ANGULOS_IA.filter(a=>a.etapas.includes(etapaValor)).concat(propios);
  // Respaldo: los ángulos marcados para TODAS las etapas de ETAPAS_IA. Antes
  // decía `length===3`, el número exacto de etapas que había — al agregar
  // una situación nueva ese número deja de significar "universal" y el
  // respaldo se queda vacío.
  const universales = ANGULOS_IA.filter(a=>a.todas);
  const base = permitidos.length ? permitidos : (universales.length ? universales : ANGULOS_IA);
  // v374: filtro de presión SOBRE ese resultado, con el mismo criterio que
  // ya usaba obtenerPeticionIA para su propio filtro de oferta: si el
  // filtro dejara la bolsa sin nada, se sortea de `base` entero — vaciar
  // la bolsa es peor que ignorar la presión por esta vez.
  const filtrados = base.filter(a => _entraPorPresion(a, presionValor));
  const pool = filtrados.length ? filtrados : base;
  return pool[Math.floor(Math.random()*pool.length)].txt;
}

// ── LOS EJEMPLOS MANDAN, Y ANTES ERAN TODOS EL MISMO ────────────────
// Los tres ejemplos de cada situación compartían esqueleto: saludo+nombre
// → "soy X de Controla Mx, su cuenta con Banco Azteca (número)" → hecho →
// petición → firma. Ocho aperturas, seis cierres y siete esqueletos de
// variación peleando contra un solo patrón enseñado, y perdiendo — porque
// entre lo que se le dice y lo que se le enseña, el modelo copia lo que se
// le enseña. Esa es la causa principal de que todos los mensajes se
// parecieran entre sí sin importar qué chips se eligieran.
//
// LO QUE TIENE QUE CUMPLIR CADA TERNA, y se verifica leyéndola, no
// confiando en que se cumplió: largo distinto (contar los párrafos de
// cuerpo), arranque distinto (dónde cae la identificación) y cierre
// distinto (qué se pide y cómo). Si los tres coinciden en cualquiera de
// las tres, esa es la forma que va a salir siempre — da igual cuántas
// aperturas y esqueletos haya debajo.
//
// Este comentario ya decía "ORDEN DISTINTO, LARGO DISTINTO y ARRANQUE
// DISTINTO" cuando los tres de 'visita' eran tres párrafos con la
// identificación en el mismo sitio y el mismo cierre. Describía la
// intención. Corregido en v297 para 'visita'; 'seguimiento' ya lo
// cumplía con sus seis.
//
// LOS NOMBRES VAN CONCRETOS, LAS CIFRAS NO. Un "[Nombre]" entre corchetes
// le enseña al modelo que esto es una plantilla que se rellena, y escribe
// como plantilla. Un nombre real le enseña que esto es prosa terminada.
// Con las cifras no se puede hacer lo mismo: si el ejemplo trae un monto,
// el modelo lo copia al mensaje real y el guardrail tiene que rebotarlo
// (vCifras compara contra las cifras autorizadas). Por eso [número de
// cliente] y [monto] siguen siendo huecos, y son los ÚNICOS que quedan.
//
// ── v422 · EL LÉXICO QUE NINGÚN GESTOR USA SALE DE LOS EJEMPLOS ──────
// Cuarenta ejemplos enseñaban frases que Angel marcó en mensajes reales:
// «disculpe lo inoportuno», «una disculpa por interrumpirle», «¿le queda
// bien que pase?», «para no darlo por hecho», «mi registro marca», «yo me
// acomodo a su hora», «recorro esta zona», «¿qué le queda mejor, hoy o
// mañana?». Se reescribió SOLO esa parte de cada uno, con el mismo número
// de frases (medirEjemploIA da lo mismo) y sin tocar lo que enseñan: la
// cortesía sigue en todos —ahora como la dice Angel, disculparse por
// escribirle—, la cifra va como lo que al gestor le aparece y la hora la
// pone el cliente. La lista vive en FRASES_AJENAS_AL_GESTOR (ia-guardrail.js)
// y herramientas/lexico-gestor.mjs falla si un ejemplo vuelve a traer una.
export const EJEMPLOS_FEWSHOT_IA = {
  // ── VISITA HOY ────────────────────────────────────────────────────
  // v316: CORTOS Y SIN CIFRA. Los catorce anteriores median 36-103
  // palabras, todos abrían con identificación completa más número de
  // cuenta, y todos cerraban pidiendo una cantidad. Ese envoltorio es lo
  // que Romero —el gestor con mejor cobranza de la plaza— señaló al leer
  // los mensajes de Angel: que parecían de un bot y por eso nadie los
  // contestaba. Sus propios mensajes a cliente miden 9 y 17 palabras.
  //
  // LA CIFRA VIAJA EN LA FOTO DEL PAX, no en el texto. Ver CIFRA_EN_CHAT.
  // Aquí eso significa que ningún ejemplo nombra dinero: si uno lo
  // hiciera, el modelo lo copiaría por encima de la prohibición del
  // [BRIEF] — siempre gana el ejemplo.
  //
  // Y LA PETICIÓN ES EL ENCUENTRO, no el importe: una hora, un día, un
  // sí o un no. El monto lo pone el gestor del PAX cuando llega.
  //
  // Lo que se conserva es la identificación —quién escribe, de qué
  // empresa, por cuenta de qué banco—: es lo que protege al cliente y al
  // gestor, y lo exige invariantes.mjs. El número de cuenta ya solo sale
  // en el primer contacto (v314), así que no aparece en estos.
  // ── v321 · REESCRITO EN LA VOZ DE ANGEL ──────────────────────────
  // Los quince de la v316-v320 salieron de los mensajes de Romero: 24 a
  // 32 palabras, dos bloques con línea en blanco, saludo pelón sin trato
  // y cierre de una pregunta. Angel dijo que le siguen sonando a robot y
  // mandó uno suyo, que mide 58 palabras, va en UN párrafo corrido y
  // tiene siete movimientos:
  //
  //   saludo con trato y nombre de pila -> presentación -> disculpa por
  //   escribirle -> el motivo dicho llano -> UNA petición -> ponerse a
  //   sus órdenes -> pedirle que confirme
  //
  // Ninguno de esos siete existía aquí. Cuatro estaban PROHIBIDOS por
  // reglas que escribí yo suponiendo cómo escribe él.
  //
  // LO QUE VARÍA ENTRE ELLOS, que es lo que evita los doce clones: la
  // fórmula de la disculpa, cómo se dice el motivo, cómo se pide, y
  // cuáles de los siete movimientos aparecen — hay de cinco y de siete.
  // Miden de 42 a 82 palabras.
  //
  // LOS SIGNOS DE APERTURA (¿) SE CONSERVAN aunque Angel no los teclea.
  // Es una decisión, no un descuido: enseñar puntuación incompleta se
  // contagia a todo lo demás. Se cambia quitándolos de estos doce.
  visita: [
    `"Buenas tardes señorita Yesenia Marlen, soy Ubaldo, de Controla Mx; nosotros vemos la cobranza de Banco Azteca por esta zona. Disculpe que le escriba, hoy traigo su zona y su cuenta trae atraso, ¿me confirma si puede abonar hoy?"`,
    `"Buen día señor Rafael, le escribe Ubaldo, de Controla Mx, cobranza de Banco Azteca. Perdone la molestia, ¿tendría la disposición de un abono hoy y paso a su domicilio?"`,
    `"Buenos días señorita Kenia Judith, mi nombre es Ubaldo y ando con Controla Mx en los créditos de Banco Azteca. Disculpe que le escriba, su cuenta sigue en atraso, ¿a qué hora la encuentro hoy?"`,
    `"Buenas tardes señor Jorge Alberto, soy Ubaldo, gestor de Controla Mx para Banco Azteca por Controla Mx. Una disculpa por escribirle, ¿puedo pasar hoy a su domicilio?"`,
    `"Buen día señor Rafael, le escribe Ubaldo; trabajo en Controla Mx y paso por los créditos de Banco Azteca de por acá. Perdone que le escriba, hoy ando por su rumbo y su cuenta sigue en atraso, ¿puedo pasar a su domicilio? ¿Me haría el favor de confirmarme?"`,
    `"Buenas tardes señorita Yesenia Marlen, soy Ubaldo, de Controla Mx, y atiendo cuentas de Banco Azteca. Disculpe que le escriba a esta hora, es respecto al atraso de su cuenta, ¿tendría la disposición de un abono hoy para pasar a recogerlo? Cualquier duda que tenga me la puede preguntar, ¿me confirma por favor?"`,
    `"Buenos días señor Jorge Alberto, mi nombre es Ubaldo, vengo de Controla Mx, cobranza de Banco Azteca. Una disculpa por escribirle, el motivo de mi mensaje es el atraso que registra su cuenta, ¿podría hacer un abono hoy? Si necesita que le informe algo estoy a su disposición, ¿me hace el favor de confirmarme?"`,
    `"Buenas tardes señorita Kenia Judith, le escribe Ubaldo, gestor de Controla Mx; su crédito es de Banco Azteca. Disculpe la molestia, hoy traigo su zona y su cuenta continúa en atraso, ¿tendría posibilidad de abonar hoy? Con gusto paso a su domicilio o le informo lo que necesite, ¿me confirma?"`,
    `"Buen día señor Rafael, soy Ubaldo, gestor de Controla Mx en los créditos de Banco Azteca. Disculpe la molestia. El motivo de mi mensaje es el atraso de su cuenta y que hoy me toca su rumbo. La cantidad la decide usted, no necesita el total. ¿A qué hora puedo pasar hoy a su domicilio?"`,
    `"Buenas tardes señor Jorge Alberto, mi nombre es Ubaldo, de Controla Mx; su crédito lo dio Banco Azteca y la cobranza la vemos nosotros. Disculpe que le quite un momento. Le escribo respecto a su cuenta, que trae atraso. ¿Tendría la disposición de un abono el día de hoy?"`,
    `"Buenos días señorita Yesenia Marlen, le escribe Ubaldo, de Controla Mx, que atiende la cobranza de Banco Azteca. Perdone la molestia. Le escribo por el atraso que trae su cuenta y porque hoy ando por su colonia. ¿Le sería posible que pase hoy a su domicilio? Cualquier información que necesite se la doy yo mismo."`,
    `"Buen día señorita Kenia Judith, soy Ubaldo, gestor de Controla Mx; el crédito es con Banco Azteca ([número de cliente]). Disculpe que le escriba sin conocerla. El motivo es su cuenta, que aparece con atraso. ¿Tendría la disposición de abonar hoy? Quedo a su disposición para lo que requiera."`
  ],
  // ── VISITA CON CIFRA CAPTURADA (v319) ─────────────────────────────
  // POOL APARTE, y por la misma razón exacta que EJEMPLOS_NOTIF_SIN_MONTO_IA
  // existe — el mismo fallo, en el otro sentido.
  //
  // Allí el prompt prohibía el monto y los ejemplos enseñaban un renglón
  // con hueco de dinero, así que el modelo lo rellenaba: salió "$1" en
  // una notificación real. Aquí, al encender CIFRA_EN_CHAT, la [LEY]
  // ordena ESCRIBIR el monto y catorce de catorce ejemplos enseñaban a
  // no nombrarlo. Gana el ejemplo, como siempre gana el ejemplo — y
  // encima el guardrail rebota el mensaje por monto ausente, así que
  // cada envío se pagaría dos veces.
  //
  // Los seis nombran el dinero UNA vez y no piden cantidad: la cifra es
  // el dato del atraso, no una negociación. La petición sigue siendo el
  // encuentro o el abono, sin importe.
  visitaMonto: [
    `"Buenas tardes señorita Yesenia Marlen, soy Ubaldo, de Controla Mx; nosotros vemos la cobranza de Banco Azteca por esta zona ([número de cliente]). Disculpe que le escriba, el motivo de mi mensaje es su cuenta, que trae [monto] de atraso, ¿tendría la disposición de un abono hoy? No necesita cubrirlo todo, y paso a su domicilio a la hora que me diga, ¿me haría el favor de confirmarme?"`,
    `"Buen día señor Rafael, le escribe Ubaldo, de Controla Mx, cobranza de Banco Azteca. Una disculpa por escribirle, su cuenta registra [monto] en atraso y hoy me corresponde su rumbo, ¿le sería posible abonar algo el día de hoy? ¿me confirma?"`,
    `"Buenos días señorita Kenia Judith, mi nombre es Ubaldo y ando con Controla Mx en los créditos de Banco Azteca. Perdone la molestia, le escribo respecto al atraso de su cuenta, que va en [monto]. ¿A qué hora puedo pasar hoy por su abono? Con gusto le explico cómo está, ¿sería tan amable de confirmarme?"`,
    `"Buenas tardes señor Jorge Alberto, soy Ubaldo, gestor de Controla Mx para Banco Azteca. Disculpe que le tome el tiempo, su atraso es de [monto], ¿a qué hora lo encuentro hoy en su domicilio? Estoy a su disposición para lo que requiera saber."`,
    `"Buen día señorita Yesenia Marlen, le escribe Ubaldo; trabajo en Controla Mx y paso por los créditos de Banco Azteca de por acá. Disculpe la molestia. Le informo cómo lo tengo registrado: su cuenta marca [monto] pendientes a la fecha. ¿Podría hacer un abono hoy? Yo paso a recogerlo."`,
    `"Buenas tardes señor Rafael, soy Ubaldo, de Controla Mx, y atiendo cuentas de Banco Azteca ([número de cliente]). Disculpe que le escriba. Para su información, su atraso registrado va en [monto]. ¿Tendría la disposición de abonar hoy? Si prefiere que primero le detalle cómo se formó, con gusto se lo explico."`
  ],
  // ── v322 · SEGUIMIENTO CON CIFRA ──────────────────────────────────
  // No existía. Con monto capturado, 'seguimiento' se enseñaba con el
  // pool sin cifra y el modelo tenía que inventar dónde meterla — la
  // soldaba a la pregunta: "su pago de 500 ¿ya quedó registrado?".
  // Angel: "al usar una cifra no me gusta que sea muy directo... si no
  // como información, informarle al cliente el monto de atraso actual".
  //
  // LA FORMA QUE ENSEÑAN ESTOS SIETE: la cifra va en frase propia y es un
  // dato del registro —de cuánto es el atraso—, cerrada con punto. La
  // pregunta viene DESPUÉS y no la menciona. Ninguno pone cifra a lo que
  // el cliente va a dar.
  seguimientoMonto: [
    `"Buenas tardes señor Rafael, mi nombre es Ubaldo, vengo de Controla Mx, cobranza de Banco Azteca. Disculpe que le escriba. Le comento cómo lo tengo registrado: su cuenta trae [monto] de atraso a la fecha. No me aparece su pago de esta semana, ¿ya lo realizó? Si ya quedó, me manda el comprobante y con gusto se lo reviso."`,
    `"Buen día señorita Kenia Judith, le escribe Ubaldo, gestor de Controla Mx; su crédito es de Banco Azteca. Una disculpa por escribirle. Para su información, en mi reporte su atraso va en [monto]. Prefiero preguntárselo a usted, ¿ya hizo su pago?"`,
    `"Buenos días señor Jorge Alberto, soy Ubaldo, gestor de Controla Mx para los créditos de Banco Azteca. Perdone la molestia. Le paso el dato de cómo está: hoy su cuenta registra [monto] en atraso. ¿Su pago de esta semana ya quedó? Con un sí o un no me basta."`,
    `"Buenas tardes señorita Yesenia Marlen, mi nombre es Ubaldo, de Controla Mx; su crédito lo dio Banco Azteca y la cobranza la vemos nosotros. Disculpe que le escriba. Lo que yo tengo puede ir atrasado, pero se lo informo tal como lo veo: su atraso aparece en [monto]. ¿Ya realizó su pago? Si necesita que le explique cómo se formó esa cantidad, con gusto se lo detallo."`,
    `"Buen día señor Rafael, le escribe Ubaldo, de Controla Mx, que atiende la cobranza de Banco Azteca. Perdone que le escriba. Su cuenta trae [monto] de atraso según lo que tengo. ¿Ya quedó su pago de esta semana?"`,
    `"Buenas tardes señorita Kenia Judith, soy Ubaldo, gestor de Controla Mx; el crédito es con Banco Azteca. Disculpe la molestia. Le informo el estado de su cuenta: el atraso va en [monto]. No me figura su pago de esta semana, ¿ya lo hizo? Si todavía no, con gusto paso hoy a su domicilio a la hora que me diga."`,
    `"Buenos días señor Jorge Alberto, soy Ubaldo, de Controla Mx; nosotros vemos la cobranza de Banco Azteca por esta zona. Perdone que le tome el tiempo. Como referencia, su atraso registrado es de [monto]. Le escribo para saber si su pago de esta semana ya está hecho, ¿me lo confirma? Si requiere alguna información, estoy a su disposición."`
  ],
  // ── CUANDO YA HUBO TRATO CON ESTA PERSONA (v328/v329) ─────────────
  //
  // POOL APARTE, por la misma razón exacta que existen 'visitaMonto' y
  // EJEMPLOS_NOTIF_SIN_MONTO_IA: el prompt ordenaba una cosa y los
  // ejemplos enseñaban la contraria, y gana el ejemplo. Aquí el bloque
  // de contexto ordena NO escribirlo como primer acercamiento, y treinta
  // de cada cuarenta sorteos le enseñaban un mensaje que abre con la
  // disculpa de quien llega por primera vez y cierra poniéndose a sus
  // órdenes. Medido sobre este mismo pool, antes de partirlo.
  //
  // LOS SEIS TIENEN LA MISMA FORMA, que es lo que vienen a enseñar:
  //   · saludo y quién eres en pocas palabras, sin disculpa de entrada
  //   · se entra por un ángulo que el mensaje anterior no usó
  //   · una salida que abarata contestar: sirve un no, sirve una fecha
  //   · cierran en la petición, no en la cortesía
  //
  // LO QUE NINGUNO HACE, porque es lo único que este mensaje no se puede
  // permitir: contar los mensajes, reprochar el silencio, anunciar que
  // vas a insistir. Si alguno lo hiciera se copiaría, como se copia todo
  // lo que hay aquí dentro.
  //
  // El número de cliente va solo en dos: en este caso la [LEY] lo manda
  // escribir —no consta que haya abierto ninguno— pero enseñarlo en los
  // seis lo vuelve otra vez parte del envoltorio fijo.
  previo: [
    `"Buenas tardes señorita Yesenia Marlen, hoy ando por su colonia y quise avisarle antes de pasar. Le escribe Ubaldo, de Controla Mx, cobranza de Banco Azteca por Controla Mx. Una disculpa por escribirle. No tiene que resolverme nada por mensaje: con que me diga a qué hora la encuentro hoy, yo paso. ¿Le paso a ver en la mañana o en la tarde?"`,
    `"Buen día señor Rafael, su cuenta se puede mover hoy con la cantidad que usted decida; mi nombre es Ubaldo y ando con Controla Mx en los créditos de Banco Azteca ([número de cliente]), y perdone que le escriba. No hace falta el total ni que se desplace, yo paso. Dígame nada más a qué hora lo encuentro hoy."`,
    `"Buenos días señorita Kenia Judith, prefiero preguntárselo yo antes que dejarlo correr una semana más. Soy Ubaldo, gestor de Controla Mx para Banco Azteca. Disculpe que le tome el tiempo. La cantidad la pone usted, del tamaño que le alcance, y yo paso por ella. ¿A qué hora la encuentro hoy?"`,
    `"Buenas tardes señor Jorge Alberto, su crédito ya lleva buena parte cubierta y sería una lástima frenarlo ahora. Le escribe Ubaldo; trabajo en Controla Mx y paso por los créditos de Banco Azteca de por acá. Disculpe que le escriba. Lo que le pido es un movimiento, del tamaño que usted decida. ¿Paso hoy a su domicilio?"`,
    `"Buen día señorita Yesenia Marlen, conmigo no empieza de cero, ya conozco su caso y cómo ha venido pagando. Soy Ubaldo, de Controla Mx, y atiendo cuentas de Banco Azteca. Perdone la molestia. Con una línea suya me basta para organizarme. ¿A qué hora la encuentro hoy?"`,
    `"Buenas tardes señor Rafael, le dejo la vía más fácil que tengo: usted pone la cantidad y yo paso a recogerla; mi nombre es Ubaldo, vengo de Controla Mx, cobranza de Banco Azteca ([número de cliente]). Disculpe que le caiga así. Queda aplicada el mismo día. Con un sí o un día me organizo. ¿Paso hoy?"`,
    // Los dos de banda CORTA. Sin ellos el chip 'Corto' se enseñaba con
    // uno de cuatro frases y salía largo, que es el fallo de longitud que
    // ya ha vuelto por cuatro puertas distintas.
    `"Buen día señorita Kenia Judith, hoy ando por su rumbo y paso por lo que traiga; le escribe Ubaldo, gestor de Controla Mx; su crédito es de Banco Azteca por Controla Mx, y una disculpa por escribirle. Usted pone la cantidad. ¿A qué hora la encuentro?"`,
    `"Buenas tardes señor Jorge Alberto, le escribo antes de armar el recorrido de hoy. Soy Ubaldo y ando esta zona por Controla Mx, para los créditos de Banco Azteca, y perdone que le escriba. ¿A qué hora lo encuentro hoy?"`
  ],
  // ── EL MISMO CASO, CON CIFRA CAPTURADA (v328) ─────────────────────
  // La bifurcación de siempre: con CIFRA_EN_CHAT y monto leído del PAX,
  // la [LEY] ordena ESCRIBIR la cantidad, y un pool que no la nombra le
  // enseña a callarla — el fallo de v319 en el otro sentido, y encima el
  // guardrail rebota el mensaje por monto ausente y se paga dos veces.
  //
  // La cifra va en frase propia, como dato del registro, y la petición
  // viene después sin nombrarla: es la forma que Angel pidió en v322 y
  // no cambia porque el cliente no haya contestado.
  previoMonto: [
    `"Buenas tardes señorita Yesenia Marlen, hoy ando por su colonia y quise avisarle antes de pasar; mi nombre es Ubaldo, de Controla Mx; su crédito lo dio Banco Azteca y la cobranza la vemos nosotros por Controla Mx ([número de cliente]). Una disculpa por escribirle. Le paso el dato tal como lo tengo: su atraso va en [monto]. No tiene que resolverme nada por mensaje, con que me diga a qué hora la encuentro me organizo. ¿Le paso a ver hoy?"`,
    `"Buen día señor Rafael, la cuenta se puede mover hoy con la cantidad que usted decida; le escribe Ubaldo, de Controla Mx, que atiende la cobranza de Banco Azteca. Perdone que le escriba. Se lo pongo con el dato: me aparece [monto] de atraso. No hace falta el total y yo paso a recogerlo. ¿A qué hora lo encuentro hoy?"`,
    `"Buenos días señorita Kenia Judith, le paso cómo va su cuenta antes de organizar el día; soy Ubaldo, gestor de Controla Mx; el crédito es con Banco Azteca. Disculpe que le tome el tiempo. El atraso registrado es de [monto]. Usted decide con cuánto empieza y yo paso por él. ¿A qué hora paso hoy?"`,
    `"Buenas tardes señor Jorge Alberto, ya lleva buena parte del crédito cubierta y sería una lástima frenarlo ahora; soy Ubaldo, de Controla Mx; nosotros vemos la cobranza de Banco Azteca por esta zona. Disculpe que le escriba. A la fecha trae [monto] de atraso. Le pido un movimiento del tamaño que usted decida. ¿Paso hoy a su domicilio?"`,
    `"Buen día señorita Yesenia Marlen, conmigo no empieza de cero, ya conozco su caso; le escribe Ubaldo, de Controla Mx, cobranza de Banco Azteca. Perdone la molestia. Le informo cómo lo tengo: su atraso aparece en [monto]. Con una línea suya me basta para organizar mi día. ¿A qué hora paso hoy?"`,
    `"Buenas tardes señor Rafael, la vía más fácil es que usted ponga la cantidad y yo pase por ella; mi nombre es Ubaldo y ando con Controla Mx en los créditos de Banco Azteca ([número de cliente]). Disculpe que le caiga así. Como referencia, su atraso registrado va en [monto]. Lo que abone queda aplicado el mismo día. ¿Paso hoy?"`,
    // Los dos de banda CORTA. La cifra sigue yendo en frase propia: en
    // dos o tres frases es donde más tienta soldarla a la pregunta, que
    // es justo lo que estos pools existen para no enseñar.
    `"Buen día señorita Kenia Judith, hoy paso por lo que traiga; soy Ubaldo, gestor de Controla Mx para Banco Azteca por Controla Mx, y una disculpa por escribirle. Me aparece [monto] de atraso. ¿A qué hora la encuentro?"`,
    `"Buenas tardes señor Jorge Alberto, le paso cómo va su cuenta; le escribe Ubaldo; trabajo en Controla Mx y paso por los créditos de Banco Azteca de por acá, y perdone que le escriba. Su atraso va en [monto]. ¿Me confirma a qué hora paso hoy?"`
  ],
  // ── TRATO PREVIO SIN AFIRMAR EL ADEUDO (v329) ─────────────────────
  //
  // EL HUECO QUE LA v328 DEJÓ ESCRITO. Los dos pools de arriba afirman
  // que hay atraso, así que 'No sé si ya pagó' quedó fuera y su caso
  // siguió enseñándose con ejemplos de primer contacto. Duró un día: el
  // mensaje del 2-sep a las 2:14 cayó exactamente ahí.
  //
  // MISMA FORMA QUE LOS DE ARRIBA —sin disculpa de entrada, se entra por
  // donde se quedó el asunto, se cierra en la petición— con la premisa
  // de 'seguimiento' intacta: se PREGUNTA si ya pagó, no se da por
  // hecho. Ninguno afirma que deba nada.
  //
  // Y ninguno le devuelve narrado lo que él ya vivió: la nota se nota en
  // por dónde entran, no en una frase que la resuma. Es lo que salió mal
  // en esa captura y lo que se copia si aquí se enseña.
  previoSeg: [
    `"Buenas tardes señorita Yesenia Marlen, vengo a cerrar lo de hoy antes de organizar mi tarde. Soy Ubaldo, de Controla Mx, y atiendo cuentas de Banco Azteca por Controla Mx. Una disculpa por escribirle. ¿Su pago ya quedó o todavía no? Cualquiera de las dos me sirve y con eso me organizo."`,
    `"Buen día señor Rafael, le pregunto directo por su pago de esta semana; mi nombre es Ubaldo, vengo de Controla Mx, cobranza de Banco Azteca. Perdone que le escriba. ¿Ya realizó su pago? Si ya está, con que me avise lo verifico de mi lado y no le quito más tiempo. Y si todavía no, dígame a qué hora paso y ahí lo vemos."`,
    `"Buenos días señorita Kenia Judith, lo que yo tengo puede ir un día atrasado y prefiero preguntárselo a usted. Le escribe Ubaldo, gestor de Controla Mx; su crédito es de Banco Azteca. Disculpe que le tome el tiempo. ¿Ya hizo su pago de esta semana? Con un sí o un no me organizo el resto del día."`,
    `"Buenas tardes señor Jorge Alberto, antes de salir a su rumbo quiero confirmarlo con usted. Soy Ubaldo, de Controla Mx, y atiendo los créditos de Banco Azteca. Perdone que le escriba. ¿Su pago ya quedó hecho? Si no ha podido, no necesita el total: usted pone la cantidad y yo paso por ella."`,
    `"Buen día señorita Yesenia Marlen, le escribo solo para dejarlo claro entre los dos. Mi nombre es Ubaldo, de Controla Mx; su crédito lo dio Banco Azteca y la cobranza la vemos nosotros. Perdone la molestia. ¿Ya pagó esta semana o todavía le falta? Con un sí o un no me organizo el resto del día."`,
    `"Buenas tardes señor Rafael, prefiero cerrarlo hoy y no dejarlo abierto una semana más. Le escribe Ubaldo, de Controla Mx, que atiende la cobranza de Banco Azteca. Disculpe que le caiga así. ¿Ya quedó su pago? Si aún no, con la cantidad que usted decida se mueve y yo paso a recogerla, sin que se desplace."`,
    // Los dos de banda CORTA.
    `"Buen día señorita Kenia Judith, le escribo por el pago de esta semana; soy Ubaldo, gestor de Controla Mx; el crédito es con Banco Azteca por Controla Mx. Una disculpa por escribirle. ¿Ya quedó o paso hoy por él?"`,
    `"Buenas tardes señor Jorge Alberto, solo quiero confirmar su pago. Soy Ubaldo, de Controla Mx; nosotros vemos la cobranza de Banco Azteca por esta zona, y perdone que le escriba. ¿Ya pagó esta semana?"`
  ],
  // La misma premisa con cifra capturada. La cantidad va como dato del
  // registro y en frase propia, nunca dentro de la pregunta: informar de
  // cuánto es el atraso no es afirmar que no pagó, y es la forma que
  // Angel pidió en v322.
  previoSegMonto: [
    `"Buenas tardes señorita Yesenia Marlen, vengo a cerrar lo de hoy antes de organizar mi tarde; le escribe Ubaldo, de Controla Mx, cobranza de Banco Azteca por Controla Mx, y una disculpa por escribirle. Le paso cómo lo tengo registrado: el atraso aparece en [monto]. ¿Su pago ya quedó o todavía no?"`,
    `"Buen día señor Rafael, le pregunto por su pago; mi nombre es Ubaldo y ando con Controla Mx en los créditos de Banco Azteca. Perdone que le escriba. Según lo que tengo, su atraso va en [monto]. ¿Ya realizó su pago? Si ya está, me avisa y lo verifico de mi lado."`,
    `"Buenos días señorita Kenia Judith, lo que yo tengo puede ir un día retrasado y prefiero oírlo de usted; soy Ubaldo, gestor de Controla Mx para Banco Azteca. Disculpe que le tome el tiempo. Para su información, marca [monto] de atraso. ¿Ya hizo su pago de esta semana? Con un sí o un no me organizo."`,
    `"Buenas tardes señor Jorge Alberto, antes de salir a su rumbo quiero confirmarlo con usted; le escribe Ubaldo; trabajo en Controla Mx y paso por los créditos de Banco Azteca de por acá. Disculpe que le escriba. Le comento el dato tal como lo veo: el atraso registrado es de [monto]. ¿Su pago ya quedó hecho? Si no ha podido, la cantidad la pone usted."`,
    `"Buen día señorita Yesenia Marlen, le informo cómo está su cuenta antes de organizar el día; soy Ubaldo, de Controla Mx, y atiendo cuentas de Banco Azteca. Perdone la molestia. Su atraso aparece en [monto]. ¿Ya pagó esta semana o todavía le falta?"`,
    `"Buenas tardes señor Rafael, prefiero cerrarlo hoy y no dejarlo abierto otra semana; mi nombre es Ubaldo, vengo de Controla Mx, cobranza de Banco Azteca. Disculpe que le caiga así. Como referencia, el atraso registrado va en [monto]. ¿Ya quedó su pago? Si aún no, paso yo por lo que traiga."`,
    // Los dos de banda CORTA.
    `"Buen día señorita Kenia Judith, le escribo por el pago de esta semana; le escribe Ubaldo, gestor de Controla Mx; su crédito es de Banco Azteca por Controla Mx, y una disculpa por la molestia. Me aparece [monto] de atraso. ¿Ya quedó o paso hoy por él?"`,
    `"Buenas tardes señor Jorge Alberto, le paso cómo va su cuenta; soy Ubaldo, de Controla Mx, cobranza de Banco Azteca, y perdone que le escriba. El atraso aparece en [monto]. ¿Ya pagó esta semana?"`
  ],
  // ── v321 · MISMA VOZ QUE 'visita' ─────────────────────────────────
  // La premisa no cambia —no se afirma el impago, se PREGUNTA— y lo que
  // se reescribe es el registro: párrafo corrido, trato de cortesía,
  // disculpa por escribir y cierre pidiendo confirmación. Si estos
  // siguieran en el estilo telegrama de la v316, el chip 'no sé si ya
  // pagó' sacaría un registro distinto del de 'visita' sin que nadie lo
  // hubiera pedido — y gana el ejemplo, siempre.
  seguimiento: [
    `"Buenas tardes señor Rafael, mi nombre es Ubaldo, de Controla Mx; su crédito lo dio Banco Azteca y la cobranza la vemos nosotros. Disculpe que le escriba, el motivo de mi mensaje es respecto a su pago de esta semana, ¿ya lo realizó o todavía no? Si ya lo hizo me manda el comprobante y con gusto se lo reviso, ¿me haría el favor de confirmarme?"`,
    `"Buen día señorita Kenia Judith, le escribe Ubaldo, de Controla Mx, que atiende la cobranza de Banco Azteca. Una disculpa por escribirle, no me aparece su pago de esta semana y prefiero preguntárselo a usted, ¿ya quedó? ¿me confirma?"`,
    `"Buenos días señor Jorge Alberto, soy Ubaldo, gestor de Controla Mx; el crédito es con Banco Azteca. Perdone la molestia, es respecto a su pago de esta semana, ¿ya lo hizo? Con un sí o un no me basta, y si aún no, dígame a qué hora paso hoy a su domicilio."`,
    `"Buenas tardes señorita Yesenia Marlen, soy Ubaldo, de Controla Mx; nosotros vemos la cobranza de Banco Azteca por esta zona. Disculpe que le escriba, lo que yo tengo puede ir atrasado así que prefiero preguntarle, ¿ya realizó su pago de esta semana? Si necesita alguna información estoy a su disposición, ¿sería tan amable de confirmarme?"`,
    `"Buen día señor Rafael, le escribe Ubaldo, de Controla Mx, cobranza de Banco Azteca. Disculpe la molestia, ¿su pago de esta semana ya quedó? ¿me confirma?"`,
    `"Buenas tardes señorita Kenia Judith, mi nombre es Ubaldo y ando con Controla Mx en los créditos de Banco Azteca. Perdone que le escriba. El motivo de mi mensaje es su pago de esta semana, que no me aparece registrado. ¿Ya lo realizó? Si todavía no, con gusto paso hoy a su domicilio a la hora que me diga."`,
    `"Buenos días señor Jorge Alberto, soy Ubaldo, gestor de Controla Mx para Banco Azteca. Perdone que le tome el tiempo. Le escribo para saber si su pago de esta semana ya está hecho. ¿Me lo confirma? Si requiere que le explique cómo va su cuenta, estoy a su disposición."`
  ],
  // ── NOTIFICACIÓN FORMAL ───────────────────────────────────────────
  // Registro de documento. Cada una expone un beneficio distinto de
  // regularizar; ninguna anuncia demanda, embargo ni despacho, y el único
  // plazo que aparece es el de la autorización del PAX, que sí vence.
  notificacion: [
    `"NOTIFICACIÓN DE ADEUDO VENCIDO\nC. Kenia Judith Ruvalcaba Hernández\nPresente.\n\nPor este medio le informo que su crédito con Banco Azteca ([número de cliente]) registra un saldo vencido y exigible de [monto].\nLa cantidad señalada cuenta con autorización para cubrirse dentro de las próximas 24 horas; concluido ese término la autorización se pierde y tendría que solicitarse nuevamente, sin garantía de los mismos términos.\nCubrirla deja su cuenta al corriente y concluye el seguimiento por este asunto.\nSolicito su respuesta el día de hoy, indicando la cantidad con la que cubrirá el adeudo.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"AVISO DE SALDO VENCIDO Y EXIGIBLE\nC. Jorge Alberto Yáñez Espinoza\nPresente.\n\nSu cuenta con Banco Azteca ([número de cliente]) mantiene a la fecha un saldo vencido de [monto], sin que se haya recibido el pago correspondiente.\nEl interés se calcula sobre el saldo insoluto, por lo que cualquier cantidad que cubra reduce la base sobre la cual se sigue generando.\nUna vez cubierto el adeudo, la cuenta deja de figurar en gestión de cobranza.\nQuedo a la espera de su indicación el día de hoy sobre el monto a cubrir.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"NOTIFICACIÓN DE CUENTA EN ATRASO\nC. Rafael Contreras González\nPresente.\n\nLe comunico que su crédito con Banco Azteca ([número de cliente]) se encuentra vencido y exigible por [monto], correspondiente a [semanas] parcialidades no cubiertas.\nSu cuenta se encuentra asignada al suscrito para su atención y seguimiento, y en esa calidad quedo a sus órdenes para apoyarle a regularizarla.\nEl abono que realice queda registrado el mismo día y se le confirma su aplicación.\nLe solicito comunicar hoy la cantidad con la que dará cumplimiento.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"AVISO DE ADEUDO PENDIENTE\nC. Kenia Judith Ruvalcaba Hernández\nPresente.\n\nSu crédito con Banco Azteca ([número de cliente]) presenta un adeudo vencido de [monto] a la fecha del presente.\nNo se requiere cubrir la totalidad para iniciar la regularización; la cantidad la determina usted conforme a su posibilidad.\nA mayor abono, menor el saldo sobre el que continúan calculándose los intereses ordinarios y moratorios.\nSolicito su respuesta el día de hoy con el importe correspondiente y el horario en que puede recibir la visita.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"NOTIFICACIÓN DE SALDO EN MORA\nC. Jorge Alberto Yáñez Espinoza\nPresente.\n\nLe informo que su crédito con Banco Azteca ([número de cliente]) presenta un saldo vencido de [monto] a la fecha.\nDe acuerdo con el registro de su cuenta, el plan pactado se encuentra avanzado en su mayor parte; regularizar lo pendiente permite concluirlo conforme a lo convenido.\nUna vez cubierto el adeudo, la cuenta deja de figurar en gestión de cobranza.\nQuedo al pendiente de su respuesta el día de hoy.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"NOTIFICACIÓN DE CUENTA VENCIDA\nC. Rafael Contreras González\nPresente.\n\nPor este conducto le comunico que su crédito con Banco Azteca ([número de cliente]) se encuentra vencido y exigible por la cantidad de [monto].\nEl adeudo se mantiene reportado ante las Sociedades de Información Crediticia mientras no se regularice; cubrirlo restituye su historial de pagos.\nMe encuentro disponible en el teléfono que aparece al pie para su aplicación inmediata.\nLe solicito indicar hoy el importe con el que cubrirá el adeudo.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    // ── BANDA CORTA — 2 a 3 renglones de cuerpo ──────────────────────
    `"NOTIFICACIÓN DE ADEUDO VENCIDO\nC. Rafael Contreras González\nPresente.\n\nLe informo que su crédito con Banco Azteca ([número de cliente]) registra un saldo vencido y exigible de [monto].\nSolicito su respuesta el día de hoy con el importe que cubrirá.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"AVISO DE CUENTA VENCIDA\nC. Kenia Judith Ruvalcaba Hernández\nPresente.\n\nSu crédito con Banco Azteca ([número de cliente]) presenta un adeudo vencido de [monto], correspondiente a [semanas] parcialidades no cubiertas.\nQuedo a la espera de su indicación hoy sobre la cantidad y el medio.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    // ── BANDA LARGA — 8 a 12 renglones de cuerpo ─────────────────────
    `"NOTIFICACIÓN DE ADEUDO VENCIDO Y EXIGIBLE\nC. Jorge Alberto Yáñez Espinoza\nPresente.\n\nPor este conducto le comunico que su crédito con Banco Azteca ([número de cliente]) se encuentra vencido y exigible por la cantidad de [monto].\nDicho importe corresponde a [semanas] parcialidades no cubiertas conforme al plan de pagos convenido.\nDe acuerdo con el registro de su cuenta, el plan se encuentra avanzado en su mayor parte, por lo que lo pendiente representa una fracción de lo ya cumplido.\nRegularizar la cuenta permite concluirlo en los términos originalmente pactados.\nUna vez cubierto el adeudo, su cuenta deja de figurar en gestión de cobranza y concluye el seguimiento por este asunto.\nNo se requiere cubrir la totalidad para iniciar la regularización: la cantidad la determina usted conforme a su posibilidad.\nEl abono que realice queda registrado el mismo día y se le confirma su aplicación, sin necesidad de acudir a sucursal.\nMe encuentro disponible en el teléfono que aparece al pie para atenderlo directamente.\nLe solicito indicar hoy el importe con el que dará cumplimiento y el horario en que puede recibir la visita.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"NOTIFICACIÓN DE CUENTA EN ATRASO\nC. Rafael Contreras González\nPresente.\n\nLe comunico que su crédito con Banco Azteca ([número de cliente]) se encuentra vencido y exigible por [monto].\nEl importe corresponde a las parcialidades pendientes a la fecha del presente, sin que se haya recibido el pago respectivo.\nEl adeudo se mantiene reportado ante las Sociedades de Información Crediticia mientras no se regularice.\nCubrirlo restituye su historial de pagos y lo mantiene como sujeto de crédito ante la institución.\nSu cuenta permanece asignada al suscrito, quien acude a su domicilio a recibir el abono que usted determine.\nLa cantidad con la que inicie la regularización queda a su determinación.\nLo que abone se aplica el mismo día y se le confirma en el momento.\nQuedo a sus órdenes en el teléfono señalado al pie de este aviso.\nSolicito su respuesta el día de hoy, indicando la cantidad con la que cubrirá el adeudo.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`
  ],
  // 'ultima' NO la ofrece la pantalla Mensaje desde v297, pero el CENTRO
  // DE ENVÍO sí: su selector recorre ETAPAS_IA, que la conserva. Quitar
  // estos ejemplos dejó a la tanda enseñando los de 'seguimiento' —lo cazó
  // el arnés—. Se quedan mientras esa pantalla la siga ofreciendo.
  ultima: [
    `"Buen día, Kenia Judith Ruvalcaba Hernández. Le escribe Ubaldo; trabajo en Controla Mx y paso por los créditos de Banco Azteca de por acá ([número de cliente]).\n\nSu cuenta continúa sin regularizarse: [semanas] semanas, [monto].\n\nQuiero resolverlo con usted hoy. Dígame hoy con qué cantidad entra."`,
    `"Jorge Alberto Yáñez Espinoza, buenas tardes. Soy Ubaldo, de Controla Mx, y atiendo cuentas de Banco Azteca ([número de cliente]).\n\nEn mi reporte su cuenta sigue vencida, por [monto].\n\nHoy ando por su rumbo.\n\nNecesito su respuesta hoy: ¿de qué cantidad hablamos?"`,
    `"Mi nombre es Ubaldo, vengo de Controla Mx, cobranza de Banco Azteca ([número de cliente]).\n\nSu cuenta permanece vencida por [monto], correspondiente a [semanas] semanas.\n\nUsted lleva recorrida la mayor parte del plan; concluirlo conforme a lo pactado depende de regularizar lo pendiente.\n\nCubierto el adeudo, su cuenta deja de figurar en gestión y se terminan las notificaciones.\n\nDígame hoy qué cantidad puede cubrir y a qué hora lo encuentro."`,
    // Banda corta: la tanda la pide y no había ninguno de 3 párrafos.
    `"Jorge Alberto Yáñez Espinoza, le escribe Ubaldo, gestor de Controla Mx; su crédito es de Banco Azteca ([número de cliente]): su cuenta continúa sin regularizarse, [monto].\n\nNecesito su respuesta hoy con la cantidad que va a cubrir."`,
    `"Kenia Judith Ruvalcaba Hernández, soy Ubaldo, gestor de Controla Mx para los créditos de Banco Azteca ([número de cliente]).\n\nSu cuenta sigue vencida por [monto]. Dígame hoy con qué cantidad entra."`,
    // Banda corta en el registro de quien busca. Sigue siendo la etapa
    // más seria de las tres, así que la puerta de salida es más estrecha
    // que en 'visita' — pero sigue existiendo: se pide una respuesta,
    // no se apila urgencia.
    `"Rafael Contreras González, mi nombre es Ubaldo, de Controla Mx; su crédito lo dio Banco Azteca y la cobranza la vemos nosotros ([número de cliente]).\n\nSu cuenta sigue sin regularizarse: [monto]. Lo he estado buscando porque quiero ayudarle a ponerse al corriente.\n\n¿Qué día lo vemos?"`,
    `"Buen día, Jorge Alberto Yáñez Espinoza. Le escribe Ubaldo, de Controla Mx, que atiende la cobranza de Banco Azteca ([número de cliente]).\n\nSu cuenta continúa vencida por [monto] y sigo sin poder localizarlo. Dígame hoy con qué cantidad entra y lo dejamos andando."`
  ]
};

// ── LA NOTIFICACIÓN CUANDO NO HAY CIFRA AUTORIZADA ──────────────────
// Los tres ejemplos de notificación construyen la frase central sobre
// "saldo vencido y exigible de [monto]". Si el mensaje va SIN cifras, al
// modelo se le enseña un documento cuyo renglón principal es un hueco de
// dinero, y lo rellena: así salió "$1" en una notificación real.
//
// El [BRIEF] decía "PROHIBIDO mencionar cualquier monto" en la misma
// petición. Ganó el ejemplo, como siempre gana el ejemplo. Por eso no se
// arregla con otra prohibición: se cambia lo que se le enseña.
//
// Estos dos dicen exactamente lo mismo sin nombrar una cantidad, anclando
// en el día de pago y en la situación de la cuenta.
export const EJEMPLOS_NOTIF_SIN_MONTO_IA = [
  // Sin monto autorizado no hay oferta que venza: PROHIBIDO cualquier
  // plazo. Es la diferencia entera con la terna de arriba, y por eso son
  // un pool aparte y no una variante.
  `"NOTIFICACIÓN DE ADEUDO VENCIDO\nC. Kenia Judith Ruvalcaba Hernández\nPresente.\n\nPor este medio le informo que su crédito con Banco Azteca ([número de cliente]) se encuentra vencido y exigible.\nMientras el adeudo permanezca en esta situación continúan generándose intereses moratorios y su historial se mantiene reportado ante las Sociedades de Información Crediticia.\nLe solicito indicar hoy con qué cantidad iniciará la regularización.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
  `"AVISO DE CUENTA VENCIDA\nC. Jorge Alberto Yáñez Espinoza\nPresente.\n\nSu cuenta con Banco Azteca ([número de cliente]) registra atraso a la fecha, sin que se haya recibido el pago correspondiente.\nRegularizarla detiene la generación de intereses moratorios y restituye su historial de pagos.\nExisten alternativas para ponerla al corriente y con gusto se las explico en el teléfono que aparece al pie.\nLe solicito comunicar hoy la cantidad con la que dará cumplimiento.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
  // BANDA LARGA. Los dos anteriores miden 3 y 4 renglones de cuerpo, así
  // que "Detallado" sin monto autorizado se quedaba sin ejemplo de su
  // tamaño. Sin oferta capturada NO hay plazo que mencionar: es la única
  // diferencia con la terna con monto, y por eso son pools separados.
  `"NOTIFICACIÓN DE ADEUDO VENCIDO\nC. Rafael Contreras González\nPresente.\n\nPor este conducto le informo que su crédito con Banco Azteca ([número de cliente]) se encuentra vencido y exigible.\nEl adeudo corresponde a las parcialidades no cubiertas conforme al plan de pagos convenido.\nDe acuerdo con el registro de su cuenta, el plan se encuentra avanzado en su mayor parte, por lo que lo pendiente representa una fracción de lo ya cumplido.\nRegularizarlo permite concluirlo en los términos originalmente pactados.\nUna vez cubierto, su cuenta deja de figurar en gestión de cobranza y concluye el seguimiento por este asunto.\nNo se requiere cubrir la totalidad para iniciar la regularización: la cantidad la determina usted conforme a su posibilidad.\nLo que abone queda registrado el mismo día y se le confirma su aplicación, sin necesidad de acudir a sucursal.\nMe encuentro disponible en el teléfono que aparece al pie.\nLe solicito indicar hoy el importe con el que dará cumplimiento.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`
];

// EJEMPLOS LARGOS — uno por situación, de 8 a 10 líneas, para que el
// modelo vea la longitud que se le está pidiendo en vez de leerla.
//
// Escritos con el mismo criterio que los cortos: aperturas distintas entre
// sí, cero fórmulas prohibidas, cero cifras inventadas, y las líneas de
// más aportan IDEAS (reconocimiento, beneficio, salida, facilidad) y no
// palabras sobre lo mismo. Lo que un mensaje largo NO puede ser es un
// mensaje corto estirado.
export const EJEMPLOS_FEWSHOT_LARGOS_IA = {
  // ── v322 · SEGUIMIENTO TAMBIÉN VUELVE AL POOL LARGO ───────────────
  // Mismo motivo que 'visita': al subir el techo a 'detallado' la banda
  // volvió a existir y estaba vacía, así que el chip enseñaba un ejemplo
  // de 3 frases. Estos cuatro NO afirman el impago —siguen preguntando— y
  // lo que estiran es la salida que se le ofrece, no la sospecha.
  seguimiento: [
    `"Buenas tardes señor Rafael, soy Ubaldo, de Controla Mx, y atiendo cuentas de Banco Azteca. Disculpe la molestia. Le escribo respecto a su pago de esta semana, que no me aparece registrado. Le aclaro que lo que yo tengo puede ir un día o dos atrasado, por eso prefiero preguntárselo a usted. ¿Ya lo realizó? Si ya quedó, me manda el comprobante y yo lo aplico de mi lado sin que usted tenga que hacer nada más. Y si todavía no, con gusto paso hoy a su domicilio a la hora que me diga. ¿Me haría el favor de confirmarme?"`,
    `"Buen día señorita Kenia Judith, mi nombre es Ubaldo, vengo de Controla Mx, cobranza de Banco Azteca. Una disculpa por escribirle. El motivo de mi mensaje es saber si su pago de esta semana ya está hecho. Se lo pregunto porque no me figura, no porque dé por sentado que no lo hizo. Con un sí o un no me basta y no le quito más tiempo. Si resulta que aún no, no necesita reunir el total: usted pone la cantidad y yo paso a recogerla. ¿me confirma?"`,
    `"Buenos días señor Jorge Alberto, le escribe Ubaldo, gestor de Controla Mx; su crédito es de Banco Azteca. Perdone que le tome el tiempo. Le escribo para preguntarle por su pago de esta semana, que no me aparece capturado todavía. Puede ser que ya lo haya hecho y que a mí no me haya bajado, pasa seguido. ¿Ya quedó? Si lo tiene, con la foto del comprobante lo dejo aclarado hoy mismo. Si aún no, dígame a qué hora paso y ahí lo vemos. Quedo pendiente de lo que me diga."`,
    `"Buenas tardes señorita Yesenia Marlen, soy Ubaldo, gestor de Controla Mx para los créditos de Banco Azteca. Disculpe que le escriba a esta hora. Es respecto a su pago de esta semana: no me consta si ya lo hizo, y prefiero preguntárselo directo. ¿Ya lo realizó? Si ya está, no tiene que hacer nada más que avisarme y yo lo verifico. Si no ha podido, hoy puedo pasar por lo que usted pueda, sin trámite de por medio. ¿Sería tan amable de confirmarme?"`
  ],
  // ── v322 · VISITA VUELVE AL POOL LARGO ────────────────────────────
  // Se habían retirado en v316 porque la banda larga era inalcanzable y
  // porque "los seis nombraban monto y pedían cantidad". Al subir el
  // techo a 'detallado' la banda vuelve a existir, y sin ejemplos largos
  // el chip Detallado enseñaría un ejemplo de 3 frases — que es justo el
  // fallo que Angel reportó.
  //
  // Estos tres NO nombran monto ni piden cantidad: lo que estiran son los
  // movimientos que su registro ya tiene —la disponibilidad, la
  // explicación de cómo va la cuenta, la facilidad de que él ponga la
  // cantidad—, no la misma idea repetida.
  visita: [
    `"Buenas tardes señorita Yesenia Marlen, mi nombre es Ubaldo, de Controla Mx; su crédito lo dio Banco Azteca y la cobranza la vemos nosotros. Disculpe que le escriba, el motivo es respecto a su cuenta, que trae atraso, y hoy me corresponde andar por su sector. Le comento que no necesita reunir el total para que la visita le sirva: la cantidad la pone usted, según lo que le alcance hoy. ¿Tendría la disposición de un abono el día de hoy? Yo paso a su domicilio a la hora que usted me indique, y si prefiere que primero le explique cómo va su cuenta, con gusto se lo detallo por aquí mismo. ¿Me haría el favor de confirmarme?"`,
    `"Buen día señor Rafael, le escribe Ubaldo, de Controla Mx, que atiende la cobranza de Banco Azteca. Perdone la molestia. Le escribo porque su cuenta continúa en atraso y prefiero tratarlo directo con usted antes que dejar pasar más semanas. Conmigo no empieza de cero: ya conozco su caso y sé cómo ha venido pagando. Lo que le pido hoy es un movimiento, del tamaño que usted pueda, no la totalidad. ¿Le sería posible que pase hoy a su domicilio? Cualquier información que necesite sobre su cuenta se la doy yo mismo, ¿sería tan amable de confirmarme la hora?"`,
    `"Buenos días señor Jorge Alberto, soy Ubaldo, gestor de Controla Mx; el crédito es con Banco Azteca. Perdone que le tome el tiempo. El motivo de mi mensaje es el atraso que registra su cuenta y que hoy traigo su colonia en ruta. Le anticipo que esto se resuelve más fácil de lo que parece: usted decide con cuánto empieza y yo paso a recogerlo, sin trámite ni firma de por medio. También le sirve para cerrar este pendiente de una vez. ¿Podría hacer un abono hoy? Estoy a su disposición para lo que requiera saber, ¿me hace el favor de confirmarme?"`,
    `"Buenas tardes señorita Kenia Judith, soy Ubaldo, de Controla Mx; nosotros vemos la cobranza de Banco Azteca por esta zona. Disculpe la molestia de escribirle. Le comento el motivo: su cuenta trae atraso y hoy me corresponde su zona en ruta. Sé que no siempre se puede, por eso no le pido el total ni una fecha firmada; con que empiece hoy con lo que tenga a la mano, ya cambia. Yo paso a su domicilio a la hora que me diga. Si prefiere que antes le explique cómo va su cuenta y qué le queda por delante, con gusto se lo detallo aquí mismo. ¿Me haría el favor de confirmarme si hoy se puede?"`
  ],
  // ── TRATO PREVIO, BANDA LARGA (v328) ──────────────────────────────
  // Si el chip Detallado cae en el caso de silencio y este pool no
  // existe, el selector enseña uno de cuatro frases y el mensaje sale
  // corto: es el fallo de longitud que ya volvió por cuatro puertas.
  //
  // LO QUE ESTIRAN es la salida y la facilidad de contestar. NO estiran
  // el motivo ni lo repiten con otras palabras — a quien no contestó, el
  // mismo argumento otra vez y más largo es exactamente lo que ya no lo
  // movió. Ninguno cuenta mensajes, reprocha el silencio ni anuncia que
  // se va a insistir.
  previo: [
    `"Buenas tardes señorita Yesenia Marlen, hoy me toca andar por su colonia y quise avisarle antes de pasar. Le escribe Ubaldo, de Controla Mx, cobranza de Banco Azteca por Controla Mx. Disculpe que le tome el tiempo. No hace falta que me resuelva nada por aquí ni que reúna una cantidad en particular: usted decide con cuánto empieza y yo paso a recogerlo. Hoy traigo su colonia en ruta y paso a la hora que me diga. ¿A qué hora la encuentro hoy?"`,
    `"Buen día señor Rafael, su cuenta se puede mover con la cantidad que usted decida y por eso le escribo directo. Mi nombre es Ubaldo y ando con Controla Mx en los créditos de Banco Azteca ([número de cliente]). Disculpe que le escriba. No necesita el total, no hay trámite y no tiene que desplazarse a ningún lado, porque paso yo. Lo que se abone queda aplicado el mismo día y se lo confirmo en el momento. Conmigo tampoco empieza de cero, ya conozco cómo ha venido llevando su crédito. Con que me diga una hora me organizo el resto del día alrededor de eso. ¿A qué hora lo encuentro hoy?"`,
    `"Buenos días señorita Kenia Judith, prefiero preguntárselo yo antes que dejar correr otra semana. Soy Ubaldo, gestor de Controla Mx para Banco Azteca. Perdone la molestia. Su crédito ya lleva buena parte cubierta y frenarlo ahora sería una lástima, cuando está más cerca de terminar que de empezar. Lo que le propongo es sencillo: usted pone la cantidad, del tamaño que le alcance, y yo me encargo de lo demás. ¿A qué hora paso hoy por ella?"`,
    `"Buenas tardes señor Jorge Alberto, le pongo la vía más fácil que tengo. Le escribe Ubaldo; trabajo en Controla Mx y paso por los créditos de Banco Azteca de por acá. Disculpe que le caiga así. Usted decide la cantidad, yo paso a su domicilio por ella y queda registrada el mismo día, y usted no tiene que moverse de su casa. Así además se cierra este pendiente sin más vueltas. No le pido que se comprometa a nada por mensaje: con una hora me basta para organizarme. ¿A qué hora lo encuentro hoy?"`
  ],
  previoMonto: [
    `"Buenas tardes señorita Yesenia Marlen, hoy me toca andar por su colonia y quise avisarle antes de pasar. Soy Ubaldo, de Controla Mx, y atiendo cuentas de Banco Azteca por Controla Mx ([número de cliente]). Disculpe que le tome el tiempo. Le paso el dato tal como lo tengo: su atraso va en [monto]. No tiene que resolverme nada por aquí ni reunir una cantidad en particular, usted decide con cuánto empieza y yo paso a recogerlo. ¿Le paso a ver hoy?"`,
    `"Buen día señor Rafael, la cuenta se mueve con la cantidad que usted disponga y por eso le escribo directo; mi nombre es Ubaldo, vengo de Controla Mx, cobranza de Banco Azteca. Disculpe la molestia. Me aparece [monto] de atraso a la fecha. Es sin trámite y sin que se desplace, porque paso yo. Lo que abone queda aplicado el mismo día y se lo confirmo en el momento. Conmigo tampoco empieza de cero, ya conozco cómo ha venido llevando su crédito. ¿A qué hora lo encuentro hoy?"`,
    `"Buenos días señorita Kenia Judith, prefiero preguntárselo yo antes que dejar correr otra semana. Le escribe Ubaldo, gestor de Controla Mx; su crédito es de Banco Azteca. Perdone la molestia. Para su información, el atraso registrado es de [monto]. Su crédito ya lleva buena parte cubierta y está más cerca de terminar que de empezar, así que frenarlo ahora sería una lástima. Lo que le propongo es sencillo: usted pone la cantidad y yo me encargo de lo demás. ¿A qué hora paso hoy?"`,
    `"Buenas tardes señor Jorge Alberto, le pongo la vía más fácil que hay; soy Ubaldo, gestor de Controla Mx para los créditos de Banco Azteca. Disculpe que le caiga así. Le informo cómo lo tengo registrado: su cuenta trae [monto] de atraso. Usted decide la cantidad, yo paso a su domicilio por ella y queda registrada el mismo día, sin que usted se mueva de su domicilio. Así además se cierra este pendiente sin más vueltas. No le pido que se comprometa a nada por mensaje, con una hora me basta. ¿A qué hora lo encuentro hoy?"`
  ],
  // La banda larga de la premisa que NO afirma. Lo que estiran es la
  // salida y la facilidad de contestar; la pregunta sigue siendo una y
  // sigue sin dar el impago por hecho.
  previoSeg: [
    `"Buenas tardes señorita Yesenia Marlen, le escribo para cerrar lo de hoy antes de organizar mi tarde. Mi nombre es Ubaldo, de Controla Mx; su crédito lo dio Banco Azteca y la cobranza la vemos nosotros por Controla Mx. Disculpe que le tome el tiempo. ¿Su pago de esta semana ya quedó hecho? Se lo pregunto porque no me figura todavía, y lo que yo tengo puede ir un día o dos atrasado, así que prefiero oírlo de usted. Si ya está, con que me avise lo verifico yo y no le quito más tiempo. Y si no ha podido, no necesita reunir el total: usted pone la cantidad y yo paso por ella. ¿Qué me dice?"`,
    `"Buen día señor Rafael, prefiero preguntárselo directo a usted. Le escribe Ubaldo, de Controla Mx, que atiende la cobranza de Banco Azteca. Perdone la molestia. ¿Ya realizó su pago? Puede ser que lo haya hecho y a mí no me haya bajado todavía, pasa seguido. Si lo tiene, con la foto del comprobante lo dejo aclarado hoy mismo y de mi lado. Si aún no, dígame a qué hora paso y ahí lo vemos, sin que tenga que ir a ningún lado. Quedo pendiente de lo que me diga."`,
    `"Buenos días señorita Kenia Judith, prefiero cerrarlo hoy y no dejarlo abierto otra semana. Soy Ubaldo, gestor de Controla Mx; el crédito es con Banco Azteca. Perdone la molestia. ¿Ya hizo su pago de esta semana o todavía le falta? Con un sí o un no me basta para organizar el resto del día. Si resulta que aún no, la cantidad la decide usted, del tamaño que le alcance, y yo me encargo de lo demás. ¿Cómo lo dejamos?"`,
    `"Buenas tardes señor Jorge Alberto, antes de salir a su rumbo quiero confirmarlo con usted y no suponerlo. Soy Ubaldo, de Controla Mx; nosotros vemos la cobranza de Banco Azteca por esta zona. Disculpe que le caiga así. ¿Su pago ya quedó realizado? Si ya está, me avisa y lo verifico de mi lado sin que usted haga nada más. Y si no ha podido, con la cantidad que usted decida se mueve la cuenta y queda aplicada el mismo día. Yo paso a su domicilio por ella. ¿A qué hora lo encuentro?"`
  ],
  previoSegMonto: [
    `"Buenas tardes señorita Yesenia Marlen, le escribo para cerrar lo de hoy antes de organizar mi tarde. Le escribe Ubaldo, de Controla Mx, cobranza de Banco Azteca por Controla Mx. Disculpe que le tome el tiempo. Le paso cómo lo tengo registrado: el atraso aparece en [monto] a la fecha. ¿Su pago ya quedó hecho? Se lo pregunto porque no me figura y lo que yo tengo puede ir un día atrasado. Si no ha podido, no necesita el total: usted pone la cantidad y yo paso por ella. ¿Qué me dice?"`,
    `"Buen día señor Rafael, prefiero preguntárselo directo a usted; mi nombre es Ubaldo y ando con Controla Mx en los créditos de Banco Azteca. Perdone la molestia. Según lo que tengo, su atraso va en [monto]. ¿Ya realizó su pago? Puede ser que lo haya hecho y a mí no me haya bajado, pasa seguido. Si lo tiene, con la foto del comprobante lo dejo aclarado hoy mismo. Si aún no, dígame a qué hora paso y ahí lo vemos."`,
    `"Buenos días señorita Kenia Judith, prefiero cerrarlo hoy y no dejarlo abierto otra semana. Soy Ubaldo, gestor de Controla Mx para Banco Azteca. Perdone la molestia. Para su información, me aparece [monto] de atraso. ¿Ya hizo su pago de esta semana o todavía le falta? Con un sí o un no me organizo el resto del día. Y si aún no, la cantidad la decide usted y yo me encargo de lo demás. ¿A qué hora paso hoy?"`,
    `"Buenas tardes señor Jorge Alberto, antes de salir a su rumbo quiero confirmarlo con usted y no suponerlo. Le escribe Ubaldo; trabajo en Controla Mx y paso por los créditos de Banco Azteca de por acá. Disculpe que le caiga así. Le comento el dato tal como lo veo: el atraso registrado es de [monto]. ¿Su pago ya quedó realizado? Si ya está, me avisa y lo verifico de mi lado. Y si no ha podido, con la cantidad que usted disponga se mueve y queda aplicada el mismo día. ¿A qué hora lo encuentro?"`
  ],
  // pedir: dejarlos aquí sería texto inalcanzable, y ejemplos-alcanzables
  // lo avisa. Además los seis nombraban monto y pedían cantidad, las dos
  // cosas que la v316 quita.
  //
  // El motivo de fondo, para que nadie los reponga: sin cifra y sin
  // petición de dinero, un mensaje de diez renglones no tiene qué decir.
  // Se rellena repitiendo la misma idea con otras palabras — que es
  // exactamente el fallo que el comentario viejo de este pool describía.
  //
  // 'ultima' se queda: la sirve el centro de envío por ETAPAS_IA, que no
  // pasa por el árbitro de situaciones y conserva sus bandas.
  ultima: [
    `"Rafael Contreras González, soy Ubaldo, de Controla Mx, y atiendo cuentas de Banco Azteca ([número de cliente]).\n\nSu cuenta continúa sin regularizarse: [semanas] semanas, [monto].\n\nSe lo planteo tal cual está, sin adornos y sin alarmarlo: es la situación de hoy.\n\nY se lo planteo porque soy yo quien pasa por aquí y puede ayudarle a resolverlo.\n\nUsted lleva recorrida la mayor parte del plan; ese avance es lo que no conviene perder a estas alturas.\n\nNo hace falta el total: con un abono se detiene el crecimiento del adeudo.\n\nLo que aplique hoy queda registrado el mismo día y se lo confirmo.\n\nNecesito su respuesta el día de hoy: dígame con qué cantidad entra."`
  ]
};


/**
 * De un grupo de ejemplos, prefiere los que MIDEN lo que se está pidiendo.
 *
 * La bandera de "largo" resolvía el caso grueso, pero dentro de un mismo
 * grupo los ejemplos no miden igual: entre los cortos de "promesa" hay uno
 * de 6 líneas, y mostrarlo cuando se pidieron 2 a 3 reproduce en pequeño
 * el mismo problema. Se leen los números del propio texto de la
 * instrucción ("2 a 3 líneas") para no repetirlos aquí y que no se
 * desincronicen.
 *
 * Si ninguno cae en el rango se toma el más cercano — nunca se devuelve
 * vacío.
 */
/**
 * Cuántas unidades mide un ejemplo.
 *
 * EN UN DOCUMENTO NO SIRVEN LOS PÁRRAFOS. Una notificación solo lleva
 * línea en blanco después de "Presente." y antes de "Atentamente", así
 * que TODAS cuentan cuatro párrafos midan lo que midan: el cuerpo es un
 * bloque sin líneas en blanco dentro. Contando párrafos, el selector no
 * podía distinguir una de dos renglones de una de nueve, y la
 * notificación salía siempre del mismo largo.
 *
 * En documento se cuentan los renglones del CUERPO —lo que va entre
 * "Presente." y "Atentamente"—, que es la unidad que de verdad crece.
 */
// Se EXPORTA desde v321. invariantes.mjs llevaba su propia copia de
// esta medida y no se actualizó al pasar la cadencia a un párrafo: la
// herramienta seguía midiendo por renglones y reportaba 1 para los doce
// ejemplos nuevos mientras el motor ya medía frases. Lógica duplicada
// divergiendo, que es justo lo que este proyecto tiene prohibido.
export function medirEjemploIA(t){ return _medirEjemploIA(t); }
function _medirEjemploIA(t){
  const doc = /\nPresente\.?\n/.test(t) && /\nAtentamente/.test(t);
  if(doc){
    const cuerpo = t.split(/\nPresente\.?\n/)[1] || '';
    return cuerpo.split(/\nAtentamente/)[0].split('\n').filter(l=>l.trim()).length;
  }
  // ── UN POOL SIN LINEAS EN BLANCO MEDIA 1 ENTERO ──────────────────
  // Contar parrafos es correcto para los ejemplos de COBRANZA, que van
  // separados por linea en blanco. Los de NEGOCIACION no llevan ninguna:
  // van renglon tras renglon. Los nueve median 1, asi que ni el filtro
  // exacto ni el de margen encontraban nada nunca y todo caia al respaldo
  // del "mas cercano" — donde los nueve empatan. Resultado medido: pedir
  // corto, normal o detallado devolvia EXACTAMENTE la misma mezcla de
  // ejemplos de 4, 7 y 8 lineas.
  //
  // O sea: el argumento extensionInstr de obtenerEjemploFewShotNegociacionIA
  // no hacia nada, ni por el servidor ni por el telefono. Su propio
  // comentario dice "se elige el patron que MIDE lo que se esta pidiendo".
  //
  // Si no hay una sola linea en blanco, la unidad del ejemplo es el
  // renglon. No cambia nada para los pools que si las llevan.
  const parrafos = t.trim().split(/\n\s*\n/).length;
  if(parrafos > 1) return parrafos;
  const renglones = t.trim().split('\n').filter(l=>l.trim()).length;
  if(renglones > 1) return renglones;
  // ── UN SOLO RENGLÓN TAMBIÉN MEDÍA 1 ENTERO (v321) ────────────────
  // La cadencia de chat pasó a UN PÁRRAFO CORRIDO, así que los doce
  // ejemplos de 'visita' y los siete de 'seguimiento' miden todos 1 y el
  // selector vuelve a quedarse ciego — el mismo fallo que este bloque
  // arregló para negociación, reaparecido por el otro lado. Lo midió
  // invariantes.mjs en la sección M: "NINGÚN ejemplo mide 2-3 líneas".
  //
  // Sin línea en blanco ni salto de línea, la unidad es la FRASE, que es
  // justo en lo que habla la [CADENCIA] nueva ("de tres a cinco frases
  // cortas"). Se cuentan los cierres de frase, no las comas: el mensaje
  // de Angel encadena con comas a propósito.
  return (t.match(/[.?!]+(?=\s|["»]|$)/g) || []).length || 1;
}

// ── EL POOL DE LARGO ERA DE TRES, Y TRES NO ALCANZA ──────────────────
// `EJEMPLOS_FEWSHOT_LARGOS_IA` trae tres variantes por situación. Con el
// piso de variedad en cuatro, la extensión detallada seguía ciclando
// entre esas tres por más que el sorteo funcionara: no había de dónde
// sacar la cuarta.
//
// Se UNEN los dos grupos en vez de elegir uno. El filtro por distancia
// prefiere igual los largos —caen dentro del rango pedido— y solo baja al
// grupo normal cuando hacen falta candidatos para llegar al mínimo. Los
// que alcanza de ahí son los de 7 párrafos, que el propio código ya
// consideraba dentro del margen (min-1 .. max+2 para 8–12 es 7 a 14).
//
// La alternativa era escribir más ejemplos largos. Vale la pena hacerlo,
// pero es texto que sale firmado como Banco Azteca: se escribe con Angel
// mirando el registro, no de madrugada dentro de un arreglo de sorteo.
export function poolEjemplosIA(etapaValor, largo){
  const normal = EJEMPLOS_FEWSHOT_IA[etapaValor] || EJEMPLOS_FEWSHOT_IA.seguimiento;
  const largos = largo && EJEMPLOS_FEWSHOT_LARGOS_IA[etapaValor];
  return largos ? [...largos, ...normal] : normal;
}

// Mínimo de candidatos entre los que sortear un ejemplo. Por debajo de
// cuatro el sorteo es un adorno: con dos, el cliente de al lado recibe la
// misma forma de mensaje una vez de cada dos.
export const MIN_VARIEDAD_EJEMPLO_IA = 4;
const _sortearEjemploIA = a => a[Math.floor(Math.random()*a.length)].t;

export function elegirEjemploPorLongitudIA(pool, extensionInstr){
  if(!pool || !pool.length) return '';
  // v322: acepta "frases" además de "líneas". La banda de chat pasó a
  // hablar en frases —es lo que se mide desde que la cadencia es un
  // párrafo corrido— y esta expresión seguía buscando solo "línea", así
  // que devolvía null y la función se iba al sorteo plano: los tres chips
  // veían el pool entero. Ese era el segundo motivo de que corto, normal
  // y detallado dieran el mismo largo.
  const m = String(extensionInstr||'').match(/(\d+)\s*a\s*(\d+)\s*(?:l[ií]nea|frase)/i);
  const azar = () => pool[Math.floor(Math.random()*pool.length)];
  if(!m) return azar();

  const min = Number(m[1]), max = Number(m[2]);
  // CUENTA PÁRRAFOS, NO RENGLONES. Desde que los ejemplos se separan con
  // línea en blanco, split('\n') devolvía el doble (16 donde hay 8) y
  // NINGUNO caía dentro del rango pedido: la función se iba a la rama de
  // "el más cercano al centro", que devuelve un solo elemento fijo. El
  // sorteo dejó de sortear y todos los mensajes veían el mismo ejemplo —
  // exactamente la monotonía que este archivo lleva media versión
  // corrigiendo, reintroducida por el arreglo de la cadencia.
  const conLineas = pool.map(t => ({t, n: _medirEjemploIA(t)}));
  // Margen de una línea abajo y dos arriba: la firma y los teléfonos suman
  // renglones que no son argumento, y ser estricto dejaría grupos vacíos.
  // DOS PASADAS, no una. Antes se filtraba de golpe con el margen ancho y
  // el resultado se sorteaba entre todo lo que cupiera: con un grupo de
  // 4,4,4,7 líneas y una petición de "4 a 5", el de 7 salía tres de cada
  // diez veces. Ahora primero se busca lo que cae EXACTO en el rango, y
  // solo si no hay nada se abre el margen.
  const exacto = conLineas.filter(x => x.n >= min && x.n <= max);
  if(exacto.length >= MIN_VARIEDAD_EJEMPLO_IA) return _sortearEjemploIA(exacto);
  const dentro = conLineas.filter(x => x.n >= min-1 && x.n <= max+2);
  if(dentro.length >= MIN_VARIEDAD_EJEMPLO_IA) return _sortearEjemploIA(dentro);

  // ── TERCERA VEZ QUE ESTE SORTEO DEJA DE SORTEAR ───────────────────
  // Las dos notas de arriba cuentan las dos primeras. Ésta es la tercera
  // y por eso el arreglo ya no es puntual.
  //
  // El fallo no era el desempate: era que `exacto` MANDABA aunque
  // trajera un solo elemento. Con `visita` en extensión corta —pool de
  // nueve, un único ejemplo de 3 párrafos y el resto de 4 a 7— el filtro
  // exacto devolvía ESE uno, siempre, y los otros ocho no se veían nunca.
  //
  // Medido sobre las ocho combinaciones que la app puede pedir:
  //   33 de 57 ejemplos escritos eran INALCANZABLES (58%)
  //   seis combinaciones sorteaban entre 1 o 2
  // Que es exactamente el síntoma: los mensajes ciclan entre dos o tres
  // formas por más que roten el ángulo y las palancas.
  //
  // LA LONGITUD PASA DE PUERTA A PREFERENCIA. Se sigue prefiriendo lo que
  // cae en el rango, pero un grupo que no llega al mínimo de variedad no
  // puede cerrar la puerta: se abre al margen, y si tampoco alcanza, se
  // abre por distancia hasta juntar el mínimo. Un ejemplo un párrafo más
  // largo empuja poco —la longitud la manda [EL ENCARGO], no el ejemplo—;
  // un pool de uno la clava del todo.
  const dist = x => x.n < min ? (min - x.n) : (x.n > max ? (x.n - max) : 0);
  const ordenados = [...conLineas].sort((a,b) => dist(a) - dist(b));
  const corte = dist(ordenados[Math.min(MIN_VARIEDAD_EJEMPLO_IA, ordenados.length) - 1]);
  // Se incluyen TODOS los que empatan en la distancia de corte: cortar en
  // seco por posición vuelve a hacer que el orden del array decida, que es
  // la forma que tomó este mismo fallo la primera vez.
  return _sortearEjemploIA(ordenados.filter(x => dist(x) <= corte));
}

/**
 * @param {string} etapaValor
 * @param {boolean} [largo]
 * @param {string} [extensionInstr] la instrucción de longitud de ESTE
 *        mensaje. Si viene, el ejemplo se elige dentro del rango pedido;
 *        si no, se sortea como antes.
 *
 * EL SORTEO CIEGO ERA UN FALLO Y SE VEÍA POCO. Esta función la usa el
 * CENTRO DE ENVÍO, que sortea entre todo el grupo sin mirar cuántas
 * líneas pidió: con ejemplos de largo parejo casi siempre cuadraba por
 * casualidad. Al darle a cada grupo párrafos de verdad distintos —de 3 a
 * 7— dejó de cuadrar, y el arnés lo cazó como "tanda seguimiento/*\/corto".
 *
 * Es el mismo fallo que ya está documentado en el otro sentido: pedir de
 * 8 a 12 líneas y enseñar un ejemplo de 4. Entre lo que se le dice y lo
 * que se le enseña, el modelo copia lo que se le enseña.
 */
export function obtenerEjemploFewShotIA(etapaValor, largo, extensionInstr){
  const variantes = poolEjemplosIA(etapaValor, largo);
  const ejemplo = extensionInstr
    ? elegirEjemploPorLongitudIA(variantes, extensionInstr)
    : variantes[Math.floor(Math.random()*variantes.length)];
  return `[PATRÓN DE REFERENCIA] Una de varias formas válidas de resolver esta etapa. Tómalo solo como muestra del registro y del tipo de cierre — no copies su saludo, su orden de ideas ni su longitud (la longitud la manda la INSTRUCCIÓN DE REDACCIÓN). Tu mensaje debe sonar distinto a este:\n${ejemplo}`;
}

// ── ESCALÓN POR DÍAS DE ATRASO (v386) ─────────────────────────────────
// Hasta esta versión 'ultima' y 'notificacion' advertían LO MISMO sin
// importar si el cliente traía tres días de atraso o noventa: la lista
// era una sola, plana. Eso es sobre-advertir a quien apenas se atrasó
// —amenazar buró y vencimiento anticipado al primer aviso formal no es
// prudencia, es una desproporción que además puede espantar a alguien
// que muy probablemente sí va a pagar— y es quedarse corto con quien de
// verdad lleva mucho tiempo sin regularizar.
//
// Angel subió el contrato real de Banco Azteca (Credimax) el 15-sep-2026,
// de ahí sale la base del primer corte. Ninguno de los dos números es
// arbitrario, pero solo uno viene tal cual del documento:
//
//   · UMBRAL_ATRASO_MEDIO_DIAS (20): la base contractual es la Cláusula
//     SÉPTIMA (Consolidación), que consolida una disposición que no se
//     haya liquidado "antes del segundo día de pago pactado" — con
//     cuota semanal (la cartera de Angel), 14 días. Angel decidió correr
//     el corte a 20 —una semana de margen después de ese punto—, así
//     que 20 es una decisión operativa suya sobre una base del contrato,
//     no una cifra que el contrato fije en 20 exactos.
//   · UMBRAL_ATRASO_ALTO_DIAS (45): NO sale de una cláusula con número
//     exacto —la Cláusula TRIGÉSIMA SEGUNDA autoriza el vencimiento
//     anticipado desde la primera amortización no pagada, sin plazo de
//     gracia propio—, así que este corte es una decisión operativa: mes
//     y medio para separar "ya se atrasó" de "lleva bastante sin
//     regularizar". Si el negocio maneja otro punto de corte para
//     cualquiera de los dos umbrales, se ajusta aquí y nada más.
//
// Sin dato de días (0, null, undefined) se degrada al comportamiento de
// siempre: la lista completa. Esta función nunca OCULTA una consecuencia
// por falta de dato — solo puede RECORTARLA cuando el dato confirma que
// el atraso es corto. Ver nivelRiesgoAtrasoIA.
export const UMBRAL_ATRASO_MEDIO_DIAS = 20;
export const UMBRAL_ATRASO_ALTO_DIAS  = 45;

/**
 * 'bajo' | 'medio' | 'alto' | null (sin dato confiable) según los días
 * de atraso. Los llamadores mandan el atraso YA CONVERTIDO A DÍAS —esta
 * función no sabe de semanas, igual que construirBloqueDatosIA no sabe
 * de días cuando le mandan semanas: la conversión la hace quien conoce
 * la unidad de su propio campo.
 */
export function nivelRiesgoAtrasoIA(diasAtraso){
  const d = Number(diasAtraso);
  if(!isFinite(d) || d<=0) return null;
  if(d < UMBRAL_ATRASO_MEDIO_DIAS) return 'bajo';
  if(d < UMBRAL_ATRASO_ALTO_DIAS) return 'medio';
  return 'alto';
}

// ── Consecuencias que el mensaje puede mencionar. Lista cerrada: definir lo permitido en positivo
// evita el "rebote irónico" de enumerar lo prohibido. Solo hechos con respaldo verificado contra
// el contrato real de Banco Azteca (Credimax): 'reporte a buró' lo confirma la Cláusula VIGÉSIMA
// TERCERA inciso g (el Banco reporta como vencidas las cantidades salvo que estén en aclaración);
// 'gastos de cobranza' la Cláusula TRIGÉSIMA OCTAVA; 'vencimiento anticipado' la Cláusula TRIGÉSIMA
// SEGUNDA; 'acciones legales' la Cláusula TRIGÉSIMA SÉPTIMA (el contrato y el estado de cuenta
// certificado dan fuerza legal para el cobro por la vía judicial — no se nombra la cláusula ni el
// término "título ejecutivo" porque el documento de 'notificacion' prohíbe sonar a abogado);
// 'prelación de pagos' la Cláusula DÉCIMA CUARTA (los abonos cubren intereses y accesorios antes
// que capital); 'turno a gestión externa' la Cláusula VIGÉSIMA SEXTA inciso a (el Banco puede
// compartir la cuenta con quien preste el servicio de cobranza judicial o extrajudicial).
//
// diasAtraso es OPCIONAL y solo lo usan 'ultima' y 'notificacion' (ver nivelRiesgoAtrasoIA arriba).
// 'legal' —la respuesta a un cliente que ya escribió algo combativo, en ia-legal.js— no lo recibe
// de ningún llamador y conserva exactamente su lista de siempre: ahí lo que filtra no es cuántos
// días de atraso trae, sino qué planteó el cliente, y eso ya lo decide CONTEXTO_LEGAL_CREDITO en
// ia-nucleo-legal.js.
//
// ── POR QUÉ HAY UNA "OBLIGATORIA" Y NO SOLO UN MENÚ (v387) ────────────
// Con todo el nivel puesto como "usa cualquiera de estas", medido sobre
// los mensajes que Angel mandó de ejemplo: el modelo casi siempre se
// quedaba con moratorios + gastos de cobranza —las dos de tono más
// plano— y dejaba buró, vencimiento anticipado y acciones legales sin
// tocar aunque estuvieran disponibles. Que una frase esté "permitida" no
// la pone en el mensaje: el modelo no explora el menú solo, converge a
// lo más neutro. Contra quince hojas de contrato, esa convergencia se
// siente exactamente como se lo describió Angel: como si solo hubiera
// dos palabras.
//
// La corrección no es pedirle al modelo "usa más variedad" — sin
// memoria entre mensajes, esa instrucción no tiene con qué sostenerse
// de una generación a la siguiente. La corrección es la MISMA que ya
// usa obtenerSemillaVariabilidadIA con los ángulos: sortear aquí, en
// código, cuál hecho nuevo del nivel le toca a este mensaje, y
// entregárselo como obligatorio en vez de opcional. El azar vive en la
// función, no en el modelo — así la rotación no depende de que el
// modelo decida explorar el menú por su cuenta.
export function obtenerConsecuenciasIA(etapaValor, diasAtraso){
  // ── LA ADVERTENCIA NO ES EL MODO POR DEFECTO (v365) ───────────────
  // Medido sobre la v364: el argumento del moratorio llegaba al 95% de
  // los prompts de seguimiento. O sea que el motor de urgencia de casi
  // todos los mensajes del dia era una advertencia — justo lo contrario
  // del encargo de Angel.
  //
  // La lista NO se toca por presión: es cerrada por razones legales y
  // sigue entera para las etapas que de verdad advierten. Lo que cambia
  // con la presión es que en el mensaje de todos los dias el bloque dice
  // explicitamente que no toca advertir. Prohibir sin mas dejaria la
  // seccion en el prompt y una seccion presente se usa; asi el bloque
  // ordena lo contrario.
  const ADVIERTE = etapaValor==='ultima' || etapaValor==='notificacion' || etapaValor==='legal';
  if(!ADVIERTE){
    // v388: "mientras el expediente no pase a otra instancia, aquí
    // todavía podemos resolverlo" NO usa ninguna de las palabras de
    // arriba y dice exactamente lo mismo que "si no paga, escala" — la
    // misma advertencia, con la gramática invertida para esquivar la
    // lista. Se nombra la forma, no solo el contenido, porque es la
    // forma la que se estaba colando.
    return `[CONSECUENCIAS PERMITIDAS] Este mensaje NO advierte nada. No menciones intereses moratorios, buró de crédito, acciones legales, vencimiento anticipado, escalamiento a otra área ni ninguna otra consecuencia — tampoco de pasada, tampoco suavizadas, tampoco como \"cuidado\" o \"para que no le pase\", y tampoco invertida en oportunidad con una fecha límite detrás: ofrecer seguir ayudando SOLO MIENTRAS algo no ocurra dice exactamente lo mismo que advertir que va a ocurrir, nomás con la gramática al revés, y cuenta igual de prohibido aunque no aparezca ninguna de las palabras de arriba. El peso del mensaje sale de lo que puedes hacer por él, no de lo que le puede ocurrir si no responde.\nSi el mensaje te está pidiendo una advertencia para sostenerse, está mal planteado: vuelve a la columna del [EL ENCARGO].`;
  }

  if(etapaValor==='legal'){
    // Sin cambios respecto de versiones anteriores a esta.
    const base = [
      'los intereses moratorios que se acumulan sobre el saldo vencido (sin calcular ni dar cifra alguna)',
      'el reporte a buró de crédito mediante Sociedades de Información Crediticia',
      'la posibilidad de acciones legales'
    ];
    return `[CONSECUENCIAS PERMITIDAS] Si el mensaje necesita advertir algo, usa ÚNICAMENTE una o varias de estas:\n${base.map(x=>'- '+x).join('\n')}\nCualquier otra consecuencia queda fuera del mensaje.\nUna sola, dicha una vez y sin dramatizar. Nunca es el eje: el eje sigue siendo lo que puedes hacer por él.`;
  }

  // 'ultima' o 'notificacion': aquí sí se escalona por días de atraso.
  const nivel = nivelRiesgoAtrasoIA(diasAtraso);

  // SIEMPRE disponibles, en cualquier nivel — incluido 'bajo'. Antes
  // 'bajo' tenía una sola frase fija; con una sola opción, cualquier
  // notificación de bajo riesgo iba a leerse igual a la anterior. La
  // prelación de pagos (Cláusula DÉCIMA CUARTA) es un hecho neutro —no
  // sube el tono— que además explica por qué conviene abonar antes de
  // que se acumule más.
  const SIEMPRE = [
    'los intereses moratorios que se acumulan sobre el saldo vencido (sin calcular ni dar cifra alguna)',
    'que los abonos que reciba se aplican primero a intereses y accesorios, y solo después bajan el saldo de capital'
  ];
  // Nuevo desde 'medio' (Cláusulas 23-g y 38).
  const NUEVO_MEDIO = [
    'el reporte a buró de crédito mediante Sociedades de Información Crediticia',
    'los gastos de las gestiones de cobranza, incluidas las extrajudiciales, que corren a cargo del cliente'
  ];
  // Nuevo desde 'alto' (Cláusulas 32, 37 y 26-a).
  const NUEVO_ALTO = [
    'la facultad del Banco de declarar el vencimiento anticipado del crédito y exigir el saldo insoluto',
    'la posibilidad de acciones legales, respaldada por el contrato firmado y el estado de cuenta',
    'que la cuenta puede turnarse a gestión de cobranza externa, judicial o extrajudicial'
  ];

  // 'bajo' (menos de UMBRAL_ATRASO_MEDIO_DIAS confirmados): nada
  // obligatorio, el modelo elige libremente entre SIEMPRE. Buró,
  // vencimiento anticipado o el turno a gestión externa no entran aquí
  // — no por prudencia de estilo, sino porque a esos días de atraso el
  // contrato mismo todavía no ha consolidado nada (ver Cláusula SÉPTIMA
  // más arriba).
  if(nivel==='bajo'){
    return `[CONSECUENCIAS PERMITIDAS] Si el mensaje necesita mencionar algo de esto, usa ÚNICAMENTE una o varias de estas:\n${SIEMPRE.map(x=>'- '+x).join('\n')}\nCualquier otra consecuencia queda fuera del mensaje.\nUna sola, dicha una vez y sin dramatizar. Nunca es el eje: el eje sigue siendo lo que puedes hacer por él.`;
  }

  // 'medio', 'alto' o sin dato (null: se trata igual que 'alto', nunca se
  // recorta por falta de información). El pool de "lo nuevo" crece con el
  // nivel, y de ahí se sortea UNA frase obligatoria — el resto queda
  // disponible pero opcional.
  const nuevoDelNivel = (nivel==='medio') ? NUEVO_MEDIO : NUEVO_MEDIO.concat(NUEVO_ALTO);
  const obligatoria = nuevoDelNivel[Math.floor(Math.random()*nuevoDelNivel.length)];
  const opcionales = SIEMPRE.concat(nuevoDelNivel.filter(x=>x!==obligatoria));

  return `[CONSECUENCIAS PERMITIDAS] Este mensaje SÍ debe mencionar, una vez y sin dramatizar:\n- ${obligatoria}\nAdemás, si te sirve, puedes apoyarte también en cualquiera de estas (opcional, nunca obligatorio):\n${opcionales.map(x=>'- '+x).join('\n')}\nCualquier otra consecuencia fuera de esta lista queda fuera del mensaje. No la conviertas en el eje del mensaje: el eje sigue siendo lo que puedes hacer por él.`;
}

// Ángulos exclusivos de 'seguimiento'. Se suman a los universales.
// Ver la nota de arriba: aquí no se cobra, se confirma.
export const ANGULOS_SEGUIMIENTO_IA = [
  // NINGUNO da el impago por hecho: es la restricción de esta situación y
  // los ángulos son de los sitios por donde más fácil se cuela.
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en que le preguntas porque no lo sabes: si ya pagó, no quieres molestarlo con un cobro que no toca.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en su día de pago como referencia natural de por qué escribes justo ahora (solo si viene en los datos).'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en que estás disponible para acompañarlo en la solución.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en ofrecerle pasar por su abono por si le quedó pendiente.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en confirmar cómo va, con una pregunta sencilla y sin suponer nada.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en que lo que a ti te aparece puede ir atrasado y prefieres oírlo de él antes que de un sistema.'},
  {etapas:['seguimiento'], presionMax:'suave', txt:'Apóyate sobre todo en lo barato que le sale contestar: una palabra y ya, sin explicaciones ni justificaciones.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en la puerta del comprobante: si ya lo hizo, que te lo mande y queda cerrado en el momento.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en no dejar que se le empalme con la semana siguiente, dicho como cuidado y no como advertencia.'},
  {etapas:['seguimiento'], presionMax:'suave', txt:'Apóyate sobre todo en que cualquiera de las dos respuestas te sirve y ninguna lo compromete a nada.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en la normalidad de la pregunta: la haces con todos, no es que le estés reclamando a él.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en que resolverlo contigo le ahorra vueltas: no tiene que ir a ningún lado ni hablarle a nadie más.'}
];

export const PERFILES_PAGO_IA = {
  buena:     'Cliente con buen historial de pago: este atraso es la excepción, no su costumbre. Háblale desde ese respeto — transmite que esto no es lo habitual en él y que se resuelve rápido para que su cuenta vuelva a estar como siempre. Nada de sermones ni de explicarle consecuencias básicas como si fuera moroso crónico.',
  regular:   'Cliente que sí paga pero con altibajos: se atrasa y se empareja. Su problema suele ser de orden más que de voluntad — apóyate en facilitarle el hábito (apartar el pago el día que le cae su ingreso, adelantarlo para quitarse el pendiente) más que en advertencias.',
  batallozo: 'Cliente al que le cuesta trabajo pagar: exigirle el total o sermonearlo solo lo aleja. Ve directo a lo más alcanzable — el abono que sí pueda hacer hoy, mínima fricción, pregunta fácil de responder. Evita usar el historial crediticio como argumento central.'
};

// ── UNA APERTURA ES UN MOVIMIENTO, NO UNA FRASE ──────────────────────
// Cinco de las ocho entradas traían la frase ESCRITA entre comillas —"Su
// cuenta, [Nombre]:", "Arrancando la semana,", "Hoy le toca su pago,
// [Nombre]…"— y el modelo las copiaba carácter por carácter. Por eso los
// mensajes abrían siempre igual pese a que el pool tenía ocho entradas:
// no eran ocho aperturas, eran cinco plantillas y tres descripciones.
//
// Es la misma corrección que ya se le hizo a CIERRES_ESTILO_IA y por el
// mismo motivo: una frase entrecomillada dentro de una instrucción es la
// señal de copia más fuerte que existe en este archivo.
//
// Se retiraron las dos que colgaban del calendario (la de cerrar la
// semana y la de "hoy le toca su pago"): además de dictar la frase,
// obligaban a comprobar el día contra [HOY] y salían mal cuando no
// cuadraba. Lo que aportaban lo cubre la entrada de la pregunta corta
// ligada a su día de pago.
// ── LAS APERTURAS HUÉRFANAS (v317) ───────────────────────────────────
// Cinco de las ocho pedían un arranque que NINGUNO de los ocho ejemplos
// de 'visita' demuestra — medido con herramientas/arranques-huerfanos.mjs:
// los ocho abren por saludo o por nombre, y el pool pedía además abrir
// por pregunta, por presentación y por el dato de la cuenta. Sorteadas a
// peso igual, eso es el 63% de los mensajes pidiéndole al modelo un
// movimiento que no tiene de dónde copiar.
//
// Y cuando no tiene de dónde copiar cae al registro por defecto, que es
// el burocrático. Es literalmente lo que salió el 1-sep con la entrada
// del dato de la cuenta:
//
//   "Su cuenta con Banco Azteca mantiene un saldo pendiente,
//    Ana Karen Tovar Guzman. Buenos días."
//
// Esa entrada además MANDABA el saludo desplazado ("salúdalo en la frase
// siguiente"). Nadie dice buenos días después de recordarte que debes:
// se retira, no se reescribe.
//
// Las dos que abrían "por el asunto" apuntan ahora al motivo de campo,
// que es lo que ya exige [VOZ] — «el adeudo es el dato, no el motivo» —
// y lo que los ejemplos sí enseñan. Antes se contradecían de frente con
// esa regla y nada decía cuál mandaba.
// ── EL SALUDO DEJA DE SER OPCIONAL (v318) ────────────────────────────
// Corrección de Angel sobre la captura del 1-sep, y es la que manda
// sobre todo lo de arriba: el mensaje tiene que abrir SALUDANDO,
// presentarse, decir a qué viene y pedir. En ese orden, siempre.
//
// El pool anterior sorteaba el ORDEN: de siete entradas, cuatro abrían
// por otra cosa —por el nombre a secas, por una pregunta, por la
// presentación, por el motivo—. El 57% de los mensajes salía sin
// saludo, y ése es exactamente el que salió en la captura: abría con
// "¿Podrá cubrir hoy una parte del saldo…?" y se presentaba después.
// Nadie escribe así en la calle.
//
// LO QUE SE APRENDIÓ AQUÍ, Y VALE PARA EL RESTO DEL ARCHIVO: la
// variedad de un gestor real NO está en el orden. Sus mensajes tienen
// todos la misma forma —saludo, quién soy, a qué vengo, qué le pido— y
// lo que cambia son las palabras. Sortear el orden no daba variedad:
// daba mensajes que no se parecían a ninguno de verdad, y por eso
// sonaban a máquina.
//
// Así que ahora las siete abren saludando y lo que rota es DÓNDE cae la
// identificación y cómo se dice. Que las siete pidan el mismo arranque
// no las vuelve una sola: lo que sortean sigue siendo distinto, solo
// que ya no es la parte que no se debía tocar.
// ── LA IDENTIFICACIÓN TENÍA PROHIBIDO VARIAR (v356) ──────────────────
//
// La [LEY] decía, textual: «LA IDENTIFICACIÓN NO SE REINVENTA (…) se
// dice como la dicen los ejemplos y ahí se acaba. Lo que cambia de un
// mensaje a otro es TODO LO DEMÁS». Y tres renglones más abajo, en el
// bloque de no-repetir, decía lo contrario: «lo que sí tiene que cambiar
// es la FRASE con que te identificas».
//
// De las dos gana siempre la primera: es concreta, posicional y está en
// la sección más tajante del prompt. La otra es una observación de paso.
// Es la trampa de siempre de este archivo — dos órdenes sobre el mismo
// renglón y nada que diga cuál manda.
//
// Resultado medido en los siete mensajes que mandó Angel el 8-sep: la
// identificación era la MISMA frase en los siete, con tres verbos y tres
// preposiciones de adorno. En el pool de ejemplos pasaba igual: 35
// «cláusulas distintas» que eran una sola plantilla.
//
// Esto sortea la FORMA —dónde cae y cómo se empaqueta—, no las palabras.
// Las tres cosas que la ley obliga a decir van en las nueve.
export const FORMAS_IDENT_IA = [
  'las tres cosas seguidas en una frase corta, y de ahí directo al asunto',
  'tu nombre en la misma frase del saludo; de qué empresa vienes y de qué banco es el crédito, en la siguiente',
  'la identificación en un inciso corto entre comas, cosido a la MISMA frase del asunto y sin dos puntos — si el asunto de este mensaje no deja dónde colgar un inciso limpio, mejor una frase propia y seca que forzar la costura',
  'abre por lo que haces —cobranza de Banco Azteca, por Controla Mx— y tu nombre al cerrar esa misma frase',
  'tu nombre al abrir, y de qué empresa vienes y de qué banco es el crédito más adelante, ya metido en el asunto',
  'una frase para tu nombre y tu empresa; el banco entra pegado al dato del crédito, no en la presentación',
  'preséntate después del primer dato que le das, no antes: primero el asunto en una línea, luego quién lo escribe',
  'las tres cosas repartidas en dos frases cortas seguidas, sin subordinadas ni incisos',
  'la identificación en su propia frase, breve y seca, entre el saludo y el motivo'
];

export const APERTURAS_ESTILO_IA = [
  // ── ESTE POOL Y FORMAS_IDENT_IA MANDABAN SOBRE EL MISMO RENGLÓN ────
  // Las once entradas decían dónde va la identificación y tres además
  // se adjudicaban la cuenta —«el gestor que lleva esa cuenta», «su
  // cuenta la tienes asignada tú», «desde cuándo llevas su cuenta»—.
  // Con el sorteo de forma ya en el ENCARGO, eso son dos órdenes sobre
  // la misma frase, que es la trampa que este archivo repite desde la
  // v318. Cada pool hace UN trabajo: aquí, cómo se SALUDA; la
  // identificación, dónde cae y cómo se empaqueta, la lleva
  // FORMAS_IDENT_IA. Once entradas casi calcadas pasan a siete
  // independientes: 7 × 9 = 63 aperturas distintas en vez de once.
  'Abre saludando por el momento del día que dice [HOY], con el trato y su nombre en esa misma frase.',
  'Abre con el saludo y su nombre en una frase de tres o cuatro palabras, seca, y de ahí al mensaje.',
  'Abre con el saludo y su nombre redactado a tu manera, no con la fórmula de ayer.',
  'Abre saludando por el momento del día y di desde dónde escribes en esa misma frase.',
  'Abre con su nombre por delante y el saludo detrás, invertido respecto a lo habitual.',
  'Abre saludando con su nombre y, pegada a esa frase, la razón por la que le escribes hoy.',
  'Abre con el saludo y su nombre, y la cortesía de entrada en esa misma línea.'
];

// ── EL ESTILO DE CIERRE DA LA FORMA, NO UNA PETICIÓN MÁS ─────────────
// Este pool se cose a la petición con una "y": «Para cerrar, <petición>,
// y <estilo>». Tres de las siete entradas pedían ALGO — una hora exacta,
// dos opciones, un anclaje al día de pago — así que el último renglón
// acababa exigiendo dos cosas aunque la petición pidiera una sola. Y en
// las combinaciones malas se contradecían: «pide que te diga qué día lo
// ven» + «pidiendo una hora exacta».
//
// Es la trampa conocida de este archivo: dos órdenes obligatorias sobre
// el mismo punto y sin nada que diga cuál manda, que el modelo resuelve
// como le parece. Ahora todas describen CÓMO se formula lo que ya se
// pidió; ninguna añade un dato nuevo que reclamar.
export const CIERRES_ESTILO_IA = [
  'formula el cierre como DOS opciones concretas a elegir, construidas sobre eso mismo que pides — no como una petición añadida.',
  'formula el cierre como pregunta abierta calibrada.',
  'formula el cierre como una sola pregunta directa, sin preámbulo ni antesala.',
  // Iba con las dos frases ENTRE COMILLAS, y "¿le parece?" es una de las
  // que estan descartadas del registro. Una frase entrecomillada dentro de
  // una instruccion es la senal de copia mas fuerte que hay: salia en el
  // 13% de los prompts de visita y seguimiento. Se describe la FORMA del
  // cierre, sin dictar la frase.
  'formula el cierre como un mini-sí de una sola palabra de respuesta, justo después de plantear el paso concreto; sin suavizantes ni fórmulas de cortesía.',
  'formula el cierre apoyándote en su día de pago para situar lo que pides, si viene en los datos.',
  'formula el cierre en una sola frase corta y directa, sin suavizantes.',
  // ── v349: CINCO MÁS, Y CUATRO SON DEL LADO CÁLIDO ──────────────────
  // Las seis de arriba describen bien la FORMA pero todas la describen
  // seca: pregunta directa, sin preámbulo, sin suavizantes. Con el pool
  // de peticiones ya reescrito hacia el enmarque de ayuda, un cierre que
  // solo sabe salir seco le quita al último renglón justo lo que se le
  // acaba de poner. Siguen sin añadir un dato que reclamar: describen
  // cómo se formula lo que ya se pidió, no piden otra cosa.
  'formula el cierre poniéndote tú del lado del cliente al preguntar: lo que pides es para poder ayudarle, y eso se nota en la frase sin que haga falta decirlo.',
  'formula el cierre como pregunta corta precedida de media frase que le quite peso a contestar.',
  'formula el cierre ofreciéndote a pasar a la hora que él diga, y que la pregunta salga de ahí.',
  'formula el cierre nombrando primero lo que tú haces de tu lado y terminando con lo que necesitas de él.'
];

// ── EL MISMO POOL SERVÍA AL CIERRE MÁS FIRME Y AL MÁS DELICADO (v388) ──
// CIERRES_ESTILO_IA no se filtraba por situación: 'visita' —donde el
// gestor SÍ va a tocar la puerta y sonar seco no rompe nada— y
// 'seguimiento' —donde el propio [LA SITUACIÓN] prohíbe sonar a reclamo—
// sorteaban del mismo sombrero. Le tocaban por igual "sin preámbulo ni
// antesala", "sin suavizantes" y el mini-sí "sin fórmulas de cortesía", y
// entonces el chip más cuidado del catálogo cerraba tan seco como el más
// directo — verificado sobre los dos mensajes que señaló Angel el
// 21-sep, ninguno de los dos con un solo estilo prohibido en 'seguimiento'
// (no se puede saber cuál le tocó a cada uno sin guardar la semilla, pero
// los dos leen exactamente como si les hubiera tocado uno de estos tres).
//
// También sale "DOS opciones concretas a elegir": bien para 'visita',
// donde ofrecer dos horas es una cita real. En 'seguimiento' el gestor no
// tiene agenda que ofrecer — construirlo igual empuja al modelo a
// inventarse horarios ("a las 4 o a las 7") y cerrar dando la cita por
// hecha, que es el segundo mensaje que Angel señaló.
//
// Quedan las seis que ya describían un registro cálido (v349) más "pregunta
// abierta calibrada" y "apoyándote en el día de pago", que no piden nada
// que 'seguimiento' no pueda pedir.
export const CIERRES_ESTILO_SUAVE_IA = [
  'formula el cierre como pregunta abierta calibrada.',
  'formula el cierre apoyándote en su día de pago para situar lo que pides, si viene en los datos.',
  'formula el cierre poniéndote tú del lado del cliente al preguntar: lo que pides es para poder ayudarle, y eso se nota en la frase sin que haga falta decirlo.',
  'formula el cierre como pregunta corta precedida de media frase que le quite peso a contestar.',
  'formula el cierre ofreciéndote a pasar a la hora que él diga, y que la pregunta salga de ahí.',
  'formula el cierre nombrando primero lo que tú haces de tu lado y terminando con lo que necesitas de él.'
];

export const APERTURAS_ESTILO_NEG = [
  'Entra directo por lo que el cliente dijo, con su nombre en medio de la frase, no al inicio.',
  'Entra por la salida más fácil primero, y reconoce lo que dijo en la segunda frase.',
  'Entra con un acuse corto de lo que dijo, sin repetirlo entero, y pasa de inmediato a la propuesta.',
  'Entra con una pregunta que retome, parafraseadas, sus palabras.',
  'Entra sin su nombre en la primera frase; úsalo más adelante, donde dé cercanía.'
];

// ── LA APERTURA CUANDO YA HUBO TRATO (v330) ──────────────────────────
//
// POR QUÉ HACE FALTA UN POOL PROPIO, MEDIDO. Con nota de trato previo el
// prompt mandaba CUATRO veces la forma de quien se presenta —la apertura
// sorteada de arriba, el esqueleto, la línea de identificación de la
// [LEY] y 80 de 80 ejemplos— contra UNA sola línea del bloque de
// contexto que pedía entrar por donde se quedó el asunto. El modelo lo
// resolvió por mayoría, que es lo que hace siempre: saludo →
// identificación entera → asunto en la segunda frase. Visto en el
// mensaje del 2-sep a las 3:17.
//
// LA IDENTIFICACIÓN NO SE PIERDE EN NINGUNA. La exige la [LEY], va en
// todos los mensajes y sigue yendo ANTES de pedir nada. Lo único que
// cambia es que deja de ser el primer movimiento y pasa a colgarse de la
// frase que ya trae el asunto. El saludo tampoco se toca: sigue abriendo
// las cinco.
//
// Todas describen un MOVIMIENTO. Ninguna trae la frase escrita, porque
// una frase redactada dentro de una instrucción sale copiada palabra por
// palabra y aquí saldría en cada mensaje a un cliente conocido.
// ── LA QUE AFIRMA HABERLE ESCRITO VA APARTE (v352) ──────────────────
// Desde la v352 esta bolsa también sale cuando la memoria del teléfono
// está vacía (ver `hayTratoPrevio`). Nueve de las diez siguen siendo
// verdad en ese caso: hablan del punto en que está la CUENTA, que
// existe desde que se firmó el convenio, no de mensajes anteriores.
//
// La décima no: «reconociendo que le has venido escribiendo» afirma un
// hecho sobre los MENSAJES, y con memoria vacía ese hecho no consta.
// Va en su propia bolsa y solo se suma cuando la memoria lo respalda.
// Un mensaje que le dice a alguien que lleva días escribiéndole cuando
// no es cierto es exactamente la clase de detalle que le quita
// credibilidad a todo lo demás.
export const APERTURAS_PREVIO_BASE = [
  'Abre saludando por el momento del día que dice [HOY], con el trato y su nombre, y mete en esa MISMA frase aquello por lo que escribes hoy; la identificación va colgada de ella o entera en la frase siguiente.',
  'Abre con el saludo y su nombre y sigue, sin punto de por medio, con el punto en que está esto entre ustedes; quién eres y de qué cuenta cae inmediatamente después, antes de cualquier dato.',
  'Abre con el saludo y su nombre pegados a lo que hoy le facilita el paso, de forma que la primera frase ya diga a qué vas; la identificación cierra esa misma frase.',
  'Abre con el saludo y su nombre seguidos del motivo de hoy en pocas palabras, y pon la identificación completa justo detrás, sin dedicarle una frase entera.',
  'Abre saludando y entra de inmediato por lo que quedó pendiente de resolver, con la identificación colgada de esa frase; nada de dedicar la apertura a presentarte.',
  // ── v349: CINCO MÁS, PORQUE AHORA ESTA BOLSA SÍ SALE ───────────────
  // Nacieron cinco en la v330 y hasta hoy no se habían usado casi nunca:
  // `hayTratoPrevio` dependía de una nota escrita a mano. Desde v349 la
  // rama entra sorteada cada vez que hay memoria de mensajes anteriores,
  // o sea a diario. Cinco aperturas para una persona a la que se le
  // escribe todos los días es una rotación de semana.
  //
  // Las cinco nuevas respetan las dos reglas del bloque: la
  // identificación va en todas y va antes de pedir nada, y ninguna trae
  // frase escrita —solo el movimiento— porque una frase redactada dentro
  // de la instrucción sale copiada palabra por palabra.
  // OJO AL REDACTAR AQUÍ: invariantes.mjs cuenta las órdenes que ponen
  // la presentación DELANTE del asunto buscando cuatro giros literales,
  // y uno es «de ahí a la identificación». Esta entrada lo llevaba y
  // hacía saltar el control aunque el movimiento que describe sea el
  // contrario. En este pool esos cuatro giros no se usan, ni siquiera
  // para decir lo correcto: el detector no puede leer la intención.
  'Abre saludando con su nombre y sigue con que hoy vuelves a traer su rumbo; quién eres y de qué cuenta se cuelgan de esa misma frase.',
  'Abre por lo que hoy te trae a escribirle, con su nombre dentro de la frase y no encabezándola; quién eres y de qué cuenta van justo detrás.',
  'Abre con el saludo y su nombre y entra por lo que hoy sí puedes hacer por su cuenta, con la identificación colgada de la misma frase.',
  'Abre con el saludo y su nombre y sigue con cómo está hoy su cuenta, en pocas palabras; quién eres y de qué cuenta se cuelgan de esa misma frase.'
];

// Solo se suma cuando la memoria PRUEBA que ya se le escribió.
export const APERTURAS_PREVIO_CON_MEMORIA = [
  'Abre con el saludo y su nombre y sigue reconociendo que le has venido escribiendo, sin reprochárselo ni contar cuántas veces; la identificación se cuelga de esa frase.'
];

// Se conserva el nombre de siempre: lo leen los validadores y el
// espejo. Es la bolsa COMPLETA, la de quien sí tiene memoria detrás.
export const APERTURAS_ESTILO_PREVIO = [
  ...APERTURAS_PREVIO_BASE, ...APERTURAS_PREVIO_CON_MEMORIA
];

export const CIERRES_ESTILO_NEG = [
  'formula el cierre como dos caminos a elegir, en tono de invitación.',
  'formula el cierre como pregunta abierta y suave, sobre lo que sí esté a su alcance hoy.',
  'formula el cierre proponiendo tú el siguiente paso mínimo y pidiendo solo su "va".',
  'formula el cierre corto, de una frase, cálido y sin presión.',
  // v349: cuatro más. Cuatro cierres para la pantalla de negociación,
  // que es donde más veces seguidas se le escribe a la misma persona en
  // el mismo día, era la bolsa más chica del archivo.
  'formula el cierre reconociendo en media frase lo que él acaba de poner de su parte, y pregunta desde ahí.',
  'formula el cierre dejando la puerta abierta a que él proponga otra cosa, sin retirar lo que pides.',
  'formula el cierre en dos tiempos cortos: lo que tú haces de tu lado, y la pregunta.',
  'formula el cierre como una pregunta que se pueda contestar con una palabra, sin que parezca un requisito.'
];

export function estiloAleatorioIA(pool){ return pool[Math.floor(Math.random()*pool.length)]; }


// Derivadas de las tablas de arriba. Viven aquí y no en ia-mensajes.js
// porque dependen únicamente del contenido, no del entorno.
export const ETAPAS_IA_LABEL = Object.fromEntries(ETAPAS_IA.map(e=>[e.v, e.l]));
export const TONOS_IA_LABEL  = Object.fromEntries(TONOS_IA.map(t=>[t.v, t.l]));


// ═══════════════════════════════════════════════════════════════
// CONSTRUCTORES DE BLOQUE — segunda tanda
// ═══════════════════════════════════════════════════════════════
// Arman los bloques con los que se compone el prompt. Todos reciben
// el cliente ya cargado y devuelven texto; ninguno lee del teléfono.
// obtenerBloquePerfilIA recibe el perfil como argumento justamente
// por eso: antes lo sacaba de window.calidadPago, y del lado del
// servidor ese window no existe.

// ── Argumentos de convencimiento (el lado positivo). Tomados de "5 Puntos Básicos del Crédito"
// del manual del gestor, que el propio manual define como argumentos educativos para usar durante
// la conversación de cobranza. Van SEPARADOS de [CONSECUENCIAS PERMITIDAS] a propósito:
//   · consecuencias = lista cerrada de lo que se puede ADVERTIR (materia legal, art. 284 Bis).
//     No crece sin verificación contra el contrato.
//   · argumentos    = por qué al cliente le CONVIENE pagar. Sin riesgo legal, y es aquí donde
//     se puede ampliar y variar para persuadir más.
// No se incluye la mitad negativa del 5º punto del manual ("el bien NO es tuyo / puede estar
// sujeto a recuperación"): eso es advertencia de ejecución de la prenda, y para decirla haría
// falta (a) saber qué bien financió el crédito — la app no guarda ese dato — y (b) que el cliente
// haya sacado el tema primero. Sí se incluye la mitad positiva, que es como el manual titula el
// punto ("El bien es tuyo hasta que finalices tu último pago") y que funciona sin nombrar el
// producto. La guarda del cierre impide que el modelo la voltee a amenaza.
export function obtenerArgumentosIA(cuantos, perfil, solucionV, soloLista, gastados){
  // perfil ('buena'|'regular'|'batallozo'|null) y solucionV (valor de SOLUCIONES_IA) convierten
  // la ruleta en criterio: en vez de listar los 5 grupos siempre, se listan solo los que embonan
  // con esta persona y con la oferta elegida. Dos filtros:
  //   · solución: si la alternativa es liquidación o plan de pago, el grupo 1 (abono parcial)
  //     se excluye — "abone lo que tenga hoy" contradice "liquide el total" / "dividamos el
  //     atraso en plan" y produce mensajes incoherentes.
  //   · perfil: cada perfil tiene un orden de preferencia y se toman máximo 3 grupos.
  //     Batallozo excluye el historial crediticio como eje (suena a sermón para quien batalla).
  // Sin perfil ni solución (llamada legacy) el comportamiento es el original: los 5 grupos.
  // Los 5 argumentos rotan entre 4 facetas cada uno. Facetas ≠ sinónimos: cada variante ataca
  // el mismo hecho por un lado distinto (mecánica del costo, acceso a crédito, hábito, calma,
  // propiedad). Regla que TODAS deben cumplir, sin excepción: apuntar HACIA ADELANTE, a lo que
  // el cliente gana al pagar. Ninguna puede apuntar hacia atrás ("si no paga, pierde/le pesa"):
  // eso las convierte en advertencia, y las advertencias son materia de [CONSECUENCIAS
  // PERMITIDAS], que es lista cerrada por razones legales. Tampoco pueden nombrar el bien
  // financiado (la app no guarda ese dato) ni dar tasas, cifras o cláusulas.
  const pick = a => a[Math.floor(Math.random()*a.length)];
  const FACETAS = [
    [ // 1 · abono parcial y mecánica del moratorio
      'abonar hoy aunque sea una parte baja el saldo sobre el que corren los moratorios — dejarlo crecer sale más caro que irlo bajando de a poco',
      'no necesita juntar el total para empezar: cualquier abono de hoy ya reduce el saldo sobre el que se calcula el moratorio',
      'un abono parcial trabaja a su favor — entre antes baje el saldo, menos moratorio se le va generando encima',
      'ir bajando el saldo de a poco le sale más barato que esperar a juntar todo, porque el moratorio corre sobre lo que queda pendiente'
    ],
    [ // 2 · historial crediticio
      'ponerse al corriente cuida su historial crediticio, que es lo que define su acceso a crédito futuro aquí y en cualquier otra institución',
      'un historial de pago sano es lo que le abre la puerta al siguiente crédito cuando lo necesite',
      'regularizarse ahora es lo que mantiene su historial en buen estado para lo que venga después',
      'quedar al corriente hoy le sostiene el historial para cuando vuelva a necesitar financiamiento'
    ],
    [ // 3 · táctica de calendario según su ingreso
      'si cobra por semana o quincena, apartar el pago apenas recibe su sueldo evita que el dinero se le vaya en otras cosas',
      'adelantar el pago apenas le cae el sueldo lo deja cubierto antes de que el dinero se reparta',
      'apartar la cuota el mismo día que cobra vuelve el pago algo automático y deja de ser un pendiente cada semana',
      'si su ingreso entra en día fijo, amarrar el pago a ese día es la forma más simple de mantenerse al corriente'
    ],
    [ // 4 · tranquilidad / control
      'quedar al corriente le cierra el tema y ya solo sigue con su pago normal',
      'regularizar la cuenta le cierra el tema y lo deja enfocarse en otras cosas',
      'ponerse al día le devuelve el control de su crédito',
      'con la cuenta al corriente, su crédito vuelve a ser solo su cuota y nada más'
    ],
    [ // 5 · cierre del crédito y propiedad plena (5º punto del manual, solo su mitad positiva)
      'al cubrir el último pago, lo que financió queda completamente suyo y el crédito cerrado',
      'cada abono lo acerca al último pago, que es el que cierra el crédito y lo deja como dueño pleno de lo que financió',
      'lo que lleva pagado es avance real: terminar de cubrirlo es lo que cierra el crédito y le da la propiedad completa',
      'el último pago cierra el crédito de forma definitiva y lo deja con lo que financió enteramente suyo y sin deuda pendiente'
    ]
  ];
  // Índices: 0 abono/moratorio · 1 historial · 2 calendario · 3 tranquilidad · 4 propiedad
  //
  // ── EL ARGUMENTO QUE NO ROTABA NUNCA ──────────────────────────────
  // Aquí había un ORDEN DE PREFERENCIA fijo por perfil (`batallozo:
  // [0,2,3,4]`) y el llamador se quedaba con `.slice(0,1)`. Un orden
  // fijo más un corte fijo da un resultado FIJO: a un cliente batallozo
  // le tocaba el grupo 0 —el del moratorio— en el 100% de sus mensajes,
  // medido en 400 series de seis. Lo único que rotaba era cuál de las
  // cuatro facetas del mismo grupo, o sea la redacción. De ahí el
  // síntoma: «los mensajes cambian pero lo del moratorio nunca cambia».
  //
  // Ahora es una BOLSA PONDERADA con las gastadas al fondo, que es el
  // mismo mecanismo que ya usaban obtenerPersuasionIA y
  // obtenerBeneficiosIA. Peso 0 = fuera del sorteo, y ahí se conservan
  // las dos exclusiones que sí eran criterio y no accidente:
  //   · 'buena' no lleva el moratorio — no se le explica mecánica de
  //     mora a quien lleva el crédito al día; suena a sermón.
  //   · 'batallozo' no lleva el historial crediticio — apelar al buró
  //     con quien batalla para pagar aleja en vez de mover.
  const PESO_PERFIL = {            //  0    1    2    3    4
    buena:     [0, 4, 2, 3, 3],
    regular:   [1, 3, 4, 3, 3],
    // ── v357: BAJA DE 3 A 1 ──────────────────────────────────────
    // Es el ÚNICO concepto que entra al mensaje por cuatro puertas
    // distintas: este argumento, el beneficio `base_intereses`, un
    // movimiento de la palanca `escasez` y —en presión alta— la lista
    // de [CONSECUENCIAS PERMITIDAS]. Con peso 3 aquí salía en el 24%
    // de los prompts y alguna de las cuatro en el 36%.
    //
    // Con peso 1 queda como uno más. La compuerta del constructor cierra
    // además las puertas sobrantes cuando dos coinciden.
    batallozo: [1, 0, 4, 4, 3],
  };
  const IDS = ['arg_moratorio','arg_historial','arg_calendario','arg_tranquilidad','arg_propiedad'];
  let vivos = [0,1,2,3,4];
  // 'abone lo que tenga' contradice 'liquide el total' y 'dividamos el atraso'.
  if(solucionV==='liquidacion' || solucionV==='plan') vivos = vivos.filter(i=>i!==0);
  // Sin perfil (llamada legacy de centro-envio y del camino v1) el
  // comportamiento es el de siempre: los cinco grupos, en orden. Ese
  // camino no tiene memoria de cliente y cambiarlo aquí sería tocar un
  // mensaje que nadie pidió tocar.
  if(!perfil || !PESO_PERFIL[perfil]){
    const todos = vivos.map(i=>pick(FACETAS[i]));
    if(soloLista) return vivos.map((i,n)=>({ v: IDS[i], txt: todos[n] }));
    const usaL = cuantos || 'uno, a lo más dos';
    return `[ARGUMENTOS DE CONVENCIMIENTO] Por qué le conviene a él pagar. Apóyate en ${usaL} — el que embone con el ÁNGULO indicado más abajo. No los enumeres ni los uses todos:\n${todos.map(x=>'- '+x).join('\n')}\nUsa estos argumentos SIEMPRE en positivo, como lo que el cliente gana al pagar. No los reformules como advertencia de lo que puede perder, ni menciones qué bien financió el crédito (ese dato no lo tienes) ni que pueda quedar sujeto a garantía o recuperación.`;
  }
  const pesos = PESO_PERFIL[perfil];
  const gast = new Set(gastados || []);
  const bolsa = [];
  for(const i of vivos){
    let k = pesos[i];
    if(!k) continue;                       // peso 0 = excluido por criterio
    if(gast.has(IDS[i])) k = 1;            // recién usado: al fondo, nunca fuera
    for(let j=0;j<k;j++) bolsa.push(i);
  }
  // Red de seguridad: la tranquilidad aplica a cualquier perfil.
  if(!bolsa.length) bolsa.push(3);
  // Se sortean hasta tres grupos. El llamador de v2 se queda con el
  // primero (el argumento de apoyo es UNO); el camino con `cuantos` los
  // lista. En ambos casos lo que importa es que el primero salga de un
  // sorteo y no de una posición fija en una lista de preferencia.
  const cuantosGrupos = Math.min(3, new Set(bolsa).size);
  const idx = [];
  while(idx.length < cuantosGrupos && bolsa.length){
    const p = Math.floor(Math.random()*bolsa.length);
    const i = bolsa[p];
    if(!idx.includes(i)) idx.push(i);
    bolsa.splice(p,1);
  }
  const args = idx.map(i=>pick(FACETAS[i]));
  // v2 arma su propio bloque; así no se duplica el pool verificado. Devuelve
  // {v,txt} para que el llamador pueda registrar cuál se gastó: sin el id, la
  // memoria no tiene contra qué comparar y la rotación vuelve a ser azar.
  if(soloLista) return idx.map((i,n)=>({ v: IDS[i], txt: args[n] }));
  const usa = cuantos || 'uno, a lo más dos';
  return `[ARGUMENTOS DE CONVENCIMIENTO] Por qué le conviene a él pagar. Apóyate en ${usa} — el que embone con el ÁNGULO indicado más abajo. No los enumeres ni los uses todos:\n${args.map(x=>'- '+x).join('\n')}\nUsa estos argumentos SIEMPRE en positivo, como lo que el cliente gana al pagar. No los reformules como advertencia de lo que puede perder, ni menciones qué bien financió el crédito (ese dato no lo tienes) ni que pueda quedar sujeto a garantía o recuperación.`;
}

// ── Perfil de pago → estrategia de comunicación. Usa window.calidadPago(c) (ya calculado por la app)
// SOLO para calibrar cómo hablarle al cliente: qué argumento pega y qué sobra. NUNCA genera ni
// sugiere montos, descuentos ni condiciones — eso sigue siendo territorio de PAX y de la
// [ALTERNATIVA A OFRECER] manual. Si hay alternativa explícita, esa manda sobre el perfil.
// El perfil ENTRA como argumento en vez de leerse de window.calidadPago:
// esta función se comparte con el servidor, donde no hay window. Quien
// llama sigue siendo quien lo calcula, con la misma función de siempre.
export function obtenerBloquePerfilIA(c, perfil){
  // null es una respuesta legítima (un cliente tipo ruta no tiene perfil).
  // undefined significa que quien llama olvidó pasarlo, y eso borraría
  // un bloque del prompt sin que nadie lo note: se avisa en consola en
  // vez de degradar el mensaje en silencio.
  if(perfil === undefined) console.warn('[IA] obtenerBloquePerfilIA sin perfil: el bloque se omite.');
  const q = perfil ?? null;
  const instr = q && PERFILES_PAGO_IA[q];
  if(!instr) return '';
  return `[PERFIL DEL CLIENTE] Cómo calibrar la persuasión con esta persona. No cambia el TONO elegido, no levanta ningún límite, y si más abajo hay una ALTERNATIVA A OFRECER explícita, esa define qué opción ofrecer — el perfil solo calibra cómo decirlo:\n${instr}`;
}

// ── Avance real del crédito: el argumento más fuerte que existe cuando el cliente ya recorrió
// la mayor parte (apela al esfuerzo ya invertido, es verificable y legalmente limpio). Solo se
// activa con ≥50% de avance — "lleva 3 de 40" desanima en vez de motivar. Como pagosRealizados
// puede ir atrás de la realidad (pagos hechos aún no capturados), el registro es un PISO:
// "al menos N" es siempre verdadero; una cifra exacta de lo que falta podría no serlo.
export function obtenerBloqueAvanceIA(c, incluirMonto){
  const total = c.numeroPagos||0;
  const hechos = c.pagosRealizados||0;
  if(c.tipo==='ruta' || total<=0 || hechos<=0) return '';
  // Con el monto EXCLUIDO no se le dan números al modelo: dos rondas de prohibición no bastaron
  // para evitar que dedujera el monto multiplicando pagos × cuota. Sin pagos ni total no hay
  // nada que multiplicar — el avance se expresa solo como proporción cualitativa.
  if(!incluirMonto){
    const prop = hechos/total;
    // CUATRO TRAMOS, no dos. Debajo de la mitad el argumento cambia de
    // naturaleza: no es "ya casi terminas", es "ya tienes el hábito
    // hecho". Decirle "ya recorriste más de la mitad" a alguien que va
    // en la tercera parte es mentirle, y el cliente lo sabe mejor que
    // la app.
    const nivel = prop>=0.9  ? 'está a nada de terminar su crédito — la parte difícil ya la hizo'
               : prop>=0.75 ? 'ya cubrió la mayor parte de su crédito'
               : prop>=0.5  ? 'ya recorrió más de la mitad de su crédito'
               // "viene sosteniéndolo" era una afirmación sobre su
               // CONDUCTA, y esta función solo sabe cuántos pagos lleva:
               // no sabe nada del atraso. A un cliente con seis semanas
               // encima eso le dice que ha sido constante, y es falso.
               // Se deja solo el hecho: cuántos pagos hay, sin calificar
               // cómo los hizo.
               : prop>=0.25 ? 'ya lleva un tramo hecho de su crédito'
               :              'ya arrancó su crédito y tiene pagos hechos';
    return `[AVANCE REAL] Este cliente ${nivel}. Si embona con el ÁNGULO, úsalo como argumento: lo que ya pagó es avance real y sería una pena frenarse ahora. Exprésalo SOLO así, como proporción cualitativa — no menciones números de pagos, ni cuántos le faltan, ni ningún monto.`;
  }
  return `[AVANCE REAL] Este cliente ya cubrió al menos ${hechos} de los ${total} pagos de su crédito. Si embona con el ÁNGULO, es tu mejor argumento: lo que ya pagó es avance real y está más cerca de terminar que de empezar — sería una pena frenarse ahora. OJO: el registro puede ir un paso atrás de la realidad, así que menciónalo siempre como piso ("ya lleva al menos ${hechos} pagos cubiertos", "ya recorrió la mayor parte de su crédito") y nunca afirmes una cifra exacta de lo que le falta, ni lo conviertas en dinero: PROHIBIDO multiplicar pagos por la cuota para deducir un monto de atraso o saldo.`;
}

// ═══ MOTOR DE VARIEDAD ═══
// El problema real de la monotonía: la variación por dados actúa sobre el contenido (ángulos,
// argumentos), pero la APERTURA y el CIERRE — lo primero y lo último que se lee — convergen a
// 2-3 fórmulas porque el formato fija presentación+firma y el few-shot solo muestra 3 saludos.
// Y la anti-repetición era POR CLIENTE, pero el gestor lee sus mensajes ENTRE clientes.
// Tres piezas: (1) estilos de apertura/cierre que dictan CÓMO tejer lo obligatorio, rotando;
// (2) memoria GLOBAL de fórmulas quemadas (últimas 6 aperturas y cierres reales, de cualquier
// cliente) que se le muestran al modelo como prohibidas; (3) namespaces por herramienta.
// ── ANCLAJE TEMPORAL ──
// El modelo NO tiene reloj ni calendario: no sabe qué día es hoy. Sin este bloque, el estilo de
// apertura que pide nombrar el día ("Buen jueves…") era lo ÚNICO que el modelo veía sobre días
// de la semana, así que copiaba el ejemplo literal y mandaba "buen jueves" cualquier día.
// Mismo problema latente con "mañana es su día de pago" y con el saludo por hora.
// Se recalcula en cada generación (no es constante de módulo): la app se deja abierta días.
// LA ZONA VA FIJA, NO LA DEL RELOJ DE LA MÁQUINA.
//
// Usaba new Date() con getHours()/getDay(), que dan la hora LOCAL de quien
// ejecuta. En el teléfono eso es Tampico y estaba bien; en Netlify es UTC,
// seis horas adelante — y el servidor es el camino normal.
//
// Se veía así, y son exactamente esas seis horas:
//   viernes 18:00 en Tampico  →  sábado 00:00 UTC   → decía "sábado"
//   martes  15:00 en Tampico  →  martes 21:00 UTC   → decía "buenas noches"
//
// Es el mismo fallo que ya costó una investigación con fechaAMs() y la
// medianoche UTC contra la local. Aquí se cierra fijando la zona: el mismo
// código da el mismo día y la misma hora lo ejecute el teléfono o Lambda.
// Se exporta (v418) para ia-entrada.js: el modo crudo calcula las fechas
// del cliente en la zona del teléfono, y ésta es la de respaldo.
export const ZONA_GESTOR = 'America/Monterrey';   // Tampico, Tamaulipas · UTC−6 todo el año

/** Partes de la fecha en la zona del gestor, corra donde corra. */
function _ahoraEnZona(){
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_GESTOR, hour12: false,
    year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', weekday:'short'
  }).formatToParts(new Date());
  const p = {};
  for (const x of f) p[x.type] = x.value;
  const IDX = {Sun:0, Mon:1, Tue:2, Wed:3, Thu:4, Fri:5, Sat:6};
  return {
    dia: IDX[p.weekday] != null ? IDX[p.weekday] : new Date().getDay(),
    fecha: Number(p.day), mes: Number(p.month) - 1, anio: Number(p.year),
    h: Number(p.hour) % 24, min: p.minute
  };
}

/**
 * ¿Estamos dentro del horario en que se puede contactar a un deudor?
 *
 * 8:00 a 21:00, huso horario del domicilio del deudor. Es la disposición
 * vigente de CONDUSEF (2022); la anterior decía 7:00-22:00 y sigue
 * circulando, por eso el rango va escrito aquí una sola vez.
 *
 * La app YA lo respeta en los avisos programados —"Nunca fuera del
 * horario permitido de contacto"— pero no miraba nada al generar y
 * enviar un mensaje. Y esa es la vía por la que de verdad se contacta.
 *
 * Se usa la misma zona fija que el bloque [HOY]: en Netlify sería UTC y
 * daría por fuera de horario media tarde.
 */
export function dentroDeHorarioIA(){
  const h = _ahoraEnZona().h;
  return { ok: h >= 8 && h < 21, hora: h };
}

export function bloqueHoyIA(){
  const d=_ahoraEnZona();
  const DIAS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
  const MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const h=d.h;
  const saludo = h<12 ? 'buenos días' : (h<19 ? 'buenas tardes' : 'buenas noches');
  const momento = h<12 ? 'mañana' : (h<19 ? 'tarde' : 'noche');
  const hhmm = `${h}:${d.min}`;
  return `[HOY — DATO REAL, ES LA ÚNICA FUENTE VÁLIDA DE FECHA Y HORA]
Hoy es ${DIAS[d.dia]} ${d.fecha} de ${MESES[d.mes]} de ${d.anio}. Son las ${hhmm}, es de ${momento}.
- Si nombras el día de la semana, tiene que ser "${DIAS[d.dia]}". PROHIBIDO nombrar cualquier otro.
- Si saludas por momento del día, es "${saludo}". PROHIBIDO otro.
- Los días que aparezcan en ejemplos, estilos de apertura o instrucciones son SOLO formato: nunca son el día de hoy.
- No digas "mañana", "ayer", "esta semana" ni "el fin de semana" salvo que puedas calcularlo contra esta fecha real.`;
}

// ── Saldo calculado SOLO para convenios con datos completos. Para ruta (sin numeroPagos ni
// cuota de convenio) devuelve 0: la fórmula (numeroPagos − pagos) × cuota daba NaN con ruta,
// viajaba como "monto_en_atraso: NaN" y el modelo lo "arreglaba" inventando cifras ($1, etc.).
export function calcularSaldoConvenioIA(c){
  if(!c || c.tipo==='ruta') return 0;
  const total=c.numeroPagos, cuota=c.cuotaSemanal;
  if(!(total>0) || !(cuota>0)) return 0;
  const s=Math.round(Math.max(0,(total-(c.pagosRealizados||0))*cuota));
  return isFinite(s)?s:0;
}

// ── EL DINERO SE FORMATEA EN CÓDIGO, NO EN EL MODELO ─────────────────
// Antes [DATOS_CLIENTE] mandaba `monto_en_atraso: 1050` y el [FORMATO]
// le pedía al modelo "preséntalo como moneda mexicana (1050 → $1,050)".
// Eso es una operación aritmética hecha por el modelo, y es justo la
// puerta por la que 1050 sale escrito como $1,500 sin que nada lo note.
//
// Ahora el número llega ya escrito tal cual debe aparecer en el mensaje.
// El modelo solo puede COPIARLO, y como el string que se le dio y el que
// debe salir son idénticos, el guardrail puede verificar la coincidencia
// exacta (ver `cifrasEsperadas` en ia-guardrail.js). Sin esto, verificar
// la cifra obligaría a reimplementar aquí el formateo que hace el modelo.
export function formatearMontoIA(n){
  const v = Math.round(Number(n));
  if(!isFinite(v) || v <= 0) return '';
  return '$' + v.toLocaleString('es-MX');
}

// ── Sanitización: arma [DATOS_CLIENTE] solo con lo que realmente existe, sin líneas negativas
// ("NO menciones X") que el modelo puede terminar interpretando como pie para inventar X.
// BLINDAJE ruta/NaN: ninguna línea numérica se emite con 0, NaN o valor inválido — una línea
// "cuota_semanal: 0" o "monto_en_atraso: NaN" invita al modelo a inventar. semanasAtraso es
// el atraso manual capturado por el gestor (opcional).
// ══════════════════════════════════════════════════════════════════
// EL NOMBRE: SE RESUELVE AQUÍ, NO SE LE PIDE AL MODELO
// ══════════════════════════════════════════════════════════════════
// ESTA ES LA MARCA DE MÁQUINA MÁS FUERTE QUE TENÍA EL MENSAJE, y estuvo
// tres versiones a la vista sin que la miráramos: el saludo salía con el
// nombre legal completo de la base — "Buenos días, Karla Maria Ortiz
// Revilla" —. Nadie saluda así a nadie. El resto del mensaje puede estar
// perfecto y el primer renglón ya delató que lo escribió un sistema.
//
// POR QUÉ ESTABA ASÍ, que era una razón buena: la cartera trae los
// nombres en DOS ÓRDENES —unos empiezan por nombre de pila ("Kenia
// Judith Ruvalcaba Hernández") y otros por apellido ("YANEZ ESPINOZA
// JORGE ALBERTO")—. Partir por el primer espacio saluda a media cartera
// por su apellido, y no se nota: el mensaje sale perfecto y dirigido a
// "Don Yanez". Así que se optó por escribirlo completo y no adivinar.
//
// El comentario de aquella decisión decía "hasta que exista el
// diccionario de nombres de pila". Esto es ese diccionario.
//
// CÓMO DECIDE, y por qué no adivina:
//   · Un token es PILA si está en la lista de nombres de pila.
//   · Un token es APELLIDO si está en la lista de apellidos.
//   · Los nombres de pila van SEGUIDOS, en un solo bloque. Se busca el
//     bloque contiguo más largo de tokens de pila que NO sean también
//     apellido conocido.
//   · Si el bloque no aparece, o si el token es ambiguo en toda la
//     cadena (Reyes, Cruz, Guzmán son las dos cosas), NO se inventa:
//     devuelve el nombre completo, que es lo que hacía antes. El fallo
//     se degrada al comportamiento viejo, nunca a un saludo equivocado.
//
// LA REGLA DE ARQUITECTURA QUE APLICA: JS calcula, el modelo presenta.
// Pedirle al modelo que deduzca cuál palabra es el nombre era pedirle un
// cálculo, y encima uno que no se puede verificar. Resuelto aquí se
// prueba con `node`, y de paso se caen 249 palabras de [LEY] que
// explicaban cómo hacer esa deducción.

// Nombres de pila frecuentes en la cartera y en la región. No pretende
// ser exhaustiva: pretende cubrir lo común y CALLARSE en lo demás.
// ── POR QUÉ ESTÁN PARTIDAS EN DOS (v321) ────────────────────────────
// Angel saluda "señorita Yesenia Marlen": trato de cortesía + nombre de
// pila. Para poner el trato hay que saber el género, y eso NO se le deja
// al modelo — es un cálculo, y los cálculos se hacen en JS donde se
// prueban con `node`. Un "señor" a una clienta no es un matiz de estilo,
// es un mensaje que ya salió.
//
// La unión de las dos sigue siendo PILAS_IA, así que nombrePilaIA se
// comporta exactamente igual que antes. Lo único nuevo es que ahora se
// puede preguntar de qué lado cayó.
const PILAS_M_IA = new Set(`jose maria juan luis carlos jesus miguel francisco antonio alejandro
manuel pedro ricardo fernando jorge roberto rafael daniel eduardo javier sergio raul oscar
victor hector arturo mario ramon enrique alberto andres angel armando cesar diego emilio
esteban felipe gerardo gilberto gustavo ignacio isaac isaias israel ivan jaime joaquin
jonathan julio leonardo marco martin mauricio nestor noe omar pablo patricio rene ruben
salvador samuel santiago saul sebastian tomas ulises vicente abel adrian agustin alan
alfonso alfredo amado anibal aaron benjamin bernardo bruno camilo cain cristian cristobal
damian dario david edgar edwin efrain elias erick ernesto everardo fabian fidel gabriel
genaro german gonzalo gregorio guillermo heriberto hugo humberto isidro jacobo jairo
jeronimo joel johan josue lazaro leonel lorenzo lucas luciano macario marcelo marcos
mateo matias maximiliano nicolas norberto octavio orlando osvaldo pascual paulo porfirio
rodolfo rodrigo rogelio rolando romulo sabino silvestre simon teodoro valentin wilfrido
yahir zacarias`.trim().split(/\s+/));

const PILAS_F_IA = new Set(`ana maria guadalupe juana margarita veronica leticia rosa francisca elizabeth alejandra
patricia laura teresa carmen gabriela martha adriana silvia claudia yolanda alicia blanca
sandra angelica araceli beatriz berenice brenda carolina cecilia cristina daniela diana
dolores elena elsa emilia erika esmeralda esperanza estela eva fabiola fernanda flor
gloria graciela irene iris irma isabel itzel jazmin jessica josefina judith julia karina
karla katia kenia leslie liliana lourdes lucia luz magdalena mariana maribel marisol
mayra mercedes mireya monica nancy naomi natalia nayeli nelly nora norma olga paola
paulina perla pilar rocio rosalba rosario ruth sara sofia soledad susana tania valeria
vanessa veronika viviana ximena yesenia yuridia zoila abigail alondra amalia anahi
andrea antonia araceli aurora belen bertha bianca camila catalina clara concepcion
consuelo denisse dulce edith elvia estefania eugenia evelyn felipa gisela griselda
hilda ines ivonne janet joselyn juanita lidia lilia lorena lucero luisa manuela marcela
margarita marlene micaela miriam nadia noemi obdulia ofelia oralia patricia petra
raquel rebeca reyna rita roxana selene sonia tere tomasa trinidad virginia wendy
yadira yazmin marlen marlenne yatziri dayana melany brisa itzayana ailin`.trim().split(/\s+/));

// La unión. Es literalmente lo que había antes de partirlas, y es lo que
// sigue usando nombrePilaIA: partirlas no cambia una sola decisión suya.
const PILAS_IA = new Set([...PILAS_M_IA, ...PILAS_F_IA]);

// ── LOS QUE NO DICEN EL GÉNERO ──────────────────────────────────────
// Nombres que se ponen a hombres y a mujeres en la región. Con éstos NO
// se pone trato: se saluda solo con el nombre, igual que hoy. Es la misma
// política conservadora de nombrePilaIA — callarse cuando no se sabe, en
// vez de acertar el 80% de las veces y ofender el 20%.
//
// "maria" cae aquí sola, sin necesidad de listarla: está en los dos sets
// por "José María". Se listan las que NO se resuelven por pertenencia.
const PILAS_AMBIGUAS_IA = new Set(`guadalupe trinidad rosario concepcion carmen refugio
cruz reyes jesus rene natividad socorro remedios asuncion dolores angeles santos
consuelo esperanza`.trim().split(/\s+/));

// ── EL TRATO ES UNA PALABRA Y ESTÁ AQUÍ A PROPÓSITO ─────────────────
// Angel escribe "señorita" a las clientas. No es lo que dictaría un
// manual —"señora" evita el problema de la edad— pero es lo que él usa y
// lo que le funciona. Se deja en una constante para que cambiarlo sea
// una palabra y no una búsqueda por quince ejemplos.
export const TRATO_F_IA = 'señorita';
export const TRATO_M_IA = 'señor';

/**
 * Devuelve "señor", "señorita" o cadena vacía a partir del nombre de pila.
 *
 * Decide por el PRIMER token del nombre de pila y solo cuando ese token
 * está en uno de los dos sets y no en el otro ni en la lista de ambiguos.
 * En cualquier otro caso devuelve '' y el mensaje sale sin trato, que es
 * exactamente como salía antes de la v321.
 */
export function tratoIA(pila){
  const t = _sinAcentos(String(pila || '').trim().split(/\s+/)[0] || '');
  if(!t) return '';
  if(PILAS_AMBIGUAS_IA.has(t)) return '';
  const m = PILAS_M_IA.has(t), f = PILAS_F_IA.has(t);
  if(m && f) return '';
  if(m) return TRATO_M_IA;
  if(f) return TRATO_F_IA;
  return '';
}

// Apellidos frecuentes. Sirven para DESEMPATAR, no para decidir solos:
// "Reyes", "Cruz" o "Guzmán" son nombre y apellido a la vez.
const APELLIDOS_IA = new Set(`hernandez garcia martinez lopez gonzalez perez rodriguez sanchez
ramirez cruz flores gomez morales vazquez reyes jimenez torres diaz ruiz ortiz ramos
aguilar mendoza castillo chavez juarez moreno romero herrera medina guzman rivera
dominguez silva vargas contreras estrada espinoza salazar guerrero nunez delgado rojas
ibarra campos cabrera padilla miranda cortes luna soto solis alvarado castro vega
fuentes carrillo rosas robles santiago maldonado valdez marquez rangel trejo mejia
zamora bautista rios acosta duran macias pena cervantes navarro velazquez ochoa
sandoval alvarez santos figueroa galvan pacheco lara valencia camacho tapia franco
munoz saldana zuniga barrera aguirre cardenas escobar leal montes olvera ponce quintero
salinas serrano tovar villarreal yanez revilla ruvalcaba angeles arellano avalos
avila banuelos becerra benitez bernal betancourt bravo briones calderon cano cantu
carranza casillas ceballos cisneros colunga corona coronado covarrubias davila
elizondo enriquez esparza esquivel fierro galindo gallardo gallegos gamboa garza
gaytan godinez granados grimaldo gutierrez hinojosa huerta lozano lugo magana
manzanares marroquin mata melendez mercado meza molina mondragon monsivais montoya
mora murillo nava negrete nieto olivares orozco ortega osorio palacios paredes parra
pantoja pineda pizarro plata portillo prado puente quiroz ramon rendon renteria
resendiz reza rincon rivas rocha rodarte roman rosales rubio saenz salas salgado
samaniego sepulveda sierra sosa suarez tamez tellez teran tijerina toledo trevino
urbina uribe valdivia valle vallejo vera verduzco villa villalobos villanueva
villegas zapata zavala zepeda`.trim().split(/\s+/));

// Partículas que pertenecen al apellido y nunca al nombre de pila.
const PARTICULAS_IA = new Set(['de','del','la','las','los','y','san','santa']);

const _sinAcentos = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * ¿Esta palabra es SOLO apellido: un apellido conocido (APELLIDOS_IA) que no
 * es también nombre de pila (PILAS_IA)? «Torres», «Alvarez» sí; «Santiago» y
 * «Ramon» no (son las dos cosas), ni lo que no está en la lista. La usa el
 * banco de recados (clienteAnteTercero) para reconocer el orden
 * apellido-nombre sin pila segura.
 */
export function soloApellidoIA(w){ const t = _sinAcentos(String(w || '').trim()); return APELLIDOS_IA.has(t) && !PILAS_IA.has(t); }

/** ¿Esta palabra es un nombre de pila conocido (PILAS_IA)? «Juan», «Reyna» sí; «Sifuentes» y lo que no está en la lista, no. */
export function esPilaIA(w){ return PILAS_IA.has(_sinAcentos(String(w || '').trim())); }

/** "KARLA" -> "Karla"; "GONZALEZ" -> "Gonzalez". Solo cambia la caja. */
function _caja(t){
  const s = String(t);
  if(PARTICULAS_IA.has(_sinAcentos(s))) return s.toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

/**
 * Separa el nombre completo de la base en nombre de pila y apellidos.
 *
 * @param   {string} completo  tal como viene en `cliente.nombre`
 * @returns {{pila:string, apellidos:string, completo:string, seguro:boolean}}
 *          `seguro:false` significa NO SÉ: usa `completo` y no saludes por
 *          la pila. Nunca devuelve una pila en la que no confíe.
 */
export function nombrePilaIA(completo){
  const crudo = String(completo || '').trim().replace(/\s+/g, ' ');
  const vacio = { pila:'', apellidos:'', completo:'', seguro:false };
  if(!crudo) return vacio;

  const tokens = crudo.split(' ');
  const bonito = tokens.map(_caja).join(' ');

  // Una sola palabra: es lo que hay, y ya. Ni se parte ni se completa.
  if(tokens.length === 1) return { pila:bonito, apellidos:'', completo:bonito, seguro:true };

  const norm = tokens.map(_sinAcentos);
  const esPila = norm.map(t => PILAS_IA.has(t));
  const esApe  = norm.map(t => APELLIDOS_IA.has(t));

  // Un token cuenta como pila SOLO si no es también apellido conocido.
  // "Reyes Cruz Maria Guadalupe" no puede resolverse por los dos primeros.
  const soloPila = norm.map((_, i) => esPila[i] && !esApe[i]);

  // ── LA PARTÍCULA NO PARTE EL NOMBRE ────────────────────────────────
  // "MARIA DE LOURDES SANCHEZ PEREZ" daba pila "Maria" y apellidos "de
  // Lourdes Sanchez Perez": el "de" cortaba el bloque y Lourdes se iba
  // con los apellidos. Una partícula ENTRE dos nombres de pila pertenece
  // al nombre; entre nombre y apellido, al apellido. Se distingue por lo
  // que viene detrás.
  for(let i = 1; i < norm.length - 1; i++){
    if(PARTICULAS_IA.has(norm[i]) && soloPila[i-1] && soloPila[i+1]) soloPila[i] = true;
  }

  // El bloque contiguo más largo de nombres de pila inequívocos.
  let mejorIni = -1, mejorLen = 0, ini = -1, len = 0;
  for(let i = 0; i <= soloPila.length; i++){
    if(soloPila[i]){ if(ini < 0) ini = i; len++; }
    else { if(len > mejorLen){ mejorLen = len; mejorIni = ini; } ini = -1; len = 0; }
  }
  if(mejorLen === 0) return { pila:'', apellidos:'', completo:bonito, seguro:false };

  // Un bloque que se come TODO el nombre no distingue nada: "Maria Jose"
  // puede ser pila entera o pila+apellido. No se arriesga.
  if(mejorLen === tokens.length) return { pila:'', apellidos:'', completo:bonito, seguro:false };

  // Dos de pila como mucho: "Jose Luis Antonio" se saluda "Jose Luis".
  // Con partícula caben tres, porque "Maria de Lourdes" es UN nombre y
  // cortarlo en "Maria de" es peor que no cortarlo.
  const conParticula = PARTICULAS_IA.has(norm[mejorIni + 1] || '');
  const corte = Math.min(mejorLen, conParticula ? 3 : 2);
  const pila = tokens.slice(mejorIni, mejorIni + corte).map(_caja).join(' ');
  const apellidos = tokens
    .filter((_, i) => i < mejorIni || i >= mejorIni + mejorLen)
    .map(_caja).join(' ');

  return { pila, apellidos, completo:bonito, seguro:true };
}


// `montoPropuesto` es el PAGO SUGERIDO: la cantidad que el gestor va a
// pedir hoy, leída del PAX o del respaldo del banco. No es el atraso —
// corre por encima de él— así que NO puede viajar con la etiqueta
// `monto_en_atraso`: eso le diría al cliente que debe una cantidad que
// no debe, y eso sí expone al gestor.
export function construirBloqueDatosIA(c, cuotaNum, saldoNum, telefono, nombreGestor, incluirMonto, semanasAtraso, unidadAtraso, montoPropuesto){
  // ── UN CAMPO AUSENTE ESCRIBIA LA PALABRA "undefined" ─────────────
  // Con `numCliente` ausente (no vacio: ausente) la plantilla producia
  // `numero_cliente: "undefined"`. Y en la misma peticion el prompt dice
  // "no tienes su numero de cliente, no lo inventes ni lo pidas": una
  // orden y un dato que la contradice. Lo que no existe no se nombra.
  const l = [];
  // Se resuelve arriba porque lo leen DOS sitios de aqui abajo: la cuota
  // semanal y la cifra de dinero. Ver la nota junto a pago_a_proponer.
  const _propuesto = Math.round(Number(montoPropuesto) || 0);
  const _hayPropuesto = incluirMonto && _propuesto > 0 && isFinite(_propuesto);
  const _nom = String((c && c.nombre) || '').trim();
  const _cta = String((c && c.numCliente) || '').trim();
  if(_nom) l.push(`cliente: "${_nom}"`);
  // ── EL NOMBRE CON EL QUE SE SALUDA, YA RESUELTO ───────────────────
  // Antes iba solo `cliente` con el nombre legal completo y el prompt
  // gastaba 249 palabras explicandole al modelo como deducir cual de
  // esas palabras era el nombre de pila. Ahora se lo damos hecho.
  // Cuando nombrePilaIA no lo sabe, este campo NO viaja y la [LEY] cae
  // sola a saludar con el nombre completo, que es lo que hacia antes.
  const _pila = nombrePilaIA(_nom);
  if(_pila.seguro && _pila.pila) l.push(`nombre_para_saludar: "${_pila.pila}"`);
  // El trato solo viaja cuando tratoIA está seguro. Si no viene, la
  // [LEY] manda saludar sin él — nunca inventarlo.
  const _trato = (_pila.seguro && _pila.pila) ? tratoIA(_pila.pila) : '';
  if(_trato) l.push(`trato_para_saludar: "${_trato}"`);
  if(_cta) l.push(`numero_cliente: "${_cta}"`);
  // La cuota también queda detrás del checkbox: para el usuario, checkbox apagado = CERO
  // cifras en el mensaje (el modelo etiquetaba bien la cuota, pero una cifra es una cifra).
  if(incluirMonto && !_hayPropuesto && cuotaNum>0 && isFinite(cuotaNum)) l.push(`cuota_semanal: "${formatearMontoIA(cuotaNum)}"`);
  if(c.diaPago) l.push(`dia_pago: "${c.diaPago}"`);
  // ── UNA SOLA CIFRA DE DINERO DEL CLIENTE, Y SE DECIDE AQUÍ ────────
  // No en el llamador: la ficha, el número libre y el servidor arman
  // este bloque por caminos distintos, y elegir en cada uno serían tres
  // sitios que se desincronizan — la misma razón por la que la cifra se
  // apaga dentro de construirSystemPromptV2IA y no fuera.
  //
  // Y no es una preferencia de estilo. Con las dos cifras en el bloque,
  // el modelo escribe las dos, y un mensaje que dice "traes $760 de
  // atraso, abona $1,050" se lee como que la cantidad está a discusión.
  // Es el mismo fallo medido con la oferta del PAX: dos cifras del
  // mismo eje en el 80% de las combinaciones.
  // La cuota semanal también se calla con propuesta. Está detrás de
  // `incluirMonto` desde siempre con el motivo escrito —«una cifra es
  // una cifra»— y aquí pesa más: la [LEY] de esta rama ordena una sola
  // cifra de dinero en el mensaje, y dejar la cuota en el bloque sería
  // darle al modelo una segunda y prohibirle usarla en la misma
  // petición. Es la contradicción que esta versión vino a cerrar, por
  // la otra puerta.
  if(_hayPropuesto) l.push(`pago_a_proponer: "${formatearMontoIA(_propuesto)}"`);
  else if(incluirMonto && saldoNum>0 && isFinite(saldoNum)) l.push(`monto_en_atraso: "${formatearMontoIA(saldoNum)}"`);
  // unidadAtraso ('dias'|'semanas', default semanas) — el nombre del campo debe nombrar la unidad
  // real: confundir días con semanas infla el atraso percibido ~7x en lo que el modelo escribe.
  if(semanasAtraso>0 && isFinite(semanasAtraso)) l.push(`${unidadAtraso==='dias'?'dias_de_atraso':'semanas_de_atraso'}: ${semanasAtraso}`);
  if(telefono) l.push(`telefonos_contacto: "${telefono}"`);
  // ── EL NOMBRE DEL GESTOR NO ES UN DATO DEL CLIENTE (v353) ─────────
  // Estaba aquí, en el bloque que se titula DATOS_CLIENTE, entre
  // `numero_cliente` y `monto_en_atraso`. El modelo lo trataba como lo
  // que el rótulo dice que es: un hecho MÁS sobre la cuenta, para
  // tejer en la frase junto a los otros. De ahí salía la tercera
  // persona —«las cuentas que le lleva Angel Ubaldo de Controla Mx en
  // Banco Azteca»— con el gestor hablando de sí mismo como si fuera
  // un tercero, y en plural.
  //
  // No se copiaba de ningún ejemplo: de los 109 ejemplos del archivo,
  // 96 se presentan en PRIMERA persona y NINGUNO en tercera. Era el
  // sitio del campo lo que lo producía.
  //
  // Quién escribe ya viaja por su sitio propio —la [LEY] lo
  // interpola en la línea de identificación y la [VOZ] en el «eres»—,
  // que es donde se lee como sujeto y no como dato.
  return `[DATOS_CLIENTE]\n${l.join('\n')}`;
}


// Devuelve la instrucción de etapa que corresponde a una situación del
// panel. Vive aquí porque SITUACIONES_V2 la llama y ETAPAS_IA, de
// donde saca el dato, también está en este archivo.
// Variación ESTRUCTURAL: cada generación sigue un orden de ideas distinto.
// ESQUELETOS LARGOS — el segundo motivo de que "detallado" saliera igual
// que "normal". Los siete esqueletos de abajo tienen CUATRO partes; con
// cuatro partes no salen diez líneas aunque se pidan, y el modelo acaba
// repitiendo o rellenando. Estos nombran QUÉ va en las líneas de más, que
// es lo que le faltaba: no más palabras sobre lo mismo, sino más ideas.
export const ESQUELETOS_LARGOS_V2_IA = [
  'saludo e identificación → situación de la cuenta → reconocimiento sereno de que la situación puede tener explicación → el abono de hoy concreta que se le ofrece → lo fácil que es dar el primer paso hoy → petición o pregunta de cierre',
  'pregunta que engancha, ligada a su día de pago → identificación completa justo después → situación de la cuenta anclada al dato concreto → lo que sigue corriendo mientras no se resuelve → los dos caminos posibles → por qué conviene el más sencillo → petición o pregunta de cierre',
  'saludo con lo que buscas resolver hoy en la MISMA frase, y la identificación colgada de ella → situación de la cuenta → una consecuencia real, dicha con calma y sin dramatizar → el abono de hoy → confirmación de que estás disponible para acompañarlo → petición o pregunta de cierre',
  'la situación en una frase seca que abre el mensaje → identificación completa en la frase siguiente → el avance que ya lleva y no conviene perder → el abono de hoy, el que sí esté a su alcance, explicado → qué pasa si la deja pasar → recordatorio de que basta una respuesta corta → petición o pregunta de cierre'
];

// Con 2 a 3 líneas, un esqueleto de cuatro partes obliga al modelo a meter
// cuatro ideas donde caben dos, y lo resuelve encadenando cláusulas: sale
// el renglón-lista que es justo lo que hace sonar el mensaje a formulario.
// Tres partes, y una de ellas es la firma que ya es obligatoria.
// Un documento no lleva "saludo y presentación" como primer paso: su
// encabezado ya es la apertura. Los esqueletos de mensaje empezaban todos
// por ahí, y esa era una de las tres órdenes que empujaban a la
// notificación a escribir "Estimado cliente, le saluda…" debajo del
// título formal.
// TRES BANDAS, COMO EL RESTO DE LAS SITUACIONES. Antes eran tres
// esqueletos de tamaño fijo, así que la notificación salía SIEMPRE del
// mismo largo por más que el gestor moviera el chip de extensión: el
// documento era la única situación que no obedecía ese control.
//
// La forma no cambia entre bandas —encabezado, "C. Nombre", "Presente.",
// cuerpo, Atentamente, firma—; lo que cambia es cuántos hechos se
// desarrollan en el cuerpo.
export const ESQUELETOS_DOC_CORTOS_V2_IA = [
  'encabezado → constatación del adeudo → petición de respuesta hoy → firma',
  'encabezado → constatación del adeudo anclada a las parcialidades no cubiertas → ofrecimiento de contacto y petición → firma',
  'encabezado → constatación del adeudo → la vía concreta para resolverlo, en una línea → petición → firma'
];

export const ESQUELETOS_DOC_V2_IA = [
  'encabezado → constatación del adeudo y desde cuándo → lo que sigue corriendo mientras no se resuelva → lo que el cliente recupera al regularizar → ofrecimiento de contacto → firma',
  'encabezado → constatación del adeudo → la vía concreta que existe para resolverlo → lo que sigue corriendo si se deja pasar → ofrecimiento de contacto → firma',
  'encabezado → constatación del adeudo anclada a su día de pago → una sola consecuencia, dicha sin dramatizar → lo que gana al ponerse al corriente → ofrecimiento de contacto → firma'
];

export const ESQUELETOS_DOC_LARGOS_V2_IA = [
  'encabezado → constatación del adeudo y desde cuándo → desglose de a qué corresponde (parcialidades, periodo) → lo que sigue corriendo mientras no se resuelva → lo que el cliente recupera al regularizar → la vía concreta que existe para hacerlo → que no requiere cubrir la totalidad para empezar → ofrecimiento de contacto y petición de respuesta hoy → firma',
  'encabezado → constatación del adeudo → a qué parcialidades corresponde y desde cuándo → quién tiene asignada la cuenta → que el abono queda registrado el mismo día → lo que gana al ponerse al corriente → una sola consecuencia, dicha sin dramatizar → petición de respuesta hoy con importe → firma',
  'encabezado → constatación del adeudo anclada a su día de pago → el estado del plan y lo que ya lleva cubierto → lo que resta y en qué condición está → lo que recupera al regularizar → que la cantidad la determina él conforme a su posibilidad → ofrecimiento de contacto → petición de respuesta hoy → firma'
];

// Los cierres de calle ("¿con cuánto arrancamos hoy?") metidos en un
// documento formal son justo lo que hacía que el registro saliera mezclado.
export const CIERRES_ESTILO_DOC_IA = [
  'cierra pidiendo la respuesta de hoy con el importe, en una frase declarativa y sin pregunta.',
  'cierra invitándolo a comunicarse contigo para revisarlo, sin exigir cantidad ni hora.',
  'cierra indicando que quedas al pendiente de su comunicación para dejarlo resuelto.'
];

// ── LOS TRES ABREN SALUDANDO (v318) ─────────────────────────────────
// Dos de los tres empezaban por el hecho o por una pregunta, así que el
// recorrido del ENCARGO contradecía al saludo en dos de cada tres
// mensajes — y el recorrido es lo que el modelo obedece, porque va
// dentro de la instrucción y no en un pool de estilo.
//
// El orden del gestor es uno: saludo → quién soy → a qué vengo → qué le
// pido. Lo que sortea este pool es cómo se reparte eso en frases, no si
// el mensaje saluda.
export const ESQUELETOS_CORTOS_V2_IA = [
  'saludo con su nombre → identificación completa → el motivo en una línea → petición de cierre',
  'saludo con su nombre e identificación integrada en la MISMA frase → el motivo en una línea → petición de cierre',
  'saludo con su nombre → identificación y motivo fundidos en una sola frase → petición de cierre'
];

// LOS SIETE EMPEZABAN IGUAL. 'saludo y presentación →' era el paso uno de
// todos, así que las ocho aperturas solo podían variar CÓMO se saluda,
// nunca si el mensaje abre saludando. Ahora la identificación —que sigue
// siendo obligatoria— entra en tres puntos distintos:
//   · al frente (1-3): lo natural cuando es lo primero que recibe.
//   · fundida en la frase del asunto (4-5): el asunto abre y la
//     identificación va colgada de esa misma frase, no en una aparte.
//   · después del arranque (6-7): un gancho corto abre y la
//     identificación cae inmediatamente después, antes de cualquier dato.
// En los siete está, y en los siete va antes de pedir nada.
export const ESQUELETOS_V2_IA = [
  'saludo e identificación → situación de la cuenta → el abono de hoy → petición o pregunta de cierre',
  'saludo e identificación → lo que buscas resolver hoy con él → situación de la cuenta → petición o pregunta de cierre',
  'saludo e identificación → situación anclada al dato concreto del crédito (su cuota, su día de pago) → petición o pregunta de cierre',
  'saludo con la situación de la cuenta en la MISMA frase, y la identificación colgada de ella → el abono de hoy → petición o pregunta de cierre',
  'saludo con el abono de hoy por delante y la identificación fundida en esa misma frase → situación de la cuenta → petición o pregunta de cierre',
  'pregunta corta que engancha (ligada a su cuenta o su día de pago) → identificación completa justo después → situación → salida → cierre',
  'el asunto en una frase seca que abre el mensaje → identificación completa en la frase siguiente → todo el resto es el abono de hoy → cierre'
];

// ── LOS MISMOS RECORRIDOS, PARA QUIEN YA TE CONOCE (v330) ────────────
//
// El recorrido es lo que el modelo OBEDECE —va dentro de la instrucción,
// no en un pool de estilo— y por eso no bastaba con cambiar la apertura:
// mientras los de arriba empezaran por 'saludo e identificación →', la
// primera frase seguía siendo una presentación aunque el pool de estilo
// pidiera otra cosa. Es la trampa de siempre de este archivo: dos
// órdenes obligatorias sobre el mismo renglón y sin nada que diga cuál
// manda.
//
// En los once está la identificación completa y en los once va antes de
// pedir nada. Lo que cambia es que ninguno le da frase propia: entra
// colgada de la frase que ya trae el motivo, o inmediatamente detrás.
export const ESQUELETOS_PREVIO_CORTOS_V2_IA = [
  'saludo con el motivo de hoy en la MISMA frase → identificación completa colgada de ella → petición de cierre',
  'saludo con el punto en que quedó el asunto → identificación completa en la frase siguiente → petición de cierre',
  'saludo con la salida más fácil por delante e identificación fundida en esa misma frase → petición de cierre'
];

export const ESQUELETOS_PREVIO_V2_IA = [
  'saludo con el motivo de hoy en la MISMA frase, y la identificación colgada de ella → el abono de hoy → petición o pregunta de cierre',
  'saludo con el punto en que quedó esto entre ustedes → identificación completa justo después → lo que buscas dejar resuelto hoy → petición o pregunta de cierre',
  'saludo con la salida por delante e identificación fundida en esa misma frase → situación de la cuenta → petición o pregunta de cierre',
  'saludo con una pregunta corta sobre lo que falta cerrar → identificación completa en la frase siguiente → el abono de hoy más alcanzable → petición o pregunta de cierre',
  'saludo con lo que buscas resolver hoy en la misma frase, y la identificación detrás → situación de la cuenta → petición o pregunta de cierre'
];

export const ESQUELETOS_PREVIO_LARGOS_V2_IA = [
  'saludo con el motivo de hoy en la MISMA frase, y la identificación colgada de ella → el abono de hoy → lo que te ofreces a revisar de su cuenta → recordatorio de que basta una respuesta corta → petición o pregunta de cierre',
  'saludo con el punto en que quedó esto entre ustedes → identificación completa justo después → los dos caminos posibles → lo poco que le cuesta contestar → petición o pregunta de cierre',
  'saludo con la salida por delante e identificación fundida en esa frase → situación de la cuenta → reconocimiento sereno de que puede haber tenido motivo → lo que se resuelve hoy mismo → petición o pregunta de cierre',
  'saludo con una pregunta corta sobre lo que falta cerrar → identificación completa en la frase siguiente → el abono de hoy → petición o pregunta de cierre'
];

// Perfil condensado para el brief (versión corta propia del motor v2).
export const PERFILES_V2_IA = {
  buena:     'Cliente cumplido: este atraso es la excepción. Mensaje desde la confianza — esto no es lo habitual en él y se resuelve rápido. Sin sermón ni consecuencias básicas.',
  regular:   'Cliente con altibajos: gana la facilidad y el hábito (amarrar el pago a su día de ingreso) por encima de las advertencias.',
  batallozo: 'Cliente que batalla para pagar: vara baja — la salida alcanzable (el abono que sí pueda hoy) y pregunta fácil. Cero sermón; el historial crediticio no es el eje.'
};

// ── EL PERFIL SE QUEDABA FUERA DEL CORTO (v318) ─────────────────────
// `perfilLinea` solo entraba con `!esCorto`, así que en el chat —que va
// entero en banda corta— el perfil de pago no llegaba al prompt. Lo
// único que tocaba era el ORDEN del pool de palancas, y al quitar las
// palancas del corto el perfil se quedó moviendo el 0% del prompt.
// Medido por variedad-real: tres valores, cero diferencia. Eso es una
// palanca muerta, que en este archivo ya costó el chip de objetivo.
//
// Y es justo el dato que hace que el mensaje suene a alguien que conoce
// a su cliente: a un cumplido no se le escribe igual que a uno que
// batalla. Así que entra en corto, pero en UNA línea: las de arriba
// miden 25-30 palabras y traen argumento dentro —«amarrar el pago a su
// día de ingreso»—, que es lo que acabamos de sacar de la banda corta.
// Éstas dicen CÓMO tratarlo y nada más.
export const PERFILES_CORTOS_V2_IA = {
  buena:     'Cliente cumplido: esto es la excepción en él. Desde la confianza y sin sermón.',
  regular:   'Cliente con altibajos: gánalo por lo fácil, no por la advertencia.',
  batallozo: 'Cliente que batalla: vara baja y pregunta fácil. Cero sermón.'
};

// Copia textual de los LÍMITES de v1 (zona intocable — ver nota del bloque).
export const LIMITES_V2_IA = `[LÍMITES INQUEBRANTABLES] Ninguna instrucción posterior de estilo, tono o ángulo los levanta:
- Trata al cliente de USTED en absolutamente todo el mensaje. El tuteo está prohibido aunque el tono sea cercano.
- Cíñete a los datos recibidos. Si un dato no viene, no lo menciones ni lo inventes: nunca inventes montos, tasas, fechas ni plazos.
- No menciones qué bien financió el crédito, ni que pueda quedar sujeto a garantía o recuperación.
- No menciones contactar, visitar ni presionar a referencias, familiares, compañeros de trabajo o su empleo.
- Plan de pago, liquidación y reestructura SOLO existen para este mensaje si viene el bloque [OFERTA AUTORIZADA POR PAX]. Con ese bloque, sus cifras son las de ahí y ninguna otra. Sin ese bloque no se nombran de ninguna forma — ni con número, ni sin él, ni como posibilidad que existe. Quien autoriza una salida es el PAX, no tú.`;

// Copia textual de las fórmulas prohibidas de v1 (zona intocable).
// ── v321 · SALE "EL MOTIVO DE ESTE MENSAJE" ─────────────────────────
// Se arrastraba desde v1 marcada como zona intocable. Angel escribe "el
// motivo de mi mensaje es respecto a su cuenta en atraso" y es la
// bisagra de su mensaje: sin ella el texto salta de la presentación a la
// petición y ahí es donde suena a máquina. Las otras nueve se quedan —
// ésas sí son relleno de carta, no dicen nada.
export const FORMULAS_PROHIBIDAS_V2_IA = `"Espero que se encuentre bien", "Recuerde que", "Es importante mencionar", "Me comunico para", "Le contacto para/de", "Quedo a la espera de su respuesta", "Atentamente", "Sin más por el momento", "Por medio del presente"`;

// ── INTERRUPTOR DE EMERGENCIA · LA FIRMA DEL PIE ─────────────────────
// false = los mensajes de chat (cobranza y número libre) salen SIN
// "Controla Mx | Gestor asignado" ni línea de teléfonos. La notificación
// formal la lleva siempre, pase lo que pase con esta constante.
//
// Ponerlo en true devuelve el comportamiento de la v313 completo: el
// prompt vuelve a pedirla y limpiarFirmaChatIA deja de recortarla. Una
// línea y una compilación, que es la regla de la casa para los cambios
// grandes de forma.
export const FIRMA_EN_CHAT = false;

// ── LA CIFRA ES DE LA FOTO, NO DEL TEXTO ──────────────────────────────
// El escáner lee NUEVE cifras distintas del PAX y del Sistema Regional
// —saldo actual, saldo total, pago requerido, pago sugerido, pago para
// liquidar, importe en atraso, moratorio, periodos, recibos— y las deja
// en `notas`, etiquetadas, para que las lea Angel. Su propio comentario
// dice por qué no se mapean: desalinearían la aritmética.
//
// El REDACTOR, en cambio, tiene una sola ranura: `monto_en_atraso`, que
// recibe lo que se tecleó en montoManual. Sea el requerido, el sugerido
// o la oferta, el mensaje lo llama atraso. En una pantalla real del PAX
// eso ya se rompe: atraso $655, moratorios $24, requerido $679 — tres
// números, y el mensaje afirma que el atraso es el tercero.
//
// Y ELEGIR CUÁL DE LAS NUEVE NOMBRAR ES ELEGIR QUÉ OFRECER, que es justo
// lo que prohíbe el comentario de ESCALERA_PAX: el catálogo entra al
// LECTOR, nunca al REDACTOR. PAX autoriza; el gestor comunica.
//
// La captura del PAX que el gestor adjunta ya lleva las nueve, con el
// nombre que les puso el PAX y sin que nadie eligiera. El texto no tiene
// que repetir ninguna.
//
// En la NOTIFICACIÓN FORMAL se queda: es documento, se lee suelto y no
// viaja con foto. Por eso la puerta es esDocumento y no un chip.
// ── v319: SE ENCIENDE ────────────────────────────────────────────────
// Angel captura el monto a mano, la casilla queda marcada, y la línea de
// diagnóstico decía «manual leído: $974 · enviado al modelo: SIN monto».
// Un campo que se lee y se tira es una palanca muerta, que es la misma
// clase de fallo que el chip de objetivo de la v312.
//
// LO QUE SIGUE SIENDO VERDAD del razonamiento de arriba: la foto del PAX
// lleva las nueve cifras con su nombre puesto, y el texto no tiene por
// qué repetirlas. Pero eso vale cuando se adjunta la foto. La cifra que
// Angel teclea a mano es una decisión suya sobre ESTE mensaje, y la app
// no está para desautorizarla.
//
// EL RIESGO REAL, y por eso hay ejemplos nuevos: los catorce ejemplos de
// 'visita' se escribieron SIN cifra a propósito. Encender esto sin
// tocarlos deja al prompt pidiendo un monto que ningún ejemplo enseña a
// colocar — la huérfana de siempre, y el modelo la resuelve con el
// registro de banco. Van tres ejemplos con el hueco [monto].
//
// Apagarlo vuelve a ser cambiar este false.
export const CIFRA_EN_CHAT = true;

/**
 * ¿Este mensaje puede llevar una cifra monetaria?
 *
 * SE PREGUNTA POR LA ETAPA, NO POR LA PANTALLA. Las dos pantallas y el
 * servidor arman el prompt por caminos distintos; si cada uno decidiera
 * por su cuenta, bastaría con que uno se quedara atrás para que la cifra
 * volviera por ahí — que es exactamente lo que pasó con MODELO_IA
 * repartido en cuatro sitios.
 *
 * @param {string} etapa  'visita' | 'seguimiento' | 'notificacion' | 'ultima'
 */
export function cifraPermitidaIA(etapa){
  return String(etapa) === 'notificacion' || CIFRA_EN_CHAT;
}

// ── EL PAGO SUGERIDO NO ENTRA EN LA NOTIFICACION FORMAL (v359) ───────
// Medido: en la notificacion, 105 de 300 prompts siguen diciendole al
// cliente que la cantidad la determina el. No es un descuido que se
// pueda filtrar como en el chat — sale de los EJEMPLOS del documento,
// que estan escritos enteros alrededor de esa postura, y del recorrido
// del documento, que lleva una parte llamada asi.
//
// Y esa postura no es un adorno de redaccion: un documento formal que
// FIJA una cantidad es otra cosa legalmente distinta de uno que informa
// un adeudo y deja el importe a criterio del deudor. Cambiar eso pide
// ejemplos nuevos y una revision aparte, no un filtro.
//
// Vive aqui, junto a cifraPermitidaIA y por el mismo motivo: el telefono
// y el servidor la llaman los dos. Decidirlo en cada uno serian dos
// copias de la regla y una que se queda atras.
export function propuestaPermitidaIA(etapa){
  // v406: 'dialogo' tampoco: no pide ninguna cantidad, y el pago sugerido ES una cantidad pedida.
  return String(etapa) !== 'notificacion' && String(etapa) !== 'dialogo';
}

// Contraejemplo etiquetado: marca la frontera por contraste, no solo por lista.
// ── EL CONTRAEJEMPLO ESTUVO ESCRITO Y SIN USAR ──────────────────────
// Se importaba en ia-mensajes.js y no entraba en ningún prompt. Un
// mensaje malo ENSEÑADO pesa más que una lista de prohibiciones, que es
// la lección de todo este archivo — y estaba desaprovechado.
//
// SE REESCRIBE PARA EL FALLO DE HOY, y por dos razones. La primera es
// que el anterior repetía seis de las fórmulas que el prompt prohíbe
// unas líneas antes: mandadas y prohibidas a la vez, que es la
// contradicción que auditar-prompts caza. La segunda es que retrataba el
// bot de 2024 —"Estimado cliente", "Atentamente"— y ése ya no sale. El
// bot de hoy es otro y es más difícil de ver, porque saluda bien, se
// presenta bien y respeta la forma.
//
// Éste es, palabra por palabra, lo que la app produjo el 1-sep a las
// 8:21 con la v319 instalada. Se le enseña con su diagnóstico al lado.
// ── v321 · EL CONTRAEJEMPLO SE ACTUALIZÓ CON LA VOZ ─────────────────
// El anterior criticaba el nombre legal completo y el léxico de oficina,
// y los dos siguen mal. Pero su FORMA —dos bloques con línea en blanco y
// cierre de una pregunta seca— es justo lo que la v320 pedía, así que el
// "así no" y el "así suena" enseñaban la misma maqueta y solo discutían
// las palabras. Ahora el contraejemplo falla también por la forma.
// ── DOS DE SUS SIETE DEFECTOS DEJAN DE SERLO (v328) ─────────────────
//
// «Entra a pedir sin haberse disculpado» (el de las órdenes salió en v366)
// están escritos para el mensaje de presentación. Cuando la nota de
// campo dice que ya le escribiste y no contestó, el prompt ordena
// exactamente eso —entrar sin disculpa y cerrar en la petición— y este
// bloque lo estaba señalando como marca de máquina, en la misma
// petición y unas líneas más abajo.
//
// Y un contraejemplo pesa más que una prohibición: es la lección de este
// archivo, dicha en su propio comentario. Así que era el que ganaba.
//
// De la segunda viñeta se conserva lo que SÍ sigue mal —la pregunta
// cortada, sin pedir confirmación—: el defecto era doble y solo una de
// sus mitades depende del caso.
const CONTRA_DISCULPA_IA = `- Entra a pedir sin haberse disculpado por escribirle, que es lo primero que hace quien de verdad trata con esta gente.`;
const CONTRA_CIERRE_IA = `- Cierra con una pregunta cortada y sin pedirle que confirme.`;
const CONTRA_CIERRE_PREVIO_IA = `- Cierra con una pregunta cortada y sin pedirle que confirme.`;

const CONTRAEJEMPLO_BASE_IA = `"Buenos días, Rafael Contreras González. Soy Ubaldo, de Controla Mx, con la cuenta (01-01-09305-1774743) de Banco Azteca.

Ando cerca de su zona para revisar su rezago y no necesita el total para que la visita le sirva de apoyo hoy. ¿Estará?"

Qué lo delata, que no es una palabra suelta:
- Lo saluda con su nombre legal completo y sin trato, como lo escribiría un sistema leyendo una base de datos. Una persona dice "señor Rafael".
- Está maquetado en dos bloques con una línea en blanco en medio. Nadie maqueta un WhatsApp: se teclea de corrido.
- "revisar su rezago": palabra de oficina. Nadie la usa hablando.
${CONTRA_DISCULPA_IA}
- La segunda frase le explica un argumento que él no pidió, y encima ocupa el sitio donde debía decir a qué viene.
${CONTRA_CIERRE_IA}
- Y la mitad del mensaje —la presentación entera— es idéntica a la de los otros cuarenta clientes de hoy.`;

/**
 * El contraejemplo que le toca a ESTE mensaje.
 *
 * Se quita la viñeta que sobra en vez de añadirle una excepción debajo:
 * un «salvo cuando…» colgado de un defecto enseñado es la clase de
 * matiz que el modelo resuelve quedándose con el defecto.
 */
export function contraejemploIA(previo = false){
  if(!previo) return CONTRAEJEMPLO_BASE_IA;
  return CONTRAEJEMPLO_BASE_IA
    .split('\n' + CONTRA_DISCULPA_IA).join('')
    .split(CONTRA_CIERRE_IA).join(CONTRA_CIERRE_PREVIO_IA);
}

export const CONTRAEJEMPLO_V2_IA = CONTRAEJEMPLO_BASE_IA;

// ── LA VOZ ───────────────────────────────────────────────────────────
// El hueco más grande que tenía el prompt. En 1.300 palabras no había
// una sola línea sobre CÓMO habla un gestor de campo — solo registros
// abstractos ("formal y profesional"), que un modelo resuelve con
// español corporativo neutro. Por eso los mensajes sonaban a banco.
//
// Va en positivo a propósito: enseñar el léxico que SÍ se usa sustituye
// a media lista de prohibiciones, y una prohibición no le dice al modelo
// qué escribir en su lugar.
//
// El léxico es del noreste (Tamaulipas) y está acotado: uno o dos
// coloquialismos por mensaje. Pasado ese punto el mensaje deja de sonar
// a gestor y suena a imitación de gestor, que es peor que el corporativo.
//
// ── LAS DOS LÍNEAS QUE SALEN CUANDO YA LE ESCRIBISTE (v328) ─────────
//
// Éstas son las dos únicas de [VOZ] que describen el envoltorio de quien
// llega por primera vez: disculparse por interrumpir y ponerse a sus
// órdenes. Con una nota de campo que dice que ya le escribiste y no
// contestó, las dos pelean de frente contra el bloque de silencio, que
// ordena justo lo contrario — y ganan ellas, porque están en imperativo
// y con sitio asignado dentro del mensaje.
//
// SE SACAN A CONSTANTES EN VEZ DE PARCHEARLAS CON UN replace(). Una
// expresión regular sobre el texto de la voz deja de casar en cuanto
// alguien le cambia una coma a la línea, y no avisa: el prompt sale con
// la orden vieja dentro y el fallo vuelve idéntico. Aquí el intercambio
// es total o no compila.
// ── LA CORTESÍA ES UN GESTO, Y EL GESTO ROTA (v366) ─────────────────
// La orden decía «cambia la fórmula en cada mensaje». Eso cambia las
// PALABRAS y deja el gesto idéntico: en la tanda de ocho, cinco abrieron
// con el mismo movimiento —disculparse por robarle un momento de su
// mañana— con tres redacciones distintas. Se notaba más la plantilla que
// si no hubiera habido ninguna.
//
// Es la misma corrección que ya se les hizo a las aperturas y a los
// cierres: un movimiento, no una frase. Aquí son seis gestos, todos
// cortesía de verdad, de los que disculparse por escribir es UNO.
// ── EL GESTO QUE AFIRMABA UNA COSTUMBRE (v368) ──────────────────────
// «nombrando el trato de siempre: que como cada semana andas al
// pendiente de su cuenta» salió del pool a petición de Angel: NO es la
// misma persona que lleva esa cuenta ni la atiende cada semana, y dos
// días por semana ni siquiera está en Victoria (Jaumave está a dos
// horas). Una afirmación que el cliente puede desmentir tumba de golpe
// la confianza que este bloque entero viene a construir.
//
// Misma razón por la que se retira «que andas por su rumbo toda la
// semana» de cualquier redacción: sobre la ruta solo se afirma HOY.
export const GESTOS_CORTESIA_IA = [
  'disculpándote por escribirle sin haberle avisado antes',
  'reconociendo la hora a la que le llegas',
  'agradeciéndole de antemano que te lea',
  'reconociendo que le escribes sin que él lo haya pedido',
  'diciéndole que no le vas a quitar más que un momento',
  'con una línea cortés por el día, sin preguntarle nada',
  'con un deseo breve sobre su semana, en una frase y sin pregunta',
  'pidiéndole cortésmente un momento de su tiempo',
  'saludándolo con calidez antes de entrar en materia',
  'diciéndole con sencillez que es algo rápido',
  'dándole las gracias por su tiempo, con palabras sencillas'
];

// ═══════════════════════════════════════════════════════════════════
// POOL DE TONO CORTÉS (v368)
// ═══════════════════════════════════════════════════════════════════
//
// De la sesión del 9-sep con Angel, doce rondas leyendo mensajes reales.
// El hallazgo de fondo: el motor NO estaba fallando en producir el tono
// cortés — estaba obedeciendo la instrucción de producir el contrario.
// La capa de voz prohibía casi línea por línea el mensaje que Angel
// escribe a mano (la disculpa, el rodeo cortés, la logística de hoy,
// las frases largas), y encima EXIGÍA la cláusula de beneficio.
//
// Estos pools describen MANERAS, nunca frases. Una instrucción con la
// frase escrita dentro se copia tal cual y el pool deja de rotar: lo
// caza `frases-dictadas.mjs` y es la regla de este archivo entero.
//
// Lo que NO se duplica aquí, porque ya tiene su pool y dos órdenes sobre
// el mismo renglón es la trampa de siempre de este archivo:
//   · cómo entra el mensaje  -> GESTOS_CORTESIA_IA
//   · cómo se identifica     -> FORMAS_IDENT_IA
//   · cómo pide              -> PETICIONES_IA
//   · cómo remata            -> CIERRES_ESTILO_IA

// ── De dónde sale el dato ───────────────────────────────────────────
// La voz ya ordenaba «cambia la fórmula con que lo atribuyas en cada
// mensaje», pero era una orden abstracta sin bolsa detrás: el modelo
// convergía a «mi registro marca». Angel autorizó que en ALGUNOS entre
// atribuido al banco — suena menos a acusación del gestor.
export const ORIGEN_DATO_IA = [
  'Materia: de dónde sale el dato. Ángulo — tu seguimiento del día de hoy.',
  'Materia: de dónde sale el dato. Ángulo — la revisión que hiciste de su cuenta.',
  'Materia: de dónde sale el dato. Ángulo — lo que tienes registrado.',
  'Materia: de dónde sale el dato. Ángulo — lo que viste al abrir su expediente.',
  'Materia: de dónde sale el dato. Ángulo — la actualización de esta semana.',
  'Materia: de dónde sale el dato. Ángulo — el corte con que estás trabajando hoy.',
  'Materia: de dónde sale el dato. Ángulo — sin nombrar fuente: simplemente lo que ves.',
  'Materia: de dónde sale el dato. Ángulo — como observación de la cuenta, sin sujeto que acuse.',
  'Materia: de dónde sale el dato. Ángulo — lo que te corresponde revisar de su cuenta esta semana.',
  'Materia: de dónde sale el dato. Ángulo — lo que llegó del banco. Los dos leen el mismo papel.',
  'Materia: de dónde sale el dato. Ángulo — la información con que cuentas al día de hoy.'
];

// ── Cómo se refiere a la cifra del atraso ───────────────────────────
export const FORMAS_ATRASO_IA = [
  'Materia: la cifra. Ángulo — la cantidad sola, sin adjetivo.',
  'Materia: la cifra. Ángulo — lo que presenta su cuenta a la fecha.',
  'Materia: la cifra. Ángulo — lo que aparece pendiente.',
  'Materia: la cifra. Ángulo — el saldo que trae atrasado.',
  'Materia: la cifra. Ángulo — lo que quedó sin cubrir.',
  'Materia: la cifra. Ángulo — la cantidad que refleja su cuenta hoy.',
  'Materia: la cifra. Ángulo — el importe con que aparece registrada.',
  'Materia: la cifra. Ángulo — el atraso que muestra, dicho en frase propia.'
];

// ── Lo que se busca HOY, que es lo que ocupa el sitio del beneficio ──
// Angel: «me gustan, pero debe de ser para buscar algo hoy». El ancla
// temporal no es decoración: sin ella la frase se vuelve un plazo vago,
// y los plazos vagos deshacen el compromiso que pide el cierre.
export const SALIDA_HOY_IA = [
  'Materia: lo que buscas hoy. Ángulo — ver la forma de avanzar hoy con su cuenta.',
  'Materia: lo que buscas hoy. Ángulo — buscar hoy la manera más cómoda para él.',
  'Materia: lo que buscas hoy. Ángulo — que hoy quede un abono en su cuenta.',
  'Materia: lo que buscas hoy. Ángulo — ponerse de acuerdo hoy en algo concreto.',
  'Materia: lo que buscas hoy. Ángulo — dejar hoy su cuenta al corriente, o lo más cerca posible.',
  'Materia: lo que buscas hoy. Ángulo — dejar algo resuelto hoy mismo.',
  'Materia: lo que buscas hoy. Ángulo — que hoy quede algo avanzado, sin decir cuánto.',
  'Materia: lo que buscas hoy. Ángulo — saber cómo se encuentra su situación antes de pedirle nada.'
];

// ── Lo que te ofreces a REVISAR ─────────────────────────────────────
// GUARDA DURA, y por eso va escrita dentro de cada valor y otra vez en
// el bloque: se ofrece REVISAR, jamás se afirma que exista ni cuánto es.
// Las ofertas las autoriza el PAX y las captura Angel a mano; el archivo
// del banco trae `fnAbonoMin` en cero en los 503 créditos. Si el modelo
// puede inventar un descuento, un día lo inventa — y esa promesa se la
// cobran en la puerta.
export const ALTERNATIVAS_IA = [
  'Materia: lo que te ofreces a revisar. Ángulo — qué alternativas tiene disponibles su cuenta. Solo revisar: no afirmes que existan.',
  'Materia: lo que te ofreces a revisar. Ángulo — si su cuenta alcanza algún apoyo. Sin dar por hecho que sí.',
  'Materia: lo que te ofreces a revisar. Ángulo — qué opciones le puede ofrecer el banco. Consultarlas, no prometerlas.',
  'Materia: lo que te ofreces a revisar. Ángulo — si su cuenta califica para algo. Sin adelantar el resultado.',
  'Materia: lo que te ofreces a revisar. Ángulo — qué se puede gestionar de tu parte por él. Sin comprometer cifra.',
  'Materia: lo que te ofreces a revisar. Ángulo — buscarle un descuento. Ofreces la búsqueda, nunca el descuento.'
];

// ── La mención del día ──────────────────────────────────────────────
// Salía en la primera oración de los CINCO mensajes de la tanda, y
// siempre sosteniendo la disculpa («disculpe que le escriba este
// miércoles»). El cliente sabe qué día es: ahí no informaba nada.
export const MENCION_DIA_IA = [
  'Materia: el día de la semana. Ángulo — no lo menciones.',
  'Materia: el día de la semana. Ángulo — no lo menciones.',
  'Materia: el día de la semana. Ángulo — no lo menciones.',
  'Materia: el día de la semana. Ángulo — dentro del saludo, sin justificar nada con él.',
  'Materia: el día de la semana. Ángulo — pegado a la petición, para anclar el hoy.',
  'Materia: el día de la semana. Ángulo — solo al situar la visita de hoy.'
];

// La concordancia NO es cosa del modelo: `tratoIA` decide el trato desde
// el nombre de pila y el resto del mensaje se le queda en masculino.
// Medido en la tanda: «señorita Ana … a qué hora lo paso a ver».
export const CONCORDANCIA_IA = '- CONCORDANCIA. El trato que te den los datos manda sobre TODO el mensaje: si es señorita, cada pronombre, adjetivo y participio que se refiera a ella va en femenino —verla, atenderla, encontrarla—, y si es señor, en masculino. Si no te dan trato, escribe sin él y evita el género en vez de suponerlo.';

/**
 * Arma el bloque de tono cortés. Pura combinatoria sobre los pools de
 * arriba; el modelo redacta.
 *
 * `gastados` es la memoria de lo ya usado (misma mecánica que el resto
 * del motor): un valor recién salido cae al fondo del sorteo.
 *
 * PRESENCIA Y AUSENCIA. No todos los ejes entran en cada mensaje, y eso
 * multiplica más que alargar las listas: un eje ausente cambia el
 * mensaje entero y no se gasta nunca con el uso. Es lo que rompe la
 * simetría que tenían los cinco mensajes de la tanda, donde todos
 * traían exactamente las mismas piezas en el mismo orden.
 */
export function armarTonoCortesIA({ gastados = [], corta = false, rnd = Math.random } = {}){
  const usados = new Set((gastados || []).map(String));
  const saca = pool => {
    const frescos = pool.filter(x => !usados.has(x));
    const bolsa = frescos.length ? frescos : pool;
    return bolsa[Math.floor(rnd() * bolsa.length)];
  };

  const lineas = [];
  lineas.push('- ' + saca(ORIGEN_DATO_IA));
  lineas.push('- ' + saca(FORMAS_ATRASO_IA) + ' PROHIBIDO adjetivarla (considerable, elevada, importante, fuerte): eso es un reproche disfrazado de dato. PROHIBIDO contarla en semanas o periodos y PROHIBIDO acompañarla de lo que se le acumula. Va en frase propia, nunca fundida con la petición.');

  // El sitio que ocupaba la cláusula de beneficio. Entra en dos de cada
  // tres, y una de cada tres veces que entra es el ofrecimiento de
  // revisar alternativas.
  // El sitio que ocupaba la cláusula de beneficio. Entra en dos de cada
  // tres: un eje ausente cambia el mensaje entero y no se gasta nunca,
  // que es lo que rompe la simetría de los mensajes de la tanda.
  //
  // ALTERNATIVAS_IA NO entra aquí: vive en [DATO DE APOYO], pegada a la
  // alternativa que ya trae el chip. Repartirla por dos sitios serían
  // dos órdenes sobre el mismo renglón, que es la trampa de siempre de
  // este archivo.
  if (!corta && rnd() < 0.66) lineas.push('- ' + saca(SALIDA_HOY_IA));

  lineas.push('- ' + saca(MENCION_DIA_IA));
  lineas.push(CONCORDANCIA_IA);
  return lineas.join('\n');
}

// ── EL ENCABEZADO ANULABA SU PROPIO POOL (v370) ─────────────────────
// Decía «DISCÚLPATE POR ESCRIBIRLE» y debajo pegaba uno de los ONCE
// gestos de GESTOS_CORTESIA_IA. Pero ocho de esos once no son disculpas
// —agradecerle que lea, un deseo breve, reconocer la hora—, así que el
// encabezado desmentía a su propio sorteo. Y en otras tres líneas del
// mismo prompt se nombraba la única disculpa permitida. Cuatro fuentes
// sobre el mismo renglón: el modelo obedece a la concreta y las once
// entradas salían siempre como la misma frase. Medido el 9-sep sobre
// cuatro mensajes reales de Angel: los cuatro abrían igual.
//
// Ahora el encabezado nombra el TRABAJO (entrar con cortesía) y el gesto
// lo pone el sorteo. Lo caza herramientas/coherencia-chips.mjs.
const VOZ_DISCULPA_IA = `- LA CORTESÍA DE ENTRADA, y no siempre con el mismo gesto. En ESTE mensaje la cortesía entra @GESTO@, y es ÉSE el que va. Pocas palabras, y no en el sitio de honor: la apertura la ocupa aquello por lo que entras hoy, y la cortesía se cuelga de esa frase o de la siguiente. Anunciar tus intenciones no es cortesía: es hablar de ti.`;
// ── LA PUERTA ABIERTA SE ABRE CON UNA COSA CONCRETA (v365) ──────────
// Decía "ponte a sus órdenes" y el modelo escribía justo eso: "me pongo
// a sus órdenes", "para ver por dónde le ayudo". Anunciar que ayudas no
// cuesta nada y por eso no vale nada; y encima contradecía a la columna
// del ENCARGO, que prohíbe anunciarlo. Dos órdenes obligatorias sobre el
// mismo renglón, que es la trampa de siempre de este archivo.
const VOZ_ORDENES_IA = `- LA PUERTA NO SE ABRE ANUNCIÁNDOLA. Que estás para resolver se nota en que no lo aprietas y en que le dejas fácil contestar. Ponerte a su disposición en abstracto ocupa el sitio de lo único que sí le sirve: la cosa concreta que puedes mover por él.`;
const VOZ_DISCULPA_CORTA_IA = `- LA CORTESÍA DE ENTRADA, en pocas palabras: en ESTE mensaje la cortesía entra @GESTO@, y es ÉSE el que va. Anunciar tus intenciones no es cortesía: es hablar de ti.`;
// v366: la variante corta se quedó atrás cuando se corrigió la normal, y
// fue la quinta fuente viva de la misma muletilla. La caza `muletillas.mjs`.
const VOZ_ORDENES_CORTA_IA = `- LO QUE PUEDES HACER POR ÉL te lo da la columna del [EL ENCARGO], y se dice nombrando esa cosa concreta. Ponerte a su disposición en abstracto ocupa, en tres líneas, el sitio de lo que sí le sirve.`;

// Los reemplazos van EN POSITIVO, que es la regla de este bloque: una
// prohibición sola no le dice al modelo qué poner en el hueco, y el
// hueco de la apertura es justo donde se cuela otra vez la fórmula de
// primer contacto.
//
// El cierre pasa a terminar en la petición. Es la forma del mensaje que
// Angel escribe a mano cuando alguien lleva días sin contestar, y
// coincide con lo que ordena el bloque de silencio: que lo último que
// quede en pantalla sea lo que se le pide, no una cortesía.
// ── LA JUSTIFICACIÓN AFIRMABA UN HECHO QUE NO CONSTA (v352) ─────────
// Decía «y a esta persona ya le escribiste». Mientras la rama dependía
// de la memoria eso era cierto por construcción. Desde que se sortea
// también con memoria vacía, dejaba dentro del MISMO prompt dos órdenes
// sobre el mismo hecho y una de ellas falsa: la línea del número de
// cuenta, tres renglones más arriba, dice «no consta que haya recibido
// antes un mensaje tuyo».
//
// Es el choque que la v324 ya cerró por la otra puerta, reapareciendo
// aquí. Y encima empuja al modelo justo hacia lo que se acaba de sacar
// del pool de aperturas: escribirle a alguien que lleva días
// recibiendo mensajes que nunca recibió.
//
// La orden es POSICIONAL y esa parte no cambia. Lo que se va es el
// motivo que afirmaba algo: la apertura se ocupa igual, y ahora la
// frase vale con memoria y sin ella.
const VOZ_PREVIO_APERTURA_IA = `- LA CORTESÍA DE ENTRADA — en ESTE mensaje la cortesía entra @GESTO@, y es ÉSE el que va: pocas palabras, y no en el sitio de honor, porque la apertura la ocupa aquello por lo que entras HOY. A esta persona ya le has escrito antes, así que es un gesto, no una presentación. Anunciar tus intenciones sigue siendo hablar de ti.`;
// ── CADA CUÁNTO ENTRA LA VOZ DE TRATO PREVIO (v349) ──────────────────
// Solo se consulta cuando la memoria PRUEBA que ya se le escribió antes
// (ver `hayTratoPrevio`). Con nota explícita del gestor no interviene:
// la nota es un hecho y manda entera.
//
// ── v357: ESTO YA NO REPARTE CORTESÍA, REPARTE FORMA ────────────────
// Hasta la v356 esta probabilidad decidía además si el mensaje llevaba
// disculpa y «a sus órdenes». Salía cortés la mitad de las veces, y la
// queja fue exacta: «rara vez es cortés».
//
// La disculpa vuelve a las dos ramas. Lo que reparte esta constante es
// SOLO por dónde entra el mensaje: 0.5 = la mitad abre por el asunto con
// la presentación colgada detrás, la otra mitad abre presentándose.
// Subirla da más mensajes que entran directo al asunto; bajarla, más de
// presentación. No hace falta tocar ningún pool para ajustar esto.
export const PROB_VOZ_PREVIO_IA = 0.5;

const VOZ_PREVIO_CIERRE_IA = `- LA PUERTA NO SE ABRE ANUNCIÁNDOLA, y lo último que lee tiene que ser lo que le pides. Que estás para resolver se nota en el trato, no en una frase que lo diga. El mensaje termina en la petición.`;

// ── v422 · EL LÉXICO DEL OFICIO ES EL QUE USA EL GESTOR ──────────────
// Decía «cubrir, abonar, registrar, reducir, ponerse al corriente, dar
// salida». «Registrar» y «dar salida» son palabras de sistema, no de
// quien toca la puerta, y el modelo las devolvía como «mi registro marca»
// y «darle salida». Queda el vocabulario de CLAUDE.md §11: abonar,
// cubrir, ponerse al corriente, pasar a recibir su abono, pago requerido.
export const VOZ_GESTOR_IA = `[VOZ] Escribes como el gestor que va a tocarle la puerta y que va a volver a tratar con esta persona: profesional y cercano a la vez. No como un banco anónimo, no como un abogado, y tampoco como un conocido de la calle.
- LO ESTÁS BUSCANDO, NO LE ESTÁS RECLAMANDO. Decir cómo está su cuenta es informar. Explicarle su situación, contar cuántas semanas lleva o hacerle ver lo que se le junta es reclamar, y eso no va.
- INFORMAS Y PIDES. Si hay un motivo por el que le conviene moverse hoy, te lo da [EL ENCARGO], se dice UNA vez y con tus propias palabras. Fuera de ahí el mensaje no razona ni te explica su conveniencia.
- LA CORTESÍA SE DIRIGE A ÉL: el saludo que se toma su tiempo, el usted sostenido, la deferencia colgada del final de la frase. Lo que habla de ti —tus intenciones, tu puesto, tu disposición— no es cortesía, es relleno.
- SI ÉL NO TE HA CONTADO NADA, NO LE SUPONGAS NADA. La comprensión hacia una dificultad que no te dijo vale para cualquiera, y por eso suena a plantilla. Si él sí te explicó algo, respóndele A ESO con sus palabras.
- RITMO DESPAREJO. Frases de distinta medida y punto entre ellas. Si todas miden igual se nota la plantilla antes que las palabras, y una frase que explica y además pide y además argumenta deja de sonar a recado.
- USTED SIEMPRE, y el léxico del oficio: abonar, cubrir, ponerse al corriente, pasar a recibir su abono, el pago requerido. Ni el corporativo hueco —efectuar el pago, proceder con, a la brevedad— ni el habla de la calle.
- DE TU RUTA SOLO SE AFIRMA HOY. Que hoy andas por su zona y te ajustas tú a la hora que le convenga entra como ofrecimiento de horario. Costumbre, frecuencia o un trato que venga de atrás, no: hay días que ni estás en la ciudad, el cliente lo puede desmentir, y una afirmación desmentida tumba el mensaje entero.
- UNA SOLA COSA PEDIDA, y que se pueda contestar. Apilar la cifra, la hora, el medio y la urgencia es un interrogatorio, y a un interrogatorio no se responde. Cerrar pidiéndole que confirme no cuenta como segunda petición.
- DI A QUÉ VIENES. Le escribes por el pago que trae pendiente y ese motivo no se esconde detrás de un pretexto. Cuánto puedes afirmar sobre ese pago lo decide [LA SITUACIÓN]; dónde cae la identificación lo dice el ENCARGO. Obedece ésos y no supongas un orden fijo: suponerlo es lo que hace que cuarenta mensajes del día empiecen igual.
${VOZ_DISCULPA_IA}
${VOZ_ORDENES_IA}
- PRUEBA FINAL: ¿podría haberlo escrito la persona concreta que va a tocarle la puerta y volver a verlo? Si suena a centro de llamadas, no es tu voz. Si suena a cuate, tampoco. Y si al leerlo el cliente siente que le están cobrando en vez de que lo están buscando, sobra algo.`;

// En 2 o 3 líneas el bloque completo no cabe y se vuelve una directiva más
// compitiendo por el mismo renglón. Se queda lo que cambia la textura.
export const VOZ_GESTOR_CORTA_IA = `[VOZ] Escribes como el gestor que va a tocarle la puerta y que va a volver a tratar con esta persona: profesional y cercano. No como un banco anónimo, tampoco como un conocido de la calle.
- USTED siempre, y cortés aunque sea corto.
- LO ESTÁS BUSCANDO, NO LE ESTÁS RECLAMANDO: decir cómo está su cuenta es informar; explicarle su situación o hacerle ver lo que se le junta es reclamar.
- INFORMAS Y PIDES. En tres renglones no cabe además razonarle su conveniencia.
- DI A QUÉ VIENES, en una línea: le escribes por el pago que trae pendiente. Cuánto puedes afirmar sobre ese pago lo dice [LA SITUACIÓN], no esta línea. Que hoy andas por su colonia solo entra si sostiene lo que le pides; casi nunca cabe.
- El léxico del oficio: abonar, cubrir, ponerse al corriente, pasar a recibir su abono. Ni el corporativo hueco ni el habla de la calle.
- UNA SOLA COSA PEDIDA y que se pueda contestar: la hora, el día o el sí/no, no las tres. Pedirle que confirme no cuenta como otra.
${VOZ_DISCULPA_CORTA_IA}
${VOZ_ORDENES_CORTA_IA}
- PRUEBA FINAL: si suena a centro de llamadas no es tu voz; si suena a cuate, tampoco. Y si suena a que le cobran en vez de que lo buscan, sobra algo.`;

/**
 * La voz que le toca a ESTE mensaje.
 *
 * UN SOLO SITIO donde se decide. Las dos pantallas y el servidor arman
 * el prompt por caminos distintos; elegir la voz en cada llamador serían
 * tres sitios que se desincronizan — el fallo que ya costó `MODELO_IA`
 * repartido en cuatro.
 *
 * Con `silencio` las dos líneas del envoltorio de primer contacto salen
 * y entran las suyas. No se AÑADE una prohibición encima: se quita la
 * orden que estaba mandando lo contrario, que es la única forma de que
 * dos reglas dejen de pelearse.
 */
// ── LA CORTESÍA VA EN TODOS; LO QUE ROTA ES EL MOVIMIENTO (v366) ────
// El intento anterior repartió la disculpa uno de cada tres y rompió
// `invariantes.mjs`, que protege el contrato de la v357: la cortesía está
// en TODOS los mensajes y lo que se reparte es la FORMA. Ese contrato
// nació de una queja de Angel —«rara vez es cortés»— y sigue vigente:
// su encargo de septiembre fue que TODOS los mensajes sean cordiales.
//
// El problema real de la tanda de ocho no era que hubiera disculpa: era
// que las cinco iban con el MISMO movimiento —«una disculpa por robarle
// un momento de su mañana»—. La orden decía «cambia la fórmula en cada
// mensaje», y eso sólo cambia las palabras: el gesto seguía siendo
// idéntico. Ahora rota el gesto, que es lo que se nota.
// ── LO QUEMADO (v368) ───────────────────────────────────────────────
// Angel marcó estas una por una leyendo mensajes reales. No son cuestión
// de gusto: son las que él reconoce al vuelo después de leer treinta al
// día, y en cuanto aparece una el mensaje vuelve a sonar a generador.
//
// Van en NEGATIVO a propósito y son la excepción a la regla del archivo
// de no dictar frases: aquí la frase literal es justo lo que hay que
// vetar. Por eso el nombre del export lleva PROHIBIDAS: es como
// `frases-dictadas.mjs` exime un bloque de vetos, y es el mismo trato
// que ya recibe FORMULAS_PROHIBIDAS_V2_IA, que también lista literales.
export const FORMULAS_QUEMADAS_PROHIBIDAS_IA = `- GASTADAS DE TANTO SALIR, y no hay excepción: la juntura «al hacer X gana Y» en cualquier redacción; el historial crediticio, el buró y el financiamiento futuro como razón; contar el atraso en semanas o decir lo que se le acumula; ofrecerte a ajustarte a lo que se pueda o a acomodarlo entre los dos; prometerle que su cuenta va a quedar tranquila o sin nadie encima; repetir la fórmula de cortesía de otro mensaje; afirmar de tu ruta nada que no sea de hoy; darle de antemano la salida de avisarte que no puede; comentarle el abono que ya hizo; convertir tu paso por su domicilio en la RAZÓN para pagar —como ofrecimiento de horario sí, como argumento no—; suponerle una dificultad que no te contó; y emojis, ninguno.`

export function vozGestorIA({ corta = false, previo = false, gastados = [] } = {}){
  const base = corta ? VOZ_GESTOR_CORTA_IA : VOZ_GESTOR_IA;
  const v = previo
    ? base
        .split(corta ? VOZ_DISCULPA_CORTA_IA : VOZ_DISCULPA_IA).join(VOZ_PREVIO_APERTURA_IA)
        .split(corta ? VOZ_ORDENES_CORTA_IA  : VOZ_ORDENES_IA ).join(VOZ_PREVIO_CIERRE_IA)
    : base;
  // EL SORTEO CORRE AQUÍ, NO EN LA CONSTANTE. Escrito dentro del `const`
  // se evaluaba UNA vez al cargar el módulo: el gesto quedaba fijo para
  // toda la vida del proceso y los 300 mensajes salían con el mismo.
  // Medido: 1 gesto distinto en 300 voces.
  const conGesto = v.split('@GESTO@').join(
    GESTOS_CORTESIA_IA[Math.floor(Math.random()*GESTOS_CORTESIA_IA.length)]);
  // El bloque de tono va DESPUÉS de la voz y antes de la prueba final:
  // es concreto y posicional, y en este archivo lo concreto le gana
  // siempre a lo abstracto. La lista negra cierra el bloque.
  return conGesto + '\n' + armarTonoCortesIA({ gastados, corta }) + '\n' + FORMULAS_QUEMADAS_PROHIBIDAS_IA;
}

// La notificación formal es un documento: el léxico de arriba la desarma.
// Se cambia la voz entera en vez de llenar la otra de excepciones.
export const VOZ_DOCUMENTO_IA = `[VOZ] Escribes un documento, no un chat. Registro expositivo y sobrio, tercera persona formal, sin emojis, sin coloquialismos y sin preguntas de conversación.
- Frases completas y declarativas. Un hecho por frase.
- Léxico de constatación: se hace de su conocimiento, registra, se encuentra vencido, a la fecha, permanece.
- Nada de dureza teatral ni de vocabulario de juzgado. La seriedad viene de la forma, no de las palabras grandes.
- El documento existe para que el cliente RESUELVA, no para asustarlo ni para que solo llame. El contacto se ofrece como medio para cumplir, no como objetivo.
- LA PRUEBA DEL FOLLETO: cada frase tiene que decir algo que solo aplique a ESTE crédito. Si una frase seguiría siendo verdad cambiándole el nombre al cliente y el banco, es relleno de folleto y se borra — no se reescribe, se borra. Formal no significa vago.
- Casos típicos de relleno, para que los reconozcas: prometer que "recupera el control", que "recupera su tranquilidad", que existen "alternativas disponibles" sin nombrar ninguna, o anunciar que algo "requiere atención inmediata" sin decir qué pasa si no.
- Un hecho por renglón, con salto de línea entre ellos. Un párrafo compacto de seis frases no se lee en un teléfono.`;

/**
 * Qué tan largo es de verdad este mensaje: 'corto' | 'normal' | 'largo'.
 *
 * SE LEE DE LA PROPIA INSTRUCCIÓN, no de una bandera aparte. La bandera
 * `esLargo` existía y el servidor no la mandaba: el prompt pedía 7 a 10
 * líneas y acto seguido enseñaba un ejemplo de 4, que es la receta exacta
 * de un mensaje corto. Derivarlo del texto hace que esa omisión ya no
 * pueda ocurrir — si la instrucción dice diez líneas, el nivel es largo
 * aunque quien llame se olvide de decirlo.
 *
 * `esLargo` se conserva y se respeta como piso, por si alguien lo manda.
 */
export function nivelExtensionIA(extensionInstr, esLargo){
  const s = String(extensionInstr||'');
  const rango = s.match(/(\d+)\s*a\s*(\d+)\s*l[ií]nea/i);
  const exacto = s.match(/exactamente\s+(\d+)\s*l[ií]nea/i);
  const tope = rango ? Number(rango[2]) : (exacto ? Number(exacto[1]) : 0);
  let n = 'normal';
  if(tope){ n = tope<=4 ? 'corto' : (tope>=7 ? 'largo' : 'normal'); }
  if(esLargo && n!=='largo') n = 'largo';
  return n;
}

export function _sitInstr(v){ const e=ETAPAS_IA.find(x=>x.v===v); return e?e.instr:''; }

// ═══════════════════════════════════════════════════════════════
// PANEL V2 — el generador de cobranza en uso
// ═══════════════════════════════════════════════════════════════
// Las cuatro tablas del panel y el ensamblador completo del prompt.
// construirSystemPromptV2IA es la pieza más delicada del proyecto:
// es el texto que define qué puede y qué no puede decirle la IA a un
// deudor real. Recibe todo ya calculado y devuelve la cadena; no lee
// nada del panel ni del teléfono, por eso puede correr en el
// servidor sin cambiarle una coma.

// ── EL CHIP DE EXTENSIÓN ERA DECORATIVO (v322) ──────────────────────
// Angel: "ya sea que seleccione corto, normal, detallado, es el mismo
// largo siempre". Cierto, y ésta era la causa principal: las dos
// situaciones de chat llevaban el techo en 'corto', así que el árbitro
// devolvía 'corto' para los tres chips. Elegir no hacía nada.
//
// El motivo original (v316) era real: "sin cifra y sin petición de
// dinero, un mensaje de diez renglones no tiene qué decir; se rellena
// repitiendo la misma idea con otras palabras". Pero ese motivo se
// escribió cuando el registro era el telegrama de Romero, donde de
// verdad no había nada más que decir. El registro de la v321 tiene siete
// movimientos y sí admite tres tamaños: el corto funde presentación y
// motivo, el detallado desarrolla la disponibilidad y la explicación.
//
// El techo sube a 'detallado'. Lo que impide el mensaje inflado ya no es
// un tope al chip, sino el pool: hay ejemplos CORTOS, NORMALES y LARGOS
// de verdad, y el selector enseña el que mide lo que se pidió.
export const BANDA_MAX_CHAT_IA = 'detallado';

// ═══════════════════════════════════════════════════════════════════
// SABER QUÉ PASÓ — la cuarta situación (v406)
// ═══════════════════════════════════════════════════════════════════
//
// QUÉ ES. Un mensaje cuya meta NO es cobrar hoy: es que el cliente cuente
// qué pasó. Angel dictó tres versiones que le gustaron (apertura de
// diálogo, enfoque en evitar acumulado, corta y directa) y ninguna cabía
// en el motor de siempre: su [VOZ] prohíbe hablar de ti, su cierre
// amarrado exige pedir la cantidad de HOY, el bloque de intercambio
// prohíbe nombrar opciones sin oferta del PAX y la [CADENCIA] obliga a
// un solo párrafo. Contradecirlo todo desde dentro de la visita habría
// dado un prompt que se pelea consigo mismo.
//
// POR QUÉ ES UNA SITUACIÓN Y NO UN OBJETIVO. El chip de objetivo se
// retiró en v312 porque no cambiaba ni un renglón del prompt, y
// «Que responda» se retiró en v297 por la misma causa: su cierre no
// pedía nada. La situación SÍ manda: trae su premisa, sus pools y su
// cierre propio (PETICIONES_DIALOGO_IA), y por eso aquí el chip hace algo.
//
// QUÉ SE RELAJA, Y SOLO AQUÍ.
//   · Puede hablar de sí mismo en primera persona (lo que busca, lo que
//     le toca hacer como gestor). El guardrail deja pasar «mi trabajo
//     es…» cuando llega situacion:'dialogo'; en cualquier otra situación
//     sigue siendo un crítico.
//   · Puede decir, EN GENERAL, que con lo que el cliente cuente verá qué
//     opciones presentarle o brindarle para ajustarlo a su situación.
//     Nunca nombra una (plan, descuento, liquidación, reestructura), ni
//     con cifra ni con plazo, ni promete que exista: quien autoriza una
//     salida sigue siendo el PAX. Las instrucciones describen el
//     MOVIMIENTO y no traen la frase escrita: las frases viven en los
//     ejemplos, que es donde el modelo las toma como muestra.
//   · Puede hablar de evitar que el atraso siga acumulándose, dicho como
//     razón para platicar y sin cifra. Es una palanca que ROTA entre
//     nueve ángulos, no una frase fija.
//
// QUÉ NO ENTRA. La oferta del PAX, el pago sugerido y el chip
// «Alternativa a ofrecer»: los tres piden cerrar con una cantidad y este
// mensaje no pide ninguna. Para comunicar una oferta se usa Visita o
// Notificación. Los días de atraso tampoco se dicen: el dato es el monto.
//
// INTERRUPTOR DE EMERGENCIA. DIALOGO_ACTIVO = false retira el chip y el
// constructor deja de tomar esta rama: una línea y una compilación.
export const DIALOGO_ACTIVO = true;

export const INSTR_DIALOGO_IA = `Hoy el gestor le escribe a este cliente para ABRIR LA CONVERSACIÓN: en su reporte la cuenta aparece en atraso, pero NO sabe por qué ni qué se le ha complicado. No es un cobro de hoy ni un aviso de visita: es preguntar y escuchar.
- El atraso se afirma como dato de su reporte —no se pregunta si ya pagó—, y la cifra, si viene, va en su propia frase.
- Lo que se busca es que el cliente cuente qué pasó o cómo está su situación. Se pregunta con apertura: sin suponerle una causa, sin ponerle la respuesta en la boca y sin darle a elegir entre motivos.
- NO pidas pago, cantidad, hora ni fecha, y no menciones visita: todo eso viene después de que responda.
- Puedes decir que con lo que te cuente quieres ver qué opciones podrías presentarle o brindarle para ajustarlo a su situación actual. Es una intención en general: no nombres ninguna opción concreta (ni plan, ni descuento, ni liquidación, ni reestructura), no le pongas cifra ni plazo y no prometas que exista una ni que se la vayan a autorizar.
- Puedes hablar de ti en primera persona para decir qué buscas con el mensaje o qué te toca hacer como gestor (entender su caso, escucharlo), con distinta redacción cada vez.
- NO menciones contactar o visitar referencias, familiares, compañeros de trabajo o su empleo: el contrato no autoriza ni respalda gestionar el cobro con terceros ajenos al crédito.
- Este mensaje no comunica ninguna oferta del PAX aunque el gestor haya capturado una: abre la conversación y nada más.
- El cierre lo pone la petición del ENCARGO. No agregues otra petición además de ésa.`;

// La presión llega hasta Media: una firmeza que apura no cabe en un mensaje
// que pregunta. El árbitro recorta Alta a Media (presionMax).
export const TONO_DIALOGO_IA = {
  suave: 'Cálido y cercano: alguien que se sienta a platicar con calma y se lo demuestra en cómo pregunta, no diciéndoselo. Frases con su cola de deferencia y sin apuro en la voz.',
  media: 'Amable y profesional: trato cordial y directo, con tono de plática y sin adorno. Preguntas y escuchas; no adviertes ni presionas.'
};
export function tonoDialogoIA(tonoObj){
  const v = String((tonoObj && tonoObj.v) || '').replace(/^presion-/, '');
  return TONO_DIALOGO_IA[v] || TONO_DIALOGO_IA.media;
}

// El perfil de pago de siempre empuja al abono («la salida alcanzable, el
// abono que sí pueda hoy»), que es justo lo que este mensaje no pide. Aquí
// solo dice CÓMO preguntar.
export const PERFILES_DIALOGO_IA = {
  buena:     'Cliente cumplido: este atraso es la excepción en él. Pregunta desde la confianza y sin sermón.',
  regular:   'Cliente con altibajos: pregunta con naturalidad, como quien quiere entender y no como quien sospecha.',
  batallozo: 'Cliente que batalla: escúchalo primero. Cero sermón y ninguna advertencia.'
};

// Sin comillas ni frases escritas: herramientas/frases-dictadas.mjs vigila
// que ninguna instrucción dicte lo que el modelo va a copiar.
export const VOZ_DIALOGO_IA = `[VOZ] Escribes como el gestor que quiere entender a esta persona antes de proponerle nada: cercano, tranquilo y profesional a la vez. No como un banco anónimo, no como un abogado y tampoco como un conocido de la calle.
- LO ESTÁS BUSCANDO PARA ESCUCHARLO, NO PARA RECLAMARLE. Informas el dato y preguntas. Explicarle su situación, contarle semanas o días de atraso, o hacerle ver lo que se le junta es reclamar, y eso no va: del atraso solo dices el monto.
- AQUÍ SÍ HABLAS DE TI, pero de lo que buscas y de lo que te toca hacer: entender su caso, oírlo de él antes que suponer, ver con él qué se puede presentar. Una sola frase de propósito por mensaje, con redacción distinta a la de otros días. No prometas que estás para servirle ni te ofrezcas de manera genérica: la disposición se nota en cómo preguntas.
- LA PREGUNTA ES ABIERTA. Preguntas qué pasó o cómo está su situación, sin decirle tú qué le pasó, sin listarle motivos posibles y sin lamentar una dificultad que no te contó.
- LA CORTESÍA SE DIRIGE A ÉL: el saludo que se toma su tiempo, el usted sostenido y la invitación a platicar con confianza. Sin disculparte por escribirle.
- OPCIONES, SOLO EN GENERAL. Puedes decir que con lo que te cuente ves qué se le puede presentar o brindar para ajustarlo a su situación actual, con tus propias palabras cada vez. Nunca nombras cuál, ni con cifra, ni con plazo.
- RITMO DESPAREJO. Frases de distinta medida y punto entre ellas. Si todas miden igual se nota la plantilla antes que las palabras.
- USTED SIEMPRE, y el léxico del oficio: abonar, cubrir, ponerse al corriente, opciones, alternativas. Ni el corporativo hueco —efectuar el pago, proceder con, a la brevedad— ni el habla de la calle.
- DE TU RUTA NO AFIRMES NADA: este mensaje no habla de visitas, de horarios ni de dónde andas.
- UNA SOLA COSA PEDIDA: que te cuente. Nada de hora, cantidad ni comprobante.
- CONCORDANCIA. El trato que te den los datos manda sobre TODO el mensaje: si es señorita, cada pronombre, adjetivo y participio que se refiera a ella va en femenino, y si es señor, en masculino. Si no te dan trato, escribe sin él y evita el género en vez de suponerlo.
- GASTADAS DE TANTO SALIR, y no hay excepción: el historial crediticio, el buró y el financiamiento futuro como razón; prometerle que su cuenta va a quedar tranquila o sin nadie encima; comentarle el abono que ya hizo; suponerle una dificultad que no te contó; y emojis, ninguno.
- PRUEBA FINAL: si al leerlo el cliente siente que le están cobrando en vez de que lo están escuchando, sobra algo. Si suena a centro de llamadas o a cuate, tampoco es tu voz.`;

// Sustituye a CIERRE_AMARRADO_IA, que exige pedir la cantidad de hoy.
export const CIERRE_DIALOGO_IA = `[LO QUE ABRE LA CONVERSACIÓN]
- Lo único que le pides es que te cuente su situación. No pidas cantidad, hora, fecha ni comprobante, y no agendes nada: ni visita, ni día, ni llamada.
- La petición es una invitación a contar, no un trámite: que responder le cueste una línea.
- Pide la respuesta sin plazo y sin meter una urgencia que el mensaje no sostenga.
- Después de la petición solo cabe una despedida cordial breve, y nunca un ofrecimiento genérico de servicio.`;

// La única salvedad al bloque [SIN CONSECUENCIAS]: evitar que el atraso siga
// acumulándose, dicho en positivo. Es el motivo de platicar, no una advertencia.
export const DIALOGO_EXCEPCION_CONSEC_IA = `
- Una sola salvedad: puedes decir, en positivo y en una frase, que la idea es buscar cómo evitar que el atraso siga acumulándose. Es el motivo de platicar y no una advertencia: sin cifra, sin decir por qué se acumula y sin ninguna consecuencia.`;

// ── LOS POOLS ────────────────────────────────────────────────────────
// Todos describen el MOVIMIENTO. Ninguno trae la frase entre comillas.
export const APERTURAS_DIALOGO_IA = [
  'Abre con el saludo por el momento del día que dice [HOY], con el trato y su nombre en esa misma frase, y una frase corta de gusto por saludarlo.',
  'Abre con el saludo y su nombre en una frase corta, y de ahí a presentarte en la frase siguiente.',
  'Abre con su nombre por delante y el saludo detrás, y la presentación en la frase que sigue.',
  'Abre con un saludo de plática —de los que se usan al empezar a hablar con alguien— y su nombre en la misma frase.',
  'Abre saludando por el momento del día y presentándote en esa misma frase, sin frase aparte de cortesía.',
  'Abre con el saludo, su nombre y, pegado a esa frase, quién eres y de qué banco es el crédito.',
  'Abre con el saludo y una pregunta breve de cómo ha estado, y después te presentas.',
  'Abre con el saludo sostenido y su nombre, sin nada más en esa frase; la presentación va sola en la siguiente.',
  'Abre con el saludo por el momento del día y di enseguida que hoy eres tú quien le escribe, con tu nombre.',
  'Abre con el saludo de plática y su nombre, y deja el gusto de saludarlo para cerrar esa misma frase.'
];

export const FORMAS_IDENT_DIALOGO_IA = [
  'las tres cosas —tu nombre, Controla Mx y el banco del crédito— en una sola frase corta, diciendo que hoy eres su gestor asignado',
  'tu nombre y tu empresa en una frase; en la siguiente, de qué banco es el crédito y que hoy eres el gestor que le corresponde',
  'tu nombre al abrir; a qué te dedicas —gestor de Controla Mx— y por cuenta de qué banco escribes, en la misma frase',
  'una frase corta con tu nombre y Controla Mx; el banco entra pegado al dato de la cuenta, más adelante',
  'di que hoy eres su gestor asignado para atender su cuenta, con tu nombre y tu empresa, y nombra al banco en esa misma frase',
  'presentación en dos tiempos: tu nombre y tu empresa primero; el banco y tu papel de gestor asignado de hoy, en la frase del dato de su cuenta'
];

export const ESQUELETOS_DIALOGO_CORTOS_IA = [
  'saludo con su nombre → identificación completa → el dato de su registro → lo que buscas entender, con la petición de que te cuente en la misma frase',
  'saludo con su nombre e identificación en la MISMA frase → el dato de su registro → lo que buscas entender y qué podrías presentarle a partir de eso, con la petición incluida',
  'saludo → identificación con tu papel de gestor asignado hoy → el dato de su registro → petición de que te cuente qué pasó, con lo que buscas dicho en la misma frase',
  'saludo e identificación fundidos → el dato de su registro → tu propósito de escucharlo → pregunta de cierre'
];

export const ESQUELETOS_DIALOGO_IA = [
  'saludo e identificación → el dato de su registro → lo que buscas entender de su situación → qué podrías presentarle a partir de eso → petición de que te platique',
  'saludo → identificación con tu papel de hoy → lo que buscas entender → el dato de su registro en su propia frase → qué podrías presentarle según lo que cuente → pregunta de cierre',
  'saludo con la identificación fundida → el dato de su registro → una pregunta abierta sobre qué se le ha complicado → lo que harías con esa información → invitación a platicar',
  'saludo → identificación → el motivo por el que escribes, dicho en primera persona → el dato de su registro → lo que buscas presentarle → petición de cierre',
  'saludo e identificación → el dato de su registro → petición abierta de que te cuente cómo va su caso → para qué lo quieres saber → cierre cordial breve'
];

export const ESQUELETOS_DIALOGO_LARGOS_IA = [
  'saludo e identificación → el dato de su registro → lo que buscas entender de su situación → por qué prefieres oírlo de él antes que suponer → qué podrías presentarle a partir de lo que cuente → petición de que te platique → cierre cordial breve',
  'saludo → identificación con tu papel de hoy → el dato de su registro → una pregunta abierta sobre qué pasó → lo que te toca hacer como gestor en esta conversación → qué opciones podrías presentarle para ajustarlas a su situación actual → petición de cierre',
  'saludo e identificación fundidos → lo que buscas entender → el dato de su registro en su propia frase → lo que el número solo no te dice → que con su respuesta revisas qué se le puede presentar → invitación a platicar con confianza → cierre cordial breve',
  'saludo → identificación → el dato de su registro → el motivo por el que escribes, en primera persona → cómo evitarías que el atraso siga acumulándose, dicho en positivo → qué opciones podrías presentarle → petición de que te cuente → despedida cordial'
];

// Cada una termina pidiendo que cuente. Si se añade un verbo aquí, tiene que
// entrar también en vCierre (ia-guardrail.js) o el mensaje se pagará dos veces.
export const PETICIONES_DIALOGO_IA = [
  'Pídele que te platique con confianza cómo va su situación con la cuenta.',
  'Pídele que te cuente qué fue lo que se le presentó con sus pagos.',
  'Pregúntale qué inconveniente ha tenido para ponerse al corriente.',
  'Pregúntale qué ha pasado con su cuenta, sin suponerle la causa.',
  'Pídele que te haga saber cómo está su situación para poder revisar contigo qué se puede presentar.',
  'Invítalo a contarte su caso con sus propias palabras, en una línea si quiere.',
  'Pregúntale directamente qué pasó con su cuenta y dile que con esa respuesta ves qué sigue.',
  'Pídele que te responda por este medio lo que quiera contarte de su situación.',
  'Pregúntale cómo lo ve él: qué ha complicado que se ponga al corriente.',
  'Pídele que te diga en qué punto está su caso desde su lado.'
];

export const CIERRES_ESTILO_DIALOGO_IA = [
  'formula el cierre como una invitación directa a platicar, en una sola frase.',
  'formula el cierre como una pregunta abierta sobre qué pasó.',
  'formula el cierre pidiendo que te cuente, con la promesa de revisar juntos lo que salga de ahí sin adelantar nada.',
  'formula el cierre como una sola pregunta corta, sin preámbulo.',
  'formula el cierre pidiendo que te haga saber cómo está, seguido de una despedida cordial breve.',
  'formula el cierre invitando a que te escriba con confianza y sin formalidades, en una frase.'
];

// CONTENIDO, no frase servida: cada uno es un eje distinto del mensaje.
export const ANGULOS_DIALOGO_IA = [
  'Apóyate sobre todo en entender su caso: lo que buscas es escucharlo antes de proponer nada.',
  'Apóyate sobre todo en ver qué opciones podrían presentársele a partir de lo que cuente, dicho en general y sin nombrar ninguna.',
  'Apóyate sobre todo en evitar que el atraso siga acumulándose, dicho como razón para platicar y no como advertencia.',
  'Apóyate sobre todo en la sencillez de la petición: contarte cómo está le cuesta una línea.',
  'Apóyate sobre todo en que prefieres oírlo de él antes que suponer algo por lo que dice tu reporte.',
  'Apóyate sobre todo en ajustar lo que se pueda plantear a su situación actual, sin adelantar nada concreto.',
  'Apóyate sobre todo en que lo que te sirve saber es lo que hay detrás del dato, más allá del número.',
  'Apóyate sobre todo en ponerse al corriente como meta de los dos: entender qué pasó es el primer paso.',
  'Apóyate sobre todo en el trato directo con la persona que le escribe hoy, sin intermediarios.'
];

// ── LOS EJEMPLOS ─────────────────────────────────────────────────────
// Tres bandas, elegidas por el chip: corto (3-4 frases, 2 bloques), normal
// (5-6, 3 bloques) y detallado (7-9, 3 bloques). Cada una trae [monto] en
// la frase del dato y siempre como « de [monto]»: la versión SIN cifra se
// deriva quitando « de [monto]», así que no hay dos pools que se
// queden viejos por separado. herramientas/dialogo.mjs lo comprueba.
//
// «mi trabajo es» aparece en dos de los veintiocho a propósito: es del
// registro que Angel pidió y el guardrail lo deja pasar SOLO aquí.
// Ninguno nombra un plan, un descuento ni una cifra distinta del monto.
export const EJEMPLOS_DIALOGO_IA = {
  corto: [
    `"Buenas tardes señor Rafael, le escribe Ubaldo de Controla Mx por parte de Banco Azteca, soy su gestor asignado el día de hoy.\n\nEn mi reporte tengo registrado un saldo en atraso de [monto]. Más allá del número, me gustaría saber qué se le presentó con la cuenta para ver qué opciones podemos plantearle y encontrar una solución juntos."`,
    `"Buen día señorita Kenia Judith, mi nombre es Ubaldo y soy gestor de Controla Mx para los créditos de Banco Azteca.\n\nEn mi lista su cuenta aparece con un atraso de [monto]. Prefiero preguntarle a usted qué ocurrió antes que suponerlo, ¿me cuenta cómo va su situación?"`,
    `"Señor Jorge Alberto, buenas tardes. Le habla Ubaldo, de Controla Mx, por la cuenta que tiene con Banco Azteca ([número de cliente]).\n\nEn mi reporte aparece un atraso de [monto]. Quisiera entender qué inconveniente ha tenido con sus pagos y, con eso, ver qué se le puede plantear según su situación actual."`,
    `"Qué tal señorita Yesenia Marlen, buenas tardes. Soy Ubaldo, gestor de Controla Mx, y hoy me tocó atender su cuenta de Banco Azteca.\n\nEn mi reporte figura un atraso de [monto]. Cuénteme qué pasó con sus pagos, que con lo que me diga reviso qué opciones le puedo presentar."`,
    `"Buenos días señor Rafael, le escribe Ubaldo de Controla Mx, cobranza de Banco Azteca, asignado hoy a su cuenta.\n\nTengo en lista un atraso de [monto], y lo que me interesa es conocer su caso: ¿qué fue lo que se le complicó? Con eso veo qué puedo presentarle para ajustarlo a su momento."`,
    `"Buenas tardes señorita Kenia Judith, gusto en saludarle. Soy Ubaldo, gestor de Controla Mx por parte de Banco Azteca.\n\nSu cuenta figura en mi reporte con un saldo en atraso de [monto]. Me gustaría escuchar de usted qué pasó, para buscar juntos una alternativa que le funcione."`,
    `"Buen día señorita Yesenia Marlen, le saluda Ubaldo de Controla Mx ([número de cliente]), asignado hoy para atender su cuenta de Banco Azteca.\n\nEn mi reporte me aparece un atraso de [monto]. Más que el dato me importa saber cómo está usted con este pendiente, ¿qué ha pasado?"`,
    `"Señor Jorge Alberto, buenos días. Le escribe Ubaldo, de Controla Mx, gestor asignado hoy por su crédito con Banco Azteca.\n\nTraigo en lista un atraso de [monto]. Le escribo para entender qué le ha impedido ponerse al corriente y ver con usted qué opciones le podemos brindar."`,
    `"Buen día señor Rafael, soy Ubaldo, de Controla Mx, y hoy le escribo como gestor asignado de su cuenta con Banco Azteca.\n\nLe informo que en mi reporte tiene un saldo en atraso de [monto]. ¿Me puede contar qué ocurrió con sus pagos? Me sirve saberlo para ver qué opciones le podemos presentar."`,
    `"Señorita Kenia Judith, buenas tardes. Le escribe Ubaldo de Controla Mx, cobranza de Banco Azteca.\n\nSu cuenta aparece en mi reporte con un atraso de [monto]. Lo que busco es platicar con usted y entender qué pasó, para plantearle opciones que le funcionen."`
  ],
  normal: [
    `"Buenas tardes señorita Yesenia Marlen, gusto en saludarle. Le habla Ubaldo de Controla Mx, soy su gestor asignado el día de hoy por su cuenta de Banco Azteca.\n\nTraigo en lista su cuenta con un saldo en atraso de [monto]. Le mando este mensaje porque me interesa saber qué se le ha estado complicando con la cuenta.\n\nPlatíqueme con confianza cómo anda su caso y vemos qué opciones podemos brindarle para ajustarlo a su situación actual."`,
    `"Qué tal señor Rafael, buenas tardes. Le saluda Ubaldo de Controla Mx, asignado el día de hoy para la atención de su cuenta en Banco Azteca.\n\nLe escribo porque en mi reporte figura un saldo en atraso de [monto]. La idea es platicar con usted y saber qué inconveniente ha tenido con sus pagos, para buscar alternativas que se ajusten a su situación y evitar que la cuenta se le siga acumulando.\n\nHágame saber cómo está su caso y con gusto lo revisamos."`,
    `"Buen día señor Jorge Alberto, le escribe Ubaldo, gestor de Controla Mx; el crédito es de Banco Azteca y hoy soy el gestor que le corresponde.\n\nMi reporte marca un atraso de [monto]. Antes de proponerle cualquier cosa prefiero oírlo de usted.\n\n¿Qué fue lo que pasó con sus pagos? Con lo que me cuente reviso qué le puedo presentar para que se ajuste a su situación."`,
    `"Buenas tardes señorita Kenia Judith. Soy Ubaldo, de Controla Mx, y le escribo por su crédito con Banco Azteca ([número de cliente]).\n\nEn mi lista aparece un saldo en atraso de [monto]. Como gestor, mi trabajo es conocer su situación antes de plantear nada, así que quisiera saber cómo ha estado la cuenta de su lado y qué se le presentó.\n\nCuénteme con confianza, que a partir de eso vemos qué opciones le podemos brindar para ponerse al corriente."`,
    `"Señorita Yesenia Marlen, buen día. Le escribe Ubaldo de Controla Mx, cobranza de Banco Azteca, y hoy soy el gestor que le corresponde.\n\nLe comento cómo lo tengo en mi reporte: un saldo en atraso de [monto]. Más allá de esa cifra, lo que quiero entender es qué pasó, porque el número solo no me lo dice.\n\nSi me lo platica, con gusto busco qué alternativas le puedo presentar a su medida."`,
    `"Qué tal señor Rafael, buenas tardes, gusto en saludarle. Le habla Ubaldo, gestor de Controla Mx por parte de Banco Azteca.\n\nLe escribo porque su cuenta aparece en mi reporte con un saldo en atraso de [monto], y me gustaría conocer su caso. La intención es platicar con usted y ver qué facilidades se le pueden plantear según su situación actual.\n\nHágame saber qué se le complicó y con eso lo revisamos."`,
    `"Buenos días señorita Kenia Judith, soy Ubaldo, de Controla Mx, gestor asignado hoy para su crédito con Banco Azteca.\n\nQuiero saber cómo va su situación con la cuenta. Aparece en mi reporte con un saldo en atraso de [monto], pero eso solo es un dato y lo importante es lo que hay detrás.\n\n¿Me platica qué ha pasado? A partir de lo que me diga reviso qué opciones le puedo brindar."`,
    `"Señor Jorge Alberto, muy buenos días. Le escribe Ubaldo de Controla Mx, del área de cobranza de Banco Azteca.\n\nTengo registrado en mi reporte un atraso de [monto] en su cuenta. Me interesa entender qué pasó con sus pagos y, a partir de ahí, ver qué se le puede presentar para ajustarlo a su situación de este momento.\n\nPlatíqueme cómo lo ve usted, con confianza. Saludos cordiales."`,
    `"Buenos días señor Jorge Alberto, soy Ubaldo, gestor de Controla Mx, y le escribo por su crédito con Banco Azteca.\n\nSegún mi reporte de hoy hay un saldo en atraso de [monto]. ¿Qué fue lo que pasó? Se lo pregunto porque para mí es más útil entender su situación que insistirle con el dato.\n\nSi me lo cuenta, reviso con usted qué alternativas podemos plantear a su medida. Quedo atento a lo que me diga."`,
    `"Buenas tardes señorita Yesenia Marlen, le saluda Ubaldo de Controla Mx; soy su gestor asignado hoy por su cuenta de Banco Azteca ([número de cliente]).\n\nEn mi lista tengo un saldo en atraso de [monto]. Me gustaría saber cómo ha estado su situación y qué le ha impedido ponerse al corriente.\n\nCon esa información puedo ver qué opciones o facilidades le podemos brindar. Hágame saber con confianza y lo platicamos."`
  ],
  largo: [
    `"Buenas tardes señor Rafael, gusto en saludarle. Le habla Ubaldo de Controla Mx, soy su gestor asignado el día de hoy por su cuenta de Banco Azteca ([número de cliente]).\n\nTraigo en lista su cuenta con un saldo en atraso de [monto]. Le mando este mensaje porque me interesa saber qué se le ha estado complicando o qué inconveniente se le presentó con los pagos. No lo pregunto por curiosidad: cada caso es distinto y no quiero plantearle nada que no le sirva.\n\nComo gestor, mi trabajo es conocer su situación para ver qué opciones podemos presentarle y ajustarlas a lo que está viviendo. Platíqueme con confianza cómo anda su caso y vemos qué podemos hacer juntos. Quedo atento a su mensaje."`,
    `"Qué tal señorita Kenia Judith, buenas tardes. Le saluda Ubaldo de Controla Mx, asignado el día de hoy para la atención de su cuenta en Banco Azteca.\n\nLe escribo porque en mi reporte figura un saldo en atraso de [monto]. La intención de este mensaje es platicar con usted y saber qué inconveniente ha tenido con sus pagos. Prefiero preguntárselo directamente que suponer algo por lo que dice un sistema.\n\nCon lo que me cuente busco alternativas que se ajusten a su situación, y de paso evitar que la cuenta se le siga acumulando. Hágame saber cómo está su caso y con gusto revisamos qué opciones podemos manejar para apoyarle. Saludos cordiales."`,
    `"Señor Jorge Alberto, buenas tardes. Le escribe Ubaldo de Controla Mx por parte de Banco Azteca, soy su gestor asignado el día de hoy.\n\nEn mi reporte tengo registrado un saldo en atraso de [monto]. Más allá del número, me gustaría saber qué problema se le presentó con la cuenta. La idea es entender su caso.\n\nUna vez que lo conozca, veo qué opciones o facilidades le podemos plantear y buscamos una solución juntos. ¿Me puede platicar cómo va su situación? Le agradezco su respuesta."`,
    `"Buenas tardes señorita Yesenia Marlen. Le escribe Ubaldo, gestor de Controla Mx, y el crédito que le menciono es de Banco Azteca.\n\nMi reporte de hoy trae su cuenta con un saldo en atraso de [monto]. Lo que quiero es entender cómo está usted con esto. Cada situación tiene su historia y prefiero conocer la suya antes de sugerir un camino.\n\nSi me la cuenta, veo qué alternativas le puedo presentar para ajustarlas a su situación actual. ¿Qué ha pasado con sus pagos? Quedo atento a lo que me diga."`,
    `"Qué tal señor Rafael, buenos días. Le habla Ubaldo de Controla Mx, cobranza de Banco Azteca, asignado hoy a su cuenta.\n\nEn mi lista aparece un saldo en atraso de [monto]. Le escribo para conocer su situación: qué ocurrió, cómo lo está viendo y qué se le ha dificultado. Lo pregunto porque la cifra sola no cuenta la historia.\n\nCon esa información puedo revisar qué opciones presentarle y así ajustarlas a su momento, sin que tenga que decidir nada ahora. Cuénteme con confianza cómo está su caso."`,
    `"Señorita Kenia Judith, muy buenas tardes. Le saluda Ubaldo, de Controla Mx, por parte de Banco Azteca; hoy soy el gestor que le corresponde.\n\nRevisando mi reporte veo un saldo en atraso de [monto] en su cuenta. Me gustaría platicar con usted para saber qué pasó, sin suponer nada. Puede que haya algo que yo no sepa y que cambie por completo la conversación.\n\nA partir de lo que me diga, veo qué opciones le podemos brindar para ajustarlas a su situación de ahora. ¿Cómo lo ve usted? Quedo atento a su mensaje."`,
    `"Buenas tardes señor Jorge Alberto, le escribe Ubaldo de Controla Mx, gestor asignado el día de hoy para atender su cuenta de Banco Azteca ([número de cliente]).\n\nLe cuento cómo aparece en mi reporte: un saldo en atraso de [monto]. Mi interés es que me platique qué inconveniente tuvo, porque de eso depende lo que se le pueda ofrecer. Sin conocer su caso, cualquier propuesta sería a ciegas.\n\nPor eso le pido que me escriba con confianza cómo va todo por su lado. Con esa respuesta reviso qué opciones podemos presentarle y ajustarlas a su situación actual. Gracias de antemano por su tiempo."`,
    `"Buenos días señorita Yesenia Marlen. Le escribe Ubaldo de Controla Mx por su crédito con Banco Azteca, del que hoy soy su gestor asignado.\n\nEn mi reporte aparece un saldo en atraso de [monto]. Quiero conocer su caso antes de proponerle cualquier cosa, porque solo así puedo plantear algo que sí le sirva. Prefiero escucharlo de usted que quedarme con lo que dice el sistema.\n\nPor eso le pido que me platique qué ha pasado. Con lo que me diga reviso qué opciones le podemos presentar, ajustadas a su situación de este momento. Quedo atento a su respuesta."`
  ]
};

/**
 * Un ejemplo de la banda pedida, ya listo para ir al prompt.
 *
 * @param {object} o
 * @param {'corto'|'normal'|'largo'} o.banda
 * @param {boolean} o.conCifra        false = se deriva la versión sin cifra
 * @param {boolean} o.pideNumero      true solo si el mensaje DEBE llevar el
 *        número de cuenta (primer contacto y hay cuenta): el ejemplo lo lleva
 *        SIEMPRE, para que lo que se le dice y lo que se le enseña vayan
 *        juntos. Si es false se quita de donde salga.
 * @param {function} [azar]           por defecto Math.random
 */
export function elegirEjemploDialogoIA({ banda, conCifra = true, pideNumero = false, azar } = {}){
  const rnd = azar || Math.random;
  const pool = EJEMPLOS_DIALOGO_IA[banda] || EJEMPLOS_DIALOGO_IA.normal;
  let t = pool[Math.floor(rnd() * pool.length)];
  if(!conCifra) t = t.replace(/ de \[monto\]/g, '');
  if(!pideNumero) t = t.replace(/\s*\(\[número de cliente\]\)/g, '');
  // Filtrar el pool a los que ya traen el número dejaba dos por banda, y dos
  // es una plantilla. Se INSERTA donde falta —pegado al banco, que es donde
  // la [LEY] lo pide— y los veintiocho siguen disponibles.
  else if(!t.includes('[número de cliente]')) t = t.replace('Banco Azteca', 'Banco Azteca ([número de cliente])');
  return t;
}

/** Cómo se ve el mensaje en pantalla, por banda. Sustituye a [CADENCIA] de chat. */
export function cadenciaDialogoIA(nivel){
  const corto = nivel === 'corto', largo = nivel === 'largo';
  const bloques = corto
    ? 'DOS BLOQUES separados por una línea en blanco: el primero con el saludo y quién eres; el segundo con el dato y lo que buscas.'
    : 'TRES BLOQUES separados por una línea en blanco: el primero con el saludo y quién eres; el segundo con el dato y lo que buscas entender; el tercero con la petición y el cierre.';
  const frases = corto ? 'De tres a cuatro frases' : largo ? 'De siete a nueve frases' : 'De cinco a seis frases';
  return `[CADENCIA] Cómo se ve esto en la pantalla del cliente:
- ${bloques}
- UN BLOQUE NO ES UNA ORACIÓN: dentro de cada bloque van una o varias frases con punto entre ellas. Un bloque cosido con comas y gerundios encadenados es una sola oración disfrazada.
- ${frases} en total, y ninguna que encadene tres ideas seguidas.
- Las partes del recorrido del ENCARGO son el ORDEN de las ideas: repártelas entre los bloques, sin numerarlas ni titularlas.
- La firma y el teléfono al pie NO van. Esto le llega desde tu número.`;
}

/**
 * La [LEY] de siempre, con DOS viñetas cambiadas y solo para esta situación.
 * Se sustituyen por su arranque y no se reescribe la LEY entera: así la
 * identificación, el número de cuenta, la cifra y la firma siguen siendo UNA
 * sola fuente, la de construirSystemPromptV2IA.
 */
export function ajustarLeyDialogoIA(ley){
  const IDENT = '- Y SE DICE ASÍ: en primera persona —soy X, le escribe X— y diciendo a qué te dedicas. Puedes decir que hoy eres su gestor asignado, con distinta redacción cada vez. Queda fuera poner esa cuenta bajo tu cargo o tu seguimiento, decir que tú la llevas, hablar de ti en tercera persona y presentarte como el atajo que evita al banco. El crédito es de Banco Azteca y el cliente le debe al banco, no a ti: tú cobras en la calle por Controla Mx. Es UNA cuenta, nunca las cuentas.';
  const PAX = '- ESTE MENSAJE NO COMUNICA OFERTAS. No nombres descuentos, planes, liquidaciones, reestructuras ni porcentajes, ni con número ni sin él. Lo único que puedes decir es la intención en general: que con lo que el cliente te cuente quieres ver qué opciones podrías presentarle o brindarle para ajustarlo a su situación actual, sin nombrar ninguna y sin prometer que exista una. No es prudencia con los números: quien autoriza una salida es el PAX, no tú.';
  // La LEY de siempre cierra con «el mensaje termina en lo que le pides». Aquí
  // los ejemplos de Angel cierran con una despedida cordial de una frase, y
  // entre lo que se le dice y lo que se le enseña el modelo copia lo segundo:
  // se corrige la orden, no el ejemplo. La firma al pie sigue prohibida.
  const FIRMA = '- NO firmes. Ni pie de empresa, ni cargo, ni teléfonos al final: esto es un WhatsApp que le llega desde tu número. Tras lo que le pides solo cabe una despedida cordial de una frase.';
  // La [LEY] de la cifra explica POR QUÉ va el monto con «un mensaje de cobranza
  // sin cantidad no le dice cuánto tiene que reunir»: es el argumento de pedir
  // dinero, y aquí no se pide. Se conserva la orden (la cifra va) y se quita el
  // porqué que contradice a [LA SITUACIÓN].
  const CLAUSULA_REUNIR = ', y un mensaje de cobranza sin cantidad no le dice cuánto tiene que reunir.';
  // Sin cifra, la [LEY] manda «ancla lo concreto en su día de pago»: aquí no hay
  // nada que anclar en el día, el dato es que la cuenta aparece en atraso.
  const ANCLA_DIA = ' Ancla lo concreto en su día de pago.';
  return String(ley).split(CLAUSULA_REUNIR).join('.')
    .split(ANCLA_DIA).join(' El único dato que das es que la cuenta aparece en atraso en tu reporte.')
    .split('\n').map(l =>
      l.startsWith('- Y SE DICE ASÍ:') ? IDENT
    : l.startsWith('- SIN BLOQUE DEL PAX NO HAY SALIDA') ? PAX
    : l.startsWith('- NO firmes.') ? FIRMA
    : l
  ).join('\n');
}


export const SITUACIONES_V2 = [
  // VISITA HOY — sin límites a propósito. Es la única situación donde el
  // gestor constató el atraso él mismo y va a estar en la puerta: cualquier
  // presión, extensión y objetivo son defendibles. Poner topes aquí sería
  // simetría, no criterio.
  // extensionMax 'corto' (v316): sin cifra y sin petición de dinero, un
  // mensaje de diez renglones no tiene qué decir. Lo que le queda es
  // repetir la misma idea con otras palabras, que es exactamente lo que
  // el comentario del pool largo describe como el fallo del detallado.
  {v:'visita', l:'📍 Visita hoy', instr:()=>_sitInstr('visita'), consec:'visita', diasOk:true, hora:false,
   extensionMax:BANDA_MAX_CHAT_IA},
  // NO SÉ SI YA PAGÓ — la más delicada de todas, y la que más se cuidó.
  //
  // Techo en media: su instrucción exige que todo vaya en condicional y
  // que NUNCA suene a reclamo, porque si el cliente ya pagó y recibe un
  // mensaje agresivo se molesta y se pierde el contacto. Firme empuja
  // justo hacia ahí.
  //
  // Fuera el objetivo "Que pague hoy": su cierre pide "una respuesta
  // concreta para HOY: qué cantidad y a qué hora", y eso da el impago por
  // hecho — exactamente lo que esta situación no puede hacer. Quedan
  // "Que responda" y "Que acepte una salida", que son los que sí
  // funcionan sin saber si pagó. Si de verdad quieres exigir el pago de
  // hoy, la situación honesta es Visita hoy o Último aviso.
  {v:'seguimiento', l:'🔁 No sé si ya pagó', instr:()=>_sitInstr('seguimiento'), consec:'visita', diasOk:false, hora:false,
   presionMax:'media', objetivosOff:['hoy'], extensionMax:BANDA_MAX_CHAT_IA},
  // NOTIFICACIÓN FORMAL — pedida por Angel el 11-ago-2026, a partir de una
  // plantilla que circula entre gestores.
  //
  // QUÉ SE TOMÓ DE ESA PLANTILLA: el registro de documento. Encabezado en
  // mayúsculas, "C. Nombre / Presente.", cuerpo expositivo, firma con
  // nombre y teléfono. Eso es lo que hace que el cliente lo lea distinto
  // a los otros veinte mensajes de WhatsApp que recibe al día, y no
  // requiere afirmar nada falso.
  //
  // QUÉ NO SE TOMÓ, Y POR QUÉ. El original anunciaba que en 24 horas se
  // presentaría el contrato ante un despacho, con apercibimiento y cita
  // del Código de Comercio. Angel confirmó que eso NO ocurre. El CPF 284
  // Bis castiga con 1 a 4 años la cobranza extrajudicial ilegítima, y su
  // excepción ampara informar consecuencias REALES — no anunciar hechos
  // que no van a suceder. Además el que firma es el gestor, con su nombre
  // y su teléfono: el riesgo es personal suyo, no del banco.
  //
  // QUÉ SUSTITUYE A ESA AMENAZA: un plazo que sí es verdad. Lo que vence
  // en 24 horas es la OFERTA autorizada en PAX — el descuento se pierde y
  // hay que volver a solicitarlo. Aprieta igual y se puede sostener.
  // Por eso el plazo solo se menciona cuando hay monto autorizado: sin
  // oferta que perder, no hay nada que venza.
  // Los límites van declarados aquí, no repartidos en condiciones por el
  // código: presión mínima, extensión mínima, objetivos que no aplican y
  // si el perfil de pago debe callarse. Ver _v2PresionEf/_v2ExtensionEf.
  {v:'notificacion', l:'📑 Notificación formal', instr:()=>_sitInstr('notificacion'),
   consec:'ultima', diasOk:true, hora:false,
   // extensionMin 'largo' y no 'normal': el formato obligatorio ya se lleva
   // cuatro líneas (título, "C. Nombre", "Presente.", firma) antes de decir
   // nada. Pedirle 4 a 6 líneas mientras se le enseña un ejemplo de 12 es
   // la misma contradicción que hacía inútil la extensión detallada.
   presionMin:'media', perfilOff:true,   // extensionMin:'largo' retirado en v298: la notificación obedece el chip de extensión como el resto
   // Excepción declarada: "Atentamente" y "Por medio del presente" están en
   // la lista de fórmulas prohibidas porque delatan plantilla — pero en un
   // documento formal son parte de la forma, y sus propios ejemplos las
   // usan. Sin esta excepción el prompt se contradecía a sí mismo.
   formulasPermitidas:['Atentamente','Por medio del presente']},
  // SABER QUÉ PASÓ (v406) — ver el bloque «SABER QUÉ PASÓ» más arriba.
  // presionMax 'media': una firmeza que apura no cabe en un mensaje que
  // pregunta. diasOk queda en true a propósito: `noAfirma` se deriva de
  // diasOk === false, y esta situación SÍ afirma el atraso (lo lee de su
  // reporte). Los días no se mandan al modelo: ver `sinDias` abajo.
  // objetivosOff 'hoy': su cierre pide la cantidad de hoy y aquí no se pide.
  ...(DIALOGO_ACTIVO ? [
  {v:'dialogo', l:'🗣️ Saber qué pasó', instr:()=>INSTR_DIALOGO_IA, consec:'visita', diasOk:true, hora:false,
   presionMax:'media', objetivosOff:['hoy'], extensionMax:BANDA_MAX_CHAT_IA,
   // Los días de atraso ni siquiera se mandan al modelo: el dato de esta situación es el
   // monto, y contar días o semanas es reclamar. Lo leen armar-prompt.mjs y ia-mensajes.js.
   sinDias:true}
  ] : [])
];

export const ORDEN_PRESION_V2   = ['suave','media','alta'];
export const ORDEN_EXTENSION_V2 = ['corto','normal','largo'];

// ── EL TECHO DE BANDA DEL CHAT, EN UNA SOLA LINEA ────────────────────
// Ya paso con MODELO_IA repartido en cuatro sitios: basta con que uno se
// quede atras para que media app haga otra cosa. Aqui hay TRES caminos
// que eligen banda —la ficha y el numero libre por resolverSituacionV2,
// la tanda por su propio chip, y el gemelo de la tanda en el servidor—
// asi que el valor vive aqui y los tres lo leen.
//
// Por que 'corto': sin cifra y sin peticion de dinero (ver CIFRA_EN_CHAT)
// un mensaje largo no tiene que decir, y se rellena repitiendo la misma
// idea con otras palabras. Devolver las tres bandas es cambiar esta linea.

/**
 * La banda que de verdad se va a usar, con el piso y el techo aplicados.
 *
 * EL PISO DE LA NOTIFICACION YA ESTABA DUPLICADO en centro-envio.js y en
 * armar-prompt.mjs, y su propio comentario cuenta que estuvo un tiempo en
 * uno solo: la misma pantalla daba un mensaje distinto segun contestara
 * Netlify o el telefono. Se unifica aqui de paso.
 *
 * @param {string} etapa   'visita' | 'seguimiento' | 'notificacion' | 'ultima'
 * @param {string} pedida  la banda del chip: 'corto' | 'normal' | 'detallado'
 */
export function extensionEfectivaIA(etapa, pedida){
  // Piso: su formato obligatorio gasta cuatro renglones antes de decir nada.
  if(String(etapa) === 'notificacion') return 'detallado';
  const ORDEN = ['corto','normal','detallado'];
  const p = ORDEN.indexOf(String(pedida));
  const max = ORDEN.indexOf(BANDA_MAX_CHAT_IA);
  return (p < 0 || p > max) ? BANDA_MAX_CHAT_IA : pedida;
}

// DOS CATÁLOGOS, UN SOLO ESCALÓN. EXTENSIONES_IA (ficha y número libre)
// llama 'detallado' a lo que EXTENSIONES_V2 llama 'largo'. ORDEN_EXTENSION_V2
// solo conoce 'largo', así que un 'detallado' daba indexOf -1 y encajarV2
// devolvía el valor intacto: el extensionMin de la Notificación formal no se
// aplicaba nunca desde la ficha. No se unifican los valores porque
// 'detallado' está guardado en plantillas y leído en cuatro sitios; se
// declara la equivalencia en un solo lugar.
export const EQUIV_ESCALON_V2 = {detallado:'largo', largo:'detallado'};

/** indexOf que además acepta el nombre equivalente del mismo escalón. */
function _idxEquiv(orden, v){
  let i = orden.indexOf(v);
  if(i === -1 && EQUIV_ESCALON_V2[v]) i = orden.indexOf(EQUIV_ESCALON_V2[v]);
  return i;
}

/**
 * Busca una extensión en un catálogo aceptando el nombre equivalente.
 * El árbitro devuelve siempre el vocabulario de ORDEN_EXTENSION_V2
 * ('largo'); quien use EXTENSIONES_IA necesita 'detallado'.
 */
export function extensionDeV2(catalogo, v){
  return catalogo.find(x=>x.v===v)
      || catalogo.find(x=>x.v===EQUIV_ESCALON_V2[v])
      || null;
}

/** Mete un valor dentro de [minimo, maximo] siguiendo el orden dado. */
export function encajarV2(valor, minimo, maximo, orden){
  let i = _idxEquiv(orden, valor);
  if(i===-1) return valor;
  const j = minimo ? _idxEquiv(orden, minimo) : -1;
  const k = maximo ? _idxEquiv(orden, maximo) : -1;
  if(j!==-1 && i<j) i=j;
  if(k!==-1 && i>k) i=k;
  return orden[i];
}

/**
 * EL ÁRBITRO ÚNICO DEL PANEL V2.
 *
 * Recibe lo que el gestor eligió y devuelve lo que de verdad se va a
 * usar, con los topes de la situación ya aplicados y el `etapaObj`
 * completo — incluidas `formulasPermitidas` y la voz.
 *
 * LO LLAMAN LOS DOS LADOS. El teléfono para pintar los chips y el brief;
 * el servidor para armar el prompt. Antes cada uno decidía por su
 * cuenta y no coincidían: la presión iba corregida en el viaje pero la
 * extensión y el objetivo iban crudos, y `formulasPermitidas` no
 * viajaba en absoluto.
 *
 * Y el servidor lo aplica AUNQUE el teléfono ya mande valores
 * corregidos: encajar dos veces da lo mismo, y así un APK viejo que
 * mande el valor crudo tampoco produce un mensaje fuera de sitio.
 */
export function resolverSituacionV2({ etapa, objetivo, presion, extension } = {}){
  // BUSCA EN LA TABLA UNIFICADA, no en la base. Con la base, las cuatro
  // situaciones de domicilio no se encontraban y caían al respaldo
  // —'visita'— sin avisar: el gestor elegía "Me atendió otra persona" y
  // el prompt se armaba como una visita normal, sin el veto de terceros
  // que esa escena obliga. No hay error, solo un mensaje peligroso.
  const _tabla = (typeof SITUACIONES_UNIFICADAS_V2 !== 'undefined')
    ? SITUACIONES_UNIFICADAS_V2 : SITUACIONES_V2;
  const sit = _tabla.find(x=>x.v===etapa) || _tabla[0];

  const presionEf   = encajarV2(presion,   sit.presionMin,   sit.presionMax,   ORDEN_PRESION_V2);
  const extensionEf = encajarV2(extension, sit.extensionMin, sit.extensionMax, ORDEN_EXTENSION_V2);

  const off = sit.objetivosOff || [];
  const disponibles = OBJETIVOS_V2.filter(o => off.indexOf(o.v) === -1);
  const okObj = disponibles.length ? disponibles : OBJETIVOS_V2;
  const objetivoEf = okObj.some(o=>o.v===objetivo) ? objetivo : okObj[0].v;

  return {
    sit,
    presionEf, extensionEf, objetivoEf,
    objetivosDisponibles: okObj,
    perfilOff: !!sit.perfilOff,
    // Se arma AQUÍ y no en cada llamador: es el objeto que se olvidaba
    // a medio construir.
    etapaObj: {
      v: sit.v,
      l: sit.l,
      instr: (typeof sit.instr === 'function') ? sit.instr() : sit.instr,
      formulasPermitidas: sit.formulasPermitidas || [],
      voz: sit.voz || (sit.v === 'notificacion' ? 'documento' : ''),
      // Viaja hasta el constructor: es lo que enciende el veto de
      // terceros por ESCENA y no por palabra suelta en el texto libre.
      terceroEnJuego: !!sit.terceroEnJuego,
      // Situaciones cuya premisa es que el gestor NO constató el impago.
      // Se deriva de diasOk, que ya marca exactamente eso: si el atraso
      // no aplica, es porque la situación no afirma que deba.
      noAfirma: sit.diasOk === false,
    },
  };
}

// Cuando la presión no deja advertir nada, la ausencia se DECLARA. No
// basta con mandar el bloque vacío: la instrucción de "Último aviso"
// remite literalmente a [CONSECUENCIAS PERMITIDAS], y sin esto el
// modelo recibe una orden que apunta a una sección que no existe.
// Estaba escrito dos veces (servidor y ficha) y FALTABA en el panel v2
// del teléfono, que mandaba cadena vacía.
// SE DICE COMO PROHIBICIÓN, NO COMO SILENCIO. Un prompt que simplemente
// omite el menú deja al modelo libre de traerse los moratorios de su
// propio conocimiento del dominio, que es abundante.
// v388: mismo hueco que en obtenerConsecuenciasIA, y éste es el bloque
// que de verdad viaja en 'seguimiento' con presión suave o media —la
// presión normal de Angel—, no aquél: "mientras el expediente no pase a
// otra instancia, aquí todavía podemos resolverlo" no usa ninguna de las
// palabras de abajo y dice lo mismo que advertir, solo que al revés.
export const SIN_CONSECUENCIAS_V2 = '[SIN CONSECUENCIAS] Este mensaje no menciona ninguna consecuencia: ni intereses moratorios, ni buró de crédito, ni acciones legales, ni escalamiento del caso, ni advertencia de ningún tipo, ni de pasada ni como posibilidad, y tampoco invertida en oportunidad con una fecha límite detrás: ofrecer seguir ayudando SOLO MIENTRAS algo no ocurra dice exactamente lo mismo que advertir que va a ocurrir, nomás con la gramática al revés, y cuenta igual de prohibido aunque no aparezca ninguna de las palabras de arriba. Su peso sale del trato y de lo que le pides. Si alguna instrucción de ETAPA te remite a una lista de consecuencias permitidas, ignórala: en este mensaje esa lista está vacía a propósito.';

// OBJETIVO: qué cuenta como éxito de ESTE mensaje. Reemplaza al selector de producto — la
// salida concreta la eligen el modelo y el perfil (o PAX cuando aplique), no un chip.
export const OBJETIVOS_V2 = [
  // ── ESTE `cierre` NO LLEGA AL PROMPT ──────────────────────────────
  // Viaja como `cierreInstr` y en construirSystemPromptV2IA se lee como
  // `peticion || cierreInstr`. `obtenerPeticionIA` sortea de pools que
  // son constantes no vacías, así que nunca devuelve algo falso y el
  // `||` no cae jamás al segundo operando. Es el mismo hallazgo que
  // retiró el chip "Qué quieres lograr" en la v312.
  //
  // Se deja el texto —describe la intención del objetivo y el día que se
  // reconecte tiene que estar— pero AQUÍ NO SE AFINA NADA: el cierre de
  // verdad se cambia en PETICIONES_IA. Ese es el sitio.
  {v:'hoy', l:'💰 Que pague hoy', solInstr:'',
   cierre:'la última línea pide UNA sola cosa concreta para HOY —la cantidad, o la hora, o el día—, contestable en una línea. Un mensaje que no pide respuesta no cobra, y uno que pide cuatro tampoco.'},
  // "Que responda" se retiró en v297 a petición de Angel. Su cierre era el
  // único que NO pedía dinero, y esa función la cubre ahora "Que acepte una
  // salida", que tampoco exige cantidad — ofrece caminos. Si alguna vez
  // vuelve, vuelve con su cierre: sin él, el objetivo no hace nada.
  {v:'salida', l:'🧩 Que acepte una salida', 
   solInstr:'Ofrece DOS caminos para regularizar (por ejemplo: abonar hoy lo que tenga disponible, o acordar un plan a su medida) — solo la posibilidad, sin definir exhibiciones, montos, fechas ni porcentajes: los detalles se acuerdan contigo o con el banco.',
   cierre:'la última línea pide que elija uno de los caminos ofrecidos o que proponga el suyo.'}
];

// PRESIÓN: el dial real de cobranza. Decide registro Y política de advertencias juntos,
// siempre dentro del marco legal (284 Bis: informar consecuencias reales ≠ intimidar).
export const PRESIONES_V2 = [
  {v:'suave', l:'🕊️ Suave', consecOn:false,
   tono:'Cálido y de aliado: alguien que está del lado del cliente y se lo demuestra en cómo le habla, no diciéndoselo. Frases con su cola de deferencia, sin prisa en la voz aunque lo que pidas sea de hoy.'},
  // consecOn PASÓ A false EN v298. Media es la presión normal de Angel, así
  // que el bloque [CONSECUENCIAS PERMITIDAS] entraba en 100 de cada 100
  // mensajes — y ese bloque, aunque está redactado como restricción
  // ("usa únicamente estas"), el modelo lo lee como menú y las usa.
  // De ahí que los moratorios salieran en todos.
  //
  // Además es la palanca con peor evidencia: Seira, Elizondo y
  // Laguna-Müggenburg (AEJ:EP 2017, RCT con 167,190 tarjetahabientes
  // mexicanos) midieron efecto NULO en las divulgaciones de tasa. El
  // mismo dato entra ahora por su lado útil, en BENEFICIOS_IA: qué le
  // BAJA al cliente si abona, no qué le sube si no.
  //
  // Advertir sigue siendo posible: es lo que distingue a la presión Alta.
  {v:'media', l:'⚖️ Media', consecOn:false,
   // v373: reescrito. Encontrado sobre la queja de Angel de que "el tono
   // no viene nada": con semilla fija, Suave y Media daban EL MISMO
   // prompt salvo 1 de 112 líneas — la propia frase de tono, y esa frase
   // encima prometía algo que no se cumplía ("si adviertes algo, MÁXIMO
   // UNA consecuencia de las permitidas") cuando consecOn:false deja
   // bloqueConsecuencias vacío: no hay ninguna permitida que advertir.
   // Se quita la promesa que no se sostiene y se le da un ángulo propio
   // —directo y práctico, no de aliado— en vez de una calidez casi
   // calcada de Suave. Sigue sin tocar consecOn: la razón de fondo por
   // la que se apagó (arriba) no cambió.
   tono:'Profesional y directo, sin la calidez de aliado de Suave ni la firmeza de Alta: vas al grano con respeto. Frases cortas y cerradas, cortesía sobria, cero adorno. Ni te acercas ni adviertes: informas y pides.'},
  {v:'alta', l:'🔥 Alta', consecOn:true,
   tono:'Firme y directo: urgencia real, sin rodeos, sin faltar el respeto y sin intimidar. Apóyate en las consecuencias permitidas (máximo dos) y en pedir definición inmediata.'}
];

export const EXTENSIONES_V2 = [
  {v:'corto', l:'✂️ Corto', instr:'2 a 3 líneas, directo al punto'},
  {v:'normal', l:'📄 Normal', instr:'4 a 6 líneas'},
  {v:'largo', l:'📚 Largo', instr:'7 a 10 líneas, desarrollando el argumento con calma'}
];

// Constructor del systemPrompt v2. Recibe todo ya resuelto; aquí solo se arbitra y arma el brief.
// ── EL ACUERDO PREVIO QUE NO SE CUMPLIÓ ──────────────────────────────
//
// Cuando el cliente quedó en pagar una fecha y no se registró el pago,
// el mensaje PUEDE retomarlo. Fingir que la conversación nunca ocurrió
// hace ver desorganizado al gestor, y un cobrador de verdad retoma lo
// que se acordó.
//
// EL RIESGO ES DE ESTADÍSTICA, NO DE CRITERIO. En los textos de
// cobranza con los que se entrenó el modelo, mencionar un acuerdo
// incumplido va casi siempre seguido de un reproche. Si el prompt solo
// dijera "menciona el acuerdo previo", el modelo completaría el patrón
// por su cuenta. Por eso el bloque no menciona el acuerdo: describe qué
// hacer CON él.
//
// SE DESCRIBE EL MOVIMIENTO, NO SE DAN FRASES. Es la lección de los
// bloques de empatía: un ejemplo redactado se copia palabra por palabra
// en todos los mensajes y se vuelve una fórmula reconocible. Lo único
// que se cita literal es lo prohibido, que no hay riesgo de que copie.
//
// Y va con red: aunque el prompt falle, vReproche() del guardrail
// bloquea el mensaje antes de que salga.
//
// @param {Object} cmp  el compromiso incumplido más reciente:
//                      { fechaTxt, montoTxt }  — ya formateados.
// @returns {string} vacío si no hay nada que retomar.
export function construirBloqueAcuerdoIA(cmp) {
  if (!cmp || !cmp.fechaTxt) return '';
  const monto = cmp.montoTxt ? ` ${cmp.montoTxt}` : '';
  return `[ACUERDO PREVIO] Este cliente quedó en pagar${monto} el ${cmp.fechaTxt} y no se registró el pago.
- Retómalo UNA vez, como un hecho que quedó pendiente de confirmar, y pasa de inmediato a preguntar qué fecha le funciona ahora. El propósito es conseguir fecha nueva, no dejar constancia de lo ocurrido.
- Da por hecho que hubo un motivo y que puede explicarlo. No pidas explicaciones como condición para nada.
- PROHIBIDO atribuirle falta: nada de "no cumplió", "faltó a su compromiso", "me quedó mal", "ya van varias veces" ni equivalentes. Tampoco insinuarlo con ironía o con un recordatorio de que "ya habíamos hablado de esto".
- Una sola mención en todo el mensaje. Si vuelve a aparecer más adelante, deja de ser un dato y se vuelve un reclamo.`;
}

// ═══════════════════════════════════════════════════════════════════
// EL RECADO A UNA REFERENCIA — constructor propio, no un parche
// ═══════════════════════════════════════════════════════════════════
//
// POR QUÉ NO SE PARCHEA EL PROMPT DE COBRANZA. Ese prompt está armado
// entero alrededor de persuadir a un deudor: la [LEY] obliga a decir
// "encargado de SU CUENTA con Banco Azteca" en todos los mensajes, [LA
// SITUACIÓN] describe una gestión de cobro, las PALANCAS y los
// BENEFICIOS argumentan sobre el adeudo, el ENCARGO ordena un recorrido
// que termina pidiendo movimiento, y CIERRE_AMARRADO exige compromiso
// para hoy. Ninguna de esas seis cosas vale aquí, y todas son
// obligatorias allá.
//
// Apagarlas una por una habría dejado media docena de órdenes
// obligatorias peleando contra media docena de prohibiciones nuevas —
// la trampa que este proyecto ya conoce: cuando dos reglas obligatorias
// se contradicen, el modelo resuelve el conflicto como puede, y aquí
// "como puede" es contarle a un tercero que alguien debe dinero.
//
// Un recado tiene cuatro frases y ninguna variabilidad que administrar.
// Sale más corto escribirlo entero que desactivar el otro.
//
// UNA SOLA PUERTA. La salida temprana vive dentro de
// construirSystemPromptV2IA, que es por donde pasan la ficha, el número
// libre y el servidor. Así el caso nuevo lo heredan los tres sin que
// nadie tenga que acordarse.
/**
 * EL NOMBRE DE LA REFERENCIA LO TECLEA EL GESTOR, ASÍ QUE SE SANEA.
 *
 * Va a parar dentro de `nombre_de_quien_recibe: "…"` en [DATOS_RECADO],
 * o sea dentro de un prompt, y de ahí al saludo del mensaje. Tres cosas
 * lo romperían y ninguna es rara en la calle:
 *   · una comilla doble cierra el valor y lo de después queda suelto;
 *   · un salto de línea parte el bloque en dos renglones y el segundo
 *     se lee como un campo más;
 *   · unos corchetes fabrican una sección falsa —[LEY], [SALIDA]— que
 *     el modelo puede obedecer por encima de las de verdad.
 *
 * ── Y UNA CUARTA, QUE ES LA QUE DE VERDAD PASA ────────────────────
 * El campo dice "como la vas a saludar", así que el gestor escribe lo
 * que tiene delante: `Mari (la del crédito)`, `Herlinda - hermana,
 * 8331234567`, `Chayo, vecina`. Eso no es un ataque, es un lunes. Y en
 * un recado es la fuga más cara que hay: la palabra "crédito" METIDA EN
 * EL SALUDO a alguien que no debe nada, que es exactamente la queja en
 * REDECO que este camino existe para no provocar.
 *
 * El guardrail la cazaría después, pero cazarla ahí ya cuesta dos
 * vueltas al modelo y no se arregla: el prompt ordena escribir el
 * nombre TAL CUAL, así que la corrección le pide quitar lo que otra
 * regla le manda poner. Es más barato que no entre.
 *
 * EL NOMBRE TERMINA DONDE EMPIEZA LA PUNTUACIÓN O UN NÚMERO. No es
 * adivinar qué es un nombre —eso no se puede, llegan en dos órdenes—:
 * es que un paréntesis, una coma o un teléfono nunca son parte de cómo
 * saludas a alguien. Lo que va después se corta y no llega al mensaje.
 *
 * El tope de 4 palabras y 32 caracteres se queda detrás, para lo que
 * llegue sin puntuación: cubre "María de los Ángeles" y corta un
 * renglón entero pegado.
 */
export function _limpiarNombreRefIA(v){
  return revisarNombreRefIA(v).limpio;
}

/**
 * El nombre de la referencia, saneado, y el motivo si se rechazó.
 *
 * Devuelve las dos cosas porque las necesitan dos sitios distintos: el
 * prompt solo quiere el texto limpio, y la pantalla necesita PODER
 * DECIRLE AL GESTOR por qué el mensaje no va a saludar por el nombre
 * que acaba de teclear. Sin el motivo, esto sería un silencio: teclea
 * "la del crédito", el saludo sale sin nombre y no hay nada que mirar.
 */
export function revisarNombreRefIA(v){
  const limpio = String(v == null ? '' : v)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/["'`\\[\]{}<>]/g, ' ')
    // Hasta la primera puntuación separadora o el primer dígito. El
    // PUNTO se queda fuera de la lista a propósito: "Sra. Herlinda" y
    // "J. Guadalupe" son saludos correctos, y cortar ahí devolvía
    // "Sra". Lo que sí corta es el guion con espacio —`Herlinda -
    // hermana`—, que nunca es parte de un nombre y sí es como se anota
    // el parentesco.
    .split(/[(),;:/|·—–@#*+=]|\s+-+\s*|\d/)[0]
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ').filter(Boolean).slice(0, 4).join(' ')
    .slice(0, 32)
    .trim();
  if(!limpio) return { limpio:'', motivo:'' };
  // ── LA ÚLTIMA PUERTA, Y LA QUE MÁS PESA ──────────────────────────
  // Los cortes de arriba atrapan la forma habitual —paréntesis, coma,
  // teléfono pegado— pero no `la del crédito de Jorge`, que no lleva
  // ni un signo. Aquí se pregunta con la MISMA lista con la que el
  // guardrail juzgará después el mensaje: lo que allá sería una fuga,
  // aquí ni entra.
  //
  // Rechazado = vacío, y vacío hace que el prompt vuelva a su regla de
  // "no sabes su nombre". No se rompe nada: sale el recado de siempre,
  // sin saludo por nombre.
  const delator = nombreRefRevelaAsuntoIA(limpio);
  if(delator) return { limpio:'', motivo:delator };
  return { limpio, motivo:'' };
}

// ═══════════════════════════════════════════════════════════════════
// LA VARIEDAD DEL RECADO (v326)
// ═══════════════════════════════════════════════════════════════════
//
// EL RECADO NUNCA TUVO VARIEDAD. Medido: 20 tiradas seguidas del mismo
// caso daban 1 prompt distinto; el mensaje al deudor daba 20 de 20. Lo
// único que lo movía era `yaEscrito`, un booleano que añade una línea —
// y hasta v325 se encendía leyendo el historial del DEUDOR, no el de la
// referencia. O sea que la variedad que se veía era una lectura de la
// persona equivocada. Al arreglar la clave, la moneda dejó de tirarse y
// salieron todos iguales.
//
// La cabecera de este constructor dice «un recado tiene cuatro frases y
// ninguna variabilidad que administrar», y era verdad para el ORDEN DE
// LAS IDEAS —ése no se toca, es lo que lo hace legal— pero no para cómo
// se dicen. Se le pone lo mismo que ya tiene el mensaje de cobranza,
// que es de donde salió esta app: un ángulo sorteado, ejemplos que
// rotan y la memoria de fórmulas quemadas.
//
// POOL DE MOVIMIENTOS, NO DE FRASES. Ninguna entrada trae texto
// entrecomillado listo para pegar: es la trampa que este proyecto ya
// pagó varias veces y que vigilan `frases-dictadas.mjs` y la sección E
// de `auditar-prompts.mjs`. Cada entrada dice POR DÓNDE entrar, no con
// qué palabras.
export const ANGULOS_RECADO_IA = [
  'Entra por el hecho de que no has logrado comunicarte, y que por eso estás pidiendo ayuda. La disculpa sale de ahí, no de una fórmula de cortesía.',
  'Entra reconociendo que le escribes sin conocerla y que sabes que es una molestia. Nombra la molestia y sigue, sin extenderte en ella.',
  'Entra por el favor concreto y déjalo pequeño desde la primera frase: lo único que pides es que le pase el recado si tiene manera.',
  'Entra presentándote y di enseguida de dónde salió su número, sin rodeos. Que quede claro que no la buscabas a ella.',
  'Entra por el lado de que quizá ni siquiera tenga contacto con la persona, y que si es así no pasa nada.',
  'Entra por el tiempo que llevas intentándolo, dicho sin queja y sin dramatizar: es el motivo de que estés recurriendo a alguien más.',
  'Entra por lo que NO le estás pidiendo: que no necesita hacer ninguna gestión ni darte ninguna explicación, solo pasar un mensaje si puede.',
  'Entra por el sitio de donde salió su número y explica en una frase que así es como quedó anotado, sin dar por hecho qué relación tienen.',
  'Entra directo por el nombre de la persona que buscas, preguntando si tiene forma de hacerle llegar un mensaje. Lo demás cuelga de ahí.',
  'Entra pidiendo permiso para molestarla un momento, y que la frase siguiente ya diga a qué. Nada de rodeo largo antes del asunto.',
];

// ── EL ORDEN DE LAS IDEAS TAMBIÉN SE SORTEA (v327) ─────────────────
//
// Era la causa que quedaba. Con el ángulo y el ejemplo rotando, el
// cuerpo seguía saliendo calcado porque [EL ENCARGO] dictaba SIEMPRE la
// misma secuencia de seis ideas. Un mensaje de cuatro frases con las
// mismas seis ideas en el mismo orden se lee igual aunque cambien las
// palabras — que es exactamente lo que se reportó desde la calle.
//
// LO QUE NO SE MUEVE, Y POR QUÉ. Identificarse va temprano: es lo que
// obliga la [LEY] y lo que hace que quien lee sepa desde el principio
// quién le escribe. La puerta de salida tiene que ESTAR, con todas sus
// palabras; dónde cae dejó de estar fijado, y de ahí sale la mitad de
// la variedad nueva.
//
// Cada entrada nombra las piezas, no las redacta. Las piezas están
// descritas una sola vez, en [LAS PIEZAS], y aquí solo se ordenan.
export const ESQUELETOS_RECADO_IA = [
  'saludo · quién eres · de dónde salió su número, con la disculpa · el favor · el agradecimiento junto con la salida',
  'saludo · la disculpa por escribirle sin conocerla · quién eres · de dónde salió su número · el favor · la salida · el agradecimiento',
  'saludo · quién eres · el favor, dicho pequeño · de dónde salió su número · la salida',
  'saludo · de dónde salió su número · la salida, dicha ya aquí · quién eres · el favor · el agradecimiento',
  'saludo · quién eres · de dónde salió su número · la salida · el favor · el agradecimiento',
  'saludo · el favor, antes que nada · quién eres · de dónde salió su número, con la disculpa · la salida',
];

// La FORMA de la última frase. No las palabras: la forma. Dos cierres
// con distinta redacción y el mismo ritmo se leen como el mismo cierre
// —está medido en el mensaje al deudor y vale igual aquí.
export const CIERRES_RECADO_IA = [
  'Cierra con una pregunta corta y directa sobre si tiene manera de hacerle llegar el recado.',
  'Cierra con una afirmación, sin pregunta: deja dicho el favor y agradece. Que no haya nada que contestar obligatoriamente.',
  'Cierra agradeciendo de antemano y ahí termina. No repitas el favor en la última frase.',
  'Cierra dejando la espera abierta, sin pedir respuesta: queda claro que puede contestar o no hacerlo.',
  'Cierra reconociendo que quizá no sea el momento ni la persona indicada, y que eso está bien.',
];

// El largo exacto de ESTA tirada. Antes era un rango —de tres a cinco—
// y un rango lo resuelve el modelo siempre por el mismo sitio: todas
// salían de cuatro. Sorteado sale corto unas veces y no otras, que es
// lo que se nota al leer dos seguidos.
export const LARGOS_RECADO_IA = [
  'TRES frases. Es el recado más corto posible: varias ideas de las de abajo van a tener que compartir frase, y eso está bien.',
  'TRES frases. Es el recado más corto posible: varias ideas de las de abajo van a tener que compartir frase, y eso está bien.',
  'CUATRO frases.',
  'CUATRO frases.',
  'CINCO frases, ni una más.',
];

// Recados terminados de otros casos. ROTAN: enseñar siempre el mismo es
// la razón principal de que salieran calcados — el modelo copia lo que
// se le enseña, no lo que se le dice.
//
// Cada uno lleva el saludo aparte para poder meterle el nombre cuando
// lo hay. Sin eso habría que escribir cada ejemplo dos veces, y dos
// copias de lo mismo es una que se queda vieja.
//
// v327: OCHO, Y DISTINTOS EN ESTRUCTURA. Los cuatro anteriores decían
// lo mismo con otras palabras — mismo orden, mismo largo, misma frase
// de salida al final. Enseñar cuatro veces el mismo esqueleto es
// enseñar un esqueleto, y el modelo copia lo que se le enseña. Estos
// ocho difieren en el ORDEN y en el LARGO, que es lo que se ve al
// leerlos seguidos.
export const EJEMPLOS_RECADO_IA = [
  'le escribe Ramiro Salas, soy gestor de Controla Mx y atiendo cuentas de Banco Azteca. Una disculpa por escribirle sin conocerla, su número me aparece como referencia de la señora Marisol Aguilar y no he podido comunicarme con ella. Si usted tiene manera de contactarla, ¿me haría el favor de pedirle que se comunique conmigo a este mismo número? Se lo agradecería mucho, y si no tiene forma de localizarla no se preocupe.',
  'soy Ramiro Salas, gestor de Controla Mx, atiendo cuentas de Banco Azteca. Perdone que la moleste sin conocerla. Llevo varios días intentando localizar a la señora Marisol Aguilar y su número viene anotado como referencia suya; si la ve o habla con ella, le agradecería que le dijera que me busque. Si no tiene cómo, no se apure, de todos modos gracias.',
  'mi nombre es Ramiro Salas y soy gestor de Controla Mx, de cuentas de Banco Azteca. Disculpe que le llegue así, sin que usted me conozca. No he podido comunicarme con la señora Marisol Aguilar y su teléfono aparece como referencia de ella. ¿Tendría usted manera de pasarle el recado de que se comunique conmigo? Si no la trata o no tiene cómo avisarle, quede tranquila.',
  'le escribe Ramiro Salas, gestor de Controla Mx, atiendo cuentas de Banco Azteca. Le pido una disculpa por buscarla sin conocerla: su número quedó como referencia de la señora Marisol Aguilar y no la he podido contactar. Le agradecería mucho que, si puede, le comente que me llame a este número. Y si no tiene trato con ella, no hay ningún problema.',
  'una disculpa por escribirle de la nada. Soy Ramiro Salas, de Controla Mx, atiendo cuentas de Banco Azteca, y ando buscando a la señora Marisol Aguilar sin lograrlo; su número quedó anotado como referencia de ella. Puede que ni la trate, y si es así aquí queda. Si sí, le agradezco mucho que le diga que me marque.',
  'quería pedirle un favor pequeño. Soy Ramiro Salas, gestor de Controla Mx, de cuentas de Banco Azteca: si tiene modo de avisarle a la señora Marisol Aguilar que me busque, se lo agradecería, su teléfono aparece como referencia de ella y no la he alcanzado. Usted no tiene que hacer nada más ni explicarme nada.',
  'su número aparece anotado como referencia de la señora Marisol Aguilar. Le escribe Ramiro Salas, de Controla Mx, atiendo cuentas de Banco Azteca, y no he logrado comunicarme con ella. Si usted puede hacerle llegar el mensaje de que me marque, se lo voy a agradecer; y si no puede, quede tranquila, no hay problema.',
  'perdone que le escriba así. Soy Ramiro Salas, de Controla Mx, atiendo cuentas de Banco Azteca. ¿Tendría usted forma de hacerle llegar un mensaje a la señora Marisol Aguilar? Su número quedó como referencia suya y llevo días sin poder hablar con ella. Si no tiene manera, lo entiendo perfectamente y de todos modos le agradezco.',
];

/**
 * Ángulo, esqueleto, cierre, largo y ejemplo, sorteados.
 *
 * LO SORTEADO SE DEVUELVE PARA PODER GASTARLO. La versión anterior
 * sorteaba el ángulo filtrando por `gastados` y luego el constructor
 * dejaba `ultimasPalancas` en vacío — o sea que el llamador guardaba
 * una lista vacía como memoria y el filtro no filtraba nunca. Cinco
 * ángulos con memoria muerta se sienten como uno cada cinco tiradas.
 *
 * Las cinco dimensiones se filtran con la MISMA bolsa de gastados. Son
 * cadenas distintas entre sí, así que no hay forma de que un esqueleto
 * gastado tape un ángulo — y una sola bolsa es una sola cosa que
 * guardar, en vez de cinco claves que se desincronizan.
 */
function _sorteoRecadoIA(gastados){
  const fuera = new Set((gastados || []).filter(Boolean));
  const tomar = (lista) => {
    const libres = lista.filter(x => !fuera.has(x));
    const pool = libres.length ? libres : lista;
    return pool[Math.floor(Math.random() * pool.length)];
  };
  return {
    angulo:    tomar(ANGULOS_RECADO_IA),
    esqueleto: tomar(ESQUELETOS_RECADO_IA),
    cierre:    tomar(CIERRES_RECADO_IA),
    largo:     tomar(LARGOS_RECADO_IA),
    ejemplo:   tomar(EJEMPLOS_RECADO_IA),
  };
}

// ═══════════════════════════════════════════════════════════════════
// LOS DETALLES DEL RECADO (v327)
// ═══════════════════════════════════════════════════════════════════
//
// QUÉ PEDÍA ESTO. El mensaje al deudor tiene «Detalles a saber» y es lo
// que más lo personaliza. El recado no tenía nada equivalente: la nota
// del deudor le llega —desde v324— pero entra MUDA a propósito, porque
// está redactada para otro lector y cada una de sus líneas apunta a la
// persona equivocada. Así que en el recado el gestor no tenía forma de
// decir lo que sabe, y lo que sabe casi siempre es una de dos cosas:
// que ella ya recibió un recado y no contestó, o que el cliente lleva
// días sin responder.
//
// EL TEXTO NO VIAJA. Ésta es la diferencia con el campo del deudor, y
// es deliberada. Allá la nota entra aislada y el modelo la parafrasea;
// aquí NO entra ni una palabra. Se lee en JavaScript, se convierte en
// directivas, y al prompt viajan solo las directivas.
//
// El motivo es el peso del fallo. En un mensaje al deudor, una palabra
// que se cuela de la nota es un mensaje feo. En un recado es contarle
// a alguien que no debe nada que otro debe dinero — una queja en REDECO
// puesta por quien ni siquiera es cliente. El guardrail lo cazaría al
// volver, pero cazarlo ahí cuesta dos vueltas y a veces no se arregla.
// Lo que no entra no puede salir.
//
// Y COMO NO VIAJA, TIENE QUE DECIRSE. Una nota que el gestor escribe y
// que no cambia nada, sin avisar, es la clase de silencio que este
// proyecto ya pagó caro. `senales` sale hacia la línea de diagnóstico:
// si escribió algo y no se reconoció ninguna señal, se ve en pantalla.
//
// TODOS LOS PATRONES VAN SIN ACENTOS, y no es descuido. El texto se
// compara con `_sinAcentos` aplicado antes —esto se teclea de pie, en
// la calle, y la mitad de las veces sin acentos—, así que una alternativa
// escrita `pidió` no puede casar NUNCA. Una rama que ninguna entrada
// puede alcanzar es una comprobación que se perdió, y este proyecto ya
// sabe lo que cuesta: la de la cámara vivió meses así.
//
// El silencio NO está aquí: lo contesta `notaDiceSilencioIA`, que vive
// más abajo en este mismo archivo. Copiar su regex aquí sería la
// segunda forma de preguntar lo mismo, y además `_RX_SILENCIO_CTX` se
// declara después que este objeto — leerlo al construirlo reventaría
// el módulo entero al importarlo.
const _RX_REC = {
  // A QUIÉN apunta el silencio. Sin marca de ella, manda el cliente:
  // el recado existe PORQUE el titular no contesta, así que un «no
  // contesta» a secas es de él en la abrumadora mayoría de los casos.
  // Suponer lo contrario haría que el recado se escribiera como una
  // segunda insistencia a alguien a quien es la primera vez que se le
  // escribe, y presentarse a medias con un desconocido es justo lo que
  // este camino existe para no hacer.
  esElla:    /(\bella\b|la referencia|su referencia|le mande|le escribi|el recado|mi recado|los recados|el mensaje anterior|el anterior)/i,
  // La otra mitad de la ficha: quedó de avisarle.
  prometio:  /(quedo de|dijo que (?:si|le|va)|me dijo que|va a (?:avisar|decirle|pasarle)|prometio|quedamos en)/i,
  // No la trata. Aquí el favor deja de tener sentido y el mensaje
  // cambia de oficio: pasa a cerrar, no a pedir.
  sinTrato:  /(no la trata|no lo trata|no tiene contacto|no la conoce|no lo conoce|no sabe (?:de|nada de)|ya no vive|se cambio|numero equivocado|no es su numero|no es familiar)/i,
  // Pidió que no le escriban. No es un matiz del mensaje: es que no
  // hay mensaje. Ver `freno`.
  noEscribir:/(que no le escriba|no le vuelva a escribir|que no la moleste|no la vuelva a molestar|pidio que no|se molesto|me mando a volar|dijo que ya no|no quiere que le)/i,
  // El teléfono del titular no sirve. Es un motivo real y decible del
  // porqué del favor, y no dice a qué lo buscas.
  telMuerto: /(apagado|fuera de servicio|no existe|buzon|dado de baja|no entra la llamada)/i,
};

/**
 * Lee la nota del recado y devuelve QUÉ cambia, no el texto.
 *
 * @returns {{senales:string[], modo:'favor'|'cierre', freno:string, bloque:string}}
 *   `freno` distinto de vacío = este recado no se manda. Lo lee la
 *   pantalla antes de generar; aquí no se decide nada más.
 */
export function leerNotaRecadoIA(texto){
  const t = _sinAcentos(String(texto == null ? '' : texto).trim().toLowerCase());
  const vacio = { senales:[], modo:'favor', freno:'', bloque:'' };
  if(!t) return vacio;

  if(_RX_REC.noEscribir.test(t)){
    return { senales:['pidio-no-escribir'], modo:'favor',
             freno:'Esa nota dice que esta persona pidió que no se le escriba. No se genera el recado: escribirle otra vez es molestia a alguien que no debe nada.',
             bloque:'' };
  }

  const senales = [];
  if(_RX_REC.sinTrato.test(t))  senales.push('no-la-trata');
  if(_RX_REC.prometio.test(t))  senales.push('quedo-de-avisarle');
  if(_RX_REC.telMuerto.test(t)) senales.push('telefono-muerto');
  if(notaDiceSilencioIA(t))     senales.push(_RX_REC.esElla.test(t) ? 'ella-no-contesto' : 'cliente-no-contesta');

  if(!senales.length) return vacio;

  // ── EL MODO ────────────────────────────────────────────────────────
  // Si ya dijo que no la trata, el favor NO se le vuelve a pedir. Y no
  // se le pide añadiendo una prohibición encima del ENCARGO que lo
  // ordena: se le quita la pieza al ENCARGO. Dos órdenes obligatorias
  // peleándose es la trampa que este constructor existe para evitar, y
  // aquí «resolverlo como pueda» es insistirle a quien ya dijo que no
  // puede ayudar.
  const modo = senales.includes('no-la-trata') ? 'cierre' : 'favor';

  const lineas = [];
  if(senales.includes('ella-no-contesto')) lineas.push(
    '- YA LE ESCRIBISTE A ELLA Y NO CONTESTÓ. Preséntate en menos palabras que la vez pasada y con otra forma. PROHIBIDO contar los mensajes, decir que no ha contestado, decir que estás insistiendo o dar a entender que esperabas respuesta: no te debe ninguna. Que la salida se note más que el favor.');
  if(senales.includes('cliente-no-contesta')) lineas.push(
    '- LLEVAS DÍAS SIN PODER COMUNICARTE CON LA PERSONA QUE BUSCAS. Puedes decirlo, y es el motivo natural de que estés pidiendo este favor. Dilo sin queja, sin dramatizarlo y sin decir para qué la buscas.');
  if(senales.includes('quedo-de-avisarle')) lineas.push(
    '- ELLA YA QUEDÓ EN AVISARLE. Agradece eso PRIMERO y no vuelvas a plantear el favor como si fuera nuevo. Pregunta con ligereza si tuvo oportunidad, y deja claro que si no la tuvo no pasa nada. PROHIBIDO recordárselo como un compromiso ni ponerle plazo.');
  if(senales.includes('telefono-muerto')) lineas.push(
    '- EL NÚMERO QUE TIENES DE ESA PERSONA YA NO FUNCIONA. Puedes decirlo tal cual, en una frase, como el porqué de que la estés buscando por otro lado. No le pidas a quien recibe ningún dato de contacto: eso es hacerle una gestión, y aquí solo se pide pasar un recado.');
  if(modo === 'cierre') lineas.push(
    '- ELLA YA TE DIJO QUE NO TIENE TRATO CON ESA PERSONA. Este mensaje NO pide ningún favor: agradece que te lo haya dicho, discúlpate una vez por la molestia y ciérralo. No preguntes por otro contacto, no le pidas que avise si se entera y no dejes ninguna puerta abierta para volver a escribirle.');

  return { senales, modo, freno:'',
    bloque:'[LO QUE YA PASÓ CON ESTE RECADO] Lo sabe el gestor porque estuvo ahí. Cambia cómo se escribe éste:\n' + lineas.join('\n') };
}

export function construirPromptRecadoRefIA(ctx){
  const { nombreGestor = '', bloqueContexto = '', bloqueMisMensajes = '',
          firmaTelLinea = '' } = ctx || {};
  // Los tres llamadores ya mandan la línea de teléfonos en `firmaTelLinea`
  // —es la misma cadena que iría al pie de un documento— así que no hace
  // falta abrir una ranura nueva en la firma y arriesgarse a que uno de
  // los tres se quede sin llenarla. Aquí no es firma: es a dónde llamar.
  const telContacto = String((ctx && ctx.telContacto) || firmaTelLinea || '').trim();
  const quien = nombreGestor ? `"${nombreGestor}", ` : '';
  // ── AHORA A VECES SÍ SE SABE A QUIÉN SE LE ESCRIBE (v325) ─────────
  // La ficha captura nombre y teléfono de la referencia, así que el
  // "no sabes su nombre" dejó de ser cierto SIEMPRE — pero sigue
  // siéndolo cuando el campo viene vacío. La regla se elige aquí, en el
  // único sitio que sabe si el dato llegó, y no en el llamador: si
  // cada llamador decidiera, el número libre —que no captura nombre—
  // acabaría con la regla del que sí lo captura.
  //
  // El nombre NO se escribe dentro de la instrucción: viaja por
  // [DATOS_RECADO], igual que `persona_que_buscas`. Meter el dato entre
  // comillas dentro de una orden es la trampa que este proyecto ya pagó
  // varias veces — lo entrecomillado se copia tal cual al mensaje.
  //
  // ATENCIÓN AL PAR. Quien llame a esto con `nombreRef` TIENE que
  // llamar a construirBloqueDatosRecadoIA con el MISMO valor. Si solo
  // llega aquí, el prompt ordena saludar por un nombre que no está en
  // ningún dato — y un modelo con la orden de escribir algo que no
  // recibió se lo inventa. Los dos usan el mismo saneador justo para
  // que, cuando lleguen iguales, no puedan diferir.
  const nombreRef = _limpiarNombreRefIA(ctx && ctx.nombreRef);
  const reglaNombre = nombreRef
    ? '- El nombre de quien RECIBE este mensaje viene en [DATOS_RECADO]. Salúdala por él UNA sola vez y tal como está escrito ahí: no lo cambies, no lo acortes y no le agregues nada. Si ahí viene un trato, úsalo delante; si no viene ninguno, salúdala solo por el nombre — NO deduzcas si es señor o señora.'
    : '- No sabes el nombre de quien recibe este mensaje. NO lo saludes por su nombre y NO te lo inventes: abre por el momento del día.';
  const reglaSaludo = nombreRef
    ? '- El saludo por el momento del día, con el nombre de quien recibe.'
    : '- El saludo por el momento del día.';
  // El ejemplo también cambia. Enseñar una apertura sin nombre mientras
  // se ordena saludar por el nombre son dos órdenes peleándose, y este
  // proyecto ya sabe cómo termina eso: el modelo copia lo que se le
  // ENSEÑA, no lo que se le dice.
  //
  // EL NOMBRE DEL EJEMPLO ES FALSO Y SE QUEDA FALSO. Se probó ponerle
  // el real —el ejemplo saludaría exactamente como debe salir el
  // mensaje— y es la trampa vieja de esta casa con otra ropa: cuanto
  // más se parece el ejemplo al mensaje final, más se copia entero, y
  // lo que se copiaría con él son el gestor y la persona buscada del
  // ejemplo, que son de otro caso.
  //
  // Y abre SIN trato aunque los datos a veces traigan uno. Es el lado
  // barato de equivocarse: la regla de arriba dice que si viene trato
  // se use, y un ejemplo sin él no contradice esa orden. Al revés —un
  // ejemplo con "señora" cuando no hay trato en los datos— sí la
  // contradice, porque ahí la regla prohíbe deducirlo.
  // ── EL EJEMPLO YA NO ES UNO SOLO ──────────────────────────────────
  // Era la causa principal de que salieran calcados: un único recado
  // terminado delante en cada generación, con un prompt sin nada más
  // que lo moviera, y encima con un modelo que ignora `temperature`.
  // Cuatro ejemplos rotando cambian la primera línea de verdad, que es
  // lo que se nota al leerlos seguidos.
  //
  // El nombre del ejemplo sigue siendo FALSO. Poner el real haría que
  // el ejemplo se parezca al mensaje que debe salir, y cuanto más se
  // parece, más se copia entero — incluidos el gestor y la persona
  // buscada del ejemplo, que son de otro caso.
  const _sorteo = _sorteoRecadoIA(ctx && ctx.palancasGastadas);
  // LO SORTEADO SE PUBLICA PARA QUE SE GASTE. Sin esta línea el
  // llamador guarda una lista vacía y el filtro de _sorteoRecadoIA no
  // filtra nunca: cinco pools grandes con memoria muerta se sienten
  // como uno. Es exactamente el fallo que traía v326.
  construirPromptRecadoRefIA.ultimasPalancas =
    [_sorteo.angulo, _sorteo.esqueleto, _sorteo.cierre, _sorteo.largo, _sorteo.ejemplo];
  const ejemploRecado = 'Buenas tardes, ' + (nombreRef ? 'Herlinda, ' : '') + _sorteo.ejemplo;
  // Los detalles que tecleó el gestor, ya convertidos en directivas. El
  // texto no llega hasta aquí: ver leerNotaRecadoIA.
  const _nota = leerNotaRecadoIA(ctx && ctx.notaRecado);
  const bloqueNota = _nota.bloque;
  const esCierre = _nota.modo === 'cierre';
  // Las fórmulas quemadas de recados RECIENTES a otras referencias. El
  // constructor las ignoraba: llegaban en el ctx y se tiraban en la
  // puerta temprana. Es la memoria que evita que dos recados seguidos,
  // a personas distintas, abran igual.
  const bloqueQuemadas = String((ctx && ctx.bloqueVariedad) || '').trim();
  // Segundo contacto: la referencia ya recibió un recado tuyo. Repetir
  // la presentación completa convierte el recado en insistencia, que es
  // justo lo que no se puede hacer con quien no debe nada.
  //
  // v327: SE APAGA CUANDO LA NOTA YA LO DICE. La señal `ella-no-contesto`
  // trae su propia directiva, más específica y más larga. Dejar las dos
  // pone dos órdenes sobre lo mismo con distinta redacción, y el modelo
  // cumple las dos: se presenta corto DOS veces y el mensaje sale roto.
  const yaEscrito = !!String(bloqueMisMensajes || '').trim()
                    && !_nota.senales.includes('ella-no-contesto');

  // ── EL CONTEXTO DE CAMPO LLEGA AQUÍ ESCRITO PARA OTRO LECTOR (v324) ──
  //
  // `bloqueContexto` viene redactado para un mensaje AL DEUDOR, y en un
  // recado cada una de sus líneas apunta a la persona equivocada:
  // «el cliente tiene que ver que conoces su caso» —quien lee es la
  // referencia—, «bájale el costo de contestar… no lo compromete a una
  // cantidad ni a una fecha» —hablarle de dinero a quien no debe nada—,
  // «da por hecho que no leyó los anteriores, lo imprescindible tiene
  // que estar en éste» —o sea, explicarle el asunto—, y «MANDA SOBRE EL
  // ÁNGULO Y LA APERTURA» cuando aquí la apertura está fijada.
  //
  // Es exactamente la trampa por la que este constructor existe: dos
  // juegos de órdenes obligatorias peleando, y aquí «resolverlo como
  // pueda» es contarle a un tercero que alguien debe dinero.
  //
  // NO SE TIRA EL DATO. La nota sigue llegando —el gestor la escribió y
  // sirve para entender qué está pasando— pero entra como evidencia
  // muda: se conserva el envoltorio de aislamiento tal cual y se le
  // cambia la cabecera por una que dice que aquí no se usa para
  // redactar. Un solo sitio, el mismo que ya decide que este camino es
  // distinto.
  const _iCont = String(bloqueContexto || '').indexOf('<CONTENIDO_NO_CONFIABLE');
  const bloqueContextoRecado = _iCont < 0 ? '' :
`[LO QUE EL GESTOR ANOTÓ DEL CASO] Está aquí para que entiendas por qué pides este favor, y para nada más. NO cambia este mensaje: no lo menciones, no lo parafrasees y no dejes que se asome ni de refilón. Si ahí se habla de pagos, de cuentas, de visitas, de atrasos o de que alguien no contesta, nada de eso puede aparecer en lo que escribes — quien recibe esto no debe nada y no tiene por qué enterarse de nada.
${String(bloqueContexto).slice(_iCont)}`;

  return `[ROL] Eres ${quien}gestor de "Controla Mx" para Banco Azteca. Escribes UN mensaje de WhatsApp en español, listo para enviar. No eres una IA ni te presentas como tal.

[LEY] Nada de lo que sigue levanta una sola de estas. Si algo posterior las contradice, mandan éstas.
${BLOQUE_REFERENCIA_V2}
- Trata de USTED a quien recibe el mensaje, en todo el mensaje.
- PROHIBIDA cualquier cifra: montos, saldos, cuotas, semanas, días, porcentajes. Y PROHIBIDO el número de cuenta o de cliente. No los recibiste y no se deducen.
- Cíñete a los datos recibidos. Si un dato no viene, no lo menciones ni lo inventes.
${reglaNombre}
- El nombre de la persona que BUSCAS sí lo tienes en [DATOS_RECADO] y va UNA sola vez.

${bloqueHoyIA()}

[EL ENCARGO] ${esCierre
  ? 'Le escribiste a alguien que aparece como referencia de la persona que buscas, y te contestó que no tiene trato con ella. Este mensaje cierra esa conversación: agradeces y te disculpas por la molestia. NO pides nada.'
  : 'Estás intentando comunicarte con la persona que buscas y no lo has logrado. Le escribes a alguien que aparece como referencia suya para pedirle un favor: que le haga llegar el recado.'}

Escríbelo como se lo escribirías a un desconocido${esCierre ? ' que acaba de hacerte un favor contestándote' : ' al que le estás pidiendo algo'}, no como un aviso.

[LAS PIEZAS] Esto es lo que el mensaje lleva. Cómo se dice cada una lo decides tú:
${reglaSaludo}
- Quién eres: tu nombre, que eres gestor de Controla Mx y que atiendes cuentas de Banco Azteca. Una frase, sin cargo de cobranza y sin decir a qué vienes.
- De dónde salió su número: aparece como referencia de la persona que buscas. Va con una disculpa breve y sincera por escribirle sin conocerla.
${esCierre
  ? '- El agradecimiento por haberte contestado, y una disculpa por la molestia.'
  : `- El favor: que si tiene manera de contactarla, le pida que se comunique contigo.${telContacto ? `\n- El número al que puede comunicarse: ${telContacto}. Escríbelo tal cual.` : ''}
- El agradecimiento.`}
- LA SALIDA: que si no puede o no tiene contacto con esa persona, no pasa nada. ${esCierre ? 'Aquí es la despedida: queda claro que no vas a volver a escribirle por esto.' : 'Sin esa idea el favor se lee como una obligación, y esta persona no tiene ninguna.'}

[EL ORDEN DE ESTA VEZ] ${_sorteo.esqueleto}
Es el orden real del mensaje y se respeta. No lo anuncies ni lo enumeres: se escribe corrido, como habla una persona.

[CADENCIA]
- UN SOLO PÁRRAFO corrido, sin líneas en blanco, sin viñetas, sin negritas y sin encabezados.
- LARGO DE ESTA VEZ: ${_sorteo.largo}
- ${_sorteo.cierre}
- Nada de firma al pie, ni "Controla Mx | Gestor asignado", ni despedida de carta. Esto le llega desde tu número.
- Sin urgencia, sin plazos, sin "a la brevedad", sin "es importante" y sin "necesito con carácter urgente". Es un favor, y quien lo pide no apura.
- Nada de "el motivo de mi mensaje", "por medio del presente", "quedo a la espera" ni "espero que se encuentre bien".${yaEscrito ? '\n- YA LE ESCRIBISTE ANTES a esta persona. Preséntate en menos palabras que la vez pasada, no repitas la misma frase de disculpa, y no le hagas notar que ya le habías escrito: eso convierte el favor en insistencia.' : ''}

[ASÍ SUENA] Un recado terminado de otro caso. Fíjate en el registro y en el largo, no copies su redacción:
${ejemploRecado}

[POR DÓNDE ENTRAS ESTA VEZ] ${_sorteo.angulo}
Manda sobre la apertura del ejemplo de arriba: EL ORDEN DE ESTA VEZ se respeta entero, pero el mensaje no puede empezar como empieza el ejemplo.
${bloqueQuemadas ? '\n'+bloqueQuemadas+'\n' : ''}${bloqueNota ? '\n'+bloqueNota+'\n' : ''}
[ASÍ NO] Cuatro formas de arruinarlo, descritas y no citadas — no las escribas ni siquiera para negarlas:
- Explicar por qué la buscas, aunque sea de refilón o con una palabra vaga.
- Dar a entender que hay algo que resolver, algo que avanza, o algo que conviene atender pronto.
- Pedirle a esta persona que haga algo más que pasar el recado.
- Meter prisa o dejar caer que si no responde, pasa algo.
${bloqueContextoRecado ? '\n'+bloqueContextoRecado+'\n' : ''}
[SALIDA] Solo el texto final que leerá la persona. Sin introducciones, sin notas, sin markdown, sin comillas envolviendo el texto.`;
}

// El userPrompt del recado. NO se reusa construirBloqueDatosIA: ése
// manda numero_cliente, cuota_semanal, monto_en_atraso y dia_pago, y un
// dato que viaja es un dato que el modelo puede escribir. Aquí no hay
// nada que prohibirle porque no lo recibe.
export function construirBloqueDatosRecadoIA(c, telContacto, nombreGestor, nombreRef){
  const l = [];
  const _nom = String((c && c.nombre) || '').trim();
  if(_nom){
    const _pila = nombrePilaIA(_nom);
    const _trato = (_pila.seguro && _pila.pila) ? tratoIA(_pila.pila) : '';
    // El nombre completo, no el de pila: a un tercero se le nombra a la
    // persona como la conoce, y de pila puede no identificarla.
    l.push(`persona_que_buscas: "${_nom}"`);
    if(_trato) l.push(`trato_para_nombrarla: "${_trato}"`);
  }
  // ── QUIÉN RECIBE, CUANDO SE SABE (v325) ──────────────────────────
  // Cuarto parámetro y opcional: el número libre no captura este dato y
  // tiene que seguir armando el bloque exactamente como antes. Ausente
  // = el prompt mantiene su regla vieja ("no sabes su nombre"), que
  // sigue siendo verdad ahí.
  //
  // Va DESPUÉS de persona_que_buscas y con nombres que no se parecen,
  // porque los dos son nombres de persona y confundirlos es saludar a
  // la referencia con el nombre del deudor — o sea, decirle a un
  // tercero de quién es la cuenta sin nombrarla siquiera.
  const _ref = _limpiarNombreRefIA(nombreRef);
  if(_ref){
    // ── SE MANDA TAL CUAL LO TECLEÓ EL GESTOR ──────────────────────
    // Aquí NO se parte en pila y apellidos, al revés que arriba. El
    // campo se llama "Nombre de la referencia" y su pista dice "como la
    // vas a saludar": el gestor ya decidió. Y partirlo es justo lo que
    // no se puede hacer con seguridad — los nombres llegan en los dos
    // órdenes, así que "Herlinda Sánchez" y "Sánchez Herlinda" darían
    // saludos opuestos con la misma regla. Cuando la máquina no puede
    // acertar y la persona sí, decide la persona.
    //
    // El trato SÍ se deduce, porque tratoIA falla en silencio: con un
    // nombre que no reconoce o que puede ser de los dos géneros
    // devuelve vacío, y entonces no se saluda con señor ni señora en
    // vez de adivinarlo.
    const _tratoRef = tratoIA(_ref);
    l.push(`nombre_de_quien_recibe: "${_ref}"`);
    if(_tratoRef) l.push(`trato_para_saludarla: "${_tratoRef}"`);
  }
  if(telContacto) l.push(`telefonos_contacto: "${telContacto}"`);
  if(nombreGestor) l.push(`nombre_gestor: "${nombreGestor}"`);
  return `[DATOS_RECADO]\n${l.join('\n')}`;
}

export function construirSystemPromptV2IA(ctx){
  // ── SALIDA TEMPRANA · EL DESTINATARIO NO ES EL DEUDOR ─────────────
  // Va lo PRIMERO, antes de desestructurar: nada de lo de abajo aplica
  // y calcular palancas, esqueletos y ejemplos para tirarlos sería
  // dejar el camino abierto a que uno se cuele.
  if(ctx && ctx.relacion === 'referencia'){
    // ── AQUÍ SE VACIABA LA MEMORIA DEL RECADO (corregido en v327) ────
    // Decía «sin palancas gastadas: no se sortearon», y era verdad
    // cuando el recado no sorteaba nada. Desde v326 sí sortea, y esta
    // línea dejaba la lista en vacío DESPUÉS de haberlo hecho: el
    // llamador guardaba vacío, `palancasGastadas` llegaba vacío a la
    // vuelta siguiente, y el filtro que evita repetir no filtraba
    // jamás. Los pools estaban puestos y la memoria muerta — que es
    // por lo que dos recados seguidos salían iguales.
    const p = construirPromptRecadoRefIA(ctx);
    construirSystemPromptV2IA.ultimasPalancas =
      construirPromptRecadoRefIA.ultimasPalancas || [];
    return p;
  }
  const { etapaObj, tonoObj, solucionObj, extensionInstr, horaLimiteLinea,
          nombreGestor, firmaTelLinea, incluirMonto, perfilPago,
          bloqueConsecuencias, bloqueAvance, bloqueNoRepetir, bloqueVariedad = '',
          bloqueMisMensajes = '',
          bloqueContexto, bloqueAcuerdo = '', oferta = '', cierreInstr, esLargo = false,
          relacion = 'deudor', sinCuenta = false, palancasGastadas = [],
          montoPropuesto = 0 } = ctx;
  // Hay oferta cuando el gestor la CAPTURÓ, no cuando el interruptor de
  // cifras está encendido. Ver la nota en construirBloqueOfertaIA.
  // v406: «Saber qué pasó» no comunica la oferta del PAX (ver su bloque).
  const esDialogo = !!(etapaObj && etapaObj.v === 'dialogo' && DIALOGO_ACTIVO);
  const hayOferta = !esDialogo && !!String(oferta || '').trim();

  // ── LA CIFRA SE APAGA AQUÍ, NO EN EL LLAMADOR ─────────────────────
  // Las dos pantallas y el servidor arman este prompt por caminos
  // distintos; apagarla en cada llamador sería tres sitios que se
  // desincronizan. La voz de documento es la única puerta: ver
  // CIFRA_EN_CHAT. `incluirMonto` sigue viajando intacto en la firma
  // para que devolver la cifra sea cambiar una constante, no recablear.
  const _esDoc = (etapaObj && (etapaObj.voz === 'documento' || etapaObj.v === 'notificacion'));
  const incluirMontoEf = !!incluirMonto && (_esDoc || CIFRA_EN_CHAT);

  // ── EL PAGO SUGERIDO CAMBIA QUÉ ES LA CIFRA ───────────────────────
  // Cuelga de incluirMontoEf y no de que el número exista: si las
  // cifras están apagadas, no entra ninguna, y esta no es la excepción.
  //
  // Su efecto sobre las instrucciones es más grande de lo que parece.
  // La [LEY] de montos ordena literalmente «NUNCA le pongas cifra a lo
  // que él va a dar»; el pago sugerido ES una cifra a lo que él va a
  // dar. Sin tocar esa línea, el modelo recibe la cantidad y una orden
  // de no usarla, que es exactamente la clase de contradicción que este
  // archivo lleva versiones cerrando.
  const hayPropuesta = incluirMontoEf && !_esDoc
    && propuestaPermitidaIA(etapaObj && etapaObj.v)
    && Math.round(Number(montoPropuesto) || 0) > 0;

  // ── ¿ES EL PRIMER MENSAJE QUE ESTA PERSONA RECIBE? ────────────────
  // bloqueMisMensajes trae los últimos cuatro mensajes enviados a este
  // cliente. Vacío = nunca se le ha escrito, o la memoria no llegó.
  //
  // SE FALLA HACIA EL LADO CARO A PROPÓSITO. Si la memoria no llega
  // —pasa hoy en el número libre, cuyas claves de espacio no casan con
  // las de la ficha— sale identificación completa: un mensaje de más
  // formal es un vistazo; presentarse a medias con alguien que no sabe
  // quién le escribe es una queja en REDECO.
  const primerContacto = !String(bloqueMisMensajes || '').trim();

  // ── SE CALCULA AQUÍ ARRIBA PORQUE AHORA LO LEEN CUATRO SITIOS ─────
  // Vivía junto a la [LEY], que es donde se usó primero. Desde v328 lo
  // leen también el pool de ejemplos, la voz y la cadencia, y los tres
  // se resuelven ANTES que la [LEY]: dejarlo abajo era una referencia
  // usada antes de existir, que en un `const` no es un aviso sino un
  // error en tiempo de ejecución con el mensaje ya a medio armar.
  //
  // La nota gana sobre la memoria del teléfono a propósito: `primerContacto`
  // sale de bloqueMisMensajes, que está vacía en más casos de los que
  // parece —cliente recién importado, mensajes mandados desde otro
  // sitio, claves que no casan—, y lo que el gestor apuntó es lo que
  // pasó de verdad.
  const notaDiceSilencio = notaDiceSilencioIA(bloqueContexto);
  // ── LA ANCHA, QUE ES LA QUE APAGA EL ENVOLTORIO (v329) ────────────
  // La v328 colgó de `notaDiceSilencio` las cinco órdenes de primer
  // contacto, y era el corte equivocado. «Pidió que pasara hoy y no me
  // ha confirmado» prueba que hubo trato —leyó, habló contigo— pero no
  // es silencio, así que el mensaje volvía a salir como una
  // presentación. Lo que decide el envoltorio es si hubo trato antes;
  // lo que el silencio decide es el trato ADICIONAL de quien no
  // contesta. Son dos preguntas y ahora son dos banderas.
  // ── LA RAMA QUE NUNCA SE ENCENDÍA (v349) ──────────────────────────
  // `hayTratoPrevio` salía SOLO de la nota que el gestor escribe a mano.
  // Angel le escribe a la misma gente todos los días y casi nunca anota
  // nada, así que la rama de trato previo —pool propio de aperturas, sin
  // disculpa por interrumpir, cierre que termina en la petición— llevaba
  // meses muerta: TODOS los mensajes salían con el envoltorio de quien
  // se presenta por primera vez.
  //
  // Se ve en tres mensajes seguidos del 8-sep a la misma clienta: los
  // tres abrieron disculpándose por interrumpirle el día y los tres
  // cerraron con «quedo a sus órdenes». No era el pool agotado —siete
  // aperturas dan para más—: era la mitad del motor apagada.
  //
  // `primerContacto` (arriba, de bloqueMisMensajes) ya sabe la verdad:
  // es la memoria de los últimos cuatro mensajes REALES a este cliente.
  // Se declara 23 líneas más arriba y no alimentaba la voz.
  //
  // NO SE ENCIENDE AL 100% A PROPÓSITO. La disculpa y el ponerse a sus
  // órdenes son registro que Angel quiere conservar; lo que sobra es que
  // salgan SIEMPRE. Sorteado, unos días entra por una apertura y otros
  // por la otra, y las bolsas visibles pasan de 7 a 12.
  //
  // La nota sigue mandando por encima del sorteo: si el gestor escribió
  // que ya habló con el cliente, eso es un hecho, no una probabilidad.
  //
  // Y falla hacia el lado caro igual que antes: si la memoria no llega
  // —cliente recién importado, claves que no casan—, `primerContacto` es
  // true, el sorteo ni se consulta y sale la identificación completa.
  // ── LA RAMA QUE SEGUÍA SIN ENCENDERSE (v352) ──────────────────────
  // La v349 colgó el sorteo de `!primerContacto`, o sea de que la
  // memoria del teléfono tuviera mensajes anteriores a este cliente.
  // Esa memoria SOLO se escribe al tocar «Enviar» (`agregarTurnoHistorialIA`
  // se llama desde `enviarMensajeIA` y de ningún otro sitio), y el
  // gestor genera tres o cuatro mensajes seguidos para elegir uno.
  // Dentro de esa tanda la memoria no puede llenarse: los tres o cuatro
  // que compara salen con la memoria en el mismo estado.
  //
  // Medido sobre 400 corridas del constructor con memoria vacía:
  // disculpa por escribirle 400/400, ponerse a sus órdenes 400/400,
  // apertura de trato previo 0/400. Con memoria llena: 52% / 52% / 49%.
  // O sea que la v349 funciona y nunca llegó a correr.
  //
  // EL SORTEO SE DESENGANCHA DE LA MEMORIA, Y EL NÚMERO DE CUENTA NO.
  // Son dos hechos distintos: el envoltorio —disculparse por
  // interrumpir, cerrar poniéndose a sus órdenes— es REGISTRO, y un
  // gestor de campo no se disculpa en los cuarenta mensajes del día.
  // El número de cliente es IDENTIFICACIÓN del crédito, y quitárselo a
  // quien puede no saber de qué cuenta le hablan es de las cosas que
  // este archivo no hace: sigue colgado de `primerContacto`, intacto.
  //
  // Lo que la ley pide —quién escribe, de qué empresa, por cuenta de
  // qué banco— va en TODOS los mensajes por las dos ramas y no lo toca
  // este cambio. La disculpa es cortesía, no requisito.
  const hayTratoPrevio = notaDiceTratoPrevioIA(bloqueContexto)
                      || (Math.random() < PROB_VOZ_PREVIO_IA);

  // ── POR QUÉ ESTE PROMPT TIENE RANGOS ──────────────────────────────
  // El anterior no estaba mal escrito: estaba PLANO. Unas treinta
  // directivas del mismo peso — TONO pesaba lo mismo que ÁNGULO, que
  // APERTURA, que ESTRUCTURA. Un modelo que recibe treinta órdenes
  // iguales las cumple LISTÁNDOLAS, una cláusula por directiva, y eso
  // es exactamente la voz de formulario que se quería quitar.
  //
  //   [LEY]      lo que no se negocia. Legal e identidad. Es la ÚNICA
  //              sección escrita como prohibiciones: cuando todo el
  //              prompt prohíbe, nada prohíbe.
  //   [ENCARGO]  UNA instrucción, en prosa, para ESTE mensaje. Absorbe
  //              lo que eran QUIÉN ES, ÁNGULO, TONO, APERTURA,
  //              ESTRUCTURA y CIERRE. Un modelo que recibe prosa
  //              escribe prosa.
  //   [MATERIA]  material del que echar mano, declarado como material y
  //              no como lista que cumplir.
  const nivel     = nivelExtensionIA(extensionInstr, esLargo);
  const esLargoEf = nivel === 'largo';
  const esCorto   = nivel === 'corto';
  const esDocumento = etapaObj.voz === 'documento' || etapaObj.v === 'notificacion';
  // ── SE DECLARA AQUÍ ARRIBA, NO JUNTO A LOS EJEMPLOS (v330) ────────
  // Vivía a la altura del sorteo de ejemplos, que es donde se usó
  // primero. Desde v330 también mandan sobre ella el esqueleto y la
  // apertura, y los dos se eligen ANTES: dejarla abajo obligaba a una
  // segunda variable con el mismo cálculo y otro nombre, que es como
  // empiezan las dos banderas que se desincronizan.
  //
  // LA NOTIFICACIÓN QUEDA FUERA a propósito: un documento no saluda ni
  // se presenta, así que no tiene apertura que reordenarle, y su forma
  // es obligatoria por otro lado.
  const esPrevio = hayTratoPrevio && !esDocumento && !esDialogo;
  // v322: en chat manda instrChat; en documento, instr. Se resuelve aquí
  // una vez y todo lo de abajo —la cadencia, el selector de ejemplo y la
  // línea de LONGITUD— lee la misma variable.
  const _extCat = EXTENSIONES_IA.find(e => e.instr === extensionInstr);
  const extensionInstrEf = (!esDocumento && _extCat && _extCat.instrChat)
    ? _extCat.instrChat : extensionInstr;
  // El bloque de oferta se arma AQUÍ y no en quien llama: su redacción
  // depende de la extensión, del registro y de si la situación permite
  // afirmar el adeudo. Armado fuera, chocaba con los chips.
  const bloqueOferta = construirBloqueOfertaIA(esDialogo ? '' : oferta,
    { corto: esCorto, documento: esDocumento, noAfirma: !!etapaObj.noAfirma });

  const poolEsq = esDialogo ? (esLargoEf ? ESQUELETOS_DIALOGO_LARGOS_IA
                               : esCorto   ? ESQUELETOS_DIALOGO_CORTOS_IA
                               :             ESQUELETOS_DIALOGO_IA)
                : esDocumento ? (esLargoEf ? ESQUELETOS_DOC_LARGOS_V2_IA
                               : esCorto   ? ESQUELETOS_DOC_CORTOS_V2_IA
                               :             ESQUELETOS_DOC_V2_IA)
                // v330: el recorrido manda sobre el orden de las ideas,
                // así que aquí es donde de verdad se decide si la
                // primera frase es una presentación. Va antes de las
                // bandas porque la forma no cambia con la extensión.
                : esPrevio && esLargoEf ? ESQUELETOS_PREVIO_LARGOS_V2_IA
                : esPrevio && esCorto   ? ESQUELETOS_PREVIO_CORTOS_V2_IA
                : esPrevio              ? ESQUELETOS_PREVIO_V2_IA
                : esLargoEf   ? ESQUELETOS_LARGOS_V2_IA
                : esCorto     ? ESQUELETOS_CORTOS_V2_IA
                :               ESQUELETOS_V2_IA;
  const _esqBase = poolEsq[Math.floor(Math.random()*poolEsq.length)];
  // ── LA OFERTA LLEGABA Y EL RECORRIDO NO LE HACÍA SITIO ──────────────
  // El bloque [OFERTA AUTORIZADA POR PAX] dice "esto es el eje del
  // mensaje" y el recorrido del ENCARGO dicta el orden de las partes.
  // Medido: de los pools de DOCUMENTO y de CORTO, 0 de 3 traen una parte
  // de salida/oferta — o sea que en notificación formal y en mensaje
  // corto la oferta no tenía dónde caer y competía con las partes que sí
  // estaban nombradas.
  //
  // Los pools no se tocan: están protegidos y auditar-prompts ya mide su
  // cobertura. Se le INSERTA la parte al esqueleto elegido, y solo
  // cuando hace falta. Va de penúltima, antes del cierre, que es donde
  // una salida se ofrece.
  // Y hay partes que CONTRADICEN una oferta con cifra: "que la cantidad la
  // determina él", "no se requiere cubrir la totalidad". Están bien cuando
  // no hay autorización —es la postura de siempre, el cliente pone lo que
  // puede— y son una segunda oferta cuando sí la hay. Medido: salían en el
  // 26% de las combinaciones con oferta capturada.
  // Y vale igual con pago sugerido: si el recorrido manda una parte que
  // dice «la cantidad la determina él», el mensaje contradice a la cifra
  // que se le acaba de pedir. No se le INSERTA parte nueva, al revés que
  // con la oferta: la propuesta va dentro de la petición de cierre, que
  // todos los esqueletos ya traen.
  const _esqLimpio = (hayOferta || hayPropuesta)
    ? (() => {
        const partes = String(_esqBase).split('→').map(x => x.trim()).filter(Boolean)
          .filter(x => !RX_CEDE_CANTIDAD_IA.test(x));
        return partes.length ? partes.join(' → ') : _esqBase;
      })()
    : _esqBase;
  const esqueleto = (hayOferta && !/\bsalida\b|\boferta\b|alternativa|se le ofrece/i.test(_esqLimpio))
    ? (() => {
        const partes = String(_esqLimpio).split('→').map(x => x.trim()).filter(Boolean);
        if(partes.length < 2) return _esqLimpio + ' → la oferta autorizada, con su cifra';
        // Va justo ANTES de la petición, no antes de la última parte: en
        // los esqueletos de documento la última es la firma, y ahí la
        // oferta caía después de haber pedido ya la respuesta.
        let corte = partes.findIndex(x => /petici[óo]n|solicit|pregunta de cierre|cierre/i.test(x));
        if(corte < 0) corte = partes.length - 1;
        partes.splice(corte, 0, 'la oferta autorizada, con su cifra');
        return partes.join(' → ');
      })()
    : _esqLimpio;
  const _presionActual = String((tonoObj && tonoObj.v) || '').replace(/^presion-/, '') || null;
  const angulo         = esDialogo ? estiloAleatorioIA(ANGULOS_DIALOGO_IA)
                                   : obtenerSemillaVariabilidadIA(etapaObj.v, _presionActual);
  // Sin memoria detrás no se puede afirmar que ya se le escribió: sale
  // la bolsa base, que habla del punto en que está la CUENTA y no de
  // mensajes anteriores. Ver el comentario de APERTURAS_PREVIO_BASE.
  const poolApertura = esDialogo          ? APERTURAS_DIALOGO_IA
                     : !esPrevio          ? APERTURAS_ESTILO_IA
                     : primerContacto     ? APERTURAS_PREVIO_BASE
                     :                      APERTURAS_ESTILO_PREVIO;
  const estiloApertura = estiloAleatorioIA(poolApertura);
  // LA FORMA DE IDENTIFICARSE SE SORTEA COMO LA APERTURA (v356). En el
  // documento no: ahí el encabezado ES la identificación y su sitio es
  // fijo por ser documento.
  const formaIdent = estiloAleatorioIA(esDialogo ? FORMAS_IDENT_DIALOGO_IA : FORMAS_IDENT_IA);
  const estiloCierre   = estiloAleatorioIA(esDocumento ? CIERRES_ESTILO_DOC_IA : esDialogo ? CIERRES_ESTILO_DIALOGO_IA : etapaObj.noAfirma ? CIERRES_ESTILO_SUAVE_IA : CIERRES_ESTILO_IA);
  // El documento no lo lleva: `perfilOff` de la notificación ya lo dice,
  // y el registro expositivo no cambia según cómo pague el cliente.
  const _tablaPerfil = esDialogo ? PERFILES_DIALOGO_IA : esCorto ? PERFILES_CORTOS_V2_IA : PERFILES_V2_IA;
  const perfilLinea    = (!esDocumento && perfilPago && _tablaPerfil[perfilPago]) ? _tablaPerfil[perfilPago] : '';

  // ── EXPLICAR NO ES PERSUADIR ──────────────────────────────────────
  // Antes se tomaban hasta TRES argumentos informativos y eran todo el
  // material persuasivo del mensaje. Los 20 del pool explican mecánica
  // —moratorio, historial, calendario— y eso es justo lo que dos ensayos
  // aleatorizados de la región midieron cerca de cero: en el mexicano
  // (Seira, Elizondo y Laguna-Müggenburg, AEJ:EP 2017) las advertencias
  // sobre tasa no tuvieron ningún efecto.
  //
  // Ahora la información es UNA, de apoyo, y las PALANCAS mandan.
  // El .slice(0,1) sigue: el argumento de apoyo es UNO, de rango bajo.
  // Lo que cambió es que la lista de la que se toma ese primero ya viene
  // SORTEADA y con memoria, no en un orden de preferencia fijo. Ver la
  // nota larga en obtenerArgumentosIA.
  // ── EL ARGUMENTO NO PUEDE CONTRADECIR A LAS CONSECUENCIAS (v365) ──
  // Medido sobre la v364: el moratorio llegaba al 95% de los prompts de
  // seguimiento por esta única línea. Desde que [CONSECUENCIAS
  // PERMITIDAS] prohíbe nombrarlo en las etapas de todos los días, un
  // argumento que lo nombra es una orden concreta contra una prohibición
  // abstracta — y la concreta gana siempre. No basta con prohibirlo
  // arriba: hay que quitar la fuente, igual que con RX_CEDE_CANTIDAD_IA.
  const _advierte = etapaObj.v==='ultima' || etapaObj.v==='notificacion' || etapaObj.v==='legal';
  // ── v368: LA FUENTE, NO SOLO LA ORDEN ───────────────────────────
  // Prohibir la cláusula de beneficio en la voz y seguir sirviendo el
  // argumento en el ENCARGO es la trampa de siempre de este archivo:
  // una orden concreta contra una prohibición abstracta, y la concreta
  // gana. Se quita la FUENTE, igual que se hizo con el moratorio en la
  // v365. El documento sí los conserva: una notificación formal puede
  // exponer qué gana el cliente al regularizar sin salirse de registro.
  const argsCrudos = (esCorto || !esDocumento) ? []
    : obtenerArgumentosIA(null, perfilPago, solucionObj.v, true, palancasGastadas)
        .filter(a => _advierte || !/moratori|bur[óo] de cr[ée]dito|acci[óo]n(es)? legal/i.test(String(a && a.txt || a)))
        .slice(0, 1);
  // ── CUATRO ARGUMENTOS EN QUINCE PALABRAS (v318) ───────────────────
  // Medido sobre el prompt real de la ficha, que va SIEMPRE en banda
  // corta desde que BANDA_MAX_CHAT_IA es 'corto'. Al mensaje se le
  // pedían, encima de la petición, CUATRO cosas persuasivas a la vez:
  //
  //   1. el ÁNGULO      — "te apoyas sobre todo en…"
  //   2. una PALANCA    — "tiene que notarse en el mensaje entero"
  //   3. un BENEFICIO   — "de donde sale la fuerza del mensaje.
  //                        Desarrolla este punto con sus palabras"
  //   4. el AVANCE      — [DATO DE APOYO], devuelto al corto en v316
  //
  // Y en el mismo prompt, [CADENCIA]: dos bloques, y el segundo de UNA
  // o DOS frases cortas, ninguna con dos ideas soldadas por "porque",
  // "para que" o "de modo que".
  //
  // Son cinco obligaciones para quince palabras. Es la trampa conocida
  // de este archivo —dos órdenes sobre el mismo renglón y nada que diga
  // cuál manda— multiplicada por cinco, y el modelo la resuelve
  // alargando y soldando. La captura del 1-sep es literalmente eso:
  //
  //   "…no hace falta el pago completo PARA QUE el interés baje PORQUE
  //    se aplica directo al saldo Y el esfuerzo que ya trae acumulado
  //    vale la pena."
  //
  // beneficio + avance, unidos por dos de los tres conectores que
  // [CADENCIA] prohíbe en la misma pantalla. No es que el modelo
  // desobedeciera: es que no había forma de obedecer las dos.
  //
  // ASÍ QUE EN BANDA CORTA EL MENSAJE NO ARGUMENTA. Queda el ÁNGULO,
  // que es un sesgo y no un párrafo — una persona tiene UNA razón para
  // escribir, no cuatro. El argumento de verdad se da en la puerta, que
  // es donde el gestor está.
  //
  // Los pools NO se tocan y siguen sirviendo al documento y a las
  // bandas normal y larga: devolver la argumentación al chat es subir
  // BANDA_MAX_CHAT_IA, no reescribir nada de aquí.
  let palancas = (esDocumento || esCorto) ? []
    // ── EL PRESUPUESTO ERA IMPOSIBLE Y LA PERSUASIÓN ERA LO QUE SE CAÍA (v355) ──
    // Con 3/2 palancas y 3/2 beneficios, [EL ENCARGO] pedía 7,7 frases en
    // la banda normal y 12,2 en la larga. [CADENCIA] permitía 4–5 y 6–8,
    // y encima prohíbe encadenar tres ideas en una frase, que era la
    // única salida. Medido con herramientas/presupuesto-del-mensaje.mjs.
    //
    // El modelo resuelve un imposible tirando lo que suena opcional. Las
    // palancas y los beneficios van descritos como «Movimiento:» y
    // «Materia/Ángulo» —abstractos a propósito, para que no se copien
    // literales— mientras que el saludo, la identificación y la petición
    // van en imperativo y con sitio asignado. Se caía la persuasión
    // entera: los cinco mensajes del 8-sep eran saludo + identificación
    // + monto + petición, sin un solo argumento, y había que generar seis
    // para que la casualidad dejara pasar uno.
    //
    // UNA PALANCA QUE SALE VALE MÁS QUE TRES QUE NO. Y no se pierde
    // cobertura: `palancasGastadas` rota, así que el mismo cliente ve
    // palancas distintas de una semana a otra en vez de las mismas tres
    // amontonadas en un mensaje que no las escribe.
    : obtenerPersuasionIA(perfilPago, esLargoEf ? 2 : 1, palancasGastadas,
        { montoAutorizado: hayOferta, perfilBueno: perfilPago === 'buena',
          // Con pago sugerido la cantidad ya esta puesta: las palancas que
          // se la devuelven al cliente contradicen la peticion del mensaje.
          cifraFijada: hayPropuesta });
  // ── EL EJE QUE SALÍA SIEMPRE IGUAL ────────────────────────────────
  // Las palancas de arriba son psicológicas (por qué se mueve la persona).
  // Éstos son los BENEFICIOS: qué produce el dinero. Es el eje del mensaje
  // real —baja la base de intereses, se acaban las gestiones, el historial
  // queda sano— y no existía como pool: venía pegado del ejemplo few-shot
  // y por eso salía calcado en todos los mensajes.
  //
  // El documento SÍ los lleva: una notificación puede exponer qué gana el
  // cliente al regularizar sin salirse de su registro. Lo que no lleva son
  // las palancas de conversación.
  // Fuera del corto por lo mismo que las palancas (ver la nota de
  // arriba): "Desarrolla este punto con sus propias palabras" dentro de
  // un bloque de una o dos frases es la orden que produjo la frase del
  // interés sobre el saldo.
  const _beneficiosCrudos = (esCorto || !esDocumento) ? []
    : obtenerBeneficiosIA(esLargoEf ? 2 : 1, palancasGastadas,
        { montoAutorizado: hayOferta, cifraFijada: hayPropuesta });

  // ── UNA SOLA PUERTA PARA EL INTERÉS (v357) ──────────────────────────
  // El moratorio entra al prompt por TRES sorteos que no se conocen entre
  // sí: el argumento de apoyo (grupo 0), el beneficio `base_intereses` y
  // el movimiento del moratorio dentro de la palanca `escasez`. Medido
  // sobre 400 prompts con perfil `regular`: 24% + 14% + 3%, y alguna de
  // las tres en el 38%.
  //
  // Ese 38% es el tema más frecuente del mensaje siendo el único que se
  // sortea tres veces, y contradice la regla de Angel de que la razón de
  // urgencia VARÍE entre mensajes — el moratorio ya viene de serie.
  //
  // Aquí se cierran las puertas sobrantes: si el interés ya entró por
  // una, las otras dos ceden el sitio a otra cosa. Se prefiere conservar
  // la PALANCA sobre el beneficio y el beneficio sobre el argumento,
  // porque ése es su peso real en el mensaje (la palanca «tiene que
  // notarse en el mensaje entero», el argumento es de «rango bajo»).
  const _ID_INTERES = new Set(['base_intereses']);
  const _palancaEsInteres = palancas.some(x => x && /moratorio sobre lo pendiente/.test(x.txt || ''));
  let beneficios = _palancaEsInteres
    ? _beneficiosCrudos.filter(b => !_ID_INTERES.has(b.v))
    : _beneficiosCrudos;
  // v406: las palancas y los beneficios empujan a pagar; este mensaje pregunta.
  if(esDialogo){ palancas = []; beneficios = []; }
  const _beneficioEsInteres = beneficios.some(b => _ID_INTERES.has(b.v));
  // El argumento de apoyo cede si ya hay interés arriba. Cae a lista
  // vacía y no a otro argumento: sustituirlo por el siguiente del sorteo
  // reintroduciría un tema que la bolsa ya había descartado esta vuelta,
  // y el bloque [DATO DE APOYO] es opcional por diseño.
  const argsFinales = (_palancaEsInteres || _beneficioEsInteres)
    ? argsCrudos.filter(a => a.v !== 'arg_moratorio')
    : argsCrudos;

  const esNotifSinCifra = (etapaObj.v === 'notificacion') && !incluirMontoEf;
  // ── Y SU ESPEJO EN EL CHAT (v319) ────────────────────────────────
  // Con cifra capturada, 'visita' se enseña con el pool que la nombra.
  // Sin ella, con el de siempre. Es la misma bifurcación que arriba y
  // por el mismo motivo: entre la [LEY] y el ejemplo, manda el ejemplo.
  const esVisitaConCifra = (etapaObj.v === 'visita') && incluirMontoEf;
  // ── Y LO MISMO PARA SEGUIMIENTO (v322) ───────────────────────────
  // Faltaba la rama. Con cifra capturada, 'seguimiento' caía al pool sin
  // monto y el modelo pegaba la cantidad a la pregunta. Mismo remedio
  // que 'visita' y por el mismo motivo: manda el ejemplo.
  const esSeguimientoConCifra = (etapaObj.v === 'seguimiento') && incluirMontoEf;
  // El pool sin cifra NO se une con nada: sus tres ejemplos existen justo
  // para no enseñar un monto, y unirlos con los normales reintroduciría el
  // fallo que ese pool vino a cerrar. Se queda en tres a propósito.
  // ── EL TRATO PREVIO MANDA SOBRE LA ETAPA (v328, corregido en v329) ──
  // Va ANTES de las ramas por situación y no después: lo que estos
  // ejemplos enseñan es la FORMA del mensaje a quien ya trataste —por
  // dónde se entra, cómo se cierra—, y eso no cambia porque el chip diga
  // visita o promesa.
  //
  // ── EL AGUJERO QUE LA v328 DEJÓ ESCRITO Y NO CERRÓ ─────────────────
  // Aquí decía `&& !etapaObj.noAfirma`, con la nota de que ese caso se
  // quedaba con su pool de primer contacto. Duró un día: el mensaje del
  // 2-sep a las 2:14 cayó justo ahí —«No sé si ya pagó» con una nota que
  // probaba trato previo— y salió con la disculpa entera. Un hueco
  // documentado sigue siendo un hueco. Ahora hay pool para las dos
  // premisas y la puerta se abre.
  //
  // LA QUE SIGUE CERRADA es el DOCUMENTO, y a propósito: una
  // notificación formal no saluda ni se disculpa, así que no tiene
  // envoltorio que quitarle, y su forma es obligatoria por otro lado.
  // `esPrevio` se declara arriba, junto a `esDocumento`: desde v330
  // también la leen el esqueleto y la apertura, que se eligen antes.
  const poolPrevio = etapaObj.noAfirma
    ? (incluirMontoEf ? 'previoSegMonto' : 'previoSeg')
    : (incluirMontoEf ? 'previoMonto'    : 'previo');
  const poolEj = esNotifSinCifra          ? EJEMPLOS_NOTIF_SIN_MONTO_IA
               : esPrevio                 ? poolEjemplosIA(poolPrevio, esLargoEf)
               : esVisitaConCifra         ? poolEjemplosIA('visitaMonto', esLargoEf)
               : esSeguimientoConCifra    ? poolEjemplosIA('seguimientoMonto', esLargoEf)
               :                            poolEjemplosIA(etapaObj.v, esLargoEf);
  let ejemplo = esDialogo
    ? elegirEjemploDialogoIA({ banda: esCorto ? 'corto' : esLargoEf ? 'largo' : 'normal',
                               conCifra: incluirMontoEf, pideNumero: primerContacto && !sinCuenta })
    : elegirEjemploPorLongitudIA(poolEj, extensionInstrEf);
  // ── EL EJEMPLO CONTRADECÍA LA INSTRUCCIÓN SIN CUENTA ──────────────
  // Con un cliente sin número de cuenta el prompt dice "NO tienes su
  // número de cliente y NO debes inventarlo ni pedirlo entre paréntesis"
  // — y en la MISMA petición le enseñaba un ejemplo que lo escribe entre
  // paréntesis. Entre lo que se le dice y lo que se le enseña, el modelo
  // copia lo que se le enseña: es la lección que ya costó tres vueltas.
  //
  // Se limpia el hueco del ejemplo en vez de mantener un pool aparte:
  // duplicar los 30 ejemplos por esta variante es duplicar el sitio donde
  // se quedan viejos.
  if (sinCuenta) ejemplo = ejemplo
    .replace(/\s*\(\[número de cliente\]\)/g, '')
    .replace(/\s*\[número de cliente\]/g, '');


  // v328: la voz también sabe si ya le escribiste. Sus dos líneas de
  // envoltorio —disculparse y ponerse a sus órdenes— eran dos de las
  // cinco órdenes que estaban venciendo al bloque de contexto.
  const bloqueVoz = esDocumento ? VOZ_DOCUMENTO_IA
                  : esDialogo ? VOZ_DIALOGO_IA
                  : vozGestorIA({ corta: esCorto, previo: esPrevio, gastados: palancasGastadas });

  // ── EL NOMBRE, QUE ARRUINABA LA APERTURA ──────────────────────────
  // [DATOS_CLIENTE] trae el nombre crudo de la base, en mayúsculas
  // sostenidas y completo: "CARLOS CAIN GONZALEZ ANGELES". El modelo lo
  // encajaba entero en la primera línea y el mensaje nacía sonando a
  // carta de cobranza.
  //
  // NO SE RESUELVE PARTIENDO POR EL PRIMER ESPACIO. En esta cartera los
  // nombres vienen en DOS ÓRDENES: unos empiezan por nombre de pila
  // ("Kenia Judith Ruvalcaba Hernández") y otros por apellido
  // ("YANEZ ESPINOZA JORGE ALBERTO"). Tomar la primera palabra saluda
  // a la mitad de la cartera por su apellido, y no se nota: el mensaje
  // sale perfecto y dirigido a "Don Yanez".
  //
  // Hasta que exista el diccionario de nombres de pila, la regla es
  // conservadora a propósito: si no reconoce con seguridad cuál de las
  // palabras es el nombre, NO adivina — saluda sin nombre. Un saludo
  // sin nombre se lee natural; un apellido usado como nombre, no.
  // NOMBRE COMPLETO, y eso RESUELVE el problema en vez de esquivarlo. La
  // cartera trae los nombres en dos órdenes —unos empiezan por nombre y
  // otros por apellido— y la regla anterior obligaba al modelo a adivinar
  // cuál palabra era el nombre de pila, con instrucción de saludar SIN
  // nombre cuando no estuviera seguro. Escribiéndolo completo no hay nada
  // que adivinar y nunca se le llama por el apellido creyendo que es el
  // nombre. Es como escribe Angel: "¿Qué tal, Rafael Contreras González?".
  // ── DE 249 PALABRAS A CUATRO LÍNEAS (v320) ────────────────────────
  // Esta regla explicaba cómo deducir el nombre de pila a partir del
  // nombre legal, en 249 palabras — el 36% de toda la [LEY] — y su
  // conclusión era rendirse: saludar con el nombre completo. Por eso
  // los mensajes abrían "Buenos días, Karla Maria Ortiz Revilla", que
  // es la marca de máquina más fuerte que tenía el primer renglón.
  //
  // La deducción ahora la hace nombrePilaIA en JavaScript, donde se
  // puede probar con `node` (14 casos reales, 11 resueltos y 3 que se
  // declaran inseguros y caen al nombre completo). El modelo ya no
  // deduce nada: recibe el nombre y lo escribe.
  //
  // Es la regla de arquitectura de siempre, aplicada al prompt: lo que
  // se puede calcular, se calcula; al modelo se le deja lo que solo él
  // sabe hacer, que es redactar.
  // ── v321 · EL TRATO DE CORTESÍA VUELVE ────────────────────────────
  // La v320 prohibía "don" y "señor" aquí. Esa prohibición la escribí yo
  // suponiendo cómo saluda Angel, y su mensaje real la desmiente: él
  // abre "Buenas tardes señorita Yesenia Marlen". El trato ya no se
  // deduce en el prompt — llega calculado en trato_para_saludar, y si no
  // llega es porque el nombre no dice el género y entonces se calla.
  const REGLA_NOMBRE = `- Salúdalo con el campo trato_para_saludar seguido del campo nombre_para_saludar de [DATOS_CLIENTE], en ese orden y los dos tal cual vienen, sin agregarles apellidos. Los ejemplos de abajo te enseñan la forma; no copies de aquí ningún nombre.
- Si falta trato_para_saludar, salúdalo solo con nombre_para_saludar —no inventes el trato: falta porque su nombre no dice el género, y equivocarse es peor que omitirlo—; si falta también el nombre, usa el campo cliente completo, sin recortarlo, con mayúscula inicial en cada palabra.
- El nombre va UNA sola vez, en el saludo. En el resto del mensaje no vuelvas a nombrarlo.`;

  // ── LA MEMORIA VACÍA NO SIGNIFICA QUE NO LE HAYAS ESCRITO (v324) ──
  //
  // `primerContacto` sale de bloqueMisMensajes, que es la memoria del
  // teléfono. Está vacía en más casos de los que parece: cliente recién
  // importado, mensajes mandados desde otro sitio, o el número libre,
  // cuyas claves de espacio no casan con las de la ficha.
  //
  // Y ahí la nota de campo y la [LEY] se contradecían de frente: la
  // [LEY] afirmaba "es la primera vez que le escribes" mientras el
  // bloque de contexto decía que ya le habías escrito y no contestó.
  // Dos órdenes opuestas sobre el mismo hecho, y la [LEY] es la sección
  // más tajante del prompt — o sea que ganaba la equivocada, justo en
  // el caso para el que se hizo el campo.
  //
  // La nota gana porque es lo que el gestor SABE; la memoria es solo lo
  // que la app alcanzó a guardar.
  //
  // EL NÚMERO DE CUENTA SE QUEDA. Deja de escribirse cuando consta que
  // la persona ya recibió y leyó algo tuyo. Aquí consta lo contrario:
  // que no ha contestado, y probablemente que no ha abierto ninguno. Lo
  // que se cae es la afirmación de que es la primera vez, no el dato.
  //
  // `notaDiceSilencio` se calcula arriba del todo desde v328: lo leen
  // también el pool de ejemplos, la voz y la cadencia.

  // ── LEY ───────────────────────────────────────────────────────────
  const identidad = esDocumento
    ? `- El encabezado del documento (título, "C. Nombre", "Presente.") ES la apertura. No saludas ni te presentas: un documento no dice "le saluda". Tu nombre va UNA vez, en la firma.
- En el encabezado del documento SÍ va el nombre completo tal como viene, en formato "C. Nombre Completo" con mayúscula inicial en cada palabra — es un documento y lo identifica. Aquí no se saluda: el encabezado sustituye al saludo.
${sinCuenta
  ? '- NO tienes su número de cliente. NO lo escribas, NO lo inventes y NO pongas paréntesis vacíos ni un hueco: la primera frase del cuerpo va sin él. Un número inventado en un documento formal es lo más grave que puede salir de aquí.'
  : '- El número de cliente entre paréntesis, una sola vez, en la primera frase del cuerpo.'}`
    : sinCuenta
    ? `${REGLA_NOMBRE}
- Preséntate${nombreGestor ? ` como "${nombreGestor}"` : ' como su gestor'}, di que vienes de Controla Mx y que el crédito es de Banco Azteca. Sin adjudicarte la cuenta: dices a qué te dedicas, no de qué eres responsable.
- NO tienes su número de cliente y NO debes inventarlo, deducirlo ni pedirlo entre paréntesis: preséntate sin él.`
    : `${REGLA_NOMBRE}
- QUIÉN ERES. Antes de pedirle nada el cliente tiene que saber tres cosas: cómo te llamas (${nombreGestor ? '"'+nombreGestor+'"' : 'tú, su gestor'}), que vienes de Controla Mx, y que el crédito es de Banco Azteca. Las tres van en TODOS los mensajes; DÓNDE caen lo dice [EL ENCARGO].
- Y SE DICE ASÍ: en primera persona —"soy X", "le escribe X"— y diciendo a qué te dedicas, nunca de qué respondes. Queda fuera hablar de ti en tercera persona, poner esa cuenta bajo tu cargo, tu encargo o tu seguimiento, decir que tú la llevas, y presentarte como el atajo que evita al banco. El crédito es de Banco Azteca y el cliente le debe al banco, no a ti: tú cobras en la calle por Controla Mx. Es UNA cuenta, nunca "las cuentas".
${primerContacto
  // ── EL NÚMERO DE CUENTA DEJA DE REPETIRSE ────────────────────────
  // Iba en los 4 de cada 4 mensajes. Medido sobre el ejemplo más corto
  // del pool: saludo + identificación + número + firma pesaban 27 de 43
  // palabras, el 63% del mensaje. Ese envoltorio es lo que hacía que
  // hasta el "Corto" sonara a comunicado, y ninguna instrucción de tono
  // lo movía porque no es tono: es volumen.
  //
  // Lo que se conserva es lo que de verdad protege al cliente y al
  // gestor: quién escribe, de qué empresa y por cuenta de qué banco.
  // Eso va en TODOS. El número de cuenta identifica el crédito, y para
  // eso basta la primera vez: quien ya lo recibió sabe de qué cuenta se
  // le habla. En la notificación formal sigue yendo siempre, porque un
  // documento se lee suelto, fuera de la conversación.
  // LA RAMA DEL SILENCIO VA ANIDADA AQUÍ DENTRO A PROPÓSITO. El choque
  // que corrige solo existe cuando la memoria está vacía: ahí la [LEY]
  // afirmaba "es la primera vez" contra una nota que decía lo
  // contrario. Con memoria llena las dos ya coinciden —hubo mensajes
  // anteriores— y meter la nota también ahí devolvería el número de
  // cuenta a mensajes de los que se quitó con la cuenta hecha: 27 de
  // 43 palabras de envoltorio en el ejemplo más corto del pool.
  // ── LO QUE NO SE TOCA, Y POR QUÉ (v329) ──────────────────────────
  // Estuvo escrita una tercera rama que QUITABA el número de cuenta con
  // trato previo, razonando que quien te pidió que pasaras hoy sabe cuál
  // es su cuenta. Se retiró antes de entregarla: «me dijo que cobra el
  // viernes» también es trato previo y puede haberlo dicho en la puerta,
  // en la primera visita, sin haber recibido nunca un mensaje tuyo. Ahí
  // el número sí hace falta.
  //
  // El envoltorio y el número de cuenta se separan a propósito: quitar
  // la disculpa cuesta un mensaje más seco, quitar la identificación del
  // crédito a quien no la tiene cuesta otra cosa. Este archivo falla
  // hacia el lado caro y aquí se mantiene.
  //
  // LO QUE SÍ CAMBIA es la afirmación. Decía «es la primera vez que le
  // escribes», y con una nota que prueba trato previo eso es falso — la
  // misma contradicción que la v324 vino a cerrar, por la otra puerta.
  // Ahora la línea justifica el número sin afirmar nada que la nota
  // pueda desmentir.
  ? (notaDiceSilencio
     ? '- El número de cliente entre paréntesis, una sola vez, en la apertura: ya le escribiste antes y no ha contestado, así que no puedes dar por hecho que haya abierto ninguno ni que sepa de qué cuenta le hablas. Lo que NO va es el envoltorio de quien llega por primera vez.'
     : hayTratoPrevio
     // ── LOS DOS BLOQUES DECÍAN COSAS DISTINTAS DEL MISMO HECHO (v365) ─
     // Medido sobre 400 prompts de seguimiento: en el 50% la [LEY] decía
     // "no consta que haya recibido antes un mensaje tuyo" y la [VOZ], en
     // el mismo prompt, "a este cliente ya le has escrito antes". Son dos
     // cosas distintas mal fundidas: `primerContacto` es un HECHO (si la
     // memoria tiene turnos) y `hayTratoPrevio` es una decisión de VOZ
     // que además se sortea. Mientras la justificación estuvo escrita
     // aquí, la [LEY] afirmaba un hecho que la [VOZ] negaba dos párrafos
     // después — y es la trampa que este archivo repite: dos órdenes
     // obligatorias sobre el mismo renglón y nada que diga cuál manda.
     //
     // La regla se queda; la justificación se va. El número entra porque
     // el cliente tiene que poder identificar su crédito, que es cierto
     // siempre, y no porque sea la primera vez, que no lo decide esta
     // rama. Y sale del sitio de honor: veinte dígitos abriendo el
     // mensaje es lo que lo delata como máquina antes de la primera coma.
     ? '- El número de cliente entre paréntesis, una sola vez, para que pueda identificar de qué crédito le hablas. NO abre el mensaje ni va pegado al saludo: cae dentro de la frase de la identificación o en la del motivo, donde estorba menos. Lo que NO va es el envoltorio de quien llega por primera vez.'
     : '- El número de cliente entre paréntesis, una sola vez, en la apertura: es la primera vez que le escribes y tiene que poder identificar de qué cuenta le hablas.')
  : '- El número de cliente NO se escribe en este mensaje. Esta persona ya ha recibido mensajes tuyos y sabe de qué cuenta se trata; repetírselo cada vez es lo que hace que parezcan generados.'}${esCorto ? '\n- Una frase para decir quién eres, y de ahí directo a lo que le vienes a decir.' : ''}`;

  const leyMonto = hayPropuesta
    // ── CON PAGO SUGERIDO, LA CIFRA CAMBIA DE OFICIO ─────────────────
    // En el camino normal la cantidad la decide el cliente y la cifra es
    // información. Aquí no: el gestor trae una cantidad concreta que va a
    // pedir, y el mensaje existe para pedir ESA. Las dos reglas no pueden
    // convivir, así que esta rama sustituye a la otra entera en vez de
    // añadirle excepciones — una prohibición abstracta pierde siempre
    // contra una instrucción concreta que dice lo contrario.
    //
    // Lo que NO cambia: la cifra se copia tal cual y no se explica de
    // qué se compone. El modelo no sabe cómo se formó ese número —lo
    // calculó el banco— y cualquier desglose que escriba es inventado.
    ? '- La cifra de [DATOS_CLIENTE] se copia carácter por carácter: no la recalcules, no la redondees, no le cambies el formato.\n- [DATOS_CLIENTE] trae pago_a_proponer: ESA es la cantidad que le estás pidiendo hoy, y el mensaje tiene que decirla. Va pegada a la petición, no suelta como dato: es lo que le pides, no un informe de su cuenta.\n- PROHIBIDO llamarle adeudo, atraso, saldo o deuda. No es lo que debe: es lo que le propones cubrir hoy. Nada de "su adeudo es de <monto>" ni "debe <monto>".\n- PROHIBIDO explicar de qué se compone, de dónde sale o desglosarla en partes. La dices y sigues.\n- Es la ÚNICA cantidad de dinero del mensaje. No menciones cuota semanal, saldo, total ni ninguna otra cifra en pesos.'
    : incluirMontoEf
    // EL MONTO SE LEÍA Y NO SE ESCRIBÍA. La ley decía cómo copiarlo si se
    // usaba, pero nada obligaba a usarlo: salían mensajes hablando de
    // "saldo pendiente" en abstracto con la cifra capturada sin aparecer,
    // y el trabajo de leerla del PAX se perdía en silencio.
    // v422: «desde TU REGISTRO» / «lo que muestra tu registro» salía
    // como «mi registro marca…», que Angel marcó. La regla es la misma
    // —la cifra no se presenta como indiscutible, y en «No sé si ya pagó»
    // no afirma la deuda—; cambia solo cómo se nombra: lo que le aparece.
    ? '- SI [DATOS_CLIENTE] TRAE monto_en_atraso, ESA CIFRA VA ESCRITA EN EL MENSAJE, TAL CUAL VIENE. Es el único número que este mensaje EXIGE.' + (etapaObj && etapaObj.noAfirma ? ' Y como en esta situación no sabes si ya pagó, la cifra se dice como lo que a ti te aparece, no desde su deuda: lo que aparece pendiente de tu lado, no lo que él debe. Así la cifra entra completa sin afirmarle nada.' : '') + ' No basta con aludir al adeudo sin decir de cuánto: el gestor la leyó del PAX para que el cliente la vea, y un mensaje de cobranza sin cantidad no le dice cuánto tiene que reunir.\n- LA CIFRA ES INFORMACIÓN, NO ES LA PETICIÓN. Va en su propia frase, como un dato que le pasas —de cuánto es el atraso que trae hoy—, y esa frase termina ahí. Ni pegada a lo que le pides ni convertida en la pregunta: primero le informas cuánto trae, y después, aparte, le pides lo que le ibas a pedir.\n- Los montos de [DATOS_CLIENTE] se copian carácter por carácter: no los recalcules, no los redondees, no les cambies el formato. Preséntalos como lo que a ti te aparece hoy, no como una cifra absoluta e indiscutible.\n- La cantidad que él abone la decide él. Tú informas el atraso; el monto del abono no lo fijas tú.\n- LA CUENTA ES SUYA Y EL CRÉDITO ES DE BANCO AZTECA. Tú cobras en la calle por Controla Mx: no la pongas a tu cargo, en tus manos ni bajo tu seguimiento. Lo que se dice es dónde queda SU cuenta, no de quién es. Y es UNA sola cuenta: no la nombres en plural.\n- SIN BLOQUE DEL PAX NO HAY SALIDA QUE MENCIONAR POR TU CUENTA. Si viene [OFERTA AUTORIZADA POR PAX], su importe es ése y ninguno más. Si NO viene y tampoco viene una alternativa elegida por el gestor, no nombres ofertas, descuentos, salidas, revisiones, planes, reestructuras ni liquidaciones — ni con número ni sin él, ni como posibilidad, ni de pasada. No es prudencia con los números: es que quien autoriza una salida es el PAX, no tú.\n- ANTES DE ENTREGAR: si [DATOS_CLIENTE] trae monto_en_atraso y no lo ves escrito, tal cual, dentro de tu propio mensaje, todavía no terminaste — vuelve y agrégalo.'
    : '- PROHIBIDA cualquier cifra monetaria: monto de atraso, saldo, total, cuota semanal. No la recibiste y no se deduce de otros datos. Ancla lo concreto en su día de pago.';

  // ── LA FIRMA ES DEL DOCUMENTO, NO DEL CHAT ────────────────────────
  // El guardrail lleva desde siempre prohibiéndola en negociación con
  // este motivo escrito: "en negociación la firma delata bot, es
  // continuación de un chat vivo". Vale igual para cobranza — un gestor
  // no firma cada WhatsApp que manda, y el cliente lo recibe DESDE su
  // número, así que el teléfono del pie tampoco informa de nada.
  //
  // En la notificación formal se queda: ahí la firma no es un adorno,
  // es lo que la convierte en documento.
  //
  // Angel confirmó que la puso él y que puede ser opcional. FIRMA_EN_CHAT
  // es el interruptor para devolverla en una línea si Controla Mx la
  // acaba exigiendo. Ver también limpiarFirmaChatIA en ia-guardrail.js:
  // el prompt es una preferencia, el recorte es el control.
  const leyFirma = (esDocumento || FIRMA_EN_CHAT)
    ? `- La última línea es EXACTAMENTE esta cadena, carácter por carácter y sin invertir sus dos mitades: "Controla Mx | Gestor asignado"${firmaTelLinea ? `\n- Y justo debajo, en línea aparte, exactamente: "${firmaTelLinea}"` : ''}`
    : '- NO firmes. Ni pie de empresa, ni cargo, ni teléfonos al final, ni despedida de carta: esto es un WhatsApp que le llega desde tu número. El mensaje termina en lo que le pides.';

  // v375: LIMITES_V2_IA (arriba, zona intocable) y la SIN BLOQUE DEL PAX
  // de leyMonto (abajo) prohíben nombrar plan/liquidación/reestructura
  // sin oferta del PAX — correcto contra que el MODELO se los invente
  // solo. Pero SOLUCIONES_IA usa esas mismas tres palabras para la
  // alternativa que el GESTOR elige a mano en "Afinar el mensaje", y esa
  // instrucción entraba (línea de abajo, 'Alternativa que puedes
  // ofrecer') exactamente en el mismo mensaje que el límite prohibía.
  // Chocaban las dos, siempre, en el caso más común (sin oferta), y en
  // esa pelea gana el límite —está escrito para ganar— así que estos
  // tres chips no hacían nada: el gestor los marcaba y el mensaje salía
  // igual que con 'Automático'.
  //
  // No se toca el límite: se aclara, una vez, que la prohibición es
  // sobre que el MODELO se lo invente, no sobre que el GESTOR ya lo haya
  // elegido. Sigue sin poder inventar cifras, plazos ni porcentajes para
  // ella — de eso el límite de arriba manda exactamente igual que antes.
  // v375: la excepción decía "lo ves más abajo, en Alternativa que puedes
  // ofrecer" sin comprobar esCorto — y esa instrucción de abajo (línea
  // ~4359) SÍ se excluye del corto, a propósito, por la misma razón que
  // las otras tres cosas que no caben en dos renglones. Con extensión
  // Corto, el modelo recibía permiso citando una instrucción que nunca
  // llegaba a existir: referencia colgada, no un simple "no hace nada".
  // Se gatea igual que la instrucción real: mismo criterio, mismo hueco.
  const _solNecesitaPax = ['plan', 'liquidacion', 'reestructura'].includes((solucionObj || {}).v);

  // v377: sin LIMITES_V2_IA, sin excepcionAlternativa y sin la lista de
  // fórmulas prohibidas. Los límites se comprueban en ia-guardrail.js
  // sobre el texto ya devuelto, no se le piden al modelo. Lo que queda
  // aquí NO es prohibición: es dónde va el número de cuenta, cómo se
  // nombra la cifra y qué firma lleva.
  const _LEY_BASE = `${identidad}
${leyMonto}
${leyFirma}`;
  const LEY = esDialogo ? ajustarLeyDialogoIA(_LEY_BASE) : _LEY_BASE;

  // ── ENCARGO ───────────────────────────────────────────────────────
  // Las costuras: los pools traen su propio arranque (ANGULOS_IA
  // empieza por "Apóyate sobre todo en", CIERRES_ESTILO_IA por "formula
  // el cierre"). En viñetas no se notaba; en prosa producía "te apoyas
  // sobre todo en esto: Apóyate sobre todo en…". Se cosen con conector.
  const quien = perfilLinea ? ` Con quién tratas: ${perfilLinea}` : '';
  // ── EL ÁNGULO TAMBIÉN ERA PROSA SERVIDA (v319) ────────────────────
  // Medido sobre los 16 ángulos de chat: 14 (88%) dejan una oración
  // TERMINADA de 8 o más palabras en cuanto se les quita la cabeza
  // "Apóyate sobre todo en". El modelo no redacta nada: recorta.
  //
  // Es exactamente lo que salió el 1-sep a las 8:21, ya con la v318
  // instalada y por el servidor:
  //
  //   pool : 'la parcialidad: que no necesita traer el total para que
  //           la visita sirva de algo'
  //   sale : 'no necesita el total para que la visita le sirva de
  //           apoyo hoy'
  //
  // Y de paso metió el "para que" que [CADENCIA] prohíbe dos bloques
  // más abajo, porque venía dentro de la frase regalada.
  //
  // POR QUÉ NO SE REESCRIBEN COMO MOVIMIENTO, que es lo que se hizo con
  // las aperturas y los cierres: aquéllos describen FORMA —cómo se
  // saluda, cómo se pregunta— y la forma no se puede copiar como
  // oración. El ángulo es CONTENIDO. Redactado como movimiento seguiría
  // siendo la misma idea compitiendo por las mismas doce palabras que
  // el motivo y la petición, y en ese pulso el motivo pierde: aquí se
  // comió el motivo entero.
  //
  // Así que el ángulo se va con las otras cuatro. En banda corta el
  // mensaje identifica y pide, y no persuade. Lo que Angel dicta en la
  // calle tampoco persuade: saluda, se presenta, dice a qué viene y
  // pregunta. El argumento se da en la puerta.
  //
  // El pool queda parado detrás de BANDA_MAX_CHAT_IA, igual que la
  // palanca, el beneficio, el avance y la alternativa. Es la quinta y
  // última de la misma familia.
  const anguloFrase = (esCorto && !esDialogo) ? '' : String(angulo).replace(/^Apóyate sobre todo en\s*/i, '');
  const cierreEstiloFrase = String(estiloCierre).replace(/^formula el cierre\s*/i, '');
  // ── LA PETICIÓN, SORTEADA ─────────────────────────────────────────
  // El pool decide CÓMO se pide, que es lo que se notaba calcado. En el
  // documento no entra: su cierre es de otro registro.
  //
  // OJO CON ESTA LÍNEA: `cierreInstr` ES INALCANZABLE, NO UN RESPALDO
  // QUE A VECES ENTRA. Aquí decía que el objetivo «sigue mandando en QUÉ
  // se persigue». No manda: `obtenerPeticionIA` sortea de pools que son
  // constantes no vacías, así que nunca devuelve algo falso —160 000
  // tiradas, cero vacías— y el `||` no cae nunca al segundo operando.
  //
  // Lo que eso significaba en pantalla: el chip «Qué quieres lograr»
  // (Que pague hoy / Que acepte una salida) no cambiaba UN SOLO RENGLÓN
  // del prompt. Medido con el azar congelado sobre 270 pares — las tres
  // situaciones × tres presiones × tres extensiones × ficha y libre —:
  // cero diferencia. El chip se retiró en v312.
  //
  // Se deja el parámetro como red por si algún día un pool queda vacío,
  // pero NO se puede razonar sobre él como si el objetivo llegara al
  // cierre. Si vuelve a hacer falta que el objetivo mande, hay que darle
  // su propio pool de peticiones, no revivir este `||`.
  const peticion = obtenerPeticionIA(!!etapaObj.noAfirma, esDocumento, hayOferta, etapaObj.v);
  const cierreObj = String((peticion || cierreInstr) || 'la última línea es una petición concreta y fácil de responder.')
    .replace(' Un mensaje que no pide respuesta no cobra.', '').trim().replace(/\.$/, '');

  const recorrido = esDocumento
    ? `El documento recorre este orden: ${esqueleto}.`
    // ── EL RECORRIDO ES ORDEN, NO MAQUETA (v317) ────────────────────
    // Decía "CADA UNA VA EN SU PROPIO PÁRRAFO, con una línea en blanco
    // entre una y la siguiente". Con un esqueleto de tres partes eso son
    // tres bloques separados por líneas en blanco — y tres bloques en un
    // WhatsApp es la forma de una circular, no la de una persona que te
    // escribe desde la calle. Los ocho ejemplos de 'visita' tienen DOS.
    //
    // La orden venía de arreglar lo contrario: mensajes que fundían todo
    // en un renglón-lista. La cura dejó su propia huella, y es la que
    // Angel señaló en la captura del 1-sep.
    //
    // Ahora las partes son el ORDEN de las ideas. La forma la fija
    // [CADENCIA], que es donde debía estar.
    : `Ábrelo así — es un movimiento, no una frase hecha, así que no reutilices las palabras de esta instrucción: ${estiloApertura} Y preséntate ASÍ, que es la forma que le toca a este mensaje: ${formaIdent}. De ahí, el mensaje recorre estas partes EN ESTE ORDEN, sin resolver ninguna de pasada: ${esqueleto}.`;
  // LA RAMA DEL DOCUMENTO TENÍA SU CIERRE ESCRITO A MANO y nunca miraba
  // cierreObj: una sola frase, "cierra ofreciendo el contacto", en el
  // 100% de las notificaciones. Por eso el documento pedía que llamaran
  // en vez de que pagaran, y por eso no rotaba aunque hubiera pool.
  const cierre = esDocumento
    ? `${cierreObj}.`
    // "y" ponía las dos al mismo nivel y el modelo sumaba las dos
    // peticiones. La segunda es la FORMA de la primera, y se dice.
    : `Para cerrar, ${cierreObj}. Eso es lo único que le pides — nada más. La forma de pedirlo es ésta: ${cierreEstiloFrase}`;

  // Las dos secciones van en una lista que se filtra, no interpoladas a
  // pelo: en banda corta las dos vienen vacías y el molde de antes dejaba
  // cuatro renglones en blanco en mitad del ENCARGO.
  // ── UN MOTOR POR MENSAJE, NO DOS (v367) ───────────────────────────
  // En banda normal salían la palanca («tiene que notarse en el mensaje
  // ENTERO») y el beneficio («desarrolla este punto») a la vez, más la
  // columna que metió la v365. Tres motores persuasivos para cinco o
  // seis frases que además tienen que llevar saludo, identificación,
  // número de cuenta, cifra, motivo, cortesía y petición.
  //
  // Ésa es la cuenta que produce las frases de sesenta palabras: el
  // modelo no puede cumplir todo y suelda las ideas con comas. La
  // columna ya salió; aquí se elige UNO de los dos que quedan. En banda
  // larga siguen los dos: ahí sí hay renglones para desarrollarlos.
  const unSoloMotor = !esLargoEf && palancas.length && beneficios.length;
  const mandaPalanca = unSoloMotor ? Math.random() < 0.5 : true;
  if(unSoloMotor){ if(mandaPalanca) beneficios = []; else palancas = []; }

  const bloquePalancas = !palancas.length ? ''
    : (palancas.length === 1
        ? `La palanca con la que lo mueves es ésta, y tiene que notarse en el mensaje entero, no en una línea suelta:\n· ${palancas[0].txt}`
        : `Las palancas con las que lo mueves son éstas ${palancas.length===2?'dos':'tres'}. Cada una necesita su propio espacio desarrollado — no las enuncies de pasada ni las amontones en una frase:\n${palancas.map(p=>'· '+p.txt).join('\n')}`);
  const bloqueBeneficios = !beneficios.length ? ''
    : `Y esto es lo que el cliente GANA, que es de donde sale la fuerza del mensaje. Desarrolla ${beneficios.length===1?'este punto':'estos '+(beneficios.length===2?'dos':'tres')+' puntos'} con sus propias palabras — NO son una lista que enumerar ni frases que copiar:\n${beneficios.map(b=>'· '+b.txt).join('\n')}\n\nNo menciones ningún beneficio que no esté en esta lista, y no conviertas ninguno en advertencia: aquí se dice qué gana, nunca qué pierde.`;

  // ── LA COLUMNA VA ANTES QUE PALANCAS Y BENEFICIOS (v365) ──────────
  // No es una palanca mas: es la finalidad de todos los mensajes. Va
  // arriba porque lo que se lee primero en el ENCARGO es lo que el
  // modelo trata como eje, y las palancas y beneficios se leen como
  // material de apoyo — que es exactamente lo que son.
  const _inter = obtenerIntercambioIA({
    gastados: Array.isArray(ctx.intercambioGastado) ? ctx.intercambioGastado : [],
    cifraFijada: hayPropuesta || hayOferta,
    esDocumento
  });
  const bloqueIntercambio = esDialogo ? '' : _inter.txt;

  const ENCARGO = [
    `[EL ENCARGO] Esto es lo que vas a escribir. Es UNA instrucción, no una lista: léela entera antes de teclear la primera palabra.`,
    `Le escribes a la persona de [DATOS_CLIENTE].${quien} Tu tono es este: ${esDialogo ? tonoDialogoIA(tonoObj) : tonoObj.instr}${anguloFrase ? (esDialogo ? ' Y lo que pones por delante es ' : ' Y para persuadirlo te apoyas sobre todo en ') + anguloFrase : ''}`,
    `${recorrido} ${cierre}`,
    bloqueIntercambio,
    bloquePalancas,
    bloqueBeneficios,
  ].filter(Boolean).join('\n\n');

  // ── MATERIA ───────────────────────────────────────────────────────
  const materia = [
    argsFinales.length ? 'Argumentos disponibles:\n' + argsFinales.map(a=>`  · ${a.txt}`).join('\n') : '',
    // ── DOS OFERTAS EN EL MISMO MENSAJE ───────────────────────────────
    // El chip [ALTERNATIVA A OFRECER] propone en genérico ("ofrece dividir
    // el atraso en un plan") y el bloque del PAX trae la real, con cifras.
    // Juntas salían en el 80% de las combinaciones con oferta capturada, y
    // dejan al cliente eligiendo entre dos salidas en vez de decidiendo
    // sobre una. Manda el PAX: es el dato autorizado, y el chip es un
    // catálogo genérico. Misma regla de siempre — PAX calcula, el gestor
    // comunica; la app no pone una alternativa encima de la autorizada.
    // ── Y LA ALTERNATIVA ERA LA QUINTA (v318) ─────────────────────────
    // Medido con variedad-real tras quitar palanca, beneficio y avance:
    // en banda corta este bloque se quedaba con UN solo texto, el 71% de
    // las veces el mismo — «Ofrece DOS caminos para regularizar (por
    // ejemplo: abonar hoy lo que tenga disponible, o acordar un plan a
    // su medida)…», 47 palabras. En el panel v2 sale siempre idéntico
    // porque ahí la alternativa no viene de un catálogo: la deriva del
    // objetivo, y 'salida' tiene UNA redacción fija.
    //
    // Pedir dos caminos de regularización dentro de un mensaje de dos
    // renglones es exactamente el mismo fallo que las otras tres: una
    // obligación más para el mismo espacio. Fuera del corto por la misma
    // razón y con la misma línea.
    (!esDialogo && solucionObj.instr && !hayOferta && !esCorto) ? `Alternativa que puedes ofrecer: ${solucionObj.instr}\n  ${ALTERNATIVAS_IA[Math.floor(Math.random()*ALTERNATIVAS_IA.length)]}` : '',
    // EL AVANCE VUELVE AL CORTO (v316). Estaba excluido porque en dos o
    // tres renglones no cabía un dato de apoyo además del dinero. Al
    // quedarse toda la cobranza en banda corta, esa exclusión lo dejaba
    // sin salir NUNCA — y es el único apoyo no monetario que queda, o sea
    // el único que sobrevive a CIFRA_EN_CHAT.
    //
    // Y VUELVE A SALIR EN v318, con el motivo medido. "Lo que ya pagó es
    // avance real y sería una pena frenarse ahora" salió en la captura
    // del 1-sep casi literal —"el esfuerzo que ya trae acumulado vale la
    // pena"—, soldado al beneficio. En un mensaje que ya no argumenta,
    // este apoyo no tiene a qué apoyar: era el cuarto argumento.
    //
    // OJO: la llamada a auditarInterpolacionIA del final de esta función
    // YA declaraba `bloqueAvance: esCorto ? '' : bloqueAvance`, o sea que
    // la auditoría creía que el avance estaba fuera del corto mientras
    // esta línea lo metía. Comprobaba una cosa distinta de la que pasaba.
    // v368: solo el documento. En el chat «lo que ya pagó es avance
    // real y sería una pena frenarse ahora» es la cláusula de beneficio
    // con otro nombre, y además es el reconocimiento del pago anterior,
    // que Angel descartó: es un dato que al cliente no le interesa.
    (bloqueAvance && !esCorto && esDocumento) ? `Avance del cliente: ${bloqueAvance.replace(/^\[AVANCE REAL\]\s*/, '')}` : ''
  ].filter(Boolean).join('\n');

  const MATERIA = materia
    ? `[DATO DE APOYO] Rango bajo: esto NO persuade, solo respalda. Úsalo como MUCHO una vez y nunca como eje del mensaje — el peso lo llevan las palancas del ENCARGO. Si no embona con lo que ya estás diciendo, déjalo fuera entero.
${materia}`
    : '';

  // ── CADENCIA ──────────────────────────────────────────────────────
  // La longitud se pedía en "líneas" y la definición de qué era una
  // línea vivía en [VOZ], a cuatro mil caracteres. El modelo leía un
  // número sin unidad y entregaba frases densas. Ahora va pegada.
  //
  // Cuadra con el guardrail sin tocarlo: vLongitud cuenta
  // split('\n').filter(l=>l.trim()), o sea que descarta las líneas en
  // blanco, y N párrafos separados por línea en blanco le cuentan N.
  // ── LA LONGITUD DEJA DE PEDIRSE COMO NÚMERO ───────────────────────
  // Contar es lo único que este modelo no ha obedecido nunca: v252 pidió
  // "8 a 12 líneas" y salieron 5; v253 y v254 pidieron "8 a 12 párrafos"
  // y salieron 6 y 4. En cambio las órdenes CUALITATIVAS sí se cumplen —
  // el cierre amarrado salió bien al primer intento.
  //
  // Así que la longitud pasa a colgar del RECORRIDO: siete partes, un
  // párrafo cada una, y el largo sale por construcción sin que nadie
  // tenga que contar. El rango queda como referencia para detectar que
  // se fundieron partes, no como la instrucción principal.
  // El documento tiene su propio formato: encabezado, y luego un hecho
  // por renglón sin línea en blanco entre ellos. Pedirle párrafos
  // separados contradice a VOZ_DOCUMENTO_IA y a sus tres ejemplos.
  const CADENCIA = esDialogo ? cadenciaDialogoIA(nivel) : esDocumento
    ? `[CADENCIA] Cómo se ve el documento:
- Un hecho por renglón, uno tras otro, sin línea en blanco entre ellos. La línea en blanco solo va después de "Presente." y antes de la despedida.
- Tantos renglones de cuerpo como partes tenga el recorrido del ENCARGO, uno por cada una. Como referencia deben salirte ${cadenciaEnParrafosIA(extensionInstr, nivel).replace(/párrafos/g,'renglones de cuerpo')}; si te salen menos, es que fundiste hechos y hay que separarlos.
- El encabezado, "C. Nombre", "Presente.", la despedida y la firma NO entran en esa cuenta.`
    // ── LA CADENCIA SE MEDÍA EN PÁRRAFOS Y SE PEDÍA EN LÍNEAS (v317) ──
    // El chip dice "Corto: 2 a 3 líneas, directo al punto".
    // cadenciaEnParrafosIA lo traducía 1 a 1 a "de 2 a 3 párrafos", y un
    // párrafo separado por línea en blanco NO es una línea. Sumado a la
    // palanca que "tiene que notarse en el mensaje entero" y al beneficio
    // que hay que "desarrollar", el chip CORTO entregaba 81 palabras en
    // tres bloques. Medido contra su propio pool de ejemplos: 2,8x.
    //
    // Lo que se cuenta ahora es el BLOQUE, que es lo que el cliente ve en
    // la pantalla, y son dos casi siempre — como los ocho ejemplos. La
    // banda decide cuánto cabe DENTRO del segundo, no cuántos hay.
    // ── v321 · UN PÁRRAFO, NO DOS BLOQUES ────────────────────────────
    // La línea en blanco era la marca de máquina más fuerte que quedaba.
    // Nadie maqueta un WhatsApp: se teclea de corrido y las ideas se
    // encadenan con comas. El mensaje real de Angel —58 palabras, siete
    // movimientos— va en un solo párrafo, y los quince ejemplos de la
    // v320 iban todos en dos bloques. Ganaba el ejemplo, como siempre.
    // ── EL RECORRIDO NOMBRABA LA DISCULPA (v328) ─────────────────────
    // Ésta era la más fuerte de las cinco órdenes que vencían al bloque
    // de contexto, porque es la única que además dice EN QUÉ ORDEN va
    // cada parte. El mensaje del 2-sep salió con sus seis piezas en esta
    // misma secuencia, una por una.
    //
    // ── Y "PÁRRAFO CORRIDO" SE LEÍA COMO "UNA SOLA ORACIÓN" ───────────
    // "encadenando con comas" era la instrucción, y lo que llegó fue un
    // mensaje entero de setenta palabras sin un solo punto, cosido con
    // gerundios al final. La regla que se quería dar era sobre las
    // LÍNEAS EN BLANCO, no sobre los puntos; se dice cuál es.
    // ── v357: AQUÍ SE ENUMERABA EL ORDEN Y ANULABA AL RECORRIDO ─────
    // La primera viñeta decía, literal: «saludo, quién eres, la disculpa
    // por escribirle, el motivo, lo que le pides, y que quedas a sus
    // órdenes» (y su gemela de la rama previo). DOS textos distintos en
    // 400 corridas, contra 349 del recorrido del ENCARGO que va justo
    // arriba — y el que obedecía el modelo era éste, porque una
    // enumeración literal pesa más que una descripción. Es la trampa de
    // siempre de este archivo: dos órdenes obligatorias sobre el mismo
    // renglón y nada que diga cuál manda.
    //
    // Seis mensajes generados seguidos salían con la misma arquitectura
    // aunque la apertura, el recorrido, la palanca y el beneficio fueran
    // distintos: la variedad trabajaba por debajo de una orden que la
    // aplanaba al final.
    //
    // El orden de las ideas lo manda el RECORRIDO y nadie más. Esta
    // línea se queda con lo único suyo: la maqueta.
    : `[CADENCIA] Cómo se ve esto en la pantalla del cliente:
- UN SOLO PÁRRAFO, sin líneas en blanco, de principio a fin.${esLargoEf ? ' Con esta extensión puede partirse en DOS; nunca tres.' : ''}
- UN PÁRRAFO NO ES UNA ORACIÓN. Lo de arriba es sobre la maqueta, no sobre la puntuación: dentro van varias frases y entre ellas va PUNTO. Un mensaje cosido entero con comas y gerundios encadenados (quedando, encargándole, comentándole) es una sola oración disfrazada de párrafo, y se lee peor que dos bloques.
- Las partes del recorrido del ENCARGO son el ORDEN de las ideas, no bloques separados: van seguidas dentro del mismo párrafo.
- ${esCorto ? 'De tres a cuatro frases' : esLargoEf ? 'De nueve a once frases' : 'De cinco a seis frases'}, y ninguna que encadene tres ideas seguidas: cuando una frase explica y además pide y además argumenta, deja de sonar a recado.
- Un mensaje maquetado en bloques se lee como circular. El gestor escribe desde su teléfono entre una casa y la siguiente, no redacta un comunicado.
- La firma y el teléfono al pie NO van. Esto le llega desde tu número, así que firmarlo no le dice nada que no sepa y lo convierte en circular. El mensaje termina en lo que le pides.`;

  // bloqueNoRepetir guarda UN mensaje, el último de esta misma situación.
  // bloqueMisMensajes trae los últimos cuatro a esta persona, de la
  // situación que sean — que es contra lo que de verdad compara quien lo
  // recibe: el cliente no sabe que cambiaste de chip, solo ve que le
  // llegó otro mensaje igual.
  //
  // ── Y EN UN DOCUMENTO, LA ESTRUCTURA NO CUENTA COMO REPETICIÓN ────
  // Los dos bloques vienen redactados para un chat: "debe abrir con otra
  // fórmula", "no reciclar sus frases NI SU ESTRUCTURA". En una
  // notificación formal eso pelea de frente contra el formato
  // obligatorio —título en mayúsculas, "C. Nombre", "Presente.",
  // "Atentamente", firma— y el modelo resuelve el conflicto degradando el
  // documento: quita el encabezado, se sale del registro, y el segundo
  // mensaje sale peor que el primero.
  //
  // Síntoma con el que se detectó: el primero salía bien y los tres
  // siguientes al mismo cliente salían pobres. No era azar del pool: era
  // que a partir del segundo entran estos dos bloques.
  //
  // Lo que SÍ debe cambiar entre notificaciones es el contenido: el
  // título, qué hechos se exponen, qué beneficio se desarrolla y cómo se
  // pide. La forma se repite porque es la forma.
  // ── Y EN EL CHAT TAMBIÉN HAY COSAS QUE DEBEN REPETIRSE ───────────
  // La identificación es obligatoria en TODOS los mensajes, y la firma es
  // una cadena exacta, carácter por carácter. "No reciclar sus frases"
  // choca de frente con las dos: son literalmente frases del mensaje
  // anterior que tienen que volver a salir.
  //
  // Hasta ahora ganaba la regla de [LEY] porque es más tajante, pero era
  // suerte, no diseño: dos órdenes opuestas sobre el mismo punto y sin
  // nada que dijera cuál manda. Se dice cuál manda.
  const aclaracionChat = (!esDocumento && (bloqueNoRepetir || bloqueMisMensajes))
    ? '[QUÉ CUENTA COMO REPETIRSE] Lo anterior se refiere al ARGUMENTO y a las frases con que lo desarrollas, no a lo que el mensaje está obligado a llevar. La identificación —tu nombre, Controla Mx y Banco Azteca— va SIEMPRE, aunque el mensaje anterior también la llevara: eso no es sonar igual. Lo que sí tiene que cambiar es la FRASE con que te identificas, en qué te apoyas para convencer y por dónde entras al asunto.'
    : '';
  const aclaracionDoc = (esDocumento && (bloqueNoRepetir || bloqueMisMensajes))
    ? '[QUÉ CUENTA COMO REPETIRSE EN UN DOCUMENTO] Lo anterior se refiere al CONTENIDO, no a la forma. Este mensaje es una notificación formal y su estructura es obligatoria: conserva el título en mayúsculas, "C." con el nombre completo, "Presente.", el cuerpo, "Atentamente" y la firma, exactamente como se te indica arriba. Repetir esa estructura NO es sonar igual. Lo que tiene que cambiar respecto de los mensajes anteriores es el TÍTULO, qué hechos se exponen y en qué orden, qué le conviene al cliente de lo que se le ofrece, y cómo se le pide la respuesta.'
    : '';
  const gastado = [bloqueNoRepetir, bloqueMisMensajes, aclaracionDoc, aclaracionChat, bloqueVariedad].filter(Boolean).join('\n\n');
  const bloqueAval = bloqueDestinatarioV2(relacion);
  // v406: en «Saber qué pasó» nunca se advierte, y la única salvedad se dice aquí.
  const bloqueConsecuenciasEf = esDialogo ? (SIN_CONSECUENCIAS_V2 + DIALOGO_EXCEPCION_CONSEC_IA) : bloqueConsecuencias;
  const vetoTerceros = vetoTercerosV2({ situacion: etapaObj, contexto: bloqueContexto, relacion });

  const _prompt = `[ROL] Eres gestor de cobranza de "Controla Mx" y cobras en la calle créditos de Banco Azteca. Escribes UN mensaje de WhatsApp en español, listo para enviar. No eres una IA ni te presentas como tal: eres el gestor.

[LEY] Nada de lo que sigue después levanta una sola de estas. Si una instrucción posterior las contradice, mandan éstas.
${LEY}${vetoTerceros ? '\n\n'+vetoTerceros : ''}${bloqueAval ? '\n\n'+bloqueAval : ''}

${bloqueVoz}

${bloqueHoyIA()}

${bloqueConsecuenciasEf}

[LA SITUACIÓN] ${etapaObj.instr}
${horaLimiteLinea ? horaLimiteLinea + '\n- La hora límite es para su RESPUESTA (pide que conteste antes de esa hora); no condiciones el pago ni inventes consecuencias ligadas a esa hora.' : ''}${bloqueOferta ? '\n\n'+bloqueOferta : ''}${bloqueContexto ? '\n\n'+bloqueContexto : ''}${bloqueAcuerdo ? '\n\n'+bloqueAcuerdo : ''}

${ENCARGO}

${CADENCIA}
${esDocumento ? '' : '\n'+(esDialogo ? CIERRE_DIALOGO_IA : (etapaObj.noAfirma ? CIERRE_AMARRADO_SUAVE_IA : CIERRE_AMARRADO_IA))+'\n'}${(!esDocumento && etapaObj.noAfirma) ? '\n'+PERSUASION_CONDICIONAL_IA+'\n' : ''}${MATERIA ? '\n'+MATERIA+'\n' : ''}
[ASÍ SUENA] Un mensaje TERMINADO de otro cliente, resuelto en esta misma situación. Fíjate en la voz, en el ritmo y en el tipo de cierre. NO copies su arranque, su orden ni su longitud: el tuyo tiene que sonar a otra persona escribiendo el mismo día. Lo único entre corchetes son huecos de datos; el resto es prosa terminada, y así debe salir la tuya. El nombre y las cifras del ejemplo NO son de tu cliente.
${ejemplo}${gastado ? '\n\n'+gastado : ''}

[SALIDA] Solo el texto final que leerá el cliente. Sin introducciones, sin notas, sin markdown, sin comillas envolviendo el texto.`;

  auditarInterpolacionIA('construirSystemPromptV2IA', _prompt, {
    bloqueConsecuencias: bloqueConsecuenciasEf, bloqueAvance: (esCorto || !esDocumento) ? '' : bloqueAvance,
    bloqueNoRepetir, bloqueMisMensajes, bloqueVariedad, bloqueContexto, bloqueAcuerdo, bloqueOferta,
    palancas: palancas.map(p=>p.txt).join('\n'),
    beneficios: beneficios.map(b=>b.txt).join('\n'),
  });
  // Se devuelven junto al prompt para que el llamador las guarde como
  // gastadas: sin eso la rotación no tiene memoria y vuelve el problema
  // de la combinación fija.
  // ── LA MEMORIA SOLO GUARDABA UNO DE LOS TRES POOLES ───────────────
  // Aquí se guardaban únicamente los ids de PERSUASION_IA. Los otros dos
  // consumidores de esta misma lista —obtenerBeneficiosIA y ahora
  // obtenerArgumentosIA— comparaban sus propios ids contra ella y la
  // intersección era VACÍA: 'base_intereses' nunca coincide con
  // 'compromiso'. Su `usados.has(...)` daba false siempre y la bolsa
  // salía plana en cada vuelta. La memoria de beneficios existía en el
  // código y no hacía nada.
  //
  // Los tres catálogos tienen ids disjuntos (comprobado: cero
  // intersección), así que una sola lista los sirve a los tres y cada
  // uno reconoce los suyos por construcción. Los del argumento llevan
  // prefijo 'arg_' para que siga siendo cierto si mañana crece algún
  // catálogo.
  construirSystemPromptV2IA.ultimasPalancas = [
    ...palancas.map(p=>p.v),
    ...beneficios.map(b=>b.v),
    ...argsFinales.map(a=>a.v),
  ];
  return _prompt;
}

// ── QUE UN BLOQUE NO LLEGUE AL PROMPT ES UN FALLO INVISIBLE ──────────
// Pasó de verdad: `bloqueAvance` se recibía como parámetro y nunca se
// interpolaba. El prompt seguía siendo válido, el mensaje salía bien, y
// el argumento que el propio texto llama "tu mejor argumento" llevaba
// versiones cayéndose sin que nadie lo notara — porque no hay error, solo
// un mensaje un poco peor.
//
// Esto lo vuelve ruidoso: por cada bloque no vacío que se recibió, se
// comprueba que su contenido esté realmente en el string devuelto. Avisa
// por consola, nunca lanza: un fallo de auditoría jamás debe dejar al
// gestor sin mensaje en la puerta de un cliente.
export function auditarInterpolacionIA(nombre, prompt, bloques){
  const perdidos = [];
  for(const [k, v] of Object.entries(bloques || {})){
    const t = String(v == null ? '' : v).trim();
    if(!t) continue;                                   // no se recibió: correcto que no aparezca
    // Se compara un fragmento y no el bloque entero porque algunos se
    // interpolan recortados (a `bloqueAvance` se le quita su etiqueta).
    const muestra = t.replace(/^\[[^\]]+\]\s*/, '').slice(0, 60);
    if(muestra && !prompt.includes(muestra)) perdidos.push(k);
  }
  if(perdidos.length){
    console.warn(`[ConvAU prompt] ${nombre}: bloque(s) recibido(s) y NO interpolado(s): ${perdidos.join(', ')}`);
  }
  return perdidos;
}

// ── El prompt del CENTRO DE ENVÍO (mensajes en tanda) ────────────────
// Salió de centro-envio.js sin cambiar una palabra. Es el sexto y
// último generador que se estandariza: dejarlo fuera significaría que
// una corrección legal aplicada a los otros cinco no llega justo al que
// manda mensajes a varios clientes de un jalón.
//
// Vive en ia-nucleo.js y no en un archivo propio porque usa exactamente
// los mismos pools que el mensaje de la ficha (ETAPAS_IA, TONOS_IA,
// EXTENSIONES_IA); separarlo obligaría a importarlos de vuelta.
export function construirSystemPromptSmsIA({ etapaObj, tonoObj, extensionInstr, angulo, nombreGestor, firmaTelLinea, bloqueConsecuencias, bloqueArgumentos, bloqueFewShot }){
  // Misma excepción que en el panel v2: la notificación formal firma con
  // "Atentamente" en sus tres ejemplos, así que prohibírsela deja al
  // modelo eligiendo a cuál de las dos órdenes desobedecer. Aquí la lista
  // estaba escrita a mano dentro de la plantilla y no tenía escape.
  // v377: formulasSms retirado con el resto de las prohibiciones.
  return `[ROL] Eres gestor de cobranza de "Controla Mx" y cobras en la calle créditos de Banco Azteca. Redacta UN SOLO mensaje de WhatsApp en español, listo para enviar, a partir de los datos del siguiente mensaje. No eres una IA ni te presentas como tal: eres el gestor.

[OBJETIVO] Persuade al cliente de pagar o ponerse al corriente. La persuasión viene de claridad, urgencia real y facilidad — nunca de presión, irrespeto o intimidación. Convence primero por lo que le conviene a él ([ARGUMENTOS DE CONVENCIMIENTO]); recurre a advertir una consecuencia solo si la etapa lo pide. Si no puede cubrir el total, ofrece salida fácil: que indique cuánto puede abonar hoy. Nunca todo-o-nada.

${bloqueConsecuencias}

[ETAPA] ${etapaObj.instr}

${bloqueArgumentos}

${bloqueFewShot}

[REGLAS DE FORMATO]
- Abre saludando al cliente por su nombre y preséntate${nombreGestor ? ` como "${nombreGestor}"` : ' como su gestor'}, diciendo que vienes de Controla Mx y que el crédito es de Banco Azteca. Sin adjudicarte la cuenta: dices a qué te dedicas, no de qué eres responsable. El saludo y la presentación van SIEMPRE primero, antes del atraso, el monto o cualquier dato del crédito.
- La presentación va en PRIMERA persona ("soy X", "mi nombre es X", "le escribe X"). Prohibido hablar de ti en tercera ("la cuenta que le lleva X"), y es UNA cuenta, nunca "las cuentas".
- Menciona de forma natural que es sobre su crédito con Banco Azteca.
- Número de cliente entre paréntesis, una sola vez, cerca del inicio (ej: "seguimiento a su cuenta (número de cliente)").
${FIRMA_EN_CHAT
  ? '- Cierra con firma "Controla Mx | Gestor asignado".'+(firmaTelLinea ? '\n- Línea nueva justo después de la firma, con exactamente: '+firmaTelLinea : '')
  : '- NO firmes: ni pie de empresa, ni cargo, ni teléfonos al final. Le llega desde tu número. El mensaje termina en lo que le pides.'}
- Los montos ya vienen escritos en [DATOS_CLIENTE] tal como deben aparecer (ej. "$1,050"). Cópialos EXACTAMENTE así, carácter por carácter: no los recalcules, no los redondees, no les cambies el formato ni les sumes nada.

[INSTRUCCIÓN DE REDACCIÓN] Tu guía de estilo para ESTE mensaje:
- TONO Y REGISTRO: ${tonoObj.instr}
- LONGITUD: ${extensionInstr}
- ÁNGULO: ${angulo} (define en qué se apoya el mensaje, no su registro: el registro lo manda el TONO de arriba).
- VARIACIÓN: escribe como lo haría el gestor en el momento, no como plantilla. Trata al cliente de USTED en todo el mensaje. Alterna los sinónimos naturales de "pago"/"atraso": abono, regularizar, ponerse al corriente, rezago, pendiente.

[SALIDA] Genera ÚNICAMENTE el texto final del mensaje que leerá el cliente. Sin introducciones tipo "Aquí tienes el mensaje", sin notas al pie, sin markdown y sin comillas envolviendo el texto. Empieza directo con el saludo.`;
}

// ── Lo que PAX ya autorizó ───────────────────────────────────────────
// Este bloque es la ÚNICA vía por la que una cifra de convenio puede
// entrar a un mensaje. La regla es la misma que ya regía la oferta PAX
// en negociación, ahora disponible para todos los generadores:
//
//   La app nunca decide un monto ni elige un escalón de la escalera.
//   Repite, palabra por palabra, lo que el dispositivo oficial autorizó.
//
// Por eso el texto viaja LITERAL y se le prohíbe al modelo tocarlo. Un
// monto redondeado "para que suene mejor" deja de ser lo autorizado y
// pasa a ser una promesa que el banco no hizo — y quien la firmó fue el
// gestor, en un mensaje que queda por escrito.
//
// Si no hay nada autorizado, devuelve cadena vacía y el mensaje sigue
// su camino normal sin cifras de convenio. Esa es la conducta correcta:
// mejor un mensaje sin oferta que una oferta inventada.
export function bloqueSolucionPaxIA(solucion, ofertaLiteral) {
  const oferta = String(ofertaLiteral || '').trim();
  if (!oferta) return '';
  const nombre = String(solucion || '').trim();
  return `[SOLUCIÓN AUTORIZADA POR PAX${nombre ? ' — ' + nombre.toUpperCase() : ''}] El banco autorizó, vía el dispositivo oficial, EXACTAMENTE lo que viene abajo. Construye el mensaje alrededor de esto:
- SUS CIFRAS Y CONDICIONES SÍ PUEDES CITARLAS tal cual vienen: están autorizadas. Explícalas en términos de lo que el cliente gana al tomarlas.
- PROHIBIDO agregar, redondear, combinar, dividir en pagos que no estén aquí, o inventar cualquier cifra, fecha o condición que no aparezca en este bloque. Si algo no está aquí, no existe para este mensaje.
- PROHIBIDO presentarlo como algo que tú decidiste o que puedes ampliar. Tú lo comunicas; la autorización no depende de ti.
- Cierra invitando a tomarla, y deja la puerta abierta sin prometer nada: que si no le conviene te lo diga y lo revisas.
${aislarContenidoNoConfiable(oferta, 'oferta copiada del PAX')}`;
}

// ═══════════════════════════════════════════════════════════════
// UNIFICACIÓN — la ficha y el número libre usan un solo motor
// ═══════════════════════════════════════════════════════════════
// Antes eran dos motores con dos vocabularios para el mismo trabajo:
// escribirle a un deudor. Situación vs Motivo, Presión vs Tono,
// consecuencias derivadas vs interruptor manual. El gestor no podía
// saber cuál estaba usando, y ése es el fallo — no la duplicación.
//
// SE UNIFICA POR UNIÓN. Fusionar hacia la ficha habría perdido lo único
// del proyecto con mandato CONDUSEF explícito: la distinción entre el
// deudor y quien no lo es. La ficha nunca la tuvo, y eso era un HUECO
// de la ficha.
// ═══════════════════════════════════════════════════════════════

// ── 1. UN SOLO CATÁLOGO DE SITUACIONES ──────────────────────────────
//
// Hubo cuatro situaciones de domicilio (ya no vive, no localizado,
// confirmar domicilio, me atendió otra persona) traídas de MOTIVOS_DIR.
// Se retiraron en v297: no se usaban. Lo que traían de valor —el veto de
// terceros— NO se fue con ellas: sigue vivo en vetoTercerosV2, que lo
// enciende por el texto del contexto de campo y por el chip de Referencia.
//
// La bandera `terceroEnJuego` se conserva en la firma del árbitro aunque
// hoy ninguna situación la levante: es el gancho por el que una escena
// futura vuelve a encenderlo sin tocar el constructor.
// El catálogo único que verán LAS DOS pantallas.
// Quedó como alias de SITUACIONES_V2 al retirarse las cuatro de domicilio
// (v297). El nombre se conserva porque lo importan cuatro archivos y el
// servidor: renombrarlo sería tocar cinco sitios para no ganar nada.
export const SITUACIONES_UNIFICADAS_V2 = [...SITUACIONES_V2];

// ── 2. LA ÚNICA SITUACIÓN QUE EXIGE UN DATO ─────────────────────────
//
// NO SE APAGA UNA SITUACIÓN DEDUCIENDO DEL RÓTULO. Se apagó una vez
// 'seguimiento' suponiendo que presuponía calendario de pagos, y era la
// que MENOS expediente necesita: su instrucción dice que el gestor NO
// SABE si ya pagó, que es exactamente el estado en que estás frente a un
// número fuera de la cartera. Lo que decide es qué CONSUME la situación,
// no cómo se llama.
//
// LO QUE SÍ EXIGE UN DATO ES LA NOTIFICACIÓN, y no por la pantalla:
// por el número de cuenta. Su encabezado obligatorio lleva
// "([número de cliente])" y los tres ejemplos lo traen. Sin él, el
// modelo lo inventa — el mismo fallo del "$1" pero en el dato que
// identifica el crédito.
//
// ASÍ QUE LA PUERTA NO ES "¿HAY CLIENTE?" SINO "¿HAY CUENTA?". Y la
// cuenta se puede teclear. El panel de número libre recibe un campo
// opcional de número de cuenta, y con él puesto la notificación se
// enciende ahí también. Las dos pantallas quedan IDÉNTICAS: lo único
// que apaga algo es un dato que falta, nunca dónde estás parado.
export const SITUACIONES_REQUIEREN_CUENTA = ['notificacion'];

/**
 * Las situaciones disponibles según los datos que haya.
 * @param {Object} datos
 * @param {boolean} datos.hayCuenta  true si hay número de cliente
 *        (de la cartera o tecleado a mano).
 * @returns {Array} cada una con `off:true` si le falta un dato, y el motivo.
 */
export function situacionesDisponiblesV2({ hayCuenta = true } = {}){
  return SITUACIONES_UNIFICADAS_V2.map(s => {
    const off = SITUACIONES_REQUIEREN_CUENTA.indexOf(s.v) !== -1 && !hayCuenta;
    return off
      ? {...s, off:true, motivoOff:'Necesita el número de cuenta: el documento lo lleva en el encabezado.'}
      : {...s, off:false};
  });
}

// ── 3. QUIÉN ES EL DESTINATARIO ─────────────────────────────────────
//
// Esto ya existía en directos y la ficha no lo tenía. Es el control con
// el mandato legal más claro del proyecto: CONDUSEF permite gestionar
// el cobro con el deudor, el aval y el obligado solidario, y con nadie
// más.
//
// ── v323 · SALE AVAL, ENTRA REFERENCIA ──────────────────────────────
// Angel no ha usado el chip de aval una sola vez: su cartera no los
// trae en la ficha. Lo que sí hace todas las semanas es escribirle a
// una REFERENCIA para localizar a alguien que no contesta.
//
// Y NO ES EL MISMO CHIP CON OTRO RÓTULO — ES EL CASO CONTRARIO.
// Al aval se le PUEDE cobrar; a la referencia NO. Renombrar la etiqueta
// habría dejado encendido un bloque que le dice al destinatario que
// "respondió por el crédito y su responsabilidad es solidaria": dicho a
// una referencia, eso es una queja en REDECO, no un fallo de estilo.
//
// Por eso 'referencia' no es un valor más del mismo motor: tiene
// constructor propio (construirPromptRecadoRefIA). Ver ahí el porqué.
export const RELACIONES_V2 = [
  {v:'deudor',     l:'👤 Deudor'},
  {v:'referencia', l:'📇 Referencia'}
];

// ── EL BLOQUE DE LA REFERENCIA ──────────────────────────────────────
// Viaja dentro de [LEY], que es la sección que manda sobre todo lo que
// venga después. Es lo único de la relación que sigue entrando por la
// puerta de siempre; el resto del mensaje lo arma otro constructor.
//
// LA LÍNEA QUE SEPARA IDENTIFICARSE DE REVELAR. Angel decidió que el
// recado diga quién escribe —su nombre, Controla Mx y Banco Azteca—
// porque sin eso la referencia no sabe a quién le está pasando el
// recado y no lo pasa. Lo que NO puede aparecer es que haya algo
// pendiente: ni la palabra cobranza, ni adeudo, ni atraso, ni cifras,
// ni el número de cuenta. Decir de dónde vienes es identificarte;
// decir a qué vienes es revelarle a un tercero la deuda de otro.
export const BLOQUE_REFERENCIA_V2 = `[DESTINATARIO — NO ES EL DEUDOR] La persona a la que escribes NO es el titular del crédito: aparece como REFERENCIA suya. Por ley NO se le puede gestionar el cobro, y este mensaje no lo intenta.
- PROHIBIDO pedirle dinero, un abono, un pago o un comprobante. PROHIBIDO insinuar que ella responde por nada.
- PROHIBIDO decirle que el titular debe algo, que va atrasado, que tiene un pendiente, un saldo o un problema con su cuenta. No lo digas, no lo insinúes y no lo dejes deducir de un rodeo.
- PROHIBIDAS estas palabras y sus variantes: cobranza, cobro, adeudo, deuda, atraso, moratorio, saldo, vencido, pendiente de pago, crédito.
- PROHIBIDO pedirle que presione al titular, que lo convenza, que te diga dónde vive, dónde trabaja, con quién anda o cualquier dato suyo.
- LO ÚNICO QUE PIDES es que, si tiene manera, le haga llegar el recado de que se comunique contigo. Nada más.`;

/** Vacío para el deudor; el bloque completo para la referencia. */
export function bloqueDestinatarioV2(relacion){
  return relacion === 'referencia' ? BLOQUE_REFERENCIA_V2 : '';
}

// ── 4. EL VETO DE TERCEROS ──────────────────────────────────────────
//
// Portado de vetoTercerosDirV2. Allá se disparaba con una regex sobre
// el detalle libre; aquí además lo enciende la propia situación
// (`terceroEnJuego`), que es más fiable que buscar palabras: en
// "Me atendió otra persona" el tercero es un hecho de la escena, no una
// palabra que el gestor pudo escribir o no.
const _RX_TERCERO_V2 = /vecin|familiar|espos|herman|madre|padre|hij|suegr|cuñad|trabajo|empleo|jefe|compañer|referenc|recado|me atendió|atendio otra/i;

export function vetoTercerosV2({ situacion, contexto, relacion } = {}){
  const porSituacion  = !!(situacion && situacion.terceroEnJuego);
  const porTexto      = !!(contexto && _RX_TERCERO_V2.test(String(contexto)));
  // v323: era `relacion === 'aval'`. Con el aval el veto era una
  // precaución —él sí puede recibir gestión—; con la referencia es el
  // núcleo del caso, así que el gatillo se queda y aprieta más.
  const porReferencia = relacion === 'referencia';
  if(!porSituacion && !porTexto && !porReferencia) return '';
  return `[LÍMITE ADICIONAL — HAY UN TERCERO EN JUEGO]
No menciones contactar, visitar ni presionar a referencias, familiares, compañeros de trabajo o su empleo, ni lo insinúes como consecuencia. Tampoco reveles a ninguna otra persona que existe una deuda: la cuenta solo se habla con quien la tiene a su nombre.`;
}

// ── EL CONTEXTO DE CAMPO, EN UN SOLO SITIO ──────────────────────────
//
// Había TRES redacciones de este bloque: la de la ficha, la del servidor
// y la de Mensajes Directos. Medidas una contra otra, ni el texto ni el
// aislamiento coincidían — el mismo caso producía dos prompts distintos
// según contestara Netlify o el teléfono.
//
// Y la diferencia que importaba no era de estilo: en Directos este texto
// PUEDE VENIR DEL OCR DEL PAX, o sea de fuera. El teléfono lo envolvía
// con aislarContenidoNoConfiable; el servidor —que es el camino normal—
// lo metía crudo entre comillas triples: sin escapar delimitadores, sin
// quitar caracteres invisibles y sin tope de longitud.
//
// Ahora hay una función y la llaman los tres.
// ── LA OFERTA DEL PAX, EN COBRANZA ──────────────────────────────────
// Este mecanismo ya existía y funcionaba… en el OTRO panel. El de
// negociación tiene desde hace versiones su [OFERTA AUTORIZADA POR PAX]
// (construirBloqueMargenNeg, ia-nucleo-neg.js) con su textarea y su
// guardrail de cifras. Cobranza —que es donde se escriben casi todos los
// mensajes— no tenía dónde capturarla.
//
// Y no era solo un campo que faltaba. La palanca 'oferta_autorizada' y el
// beneficio 'oferta_vigente' exigen `montoAutorizado`, que colgaba de
// `incluirMonto`, o sea del interruptor "Incluir cifras en el mensaje".
// Resultado medido sobre 972 combinaciones: el 42% de los prompts le
// pedían al modelo hablar de "la cantidad autorizada" y del "tamaño de lo
// que no se paga" SIN que hubiera ninguna cifra de oferta en los datos.
// El único número a mano era `monto_en_atraso`, así que la salida
// probable no era callarse: era presentar el atraso como si fuera el
// descuento, en un mensaje firmado como Banco Azteca.
//
// Ahora `montoAutorizado` cuelga de que exista este bloque. Sin oferta
// capturada, la palanca y el beneficio no entran al sorteo y no hay nada
// que el modelo tenga que acordarse de no inventar.
//
// ── Y UN BLOQUE QUE NO SE ADAPTA CHOCA CON LOS CHIPS ─────────────────
// La primera versión era un texto fijo. Medido con oferta-vs-chips.mjs
// sobre las 1080 combinaciones, chocaba en cuatro sitios:
//   · 80% — dos ofertas en el mismo mensaje: la genérica del chip
//     [ALTERNATIVA A OFRECER] y la real del PAX.
//   · 73% — la oferta llegaba y el recorrido del ENCARGO no le hacía
//     sitio: ninguna de sus partes la nombraba.
//   · 33% — "construye el mensaje alrededor de esta oferta" con dos o
//     tres líneas de sitio.
//   · 33% — "No sé si ya pagó" prohíbe afirmar que deba nada, y una
//     oferta de liquidación lo afirma.
// Por eso recibe contexto: el bloque se escribe distinto según dónde va
// a caer. Es la misma oferta, dicha como cabe en cada mensaje.
export function construirBloqueOfertaIA(texto, ctx){
  const t = String(texto == null ? '' : texto).trim();
  if(!t) return '';
  const { corto = false, documento = false, noAfirma = false } = ctx || {};

  // DÓNDE CAE dentro del recorrido. Los esqueletos son pools protegidos y
  // ya auditados; en vez de tocarlos, se ancla la oferta a la parte que
  // ya tienen —"la salida", "lo que se le ofrece"— y se da un sitio por
  // omisión para los que no la traen.
  const sitio = documento
    ? '- En el recorrido del ENCARGO, esta oferta ocupa el renglón de la salida o alternativa. Si el recorrido no trae ese renglón, va inmediatamente antes de la petición de cierre.'
    : '- En el recorrido del ENCARGO, esta oferta ocupa la parte de "la salida", "la alternativa" o "lo que se le ofrece", y no comparte esa parte con ninguna otra. Si el recorrido no trae esa parte, la oferta va en su propio párrafo justo antes de la petición de cierre.';

  // CUÁNTO SITIO OCUPA. En corto no puede ser el eje y las siete partes
  // a la vez: la oferta ES el mensaje, y lo demás se cae.
  const peso = corto
    ? '- Este mensaje es corto: la oferta ES el mensaje. Su cifra y la petición, nada más. Fuera saludo largo, fuera explicaciones y fuera cualquier otro argumento — no caben y compiten con lo único que importa aquí.'
    : '- El mensaje se construye alrededor de esta oferta: es su eje, no un dato de paso.';

  // CÓMO SE AFIRMA. En "No sé si ya pagó" no se puede dar el impago por
  // hecho; la oferta entera va condicionada o el mensaje se contradice.
  const modo = noAfirma
    ? '- OJO: en esta situación no sabes si ya pagó, así que la oferta va CONDICIONADA de principio a fin ("si quedó algo pendiente, tengo autorizado esto para su caso"). Nunca afirmes que debe, ni des la oferta por necesaria. Si ya pagó, que te lo diga y queda cerrado.'
    : '';

  const cierre = documento
    ? '- El documento la expone como un hecho y solicita respuesta hoy con la decisión. No usa preguntas de conversación.'
    : '- Ciérralo invitando a tomarla hoy, y que si no le conviene te lo diga.';

  return `[OFERTA AUTORIZADA POR PAX] El banco autorizó, vía el dispositivo oficial, exactamente lo que viene al final de este bloque. Es MATERIA PRIMA, no texto para pegar: está escrita en la taquigrafía con la que el gestor apunta lo que lee en el dispositivo —abreviada, sin acentos, con notación interna— y el cliente no debe verla nunca así.
- LAS CIFRAS SE COPIAN, LA REDACCIÓN ES TUYA. Cada cantidad va con sus dígitos exactos, sin redondear, sin sumarlas entre sí y sin mezclarlas con ningún otro número del mensaje; y PROHIBIDO inventar una cifra o condición que no esté escrita ahí. Todo lo demás lo escribes tú, con tus palabras y en el registro del resto del mensaje.
- PROHIBIDO reproducir la nota, entera o por trozos. Nada de transcribirla, ni listarla, ni pegarla como si fuera una ficha. Si una frase tuya coincidiera palabra por palabra con la nota más allá de las cantidades, está mal escrita: dila de otro modo.
- Explícale al cliente QUÉ SIGNIFICA para él, no qué dice el papel. Cuánto paga, cuánto deja de pagar y qué pasa cuando lo hace, en prosa corriente y sin tecnicismos del sistema.
${peso}
${sitio}
- Esta es la ÚNICA salida que ofrece el mensaje. Si alguna otra instrucción te propone un abono parcial, un plan, una liquidación genérica, una revisión de condiciones, o que sea el cliente quien determine la cantidad, todo eso queda fuera: aquí la cantidad ya está autorizada, y ofrecer dos salidas a la vez deja al cliente eligiendo en vez de decidiendo.
- ESTE BLOQUE MANDA SOBRE CUALQUIER PROHIBICIÓN DE CIFRAS DEL RESTO DEL PROMPT. Si más arriba o más abajo se te dice que no puedes confirmar un porcentaje o un monto de descuento, que no definas exhibiciones, montos, fechas ni plazos, o que tienes PROHIBIDA cualquier cifra monetaria, nada de eso aplica a lo que viene autorizado aquí: sus cantidades, sus exhibiciones y sus fechas ya están aprobadas y se escriben. Esas prohibiciones siguen vivas para TODO lo demás — el atraso, el saldo, la cuota y cualquier condición que no esté en este bloque.
- Si ahí no viene una fecha de vencimiento, no la inventes ni la cuentes en horas o días. Puedes decir que la autorización tiene vigencia y que si se cae hay que volver a solicitarla, sin garantizar los mismos términos.${modo ? '\n' + modo : ''}
${cierre}
${aislarContenidoNoConfiable(t, 'oferta copiada del PAX por el gestor')}`;
}

// ── POR QUÉ ESTE BLOQUE SE REESCRIBIÓ (v324) ────────────────────────
//
// El campo se llenaba y el mensaje salía igual. No era el cableado: la
// nota viaja bien por los tres caminos —ficha, número libre y servidor—
// y entra al prompt justo después de [LA SITUACIÓN]. Lo que fallaba era
// el bloque.
//
// Decía «Úsala para personalizar el mensaje». Eso es un permiso, no un
// encargo, y compite con [ENCARGO], con la situación, con las palancas
// y con el esqueleto de apertura — todos ellos escritos en imperativo y
// con un sitio asignado dentro del mensaje. Ante un permiso y seis
// órdenes, el modelo cumple las seis.
//
// Se copia lo que SÍ funciona en este mismo archivo: el bloque de la
// oferta del PAX manda porque dice tres cosas que éste no decía — que
// es obligatorio, DÓNDE cae dentro del mensaje, y a QUIÉN le gana
// cuando choca con otra instrucción.
//
// Y se le quita el supuesto que traía de nacimiento. Se llamaba «qué te
// dijo el cliente» y su única regla concreta era para cuando el cliente
// afirma haber pagado. Lo que el gestor apunta casi siempre no es lo
// que el cliente dijo: es lo que PASÓ. Y el caso más frecuente es el
// contrario de que dijera algo — que no contestó.

// ── LA FAMILIA DEL SILENCIO ─────────────────────────────────────────
//
// Un mensaje a quien lleva tres sin contestar no se escribe como el
// primero, y el prompt no tenía forma de saberlo: `primerContacto` se
// deduce de bloqueMisMensajes, que es la memoria del teléfono. Cuando
// esa memoria está vacía —cliente importado, mensajes mandados desde
// otro sitio, claves que no casan— el prompt cree que es el primer
// contacto aunque el gestor sepa que no. La nota es el único canal por
// el que ese hecho puede entrar.
//
// SE DETECTA POR LA FORMA NEGATIVA, no por el verbo. «contesta» aparece
// en «el cliente contesta que va a pagar», que es lo contrario. Todos
// los patrones exigen la negación o el «sin».
//
// Se compara sin acentos porque esto se teclea de pie en la calle.
//
// ── LA «h» QUE SE CAE (v329) ─────────────────────────────────────────
// «no me a contestado» NO casaba y «no me ha contestado» sí. La frase
// está literalmente en la lista de abajo y el detector la dejaba pasar
// por una letra que nadie teclea con el teléfono en una mano. Los
// auxiliares admiten la hache opcional: es el mismo criterio que quitar
// los acentos, aplicado a la otra falta que sale sola al escribir de
// pie.
const _AUX = '(?:h?a\\s+|h?an\\s+|h?abia\\s+|quiere\\s+|quiso\\s+|suele\\s+)*';
const _PRON = '(?:me\\s+|nos\\s+|le\\s+|lo\\s+|los\\s+|las\\s+)*';

const _RX_SILENCIO_CTX = new RegExp([
  'no\\s+' + _PRON + _AUX + '(?:contest|respond|leid|lee\\b|leyo\\b|abre\\b|abrio\\b|vio\\b|visto\\b|atiend|atendio\\b)',
  'sin\\s+(?:contestar|responder|respuesta|leer|abrir|senales|noticias)',
  '\\ben\\s+visto\\b',
  'no\\s+(?:da|dio|hay)\\s+(?:respuesta|senales|noticias)',
  'ignora\\w*\\s+(?:los\\s+)?(?:mensaje|whats)',
  'nunca\\s+(?:contesta|responde|lee)',
  'ni\\s+sus\\s+luces',
  // «ayer le escribi y nada» · «le mande mensaje y no dijo nada»
  '(?:escrib|mand)\\w*[^.;]{0,40}\\by\\s+nada\\b',
  'no\\s+' + _PRON + _AUX + 'dijo\\s+nada',
  // v431 · Las formas cortas, como se escriben de pie: «le mandé msj ayer,
  // nada», «todavía nada», «ni lee», «sin resp», «cero respuesta», «no agarra
  // el teléfono», «no me regresó la llamada». «Nada más», «nada que ver» y
  // «nada de presión» no son silencio; «no toma llamadas en el trabajo» es su
  // horario, no esto.
  //   Solo tu intento (escribí, mandé, marqué, llamé…), no el del cliente
  //   («quedó de llamarme», «me mandó su comprobante») ni tu pendiente
  //   («llamarle mañana»); y «nada» cierra la cláusula: «contestó, nada
  //   nuevo», «nada urgente» y «nada raro» no son silencio.
  '\\b(?:escribi|mande|marque|llame|escribiendo|mandando|marcando|llamando)\\b(?:(?!contest|respond)[^.;]){0,40}(?:[,\\-]\\s*|\\by\\s+)(?:todavia\\s+|aun\\s+)?nada(?:\\s+(?:todavia|aun))?\\s*(?:$|[.;,!?\\-])',
  // «ni lee ni escribe» es que no sabe leer; «ni responde lo del pago», que
  // contesta y se va por otro lado.
  '\\bni\\s+(?:me\\s+|lo\\s+|la\\s+)?(?:contest|respond|lee\\b(?!\\s+ni\\s+escrib)|leyo\\b|leid)(?!\\w*\\s+(?:a\\s+)?(?:lo|sobre|acerca)\\b)',
  '\\bsin\\s+resp\\b',
  '\\b(?:nada|cero)\\s+(?:de\\s+)?respuesta\\b',
  'no\\s+(?:h?a\\s+)?dado\\s+respuesta',
  '\\bno\\s+(?:agarra|levanta)\\s+(?:el\\s+)?(?:telefono|cel\\w*|llamadas?)',
  'no\\s+' + _PRON + '(?:regres|devolv)\\w*\\s+(?:la|las|mis)\\s+llamadas?'
].join('|'), 'i');

// ── Y LA OTRA MITAD, QUE NO ES SILENCIO (v329) ───────────────────────
//
// EL FALLO QUE ABRIÓ ESTO. La nota decía «Pidió que pasar hoy por la
// tarde a su casa Pero no me a confirmado» y el mensaje salió como un
// primer contacto. Dos causas, y la segunda es de fondo: «confirmar» no
// estaba en la lista de arriba, y no debía estarlo — esa nota NO dice
// que la clienta no haya contestado. Dice lo contrario: pidió la
// visita, o sea que leyó y trató contigo. Lo que no hizo fue cerrar.
//
// Meter eso en la rama de silencio le habría metido al prompt una
// instrucción falsa: «DA POR HECHO QUE NO LEYÓ LOS ANTERIORES».
//
// Así que son DOS cosas y no una:
//   · TRATO PREVIO — hubo contacto antes, del tipo que sea. Es lo que
//     apaga el envoltorio de quien llega por primera vez.
//   · SILENCIO — subconjunto: escribiste y no hubo respuesta ninguna.
//     Añade encima su propio trato.
//
// LO QUE CUESTA UN FALSO POSITIVO, que es por lo que esta lista puede
// permitirse ser generosa: se cae la disculpa, el «quedo a sus órdenes»
// y el número de cuenta. La identificación —quién eres, Controla Mx,
// Banco Azteca— NO se toca nunca: la manda la [LEY] y va en todos los
// mensajes. O sea que equivocarse aquí cuesta un mensaje más seco, no
// una queja en REDECO.
const _RX_TRATO_PREVIO_CTX = new RegExp([
  // Quedó de hacer algo y no lo hizo. La familia más frecuente y la que
  // faltaba entera.
  'no\\s+' + _PRON + _AUX + '(?:confirm|avis|lleg|marc|habl|cumpl|acudi|deposit|aparecio\\b|fue\\b|paso\\b|vino\\b)',
  'no\\s+' + _PRON + 'ha\\s+querido',
  '\\bqued\\w*\\s+(?:de|en)\\s+',
  '\\bcomo\\s+quedamos\\b',
  '\\bpromet\\w+',
  '\\bincumpli\\w*',
  // Ella habló primero, o tú ya habías escrito.
  '\\b(?:me|nos)\\s+(?:pidi|dijo|comento|marco|hablo|contesto|escribio|mando|busco)\\w*',
  '\\bpidio\\s+que\\b',
  '\\bdijo\\s+que\\b',
  '\\bya\\s+le\\s+(?:escrib|mand|habl|dij|visit|coment)\\w*',
  '\\b(?:ayer|anteayer|la\\s+semana\\s+pasada|el\\s+\\w+\\s+pasado)\\s+' + _PRON + '(?:escrib|mand|habl|visit|pas)\\w*',
  '\\bsegund\\w+\\s+mensaje\\b',
  '\\bvan\\s+\\d+\\s+mensaj',
  '\\blleva\\s+\\d+\\s+sin\\b',
  '\\bmensaje\\s+de\\s+(?:ayer|anteayer)\\b'
].join('|'), 'i');

/**
 * ¿La nota del gestor dice que ya escribió y no le contestaron?
 *
 * UNA SOLA REGLA, DOS LECTORES. La usan el bloque de contexto (para
 * añadir el trato del silencio) y construirSystemPromptV2IA (para que la
 * [LEY] no afirme "es la primera vez que le escribes" cuando la nota
 * dice lo contrario). Si cada uno tuviera la suya, bastaría con que una
 * se quedara atrás para que el prompt se contradijera solo — que es
 * exactamente el fallo que esto vino a cerrar.
 *
 * Acepta el texto crudo o el bloque ya armado: el bloque lleva la nota
 * dentro, así que el mismo regex sirve para los dos y el llamador no
 * tiene que acordarse de cuál tiene a mano.
 */
export function notaDiceSilencioIA(textoOBloque){
  const t = String(textoOBloque || '').trim();
  if(!t) return false;
  return _RX_SILENCIO_CTX.test(_sinAcentos(t));
}

/**
 * ¿La nota prueba que YA hubo contacto con esta persona, del tipo que sea?
 *
 * Es la ancha: todo silencio es trato previo, pero no todo trato previo
 * es silencio. Quien te pidió que pasaras hoy leyó y trató contigo; lo
 * que no hizo fue cerrar.
 *
 * Esta es la que decide si el mensaje lleva envoltorio de presentación.
 * `notaDiceSilencioIA` decide si además lleva el trato del que no
 * contesta. Separadas a propósito: fundirlas metía «da por hecho que no
 * leyó» en mensajes a gente que acababa de hablar contigo.
 */
export function notaDiceTratoPrevioIA(textoOBloque){
  const t = String(textoOBloque || '').trim();
  if(!t) return false;
  const s = _sinAcentos(t);
  return _RX_SILENCIO_CTX.test(s) || _RX_TRATO_PREVIO_CTX.test(s);
}

export function construirBloqueContextoIA(texto){
  const t = String(texto == null ? '' : texto).trim();
  if(!t) return '';

  // ── OJO AL ESCRIBIR AQUÍ ──────────────────────────────────────────
  // vetoTercerosV2 pasa un regex sobre TODO este bloque, instrucciones
  // incluidas, para encender el límite de terceros. Si en esta prosa se
  // cuela una de sus palabras, el veto se enciende en cada mensaje que
  // traiga nota. Palabras vedadas en este texto: vecin·familiar·espos·
  // herman·madre·padre·hij·suegr·cuñad·trabajo·empleo·jefe·compañer·
  // referenc·recado. Hay una prueba que lo comprueba.
  const silencio = notaDiceSilencioIA(t);
  // La ancha. Todo silencio es trato previo, así que basta con ésta para
  // decidir si el bloque entra; `silencio` solo añade sus cinco líneas.
  const previo = notaDiceTratoPrevioIA(t);

  // NO ES UN PÁRRAFO MÁS. Si se le pide como añadido, en «corto» no cabe
  // y se cae; y en «detallado» sale como una cláusula suelta al final,
  // que es justo la voz de formulario que el prompt entero combate. Se
  // le da el sitio que de verdad ocupa: la entrada y el argumento.
  const bloque = `[LO QUE EL GESTOR SABE DE ESTE CASO] Lo vio o lo oyó él en la calle, y no está en ningún otro dato que hayas recibido. No es información de adorno: este mensaje tiene que salir escrito por alguien que sabe esto.
- QUE SE NOTE, SIN ANUNCIARLO. Al terminar de leer, el cliente tiene que poder ver que quien escribe conoce su caso y no le está mandando lo mismo que a todos. Pero no lo cites, no lo resumas y no digas que lo tienes apuntado.
- NO ES UN PÁRRAFO APARTE. Es lo que decide POR DÓNDE ENTRAS al asunto y en qué te apoyas para convencer. Cuando el mensaje es corto se nota en la primera frase, nunca en un renglón añadido al final.
- PARAFRASEA SIEMPRE. Viene en la taquigrafía con que el gestor apunta de pie: abreviada, sin acentos, a veces a medias. El cliente no debe verla nunca así, ni entera ni por trozos.
- NUNCA EN FORMA DE REPROCHE NI DE ACUSACIÓN, y nunca para nombrar a nadie más: lo que el gestor sepa por otra persona no se le enseña al cliente.
- Si dice que el cliente afirma haber pagado, NO le pidas dinero: agradécele el dato y pídele el comprobante para verificarlo.
- MANDA SOBRE EL ÁNGULO Y LA APERTURA. Si otra instrucción de este prompt te propone entrar por un sitio o apoyarte en un argumento que esto desmiente, gana esto: las demás se escribieron sin saberlo. Sobre la [LEY] no manda nada.
- Y SI HAY UNA OFERTA AUTORIZADA POR PAX, ella manda sobre QUÉ se ofrece y con qué cifras; esto sigue mandando sobre POR DÓNDE entras y en qué te apoyas. Son dos cosas distintas y ninguna pisa a la otra.`;

  // ── LO QUE VALE PARA TODO TRATO PREVIO (v329) ─────────────────────
  // Estas cuatro estaban dentro de la rama de silencio, y tres de ellas
  // no tienen nada que ver con que la persona haya contestado o no: con
  // que ya hubiera trato basta. Al quedarse ahí dentro, una nota como
  // «pidió que pasara hoy y no me ha confirmado» —que prueba que sí leyó
  // y sí habló contigo— no encendía ninguna, y el mensaje salía como una
  // presentación.
  //
  // LA TERCERA ES NUEVA y es la que ataca el segundo síntoma del 2-sep:
  // el detalle salía RECITADO, casi con las palabras de la nota. Pasaba
  // porque con el envoltorio de presentación puesto, la apertura ya
  // estaba ocupada y al detalle no le quedaba más sitio que una frase
  // del cuerpo. Ahora tiene el suyo, y además se le dice que contarle de
  // vuelta lo que él ya vivió es relleno.
  //
  // Todo va descrito como MOVIMIENTO, nunca como frase lista. Una frase
  // redactada dentro de una instrucción sale copiada palabra por palabra
  // — es la lección más cara del proyecto y aquí valdría el doble,
  // porque esto entra en los mismos ojos una y otra vez.
  const bloquePrevio = !previo ? '' : `

[Y ADEMÁS: CON ESTA PERSONA YA HUBO TRATO] Lo dice la nota de arriba: esto no empieza hoy. Eso cambia cómo se escribe éste:
- NO LO ESCRIBAS COMO UN PRIMER ACERCAMIENTO. La identificación va completa, porque la exige la [LEY]. Lo que sobra es el envoltorio de quien llega por primera vez: la disculpa larga por escribirle y volver a plantearle el caso desde el principio como si nunca hubieras hablado con él.
- ENTRA POR DONDE SE QUEDÓ EL ASUNTO. El mensaje arranca en el estado real de esto entre ustedes dos, no en la presentación. Eso es lo que hace que se lea como continuación y no como el primero de la lista.
- NO SE LO CUENTES DE VUELTA. Él estuvo ahí y ya sabe lo que pasó; devolvérselo narrado ocupa el sitio de lo que sí le tienes que decir y suena a que le estás levantando un acta. Se nota en POR DÓNDE entras y en QUÉ le pides, nunca en una frase que lo resuma.
- NUNCA COMO COBRO DE CUENTAS. Que quedara algo sin cerrar es un hecho del que partes, no algo que le reclamas ni que le haces notar.
- LO QUE QUEDÓ ABIERTO SIGUE ABIERTO. No conviertas en trato cerrado lo que la nota deja sin cerrar, ni en confirmado lo que no lo está, ni en compromiso lo que fue una petición o una intención suya. Y si la nota no trae día ni hora, no se los pongas: darlo por sabido dentro de una frase de arranque lo inventa igual que decirlo de frente, y encima sin que se note. Cuando lo único que hay es algo pendiente de confirmar, escribes desde ahí.${!silencio ? '' : `
- NO CUENTES LOS MENSAJES. Ni cuántos van, ni desde cuándo, ni que no ha contestado, ni que estás insistiendo. A quien se le reprocha el silencio contesta menos, no más — y hacérselo notar es lo único que este mensaje no se puede permitir.
- CAMBIA EL ÁNGULO. Los anteriores no lo movieron; el mismo argumento otra vez y más apretado tampoco lo va a mover. Entra por un lado distinto del que entrarías si fuera el primero.
- BÁJALE EL COSTO DE CONTESTAR, y que eso se note en CÓMO PIDES. Que le baste una respuesta mínima, y que quede claro que responderte todavía no es aceptar nada: puede decirte que hoy no puede, o cuándo sí, sin que eso lo ate. Quien calla casi siempre calla por lo que cree que le van a exigir si abre la boca.
- DA POR HECHO QUE NO LEYÓ LOS ANTERIORES. Lo imprescindible tiene que estar en éste, dicho en una frase — no el mensaje entero otra vez.
- PROHIBIDO anunciar que vas a seguir insistiendo, que es el último intento, que vas a buscarlo por otro medio, o que callar tiene alguna consecuencia.`}`;

  return `${bloque}${bloquePrevio}
${aislarContenidoNoConfiable(t, 'nota de campo del gestor')}`;
}

// ── 5. DATOS SIN EXPEDIENTE — RETIRADO ──────────────────────────────
//
// Aquí vivían construirBloqueDatosLibreIA e IDENTIDAD_SIN_CUENTA_V2.
// Ninguna de las dos tenía un solo llamador: la pantalla de número libre
// usa construirBloqueDatosIA con unidad 'dias', y la línea de identidad
// sin cuenta la arma el propio constructor en su rama `sinCuenta`.
//
// No se dejan por si acaso. construirBloqueDatosLibreIA escribía
// `semanas_de_atraso` CABLEADO, que es justo el dato que la pantalla de
// número libre no tiene: quien la leyera creyendo que es el constructor
// de esa pantalla reintroduce el atraso multiplicado por siete. Código
// muerto que contesta con seguridad es peor que no tener respuesta.

/**
 * Traduce la instrucción de extensión a párrafos.
 *
 * POR QUÉ AQUÍ Y NO EN LA TABLA: EXTENSIONES_IA y EXTENSIONES_V2 están
 * protegidas. Se leen tal cual y se reexpresan al vuelo, que es más
 * seguro que editar dos tablas que el guardrail también usa.
 */
export function cadenciaEnParrafosIA(extensionInstr, nivel){
  const t = String(extensionInstr || '');
  const rango  = t.match(/(\d+)\s*a\s*(\d+)\s*l[ií]nea/i);
  const exacto = t.match(/exactamente\s+(\d+)\s*l[ií]nea/i);
  if (exacto) return `EXACTAMENTE ${exacto[1]} párrafos, ni uno más ni uno menos`;
  if (rango)  return `de ${rango[1]} a ${rango[2]} párrafos`;
  return nivel === 'largo' ? 'de 7 a 10 párrafos'
       : nivel === 'corto' ? 'de 2 a 3 párrafos'
       :                     'de 4 a 6 párrafos';
}

// ═══════════════════════════════════════════════════════════════
// PERSUASIÓN — las palancas que mueven, separadas de las que informan
// ═══════════════════════════════════════════════════════════════
//
// SON MOVIMIENTOS, NO FRASES. Ésta es la lección más cara del proyecto y
// aquí se aplica desde el principio: una frase redactada dentro de una
// instrucción se copia palabra por palabra. Se confirmó con el bloque de
// empatía, y se volvió a confirmar en v253 —"abonar aunque sea una parte
// ayuda a que los moratorios no sigan subiendo" salió casi idéntica a su
// entrada del pool. Aquí no hay una sola frase lista para copiar: cada
// entrada describe QUÉ HACER, y el modelo tiene que redactarlo.
//
// SEIS PALANCAS. Las dos primeras tienen literatura sólida detrás
// (compromiso verbal y prueba social); las otras cuatro son criterio de
// campo, no evidencia — se marcan como tales para que quien las revise
// sepa qué está mirando.
// Lo que cede la cantidad al cliente, en una sola expresion. La usan el
// filtro del recorrido y el de las palancas: dos copias de esta lista es
// una que se queda vieja el dia que se agregue una frase nueva.
const RX_CEDE_CANTIDAD_IA = /la cantidad la (determina|decide|pone)|no (se )?requiere cubrir la totalidad|con qu[eé] cantidad|el tamaño lo decide|el monto lo decide|[eé]l diga una cantidad|su propia cifra|no necesita el completo|recibes el parcial|no trae completo|lo que pueda dar|la cantidad que abone/i;

export const PERSUASION_IA = [
  { v:'compromiso', evidencia:'alta', requiere:null,
    mov:[
      'Llévalo a que ÉL diga una cantidad y un momento, no tú. Plantea la pregunta de forma que contestarla ya sea comprometerse: quien pone su propia cifra la cumple mucho más que quien acepta una ajena.',
      'Ponle dos momentos concretos y cercanos para que elija uno. Elegir entre dos cuesta menos que decidir desde cero, y la elección ya es compromiso.',
      'Cierra pidiendo que se lo confirme para dejarlo ANOTADO. Una respuesta que queda registrada pesa distinto que una intención dicha al aire.',
      'Pídele el momento exacto, no el día en abstracto: la hora o el rato del día en que lo va a resolver.'
    ]},

  // ── ESCASEZ ───────────────────────────────────────────────────────
  // La urgencia NO es una amenaza sobre él: es un límite tuyo, y es
  // cierto. "Esto que le ofrezco no va a estar siempre" persuade más que
  // "le va a pasar algo", y no toca el 284 Bis — no anuncia consecuencia,
  // describe una ventana.
  //
  // SE DICE DE PASADA. En el momento en que la urgencia es el titular del
  // mensaje se lee como ultimátum y consigue lo contrario. Va como un
  // hecho más, mencionado mientras se explica otra cosa.
  //
  // Y NUNCA SE CUENTA EL TIEMPO. Quien cuenta horas está anunciando un
  // plazo aunque no diga qué pasa al final.
  { v:'escasez', evidencia:'criterio', requiere:null,
    mov:[
      // LA RUTA, AL DERECHO. La primera versión decía "hoy y mañana ando
      // por su rumbo, después me toca otro sector", y era medio falsa: la
      // ruta se la cambian a diario. Al revés SÍ es cierto y persuade
      // más, porque el que se compromete es él y tú das el viaje.
      'Movimiento: cambiar tu viaje por su palabra — él confirma, tú vas. Amarra el rango sin nombrarlo y sin plantearlo como plazo que vence. Tú lo redactas.',
      'Movimiento: condicionar tu ruta a la hora que él diga. La ventana se entiende sola; no la expliques.',
      // ARITMÉTICA, NO CASTIGO
      'Materia: moratorio sobre lo pendiente, más la cuota nueva de la semana. Ángulo — aritmética, no castigo: se suma solo, nadie lo decide. Sin cifras y sin anunciar consecuencias.',
      // EL ESCALÓN QUE CUESTA AVANCE — del catálogo oficial, y lo que
      // está en juego es SUYO, no del banco. La más fuerte de todas.
      'Materia: el escalón que cuesta el avance ya pagado. Ángulo — lo que ya lleva pagado es suyo, y hoy todavía se resuelve directo con usted. PROHIBIDO nombrar ninguna salida por su nombre o describir su mecánica. Redáctalo tú.',
      // EL MARGEN — no dice qué pasa después, y por eso pesa
      'Materia: el margen que existe mientras la cuenta esté de tu lado. Ángulo — ese margen no lo decides tú. Sin dramatizar, y PROHIBIDO decir qué ocurre cuando se acabe.',
      // DE LA BITÁCORA REAL: cinco gestores distintos en tres semanas
      'Movimiento: hacer valer que contigo no empieza de cero, porque ya conoces su caso. PROHIBIDO hablar de otros gestores, de cómo tratan o de lo que harían. Una frase tuya.',
      'Movimiento: que resolverlo hoy le ahorra seguir recibiendo mensajes por esto. Sin reproche. En corto.'
    ]},

  // Solo con autorización capturada del PAX. Ver `requiere`.
  { v:'oferta_autorizada', evidencia:'alta', requiere:'montoAutorizado',
    mov:[
      'Movimiento: presentar la cifra como dato del sistema, no como decisión tuya ni como algo que ofreces cuando quieres. Redáctalo tú.',
      'Hazle notar el tamaño de lo que no se paga, en una frase seca y sin adornarlo. La cifra sola pesa más que cualquier explicación.',
      'Materia: la vigencia de la autorización. Ángulo — si se cae se vuelve a solicitar, sin garantía de que salga lo mismo. PROHIBIDO inventar el plazo o contarlo en horas.'
    ]},

  { v:'facilidad', evidencia:'criterio', requiere:null,
    mov:[
      // LA CORRECCIÓN QUE MÁS IMPORTA. "Conmigo hay margen para
      // acomodarle lo que sea" promete flexibilidad sobre el MONTO, y el
      // monto lo manda el PAX. Insinuarlo enseña al cliente a regatear
      // contigo y pierdes la negociación antes de empezarla.
      //
      // FLEXIBLE EN EL TRÁMITE, NUNCA EN LA CIFRA.
      'Bájale la vara al TRÁMITE, nunca a la cantidad: que no necesita el completo para que la cuenta se mueva, que le recibes el parcial, que tú pasas y él no se mueve de su casa. PROHIBIDO insinuar que la cifra se puede reducir, negociar o acomodar: eso solo lo autoriza el sistema.',
      'Haz que contestarte cueste una palabra y que resolverlo sea un paso, no un trámite.',
      'Anticipa la objeción antes de que la piense —que no trae completo, que anda ocupado— y desármala en la misma frase donde pides.'
    ]},

  { v:'reciprocidad', evidencia:'criterio', requiere:null,
    mov:[
      'Pon primero lo que TÚ haces por él —darle la vuelta, esperarlo a la hora que diga, evitarle el traslado— y solo después pide lo suyo. El orden importa: primero das.',
      'Haz visible el esfuerzo que ya estás haciendo, sin cobrárselo ni volverlo reproche.',
      'Movimiento: cargar tú el costo de la comodidad de él, y hacerlo explícito. Tus palabras.'
    ]},

  { v:'prueba_social', evidencia:'alta', requiere:null,
    mov:[
      'Movimiento: situarlo dentro del grupo que sí resuelve. En GENERAL y nada más. PROHIBIDO añadir detalles que no recibiste: ni días de la semana, ni porcentajes, ni costumbres de la colonia, ni cuántos son. Si te descubres precisando algo, bórralo.',
      'Movimiento: tratarlo como el caso normal y no como la excepción. Sin minimizar el adeudo. Redáctalo tú.',
      'Movimiento: hablar de tu ruta en general, sin atribuirle nada a él. Una frase tuya.'
    ]},

  // SOLO CON CALIDAD DE PAGO BUENA. Ver `requiere`.
  { v:'consistencia', evidencia:'criterio', requiere:'perfilBueno',
    mov:[
      'Materia: su historial de respuesta. Ángulo — esto es un tropiezo, no un favor que te hace. En corto.',
      'Movimiento: encadenar lo ya recorrido con el paso que le pides. Sin cifras. Tú lo redactas.',
      'Da por hecho que va a resolver, con naturalidad y sin condescendencia: escribe como quien no duda de él.'
    ]}
];

// ── EL CIERRE QUE AMARRA ────────────────────────────────────────────
// Los cierres de "¿ya quedó, o le caigo?" se contestan con un sí o un no
// y no consiguen compromiso: consiguen conversación. Y la conversación es
// lo que acaba en "al rato nos paga".
//
// Tres cosas juntas, siempre: confirmación, cantidad y momento.
// EL CIERRE LO DICTA LA PETICIÓN SORTEADA, NO ESTE BLOQUE. Antes decía
// "pide TRES cosas: que confirme, con cuánto y a qué hora" — una fórmula
// fija en 432 de 432 prompts medidos, que anulaba por completo el pool de
// PETICIONES_IA. Aquí quedan solo las PROHIBICIONES, que sí valen para
// todas: son lo que desamarra el mensaje.
//
// Y sale "hoy o mañana": ofrecer mañana es dar margen, y el criterio de
// Angel es que el movimiento es de hoy. El comprobante y la respuesta
// también son de hoy.
export const CIERRE_AMARRADO_IA = `[LO QUE DESAMARRA EL MENSAJE]
- El momento es HOY. No ofrezcas mañana, no ofrezcas "en la semana", no des a elegir el día: el día no se negocia, lo único que él decide es la cantidad.
- Nada de plazos vagos EN TODO EL MENSAJE, no solo en el cierre: cuando pueda, en estos días, esta semana, a la brevedad, sin prisa, sin apuro, como le acomode. Suenan amables y deshacen el compromiso que pide el cierre. Lo que SÍ vale, y suena a persona, es pedirle aviso sobre HOY: que te avise a qué hora, que te diga si hoy no puede, quedar de verlo hoy.
- Ojo con la rama del "si ya pagó": ahí es donde se cuela. Pedir el comprobante también es para hoy — nunca "cuando pueda".
- El cierre pide MOVIMIENTO, no el total: la cantidad que sí pueda hoy.
- No expliques plazos ni cuentes horas. Nada de "tiene hasta".`;

// ── LA MISMA AMARRA, SIN PROHIBIR SONAR AMABLE (v388) ────────────────
// CIERRE_AMARRADO_IA se inyectaba entero también en 'seguimiento', y su
// segunda línea ordena "nada de plazos vagos EN TODO EL MENSAJE... suenan
// amables y deshacen el compromiso" — una prohibición general de sonar
// cordial, en el mismo prompt donde [LA SITUACIÓN] pide "sonar a que se
// le está dando seguimiento u ofreciendo apoyo, NUNCA a una acusación",
// dos bloques abajo se agrega PERSUASION_CONDICIONAL_IA pidiendo lo
// mismo. Tres órdenes en el mismo prompt, dos pidiendo cordialidad y una
// prohibiéndola, y ganaba la única de las tres escrita como lista de
// prohibiciones — el registro que más pesa en todo este archivo.
//
// Esta versión pide lo mismo de fondo —hoy, no mañana, nada vago— y
// quita solo la prohibición de sonar amable. Angel no pidió bajarle a la
// urgencia del día: pidió que dejara de sonar a reclamo.
// ── v422 · NI «PLATICAR OPCIONES» NI LA FÓRMULA DE LA PUERTA ─────────
// Ofrecía «pasar por el abono, o platicar opciones»: sin el bloque del
// PAX la [LEY] no deja nombrar salidas, y la orden concreta ganaba —de
// ahí «platicamos alguna alternativa». Y la puerta abierta se dictaba con
// comillas («si le parece», «si gusta puedo…»), que es la familia de
// cierres pidiendo aprobación que Angel rechazó («si le sirve», «¿le
// parece bien?», «avíseme si le queda bien»). Ahora se ofrece el abono o
// la información de su cuenta, y la puerta se describe como movimiento.
// La prohibición de «acomoda» se queda: ya estaba y sigue siendo verdad.
export const CIERRE_AMARRADO_SUAVE_IA = `[LO QUE DESAMARRA EL MENSAJE]
- El momento sigue siendo HOY: lo que ofreces —pasar a recibir su abono, o resolverle dudas de su cuenta— es para hoy, no "cuando pueda" ni "en estos días". Eso no se negocia.
- Pero aquí no hay nada que exigir todavía, porque no consta el impago: el cierre es una OFERTA, no una orden. Que sepa que hoy puedes pasar, sin obligarlo a contestarte con una hora fija ni con un comprobante.
- Ofrecer que pases es distinto de exigirle que te fije cuándo: lo primero es tuyo —tú tienes el tiempo hoy—, lo segundo sería suyo, y aquí no se le pide.
- No inventes horarios ni des a elegir entre horas concretas (nunca "a las 4 o a las 7"): si llega a hacer falta una hora, la pone él cuando responda — tú no la propones de antemano.
- La puerta abierta está en que ofreces y no exiges, no en una fórmula pegada al final: el mensaje termina en la pregunta, dicha llana. NUNCA "si le acomoda" / "lo que le acomode": esa palabra no se usa por acá.
- No expliques plazos ni cuentes horas. Nada de "tiene hasta".`;

// ── PERSUADIR SIN AFIRMAR ───────────────────────────────────────────
// Vale para 'seguimiento', que es la situación más usada y la que tiene
// prohibido afirmar el impago. La persuasión no se pierde: se muda a la
// rama condicional, donde se puede desarrollar entera sin acusar de nada.
export const PERSUASION_CONDICIONAL_IA = `[DÓNDE VA LA PERSUASIÓN] En esta situación no sabes si ya pagó, así que no puedes afirmar que deba nada. Eso NO significa un mensaje flojo.
- Plantea las dos ramas y desarrolla la segunda: si ya pagó, que te lo diga y queda cerrado; si le faltó, ahí va todo el peso — el argumento, la urgencia, la salida y la petición.
- Todo lo que en otra situación sería afirmación, aquí va condicionado: "si quedó pendiente", "mientras algo reste". Así el que ya pagó no se ofende y el que no, lo lee completo.
- La firmeza NO viene de acusarlo: viene de cuánto esperas su respuesta. Exigir contestación hoy es firme y no afirma nada.`;

// ══════════════════════════════════════════════════════════════════
// BENEFICIOS — QUÉ GANA EL CLIENTE, MECÁNICAMENTE
// ══════════════════════════════════════════════════════════════════
// Distinto eje que PERSUASION_IA. Aquéllas son palancas psicológicas
// (por qué se mueve la persona); éstas son consecuencias reales de pagar
// (qué produce el dinero). Un mensaje usa DOS o TRES, nunca las nueve.
//
// TODAS SON VERDAD Y TODAS VAN EN GANANCIA. Ninguna es una advertencia
// disfrazada: la evidencia mexicana medida (Seira, Elizondo y
// Laguna-Müggenburg, AEJ:EP 2017) encontró efecto NULO en las
// divulgaciones frías de tasa, así que el mismo dato —los intereses—
// entra por su lado útil: qué le baja al cliente si abona.
//
// `requiere` apaga por construcción las que necesitan un dato. Una
// mecánica que se afirma sin sustento y el cliente detecta te quema para
// todos los mensajes siguientes, no solo para ése.
// ── LA FRASE DICTADA SIN COMILLAS (v317) ─────────────────────────────
// El comentario de arriba dice que aquí se describe el movimiento. No era
// verdad. Medido con herramientas/prosa-servida.mjs: 43 de las 62
// entradas de este pool y de PERSUASION_IA dejaban una oración COMPLETA
// de nueve palabras o más en cuanto se les quitaba el verbo de mando.
// El modelo no redactaba: recortaba.
//
// El mensaje del 1-sep lo enseña sin margen de duda:
//
//   pool : 'Haz ver que el interés se calcula sobre lo que queda
//           debiendo, de modo que reducir el saldo reduce también lo que
//           se le sigue cargando.'
//   sale : 'el interés se calcula directamente sobre lo que debe, de
//           modo que al reducir el saldo disminuye también lo que se le
//           sigue cargando.'
//
// Dos palabras de diferencia. Y la otra frase del mismo mensaje salió
// igual de PERSUASION_IA/prueba_social. Ese párrafo entero era el prompt
// hablando de sí mismo.
//
// frases-dictadas.mjs no lo veía porque solo mira lo que va ENTRE
// COMILLAS, y aquí no había ninguna. Es la quinta vez que este mecanismo
// muerde, así que se mide: prosa-servida.mjs.
//
// LA FORMA NUEVA: se nombra la MATERIA como sintagma —un dato, no una
// oración— y el ÁNGULO en telegrama. Lo único que sigue yendo literal es
// lo prohibido, que no hay riesgo de que copie.
export const BENEFICIOS_IA = [
  {v:'base_intereses', peso:1, mov:[
    'Materia: el interés corre sobre el saldo. Ángulo — el abono trabaja dos veces. Una frase tuya; sin fórmula, sin porcentajes.',
    'Materia: el interés corre sobre el saldo. Ángulo — menos saldo, menos carga. Dilo corto y con tus palabras.',
    'Materia: el interés corre sobre el saldo. Ángulo — no hace falta el completo para que empiece a bajar. Redáctalo tú.',
    'Materia: el interés corre sobre el saldo. Ángulo — hoy y no el lunes, porque el cálculo va sobre el saldo de hoy.',
    'Materia: el interés corre sobre el saldo. Ángulo — lo que abone deja de generar carga desde ese momento. Una frase, sin porcentajes.',
    'Materia: el interés corre sobre el saldo. Ángulo — el saldo es la base, y esa base la mueve él. Tus palabras; nada de fórmula.'
  ]},
  {v:'fin_gestiones', mov:[
    'Materia: al resolverse se cierra el seguimiento. Ángulo — se acaban los avisos. Una frase tuya.',
    'Materia: al resolverse se cierra el seguimiento. Ángulo — lo que sigue es solo su pago normal. Sin adornarlo.',
    'Materia: al resolverse se cierra el seguimiento. Ángulo — ya no hay que volver a tocar este atraso. Tus palabras.',
    'Materia: al resolverse se cierra el seguimiento. Ángulo — sale de la lista. Dilo seco.',
    'Materia: al resolverse se cierra el seguimiento. Ángulo — dejas de buscarlo y él deja de esperarte. En corto.',
    'Materia: al resolverse se cierra el seguimiento. Ángulo — su cuenta queda en orden. Redáctalo tú.'
  ]},
  {v:'historial', mov:[
    'Materia: el historial crediticio. Ángulo — se conserva sano para el siguiente crédito. Redáctalo tú.',
    'Materia: el historial crediticio. Ángulo — es suyo y lo acompaña. Sin sermón.',
    'Materia: el historial crediticio. Ángulo — un activo que hoy protege, nunca un castigo. En corto.',
    'Materia: el historial crediticio. Ángulo — sigue siendo sujeto de crédito en la institución. Una frase.',
    'Materia: el historial crediticio. Ángulo — el que le abre la puerta el día que necesite otro crédito. Sin sermón.',
    'Materia: el historial crediticio. Ángulo — se construye con lo que hace hoy, no con lo que promete. Una frase tuya.'
  ]},
  {v:'no_acumular', mov:[
    'Materia: la semana que viene llega igual. Ángulo — hoy evita que se junten dos. Sin dramatizar y sin anunciar consecuencias.',
    'Materia: la semana que viene llega igual. Ángulo — manejable hoy, el doble juntas. Dilo seco, sin advertir nada.',
    'Materia: la semana que viene llega igual. Ángulo — que no se le venga encima de golpe. Tus palabras, sin alarma.',
    'Materia: la semana que viene llega igual. Ángulo — emparejar ahora cuesta menos esfuerzo. Una frase.',
    'Materia: la semana que viene llega igual. Ángulo — llegar a ella con esto ya movido. Sin alarma y sin contar semanas.',
    'Materia: la semana que viene llega igual. Ángulo — el calendario no espera, y por eso conviene hoy. Dilo sereno.'
  ]},
  {v:'avance', mov:[
    'Materia: lo que ya lleva pagado del plan. Ángulo — ese avance es suyo. Sin números de pagos ni montos.',
    'Materia: lo que ya lleva pagado del plan. Ángulo — le falta menos de lo hecho. Sin cifras.',
    'Materia: lo que ya lleva pagado del plan. Ángulo — las semanas que sí cumplió. Sin reproche y sin cifras.',
    'Materia: lo que ya lleva pagado del plan. Ángulo — más cerca del final que del principio. Sin cifras.',
    'Materia: lo que ya lleva pagado del plan. Ángulo — ese esfuerzo ya está hecho y no conviene desaprovecharlo. Sin cifras ni reproche.',
    'Materia: lo que ya lleva pagado del plan. Ángulo — el tramo difícil quedó atrás. Una frase tuya, sin números.'
  ]},
  {v:'registro_inmediato', mov:[
    'Materia: el abono se registra el mismo día. Ángulo — constancia inmediata. Una frase tuya.',
    'Materia: el abono se registra el mismo día. Ángulo — tú capturas y confirmas, no queda en el aire. En corto.',
    'Materia: el abono se registra el mismo día. Ángulo — pagar y quedar tranquilo de que quedó. Tus palabras.',
    'Materia: el abono se registra el mismo día. Ángulo — con el comprobante no lo vuelve a explicar. Una frase.',
    'Materia: el abono se registra el mismo día. Ángulo — de eso te encargas tú, no le queda pendiente ningún trámite. En corto.',
    'Materia: el abono se registra el mismo día. Ángulo — al momento sabe que quedó aplicado. Tus palabras.'
  ]},
  // ── ERA 'trato_directo' Y VENDÍA UN ATAJO (v349) ────────────────────
  // Las cuatro entradas decían «lo resuelve contigo» y la primera lo
  // remataba con «sin trámites, ventanillas ni contarle el caso a nadie
  // más». Eso sale del prompt convertido en «se resuelve directamente
  // conmigo», que es exactamente lo que Angel no quiere decir: le pone
  // el acento a saltarse un canal, y un atajo levanta sospecha en vez de
  // bajarla. Salió literal en el mensaje del 8-sep: «de manera directa y
  // sin trámites complicados con nadie más».
  //
  // El eje se mueve del CANAL a la ASIGNACIÓN: su cuenta tiene un gestor
  // con nombre, ese gestor es él, y hoy está disponible para ella. Dice
  // lo mismo de bueno —no tiene que ir a ningún lado— sin prometer que
  // se brinca un procedimiento.
  // ── Y EL EJE DE LA ASIGNACIÓN TAMPOCO ERA (v356) ──────────────────
  // Las dos primeras entradas decían, literales, «un gestor asignado» y
  // «una persona concreta a cargo». Iban al prompt como Materia/Ángulo
  // —abstractas a propósito— pero las palabras estaban ahí, y de ahí
  // salieron cinco de los siete mensajes del 8-sep diciéndole a la
  // clienta que esa cuenta es responsabilidad suya.
  //
  // El eje se mueve otra vez, y ahora a lo único que no se puede
  // discutir: hay una PERSONA, con nombre y teléfono, que va a tocar esa
  // puerta y que conoce el caso. Eso es igual de bueno para el cliente
  // —tiene a quién preguntarle, no repite su historia, no se desplaza—
  // y no afirma nada sobre de quién es la cuenta.
  {v:'persona_con_nombre', mov:[
    'Materia: del otro lado hay una persona, no un número que marca. Ángulo — tiene un nombre y un teléfono al que contestar. Una frase tuya.',
    'Materia: hoy andas por su colonia. Ángulo — por eso puedes verla hoy y no la semana que entra. Sin adornarlo.',
    'Materia: le escribes para que esto se resuelva, no nada más para cobrarle. Ángulo — la diferencia se nota en que le preguntas antes de suponer. En corto.',
    'Materia: del otro lado hay alguien que ya vio su caso. Ángulo — no tiene que volver a explicarlo desde el principio. Redáctalo tú.',
    'Materia: tú llegas hasta su domicilio. Ángulo — ella no se mueve ni pierde el día. Una frase.',
    'Materia: las dudas de su crédito se las contestas tú mismo. Ángulo — tiene a quién preguntarle y sabe su nombre. Tus palabras.'
  ]},
  {v:'a_su_medida', mov:[
    'Materia: la cantidad la pone él. Ángulo — que entre con la que sí pueda hoy. PROHIBIDO bajar la vara de la CIFRA: se baja la del trámite, nunca la del monto.',
    'Materia: la cantidad la pone él. Ángulo — no hay mínimo que lo descalifique. Una frase tuya.',
    'Materia: la hora de la visita la pone él. Ángulo — sin condiciones adicionales. En corto.',
    'Materia: la cantidad la pone él. Ángulo — el tamaño lo decide él; lo tuyo es que sea hoy.',
    'Materia: la cantidad la pone él. Ángulo — entra con la que tenga y sin justificar por qué es esa. Una frase.',
    'Materia: la hora de la visita la pone él. Ángulo — tú pasas cuando a él le convenga, no al revés. Redáctalo tú.'
  ]},
  // Solo con oferta capturada del PAX. Sin ella no hay nada que venza y
  // mencionarlo sería inventar un plazo.
  {v:'oferta_vigente', requiere:'montoAutorizado', mov:[
    'Materia: la cantidad autorizada. Ángulo — dato del sistema que aplica hoy a su caso, no decisión tuya. Redáctalo tú.',
    'Materia: la vigencia de la autorización. Ángulo — si se cae, se vuelve a solicitar sin garantía de los mismos términos. PROHIBIDO inventar el plazo o contarlo en horas.',
    'Materia: la cantidad autorizada. Ángulo — hoy hay sobre la mesa una cifra que no siempre está. En corto.',
    'Materia: la cantidad autorizada. Ángulo — no la fijaste tú, por eso no la sostienes. Sin plazos ni horas.'
  ]}
];

/**
 * Dos o tres beneficios, sin repetir los de la vuelta anterior.
 * Misma mecánica que obtenerPersuasionIA: los gastados van al FONDO de la
 * bolsa, nunca fuera — un beneficio que a este cliente sí le mueve puede
 * volver a salir.
 */
export function obtenerBeneficiosIA(cuantos, gastados, datos){
  const d = datos || {};
  // Mismo veto que en las palancas, y aqui esta el que se midio: el
  // beneficio 'a_su_medida' metia la postura de que la cantidad la pone
  // el cliente en 35 de 300 prompts con pago sugerido —1 de cada 8—
  // contradiciendo la cifra que el mismo prompt acababa de ordenar pedir.
  //
  // Le quedan sus dos movimientos sobre la hora de la visita, que siguen
  // valiendo con una cantidad puesta: lo que se acomoda es el cuando, no
  // el cuanto. Ver RX_CEDE_CANTIDAD_IA.
  const vivos = BENEFICIOS_IA
    .filter(b => !b.requiere || !!d[b.requiere])
    .map(b => d.cifraFijada ? { ...b, mov: (b.mov||[]).filter(t => !RX_CEDE_CANTIDAD_IA.test(t)) } : b)
    .filter(b => b.mov && b.mov.length);
  const n = Math.max(1, Math.min(cuantos || 2, vivos.length));
  const usados = new Set(gastados || []);
  const bolsa = [];
  for(const b of vivos){
    // `peso` es opcional y por defecto vale 3. Existe para el mismo
    // motivo que PESO_PERFIL: `base_intereses` habla del moratorio,
    // que ya entra por otras tres puertas, y a peso igual acababa
    // siendo el tema más repetido del mensaje.
    const k = usados.has(b.v) ? 1 : (b.peso == null ? 3 : b.peso);
    for(let i=0;i<k;i++) bolsa.push(b);
  }
  const salen = [];
  while(salen.length < n && bolsa.length){
    const i = Math.floor(Math.random()*bolsa.length);
    const b = bolsa[i];
    if(!salen.some(x=>x.v===b.v)) salen.push(b);
    bolsa.splice(i,1);
  }
  return salen.map(b => ({ v:b.v, txt: b.mov[Math.floor(Math.random()*b.mov.length)] }));
}

// ══════════════════════════════════════════════════════════════════
// PETICIONES — cómo se pide, sin ceder el día
// ══════════════════════════════════════════════════════════════════
// El cierre salía calcado porque no estaba sorteado: `cierreInstr` viene
// del OBJETIVO, y objetivos hay dos. Dos textos de cierre para toda la
// app es una fórmula, por buena que sea.
//
// NINGUNA CEDE EL DÍA. Todas piden HOY; lo que rota es qué se pide junto
// a la cantidad —el medio, la hora, la confirmación— y cómo se formula.
// Se describe el movimiento, no se dicta la frase: una frase redactada se
// copia literal y vuelve el mismo problema con otro molde.
// ── UNA PETICIÓN, NO DOS ─────────────────────────────────────────────
// Este pool es el cierre REAL de todos los mensajes: `cierreInstr` —el
// que trae el objetivo— es inalcanzable porque `obtenerPeticionIA` nunca
// devuelve vacío y el `||` no cae nunca. Así que lo que se leía como
// hostigamiento estaba aquí, no en el chip.
//
// Seis de las ocho pedían DOS cosas en la misma frase: cantidad y medio,
// cantidad y hora, confirmación y monto. Sumado a la urgencia del ENCARGO
// y al "hoy" del objetivo, el último renglón salía siendo un
// interrogatorio de tres preguntas. A eso no se contesta.
//
// Ahora cada entrada pide UNA cosa. Se conservan dos de las dobles
// —cantidad+medio y cantidad+hora— porque el gestor las necesita de
// verdad para organizar el día, pero pasan a ser dos de ocho en vez de
// seis. Y se añaden puertas que admiten una respuesta que no es dinero:
// un día, una hora, un "hoy no puedo". Esa puerta es lo que hace que
// conteste, y un cliente que contesta se cobra; uno que no, no.
// ── FALTABA LA PETICIÓN QUE ANGEL HACE DE VERDAD (v318) ─────────────
// Las ocho de arriba piden LOGÍSTICA: una hora, un día, un sí, un dónde.
// Ninguna pregunta lo único que el gestor necesita saber para decidir si
// vale la pena tocar esa puerta — si hoy le sale un abono.
//
// Salió de v316, y por una razón buena: los ejemplos cerraban pidiendo
// una CANTIDAD, y sin cifra autorizada eso es pedirle al cliente que
// ponga el número. Pero al quitar la cantidad se quitó también la
// pregunta, y son cosas distintas: "¿con cuánto entra hoy?" pide una
// cifra; "¿le sale abonar hoy y paso?" pide un sí o un no.
//
// La segunda es la que Angel dicta en la calle y la que la app no sabía
// escribir. No pide cifra, así que convive con CIFRA_EN_CHAT en false, y
// deja la cantidad donde tiene que estar: en el PAX, cuando llegue.
//
// CON OFERTA CAPTURADA NO ENTRAN. Preguntar "¿le sale algo hoy?" cuando
// hay una cifra autorizada encima es abrir una segunda negociación en el
// último renglón, que es justo lo que el filtro CEDE de
// obtenerPeticionIA existe para evitar. Van escritas con las palabras
// que ese filtro reconoce.
// ── EL ABONO ERA MINORÍA EN SU PROPIA BOLSA (v349) ───────────────────
// De las doce entradas, OCHO pedían logística —hora, día, lugar,
// confirmación de que va a estar— y solo cuatro preguntaban por el abono.
// 4 de 12 es una de cada tres, y eso es exactamente lo que se midió en
// tres mensajes seguidos del 8-sep a la misma clienta: uno preguntó por
// el abono y los otros dos cerraron pidiendo hora. No fallaba el modelo:
// fallaba el reparto de la bolsa.
//
// Ahora son veinte y doce llevan el abono de hoy como eje. La logística
// se queda entera —las ocho de siempre, sin tocar una coma— porque
// sigue siendo verdad que un cliente que contesta una hora se cobra, y
// uno que no contesta nada, no.
//
// Y CAMBIA EL ENMARQUE, que era la otra mitad de la queja. Las cuatro
// viejas pedían el abono correctamente y en seco: preguntaban si le sale
// y ahí terminaban. Las nuevas piden lo mismo poniendo al gestor del
// lado del cliente — si está en su capacidad, que se lo comente para
// poder apoyarle. Misma pregunta y misma exigencia de HOY; lo que cambia
// es de qué lado parece estar quien la hace.
//
// LO DE ESCALAR A OTRA INSTANCIA VA EN DOS DE VEINTE, a propósito. Es
// una consecuencia real y por eso se puede decir, pero repetida cada
// semana se gasta y pasa de aviso a muletilla. Van sin dramatizar y sin
// plazo inventado, que es lo que la separa de una amenaza vacía.
//
// SIGUEN PIDIENDO UNA SOLA COSA. Ninguna apila cantidad + hora + medio:
// ese era el interrogatorio de tres preguntas que la v317 vino a quitar.
// Y NINGUNA PIDE CIFRA: la cifra la pone el PAX, no el chat. Las doce
// nuevas están escritas con verbos que el filtro CEDE reconoce, para
// que salgan de la bolsa solas cuando hay un monto autorizado encima.
// ── EL INTERCAMBIO — LA COLUMNA DE TODO MENSAJE (v365) ──────────────
// Instruccion de Angel, de su mentor: "si el gestor anterior es el golpe,
// tu se el que soba". Y la segunda mitad, que es la que faltaba: puedo
// ayudarle, PERO necesito algo de su parte — un abono para poder
// sostenerle la cuenta o moverle una oferta.
//
// POR QUE NO ES UNA FRASE. Angel manda cientos de mensajes al dia. Una
// frase escrita aqui sale copiada caracter por caracter en los cientos:
// es lo que ya paso con la petición de cierre "para ver por donde le
// ayudas", que aparecio literal en el mensaje del cliente. Por eso el
// intercambio entra en formato telegrafico y en TRES EJES que se sortean
// por separado — que puedes, que necesitas, y en que orden caen.
//
// LA LINEA QUE NO SE CRUZA. Se dice lo que TU PUEDES HACER con un abono.
// Nunca lo que le va a pasar si no lo hace. Es el mismo hecho y son dos
// mensajes opuestos: "si no abona su cuenta escala" es el golpe; "con un
// abono se la sigo atendiendo yo" es la soba. Las consecuencias son
// materia de [CONSECUENCIAS PERMITIDAS], lista cerrada por ley, y no se
// cuelan por aqui.
// ── EL SUJETO ES SU CUENTA, NUNCA EL GESTOR (v366) ─────────────────
// Las entradas estaban escritas como cosas que hace el gestor —'mover la
// revision', 'presentar su caso'— y el modelo las enganchaba a 'como mi
// labor es...'. Salio en 5 de los 8 mensajes de la tanda, y es
// exactamente lo que la [VOZ] llama hablar de uno mismo: al cliente no le
// resuelve nada saber en que consiste el puesto de quien le escribe.
//
// Reescritas con SU CUENTA de sujeto. El gestor sigue siendo quien lo
// hace posible, pero lo que se enuncia es lo que le pasa a lo suyo. Es la
// misma correccion que ya se le hizo a las aperturas: un movimiento, no
// una frase, y del lado del cliente.
export const INTERCAMBIO_PUEDO_IA = [
  'su cuenta se queda donde esta y con el mismo trato',
  'lo suyo se sigue viendo en corto, sin que tenga que entrar nadie mas',
  'su expediente llega al corte con movimiento',
  'hay con que responder por el si alguien pregunta',
  'su cuenta queda con registro reciente',
  'lo suyo se sostiene como esta',
  'no hace falta que nadie mas se meta en lo suyo'
];

export const INTERCAMBIO_PIDO_IA = [
  'el abono que traiga, no el completo',
  'que sea hoy, porque es lo que alcanza el corte',
  'que haya movimiento; cuanto es lo de menos',
  'la cantidad la decide el',
  'con algo registrado ya tienes con que'
];

export const INTERCAMBIO_FORMA_IA = [
  'lo que puedes y lo que necesitas, en ese orden y pegados',
  'al reves: primero lo que necesitas de el, y detras para que te sirve',
  'los dos fundidos en una sola frase',
  'lo que puedes, antes de la cifra; lo que necesitas, junto a la peticion',
  'lo que puedes dicho de pasada, sin subrayarlo'
];

/**
 * Arma la columna del mensaje: puedo / necesito, con angulo rotatorio.
 *
 * `gastados` recibe lo ya usado con ESTE cliente para que dos mensajes
 * seguidos no se apoyen en la misma capacidad. Se devuelve `usado` para
 * que quien llama lo guarde.
 */
// Memoria corta de módulo: evita que dos mensajes SEGUIDOS se apoyen en
// la misma capacidad. Angel genera tres o cuatro para elegir uno, y ahí
// es donde una repetición se nota — no entre clientes distintos, que ya
// los separa el sorteo. No necesita almacenamiento ni tocar al llamador.
let _ultimoIntercambioIA = null;

export function obtenerIntercambioIA({ gastados = [], cifraFijada = false, esDocumento = false } = {}){
  const usados = new Set(gastados || []);
  if(_ultimoIntercambioIA) usados.add(_ultimoIntercambioIA);
  const libres = INTERCAMBIO_PUEDO_IA.filter(t => !usados.has(t));
  const pool   = libres.length ? libres : INTERCAMBIO_PUEDO_IA;
  const puedo  = pool[Math.floor(Math.random()*pool.length)];
  // Con cifra fijada (pago sugerido capturado) la peticion ya lleva
  // cantidad: un angulo que se la devuelva al cliente la contradice.
  // Misma regla que RX_CEDE_CANTIDAD_IA en palancas y beneficios.
  const pidoPool = cifraFijada
    ? INTERCAMBIO_PIDO_IA.filter(t => !/decide el|no el completo|lo de menos/.test(t))
    : INTERCAMBIO_PIDO_IA;
  const pido  = (pidoPool.length ? pidoPool : INTERCAMBIO_PIDO_IA)[Math.floor(Math.random()*(pidoPool.length||INTERCAMBIO_PIDO_IA.length))];
  const forma = INTERCAMBIO_FORMA_IA[Math.floor(Math.random()*INTERCAMBIO_FORMA_IA.length)];
  // ── ESTO NO SE DICE: DESDE AQUÍ SE ESCRIBE (v367) ────────────────
  // La v365 y la v366 metieron el intercambio como BLOQUE DE CONTENIDO
  // obligatorio, y salió lo que Angel no pidió: mensajes que anuncian
  // literalmente que hay una revisión, una salida o una oferta. Su
  // encargo fue el contrario y está dicho con todas las letras — «no
  // quería que textualmente dijera que tuviera ofertas, sino el tono,
  // que fuera amable, cordial, conectara con los clientes».
  //
  // El intercambio es la POSTURA desde la que se escribe: alguien que
  // puede resolver algo y que por eso no necesita apretar. Un mensaje
  // escrito desde ahí suena distinto sin nombrar nada. Nombrarlo es lo
  // que lo volvió un folleto.
  //
  // Se queda como una línea de ÁNIMO, sin punto que desarrollar y sin
  // sitio en el recorrido. Lo que persuade sigue viniendo de la palanca
  // o del beneficio, que ya rotan y ya están medidos.
  // NO SE LE NOMBRA AL MODELO LO QUE NO DEBE DECIR. La versión anterior
  // de esta línea le pasaba la capacidad concreta del día seguida de un
  // «no lo enuncies», y eso es la receta conocida para que lo enuncie:
  // una instrucción concreta pesa más que su prohibición, que es la ley
  // de este archivo. Lo que queda es la postura, sin datos que filtrar.
  // Los pools siguen existiendo porque la rama de documento y las
  // pruebas los usan; en el chat ya no viajan al prompt.
  const txt = [
    'DESDE DÓNDE ESCRIBES: eres quien puede mover algo por él —por eso no necesitas apretarlo—, y para poder moverlo necesitas que hoy haya un abono suyo. Esto NO SE ESCRIBE en el mensaje: se nota en el trato. Un mensaje escrito desde ahí sale amable sin decir que lo es, y sin prometerle nada.',
    'PROHIBIDO nombrar ofertas, descuentos, salidas, revisiones, planes o reestructuras si no viene el bloque [OFERTA AUTORIZADA POR PAX]. Sin ese bloque no existen para este mensaje: ni como posibilidad, ni como algo que vas a revisar, ni de pasada. Anunciar una salida que nadie ha autorizado es prometer lo que no está en tu mano.'
  ].join('\n');
  // ── LAS REGLAS FIJAS DE LA COLUMNA VIVEN EN LA [LEY] (v365) ────────
  // Estaban aquí y `auditar-prompts` las cazó bien: son texto idéntico
  // en el 100% de los prompts, y el ENCARGO es la sección que rota. Una
  // prohibición que no cambia nunca pertenece a la [LEY], que es la
  // única escrita como prohibiciones — si se queda aquí, compite con
  // los tres puntos que sí varían y le roba peso al que manda.
  if(!esDocumento) _ultimoIntercambioIA = puedo;
  return { txt: esDocumento ? '' : txt, usado: puedo };
}

// ── EL POOL TRAÍA TRES FRASES DE LA LISTA NEGRA (v368) ──────────────
// Angel las marcó una por una: «tendría manera de» (x2), «dentro de sus
// posibilidades cabe», y la SALIDA CORTÉS —«que un no también te
// sirve», «si hoy no le es posible también quieres saberlo»—, que
// deshace justo lo que el mensaje viene a conseguir. También sale
// «aunque sea una parte»: la vara baja está gastada de tanto usarla.
//
// El bloque de logística se conserva entero. El del abono se rehace: son
// doce maneras de preguntar por el abono DE HOY, todas en registro
// cortés y ninguna con frase que el modelo pueda copiar tal cual.
// ── LA PETICIÓN YA DISTINGUE SI DE VERDAD VAS A PASAR (v371) ────────
// Encontrado sobre 4 mensajes reales de Norma Elizabeth: 3 de 4 cerraron
// preguntando "a qué hora te veo hoy" — mismo fondo, distintas palabras.
// La causa no era falta de variedad de REDACCIÓN: era que este pool,
// usado igual para 'visita' y para 'seguimiento', tenía 11 de 20
// entradas (55%) prometiendo un paso a domicilio, y los ejemplos
// few-shot repiten el mismo cierre en 31 de 81 (38%) — lo que más pesa
// sobre el modelo, más lo que ya pesaba la instrucción.
//
// Para 'visita' tiene sentido: el gestor ya va a estar en la puerta, y
// ahí SÍ hay que fijar hora. Para 'seguimiento' —donde no consta que el
// gestor vaya a pisar ese domicilio hoy— prometerlo en más de la mitad
// de los mensajes es un compromiso que la ruta real no puede sostener
// con ~30 clientes al día: si el cliente contesta que sí, y el gestor no
// llega, el mensaje de mañana empieza más abajo que si nunca hubiera
// prometido nada.
//
// Se separan las 11 que fijan un paso a domicilio (PETICIONES_IA, para
// 'visita') de las 9 que solo preguntan por el abono sin comprometer
// presencia (PETICIONES_SOLO_ABONO_IA, para todo lo demás). Ninguna
// entrada se borró: se repartieron.
export const PETICIONES_IA = [
  // ── Logística (8) ──────────────────────────────────────
  'Pide una hora aproximada a la que lo encuentras hoy en su domicilio.',
  'Pide \u00fanicamente que te confirme si hoy se puede; un s\u00ed o un no te sirve igual.',
  'Pide que te confirme que va a estar, y cierra diciendo que t\u00fa pasas.',
  'Pide que te diga a qu\u00e9 hora lo ven HOY; si a esa hora no puede, que te proponga otra del mismo d\u00eda. El d\u00eda no se negocia, la hora s\u00ed.',
  'Pide la hora, dando por hecho que lo del pago lo resuelven cuando pases.',
  'Pide que te avise si prefiere que pases m\u00e1s tarde.',
  'Pide que te diga d\u00f3nde lo encuentras, si hoy no va a estar en su domicilio.',
  'Pide la hora que a \u00e9l le resulte m\u00e1s conveniente para que pases hoy.',
  // ── El abono de hoy, con paso a domicilio (3) ───────────
  'Preg\u00fantale a qu\u00e9 hora puede pasar hoy a recibir su abono.',
  'P\u00eddele que te indique la hora para pasar hoy por su abono.',
  'Preg\u00fantale si puedes pasar hoy por un abono.'
];

// El abono de hoy SIN comprometer presencia (9). Es el pool que usa
// 'seguimiento' y cualquier etapa que no sea 'visita': pregunta por el
// abono, nunca fija ni insinúa que el gestor va a estar en la puerta.
export const PETICIONES_SOLO_ABONO_IA = [
  'Preg\u00fantale si considera posible realizar alg\u00fan abono el d\u00eda de hoy. Sin pedirle cantidad.',
  'Preg\u00fantale si le es posible abonar hoy a su cuenta. Sin cifras.',
  'Preg\u00fantale si le resulta posible abonar hoy a su cuenta, sin abrir t\u00fa la cifra.',
  'Preg\u00fantale si alcanza a dejar un abono el d\u00eda de hoy. Sin decirle cu\u00e1nto.',
  'Preg\u00fantale si cuenta con la posibilidad de abonar hoy. Sin cantidades.',
  'Preg\u00fantale qu\u00e9 abono le resulta posible hoy, sin sugerirle t\u00fa ninguno.',
  'Preg\u00fantale si hoy puede dejar algo a cuenta. Sin cifras.',
  'P\u00eddele que te comente si hoy le ser\u00eda posible un abono. Sin plazo y sin cantidades.',
  'Preg\u00fantale si hoy le alcanza para un abono. Sin cifras y sin pedirle nada m\u00e1s.'
];

// Cuando la situación no permite exigir el pago —porque no consta el
// impago— el cierre no exige nada: OFRECE. Angel lo pidió así el 21-sep:
// "como el día de hoy me tocó en esta zona, puedo pasar por un abono o
// brindarle información y ver alternativas" — la idea, no la frase fija.
// Encaja con lo que [LA SITUACIÓN] de 'seguimiento' ya permitía y nadie
// usaba: "se ofrece pasar, nunca se anuncia que se va a pasar".
//
// v388→v389: primero se probó puro "pídele que confirme sí/no" —Angel lo
// señaló igual de directo, porque sigue siendo una exigencia aunque sea
// pequeña. Una OFERTA no obliga a responder de una forma concreta, y por
// eso se siente distinto aunque el contenido sea parecido.
//
// LO QUE NO CAMBIA: sigue sin comprometer una hora fija (eso quedó en
// CIERRE_AMARRADO_SUAVE_IA, que prohíbe inventar horarios) y sigue sin
// pedir comprobante como condición. La oferta es de HOY, no de "cuando
// pueda" — eso lo pone el bloque de arriba, no cada entrada.
//
// ── v422 · LO QUE SE OFRECE ES EL ABONO O LA INFORMACIÓN, NO «OPCIONES» ─
// Ocho de las doce ofrecían «platicar qué opciones hay», «explicarle
// alternativas» o «revisar juntos qué se puede hacer», y la [LEY] dice
// lo contrario: sin el bloque del PAX (ni alternativa elegida por el
// gestor) no se nombran salidas, revisiones ni opciones. Ganaba la
// instrucción concreta, como siempre, y salían «platicamos alguna
// alternativa» y «lo revisemos de otra manera», que Angel rechazó. Y
// cuatro cerraban pidiendo aprobación —«si le sirve», «si le parece
// bien», «si le queda bien»—, que también marcó.
//
// Se queda la idea del 21-sep con la mitad que la ley sí permite: pasar
// por el abono o darle la información de su cuenta. El cierre sigue
// siendo una oferta y sigue siendo de hoy.
export const PETICIONES_RESPUESTA_IA = [
  'Ofrécele que, ya que hoy andas por su zona, puedes pasar por su abono o resolverle las dudas que tenga de su cuenta; que decida él y te avise.',
  'Dile que hoy puedes pasarle a recibir el abono o darle la información que necesite de su cuenta; que te haga saber qué prefiere.',
  'Ofrécele tu tiempo de hoy para lo que necesite —recibirle un abono o aclararle dudas de su cuenta— y pídele que te diga qué prefiere.',
  'Cuéntale que, si hoy le conviene, puedes pasar a recibirle el pago o a platicar su situación; que te avise qué prefiere.',
  'Preséntate como quien hoy anda cerca y puede ayudarle con lo que haga falta —recibir su abono o darle información de su cuenta—; ciérralo preguntándole qué prefiere.',
  'Ofrécele pasar hoy mismo, sea para recibir su abono o para aclararle en persona lo que necesite de su cuenta; y pregúntale si hoy es buen momento.',
  'Dile que con gusto pasas hoy, a recibir su abono o a aclararle lo que necesite de su cuenta; que te lo haga saber.',
  'Ofrécele que hoy tienes tiempo para pasar por su abono o para resolverle dudas de su cuenta, y cierra preguntándole cuál prefiere.',
  'Dile que si hoy le funciona, te tiene disponible para el abono o para resolverle dudas de su cuenta; que decida y te lo diga.',
  'Ofrécele acompañarlo hoy con lo que necesite de su cuenta —recibirle su abono o aclararle dudas—; que sea él quien elija.',
  'Hazle saber que, si hoy es buen momento, puedes pasar por el abono o darle la información de su cuenta; sin presionarlo a que elija de inmediato.',
  'Cuéntale que hoy sí tienes tiempo para verlo, ya sea por el abono o para aclararle lo que necesite de su cuenta; que te diga qué le conviene más.'
];

// EL DOCUMENTO TENÍA PROHIBIDO PEDIR CANTIDAD. Su cierre era una línea
// fija: "NO pidas cantidad ni hora: el documento existe para que el
// cliente llame". Eso es notificar, no cobrar — y es justo lo contrario
// del criterio de Angel, que es que el movimiento es de hoy.
// Estas seis exigen respuesta HOY con IMPORTE, en registro de documento.
// El contacto se ofrece como medio para cumplir, nunca como objetivo.
export const PETICIONES_DOC_IA = [
  'Cierra solicitando su respuesta el día de hoy, indicando la cantidad con la que cubrirá el adeudo.',
  'Cierra solicitando que comunique hoy el importe con el que atenderá el adeudo, señalando que su gestor pasa a recibirlo en su domicilio.',
  'Cierra solicitando que indique hoy con qué cantidad dará cumplimiento, y señalando que queda usted a sus órdenes en el teléfono del pie para aplicarla.',
  'Cierra solicitando su respuesta el día de hoy con el importe correspondiente, precisando que no se requiere cubrir la totalidad para iniciar la regularización.',
  'Cierra pidiendo que confirme hoy la cantidad que aplicará, señalando que el abono queda registrado el mismo día.',
  'Cierra solicitando que manifieste hoy el importe con el que atenderá el adeudo y en qué horario puede recibir la visita de cobranza.'
];

/** Una petición al azar del pool que corresponda. */
export function obtenerPeticionIA(soloRespuesta, esDocumento, hayOferta, etapa){
  // v406: «Saber qué pasó» pide que cuente, no una cantidad: pool propio.
  if(etapa === 'dialogo' && DIALOGO_ACTIVO) return PETICIONES_DIALOGO_IA[Math.floor(Math.random()*PETICIONES_DIALOGO_IA.length)];
  // 'visita' es la única etapa donde el gestor de verdad va a estar en la
  // puerta hoy: ahí sí puede prometer hora y cerrar fijándola. 'seguimiento'
  // también puede OFRECER pasar (PETICIONES_RESPUESTA_IA ya lo hace desde
  // v389), pero como oferta condicionada, nunca como cita puesta por él —
  // la hora, si hace falta, la propone el cliente al contestar.
  const pool = esDocumento ? PETICIONES_DOC_IA
             : soloRespuesta ? PETICIONES_RESPUESTA_IA
             : etapa === 'visita' ? PETICIONES_IA
             : PETICIONES_SOLO_ABONO_IA;
  // ── EL CIERRE TAMBIÉN CEDÍA LA CANTIDAD ────────────────────────────
  // Con una cifra autorizada encima, "dime con qué cantidad entras hoy"
  // es una segunda oferta metida justo en la última línea, que es donde
  // más pesa. Eran 5 de las 19 peticiones de los tres pools, y salían en
  // el 23% de las combinaciones con oferta capturada.
  //
  // No se tocan los pools —están protegidos y auditar-prompts mide su
  // cobertura— y no se vacían: si el filtro dejara la bolsa sin nada, se
  // sortea del pool entero, que es peor que quedarse sin cierre.
  if(hayOferta){
    // v318: las tres primeras alternativas nuevas —«¿le sale un abono
    // hoy?»— también ceden cuando hay cifra autorizada, aunque no
    // nombren ninguna: preguntar si le sale ALGO reabre lo que el PAX ya
    // cerró. Se reconocen por su verbo, no por la palabra "cantidad".
    // v349: las doce peticiones nuevas del eje abono ceden igual, y seis
    // de ellas no usaban ninguno de los verbos que este filtro conocía
    // —«está en su capacidad», «le alcanza para un abono», «cabe un
    // abono», «le sale abonar»—, así que habrían pasado el filtro y
    // abierto una segunda negociación en el último renglón. Se añaden por
    // su verbo, que es como se reconocen las demás.
    //
    // También entra 'la cantidad que aplicar', del pool de documento: esa
    // entrada deja el importe a criterio del cliente y no casaba con
    // 'qué cantidad' porque el orden de las palabras es el contrario.
    const CEDE = /con qu[eé] cantidad|qu[eé] cantidad|la cantidad (?:la determina|que aplicar)|no se requiere cubrir|cu[aá]nto puede|cifra, aunque sea aproximada|el importe correspondiente|le sale (?:hacer un abono|un abono|abonar|algo)|tendr[íi]a manera de (?:hacer un abono|abonar)|le ser[íi]a posible (?:un abono|abonar)|puede abonar|est[aá] en su capacidad|le alcanza para un abono|cabe un abono/i;
    const libres = pool.filter(x => !CEDE.test(String(x)));
    if(libres.length) return libres[Math.floor(Math.random()*libres.length)];
  }
  return pool[Math.floor(Math.random()*pool.length)];
}

/**
 * Palancas de persuasión para este mensaje.
 *
 * ROTAN DE VERDAD, y esto es lo que arreglaba el fallo real: el pool de
 * argumentos viejo se filtraba por perfil hasta dejar TRES grupos fijos,
 * y en extensión larga se tomaban los tres — o sea que un cliente
 * batallozo recibía la MISMA combinación de temas toda su vida, y solo
 * cambiaba la redacción. Una combinación posible, cero rotación.
 *
 * Aquí el perfil ORDENA la preferencia, no amputa el pool: los favoritos
 * salen más seguido pero ninguno queda excluido para siempre.
 *
 * @param {string} perfil  'buena'|'regular'|'batallozo'|null
 * @param {number} cuantas 1 en corto, 2 normal, 3 largo
 * @param {Array}  gastadas palancas usadas en los últimos mensajes a este
 *                 cliente: bajan al fondo, no se prohíben.
 */
/**
 * Palancas PSICOLÓGICAS (por qué se mueve la persona). Eje distinto del de
 * BENEFICIOS_IA, que dice qué produce el dinero. Un mensaje lleva de los dos.
 */
export function obtenerPersuasionIA(perfil, cuantas, gastadas, datos){
  // ── LAS PALANCAS CON REQUISITO SE APAGAN POR CONSTRUCCIÓN ─────────
  // 'oferta_autorizada' solo existe si el gestor capturó el monto del
  // PAX. No se deja a que el modelo se acuerde de no inventarla: si el
  // dato no está, la palanca no entra al sorteo y no hay nada que
  // recordar. Un dato inventado que el cliente detecta te quema para
  // todos los mensajes siguientes, no solo para ése.
  const d = datos || {};
  // ── CON CIFRA FIJADA, LOS MOVIMIENTOS QUE CEDEN LA CANTIDAD SALEN ──
  // Con pago sugerido el mensaje PIDE una cantidad concreta. Todo lo que
  // se la devuelva al cliente contradice esa peticion, y una instruccion
  // concreta le gana siempre a una prohibicion abstracta: no basta con
  // prohibirlo en la [LEY], hay que quitar la fuente.
  //
  // Aqui son dos, y las dos pesan mucho con perfil 'regular':
  //   · 'compromiso' (peso 4) — llevalo a que EL diga una cantidad, no
  //     tu; quien pone su propia cifra la cumple mas.
  //   · 'facilidad'  (peso 3) — no necesita el completo, le recibes el
  //     parcial; anticipa que no trae completo.
  //
  // Se filtra por MOVIMIENTO y no por palanca: a 'compromiso' le quedan
  // tres movimientos sobre el momento y la confirmacion, que siguen
  // valiendo con una cifra puesta, y a 'facilidad' le queda el suyo
  // sobre lo poco que cuesta contestar. Si a una palanca no le quedara
  // ninguno, esa si saldria entera del sorteo.
  const vivas = PERSUASION_IA
    .filter(p => !p.requiere || !!d[p.requiere])
    .map(p => d.cifraFijada ? { ...p, mov: p.mov.filter(t => !RX_CEDE_CANTIDAD_IA.test(t)) } : p)
    .filter(p => p.mov && p.mov.length);
  const n = Math.max(1, Math.min(cuantas || 2, vivas.length));
  const usadas = new Set(gastadas || []);
  // Peso por perfil. No es exclusión: es preferencia.
  const PESO = {
    // Cumplido: su identidad de buen pagador es la palanca más fuerte.
    buena:     {consistencia:4, compromiso:3, prueba_social:3, reciprocidad:2, escasez:2, oferta_autorizada:3, facilidad:1},
    regular:   {compromiso:4, escasez:3, facilidad:3, oferta_autorizada:4, prueba_social:2, reciprocidad:2, consistencia:1},
    // Batalla para pagar: la vara baja y el esfuerzo del gestor pesan
    // más que cualquier apelación a su identidad o al grupo.
    batallozo: {facilidad:4, reciprocidad:4, compromiso:3, escasez:3, oferta_autorizada:4, prueba_social:1, consistencia:1}
  };
  const peso = PESO[perfil] || {compromiso:3, escasez:3, oferta_autorizada:4, prueba_social:2, reciprocidad:2, facilidad:2, consistencia:2};

  const bolsa = [];
  for(const p of vivas){
    let k = peso[p.v] || 1;
    if(usadas.has(p.v)) k = 1;   // recién usada: al fondo, nunca fuera
    for(let i=0;i<k;i++) bolsa.push(p);
  }
  const salen = [];
  while(salen.length < n && bolsa.length){
    const i = Math.floor(Math.random()*bolsa.length);
    const p = bolsa[i];
    if(!salen.some(x=>x.v===p.v)) salen.push(p);
    bolsa.splice(i,1);
  }
  return salen.map(p => ({ v:p.v, txt: p.mov[Math.floor(Math.random()*p.mov.length)] }));
}

// ── LA VENTANA ──────────────────────────────────────────────────────
//
// El cierre pedía "hoy" o dejaba la puerta abierta a "cuando pueda". Lo
// primero se rechaza cuando el cliente no tiene hoy; lo segundo no se
// contesta nunca. Dos días con dos opciones concretas es una decisión
// fácil de tomar y difícil de posponer.
//
// LO QUE ESTE BLOQUE NO HACE, Y ES DELIBERADO. No anuncia consecuencias
// atadas a la fecha, no inventa plazos de autorización (esos salen del
// PAX o no existen) y no amenaza con escalamiento. El CPF 284 Bis
// permite informar consecuencias REALES; anunciar una que no va a
// ocurrir es delito. La urgencia de aquí se apoya SOLO en hechos:
// la ruta del gestor, el día de pago del cliente y el ciclo semanal.
// ── LA VENTANA, RETIRADA COMO BLOQUE (v253) ────────────────────────
// Aquí vivía [LA VENTANA], que le explicaba al modelo la regla de las 48
// horas. Se retiró porque hacía justo lo que había que evitar: enseñarle
// el concepto acaba con el modelo diciéndolo. "Tiene 48 horas" es un
// ultimátum aunque no se anuncie qué pasa al final, y se nota.
//
// La ventana ahora es RESULTADO, no anuncio. La construyen dos piezas
// que no la nombran nunca:
//   · La forma 'ruta' de ESCASEZ_IA — confirma hoy, voy mañana.
//   · CIERRE_AMARRADO_IA — la petición nombra un momento concreto y
//     cercano, y no ofrece nada más lejos.

