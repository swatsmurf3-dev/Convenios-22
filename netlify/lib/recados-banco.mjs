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
//   sin_noche             (opcional) true si no va de las 19:00 en adelante
//                         («¿Cómo va su día?», «No tiene que ser hoy»)
//   texto                 con huecos
// Nada de aquí ni de la herramienta (herramientas/recados-banco.mjs) conoce
// sus ids: cualquier conjunto que cumpla el formato funciona igual. Cada modo
// y largo necesita al menos dos sin requiere_nombre_ref, también de noche
// (sin nombre seguro de la referencia, una sola daría siempre el mismo texto).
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
//                      artículo ni trato, en el orden en que se dice («TORRES
//                      REYNA JUAN MANUEL» → «Juan Manuel Torres Reyna»; «MA.»
//                      es «Maria»). Sin anotaciones («(vive con su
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
// Del Angel Hernandez», «Maria Lucas Perez» → «Andrea», «Maria»); si no lo
// abre, lo que se tomó por pila es un apellido («XOCHITL MARTIN LOPEZ» daba
// «señor Martin») y va sin nombre. Un trato tecleado al principio («Sra.
// Andrea») no cuenta. Seguro: «señorita Andrea». No seguro: sin nombre. Nunca
// sus apellidos.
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
// bloqueó» frenan; «no sabe quién es», «no es su familiar» van a cierre; «el
// número de ella ya no entra», «su cel ya no funciona» van a teléfono muerto,
// pero no si la nota nombra a la referencia ni si la llamada sí entró).
// «ella no contestó» no cambia el texto a «otra vez». El TEXTO de la nota
// nunca entra al mensaje. Las plantillas con sin_noche no salen de las 19:00
// en adelante.
// EL FRENO POR REFERENCIA (frenoPorReferencia, en frenoDelRecado antes de todo
// y aquí sin el crudo): con lo que ese teléfono ya recibió del banco, después
// de un cierre no sale nada; si la nota dice que no contestó y ya recibió un
// recado, no se insiste; y del «quedó de avisarle» sale uno por cliente. El
// aviso, sin recado ni del modelo (r-ley: un recado y a lo más un seguimiento).
// El largo:
// Extensión «Corto» → corto; Normal y Detallado → normal; si no queda ninguna
// del largo, el otro largo del mismo modo.
//
// LA REVISIÓN (verificarRecado): sin huecos sueltos, «undefined», cifras, «!»,
// «Controla» ni «cobranza», ni «no hace falta que me responda» (Angel, r5); el guardarraíl del teléfono con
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
//     'recado', que ya llegan en la entrada), si queda alguna. La apertura es
//     lo que viene después del saludo, la cortesía y la presentación
//     (arranqueRecado): presentarse igual no es «empezar igual». Y entre las
//     que quedan, la que menos ha salido hoy a otras referencias (con «lo
//     último» a secas, la misma salía tres veces en el día y otras ninguna).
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
import { nombrePilaIA, tratoIA, revisarNombreRefIA, leerNotaRecadoIA, soloApellidoIA, esPilaIA } from '../../www/ia-nucleo.js';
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
// Las escribió aparte el equipo de textos con la voz de Angel (sus 60
// mensajes aprobados y herramientas/banco-angel-ejemplos.md) y pasaron tres
// revisiones de voz, ley y variedad y una verificación final (el archivo de
// entrega, banco-recados-final.json, fuera del repo, trae además de dónde sale
// cada una, su forma y las notas). Angel todavía NO las ha votado. El texto de
// cada una se puede cambiar sin tocar nada más: el formato lo revisan
// revisarPlantillasRecado y herramientas/recados-banco.mjs, y nada de aquí
// conoce sus ids. Los ids
// tienen huecos (f10 y f17 se retiraron en la verificación final) y no se
// renumeran: el id viaja en la memoria del teléfono ('recado:', 'recado-ya:').
// Las de favor y teléfono muerto se presentan antes de pedir; las de quedó de
// avisarle se identifican corto ({yoPila}); los cierres no nombran al cliente
// ni piden nada.
export const PLANTILLAS_RECADO = [
  // ── favor (sin nota o con una nota sin señal) ──
  { id: 'f01', modo: 'favor', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: 'Hola, {saludo}{aRef}. Le escribe {yo}, de Banco Azteca. ¿Tiene oportunidad de comentarle a {cli} que me busque por este mismo número? Se lo pregunto a usted porque su número me aparece como referencia y hasta ahora no he podido comunicarme directamente. Entiendo que quizá ya no se hablen seguido o que no le sea posible; si es así, no hay problema. Que tenga {adios}.' },
  { id: 'f02', modo: 'favor', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente', sin_noche: true,
    texto: '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. ¿Cómo va su día? Quise localizar a {cli} y, como no he logrado comunicarme directamente, le escribo a usted, porque su número me aparece como referencia. Si tiene oportunidad de hablarle, ¿podría comentarle que me busque por este mismo número? Y si no tienen trato seguido o no le es posible, también está bien. No tiene que ser hoy; puede ser cuando se dé la ocasión. Que tenga {adios}.' },
  { id: 'f03', modo: 'favor', largo: 'normal', requiere_nombre_ref: true, adios: 'excelente',
    texto: '{Saludo}. Mi nombre es {yo}, soy de Banco Azteca. Si le escribo a usted, {tnRef}, es porque su número me aparece como referencia de {cli} y todavía no he podido comunicarme. No quisiera incomodarle, así que lo único sería que usted le avise que me busque por este mismo número. Si no se puede, también está bien. Que tenga {adios}.' },
  { id: 'f04', modo: 'favor', largo: 'normal', requiere_nombre_ref: true, adios: 'excelente',
    texto: 'Hola, {tnRef}, {saludo}. Soy {yo}, de Banco Azteca. Tengo su número como referencia de {cli} y quise escribirle a usted. Quería saber si tiene oportunidad de avisarle que me busque por este mismo número, porque hasta el momento no he logrado hablarle. Y si no le es posible, no hay problema. Que tenga {adios}.' },
  { id: 'f05', modo: 'favor', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: 'Hola{aRef}, {saludo}. Quizá no reconozca este número; soy {yo}, de Banco Azteca. Le escribo porque su número me aparece como referencia de {cli} y directamente no he logrado comunicarme. ¿Podría pasarle el recado de que me busque por este mismo número? Si no llegan a coincidir o prefiere no hacerlo, también está bien. Que tenga {adios}.' },
  { id: 'f06', modo: 'favor', largo: 'normal', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: 'Hola, ¿cómo está? {Saludo}{aRef}. No he logrado comunicarme con {cli} y usted me aparece como referencia, así que quise escribirle. Mi nombre es {yo}, soy de Banco Azteca. ¿Tendrá oportunidad de decirle que me busque por este mismo número? Con eso es más que suficiente. Si no se le facilita, no hay problema. Que tenga {adios}.' },
  { id: 'f07', modo: 'favor', largo: 'normal', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: '{Saludo}{aRef}. Soy {yoPila}, de Banco Azteca. Hoy intenté hablar con {cli} y no fue posible; como su número me aparece como referencia, le escribo a usted por este medio. Si no tienen mucho trato o no se da la ocasión, también está bien. Y si en algún momento coinciden, coméntele por favor que me busque por este mismo número. Que tenga {adios}.' },
  { id: 'f08', modo: 'favor', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: 'Hola, ¿qué tal? {Saludo}{aRef}. Me estoy poniendo en contacto con usted porque su número me aparece como referencia de {cli} y hasta ahora no he logrado hablarle. Soy {yo}, de Banco Azteca. No sé si todavía se hablan; si es así, ¿podría decirle que me escriba o me marque por este mismo número cuando pueda? Y si ya no tienen trato o no le es posible, no hay ningún problema. Que tenga {adios}.' },
  { id: 'f09', modo: 'favor', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: '{Saludo}{aRef}. ¿Cómo está? Como no he podido hablar por teléfono con {cli} y usted me aparece como referencia, preferí escribirle directamente. Soy {yo}, de Banco Azteca. Si llega a hablarle y le es posible, dígale que me escriba por este mismo número; y si ya no tienen comunicación, no hay problema. Que tenga {adios}.' },
  { id: 'f11', modo: 'favor', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: '{Saludo}{aRef}. Preferí escribirle a usted porque me aparece como referencia de {cli} y no he podido comunicarme directamente. Soy {yoPila}, de Banco Azteca. Más que nada quería saber si puede comentarle que me escriba por este mismo número cuando tenga oportunidad. Puede que tarden en coincidir, y si es así, también está bien; no quisiera ponerle en un compromiso. Que tenga {adios}.' },
  { id: 'f12', modo: 'favor', largo: 'normal', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: 'Hola{aRef}, ¿cómo está? {Saludo}. Quería ponerme en contacto con {cli}, pero no he podido; usted me aparece como referencia y por eso le escribo por aquí. Soy {yoPila}, de Banco Azteca. Es nada más un recado, sin ninguna prisa. Si tiene oportunidad, solamente sería decirle que me busque por este mismo número; y si ya no conviven o se le complica, también está bien. Que tenga {adios}.' },
  { id: 'f13', modo: 'favor', largo: 'corto', requiere_nombre_ref: false, adios: 'excelente',
    texto: 'Hola, ¿qué tal? {Saludo}{aRef}. Por teléfono no he logrado hablar con {cli} y, como usted me aparece como referencia, le dejo este mensaje. Soy {yo}, de Banco Azteca. ¿Podría avisarle que me escriba por este mismo número? Si ya no se hablan o no puede, no hay problema. Que tenga {adios}.' },
  { id: 'f14', modo: 'favor', largo: 'corto', requiere_nombre_ref: false, adios: 'excelente',
    texto: '{Saludo}{aRef}. No sé si usted tenga trato con {cli}; su número me aparece como referencia y no he tenido manera de comunicarme. Soy {yo}, de Banco Azteca. Si llega a verle, dígale por favor que me escriba por este mismo número; y si no tiene oportunidad, también está bien. Que tenga {adios}.' },
  { id: 'f15', modo: 'favor', largo: 'corto', requiere_nombre_ref: true, adios: 'excelente',
    texto: 'Hola, {tnRef}. {Saludo}. Soy {yo}, de Banco Azteca. Su número me aparece como referencia de {cli}. Si llega a hablarle, ¿le podría comentar que me busque por este mismo número? No quiero quitarle mucho tiempo; si no es posible, también está bien. Que tenga {adios}.' },
  { id: 'f16', modo: 'favor', largo: 'corto', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: 'Hola, ¿cómo está? {Saludo}{aRef}. Soy {yo}, de Banco Azteca. Usted me aparece como referencia de {cli}; si tiene oportunidad de verle en estos días, bastaría con comentarle que me escriba por este mismo número. Y si no coinciden o no se le facilita, también está bien. Que tenga {adios}.' },
  { id: 'f18', modo: 'favor', largo: 'corto', requiere_nombre_ref: false, adios: 'excelente',
    texto: '{Saludo}{aRef}. ¿Cómo está? Soy {yoPila}, de Banco Azteca. ¿Podría avisarle a {cli} que me escriba por este mismo número? Quise preguntarle a usted porque su número me aparece como referencia. Si no se da la ocasión o prefiere no hacerlo, no hay problema. Que tenga {adios}.' },
  // ── telefono-muerto (la nota dice apagado, fuera de servicio, buzón…) ──
  { id: 't01', modo: 'telefono-muerto', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: 'Hola, {saludo}{aRef}. Soy {yo}, de Banco Azteca. Marqué al número que tengo de {cli} y la llamada no entra; usted me aparece como referencia y por eso le escribo. No quiero asumir que todavía se hablan. Si tiene oportunidad de verle, ¿le podría decir que me escriba por este mismo número? Y si no puede, también está bien. Que tenga {adios}.' },
  { id: 't02', modo: 'telefono-muerto', largo: 'normal', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: '{Saludo}{aRef}. Le escribo porque usted me aparece como referencia de {cli} y el número que tengo ya no entra. Mi nombre es {yo}, soy de Banco Azteca. Quizá usted tenga oportunidad de verle o de hablarle, y en ese caso solamente sería avisarle que me busque por este mismo número. Si ya no tienen comunicación o no se puede, no hay problema. Que tenga {adios}.' },
  { id: 't03', modo: 'telefono-muerto', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: '{Saludo}{aRef}. ¿Cómo está? Le escribe {yo}, de Banco Azteca. Me gustaría saber si tiene oportunidad de comentarle a {cli} que me busque por este mismo número, porque el teléfono que tengo ya no está disponible y su número me aparece como referencia. Si ya no se tratan o no es buen momento, de cualquier forma está bien. Que tenga {adios}.' },
  { id: 't04', modo: 'telefono-muerto', largo: 'corto', requiere_nombre_ref: false, adios: 'excelente',
    texto: 'Hola{aRef}, {saludo}. Soy {yoPila}, de Banco Azteca. Con el número que tengo de {cli} ya no logro comunicarme, y como usted me aparece como referencia, le escribo. Si ya no conviven o no se puede, está bien; y si coinciden en estos días, dígale por favor que me busque por este mismo número. Que tenga {adios}.' },
  { id: 't05', modo: 'telefono-muerto', largo: 'corto', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: 'Hola, {saludo}{aRef}. Mi nombre es {yo}, soy de Banco Azteca. Le marqué a {cli} y no fue posible comunicarme; su número me aparece como referencia y por eso le escribo. ¿Le puede avisar que me escriba por este mismo número? Si no se puede o ya no tienen trato, no hay problema. Que tenga {adios}.' },
  // ── quedo-de-avisarle (la nota dice que quedó de avisarle) ──
  { id: 'q01', modo: 'quedo-de-avisarle', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: 'Hola, {saludo}{aRef}. Gracias por decirme que le avisaría a {cli}. Soy {yoPila}, de Banco Azteca. Le escribo porque hasta hoy no he logrado comunicarme directamente. Si en estos días llegan a hablar, solamente sería comentarle que me busque por este mismo número. Y si todavía no se ha dado la ocasión, también está bien; no hay ninguna prisa. Que tenga {adios}.' },
  { id: 'q02', modo: 'quedo-de-avisarle', largo: 'normal', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: '{Saludo}{aRef}. Le escribe {yoPila}, de Banco Azteca. Como me comentó que usted podía avisarle a {cli}, me pongo en contacto porque todavía no hemos podido hablar directamente. Si se da la ocasión de verle, coméntele por favor que me marque por este mismo número cuando pueda. Si no ha tenido oportunidad, no hay ningún problema. Que tenga {adios}.' },
  { id: 'q03', modo: 'quedo-de-avisarle', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: 'Hola, {saludo}{aRef}. ¿Cómo está? Por si no tiene guardado este número, soy {yoPila}, de Banco Azteca. Usted amablemente se ofreció a pasarle el recado a {cli}, y hasta el momento no me ha sido posible hablarle. Si en estos días coinciden, me haría el favor de comentarle que me busque por este mismo número. Si no se ha podido, también está bien. Que tenga {adios}.' },
  { id: 'q04', modo: 'quedo-de-avisarle', largo: 'corto', requiere_nombre_ref: false, adios: 'excelente',
    texto: '{Saludo}{aRef}. ¿Cómo está? Soy {yoPila}, de Banco Azteca. Le agradezco que me haya contestado y que se ofreciera a avisarle a {cli}. Si llega a hablarle, con que le diga que me busque por este mismo número es suficiente. Si no se llega a dar, no hay problema. Que tenga {adios}.' },
  { id: 'q05', modo: 'quedo-de-avisarle', largo: 'corto', requiere_nombre_ref: false, adios: 'excelente',
    texto: 'Hola, ¿qué tal? {Saludo}{aRef}. Todavía no he logrado comunicarme con {cli}, y le agradezco que se haya ofrecido a avisarle. Soy {yoPila}, de Banco Azteca. Si llegan a hablar, dígale nada más que me busque por este mismo número. Y si no han coincidido, no hay problema. Que tenga {adios}.' },
  // ── cierre (no la trata, no la conoce, número equivocado: no se pide nada) ──
  { id: 'c01', modo: 'cierre', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: 'Hola, {saludo}{aRef}. Le agradezco mucho que se haya tomado el tiempo de contestarme. Con su respuesta ya no voy a seguir buscando por este número. Disculpe la molestia que le haya podido causar mi mensaje; no era mi intención incomodarle. Ya no le escribiré por este motivo. Que tenga {adios}.' },
  { id: 'c02', modo: 'cierre', largo: 'normal', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: '{Saludo}{aRef}. Gracias por contestarme y por avisarme. Perdone la molestia; sé que no es algo que le corresponda. Por lo que me comenta, entiendo que por aquí no voy a encontrar a quien busco, y prefiero saberlo a quedarme con la duda. A partir de ahora ya no le escribo por esto. Que tenga {adios}.' },
  { id: 'c03', modo: 'cierre', largo: 'normal', requiere_nombre_ref: false, adios: 'excelente',
    texto: 'Hola{aRef}, {saludo}. Muchas gracias por contestarme; fue muy amable de su parte. Entiendo que no esperaba recibir un mensaje de un número que no conoce; disculpe la molestia. No le escribiré más mensajes como este. Que tenga {adios}.' },
  { id: 'c04', modo: 'cierre', largo: 'corto', requiere_nombre_ref: false, adios: 'excelente',
    texto: '{Saludo}{aRef}. Muchas gracias por avisarme. Con lo que me comenta ya me queda claro, y no quiero quitarle más tiempo. Una disculpa por el mensaje; ya no le molesto más con esto. Que tenga {adios}.' },
  { id: 'c05', modo: 'cierre', largo: 'corto', requiere_nombre_ref: false, adios: 'muy-buen',
    texto: 'Hola, {saludo}{aRef}. Muchas gracias por contestar mi mensaje y por su amabilidad. Disculpe que le haya escrito sin conocerle. Con lo que me dice, ya no le escribo más por este motivo. Que tenga {adios}.' },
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
  // la vas a saludar». Un trato tecleado al principio («Sra. Andrea», «Doña
  // Andrea») no cuenta para el orden.
  // Si la pila NO abre el nombre, lo que nombrePilaIA tomó por pila es un
  // apellido: «XOCHITL MARTIN LOPEZ» daba «señor Martin» y «ALMA DELIA REYNA
  // LOPEZ», «señorita Reyna» (no conoce Xóchitl ni Alma y toma la palabra que
  // sí conoce). Sin nombre. «Perez Andrea», tecleado al revés, también sale sin
  // nombre: es lo seguro.
  // Si la pila ABRE el nombre:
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
  const sinTrato = nombre.replace(/^(?:se[nñ]or(?:ita|a)?|sr(?:it)?a?\.?|srta\.?|don|do[nñ]a)\s+/i, '');
  const abre = sinAcentos(sinTrato) === sinAcentos(pila.pila) || sinAcentos(sinTrato).startsWith(sinAcentos(pila.pila) + ' ');
  if (!abre) return vacio(`la pila («${pila.pila}») no abre el nombre: en el orden del archivo del banco es apellido`);
  const unidades = unidadesDe(sinTrato.split(/\s+/));
  if (unidades.length >= 3) {
    const caben = unidades.slice(0, unidades.length - 2).flat().length;
    const t = saludo.split(/\s+/);
    if (t.length > caben) saludo = t.slice(0, caben).join(' ');
  }
  // Y si aun así queda María, Juan, José o Ana con un nombre del otro género
  // («Maria Lucas Perez Garcia»: cuatro unidades, dos caben), lo segundo es
  // apellido: solo el primero. «Maria Jose» y «Jose Maria» sí son un nombre.
  const ts = saludo.split(/\s+/);
  const g0 = generoDe(ts[0]);
  if (ts.length > 1 && COMPUESTOS_PILA.has(sinAcentos(ts[0])) && !/^(?:maria jose|jose maria)\b/.test(sinAcentos(saludo))
      && ts.slice(1).some(w => { const g = generoDe(w); return g !== 'n' && g0 !== 'n' && g !== g0; })) saludo = ts[0];
  const inseguro = nombreInseguro(pila.pila, pila.pila, trato);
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
 * trato, en el orden en que se dice. { cli, seguro, porque }.
 */
export function clienteAnteTercero(c) {
  // «MA.» y «MA» son María en los archivos del banco: «Ma. del Carmen» se leía
  // como copiado del sistema.
  const nombre = limpiarNombreCliente(c && c.nombre).replace(/(^|\s)MA(?:\.\s*|(?=\s))/gi, '$1Maria ').replace(/\s+/g, ' ').trim();
  // Sin pila segura y en orden apellido-nombre («TORRES REYNA JUAN MANUEL»,
  // «ALVAREZ SIFUENTES ELIDIA LIZBETH»: la primera palabra es solo apellido,
  // soloApellidoIA: apellido conocido y no nombre de pila), el nombre completo
  // va en el orden en que se dice: los dos primeros apellidos al final. No se
  // quita ni se agrega una palabra. Con partícula al principio («Del Angel
  // Hernandez Maria») se queda como está. La segunda palabra también tiene que
  // poder ser apellido: si es un nombre de pila conocido («ALVAREZ JUAN
  // CARLOS», un solo apellido) mover dos daba «Carlos Alvarez Juan», así que
  // se queda como viene. Si no se conoce («Sifuentes») se toma por apellido,
  // porque casi todos llevan dos; el costo, un solo apellido con un nombre que
  // no está en la lista («ALVAREZ ELIDIA LIZBETH»), sale reordenado mal.
  const enOrden = () => {
    const u = unidadesDe(nombre.split(/\s+/).filter(Boolean));
    if (u.length < 3 || !soloApellidoIA(u[0][u[0].length - 1]) || esParticula(u[0][0])) return enTitulo(nombre);
    const segunda = u[1][u[1].length - 1];
    const ultimaDe = k => u[k][u[k].length - 1];
    // «TORRES REYNA JUAN MANUEL»: «Reyna» también es nombre, pero con cuatro y
    // las dos últimas nombres conocidos, el orden es apellido-apellido-nombre.
    const otroApellido = soloApellidoIA(segunda) || (!esPilaIA(segunda) && !esParticula(u[1][0]))
      || (u.length === 4 && esPilaIA(ultimaDe(2)) && esPilaIA(ultimaDe(3)));
    if (!otroApellido) return enTitulo(nombre);
    return enTitulo([...u.slice(2), ...u.slice(0, 2)].flat().join(' '));
  };
  const completo = enOrden();
  const pila = nombrePilaIA(nombre);
  let saludo = pila.seguro && pila.pila ? nombreParaSaludarIA(pila.pila) : '';
  const trato = saludo ? (tratoIA(pila.pila) || (/^maria\b/.test(sinAcentos(pila.pila)) ? 'señorita' : '')) : '';
  // «Juan y Maria Perez» daba el saludo «Juan y»: la partícula del final, fuera.
  const ts = saludo.split(/\s+/).filter(Boolean);
  while (ts.length && esParticula(ts[ts.length - 1])) ts.pop();
  saludo = ts.join(' ');
  const inseguro = saludo ? nombreInseguro(nombre, saludo, trato) : '';
  let seguro = !!saludo && !inseguro && (!!trato || !nombreDudoso(nombre));
  // Si empieza con un apellido («TORRES REYNA ELIDIA»), la pila tiene que ser
  // lo último: «Reyna» también es nombre y daba «la señorita Reyna Torres» a
  // quien se llama Elidia. Si no está al final, el nombre completo.
  if (seguro) {
    const pals = nombre.split(/\s+/).filter(Boolean).map(sinAcentos);
    const pp = String(pila.pila || '').split(/\s+/).filter(Boolean).map(sinAcentos);
    const alFinal = pp.length && pals.slice(-pp.length).join(' ') === pp.join(' ');
    if (soloApellidoIA(pals[0]) && !alFinal) seguro = false;
  }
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
  // v457 r5: Angel quiere que el recado diga que su número aparece como referencia.
  if (/\bno\s+(?:hace\s+falta|es\s+necesario|necesit\w+|tiene\s+que)\b[^.;]*(?:respond|contest|hacer\s+nada)/i.test(t)) mal.push('le dice que no hace falta responder (Angel no lo quiere)');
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
  // Con los nombres de los datos fuera: son de la persona, no del texto
  // («Tomas» es «tú tomas» para el detector de tuteo y tumbaba las 33).
  const palabrasDatos = [...new Set([ctx.cli, ctx.tnRef, ctx.yo, ctx.yoPila].filter(Boolean).join(' ').split(/\s+/)
    .filter(w => w && !/^(?:el|la|de|del|las|los|y|se[nñ]or(?:a|ita)?)$/i.test(w)))];
  const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const sinNombres = palabrasDatos.length ? t.replace(new RegExp('(?<![\\p{L}\\p{N}])(?:' + palabrasDatos.map(esc).join('|') + ')(?![\\p{L}\\p{N}])', 'gu'), 'Karla') : t;
  const g = validarSalidaIA(sinNombres, { contexto: 'mensajes', relacion: 'referencia', permitirCifras: false, cifrasEsperadas: [] });
  if (!g.ok) mal.push('guardarraíl: ' + g.criticos.map(c => c.id + ' · ' + c.detalle).join(' | '));
  return mal;
}

/**
 * Lo que está mal en el formato de un conjunto de plantillas ([] si nada).
 * La herramienta lo corre sobre PLANTILLAS_RECADO (y, con --plantillas, sobre
 * otro conjunto antes de pegarlo).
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
    if (p.sin_noche !== undefined && typeof p.sin_noche !== 'boolean') mal.push(`${quien}: sin_noche no es true ni false`);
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
      const sinNombre = delModo.filter(p => p.largo === largo && p.requiere_nombre_ref === false);
      if (sinNombre.length < 2) mal.push(`${modo}/${largo}: ${sinNombre.length} sin nombre de la referencia (hacen falta dos o más: sin nombre seguro, una sola sale siempre igual)`);
      // Y de noche, sin las que no van de noche (sin_noche).
      else if (sinNombre.filter(p => !p.sin_noche).length < 2) mal.push(`${modo}/${largo}: de noche quedan ${sinNombre.filter(p => !p.sin_noche).length} sin nombre de la referencia (sin_noche deja menos de dos)`);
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

// LO QUE NO CUENTA PARA «EMPIEZA IGUAL»: la cortesía suelta y la oración de
// presentación. Su voz abre con «Soy Angel…» en 27 de sus 30 primeros
// mensajes y aun así los leyó «completamente diferentes»: lo que él llama
// «empieza igual» es lo que viene DESPUÉS de presentarse. Con las cuatro
// palabras tras el saludo a secas, «Soy YO, de Banco…» chocaba entre seis
// plantillas y la única salida era pedir antes de decir quién escribe.
// (Sobre la oración ya sin acentos ni signos: «¿Cómo está?» → «como esta».)
const CORTESIA_RX = /^(?:hola )?(?:como esta|que tal|como va su dia)$/;
const PRESENTACION_RX = /^(?:(?:quiza no reconozca este numero|por si no tiene guardado este numero) )?(?:soy|le escribe|mi nombre es)(?: \S+){1,6}? (?:soy )?de banco azteca$/;
// La apertura de la memoria va recortada a 110 caracteres: una presentación
// que quedó a medias al final tampoco cuenta.
const PRESENTACION_CORTADA_RX = /^(?:quiza no reconozca|por si no tiene guardado|soy|le escribe|mi nombre es)(?: |$)/;
const plano = f => sinAcentos(f).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
/**
 * Las primeras cuatro palabras después del saludo, la cortesía y la
 * presentación (sin acentos ni signos, el gestor como YO): lo que distingue
 * cómo arranca un recado. Sirve igual para un texto entero y para una apertura
 * de la memoria de variedad (ya normalizada, recortada a 110 caracteres, y que
 * pudo perder el saludo corto: «Buenos días.» y «¿Cómo está?» no llegan a
 * guardarse). '' si no queda nada después de la presentación.
 */
export function arranqueRecado(texto, yoNombres = []) {
  let s = variedadNormalizarIA(String(texto || ''));
  for (const n of yoNombres.filter(Boolean).sort((a, b) => b.length - a.length)) s = s.split(n).join('YO');
  s = s.replace(/\bbuen[oa]s\s+(?:d[ií]as|tardes|noches)\b/gi, 'SALUDO');
  const frases = s.split(/(?<=[.?!])\s+/);
  let i = frases.findIndex(f => /SALUDO/.test(f));
  if (i < 0 && /^hola\b/i.test(frases[0] || '')) i = 0;
  let j = i + 1;
  for (; j < frases.length; j++) {
    const f = plano(frases[j]);
    if (CORTESIA_RX.test(f) || PRESENTACION_RX.test(f)) continue;
    if (j === frases.length - 1 && !/[.?!]$/.test(frases[j].trim()) && PRESENTACION_CORTADA_RX.test(f)) continue;
    break;
  }
  return plano(frases.slice(j).join(' ')).split(' ').filter(Boolean).slice(0, 4).join(' ');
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
  const { recibidos, mios, conHistorial } = recibidoPorElTelefono(entrada, crudo, ahoraMs, k.ref10, lista);
  // Lo que recibió, en orden y con repeticiones (de ahí sale la vuelta: vueltaDe).
  const secuencia = recibidos.map(x => x.id);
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
  // Cuántas veces salió hoy cada plantilla a OTRAS referencias (la generada y
  // las mandadas de cada una, sin contar dos veces la misma en una referencia).
  const usadasHoy = {};
  for (const e of estado) {
    if (e.r === k.refCode || !(e.t > 0 && fechaDe(e.t) === hoy)) continue;
    for (const id of new Set([e.id, ...(e.m || [])])) usadasHoy[id] = (usadasHoy[id] || 0) + 1;
  }
  const arranques = aperturas.slice(0, 3).map(a => arranqueRecado(a, k.yoNombres || [])).filter(Boolean);
  return { estado, secuencia, recibidos, descartadas, confirmada, soltada, conHistorial, mandadasHoy, mismoClienteHoy, recientes, arranques, idsPalancas, usadasHoy };
}

/**
 * Lo que se le mandó a ESTE teléfono del banco de recados, en orden y con
 * repeticiones: con el crudo, su historial con fechas (30 días); sin él, los
 * mensajes de la entrada (los cuatro últimos, sin fecha). Lo que no es del
 * banco (un recado del modelo, uno tecleado) no se reconoce y no cuenta.
 *   { recibidos: [{ id, texto, fecha }], mios (sus turnos), conHistorial }
 */
export function recibidoPorElTelefono(entrada, crudo, ahoraMs, ref10, lista = PLANTILLAS_RECADO) {
  const mem = (entrada && entrada.memoria) || {};
  let enviados = [...String(mem.misMensajes || '').matchAll(/^· "(.*)"$/gm)].map(m => ({ texto: m[1], fecha: 0 }));
  let mios = [], conHistorial = false;
  if (crudo && crudo.memoria && typeof crudo.memoria === 'object' && String(ref10 || '').length === 10) {
    const clave = 'iaHistorial:tel:' + ref10;
    // La hoja manda la llave aunque esté vacía (null): entonces se sabe que no hay nada mandado.
    conHistorial = Object.prototype.hasOwnProperty.call(crudo.memoria, clave);
    const crudos = turnosDesdeIA(typeof crudo.memoria[clave] === 'string' ? crudo.memoria[clave] : null);
    mios = (Array.isArray(crudos) ? turnosVigentesIA(crudos, ahoraMs) : []).filter(t => t && t.quien === 'gestor' && t.texto);
    if (conHistorial) enviados = mios.map(t => ({ texto: String(t.texto), fecha: Number(t.fecha) || 0 }));
  }
  const recibidos = enviados.map(x => ({ ...x, id: idDeRecado(x.texto, lista) })).filter(x => x.id);
  return { recibidos, mios, conHistorial };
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
 *   nombres     los del cliente y la referencia que van en el texto (para
 *               reconocer la apertura como la guarda el servidor)
 *   ignorarHistoria  solo para la prueba negativa (la selección vieja: el orden
 *               de la semilla sin mirar lo que recibió)
 */
export function elegirRecado({ candidatas, m, semilla, fecha, modo, largo, refCode, cliCode, nomCode = '', ahoraMs = 0, yoNombres = [], nombres = [], ignorarHistoria = false }) {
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
  // Otra apertura: el arranque después del saludo, la cortesía y la
  // presentación (arranqueRecado), de la apertura como la guardan el teléfono
  // y el servidor (aperturasDeRecado: este, con los nombres como NOMBRE).
  const arranquesDe = x => aperturasDeRecado(x.texto, nombres, yoNombres).map(a => arranqueRecado(a, yoNombres)).filter(Boolean);
  filtrar('lo último que salió a otra referencia', x => !recientes.has(x.p.id) && !arranquesDe(x).some(a => m.arranques.includes(a)));
  // Entre las que quedan, la que menos ha salido hoy a otras referencias: con
  // solo «lo último», la misma salía tres veces en el día y otras ninguna.
  const vecesHoy = x => (m.usadasHoy || {})[x.p.id] || 0;
  const menos = Math.min(...pool.map(vecesHoy));
  filtrar('la que menos ha salido hoy', x => vecesHoy(x) === menos);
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
// El teléfono del cliente que no sirve, como lo escribe el gestor: leerNotaRecadoIA
// solo reconoce «apagado», «fuera de servicio», «no existe», «buzón», «dado de
// baja» y «no entra la llamada»; «el número de ella ya no entra» o «su cel ya
// no funciona» daban un favor que no decía por qué. Con el teléfono nombrado en
// la nota (un «no entra» suelto puede ser otra cosa: «no entra a trabajar») y
// en la misma oración: sin cruzar coma, punto, punto y coma ni « pero » («contestó
// la llamada pero dijo que no sirve de nada» no es un teléfono muerto). Ni
// «llamada» ni «sirve» cuentan: una llamada que entró no es un número muerto.
const NOTA_TEL_MUERTO_RX = new RegExp([
  '\\b(?:numero|telefono|tel|cel|celular|whats|whatsapp)\\b(?:(?! pero )[^.,;]){0,40}\\bno (?:le |me )?(?:entra|entran|funciona|existe|suena)\\b',
  '\\bno (?:le |me )?entran? (?:la |las )?llamadas?\\b',
].join('|'));
// La nota que habla de la REFERENCIA («le marqué a la referencia y su número no
// entra», «el teléfono de la ref no funciona»): el teléfono que no sirve puede
// ser el de ella, y el teléfono muerto le afirmaría algo falso del cliente.
const NOTA_NOMBRA_REF_RX = /\bref(?:erencias?)?\b/;
// El aviso es el mismo de leerNotaRecadoIA (una sola redacción).
const FRENO_RECADO = leerNotaRecadoIA('pidió que no le escriba').freno;
/**
 * Lo que la nota del recado decide: { freno, cierre, telMuerto, telDeLaRef,
 * ellaNoContesto }. freno: el aviso (no hay recado); cierre: no la trata (el
 * modo cierre, que no pide nada); telMuerto: el teléfono del cliente no sirve
 * (teléfono muerto, si la nota no dice antes que no la trata o que quedó de
 * avisarle); telDeLaRef: dice que un teléfono no sirve pero nombra a la
 * referencia (no se sabe de quién es: favor, que no afirma nada del teléfono);
 * ellaNoContesto: la referencia no contestó el recado (leerNotaRecadoIA).
 */
export function leerNotaDelRecado(nota) {
  const base = leerNotaRecadoIA(String(nota == null ? '' : nota));
  const t = sinAcentos(String(nota == null ? '' : nota)).replace(/\s+/g, ' ').trim();
  const freno = base.freno || (t && NOTA_NO_ESCRIBIR_RX.test(t) ? FRENO_RECADO : '');
  const telAlguno = !freno && (base.senales.includes('telefono-muerto') || (!!t && NOTA_TEL_MUERTO_RX.test(t)));
  const deLaRef = telAlguno && NOTA_NOMBRA_REF_RX.test(t);
  return { freno, cierre: !freno && (base.modo === 'cierre' || (!!t && NOTA_SIN_TRATO_RX.test(t))),
           telMuerto: telAlguno && !deLaRef, telDeLaRef: deLaRef,
           ellaNoContesto: !freno && base.senales.includes('ella-no-contesto') };
}
/**
 * El modo del recado: el de casoGestorIA (cierre, quedó de avisarle, teléfono
 * muerto, favor, en ese orden), con el cierre y el teléfono muerto también por
 * las frases que leerNotaRecadoIA no reconoce (leerNotaDelRecado). Si la nota
 * dice que un teléfono no sirve pero nombra a la referencia, favor: el
 * teléfono muerto le afirmaría algo del cliente que quizá es de ella.
 */
export function modoDelRecado(nota, modoCaso = 'favor') {
  if (nota.cierre) return 'cierre';
  if (modoCaso === 'telefono-muerto' && nota.telDeLaRef) return 'favor';
  if (modoCaso === 'favor' && nota.telMuerto) return 'telefono-muerto';
  return modoCaso;
}

// ═════════════════════════════════════════════════════════════════
// EL FRENO POR REFERENCIA
// ═════════════════════════════════════════════════════════════════
// Lo que ese teléfono ya recibió del banco (su historial, reconocido por la
// huella de cada plantilla) decide si se le vuelve a escribir. Es la lectura
// prudente de r-ley: «un recado, y a lo más un seguimiento corto si quedó de
// avisarle. Si no contestó, no se insiste. Si dice que no conoce a la persona
// o que no le escriban, se cierra para siempre» (Disposición CONDUSEF, DOF
// 14-oct-2022, art. 132 fr. XXII; LFPDPPP art. 26). Sin el freno, la selección
// «sin repetir plantilla al mismo teléfono» le daba a la insistencia una cara
// nueva cada vez: un favor después del cierre que prometía no volver a
// escribir, otro favor por cada «no contestó», tres seguimientos seguidos.
//   · lo último que recibió es un cierre: nada más;
//   · la nota dice que ella no contestó y ya recibió un recado: no se insiste;
//   · ya recibió un «quedó de avisarle» por el mismo cliente: es el tope.
// Un cierre sí sale después de las dos últimas: no pide nada y es la manera de
// terminar. Lo que el banco no escribió (el modelo, lo tecleado) no se
// reconoce, y el historial dura 30 días.
const fechaCorta = ms => { const [, m, d] = fechaDe(ms).split('-'); return `${Number(d)}/${Number(m)}`; };
/** ¿Este recado guardado buscaba a este cliente? (como sale ahora, o por las palabras de su clave) */
function esDelCliente(texto, cli, nombre) {
  const t = ' ' + plano(texto) + ' ';
  const sinArt = plano(String(cli || '').replace(/^(?:el|la)\s+/, ''));
  if (sinArt && t.includes(' ' + sinArt + ' ')) return true;
  const clave = claveNombreCliente(nombre || '').split(' ').filter(Boolean);
  return clave.length > 0 && clave.every(w => t.includes(' ' + w + ' '));
}
/**
 * ¿Ya no se le escribe a ESTE teléfono? null si se puede; si no, { motivo,
 * aviso } (el aviso es el texto que ve el gestor: el freno, sin recado ni
 * memoria, como el de la nota).
 *   modo       el que saldría (modoDelRecado)
 *   nota       leerNotaDelRecado(...)
 *   recibidos  [{ id, texto, fecha }] lo que recibió del banco, en orden (recibidoPorElTelefono)
 *   cli, nombre  el cliente como va en el texto y como está guardado
 */
export function frenoPorReferencia({ modo, nota = {}, recibidos = [], cli = '', nombre = '', lista = PLANTILLAS_RECADO }) {
  const modoDe = id => (lista.find(p => p.id === id) || {}).modo || '';
  const cuando = r => (r.fecha > 0 ? `, el ${fechaCorta(r.fecha)}` : '');
  const ult = recibidos[recibidos.length - 1];
  if (ult && modoDe(ult.id) === 'cierre') {
    return { motivo: `lo último que recibió este teléfono es un cierre (${ult.id})`,
             aviso: `A este número ya se le mandó el recado de cierre (${ult.id}${cuando(ult)}), que le dice que ya no se le escribirá. No se genera otro recado.` };
  }
  if (modo === 'cierre') return null;
  if (nota.ellaNoContesto && ult) {
    return { motivo: `la nota dice que no contestó y ya recibió un recado (${ult.id})`,
             aviso: `La nota dice que no contestó, y a este número ya se le mandó un recado (${ult.id}${cuando(ult)}). Si no contestó, no se le insiste: no se genera otro.` };
  }
  const q = [...recibidos].reverse().find(x => modoDe(x.id) === 'quedo-de-avisarle' && esDelCliente(x.texto, cli, nombre));
  if (q) {
    return { motivo: `ya recibió un «quedó de avisarle» por este cliente (${q.id})`,
             aviso: `A este número ya se le mandó el seguimiento de «quedó de avisarle» por este cliente (${q.id}${cuando(q)}). Un seguimiento es el tope: no se genera otro recado.` };
  }
  return null;
}
/** El teléfono de la referencia (ficha: refTel; libre: el número al que se escribe; sin el crudo, solo el del número libre) y la semilla. */
function telefonoDeLaReferencia(c, o, crudo) {
  const h = crudo && crudo.hoja && typeof crudo.hoja === 'object' ? crudo.hoja : null;
  const tel = h ? (crudo.tipo === 'libre' ? h.telefono : h.refTel) : (c.origen === 'libre' ? o.telefono : '');
  const ref10 = String(tel == null ? '' : tel).replace(/\D/g, '').slice(-10);
  return { ref10: ref10.length === 10 ? ref10 : '', semilla: ref10.length === 10 ? 'tel:' + ref10 : 'ref:' + c.semilla + '|' + String(o.nombreRef || '') };
}

/**
 * El freno de un recado ('' si no hay, o si el interruptor está apagado): el
 * de la nota y el de la referencia (frenoPorReferencia, con el historial del
 * crudo). armar-prompt lo pregunta con el crudo antes de todo, así que también
 * para el recado que escribiría el modelo: en «Un número libre» no había freno
 * (desdeCrudoIA libre no lo pregunta) y el recado lo escribía el modelo aunque
 * la nota dijera que pidió que no le escriban.
 */
export function frenoDelRecado(entrada, { crudo = null, ahora } = {}) {
  if (!RECADOS_BANCO || !esRecadoEntrada(entrada)) return '';
  const o = entrada.opciones || {};
  const nota = leerNotaDelRecado(o.notaRecado);
  if (nota.freno) return nota.freno;
  // Si algo lanza aquí, armarRecadoBanco lanzará igual y el diagnóstico lo dice.
  try {
    const c = casoGestorIA(entrada, { ahora });
    if (!c || c.forma !== 'recado' || (c.origen !== 'ficha' && c.origen !== 'libre')) return '';
    const fechaAhora = ahora instanceof Date ? ahora : new Date(ahora == null ? Date.now() : ahora);
    const { ref10 } = telefonoDeLaReferencia(c, o, crudo);
    const { recibidos } = recibidoPorElTelefono(entrada, crudo, fechaAhora.getTime(), ref10);
    const f = frenoPorReferencia({ modo: modoDelRecado(nota, c.recadoModo || 'favor'), nota, recibidos, cli: clienteAnteTercero(c).cli, nombre: c.nombre });
    return f ? f.aviso : '';
  } catch (e) { return ''; }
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
  const { ref10, semilla } = telefonoDeLaReferencia(c, o, crudo);
  return { caso: c, d: { tnRef: ref.tnRef, cli: cl.cli, yo, yoPila: nombreParaSaludarIA(yo) || yo },
           ref10, semilla, porqueRef: ref.porque || '', cliSeguro: cl.seguro, porqueCli: cl.porque || '' };
}

/**
 * El grupo que sale: las plantillas del modo y el largo que sirven con estos
 * datos, ya armadas y revisadas. Si no queda ninguna del largo, las del otro
 * largo del mismo modo. { largo, candidatas, fallidas }.
 */
export function grupoDeRecado({ modo, largo, d, lista = PLANTILLAS_RECADO }) {
  const fallidas = [];
  // sin_noche: «¿Cómo va su día?» y «No tiene que ser hoy» no van de las 19:00 en adelante.
  const armar = l => lista.filter(p => p.modo === modo && p.largo === l && (!p.requiere_nombre_ref || d.tnRef) && !(p.sin_noche && d.franja === 'noche')).flatMap(p => {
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
 *   lista, ignorarHistoria, sinFreno: solo para las pruebas (otro conjunto de
 *          plantillas; la selección vieja que no mira lo que recibió y la que no
 *          frena por referencia, para las pruebas negativas)
 *   Con el freno por referencia, null y `porque.freno` con el aviso: no hay
 *   recado (ni del modelo).
 */
export function armarRecadoBanco(entrada, { ahora, crudo = null, porque = null, lista = PLANTILLAS_RECADO, ignorarHistoria = false, sinFreno = false } = {}) {
  const no = (motivo, extra = {}) => { if (porque && typeof porque === 'object') Object.assign(porque, { motivo }, extra); return null; };
  if (!RECADOS_BANCO) return no('interruptor apagado (CONVAU_RECADOS)');
  const ap = recadoAplica(entrada, { ahora, crudo });
  if (!ap.caso) return no(ap.motivo, ap.noEsRecado ? { noEsRecado: true } : {});
  const fechaAhora = ahora instanceof Date ? ahora : new Date(ahora == null ? Date.now() : ahora);
  const ahoraMs = fechaAhora.getTime();
  const { hora, fecha } = ahoraLocal(fechaAhora);
  const d = { ...ap.d, franja: franjaDeHora(hora) };
  // El modo de casoGestorIA, con lo que leerNotaDelRecado le suma (modoDelRecado).
  const nota = leerNotaDelRecado((entrada.opciones || {}).notaRecado);
  const modo = modoDelRecado(nota, ap.caso.recadoModo || 'favor');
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
  // El freno por referencia (con el crudo ya paró en armar-prompt; sin él, aquí).
  const fr = sinFreno ? null : frenoPorReferencia({ modo, nota, recibidos: m.recibidos, cli: d.cli, nombre: ap.caso.nombre, lista });
  if (fr) return no('freno por referencia: ' + fr.motivo, { freno: fr.aviso });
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
  const el = elegirRecado({ candidatas: grupo.candidatas, m, semilla: ap.semilla, fecha, modo, largo: grupo.largo, refCode, cliCode, nomCode, ahoraMs, yoNombres, nombres: [d.cli, d.tnRef].filter(Boolean), ignorarHistoria });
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
 * Lo que cambia cada palabra de esos nombres por NOMBRE en un texto guardado
 * (null si no hay nombres que quitar). Lo usan la memoria que escribe el
 * servidor y la selección, que compara la apertura de cada plantilla con las
 * guardadas (aperturasDeRecado).
 */
function quitarNombresRecado(nombres, yoNombres = []) {
  const delGestor = new Set(yoNombres.filter(Boolean).join(' ').split(/\s+/).map(sinAcentos));
  const NO = new Set(['el', 'la', 'los', 'las', 'de', 'del', 'y', 'señor', 'señora', 'señorita']);
  const palabras = [...new Set((nombres || []).filter(Boolean).join(' ').split(/\s+/).filter(w => w.length > 1 && !NO.has(sinAcentos(w)) && !delGestor.has(sinAcentos(w))))];
  if (!palabras.length) return null;
  const esc = x => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp('(?<![\\p{L}\\p{N}])(?:' + palabras.sort((a, b) => b.length - a.length).map(esc).join('|') + ')(?![\\p{L}\\p{N}])', 'gu');
  // Lo guardado va recortado a 110 caracteres: la última palabra puede ser
  // el principio de un apellido («…localizar a NOMBRE Sifu»).
  const cola = x => x.replace(/(?<![\p{L}\p{N}])([\p{L}]{2,})$/u, (m, w) => (palabras.some(p => p.length > w.length && p.startsWith(w)) ? 'NOMBRE' : m));
  return x => (typeof x === 'string' ? cola(x.replace(rx, 'NOMBRE')).replace(/NOMBRE(?:\s+(?:de|del|la|las|los|y)?\s*NOMBRE)+/g, 'NOMBRE') : x);
}
/**
 * Cómo se guarda la apertura de este texto en la memoria de variedad
 * (variedadConTextoIA): tal cual la guarda el teléfono y, con los nombres del
 * cliente y la referencia como NOMBRE, como la guarda el servidor
 * (variedadSinNombresRecado). La selección compara sus arranques con los de
 * las aperturas guardadas: con {cli} en las primeras cuatro palabras después
 * de presentarse («Quise localizar a {cli}»), una sola forma no reconocía la otra.
 */
export function aperturasDeRecado(texto, nombres = [], yoNombres = []) {
  const a = (variedadConTextoIA({ a: [], c: [] }, texto) || { a: [''] }).a[0] || '';
  const quitar = quitarNombresRecado(nombres, yoNombres);
  return quitar ? [...new Set([a, quitar(a)])] : [a];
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
  const quitar = quitarNombresRecado(nombres, yoNombres);
  if (!quitar) return memoriaEscrita;
  try {
    const v = JSON.parse(memoriaEscrita[k]);
    if (!v || typeof v !== 'object') return memoriaEscrita;
    const limpia = { ...v, a: Array.isArray(v.a) ? v.a.map(quitar) : v.a, c: Array.isArray(v.c) ? v.c.map(quitar) : v.c };
    const nuevo = JSON.stringify(limpia);
    return nuevo === JSON.stringify(v) ? memoriaEscrita : { ...memoriaEscrita, [k]: nuevo };
  } catch (e) { return memoriaEscrita; }
}
