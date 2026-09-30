// Prompt del gestor (PLAN-MENSAJES.md, después de la ronda 12), FUERA de
// producción: lo usa herramientas/comparar-prompts.mjs --gestor. Es el que
// iría detrás del interruptor PROMPT_V3.
//
// Sale del mensaje que Angel escribió en la ronda 11 y de las dos versiones
// con otras palabras que aprobó en la 12. Pidió «el prompt bien
// estructurado, few shots, ángulos, para que siempre sean diferentes».
//
//   - La base va fija y se copia: su entrada, su presentación, la cuenta
//     con el atraso (y, si ya pasó su día de pago, el comprobante).
//   - Lo demás lo escribe el modelo en UNA oración, desde un ÁNGULO con
//     ejemplos en su voz (few-shot), y termina con un cierre suyo.
//   - El ángulo y el cierre los escoge el código (no el modelo) con el número
//     de cliente y el día: el mismo cliente recibe otro ángulo cada día y
//     clientes distintos, ángulos distintos el mismo día. El modelo de hoy
//     (gemini-3.5-flash-lite) ignora la temperatura: la variedad tiene que
//     venir de aquí.
//   - Si se le pasan los mensajes anteriores a ese cliente, no repite sus
//     frases.

import { NO_DECIR_LIBRE } from './prompt-v3.mjs';
// (NO_DECIR_GESTOR, abajo, junta esa lista con lo propio de este prompt.)

const ZONA = 'America/Monterrey';

function ahoraLocal(ahora = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: ZONA, hour: 'numeric', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(ahora).map(x => [x.type, x.value]));
  return { hora: Number(p.hour), fecha: `${p.year}-${p.month}-${p.day}` };
}

const dinero = n => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

// Los ángulos: lo que dice la oración libre. Cada uno trae en qué consiste y
// cómo lo escribe Angel. Los marcados «aprobado» salieron de sus rondas; los
// demás están escritos en su misma forma y se prueban en la ronda 13.
export const ANGULOS = [
  {
    id: 'recorrido', nombre: 'Ando en la zona',
    clave: /recorr/i, claveTxt: 'que andas (o vas a andar) recorriendo su zona',
    idea: 'Le dices que andas recorriendo su zona y que, si tiene la disponibilidad de dar algún abono o un parcial, puedes pasar a su domicilio a recibirlo.',
    ideaFutura: 'Le dices que hoy vas a estar recorriendo su zona y que, si tiene la disponibilidad de dar algún abono o un parcial, puedes pasar a su domicilio a recibirlo.',
    ejemplos: [
      'Actualmente me encuentro recorriendo la zona, si tiene la disponibilidad de dar algún abono o un parcial puedo pasar a su domicilio a recibir su abono',   // suyo, ronda 11
      'En este momento estoy recorriendo su zona, si tiene oportunidad de dar un abono o un parcial, puedo pasar a su domicilio por él',                       // aprobado, ronda 12
    ],
  },
  {
    id: 'parcial', nombre: 'Aunque sea un parcial',
    clave: /aunque\s+sea\s+(un\s+)?parcial|aunque\s+no\s+sea\s+completo/i, claveTxt: '«aunque sea un parcial» (o «aunque no sea completo»)',
    idea: 'Le dices que hoy andas trabajando por su zona y que, si le es posible dar algún abono, aunque sea un parcial, con gusto pasas a su domicilio a recibirlo.',
    ideaFutura: 'Le dices que hoy vas a andar trabajando por su zona y que, si le es posible dar algún abono, aunque sea un parcial, con gusto pasas a su domicilio a recibirlo.',
    ejemplos: [
      'Hoy ando trabajando por su zona, si le es posible dar algún abono, aunque sea un parcial, con gusto paso a su domicilio a recibirlo',                     // aprobado, ronda 12
      'El día de hoy estoy por su zona, si le es posible dar algo de su abono, aunque no sea completo, con gusto paso a su domicilio a recibirlo',
    ],
  },
  {
    id: 'aviso', nombre: 'Le aviso antes de pasar',
    clave: /avis/i, claveTxt: 'que le avisas antes de pasar',
    idea: 'Le dices que hoy vas a pasar por su zona y que quisiste avisarle antes, por si tiene la disponibilidad de dar algún abono o un parcial y pasas a su domicilio a recibirlo.',
    ideaFutura: 'Le dices que hoy vas a pasar por su zona y que quisiste avisarle antes, por si tiene la disponibilidad de dar algún abono o un parcial y pasas a su domicilio a recibirlo.',
    ejemplos: [
      'Hoy voy a pasar por su zona y quise avisarle antes, por si tiene la disponibilidad de dar algún abono o un parcial y paso a su domicilio a recibirlo',
      'Más tarde voy a andar por su zona y le aviso con tiempo, si tiene oportunidad de dar un abono o un parcial puedo pasar a su domicilio por él',
    ],
  },
  {
    id: 'saludo', nombre: 'Gusto en saludarlo',
    clave: /gusto\s+(en\s+)?saludar/i, claveTxt: 'empezar con el gusto de saludarlo',
    idea: 'Empiezas con gusto en saludarlo de nuevo, le dices que hoy andas por su zona y que, si tiene la disponibilidad de dar algún abono o un parcial, puedes pasar a su domicilio a recibirlo.',
    ideaFutura: 'Empiezas con gusto en saludarlo de nuevo, le dices que hoy vas a andar por su zona y que, si tiene la disponibilidad de dar algún abono o un parcial, puedes pasar a su domicilio a recibirlo.',
    ejemplos: [
      'Gusto en saludarlo nuevamente, hoy ando por su zona y si tiene la disponibilidad de dar algún abono o un parcial puedo pasar a su domicilio a recibirlo',  // «Gusto en saludarlo nuevamente»: aprobado, ronda 9
      'Qué gusto saludarlo de nuevo, el día de hoy estoy recorriendo su zona, si tiene oportunidad de dar un abono o un parcial con gusto paso a su domicilio por él',
    ],
  },
  {
    id: 'programado', nombre: 'Lo tengo en mi visita de hoy',
    clave: /programad|en\s+mi\s+visita/i, claveTxt: 'que hoy lo tienes programado (o en tu visita)',
    idea: 'Le dices que hoy tienes programado pasar por su zona y que, si tiene oportunidad de dar un abono o un parcial, con gusto pasas a su domicilio a recibirlo.',
    ideaFutura: 'Le dices que hoy tienes programado pasar por su zona y que, si tiene oportunidad de dar un abono o un parcial, con gusto pasas a su domicilio a recibirlo.',
    ejemplos: [
      'Hoy tengo programado pasar por su zona, si tiene oportunidad de dar un abono o un parcial, con gusto paso a su domicilio a recibirlo',
      'El día de hoy lo tengo en mi visita, si tiene la disponibilidad de dar algún abono o un parcial puedo pasar a su domicilio a recibir su abono',
    ],
  },
];

// Sus cierres (ronda 11 y 12). Van al final de la misma oración.
// «Tarde» y «noche» son femeninos: «una excelente tarde», «buena noche».
export function cierres(hora) {
  const [un, buen, dia] = hora < 12 ? ['un', 'buen', 'día'] : hora < 19 ? ['una', 'buena', 'tarde'] : ['una', 'buena', 'noche'];
  return [
    `quedo pendiente de su respuesta, que tenga ${un} excelente ${dia}!!`,
    `quedo al pendiente de su respuesta, que tenga excelente ${dia}!`,
    `quedo pendiente de su respuesta, que tenga ${buen} ${dia}!`,
  ];
}

// Lo que el modelo metió en la primera prueba del prompt (ronda 13) y no es
// de Angel. Se suma a NO_DECIR_LIBRE; comparar-prompts.mjs lo revisa.
export const NO_DECIR_GESTOR = [
  ...NO_DECIR_LIBRE,
  { rx: /\bsector\b|\bcolonia\b|\bdisposici[oó]n\b|\bdispone\b|\brealiz\w*|\bcubrir\b|\brecog\w*|\bcontemplad\w*|\bprevist\w*|\brondando\b/i,
    nombre: '«sector», «colonia», «cuenta con la disposición», «realizar», «cubrir», «recoger», «contemplado», «rondando»' },
  { rx: /(^|[.!]\s+)Andando\b|\bAndaré\b/, nombre: 'frase sin verbo («Andando por…»)' },
];

function fnv(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
const diasDesde2026 = fecha => Math.floor((Date.parse(fecha + 'T12:00:00Z') - Date.parse('2026-01-01T12:00:00Z')) / 86400000);

// Qué ángulo y qué cierre le tocan a este cliente este día. Cada día avanza
// un ángulo (nunca repite el de ayer) y el cierre avanza aparte: con 5
// ángulos y 3 cierres la misma combinación vuelve cada 15 días. `evitar`: el
// ángulo del último mensaje, si se sabe.
export function elegirVariacion(c, { fecha, hora, evitar } = {}) {
  const base = fnv(c.numCliente);
  const d = diasDesde2026(fecha);
  let a = (base + d) % ANGULOS.length;
  if (evitar && ANGULOS[a].id === evitar) a = (a + 1) % ANGULOS.length;
  const cs = cierres(hora);
  const k = ((base >>> 8) + d) % cs.length;
  return { angulo: ANGULOS[a], cierre: cs[k] };
}

export function promptGestor(c, { gestor, ahora, fecha: fechaFija, evitar, anteriores = [] } = {}) {
  const { hora, fecha: hoy } = ahoraLocal(ahora);
  const fecha = fechaFija || hoy;
  const saludo = hora < 12 ? 'buenos días' : hora < 19 ? 'buenas tardes' : 'buenas noches';
  const Saludo = saludo[0].toUpperCase() + saludo.slice(1);
  const trato = c.trato ? `${c.trato} ${c.saludo}` : c.saludo;
  const seguimiento = c.situacion === 'seguimiento';
  const { angulo, cierre } = elegirVariacion(c, { fecha, hora, evitar });
  const la = /^señor(a|ita)$/.test(c.trato || '');
  const aSuTrato = t => la ? t.replace(/\bsaludarlo\b/g, 'saludarla').replace(/\blo tengo\b/g, 'la tengo') : t;

  const entrada = {
    normal: `Hola, ${saludo}, ${trato}.`,
    noPuede: `Hola, ${saludo}, ${trato}.`,
    noContesta: `${Saludo}, ${trato}, le escribo otra vez por su crédito de Banco Azteca.`,
    molesto: `${Saludo}, ${trato}, disculpe la molestia.`,
  }[c.tipo];
  const fijas = [
    entrada,
    `Mi nombre es ${gestor}, gestor de cobranza de Banco Azteca.`,
    `Su cuenta (${c.numCliente}) tiene un atraso de ${dinero(c.monto)}.`,
    ...(seguimiento ? ['Si ya pagó, me manda su comprobante por favor.'] : []),
  ];
  const situacion = seguimiento
    ? `Ya pasó su día de pago (${String(c.diaPago || '').toLowerCase()}) y no ves su abono; puede que ya haya pagado. Hoy no estás en su zona todavía: lo de la zona va en futuro («hoy voy a…»).`
    : 'Hoy está en tu ruta: andas por su zona.';
  const como = {
    normal: 'Contesta normal.',
    noPuede: 'Le cuesta pagar: que se note que un parcial también está bien.',
    noContesta: 'No contestó tus últimos mensajes: no se lo reclames; que sea fácil contestarte.',
    molesto: 'Le molesta que le escriban: respetuoso y sin insistir.',
  }[c.tipo];

  const system = `## Quién eres
Eres ${gestor}, gestor de cobranza de Banco Azteca en Ciudad Victoria. Le escribes por WhatsApp, desde tu teléfono, a un cliente que ya conoces.

## Qué buscas
Que hoy dé un abono, aunque sea un parcial. Sin presionar y sin preguntarle directo: le ofreces pasar a su domicilio y él decide.

## El cliente
- ${trato}. Cuenta ${c.numCliente}. Atraso ${dinero(c.monto)}.
- ${situacion}
- ${como}

## El mensaje, en este orden
${fijas.map((f, k) => `${k + 1}. «${f}»`).join('\n')}
${fijas.length + 1}. UNA sola oración tuya con el ángulo de abajo, con comas, como en los ejemplos.
${fijas.length + 2}. Esa misma oración termina con: «${cierre}»
Lo que va entre comillas se copia tal cual.

## Ángulo de este mensaje: ${angulo.nombre}
${aSuTrato(seguimiento ? angulo.ideaFutura : angulo.idea)}
Lo que no puede faltar: ${aSuTrato(angulo.claveTxt)}.
Así lo escribe ${gestor.split(' ')[0]} (la oración, sin el cierre). Escribe la tuya parecida, con otras palabras; no copies ninguna igual y no le agregues palabras de más:
${angulo.ejemplos.map(e => '- ' + aSuTrato(seguimiento ? e.replace(/^Actualmente me encuentro/, 'Hoy voy a estar').replace(/^En este momento estoy/, 'Hoy voy a estar').replace(/^Hoy ando/, 'Hoy voy a andar').replace(/^El día de hoy estoy/, 'El día de hoy voy a estar').replace(/hoy ando por/, 'hoy voy a andar por').replace(/el día de hoy estoy recorriendo/, 'el día de hoy voy a estar recorriendo') : e)).join('\n')}
${anteriores.length ? `\n## Lo que ya le mandaste (no repitas estas frases)\n${anteriores.map(t => '- ' + t).join('\n')}\n` : ''}
## No digas
- Preguntas para cobrar («¿Cree que hoy pueda abonar algo?», «¿con cuánto…?»): ofreces, no preguntas.
- Nada que no esté aquí: intereses, cargos, buró, cómo quedará su cuenta, qué le pasó al cliente («sé que se le ha complicado»).
- ${NO_DECIR_GESTOR.map(f => f.nombre.replace(/ \(.*\)$/, '')).join(' · ')}.

## Formato
Un solo párrafo, sin emojis ni firma. Responde solo con el texto del mensaje.`;
  return { system, user: 'Escribe el mensaje.', fijas, angulo: angulo.id, clave: angulo.clave, claveTxt: angulo.claveTxt, cierre, noDecir: NO_DECIR_GESTOR };
}
