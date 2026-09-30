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

// Ronda 6: en la 5 las tres medidas le parecieron «idénticas» y «con la
// misma estructura», y «el gracias al final no concuerda». Ahora cada
// opción es una FORMA DISTINTA DE PEDIR EL ABONO (lo que hace un gestor
// para negociar), y todas terminan en la pregunta:
//   visita    fijar la hora de la visita de hoy
//   conserva  por qué le conviene (CLAUDE.md §11: poco atraso → lo que
//             conserva; al que le cuesta pagar → cada abono baja el atraso)
//   apoyo     que diga con cuánto puede hoy, aunque no complete
// Primero se probó dejar que el modelo escribiera esa parte con sus
// palabras: inventó intereses y cargos, contó su ruta («ando por su
// colonia»), dijo «que me dé», «ponernos al corriente» y «Andoy». Por eso
// las frases van escritas aquí y el modelo solo las ajusta, como en la 4 y la 5.
//
// Ronda 7: en la 6 votó dos casos, «Ninguno» los dos: «la entrada no es
// como la pedí» (escogió «Hola, buenas noches, señor Francisco.»: primer
// nombre y sin «¿cómo está?»), «ya no Controla Mx, gestor de cobranza de
// Banco Azteca», «decir “en la cobranza” es muy extraño» y «¿ayudarle a
// ponerse al corriente? ¿cómo la ayudas?». La entrada y la presentación
// van ahora exactas como las pidió y las tres formas usan su frase del
// monto; solo cambia la forma de pedir.
//
// Controla Mx: las disposiciones de la CONDUSEF para despachos de cobranza
// (DOF 07-oct-2014, disposición cuarta, fracción II: «Indicar al Deudor, en
// el primer contacto que establezcan…») piden el nombre del despacho EN EL
// PRIMER CONTACTO. Estos casos son clientes que ya conoce; el primer
// mensaje a un cliente nuevo tiene que seguir nombrando a Controla Mx.
export const ENFOQUES = ['visita', 'conserva', 'apoyo'];

export function promptEnfoque(c, { gestor, ahora, enfoque } = {}) {
  if (!ENFOQUES.includes(enfoque)) throw new Error('enfoque desconocido: ' + enfoque);
  const { hora } = ahoraLocal(ahora);
  const saludo = hora < 12 ? 'buenos días' : hora < 19 ? 'buenas tardes' : 'buenas noches';
  const trato = c.trato ? `${c.trato} ${c.saludo}` : c.saludo;
  const Saludo = saludo[0].toUpperCase() + saludo.slice(1);
  const lo = /^señor(a|ita)$/.test(c.trato || '') ? 'la' : 'lo';
  const cuenta = `(${c.numCliente})`, atraso = dinero(c.monto);
  const seguimiento = c.situacion === 'seguimiento';
  const noPuede = c.tipo === 'noPuede';

  const piezas = [{
    normal: `Hola, ${saludo}, ${trato}.`,
    noPuede: `Hola, ${saludo}, ${trato}.`,
    noContesta: `${Saludo}, ${trato}, le escribo otra vez por su crédito de Banco Azteca.`,
    molesto: `${Saludo}, ${trato}, disculpe la molestia.`,
  }[c.tipo]];
  piezas.push(`Mi nombre es ${gestor}, gestor de cobranza de Banco Azteca.`);
  piezas.push(`Su cuenta ${cuenta} tiene un atraso de ${atraso}.`);

  if (enfoque === 'visita') {
    const paso = noPuede ? 'hoy paso por su domicilio a recibirle lo que pueda abonar' : 'hoy paso por su domicilio a recibirle su abono';
    piezas.push(seguimiento ? `Si ya pagó, me manda su comprobante por favor; si no, ${paso}.` : paso[0].toUpperCase() + paso.slice(1) + '.');
    piezas.push(`¿A qué hora ${lo} puedo encontrar?`);
  } else if (enfoque === 'conserva') {
    piezas.push(noPuede ? 'Cada abono le va bajando el atraso, aunque sea poco a poco.'
      : 'Estar al corriente le ayuda a cuidar su buen historial con Banco Azteca.');
    piezas.push(seguimiento ? 'Si ya pagó, me manda su comprobante por favor; si no, ¿hoy puedo pasar por su abono?' : '¿Hoy puedo pasar por su abono?');
  } else {
    piezas.push(seguimiento ? 'Si ya pagó, me manda su comprobante por favor; si no, aunque no esté completo, con lo que pueda abonar hoy ya va avanzando.'
      : 'No se preocupe si no está completo; con lo que pueda abonar hoy ya va avanzando.');
    piezas.push('¿Con cuánto me puede apoyar hoy?');
  }

  const system = `Eres ${gestor}, gestor de cobranza en campo en Ciudad Victoria. Vas a mandarle un WhatsApp a un cliente de Banco Azteca desde tu teléfono.

Estas son TUS frases, en tus palabras. El mensaje sale de ellas, en este orden:
${piezas.map(p => '- ' + p).join('\n')}

- Úsalas casi tal cual. Solo puedes cambiar alguna palabra para que se lea natural con este cliente; no agregues ideas, razones, explicaciones ni frases de más.
- El trato (señor, señora, señorita), el nombre del cliente, el número entre paréntesis y el monto van exactamente como están.
- Termina con la pregunta: nada de «gracias» ni despedida después.
- Todo en un solo párrafo, sin emojis ni firma.

Responde solo con el texto del mensaje.`;
  return { system, user: 'Escribe el mensaje.' };
}
