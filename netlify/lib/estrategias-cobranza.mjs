/**
 * Planes de ARGUMENTO para mensajes de cobranza en campo.
 *
 * No son plantillas ni oraciones que el modelo deba copiar. Cada plan cambia
 * la finalidad de las oraciones libres del cuerpo. Saludo, presentación,
 * cuenta, pago autorizado, notas, límites, consecuencias comprobadas y
 * cierre de la visita siguen gobernados por prompt-gestor.mjs.
 *
 * No se usa para recados a terceros, negociación, diálogo o documentos.
 * Apagar CONVAU_GESTIONES=apagado devuelve el prompt de la versión anterior.
 */
export const GESTIONES_DIVERSAS = process.env.CONVAU_GESTIONES !== 'apagado';

export const PLANES_GESTION = Object.freeze([
  {
    id:'organizar',
    titulo:'acordar una hora de atención',
    soloSi:'visita',
    orden:'Después de la presentación, abre con UNA pregunta de horario o disponibilidad para atender su pago. Después identifica la cuenta y el importe. No abras con el estado de la cuenta.',
    idea:'Necesitas saber a qué hora podría atenderte para recibir su pago, si desea esa atención. Todavía no hay cita: la pregunta busca acordarla.',
    diferencia:'Elige UNA pregunta concreta sobre disponibilidad u horario de atención. No pongas también otra pregunta genérica sobre cuánto puede dar.',
    apoyo:'Explica con naturalidad que confirmar si podrá cubrir el pago permite coordinar la recepción, sin mencionar ubicaciones del gestor ni dar por acordada una visita.',
  },
  {
    id:'resolver',
    titulo:'pedir directamente su pago',
    orden:'Después de la presentación, empieza por la petición de realizar su pago; la cuenta y el importe identifican esa petición después. No antepongas una explicación de registros o sistemas.',
    idea:'Una petición directa de su pago, con el tono elegido. El desarrollo termina cuando la solicitud y el dato quedan claros: no hace falta pedir además una confirmación genérica.',
    diferencia:'La petición clara guía el mensaje; la cuenta y el atraso son el sustento, no una excusa para repetir la misma solicitud tres veces.',
    apoyo:'Aclara brevemente qué respuesta necesitas hoy y qué puedes revisar si la persona ya cuenta con un comprobante, sin inventar procedimientos internos.',
    apoyoSinComprobante:'Conecta la petición con el pendiente real de la cuenta. Si no hay otro dato útil, termina: no añadas procedimientos internos.',
  },
  {
    id:'verificar',
    titulo:'separar pago realizado de pendiente',
    orden:'Después de la presentación, empieza por la verificación de si ya realizó el pago. El comprobante es el primer camino y el pago pendiente el segundo; identifica la cuenta entre ambos o al final del segundo.',
    idea:'El centro es confirmar el estado real del pago sin prejuzgar al cliente. Si ya pagó, puede enviar comprobante para revisión; si sigue pendiente, solicita atender el pago requerido.',
    diferencia:'Construye DOS caminos breves según lo que realmente haya ocurrido. No escribas que viste o validaste un pago que no consta.',
    apoyo:'Da utilidad a la respuesta: permitirá distinguir si corresponde revisar el comprobante o coordinar cómo recibir el pago. No presentes dos veces el mismo importe.',
  },
  {
    id:'facilitar',
    titulo:'facilitar el pago sin traslado',
    soloSi:'visita',
    orden:'Después de la presentación, empieza por la utilidad de la atención: evitarle un traslado si desea recibir esa ayuda. Luego identifica el pago y la cuenta; la oferta concreta de domicilio se queda exclusivamente en el cierre.',
    idea:'El centro es facilitar una gestión práctica de campo: solicita su pago y organiza, si le resulta útil, recibirlo en domicilio sin que tenga que trasladarse. La visita debe ser ofrecida condicionalmente.',
    diferencia:'No empieces con una frase de «todavía me aparece» idéntica a los ejemplos: enfoca la parte flexible en facilitar la atención. No inventes dificultades para salir de casa.',
    apoyo:'Conecta la información pendiente con el ofrecimiento de atención. No garantices que quedará aplicado inmediatamente ni que es la única forma de pagar.',
  },
  {
    id:'respuesta',
    titulo:'confirmar si puede cubrir el pago',
    orden:'Después de la presentación, abre con UNA pregunta que pueda contestar sí o no: si puede realizar el pago solicitado. Luego da la cuenta y el importe. No agregues otra pregunta de horario.',
    idea:'La respuesta que necesitas es si cuenta con la disponibilidad para cubrir ese pago, no cuánto dinero tiene ni qué cantidad propone. No atribuyas dificultades que no conoces.',
    diferencia:'No escribas el patrón de plantilla «su cuenta me aparece... si ya pagó... si no... puedo pasar» como lista mecánica. Convierte el cuerpo en una gestión conversacional concreta.',
    apoyo:'Explica por qué la confirmación resulta útil para dar seguimiento a la cuenta, sin reprochar silencios ni atribuir promesas.',
  },
  {
    id:'pendiente',
    titulo:'explicar el pendiente sin reproche',
    orden:'Después de la presentación, empieza por el dato objetivo de la cuenta y su importe o sus días de atraso. A continuación pide atender ese pago. Usa el dato como contexto, sin hablar de expedientes.',
    idea:'El centro es el dato objetivo que aún aparece pendiente y su relevancia para darle seguimiento. Luego pide concretar el pago sin hacer juicios sobre la voluntad del cliente.',
    diferencia:'Evita tanto la misma pregunta repetida como enumerar consecuencias no documentadas. Usa una transición natural entre el dato pendiente y el siguiente paso.',
    apoyo:'Relaciona el registro de la cuenta con la confirmación que necesitas para avanzar, sin suponer que el pago no se hizo.',
  },
  {
    id:'practico',
    titulo:'pedir aviso al realizar el pago',
    orden:'Después de la presentación, centra la petición en que avise cuando realice el pago para revisar lo ocurrido. Después identifica a qué cuenta y pago te refieres. No pidas también confirmar si podrá pagar.',
    idea:'El centro del mensaje es simplificar la gestión a una acción verificable: realizar el pago requerido o confirmar que ya está hecho con comprobante. No plantees opciones de pago que el sistema no autorizó.',
    ideaSinComprobante:'Solicita su pago y un aviso cuando lo haya realizado, sin darlo por hecho. Ese aviso permite revisar el pago; no prometas aplicación inmediata ni resultados bancarios.',
    diferencia:'La solicitud no se diluye en varias explicaciones. La presentación y el cierre ya cubren quién eres y cómo puedes recibir el pago.',
    apoyo:'Explica de forma concreta cuál información podría compartir para aclarar el estado del pago, sin pedir datos privados nuevos.',
    apoyoSinComprobante:'Explica qué respuesta concreta permite organizar el siguiente paso del pago solicitado, sin pedir datos privados nuevos.',
  },
  {
    id:'continuidad',
    titulo:'continuidad breve de gestión',
    soloSeguimiento:true,
    orden:'Empieza por retomar brevemente la petición documentada y concreta qué respuesta falta para avanzar. No repitas presentación, cuenta e importe si ya se informaron; tampoco supongas que leyó o respondió.',
    idea:'El centro es dar continuidad a la gestión realmente documentada, sin inventar conversaciones ni compromisos. Si se trata del primer mensaje, usa exclusivamente el estado conocido de la cuenta.',
    diferencia:'El seguimiento debe sonar a continuación y no a un primer contacto duplicado. No atribuyas falta de respuesta salvo que el historial la confirme.',
    apoyo:'Evita repetir la cuenta y el importe si ya se informaron; pide una respuesta que cambie la siguiente acción del gestor.',
  },
  {
    id:'dia',
    titulo:'recordar el día de pago',
    necesitaDia:true,
    orden:'Después de la presentación, empieza por el día de pago conocido como un dato de calendario; luego identifica la cuenta y pide su pago. Ese día no es una fecha límite acordada ni una promesa.',
    idea:'El centro es el día de pago registrado, sin presentar un calendario ficticio. Relaciona ese dato con la necesidad de confirmar o concretar el pago.',
    diferencia:'No uses presión añadida ni afirmes un incumplimiento distinto al que acredita el sistema. Menciona el día de pago una sola vez.',
    apoyo:'La confirmación permite saber si corresponde revisar un comprobante o coordinar la recepción cuando proceda.',
    apoyoSinComprobante:'Relaciona el día de pago conocido con una confirmación concreta para atenderlo o coordinar su recepción cuando proceda.',
  },
]);

// Suave mantiene la acción de cada plan y la expresa como una petición cordial.
// Son indicaciones de desarrollo, no frases fijas para pegar al cliente.
const MATICES_SUAVES = Object.freeze({
  organizar: {
    orden:'Después de la presentación, pregunta con amabilidad a qué hora puede atender su pago. No uses «le queda bien», «atendernos» ni «momento previsto». Luego identifica la cuenta y el importe. Esa es la única pregunta: no añadas otra para confirmar si podrá pagar.',
    idea:'Deja que proponga un horario cómodo, sin dar una cita por acordada ni pedirle que confirme dos cosas. La recepción en domicilio ya se ofrece en el cierre.',
  },
  resolver: {
    orden:'Después de la presentación, formula un pedido cordial de realizar su pago. Identifica la cuenta y el importe dentro de esa petición o enseguida. Termina sin añadir otra pregunta de disponibilidad.',
    idea:'Una petición amable, directa y fácil de entender. Conserva el pago completo solicitado, sin órdenes ni frases sobre lo que necesitas registrar.',
  },
  verificar: {
    orden:'Después de la presentación, pregunta con naturalidad si ya realizó el pago. Si lo hizo, puede compartir el comprobante; si está pendiente, pídele con amabilidad realizarlo con el importe correcto. Identifica la cuenta sin volver a explicar los dos caminos.',
    idea:'Los dos caminos pertenecen a una sola gestión. Trata el estado del pago sin reproche; no añadas una segunda confirmación ni expliques procesos de registro.',
  },
  facilitar: {
    orden:'Después de la presentación, entra por la posibilidad de ahorrarle un traslado si le resulta útil. Identifica el pago y la cuenta. La oferta concreta de recibirlo en domicilio va únicamente en el cierre.',
    idea:'Que se note la ayuda práctica que puedes ofrecer, dejando que él decida si le viene bien. Enlaza esa ayuda con una petición cordial de realizar su pago, sin añadir otra pregunta de disponibilidad ni suponer que le cuesta trasladarse.',
  },
  respuesta: {
    orden:'Después de la presentación, haz una sola pregunta amable sobre si le es posible realizar su pago. Identifica la cuenta y el importe. Pregunta por realizar el pago, no por revisar la cuenta. La pregunta queda completa ahí; no expliques que necesitas conocer su disponibilidad.',
    idea:'Una confirmación sencilla que pueda contestar sin sentirse interrogado. La cuenta y la cifra dan el contexto; no repitas la pregunta con otras palabras.',
  },
  pendiente: {
    orden:'Después de la presentación, menciona con calma el pendiente real de la cuenta y su importe o días de atraso. Enlaza una petición amable de atender ese pago, sin reproche ni una segunda petición.',
    idea:'El dato es claro y la petición es cordial. No conviertas el pendiente en una explicación de sistemas ni repitas que falta una respuesta.',
  },
  practico: {
    orden:'Después de la presentación, plantea con amabilidad que te avise al realizar su pago para poder revisarlo. Identifica la cuenta y el importe. No añadas otra pregunta sobre si puede pagar ni hables de revisar algo que todavía no ocurrió.',
    idea:'Un aviso sencillo al realizar el pago, expresado con cortesía. No des el pago por hecho ni prometas que quedará aplicado de inmediato.',
  },
  continuidad: {
    orden:'Retoma brevemente la gestión documentada y formula con amabilidad la petición que sigue pendiente. Sin repetir presentación ni datos ya informados, y sin atribuir lectura, respuesta o promesa.',
    idea:'Que parezca una continuación cordial del mismo asunto, sin reprochar silencios ni explicar que necesitas actualizar un expediente.',
  },
  dia: {
    orden:'Después de la presentación, usa el día de pago como contexto de la cuenta y enlaza una petición cordial de realizar su pago. Menciona el día una vez; no lo repitas como argumento de urgencia.',
    idea:'El calendario explica por qué escribes. No es un compromiso del cliente ni un plazo para resolver la cuenta.',
  },
});

function hash(s) {
  let h=0x811c9dc5;
  for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}
  return h>>>0;
}

/** La última palanca acumula tres planes aunque la app guarde dos vueltas.
 * Acepta también las palancas antiguas, que solo contenían un ID. */
export const PALANCA_GESTION='gestor-gestion:';
export function planesGastados(palancas) {
  let recientes=[];
  for(const p of (Array.isArray(palancas)?palancas:[])) {
    if(typeof p!=='string' || !p.startsWith(PALANCA_GESTION))continue;
    const ids=p.slice(PALANCA_GESTION.length).split('.').filter(id=>PLANES_GESTION.some(p=>p.id===id));
    // Cada historial acumulado sustituye al anterior; concatenarlos duplicaría
    // el solapamiento (A + A.B no son tres generaciones A.A.B).
    if(ids.length>1)recientes=ids;
    else if(ids.length && recientes[recientes.length-1]!==ids[0])recientes.push(ids[0]);
  }
  return recientes.slice(-3);
}

/**
 * La presión cambia el tono, no los hechos. Con notas, ofertas y sugeridos,
 * el plan SOLO orienta el argumento libre: la cifra y el orden legal mandan.
 */
export function elegirGestionCobranza(c, { semilla='', fecha='', usados=[], seguimiento=false, cierreOfrece=false, tono='' }={}) {
  if(!GESTIONES_DIVERSAS || !c || c.forma!=='cobro')return null;
  // Una campaña contiene texto y secuencia legal fija.
  if(c.oferta && /campa[ñn]a|regulari[zc]/i.test(c.oferta))return null;
  const nota=String(c.nota||'').trim();
  const notaNoVisita=!!(c.lectura && (c.lectura.sinPaso || (c.lectura.cats||[]).includes('noVisita')));
  const tieneDia=!!String(c.diaPago||'').trim() && !!(c.hoyEsDiaPago || c.situacion==='seguimiento');
  const especiales=!!(c.oferta || c.sugerido || (c.solucion && c.solucion!=='auto'));
  const controlEstricto=!!(c.lectura?.fijo || c.acuerdo || c.cuando || c.oferta || (c.solucion && c.solucion!=='auto'));
  const pool=PLANES_GESTION.filter(p=>
    (!p.necesitaDia || tieneDia) &&
    (!p.soloSeguimiento || seguimiento) &&
    (!p.soloSi || (!seguimiento && !notaNoVisita && !controlEstricto)) &&
    (!controlEstricto || ['resolver','verificar','respuesta','pendiente','practico','continuidad','dia'].includes(p.id)) &&
    (!notaNoVisita || p.id!=='facilitar' && p.id!=='organizar') &&
    (!seguimiento || p.id!=='facilitar' && p.id!=='organizar')
  );
  if(!pool.length)return null;
  const llave=[semilla,fecha,seguimiento?'s':'p',c.presionChip||c.presion,c.objetivo,c.extension,c.solucion,Number(c.sugerido)>0?'sug':'req',notaNoVisita?'no-visita':'visita'].join('|');
  const orden=pool.slice().sort((a,b)=>(hash(llave+'|'+a.id)-hash(llave+'|'+b.id)) || a.id.localeCompare(b.id));
  const recientes=(Array.isArray(usados)?usados:[]).slice(-3);
  // Retomar después del último, en vez de empezar siempre desde orden[0].
  // Lo anterior encerraba cada cliente en los mismos cuatro planes aunque
  // tuviera siete compatibles. Basta el historial actual; no cambia el APK.
  const ultimo=orden.findIndex(x=>x.id===recientes[recientes.length-1]);
  const ciclo=orden.slice(ultimo+1).concat(orden.slice(0,ultimo+1));
  const plan=ciclo.find(x=>!recientes.includes(x.id))||ciclo[0];
  const matiz=tono==='suave' ? MATICES_SUAVES[plan.id] : null;
  const ordenRedaccion=matiz ? matiz.orden : plan.orden;
  // Una sola decisión para el cuerpo, sus apoyos y Detallado. El reporte de
  // pago y las campañas usan sus propias rutas, fuera de estos planes.
  const pideComprobante=seguimiento || c.situacion!=='visita' || !!c.oferta || !!nota ||
    !!(c.solucion && c.solucion!=='auto') || (c.presionChip||c.presion)==='alta' || plan.id==='verificar';
  const corto=c.extension==='corto';
  const detalle=c.extension==='detallado' && !c.frases;
  const largo=corto
    ? 'En Corto, desarrolla solo este argumento central; sin párrafos de relleno.'
    : detalle
      ? 'En Detallado, explica el dato y la utilidad de la petición con el material disponible. Un apoyo solo se añade si aporta información distinta. Si no hay más hechos útiles, termina aunque sea breve; no rellenes con registros, compromisos ni plazos.'
      : 'En Normal, usa un apoyo útil y una sola petición concreta. Evita volver a contar lo mismo con sinónimos.';
  const previa=seguimiento
    ? 'Es seguimiento: NO vuelvas a presentarte, no repitas cuenta y atraso si ya se informaron. No afirmes que hubo respuesta o compromiso.'
    : 'Es primer contacto: saluda y preséntate como exige el formato, pero el resto del cuerpo debe tener una arquitectura propia.';
  const prioridad=especiales
    ? 'La cifra sugerida/requerida, la solución u oferta elegida y las instrucciones del caso mandan; jamás sustituyas un importe o inventes otra alternativa.'
    : 'Pide su pago requerido cuando procede. Sin permiso expreso no ofrezcas quitas, pagos parciales, reestructuras ni plazos inventados.';
  const visita=notaNoVisita
    ? 'La nota prohíbe la visita: NO la ofrezcas, no solicites un horario para pasar.'
    : cierreOfrece
      ? 'El cierre ya contiene la única oferta de pasar a recibirlo. No la anticipes ni repitas en el cuerpo.'
      : 'No afirmes que pasarás sin tenerlo acordado. Solo plantea una coordinación cuando la nota o el caso lo permiten.';
  return {
    id:plan.id,titulo:plan.titulo,pideComprobante,orden:ordenRedaccion,
    texto:[
      'OBJETIVO REDACCIONAL DIFERENTE: '+plan.titulo+'.',
      ordenRedaccion,
      matiz ? matiz.idea : !pideComprobante && plan.ideaSinComprobante ? plan.ideaSinComprobante : plan.idea,plan.diferencia,
      detalle ? (matiz ? 'Añade solo un dato conocido que ayude al cliente. Si la petición, la cifra y la atención ofrecida ya están claras, termina sin justificar para qué sirve su respuesta.' : !pideComprobante && plan.apoyoSinComprobante ? plan.apoyoSinComprobante : plan.apoyo) : '',
      pideComprobante ? '' : 'En esta versión no solicites comprobante ni desarrolles los dos caminos «si ya pagó / si no». Concentra la petición en el pago solicitado.',
      previa,prioridad,visita,largo,
      'Construye el cuerpo en el orden de este plan. El pago sugerido conserva su oración literal, pero puede colocarse donde el plan identifica el importe. Las notas, acuerdos y ofertas explícitos mandan sobre este orden; el tono solo cambia la firmeza. El saludo y la despedida pueden ser similares; el CUERPO debe notarse diferente.',
      'No uses amenazas, visitas no consentidas, hechos inventados ni resultados de pago garantizados.',
    ].filter(Boolean).join('\n'),
  };
}

