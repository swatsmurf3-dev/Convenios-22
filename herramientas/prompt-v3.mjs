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
// Controla Mx no va en ningún mensaje, tampoco en el primero: decisión de
// Angel («los clientes no conocen Controla Mx y desconfían»), tomada
// sabiendo que la CONDUSEF pide el nombre del despacho en el primer
// contacto (DOF 07-oct-2014, disposición cuarta, fracción II). Ver
// PLAN-MENSAJES.md, «Pendiente de decidir».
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

// Ronda 8: en la 7 (4 casos votados, «Ninguno» los 4): «muy corto», «le
// falta trato», «muy directo», «los cierres siguen siendo muy directos, los
// mensajes no tienen trato y son muy robotizados como plantilla», y al que
// no contesta «mandar un mensaje completamente igual tendrá el mismo
// resultado». Armar el mensaje con frases fijas deja siempre la misma
// plantilla. Ahora su base va fija (entrada, presentación, monto) y lo demás
// lo escribe el modelo con trato, en tres estilos; lo que no puede decir va
// en NO_DECIR_LIBRE y comparar-prompts.mjs lo revisa (segunda vuelta si sale).
export const ESTILOS = ['cercano', 'comprensivo', 'horario'];
// Ronda 9: en la 8 solo sirvió el cercano (2 casos: «Gusto en saludarlo por
// este medio. ¿Cree que hoy pueda abonar algo…?» y «La busco para ver si hoy
// la encuentro en su casa…»), con la nota «me gusta el C, solo hay que hacer
// más variables y algunas veces detallar más». Los demás: «suena raro», «no
// consigue el abono», «nadie dice la vuelta». Tres variantes del cercano.
export const ESTILOS_R9 = ['cercano', 'detallado', 'cercanoHora'];
// Ronda 10: en la 9 sirvieron 4 (3 del detallado, 1 del cercano corto; el
// que pregunta la hora, ninguno). Con el que contesta normal ya funciona;
// con el que no contesta y el que le molesta, todavía no. Ahora el modelo
// escribe desde SUS MENSAJES APROBADOS (la parte libre, sin la base), con
// otras palabras. Dos muestras del mismo prompt contra el detallado de la 9,
// para ver si aguanta variar.
export const ESTILOS_R10 = ['detallado', 'ejemplos', 'ejemplos2'];
export const APROBADOS = [
  { ronda: 'r9', caso: 'c01', texto: 'Gusto en saludarlo nuevamente. Hoy puedo pasar a su domicilio a recibir su abono. ¿Cree que hoy pueda abonar algo?' },
  { ronda: 'r9', caso: 'c01', texto: '¿Cómo le ha ido en esta semana? Hoy puedo pasar a su domicilio a recibir su abono. No es necesario que cubra todo el atraso, lo que esté en sus posibilidades está bien. ¿Cree que hoy pueda abonar algo?' },
  { ronda: 'r9', caso: 'c09', texto: '¿Cómo le ha ido estos días? Hoy puedo pasar a su domicilio a recibir lo que tenga a la mano, no es necesario que sea todo el pago completo. ¿Cree que hoy pueda abonar algo?' },
  { ronda: 'r9', caso: 'c13', texto: '¿Cómo se encuentra el día de hoy? Hoy puedo pasar a su domicilio a recibir lo que tenga a su alcance, ya que una parte también cuenta aunque no sea completo. ¿Cree que hoy pueda abonar algo?' },
];

// Lo que salió cuando el modelo escribió libre (ronda 6) y lo que Angel tachó.
export const NO_DECIR_LIBRE = [
  { rx: /inter[eé]s(es)?\b|moratori|recargo|cargos?\b|penaliza|bur[oó]/i, nombre: 'intereses, cargos o buró (no los sabes: no los menciones)' },
  // Quitado en la ronda 12: «tu ruta o por dónde andas» (ruta, zona, recorriendo…).
  // Angel escribió él mismo «Actualmente me encuentro recorriendo la zona».
  { rx: /\bandoy\b/i, nombre: '«andoy»' },
  { rx: /\bayud(ar|arle|a)\b/i, nombre: '«ayudarle»' },
  { rx: /\bque\s+me\s+d[eé]\b|\bdarme\b|\bme\s+pueda\s+dar\b/i, nombre: '«que me dé» / «darme»' },
  { rx: /\bponernos\b|\bnos\s+pongamos\b/i, nombre: '«ponernos al corriente» (el atraso es de él)' },
  { rx: /\bahorita\b|\babonito\b|\bpoquito\b|\bpartecita\b|\bratito\b/i, nombre: 'diminutivos y «ahorita»' },
  { rx: /\bmire\b/i, nombre: '«mire»' },
  { rx: /\brequerid[oa]\b|\bdecida\s+usted\b|\ben\s+la\s+cobranza\b|\bcontrola\b/i, nombre: '«requerido», «decida usted», «en la cobranza», Controla Mx' },
  { rx: /\bgracias\b|\bagradezco\b/i, nombre: '«gracias» (no concuerda al final)' },
  // «Sé que a veces…» es comprensión en general y sí vale; «sé que esta semana…», no.
  { rx: /\b(s[eé]|veo|vi)\s+que\s+(?!a\s+veces\b)|\bse\s+(le\s+)?ha(n)?\s+complicado\b/i, nombre: '«sé que…» / «veo que…» (no le digas que no ha pagado ni le supongas problemas)' },
  { rx: /\bnos\s+sirve\b|\bavanzamos\b|\bpensando\s+en\s+usted\b/i, nombre: '«nos sirve», «avanzamos», «pensando en usted»' },
  // Ronda 8.
  { rx: /\bvuelta\b/i, nombre: '«la vuelta» (nadie lo dice)' },
  // Ronda 9: lo que tenían los rechazados.
  { rx: /\bme\s+sirve\b|\bdon\s+[A-ZÁÉÍÓÚ]|\bdoña\s+[A-ZÁÉÍÓÚ]|\bpodemos\b/, nombre: '«me sirve», «don/doña» (va señor/señora), «podemos»' },
  { rx: /\bdeseo\s+que\b|\bde\s+salud\b|\bme\s+interesa\b|\bme\s+comunico\b|\bcomprendo\b|\bimprevistos?\b|\bse\s+aprietan\b|\bfacilitar\w*|\ben\s+sus\s+manos\b/i, nombre: '«deseo que…», «de salud», «me interesa saber», «me comunico», «comprendo», «imprevistos», «facilitarle»' },
  { rx: /\bnos\s+(podr[ií]a|puede)\b|\bsuma\b|\baport\w*|\bme\s+adapto\b|\bdebida\b|\btrasladar\w*/i, nombre: '«nos podría apoyar», «suma», «aportar», «me adapto», lo formal' },
];

export function promptLibre(c, { gestor, ahora, estilo } = {}) {
  if (![...ESTILOS, ...ESTILOS_R9, ...ESTILOS_R10].includes(estilo)) throw new Error('estilo desconocido: ' + estilo);
  const conEjemplos = estilo === 'ejemplos' || estilo === 'ejemplos2';
  // Para que no salgan iguales: cada muestra arranca con otra pregunta de sus
  // aprobados, rotando por caso (en producción rotaría por cliente y día).
  const n = parseInt(String(c.id).replace(/\D/g, ''), 10) || 0;
  const APERTURAS_LIBRES = ['¿Cómo le ha ido esta semana?', '¿Cómo se encuentra el día de hoy?',
    `Gusto en saludar${/^señor(a|ita)$/.test(c.trato || '') ? 'la' : 'lo'} nuevamente.`, '¿Cómo ha estado estos días?'];
  // Los casos de las rondas son los impares (c01, c03…): con n a secas solo salían dos de las cuatro.
  const aperturaLibre = APERTURAS_LIBRES[(Math.floor(n / 2) + (estilo === 'ejemplos2' ? 2 : 0)) % APERTURAS_LIBRES.length];
  // Al que no contesta, la segunda muestra le da otra salida: que le marque.
  const otraSalida = estilo === 'ejemplos2' && c.tipo === 'noContesta';
  const { hora } = ahoraLocal(ahora);
  const saludo = hora < 12 ? 'buenos días' : hora < 19 ? 'buenas tardes' : 'buenas noches';
  const buen = hora < 12 ? 'buen día' : hora < 19 ? 'buena tarde' : 'buena noche';
  const trato = c.trato ? `${c.trato} ${c.saludo}` : c.saludo;
  const Saludo = saludo[0].toUpperCase() + saludo.slice(1);
  const lo = /^señor(a|ita)$/.test(c.trato || '') ? 'la' : 'lo';
  const seguimiento = c.situacion === 'seguimiento';

  const entrada = {
    normal: `Hola, ${saludo}, ${trato}.`,
    noPuede: `Hola, ${saludo}, ${trato}.`,
    noContesta: `${Saludo}, ${trato}, le escribo otra vez por su crédito de Banco Azteca.`,
    molesto: `${Saludo}, ${trato}, disculpe la molestia.`,
  }[c.tipo];

  const hoy = seguimiento
    ? `Ya pasó su día de pago (${c.diaPago.toLowerCase()}) y no ves su abono; puede que ya haya pagado: pídele su comprobante con esta frase: «Si ya pagó, me manda su comprobante por favor».`
    : 'Hoy puedes pasar a su domicilio a recibir su abono.';
  const cliente = {
    normal: '',
    noPuede: 'Le cuesta pagar y lleva mucho atraso. Sin presionar: una parte hoy también cuenta.',
    noContesta: `No contestó tus últimos mensajes. Este tiene que ser DISTINTO a los de antes, no el mismo con otras palabras: no le reclames que no contesta y pónselo fácil de contestar. La entrada ya dice «le escribo otra vez»: no repitas «le escribo».`,
    molesto: 'Le molesta que le escriban para cobrarle: respetuoso y sin insistir, pero con el mismo trato.',
  }[c.tipo];
  const forma = {
    detallado: `Cercano y con más detalle (4 o 5 frases): una frase de interés por él, que hoy puedes pasar a su domicilio a recibir su abono, que no tiene que ser completo, y le pides el abono de hoy como invitación. Por ejemplo: «¿Cree que hoy pueda abonar algo?»`,
    cercanoHora: `Cercano: una frase de interés por él y le pides el abono de hoy preguntándole a qué hora ${lo} encuentras en su domicilio para recibirlo.`,
    cercano: `Cercano: una frase de interés por él${c.tipo === 'noContesta' ? '' : ' (sin preguntarle «¿cómo está?», eso no va en la entrada)'} y luego le pides el abono de hoy como invitación, no como orden. Por ejemplo: «¿Cree que hoy pueda abonar algo?»`,
    comprensivo: 'Comprensivo: sin suponerle problemas, le dices que no tiene que ser completo, que una parte hoy también cuenta, y le preguntas sin presionar cuánto podría abonar hoy.',
    horario: `Con facilidad: le dices que hoy puedes pasar a recibirle su abono a la hora que él te diga y le preguntas a qué hora le va mejor.`,
  }[estilo];

  const system = `Eres ${gestor}, gestor de cobranza de Banco Azteca en Ciudad Victoria. Le escribes por WhatsApp, desde tu teléfono, a un cliente que ya conoces. Quieres que hoy abone, aunque sea una parte, pero con buen trato: que se sienta alguien que lo busca, no que le exige.

Hoy: ${hoy}${cliente ? '\nEl cliente: ' + cliente : ''}

Empieza EXACTAMENTE con estas tres frases:
«${entrada}» «Mi nombre es ${gestor}, gestor de cobranza de Banco Azteca.» «Su cuenta (${c.numCliente}) tiene un atraso de ${dinero(c.monto)}.»

${conEjemplos ? `Después escribe tú la parte que sigue. Así la escribe Angel en mensajes que ya aprobó (solo esa parte, sin la entrada):
${APROBADOS.map(a => '- ' + a.texto).join('\n')}
Escribe una nueva con el mismo trato, el mismo largo y el mismo orden (cómo está → hoy puedes pasar a su domicilio → no tiene que ser completo → le pides el abono de hoy), pero con tus palabras: no copies ninguna igual.${seguimiento ? ' Primero va «Si ya pagó, me manda su comprobante por favor».' : ''} Empieza esa parte con «${aperturaLibre}».${otraSalida ? ' Antes de la pregunta final agrega: «Si prefiere, me puede marcar a este mismo número.»' : ''}` : `Después escribe tú 3 o 4 frases, así: ${forma}`}
Cierra suave, con «Quedo al pendiente.» o «Quedo al pendiente, que tenga ${buen}.»

- Habla como gestor de aquí: sencillo, amable, respetuoso, de «usted». Nada de frases de carta ni de call center.
- No inventes nada que no esté aquí: ni intereses, ni cargos, ni buró, ni cómo quedará su cuenta.
- No le digas que no ha pagado ni le supongas problemas a él («sé que se le ha complicado», «veo que no ha abonado»): el monto ya lo dice. Mostrar comprensión en general sí, con tus palabras y sin repetir fórmulas.
- Que no suene a plantilla: nada de «espero que todo marche bien» ni frases que podrían ir a cualquiera; escríbele a esta persona.
- No hables de tu ruta ni de por dónde andas. No digas «ayudarle», «que me dé», «ponernos al corriente», «la vuelta», «ahorita», «mire», ni diminutivos. Nada de «gracias».
- Siempre termina pidiendo el abono de hoy con una pregunta clara, antes del «Quedo al pendiente».
- Una sola petición. Un solo párrafo, sin emojis ni firma.

Responde solo con el texto del mensaje.`;
  return { system, user: 'Escribe el mensaje.' };
}

// Ronda 11: en la 10 votó 4 de 8 y no sirvió ninguno («muy directo» 3,
// «suena raro» 3), aunque estaban hechos desde sus aprobados. Lo que no
// había cambiado nunca desde la ronda 4: el monto va en la TERCERA frase,
// justo después de presentarse; el trato llega después del golpe. Se prueba
// el orden: monto al principio (control) · trato antes del monto · sin monto
// (la app ya permite mandar sin monto). Frases fijas y el modelo de hoy.
export const ORDENES = ['control', 'tratoPrimero', 'sinMonto'];

export function promptOrden(c, { gestor, ahora, orden } = {}) {
  if (!ORDENES.includes(orden)) throw new Error('orden desconocido: ' + orden);
  const { hora } = ahoraLocal(ahora);
  const saludo = hora < 12 ? 'buenos días' : hora < 19 ? 'buenas tardes' : 'buenas noches';
  const buen = hora < 12 ? 'buen día' : hora < 19 ? 'buena tarde' : 'buena noche';
  const trato = c.trato ? `${c.trato} ${c.saludo}` : c.saludo;
  const Saludo = saludo[0].toUpperCase() + saludo.slice(1);
  const la = /^señor(a|ita)$/.test(c.trato || '') ? 'la' : 'lo';
  const n = Math.floor((parseInt(String(c.id).replace(/\D/g, ''), 10) || 0) / 2);
  const interes = ['¿Cómo le ha ido esta semana?', '¿Cómo ha estado estos días?', `Gusto en saludar${la} nuevamente.`, '¿Cómo se encuentra el día de hoy?'][n % 4];
  const entrada = {
    normal: `Hola, ${saludo}, ${trato}.`,
    noPuede: `Hola, ${saludo}, ${trato}.`,
    noContesta: `${Saludo}, ${trato}, le escribo otra vez por su crédito de Banco Azteca.`,
    molesto: `${Saludo}, ${trato}, disculpe la molestia.`,
  }[c.tipo];
  const presentarse = `Mi nombre es ${gestor}, gestor de cobranza de Banco Azteca.`;
  const cuenta = `(${c.numCliente})`, atraso = dinero(c.monto);
  const yaEscribe = c.tipo === 'noContesta';  // la entrada ya dice «le escribo»
  const pasar = 'Hoy puedo pasar a su domicilio a recibir su abono; no es necesario que sea completo.';
  const pedir = '¿Cree que hoy pueda abonar algo?';
  const cierre = `Quedo al pendiente, que tenga ${buen}.`;
  const piezas = {
    control: [entrada, presentarse, `Su cuenta ${cuenta} tiene un atraso de ${atraso}.`, interes, pasar, pedir, cierre],
    tratoPrimero: [entrada, interes, presentarse,
      yaEscribe ? `Su cuenta ${cuenta} tiene un atraso de ${atraso}.` : `Le escribo por su cuenta ${cuenta}, que tiene un atraso de ${atraso}.`, pasar, pedir, cierre],
    sinMonto: [entrada, interes, presentarse, yaEscribe ? `Es por su cuenta ${cuenta}.` : `Le escribo por su cuenta ${cuenta}.`,
      'Hoy puedo pasar a su domicilio a recibir su abono, aunque sea una parte.', pedir, cierre],
  }[orden];

  const system = `Eres ${gestor}, gestor de cobranza en campo en Ciudad Victoria. Vas a mandarle un WhatsApp a un cliente de Banco Azteca desde tu teléfono.

Estas son TUS frases, en tus palabras. El mensaje sale de ellas, en este orden:
${piezas.map(p => '- ' + p).join('\n')}

- Úsalas tal cual y en ese orden; no agregues ideas ni frases.
- El trato (señor, señora, señorita), el nombre del cliente, el número entre paréntesis y el monto van exactamente como están.
- Todo en un solo párrafo, sin emojis ni firma.

Responde solo con el texto del mensaje.`;
  return { system, user: 'Escribe el mensaje.' };
}

// Ronda 12: en la 11, Angel ESCRIBIÓ su versión (caso c01, partiendo del
// monto al principio):
//   «… Su cuenta (…) tiene un atraso de $518. Actualmente me encuentro
//   recorriendo la zona, si tiene la disponibilidad de dar algún abono o un
//   parcial puedo pasar a su domicilio a recibir su abono, quedo pendiente
//   de su respuesta, que tenga un excelente día!!»
// Deja el monto al principio; quita la pregunta («¿Cree que hoy pueda abonar
// algo?») y ofrece en condicional; dice por qué escribe ahora (anda en la
// zona, lo que se había prohibido desde la ronda 6); cierra cálido. Tres
// versiones: la suya tal cual y dos con otras palabras suyas, rotando.
export const SUYOS = ['suyo', 'suyo2', 'suyo3'];
export const MENSAJE_DE_ANGEL = 'Actualmente me encuentro recorriendo la zona, si tiene la disponibilidad de dar algún abono o un parcial puedo pasar a su domicilio a recibir su abono, quedo pendiente de su respuesta, que tenga un excelente día!!';

export function promptSuyo(c, { gestor, ahora, version } = {}) {
  if (!SUYOS.includes(version)) throw new Error('versión desconocida: ' + version);
  const { hora } = ahoraLocal(ahora);
  const saludo = hora < 12 ? 'buenos días' : hora < 19 ? 'buenas tardes' : 'buenas noches';
  const trato = c.trato ? `${c.trato} ${c.saludo}` : c.saludo;
  const Saludo = saludo[0].toUpperCase() + saludo.slice(1);
  const seguimiento = c.situacion === 'seguimiento';
  const dia = hora < 12 ? 'día' : hora < 19 ? 'tarde' : 'noche';
  const n = Math.floor((parseInt(String(c.id).replace(/\D/g, ''), 10) || 0) / 2);
  const entrada = {
    normal: `Hola, ${saludo}, ${trato}.`,
    noPuede: `Hola, ${saludo}, ${trato}.`,
    noContesta: `${Saludo}, ${trato}, le escribo otra vez por su crédito de Banco Azteca.`,
    molesto: `${Saludo}, ${trato}, disculpe la molestia.`,
  }[c.tipo];
  // Lo que dice por qué escribe ahora; el día de pago pasado, en futuro (no
  // se sabe si ya anda allá).
  const zona = seguimiento
    ? ['Hoy voy a estar recorriendo la zona', 'Hoy voy a andar trabajando por su zona', 'El día de hoy voy a estar por su zona']
    : ['Actualmente me encuentro recorriendo la zona', 'Hoy ando trabajando por su zona', 'En este momento estoy recorriendo su zona'];
  const oferta = [
    'si tiene la disponibilidad de dar algún abono o un parcial puedo pasar a su domicilio a recibir su abono',
    'si le es posible dar algún abono, aunque sea un parcial, con gusto paso a su domicilio a recibirlo',
    'si tiene oportunidad de dar un abono o un parcial, puedo pasar a su domicilio por él',
  ];
  const cierre = [
    `quedo pendiente de su respuesta, que tenga un excelente ${dia}!!`,
    `quedo al pendiente de su respuesta, que tenga excelente ${dia}!`,
    `quedo pendiente de su respuesta, que tenga buen ${dia}!`,
  ];
  // «suyo» es su mensaje tal cual (con «quedo» sin acento: en el suyo, «quedó» era dedo).
  // suyo2 y suyo3 nunca caen en la suya (0) ni entre ellas: se alternan 1 y 2 por caso.
  const k = version === 'suyo' ? 0 : version === 'suyo2' ? 1 + (n % 2) : 2 - (n % 2);
  const libre = `${zona[k]}, ${oferta[k]}, ${cierre[k]}`;
  const piezas = [entrada, `Mi nombre es ${gestor}, gestor de cobranza de Banco Azteca.`,
    `Su cuenta (${c.numCliente}) tiene un atraso de ${dinero(c.monto)}.`,
    ...(seguimiento ? ['Si ya pagó, me manda su comprobante por favor.'] : []), libre[0].toUpperCase() + libre.slice(1)];

  const system = `Eres ${gestor}, gestor de cobranza en campo en Ciudad Victoria. Vas a mandarle un WhatsApp a un cliente de Banco Azteca desde tu teléfono.

Estas son TUS frases, en tus palabras. El mensaje sale de ellas, en este orden:
${piezas.map(p => '- ' + p).join('\n')}

- Úsalas tal cual y en ese orden, con la misma puntuación; no agregues ideas, preguntas ni frases.
- El trato (señor, señora, señorita), el nombre del cliente, el número entre paréntesis y el monto van exactamente como están.
- Todo en un solo párrafo, sin emojis ni firma.

Responde solo con el texto del mensaje.`;
  return { system, user: 'Escribe el mensaje.' };
}
