// netlify/lib/recados-banco.mjs — el banco de recados (v457).
//
// El recado a una referencia (hoja Mensaje, «¿Quién es?» = Referencia; desde la
// v456 el botón «Recado» de la ficha lo precarga con el nombre del banco y el
// teléfono) lo escribía el modelo con promptRecado (prompt-gestor.mjs) y Angel
// lo leyó «muy pobre y extraño»: el nombre completo de la referencia con sus
// dos apellidos en el saludo, «esa persona», el ejemplo del prompt copiado
// letra por letra y «…y si no, no se preocupe, se lo agradecería mucho, que
// tenga buen día!». Lo de siempre: con frases fijas y un modelo que ignora la
// temperatura, sale la misma plantilla. Como con su banco de la v432
// (banco-angel.mjs), el recado sale de un BANCO: textos completos con huecos,
// sin modelo, y el código pone los datos.
//
// LAS PLANTILLAS (PLANTILLAS_RECADO, abajo) se escriben aparte y se pegan tal
// cual: el arreglo literal es lo único que cambia al reemplazarlas. Cada una:
//   id                    único (lo guarda la memoria; si trae algo que no sea
//                         letra, cifra, «-» o «_», viaja como un hash)
//   modo                  'favor' | 'telefono-muerto' | 'quedo-de-avisarle' | 'cierre'
//   largo                 'normal' | 'corto'
//   requiere_nombre_ref   true si usa {tnRef} (sin nombre seguro no sale)
//   adios                 'excelente' | 'muy-buen'
//   texto                 con huecos
// Nada de aquí ni de la herramienta (herramientas/recados-banco.mjs) conoce
// sus ids: cualquier conjunto que cumpla el formato funciona igual. Cada modo
// y largo necesita al menos dos sin requiere_nombre_ref (sin nombre seguro de
// la referencia, una sola daría siempre el mismo texto).
//
// LOS HUECOS (ninguno escribe una palabra que no venga de los datos):
//   {Saludo} {saludo}  «Buenos días» antes de las 12:00, «Buenas tardes» de
//                      12:00 a 18:59, «Buenas noches» desde las 19:00 (la hora
//                      de Monterrey, como el resto del servidor); {saludo} en
//                      minúscula.
//   {aRef}             «, señorita Andrea» pegado al saludo, o vacío si el
//                      nombre de la referencia no es seguro.
//   {tnRef}            «señorita Andrea» (o «Andrea» sin trato reconocido).
//                      Solo en las plantillas con requiere_nombre_ref.
//   {cli}              el cliente ante un tercero: «la señorita Elidia
//                      Alvarez», «el señor Juan Humberto Perez» (trato, pila y
//                      primer apellido, como aQuien de casoGestorIA, con sus
//                      partículas: «el señor Juan de la Cruz»); sin pila
//                      segura, el nombre completo en caja de título, sin
//                      artículo ni trato. Sin anotaciones («(vive con su
//                      mamá)», «- trabaja en…») ni tratos tecleados («Sr.»,
//                      «Lic.»). Las plantillas no usan pronombres de género
//                      para el cliente (le, localizarle).
//   {yo} {yoPila}      el gestor del crudo, completo y de pila. Nunca «Angel»
//                      fijo: García y Romero usan el mismo APK.
//   {adios}            excelente → «un excelente día / una excelente tarde /
//                      una excelente noche»; muy-buen → «un muy buen día / una
//                      muy buena tarde / una muy buena noche», por la franja.
// Al armar: «a el» → «al», «de el» → «del», sin dobles espacios ni « ,».
//
// EL NOMBRE DE LA REFERENCIA (nombreRefParaSaludo) llega tecleado o del archivo
// del banco («Andrea Alvarez Lucas», «ANDREA ALVAREZ LUCAS», «Referencia sin
// nombre», «Herlinda - hermana», «JUANA PEREZ (hermana) 8341234567»). Se corta
// como revisarNombreRefIA (puntuación, cifras, cuatro palabras, palabras que
// delatan el asunto), «Referencia sin nombre» cuenta como vacío, va en caja de
// título y se parte con nombrePilaIA y tratoIA, con las reglas del banco de
// Angel para el nombre inseguro (nombreInseguro, nombreDudoso: una sola
// palabra sin trato, abreviaturas «MA.»). Su orden es nombre y apellidos (el
// del archivo del banco): si la pila abre el nombre, las dos últimas unidades
// son apellidos aunque también sean nombres («Andrea Alvarez Lucas», «Maria
// Del Angel Hernandez», «Maria Lucas Perez» → «Andrea», «Maria»). Seguro:
// «señorita Andrea». No seguro: sin nombre. Nunca sus apellidos.
//
// CUÁNDO APLICA (recadoAplica): un recado (relación Referencia) de la ficha o
// del número libre (ahí no hay nombre de la referencia: sin nombre), cualquier
// Presión, cualquier hora, con nombre del gestor, en el modo final de
// armar-prompt y en solo_prompt (como el banco de Angel). La nota «pidió que no
// le escriban» frena antes (precondicionCrudoIA; y frenoDelRecado en
// armar-prompt, también en el número libre, que no tenía freno) y aquí
// también. El modo sale de la nota con leerNotaRecadoIA, como en casoGestorIA
// (favor, telefono-muerto, quedo-de-avisarle, cierre); leerNotaDelRecado le
// suma frases que no reconoce («dijo que no le volviera a escribir», «me
// bloqueó» frenan; «no sabe quién es», «no es su familiar» van a cierre).
// «ella no contestó» no cambia el texto a «otra vez». El TEXTO de la nota
// nunca entra al mensaje. El largo:
// Extensión «Corto» → corto; Normal y Detallado → normal; si no queda ninguna
// del largo, el otro largo del mismo modo.
//
// LA REVISIÓN (verificarRecado): sin huecos sueltos, «undefined», cifras, «!»,
// «referencia», «Controla» ni «cobranza»; el guardarraíl del teléfono con
// relacion 'referencia' (vRecado, RECADO_PROHIBIDO); lo que prohibía
// promptRecado (dónde vive o trabaja, asunto, pendiente, urgente, a la
// brevedad…) y lo que presiona o señala al cliente («esa persona»,
// «importante», «sin falta»; VETOS_RECADO); {cli} sin partícula al final ni
// anotación; la despedida «Que tenga …» al final como oración aparte; sin
// «  », « ,», «,,» ni «..». Si una plantilla
// falla se prueba la siguiente; si ninguna pasa, null: el recado lo escribe el
// modelo, como en la v456, y el motivo va al diagnóstico.
//
// CÓMO ESCOGE (JS calcula, CLAUDE.md §1; determinista con la memoria):
//   · Al mismo TELÉFONO no se le repite plantilla hasta agotar su grupo
//     (modo + largo): lo que recibió sale de su historial (iaHistorial:tel:<ref>,
//     30 días), reconocido por la huella de cada plantilla. Agotado, empieza
//     otra vuelta sin las últimas que recibió (esto pesa más que la regla del
//     mismo cliente: si no, su último texto le llegaba otra vez).
//   · Regenerar sin mandar no gasta: la que sale queda pendiente en la palanca
//     'recado-ya:'; la siguiente vez, si el historial de ese teléfono la trae
//     después de esa hora, cuenta como recibida; si no, se evita al volver a
//     generar (hasta que mande algo o cambie el día) y no cuenta. Sin historial
//     con fechas (sin el crudo) cuenta como recibida, que es lo seguro.
//   · Dos referencias del MISMO cliente (por la cuenta o por el nombre: la
//     ficha y el número libre) el mismo día reciben plantillas distintas (la
//     palanca guarda, por referencia, el cliente, la última que se le generó y
//     las que se le mandaron hoy). Si en el largo pedido no queda ninguna que
//     no le repita al teléfono (ni su última) ni sea de otra referencia del
//     cliente hoy, sale del otro largo del mismo modo; si tampoco, gana no
//     repetirle al teléfono.
//   · Entre referencias distintas, otra apertura que la de los últimos recados
//     (las palancas 'recado:' de la bolsa 'recado' y la memoria de variedad
//     'recado', que ya llegan en la entrada), si queda alguna.
//   · El orden lo da una semilla del teléfono de la referencia (no el número
//     del cliente: dos referencias del mismo cliente parten de lugares
//     distintos), el día, el modo y el largo.
// La bolsa de palancas del recado es UNA para todos los recados (ia-entrada.js,
// v327) y guarda dos rondas: 'recado-ya:' lleva el estado de las últimas
// ESTADO_MAX referencias y cada generación lo vuelve a escribir entero; los
// recados que escribe el modelo lo arrastran (armar-prompt lo copia).
//
// INTERRUPTOR (CLAUDE.md §3): RECADOS_BANCO en false = la v456 idéntica.
// CONVAU_RECADOS=apagado lo apaga solo para las herramientas. Depende además
// de PROMPT_V3 (armar-prompt): con el prompt de siempre no hay banco.

import { casoGestorIA, nombreParaSaludarIA, ahoraLocal } from './prompt-gestor.mjs';
import { nombreInseguro, nombreDudoso, fnv, primeraPorSemilla, franjaDeHora } from './banco-angel.mjs';
import { variedadNormalizarIA, variedadConTextoIA, turnosDesdeIA, turnosVigentesIA } from '../../www/ia-entrada.js';
import { nombrePilaIA, tratoIA, revisarNombreRefIA, leerNotaRecadoIA } from '../../www/ia-nucleo.js';
import { validarSalidaIA } from '../../www/ia-guardrail.js';

export const RECADOS_BANCO = true && process.env.CONVAU_RECADOS !== 'apagado';

// Las palancas que deja en la bolsa 'recado' (iaPalancas:recado): 'recado:<id>'
// es la que salió; 'recado-ya:<estado>' el estado de las últimas referencias
// (leerEstado).
export const PALANCA_RECADO = 'recado:';
export const PALANCA_RECADO_YA = 'recado-ya:';

export const MODOS_RECADO = ['favor', 'telefono-muerto', 'quedo-de-avisarle', 'cierre'];
export const LARGOS_RECADO = ['normal', 'corto'];
export const ADIOS_RECADO = ['excelente', 'muy-buen'];
export const HUECOS_RECADO = ['Saludo', 'saludo', 'aRef', 'tnRef', 'cli', 'yo', 'yoPila', 'adios'];

// ═════════════════════════════════════════════════════════════════
// LAS PLANTILLAS
// ═════════════════════════════════════════════════════════════════
// PROVISIONALES — se reemplazan por las de banco-recados.json (las escribe
// otro equipo con la voz de Angel). Se pega el arreglo del archivo tal cual:
// mismo formato, cualquier id. Estas cumplen las reglas para que la herramienta
// y el servidor tengan con qué probar: dos por modo y largo, las dos sin
// nombre obligatorio ({aRef}: sin nombre seguro de la referencia —el número
// libre, «Referencia sin nombre»— un grupo de una sola daba siempre el mismo
// texto al mismo teléfono), cuatro presentaciones distintas por modo («Soy»,
// «Le habla», «Le escribe», «Mi nombre es»: «siempre comienza igual» fue la
// queja), la despedida en oración aparte, sin «!», sin «referencia», sin
// «gracias» pegado a la despedida y sin nada del crédito.
export const PLANTILLAS_RECADO = [
  // ── favor (sin nota o con una nota sin señal) ──
  { id: 'fav-n1', modo: 'favor', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Le escribo porque estoy tratando de localizar a {cli} y en estos días no he logrado comunicarme por teléfono. Si llega a platicar con usted, le agradecería que le comentara que me busque por este mismo medio cuando tenga oportunidad. Si no tiene manera, no hay problema, entiendo que no es algo que le corresponda. Que tenga {adios}.' },
  { id: 'fav-n2', modo: 'favor', largo: 'normal', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: 'Hola{aRef}, {saludo}. Mi nombre es {yo}, soy de Banco Azteca. Quise escribirle personalmente porque necesito ponerme en contacto con {cli} y por teléfono no me ha sido posible. Si tiene forma de avisarle, solamente le pido que le diga que me escriba a este número cuando pueda. Si no es posible, también está bien; de cualquier forma le agradezco el tiempo de leerme. Que tenga {adios}.' },
  { id: 'fav-c1', modo: 'favor', largo: 'corto', requiere_nombre_ref: false, adios: 'excelente',
    texto: '{Saludo}{aRef}. Le escribe {yo}, de Banco Azteca. Estoy buscando a {cli}; si llega a platicar con usted, ¿le podría comentar que me escriba a este número? Si no es posible, también está bien. Que tenga {adios}.' },
  { id: 'fav-c2', modo: 'favor', largo: 'corto', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: 'Hola{aRef}, {saludo}. ¿Cómo está? Soy {yoPila}, de Banco Azteca. No he podido comunicarme con {cli}; si tiene oportunidad, dígale que me busque por este medio. Y si no se puede, no hay problema. Que tenga {adios}.' },
  // ── telefono-muerto (la nota dice apagado, fuera de servicio, buzón…) ──
  { id: 'tel-n1', modo: 'telefono-muerto', largo: 'normal', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: '{Saludo}{aRef}. Le habla {yo}, de Banco Azteca. El número que tengo de {cli} ya no entra y por eso quise escribirle a usted directamente. Si llega a platicar en estos días, le agradecería que le comentara que el teléfono que tengo ya no funciona y que me escriba a este número para no perder el contacto. Si no tiene oportunidad, también está bien. Que tenga {adios}.' },
  { id: 'tel-n2', modo: 'telefono-muerto', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: 'Hola, {saludo}{aRef}. Soy {yoPila}, de Banco Azteca. Quise escribirle porque he tratado de comunicarme con {cli} y el teléfono que tengo me manda directo a buzón. Puede que haya cambiado de número; solamente necesito que me escriba a este para seguir en contacto. Si tiene manera de pasarle el recado, se lo agradezco mucho, y si no, también está bien. Que tenga {adios}.' },
  { id: 'tel-c1', modo: 'telefono-muerto', largo: 'corto', requiere_nombre_ref: false, adios: 'excelente',
    texto: '{Saludo}{aRef}. Mi nombre es {yo}, soy de Banco Azteca. El teléfono que tengo de {cli} ya no está funcionando; si llega a platicar con usted, ¿le podría pedir que me escriba a este número? Si no se puede, está bien. Que tenga {adios}.' },
  { id: 'tel-c2', modo: 'telefono-muerto', largo: 'corto', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: 'Hola{aRef}, {saludo}. Le escribe {yoPila}, de Banco Azteca. No me ha sido posible localizar a {cli} porque su teléfono ya no entra. Si tiene oportunidad, dígale que me escriba por este medio; y si no, también está bien. Que tenga {adios}.' },
  // ── quedo-de-avisarle (la nota dice que quedó de avisarle) ──
  { id: 'que-n1', modo: 'quedo-de-avisarle', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Primero que nada, le agradezco que haya quedado de avisarle a {cli} que me buscara; de verdad lo valoro. Quería saber, sin ninguna prisa, si tuvo oportunidad de platicar en estos días, porque todavía no he logrado hablar por teléfono. Si no ha sido posible, no hay problema; solamente quería saber cómo quedó para no estarle escribiendo de más. Que tenga {adios}.' },
  { id: 'que-n2', modo: 'quedo-de-avisarle', largo: 'normal', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: 'Hola{aRef}, {saludo}. Le escribe {yoPila}, de Banco Azteca. Le agradezco mucho que se haya ofrecido a pasarle mi recado a {cli}. Solo quería preguntarle si ya tuvo oportunidad de comentárselo, porque hasta ahora no he podido comunicarme por teléfono. Si todavía no coinciden, también está bien; con que lo tenga presente cuando platiquen es más que suficiente. Que tenga {adios}.' },
  { id: 'que-c1', modo: 'quedo-de-avisarle', largo: 'corto', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: '{Saludo}{aRef}. Le habla {yo}, de Banco Azteca. Le agradezco que haya quedado de avisarle a {cli}; solo quería saber si tuvo oportunidad de comentárselo. Si todavía no ha sido posible, no hay problema. Que tenga {adios}.' },
  { id: 'que-c2', modo: 'quedo-de-avisarle', largo: 'corto', requiere_nombre_ref: false, adios: 'excelente',
    texto: 'Hola{aRef}, {saludo}. Mi nombre es {yoPila}, soy de Banco Azteca. Le agradezco que haya quedado de pasarle mi recado a {cli}. Cuando pueda, me dice si ya tuvo oportunidad de comentárselo; y si no, también está bien. Que tenga {adios}.' },
  // ── cierre (no la trata, no la conoce, número equivocado: no se pide nada) ──
  { id: 'cie-n1', modo: 'cierre', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Le agradezco mucho que se haya tomado el tiempo de responderme y de aclararme que por este medio no voy a poder localizar a {cli}. Disculpe la molestia de haberle escrito sin conocerme; con lo que me dijo me queda claro y ya no le vuelvo a escribir por este motivo. Que tenga {adios}.' },
  { id: 'cie-n2', modo: 'cierre', largo: 'normal', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: 'Hola{aRef}, {saludo}. Le escribe {yoPila}, de Banco Azteca, nada más para agradecerle su respuesta sobre {cli}. Entiendo que no es alguien con quien tenga trato y le ofrezco una disculpa por haberle escrito. De mi parte ya quedó claro y no le vuelvo a buscar por esto; le agradezco de nuevo su amabilidad al contestarme. Que tenga {adios}.' },
  { id: 'cie-c1', modo: 'cierre', largo: 'corto', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: '{Saludo}{aRef}. Le habla {yo}, de Banco Azteca. Muchas gracias por avisarme lo de {cli}; le ofrezco una disculpa por la molestia y ya no le vuelvo a escribir por esto. Que tenga {adios}.' },
  { id: 'cie-c2', modo: 'cierre', largo: 'corto', requiere_nombre_ref: false, adios: 'excelente',
    texto: 'Hola{aRef}, {saludo}. Mi nombre es {yoPila}, soy de Banco Azteca. Le agradezco que me haya aclarado lo de {cli} y le ofrezco una disculpa por escribirle. No le vuelvo a buscar por esto. Que tenga {adios}.' },
];

// ═════════════════════════════════════════════════════════════════
// EL RENDER
// ═════════════════════════════════════════════════════════════════
const SALUDOS = { manana: 'buenos días', tarde: 'buenas tardes', noche: 'buenas noches' };
const ADIOS = {
  excelente: { manana: 'un excelente día', tarde: 'una excelente tarde', noche: 'una excelente noche' },
  'muy-buen': { manana: 'un muy buen día', tarde: 'una muy buena tarde', noche: 'una muy buena noche' },
};
const mayus = t => t ? t[0].toUpperCase() + t.slice(1) : t;
const sinAcentos = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// «a el señor» → «al señor», «de el señor» → «del señor» (el artículo de {cli}).
const A_EL = /(?<![\p{L}\p{N}])([Aa]) el(?![\p{L}\p{N}])/gu;
const DE_EL = /(?<![\p{L}\p{N}])([Dd]e) el(?![\p{L}\p{N}])/gu;
export const SALUDO_DE_FRANJA = SALUDOS;

/**
 * El texto de la plantilla con los datos. Lanza si un hueco no se puede llenar
 * (desconocido, {tnRef} sin nombre de la referencia, o vacío).
 *   d: { franja, tnRef, cli, yo, yoPila }
 */
export function renderRecado(p, d) {
  const saludo = SALUDOS[d.franja];
  if (!saludo) throw new Error('franja desconocida: ' + d.franja);
  let t = String(p.texto || '').replace(/\{(\w+)\}/g, (m, k) => {
    let v;
    switch (k) {
      case 'Saludo': v = mayus(saludo); break;
      case 'saludo': v = saludo; break;
      // El único hueco que puede quedar vacío: sin nombre seguro, nada.
      case 'aRef': return d.tnRef ? ', ' + d.tnRef : '';
      case 'tnRef': v = d.tnRef; break;
      case 'cli': v = d.cli; break;
      case 'yo': v = d.yo; break;
      case 'yoPila': v = d.yoPila || d.yo; break;
      case 'adios': v = (ADIOS[p.adios] || {})[d.franja]; break;
      default: throw new Error(`${p.id}: hueco desconocido ${m}`);
    }
    if (!v) throw new Error(`${p.id}: el hueco ${m} quedó vacío`);
    return v;
  });
  t = t.replace(A_EL, '$1l').replace(DE_EL, '$1l');
  t = t.replace(/[ \t]{2,}/g, ' ').replace(/ +([,.;:?])/g, '$1').replace(/,{2,}/g, ',').trim();
  return t;
}

// ═════════════════════════════════════════════════════════════════
// LOS NOMBRES
// ═════════════════════════════════════════════════════════════════
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y']);
// «ANDREA ALVAREZ LUCAS» → «Andrea Alvarez Lucas» (sin inventar acentos).
const enTitulo = t => String(t || '').trim().split(/\s+/).filter(Boolean)
  .map((w, i) => (i > 0 && PARTICULAS.has(sinAcentos(w)) ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join(' ');
// Lo que el archivo del banco escribe cuando la referencia no trae nombre
// (herramientas/referencias-banco.py, FichaConsulta.kt).
const SIN_NOMBRE_RX = /^(?:referencia\s+)?sin\s+nombre$/i;

// Los nombres que COMPUESTOS (nombreParaSaludarIA) junta con el siguiente, y el
// género de UNA palabra como nombre de pila (el de tratoIA, que calla con los
// ambiguos; María sola, de mujer, como casoGestorIA).
const COMPUESTOS_PILA = new Set(['maria', 'juan', 'jose', 'ana']);
const generoDe = w => { const t = tratoIA(w); return t === 'señor' ? 'm' : t ? 'f' : (sinAcentos(w) === 'maria' ? 'f' : 'n'); };
// Las unidades de un nombre: cada palabra con las partículas que la preceden
// («del Angel», «de la Cruz», «de los Santos»), como se lee un apellido.
const PARTICULAS_UNIDAD = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'san', 'santa']);
const esParticula = w => PARTICULAS_UNIDAD.has(sinAcentos(w));
function unidadesDe(palabras) {
  const out = [];
  let cur = [];
  for (const w of palabras) { cur.push(w); if (!esParticula(w)) { out.push(cur); cur = []; } }
  if (cur.length) { if (out.length) out[out.length - 1].push(...cur); else out.push(cur); }
  return out;
}

/**
 * Cómo se saluda a la referencia: { tnRef, trato, saludo, limpio, porque }.
 * tnRef '' = sin nombre (no es seguro, o no hay). Nunca lleva apellidos.
 */
export function nombreRefParaSaludo(crudo) {
  const r = revisarNombreRefIA(crudo == null ? '' : String(crudo));
  const vacio = porque => ({ tnRef: '', trato: '', saludo: '', limpio: r.limpio, porque });
  if (!r.limpio) return vacio(r.motivo ? `delata el asunto («${r.motivo}»)` : 'sin nombre');
  if (SIN_NOMBRE_RX.test(r.limpio.trim())) return vacio('«Referencia sin nombre»');
  const nombre = enTitulo(r.limpio);
  const pila = nombrePilaIA(nombre);
  let saludo = pila.seguro && pila.pila ? nombreParaSaludarIA(pila.pila) : '';
  if (!saludo) return vacio('no se reconoce el nombre de pila');
  // María sola, de mujer (como casoGestorIA).
  const trato = tratoIA(pila.pila) || (/^maria\b/.test(sinAcentos(pila.pila)) ? 'señorita' : '');
  // EL ORDEN. El de la referencia es nombre y apellidos: así lo escribe el
  // archivo del banco (fcNombre, fcAPaterno, fcAMaterno) y así se teclea «como
  // la vas a saludar». Si la pila ABRE el nombre:
  //   · con tres unidades o más, las DOS ÚLTIMAS son los apellidos aunque
  //     nombrePilaIA las haya juntado con la pila: «del Angel» (la partícula
  //     entre dos nombres de pila los pega), «Lucas», «Salvador», «Martin»,
  //     «Tomas» (apellidos que también son nombres; con María, Juan o José
  //     COMPUESTOS los junta). El saludo se queda con las unidades de antes:
  //     «Maria Del Angel Hernandez» → «Maria»; «Maria Lucas Perez» → «Maria»;
  //     «Juan Carlos Ramirez Lopez» → «Juan Carlos». Una unidad es una palabra
  //     con las partículas que la preceden.
  //   · las reglas de nombreInseguro que suponen el orden apellido-nombre (la
  //     última palabra del otro género que el trato) no aplican: esa palabra es
  //     un apellido. Sí la de dos nombres de pila de género contrario en la
  //     pila («Angel Martha Lopez» sigue siendo inseguro; María sirve a los dos).
  // Si no la abre («Perez Andrea», «Del Angel Hernandez Maria»), el orden no se
  // sabe y van completas, como en el banco de Angel.
  const abre = sinAcentos(nombre) === sinAcentos(pila.pila) || sinAcentos(nombre).startsWith(sinAcentos(pila.pila) + ' ');
  if (abre) {
    const unidades = unidadesDe(nombre.split(/\s+/));
    if (unidades.length >= 3) {
      const caben = unidades.slice(0, unidades.length - 2).flat().length;
      const t = saludo.split(/\s+/);
      if (t.length > caben) saludo = t.slice(0, caben).join(' ');
    }
    // Y si aun así queda María, Juan, José o Ana con un nombre del otro género
    // («Maria Lucas Perez Garcia»: cuatro unidades, dos caben), lo segundo es
    // apellido: solo el primero. «Maria Jose» y «Jose Maria» sí son un nombre.
    const t = saludo.split(/\s+/);
    const g0 = generoDe(t[0]);
    if (t.length > 1 && COMPUESTOS_PILA.has(sinAcentos(t[0])) && !/^(?:maria jose|jose maria)\b/.test(sinAcentos(saludo))
        && t.slice(1).some(w => { const g = generoDe(w); return g !== 'n' && g0 !== 'n' && g !== g0; })) saludo = t[0];
  }
  const inseguro = abre ? nombreInseguro(pila.pila, pila.pila, trato) : nombreInseguro(nombre, saludo, trato);
  if (inseguro) return vacio('nombre inseguro: ' + inseguro);
  if (!trato && nombreDudoso(nombre)) return vacio('sin trato y de una palabra o con abreviatura');
  return { tnRef: trato ? `${trato} ${saludo}` : saludo, trato, saludo, limpio: r.limpio, porque: '' };
}

// Tratos y títulos al principio del nombre del cliente (lo que se teclea en «A
// quién buscas» del número libre: «Sr. Juan Perez», «la señora Juana», «Lic.
// Mario Ruiz»): el trato lo pone el banco, por la pila.
const TITULO_RX = /^(?:(?:el|la)\s+)?(?:se[nñ]or(?:ita|a)?|sr(?:it)?a?\.?|srta\.?|don|do[nñ]a|lic(?:enciad[oa])?\.?|ing(?:enier[oa])?\.?|dr(?:a)?\.?|doctor(?:a)?|prof(?:esor(?:a)?|a)?\.?|mtr[oa]\.?|maestr[oa])\s+/i;
/**
 * El nombre del cliente sin lo que no es su nombre: lo que va después de un
 * paréntesis, coma, guion con espacios, dos puntos o una cifra (las
 * anotaciones de Firebase o del número libre: «ELIDIA ALVAREZ (VIVE CON SU
 * MAMA)», «… - TRABAJA EN SORIANA»; el mismo corte que revisarNombreRefIA) y
 * los tratos y títulos del principio.
 */
export function limpiarNombreCliente(nombre) {
  let t = String(nombre == null ? '' : nombre)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/["'`\\[\]{}<>]/g, ' ')
    .split(/[(),;:/|·—–@#*+=]|\s+-+\s*|\d/)[0]
    .replace(/\s+/g, ' ')
    .trim();
  for (let i = 0; i < 3 && TITULO_RX.test(t); i++) t = t.replace(TITULO_RX, '').trim();
  // Lo que quedó colgando del corte («MARIA DE (hermana)» → «MARIA DE»): fuera.
  const w = t.split(' ').filter(Boolean);
  while (w.length > 1 && esParticula(w[w.length - 1])) w.pop();
  return w.join(' ');
}

/**
 * El cliente ante un tercero ({cli}). Del nombre del caso (casoGestorIA), ya
 * limpio (limpiarNombreCliente), con la pila y el trato de casoGestorIA: con
 * pila segura, trato + pila + primer apellido («la señorita Karla Alvarez»,
 * «el señor Juan Humberto Perez»); el apellido va con sus partículas («el
 * señor Juan de la Cruz», «la señorita Maria de la Luz»: aQuien tomaba la
 * primera palabra y escribía «el señor Juan de»). Si no (la pila puede ser
 * apellido, sin trato con una palabra o una abreviatura, o el apellido son
 * solo partículas), el nombre completo en caja de título, sin artículo ni
 * trato. { cli, seguro, porque }.
 */
export function clienteAnteTercero(c) {
  const nombre = limpiarNombreCliente(c && c.nombre);
  const completo = enTitulo(nombre);
  const pila = nombrePilaIA(nombre);
  let saludo = pila.seguro && pila.pila ? nombreParaSaludarIA(pila.pila) : '';
  const trato = saludo ? (tratoIA(pila.pila) || (/^maria\b/.test(sinAcentos(pila.pila)) ? 'señorita' : '')) : '';
  // «Juan y Maria Perez» daba el saludo «Juan y»: la partícula del final, fuera.
  const ts = saludo.split(/\s+/).filter(Boolean);
  while (ts.length && esParticula(ts[ts.length - 1])) ts.pop();
  saludo = ts.join(' ');
  const inseguro = saludo ? nombreInseguro(nombre, saludo, trato) : '';
  let seguro = !!saludo && !inseguro && (!!trato || !nombreDudoso(nombre));
  let cli = completo;
  if (seguro) {
    // El primer apellido con sus partículas: «de la Cruz», «de los Santos».
    const ap = String(pila.apellidos || '').split(/\s+/).filter(Boolean);
    let i = 0;
    while (i < ap.length && esParticula(ap[i])) i++;
    if (ap.length && i >= ap.length) seguro = false;   // solo partículas: «Maria de»
    else {
      const quien = [saludo, ap.slice(0, i + 1).join(' ')].filter(Boolean).join(' ');
      cli = trato ? `${trato === 'señor' ? 'el señor' : 'la ' + trato} ${quien}` : quien;
    }
  }
  return { cli: seguro ? cli : completo, seguro, porque: inseguro };
}

/**
 * Una clave del NOMBRE del cliente para reconocerlo por la ficha y por el
 * número libre (donde la cuenta casi nunca se teclea): la pila y el primer
 * apellido sin acentos y en orden alfabético («KARLA ALVAREZ RUIZ», «Karla
 * Alvarez» y «ALVAREZ RUIZ KARLA» dan la misma); sin pila segura, todas sus
 * palabras ordenadas (los dos órdenes del nombre). Dos clientes distintos con
 * la misma clave solo hacen que se evite una plantilla de más.
 */
export function claveNombreCliente(nombre) {
  const limpio = limpiarNombreCliente(nombre);
  const pila = nombrePilaIA(limpio);
  const norm = w => sinAcentos(w).replace(/[^a-zñ]/g, '');
  let palabras;
  if (pila.seguro && pila.pila) {
    const ape = String(pila.apellidos || '').split(/\s+/).filter(w => w && !esParticula(w))[0] || '';
    palabras = [pila.pila.split(/\s+/)[0], ape];
  } else palabras = limpio.split(/\s+/).filter(w => !esParticula(w));
  return palabras.map(norm).filter(Boolean).sort().join(' ');
}

// ═════════════════════════════════════════════════════════════════
// LA REVISIÓN
// ═════════════════════════════════════════════════════════════════
const ADIOS_FINAL_RX = /(?:^|[.?]\s)Que tenga (?:un|una) (?:excelente|muy buen[oa]?) (día|tarde|noche)\.$/;
// Los vetos del recado (verificarRecado). Los dos primeros, los de promptRecado
// (prompt-gestor.mjs, revision.prohibir) tal cual; los otros, lo que presiona o
// señala al cliente ante un tercero.
const SIN_LETRA_ANTES = '(?<![\\p{L}\\p{N}])', SIN_LETRA_DESPUES = '(?![\\p{L}\\p{N}])';
const veto = (src) => new RegExp(SIN_LETRA_ANTES + '(?:' + src + ')' + SIN_LETRA_DESPUES, 'iu');
export const VETOS_RECADO = [
  [veto('d[oó]nde\\s+(?:vive|trabaja|est[aá])|direcci[oó]n|domicilio|trabajo'), 'le pide datos del cliente (dónde vive o trabaja)'],
  [veto('pendientes?|asuntos?|urgente|a\\s+la\\s+brevedad|acord(?:ado|amos)|transmit\\w*'), 'insinúa un asunto o apura'],
  [veto('esa\\s+persona|importante|sin\\s+falta|antes\\s+de\\s+que'), 'presiona o señala al cliente'],
  [veto('escond\\w*|no\\s+(?:ha|han)\\s+querido'), 'acusa al cliente'],
  [veto('solicitud|expediente'), 'revela un trámite del cliente con el banco'],
];
const DIA_DE_FRANJA = { manana: 'día', tarde: 'tarde', noche: 'noche' };
/**
 * Lo que está mal en un recado ([] si nada). La usan el servidor (la plantilla
 * que falla no se entrega: se prueba la siguiente) y la herramienta.
 *   ctx (opcional): { franja, tnRef, cli, yo, yoPila } con los que se armó
 */
export function verificarRecado(texto, ctx = {}) {
  const t = String(texto || '');
  if (!t.trim()) return ['texto vacío'];
  const mal = [];
  if (/[{}]/.test(t)) mal.push('hueco suelto: ' + (t.match(/.{0,15}[{}].{0,15}/) || [''])[0]);
  if (/undefined|null|NaN/.test(t)) mal.push('valor sin dato');
  if (/\d/.test(t)) mal.push('cifra: ' + (t.match(/\S*\d\S*/) || [''])[0]);
  if (/[!¡]/.test(t)) mal.push('signo de admiración');
  if (/referencia/i.test(t)) mal.push('dice «referencia»');
  if (/controla/i.test(t)) mal.push('dice «Controla»');
  if (/cobranza/i.test(t)) mal.push('dice «cobranza»');
  if (/ {2}/.test(t)) mal.push('doble espacio');
  if (/\s,/.test(t)) mal.push('espacio antes de la coma');
  if (/,\s*,/.test(t)) mal.push('dos comas');
  if (/\.\./.test(t)) mal.push('dos puntos seguidos');
  if (/(?<![\p{L}\p{N}])[Aa] el(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])[Dd]e el(?![\p{L}\p{N}])/u.test(t)) mal.push('«a el» o «de el» sin contraer');
  // Lo que el recado de la v456 ya prohibía (promptRecado, `prohibir`) y lo que
  // presiona o señala a un tercero (Disposición en Materia de Registros ante
  // la CONDUSEF, DOF 14-oct-2022, art. 132 fr. XIV y XXII; «esa persona» es de
  // lo que se quejó Angel).
  for (const [rx, que] of VETOS_RECADO) { const v = t.match(rx); if (v) mal.push(que + ': «' + v[0] + '»'); }
  // {cli}: nunca cortado en una partícula («el señor Juan de») ni con una
  // anotación pegada («Elidia Alvarez (vive con su mamá)», «… - trabaja en…»).
  if (ctx.cli) {
    const cli = String(ctx.cli).trim();
    if (/(?:^|\s)(?:de|del|la|las|los|y|san|santa)$/i.test(cli)) mal.push('el cliente termina en partícula: «' + cli + '»');
    if (/[()[\]:;/]|\s-\s|\d/.test(cli)) mal.push('el cliente trae una anotación: «' + cli + '»');
  }
  const adios = t.match(ADIOS_FINAL_RX);
  if (!adios) mal.push('no termina en la despedida «Que tenga …» como oración aparte');
  else if (ctx.franja && DIA_DE_FRANJA[ctx.franja] && adios[1] !== DIA_DE_FRANJA[ctx.franja]) mal.push('despedida de otra hora: «' + adios[0].trim() + '»');
  if (ctx.franja) {
    const saludos = t.match(/\bbuen[oa]s\s+(?:d[ií]as|tardes|noches)\b/gi) || [];
    if (!saludos.length) mal.push('sin saludo');
    for (const s of saludos) if (s.toLowerCase() !== SALUDOS[ctx.franja]) mal.push('saludo de otra hora: «' + s + '»');
  }
  // Los tratos: solo los de la referencia y el cliente que se pusieron.
  // ({cli} pudo quedar contraído: «al señor Juan…», «del señor Juan…».)
  let sinDatos = t;
  const datos = [ctx.cli, String(ctx.cli || '').replace(/^(?:el|la)\s+/, ''), ctx.tnRef].filter(Boolean);
  for (const x of datos.sort((a, b) => b.length - a.length)) sinDatos = sinDatos.split(x).join(' ');
  const trato = sinDatos.match(/(?<![\p{L}])señor(?:a|ita)?(?![\p{L}])/iu);
  if ((ctx.cli !== undefined || ctx.tnRef !== undefined) && trato) mal.push('«' + trato[0] + '» que no es de los datos');
  if (/(?<![\p{L}])(?:él|ella|ellos|ellas)(?![\p{L}])/iu.test(sinDatos)) mal.push('pronombre de género para el cliente');
  // «Angel» fuera de los nombres de los datos (José Ángel es cliente común).
  if (ctx.yo && !/[aá]ngel/i.test(ctx.yo) && /(^|[^\p{L}])[AÁ]ngel(?![\p{L}])/u.test(sinDatos)) mal.push('dice «Angel» y el gestor es ' + ctx.yo);
  // El guardarraíl del teléfono, como recado a una referencia.
  const g = validarSalidaIA(t, { contexto: 'mensajes', relacion: 'referencia', permitirCifras: false, cifrasEsperadas: [] });
  if (!g.ok) mal.push('guardarraíl: ' + g.criticos.map(c => c.id + ' · ' + c.detalle).join(' | '));
  return mal;
}

/**
 * Lo que está mal en el formato de un conjunto de plantillas ([] si nada).
 * La herramienta lo corre sobre PLANTILLAS_RECADO (y sobre las de
 * banco-recados.json cuando lleguen).
 */
export function revisarPlantillasRecado(lista = PLANTILLAS_RECADO) {
  const mal = [];
  if (!Array.isArray(lista) || !lista.length) return ['no hay plantillas'];
  const ids = new Set(), codigos = new Map();
  for (const p of lista) {
    const id = p && p.id;
    const quien = String(id || '(sin id)');
    if (!id || typeof id !== 'string') { mal.push('una plantilla sin id'); continue; }
    if (ids.has(id)) mal.push(quien + ': id repetido');
    ids.add(id);
    const cod = codigoDe(id);
    if (codigos.has(cod)) mal.push(`${quien}: su código en la memoria («${cod}») es el de ${codigos.get(cod)}`);
    codigos.set(cod, id);
    if (!MODOS_RECADO.includes(p.modo)) mal.push(`${quien}: modo desconocido «${p.modo}»`);
    if (!LARGOS_RECADO.includes(p.largo)) mal.push(`${quien}: largo desconocido «${p.largo}»`);
    if (!ADIOS_RECADO.includes(p.adios)) mal.push(`${quien}: adios desconocido «${p.adios}»`);
    if (typeof p.requiere_nombre_ref !== 'boolean') mal.push(`${quien}: requiere_nombre_ref no es true ni false`);
    const t = String(p.texto || '');
    if (!t.trim()) { mal.push(quien + ': sin texto'); continue; }
    for (const m of t.matchAll(/\{([^}]*)\}/g)) if (!HUECOS_RECADO.includes(m[1])) mal.push(`${quien}: hueco desconocido {${m[1]}}`);
    if ((t.match(/[{}]/g) || []).length !== 2 * [...t.matchAll(/\{[^{}]*\}/g)].length) mal.push(quien + ': llave suelta');
    if (t.includes('{tnRef}') && p.requiere_nombre_ref !== true) mal.push(quien + ': usa {tnRef} y no requiere el nombre de la referencia');
    if (t.includes('{tnRef}') && t.includes('{aRef}')) mal.push(quien + ': {tnRef} y {aRef} a la vez');
    if (!/\{[Ss]aludo\}/.test(primerasFrases(t, 2))) mal.push(quien + ': el saludo no está en la primera o segunda oración');
    // A quién busca: siempre, salvo en el cierre (a quien dijo que no lo conoce,
    // no volver a nombrarlo es lo discreto: «la persona que busco»).
    if (!t.includes('{cli}') && p.modo !== 'cierre') mal.push(quien + ': no dice a quién busca ({cli})');
    if (!/(?:^|[.?] )Que tenga \{adios\}\.$/.test(t)) mal.push(quien + ': no termina en «Que tenga {adios}.» como oración aparte');
    // {cli} lleva artículo en minúscula: nunca al empezar una oración.
    if (/(?:^|[.?] )\{cli\}/.test(t)) mal.push(quien + ': {cli} al empezar una oración');
    const genero = t.replace(/\{[^}]*\}/g, ' ').match(PRONOMBRE_CLIENTE_RX);
    if (genero) mal.push(quien + ': pronombre de género para el cliente («' + genero[0].trim() + '»; con «le» no hace falta saber si es él o ella)');
  }
  // Sin nombre de la referencia (el número libre, «Referencia sin nombre», un
  // nombre que no es seguro) cada modo y largo necesita al menos DOS: con una
  // sola, ese teléfono y todas las referencias sin nombre reciben siempre el
  // mismo texto, que es «siempre comienza igual» otra vez.
  for (const modo of MODOS_RECADO) {
    const delModo = lista.filter(p => p && p.modo === modo);
    if (!delModo.length) { mal.push(`el modo ${modo} no tiene plantillas`); continue; }
    for (const largo of LARGOS_RECADO) {
      const sinNombre = delModo.filter(p => p.largo === largo && p.requiere_nombre_ref === false).length;
      if (sinNombre < 2) mal.push(`${modo}/${largo}: ${sinNombre} sin nombre de la referencia (hacen falta dos o más: sin nombre seguro, una sola sale siempre igual)`);
    }
  }
  return mal;
}
const primerasFrases = (t, n) => String(t).split(/(?<=[.?])\s+/).slice(0, n).join(' ');
// Lo que obliga a saber si el cliente es hombre o mujer: él/ella, y «la»/«lo»
// con los verbos que tienen por objeto a una persona («localizarla», «no lo
// conoce», «la busco»). «comentarlo» o «se lo agradezco» (el recado, el favor)
// no cuentan.
const VERBOS_DE_PERSONA = 'localizar|buscar|encontrar|contactar|ubicar|llamar|ver|conocer|esperar|saludar|visitar|tratar';
const PRONOMBRE_CLIENTE_RX = new RegExp('(?<![\\p{L}])(?:él|ella|ellos|ellas)(?![\\p{L}])'
  + '|(?<![\\p{L}])(?:' + VERBOS_DE_PERSONA + ')(?:la|lo)(?![\\p{L}])'
  + '|(?<![\\p{L}])(?:la|lo)\\s+(?:conoce|conozco|busco|busca|buscan|localizo|localiza|encuentro|encuentra|veo|ve|trata|trato|llamo|contacto|ubico)(?![\\p{L}])', 'iu');

// ═════════════════════════════════════════════════════════════════
// RECONOCER UNA PLANTILLA EN UN TEXTO (huella) Y SU ARRANQUE
// ═════════════════════════════════════════════════════════════════
// La huella: el primer pedazo literal (entre huecos, por palabras) que no está
// en ninguna otra plantilla del conjunto. Va lo más adelante posible: los
// mensajes enviados viajan recortados a 220 caracteres (misMensajes) y el
// historial guarda 600.
const _huellas = new WeakMap();
export function huellasRecado(lista = PLANTILLAS_RECADO) {
  if (_huellas.has(lista)) return _huellas.get(lista);
  const otras = lista.map(p => String(p.texto || ''));
  const h = {};
  lista.forEach((p, i) => {
    let mejor = '';
    for (const parte of String(p.texto || '').split(/\{[^}]*\}/)) {
      const palabras = parte.split(/(?<=\s)/);
      for (let a = 0; a < palabras.length && !mejor; a++) {
        let s = '';
        for (let b = a; b < palabras.length; b++) {
          s += palabras[b];
          const x = s.trim();
          if (x.length < 24 || x.split(/\s+/).length < 4) continue;
          if (otras.every((o, j) => j === i || !o.includes(x))) { mejor = x; break; }
          if (x.length > 120) break;
        }
      }
      if (mejor) break;
    }
    h[p.id] = mejor;
  });
  _huellas.set(lista, h);
  return h;
}
/** La plantilla que escribió este texto ('' si no es del banco de recados). */
export function idDeRecado(texto, lista = PLANTILLAS_RECADO) {
  const t = String(texto || '');
  if (!t) return '';
  const h = huellasRecado(lista);
  for (const p of lista) if (h[p.id] && t.includes(h[p.id])) return p.id;
  return '';
}

/**
 * Las primeras cuatro palabras después del saludo (sin acentos ni signos, el
 * gestor como YO): lo que distingue cómo arranca un recado. Sirve igual para un
 * texto entero y para una apertura de la memoria de variedad (ya normalizada,
 * y que pudo perder el saludo corto: «Buenos días.» no llega a guardarse).
 */
export function arranqueRecado(texto, yoNombres = []) {
  let s = variedadNormalizarIA(String(texto || ''));
  for (const n of yoNombres.filter(Boolean).sort((a, b) => b.length - a.length)) s = s.split(n).join('YO');
  s = s.replace(/\bbuen[oa]s\s+(?:d[ií]as|tardes|noches)\b/gi, 'SALUDO');
  const frases = s.split(/(?<=[.?!])\s+/);
  let i = frases.findIndex(f => /SALUDO/.test(f));
  if (i < 0 && /^hola\b/i.test(frases[0] || '')) i = 0;
  return sinAcentos(frases.slice(i + 1).join(' ')).replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 4).join(' ');
}

// ═════════════════════════════════════════════════════════════════
// LA MEMORIA QUE MANDA EL TELÉFONO
// ═════════════════════════════════════════════════════════════════
// 'recado-ya:' guarda, por referencia: su cliente (por la cuenta y por el
// nombre: en el número libre la cuenta casi nunca se teclea), la última que se
// le generó (pendiente hasta que su historial diga si se mandó), las que se
// generaron y no se mandaron hoy, y las que se le MANDARON hoy (con «la última
// generada» a secas, si a la referencia A se le mandó X y luego se le generó
// otra, X dejaba de contar y otra referencia del mismo cliente la recibía).
// Una entrada por referencia, separadas por punto, las más recientes al final;
// caben ESTADO_MAX y al recortar salen primero las de otros días (las de hoy
// son las que cuidan «dos referencias del mismo cliente, distintas»):
//   r1x2k:cq9a:n3kd:fav-n1:lq3k2:fav-c1,tel-n2:fav-n2
//   referencia · cliente (cuenta) · cliente (nombre) · última generada ·
//   minutos desde 1970 (base 36) · descartadas · mandadas hoy
// referencia y cliente van en hash (ni el teléfono ni el nombre viajan en la
// palanca); las ids, como codigoDe. Unos 45 caracteres por entrada.
export const ESTADO_MAX = 30;
// El reloj del teléfono (el turno) y el del servidor (la generación) pueden no
// coincidir: un turno hasta 15 minutos antes de generarla cuenta.
const HOLGURA_MANDADA_MS = 15 * 60e3;
const COD_RX = /^[A-Za-z0-9_-]{1,32}$/;
/** El id como viaja en la palanca: tal cual, o un hash si trae otros caracteres. */
export function codigoDe(id) { return COD_RX.test(String(id)) ? String(id) : 'h' + fnv('id|' + String(id)).toString(36); }
export const codigoRef = tel => 'r' + fnv('ref|' + String(tel || '')).toString(36);
export const codigoCli = c => 'c' + fnv('cli|' + String(c || '')).toString(36);
/** La clave del nombre del cliente (claveNombreCliente) en hash; '' sin nombre. */
export const codigoNom = n => (n ? 'n' + fnv('nom|' + String(n)).toString(36) : '');

/** Las entradas del estado: [{ r, c, n, id, t, d: [ids], m: [ids] }] (las ids que ya no existen, fuera). */
export function leerEstado(txt, lista = PLANTILLAS_RECADO) {
  const porCodigo = new Map(lista.map(p => [codigoDe(p.id), p.id]));
  const ids = x => (x ? x.split(',').filter(k => porCodigo.has(k)).map(k => porCodigo.get(k)) : []);
  const out = [];
  for (const x of String(txt || '').split('.')) {
    const f = x.split(':');
    if (f.length !== 7 || !f[0] || !porCodigo.has(f[3])) continue;
    const t = parseInt(f[4], 36);
    out.push({ r: f[0], c: f[1], n: f[2], id: porCodigo.get(f[3]), t: isFinite(t) ? t * 60e3 : 0, d: ids(f[5]), m: ids(f[6]) });
  }
  return out;
}
/** El estado como se guarda en la palanca. */
export function escribirEstado(ents) {
  return ents.map(e => [e.r, e.c, e.n || '', codigoDe(e.id), Math.floor(Number(e.t) / 60e3).toString(36),
                        (e.d || []).map(codigoDe).join(','), (e.m || []).map(codigoDe).join(',')].join(':')).join('.');
}
/** Hasta ESTADO_MAX entradas: salen primero las de otros días, luego las más viejas de hoy. */
export function recortarEstado(ents, hoy) {
  const out = ents.slice();
  while (out.length > ESTADO_MAX) {
    const i = out.findIndex(e => !(e.t > 0 && fechaDe(e.t) === hoy));
    out.splice(i >= 0 ? i : 0, 1);
  }
  return out;
}

const fechaDe = ms => ahoraLocal(new Date(ms)).fecha;

/**
 * Lo que el banco de recados necesita de la memoria.
 *   entrada  la de armar-prompt (memoria de la bolsa 'recado' y del teléfono de la referencia)
 *   crudo    el de la hoja de Kotlin (el historial de la referencia con fechas), o null
 *   k        { ref10, refCode, cliCode, nomCode, yoNombres, lista }
 */
export function memoriaDelRecado(entrada, crudo, ahoraMs, k) {
  const lista = k.lista || PLANTILLAS_RECADO;
  const mem = (entrada && entrada.memoria) || {};
  const pals = (Array.isArray(mem.palancasGastadas) ? mem.palancasGastadas : []).filter(p => typeof p === 'string');
  let ya = null;
  for (const p of pals) if (p.startsWith(PALANCA_RECADO_YA)) ya = p.slice(PALANCA_RECADO_YA.length);
  const idsPalancas = pals.filter(p => p.startsWith(PALANCA_RECADO)).map(p => p.slice(PALANCA_RECADO.length));
  const estado = leerEstado(ya, lista);
  // Las aperturas de los últimos recados a TODAS las referencias (iaVar:recado).
  const aperturas = [];
  let en = false;
  for (const l of String(mem.variedad || '').split('\n')) {
    if (/^Aperturas recientes/.test(l)) { en = true; continue; }
    if (/^Cierres recientes/.test(l)) { en = false; continue; }
    const m = en && l.match(/^· "(.*)"$/);
    if (m) aperturas.push(m[1]);
  }
  // Lo que se le mandó a ESTE teléfono: con el crudo, su historial con fechas;
  // sin él, los mensajes de la entrada (los cuatro últimos, sin fecha).
  let enviados = [...String(mem.misMensajes || '').matchAll(/^· "(.*)"$/gm)].map(m => m[1]);
  let mios = [], conHistorial = false;
  if (crudo && crudo.memoria && typeof crudo.memoria === 'object' && String(k.ref10 || '').length === 10) {
    const clave = 'iaHistorial:tel:' + k.ref10;
    // La hoja manda la llave aunque esté vacía (null): entonces se sabe que no hay nada mandado.
    conHistorial = Object.prototype.hasOwnProperty.call(crudo.memoria, clave);
    const crudos = turnosDesdeIA(typeof crudo.memoria[clave] === 'string' ? crudo.memoria[clave] : null);
    mios = (Array.isArray(crudos) ? turnosVigentesIA(crudos, ahoraMs) : []).filter(t => t && t.quien === 'gestor' && t.texto);
    if (conHistorial) enviados = mios.map(t => String(t.texto));
  }
  // Lo que recibió, en orden y con repeticiones (de ahí sale la vuelta: vueltaDe).
  const secuencia = enviados.map(t => idDeRecado(t, lista)).filter(Boolean);
  // La que quedó pendiente con esta referencia: ¿se mandó?
  const hoy = fechaDe(ahoraMs);
  const prev = estado.find(e => e.r === k.refCode) || null;
  let descartadas = [], confirmada = '', soltada = '';
  if (prev) {
    const mandada = !conHistorial || mios.some(x => Number(x.fecha) >= prev.t - HOLGURA_MANDADA_MS && idDeRecado(x.texto, lista) === prev.id);
    if (mandada) {
      confirmada = prev.id;
      // Sin historial con fechas, la pendiente cuenta como recibida (lo seguro).
      if (!conHistorial && secuencia[secuencia.length - 1] !== prev.id) secuencia.push(prev.id);
    } else {
      soltada = prev.id;
      // Generada otro día: lo de ese día ya no se evita.
      descartadas = prev.t > 0 && fechaDe(prev.t) === hoy ? [...new Set([...prev.d, prev.id])] : [];
    }
  }
  // Lo que se le MANDÓ hoy a ESTA referencia (su entrada lo guarda para las
  // otras referencias del cliente): con el historial, sus turnos de hoy; sin
  // él, lo que ya guardaba su entrada más la pendiente, que cuenta como mandada.
  let mandadasHoy;
  if (conHistorial) mandadasHoy = mios.filter(x => Number.isFinite(Number(x.fecha)) && fechaDe(Number(x.fecha)) === hoy).map(x => idDeRecado(x.texto, lista)).filter(Boolean);
  else mandadasHoy = prev && prev.t > 0 && fechaDe(prev.t) === hoy ? [...prev.m, ...(confirmada ? [confirmada] : [])] : [];
  mandadasHoy = [...new Set(mandadasHoy)].slice(-8);
  // Otras referencias del MISMO cliente (por la cuenta o por el nombre) hoy:
  // la última que se le generó a cada una y las que se le mandaron hoy.
  const mismoClienteHoy = [...new Set(estado
    .filter(e => e.r !== k.refCode && (e.c === k.cliCode || (!!k.nomCode && e.n === k.nomCode)) && e.t > 0 && fechaDe(e.t) === hoy)
    .flatMap(e => [e.id, ...(e.m || [])]))];
  // Lo último que salió a cualquier referencia: las palancas (dos rondas) y las
  // tres últimas del estado.
  const recientes = [...new Set([...idsPalancas, ...estado.slice(-3).map(e => e.id)])];
  const arranques = aperturas.slice(0, 3).map(a => arranqueRecado(a, k.yoNombres || [])).filter(Boolean);
  return { estado, secuencia, descartadas, confirmada, soltada, conHistorial, mandadasHoy, mismoClienteHoy, recientes, arranques, idsPalancas };
}

/**
 * La vuelta de ESTE teléfono en un grupo: lo que recibió desde que completó la
 * anterior (una vuelta se completa cuando recibió todas las del grupo), y lo
 * que recibió en orden. Con «lo que recibió en 30 días» a secas, la segunda
 * vuelta de un grupo de tres o más repetía antes de agotar (A, B, C → A, C, A).
 *   { ya: Set, orden: [ids del grupo en el orden en que llegaron] }
 */
export function vueltaDe(candidatas, secuencia) {
  const enGrupo = new Set(candidatas.map(x => x.p.id));
  let ya = new Set();
  const orden = [];
  for (const id of secuencia || []) {
    if (!enGrupo.has(id)) continue;
    if (ya.size >= enGrupo.size) ya = new Set();
    ya.add(id); orden.push(id);
  }
  return { ya, orden };
}
/** Las últimas que recibió en el grupo (la mitad del grupo, al menos una): la vuelta nueva no empieza con ellas. */
export function ultimasDe(orden, tamGrupo) {
  const ventana = Math.max(1, Math.floor(tamGrupo / 2));
  const ultimas = new Set();
  for (let i = orden.length - 1; i >= 0 && ultimas.size < ventana; i--) ultimas.add(orden[i]);
  return ultimas;
}

// ═════════════════════════════════════════════════════════════════
// LA SELECCIÓN
// ═════════════════════════════════════════════════════════════════
/**
 * La plantilla que sale. Pura y determinista: los mismos datos y la misma
 * memoria dan la misma. Devuelve { id, texto, estado (el nuevo), diag }.
 *   candidatas  [{ p, texto }] del grupo (modo + largo), ya armadas y revisadas
 *   m           memoriaDelRecado(...)
 *   ignorarHistoria  solo para la prueba negativa (la selección vieja: el orden
 *               de la semilla sin mirar lo que recibió)
 */
export function elegirRecado({ candidatas, m, semilla, fecha, modo, largo, refCode, cliCode, nomCode = '', ahoraMs = 0, yoNombres = [], ignorarHistoria = false }) {
  if (!candidatas.length) throw new Error('sin candidatas');
  const { ya, orden } = vueltaDe(candidatas, ignorarHistoria ? [] : m.secuencia);
  let vuelta = candidatas.filter(x => !ya.has(x.p.id));
  const reinicio = !vuelta.length;
  if (reinicio) vuelta = candidatas;
  // Al empezar otra vuelta, sin las últimas que recibió (la mitad del grupo, al menos una).
  const ultimas = ultimasDe(orden, candidatas.length);
  let pool = vuelta;
  const filtros = [], sinEfecto = [];
  // Cada filtro solo se aplica si deja alguna; en este orden de importancia.
  const filtrar = (nombre, ok) => {
    if (ignorarHistoria) return;
    const r = pool.filter(ok);
    if (r.length && r.length < pool.length) { pool = r; filtros.push(nombre); } else if (!r.length) sinEfecto.push(nombre);
  };
  const mismoCliente = new Set(m.mismoClienteHoy);
  const descartadas = new Set(m.descartadas);
  const recientes = new Set(m.recientes);
  // Al mismo teléfono, su último texto otra vez pesa más que esquivar la
  // plantilla de otra persona: «las últimas que recibió» va primero (con el
  // orden al revés, el mismo texto le llegaba dos días seguidos). Si en este
  // largo ya no queda una que cumpla las dos, armarRecadoBanco cambia antes de
  // largo (bloqueado).
  if (reinicio) filtrar('las últimas que recibió', x => !ultimas.has(x.p.id));
  filtrar('otra referencia del mismo cliente hoy', x => !mismoCliente.has(x.p.id));
  filtrar('generada y no mandada', x => !descartadas.has(x.p.id));
  filtrar('lo último que salió a otra referencia', x => !recientes.has(x.p.id) && !m.arranques.includes(arranqueRecado((variedadConTextoIA({ a: [], c: [] }, x.texto) || { a: [''] }).a[0], yoNombres)));
  const id = primeraPorSemilla(pool.map(x => x.p.id), `${semilla}|${fecha}|${modo}|${largo}`);
  const elegida = pool.find(x => x.p.id === id);
  const nueva = { r: refCode, c: cliCode, n: nomCode || '', id, t: Number(ahoraMs) || 0,
                  d: m.descartadas.filter(x => x !== id).slice(-8), m: (m.mandadasHoy || []).slice(-8) };
  const estado = recortarEstado([...m.estado.filter(e => e.r !== refCode), nueva], fechaDe(Number(ahoraMs) || 0));
  return {
    id, texto: elegida.texto, estado,
    diag: { enGrupo: candidatas.length, recibidas: ya.size, reinicio, filtros, sinEfecto,
            descartadas: m.descartadas, mismoClienteHoy: m.mismoClienteHoy, mandadasHoy: m.mandadasHoy || [], recientes: m.recientes,
            confirmada: m.confirmada, soltada: m.soltada, conHistorial: m.conHistorial },
  };
}

// ═════════════════════════════════════════════════════════════════
// CUÁNDO APLICA Y EL RECADO
// ═════════════════════════════════════════════════════════════════
// LA NOTA DEL RECADO. leerNotaRecadoIA (www/ia-nucleo.js) decide el freno y
// el modo, pero no reconoce frases comunes de «no me escriba» («dijo que no le
// volviera a escribir», «ya no le escribas», «me bloqueó», «que la dejen de
// molestar») ni de «no lo conoce» («no sabe quién es», «no es su familiar»,
// «ya no tiene trato», «se equivocaron de número»). En la v456 el modelo al
// menos leía la nota; el banco no la lee (su texto nunca entra al mensaje),
// así que con ellas mandaba un favor nuevo. Aquí se suman, solo con el
// interruptor (no se toca www/: apagado sigue la v456 idéntica). La nota llega
// como se escribe de pie: sin acentos y en minúsculas antes de mirarla.
const NOTA_NO_ESCRIBIR_RX = new RegExp([
  'no (?:le|la|lo|les|me|nos) (?:vuelva|vuelvas|vuelvan|volviera|volvieras|volvieran|vuelve) a (?:escribir|mandar|molestar|buscar|marcar|llamar)',
  'no volver a (?:escribir|mandar|molestar|buscar|marcar)',
  'ya no (?:le|la|lo|les|me|nos) (?:escriba|escribas|escriban|mande|mandes|manden|moleste|molestes|molesten|busque|busques|busquen|marque|marques|marquen)\\b',
  '\\b(?:me|nos|lo|la|le) (?:bloqueo|bloquearon|tiene bloquead[oa]|tienen bloquead[oa])\\b',
  // («dejé de mandarle» es del gestor: no cuenta.)
  'dej(?:en|es|aran) de (?:molestar|escribir|mandar)',
  '(?:que|la|lo|le|me|nos) deje de molestar',
  '(?:la|lo|le|me|nos) dej\\w* en paz',
].join('|'));
const NOTA_SIN_TRATO_RX = new RegExp([
  'no sabe quien (?:es|era)',
  'no (?:es|son) (?:su |sus )?(?:familiar|familiares|pariente|parientes)',
  'no (?:tiene|tienen) trato',
  'ya no (?:tiene|tienen) (?:comunicacion|contacto)',
  'se equivoc\\w* de (?:numero|persona)',
  'equivocad[oa]s? de numero',
  'no (?:la|lo|le) ubica',
  'no conoce a',
].join('|'));
// El aviso es el mismo de leerNotaRecadoIA (una sola redacción).
const FRENO_RECADO = leerNotaRecadoIA('pidió que no le escriba').freno;
/**
 * Lo que la nota del recado decide: { freno, cierre }. freno: el aviso (no hay
 * recado); cierre: no la trata (el modo cierre, que no pide nada).
 */
export function leerNotaDelRecado(nota) {
  const base = leerNotaRecadoIA(String(nota == null ? '' : nota));
  const t = sinAcentos(String(nota == null ? '' : nota)).replace(/\s+/g, ' ').trim();
  const freno = base.freno || (t && NOTA_NO_ESCRIBIR_RX.test(t) ? FRENO_RECADO : '');
  return { freno, cierre: !freno && (base.modo === 'cierre' || (!!t && NOTA_SIN_TRATO_RX.test(t))) };
}
/**
 * El freno de la nota de un recado ('' si no hay, o si el interruptor está
 * apagado). armar-prompt lo pregunta con el crudo antes de todo: en «Un número
 * libre» no había freno (desdeCrudoIA libre no lo pregunta) y el recado lo
 * escribía el modelo aunque la nota dijera que pidió que no le escriban.
 */
export function frenoDelRecado(entrada) {
  if (!RECADOS_BANCO || !esRecadoEntrada(entrada)) return '';
  return leerNotaDelRecado((entrada.opciones || {}).notaRecado).freno;
}

/** ¿Esta entrada es un recado a una referencia? */
export function esRecadoEntrada(entrada) {
  const e = entrada || {};
  return (!e.tipo || e.tipo === 'cobranza') && String((e.opciones || {}).relacion || '') === 'referencia';
}

/**
 * ¿El banco de recados escribe este mensaje? { caso, d, ref, semilla, ... } si
 * sí; { motivo } si no (noEsRecado: no es un recado, el diagnóstico no lo dice).
 */
export function recadoAplica(entrada, { ahora, crudo = null } = {}) {
  const e = entrada || {};
  if (!esRecadoEntrada(e)) return { motivo: 'no es un recado', noEsRecado: true };
  const o = e.opciones || {};
  const c = casoGestorIA(e, { ahora });
  if (!c) return { motivo: 'fuera del prompt del gestor' };
  if (c.forma !== 'recado') return { motivo: 'forma ' + c.forma };
  if (c.origen !== 'ficha' && c.origen !== 'libre') return { motivo: 'origen ' + c.origen };
  // El freno ya paró antes (precondicionCrudoIA y frenoDelRecado en
  // armar-prompt); sin el crudo, también aquí.
  if (leerNotaDelRecado(o.notaRecado).freno) return { motivo: 'la nota dice que pidió que no le escriban' };
  const yo = String(o.nombreGestor || '').trim().replace(/\s+/g, ' ');
  if (!yo) return { motivo: 'sin nombre del gestor' };
  const cl = clienteAnteTercero(c);
  if (!cl.cli) return { motivo: 'sin nombre del cliente' };
  // En «Un número libre» no hay campo para el nombre de la referencia.
  const ref = c.origen === 'libre' ? { tnRef: '', porque: 'número libre' } : nombreRefParaSaludo(o.nombreRef);
  // El teléfono de la referencia: el de la hoja (ficha: refTel; libre: el
  // número al que se escribe). Sin el crudo, solo el del número libre.
  const h = crudo && crudo.hoja && typeof crudo.hoja === 'object' ? crudo.hoja : null;
  const tel = h ? (crudo.tipo === 'libre' ? h.telefono : h.refTel) : (c.origen === 'libre' ? o.telefono : '');
  const ref10 = String(tel == null ? '' : tel).replace(/\D/g, '').slice(-10);
  const semilla = ref10.length === 10 ? 'tel:' + ref10 : 'ref:' + c.semilla + '|' + String(o.nombreRef || '');
  return { caso: c, d: { tnRef: ref.tnRef, cli: cl.cli, yo, yoPila: nombreParaSaludarIA(yo) || yo },
           ref10: ref10.length === 10 ? ref10 : '', semilla, porqueRef: ref.porque || '', cliSeguro: cl.seguro, porqueCli: cl.porque || '' };
}

/**
 * El grupo que sale: las plantillas del modo y el largo que sirven con estos
 * datos, ya armadas y revisadas. Si no queda ninguna del largo, las del otro
 * largo del mismo modo. { largo, candidatas, fallidas }.
 */
export function grupoDeRecado({ modo, largo, d, lista = PLANTILLAS_RECADO }) {
  const fallidas = [];
  const armar = l => lista.filter(p => p.modo === modo && p.largo === l && (!p.requiere_nombre_ref || d.tnRef)).flatMap(p => {
    let texto = '';
    try { texto = renderRecado(p, d); } catch (err) { fallidas.push(`${p.id}: ${err.message}`); return []; }
    const mal = verificarRecado(texto, d);
    if (mal.length) { fallidas.push(`${p.id}: ${mal.join(' · ')}`); return []; }
    return [{ p, texto }];
  });
  let candidatas = armar(largo);
  let usado = largo;
  if (!candidatas.length) { usado = largo === 'corto' ? 'normal' : 'corto'; candidatas = armar(usado); }
  return { largo: usado, candidatas, fallidas };
}

/**
 * El recado del banco, o null si no aplica (el motivo, en `porque.motivo`).
 * Lanza si algo sale mal (armar-prompt lo atrapa y sigue el camino de la v456
 * con el error en el diagnóstico).
 *   crudo: el de la hoja de Kotlin (el historial de la referencia con fechas), o null
 *   porque: un objeto donde dejar el motivo cuando no aplica (para el diagnóstico)
 *   lista, ignorarHistoria: solo para las pruebas (otro conjunto de plantillas;
 *          la selección vieja que no mira lo que recibió, para la prueba negativa)
 */
export function armarRecadoBanco(entrada, { ahora, crudo = null, porque = null, lista = PLANTILLAS_RECADO, ignorarHistoria = false } = {}) {
  const no = (motivo, extra = {}) => { if (porque && typeof porque === 'object') Object.assign(porque, { motivo }, extra); return null; };
  if (!RECADOS_BANCO) return no('interruptor apagado (CONVAU_RECADOS)');
  const ap = recadoAplica(entrada, { ahora, crudo });
  if (!ap.caso) return no(ap.motivo, ap.noEsRecado ? { noEsRecado: true } : {});
  const fechaAhora = ahora instanceof Date ? ahora : new Date(ahora == null ? Date.now() : ahora);
  const ahoraMs = fechaAhora.getTime();
  const { hora, fecha } = ahoraLocal(fechaAhora);
  const d = { ...ap.d, franja: franjaDeHora(hora) };
  // El modo de casoGestorIA, y el cierre también con las frases que
  // leerNotaRecadoIA no reconoce (leerNotaDelRecado).
  const modo = leerNotaDelRecado((entrada.opciones || {}).notaRecado).cierre ? 'cierre' : (ap.caso.recadoModo || 'favor');
  const largoPedido = ap.caso.extension === 'corto' ? 'corto' : 'normal';
  const g = grupoDeRecado({ modo, largo: largoPedido, d, lista });
  if (!g.candidatas.length) return no(`ninguna plantilla del modo ${modo} pasó la revisión` + (g.fallidas.length ? ': ' + g.fallidas.join(' | ') : ''), { fallidas: g.fallidas });
  const yoNombres = [d.yo, d.yoPila];
  const refCode = codigoRef(ap.ref10 || ap.semilla);
  const cliCode = codigoCli(ap.caso.numCliente || ap.caso.nombre);
  // El mismo cliente por la ficha (con cuenta) y por el número libre (casi
  // siempre sin ella): también por su nombre.
  const nomCode = codigoNom(claveNombreCliente(ap.caso.nombre));
  const m = memoriaDelRecado(entrada, crudo, ahoraMs, { ref10: ap.ref10, refCode, cliCode, nomCode, yoNombres, lista });
  // Las que no ceden, en este orden: no repetirle a ESTE teléfono antes de
  // agotar el grupo; al empezar otra vuelta, no darle las últimas que recibió;
  // y no darle a otra referencia del mismo cliente, hoy, la misma (la que se le
  // generó o se le mandó). Si en el largo pedido no queda ninguna que cumpla
  // las tres (grupos chicos, dos o tres referencias de un cliente el mismo
  // día), el otro largo del mismo modo, como cuando el grupo queda vacío; si
  // tampoco, gana no repetirle al teléfono (elegirRecado).
  const mismo = new Set(m.mismoClienteHoy);
  const bloqueado = grupo => {
    const { ya, orden } = vueltaDe(grupo.candidatas, m.secuencia);
    let v = grupo.candidatas.filter(x => !ya.has(x.p.id));
    if (!v.length) { const ult = ultimasDe(orden, grupo.candidatas.length); v = grupo.candidatas.filter(x => !ult.has(x.p.id)); }
    return !v.some(x => !mismo.has(x.p.id));
  };
  let grupo = g, cambioDeLargo = '';
  if (!ignorarHistoria && bloqueado(g)) {
    const otro = grupoDeRecado({ modo, largo: g.largo === 'corto' ? 'normal' : 'corto', d, lista });
    if (otro.candidatas.length && otro.largo !== g.largo && !bloqueado(otro)) { grupo = otro; cambioDeLargo = `en ${g.largo} ya no quedaba una sin repetirle (ni su última) ni de otra referencia del mismo cliente hoy`; }
  }
  const el = elegirRecado({ candidatas: grupo.candidatas, m, semilla: ap.semilla, fecha, modo, largo: grupo.largo, refCode, cliCode, nomCode, ahoraMs, yoNombres, ignorarHistoria });
  return {
    de: 'recado', id: el.id, modo, largo: grupo.largo, texto: el.texto,
    // Los nombres que van en el texto: no se quedan en la memoria de variedad de todos los recados.
    nombres: [d.cli, d.tnRef].filter(Boolean), yoNombres,
    palancas: [PALANCA_RECADO + el.id, PALANCA_RECADO_YA + escribirEstado(el.estado)],
    revision: { ok: true, criticos: [], avisos: [], resultados: [],
                resumen: `✅ Banco de recados (${el.id}): la plantilla con los datos, revisada (verificarRecado y el guardarraíl del recado), sin modelo.` },
    diag: { id: el.id, modo, largo: grupo.largo, largoPedido, ...(cambioDeLargo ? { cambioDeLargo } : {}), franja: d.franja, nombreRef: d.tnRef ? 'sí' : 'no', porqueSinNombreRef: d.tnRef ? '' : ap.porqueRef,
            cliente: ap.cliSeguro ? 'trato y pila' : 'nombre completo', porqueCliente: ap.porqueCli, telefonoRef: ap.ref10 ? 'sí' : 'no',
            fallidas: [...g.fallidas, ...(grupo !== g ? grupo.fallidas : [])], ...el.diag },
  };
}

/**
 * La entrada que lee el prompt del modelo cuando el banco no escribe el recado
 * (promptRecado): solo el nombre de la referencia cambia, por el de
 * nombreRefParaSaludo («señorita Andrea», o vacío). Con el interruptor apagado,
 * o fuera del recado, la misma entrada.
 */
export function entradaParaElModelo(entrada) {
  if (!RECADOS_BANCO || !esRecadoEntrada(entrada)) return entrada;
  const o = entrada.opciones || {};
  if (!String(o.nombreRef == null ? '' : o.nombreRef).trim()) return entrada;
  const tnRef = nombreRefParaSaludo(o.nombreRef).tnRef;
  return tnRef === o.nombreRef ? entrada : { ...entrada, opciones: { ...o, nombreRef: tnRef } };
}

/**
 * La memoria que escribe el servidor después del recado del banco, sin los
 * nombres del cliente ni de la referencia en la memoria de variedad de TODOS
 * los recados ('iaVar:recado'): variedadNormalizarIA solo cambia por NOMBRE las
 * dos palabras que siguen a señor/señora/señorita, y el resto («la señorita
 * NOMBRE Alvarez», «Alvarez Sifuentes Elidia Lizbeth» sin trato) viajaría en
 * [FÓRMULAS QUEMADAS] al prompt del recado de otra persona (la clase de fallo
 * de la v421). Cada palabra de esos nombres, en lo guardado, pasa a NOMBRE.
 */
export function variedadSinNombresRecado(memoriaEscrita, nombres, yoNombres = []) {
  const k = 'iaVar:recado';
  if (!memoriaEscrita || typeof memoriaEscrita[k] !== 'string') return memoriaEscrita;
  const delGestor = new Set(yoNombres.filter(Boolean).join(' ').split(/\s+/).map(sinAcentos));
  const NO = new Set(['el', 'la', 'los', 'las', 'de', 'del', 'y', 'señor', 'señora', 'señorita']);
  const palabras = [...new Set((nombres || []).filter(Boolean).join(' ').split(/\s+/).filter(w => w.length > 1 && !NO.has(sinAcentos(w)) && !delGestor.has(sinAcentos(w))))];
  if (!palabras.length) return memoriaEscrita;
  try {
    const v = JSON.parse(memoriaEscrita[k]);
    if (!v || typeof v !== 'object') return memoriaEscrita;
    const esc = x => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp('(?<![\\p{L}\\p{N}])(?:' + palabras.sort((a, b) => b.length - a.length).map(esc).join('|') + ')(?![\\p{L}\\p{N}])', 'gu');
    // Lo guardado va recortado a 110 caracteres: la última palabra puede ser
    // el principio de un apellido («…localizar a NOMBRE Sifu»).
    const cola = x => x.replace(/(?<![\p{L}\p{N}])([\p{L}]{2,})$/u, (m, w) => (palabras.some(p => p.length > w.length && p.startsWith(w)) ? 'NOMBRE' : m));
    const quitar = x => (typeof x === 'string' ? cola(x.replace(rx, 'NOMBRE')).replace(/NOMBRE(?:\s+(?:de|del|la|las|los|y)?\s*NOMBRE)+/g, 'NOMBRE') : x);
    const limpia = { ...v, a: Array.isArray(v.a) ? v.a.map(quitar) : v.a, c: Array.isArray(v.c) ? v.c.map(quitar) : v.c };
    const nuevo = JSON.stringify(limpia);
    return nuevo === JSON.stringify(v) ? memoriaEscrita : { ...memoriaEscrita, [k]: nuevo };
  } catch (e) { return memoriaEscrita; }
}
