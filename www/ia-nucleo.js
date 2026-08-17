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
// REDACCIÓN — escribir el mensaje que lee el cliente. Es la tarea cara:
// registro, ritmo, léxico, no repetirse. Va con el modelo grande primero.
// El Lite queda de respaldo: más vale un mensaje sencillo que ninguno
// cuando el gestor está parado en una puerta.
//
// EXTRACCIÓN — leer una pantalla del PAX, clasificar una respuesta,
// sacar campos. Determinista, a temperature 0.1, y el Lite lo hace igual
// de bien por una fracción del costo. No se toca.
//
// COSTO. Con ~1.600 tokens de entrada y ~200 de salida por mensaje, pasar
// la redacción al modelo grande sale unas cuatro veces más cara por
// mensaje: del orden de 0,22 a 0,90 dólares al mes para los tres
// gestores juntos. La extracción, que es la que más llamadas hace, sigue
// en Lite.
// DECISIÓN DE ANGEL (v251): redacción en Lite, como estaba. En el nivel
// gratuito el modelo grande tiene un tope diario muy por debajo de los
// mensajes de una jornada, así que ponerlo de primero cambiaba un mensaje
// mediocre por ningún mensaje a media tarde.
//
// CONSECUENCIA A SABIENDAS: sin segundo modelo en la lista, un 429 del
// Lite deja al gestor sin mensaje en la puerta. Volver a poner un
// respaldo es añadir un nombre a este arreglo — una línea, y va por
// Netlify sin compilar.
export const MODELOS_REDACCION = ['gemini-3.1-flash-lite'];
export const MODELOS_EXTRACCION = ['gemini-3.1-flash-lite', 'gemini-2.5-flash'];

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
- Usa frases tipo "necesito confirmar si ya realizó su pago" o "indíqueme si puedo localizarle hoy para tomar el pago" (nunca "voy a pasar", siempre "puedo pasar" o equivalente en condicional).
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
  const permitidos = ANGULOS_IA.filter(a=>a.etapas.includes(etapaValor));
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
    `"Buen día, doña Kenia. Le escribe Ubaldo, de Controla Mx; llevo su cuenta con Banco Azteca ([número de cliente]).\nHoy traigo su calle en la ruta y su pago sigue pendiente.\n¿Con cuánto le alcanza hoy y a qué hora le caigo?\nControla Mx | Gestor asignado"`,
    `"Don Jorge, le aviso antes de llegar. Soy Ubaldo, el gestor de su crédito Banco Azteca aquí en Controla Mx ([número de cliente]).\nHoy paso por su domicilio y el atraso sigue ahí.\nSi prefiere no esperarme, dígame qué cantidad mueve ahorita y lo dejamos resuelto.\nControla Mx | Gestor asignado"`,
    `"Kenia, ¿la alcanzo hoy en su casa?\nSoy Ubaldo, de Controla Mx, encargado de su cuenta con Banco Azteca ([número de cliente]). Su crédito trae atraso y hoy me toca su zona.\nDígame la hora y con lo que traiga avanzamos.\nControla Mx | Gestor asignado"`
  ],
  seguimiento: [
    `"Buen día, doña Kenia. Soy Ubaldo, de Controla Mx, llevo su cuenta con Banco Azteca ([número de cliente]).\n¿Alcanzó a hacer su pago de esta semana o le quedó pendiente?\nSi ya lo hizo, con que me diga es suficiente y lo anoto.\nControla Mx | Gestor asignado"`,
    `"Sr. Yáñez, le escribe Ubaldo, gestor de su crédito Banco Azteca en Controla Mx ([número de cliente]).\nLe escribo nada más para confirmar cómo va su pago; no quiero darle por hecho algo que a lo mejor usted ya resolvió.\nSi le faltó, dígame y vemos qué le acomoda.\nControla Mx | Gestor asignado"`,
    `"Su cuenta, Kenia: soy Ubaldo, de Controla Mx, encargado de su crédito con Banco Azteca ([número de cliente]).\n¿Le puedo pasar hoy a recoger su pago, o ya quedó cubierto?\nUna palabra suya y lo dejo en orden.\nControla Mx | Gestor asignado"`
  ],
  noestaba: [
    `"Doña Kenia, buen día. Soy Ubaldo, de Controla Mx, gestor de su cuenta con Banco Azteca ([número de cliente]).\nPasé hace rato a su domicilio y no la alcancé.\nDígame a qué hora la encuentro y regreso, o si prefiere lo vemos por aquí.\nControla Mx | Gestor asignado"`,
    `"Le escribe Ubaldo, de Controla Mx, don Jorge; llevo su crédito con Banco Azteca ([número de cliente]).\nEstuve en su domicilio y no lo hallé, y entiendo que a esa hora anda trabajando.\nPara no dejarlo en el aire: ¿le caigo más tarde o adelantamos algo desde ahorita?\nControla Mx | Gestor asignado"`,
    `"Kenia, ¿a qué hora la encuentro?\nSoy Ubaldo, de Controla Mx, de su cuenta con Banco Azteca ([número de cliente]). Fui a su domicilio hoy y no la ubiqué; su pago sigue pendiente.\nDígame la hora que le quede y ahí nos vemos.\nControla Mx | Gestor asignado"`
  ],
  // El registro cambia por completo: aquí no hay voz de calle. Tres
  // aperturas distintas a propósito — si comparten arranque, el modelo lo
  // clona y los tres gestores acaban mandando el mismo documento.
  notificacion: [
    `"NOTIFICACIÓN DE ADEUDO VENCIDO\nC. Kenia Judith Ruvalcaba Hernández\nPresente.\n\nPor este medio le informo que su crédito con Banco Azteca ([número de cliente]) registra un saldo vencido y exigible de [monto].\nMientras el adeudo permanezca en esta situación continúan generándose intereses moratorios y su historial se mantiene reportado ante las Sociedades de Información Crediticia.\nEsta cantidad está autorizada para cubrirse dentro de las próximas 24 horas; transcurrido ese plazo la autorización se pierde y tendría que solicitarse de nuevo.\nQuedo a sus órdenes para resolverlo hoy mismo.\n\nAtentamente,\nUbaldo Reyna\nControla Mx | Gestor asignado"`,
    `"AVISO DE SALDO VENCIDO Y EXIGIBLE\nC. Jorge Alberto Yáñez Espinoza\nPresente.\n\nSu cuenta con Banco Azteca ([número de cliente]) mantiene a la fecha un saldo vencido de [monto], sin que se haya recibido el pago correspondiente.\nLe informo que el saldo vencido sigue generando intereses moratorios y que su reporte permanece ante las Sociedades de Información Crediticia mientras no se regularice.\nTengo autorizada esa cantidad por las próximas 24 horas. Si no se cubre en ese término, la autorización deja de estar vigente.\nComuníquese conmigo y lo revisamos.\n\nAtentamente,\nUbaldo Reyna\nControla Mx | Gestor asignado"`,
    `"NOTIFICACIÓN DE CUENTA EN ATRASO\nC. Kenia Judith Ruvalcaba Hernández\nPresente.\n\nHago de su conocimiento que su crédito Banco Azteca ([número de cliente]) se encuentra vencido y exigible por [monto].\nEl adeudo continúa acumulando intereses moratorios y el Banco conserva la vía legal para exigir el pago del título de crédito que usted firmó.\nLa cantidad indicada está autorizada únicamente por las próximas 24 horas.\nEstoy para atenderle y dejarlo resuelto.\n\nAtentamente,\nUbaldo Reyna\nControla Mx | Gestor asignado"`
  ],
  promesa: [
    `"Don Jorge, buen día. Soy Ubaldo, de Controla Mx, de su crédito con Banco Azteca ([número de cliente]).\nEl pago que quedamos todavía no me aparece en el registro.\nSi ya lo hizo, mándeme el ticket y lo verifico; si se le atravesó algo, dígame qué cantidad sí le sale hoy.\nControla Mx | Gestor asignado"`,
    `"Kenia, le escribe Ubaldo, de Controla Mx, gestor de su cuenta Banco Azteca ([número de cliente]).\nSeguimos con lo que acordamos pendiente de reflejarse. A veces el sistema tarda: si tiene comprobante, páseme la fecha y lo checo.\nY si no se pudo, no hay bronca, lo acomodamos hoy.\n¿Cuánto y a qué hora?\nControla Mx | Gestor asignado"`,
    `"Lo que acordamos, don Jorge: soy Ubaldo, de Controla Mx, llevo su crédito con Banco Azteca ([número de cliente]).\nEn mi registro aún no entra ese pago.\n¿Ya lo realizó? Mándeme la foto del ticket. Si no, dígame qué alcanza y desde ahí seguimos.\nControla Mx | Gestor asignado"`
  ],
  ultima: [
    `"Doña Kenia, soy Ubaldo, de Controla Mx, gestor de su cuenta con Banco Azteca ([número de cliente]).\nSu cuenta sigue sin regularizarse y los intereses moratorios corren sobre lo vencido.\nNecesito su respuesta hoy, antes de que el caso avance a la siguiente etapa de gestión.\n¿Va a poder o no?\nControla Mx | Gestor asignado"`,
    `"Sr. Yáñez, le escribe Ubaldo, de Controla Mx, por su crédito Banco Azteca ([número de cliente]).\nNo he tenido respuesta suya y la cuenta continúa vencida; mientras siga así, el reporte se mantiene ante las Sociedades de Información Crediticia.\nDígame hoy si realiza su pago, aunque sea para saber a qué atenerme.\nControla Mx | Gestor asignado"`,
    `"Don Jorge, hasta aquí llego yo antes de que el caso avance.\nSoy Ubaldo, de Controla Mx, encargado de su cuenta Banco Azteca ([número de cliente]). Su crédito permanece sin regularizar.\nTodavía lo arreglamos entre usted y yo: dígame hoy con cuánto le entramos.\nControla Mx | Gestor asignado"`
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
  `"NOTIFICACIÓN DE ADEUDO VENCIDO\nC. Kenia Judith Ruvalcaba Hernández\nPresente.\n\nPor este medio le informo que su crédito con Banco Azteca ([número de cliente]) registra pagos vencidos y exigibles a la fecha.\nSu día de pago es el lunes y a la fecha no se ha recibido el correspondiente.\nMientras el adeudo permanezca en esta situación continúan generándose intereses moratorios y su historial se mantiene reportado ante las Sociedades de Información Crediticia.\nComuníquese conmigo y revisamos hoy mismo cómo regularizarlo.\n\nAtentamente,\nUbaldo Reyna\nControla Mx | Gestor asignado"`,
  `"AVISO DE CUENTA VENCIDA\nC. Jorge Alberto Yáñez Espinoza\nPresente.\n\nHago de su conocimiento que su cuenta con Banco Azteca ([número de cliente]) se encuentra vencida y exigible.\nA la fecha no se ha recibido el pago que corresponde a su día, y el rezago continúa generando intereses moratorios sobre el saldo.\nEl Banco conserva la vía legal para exigir el pago del título de crédito que usted firmó.\nEstoy para atenderle: comuníquese conmigo y lo dejamos resuelto.\n\nAtentamente,\nUbaldo Reyna\nControla Mx | Gestor asignado"`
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
    `"Buen día, doña Kenia. Le saluda Ubaldo, de Controla Mx; soy quien lleva su cuenta con Banco Azteca ([número de cliente]).\nLe escribo porque su crédito trae atraso y hoy tengo su domicilio dentro de la ruta.\nSé que a veces la semana se junta y el pago se recorre sin querer; me pasa con varios clientes este mes.\nPor eso prefiero avisarle antes de llegar, para que lo veamos como a usted le acomode.\nSi hoy alcanza a cubrir su pago completo, con eso queda al corriente y se quita el pendiente de encima.\nY si no le sale completo, dígame qué cantidad sí puede y desde ahí lo emparejamos.\nCualquiera de las dos se arregla en dos minutos cuando pase.\n¿Con cuánto le entro hoy y a qué hora la encuentro?\nControla Mx | Gestor asignado"`,
    `"Don Jorge, le aviso antes de caerle. Soy Ubaldo, gestor de su crédito de Banco Azteca aquí en Controla Mx ([número de cliente]).\nSu cuenta registra atraso y hoy me toca pasar por su zona.\nLe mando el mensaje porque prefiero que sepa a qué voy y no tomarlo por sorpresa.\nSu cuota es la de siempre y su día de pago no ha cambiado; lo único pendiente es ponerse al día.\nQuedar al corriente le evita que el rezago siga creciendo y le deja la cuenta limpia para lo que necesite después.\nSi hoy no le sale el total, con un abono avanzamos y no se queda parado.\nUsted dígame la cantidad y yo me acomodo al horario que le funcione.\n¿A qué hora le caigo y con cuánto lo espero?\nControla Mx | Gestor asignado"`
  ],
  seguimiento: [
    `"Doña Kenia, le escribe Ubaldo, de Controla Mx, encargado de su cuenta con Banco Azteca ([número de cliente]).\nLa busco para confirmar cómo va con su pago de esta semana.\nSi ya lo hizo, no me haga caso y mándeme el comprobante cuando pueda, nada más para dejarlo anotado de mi lado.\nY si todavía le quedó pendiente, no hay bronca: para eso estoy.\nA veces solo es que la fecha no le cuadró con su ingreso, y eso se acomoda fácil.\nPuedo pasar a recogerlo el día y la hora que usted me diga.\nO si prefiere, revisamos juntos qué alternativa le acomoda mejor para emparejarse.\n¿Me confirma con una palabra cómo está su caso?\nControla Mx | Gestor asignado"`,
    `"Buen día, Sr. Yáñez. Soy Ubaldo y llevo su crédito de Banco Azteca aquí en Controla Mx ([número de cliente]).\nLe escribo para saber si su pago de esta semana ya quedó cubierto.\nSe lo pregunto directo porque no quiero darle por hecho algo que a lo mejor usted ya resolvió.\nSi ya lo hizo, con que me lo diga es suficiente y lo dejo anotado.\nSi le faltó, dígamelo con confianza: estar al corriente le mantiene la cuenta en orden y sin cargos que se junten.\nTengo forma de acomodarle el paso, ya sea que abone algo ahorita o que veamos una alternativa.\nLo importante es no dejarlo correr más semanas.\n¿Me dice si ya pagó o si le echo la mano para resolverlo?\nControla Mx | Gestor asignado"`
  ],
  noestaba: [
    `"Doña Kenia, buen día. Soy Ubaldo, de Controla Mx, gestor de su cuenta con Banco Azteca ([número de cliente]).\nPasé hace rato a su domicilio y no la alcancé.\nNo se preocupe, entiendo que a esa hora la gente anda trabajando o fuera de casa.\nLe escribo para no dejar el asunto en el aire y que lo veamos por este medio.\nSu cuenta sigue con el pago pendiente y me gustaría dejarlo resuelto esta semana.\nSi me dice a qué hora suele estar, con gusto regreso cuando a usted le quede bien.\nY si prefiere no esperar a la visita, dígame qué cantidad alcanza a mover y avanzamos desde ahorita.\n¿Qué le acomoda más, que regrese o que lo veamos por aquí?\nControla Mx | Gestor asignado"`,
    `"Don Jorge, fui a su domicilio y no lo hallé. Le escribe Ubaldo, de Controla Mx, encargado de su crédito con Banco Azteca ([número de cliente]).\nLe mando este mensaje para no dejarlo pendiente hasta la próxima vuelta.\nSu cuenta sigue sin cubrirse y prefiero que lo arreglemos esta semana, no la que sigue.\nSi me dice el horario en que sí lo encuentro, ahí le caigo sin problema.\nY si de plano no se puede la visita, lo vemos por aquí y listo.\nLo que ya lleva pagado es avance suyo y no conviene frenarlo por una vuelta perdida.\nCon lo que traiga hoy avanzamos, aunque no sea el total.\n¿Le caigo más tarde o adelantamos algo desde ahorita?\nControla Mx | Gestor asignado"`
  ],
  promesa: [
    `"Don Jorge, soy Ubaldo, de Controla Mx, de su cuenta con Banco Azteca ([número de cliente]).\nHabíamos quedado en un pago y en mi registro todavía no aparece.\nSi ya lo realizó, mándeme el comprobante y lo verifico de una vez; a veces el sistema tarda en reflejarlo.\nY si se le complicó, tampoco pasa nada: prefiero que me lo diga a quedarme sin saber.\nUsted ya había dado el paso de acordar conmigo, y eso cuenta.\nLo que sigue es aterrizarlo en algo que sí le funcione esta vez.\nPuede ser la cantidad completa o el abono que alcance hoy, lo que sea real para usted.\n¿Me dice cuánto y cuándo, para dejarlo asentado?\nControla Mx | Gestor asignado"`
  ],
  ultima: [
    `"Buen día, doña Kenia. Le escribe Ubaldo, de Controla Mx, gestor asignado a su crédito Banco Azteca ([número de cliente]).\nSu cuenta continúa sin regularizarse y ya llevo varios intentos de localizarla.\nLe escribo directo porque prefiero que lo sepa por mí y no que se entere después.\nMientras el saldo siga vencido, los intereses moratorios se siguen acumulando sobre lo que debe.\nEso significa que cada semana que pasa la cantidad a cubrir es mayor, no menor.\nTodavía estamos a tiempo de resolverlo entre usted y yo, sin que el caso avance a la siguiente etapa de gestión.\nSi puede cubrir el total, perfecto; si no, dígame qué cantidad sí y vemos cómo acomodarlo.\nNecesito su respuesta hoy, aunque sea para decirme que no puede.\n¿Qué me dice?\nControla Mx | Gestor asignado"`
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
  const conLineas = pool.map(t => ({t, n: t.split('\n').length}));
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

export const PERFILES_PAGO_IA = {
  buena:     'Cliente con buen historial de pago: este atraso es la excepción, no su costumbre. Háblale desde ese respeto — transmite que esto no es lo habitual en él y que se resuelve rápido para que su cuenta vuelva a estar como siempre. Nada de sermones ni de explicarle consecuencias básicas como si fuera moroso crónico.',
  regular:   'Cliente que sí paga pero con altibajos: se atrasa y se empareja. Su problema suele ser de orden más que de voluntad — apóyate en facilitarle el hábito (apartar el pago el día que le cae su ingreso, adelantarlo para quitarse el pendiente) más que en advertencias.',
  batallozo: 'Cliente al que le cuesta trabajo pagar: exigirle el total o sermonearlo solo lo aleja. Ve directo a la salida más alcanzable — el abono que sí pueda hacer hoy, mínima fricción, pregunta fácil de responder. Evita usar el historial crediticio como argumento central.'
};

export const APERTURAS_ESTILO_IA = [
  'Arranca con el día de la semana REAL —el que dice [HOY], no el de este ejemplo— y su nombre ("Buen [día de HOY], [Nombre].") y preséntate al hilo, sin ceremonia.',
  'Arranca con su nombre a secas y una frase directa del asunto; tu presentación va integrada en esa misma frase, no en una aparte.',
  'Arranca con una pregunta corta ligada a su cuenta o a su día de pago, y preséntate inmediatamente después.',
  'Arranca presentándote primero, seco y breve ("[Gestor], de Controla Mx."), y saluda con su nombre justo después.',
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
  if(c.tipo==='ruta' || total<=0 || hechos<=0 || hechos/total < 0.5) return '';
  // Con el monto EXCLUIDO no se le dan números al modelo: dos rondas de prohibición no bastaron
  // para evitar que dedujera el monto multiplicando pagos × cuota. Sin pagos ni total no hay
  // nada que multiplicar — el avance se expresa solo como proporción cualitativa.
  if(!incluirMonto){
    const prop = hechos/total;
    const nivel = prop>=0.9 ? 'está a nada de terminar su crédito — la parte difícil ya la hizo'
               : prop>=0.75 ? 'ya cubrió la mayor parte de su crédito'
               : 'ya recorrió más de la mitad de su crédito';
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
- FRASES CORTAS: la mayoría entre 8 y 14 palabras. Si una frase pide dos comas para respirar, pártela en dos.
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
  const sit = SITUACIONES_V2.find(x=>x.v===etapa) || SITUACIONES_V2[0];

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
          bloqueContexto, bloqueAcuerdo = '', cierreInstr, esLargo = false } = ctx; // contexto de campo, cierre por objetivo y longitud (Panel v2)

  // ── EL BRIEF SE PODA POR LONGITUD ───────────────────────────────────
  // Antes se mandaban las mismas doce directivas para un mensaje de tres
  // líneas y para uno de diez. Un modelo que recibe doce órdenes las
  // cumple LISTÁNDOLAS: una cláusula por directiva. Ese es el origen de
  // la voz de checklist — no había nada mal escrito en el prompt, había
  // demasiado prompt para el tamaño del mensaje.
  //
  // Se cae lo que compite por espacio (perfil, argumentos de más, avance),
  // se queda lo que dicta CÓMO se dice (voz, tono, apertura, cierre): eso
  // no ocupa renglones del mensaje, los da forma.
  const nivel = nivelExtensionIA(extensionInstr, esLargo);
  const esLargoEf = nivel === 'largo';
  const esCorto   = nivel === 'corto';

  const cuantosArgs = esCorto ? 0 : (esLargoEf ? 3 : 2);
  const argsCrudos = cuantosArgs
    ? obtenerArgumentosIA(null, perfilPago, solucionObj.v, true).slice(0, cuantosArgs)
    : [];
  // La voz se decide antes que el esqueleto porque lo gobierna: un
  // documento no puede seguir un orden de ideas que empieza por saludar.
  const esDocumento = etapaObj.voz === 'documento' || etapaObj.v === 'notificacion';
  const poolEsq = esDocumento ? ESQUELETOS_DOC_V2_IA
                : esLargoEf   ? ESQUELETOS_LARGOS_V2_IA
                : esCorto     ? ESQUELETOS_CORTOS_V2_IA
                :               ESQUELETOS_V2_IA;
  const esqueleto = poolEsq[Math.floor(Math.random()*poolEsq.length)];
  const angulo = obtenerSemillaVariabilidadIA(etapaObj.v);
  const perfilLinea = (!esCorto && perfilPago && PERFILES_V2_IA[perfilPago]) ? PERFILES_V2_IA[perfilPago] : '';
  // EL EJEMPLO MANDA SOBRE LA INSTRUCCIÓN. Esta era la causa principal de
  // que "largo" saliera igual de corto que "normal": el prompt pedía
  // 7 a 10 líneas y acto seguido enseñaba un ejemplo de 4. Entre lo que se
  // le dice y lo que se le enseña, un modelo copia lo que se le enseña —
  // por eso la advertencia "no copies su longitud" no bastaba.
  //
  // El nivel se deriva del texto de la instrucción y no de la bandera:
  // la bandera se podía olvidar, y se olvidó (el servidor no la mandaba,
  // así que en producción NUNCA se enseñó un ejemplo largo).
  // Sin cifras autorizadas, la notificación se enseña con los ejemplos que
  // NO llevan monto. Ver EJEMPLOS_NOTIF_SIN_MONTO_IA: es el origen del "$1".
  const esNotifSinCifra = (etapaObj.v === 'notificacion') && !incluirMonto;
  const poolEj = esNotifSinCifra
    ? EJEMPLOS_NOTIF_SIN_MONTO_IA
    : ((esLargoEf && EJEMPLOS_FEWSHOT_LARGOS_IA[etapaObj.v])
        ? EJEMPLOS_FEWSHOT_LARGOS_IA[etapaObj.v]
        : (EJEMPLOS_FEWSHOT_IA[etapaObj.v] || EJEMPLOS_FEWSHOT_IA.seguimiento));
  const ejemplo = elegirEjemploPorLongitudIA(poolEj, extensionInstr);
  // Las fórmulas que la situación declara permitidas se quitan de la lista
  // de prohibidas. Enseñar un ejemplo que usa "Atentamente" mientras se
  // prohíbe "Atentamente" deja al modelo eligiendo a cuál de las dos
  // instrucciones hacerle caso — y cualquiera de las dos que elija, una
  // regla del prompt queda incumplida.
  const permitidas = (etapaObj.formulasPermitidas || []).map(x=>x.toLowerCase());
  const formulasProhibidas = permitidas.length
    ? (String(FORMULAS_PROHIBIDAS_V2_IA).match(/"[^"]+"/g) || [])
        .filter(f => !permitidas.includes(f.replace(/"/g,'').toLowerCase()))
        .join(', ')
    : FORMULAS_PROHIBIDAS_V2_IA;

  const estiloApertura = estiloAleatorioIA(APERTURAS_ESTILO_IA);
  const estiloCierre = estiloAleatorioIA(esDocumento ? CIERRES_ESTILO_DOC_IA : CIERRES_ESTILO_IA);
  // ENTRA COMO ARGUMENTO (ver la desestructuración de arriba), no se
  // calcula aquí: bloqueVariedadIA() lee la memoria de variedad del
  // teléfono para no repetirle al cliente las mismas fórmulas, y del
  // lado del servidor esa memoria no existe — tiene que viajar en la
  // petición. Mismo criterio que el perfil de pago.

  // La voz se decide por la situación y no por quien llama: un parámetro
  // más es un parámetro más que se puede olvidar mandar, y ya pasó una vez.
  const bloqueVoz = esDocumento ? VOZ_DOCUMENTO_IA : (esCorto ? VOZ_GESTOR_CORTA_IA : VOZ_GESTOR_IA);

  const brief = [
    perfilLinea ? `- QUIÉN ES: ${perfilLinea}` : '',
    `- ÁNGULO: ${angulo}`,
    // Se imprimen TODOS los que se hayan tomado. Antes la plantilla escribía
    // solo a) y b) aunque se calcularan tres: con extensión larga eso
    // dejaba fuera justo el material extra que se acababa de pedir.
    argsCrudos.length
      ? `- ARGUMENTO A FAVOR (usa el que mejor fluya; máximo ${argsCrudos.length===1?'el que sigue':'los '+(argsCrudos.length===2?'dos':'tres')}):\n`
        + argsCrudos.map((a,i)=>`  ${'abc'[i]}) ${a}`).join('\n')
      : '',
    solucionObj.instr ? `- ALTERNATIVA A OFRECER: ${solucionObj.instr}` : '',
    incluirMonto
      ? '- MONTO: preséntalo — igual que las semanas de atraso si vienen en los datos — como lo que muestra tu registro (ej. "su cuenta registra un atraso de $X"), nunca como cifra absoluta e indiscutible.'
      : '- MONTO: PROHIBIDO mencionar o calcular cualquier monto de atraso, saldo o total adeudado — no lo recibiste y no debes deducirlo de otros datos. PROHIBIDO también cualquier otra cifra monetaria, incluida la cuota semanal: mensaje SIN cifras — ancla lo concreto en su día de pago.',
    `- TONO: ${tonoObj.instr}`,
    // La firma y los teléfonos son obligatorios y ocupan renglón. Si el modelo
    // los cuenta dentro del presupuesto, un mensaje de "2 a 3 líneas" se queda
    // en una sola de contenido: pura presentación y despedida.
    `- LONGITUD: ${extensionInstr} La firma y la línea de teléfonos NO cuentan dentro de ese número: son aparte.`,
    // AVANCE REAL: solo a partir de longitud normal. En tres líneas es una
    // idea más compitiendo por el único renglón que queda libre.
    (!esCorto && bloqueAvance) ? `- AVANCE DEL CLIENTE: ${bloqueAvance.replace(/^\[AVANCE REAL\]\s*/, '')}` : '',
    // EN UN DOCUMENTO NO VA. Decía literalmente "la presentación como
    // gestor sigue siendo obligatoria" y el ESQUELETO empezaba por
    // "saludo y presentación": dos órdenes contra la única del FORMATO que
    // decía lo contrario. El modelo obedeció a las dos que eran mayoría y
    // escribió "Estimado cliente, le saluda Angel Ubaldo…" debajo del
    // título formal. La contradicción no se resuelve insistiendo en el
    // FORMATO: se resuelve quitando las órdenes que sobran.
    esDocumento
      ? '- APERTURA: el encabezado del documento ES la apertura. No hay saludo, no hay presentación y no hay "Estimado cliente": el cuerpo arranca directo en la constatación.'
      : `- APERTURA: ${estiloApertura} (La presentación como gestor de Controla Mx sigue siendo obligatoria — esto define CÓMO tejerla, no si va.)`,
    `- ESTRUCTURA: sigue este orden de ideas: ${esqueleto}. (El contenido de cada parte lo mandan la ETAPA y los LÍMITES.)`,
    // El cierre del OBJETIVO ("pide qué cantidad y a qué hora") es de
    // mensaje, no de documento: contradice al ESTILO formal y, con el
    // monto prohibido, pide una cifra que no se puede escribir. En un
    // documento manda lo que dice su propia ETAPA: que el cliente llame.
    '- CIERRE: ' + (esDocumento
        ? 'el documento cierra ofreciendo el contacto para resolverlo. NO pidas cantidad ni hora: el objetivo es que el cliente se comunique, no que conteste una cifra por escrito.'
        : String(cierreInstr || 'la última línea antes de la firma es una petición o pregunta concreta y fácil de responder.').replace(' Un mensaje que no pide respuesta no cobra.', ''))
      + ' ESTILO: ' + estiloCierre
  ].filter(Boolean).join('\n');

  // El armazón obligatorio —presentación, banco, número de veinte dígitos,
  // firma y teléfonos— son unas treinta palabras fijas. En un mensaje de
  // dos o tres líneas eso ES el mensaje entero, y no queda sitio para
  // redactar nada. No se quita ningún dato (identificarse es lo que
  // distingue esto de una estafa): se permite condensarlo en una frase.
  const lineaPresentacion = esDocumento
    ? `- El encabezado del documento que manda la ETAPA (título, "C. Nombre", "Presente.") ES la apertura. NO saludes ni te presentes antes ni después de él: un documento no dice "le saluda". Tu nombre va UNA sola vez, en la firma del final.\n- El número de cliente entre paréntesis, una sola vez, en la primera frase del cuerpo.`
    : esCorto
    ? `- Abre saludando al cliente por su nombre y preséntate${nombreGestor ? ` como "${nombreGestor}"` : ' como su gestor'} de Controla Mx. CONDENSA presentación, banco y número de cliente en UNA sola frase — no en tres. Nada del crédito antes de esa frase.`
    : `- Abre saludando al cliente por su nombre y preséntate${nombreGestor ? ` como "${nombreGestor}"` : ' como su gestor'} de Controla Mx, encargado de su cuenta con Banco Azteca — siempre antes que cualquier dato del crédito.\n- Menciona de forma natural que es sobre su crédito con Banco Azteca, con el número de cliente entre paréntesis una sola vez, cerca del inicio.`;

  const _prompt = `[ROL] Eres el gestor de cobranza de "Controla Mx" asignado a esta cuenta de Banco Azteca. Redacta UN SOLO mensaje de WhatsApp en español, listo para enviar, a partir de los datos del siguiente mensaje. No eres una IA ni te presentas como tal: eres el gestor.

${LIMITES_V2_IA}

${bloqueVoz}

${bloqueHoyIA()}

${bloqueConsecuencias}

[ETAPA] ${etapaObj.instr}
${horaLimiteLinea ? horaLimiteLinea + '\n- La hora límite es para su RESPUESTA (pide que conteste antes de esa hora); no condiciones el pago ni inventes consecuencias ligadas a esa hora.' : ''}${bloqueContexto ? '\n\n'+bloqueContexto : ''}${bloqueAcuerdo ? '\n\n'+bloqueAcuerdo : ''}

[BRIEF DE ESTE MENSAJE] Todo lo siguiente ya está decidido — tu único trabajo es redactarlo bien:
${brief}

[FORMATO]
${lineaPresentacion}
- La última línea del mensaje es EXACTAMENTE esta cadena, copiada carácter por carácter y sin invertir el orden de sus dos mitades: "Controla Mx | Gestor asignado"${firmaTelLinea ? '\n- Y justo debajo, en línea aparte, exactamente: "'+firmaTelLinea+'"' : ''}
- Los montos de [DATOS_CLIENTE] se copian carácter por carácter: no los recalcules, no los redondees, no les cambies el formato.
- Alterna sinónimos de "pago"/"atraso": abono, regularizar, ponerse al corriente, rezago, pendiente. Prohibidas: ${formulasProhibidas}.

[EJEMPLO — ASÍ SÍ] Un mensaje TERMINADO de otro cliente distinto, resuelto en esta misma situación. Fíjate en la voz, en el ritmo de las frases y en el tipo de cierre. NO copies su arranque, su orden ni su longitud: el tuyo debe sonar a otra persona escribiendo el mismo día. Lo único que va entre corchetes son huecos de datos; el resto es prosa terminada, y así debe salir la tuya. El nombre y las cifras del ejemplo NO son de tu cliente: los tuyos son los de [DATOS_CLIENTE].
${ejemplo}${bloqueNoRepetir ? '\n\n'+bloqueNoRepetir : ''}${bloqueVariedad ? '\n\n'+bloqueVariedad : ''}

[CHECKLIST FINAL] Verifica en silencio y corrige lo que falle:
1. Usted en todo el mensaje, sin un solo tuteo.
2. Ninguna cifra que no esté en [DATOS_CLIENTE].
3. Ninguna frase tuya podría aparecer igual en un mensaje de un banco o una tienda en línea. Si alguna podría, reescríbela con la VOZ.

[SALIDA] Genera ÚNICAMENTE el texto final del mensaje que leerá el cliente. Sin introducciones, sin notas, sin markdown y sin comillas envolviendo el texto. Empieza directo con el saludo.`;

  auditarInterpolacionIA('construirSystemPromptV2IA', _prompt, {
    bloqueConsecuencias, bloqueAvance: esCorto ? '' : bloqueAvance,
    bloqueNoRepetir, bloqueVariedad, bloqueContexto, bloqueAcuerdo,
  });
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
