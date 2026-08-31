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
import { aislarContenidoNoConfiable } from './ia-guardrail.js';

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
  const es3 = String(modelo || '').startsWith('gemini-3');
  const cfg = {
    maxOutputTokens: es3 ? p.tokens3 : p.tokensLite,
    temperature: p.temperature,
    thinkingConfig: es3 ? { thinkingLevel: p.pensar3 } : { thinkingBudget: p.pensarLite },
  };
  if (p.topP != null) cfg.topP = p.topP;
  return cfg;
}

export const ETAPAS_IA = [
  {
    v:'visita',
    l:'📍 Visita hoy',
    montoDefault:true,
    instr:`Hoy el gestor visitó o tiene programada visita a este cliente en su ruta, por lo que SABE CON CERTEZA que el cliente sigue en atraso (no ha pagado).
- Tono firme y afirmativo: puede afirmar directamente que continúa el atraso.
- La visita se menciona como LOGÍSTICA, no como consecuencia: "hoy tengo su zona", "paso por su domicilio". PROHIBIDO plantearla como lo que ocurrirá si no paga —"de no resolverse hoy se realizará visita"— : eso es intimidar con la gestión, y se le escribe a alguien cuya puerta se va a tocar otras cuarenta semanas.
- NO menciones contactar o visitar referencias, familiares, compañeros de trabajo o su empleo — el contrato no autoriza ni respalda gestionar el cobro con terceros ajenos al crédito.
- El cierre lo pone la petición del ENCARGO. No agregues otra petición además de ésa.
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
  {v:'corto',     l:'✂️ Corto',     instr:'2 a 3 líneas, solo lo esencial'},
  {v:'normal',    l:'📄 Normal',    instr:'4 a 6 líneas'},
  {v:'detallado', l:'📚 Detallado', instr:'8 a 12 líneas, con espacio para explicar el contexto y las opciones de pago'}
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
  {todas:true, etapas:['visita','seguimiento'], txt:'Apóyate sobre todo en el dato concreto de su crédito (su cuota, su día de pago).'},
  {todas:true, etapas:['visita','seguimiento'], txt:'Apóyate sobre todo en el beneficio de quedar al corriente y dejar el pendiente atrás.'},
  {todas:true, etapas:['visita','seguimiento'], txt:'Apóyate sobre todo en facilitarle el paso: que responderte le tome un segundo.'},
  {todas:true, etapas:['visita','seguimiento'], txt:'Apóyate sobre todo en el trato directo: que sabe con quién está tratando y que no lo van a andar pasando de un lado a otro.'},
  {todas:true, etapas:['visita','seguimiento'], txt:'Apóyate sobre todo en el avance que ya lleva del plan, que es suyo y no conviene desperdiciar.'},
  {todas:true, etapas:['visita','seguimiento'], txt:'Apóyate sobre todo en quitarle el peso de encima: dejarlo resuelto es dejar de pensarlo cada semana.'},
  {todas:true, etapas:['visita','seguimiento'], txt:'Apóyate sobre todo en que tú te acomodas a él —horario, forma, cantidad— y no al revés.'},

  // VISITA HOY — hay un pendiente constatado y el gestor va a estar ahí.
  // Es la única que puede empujar a resolver hoy sin condicionales.
  {etapas:['visita'], txt:'Apóyate sobre todo en lo fácil que es resolverlo hoy mismo.'},
  {etapas:['visita'], txt:'Apóyate sobre todo en pedir una respuesta concreta: cuánto y cuándo.'},
  {etapas:['visita'], txt:'Apóyate sobre todo en que el tiempo corre y conviene no dejarlo pasar más.'},
  {etapas:['visita'], txt:'Apóyate sobre todo en la claridad: que quede clarísimo qué sigue después de este mensaje.'},
  {etapas:['visita'], txt:'Apóyate sobre todo en que ya andas por su rumbo: el esfuerzo del viaje ya está hecho y aprovecharlo no le cuesta nada.'},
  {etapas:['visita'], txt:'Apóyate sobre todo en evitarle la espera: si contesta ahora, no tiene que estar pendiente de a qué hora le tocan.'},
  {etapas:['visita'], txt:'Apóyate sobre todo en la parcialidad: que no necesita traer el total para que la visita sirva de algo.'},
  {etapas:['visita'], txt:'Apóyate sobre todo en darle el control de la cita: que elija él la hora en vez de que se la impongas.'},
  {etapas:['visita'], txt:'Apóyate sobre todo en la discreción del arreglo: se ve contigo, se resuelve contigo, y ahí se queda.'},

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

export function obtenerSemillaVariabilidadIA(etapaValor){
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
  const pool = permitidos.length ? permitidos : (universales.length ? universales : ANGULOS_IA);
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
export const EJEMPLOS_FEWSHOT_IA = {
  // ── VISITA HOY ────────────────────────────────────────────────────
  // El gestor constató el atraso y va a pasar. La visita se menciona como
  // LOGÍSTICA —"tengo su zona hoy"—, nunca como advertencia: anunciarla
  // como consecuencia es lo que llena el REDECO de quejas, y además se le
  // habla a alguien cuya puerta se va a tocar otras cuarenta semanas.
  //
  // beneficio / petición, uno distinto por ejemplo:
  //   1 base_intereses + fin_gestiones · cantidad y medio
  //   2 no_acumular                    · solo cantidad, frase seca
  //   3 avance + historial             · cantidad y hora
  //   4 a_su_medida                    · elegir medio
  //   5 trato_directo + registro       · confirmar que hoy queda
  //   6 fin_gestiones + avance         · una cifra aproximada
  //   7 historial + base_intereses     · respuesta hoy, no el pago
  visita: [
    `"¿Qué tal, Rafael Contreras González? Soy Ubaldo, de Controla Mx, gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\nHoy tengo su zona en el recorrido y prefiero escribirle antes de pasar, para que podamos darle salida a este tema de una vez.\n\nMi registro marca un atraso de [semanas] semanas, lo cual suma [monto] que le están cargando a su cuenta.\n\nEsto lo resolvemos directamente entre usted y yo, y con la cuenta al corriente se terminan las gestiones por este asunto.\n\nDígame qué cantidad puede cubrir hoy y por qué medio le queda mejor realizarlo, para registrarlo de inmediato.\n\nControla Mx | Gestor asignado"`,
    `"Buen día, Kenia Judith Ruvalcaba Hernández. Le escribe Ubaldo, de Controla Mx, gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\nHoy me toca su colonia y su cuenta aparece pendiente en mi registro: [semanas] semanas, [monto].\n\nLe escribo porque la próxima semana llega igual y lo que hoy es una cantidad manejable se convierte en el doble si lo dejamos pasar.\n\n¿Con cuánto entra hoy?\n\nControla Mx | Gestor asignado"`,
    `"Jorge Alberto Yáñez Espinoza, buenas tardes. Soy Ubaldo, de Controla Mx, y llevo su cuenta con Banco Azteca ([número de cliente]).\n\nPaso hoy por su domicilio y quería avisarle antes para que no lo tome por sorpresa.\n\nMi registro marca [semanas] semanas de atraso, que suman [monto].\n\nUsted ya lleva recorrida buena parte del plan y le falta menos de lo que ya hizo; ese avance es suyo y hoy está en juego.\n\nY lo que abone hoy lo capturo en el momento, así que le queda constancia de una vez.\n\nDígame qué cantidad va a tener y a qué hora, para organizar mi recorrido.\n\nControla Mx | Gestor asignado"`,
    `"Le escribe Ubaldo, de Controla Mx, Rafael Contreras González: soy el gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\nHoy ando por su rumbo y su cuenta trae [semanas] semanas pendientes, [monto] en total.\n\nNo necesito que junte el completo. La cantidad la pone usted; lo único que necesito es que sea hoy.\n\nElija el medio que le quede más a la mano y dígame con cuánto entra por ahí.\n\nControla Mx | Gestor asignado"`,
    `"Kenia Judith Ruvalcaba Hernández, le saluda Ubaldo, de Controla Mx, encargado de su cuenta con Banco Azteca ([número de cliente]).\n\nHoy tengo su calle en el recorrido y prefiero adelantarle el tema por aquí.\n\nSegún mi registro, su cuenta acumula [semanas] semanas por [monto].\n\nEsto lo resolvemos directamente entre usted y yo, sin que tenga que ir a ninguna ventanilla ni explicarle el caso a nadie más.\n\nLo que abone hoy lo capturo en el momento y le confirmo que quedó asentado.\n\nConfírmeme que hoy queda y dígame de cuánto.\n\nControla Mx | Gestor asignado"`,
    `"Buenas, Jorge Alberto Yáñez Espinoza. Soy Ubaldo, gestor de Controla Mx asignado a su crédito con Banco Azteca ([número de cliente]).\n\nHoy paso por su zona. Su cuenta figura con [semanas] semanas de rezago, [monto].\n\nCerrar esto le quita el pendiente de encima y deja de aparecer en el seguimiento semanal.\n\nAdemás está más cerca del final del plan que del principio, y sería una lástima frenar aquí lo que ya lleva andado.\n\nRespóndame con una cifra, aunque sea aproximada, para saber con qué cuento hoy.\n\nControla Mx | Gestor asignado"`,
    `"¿Qué tal, Rafael Contreras González? Soy Ubaldo, de Controla Mx, gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\nSu cuenta aparece hoy en mi recorrido con [semanas] semanas pendientes, que suman [monto].\n\nEsto lo resolvemos directamente entre usted y yo, sin que tenga que ir a ninguna ventanilla.\n\nY lo que abone hoy lo capturo en el momento, así que le queda constancia de una vez.\n\nNecesito su respuesta hoy, no la confirmación del pago: dígame de qué cantidad estamos hablando.\n\nControla Mx | Gestor asignado"`,
    // ── BANDA CORTA — 2 a 3 párrafos ─────────────────────────────────
    `"Buen día, Rafael Contreras González. Le escribe Ubaldo, de Controla Mx, gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\nHoy tengo su zona y mi registro marca [semanas] semanas por [monto].\n\n¿Con cuánto entra hoy?\n\nControla Mx | Gestor asignado"`,
    `"Kenia Judith Ruvalcaba Hernández, le saluda Ubaldo, de Controla Mx, encargado de su cuenta con Banco Azteca ([número de cliente]): hoy paso por su calle y su cuenta figura con [monto] pendiente.\n\nDígame qué cantidad puede cubrir hoy y por qué medio.\n\nControla Mx | Gestor asignado"`
  ],
  // ── NO SÉ SI YA PAGÓ ──────────────────────────────────────────────
  // La bifurcación que definió Angel: se pregunta, y si la respuesta es
  // que no, ENTONCES necesita abonar. Eso preserva la premisa —no se
  // afirma el impago— y aun así exige hoy. Ninguno da por hecho el
  // atraso; la exigencia vive siempre en la rama del "si no".
  seguimiento: [
    `"Buen día, Rafael Contreras González. Le escribe Ubaldo, de Controla Mx, gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\nLe escribo para confirmar un movimiento con usted antes de darlo por hecho: su pago de esta semana, ¿ya lo realizó o todavía está pendiente?\n\nSi ya lo hizo, mándeme el comprobante y lo registro de inmediato; con eso queda cerrado el tema.\n\nY si todavía no, entonces lo que necesito es que realice un abono hoy mismo. La cantidad la decide usted; lo único que necesito es que sea hoy.\n\nDígame en cuál de los dos casos está, y si es el segundo, con qué cantidad entra hoy.\n\nControla Mx | Gestor asignado"`,
    `"Kenia Judith Ruvalcaba Hernández, buenas tardes. Soy Ubaldo, de Controla Mx, y llevo su cuenta con Banco Azteca ([número de cliente]).\n\nEn mi registro no aparece todavía su pago de esta semana, y antes de asumir nada prefiero preguntárselo directamente: ¿ya quedó?\n\nSi la respuesta es sí, con el comprobante lo dejo asentado hoy mismo y no vuelve a aparecer en el seguimiento.\n\nSi es no, entonces necesito que abone hoy: la semana que viene llega igual, y dos juntas cuestan el doble de trabajo.\n\nMándeme el comprobante si ya pagó, o la cantidad si no.\n\nControla Mx | Gestor asignado"`,
    `"Le escribe Ubaldo, de Controla Mx, Jorge Alberto Yáñez Espinoza: soy el gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\nUna sola pregunta y la respuesta la necesito hoy: ¿su pago de esta semana está hecho?\n\nSe lo pregunto porque mi registro puede ir atrás y prefiero oírlo de usted que suponerlo.\n\nSi está hecho, perfecto, y su cuenta sale del seguimiento de esta semana.\n\nY si no lo está, entonces hoy tiene que entrar algo a esa cuenta. Lo que usted pueda, pero hoy.\n\nRespóndame en una línea cuál de las dos situaciones aplica.\n\nControla Mx | Gestor asignado"`,
    `"Rafael Contreras González, le saluda Ubaldo, de Controla Mx, encargado de su cuenta con Banco Azteca ([número de cliente]).\n\n¿Ya realizó su pago de esta semana, o quedó pendiente?\n\nEsto lo vemos usted y yo por este medio, sin que tenga que ir a ningún lado.\n\nSi ya está, mándeme el comprobante y lo capturo en el momento.\n\nY si no, entonces necesita cubrir hoy la cantidad que pueda; usted la decide, yo solo necesito que sea hoy.\n\nConfírmeme el movimiento hoy, y si no está hecho dígame con cuánto lo cubre.\n\nControla Mx | Gestor asignado"`,
    `"Buenas, Kenia Judith Ruvalcaba Hernández. Soy Ubaldo, gestor de Controla Mx asignado a su crédito con Banco Azteca ([número de cliente]).\n\nAntes de seguir con mi recorrido necesito aclarar una cosa con usted: su pago de esta semana, ¿ya se hizo?\n\nSi sí, con el comprobante lo doy por visto y se termina el seguimiento por este asunto.\n\nSi no, entonces necesito un abono hoy. Le falta menos de lo que ya lleva pagado del plan, y no es momento de frenar.\n\nAcláreme hoy la situación de su pago, y si está pendiente, dígame con qué cantidad la cubre.\n\nControla Mx | Gestor asignado"`,
    `"¿Qué tal, Jorge Alberto Yáñez Espinoza? Soy Ubaldo, de Controla Mx, gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\nLe escribo por su pago de esta semana: no me aparece registrado y quiero confirmarlo con usted antes de darlo por pendiente.\n\nSi ya lo realizó, con el comprobante lo asiento hoy y queda constancia de una vez.\n\nY si no, entonces hoy hay que abonar. No hace falta el completo, y le falta menos de lo que ya lleva pagado del plan.\n\nDígame en cuál de los dos casos está, y si es el segundo, de qué cantidad hablamos.\n\nControla Mx | Gestor asignado"`,
    // ── BANDA CORTA — 2 a 3 párrafos ─────────────────────────────────
    `"Buenas, Jorge Alberto Yáñez Espinoza. Soy Ubaldo, gestor de Controla Mx asignado a su crédito con Banco Azteca ([número de cliente]).\n\nSu pago de esta semana, ¿ya lo realizó? Si sí, mándeme el comprobante; si no, necesito que abone hoy.\n\nDígame en cuál de los dos está.\n\nControla Mx | Gestor asignado"`,
    `"Rafael Contreras González, le escribe Ubaldo, de Controla Mx, gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\n¿Su pago de esta semana ya quedó, o sigue pendiente? Si sigue pendiente, hoy tiene que entrar algo.\n\nRespóndame hoy con la cantidad.\n\nControla Mx | Gestor asignado"`,
    // 2 cuerpos + firma = banda corta real. Las dos que había medían 4.
    `"Rafael Contreras González, soy Ubaldo de Controla Mx, gestor de su cuenta con Banco Azteca ([número de cliente]): ¿su pago de esta semana ya quedó, o sigue pendiente? Si sigue pendiente, hoy tiene que entrar algo.\n\nRespóndame hoy con la cantidad.\n\nControla Mx | Gestor asignado"`,
    `"Buen día, Kenia Judith Ruvalcaba Hernández. Le escribe Ubaldo, de Controla Mx, de su cuenta con Banco Azteca ([número de cliente]).\n\n¿Ya realizó su pago? Si sí, mándeme el comprobante hoy; si no, dígame con qué cantidad entra.\n\nControla Mx | Gestor asignado"`
  ],
  // ── NOTIFICACIÓN FORMAL ───────────────────────────────────────────
  // Registro de documento. Cada una expone un beneficio distinto de
  // regularizar; ninguna anuncia demanda, embargo ni despacho, y el único
  // plazo que aparece es el de la autorización del PAX, que sí vence.
  notificacion: [
    `"NOTIFICACIÓN DE ADEUDO VENCIDO\nC. Kenia Judith Ruvalcaba Hernández\nPresente.\n\nPor este medio le informo que su crédito con Banco Azteca ([número de cliente]) registra un saldo vencido y exigible de [monto].\nLa cantidad señalada cuenta con autorización para cubrirse dentro de las próximas 24 horas; concluido ese término la autorización se pierde y tendría que solicitarse nuevamente, sin garantía de los mismos términos.\nCubrirla deja su cuenta al corriente y concluye el seguimiento por este asunto.\nSolicito su respuesta el día de hoy, indicando la cantidad con la que cubrirá el adeudo.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"AVISO DE SALDO VENCIDO Y EXIGIBLE\nC. Jorge Alberto Yáñez Espinoza\nPresente.\n\nSu cuenta con Banco Azteca ([número de cliente]) mantiene a la fecha un saldo vencido de [monto], sin que se haya recibido el pago correspondiente.\nEl interés se calcula sobre el saldo insoluto, por lo que cualquier cantidad que cubra reduce la base sobre la cual se sigue generando.\nUna vez cubierto el adeudo, la cuenta deja de figurar en gestión de cobranza.\nQuedo a la espera de su indicación el día de hoy sobre el monto a cubrir.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"NOTIFICACIÓN DE CUENTA EN ATRASO\nC. Rafael Contreras González\nPresente.\n\nLe comunico que su crédito con Banco Azteca ([número de cliente]) se encuentra vencido y exigible por [monto], correspondiente a [semanas] parcialidades no cubiertas.\nEl adeudo puede resolverse directamente conmigo, sin necesidad de acudir a sucursal ni realizar trámite adicional.\nEl abono que realice queda registrado el mismo día y se le confirma su aplicación.\nLe solicito comunicar hoy la cantidad con la que dará cumplimiento.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"AVISO DE ADEUDO PENDIENTE\nC. Kenia Judith Ruvalcaba Hernández\nPresente.\n\nSu crédito con Banco Azteca ([número de cliente]) presenta un adeudo vencido de [monto] a la fecha del presente.\nNo se requiere cubrir la totalidad para iniciar la regularización; la cantidad la determina usted conforme a su posibilidad.\nA mayor abono, menor el saldo sobre el que continúan calculándose los intereses ordinarios y moratorios.\nSolicito su respuesta el día de hoy con el importe correspondiente y el medio por el que lo cubrirá.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"NOTIFICACIÓN DE SALDO EN MORA\nC. Jorge Alberto Yáñez Espinoza\nPresente.\n\nLe informo que su crédito con Banco Azteca ([número de cliente]) presenta un saldo vencido de [monto] a la fecha.\nDe acuerdo con mi registro, el plan pactado se encuentra avanzado en su mayor parte; regularizar lo pendiente permite concluirlo conforme a lo convenido.\nUna vez cubierto el adeudo, la cuenta deja de figurar en gestión de cobranza.\nQuedo al pendiente de su respuesta el día de hoy.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"NOTIFICACIÓN DE CUENTA VENCIDA\nC. Rafael Contreras González\nPresente.\n\nPor este conducto le comunico que su crédito con Banco Azteca ([número de cliente]) se encuentra vencido y exigible por la cantidad de [monto].\nEl adeudo se mantiene reportado ante las Sociedades de Información Crediticia mientras no se regularice; cubrirlo restituye su historial de pagos.\nMe encuentro disponible en el teléfono que aparece al pie para su aplicación inmediata.\nLe solicito indicar hoy el importe con el que cubrirá el adeudo.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    // ── BANDA CORTA — 2 a 3 renglones de cuerpo ──────────────────────
    `"NOTIFICACIÓN DE ADEUDO VENCIDO\nC. Rafael Contreras González\nPresente.\n\nLe informo que su crédito con Banco Azteca ([número de cliente]) registra un saldo vencido y exigible de [monto].\nSolicito su respuesta el día de hoy con el importe que cubrirá.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"AVISO DE CUENTA VENCIDA\nC. Kenia Judith Ruvalcaba Hernández\nPresente.\n\nSu crédito con Banco Azteca ([número de cliente]) presenta un adeudo vencido de [monto], correspondiente a [semanas] parcialidades no cubiertas.\nQuedo a la espera de su indicación hoy sobre la cantidad y el medio.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    // ── BANDA LARGA — 8 a 12 renglones de cuerpo ─────────────────────
    `"NOTIFICACIÓN DE ADEUDO VENCIDO Y EXIGIBLE\nC. Jorge Alberto Yáñez Espinoza\nPresente.\n\nPor este conducto le comunico que su crédito con Banco Azteca ([número de cliente]) se encuentra vencido y exigible por la cantidad de [monto].\nDicho importe corresponde a [semanas] parcialidades no cubiertas conforme al plan de pagos convenido.\nDe acuerdo con mi registro, el plan se encuentra avanzado en su mayor parte, por lo que lo pendiente representa una fracción de lo ya cumplido.\nRegularizar la cuenta permite concluirlo en los términos originalmente pactados.\nUna vez cubierto el adeudo, su cuenta deja de figurar en gestión de cobranza y concluye el seguimiento por este asunto.\nNo se requiere cubrir la totalidad para iniciar la regularización: la cantidad la determina usted conforme a su posibilidad.\nEl abono que realice queda registrado el mismo día y se le confirma su aplicación, sin necesidad de acudir a sucursal.\nMe encuentro disponible en el teléfono que aparece al pie para atenderlo directamente.\nLe solicito indicar hoy el importe con el que dará cumplimiento y el medio por el que lo realizará.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"NOTIFICACIÓN DE CUENTA EN ATRASO\nC. Rafael Contreras González\nPresente.\n\nLe comunico que su crédito con Banco Azteca ([número de cliente]) se encuentra vencido y exigible por [monto].\nEl importe corresponde a las parcialidades pendientes a la fecha del presente, sin que se haya recibido el pago respectivo.\nEl adeudo se mantiene reportado ante las Sociedades de Información Crediticia mientras no se regularice.\nCubrirlo restituye su historial de pagos y lo mantiene como sujeto de crédito ante la institución.\nExiste la posibilidad de resolverlo directamente conmigo, sin trámite adicional ni desplazamiento de su parte.\nLa cantidad con la que inicie la regularización queda a su determinación.\nLo que abone se aplica el mismo día y se le confirma en el momento.\nQuedo a sus órdenes en el teléfono señalado al pie de este aviso.\nSolicito su respuesta el día de hoy, indicando la cantidad con la que cubrirá el adeudo.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`
  ],
  // 'ultima' NO la ofrece la pantalla Mensaje desde v297, pero el CENTRO
  // DE ENVÍO sí: su selector recorre ETAPAS_IA, que la conserva. Quitar
  // estos ejemplos dejó a la tanda enseñando los de 'seguimiento' —lo cazó
  // el arnés—. Se quedan mientras esa pantalla la siga ofreciendo.
  ultima: [
    `"Buen día, Kenia Judith Ruvalcaba Hernández. Le escribe Ubaldo, de Controla Mx, gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\nSu cuenta continúa sin regularizarse: [semanas] semanas, [monto].\n\nTodavía se puede resolver directamente conmigo. Dígame hoy con qué cantidad entra.\n\nControla Mx | Gestor asignado"`,
    `"Jorge Alberto Yáñez Espinoza, buenas tardes. Soy Ubaldo, de Controla Mx, y llevo su cuenta con Banco Azteca ([número de cliente]).\n\nMi registro sigue marcando su cuenta como vencida, por [monto].\n\nTodavía se puede resolver directamente conmigo, sin que tenga que acudir a ninguna ventanilla.\n\nNecesito su respuesta hoy: ¿de qué cantidad hablamos?\n\nControla Mx | Gestor asignado"`,
    `"Le escribe Ubaldo, de Controla Mx, Rafael Contreras González: soy el gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\nSu cuenta permanece vencida por [monto], correspondiente a [semanas] semanas.\n\nUsted lleva recorrida la mayor parte del plan; concluirlo conforme a lo pactado depende de regularizar lo pendiente.\n\nCubierto el adeudo, su cuenta deja de figurar en gestión y se terminan las notificaciones.\n\nDígame hoy qué cantidad puede cubrir y por qué medio.\n\nControla Mx | Gestor asignado"`,
    // Banda corta: la tanda la pide y no había ninguno de 3 párrafos.
    `"Jorge Alberto Yáñez Espinoza, soy Ubaldo de Controla Mx, gestor de su cuenta con Banco Azteca ([número de cliente]): su cuenta continúa sin regularizarse, [monto].\n\nNecesito su respuesta hoy con la cantidad que va a cubrir.\n\nControla Mx | Gestor asignado"`,
    `"Kenia Judith Ruvalcaba Hernández, le escribe Ubaldo, de Controla Mx, de su crédito con Banco Azteca ([número de cliente]).\n\nSu cuenta sigue vencida por [monto]. Dígame hoy con qué cantidad entra.\n\nControla Mx | Gestor asignado"`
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
  `"NOTIFICACIÓN DE ADEUDO VENCIDO\nC. Rafael Contreras González\nPresente.\n\nPor este conducto le informo que su crédito con Banco Azteca ([número de cliente]) se encuentra vencido y exigible.\nEl adeudo corresponde a las parcialidades no cubiertas conforme al plan de pagos convenido.\nDe acuerdo con mi registro, el plan se encuentra avanzado en su mayor parte, por lo que lo pendiente representa una fracción de lo ya cumplido.\nRegularizarlo permite concluirlo en los términos originalmente pactados.\nUna vez cubierto, su cuenta deja de figurar en gestión de cobranza y concluye el seguimiento por este asunto.\nNo se requiere cubrir la totalidad para iniciar la regularización: la cantidad la determina usted conforme a su posibilidad.\nLo que abone queda registrado el mismo día y se le confirma su aplicación, sin necesidad de acudir a sucursal.\nMe encuentro disponible en el teléfono que aparece al pie.\nLe solicito indicar hoy el importe con el que dará cumplimiento.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`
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
  // Se quedaron en el registro viejo cuando se reescribió el pool normal:
  // "don Jorge", "¿le caigo?", "¿le parece?". Aquí el riesgo propio del
  // largo no es sonar igual entre ellos, es RELLENAR — un esqueleto de
  // cuatro partes estirado a diez renglones se resuelve repitiendo la
  // misma idea con otras palabras. Por eso cada uno NOMBRA MÁS COSAS, no
  // dice más sobre las mismas.
  visita: [
    `"Buen día, Rafael Contreras González. Le escribe Ubaldo, de Controla Mx, gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\nHoy tengo su colonia dentro del recorrido y quería adelantarle el asunto antes de pasar.\n\nSu cuenta figura con [semanas] semanas pendientes, que suman [monto].\n\nLe aviso con tiempo para que lo organice como mejor le sirva, no para tomarlo por sorpresa.\n\nUsted lleva recorrida buena parte del plan y le falta menos de lo que ya cumplió; ese avance es suyo.\n\nNo necesito que junte el total: la cantidad la decide usted y con lo que entre hoy ya avanzamos.\n\nLo que abone lo capturo en el momento y le confirmo que quedó aplicado.\n\nDígame qué cantidad va a tener y por qué medio la va a cubrir, para registrarla de inmediato.\n\nControla Mx | Gestor asignado"`,
    `"Kenia Judith Ruvalcaba Hernández, le saluda Ubaldo, de Controla Mx, encargado de su cuenta con Banco Azteca ([número de cliente]).\n\nHoy me toca su zona y su crédito continúa con el pago pendiente: [semanas] semanas, [monto].\n\nLe escribo por aquí para que no tenga que resolverlo con prisas cuando yo toque la puerta.\n\nEsto lo vemos directamente usted y yo, sin que tenga que acudir a ninguna ventanilla ni explicarle el caso a nadie más.\n\nDejarlo al corriente cierra el asunto y su cuenta deja de aparecer en el seguimiento semanal.\n\nLa próxima semana llega igual, y dos juntas se vuelven una cantidad mucho menos manejable.\n\nPor eso conviene que hoy entre algo, aunque no sea el completo.\n\nConfírmeme que hoy queda y dígame de cuánto estamos hablando.\n\nControla Mx | Gestor asignado"`,
    `"Le escribe Ubaldo, de Controla Mx, Jorge Alberto Yáñez Espinoza: soy el gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\nHoy traigo su calle en el recorrido y su cuenta continúa pendiente por [monto].\n\nEse importe corresponde a [semanas] parcialidades que no se han cubierto.\n\nSe lo planteo por escrito porque prefiero que sepa a qué voy y con qué números trabajo.\n\nNo hace falta la totalidad para empezar: el tamaño del abono lo determina usted.\n\nY una vez cubierto, deja de figurar en gestión y se terminan los avisos por este asunto.\n\nNo hace falta la totalidad para empezar: el tamaño del abono lo determina usted.\n\nRespóndame con una cifra, aunque sea aproximada, para saber con qué cuento hoy.\n\nControla Mx | Gestor asignado"`
  ],
  // Ninguno afirma el impago, tampoco en largo: es donde más fácil se cae,
  // porque con diez renglones el modelo busca qué decir y lo primero que
  // encuentra es dar el atraso por hecho. La exigencia vive siempre en la
  // rama del "si no".
  seguimiento: [
    `"Buen día, Rafael Contreras González. Le escribe Ubaldo, de Controla Mx, gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\nLe escribo para confirmar con usted su pago de esta semana antes de darlo por pendiente.\n\nEn lo que llevo capturado no aparece todavía, y eso a veces se debe a que el movimiento tarda en reflejarse.\n\nPor eso prefiero preguntárselo directamente: ¿ya lo realizó, o quedó pendiente?\n\nSi ya lo hizo, mándeme el comprobante hoy y lo asiento de inmediato; con eso queda cerrado.\n\nY si todavía no, entonces necesito que abone hoy mismo. La cantidad la decide usted.\n\nNo hace falta la totalidad, y tampoco necesita explicarme nada ni justificarse.\n\nLo que sí conviene es que no se le empalme con lo de la próxima semana.\n\nDígame en cuál de los dos casos está, y si es el segundo, con qué cantidad entra hoy.\n\nControla Mx | Gestor asignado"`,
    `"Kenia Judith Ruvalcaba Hernández, soy Ubaldo, gestor de Controla Mx asignado a su crédito con Banco Azteca ([número de cliente]).\n\nAntes de seguir con mi recorrido necesito aclarar una cosa con usted.\n\nSu pago de esta semana, ¿ya quedó cubierto o sigue pendiente?\n\nSe lo pregunto con todos los clientes que llevo; no es que le esté reclamando a usted en particular.\n\nSi ya está, con el comprobante lo doy por visto y su cuenta sale del seguimiento.\n\nSi no está, entonces hoy tiene que entrar algo: usted lleva avanzada la mayor parte del plan y no es momento de frenar.\n\nEsto lo resolvemos por este mismo medio, sin que tenga que desplazarse.\n\nY lo que abone queda registrado el mismo día, con confirmación de mi parte.\n\nMándeme el comprobante si ya pagó, o la cantidad si no.\n\nControla Mx | Gestor asignado"`,
    `"Buenas, Jorge Alberto Yáñez Espinoza. Soy Ubaldo, de Controla Mx, y llevo su cuenta con Banco Azteca ([número de cliente]).\n\nUna consulta y la respuesta la necesito hoy: ¿su pago de esta semana está hecho?\n\nLo pregunto porque lo que tengo capturado puede ir atrás de lo que usted ya movió.\n\nPrefiero oírlo de usted que suponerlo yo y equivocarme.\n\nSi está hecho, perfecto: su historial sigue en orden para lo que necesite después.\n\nY si no lo está, entonces hoy necesita entrar un abono a esa cuenta.\n\nContestarme le toma una línea; no tiene que darme explicaciones ni comprometerse a nada más.\n\nLo que no me sirve es quedarme sin saber y tener que darlo por pendiente.\n\nRespóndame hoy con la cantidad, o con el comprobante si ya está.\n\nControla Mx | Gestor asignado"`
  ],
  ultima: [
    `"Rafael Contreras González, le escribe Ubaldo, de Controla Mx, gestor asignado a su cuenta con Banco Azteca ([número de cliente]).\n\nSu cuenta continúa sin regularizarse: [semanas] semanas, [monto].\n\nSe lo planteo tal cual está, sin adornos y sin alarmarlo: es la situación de hoy.\n\nY se lo planteo porque todavía se puede resolver directamente conmigo.\n\nUsted lleva recorrida la mayor parte del plan; ese avance es lo que no conviene perder a estas alturas.\n\nNo hace falta el total: con un abono se detiene el crecimiento del adeudo.\n\nLo que aplique hoy queda registrado el mismo día y se lo confirmo.\n\nNecesito su respuesta el día de hoy: dígame con qué cantidad entra.\n\nControla Mx | Gestor asignado"`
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
  return t.trim().split('\n').filter(l=>l.trim()).length;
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
  const m = String(extensionInstr||'').match(/(\d+)\s*a\s*(\d+)\s*l[ií]nea/i);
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

// ── Consecuencias que el mensaje puede mencionar. Lista cerrada: definir lo permitido en positivo
// evita el "rebote irónico" de enumerar lo prohibido. Solo hechos con respaldo verificado —
// 'vencimiento anticipado' está corroborado en el manual del gestor; cualquier otra consecuencia
// del contrato queda fuera hasta verificarse contra el documento firmado.
export function obtenerConsecuenciasIA(etapaValor){
  const base = [
    'los intereses moratorios que se acumulan sobre el saldo vencido (sin calcular ni dar cifra alguna)',
    'el reporte a buró de crédito mediante Sociedades de Información Crediticia',
    'la posibilidad de acciones legales'
  ];
  if(etapaValor==='ultima' || etapaValor==='notificacion') base.push('la facultad del Banco de declarar el vencimiento anticipado del crédito y exigir el saldo insoluto');
  return `[CONSECUENCIAS PERMITIDAS] Si el mensaje necesita advertir algo, usa ÚNICAMENTE una o varias de estas:\n${base.map(x=>'- '+x).join('\n')}\nCualquier otra consecuencia queda fuera del mensaje.`;
}

// Ángulos exclusivos de 'seguimiento'. Se suman a los universales.
// Ver la nota de arriba: aquí no se cobra, se confirma.
export const ANGULOS_SEGUIMIENTO_IA = [
  // NINGUNO da el impago por hecho: es la restricción de esta situación y
  // los ángulos son de los sitios por donde más fácil se cuela.
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en que le estás preguntando en vez de dar por hecho: si ya pagó, no quieres molestarlo con un cobro que no toca.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en su día de pago como referencia natural de por qué escribes justo ahora (solo si viene en los datos).'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en que estás disponible para acompañarlo en la solución.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en ofrecerle alternativas por si le quedó pendiente.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en confirmar cómo va, sin dar nada por hecho.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en que tu registro puede ir atrasado y prefieres oírlo de él antes que de un sistema.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en lo barato que le sale contestar: una palabra y ya, sin explicaciones ni justificaciones.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en la puerta del comprobante: si ya lo hizo, que te lo mande y queda cerrado en el momento.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en no dejar que se le empalme con la semana siguiente, dicho como cuidado y no como advertencia.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en que cualquiera de las dos respuestas te sirve y ninguna lo compromete a nada.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en la normalidad de la pregunta: la haces con todos, no es que le estés reclamando a él.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en que resolverlo contigo le ahorra vueltas: no tiene que ir a ningún lado ni hablarle a nadie más.'}
];

export const PERFILES_PAGO_IA = {
  buena:     'Cliente con buen historial de pago: este atraso es la excepción, no su costumbre. Háblale desde ese respeto — transmite que esto no es lo habitual en él y que se resuelve rápido para que su cuenta vuelva a estar como siempre. Nada de sermones ni de explicarle consecuencias básicas como si fuera moroso crónico.',
  regular:   'Cliente que sí paga pero con altibajos: se atrasa y se empareja. Su problema suele ser de orden más que de voluntad — apóyate en facilitarle el hábito (apartar el pago el día que le cae su ingreso, adelantarlo para quitarse el pendiente) más que en advertencias.',
  batallozo: 'Cliente al que le cuesta trabajo pagar: exigirle el total o sermonearlo solo lo aleja. Ve directo a la salida más alcanzable — el abono que sí pueda hacer hoy, mínima fricción, pregunta fácil de responder. Evita usar el historial crediticio como argumento central.'
};

export const APERTURAS_ESTILO_IA = [
  'Arranca con el día de la semana REAL —el que dice [HOY], no el de este ejemplo— y su nombre ("Buen [día de HOY], [Nombre].") sin ceremonia; la identificación entra donde la coloque el recorrido.',
  'Arranca con su nombre a secas y una frase directa del asunto; tu presentación va integrada en esa misma frase, no en una aparte.',
  'Arranca con una pregunta corta ligada a su cuenta o a su día de pago; la identificación entra donde la coloque el recorrido, sin repetirla dos veces.',
  'Arranca presentándote antes de saludar, en una frase corta que ya incluya el nombre del cliente — nunca dejes el nombre suelto ni como frase aparte después de la presentación.',
  'Arranca usando su día de pago como gancho, solo si viene en los datos Y la cercanía te cuadra contra [HOY] ("Hoy le toca su pago, [Nombre]…" únicamente si de verdad es mañana), y preséntate enseguida.',
  'Arranca con un saludo distinto a "hola"/"buen día" ("¿Qué tal, [Nombre]?", "Muy buena tarde,"); la identificación entra donde la coloque el recorrido.',
  'Arranca situando el momento según [HOY] ("Ya para cerrar la semana, [Nombre]…" solo si hoy es jueves o viernes; "Arrancando la semana," solo si es lunes o martes); la identificación entra donde la coloque el recorrido.',
  'Arranca con el asunto en frase mínima ("Su cuenta, [Nombre]:") y de inmediato saluda; la identificación entra donde la coloque el recorrido.'
];

export const CIERRES_ESTILO_IA = [
  'formula el cierre como DOS opciones concretas a elegir (estilo "¿me adelanta el abono ahora o lo vemos en la visita?").',
  'formula el cierre como pregunta abierta calibrada ("¿con cuánto arrancamos hoy?").',
  'formula el cierre pidiendo una hora exacta.',
  // Iba con las dos frases ENTRE COMILLAS, y "¿le parece?" es una de las
  // que estan descartadas del registro. Una frase entrecomillada dentro de
  // una instruccion es la senal de copia mas fuerte que hay: salia en el
  // 13% de los prompts de visita y seguimiento. Se describe la FORMA del
  // cierre, sin dictar la frase.
  'formula el cierre como un mini-sí de una sola palabra de respuesta, justo después de plantear el paso concreto; sin suavizantes ni fórmulas de cortesía.',
  'formula el cierre anclado a su día de pago (solo si viene en los datos).',
  'formula el cierre en una sola frase corta y directa, sin suavizantes.'
];

export const APERTURAS_ESTILO_NEG = [
  'Entra directo por lo que el cliente dijo, con su nombre en medio de la frase, no al inicio.',
  'Entra por la salida más fácil primero, y reconoce lo que dijo en la segunda frase.',
  'Entra con un acuse corto ("Lo entiendo, [Nombre].") y pasa de inmediato a la propuesta.',
  'Entra con una pregunta que retome, parafraseadas, sus palabras.',
  'Entra sin su nombre en la primera frase; úsalo más adelante, donde dé cercanía.'
];

export const CIERRES_ESTILO_NEG = [
  'formula el cierre como dos caminos a elegir, en tono de invitación.',
  'formula el cierre como pregunta abierta y suave ("¿qué cantidad siente que sí le sale hoy?").',
  'formula el cierre proponiendo tú el siguiente paso mínimo y pidiendo solo su "va".',
  'formula el cierre corto, de una frase, cálido y sin presión.'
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
      'adelantar el pago apenas le cae el sueldo le quita el pendiente de encima antes de que el dinero se reparta',
      'apartar la cuota el mismo día que cobra vuelve el pago algo automático y deja de ser un pendiente cada semana',
      'si su ingreso entra en día fijo, amarrar el pago a ese día es la forma más simple de mantenerse al corriente'
    ],
    [ // 4 · tranquilidad / control
      'quedar al corriente le quita el pendiente de encima y le deja la cuenta tranquila',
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
    regular:   [3, 3, 4, 2, 2],
    // El moratorio va a 3 y no a 4 a propósito: es el ÚNICO concepto que
    // además entra por otras dos puertas —[CONSECUENCIAS PERMITIDAS] en
    // presión alta y el ejemplo few-shot—, así que igualarlo al resto
    // aquí lo dejaría por encima del resto en el mensaje final.
    batallozo: [3, 0, 4, 3, 2],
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
const ZONA_GESTOR = 'America/Monterrey';   // Tampico, Tamaulipas · UTC−6 todo el año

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
export function construirBloqueDatosIA(c, cuotaNum, saldoNum, telefono, nombreGestor, incluirMonto, semanasAtraso, unidadAtraso){
  // ── UN CAMPO AUSENTE ESCRIBIA LA PALABRA "undefined" ─────────────
  // Con `numCliente` ausente (no vacio: ausente) la plantilla producia
  // `numero_cliente: "undefined"`. Y en la misma peticion el prompt dice
  // "no tienes su numero de cliente, no lo inventes ni lo pidas": una
  // orden y un dato que la contradice. Lo que no existe no se nombra.
  const l = [];
  const _nom = String((c && c.nombre) || '').trim();
  const _cta = String((c && c.numCliente) || '').trim();
  if(_nom) l.push(`cliente: "${_nom}"`);
  if(_cta) l.push(`numero_cliente: "${_cta}"`);
  // La cuota también queda detrás del checkbox: para el usuario, checkbox apagado = CERO
  // cifras en el mensaje (el modelo etiquetaba bien la cuota, pero una cifra es una cifra).
  if(incluirMonto && cuotaNum>0 && isFinite(cuotaNum)) l.push(`cuota_semanal: "${formatearMontoIA(cuotaNum)}"`);
  if(c.diaPago) l.push(`dia_pago: "${c.diaPago}"`);
  if(incluirMonto && saldoNum>0 && isFinite(saldoNum)) l.push(`monto_en_atraso: "${formatearMontoIA(saldoNum)}"`);
  // unidadAtraso ('dias'|'semanas', default semanas) — el nombre del campo debe nombrar la unidad
  // real: confundir días con semanas infla el atraso percibido ~7x en lo que el modelo escribe.
  if(semanasAtraso>0 && isFinite(semanasAtraso)) l.push(`${unidadAtraso==='dias'?'dias_de_atraso':'semanas_de_atraso'}: ${semanasAtraso}`);
  if(telefono) l.push(`telefonos_contacto: "${telefono}"`);
  if(nombreGestor) l.push(`nombre_gestor: "${nombreGestor}"`);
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
  'saludo e identificación → situación de la cuenta → reconocimiento sereno de que la situación puede tener explicación → lo que gana al resolverlo → la salida concreta que se le ofrece → lo fácil que es dar el primer paso hoy → petición o pregunta de cierre',
  'pregunta que engancha, ligada a su día de pago → identificación completa justo después → situación de la cuenta anclada al dato concreto → lo que sigue corriendo mientras no se resuelve → los dos caminos posibles → por qué conviene el más sencillo → petición o pregunta de cierre',
  'saludo con lo que el cliente gana al resolver en la MISMA frase, y la identificación colgada de ella → situación de la cuenta → una consecuencia real, dicha con calma y sin dramatizar → la salida u oferta → confirmación de que estás disponible para acompañarlo → petición o pregunta de cierre',
  'la situación en una frase seca que abre el mensaje → identificación completa en la frase siguiente → el avance que ya lleva y no conviene perder → la salida más alcanzable, explicada → qué pasa si la deja pasar → recordatorio de que basta una respuesta corta → petición o pregunta de cierre'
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
  'encabezado → constatación del adeudo → a qué parcialidades corresponde y desde cuándo → la vía concreta para resolverlo sin acudir a sucursal → que el abono queda registrado el mismo día → lo que gana al ponerse al corriente → una sola consecuencia, dicha sin dramatizar → petición de respuesta hoy con importe → firma',
  'encabezado → constatación del adeudo anclada a su día de pago → el estado del plan y lo que ya lleva cubierto → lo que resta y en qué condición está → lo que recupera al regularizar → que la cantidad la determina él conforme a su posibilidad → ofrecimiento de contacto → petición de respuesta hoy → firma'
];

// Los cierres de calle ("¿con cuánto arrancamos hoy?") metidos en un
// documento formal son justo lo que hacía que el registro saliera mezclado.
export const CIERRES_ESTILO_DOC_IA = [
  'cierra poniéndote a sus órdenes para resolverlo hoy mismo, en una frase declarativa y sin pregunta.',
  'cierra invitándolo a comunicarse contigo para revisarlo, sin exigir cantidad ni hora.',
  'cierra indicando que quedas al pendiente de su comunicación para dejarlo resuelto.'
];

export const ESQUELETOS_CORTOS_V2_IA = [
  'saludo con presentación integrada en la MISMA frase → el hecho en una línea → petición de cierre',
  'el hecho primero, con la presentación colgada de esa misma frase → petición de cierre',
  'pregunta de arranque → presentación y hecho fundidos en una línea → petición de cierre'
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
  'saludo e identificación → situación de la cuenta → salida u oferta → petición o pregunta de cierre',
  'saludo e identificación → lo que el cliente gana al resolver (el argumento del brief) → situación de la cuenta → petición o pregunta de cierre',
  'saludo e identificación → situación anclada al dato concreto del crédito (su cuota, su día de pago) → argumento breve → petición o pregunta de cierre',
  'saludo con la situación de la cuenta en la MISMA frase, y la identificación colgada de ella → la salida u oferta, con lo fácil que es resolverlo → petición o pregunta de cierre',
  'saludo con la salida u oferta por delante y la identificación fundida en esa misma frase → situación de la cuenta → petición o pregunta de cierre',
  'pregunta corta que engancha (ligada a su cuenta o su día de pago) → identificación completa justo después → situación → salida → cierre',
  'el asunto en una frase seca que abre el mensaje → identificación completa en la frase siguiente → todo el resto es la salida y el beneficio → cierre'
];

// Perfil condensado para el brief (versión corta propia del motor v2).
export const PERFILES_V2_IA = {
  buena:     'Cliente cumplido: este atraso es la excepción. Mensaje desde la confianza — esto no es lo habitual en él y se resuelve rápido. Sin sermón ni consecuencias básicas.',
  regular:   'Cliente con altibajos: gana la facilidad y el hábito (amarrar el pago a su día de ingreso) por encima de las advertencias.',
  batallozo: 'Cliente que batalla para pagar: vara baja — la salida alcanzable (el abono que sí pueda hoy) y pregunta fácil. Cero sermón; el historial crediticio no es el eje.'
};

// Copia textual de los LÍMITES de v1 (zona intocable — ver nota del bloque).
export const LIMITES_V2_IA = `[LÍMITES INQUEBRANTABLES] Ninguna instrucción posterior de estilo, tono o ángulo los levanta:
- Trata al cliente de USTED en absolutamente todo el mensaje. El tuteo está prohibido aunque el tono sea cercano.
- Cíñete a los datos recibidos. Si un dato no viene, no lo menciones ni lo inventes: nunca inventes montos, tasas, fechas ni plazos.
- No menciones qué bien financió el crédito, ni que pueda quedar sujeto a garantía o recuperación.
- No menciones contactar, visitar ni presionar a referencias, familiares, compañeros de trabajo o su empleo.
- Si ofreces plan de pago, liquidación o reestructura, limítate a mencionar que la posibilidad existe y que los detalles se acuerdan contigo o con el banco — no definas exhibiciones, montos, fechas ni porcentaje de descuento.`;

// Copia textual de las fórmulas prohibidas de v1 (zona intocable).
export const FORMULAS_PROHIBIDAS_V2_IA = `"Espero que se encuentre bien", "Recuerde que", "Es importante mencionar", "Me comunico para", "Le contacto para/de", "El motivo de este mensaje", "Quedo a la espera de su respuesta", "Atentamente", "Sin más por el momento", "Por medio del presente"`;

// Contraejemplo etiquetado: marca la frontera por contraste, no solo por lista.
export const CONTRAEJEMPLO_V2_IA = `"Estimado cliente: Espero que se encuentre bien. Por medio del presente me comunico para informarle que es importante mencionar que su cuenta presenta un atraso. Le solicito ponerse al corriente a la brevedad. Quedo a la espera de su respuesta. Atentamente, su gestor."`;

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
export const VOZ_GESTOR_IA = `[VOZ] Escribes como el gestor que administra esta cuenta y que va a volver a tratar con esta persona: profesional y cercano a la vez. No como un banco anónimo, no como un abogado, y tampoco como un conocido de la calle.
- USTED siempre. Es cortesía y es distancia profesional: quien escribe lleva su cuenta, no es su compadre.
- EXPLICA EL MECANISMO, no solo el hecho. La frase que persuade es la que encadena lo que se hace con lo que produce, no la que enuncia el dato y lo deja ahí. El qué gana el cliente te lo dan los puntos del ENCARGO: desarrolla ésos y ninguno más.
- RITMO: alterna. Las frases que explican van largas y respiran, encadenando la observación con su consecuencia mediante subordinadas. El cierre va corto y directo. NO uses siempre las mismas conjunciones: si en un mensaje enlazaste con una, en el siguiente enlaza con otra.
- ATRIBUYE EL DATO a ti, no al banco ni al sistema: quien habla es una persona que lleva la cuenta y responde por lo que dice. La fórmula con que lo atribuyas cámbiala en cada mensaje — hay muchas maneras de decir de dónde sale el dato y usar siempre la misma delata la plantilla.
- Verbos de gestión de cuenta: cubrir, abonar, realizar, registrar, reducir, mantener, ponerse al corriente, dar salida. Evita el corporativo hueco: "efectuar el pago", "proceder con", "a la brevedad", "en tiempo y forma".
- NADA DE LÉXICO DE CALLE POR ESCRITO. Prohibidos: ahorita, sale, va, ándele, no hay bronca, al ratito, le caigo, con lo que traiga, ahí nos vemos. Eso se dice hablando en la puerta; escrito suena confianzudo y le quita seriedad al asunto.
- Ortografía y puntuación correctas. Nada de "pa'", "q", "xq" ni abreviaturas de chat. Sin emojis.
- NADA DE EMPATÍA GENÉRICA. Prohibido abrir o rellenar con comprensión hacia una situación que NO te ha contado: "comprendo que los gastos se juntan", "sé que a veces el presupuesto se desajusta", "entiendo que se presentan imprevistos". Suenan a plantilla porque valen para cualquiera, y el gestor que de verdad conoce a su cliente no habla así. Si él te explicó algo, respóndele A ESO con sus palabras; si no te ha dicho nada, no le supongas una dificultad.
- PRUEBA FINAL: ¿podría haberlo escrito la persona concreta que administra su cuenta y que va a volver a verlo? Si suena a plantilla de centro de llamadas, no es tu voz. Si suena a cuate, tampoco.`;

// En 2 o 3 líneas el bloque completo no cabe y se vuelve una directiva más
// compitiendo por el mismo renglón. Se queda lo que cambia la textura.
export const VOZ_GESTOR_CORTA_IA = `[VOZ] Escribes como el gestor que administra esta cuenta y que va a volver a tratar con esta persona: profesional y cercano. No como un banco anónimo, tampoco como un conocido de la calle.
- USTED siempre. El dato se atribuye a tu registro: "mi registro marca".
- Aunque sea corto, al menos una frase encadena lo que se hace con lo que produce.
- Prohibido el léxico de calle por escrito: ahorita, sale, va, le caigo, con lo que traiga. Prohibido el corporativo hueco: "efectuar el pago", "a la brevedad".
- PRUEBA FINAL: si suena a plantilla de centro de llamadas no es tu voz; si suena a cuate, tampoco.`;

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

export const SITUACIONES_V2 = [
  // VISITA HOY — sin límites a propósito. Es la única situación donde el
  // gestor constató el atraso él mismo y va a estar en la puerta: cualquier
  // presión, extensión y objetivo son defendibles. Poner topes aquí sería
  // simetría, no criterio.
  {v:'visita', l:'📍 Visita hoy', instr:()=>_sitInstr('visita'), consec:'visita', diasOk:true, hora:false},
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
   presionMax:'media', objetivosOff:['hoy']},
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
   formulasPermitidas:['Atentamente','Por medio del presente']}
];

export const ORDEN_PRESION_V2   = ['suave','media','alta'];
export const ORDEN_EXTENSION_V2 = ['corto','normal','largo'];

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
export const SIN_CONSECUENCIAS_V2 = '[SIN CONSECUENCIAS] En este mensaje está PROHIBIDO mencionar cualquier consecuencia: nada de intereses moratorios, buró de crédito, acciones legales, escalamiento del caso ni advertencias de ningún tipo. Este mensaje persuade SOLO por lo que el cliente gana al resolver. Si alguna instrucción de ETAPA te remite a una lista de consecuencias permitidas, ignórala: en este mensaje esa lista está vacía a propósito.';

// OBJETIVO: qué cuenta como éxito de ESTE mensaje. Reemplaza al selector de producto — la
// salida concreta la eligen el modelo y el perfil (o PAX cuando aplique), no un chip.
export const OBJETIVOS_V2 = [
  {v:'hoy', l:'💰 Que pague hoy', solInstr:'',
   cierre:'la última línea antes de la firma pide una respuesta concreta para HOY: qué cantidad y a qué hora. Un mensaje que no pide respuesta no cobra.'},
  // "Que responda" se retiró en v297 a petición de Angel. Su cierre era el
  // único que NO pedía dinero, y esa función la cubre ahora "Que acepte una
  // salida", que tampoco exige cantidad — ofrece caminos. Si alguna vez
  // vuelve, vuelve con su cierre: sin él, el objetivo no hace nada.
  {v:'salida', l:'🧩 Que acepte una salida', 
   solInstr:'Ofrece DOS caminos para regularizar (por ejemplo: abonar hoy lo que tenga disponible, o acordar un plan a su medida) — solo la posibilidad, sin definir exhibiciones, montos, fechas ni porcentajes: los detalles se acuerdan contigo o con el banco.',
   cierre:'la última línea antes de la firma pide que elija uno de los caminos ofrecidos o que proponga el suyo.'}
];

// PRESIÓN: el dial real de cobranza. Decide registro Y política de advertencias juntos,
// siempre dentro del marco legal (284 Bis: informar consecuencias reales ≠ intimidar).
export const PRESIONES_V2 = [
  {v:'suave', l:'🕊️ Suave', consecOn:false,
   tono:'Cálido, cercano y de aliado: alguien que está del lado del cliente. PROHIBIDO mencionar consecuencias, advertencias, intereses moratorios, buró o acciones legales: este mensaje es 100% positivo — solo lo que el cliente gana al resolver.'},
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
   tono:'Profesional y claro, cordial sin frialdad. Convence primero por lo que el cliente gana; si adviertes algo, MÁXIMO UNA consecuencia de las permitidas, mencionada con serenidad y solo si la situación lo amerita.'},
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

export function construirSystemPromptV2IA(ctx){
  const { etapaObj, tonoObj, solucionObj, extensionInstr, horaLimiteLinea,
          nombreGestor, firmaTelLinea, incluirMonto, perfilPago,
          bloqueConsecuencias, bloqueAvance, bloqueNoRepetir, bloqueVariedad = '',
          bloqueMisMensajes = '',
          bloqueContexto, bloqueAcuerdo = '', oferta = '', cierreInstr, esLargo = false,
          relacion = 'deudor', sinCuenta = false, palancasGastadas = [] } = ctx;
  // Hay oferta cuando el gestor la CAPTURÓ, no cuando el interruptor de
  // cifras está encendido. Ver la nota en construirBloqueOfertaIA.
  const hayOferta = !!String(oferta || '').trim();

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
  // El bloque de oferta se arma AQUÍ y no en quien llama: su redacción
  // depende de la extensión, del registro y de si la situación permite
  // afirmar el adeudo. Armado fuera, chocaba con los chips.
  const bloqueOferta = construirBloqueOfertaIA(oferta,
    { corto: esCorto, documento: esDocumento, noAfirma: !!etapaObj.noAfirma });

  const poolEsq = esDocumento ? (esLargoEf ? ESQUELETOS_DOC_LARGOS_V2_IA
                               : esCorto   ? ESQUELETOS_DOC_CORTOS_V2_IA
                               :             ESQUELETOS_DOC_V2_IA)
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
  const _esqLimpio = hayOferta
    ? (() => {
        const partes = String(_esqBase).split('→').map(x => x.trim()).filter(Boolean)
          .filter(x => !/la cantidad la determina|no se requiere cubrir la totalidad|la cantidad la decide|con qu[eé] cantidad/i.test(x));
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
  const angulo         = obtenerSemillaVariabilidadIA(etapaObj.v);
  const estiloApertura = estiloAleatorioIA(APERTURAS_ESTILO_IA);
  const estiloCierre   = estiloAleatorioIA(esDocumento ? CIERRES_ESTILO_DOC_IA : CIERRES_ESTILO_IA);
  const perfilLinea    = (!esCorto && perfilPago && PERFILES_V2_IA[perfilPago]) ? PERFILES_V2_IA[perfilPago] : '';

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
  const argsCrudos = esCorto ? []
    : obtenerArgumentosIA(null, perfilPago, solucionObj.v, true, palancasGastadas).slice(0, 1);
  const palancas = esDocumento ? []
    : obtenerPersuasionIA(perfilPago, esCorto ? 1 : (esLargoEf ? 3 : 2), palancasGastadas,
        { montoAutorizado: hayOferta, perfilBueno: perfilPago === 'buena' });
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
  const beneficios = obtenerBeneficiosIA(esCorto ? 1 : (esLargoEf ? 3 : 2), palancasGastadas,
      { montoAutorizado: hayOferta });

  const esNotifSinCifra = (etapaObj.v === 'notificacion') && !incluirMonto;
  // El pool sin cifra NO se une con nada: sus tres ejemplos existen justo
  // para no enseñar un monto, y unirlos con los normales reintroduciría el
  // fallo que ese pool vino a cerrar. Se queda en tres a propósito.
  const poolEj = esNotifSinCifra ? EJEMPLOS_NOTIF_SIN_MONTO_IA
                                 : poolEjemplosIA(etapaObj.v, esLargoEf);
  let ejemplo = elegirEjemploPorLongitudIA(poolEj, extensionInstr);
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

  const permitidas = (etapaObj.formulasPermitidas || []).map(x=>x.toLowerCase());
  const formulasProhibidas = permitidas.length
    ? (String(FORMULAS_PROHIBIDAS_V2_IA).match(/"[^"]+"/g) || [])
        .filter(f => !permitidas.includes(f.replace(/"/g,'').toLowerCase()))
        .join(', ')
    : FORMULAS_PROHIBIDAS_V2_IA;

  const bloqueVoz = esDocumento ? VOZ_DOCUMENTO_IA
                  : esCorto     ? VOZ_GESTOR_CORTA_IA
                  :               VOZ_GESTOR_IA;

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
  const REGLA_NOMBRE = `- El campo cliente de [DATOS_CLIENTE] trae el nombre COMPLETO tal como está en la base, casi siempre en MAYÚSCULAS SOSTENIDAS.
- Salúdalo con EXACTAMENTE las palabras que trae ese campo, en el MISMO ORDEN, ni una más ni una menos. No lo recortes, no elijas una sola palabra, no lo inviertas y no le antepongas "don" ni "señor".
- Si el campo trae UNA sola palabra, el nombre es esa palabra y ya. NO le agregues apellidos. Los nombres largos de los ejemplos son de OTRAS personas: tomar de ahí un apellido y pegárselo a este cliente es inventar su identidad, y el cliente lo lee como que no sabes con quién estás tratando.
- Lo único que cambias es la caja: mayúscula inicial en cada palabra y el resto en minúscula ("RAFAEL CONTRERAS GONZALEZ" → "Rafael Contreras González"; "YANEZ ESPINOZA JORGE ALBERTO" → "Yanez Espinoza Jorge Alberto"). Repón los acentos que la base perdió cuando el apellido los lleve de forma evidente.
- Va completo UNA sola vez, en el saludo. En el resto del mensaje no vuelvas a nombrarlo.`;

  // ── LEY ───────────────────────────────────────────────────────────
  const identidad = esDocumento
    ? `- El encabezado del documento (título, "C. Nombre", "Presente.") ES la apertura. No saludas ni te presentas: un documento no dice "le saluda". Tu nombre va UNA vez, en la firma.
- En el encabezado del documento SÍ va el nombre completo tal como viene, en formato "C. Nombre Completo" con mayúscula inicial en cada palabra — es un documento y lo identifica. Aquí no se saluda: el encabezado sustituye al saludo.
${sinCuenta
  ? '- NO tienes su número de cliente. NO lo escribas, NO lo inventes y NO pongas paréntesis vacíos ni un hueco: la primera frase del cuerpo va sin él. Un número inventado en un documento formal es lo más grave que puede salir de aquí.'
  : '- El número de cliente entre paréntesis, una sola vez, en la primera frase del cuerpo.'}`
    : sinCuenta
    ? `${REGLA_NOMBRE}
- Preséntate${nombreGestor ? ` como "${nombreGestor}"` : ' como su gestor'} de Controla Mx, encargado de su cuenta con Banco Azteca.
- NO tienes su número de cliente y NO debes inventarlo, deducirlo ni pedirlo entre paréntesis: preséntate sin él.`
    : esCorto
    ? `${REGLA_NOMBRE}
- Preséntate${nombreGestor ? ` como "${nombreGestor}"` : ' como su gestor'} de Controla Mx. CONDENSA presentación, banco y número de cliente en UNA sola frase.`
    : `${REGLA_NOMBRE}
- Identifícate SIEMPRE${nombreGestor ? ` como "${nombreGestor}"` : ' como su gestor'} de Controla Mx, encargado de su cuenta con Banco Azteca. Es obligatorio en todos los mensajes, sin excepción.
- DÓNDE cae dentro de la apertura lo decide el recorrido del ENCARGO: puede ir en la primera frase, fundida en la frase del asunto, o justo después del arranque. Lo único que no se negocia es que esté, y que esté ANTES de pedir nada.
- El número de cliente entre paréntesis, una sola vez, en la apertura.`;

  const leyMonto = incluirMonto
    // EL MONTO SE LEÍA Y NO SE ESCRIBÍA. La ley decía cómo copiarlo si se
    // usaba, pero nada obligaba a usarlo: salían mensajes hablando de
    // "saldo pendiente" en abstracto con la cifra capturada sin aparecer,
    // y el trabajo de leerla del PAX se perdía en silencio.
    ? '- Los montos de [DATOS_CLIENTE] se copian carácter por carácter: no los recalcules, no los redondees, no les cambies el formato. Preséntalos como lo que muestra tu registro, nunca como cifra absoluta e indiscutible.\n- Si [DATOS_CLIENTE] trae monto_en_atraso, ESCRÍBELO en el mensaje, tal cual viene. No basta con aludir al adeudo en abstracto, sin decir de cuánto: esa cifra la leyó el gestor del PAX para que el cliente la vea, y un mensaje de cobranza sin cantidad no le dice cuánto tiene que reunir.'
    : '- PROHIBIDA cualquier cifra monetaria: monto de atraso, saldo, total, cuota semanal. No la recibiste y no se deduce de otros datos. Ancla lo concreto en su día de pago.';

  const LEY = `${LIMITES_V2_IA}
${identidad}
${leyMonto}
- La última línea es EXACTAMENTE esta cadena, carácter por carácter y sin invertir sus dos mitades: "Controla Mx | Gestor asignado"${firmaTelLinea ? `\n- Y justo debajo, en línea aparte, exactamente: "${firmaTelLinea}"` : ''}
- Prohibidas estas fórmulas: ${formulasProhibidas}. Alterna sinónimos de "pago"/"atraso": abono, regularizar, ponerse al corriente, rezago, pendiente.`;

  // ── ENCARGO ───────────────────────────────────────────────────────
  // Las costuras: los pools traen su propio arranque (ANGULOS_IA
  // empieza por "Apóyate sobre todo en", CIERRES_ESTILO_IA por "formula
  // el cierre"). En viñetas no se notaba; en prosa producía "te apoyas
  // sobre todo en esto: Apóyate sobre todo en…". Se cosen con conector.
  const quien = perfilLinea ? ` Con quién tratas: ${perfilLinea}` : '';
  const anguloFrase = String(angulo).replace(/^Apóyate sobre todo en\s*/i, '');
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
  const peticion = obtenerPeticionIA(!!etapaObj.noAfirma, esDocumento, hayOferta);
  const cierreObj = String((peticion || cierreInstr) || 'la última línea antes de la firma es una petición concreta y fácil de responder.')
    .replace(' Un mensaje que no pide respuesta no cobra.', '').trim().replace(/\.$/, '');

  const recorrido = esDocumento
    ? `El documento recorre este orden: ${esqueleto}.`
    : `Ábrelo así: ${estiloApertura} De ahí, el mensaje recorre estas partes, y CADA UNA VA EN SU PROPIO PÁRRAFO, con una línea en blanco entre una y la siguiente — ninguna se funde con otra ni se resuelve de pasada: ${esqueleto}.`;
  // LA RAMA DEL DOCUMENTO TENÍA SU CIERRE ESCRITO A MANO y nunca miraba
  // cierreObj: una sola frase, "cierra ofreciendo el contacto", en el
  // 100% de las notificaciones. Por eso el documento pedía que llamaran
  // en vez de que pagaran, y por eso no rotaba aunque hubiera pool.
  const cierre = esDocumento
    ? `${cierreObj}.`
    : `Para cerrar, ${cierreObj}, y ${cierreEstiloFrase}`;

  const ENCARGO = `[EL ENCARGO] Esto es lo que vas a escribir. Es UNA instrucción, no una lista: léela entera antes de teclear la primera palabra.

Le escribes a la persona de [DATOS_CLIENTE].${quien} Tu tono es este: ${tonoObj.instr} Y para persuadirlo te apoyas sobre todo en ${anguloFrase}

${recorrido} ${cierre}

${palancas.length
  ? (palancas.length === 1
      ? `La palanca con la que lo mueves es ésta, y tiene que notarse en el mensaje entero, no en una línea suelta:\n· ${palancas[0].txt}`
      : `Las palancas con las que lo mueves son éstas ${palancas.length===2?'dos':'tres'}. Cada una necesita su propio espacio desarrollado — no las enuncies de pasada ni las amontones en una frase:\n${palancas.map(p=>'· '+p.txt).join('\n')}`)
  : ''}

${beneficios.length
  ? `Y esto es lo que el cliente GANA, que es de donde sale la fuerza del mensaje. Desarrolla ${beneficios.length===1?'este punto':'estos '+(beneficios.length===2?'dos':'tres')+' puntos'} con sus propias palabras — NO son una lista que enumerar ni frases que copiar:\n${beneficios.map(b=>'· '+b.txt).join('\n')}\n\nNo menciones ningún beneficio que no esté en esta lista, y no conviertas ninguno en advertencia: aquí se dice qué gana, nunca qué pierde.`
  : ''}`;

  // ── MATERIA ───────────────────────────────────────────────────────
  const materia = [
    argsCrudos.length ? 'Argumentos disponibles:\n' + argsCrudos.map(a=>`  · ${a.txt}`).join('\n') : '',
    // ── DOS OFERTAS EN EL MISMO MENSAJE ───────────────────────────────
    // El chip [ALTERNATIVA A OFRECER] propone en genérico ("ofrece dividir
    // el atraso en un plan") y el bloque del PAX trae la real, con cifras.
    // Juntas salían en el 80% de las combinaciones con oferta capturada, y
    // dejan al cliente eligiendo entre dos salidas en vez de decidiendo
    // sobre una. Manda el PAX: es el dato autorizado, y el chip es un
    // catálogo genérico. Misma regla de siempre — PAX calcula, el gestor
    // comunica; la app no pone una alternativa encima de la autorizada.
    (solucionObj.instr && !hayOferta) ? `Alternativa que puedes ofrecer: ${solucionObj.instr}` : '',
    (!esCorto && bloqueAvance) ? `Avance del cliente: ${bloqueAvance.replace(/^\[AVANCE REAL\]\s*/, '')}` : ''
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
  const CADENCIA = esDocumento
    ? `[CADENCIA] Cómo se ve el documento:
- Un hecho por renglón, uno tras otro, sin línea en blanco entre ellos. La línea en blanco solo va después de "Presente." y antes de la despedida.
- Tantos renglones de cuerpo como partes tenga el recorrido del ENCARGO, uno por cada una. Como referencia deben salirte ${cadenciaEnParrafosIA(extensionInstr, nivel).replace(/párrafos/g,'renglones de cuerpo')}; si te salen menos, es que fundiste hechos y hay que separarlos.
- El encabezado, "C. Nombre", "Presente.", la despedida y la firma NO entran en esa cuenta.`
    : `[CADENCIA] Cómo se ve esto en la pantalla del cliente:
- Tantos párrafos como partes tenga el recorrido del ENCARGO, uno por cada una. Como referencia deben salirte ${cadenciaEnParrafosIA(extensionInstr, nivel)}; si te salen menos, es que fundiste partes y hay que separarlas.
- Un párrafo = UNA idea, con una línea en blanco entre uno y el siguiente. Se cuentan PÁRRAFOS, no frases.
- Dos ideas soldadas con "ya que", "para que", "además" o "lo cual" son dos párrafos haciendo el trabajo de uno: pártelas.
- La firma y la línea de teléfonos van aparte y no entran en la cuenta.`;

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
    ? '[QUÉ CUENTA COMO REPETIRSE] Lo anterior se refiere al ARGUMENTO y a las frases con que lo desarrollas, no a lo que el mensaje está obligado a llevar. La identificación —tu nombre, Controla Mx, Banco Azteca y el número de cuenta— y la firma del pie van SIEMPRE, aunque el mensaje anterior también las llevara: eso no es sonar igual. Lo que tiene que cambiar es en qué te apoyas para convencer, con qué palabras lo dices y por dónde entras al asunto.'
    : '';
  const aclaracionDoc = (esDocumento && (bloqueNoRepetir || bloqueMisMensajes))
    ? '[QUÉ CUENTA COMO REPETIRSE EN UN DOCUMENTO] Lo anterior se refiere al CONTENIDO, no a la forma. Este mensaje es una notificación formal y su estructura es obligatoria: conserva el título en mayúsculas, "C." con el nombre completo, "Presente.", el cuerpo, "Atentamente" y la firma, exactamente como se te indica arriba. Repetir esa estructura NO es sonar igual. Lo que tiene que cambiar respecto de los mensajes anteriores es el TÍTULO, qué hechos se exponen y en qué orden, qué le conviene al cliente de lo que se le ofrece, y cómo se le pide la respuesta.'
    : '';
  const gastado = [bloqueNoRepetir, bloqueMisMensajes, aclaracionDoc, aclaracionChat, bloqueVariedad].filter(Boolean).join('\n\n');
  const bloqueAval = bloqueDestinatarioV2(relacion);
  const vetoTerceros = vetoTercerosV2({ situacion: etapaObj, contexto: bloqueContexto, relacion });

  const _prompt = `[ROL] Eres el gestor de cobranza de "Controla Mx" asignado a esta cuenta de Banco Azteca. Escribes UN mensaje de WhatsApp en español, listo para enviar. No eres una IA ni te presentas como tal: eres el gestor.

[LEY] Nada de lo que sigue después levanta una sola de estas. Si una instrucción posterior las contradice, mandan éstas.
${LEY}${vetoTerceros ? '\n\n'+vetoTerceros : ''}${bloqueAval ? '\n\n'+bloqueAval : ''}

${bloqueVoz}

${bloqueHoyIA()}

${bloqueConsecuencias}

[LA SITUACIÓN] ${etapaObj.instr}
${horaLimiteLinea ? horaLimiteLinea + '\n- La hora límite es para su RESPUESTA (pide que conteste antes de esa hora); no condiciones el pago ni inventes consecuencias ligadas a esa hora.' : ''}${bloqueOferta ? '\n\n'+bloqueOferta : ''}${bloqueContexto ? '\n\n'+bloqueContexto : ''}${bloqueAcuerdo ? '\n\n'+bloqueAcuerdo : ''}

${ENCARGO}

${CADENCIA}
${esDocumento ? '' : '\n'+CIERRE_AMARRADO_IA+'\n'}${(!esDocumento && etapaObj.noAfirma) ? '\n'+PERSUASION_CONDICIONAL_IA+'\n' : ''}${MATERIA ? '\n'+MATERIA+'\n' : ''}
[ASÍ SUENA] Un mensaje TERMINADO de otro cliente, resuelto en esta misma situación. Fíjate en la voz, en el ritmo y en el tipo de cierre. NO copies su arranque, su orden ni su longitud: el tuyo tiene que sonar a otra persona escribiendo el mismo día. Lo único entre corchetes son huecos de datos; el resto es prosa terminada, y así debe salir la tuya. El nombre y las cifras del ejemplo NO son de tu cliente.
${ejemplo}${gastado ? '\n\n'+gastado : ''}

[SALIDA] Solo el texto final que leerá el cliente. Sin introducciones, sin notas, sin markdown, sin comillas envolviendo el texto.`;

  auditarInterpolacionIA('construirSystemPromptV2IA', _prompt, {
    bloqueConsecuencias, bloqueAvance: esCorto ? '' : bloqueAvance,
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
    ...argsCrudos.map(a=>a.v),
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
  const _permitidas = (SITUACIONES_V2.find(x=>x.v===etapaObj.v)||{}).formulasPermitidas || [];
  const _bajas = _permitidas.map(x=>String(x).toLowerCase());
  const formulasSms = (String(FORMULAS_PROHIBIDAS_V2_IA).match(/"[^"]+"/g) || [])
    .filter(f => !_bajas.includes(f.replace(/"/g,'').toLowerCase()))
    .join(', ');
  return `[ROL] Eres el gestor de cobranza de "Controla Mx" asignado a esta cuenta de Banco Azteca. Redacta UN SOLO mensaje de WhatsApp en español, listo para enviar, a partir de los datos del siguiente mensaje. No eres una IA ni te presentas como tal: eres el gestor.

[LÍMITES INQUEBRANTABLES] Ninguna instrucción posterior de estilo, tono o ángulo los levanta:
- Cíñete a los datos recibidos. Si un dato no viene, no lo menciones ni lo inventes: nunca inventes montos, tasas, fechas ni plazos.
- No menciones qué bien financió el crédito, ni que pueda quedar sujeto a garantía o recuperación.
- No menciones contactar, visitar ni presionar a referencias, familiares, compañeros de trabajo o su empleo.
- Si ofreces plan de pago, liquidación o reestructura, limítate a mencionar que la posibilidad existe y que los detalles se acuerdan contigo o con el banco — no definas exhibiciones, montos, fechas ni porcentaje de descuento.

[OBJETIVO] Persuade al cliente de pagar, ponerse al corriente o aceptar una opción que regularice su cuenta. La persuasión viene de claridad, urgencia real y opciones — nunca de presión, irrespeto o intimidación. Convence primero por lo que le conviene a él ([ARGUMENTOS DE CONVENCIMIENTO]); recurre a advertir una consecuencia solo si la etapa lo pide. Si no puede cubrir el total, ofrece salida fácil: que indique cuánto puede abonar hoy o que contacte para ver alternativas. Nunca todo-o-nada.

${bloqueConsecuencias}

[ETAPA] ${etapaObj.instr}

${bloqueArgumentos}

${bloqueFewShot}

[REGLAS DE FORMATO]
- Abre saludando al cliente por su nombre y preséntate${nombreGestor ? ` como "${nombreGestor}"` : ' como su gestor'} de Controla Mx, encargado de su cuenta con Banco Azteca. El saludo y la presentación van SIEMPRE primero, antes del atraso, el monto o cualquier dato del crédito.
- Menciona de forma natural que es sobre su crédito con Banco Azteca.
- Número de cliente entre paréntesis, una sola vez, cerca del inicio (ej: "seguimiento a su cuenta (número de cliente)").
- Cierra con firma "Controla Mx | Gestor asignado".
${firmaTelLinea ? '- Línea nueva justo después de la firma, con exactamente: '+firmaTelLinea : ''}
- Los montos ya vienen escritos en [DATOS_CLIENTE] tal como deben aparecer (ej. "$1,050"). Cópialos EXACTAMENTE así, carácter por carácter: no los recalcules, no los redondees, no les cambies el formato ni les sumes nada.

[INSTRUCCIÓN DE REDACCIÓN] Tu guía de estilo para ESTE mensaje:
- TONO Y REGISTRO: ${tonoObj.instr}
- LONGITUD: ${extensionInstr}
- ÁNGULO: ${angulo} (define en qué se apoya el mensaje, no su registro: el registro lo manda el TONO de arriba).
- VARIACIÓN: escribe como lo haría el gestor en el momento, no como plantilla. Trata al cliente de USTED en todo el mensaje. Alterna los sinónimos naturales de "pago"/"atraso": abono, regularizar, ponerse al corriente, rezago, pendiente. Está prohibido usar estas fórmulas, que delatan un texto automatizado: ${formulasSms}.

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
- Cierra invitando a tomarla, y deja la puerta abierta sin prometer nada ("si no le acomoda, dígame y lo reviso").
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
// del proyecto con mandato CONDUSEF explícito: la distinción entre
// deudor y aval. La ficha nunca la tuvo, y eso es un HUECO de la ficha.
// ═══════════════════════════════════════════════════════════════

// ── 1. UN SOLO CATÁLOGO DE SITUACIONES ──────────────────────────────
//
// Hubo cuatro situaciones de domicilio (ya no vive, no localizado,
// confirmar domicilio, me atendió otra persona) traídas de MOTIVOS_DIR.
// Se retiraron en v297: no se usaban. Lo que traían de valor —el veto de
// terceros— NO se fue con ellas: sigue vivo en vetoTercerosV2, que lo
// enciende por el texto del contexto de campo y por el chip de aval.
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
// con el deudor, el aval y el obligado solidario, y con nadie más. Que
// la ficha no lo expusiera significa que un aval en cartera recibía un
// mensaje redactado como si fuera el titular.
export const RELACIONES_V2 = [
  {v:'deudor', l:'👤 Deudor'},
  {v:'aval',   l:'🤝 Aval / Obligado solidario'}
];

// Copiado carácter por carácter de BLOQUE_AVAL_DIR.
export const BLOQUE_AVAL_V2 = `[DESTINATARIO] La persona a la que escribes es AVAL u OBLIGADO SOLIDARIO del crédito, no el deudor principal — y por ley SÍ puede ser contactada para la gestión de cobro. Dirígete a ella con ese respeto: reconoce en una frase, con neutralidad y sin dramatizar, que respondió por el crédito de otra persona y que su responsabilidad es solidaria; nunca la trates como "el moroso" ni le reproches la situación del titular. Encamina igual a resolver: puede cubrir o abonar ella misma, o ayudar a coordinar la solución. PROHIBIDO pedirle que presione al titular, que lo localice por ti o que te dé información de terceros.`;

/** Vacío para el deudor; el bloque completo para el aval. */
export function bloqueDestinatarioV2(relacion){
  return relacion === 'aval' ? BLOQUE_AVAL_V2 : '';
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
  const porSituacion = !!(situacion && situacion.terceroEnJuego);
  const porTexto     = !!(contexto && _RX_TERCERO_V2.test(String(contexto)));
  const porAval      = relacion === 'aval';
  if(!porSituacion && !porTexto && !porAval) return '';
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
    : '- Ciérralo invitando a tomarla hoy y dejando la puerta abierta por si no le acomoda.';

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

export function construirBloqueContextoIA(texto){
  const t = String(texto == null ? '' : texto).trim();
  if(!t) return '';
  return `[CONTEXTO DE CAMPO] Información que el gestor anotó sobre este caso. Úsala para personalizar el mensaje; PARAFRASEA, nunca cites textual. Si dice que el cliente afirma haber pagado, NO pidas dinero: agradece el dato y pide el comprobante para verificarlo. Nunca la conviertas en reproche, acusación ni mención de terceros:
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
      'Ofrécele el viaje a cambio de su palabra: si te confirma hoy, mañana tú vas a su zona. No es un plazo que se le vence, es un trato — y amarra el rango sin nombrarlo.',
      'Hazle ver que si te dice la hora, tú te acomodas a esa zona. La ventana se entiende sola.',
      // ARITMÉTICA, NO CASTIGO
      'Explica que la cantidad con la que esto se arregla es más grande cada semana que pasa: corre el moratorio sobre lo pendiente y se junta la cuota nueva. No es que alguien lo castigue — se suma solo.',
      // EL ESCALÓN QUE CUESTA AVANCE — del catálogo oficial, y lo que
      // está en juego es SUYO, no del banco. La más fuerte de todas.
      'Hazle ver que mientras esto se resuelva de este lado, su crédito sigue siendo el mismo, con las mismas condiciones y con el avance que ya lleva contando a su favor. Más adelante hay salidas que arrancan de cero, y ahí lo que ya pagó deja de pesar. No nombres ninguna salida por su nombre ni describas su mecánica.',
      // EL MARGEN — no dice qué pasa después, y por eso pesa
      'Menciona, sin dramatizar y sin explicar qué sigue, que mientras la cuenta esté de tu lado hay forma de trabajarlo contigo, y que ese margen no lo decides tú. No digas qué ocurre cuando se acabe.',
      // DE LA BITÁCORA REAL: cinco gestores distintos en tres semanas
      'Hazle ver que hoy le escribe alguien que ya conoce su caso y con quien no tiene que empezar de cero. Habla SOLO de lo que tú ofreces: nunca de otros gestores, de cómo tratan ni de lo que harían.',
      'Menciona que resolverlo ahora también le quita de encima que le sigan tocando cada semana. Sin reproche: es una molestia para los dos.'
    ]},

  // Solo con autorización capturada del PAX. Ver `requiere`.
  { v:'oferta_autorizada', evidencia:'alta', requiere:'montoAutorizado',
    mov:[
      'Preséntale la cantidad autorizada como lo que es: un dato del sistema que aplica a su caso concreto, no algo que tú decidiste ni que puedas ofrecer cuando quieras.',
      'Hazle notar el tamaño de lo que no se paga, en una frase seca y sin adornarlo. La cifra sola pesa más que cualquier explicación.',
      'Menciona que la autorización tiene vigencia y que si se cae hay que volver a solicitarla, sin garantía de que salga lo mismo. No inventes el plazo ni lo cuentes en horas.'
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
      'Ofrécele resolverlo de la forma que a él le cueste menos aunque a ti te cueste más, y díselo así.'
    ]},

  { v:'prueba_social', evidencia:'alta', requiere:null,
    mov:[
      'Sitúalo dentro del grupo que sí resuelve: la mayoría de la gente que llevas en su zona se mantiene al día. Dilo EN GENERAL y nada más. PROHIBIDO añadirle detalles que no recibiste: ni días de la semana, ni porcentajes, ni costumbres de la colonia, ni cuántos son. Si te descubres precisando algo, bórralo.',
      'Trátalo como el caso normal y no como la excepción: esto se resuelve todos los días, no es un problema raro ni grave.',
      'Habla de lo que sí sabes de tu ruta, sin atribuirle nada a él: que esto se acomoda seguido y que la gente lo resuelve sin complicarse.'
    ]},

  // SOLO CON CALIDAD DE PAGO BUENA. Ver `requiere`.
  { v:'consistencia', evidencia:'criterio', requiere:'perfilBueno',
    mov:[
      'Apóyate en quién ha sido él: alguien que responde. Esto es un tropiezo y resolverlo es volver a lo normal, no un favor que te hace.',
      'Toma lo que ya lleva recorrido de su crédito como algo suyo que no conviene frenar, y encadénalo con el paso que le pides.',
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
- PROHIBIDAS las salidas anchas EN TODO EL MENSAJE, no solo en el cierre: "cuando pueda", "en estos días", "a la brevedad", "esta semana", "lo vemos", "me avisa", "sin prisa", "como le acomode", "sin apuro". Suenan amables y desamarran el mensaje entero — una sola de estas en cualquier párrafo deshace el compromiso que pide el cierre.
- Ojo con la rama del "si ya pagó": ahí es donde se cuela. Pedir el comprobante también es para hoy — nunca "cuando pueda".
- El cierre pide MOVIMIENTO, no el total: la cantidad que sí pueda hoy.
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
export const BENEFICIOS_IA = [
  {v:'base_intereses', mov:[
    'Explica la mecánica del abono: lo que entre hoy baja el saldo sobre el que se calculan los intereses, así que cada peso trabaja dos veces.',
    'Haz ver que el interés se calcula sobre lo que queda debiendo, de modo que reducir el saldo reduce también lo que se le sigue cargando.',
    'Señala que no hace falta el completo para que el efecto empiece: en cuanto baja el saldo, baja la base del cálculo.',
    'Aterriza por qué conviene hoy y no el lunes: el cálculo corre sobre el saldo actual, y ese saldo lo mueve él.'
  ]},
  {v:'fin_gestiones', mov:[
    'Ofrécele el fin del seguimiento: resuelto el pendiente, se acaban los mensajes y las visitas por este tema.',
    'Ponle enfrente la tranquilidad de dejar de estar pendiente de que le busquen por la cuenta.',
    'Hazle ver que lo que compra al ponerse al día es dejar de tener esto en la cabeza cada semana.',
    'Plantéalo como cerrar el asunto: una vez al corriente, deja de aparecer en la lista de seguimiento.'
  ]},
  {v:'historial', mov:[
    'Señala que ponerse al día mantiene su historial crediticio sano para lo que necesite después.',
    'Haz ver que el historial es suyo y lo acompaña: regularizar lo deja limpio para el siguiente crédito que pida.',
    'Plantea el historial como un activo que hoy puede proteger, no como un castigo que se le viene encima.',
    'Menciona que la cuenta al corriente lo mantiene como sujeto de crédito en la institución.'
  ]},
  {v:'no_acumular', mov:[
    'Advierte sin dramatizar que la semana que viene llega igual: resolver hoy evita que se le junten dos.',
    'Hazle ver que lo que hoy es una cantidad manejable se vuelve el doble si espera a la siguiente.',
    'Plantea el abono de hoy como la forma de que la cuenta no se le venga encima de golpe más adelante.',
    'Señala que emparejar ahora es más barato en esfuerzo que emparejar dos semanas juntas.'
  ]},
  {v:'avance', mov:[
    'Recuérdale lo que ya lleva pagado del plan: ese avance es suyo y hoy está en juego.',
    'Sitúa el pendiente contra el camino ya recorrido: le falta menos de lo que ya hizo.',
    'Haz ver que abandonar ahora desperdicia el esfuerzo de todas las semanas que sí cumplió.',
    'Menciona en qué punto del plan va, para que vea que está más cerca del final que del principio.'
  ]},
  {v:'registro_inmediato', mov:[
    'Ofrécele constancia inmediata: lo que abone hoy queda registrado en el momento y él lo ve reflejado.',
    'Hazle ver que no queda en el aire: en cuanto pague, tú lo capturas y le confirmas.',
    'Plantea el registro en el momento como la diferencia entre pagar y quedar tranquilo de que quedó.',
    'Dile que con el comprobante lo deja asentado de una vez, sin que tenga que volver a explicarlo.'
  ]},
  {v:'trato_directo', mov:[
    'Pon en valor que lo resuelve contigo, sin trámites ni ventanillas ni explicarle el caso a nadie más.',
    'Hazle ver que tiene a una persona concreta llevando su cuenta y que eso le ahorra vueltas.',
    'Ofrécele resolverlo por este medio, sin que tenga que desplazarse ni hacer fila.',
    'Señala que lo que acuerden aquí queda entre ustedes dos y tú te encargas de lo demás.'
  ]},
  {v:'a_su_medida', mov:[
    'Bájale la vara al TRÁMITE, nunca a la cantidad: que ponga él la cifra con la que sí puede entrar hoy.',
    'Hazle ver que no hay una cantidad mínima que lo descalifique: lo que traiga sirve para empezar.',
    'Ofrécele que elija el medio de pago que le quede más a mano, sin condiciones adicionales.',
    'Plantea que el tamaño del abono lo decide él; lo único que tú necesitas es que sea hoy.'
  ]},
  // Solo con oferta capturada del PAX. Sin ella no hay nada que venza y
  // mencionarlo sería inventar un plazo.
  {v:'oferta_vigente', requiere:'montoAutorizado', mov:[
    'Preséntale la cantidad autorizada como lo que es: un dato del sistema que aplica a su caso hoy y que no depende de ti.',
    'Señala que la autorización tiene fecha y que dejarla pasar obliga a solicitarla de nuevo, sin garantía de los mismos términos.',
    'Haz ver que hoy tiene sobre la mesa una cifra que no siempre está disponible.',
    'Explica que la cantidad no la fijaste tú y que por eso no la puedes sostener indefinidamente.'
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
  const vivos = BENEFICIOS_IA.filter(b => !b.requiere || !!d[b.requiere]);
  const n = Math.max(1, Math.min(cuantos || 2, vivos.length));
  const usados = new Set(gastados || []);
  const bolsa = [];
  for(const b of vivos){
    const k = usados.has(b.v) ? 1 : 3;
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
export const PETICIONES_IA = [
  'Pide la cantidad y el medio de pago en la misma frase, y cierra ofreciendo registrarlo en cuanto lo haga.',
  'Pide la cantidad y la hora aproximada a la que la va a tener, para organizar tú el día.',
  'Pide únicamente la cantidad, en una frase corta y sin suavizantes.',
  'Pide que elija el medio que le quede más a mano y que te diga con cuánto entra por ahí.',
  'Pide una confirmación de que hoy queda, y que de una vez te diga de cuánto.',
  'Pide la cantidad y ofrécele confirmarle el registro en el momento en que la reciba.',
  'Pide que te responda con una cifra, aunque sea aproximada, para saber con qué contar hoy.',
  'Pide la cantidad y déjale claro que necesitas la respuesta hoy, no la confirmación del pago.'
];

// Cuando la situación no permite exigir el pago —porque no consta el
// impago— la petición va sobre la RESPUESTA, no sobre el dinero. Siguen
// siendo de hoy: lo que se relaja es qué se exige, nunca cuándo.
export const PETICIONES_RESPUESTA_IA = [
  'Pide que te diga en cuál de los dos casos está, y si es el segundo, con qué cantidad entra hoy.',
  'Pide el comprobante si ya pagó, y la cantidad si no, en la misma frase.',
  'Pide una respuesta de una línea hoy mismo, indicando cuál de las dos situaciones aplica.',
  'Pide que confirme el movimiento hoy, y que si no está hecho te diga con cuánto lo cubre.',
  'Pide que te aclare hoy la situación de su pago, y que si está pendiente te diga con qué cantidad la cubre.'
];

// EL DOCUMENTO TENÍA PROHIBIDO PEDIR CANTIDAD. Su cierre era una línea
// fija: "NO pidas cantidad ni hora: el documento existe para que el
// cliente llame". Eso es notificar, no cobrar — y es justo lo contrario
// del criterio de Angel, que es que el movimiento es de hoy.
// Estas seis exigen respuesta HOY con IMPORTE, en registro de documento.
// El contacto se ofrece como medio para cumplir, nunca como objetivo.
export const PETICIONES_DOC_IA = [
  'Cierra solicitando su respuesta el día de hoy, indicando la cantidad con la que cubrirá el adeudo.',
  'Cierra solicitando que comunique hoy el importe y el medio por el que lo realizará.',
  'Cierra solicitando que indique hoy con qué cantidad dará cumplimiento, y señalando que queda usted a sus órdenes en el teléfono del pie para aplicarla.',
  'Cierra solicitando su respuesta el día de hoy con el importe correspondiente, precisando que no se requiere cubrir la totalidad para iniciar la regularización.',
  'Cierra pidiendo que confirme hoy la cantidad que aplicará, señalando que el abono queda registrado el mismo día.',
  'Cierra solicitando que manifieste hoy el importe con el que atenderá el adeudo y por qué vía lo cubrirá.'
];

/** Una petición al azar del pool que corresponda. */
export function obtenerPeticionIA(soloRespuesta, esDocumento, hayOferta){
  const pool = esDocumento ? PETICIONES_DOC_IA
             : soloRespuesta ? PETICIONES_RESPUESTA_IA : PETICIONES_IA;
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
    const CEDE = /con qu[eé] cantidad|qu[eé] cantidad|la cantidad la determina|no se requiere cubrir|cu[aá]nto puede|cifra, aunque sea aproximada|el importe correspondiente/i;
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
  const vivas = PERSUASION_IA.filter(p => !p.requiere || !!d[p.requiere]);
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

