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
    titulo:'coordinar la recepción',
    soloSi:'visita',
    idea:'El centro del mensaje es concretar la logística del pago: qué confirmación necesitas para organizar una recepción acordada, no un recordatorio genérico. No afirmes que ya tienes una cita.',
    diferencia:'Elige UNA pregunta concreta sobre disponibilidad u horario de atención. No pongas también otra pregunta genérica sobre cuánto puede dar.',
    apoyo:'Explica con naturalidad que confirmar si podrá cubrir el pago permite coordinar la recepción, sin mencionar ubicaciones del gestor ni dar por acordada una visita.',
  },
  {
    id:'resolver',
    titulo:'dar un siguiente paso concreto',
    idea:'El centro es resolver el pendiente de la cuenta: presenta el dato que verdaderamente tienes y solicita una respuesta específica sobre realizar el pago correspondiente. No abras con una larga explicación.',
    diferencia:'La petición clara guía el mensaje; la cuenta y el atraso son el sustento, no una excusa para repetir la misma solicitud tres veces.',
    apoyo:'Aclara brevemente qué respuesta necesitas hoy y qué puedes revisar si la persona ya cuenta con un comprobante, sin inventar procedimientos internos.',
    apoyoSinComprobante:'Aclara qué confirmación necesitas para concretar la atención del pago solicitado, sin inventar procedimientos internos.',
  },
  {
    id:'verificar',
    titulo:'separar pago realizado de pendiente',
    idea:'El centro es confirmar el estado real del pago sin prejuzgar al cliente. Si ya pagó, puede enviar comprobante para revisión; si sigue pendiente, solicita atender el pago requerido.',
    diferencia:'Construye DOS caminos breves según lo que realmente haya ocurrido. No escribas que viste o validaste un pago que no consta.',
    apoyo:'Da utilidad a la respuesta: permitirá distinguir si corresponde revisar el comprobante o coordinar cómo recibir el pago. No presentes dos veces el mismo importe.',
  },
  {
    id:'facilitar',
    titulo:'facilitar el pago sin traslado',
    soloSi:'visita',
    idea:'El centro es facilitar una gestión práctica de campo: solicita su pago y organiza, si le resulta útil, recibirlo en domicilio sin que tenga que trasladarse. La visita debe ser ofrecida condicionalmente.',
    diferencia:'No empieces con una frase de «todavía me aparece» idéntica a los ejemplos: enfoca la parte flexible en facilitar la atención. No inventes dificultades para salir de casa.',
    apoyo:'Conecta la información pendiente con el ofrecimiento de atención. No garantices que quedará aplicado inmediatamente ni que es la única forma de pagar.',
  },
  {
    id:'respuesta',
    titulo:'obtener una respuesta útil',
    idea:'El centro es pedir UNA confirmación precisa, fácil de responder, que realmente permita avanzar: si podrá realizar su pago, si ya lo hizo o si necesita coordinar su recepción.',
    diferencia:'No escribas el patrón de plantilla «su cuenta me aparece... si ya pagó... si no... puedo pasar» como lista mecánica. Convierte el cuerpo en una gestión conversacional concreta.',
    apoyo:'Explica por qué la confirmación resulta útil para dar seguimiento a la cuenta, sin reprochar silencios ni atribuir promesas.',
  },
  {
    id:'pendiente',
    titulo:'explicar el pendiente sin reproche',
    idea:'El centro es el dato objetivo que aún aparece pendiente y su relevancia para darle seguimiento. Luego pide concretar el pago sin hacer juicios sobre la voluntad del cliente.',
    diferencia:'Evita tanto la misma pregunta repetida como enumerar consecuencias no documentadas. Usa una transición natural entre el dato pendiente y el siguiente paso.',
    apoyo:'Relaciona el registro de la cuenta con la confirmación que necesitas para avanzar, sin suponer que el pago no se hizo.',
  },
  {
    id:'practico',
    titulo:'una acción simple y comprobable',
    idea:'El centro del mensaje es simplificar la gestión a una acción verificable: realizar el pago requerido o confirmar que ya está hecho con comprobante. No plantees opciones de pago que el sistema no autorizó.',
    ideaSinComprobante:'El centro es simplificar la gestión a una sola acción: atender el pago solicitado y confirmar su disponibilidad. No plantees opciones de pago que el sistema no autorizó.',
    diferencia:'La solicitud no se diluye en varias explicaciones. La presentación y el cierre ya cubren quién eres y cómo puedes recibir el pago.',
    apoyo:'Explica de forma concreta cuál información podría compartir para aclarar el estado del pago, sin pedir datos privados nuevos.',
    apoyoSinComprobante:'Explica qué respuesta concreta permite organizar el siguiente paso del pago solicitado, sin pedir datos privados nuevos.',
  },
  {
    id:'continuidad',
    titulo:'continuidad breve de gestión',
    idea:'El centro es dar continuidad a la gestión realmente documentada, sin inventar conversaciones ni compromisos. Si se trata del primer mensaje, usa exclusivamente el estado conocido de la cuenta.',
    diferencia:'El seguimiento debe sonar a continuación y no a un primer contacto duplicado. No atribuyas falta de respuesta salvo que el historial la confirme.',
    apoyo:'Evita repetir la cuenta y el importe si ya se informaron; pide una respuesta que cambie la siguiente acción del gestor.',
  },
  {
    id:'dia',
    titulo:'atender el día de pago acreditado',
    necesitaDia:true,
    idea:'El centro es el día de pago registrado, sin presentar un calendario ficticio. Relaciona ese dato con la necesidad de confirmar o concretar el pago.',
    diferencia:'No uses presión añadida ni afirmes un incumplimiento distinto al que acredita el sistema. Menciona el día de pago una sola vez.',
    apoyo:'La confirmación permite saber si corresponde revisar un comprobante o coordinar la recepción cuando proceda.',
    apoyoSinComprobante:'Relaciona el día de pago conocido con una confirmación concreta para atenderlo o coordinar su recepción cuando proceda.',
  },
]);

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
export function elegirGestionCobranza(c, { semilla='', fecha='', usados=[], seguimiento=false, cierreOfrece=false }={}) {
  if(!GESTIONES_DIVERSAS || !c || c.forma!=='cobro')return null;
  // Una campaña contiene texto y secuencia legal fija.
  if(c.oferta && /campa[ñn]a|regulari[zc]/i.test(c.oferta))return null;
  const nota=String(c.nota||'').trim();
  const notaNoVisita=!!(c.lectura && (c.lectura.sinPaso || (c.lectura.cats||[]).includes('noVisita')));
  const tieneDia=!!String(c.diaPago||'').trim() && !!(c.hoyEsDiaPago || c.situacion==='seguimiento');
  const especiales=!!(c.oferta || c.sugerido || (c.solucion && c.solucion!=='auto'));
  const controlEstricto=!!(c.lectura?.fijo || c.acuerdo || c.cuando || especiales);
  const pool=PLANES_GESTION.filter(p=>
    (!p.necesitaDia || tieneDia) &&
    (!p.soloSi || (!seguimiento && !notaNoVisita && !controlEstricto)) &&
    (!controlEstricto || ['resolver','verificar','respuesta','pendiente','practico','continuidad','dia'].includes(p.id)) &&
    (!notaNoVisita || p.id!=='facilitar' && p.id!=='organizar') &&
    (!seguimiento || p.id!=='facilitar' && p.id!=='organizar')
  );
  if(!pool.length)return null;
  const llave=[semilla,fecha,seguimiento?'s':'p',c.presionChip||c.presion,c.objetivo,c.extension,c.solucion,Number(c.sugerido)>0?'sug':'req',notaNoVisita?'no-visita':'visita'].join('|');
  const orden=pool.slice().sort((a,b)=>(hash(llave+'|'+a.id)-hash(llave+'|'+b.id)) || a.id.localeCompare(b.id));
  const recientes=(Array.isArray(usados)?usados:[]).slice(-3);
  const plan=orden.find(x=>!recientes.includes(x.id))||orden[0];
  // Una sola decisión para el cuerpo, sus apoyos y Detallado. El reporte de
  // pago y las campañas usan sus propias rutas, fuera de estos planes.
  const pideComprobante=seguimiento || c.situacion!=='visita' || especiales || !!nota ||
    (c.presionChip||c.presion)==='alta' || ['verificar','respuesta'].includes(plan.id);
  const corto=c.extension==='corto';
  const detalle=c.extension==='detallado' && !c.frases;
  const largo=corto
    ? 'En Corto, desarrolla solo este argumento central; sin párrafos de relleno.'
    : detalle
      ? 'En Detallado, incluye DOS apoyos distintos con hechos conocidos: la cuenta/pago y un paso práctico de la gestión. No repitas tres veces la cifra ni inventes condiciones.'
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
    id:plan.id,titulo:plan.titulo,pideComprobante,
    texto:[
      'OBJETIVO REDACCIONAL DIFERENTE: '+plan.titulo+'.',
      !pideComprobante && plan.ideaSinComprobante ? plan.ideaSinComprobante : plan.idea,plan.diferencia,
      detalle ? (!pideComprobante && plan.apoyoSinComprobante ? plan.apoyoSinComprobante : plan.apoyo) : '',
      pideComprobante ? '' : 'En esta versión no solicites comprobante ni desarrolles los dos caminos «si ya pagó / si no». Concentra la petición en el pago solicitado.',
      previa,prioridad,visita,largo,
      'No calques el recorrido habitual de los ejemplos («cuenta → comprobante → pago → visita»). Si otro orden está impuesto por el chip de presión o una campaña, respétalo, pero construye un argumento propio DENTRO de las oraciones libres. El saludo y la despedida pueden ser similares; el CUERPO debe notarse diferente.',
      'No uses amenazas, visitas no consentidas, hechos inventados ni resultados de pago garantizados.',
    ].filter(Boolean).join('\n'),
  };
}

