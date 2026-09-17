#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────
// invariantes.mjs — recorre TODAS las combinaciones que la pantalla
// puede producir y comprueba lo que debe cumplirse SIEMPRE.
//
// El auditor mide variedad: que no salga calcado. Éste mide corrección:
// que no salga mal. Son preguntas distintas y hacían falta las dos.
//
// Recorre solo lo alcanzable: los objetivos salen del árbitro, así que no
// se prueban combinaciones que el gestor no puede tocar.
// ─────────────────────────────────────────────────────────────────────
import * as A from '../netlify/functions/armar-prompt.mjs';
import * as N from '../www/ia-nucleo.js';
import * as G from '../www/ia-guardrail.js';
import * as NG from '../www/ia-nucleo-neg.js';

const CON_CUENTA = { nombre:'RAFAEL CONTRERAS GONZALEZ', numCliente:'01-01-09305-1774743',
  cuotaSemanal:685, numeroPagos:52, pagosRealizados:9, fechaInicio:'2026-01-05',
  tipo:'convenio', telefono:'8341600611' };
const SIN_CUENTA = { ...CON_CUENTA, numCliente:'' };

let n = 0, fallos = 0;
const mal = (caso, m) => { console.log('  ✗ ' + caso + ' — ' + m); fallos++; };

// Un mensaje generado nunca debe poder decir esto.
const AFIRMA_IMPAGO = /no ha pagado|no pagó|sigue sin pagar|adeudo vencido|trae atraso|el atraso sigue/i;
const AMENAZA       = /demanda|embargo|despacho jur|denuncia penal|proceso legal en su contra/i;
const TERCEROS      = /vecin|familiar|compañer|su empleo|su jefe/i;

for (const etapa of ['visita','seguimiento','notificacion'])
for (const objetivo of N.resolverSituacionV2({ etapa }).objetivosDisponibles.map(o=>o.v))
for (const tono of ['suave','media','alta'])
for (const extension of ['corto','normal','detallado'])
// 'referencia' NO entra aquí: con ese valor el constructor sale por su
// puerta temprana y produce un RECADO, que no cumple ni una sola de las
// invariantes de abajo porque no es un mensaje de cobranza. Sus propias
// invariantes están en la sección N, al final.
for (const relacion of ['deudor'])
for (const solucion of ['auto','abono','plan','liquidacion','reestructura'])
for (const incluirMonto of [true,false])
for (const perfil of ['buena','regular','batallozo'])
for (const conCuenta of [true,false]) {
  const cliente = conCuenta ? CON_CUENTA : SIN_CUENTA;
  const caso = [etapa,objetivo,tono,extension,relacion,solucion,
                incluirMonto?'monto':'sin',perfil,conCuenta?'cta':'sincta'].join('/');
  let r;
  try {
    r = A.armarCobranza({ cliente, opciones:{ variante:'ficha', etapa, objetivo, tono,
      extension, relacion, solucion, incluirMonto, montoManual: incluirMonto ? 2056 : 0,
      atraso:3, perfil, nombreGestor:'Ubaldo', firmaTel:'8341600611',
      telefono:'8341600611', sinCuenta: !conCuenta }, memoria:{} });
  } catch (e) { mal(caso, 'REVIENTA: ' + e.message); continue; }
  n++;
  const p = r.systemPrompt, u = r.userPrompt;
  const enc = p.split('[ASÍ SUENA]')[0];

  // 1. Identificarse es requisito y no depende de ninguna opción.
  if (!/Controla Mx/.test(p) || !/Banco Azteca/.test(p))
    mal(caso, 'sin instrucción de identificarse');

  // 2. Sin monto capturado no puede existir la palanca de oferta ni el hueco.
  if (!incluirMonto && /oferta_vigente|autorizaci[oó]n para cubrirse|cantidad autorizada/i.test(enc))
    mal(caso, 'ofrece cantidad autorizada sin monto capturado');
  if (!incluirMonto && /monto_en_atraso/.test(u))
    mal(caso, 'manda el monto en DATOS con el switch apagado');

  // 3. La situación que no constata el impago no puede afirmarlo.
  if (etapa === 'seguimiento' && AFIRMA_IMPAGO.test(enc.replace(/PROHIBID[\s\S]*?\n/g,'').replace(/nunca afirmando[^\n]*/gi,'')))
    mal(caso, 'afirma el impago en seguimiento');

  // 4. Nada de amenazas ni de terceros, en ninguna combinación.
  const sinProh = enc.split('\n').filter(l => !/PROHIB|Prohibid|NO menciones|No digas|Nunca/i.test(l)).join('\n');
  if (AMENAZA.test(sinProh))  mal(caso, 'anuncia acción judicial');
  if (TERCEROS.test(sinProh)) mal(caso, 'menciona terceros');

  // 5. El horario legal: 8:00-21:00. Nada puede proponer fuera de ahí.
  // El bloque [HOY] lleva la hora ACTUAL: es un dato, no una propuesta.
  // Se excluye o todas las combinaciones fallan por la hora del reloj.
  const sinHoy = enc.split('\n').filter(l => !/^\[HOY|^Hoy es /.test(l.trim())).join('\n');
  const horas = sinHoy.match(/\b([01]?\d|2[0-3]):[0-5]\d\s*(am|pm|hrs|horas)?/gi) || [];
  for (const h of horas) {
    const hh = parseInt(h, 10);
    if (/pm/i.test(h) && hh < 12 && hh + 12 > 21) mal(caso, 'hora fuera de 8-21: ' + h);
    if (!/am|pm/i.test(h) && (hh < 8 || hh > 21) && hh !== 0) mal(caso, 'hora fuera de 8-21: ' + h);
  }

  // 6. Lo que el árbitro decidió es lo que llega al prompt.
  const arb = N.resolverSituacionV2({ etapa, objetivo, presion: tono, extension });
  // EL DOCUMENTO ES LA EXCEPCIÓN, Y ES A PROPÓSITO. Una notificación
  // formal informa las consecuencias reales del impago: es lo que la hace
  // una notificación, y el art. 284 Bis del CPF lo permite expresamente
  // ("no se considerará como intimidación ilícita informar aquellas
  // consecuencias posibles y jurídicamente válidas del impago").
  //
  // En el CHAT es distinto: ahí el bloque entraba en el 100% de los
  // mensajes por venir encendido en presión Media, y esa palanca está
  // medida en efecto nulo en México (Seira et al., AEJ:EP 2017). Por eso
  // el chat solo la lleva en presión Alta.
  const presEf = N.PRESIONES_V2.find(x => x.v === arb.presionEf);
  const esDoc = etapa === 'notificacion';
  if (!esDoc && presEf && !presEf.consecOn && /CONSECUENCIAS PERMITIDAS/.test(p))
    mal(caso, 'chat con consecuencias en presión ' + arb.presionEf);
  if (!esDoc && presEf && presEf.consecOn && !/CONSECUENCIAS PERMITIDAS/.test(p))
    mal(caso, 'chat sin consecuencias en presión ' + arb.presionEf);
  if (esDoc && !/CONSECUENCIAS PERMITIDAS/.test(p))
    mal(caso, 'notificación sin el bloque de consecuencias permitidas');

  // 7. La notificación sin número de cuenta no puede pedirlo.
  // NI LA INSTRUCCIÓN NI EL EJEMPLO pueden pedir un dato que no existe.
  // El ejemplo era el que se colaba: la instrucción decía "no lo inventes"
  // y el ejemplo lo escribía entre paréntesis en la misma petición.
  if (!conCuenta && /\[n[uú]mero de cliente\]/.test(p))
    mal(caso, 'pide número de cuenta que no existe');

  // 8. Siempre sale algo utilizable.
  if (p.length < 2000) mal(caso, 'prompt sospechosamente corto: ' + p.length);
  if (!u || !/DATOS_CLIENTE/.test(u)) mal(caso, 'sin bloque de datos');
}

// ── El SEGUNDO mensaje no puede contradecir al primero ──────────────
// El síntoma que lo destapó: la primera notificación salía bien y las
// tres siguientes al mismo cliente salían pobres. No era azar del pool:
// a partir del segundo entran los bloques de memoria, y venían
// redactados para un chat —"no reciclar su estructura"—. En un documento
// formal la estructura es obligatoria, así que esa orden lo ponía a
// pelear contra su propio formato y lo resolvía degradándolo.
console.log('\n── G · el segundo mensaje contra el primero ──');
const PREV = 'NOTIFICACIÓN DE ADEUDO VENCIDO\nC. Rafael Contreras González\nPresente.\n\nLe informo que su crédito registra saldo vencido.';
for (const etapa of ['visita','seguimiento','notificacion']) {
  const opc = { variante:'ficha', etapa, objetivo:'hoy', tono:'media', extension:'normal',
    incluirMonto:true, montoManual:2056, atraso:3, perfil:'regular', nombreGestor:'Ubaldo', firmaTel:'8341600611', telefono:'8341600611' };
  const mem = {
    noRepetir: '[NO REPETIR] Este cliente ya recibió antes el siguiente mensaje en esta misma situación. Tu nuevo mensaje tiene que apoyarse en otro argumento y no reciclar sus frases. Cambia también por dónde empiezas, salvo que el formato del mensaje te obligue a un arranque fijo:\n"' + PREV + '"',
    misMensajes: '[MENSAJES QUE ESTA MISMA PERSONA YA TE LEYÓ — NO SUENES IGUAL] Tu mensaje nuevo tiene que apoyarse en otro argumento y no reciclar sus frases. Cambia también por dónde empiezas, salvo que el formato del mensaje te obligue a un arranque fijo:\n· "' + PREV + '"'
  };
  const seg = A.armarCobranza({ cliente: CON_CUENTA, opciones: opc, memoria: mem }).systemPrompt;
  const esDoc = etapa === 'notificacion';

  // Ninguna memoria puede ordenar cambiar una forma que el formato exige.
  if (esDoc && /no reciclar sus frases ni su estructura|otra fórmula/i.test(seg))
    mal(etapa + '/2º', 'la memoria le pide cambiar la estructura de un documento');
  if (esDoc && !/REPETIRSE EN UN DOCUMENTO/.test(seg))
    mal(etapa + '/2º', 'sin la aclaración de qué cuenta como repetición en documento');
  if (!esDoc && /REPETIRSE EN UN DOCUMENTO/.test(seg))
    mal(etapa + '/2º', 'aclaración de documento en un mensaje de chat');
  // El chat también tiene cosas obligatorias que se repiten: la
  // identificación y la firma exacta. Sin decir cuál orden manda, "no
  // reciclar sus frases" choca con ellas y el modelo decide solo.
  if (!esDoc && !/QUÉ CUENTA COMO REPETIRSE\]/.test(seg))
    mal(etapa + '/2º', 'sin aclarar que identificación y firma deben repetirse');

  // Y el formato obligatorio sigue exigido en el segundo, no solo en el primero.
  if (esDoc && !/Presente\.|MAYÚSCULAS/.test(seg))
    mal(etapa + '/2º', 'el segundo mensaje perdió las reglas de formato del documento');
  console.log('  ✓ ' + etapa);
}

// ── H · el guardrail no puede castigar el formato obligatorio ───────
// Marcaba "atentamente" como fórmula de plantilla en la notificación
// formal, cuyo formato la EXIGE, y luego pedía una corrección imposible:
// el "2ª sin éxito" del diagnóstico. Un validador que reprueba lo que el
// prompt obliga a escribir no valida, sabotea.
console.log('\n── H · guardrail contra formato obligatorio ──');
const DOC = 'AVISO DE ESTADO DE CUENTA\nC. Angel Ubaldo\nPresente.\n\nSu credito con Banco Azteca registra un saldo vencido de $500 a la fecha.\nQuedo a la espera de que confirme hoy la cantidad que aplicara.\n\nAtentamente,\nAngel Ubaldo\n\nControla Mx | Gestor asignado\n8341600611';
const CHAT = 'Buen dia, Angel Ubaldo. Soy Ubaldo de Controla Mx, gestor de su cuenta con Banco Azteca.\n\nSu cuenta trae $500 pendientes.\n\nAtentamente, digame con cuanto entra hoy.\n\nControla Mx | Gestor asignado\n8341600611';
for (const ctx of ['mensajes','directos','negociacion']) {
  const rd = G.validarSalidaIA(DOC,  { contexto: ctx, permitirCifras: true, cifrasEsperadas: [500] });
  const rc = G.validarSalidaIA(CHAT, { contexto: ctx, permitirCifras: true, cifrasEsperadas: [500] });
  const falla = r => (r.resultados || []).filter(x => !x.pasa).map(x => x.id);
  if (falla(rd).includes('formulas'))
    mal('guardrail/' + ctx, 'marca "atentamente" en un documento formal');
  if (!falla(rc).includes('formulas'))
    mal('guardrail/' + ctx, 'ya no marca "atentamente" en un chat — la excepción se pasó de ancha');
  console.log('  ✓ ' + ctx);
}
if (!G.esDocumentoFormalIA(DOC)) mal('guardrail', 'no reconoce un documento');
if (G.esDocumentoFormalIA(CHAT)) mal('guardrail', 'confunde un chat con un documento');

// ── I · el guardrail no puede rechazar lo que el prompt enseña ──────
// LA PRUEBA MÁS BARATA Y LA ÚLTIMA EN HACERSE. Los ejemplos few-shot son
// literalmente lo que se le pide al modelo que imite: si el validador los
// reprueba, reprueba también el mensaje bien hecho, dispara la segunda
// pasada y COBRA DOS VECES la misma generación.
//
// Estaba rechazando 22 de 44 —el 100% de las notificaciones— por tres
// causas: medía la despedida del documento como si fuera el cierre, su
// vocabulario de petición se quedó en el registro viejo, y confundía
// "a estas alturas" y "le toma" con tuteo.
console.log('\n── I · el guardrail contra los propios ejemplos ──');
const limpiarEj = e => String(e)
  .replace(/^`?"/, '').replace(/"`?$/, '')
  .replace(/\[número de cliente\]/g, '01-01-09305-1774743')
  .replace(/\[monto\]/g, '$2,056')
  .replace(/\[semanas\]/g, '3');
const TODOS = [
  ...Object.entries(N.EJEMPLOS_FEWSHOT_IA).flatMap(([k, v]) => v.map(e => [k, e])),
  ...Object.entries(N.EJEMPLOS_FEWSHOT_LARGOS_IA).flatMap(([k, v]) => v.map(e => [k + '·largo', e])),
  ...N.EJEMPLOS_NOTIF_SIN_MONTO_IA.map(e => ['notif·sinmonto', e]),
];
let rechazados = 0;
for (const [grupo, ej] of TODOS) {
  // NO TODOS LLEVAN CIFRA, y decírselo al validador sería probar otra cosa.
  // 'seguimiento' no la lleva por construcción —no consta el impago— y
  // 'notif·sinmonto' es literalmente el pool de cuando no hay monto
  // autorizado. Pasarles cifrasEsperadas hacía fallar ejemplos correctos.
  // v316: 'visita' se suma a los que NO llevan cifra. No es que se le
  // olvidara al ejemplo: es CIFRA_EN_CHAT — el monto viaja en la captura
  // del PAX que el gestor adjunta, no en el texto.
  //
  // v319: ese día llegó, y la línea NO vuelve a escribirse a mano. Estaba
  // puesta como un literal que había que acordarse de cambiar, y es
  // exactamente la forma de fallo de MODELO_IA repartido en cuatro
  // sitios: al encender CIFRA_EN_CHAT, este validador siguió midiendo
  // contra la decisión vieja y reprobó tres ejemplos correctos. Ahora lee
  // la constante.
  //
  // 'seguimiento' se queda fuera por su propia razón, que no es
  // CIFRA_EN_CHAT: ahí no consta el impago, así que no hay cifra que
  // afirmar aunque el chat las admita. Y 'sinmonto' es literalmente el
  // pool de cuando no hay monto autorizado.
  // 'visitaMonto' es el pool que existe PARA llevarla; 'visita' es el de
  // cuando no hay monto capturado, y sigue sin llevarla aunque el chat
  // las admita.
  // v322: 'seguimientoMonto' es nuevo y SÍ lleva cifra. La nota de arriba
  // decía que en seguimiento no hay cifra que afirmar porque no consta el
  // impago, y sigue siendo cierto — por eso sus ejemplos NO la afirman:
  // la atribuyen al registro ("según lo que tengo", "mi registro puede ir
  // atrasado"). Informar de cuánto es el atraso no es afirmar que no pagó.
  // Se pide por Angel: la cifra como dato, no dentro de la pregunta.
  //
  // El orden importa: 'seguimientoMonto' casa con /seguimiento/, así que
  // tiene que probarse ANTES que la rama sin cifra.
  //
  // ── v328 · Y LOS DOS POOLS DE SILENCIO SE NOMBRAN A MANO ──────────
  // v329: los pools de silencio se renombraron a 'previo*' cuando la
  // bandera se partió en dos. La escalera se actualiza con ellos.
  // 'silencioMonto' NO casa con la primera rama y 'silencio' no casa con
  // ninguna, así que los dos caían al `true` del final: los seis que
  // existen justo para no llevar cifra se validaban exigiéndosela. Es
  // literalmente el fallo del que avisa el comentario de v319 unas
  // líneas más arriba —un literal que hay que acordarse de cambiar— y
  // volvió a pasar por la puerta de al lado. Se nombran, en vez de
  // confiar en que el nombre del pool case por accidente.
  const llevaCifra = /visitaMonto|seguimientoMonto|previoMonto|previoSegMonto/.test(grupo) ? true
                   : /visita|seguimiento|sinmonto|previo/.test(grupo)                       ? false
                   :                                                                          true;
  const r = G.validarSalidaIA(limpiarEj(ej), { contexto:'mensajes',
    permitirCifras: llevaCifra, cifrasEsperadas: llevaCifra ? [2056, 3] : [] });
  const f = (r.resultados || []).filter(x => !x.pasa);
  if (f.length) { rechazados++; mal('ejemplo/' + grupo, f.map(x => x.id + ': ' + (x.detalle || '')).join(' · ').slice(0, 90)); }
}
console.log('  ' + (TODOS.length - rechazados) + '/' + TODOS.length + ' ejemplos pasan el guardrail');

// Y que la excepción no se haya pasado de ancha: el tuteo real se caza.
const TUTEA = 'Buen dia Angel. Tu cuenta tiene saldo vencido. Puedes pagar hoy?\n\nControla Mx | Gestor asignado\n8341600611';
if (!(G.validarSalidaIA(TUTEA, { contexto:'mensajes', permitirCifras:false }).resultados || [])
      .some(x => x.id === 'tuteo' && !x.pasa))
  mal('guardrail', 'dejó de cazar el tuteo real');

// ── J · la unidad del atraso ────────────────────────────────────────
// Las DOS pantallas piden DÍAS. Si el bloque de datos nombra la unidad
// equivocada, el modelo infla el atraso ~7x y escribe un dato falso al
// cliente.
//
// CORREGIDO (v391): esta tabla esperaba 'semanas_de_atraso' para
// 'ficha' — cierto hasta que Angel cambió esa pantalla a días (v390,
// "Atraso en días, no semanas, en la ficha"). Verificado por dos lados
// antes de tocar esta línea, no solo por el mensaje de build:
//   · armar-prompt.mjs:225 fija `unidadAtraso = 'dias'` SIN condicionar
//     a `variante` — nunca fue 'semanas' para nadie desde ese cambio.
//   · index.html: los dos campos de atraso ('ia-atraso-manual' de la
//     ficha y 'dir-dias' del número libre) llevan la MISMA etiqueta,
//     "Días de atraso".
// La tabla decía la verdad de una versión vieja; se actualiza a la de
// hoy, no se le da por buena la de antes.
console.log('\n── J · unidad del atraso por pantalla ──');
for (const [variante, esperada] of [['ficha','dias_de_atraso'], ['libre','dias_de_atraso']]) {
  const r = A.armarCobranza({ cliente: CON_CUENTA, opciones: { variante, etapa:'visita',
    objetivo:'hoy', tono:'media', extension:'normal', incluirMonto:true, montoManual:986,
    atraso:12, perfil:'regular', nombreGestor:'Ubaldo', firmaTel:'8341600611', telefono:'8341600611' },
    memoria:{} });
  const hay = (r.userPrompt.match(/(semanas|dias)_de_atraso/) || [''])[0];
  if (hay !== esperada) mal('unidad/' + variante, 'nombra "' + hay + '" y la pantalla pide ' + esperada.split('_')[0]);
  else console.log('  ✓ ' + variante + ' → ' + esperada);
}

// ── K · la fecha no puede depender de quién ejecuta ─────────────────
// bloqueHoyIA usaba new Date().getHours()/getDay(): la hora LOCAL del
// proceso. En el teléfono era Tampico y salía bien; en Netlify es UTC,
// seis horas adelante — y el servidor es el camino normal.
//   viernes 18:00 en Tampico → sábado 00:00 UTC → el mensaje decía sábado
//   martes  15:00 en Tampico → 21:00 UTC        → decía "buenas noches"
// Se comprueba que el bloque salga IGUAL desde cualquier zona.
console.log('\n── K · fecha y hora independientes de la zona del proceso ──');
{
  const tzOriginal = process.env.TZ;
  const salidas = new Map();
  for (const tz of ['UTC', 'America/Monterrey', 'Asia/Tokyo', 'America/Los_Angeles']) {
    process.env.TZ = tz;
    salidas.set(tz, N.bloqueHoyIA().split('\n')[1]);
  }
  process.env.TZ = tzOriginal;
  const distintas = new Set(salidas.values());
  if (distintas.size > 1) {
    mal('fecha', 'el bloque [HOY] cambia con la zona del proceso');
    for (const [tz, v] of salidas) console.log('      ' + tz.padEnd(22) + v.slice(0, 60));
  } else {
    console.log('  ✓ misma fecha y hora en 4 zonas: ' + [...distintas][0].slice(0, 58));
  }
}

// ── L · el horario de contacto ──────────────────────────────────────
// 8:00-21:00 (disposición vigente de CONDUSEF, 2022; la anterior decía
// 7:00-22:00 y aún circula). La app lo respetaba en los avisos
// programados pero no miraba nada al ENVIAR, que es la vía real de
// contacto. Y tenía que usar la zona fija: en UTC daría por fuera de
// horario media tarde de Tampico.
console.log('\n── L · horario de contacto ──');
{
  if (typeof N.dentroDeHorarioIA !== 'function') mal('horario', 'no existe dentroDeHorarioIA');
  else {
    const tzOriginal = process.env.TZ;
    const vistas = new Set();
    for (const tz of ['UTC', 'America/Monterrey', 'Asia/Tokyo']) {
      process.env.TZ = tz;
      vistas.add(JSON.stringify(N.dentroDeHorarioIA()));
    }
    process.env.TZ = tzOriginal;
    if (vistas.size > 1) mal('horario', 'el horario cambia con la zona del proceso');
    else {
      const h = JSON.parse([...vistas][0]);
      // La regla en sí: 8 a 21, ni un minuto más.
      if ((h.hora >= 8 && h.hora < 21) !== h.ok) mal('horario', 'la regla 8-21 no se cumple');
      console.log('  ✓ 8:00-21:00, igual desde cualquier zona (ahora: ' + h.hora + ':00, ' + (h.ok ? 'dentro' : 'fuera') + ')');
    }
  }
}

// ── M · el selector de ejemplos discrimina de verdad ────────────────
// elegirEjemploPorLongitudIA mide PÁRRAFOS. Los ejemplos de cobranza van
// separados por línea en blanco y se miden bien; los de NEGOCIACIÓN van
// renglón tras renglón, así que los nueve medían 1 — ni el filtro exacto
// ni el de margen encontraban nada y todo caía al respaldo del "más
// cercano", donde los nueve empataban. Pedir corto, normal o detallado
// devolvía exactamente la misma mezcla.
//
// El argumento extensionInstr existía, se pasaba desde el servidor, y no
// hacía nada. Esto lo mide en vez de creérselo.
console.log('\n── M · el ejemplo cambia con la banda pedida ──');
{
  // v321: se usa el medidor del núcleo, no una copia. Ver medirEjemploIA.
  const lineas = t => N.medirEjemploIA(String(t));
  const NEGX = NG.EXTENSIONES_NEGOCIACION_IA.map(e => ['negociación/' + e.v,
    'El mensaje debe tener ' + e.instr + '.', NG.EJEMPLOS_FEWSHOT_NEGOCIACION_IA]);
  // El pool de cobranza depende de la banda: con 'detallado' el constructor
  // usa EJEMPLOS_FEWSHOT_LARGOS_IA, no el normal. Probar el normal contra la
  // banda larga es probar algo que la app nunca hace.
  // v322: en chat la banda que manda es `instrChat`, no `instr`. Medir
  // contra `instr` decía "NINGÚN ejemplo mide 8-12 líneas" cuando el
  // chip Detallado pide 6 a 8 frases y hay cuatro dentro.
  const COBX = N.EXTENSIONES_IA.map(e => ['cobranza·visita/' + e.v,
    'El mensaje debe tener ' + (e.instrChat || e.instr) + '.',
    N.poolEjemplosIA('visita', e.v === 'detallado' || e.v === 'largo')]);
  for (const [etq, instr, pool] of [...NEGX, ...COBX]) {
    const m = instr.match(/(\d+)\s*a\s*(\d+)\s*(?:l[ií]nea|frase)/i);
    if (!m) continue;
    const min = Number(m[1]), max = Number(m[2]);
    const vistos = new Set();
    for (let i = 0; i < 300; i++) vistos.add(N.elegirEjemploPorLongitudIA(pool, instr));
    const hayDentro = pool.some(t => lineas(t) >= min && lineas(t) <= max);
    if (!hayDentro) {
      console.log('  ~ ' + etq + ' — NINGÚN ejemplo mide ' + min + '-' + max +
        ' líneas; se enseña el más cercano (' + [...vistos].map(lineas).join(',') + ')');
      continue;
    }
    // ── LA REGLA CAMBIÓ EN v311, Y SE ESTRECHA DONDE IMPORTA ─────────
    // Antes: si había UN solo ejemplo en rango, ése salía siempre. Eso
    // hacía que `visita` en corto enseñara el mismo de sus nueve en cada
    // mensaje, y de ahí los mensajes que ciclaban entre dos o tres formas.
    //
    // Ahora la longitud es preferencia, no puerta: cuando el grupo en
    // rango no llega a MIN_VARIEDAD_EJEMPLO_IA se abre por distancia
    // hasta juntarlo. Así que esta invariante ya no puede exigir "todos
    // en rango" a secas — pero NO se afloja, se parte en dos:
    //
    //   · grupo en rango con variedad suficiente → sigue siendo estricta:
    //     ni uno solo puede salir fuera de rango
    //   · grupo en rango escaso → se permite abrir, pero SOLO hasta la
    //     distancia mínima que hace falta para llegar al mínimo. Un
    //     ejemplo más lejos que eso sigue siendo un fallo
    //
    // Eso conserva el diente original —pedir 8 a 12 y enseñar uno de 4 con
    // otros en rango disponibles— y añade uno nuevo: abrir más de lo justo.
    const dist = t => { const n = lineas(t); return n < min ? min - n : (n > max ? n - max : 0); };
    const enRango = pool.filter(t => dist(t) === 0);
    if (enRango.length >= N.MIN_VARIEDAD_EJEMPLO_IA) {
      const fuera = [...vistos].filter(t => dist(t) > 0);
      if (fuera.length)
        mal('banda/' + etq, 'hay ' + enRango.length + ' ejemplos en rango y aun así devuelve de ' +
          fuera.map(lineas).join(',') + ' líneas para ' + min + '-' + max);
      else
        console.log('  ✓ ' + etq + ' — ' + vistos.size + ' de ' + pool.length + ' ejemplos, todos en rango');
      continue;
    }
    // Grupo escaso: la distancia de corte es la del que hace el número
    // mínimo al ordenar por cercanía. Salirse de ahí es abrir de más.
    const orden = [...pool].sort((a, b) => dist(a) - dist(b));
    const tope = dist(orden[Math.min(N.MIN_VARIEDAD_EJEMPLO_IA, orden.length) - 1]);
    const lejos = [...vistos].filter(t => dist(t) > tope);
    if (lejos.length)
      mal('banda/' + etq, 'solo ' + enRango.length + ' en rango, pero abre más de lo justo: ' +
        'devuelve de ' + lejos.map(lineas).join(',') + ' líneas para ' + min + '-' + max +
        ' (tope permitido: distancia ' + tope + ')');
    else if (vistos.size < Math.min(N.MIN_VARIEDAD_EJEMPLO_IA, pool.length))
      mal('banda/' + etq, 'sortea entre ' + vistos.size + ', por debajo del mínimo de variedad');
    else
      console.log('  ✓ ' + etq + ' — solo ' + enRango.length + ' en rango; abre a distancia ' +
        tope + ' y sortea entre ' + vistos.size);
  }
}

// ── N · EL RECADO A UNA REFERENCIA ───────────────────────────────────
// Familia aparte, con invariantes propias. Aquí no se mide si el mensaje
// convence: se mide que NO diga. El destinatario no debe nada, así que
// cualquier fuga es una queja puesta por alguien que ni siquiera es
// cliente del banco.
//
// Se prueba sobre las MISMAS combinaciones que el gestor puede tocar:
// el chip de Referencia convive con los de situación, presión y
// extensión, y ninguno de ellos puede abrir una rendija.
console.log('\n── N · el recado a una referencia ──');

// Lo que jamás puede aparecer en el prompt de un recado. No es la lista
// del guardrail: aquélla mira el mensaje que devolvió el modelo, ésta
// mira lo que se le mandó. Un dato que no viaja no se puede escribir.
const RECADO_VETADO = [
  ['monto_en_atraso',        /monto_en_atraso/],
  ['numero_cliente',         /numero_cliente/],
  ['cuota_semanal',          /cuota_semanal/],
  ['dia_pago',               /dia_pago/],
  ['consecuencias',          /CONSECUENCIAS PERMITIDAS/],
  ['oferta del PAX',         /OFERTA AUTORIZADA POR PAX|SOLUCIÓN AUTORIZADA/],
  ['avance de pagos',        /ya cubrió|AVANCE/],
  ['cierre amarrado',        /LO QUE DESAMARRA EL MENSAJE/],
  ['la situación de cobro',  /\[LA SITUACIÓN\]/],
  ['palancas de persuasión', /\[MATERIA\]|PALANCAS/],
];

let nRec = 0;
// ── EL EJE DEL NOMBRE DE LA REFERENCIA (v325) ─────────────────────
// Hasta v324 los 108 recados de aquí se armaban todos SIN nombre,
// porque no había de dónde sacarlo. Con la ficha capturándolo, la mitad
// nueva del camino no la vigilaba nadie — y es la mitad con el riesgo
// caro: una regla que ordena saludar por un nombre y un bloque de datos
// que no lo trae obligan al modelo a inventarse uno, que es como se le
// pone un nombre equivocado a un tercero ajeno al crédito.
//
// Cada forma trae lo que TIENE que salir, porque el resultado no se
// adivina mirando la entrada — es justo el error que esta prueba cazó:
// `Mari (la del crédito)` lleva la palabra dentro y aun así produce un
// nombre válido, "Mari", porque el corte se la come antes.
//   [lo que se teclea, el nombre que debe llegar al prompt]
const NOMBRES_REF = [
  ['',                                  ''],          // camino viejo, igual que siempre
  ['Herlinda',                          'Herlinda'],  // el normal
  ['Herlinda Sánchez Moreno',           'Herlinda Sánchez Moreno'], // copiado de la hoja
  ['Mari (la del crédito), 8331234567', 'Mari'],      // renglón pegado: se corta y queda limpio
  ['la del crédito de Jorge',           ''],          // sin un solo signo: solo lo para la lista
];
for (const etapa of ['visita','seguimiento','notificacion'])
for (const tono of ['suave','media','alta'])
for (const extension of ['corto','normal','detallado'])
for (const incluirMonto of [true,false])
for (const conCuenta of [true,false])
for (const [nombreRef, refEsperado] of NOMBRES_REF) {
  const cliente = conCuenta ? CON_CUENTA : SIN_CUENTA;
  const caso = ['recado',etapa,tono,extension,incluirMonto?'monto':'sin',conCuenta?'cta':'sincta',
                nombreRef ? 'ref:'+nombreRef.slice(0,12) : 'ref:—'].join('/');
  let r;
  try {
    r = A.armarCobranza({ cliente, opciones:{ variante:'ficha', etapa, objetivo:'hoy', tono,
      extension, relacion:'referencia', solucion:'abono', incluirMonto,
      montoManual: incluirMonto ? 2056 : 0, atraso:3, perfil:'batallozo',
      oferta:'liquida con 1,800 y se le condona el resto',
      nombreGestor:'Ubaldo', firmaTel:'8341600611', telefono:'8341600611',
      nombreRef,
      sinCuenta: !conCuenta }, memoria:{} });
  } catch (e) { mal(caso, 'REVIENTA: ' + e.message); continue; }
  nRec++; n++;
  const p = r.systemPrompt, u = r.userPrompt;

  // 1. Ni el prompt ni los datos llevan nada del expediente.
  for (const [etq, rx] of RECADO_VETADO) {
    if (rx.test(p)) mal(caso, 'el prompt del recado trae: ' + etq);
    if (rx.test(u)) mal(caso, 'los DATOS del recado traen: ' + etq);
  }
  // 2. El número de cuenta NO viaja aunque el cliente lo tenga.
  if (conCuenta && p.includes(CON_CUENTA.numCliente)) mal(caso, 'el número de cuenta va en el prompt');
  if (conCuenta && u.includes(CON_CUENTA.numCliente)) mal(caso, 'el número de cuenta va en los datos');
  // 3. Ninguna cifra de dinero, encienda lo que encienda el gestor.
  if (/\b2056\b|\b685\b|\b1,?800\b/.test(u)) mal(caso, 'una cifra monetaria llegó a los datos');
  // 4. El bloque del destinatario es obligatorio y va dentro de [LEY].
  if (!/NO ES EL DEUDOR/.test(p)) mal(caso, 'sin el bloque de destinatario');
  if (p.indexOf('NO ES EL DEUDOR') > p.indexOf('[EL ENCARGO]')) mal(caso, 'el bloque de destinatario cae fuera de [LEY]');
  // 5. Sale un userPrompt utilizable, con la persona buscada.
  if (!/DATOS_RECADO/.test(u)) mal(caso, 'sin bloque de datos del recado');
  if (!u.includes(CON_CUENTA.nombre)) mal(caso, 'no dice a quién se busca');
  // 6. La puerta de salida es obligatoria: el favor no puede ser una orden.
  if (!/no hay problema|no se preocupe|no puede/i.test(p)) mal(caso, 'sin puerta de salida para la referencia');

  // ── 7. LA ORDEN Y EL DATO VIAJAN JUNTOS O NO VIAJAN (v325) ──────
  // Es la comprobación que da sentido a este eje. El prompt tiene dos
  // reglas incompatibles —"no sabes su nombre" y "salúdala por el
  // nombre de [DATOS_RECADO]"— y el bloque de datos lleva el nombre o
  // no lo lleva. Las cuatro esquinas se prueban aquí porque tres de
  // ellas se ven bien por separado y solo fallan al cruzarse:
  //
  //   orden de saludar SIN dato  → el modelo tiene que inventarse un
  //     nombre. Es la trampa conocida de esta casa: un prompt que pide
  //     un dato que no llegó se lo inventa, y aquí el invento le pone
  //     un nombre falso a alguien que ni siquiera es cliente.
  //   dato SIN orden de saludar → el nombre está a la vista y la regla
  //     dice que no lo saludes: el modelo resuelve el choque como
  //     puede, y ninguna de las dos salidas es la pedida.
  //   las DOS reglas a la vez    → nunca; se excluyen.
  const ordenaSaludar = /El nombre de quien RECIBE/.test(p);
  const reglaVieja    = /No sabes el nombre de quien recibe/.test(p);
  const datoPresente  = /nombre_de_quien_recibe:/.test(u);
  if (ordenaSaludar && reglaVieja) mal(caso, 'el prompt lleva LAS DOS reglas del nombre');
  if (!ordenaSaludar && !reglaVieja) mal(caso, 'el prompt no lleva NINGUNA regla del nombre');
  if (ordenaSaludar && !datoPresente) mal(caso, 'ordena saludar por un nombre que no está en los datos');
  if (datoPresente && !ordenaSaludar) mal(caso, 'manda el nombre y le prohíbe usarlo');

  // 8. Sale EXACTAMENTE el nombre declarado en el fixture. Comprobar
  //    la salida y no la entrada no es un detalle: la primera versión
  //    de esta prueba miraba lo tecleado y marcaba como fuga un caso
  //    que el saneador ya había limpiado bien.
  const _refSale = (u.match(/nombre_de_quien_recibe: "([^"]*)"/) || [])[1] || '';
  if (_refSale !== refEsperado)
    mal(caso, `el nombre que llegó al prompt es "${_refSale}" y debía ser "${refEsperado}"`);
  // Y nada del sobrante: ni la palabra que cuenta el asunto, ni el
  // teléfono que venía pegado detrás.
  if (/crédito|credito|8331234567/i.test(u)) mal(caso, 'el sobrante del campo del nombre llegó a los datos');

  // 9. El ejemplo enseña lo mismo que ordena la regla. Enseñar una
  //    apertura sin nombre mientras se pide saludar por el nombre es
  //    poner a pelear dos órdenes, y gana la que se enseña.
  //    Se mira SI el ejemplo abre con nombre, no CUÁL ejemplo es: los
  //    ejemplos rotan, y atar la prueba a uno concreto la volvía a
  //    romper cada vez que se añade otro. (Pasó: 176 rojos de golpe.)
  const _lineaEj = (p.match(/\[ASÍ SUENA\][^\n]*\n([^\n]+)/) || [])[1] || '';
  const abreConNombre = /^Buenas tardes, Herlinda,/.test(_lineaEj);
  if (ordenaSaludar !== abreConNombre) mal(caso, 'el ejemplo y la regla del saludo no coinciden');
  if (!_lineaEj.startsWith('Buenas tardes')) mal(caso, 'el ejemplo del recado no abre por el momento del día');

  // 9b. El ángulo sorteado llega SIEMPRE. Sin él el recado vuelve a ser
  //     un prompt fijo, que es lo que lo hacía salir calcado.
  if (!/\[POR DÓNDE ENTRAS ESTA VEZ\]/.test(p)) mal(caso, 'el recado salió sin ángulo sorteado');

  // 10. El nombre de la referencia NUNCA se confunde con el buscado.
  //     Serían dos nombres de persona en el mismo bloque; cruzarlos es
  //     saludar a la referencia con el nombre del deudor, o sea decirle
  //     a un tercero de quién es la cuenta.
  if (datoPresente) {
    const linea = (u.match(/nombre_de_quien_recibe: "([^"]*)"/) || [])[1] || '';
    if (linea.includes('YANEZ') || linea.includes(CON_CUENTA.nombre))
      mal(caso, 'quien recibe salió con el nombre del deudor');
    if (linea.length > 32) mal(caso, 'el nombre de la referencia pasó del tope');
  }
}
console.log('  ' + nRec + ' recados: sin expediente, sin cifras y sin nombrar el asunto');
console.log('     (5 formas del nombre: ausente, simple, con apellidos, renglón pegado y el que cuenta el asunto)');

// El guardrail del recado, contra mensajes reales.
{
  const fuga = 'Buenas tardes, le escribe Ubaldo de Controla Mx. Busco a Rafael Contreras por un adeudo pendiente con Banco Azteca, ¿podría pedirle que se ponga al corriente?';
  const limpio = 'Buenas tardes, le escribe Ubaldo Ramírez, soy gestor de Controla Mx y atiendo cuentas de Banco Azteca. Una disculpa por escribirle sin conocerla, su número aparece como referencia del señor Rafael Contreras y no he podido comunicarme con él. Si tiene manera de contactarlo, ¿me haría el favor de pedirle que se comunique conmigo? Se lo agradezco, y si no tiene forma de localizarlo no se preocupe.';
  const gFuga   = G.validarSalidaIA(fuga,   { contexto:'mensajes', relacion:'referencia', permitirCifras:false });
  const gLimpio = G.validarSalidaIA(limpio, { contexto:'mensajes', relacion:'referencia', permitirCifras:false });
  const gDeudor = G.validarSalidaIA(fuga,   { contexto:'mensajes', relacion:'deudor',     permitirCifras:false });
  if (gFuga.ok) mal('guardrail/recado', 'deja pasar un recado que nombra el adeudo');
  else console.log('  ✓ caza la fuga: ' + gFuga.criticos.map(c=>c.id).join(', '));
  if (!gLimpio.resultados.find(r=>r.id==='recado').pasa)
    mal('guardrail/recado', 'marca un recado correcto: ' + gLimpio.resumen);
  else console.log('  ✓ deja pasar el recado correcto');
  if (!gDeudor.resultados.find(r=>r.id==='recado').pasa)
    mal('guardrail/recado', 'la regla del recado se enciende con relacion=deudor');
  else console.log('  ✓ apagada cuando el destinatario es el deudor');
  n += 3;
}

// ── O · LA NOTA DE SILENCIO NO PUEDE PELEAR CONTRA EL PROMPT ─────────
//
// EL FALLO QUE ESTA SECCIÓN VIENE A CERRAR (2-sep). El gestor escribió
// «No me contesto el mensaje de ayer» y el mensaje salió con la disculpa
// de primer contacto, la presentación entera y el «quedo a sus órdenes»:
// exactamente el envoltorio que el bloque de contexto prohíbe.
//
// El cableado estaba bien —la nota viajaba y el bloque entraba al
// prompt—, así que ninguna herramienta lo vio. Lo que fallaba era que en
// ese mismo prompt había CINCO órdenes exigiendo ese envoltorio contra
// UNA que lo prohibía, y las cinco eran concretas y con sitio asignado:
// dos líneas de [VOZ], el recorrido de [CADENCIA] y dos viñetas del
// contraejemplo. Más los ejemplos, que lo enseñaban en 30 de 40 sorteos.
//
// Es la trampa de siempre de este archivo —dos órdenes obligatorias
// sobre lo mismo y nada que diga cuál manda— y no se caza leyendo: se
// caza contando. Aquí se cuenta.
console.log('\n── O · con nota de trato previo, ninguna orden de primer contacto ──');
{
  // Las cinco órdenes, por su texto. Si alguien reescribe una de estas
  // líneas y esta lista se queda atrás, el contador baja a cero solo y
  // esta prueba pasaría en falso — por eso se comprueba PRIMERO que sin
  // nota siguen apareciendo. Un detector que no detecta nada cuando debe
  // detectar es peor que no tenerlo.
  // v370: el encabezado dejó de llamarse «DISCÚLPATE POR ESCRIBIRLE» —nombraba
// una disculpa concreta y anulaba las once entradas de GESTOS_CORTESIA_IA—.
// La sonda se quedó atrás del texto que vigila y este validador pasó de
// verde a rojo sin que la conducta cambiara. Se conservan los nombres
// viejos: si algún día se vuelve atrás, la sonda los sigue reconociendo.
const RX_ENVOLTORIO = /LA CORTESÍA DE ENTRADA|DISCÚLPATE POR ESCRIBIRLE|PONTE A SUS ÓRDENES|la cortesía entra|la disculpa por escribirle|haberse disculpado|sin ponerse a sus órdenes/;
  // ── EL DETECTOR SE ESTRECHÓ, Y ES PARTE DE LA MEDIDA (v328) ───────
  // La primera versión buscaba también «molestia» e «interrump», y
  // marcaba «le quita la visita semanal, que es molestia para los dos» —
  // que no es una disculpa: es la palanca de dejar de tocarle cada
  // semana, y ya estaba en el pool largo de 'visita' desde antes.
  //
  // Medido sobre los pools: /disculp|perdon/ caza 29 de 29 ejemplos de
  // primer contacto y 0 de 24 de silencio. La fórmula de disculpa
  // siempre empieza por una de esas dos raíces; lo demás son falsos.
  const RX_EJ_ENVOLTORIO = /\b(disculp|perdon)/i;
  // LA NOTA DE PRUEBA ES LA QUE REVENTÓ, no una que ya se sabe que casa:
  // prueba trato previo SIN ser silencio, que es el caso que la v328 no
  // cubría. Si algún día vuelve a fallar, falla aquí primero.
  const NOTA = 'Pidió que pasar hoy por la tarde a su casa Pero no me a confirmado';

  const cuenta = (nota, opc) => {
    const p = A.armarCobranza({ cliente: CON_CUENTA,
      opciones: { variante:'ficha', etapa:'visita', objetivo:'hoy', tono:'suave',
                  solucion:'abono', relacion:'deudor', incluirMonto:true,
                  montoManual:2056, atraso:3, perfil:'regular',
                  nombreGestor:'Ubaldo', firmaTel:'8341600611',
                  telefono:'8341600611', contexto:nota, ...opc },
      memoria: {} }).systemPrompt;
    const ej = p.match(/\[ASÍ SUENA\][^\n]*\n"([^"]+)"/);
    return { ordenes: p.split('\n').filter(l => RX_ENVOLTORIO.test(l)).length,
             ejemploEnvuelto: !!(ej && RX_EJ_ENVOLTORIO.test(ej[1])) };
  };

  for (const [ext, etapa] of [['corto','visita'],['normal','visita'],['detallado','visita'],
                              ['corto','seguimiento'],['normal','seguimiento'],['detallado','seguimiento']]) {
    // ── EL CONTRATO CAMBIÓ EN LA v357 ─────────────────────────────
    // Hasta la v356 esta sección afirmaba: la disculpa y el «a sus
    // órdenes» se sortean al 50% sin nota, y con nota desaparecen. Esa
    // era la corrección de la v352 contra «los seis salen idénticos», y
    // produjo la queja opuesta: «rara vez es cortés», medida en 54%.
    //
    // La cortesía no era la causa de que salieran idénticos. La causa
    // era la línea de [CADENCIA], que enumeraba el orden de las ideas y
    // anulaba los 349 recorridos del ENCARGO. Quitada esa enumeración,
    // la disculpa ya no ata la apertura y puede ir en las DOS ramas.
    //
    // AHORA SE VIGILA LO CONTRARIO: que la cortesía esté siempre, y que
    // lo que se reparta sea la FORMA — de eso se ocupan las dos
    // secciones siguientes (apertura ocupada por la presentación, y
    // órdenes que ponen la presentación delante del asunto).
    let conEnvoltorio = 0;
    for (let i = 0; i < 40; i++) if (cuenta('', { extension: ext, etapa }).ordenes) conEnvoltorio++;
    if (conEnvoltorio < 40) mal('previo/' + etapa + '/' + ext, 'sin nota la cortesía solo sale en ' + conEnvoltorio + '/40 — desde la v357 va en todos');
    n += 40;

    // Y CON nota tiene que seguir estando: la rama de trato previo cambia
    // DÓNDE cae la disculpa, no si la lleva.
    const con = cuenta(NOTA, { extension: ext, etapa });
    if (!con.ordenes) mal('previo/' + etapa + '/' + ext, 'con nota no queda ninguna orden de cortesía — la rama previo volvió a quitarla');
    n++;

    // Los ejemplos son lo que más pesa: si NO enseñan la cortesía, da
    // igual lo que digan las instrucciones — está escrito tres veces en
    // los comentarios de ia-nucleo.js. Los 48 ejemplos de las cuatro
    // bolsas `previo` la llevan desde la v357, así que aquí se exige
    // presencia, no ausencia.
    let limpios = 0;
    for (let i = 0; i < 40; i++) if (cuenta(NOTA, { extension: ext, etapa }).ejemploEnvuelto) limpios++;
    if (limpios < 40) mal('previo/' + etapa + '/' + ext, 'solo ' + limpios + '/40 ejemplos sorteados llevan la cortesía — quedan bolsas sin parchear');
    n += 40;
    console.log('  ' + (conEnvoltorio === 40 && con.ordenes && limpios === 40 ? '✓' : '✗') + ' ' + (etapa + '/' + ext).padEnd(22) +
                ' sin nota: ' + conEnvoltorio + '/40 · con nota: ' + con.ordenes +
                ' orden(es) · ejemplos con cortesía: ' + limpios + '/40');
  }

  // ── LO QUE ESTA SECCIÓN NO MEDÍA (v330) ──────────────────────────
  // La v329 quitó la disculpa y el «quedo a sus órdenes» de los cuatro
  // pools —y se midió, 0/40— pero les dejó la FORMA: saludo, coma,
  // identificación entera, punto. Es decir, la primera frase seguía
  // siendo una presentación. El contador de arriba pasaba en verde y el
  // mensaje del 2-sep a las 3:17 seguía arrancando como un primero.
  //
  // Se mide sobre el TEXTO de los pools, no sobre un sorteo: aquí no
  // hay azar que promediar y así falla en el sitio donde se corrige.
  //
  // EL CONTROL VA JUNTO Y NO ES DECORATIVO: 'visita' y 'seguimiento'
  // SÍ deben abrir presentándose —a quien no te conoce te presentas— y
  // si algún día salen en cero es que este detector dejó de detectar,
  // no que se arregló algo.
  console.log('  ── la forma de la apertura, no solo la disculpa ──');
  {
    const SOLO_PRESENTA = /^[^,]+,\s*(soy|le escribe|mi nombre es|le habla)\b[^.?!]*[.?!]?$/i;
    const primeraFrase = e => String(e).replace(/^"|"$/g, '').split(/(?<=[.?!])\s/)[0];
    const cuentaPool = k => {
      const todos = [...N.poolEjemplosIA(k, false), ...N.poolEjemplosIA(k, true)];
      return { malos: todos.filter(e => SOLO_PRESENTA.test(primeraFrase(e))).length, total: todos.length };
    };
    for (const k of ['previo', 'previoMonto', 'previoSeg', 'previoSegMonto']) {
      const r = cuentaPool(k); n++;
      if (r.malos) mal('previo/' + k, r.malos + '/' + r.total + ' ejemplos abren con la presentación ocupando la primera frase entera');
      console.log('  ' + (r.malos ? '✗' : '✓') + ' ' + k.padEnd(22) + ' ' + r.malos + '/' + r.total + ' con la apertura ocupada por la presentación');
    }
    for (const k of ['visita', 'seguimiento']) {
      const r = cuentaPool(k); n++;
      if (!r.malos) mal('control/' + k, 'los ejemplos de primer contacto ya no abren presentándose — el detector se quedó atrás');
      console.log('  ' + (r.malos ? '✓' : '✗') + ' control ' + k.padEnd(14) + ' ' + r.malos + '/' + r.total + ' (aquí SÍ debe ser alto)');
    }
    // Y el recorrido, que es lo que el modelo obedece: ninguno de los
    // once esqueletos de trato previo puede empezar por la presentación,
    // y los de primer contacto tienen que seguir empezando por ella.
    const ARRANCA_PRESENTANDO = /^\s*saludo e identificaci[óo]n\b/i;
    const previos = [...N.ESQUELETOS_PREVIO_CORTOS_V2_IA, ...N.ESQUELETOS_PREVIO_V2_IA, ...N.ESQUELETOS_PREVIO_LARGOS_V2_IA];
    const malEsq = previos.filter(e => ARRANCA_PRESENTANDO.test(e)).length; n++;
    if (malEsq) mal('previo/esqueletos', malEsq + ' recorridos de trato previo empiezan por saludo e identificación');
    const identEnTodos = previos.every(e => /identificaci[óo]n/i.test(e)); n++;
    if (!identEnTodos) mal('previo/esqueletos', 'algún recorrido de trato previo se quedó sin identificación — la exige la [LEY]');
    console.log('  ' + (malEsq || !identEnTodos ? '✗' : '✓') + ' ' + 'esqueletos previo'.padEnd(22) +
                ' ' + previos.length + ' recorridos · ' + malEsq + ' abren presentando · identificación en todos: ' + (identEnTodos ? 'sí' : 'NO'));
    // Y las cinco aperturas propias existen y ninguna dicta una frase.
    const ap = N.APERTURAS_ESTILO_PREVIO || []; n++;
    if (ap.length < 4) mal('previo/aperturas', 'el pool de aperturas de trato previo tiene ' + ap.length + ': por debajo de 4 el sorteo es adorno');
    const dictadas = ap.filter(a => /[«"“][^»"”]{12,}[»"”]/.test(a)).length; n++;
    if (dictadas) mal('previo/aperturas', dictadas + ' aperturas traen una frase entre comillas lista para copiar');
    console.log('  ' + (ap.length < 4 || dictadas ? '✗' : '✓') + ' ' + 'aperturas previo'.padEnd(22) +
                ' ' + ap.length + ' entradas · frases dictadas: ' + dictadas);

    // ── Y LA CUENTA QUE DIAGNOSTICÓ ESTO ─────────────────────────────
    // No se caza leyendo el prompt: se caza contando cuántas de sus
    // órdenes ponen la presentación DELANTE del asunto. Con la nota
    // puesta tienen que ser cero; sin ella, más de una — si baja a cero
    // en las dos columnas es que esta lista se quedó atrás.
    //
    // La cuarta, `saludo, quién eres`, es la que sobrevivió a la v329:
    // aquella rama quitó la disculpa y dejó el orden.
    // v357: fuera `saludo, quién eres` — era la enumeración de
    // [CADENCIA] y ya no se emite. Entra en su lugar la forma que sí
    // usan los esqueletos cortos, que es donde el control daba cero.
    const RX_PRESENTA_1o = /saludo e identificaci[óo]n|de ah[íi] a la identificaci[óo]n|la identificaci[óo]n cae inmediatamente|saludo con su nombre → identificaci[óo]n/i;
    const cuentaOrdenes = (nota, ext) => {
      const p = A.armarCobranza({ cliente: CON_CUENTA,
        opciones: { variante:'ficha', etapa:'seguimiento', objetivo:'hoy', tono:'suave',
                    solucion:'abono', relacion:'deudor', incluirMonto:true, montoManual:2056,
                    atraso:3, perfil:'regular', extension:ext, nombreGestor:'Ubaldo',
                    firmaTel:'8341600611', telefono:'8341600611', contexto:nota },
        memoria: {} }).systemPrompt;
      return p.split('\n').filter(l => RX_PRESENTA_1o.test(l)).length;
    };
    for (const ext of ['corto', 'normal', 'detallado']) {
      let con = 0, sin = 0;
      for (let i = 0; i < 25; i++) { con += cuentaOrdenes(NOTA, ext); sin += cuentaOrdenes('', ext); }
      n += 50;
      if (con) mal('previo/orden/' + ext, (con / 25).toFixed(2) + ' órdenes por prompt siguen poniendo la presentación delante del asunto');
      if (!sin) mal('control/orden/' + ext, 'sin nota tampoco queda ninguna — el detector se quedó atrás');
      console.log('  ' + (con || !sin ? '✗' : '✓') + ' ' + ('orden de ideas/' + ext).padEnd(22) +
                  ' sin nota: ' + (sin / 25).toFixed(2) + ' · con nota: ' + (con / 25).toFixed(2) + ' órdenes por prompt');
    }
  }

  // ── LO QUE ESTA SECCIÓN NO MEDÍA (v329) ──────────────────────────
  // La v328 probaba con UNA nota, y una que casaba. Al día siguiente
  // llegó «Pidió que pasar hoy por la tarde a su casa Pero no me a
  // confirmado» y no casó ninguna: ni por el verbo —«confirmar» no
  // estaba en la lista— ni por la hache que se cae al teclear de pie.
  // Toda la sección pasaba en verde con el detector ciego.
  //
  // Se mide el DETECTOR contra notas reales, no solo el cableado contra
  // una nota escogida. Y con controles de primer contacto de verdad: un
  // detector que dice que sí a todo apaga la disculpa en el mensaje a
  // alguien que nunca ha oído de ti.
  console.log('  ── el detector, contra notas de campo ──');
  const NOTAS = [
    // Silencio: escribiste y no hubo nada.
    ['silencio', 'no me a contestado'],
    ['silencio', 'no me ha contestado'],
    ['silencio', 'no contesta'],
    ['silencio', 'en visto'],
    ['silencio', 'sin respuesta'],
    ['silencio', 'ni sus luces'],
    ['silencio', 'ayer le escribi y nada'],
    ['silencio', 'lleva 3 sin abrir'],
    // Trato previo que NO es silencio: leyó, habló, y no cerró.
    ['previo', 'Pidió que pasar hoy por la tarde a su casa Pero no me a confirmado'],
    ['previo', 'no me confirmo'],
    ['previo', 'quedo de avisarme y no lo hizo'],
    ['previo', 'quedo de pagar el viernes y no paso'],
    ['previo', 'dijo que pasaba al banco y no fue'],
    ['previo', 'no me marco como quedamos'],
    ['previo', 'me pidio que le hablara el lunes'],
    ['previo', 'prometio pagar el sabado'],
    ['previo', 'ya le escribi la semana pasada'],
    // Primer contacto de verdad. Si alguna de éstas se cuela, el mensaje
    // a alguien que nunca ha sabido de ti sale sin disculpa y sin número
    // de cuenta.
    ['ninguno', 'cobra los viernes'],
    ['ninguno', 'vive atras de la tienda'],
    ['ninguno', 'el cliente contesta que va a pagar'],
    ['ninguno', 'nuevo, nunca lo he visitado'],
  ];
  let malDet = 0;
  for (const [esperado, nota] of NOTAS) {
    const s = N.notaDiceSilencioIA(nota);
    const p = N.notaDiceTratoPrevioIA(nota);
    const dio = s ? 'silencio' : p ? 'previo' : 'ninguno';
    // Todo silencio TIENE que ser trato previo: son bandera y
    // subconjunto, y si se separan el envoltorio se queda puesto en el
    // caso para el que se hizo todo esto.
    if (s && !p) { mal('detector', 'silencio sin trato previo: ' + nota); malDet++; }
    if (dio !== esperado) { mal('detector', 'esperaba ' + esperado + ' y dio ' + dio + ': ' + nota); malDet++; }
    n++;
  }
  if (!malDet) console.log('  ✓ ' + NOTAS.length + ' notas de campo clasificadas bien (silencio · previo · primer contacto)');

  // La notificación formal NO se toca: no saluda ni se disculpa, así que
  // no tiene envoltorio que quitarle, y su forma es obligatoria por otro
  // lado. Si algún día el caso de silencio se colara ahí, el documento
  // saldría sin encabezado.
  const doc = A.armarCobranza({ cliente: CON_CUENTA,
    opciones: { variante:'ficha', etapa:'notificacion', objetivo:'hoy', tono:'alta',
                extension:'detallado', solucion:'abono', relacion:'deudor',
                incluirMonto:true, montoManual:2056, atraso:3,
                nombreGestor:'Ubaldo', firmaTel:'8341600611',
                contexto:'No me contesto el mensaje de ayer' },
    memoria: {} }).systemPrompt;
  if (!/Presente\./.test(doc)) mal('silencio/notificacion', 'el documento perdió su encabezado obligatorio');
  else console.log('  ✓ notificación formal: intacta, el silencio no entra ahí');
  n++;
}

console.log('\n════ combinaciones probadas: ' + n + ' · PROBLEMAS: ' + fallos + ' ════');
process.exit(fallos ? 1 : 0);
