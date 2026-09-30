// Prototipo del prompt v3 (PLAN-MENSAJES.md), FUERA de producción: solo lo
// usa herramientas/comparar-prompts.mjs. Corto, en el español de un
// gestor, con UN objetivo: que hoy entre un abono, aunque sea parcial.
// La situación (qué sabes de su pago) y el tipo de cliente (normal, no
// contesta, no puede, le molesta) mandan; el trato y una razón sencilla
// para abonar hoy le dan la mano del gestor. Los pools DESCRIBEN el
// movimiento, nunca traen la frase escrita (frases-dictadas).

const ZONA = 'America/Monterrey';
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

function ahoraLocal(ahora = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: ZONA, hour: 'numeric', hourCycle: 'h23', weekday: 'short' })
    .formatToParts(ahora).map(x => [x.type, x.value]));
  const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  return { hora: Number(p.hour), dia: DIAS[dow] };
}

const dinero = n => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
// Sorteo estable por caso (mismo caso, misma tirada), para comparar parejo.
function tirar(lista, semilla) {
  let h = 2166136261;
  for (const ch of String(semilla)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return lista[Math.abs(h) % lista.length];
}

const SITUACION = {
  visita: (c, hoy) => ({
    texto: `Hoy es ${hoy.dia} y hoy pasas por su colonia. Su pago no ha entrado, eso lo sabes con seguridad: no se lo preguntes.`,
    peticion: 'una pregunta, con tus propias palabras, para que te diga a qué hora puedes pasar hoy por su abono',
  }),
  seguimiento: (c, hoy) => ({
    texto: `Hoy es ${hoy.dia}. Su día de pago fue el ${String(c.diaPago || '').toLowerCase()} y no sabes si ya pagó, así que no lo des por hecho.`,
    peticion: 'una pregunta, con tus propias palabras, fácil de contestar: si ya pudo pagar o, si no, a qué hora pasas hoy por su abono',
  }),
};

// La razón para abonar hoy: UNA, dicha con sus palabras. Por tipo de cliente.
const RAZONES = {
  normal: [
    'que con el abono de hoy su cuenta se queda al corriente, sin nada pendiente para la próxima semana',
    'que tú pasas por él a su casa y no tiene que ir a ningún lado ni hacer fila',
  ],
  noContesta: [
    'que tú pasas por él a su casa, sin que tenga que moverse',
    'que con una respuesta corta basta para que pases hoy',
  ],
  noPuede: [
    'que aunque no sea completo, lo que abone hoy ya cuenta y le baja lo que trae pendiente',
    'que no tiene que juntar todo: con una parte hoy ya va avanzando',
    'que tú pasas por lo que tenga hoy, sea lo que sea',
  ],
  molesto: [
    'que tú te encargas de pasar por él y así no le quitas más tiempo',
    'que con que te diga la hora, tú pasas y listo',
  ],
};

const CLIENTE = {
  normal: { texto: 'Normalmente contesta. Escríbele natural, como a alguien de tu ruta con quien te llevas bien.', frases: '4 a 5' },
  noContesta: { texto: 'No ha contestado tus últimos mensajes. Este va más corto y fácil de contestar. No le reclames que no contesta ni menciones tus otros mensajes.', frases: '3' },
  noPuede: { texto: 'Le ha costado pagar y trae atraso. No lo juzgues ni le supongas problemas que no te ha contado. Háblale con paciencia y bájale la barrera: si hoy no puede todo, una parte también sirve.', frases: '4 a 5' },
  molesto: { texto: 'Le molesta que lo busquen para cobrarle. Sé breve y muy respetuoso, sin insistir ni repetir, y deja que él diga la hora.', frases: '3' },
};

// Cómo entra la identificación: movimientos, no frases.
const ENTRADAS = [
  'el saludo, y en la frase siguiente quién eres',
  'el saludo seguido, en la misma frase, de quién eres',
  'el saludo, una frase corta de trato (desearle buen día o preguntarle cómo está), y luego quién eres',
];

export function promptV3(c, { gestor, ahora } = {}) {
  const hoy = ahoraLocal(ahora);
  const saludo = hoy.hora < 12 ? 'Buenos días' : hoy.hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  const trato = c.trato ? `${c.trato} ${c.saludo}` : c.saludo;
  const sit = SITUACION[c.situacion](c, hoy);
  const cli = CLIENTE[c.tipo];
  const razon = tirar(RAZONES[c.tipo], c.id + 'r');
  const entrada = c.tipo === 'normal' || c.tipo === 'noPuede' ? tirar(ENTRADAS, c.id + 'e') : ENTRADAS[0];
  const system = `Eres ${gestor}, gestor de cobranza de Controla Mx. Cobras en campo, en Ciudad Victoria, créditos de Banco Azteca. Vas a escribirle un WhatsApp a un cliente desde tu teléfono.

Escribe como un gestor de verdad le escribe a un cliente de su ruta: de usted, amable, con respeto y con palabras sencillas de todos los días. Que se sienta que lo buscas a él, no que le cobras. Nada de lenguaje de oficina, de banco ni de centro de llamadas.

QUÉ BUSCAS
Que hoy te dé un abono. Si no puede completo, una parte también está bien: cualquier cantidad hoy es mejor que nada. No lo presiones ni lo regañes: házselo fácil.

HOY
${sit.texto}

ESTE CLIENTE
${cli.texto}

EL MENSAJE
- Empieza con "${saludo}, ${trato}". Abre con ${entrada}: ${gestor}, de Controla Mx, por su crédito de Banco Azteca, con su número de cliente entre paréntesis tal cual: (${c.numCliente}).
- Menciona su pago requerido, ${dinero(c.monto)}, tal cual y en su propia frase, como dato.
- Dale una razón sencilla para darlo hoy, con tus palabras: ${razon}.
- Termina con ${sit.peticion}. Va entre signos de interrogación, es lo único que le pides y es lo último del mensaje. No copies las palabras de estas instrucciones.
- Un solo párrafo de ${cli.frases} frases, cortas y de distinta medida.

NUNCA
- Amenazas ni consecuencias: buró, intereses, abogados, la visita como castigo.
- Descuentos, planes u otras formas de pago: eso solo lo autoriza el banco.
- Mencionar familiares, referencias o su trabajo.
- Firma, emojis o despedidas de carta.

Responde solo con el texto del mensaje.`;
  return { system, user: 'Escribe el mensaje.' };
}
