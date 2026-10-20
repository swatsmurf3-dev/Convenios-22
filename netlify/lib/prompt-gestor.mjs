// netlify/lib/prompt-gestor.mjs — el prompt del gestor (v423, ampliado en la v424).
//
// El mensaje de WhatsApp escrito como lo escribe Angel. Salió de 13 rondas a
// ciegas (PLAN-MENSAJES.md): su mensaje de la ronda 11, las versiones que
// aprobó en la 12 y lo que pidió después —«el prompt bien estructurado, few
// shots, ángulos, para que siempre sean diferentes» (v423) y «quiero mensajes
// diferentes, ángulos diferentes, few shots… asegúrate que funcionen con cada
// chip y con su situación, también con cada extensión» (v424).
//
//   - La base va fija y se copia: su entrada, su presentación («gestor de
//     cobranza de Banco Azteca», sin Controla Mx: decisión suya), la cuenta y
//     lo que el chip obliga (el comprobante, la promesa, el teléfono, la
//     consecuencia de Presión Alta).
//   - Lo demás lo escribe el modelo desde un ÁNGULO con ejemplos en su voz
//     (few-shot), en el largo del chip de Extensión, y termina con uno de sus
//     cierres.
//   - CINCO FORMAS, una por lo que pide la hoja: el cobro (Visita hoy y No sé
//     si ya pagó), «Saber qué pasó», la notificación formal, el recado a una
//     referencia y el comprobante (la nota dice que ya pagó).
//   - LA VARIEDAD LA DECIDE EL CÓDIGO, no el modelo (el de hoy ignora la
//     temperatura): con el número del cliente (o su teléfono) y el día se
//     escogen el ángulo, el cierre, la forma de la entrada, si la oración va
//     larga o en dos, qué ejemplos se enseñan, la oración de trato y el segundo
//     punto del Detallado. Los ángulos y cierres de sus dos últimos mensajes se
//     evitan (palancas 'gestor:<ángulo>' y 'gestor-cierre:<id>'), y lo que ya
//     se le mandó entra para no repetirlo.
//   - Lo revisa vGestor, en ia-guardrail.js, con lo que este prompt pidió
//     (opciones.gestor): la base y el cierre tal cual, lo del ángulo, lo que
//     exige el chip, lo que la forma prohíbe y la lista de lo que no dice.
//
// Solo arma: cuándo se usa lo decide casoGestorIA (abajo) y el interruptor
// PROMPT_V3 de armar-prompt.mjs, con el prompt de siempre (armarCobranza)
// completo debajo. herramientas/prompt-gestor.mjs lo reexporta para las rondas.

import { NO_DECIR_GESTOR_IA, NO_DECIR_DOC_IA, aislarContenidoNoConfiable, frasesCompartidasIA, cuerpoAngelIA, nombreRxIA, DESPEDIDA_ANGEL_SRC_IA,
         validarSalidaIA, literalEnMinusculaIA, limpiarFirmaChatIA } from '../../www/ia-guardrail.js';
import { nombrePilaIA, tratoIA, resolverSituacionV2, notaDiceSilencioIA, leerNotaRecadoIA } from '../../www/ia-nucleo.js';
import { elegirGestionCobranza, planesGastados, PALANCA_GESTION } from './estrategias-cobranza.mjs';

// ── INTERRUPTORES (CLAUDE.md §3) ─────────────────────────────────────
// AMPLIADO en false: el prompt del gestor vuelve al alcance de la v423 (ficha,
// deudor, Visita hoy o No sé si ya pagó, Suave o Media, Normal, sin alternativa,
// oferta, sugerido, líneas ni «ya pagó»); lo demás sale por armarCobranza.
// EN_LIBRE en false: «Un número libre» sigue con el prompt que arma su crudo.
// Y PROMPT_V3 en armar-prompt.mjs, en false, apaga todo esto.
export const AMPLIADO = true;
export const EN_LIBRE = true;
// v429 · NOTA_MANDA en false: «Detalles a saber» vuelve a entrar como en la
// v423 (al final, opcional, «si dudas, no lo menciones») y el día que diga la
// nota no cambia el «hoy» del mensaje. Ver «LA NOTA DEL GESTOR», abajo.
export const NOTA_MANDA = true;

const ZONA = 'America/Monterrey';
const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function ahoraLocal(ahora = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: ZONA, hour: 'numeric', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' })
    .formatToParts(ahora).map(x => [x.type, x.value]));
  const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  return { hora: Number(p.hour) % 24, fecha: `${p.year}-${p.month}-${p.day}`, dia: DIAS_SEMANA[dow] || '' };
}

// Como formatearMontoIA de ia-nucleo.js: el monto sale escrito como lo copia el modelo.
const dinero = n => '$' + Math.round(Number(n)).toLocaleString('es-MX');
const sinAcentos = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const mayus = t => t ? t[0].toUpperCase() + t.slice(1) : t;
const minus = t => t ? t[0].toLowerCase() + t.slice(1) : t;

/** Restricciones serializables: usan el mismo contrato de revisión del APK.
 * No atraviesan datos ni literales obligatorios, y toleran acentos y signos.
 * Se construyen solo con el cuerpo de los mensajes anteriores, nunca con
 * el saludo, la presentación o la oferta fija de pasar. */
export function reglasRepeticionGestion(anteriores) {
  const ventanas = new Set();
  for (const t of (Array.isArray(anteriores) ? anteriores : [])) {
    const palabras = sinAcentos(String(t).slice(0, 2400)).match(/[\p{L}\p{N}]+/gu) || [];
    for (let i = 0; i + 9 <= palabras.length; i++) {
      const grupo = palabras.slice(i, i + 9);
      if (grupo.some(p => /\d/.test(p) || /^qqfijo$/.test(p))) continue;
      ventanas.add(grupo.map(nombreRxIA).join('[^\\p{L}\\p{N}]+'));
    }
  }
  return ventanas.size ? [{ src: '(?<![\\p{L}\\p{N}])(?:' + [...ventanas].join('|') + ')(?![\\p{L}\\p{N}])', flags: 'iu',
    txt: 'Otra versión: no repitas secuencias del cuerpo anterior; cambia el desarrollo completo de la petición manteniendo los hechos y los literales', variedad: true }] : [];
}

// ═════════════════════════════════════════════════════════════════
// LOS ÁNGULOS DEL COBRO (Visita hoy y No sé si ya pagó)
// ═════════════════════════════════════════════════════════════════
// Cada uno es una RAZÓN distinta para escribirle hoy, no la misma con otras
// palabras (en la v423 los cinco decían «ando en la zona + abono o parcial +
// paso a su domicilio» y salían casi iguales). Trae:
//   idea      qué dice la oración, en visita y en seguimiento
//   clave     lo que no puede faltar (lo revisa vGestor)
//   ej        cómo lo escribe un gestor de aquí (la oración libre, sin cierre)
//   corto     la versión breve, para Extensión «Corto»
//   cede      dice que puede ser menos: fuera con Pago sugerido y con oferta
//   sit/tipos/fuera/presion/si   dónde aplica
// En seguimiento nada da por hecho que no pagó: todo en condicional.
// Los marcados «aprobado» salieron de sus rondas (PLAN-MENSAJES.md).
export const ANGULOS = [
  {
    id: 'recorrido', nombre: 'Ando en la zona', sit: ['visita', 'seguimiento'],
    clave: /recorr|\b(ando|estoy|voy\s+a\s+(andar|estar))\s+(trabajando\s+)?(por|en)\s+(su|la)\s+zona/i, claveTxt: 'que andas (o vas a andar) recorriendo su zona',
    idea: {
      visita: 'Le dices que andas recorriendo su zona y que, si tiene la disponibilidad de dar algún abono, puedes pasar a su domicilio a recibirlo.',
      seguimiento: 'Le dices que hoy vas a estar recorriendo su zona y que, si aún no ha pagado y puede dar algún abono, puedes pasar a su domicilio a recibirlo.',
    },
    ej: {
      visita: [
        'Actualmente me encuentro recorriendo la zona, si tiene la disponibilidad de dar algún abono o un parcial puedo pasar a su domicilio a recibir su abono',   // suyo, ronda 11
        'En este momento estoy recorriendo su zona, si tiene oportunidad de dar un abono o un parcial, puedo pasar a su domicilio por él',                       // aprobado, ronda 12
        'Hoy ando recorriendo su zona, si tiene oportunidad de dar algún abono con gusto paso a su domicilio a recibirlo',
      ],
      seguimiento: [
        'Hoy voy a estar recorriendo la zona, si aún no le ha sido posible pagar y tiene la disponibilidad de dar algún abono, puedo pasar a su domicilio a recibirlo',
        'Si no, hoy voy a andar recorriendo su zona y con gusto paso por su abono',
        'Hoy voy a andar trabajando por su zona, si todavía no ha pagado y tiene oportunidad de dar un abono, con gusto paso a su domicilio por él',
      ],
    },
    corto: {
      visita: ['Hoy ando recorriendo su zona, si tiene algún abono con gusto paso por él'],
      seguimiento: ['Hoy voy a estar recorriendo su zona, si aún no paga con gusto paso por su abono'],
    },
  },
  {
    id: 'parcial', nombre: 'Aunque sea un parcial', sit: ['visita', 'seguimiento'], cede: true,
    clave: /aunque\s+sea\s+(un\s+)?parcial|aunque\s+no\s+sea\s+(el\s+pago\s+)?completo/i, claveTxt: '«aunque sea un parcial» (o «aunque no sea completo»)',
    idea: {
      visita: 'Le dices que hoy andas trabajando por su zona y que, si le es posible dar algún abono, aunque sea un parcial, con gusto pasas a su domicilio a recibirlo.',
      seguimiento: 'Le dices que, si aún no ha podido pagar, con gusto pasas a su domicilio a recibir algún abono, aunque sea un parcial.',
    },
    ej: {
      visita: [
        'Hoy ando trabajando por su zona, si le es posible dar algún abono, aunque sea un parcial, con gusto paso a su domicilio a recibirlo',                     // aprobado, ronda 12
        'Si hoy le es posible dar algún abono, aunque sea un parcial, con gusto se lo recibo en su casa',
        'No se preocupe si no está completo, aunque sea un parcial hoy con gusto paso por él',
      ],
      seguimiento: [
        'Si todavía no ha podido pagar, con gusto puedo pasar hoy a su domicilio a recibir algún abono, aunque sea un parcial',
        'Si aún no le ha sido posible, puedo pasar a su domicilio a recibir algo de su abono, aunque no sea completo',
        'Si no, aunque sea un parcial, hoy con gusto paso por su abono',
      ],
    },
    corto: {
      visita: ['Si hoy puede dar algún abono, aunque sea un parcial, con gusto paso por él'],
      seguimiento: ['Si aún no paga, puedo pasar por un abono, aunque sea un parcial'],
    },
  },
  {
    id: 'aviso', nombre: 'Le aviso antes de pasar', sit: ['visita', 'seguimiento'], sinPresion: ['alta'],
    clave: /avis|con\s+tiempo|antes\s+de\s+pasar/i, claveTxt: 'que le avisas antes de pasar',
    idea: {
      visita: 'Le avisas que hoy andas por su zona y que, si tiene oportunidad de dar algún abono, puedes pasar a su domicilio a recibirlo.',
      seguimiento: 'Le avisas que hoy vas a andar por su zona y que, si aún no ha pagado y tiene algún abono, puedes pasar a su domicilio a recibirlo.',
    },
    ej: {
      visita: [
        'Le aviso que hoy me toca andar por su zona, si tiene oportunidad de dar algún abono o un parcial puedo pasar a su domicilio a recibirlo',
        'Le aviso con tiempo que hoy voy a andar por su zona, si tiene oportunidad de dar un abono puedo pasar a su domicilio por él',
        'Antes de pasar quise avisarle, hoy voy a estar por su zona y si tiene algún abono con gusto se lo recibo',
      ],
      seguimiento: [
        'Le aviso que hoy voy a andar por su zona, si todavía no ha pagado y tiene oportunidad de dar un abono, con gusto paso a su domicilio a recibirlo',
        'Quise avisarle que hoy me toca su zona, si aún no le ha sido posible pagar y tiene algún abono, puedo pasar a su domicilio por él',
      ],
    },
    corto: {
      visita: ['Le aviso que hoy paso por su zona, por si tiene algún abono'],
      seguimiento: ['Le aviso que hoy puedo pasar por su abono, si aún no paga'],
    },
  },
  {
    id: 'programado', nombre: 'Lo tengo en mi visita de hoy', sit: ['visita'], fuera: ['molesto'],
    clave: /programad|en\s+mi\s+visita|en\s+mi\s+ruta|me\s+toca/i, claveTxt: 'que hoy lo tienes programado (en tu visita o en tu ruta)',
    idea: {
      visita: 'Le dices que hoy lo tienes en tu visita (programado en tu ruta) y que, si tiene oportunidad de dar un abono, con gusto pasas a su domicilio a recibirlo.',
    },
    ej: {
      visita: [
        'Hoy tengo programado pasar por su zona, si tiene oportunidad de dar un abono o un parcial, con gusto paso a su domicilio a recibirlo',
        'Hoy me toca su zona, si tiene la disponibilidad de dar algún abono puedo pasar a su domicilio a recibir su abono',
        'Hoy lo tengo en mi ruta, si tiene algún abono listo con gusto se lo recibo',
      ],
    },
    corto: { visita: ['Hoy lo tengo en mi visita, si tiene algún abono con gusto paso por él'] },
  },
  {
    id: 'hora', nombre: 'Usted me dice la hora', sit: ['visita', 'seguimiento'],
    clave: /\bhora\b/i, claveTxt: 'que él te dice a qué hora pasas',
    idea: {
      visita: 'Le dices que, si tiene algún abono, él te diga a qué hora lo encuentras y pasas a su domicilio a recibirlo. Sin preguntarle: se lo ofreces.',
      seguimiento: 'Le dices que, si aún no ha pagado, él te diga a qué hora le es más fácil y pasas a su domicilio a recibir su abono. Sin preguntarle: se lo ofreces.',
    },
    ej: {
      visita: [
        'Si tiene oportunidad de dar algún abono, nada más me dice a qué hora lo encuentro y paso a su domicilio a recibirlo',
        'Si hoy le es posible dar un abono o un parcial, usted me dice a qué hora le es más fácil y con gusto paso por él',
        'Para no llegarle de sorpresa, si tiene algún abono me dice a qué hora puedo pasar hoy a su domicilio por él',
      ],
      seguimiento: [
        'Si aún no ha pagado, me dice a qué hora le es más fácil y con gusto paso a su domicilio a recibir su abono',
        'Si no, nada más me dice a qué hora lo encuentro y paso por su abono',
      ],
    },
    corto: {
      visita: ['Si tiene algún abono, me dice a qué hora lo encuentro y paso por él'],
      seguimiento: ['Si aún no paga, me dice la hora y paso por su abono'],
    },
  },
  {
    id: 'busco', nombre: 'Lo busco en su domicilio', sit: ['visita', 'seguimiento'], fuera: ['molesto'],
    clave: /\bbusc\w*|\bencuentr\w*/i, claveTxt: 'que hoy lo buscas (o lo encuentras) en su domicilio',
    idea: {
      visita: 'Le dices que hoy lo buscas en su domicilio y que, si tiene oportunidad de dar algún abono, con gusto se lo recibes.',
      seguimiento: 'Le dices que, si aún no ha pagado, hoy lo puedes buscar en su domicilio para recibir su abono.',
    },
    ej: {
      visita: [
        'Hoy lo busco en su domicilio, si tiene la disponibilidad de dar algún abono o un parcial con gusto se lo recibo',
        'Lo busco para ver si hoy lo encuentro en su casa, si tiene oportunidad de dar un abono con gusto se lo recibo',   // «La busco para ver si hoy la encuentro en su casa»: aprobado, ronda 8
      ],
      seguimiento: [
        'Si aún no ha pagado, hoy lo puedo buscar en su domicilio para recibir su abono',
        'Si todavía no le ha sido posible, me avisa y con gusto lo busco en su domicilio por su abono',
      ],
    },
    corto: {
      visita: ['Hoy lo busco en su domicilio por si tiene algún abono'],
      seguimiento: ['Si aún no paga, hoy lo busco en su domicilio por su abono'],
    },
  },
  {
    id: 'alamano', nombre: 'Lo que tenga a la mano', sit: ['visita', 'seguimiento'], cede: true,
    clave: /a\s+la\s+mano|a\s+su\s+alcance|en\s+sus\s+posibilidades/i, claveTxt: '«lo que tenga a la mano» (o «a su alcance», «en sus posibilidades»)',
    idea: {
      visita: 'Le dices que hoy puedes pasar a su domicilio a recibir lo que tenga a la mano, que no tiene que ser el pago completo.',
      seguimiento: 'Le dices que, si aún no ha pagado, puedes pasar a su domicilio a recibir lo que tenga a la mano, que no tiene que ser el pago completo.',
    },
    ej: {
      visita: [
        'Hoy puedo pasar a su domicilio a recibir lo que tenga a la mano, no es necesario que sea todo el pago completo',                   // aprobado, ronda 9
        'Ando por su zona y puedo pasar a recibir lo que tenga a su alcance, una parte también cuenta aunque no sea completo',              // aprobado, ronda 9
        'Si hoy tiene algo a la mano para su abono, con gusto paso a su domicilio a recibirlo, lo que esté en sus posibilidades está bien', // aprobado, ronda 9
      ],
      seguimiento: [
        'Si aún no ha pagado, puedo pasar a su domicilio a recibir lo que tenga a la mano, no es necesario que sea el pago completo',
        'Si todavía no le ha sido posible, con gusto paso por lo que tenga a su alcance, lo que esté en sus posibilidades está bien',
        'Si no, con gusto paso por lo que tenga a la mano, no es necesario que sea completo',
      ],
    },
    corto: {
      visita: ['Puedo pasar hoy por lo que tenga a la mano, no tiene que ser completo'],
      seguimiento: ['Si aún no paga, paso por lo que tenga a la mano'],
    },
  },
  {
    id: 'diapago', nombre: 'Hoy es su día de pago', sit: ['visita'], si: c => c.hoyEsDiaPago && !(c.cuando && c.cuando.dia),   // v429: con la nota en otro día, «hoy es su día de pago» no va con el paso
    clave: /d[ií]a\s+de\s+pago/i, claveTxt: 'que hoy es su día de pago',
    idea: { visita: 'Le dices que hoy es su día de pago y que, si tiene su abono, pasas a su domicilio a recibirlo.' },
    ej: {
      visita: [
        'Como hoy es su día de pago, si gusta paso a su domicilio a recibir su abono',
        'Hoy es su día de pago, si tiene la disponibilidad de dar su abono o un parcial puedo pasar a su domicilio a recibirlo',
        'Como hoy es su día de pago, si ya tiene listo su abono con gusto se lo recibo en su casa',
      ],
    },
    corto: { visita: ['Hoy es su día de pago, si gusta paso por su abono'] },
  },
  {
    id: 'diapasado', nombre: 'Su día de pago fue el…', sit: ['seguimiento'], si: c => !!c.diaPago && !c.hoyEsDiaPago,
    clave: /d[ií]a\s+de\s+pago/i, claveTxt: 'su día de pago (el día de la semana que se te da)',
    idea: { seguimiento: 'Le recuerdas, sin reclamo, que su día de pago fue el {diaPago}, y que si aún no ha pagado, con gusto pasas a su domicilio a recibir su abono.' },
    ej: {
      seguimiento: [
        'Su día de pago fue el {diaPago}, si aún no ha podido pagar, con gusto paso a su domicilio a recibir su abono',
        'Como su día de pago fue el {diaPago}, quise escribirle, si todavía no le ha sido posible pagar puedo pasar a su domicilio por su abono',
      ],
    },
    corto: { seguimiento: ['Su día de pago fue el {diaPago}, si aún no paga puedo pasar por su abono'] },
  },
  {
    id: 'hoymismo', nombre: 'Que hoy quede su abono', sit: ['visita'], presion: ['alta'],
    clave: /hoy\s+mismo|el\s+d[ií]a\s+de\s+hoy/i, claveTxt: '«hoy mismo» (o «el día de hoy»)',
    // v429: con la nota en otro día («Es importante que mañana quede su abono»).
    claveOtroDia: /es\s+importante/i, claveTxtOtroDia: 'que es importante que ese día quede su abono',
    idea: { visita: 'Le dices, firme y con respeto, que es importante que hoy mismo quede su abono, y que pasas a su domicilio a recibirlo.' },
    ej: {
      visita: [
        'Es importante que hoy mismo quede su abono, con gusto paso a su domicilio a recibirlo',
        'Es importante que el día de hoy quede algún abono a su cuenta, usted me dice a qué hora y paso a su domicilio por él',
        'Es importante que el día de hoy quede su abono, puedo pasar a su domicilio a recibirlo a la hora que me diga',
      ],
    },
    corto: { visita: ['Es importante que hoy mismo quede su abono, paso a su domicilio por él'] },
  },
  {
    id: 'conteste', nombre: 'Con que me conteste', sit: ['visita', 'seguimiento'], tipos: ['noContesta'],
    clave: /\bconteste\b|\bresponda\b|\bme\s+responde\b|\bme\s+contesta\b/i, claveTxt: 'que con que te conteste basta',
    idea: {
      visita: 'Le dices que, si tiene algún abono, con que te conteste este mensaje pasas hoy a su domicilio a la hora que te diga.',
      seguimiento: 'Le dices que nada más te conteste por aquí y que, si aún no ha pagado, con gusto pasas a su domicilio por su abono.',
    },
    ej: {
      visita: [
        'Si tiene algún abono, con que me conteste este mensaje hoy paso a su domicilio a recibirlo a la hora que me diga',
        'Nada más me responde por aquí si tiene algún abono y hoy mismo paso a su domicilio por él',
      ],
      seguimiento: [
        'Nada más me contesta por aquí para saber, y si todavía no ha podido pagar, con gusto paso a su domicilio por su abono',
        'Nada más me responde por aquí, y si aún no ha pagado puedo pasar a su domicilio por su abono',
      ],
    },
    corto: {
      visita: ['Con que me conteste por aquí, paso hoy por su abono'],
      seguimiento: ['Nada más me contesta por aquí y, si aún no paga, paso por su abono'],
    },
  },
];

// ── LA ORACIÓN DE TRATO (Suave y Detallado) ──────────────────────────
// Antes del ángulo, corta. Sin preguntas (en la ronda 11 borró «¿Cómo le ha
// ido esta semana?») y sin «espero que se encuentre bien» (fórmula vetada).
const TRATO = [
  'Gusto en saludarlo nuevamente.',        // aprobado, ronda 9
  'Es un gusto saludarlo por este medio.', // aprobado, ronda 8
];

// ── EL SEGUNDO PUNTO DEL DETALLADO ───────────────────────────────────
// Lo que el Detallado agrega después del ángulo: otra cosa, no la misma
// dicha dos veces. `choca`: ángulos con los que sobra.
const SEGUNDOS = [
  { id: 'completo', cede: true, choca: ['parcial', 'alamano'],
    idea: 'que no tiene que ser el pago completo',
    ej: ['No es necesario que sea el pago completo, lo que tenga a la mano está bien.', 'Una parte también cuenta, aunque no sea completo.'] },
  { id: 'confirmo', choca: ['aviso'],
    idea: 'que antes de pasar le mandas mensaje para confirmar que esté',
    ej: ['Antes de pasar le mando mensaje para confirmar que esté en su domicilio.', 'Antes de llegar le mando mensaje para no llegarle de sorpresa.'] },
  { id: 'horausted', choca: ['hora', 'conteste'],
    idea: 'que él te dice a qué hora le es más fácil y a esa hora pasas',
    ej: ['Usted me dice a qué hora le es más fácil y a esa hora paso.', 'Nada más me dice la hora y ahí estoy.'] },
];

// v431: con la oración propia de la nota, el Detallado también lleva su segundo
// punto (CAMBIOS-v424: base, trato, ángulo y segundo punto; sin él salía casi del
// largo del Normal), pero solo uno que no la contradiga ni pida otra cosa: «antes de
// pasar le mando mensaje» no va con lo que no ofrece pasar, y «usted me dice la
// hora» sería otra petición. Lo que revisas y el monto que le ofreces, sin ninguno.
const SEGUNDOS_NOTA = { comento: ['confirmo', 'completo'], confirma: ['completo'], quedia: ['confirmo', 'completo'],
  finde: ['confirmo', 'completo'], liquidar: ['confirmo'], poraqui: ['completo'], deposito: ['completo'] };

// ── LA ALTERNATIVA A OFRECER (el chip) ───────────────────────────────
// Sin cifras, sin plazos, sin número de pagos y sin prometer el resultado: la
// salida concreta la autoriza el PAX (CLAUDE.md §11). «Abono parcial» no trae
// oración propia: obliga a un ángulo de parcial.
const ALTERNATIVAS = {
  plan: { nombre: 'Plan de pagos', clave: /plan\s+de\s+pagos?/i, claveTxt: '«plan de pagos»',
    idea: 'Le dices que, si se le complica ponerse al corriente de una vez, también se puede revisar un plan de pagos, y que los detalles los autoriza el banco. Sin decir cuántos pagos, de cuánto ni cuándo.',
    ej: ['Si se le complica ponerse al corriente de una sola vez, también se puede revisar un plan de pagos, eso lo autoriza directamente el banco.',
         'Si gusta, también puedo pedir que le revisen un plan de pagos, los detalles los autoriza el banco.'],
    ejDoc: 'Puede revisarse un plan de pagos para su cuenta; los términos los autoriza el Banco.' },
  liquidacion: { nombre: 'Liquidación', clave: /liquid/i, claveTxt: 'liquidar su cuenta',
    idea: 'Le dices que, si le interesa liquidar su cuenta, puedes revisar si le aplica algún descuento. Nunca un porcentaje ni una cantidad: solo que lo revisas.',
    ej: ['Si le interesa liquidar su cuenta, puedo revisar si le aplica algún descuento.',
         'Si lo que busca es liquidar el total, con gusto reviso si hay algún descuento que le aplique.'],
    ejDoc: 'Puede revisarse si a su cuenta le aplica algún descuento para liquidarla.' },
  reestructura: { nombre: 'Reestructura', clave: /condiciones/i, claveTxt: 'revisar las condiciones de su crédito',
    idea: 'Le dices que puedes pedir que se revise su caso para un ajuste en las condiciones de su crédito. Sin decir cuáles serían ni prometer que se autoriza.',
    ej: ['También puedo pedir que se revise su caso para un ajuste en las condiciones de su crédito.',
         'Si lo necesita, puedo pedir que se revisen las condiciones de su crédito.'],
    ejDoc: 'Puede solicitarse que se revisen las condiciones de su crédito.' },
};

// ── LA OFERTA DEL PAX (el campo) ─────────────────────────────────────
// La redacción es del modelo; las cifras, del PAX, tal cual. Los ejemplos no
// traen cifras a propósito: «…» es donde va lo autorizado.
const ANGULOS_OFERTA = [
  { id: 'autorizado', nombre: 'Lo tengo autorizado', clave: /autoriz/i, claveTxt: 'que lo tienes autorizado',
    ej: { visita: ['Para su cuenta tengo autorizado «…», si le interesa con gusto paso hoy a su domicilio a recibir su pago',
                   'Le tengo autorizada una oferta para su cuenta: «…», si le interesa aprovecharla puedo pasar a su domicilio el día de hoy'],
          seguimiento: ['Si aún no ha pagado, le comento que para su cuenta tengo autorizado «…», si le interesa con gusto paso a su domicilio para verlo',
                        'Si todavía no ha podido pagar, le tengo autorizada una oferta: «…», si le interesa puedo pasar a su domicilio'] } },
  { id: 'aprovechar', nombre: 'Para aprovecharla hoy', clave: /aprovech/i, claveTxt: 'que la puede aprovechar',
    ej: { visita: ['Hoy le tengo una opción autorizada para su cuenta, «…», y si gusta aprovecharla paso a su domicilio el día de hoy',
                   'Le escribo porque hoy puede aprovechar una oferta autorizada para su cuenta: «…», con gusto paso a su domicilio si le interesa'],
          seguimiento: ['Si aún no ha pagado, hoy puede aprovechar una oferta autorizada para su cuenta: «…», con gusto paso a su domicilio si le interesa'] } },
  { id: 'vigencia', nombre: 'Tiene vigencia', clave: /vigencia|vence/i, claveTxt: 'que la autorización tiene vigencia',
    ej: { visita: ['Tengo autorizado para su cuenta «…», esta autorización tiene vigencia, y si se vence habría que solicitarla de nuevo, si le interesa paso a su domicilio el día de hoy'],
          seguimiento: ['Si aún no ha pagado, tengo autorizado para su cuenta «…», la autorización tiene vigencia y si se vence habría que solicitarla de nuevo'] } },
];

// ═════════════════════════════════════════════════════════════════
// «SABER QUÉ PASÓ»
// ═════════════════════════════════════════════════════════════════
// Abre la conversación: una pregunta abierta, sin suponerle una causa, sin
// pedirle dinero, hora ni visita (INSTR_DIALOGO_IA). Aquí SÍ se pregunta: es
// el mensaje entero.
export const ANGULOS_DIALOGO = [
  { id: 'preguntar', nombre: 'Prefiero preguntarle a usted', clave: /pregunt/i, claveTxt: 'que prefieres preguntarle a él',
    ej: ['Prefiero preguntarle a usted qué pasó con sus pagos, si gusta me platica por aquí',
         'Prefiero preguntarle directamente a usted, ¿qué fue lo que pasó con sus pagos?'] },
  { id: 'saber', nombre: 'Quería saber qué pasó', clave: /\bsaber\b/i, claveTxt: 'que quieres saber qué pasó',
    ej: ['Quería saber cómo ha estado y qué pasó con sus pagos, cuando tenga un momento me platica por aquí',
         'Me gustaría saber de usted cómo va lo de su cuenta, ¿me platica qué pasó?'] },
  { id: 'revisar', nombre: 'Con lo que me cuente reviso', clave: /revis/i, claveTxt: 'que con lo que te cuente revisas qué se puede hacer',
    ej: ['¿Me puede platicar qué pasó con sus pagos? Con lo que me cuente reviso qué se puede hacer con su cuenta',
         '¿Qué fue lo que pasó con sus pagos? Con lo que me platique reviso qué se puede hacer'] },
  { id: 'comova', nombre: 'Cómo ha estado', clave: /c[oó]mo\s+(va|est[aá]|ha\s+estado|le\s+ha\s+ido)/i, claveTxt: 'preguntarle cómo ha estado',
    ej: ['Quería saber cómo le ha ido y qué pasó con su cuenta, ¿me platica?',
         'Le pregunto cómo ha estado usted y qué pasó con sus pagos, si gusta me platica por aquí'] },
];

// v461 r3 · Con el tono del chip, el ángulo de «Saber qué pasó» por presión: en
// la prueba real los tres chips daban casi el mismo mensaje (todo lo demás es
// fijo). Suave pregunta cómo ha estado; Media, la pregunta llana; Alta, que te
// conteste hoy (sin pedirle dinero, hora ni visita, como siempre). Tres por
// chip: el mismo cliente no repite el de sus dos últimos mensajes.
export const ANGULOS_DIALOGO_ALTA = [
  { id: 'hoysaber', nombre: 'Necesito saber hoy', clave: /\bhoy\b/i, claveTxt: 'que te conteste hoy',
    ej: ['¿Qué pasó con sus pagos? Necesito saberlo hoy, le pido que me conteste por aquí',
         '¿Me puede decir hoy qué pasó con sus pagos? Con eso reviso hoy mismo qué se puede hacer con su cuenta'] },
  { id: 'hoyrevisar', nombre: 'Hoy reviso su cuenta', clave: /\bhoy\b/i, claveTxt: 'que hoy revisas su cuenta con lo que te diga',
    ej: ['Hoy estoy revisando su cuenta, ¿me dice qué pasó con sus pagos? Le pido que me conteste el día de hoy',
         '¿Qué fue lo que pasó con sus pagos? Le pido que me lo diga hoy para revisar su cuenta'] },
  { id: 'hoyrespuesta', nombre: 'Su respuesta, hoy', clave: /\bhoy\b/i, claveTxt: 'que necesitas su respuesta hoy',
    ej: ['Le escribo para que hoy mismo me diga qué pasó con sus pagos, ¿me lo platica por aquí?',
         '¿Qué fue lo que pasó con su cuenta? Su respuesta la necesito hoy para revisarla'] },
];
// v481 · SIN «CÓMO ESTÁ» (Angel, 18-oct, del mensaje de Jorge: «Eso de saludarlo y
// saber cómo está o similar no me gusta»). Lo pedía el chip Suave («pregúntale
// cómo se encuentra o cómo le ha ido»), el orden 'pregunta' y la entrada «¿Cómo
// está?» (ejemplos-angel.mjs). Se quedan «Gusto en saludarlo nuevamente»
// (cortesía, ronda 9) y «Hola, ¿qué tal?». «Saber qué pasó» no cambia: ahí la
// pregunta es el mensaje entero, y sus ángulos son de todos los gestores
// (ANGULOS_DIALOGO_POR_PRESION).
// INTERRUPTOR: SIN_COMO_ESTA_V481 en false (o CONVAU_COMOESTA=apagado) = la v480.
// Va sobre la v478 como CAMPANA_V481 (REQUERIDO → CIERRE → CAMPANA): con
// cualquiera de esos apagado también se apaga. Aquí por el entorno y no por
// las constantes: se declaran más abajo y esta se usa al cargar el módulo.
export const SIN_COMO_ESTA_V481 = true && process.env.CONVAU_COMOESTA !== 'apagado'
  && !['CONVAU_REQUERIDO', 'CONVAU_CIERRE', 'CONVAU_CAMPANA'].some(k => process.env[k] === 'apagado');
// Lo que le pregunta cómo está a ÉL (la revisión, de forma; el arreglo quita la
// pregunta o la oración que no lleva nada que tenga que salir). No «cómo está
// la situación» ni «cómo se encuentra su cuenta»: es de la cuenta, y lo dicen
// 10 de sus 60 (p02, p05, p10, p13, p19, p21, p26, p30, s13, s22).
export const COMO_ESTA_V481_SRC = '¿\\s*(?:y\\s+)?c[oó]mo\\s+(?:est[aá]|se\\s+encuentra|ha\\s+estado|le\\s+ha\\s+ido|le\\s+va|va\\s+todo)(?:\\s+(?:usted|el\\s+d[ií]a\\s+de\\s+hoy|hoy|en\\s+estos\\s+d[ií]as|esta\\s+semana))?\\s*\\?'
  + '|\\bc[oó]mo\\s+(?:ha\\s+estado|le\\s+ha\\s+ido|le\\s+va)\\b|\\bc[oó]mo\\s+(?:est[aá]|se\\s+encuentra)\\s+(?:usted|el\\s+d[ií]a\\s+de\\s+hoy)\\b'
  + '|\\bsaber\\s+de\\s+usted\\b|\\bsaludarl[oa]\\s+(?:primero|para\\s+saber)\\b';
export const ANGULOS_DIALOGO_POR_PRESION = {
  suave: ANGULOS_DIALOGO.filter(a => ['saber', 'comova', 'preguntar'].includes(a.id)),
  media: ANGULOS_DIALOGO.filter(a => ['preguntar', 'revisar', 'saber'].includes(a.id)),
  alta: ANGULOS_DIALOGO_ALTA,
};

// ═════════════════════════════════════════════════════════════════
// EL COMPROBANTE (la nota dice que ya pagó)
// ═════════════════════════════════════════════════════════════════
// No se niega ni se confirma el pago, y no se pide dinero: se pide la foto del
// comprobante para revisarlo, hoy.
export const ANGULOS_COMPROBANTE = [
  { id: 'registrar', nombre: 'Para revisar su pago', clave: /comprobante/i, claveTxt: 'la foto de su comprobante',
    ej: ['Si ya hizo su pago, me hace favor de mandarme hoy la foto de su comprobante para revisarlo',
         'Para revisar su pago, nada más me manda la foto de su comprobante el día de hoy por favor'] },
  { id: 'revisar', nombre: 'Para revisarlo hoy', clave: /comprobante/i, claveTxt: 'la foto de su comprobante',
    ej: ['Me comentó que ya hizo su pago, nada más me manda la foto de su comprobante por favor para revisarlo hoy mismo',
         'Si ya quedó su pago, me hace favor de mandarme la foto del comprobante para revisarlo el día de hoy'] },
];

// ═════════════════════════════════════════════════════════════════
// LA NOTIFICACIÓN FORMAL (documento)
// ═════════════════════════════════════════════════════════════════
// El registro de documento (título, «C.», «Presente.», «Atentamente», firma)
// sin lo que no se puede sostener: ni autoridad, ni juicio, ni plazos que no
// sean el de la oferta (SITUACIONES_V2, comentario de la notificación). La
// firma es la del gestor, sin Controla Mx (decisión de Angel).
const TITULOS_DOC = ['NOTIFICACIÓN DE ADEUDO VENCIDO', 'NOTIFICACIÓN DE CUENTA EN ATRASO', 'AVISO DE ADEUDO VENCIDO'];
export const ANGULOS_DOC = [
  { id: 'hechos', nombre: 'Los hechos', clave: /fecha|registr/i, claveTxt: 'que a la fecha no tienes registrado el pago',
    ej: ['A la fecha no tengo registrado el pago correspondiente a su cuenta.',
         'A la fecha de este aviso no aparece registrado el pago de su atraso.'] },
  { id: 'persona', nombre: 'Hay una persona para atenderle', clave: /atender|atenci[oó]n|aclaraci/i, claveTxt: 'que puede comunicarse contigo para cualquier aclaración',
    ej: ['Para cualquier aclaración, puede comunicarse directamente conmigo por este medio o a los teléfonos que aparecen al final.',
         'Cualquier duda sobre este aviso, con gusto se la aclaro por este medio o por teléfono.'] },
  { id: 'regularizar', nombre: 'La vía para regularizar', clave: /regulariz/i, claveTxt: 'que la cuenta se puede regularizar',
    ej: ['Su cuenta puede regularizarse en cuanto se cubra el pago correspondiente.',
         'Existe la posibilidad de regularizar su cuenta comunicándose directamente conmigo.'] },
  { id: 'domicilio', nombre: 'Recibirlo en su domicilio', clave: /domicilio/i, claveTxt: 'que puedes recibir el pago en su domicilio',
    ej: ['Si así lo prefiere, puedo pasar a su domicilio a recibir el pago.',
         'El pago puede recibirse en su domicilio, a la hora que me indique.'] },
];

// v461 r3 · Con el tono del chip, los renglones de la notificación por presión:
// en la prueba real los de en medio salían iguales con los tres chips (con Alta,
// «con gusto se la aclaro»). Suave: atención, la vía y el domicilio; Media: los
// cuatro; Alta: los hechos, que requiere atención hoy y el domicilio hoy.
export const ANGULOS_DOC_POR_PRESION = {
  suave: ANGULOS_DOC.filter(a => ['persona', 'regularizar', 'domicilio'].includes(a.id)),
  media: ANGULOS_DOC,
  alta: [
    ANGULOS_DOC.find(a => a.id === 'hechos'),
    { id: 'requiere', nombre: 'Requiere atención hoy', clave: /hoy|atenci[oó]n|regulariz/i, claveTxt: 'que su cuenta requiere atención el día de hoy',
      ej: ['Su cuenta requiere atención el día de hoy para regularizarse.', 'Es necesario que su cuenta quede regularizada el día de hoy.'] },
    { id: 'domhoy', nombre: 'Hoy en su domicilio', clave: /domicilio/i, claveTxt: 'que hoy puedes recibir el pago en su domicilio',
      ej: ['Hoy mismo puedo pasar a su domicilio a recibir el pago.', 'El pago puede recibirse hoy mismo en su domicilio, a la hora que me indique.'] },
  ],
};

// ═════════════════════════════════════════════════════════════════
// EL RECADO A UNA REFERENCIA
// ═════════════════════════════════════════════════════════════════
// A una persona que NO es el cliente y no debe nada: se identifica «de Banco
// Azteca» (nunca «cobranza»: vRecado), pide pasar el recado y deja la salida.
// Nada del crédito, ni cifras, ni dónde vive o trabaja (BLOQUE_REFERENCIA_V2).
// El modo sale de leerNotaRecadoIA (ia-nucleo.js).
export const ANGULOS_RECADO = [
  { id: 'localizar', nombre: 'Estoy tratando de localizarlo', modos: ['favor'], clave: /localiz/i, claveTxt: 'que estás tratando de localizar a {a}',
    ej: ['Estoy tratando de localizar a {a}, su número me aparece como referencia. Si tiene manera de comunicarse con {pron}, le pido de favor que le diga que se comunique conmigo a este número, y si no, no se preocupe',
         'Estoy tratando de localizar a {a}, su número me aparece como referencia. Si llega a hablar con {pron}, nada más le pido que le diga que se comunique conmigo a este mismo número'] },
  { id: 'sincontacto', nombre: 'No he podido comunicarme', modos: ['favor'], clave: /comunicarme|contactar/i, claveTxt: 'que no has podido comunicarte con {a}',
    ej: ['No he podido comunicarme con {a} y su número aparece como referencia. Si llega a hablar con {pron}, le pido de favor que le diga que me busque a este número, y si no tiene manera, no hay problema',
         'No he logrado comunicarme con {a}, y su número quedó como referencia. Si tiene modo, nada más le pido que le avise que se comunique conmigo a este número'] },
  { id: 'favor', nombre: 'Quería pedirle un favor', modos: ['favor'], clave: /favor/i, claveTxt: 'que le pides un favor',
    ej: ['Quería pedirle de favor que, si tiene modo, le avise a {a} que se comunique conmigo a este número, y si no tiene manera, no se preocupe',
         'Su número aparece como referencia de {a}, le pido de favor que si puede le pase mi recado de que se comunique conmigo a este número, y si no, no se preocupe'] },
  { id: 'numero', nombre: 'Su número ya no funciona', modos: ['telefono-muerto'], clave: /no\s+funciona|no\s+entra|no\s+contesta|fuera\s+de\s+servicio|no\s+he\s+podido|no\s+me\s+ha\s+sido\s+posible|no\s+est[aá]\s+disponible/i, claveTxt: 'que el número que tienes de {a} ya no funciona',
    ej: ['El número que tengo de {a} ya no funciona y el suyo aparece como referencia. Si tiene manera, le pido de favor que le avise que se comunique conmigo a este número, y si no, no se preocupe'] },
  { id: 'yaquedo', nombre: 'Quedó de avisarle', modos: ['quedo-de-avisarle'], clave: /qued[oó]|avis|oportunidad|le\s+fue\s+posible/i, claveTxt: 'que usted (la persona a quien le escribes) quedó de avisarle a {a}',
    ej: ['Usted me había dicho que le iba a avisar a {a} que se comunicara conmigo, quería saber si tuvo oportunidad de decirle, y si no, no se preocupe'] },
  { id: 'agradecer', nombre: 'Solo agradecer', modos: ['cierre'], clave: /no\s+le\s+vuelvo\s+a\s+(escribir|molestar)|ya\s+no\s+le\s+(escribo|molesto)/i, claveTxt: 'agradecerle y decirle que ya no le vuelves a escribir por esto',
    ej: ['Muchas gracias por avisarme, disculpe la molestia. Ya no le vuelvo a escribir por esto'] },
];

// ═════════════════════════════════════════════════════════════════
// LOS CIERRES
// ═════════════════════════════════════════════════════════════════
// Los suyos (rondas 3, 8, 9, 11 y 12) y otros en su misma forma. Se guardan en
// minúscula: van pegados a la última oración («…, quedo pendiente…») o aparte,
// con mayúscula, y la revisión los acepta de las dos formas. «Tarde» y «noche»
// son femeninos: «una excelente tarde», «buena noche».
export function cierres(hora, { forma = 'cobro', sit = 'visita', presion = 'media', modo = 'favor' } = {}) {
  const [un, buen, dia] = hora < 12 ? ['un', 'buen', 'día'] : hora < 19 ? ['una', 'buena', 'tarde'] : ['una', 'buena', 'noche'];
  // El recado que solo agradece (ella no trata a esa persona) no pide nada.
  if (forma === 'recado' && modo === 'cierre') return [
    { id: 'rc1', texto: `que tenga ${buen} ${dia}!` },
    { id: 'rc2', texto: `que tenga excelente ${dia}!` },
  ];
  if (forma === 'recado') return [
    { id: 'r1', texto: `se lo agradecería mucho, que tenga ${buen} ${dia}!` },
    { id: 'r2', texto: `le agradezco mucho su atención, que tenga excelente ${dia}!` },
    { id: 'r3', texto: `muchas gracias, que tenga ${buen} ${dia}!` },
  ];
  // v461 r3 · «Saber qué pasó» con Presión Alta (con el tono del chip): su respuesta es hoy.
  if (forma === 'dialogo' && presion === 'alta') return [
    { id: 'da1', texto: 'quedo pendiente de su respuesta el día de hoy.' },
    { id: 'da2', texto: `quedo al pendiente de su respuesta hoy, que tenga ${buen} ${dia}.` },
  ];
  if (forma === 'cobro' && presion === 'alta') return [
    { id: 'a1', texto: 'quedo pendiente de su respuesta el día de hoy.' },
    { id: 'a2', texto: 'quedo al pendiente de su respuesta hoy mismo.' },
    { id: 'a3', texto: `quedo pendiente de su respuesta, que tenga ${buen} ${dia}.` },
  ];
  const base = [
    { id: 'c1', texto: `quedo pendiente de su respuesta, que tenga ${un} excelente ${dia}!!` },   // suyo, ronda 11
    { id: 'c2', texto: `quedo al pendiente de su respuesta, que tenga excelente ${dia}!` },
    { id: 'c3', texto: `quedo pendiente de su respuesta, que tenga ${buen} ${dia}!` },
    { id: 'c4', texto: `quedo al pendiente, que tenga ${buen} ${dia}.` },                         // aprobado, rondas 8 y 9
    { id: 'c5', texto: `quedo pendiente de su mensaje, que tenga excelente ${dia}!` },
  ];
  // «…para pasar hoy»: el cierre de ruta que escogió en la ronda 3. Solo donde
  // hoy se pasa.
  if (forma === 'cobro' && sit === 'visita') base.push({ id: 'c6', texto: 'quedo al pendiente de su respuesta para pasar hoy.' });
  return base;
}

// ═════════════════════════════════════════════════════════════════
// LA NOTA DEL GESTOR («Detalles a saber») · v429
// ═════════════════════════════════════════════════════════════════
// Angel escribió «Mañana andaré en su zona» y el mensaje dijo «Le aviso que
// hoy me toca andar por su zona…»: el ejemplo del ángulo, letra por letra. La
// nota entraba al final y opcional («si dudas, no lo menciones»), y seis
// órdenes concretas de más arriba decían «hoy» (la situación, lo que buscas,
// la idea, el ejemplo, la clave y el cierre «para pasar hoy»). Lo concreto y
// posicional gana a una prohibición abstracta (CLAUDE.md §11): el «hoy» se
// cambia EN CÓDIGO por el día de la nota, y la nota sube y manda.
//
// Solo cuando la nota dice que el GESTOR se mueve (pasa, anda, va, está, le
// toca): «quedó de pagar el viernes» o «mañana me paga» son del cliente y no
// mueven su paso. Una cláusula con «no» no cuenta («mañana no paso»), pero
// otra sí («hoy no paso, mañana sí» → mañana).
const DIAS_NOTA = { lunes: 'lunes', martes: 'martes', miercoles: 'miércoles', jueves: 'jueves', viernes: 'viernes', sabado: 'sábado', domingo: 'domingo' };
// El gestor se mueve: «ando, paso, voy, estoy, me toca…» y, con auxiliar en
// primera persona, «puedo pasar», «voy a andar», «quedé de pasar». «Quedó de
// pasar a pagar» (el cliente) no entra: no lleva auxiliar del gestor.
// v431: «le paso el dato», «estoy esperando que conteste» y «no me regresó la
// llamada» no son tu paso (movían el día del mensaje).
const MOV_NOTA_RX = /\b(?:ando|andare|andamos|paso(?!\s+(?:el|la|su)\s+(?:dato|info\w*|saldo|monto|numero))|pasare|pasamos|voy|ire|vamos|estoy(?!\s+esperando)|estare|estaremos|me\s+toca|visito|visitare|regreso(?!\s+(?:la|el|su|mi)\s+(?:llamada|mensaje|marcada))|regresare|vuelvo|volvere|recorro|recorrere|caigo|caere|(?:puedo|podre|voy\s+a|vamos\s+a|tengo\s+que|quede\s+de|quedamos\s+de|pienso|planeo|quiero)\s+(?:pasar|andar|ir|estar|visitar|regresar|volver|caer|recorrer))\b/;
// «no paso», «no puedo pasar», «hoy no», «nunca»; «si no hay problema» no niega.
// v431: «en la mañana no está» es la franja del cliente, no el día: «la mañana
// no» no niega (salía «paso en estos días» en vez de «hoy en la tarde»). Y
// «nunca» solo con tu paso («nunca pagó» es del cliente). «Hoy no estuvo», «ayer
// no llegó» son del cliente (o ya pasaron): no dicen que hoy no pasas.
const NIEGA_NOTA_RX = /(?<!\b(?:ayer|antier)\s+)\bno\s+(?:ando|andare|paso|pasare|voy|ire|vamos|estoy|estare|me\s+toca|visito|visitare|regreso|regresare|vuelvo|volvere|caigo|caere|puedo|podre|alcanzo|llego|creo)\b|\b(?:(?<!\b(?:la|esta)\s)manana|hoy|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\s+no\b(?!\s+(?:estuvo|esta|salio|llego|contesto|contesta|pago|dio|abono|deposito|quiso|pudo|tiene|tenia|habia|abrio|(?:lo|la|le)\s+encontre))|\bnunca\s+(?:ando|paso|voy|estoy|me\s+toca|puedo|alcanzo|llego)\b/;
// El gestor NO está: «ando en Jaumave» (va dos días por semana, CLAUDE.md §0),
// de vacaciones, fuera de la ciudad. No se le dice al cliente dónde anda.
const AUSENTE_NOTA_RX = /\b(?:ando|andare|estoy|estare|voy|ire|me\s+toca)\s+(?:en|a|para|hacia|por)\s+(?:el\s+)?(?:jaumave|tula|llera|mante|xicotencatl|gonzalez|monterrey|otra\s+zona|otro\s+lado|otra\s+ruta|la\s+oficina|oficina|capacitacion|junta)\b|\bde\s+(?:vacaciones|viaje|descanso)\b|\bfuera\s+de\s+(?:la\s+ciudad|victoria)\b|\bincapacit\w*/;
// Lo que el gestor escribe de pie: «mñn», «mnn», «x la tarde», «q».
// v431: y los días cortos («el sab», «este vie», «el mier»): sin esto la
// promesa perdía su día y el mensaje decía «hoy». «dom» no (también es
// «domicilio») ni «mar» (es el mes en «22 de mar»).
// (Con LECTORES_NOTA en false, como en la v429: sin expandir.)
function notaNormal(nota) {
  return sinAcentos(String(nota || '')).replace(/\s+/g, ' ').trim()
    .replace(/\bpasado\s+(?:mnn|mnna|mnana|mn)\b/g, 'pasado manana')
    .replace(/\b(?:mnn|mnna|mnana)\b/g, 'manana')
    .replace(/\bx\b/g, 'por').replace(/\bq\b/g, 'que')
    .replace(/\b(?:lun|mie|mier|mierc|jue|juev|vie|vier|sab)\b/g, d => LECTORES_NOTA ? ({ l: 'lunes', m: 'miercoles', j: 'jueves', v: 'viernes', s: 'sabado' })[d[0]] : d);
}
/** ¿La nota habla del paso del gestor? (para no repetir en el mensaje lo que el código ya puso). */
export function notaHablaDelPaso(nota) {
  const t = notaNormal(nota);
  return MOV_NOTA_RX.test(t) || NIEGA_NOTA_RX.test(t) || AUSENTE_NOTA_RX.test(t);
}

/**
 * El día y la hora del paso del gestor según su nota, o null.
 *   diaHoy     el día de la semana de hoy («jueves»): «el jueves» dicho un jueves es hoy
 *   horaAhora  la hora de hoy (0–23): una hora de hoy que ya pasó no se dice
 * Devuelve { dia, franja, hora }:
 *   dia     'mañana' · 'pasado mañana' · 'el lunes' · 'el próximo viernes' ·
 *           'en estos días' (la nota dice que hoy no pasa) · '' (hoy)
 *   franja  'en la tarde' · 'en la mañana' · 'en la noche' · 'temprano' ·
 *           'al mediodía' · 'a las 5' · 'a las 3 y media' · 'a las 5 de la tarde'
 *   hora    los dígitos de la hora («5»), para la revisión
 * Solo cuentan las cláusulas donde el GESTOR se mueve: «le pagan el lunes,
 * mañana paso» → mañana; «trabaja en la mañana, paso en la tarde» → en la
 * tarde; «mañana le toca pagar, hoy paso» → hoy (null). Dos días en la misma
 * cláusula («el martes o el miércoles») no se escogen: sería darle a elegir.
 */
export function cuandoDeNota(nota, diaHoy = '', horaAhora = null) {
  const t = notaNormal(nota);
  if (!t) return null;
  // Sin partir «3 y media», «10:30» ni «3.30».
  const clausulas = t.split(/[,;!?\n]|[.:](?!\d)|\s(?:pero|e)\s|\sy\s(?!media\b|cuarto\b)/).map(x => x.trim()).filter(Boolean);
  const hoy = sinAcentos(diaHoy);
  const diasDe = k => {
    const out = [];
    if (/\bpasado\s+manana\b/.test(k)) out.push('pasado mañana');
    else if (/\bmanana\b/.test(k.replace(/\b(?:la|esta)\s+manana\b/g, ''))) out.push('mañana');
    for (const m of k.matchAll(/\b(?:el|este|para el|(?:el\s+)?(proximo|siguiente))\s+(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/g)) {
      out.push(m[1] ? 'el próximo ' + DIAS_NOTA[m[2]] : hoy === m[2] ? 'hoy' : 'el ' + DIAS_NOTA[m[2]]);
    }
    if (/\bhoy\b/.test(k)) out.push('hoy');
    return [...new Set(out)];
  };
  let dia = null, franja = '', hora = '', h24 = null, niega = false, diaAlt = '';
  for (const k of clausulas) {
    const ds = diasDe(k);
    if (NIEGA_NOTA_RX.test(k) || AUSENTE_NOTA_RX.test(k)) {
      // «hoy no paso», «no puedo pasar», «ando en Jaumave»: hoy no pasa.
      // «mañana no paso»: de mañana; hoy sigue igual.
      if (!ds.length || ds.includes('hoy')) niega = true;
      continue;
    }
    if (!MOV_NOTA_RX.test(k)) {
      // «hoy no paso, mañana sí»: el otro día, sin verbo, en contraste.
      if (/^(?:mejor\s+)?(?:pasado\s+manana|manana|(?:el|este)\s+\w+)(?:\s+(?:si|tambien|mejor))?$/.test(k) && ds.length === 1 && ds[0] !== 'hoy') diaAlt = diaAlt || ds[0];
      continue;
    }
    if (ds.length > 1) { dia = dia ?? 'varios'; continue; }
    if (dia === null && ds.length) dia = ds[0];
    if (!franja) {
      const h = k.match(/\b(como\s+)?a\s+la(s?)\s+(\d{1,2})(?:[:.](\d{2})|\s+y\s+(media|cuarto))?(?:\s+(?:de|en|por)\s+la\s+(manana|tarde|noche))?\b/);
      const f = k.match(/\b(?:en|por)\s+la\s+(manana|tarde|noche)\b/);
      if (h && Number(h[3]) >= 1 && Number(h[3]) <= 12) {
        const n = Number(h[3]);
        const min = h[4] ? Number(h[4]) : h[5] === 'media' ? 30 : h[5] === 'cuarto' ? 15 : 0;
        // Sin «de la tarde»: de 1 a 7 es de la tarde (nadie pasa a las 5 de la mañana).
        h24 = (h[6] === 'tarde' || h[6] === 'noche' || (!h[6] && n <= 7)) && n < 12 ? n + 12 : n;
        const per = h[6] ? ` de la ${h[6] === 'manana' ? 'mañana' : h[6]}` : '';
        franja = `${h[1] ? 'como ' : ''}a la${h[2]} ${n}${h[4] ? ':' + h[4] : h[5] ? ' y ' + h[5] : ''}${per}`;
        hora = String(n);
        // CLAUDE.md §11: de 8:00 a 21:00. Fuera, o ya pasada hoy, no se dice.
        const m = h24 * 60 + min;
        if (m < 8 * 60 || m > 21 * 60) { franja = ''; hora = ''; h24 = null; }
      } else if (f) franja = 'en la ' + (f[1] === 'manana' ? 'mañana' : f[1]);
      else if (/\btemprano\b/.test(k)) franja = 'temprano';
      else if (/\bal\s+medio\s?dia\b/.test(k)) franja = 'al mediodía';
    }
  }
  if (dia === 'varios') dia = null;
  if (dia === null && niega && diaAlt) dia = diaAlt;
  if (dia === 'hoy') dia = null;
  if (dia === null) dia = niega ? 'en estos días' : '';
  if (!dia && h24 !== null && horaAhora !== null && h24 <= horaAhora) { franja = ''; hora = ''; }
  return dia || franja ? { dia, franja, hora } : null;
}

// «hoy» → el día de la nota, en un texto del prompt (ideas, ejemplos, claves,
// el cierre «para pasar hoy»). `dia` como lo da cuandoDeNota.
// v460 r2 · `unicode` (la forma de Angel): «a el» → «al» con límites de
// palabra Unicode. Con \b de ASCII, «haría el favor» salía «haríal favor» (la
// «í» no es letra para \b). Sin él, la de siempre (el interruptor apagado =
// la v459 byte por byte).
export function enDiaDeNota(t, dia, { unicode = false } = {}) {
  if (!dia || !t) return t;
  const Dia = mayus(dia);
  const r = String(t)
    .replace(/\bel día de hoy\b/g, dia).replace(/\bEl día de hoy\b/g, Dia)
    .replace(/\bhoy mismo\b/g, dia).replace(/\bHoy mismo\b/g, Dia)
    .replace(/\bHoy\b/g, Dia).replace(/\bhoy\b/g, dia);
  return (unicode ? contraerIA(r) : r.replace(/\bde el\b/g, 'del').replace(/\ba el\b/g, 'al')).replace(/\bde en estos días\b/g, 'de estos días');
}
// «a el» → «al», «de el» → «del», con límites de palabra Unicode (los de renderRecado).
export const contraerIA = t => String(t).replace(/(?<![\p{L}\p{N}])([Dd]e) el(?![\p{L}\p{N}])/gu, '$1l').replace(/(?<![\p{L}\p{N}])([Aa]) el(?![\p{L}\p{N}])/gu, '$1l');

// Con la oferta del PAX, el «hoy» de la oferta se queda (su vigencia la da el
// PAX, CLAUDE.md §11) y solo cambia el de tu paso: «paso hoy», «pasar a su
// domicilio el día de hoy».
export function enDiaDePaso(t, dia) {
  if (!dia || !t) return t;
  return String(t).replace(/\b(paso|pasar)\b([^.,;«»]*?)\s+(?:el día de hoy|hoy mismo|hoy)\b/g, (m, v, medio) => `${v}${medio} ${dia}`);
}

// Los ejemplos para otro día: los que dicen «hoy» (ya con el día de la nota).
// Los que dicen «ando», «en este momento» o «actualmente» sin «hoy» afirman
// que andas AHORA: fuera. Si no queda ninguno, los que no dicen cuándo.
const AHORA_RX = /\bactualmente\b|\ben\s+este\s+momento\b|\bahorita\b|\b(?:ando|estoy|me\s+encuentro)\s+(?:recorriendo|trabajando|por|en)\b/i;
function ejemplosOtroDia(lista, dia) {
  if (!dia || !lista) return lista;
  const conHoy = lista.filter(e => /\bhoy\b/i.test(e));
  if (conHoy.length) return conHoy;
  const sinAhora = lista.filter(e => !AHORA_RX.test(e));
  return sinAhora.length ? sinAhora : lista;
}

// El ejemplo con el día y la hora de la nota: el «hoy» cambiado y, si no
// decía cuándo, el día (y la hora) junto al verbo de pasar («puedo pasar
// mañana en la tarde a su domicilio»); sin ese verbo, al final. Así el
// ejemplo que se copia ya lo trae (lo concreto gana: CLAUDE.md §11).
export function conCuandoEnEjemplo(e, dia, franja, { oferta = false } = {}) {
  let t = oferta ? enDiaDePaso(e, dia) : enDiaDeNota(e, dia);
  const tiene = x => !x || t.toLowerCase().includes(x);
  const verbo = /\b(paso|pasar|busco|recibo)\b/;
  // Sin verbo de pasar, con la oferta: «…, si le interesa paso mañana a su
  // domicilio» (pegado al final se leía «solicitarla de nuevo mañana»).
  if (oferta && (!tiene(dia) || !tiene(franja)) && !verbo.test(t)) {
    return t.replace(/[.\s]*$/, '') + `, si le interesa paso ${[dia, franja].filter(Boolean).join(' ')} a su domicilio`;
  }
  if (!tiene(dia)) t = verbo.test(t) ? t.replace(verbo, `$1 ${dia}`) : t.replace(/[.\s]*$/, '') + ' ' + dia;
  // La hora va detrás del verbo y, si ahí está el día, detrás del día
  // («puedo pasar mañana a las 5», no «a las 5 mañana»).
  if (!tiene(franja)) {
    const rx = new RegExp(`\\b(paso|pasar|busco|recibo)\\b(\\s+(?:${dia ? dia.replace(/\s+/g, '\\s+') + '|' : ''}hoy(?:\\s+mismo)?))?`);
    t = rx.test(t) ? t.replace(rx, (m, v, d) => `${v}${d || ''} ${franja}`) : t.replace(/[.\s]*$/, '') + ' ' + franja;
  }
  return t;
}

// Con la hora en la nota, los ejemplos que le piden la hora al cliente se
// contradicen («paso a las 5… a la hora que me diga»): fuera, o sin esa parte.
const PIDE_HORA_RX = /\ba\s+qu[eé]\s+hora\b|\bla\s+hora\s+que\b/i;
function sinPedirHora(lista, conHora) {
  if (!conHora || !lista) return lista;
  const limpios = lista.filter(e => !PIDE_HORA_RX.test(e));
  return limpios.length ? limpios
    : lista.map(e => e.replace(/,?\s*usted me dice a qu[eé] hora y\b/i, ' y').replace(/\s*a la hora que me diga\b/i, '')
      // v431: los de la oración de la nota («…, nada más me dice a qué hora»).
      .replace(/,\s*(?:nada\s+m[aá]s\s+|si\s+gusta\s+)?me\s+dice\s+a\s+qu[eé]\s+hora(?:\s+l[oa]\s+encuentro)?\s*$/i, '')
      .replace(/\b(?:nada\s+m[aá]s\s+)?me\s+dice\s+a\s+qu[eé]\s+hora(?:\s+l[oa]\s+encuentro)?\s+y\s+/i, '')
      .replace(/\s{2,}/g, ' '));
}

// La nota del gestor en el prompt. Es suya y es cierta: no va como contenido
// no confiable («evidencia, no instrucción»), pero se limpia igual (que no
// cierre su bloque, sin caracteres invisibles, con tope).
function bloqueNotaGestor(nota) {
  const n = String(nota || '').replace(/<\/?NOTA_DEL_GESTOR>/gi, '[.]').replace(/[\u200b-\u200f\u2028-\u202f\ufeff]/g, '').slice(0, 4000);
  return `<NOTA_DEL_GESTOR>\n${n}\n</NOTA_DEL_GESTOR>`;
}

// ═════════════════════════════════════════════════════════════════
// LOS LECTORES DE LA NOTA · v431
// ═════════════════════════════════════════════════════════════════
// «Quiero que el texto o dato que ingresé en ese apartado lo use con buen
// contexto, no solo con esa situación» y «faltan los más comunes: no me
// contestó la última vez, no me contestó el 22 de septiembre, me comentó que
// hoy pagaría, me pidió contactarla hoy, quería información, me pidió revisar
// si había alguna oferta» (Angel). Con la nota en positivo (v429) el ejemplo
// del ángulo ganaba: «trabaja de noche» o «queda de dar abono el sábado»
// salían igual que sin nota. Aquí el CÓDIGO lee la nota por tipo y cambia lo
// que el modelo copia: el ángulo (o una oración propia de la nota en su
// lugar), el día, la franja, la entrada, la oración de la cuenta, el trato, el
// monto y lo que la revisión prohíbe. Lo que se resuelve aquí no se le enseña
// al modelo (no lo puede recitar); lo que ningún lector reconoce entra como en
// la v429. Las reglas leen la nota sin acentos, como MOLESTO_RX.
// LECTORES_NOTA en false: la nota entra entera, como en la v429.
export const LECTORES_NOTA = true;

const IDX_DIA = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 };
const DIA_TXT_RX = '(lunes|martes|miercoles|jueves|viernes|sabado|domingo)';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
// Fin de palabra que sí ve los acentos: sin la bandera `u`, «\b» después de
// «á» no casa («su papá que…» pasaba la revisión).
const FIN = '(?![A-Za-z0-9_\\u00C0-\\u017F])';
// «Hoy ando trabajando por su zona» es el gestor (lo enseña el ángulo
// «parcial»): no es el trabajo del cliente.
const TRABAJ_CLIENTE = '(?<!\\b(?:ando|estoy|andar|estar|voy\\s+a\\s+(?:andar|estar))\\s)\\btrabaj\\w*';
// Una palabra de la nota (sin acentos) como regex de la revisión: con o sin acentos.
const palabraRx = w => '\\b' + sinAcentos(w).replace(/[aeiou]/g, v => ({ a: '[aá]', e: '[eé]', i: '[ií]', o: '[oó]', u: '[uú]' })[v]).replace(/n/g, '[nñ]') + FIN;

// ── Lo que le pasa (no se le dice: cambia el ángulo y el tono) ──
// Le cuesta pagar. «batallozo» (su calidad de pago) no es esto: solo «batallando».
const L_ECONOMICA = /\bsin\s+(?:trabajo|chamba|empleo|jale|dinero|lana)\b|\bdesemplead\w*|\b(?:lo|la)\s+(?:corrieron|despidieron|liquidaron|recortaron)\b|\bbajaron\s+(?:las\s+horas|el\s+sueldo|los\s+dias|el\s+trabajo|el\s+pago)\b|\bno\s+(?:tiene|hay|le\s+dan)\s+(?:trabajo|chamba|jale)\b|\bno\s+le\s+alcanza\b|\bno\s+le\s+alcanzo\b(?!\s+a\s)|\banda\s+(?:mal|corto|apretad\w*|batallando)\b|\bbatallando\b|\bno\s+tiene\s+(?:dinero|lana|para\s+pagar|con\s+que)\b|\bno\s+(?:puede|podra|va\s+a\s+poder)\s+(?:pagar|dar|abonar)\b|\bcerraron\s+(?:la|el|su)\b|\bquebr\w*/;
// Lo personal delicado (duelo, salud, embarazo, separación, cárcel).
const L_DELICADO = /\bfallec\w*|\bmurio\b|\bvelorio\b|\bfuneral\w*|\bluto\b|\bembarazad\w*|\bse\s+alivia\b|\bdio\s+a\s+luz\b|\bacaba\s+de\s+tener\b|\bbebe\b|\bopera(?:ron|cion|do|da)\b|\bcirugia\b|\bhospital\w*|\binternad\w*|\brecuperacion\b|\benferm\w*|\bcancer\b|\bdiabet\w*|\baccidente\b|\bconvalec\w*|\bdivorci\w*|\bse\s+separ\w*|\bpreso\b|\bcarcel\b|\bdetenid[oa]\b/;
const L_EMBARAZO = /\bembarazad|\bse\s+alivia\b|\bdio\s+a\s+luz\b|\bacaba\s+de\s+tener\b|\bbebe\b/;
// Otra persona: quién contesta, de quién es el número, con quién vive.
const PARIENTES = 'esposa|esposo|marido|hija|hijo|hijos|hijas|mama|papa|madre|padre|suegra|suegro|hermana|hermano|nuera|yerno|nieta|nieto|cunada|cunado|pareja|novia|novio|vecina|vecino|familia|abuela|abuelo|tia|tio|sobrina|sobrino|prima|primo|compadre|comadre';
// (v431, revisión: «esposa dice que hoy paga», sin «su», también es otra persona.)
// (v431, revisión 2: otra persona sin parentesco: «contestó una señora», «su señora
// dijo…», «un muchacho», «alguien más». «Es una señora mayor» es la clienta: no.
// «La señora» a secas tampoco: puede ser ella. Sin captura: no se prohíbe «señora».)
// (r3: «la que contestó», «el que contestó», «quien contestó», «contestó otra»:
// en pasado también es otra persona. «No contestó otra vez», no.)
const OTRA_PERSONA = 'se[nñ]ora|sra|se[nñ]or|sr|se[nñ]orita|srita|muchach[oa]|chav[oa]|chamac[oa]|joven|ni[nñ][oa]|persona|hombre|mujer';
// (r4: «su vieja», «su chamaco», «su jefa», «su amá», «un familiar», «el muchacho»,
// «la señora / la persona que contestó», «contestó el muchacho»: otra persona.)
const OTRA_PERSONA_R4 = 'viej[oa]|jefa|ama|apa|ma|pariente|familiar|due[nñ][oa]';
const L_TERCEROS = new RegExp(`\\b(?:su|la|el|sus|una|un|los|las)\\s+(${PARIENTES})\\b|\\bsu\\s+(mujer)\\b|^(${PARIENTES})\\b|\\bel\\s+numero\\s+es\\s+de\\b|\\b(?:(?:la|el)\\s+que|quien)\\s+(?:me\\s+|le\\s+)?(?:contest|atend|respond)\\w*|\\bcontest\\w*\\s+otr[oa]\\b(?!\\s+vez\\b)`
  + `|(?<!\\b(?:es|era|sea)\\s)\\b(?:una?|otr[oa])\\s+(?:${OTRA_PERSONA})\\b|\\bsu\\s+(?:se[nñ]ora|se[nñ]or|chav[oa])\\b|\\balguien\\s+mas\\b|\\b(?:contest|atendi|respondi)\\w*\\s+alguien\\b|\\balguien\\s+(?:contest|atendi|respondi)\\w*`
  + `|\\b(?:la|el|una?)\\s+(?:${OTRA_PERSONA}|${OTRA_PERSONA_R4})\\s+que\\s+(?:me\\s+|le\\s+|lo\\s+|la\\s+)?(?:contest|atend|respond|abri|sali|recibi)\\w*`
  + `|\\bsu\\s+(?:${OTRA_PERSONA})\\b|\\b(?:su|sus|el|la|un|una)\\s+(?:${OTRA_PERSONA_R4})\\b|\\b(?:el|la)\\s+(?:muchach[oa]|chav[oa]|chamac[oa]|ni[nñ][oa])\\b`
  + `|\\bcontest\\w*\\s+(?:el|la)\\s+(?:joven|persona|hombre|mujer)\\b|\\b(?:el|la)\\s+de\\s+la\\s+casa\\b`);
// «La prima» de su trabajo (vacacional, la que le dieron, «con la prima») no es su
// prima: no aparta lo que dijo él (sí se queda como «terceros»: no se menciona).
// (Revisión 3: «con la prima» solo junto a pagar: «hablé con la prima, dice que
// el sábado paga» o «estaba con la prima» es su prima, y lo que dijo no es de él.)
const PRIMA_BONO = /\b(?:la|su)\s+prima\s+(?:vacacional|dominical|de\s+antiguedad)\b|\b(?:dieron|dan|den|da|dara|daran|dar|pagan|paguen|cobr\w*|recib\w*|sale|salga|salio|llega|llegue|llego)\s+(?:la|su)\s+prima\b|\b(?:pag|abon|complet|junt|liquid|deposit)\w*\s+(?:\w+\s+){0,2}con\s+la\s+prima\b|\bcon\s+la\s+prima\s+(?:\w+\s+){0,2}(?:pag|abon|complet|junt|liquid|deposit)\w*|(?<!\bes\s)\bde\s+la\s+prima\b/g;
// (r5: también el aval, el fiador, la referencia, el obligado, su jefe, el patrón,
// la encargada, su compañero, su amigo, su carnal, su jefita, su hermanito, sus
// papás, su ex, la de enfrente, la señora de al lado, y el verbo en plural sin
// sujeto —«me dijeron», «dicen», «comentaron»—: otra persona. Solo aparta lo que
// se dijo (no lo vuelve «terceros» ni lo prohíbe). «La referencia» del pago
// —«le mandé la referencia», «la referencia de pago»— no es una persona.)
const L_TERCEROS_R5 = new RegExp(`\\b(?:el|la|su|sus|un|una|los|las|al|a\\s+la)\\s+(?:aval(?:es)?|fiador\\w*|referencias?|ref|obligad[oa]s?|coacreditad[oa]s?|jef[ea]s?|jefit[oa]s?|patr[oó]n\\w*|encargad[oa]s?|compa|compa[nñ]er[oa]s?|amig[oa]s?|amiguit[oa]s?|carnal\\w*|caser[oa]s?|inquilin[oa]s?|ex`
  + `|herman[oa]s|herman(?:it|cit)[oa]s?|abuelit[oa]s?|abuel[oa]s|hijit[oa]s?|mamita|mami|mam[aá]s|papito|papi|pap[aá]s|suegrit[oa]s?|t[ií][oa]s|prim[oa]s|primit[oa]s?|sobrin[oa]s|niet[oa]s|cu[nñ]ad[oa]s|concu[nñ]\\w*|ahijad[oa]s?|padrin\\w*|madrin\\w*|hijastr[oa]s?|madrastra|padrastro|viejit[oa]s?|chic[oa]s?|comadrit[ao]s?|compadrit[oa]s?)\\b`
  + `|\\b(?:la|el)\\s+(?:(?:se[nñ]ora|sra|se[nñ]or|sr|muchach[oa]|chav[oa])\\s+)?del?\\s+(?:enfrente|al\\s+lado|junto|la\\s+tienda|la\\s+esquina|atras|arriba|abajo)\\b|\\b(?:la|el)\\s+(?:se[nñ]ora|sra|se[nñ]or|sr)\\s+de\\s+la\\s+casa\\b`
  + `|\\b(?:dijeron|dicen|comentaron|comentan|avisaron|contestaron|informaron|quedaron|prometieron|aseguraron|pidieron|piden|quieren)\\b`);
const REF_DE_PAGO = /\b(?:mande|pase|di|envie|comparti|mandarle|pasarle|darle|enviarle|le\s+mando|le\s+paso)\s+(?:la\s+|su\s+|el\s+numero\s+de\s+)?referencias?\b|\breferencias?\s+(?:de\s+pago|bancaria|para)\b/g;
// (r5: un nombre que contesta, habla o dice —«contestó Rosy», «habló Juan», «según
// doña Lupe», «Juan dice que…»— es otra persona si no es el del cliente. Una
// palabra que no se conoce cae del lado seguro: la cláusula va como texto, como en
// la v429. «Contestó molesto», «habló con él», «salió a trabajar», no.)
const NO_NOMBRE = new Set(('tampoco jamas siquiera el ella ellas ellos la las lo los le les me nos te se y e o que q de del con en a al por para pero mas muy si no ni sin ya hoy ayer antier anoche '
  + 'manana bien mal luego rapido normal todo toda otra otro nadie nada tambien despues ahora ahorita orita siempre nomas solo nunca mejor apenas casi creo como cuando '
  + 'porque xq pq pues entonces rato ratito todavia aun vez mismo misma asi eso esto esa ese hasta finalmente igual primero antes enseguida pronto temprano tarde noche '
  + 'cliente clienta titular deudor senor senora sr sra don dona usted amable enojado enojada molesto molesta tranquilo tranquila grosero grosera cortante feo directo '
  + 'personalmente dijo dice el tu yo mi su sus un una aqui ahi alla lunes martes miercoles jueves viernes sabado domingo semana mes quincena mensaje mensajes msj '
  + 'whats whatsapp wats telefono cel celular llamada llamadas numero puerta timbre personal ok okey sale bueno buena buenas casa domicilio dia todos mis trabajar trabajo '
  + 'preocupado preocupada apenado apenada nervioso nerviosa triste').split(' '));
const NOMBRE_TRAS = /(?<!\b(?:no|ni|nunca|sin)\s+(?:(?:me|le|nos|lo|la)\s+)?(?:h?a\s+)?)(?<!\b(?:me|le|lo|la|te|se|nos|les)\s)\b(?:contest\w*|habl\w*\s+con|hablo|me\s+(?:atendi|abri)\w*|sali\w*|segun|recado\s+con)\s+(?:(?:don|dona|la|el)\s+)?(?:(?:sr|sra|srita|senor|senora|senorita|lic|licenciad[oa])\s+)?([a-z]+)\b/g;
const NOMBRE_DICE = /^(?:(?:don|dona|la|el)\s+)?(?:(?:sr|sra|srita|senor|senora|senorita|lic|licenciad[oa])\s+)?([a-z]+)\s+(?:(?:me\s+)?(?:dice|dijo|comento|comenta|aviso|quedo|prometio|aseguro|pidio|pide|quiere|queria|quiso|necesita|pregunto|pregunta|contesto|mando|escribio|marco|hablo)|le\s+(?:dijo|dice|comento|pidio|pregunto))\b/;
function nombreAjeno(k, nombres) {
  const ws = [...k.matchAll(NOMBRE_TRAS)].map(m => m[1]).concat((k.match(NOMBRE_DICE) || []).slice(1));
  return ws.some(w => w.length > 2 && !NO_NOMBRE.has(w) && !nombres.has(w) && !/mente$/.test(w)
    && !/^(?:contest|habl|dij|dic|coment|avis|qued|promet|asegur|pidi|quier|pregunt|sali|atend|abri)/.test(w));
}
const terceroEn = k => k.replace(PRIMA_BONO, ' ').match(L_TERCEROS);
const terceroR5 = (k, nombres) => L_TERCEROS_R5.test(k.replace(REF_DE_PAGO, ' ')) || nombreAjeno(k, nombres);
// La otra persona contesta o habla («contesta su esposa», «el número es de la
// hija», «su mamá dijo…»): lo que dice la nota pudo decirlo ella, en cualquier
// cláusula. «Vive con su mamá», «su hijo le va a ayudar» o «falleció su mamá»
// no: lo que el titular dijo en otra cláusula sigue siendo suyo.
// (r4: y la que sale, abre o recibe: «no estaba, salió su esposa, que el lunes paga».)
const L_HABLA_TERCERO = /\bsali\w*|\babri\w*|\brecibi\w*|\basom\w*|\b(?:estaba|estuvo|se\s+encontraba)\s+(?:su|sus|la|el|una?)\b|\bcontest\w*|\batend\w*|\brespond\w*|\bdij\w*|\bdice\b|\bdicen\b|\bcoment\w*|\bpidi\w*|\bpiden?\b|\bqued\w*|\bpregunt\w*|\bhabl\w*|\bplatic\w*|\brecado\b|\bavis\w*|\bllam\w*|\bmarc\w*|\bmarqu\w*|\bquier\w*|\bqueri\w*|\bnumero\b|\btelefono\b|\bcelular\b|\bwhats\w*|\bmensaje\w*|\bpromet\w*|\bconfirm\w*/;
// La cláusula que sigue a la otra persona y empieza con «ella» o con lo que
// dijo, sin sujeto («vive con su mamá, ella dice…», «…, dijo que…»): de ella.
const SIGUE_TERCERO = /^(?:ella|ellas|ellos|dij\w*|dice|dicen|coment\w*|pidi\w*|pide|qued\w*|pregunt\w*|avis\w*|que)\b/;
const SALIDA_TERCERO = '\\b(?:espos[ao]s?|marido|hij[oa]s?|mam[aá]|pap[aá]|madre|padre|herman[oa]s?|suegr[oa]s?|cuñad[oa]s?|cunad[oa]s?|nuera|yerno|niet[oa]s?|novi[oa]|pareja|vecin[oa]s?|familia\\w*|abuel[oa]s?|t[ií][oa]s?|sobrin[oa]s?|prim[oa]s?|compadre|comadre|quien\\s+(?:le\\s+)?contest\\w*|recado|d[ií]gale|le\\s+encargo)' + FIN;
// Un lugar que no es su domicilio: el abono se recibe solo ahí (CLAUDE.md §11).
const LUGARES = 'mercado|puesto|tianguis|maquila|maquiladora|fabrica|planta|taller|tienda|negocio|local|oficina|escuela|rancho|obra|trabajo|chamba|empresa|cantina|abarrotes|carniceria|tortilleria|clinica|hospital|iglesia|changarro';
const L_LUGAR = new RegExp(`\\b(${LUGARES})\\b`, 'g');
// Está EN ese lugar («vende en el mercado», «en su puesto»): la parte del día
// que va con él, o con «ahí», es la de ese lugar, no la de su domicilio.
// («Llega en la tarde del trabajo» sí es su casa.)
const L_EN_LUGAR = new RegExp(`\\ben\\s+(?:(?:el|la|los|las|su|sus|un|una)\\s+)?(?:${LUGARES})\\b`);
// Su horario: cuándo no está («trabaja de noche»).
const L_TURNO = /\btrabaja\s+(?:de|en\s+la|por\s+la|en\s+las)\s+(?:noche|noches|manana|mananas|tarde|tardes|madrugada)\b|\bturno\s+de\s+(?:noche|manana|tarde)\b|\bduerme\s+(?:en\s+el\s+dia|de\s+dia|en\s+la\s+manana)\b|\bno\s+esta\s+en\s+(?:el\s+)?dia\b|\bvelador\b/;
// La parte del día en que sí está: «mejor en la tarde», «en la mañana no está».
// «No está en la mañana» y «en la mañana no está» son la misma: la otra franja.
const L_FRANJA = /\b(?:no|nunca)\s+(?:esta|lo\s+encuentro|la\s+encuentro|contesta)\s+(?:en|por)\s+la\s+(manana|tarde|noche)\b|\b(?:mejor|solo|nada\s+mas|nomas|si\s+esta|esta|lo\s+encuentro|la\s+encuentro|llega)\s+(?:en|por|a)\s+la\s+(manana|tarde|noche)\b|\b(?:en|por)\s+la\s+(manana|tarde|noche)\s+no\s+(?:esta|lo\s+encuentro|la\s+encuentro|contesta)\b/;
// (Revisión 3: «solo los sábados» necesita el «está»: «solo los sábados va a la
// iglesia», «nomás los sábados le pagan», «nomás los domingos está su esposo» no
// dicen cuándo está él en su casa.)
const L_FINDE = /\bfines?\s+de\s+semana\b|\bsabados?\s+y\s+domingos?\b|\bentre\s+semana\s+no\b|\b(?:solo|nomas|nada\s+mas)\s+(?:esta|lo\s+encuentro|la\s+encuentro)\s+(?:los\s+)?(sabado|domingo)s?\b|\b(?:solo|nomas|nada\s+mas)\s+(?:los\s+)?(sabado|domingo)s?\s+(?:esta|lo\s+encuentro|la\s+encuentro)\b(?!\s+(?:su|el|la|los|las|un|una)\b)/;
// «Los fines de semana no está», «trabaja los fines de semana»: al revés; va como texto.
const L_FINDE_NO = /\bno\s+(?:esta|lo\s+encuentro|la\s+encuentro)\b|\btrabaja\b|\bse\s+va\b/;
// Cuándo cobra él («cobra la quincena el 15», «le pagan los viernes»).
const L_INGRESO = /\b(?:cobra|le\s+pagan|recibe\s+su\s+(?:pago|sueldo|quincena|pension)|le\s+depositan|sale\s+su\s+(?:pago|quincena|raya)|le\s+dan\s+(?:la\s+)?raya|le\s+cae\s+(?:su\s+)?(?:pago|quincena|dinero))\b|\bquincena\b/;
// El buen trato con él (actitud, historial). «No ha cumplido» no es esto.
// («No siempre cumple», «no es buen cliente», «poco cumplido»: no.)
const L_BUENA = /(?<!\b(?:no|nunca|poco|ya\s+no)\s+(?:es\s+|era\s+|h?a\s+(?:sido\s+)?|muy\s+)?)\b(?:siempre\s+(?:cumple|paga|ha\s+cumplido|ha\s+pagado|contesta)\b|buen(?:a)?\s+(?:cliente|paga|persona|pagador\w*|gente)\b|cumplid[oa]s?\b|puntual\w*|nunca\s+(?:falla|se\s+atrasa|ha\s+fallado)\b|muy\s+amable\b|buena\s+onda\b)/;
// La nota dice lo contrario («siempre paga tarde», «siempre paga, pero a
// fuerzas», «buena gente pero no paga», «cumplido a medias»): no es buen
// cliente; va como texto. Se mira en toda la nota («pero» parte la cláusula).
// («Siempre paga en la tarde», «nunca falla» y «esta semana no pagó», sí lo son.
// «Antes era buen cliente», «era muy cumplido»: ya no lo es.)
const L_BUENA_NO = /\b(?:paga|cumple|abona|contesta|cumplid[oa]s?|puntual\w*)(?:[\s,]+(?:pero|aunque|ya|muy|bien|siempre|nomas|solo))*[\s,]+(?:tarde\b|atrasad\w*|con\s+(?:retraso|atraso)\b|a\s+(?:la\s+)?fuerzas?\b|hasta\s+que\b|a\s+medias\b|cuando\s+quiere\b|se\s+atrasa\b|hay\s+que\s+(?:insistir|estar)\w*)|\b(?:puntual\w*|cumplid[oa]s?)\s+(?:nunca|jamas)\b(?!\s+(?:falla|se\s+atrasa|ha\s+fallado))|\b(?:no|nunca|jamas)\s+(?:paga|cumple|abona)\b|\b(?:antes\s+)?(?:era|fue|solia\s+ser)\s+(?:muy\s+)?(?:buen|cumplid|puntual)|\bantes\s+(?:pagaba|cumplia|abonaba|era)\b/;
// Ya dio algo antes, con cifra: ya hubo trato; la cifra no se usa (§11).
const L_PREVIO = /\b(?:dio|abono|pago|deposito|mando|entrego|dejo)\s+(?:\$\s*)?\d[\d,.]*/;

// ── Lo que él dijo o pidió (se le puede decir: tiene su oración) ──
// Una promesa: quién lo dijo y pagar en futuro o condicional («me comentó que
// hoy pagaría», «queda de dar abono el sábado», «mañana me paga»). Lo pasado
// («pagó», «ya pagó») es notaDiceYaPago y no llega aquí.
const COMPROMISO = '(?:queda|quedo|quedamos|dijo|dice|comento|comenta|menciono|aviso|avisa|prometio|promete|ofrecio|ofrece|piensa|planea|va\\s+a|iba\\s+a|se\\s+comprometio|se\\s+compromete)';
// («quedó de pagarme hoy»: el infinitivo con su pronombre.)
// («pagarle a coppel», «pagarle a la tanda»: le paga a otro. El «le» cuenta
// solo sin «a <alguien>» detrás, o con Elektra, el banco, su cuenta o una hora.)
const LE_A_OTRO = '(?!\\s+(?:primero\\s+)?a\\s+(?!(?:la\\s+|el\\s+|su\\s+)?(?:elektra|banco|azteca|tienda|sucursal|oxxo|ventanilla|cuenta|credito|usted|mi|las|una|mas|fin|partir|medio\\w*|primera)\\b))';
const PAGA_FUERTE = `(?:(?:pagar|abonar|depositar|transferir)(?:me|le${LE_A_OTRO})?|paga|pagaria|pagara|pagare|abona|abonaria|abonara|deposita|depositaria|depositara|transfiere|transferiria|transferira)`;
// («tenía algo que hacer» es una excusa, no un abono.)
const OBJ_PAGO = '(?:(?:su|un|el|algun|una)\\s+)?(?:abono|pago|deposito|parcial|dinero|algo(?!\\s+que\\b)|parte)';
// «quedó de dar 200 el viernes», «el viernes da $300»: la cifra, seguida de
// pesos, un cuándo o nada («dar 2 vueltas», «da 20 días» no son pago).
// (Revisión 3: «de», «para» y «a» sueltos no: «da 500 de la tanda», «tiene que
// dar 2000 de luz», «deja 200 de enganche en coppel» le paga a otro.)
const PAGO_A_OTRO = '(?:tanda|renta|luz|agua|gas|colegiatura|coppel|famsa|enganche|predial|mensualidad)';
const CIFRA_PAGO = '\\$?\\s*\\d[\\d,.]*(?=\\s*(?:pesos|varos)\\b|\\s*$|\\s*[,.]|\\s+(?:el|este|hoy|manana|en|al|y|pero|mas)\\b|\\s+a\\s+las?\\b|\\s+para\\s+(?:el|este|hoy|manana)\\b|\\s+de\\s+(?:su\\s+)?(?:abono|pago)\\b)(?![^,.;]*\\b' + PAGO_A_OTRO + '\\b)';
const PAGA_DEBIL = `(?:(?:dar|da|daria|dara|mandar|manda|mandaria|mandara|traer|trae|traeria|traera|dejar|deja|dejaria|dejara|tener|tiene|tendria|tendra|juntar|junta)(?:le|me)?\\s+${OBJ_PAGO}|(?:dar|da|daria|dara|mandar|manda|mandaria|mandara|dejar|deja|dejaria|dejara|juntar|junta)(?:le|me)?\\s+${CIFRA_PAGO})`;
const L_PROMESA = new RegExp(`\\b${COMPROMISO}\\b.*\\b(?:${PAGA_FUERTE}|${PAGA_DEBIL})\\b|\\bme\\s+(?:paga|pagaria|pagara|deposita|depositaria|abona|abonaria|transfiere|da\\s+(?:${OBJ_PAGO}|${CIFRA_PAGO}))\\b|\\b(?:hoy|manana|el\\s+${DIA_TXT_RX})\\s+(?:paga|pagaria|abona|abonaria|deposita|depositaria|da\\s+(?:${OBJ_PAGO}|${CIFRA_PAGO}))\\b`);
// «me dijo que hoy me pagaba»: el imperfecto cuenta solo con un día concreto
// y sin hábito («dijo que pagaba los viernes» no es promesa).
const PAGA_IMP = `(?:pagaba|abonaba|depositaba|transferia|(?:daba|mandaba|traia|dejaba|tenia)(?:le|me)?\\s+${OBJ_PAGO})`;
// …o en presente: «, nada», «y todavía nada», «todavía no paga», «sigue sin pagar».
const L_SIGUE_SIN = /^(?:(?:todavia|aun|hasta\s+(?:ahorita|ahora))\s+)?nada(?:\s+(?:todavia|aun))?$|\b(?:todavia|aun)\s+no\s+(?:(?:me|le|nos)\s+)?(?:paga|abona|deposita|da\s+nada)\b|\bsigue\s+sin\s+(?:pagar|abonar|depositar|dar)\b/;
const L_PROMESA_IMP = new RegExp(`\\b${COMPROMISO}\\b.*\\b${PAGA_IMP}\\b`);
const DIA_CONCRETO = new RegExp(`\\bhoy\\b|(?<!\\bla\\s)\\bmanana\\b|\\b(?:el|este|para\\s+el)\\s+(?:${DIA_TXT_RX}|\\d{1,2})\\b`);
const HABITO = new RegExp(`\\blos\\s+${DIA_TXT_RX}s?\\b|\\bcada\\b|\\bsiempre\\b|\\bdiario\\b`);
// «paga hoy», «hoy en la tarde paga»: el verbo primero, sin quién lo dijo.
const L_PROMESA_CORTA = new RegExp(`^(?:(?:me|le)\\s+)?(?:paga|pagara|pagaria|abona|abonara|abonaria|deposita|depositara|depositaria|transfiere)\\s+(?:hoy|manana|el\\s+${DIA_TXT_RX})\\b|\\b(?:hoy|manana)\\s+(?:en|por)\\s+la\\s+(?:manana|tarde|noche)\\s+(?:me\\s+)?(?:paga|abona|deposita)\\b`);
// En presente es por venir: «dice/dijo que paga el sábado», «va a pagar», «mañana paga».
// (Con lo mismo que lee esPromesa: la cifra, «el sábado da 300», y «quiere pagar».)
const PROMESA_PRESENTE = new RegExp(`\\b(?:dice|dijo|comenta|comento|menciono|avisa|aviso|promete|prometio)\\s+que\\b.*\\b(?:(?:me|le)\\s+)?(?:paga|abona|deposita|transfiere|da\\s+(?:${OBJ_PAGO}|${CIFRA_PAGO}))\\b|\\b(?:va\\s+a|quiere)\\s+(?:pagar|abonar|depositar|transferir|dar)\\b|\\b(?:hoy|manana|el\\s+${DIA_TXT_RX})\\s+(?:(?:me|le)\\s+)?(?:paga|abona|deposita|da\\s+(?:${OBJ_PAGO}|${CIFRA_PAGO}))\\b`);
// «el viernes le pagan y abona», «hoy cobra y me paga»: lo que paga con su cobro también es promesa.
const PAGA_SOLO = `(?:(?:me|le)\\s+)?(?:paga|pagara|pagaria|abona|abonara|abonaria|deposita|depositara|depositaria|transfiere|(?:da|dara|daria|manda|mandara|deja|dejara|trae|traera)\\s+${OBJ_PAGO})\\b`;
// (Revisión 3: «cobra la quincena y paga la tanda», «le pagan el sábado y paga
// la luz», «cobra el 15 y paga a coppel»: le paga a otro; no es su abono.)
const PAGA_SOLO_NUESTRO = PAGA_SOLO + `(?!\\s+(?:la|el|los|las|a|al|su|sus)\\s+(?!(?:abono|pago|parcial|elektra|banco|azteca|oxxo|sucursal|tienda|cuenta|${DIA_TXT_RX})\\b|\\d)\\w)(?![^,.;]*\\b${PAGO_A_OTRO}\\b)`;
const L_COBRA_Y_PAGA = new RegExp(`(?:${L_INGRESO.source}).*\\sy\\s+${PAGA_SOLO_NUESTRO}`);
// «quiere pagar 200 el lunes»: con un día concreto y sin hábito. «dijo que el
// viernes», «quedó para el viernes»: la cláusula acaba en el día.
const L_PROMESA_QUIERE = new RegExp(`\\bquiere\\s+(?:${PAGA_FUERTE}|${PAGA_DEBIL})\\b`);
const L_PROMESA_ELIP = new RegExp(`^(?:me\\s+)?(?:dijo|dice|comento|quedo|queda|quedamos)\\s+(?:que\\s+|para\\s+|en\\s+)?(?:hasta\\s+)?(?:(?:el|este)\\s+${DIA_TXT_RX}|pasado\\s+manana|manana)$`);
// (Revisión 3: «le pregunté cuándo le dan de alta / cuándo le pagan / cuándo
// regresa, dijo que el lunes» contesta otra pregunta: lo elíptico solo es abono
// si lo de antes no pregunta por otra cosa. Y «quiere pagar el sábado si le
// quitan intereses» no es promesa: la condición se perdía del prompt.)
const ELIP_DE_OTRA = p => !!p && /\bpregunt\w*|\bcuando\b/.test(p)
  && (!/\b(?:paga|pagar|pagaria|pagara|abona|abonar|deposita|depositar|abono|pago)\b/.test(p) || L_INGRESO.test(p));
const CONDICION = /\bsi\s+(?:le|me|lo|la|se|hay)\b/;
// (r4: la misma nota deshace lo que dijo o pidió —«siempre no», «ya no va a
// poder», «luego dijo que no», «se arrepintió», «ya no quiere»— o lo condiciona
// —«si le prestan», «a ver si junta», «va a tratar de»—: ni «Como me comentó» ni
// «Como me pidió». Va como texto. «No quiere que pase» u «hoy no puede» (con su
// día) no deshacen.)
const DESHACE = /\b(?:ya\s+)?no\s+(?:(?:lo|la|le|se|me)\s+)?va\s+a\s+(?:poder|alcanzar|pagar|abonar|dar|depositar|estar)\b|\bya\s+no\s+(?:puede|podra|pudo|quiere|quiso|va|le\s+alcanza|tiene)\b|^(?:y\s+)?(?:ya\s+)?no\s+(?:puede|podra|quiere|quiso)$|\b(?:dice|dijo)\s+que\s+(?:ya\s+)?no\s+(?:puede|podra|va\s+a\s+poder)\s*$|\bsiempre\s+no\b|\bmejor\s+no\b|^(?:y\s+)?(?:ya\s+)+no$|\bse\s+(?:arrepinti\w*|retract\w*|echo\s+(?:para|pa)\s+atras)|\bcancel\w*|\b(?:luego|despues|al\s+final|ahora)\s+(?:me\s+)?dij\w*\s+que\s+(?:siempre\s+)?no\b|^(?:me\s+)?dij\w*\s+que\s+(?:siempre\s+)?no$/;
const CONDICION_PROMESA = /\bsi\s+(?:le|me|lo|la|se|hay|consigue|junta|cobra|completa|sale)\b|\bsiempre\s+y\s+cuando\b|\ba\s+ver\s+si\b|\b(?:va|iba)\s+a\s+(?:ver|tratar|intentar)\b|\b(?:trata|tratar|intenta|intentar)\w*\s+de\b/;
// La visita que pidió ya se hizo y no estaba («pidió que pasara hoy y no estuvo»).
// La de hoy, con «no tiene», «no le pagaron» («dijo que paga hoy, no le pagaron»).
const SIN_PARA_HOY = /\bno\s+(?:tiene|tenia|trae|traia|junto)\b(?!\s+(?:trabajo|chamba|tiempo|saldo|whats\w*|telefono|cel\w*|internet|datos))|\bno\s+le\s+(?:dieron|pagaron|depositaron|cayo|llego)\b(?!\s+(?:permiso|chance))/;
// (r5) La promesa ya cumplida, sin acentos: «sí pagó», «ya me pagó», «sí cumplió»,
// «ya lo hizo», «ya me mandó foto». «No cumplió», «nunca me pagó», no.
const CUMPLIO_RX = /(?<!\b(?:no|nunca|tampoco|ni)\s+(?:(?:me|le|nos|lo)\s+)?)\b(?:si|ya)\s+(?:(?:me|le|nos|lo|la)\s+)?(?:pago|dio|deposito|abono|cumplio|transfirio|lo\s+hizo|mando\s+(?:la\s+|su\s+|el\s+)?(?:foto|comprobante|ticket))\b|\b(?:ya\s+quedo|si\s+llego)\s*$|(?<!\b(?:no|nunca|tampoco|ni)\s+(?:(?:me|le|nos|lo)\s+)?)\bcumplio\b/;
const VISITA_FALLIDA = /\bno\s+(?:estuvo|estaba|salio|abrio|lo\s+encontre|la\s+encontre|me\s+abri\w*|me\s+atendi\w*)\b/;
// (r5) Lo que paga a otros con su verbo —«el sábado paga la renta», «hoy paga coppel»,
// «va a pagar el carro el viernes», «le deposita a Juan», «primero tiene que pagar a
// coppel»— no es su abono: la cláusula no es promesa y va como texto (como CIFRA_PAGO
// y PAGA_SOLO_NUESTRO). «Paga al rato», «a las 5», «a su cuenta», «en Elektra», sí.
// (Lo que puede ser nuestro o no —«el préstamo», «la letra», «la tarjeta»— también va
// como texto: no se sabe.)
const OBJ_OTRO = '(?:tanda|renta|luz|agua|gas|colegiatura|coppel|famsa|enganche|predial|mensualidad\\w*|carro|moto|camioneta|doctor|medicina\\w*|abogado|prestamo|financiera|telefono|internet|hipoteca|infonavit'
  + '|(?:la|el|su|lo\\s+de\\s+(?:la|el|su))\\s+(?:seguro|recibo|letra|cable|casa|terreno|escuela|tarjeta|celular|refri|lavadora|television|tele))';
const PAGA_A_OTRO_RX = new RegExp(`\\b(?:pag|abon|deposit|liquid)\\w*\\s+(?:(?:la|el|los|las|lo\\s+de(?:\\s+(?:la|el|su))?|a|al|a\\s+la|su|sus|primero)\\s+)?${OBJ_OTRO}\\b`
  + `|\\b(?:pag|abon|deposit)\\w*\\s+a\\s+(?!(?:(?:la|el|su|mi)\\s+)?(?:elektra|banco|azteca|tienda|sucursal|oxxo|ventanilla|cajero|cuenta|credito|usted|mi|el|ella|una|mas|menos|fin|finales|principios|mediados|partir|medio\\w*|primera|tiempo|tarde|manana|noche|eso|plazos|domicilio|casa|semana|quincena|otra|proxima|siguiente|vuelta)\\b|las?\\s+\\d)[a-z]`
  + `|\\b(?:pag|abon|deposit)\\w*\\s+al\\s+(?:de|del|se[nñ]or|sr|licenciado|lic|muchacho|chavo|joven|vecino|casero|due[nñ]o|patron|jefe|compa\\w*|amigo|carnal|aval|hermano|cu[nñ]ado|primo|tio|suegro|abuelo|papa|hijo|esposo|novio|compadre)\\b`);
// (La razón que sigue —«… porque el sábado paga la luz»— no la quita.)
const esPromesa = (k, prev) => !PAGA_A_OTRO_RX.test(k.replace(/\s*\b(?:porque|xq|pq|ya\s+que|pues)\b.*$/, '')) && esPromesa0(k, prev);
const esPromesa0 = (k, prev) => L_PROMESA.test(k) || L_PROMESA_CORTA.test(k) || L_COBRA_Y_PAGA.test(k) || (L_PROMESA_ELIP.test(k) && !ELIP_DE_OTRA(prev))
  || ((L_PROMESA_IMP.test(k) || (L_PROMESA_QUIERE.test(k) && !CONDICION.test(k))) && DIA_CONCRETO.test(k) && !HABITO.test(k));
// Un cuándo que no es hoy y que diaDeClausula no lee («la otra semana», «a fin
// de mes», «cuando cobre», «en unos días», «después de la quincena»): con él,
// «como me pidió… hoy» le atribuye lo que no pidió; la cláusula va como texto.
// («cuando guste / pueda / ande por aquí» es tuyo, «después de comer» es hoy y
// «luego luego» es ya: no aplazan.)
// (r3: «otro día», «otro momento», «en otra ocasión» y «ayer / antier» tampoco son
// hoy, aunque la cláusula diga «hoy no tiene»: va como texto.)
// Lo que pidió para otro momento («que pasara el finde», «que le escribiera a fin
// de mes») va como texto; el modelo lo citaba y se contradecía: «Como me había
// pedido que pasara el finde, le aviso que hoy…». No se le cita.
const CITA_PEDIDO = '\\b(?:pidi[oó]|(?:hab[ií]a\\s+)?pedido)\\s+que\\s+(?:pas|fuera|vaya|viniera|l[eoa]\\s+(?:escrib|marc|habl|llam|mand|busc|contact|visit))';
const CITA_PEDIDO_TXT = 'lo que pidió para otro momento no se le cita: el mensaje es de hoy';
const L_OTRO_DIA = /\botro\s+(?:dia|momento|rato)\b|\botra\s+(?:ocasion|fecha)\b|\b(?:ayer|antier)\b/;
// El día que va ANTES de «pidió / dijo que» es cuándo lo pidió, no cuándo pasas
// («el martes pidió que pasara y no estaba»): va como texto.
const DIA_DEL_PEDIDO = new RegExp(`\\b(?:${DIA_TXT_RX}|ayer|antier)\\b|\\bsemana\\s+pasada\\b`);
// (r4) Lo que queda del pedido sin su verbo: «hoy, como me pidió» (o el día que
// leyó) solo si lo demás es un cuándo que se leyó —hoy, mañana, el sábado, en la
// tarde, al rato, una hora— o lo de su abono, su casa o el teléfono. Otro cuándo
// («el finde», «el dom», «el 5 de oct», «en cuanto cobre», «en noviembre», «la
// próxima», «pasado») o algo más: va como texto.
const RESTO_PEDIDO = new RegExp(`^(?:\\s*(?:hoy(?:\\s+mismo)?|ahorita|orita|ahora|ya|al\\s+rato|mas\\s+tarde|temprano|luego\\s+luego|esta\\s+(?:manana|tarde|noche)|despues\\s+de\\s+(?:comer|la\\s+comida|medio\\s?dia)|cuando\\s+(?:quiera|quisiera|guste|gustara|pueda|pudiera|ande|anduviera|este|estuviera)|(?:pasado\\s+)?manana(?:\\s+mismo)?|(?:el|este|para\\s+el|el\\s+proximo|(?:el\\s+)?(?:prox|sig|siguiente))\\s+${DIA_TXT_RX}(?:\\s+\\d{1,2}(?!\\s+de\\b|\\s*[/-]))?|(?:el|para\\s+el)\\s+(?:dia\\s+)?\\d{1,2}(?!\\s+de\\b|\\s*[/-])|(?:en|por)\\s+la\\s+(?:manana|tarde|noche)`
  + `|(?:a|como\\s+a|despues\\s+de|antes\\s+de)\\s+las?\\s+\\d{1,2}(?:\\s+y\\s+media)?(?:\\s+de\\s+la\\s+(?:manana|tarde|noche))?|a\\s+(?:su|la)\\s+(?:casa|domicilio)|(?:en|de)\\s+su\\s+(?:casa|domicilio)`
  + `|(?:por|para)\\s+(?:el|su|un)\\s+(?:abono|pago|dinero|parcial)|a\\s+(?:recoger|recibir|cobrar|buscar|traer)(?:le|lo)?(?:\\s+(?:el|su|un)\\s+(?:abono|pago|dinero|parcial))?`
  + `|por\\s+(?:favor|whats\\w*|wats\\w*|mensaje|msj|telefono|cel\\w*)|(?:al|a\\s+este)\\s+(?:cel\\w*|numero|whats\\w*|telefono)|porfa|otra\\s+vez|de\\s+nuevo|nuevamente|por\\s+aqui))*\\s*$`);
// (La razón que sigue, «… porque la otra semana no está», no es el cuándo.)
// (Desde el fin de la palabra: «que le hablen hoy» casa hasta «hable».)
// (r5: también el «que» de la razón tras un cuándo ya leído: «…mañana que hoy no
// está», «…el sábado que entre semana trabaja». Sin cuándo antes —«pidió que
// pasara que el viernes le pagan», «…a su casa que hoy no está»—, si lo que sigue
// lo deshace o lo cambia —«…mañana que mejor el sábado»— o trae otro día u otra
// hora —«…hoy que mañana no está»: el día de la cláusula sería ese—, no se corta.)
const sinRazon = x => {
  const y = x.replace(/^\w*/, '').replace(/\s*\b(?:porque|xq|pq|ya\s+que|pues)\b.*$/, '');
  const m = y.match(/\s(?:que|q)\s/);
  if (!m) return y;
  const antes = y.slice(0, m.index), luego = y.slice(m.index + m[0].length);
  return RESTO_PEDIDO.test(antes) && /\b(?:hoy|manana|ahorita|orita|rato|tarde|temprano|noche|lunes|martes|miercoles|jueves|viernes|sabado|domingo|\d{1,2})\b/.test(antes)
    && !DESHACE.test(luego) && !CAMBIO_DIA.test(luego) && !VISITA_FALLIDA.test(luego)
    && !/\b(?:manana|pasado|lunes|martes|miercoles|jueves|viernes|sabado|domingo|tarde|noche|\d{1,2})\b|\ba\s+las?\b/.test(luego) ? antes : y;
};
// (r4) La promesa sin día con un día o una hora que no se leyeron («el dom», «el 5
// de oct», «pasado», «en la mañana», «saliendo de trabajar»): «usted me dice qué día
// (y a qué hora)» le pediría lo que ya dio. Texto. («La otra semana», «a fin de
// mes» o «en cuanto cobre» no dan día: «me dice qué día» sigue.)
const TIEMPO_SIN_LEER = /\b(?:dom|domingo|mart|pasado|temprano|tempranito|noche\w*|tarde\w*|manana\w*|medio\s?dia|rato|ratito|saliendo|llegando|horas?|navidad)\b|\b\d{1,2}\s+de\s+[a-z]+|\b\d{1,2}[/-]\d{1,2}\b|\bdia\s+de\s+pago\b|\ba\s+las?\b/;
const HORA_DADA = /\b(?:a|como\s+a)\s+las?\s+\d|\b(?:despues|antes)\s+de\s+(?:las?\s+)?\d|\btipo\s+(?:las?\s+)?\d|\ba\s+eso\s+de\s+(?:las?\s+)?\d|\bentre\s+(?:las?\s+)?\d|\b\d{1,2}(?::\d{2})?\s*(?:pm|am|p\s?m|a\s?m|hrs?|horas)\b|\b(?:saliendo|llegando)\b/;
const L_NO_HOY = /\bsemana\b|\bmes\b|\bquincena\b|\bcuando\s+(?!(?:quiera|quisiera|guste|gustara|pueda|pudiera|ande|anduviera|este|estuviera)\b)\w|\ben\s+(?:unos|un\s+par\s+de|\d+|dos|tres|cuatro|cinco|ocho|quince)\s+(?:\w+\s+)?dias\b|\bdespues\b(?!\s+de\s+(?:las?\s+\d|comer|la\s+comida|medio\s?dia))|\bhasta\s+(?:que|despues|dentro|fin)\b|\bdentro\s+de\b|\bmas\s+adelante\b|(?<!\bluego\s)\bluego\b(?!\s+luego\b)/;
// Una cláusula posterior que cambia el día de la promesa («ahora dice que el
// viernes», «luego dijo que hasta el sábado», «mejor la otra semana»).
const CAMBIO_DIA = /\b(?:dice|dijo|ahora|luego|mejor|siempre\s+no|cambio)\b/;
const OTRO_PLAZO = /\bsemana\b|\bmes\b|\bquincena\b|\botro\s+dia\b/;
// (r4: la retractación suelta, en su cláusula —«quedó de pagar el lunes, siempre
// no, hasta el viernes», «…, ya no va a poder», «…, dice que siempre no»—: el
// día ya no es el que dijo. «Ya no contestó», «ya no está», no.)
const RETRACTA = /^(?:(?:y|pero)\s+)?(?:(?:dice|dijo|ahora)\s+(?:que\s+|q\s+)?)?(?:siempre\s+no|ya\s+no|mejor\s+no|al\s+final\s+no)(?:\s+(?:va\s+a\s+)?(?:poder|puede|podra|pagar|paga|pagara|abonar|abona|dar|da))?$/;
// La parte del día o la hora que dice una cláusula frente a la de ahora; null
// si no dice ninguna. `ahora`: es la de este momento; `pasada`: ya se fue.
// (Como cuandoDeNota: «a las 5» sin más es de la tarde.)
function horaDeClausula(k, hora) {
  const f = k.match(/\b(?:en|por)\s+la\s+(manana|tarde|noche)\b|\besta\s+(manana|tarde|noche)\b/);
  if (f) {
    const [de, a] = { manana: [0, 12], tarde: [12, 19], noche: [19, 24] }[f[1] || f[2]];
    return { ahora: hora >= de && hora < a, pasada: hora >= a };
  }
  const h = k.match(/\b(a|despues\s+de|antes\s+de)\s+las?\s+(\d{1,2})\b(?:\s+de\s+la\s+(manana|tarde|noche))?/);
  const n = h ? Number(h[2]) : 0;
  if (!h || n < 1 || n > 12) return null;
  const h24 = (h[3] === 'tarde' || h[3] === 'noche' || (!h[3] && n <= 7)) && n < 12 ? n + 12 : n;
  if (h[1] === 'a') return { ahora: hora === h24 || hora === h24 - 1, pasada: hora > h24 };
  if (h[1] !== 'antes de') return { ahora: hora >= h24, pasada: false };
  return { ahora: hora < h24, pasada: hora >= h24 };
}
// Paga en Elektra o en el banco: la petición es el comprobante. «Tienda» solo
// con «en» o tras «pagar a» (la tienda también puede ser su trabajo).
const L_DEPOSITO = /\bdeposit\w*|\btransfer\w*|\bspei\b|\b(?:en|a|al)\s+(?:la\s+|el\s+)?(?:elektra|banco|oxxo|sucursal|azteca|ventanilla)\b|\b(?:en|pagar\s+a)\s+(?:la\s+|el\s+)?tienda\b/;
// Ir al banco a sacar dinero (o sacarlo en el banco) es para pagarte en efectivo, no un depósito.
const RETIRO_RX = /\b(?:a|al|en)\s+(?:la\s+|el\s+)?(?:elektra|banco|oxxo|sucursal|azteca|ventanilla|cajero)\s+(?:a\s+)?(?:sacar|retirar|cobrar)\b|\b(?:sacar|retirar|cobrar)\s+(?:(?!(?:para|pag|abon|deposit)\w*\b)\w+\s+){0,2}(?:en|del|de)\s+(?:la\s+|el\s+)?(?:elektra|banco|oxxo|sucursal|azteca|ventanilla|cajero)\b/g;
// Lo dijo el gestor, no él («le recordé que hoy paga», «le dije que el lunes
// paga»): no es «Como me comentó». Va como texto (r3).
// (r5: y «le mencioné / informé / aclaré / comuniqué / indiqué / sugerí», «le dige»,
// «le recuerdo», «le hice saber», «le dejé dicho», «le escribí que…», «recordándole»,
// «para recordarle», «le mandé recordatorio»: también es del gestor.)
const LO_DIJO_GESTOR = /\ble\s+(?:dije|dige|recorde|recuerdo|comente|avise|explique|explicaba|pedi|propuse|insisti|ofreci|mencione|informe|aclare|comunique|recalque|indique|sugeri|hice\s+(?:ver|saber)|deje\s+dicho|escribi\s+que|estoy\s+recordando|mande\s+(?:un\s+|el\s+)?recordatorio)\b|\brecordandol\w*|\bpara\s+recordar\w*/;
// (r4: lo que el gestor preguntó —«le pregunté si hoy paga», «le escribí
// preguntando si quería info», «le marqué para preguntarle»— tampoco es lo que él
// dijo o pidió. Con eso o con lo que dijo el gestor, la cláusula no arma promesa,
// pedido, plazo, contacto, información ni oferta: va como texto.)
// (r5: «preguntándole si…» y «le pregunto si…», sin acento, también.)
const PREGUNTA_GESTOR = /\bpregunte\b|\bpreguntandol\w*|\ble\s+pregunto\s+(?:si|que|cuando|cuanto)\b|\bpara\s+preguntar\w*|\b(?:le|escribi|marque|llame|mande|envie|estuve|estaba)\s+(?:\w+\s+){0,2}?preguntando\b/;
// Ya dijo que no («no va a pagar», «no tiene para dar», «no tenía el abono»): no es promesa.
// (r3: también «nunca / tampoco / ni dice cuándo paga», «no va a poder pagar»,
// «no le va a alcanzar para pagar», «no sabe si pueda pagar» y «si tuviera
// pagaría»: ninguna es promesa. «No se preocupe, hoy paga» y «ni modo» sí.)
const NIEGA_PAGO = /\b(?:no|nunca|tampoco|jamas|ni(?!\s+modo\b))\s+(?:\w+\s+){0,2}(?:pag|abon|deposit|transfer|dar\b|da\b|daba\b|tiene\b|tenia\b)|\b(?:no|nunca|tampoco|jamas|ni)\s+(?:(?:le|me|se|lo)\s+)?(?:va|iba|van|piensa|pensaba|puede|pudo|podra|podria|alcanza\w*|sabe|cree|dice|dijo|quiere|quiso)\b(?:\s+\w+){0,4}?\s+(?:pag|abon|deposit|transfer|dar\b)|\bsi\s+(?:tuviera|pudiera|hubiera|juntara|le\s+alcanzara)\b/;
// La promesa no se cumplió («y no dio»): va una vez, como hecho, sin reclamo.
// («no le alcanzó», «me dejó plantado», «falló», «se le complicó», «no juntó»,
// «al final no tuvo»: en pasado. En presente, «no le alcanza» puede ser la razón
// de una promesa que sigue en pie; y con «porque» es la razón: «dice que el lunes
// paga porque no le alcanzó». «No alcanzo a pasar» es el gestor.)
const L_CAIDA = String.raw`(?<!\b(?:porque|pues|ya\s+que|como)\s+(?:\w+\s+){0,2})(?:\bno\s+le\s+alcanzo\b(?!\s+a\s)|\bno\s+alcanzo\s+a\s+(?:juntar|completar|reunir|pagar|dar)\b|\bno\s+(?:lo\s+)?(?:junto|completo)\b|\bno\s+tuvo\s*$|\bno\s+tuvo\s+(?:para|con\s+que|el\s+(?:abono|pago|dinero)|dinero|lana|nada)\b|\bfallo\b|\bse\s+le\s+complico\b|\bdejo\s+plantad\w*|\bme\s+planto\b|\bsalio\s+con\s+que\b)`;
const L_INCUMPLIDA = new RegExp(String.raw`\b(?:no|nunca|tampoco)\s+(?:(?:me|le|nos|lo)\s+)?(?:dio|pago|cumplio|abono|deposito|transfirio|mando(?=\s*$|\s+(?:nada|dinero|(?:el|su|un|ningun|algun)\s+(?:abono|pago|deposito|dinero|parcial))\b)|llego|estuvo|salio|pudo|lo\s+hizo)\b|\bno\s+(?:(?:me|le|nos)\s+)?(?:h?a\s+)?(?:dado|pagado|abonado|depositado|cumplido)\b` + '|' + L_CAIDA);
// («y nada» sí; «y nada más me confirma la hora», «y nada de descuento» no.)
const Y_NADA_RX = /\sy\s+nada\b(?!\s+(?:mas|que|de)\b)/;
// En OTRA cláusula solo cuenta el no pago, y sin día propio: «no estuvo /
// no llegó» son de una visita, y «no pagó, dice que el sábado paga» es otra promesa.
const L_NO_PAGO = new RegExp(String.raw`\b(?:no|nunca|tampoco)\s+(?:(?:me|le|nos|lo)\s+)?(?:dio|pago|cumplio|abono|deposito|transfirio|pudo|lo\s+hizo)\b|\bno\s+(?:(?:me|le|nos)\s+)?(?:h?a\s+)?(?:dado|pagado|abonado|depositado|cumplido)\b` + '|' + L_CAIDA);
// Lo firme, sin «no pudo» ni «no le dio tiempo»: lo único que vuelve incumplida
// una promesa por venir («dijo que paga el sábado, esta semana no pudo» no lo es).
const L_NO_PAGO_FIRME = /\b(?:no|nunca|tampoco)\s+(?:(?:me|le|nos|lo)\s+)?(?:dio(?!\s+(?:tiempo|chance|oportunidad|lugar)\b)|pago|cumplio|abono|deposito|transfirio|lo\s+hizo)\b|\bno\s+(?:(?:me|le|nos)\s+)?(?:h?a\s+)?(?:dado|pagado|abonado|depositado|cumplido)\b/;
// Pegado a la promesa en la misma cláusula («dijo que el lunes paga y no pudo»,
// «… y no le alcanzó»): habla de esa promesa, aunque vaya en presente.
// («… y no le dio tiempo», «… y no estuvo» no: pueden ser de hoy.)
// (r4: sin día, «dijo que da abono, no le alcanzó» también cayó.)
const L_FIRME_O_CAIDA = new RegExp(L_NO_PAGO_FIRME.source + '|' + L_CAIDA);
// (r5: el no pago o la caída de otra vez —«el mes pasado no le alcanzó», «la
// quincena pasada no pagó», «falló la otra vez»— no es de la promesa por venir:
// no la vuelve incumplida. «Desde el mes pasado» sí sigue.)
const OTRA_VEZ_RX = /(?<!\bdesde\s+(?:el|la)\s+)\b(?:mes|quincena|vez)\s+pasad[oa]\b|(?<!\bdesde\s+)\bla\s+otra\s+vez\b|\b(?:mes|quincena|semana|vez)\s+anterior\b/;
const L_COLA_CAIDA = new RegExp(String.raw`\bno\s+(?:(?:me|le|nos|lo)\s+)?pudo\b|` + L_CAIDA);
const L_CAIDA_RX = new RegExp(L_CAIDA);
const DIA_PROPIO_RX = new RegExp(`\\b(?:hoy|ayer|antier|manana|antes|${DIA_TXT_RX})\\b|\\bsemana\\s+pasada\\b|\\b\\d{1,2}\\s+(?:de\\s+)?(?:ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)|\\b\\d{1,2}[/-]\\d{1,2}\\b`);
// Pide que le esperen («hasta la otra semana»).
// («le esperé media hora» lo hizo el gestor; «un tiempo» no es un plazo; «que
// lo esperara afuera / un rato / en la esquina» es la espera de la visita.
// Revisión 3: «para que le dé tiempo de llegar» es la visita, y «esta semana no
// tiene trabajo / descanso» no es un plazo: «no tiene» solo sin más o con «para».)
const L_PLAZO = /\bespere\w*\s+hasta\b|\bespera\w*\s+hasta\b|\b(?:que|pide|pidio|dice|dijo|quiere|queria)\s+(?:que\s+)?(?:le|lo|la)\s+esper(?:e|en|ara|aran|ar)\b(?!\s+(?:(?:un|una|unos|unas|media)\s+)?(?:rato|ratito|tantito|momento|momentito|minutos?|horas?|horita|afuera|aqui|ahi|alli|en\s+(?:la|el)\s+(?:esquina|puerta|calle|banqueta|entrada|reja|porton|zaguan|carro|coche|tienda)|mientras)\b)|\bhasta\s+(?:la\s+)?(?:otra|proxima|siguiente)\s+semana\b|\b(?:pide|pidio|quiere|queria|necesita|ocupa)\s+(?:\w+\s+){0,2}(?:mas\s+tiempo|(?:mas|un)\s+(?:plazo|chance))\b|\bun\s+plazo\b|\bprorroga\b|\bdar(?:le)?\s+chance\b|\bhasta\s+(?:la\s+)?(?:otra\s+|proxima\s+|siguiente\s+)?quincena\b|(?<!\bno\s)(?<!\b(?:para|pa)\s+que\s)\ble\s+(?:de|den|diera|dieran)\s+(?:(?:un\s+(?:poco\s+de\s+)?|mas\s+)?chance|(?:mas\s+)?tiempo)\b|\b(?:pide|pidio|necesita|ocupa)\s+(?:(?:un\s+poco\s+de|unos\s+dias\s+de)\s+)?tiempo\b|\b(?:pide|pidio)\s+(?:unos|un\s+par\s+de)\s+dias\b|\besta\s+semana\s+no\s+(?:puede|podra|va\s+a\s+poder|tiene(?=\s*$|\s+(?:para|dinero|lana|con\s+que|nada)\b)|le\s+alcanza)\b/;
// Pidió que pasaras; o falta que confirme.
// («dijo que el lunes pasara a pagar a elektra» es él quien va a pagar.)
const L_PIDEVISITA = /\b(?:pidio|pide|quiere|dijo|me\s+dijo)\s+que\s+(?:(?:hoy|manana|el\s+\w+)\s+)?(?:pase|pasar|pasara|fuera|vaya|lo\s+visit\w*|la\s+visit\w*|lo\s+busque|la\s+busque|lo\s+buscara|la\s+buscara)\b(?!\s+(?:a\s+(?:pagar|abonar|depositar)|a\s+(?:la\s+)?(?:tienda|elektra|sucursal|oxxo)|al\s+(?:banco|oxxo))\b)/;
const L_CONFIRMA = /\bno\s+(?:me\s+)?(?:h?a|h?an)\s+confirmad\w*|\bfalta\s+(?:que\s+)?confirm\w*|\bsin\s+confirmar\b/;
// Pidió que le escribieras o le marcaras: «Como me pidió, le escribo hoy…».
// Lo que ÉL haría no es pedido: «dijo que me marcaría», «que le hablaría»
// (el condicional no entra) y «me» solo con comunicarse («que me comunicara hoy»).
const L_CONTACTO = /\b(?:pidio|pide|quiere|queria|dijo|me\s+dijo)\s+(?:que\s+)?(?:(?:hoy|manana|el\s+\w+)\s+)?(?:la\s+|lo\s+|le\s+|me\s+(?=(?:(?:volviera|vuelva)\s+a\s+)?comunic))?(?:(?:volviera|vuelva)\s+a\s+)?(?:contact(?:ar(?!ian?\b)\w*|e|ara)|escrib(?:ir(?!ian?\b)\w*|a|iera)|mar(?:car(?!ian?\b)\w*|que|cara)|llam(?:ar(?!ian?\b)\w*|e|ara)|habl(?:ar(?!ian?\b)\w*|e|ara)|comunic(?:ar(?!ian?\b)\w*|ara|que)|mand(?:ar(?!ian?\b)\w*|e|ara)\s+(?:un\s+)?(?:mensaje|msj|whats\w*)|busc(?:ar(?!ian?\b)\w*|ara|e)\s+(?:(?:hoy|manana)\s+)?(?:por|x)\s+(?:whats\w*|wats\w*|mensaje|msj|telefono|cel\w*))/;
// Pidió información de su cuenta: la oración de la cuenta se la da.
const L_INFO = /\b(?:queria|quiere|pidio|pide|necesita|solicito|pregunto|pregunta)\s+(?:(?:mas|la|una|su|toda\s+la)\s+)?(?:informacion|informes|info)\b|\b(?:pidio|pide|pregunto|pregunta)\s+(?:por\s+)?(?:su\s+|el\s+)?(?:saldo|estado\s+de\s+cuenta|adeudo|atraso)\b|\b(?:queria|quiere|pregunto|pregunta)\s+(?:saber\s+)?(?:(?:de\s+)?cuanto\s+(?:debe|debia|lleva|es\b|tiene\s+que\s+pagar)|su\s+saldo|como\s+va\s+su\s+cuenta)\b|\b(?:pidio|pide|quiere|me\s+pidio)\s+(?:su\s+|el\s+)?(?:estado\s+de\s+cuenta|monto)\b|\bpidio\s+que\s+le\s+(?:mandara|pasara|diera)\s+(?:su\s+|el\s+)?(?:saldo|monto|estado\s+de\s+cuenta)\b/;
// El total o lo de liquidar no es el atraso: esa cifra la autoriza el PAX (§11).
// Tampoco «el monto con descuento» o «cuánto es en pagos»: lo lleva su oración
// (revisando o la del PAX), y el atraso no se presenta como esa respuesta.
const INFO_TOTAL = /\btotal\b|\bde\s+todo\b|\bpara\s+(?:terminar|acabar|liquidar)\b|\bliquid|\bfiniquit|\bcuanto\s+le\s+falta/;
// Quiere liquidar, pregunta por una oferta o un plan: lo autoriza el PAX
// (CLAUDE.md §11). Tiene su oración solo si ÉL lo pidió («quiere»,
// «preguntó»…); «revisar si hay oferta» solo es un pendiente tuyo.
const L_PIDE = /\b(?:quiere|queria|quisiera|pidio|pide|pregunto|pregunta|solicito|le\s+interesa\w*|interesad[oa]|desea)\b/;
// Un pedido negado («no quiere que le escriba», «no le interesa la oferta»,
// «ni quiere que pase») no es pedido: la cláusula entra como texto.
const NIEGA_PIDE = /\b(?:no|ni|nunca|tampoco)\s+(?:(?:me|le|lo|la|se|les)\s+)?(?:quiere|queria|quiso|quisiera|pidio|pide|pregunto|pregunta|necesita|interesa\w*|busca|desea|solicito|gusta\w*)\b/;
// No quiere que pases a su domicilio («no quiere que pase a su casa», «pidió
// que ya no fuera», «no quiere visitas», «no pasar a su casa»): el mensaje no
// le ofrece pasar. Con día u hora («no quiere que pase hoy», «… en la mañana»)
// es cuándo, no si; por whats o teléfono es contacto.
// (Revisión 3: después del verbo, solo su casa, nada o «ya / más / nadie /
// seguido / porque…»: «que pase a jurídico», «que la busque el abogado», «que
// vayan los del despacho» o «que no pasara de 300» no hablan de tu visita.)
// (r4: también «a cobrarle», «a buscarlo», «por el abono» y «q / que …»: «no
// quiere que pase a cobrarle», «no quiere que vaya por el abono» sí son tu visita.)
const NO_VISITA_SIGUE = String.raw`(?=\s*$|\s+(?:a|al|por|en|hasta)\s+(?:su\s+|la\s+)?(?:casa|domicilio)\b|\s+(?:ya|mas|nadie|seguido|tanto|otra\s+vez|porque|xq|pq|pues|y|ni|q|que)\b|\s+a\s+(?:cobrar|buscar|visitar|molestar)\w*|\s+por\s+(?:el|su)\s+(?:abono|pago|dinero)\b)`;
const L_NO_VISITA = new RegExp(String.raw`\b(?:no|ni|nunca|tampoco)\s+(?:(?:me|le|lo|la|se|les)\s+)?(?:quiere|queria|quiso|quisiera|gusta\w*|desea)\s+(?:que\s+(?:(?:lo|la|le|les)\s+)?(?:pase|pasara|pasen|vaya|fuera|vayan|llegue|llegara|lleguen|visite|visitara|visiten|busque|buscara)\b${NO_VISITA_SIGUE}|visitas?\b)|\b(?:pidio|pide|dijo|me\s+dijo)\s+que\s+(?:ya\s+)?no\s+(?:(?:lo|la|le)\s+)?(?:pase|pasara|vaya|fuera|llegue|llegara|visite|visitara|busque|buscara)\b${NO_VISITA_SIGUE}|^no\s+(?:pasar|ir|llegar|visitar(?:lo|la)?|buscar(?:lo|la)?)\s+(?:a|en|por)\s+(?:su\s+)?(?:casa|domicilio)\b`);
// v477 · También dicho como orden o sin «a su casa» («no lo visites», «no vayas
// a su casa», «no pases a cobrarle», «ya no pasar»): con la oferta de pasar en
// cada mensaje (CIERRE_V477), la nota que la niega tiene que reconocerse. Con
// día u hora («no pases hoy») sigue siendo cuándo, no si (L_NO_VISITA_FUERA).
const L_NO_VISITA_V477 = new RegExp(String.raw`^(?:ya\s+)?no\s+(?:(?:lo|la|le|les)\s+)?(?:visites|visitar(?:lo|la)?|vayas|ir|pases|pasar|busques|buscar(?:lo|la)?)\b${NO_VISITA_SIGUE}`);
const L_NO_VISITA_FUERA = /\b(?:hoy|manana|lunes|martes|miercoles|jueves|viernes|sabado|domingo|tarde|noche|temprano|semana|quincena|hora|ahorita|rato|whats\w*|wats\w*|mensaje|msj|telefono|cel\w*|llam\w*)\b|\ba\s+las?\s+\d/;
// La oferta ya se cerró («le dije que no», «no aplica», «el PAX no lo autorizó»).
// Se lee por cláusula: «no hay» y «rechaz…» cierran solo solos al final («quiere
// descuento, no hay», «el banco lo rechazó») o con lo que se pidió («no hay
// descuento», «rechazó la oferta»); «no hay dinero», «no hay trabajo», «le
// rechazaron un préstamo» o «no le aprobaron el crédito» no cierran nada.
const OFERTA_OBJ = '(?:descuento|oferta|promo|plan|rebaja|quita|condona|liquidac|facilidad|opcion|propuesta)\\w*';
const L_CIERRE_OFERTA = new RegExp('\\ble\\s+dije\\s+que\\s+no\\b|\\bno\\s+(?:le\\s+)?aplica\\b'
  + '|\\bno\\s+(?:se\\s+)?(?:lo\\s+|la\\s+|le\\s+|los\\s+)?(?:autoriz|aprob)\\w*\\b(?!\\s+(?:(?:el|la|un|una|su|otro|otra)\\s+)?(?:prestamo|credito|tarjeta|trabajo|empleo))'
  + '|\\bno\\s+le\\s+toca\\b|\\bno\\s+procede\\b'
  + `|(?<!\\bsi\\s)\\bno\\s+hay\\b(?=(?:\\s+(?:nada|ahorita|ahora|de\\s+momento|por\\s+(?:ahora|ahorita|el\\s+momento)|todavia|aun|autorizad\\w*|para\\s+(?:el|ella|su\\s+cuenta)))*\\s*$|\\s+(?:(?:ningun[oa]?|nada\\s+de|un[oa]?|alguna?)\\s+)?${OFERTA_OBJ})`
  + `|\\brechaz\\w*(?=\\s*$|\\s+(?:(?:el|la|lo|los|las|su|sus|mi|un|una)\\s+)?${OFERTA_OBJ})`);
// «ofreció 2000 para liquidar»: él lo propone (el PAX o el banco, no).
// (Revisión 3: «el despacho le ofreció liquidar»: a él se lo ofrecieron; no lo pidió.)
const L_OFRECE = /(?<!\b(?:pax|banco|azteca|no|ni|nunca|tampoco)\s+(?:(?:me|le|nos)\s+)?)(?<!\b(?:le|les)\s)\b(?:ofrecio|ofrece|propuso|propone)\b/;
const L_LIQUIDAR = /\bliquid\w*|\bfiniquit\w*|\bpagar\s+todo\b|\bsaldar\b/;
const L_OFERTA = /\boferta\w*|\bpromo\w*|\bdescuento\w*|\brebaj\w*|\bquita\b|\bcondona\w*|\bbaj(?:en|ar|aran|aria)\s+(?:el\s+|la\s+|su\s+)?(?:adeudo|deuda|saldo|monto)\b|\bquit(?:en|ar|aran)\s+(?:los\s+)?intereses\b/;
const L_PLAN = /\bplan\s+de\s+pagos?\b|\ben\s+(?:partes|pagos\s+chicos|abonos\s+chicos)\b|\bpagos\s+mas\s+chicos\b|\breestructur\w*|\bfacilidad\w*|\bopcion\w*\s+(?:para|de)\s+pag\w*/;

// ── Lo que es para el gestor (no para el cliente) ──
const L_SINMONTO = /\b(?:no|sin)\s+(?:mencionar|poner|decir|incluir|mandar|dar)(?:le)?\s+(?:el\s+|la\s+|su\s+)?(?:monto|cantidad|cifra|saldo|adeudo|atraso)\b|\bsin\s+(?:el\s+)?(?:monto|cifra|cantidad)\b/;
const L_PENDIENTE = /^(?:llevar|traer|checar|revisar|recordar|marcar(?:le)?|llamar(?:le)?|preguntar(?:le)?|pedir(?:le)?|confirmar|ver\s+si|entregar|dejar(?:le)?|apuntar|anotar|imprimir|cobrar)\b/;
const VACIAS = new Set(['para', 'como', 'pero', 'que', 'por', 'con', 'los', 'las', 'del', 'una', 'uno', 'unos', 'unas', 'sus', 'este', 'esta', 'ese', 'esa', 'antes', 'despues', 'hoy', 'manana', 'el', 'la', 'le', 'lo', 'su', 'de', 'en', 'al', 'cuando', 'pase', 'paso']);
// Lo que el mensaje dice por regla (el ángulo, el chip, el PAX): un pendiente
// tuyo no lo vuelve prohibido («confirmar domicilio» no tacha «su domicilio»).
const DEL_MENSAJE = new Set(['domicilio', 'casa', 'abono', 'abonos', 'pago', 'pagos', 'parcial', 'cuenta', 'credito', 'comprobante', 'deposito', 'atraso', 'monto', 'saldo', 'zona', 'banco', 'oferta', 'plan', 'hora']);
// No contestó: tus intentos («le escribí el lunes», «le marqué ayer y nada»).
// Sin acentos, «que le marque» (lo que pidió él) se escribe igual que «le
// marqué» (lo que hiciste): detrás de «que» no es tu intento.
// (r3: «lo busqué» fue en persona y «hablé» puede ser en persona o por teléfono:
// ninguno es «le escribí». Entran como texto.)
const L_INTENTO = /\b(?:le\s+|la\s+|lo\s+)?(?<!\bque\s+(?:(?:le|la|lo|me)\s+)?)(?:escribi|mande|marque|llame|envie)\b|^(?:y\s+)?(?:todavia\s+|aun\s+)?nada$|\bni\s+(?:lo\s+|la\s+|me\s+)?(?:contesta|responde|lee|leyo)\b/;
// (r5) Tu verbo (sin «ni contesta» ni «y nada»), y la cláusula que no dice más que
// el silencio y cuándo.
const L_MIO = /\b(?:le\s+|la\s+|lo\s+)?(?<!\bque\s+(?:(?:le|la|lo|me)\s+)?)(?:escribi|mande|marque|llame|envie)\b/;
const SILENCIO_NEG = /\b(?:no|ni|nunca|nadie|sin)\s+(?:(?:me|le|nos|lo|la|los|las)\s+)*(?:(?:h?a|h?an|h?abia|quiere|quiso|suele)\s+)*(?:contest|respond|lee\b|leyo|leid|abre|abrio|vio\b|visto|atiend|atendio|regres|devolv|agarra|levanta|da\b|dio\b|dado\b|hay\b)\w*/g;
const SOLO_SILENCIO = new RegExp(`^(?:(?:no|ni|nunca|sin|nada|cero|todavia|aun|ya|y|pero|desde|hasta|hoy|ayer|antier|antiayer|anoche|antes|de|del|el|la|los|las|mis|sus|su|me|le|lo|nos|les|`
  + `respuesta|resp|en|visto|ignor\\w*|mensajes?|msjs?|mjs|whats\\w*|wats\\w*|llamadas?|marcadas?|telefono|cel\\w*|senales|noticias|tampoco|otra|vez|sigue|`
  + `semana|pasad[oa]|dia|dias|${DIA_TXT_RX}|\\d{1,2}|\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?|ene\\w*|feb\\w*|mar|marzo|abr\\w*|may\\w*|jun\\w*|jul\\w*|ago\\w*|sep\\w*|set\\w*|oct\\w*|nov\\w*|dic\\w*)(?:\\s+|$))*$`);
// (Lo afirmativo —«el lunes contestó, ya no contesta»— no es solo silencio.)
const soloSilencio = k => SOLO_SILENCIO.test(k.replace(SILENCIO_NEG, ' ').replace(/\s+/g, ' ').trim());
const L_LLAMADA = /\b(?<!\bque\s+(?:(?:le|la|lo|me)\s+)?)(?:marque|llame)\b|\b(?:marcadas|llamadas|llamada)\b/;
// (r4: «lo busqué», «le hablé», «fui», «pasé», «lo visité»: en persona o sin
// decir cómo. Sin un verbo de escribir o marcar en la cláusula —«lo busqué el
// lunes y no contesta»—, la entrada no dice «le escribí el lunes».)
const L_EN_PERSONA = /\bbusque\b|\bhable\b|\bfui\b|\bpase\b|\bvisite\b/;
// Lo que iba a hacer el cliente («quedó de llamarme el martes y nada», «dijo
// que me escribía el lunes») no es tu intento: la entrada no dice «le escribí».
// (r4: el intento a otro —«le marqué al aval», «le escribí a la referencia», «al
// obligado», «a su jefe», «al de la casa»— no fue a él: la entrada no dice «le
// marqué el lunes». A él, a su cel, a su casa o a una hora, sí.)
const A_OTRO = /\b(?:escribi|mande|marque|llame|envie)\b(?:\s+\w+){0,2}?\s+al?\s+(?!(?:el|ella|usted|cliente|clienta|titular|deudor|eso|medio\s?dia|primera|las?\s+\d|(?:(?:su|el|la|los|las|este|otro)\s+)?(?:cel\w*|numero\w*|whats\w*|wats\w*|telefono\w*|tel|fijo|casa|domicilio|linea|rato|manana|tarde|noche|hora))\b)[a-z]/;
const L_DEL_CLIENTE = /\b(?:escribir|mandar|marcar|llamar|hablar|avisar|enviar|regresar|depositar)me\b|\bme\s+(?:iba\s+a|escribia|mandaba|marcaba|llamaba|hablaba|avisaba|enviaba|depositaba)\b|\bque\s+me\s+(?:escrib|mand|marc|llam|habl|avis|envi|regres|deposit)\w*|\bqued[oa]\s+(?:de|en)\b/;

// Lo que el cliente dijo no se le recuerda como trato.
const NO_RECLAMO = '\\bquedamos\\b|\\bqued[oó]\\s+(?:de|en)\\b|\\bcomo\\s+(?:qued\\w*|me\\s+dijo|dijo)\\b|\\bprometi\\w*|\\bcompromet\\w*|\\busted\\s+(?:dijo|me\\s+dijo|qued[oó])\\b';
const SIN_DESCUENTO = '\\bdescuento\\w*|\\brebaj\\w*|\\bquita\\b|%|\\bpor\\s*ciento\\b|\\bporcentaje\\b|\\bcondona\\w*';

// ── Las oraciones propias de la nota (en lugar del ángulo) ──
// Con la forma de ANGULOS. `paso`: ofrece pasar (la franja de la nota entra);
// `sinPaso`: no ofrece pasar hoy (fuera el cierre «…para pasar hoy»);
// `sinAbono`: no pide abono (con «Pago sugerido» manda el chip);
// `atribuye`: dice lo que él dijo o pidió («Como me comentó…», «Como me
// pidió…»): con «Pago sugerido» la cifra no entra en ella (es del gestor, no
// del cliente) y va aparte, en su propia oración fija.
export const ANGULOS_NOTA = {
  // Él dijo que da su abono. dia: '' hoy · 'mañana', 'el sábado' · null sin día.
  comento: dia => {
    if (dia === null) return { id: 'comento', nota: true, atribuye: true, nombre: 'Como me comentó', sit: ['visita', 'seguimiento'], sinPaso: true,
      clave: /coment/i, claveTxt: 'que, como te comentó que podría dar su abono, él te dice cuándo pasas',
      idea: { visita: 'Le dices que, como te comentó que podría dar su abono, nada más te diga qué día y a qué hora pasas a su domicilio a recibirlo. Sin «como quedamos» ni reclamo: se lo ofreces.' },
      ej: { visita: ['Como me comentó que podría dar su abono, nada más me dice qué día y a qué hora lo encuentro y paso a su domicilio a recibirlo',
                     'Como me comentó que podría dar su abono, usted me dice qué día lo encuentro y con gusto paso a su domicilio a recibirlo'] },
      corto: { visita: ['Como me comentó, me dice qué día paso por su abono'] } };
    if (!dia) return { id: 'comento', nota: true, atribuye: true, nombre: 'Como me comentó, hoy', sit: ['visita', 'seguimiento'], paso: true,
      clave: /coment/i, claveTxt: 'que, como te comentó que hoy podría dar su abono, pasas a recibirlo',
      idea: { visita: 'Le dices que, como te comentó que hoy podría dar su abono, con gusto pasas a su domicilio a recibirlo y que nada más te diga a qué hora. Sin «como quedamos» ni reclamo: se lo ofreces.',
              seguimiento: 'Le dices que, como te comentó que hoy podría dar su abono, si aún no lo ha hecho con gusto pasas a su domicilio a recibirlo y que nada más te diga a qué hora. Sin reclamo.' },
      ej: { visita: ['Como me comentó que hoy podría dar su abono, con gusto paso a su domicilio a recibirlo, nada más me dice a qué hora',
                     'Como me comentó que hoy le era posible dar su abono, nada más me dice a qué hora lo encuentro y paso a su domicilio a recibirlo'],
            seguimiento: ['Como me comentó que hoy podría dar su abono, si aún no lo ha hecho con gusto paso a su domicilio a recibirlo, nada más me dice a qué hora'] },
      corto: { visita: ['Como me comentó que hoy podría dar su abono, me dice a qué hora y paso por él'],
               seguimiento: ['Como me comentó, si aún no da su abono, me dice a qué hora y paso por él'] } };
    return { id: 'comento', nota: true, atribuye: true, nombre: `Para ${dia}`, sit: ['visita', 'seguimiento'], paso: true,
      clave: /coment|con\s+gusto|puedo\s+pasar/i, claveTxt: `que ${dia} pasas a recibir su abono`,
      idea: { visita: `Le dices que ${dia} con gusto pasas a su domicilio a recibir su abono y que nada más te diga a qué hora. Sin «como quedamos» ni reclamo, y sin pedirle nada para otro día.` },
      ej: { visita: [`Para ${dia} con gusto paso a su domicilio a recibir su abono, nada más me dice a qué hora`,
                     `Como me comentó que ${dia} podría dar su abono, ese día con gusto paso a su domicilio a recibirlo, nada más me dice a qué hora`,
                     `${mayus(dia)} puedo pasar a su domicilio a recibir su abono, si gusta me dice a qué hora lo encuentro`] },
      corto: { visita: [`Para ${dia} con gusto paso por su abono, me dice a qué hora`] } };
  },
  // Él dijo que deposita: la petición es la foto del comprobante. (El depósito
  // es su abono: con «Pago sugerido» va, con la cantidad en su propia oración.)
  deposito: dia => ({ id: 'deposito', nota: true, atribuye: true, nombre: 'Su comprobante', sit: ['visita', 'seguimiento'], sinPaso: true,
    clave: /comprobante/i, claveTxt: 'que te mande la foto de su comprobante',
    idea: { visita: `Le dices que, como te comentó que${dia === null ? '' : ' ' + (dia || 'hoy')} haría su depósito, cuando lo haga te mande la foto de su comprobante. No le pides otra cosa ni le ofreces pasar.` },
    ej: { visita: dia === '' ? ['Como me comentó que hoy haría su depósito, si ya lo hizo me manda foto de su comprobante por favor',
                                'Como me comentó que hoy podría hacer su depósito, en cuanto lo haga me manda foto de su comprobante por favor']
                 : dia ? [`Como me comentó que ${dia} haría su depósito, en cuanto lo haga me manda foto de su comprobante por favor`]
                 : ['Como me comentó que haría su depósito, en cuanto lo haga me manda foto de su comprobante por favor'] },
    corto: { visita: ['Como me comentó, en cuanto haga su depósito me manda foto del comprobante'] } }),
  // Pidió que le esperen a la próxima semana: él dice qué día. Con un plazo
  // más largo («hasta fin de mes», «2 semanas»), sin «de la próxima semana»:
  // eso le acortaría el plazo (y el plazo no se concede ni se niega).
  quedia: (largo = false) => {
    const sem = largo ? '' : ' de la próxima semana';
    return { id: 'quedia', nota: true, nombre: 'Usted me dice qué día', sit: ['visita', 'seguimiento'], sinPaso: true,
      clave: /qu[eé]\s+d[ií]a/i, claveTxt: `que él te dice qué día${sem} pasas`,
      idea: { visita: `Le dices que él te diga qué día${sem} pasas a su domicilio a recibir su abono. Sin preguntarle: se lo ofreces. Sin decirle que sí ni que no al plazo.` },
      ej: { visita: [`Si gusta, me dice qué día${sem} paso a su domicilio a recibir su abono`,
                     `Usted me dice qué día${sem} lo encuentro y con gusto paso a su domicilio por su abono`] },
      corto: { visita: [`Me dice qué día${sem} paso por su abono`] } };
  },
  // Solo está el fin de semana y hoy es entre semana.
  finde: () => ({ id: 'finde', nota: true, nombre: 'Usted me dice qué día del fin de semana', sit: ['visita', 'seguimiento'], sinPaso: true,
    clave: /fin\s+de\s+semana/i, claveTxt: 'que él te dice qué día del fin de semana lo encuentras',
    idea: { visita: 'Le dices que él te diga qué día del fin de semana lo encuentras y pasas a su domicilio a recibir su abono. Sin preguntarle: se lo ofreces.' },
    ej: { visita: ['Si tiene oportunidad de dar algún abono, nada más me dice qué día del fin de semana lo encuentro y paso a su domicilio a recibirlo',
                   'Usted me dice qué día del fin de semana lo encuentro y con gusto paso a su domicilio por su abono'] },
    corto: { visita: ['Me dice qué día del fin de semana lo encuentro y paso por su abono'] } }),
  // Pidió que pasaras y falta que confirme: la petición es la confirmación.
  // `movido`: la parte del día que pidió ya pasó y el paso va mañana; mañana no
  // lo pidió él: sin «como me pidió» (r3).
  confirma: (cuandoTxt, movido = false) => ({ id: 'confirma', nota: true, atribuye: true, nombre: 'Nada más me confirma', sit: ['visita', 'seguimiento'], paso: true,
    clave: /confirm/i, claveTxt: 'que nada más te confirme',
    idea: { visita: `Le dices que${movido ? '' : ', como te pidió,'} puedes pasar ${cuandoTxt} a su domicilio a recibir su abono, y que nada más te confirme por aquí. Una sola petición: que te confirme. Sin reclamarle que no ha confirmado.` },
    ej: { visita: movido ? [`${mayus(cuandoTxt)} puedo pasar a su domicilio a recibir su abono, nada más me confirma por aquí`,
                            `Si gusta, puedo pasar ${cuandoTxt} a su domicilio a recibir su abono, nada más me confirma por aquí`]
                  : [`Como me pidió, puedo pasar ${cuandoTxt} a su domicilio a recibir su abono, nada más me confirma por aquí`,
                     `${mayus(cuandoTxt)} puedo pasar a su domicilio a recibir su abono como me pidió, nada más me confirma por aquí`] },
    corto: { visita: [`Paso ${cuandoTxt} por su abono, nada más me confirma`] } }),
  // Quiere liquidar, sin oferta del PAX: lo revisas; una sola petición (verlo).
  liquidar: () => ({ id: 'liquidar', nota: true, nombre: 'Lo de liquidar su cuenta', sit: ['visita', 'seguimiento'], paso: true, sinAbono: true,
    clave: /liquid/i, claveTxt: 'que revisas lo de liquidar su cuenta',
    idea: { visita: 'Le dices que con gusto revisas lo de liquidar su cuenta, que eso lo autoriza el banco, y que si gusta pasas a su domicilio para revisarlo. Sin cifras ni porcentajes: solo que lo revisas.' },
    ej: { visita: ['Sobre liquidar su cuenta, con gusto lo reviso, eso lo autoriza directamente el banco, si gusta paso a su domicilio para revisarlo',
                   'Con gusto le reviso lo de liquidar su cuenta, los detalles los autoriza el banco, nada más me dice a qué hora paso a su domicilio para revisarlo'] },
    corto: { visita: ['Con gusto le reviso lo de liquidar su cuenta, si gusta paso a su domicilio a revisarlo'] } }),
  // Pidió revisar una oferta (o un plan) y no hay nada del PAX: lo estás
  // revisando y le avisas. Sin abono y sin cifras: una sola cosa.
  revisando: plan => {
    const lo = plan ? 'Lo que me pidió para su cuenta' : 'Lo de la oferta que me pidió';
    return { id: 'revisando', nota: true, nombre: 'Lo estoy revisando', sit: ['visita', 'seguimiento'], sinPaso: true, sinAbono: true,
      clave: /revis/i, claveTxt: 'que lo que te pidió ya lo estás revisando',
      idea: { visita: `Le dices que ${plan ? 'lo que te pidió para su cuenta' : 'lo de la oferta que te pidió'} ya lo estás revisando, que eso lo autoriza el banco y que en cuanto tengas respuesta le avisas. Hoy no le pides abono ni le das cifras.` },
      ej: { visita: [`${lo} ya lo estoy revisando, eso lo autoriza el banco, en cuanto tenga respuesta le aviso`,
                     `Ya estoy revisando ${minus(lo)}, eso lo autoriza directamente el banco, en cuanto tenga respuesta le aviso por aquí`] },
      corto: { visita: [`${lo} ya lo estoy revisando, en cuanto tenga respuesta le aviso`] } };
  },
  // Pidió información y no hay monto ni días que darle: se los ofreces.
  info: () => ({ id: 'info', nota: true, nombre: 'Le paso el monto', sit: ['visita', 'seguimiento'], sinPaso: true, sinAbono: true,
    clave: /por\s+aqu[ií]|domicilio/i, claveTxt: 'que con gusto le pasas el monto de su atraso por aquí o en su domicilio',
    idea: { visita: 'Le dices que con gusto le pasas el monto de su atraso, y que nada más te diga si por aquí o en su domicilio. Sin cifras ni desglose.' },
    ej: { visita: ['Con gusto le paso el monto de su atraso, nada más me dice si por aquí o en su domicilio'] },
    corto: { visita: ['Con gusto le paso el monto de su atraso, me dice si por aquí o en su domicilio'] } }),
  // No quiere que pases a su domicilio: que te avise por aquí. Sin paso ni hora.
  poraqui: () => ({ id: 'poraqui', nota: true, nombre: 'Me avisa por aquí', sit: ['visita', 'seguimiento'], sinPaso: true,
    clave: /\bme\s+avisa\b|\bpor\s+aqu[ií]\b/i, claveTxt: 'que nada más te avise por aquí',
    idea: { visita: 'Le dices que, si tiene oportunidad de dar algún abono, nada más te avise por aquí. No le pones hora ni le ofreces pasar a su domicilio.',
            seguimiento: 'Le dices que, si aún no ha pagado y tiene oportunidad de dar algún abono, nada más te avise por aquí. No le pones hora ni le ofreces pasar a su domicilio.' },
    ej: { visita: ['Si tiene oportunidad de dar algún abono, nada más me avisa por aquí',
                   'Si le es posible dar algún abono, nada más me avisa por aquí'],
          seguimiento: ['Si aún no ha pagado y tiene oportunidad de dar algún abono, nada más me avisa por aquí'] },
    corto: { visita: ['Si tiene algún abono, nada más me avisa por aquí'],
             seguimiento: ['Si aún no paga y tiene su abono, nada más me avisa por aquí'] } }),
  // Pidió una oferta y el gestor trae lo del PAX (va en lugar de ANGULOS_OFERTA).
  pidioOferta: { id: 'pidiooferta', nota: true, nombre: 'Como me pidió, lo revisé', clave: /autoriz/i, claveTxt: 'que, como te pidió, revisaste su cuenta y lo tienes autorizado',
    ej: { visita: ['Como me pidió, revisé su cuenta y le tengo autorizado «…», si le interesa con gusto paso a su domicilio el día de hoy',
                   'Como me pidió, revisé su cuenta y le tengo autorizado «…», si le interesa con gusto paso hoy a su domicilio a recibir su pago'],
          seguimiento: ['Como me pidió, revisé su cuenta y le tengo autorizado «…», si aún no ha pagado y le interesa, con gusto paso a su domicilio'] } },
};

// El día de la semana (o «mañana») que dice una cláusula, como lo dice el
// mensaje, y a cuántos días está. «el 15»: el día del mes (`pasado` si ya
// pasó este mes). «El lunes dijo que hoy pagaría»: cuenta lo que dijo, no
// cuándo lo dijo.
// (r5) Lo que acompaña al día cambia cuál es: «el sábado pasado» ya pasó
// ({ pasado }); «el otro sábado», «el sábado de la otra semana», «el próximo
// viernes» o «el viernes que viene» dichos el jueves, «el viernes 9» si este
// viernes no es 9, y dos días a escoger («el vie o sab», «hoy o mañana», «el sábado
// si no el lunes») no se saben ({ dudoso }). Con eso la promesa, el pedido, el
// plazo y el contacto van como texto: no se afirma ni se exige un día.
const REF_DIA = `(?:pasado\\s+manana|manana|hoy|${DIA_TXT_RX}|el\\s+\\d{1,2})`;
const DOS_DIAS = new RegExp(`\\b${REF_DIA}\\s+(?:o|u|si\\s+no|o\\s+si\\s+no|o\\s+a\\s+mas\\s+tardar|a\\s+mas\\s+tardar)\\s+(?:(?:el|para\\s+el|hasta\\s+el)\\s+)?(?:pasado\\s+manana|manana|hoy|pasado|${DIA_TXT_RX}|\\d{1,2})\\b`);
function diaDeClausula(k, diaHoy, fecha) {
  const d = diaDeClausula0(k, diaHoy, fecha);
  if (!d) return d;
  if (DOS_DIAS.test(k)) return { ...d, dudoso: true };
  if (!d.dia) return d;
  const D = d.dia;
  if (new RegExp(`\\b${D}s?\\s+pasad[oa]\\b|\\bpasad[oa]\\s+${D}\\b`).test(k)) return { ...d, pasado: true };
  if (new RegExp(`\\botr[oa]\\s+${D}\\b|\\b${D}s?\\s+de\\s+la\\s+(?:otra|proxima|siguiente|sig)\\s+semana\\b|\\b${D}s?\\s+de\\s+la\\s+semana\\s+que\\s+(?:viene|entra)\\b`).test(k)) return { ...d, dudoso: true };
  if (d.dist <= 1 && new RegExp(`\\b(?:proximo|prox|sig|siguiente)\\s+${D}\\b|\\b${D}\\s+que\\s+(?:viene|entra)\\b`).test(k)) return { ...d, dudoso: true };
  const num = k.match(new RegExp(`\\b${D}\\s+(\\d{1,2})\\b`));
  if (num && /^\d{4}-\d{2}-\d{2}$/.test(String(fecha)) && d.dist < 7) {
    const f = new Date(Date.parse(fecha + 'T12:00:00Z') + d.dist * 864e5);
    if (f.getUTCDate() !== Number(num[1])) return { ...d, dudoso: true };
  }
  return d;
}
function diaDeClausula0(k, diaHoy, fecha) {
  const dicho = k.match(/\b(?:dijo|dice|comento|menciono|aviso|prometio)\s+que\s+(.+)$/);
  if (dicho) { const d = diaDeClausula(dicho[1], diaHoy, fecha); if (d) return d; }
  if (/\bpasado\s+manana\b/.test(k)) return { txt: 'pasado mañana', dist: 2 };
  if (/\bmanana\b/.test(k.replace(/\b(?:la|esta)\s+manana\b/g, ''))) return { txt: 'mañana', dist: 1 };
  const m = k.match(new RegExp(`\\b(?:(?:el|este|los|para\\s+el|hasta\\s+el|el\\s+proximo)\\s+)?${DIA_TXT_RX}s?\\b`));
  if (m) {
    const hoy = IDX_DIA[sinAcentos(diaHoy || '')];
    const dist = hoy === undefined ? 7 : (IDX_DIA[m[1]] - hoy + 7) % 7;
    return { txt: dist === 0 ? 'hoy' : dist === 1 ? 'mañana' : 'el ' + DIAS_NOTA[m[1]], dist, dia: m[1] };
  }
  const n = k.match(/\bel\s+(?:dia\s+)?(\d{1,2})\b(?!\s*(?:de\s+)?(?:ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic))/);
  const dom = Number(String(fecha).slice(8, 10)) || 0;
  if (n && dom && Number(n[1]) >= 1 && Number(n[1]) <= 31) {
    const d = Number(n[1]);
    // Ya pasó si cae en los 15 días de atrás: «el 20» dicho el 28 (o «el 30»
    // dicho el 1, del mes anterior). «El 5» dicho el 28 es el mes que viene.
    return d === dom ? { txt: 'hoy', dist: 0 } : d === dom + 1 ? { txt: 'mañana', dist: 1 }
      : { txt: `el día ${d}`, dist: 7, pasado: (d < dom && dom - d <= 15) || d - dom > 15 };
  }
  return /\bhoy\b/.test(k) ? { txt: 'hoy', dist: 0 } : null;
}

// (r4) El día de lo que dijo ANTES: «el martes quedó de depositar mañana»,
// «antier dijo que paga mañana», «la semana pasada dijo que el sábado»: ese
// «mañana» o ese sábado se cuentan desde que lo dijo; si ya pasó o no se sabe,
// { dudoso } (va como texto). «El lunes dijo que paga el sábado» sí es este
// sábado. «El lunes dijo que paga», sin más, no es el lunes («el sábado quedó de
// pagar», sí: con «quedó» el día de antes suele ser el de pagar).
const DICHO_ANTES = /\b(ayer|antier|antiayer|antes\s+de\s+ayer|semana\s+pasada|otro\s+dia|hace\s+(?:\w+\s+)?dias|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b(?:\s+pasado)?(?:\s+\w+){0,3}?\s+((?:me\s+|le\s+|nos\s+)?(?:dijo|comento|menciono|aviso|prometio|pidio|quedo|queda|quedamos))\b/;
// (r5) La promesa sin día con un cuándo que ya pasó —«quedó de pagar ayer», «iba a
// pagar antier», «… hace dos días», «… la semana pasada»— no sigue abierta: va
// como texto. (Si ese cuándo es el de cuando lo dijo, «ayer dijo que paga», es DICHO_ANTES.)
const PASADO_RX = /\b(?:ayer|antier|antiayer|anoche|antes\s+de\s+ayer|hace\s+(?:\w+\s+){0,2}(?:dias|semanas?)|semana\s+pasada|fin\s+de\s+semana\s+pasado)\b/;
function diaDicho(k, d, diaHoy, fecha) {
  const m = k.match(DICHO_ANTES);
  if (!m) return { d };
  const tras = k.slice(m.index + m[0].length);
  const dt = diaDeClausula(tras, diaHoy, fecha);
  if (!dt) return { d: /qued/.test(m[2]) || !tras.trim() ? d : null };   // («el sábado paga, dijo»: el día es el de pagar)
  const rel = tras.replace(/\b(?:la|esta)\s+manana\b/g, '').match(new RegExp(`\\b(?:pasado\\s+manana|manana|${DIA_TXT_RX})\\b`));
  if (!rel || (dt.txt === 'hoy' && !dt.dia)) return { d: dt };   // «el 5», «hoy»: no es relativo
  const hoy = IDX_DIA[sinAcentos(diaHoy || '')];
  const a = m[1] === 'ayer' ? 1 : /^(?:antier|antiayer|antes)/.test(m[1]) ? 2
    : IDX_DIA[m[1]] !== undefined && hoy !== undefined ? ((hoy - IDX_DIA[m[1]] + 7) % 7 || 7) : 0;
  if (!a || !rel[1] || hoy === undefined) return { dudoso: true };
  return ((IDX_DIA[rel[1]] - (hoy - a + 7) % 7 + 7) % 7 || 7) >= a ? { d: dt } : { dudoso: true };
}

// Cuándo fue tu último intento (o la promesa incumplida), como lo dice la
// entrada: «ayer», «el lunes», «el martes 22 de septiembre». '' si no lo dice
// o si fue hoy. `fecha` 'AAAA-MM-DD' de hoy.
export function fechaDeIntento(k, fecha, diaHoy) {
  if (/\b(?:antier|antiayer|antes\s+de\s+ayer)\b/.test(k)) return 'antier';
  if (/\bayer\b/.test(k)) return 'ayer';
  if (/\bla\s+semana\s+pasada\b/.test(k)) return 'la semana pasada';
  const hoy = /^\d{4}-\d{2}-\d{2}$/.test(String(fecha)) ? new Date(fecha + 'T12:00:00Z') : null;
  let d = 0, m = null;
  const mt = k.match(/\b(\d{1,2})\s+(?:de\s+)?(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\b/);
  const mn = k.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-]\d{2,4})?\b/);
  if (mt) { d = Number(mt[1]); m = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'].indexOf(mt[2] === 'set' ? 'sep' : mt[2]); }
  else if (mn) { d = Number(mn[1]); m = Number(mn[2]) - 1; }
  else if (hoy) {
    // «el 28», «el día 28», «el martes 22» (con el número: «el martes» a secas es otra semana).
    const md = k.match(new RegExp(`\\bel\\s+(?:(?:dia|${DIA_TXT_RX})\\s+)?(\\d{1,2})\\b`));
    if (md) { d = Number(md[2]); m = hoy.getUTCMonth() - (d > hoy.getUTCDate() ? 1 : 0); }
  }
  if (hoy && d >= 1 && d <= 31 && m !== null && m >= -1 && m <= 11) {
    let y = hoy.getUTCFullYear();
    if (m < 0) { m += 12; y -= 1; }
    let f = new Date(Date.UTC(y, m, d, 12));
    // Una fecha por venir es un error de dedo: no se lleva al año pasado.
    if (f > hoy) return '';
    if (f.getUTCMonth() !== m || f.getUTCDate() !== d) return '';     // «31 de septiembre»
    if (f.toISOString().slice(0, 10) === fecha) return '';
    return `el ${DIAS_SEMANA[f.getUTCDay()]} ${d} de ${MESES[m]}`;
  }
  const w = k.match(new RegExp(`\\b${DIA_TXT_RX}(\\s+pasado)?\\b`));
  if (w) return 'el ' + DIAS_NOTA[w[1]] + (w[2] || sinAcentos(diaHoy) === w[1] ? ' pasado' : '');
  return '';
}

/**
 * Lee la nota del gestor por tipo. Devuelve null sin nota, o:
 *   cats / diag    los tipos que reconoció y qué cambió (las pruebas y gestor.notaLeida)
 *   si / no        ángulos que prefiere / que quita (ids de ANGULOS)
 *   fijo           la oración propia de la nota (ANGULOS_NOTA), en lugar del ángulo
 *   fijoOferta     con la oferta del PAX: «Como me pidió, revisé su cuenta…»
 *   cuando         { dia, franja, hora } del lado del cliente (su promesa, su franja)
 *   soloConteste   no contestó: el ángulo es «con que me conteste»
 *   intento        cuándo le escribiste («el martes 22 de septiembre»): va en la entrada
 *   llamada        el intento fue llamada («le marqué…»)
 *   cuenta         'contacto' (pidió que le escribieras) · 'info' (pidió información)
 *   contactoHoy    «Como me pidió, le escribo hoy…» (sin «hoy» si pidió otro día)
 *   tipo           'noPuede' (cede) · trato: la oración fija de trato · segundo: id de SEGUNDOS
 *   sinMonto       «no mencionar el monto» · sinHoy: nada para hoy · sinCeder: sin «un parcial»
 *   sinPaso        el cierre no dice «…para pasar hoy»
 *   acuerdo        la promesa incumplida, como hecho («El lunes quedamos en un abono.»)
 *   busca / sit / tono   textos del prompt que cambian
 *   prohibir       lo que el mensaje no puede decir (lo revisa vGestor)
 *   resto          lo que ningún lector reconoce (entra como en la v429)
 * Opciones: dia, hora, fecha (de hoy), presion, extension, solucion (la
 * alternativa elegida), oferta (lo del PAX), monto, dias y sugerido (si la
 * base lleva cifra). Con Presión Alta manda el chip: quedan prohibir,
 * sinMonto, la entrada, la oración de la cuenta y el acuerdo.
 */
export function leerNotaGestor(nota, { dia: diaHoy = '', hora = 12, fecha = '', presion = 'media', extension = 'normal',
  solucion = 'auto', oferta = '', monto = 0, dias = 0, sugerido = 0, nombre = '' } = {}) {
  const nombres = new Set(sinAcentos(nombre).split(/\s+/).filter(Boolean));
  const t = notaNormal(nota);
  if (!t) return null;
  // Las cláusulas: sin partir «3 y media» ni «y no dio» (la promesa y su
  // incumplimiento van juntos). Se parte la nota tal cual (lo que nadie
  // reconoce entra al prompt con sus acentos) y cada cláusula se lee normalizada.
  // («dio $1,500»: la coma de miles no parte.)
  const partes = String(nota).split(/[;!?\n]|[,.:](?!\d)|\s(?:pero|e)\s|\sy\s(?!media\b|cuarto\b|no\b|nada\b|domingos?\b)/i).map(x => x.trim()).filter(Boolean);
  // «el viernes le pagan y abona»: el pago sin día propio va con su cobro (el día es el del cobro).
  for (let i = partes.length - 1; i > 0; i--) {
    const b = notaNormal(partes[i]);
    if (new RegExp('^' + PAGA_SOLO_NUESTRO).test(b) && !DIA_PROPIO_RX.test(b) && L_INGRESO.test(notaNormal(partes[i - 1]))) partes.splice(i - 1, 2, partes[i - 1] + ' y ' + partes[i]);
  }
  const kn = partes.map(notaNormal);
  const r = { cats: [], diag: [], si: null, no: [], fijo: null, fijoOferta: null, cuando: null, soloConteste: false, intento: '', llamada: false,
    cuenta: '', contactoHoy: true, tipo: '', trato: '', segundo: '', sinMonto: false, sinHoy: false, sinCeder: false, sinPaso: false, sinUsar: false,
    acuerdo: '', busca: '', sit: '', tono: '', prohibir: [], resto: [] };
  const cat = (id, d) => { if (!r.cats.includes(id)) { r.cats.push(id); if (d) r.diag.push(d); } };
  const prohibe = (src, txt) => { if (src && !r.prohibir.some(p => p.src === src)) r.prohibir.push({ src, flags: 'i', txt }); };
  const sis = [];
  const fijos = [];
  const alta = presion === 'alta';
  const dom = Number(String(fecha).slice(8, 10)) || 0;
  const hoyIdx = IDX_DIA[sinAcentos(diaHoy)];
  // Lo que el gestor dice de SU paso (cuandoDeNota) gana: con él, el día del
  // cliente no mueve el paso y las oraciones con otro día no van.
  const pasoGestor = cuandoDeNota(nota, diaHoy, hora);
  // «En estos días» (hoy no pasas) no choca con un día que viene: «hoy no trae
  // dinero, queda de dar abono el sábado» va el sábado (si no, la promesa se perdía).
  // (Si tu ausencia dice que dura, «esta semana no paso», «toda la semana ando en
  // Jaumave», «estoy de vacaciones», ningún día que viene es tuyo: «en estos días».)
  const ausenciaLarga = kn.some(x => (NIEGA_NOTA_RX.test(x) || AUSENTE_NOTA_RX.test(x)) && /\bsemana\b|\bvacaciones\b|\bincapacit\w*|\bdescanso\b|\bhasta\b|\bdias\b/.test(x));
  const conPasoGestor = d => !pasoGestor || (d !== null && ((pasoGestor.dia || '') === (d || '') || (pasoGestor.dia === 'en estos días' && !!d && !ausenciaLarga)));
  const silencio = notaDiceSilencioIA(t);
  // Otra persona que contesta o habla (en cualquier cláusula: «contestó su esposa,
  // dijo que hoy paga»): lo que se dijo o pidió pudo ser de ella, y al titular
  // no se le atribuye («Como me comentó», «Como me pidió», «quedamos»). La que
  // solo se nombra («vive con su mamá») cuenta en su cláusula y en la que sigue
  // sin sujeto.
  // (r4: si él no estaba y la nota nombra a otra persona, lo que se dijo pudo ser de ella.)
  // (r5: con las formas de terceroR5 —el aval, su jefe, «me dijeron», «contestó Rosy»—.)
  const terceroEnN = x => !!terceroEn(x) || terceroR5(x, nombres);
  const hablaTercero = kn.some(x => terceroEnN(x) && L_HABLA_TERCERO.test(x))
    || (kn.some(x => /\bno\s+(?:estaba|estuvo|se\s+encontraba|lo\s+encontre|la\s+encontre)\b/.test(x)) && kn.some(x => terceroEnN(x)));
  const terceroDe = i => terceroEnN(kn[i]) || hablaTercero || (i > 0 && terceroEnN(kn[i - 1]) && SIGUE_TERCERO.test(kn[i]));
  // La oferta ya se cerró («le dije que no», «no aplica»): nada de «lo que me pidió».
  const ofertaCerrada = kn.some(x => L_CIERRE_OFERTA.test(x));
  // «Siempre paga tarde», «buena gente pero no paga»: no es buen cliente.
  const buenaNo = L_BUENA_NO.test(t);
  let franjaCuando = null, liquida = false, pideOferta = false, pidePlan = false, pidePrev = false, turno = false, noVisita = false;
  let caidaLeida = false;
  const restoIdx = [];
  const ingresos = [];
  // Lo del PAX es un plan: sus pagos y su plazo van tal cual.
  const paxEsPlan = /\bplan\b|\bpagos?\b|\babonos?\b|\bsemanal|\bquincenal|\bmensual|\d\s*(?:semanas|quincenas|meses)\b/i.test(String(oferta || ''));
  const franjasNegadas = [];

  for (const [i, parte] of partes.entries()) {
    const k = kn[i];
    if (!k) continue;
    let ok = false, aResto = false;
    const tercero = terceroDe(i), nFijos = fijos.length;
    // Lo que ya leían la v423–v429 (se molesta, ya pagó, su paso) es reconocido;
    // del paso, solo si de verdad se lee algo («no me regresó la llamada» no es tu paso).
    if (MOLESTO_RX.test(k) || YA_PAGO_RX.test(k)
        || (notaHablaDelPaso(k) && (cuandoDeNota(k, diaHoy, hora) || AUSENTE_NOTA_RX.test(k) || /\ba\s+las?\s+\d/.test(k)))) ok = true;
    // Un pedido negado («no quiere que pase», «no le interesa la oferta») entra como texto.
    const niega = NIEGA_PIDE.test(k);
    const negada = niega || MOLESTO_RX.test(k);
    // Lo preguntó o lo dijo el gestor (r4): nada de esta cláusula es de él.
    const gestorHabla = PREGUNTA_GESTOR.test(k) || LO_DIJO_GESTOR.test(k);
    // Pide él (no un pendiente tuyo como «ver si quiere un plan», ni otra persona).
    // «… y si hay descuento»: la pregunta sigue de la cláusula anterior.
    const pide = !negada && !tercero && !gestorHabla && !L_PENDIENTE.test(k) && (L_PIDE.test(k) || (pidePrev && /^si\b/.test(k)));
    pidePrev = pide;
    // (r4) ¿Lo deshace esta cláusula («… y no va a poder») o una que sigue sin
    // otro día («…, siempre no», «… pero luego dijo que no»)?
    const colaK = k.slice(k.replace(/\s+y\s+(?:no\b|nada\b(?!\s+(?:mas|que|de)\b)).*$/, '').length);
    const deshecho = (d, extra) => (!!colaK && (DESHACE.test(colaK.trim()) || (!!extra && extra.test(colaK))))
      || kn.slice(i + 1).some(x => (DESHACE.test(x) || (!!extra && extra.test(x))) && !(esPromesa(x) && !NIEGA_PAGO.test(x))
        && (!DIA_PROPIO_RX.test(x) || (!!d && (diaDeClausula(x, diaHoy, fecha) || {}).txt === d.txt)));
    const pideVale = pide && !deshecho(null);

    // No contestó: «con que me conteste» y, si dice cuándo le escribiste, la entrada lo dice.
    if (silencio && (notaDiceSilencioIA(k) || L_INTENTO.test(k))) {
      ok = true; cat('noContesta', 'no contestó: el ángulo es «con que me conteste»');
      if (!r.intento) {
        // El día de una promesa no es el de tu intento («quedó de pagar el lunes y no contesta»).
        const kP = k.replace(/\s+y\s+(?:no|nada)\b.*$/, '');
        const kI = esPromesa(kP) ? k.slice(kP.length) : k;
        // (Con otra persona en la cláusula —«le marqué a su esposa el lunes»— el intento no fue a él.)
        // (r5: sin tu verbo de escribir o marcar, la fecha va solo si la cláusula no
        // cuenta nada más que el silencio: «no contesta desde el lunes», «no contestó
        // los de ayer». «Me escribió / me marcó el lunes», «el despacho le marcó el
        // lunes», «le dejé recado», «el lunes lo vi en el mercado… y no contesta», no.)
        const f = L_DEL_CLIENTE.test(kI) || terceroEnN(kI) || A_OTRO.test(kI) || (!L_INTENTO.test(kI) && L_EN_PERSONA.test(kI))
          || (!L_MIO.test(kI) && !soloSilencio(kI)) ? '' : fechaDeIntento(kI, fecha, diaHoy);
        if (f) { r.intento = f; r.llamada = L_LLAMADA.test(kI); r.diag.push(`la entrada dice cuándo le ${r.llamada ? 'marcaste' : 'escribiste'} (${f})`); }
      }
      prohibe('\\bno\\s+(?:me\\s+)?(?:ha\\s+|h?a\\s+)?(?:contest|respond)\\w*|\\bsin\\s+respuesta\\b|\\ben\\s+visto\\b|\\bignor\\w*|\\bmis\\s+(?:mensajes|llamadas)\\b', 'que no contestó no se le reclama ni se le cuenta');
    }
    if (L_ECONOMICA.test(k)) {
      ok = true; cat('economica', 'le cuesta pagar: el ángulo cede');
      r.tipo = 'noPuede';
      if (extension === 'detallado') { sis.push(['aviso', 'hora', 'recorrido']); r.segundo = 'completo'; }
      else sis.push(['parcial', 'alamano']);
      r.no.push('hoymismo', 'busco', 'programado');
      // («Si se le complica ponerse al corriente», de la alternativa «Plan de pagos», sí va.)
      prohibe(TRABAJ_CLIENTE + '|\\bempleo\\b|\\bchamba\\b|\\bsueldo\\b|\\bmaquila\\w*|\\bsituaci[oó]n\\b|\\bcomplicad\\w*|\\bcomplicaci\\w*|\\bdif[ií]cil\\w*|\\bdesemple\\w*|\\blas\\s+horas\\b|\\bdespid\\w*', 'lo que le pasa con su trabajo o su dinero no se le dice (la nota es tuya)');
    }
    if (L_DELICADO.test(k)) {
      ok = true; cat('delicado', 'algo personal delicado: sin prisa y sin mencionarlo');
      const emb = L_EMBARAZO.test(k);
      sis.push(emb ? ['hora', 'aviso'] : ['hora']);
      r.no.push('hoymismo', 'busco', 'programado', 'diapago');
      if (extension === 'detallado' && !emb) r.segundo = 'completo';
      r.tono = 'Tono cálido y sin prisa.';
      prohibe('p[eé]same|condolenc|\\bmam[aá]' + FIN + '|\\bmadre\\b|fallec|recuper|\\bsalud\\b|embaraz|\\bbeb[eé]' + FIN + '|operaci|\\boperad[oa]|cirug|hospital|enferm|lament|dif[ií]cil|pront[oa]\\s+(?:se\\s+)?(?:mejor|recuper)|\\bduelo\\b|\\bluto\\b|divorci|\\bse\\s+separ|c[aá]rcel|detenid|\\bpreso\\b|\\baliv[ií]', 'lo personal de la nota no se menciona');
    }
    const ter = k.match(L_TERCEROS);
    if (ter) {
      ok = true; cat('terceros', 'habla de otra persona: no se menciona ni se le deja recado');
      const quien = ter[1] || ter[2] || '';
      prohibe(SALIDA_TERCERO + (quien ? '|' + palabraRx(quien) : ''), 'el mensaje es para el titular: no se menciona a otra persona ni se deja recado');
    }
    const lugares = [...new Set([...k.matchAll(L_LUGAR)].map(m => m[1]))];
    if (lugares.length) {
      ok = true; cat('lugar', 'un lugar que no es su domicilio: no se menciona');
      prohibe(lugares.map(palabraRx).join('|'), 'un lugar de la nota: el abono se recibe en su domicilio y el lugar no se menciona');
    }
    if (L_TURNO.test(k)) {
      ok = true; turno = true; cat('turno', 'su horario: él dice la hora');
      sis.push(['hora']); r.no.push('hoymismo');
    } else {
      const f = k.match(L_FRANJA);
      if (f) {
        const negada = f[1] || f[3];
        const fr = negada ? (negada === 'manana' ? 'tarde' : negada === 'tarde' ? 'manana' : '') : f[2];
        // «Ahí lo encuentro en la mañana» (en el mercado): es la de ese lugar, no tu paso a su domicilio.
        // (Revisión 3: solo el tramo de la franja. «Nomás en la tarde xq en la
        // mañana está en la maquila»: la razón habla de otra parte del día;
        // «llega en la tarde de trabajar en la obra» y «ahí en su casa» son su casa.)
        const segF = k.split(/\s(?:porque|xq|pq|por\s+que|ya\s+que|pues)\s/).find(x => x.includes(f[0])) || k;
        const otroLugar = !negada && !/^llega\b/.test(f[0]) && (L_EN_LUGAR.test(segF)
          || (/\b(?:ahi|alli|alla)\b(?!\s+(?:en|por)\s+(?:su|la)\s+casa\b)/.test(segF) && kn.some(x => L_EN_LUGAR.test(x))));
        ok = true;
        if (otroLugar) cat('lugar', 'un lugar que no es su domicilio: no se menciona');
        else cat('franja', 'la parte del día en que está: el paso va ahí');
        if (otroLugar) ;   // (no se sabe cuándo está en su domicilio: ni paso ni ángulo)
        else if (fr === 'tarde' || fr === 'manana') {
          // Ya pasó esa parte del día: mañana.
          const pasada = fr === 'manana' ? hora >= 12 : hora >= 19;
          franjaCuando = franjaCuando || { dia: pasada ? 'mañana' : '', franja: 'en la ' + (fr === 'manana' ? 'mañana' : 'tarde'), hora: '' };
        } else if (!negada) sis.push(['hora']);
        if (negada) {
          const src = negada === 'manana' ? '\\b(?:en|por)\\s+la\\s+ma[ñn]ana\\b' : negada === 'tarde' ? '\\b(?:en|por)\\s+la\\s+tarde\\b' : '\\b(?:en|por)\\s+la\\s+noche\\b';
          prohibe(src, 'la parte del día en que no está no se menciona');
          franjasNegadas.push({ fr: negada, src });
        }
      }
    }
    const fd = k.match(L_FINDE);
    if (fd && (/\bentre\s+semana\b/.test(k) || !L_FINDE_NO.test(k))) {
      ok = true; cat('finde', 'solo está el fin de semana');
      // («solo está los sábados»: un solo día; ese día sí está.)
      const fd1 = fd[1] || fd[2];
      const enCasa = fd1 ? hoyIdx === IDX_DIA[fd1] : hoyIdx === 0 || hoyIdx === 6;
      if (!enCasa && !pasoGestor) fijos.push({ prio: 6, ang: ANGULOS_NOTA.finde(), sinHoy: true,
        busca: 'Que te diga qué día del fin de semana lo encuentras para pasar a su domicilio por su abono. Sin presionar y sin preguntarle directo: se lo ofreces.',
        sit: 'Entre semana no lo encuentras en su domicilio: el paso es el fin de semana.' });
      prohibe('\\bentre\\s+semana\\b|\\bsolo\\s+(?:est[aá]|lo\\s+encuentro|la\\s+encuentro)\\b', 'cuándo está en su casa no se le dice');
    }
    // No quiere que pases a su domicilio: la cláusula entra como texto y la oración no ofrece pasar.
    if (!lugares.length && (L_NO_VISITA.test(k) || (CIERRE_V477 && L_NO_VISITA_V477.test(k))) && !L_NO_VISITA_FUERA.test(k)) { noVisita = true; cat('noVisita', 'no quiere que pases a su domicilio: no se le ofrece pasar'); }
    // («pidió que pasara a la tienda donde trabaja» no es su domicilio; «que la buscara por whats» es contacto.)
    const pv = !negada && !gestorHabla && !lugares.length && !L_CONTACTO.test(k) && L_PIDEVISITA.test(k);
    if (pv || L_CONFIRMA.test(k)) {
      ok = true;
      // Pidió otro momento que no es hoy («la otra semana», «cuando cobre») o una
      // hora de hoy que ya pasó («a las 5», a las 8 de la noche): no es «hoy puedo
      // pasar como me pidió»; va como texto. Si lo que ya pasó es la parte del día
      // («que pasara en la tarde»), el paso va mañana en esa parte (abajo).
      const d = pv ? diaDeClausula(k, diaHoy, fecha) : null;
      const hc = pv ? horaDeClausula(k, hora) : null;
      // (r5: la parte del día del pedido, no la de su razón: «pidió que pasara mañana
      // porque / que en la mañana no está» no es «mañana en la mañana, como me pidió».)
      const mPv = pv ? k.match(L_PIDEVISITA) : null;
      const f = pv ? (mPv[0] + ' ' + sinRazon(k.slice(mPv.index + mPv[0].length))).match(/\b(?:en|por)\s+la\s+(manana|tarde|noche)\b/) : null;
      // (r3: sin día propio y con una promesa vigente de otro día en la nota —«quedó de
      // dar abono el sábado, dijo que lo buscara en la tarde»—, la tarde es la de ese
      // día: no es «hoy en la tarde, como me pidió». Va como texto y gana la promesa.)
      const diaVecino = pv && !d && kn.some((x, j) => j !== i && esPromesa(x) && !NIEGA_PAGO.test(x) && !L_NO_PAGO.test(x)
        && (dx => !!dx && dx.txt !== 'hoy' && !dx.pasado && !dx.dudoso)(diaDeClausula(x, diaHoy, fecha)));
      const iPv = pv ? k.search(/\b(?:pidio|pide|quiere|dijo)\s+que\b/) : -1;
      const otroMomento = pv && ((!d && L_NO_HOY.test(k)) || (!!d && (d.dudoso || (d.pasado && !!d.dia))) || diaVecino || L_OTRO_DIA.test(k) || (iPv > 0 && DIA_DEL_PEDIDO.test(k.slice(0, iPv)))
        || (!!hc && hc.pasada && !f && (!d || d.txt === 'hoy'))
        // (r4: un cuándo que no se leyó, o la hora que la oración no lleva.)
        || !RESTO_PEDIDO.test(sinRazon(k.slice(mPv.index + mPv[0].length))) || (!f && /\b(?:a|despues\s+de|antes\s+de)\s+las?\s+\d/.test(k) && !(hc && hc.ahora)));
      cat('pideVisita', !pv ? 'falta que te confirme' : otroMomento ? 'pidió que pasaras en otro momento: va como texto' : 'pidió que pasaras: que te confirme');
      if (otroMomento || (pv && deshecho(d, VISITA_FALLIDA))) { aResto = true; prohibe(CITA_PEDIDO, CITA_PEDIDO_TXT); }
      else if (pv) {
        const fr = f ? 'en la ' + (f[1] === 'manana' ? 'mañana' : f[1]) : '';
        // Lo pidió para hoy (o sin día) en una parte del día que ya pasó: mañana, en esa parte (como la franja).
        const pasada = !(d && d.txt !== 'hoy') && f && (f[1] === 'manana' ? hora >= 12 : f[1] === 'tarde' && hora >= 19);
        const dia = d && d.txt !== 'hoy' ? d.txt : pasada ? 'mañana' : '';
        if (conPasoGestor(dia)) fijos.push({ prio: 1, atribuye: true, ang: ANGULOS_NOTA.confirma([dia || 'hoy', fr].filter(Boolean).join(' '), !!pasada), pedidoSinDia: !dia && !fr, i, parte,
          cuando: dia || fr ? { dia, franja: fr, hora: '' } : null,
          busca: `Que te confirme si pasas ${[dia || 'hoy', fr].filter(Boolean).join(' ')} a su domicilio por su abono${pasada ? '' : ', como te pidió'}.` });
      }
      // «si todavía no ha pagado» es el condicional que mandan los ejemplos de
      // Seguimiento (recorrido, parcial, aviso, conteste): no es reclamo.
      prohibe('\\bno\\s+(?:me\\s+)?(?:ha\\s+)?confirmad\\w*|(?<!\\bsi\\s+)\\btodav[ií]a\\s+no\\b|\\bsigo\\s+esperando\\b|\\bquedamos\\b', 'lo que sigue abierto no se reclama ni se da por cerrado');
    }
    // «quedó de pagar el lunes y no pagó» / «… y nada»: la promesa es lo de antes.
    const kPromesa = k.replace(/\s+y\s+(?:no\b|nada\b(?!\s+(?:mas|que|de)\b)).*$/, '');
    // (La promesa caída, «me dejó plantado», «se le complicó», solo si una
    // promesa la tomó como suya; si no, entra como texto, como antes de leerla.)
    if ((L_NO_PAGO.test(k) || L_SIGUE_SIN.test(k)) && esPromesa(t) && (caidaLeida || !L_CAIDA_RX.test(k))) ok = true;
    if (esPromesa(kPromesa, kn[i - 1]) && !NIEGA_PAGO.test(kPromesa) && !YA_PAGO_RX.test(kPromesa) && !gestorHabla) {
      ok = true;
      // Incumplida: el no pago va en la misma cláusula («y no me pagó», «y nada») o
      // en una posterior sin día propio («quedó de pagar el lunes, no pagó»). Un
      // «no estuvo» de otra visita o «no pagó, dice que el sábado paga» no la vuelven incumplida.
      // Una promesa por venir («dijo que mañana paga», «dice que paga el sábado»)
      // solo la vuelve incumplida el no pago firme: «no pudo», «no le dio tiempo»
      // o «no estuvo» hablan de otra vez.
      const d0 = diaDeClausula(kPromesa, diaHoy, fecha), dd = diaDicho(kPromesa, d0, diaHoy, fecha);
      const d = dd.dudoso ? d0 : dd.d;
      // (La de «hoy» vence hoy: no es por venir. «dijo que hoy paga, no pudo» es
      // incumplida. «El sábado» dicho un sábado, no: la nota pudo ser de antes.)
      // (r4: «en la tarde», «al rato» sin día también son de hoy.)
      const deHoy = (!!d && d.dist === 0 && !d.dia && /\bhoy\b/.test(kPromesa)) || (!d && /\b(?:en|por)\s+la\s+(?:tarde|noche)\b|\bal\s+rato\b|\bmas\s+tarde\b/.test(kPromesa));
      const porVenir = !deHoy && ((d && !d.dia && d.dist >= 1 && d.dist <= 2) || PROMESA_PRESENTE.test(kPromesa));
      const cola = k.slice(kPromesa.length);
      // «, todavía nada» o «sigue sin pagar» con la promesa de hoy o mañana: aún no vence.
      const porVencer = d && !d.dia && !d.pasado && d.dist <= 2;
      const enMisma = porVenir ? L_NO_PAGO_FIRME : L_INCUMPLIDA, enOtra = porVenir ? (d ? L_NO_PAGO_FIRME : L_FIRME_O_CAIDA) : L_NO_PAGO;
      // (r4: la cola con su propio día —«dijo que el sábado paga y no le alcanzó
      // hoy», «… y no pudo ahorita / esta semana»— habla de ese día, no de la
      // promesa por venir; como «…, esta semana no pudo» en otra cláusula.)
      const colaCae = !!cola && L_COLA_CAIDA.test(cola) && !DIA_PROPIO_RX.test(cola) && !/\b(?:ahorita|esta\s+semana)\b/.test(cola);
      const incumplida = enMisma.test(k) || colaCae || Y_NADA_RX.test(k) || kn.slice(i + 1).some(x =>
        ((enOtra.test(x) && !(porVenir && OTRA_VEZ_RX.test(x))) || (L_SIGUE_SIN.test(x) && !porVencer)) && !DIA_PROPIO_RX.test(x));
      // (r5) Ya la cumplió —«… y sí pagó», «ya me pagó», «cumplió», «sí dio», «ya lo
      // hizo», «ya me mandó foto», escritos sin acento—: no sigue abierta. Va como texto.
      const cumplida = CUMPLIO_RX.test(k) || kn.slice(i + 1).some(x => CUMPLIO_RX.test(x) && !(esPromesa(x) && !NIEGA_PAGO.test(x)));
      if (cumplida) {
        cat('promesa', 'la nota dice que ya la cumplió: va como texto');
        aResto = true;
      } else if (incumplida) {
        caidaLeida = true;
        cat('promesaIncumplida', 'promesa incumplida: va una vez, como hecho');
        const f = fechaDeIntento(kPromesa, fecha, diaHoy);
        if (f && !tercero) r.acuerdo = `${mayus(f)} quedamos en un abono.`;
        sis.push(['hora', 'aviso']); r.no.push('hoymismo');
      } else if (deshecho(d, deHoy ? SIN_PARA_HOY : null) || CONDICION_PROMESA.test(kPromesa)
          // (Por venir con «no juntó», «se le complicó» suelto: ¿de cuál? No se sabe.)
          || (porVenir && kn.slice(i + 1).some(x => L_CAIDA_RX.test(x) && !DIA_PROPIO_RX.test(x)))) {
        cat('promesa', 'la nota la deshace o la condiciona: va como texto');
        aResto = true;
      } else if (dd.dudoso) {
        cat('promesa', 'el día lo dijo antes y no se sabe cuál es: va como texto');
        aResto = true;
      } else if ((d && (d.pasado || d.dudoso)) || (!d && PASADO_RX.test(kPromesa) && !DICHO_ANTES.test(kPromesa)) || (silencio && d && d.dist > 1) || kn.slice(i + 1).some(x => RETRACTA.test(x)) || kn.slice(i + 1).some(x => CAMBIO_DIA.test(x)
          && ((dx => !!dx && (!d || dx.txt !== d.txt))(diaDeClausula(x, diaHoy, fecha)) || OTRO_PLAZO.test(x)))) {
        // (r3: «quedó de pagar el lunes, ahora dice que el viernes»: el día cambió;
        // la oración fija no afirma el viejo ni la revisión lo exige. Va como texto.)
        // Un día que ya pasó («quedó de pagar el 30», dicho el 1) o una promesa de
        // hace días con «no contesta»: no se le ofrece ese día; va como texto.
        cat('promesa', 'la promesa ya pasó o no contesta desde entonces: va como texto');
        aResto = true;
      } else {
        // «dijo que en la tarde me paga», «al rato paga»: hoy, en esa franja.
        // (r5: también con «hoy»: «dijo que hoy en la tarde paga» es hoy en la tarde.)
        const franjaP = !d || (d.txt === 'hoy' && !d.dia && /\bhoy\b/.test(kPromesa)) ? (kPromesa.match(/\b(?:en|por)\s+la\s+(tarde|noche)\b/) || [])[1] : '';
        const hoyRato = !d && (franjaP || /\bal\s+rato\b|\bmas\s+tarde\b/.test(kPromesa));
        const dia = hoyRato ? '' : !d ? null : d.txt === 'hoy' ? '' : d.txt;
        // (r3: «le depositan» es su sueldo, no su depósito: «hoy le depositan y me paga».)
        const dep = L_DEPOSITO.test(kPromesa.replace(RETIRO_RX, ' ').replace(/\ble\s+(?:deposit|transfier)\w*/g, ' '));
        // (r4: sin día leído y con un cuándo que no se leyó, o con la hora que la
        // oración no lleva —«nada más me dice a qué hora» se la pediría—: texto.)
        // (r5: y «después de las 5», «tipo 5», «a eso de las 5», «5pm», «17 hrs», «entre 4
        // y 5», «saliendo de trabajar», con día o sin él.)
        if (!dep && ((dia === null && TIEMPO_SIN_LEER.test(kPromesa)) || HORA_DADA.test(kPromesa))) { cat('promesa', 'dijo que da su abono con un cuándo que no se leyó: va como texto'); aResto = true; }
        else {
        cat('promesa', dep ? `dijo que deposita${dia === null ? '' : ' ' + (dia || 'hoy')}: que te mande su comprobante`
          : dia === null ? 'dijo que da su abono: que te diga cuándo pasas' : `dijo que da su abono ${dia || 'hoy'}: «como me comentó», pasas ese día`);
        if (franjaP && !dep && !(franjaP === 'tarde' && hora >= 19)) franjaCuando = franjaCuando || { dia: '', franja: 'en la ' + franjaP, hora: '' };
        // (r4: con su día, la parte del día que dijo va con él: «no está en la mañana,
        // el sábado en la mañana paga» es el sábado en la mañana, no la otra franja.)
        // (r5: solo la del tramo de la promesa y sin negar. «…el sábado porque en la
        // mañana no está», «…paga que en la mañana trabaja», «…el sábado no está en la
        // mañana», «…que no pase en la mañana»: esa no es su parte del día; la otra, si
        // la hay, la pone L_FRANJA. «…el sábado que pase en la tarde», sí.)
        const tramoD = kPromesa.replace(/\s(?:porque|xq|pq|por\s+que|ya\s+que|pues)\s.*$/, '')
          .replace(/(\b(?:paga|pagar|pagaria|pagara|abona|abonar|abonaria|da|dar|daria|deposita|depositar|abono|pago)\b.*?)\s(?:que|q)\s(?!(?:(?:lo|la|le)\s+)?(?:pase|pasara|pasen|vaya|fuera|busque|buscara|visite)\b).*$/, '$1');
        const franjaD = dia && !dep ? ([...tramoD.matchAll(/\b(?:en|por)\s+la\s+(manana|tarde|noche)\b/g)].find(m =>
          !/\b(?:no|nunca|trabaj\w*)\s+(?:\w+\s+){0,2}$/.test(tramoD.slice(0, m.index))
          && !/^\s+(?:no\b(?!\s+(?:en|por)\b)|trabaj)/.test(tramoD.slice(m.index + m[0].length))) || [])[1] : '';
        if (conPasoGestor(dia)) fijos.push({ prio: 5, atribuye: true, ang: dep ? ANGULOS_NOTA.deposito(dia) : ANGULOS_NOTA.comento(dia),
          cuando: dia ? { dia, franja: franjaD ? 'en la ' + (franjaD === 'manana' ? 'mañana' : franjaD) : '', hora: '' } : null, dep, promesaDia: !!dia, promesaSinDia: dia === null && !dep, i, parte,
          busca: dep ? 'Que te mande la foto de su comprobante cuando haga el depósito que te comentó. No le pides otra cosa ni le ofreces pasar.'
            : dia === null ? 'Que te diga qué día y a qué hora pasas a su domicilio por el abono que te comentó. Sin presionar y sin preguntarle directo: se lo ofreces.'
            : `Que ${dia || 'hoy'} pases a su domicilio a recibir el abono que te comentó. Sin presionar y sin preguntarle directo: se lo ofreces.`,
          sit: dep ? `Te comentó que${dia === null ? '' : ' ' + (dia || 'hoy')} hace su depósito.`
            : dia === null ? 'Te comentó que podría dar su abono, sin decir cuándo.' : `Te comentó que ${dia || 'hoy'} podría dar su abono: el mensaje le ofrece pasar ese día.` });
        }
      }
      prohibe(NO_RECLAMO, 'lo que él dijo se ofrece, no se le recuerda como trato ni compromiso');
    }
    if (L_PLAZO.test(k) && !gestorHabla) {
      ok = true;
      // (r4: «el lunes pidió que le esperara hasta el viernes»: el lunes no es el plazo.)
      const dP = diaDicho(k, diaDeClausula(k, diaHoy, fecha), diaHoy, fecha), d = dP.d || null;
      // Más allá de la otra semana («hasta fin de mes», «la quincena», «2
      // semanas», «15 días», «el 5 del mes que entra», «hasta noviembre»): él dice qué día, sin
      // «de la próxima semana» ni un día de este mes (le acortaría el plazo).
      const largo = !/\b(?:otra|proxima|siguiente|una|1)\s+semana\b/.test(k)
        && /\bmes\b|\b(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b|\bquincena\b|\b(?:[2-9]|dos|tres|cuatro|par\s+de)\s+semanas\b|\b(?:[1-9]\d|diez|quince|veinte|treinta)\s+dias\b/.test(k);
      // «Esta semana no puede, el sábado sí», «esta semana no le alcanza, el
      // viernes da algo»: con otro día en la nota, «te pidió que le esperes a la
      // próxima semana» le quita ese día (o la promesa). Va como texto (revisión 3).
      const otroDia = /\besta\s+semana\s+no\b/.test(k) && ((d && d.txt !== 'hoy') || kn.some((x, j) => j !== i && diaDeClausula(x, diaHoy, fecha)));
      if (otroDia || dP.dudoso || (d && (d.dudoso || (d.pasado && d.dia)))) aResto = true;
      else if (largo || /\bsemana\b/.test(k) || !d || d.txt === 'hoy') {
        const sem = largo ? '' : ' de la próxima semana';
        cat('plazo', `pidió que le esperes: él dice qué día${sem}`);
        if (!pasoGestor) fijos.push({ prio: 4, ang: ANGULOS_NOTA.quedia(largo), sinHoy: true, plazoSinDia: !largo && !d, i, parte,
          busca: `Que te diga qué día${sem} pasas a su domicilio por su abono. Sin presionar y sin preguntarle directo: se lo ofreces.`,
          sit: `Te pidió que le esperes${largo ? ' más tiempo' : ' a la próxima semana'}: no le pides nada para hoy y no le das la respuesta por cerrada.` });
      } else {
        cat('plazo', `pidió que le esperes: el paso va ${d.txt}`);
        if (conPasoGestor(d.txt)) fijos.push({ prio: 4, atribuye: true, ang: ANGULOS_NOTA.comento(d.txt), cuando: { dia: d.txt, franja: '', hora: '' },
          busca: `Que ${d.txt} pases a su domicilio a recibir su abono. Sin presionar y sin preguntarle directo: se lo ofreces.` });
      }
      // (Con «Plan de pagos» elegido, el plan sí se dice: es la alternativa. Y
      // «qué pasó con sus pagos», de «Saber qué pasó», tampoco es un plan.)
      // (r3: con un plan del PAX, el plan y sus pagos van tal cual —«un plan de 4
      // pagos», «en 4 pagos»—, y lo que el PAX trae no se tacha.)
      const altsPlazo = ['\\bquedamos\\b', '\\bplazo\\b', '\\bchance\\b', '\\besper\\w*', '\\bpr[oó]rroga\\b',
        ...(solucion === 'plan' || paxEsPlan ? [] : ['\\bplan\\b', '\\ben\\s+(?:\\w+\\s+)?pagos\\b'])].filter(x => !(oferta && new RegExp(x, 'i').test(String(oferta))));
      prohibe(altsPlazo.join('|'), 'el plazo no se concede, no se niega y no se vuelve trato');
    }
    if (L_INGRESO.test(k)) {
      ok = true; cat('ingreso', 'cuándo cobra: no se menciona');
      const n = (k.match(/\bel\s+(?:dia\s+)?(\d{1,2})\b/) || [])[1];
      const d = diaDeClausula(k.replace(/\bel\s+(?:dia\s+)?\d{1,2}\b/g, ''), diaHoy, fecha);
      let cerca;
      if (n) cerca = dom === Number(n) || dom === Number(n) + 1;
      else if (/\bquincena\b/.test(k)) cerca = [15, 16, 30, 31, 1].includes(dom);
      else if (d && d.dia) cerca = d.dist === 0 || d.dist === 6;
      else cerca = true;
      if (!cerca) { sis.push(['hora']); r.no.push('hoymismo', 'diapago'); }
      // (Con Presión Alta manda el chip: su «hoy mismo» va. Y el número no casa
      // dentro de una cifra con miles, «$1,500».)
      // (r3: lo que trae el PAX —«cada quincena», «vigencia 15 días», «4 pagos»—
      // se copia tal cual: eso no se prohíbe. Y «a las 10» es la hora de tu paso.)
      const delPax = x => !!oferta && new RegExp(x, 'i').test(String(oferta));
      const alts = ['\\bquincena\\b', '\\bsueldo\\b', '\\bcobr[ae]\\b', '\\ble\\s+pagan\\b', '\\braya\\b', ...(cerca || alta ? [] : ['\\bhoy\\s+mismo\\b'])].filter(x => !delPax(x));
      const nSuelto = n ? `(?<!\\d|\\d[,.])(?<!\\ba\\s{1,3}las?\\s{1,3})${n}(?!\\d|[,.]\\d)` : '';
      if (nSuelto && !delPax(nSuelto)) alts.push(nSuelto);
      const src = alts.join('|');
      prohibe(src, 'cuándo cobra no se menciona');
      if (n && src) ingresos.push({ n, src });
    }
    if (L_BUENA.test(k) && !buenaNo) {
      ok = true; cat('buena', 'buen cliente: trato de confianza, sin ceder');
      r.no.push('parcial', 'alamano', 'hoymismo', 'busco'); sis.push(['aviso', 'recorrido', 'hora']);
      r.trato = 'Gusto en saludarlo nuevamente.'; r.tono = 'Tono cálido, de confianza: ya se conocen.'; r.sinCeder = true;
      prohibe('\\bcumpl\\w*|\\bpuntual\\w*|\\bbuen\\s+cliente\\b|\\bsiempre\\b|\\bnunca\\s+falla\\b|\\besta\\s+vez\\b', 'el buen historial cambia el tono; no se dice');
    }
    if (L_PREVIO.test(k) && !YA_PAGO_RX.test(k)) {
      ok = true; cat('previo', 'ya hubo trato: sin la cifra de la nota');
      r.trato = r.trato || 'Gusto en saludarlo nuevamente.'; sis.push(['aviso', 'hora', 'recorrido']); r.no.push('hoymismo');
      // (La que el gestor pide con un chip, el Pago sugerido o el PAX, sí va.)
      // (r3: todas las del PAX, también las cortas: «Plan de 4 pagos».)
      const delChip = [String(Math.round(Number(sugerido) || 0)), ...(String(oferta || '').match(/\d[\d,.]*/g) || []).map(x => x.replace(/\D/g, ''))];
      const cifras = [...new Set((k.match(/\d[\d,.]*/g) || []).map(x => x.replace(/\D/g, '')).filter(x => x && !delChip.includes(x)))];
      prohibe(`${cifras.map(c => `(?<!\\d|\\d[,.])${c.length > 3 ? c.replace(/(\d)(?=(\d{3})+$)/g, '$1,?') : c}(?!\\d|[,.]\\d)|`).join('')}\\bsemana\\s+pasada\\b|\\bla\\s+vez\\s+pasada\\b|\\bcomo\\s+la\\s+(?:vez|semana)\\b|\\botr[oa]s?\\s+\\$`, 'la cifra de la nota no se usa ni se le recuerda lo que dio');
    }
    // Liquidar, oferta o plan: si la nota la cerró («le dije que no») o él no la
    // quiere, la cláusula entra como texto (con la categoría y lo que prohíbe).
    const abierta = !ofertaCerrada && !negada;
    if (L_LIQUIDAR.test(k) && !/\bya\s+liquid|\b(?:lo|la)\s+liquidaron\b/.test(k)) {
      if (abierta) ok = true;
      const quiere = abierta && (pideVale || (!tercero && !gestorHabla && L_OFRECE.test(k) && !deshecho(null)));
      cat('liquidar', quiere ? 'quiere liquidar: lo revisas, sin cifras ni descuento' : 'liquidar: sin cifras ni descuento');
      if (quiere) liquida = true;
    }
    if (L_OFERTA.test(k)) {
      if (abierta) ok = true;
      cat('oferta', pideVale && abierta ? 'pidió una oferta: la revisas, sin cifras ni descuento' : 'oferta o descuento: sin cifras');
      if (pideVale && abierta) pideOferta = true;
    }
    if (L_PLAN.test(k)) {
      if (abierta) ok = true;
      cat('plan', pideVale && abierta ? 'pidió un plan: lo revisas, sin cifras' : 'plan: sin cifras');
      if (pideVale && abierta) pidePlan = true;
      // (Con un plan del PAX, sus pagos y su plazo van tal cual.)
      if (!paxEsPlan)
        prohibe('\\b\\d+\\s+(?:pagos|abonos|semanas|quincenas|meses)\\b|\\bpagos\\s+de\\b', 'el plan no lleva cifras ni número de pagos (lo autoriza el PAX)');
    }
    if (pide && !pideVale && (L_LIQUIDAR.test(k) || L_OFERTA.test(k) || L_PLAN.test(k))) aResto = true;
    if (!negada && !tercero && !gestorHabla && L_CONTACTO.test(k)) {
      // Solo si pidió que fuera hoy (o no dijo cuándo): «que le marcara el lunes» o
      // «la otra semana» no es «le escribo hoy»; entra como texto.
      // Tampoco «a fin de mes», «cuando cobre» ni «en la noche» si aún no es de noche.
      const d = diaDeClausula(k, diaHoy, fecha);
      const hc = horaDeClausula(k, hora);
      const mC = k.match(L_CONTACTO);
      if (deshecho(d)) { aResto = true; prohibe(CITA_PEDIDO, CITA_PEDIDO_TXT); }
      else if ((!d || (d.txt === 'hoy' && !d.dudoso && !d.pasado)) && !/\bsemana\b/.test(k) && !(!d && L_NO_HOY.test(k)) && !L_OTRO_DIA.test(k) && (!hc || hc.ahora)
          && RESTO_PEDIDO.test(sinRazon(k.slice(mC.index + mC[0].length)))) {
        ok = true; cat('contacto', 'pidió que le escribieras: «Como me pidió, le escribo…»');
        r.cuenta = r.cuenta || 'contacto';
      } else prohibe(CITA_PEDIDO, CITA_PEDIDO_TXT);
    }
    if (!negada && !tercero && !gestorHabla && L_INFO.test(k) && !INFO_TOTAL.test(k) && !L_OFERTA.test(k) && !L_PLAN.test(k) && deshecho(null)) aResto = true;
    else if (!negada && !tercero && !gestorHabla && L_INFO.test(k) && !INFO_TOTAL.test(k) && !L_OFERTA.test(k) && !L_PLAN.test(k)) {
      ok = true; cat('info', 'pidió información: la oración de la cuenta se la da');
      r.cuenta = 'info';
      prohibe('\\bdesglos\\w*|\\bse\\s+compone\\b|\\bcapital\\b|\\bsemanas?\\s+(?:de\\s+atraso|vencid\\w*|atrasad\\w*)|\\bpagos?\\s+(?:vencid\\w*|atrasad\\w*|pendientes?)\\b', 'la cuenta no se le explica: sin desglose ni composición');
    }
    if (L_SINMONTO.test(k)) {
      ok = true; cat('sinMonto', 'no mencionar el monto: la cuenta va sin él');
      r.sinMonto = true;
      // (Lo que el gestor pide con un chip, el Pago sugerido o la oferta del PAX, sí lleva su cifra.)
      if (!(sugerido > 0) && !oferta) prohibe('\\$\\s*\\d|\\bpesos\\b', 'tu nota dice que no se menciona el monto');
    } else if (L_PENDIENTE.test(k)) {
      ok = true; cat('pendiente', 'un pendiente tuyo: no se le dice');
      const objs = k.replace(L_PENDIENTE, '').split(/\s+/).filter(w => w.length > 3 && !VACIAS.has(w) && !DEL_MENSAJE.has(w) && !RegExp(`^${DIA_TXT_RX}$`).test(w) && /^[a-z]+$/.test(w));
      if (objs.length) prohibe(objs.map(w => `\\b(?:su|el|la|un|una|los|las|sus)\\s+${palabraRx(w).slice(2)}`).join('|') + '|\\ble\\s+llevo\\b|\\bcomprobante\\s+oficial\\b', 'un pendiente tuyo de la nota no se le dice');
    }
    for (const f of fijos.slice(nFijos)) f.tercero = tercero;
    // Lo que preguntó o dijo el gestor y que se habría leído como suyo: como texto (r4).
    if (gestorHabla && (esPromesa(kPromesa, kn[i - 1]) || L_PIDE.test(k) || L_PIDEVISITA.test(k) || L_PLAZO.test(k) || L_CONTACTO.test(k) || L_INFO.test(k) || L_OFRECE.test(k))) aResto = true;
    if (!ok || aResto || niega) { r.resto.push(parte); restoIdx.push(i); }
  }

  // Liquidar, oferta o plan: lo autoriza el PAX. El descuento no se insinúa,
  // salvo que el gestor lo traiga (la alternativa «Liquidación» o el PAX).
  if (r.cats.some(x => x === 'liquidar' || x === 'oferta')) {
    if (!oferta && solucion !== 'liquidacion') prohibe(SIN_DESCUENTO, 'el descuento lo autoriza el PAX: no se ofrece ni se insinúa');
  }
  if (liquida || pideOferta || pidePlan) {
    if (oferta) { r.fijoOferta = ANGULOS_NOTA.pidioOferta; r.diag.push('lo del PAX va «como me pidió»'); }
    else if (solucion === 'auto') fijos.push(liquida
      ? { prio: 2, atribuye: true, ang: ANGULOS_NOTA.liquidar(), sinCeder: true,
          busca: 'Que sepa que revisas lo de liquidar su cuenta y que, si gusta, pasas a su domicilio a revisarlo. Lo que se autorice lo autoriza el banco.',
          prohibir: [['\\bparcial\\b|\\ba\\s+la\\s+mano\\b|\\bdar\\s+(?:un|alg[uú]n)\\s+abono\\b', 'liquidar va solo: sin pedirle además un abono']] }
      : { prio: 3, atribuye: true, ang: ANGULOS_NOTA.revisando(pidePlan && !pideOferta), sinCeder: true,
          busca: 'Que sepa que lo que te pidió ya lo estás revisando, que eso lo autoriza el banco y que en cuanto tengas respuesta le avisas. Hoy no le pides abono.',
          sit: `Te pidió revisar ${pidePlan && !pideOferta ? 'un plan para su cuenta' : 'si hay alguna oferta para su cuenta'}; todavía no tienes nada autorizado en el PAX.`,
          prohibir: [['\\babon\\w*|\\bparcial\\b|\\ba\\s+la\\s+mano\\b|\\bpas(?:o|ar)\\s+(?:a|por)\\s+su\\s+(?:domicilio|casa)\\b', 'lo que te pidió va solo: hoy no se le pide abono']] });
  }
  // Pidió información y además liquidar: el atraso no es lo que pidió (lo de
  // liquidar lo autoriza el PAX). La cuenta va normal.
  if (r.cuenta === 'info' && r.cats.includes('liquidar')) r.cuenta = '';
  // Con la fecha de tu intento en la entrada, la promesa incumplida no se
  // repite: un solo recordatorio.
  if (r.intento) r.acuerdo = '';
  // Pidió información y la base no trae cifra que darle: se la ofreces.
  const cifra = (monto > 0 && !r.sinMonto) || dias > 0 || sugerido > 0;
  if (r.cuenta === 'info' && !cifra) fijos.push({ prio: 7, ang: ANGULOS_NOTA.info(),
    busca: 'Que te diga si le pasas el monto de su atraso por aquí o en su domicilio.' });
  // No quiere que pases: fuera las oraciones que ofrecen pasar (su depósito y
  // lo que revisas, no); la suya va al final y lo quitado entra como texto
  // («queda de dar abono el sábado»). No le atribuye nada (otra persona en la
  // nota no la quita). Con Presión Alta, la oferta del PAX o «Abono parcial», manda el chip.
  let sinPasar = false;
  if (noVisita && !alta && !oferta && solucion !== 'abono') {
    for (let i = fijos.length - 1; i >= 0; i--) if (!['deposito', 'revisando'].includes(fijos[i].ang.id)) { fijos.splice(i, 1); sinPasar = true; }
    fijos.push({ prio: 8, ang: ANGULOS_NOTA.poraqui(),
      busca: 'Que dé su abono. Sin presionar y sin preguntarle directo: que te avise por aquí; no le pones hora ni le ofreces pasar a su domicilio.',
      prohibir: [['\\bpas(?:o|ar|e|arlo|ara)\\b|\\bpasar[eé]|\\bpasar[ií]a\\b|\\bdomicilio\\b|\\bsu\\s+casa\\b|\\bvisit\\w*|\\b(?:lo|la)\\s+(?:busco|encuentro)\\b|\\bme\\s+doy\\s+(?:una\\s+)?vuelta\\b', 'no quiere que pases a su domicilio: no se le ofrece pasar']] });
  }

  // La oración propia de la nota: la de más prioridad (pidió que pasaras >
  // liquidar > oferta > plazo > promesa > fin de semana > información). Con
  // la oferta del PAX, «Abono parcial» elegido o un «Pago sugerido» que la
  // oración no pide, manda el chip; el día de la nota se queda.
  // Con otra persona en la nota, las oraciones que le atribuyen algo al titular no van.
  // Lo que no dice cuándo cede ante lo que sí. Con la promesa con su día de otra
  // cláusula, el plazo sin día («esta semana no puede, quedó de pagar el sábado»)
  // y la promesa sin día («dijo que va a pagar, quedó para el sábado») no van, y
  // el pedido sin día ni hora («pidió que pasara, quedó para el sábado») entra
  // como texto: «Hoy puedo pasar… como me pidió» le atribuiría lo que no pidió.
  // Igual si la parte del día en que está ya pasó («pidió que pasara, solo está
  // en la mañana», a las 5): el paso va mañana en esa parte.
  // (r4: el plazo y el pedido ceden solo ante la promesa con día que va DESPUÉS.
  // Lo que viene después de la promesa pudo cambiarla: «quedó de pagar el sábado,
  // ahora pide más tiempo» no es «El sábado puedo pasar», y «quedó de pagar el
  // sábado, pide que le espere» tampoco es «qué día de la próxima semana»: los dos
  // van como texto. «… pero pidió que pasara hoy» es lo último que pidió: va.)
  const conDiaP = fijos.some(f => f.promesaDia), franjaPasada = !!franjaCuando && franjaCuando.dia === 'mañana' && !pasoGestor;
  const conDiaDespues = f => fijos.some(g => g.promesaDia && g.i > f.i);
  const aTexto = f => { let k = restoIdx.findIndex(x => x > f.i); if (k < 0) k = restoIdx.length; restoIdx.splice(k, 0, f.i); r.resto.splice(k, 0, f.parte); };
  const tras = fijos.filter(f => f.plazoSinDia && !conDiaDespues(f) && fijos.some(g => g.promesaDia && g.i < f.i));
  const cambiadas = fijos.filter(g => g.promesaDia && tras.some(f => g.i < f.i));
  for (let j = fijos.length - 1; j >= 0; j--) {
    const f = fijos[j];
    if (tras.includes(f) || cambiadas.includes(f)) {
      fijos.splice(j, 1); aTexto(f);
      r.diag = r.diag.map(x => tras.includes(f) && x.startsWith('pidió que le esperes: él dice qué día') ? 'pidió que le esperes después de dar un día: va como texto'
        : cambiadas.includes(f) && x.startsWith('dijo que da su abono ') ? 'dijo que da su abono, y después pidió que le esperes: va como texto' : x);
    } else if ((conDiaP && f.promesaSinDia) || (f.plazoSinDia && conDiaDespues(f))) {
      fijos.splice(j, 1);
      if (f.plazoSinDia) r.diag = r.diag.map(x => x.startsWith('pidió que le esperes: él dice qué día') ? 'pidió que le esperes: el paso va el día que dijo' : x);
    } else if (f.pedidoSinDia && (conDiaDespues(f) || franjaPasada)) {
      fijos.splice(j, 1); aTexto(f);
      r.diag = r.diag.map(x => x === 'pidió que pasaras: que te confirme' ? `pidió que pasaras, ${conDiaDespues(f) ? 'sin día: va como texto (el paso va el día que dijo)' : 'sin hora: va como texto (la parte del día en que está ya pasó)'}` : x);
    }
  }
  fijos.sort((a, b) => a.prio - b.prio);
  const usable = !alta && !oferta && solucion !== 'abono' ? fijos.find(f => !(sugerido > 0 && f.ang.sinAbono) && !(f.tercero && f.atribuye)) : null;
  if (!usable && !alta) { const conDia = fijos.find(f => f.cuando); if (conDia) r.cuando = conDia.cuando; }
  // Lo reconocido que el chip no dejó usar entra como texto (como en la v429).
  r.sinUsar = (!usable && !alta && !fijos.some(f => f.tercero && f.atribuye) && fijos.length > 0) || (sinPasar && !!usable && usable.ang.id === 'poraqui');
  if (usable) {
    const f = usable;
    r.fijo = f.ang;
    r.cuando = f.cuando || null;
    if (f.sinHoy) r.sinHoy = true;
    if (f.ang.sinPaso) r.sinPaso = true;
    if (f.sinCeder) r.sinCeder = true;
    if (f.busca) r.busca = f.busca;
    if (f.sit) r.sit = f.sit;
    for (const [src, txt] of f.prohibir || []) prohibe(src, txt);
  }
  // La franja del cliente: con la oración de la nota, solo si ofrece pasar.
  if (franjaCuando && !alta && !pasoGestor) {
    if (!r.fijo) r.cuando = franjaCuando;
    else if (r.fijo.paso && !(r.cuando && r.cuando.franja)) {
      const d = r.cuando ? r.cuando.dia : '';
      if (d || !franjaCuando.dia) r.cuando = { dia: d, franja: franjaCuando.franja, hora: '' };
    }
  }
  if (pasoGestor && !(pasoGestor.dia === 'en estos días' && r.cuando && r.cuando.dia)) r.cuando = null;
  // (r3: «no está en la tarde» es lo de siempre; si tu paso, lo que pidió o lo que
  // prometió es justo en la tarde, esa franja la exige la revisión: no se prohíbe.)
  const franjaDelPaso = sinAcentos([pasoGestor && pasoGestor.franja, r.cuando && r.cuando.franja].filter(Boolean).join(' '));
  for (const { fr, src } of franjasNegadas) if (new RegExp(`\\b${fr}\\b`).test(franjaDelPaso)) {
    const i = r.prohibir.findIndex(p => p.src === src);
    if (i >= 0) r.prohibir.splice(i, 1);
  }
  // Su horario no se le dice. La franja del paso la exige la revisión: la de TU
  // nota («trabaja de noche, paso en la mañana»), la que pidió o la parte del
  // día en que está («trabaja de noche, solo está en la mañana»). Esa no se prohíbe.
  if (turno) {
    const franjaPaso = sinAcentos([pasoGestor && pasoGestor.franja, r.cuando && r.cuando.franja].filter(Boolean).join(' '));
    const horario = ['\\bnoches?\\b', '\\btemprano\\b', '\\ben\\s+la\\s+ma[ñn]ana\\b'].filter(x => !new RegExp(x, 'i').test(franjaPaso));
    prohibe(TRABAJ_CLIENTE + '|\\bturno\\b|' + horario.map(x => x + '|').join('') + '\\bvelador\\b|\\bdescans\\w*|\\bduerm\\w*', 'su horario no se le dice ni se le pone hora');
  }
  // No contestó (de la nota): con que te conteste. Lo de la memoria sigue rotando.
  if (silencio && !alta && solucion !== 'abono') r.soloConteste = true;
  if (!alta && sis.length) {
    // Los ángulos que todos los tipos aceptan; si ninguno, los del primero.
    const comun = sis.reduce((a, b) => a.filter(x => b.includes(x)));
    r.si = comun.length ? comun : sis[0];
  }
  r.no = [...new Set(r.no)];
  // Al que no le toca ceder (buen cliente, liquidar, lo que pidió): sin «un parcial».
  if (r.sinCeder && r.tipo !== 'noPuede' && !alta) {
    if (!r.busca) r.busca = 'Que hoy dé su abono. Sin presionar y sin preguntarle directo: le ofreces pasar a su domicilio.';
    prohibe('\\bparcial\\b|\\baunque\\s+no\\s+sea\\b|\\blo\\s+que\\s+(?:tenga|pueda)\\b|\\ba\\s+la\\s+mano\\b|\\bno\\s+(?:es\\s+necesario|tiene\\s+que)\\s+(?:que\\s+)?(?:sea|ser)\\s+(?:el\\s+)?(?:pago\\s+)?completo', 'a este cliente no se le dice que puede ser menos');
  } else r.sinCeder = false;
  if (r.sinHoy && !alta) prohibe('\\bhoy\\b|\\bel\\s+d[ií]a\\s+de\\s+hoy\\b', 'no se le pide nada para hoy');
  // «cobra el 15, quedó de pagar el 15»: el paso va «el día 15» (la revisión lo
  // exige). Ese número sí va pegado a «día»; suelto, sigue siendo cuándo cobra.
  for (const { n, src } of ingresos) {
    const p = !alta && r.cuando && r.cuando.dia === `el día ${n}` && r.prohibir.find(x => x.src === src);
    if (p) p.src = src.replace('(?<!\\d|\\d[,.])', '(?<!\\d|\\d[,.]|d[ií]a\\s{1,3})');
  }
  // Con Presión Alta manda el chip: ni ángulo, ni día, ni trato de la nota.
  if (alta) Object.assign(r, { si: null, no: [], fijo: null, cuando: null, trato: '', sinHoy: false, sinPaso: false, sinCeder: false,
    busca: '', sit: '', tono: '', tipo: '', segundo: '', soloConteste: false });
  return r;
}

// ═════════════════════════════════════════════════════════════════
// LA SELECCIÓN (el código escoge, no el modelo)
// ═════════════════════════════════════════════════════════════════
function fnv(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
// v424: FNV-1a deja los bits bajos casi sin mezclar: con 8 ángulos (potencia de
// 2) el módulo solo veía los últimos dígitos y 40 clientes del mismo día caían
// en 4 ángulos. La mezcla final de murmur3 reparte todos los bits.
function mezclar(h) {
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16; return h >>> 0;
}
const mcd = (a, b) => b ? mcd(b, a % b) : a;
// El paso con que avanza cada cliente por la lista: coprimo con su largo, para
// que recorra todos y no todos los clientes en el mismo orden.
function paso(base, n) {
  const ps = []; for (let k = 1; k < Math.max(2, n); k++) if (mcd(k, n) === 1) ps.push(k);
  return ps.length ? ps[(base >>> 20) % ps.length] : 1;
}
const diasDesde2026 = fecha => Math.floor((Date.parse(fecha + 'T12:00:00Z') - Date.parse('2026-01-01T12:00:00Z')) / 86400000);

/**
 * El que toca hoy (`k`) y, si es de los evitados, el siguiente en el orden del
 * cliente (`p`, coprimo con el largo: los visita todos). Si todos están
 * evitados, el que toca.
 */
function tomar(lista, k, fuera, p = 1) {
  if (!lista.length) return null;
  const n = lista.length;
  const i0 = ((k % n) + n) % n;
  for (let j = 0; j < n; j++) {
    const x = lista[(i0 + j * p) % n];
    if (!fuera.has(x.id)) return x;
  }
  return lista[i0];
}

// v466 · Los ángulos que dicen dónde anda (PIDE_REQUERIDO) no van; los del
// parcial, solo si el gestor lo pide (parcialPedidoV466); los demás, con su pago
// en lugar de «algún abono» (sinParcialV466). En lugar de la zona, las dos
// razones que escogió Angel (ANGULOS_V466), que también toman lo que la nota
// prefería de la zona (siDeLaNotaV466).
const ANGULOS_ZONA_V466 = ['recorrido', 'aviso', 'programado'];
const conTextoV466 = a => ({ ...a,
  idea: Object.fromEntries(Object.entries(a.idea || {}).map(([k, v]) => [k, sinParcialV466(v)])),
  ej: Array.isArray(a.ej) ? a.ej.map(sinParcialV466) : Object.fromEntries(Object.entries(a.ej || {}).map(([k, v]) => [k, (v || []).map(sinParcialV466)])),
  ...(a.corto ? { corto: Object.fromEntries(Object.entries(a.corto).map(([k, v]) => [k, (v || []).map(sinParcialV466)])) } : {}) });
// Los de parcial traen la zona en un ejemplo («Hoy ando trabajando por su zona,
// si le es posible…»): ese ejemplo no va, y la idea de visita va sin ella.
const IDEA_SIN_ZONA_V466 = {
  parcial: { visita: 'Le dices que, si le es posible dar algún abono, aunque sea un parcial, con gusto pasas a su domicilio a recibirlo.' },
};
const sinZonaV466 = a => {
  const rx = new RegExp(ZONA_V466_SRC, 'i');
  const lista = v => { const f = (v || []).filter(x => !rx.test(x)); return f.length ? f : (v || []); };
  return { ...a,
    idea: Object.fromEntries(Object.entries(a.idea || {}).map(([k, v]) => [k, rx.test(v) ? ((IDEA_SIN_ZONA_V466[a.id] || {})[k] || v) : v])),
    ej: Array.isArray(a.ej) ? lista(a.ej) : Object.fromEntries(Object.entries(a.ej || {}).map(([k, v]) => [k, lista(v)])),
    ...(a.corto ? { corto: Object.fromEntries(Object.entries(a.corto).map(([k, v]) => [k, lista(v)])) } : {}) };
};
// Las dos razones que escogió Angel (9-oct: «Seguimiento a su cuenta» y
// «Revisando su cuenta»; «revisando», sin «cta», es la oración de la nota «lo
// estoy revisando»), como ángulos: lo que pide es su pago y pasar a su
// domicilio a recibirlo, como los demás. Cada ejemplo lleva «su pago» (ahí pone
// conSugerido la cantidad del Pago sugerido) y ninguno comparte 9 palabras
// seguidas con el de otro ángulo (la revisión lo tacharía como repetido).
export const ANGULOS_V466 = [
  {
    id: 'seguimientocta', nombre: 'Le doy seguimiento a su cuenta', sit: ['visita', 'seguimiento'],
    clave: /\bseguimiento\b/i, claveTxt: 'que le escribes para darle seguimiento a su cuenta',
    idea: {
      visita: 'Le dices que le escribes para darle seguimiento a su cuenta y que, si hoy puede hacer su pago, con gusto pasas a su domicilio a recibirlo.',
      seguimiento: 'Le dices que le escribes para darle seguimiento a su cuenta y que, si aún no ha pagado, con gusto pasas a su domicilio a recibir su pago.',
    },
    ej: {
      visita: [
        'Le escribo para darle seguimiento a su cuenta, si hoy puede hacer su pago con gusto paso a su domicilio a recibirlo',
        'Le doy seguimiento a su cuenta, si tiene oportunidad de hacer su pago hoy, con gusto paso por él',
      ],
      seguimiento: [
        'Le escribo para darle seguimiento a su cuenta, y si aún no ha pagado, con gusto paso a su domicilio por su pago',
        'Le doy seguimiento a su cuenta, si todavía no le ha sido posible pagar, con gusto paso por su pago',
      ],
    },
    corto: {
      visita: ['Le doy seguimiento a su cuenta, si hoy puede hacer su pago paso por él'],
      seguimiento: ['Le doy seguimiento a su cuenta, si aún no paga paso por su pago'],
    },
  },
  {
    id: 'revisandocta', nombre: 'Revisando su cuenta', sit: ['visita', 'seguimiento'],
    clave: /\brevis\w*/i, claveTxt: 'que estuviste revisando su cuenta',
    idea: {
      visita: 'Le dices que estuviste revisando su cuenta y que, si hoy puede hacer su pago, con gusto pasas a su domicilio a recibirlo.',
      seguimiento: 'Le dices que estuviste revisando su cuenta y que, si aún no ha pagado, con gusto pasas a su domicilio a recibir su pago.',
    },
    ej: {
      visita: [
        'Estuve revisando su cuenta y quise escribirle personalmente, si hoy tiene listo su pago me avisa y paso a recibirlo',
        'Revisando su cuenta quise escribirle, si hoy puede hacer su pago, usted me avisa y paso a su domicilio',
      ],
      seguimiento: [
        'Estuve revisando su cuenta y quise escribirle personalmente, si todavía no ha pagado me avisa y paso a recibir su pago',
        'Revisando su cuenta quise escribirle, si aún no le ha sido posible pagar, usted me avisa y paso por su pago',
      ],
    },
    corto: {
      visita: ['Revisando su cuenta quise escribirle, si hoy puede paso por su pago'],
      seguimiento: ['Revisando su cuenta quise escribirle, si aún no paga paso por su pago'],
    },
  },
];
// La oración propia de la nota («nada más me avisa por aquí si tiene
// oportunidad de dar algún abono»): con su pago, como los ángulos.
const fijoV466 = (f, c) => PIDE_REQUERIDO && f && !parcialPedidoV466(c) ? sinZonaV466(conTextoV466(f)) : f;
// Lo que la nota prefería de la zona («aviso», «recorrido»: el buen cliente, el
// trato de antes) va a las dos razones de Angel.
export const siDeLaNotaV466 = si => !PIDE_REQUERIDO || !Array.isArray(si) ? si
  : [...new Set(si.flatMap(id => id === 'aviso' || id === 'recorrido' ? ANGULOS_V466.map(a => a.id) : [id]))];
let _angulosV466 = null;
export function angulosBaseV466(c) {
  if (!PIDE_REQUERIDO) return ANGULOS;
  if (!_angulosV466) _angulosV466 = {
    sin: [...ANGULOS.filter(a => !ANGULOS_ZONA_V466.includes(a.id) && !a.cede).map(a => sinZonaV466(conTextoV466(a))), ...ANGULOS_V466],
    con: [...ANGULOS.filter(a => !ANGULOS_ZONA_V466.includes(a.id)).map(sinZonaV466), ...ANGULOS_V466],
  };
  return parcialPedidoV466(c, c && c.lectura) ? _angulosV466.con : _angulosV466.sin;
}

/** Los ángulos de cobro que aplican a este caso. */
export function angulosCobro(c) {
  const sit = c.situacion === 'seguimiento' ? 'seguimiento' : 'visita';
  const presion = c.presion || 'media';
  const base = angulosBaseV466(c);
  const conParcial = !PIDE_REQUERIDO || base.some(a => a.cede);
  return base.filter(a => a.sit.includes(sit)
    && (!a.tipos || a.tipos.includes(c.tipo))
    && (!a.fuera || !a.fuera.includes(c.tipo))
    && (!a.presion || a.presion.includes(presion))
    && (!a.sinPresion || !a.sinPresion.includes(presion))
    && (!a.cede || !(c.sugerido > 0))
    && (!a.si || a.si(c))
    // v429: la nota ya dice a qué hora pasas («a las 5»): no le pides la hora.
    && !(a.id === 'hora' && c.cuando && c.cuando.hora)
    // v431: lo que la nota quita (los lectores de la nota).
    && !(c.lectura && c.lectura.no && c.lectura.no.includes(a.id))
    // v466: si él pidió que le escribieras (o la información), «Como me pidió, le
    // escribo» ya es la razón: las dos de Angel sobran.
    && !(c.lectura && (c.lectura.cuenta === 'contacto' || c.lectura.cuenta === 'info') && ANGULOS_V466.some(x => x.id === a.id))
    // «Abono parcial» elegido en «Alternativa a ofrecer»: el ángulo es de parcial
    // (v466 también: el gestor lo pidió; si no quedara ninguno, vale como Automático).
    && (c.solucion !== 'abono' || a.cede || !conParcial));
}

/**
 * Qué le toca a este cliente este día. Cada pieza avanza con su propio
 * desfase del número del cliente, así que no se mueven juntas: el mismo
 * cliente recibe otro ángulo cada día, el cierre cambia aparte y dos clientes
 * del mismo día casi nunca reciben la misma combinación.
 *   evitar        ángulos de sus últimos mensajes (palancas 'gestor:<id>')
 *   evitarCierre  cierres de sus últimos mensajes ('gestor-cierre:<id>')
 */
export function elegirVariacion(c, { fecha, hora = 9, evitar, evitarCierre } = {}) {
  // Sin número de cliente, el teléfono (número libre) y si no, el nombre: con ''
  // todos caerían en el mismo ángulo.
  const base = mezclar(fnv(c.semilla || c.numCliente || c.nombre || ''));
  const d = diasDesde2026(fecha || '2026-01-01');
  const fuera = new Set([].concat(evitar || []).filter(Boolean));
  const fueraC = new Set([].concat(evitarCierre || []).filter(Boolean));
  const forma = c.forma || 'cobro';
  const sit = c.situacion === 'seguimiento' ? 'seguimiento' : 'visita';
  const presion = c.presion || 'media';
  // v461 r3 · Con el tono del chip, la presión elegida (no la encajada) escoge
  // el ángulo de «Saber qué pasó» y de la notificación, y el cierre de «Saber
  // qué pasó».
  const chipT = TONO_POR_PRESION ? (c.presionChip || presion) : '';

  let lista;
  if (forma === 'dialogo') lista = (chipT && ANGULOS_DIALOGO_POR_PRESION[chipT]) || ANGULOS_DIALOGO;
  else if (forma === 'documento') lista = (chipT && ANGULOS_DOC_POR_PRESION[chipT]) || ANGULOS_DOC;
  else if (forma === 'comprobante') lista = ANGULOS_COMPROBANTE;
  else if (forma === 'recado') {
    const modo = c.recadoModo || 'favor';
    lista = ANGULOS_RECADO.filter(a => a.modos.includes(modo));
    if (!lista.length) lista = ANGULOS_RECADO.filter(a => a.modos.includes('favor'));
  } else if (c.oferta) lista = c.lectura && c.lectura.fijoOferta ? [c.lectura.fijoOferta] : ANGULOS_OFERTA;
  else {
    lista = angulosCobro(c);
    // v431: la oración propia de la nota manda; si no, «con que me conteste» al
    // que no contestó, o los ángulos que la nota prefiere.
    const L = c.lectura;
    if (L && L.fijo) lista = [fijoV466(L.fijo, c)];
    else if (L && L.soloConteste && lista.some(a => a.id === 'conteste')) lista = lista.filter(a => a.id === 'conteste');
    else if (L && L.si) { const si = siDeLaNotaV466(L.si); const pref = lista.filter(a => si.includes(a.id)); if (pref.length) lista = pref; }
    // Presión Alta sin consecuencia: el peso lo pone el ángulo «que hoy quede».
    if (presion === 'alta' && c.consecuencia === null && sit === 'visita') lista = lista.filter(a => a.id === 'hoymismo');
  }
  if (!lista.length) lista = PIDE_REQUERIDO ? angulosBaseV466(c).filter(a => a.id === 'busco') : ANGULOS.filter(a => a.id === 'recorrido');
  const pa = paso(base, lista.length);
  // La ruta es semanal: con 7 ángulos (o 14) el mismo día de la semana caía
  // siempre en el mismo y la memoria solo alternaba tres. Se corre uno por semana.
  const semana = lista.length % 7 === 0 ? Math.floor(d / 7) : 0;
  const angulo = tomar(lista, base + d * pa + semana, fuera, pa);

  const cs = cierres(hora, { forma, sit, presion: forma === 'dialogo' && chipT ? chipT : presion, modo: c.recadoModo });
  const pc = paso(base >>> 3, cs.length);
  const cierre = tomar(cs, (base >>> 8) + d * pc, fueraC, pc);
  // La forma de la entrada, la oración (una larga o dos cortas), los ejemplos
  // que se enseñan, el trato y el segundo punto: cada uno con su desfase.
  const giro = n => ((base >>> n) + d) >>> 0;
  // El ejemplo avanza una vez por vuelta de ángulos (con `d`, un ángulo de dos
  // ejemplos salía siempre con el mismo para ese cliente).
  const ej = ((base >>> 12) + Math.floor(d / Math.max(1, lista.length))) >>> 0;
  // (r3: `solo`: la memoria no lo pudo cambiar —un solo ángulo, o todos los
  // que deja la nota ya gastados— y sale el de un mensaje reciente.)
  return { angulo, cierre, giro, ej, solo: lista.length === 1 || fuera.has(angulo.id) };
}

// ═════════════════════════════════════════════════════════════════
// EL PROMPT
// ═════════════════════════════════════════════════════════════════
// Lo que va entre comillas se copia. La lista de lo que no dice vive en
// ia-guardrail.js (la revisa vGestor) y el prompt la nombra de ahí.
export const NO_DECIR_GESTOR = NO_DECIR_GESTOR_IA;

// «saludarlo», «lo encuentro»…: a la clienta, en femenino.
function aSuTrato(t, la) {
  if (!la) return t;
  return t.replace(/\bsaludarlo\b/g, 'saludarla').replace(/\bescucharlo\b/g, 'escucharla').replace(/\btomarlo\b/g, 'tomarla')
    .replace(/\blo (encuentro|busco|tengo|puedo buscar)\b/g, 'la $1').replace(/\bLo busco\b/g, 'La busco');
}

// Con Pago sugerido, la cantidad entra a la oración del ángulo («su abono de $300»).
function conSugerido(t, monto) {
  if (!monto) return t;
  const rx = /\b(?:algún|un|su)\s+abono(?:\s+o\s+un\s+parcial)?\b|\balgo\s+de\s+su\s+abono\b/;
  if (rx.test(t)) return t.replace(rx, `su abono de ${monto}`);
  // v466 · Los ejemplos ya piden «su pago» (sinParcialV466): ahí va la cantidad.
  return PIDE_REQUERIDO && /\bsu\s+pago\b/.test(t) ? t.replace(/\bsu\s+pago\b/, `su pago de ${monto}`) : t;
}

// Escoge `n` de una lista empezando en `k` (para rotar los ejemplos).
function rotar(lista, k, n) {
  if (!lista || !lista.length) return [];
  const out = [];
  for (let i = 0; i < Math.min(n, lista.length); i++) out.push(lista[(k + i) % lista.length]);
  return out;
}

// La lista de lo que no se dice, como la lee el modelo.
function noDigas(lista) {
  return lista.filter(f => f.enPrompt !== false).map(f => f.nombre.replace(/ \(.*\)$/, '')).join(' · ');
}

// ── Variedad de ARGUMENTOS de cobranza, dependiente de chips ─────────
// Complementa el ángulo; no cambia cifras, ofertas, consecuencias,
// estructura obligatoria ni reglas de trato. Fuera del recado a terceros.
// La variante no agrega nuevos hechos: solo organiza hechos disponibles.
export const ARGUMENTOS_COBRANZA = true && process.env.CONVAU_ARGUMENTOS !== 'apagado';
export const EJES_COBRANZA = {
  cobro: [
    { id: 'estado', foco: 'El dato verificable de la cuenta es el punto de partida; después enlaza ese dato con una petición clara de su pago, sin repetir cifras ni desglosar el adeudo.' },
    { id: 'concretar', foco: 'Da prioridad al siguiente paso concreto para atender el pago requerido; aporta después el contexto comprobable que justifica el contacto, sin presión innecesaria.' },
    { id: 'coordinar', foco: 'Haz útil el contacto para coordinar la recepción del pago: pide una confirmación sobre su disponibilidad u horario, sin afirmar que ya hay visita acordada. Si el cierre ya ofrece pasar al domicilio, no vuelvas a ofrecerlo en el cuerpo.' },
    { id: 'verificar', foco: 'Distingue con claridad la verificación de un pago ya realizado y la necesidad de cubrirlo si sigue pendiente. No atribuyas respuestas, promesas ni pagos que no estén registrados.' },
    { id: 'facilitar', foco: 'Enfatiza una gestión práctica y respetuosa: qué necesita confirmar el cliente y cómo podrías facilitar la recepción del pago si él lo solicita. No inventes rutas, visitas ni dificultades personales.' },
    { id: 'siguiente', foco: 'Centra el cuerpo en una única decisión útil: confirmar cuándo podrá atender el pago o cómo desea coordinar su recepción. La petición y el dato del adeudo no deben aparecer varias veces.' },
  ],
  dialogo: [
    { id: 'escuchar', foco: 'Formula una pregunta abierta y respetuosa para entender qué ocurrió con la cuenta; sin pedir pago, monto, horario ni visita.' },
    { id: 'situacion', foco: 'Pregunta de forma sencilla por la situación actual de la cuenta sin dar por hecho problemas personales o falta de voluntad.' },
    { id: 'aclarar', foco: 'Explica brevemente que buscas aclarar el estado de la cuenta y deja una sola invitación concreta a explicar qué pasó.' },
    { id: 'respuesta', foco: 'Prioriza que la persona pueda contestar de forma cómoda y directa qué necesita que revises; no ofrezcas soluciones que todavía no estén autorizadas.' },
  ],
  comprobante: [
    { id: 'verificar', foco: 'Solicita el comprobante del pago que la persona dice haber realizado, explicando que servirá para revisar su registro, sin afirmar que ya se validó.' },
    { id: 'registro', foco: 'Enfoca el mensaje en contrastar el comprobante con lo que aparece registrado; no vuelvas a pedir dinero ni sugieras pasar a cobrar.' },
    { id: 'confirmacion', foco: 'Reconoce lo informado por la persona sin contradecirlo ni confirmarlo antes de verificar; pide el comprobante como único siguiente paso.' },
  ],
  documento: [
    { id: 'situacion', foco: 'Dedica el renglón libre a describir con sobriedad la situación de la cuenta, exclusivamente con los datos disponibles; no repitas el importe ya escrito.' },
    { id: 'atencion', foco: 'En los renglones libres, explica por qué se requiere una respuesta para atender el pendiente, sin amenazas ni afirmaciones jurídicas nuevas.' },
    { id: 'tramite', foco: 'Si hay renglones libres, enfócalos en el siguiente paso de atención o revisión posible, sin inventar procedimientos, plazos o autorizaciones.' },
  ],
};

/** Todos los chips llegan aquí con su valor efectivo; «Líneas exactas»
 * tiene prioridad sobre la extensión. Devuelve null si el interruptor cae. */
export function argumentoCobranzaPorChips(c, { semilla = '', fecha = '', recientes = [] } = {}) {
  if (!ARGUMENTOS_COBRANZA || !c || c.forma === 'recado') return null;
  const forma = String(c.forma || 'cobro');
  const pool = EJES_COBRANZA[forma] || EJES_COBRANZA.cobro;
  const nota = !!String(c.nota || '').trim();
  const alternativas = c.solucion && c.solucion !== 'auto';
  const sugerido = Number(c.sugerido) > 0;
  const oferta = !!String(c.oferta || '').trim();
  const presionReal = c.presionChip || c.presion;
  const noVisita = !!(c.lectura && (
    c.lectura.sinPaso ||
    Array.isArray(c.lectura.cats) && c.lectura.cats.includes('noVisita')
  ));
  const list = pool.filter(x => {
    if (forma !== 'cobro') return true;
    if (x.id === 'coordinar' && (nota || c.cuando || oferta || noVisita)) return false;
    if (x.id === 'facilitar' && (nota || oferta || alternativas || noVisita)) return false;
    if (x.id === 'verificar' && (oferta || presionReal === 'alta' && c.situacion !== 'seguimiento')) return false;
    if (x.id === 'siguiente' && (sugerido || oferta || alternativas || noVisita)) return false;
    return true;
  });
  const candidatos = list.length ? list : pool;
  const idRecientes = (Array.isArray(recientes) ? recientes : []).slice(-3);
  const llave = [semilla, fecha, forma, c.situacion, c.objetivo, presionReal, c.extension, c.solucion].join('|');
  const orden = candidatos.slice().sort((a,b)=>fnv(llave + '|' + a.id) - fnv(llave + '|' + b.id) || a.id.localeCompare(b.id));
  const plan = orden.find(x => !idRecientes.includes(x.id)) || orden[0];
  const lineas = Number(c.frases) > 0 ? Math.round(Number(c.frases)) : 0;
  const corto = lineas ? lineas <= 4 : c.extension === 'corto';
  const detallado = !lineas && c.extension === 'detallado';
  const detalle = corto
    ? 'Extensión corta o espacio limitado: una idea central, sin repetirla ni agregar apartados. Si hay líneas exactas, respétalas.'
    : detallado
      ? forma === 'cobro'
        ? 'Extensión detallada: desarrolla la idea principal y uno o dos apoyos DIFERENTES si hay datos verificables: estado de la cuenta, acción solicitada y coordinación de recepción cuando proceda. Evita relleno, desgloses y hechos inventados.'
        : forma === 'documento'
          ? 'Extensión detallada: desarrolla únicamente los renglones libres permitidos con argumentos distintos y verificables; no cambies títulos, fórmulas ni cláusulas.'
          : 'Extensión detallada: formula la pregunta o solicitud de comprobante con claridad y explica brevemente para qué necesitas la respuesta, sin añadir cobros ni visitas.'
      : 'Extensión normal: desarrolla la idea central con un apoyo verificable o una explicación práctica breve. Evita decir lo mismo dos veces.';
  // La FORMA efectiva manda sobre la situación visible en chips:
  // «ya pagó», «saber qué pasó» y documento jamás reciben una oferta de visita.
  const situacion = forma === 'comprobante'
    ? 'Comprobante: verifica lo que el cliente reporta como pagado; no vuelvas a cobrar ni ofrezcas pasar a su domicilio.'
    : forma === 'dialogo'
      ? 'Saber qué pasó: escucha y comprende la situación, sin pedir abonos ni visitas.'
      : forma === 'documento'
        ? 'Notificación formal: conserva su estructura y los renglones fijos; solo guía los renglones libres con información acreditada.'
        : noVisita
          ? 'La nota impide una visita: no ofrezcas pasar al domicilio ni pidas hora para acudir.'
          : c.situacion === 'seguimiento'
            ? 'No sé si ya pagó: no des por hecho que sigue sin pagar; ofrece verificar comprobante si procede y no afirmes que no contestó.'
            : 'Visita hoy: puedes ofrecer coordinar la recepción solo si corresponde, sin anunciar una visita no acordada.';
  const objetivo = forma === 'dialogo'
    ? 'El objetivo exclusivo es escuchar qué pasó: no propongas soluciones, importes ni acuerdos antes de conocer su respuesta.'
    : forma === 'comprobante'
      ? 'El objetivo exclusivo es comprobar el pago que la persona reportó: no solicites un pago adicional.'
      : forma === 'documento'
        ? 'El objetivo es informar formalmente y solicitar la respuesta permitida por el documento, sin cambiar sus cláusulas ni sus renglones fijos.'
        : c.objetivo === 'salida'
          ? 'Objetivo «Que acepte una salida»: describe solo caminos que el motor y los datos permitan; evita pedir una cifra distinta de la autorizada.'
          : 'Objetivo «Que pague hoy»: pide una respuesta concreta sobre el pago requerido, salvo que la situación, la nota o los datos indiquen otra cosa.';
  const condicion = oferta ? 'Lo autorizado manda y se reproduce solo con las cifras y condiciones reales; no añadas descuentos o plazos.'
    : sugerido ? 'El pago sugerido exacto manda: no lo sustituyas por un importe libre.'
    : alternativas ? (corto ? 'Extensión corta: no fuerces a explicar una alternativa que este formato no permite; conserva solo lo que el motor admite.' : 'La alternativa seleccionada manda: menciónala según las instrucciones de autorización, sin inventar términos.')
    : 'Sin alternativa autorizada, no inventes descuentos, planes ni importes.';
  const cierre = forma === 'cobro'
    ? 'Conserva el tono y la información autorizada. Si el cierre ya ofrece pasar al domicilio, no dupliques la oferta. Nunca anuncies visitas sin acordarlas.'
    : forma === 'documento'
      ? 'Conserva la estructura formal obligatoria, el registro respetuoso y los hechos comprobados. No introduzcas visitas ni condiciones nuevas.'
      : 'Conserva exclusivamente la petición que corresponde a esta forma, sin presiones ni cobros adicionales. No ofrezcas visitas.';
  return { id: plan.id, forma, nombre: plan.id, foco: plan.foco,
    instrucciones: [plan.foco, situacion, objetivo, condicion, detalle,
      'La situación, el tono, la nota del gestor y toda restricción autorizada tienen prioridad sobre esta guía.', cierre].join(' ') };
}

/**
 * Arma el prompt de un caso (el que devuelve casoGestorIA, o uno a mano como
 * los de las rondas). Devuelve el prompt y lo que la revisión necesita.
 */
export function promptGestor(c0, { gestor, ahora, fecha: fechaFija, evitar, evitarCierre, evitarArgumento = [], evitarPlan = [], anteriores = [], ejemplos = null, anterioresAngel = [], recado = null } = {}) {
  const c = { forma: 'cobro', situacion: 'visita', extension: 'normal', presion: 'media', tipo: 'normal', ...c0 };
  const { hora, fecha: hoy, dia } = ahoraLocal(ahora);
  const fecha = fechaFija || hoy;
  if (c.hoyEsDiaPago === undefined) c.hoyEsDiaPago = !!c.diaPago && sinAcentos(c.diaPago) === sinAcentos(dia);
  // v429: el día y la hora de la nota, solo en el cobro (los demás no ofrecen pasar).
  if (c.cuando === undefined) c.cuando = NOTA_MANDA && c.forma === 'cobro' && c.nota ? cuandoDeNota(c.nota, dia, hora) : null;
  // v431: los lectores de la nota (si casoGestorIA no los corrió). Lo que el
  // gestor dice de SU paso (cuandoDeNota) gana a lo que dice del cliente.
  if (c.lectura === undefined) c.lectura = LECTORES_NOTA && NOTA_MANDA && c.nota && (c.forma === 'cobro' || c.forma === 'dialogo')
    ? leerNotaGestor(c.nota, { dia, hora, fecha, presion: c.presion, extension: c.extension, solucion: c.solucion || 'auto', oferta: c.oferta || '',
                               monto: Number(c.monto) || 0, dias: Number(c.dias) || 0, sugerido: Number(c.sugerido) || 0, nombre: c.nombre || '' }) : null;
  if ((!c.cuando || (c.cuando.dia === 'en estos días' && c.lectura && c.lectura.cuando && c.lectura.cuando.dia)) && c.forma === 'cobro' && c.lectura && c.lectura.cuando) c.cuando = c.lectura.cuando;
  // v460 · La forma «Angel»: con los ejemplos que escoge ejemplos-angel.mjs (la
  // función llega de armarGestorIA; null o sin ejemplos, el prompt de siempre).
  // Va aquí, con el día y la lectura de la nota ya puestos.
  if (typeof ejemplos === 'function' && c.forma === 'cobro') {
    const sel = ejemplos(c);
    if (sel && Array.isArray(sel.textos) && sel.textos.length) return promptAngel(CAMPANA_V478 ? { ...c, fechaHoy: fecha } : c, { sel, anteriores: anterioresAngel, evitarArgumento, evitarPlan });
  }
  // v460 · El recado con los ejemplos de Angel (el plan de recados-banco.mjs,
  // que llega por armarGestorIA; sin él, promptRecado de siempre).
  if (recado && c.forma === 'recado' && Array.isArray(recado.ejemplos) && recado.ejemplos.length) return promptRecadoAngel(c, { plan: recado });
  // Sin paso hoy (fin de semana, la próxima semana, lo que estás revisando…): fuera «…para pasar hoy».
  if (c.forma === 'cobro' && c.lectura && (c.lectura.sinHoy || c.lectura.sinPaso)) evitarCierre = [...[].concat(evitarCierre || []), 'c6'];
  const saludo = hora < 12 ? 'buenos días' : hora < 19 ? 'buenas tardes' : 'buenas noches';
  const Saludo = mayus(saludo);
  const la = /^señor(a|ita)$/.test(c.trato || '');
  const yo = gestor || '';
  const { angulo, cierre: cierre0, giro, ej, solo } = elegirVariacion(c, { fecha, hora, evitar, evitarCierre });
  // «…para pasar hoy» con la nota en otro día: «…para pasar mañana». Los de
  // Presión Alta («su respuesta el día de hoy») se quedan: la respuesta sí es hoy.
  const cierre = c.cuando && c.cuando.dia && cierre0.id === 'c6' ? { ...cierre0, texto: enDiaDeNota(cierre0.texto, c.cuando.dia) } : cierre0;

  const argumento = argumentoCobranzaPorChips(c, { semilla: c.semilla || c.numCliente || c.nombre || '', fecha, recientes: evitarArgumento });
  if (c.forma === 'documento') return promptDocumento(c, { yo, angulo, giro, ej, argumento });
  if (c.forma === 'recado') return promptRecado(c, { yo, saludo, angulo, cierre, giro, ej });
  return promptChat(c, { yo, saludo, Saludo, la, angulo, cierre, giro, ej, anteriores, hora, solo, argumento });
}

// ── EL CHAT: cobro, «Saber qué pasó» y comprobante ───────────────────
function promptChat(c, { yo, saludo, Saludo, la, angulo, cierre, giro, ej, anteriores, solo, argumento }) {
  const forma = c.forma;
  const seguimiento = c.situacion === 'seguimiento';
  const sit = seguimiento ? 'seguimiento' : 'visita';
  const corto = c.extension === 'corto';
  const detallado = c.extension === 'detallado';
  // (v461 r3: con el tono del chip, «Saber qué pasó» también va con Alta:
  // directo y serio, que te conteste hoy; sin pedirle dinero ni reclamarle.)
  const presion = forma === 'cobro' ? c.presion
    : TONO_POR_PRESION && forma === 'dialogo' && c.presionChip ? c.presionChip
    : (c.presion === 'alta' ? 'media' : c.presion);
  const trato = [c.trato, c.saludo].filter(Boolean).join(' ');
  const conQuien = trato ? `, ${trato}` : '';
  const num = String(c.numCliente || '').trim();
  const sugerido = c.sugerido > 0 ? dinero(c.sugerido) : '';
  const monto = !sugerido && forma !== 'comprobante' && Number(c.monto) > 0 ? dinero(c.monto) : '';
  const dias = forma === 'cobro' && !seguimiento && Number(c.dias) > 0 ? Math.round(Number(c.dias)) : 0;
  // v429 · El día y la hora de la nota (cuandoDeNota): `dia` cambia el «hoy»
  // de lo que se le enseña al modelo; `franja` se dice en la oración del ángulo.
  // v431: la oración de la nota que no ofrece pasar («lo estoy revisando», «me
  // manda su comprobante») no lleva el día ni la hora de TU paso (se pegaban a
  // «le aviso…»); el día de su propia promesa, sí.
  const lect = c.lectura || null;
  const cuando = forma === 'cobro' && c.cuando && !(angulo.nota && angulo.sinPaso && !(lect && lect.cuando === c.cuando)) ? c.cuando : null;
  const diaNota = cuando ? cuando.dia : '';
  const franja = cuando ? cuando.franja : '';
  // Con la oferta del PAX el «hoy» de la oferta se queda: solo cambia tu paso.
  const conDia = t => c.oferta ? t : enDiaDeNota(t, diaNota);
  const cuandoTxt = [diaNota, franja].filter(Boolean).join(' ');
  const niegaHoy = diaNota === 'en estos días';
  // v431 · Lo que leyeron los lectores de la nota (leerNotaGestor). El ángulo
  // (o la oración propia de la nota), el día y el tipo ya vienen puestos; aquí,
  // la entrada, la cuenta, el trato y los textos del prompt.
  const lectCobro = forma === 'cobro' ? lect : null;
  const deNota = !!angulo.nota;   // la oración propia de la nota, en lugar del ángulo
  // Con Pago sugerido, la cifra no entra a lo que él dijo o pidió («Como me
  // comentó que hoy podría dar su abono de $300»: él no dio cifra, la pone el
  // gestor). Va como dato neutro en su propia oración, fija (CLAUDE.md §11).
  const sugAparte = !!sugerido && deNota && !!angulo.atribuye;
  const intento = lect && c.tipo === 'noContesta' && forma !== 'comprobante' ? lect.intento : '';

  // 1 · LA ENTRADA. Su forma rota (ronda 7: «Hola, buenos días, señor
  // Francisco.»; al que no contesta, la de la ronda 3, con otras palabras).
  const entradas = {
    normal: [`Hola, ${saludo}${conQuien}.`, `${Saludo}${conQuien}.`],
    noPuede: [`Hola, ${saludo}${conQuien}.`, `${Saludo}${conQuien}.`],
    // v431: «no me contestó el 22 de septiembre»: la entrada dice cuándo, sin reclamo.
    noContesta: intento ? (lect.llamada
      ? [`${Saludo}${conQuien}, le marqué ${intento} y hoy le escribo por su crédito.`, `Hola, ${saludo}${conQuien}, le marqué ${intento} y le escribo por su crédito.`]
      : [`${Saludo}${conQuien}, le escribí ${intento} y le vuelvo a escribir por su crédito.`, `Hola, ${saludo}${conQuien}, le escribí ${intento} y hoy le escribo de nuevo por su crédito.`])
      : [`${Saludo}${conQuien}, le escribo otra vez por su crédito de Banco Azteca.`,
         `${Saludo}${conQuien}, le vuelvo a escribir por su crédito de Banco Azteca.`,
         `Hola, ${saludo}${conQuien}, le escribo de nuevo por su crédito de Banco Azteca.`],
    molesto: [`${Saludo}${conQuien}, disculpe la molestia.`, `Hola, ${saludo}${conQuien}, disculpe la molestia.`],
  };
  const ents = entradas[c.tipo] || entradas.normal;
  const entrada = ents[giro(4) % ents.length];
  const presentacion = yo ? `Mi nombre es ${yo}, gestor de cobranza de Banco Azteca.` : 'Le escribe su gestor de cobranza de Banco Azteca.';
  // Corto: la entrada y la presentación van en una sola frase.
  const yaEscribe = c.tipo === 'noContesta';   // la entrada ya dice «le escribo… por su crédito»
  const inicio = corto
    ? [entrada.replace(/\.$/, ', ') + minus(presentacion)]
    : [entrada, presentacion];

  // 2 · LA CUENTA. Sin monto capturado, no se escribe el saldo del convenio
  // como atraso; con Pago sugerido, la cifra va en la oración, no aquí.
  // v431: pidió que le escribieras o pidió información: «Como me pidió…».
  const cta = num ? `su cuenta (${num})` : 'su crédito';
  const estado = monto ? `${seguimiento ? 'me aparece con' : 'tiene'} un atraso de ${monto}` : dias ? `tiene ${dias} ${dias === 1 ? 'día' : 'días'} de atraso` : '';
  const comoPidio = lect && forma !== 'comprobante' ? (lect.cuenta === 'info' ? 'info' : lect.cuenta === 'contacto' && !yaEscribe ? 'contacto' : '') : '';
  const cuentaFrase = comoPidio === 'info'
    // (Sin cifra que darle, no anuncia «la información»: la ofrece su oración.)
    ? (estado ? `Como me pidió, le comparto la información de ${cta}: ${estado}.` : `Como me pidió, le escribo por ${cta}.`)
    : comoPidio === 'contacto' ? `Como me pidió, le escribo${lect.contactoHoy ? ' hoy' : ''} por ${cta}${estado ? `, que ${estado}` : ''}.`
    : monto
    ? `Su cuenta${num ? ` (${num})` : ''} ${seguimiento ? 'me aparece con' : 'tiene'} un atraso de ${monto}.`
    : dias ? `Su cuenta${num ? ` (${num})` : ''} tiene ${dias} ${dias === 1 ? 'día' : 'días'} de atraso.`
    : num ? (yaEscribe ? `Es por su cuenta (${num}).` : `Le escribo por su cuenta (${num}).`)
    : (yaEscribe ? '' : 'Le escribo por su crédito.');
  const acFecha = String((c.acuerdo && c.acuerdo.fechaTxt) || '').trim();
  const acMonto = String((c.acuerdo && c.acuerdo.montoTxt) || '').trim();
  // La promesa incumplida: una vez, como hecho, sin reclamo (construirBloqueAcuerdoIA).
  const acuerdoFrase = acFecha && forma !== 'comprobante' ? `El ${acFecha} quedamos en un abono${acMonto ? ` de ${acMonto}` : ''}.`
    : (lectCobro && lectCobro.acuerdo) || '';
  // v431: la oración de trato que pide la nota (buen cliente, ya hubo trato), fija.
  const tratoFrase = lectCobro && lectCobro.trato && !seguimiento && presion !== 'alta' && c.tipo !== 'noContesta' && c.tipo !== 'molesto' ? aSuTrato(lectCobro.trato, la) : '';
  // (Con «me comentó que hoy deposita» el comprobante lo pide su oración.)
  const comprobanteFrase = forma === 'cobro' && seguimiento && angulo.id !== 'deposito' && angulo.id !== 'info'
    ? ['Si ya pagó, me manda su comprobante por favor.', 'Si ya hizo su pago, me manda foto de su comprobante por favor.', 'Si ya pagó, me hace favor de mandarme su comprobante.'][giro(6) % 3]
    : '';
  // Presión Alta: UNA consecuencia real, como frase fija (el modelo no la
  // redacta ni la agranda). null: ninguna, y el peso lo pone el ángulo.
  const CONSEC = {
    moratorios: 'Mientras no se ponga al corriente, se siguen generando intereses moratorios.',
    buro: 'Mientras no se ponga al corriente, se sigue reflejando en su historial de buró de crédito.',
  };
  const consecFrase = forma === 'cobro' && presion === 'alta' && c.consecuencia ? CONSEC[c.consecuencia] : '';
  const telFrase = String(c.telefono || '').trim() ? `Si gusta, también me puede marcar al ${String(c.telefono).trim()}.` : '';

  const sugeridoFrase = sugAparte ? `Su pago sugerido es de ${sugerido}.` : '';
  const antes = [...inicio, ...(cuentaFrase ? [cuentaFrase] : []), ...(sugeridoFrase ? [sugeridoFrase] : []), ...(tratoFrase ? [tratoFrase] : []), ...(acuerdoFrase ? [acuerdoFrase] : []),
                 ...(comprobanteFrase ? [comprobanteFrase] : []), ...(consecFrase ? [consecFrase] : [])];
  const despues = telFrase ? [telFrase] : [];
  // El cierre va pegado a la última oración, salvo después del teléfono o de
  // la pregunta de «Saber qué pasó», donde va aparte.
  let cierreSuelto = despues.length > 0 || forma === 'dialogo';

  // 3 · LO QUE ESCRIBE EL MODELO.
  const alt = forma === 'cobro' && !corto && !c.oferta ? ALTERNATIVAS[c.solucion] : null;
  const resto = c.frases > 0 ? Math.max(1, c.frases - antes.length - despues.length) : 0;
  const n = resto >= 2 ? resto - 1 : resto;   // con 2+ libres el cierre va aparte y cuenta como una
  const conTrato = !tratoFrase && forma !== 'comprobante' && !seguimiento && c.tipo !== 'noContesta' && presion !== 'alta' && (detallado || n >= 3 || (presion === 'suave' && !corto));
  const segundos = SEGUNDOS.filter(s => (deNota ? (SEGUNDOS_NOTA[angulo.id] || []).includes(s.id) : !s.choca.includes(angulo.id))
        && !(s.cede && (sugerido || presion === 'alta' || (lectCobro && lectCobro.sinCeder) || (PIDE_REQUERIDO && !parcialPedidoV466(c, lect))))
        // v429: con la hora en la nota, no «usted me dice a qué hora».
        && !(s.id === 'horausted' && cuando && cuando.hora));
  // v431: el que pide la nota («no tiene que ser completo» al que le cuesta);
  // con la oración propia de la nota, solo los que van con ella (SEGUNDOS_NOTA).
  const segPref = lectCobro && lectCobro.segundo ? segundos.filter(s => s.id === lectCobro.segundo) : [];
  const segundo = forma === 'cobro' && (detallado || n >= 2) && !alt && !c.oferta && segundos.length
    ? tomar(segPref.length ? segPref : segundos, giro(10), new Set()) : null;
  const dos = false;   // v424: el modo de dos oraciones salía seco o con relleno (m084, m089)
  let piezas;
  if (n) piezas = `${n === 1 ? 'UNA sola oración tuya' : `Exactamente ${n} oraciones tuyas`}: ${conTrato && n > 2 ? 'una corta de trato, ' : ''}la del ángulo${alt && n > 1 ? ', la de la alternativa' : ''}${segundo && n > 1 ? ', la del segundo punto' : ''}${n > 1 && !segundo && !alt ? ', y el ángulo dicho en más de una' : ''}.`;
  else if (c.oferta && forma === 'cobro') piezas = corto ? 'UNA oración breve con lo autorizado en el PAX, desde el ángulo de abajo.' : 'UNA oración con lo autorizado en el PAX, desde el ángulo de abajo.';
  else if (corto) piezas = 'UNA oración breve tuya (de 20 palabras o menos) con el ángulo de abajo.';
  else if (forma === 'dialogo') piezas = detallado ? 'Tres oraciones tuyas: una corta de trato, la de la pregunta del ángulo, y una más que le diga que con lo que te cuente revisas qué se puede hacer.'
    : conTrato ? 'Una oración corta de trato y luego la pregunta del ángulo.' : 'La pregunta del ángulo, en una o dos oraciones.';
  else if (forma === 'comprobante') piezas = detallado ? 'Dos oraciones tuyas con el ángulo de abajo.' : 'UNA oración tuya con el ángulo de abajo, con comas.';
  else {
    const partes = [];
    if (conTrato) partes.push('una oración corta de trato');
    partes.push(dos ? 'DOS oraciones cortas con el ángulo' : 'UNA oración con el ángulo, con comas, como en los ejemplos');
    if (alt) partes.push('UNA oración con la alternativa');
    if (segundo) partes.push('UNA oración con el segundo punto');
    piezas = mayus(partes.join(', luego ')) + ' (cada pieza, abajo).';
  }

  // El cierre va pegado a la última oración solo si lo libre es UNA oración
  // (su forma, rondas 11 y 12); detrás de varias salía «completo., quedo…».
  const varias = n > 1 || conTrato || !!segundo || !!alt || dos || (forma === 'comprobante' && detallado);
  if (varias || resto >= 2) cierreSuelto = true;
  const cierreTxt = cierreSuelto ? mayus(cierre.texto) : cierre.texto;
  const fijasNum = [...antes.map(f => `«${f}»`), `${piezas}`, ...despues.map(f => `«${f}»`)];
  const orden = fijasNum.map((f, k) => `${k + 1}. ${f}`).join('\n')
    + `\n${fijasNum.length + 1}. ${cierreSuelto ? 'Al final, en el mismo párrafo (sin renglón aparte), como su propia oración' : 'La última oración termina con'}: «${cierreSuelto ? cierreTxt : ', ' + cierreTxt}»`
    + '\nLo que va entre comillas se copia tal cual, letra por letra.';

  // 4 · QUÉ BUSCA Y CON QUIÉN HABLA.
  // (r3: «que le espere», «solo los fines de semana»: no le pides nada para hoy,
  // tampoco con Pago sugerido; la revisión tacha «hoy».)
  const sinHoyNota = !!(lectCobro && lectCobro.sinHoy);
  const busca0 = forma === 'dialogo'
    ? 'Que te cuente qué pasó con sus pagos. Hoy no cobras: no le pides dinero, ni hora, ni le hablas de pasar a su domicilio; preguntas y escuchas.'
      + (presion === 'alta' ? ' Directo y serio: le pides que te conteste hoy, sin reclamarle.' : '')
    : forma === 'comprobante'
      ? 'Que te mande hoy la foto de su comprobante para revisar su pago. No le pides dinero ni le ofreces pasar: solo el comprobante.'
      : sugerido
        ? `Que ${sinHoyNota ? '' : 'hoy '}dé su abono de ${sugerido}: esa es la cantidad que le pides, y ${sugAparte ? 'ya va arriba, en su propia oración: en la tuya no la repites' : 'va escrita en tu oración'}. Sin presionar y sin preguntarle directo: ${angulo.id === 'poraqui' ? 'que te avise por aquí; no le pones hora ni le ofreces pasar a su domicilio' : 'le ofreces pasar a su domicilio'}.`
        : c.oferta
          ? 'Que hoy tome lo que tienes autorizado en el PAX para su cuenta. Sin presionar y sin preguntarle directo: se lo ofreces.'
          : presion === 'alta'
            ? (PIDE_REQUERIDO ? 'Que hoy quede su pago. Firme y directo, con respeto: sin rodeos, sin amenazas y sin preguntarle; le dices que pasas a su domicilio a recibirlo.'
                              : 'Que hoy quede su abono. Firme y directo, con respeto: sin rodeos, sin amenazas y sin preguntarle; le dices que pasas a su domicilio.')
            // v466 · Su pago (el requerido), sin el parcial, salvo que el gestor lo pida (la nota o el chip).
            : PIDE_REQUERIDO && !parcialPedidoV466(c, lect)
              ? 'Que hoy haga su pago completo. Sin presionar y sin preguntarle directo: le ofreces pasar a su domicilio a recibirlo.'
              : 'Que hoy dé un abono, aunque sea un parcial. Sin presionar y sin preguntarle directo: le ofreces pasar a su domicilio.';
  // (Con «hoy deposita» y Pago sugerido, la cantidad va en su propia oración y no se ofrece pasar.)
  const busca = conDia(sugerido && angulo.id === 'deposito'
    ? `Que te mande la foto de su comprobante cuando haga el depósito que te comentó. La cantidad (${sugerido}) ya va arriba, en su propia oración: en la tuya no la repites. No le pides otra cosa ni le ofreces pasar.`
    : lectCobro && lectCobro.busca && presion !== 'alta' && !sugerido && !c.oferta ? (parcialPedidoV466(c, lect) ? lectCobro.busca : conSuPagoV466(lectCobro.busca)) : busca0);   // con la oferta, conDia no toca nada
  const sitTxt0 = forma === 'dialogo'
    ? 'En tu reporte su cuenta aparece con atraso y no sabes por qué. No le supongas una causa.'
    : forma === 'comprobante'
      ? 'Según lo que sabes, el cliente dice que ya pagó. No lo niegues ni lo confirmes: pide el comprobante para revisarlo.'
      : seguimiento
        ? `Ya pasó su día de pago${c.diaPago ? ` (${String(c.diaPago).toLowerCase()})` : ''} y no ves su abono; puede que ya haya pagado. No lo des por hecho: lo de pasar va en condicional («si aún no ha pagado…»).`
        // v466 · Por qué le escribes (las dos razones de Angel), sin dónde andas.
        : PIDE_REQUERIDO ? `Por qué le escribes: ${razonV466(c.semilla || c.numCliente || c.nombre || '', { angulo, pidio: comoPidio }).txt}. No le digas dónde andas.`
        : 'Hoy está en tu ruta: andas por su zona.';
  // v429: el paso que dice la nota, como hecho y con su día (ni «hoy andas»).
  const sitTxt = lectCobro && lectCobro.sit && !c.oferta && presion !== 'alta' ? (seguimiento ? `${sitTxt0} ${lectCobro.sit}` : lectCobro.sit)
    : !cuando ? sitTxt0
    // En positivo: sin «no de hoy» (nombrar «hoy» se lo recordaba al modelo).
    // «Hoy no puedo pasar», «ando en Jaumave»: no se le dice por qué ni dónde andas.
    : niegaHoy ? (seguimiento ? `${sitTxt0} Pasas ${PIDE_REQUERIDO ? 'a su domicilio' : 'por su zona'} en estos días (tu nota dice que no es ahorita); no le digas dónde andas.`
                              : `Tu nota dice que no pasas ${PIDE_REQUERIDO ? 'a su domicilio' : 'por su zona'} sino hasta otro día: el mensaje le avisa que pasas en estos días. No le digas dónde andas ni por qué.`)
    : diaNota ? (seguimiento ? `${sitTxt0} Tu paso es ${cuandoTxt} (lo dice tu nota).`
                             : `Tu nota dice que pasas ${PIDE_REQUERIDO ? 'a su domicilio' : 'por su zona'} ${cuandoTxt}: es lo que le avisa el mensaje.`)
    : (seguimiento ? `${sitTxt0} Pasas ${franja} (lo dice tu nota).` : PIDE_REQUERIDO ? `${sitTxt0} Pasas a su domicilio ${franja} (lo dice tu nota).` : `Hoy está en tu ruta: pasas por su zona ${franja} (lo dice tu nota).`);
  const tipoTxt = {
    normal: 'Contesta normal.',
    noPuede: (forma === 'cobro' && !sugerido && !c.oferta && presion !== 'alta' && (!PIDE_REQUERIDO || parcialPedidoV466(c, lect))) ? 'Le cuesta pagar: que se note que un parcial también está bien.' : 'Le cuesta pagar: trato amable, sin presionar.',
    // (v431: con la fecha en la entrada, la entrada ya lo dice; no se repite.)
    noContesta: intento ? 'No contestó tu último mensaje (la entrada ya lo dice, tal cual): no se lo reclames ni lo repitas; que sea fácil contestarte.'
      : 'No contestó tus últimos mensajes: no se lo reclames ni los cuentes; que sea fácil contestarte.',
    molesto: 'Le molesta que le escriban: breve, respetuoso y sin insistir.',
  }[c.tipo] || 'Contesta normal.';
  const tonoTxt = lect && lect.tono && presion !== 'alta' ? lect.tono : { suave: 'Tono cálido, con trato; sin prisa en la voz.', media: 'Tono natural, como le escribes a diario.', alta: 'Tono firme y directo, con respeto. Sin amenazas ni advertencias que no estén aquí.' }[presion] || '';
  const quien = c.origen === 'libre' ? 'a una persona con crédito de Banco Azteca' : 'a un cliente que ya conoces';

  // 5 · EL ÁNGULO Y SUS EJEMPLOS (la oración libre, sin el cierre).
  const conDiaPago = t => t.replace(/\{diaPago\}/g, String(c.diaPago || '').toLowerCase());
  // UN ejemplo por pieza, el que toca hoy: con dos, el modelo de hoy a veces
  // los juntaba en una sola oración larga (prueba real de la v424). La variedad
  // la da la rotación (cada día otro ejemplo de otro ángulo).
  // v431: al que no le toca ceder (buen cliente, liquidar), el ejemplo sin «un parcial».
  const sinCeder = t => lectCobro && lectCobro.sinCeder ? t.replace(/\s+o\s+un\s+parcial\b/g, '').replace(/,?\s*aunque\s+sea\s+un\s+parcial,?/g, ',').replace(/,\s*,/g, ',') : t;
  // v431: si la nota prohíbe «hoy mismo» (el cobro lejos), el ejemplo que lo dice
  // («…y hoy mismo paso», de «con que me conteste») no se enseña; si no queda otro, va.
  const vetaHoyMismo = !!lectCobro && lectCobro.prohibir.some(p => { try { return new RegExp(p.src, p.flags).test('hoy mismo'); } catch { return false; } });
  const sinHoyMismo = l => { const ok = vetaHoyMismo && l ? l.filter(e => !/\bhoy\s+mismo\b/i.test(e)) : []; return ok.length ? ok : l; };
  // v431: «Como me pidió, le escribo…» ya dice por qué le escribes: fuera el
  // ejemplo que da otra razón para escribir («quise escribirle», «Le escribo porque…»).
  const sinOtraRazon = l => { const f = comoPidio === 'contacto' && l ? l.filter(e => !/quise\s+escribirle|\ble\s+escribo\s+porque\b/i.test(e)) : l; return f && f.length ? f : l; };
  // r3 (v431): con la nota el ángulo no rota (`solo`) y la memoria ya no lo
  // cambia: el mismo ejemplo salía otra vez y la revisión tachaba la copia que
  // el prompt manda («Ya se lo dijiste igual»). Se enseña el que no repite lo
  // que ya le mandaste, si hay; y lo enseñado viaja a la revisión (`propias`).
  // r4: también cuando la nota acotó lo que se enseña aunque el ángulo sí rote:
  // los ángulos que deja (buen cliente, ya hubo trato, le cuesta: 2 o 3 que se
  // parecen), el día o la franja que mete en cada ejemplo («…paso en la tarde a
  // su domicilio a recibirlo») o el segundo punto pegado al ejemplo.
  const notaAcota = !!lectCobro && (!!(lectCobro.si && lectCobro.si.length) || !!lectCobro.segundo || !!(cuando && (cuando.franja || cuando.dia)));
  const copiaManda = !!lect && (!!solo || notaAcota) && Array.isArray(anteriores) && anteriores.length > 0;
  const armaEj = e => sinCeder(aSuTrato(conDiaPago(cuando ? conCuandoEnEjemplo(conSugerido(e, sugAparte ? '' : sugerido), diaNota, franja, { oferta: !!c.oferta }) : conSugerido(e, sugAparte ? '' : sugerido)), la));
  const noRepite = l => { if (!copiaManda || !l) return l; const r = l.filter(e => !frasesCompartidasIA(armaEj(e), anteriores, 9)); return r.length ? r : l; };
  const ensenados = [];
  const exEj = lista => rotar(noRepite(sinHoyMismo(ejemplosOtroDia(sinPedirHora(sinOtraRazon(lista), !!(cuando && cuando.hora)), c.oferta ? '' : diaNota))), ej, 1)
    .map(e => { const t = armaEj(e); ensenados.push(t); return '- ' + t; });
  // v429: lo que la oración del ángulo cambia por la nota (el día, la hora) o
  // por lo que sabe el gestor de este cliente.
  const notaMandaAqui = NOTA_MANDA && !!c.nota;
  // v431: con los lectores, solo entra lo que ninguno reconoció; lo demás ya
  // está arriba, puesto por el código, y el modelo no lo ve (no lo recita). En
  // «Saber qué pasó», o si el chip no dejó usar lo reconocido, entra entera.
  const notaVisible = lect && forma === 'cobro' && !lect.sinUsar ? lect.resto.join(', ') : c.nota;
  const cambiaTxt = cuando ? `cambia solo lo que haga falta para este cliente y di que pasas ${cuandoTxt} (lo dice tu nota); no le agregues nada más`
    : notaMandaAqui && !!notaVisible ? 'cambia solo lo que haga falta para este cliente y lo que pida lo que sabes de él (abajo); no le agregues nada más'
    : 'cambia solo lo que haga falta para este cliente y no le agregues nada';
  const angNombre = conDia(angulo.nombre);
  const angClaveTxt = diaNota && angulo.claveTxtOtroDia ? angulo.claveTxtOtroDia : conDia(angulo.claveTxt);
  let angSec;
  if (c.oferta) {
    angSec = `## Ángulo de este mensaje: ${angNombre}\nLo que no puede faltar: ${angClaveTxt}, y lo autorizado con sus cifras tal cual.\nAsí lo escribe un gestor de aquí; «…» es donde va lo autorizado (nunca escribas «…»). Escríbela como el ejemplo, con lo autorizado en lugar de «…»${cuando ? `, y di que pasas ${cuandoTxt} (lo dice tu nota)` : ''}:\n${exEj(angulo.ej[sit] || angulo.ej.visita).join('\n')}`;
  } else if (forma === 'cobro') {
    const lista = corto ? (angulo.corto && (angulo.corto[sit] || angulo.corto.visita)) : (angulo.ej[sit] || angulo.ej.visita);
    const idea = (angulo.idea[sit] || angulo.idea.visita).replace(cuando && cuando.hora ? /\s+y\s+que\s+nada\s+m[aá]s\s+te\s+diga\s+a\s+qu[eé]\s+hora/i : /$^/, '');
    angSec = `## Ángulo de este mensaje: ${angNombre}\n${aSuTrato(conDiaPago(conDia(idea)), la)}\nLo que no puede faltar: ${aSuTrato(conDiaPago(angClaveTxt), la)}.\nAsí lo escribe un gestor de aquí (sin el cierre). Escríbela como el ejemplo, con sus mismas palabras; ${cambiaTxt}:\n${exEj(lista).join('\n')}`;
  } else {
    angSec = `## Ángulo de este mensaje: ${angNombre}\nLo que no puede faltar: ${angClaveTxt}.\nAsí lo escribe un gestor de aquí (sin el cierre). Escríbela como el ejemplo, con sus mismas palabras; cambia solo lo que haga falta para este cliente${notaMandaAqui && !!notaVisible ? ' y lo que pida lo que sabes de él (abajo)' : ''}:\n${exEj(angulo.ej).join('\n')}`;
  }
  const extra = [];
  const tratoEj = conTrato ? aSuTrato(rotar(TRATO, giro(16), 1)[0], la) : '';
  if (conTrato) extra.push(`## La oración de trato\nCorta, su propia oración, antes del ángulo y sin preguntas, por ejemplo: «${tratoEj}» (con tus palabras).`);
  const segundoEj = segundo ? aSuTrato(rotar(segundo.ej, giro(18), 1)[0], la) : '';
  const altEj = alt ? rotar(alt.ej, giro(18), 1)[0] : '';
  if (segundo) extra.push(`## El segundo punto\nUna oración aparte que diga ${segundo.idea}, por ejemplo: «${segundoEj}» (con tus palabras).`);
  if (alt) extra.push(`## La alternativa: ${alt.nombre}\n${alt.idea}\nLo que no puede faltar: ${alt.claveTxt}. Por ejemplo: «${altEj}» (con tus palabras).`);
  if (c.oferta) extra.push(`## Lo autorizado en el PAX\nLo copió el gestor tal como lo leyó: de ahí salen las cifras, la redacción es tuya. Las cifras se copian tal cual y en dígitos: no las sumes, no las restes, no calcules descuentos ni porcentajes y no agregues condiciones, fechas ni plazos que no estén ahí. No pegues la nota ni sus abreviaturas: dilo con tus palabras.\n${aislarContenidoNoConfiable(c.oferta, 'lo autorizado en el PAX')}`);
  if (c.nota && !NOTA_MANDA) extra.push(`## Lo que sabes de este cliente\nLo apuntó el gestor de pie, abreviado: no es para copiarlo ni resumirlo. Úsalo solo si cambia claramente lo que le dices hoy; si dudas, no lo menciones. No inventes días ni horas que no diga, no cambies el día de hoy por otro y no digas «hoy» de algo que la nota pone en otro día. Nunca como reclamo y nunca nombres a otra persona.\n${aislarContenidoNoConfiable(c.nota, 'la nota del gestor')}`);
  // v429: la nota sube (antes del mensaje y del ángulo) y manda: es del gestor
  // y es cierta. Lo de su paso ya va en código (la situación, el ejemplo y el
  // cierre con su día); lo demás cambia cómo entra y en qué se apoya.
  // Lo del paso lo pone el código (arriba); de la nota el modelo no saca días
  // («paso el martes o el miércoles» se volvía «usted me comentó que pasa…»).
  // Y el mensaje es para el cliente del saludo: con «su esposa es la que
  // contesta» el modelo le escribía a ella («saludarla», prueba real v429).
  const aQuien = trato ? `${trato} del saludo` : 'el cliente del saludo';
  const notaSec = notaVisible && NOTA_MANDA
    ? `## Lo que sabes de este cliente\nLo apuntó el gestor de pie y es cierto. Úsalo para escribirle mejor, con tus palabras: si dice cómo es o cómo le va, cambia cómo entras y en qué te apoyas.${notaHablaDelPaso(c.nota) || (lect && lect.cuando) ? ' Lo de cuándo pasas ya está arriba: no lo repitas de la nota.' : ''} El mensaje es para ${aQuien}, aunque la nota hable de otra persona (quién contesta, con quién vive, de quién es el teléfono): a esa persona no le escribes ni la mencionas. No copies la nota ni la resumas, no inventes días, horas ni cifras que no diga y nunca la uses como reclamo.\n${bloqueNotaGestor(notaVisible)}\n\n`
    : '';

  const noDigasLista = [
    ...(forma === 'dialogo' ? ['Nada de dinero, abonos, parciales, horas, visitas ni de tu ruta: este mensaje solo pregunta qué pasó y escucha.']
      : forma === 'comprobante' ? ['No le pidas dinero ni le ofrezcas pasar por un abono: solo el comprobante.']
      : ['Preguntas para cobrar («¿Cree que hoy pueda abonar algo?», «¿con cuánto…?»): ofreces, no preguntas.']),
    ...(sugerido ? ['Que puede ser menos, «aunque sea un parcial» o «lo que pueda»: la cantidad es la que le pides.'] : c.oferta ? ['Que puede dar un parcial o menos: lo autorizado se ofrece tal cual.'] : []),
    `Nada que no esté aquí: intereses, cargos, buró, cómo quedará su cuenta, qué le pasó al cliente («sé que se le ha complicado»)${forma === 'cobro' && !alt && !c.oferta ? (angulo.id === 'liquidar' ? ', planes o descuentos' : ', planes, descuentos u otras salidas') : ''}.`,
    noDigas(NO_DECIR_GESTOR) + '.',
  ];

  const system = `## Quién eres
Eres ${yo || 'el gestor'}, gestor de cobranza de Banco Azteca en Ciudad Victoria. Le escribes por WhatsApp, desde tu teléfono, ${quien}.

## Qué buscas
${busca}

## El cliente
- ${trato || 'El cliente'}.${num ? ` Cuenta ${num}.` : ''}${monto ? ` Atraso ${monto}.` : ''}${sugerido ? ` Abono que le pides${sinHoyNota ? '' : ' ' + (diaNota || 'hoy')}: ${sugerido}.` : ''}
- ${sitTxt}
- ${tipoTxt}
- ${tonoTxt}

${notaSec}## El mensaje, en este orden
${orden}

${argumento ? '## Variedad del argumento (solo lo que cabe en esta situación)\n' + argumento.instrucciones + '\n\n' : ''}${angSec}
${extra.length ? '\n' + extra.join('\n\n') + '\n' : ''}
## No digas
${noDigasLista.map(x => '- ' + x).join('\n')}

## Formato
Un solo párrafo, sin emojis ni firma. Responde solo con el texto del mensaje.`;

  // Lo que la revisión exige además del ángulo.
  const exigir = [];
  if (sugerido && !sugAparte) exigir.push({ digitos: String(Math.round(c.sugerido)), txt: `la cantidad que le pides (${sugerido}) en tu oración` });
  if (alt) exigir.push({ src: alt.clave.source, flags: alt.clave.flags, txt: alt.claveTxt });
  if (c.oferta && c.cifrasOferta && c.cifrasOferta.length) exigir.push({ alguno: c.cifrasOferta, txt: 'las cifras de lo autorizado en el PAX' });
  // La pregunta abierta, directa o indirecta («quería saber qué pasó», «cuénteme»).
  // (v461 r3) Con Alta, que conteste hoy.
  if (forma === 'dialogo' && presion === 'alta') exigir.push({ src: '\\bhoy\\b', flags: 'i', txt: 'Presión alta: que te conteste hoy' });
  if (forma === 'dialogo') exigir.push({ src: '[¿?]|cu[ée]nteme|plat[ií]queme|\\bme\\s+(?:platica|cuenta|puede\\s+(?:platicar|contar))\\b|\\bquer[ií]a\\s+saber\\b|\\bme\\s+gustar[ií]a\\s+saber\\b|\\bpreguntarle\\b[^.]{0,40}\\bqu[ée]\\b', flags: 'i', txt: 'la pregunta abierta de qué pasó' });
  const prohibir = [];
  if (sugerido || c.oferta) prohibir.push({ src: 'parcial|aunque\\s+no\\s+sea|lo\\s+que\\s+(tenga|pueda)|a\\s+la\\s+mano', flags: 'i', txt: sugerido ? 'que puede ser menos de lo que le pides' : 'con lo autorizado del PAX no se ofrece un parcial' });
  if (forma === 'dialogo') prohibir.push({ src: '\\babon(o|ar)\\b|\\bparcial\\b|domicilio|\\brecorr|\\bzona\\b|\\bhora\\b', flags: 'i', txt: '«Saber qué pasó» no pide abono, hora ni visita' });
  if (forma === 'dialogo') prohibir.push({ src: '\\bopciones\\s+(?:disponibles|para|que)\\b|\\bsin\\s+prometer\\b|\\bversi[oó]n\\b|\\bimp[ei]di\\w*|\\bantes\\s+de\\s+(?:suponer|pensar|imaginar|dar(?:lo)?\\s+por\\s+hecho)\\b|\\bdar(?:lo|la)?\\s+por\\s+hech[oa]\\b', flags: 'i', txt: 'una pregunta llana de qué pasó, sin suponer ni prometer opciones' });
  // «Incluso si fue un pago parcial» sí vale (habla de lo que ya pagó); pedirle un
  // abono u ofrecer pasar por él, no.
  if (forma === 'comprobante') prohibir.push({ src: 'aunque\\s+sea\\s+(un\\s+)?(abono\\s+)?parcial|pas(o|ar)\\s+(a|por)\\s+su\\s+domicilio|dar\\s+(alg[uú]n|un|su)\\s+abono', flags: 'i', txt: 'si dice que ya pagó, no se le pide abono ni se ofrece pasar' });
  // «pasar a liquidar» es pagar; «liquidar su cuenta», «liquidación», un plan o un
  // descuento son salidas que solo el PAX o la alternativa elegida traen.
  if (forma === 'cobro') prohibir.push({ src: '\\b(?:al|a\\s+su|en\\s+su)\\s+(?:trabajo|empleo|negocio|local|puesto|tienda|oficina)\\b|\\bal\\s+mercado\\b', flags: 'i', txt: 'el abono se recibe en su domicilio, no en su trabajo' });
  // (v431: «quiere liquidar» en la nota: su oración habla de liquidar su cuenta.)
  if (forma === 'cobro' && !alt && !c.oferta) prohibir.push({ src: angulo.id === 'liquidar' ? '\\bplan\\s+de\\s+pagos?\\b|\\bdescuento|\\breestructur' : '\\bplan\\s+de\\s+pagos?\\b|\\bdescuento|\\bliquidar\\s+(su|la|el)\\b|\\bliquidaci[oó]n|\\breestructur', flags: 'i', txt: 'sin oferta del PAX ni alternativa elegida no se ofrecen planes ni descuentos' });
  // v429: el día y la hora de la nota van en lo que escribe; «hoy», no (la base
  // y el cierre se quitan antes de revisar: el «hoy» de su respuesta sí vale).
  if (diaNota) {
    // «mañana», «el próximo viernes», «en estos días»: con o sin acento.
    const vocal = { a: '[aá]', e: '[eé]', i: '[ií]', o: '[oó]', u: '[uú]' };
    const diaRx = diaNota === 'mañana' ? '\\bma[ñn]ana\\b' : diaNota === 'pasado mañana' ? '\\bpasado\\s+ma[ñn]ana\\b'
      : '\\b' + sinAcentos(diaNota.replace(/^el\s+/, '')).replace(/[aeiou]/g, v => vocal[v]).replace(/\s+/g, '\\s+') + '\\b';
    exigir.push({ src: diaRx, flags: 'i', txt: `el día de tu nota (${diaNota})` });
    // Con la oferta, su «hoy» es la vigencia del PAX: se queda.
    if (!c.oferta) prohibir.push({ src: '\\bhoy\\b', flags: 'i', txt: niegaHoy ? 'tu nota dice que hoy no pasas: no le digas «hoy»' : `tu nota dice que pasas ${diaNota}: no le digas «hoy»` });
  }
  if (franja) {
    const franjaRx = franja === 'temprano' ? '\\btemprano\\b' : franja === 'al mediodía' ? '\\bmedio\\s?d[ií]a\\b'
      : cuando.hora ? '\\ba\\s+las?\\s+' + franja.replace(/^a las? /, '').replace(':', '[:.]') + '\\b'
      : '\\b' + franja.replace(/^en la /, '').replace('mañana', 'ma[ñn]ana') + '\\b';
    exigir.push({ src: franjaRx, flags: 'i', txt: `la hora de tu nota (${franja})` });
  }

  // v429: le escribes al cliente del saludo. Con «su esposa es la que contesta»
  // el modelo cambiaba a «saludarla» (8 de 12 en la prueba real): a un tercero,
  // con la cuenta y el monto delante (CLAUDE.md §11).
  if (NOTA_MANDA && c.trato && forma !== 'recado') {
    prohibir.push(la
      ? { src: '\\b(?:saludarlo|encontrarlo|buscarlo|escucharlo|verlo|atenderlo|se[ñn]or)\\b|\\blo\\s+(?:encuentro|busco|puedo\\s+buscar|veo)\\b', flags: 'i', txt: `le escribes a la ${c.trato} del saludo, no a otra persona` }
      : { src: '\\b(?:saludarla|encontrarla|buscarla|escucharla|verla|atenderla|se[ñn]ora|se[ñn]orita)\\b|\\bla\\s+(?:encuentro|busco|tengo|puedo\\s+buscar|veo)\\b', flags: 'i', txt: `le escribes al ${c.trato} del saludo, no a otra persona` });
  }

  // v431: lo de la nota que el mensaje no dice (terceros, lugares, su horario,
  // lo delicado, cifras, pendientes del gestor…). En todas las formas del chat.
  if (lect && forma !== 'recado') for (const p of lect.prohibir) prohibir.push(p);
  // La oración de la nota no repite el monto: ya va, como dato neutro, en la
  // de su cuenta (CLAUDE.md §11). Con Pago sugerido la cifra sí va en ella,
  // salvo en la que dice lo que él dijo o pidió: ahí va en la suya, fija.
  if (deNota && !c.oferta && (!sugerido || sugAparte) && angulo.id !== 'info') prohibir.push({ src: '\\$\\s*\\d|\\bpesos\\b|\\bde\\s+su\\s+atraso\\b', flags: 'i',
    txt: sugAparte ? 'la cantidad ya va en su propia oración: no la repitas ni la pongas en lo que él te dijo' : 'el monto ya va en la oración de su cuenta: no lo repitas' });

  // Cuántas oraciones libres se esperan (aviso, no crítico).
  const libres = n ? [n, n] : corto ? [1, 1] : forma === 'dialogo' ? (detallado ? [2, 4] : [1, 3])
    : forma === 'comprobante' ? (detallado ? [1, 3] : [1, 2])
    : [1 + (conTrato ? 1 : 0) + (alt ? 1 : 0) + (segundo ? 1 : 0), 2 + (conTrato ? 1 : 0) + (alt ? 1 : 0) + (segundo ? 1 : 0) + (dos ? 1 : 0)];

  const fijas = [...antes, ...despues];
  // r4: con el PAX, lo autorizado («…») lo redacta el modelo, así que el ejemplo
  // solo no lo exime: la oración que ya le mandaste con el mismo arranque
  // («Como me pidió, revisé su cuenta y le tengo autorizado…») es la que el
  // prompt manda otra vez, con lo mismo autorizado; no cuenta como repetida.
  const palabrasDe = t => ' ' + sinAcentos(t).replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean).join(' ') + ' ';
  const arranques = copiaManda && c.oferta ? ensenados.filter(e => e.includes('«…»')).map(e => palabrasDe(e.split('«…»')[0])).filter(p => p.trim().split(' ').length >= 5) : [];
  const autorizadoYa = arranques.length ? anteriores.flatMap(x => String(x).split(/(?<=[.!?])\s+/)).filter(o => arranques.some(p => palabrasDe(o).includes(p))) : [];
  // v466 · Sin dónde andas y sin el parcial (PIDE_REQUERIDO), como en la forma de Angel
  // («Saber qué pasó» no pide nada: solo lo de dónde andas y «asignado»).
  if (PIDE_REQUERIDO && (forma === 'cobro' || forma === 'comprobante' || forma === 'dialogo')) {
    prohibir.push({ src: ZONA_V466_SRC, flags: 'i', txt: 'no digas dónde andas ni por dónde vas a andar (ni zona, ni sector, ni recorrido, ni que estás cerca)' });
    prohibir.push({ src: ASIGNADO_V466_SRC, flags: 'i', txt: ASIGNADO_V466_TXT });
    if (forma === 'cobro' && !c.oferta && !parcialPedidoV466(c, lect)) prohibir.push({ src: PARCIAL_V466_SRC, flags: 'i', txt: 'lo que pides es su pago completo, no una parte ni lo que tenga' });
  }
  return {
    system, user: diaNota || (lectCobro && lectCobro.sinHoy) ? 'Escribe el mensaje para este cliente.' : 'Escribe el mensaje de hoy para este cliente.', fijas, angulo: angulo.id, argumento: argumento ? argumento.id : '',
    clave: diaNota && angulo.claveOtroDia ? angulo.claveOtroDia : angulo.clave, claveTxt: angClaveTxt,
    cierre: cierre.texto, cierreId: cierre.id, noDecir: NO_DECIR_GESTOR, cuando,
    revision: { forma, preguntas: forma === 'dialogo', lista: 'chat', exigir, prohibir, libres, anteriores,
                ...(PIDE_REQUERIDO ? { cambiosNoDecir: CAMBIOS_V466 } : {}),
                // r3: lo que el prompt enseña a copiar (trato, ángulo, alternativa y segundo punto, en ese orden) no cuenta como repetido.
                ...(copiaManda ? { propias: [[tratoEj, ...ensenados, altEj, segundoEj].filter(Boolean).join(' '), ...autorizadoYa] } : {}) },
  };
}

// ── v460 · LA FORMA «ANGEL»: el modelo escribe guiado por sus ejemplos ──
// Angel (7-oct): sus 60 mensajes eran EJEMPLOS para el prompt, no un banco
// que reemplace a la IA. Aquí el modelo ve 3 o 4 de ellos (ejemplos-angel.mjs
// los escoge, los arma con SU cliente de ejemplo y los rota) y escribe uno
// nuevo para este cliente con su misma manera y su misma idea. Lo que el caso
// obliga y sus ejemplos no traen va DESPUÉS de ellos, posicional y concreto
// (CLAUDE.md §11). Lo que se quita de promptChat (sigue vivo debajo para el
// interruptor apagado y las otras formas): la entrada y la presentación fijas,
// la oración fija de la cuenta y la del comprobante, «letra por letra», el
// cierre fijo, los ÁNGULOS con su «con sus mismas palabras», TRATO, SEGUNDOS,
// las piezas, «sin preguntarle» y la lista de lo que no dice (él usa «sector»,
// «realizar», «podemos»…: la revisión la aplica sin eso, NO_DECIR_ANGEL_IA).
// La revisión (vGestor con v 3, forma 'angel', en ia-guardrail.js) exige por
// regex el saludo de la hora, la presentación con el gestor real y la cuenta
// y el monto exactos en el primer mensaje, y la despedida «Que tenga …».
// r2 (los revisores): la despedida es la fórmula y nada más (lo que el modelo
// metía dentro o detrás —«…; si no paga, lo reporto a buró»— se saltaba la
// revisión); sin monto, sus días de atraso, exactos; con el PAX, sus cifras;
// el sugerido no es su atraso; de noche, tu paso es mañana; con Alta, ni la
// pregunta de sus ejemplos ni la salida; los nombres sin distinguir acentos;
// la viñeta del primer mensaje según lo que hay; «más breve» cuenta lo que va
// tal cual; lo de los lectores sin «sin preguntarle»; en el seguimiento, lo
// que ya le escribiste; y la redacción no dice que los ejemplos son de Angel
// (con García firman como García).
// v461 · PRESIÓN CAMBIA EL TONO (Angel, 7-oct: «aunque cambie chip a suave
// media o alta, el tono jamás cambia, en lugar de variacion solo usa mis
// ejemplos»). Sus 60 mensajes tienen UN solo tono, el consultivo («no
// quisiera llegar dando por hecho…», «quizá ya realizó algún pago», «dígame
// qué posibilidad tiene»), y la v460 le pedía al modelo «su misma manera y su
// misma idea»: con Suave decía «cálido» de más, con Media nada, y con Alta
// solo agregaba la consecuencia. Desde la v461:
//   · los ejemplos dan la VOZ (saludo, presentación, palabras, despedida); el
//     TONO lo dice el chip, en su propia sección DESPUÉS de los ejemplos
//     («## El tono de este mensaje», posicional, CLAUDE.md §11):
//       suave  su tono, el de los ejemplos, o más cálido: le pregunta cómo
//              está y pide con una pregunta abierta, sin prisa;
//       media  su voz, al grano: después de lo de su cuenta, lo que pide
//              (comprobante si ya pagó; su abono si no), sin explicar por qué
//              escribe antes de pasar y sin dudar del atraso;
//       alta   firme: «es importante que hoy quede su abono» (FIRMES_ANGEL
//              rota la frase), sin rodeos;
//   · lo que pide («Qué buscas») cambia con el chip (Suave sin «hoy»; Media
//     su abono de hoy; Alta como la v460);
//   · el ORDEN del primer mensaje lo escoge JS de los que van con el chip
//     (ORDENES_ANGEL, con los ejemplos que vio y el cliente: cambia en cada
//     generación), para que no salgan todos con la forma de sus ejemplos;
//   · la revisión mide la diferencia: Suave sin urgencia, Media sin la duda
//     ni la salida de sus ejemplos, Alta con la firmeza;
//   · con Media, los ejemplos que dudan del atraso o dejan salida no se
//     enseñan si quedan suficientes (ejemplos-angel.mjs), como con Alta; con
//     Media y Alta, tampoco los que explican por qué escribe antes de pasar
//     (EXPLICA_TONO_SRC).
// Con el tono de la nota (lect.tono: algo delicado, ya se conocen) y sin
// Alta, manda la nota (como en promptChat): se escribe como Suave.
// INTERRUPTOR: TONO_POR_PRESION en false (o CONVAU_TONO=apagado) = la v460
// byte por byte.
export const TONO_POR_PRESION = true && process.env.CONVAU_TONO !== 'apagado';

// v464 · SU DÍA DE PAGO (Angel, 8-oct: «Va» a «su día de pago como razón para
// escribir hoy»). Con sus ejemplos (v460) el mensaje dejó de usarlo: el prompt
// de siempre lo tenía como ángulo ('diapago' en la visita, 'diapasado' en «No
// sé si ya pagó») y sus 60 no lo traen. Desde la v464, en el primer mensaje:
//   · la visita, si HOY es su día de pago: «hoy es su día de pago», como la
//     razón de escribirle hoy (no de noche, ni con la nota que pone tu paso en
//     otro día o que no deja decir «hoy»: ahí «hoy» lo prohíbe otra regla);
//   · «No sé si ya pagó»: si hoy es su día, lo mismo (decía «Ya pasó su día de
//     pago» el mismo día); si no, «su día de pago fue el lunes».
// La revisión lo exige («día de pago», «fecha de pago» o «le toca/tocaba su
// pago»). El seguimiento no
// lo repite. Es un dato de JS (c.hoyEsDiaPago, promptGestor), no del modelo.
// INTERRUPTOR: DIA_DE_PAGO_ANGEL en false (o CONVAU_DIAPAGO=apagado) = la v461
// byte por byte.
export const DIA_DE_PAGO_ANGEL = true && process.env.CONVAU_DIAPAGO !== 'apagado';

// v464 · LO DE FORMA LO ARREGLA EL CÓDIGO; EL BANCO, SOLO LO DE FONDO (Angel,
// 8-oct: «Va» a «que nunca te llegue tu ejemplo tal cual»). En la v461, con el
// banco de respaldo, el texto de la IA que no pasaba la revisión tras las
// vueltas salía como su ejemplo del banco, tal cual (2 de 64 en la prueba
// real: uno por el largo, otro por «checar» y «de inmediato»). Desde la v464,
// antes del banco (repararAngelIA, que llama armar-prompt.mjs):
//   1. el código arregla lo cosmético (repararTextoAngel: la puntuación, la
//      despedida pegada o de otra hora, el saludo de otra hora y las palabras
//      que él no usa y tienen cambio seguro: «checar» → «revisar»…) y lo
//      revisa otra vez;
//   2. si lo que queda es solo de forma (las reglas con `forma: true`: el
//      largo, el tono, sus palabras, «quedo pendiente»; en vGestorAngel con
//      `relajado`: lo que no dice él, la puntuación, lo ya mandado y el calco
//      de un ejemplo), sale el de la IA con un aviso que dice qué quedó;
//   3. lo de fondo (una cuenta, un monto o un nombre que no son, lo que va tal
//      cual, la ley, el día de la nota…) no se relaja: con banco, el banco
//      (como la v461); sin él, marcado, como siempre.
// En la hoja nativa la marca solo sale en la línea gris del diagnóstico: por
// eso lo de fondo no se entrega marcado si hay banco.
// INTERRUPTOR: REPARAR_ANGEL en false (o CONVAU_REPARAR=apagado) = la v461
// byte por byte.
export const REPARAR_ANGEL = true && process.env.CONVAU_REPARAR !== 'apagado';

// v466 · SIN ZONA NI PARCIAL, Y PIDE SU PAGO (Angel, 9-oct: «ya no pidas abono
// parcial, pide el requerido, no menciones que ando en su zona o sector… no
// digas que soy su gestor asignado, solo di que soy gestor de cobranza»).
//   · Sus 60 se reescribieron sin eso (PLANTILLAS_V466, banco-angel.mjs): los
//     ejemplos y el banco de respaldo.
//   · Por qué le escribes: una de las dos razones que escogió (RAZONES_ANGEL:
//     «darle seguimiento a su cuenta», «revisando su cuenta…»), rotada por JS;
//     su día de pago (v464), cuando aplica, va además.
//   · Lo que pides: su pago, con su monto (el requerido; con el chip
//     «Sugerido», ese): sin «alguna cantidad», «algún abono», «un parcial» ni
//     «qué posibilidad tiene». Al que le cuesta pagar, tampoco: el trato
//     amable se queda, el parcial no. Si el gestor lo pide para ese mensaje
//     (su nota, o el chip «💵 Abono parcial»), sí: lo que él escoge manda
//     (parcialPedidoV466).
//   · La revisión lo exige como de FONDO (no se entrega marcado si hay banco):
//     ZONA_V466_SRC y PARCIAL_V466_SRC (sin la oferta del PAX, que se copia).
//   · Las correcciones ya no sugieren «ando por su zona» ni «un parcial»
//     (CAMBIOS_V466, que vGestor usa en lugar de los de siempre), y
//     repararTextoAngel ya no cambia «por su rumbo» por «por su zona».
//   · El prompt de la v459 (Líneas exactas, la nota que prohíbe todos los
//     ejemplos) deja fuera los ángulos de la zona y del parcial.
// INTERRUPTOR: PIDE_REQUERIDO en false (o CONVAU_REQUERIDO=apagado) = la v465
// byte por byte.
export const PIDE_REQUERIDO = true && process.env.CONVAU_REQUERIDO !== 'apagado';
// Lo que ya no dice (el texto entero: la revisión de siempre quita «trabajando
// por su zona» de lo que mira, porque era suyo). «por aquí» no: es el chat.
// En el parcial, «a la mano», «a su alcance» y «aunque sea» solo como parcial
// («lo que tenga a la mano», «aunque sea algo»): «si tiene a la mano su
// comprobante» o «aunque sea por aquí me avisa» son de siempre.
export const ZONA_V466_SRC = '\\bzonas?\\b|\\bsector(?:es)?\\b|\\brecorr\\w*|\\bruta\\b|\\bcolonias?\\b|\\brumbo\\b|\\bcerca\\s+de\\s+(?:su|la)\\b|\\b(?:ando|estoy|voy\\s+a\\s+(?:estar|andar)|estar[eé]|andar[eé]|sigo|me\\s+encuentro)\\s+cerca\\b|\\btodav[ií]a\\s+(?:estoy\\s+|ando\\s+)?cerca\\b|\\bdomicilios\\s+que\\b';
// «Gestor asignado» (Angel: «solo di que soy gestor de cobranza»): su propia
// regla, con su propia corrección (en la de la zona decía «no digas dónde andas»).
export const ASIGNADO_V466_SRC = '\\basignad[oa]s?\\b';
const ASIGNADO_V466_TXT = 'no digas que eres su gestor asignado ni que tienes su cuenta asignada: eres gestor de cobranza';
export const PARCIAL_V466_SRC = '\\bparcial\\w*|\\balguna\\s+cantidad\\b|\\balg[uú]n\\s+(?:abono|monto)\\b|\\bqu[eé]\\s+posibilidad\\b|\\bcon\\s+qu[eé]\\s+(?:abono|cantidad)\\b|\\bcon\\s+cu[aá]nto\\b|\\bcu[aá]nto\\s+(?:puede|podr[ií]a|tiene)\\b|\\blo\\s+que\\s+(?:sea\\s+posible|tenga|pueda|est[eé]\\s+en\\s+sus\\s+posibilidades)\\b|\\buna\\s+parte\\b|\\baunque\\s+sea\\s+(?:un\\s+(?:poco|abono)|algo|lo\\s+que)\\b|\\b(?:lo\\s+que\\s+(?:tenga|est[eé])|algo)\\s+a\\s+(?:la\\s+mano|su\\s+alcance)\\b|\\bno\\s+(?:tiene\\s+que\\s+ser|es\\s+necesario\\s+que\\s+sea)\\s+(?:el\\s+(?:pago\\s+)?|todo\\s+el\\s+pago\\s+)?complet\\w*|\\bno\\s+tiene\\s+el\\s+total\\b';
// Las correcciones de NO_DECIR_GESTOR_IA que mandaban a la zona o al parcial.
export const CAMBIOS_V466 = {
  '«andoy»': 'quítalo: no digas dónde andas; di por qué le escribes (para darle seguimiento a su cuenta)',
  'frase sin verbo («Andando por…»)': 'quítalo: no digas dónde andas; di por qué le escribes (para darle seguimiento a su cuenta)',
  '«hoy andaré»': 'quítalo: no digas dónde andas; si pasas, «paso a su domicilio a recibir su pago»',
  '«abono parcial»': 'pide su pago completo, con su monto',
  'decirle qué está obligado a pagar o qué le pasa a su cuenta': 'quítalo y pide su pago, con su monto',
  'giros de escrito': 'como en WhatsApp: «si tiene oportunidad de…», «me platica»',
};
// Por qué le escribe (las dos que escogió Angel), rotada por JS con el cliente
// y lo que vio: «txt» va en «El cliente».
export const RAZONES_ANGEL = [
  { id: 'seguimiento', angulo: 'seguimientocta', txt: 'le escribes para darle seguimiento a su cuenta' },
  { id: 'revision', angulo: 'revisandocta', txt: 'revisaste su cuenta y todavía te aparece con atraso; por eso le escribes personalmente' },
];
// La razón de este mensaje: la de su ángulo (camino de la v459) o la que rota
// JS; si él pidió que le escribieras (o la información de su cuenta), esa.
export function razonV466(semilla, { angulo = null, pidio = '' } = {}) {
  if (pidio === 'contacto') return { id: 'pidio', txt: 'él te pidió que le escribieras' };
  if (pidio === 'info') return { id: 'pidio', txt: 'él te pidió la información de su cuenta' };
  return RAZONES_ANGEL.find(r => angulo && r.angulo === angulo.id) || RAZONES_ANGEL[fnv(String(semilla) + '|razon') % RAZONES_ANGEL.length];
}
// Lo que viene de las tablas de siempre (los lectores de la nota, los ángulos
// de la v459) con «algún abono», «alguna cantidad» o «un parcial»: con
// PIDE_REQUERIDO, su pago. (La nota del gestor no se toca: lo que él escribió
// manda, y entonces el parcial no se prohíbe: parcialPedidoV466.) «hacer su
// pago» y no «realizar»: en el camino de la v459 «realizar» es palabra prohibida.
export function sinParcialV466(t) {
  if (!PIDE_REQUERIDO) return t;
  return String(t == null ? '' : t)
    .replace(/,?\s*aunque\s+sea\s+(?:un\s+)?parcial\b/gi, '')
    .replace(/\s+o\s+un\s+parcial\b/gi, '')
    .replace(/\b(dar|hacer)\s+alg[uú]n\s+abono\b/gi, 'hacer su pago')
    .replace(/\b(dar|hacer)\s+un\s+abono\b/gi, 'hacer su pago')
    .replace(/\balg[uú]n\s+abono\b/gi, 'su pago')
    .replace(/\balguna\s+cantidad\b/gi, 'su pago')
    .replace(/\s{2,}/g, ' ');
}
// Lo que busca la nota según sus lectores («Que hoy dé su abono…»): con
// PIDE_REQUERIDO, su pago (con su monto si lo trae `suPago`) y sin el parcial.
export function conSuPagoV466(t, suPago = 'su pago') {
  if (!PIDE_REQUERIDO) return t;
  return sinParcialV466(t).replace(/\bd[eé]\s+su\s+abono\b/g, `haga ${suPago}`).replace(/\bsu\s+abono\b/g, 'su pago');
}
// El parcial lo pide el gestor para ESTE mensaje: su nota lo dice o eligió
// «💵 Abono parcial» en «Alternativa a ofrecer». Lo que él escoge manda (un
// chip que no hace nada es un silencio); lo que ya no sale es el parcial solo.
// (Lo que escogía el lector de la nota —«se quedó sin trabajo»: el ángulo
// cede— no cuenta: al que le cuesta pagar, trato amable y su pago. `lect` se
// queda en la firma por quien lo llama.)
export const parcialPedidoV466 = (c, lect) => !!c && (c.solucion === 'abono'
  || /\bparcial\w*|\buna\s+parte\b|\blo\s+que\s+(?:pueda|tenga)\b|\bincomplet/i.test(String(c.nota || '')));

// Lo que cada chip le dice al modelo (después de los ejemplos). `d`, del caso:
// { noSabe, breve, detallado, molesto, noPuede, abierta, diaFijo, pregunta,
// firme } (abierta: lo que pide es lo de sus ejemplos, no lo de la nota, el
// sugerido o el PAX; diaFijo: tu paso ya tiene día; pregunta: la entrada ya
// pregunta cómo está; firme: la frase de Alta que escogió JS).
export const TONOS_ANGEL = {
  suave: {
    nombre: 'Presión suave',
    como: d => [
      SIN_COMO_ESTA_V481 ? 'Como alguien que lo busca, no que le cobra. Igual de cálido que los ejemplos o más, y sin prisa.'
        : 'Como alguien que lo busca para saber cómo está, no para cobrarle. Igual de cálido que los ejemplos o más, y sin prisa.',
      // (Corto o al que le molesta no le cabe; si la entrada ya lo pregunta, no dos veces.)
      // (v481 · Sin «cómo está»: después de la entrada, lo tuyo.)
      SIN_COMO_ESTA_V481 ? 'No le preguntes cómo está, cómo ha estado ni cómo le ha ido, ni le digas que quieres saber de él: después de la entrada, lo tuyo.'
        : !d.molesto && !d.breve && !d.pregunta && 'Pregúntale cómo se encuentra o cómo le ha ido, en una oración tuya.',
      'Cercano, sencillo y de usted. Formula una pregunta cordial o un pedido amable según la acción del plan. El pago se pide con claridad, sin convertirlo en una invitación comercial ni sustituirlo por que revise su cuenta. El monto y el estado de la cuenta se dicen sin reproche ni urgencia añadida. La cortesía va en el trato; no escribas «amablemente», «con naturalidad» ni «pago solicitado» como fórmulas.',
      d.planGestion && 'Conserva la acción del plan: horario, pago, aviso o comprobante. Una sola petición principal; si el plan ya pregunta o invita, no añadas otra pregunta genérica de disponibilidad.',
      'El día de pago se menciona una vez como contexto. Evita repetir hoy en la misma oración o justificar otra vez por qué quieres que conteste.',
      'Habla del pago y de la atención que puedes ofrecer. Termina cuando quede claro: sin explicaciones de estatus, expedientes o seguimiento adecuado, ni frases para llenar Detallado.',
      // (Sin sus palabras: con «qué posibilidad tiene hoy» escrito, el modelo lo
      // copiaba en el 68 % de los mensajes; él, en el 15 %.)
      d.abierta && !d.planGestion && (d.requerido
        ? `Lo que pides va como una pregunta amable: si${d.diaFijo ? ' ese día' : ' hoy'} puede realizar su pago (el de arriba)${d.cierre ? '' : ', y tú pasas a recibirlo'}.`
        : `Lo que pides va como una pregunta abierta: que él te diga qué puede${d.diaFijo ? '' : ' y cuándo'}, y tú te acomodas.`),
    ],
  },
  media: {
    nombre: 'Presión media',
    como: d => [
      'Directo y amable, como cuando le escribes a diario. Con su voz, pero más al grano que los ejemplos.',
      d.desarrolloLibre
        ? 'Sé concreto y amable. El plan de gestión define el orden y el argumento del cuerpo; conserva la petición de pago y los datos obligatorios.'
        : d.noSabe
        ? 'Después de lo de su cuenta, primero lo del comprobante (por si ya pagó) y luego lo que pides; no le expliques por qué le escribes antes de pasar.'
        : 'Después de lo de su cuenta, ve a lo que pides: no le expliques por qué le escribes antes de pasar ni le digas que a lo mejor ya pagó.',
      !d.breve && !d.detallado && 'Una o dos oraciones menos que los ejemplos.',
    ],
  },
  alta: {
    nombre: 'Presión alta',
    como: d => [
      d.desarrolloLibre ? 'Firme y directo, con respeto. El plan de gestión define el desarrollo; conserva la firmeza y la petición de pago.'
        : 'Firme y directo, con respeto. Sin rodeos y sin explicarle por qué le escribes antes de pasar.',
      // (r3) En «No sé si ya pagó», firme sin dar por hecho que no pagó.
      d.noSabe && 'No das por hecho que no ha pagado: le pides que hoy mismo te confirme, con su comprobante si ya pagó o con su abono de hoy si no.',
      // (Al que le molesta o le cuesta pagar, la firmeza no se exige: breve y sin presionar.)
      !d.molesto && !d.noPuede && `Que se note que tiene que quedar: «${d.firme}» (con tus palabras).`,
    ],
  },
};

// v461 r3 · EL LARGO, EN PALABRAS (Extensión × Presión). En la prueba real
// con oraciones («de 3 a 4 oraciones») Corto salía del largo de Normal (Media
// 64 palabras en los dos) o más largo (Alta, 78 contra 63): el modelo no cuenta
// oraciones. En palabras, contando la entrada y la despedida, y la revisión lo
// exige. Medido: sus 30 primeros mensajes van de 94 a 114 palabras (Suave
// Normal) y sus 30 seguimientos de 61 a 92. Alta, como Media. A lo que el caso
// obliga (lo que va tal cual, la alternativa, la nota, lo autorizado) se le
// suman sus palabras (largoDelMensaje).
// (Prueba real r3: con Suave el modelo escribe 110–120 en Detallado y 80 en
// Corto; los rangos van a lo que logra, y la revisión deja un 10 % de holgura
// —holguraDelLargo— para no caer al banco por cinco palabras.)
export const LARGOS_ANGEL = {
  primer: { suave: { corto: [50, 80], normal: [85, 125], detallado: [115, 165] }, media: { corto: [35, 60], normal: [55, 90], detallado: [85, 130] } },
  seguimiento: { suave: { corto: [30, 55], normal: [55, 90], detallado: [80, 120] }, media: { corto: [25, 45], normal: [40, 70], detallado: [65, 100] } },
};
export const holguraDelLargo = ([min, max]) => [Math.round(min * 0.9), Math.round(max * 1.1)];
export function largoDelMensaje({ tipo = 'primer', tono = 'media', extension = 'normal', extra = 0 } = {}) {
  const t = LARGOS_ANGEL[tipo === 'seguimiento' ? 'seguimiento' : 'primer'];
  const b = (t[tono === 'suave' ? 'suave' : 'media'] || t.media)[extension] || t.media.normal;
  const e = Math.max(0, Math.round(extra));
  return [b[0] + e, b[1] + e];
}

// Lo que explica por qué escribe antes de pasar, como lo dicen sus ejemplos
// («no quisiera llegar dando por hecho…», «no quiero asumir…», «cualquiera de
// esas opciones está bien»): con Media y Alta, ni en el mensaje (la revisión)
// ni en los ejemplos que se enseñan (ejemplos-angel.mjs). Lo dicen así 10 de
// sus 30 primeros mensajes y 1 de sus 30 seguimientos.
export const EXPLICA_TONO_SRC = '\\bdando\\s+por\\s+hecho\\b|\\bno\\s+quisiera\\s+(?:llegar|asumir|suponer)\\b|\\bno\\s+quiero\\s+(?:simplemente\\s+)?(?:llegar|asumir|suponer|hacer\\s+una\\s+suposici)|\\bsuponiendo\\b|\\bcualquiera\\s+de\\s+esas\\b';

// El orden del primer mensaje (después de la entrada), por chip. `si`: cuándo
// no choca con el caso. (El seguimiento y el que pidió que le escribieran
// —«al empezar lo tuyo»— no llevan orden: tonoDelMensaje.)
//   paso      no con «No sé si ya pagó» (no hay «andas por su zona») ni con
//             la nota que no deja decirlo; con día fijo (la nota, la noche),
//             solo «cuándo pasas»; no en Corto (no cabe)
//   pregunta  no al que le molesta, no en Corto, no si la entrada ya pregunta
//   directo   no con «No sé si ya pagó» (el comprobante va primero) ni con el
//             sugerido o el PAX (van en su propia oración)
export const ORDENES_ANGEL = [
  { id: 'dato', tonos: ['suave', 'media', 'alta'], txt: () => 'Después de la entrada, primero lo de su cuenta y después lo que pides.' },
  { id: 'paso', tonos: ['suave', 'media', 'alta'], si: d => d.dondeAndas && !d.noSabe && !d.breve && (!d.sinZona || d.diaFijo) && !d.sinPaso,
    txt: d => `Después de la entrada, primero ${d.diaFijo ? 'cuándo pasas' : 'dónde andas o cuándo pasas'}, y después lo de su cuenta y lo que pides.` },
  { id: 'pregunta', tonos: ['suave'], si: d => !SIN_COMO_ESTA_V481 && !d.molesto && !d.breve && !d.pregunta, txt: () => 'Después de la entrada, primero le preguntas cómo ha estado, y después lo de su cuenta y lo que pides.' },
  { id: 'directo', tonos: ['media', 'alta'], si: d => !d.noSabe && !d.fijaAparte, txt: () => 'Después de la entrada, lo de su cuenta y lo que pides en la misma oración.' },
];

// La frase de la firmeza de Alta, rotada por JS (con una sola, salía calcada en
// todos los mensajes Alta). La revisión acepta cualquiera. (r3) En «No sé si
// ya pagó» no da por hecho que no pagó: lo que tiene que quedar hoy es su
// respuesta (el comprobante o su abono).
export const FIRMES_ANGEL = [
  h => `Es importante que${h} quede su abono`,
  h => `Necesito que${h} quede su abono`,
  h => `Le pido que${h} quede su abono`,
];
// v466 · Lo que tiene que quedar es su pago.
export const FIRMES_V466_ANGEL = [
  h => `Es importante que${h} quede su pago`,
  h => `Necesito que${h} quede su pago`,
  h => `Le pido que${h} quede su pago`,
];
export const FIRMES_NOSABE_ANGEL = [
  h => `Le pido que${h} me confirme cómo va su pago`,
  h => `Necesito que${h} me confirme si ya realizó su pago`,
  h => `Es importante que${h} quede resuelto lo de su pago`,
];

/**
 * v461 · El tono que manda (el chip; con el tono de la nota y sin Alta, Suave)
 * y el orden del primer mensaje, o null con el interruptor apagado.
 *   semilla  lo que cambia en cada generación (los ejemplos que vio) y el cliente
 */
export function tonoDelMensaje(c, { lect = null, seg = false, comoPidio = '', dondeAndas = true, semilla = '', noSabe = false, breve = false,
                                   fijaAparte = false, diaFijo = false, pregunta = false, hoyTxt = ' hoy', sinPaso = false } = {}) {
  if (!TONO_POR_PRESION) return null;
  // (r3: el chip tal como lo tocó el gestor; con Alta en «No sé si ya pagó» el
  // árbitro lo encajaba a Media y salía igual.)
  const chip0 = c.presionChip || c.presion;
  const chip = ['suave', 'media', 'alta'].includes(chip0) ? chip0 : 'media';
  const tono = chip !== 'alta' && lect && lect.tono ? 'suave' : chip;
  // (v477 · `sinPaso`: con la oferta de pasar al final, el orden no empieza por tu paso.)
  const d = { molesto: c.tipo === 'molesto', dondeAndas, noSabe, breve, fijaAparte, diaFijo, pregunta, sinZona: PIDE_REQUERIDO, sinPaso };
  const ordenes = seg || comoPidio ? [] : ORDENES_ANGEL.filter(o => o.tonos.includes(tono) && (!o.si || o.si(d)));
  const o = ordenes.length ? ordenes[fnv(semilla + '|' + tono) % ordenes.length] : null;
  const firmes = noSabe ? FIRMES_NOSABE_ANGEL : PIDE_REQUERIDO ? FIRMES_V466_ANGEL : FIRMES_ANGEL;
  const firme = firmes[fnv(semilla + '|firme') % firmes.length](hoyTxt);
  return { chip, tono, porNota: tono !== chip, orden: o ? { id: o.id, txt: o.txt(d) } : null, firme };
}

//   sel  lo que escogió elegirEjemplosAngel: { tipo, ids, textos, yo, yoPila,
//        nombre, trato, cuenta, franja, minutos, diaEj }
function promptAngel(c, { sel, anteriores = [], evitarArgumento = [], evitarPlan = [] }) {
  const yo = sel.yo, yoPila = sel.yoPila || sel.yo;
  const franja = sel.franja;
  const saludo = franja === 'manana' ? 'buenos días' : franja === 'tarde' ? 'buenas tardes' : 'buenas noches';
  const Saludo = mayus(saludo);
  const parte = franja === 'manana' ? 'la mañana' : franja === 'tarde' ? 'la tarde' : 'la noche';
  const seg = sel.tipo === 'seguimiento';
  const breve = c.extension === 'corto' || c.tipo === 'molesto';
  const alta = c.presion === 'alta';
  const tn = sel.nombre ? (sel.trato ? `${sel.trato} ${sel.nombre}` : sel.nombre) : '';
  const la = /^señor(a|ita)$/.test(sel.trato || '');
  const cuenta = sel.cuenta || '';
  const sugerido = c.sugerido > 0 ? dinero(c.sugerido) : '';
  const monto = !sugerido && Number(c.monto) > 0 ? dinero(c.monto) : '';
  const dias = !monto && !sugerido && Number(c.dias) > 0 ? Math.round(Number(c.dias)) : 0;
  const diasTxt = dias ? `${dias} ${dias === 1 ? 'día' : 'días'}` : '';
  const lect = c.lectura || null;
  // La oración propia de la nota (el lector la escogió en lugar del ángulo); con
  // la oferta del PAX, la suya de la oferta.
  const fijo = lect && !c.oferta ? lect.fijo : null;
  // El día y la hora de tu paso según la nota (como promptChat): la oración de
  // la nota que no ofrece pasar no lleva el día de TU paso.
  const cuando = c.cuando && !(fijo && fijo.sinPaso && !(lect && lect.cuando === c.cuando)) ? c.cuando : null;
  const diaNota = cuando ? cuando.dia : '';
  const franjaNota = cuando ? cuando.franja : '';
  const cuandoTxt = [diaNota, franjaNota].filter(Boolean).join(' ');
  const niegaHoy = diaNota === 'en estos días';
  const sinHoyNota = !!(lect && lect.sinHoy);
  // r2 · De noche, sin día ni hora de la nota, tu paso y su abono son mañana
  // (sus ejemplos ya dicen «mañana»: renderEjemplo); «hoy» chocaba con ellos.
  const nocheSinNota = franja === 'noche' && !diaNota && !franjaNota && !sinHoyNota;
  const diaPaso = diaNota || (nocheSinNota ? 'mañana' : '');
  // v477 · El cierre que escogió JS (elegirEjemplosAngel): la oferta de pasar,
  // tal cual, y la despedida. CI null: sin oferta (el interruptor, o su oración
  // o lo que busca la nota habla de tu paso). r2 · Con el día de tu paso
  // delante de «puedo» (el de la nota, o mañana si ya es de noche), y la
  // despedida de JS también sin oferta (DV).
  const DV = CIERRE_V477 && sel.cierre && sel.cierre.despedida ? sel.cierre.despedida : '';
  const CI = CIERRE_V477 && sel.cierre && sel.cierre.oferta
    ? { ...sel.cierre, oferta: ofertaConDiaV477(sel.cierre.oferta, cuandoTxt || (nocheSinNota ? 'mañana' : '')) } : null;
  // r3 · La nota dice que no quiere que pases (con cualquier chip): sin oferta y
  // sin la visita en lo que pides (SV: sin visita, por la oferta o por la nota).
  const noPasarNota = CIERRE_V477 && !!(lect && Array.isArray(lect.cats) && lect.cats.includes('noVisita'));
  const SV = !!CI || noPasarNota;
  // Con Alta, lo autorizado o «Abono parcial» el lector no lo dice ni lo
  // prohíbe (manda el chip): aquí, en «Además» y en la revisión.
  const noPasarChip = noPasarNota && !(lect.prohibir || []).some(x => /no quiere que pases/.test(String(x.txt || '')));
  const conDia = t => (c.oferta || !diaPaso ? t : enDiaDeNota(t, diaPaso, { unicode: true }));
  // r2 · Los lectores de la nota dicen «sin preguntarle (directo)»: la forma de
  // sus ejemplos sí pregunta («dígame qué posibilidad tiene»), y la revisión
  // lo permite. Se quita de lo que viene de ellos.
  const sinNoPreguntar = t => String(t || '').replace(/\s+y\s+sin\s+preguntarle(?:\s+directo)?/gi, '')
    .replace(/\s*Sin\s+preguntarle(?:\s+directo)?:\s*se\s+lo\s+ofreces\./gi, '').replace(/\s*Sin\s+preguntarle(?:\s+directo)?:\s*/gi, ' ').replace(/\s{2,}/g, ' ').trim();
  const quien = c.origen === 'libre' ? 'a una persona con crédito de Banco Azteca' : 'a un cliente que ya conoces';
  // v481 · Con la campaña, sin comprobante ni «quizá ya pagó» en cualquier
  // Extensión: si ya pagó por su cuenta, la campaña ya no se le aplica (Angel).
  // «No sé si ya pagó» no cambia este mensaje.
  const campana481 = !!c.oferta && esCampanaV481(c.oferta);
  // El plan no altera cifras, datos ni las oraciones fijas; determina el
  // argumento de las partes libres. Lo registramos entre generaciones para
  // que «Otra versión» cambie de objetivo comunicativo y no de sinónimos.
  // 1 · QUÉ BUSCAS (lo que buscan sus mensajes).
  // r3 · En telegráfico (CLAUDE.md §11), sin una oración que se pueda copiar:
  // la de la r2 («si ya pagó, que te mande su comprobante…; si no, que te diga
  // qué posibilidad tiene hoy, y que puedes pasar a su domicilio») salía en
  // casi todos los mensajes de la fase real 1 («qué posibilidad tiene hoy» en
  // el 68 % contra el 15 % de los suyos; «puedo pasar a su domicilio» en el
  // 68 % contra el 2 %) y la revisión de lo ya mandado la castigaba. Él ofrece
  // pasar SEGÚN lo que le digan. Sin «PAX»: es su sistema y el cliente no lo
  // conoce (d19 copió «le ofreces lo autorizado en el PAX»). Con la nota que
  // dice que no se le pida para hoy (lect.no 'hoymismo'), sin «hoy».
  const hoyTxt = sinHoyNota ? '' : ' ' + (diaPaso || 'hoy');
  const noHoyLect = !alta && !!(lect && Array.isArray(lect.no) && lect.no.includes('hoymismo'));
  const comprobanteTxt = 'Si ya pagó, que te mande su comprobante para revisarlo.';
  // v461 · El tono del chip (o el de la nota) y el orden del primer mensaje
  // (null con TONO_POR_PRESION apagado: la v460). «Dónde andas» no va de
  // primero si la nota no deja decirlo o lo dice ella.
  const T0 = tonoDelMensaje(c, {
    lect, seg,
    comoPidio: lect && (lect.cuenta === 'info' || (lect.cuenta === 'contacto' && c.tipo !== 'noContesta')) ? lect.cuenta : '',
    dondeAndas: !niegaHoy && !(lect && lect.sit) && !(lect && Array.isArray(lect.no) && (lect.no.includes('busco') || lect.no.includes('programado'))),
    semilla: (Array.isArray(sel.ids) ? sel.ids.join('.') : '') + '|' + String(c.semilla || sel.cuenta || c.nombre || ''),
    noSabe: c.situacion === 'seguimiento' && !campana481, breve, fijaAparte: !!sugerido || !!c.oferta, diaFijo: !!diaPaso, hoyTxt,
    pregunta: /¿/.test(String((sel.entrada && sel.entrada.texto) || '')),
    ...(SV ? { sinPaso: true } : {}),
  });
  const gestion = elegirGestionCobranza(c, {
    semilla: String(c.semilla || sel.cuenta || c.nombre || ''),
    fecha: String(c.fechaHoy || ''),
    usados: evitarPlan, seguimiento: seg,
    cierreOfrece: !!(CI && CI.oferta), tono: T0 ? T0.tono : '',
  });
  const noExigirComprobanteEnCadaVisita = !!gestion && !gestion.pideComprobante;
  // El tono determina la firmeza, no un segundo orden editorial contrario
  // al plan. Se conserva el orden particular de notas, acuerdos y ofertas.
  const desarrolloLibre = !!gestion && !c.oferta && !fijo &&
    !cuando && !c.acuerdo && c.situacion !== 'seguimiento';
  // v481 · El orden del mensaje de campaña (Normal y Detallado; el seguimiento, como estaba).
  const T = T0 && campana481 && !seg && !breve
    ? { ...T0, orden: { id: 'campana', txt: 'Después de la entrada: primero por qué le escribes (la campaña de regularización autorizada para su cuenta, con su cuenta); luego su atraso, en su propia oración; luego la campaña (lo que paga, lo que le cubre y por qué sale en menos); al final, la activación y la oferta de pasar.' } }
    : T0 && desarrolloLibre ? { ...T0, orden: null } : T0;
  const loQuePide = sugerido ? 'su pago sugerido (abajo)' : c.oferta ? 'lo que tienes autorizado para su cuenta (abajo)' : '';
  // v466 · Lo que pide es su pago, con su monto (PIDE_REQUERIDO): «su pago de *$1,375*».
  const PR = PIDE_REQUERIDO;
  const suPago = `su pago${monto ? ` de *${monto}*` : ''}`;
  // v478 · Con la campaña explicada, Alta pide lo de la campaña, no su atraso (con
  // el modelo real: «…la campaña de *$2,943*… le pido que hoy quede su pago de *$6,229*»).
  // (v481 · También en Corto: el mensaje de campaña pide lo de la campaña.)
  const pagoCampana = CAMPANA_V478 && c.oferta && (!breve || campana481) && esCampanaV478(c.oferta)
    ? (Array.isArray(c.cifrasOferta) && c.cifrasOferta[0] ? `su pago de la campaña, *${dinero(Number(c.cifrasOferta[0]))}*` : 'su pago de la campaña') : '';
  const busca00 = alta
    ? `Que${hoyTxt} quede ${PR ? (pagoCampana || suPago) : 'su abono'}. Firme y directo, con respeto: sin rodeos y sin amenazas; le dices que pasas a su domicilio a recibirlo.`
    // v481 · Con la campaña, lo que buscas es que la aproveche (sin comprobante: «Además»).
    : campana481
      ? `Que aproveche la campaña de regularización que tienes autorizada para su cuenta (abajo): ${pagoCampana || 'su pago de la campaña'} · pasar a su domicilio a recibirlo. ${T && T.tono === 'suave' ? 'Con su voz y sin prisa' : 'Con su voz'}, no con estas palabras.`
    : T && T.tono === 'suave' && PR
      ? `Lo que buscan sus ejemplos — ${SIN_COMO_ESTA_V481 ? '' : 'cómo está · '}si ya pagó, su comprobante · si no, ${loQuePide || `que${noHoyLect ? '' : hoyTxt} realice ${suPago}`} · pasar a su domicilio a recibirlo. Pídelo a la manera de UNO de los ejemplos, no con estas palabras, y sin prisa.`
    : T && T.tono === 'suave'
      ? `Lo que buscan sus ejemplos — ${SIN_COMO_ESTA_V481 ? '' : 'cómo está · '}si ya pagó, su comprobante · si no, ${loQuePide || `con qué abono puede${diaPaso ? '' : ' y cuándo'}`} · pasar a su domicilio, según lo que te diga. Pídelo a la manera de UNO de los ejemplos, no con estas palabras, y sin prisa.`
    : T && sugerido
      // (r3: con «si no, su pago sugerido» el modelo lo metía a media oración
      // —«si no, Su pago sugerido es de $600,»— y la revisión lo marcaba.)
      ? `Su pago sugerido, en su propia oración (abajo) · si ya pagó, su comprobante · pasar a su domicilio a recibirlo. Pídelo con su voz, no con estas palabras, y al grano.`
    : T
      ? `Si ya pagó, su comprobante · si no, ${loQuePide || `${PR ? suPago : 'su abono'}${noHoyLect ? '' : hoyTxt}`} · pasar a su domicilio a recibirlo. Pídelo con su voz, no con estas palabras, y al grano.`
    : `Lo mismo que buscan sus ejemplos de abajo — cómo va · si ya pagó, su comprobante · si no, ${
      sugerido ? 'su pago sugerido (abajo)' : c.oferta ? 'lo que tienes autorizado para su cuenta (abajo)' : PR ? `${suPago}${noHoyLect ? '' : hoyTxt}` : `cómo se encuentra y con qué abono puede${noHoyLect ? '' : hoyTxt}`
    } · pasar a su domicilio, según lo que te diga. Pídelo a la manera de UNO de los ejemplos, no con estas palabras.`;
  // v477 · La visita va al final, en la oferta («Además»): no en lo que pides.
  const busca0 = SV ? busca00.replace(/ · pasar a su domicilio(?: a recibirlo|, según lo que te diga)/, '').replace(/; le dices que pasas a su domicilio a recibirlo\./, '.') : busca00;
  // En «Visita hoy», sin situación especial ni sugerido, el comprobante no
  // tiene por qué dominar CADA versión. «No sé si ya pagó», Alta, notas,
  // ofertas y las gestiones centradas en verificar sí lo conservan.
  const buscaFlexible = noExigirComprobanteEnCadaVisita
    ? busca0.replace(/[Ss]i ya pagó, su comprobante · si no, /, '')
      .replace(/ · si ya pagó, su comprobante/, '')
    : busca0;
  // Lo que busca la nota manda (como en promptChat): «que te mande su comprobante cuando deposite».
  // (v466 · Con PIDE_REQUERIDO, su pago con su monto; el parcial, solo si el gestor lo pidió.)
  const buscaLect0 = lect && lect.busca && !alta && !sugerido && !c.oferta ? (parcialPedidoV466(c, lect) ? sinNoPreguntar(lect.busca) : conSuPagoV466(sinNoPreguntar(lect.busca), suPago)) : '';
  // (v477: la frase de siempre de los lectores, «…: le ofreces pasar a su domicilio», la dice la oferta.)
  const buscaLect = CI && buscaLect0 ? buscaLect0.replace(BUSCA_OFRECE_V477, '.') : buscaLect0;
  const busca = conDia(buscaLect ? (/comprobante|no le pides abono/i.test(buscaLect) ? buscaLect : `${buscaLect} ${comprobanteTxt}`) : buscaFlexible);
  // Cuando el caso cambia lo que se pide (Alta, el PAX, el sugerido, la nota),
  // de sus ejemplos solo la manera: la idea es la de arriba.
  const otraIdea = alta || !!c.oferta || !!sugerido || !!buscaLect;

  // 2 · EL CLIENTE (los datos exactos).
  // (La situación del chip —«No sé si ya pagó»— no es el tipo de sus ejemplos:
  // primer mensaje del día o seguimiento.)
  const noSabe = c.situacion === 'seguimiento' && !campana481;
  const sit = noSabe ? 'seguimiento' : 'visita';
  // v464 · Su día de pago (DIA_DE_PAGO_ANGEL), solo en el primer mensaje: 'hoy'
  // (es hoy y el mensaje puede decir «hoy»), 'fue' («No sé si ya pagó» con
  // otro día) o '' (nada, como la v461). De noche, con tu paso en otro día o
  // con la nota que no deja pedir para hoy, «hoy» lo prohíbe otra regla.
  const diaPagoTxt = String(c.diaPago || '').trim().toLowerCase();
  const diaPagoHoyOk = franja !== 'noche' && !diaNota && !sinHoyNota && !noHoyLect;
  const DP = DIA_DE_PAGO_ANGEL && !seg && diaPagoTxt ? (c.hoyEsDiaPago ? (diaPagoHoyOk ? 'hoy' : '') : noSabe ? 'fue' : '') : '';
  // (v464: el mismo día de pago, «Ya pasó su día de pago» era falso.)
  const pagoTxt = DP === 'hoy' && noSabe ? `Hoy es su día de pago (${diaPagoTxt}) y todavía no ves su abono; puede que ya lo haya hecho.`
    : `Ya pasó su día de pago${c.diaPago ? ` (${String(c.diaPago).toLowerCase()})` : ''} y no ves su abono; puede que ya haya pagado.`;
  // (r3: si la nota dice que no se le diga que está en tu visita de hoy, sin «hoy».)
  const noVisitaLect = !alta && !c.oferta && !!(lect && Array.isArray(lect.no) && (lect.no.includes('busco') || lect.no.includes('programado')));
  // v466 · Por qué le escribes (RAZONES_ANGEL, rotada por JS), sin dónde andas.
  // (Si él pidió que le escribieras o la información de su cuenta, esa es la razón: va al empezar lo tuyo.)
  const razon = PR ? razonV466((Array.isArray(sel.ids) ? sel.ids.join('.') : '') + '|' + String(c.semilla || sel.cuenta || c.nombre || ''),
    { pidio: lect && lect.cuenta === 'info' ? 'info' : lect && lect.cuenta === 'contacto' && c.tipo !== 'noContesta' ? 'contacto' : '' }) : null;
  const sitTxt0 = noSabe ? pagoTxt
    : PR ? (seg ? 'Le sigues dando seguimiento a su cuenta.' : `Por qué le escribes: ${razon.txt}.`)
    : seg ? 'Sigues en tu ruta por su zona.' : noVisitaLect ? 'Andas por su zona.' : 'Hoy está en tu ruta: andas por su zona.';
  const sitTxt = lect && lect.sit && !c.oferta && !alta ? (noSabe ? `${pagoTxt} ${lect.sit}` : lect.sit)
    : diaNota ? (niegaHoy ? `${noSabe ? pagoTxt + ' ' : ''}${PR ? 'Tu nota dice que no pasas a su domicilio sino hasta otro día' : 'Tu nota dice que no pasas por su zona sino hasta otro día'}: el mensaje le avisa que pasas en estos días. No le digas dónde andas ni por qué.`
                          : `${noSabe ? pagoTxt + ' ' : ''}${PR ? `Tu nota dice que pasas a su domicilio ${cuandoTxt}` : `Tu nota dice que pasas por su zona ${cuandoTxt}`}: es lo que le avisa el mensaje, no «hoy».`)
    : franjaNota ? `${sitTxt0} Pasas ${franjaNota} (lo dice tu nota).`
    // (r3 · Si la nota dice que no quiere que pases, sin tu paso.)
    : franja === 'noche' ? `${noSabe ? pagoTxt + ' ' : ''}Ya es de noche: ${noPasarNota ? 'lo que pides es para mañana' : 'si le dices que pasas a su domicilio, que sea mañana'}; no le digas «hoy».`
    : sitTxt0;
  // v481 · Con la campaña, la razón de escribir es ella (la noche o tu nota, detrás).
  const sitTxtV481 = campana481 && !seg
    ? `Por qué le escribes: la campaña de regularización que el banco autorizó para su cuenta.${sitTxt !== sitTxt0 ? ' ' + sitTxt : ''}` : sitTxt;
  const intento = lect && c.tipo === 'noContesta' ? lect.intento : '';
  // r3 · Lo de «un parcial también está bien» va abajo, en «Además», después
  // de los ejemplos (posicional): aquí, antes, se perdía (d25).
  const parcialPorNota = !sugerido && !c.oferta && !alta;
  // v466 · Con PIDE_REQUERIDO, el parcial solo si el gestor lo pide (la nota o el chip «Abono parcial»).
  const parcialNota = parcialPedidoV466(c, lect);
  const tipoTxt = {
    normal: '',
    noPuede: 'Le cuesta pagar: trato amable, sin presionar.',
    noContesta: intento ? `Le ${lect.llamada ? 'marcaste' : 'escribiste'} ${intento}: puedes decirlo una vez («le ${lect.llamada ? 'marqué' : 'escribí'} ${intento}…»), sin decir que no contestó ni reclamárselo; que sea fácil contestarte.`
      : 'No contestó tus últimos mensajes: no se lo reclames ni los cuentes; que sea fácil contestarte.',
    molesto: 'Le molesta que le escriban: breve, respetuoso y sin insistir.',
  }[c.tipo] || '';
  // (v461: con el tono del chip, el tono va en su sección, después de los ejemplos; aquí solo el de la nota.)
  const tonoTxt = lect && lect.tono && !alta ? lect.tono : T ? '' : { suave: 'Tono cálido, con trato; sin prisa en la voz.', alta: 'Tono firme y directo, con respeto. Sin amenazas ni advertencias que no estén aquí.' }[c.presion] || '';
  // r2 · Lo que das en el primer mensaje, según lo que hay (sin cuenta, sin
  // monto, con sugerido): la viñeta fija («le das su cuenta y su monto»)
  // contradecía «sin cantidades» y, con el sugerido, empujaba a escribirlo
  // como su atraso.
  const das = [cuenta && 'su cuenta', monto ? 'su atraso' : dias ? 'sus días de atraso' : ''].filter(Boolean);
  // r3 · La entrada la escoge JS (ejemplos-angel.mjs, elegirEntrada): las
  // formas de sus 60, también «Hola, …» y «¿Cómo está?».
  const entradaTxt = sel.entrada && sel.entrada.texto ? sel.entrada.texto : '';
  // r3 · El seguimiento no repite la cuenta ni el monto (de sus 30
  // seguimientos ninguno trae la cuenta y solo tres el monto; en la fase real
  // 1, los seis los repetían) y no inventa una plática (d13: «lo que
  // platicamos», sin respuesta).
  const minTxt = Number.isFinite(sel.minutos) ? ` de hace ${Math.round(sel.minutos)} min` : '';
  const datos = [
    entradaTxt ? `Empieza así, tal cual (es ${parte}): «${entradaTxt}»` : `Saludo: «${Saludo}» (es ${parte}).`,
    !tn ? 'No tienes su nombre seguro: salúdalo sin nombre ni trato.'
      : seg ? `Se llama ${tn}. En el seguimiento se saluda como va arriba.`
      : `Se llama ${tn}: así ${la ? 'la' : 'lo'} saludas${sel.trato ? ', con su trato' : ''}.`,
    cuenta ? `Su cuenta, con # y en negritas: *${cuenta}*.` : 'No tienes su número de cuenta: no escribas ninguno.',
    monto ? `Su atraso, en negritas: *${monto}*.` : sugerido ? `De su atraso no le das cantidad: la que va es su pago sugerido, *${sugerido}* (abajo).` : dias ? `Su atraso: ${diasTxt} (dilo así, en días y con ese número, sin cantidades).` : 'Este mensaje va sin cantidades: no escribas ningún monto.',
    `Tú: ${yo}, gestor de cobranza de Banco Azteca${yoPila !== yo ? ` (de pila, ${yoPila})` : ''}.`,
    seg ? `Ya le escribiste hoy${cuenta ? ' con esta cuenta' : ''}${Number.isFinite(sel.minutos) ? ` (el último mensaje, hace ${Math.round(sel.minutos)} min)` : ''} y no ha contestado: este es tu seguimiento, como los de los ejemplos. No te presentes otra vez.${das.length ? ` No repitas ${das.join(' ni ')}: ya van en tu mensaje${minTxt} (sus seguimientos no los repiten).` : ''} No te ha contestado: lo tuyo fue un mensaje, no una plática.`
        : `Es tu primer mensaje de hoy${cuenta ? ' con esta cuenta' : ''}: ${entradaTxt ? `la entrada ya trae tu presentación${das.length ? (T && T.orden || gestion ? '; le das ' : '; después le das ') + das.join(' y ') : ''}` : `te presentas${das.length ? ' y le das ' + das.join(' y ') : ''}`}${(T && T.orden || gestion) && entradaTxt && das.length ? ' (en el orden de abajo)' : ', como en los ejemplos'}.${sugerido ? ' La única cantidad del mensaje es su pago sugerido (abajo): no la presentes como su atraso.' : ''}`,
    sitTxtV481, DP === 'hoy' && !noSabe ? `Hoy es su día de pago (${diaPagoTxt}).` : '', tipoTxt, tonoTxt,
  ].filter(Boolean);

  // 3 · LA NOTA (como en promptChat: lo que ningún lector reconoció).
  const notaVisible = lect && !lect.sinUsar ? lect.resto.join(', ') : c.nota;
  const aQuien = tn ? `${sel.trato === 'señor' ? 'el ' : sel.trato ? 'la ' : ''}${tn} del saludo` : 'el cliente del saludo';
  const notaSec = notaVisible && NOTA_MANDA
    ? `## Lo que sabes de este cliente\nLo apuntó el gestor de pie y es cierto. Úsalo para escribirle mejor, con tus palabras: si dice cómo es o cómo le va, cambia cómo entras y en qué te apoyas.${notaHablaDelPaso(c.nota) || (lect && lect.cuando) ? ' Lo de cuándo pasas ya está arriba: no lo repitas de la nota.' : ''} El mensaje es para ${aQuien}, aunque la nota hable de otra persona (quién contesta, con quién vive, de quién es el teléfono): a esa persona no le escribes ni la mencionas. No copies la nota ni la resumas, no inventes días, horas ni cifras que no diga y nunca la uses como reclamo.\n${bloqueNotaGestor(notaVisible)}\n\n`
    : '';

  // 4 · LO QUE EL CASO OBLIGA Y SUS EJEMPLOS NO TRAEN (va DESPUÉS de los
  // ejemplos, posicional y concreto). Las oraciones que van tal cual: `literales`.
  const ademas = [];
  const literales = [];
  const exigir = [];
  const prohibir = [];
  const esc = x => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // v478 · La campaña explicada (null: no es campaña, Corto o el interruptor; la v477).
  // (v481 · Con CAMPANA_V481, la de la v481: el porqué y la comparación también en Normal.)
  const CAMP = c.oferta && !breve ? (CAMPANA_V481 ? elegirCampanaV481 : elegirCampanaV478)({ oferta: c.oferta, extension: c.extension === 'detallado' ? 'detallado' : 'normal',
    // (En el seguimiento no se repite su monto: sin compararlo.)
    monto: !seg && Number(c.monto) > 0 ? Math.round(Number(c.monto)) : 0, sugerido: Math.round(Number(c.sugerido) || Number(c.sugeridoBanco) || 0),
    dias: Number(c.dias) || 0, diaPagoHoy: DP === 'hoy', conConsecuencia: alta && !!c.consecuencia, usadas: c.campanaUsada || null,
    semilla: String(c.semilla || sel.cuenta || c.nombre || ''), fecha: String(c.fechaHoy || '') }) : null;
  // v464 · Su día de pago (DP, arriba): la razón de escribirle hoy o, en «No sé
  // si ya pagó», el dato de por qué le preguntas. Primero en «Además».
  if (DP) {
    ademas.push(DP === 'hoy'
      ? `Hoy es su día de pago (${diaPagoTxt}): es tu razón para escribirle hoy. Dilo una vez y sin reclamo, con esas palabras («su día de pago»).`
      : `Su día de pago fue el ${diaPagoTxt}: dilo una vez, como el dato de por qué le preguntas y sin reclamo («su día de pago fue el ${diaPagoTxt}»).`);
    // (Si no lo dice tras las vueltas, es de forma: el mensaje no queda mal.)
    // (También «su fecha de pago» y «le tocaba realizar su abono»: en la prueba
    // real, T12 lo dijo así en la 3ª vuelta y la revisión no lo reconocía.)
    exigir.push({ src: '\\b(?:d[ií]a|fecha)\\s+de\\s+pago\\b|\\ble\\s+toca(?:ba)?\\s+(?:realizar\\s+|hacer\\s+|dar\\s+)?(?:su\\s+)?(?:pago|abono)\\b', flags: 'i',
                  txt: DP === 'hoy' ? `que hoy es su día de pago (${diaPagoTxt})` : `que su día de pago fue el ${diaPagoTxt}`, ...(REPARAR_ANGEL ? { forma: true } : {}) });
  }
  if (sugerido) {
    const s = `Su pago sugerido es de *${sugerido}*.`;
    literales.push(s);
    ademas.push(`En lugar de preguntarle qué cantidad tiene, le pides su pago sugerido, en su propia oración y tal cual: «${s}» No le digas que puede ser menos ni lo llames su atraso.`);
    exigir.push({ src: '(?:^|[.!?…]\\s+)' + esc(s.replace(/\*/g, '')) + '(?=\\s|$)', flags: '',
      txt: `el sugerido como oración independiente, con punto antes y después: «${s}»; no lo pegues tras «así que», una coma o una condicional` });
  }
  if (c.oferta) {
    // r3 · Sin «PAX» en nada que el modelo pueda copiar (d19, d20 y d22 le
    // decían al cliente «lo autorizado en el PAX»): «lo que tienes autorizado
    // para su cuenta», en su propia oración (CLAUDE.md §11), con el marco de
    // la v459 de ejemplo («Le tengo autorizada una oferta para su cuenta: …»).
    const ejOf = lect && lect.fijoOferta ? lect.fijoOferta.ej[sit] || lect.fijoOferta.ej.visita : null;
    const ejOferta = ejOf && ejOf[0] ? ejOf[0] : 'Le tengo autorizada una oferta para su cuenta: «…»';
    if (!CAMP) ademas.push(`En lugar de preguntarle qué posibilidad tiene, le dices lo que tienes autorizado para su cuenta (abajo), en su propia oración, ${campana481 ? '' : 'después de lo del comprobante, '}con sus cifras tal cual y en dígitos. Lo copió el gestor tal como lo leyó: de ahí salen las cifras, la redacción es tuya. No las sumes, no las restes, no calcules descuentos ni porcentajes y no agregues condiciones, fechas ni plazos que no estén ahí. No pegues la nota ni sus abreviaturas. Por ejemplo: «${ejOferta}», con lo autorizado en lugar de «…» (con tus palabras).\n${aislarContenidoNoConfiable(c.oferta, 'lo autorizado para su cuenta')}`);
    else if (CAMP.v481) {
      // v481 · La campaña en su propio mensaje: lo que paga y le cubre, junto a lo
      // que pagaría normalmente; por qué sale en menos y la activación, tal cual.
      const cifraTxt = n => `*${dinero(n)}*`;
      ademas.push(`En lugar de preguntarle qué posibilidad tiene, le explicas la campaña de regularización que tienes autorizada para su cuenta (abajo): lo que paga con ella, con sus cifras tal cual y en dígitos, y lo que le cubre, solo con lo que dice lo autorizado (si no dice qué le cubre, que con eso su cuenta queda al corriente). Lo copió el gestor tal como lo leyó: de ahí salen las cifras, la redacción es tuya (no copies su texto). No las sumes, no las restes, no digas cuánto se ahorra, no calcules descuentos ni porcentajes y no agregues condiciones, fechas ni plazos que no estén ahí. No pegues la nota ni sus abreviaturas.\n${aislarContenidoNoConfiable(c.oferta, 'lo autorizado para su cuenta')}`);
      // (Lo que gana va con las cifras: en la prueba real, suelto detrás del
      // porqué, el modelo lo pegaba a esa oración y ya no salía tal cual.)
      const gana = 'y su cuenta queda al corriente';
      if (CAMP.comparar) ademas.push(CAMP.comparar.cubreProximo
        ? `Para que vea lo que le conviene, una cifra junto a la otra, sin restarlas ni decir cuánto se ahorra: para ponerse al corriente y dejar cubierto su pago de la próxima semana, normalmente serían ${cifraTxt(CAMP.comparar.cifra)}; con la campaña, todo eso queda cubierto con ${cifraTxt(CAMP.comparar.campana)} ${gana} (con tus palabras).`
        : `Para que vea lo que le conviene, una cifra junto a la otra, sin restarlas ni decir cuánto se ahorra: ${CAMP.comparar.contra === 'atraso' ? `su atraso, ${cifraTxt(CAMP.comparar.cifra)}` : `su pago sugerido, ${cifraTxt(CAMP.comparar.cifra)}`}, y con la campaña, ${cifraTxt(CAMP.comparar.campana)}, ${gana} (con tus palabras).`);
      else ademas.push('Lo que gana: con la campaña su cuenta queda al corriente (con tus palabras, sin cifras nuevas y sin hablar de intereses).');
      if (CAMP.porque) {
        literales.push(CAMP.porque.t);
        ademas.push(`Después, por qué sale en menos, en su propia oración, tal cual y con su punto final: «${CAMP.porque.t}» No le agregues nada a esa oración ni vuelvas a hablar de intereses.`);
      }
      if (CAMP.detallado && CAMP.porque) ademas.push('Que se note que la campaña es pagándolo en una sola exhibición (con tus palabras, sin cifras nuevas).');
      if (CAMP.riesgo) {
        literales.push(RIESGO_V478);
        ademas.push(`Lleva ${Math.round(Number(c.dias))} días de atraso: con la campaña su cuenta deja de crecer. Dilo en su propia oración y tal cual: «${RIESGO_V478}»`);
      }
      literales.push(CAMP.activa.t);
      ademas.push(`Después, en su propia oración, tal cual y con su punto final: «${CAMP.activa.t}»`);
    }
    else {
      // v478 · La campaña explicada: Normal, lo que paga, qué le cubre y que se
      // activa con un gestor; Detallado, además las cifras una junto a otra, lo
      // que gana según su atraso y la forma que escogió JS.
      const cifraTxt = n => `*${dinero(n)}*`;
      ademas.push(`En lugar de preguntarle qué posibilidad tiene, le explicas la campaña de regularización que tienes autorizada para su cuenta (abajo), después de lo del comprobante, en ${CAMP.detallado ? 'varias oraciones' : 'dos o tres oraciones'}: lo que paga con ella, con sus cifras tal cual y en dígitos, y qué le cubre, solo con lo que dice lo autorizado (si no dice qué le cubre, que con eso su cuenta queda al corriente). Lo copió el gestor tal como lo leyó: de ahí salen las cifras, la redacción es tuya. No las sumes, no las restes, no digas cuánto se ahorra, no calcules descuentos ni porcentajes y no agregues condiciones, fechas ni plazos que no estén ahí. No pegues la nota ni sus abreviaturas.\n${aislarContenidoNoConfiable(c.oferta, 'lo autorizado para su cuenta')}`);
      if (CAMP.forma) ademas.push(`Cómo va este mensaje: ${CAMP.forma.txt}`);
      if (CAMP.comparar) ademas.push(`Para que vea lo que le conviene, pon una cifra junto a la otra, sin restarlas ni decir cuánto se ahorra: ${CAMP.comparar.contra === 'atraso' ? `su atraso, ${cifraTxt(CAMP.comparar.cifra)}` : `su pago sugerido, ${cifraTxt(CAMP.comparar.cifra)}`}, y con la campaña, ${cifraTxt(CAMP.comparar.campana)}.`);
      if (CAMP.riesgo) {
        literales.push(RIESGO_V478);
        ademas.push(`Lleva ${Math.round(Number(c.dias))} días de atraso: con la campaña su cuenta deja de crecer. Dilo en su propia oración y tal cual: «${RIESGO_V478}»`);
      } else if (CAMP.alCorriente) ademas.push('Lo que gana con la campaña: su cuenta queda al corriente (dilo con tus palabras, sin cifras nuevas).');
      literales.push(CAMP.activa.t);
      ademas.push(`Después de explicar la campaña, en su propia oración y tal cual: «${CAMP.activa.t}»`);
    }
    // r2 · Como en la v459: las cifras de la oferta tienen que salir.
    if (Array.isArray(c.cifrasOferta) && c.cifrasOferta.length) exigir.push({ alguno: c.cifrasOferta, txt: 'las cifras de lo que tienes autorizado para su cuenta' });
    // v481 · Con la campaña, sin comprobante (si ya pagó por su cuenta, ya no se le aplica).
    if (campana481) ademas.push('Sin comprobante: no le pides comprobante ni le dices que a lo mejor ya pagó o que todavía no se refleja. Si ya pagó por su cuenta, la campaña ya no se le puede aplicar.');
  }
  const alt = !c.oferta ? ALTERNATIVAS[c.solucion] : null;
  if (alt) {
    ademas.push(`La alternativa que eliges: ${alt.nombre}. ${alt.idea} Lo que no puede faltar: ${alt.claveTxt}. Por ejemplo: «${alt.ej[0]}» (con tus palabras).`);
    exigir.push({ src: alt.clave.source, flags: alt.clave.flags, txt: alt.claveTxt });
  } else if (c.solucion === 'abono' && !sugerido && !c.oferta && (!PR || parcialNota)) {
    // («abono parcial» no lo dice él: NO_DECIR_GESTOR_IA.)
    ademas.push('Que se note que un parcial también está bien. Por ejemplo: «Si no tiene el total, aunque sea un parcial está bien» (con tus palabras).');
    exigir.push({ src: '\\bparcial\\b', flags: 'i', txt: 'que un parcial también está bien' });
  } else if (parcialPorNota && !alt && (!PR || parcialNota) && (c.tipo === 'noPuede' || (lect && Array.isArray(lect.si) && lect.si.some(x => x === 'parcial' || x === 'alamano'))
             || /\ble\s+cuesta\b|\bno\s+le\s+alcanza\b|\banda\s+cort[oa]\b|\bbatall\w*/i.test(String(c.nota || '')))) {
    // r3 · Le cuesta pagar (el perfil, la nota o lo que leyó el lector): que
    // un parcial también está bien, aquí y no antes de los ejemplos. En la
    // fase real 1, d25 («le cuesta pagar») salió igual que a cualquiera.
    ademas.push('Le cuesta pagar: que se note que un parcial también está bien. Por ejemplo: «Si no tiene el total, con algún abono me ayuda» (con tus palabras).');
  }
  // r3 · Lo que la nota escogía en la v459 como ángulo (lect.si, lect.no), en
  // líneas concretas: en la fase real 1, d24 («cobra los viernes, trabaja en
  // el mercado») no tenía nada de su nota y salió p10 calcado, con «hoy».
  if (lect && !alta && !c.oferta) {
    const si = Array.isArray(lect.si) ? lect.si : [], no = Array.isArray(lect.no) ? lect.no : [];
    // (v477: con la oferta de pasar al final, esa es la visita: aquí, solo el día o la hora que le queda.)
    if (si.includes('hora')) ademas.push(SV ? 'Que te diga qué día o a qué hora le queda mejor.' : `Que te diga a qué hora (o qué día) le encuentras, y pasas a su domicilio por ${PR ? 'su pago' : 'su abono'}.`);
    if (noHoyLect) ademas.push('No le pidas que sea hoy: que te diga cuándo.');
    if (noVisitaLect) ademas.push('No le digas que lo tienes en tu visita de hoy: pasas cuando te diga.');
  }
  if (fijo) {
    const ejF = ((fijo.ej && (fijo.ej[sit] || fijo.ej.visita)) || []).map(x => (parcialNota ? x : sinParcialV466(x)));
    const ideaF = sinNoPreguntar(parcialNota ? (fijo.idea && (fijo.idea[sit] || fijo.idea.visita)) || '' : sinParcialV466((fijo.idea && (fijo.idea[sit] || fijo.idea.visita)) || ''));
    ademas.push(`Lo que dice tu nota, y va en el mensaje: ${aSuTrato(conDia(ideaF), la)}${ejF[0] ? ` Por ejemplo: «${aSuTrato(conDia(ejF[0]), la)}» (con tus palabras).` : ''}`);
    if (fijo.clave) exigir.push({ src: fijo.clave.source, flags: fijo.clave.flags, txt: aSuTrato(fijo.claveTxt || '', la) });
  }
  if (lect && lect.trato && !seg && !alta && c.tipo !== 'noContesta' && c.tipo !== 'molesto') ademas.push(`Lo que sabes de él, para decírselo una vez: «${aSuTrato(lect.trato, la)}» (con tus palabras).`);
  const comoPidio = lect && lect.cuenta === 'info' ? 'info' : lect && lect.cuenta === 'contacto' && c.tipo !== 'noContesta' ? 'contacto' : '';
  if (comoPidio === 'contacto') ademas.push(`Él te pidió que le escribieras: dilo al empezar lo tuyo («Como me pidió, le escribo${lect.contactoHoy && !nocheSinNota ? ' hoy' : ''}…»).`);
  if (comoPidio === 'info') ademas.push('Él te pidió la información de su cuenta: dásela al empezar lo tuyo («Como me pidió, le comparto…»).');
  const acFecha = String((c.acuerdo && c.acuerdo.fechaTxt) || '').trim();
  const acMonto = String((c.acuerdo && c.acuerdo.montoTxt) || '').trim();
  const acuerdoFrase = acFecha ? `El ${acFecha} quedamos en un abono${acMonto ? ` de ${acMonto}` : ''}.` : (lect && lect.acuerdo) || '';
  if (acuerdoFrase) {
    literales.push(acuerdoFrase);
    ademas.push(`La promesa que no se cumplió, una sola vez, como hecho y sin reclamo, tal cual: «${acuerdoFrase}»`);
  }
  const CONSEC = {
    moratorios: 'Mientras no se ponga al corriente, se siguen generando intereses moratorios.',
    buro: 'Mientras no se ponga al corriente, se sigue reflejando en su historial de buró de crédito.',
  };
  const consecFrase = alta && c.consecuencia ? CONSEC[c.consecuencia] : '';
  if (alta) {
    // r2 · Con Alta, de sus ejemplos solo la voz: la idea (qué posibilidad
    // tiene, «cualquiera está bien») es la contraria.
    ademas.push(`${T ? 'Presión alta: lo' : `Presión alta: más firme que sus ejemplos. De ellos toma solo la voz (cómo saluda,${seg ? '' : ' cómo se presenta,'} cómo habla y cómo se despide). Lo`} que pides es que${hoyTxt} quede ${PR ? (pagoCampana || suPago) : 'su abono'}${SV ? '' : ` y que pasas a su domicilio a recibirlo (por ejemplo: «${mayus(conDia(PR ? 'hoy paso a su domicilio a recibir su pago' : 'hoy paso a su domicilio a recibirle su abono'))}», con tus palabras)`}.${campana481 ? '' : ' Si ya pagó, que te mande el comprobante, en media oración y sin dudar del atraso.'} No le preguntes qué posibilidad tiene ni le digas que cualquier respuesta está bien.${consecFrase ? ` La consecuencia real, en su propia oración y tal cual: «${consecFrase}»` : ''}`);
    if (consecFrase) literales.push(consecFrase);
  }
  // v477 · La oferta de pasar, al final y tal cual: la única vez que va la visita.
  if (CI) {
    literales.push(CI.oferta);
    ademas.push(`Al final, antes de la despedida, tal cual: «${CI.oferta}» Es la única vez que le dices que puedes pasar a su domicilio: antes no lo digas.`);
  }
  // r3 · En lugar de la oferta: con lo autorizado, sin esto, el modelo la usaba
  // para presionar («…para que no tengamos que pasar a su domicilio»).
  if (noPasarChip) ademas.push('Tu nota dice que no quiere que pases a su domicilio: no le ofreces pasar ni le dices que tendrías que ir.');
  const tel = String(c.telefono || '').trim();
  const telFrase = tel ? `Si gusta, también me puede marcar al ${tel}.` : '';
  if (telFrase) {
    literales.push(telFrase);
    ademas.push(`Antes de la despedida, tal cual: «${telFrase}»`);
  }
  if (!monto && !sugerido && !c.oferta) ademas.push(dias ? `Sin cantidades: sus ejemplos traen el monto de su cliente; en su lugar, ${seg ? 'si lo dices, ' : ''}su atraso en días: ${diasTxt}.` : 'Sin cantidades: sus ejemplos traen el monto de su cliente; este mensaje no lleva ninguno.');
  // (v477 r2 · Con la oferta, tu paso va en ella, con su día.)
  if (diaNota && !c.oferta) ademas.push(CI ? `Tu paso es ${cuandoTxt}: lo dice la oferta del final; no digas «hoy» (en los ejemplos ya va así).` : `Tu paso es ${cuandoTxt}: dilo así y no digas «hoy» (en los ejemplos ya va así).`);
  else if (franjaNota) ademas.push(CI ? `Tu paso es ${franjaNota}: lo dice la oferta del final.` : `Di que pasas ${franjaNota} (lo dice tu nota).`);
  else if (nocheSinNota && !c.oferta) ademas.push(SV ? 'Ya es de noche: lo que pides es para mañana; no digas «hoy» ni «al rato» (en los ejemplos ya va así).' : 'Ya es de noche: si le dices que pasas a su domicilio, es mañana; no digas «hoy» ni «al rato» (en los ejemplos ya va así).');
  const ademasSec = ademas.length ? `\n\n## Además, en este mensaje\n${ademas.map(x => '- ' + x).join('\n')}` : '';
  // v461 r3 · El largo en palabras (LARGOS_ANGEL), con lo que el caso obliga.
  const palabrasDe = x => String(x || '').split(/\s+/).filter(Boolean).length;
  let largo = T ? largoDelMensaje({ tipo: seg ? 'seguimiento' : 'primer', tono: T.tono, extension: breve ? 'corto' : c.extension === 'detallado' ? 'detallado' : 'normal',
    extra: literales.reduce((n, l) => n + palabrasDe(l), 0) + 15 * ((alt ? 1 : 0) + (fijo ? 1 : 0) + (c.oferta ? 1 : 0))
         + 10 * ((comoPidio ? 1 : 0) + (lect && lect.trato ? 1 : 0) + ademas.filter(x => /un parcial también está bien/.test(x)).length)
         + (DP ? 8 : 0)
         // v478 · La campaña: lo que va tal cual ya cuenta (la activación, los moratorios) y lo
         // autorizado lleva sus 15. Con el modelo real, Detallado salía de 117 a 149 palabras
         // contra un largo de 171 a 216: en Detallado, 10 menos.
         + (CAMP && CAMP.detallado ? -10 : 0)
         // v481 · La campaña en su propio mensaje: el largo lo pone lo que lleva (su
         // atraso, las cifras juntas, el porqué y la activación), no el de sus ejemplos.
         // El de Jorge que aprobó Angel tiene 143 palabras (Suave, Normal): 123–163.
         + (CAMP && CAMP.v481 ? (T.tono === 'suave' ? -35 : -10) + (CAMP.detallado ? 10 : 0) : 0) }) : null;
  // El largo de un plan depende del material, no de superar a los ejemplos.
  // Detallado permite explicar más, pero conserva el mínimo de Normal: pedir
  // 110 palabras sin hechos nuevos produjo «plazos registrados» inventados.
  if (largo && gestion && !c.frases) {
    const obligatorias = literales.reduce((n, l) => n + palabrasDe(l), 0);
    const base = (seg ? 15 : 25) + (DP ? 8 : 0);
    largo = [base + obligatorias, base + obligatorias + (breve ? 25 : c.extension === 'detallado' ? 65 : 40)];
  }
  // Variar lo que el texto ARGUMENTA, no solo el saludo. Si el caso ya trae
  // una oferta, una cifra sugerida, una nota con día o un mandato de Alta,
  // esas instrucciones siempre mandan; el eje es solo una guía de desarrollo.
  const argumentoIA = campana481 ? null : (sel.variacion
    ? { id: sel.variacion.id, instrucciones: sel.variacion.orden }
    : argumentoCobranzaPorChips(c, {
        semilla: (Array.isArray(sel.ids) ? sel.ids.join('.') : '') + '|' + String(c.semilla || ''),
        fecha: c.fechaHoy || '',
        recientes: evitarArgumento,
      }));
  const ordenObligatorio = !!(c.oferta || c.sugerido || fijo || diaNota || acFecha || alta);
  const argumentoSec = argumentoIA && !gestion
    ? '\n\n## Desarrollo particular de esta versión (subordinado al caso)\n' + argumentoIA.instrucciones
      + (ordenObligatorio ? ' No cambies el orden que las cifras, la nota, el tono o la oferta ya requieren.' : ' No copies la estructura de los ejemplos: desarrolla un cuerpo propio.')
    : '';
  const gestionSec = gestion ? '\n\n## Plan de gestión específico (manda en las partes libres)\n' + gestion.texto + '\n' : '';
  // v461 · El tono del chip (o el de la nota), después de los ejemplos y de la
  // nota, antes de «Además»: manda sobre los ejemplos. Con el orden de JS.
  const tonoSec = T ? `\n\n## El tono de este mensaje (manda sobre los ejemplos)\n${
    TONOS_ANGEL[T.tono].como({ noSabe, breve, desarrolloLibre, planGestion: !!gestion, detallado: c.extension === 'detallado', molesto: c.tipo === 'molesto', noPuede: c.tipo === 'noPuede',
                               abierta: !otraIdea, diaFijo: !!diaPaso, pregunta: /¿/.test(entradaTxt), firme: T.firme, requerido: PR, ...(SV ? { cierre: true } : {}) }).filter(Boolean)
      .map((x, i) => i ? x : `${T.porNota ? 'Como pide tu nota' : TONOS_ANGEL[T.tono].nombre}: ${minus(x)}`)
      .concat(T.orden ? [T.orden.txt] : [])
      .concat([`Largo: de ${largo[0]} a ${largo[1]} palabras en total, contando la entrada y la despedida.`]).map(x => '- ' + x).join('\n')}` : '';

  // Cuántas oraciones: las suyas, de 5 a 7 en el primer mensaje y de 3 a 6 en
  // el seguimiento, más lo que el caso agrega (r2: antes de los ejemplos, para
  // que «más breve» cuente lo que va tal cual).
  const mas = literales.length + (fijo ? 1 : 0) + (alt ? 1 : 0) + (comoPidio ? 1 : 0) + (lect && lect.trato ? 1 : 0);
  // r3 · Detallado pide más que sus ejemplos: en la fase real 1 salía MÁS
  // CORTO que Normal (mediana 87 palabras contra 96).
  const detallado = c.extension === 'detallado' && !breve;
  const libres = breve ? [3, 4 + mas] : seg ? [detallado ? 4 : 3, 7 + mas] : detallado ? [7, 9 + mas]
    : T && T.tono !== 'suave' ? [4, 7 + mas] : [5, 8 + mas];   // v461: Media y Alta, más al grano

  // 5 · SUS EJEMPLOS (armados con SU cliente de ejemplo, el gestor real y la
  // franja de ahora; sin comillas: lo que va entre comillas se copia). r2: en
  // la redacción no se dice que son de Angel (con García o Romero firman con
  // su nombre: «Así le escribe Angel» y luego «Soy Luis García» no cuadraba).
  const nEj = sel.textos.length;
  const cuantos = nEj === 4 ? 'cuatro' : nEj === 3 ? 'tres' : nEj === 2 ? 'dos' : 'un';
  const ejemplosSec = `## Así se les escribe a otros clientes\n${seg ? `Son ${cuantos} seguimientos, con tu nombre, a OTROS clientes (ya se les había escrito ese día y no contestaron)` : `Son ${cuantos} primeros mensajes del día, con tu nombre, a OTROS clientes`}, con los datos de ellos (su nombre, su cuenta y su monto), no los de este:\n\n`
    + sel.textos.map(t => ejemploSinV481(t, { campana: campana481 })).map((t, i) => `Ejemplo ${i + 1}:\n${t}`).join('\n\n')
    + (T
      // v461 · De ellos, la voz; el tono y el orden, los de «El tono de este mensaje».
      ? '\n\nEscribe uno NUEVO para este cliente. De ellos toma su voz: cómo saluda, cómo se presenta, sus palabras y cómo se despide.'
        + (T.tono === 'suave' && !otraIdea && !gestion ? ' Su idea también.' : ' Lo que pides es lo de «Qué buscas» y lo de abajo.')
        + (T.tono === 'suave' ? ' El tono, el suyo o más cálido' : ' El tono NO es el de ellos')
        + ': va como dice «El tono de este mensaje» (abajo). No copies ninguno ni sus oraciones.'
      : otraIdea || gestion
      ? '\n\nEscribe uno NUEVO para este cliente con su misma manera de escribir. Lo que pides no es lo de ellos: es lo de «Qué buscas» y lo de abajo. No copies ninguno ni sus frases largas.'
      : '\n\nEscribe uno NUEVO para este cliente con su misma manera y su misma idea; no copies ninguno ni sus frases largas.')
    // (r3: con el tono del chip, el largo va en palabras en «El tono de este mensaje».)
    + (detallado && gestion ? (T && T.tono === 'suave' ? ' En Detallado, desarrolla únicamente lo que el plan y los datos permiten explicar: el pago y la atención que puedes ofrecer. Si queda completo en menos palabras, termina ahí. No alargues justificando para qué sirve su respuesta.' : ' En Detallado, desarrolla únicamente lo que el plan y los datos permiten explicar: qué pago es y para qué sirve la respuesta solicitada. Si queda completo en menos palabras, termina ahí. No alargues con trámites, plazos o un compromiso que nadie acordó.') : detallado ? (seg ? (T ? ' Un poco más completo que un seguimiento normal (el largo, abajo).' : ` Un poco más completo que ellos: de 4 a ${7 + mas} oraciones en total, contando el saludo y la despedida.`)
      : `${T ? (T.tono === 'suave' ? ' Más completo que ellos (el largo, abajo).' : ' Más completo que un mensaje normal (el largo, abajo).') : ` Más completo que ellos: de 7 a ${9 + mas} oraciones en total, contando la entrada y la despedida (unas 110 a 130 palabras).`} Además de lo suyo, ${
        // (v481 · Con la campaña, ni el comprobante ni «si ya pagó».)
        campana481 ? 'la campaña completa, como va abajo' :
        noExigirComprobanteEnCadaVisita ? 'desarrolla el argumento y los apoyos del plan con los datos conocidos, sin añadir una verificación de pago ni otra petición' :
        // (v461: con Media y Alta no se explica por qué escribe antes de pasar.)
        !T || T.tono === 'suave' ? (PR ? 'di por qué le escribes (lo de arriba) y que, si ya pagó, puede que todavía no se refleje' : 'di por qué le escribes antes de pasar y que, si ya pagó, puede que todavía no se refleje')
        : SV ? (T.tono === 'media' ? 'dile que, en cuanto te mande su comprobante, lo revisas' : 'dile que te confirme hoy mismo cómo va su pago')
        : T.tono === 'media' ? 'dile que te diga a qué hora le encuentras y que, en cuanto te mande su comprobante, lo revisas'
        : 'dile que te confirme a qué hora le encuentras'}.`) : '')
    + (breve ? ` Más breve que ellos${T ? ' (el largo, abajo)' : `: de 3 a ${4 + mas} oraciones en total, contando el saludo, la despedida y las que van tal cual (abajo)`}. Quita las explicaciones de por qué ${PR ? 'le escribe' : 'escribe antes de pasar'}; ${[cuenta && 'la cuenta', monto && 'el monto', 'lo que pides'].filter(Boolean).join(', ').replace(/, ([^,]+)$/, ' y $1')} se quedan.` : '');
  // r2 · En el seguimiento, lo que ya le escribiste (sin comillas, para que no
  // lo copie): la revisión le tumba la frase igual a ese mensaje.
  const anterior = Array.isArray(anteriores) && anteriores.length ? String(anteriores[anteriores.length - 1]) : '';
  const anteriorSec = anterior ? `\n\n## Redacciones anteriores de este caso\nEstos textos son referencia para evitar repetir sus frases y su desarrollo. Pueden ser borradores: no supongas que fueron enviados ni que hubo respuesta. Conserva el objetivo, las cifras y las condiciones del caso actual.\n${aislarContenidoNoConfiable(anterior, 'redacción anterior de este caso')}` : '';
  const hechosSec = '\n\n## Qué puedes afirmar\nLos datos de la cuenta, el importe autorizado y las instrucciones explícitas del gestor son las fuentes de hechos. El día semanal de pago es solo un dato de calendario: no prueba un plazo para resolver, una promesa ni una fecha límite acordada. Una petición para hoy o mañana tampoco es un acuerdo del cliente. Solo puedes atribuir una conversación o compromiso cuando aparece expresamente en la nota o en el acuerdo. Explica lo que necesitas del cliente y lo que puedes revisar; no inventes procedimientos, registros pendientes de actualizar ni beneficios del pago. El cliente realiza o entrega su pago; tú puedes recibirlo y revisarlo. Si el dato es el pago requerido o sugerido, no lo conviertas en saldo total ni en liquidación de la cuenta.';
  // r4 · «Alguna cantidad» solo cuando lo que pides es lo que tenga: con la
  // oferta, el sugerido o Presión Alta, lo que pides es otra cosa (en la fase
  // real 2, d19 dio los $1,210 autorizados y cerró con «dígame si cuenta con
  // alguna cantidad», que este Formato le sugería).
  // (No se prohíbe: sus ejemplos la traen y copiar su manera no se castiga;
  // con sugerido, ejemplos-angel.mjs lo comprueba en la matriz.)
  const loQueTenga = PR ? '' : !sugerido && !c.oferta && !alta ? '; de lo que tenga, «alguna cantidad» o «algún abono» (no «cubrirlo»)' : '';

  const despUna = franja === 'manana' ? 'Que tenga un excelente día.' : `Que tenga una excelente ${franja === 'tarde' ? 'tarde' : 'noche'}.`;
  const despOtra = franja === 'manana' ? 'Que tenga un muy buen día.' : `Que tenga una muy buena ${franja === 'tarde' ? 'tarde' : 'noche'}.`;
  const system = `## Quién eres
Eres ${yo}, gestor de cobranza de Banco Azteca en Ciudad Victoria. Le escribes por WhatsApp, desde tu teléfono, ${quien}.

## Qué buscas
${busca}

## El cliente
${datos.map(x => '- ' + x).join('\n')}

${ejemplosSec}${anteriorSec}${notaSec ? '\n\n' + notaSec.trimEnd() : ''}${tonoSec}${argumentoSec}${ademasSec}${gestionSec}${hechosSec}

## Formato
${campana481 && !seg && !breve ? 'En párrafos cortos, separados por una línea en blanco: la entrada; por qué le escribes; su atraso y la campaña; por qué sale en menos y lo que gana; la activación y la oferta de pasar; y la despedida, sola al final. Sin emojis ni firma. Negritas de WhatsApp (*…*) solo en la cuenta y las cifras.' : 'Un solo párrafo (o los que usan los ejemplos), sin emojis ni firma. Negritas de WhatsApp (*…*) solo en la cuenta y el monto, como en los ejemplos.'} ${CI ? `${entradaTxt ? `Entra con la entrada de arriba${seg ? '' : ' (el saludo y tu presentación)'}` : `Entra con ${seg ? 'el saludo de la hora' : 'el saludo de la hora y tu presentación'}`} y sale con la oferta de pasar a su domicilio (arriba, tal cual) y, al final, la despedida en su propia oración y sin nada después: «${CI.despedida}»` : DV ? `${entradaTxt ? `Entra con la entrada de arriba${seg ? '' : ' (el saludo y tu presentación)'}` : `Entra con ${seg ? 'el saludo de la hora' : 'el saludo de la hora y tu presentación'}`} y sale con la despedida en su propia oración y sin nada después: «${DV}»` : `${entradaTxt ? `Entra con la entrada de arriba${seg ? '' : ' (el saludo y tu presentación)'} y sale como ellos` : `Entra y sale como ellos: ${seg ? 'el saludo de la hora al principio' : 'el saludo de la hora y tu presentación al principio'} y`}, al final, con la despedida en su propia oración y sin nada después: «${despUna}» (o «${despOtra}», o la de los ejemplos)`}. En medio no agradeces ni le deseas que esté bien, ${PR ? 'y no dices dónde andas ni por dónde vas a andar' : 'y dices zona o sector, no colonia'}. Habla como él: «revisar» (no «checar»), «dígame» (no «indíqueme»), ${CI || DV ? `«su pago» (no «el dinero», ni «trámite» ni «estado de cuenta»)${PR ? `; lo que pides es su pago completo${monto ? ', con su monto' : ''}` : ''}` : PR ? `pasar a recibir su pago (no «páseme el dinero», ni «trámite» ni «estado de cuenta»); lo que pides es su pago completo${monto ? ', con su monto' : ''}` : 'pasar a recibir su abono (no «páseme el dinero», ni «trámite» ni «estado de cuenta»)'}${loQueTenga}. Para decir que te aparece: «todavía me aparece» o «en este momento me aparece» (sin «ahorita» ni diminutivos). Responde solo con el texto del mensaje.`;

  // 6 · LA REVISIÓN (vGestor v3, forma 'angel').
  // v464 · Lo que es de forma (REPARAR_ANGEL): tras las vueltas, si solo queda
  // eso, sale el de la IA con un aviso (relajarGestorAngel). Apagado, sin marca.
  const FM = REPARAR_ANGEL ? { forma: true } : {};
  const SALUDO_RX = { manana: 'buenos\\s+d[ií]as', tarde: 'buenas\\s+tardes', noche: 'buenas\\s+noches' };
  exigir.push({ src: '\\b' + SALUDO_RX[franja] + '\\b', flags: 'i', txt: `el saludo de la hora («${Saludo}»)` });
  prohibir.push({ src: '\\b(?:' + Object.keys(SALUDO_RX).filter(k => k !== franja).map(k => SALUDO_RX[k]).join('|') + ')\\b', flags: 'i', txt: `es ${parte}: el saludo es «${Saludo}»`, enTodo: true });
  if (!seg) {
    // r2 · Sin distinguir acentos ni mayúsculas («Soy Ángel Ubaldo», «soy
    // García»), con «gestor de cobranza de / en Banco Azteca».
    const quienSoy = [...new Set([yo, yoPila].filter(Boolean))].sort((a, b) => b.length - a.length).map(nombreRxIA).join('|');
    exigir.push({ src: `(?:Soy|Le\\s+habla|Le\\s+escribe|Le\\s+saluda|Mi\\s+nombre\\s+es)\\s+(?:${quienSoy})(?![\\p{L}])[^.]{0,30}?gestor\\s+de\\s+cobranza\\s+(?:de|en)\\s+Banco\\s+Azteca`, flags: 'iu',
                  txt: `tu presentación: «Soy ${yo}, gestor de cobranza de Banco Azteca.»` });
    // (Con la coma o el punto de la oración detrás: «*$1,375*, así que…».)
    if (cuenta) exigir.push({ src: esc(cuenta) + '(?!\\d|-\\d)', flags: '', txt: `su cuenta tal cual: *${cuenta}*` });
    if (monto) exigir.push({ src: esc(monto) + '(?:\\.00)?(?!\\d|[.,]\\d)', flags: '', txt: `su monto tal cual: *${monto}*` });
    // r2 · Sin monto, sus días de atraso (la v459 los fijaba en la oración de la cuenta).
    if (dias) exigir.push({ src: `(?<!\\d)${dias}\\s+d[ií]as?(?![\\p{L}])`, flags: 'iu', txt: `sus días de atraso: ${diasTxt}` });
  }
  // r2 · La despedida, la fórmula y nada después (DESPEDIDA_ANGEL_SRC_IA): lo
  // que el modelo meta dentro o detrás ya no se salta la revisión.
  exigir.push({ src: '(?:^|[.!?…]\\s+)' + DESPEDIDA_ANGEL_SRC_IA, flags: 'iu', txt: `la despedida al final, en su propia oración y sin nada después («${DV || despUna}»)` });
  const DESPEDIDA_OTRA = { manana: 'tarde|noche', tarde: 'noche', noche: 'd[ií]a|tarde' };
  prohibir.push({ src: `Que\\s+tenga[^.!?]*\\b(?:${DESPEDIDA_OTRA[franja]})\\b`, flags: 'i', txt: `es ${parte}: la despedida de la hora`, enTodo: true });
  // Los clientes de sus ejemplos: ni sus nombres, ni sus cuentas, ni sus montos.
  const deEjemplo = sel.deEjemplo || { nombres: [], cuentas: [], montos: [] };
  const nombresEj = deEjemplo.nombres.filter(n => n && !sinAcentos(c.nombre || '').includes(sinAcentos(n)));
  if (nombresEj.length) prohibir.push({ src: '(?<![\\p{L}])(?:' + nombresEj.map(nombreRxIA).join('|') + ')(?![\\p{L}])', flags: 'iu', txt: `el nombre de un cliente de los ejemplos (${nombresEj.join(', ')}): este cliente es otro` });
  // (Solo el folio, de 7 cifras: la sucursal la comparten muchos clientes.)
  const propias = new Set([c.numCliente, cuenta].flatMap(x => String(x || '').split(/\D+/)).filter(Boolean));
  const cuentasEj = deEjemplo.cuentas.flatMap(x => String(x).split(/\D+/)).filter(x => x.length >= 7 && !propias.has(x));
  if (cuentasEj.length) prohibir.push({ src: '(?<!\\d)(?:' + [...new Set(cuentasEj)].join('|') + ')(?!\\d)', flags: '', txt: 'la cuenta de un cliente de los ejemplos: la de este cliente es otra' });
  const montosEj = deEjemplo.montos.filter(x => Number(x) > 0 && Math.round(Number(x)) !== Math.round(Number(c.monto) || 0) && Math.round(Number(x)) !== Math.round(Number(c.sugerido) || 0)
    && !(CAMP && CAMP.comparar && Math.round(Number(x)) === CAMP.comparar.cifra) && !(CAMP && (c.cifrasOferta || []).includes(String(Math.round(Number(x))))));
  if (montosEj.length) prohibir.push({ src: '\\$\\s?(?:' + montosEj.map(x => esc(Math.round(Number(x)).toLocaleString('es-MX')).replace(',', ',?')).join('|') + ')(?!\\d|[.,]\\d)', flags: '', txt: 'el monto de un cliente de los ejemplos: el de este cliente es otro' });
  // («Angel» no cuenta si el cliente se llama así: «José Ángel».)
  if (yo && !/[aá]ngel/i.test(yo) && !/\bangel\b/.test(sinAcentos(c.nombre || ''))) prohibir.push({ src: '(?<![\\p{L}])[AÁ]ngel(?![\\p{L}])', flags: 'u', txt: `«Angel»: tú eres ${yo}` });
  prohibir.push({ src: '\\bcontrola\\b', flags: 'i', txt: '«Controla»: escribes de Banco Azteca' });
  // r3 · «PAX» es su sistema (d19, d20 y d22 lo decían; d19 con «le ofreces»,
  // la orden del prompt en tú).
  prohibir.push({ src: '\\bPAX\\b|\\bofreces\\b|autorizad[oa]\\s+en\\s+el\\s+sistema', flags: 'i', txt: 'PAX es tu sistema: al cliente, lo que tengo autorizado para su cuenta, y de usted' });
  // r3 · Lo que no sale en ninguno de sus 60 y el modelo sí escribía: «checar»
  // (6 de 40), «indíqueme», «de inmediato», «trámite», «estado de la cuenta»,
  // «viable», «favor de mandarme», «páseme el dinero» (CLAUDE.md §11: «pasar a
  // recibirle su abono»).
  // r4 · El nombre dice lo que NO va y luego cómo lo dice él: en la fase real
  // 2 decía solo «eso no lo dice él: «revisar», «dígame»…» y, por un «de
  // inmediato» (d10, d14, d26), el modelo leía que «revisar» y «dígame» no
  // iban; tres vueltas y al banco. (La revisión agrega lo que casó.)
  prohibir.push({ src: '\\bchec[ao]\\w*|\\bind[ií]queme\\b|\\bde\\s+inmediato\\b|\\btr[aá]mite|\\bestado\\s+de\\s+(?:la|su)\\s+cuenta\\b|\\bviable\\b|\\bfavor\\s+de\\s+mand\\w*|\\bdinero\\b', flags: 'i',
                  txt: `palabras que él no usa («checar», «indíqueme», «de inmediato», «trámite», «estado de cuenta», «viable», «favor de mandar», «dinero»): quítalas o di «revisar», «dígame», pasar a recibir su ${PR ? 'pago' : 'abono'}`, ...FM });
  // r3 · Sin plática ni acuerdo, no se inventan (d13: «lo que platicamos», sin
  // respuesta). Si la nota dice que hablaron, sí.
  if (!acuerdoFrase && !comoPidio && !/\b(?:habl|platic|qued|acord|dij|coment|conv|pidi)/i.test(sinAcentos(String(c.nota || ''))))
    prohibir.push({ src: '\\bplatic(?:amos|ado|aron)\\b|\\bplatiqu[eé]\\b|\\bhablamos\\b|\\bquedamos\\b|\\bacordamos\\b|\\bconvinimos\\b|\\b(?:lo\\s+que|como)\\s+me\\s+(?:dijo|coment[oó])\\b', flags: 'i',
                    txt: 'no consta una conversación ni un acuerdo: no los atribuyas al cliente' });
  // Un día de pago no autoriza a inventar un plazo de solución. Los acuerdos
  // literales ya se exentan; una oferta con vigencia explícita conserva su ruta.
  if (!/\b(?:plazo|vigencia|vence|vencimiento|limite)\b|\bhasta\s+(?:el|manana|hoy)\b/.test(sinAcentos(c.oferta || ''))) {
    prohibir.push({ src: '\\b(?:plazo|fecha\\s+l[ií]mite|t[eé]rmino)\\b[^.!?\\n]{0,70}\\b(?:registrad|acreditad|acordad|autorizad|pactad)\\w*|\\b(?:tenemos|tengo)\\s+(?:un\\s+)?(?:plazo|fecha\\s+l[ií]mite)\\b|\\bd[ií]a\\b[^.!?\\n]{0,45}\\b(?:acreditad|registrad|acordad)\\w*[^.!?\\n]{0,60}\\b(?:resolver|solucionar|regularizar|liquidar)\\b', flags: 'i',
      txt: 'no hay un plazo de solución acreditado: el día de pago no es una fecha límite ni una promesa; elimina esa afirmación' });
  }
  if (!acuerdoFrase) prohibir.push({ src: '\\b(?:compromiso|promesa)\\s+(?:acordad|registrad|pactad)\\w*|\\b(?:usted\\s+)?(?:se\\s+comprometi[oó]|prometi[oó])(?![\\p{L}])', flags: 'iu',
    txt: 'no consta una promesa del cliente: no atribuyas compromisos acordados' });
  if (gestion) prohibir.push({ src: '\\bregistro\\s+por\\s+atender\\b|\\bcoordinar\\s+el\\s+registro\\b|\\bactualizar\\s+su\\s+expediente\\b|\\brevisemos\\s+este\\s+compromiso\\b|\\brealicemos\\s+(?:el\\s+pago|su\\s+pago|lo\\s+correspondiente)\\b|\\bque\\s+realicé\\s+su\\s+pago\\b|\\bme\\s+reciba\\s+su\\s+pago\\b', flags: 'iu',
    txt: 'habla del pago y de la respuesta que necesitas: el cliente realiza su pago y tú lo recibes; sin relleno de oficina ni registros por atender', ...FM });
  if (gestion && !c.oferta && !fijo && !comoPidio && (!c.solucion || c.solucion === 'auto')) prohibir.push({
    src: '\\bsaldo\\s+(?:total|completo|de\\s+(?:su|la)\\s+cuenta|del\\s+cr[eé]dito)\\b|\\bliquidar\\s+(?:su\\s+)?(?:cuenta|cr[eé]dito)\\b', flags: 'i',
    txt: 'el importe es su pago requerido o sugerido: no es el saldo total ni una liquidación autorizada' });
  // Sus 60 cierran con «Que tenga…»; ninguno con el cierre de la v424.
  prohibir.push({ src: '\\bquedo\\s+(?:al\\s+)?pendiente\\b', flags: 'i', txt: 'no se cierra con «quedo pendiente»: la despedida es «Que tenga …»', ...FM });
  // v466 · Sin dónde andas y sin el parcial (PIDE_REQUERIDO): de FONDO (no se
  // entrega marcado si hay banco: el banco ya no los trae). La zona en todo el
  // texto: lo que mira la revisión de siempre quita «trabajando por su zona»
  // (era suyo). El parcial no se prohíbe con lo autorizado del PAX (se copia)
  // ni si el gestor lo pide: su nota o el chip «Abono parcial» (parcialPedidoV466).
  if (PR) {
    prohibir.push({ src: ZONA_V466_SRC, flags: 'i', enTodo: true, txt: 'no digas dónde andas ni por dónde vas a andar (ni zona, ni sector, ni recorrido, ni que estás cerca): di por qué le escribes' });
    prohibir.push({ src: ASIGNADO_V466_SRC, flags: 'i', enTodo: true, txt: ASIGNADO_V466_TXT });
    if (!c.oferta && !parcialNota) prohibir.push({ src: PARCIAL_V466_SRC, flags: 'i', txt: `lo que pides es su pago completo${monto ? `, con su monto (*${monto}*)` : ''}, no una parte ni lo que tenga` });
  }
  // v477 · La visita, una sola vez: en la oferta (lo que va tal cual no cuenta). De forma: el código la quita.
  if (CI) prohibir.push({ src: VISITA_V477_SRC, flags: 'i', txt: `la visita va una sola vez, al final y tal cual («${CI.oferta}»): antes no le digas que pasas a su domicilio`, ...FM });
  // r3 · Si la nota dice que no quiere que pases y el lector no lo prohibió (Alta, lo autorizado o
  // «Abono parcial»), aquí: es de fondo, como el del lector. También «ir a su casa» y «visitarlo»
  // (las atrapa el lector), pero no el «pase» suelto: con Alta, «que no deje que pase más tiempo».
  if (noPasarChip)
    prohibir.push({ src: VISITA_V477_SRC + '|\\bsu\\s+casa\\b|\\bvisit\\w*', flags: 'i', txt: 'tu nota dice que no quiere que pases a su domicilio: no le ofrezcas pasar' });
  if (!monto && !sugerido && !c.oferta) prohibir.push({ src: '\\$\\s*\\d|\\bpesos\\b', flags: 'i', txt: 'este mensaje va sin cantidades' });
  if (sugerido || c.oferta) prohibir.push({ src: 'parcial|aunque\\s+no\\s+sea|lo\\s+que\\s+(tenga|pueda)|a\\s+la\\s+mano', flags: 'i', txt: sugerido ? 'que puede ser menos de lo que le pides' : 'con lo autorizado para su cuenta no se ofrece un parcial' });
  // r2 · El pago sugerido no es su atraso («*$600 de atraso*» con un atraso de $1,533).
  if (sugerido) prohibir.push({ src: esc(sugerido) + '\\*?\\s+(?:de|en)\\s+atraso|atraso\\s+(?:de|es\\s+de|por)\\s+\\*?' + esc(sugerido), flags: 'i', txt: `el pago sugerido (${sugerido}) no es su atraso` });
  // r2 · Los días de atraso: el número que es (sin monto, la v459 los fijaba);
  // sin dato, ninguno inventado («lleva 45 días de atraso»).
  const diasC = Number(c.dias) > 0 ? Math.round(Number(c.dias)) : 0;
  if (diasC) prohibir.push({ src: `(?<!\\d)(?<!\\b(?:hace|en|dentro\\s+de)\\s+)(?!${diasC}\\s)\\d{1,3}\\s+d[ií]as?(?![\\p{L}])`, flags: 'iu', txt: `sus días de atraso son ${diasC}: no escribas otro número de días` });
  else prohibir.push({ src: '(?<!\\d)\\d{1,3}\\s+d[ií]as?\\s+(?:de\\s+atraso|sin\\s+pagar|vencid)', flags: 'iu', txt: 'no tienes sus días de atraso: no los inventes' });
  prohibir.push({ src: '\\b(?:al|a\\s+su|en\\s+su)\\s+(?:trabajo|empleo|negocio|local|puesto|tienda|oficina)\\b|\\bal\\s+mercado\\b', flags: 'i', txt: 'el abono se recibe en su domicilio, no en su trabajo' });
  // v481 · Con la campaña, sin comprobante ni «quizá ya pagó» (de forma: el arreglo quita la oración).
  if (campana481) {
    prohibir.push({ src: COMPROBANTE_V481_SRC, flags: 'i', txt: 'con la campaña no le pides comprobante ni le dices que a lo mejor ya pagó: si ya pagó por su cuenta, la campaña ya no se le aplica', ...FM });
    exigir.push({ src: 'campa[ñn]a', flags: 'i', txt: 'la campaña de regularización autorizada para su cuenta', ...FM });
  }
  // v481 · Sin «cómo está» (de forma: el arreglo quita la pregunta o la oración).
  if (SIN_COMO_ESTA_V481) prohibir.push({ src: COMO_ESTA_V481_SRC, flags: 'i', txt: 'no le preguntes cómo está ni cómo le ha ido, ni le digas que quieres saber de él: después de la entrada, lo tuyo', ...FM });
  // v478 · Con la campaña, las cifras una junto a otra: sin calcular cuánto se ahorra (de fondo).
  if (CAMP) prohibir.push({ src: AHORRO_V478_SRC, flags: 'i', txt: 'no calcules ni digas cuánto se ahorra (ni porcentajes, ni «la mitad», ni la diferencia): pon las cifras una junto a otra, tal cual' });
  if (!alt && !c.oferta) prohibir.push({ src: fijo && fijo.id === 'liquidar' ? '\\bplan\\s+de\\s+pagos?\\b|\\bdescuento|\\breestructur' : '\\bplan\\s+de\\s+pagos?\\b|\\bdescuento|\\bliquidar\\s+(su|la|el)\\b|\\bliquidaci[oó]n|\\breestructur', flags: 'i', txt: 'sin oferta autorizada ni alternativa elegida no se ofrecen planes ni descuentos' });
  // r2 · Presión Alta: ni la pregunta de sus ejemplos ni la salida.
  if (alta) prohibir.push({ src: '\\bqu[eé]\\s+posibilidad\\b|\\btambi[eé]n\\s+est[aá]\\s+bien\\b|\\bno\\s+hay\\s+(?:ning[uú]n\\s+)?problema\\b|\\bcualquiera\\s+de\\s+esas\\b|(?<![\\p{L}])quiz[aá]s?(?![\\p{L}])', flags: 'iu', txt: 'Presión alta: no le preguntas qué posibilidad tiene, no dudas de su atraso y no le dejas salida', ...FM });
  // v461 · La revisión mide el tono del chip (TONO_POR_PRESION): con Media y
  // Alta, fuera lo que explica por qué escribe antes de pasar (EXPLICA_TONO_SRC).
  const EXPLICA_SRC = EXPLICA_TONO_SRC;
  // («No necesito que me dé una respuesta», de s22, no es urgencia ni firmeza.)
  const NO_NEG = '(?<!\\bno\\s)';
  if (T && T.tono === 'suave') prohibir.push({ src: '\\bes\\s+importante\\s+que\\b|' + NO_NEG + '\\bnecesito\\s+que\\b|' + NO_NEG + '\\ble\\s+pido\\s+que\\b|\\bsin\\s+falta\\b|\\bhoy\\s+mismo\\s+(?:quede|deje|d[eé]|haga|pague|realice|cubra)\\b', flags: 'i',
                                                txt: 'Presión suave: sin prisa («es importante que», «necesito que», «le pido que» y «sin falta» no van); pídelo sin urgencia', ...FM });
  if (T && T.tono === 'suave') prohibir.push(
    { src: '\\bhoy\\b[^.!?\\n]*\\bhoy\\b', flags: 'i', estiloSuave: true,
      txt: 'Presión suave: menciona hoy una sola vez en la misma oración; conserva el día de pago sin repetirlo como presión', ...FM },
    { src: '\\b(?:registrar|actualizar|coordinar)\\b[^.!?\\n]{0,35}\\b(?:estatus|expediente|avance)\\b|\\bseguimiento\\s+adecuado\\b', flags: 'i', estiloSuave: true,
      txt: 'Presión suave: pide con naturalidad el pago o la respuesta del plan, sin explicaciones de estatus o seguimiento adecuado', ...FM },
    { src: '\\binvit(?:ar(?:le|la|lo|les|los|las)?|o|amos)\\b', flags: 'i', estiloSuave: true,
      txt: 'Presión suave: pide con naturalidad el pago, sin fórmulas de invitación comercial; mantén una pregunta cordial o un pedido amable', ...FM },
  );
  // El dato del sugerido y la oferta domiciliaria no sustituyen la acción de pago.
  if (T && T.tono === 'suave' && Number(c.sugerido) > 0 && gestion && ['respuesta','resolver','pendiente','dia','facilitar'].includes(gestion.id) && !fijo && !comoPidio && !c.oferta && (!c.solucion || c.solucion === 'auto'))
    exigir.push({ src: '\\b(?:realizar(?:lo)?|realizando(?:lo)?|realice(?:n)?|cubrir(?:lo)?|cubriendo(?:lo)?|cubra(?:n)?|efectuar(?:lo)?|efectuando(?:lo)?|efect[uú]e(?:n)?|pagar(?:lo)?|pagando(?:lo)?|pague(?:n)?)\\b|\\b(?:hacer|haga|atender|atienda|dar|d[ée])\\s+(?:(?:su|el|este|ese)\\s+)?pago\\b|\\bdejar\\s+cubierto\\s+(?:su|el)\\s+pago\\b|\\bpago\\s+que\\s+(?:le\\s+)?(?:solicito|pido)\\b|\\bapoy(?:ar(?:me)?|e(?:me)?)\\s+con\\s+(?:su|el)\\s+pago\\b', flags: 'i',
      txt: 'Presión suave: la petición de realizar su pago, además de informar el importe o de ofrecer una visita' });
  if (T && T.tono === 'suave' && Number(c.sugerido) > 0 && !c.oferta && (!c.solucion || c.solucion === 'auto'))
    prohibir.push({ src: '\\bpara\\s+(?:dejar(?:l[oa])?|poner(?:l[oa])?|mantener(?:l[oa])?)\\b[^.!?\\n]{0,45}\\bal\\s+corriente\\b', flags: 'i',
      txt: 'El sugerido no garantiza dejar la cuenta al corriente; pide ese importe sin prometer regularización ni un resultado de pago no autorizado' });
  if (T && T.tono === 'suave' && gestion && ['respuesta','resolver','pendiente','dia'].includes(gestion.id) && !fijo && !comoPidio && !c.oferta && (!c.solucion || c.solucion === 'auto'))
    prohibir.push({ src: '\\b(?:si|que)\\s+(?:ya\\s+)?(?:pudo|puede|podr[ií]a)\\s+revisar\\s+(?:lo\\s+de\\s+)?(?:su|la)\\s+cuenta\\b', flags: 'i',
      txt: 'Presión suave: la petición es realizar su pago, no que revise su cuenta; conserva esa acción con cortesía' });
  if (T && T.tono === 'media') prohibir.push({ src: (noSabe ? '' : '(?<![\\p{L}])quiz[aá]s?(?![\\p{L}])|\\bpuede\\s+(?:ser\\s+)?que\\s+ya\\b|\\ba\\s+lo\\s+mejor\\s+ya\\b|') + EXPLICA_SRC, flags: 'iu',
                                                txt: `Presión media: al grano, sin explicarle por qué le escribes antes de pasar${noSabe ? '' : ' ni decirle que a lo mejor ya pagó'}`, ...FM });
  // v461 r3 · El largo (Extensión): fuera del rango, la corrección lo dice.
  // (La de arriba es una búsqueda que no consume: no cita el mensaje entero.)
  if (largo) {
    const [lmin, lmax] = holguraDelLargo(largo);
    prohibir.push({ src: `^(?=\\s*(?:\\S+\\s+){${lmax}}\\S)`, flags: '', enTodo: true, txt: `Largo: pasa de ${lmax} palabras; este mensaje va de ${largo[0]} a ${largo[1]} (quita lo que se repite o explica de más)`, ...FM });
    exigir.push({ src: `^\\s*(?:\\S+\\s+){${lmin - 1}}\\S`, flags: '', txt: `el largo: de ${largo[0]} a ${largo[1]} palabras (quedó más corto)`, ...FM });
  }
  if (T && T.tono === 'alta') {
    prohibir.push({ src: EXPLICA_SRC, flags: 'i', txt: 'Presión alta: sin rodeos ni explicarle por qué le escribes antes de pasar', ...FM });
    if (c.tipo !== 'molesto' && c.tipo !== 'noPuede') exigir.push({ src: '\\bes\\s+importante\\b|' + NO_NEG + '\\bnecesito\\s+que\\b|' + NO_NEG + '\\ble\\s+pido\\s+que\\b|\\bsin\\s+falta\\b|\\bhoy\\s+mismo\\b|\\bel\\s+d[ií]a\\s+de\\s+hoy\\b', flags: 'i',
                                            txt: `Presión alta: que se note que tiene que quedar («${T.firme}»)`, ...FM });
  }
  if (diaNota) {
    const vocal = { a: '[aá]', e: '[eé]', i: '[ií]', o: '[oó]', u: '[uú]' };
    const diaRx = diaNota === 'mañana' ? '\\bma[ñn]ana\\b' : diaNota === 'pasado mañana' ? '\\bpasado\\s+ma[ñn]ana\\b'
      : '\\b' + sinAcentos(diaNota.replace(/^el\s+/, '')).replace(/[aeiou]/g, v => vocal[v]).replace(/\s+/g, '\\s+') + '\\b';
    exigir.push({ src: diaRx, flags: 'i', txt: `el día de tu nota (${diaNota})` });
    if (!c.oferta) prohibir.push({ src: '\\bhoy\\b', flags: 'i', txt: niegaHoy ? 'tu nota dice que hoy no pasas: no le digas «hoy»' : `tu nota dice que pasas ${diaNota}: no le digas «hoy»` });
  }
  // r2 · De noche (sin día ni hora de la nota), tu paso es mañana: ni «hoy» ni
  // «al rato» (CLAUDE.md §11, 8:00–21:00). Si algo de lo tuyo dice «hoy» (tu
  // intento, «le escribí hoy en la mañana»; lo que te comentó, «que hoy
  // deposita»), «hoy» solo cuenta junto a tu paso.
  if (nocheSinNota && !c.oferta) {
    const hoyEnLoTuyo = /\bhoy\b/i.test([lect && lect.sit, lect && lect.trato, lect && lect.tono, acuerdoFrase, intento].filter(Boolean).join(' '));
    prohibir.push({ src: (hoyEnLoTuyo ? '\\b(?:paso|pasar[eé]?|voy|ir[eé]|recibo|recibir|acerc\\w*|visit\\w*)\\b[^.]{0,25}\\bhoy\\b|\\bhoy\\b[^.]{0,15}\\b(?:paso|pasar[eé]?|voy|ir[eé]|me\\s+acerco)\\b|' : '\\bhoy\\b|')
                    + '\\bal\\s+rato\\b|\\ben\\s+un\\s+rato\\b|\\besta\\s+noche\\b|\\bm[aá]s\\s+tarde\\b', flags: 'i',
                    txt: 'ya es de noche: tu paso y su abono son mañana, no «hoy» ni «al rato»' });
  }
  if (franjaNota) {
    // r2 · Con su preposición: la despedida («una excelente tarde») ya no la cumple.
    const franjaRx = franjaNota === 'temprano' ? '\\btemprano\\b' : franjaNota === 'al mediodía' ? '\\bmedio\\s?d[ií]a\\b'
      : cuando.hora ? '\\ba\\s+las?\\s+' + franjaNota.replace(/^(?:como\s+)?a las? /, '').replace(':', '[:.]') + '\\b'
      : /^en la /.test(franjaNota) ? '\\b(?:en|por)\\s+la\\s+' + franjaNota.replace(/^en la /, '').replace('mañana', 'ma[ñn]ana') + '\\b'
      : '\\b' + franjaNota.replace('mañana', 'ma[ñn]ana') + '\\b';
    exigir.push({ src: franjaRx, flags: 'i', txt: `la hora de tu nota (${franjaNota})` });
  }
  // Le escribes al cliente del saludo (como promptChat), sin «atenderlo /
  // atenderla»: en sus mensajes es el pago o la cuenta («si todavía no ha
  // podido atenderlo»), no la persona. (r2: tampoco «la tengo / lo veo»: la
  // cuenta, el pago.)
  if (NOTA_MANDA && sel.trato) {
    prohibir.push(la
      ? { src: '\\b(?:saludarlo|encontrarlo|buscarlo|escucharlo|verlo|localizarlo|contactarlo|se[ñn]or)\\b|\\blo\\s+(?:encuentro|busco|puedo\\s+buscar)\\b', flags: 'i', txt: `le escribes a la ${sel.trato} del saludo, no a otra persona` }
      : { src: '\\b(?:saludarla|encontrarla|buscarla|escucharla|verla|localizarla|contactarla|se[ñn]ora|se[ñn]orita)\\b|\\bla\\s+(?:encuentro|busco|puedo\\s+buscar)\\b', flags: 'i', txt: `le escribes al ${sel.trato} del saludo, no a otra persona` });
  }
  if (lect) for (const p of lect.prohibir) prohibir.push(p);
  // Solo se exentan los fragmentos que ESTE caso obliga a conservar. No se
  // borra una cláusula completa por empezar con «si ya» o «si no».
  const anterioresLibres = anteriores.map(t => {
    let libre = String(t).replace(/\*/g, '');
    for (const literal of literales) {
      const fijo = String(literal).replace(/\*/g, '').trim();
      if (fijo) libre = libre.replace(new RegExp(esc(fijo), 'gi'), ' qqfijo ');
    }
    return libre;
  });
  // Otra versión es una petición explícita de variedad. Estas reglas viajan
  // como restricciones de fondo, de modo que la revisión relajada tampoco
  // apruebe las secuencias repetidas que detectó en la evaluación real.
  if (gestion) prohibir.push(...reglasRepeticionGestion(anterioresLibres));
  return {
    angel: true, system, user: (diaNota || sinHoyNota || nocheSinNota ? 'Escribe el mensaje para este cliente.' : 'Escribe el mensaje de hoy para este cliente.')
      + (gestion ? '\nPara esta versión: '+gestion.orden+' Respeta las condiciones explícitas del caso. Detallado no necesita relleno.' : ''),
    fijas: [], angulo: 'angel', argumento: argumentoIA ? argumentoIA.id : '', gestion: gestion ? gestion.id : '', clave: null, claveTxt: '', cierre: '', cierreId: '', noDecir: null, cuando,
    // (v477 r2 · Con el largo en palabras —el tono, v461—, sin el conteo de
    // oraciones: contaba la entrada y la oferta, y en Corto avisaba siempre.)
    revision: { forma: 'angel', preguntas: true, lista: 'angel', exigir, prohibir, literales, libres: CIERRE_V477 && T ? null : libres, anteriores: anterioresLibres,
                nombresCliente: [c.nombre, tn, sel.nombre].filter(Boolean), textosEjemplo: sel.textos.slice(),
                ...(T ? { tonoAngel: T.tono, ordenAngel: T.orden ? T.orden.id : '', largoAngel: largo, literalFlexible: true } : {}),
                // v464 · La hora del saludo y la despedida, para repararTextoAngel; y
                // lo que va tal cual también tras «que» (literalPresenteIA).
                ...(REPARAR_ANGEL ? { franjaAngel: franja, literalTrasQue: true } : {}),
                // v466 · Las correcciones que mandaban a la zona o al parcial (CAMBIOS_V466).
                ...(PR ? { cambiosNoDecir: CAMBIOS_V466 } : {}),
                // v477 · La oferta y la despedida, para repararTextoAngel.
                ...(DV ? { cierreAngel: { oferta: CI ? CI.oferta : '', despedida: DV } } : {}),
                // v478 · La campaña: la activación tal cual (repararTextoAngel), la cifra que
                // se pone junto a lo autorizado (vCifras) y la palanca.
                ...(CAMP ? { campanaAngel: { activa: CAMP.activa.t, cifras: CAMP.comparar ? [String(CAMP.comparar.cifra)] : [], palanca: CAMP.palanca,
                                             forma: CAMP.forma ? CAMP.forma.id : '', detallado: CAMP.detallado,
                                             ...(CAMP.v481 ? { v481: true, porque: CAMP.porque ? CAMP.porque.t : '' } : {}) } } : {}),
                // v481 · Las oraciones que el arreglo quita si no llevan nada que tenga que salir.
                ...(campana481 || SIN_COMO_ESTA_V481 ? { quitarAngel: [
                  ...(campana481 ? [{ src: COMPROBANTE_V481_SRC, flags: 'i', que: 'el comprobante (con la campaña)' }] : []),
                  ...(SIN_COMO_ESTA_V481 ? [{ src: COMO_ESTA_V481_SRC, flags: 'i', que: '«cómo está»', pregunta: true }] : []),
                ] } : {}) },
  };
}

// ── v481 · LO QUE NO SE ENSEÑA DE SUS EJEMPLOS ────────────────────────
// Con la campaña, sus oraciones del comprobante (las traen sus 60: si ya pagó
// por su cuenta, la campaña ya no se le aplica); sin «cómo está», su «¿Cómo
// está?» (p11, s03). Lo demás de su voz, tal cual.
const COMPROBANTE_EJ_V481_RX = /\bcomprobante\b|\bya\s+(?:lo\s+)?(?:pag[oó]|realiz[oó]|hizo)\b|\bya\s+(?:tuvo\s+oportunidad\s+de|pudo)\s+(?:pagar|realizar|hacer)|\bse\s+refle(?:je|ja)\b|\bya\s+(?:lo\s+)?(?:haya|hubiera)\s+(?:pagado|realizado|hecho)\b|\bya\s+est[aá]\s+hecho\b|\bcualquiera\s+de\s+esas\b/i;
export function ejemploSinV481(texto, { campana = false } = {}) {
  let t = String(texto || '');
  if (SIN_COMO_ESTA_V481) t = t.replace(/(Hola,)\s*¿\s*c[oó]mo\s+est[aá]\?\s*B/gu, '$1 b').replace(/\s*¿\s*C[oó]mo\s+est[aá]\?/giu, '');
  if (campana) t = t.split(/(?<=[.!?…])\s+/).filter(o => !COMPROBANTE_EJ_V481_RX.test(o)).join(' ');
  return t;
}

// ── v481 · LA ORACIÓN QUE NO VA, FUERA (g.quitarAngel) ────────────────
// La pregunta (con `pregunta`: solo el «¿…?» que casa, dentro de su oración) y
// la oración entera que casa, si no lleva nada que tenga que salir: una cifra,
// la cuenta, las negritas, lo que va tal cual, la oferta, el saludo, la
// presentación ni la despedida. Lo que queda protegido lo marca la revisión.
export function quitarOracionesV481(texto, q, g = {}) {
  let t = String(texto || '');
  if (!q || !q.src) return t;
  let rx;
  try { rx = new RegExp(q.src, String(q.flags || '').replace(/g/g, '')); } catch { return t; }
  if (q.pregunta) {
    t = t.replace(/(,\s*|\s*)(¿[^¿?]*\?)/g, (m, pre, pq) => (rx.test(pq) ? (pre.includes(',') ? '.' : /\n/.test(pre) ? pre : '') : m));
  }
  const fijas = [...(Array.isArray(g.literales) ? g.literales : []), g.cierreAngel && g.cierreAngel.oferta].filter(Boolean).map(x => normCierreV477(x));
  const protegida = o => /[$#*\d]/.test(o) || /\bbuen[oa]s?\s+(?:d[ií]as|tardes|noches)\b|\bgestor\s+de\s+cobranza\b|\bque\s+tenga\b|\bcampa[ñn]a\b/i.test(o)
    || fijas.some(f => f && (normCierreV477(o).includes(f) || f.includes(normCierreV477(o))));
  const partes = t.split(/((?<=[.!?…])\s+)/);
  const fuera = partes.map((o, i) => (i % 2 === 0 && o.trim() && rx.test(o) && !protegida(o) ? '' : o));
  t = fuera.join('').replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]{2,}/g, ' ').trim();
  return t;
}

// ── v464 · LO QUE EL CÓDIGO ARREGLA (REPARAR_ANGEL) ──────────────────
// Tras las vueltas, antes del banco (armar-prompt.mjs, revisarComoElTelefono).
// Solo cambios que no mueven el sentido: la misma palabra en la forma que él
// usa, lo que sobra fuera, la puntuación y la fórmula del saludo y la
// despedida de la hora. Una regla cuya palabra sale en lo que va tal cual
// (g.literales: la promesa de la nota puede traer «ahorita») o en el nombre
// del cliente no se aplica. Cada cambio queda en el diagnóstico (CLAUDE.md §8).
// `palabra`: lo que se busca, sin acentos, en lo que no se toca.
const comoEl = (orig, nuevo) => (orig && orig[0] !== orig[0].toLowerCase() ? mayus(nuevo) : nuevo);
// Inicio de oración: el principio, tras «.», «!», «?», «…» o un signo de apertura.
const INI_ORACION = '(^|[.!?…]\\s+|[¿¡])';
export const ARREGLOS_ANGEL = [
  // En una petición, «que realicé su pago» lleva subjuntivo. No toca «el pago
  // que realicé» ni relata un pago nuevo: solo corrige el acento de esa frase.
  { id: 'que realicé su pago', palabra: /\bque realice su pago\b/, rx: /\b((?:pido|pedirle|necesito|solicito)\s+que\s+)realicé(?=\s+su\s+pago\b)/giu, a: (m, pre) => pre + 'realice' },
  // «checar», «checando», «checarlo» → «revisar», «revisando», «revisarlo».
  { id: 'checar', palabra: /\bchec[ao]/, rx: /\b([Cc])hec([ao][a-záéíóúñ]*)/g, a: (m, c, resto) => (c === 'C' ? 'R' : 'r') + 'evis' + resto },
  { id: 'indíqueme', palabra: /\bindiqueme\b/, rx: /\b([Ii])nd[ií]queme\b/g, a: (m, i) => (i === 'I' ? 'Dígame' : 'dígame') },
  // Lo que sobra, fuera; al empezar la oración, la que sigue con mayúscula.
  { id: 'de inmediato', fuera: true, palabra: /\bde inmediato\b/, rx: new RegExp(INI_ORACION + 'De\\s+inmediato,?\\s+([a-záéíóúñ])', 'gu'), a: (m, pre, l) => pre + l.toUpperCase() },
  { id: 'de inmediato', fuera: true, palabra: /\bde inmediato\b/, rx: /\s+de\s+inmediato\b/gi, a: '' },
  { id: 'ahorita', palabra: /\bahorita\b/, rx: /\b(por|desde)\s+ahorita\b/gi, a: (m, p) => p + ' ahora' },
  { id: 'ahorita', fuera: true, palabra: /\bahorita\b/, rx: new RegExp(INI_ORACION + 'Ahorita,?\\s+([a-záéíóúñ])', 'gu'), a: (m, pre, l) => pre + l.toUpperCase() },
  { id: 'ahorita', fuera: true, palabra: /\bahorita\b/, rx: /\s+ahorita\b/gi, a: '' },
  { id: 'mire', fuera: true, palabra: /\bmire\b/, rx: new RegExp(INI_ORACION + 'Mire,\\s+([a-záéíóúñ])', 'gu'), a: (m, pre, l) => pre + l.toUpperCase() },
  { id: 'diminutivo', palabra: /\b(?:abonito|poquito|partecita|ratito)\b/, rx: /\b(?:abonito|poquito|partecita|ratito)\b/gi,
    a: m => comoEl(m, { abonito: 'abono', poquito: 'poco', partecita: 'parte', ratito: 'rato' }[m.toLowerCase()]) },
  { id: 'andoy', palabra: /\bandoy\b/, rx: /\b([Aa])ndoy\b/g, a: (m, a) => a + 'ndo' },
  { id: 'andando', palabra: /\bandando\b/, rx: /(^|[.!,]\s+)Andando\b/g, a: (m, pre) => pre + 'Ando' },
  { id: 'por su rumbo', palabra: /\bpor su rumbo\b/, rx: /\bpor\s+su\s+rumbo\b/gi, a: 'por su zona' },
  { id: 'andaré', palabra: /\bandare\b/, rx: /\b(hoy)\s+andar[eé](?![\p{L}\p{N}])/giu, a: (m, h) => h + ' ando' },
  { id: 'andaré', palabra: /\bandare\b/, rx: /\bandar[eé](?![\p{L}\p{N}])(?=[^.!?]*\bhoy\b)/giu, a: m => comoEl(m, 'ando') },
  { id: 'por lo que', palabra: /por lo que/, rx: /,\s*por\s+lo\s+que\b/gi, a: ', así que' },
  { id: 'me platica', palabra: /\bme platica\b/, rx: /\bme\s+plática\b/gi, a: m => comoEl(m, 'me platica') },
  { id: 'abono parcial', palabra: /\babono parcial\b/, rx: /\babono\s+parcial\b/gi, a: m => comoEl(m, 'parcial') },
  { id: 'hrs', palabra: /\bhrs?\b/, rx: /\b(\d+)\s*hrs?\b/g, a: (m, n) => n + (n === '1' ? ' hora' : ' horas') },
];
const SALUDO_DE_LA_HORA = { manana: 'buenos días', tarde: 'buenas tardes', noche: 'buenas noches' };
const DESPEDIDA_OTRA_HORA = { manana: 'tarde|noche', tarde: 'noche', noche: 'd[ií]a|tarde' };
// La fórmula de la despedida (DESPEDIDA_ANGEL_SRC_IA sin el «fin del texto»).
const FORMULA_DESPEDIDA = '¡?Que\\s+tenga\\s+(?:(?:un|una)\\s+)?(?:excelente|muy\\s+buen[oa]?|buen[oa]?|bonit[oa]|lind[oa])\\s+(?:d[ií]a|tarde|noche)';
export const despedidaDeLaHora = franja => (franja === 'manana' ? 'Que tenga un excelente día.' : `Que tenga una excelente ${franja === 'tarde' ? 'tarde' : 'noche'}.`);

/**
 * v477 · `texto` con la oferta de pasar (tal cual) antes de la despedida del
 * final, o al final si no hay despedida; sin cambio si ya la trae.
 */
export function ponerOfertaV477(texto, oferta) {
  const t = String(texto || '');
  if (!oferta || t.replace(/\*/g, '').includes(oferta)) return t;
  const conPunto = x => (/[.!?…]$/.test(x) ? x : x + '.');
  const fin = new RegExp('(^|[.!?…]\\s+)(' + FORMULA_DESPEDIDA + '\\s*[.!]?\\s*)$', 'iu').exec(t);
  if (!fin) return conPunto(t.trim()) + ' ' + oferta;
  const i = fin.index + fin[1].length;
  return conPunto(t.slice(0, i).trim()) + ' ' + oferta + ' ' + t.slice(i).trim();
}
/**
 * v477 · Un mensaje escrito como en la v467 («…su pago de *$1,250* y paso a su
 * domicilio a recibirlo. Que tenga…»), como lo escribiría el modelo con la
 * v477: sin la visita en lo que pide y con la oferta de `cierre` antes de la
 * despedida. Sin cierre (o con el interruptor apagado), tal cual. Para las
 * pruebas que arman un mensaje «obediente».
 */
export function conCierreV477(texto, cierre) {
  if (!CIERRE_V477 || !cierre || !cierre.oferta) return String(texto || '');
  return ponerOfertaV477(sinVisitaModeloV477(texto, cierre.oferta), cierre.oferta);
}

/**
 * v464 · El texto con lo cosmético arreglado: { texto, cambios } (cambios: lo
 * que se cambió, «de → a», para el diagnóstico; vacío si quedó igual).
 *   g  la revisión de la forma 'angel' (literales, nombresCliente, franjaAngel)
 */
export function repararTextoAngel(texto, g = {}) {
  const antes = String(texto || '');
  let t = antes;
  const cambios = [];
  const intocables = [
    ...(Array.isArray(g.literales) ? g.literales : []).map(x => String(x || '').replace(/\*/g, '')).filter(Boolean).flatMap(l => [l, literalEnMinusculaIA(l)]),
    ...(Array.isArray(g.nombresCliente) ? g.nombresCliente : []).map(x => String(x || '')).filter(Boolean),
  ].map(x => sinAcentos(x));
  const aplicar = (rx, a, que) => {
    let primero = null;
    const nuevo = t.replace(rx, (...xs) => {
      const s = typeof a === 'function' ? a(...xs) : a;
      if (primero == null && s !== xs[0]) primero = [String(xs[0]), String(s)].map(x => x.replace(/^[\s.!?,]+/, ''));
      return s;
    });
    if (nuevo !== t) { cambios.push(que || `«${String(primero[0]).trim()}» → ${String(primero[1]).trim() ? `«${String(primero[1]).trim()}»` : 'fuera'}`); t = nuevo; }
  };
  for (const r of ARREGLOS_ANGEL) {
    if (intocables.some(x => r.palabra.test(x))) continue;
    // v466 · Ya no se cambia «por su rumbo» por «por su zona» ni «abono parcial» por «parcial».
    if (PIDE_REQUERIDO && (r.id === 'por su rumbo' || r.id === 'abono parcial')) continue;
    aplicar(r.rx, r.a, r.fuera ? `«${r.id}» fuera` : '');
  }
  const franja = g.franjaAngel;
  // v477 · La oferta de pasar y la despedida que escogió JS (o nada: la v467).
  // (r2: la despedida también sin oferta.)
  const CA = CIERRE_V477 && g.cierreAngel ? g.cierreAngel : null;
  const CI = CA && CA.oferta ? CA : null;
  const despedidaDe = fr => (CA && CA.despedida ? CA.despedida : despedidaDeLaHora(fr));
  if (SALUDO_DE_LA_HORA[franja]) {
    // El saludo de otra hora, en todo el texto (como la revisión) → el de la hora.
    const bien = SALUDO_DE_LA_HORA[franja];
    aplicar(/\bbuen[oa]s\s+(?:d[ií]as|tardes|noches)\b/gi, m => (sinAcentos(m).replace(/\s+/g, ' ') === sinAcentos(bien) ? m : comoEl(m, bien)));
    // La despedida de otra hora → la de la hora.
    aplicar(new RegExp('¡?Que\\s+tenga[^.!?]*?\\b(?:' + DESPEDIDA_OTRA_HORA[franja] + ')\\b[^.!?]*[.!]?', 'giu'), despedidaDe(franja));
  }
  // v477 · La visita fuera de lo que pide (la oferta, tal cual, no se toca).
  if (CI) {
    const sin = sinVisitaModeloV477(t, CI.oferta, { parrafos: CAMPANA_V481 && !!(g.campanaAngel && g.campanaAngel.v481) });
    if (sin !== t) { t = sin; cambios.push('la visita fuera de lo que pide (va en la oferta)'); }
  }
  // v481 · El comprobante con la campaña y el «cómo está»: la oración, fuera.
  for (const q of (Array.isArray(g.quitarAngel) ? g.quitarAngel : [])) {
    const sin = quitarOracionesV481(t, q, g);
    if (sin !== t) { t = sin; cambios.push(`${q.que || 'una oración'} fuera`); }
  }
  // La despedida pegada a la oración de antes («…su abono Que tenga…», «…, que tenga…»).
  aplicar(new RegExp('([a-záéíóúñü0-9)*])\\s+(' + FORMULA_DESPEDIDA + ')', 'gu'), (m, a, d) => `${a}. ${d}`, 'la despedida en su propia oración');
  aplicar(new RegExp(',\\s*(' + FORMULA_DESPEDIDA.replace('¡?Que', 'que') + ')', 'giu'), (m, d) => '. ' + mayus(d), 'la despedida en su propia oración');
  // La despedida que no está al final (se mueve) o que falta (la de la hora).
  const alFinal = new RegExp('(?:^|[.!?…]\\s+)' + DESPEDIDA_ANGEL_SRC_IA, 'iu');
  if (!alFinal.test(t.replace(/\*/g, ''))) {
    // (Solo la oración completa de la despedida, con su punto: la que sigue
    // con más palabras —«…excelente tarde y buen provecho»— no se mueve.)
    const m = new RegExp('(^|[.!?…]\\s+)(' + FORMULA_DESPEDIDA + '\\s*[.!])(?=\\s)', 'iu').exec(t);
    const conPunto = x => (/[.!?…]$/.test(x) ? x : x + '.');
    if (m) {
      const i = m.index + m[1].length;
      t = conPunto((t.slice(0, i) + t.slice(i + m[2].length)).trim()) + ' ' + m[2].trim();
      cambios.push('la despedida al final');
    } else if (!new RegExp(FORMULA_DESPEDIDA, 'iu').test(t) && SALUDO_DE_LA_HORA[franja]) {
      t = conPunto(t.trim()) + ' ' + despedidaDe(franja);
      cambios.push(`la despedida («${despedidaDe(franja)}»)`);
    }
  }
  // v481 · Lo que va tal cual de la campaña (el porqué, la activación) con una
  // cola pegada («…por el atraso, logrando que su cuenta quede al corriente.»):
  // la cola fuera, si no trae cifras ni negritas.
  if (CAMPANA_V481 && g.campanaAngel && g.campanaAngel.v481) {
    for (const L of [g.campanaAngel.porque, g.campanaAngel.activa].map(x => String(x || '')).filter(x => /\.$/.test(x))) {
      const base = L.slice(0, -1);
      const i = t.indexOf(base);
      if (i < 0 || t.slice(i, i + L.length) === L) continue;
      const m = /^([,;:]\s*[^.!?…\n]*?)([.!?…])/.exec(t.slice(i + base.length));
      if (m && !/[*$\d]/.test(m[1])) { t = t.slice(0, i) + L + t.slice(i + base.length + m[0].length); cambios.push(`lo que se pegó a «${L}» fuera`); }
    }
  }
  // v481 · Por qué sale en menos, si no salió: antes de la activación (o de la
  // oferta de pasar, o de la despedida del final).
  const PQ = CAMPANA_V481 && g.campanaAngel && g.campanaAngel.porque ? String(g.campanaAngel.porque) : '';
  if (PQ && !normCierreV477(t).includes(normCierreV477(PQ))) {
    const ACt = g.campanaAngel.activa ? String(g.campanaAngel.activa) : '';
    const i = ACt && normCierreV477(t).includes(normCierreV477(ACt)) ? t.indexOf(ACt) : CI ? t.indexOf(CI.oferta) : -1;
    const con = i > 0 ? (t.slice(0, i).trimEnd().replace(/([^.!?…\s])$/, '$1.') + ' ' + PQ + ' ' + t.slice(i).trimStart()) : ponerOfertaV477(t, PQ);
    if (con !== t) { t = con; cambios.push(`por qué sale en menos («${PQ}»)`); }
  }
  // v478 · La activación de la campaña, si no salió: antes de la oferta de
  // pasar (o de la despedida del final).
  const AC = CAMPANA_V478 && g.campanaAngel && g.campanaAngel.activa ? String(g.campanaAngel.activa) : '';
  if (AC && !normCierreV477(t).includes(normCierreV477(AC))) {
    const i = CI ? t.indexOf(CI.oferta) : -1;
    const con = i > 0 ? (t.slice(0, i).trim().replace(/([^.!?…])$/, '$1.') + ' ' + AC + ' ' + t.slice(i).trim()) : ponerOfertaV477(t, AC);
    if (con !== t) { t = con; cambios.push(`la activación de la campaña («${AC}»)`); }
  }
  // v477 · La oferta, si no salió: antes de la despedida del final (o al final).
  if (CI) {
    const con = ponerOfertaV477(t, CI.oferta);
    if (con !== t) { t = con; cambios.push(`la oferta de pasar («${CI.oferta}»)`); }
  }
  // La puntuación: «., » y «, ,», la coma antes del punto, el punto doble y los espacios.
  aplicar(/([.!])\s*,\s*([a-záéíóúñ]?)/g, (m, p, l) => p + ' ' + l.toUpperCase(), 'la puntuación');
  aplicar(/,\s*,/g, ',', 'la puntuación');
  aplicar(/,\s*([.!?])/g, (m, p) => p, 'la puntuación');
  aplicar(/(?<!\.)\.\.(?!\.)/g, '.', 'la puntuación');
  aplicar(/[ \t]+([,.;:!?])/g, (m, p) => p, 'los espacios');
  aplicar(/[ \t]{2,}/g, ' ', 'los espacios');
  t = t.trim();
  return { texto: t, cambios: t === antes ? [] : [...new Set(cambios)] };
}

/** v464 · La revisión relajada: sin las reglas de forma (`forma: true`) y con `relajado` (vGestorAngel). */
export function relajarGestorAngel(g) {
  return { ...g, exigir: (Array.isArray(g.exigir) ? g.exigir : []).filter(x => !(x && x.forma)),
           prohibir: (Array.isArray(g.prohibir) ? g.prohibir : []).filter(x => !(x && x.forma)), relajado: true };
}

/**
 * v464 · Tras las vueltas, el texto de la forma 'angel' que no pasó la
 * revisión (gr): lo arregla (repararTextoAngel) y lo revisa otra vez; si solo
 * queda lo de forma, lo entrega con un aviso que dice qué quedó. Mira todas
 * las vueltas (`intentos` de revisarYCorregirIA), la que escogió primero y
 * luego de la última a la primera: en la prueba real, P12 solo fallaba el
 * largo en la 1ª y la 3ª dejó la consecuencia a media oración. Devuelve
 * { texto, gr, reparo } o null (no aplica o no cambió nada). Con lo de fondo,
 * el arreglado (si dejó menos fallos) y gr sin pasar: armar-prompt.mjs da el
 * banco, o lo entrega marcado si no hay.
 *   reparo  { cambios, relajado (lo de forma que quedó, o ''), fondo, vuelta
 *             (la que se entrega, de 1 a 3), de (cuántas hubo) }
 */
export function repararAngelIA(texto, opciones, gr, intentos = null) {
  const g = opciones && opciones.gestor;
  if (!REPARAR_ANGEL || !g || Number(g.v) < 3 || g.forma !== 'angel' || !gr || gr.ok) return null;
  const todos = Array.isArray(intentos) && intentos.length ? intentos : [{ texto, gr }];
  const num = c => { const i = todos.findIndex(x => x.texto === c.texto); return i >= 0 ? i + 1 : todos.length; };
  const cands = [{ texto, gr }, ...todos.slice().reverse()].filter((c, i, a) => c && c.texto && a.findIndex(d => d.texto === c.texto) === i);
  const probados = cands.map(c => {
    const rep = repararTextoAngel(c.texto, g);
    return { c, rep, grE: rep.cambios.length ? validarSalidaIA(rep.texto, opciones) : c.gr };
  });
  const de = { vuelta: 0, de: todos.length };
  const limpio = probados.find(p => p.grE.ok);
  if (limpio) return { texto: limpio.rep.texto, gr: limpio.grE, reparo: { cambios: limpio.rep.cambios, relajado: '', fondo: false, ...de, vuelta: num(limpio.c) } };
  const gRel = relajarGestorAngel(g);
  for (const p of probados) {
    const grR = validarSalidaIA(p.rep.texto, { ...opciones, gestor: gRel });
    if (!grR.ok) continue;
    const quedo = p.grE.criticos.map(r => String(r.detalle || '').replace(/[.\s]+$/, '')).join(' | ');
    const aviso = { id: 'gestor_forma', nivel: 'aviso', pasa: false, detalle: `Se entrega el de la IA con esto de forma: ${quedo}.` };
    const avisos = [...grR.avisos, aviso];
    return { texto: p.rep.texto, gr: { ...grR, avisos, resultados: [...grR.resultados, aviso], resumen: '⚠️ ' + avisos.map(r => r.detalle).join(' | ') },
             reparo: { cambios: p.rep.cambios, relajado: quedo, fondo: false, ...de, vuelta: num(p.c) } };
  }
  const p0 = probados[0];
  if (p0.rep.cambios.length && p0.grE.criticos.length <= gr.criticos.length) return { texto: p0.rep.texto, gr: p0.grE, reparo: { cambios: p0.rep.cambios, relajado: '', fondo: true, ...de, vuelta: num(p0.c) } };
  return null;
}

/**
 * v464 · Antes de pedirle al modelo la 2ª vuelta: si el arreglo del código deja
 * limpio el primer texto, ese, sin gastar la vuelta (armar-prompt.mjs). En la
 * prueba real, 7 de los 8 primeros que se corrigieron fallaban solo por «, por
 * lo que» o «Andando», y la vuelta a veces lo dejaba peor («…, encontrando su
 * cuenta»). Solo si pasa limpio: lo de forma que no se arregla sigue yendo a
 * la vuelta. Devuelve { texto, gr, reparo } o null.
 */
export function arregloPrimeroAngel(textoCrudo, opciones) {
  const g = opciones && opciones.gestor;
  if (!REPARAR_ANGEL || !g || Number(g.v) < 3 || g.forma !== 'angel') return null;
  const t0 = limpiarFirmaChatIA(textoCrudo, (opciones && opciones.contexto) || 'mensajes');
  const rep = repararTextoAngel(t0, g);
  if (!rep.cambios.length) return null;
  const gr = validarSalidaIA(rep.texto, opciones);
  return gr.ok ? { texto: rep.texto, gr, reparo: { cambios: rep.cambios, relajado: '', fondo: false, primera: true, vuelta: 1, de: 1 } } : null;
}

// ── LA NOTIFICACIÓN FORMAL ───────────────────────────────────────────
function promptDocumento(c, { yo, angulo, giro, ej, argumento }) {
  const num = String(c.numCliente || '').trim();
  const monto = Number(c.monto) > 0 ? dinero(c.monto) : '';
  const dias = Number(c.dias) > 0 ? Math.round(Number(c.dias)) : 0;
  const nombre = String(c.nombreCompleto || c.nombre || '').trim();
  const titulo = TITULOS_DOC[giro(4) % TITULOS_DOC.length];
  const cta = `su crédito con Banco Azteca${num ? ` (${num})` : ''}`;
  const conDias = dias ? `, con ${dias} ${dias === 1 ? 'día' : 'días'} de atraso` : '';
  // v461 r3 · Con el tono del chip, cada presión su documento: el árbitro
  // encajaba Suave a Media y Media y Alta solo diferían en la consecuencia.
  //   suave  cordial: «presenta un atraso», sin consecuencias, se pone a sus
//          órdenes (la vigencia de la oferta, si la hay, sí va: es verdad)
  //   media  el de siempre: «vencido y exigible», su respuesta hoy
  //   alta   «vencido y exigible», «es indispensable su respuesta hoy» y la
  //          consecuencia real
  const chipDoc = TONO_POR_PRESION ? (c.presionChip || c.presion) : '';
  // (Suave: «presenta un atraso de 45 días, por $1,460.», sin «atraso» dos veces.)
  const atrasoS = [dias ? `${dias} ${dias === 1 ? 'día' : 'días'}` : '', monto ? (dias ? `por ${monto}` : monto) : ''].filter(Boolean).join(', ');
  const primeras = chipDoc === 'suave'
    ? [`Le informo que ${cta} presenta un atraso${atrasoS ? ' de ' + atrasoS : ''}.`, `Por este medio le informo que ${cta} registra un atraso${atrasoS ? ' de ' + atrasoS : ''}.`]
    : monto
    ? [`Le informo que ${cta} registra un saldo vencido y exigible de ${monto}${conDias}.`,
       `Por este medio le informo que ${cta} presenta un adeudo vencido y exigible de ${monto}${conDias}.`,
       `Le comunico que ${cta} se encuentra vencido y exigible por ${monto}${conDias}.`]
    : [`Le informo que ${cta} se encuentra vencido y exigible${conDias}.`,
       `Por este medio le informo que ${cta} presenta un adeudo vencido y exigible${conDias}.`];
  const primera = primeras[giro(6) % primeras.length];
  const acFecha = String((c.acuerdo && c.acuerdo.fechaTxt) || '').trim();
  const acMonto = String((c.acuerdo && c.acuerdo.montoTxt) || '').trim();
  const acuerdo = acFecha ? `El ${acFecha} se acordó un abono${acMonto ? ` de ${acMonto}` : ''}, que a la fecha no aparece registrado.` : '';
  // Presión Alta: la consecuencia real que toca por días (ia-nucleo.js,
  // obtenerConsecuenciasIA, el pool de 'ultima'), como frase fija.
  const CONSEC_DOC = {
    moratorios: 'Mientras el adeudo permanezca vencido, continúan generándose intereses moratorios conforme a su contrato.',
    buro: 'El atraso de su cuenta se refleja en su historial ante las Sociedades de Información Crediticia (buró de crédito).',
    vencimiento: 'De continuar el atraso, el Banco puede declarar el vencimiento anticipado del crédito y exigir el saldo total, conforme a su contrato.',
  };
  const consec = c.presion === 'alta' && c.consecuencia ? CONSEC_DOC[c.consecuencia] || '' : '';
  // El plazo de la oferta: el que traiga la nota del PAX; si no trae, 24 horas
  // (lo que dura la autorización, según Angel: SITUACIONES_V2, la notificación).
  const plazo = (String(c.oferta || '').match(/(\d+)\s*(?:h|hrs?|horas?)\b/i) || [])[1] || '24';
  const vigencia = !c.oferta ? '' : `La cantidad autorizada puede cubrirse dentro de las próximas ${plazo} horas; concluido ese término, la autorización se pierde y tendría que solicitarse de nuevo, sin garantía de los mismos términos.`;
  // v466 · Lo que pide es su pago (PIDE_REQUERIDO): ya no «la cantidad con la que regularizará».
  const suPagoDoc = monto ? `su pago de ${monto}` : 'el pago de su saldo vencido';
  const peticiones = PIDE_REQUERIDO && !c.oferta
    ? (chipDoc === 'suave' ? [`Quedo a sus órdenes para recibir ${suPagoDoc} y regularizar su cuenta; le agradeceré su respuesta.`,
                              `Le agradeceré comunicarse conmigo para confirmar ${suPagoDoc}.`]
      : chipDoc === 'alta' ? [`Es indispensable que el día de hoy cubra ${suPagoDoc} para regularizar su cuenta.`,
                              `Requiero el día de hoy, sin falta, ${suPagoDoc} para regularizar su adeudo.`]
      : [`Le solicito su respuesta el día de hoy para confirmar ${suPagoDoc}.`,
         `Solicito que el día de hoy me confirme ${suPagoDoc} para regularizar su cuenta.`,
         `Le solicito comunicarse conmigo el día de hoy para confirmar ${suPagoDoc}.`])
    : chipDoc === 'suave'
    ? (c.oferta ? ['Quedo a sus órdenes para confirmar si acepta la oferta autorizada; le agradeceré su respuesta.', 'Le agradeceré su respuesta para confirmar si acepta la oferta autorizada.']
                : ['Quedo a sus órdenes para acordar con usted la forma de regularizar su cuenta; le agradeceré su respuesta.',
                   'Le agradeceré comunicarse conmigo para acordar la forma de regularizar su cuenta.'])
    : chipDoc === 'alta'
    ? (c.oferta ? ['Es indispensable su respuesta el día de hoy para confirmar si acepta la oferta autorizada.', 'Requiero su respuesta el día de hoy, sin falta, para confirmar la oferta autorizada.']
                : ['Es indispensable su respuesta el día de hoy, indicando la cantidad con la que regularizará su cuenta.',
                   'Requiero su respuesta el día de hoy, sin falta, con el importe con el que regularizará su adeudo.'])
    : c.oferta
    ? ['Le solicito su respuesta el día de hoy para confirmar si acepta la oferta autorizada.', 'Solicito su respuesta el día de hoy para confirmar la oferta autorizada.']
    : ['Le solicito su respuesta el día de hoy, indicando la cantidad con la que regularizará su cuenta.',
       'Solicito su respuesta el día de hoy con el importe con el que regularizará su adeudo.',
       'Le solicito comunicarse conmigo el día de hoy para indicarme la cantidad con la que regularizará su cuenta.'];
  const peticion = peticiones[giro(8) % peticiones.length];
  const tel = String(c.firmaTel || '').trim();
  const firma = ['Atentamente,', yo || 'Su gestor de cobranza', 'Gestor de cobranza de Banco Azteca', ...(tel ? [`Tel. ${tel}`] : [])];

  const alt = !c.oferta ? ALTERNATIVAS[c.solucion] : null;
  // Renglones libres del cuerpo, por extensión (o por «Líneas exactas»).
  const fijosCuerpo = 1 + (acuerdo ? 1 : 0) + (consec ? 1 : 0) + (vigencia ? 1 : 0) + 1;
  const libres = c.frases > 0 ? Math.max(0, c.frases - fijosCuerpo)
    : c.extension === 'corto' ? 0 : c.extension === 'detallado' ? 4 : 2;
  const conOferta = c.oferta ? 1 : 0;
  const nAng = Math.max(0, libres - conOferta - (alt ? 1 : 0));
  const piezas = [];
  if (conOferta) piezas.push('UN renglón con lo autorizado en el PAX, con sus cifras tal cual');
  if (alt && libres > conOferta) piezas.push('UN renglón con la alternativa');
  // Un ángulo DISTINTO por renglón: con uno solo, los dos renglones decían lo
  // mismo con otras palabras (prueba real de la v424).
  const angs = [];
  // (r3: con el tono del chip, de la lista de su presión, la misma que escogió el ángulo.)
  const listaDoc = (chipDoc && ANGULOS_DOC_POR_PRESION[chipDoc]) || ANGULOS_DOC;
  const i0 = Math.max(0, listaDoc.indexOf(angulo));
  for (let i = 0; i < nAng; i++) angs.push(listaDoc[(i0 + i * paso(giro(20), listaDoc.length)) % listaDoc.length]);
  const angsUnicos = [...new Set(angs)];
  if (nAng) piezas.push(nAng === 1 ? 'UN renglón desde el ángulo de abajo' : `${nAng} renglones, cada uno desde uno de los ángulos de abajo, en ese orden`);
  const cuerpo = [`«${primera}»`, ...(acuerdo ? [`«${acuerdo}»`] : []), ...(consec ? [`«${consec}»`] : []),
                  ...(piezas.length ? [mayus(piezas.join(', luego ')) + ' (tuyo, en registro formal).'] : []),
                  ...(vigencia ? [`«${vigencia}»`] : []), `«${peticion}»`];
  const orden = [`«${titulo}»`, `«C. ${nombre}»`, '«Presente.»', '(un renglón en blanco)', ...cuerpo, '(un renglón en blanco)', ...firma.map(f => `«${f}»`)]
    .map((x, k) => `${k + 1}. ${x}`).join('\n');

  const system = `## Quién eres
Eres ${yo || 'el gestor'}, gestor de cobranza de Banco Azteca en Ciudad Victoria. Le mandas por WhatsApp una NOTIFICACIÓN ESCRITA: se lee como documento, no como chat.

## Qué buscas
${chipDoc === 'suave' ? `Que el cliente se comunique contigo para regularizar su cuenta${c.oferta ? ' (o que tome lo autorizado en el PAX)' : ''}. Informas su situación con cortesía y sin consecuencias.`
  : `${PIDE_REQUERIDO && !c.oferta ? `Que el cliente cubra hoy ${suPagoDoc} y te lo confirme` : `Que el cliente responda hoy con la cantidad con la que va a regularizar su cuenta${c.oferta ? ' (o que tome lo autorizado en el PAX)' : ''}`}. Informas su situación; no amenazas.${chipDoc === 'alta' ? ' Firme: su respuesta es hoy.' : ''}`}

## El documento, en este orden (un renglón por línea)
${orden}
Lo que va entre comillas se copia tal cual, letra por letra. Lo demás lo escribes tú.

## Ángulo de los renglones tuyos: ${angulo.nombre}
${argumento && libres > 0 ? 'Variedad de los renglones libres: ' + argumento.instrucciones + '\n' : ''}${angsUnicos.length > 1 ? angsUnicos.map((a, i) => `Renglón ${i + 1}, ${a.nombre}: ${a.claveTxt}. Por ejemplo: «${rotar(a.ej, ej, 1)[0]}»`).join('\n') + '\nEscríbelos como los ejemplos; uno no repite lo del otro.' : `Lo que no puede faltar: ${angulo.claveTxt}.\nAsí lo escribe un gestor de aquí. Escríbelo como el ejemplo:\n- ${rotar(angulo.ej, ej, 1)[0]}`}
${alt ? `\n## La alternativa: ${alt.nombre}\n${alt.idea}\nPor ejemplo: «${alt.ejDoc}»\n` : ''}${c.oferta ? `\n## Lo autorizado en el PAX\nLo copió el gestor tal como lo leyó: de ahí salen las cifras, la redacción es tuya. Las cifras se copian tal cual: no las sumes, no las restes, no calcules descuentos ni porcentajes y no agregues condiciones ni plazos. No pegues la nota.\n${aislarContenidoNoConfiable(c.oferta, 'lo autorizado en el PAX')}\n` : ''}
## No escribas
- Lenguaje de autoridad o de juicio: «apercibimiento», «se le requiere», «término improrrogable», «se procederá», artículos, códigos, juzgados, despachos, demanda, embargo, abogados.
- Fecha ni ciudad (no se te dieron), cifras con letra, semanas ni parcialidades, ni cómo se compone el adeudo.
- Ninguna consecuencia ni plazo que no esté arriba entre comillas.
- Preguntas, emojis ni nada de chat. Tampoco «Por medio del presente».

## Formato
Un renglón por línea, como arriba. Responde solo con el documento.`;

  const exigir = [];
  if (alt && libres > conOferta) exigir.push({ src: alt.clave.source, flags: alt.clave.flags, txt: alt.claveTxt });
  if (c.oferta && c.cifrasOferta && c.cifrasOferta.length) exigir.push({ alguno: c.cifrasOferta, txt: 'las cifras de lo autorizado en el PAX' });
  const prohibir = (!alt && !c.oferta) ? [{ src: '\\bdescuento|\\bplan\\s+de\\s+pagos?\\b|\\breestructur', flags: 'i', txt: 'sin oferta del PAX ni alternativa elegida no se ofrecen planes ni descuentos' }] : [];
  const fijas = [titulo, `C. ${nombre}`, 'Presente.', primera, ...(acuerdo ? [acuerdo] : []), ...(consec ? [consec] : []), ...(vigencia ? [vigencia] : []), peticion, ...firma];
  return {
    system, user: 'Escribe la notificación para este cliente.', fijas, angulo: angulo.id, argumento: argumento && libres > 0 ? argumento.id : '',
    // Sin clave de ángulo: en registro formal el modelo siempre lo parafrasea
    // («no se refleja ningún abono»), y la prueba real marcaba documentos buenos.
    // Lo que no puede decir lo revisa NO_DECIR_DOC_IA.
    clave: null, claveTxt: angulo.claveTxt, cierre: '', cierreId: '', noDecir: NO_DECIR_DOC_IA,
    firma: firma.join('\n'),
    revision: { forma: 'documento', preguntas: false, lista: 'doc', exigir, prohibir, renglones: [libres, libres + 1] },
  };
}

// ── EL RECADO A UNA REFERENCIA ───────────────────────────────────────
function promptRecado(c, { yo, saludo, angulo, cierre, giro, ej }) {
  const nombreRef = String(c.nombreRef || '').trim();
  const ellaNoContesto = (c.recadoSenales || []).includes('ella-no-contesto');
  const entrada = ellaNoContesto
    ? `Hola, ${saludo}${nombreRef ? `, ${nombreRef}` : ''}, le escribo otra vez.`
    : `Hola, ${saludo}${nombreRef ? `, ${nombreRef}` : ''}.`;
  const presentaciones = yo ? [`Mi nombre es ${yo}, le escribo de Banco Azteca.`, `Mi nombre es ${yo} y le escribo de Banco Azteca.`] : ['Le escribo de Banco Azteca.'];
  const presentacion = presentaciones[giro(6) % presentaciones.length];
  const a = c.aQuien || 'la persona que busco';
  const pron = /^la señor/.test(a) ? 'ella' : /^el señor|^al señor/.test(a) ? 'él' : 'esa persona';
  const conA = t => t.replace(/\{a\}/g, a).replace(/\{pron\}/g, pron).replace(/\ba el\b/g, 'al').replace(/\bde el\b/g, 'del');
  const n = c.frases > 0 ? Math.max(1, c.frases - 2) : c.extension === 'corto' ? 1 : c.extension === 'detallado' ? 3 : 2;
  const cierreTxt = cierre.texto;
  const modo = c.recadoModo || 'favor';
  const system = `## Quién eres
Eres ${yo || 'el gestor'}, de Banco Azteca, en Ciudad Victoria. Le escribes por WhatsApp a una persona que NO es el cliente: su número aparece como referencia de ${a}.

## Qué buscas
${modo === 'cierre' ? 'Solo agradecerle que te avisó que no tiene trato con esa persona, disculparte una vez y cerrar. No le pides nada.' : `Que, si tiene manera, le pase a ${a} el recado de que se comunique contigo. Nada más.`}

## Lo que esta persona NO puede saber
Que hay un crédito, un pago, un atraso, una cuenta o una cobranza: no lo digas, no lo insinúes y no lo dejes deducir. Ni cifras ni números de cuenta. No le pidas dinero, ni que presione a nadie, ni dónde vive o trabaja ${a}, ni otro dato.

## El mensaje, en este orden
1. «${entrada}»
2. «${presentacion}»
3. ${n === 1 ? 'UNA oración tuya' : `${n} oraciones tuyas`} desde el ángulo de abajo${modo === 'favor' ? ', y que se note que si no tiene manera no pasa nada' : ''}.
4. La última oración termina con: «, ${cierreTxt}»
Lo que va entre comillas se copia tal cual, letra por letra.

## Ángulo de este mensaje: ${angulo.nombre}
Lo que no puede faltar: ${conA(angulo.claveTxt)}.
Así lo escribe un gestor de aquí (sin el cierre). Escríbela como uno de los ejemplos; cambia solo lo que haga falta:
${rotar(angulo.ej, ej, 2).map(e => '- ' + conA(e)).join('\n')}
${c.notaRecado ? `\n## Lo que ya pasó con este recado\nLo apuntó el gestor: no lo copies; cambia cómo escribes éste.\n${aislarContenidoNoConfiable(c.notaRecado, 'la nota del recado')}\n` : ''}
## No digas
- Crédito, cuenta, pago, abono, atraso, saldo, deuda, cobranza, cobro ni nada que lo insinúe.
- ${noDigas(NO_DECIR_GESTOR_IA.filter(f => !/gracias/.test(f.nombre)))}.

## Formato
Un solo párrafo, sin emojis ni firma. Responde solo con el texto del mensaje.`.replace(/\ba el\b/g, 'al').replace(/\bde el\b/g, 'del');
  const fijas = [entrada, presentacion];
  return {
    system, user: 'Escribe el recado.', fijas, angulo: angulo.id, clave: angulo.clave, claveTxt: conA(angulo.claveTxt),
    cierre: cierreTxt, cierreId: cierre.id, noDecir: NO_DECIR_GESTOR_IA,
    revision: { forma: 'recado', preguntas: true, lista: 'recado',
      exigir: [], prohibir: [{ src: 'd[oó]nde\\s+(vive|trabaja|est[aá])|direcci[oó]n|domicilio|trabajo', flags: 'i', txt: 'al recado no se le piden datos del cliente' },
        { src: '\\bpendiente|\\basunto\\b|\\burgente\\b|\\ba\\s+la\\s+brevedad\\b|\\bacord(?:ado|amos)\\b|\\btransmit\\w*', flags: 'i', txt: 'al recado no se le insinúa que hay un asunto ni se le apura' }],
      libres: [n, n + 1] },
  };
}

// ── v460 · EL RECADO CON LOS EJEMPLOS DE ANGEL ───────────────────────
// «Si, hazlo y los recados también» (Angel, 7-oct): el modelo escribe el
// recado viendo 3 o 4 de los 31 del banco de recados del MISMO modo, armados
// con nombres de ejemplo (planDelRecado en recados-banco.mjs, que va antes:
// los frenos, la limpieza de los nombres, el modo y la guía; aquí no se
// importa: sería un ciclo). Todo sale del plan: los nombres limpios (la
// referencia con trato y pila o sin nombre; el cliente con
// clienteAnteTercero, no aQuien), el modo (modoDelRecado, no c.recadoModo) y
// la franja. Lo que se quita de promptRecado (sigue vivo debajo para el
// interruptor apagado): la entrada y la presentación fijas, el «le escribo
// otra vez», «esa persona», los ÁNGULOS_RECADO de Claude con su «y si no, no
// se preocupe», el cierre con «!», «se copia tal cual», la nota (el modo ya
// la leyó; su texto nunca entra) y las oraciones contadas. Las reglas de
// Angel van DESPUÉS de los ejemplos, posicionales (CLAUDE.md §11). r2: la
// marca de su modo dicha tal cual (el freno la reconoce), el teléfono muerto
// en una viñeta, la petición única sin «después va la despedida», la
// despedida concreta y «a el» → «al» con límites Unicode (con \b de ASCII,
// «me haría el favor» del ejemplo q03 salía «me haríal favor»).
//   plan  el de planDelRecado: { modo, largo, d: { franja, tnRef, cli, yo,
//         yoPila }, ejemplos: [{ id, texto }], revision }
function promptRecadoAngel(c, { plan }) {
  const d = plan.d;
  const franja = d.franja;
  const Saludo = franja === 'manana' ? 'Buenos días' : franja === 'tarde' ? 'Buenas tardes' : 'Buenas noches';
  const parte = franja === 'manana' ? 'la mañana' : franja === 'tarde' ? 'la tarde' : 'la noche';
  const modo = plan.modo;
  const breve = plan.largo === 'corto';
  const yo = d.yo, yoPila = d.yoPila || d.yo;
  const cli = d.cli;
  const aEsta = !d.tnRef ? 'a una persona' : /^señor\s/.test(d.tnRef) ? 'al ' + d.tnRef : /^señorita\s/.test(d.tnRef) ? 'a la ' + d.tnRef : 'a ' + d.tnRef;
  // r3 · Lo que va tal cual lo escoge JS (planDelRecado): la entrada, el verbo
  // de la petición (el de la guía), la frase del «quedó de avisarle» y la del
  // cierre, entre las formas de Angel.
  const verbo = plan.verbo || 'busque';
  const pide = `que te ${verbo} por este mismo número`;
  const sinTrato = !/^(?:el|la)\s+se[ñn]or/i.test(String(cli || ''));
  const QUE = {
    'favor': `Que le avise a ${cli} ${pide}. Nada más.`,
    'telefono-muerto': `El número que tienes de ${cli} ya no entra. Que le avise ${pide}. Nada más.`,
    'quedo-de-avisarle': `Esta persona te dijo que le avisaría a ${cli}. Le agradeces y le recuerdas, una sola vez, que le avise ${pide}. Nada más.`,
    'cierre': 'Esta persona te contestó que no tiene trato con quien buscas o que no sabe quién es. Solo le agradeces que te contestó, te disculpas una vez y le dices que ya no le vas a escribir por esto. No le pides nada.',
  };
  const n = plan.ejemplos.length;
  const cuantos = n === 4 ? 'cuatro' : n === 3 ? 'tres' : n === 2 ? 'dos' : 'un';
  // r2 · Las marcas de cada modo, dichas tal cual (el freno reconoce el recado
  // por ellas: QUEDO_TEXTO_RX y CIERRE_TEXTO_RX en recados-banco.mjs); teléfono
  // muerto en una sola viñeta; la petición sin «después va la despedida» (sus
  // recados a veces explican después de pedir: eso no es una salida).
  const ademas = [];
  if (modo === 'favor') ademas.push(`Dile que su número te aparece como referencia de ${cli}.`);
  if (modo === 'telefono-muerto') ademas.push(`Dile que su número te aparece como referencia de ${cli} y que el número que tienes ya no entra; nombra a quien buscas una sola vez y después usa «le».`);
  // r3 · Para decir que no has podido hablarle, lo concreto: en la fase real
  // 1, seis de doce favores y teléfonos muertos decían «con ella», «de ella» o
  // «con él» en la primera vuelta. Sin trato no se sabe si es él o ella.
  if (modo === 'favor' || modo === 'telefono-muerto') ademas.push(`Para decir que no has podido hablarle: «no he podido comunicarme» o «no he logrado hablarle»${sinTrato ? ' (no escribas «con él», «con ella» ni «de ella»: no sabes si es hombre o mujer)' : ''}.`);
  if (modo === 'quedo-de-avisarle') ademas.push(`Agradécele que se ofreció a avisarle a ${cli}; dilo así: «${plan.fraseQuedo || 'Le agradezco que se haya ofrecido a avisarle a ' + cli}».`);
  if (modo === 'cierre') ademas.push(`No le pides nada y no nombras a quien buscas: le agradeces, recoges en media oración lo que te contestó sin decir más de lo que sabes («Por lo que me comenta, entiendo que por este número no voy a encontrar a quien busco»), te disculpas una vez y le dices, así: «${plan.fraseCierre || 'Ya no le escribiré por este motivo'}».`);
  else ademas.push(`Pides una sola cosa: que le avise ${pide}. No le pidas otro dato (otro número, a qué hora, dónde) ni agregues que si no puede está bien ni nada sobre si te responde.`);
  const despUna = franja === 'manana' ? 'Que tenga un excelente día.' : `Que tenga una excelente ${franja === 'tarde' ? 'tarde' : 'noche'}.`;
  const despOtra = franja === 'manana' ? 'Que tenga un muy buen día.' : `Que tenga una muy buena ${franja === 'tarde' ? 'tarde' : 'noche'}.`;
  ademas.push(`La despedida va al final, en su propia oración y con punto: «${despUna}» (o «${despOtra}»).`);
  // r3 · El gracias por adelantado antes de la despedida no es suyo (r02, r08,
  // r10: «se lo agradecería. Que tenga…»).
  const pidesYTeDespides = modo === 'favor' || modo === 'telefono-muerto' ? ' Pides y te despides, como en los ejemplos: sin «le agradecería» ni «gracias» antes de la despedida.' : '';
  const entradaTxt = plan.entrada ? `Empieza así, tal cual (es ${parte}): «${plan.entrada}»` : `Saludo: «${Saludo}» (es ${parte}).`;
  const system = `## Quién eres
Eres ${yo}, de Banco Azteca, en Ciudad Victoria. Le escribes por WhatsApp ${aEsta}${d.tnRef ? ',' : ''} que NO es el cliente: su número te aparece como referencia de ${cli}.

## Qué buscas
${QUE[modo] || QUE.favor}

## Lo que esta persona NO puede saber
Que hay un crédito, un pago, un atraso, una cuenta o una cobranza: no lo digas, no lo insinúes y no lo dejes deducir. Ni cifras ni números de cuenta. No le pidas dinero, ni que presione a nadie, ni dónde vive o trabaja quien buscas, ni otro dato.

## El recado
- ${entradaTxt}
- ${d.tnRef ? `A esta persona la saludas «${d.tnRef}», con su trato y sin apellidos.` : 'No tienes su nombre seguro: la saludas sin nombre ni trato.'}
- ${modo === 'cierre' ? 'A quien buscas no lo nombras.' : `A quien buscas lo nombras así, tal cual: «${cli}». Después, para no repetir su nombre, usa «le» (avisarle, verle, hablarle).`}
- Tú: ${yo}, de Banco Azteca${yoPila !== yo ? ` (de pila, ${yoPila})` : ''}.${modo === 'cierre' ? '' : ' Te presentas con tu nombre y Banco Azteca, sin decir a qué te dedicas.'}

## Así se les escribe a otras referencias
Son ${cuantos} recados, con tu nombre, a OTRAS personas, con los nombres de ellas y de quien se buscaba, no los de este:

${plan.ejemplos.map((e, i) => `Ejemplo ${i + 1}:\n${e.texto}`).join('\n\n')}

Escribe uno NUEVO para esta persona con su misma manera y su misma idea; no copies ninguno ni sus frases largas.${breve ? ' Breve: de 3 a 5 oraciones en total, con el saludo y la despedida.' : ''}

## Además, en este recado
${ademas.map(x => '- ' + x).join('\n')}

## No digas
- Crédito, cuenta, pago, abono, atraso, saldo, deuda, cobranza, cobro, tarjeta, compra, dinero ni nada que lo insinúe; tampoco que eres gestor.

## Formato
Un solo párrafo, sin emojis, sin signos de admiración y sin firma.${pidesYTeDespides} Responde solo con el texto del recado.`;
  return {
    recadoAngel: true, system: contraerIA(system), user: 'Escribe el recado.', fijas: [], angulo: 'ejemplos', clave: null, claveTxt: '', cierre: '', cierreId: '', noDecir: null,
    revision: { forma: 'recado', preguntas: true, lista: 'recado', ...plan.revision, textosEjemplo: plan.ejemplos.map(e => e.texto) },
  };
}

// ═════════════════════════════════════════════════════════════════
// CUÁNDO SE USA Y CON QUÉ DATOS
// ═════════════════════════════════════════════════════════════════
// v424: todos los chips de «Este cliente → Cobrar» y de «Un número libre →
// Cobrar». Fuera: otros tipos (negociación, legal, la tanda) y el panel v2,
// que ya nadie manda. Con AMPLIADO en false, el alcance de la v423.

// Compuestos que se dicen juntos (ronda 7: «señor Francisco», no «Francisco
// Javier»; pero «José Luis» o «María Guadalupe» sí van juntos).
const COMPUESTOS = new Set(['jose', 'juan', 'maria', 'ana']);
export function nombreParaSaludarIA(pila) {
  const t = String(pila || '').trim().split(/\s+/).filter(Boolean);
  if (!t.length) return '';
  if (t.length > 1 && COMPUESTOS.has(sinAcentos(t[0]))) {
    // «María de Lourdes»: la partícula no corta el nombre.
    return (t.length > 2 && /^(de|del)$/i.test(t[1])) ? t.slice(0, 3).join(' ') : t.slice(0, 2).join(' ');
  }
  return t[0];
}

// Lo que el gestor anotó en «detalles» y dice que le molesta que le escriban.
const MOLESTO_RX = /molest|enoj|grosero|de malas|no (le gusta|quiere) que le (escrib|mand|habl|busqu)/i;
// …o que dice que ya pagó (sin acentos: la nota viene como se escribe de pie).
// v429 (con NOTA_MANDA): «(pago|abono) (el|hoy)» sin acento fuera: «queda de
// dar abono el sabado», «abono el lunes sin falta» o «pago hoy en la tarde» son
// promesas, y al cliente se le pedía el comprobante de un pago que no ha
// hecho. Lo pasado lo marca «ya», «dice que», «ayer», «antier», el
// comprobante o el ACENTO, que se lee antes de quitarlo: «pagó el sábado»,
// «depositó el viernes», «transfirió», «ya liquidó», «hizo su pago».
// (v431, revisión 3: con la cifra en medio, «abono de 300» también es el
// sustantivo: «quedó de dar abono de 300 ayer y no dio», «no pudo dar el abono
// de 500 ayer», «iba a hacer un depósito de 500 ayer» no pagaron. Con cifra
// solo cuenta el verbo: sin artículo ni infinitivo delante. Sin cifra, como la v429.)
const YA_PAGO_RX = /\bya (le )?(pago|abono|deposito|transfirio)\b|\bdice que (ya )?(pago|abono|deposito)\b|(?<!\b(?:no|nunca|tampoco|ni|jamas)\s+(?:(?:me|le|nos|les|lo|la|se)\s+){0,2})\b(pago|abono|deposito) (ayer|antier)\b|(?<!\b(?:no|nunca|tampoco|ni|jamas)\s+(?:(?:me|le|nos|les|lo|la|se)\s+){0,2})(?<!\b(?:el|un|una|su|sus|del|al|algun|este|ese|en|dar|hacer|daba|hacia|traer|traia|mandar|dejar|tener|tenia)\s)\b(pago|abono|deposito) (?:de )?\$? ?\d[\d,.]* (?:pesos )?(ayer|antier)\b|\bmando (el |su )?(comprobante|ticket|recibo)\b/;
// v431: «y no pagó», «no me pagó», «nunca pagó», «todavía no abonó» no son
// pago: es la promesa incumplida (se le pedía el comprobante de un pago que no hizo).
const YA_PAGO_ACENTO_RX = /(?<!\b(?:no|nunca|tampoco|ni|jam[aá]s)\s+(?:(?:me|le|nos|les|lo|la|se)\s+){0,2})\b(?:pag|abon|deposit)ó(?![\p{L}\p{N}])|(?<!\b(?:no|nunca|tampoco|ni|jam[aá]s)\s+(?:(?:me|le|nos|les|lo|la|se)\s+){0,2})\btransfiri[oó](?![\p{L}\p{N}])|\bya\s+liquid[oó](?![\p{L}\p{N}])|\bya\s+qued[oó]\s+(?:su|el)\s+(?:pago|abono|dep[oó]sito)\b|\bhizo\s+(?:su|el)\s+(?:pago|abono|dep[oó]sito)\b/iu;
// El de la v428 (con NOTA_MANDA en false).
const YA_PAGO_RX_V428 = /\bya (le )?(pago|abono|deposito|transfirio)\b|\bdice que (ya )?(pago|abono|deposito)\b|\b(pago|abono|deposito) (el|ayer|antier|hoy)\b|\bmando (el |su )?(comprobante|ticket|recibo)\b/;
export function notaDiceYaPago(nota) {
  const n = String(nota || '');
  return NOTA_MANDA ? (YA_PAGO_RX.test(sinAcentos(n)) || YA_PAGO_ACENTO_RX.test(n)) : YA_PAGO_RX_V428.test(sinAcentos(n));
}

// «FRANCISCO JAVIER RAMIREZ LUNA» → «Francisco Javier Ramirez Luna» (sin
// inventar acentos: CLAUDE.md §10).
const enTitulo = t => String(t || '').trim().toLowerCase().replace(/(^|\s)(\S)/g, (m, s, l) => s + l.toUpperCase()).replace(/\b(De|Del|La|Las|Los|Y)\b/g, w => w.toLowerCase()).replace(/^./, x => x.toUpperCase());

// Las cifras de la oferta del PAX que deben salir (de 3 dígitos o más).
function cifrasDeOferta(oferta) {
  return [...new Set((String(oferta || '').match(/\d[\d,.]*/g) || []).map(x => x.replace(/\D/g, '')).filter(x => x.length >= 3))];
}

// v467 · «NO CONTESTA» SOLO DE LA NOTA (Angel, 9-oct: «Sí, mételo en la v467»).
// Hasta la v466, dos mensajes del gestor seguidos en la memoria de ese número
// (`memoria.sinRespuesta`, 30 días) ya eran «no contesta». Pero la app casi
// nunca se entera de que el cliente contestó: solo con Negociar, cuando el
// gestor pega lo que le dijo; si le contesta en WhatsApp, para la memoria sigue
// sin respuesta. Como les escribe cada semana, desde el segundo mensaje del mes
// casi todos salían «no contesta», aunque contestaran y pagaran: al modelo se le
// decía algo falso, y se perdían el buen trato de la nota y «él te pidió que le
// escribieras». Ahora sale solo de la nota (notaDiceSilencioIA). La memoria
// sigue mandando `sinRespuesta` (ia-entrada.js): el segundo mensaje del día
// (decidirTipo) no lo usa y no cambia.
// INTERRUPTOR: NO_CONTESTA_DE_LA_NOTA en false (o CONVAU_NOCONTESTA=apagado) =
// la v466 byte por byte.
export const NO_CONTESTA_DE_LA_NOTA = true && process.env.CONVAU_NOCONTESTA !== 'apagado';

// v477 · EL CIERRE OFRECE PASAR, NO LO ANUNCIA (Angel, 11-oct: «lo único que no
// quiero es que siempre diga "paso personalmente a su domicilio", prefiero
// cierres como, si requiere o está en su disponibilidad dar algún abono puedo
// pasar a su domicilio si lo necesita, que tenga buen día!»).
// En la v466, al quitar la zona de sus 60, la visita quedó pegada a lo que pide
// («…dígame si hoy puede realizar su pago de *$1,250* y paso personalmente a su
// domicilio a recibirlo»), y el prompt la pedía en «Qué buscas» y, en Alta, con
// «Hoy paso a su domicilio a recibir su pago». Sus 60 de la v432 la ofrecían al
// final y con condición («si cuenta con algún abono, puedo…»). Ahora:
//   · lo que pide termina en su pago (sus 60 sin la visita: sinVisitaV477);
//   · al final, antes de la despedida, una oferta con condición, tal cual y con
//     sus palabras (OFERTAS_V477), que JS rota sin repetir la de los últimos
//     mensajes a ese cliente; con Alta, el sugerido, lo autorizado del PAX o
//     una alternativa, una sin «algún abono» (FIRMES_V477);
//   · la despedida también rota (DESPEDIDAS_V477), con su «¡Que tenga buen día!»;
//   · si la nota dice cuándo pasas (el día o la franja), o qué buscar con tu
//     paso, manda la nota y no hay oferta (cierreDelCasoV477): como en la v467.
// La revisión pide la oferta tal cual y marca como de forma la visita en otra
// parte; el código la quita y pone la oferta (repararTextoAngel). El banco de
// respaldo, igual (banco-angel.mjs).
// INTERRUPTOR: CIERRE_V477 en false (o CONVAU_CIERRE=apagado) = la v467.
// Va sobre la v466 (sus 60 nuevos, lo que pide su pago): con PIDE_REQUERIDO
// apagado también se apaga, y apagar la v466 sigue siendo la v465.
export const CIERRE_V477 = true && PIDE_REQUERIDO && process.env.CONVAU_CIERRE !== 'apagado';
// Con «algún abono»: Suave, Media y «No sé si ya pagó» (él la escribió así).
export const OFERTAS_V477 = [
  { id: 'disp', t: 'Si requiere o está en su disponibilidad dar algún abono, puedo pasar a su domicilio si lo necesita.' },        // Angel, 11-oct
  { id: 'tiene', t: 'Si tiene la disponibilidad de dar algún abono, puedo pasar a su domicilio a recibirlo.' },                   // suyo, ronda 11 (sin la zona ni «o un parcial»)
  { id: 'oport', t: 'Si tiene oportunidad de dar un abono, puedo pasar a su domicilio por él.' },                                  // aprobado, ronda 12 (ídem)
  { id: 'confirme', t: 'Dependiendo de lo que me confirme, puedo organizarme para pasar a su domicilio y recibir algún abono.' },  // sus 60: p19
  { id: 'diga', t: 'De acuerdo con lo que me diga, puedo pasar a su domicilio para avanzar con algún abono.' },                     // sus 60: p10
];
// Sin «algún abono»: lo que pide es su pago (Alta), su pago sugerido, lo
// autorizado del PAX o la alternativa elegida.
export const FIRMES_V477 = [
  { id: 'necesita', t: 'Si lo necesita, puedo pasar a su domicilio a recibirlo.' },                                       // su «puedo pasar a su domicilio si lo necesita»
  { id: 'confirmeF', t: 'Dependiendo de lo que me confirme, puedo organizarme para pasar a su domicilio a recibirlo.' },  // p19, con «a recibirlo»
  { id: 'digaF', t: 'De acuerdo con lo que me diga, puedo pasar a su domicilio a recibirlo.' },                            // p10, ídem
];
// Las suyas: la del 11-oct y las de sus 60. (La revisión ya las acepta todas:
// DESPEDIDA_ANGEL_SRC_IA.)
export const DESPEDIDAS_V477 = {
  manana: [{ id: 'buen', peso: 2, t: '¡Que tenga buen día!' }, { id: 'excelente', peso: 1, t: 'Que tenga un excelente día.' }, { id: 'muybuen', peso: 1, t: 'Que tenga un muy buen día.' }],
  tarde: [{ id: 'buen', peso: 2, t: '¡Que tenga buena tarde!' }, { id: 'excelente', peso: 1, t: 'Que tenga una excelente tarde.' }, { id: 'muybuen', peso: 1, t: 'Que tenga una muy buena tarde.' }],
  noche: [{ id: 'buen', peso: 2, t: '¡Que tenga buena noche!' }, { id: 'excelente', peso: 1, t: 'Que tenga una excelente noche.' }, { id: 'muybuen', peso: 1, t: 'Que tenga una muy buena noche.' }],
};
/** Para comparar frases: sin acentos, mayúsculas, signos ni asteriscos. */
export const normCierreV477 = t => sinAcentos(String(t || '')).replace(/[¡!¿?.,;:*«»"]/g, ' ').replace(/\s+/g, ' ').trim();
// Lo que se escogió en los últimos mensajes a este cliente, en sus palancas
// (el teléfono guarda solo los primeros 600 caracteres de cada mensaje: la
// oferta, al final, no siempre queda): las ofertas, la más reciente al final,
// y la última despedida. «angel-cierre:disp.tiene|buen».
export const PALANCA_CIERRE_V477 = 'angel-cierre:';
export function leerPalancaCierreV477(valor) {
  const [os = '', d = ''] = String(valor || '').split('|');
  return { o: os.split('.').filter(x => /^[a-zA-Z]+$/.test(x)), d: /^[a-z]+$/.test(d) ? d : '' };
}
/** El valor de la última palanca 'angel-cierre:' de las que viajan (sin el prefijo). */
export function palancaCierreDeV477(palancasGastadas) {
  let valor = '';
  for (const p of (Array.isArray(palancasGastadas) ? palancasGastadas : [])) if (typeof p === 'string' && p.startsWith(PALANCA_CIERRE_V477)) valor = p.slice(PALANCA_CIERRE_V477.length);
  return valor;
}
/**
 * v477 · El cierre de este mensaje: la oferta (tal cual) y la despedida.
 *   firme       sin «algún abono» (FIRMES_V477)
 *   usadas      lo de la palanca: { o: ofertas (la más reciente al final), d }
 *   anteriores  los mensajes del gestor a este cliente, el más reciente al final
 *               (los de antes de la v477 o del banco no traen palanca)
 *   recientes   las últimas oraciones de los mensajes a TODOS (la memoria de
 *               variedad, «Cierres recientes»: casi siempre la despedida), la
 *               más reciente primero
 *   sinOferta   r2: solo la despedida (la nota dice que no quiere que pases, su
 *               oración o lo que busca habla de tu paso); las ofertas que ya
 *               salieron siguen en la palanca
 * La oferta, en el orden de una semilla del cliente y el día, sin repetir la de
 * sus últimos cuatro mensajes; la despedida, sin repetir la de su último
 * mensaje ni la del último mensaje a cualquier cliente.
 * Devuelve { oferta, despedida, o, d, palanca } (palanca: el valor que sigue;
 * sin oferta, oferta y o vacías).
 */
export function elegirCierreV477({ firme = false, franja = 'manana', semilla = '', fecha = '', tipo = '', usadas = null, anteriores = [], recientes = [], sinOferta = false } = {}) {
  const llave = (que, id) => fnv(que + id + '|' + semilla + '|' + fecha + '|' + tipo);
  const u = usadas && typeof usadas === 'object' ? { o: Array.isArray(usadas.o) ? usadas.o : [], d: usadas.d || '' } : { o: [], d: '' };
  const previos = (Array.isArray(anteriores) ? anteriores : []).slice(-4).map(normCierreV477).filter(Boolean);
  const ultimo = previos.length ? previos[previos.length - 1] : '';
  const os = (firme ? FIRMES_V477 : OFERTAS_V477).slice().sort((a, b) => (llave('o', a.id) - llave('o', b.id)) || (a.id < b.id ? -1 : 1));
  const recientesO = u.o.slice(-4);
  const dicha = x => recientesO.includes(x.id) || previos.some(p => p.includes(normCierreV477(x.t)));
  const laUltima = x => u.o[u.o.length - 1] === x.id || (!!ultimo && ultimo.includes(normCierreV477(x.t)));
  const o = os.find(x => !dicha(x)) || os.find(x => !laUltima(x)) || os[0];
  const ds = (DESPEDIDAS_V477[franja] || DESPEDIDAS_V477.manana).flatMap(x => Array.from({ length: Math.max(1, x.peso || 1) }, (_, j) => ({ ...x, n: x.id + j })))
    .sort((a, b) => (llave('d', a.n) - llave('d', b.n)) || (a.n < b.n ? -1 : 1));
  const recienteTodos = normCierreV477((Array.isArray(recientes) ? recientes : [])[0] || '');
  const enSuUltimo = x => u.d === x.id || (!!ultimo && ultimo.endsWith(normCierreV477(x.t)));
  const d = ds.find(x => !enSuUltimo(x) && recienteTodos !== normCierreV477(x.t)) || ds.find(x => !enSuUltimo(x)) || ds[0];
  if (sinOferta) return { oferta: '', despedida: d.t, o: '', d: d.id, palanca: u.o.slice(-4).join('.') + '|' + d.id };
  const palanca = [...u.o.filter(x => x !== o.id), o.id].slice(-4).join('.') + '|' + d.id;
  return { oferta: o.t, despedida: d.t, o: o.id, d: d.id, palanca };
}
/**
 * v477 r2 · La oferta con el día de tu paso delante de «puedo» (lo que dice la
 * nota, «el viernes», «en la tarde»; o «mañana» si ya es de noche): «Si
 * requiere o está en su disponibilidad dar algún abono, el viernes puedo pasar
 * a su domicilio si lo necesita.». Sin día, tal cual.
 */
export function ofertaConDiaV477(oferta, dia) {
  const d = String(dia || '').trim();
  return d ? String(oferta || '').replace(/\bpuedo\b/, d + ' puedo') : String(oferta || '');
}
// Las ofertas en un texto, también con el día delante de «puedo» (para quitarlas
// de lo ya mandado: anterioresDesdeIA).
const OFERTAS_RX_V477 = () => new RegExp([...OFERTAS_V477, ...FIRMES_V477]
  .map(o => o.t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\bpuedo\b/, '(?:[^.!?]{1,40}\\s)?puedo')).join('|'), 'g');
export function sinOfertasV477(texto) {
  return String(texto || '').replace(OFERTAS_RX_V477(), ' ');
}
// El caso que lleva oferta y cuál: { aplica, firme, porque, dia }. Sin oferta
// (r2: solo la despedida) si escoge la oración de su paso (el lector, `fijo`:
// también «no quiere que pases»), o si lo que busca la nota ya habla de su
// domicilio (no la frase de siempre «le ofreces pasar a su domicilio»). Si la
// nota dice cuándo pasas (el día o la franja), con oferta y ese día (`dia`;
// r1: sin oferta, como la v467). Como lo calcula promptAngel. (El «que te diga
// a qué hora le encuentras» que agregan algunas notas —su horario, cobra otro
// día, buen cliente— se queda sin la visita: «que te diga qué día o a qué hora
// le queda mejor»; la visita va en la oferta.) Firme con el chip de Alta tal
// como lo tocó el gestor (en «No sé si ya pagó» la situación lo encaja a
// Media: tonoDelMensaje).
export function cierreDelCasoV477(c) {
  if (!CIERRE_V477 || !c) return { aplica: false, porque: 'interruptor apagado' };
  const lect = c.lectura || null;
  const alta = c.presion === 'alta';
  const altaChip = alta || c.presionChip === 'alta';
  const sugerido = c.sugerido > 0;
  const fijo = lect && !c.oferta ? lect.fijo : null;
  const cuando = c.cuando && !(fijo && fijo.sinPaso && !(lect && lect.cuando === c.cuando)) ? c.cuando : null;
  // r3 · La nota dice que no quiere que pases: sin oferta también con Alta, lo
  // autorizado o «Abono parcial» (Angel, 12-oct: «Hazlo»). En la r1 y la r2
  // ahí mandaba el chip y salía la oferta.
  if (lect && Array.isArray(lect.cats) && lect.cats.includes('noVisita')) return { aplica: false, porque: 'la nota dice que no quiere que pases' };
  if (fijo) return { aplica: false, porque: 'la oración de la nota' };
  if (lect && lect.busca && !alta && !sugerido && !c.oferta && /domicilio/i.test(lect.busca) && !BUSCA_OFRECE_V477.test(lect.busca)) return { aplica: false, porque: 'lo que busca la nota habla de tu paso' };
  // r2 · La nota que dice cuándo pasas («el viernes paso por su casa», «solo
  // está en la tarde»): también con la oferta, con ese día (promptAngel lo pone
  // delante de «puedo»). En la r1 se quedaba como la v467 («…para pasar a su
  // domicilio a recibirlo»), justo lo que Angel no quiere.
  return { aplica: true, firme: altaChip || sugerido || !!c.oferta || !!(!c.oferta && ALTERNATIVAS[c.solucion]), porque: '',
           ...(cuando ? { dia: [cuando.dia, cuando.franja].filter(Boolean).join(' ') } : {}) };
}
// La frase de siempre de los lectores: «…: le ofreces pasar a su domicilio.».
export const BUSCA_OFRECE_V477 = /:?\s*le\s+ofreces\s+pasar\s+a\s+su\s+domicilio\.?\s*$/i;
// La visita pegada a lo que pide, en sus 60 de la v466 y en lo que escribe el
// modelo: un conector («, porque», «para», «y», «,») y, entre él y
// «paso/pasar», solo palabras de la visita, hasta el final de la oración. No
// si en ese pedazo va un dato (*cuenta*, *monto*, cifras) o el comprobante.
const RELLENO_VISITA_V477 = '(?:(?:dependiendo\\s+de\\s+lo\\s+que\\s+me\\s+confirme|con\\s+gusto|así\\s+sé\\s+si|saber\\s+si|que\\s+(?:yo\\s+)?pueda|veo\\s+(?:si\\s+todavía\\s+alcanzo\\s+a|a\\s+qué\\s+hora)|todavía(?:\\s+alcanzo\\s+a|\\s+puedo)?|alcanzo\\s+a|hoy(?:\\s+mismo)?|ma[ñn]ana|puedo|podría|pueda|organizarme(?:\\s+(?:para|y))?)\\s+)*';
const COLA_VISITA_V477 = new RegExp('(?:,\\s*porque\\s+|,\\s*para\\s+|\\s+para\\s+|\\s+y\\s+|,\\s+)' + RELLENO_VISITA_V477 + '(?:pas(?:o|ar[eé]?)|acudir|acercarme)\\b(?![^.?!]*[*\\d])(?![^.?!]*comprobante)[^.?!]*', 'gi');
// Las oraciones que solo son la visita (en sus 60 y las del modelo).
const ORACION_VISITA_V477 = /(?:^|(?<=[.!?]\s))(?:Con\s+gusto\s+|Hoy\s+(?:mismo\s+)?|Mañana\s+|Así\s+)?(?:paso|puedo\s+pasar|pasaré|podría\s+pasar)\s+(?:personalmente\s+|con\s+usted\s+|hoy\s+)?(?:a|por)\s+(?:su\s+domicilio|recibir\w*)\b(?![^.!?]*[*\d])[^.!?]*[.!?]\s*/g;
// Lo que solo es de sus 60 (oraciones y preguntas por la hora de la visita).
const SUS60_VISITA_V477 = [
  [/\s*Con gusto paso a recibirlo y atiendo el pendiente directamente con usted\./, ''],                             // p07
  [/\s*Con eso yo sé cómo organizarme y paso a su domicilio a recibirlo\./, ''],                                    // p22
  [/\s*De esa manera sé si paso a su domicilio a recibirlos\./, ''],                                                // p28
  [/\s*Dependiendo de lo que me confirme, puedo pasar por su domicilio a recibir su pago\./, ''],                   // s16
  [/dígame a qué hora puedo pasar hoy a su domicilio a recibir su pago de \*\{monto\}\*/, 'dígame si hoy puede realizar su pago de *{monto}*'], // p10 p24
  [/Necesito saber si paso por su domicilio o si ya quedó atendida la cuenta\./, 'Necesito saber si ya quedó atendida la cuenta.'],             // s10
  [/Quería saber si debo pasar por su domicilio o si ya quedó realizado el pago\./, 'Quería saber si ya quedó realizado el pago.'],             // s17
  [/actualmente y, si hoy puede realizar su pago de \*\{monto\}\*, paso personalmente a recibirlo\./, 'actualmente y si hoy puede realizar su pago de *{monto}*.'], // p13
];
/**
 * v477 · El texto sin la visita: lo que pide termina en su pago. Para sus 60
 * (con `sus60`, también lo que solo es de ellos) y para el texto del modelo
 * (repararTextoAngel, sin tocar `respetar`: la oferta tal cual).
 */
export function sinVisitaV477(t, { sus60 = false, respetar = [] } = {}) {
  let x = String(t == null ? '' : t);
  const guardadas = [];
  for (const r of (Array.isArray(respetar) ? respetar : []).filter(Boolean)) {
    x = x.split(r).join(`\u0000${guardadas.length}\u0000`);
    guardadas.push(r);
  }
  if (sus60) for (const [rx, a] of SUS60_VISITA_V477) x = x.replace(rx, a);
  x = x.replace(ORACION_VISITA_V477, '').replace(COLA_VISITA_V477, '');
  return x.replace(/\u0000(\d+)\u0000/g, (m, i) => guardadas[Number(i)]).replace(/[ \t]{2,}/g, ' ').trim();
}
// La oferta dicha con otras palabras por el modelo («Si tiene la
// disponibilidad de dar algún abono, con gusto paso a su domicilio…»): la
// oración entera sale (la tal cual va al final); cortarle la cola dejaría
// «Si tiene la disponibilidad de dar algún abono.» suelto.
const OFERTA_PARECIDA_V477 = /^(?:Y\s+)?(?:Si\b|Dependiendo\b|De\s+acuerdo\b|En\s+caso\s+de\s+que\b|Cuando\b|Con\s+gusto\b|Igual(?:mente)?\b)/i;
/**
 * v477 · El texto del modelo sin la visita fuera de la oferta: la oración que
 * ofrece pasar con otras palabras, entera; la visita pegada a lo que pide, su
 * cola (sinVisitaV477). La oferta tal cual (`oferta`) no se toca.
 */
export function sinVisitaModeloV477(texto, oferta, { parrafos = false } = {}) {
  const rxVisita = new RegExp(VISITA_V477_SRC, 'i');
  // (No las dos salidas —«Si ya pagó…», «Si no, …»— ni la que trae un dato o el comprobante: de esas, solo la cola.)
  const parecida = o => OFERTA_PARECIDA_V477.test(o.trim()) && !/[*\d]/.test(o) && !/comprobante/i.test(o) && !/^(?:Y\s+)?si\s+(?:no|todav[ií]a\s+no|a[uú]n\s+no|ya)\b/i.test(o.trim());
  const va = o => !(o !== oferta && !o.includes(oferta || '\u0000') && rxVisita.test(o) && parecida(o));
  // v481 · Con `parrafos` (la campaña en su propio mensaje), los saltos de
  // línea se quedan: unir con un espacio aplanaba el mensaje en un párrafo.
  if (parrafos) {
    const partes = String(texto || '').split(/((?<=[.!?])\s+)/);
    let x = '';
    for (let i = 0; i < partes.length; i += 2) {
      const sep = partes[i + 1] || '';
      if (va(partes[i])) x += partes[i] + sep;
      else if (/\n/.test(sep)) x = x.replace(/[ \t]+$/, '') + (/\n\s*$/.test(x) ? '' : sep);
    }
    return sinVisitaV477(x.trim(), { respetar: [oferta] });
  }
  const partes = String(texto || '').split(/(?<=[.!?])\s+/);
  const quedan = partes.filter(va);
  return sinVisitaV477(quedan.join(' '), { respetar: [oferta] });
}
// La visita fuera de la oferta (para la revisión, de forma): «personalmente»
// con el verbo de ir, «domicilio», «paso/pasar a recibir…».
export const VISITA_V477_SRC = '\\b(?:paso|pasar[eé]?|pasando|acudir|acercarme|ir)\\s+personalmente\\b|\\bdomicilio\\b|\\b(?:paso|pasar[eé]?)\\s+(?:hoy\\s+(?:mismo\\s+)?|con\\s+usted\\s+|ma[ñn]ana\\s+)?(?:a|por)\\s+(?:recibir\\w*|su\\s+(?:casa|pago|abono))\\b';

// ═════════════════════════════════════════════════════════════════
// v478 · LA CAMPAÑA EXPLICADA (CAMPANA_V478)
// ═════════════════════════════════════════════════════════════════
// Angel, 16-oct, tras los mensajes de campaña que escribió a mano con Claude
// (Susana, Carlos, José Guadalupe, Virginia): «Explicas bien esos mensajes de
// oferta, lo haces mejor que mi generador», «Si me gustaría pero no quisiera
// que todas las ofertas salieran ahora igual a ese mensaje» y, a las dos
// preguntas, «Solo en campañas, y sí, así por extensión».
// Hasta la v477, lo autorizado del PAX iba en UNA oración («Le tengo
// autorizada una oferta para su cuenta: …»). Con una campaña (lo que copió el
// gestor dice «campaña» o «regulariza»):
//   · Corto: como la v477.
//   · Normal: lo que paga con ella y qué le cubre (solo lo que dice lo
//     autorizado), y que se activa a través de un gestor (tal cual, una de
//     ACTIVA_V478, sin repetir la del último mensaje a ese cliente).
//   · Detallado: lo de Normal, más las cifras una junto a otra (su atraso o su
//     pago sugerido y lo de la campaña, sin restarlas: si la campaña es casi
//     igual a su atraso no se compara contra él, como Margarita, $1,384 contra
//     $1,385), más lo que gana según su atraso (de 30 días o más, los
//     moratorios tal cual; con menos, que queda al corriente), en una de
//     FORMAS_V478 que no repite la del último mensaje a ese cliente.
// Sigue prohibido: calcular cuánto se ahorra, porcentajes, «la mitad»
// (AHORRO_V478_SRC, de fondo), inventar fechas o condiciones, el buró.
// INTERRUPTOR: CAMPANA_V478 en false (o CONVAU_CAMPANA=apagado) = la v477.
// Va sobre la v477: con CIERRE_V477 apagado también se apaga.
export const CAMPANA_V478 = true && CIERRE_V477 && process.env.CONVAU_CAMPANA !== 'apagado';
/** v478 · ¿Lo que copió el gestor del PAX es una campaña? */
export const CAMPANA_RX_V478 = /campa[ñn]a|regulari[zc]/i;
export function esCampanaV478(oferta) {
  return CAMPANA_V478 && CAMPANA_RX_V478.test(String(oferta || ''));
}
// Que se activa a través de un gestor (Angel: «para activarla tiene que ser
// con un gestor»). Sin «domicilio»: la visita va una sola vez, en la oferta.
export const ACTIVA_V478 = [
  { id: 'sola', t: 'Esta campaña no se aplica sola: para activarla tiene que ser a través de un gestor.' },
  { id: 'registra', t: 'La campaña solo se activa a través de un gestor, que es quien la registra en su cuenta.' },
  { id: 'aplique', t: 'Para que se le aplique la campaña, tiene que ser a través de un gestor.' },
];
// Cómo va el mensaje en Detallado (las cuatro de los mensajes del 15 y 16-oct).
export const FORMAS_V478 = [
  { id: 'abre', txt: 'Lo primero después de la entrada es la campaña: lo que paga con ella y qué le cubre. Después, lo demás.' },
  { id: 'preguntas', txt: 'La campaña va en respuestas cortas a lo que él preguntaría, cada una en su oración: qué es, cuánto sería, qué le cubre y cómo se activa (puedes escribir las preguntas).' },
  { id: 'corrido', txt: 'En un texto corrido, como platicado: primero cómo está su cuenta y luego la campaña como la salida.' },
  { id: 'diapago', txt: 'Abre lo tuyo con su día de pago como la razón de escribirle hoy y de ahí pasa a la campaña.', diaPago: true },
];
// Con 30 días de atraso o más (CLAUDE.md §11: mucho atraso → riesgo de la
// cuenta). Tal cual: «moratorios» es de fondo fuera de lo que va tal cual.
export const RIESGO_V478 = 'Mientras no se ponga al corriente, se siguen generando intereses moratorios.';
export const RIESGO_DIAS_V478 = 30;
// Lo que calcula o infiere cuánto se ahorra (CLAUDE.md §11: la IA nunca
// calcula montos de oferta ni descuentos).
export const AHORRO_V478_SRC = '\\bahorr\\w*|\\d\\s*%|\\bpor\\s*ciento\\b|\\bporcentaje\\b|\\bmitad\\b|\\bdiferencia\\b';
// «angel-campana:abre.corrido|sola»: las formas (la más reciente al final) y la última activación.
export const PALANCA_CAMPANA_V478 = 'angel-campana:';
export function leerPalancaCampanaV478(valor) {
  const [fs = '', a = ''] = String(valor || '').split('|');
  return { f: fs.split('.').filter(x => /^[a-z]+$/.test(x)), a: /^[a-z]+$/.test(a) ? a : '' };
}
/** El valor de la última palanca 'angel-campana:' de las que viajan (sin el prefijo). */
export function palancaCampanaDeV478(palancasGastadas) {
  let valor = '';
  for (const p of (Array.isArray(palancasGastadas) ? palancasGastadas : [])) if (typeof p === 'string' && p.startsWith(PALANCA_CAMPANA_V478)) valor = p.slice(PALANCA_CAMPANA_V478.length);
  return valor;
}
/**
 * v478 · Cómo va la campaña en este mensaje, o null (no es campaña, Corto o
 * el interruptor: la v477).
 *   oferta       lo que copió el gestor
 *   extension    'corto' | 'normal' | 'detallado'
 *   monto        su atraso (requerido) con la casilla, o 0
 *   sugerido     su pago sugerido (el chip o el del banco), o 0
 *   dias         días de atraso, o 0
 *   diaPagoHoy   hoy es su día de pago y el mensaje lo dice
 *   conConsecuencia  Presión Alta ya dice una consecuencia (los moratorios o el
 *                buró): no se suma otra (en la prueba real, salían las dos)
 *   usadas       lo de la palanca: { f, a }
 *   semilla, fecha  para el orden (el cliente y el día)
 * Devuelve { detallado, activa, forma, comparar, riesgo, alCorriente, palanca }.
 * comparar: { contra: 'atraso'|'sugerido', cifra, campana } o null.
 */
export function elegirCampanaV478({ oferta = '', extension = 'normal', monto = 0, sugerido = 0, dias = 0, diaPagoHoy = false,
                                    conConsecuencia = false, usadas = null, semilla = '', fecha = '' } = {}) {
  if (!esCampanaV478(oferta) || extension === 'corto') return null;
  const detallado = extension === 'detallado';
  const u = usadas && typeof usadas === 'object' ? { f: Array.isArray(usadas.f) ? usadas.f : [], a: usadas.a || '' } : { f: [], a: '' };
  const llave = (que, id) => fnv(que + id + '|' + semilla + '|' + fecha);
  const as = ACTIVA_V478.slice().sort((x, y) => (llave('a', x.id) - llave('a', y.id)) || (x.id < y.id ? -1 : 1));
  const activa = as.find(x => x.id !== u.a) || as[0];
  let forma = null, comparar = null, riesgo = false, alCorriente = false;
  if (detallado) {
    const fs = FORMAS_V478.filter(x => !x.diaPago || diaPagoHoy).sort((x, y) => (llave('f', x.id) - llave('f', y.id)) || (x.id < y.id ? -1 : 1));
    const ultima = u.f[u.f.length - 1] || '';
    forma = fs.find(x => !u.f.slice(-2).includes(x.id)) || fs.find(x => x.id !== ultima) || fs[0];
    // Lo que paga con la campaña: la primera cifra de 3 dígitos o más de lo autorizado.
    const campana = Number((cifrasDeOferta(oferta)[0]) || 0);
    const casi = (a, b) => a > 0 && b > 0 && Math.abs(a - b) <= b * 0.03;
    if (campana > 0) {
      if (monto > campana && !casi(campana, monto)) comparar = { contra: 'atraso', cifra: monto, campana };
      else if (sugerido > campana && !casi(campana, sugerido)) comparar = { contra: 'sugerido', cifra: sugerido, campana };
    }
    riesgo = dias >= RIESGO_DIAS_V478 && !conConsecuencia;
    alCorriente = !riesgo;
  }
  const palanca = (forma ? [...u.f.filter(x => x !== forma.id), forma.id] : u.f).slice(-4).join('.') + '|' + activa.id;
  return { detallado, activa, forma, comparar, riesgo, alCorriente, palanca };
}

// ═════════════════════════════════════════════════════════════════
// v481 · LA CAMPAÑA EN SU PROPIO MENSAJE (CAMPANA_V481)
// ═════════════════════════════════════════════════════════════════
// Angel, 18-oct, con el mensaje que le hizo la app a Jorge (Automático, Normal,
// Visita hoy, Suave) y el folleto del banco («Planes de pago extraordinarios»:
// en un solo pago no se cobran los moratorios y se perdona el 80 % de los
// intereses ordinarios no pagados). De la v478 salía un mensaje de cobro con la
// campaña a la mitad, después de «si ya pagó, su comprobante»: «Es el mismo
// mensaje». Y del comprobante: «es incoherente ya que si ya hizo su pago y le
// pido su ticket pues yo ya no puedo aplicar la campaña». Con una campaña (lo
// que copió dice «campaña» o «regulariza»):
//   · En cualquier Extensión, sin comprobante ni «quizá ya pagó».
//   · Normal y Detallado, el mensaje se arma alrededor de ella, en párrafos:
//     la entrada; por qué le escribes (la campaña, con su cuenta); su atraso en
//     su propia oración; lo que paga y lo que le cubre, junto a lo que pagaría
//     normalmente (su sugerido si lo autorizado cubre su próximo pago, o su
//     atraso), sin restarlas; por qué sale en menos (PORQUE_V481, tal cual, si
//     lo autorizado no habla de plazos); que queda al corriente; la activación
//     (ACTIVA_V481, tal cual, más suave que la de la v478: «el pago tiene que
//     ser conmigo» tampoco le gustó); la oferta de pasar y la despedida.
//   · Detallado, además: que es en una sola exhibición y, con 30 días o más,
//     los moratorios (RIESGO_V478).
// El porqué va en palabras: sin porcentajes («80 %» se lee como 80 % de su
// deuda, y es de los intereses no pagados) y sin la vigencia (Angel: «no tomes
// en cuenta la vigencia»). Describe la campaña de ese folleto (Hogar y
// Conectividad): si el banco saca otra con otras condiciones, cambia aquí.
// INTERRUPTOR: CAMPANA_V481 en false (o CONVAU_CAMPANA481=apagado) = la v478
// tal cual. Va sobre la v478: con CONVAU_CAMPANA=apagado también se apaga.
export const CAMPANA_V481 = true && CAMPANA_V478 && process.env.CONVAU_CAMPANA481 !== 'apagado';
/** v481 · ¿Va la campaña en su propio mensaje (sin comprobante)? */
export function esCampanaV481(oferta) {
  return CAMPANA_V481 && esCampanaV478(oferta);
}
// Que se activa a través de un gestor, en suave (Angel: «el pago puede hacerlo
// conmigo como gestor de cobranza» o similar). Sin «domicilio»: la visita va
// una sola vez, en la oferta.
export const ACTIVA_V481 = [
  { id: 'conmigo', t: 'Esta campaña se activa a través de un gestor: el pago puede hacerlo conmigo como gestor de cobranza.' },
  { id: 'gestorde', t: 'La campaña se aplica a través de un gestor de cobranza, y el pago lo puede hacer conmigo.' },
  { id: 'aplique', t: 'Para que se le aplique la campaña, el pago puede hacerlo conmigo como su gestor de cobranza.' },
];
// Por qué sale en menos (el folleto, en palabras: ni porcentajes ni cuánto se ahorra).
export const PORQUE_V481 = [
  { id: 'exhibicion', t: 'Sale en menos porque, al pagarlo en una sola exhibición, el banco no le cobra los intereses moratorios y le perdona la mayor parte de los intereses que se le juntaron por el atraso.' },
  { id: 'unpago', t: 'Es menos porque, en un solo pago, el banco le quita los intereses moratorios y la mayor parte de los intereses que se acumularon por el atraso.' },
  { id: 'bonifica', t: 'Con un solo pago, el banco no le cobra los intereses moratorios y le perdona la mayor parte de los intereses del atraso; por eso sale en menos.' },
];
// Lo autorizado que habla de plazos: el porqué (en un solo pago) no va.
export const PLAZOS_V481_RX = /\bplazos?\b|\bparcialidad|\bmensualidad|\bquincenas?\b|\b\d+\s+(?:pagos|semanas|quincenas|meses)\b|\bpagos\s+(?:semanales|quincenales|mensuales)\b/i;
// Lo autorizado que dice que cubre su próximo pago: se compara contra su pago sugerido.
export const CUBRE_PROXIMO_V481_RX = /\b(?:pr[oó]ximo|siguiente)\s+pago\b/i;
// El comprobante y «quizá ya pagó» (la revisión, de forma; el arreglo quita la
// oración que no lleva nada que tenga que salir).
export const COMPROBANTE_V481_SRC = '\\bcomprobante\\b|\\bticket\\b|\\bya\\s+(?:lo\\s+)?(?:pag[oó]|realiz[oó]|hizo|cubri[oó]|deposit[oó])\\b|\\bya\\s+(?:lo\\s+)?(?:haya|hubiera)\\s+(?:pagado|realizado|hecho|cubierto)\\b|\\bse\\s+refle(?:je|ja)\\b';
/**
 * v481 · La campaña de este mensaje (Normal y Detallado), o null (no es campaña,
 * Corto o el interruptor). Como elegirCampanaV478, más el porqué y la
 * comparación también en Normal. La palanca guarda los porqués (en lugar de
 * las formas de la v478, que aquí no van) y la última activación.
 * Devuelve { v481, detallado, activa, porque, comparar, riesgo, alCorriente, forma, palanca }.
 * comparar: { contra: 'atraso'|'sugerido', cifra, campana, cubreProximo } o null.
 */
export function elegirCampanaV481({ oferta = '', extension = 'normal', monto = 0, sugerido = 0, dias = 0,
                                    conConsecuencia = false, usadas = null, semilla = '', fecha = '' } = {}) {
  if (!esCampanaV481(oferta) || extension === 'corto') return null;
  const detallado = extension === 'detallado';
  const u = usadas && typeof usadas === 'object' ? { f: Array.isArray(usadas.f) ? usadas.f : [], a: usadas.a || '' } : { f: [], a: '' };
  const llave = (que, id) => fnv(que + id + '|' + semilla + '|' + fecha);
  const porLlave = (que, lista) => lista.slice().sort((x, y) => (llave(que, x.id) - llave(que, y.id)) || (x.id < y.id ? -1 : 1));
  const as = porLlave('a481', ACTIVA_V481);
  const activa = as.find(x => x.id !== u.a) || as[0];
  const ps = porLlave('p481', PORQUE_V481);
  const ultimoP = u.f.filter(x => PORQUE_V481.some(p => p.id === x)).pop() || '';
  const porque = PLAZOS_V481_RX.test(String(oferta)) ? null : (ps.find(x => x.id !== ultimoP) || ps[0]);
  const campana = Number((cifrasDeOferta(oferta)[0]) || 0);
  const casi = (a, b) => a > 0 && b > 0 && Math.abs(a - b) <= b * 0.03;
  const cubreProximo = CUBRE_PROXIMO_V481_RX.test(String(oferta));
  let comparar = null;
  if (campana > 0) {
    if (cubreProximo && sugerido > campana && !casi(campana, sugerido)) comparar = { contra: 'sugerido', cifra: sugerido, campana, cubreProximo: true };
    else if (monto > campana && !casi(campana, monto)) comparar = { contra: 'atraso', cifra: monto, campana, cubreProximo: false };
    else if (sugerido > campana && !casi(campana, sugerido)) comparar = { contra: 'sugerido', cifra: sugerido, campana, cubreProximo: false };
  }
  const riesgo = detallado && dias >= RIESGO_DIAS_V478 && !conConsecuencia;
  const palanca = (porque ? [...u.f.filter(x => x !== porque.id), porque.id] : u.f).slice(-4).join('.') + '|' + activa.id;
  return { v481: true, detallado, activa, porque, comparar, riesgo, alCorriente: true, forma: null, palanca };
}

/**
 * El caso del prompt a partir de la entrada de armarCobranza (o de la del
 * número libre), o null si este prompt no aplica y va el de siempre.
 */
export function casoGestorIA(entrada, { ahora, presionChip = '' } = {}) {
  const e = entrada || {};
  if (e.tipo && e.tipo !== 'cobranza') return null;
  const o = e.opciones || {};
  const cliente = (e.cliente && typeof e.cliente === 'object') ? e.cliente : {};
  const mem = e.memoria || {};
  const origen = o.variante || 'ficha';
  if (origen !== 'ficha' && origen !== 'libre') return null;
  if (origen === 'libre' && (!EN_LIBRE || !AMPLIADO)) return null;
  const relacion = String(o.relacion || 'deudor');
  if (relacion !== 'deudor' && relacion !== 'referencia') return null;
  const arb = resolverSituacionV2({ etapa: o.etapa, objetivo: o.objetivo, presion: o.tono, extension: o.extension });
  const situacion = arb.sit.v;
  // Sin valor cuentan como en armarCobranza: «Media» y «Normal».
  const presion = arb.presionEf || 'media';
  const extension = { largo: 'detallado', detallado: 'detallado', corto: 'corto' }[arb.extensionEf] || 'normal';
  const solucion = (o.solucion && o.solucion !== 'auto') ? String(o.solucion) : 'auto';
  const oferta = String(o.oferta || '').trim();
  const nota = String(o.contexto || '').trim();
  const yaPago = notaDiceYaPago(nota);
  const frases = Number(o.lineas) > 0 ? Math.round(Number(o.lineas)) : 0;
  const sugerido = Number(o.montoPropuesto) > 0 && o.incluirMonto !== false ? Math.round(Number(o.montoPropuesto)) : 0;

  if (!AMPLIADO) {
    // El alcance de la v423.
    if (relacion !== 'deudor' || (situacion !== 'visita' && situacion !== 'seguimiento')) return null;
    if (solucion !== 'auto' || oferta || sugerido || frases || presion === 'alta' || extension !== 'normal' || yaPago) return null;
  }
  if (!['visita', 'seguimiento', 'dialogo', 'notificacion'].includes(situacion)) return null;

  const nombreTxt = String(cliente.nombre || o.nombre || '').trim();
  const pila = nombrePilaIA(nombreTxt);
  const saludo = (pila.seguro && pila.pila) ? nombreParaSaludarIA(pila.pila) : '';
  const trato = saludo ? (tratoIA(pila.pila) || (/^maria\b/.test(sinAcentos(pila.pila)) ? 'señorita' : '')) : '';
  // El monto que el gestor capturó del PAX, con la casilla encendida. El saldo
  // calculado es el total del convenio, no el atraso: no se escribe como atraso.
  const montoManual = Number(o.montoManual) > 0 ? Math.round(Number(o.montoManual)) : 0;
  const montoCasilla = (o.incluirMonto && montoManual > 0) ? montoManual : 0;
  const dias = Number(o.atraso) > 0 ? Math.round(Number(o.atraso)) : 0;
  // v431: los lectores de la nota. Al titular, sin «ya pagó» y fuera del recado.
  const lect = LECTORES_NOTA && NOTA_MANDA && AMPLIADO && nota && relacion === 'deudor' && !yaPago
    ? leerNotaGestor(nota, { ...ahoraLocal(ahora), presion, extension, solucion, oferta, monto: montoCasilla, dias, sugerido, nombre: nombreTxt }) : null;
  // «No mencionar el monto» en la nota: la cuenta va sin la cifra.
  const monto = lect && lect.sinMonto ? 0 : montoCasilla;
  const tipo = MOLESTO_RX.test(nota) ? 'molesto'
    // «No contestó» viene de la nota (la ayuda del campo lo promete); hasta la
    // v466 también de la memoria (NO_CONTESTA_DE_LA_NOTA).
    : ((!NO_CONTESTA_DE_LA_NOTA && Number(mem.sinRespuesta) >= 2) || notaDiceSilencioIA(nota)) ? 'noContesta'
    : (o.perfil === 'batallozo' || (lect && lect.tipo === 'noPuede')) ? 'noPuede'
    : 'normal';
  const tel10 = String(o.telefono || '').replace(/\D/g, '').slice(-10);
  const numCliente = String(cliente.numCliente || '').trim();

  const forma = relacion === 'referencia' ? 'recado'
    : yaPago ? 'comprobante'
    : situacion === 'notificacion' ? 'documento'
    : situacion === 'dialogo' ? 'dialogo'
    : 'cobro';

  // Presión Alta: la consecuencia real que toca. En el chat, los moratorios
  // siempre y el buró desde 20 días; un día de cada tres ninguna (el peso lo
  // pone «que hoy quede»): los moratorios no son el motor fijo (CLAUDE.md §11).
  // En la notificación, la del nivel de atraso (obtenerConsecuenciasIA).
  let consecuencia;
  if (presion === 'alta' && (forma === 'cobro' || forma === 'documento')) {
    const h = fnv((numCliente || tel10 || nombreTxt) + '|alta') + diasDesde2026(ahoraLocal(ahora).fecha);
    if (forma === 'documento') consecuencia = dias >= 45 ? ['vencimiento', 'buro', 'moratorios'][h % 3] : dias >= 20 ? ['buro', 'moratorios'][h % 2] : 'moratorios';
    else consecuencia = (dias >= 20 ? ['moratorios', 'buro', null] : ['moratorios', null])[h % (dias >= 20 ? 3 : 2)];
  }

  const ac = o.acuerdo;
  const caso = {
    forma, origen, situacion, objetivo: arb.objetivoEf, presion, extension, frases, tipo, solucion, oferta, cifrasOferta: cifrasDeOferta(oferta), nota: forma === 'recado' ? '' : nota,
    // v461 r3 · El chip tal como lo tocó el gestor: el árbitro encaja «No sé si
    // ya pagó» y «Saber qué pasó» a Media con Alta, y la notificación a Media
    // con Suave, y el chip no hacía nada (Angel: «que cada chip cumpla su
    // función»). Con el tono del chip, esas formas lo usan a su manera.
    // (El de la hoja cruda —ejemplos-angel.mjs lo lee del crudo—, porque el
    // teléfono y desdeCrudoIA mandan `tono` ya encajado; sin crudo, `tono`.)
    ...(TONO_POR_PRESION ? { presionChip: ['suave', 'media', 'alta'].includes(String(presionChip)) ? String(presionChip)
                                         : ['suave', 'media', 'alta'].includes(String(o.tono)) ? String(o.tono) : presion } : {}),
    trato, saludo, nombre: nombreTxt, nombreCompleto: enTitulo(nombreTxt),
    numCliente, monto, sugerido: forma === 'cobro' ? sugerido : 0, dias,
    diaPago: String(cliente.diaPago || ''), consecuencia,
    // v478 · Con una campaña: el pago sugerido que guarda el cliente (de la hoja
    // o de la carga del banco, de los últimos 7 días) para ponerlo junto a lo
    // autorizado, y lo que la palanca dice de sus últimos mensajes.
    ...(forma === 'cobro' && esCampanaV478(oferta) ? {
      sugeridoBanco: (() => {
        const s = Math.round(Number(cliente.pagoSugerido) || 0), pf = String(cliente.pagoFecha || '').slice(0, 10);
        const hoy = ahoraLocal(ahora).fecha;
        return s > 0 && /^\d{4}-\d{2}-\d{2}$/.test(pf) && diasDesde2026(hoy) - diasDesde2026(pf) <= 7 && diasDesde2026(hoy) >= diasDesde2026(pf) ? s : 0;
      })(),
      campanaUsada: leerPalancaCampanaV478(palancaCampanaDeV478(mem.palancasGastadas)),
    } : {}),
    // La promesa incumplida; su monto solo con la casilla de cifras encendida.
    acuerdo: (ac && ac.fechaTxt) ? { fechaTxt: String(ac.fechaTxt), montoTxt: o.incluirMonto ? String(ac.montoTxt || '') : '' } : null,
    // «Teléfonos a incluir»: solo en la ficha (en el número libre ese campo es
    // el del destinatario, no uno que se le da).
    telefono: origen === 'ficha' && forma !== 'recado' ? String(o.telefono || '').trim() : '',
    firmaTel: String(o.firmaTel || '').trim(),
    semilla: numCliente || tel10 || nombreTxt,
    // v431: lo que leyeron los lectores (promptGestor lo usa; null: como en la v429).
    lectura: forma === 'cobro' || forma === 'dialogo' ? lect : null,
  };
  if (forma === 'recado') {
    const r = leerNotaRecadoIA(o.notaRecado || '');
    caso.recadoModo = r.modo === 'cierre' ? 'cierre'
      : r.senales.includes('quedo-de-avisarle') ? 'quedo-de-avisarle'
      : r.senales.includes('telefono-muerto') ? 'telefono-muerto' : 'favor';
    caso.recadoSenales = r.senales;
    caso.notaRecado = String(o.notaRecado || '').trim();
    caso.nombreRef = String(o.nombreRef || '').trim();
    // A quién buscas: trato, primer nombre y primer apellido («al señor Francisco Ramirez»).
    const ape = String(pila.apellidos || '').split(/\s+/)[0] || '';
    const quien = pila.seguro && pila.pila ? [nombreParaSaludarIA(pila.pila), ape].filter(Boolean).join(' ') : enTitulo(nombreTxt);
    caso.aQuien = trato ? `${trato === 'señor' ? 'el señor' : 'la ' + trato} ${quien}` : quien;
    caso.monto = 0; caso.sugerido = 0; caso.oferta = ''; caso.telefono = '';
  }
  return caso;
}

// Lo que el gestor ya le mandó a esta persona, solo lo suyo (la base va igual
// cada vez y no se le puede pedir que no la repita): de sus mensajes enviados
// (misMensajes) y del último que se generó (noRepetir).
const BASE_RX = [
  /^(?:Hola, )?(?:buen[oa]s? (?:días|tardes|noches)|buen día)[^.!?]*[.!?]\s*/i,
  /(?:Mi nombre es|Le escribe su gestor)[^.]*\.\s*/,
  /(?:Su cuenta|Le escribo por su (?:cuenta|crédito)|Es por su cuenta|Como me pidió, le (?:escribo|comparto))[^.]*\.\s*/,
  /(?:El [^.]{3,40}|Ayer|Antier|La semana pasada) quedamos en un abono[^.]*\.\s*/,
  /Si ya (?:pagó|hizo su pago)[^.]*\.\s*/,
  /Si gusta, también me puede marcar[^.]*\.\s*/,
  /Mientras (?:siga el atraso|no se ponga al corriente)[^.]*\.\s*/,
];
const CIERRE_RX = /[,.]?\s*(?:quedo (?:al )?pendiente|le agradezco|se lo agradecería|muchas gracias)[^]*$/i;
// v460 · `angel`: además la base de sus mensajes (cuerpoAngelIA): el saludo
// («Hola, ¿qué tal? Buenas tardes, señor X.»), la presentación («Soy / Le
// habla / Le escribe / Mi nombre es X, (soy) gestor de cobranza de Banco
// Azteca.») y la despedida («Que tenga una excelente tarde.»): van igual en
// cada mensaje y el segundo del día salía «Ya se lo dijiste igual».
export function anterioresDesdeIA(misMensajes, noRepetir, { angel = false } = {}) {
  const textos = [];
  for (const m of String(misMensajes || '').matchAll(/^· "(.*)"$/gm)) textos.push(m[1]);
  const nr = String(noRepetir || '').match(/\n"([\s\S]*)"\s*$/);
  if (nr) textos.push(nr[1]);
  const out = [];
  for (const t of textos) {
    let libre = angel ? cuerpoAngelIA(t) : t;
    // En el cobro de Angel las peticiones y las condiciones son el cuerpo
    // que interesa comparar. Borrarlas dejaba algunos mensajes enteros en [].
    // La ruta heredada conserva su normalización anterior.
    if (!angel) for (const rx of BASE_RX) libre = libre.replace(rx, '');
    // (v477 · Y la oferta de pasar con la visita que traiga: la oferta va tal
    // cual y rota, y «Ya se lo dijiste igual» no la puede cambiar.)
    if (angel && CIERRE_V477) libre = sinVisitaV477(sinOfertasV477(libre));   // (r2: también con el día delante de «puedo»)
    libre = libre.replace(CIERRE_RX, '').trim();
    if (libre.length >= 20 && !out.includes(libre)) out.push(libre);
  }
  return out.slice(-4);
}

export const PALANCA_GESTOR_IA = 'gestor:';
export const PALANCA_CIERRE_IA = 'gestor-cierre:';
export const PALANCA_ARGUMENTO_IA = 'gestor-argumento:';

/**
 * Los prompts de este camino, con la forma que devuelve armarCobranza, o null
 * si no aplica. `gestor` viaja a la revisión (opciones.gestor → vGestor).
 */
export function armarGestorIA(entrada, { ahora, ejemplos = null, recado = null, presionChip = '' } = {}) {
  const c = casoGestorIA(entrada, { ahora, presionChip });
  if (!c) return null;
  const o = entrada.opciones || {};
  const mem = entrada.memoria || {};
  const pals = (Array.isArray(mem.palancasGastadas) ? mem.palancasGastadas : []).filter(p => typeof p === 'string');
  const evitar = pals.filter(p => p.startsWith(PALANCA_GESTOR_IA)).map(p => p.slice(PALANCA_GESTOR_IA.length));
  const evitarCierre = pals.filter(p => p.startsWith(PALANCA_CIERRE_IA)).map(p => p.slice(PALANCA_CIERRE_IA.length));
  const evitarArgumento = pals.filter(p => p.startsWith(PALANCA_ARGUMENTO_IA)).map(p => p.slice(PALANCA_ARGUMENTO_IA.length));
  const evitarPlan = planesGastados(pals);
  // v460 · `ejemplos` (de ejemplos-angel.mjs, con su interruptor): la función
  // que escoge los ejemplos de Angel para el cobro. Sin ella, la v459.
  let sel = null;
  const elegir = typeof ejemplos === 'function' ? cc => (sel = ejemplos(cc)) : null;
  const p = promptGestor(c, { gestor: String(o.nombreGestor || '').trim(), ahora, evitar, evitarCierre, evitarArgumento, evitarPlan,
                              anteriores: c.forma === 'documento' || c.forma === 'recado' ? [] : anterioresDesdeIA(mem.misMensajes, mem.noRepetir),
                              ...(elegir ? { ejemplos: elegir, anterioresAngel: anterioresDesdeIA(mem.misMensajes, mem.noRepetir, { angel: true }) } : {}),
                              ...(recado ? { recado } : {}) });
  // Las cifras que la base trae y la receta de la ficha no conoce: el teléfono
  // entero y por grupos (vCifras lee «834 160 0611» como tres), el de la firma
  // del documento y los días.
  const conGrupos = t => t ? [t, ...String(t).split(/\D+/).filter(Boolean)] : [];
  if (p.angel && sel) {
    // v460 · La forma «Angel»: la cuenta como la escribe él («#01-01-08624-
    // 0071816») va por grupos aunque numCliente venga sin guiones; el monto
    // solo en el primer mensaje (el seguimiento no lo repite).
    const CA8 = p.revision && p.revision.campanaAngel ? p.revision.campanaAngel : null;
    const cifrasExtra = [...conGrupos(sel.cuenta), ...conGrupos(c.telefono), ...(c.dias ? [String(c.dias)] : []), ...(CA8 ? CA8.cifras : [])];
    const montoEnTexto = c.sugerido > 0 ? c.sugerido : (sel.tipo === 'primer' && c.monto > 0 ? c.monto : 0);
    return {
      systemPrompt: p.system, userPrompt: p.user,
      palancas: [sel.palanca, ...(CIERRE_V477 && sel.cierre && sel.cierre.palanca ? [PALANCA_CIERRE_V477 + sel.cierre.palanca] : []),
                 ...(CA8 && CA8.palanca ? [PALANCA_CAMPANA_V478 + CA8.palanca] : []),
                 ...(p.argumento ? [PALANCA_ARGUMENTO_IA + p.argumento] : []),
                 ...(p.gestion ? [PALANCA_GESTION + [...evitarPlan, p.gestion].slice(-3).join('.')] : [])],
      gestor: { v: 3, forma: 'angel', angulo: 'angel', fijas: [], cierre: '', clave: '', claveFlags: '', claveTxt: '', tipo: c.tipo,
                tipoAngel: sel.tipo, ejemplos: sel.ids.slice(), nombreSaludo: sel.nombre || '', planGestion: p.gestion || '',
                ...p.revision, montoEnTexto, cifrasExtra, ...(p.cuando ? { cuando: p.cuando } : {}),
                ...(c.lectura && c.lectura.cats.length ? { notaLeida: { categorias: c.lectura.cats, cambios: c.lectura.diag, sinLeer: c.lectura.resto } } : {}) },
    };
  }
  if (p.recadoAngel && recado) {
    // v460 · El recado con los ejemplos de Angel: sus palancas son las del plan
    // ('recado:' por cada ejemplo y 'recado-ya:'), sin ángulo ni cierre; la
    // revisión, sin fijas, cierre ni clave, con las reglas de verificarRecado
    // y las de Angel como exigir/prohibir (v 3: vGestor las aplica como en la
    // v 2 y vGestorCopia avisa si copia un ejemplo).
    return {
      systemPrompt: p.system, userPrompt: p.user,
      palancas: recado.palancas.slice(),
      gestor: { v: 3, forma: 'recado', angulo: 'ejemplos', fijas: [], cierre: '', clave: '', claveFlags: '', claveTxt: '', tipo: c.tipo,
                ...p.revision, ejemplos: recado.ejemplos.map(e => e.id), modoRecado: recado.modo, largoRecado: recado.largo,
                montoEnTexto: 0, cifrasExtra: [] },
    };
  }
  const cifrasExtra = [...conGrupos(c.telefono), ...(c.forma === 'documento' ? conGrupos(c.firmaTel) : []),
                       ...(c.dias && (c.forma === 'cobro' || c.forma === 'documento') ? [String(c.dias)] : [])];
  // (La hora de la nota, «a las 5», no entra aquí: vCifras no cuenta números de
  // uno o dos dígitos, y meterla encendía permitirCifras y apagaba la revisión
  // de «mensaje SIN cifras».)
  // La cifra que el mensaje sí lleva (para la revisión de «monto usado»).
  const montoEnTexto = c.sugerido > 0 ? c.sugerido : (c.forma !== 'comprobante' && c.forma !== 'recado' && c.monto > 0 ? c.monto : 0);
  return {
    systemPrompt: p.system, userPrompt: p.user,
    palancas: [PALANCA_GESTOR_IA + p.angulo, ...(p.cierreId ? [PALANCA_CIERRE_IA + p.cierreId] : []), ...(p.argumento ? [PALANCA_ARGUMENTO_IA + p.argumento] : [])],
    gestor: { v: 2, forma: c.forma, angulo: p.angulo, fijas: p.fijas, cierre: p.cierre,
              clave: p.clave ? p.clave.source : '', claveFlags: p.clave ? p.clave.flags : '', claveTxt: p.claveTxt, tipo: c.tipo,
              ...p.revision, ...(p.firma ? { firma: p.firma } : {}),
              montoEnTexto, cifrasExtra, ...(p.cuando ? { cuando: p.cuando } : {}),
              // v431: lo que la nota cambió (para las pruebas y el diagnóstico).
              ...(c.lectura && c.lectura.cats.length ? { notaLeida: { categorias: c.lectura.cats, cambios: c.lectura.diag, sinLeer: c.lectura.resto } } : {}) },
  };
}

