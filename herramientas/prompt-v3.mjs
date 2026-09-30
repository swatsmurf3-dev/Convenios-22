// Prototipo del prompt v3 (PLAN-MENSAJES.md), FUERA de producción: solo lo
// usa herramientas/comparar-prompts.mjs.
//
// Ronda 4: armado con las FRASES QUE ANGEL ESCOGIÓ en la ronda 3 (por
// piezas). El modelo las usa casi tal cual y solo las ajusta al cliente;
// no agrega ideas. Sin razón para abonar (no escogió ninguna), con
// despedida corta (sí la escogió), el monto como «atraso» (tachó
// «requerido») y el número de cliente dentro de la frase del monto.
//
// Ronda 5: en la 4 casi todo fue «Muy corto» y «Le falta trato» (también
// al que le molesta), así que el mismo mensaje sale en tres medidas.
// Angel escoge a ciegas cuál mandaría.

const ZONA = 'America/Monterrey';

function ahoraLocal(ahora = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: ZONA, hour: 'numeric', hourCycle: 'h23' })
    .formatToParts(ahora).map(x => [x.type, x.value]));
  return { hora: Number(p.hour) };
}

const dinero = n => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

export function promptV3(c, { gestor, ahora, nivel = 'corto' } = {}) {
  const { hora } = ahoraLocal(ahora);
  const saludo = hora < 12 ? 'buenos días' : hora < 19 ? 'buenas tardes' : 'buenas noches';
  const buen = hora < 12 ? 'buen día' : hora < 19 ? 'buena tarde' : 'buena noche';
  const trato = c.trato ? `${c.trato} ${c.saludo}` : c.saludo;
  const Saludo = saludo[0].toUpperCase() + saludo.slice(1);

  // Las piezas de Angel, por situación y tipo de cliente.
  const apertura = {
    normal: `Hola, ${saludo}, ${trato}.`,
    noPuede: `Hola, ${saludo}, ${trato}.`,
    noContesta: `${Saludo}, ${trato}, le escribo otra vez por su crédito de Banco Azteca.`,
    molesto: `${Saludo}, ${trato}, disculpe la molestia.`,
  }[c.tipo];
  const presentarse = `Mi nombre es ${gestor}, trabajo con Controla Mx en la cobranza de Banco Azteca.`;
  const monto = `Su cuenta (${c.numCliente}) tiene un atraso de ${dinero(c.monto)}.`;
  const noPuede = 'No se preocupe si no está completo, lo que pueda hoy.';
  const cierre = c.tipo === 'molesto' ? '¿Hoy puedo pasar por su abono?'
    : c.situacion === 'seguimiento' ? 'Si ya pagó, me manda su comprobante por favor; si no, ¿paso hoy por su abono?'
    : 'Quedo al pendiente de su respuesta para pasar hoy.';
  const despedida = c.tipo === 'molesto' ? '' : `Gracias, que tenga ${buen}.`;

  // Ronda 5: el mismo mensaje en tres medidas, siempre con sus frases.
  //   corto       lo de la ronda 4
  //   trato       + «¿cómo está?» tras el saludo, «con gusto» en el cierre
  //               y una despedida más cálida
  //   tratoRazon  + una razón sencilla para abonar hoy, tras el monto
  const conTrato = nivel !== 'corto';
  // «Espero que se encuentre bien» lo caza el guardrail como fórmula de plantilla: va «¿cómo está?».
  // Al que le molesta no se le pregunta cómo está: ya lleva «disculpe la molestia».
  const inicio = !conTrato || c.tipo === 'molesto' ? apertura
    : c.tipo === 'noContesta' ? `${Saludo}, ${trato}, ¿cómo está? Le escribo otra vez por su crédito de Banco Azteca.`
    : apertura.replace(/\.$/, ', ¿cómo está?');
  // La razón va justo después del monto: «ese pago» es el atraso que acaba de leer.
  const razon = nivel !== 'tratoRazon' ? ''
    : c.tipo === 'noPuede' ? 'Cada abono le ayuda a ir poniéndose al corriente.'
    : 'Con ese pago queda al corriente y sin pendientes.';

  const piezas = [inicio];
  if (c.tipo !== 'noContesta') piezas.push(presentarse);
  else piezas.push(`Mi nombre es ${gestor}, de Controla Mx.`);
  piezas.push(monto);
  if (razon) piezas.push(razon);
  if (c.tipo === 'noPuede') piezas.push(noPuede);
  // Con trato, el cierre lleva el «con gusto» dentro, no como frase suelta.
  piezas.push(!conTrato ? cierre
    : c.tipo === 'molesto' ? 'Si hoy puede, con gusto paso por su abono; usted me dice a qué hora.'
    : c.situacion === 'seguimiento' ? 'Si ya pagó, me manda su comprobante por favor; si no, con gusto paso hoy por su abono.'
    : 'Con gusto paso hoy a recibir su abono; quedo al pendiente de su respuesta.');
  if (conTrato) piezas.push(`Se lo agradezco mucho, que tenga ${buen}.`);
  else if (despedida) piezas.push(despedida);

  const system = `Eres ${gestor}, gestor de cobranza en campo en Ciudad Victoria. Vas a mandarle un WhatsApp a un cliente de Banco Azteca desde tu teléfono.

Estas son TUS frases, en tus palabras. El mensaje sale de ellas, en este orden:
${piezas.map(p => '- ' + p).join('\n')}

- Úsalas casi tal cual. Solo puedes cambiar alguna palabra para que se lea natural con este cliente; no agregues ideas, razones, explicaciones ni frases de más.
- El trato (señor, señora, señorita), el nombre del cliente, el número entre paréntesis y el monto van exactamente como están.
- Todo en un solo párrafo, sin emojis ni firma.

Responde solo con el texto del mensaje.`;
  return { system, user: 'Escribe el mensaje.' };
}
