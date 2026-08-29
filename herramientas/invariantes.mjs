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
for (const relacion of ['deudor','aval'])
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

console.log('\n════ combinaciones probadas: ' + n + ' · PROBLEMAS: ' + fallos + ' ════');
process.exit(fallos ? 1 : 0);
