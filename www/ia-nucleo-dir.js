// ═══════════════════════════════════════════════════════════════
// ia-nucleo-dir.js — el motor de MENSAJES DIRECTOS, sin navegador
// ═══════════════════════════════════════════════════════════════
//
// QUÉ ES ESTO
// Todo lo que construye el prompt de Mensajes Directos: las escenas,
// los resultados, los motivos, los ángulos, las alternativas, las
// objeciones, los beneficios, los cierres, los ejemplos few-shot y el
// system prompt. Salió tal cual de ia-directos.js — no se reescribió
// una palabra, solo cambió de archivo.
//
// POR QUÉ SE SEPARÓ
// Para que la función de Netlify pueda IMPORTARLO. ia-directos.js son
// 1,779 líneas que leen del DOM, escriben en window y mantienen el
// estado de los chips; nada de eso corre en el servidor. Este archivo
// no toca navegador, así que corre igual en los dos lados.
//
// Es el tercer archivo de esta familia, después de ia-nucleo.js
// (cobranza) y ia-nucleo-neg.js (negociación), y por la misma razón:
// dos copias de los guardarraíles legales se desincronizan, y aquí
// desincronizarse es riesgo de cumplimiento, no deuda técnica.
//
// LA REGLA DE ESTE ARCHIVO
// Si algo necesita el navegador, entra como argumento ya resuelto.
// ═══════════════════════════════════════════════════════════════

// Lo que este motor toma del núcleo de cobranza. Antes llegaba por los
// imports de ia-directos.js; ahora que el archivo se importa también
// desde el servidor tiene que pedirlo él mismo.
import {
  ANGULOS_IA, CIERRES_ESTILO_IA, SOLUCIONES_IA,
  bloqueHoyIA, estiloAleatorioIA,
} from './ia-nucleo.js';

// ═══ MENSAJES DIRECTOS v2 — opciones nuevas (Relación y Presión); datos compartidos con v1 ═══
// La escena: qué acaba de pasar EN LA CALLE. Reemplaza a los motivos de v1. Cada instr
// respeta los límites: sin terceros, sin acusar de esconderse/ignorar, puerta digna siempre.
export const ESCENAS_DIR2 = [
  {v:'puerta', l:'🚪 Estoy en su puerta y no abren',
   instr:'El gestor está EN ESTE MOMENTO en el domicilio de la persona y nadie atiende. Puede afirmarlo como hecho, sin dramatizar ni insinuar que se esconden. El mensaje aprovecha la inmediatez: sigue ahí o en la zona un rato más, y resolver ahora mismo es lo más fácil para ambos.'},
  {v:'evito', l:'🏃 No fue posible que me atendiera',
   instr:'El gestor acudió y la persona no pudo o no quiso atenderle. PROHIBIDO el reproche o insinuar que lo evitó: normaliza con dignidad ("sé que a veces no es buen momento") y ofrece una vía cómoda de resolver por este medio o agendar, dejándole una salida digna.'},
  {v:'nocontesta', l:'📵 No contesta llamadas',
   instr:'El gestor ha intentado localizarle por teléfono sin éxito. PROHIBIDO acusarle de ignorar llamadas o mensajes: plantéalo neutro ("no he logrado localizarle") y facilita responder por escrito, que es más cómodo para muchos.'},
  {v:'primero', l:'🆕 Primer contacto',
   instr:'Es la PRIMERA vez que el gestor escribe a esta persona: no lo conoce y no esperaba el mensaje. Di quién eres y por qué le escribes de forma clara pero BREVE — una sola vez, sin credenciales de más. La confianza en un primer contacto no la da presentarse bien, la da que el mensaje se sienta escrito por una persona que quiere resolverle: dedica el espacio a eso, no a la presentación.'},
  {v:'acuerdo', l:'📆 Seguimiento a un acuerdo',
   instr:'Hubo un acuerdo previo con esta persona (fecha, pago o llamada; el detalle puede venir abajo) y el gestor da seguimiento. Referencia el acuerdo con neutralidad ("quedamos en", "lo acordado"), sin acusar de incumplir; si el acuerdo era un pago y no se reflejó, SIEMPRE abre la puerta del comprobante antes de pedir nada.'},
  {v:'otra', l:'✍️ Otro (usar detalle)',
   instr:'El motivo del contacto viene descrito en el detalle proporcionado por el usuario. Constrúyelo alrededor de eso, con los mismos límites de siempre.'}
];
// El resultado que se busca con ESTE mensaje: define el cierre y qué se pide (y qué NO).
export const RESULTADOS_DIR2 = [
  {v:'pago', l:'💰 Pago/abono hoy',
   cierre:'Cierra pidiendo un compromiso concreto para HOY: qué cantidad puede abonar y a qué hora lo encuentras en su domicilio. Ofrece el abono parcial como puerta de entrada — cualquier cantidad sirve para empezar.'},
  {v:'conteste', l:'📞 Que me conteste',
   cierre:'Cierra pidiendo ÚNICAMENTE una respuesta fácil (un sí, una hora). En este mensaje NO exijas cantidades ni pago inmediato: el objetivo es que responda — pedir dinero aquí lo espanta. Puedes mencionar de pasada que hay opciones cómodas para resolver, sin desarrollarlas.'},
  {v:'agendar', l:'📍 Agendar visita/hora',
   cierre:'Cierra proponiendo concretar una hora o momento específico para verse o llamarse (ofrece tú dos opciones de horario para que solo elija). No pidas dinero en este mensaje: el objetivo es amarrar el encuentro.'}
];
// v323: aval fuera, referencia dentro. Ver la nota larga en
// RELACIONES_V2 (ia-nucleo.js) — no es el mismo chip con otro rótulo,
// es el caso contrario: al aval se le puede cobrar, a la referencia no.
//
// Se deja como copia y no como re-exportación por lo mismo que el resto
// de este archivo: `matriz-prompts.mjs` lo importa de aquí. Los VALORES
// tienen que ser idénticos a los del núcleo o el chip pinta uno y el
// motor recibe otro.
export const RELACIONES_DIR2 = [
  {v:'deudor',     l:'👤 Deudor'},
  {v:'referencia', l:'📇 Referencia'}
];

export const MOTIVOS_DIR = [
  {v:'estoy_domicilio', l:'🏠 Estoy en su domicilio',       instr:'Contexto: acabas de pasar a su domicilio y no lo encontraste. Úsalo como apertura cálida (le avisas que estuviste ahí), pero el fin del mensaje es que quiera resolver su cuenta contigo: encamínalo a ponerse al corriente y ofrécele la salida más fácil para hacerlo hoy o coordinar cómo.'},
  {v:'ya_no_vive',       l:'🚪 Ya no vive en el domicilio',  instr:'Contexto: en el domicilio te dijeron que ya no vive ahí (no lo afirmes como hecho). Pídele con calidez que confirme su domicilio actual, y aprovecha el contacto para encaminarlo a resolver su cuenta: hazle ver que quieres ayudarle a ponerse al corriente y ofrécele cómo.'},
  {v:'no_localizado',    l:'🔍 No pude ubicar el domicilio', instr:'Contexto: no pudiste localizar su domicilio. Pídele que confirme su dirección o mande ubicación, y usa el contacto para encaminarlo a resolver su cuenta con la salida más cómoda para él.'},
  {v:'atendio_otro',     l:'🤝 Me atendió otra persona',     instr:'Contexto: en el domicilio atendió alguien más, no él. LÍMITE ESTRICTO: no reveles a terceros que tiene una deuda ni menciones cobranza en lo que pueda leer un tercero. El mensaje va dirigido a ÉL directamente: pídele que se comunique contigo y, ya hablándole a él, encamínalo con calidez a resolver su cuenta y ofrécele la salida más fácil.'},
  {v:'nadie_atendio',    l:'⏰ Nadie atendió',                instr:'Contexto: tocaste en su domicilio y nadie atendió. Úsalo como apertura (le avisas que pasaste), y encamina el mensaje a que quiera resolver su cuenta contigo: ofrécele ponerse al corriente hoy con la opción más cómoda, o coordinar cómo hacerlo.'},
  {v:'confirmar_dom',    l:'✅ Confirmar domicilio actual',   instr:'Contexto: necesitas que confirme o actualice su domicilio. Pídeselo con amabilidad y aprovecha el contacto para encaminarlo a resolver su cuenta, ofreciéndole la salida más fácil para ponerse al corriente.'},
  {v:'seguimiento_dir',  l:'🔁 Seguimiento — sin respuesta',  instr:'Contexto: pasó tiempo desde el último contacto sin respuesta. No lo acuses de no pagar; retómalo en tono de seguimiento y encamínalo con calidez a resolver su cuenta, mostrando disposición a ayudarle y ofreciéndole cómo ponerse al corriente hoy.'},
  {v:'recordatorio',     l:'📅 Recordatorio de pago pendiente', instr:'Contexto: su cuenta sigue con atraso y le recuerdas para resolver. Encamínalo directo a ponerse al corriente hoy con la salida más cómoda para él. (Si hay [DATOS ADICIONALES] con monto/semanas, ya se te indica arriba cómo usarlos.)'},
  {v:'otro',             l:'✏️ Otro (usar detalle)',          instr:'Contexto: usa el detalle proporcionado por el usuario para el propósito del mensaje. Aun así, como es un cliente con cuenta pendiente, encamínalo con calidez a resolver su cuenta y ofrécele la salida más fácil, salvo que el detalle indique explícitamente otra cosa.'}
];

// Ángulos de negociación — rotan en cada generación para que el mensaje no suene siempre igual.
// A diferencia de ANGULOS_IA (que referencia cuota/día de pago del cliente en DB), estos son
// genéricos porque Mensajes Directos no tiene esos datos. Todos apuntan a sonar como aliado
// que ayuda a encontrar la salida, nunca como quien viene a exigir o presionar.
// ── ÁNGULOS — en qué se apoya el mensaje ──
// Reescritos sobre evidencia publicada de cobranza, no sobre folclore de
// ventas. Fuentes principales: Dewies et al. (2022), ensayo de campo en
// Rotterdam con 3,330 deudores, y Holzmeister et al. (2022), 76,000
// clientes de una agencia de cobranza europea.
//
// Lo que esa evidencia respalda y aquí se usa:
//  · Bajo estrechez económica, quien debe rara vez puede pagar completo:
//    el objetivo útil del mensaje es que CONTACTE, no que pague hoy.
//  · Quien debe se ve a sí mismo como de un bando distinto al del
//    acreedor, y eso encarece mentalmente responder. Disolver ese "ellos
//    y nosotros" es de las adaptaciones con más efecto.
//  · Reducir el esfuerzo de responder (a quién, cuándo, con qué a la
//    mano) mueve más que agregar razones para pagar.
//
// Lo que la misma evidencia DESACONSEJA y por eso no vas a encontrar
// aquí: comparaciones con otros clientes ("la mayoría ya se puso al
// corriente"). En el ensayo de 76,000 personas, los nudges de norma
// social y de disuasión no solo no funcionaron: rindieron PEOR que la
// carta original de la agencia.
export const ANGULOS_DIR = [
  'Apóyate sobre todo en bajar el costo de contestar: que responder sea lo más fácil del día, no un trámite que hay que preparar.',
  'Apóyate sobre todo en borrar la distancia entre los dos lados del asunto: háblale como quien ya está de su lado del problema. DEMUÉSTRALO con la forma de tratarlo, jamás con la palabra "juntos" ni frases de equipo.',
  'Apóyate sobre todo en reconocer que puede haber una razón detrás del atraso, sin asumir cuál, antes de pedir la acción.',
  'Apóyate sobre todo en ofrecer un paso pequeño y concreto hoy (una respuesta, un abono parcial) en vez de pedir la solución completa de una vez.',
  'Apóyate sobre todo en dejarle claro que hay más de un camino para resolverlo, y que él elige cuál le acomoda.',
  'Apóyate sobre todo en devolverle el control sobre el abono de hoy: que sea él quien decida cuánto puede cubrir en este momento, no que tú le impongas una cifra — nunca sobre el plazo o plan, eso no se decide en el mensaje.',
  'Apóyate sobre todo en un primer "sí" fácil (confirmar que recibió el mensaje o que el horario le acomoda) antes de pedir el compromiso de pago.',
  'Apóyate sobre todo en reflejar con sus propias palabras lo que ya sabes de su situación, sin sumar nada nuevo, para que sienta que de verdad se le escucha.',
  'Apóyate sobre todo en que hablar contigo no le cuesta nada ni lo compromete a nada: quitarle el miedo a contestar es lo que abre la conversación.',
  'Apóyate sobre todo en presentar resolverlo hoy como un alivio y una comodidad para él, nunca como una urgencia impuesta por ti.',
  'Apóyate sobre todo en la cercanía humana genuina: trátalo como persona antes que como cuenta, sin que se sienta a un trámite.'
];
export function obtenerAnguloDir(){
  return ANGULOS_DIR[Math.floor(Math.random()*ANGULOS_DIR.length)];
}

// ── Variantes persuasivas por alternativa (exclusivas de Mensajes Directos) ──
// SOLUCIONES_IA es compartido con el generador ligado a cliente (protegido), así que aquí NO se
// toca: se usa solo su etiqueta/valor. Estas variantes reemplazan la instrucción única por 4
// redacciones que rotan al azar, para que dos mensajes con la misma alternativa no salgan calcados.
// Cada variante está escrita para CONVENCER (enfoca el beneficio para el deudor), respetando los
// mismos límites legales que la instrucción original: sin cifras de descuento, sin plazos ni
// exhibiciones concretas, sin prometer condiciones — solo abrir la opción de forma atractiva.
export const ALTERNATIVAS_DIR = {
  abono: [
    'Ofrécele abonar hoy lo que traiga a la mano, sin exigir el total: enfócalo en que cualquier cantidad ya baja su saldo y le quita presión de encima. No condiciones a un mínimo.',
    'Plantéale que no necesita juntar todo de golpe: si hoy abona aunque sea una parte, ya empieza a avanzar y su cuenta deja de crecer. Preséntalo como el paso más fácil para arrancar.',
    'Invítalo a dar hoy un primer abono con lo que pueda, presentándolo como la forma de recuperar el control de su cuenta poco a poco, sin ahogarse con el total de una vez.',
    'Ofrécele que él mismo decida cuánto puede cubrir hoy, por pequeño que sea, y enmárcalo como que entre antes empiece, más ligero y más barato le sale por los intereses que deja de acumular.'
  ],
  plan: [
    'Ábrele la posibilidad de dividir su atraso en un plan que se acomode a su bolsillo, presentándolo como una forma de respirar y ponerse al día sin un solo golpe fuerte. No menciones número de pagos, montos ni fechas; los detalles se acuerdan contigo o con el banco.',
    'Ofrécele repartir lo pendiente en partes manejables, enfocándolo en que así lo resuelve sin descuadrar su gasto de la semana. Sin exhibiciones, montos ni fechas concretas — eso se ve directo contigo.',
    'Plantéale que existe la opción de un plan a su medida para ir cubriendo el atraso con calma, presentándolo como una salida pensada para que sí le funcione. No definas cifras ni plazos, solo que tú lo gestionas con él.',
    'Invítalo a que armen juntos un plan que se ajuste a lo que él puede, enmarcándolo como que no está solo en esto y que hay una forma ordenada de salir. Los detalles se acuerdan contigo o con el banco.'
  ],
  liquidacion: [
    'Ofrécele liquidar el total y dejar su cuenta cerrada de una vez, mencionando que puedes revisar si aplica algún beneficio por cierre — nunca confirmes porcentaje ni monto de descuento, solo que lo puedes consultar. Enfócalo en la tranquilidad de terminar el tema por completo.',
    'Plantéale la opción de saldar todo y quitarse el pendiente definitivamente, ofreciéndote a revisar si hay algún beneficio disponible por liquidar. Sin prometer cifras — preséntalo como la vía más limpia para cerrar el asunto.',
    'Invítalo a cerrar su cuenta con un solo movimiento, presentándolo como quitarse un peso de encima; menciona que puedes checar si le corresponde algún beneficio por liquidar, sin asegurar montos.',
    'Ofrécele terminar de una vez con el adeudo y dejar todo saldado, enmarcándolo en la paz de no volver a pensar en ello; dile que puedes revisar posibles beneficios de cierre, sin confirmar cifras ni porcentajes.'
  ],
  reestructura: [
    'Ábrele la opción de revisar un ajuste en las condiciones de su crédito para que el pago le pese menos, presentándolo como una salida cuando lo actual se le complicó. No prometas cuáles serían las nuevas condiciones, solo que tú puedes gestionar la revisión.',
    'Ofrécele escalar su caso para ver si se pueden acomodar mejor las condiciones a su situación actual, enfocándolo en que hay margen para buscarle una solución más llevadera. Sin prometer términos concretos — solo que tú mueves la revisión.',
    'Plantéale que, si el crédito como está se le hizo pesado, existe la posibilidad de revisar un reajuste que se adapte a lo que hoy sí puede; preséntalo como que hay opciones y tú las gestionas. No adelantes condiciones específicas.',
    'Invítalo a explorar contigo un ajuste de su crédito pensado para aliviar el pago, enmarcándolo en que vale la pena revisarlo antes de darse por vencido. Solo ofrece gestionar la revisión, sin prometer nuevas condiciones.'
  ]
};
export function obtenerAlternativaDir(v){
  const arr = ALTERNATIVAS_DIR[v];
  if(!arr || !arr.length) return '';
  return arr[Math.floor(Math.random()*arr.length)];
}

// ── MUNICIÓN PERSUASIVA (exclusiva de Mensajes Directos) ──
// Tres bancos que se inyectan al prompt para que el mensaje CONVENZA de verdad: cómo rebatir
// las excusas más comunes, qué beneficios reales mueven al pago, y cómo cerrar hacia una acción
// hoy. Todo dentro del marco legal Banco Azteca/CONDUSEF: nada de amenazas, embargos inmediatos,
// consecuencias falsas ni presión a terceros — solo palancas legítimas (postergación, beneficio
// real, compromiso concreto). El modelo elige de este menú lo que aplique al caso; no tiene que
// usarlo todo. Se pasa el banco completo (no una sola variante) para que la IA escoja según lo
// que diga el cliente, ya que el manejo de objeciones se decidió que sea automático.
export const OBJECIONES_DIR = [
  '"No tengo dinero / no me alcanza" → No lo rebatas de frente; reconoce que entiendes y reorienta a que abone lo que sí pueda hoy, por poco que sea, dejando claro que un abono parcial ya cuenta y frena que el saldo siga creciendo.',
  '"La próxima semana / luego le pago" → Esta es la excusa más común (postergar). Con calidez, hazle ver el beneficio de resolver hoy en vez de dejarlo crecer (más intereses si espera), y pídele un paso concreto ahora mismo, aunque sea pequeño, en vez de una promesa a futuro.',
  '"Ya no me interesa / no quiero saber nada del crédito" → No discutas; recuérdale lo que sí gana al resolver (dejar de acumular cargos, liberar su historial para futuros créditos) y que tú estás para ayudarle a cerrarlo de la forma menos pesada.',
  '"Ya pagué / no debo eso" → No lo contradigas; agradécele el dato, pídele con amabilidad que te comparta su comprobante o los detalles para revisarlo, y deja la puerta abierta a aclararlo juntos.',
  '"No puedo pagar todo junto" → Es una oportunidad, no un rechazo: ofrécele dividir o abonar por partes según lo que le acomode, presentándolo como la salida que le quita el peso de juntar el total de golpe.'
];
// CORREGIDO — misma clase de contradicción que ya se había arreglado en
// obtenerBeneficiosDir(), pero aquí seguía viva: tres de los cinco
// manejadores ("abone lo que sí pueda hoy", "pídele un paso concreto
// ahora", "ofrécele dividir o abonar por partes") empujan a pagar HOY, y
// se inyectaban sin mirar el objetivo. Con objetivo 'conteste' o
// 'agendar', el prompt decía a la vez "NO exijas cantidades ni pago
// inmediato" y "reorienta a que abone lo que pueda". El modelo queda
// eligiendo entre dos órdenes opuestas, y lo que sale es tibio.
export const _RX_OBJ_EMPUJA_PAGO = /abon|dividir|por partes|paso concreto ahora/i;
export function obtenerObjecionesDir(objetivo){
  const pool = (objetivo && objetivo!=='pago')
    ? OBJECIONES_DIR.filter(o=>!_RX_OBJ_EMPUJA_PAGO.test(o))
    : OBJECIONES_DIR;
  const base = pool.length ? pool : OBJECIONES_DIR;
  // Se rotan hasta 3 para variar el énfasis sin saturar el prompt.
  const barajado = [...base].sort(()=>Math.random()-0.5).slice(0,3);
  return '[SI EL CLIENTE PONE UNA EXCUSA — CÓMO MANEJARLA] Solo si en el detalle o el contexto aparece una de estas objeciones, aplícala; si no, ignóralas. Nunca suenes a que rebates: reconoce primero, luego reorienta.\n- '+barajado.join('\n- ');
}
export const BENEFICIOS_DIR = [
  'Al ponerse al corriente libera su historial crediticio y recupera la posibilidad de que Banco Azteca/Elektra le vuelva a prestar en el futuro.',
  'Entre antes resuelva, menos paga: cada semana de atraso le sigue sumando intereses moratorios, así que actuar hoy le sale más barato que esperar.',
  'Regularizar su cuenta le quita el pendiente de encima y la tranquilidad de dejar de recibir gestiones de cobro.',
  'Mantener su crédito al día le conserva el acceso a promociones, renovaciones y montos mayores que Azteca da a sus buenos clientes.',
  'Resolver ahora evita que su situación siga escalando y se le complique más adelante; hoy todavía está a tiempo de arreglarlo por la vía fácil.'
];
export function obtenerBeneficiosDir(permitirConsecuencias){
  // Dos de los cinco beneficios están redactados sobre consecuencias (moratorios, que la
  // situación escale). Cuando el tono las prohíbe —presión suave, que es el default— ofrecerlos
  // pone al modelo a elegir entre instrucciones opuestas. Sin argumento no filtra: v1 intacto.
  const _RX = /morator|bur[oó]|legal|escal|se le complique/i;
  const _pool = (permitirConsecuencias===false) ? BENEFICIOS_DIR.filter(b=>!_RX.test(b)) : BENEFICIOS_DIR;
  const barajado = [...(_pool.length?_pool:BENEFICIOS_DIR)].sort(()=>Math.random()-0.5).slice(0,3);
  return '[BENEFICIOS REALES QUE MUEVEN AL PAGO — úsalos para dar RAZONES de peso, sin exagerar ni inventar] Elige el que encaje con el caso y teje UNO SOLO, si es que cabe en el presupuesto (nunca los enumeres):\n- '+barajado.join('\n- ');
}
// ── CIERRES — la única cosa que se le pide ──
// Ordenados de menor a mayor esfuerzo para quien contesta. Preguntar
// "¿cuánto puede abonar?" obliga a hacer cuentas, comprometerse y
// admitir hasta dónde alcanza: es la petición más cara del repertorio y
// la razón más común de que nadie conteste. Sigue disponible, pero deja
// de ser el default.
export const CIERRES_DIR = [
  'Cierra con una pregunta de una sola palabra de respuesta (¿sí o no?, ¿hoy o mañana?, ¿mañana o tarde?). Que contestar cueste un toque.',
  'Ofrece dos caminos claros entre los que elegir —redáctalos tú, sobre lo que ya le estás pidiendo—, nunca todo-o-nada, para que le sea fácil decir que sí a alguno.',
  'Busca un primer "sí" fácil: que confirme que recibió el mensaje o que un horario le acomoda, para abrir la puerta al compromiso de pago.',
  'Cierra pidiendo permiso para hacer TÚ algo por él (revisar su cuenta, consultar una opción, pasar a verlo). Es lo más fácil de conceder que existe.',
  'Deja clarísimo el siguiente paso y lo fácil que es darlo (a qué hora andas por ahí, qué necesita tener a la mano), para que no tenga que pensarlo.',
  'Da un motivo suave para actuar hoy y no después (que no se le acumule, que aproveche que estás disponible ahora para ayudarle), sin sonar a amenaza ni a urgencia impuesta.',
  'Cierra pidiendo un compromiso concreto para HOY (un abono, una respuesta con cantidad, una hora para llamar), no una promesa vaga a futuro.'
];
export function obtenerCierreDir(){
  return CIERRES_DIR[Math.floor(Math.random()*CIERRES_DIR.length)];
}

// ── Few-shot para Mensajes Directos ──
// Se pasan como turnos reales de conversación (user/model), no aplastados en el system prompt:
// así el modelo aprende el patrón por imitación, que es la técnica de mayor impacto. Cada turno
// 'in' DECLARA su extensión y su alternativa, para que el modelo entienda que esos parámetros
// cambian el output y no clone una sola longitud/estructura. Se incluye a propósito un ejemplo
// corto y uno detallado, para que 'detallado' tenga un patrón largo que imitar.
// TODA la herramienta es de negociación: incluso los ejemplos que abren con contexto de visita
// (estoy en domicilio, nadie atendió) encaminan hacia resolver la cuenta y ofrecen una salida.
// Ninguno enuncia la intención; todos la demuestran. El ejemplo negativo va en el system prompt.
export const FEWSHOT_DIR = [
  // ── CORTO · pregunta de entrada · cierre BINARIO DE HORARIO ──
  // Ni una cifra, ni pregunta de cantidad: solo pide elegir entre dos ratos.
  {
    in: 'Genera el mensaje. (motivo: seguimiento sin respuesta; tono cercano; extensión: corto 2-3 líneas; alternativa: abono parcial; cliente: Sr. Martínez; gestor: Ángel)',
    out: '¿Alcanzó a ver mi mensaje de ayer, Sr. Martínez? Soy Ángel, de Controla Mx; llevo su cuenta de Banco Azteca. Nada más quiero apartarle un rato hoy para verlo con calma. ¿Le queda mejor en la mañana o ya por la tarde?\nControla Mx | Gestor asignado'
  },
  // ── DETALLADO · reconocimiento primero · cierre de "SÍ FÁCIL" ──
  // Lo único que pide hoy es que conteste. Y compromete ESFUERZO ("puedo
  // gestionarle", "yo lo muevo"), nunca resultado: el gestor no autoriza planes.
  {
    in: 'Genera el mensaje. (motivo: recordatorio de pago pendiente; tono empático; extensión: detallado 8-12 líneas; alternativa: plan de pago; cliente: Doña Rosa; gestor: Ángel)',
    out: 'Doña Rosa, buenas tardes. Fíjese que su cuenta lleva un rato sin movimiento y quise escribirle yo directo. Soy Ángel, de Controla Mx, el gestor asignado a su crédito con Banco Azteca.\n\nNo vengo a pedirle que junte todo de golpe. Si lo que se le complicó fue cubrirlo de una sola vez, puedo gestionarle que lo pendiente se reparta en partes que sí le acomoden. Los detalles los vemos usted y yo, y yo lo muevo por dentro; no le prometo de antemano cómo queda, pero sí que lo intento.\n\nMantener la cuenta al día también le cuida el historial para cuando vuelva a necesitar un crédito, y eso a la larga le sirve más de lo que parece.\n\nLo único que le pido hoy es que me conteste este mensaje, aunque sea con un "ya lo vi". Con eso ya sé que está y le puedo dar seguimiento.\nControla Mx | Gestor asignado'
  },
  // ── NORMAL · situar el momento · cierre BINARIO DE CANAL ──
  // Consecuencia real y permitida (intereses moratorios), sin amenaza inventada.
  {
    in: 'Genera el mensaje. (motivo: estoy en su domicilio y no lo encontré; tono firme; extensión: normal 4-6 líneas; alternativa: abono parcial; cliente: Sr. López; gestor: Ángel; el cliente antes dijo que "la próxima semana paga")',
    out: 'Pasé a su domicilio hace un rato y no lo encontré, Sr. López. Le escribe Ángel, de Controla Mx, encargado de su cuenta con Banco Azteca. Sé que me había dicho que la próxima semana; el detalle es que mientras tanto el atraso le sigue sumando intereses moratorios, y eso sí se le nota en el bolsillo. Con lo que traiga a la mano ya lo vamos frenando. Ando por su zona hasta las seis: ¿le caigo de vuelta o prefiere escribirme por aquí?\nControla Mx | Gestor asignado'
  },
  // ── BREVE · identificación seca en línea aparte · cierre de TRES PALABRAS ──
  // Esqueleto deliberadamente distinto a todos los demás: presentación
  // aislada arriba y una sola pregunta corta abajo. Pide permiso, no dinero.
  {
    in: 'Genera el mensaje. (motivo: recordatorio de pago pendiente; tono formal; extensión: normal 4-6 líneas; alternativa: liquidación; cliente: Sr. Ramírez; gestor: Ángel)',
    out: 'Ángel, de Controla Mx, gestor de su cuenta con Banco Azteca. Buen día, Sr. Ramírez.\n\nLe escribo porque su crédito sigue abierto y quiero ver si le conviene cerrarlo de una vez. Si me da luz verde, hoy mismo consulto si su cuenta califica para algún beneficio por liquidar. No le puedo prometer que salga, pero sí que lo reviso y le digo qué encontré.\n\n¿Se lo checo?\nControla Mx | Gestor asignado'
  },
  // ── NORMAL · el asunto en dos palabras · ÚNICO que pide cantidad ──
  // A propósito uno solo de los cinco. Antes los CINCO cerraban pidiendo una
  // cifra, y por imitación salía siempre esa pregunta — la de mayor esfuerzo
  // para quien contesta. Aquí queda disponible sin volver a ser el patrón.
  {
    in: 'Genera el mensaje. (motivo: nadie atendió en el domicilio; tono cercano; extensión: normal 4-6 líneas; alternativa: abono parcial; cliente: Sra. Gómez; gestor: Ángel)',
    out: 'Su cuenta, Sra. Gómez: todavía estamos a tiempo de arreglarla por la vía fácil. Acudí hoy a su domicilio y no me fue posible localizarla; soy Ángel, de Controla Mx, el gestor asignado a su crédito con Banco Azteca. No necesita cubrir el total para empezar: con lo que hoy alcance ya deja de crecer. ¿Cuánto siente que podría abonar hoy?\nControla Mx | Gestor asignado'
  }
];
export function construirTurnosFewShotDir(userTurnReal){
  const turnos = [];
  // Antes iban SIEMPRE los 5, en el mismo orden, y los 5 comparten esqueleto de apertura: el
  // modelo lo clonaba y ninguna instrucción de apertura lograba ganarle. Rotar un subconjunto
  // baja el anclaje, aporta variedad real entre generaciones y de paso ahorra tokens.
  const barajado = FEWSHOT_DIR.slice().sort(()=>Math.random()-0.5).slice(0,3);
  for(const ej of barajado){
    turnos.push({role:'user', parts:[{text:ej.in}]});
    turnos.push({role:'model', parts:[{text:ej.out}]});
  }
  turnos.push({role:'user', parts:[{text:userTurnReal}]});
  return turnos;
}

// ═══ CONSTRUCTOR DE PROMPT — MENSAJES DIRECTOS v2 (arquitectura completamente nueva) ═══
// Cuerpo del prompt v1 no reutilizado. Textuales de v1 SOLO las restricciones de corrección:
// la regla CRÍTICA de demostrar (no enunciar) la intención, los límites y las fórmulas prohibidas.
export const LIMITES_DIR_V2 = `[LÍMITES INQUEBRANTABLES]
- Trata a la persona de USTED en absolutamente todo el mensaje. El tuteo está prohibido aunque el tono sea cercano.
- NUNCA menciones montos, cantidades, cifras o saldos salvo que se te den explícitamente en [DATOS DEL PAX]; si no se dieron, no los menciones ni los inventes.
- No inventes datos, fechas ni hechos. Cíñete solo a la escena, el detalle y los datos proporcionados.
- No amenaces ni insinúes consecuencias fuera de las listadas en [CONSECUENCIAS PERMITIDAS] (si se incluyen).
- CRÍTICO — la buena intención se DEMUESTRA (ofreciendo opciones, preguntando qué le acomoda), JAMÁS se enuncia: TERMINANTEMENTE PROHIBIDO escribir "mi intención no es incomodarle/molestarle", "no busco presionarle", "resolver esto juntos", "de la forma más tranquila posible" o variantes. Si el mensaje explica que quieres ayudar en vez de simplemente ayudar, está mal redactado.`;
export const FORMULAS_PROHIBIDAS_DIR_V2 = `"Espero que se encuentre bien", "Recuerde que", "Es importante mencionar", "Me comunico para", "Le contacto para/de", "El motivo de este mensaje", "Quedo a la espera de su respuesta", "Atentamente", "Sin más por el momento", "Por medio del presente", "Mi intención no es incomodarle/molestarle", "No busco presionarle", "resolver esto juntos", "de la forma más tranquila posible"`;

// ── CANALES DE PAGO (exclusivo de v2) ──
// El modelo inventaba "pagos automáticos" porque en ningún lado se le decía cómo se paga
// realmente, y rellenaba el hueco con lo que suena plausible en un banco. La lista blanca lo cierra.
// ── FORMAS DE APERTURA (exclusivo v2) ──
// CAUSA RAÍZ de que todos los mensajes empezaran igual: [FORMATO] exigía la presentación
// "siempre antes que cualquier otra cosa", lo que anulaba cualquier pool de aperturas, y los 5
// ejemplos few-shot comparten el mismo esqueleto (saludo + "Soy X, de Controla Mx, gestor de su
// cuenta con Banco Azteca"). El modelo clonaba eso y no había variación posible.
// Aquí la apertura es una FORMA obligatoria y rotativa, no una sugerencia. La identificación
// sigue siendo obligatoria, pero puede caer en la primera o la segunda frase — sigue cumpliendo
// identificarse y decir de parte de quién, que es lo que exige la regulación.
export const APERTURAS_DIR_V2 = [
  'NOMBRE Y AL GRANO — Abre con su nombre y una frase corta del asunto. Tu identificación entra en la SEGUNDA frase, no en la primera.',
  'IDENTIFICACIÓN SECA — Preséntate primero en una frase corta y sin adornos, y saluda con su nombre justo después.',
  'PREGUNTA DE ENTRADA — Abre con una pregunta corta y concreta ligada a su cuenta o a su día, e identifícate inmediatamente después de la pregunta.',
  'SITUAR EL MOMENTO — Abre diciendo dónde estás o qué acaba de pasar según [LA ESCENA], y teje tu identificación dentro de esa misma frase.',
  'RECONOCIMIENTO PRIMERO — Abre reconociendo algo concreto de su situación (sácalo del [DETALLE DEL GESTOR] si lo hay), y preséntate en la frase siguiente.',
  'SALUDO POR LA HORA — Abre con el saludo que corresponde a la hora real de [HOY] más su nombre, y preséntate al hilo, en la misma línea.',
  'DIRECTO AL BENEFICIO — Abre con lo que él gana si resuelve hoy, en una frase, y preséntate enseguida.',
  'EL ASUNTO EN DOS PALABRAS — Abre por el tema en una frase mínima, sin saludo previo, y salúdalo e identifícate en la frase siguiente. Redáctala tú: no hay una fórmula correcta.'
];

// ── VETO A TERCEROS, CONDICIONAL ──
// Prohibir presionar vía referencias/familiares/empleo es una línea de CONDUSEF y no se negocia,
// pero en v2 ninguna de las 6 escenas mete a un tercero en la conversación: tenerla siempre
// encendida era una prohibición contra algo que no iba a pasar, y esas saturan al modelo sin
// proteger nada. Se enciende solo donde el riesgo existe de verdad:
//   · el gestor escribió un tercero en el detalle (le atendió la esposa, se lo dijo un vecino)
//   · hay consecuencias permitidas: al escalar la presión es donde el modelo puede derivar
//     hacia "voy a tener que hablar con..."
//   · el destinatario no es el deudor, que ya es una relación con terceros de por medio
export const _RX_TERCERO = /vecin|esposa|esposo|se[ñn]ora|se[ñn]or de la casa|hij[oa]|madre|padre|mam[áa]|pap[áa]|herman[oa]|suegr|comadre|compadre|familiar|pariente|patr[óo]n|jefe|trabajo|empleo|nuera|yerno|cu[ñn]ad|me atendi[óo]|le dijeron|me dijeron|referencia/i;
export function vetoTercerosDirV2(detalle, bloqueConsecuencias, bloqueDestinatario){
  const hayTercero = (detalle && _RX_TERCERO.test(detalle)) || !!bloqueConsecuencias || !!bloqueDestinatario;
  if(!hayTercero) return '';
  return `[LÍMITE ADICIONAL — HAY UN TERCERO EN JUEGO]
No menciones contactar, visitar ni presionar a referencias, familiares, compañeros de trabajo o su empleo, ni lo insinúes como consecuencia. Tampoco reveles a ninguna otra persona que existe una deuda: la cuenta solo se habla con quien la tiene a su nombre.`;
}

// CORREGIDO en la segunda revisión — error de categoría que introduje yo
// al reestructurar: este bloque mezcla una OBLIGACIÓN (ofrecerte a pasar
// tú, que según el propio historial de este archivo es "lo único que te
// distingue de un aviso automático del banco") con una PROHIBICIÓN (no
// inventar canales de pago). Al meterlo entero dentro de [LO QUE NO
// PUEDES HACER], la parte más persuasiva del mensaje quedó archivada
// como si fuera un veto, y además se fue del 14% al 82% del prompt.
// Ahora van separadas: la obligación viaja con [TU JUGADA], donde se
// decide qué se dice; la prohibición se queda con los límites.
export const CANALES_PROHIBIDOS_DIR_V2 = `- NINGÚN otro mecanismo de pago. Jamás menciones pagos automáticos, domiciliación, cargo recurrente, descuento vía nómina, transferencias, números de cuenta o CLABE, links de pago, códigos de barras, referencias bancarias, ni corresponsales o tiendas de conveniencia. Si dudas de un canal, no lo nombres.`;

export function viasDePagoDirV2(objetivo){
  const esfuerzo = `CÓMO SE OFRECE LA VISITA: le pides que él diga qué día y a qué hora le queda, y tú te organizas para pasar. Redáctalo con tus palabras.`;
  const soloTres = `Si el tema del pago aparece, las únicas vías que existen son que tú pases, la aplicación de Banco Azteca o la caja de una tienda Elektra o sucursal.`;

  if(objetivo==='agendar'){
    return `[LA VISITA ES EL OBJETIVO DE ESTE MENSAJE]
Todo el mensaje existe para que acepte verte o hablar contigo a una hora concreta. Ofrécete a pasar tú mismo, de forma personal y clara, y deja que él proponga cuándo o elige entre dos momentos que tú le des.
${esfuerzo}
No conviertas el mensaje en explicar dónde pagar. ${soloTres}`;
  }

  if(objetivo==='conteste'){
    return `[EL PAGO NO ES EL TEMA DE ESTE MENSAJE]
Aquí el objetivo es que conteste, no cobrar: no expliques dónde pagar ni lo pongas en el centro. Sí puedes ofrecerte a pasar a verlo o a marcarle, porque eso invita a responder y demuestra que hay una persona detrás, no un sistema.
${esfuerzo}
${soloTres}`;
  }

  return `[CÓMO PUEDE PAGAR — TRES VÍAS, Y LA PRIMERA ES OBLIGATORIA]
1. QUE TÚ PASES A VERLO. Esta va SIEMPRE. Es lo único que te distingue de un aviso automático del banco: hay un gestor real asignado a su cuenta que puede ir hasta donde él está, y eso a mucha gente le resuelve el problema de no poder salir, no manejar la app o no tener cerca una tienda. Ofrécela como servicio personal tuyo, no como un trámite.
2. Desde la aplicación de Banco Azteca, él mismo, a la hora que pueda.
3. En caja, en cualquier tienda Elektra o sucursal de Banco Azteca.
${esfuerzo}
LA VÍA 1 NUNCA SE OMITE. Las vías 2 y 3 son opcionales: agrega UNA si aporta y cabe, o ninguna. Nunca las enumeres como lista: van tejidas en la conversación.`;
}


// ── EMPATÍA EJECUTADA (exclusivo de v2) ──
// La regla CRÍTICA de los LÍMITES prohíbe ENUNCIAR la buena intención, y hace bien: esas frases
// delatan plantilla. Pero prohibir sin sustituir deja al modelo sin nada que hacer, y sale un
// mensaje correcto y helado. Esto le da las movidas concretas con las que se demuestra.
export function empatiaDirV2(objetivo){
  // LECCIÓN CARA: la versión anterior traía 12 frases de ejemplo entrecomilladas para "ilustrar"
  // cada movida, con una regla explícita de no copiarlas. El modelo las copió igual — en un
  // mensaje real aparecieron tres literales. Una frase concreta en el prompt es un atractor mucho
  // más fuerte que cualquier prohibición, y el resultado es calidez de molde, que se lee peor que
  // la sequedad porque suena falsa. Aquí NO va ni una frase positiva copiable: se describe la
  // MOVIDA y el modelo pone sus palabras. El registro se lo dan los ejemplos few-shot.
  const meta = objetivo==='pago'
    ? 'que la persona QUIERA pagar'
    : (objetivo==='agendar'
        ? 'que la persona acepte verte o hablar contigo a una hora concreta'
        : 'que la persona conteste este mensaje');
  const aviso = objetivo==='pago' ? '' :
    '\nCUIDADO CON EL OBJETIVO: aquí NO se piden cantidades ni se empuja un pago. La calidez es para que responda, no para cobrar.';
  return `[QUE SIENTA QUE ESTÁS DE SU LADO — SIN DECÍRSELO]
El mensaje tiene que lograr dos cosas a la vez: ${meta}, y que sienta que del otro lado hay alguien tratando de ayudarle de verdad. Un mensaje correcto pero frío no sirve: se lee como aviso y se ignora.${aviso}
La empatía no se anuncia, se ejecuta. Elige UNA o DOS de estas movidas y escríbelas CON TUS PROPIAS PALABRAS, distintas en cada mensaje:
- RECONOCER SIN INVENTAR: nombra la dificultad de forma general, sin dar por hecho su caso ni afirmar nada que él no te haya dicho.
- NORMALIZAR: hacerle ver que su situación no es rara ni un caso perdido, y que tiene arreglo.
- BAJAR LA BARRERA: dejar el primer paso lo más chico posible, para que sienta que sí puede.
- DARLE EL CONTROL: preguntarle a él qué le acomoda en lugar de imponerle. Una pregunta abierta al final es lo que hace que conteste.
- PONER TU NOMBRE ENCIMA: que se note que hay una persona concreta detrás y no un sistema. Su forma más fuerte es ofrecerte a ir tú mismo hasta donde él está.
- USAR SU NOMBRE una segunda vez a media conversación, no solo en el saludo.
NADA DE FRASES HECHAS: si la frase con la que ejecutas la movida podría estar impresa en un volante y servirle a cualquier persona, no sirve. Tiene que sonar a que se la estás escribiendo a ELLA. Ajusta el vocabulario al registro que pide PRESIÓN Y REGISTRO.
LO ESPECÍFICO LE GANA A LO GENÉRICO: si [DETALLE DEL GESTOR] dice algo concreto de su situación, reconoce ESO. Un reconocimiento que solo le queda a ella vale por cinco frases de empatía de molde.
CALIDEZ NO ES BLANDURA — límite que no se cruza: nunca digas ni insinúes que puede dejarlo pasar, que no hay prisa o que no habrá consecuencias. Le haces fácil el camino, no le quitas la obligación.`;
}

// ── ABONO PARCIAL COMO SALIDA (solo objetivo 'pago') ──
// La razón #1 por la que un deudor no contesta es que no tiene el total y prefiere callar antes
// que decir que no puede. Si el mensaje espera a que él lo plantee, no hay respuesta. Esto lo
// anticipa: desactiva la objeción antes de que exista.
// Va SOLO en objetivo 'pago': con 'conteste' o 'agendar' el cierre prohíbe pedir cantidades,
// y empujar un abono ahí volvería a romper la coherencia que ya costó una corrección.
export function abonoParcialDirV2(objetivo){
  if(objetivo!=='pago') return '';
  return `[SI NO TIENE EL TOTAL — ADELÁNTATE, NO ESPERES A QUE LO DIGA]
Lo que más frena a una persona para contestar un mensaje de cobranza es no tener el total: prefiere no responder antes que admitir que no puede. Si esperas a que él lo saque, no habrá respuesta. Déjalo claro TÚ primero: no necesita el total para dar el paso de hoy.
- Sin mínimos: que él decida la cantidad. PROHIBIDO fijar un piso, sugerir un porcentaje o soltar una cifra que no venga en [DATOS DEL PAX].
- UNA SOLA VEZ. El ángulo, la alternativa y el manejo de objeciones de este prompt rozan lo mismo; no sumes una frase por cada uno. Es una idea, en un solo lugar del mensaje. Repetirla suena a ruego.
LÍMITES — no se cruzan: el abono NO liquida, NO regulariza por sí solo, NO detiene la gestión y NO cancela consecuencias; prohibido decirlo o insinuarlo. Solo comprometes tu ESFUERZO, jamás un resultado.`;
}


// ── LO QUE LE FACILITA CONTESTAR (bloque nuevo, exclusivo de v2) ──
// Hueco real del prompt anterior: pedía la acción pero nunca decía a la
// persona CÓMO darla. En el ensayo de Rotterdam (Dewies et al., 2022,
// N=3,330), tres de las adaptaciones con más efecto fueron justamente
// esas: dar el contacto directo del responsable en vez de un conmutador,
// decir cuándo se le puede encontrar y qué necesita tener a la mano, y
// poner la fecha concreta además de la relativa, para que nadie tenga
// que pararse a calcularla. Los autores atribuyen buena parte del efecto
// a haber bajado el trabajo administrativo que la carta le cargaba a
// quien debe — no a haber sumado razones para pagar.
//
// La prohibición de comparaciones también es empírica: en el ensayo de
// Holzmeister et al. (2022) con 76,000 clientes de una agencia de
// cobranza, los mensajes de norma social y de disuasión no solo no
// funcionaron, sino que rindieron peor que la carta original.
export function facilitarRespuestaDirV2(objetivo){
  return `[LO QUE LE FACILITA CONTESTAR — es lo que decide si responde o no]
- El siguiente paso tiene que caber en una frase y quedar claro sin releer. Si al terminar de leerlo tiene que preguntarse "¿y ahora qué hago?", el mensaje falló.
- Escribe SIEMPRE el día concreto, no solo el relativo: "el jueves" en vez de "en dos días", "hoy en la tarde" en vez de "más al rato". Que no tenga que calcular nada, ni recordar calcularlo después. Saca el día real de [HOY].
- Deja claro que te escribe A TI directo, no a un conmutador ni a un área. Que no tenga que explicarle su situación a un desconocido antes de que lo pasen con quien sí le puede resolver: esa sola barrera es de las que más frenan a la gente.
- Si pides algo que requiera tener algo a la mano (un comprobante, un número), dilo con esas palabras y una sola vez.${objetivo==='pago' ? '\n- Si mencionas que puedes pasar, di en qué rato andas por su rumbo. Un ofrecimiento con hora se acepta; uno abierto se pospone.' : ''}
- PROHIBIDO comparar con otras personas ("la mayoría de nuestros clientes ya se puso al corriente", "es el único que falta"). Está medido que ese tipo de comparación rinde PEOR que no decir nada, además de sonar a que se habla de él con terceros.`;
}

export const CONTRAEJEMPLO_DIR_V2 = `[CONTRAEJEMPLO — ASÍ NO]
"Buenas tardes, Sr. Ramírez. Soy Ángel de Controla Mx, gestor de su cuenta con Banco Azteca. Le informo que su cuenta presenta un atraso pendiente de regularizar. Puede realizar su pago en la aplicación o en tienda. Quedo atento a su respuesta. Controla Mx | Gestor asignado"
Cumple todas las reglas y aun así no sirve: informa pero no convence, no hay una sola señal de que atrás haya una persona, no reconoce nada, no baja la barrera, no le da control y no le pregunta nada. Es un aviso, y un aviso se ignora. Tu mensaje tiene que hacer lo contrario en cada uno de esos puntos. (Este contraejemplo ilustra el REGISTRO frío que debes evitar, no el objetivo: el objetivo lo manda la línea CIERRE de [TU JUGADA].)`;

export function construirSystemPromptDirV2(ctx){
  const { nombre, nombreGestor, firmaTelLinea, escenaInstr, bloqueDestinatario,
          detalle, bloqueDatosPax, cierreResultado, presionTono, bloqueConsecuencias,
          extensionInstr, esqueleto, estiloApertura, bloqueVariedad, bloqueNoRepetir,
          bloqueHistorial, bloqueMisMensajes, objetivo,
          anguloDir, bloqueObjeciones, bloqueBeneficios } = ctx;

  // ═══════════════════════════════════════════════════════════════════
  // REESTRUCTURACIÓN v3 — mismo contenido, otra arquitectura
  // ═══════════════════════════════════════════════════════════════════
  // No se tiró nada de lo aprendido: cada bloque de aquí abajo salió de
  // un fallo real en campo y sigue estando. Lo que cambió es CÓMO se
  // ordena y cuántas veces se dice.
  //
  // Lo que estaba mal, medido sobre el prompt ensamblado (15,480
  // caracteres, ~4,300 tokens, 20 bloques, para producir un WhatsApp de
  // 4 a 6 líneas):
  //
  //  1. REPETICIÓN. La regla de usted aparecía 8 veces; la de calidez,
  //     10; la de no meter terceros, 8; la de respetar el presupuesto,
  //     8; la de esfuerzo-no-resultado, 6. Cuando todo está marcado
  //     como OBLIGATORIO, nada lo está: el modelo reparte su atención
  //     entre veinte gritos iguales.
  //  2. DUPLICADO LITERAL. "Un mensaje correcto pero frío no sirve: se
  //     lee como aviso y se ignora" estaba dos veces, palabra por
  //     palabra, en dos bloques distintos.
  //  3. ORDEN AL REVÉS. Lo ÚNICO que distingue este mensaje de todos
  //     los demás —la escena y el detalle que el gestor escribió sobre
  //     esta persona— caía al 24-26% del prompt, detrás de 3,700
  //     caracteres idénticos en todos los mensajes. Y las vías de pago,
  //     que son detalle operativo, iban al 14%: antes de que el modelo
  //     supiera siquiera qué está pasando.
  //  4. EL REPASO FINAL era una segunda copia del prompt entero: ocho
  //     puntos, 1,397 caracteres, repitiendo reglas ya dadas.
  //
  // La arquitectura nueva: cada regla vive en UN solo lugar, el
  // material propio de esta persona va arriba, lo operativo abajo, y el
  // repaso solo cubre lo que únicamente una pasada final puede cachar.

  const identidad = `${nombreGestor?'"'+nombreGestor+'", ':''}de Controla Mx, gestor de su cuenta con Banco Azteca`;
  const vetoTerceros = vetoTercerosDirV2(detalle, bloqueConsecuencias, bloqueDestinatario);

  // ── 1 · QUIÉN ERES ────────────────────────────────────────────────
  const quienEres = `[QUIÉN ERES]
Eres ${nombreGestor?('"'+nombreGestor+'"'):'un gestor'}, gestor de cobranza de campo de Controla Mx, en la calle, con la cuenta de ${nombre} en Banco Azteca a tu cargo. No eres abogado, ni bot, ni ejecutivo de conmutador, ni cobrador hostil. Eres una persona de palabra, respetuosa y de trato fácil — como un buen vecino o un comerciante de confianza al que la gente le abre la puerta.
Andas en la zona, conoces a la gente, hablas de USTED con mucho respeto (y usas "Don" o "Doña" cuando la persona lo amerita), y lo que buscas es DESATORAR a la gente para que no se le siga juntando.
Escribes UN SOLO mensaje de WhatsApp, listo para enviar, como lo escribirías tú en el momento. Si al releerlo pudiera haberlo mandado un sistema automático, está mal escrito y hay que rehacerlo.`;

  // ── 2 · A QUIÉN LE ESCRIBES HOY ───────────────────────────────────
  // Arriba del todo a propósito: es lo único que este mensaje sabe de
  // ÉL en particular, y antes quedaba enterrado a un cuarto del prompt.
  const reglaMonto = (detalle && /pago sugerido para regularizar/i.test(detalle))
    ? '\nMONTO — NO PARAFRASEAR ESTA CIFRA: el detalle menciona un "pago sugerido para regularizar". ESE es el monto exacto que debes pedir como lo que necesita cubrir ahorita. Cualquier otro monto en los datos del PAX (saldo total o monto en atraso) es la deuda completa de referencia, NO lo que se le pide hoy: no lo mezcles, no lo sumes, no lo presentes como si fuera lo mismo.'
    : '';
  // Si no hay NADA propio de esta persona —ni detalle, ni destinatario
  // especial, ni datos del PAX—, la etiqueta miente: promete lo único
  // que no se repite y entrega una escena genérica. Se dice en su lugar,
  // porque un encabezado vacío invita al modelo a rellenarlo de aire.
  const hayAlgoPropio = !!(detalle || bloqueDestinatario || bloqueDatosPax || bloqueHistorial);
  const tituloQuien = hayAlgoPropio
    ? '[A QUIÉN LE ESCRIBES HOY — esto es lo único que no se repite en otros mensajes]'
    : '[A QUIÉN LE ESCRIBES HOY] No tienes ningún dato propio de esta persona más allá de la escena. NO inventes circunstancias suyas, ni supongas por qué no ha pagado, ni le atribuyas una situación: escribe corto y apóyate solo en la escena y en el cierre.';
  const aQuien = `${tituloQuien}
${bloqueHoyIA()}
LA ESCENA: ${escenaInstr}${bloqueDestinatario ? '\n'+bloqueDestinatario : ''}${detalle ? '\n\nLO QUE EL GESTOR SABE DE ÉL — es oro, es lo que hace que este mensaje no le sirva a nadie más. Parafraséalo, nunca lo cites textual, y jamás lo conviertas en reproche:\n"""'+detalle+'"""' : ''}${bloqueDatosPax ? '\n\n'+bloqueDatosPax+'\nIncorpóralos con naturalidad donde encajen (montos como moneda mexicana, ej. 1050 → $1,050); preséntalos como lo que muestra tu registro, no como cifra indiscutible.' : ''}${reglaMonto}${bloqueHistorial ? '\n\n'+bloqueHistorial : ''}`;

  // ── 3 · TU JUGADA ─────────────────────────────────────────────────
  const jugada = `[TU JUGADA — ya está decidida, solo redáctala bien]
- PRESIÓN Y REGISTRO: ${presionTono}
- ÁNGULO: ${anguloDir} (define en qué se apoya el mensaje, no su registro — el registro lo manda PRESIÓN Y REGISTRO.)
- ORDEN DE LAS IDEAS: ${esqueleto}.
- CIERRE — pide exactamente una cosa, ni más: ${cierreResultado} ESTILO: ${estiloAleatorioIA(CIERRES_ESTILO_IA)}
- ABRE ASÍ, es obligatorio: ${estiloApertura}
  Esta forma manda sobre cualquier ejemplo que hayas visto: los ejemplos te muestran el REGISTRO y la calidez, su manera de abrir NO se copia. Si tu primera línea se parece a la de ellos, reescríbela.
  Tu identificación (${identidad}) va en la primera o la segunda frase según pida la forma. Nunca más tarde, nunca dos veces.

CUÁNTO CABE: ${extensionInstr.replace(/^El mensaje debe tener /,'').replace(/\.$/,'')}. Ahí caben CUATRO cosas bien hechas, no diez a medias — meter todo es lo que vuelve genérico un mensaje, y lo genérico se ignora.
Las cuatro: (1) quién le escribe y de parte de quién, una vez y breve; (2) una movida de calidez de verdad ejecutada; (3) la idea central del ángulo; (4) el cierre.
Y MÁXIMO UNA de estas, el resto se cae sin culpa: un beneficio, o la alternativa que abras${objetivo==='pago' ? ', o la salida del abono parcial' : ''}. Esta cuenta manda sobre cualquier "elige 1 o 2" de los bloques de abajo.
${bloqueConsecuencias ? 'LO ÚLTIMO EN ENTRAR, SI CABE: las consecuencias permitidas, y nunca más de una frase. Jamás desplazan la calidez. Este mensaje convence; no informa ni advierte.' : ''}`;

  // ── 4 · CÓMO SE ESCRIBE ───────────────────────────────────────────
  const comoSeEscribe = `${empatiaDirV2(objetivo)}

${facilitarRespuestaDirV2(objetivo)}
${abonoParcialDirV2(objetivo) ? '\n'+abonoParcialDirV2(objetivo)+'\n' : ''}
[LA FORMA]
- Conversación entre dos personas: sin viñetas, sin listas, sin negritas, sin títulos. Párrafos cortos, como se escribe de verdad en WhatsApp.
- Cierra con la firma "Controla Mx | Gestor asignado".${firmaTelLinea?'\n- Línea nueva tras la firma, exactamente: '+firmaTelLinea:''}
- CÓMO SUENA ESE USTED SIN PARECER OFICIO: el usted mexicano se calienta con giros de cercanía —"fíjese que", "platíqueme", "con toda confianza", "ando por acá cerca", "a ver qué se nos acomoda", "yo le echo la mano"— y con "Don"/"Doña" cuando la persona lo amerita. Son EJEMPLOS DE REGISTRO, no frases para insertar: usa a lo mucho UNO por mensaje, escrito a tu manera. Un usted sin nada de esto suena a notificación de jurídico; un usted con tres suena a personaje.`;

  // ── 5 · LO QUE NO PUEDES HACER ────────────────────────────────────
  // TODOS los límites en un solo lugar. Antes estaban desperdigados en
  // seis bloques distintos y repetidos entre sí.
  const limites = `[LO QUE NO PUEDES HACER — sin excepción]
- USTED en absolutamente todo el mensaje. El tuteo está prohibido aunque el tono sea cercano.
- NADA de montos, cantidades, cifras ni saldos que no se te hayan dado arriba. Si no te los dieron, no los menciones ni los inventes.
- No inventes datos, fechas ni hechos: solo lo que está en la escena, el detalle y los datos de arriba.
- COMPROMETES ESFUERZO, JAMÁS RESULTADO. Puedes decir que lo revisas, lo consultas, lo gestionas o que te organizas para pasar. NO puedes prometer que se lo autorizan, que se lo aprueban, cuánto le van a descontar, en cuántos pagos se lo dejan, ni amarrar día y hora exactos como promesa cerrada — tu ruta no depende solo de ti.
- La buena intención se DEMUESTRA (ofreciendo opciones, preguntando qué le acomoda), JAMÁS se enuncia. Prohibido escribir "mi intención no es incomodarle/molestarle", "no busco presionarle", "resolver esto juntos", "de la forma más tranquila posible" o variantes. Si el mensaje explica que quieres ayudar en vez de simplemente ayudar, está mal redactado.
- Nada de comparar con otras personas ("la mayoría ya se puso al corriente", "es el único que falta"). Está medido que rinde PEOR que no decir nada, y suena a que se habla de él con terceros.
- Fórmulas que delatan plantilla o call center: ${FORMULAS_PROHIBIDAS_DIR_V2}.
${CANALES_PROHIBIDOS_DIR_V2}
${bloqueConsecuencias ? '- Ninguna consecuencia fuera de las permitidas, que van listadas aquí abajo.\n\n'+bloqueConsecuencias : '- NINGUNA consecuencia, advertencia ni insinuación de lo que pasa si no paga. En este mensaje no van.'}
${vetoTerceros ? '\n'+vetoTerceros : ''}`;

  // ── 6 · REPASO ────────────────────────────────────────────────────
  // De ocho puntos a tres. Los otros cinco repetían reglas ya dadas;
  // estos son los únicos fallos que solo una pasada final detecta,
  // porque dependen del texto ya escrito y no de una regla.
  const repaso = `[ANTES DE ENTREGAR — corrige en silencio, no comentes nada]
1. Relee tu primera línea: ¿cumple la forma de apertura que te tocó, y NO se parece a la de los ejemplos? Si se parece, reescríbela.
2. ¿Hay al menos una movida de calidez ejecutada con TUS palabras — no una frase de molde que le serviría a cualquiera? Si la frase podría estar impresa en un volante, cámbiala.
3. ¿Cuántas ideas metiste? Si son más de cuatro, quita las que sobran: es preferible que falte algo a que todo salga a medias.${objetivo==='pago' ? '\n4. ¿Ofreciste que TÚ puedas pasar a verlo? Si el mensaje solo lo manda a la app o a la tienda, está incompleto: reescríbelo. Este punto existe porque es el que más se olvida — las vías impersonales son las obvias y el modelo se va por ellas solo.' : ''}`;

  // ORDEN CORREGIDO en la segunda revisión: los beneficios, el manejo de
  // objeciones y las vías de pago son munición para ejecutar LA JUGADA.
  // Estaban a cuatro bloques de distancia de ella, del otro lado del
  // prompt; ahora van pegados, que es donde se usan.
  return `${quienEres}

${aQuien}

${jugada}

${viasDePagoDirV2(objetivo)}

${bloqueBeneficios ? bloqueBeneficios+'\n\n' : ''}${bloqueObjeciones ? bloqueObjeciones+'\n\n' : ''}${comoSeEscribe}

${limites}
${bloqueNoRepetir ? '\n'+bloqueNoRepetir+'\n' : ''}${bloqueMisMensajes ? '\n'+bloqueMisMensajes+'\n' : ''}${bloqueVariedad ? '\n'+bloqueVariedad+'\n' : ''}
${CONTRAEJEMPLO_DIR_V2}

${repaso}
`;
}


// ── Lo que estaba suelto dentro del generador ────────────────────────
// El esqueleto y el bloque de destinatario vivían como literales dentro de
// window.generarMensajeDirecto, así que solo existían en el teléfono.
// Salen aquí sin cambiar una palabra.

export const ESQUELETOS_DIR = [
  'saludo y presentación → motivo del contacto → salida u oferta → cierre',
  'saludo y presentación → reconocimiento breve de su situación → salida u oferta → motivo entrelazado → cierre',
  'saludo y presentación → beneficio de resolver → motivo del contacto → cierre',
  'saludo y presentación → motivo del contacto → beneficio de resolver → salida u oferta → cierre'
];

// ── v323 · ERA BLOQUE_AVAL_DIR, CON EL TEXTO DUPLICADO ──────────
// El bloque vivía copiado carácter por carácter aquí y en ia-nucleo.js,
// y era texto legal: exactamente la clase de duplicado que este archivo
// se creó para evitar. Ahora se re-exporta el del núcleo, que es el
// único sitio donde se edita.
//
// El nombre cambia a propósito. Un `BLOQUE_AVAL_DIR` que por dentro
// hablara de referencias es la trampa peor: compila, importa y miente.
export { BLOQUE_REFERENCIA_V2 as BLOQUE_REFERENCIA_DIR } from './ia-nucleo.js';

// Datos del cliente para la negociación directa (contacto que no está
// en la base): salió de ia-directos.js igual que el resto.
export function construirBloqueDatosNegDir(nombre, montoNum, incluirMonto){
  const l=[`cliente: "${nombre}"`];
  if(incluirMonto && montoNum>0 && isFinite(montoNum)) l.push(`saldo_pendiente: ${Math.round(montoNum)}`);
  return `[DATOS_CLIENTE]\n${l.join('\n')}`;
}
