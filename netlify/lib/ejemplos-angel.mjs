// netlify/lib/ejemplos-angel.mjs — los ejemplos de Angel en el prompt (v460).
//
// «Si, hazlo y los recados también» (Angel, 7-oct). Sus 60 mensajes
// (herramientas/banco-angel-ejemplos.md, las PLANTILLAS de banco-angel.mjs)
// eran EJEMPLOS para mejorar el prompt, no para reemplazar a la IA. En la v432
// se volvieron un banco sin IA; desde la v460 la IA escribe el mensaje del
// cobro guiada por 3 o 4 de ellos, y el banco queda solo de RESPALDO cuando la
// IA falla (armar-prompt.mjs, responderFinal).
//
// QUÉ HACE ESTE MÓDULO (JS calcula, CLAUDE.md §1; todo determinista):
//   · escoge los ejemplos que ve el modelo (elegirEjemplosAngel) y
//   · arma el prompt del gestor con ellos (armarGestorConEjemplos →
//     armarGestorIA con `ejemplos` → promptAngel en prompt-gestor.mjs).
// Aquí y no dentro de prompt-gestor.mjs: banco-angel.mjs importa
// prompt-gestor.mjs, y al revés sería un ciclo. prompt-gestor.mjs no sabe de
// dónde salen los ejemplos: recibe la función que los escoge.
//
// CUÁNDO: la forma 'cobro' de casoGestorIA («Este cliente → Cobrar» y «Un
// número libre → Cobrar»; todas las presiones y extensiones), con el nombre
// del gestor. Fuera: el comprobante, la notificación formal, «Saber qué pasó»
// y las «Líneas exactas» (sus ejemplos tienen de 5 a 7 oraciones y un número
// fijo los contradice): siguen con el prompt de la v459. El recado a una
// referencia tiene sus propios ejemplos (los 31 del banco de recados): los
// escoge planDelRecado (recados-banco.mjs) y llegan aquí como `recado`.
//
// LOS EJEMPLOS (armados con SU cliente de ejemplo, nunca con los datos de
// este cliente: con los de este serían mensajes terminados y el modelo, que
// ignora la temperatura, devolvería uno casi igual —el banco con latencia—):
//   · el gestor real ({yo}, {yoPila}: García y Romero usan el mismo APK) y la
//     franja de ahora; de noche «Buenas noches» y «una excelente noche» (sus
//     textos son de la tarde: el render del banco no tiene noche);
//   · el tipo con decidirTipo del banco (primer mensaje o seguimiento: hoy ya
//     se le mandó esta cuenta a ese teléfono, no contestó y pasaron 20
//     minutos), reconociendo además el seguimiento que escribió el MODELO
//     (no trae la huella del banco ni la cuenta): un turno del gestor guardado
//     cerca de una generación de este cliente (los sellos de la palanca);
//   · los que le sirven a este cliente (noDisponible del banco: trato y
//     nombre, «hace un momento» solo si aplica, s11 y s30 solo de tarde, las
//     formas con género) y, entre ellos:
//       - nunca uno con una frase que ningún gestor usa (p02 «acomodando»,
//         mientras «acomod» siga en FRASES_AJENAS_AL_GESTOR);
//       - con pago sugerido, sin los que «no quieren suponer la cantidad»
//         (p03 p09 p17 s08 s22);
//       - con el paso en otro día (la nota) o de noche, sin los que dicen que
//         anda por la zona AHORA, y el «hoy» de los demás con ese día
//         (enDiaDeNota; de noche, «mañana»);
//       - con Presión Alta, sin los que le dejan salida («Cualquiera de esas
//         opciones está bien»), los que dudan de que no ha pagado («quizá ya
//         realizó algún pago») y los que preguntan qué posibilidad tiene, cada
//         paso si quedan suficientes;
//       - v461 · con Presión Media (TONO_POR_PRESION, sin el tono de la nota),
//         sin los que le dejan salida ni, fuera de «No sé si ya pagó», los que
//         dudan de que no ha pagado; con Media y Alta, sin los que explican por
//         qué escribe antes de pasar (EXPLICA_TONO_SRC); cada paso si quedan
//         suficientes;
//       - escritos a alguien de su mismo trato (al señor, no los de la
//         señorita Judith: el modelo copiaba «localizarla»), si quedan;
//       - nunca uno que dice lo que la nota prohíbe (la misma revisión que el
//         texto del modelo); si la nota los prohíbe todos («no quiere que pase
//         a su domicilio»: todos ofrecen pasar), ese caso sigue con la v459;
//   · 3 en Normal, Corto o al que le molesta (con «más breve»), 4 en Detallado;
//   · sin repetir a ESTE cliente hasta agotar (la palanca 'angel-ej:', con los
//     ids que vio en orden: se escribe al generar, así «Generar otra vez» trae
//     otros), con primeras frases distintas entre sí y, el primero, un
//     arranque distinto de las tres últimas aperturas de TODOS los clientes
//     (la memoria de variedad), en el orden de una semilla del cliente, el
//     día y el tipo. Al cliente con nombre, a lo más uno de los que él
//     escribió a la cuenta sin nombre («Buenas tardes.» solo): los demás lo
//     saludan por su nombre, como le toca a este.
//
// r3 (lo que encontró la fase real 1 con el modelo real):
//   · el nombre y el trato que pide cada plantilla son los de SU cliente de
//     ejemplo (con los que se arma): el cliente sin nombre seguro ve los 30, a
//     lo más dos que saludan con nombre (antes, solo las diez sin nombre: p06
//     salió 12 veces en 34);
//   · los ids que se enseñaron viajan en la memoria de variedad de todos
//     ('iaVar:ficha', campo `ej`) y se prefiere el que hace más que no se
//     enseña (variedadConEjemplos, ejemplosRecientesDe);
//   · la entrada (el saludo y, en el primero, la presentación) la escoge JS de
//     las formas de sus 60 y sus 31 recados, sin repetir la de las aperturas
//     recientes (elegirEntrada, elegirEntradaRecado): ninguno de los 60 de la
//     fase real 1 abría con «Hola»;
//   · el trato tecleado delante del nombre gana al adivinado (tratoTecleado).
//
// LA PALANCA: 'angel-ej:p07.p21.p03.@lq3k2.s12' — los ids que vio en la vuelta
// de cada tipo (en orden) y, con «@», los minutos (base 36) de sus últimas
// generaciones: un turno del gestor guardado entre 15 minutos antes y 20 después
// de una de ellas, sin cuenta, es su seguimiento (el turno se guarda al abrir
// WhatsApp, enseguida; uno de «Saber qué pasó» media hora después, no). La arrastran los mensajes por
// otra forma (armar-prompt), como la vuelta del banco.
//
// INTERRUPTOR (CLAUDE.md §3): IA_CON_EJEMPLOS en false = la v459 byte por byte
// (el banco primero, sin modelo). CONVAU_EJEMPLOS=apagado lo apaga solo para
// las herramientas (herramientas/ejemplos-angel.mjs lo compara).

import { PLANTILLAS, CLIENTES_DE_EJEMPLO, noDisponible, renderPlantilla, cuentaComoAngel, franjaDeHora, generoDeTrato, GENERO,
         decidirTipo, primeraFraseDe, arranqueDe, fnv, nombreDudoso, nombreInseguro } from './banco-angel.mjs';
import { armarGestorIA, ahoraLocal, nombreParaSaludarIA, enDiaDeNota, TONO_POR_PRESION, EXPLICA_TONO_SRC, SIN_COMO_ESTA_V481,
         CIERRE_V477, cierreDelCasoV477, elegirCierreV477, leerPalancaCierreV477, palancaCierreDeV477 } from './prompt-gestor.mjs';
import { claveHistorialDeIA, turnosDesdeIA, turnosVigentesIA } from '../../www/ia-entrada.js';
import { FRASES_AJENAS_AL_GESTOR, loQueNoVaAngelIA } from '../../www/ia-guardrail.js';

export const IA_CON_EJEMPLOS = true && process.env.CONVAU_EJEMPLOS !== 'apagado';
export const PALANCA_ANGEL_EJ = 'angel-ej:';

// Con «Pago sugerido» se le pide esa cantidad: fuera los que dicen «no quiero
// hacer una suposición sobre la cantidad» o «no quiero hacerle suponer una
// cantidad específica».
export const SIN_SUPONER = new Set(['p03', 'p09', 'p17', 's08', 's22']);
// El gestor anda por la zona AHORA («Ando haciendo recorrido…», «Sigo
// trabajando por la zona», «Estoy por comenzar mi recorrido», «antes de seguir
// con mi recorrido»): con el paso en otro día o de noche dirían algo falso.
export const EN_PRESENTE_RX = /\b(?:ando|sigo|estoy|me\s+encuentro)\s+(?:haciendo|trabajando|recorriendo|por|en|cerca)\b|\bestoy\s+(?:por\s+(?:comenzar|salir|terminar)|terminando)\b|\b(?:todav[ií]a|ya)\s+(?:estoy|ando|sigo|me\s+encuentro)\b|\b(?:terminar|seguir\s+con|continuar\s+con)\s+(?:el\s+recorrido|mi\s+recorrido|mi\s+ruta|el\s+resto)\b|\bretirarme\b|\btodav[ií]a\s+(?:estoy\s+)?cerca\b/i;
// Con Presión Alta, de sus ejemplos solo la voz: fuera los que dudan de que
// el pago sigue pendiente (si quedan suficientes). r2: y, primero, los que le
// dejan salida («Cualquiera de esas opciones está bien», «también está bien»,
// «no hay problema»: p13 p19 s03); después, los que le preguntan qué
// posibilidad tiene. Cada paso solo si quedan suficientes.
export const SALIDA_RX = /\btambi[eé]n\s+est[aá]\s+bien\b|\bno\s+hay\s+(?:ning[uú]n\s+)?problema\b|\bcualquiera\s+de\s+esas\b/i;
export const POSIBILIDAD_RX = /\bqu[eé]\s+posibilidad\b/i;
export const DUDA_RX = /\bquiz[aá](?![\p{L}])|\bpuede\s+(?:ser\s+)?que\s+ya\b|\bdando\s+por\s+hecho\b|\bno\s+quier[oe]\s+(?:asumir|suponer)\b|\bno\s+quisiera\s+(?:llegar\s+)?(?:asumir|suponer)\b|\ba\s+veces\s+(?:uno\s+ya|el\s+pago\s+ya)\b/iu;
// Los últimos sellos de generación que guarda la palanca, y la ventana en que
// un turno del gestor cuenta como el mensaje de esa generación (el turno se
// guarda al abrir WhatsApp; los relojes del teléfono y del servidor no son el
// mismo).
const SELLOS = 6;
const SELLO_ANTES_MS = 15 * 60e3;
const SELLO_DESPUES_MS = 20 * 60e3;

// ── r3 · LA ENTRADA LA ESCOGE JS (CLAUDE.md §1) ──────────────────────
// En la fase real 1 los 40 mensajes al deudor y los 20 recados arrancaron con
// el saludo de la hora a secas («Buenas tardes, señor X. Soy …»): ninguno con
// «Hola», que Angel usa en la mitad de los suyos (15 de 30 primeros mensajes,
// 15 de 30 seguimientos, 18 de 31 recados). El saludo y la presentación salen
// de las formas de sus 60 (banco-angel.mjs), con peso parecido al suyo, en el
// orden de una semilla del cliente y el día, y sin repetir la forma de las
// aperturas recientes de TODOS los clientes (la memoria de variedad). El
// prompt la da tal cual («Empieza así, tal cual: «…»»); la revisión ya acepta
// todas (el saludo en cualquier parte; Soy, Le habla, Le escribe, Mi nombre es).
//   k  la forma (para no repetirla) · con / sin  con nombre y sin él (null: no va)
export const ENTRADAS_PRIMER = [
  { k: 'a', peso: 3, con: '{Saludo}, {tn}.', sin: '{Saludo}.' },                       // p01 p03 p05 p07…
  { k: 'b', peso: 3, con: 'Hola, {saludo}, {tn}.', sin: 'Hola, {saludo}.' },           // p04 p10 p12 p18…
  { k: 'c', peso: 1, con: 'Hola, {tn}, {saludo}.', sin: null },                         // p02 p08 p20
  { k: 'd', peso: 1, con: 'Hola, {tn}. {Saludo}.', sin: null },                         // p14 p26
  { k: 'e', peso: 1, con: '{Saludo}, {tn}. ¿Cómo está?', sin: '{Saludo}. ¿Cómo está?' }, // p11
  { k: 'f', peso: 1, con: 'Hola, ¿qué tal? {Saludo}, {tn}.', sin: 'Hola, ¿qué tal? {Saludo}.' }, // p06
];
// Sus seguimientos casi nunca llevan el nombre (27 de 30): con él, una de cada cinco.
export const ENTRADAS_SEGUIMIENTO = [
  { k: 'a', peso: 3, con: null, sin: '{Saludo}.' },                 // s02 s04 s06…
  { k: 'b', peso: 3, con: null, sin: 'Hola, {saludo}.' },           // s01 s05 s07…
  { k: 'e', peso: 1, con: null, sin: 'Hola, ¿cómo está? {Saludo}.' }, // s03
  { k: 'a', peso: 1, con: '{Saludo}, {tn}.', sin: null },           // s18
  { k: 'b', peso: 1, con: 'Hola, {saludo}, {tn}.', sin: null },     // s19
];
export const PRESENTACIONES = [
  { k: 'soy', peso: 4, t: 'Soy {yo}, gestor de cobranza de Banco Azteca.' },
  { k: 'habla', peso: 1, t: 'Le habla {yo}, gestor de cobranza de Banco Azteca.' },        // p07
  { k: 'escribe', peso: 1, t: 'Le escribe {yo}, gestor de cobranza de Banco Azteca.' },    // p22
  { k: 'nombre', peso: 1, t: 'Mi nombre es {yo}, soy gestor de cobranza de Banco Azteca.' }, // p12
];
// ── Variedad estructural del COBRO (no negociación, recados ni legal) ──
// Los ejemplos cambian las palabras; estos planes cambian el orden del CUERPO.
// Nunca reemplazan el saludo, el pago, una nota del gestor ni un veto legal.
// Apagarlo devuelve exactamente la selección y el prompt previos.
export const VARIACION_COBRANZA = process.env.CONVAU_VARIACION_COBRANZA !== 'apagado' && process.env.CONVAU_ARGUMENTOS !== 'apagado';
export const ENFOQUES_COBRANZA = [
  {
    id: 'a', nombre: 'estado primero',
    primer: 'Apóyate en el estado verificable de la cuenta y desarrolla una petición concreta para resolver el pago. Si ya se realizó, solicita el comprobante para revisarlo. La oferta de recibirlo en domicilio ya va en el cierre: no la repitas en el cuerpo.',
    seguimiento: 'Retoma el dato conocido del pendiente, sin asumir que no pagó; después pide una confirmación que sirva para decidir si revisar un comprobante o coordinar la recepción. No vuelvas a presentarte.',
  },
  {
    id: 'b', nombre: 'petición primero',
    primer: 'Después de presentarte, plantea una solicitud de pago clara y explica con qué dato registrado se relaciona. Ofrece de forma natural coordinar la recepción, sin inventar una visita ya acordada; el domicilio se menciona únicamente en el cierre.',
    seguimiento: 'Entra con el siguiente paso que necesitas confirmar sobre el pago; explica después el pendiente del registro, sin insistir en que no ha contestado ni inventar acuerdos. La oferta domiciliaria se conserva solo en el cierre.',
  },
  {
    id: 'c', nombre: 'verificación primero',
    primer: 'Separa con claridad dos posibilidades: comprobante para revisar un pago ya hecho o solicitud de pago si aún no se realizó. No afirmes que haya pagado o dejado de pagar; evita repetir la oferta de visita del cierre.',
    seguimiento: 'Centra el seguimiento en saber si ya se realizó el pago o si todavía se requiere atenderlo. Plantea una confirmación concreta, sin volver a describir el mismo saldo ni dar por hecho que no contestó.',
  },
  {
    id: 'd', nombre: 'motivo primero',
    primer: 'Explica brevemente el motivo comprobable del contacto, conecta ese motivo con el pago pendiente y pide una acción específica. Deja la logística de una posible recepción en domicilio a la oferta final.',
    seguimiento: 'Da continuidad al contacto que consta, sin reprochar ni atribuir respuestas. Haz una sola petición concreta sobre el pago o su comprobante y conserva la oferta domiciliaria solamente en el cierre.',
  },
  {
    id: 'e', nombre: 'pregunta concreta',
    primer: 'Tras la presentación, utiliza una pregunta concreta y fácil de responder sobre realizar el pago o confirmar su disponibilidad. Incluye un detalle comprobable de la cuenta sin extenderte en explicaciones genéricas; la visita, si procede, solo se ofrece al final.',
    seguimiento: 'Tras el saludo, pide una respuesta específica que permita avanzar con el pago o verificar su comprobante. Explica en una frase útil por qué necesitas esa respuesta, sin introducir una segunda petición ni visitas no acordadas.',
  },
];

/** La palanca angel-ej conserva las últimas tres estructuras como v[a-e].
 * leerPalancaEj ignora esas marcas: los ids de ejemplos y sellos no cambian. */
export function enfoquesDePalancaCobranza(valor) {
  return [...String(valor || '').matchAll(/(?:^|\.)v([a-e])(?=\.|$)/g)].map(m => m[1]).slice(-3);
}

/** Rotación determinista: «Otra versión» evita los últimos tres enfoques. */
export function elegirEnfoqueCobranza({ tipo = 'primer', semilla = '', fecha = '', ids = [], usados = [] } = {}) {
  const llave = String(semilla) + '|' + String(fecha) + '|' + tipo + '|' + ids.join('.');
  const orden = ENFOQUES_COBRANZA.slice().sort((a, b) =>
    (fnv(llave + '|' + a.id) - fnv(llave + '|' + b.id)) || a.id.localeCompare(b.id));
  const recientes = usados.filter(id => ENFOQUES_COBRANZA.some(e => e.id === id)).slice(-3);
  const elegido = orden.find(e => !recientes.includes(e.id)) || orden[0];
  return { id: elegido.id, nombre: elegido.nombre, orden: tipo === 'seguimiento' ? elegido.seguimiento : elegido.primer };
}

/** La forma de una apertura guardada (o de un texto): { s: saludo, p: presentación }. */
export function formaDeApertura(a) {
  const t = String(a || '').trim();
  const s = /^Hola,?\s*¿\s*qu[eé]\s+tal/i.test(t) ? 'f'
    : /^Hola,?\s*¿\s*c[oó]mo\s+est[aá]/i.test(t) ? 'e'
    : /^Hola,\s*buen/i.test(t) ? 'b'
    : /^Hola,\s*[^.,¿?]+,\s*buen/i.test(t) ? 'c'
    : /^Hola,\s*[^.,¿?]+\.\s*Buen/i.test(t) ? 'd'
    : /^Buen[oa]s?\s[^.?]*\.\s*¿\s*C[oó]mo\s+est[aá]/i.test(t) ? 'e'
    : 'a';
  const p = /\bLe\s+habla\b/i.test(t) ? 'habla' : /\bLe\s+escribe\b/i.test(t) ? 'escribe' : /\bMi\s+nombre\s+es\b/i.test(t) ? 'nombre' : /\bSoy\b/.test(t) ? 'soy' : '';
  return { s, p };
}
const conPeso = lista => lista.flatMap((x, i) => Array.from({ length: Math.max(1, x.peso || 1) }, (_, j) => ({ ...x, n: i + '.' + j })));
/**
 * La entrada de este mensaje: el saludo (y, en el primero, la presentación),
 * tal cual. `recientes`: las aperturas guardadas (la más reciente primero).
 * Devuelve { texto, s, p }.
 */
export function elegirEntrada({ tipo, franja, tn = '', yo, semilla = '', fecha = '', recientes = [] }) {
  const saludo = franja === 'manana' ? 'buenos días' : franja === 'tarde' ? 'buenas tardes' : 'buenas noches';
  const Saludo = saludo[0].toUpperCase() + saludo.slice(1);
  const llenar = t => t.replace('{Saludo}', Saludo).replace('{saludo}', saludo).replace('{tn}', tn).replace('{yo}', yo);
  const orden = (lista, que) => conPeso(lista).sort((a, b) => (fnv(que + a.k + a.n + '|' + semilla + '|' + fecha + '|' + tipo) - fnv(que + b.k + b.n + '|' + semilla + '|' + fecha + '|' + tipo)) || (a.n < b.n ? -1 : 1));
  const formas = recientes.slice(0, 3).map(formaDeApertura);
  const sRec = formas.slice(0, 2).map(f => f.s), pRec = formas.slice(0, 1).map(f => f.p);
  // En el primero, con nombre si lo hay; en el seguimiento, las formas sin
  // nombre siempre y, si lo hay, también las que lo llevan (con su peso).
  const usa = x => (tipo === 'seguimiento' ? (x.sin || (tn && x.con) ? (x.sin || x.con) : '') : (tn ? x.con : x.sin)) || '';
  // (v481 · Sin «¿Cómo está?»: SIN_COMO_ESTA_V481.)
  const saludos = orden((tipo === 'seguimiento' ? ENTRADAS_SEGUIMIENTO : ENTRADAS_PRIMER).filter(x => usa(x) && !(SIN_COMO_ESTA_V481 && x.k === 'e')), 's');
  const s = saludos.find(x => !sRec.includes(x.k)) || saludos.find(x => x.k !== sRec[0]) || saludos[0];
  const textoS = llenar(usa(s));
  if (tipo === 'seguimiento') return { texto: textoS, s: s.k, p: '' };
  const pres = orden(PRESENTACIONES, 'p');
  const p = pres.find(x => !pRec.includes(x.k)) || pres[0];
  return { texto: textoS + ' ' + llenar(p.t), s: s.k, p: p.k };
}

// r3 · Lo mismo en el recado a una referencia, con las formas de sus 31
// (recados-banco.mjs): el saludo, con su trato y pila si los hay (la
// presentación, en sus recados, va donde caiga: la escribe el modelo).
export const ENTRADAS_RECADO = [
  { k: 'a', peso: 3, con: '{Saludo}, {tnRef}.', sin: '{Saludo}.' },                     // f12 f13 c02 c04…
  { k: 'b', peso: 3, con: 'Hola, {saludo}, {tnRef}.', sin: 'Hola, {saludo}.' },         // f01 f17 q01 c01…
  { k: 'c', peso: 1, con: 'Hola, {tnRef}, {saludo}.', sin: null },                      // f04 f05 c03
  { k: 'd', peso: 1, con: 'Hola, {tnRef}. {Saludo}.', sin: null },                      // f14
  { k: 'e', peso: 1, con: 'Hola, ¿cómo está? {Saludo}, {tnRef}.', sin: 'Hola, ¿cómo está? {Saludo}.', pide: true }, // f06 f15
  { k: 'f', peso: 1, con: 'Hola, ¿qué tal? {Saludo}, {tnRef}.', sin: 'Hola, ¿qué tal? {Saludo}.', pide: true },     // f08 f12 q05
];
/** El saludo del recado, tal cual: { texto, s }. En el cierre, sin «¿Cómo está?» ni «¿qué tal?» (no pide nada). */
export function elegirEntradaRecado({ franja, tnRef = '', modo = 'favor', semilla = '', fecha = '', vuelta = 0, recientes = [] }) {
  const saludo = franja === 'manana' ? 'buenos días' : franja === 'tarde' ? 'buenas tardes' : 'buenas noches';
  const Saludo = saludo[0].toUpperCase() + saludo.slice(1);
  const llenar = t => t.replace('{Saludo}', Saludo).replace('{saludo}', saludo).replace('{tnRef}', tnRef);
  const lista = conPeso(ENTRADAS_RECADO.filter(x => (tnRef ? x.con : x.sin) && !(modo === 'cierre' && x.pide)))
    .sort((a, b) => (fnv('r' + a.k + a.n + '|' + semilla + '|' + fecha + '|' + vuelta) - fnv('r' + b.k + b.n + '|' + semilla + '|' + fecha + '|' + vuelta)) || (a.n < b.n ? -1 : 1));
  const sRec = recientes.slice(0, 2).map(a => formaDeApertura(a).s);
  const s = lista.find(x => !sRec.includes(x.k)) || lista.find(x => x.k !== sRec[0]) || lista[0];
  return { texto: llenar(tnRef ? s.con : s.sin), s: s.k };
}

// ── r3 · LOS EJEMPLOS RECIENTES DE TODOS LOS CLIENTES ────────────────
// En la fase real 1, entre 34 primeros mensajes del día p06 salió 12 veces y
// p02 o p23 ninguna: el orden de cada cliente era una semilla suya, sin saber
// lo que vieron los demás. Los ids que se enseñaron viajan, del más reciente
// al más viejo y sin repetir, en la memoria de variedad de todos
// ('iaVar:ficha', un campo `ej` que el teléfono conserva: la lee y la escribe
// como JSON y solo usa `a` y `c`); la selección prefiere el que hace más que
// no se enseña (el que nunca, primero). Sin el crudo (el teléfono), sin esto.
export const VENTANA_EJ = 60;
const ID_EJ_RX = /^[ps]\d\d$/;
/** Los ids enseñados hace poco a cualquier cliente (el más reciente primero), de la memoria del crudo. */
export function ejemplosRecientesDe(crudo) {
  try {
    const raw = crudo && crudo.memoria && crudo.memoria['iaVar:ficha'];
    const v = typeof raw === 'string' ? JSON.parse(raw) : null;
    return v && Array.isArray(v.ej) ? v.ej.filter(x => typeof x === 'string' && ID_EJ_RX.test(x)).slice(0, VENTANA_EJ) : [];
  } catch (e) { return []; }
}
/**
 * La memoria que escribe el servidor con los ids que se enseñaron en este
 * prompt al frente de `ej` (en 'iaVar:ficha'). Si esa clave no se escribe (sin
 * texto), nada.
 */
export function variedadConEjemplos(memoriaEscrita, ids) {
  const k = 'iaVar:ficha';
  const nuevos = (Array.isArray(ids) ? ids : []).filter(x => typeof x === 'string' && ID_EJ_RX.test(x));
  if (!memoriaEscrita || typeof memoriaEscrita[k] !== 'string' || !nuevos.length) return memoriaEscrita;
  try {
    const v = JSON.parse(memoriaEscrita[k]);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return memoriaEscrita;
    const antes = Array.isArray(v.ej) ? v.ej.filter(x => typeof x === 'string' && ID_EJ_RX.test(x)) : [];
    return { ...memoriaEscrita, [k]: JSON.stringify({ ...v, ej: [...nuevos, ...antes.filter(x => !nuevos.includes(x))].slice(0, VENTANA_EJ) }) };
  } catch (e) { return memoriaEscrita; }
}

/** De noche: el saludo y la despedida de la noche (el render del banco no tiene noche). */
export function deNoche(t) {
  return String(t).replace(/\bBuenas tardes\b/g, 'Buenas noches').replace(/\bbuenas tardes\b/g, 'buenas noches')
    .replace(/Que tenga (?:una excelente tarde|un excelente día)\./, 'Que tenga una excelente noche.')
    .replace(/Que tenga (?:una muy buena tarde|un muy buen día)\./, 'Que tenga una muy buena noche.');
}

/**
 * El ejemplo con SU cliente de ejemplo, el gestor real y la franja de ahora;
 * con el día del paso si no es hoy (`diaEj`: «mañana», «el sábado», «en estos días»).
 */
export function renderEjemplo(p, { franja, yo, yoPila, diaEj = '' }) {
  const ej = CLIENTES_DE_EJEMPLO[p.ej];
  let t = renderPlantilla(p, { ...ej, yo, yoPila: yoPila || yo, franja: franja === 'noche' ? 'tarde' : franja });
  if (franja === 'noche') t = deNoche(t);
  // (r2: «a el» → «al» con límites Unicode: «haría el favor» no sale «haríal».)
  if (diaEj) t = enDiaDeNota(t, diaEj, { unicode: true });
  return t;
}

/** La palanca 'angel-ej:' → { ids, sellos }. */
export function leerPalancaEj(valor) {
  const ids = [], sellos = [];
  for (const x of String(valor || '').split('.')) {
    if (/^[ps]\d\d$/.test(x)) ids.push(x);
    else if (/^@[0-9a-z]+$/.test(x)) { const t = parseInt(x.slice(1), 36) * 60e3; if (t > 0) sellos.push(t); }
  }
  return { ids, sellos };
}
/** { ids, sellos } → el valor de la palanca (sin el prefijo). */
export function escribirPalancaEj({ ids, sellos }) {
  return [...ids, ...sellos.map(t => '@' + Math.floor(Number(t) / 60e3).toString(36))].join('.');
}
/** El valor de la última palanca 'angel-ej:' que viaja en la memoria de la entrada (sin el prefijo). */
function palancaEjDe(entrada) {
  const mem = (entrada && entrada.memoria) || {};
  const pals = (Array.isArray(mem.palancasGastadas) ? mem.palancasGastadas : []).filter(p => typeof p === 'string');
  let valor = '';
  for (const p of pals) if (p.startsWith(PALANCA_ANGEL_EJ)) valor = p.slice(PALANCA_ANGEL_EJ.length);
  return valor;
}
// Un turno del gestor guardado cerca de una generación (sus sellos) es el
// mensaje de esa generación.
const cercaDeUnSello = sellos => t => sellos.some(s => Number(t.fecha) >= s - SELLO_ANTES_MS && Number(t.fecha) <= s + SELLO_DESPUES_MS);
/**
 * turno => true si ese turno del gestor (sin la cuenta ni la huella del banco)
 * es el seguimiento que escribió el MODELO con estos ejemplos: lo reconocen
 * los sellos de la palanca 'angel-ej:'. Para decidirTipo, aquí y en el banco
 * de respaldo (armar-prompt.mjs lo pasa a armarBancoAngel con el interruptor
 * encendido): sin él, desde el tercer mensaje del día el respaldo escribía un
 * primer mensaje con la cuenta y el monto debajo del seguimiento del modelo,
 * mientras los ejemplos decían «seguimiento».
 */
export function seguimientoDelModelo(entrada) {
  return cercaDeUnSello(leerPalancaEj(palancaEjDe(entrada)).sellos);
}

/**
 * Lo que la selección necesita de la memoria: la palanca (de las palancas que
 * viajan), las aperturas recientes de todos los clientes (la memoria de
 * variedad) y, con el crudo de la hoja, los mensajes del gestor a ese
 * teléfono desde que contestó por última vez (con su fecha). La llave del
 * historial: la del teléfono del cliente en la ficha; la del número en «Un
 * número libre».
 */
export function memoriaDeEjemplos(entrada, crudo, ahoraMs, c) {
  const mem = (entrada && entrada.memoria) || {};
  const valor = palancaEjDe(entrada);
  const aperturas = [], cierres = [];
  let en = false, enC = false;
  for (const l of String(mem.variedad || '').split('\n')) {
    if (/^Aperturas recientes/.test(l)) { en = true; enC = false; continue; }
    if (/^Cierres recientes/.test(l)) { en = false; enC = true; continue; }
    const m = (en || enC) && l.match(/^· "(.*)"$/);
    if (m) (en ? aperturas : cierres).push(m[1]);
  }
  const desdeCliente = [];
  let conHistorial = false;
  if (crudo && crudo.memoria && typeof crudo.memoria === 'object') {
    const tel10 = String(((entrada && entrada.opciones) || {}).telefono || '').replace(/\D/g, '').slice(-10);
    const llave = c && c.origen === 'libre' ? (tel10.length === 10 ? 'tel:' + tel10 : '') : claveHistorialDeIA(crudo.cliente, crudo.clave);
    const k = 'iaHistorial:' + llave;
    conHistorial = !!llave && Object.prototype.hasOwnProperty.call(crudo.memoria, k);
    const crudos = llave ? turnosDesdeIA(typeof crudo.memoria[k] === 'string' ? crudo.memoria[k] : null) : [];
    const turnos = Array.isArray(crudos) ? turnosVigentesIA(crudos, ahoraMs) : [];
    for (let i = turnos.length - 1; i >= 0 && turnos[i] && turnos[i].quien !== 'cliente'; i--) if (turnos[i].quien === 'gestor') desdeCliente.unshift(turnos[i]);
  }
  // (v477: los cierres recientes de todos y la palanca del cierre de este cliente.)
  return { ej: leerPalancaEj(valor), aperturas, desdeCliente, conHistorial, recientesEj: ejemplosRecientesDe(crudo),
           ...(CIERRE_V477 ? { cierres, cierreUsado: leerPalancaCierreV477(palancaCierreDeV477(mem.palancasGastadas)) } : {}) };
}

// r3 · El trato que el gestor tecleó delante del nombre («Sra. Patricia Leal»
// en «Un número libre»): tratoIA lo adivina del nombre y salía «señorita
// Patricia». Solo con los ejemplos (la v459 sigue igual: CLAUDE.md §3).
export function tratoTecleado(nombre) {
  const t = String(nombre || '').trim().toLowerCase();
  return /^(?:sra\b\.?|se[ñn]ora\b|do[ñn]a\b)/.test(t) ? 'señora'
    : /^(?:srita\b\.?|srta\b\.?|se[ñn]orita\b)/.test(t) ? 'señorita'
    : /^(?:sr\b\.?|se[ñn]or\b|don\b)/.test(t) ? 'señor' : '';
}

// El día y la hora del paso que usa promptAngel (como promptChat: la oración
// de la nota que no ofrece pasar no lleva el día de TU paso).
function cuandoDelPaso(c) {
  const lect = c.lectura || null;
  const fijo = lect && !c.oferta ? lect.fijo : null;
  return c.cuando && !(fijo && fijo.sinPaso && !(lect && lect.cuando === c.cuando)) ? c.cuando : null;
}

/**
 * Los ejemplos para este caso, o null si la forma no aplica (sigue la v459).
 * Pura y determinista: los mismos datos y la misma memoria dan los mismos.
 *   c       el caso de casoGestorIA, ya con el día de la nota (promptGestor)
 *   entrada la entrada del handler (opciones y memoria)
 *   crudo   el de la hoja de Kotlin (trae el historial con fechas), o null
 * Devuelve { tipo, ids, textos, palanca, yo, yoPila, nombre, trato, cuenta,
 *            franja, minutos, porque, diaEj, deEjemplo, diag }.
 */
export function elegirEjemplosAngel({ c, entrada, crudo = null, ahora } = {}) {
  if (!c || c.forma !== 'cobro' || c.frases > 0) return null;
  const o = (entrada && entrada.opciones) || {};
  const yo = String(o.nombreGestor || '').trim().replace(/\s+/g, ' ');
  // Sin el nombre del gestor sus ejemplos dirían «Soy …»: la v459 («Le escribe su gestor…»).
  if (!yo) return null;
  const yoPila = nombreParaSaludarIA(yo) || yo;
  const fAhora = ahora instanceof Date ? ahora : new Date(ahora == null ? Date.now() : ahora);
  const ahoraMs = fAhora.getTime();
  const { hora, fecha } = ahoraLocal(fAhora);
  const franja = franjaDeHora(hora);
  const cuenta = String(c.numCliente || '').trim() ? cuentaComoAngel(c.numCliente) : '';
  // El nombre como lo saluda el banco (bancoAplica): sin trato, uno de una
  // palabra o con abreviatura no; con o sin trato, uno cuya pila puede ser
  // apellido («DEL ANGEL HERNANDEZ MARIA») tampoco.
  // (r3: el trato tecleado gana al que se adivina del nombre.)
  const tratoC = tratoTecleado(c.nombre) || c.trato || '';
  const inseguro = nombreInseguro(c.nombre, c.saludo, tratoC);
  const nombre = !inseguro && c.saludo && (tratoC || !nombreDudoso(c.nombre)) ? c.saludo : '';
  const trato = nombre ? tratoC : '';
  const m = memoriaDeEjemplos(entrada, crudo, ahoraMs, c);
  const suyo = cercaDeUnSello(m.ej.sellos);
  const dt = decidirTipo({ desdeCliente: m.desdeCliente, cuenta, fecha, ahoraMs, tambienSeguimiento: suyo });
  const tipo = dt.tipo;
  const n = c.extension === 'detallado' && c.tipo !== 'molesto' ? 4 : 3;
  const cuando = cuandoDelPaso(c);
  const diaEj = (cuando && cuando.dia) || (c.lectura && c.lectura.sinHoy ? 'en estos días' : '') || (franja === 'noche' ? 'mañana' : '');

  // Los que le sirven a este cliente (los datos del render los pone su ejemplo;
  // aquí solo cuenta la hora y el anterior). r3: el nombre y el trato que pide
  // cada plantilla son los de SU cliente de ejemplo, con los que se arma
  // (renderEjemplo): con los de este cliente, al que no tiene nombre seguro
  // solo le servían las diez de la cuenta sin nombre (en la fase real 1, p06
  // salió 12 veces en 34 primeros mensajes). Lo que sí es de este cliente: la
  // forma con género que trae el ejemplo («localizarla») tiene que ser la suya
  // o la neutra («localizarle»).
  const dEste = { trato, nombre, yo, yoPila, cuenta: '#', monto: 1, franja, anteriorHoy: dt.anteriorHoy, minutos: dt.minutos };
  const dDelEjemplo = p => ({ ...dEste, trato: CLIENTES_DE_EJEMPLO[p.ej].trato, nombre: CLIENTES_DE_EJEMPLO[p.ej].nombre });
  const gEste = generoDeTrato(trato);
  const generoOk = p => [...p.t.matchAll(/\{g:(\w+)\}/g)].every(x => {
    const f = GENERO[x[1]] || {};
    const delEj = f[generoDeTrato(CLIENTES_DE_EJEMPLO[p.ej].trato)];
    return !!delEj && (delEj === f[gEste] || delEj === f.n);
  });
  let pool = PLANTILLAS.filter(p => p.tipo === tipo && !noDisponible(p, dDelEjemplo(p)) && generoOk(p));
  const fuera = {};
  // `minimo`: si quitar deja menos, no se quita (0: se quita siempre).
  const quitar = (porque, f, minimo) => {
    const quedan = pool.filter(p => !f(p));
    if (quedan.length >= minimo) { for (const p of pool) if (f(p)) fuera[p.id] = porque; pool = quedan; }
  };
  quitar('frase que ningún gestor usa', p => FRASES_AJENAS_AL_GESTOR.some(f => f.rx.test(p.t)), 0);
  if (c.sugerido > 0) quitar('no supone la cantidad (con pago sugerido)', p => SIN_SUPONER.has(p.id), 0);
  if (diaEj) quitar('dice que anda por la zona ahora', p => EN_PRESENTE_RX.test(p.t), n);
  if (c.presion === 'alta') {
    quitar('le deja salida (Presión Alta)', p => SALIDA_RX.test(p.t), n);
    quitar('duda de que no ha pagado (Presión Alta)', p => DUDA_RX.test(p.t), n);
    quitar('pregunta qué posibilidad tiene (Presión Alta)', p => POSIBILIDAD_RX.test(p.t), n);
  }
  // v461 · Con Media (y el tono del chip), tampoco los que le dejan salida ni,
  // si no es «No sé si ya pagó», los que dudan de que no ha pagado; con Media y
  // Alta, tampoco los que explican por qué escribe antes de pasar («no quisiera
  // llegar dando por hecho…»): el tono es más al grano que sus ejemplos
  // (TONOS_ANGEL en prompt-gestor.mjs) y la revisión lo rechaza. Con Media
  // quedan 12 de sus 30 primeros mensajes y 23 de sus 30 seguimientos; con
  // Alta, 8 y 18. Con el
  // tono de la nota se escribe como Suave: van todos.
  if (TONO_POR_PRESION && (c.presion || 'media') === 'media' && !(c.lectura && c.lectura.tono)) {
    quitar('le deja salida (Presión Media)', p => SALIDA_RX.test(p.t), n);
    if (c.situacion !== 'seguimiento') quitar('duda de que no ha pagado (Presión Media)', p => DUDA_RX.test(p.t), n);
  }
  if (TONO_POR_PRESION && ['media', 'alta'].includes(c.presion || 'media') && !(c.presion !== 'alta' && c.lectura && c.lectura.tono)) {
    const explica = new RegExp(EXPLICA_TONO_SRC, 'i');
    quitar(`explica por qué escribe antes de pasar (Presión ${c.presion === 'alta' ? 'Alta' : 'Media'})`, p => explica.test(p.t), n);
  }
  const g = generoDeTrato(trato);
  if (g === 'm') quitar('escrito a una señorita', p => p.ej === 'ju', n);
  if (g === 'f') quitar('escrito a un señor', p => p.ej === 'jh', n);
  if (!pool.length) return null;

  const armado = new Map();
  const texto = p => { if (!armado.has(p.id)) armado.set(p.id, renderEjemplo(p, { franja, yo, yoPila, diaEj })); return armado.get(p.id); };
  // Lo que la nota prohíbe (los lectores: «no quiere que pase a su domicilio»,
  // «su horario no se le dice»…), con la misma revisión que el texto del
  // modelo: un ejemplo que lo dice no se enseña. Si no queda ninguno (todos
  // ofrecen pasar a su domicilio), la v459 para este caso.
  const prohibeNota = (c.lectura && Array.isArray(c.lectura.prohibir)) ? c.lectura.prohibir : [];
  if (prohibeNota.length) {
    const quedan = pool.filter(p => !loQueNoVaAngelIA(texto(p), { prohibir: prohibeNota }).prohibidas.length);
    for (const p of pool) if (!quedan.includes(p)) fuera[p.id] = 'lo prohíbe la nota';
    if (!quedan.length) return null;
    pool = quedan;
  }
  const dDe = p => ({ yo, yoPila, nombre: CLIENTES_DE_EJEMPLO[p.ej].nombre });
  const frase = p => primeraFraseDe(texto(p), dDe(p));
  const arranque = p => arranqueDe(texto(p), dDe(p));
  const recientes = m.aperturas.slice(0, 3).map(a => arranqueDe(a, { yo, yoPila }));

  // La vuelta de este tipo: sin repetir hasta agotar; al agotar, lo que falta
  // primero y nunca lo de la generación anterior.
  const delTipo = id => (id[0] === 'p') === (tipo === 'primer');
  const vistos = m.ej.ids.filter(delTipo);
  const visto = new Set(vistos);
  const ultimos = new Set(vistos.slice(-n));
  const pend = pool.filter(p => !visto.has(p.id));
  const reinicio = pend.length < n;
  const semilla = String(c.semilla || cuenta || c.nombre || '');
  // r3 · Primero el que hace más que no se le enseña a NADIE (los recientes
  // de todos los clientes, VENTANA_EJ); a igualdad, la semilla del cliente.
  const recientesEj = m.recientesEj;
  const edad = id => { const i = recientesEj.indexOf(id); return i < 0 ? Infinity : i; };
  const orden = lista => lista.slice().sort((a, b) => (edad(b.id) - edad(a.id))
    || (fnv(a.id + '|' + semilla + '|' + fecha + '|' + tipo) - fnv(b.id + '|' + semilla + '|' + fecha + '|' + tipo)) || (a.id < b.id ? -1 : 1));
  const elegidos = [];
  // Al cliente con nombre, a lo más uno de los que él escribió a la cuenta sin
  // nombre; r3: al que no tiene nombre seguro, a lo más dos que saludan con el
  // nombre de su cliente (el espejo: los demás lo saludan sin nombre, como le
  // toca a este).
  const conNombreEj = p => p.nombre !== 'sin' || (/\{aQuien\}/.test(p.t) && !!CLIENTES_DE_EJEMPLO[p.ej].nombre);
  const tope = p => (nombre ? p.ej === 'sn' && elegidos.some(q => q.ej === 'sn')
    : conNombreEj(p) && elegidos.filter(conNombreEj).length >= Math.min(2, n - 1));
  const tomar = (cands, { frases = false, apertura = false, sinNombre = false } = {}) => {
    for (const p of orden(cands)) {
      if (elegidos.length >= n) return;
      if (elegidos.includes(p)) continue;
      if (sinNombre && tope(p)) continue;
      if (frases && elegidos.some(q => frase(q) === frase(p))) continue;
      if (apertura && !elegidos.length && recientes.some(r => r && (r.startsWith(arranque(p)) || arranque(p).startsWith(r)))) continue;
      elegidos.push(p);
    }
  };
  tomar(pend, { frases: true, apertura: true, sinNombre: true });
  tomar(pend, { frases: true, sinNombre: true });
  tomar(pend, { sinNombre: true });
  tomar(pend);
  const resto = pool.filter(p => !ultimos.has(p.id));
  tomar(resto, { frases: true, sinNombre: true });
  tomar(resto);
  tomar(pool);

  const nuevos = elegidos.map(p => p.id);
  const ids = [...m.ej.ids.filter(id => !delTipo(id)), ...(reinicio ? nuevos : [...vistos, ...nuevos])];
  // No imponemos un plan distinto al orden propio de una campaña, ni a una
  // instrucción de la nota que ya decidió exactamente qué decir primero.
  const notaDirige = !!(c.lectura && (c.lectura.fijo || c.lectura.cuenta || c.lectura.busca));
  const usadosEnfoque = enfoquesDePalancaCobranza(palancaEjDe(entrada));
  const variacion = VARIACION_COBRANZA && c.objetivo !== 'salida' && c.solucion === 'auto' && !c.oferta && !c.sugerido && c.presion !== 'alta' && c.presionChip !== 'alta' && c.tipo === 'normal' && !c.acuerdo && !String(c.nota || '').trim() && !notaDirige
    ? elegirEnfoqueCobranza({ tipo, semilla, fecha, ids: nuevos, usados: usadosEnfoque }) : null;
  const rastroEnfoque = variacion ? '.' + [...usadosEnfoque, variacion.id].slice(-3).map(id => 'v' + id).join('.') : '';
  const palanca = PALANCA_ANGEL_EJ + escribirPalancaEj({ ids, sellos: [...m.ej.sellos, ahoraMs].slice(-SELLOS) }) + rastroEnfoque;
  const ejemplosTodos = Object.values(CLIENTES_DE_EJEMPLO);
  // r3 · La entrada (el saludo y, en el primero, la presentación), tal cual.
  const tn = nombre ? (trato ? `${trato} ${nombre}` : nombre) : '';
  const entradaEj = elegirEntrada({ tipo, franja, tn, yo, semilla, fecha, recientes: m.aperturas });
  // v477 · El cierre (la oferta de pasar, tal cual, y la despedida), sin repetir
  // los de sus últimos mensajes. Sin oferta si su oración o lo que busca la nota
  // habla de tu paso, o si la nota la prohíbe; r2: la despedida, siempre.
  const cc = cierreDelCasoV477(c);
  const deCierre = sinOferta => elegirCierreV477({ firme: cc.firme, franja, semilla, fecha, tipo, usadas: m.cierreUsado, sinOferta,
                                                   anteriores: m.desdeCliente.map(x => String((x && x.texto) || '')), recientes: m.cierres });
  let cierre = CIERRE_V477 ? deCierre(!cc.aplica) : null;
  if (cierre && cierre.oferta && prohibeNota.length && loQueNoVaAngelIA(cierre.oferta, { prohibir: prohibeNota }).prohibidas.length) cierre = deCierre(true);
  return {
    tipo, ids: nuevos, textos: elegidos.map(texto), palanca, entrada: entradaEj, ...(variacion ? { variacion } : {}), ...(CIERRE_V477 ? { cierre } : {}),
    yo, yoPila, nombre, trato, cuenta, franja, minutos: dt.minutos, porque: dt.porque, diaEj,
    deEjemplo: { nombres: ejemplosTodos.map(x => x.nombre).filter(Boolean), cuentas: ejemplosTodos.map(x => x.cuenta), montos: ejemplosTodos.map(x => x.monto) },
    diag: { disponibles: pool.length, fuera, reinicio, vistos: vistos.length, conHistorial: m.conHistorial, nombreInseguro: inseguro || '', ...(variacion ? { enfoque: variacion.nombre } : {}),
            ...(CIERRE_V477 ? { cierre: cierre && cierre.o ? cierre.o + '/' + cierre.d : `sin oferta (${cc.porque || 'lo prohíbe la nota'})/${cierre ? cierre.d : ''}` } : {}) },
  };
}

/**
 * Los prompts del gestor con los ejemplos de Angel (la forma que devuelve
 * armarGestorIA, o null si no aplica). Con el interruptor apagado, o fuera de
 * la forma 'cobro', armarGestorIA tal cual (la v459). Si algo lanza al escoger
 * o al armar, también la v459, con el error en `ejemplosError` (el
 * diagnóstico lo dice).
 *   crudo:  el de la hoja de Kotlin (el historial con fechas), o null
 *   recado: (v460, fase 2) el plan del recado (planDelRecado en
 *           recados-banco.mjs, que armar-prompt calcula antes: los frenos van
 *           primero); con él, el recado sale con sus ejemplos
 *           (promptRecadoAngel). Sin él, el recado de la v459.
 */
export function armarGestorConEjemplos(entrada, { ahora, crudo = null, recado = null } = {}) {
  if (!IA_CON_EJEMPLOS) return armarGestorIA(entrada, { ahora });
  let error = '';
  const elegir = c => {
    try { return elegirEjemplosAngel({ c, entrada, crudo, ahora }); }
    catch (e) { error = String((e && e.message) || e || 'error desconocido'); return null; }
  };
  // v461 r3 · El chip de Presión tal como lo tocó el gestor (la hoja cruda: la
  // ficha `tono`, el número libre `presion`): la entrada ya viene encajada por
  // la situación y con Alta en «No sé si ya pagó» el chip no hacía nada.
  const h = crudo && crudo.hoja && typeof crudo.hoja === 'object' ? crudo.hoja : {};
  const presionChip = TONO_POR_PRESION ? String((crudo && crudo.tipo === 'libre' ? h.presion : h.tono) || '') : '';
  let p;
  try { p = armarGestorIA(entrada, { ahora, ejemplos: elegir, ...(recado ? { recado } : {}), ...(presionChip ? { presionChip } : {}) }); }
  catch (e) { error = String((e && e.message) || e || 'error desconocido'); p = armarGestorIA(entrada, { ahora }); }
  if (p && error) p.ejemplosError = error;
  return p;
}
