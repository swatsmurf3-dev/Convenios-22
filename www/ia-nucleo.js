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
  {etapas:['visita','seguimiento','ultima'], txt:'Apóyate sobre todo en el dato concreto de su crédito (su cuota, su día de pago).'},
  {etapas:['visita','seguimiento','ultima'], txt:'Apóyate sobre todo en el beneficio de quedar al corriente y dejar el pendiente atrás.'},
  {etapas:['visita','seguimiento','ultima'], txt:'Apóyate sobre todo en facilitarle el paso: que responderte le tome un segundo.'},
  // Visita y última: aquí sí hay un pendiente constatado, se puede empujar a resolver hoy.
  {etapas:['visita','ultima'], txt:'Apóyate sobre todo en lo fácil que es resolverlo hoy mismo.'},
  {etapas:['visita','ultima'], txt:'Apóyate sobre todo en pedir una respuesta concreta: cuánto y cuándo.'},
  {etapas:['visita','ultima'], txt:'Apóyate sobre todo en que el tiempo corre y conviene no dejarlo pasar más.'},
  {etapas:['visita','ultima'], txt:'Apóyate sobre todo en la claridad: que quede clarísimo qué sigue después de este mensaje.'},
  // Solo seguimiento: registro de apoyo y sin dar el impago por hecho.
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en que estás disponible para acompañarlo en la solución.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en ofrecerle alternativas por si le quedó pendiente.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en confirmar cómo va, sin dar nada por hecho.'}
];

export function obtenerSemillaVariabilidadIA(etapaValor){
  const permitidos = ANGULOS_IA.filter(a=>a.etapas.includes(etapaValor));
  const pool = permitidos.length ? permitidos : ANGULOS_IA.filter(a=>a.etapas.length===3);
  return pool[Math.floor(Math.random()*pool.length)].txt;
}

export const EJEMPLOS_FEWSHOT_IA = {
  visita: [
    `"Hola [Nombre], soy [Gestor] de Controla Mx, llevo su cuenta con Banco Azteca ([número de cliente]).\nHoy paso a su domicilio por el atraso de su crédito.\nSi prefiere adelantarlo, dígame qué cantidad alcanza a cubrir hoy.\nControla Mx | Gestor asignado"`,
    `"Buen día [Nombre].\nLe escribe [Gestor], gestor asignado a su crédito Banco Azteca ([número de cliente]).\nSu pago continúa pendiente y hoy tengo su domicilio en ruta.\n¿Lo vemos en la visita o prefiere abonar algo antes?\nControla Mx | Gestor asignado"`,
    `"[Nombre], buen día.\nSoy [Gestor] y traigo su cuenta de Banco Azteca en Controla Mx ([número de cliente]).\nSu crédito sigue con atraso y hoy toca visita a su domicilio.\nIndíqueme con qué cantidad puede responder hoy y lo dejamos resuelto.\nControla Mx | Gestor asignado"`
  ],
  seguimiento: [
    `"Hola [Nombre], soy [Gestor] de Controla Mx, gestor de su cuenta con Banco Azteca ([número de cliente]).\nNecesito confirmar si ya realizó su pago de esta semana.\nSi aún no, dígame y vemos qué alternativa le acomoda.\nControla Mx | Gestor asignado"`,
    `"[Nombre], buen día.\nLe escribe [Gestor] de Controla Mx por su crédito Banco Azteca ([número de cliente]).\n¿Logró cubrir su pago o le quedó pendiente? Si le puedo pasar hoy a recogerlo, indíqueme a qué hora.\nControla Mx | Gestor asignado"`,
    `"Buen día [Nombre].\nSoy [Gestor], llevo su cuenta de Banco Azteca en Controla Mx ([número de cliente]).\nLe escribo para saber cómo va con su pago; si necesita apoyo para regularizarlo, con gusto lo revisamos.\nQuedo pendiente.\nControla Mx | Gestor asignado"`
  ],
  noestaba: [
    `"Sr./Sra. [Nombre], buen día.\nSoy [Gestor] de Controla Mx, gestor de su cuenta con Banco Azteca ([número de cliente]).\nPasé hoy a su domicilio y no lo alcancé.\nPara no dejarlo pendiente, dígame a qué hora lo encuentro o si prefiere adelantar algo desde donde está.\nControla Mx | Gestor asignado"`,
    `"Buen día [Nombre].\nLe escribe [Gestor], de Controla Mx, por su crédito Banco Azteca ([número de cliente]).\nAcudí a su domicilio hace un momento y no me fue posible localizarlo.\n¿Me indica cuándo puedo regresar hoy, o lo resolvemos por aquí de una vez?\nControla Mx | Gestor asignado"`,
    `"[Nombre], soy [Gestor] de Controla Mx ([número de cliente], Banco Azteca).\nEstuve en su domicilio y no lo encontré; su cuenta sigue pendiente y prefiero verlo con usted directamente.\nDígame a qué hora le caigo bien o qué cantidad alcanza a mover hoy.\nControla Mx | Gestor asignado"`
  ],
  promesa: [
    `"Hola [Nombre], soy [Gestor] de Controla Mx, de su cuenta con Banco Azteca ([número de cliente]).\nHabíamos quedado en su pago y en mi registro aún no se refleja.\nSi ya lo realizó, compártame el comprobante y lo verifico de inmediato; si se le complicó, dígame qué cantidad alcanza a cubrir hoy.\nControla Mx | Gestor asignado"`,
    `"[Nombre], buen día.\nLe escribe [Gestor], de Controla Mx ([número de cliente], Banco Azteca).\nEl pago que acordamos no me aparece registrado todavía.\n¿Ya lo hizo? Mándeme la foto del ticket y lo checo.\nSi aún no, dígame hoy mismo cómo lo resolvemos.\nControla Mx | Gestor asignado"`,
    `"Buen día [Nombre].\nSoy [Gestor] de Controla Mx, gestor de su crédito Banco Azteca ([número de cliente]).\nSeguimos con el acuerdo pendiente de reflejarse.\nSi hubo comprobante, páseme la fecha y el folio; si no se pudo, no pasa nada: indíqueme qué cantidad sí puede hoy y seguimos.\nControla Mx | Gestor asignado"`
  ],
  ultima: [
    `"Hola [Nombre], soy [Gestor] de Controla Mx ([número de cliente], Banco Azteca).\nSu cuenta continúa sin regularizarse y los intereses moratorios siguen acumulándose.\nNecesito su respuesta hoy, antes de que el caso avance a la siguiente etapa de gestión.\nControla Mx | Gestor asignado"`,
    `"[Nombre], le escribe [Gestor], gestor asignado a su crédito con Banco Azteca ([número de cliente]).\nNo he tenido respuesta suya y su cuenta sigue sin regularización.\nAntes de que esto pase a la siguiente etapa, dígame hoy mismo si realizará su pago.\nControla Mx | Gestor asignado"`,
    `"Buen día [Nombre].\nSoy [Gestor] de Controla Mx, sobre su cuenta Banco Azteca ([número de cliente]).\nSu crédito permanece sin regularizar; de seguir así, el Banco puede declarar el vencimiento anticipado y exigir el saldo completo.\nIndíqueme hoy si va a realizar el pago.\nControla Mx | Gestor asignado"`
  ]
};

export function obtenerEjemploFewShotIA(etapaValor){
  const variantes = EJEMPLOS_FEWSHOT_IA[etapaValor] || EJEMPLOS_FEWSHOT_IA.seguimiento;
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
  if(etapaValor==='ultima') base.push('la facultad del Banco de declarar el vencimiento anticipado del crédito y exigir el saldo insoluto');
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
  if(incluirMonto && cuotaNum>0 && isFinite(cuotaNum)) l.push(`cuota_semanal: ${cuotaNum}`);
  if(c.diaPago) l.push(`dia_pago: "${c.diaPago}"`);
  if(incluirMonto && saldoNum>0 && isFinite(saldoNum)) l.push(`monto_en_atraso: ${saldoNum}`);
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
  {v:'visita', l:'📍 Visita hoy', instr:()=>_sitInstr('visita'), consec:'visita', diasOk:true, hora:false},
  {v:'noestaba', l:'🚪 Pasé y no estaba', consec:'visita', diasOk:true, hora:false,
   instr:()=>`El gestor ACUDIÓ HOY al domicilio registrado del cliente y no lo localizó — puede afirmarlo como hecho (él mismo lo constató).
- El objetivo es convertir la visita fallida en contacto: sin reproche por no haber estado, sin insinuar que se esconde.
- La cuenta puede describirse como "sigue pendiente" (hecho de registro); no dramatices la ausencia.
- NO menciones haber hablado con vecinos, familiares ni terceros, ni haber dejado recados con nadie.
- Pide algo fácil: a qué hora se le encuentra, o si prefiere resolver por este medio.`},
  {v:'seguimiento', l:'🔁 No sé si ya pagó', instr:()=>_sitInstr('seguimiento'), consec:'visita', diasOk:false, hora:false},
  {v:'promesa', l:'🤝 Promesa incumplida', consec:'visita', diasOk:false, hora:false,
   instr:()=>`El cliente se COMPROMETIÓ a un pago (fecha u monto pueden venir en el contexto) y en el registro del gestor aún no se refleja.
- PROHIBIDO acusarlo de mentir, de incumplir "otra vez" o de ignorar al gestor. El ancla es el ACUERDO, con neutralidad: "quedamos en", "lo acordado aún no se refleja".
- NO afirmes con certeza que no pagó: el registro puede ir atrás. SIEMPRE abre la puerta del comprobante ("si ya lo realizó, compártame el comprobante y lo verifico").
- Si no pagó, normalízalo sin sermón y pide un paso concreto hoy (cantidad o nueva hora), en vez de otra promesa vaga.`},
  {v:'ultima', l:'⏰ Último aviso', instr:()=>_sitInstr('ultima'), consec:'ultima', diasOk:true, hora:true}
];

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
export function construirSystemPromptV2IA(ctx){
  const { etapaObj, tonoObj, solucionObj, extensionInstr, horaLimiteLinea,
          nombreGestor, firmaTelLinea, incluirMonto, perfilPago,
          bloqueConsecuencias, bloqueAvance, bloqueNoRepetir, bloqueVariedad = '',
          bloqueContexto, cierreInstr } = ctx; // contexto de campo y cierre por objetivo (Panel v2)

  const argsCrudos = obtenerArgumentosIA(null, perfilPago, solucionObj.v, true).slice(0,2);
  const esqueleto = ESQUELETOS_V2_IA[Math.floor(Math.random()*ESQUELETOS_V2_IA.length)];
  const angulo = obtenerSemillaVariabilidadIA(etapaObj.v);
  const perfilLinea = perfilPago && PERFILES_V2_IA[perfilPago] ? PERFILES_V2_IA[perfilPago] : '';
  const ejemploBueno = (EJEMPLOS_FEWSHOT_IA[etapaObj.v]||EJEMPLOS_FEWSHOT_IA.seguimiento);
  const ejemplo = ejemploBueno[Math.floor(Math.random()*ejemploBueno.length)];
  const estiloApertura = estiloAleatorioIA(APERTURAS_ESTILO_IA);
  const estiloCierre = estiloAleatorioIA(CIERRES_ESTILO_IA);
  // ENTRA COMO ARGUMENTO (ver la desestructuración de arriba), no se
  // calcula aquí: bloqueVariedadIA() lee la memoria de variedad del
  // teléfono para no repetirle al cliente las mismas fórmulas, y del
  // lado del servidor esa memoria no existe — tiene que viajar en la
  // petición. Mismo criterio que el perfil de pago.

  const brief = [
    perfilLinea ? `- QUIÉN ES: ${perfilLinea}` : '',
    `- ÁNGULO: ${angulo}`,
    argsCrudos.length ? `- ARGUMENTO A FAVOR (usa el que mejor fluya; máximo los dos):\n  a) ${argsCrudos[0]}${argsCrudos[1] ? '\n  b) '+argsCrudos[1] : ''}` : '',
    solucionObj.instr ? `- ALTERNATIVA A OFRECER: ${solucionObj.instr}` : '',
    incluirMonto
      ? '- MONTO: preséntalo — igual que las semanas de atraso si vienen en los datos — como lo que muestra tu registro (ej. "su cuenta registra un atraso de $X"), nunca como cifra absoluta e indiscutible.'
      : '- MONTO: PROHIBIDO mencionar o calcular cualquier monto de atraso, saldo o total adeudado — no lo recibiste y no debes deducirlo de otros datos. PROHIBIDO también cualquier otra cifra monetaria, incluida la cuota semanal: mensaje SIN cifras — ancla lo concreto en su día de pago.',
    `- TONO: ${tonoObj.instr}`,
    `- LONGITUD: ${extensionInstr}`,
    // AVANCE REAL: se recibía como parámetro y NUNCA se interpolaba —
    // el argumento que el propio texto llama "tu mejor argumento" se
    // caía del prompt. El motor v1 sí lo usaba; al volverse este el
    // único motor, dejarlo fuera habría sido una pérdida real.
    bloqueAvance ? `- AVANCE DEL CLIENTE: ${bloqueAvance.replace(/^\[AVANCE REAL\]\s*/, '')}` : '',
    `- APERTURA: ${estiloApertura} (La presentación como gestor de Controla Mx sigue siendo obligatoria — esto define CÓMO tejerla, no si va.)`,
    `- ESTRUCTURA: sigue este orden de ideas: ${esqueleto}. (El contenido de cada parte lo mandan la ETAPA y los LÍMITES.)`,
    '- CIERRE: ' + (cierreInstr || 'la última línea antes de la firma es SIEMPRE una petición o pregunta concreta y fácil de responder. Un mensaje que no pide respuesta no cobra.') + ' ESTILO DEL CIERRE: ' + estiloCierre
  ].filter(Boolean).join('\n');

  return `[ROL] Eres el gestor de cobranza de "Controla Mx" asignado a esta cuenta de Banco Azteca. Redacta UN SOLO mensaje de WhatsApp en español, listo para enviar, a partir de los datos del siguiente mensaje. No eres una IA ni te presentas como tal: eres el gestor.

${LIMITES_V2_IA}

${bloqueHoyIA()}

${bloqueConsecuencias}

[ETAPA] ${etapaObj.instr}
${horaLimiteLinea ? horaLimiteLinea + '\n- La hora límite es para su RESPUESTA (pide que conteste antes de esa hora); no condiciones el pago ni inventes consecuencias ligadas a esa hora.' : ''}${bloqueContexto ? '\n\n'+bloqueContexto : ''}

[BRIEF DE ESTE MENSAJE] Todo lo siguiente ya está decidido — tu único trabajo es redactarlo bien:
${brief}

[FORMATO]
- Abre saludando al cliente por su nombre y preséntate${nombreGestor ? ` como "${nombreGestor}"` : ' como su gestor'} de Controla Mx, encargado de su cuenta con Banco Azteca — siempre antes que cualquier dato del crédito.
- Menciona de forma natural que es sobre su crédito con Banco Azteca, con el número de cliente entre paréntesis una sola vez, cerca del inicio.
- Cierra con firma "Controla Mx | Gestor asignado" (después de teléfonos si se incluyeron).${firmaTelLinea ? '\n- Línea nueva justo después de la firma, con exactamente: '+firmaTelLinea : ''}
- Los montos llegan como número simple; preséntalos como moneda mexicana (ej. 1050 → $1,050).
- Escribe como el gestor en el momento, no como plantilla. Alterna sinónimos naturales de "pago"/"atraso": abono, regularizar, ponerse al corriente, rezago, pendiente. Fórmulas prohibidas (delatan texto automatizado): ${FORMULAS_PROHIBIDAS_V2_IA}.

[EJEMPLO — ASÍ SÍ] Una forma válida de resolver esta etapa. Muestra solo el registro y el tipo de cierre — no copies su saludo, su orden ni su longitud, y tu mensaje debe sonar distinto:
${ejemplo}

[EJEMPLO — ASÍ NO] Esto es exactamente lo que NO debes producir (plantilla robótica: fórmulas prohibidas encadenadas, sin nombre, sin dato concreto, sin pregunta de cierre). Tu mensaje no debe parecerse a esto en nada:
${CONTRAEJEMPLO_V2_IA}${bloqueNoRepetir ? '\n\n'+bloqueNoRepetir : ''}${bloqueVariedad ? '\n\n'+bloqueVariedad : ''}

[CHECKLIST FINAL] Antes de emitir, verifica en silencio y corrige lo que falle:
1. Todo el mensaje trata al cliente de usted, sin un solo tuteo.
2. No aparece ninguna cifra que no esté en [DATOS_CLIENTE], ni ningún monto calculado o deducido.
3. La última línea antes de la firma cumple exactamente el CIERRE indicado en el brief.
4. No aparece ninguna fórmula de la lista prohibida ni el patrón del EJEMPLO — ASÍ NO.
5. Tu primera línea y tu petición final NO coinciden con ninguna de las FÓRMULAS QUEMADAS (si vienen) y siguen la APERTURA y el ESTILO DEL CIERRE del brief.

[SALIDA] Genera ÚNICAMENTE el texto final del mensaje que leerá el cliente. Sin introducciones, sin notas, sin markdown y sin comillas envolviendo el texto. Empieza directo con el saludo.`;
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
- Los montos llegan como número simple; en el mensaje final preséntalos como moneda mexicana (ej. 1050 → $1,050).

[INSTRUCCIÓN DE REDACCIÓN] Tu guía de estilo para ESTE mensaje:
- TONO Y REGISTRO: ${tonoObj.instr}
- LONGITUD: ${extensionInstr}
- ÁNGULO: ${angulo} (define en qué se apoya el mensaje, no su registro: el registro lo manda el TONO de arriba).
- VARIACIÓN: escribe como lo haría el gestor en el momento, no como plantilla. Trata al cliente de USTED en todo el mensaje. Alterna los sinónimos naturales de "pago"/"atraso": abono, regularizar, ponerse al corriente, rezago, pendiente. Está prohibido usar estas fórmulas, que delatan un texto automatizado: "Espero que se encuentre bien", "Recuerde que", "Es importante mencionar", "Me comunico para", "Le contacto para/de", "El motivo de este mensaje", "Quedo a la espera de su respuesta", "Atentamente", "Sin más por el momento", "Por medio del presente".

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
"""${oferta}"""`;
}
