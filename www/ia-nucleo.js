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

export const ETAPAS_IA = [
  {
    v:'visita',
    l:'📍 Visita hoy',
    montoDefault:true,
    instr:`Hoy el gestor visitó o tiene programada visita a este cliente en su ruta, por lo que SABE CON CERTEZA que el cliente sigue en atraso (no ha pagado).
- Tono firme y afirmativo: puede afirmar directamente que continúa el atraso.
- Debe indicar que, de no resolverse hoy, se realizará (o ya se realizó) visita a su domicilio.
- NO menciones contactar o visitar referencias, familiares, compañeros de trabajo o su empleo — el contrato no autoriza ni respalda gestionar el cobro con terceros ajenos al crédito.
- Pide una respuesta inmediata para resolver el día de hoy.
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
- Cierra ofreciendo el contacto para resolverlo: el objetivo del documento es que el cliente llame, no asustarlo y perderlo.`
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
  // Universales: no dan por hecho el atraso ni el registro.
  // `todas:true` en vez de contar la longitud: cuántas etapas existen es
  // un número que cambia, y usarlo como sinónimo de "universal" ya rompió
  // el respaldo una vez.
  {todas:true, etapas:['visita','seguimiento','ultima'], txt:'Apóyate sobre todo en el dato concreto de su crédito (su cuota, su día de pago).'},
  {todas:true, etapas:['visita','seguimiento','ultima'], txt:'Apóyate sobre todo en el beneficio de quedar al corriente y dejar el pendiente atrás.'},
  {todas:true, etapas:['visita','seguimiento','ultima'], txt:'Apóyate sobre todo en facilitarle el paso: que responderte le tome un segundo.'},
  // Visita y última: aquí sí hay un pendiente constatado, se puede empujar a resolver hoy.
  {etapas:['visita','ultima'], txt:'Apóyate sobre todo en lo fácil que es resolverlo hoy mismo.'},
  {etapas:['visita','ultima'], txt:'Apóyate sobre todo en pedir una respuesta concreta: cuánto y cuándo.'},
  {etapas:['visita','ultima'], txt:'Apóyate sobre todo en que el tiempo corre y conviene no dejarlo pasar más.'},
  {etapas:['visita','ultima'], txt:'Apóyate sobre todo en la claridad: que quede clarísimo qué sigue después de este mensaje.'},
  // Notificación formal: los ángulos universales empujan a un registro
  // conversacional que aquí sobra. Estos tres varían el peso del documento
  // sin sacarlo de su forma.
  {etapas:['notificacion'], txt:'Apóyate sobre todo en la constatación de los hechos: qué debe, desde cuándo y qué sigue corriendo mientras no se resuelva.'},
  {etapas:['notificacion'], txt:'Apóyate sobre todo en lo que el cliente pierde si deja vencer la autorización que hoy tiene disponible.'},
  {etapas:['notificacion'], txt:'Apóyate sobre todo en que, pese al tono formal del documento, hay una persona del otro lado dispuesta a resolverlo por teléfono hoy.'},
  // Pasé y no estaba: la visita fallida es el hecho, no el reproche.
  {etapas:['noestaba'], txt:'Apóyate sobre todo en resolverlo por este medio, ya que la visita no se pudo.'},
  {etapas:['noestaba'], txt:'Apóyate sobre todo en pedirle el horario en que sí se le encuentra.'},
  {etapas:['noestaba'], txt:'Apóyate sobre todo en que la visita no fue en balde si contesta ahora.'},
  // Promesa incumplida: el ancla es el acuerdo, jamás el reclamo.
  {etapas:['promesa'], txt:'Apóyate sobre todo en el acuerdo que ya existía entre ustedes dos.'},
  {etapas:['promesa'], txt:'Apóyate sobre todo en dejar abierta la puerta del comprobante, por si el registro va atrasado.'},
  {etapas:['promesa'], txt:'Apóyate sobre todo en aterrizar algo realista esta vez, en vez de otra fecha vaga.'},
  // Solo seguimiento: registro de apoyo y sin dar el impago por hecho.
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en que estás disponible para acompañarlo en la solución.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en ofrecerle alternativas por si le quedó pendiente.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en confirmar cómo va, sin dar nada por hecho.'}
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
// Ahora los tres de cada situación tienen ORDEN DISTINTO, LARGO DISTINTO y
// ARRANQUE DISTINTO, y están escritos con la VOZ de arriba.
//
// LOS NOMBRES VAN CONCRETOS, LAS CIFRAS NO. Un "[Nombre]" entre corchetes
// le enseña al modelo que esto es una plantilla que se rellena, y escribe
// como plantilla. Un nombre real le enseña que esto es prosa terminada.
// Con las cifras no se puede hacer lo mismo: si el ejemplo trae un monto,
// el modelo lo copia al mensaje real y el guardrail tiene que rebotarlo
// (vCifras compara contra las cifras autorizadas). Por eso [número de
// cliente] y [monto] siguen siendo huecos, y son los ÚNICOS que quedan.
export const EJEMPLOS_FEWSHOT_IA = {
  visita: [
    `"Buen día, doña Kenia. Le escribe Ubaldo, de Controla Mx; llevo su cuenta con Banco Azteca ([número de cliente]).\n\nHoy traigo su calle en la ruta y su pago sigue pendiente.\n\n¿Con cuánto le alcanza hoy y a qué hora le caigo?\n\nControla Mx | Gestor asignado"`,
    `"Don Jorge, le aviso antes de llegar. Soy Ubaldo, el gestor de su crédito Banco Azteca aquí en Controla Mx ([número de cliente]).\n\nHoy paso por su domicilio y el atraso sigue ahí.\n\nSi prefiere no esperarme, dígame qué cantidad mueve ahorita y lo dejamos resuelto.\n\nControla Mx | Gestor asignado"`,
    `"Kenia, ¿la alcanzo hoy en su casa?\n\nSoy Ubaldo, de Controla Mx, encargado de su cuenta con Banco Azteca ([número de cliente]). Su crédito trae atraso y hoy me toca su zona.\n\nDígame la hora y con lo que traiga avanzamos.\n\nControla Mx | Gestor asignado"`
  ],
  seguimiento: [
    `"Buen día, doña Kenia. Soy Ubaldo, de Controla Mx, llevo su cuenta con Banco Azteca ([número de cliente]).\n\n¿Alcanzó a hacer su pago de esta semana o le quedó pendiente?\n\nSi ya lo hizo, con que me diga es suficiente y lo anoto.\n\nControla Mx | Gestor asignado"`,
    `"Sr. Yáñez, le escribe Ubaldo, gestor de su crédito Banco Azteca en Controla Mx ([número de cliente]).\n\nLe escribo nada más para confirmar cómo va su pago; no quiero darle por hecho algo que a lo mejor usted ya resolvió.\n\nSi le faltó, dígame y vemos qué le acomoda.\n\nControla Mx | Gestor asignado"`,
    `"Su cuenta, Kenia: soy Ubaldo, de Controla Mx, encargado de su crédito con Banco Azteca ([número de cliente]).\n\n¿Le puedo pasar hoy a recoger su pago, o ya quedó cubierto?\n\nUna palabra suya y lo dejo en orden.\n\nControla Mx | Gestor asignado"`,
    `"¿Cómo amaneció, don Jorge? Soy Ubaldo, llevo su crédito Banco Azteca en Controla Mx ([número de cliente]).\n\nAntes de andarle marcando quiero checar una cosa con usted: ¿su pago ya quedó?\n\nSi sí, nada más dígamelo y lo anoto de una vez.\n\nControla Mx | Gestor asignado"`,
    `"Doña Kenia, una pregunta rápida y la dejo trabajar.\n\nSoy Ubaldo, de Controla Mx, de su cuenta con Banco Azteca ([número de cliente]).\n\n¿Alcanzó a mover su abono, o se le atravesó la semana?\n\nCon cualquiera de las dos respuestas yo me acomodo.\n\nControla Mx | Gestor asignado"`,
    `"Le escribe Ubaldo, de Controla Mx — su crédito de Banco Azteca ([número de cliente]), sr. Yáñez.\n\nEn mi registro todavía no me aparece nada suyo esta semana, y a veces el sistema tarda en reflejarlo.\n\n¿Ya lo hizo o todavía no?\n\nControla Mx | Gestor asignado"`
  ],
  noestaba: [
    `"Doña Kenia, buen día. Soy Ubaldo, de Controla Mx, gestor de su cuenta con Banco Azteca ([número de cliente]).\n\nPasé hace rato a su domicilio y no la alcancé.\n\nDígame a qué hora la encuentro y regreso, o si prefiere lo vemos por aquí.\n\nControla Mx | Gestor asignado"`,
    `"Le escribe Ubaldo, de Controla Mx, don Jorge; llevo su crédito con Banco Azteca ([número de cliente]).\n\nEstuve en su domicilio y no lo hallé, y entiendo que a esa hora anda trabajando.\n\nPara no dejarlo en el aire: ¿le caigo más tarde o adelantamos algo desde ahorita?\n\nControla Mx | Gestor asignado"`,
    `"Kenia, ¿a qué hora la encuentro?\n\nSoy Ubaldo, de Controla Mx, de su cuenta con Banco Azteca ([número de cliente]). Fui a su domicilio hoy y no la ubiqué; su pago sigue pendiente.\n\nDígame la hora que le quede y ahí nos vemos.\n\nControla Mx | Gestor asignado"`
  ],
  // El registro cambia por completo: aquí no hay voz de calle. Tres
  // aperturas distintas a propósito — si comparten arranque, el modelo lo
  // clona y los tres gestores acaban mandando el mismo documento.
  notificacion: [
    `"NOTIFICACIÓN DE ADEUDO VENCIDO\nC. Kenia Judith Ruvalcaba Hernández\nPresente.\n\nPor este medio le informo que su crédito con Banco Azteca ([número de cliente]) registra un saldo vencido y exigible de [monto].\nMientras el adeudo permanezca en esta situación continúan generándose intereses moratorios y su historial se mantiene reportado ante las Sociedades de Información Crediticia.\nEsta cantidad está autorizada para cubrirse dentro de las próximas 24 horas; transcurrido ese plazo la autorización se pierde y tendría que solicitarse de nuevo.\nQuedo a sus órdenes para resolverlo hoy mismo.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"AVISO DE SALDO VENCIDO Y EXIGIBLE\nC. Jorge Alberto Yáñez Espinoza\nPresente.\n\nSu cuenta con Banco Azteca ([número de cliente]) mantiene a la fecha un saldo vencido de [monto], sin que se haya recibido el pago correspondiente.\nLe informo que el saldo vencido sigue generando intereses moratorios y que su reporte permanece ante las Sociedades de Información Crediticia mientras no se regularice.\nTengo autorizada esa cantidad por las próximas 24 horas. Si no se cubre en ese término, la autorización deja de estar vigente.\nComuníquese conmigo y lo revisamos.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
    `"NOTIFICACIÓN DE CUENTA EN ATRASO\nC. Kenia Judith Ruvalcaba Hernández\nPresente.\n\nHago de su conocimiento que su crédito Banco Azteca ([número de cliente]) se encuentra vencido y exigible por [monto].\nEl adeudo continúa acumulando intereses moratorios y el Banco conserva la vía legal para exigir el pago del título de crédito que usted firmó.\nLa cantidad indicada está autorizada únicamente por las próximas 24 horas.\nEstoy para atenderle y dejarlo resuelto.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`
  ],
  promesa: [
    `"Don Jorge, buen día. Soy Ubaldo, de Controla Mx, de su crédito con Banco Azteca ([número de cliente]).\n\nEl pago que quedamos todavía no me aparece en el registro.\n\nSi ya lo hizo, mándeme el ticket y lo verifico; si se le atravesó algo, dígame qué cantidad sí le sale hoy.\n\nControla Mx | Gestor asignado"`,
    `"Kenia, le escribe Ubaldo, de Controla Mx, gestor de su cuenta Banco Azteca ([número de cliente]).\n\nSeguimos con lo que acordamos pendiente de reflejarse. A veces el sistema tarda: si tiene comprobante, páseme la fecha y lo checo.\n\nY si no se pudo, no hay bronca, lo acomodamos hoy.\n\n¿Cuánto y a qué hora?\n\nControla Mx | Gestor asignado"`,
    `"Lo que acordamos, don Jorge: soy Ubaldo, de Controla Mx, llevo su crédito con Banco Azteca ([número de cliente]).\n\nEn mi registro aún no entra ese pago.\n\n¿Ya lo realizó? Mándeme la foto del ticket. Si no, dígame qué alcanza y desde ahí seguimos.\n\nControla Mx | Gestor asignado"`
  ],
  ultima: [
    `"Doña Kenia, soy Ubaldo, de Controla Mx, gestor de su cuenta con Banco Azteca ([número de cliente]).\n\nSu cuenta sigue sin regularizarse y los intereses moratorios corren sobre lo vencido.\n\nNecesito su respuesta hoy, antes de que el caso avance a la siguiente etapa de gestión.\n\n¿Va a poder o no?\n\nControla Mx | Gestor asignado"`,
    `"Sr. Yáñez, le escribe Ubaldo, de Controla Mx, por su crédito Banco Azteca ([número de cliente]).\n\nNo he tenido respuesta suya y la cuenta continúa vencida; mientras siga así, el reporte se mantiene ante las Sociedades de Información Crediticia.\n\nDígame hoy si realiza su pago, aunque sea para saber a qué atenerme.\n\nControla Mx | Gestor asignado"`,
    `"Don Jorge, hasta aquí llego yo antes de que el caso avance.\n\nSoy Ubaldo, de Controla Mx, encargado de su cuenta Banco Azteca ([número de cliente]). Su crédito permanece sin regularizar.\n\nTodavía lo arreglamos entre usted y yo: dígame hoy con cuánto le entramos.\n\nControla Mx | Gestor asignado"`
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
  `"NOTIFICACIÓN DE ADEUDO VENCIDO\nC. Kenia Judith Ruvalcaba Hernández\nPresente.\n\nPor este medio le informo que su crédito con Banco Azteca ([número de cliente]) registra pagos vencidos y exigibles a la fecha.\nSu día de pago es el lunes y a la fecha no se ha recibido el correspondiente.\nMientras el adeudo permanezca en esta situación continúan generándose intereses moratorios y su historial se mantiene reportado ante las Sociedades de Información Crediticia.\nComuníquese conmigo y revisamos hoy mismo cómo regularizarlo.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`,
  `"AVISO DE CUENTA VENCIDA\nC. Jorge Alberto Yáñez Espinoza\nPresente.\n\nHago de su conocimiento que su cuenta con Banco Azteca ([número de cliente]) se encuentra vencida y exigible.\nA la fecha no se ha recibido el pago que corresponde a su día, y el rezago continúa generando intereses moratorios sobre el saldo.\nEl Banco conserva la vía legal para exigir el pago del título de crédito que usted firmó.\nEstoy para atenderle: comuníquese conmigo y lo dejamos resuelto.\n\nAtentamente,\nUbaldo Reyna\n\nControla Mx | Gestor asignado"`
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
  visita: [
    `"Buen día, doña Kenia. Le saluda Ubaldo, de Controla Mx; soy quien lleva su cuenta con Banco Azteca ([número de cliente]).\n\nLe escribo porque su crédito trae atraso y hoy tengo su domicilio dentro de la ruta.\n\nSé que a veces la semana se junta y el pago se recorre sin querer; me pasa con varios clientes este mes.\n\nPor eso prefiero avisarle antes de llegar, para que lo veamos como a usted le acomode.\n\nSi hoy alcanza a cubrir su pago completo, con eso queda al corriente y se quita el pendiente de encima.\n\nY si no le sale completo, dígame qué cantidad sí puede y desde ahí lo emparejamos.\n\nCualquiera de las dos se arregla en dos minutos cuando pase.\n\n¿Con cuánto le entro hoy y a qué hora la encuentro?\n\nControla Mx | Gestor asignado"`,
    `"Don Jorge, le aviso antes de caerle. Soy Ubaldo, gestor de su crédito de Banco Azteca aquí en Controla Mx ([número de cliente]).\n\nSu cuenta registra atraso y hoy me toca pasar por su zona.\n\nLe mando el mensaje porque prefiero que sepa a qué voy y no tomarlo por sorpresa.\n\nSu cuota es la de siempre y su día de pago no ha cambiado; lo único pendiente es ponerse al día.\n\nQuedar al corriente le evita que el rezago siga creciendo y le deja la cuenta limpia para lo que necesite después.\n\nSi hoy no le sale el total, con un abono avanzamos y no se queda parado.\n\nUsted dígame la cantidad y yo me acomodo al horario que le funcione.\n\n¿A qué hora le caigo y con cuánto lo espero?\n\nControla Mx | Gestor asignado"`
  ],
  seguimiento: [
    `"Doña Kenia, le escribe Ubaldo, de Controla Mx, encargado de su cuenta con Banco Azteca ([número de cliente]).\n\nLa busco para confirmar cómo va con su pago de esta semana.\n\nSi ya lo hizo, no me haga caso y mándeme el comprobante hoy mismo, nada más para dejarlo anotado de mi lado.\n\nY si todavía le quedó pendiente, no hay bronca: para eso estoy.\n\nA veces solo es que la fecha no le cuadró con su ingreso, y eso se acomoda fácil.\n\nPuedo pasar a recogerlo el día y la hora que usted me diga.\n\nO si prefiere, revisamos juntos qué alternativa le acomoda mejor para emparejarse.\n\n¿Ya quedó? Y si no, dígame con cuánto le entro y a qué hora lo alcanzo, para dejarlo anotado.\n\nControla Mx | Gestor asignado"`,
    `"Buen día, Sr. Yáñez. Soy Ubaldo y llevo su crédito de Banco Azteca aquí en Controla Mx ([número de cliente]).\n\nLe escribo para saber si su pago de esta semana ya quedó cubierto.\n\nSe lo pregunto directo porque no quiero darle por hecho algo que a lo mejor usted ya resolvió.\n\nSi ya lo hizo, con que me lo diga es suficiente y lo dejo anotado.\n\nSi le faltó, dígamelo con confianza: estar al corriente le mantiene la cuenta en orden y sin cargos que se junten.\n\nTengo forma de acomodarle el paso, ya sea que abone algo ahorita o que veamos una alternativa.\n\nLo importante es no dejarlo correr más semanas.\n\n¿Ya lo hizo? Si todavía no, dígame qué cantidad sí le sale hoy y a qué hora le caigo.\n\nControla Mx | Gestor asignado"`,
    `"¿Cómo va, doña Kenia? Soy Ubaldo, de Controla Mx; llevo su cuenta con Banco Azteca ([número de cliente]).\n\nLe escribo por una cosa sencilla: quiero saber si su pago de esta semana ya quedó.\n\nSe lo pregunto directo porque en mi registro todavía no me aparece, y a veces el sistema se tarda un par de días en reflejarlo.\n\nSi usted ya lo hizo, con que me lo diga es suficiente y lo dejo anotado de una vez.\n\nY si no le ha salido, tampoco pasa nada: dígamelo y vemos qué le acomoda.\n\nUsted lleva un tramo hecho de su crédito y viene sosteniéndolo, así que lo que menos quiero es andarle marcando de más.\n\nCualquiera de las dos respuestas me sirve para saber cómo moverme.\n\n¿Me confirma si ya quedó? Y si le faltó, con cuánto y a qué hora, para anotarlo.\n\nControla Mx | Gestor asignado"`,
    `"Don Jorge, buen día. Antes de que le siga marcando quiero preguntarle algo.\n\nSoy Ubaldo, de Controla Mx, encargado de su crédito con Banco Azteca ([número de cliente]).\n\n¿Su abono de esta semana ya quedó cubierto, o todavía no ha podido?\n\nSe lo pregunto porque no quiero darle por hecho algo que a lo mejor usted ya resolvió.\n\nSi ya lo mandó, nada más avíseme y lo checo de mi lado.\n\nSi todavía no, dígamelo con confianza y buscamos cómo emparejarlo sin que se le junte.\n\nLo importante es que su cuenta quede clara y usted no ande con el pendiente encima.\n\nDígame la cantidad y la hora y yo me acomodo a esa zona.\n\nControla Mx | Gestor asignado"`,
    `"Su cuenta, doña Kenia — le escribe Ubaldo, de Controla Mx ([número de cliente], Banco Azteca).\n\nMe quedé con la duda de si su pago ya entró.\n\nEn mi registro no me aparece todavía, pero eso no quiere decir nada: hay veces que tarda en subir.\n\nAsí que prefiero preguntarle a usted directamente en vez de andar suponiendo.\n\n¿Ya lo hizo?\n\nSi la respuesta es sí, mándeme el dato y lo dejo en orden hoy mismo.\n\nSi es no, dígame nada más eso y desde ahí lo vemos con calma.\n\nNo necesito explicaciones ni que me cuente nada, solo el sí o el no.\n\n¿Cuál de las dos? Y si es la segunda, con cuánto le entro y a qué hora.\n\nControla Mx | Gestor asignado"`
  ],
  noestaba: [
    `"Doña Kenia, buen día. Soy Ubaldo, de Controla Mx, gestor de su cuenta con Banco Azteca ([número de cliente]).\n\nPasé hace rato a su domicilio y no la alcancé.\n\nNo se preocupe, entiendo que a esa hora la gente anda trabajando o fuera de casa.\n\nLe escribo para no dejar el asunto en el aire y que lo veamos por este medio.\n\nSu cuenta sigue con el pago pendiente y me gustaría dejarlo resuelto esta semana.\n\nSi me dice a qué hora suele estar, con gusto regreso cuando a usted le quede bien.\n\nY si prefiere no esperar a la visita, dígame qué cantidad alcanza a mover y avanzamos desde ahorita.\n\nDígame con cuánto lo espero y a qué hora regreso, y ahí nos vemos.\n\nControla Mx | Gestor asignado"`,
    `"Don Jorge, fui a su domicilio y no lo hallé. Le escribe Ubaldo, de Controla Mx, encargado de su crédito con Banco Azteca ([número de cliente]).\n\nLe mando este mensaje para no dejarlo pendiente hasta la próxima vuelta.\n\nSu cuenta sigue sin cubrirse y prefiero que lo arreglemos esta semana, no la que sigue.\n\nSi me dice el horario en que sí lo encuentro, ahí le caigo sin problema.\n\nY si de plano no se puede la visita, lo vemos por aquí y listo.\n\nLo que ya lleva pagado es avance suyo y no conviene frenarlo por una vuelta perdida.\n\nCon lo que traiga hoy avanzamos, aunque no sea el total.\n\n¿A qué hora le caigo y con cuánto le entro? Con eso lo dejo anotado.\n\nControla Mx | Gestor asignado"`
  ],
  promesa: [
    `"Don Jorge, soy Ubaldo, de Controla Mx, de su cuenta con Banco Azteca ([número de cliente]).\n\nHabíamos quedado en un pago y en mi registro todavía no aparece.\n\nSi ya lo realizó, mándeme el comprobante y lo verifico de una vez; a veces el sistema tarda en reflejarlo.\n\nY si se le complicó, tampoco pasa nada: prefiero que me lo diga a quedarme sin saber.\n\nUsted ya había dado el paso de acordar conmigo, y eso cuenta.\n\nLo que sigue es aterrizarlo en algo que sí le funcione esta vez.\n\nPuede ser la cantidad completa o el abono que alcance hoy, lo que sea real para usted.\n\n¿Me dice cuánto y cuándo, para dejarlo asentado?\n\nControla Mx | Gestor asignado"`
  ],
  ultima: [
    `"Buen día, doña Kenia. Le escribe Ubaldo, de Controla Mx, gestor asignado a su crédito Banco Azteca ([número de cliente]).\n\nSu cuenta continúa sin regularizarse y ya llevo varios intentos de localizarla.\n\nLe escribo directo porque prefiero que lo sepa por mí y no que se entere después.\n\nMientras el saldo siga vencido, los intereses moratorios se siguen acumulando sobre lo que debe.\n\nEso significa que cada semana que pasa la cantidad a cubrir es mayor, no menor.\n\nTodavía estamos a tiempo de resolverlo entre usted y yo, sin que el caso avance a la siguiente etapa de gestión.\n\nSi puede cubrir el total, perfecto; si no, dígame qué cantidad sí y vemos cómo acomodarlo.\n\nNecesito su respuesta hoy, aunque sea para decirme que no puede.\n\n¿Con cuánto y a qué hora? Dígame las dos y queda asentado.\n\nControla Mx | Gestor asignado"`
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
  const conLineas = pool.map(t => ({t, n: t.trim().split(/\n\s*\n/).length}));
  // Margen de una línea abajo y dos arriba: la firma y los teléfonos suman
  // renglones que no son argumento, y ser estricto dejaría grupos vacíos.
  // DOS PASADAS, no una. Antes se filtraba de golpe con el margen ancho y
  // el resultado se sorteaba entre todo lo que cupiera: con un grupo de
  // 4,4,4,7 líneas y una petición de "4 a 5", el de 7 salía tres de cada
  // diez veces. Ahora primero se busca lo que cae EXACTO en el rango, y
  // solo si no hay nada se abre el margen.
  const exacto = conLineas.filter(x => x.n >= min && x.n <= max);
  if(exacto.length) return exacto[Math.floor(Math.random()*exacto.length)].t;
  const dentro = conLineas.filter(x => x.n >= min-1 && x.n <= max+2);
  if(dentro.length) return dentro[Math.floor(Math.random()*dentro.length)].t;

  const centro = (min+max)/2;
  return conLineas.slice().sort((a,b)=>Math.abs(a.n-centro)-Math.abs(b.n-centro))[0].t;
}

export function obtenerEjemploFewShotIA(etapaValor, largo){
  const variantes = (largo && EJEMPLOS_FEWSHOT_LARGOS_IA[etapaValor])
    ? EJEMPLOS_FEWSHOT_LARGOS_IA[etapaValor]
    : (EJEMPLOS_FEWSHOT_IA[etapaValor] || EJEMPLOS_FEWSHOT_IA.seguimiento);
  const ejemplo = variantes[Math.floor(Math.random()*variantes.length)];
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
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en que le estás preguntando en vez de dar por hecho: si ya pagó, no quieres molestarlo con un cobro que no toca.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en su día de pago como referencia natural de por qué escribes justo ahora (solo si viene en los datos).'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en lo barato que le sale contestarte: una palabra suya y queda anotado, sin trámite y sin que tenga que explicar nada.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en que llevar su cuenta al día es de los dos: tú anotas, él confirma, y así nadie le marca de más.'}
];

export const PERFILES_PAGO_IA = {
  buena:     'Cliente con buen historial de pago: este atraso es la excepción, no su costumbre. Háblale desde ese respeto — transmite que esto no es lo habitual en él y que se resuelve rápido para que su cuenta vuelva a estar como siempre. Nada de sermones ni de explicarle consecuencias básicas como si fuera moroso crónico.',
  regular:   'Cliente que sí paga pero con altibajos: se atrasa y se empareja. Su problema suele ser de orden más que de voluntad — apóyate en facilitarle el hábito (apartar el pago el día que le cae su ingreso, adelantarlo para quitarse el pendiente) más que en advertencias.',
  batallozo: 'Cliente al que le cuesta trabajo pagar: exigirle el total o sermonearlo solo lo aleja. Ve directo a la salida más alcanzable — el abono que sí pueda hacer hoy, mínima fricción, pregunta fácil de responder. Evita usar el historial crediticio como argumento central.'
};

export const APERTURAS_ESTILO_IA = [
  'Arranca con el día de la semana REAL —el que dice [HOY], no el de este ejemplo— y su nombre ("Buen [día de HOY], [Nombre].") y preséntate al hilo, sin ceremonia.',
  'Arranca con su nombre a secas y una frase directa del asunto; tu presentación va integrada en esa misma frase, no en una aparte.',
  'Arranca con una pregunta corta ligada a su cuenta o a su día de pago, y preséntate inmediatamente después.',
  'Arranca presentándote antes de saludar, en una frase corta que ya incluya el nombre del cliente — nunca dejes el nombre suelto ni como frase aparte después de la presentación.',
  'Arranca usando su día de pago como gancho, solo si viene en los datos Y la cercanía te cuadra contra [HOY] ("Mañana es su día de pago, [Nombre]…" únicamente si de verdad es mañana), y preséntate enseguida.',
  'Arranca con un saludo distinto a "hola"/"buen día" ("¿Qué tal, [Nombre]?", "Muy buena tarde,") y preséntate al hilo.',
  'Arranca situando el momento según [HOY] ("Ya para cerrar la semana, [Nombre]…" solo si hoy es jueves o viernes; "Arrancando la semana," solo si es lunes o martes) y preséntate enseguida.',
  'Arranca con el asunto en frase mínima ("Su cuenta, [Nombre]:") y de inmediato saluda y preséntate.'
];

export const CIERRES_ESTILO_IA = [
  'formula el cierre como DOS opciones concretas a elegir (estilo "¿me adelanta el abono ahora o lo vemos en la visita?").',
  'formula el cierre como pregunta abierta calibrada ("¿con cuánto arrancamos hoy?").',
  'formula el cierre pidiendo una hora exacta.',
  'formula el cierre como un mini-sí fácil ("¿le parece?", "¿lo resolvemos hoy?") justo después de plantear el paso.',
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
export function obtenerArgumentosIA(cuantos, perfil, solucionV, soloLista){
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
  let idx = [0,1,2,3,4];
  if(solucionV==='liquidacion' || solucionV==='plan') idx = idx.filter(i=>i!==0);
  const PREFERENCIA_PERFIL = { buena:[1,3,4,2], regular:[2,0,1,3], batallozo:[0,2,3,4] };
  if(perfil && PREFERENCIA_PERFIL[perfil]){
    idx = PREFERENCIA_PERFIL[perfil].filter(i=>idx.includes(i)).slice(0,3);
    if(!idx.length) idx=[3]; // red de seguridad: la tranquilidad aplica a cualquier perfil
  }
  const args = idx.map(i=>pick(FACETAS[i]));
  if(soloLista) return args; // v2 arma su propio bloque; así no se duplica el pool verificado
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
export function bloqueHoyIA(){
  const d=new Date();
  const DIAS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
  const MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const h=d.getHours();
  const saludo = h<12 ? 'buenos días' : (h<19 ? 'buenas tardes' : 'buenas noches');
  const momento = h<12 ? 'mañana' : (h<19 ? 'tarde' : 'noche');
  const hhmm = `${h}:${String(d.getMinutes()).padStart(2,'0')}`;
  return `[HOY — DATO REAL, ES LA ÚNICA FUENTE VÁLIDA DE FECHA Y HORA]
Hoy es ${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}. Son las ${hhmm}, es de ${momento}.
- Si nombras el día de la semana, tiene que ser "${DIAS[d.getDay()]}". PROHIBIDO nombrar cualquier otro.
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
  const l = [
    `cliente: "${c.nombre}"`,
    `numero_cliente: "${c.numCliente}"`
  ];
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
  'saludo y presentación → situación de la cuenta → reconocimiento sereno de que la situación puede tener explicación → lo que gana al resolverlo → la salida concreta que se le ofrece → lo fácil que es dar el primer paso hoy → petición o pregunta de cierre',
  'saludo y presentación → pregunta que engancha, ligada a su día de pago → situación de la cuenta anclada al dato concreto → lo que sigue corriendo mientras no se resuelve → los dos caminos posibles → por qué conviene el más sencillo → petición o pregunta de cierre',
  'saludo y presentación → lo que el cliente gana al resolver → situación de la cuenta → una consecuencia real, dicha con calma y sin dramatizar → la salida u oferta → confirmación de que estás disponible para acompañarlo → petición o pregunta de cierre',
  'saludo y presentación → situación en una frase seca → el avance que ya lleva y no conviene perder → la salida más alcanzable, explicada → qué pasa si la deja pasar → recordatorio de que basta una respuesta corta → petición o pregunta de cierre'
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
export const ESQUELETOS_DOC_V2_IA = [
  'encabezado → constatación del adeudo y desde cuándo → lo que sigue corriendo mientras no se resuelva → lo que el cliente recupera al regularizar → ofrecimiento de contacto → firma',
  'encabezado → constatación del adeudo → la vía concreta que existe para resolverlo → lo que sigue corriendo si se deja pasar → ofrecimiento de contacto → firma',
  'encabezado → constatación del adeudo anclada a su día de pago → una sola consecuencia, dicha sin dramatizar → lo que gana al ponerse al corriente → ofrecimiento de contacto → firma'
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

export const ESQUELETOS_V2_IA = [
  'saludo y presentación → situación de la cuenta → salida u oferta → petición o pregunta de cierre',
  'saludo y presentación → lo que el cliente gana al resolver (el argumento del brief) → situación de la cuenta → petición o pregunta de cierre',
  'saludo y presentación → situación anclada al dato concreto del crédito (su cuota, su día de pago) → argumento breve → petición o pregunta de cierre',
  'saludo y presentación → la salida u oferta primero (lo fácil que es resolverlo) → situación de la cuenta → petición o pregunta de cierre',
  'saludo y presentación → pregunta que engancha (ligada a su cuenta o su día de pago) → situación → salida → cierre',
  'saludo y presentación → cierre-anticipo (la petición aparece temprano) → situación que la justifica → cierre reforzado en una frase',
  'saludo y presentación → situación en UNA sola frase seca → todo el resto es la salida y el beneficio → cierre'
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
export const VOZ_GESTOR_IA = `[VOZ] Escribes como el gestor de cobranza que teclea en WhatsApp entre una casa y la siguiente, en el noreste de México. No como un banco, no como un abogado, no como servicio al cliente.
- RITMO, no frases todas iguales: alterna cortas y largas a propósito. Una corta después de una larga es lo que da golpe; seis medianas seguidas no dan ninguno. Al menos una frase del mensaje encadena la observación con su consecuencia y respira; las demás, secas.
- USTED siempre, pero el usted CERCANO del norte: es cortesía, no distancia. "Le caigo", "ahí nos vemos", "quedamos así", "le marco" son de usted y son de la calle.
- Verbos de campo, no de oficina: pasar, caer, alcanzar, mover, juntar, emparejar, abonar, quitarse el pendiente, ponerse al día, dejarlo resuelto. Nunca "efectuar el pago", "realizar la liquidación", "proceder con", "a la brevedad".
- Del dinero se habla como se habla del dinero: "con lo que traiga", "lo que alcance hoy", "aunque sea una parte". No "un abono parcial conforme a".
- Se permiten, con medida (uno o dos en todo el mensaje, nunca encadenados): ándele, sale, va, ahorita, al ratito, de una vez, no hay bronca, sin problema.
- El registro es hablado; la ortografía, correcta. Nada de "pa'", "q", "xq" ni abreviaturas de chat.
- PRUEBA FINAL: si la frase podría aparecer igual en un mensaje de una aerolínea, un banco o una tienda en línea, no es tu voz. Reescríbela.`;

// En 2 o 3 líneas el léxico completo no cabe y se vuelve una directiva
// más compitiendo por el mismo renglón. Se queda lo que cambia la textura
// —frase corta, verbo de calle, la prueba del banco— y se va el catálogo.
export const VOZ_GESTOR_CORTA_IA = `[VOZ] Escribes como el gestor que teclea en WhatsApp entre una casa y la siguiente, en el noreste de México. No como un banco.
- Frases de 8 a 14 palabras. Usted, pero el usted cercano del norte.
- Verbos de calle: pasar, caer, alcanzar, mover, emparejar, abonar, quitarse el pendiente. Nunca "efectuar el pago", "a la brevedad", "proceder con".
- Si la frase podría aparecer igual en un mensaje de un banco o una aerolínea, no es tu voz: reescríbela.`;

// La notificación formal es un documento: el léxico de arriba la desarma.
// Se cambia la voz entera en vez de llenar la otra de excepciones.
export const VOZ_DOCUMENTO_IA = `[VOZ] Escribes un documento, no un chat. Registro expositivo y sobrio, tercera persona formal, sin emojis, sin coloquialismos y sin preguntas de conversación.
- Frases completas y declarativas. Un hecho por frase.
- Léxico de constatación: se hace de su conocimiento, registra, se encuentra vencido, a la fecha, permanece.
- Nada de dureza teatral ni de vocabulario de juzgado. La seriedad viene de la forma, no de las palabras grandes.
- Cierra ofreciendo el contacto: el documento existe para que el cliente llame, no para asustarlo.
- LA PRUEBA DEL FOLLETO: cada frase tiene que decir algo que solo aplique a ESTE crédito. Si una frase seguiría siendo verdad cambiándole el nombre al cliente y el banco, es relleno de folleto y se borra — no se reescribe, se borra. Formal no significa vago.
- Casos típicos de relleno, para que los reconozcas: prometer que "recupera el control", que "mantiene su historial sano para futuras operaciones", que existen "alternativas disponibles" sin nombrar ninguna, o anunciar que algo "requiere atención inmediata" sin decir qué pasa si no.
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
  // PASÉ Y NO ESTABA — techo en media. Su propia instrucción dice "sin
  // reproche por no haber estado, sin insinuar que se esconde": no hubo
  // conversación, solo una puerta cerrada, y endurecer el mensaje contra
  // alguien con quien ni siquiera se habló es lo que hace que bloqueen el
  // número. La presión se gana hablando, no tocando.
  {v:'noestaba', l:'🚪 Pasé y no estaba', consec:'visita', diasOk:true, hora:false,
   presionMax:'media',
   instr:()=>`El gestor ACUDIÓ HOY al domicilio registrado del cliente y no lo localizó — puede afirmarlo como hecho (él mismo lo constató).
- El objetivo es convertir la visita fallida en contacto: sin reproche por no haber estado, sin insinuar que se esconde.
- La cuenta puede describirse como "sigue pendiente" (hecho de registro); no dramatices la ausencia.
- NO menciones haber hablado con vecinos, familiares ni terceros, ni haber dejado recados con nadie.
- Pide algo fácil: a qué hora se le encuentra, o si prefiere resolver por este medio.`},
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
  // PROMESA INCUMPLIDA — sin topes. Aquí sí hubo conversación y sí hubo un
  // acuerdo que no se cumplió: la firmeza está ganada. Lo que la protege
  // no es un límite de presión sino su propia instrucción, que prohíbe
  // acusar y obliga a abrir siempre la puerta del comprobante.
  {v:'promesa', l:'🤝 Promesa incumplida', consec:'visita', diasOk:false, hora:false,
   instr:()=>`El cliente se COMPROMETIÓ a un pago (fecha u monto pueden venir en el contexto) y en el registro del gestor aún no se refleja.
- PROHIBIDO acusarlo de mentir, de incumplir "otra vez" o de ignorar al gestor. El ancla es el ACUERDO, con neutralidad: "quedamos en", "lo acordado aún no se refleja".
- NO afirmes con certeza que no pagó: el registro puede ir atrás. SIEMPRE abre la puerta del comprobante ("si ya lo realizó, compártame el comprobante y lo verifico").
- Si no pagó, normalízalo sin sermón y pide un paso concreto hoy (cantidad o nueva hora), en vez de otra promesa vaga.`},
  // ÚLTIMO AVISO — piso doble. La presión ya subía de suave a media (antes
  // cableado dentro de ia-mensajes.js, ahora declarado como todo lo demás).
  // Se le agrega piso de extensión: este mensaje tiene que constatar la
  // situación, nombrar al menos una consecuencia, dar la hora límite y
  // firmar. En 2 o 3 líneas algo de eso se cae, y lo que se cae siempre es
  // la consecuencia — que es justo lo que hace que este mensaje exista.
  {v:'ultima', l:'⏰ Último aviso', instr:()=>_sitInstr('ultima'), consec:'ultima', diasOk:true, hora:true,
   presionMin:'media', extensionMin:'normal'},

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
   presionMin:'media', extensionMin:'largo', objetivosOff:['responder'], perfilOff:true,
   // Excepción declarada: "Atentamente" y "Por medio del presente" están en
   // la lista de fórmulas prohibidas porque delatan plantilla — pero en un
   // documento formal son parte de la forma, y sus propios ejemplos las
   // usan. Sin esta excepción el prompt se contradecía a sí mismo.
   formulasPermitidas:['Atentamente','Por medio del presente']}
];

export const ORDEN_PRESION_V2   = ['suave','media','alta'];
export const ORDEN_EXTENSION_V2 = ['corto','normal','largo'];

/** Mete un valor dentro de [minimo, maximo] siguiendo el orden dado. */
export function encajarV2(valor, minimo, maximo, orden){
  let i = orden.indexOf(valor);
  if(i===-1) return valor;
  const j = minimo ? orden.indexOf(minimo) : -1;
  const k = maximo ? orden.indexOf(maximo) : -1;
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
export const SIN_CONSECUENCIAS_V2 = '[SIN CONSECUENCIAS] En este mensaje está PROHIBIDO mencionar cualquier consecuencia: nada de intereses moratorios, buró de crédito, acciones legales, escalamiento del caso ni advertencias de ningún tipo. Este mensaje persuade SOLO por lo que el cliente gana al resolver. Si alguna instrucción de ETAPA te remite a una lista de consecuencias permitidas, ignórala: en este mensaje esa lista está vacía a propósito.';

// OBJETIVO: qué cuenta como éxito de ESTE mensaje. Reemplaza al selector de producto — la
// salida concreta la eligen el modelo y el perfil (o PAX cuando aplique), no un chip.
export const OBJETIVOS_V2 = [
  {v:'hoy', l:'💰 Que pague hoy', solInstr:'',
   cierre:'la última línea antes de la firma pide una respuesta concreta para HOY: qué cantidad y a qué hora. Un mensaje que no pide respuesta no cobra.'},
  {v:'responder', l:'📞 Que responda', solInstr:'',
   cierre:'la última línea antes de la firma pide ÚNICAMENTE una respuesta fácil (un sí, una hora, un "aquí ando") — en este mensaje NO se exige cantidad ni pago inmediato: el objetivo es reabrir el contacto, y presionar por dinero aquí lo espanta.'},
  {v:'salida', l:'🧩 Que acepte una salida', 
   solInstr:'Ofrece DOS caminos para regularizar (por ejemplo: abonar hoy lo que tenga disponible, o acordar un plan a su medida) — solo la posibilidad, sin definir exhibiciones, montos, fechas ni porcentajes: los detalles se acuerdan contigo o con el banco.',
   cierre:'la última línea antes de la firma pide que elija uno de los caminos ofrecidos o que proponga el suyo.'}
];

// PRESIÓN: el dial real de cobranza. Decide registro Y política de advertencias juntos,
// siempre dentro del marco legal (284 Bis: informar consecuencias reales ≠ intimidar).
export const PRESIONES_V2 = [
  {v:'suave', l:'🕊️ Suave', consecOn:false,
   tono:'Cálido, cercano y de aliado: alguien que está del lado del cliente. PROHIBIDO mencionar consecuencias, advertencias, intereses moratorios, buró o acciones legales: este mensaje es 100% positivo — solo lo que el cliente gana al resolver.'},
  {v:'media', l:'⚖️ Media', consecOn:true,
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
          bloqueContexto, bloqueAcuerdo = '', cierreInstr, esLargo = false,
          relacion = 'deudor', sinCuenta = false, palancasGastadas = [] } = ctx;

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

  const poolEsq = esDocumento ? ESQUELETOS_DOC_V2_IA
                : esLargoEf   ? ESQUELETOS_LARGOS_V2_IA
                : esCorto     ? ESQUELETOS_CORTOS_V2_IA
                :               ESQUELETOS_V2_IA;
  const esqueleto      = poolEsq[Math.floor(Math.random()*poolEsq.length)];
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
  const argsCrudos = esCorto ? []
    : obtenerArgumentosIA(null, perfilPago, solucionObj.v, true).slice(0, 1);
  const palancas = esDocumento ? []
    : obtenerPersuasionIA(perfilPago, esCorto ? 1 : (esLargoEf ? 3 : 2), palancasGastadas,
        { montoAutorizado: !!incluirMonto, perfilBueno: perfilPago === 'buena' });

  const esNotifSinCifra = (etapaObj.v === 'notificacion') && !incluirMonto;
  const poolEj = esNotifSinCifra
    ? EJEMPLOS_NOTIF_SIN_MONTO_IA
    : ((esLargoEf && EJEMPLOS_FEWSHOT_LARGOS_IA[etapaObj.v])
        ? EJEMPLOS_FEWSHOT_LARGOS_IA[etapaObj.v]
        : (EJEMPLOS_FEWSHOT_IA[etapaObj.v] || EJEMPLOS_FEWSHOT_IA.seguimiento));
  const ejemplo = elegirEjemploPorLongitudIA(poolEj, extensionInstr);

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
  const REGLA_NOMBRE = `- El campo cliente de [DATOS_CLIENTE] trae el nombre completo tal como está en la base, casi siempre en MAYÚSCULAS. Nunca lo copies así: ni completo ni en mayúsculas sostenidas.
- Salúdalo con UNA sola palabra, la de su nombre de pila, escrita con mayúscula inicial y el resto en minúscula ("CARLOS CAIN GONZALEZ ANGELES" → "Carlos", o "don Carlos").
- OJO, el orden NO es fijo: unos registros empiezan por el nombre y otros por el apellido ("YANEZ ESPINOZA JORGE ALBERTO" → "Jorge", no "Yanez"). Identifica cuál de las palabras es el nombre de pila.
- Si NO estás seguro de cuál es el nombre de pila, salúdalo SIN nombre. Es preferible un saludo sin nombre a llamarlo por su apellido.`;

  // ── LEY ───────────────────────────────────────────────────────────
  const identidad = esDocumento
    ? `- El encabezado del documento (título, "C. Nombre", "Presente.") ES la apertura. No saludas ni te presentas: un documento no dice "le saluda". Tu nombre va UNA vez, en la firma.
- En el encabezado del documento SÍ va el nombre completo tal como viene, en formato "C. Nombre Completo" con mayúscula inicial en cada palabra — es un documento y lo identifica. La regla de saludar con una sola palabra NO aplica aquí.
- El número de cliente entre paréntesis, una sola vez, en la primera frase del cuerpo.`
    : sinCuenta
    ? `${REGLA_NOMBRE}
- Preséntate${nombreGestor ? ` como "${nombreGestor}"` : ' como su gestor'} de Controla Mx, encargado de su cuenta con Banco Azteca.
- NO tienes su número de cliente y NO debes inventarlo, deducirlo ni pedirlo entre paréntesis: preséntate sin él.`
    : esCorto
    ? `${REGLA_NOMBRE}
- Preséntate${nombreGestor ? ` como "${nombreGestor}"` : ' como su gestor'} de Controla Mx. CONDENSA presentación, banco y número de cliente en UNA sola frase.`
    : `${REGLA_NOMBRE}
- Preséntate${nombreGestor ? ` como "${nombreGestor}"` : ' como su gestor'} de Controla Mx, encargado de su cuenta con Banco Azteca, antes que cualquier dato del crédito.
- El número de cliente entre paréntesis, una sola vez, cerca del inicio.`;

  const leyMonto = incluirMonto
    ? '- Los montos de [DATOS_CLIENTE] se copian carácter por carácter: no los recalcules, no los redondees, no les cambies el formato. Preséntalos como lo que muestra tu registro, nunca como cifra absoluta e indiscutible.'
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
  const cierreObj = String(cierreInstr || 'la última línea antes de la firma es una petición concreta y fácil de responder.')
    .replace(' Un mensaje que no pide respuesta no cobra.', '').trim().replace(/\.$/, '');

  const recorrido = esDocumento
    ? `El documento recorre este orden: ${esqueleto}.`
    : `Ábrelo así: ${estiloApertura} De ahí, el mensaje recorre estas partes, y CADA UNA VA EN SU PROPIO PÁRRAFO, con una línea en blanco entre una y la siguiente — ninguna se funde con otra ni se resuelve de pasada: ${esqueleto}.`;
  const cierre = esDocumento
    ? 'Cierra ofreciendo el contacto para resolverlo. NO pidas cantidad ni hora: el documento existe para que el cliente llame.'
    : `Para cerrar, ${cierreObj}, y ${cierreEstiloFrase}`;

  const ENCARGO = `[EL ENCARGO] Esto es lo que vas a escribir. Es UNA instrucción, no una lista: léela entera antes de teclear la primera palabra.

Le escribes a la persona de [DATOS_CLIENTE].${quien} Tu tono es este: ${tonoObj.instr} Y para persuadirlo te apoyas sobre todo en ${anguloFrase}

${recorrido} ${cierre}

${palancas.length
  ? (palancas.length === 1
      ? `La palanca con la que lo mueves es ésta, y tiene que notarse en el mensaje entero, no en una línea suelta:\n· ${palancas[0].txt}`
      : `Las palancas con las que lo mueves son éstas ${palancas.length===2?'dos':'tres'}. Cada una necesita su propio espacio desarrollado — no las enuncies de pasada ni las amontones en una frase:\n${palancas.map(p=>'· '+p.txt).join('\n')}`)
  : ''}`;

  // ── MATERIA ───────────────────────────────────────────────────────
  const materia = [
    argsCrudos.length ? 'Argumentos disponibles:\n' + argsCrudos.map(a=>`  · ${a}`).join('\n') : '',
    solucionObj.instr ? `Alternativa que puedes ofrecer: ${solucionObj.instr}` : '',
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
- Tantos renglones de cuerpo como partes tenga el recorrido del ENCARGO, uno por cada una.`
    : `[CADENCIA] Cómo se ve esto en la pantalla del cliente:
- Tantos párrafos como partes tenga el recorrido del ENCARGO, uno por cada una. Como referencia deben salirte ${cadenciaEnParrafosIA(extensionInstr, nivel)}; si te salen menos, es que fundiste partes y hay que separarlas.
- Un párrafo = UNA idea, con una línea en blanco entre uno y el siguiente. Se cuentan PÁRRAFOS, no frases.
- Dos ideas soldadas con "ya que", "para que", "además" o "lo cual" son dos párrafos haciendo el trabajo de uno: pártelas.
- La firma y la línea de teléfonos van aparte y no entran en la cuenta.`;

  const gastado = [bloqueNoRepetir, bloqueVariedad].filter(Boolean).join('\n\n');
  const bloqueAval = bloqueDestinatarioV2(relacion);
  const vetoTerceros = vetoTercerosV2({ situacion: etapaObj, contexto: bloqueContexto, relacion });

  const _prompt = `[ROL] Eres el gestor de cobranza de "Controla Mx" asignado a esta cuenta de Banco Azteca. Escribes UN mensaje de WhatsApp en español, listo para enviar. No eres una IA ni te presentas como tal: eres el gestor.

[LEY] Nada de lo que sigue después levanta una sola de estas. Si una instrucción posterior las contradice, mandan éstas.
${LEY}${vetoTerceros ? '\n\n'+vetoTerceros : ''}${bloqueAval ? '\n\n'+bloqueAval : ''}

${bloqueVoz}

${bloqueHoyIA()}

${bloqueConsecuencias}

[LA SITUACIÓN] ${etapaObj.instr}
${horaLimiteLinea ? horaLimiteLinea + '\n- La hora límite es para su RESPUESTA (pide que conteste antes de esa hora); no condiciones el pago ni inventes consecuencias ligadas a esa hora.' : ''}${bloqueContexto ? '\n\n'+bloqueContexto : ''}${bloqueAcuerdo ? '\n\n'+bloqueAcuerdo : ''}

${ENCARGO}

${CADENCIA}
${esDocumento ? '' : '\n'+CIERRE_AMARRADO_IA+'\n'}${(!esDocumento && etapaObj.noAfirma) ? '\n'+PERSUASION_CONDICIONAL_IA+'\n' : ''}${MATERIA ? '\n'+MATERIA+'\n' : ''}
[ASÍ SUENA] Un mensaje TERMINADO de otro cliente, resuelto en esta misma situación. Fíjate en la voz, en el ritmo y en el tipo de cierre. NO copies su arranque, su orden ni su longitud: el tuyo tiene que sonar a otra persona escribiendo el mismo día. Lo único entre corchetes son huecos de datos; el resto es prosa terminada, y así debe salir la tuya. El nombre y las cifras del ejemplo NO son de tu cliente.
${ejemplo}${gastado ? '\n\n'+gastado : ''}

[SALIDA] Solo el texto final que leerá el cliente. Sin introducciones, sin notas, sin markdown, sin comillas envolviendo el texto.`;

  auditarInterpolacionIA('construirSystemPromptV2IA', _prompt, {
    bloqueConsecuencias, bloqueAvance: esCorto ? '' : bloqueAvance,
    bloqueNoRepetir, bloqueVariedad, bloqueContexto, bloqueAcuerdo,
    palancas: palancas.map(p=>p.txt).join('\n'),
  });
  // Se devuelven junto al prompt para que el llamador las guarde como
  // gastadas: sin eso la rotación no tiene memoria y vuelve el problema
  // de la combinación fija.
  construirSystemPromptV2IA.ultimasPalancas = palancas.map(p=>p.v);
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

// ── 1. LAS CUATRO SITUACIONES DE DOMICILIO ──────────────────────────
//
// Vienen de MOTIVOS_DIR con su instrucción COPIADA CARÁCTER POR
// CARÁCTER. No se reescriben al mudarlas: cada una está redactada
// contra un caso real de campo, y "aprovechar la mudanza para mejorar
// el texto" es cómo se pierde una regla sin que nadie lo note.
//
// LOS TOPES SON NUEVOS Y VAN RAZONADOS. En directos no existían porque
// aquel motor no tenía árbitro; al entrar aquí les toca pasar por
// resolverSituacionV2 como a todas.
export const SITUACIONES_DOMICILIO_V2 = [
  // Nadie constató el impago aquí: el gestor solo sabe que la puerta
  // no era la correcta. Presión alta contra alguien de quien ni
  // siquiera se confirmó el domicilio es lo que hace que bloqueen el
  // número. Techo en suave, y el atraso NO aplica: la escena no afirma
  // que deba nada hoy, pide una dirección.
  {v:'ya_no_vive', l:'🚪 Ya no vive en el domicilio', consec:'visita',
   diasOk:false, hora:false, presionMax:'suave',
   instr:()=>'Contexto: en el domicilio te dijeron que ya no vive ahí (no lo afirmes como hecho). Pídele con calidez que confirme su domicilio actual, y aprovecha el contacto para encaminarlo a resolver su cuenta: hazle ver que quieres ayudarle a ponerse al corriente y ofrécele cómo.'},

  {v:'no_localizado', l:'🔍 No pude ubicar el domicilio', consec:'visita',
   diasOk:false, hora:false, presionMax:'suave',
   instr:()=>'Contexto: no pudiste localizar su domicilio. Pídele que confirme su dirección o mande ubicación, y usa el contacto para encaminarlo a resolver su cuenta con la salida más cómoda para él.'},

  {v:'confirmar_dom', l:'✅ Confirmar domicilio actual', consec:'visita',
   diasOk:false, hora:false, presionMax:'suave',
   instr:()=>'Contexto: necesitas que confirme o actualice su domicilio. Pídeselo con amabilidad y aprovecha el contacto para encaminarlo a resolver su cuenta, ofreciéndole la salida más fácil para ponerse al corriente.'},

  // LA MÁS DELICADA DE LAS CUATRO. Hay un tercero que ya vio al gestor
  // en la puerta. Su instrucción trae un LÍMITE ESTRICTO propio y por
  // eso entra con presionMax 'suave' y sin consecuencias posibles:
  // cualquier advertencia escrita aquí es una advertencia que un
  // tercero puede acabar leyendo.
  {v:'atendio_otro', l:'🤝 Me atendió otra persona', consec:'visita',
   diasOk:false, hora:false, presionMax:'suave', terceroEnJuego:true,
   instr:()=>'Contexto: en el domicilio atendió alguien más, no él. LÍMITE ESTRICTO: no reveles a terceros que tiene una deuda ni menciones cobranza en lo que pueda leer un tercero. El mensaje va dirigido a ÉL directamente: pídele que se comunique contigo y, ya hablándole a él, encamínalo con calidez a resolver su cuenta y ofrécele la salida más fácil.'}
];

// El catálogo único que verán LAS DOS pantallas.
export const SITUACIONES_UNIFICADAS_V2 = [...SITUACIONES_V2, ...SITUACIONES_DOMICILIO_V2];

// ── 2. LA ÚNICA SITUACIÓN QUE EXIGE UN DATO ─────────────────────────
//
// EL CRITERIO ANTERIOR ESTABA MAL Y COSTÓ LA SITUACIÓN MÁS USADA.
// Apagué 'seguimiento' y 'promesa' deduciendo del rótulo que
// presuponían calendario de pagos. Leyendo qué consumen de verdad:
//
//   seguimiento — montoDefault:false, diasOk:false, y el atraso manual
//                 se pone en cero a propósito en los DOS lados
//                 (ia-mensajes.js:1057 y armar-prompt.mjs:187). Su
//                 instrucción dice "el gestor NO SABE si ya pagó": lo
//                 que presupone es IGNORANCIA sobre el pago, que es
//                 exactamente el estado en que estás con un número
//                 fuera de la cartera. Es la que MENOS expediente
//                 necesita de las diez.
//   promesa     — construirBloqueAcuerdoIA devuelve '' si no hay
//                 compromiso registrado, y el servidor ya lo condiciona.
//                 Degrada sola. Un acuerdo de palabra con alguien que
//                 no está en la base es un caso real de campo.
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

// ── 5. DATOS SIN EXPEDIENTE ─────────────────────────────────────────
//
// construirBloqueDatosIA asume numCliente y cuota. Para un número libre
// no hay ninguno de los dos, y el prompt manda "el número de cliente
// entre paréntesis, cerca del inicio": una orden imposible de cumplir
// hace que el modelo se la invente o se trabe.
//
// NO SE EMITE LA LÍNEA QUE NO EXISTE. Mismo criterio que el blindaje de
// ruta/NaN que ya está en el archivo: una línea vacía o en cero invita
// al modelo a rellenarla.
export function construirBloqueDatosLibreIA(nombre, telefono, nombreGestor, montoNum, incluirMonto, semanasAtraso, numCuenta){
  const l = [`cliente: "${String(nombre||'').trim()}"`];
  // Tecleado a mano cuando el gestor lo trae del PAX. Es lo que enciende
  // la Notificación formal en el panel de número libre.
  if(String(numCuenta||'').trim()) l.push(`numero_cliente: "${String(numCuenta).trim()}"`);
  if(incluirMonto && montoNum>0 && isFinite(montoNum)) l.push(`monto_en_atraso: "${Math.round(montoNum)}"`);
  if(semanasAtraso>0 && isFinite(semanasAtraso))       l.push(`semanas_de_atraso: ${semanasAtraso}`);
  if(telefono)     l.push(`telefonos_contacto: "${telefono}"`);
  if(nombreGestor) l.push(`nombre_gestor: "${nombreGestor}"`);
  return `[DATOS_CLIENTE]\n${l.join('\n')}`;
}

/**
 * La línea de identidad cuando NO hay número de cuenta.
 * La consume el constructor: sin esto pediría un dato inexistente.
 */
export const IDENTIDAD_SIN_CUENTA_V2 = `- Saludas por su nombre y te presentas como gestor de Controla Mx, encargado de su cuenta con Banco Azteca.
- NO tienes su número de cliente y NO debes inventarlo ni pedirlo entre paréntesis: preséntate sin él.`;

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
export const CIERRE_AMARRADO_IA = `[CÓMO CIERRA] La última línea antes de la firma pide TRES cosas en una sola pregunta: que confirme, con cuánto y a qué hora.
- El momento que le propones es concreto y cercano — hoy o mañana. No ofrezcas nada más lejos y no expliques por qué: no menciones plazos, no cuentes horas, no digas "tiene hasta".
- PROHIBIDAS las salidas anchas EN TODO EL MENSAJE, no solo en el cierre: "cuando pueda", "en estos días", "a la brevedad", "esta semana", "lo vemos", "me avisa", "sin prisa". Suenan amables y desamarran el mensaje entero — una sola de estas en cualquier párrafo deshace el compromiso que pide el cierre.
- Ojo con la rama del "si ya pagó": ahí es donde se cuela. Pedir el comprobante también lleva momento — "hoy mismo", "en cuanto pueda verlo" —, nunca "cuando pueda".
- Si puedes, haz que su respuesta quede ANOTADA. Una cifra y una hora que él dio y que tú registras pesan distinto que una intención suelta.
- El cierre pide MOVIMIENTO, no el total: la cantidad que sí pueda hoy.`;

// ── PERSUADIR SIN AFIRMAR ───────────────────────────────────────────
// Vale para 'seguimiento', que es la situación más usada y la que tiene
// prohibido afirmar el impago. La persuasión no se pierde: se muda a la
// rama condicional, donde se puede desarrollar entera sin acusar de nada.
export const PERSUASION_CONDICIONAL_IA = `[DÓNDE VA LA PERSUASIÓN] En esta situación no sabes si ya pagó, así que no puedes afirmar que deba nada. Eso NO significa un mensaje flojo.
- Plantea las dos ramas y desarrolla la segunda: si ya pagó, que te lo diga y queda cerrado; si le faltó, ahí va todo el peso — el argumento, la urgencia, la salida y la petición.
- Todo lo que en otra situación sería afirmación, aquí va condicionado: "si quedó pendiente", "mientras algo reste". Así el que ya pagó no se ofende y el que no, lo lee completo.
- La firmeza NO viene de acusarlo: viene de cuánto esperas su respuesta. Exigir contestación hoy es firme y no afirma nada.`;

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

